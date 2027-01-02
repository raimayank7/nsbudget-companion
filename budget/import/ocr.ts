/* Reads the text on a bill photo with Tesseract (Apache-2.0), on this device only. The library, its engine and the English data are
   NSBudget's own files under ocr/ (about 7 MB), fetched the first time a photo is read and kept for next time. */
import type { Ocr } from '../core/hooks';

type Box = { x0: number; y0: number; x1: number; y1: number };
type Line = { text: string; bbox: Box };
type W = {
  recognize(img: Blob, o?: { rectangle?: { left: number; top: number; width: number; height: number } }): Promise<{ data: { text: string; lines?: Line[] } }>;
  setParameters(p: Record<string, string>): Promise<unknown>;
  terminate(): Promise<unknown>;
};
let ready: Promise<W> | null = null;
let report: (p: number) => void = () => undefined;

function start(): Promise<W> {
  ready ??= (async () => {
    const { createWorker } = await import('tesseract.js');
    const base = new URL('./ocr/', location.href).href;
    return (await createWorker('eng', 1, {
      workerPath: base + 'worker.min.js', corePath: base, langPath: base, workerBlobURL: false, gzip: true, cacheMethod: 'write',
      logger: (m: { status: string; progress: number }) => { if (m.status === 'recognizing text') report(m.progress); },
    })) as unknown as W;
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

/* Screenshots in dark mode (light text on a dark background, owner's Google Pay screenshot 9 Dec 2026) read badly, so a dark picture
   is turned into dark text on white first. Grey, so coloured text reads as well as black. */
async function lighter(photo: Blob): Promise<Blob> {
  try {
    const pic = await createImageBitmap(photo);
    const c = document.createElement('canvas');
    c.width = pic.width;
    c.height = pic.height;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(pic, 0, 0);
    pic.close();
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
    if (sum / (d.length / 4) > 110) return photo;
    for (let i = 0; i < d.length; i += 4) {
      const y = 255 - (0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!);
      d[i] = d[i + 1] = d[i + 2] = y;
    }
    g.putImageData(img, 0, 0);
    return (await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'))) ?? photo;
  } catch {
    return photo;
  }
}

/* A payment screen shows the amount in very large, thin figures between the name ("From Ravi", "To Asha", "Paid to …") and
   "Completed" / "Successful", and the photo reader often skips them. That strip is read again on its own, as one line of figures,
   and the result is put in as "₹<amount>" right after the name line. */
async function payAmount(w: W, img: Blob, lines: Line[]): Promise<string> {
  const head = lines.findIndex((l) => /^\s*(from|to|paid to|sent to|received from)\s+[A-Za-z]/i.test(l.text) && !/:/.test(l.text.slice(0, 6)));
  if (head < 0) return '';
  const done = lines.findIndex((l, i) => i > head && /completed|successful|success|received|paid\b/i.test(l.text));
  if (done < 0) return '';
  /* skip a phone number line right under the name */
  let from = head;
  if (/^\s*\+?\s*9\s*[17]|•|e{3,}/i.test(lines[head + 1]?.text ?? '') && head + 1 < done) from = head + 1;
  const top = lines[from]!.bbox.y1 + 2, bottom = lines[done]!.bbox.y0 - 2;
  if (bottom - top < 30) return '';
  const left = Math.min(...lines.map((l) => l.bbox.x0)), right = Math.max(...lines.map((l) => l.bbox.x1));
  try {
    await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.,' });
    const t = (await w.recognize(img, { rectangle: { left: Math.max(0, left - 20), top, width: right - left + 40, height: bottom - top } })).data.text.replace(/\s+/g, '');
    return /^\d[\d,]*(\.\d{1,2})?$/.test(t) ? t : '';
  } catch {
    return '';
  } finally {
    await w.setParameters({ tessedit_pageseg_mode: '6' /* the worker's own default */, tessedit_char_whitelist: '' }).catch(() => undefined);
  }
}

export const ocr: Ocr = {
  async readPhoto(photo, progress) {
    report = progress;
    const w = await start();
    const img = await lighter(photo);
    const { text, lines = [] } = (await w.recognize(img)).data;
    const amount = await payAmount(w, img, lines);
    if (!amount) return text;
    const name = lines.find((l) => /^\s*(from|to|paid to|sent to|received from)\s+[A-Za-z]/i.test(l.text))!.text.trim();
    return text.replace(name, name + '\n₹' + amount);
  },
};

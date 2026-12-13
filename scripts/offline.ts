import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

/* Every library packed into the app. Their licences must be given to people with the app. */
const LIBRARIES = ['react', 'react-dom', 'scheduler', 'dexie', 'lucide-react', 'qr', 'fake-indexeddb', 'hucre', 'pdfjs-dist', 'tesseract.js', 'tesseract.js-core', '@fontsource-variable/plus-jakarta-sans', '@fontsource-variable/fraunces', '@fontsource-variable/inter', '@fontsource-variable/figtree', '@fontsource-variable/manrope'];

/* what each part does in the app, in plain words, for the licences page (owner 13 Dec 2026: "should be written properly") */
const USE: Record<string, [string, string]> = {
  react: ['code', 'Draws every screen of the app.'],
  'react-dom': ['code', 'Puts those screens into the browser window.'],
  scheduler: ['code', 'Keeps the screens quick while the app works.'],
  dexie: ['code', "Keeps your budget safely in this device's storage."],
  'lucide-react': ['code', 'The small line icons on buttons and menus.'],
  qr: ['code', 'Makes and reads QR codes (Receive money, connecting the Companion).'],
  'fake-indexeddb': ['code', 'Holds the working copy of a budget on a computer while the Companion is connected.'],
  hucre: ['code', 'Reads and writes Excel files (importing entries, reports).'],
  'pdfjs-dist': ['code', 'Reads bank statements saved as PDF.'],
  'tesseract.js': ['code', 'Reads the text on a bill photo, on this device.'],
  'tesseract.js-core': ['code', 'The text-reading engine used for bill photos.'],
  '@fontsource-variable/plus-jakarta-sans': ['font', "Plus Jakarta Sans, the app's main text font."],
  '@fontsource-variable/fraunces': ['font', 'Fraunces, used for headings.'],
  '@fontsource-variable/inter': ['font', 'Inter, the "Modern" font choice.'],
  '@fontsource-variable/figtree': ['font', 'Figtree, the "Friendly" font choice.'],
  '@fontsource-variable/manrope': ['font', 'Manrope, the "Clear" font choice.'],
};
type Lic = { name: string; kind: string; use: string; version: string; licence: string; url: string; text: string };

/* the same parts as licences.txt, as data for the app's licences page */
function licenceList(): Lic[] {
  const list: Lic[] = [];
  for (const name of LIBRARIES) {
    const dir = resolve('node_modules', name);
    const pk = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string; license: string; homepage?: string; repository?: string | { url?: string } };
    const repo = typeof pk.repository === 'string' ? pk.repository : pk.repository?.url ?? '';
    const url = (pk.homepage || repo).replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://');
    const text = ['LICENSE', 'LICENSE.md', 'LICENSE-MIT', 'NOTICE'].map((f) => join(dir, f)).filter((f) => existsSync(f)).map((f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n').trim()).join('\n\n');
    const [kind, use] = USE[name] ?? ['code', ''];
    /* a font is listed by its name ('Inter'), what it is used for after the comma */
    const font = kind === 'font' ? /^([^,]+), (.)(.*)$/.exec(use) : null;
    list.push({ name: font ? font[1]! : name, kind, use: font ? font[2]!.toUpperCase() + font[3]! : use, version: pk.version, licence: pk.license.replace(/^\((.*)\)$/, '$1'), url: url.startsWith('http') ? url : '', text });
  }
  const extra = resolve('scripts', 'licences');
  if (existsSync(extra)) for (const f of readdirSync(extra).filter((x) => x.endsWith('.txt')).sort()) {
    const m = /^(.*) \((.*)\)\.txt$/.exec(f);
    const text = readFileSync(join(extra, f), 'utf8').replace(/\r\n/g, '\n').trim();
    const url = /https?:\/\/[^\s)]+/.exec(text)?.[0] ?? '';
    const use = /finassets/i.test(f) ? 'Logos of banks, payment apps and card networks, shown beside account names.' : /simple icons/i.test(f) ? 'Logos of shops and services, shown beside names.' : /tesseract/i.test(f) ? 'The English language data used to read bill photos.' : '';
    list.push({ name: m?.[1] ?? f.replace(/\.txt$/, ''), kind: 'data', use, version: '', licence: m?.[2] ?? '', url, text });
  }
  return list;
}

function licences(): string {
  const parts = ['This app uses these open-source libraries. Thank you to the people who make them.'];
  for (const name of LIBRARIES) {
    const dir = resolve('node_modules', name);
    const { version, license } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string; license: string };
    const texts = ['LICENSE', 'LICENSE.md', 'LICENSE-MIT', 'NOTICE'].map((f) => join(dir, f)).filter((f) => existsSync(f)).map((f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n').trim());
    if (!texts.length) throw new Error('No licence text found for ' + name);
    parts.push(`${'='.repeat(60)}\n${name} ${version} (${license})\n${'='.repeat(60)}\n\n${texts.join('\n\n')}`);
  }
  /* parts that are not libraries: the logos and the bill-reading data (scripts/licences, legal review 6 Dec 2026) */
  const extra = resolve('scripts', 'licences');
  if (existsSync(extra)) for (const f of readdirSync(extra).filter((x) => x.endsWith('.txt')).sort()) {
    parts.push(`${'='.repeat(60)}\n${f.replace(/\.txt$/, '')}\n${'='.repeat(60)}\n\n${readFileSync(join(extra, f), 'utf8').replace(/\r\n/g, '\n').trim()}`);
  }
  return parts.join('\n\n') + '\n';
}

/* Writes licences.txt, then sw.js with the list of every app file and its SHA-256. */
export function offline(folder: string, name: string): Plugin {
  let out = '';
  return {
    name: 'offline-files',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir, folder);
    },
    closeBundle() {
      writeFileSync(join(out, 'licences.txt'), licences());
      writeFileSync(join(out, 'licences.json'), JSON.stringify(licenceList()));
      /* bill photos: Tesseract's worker, engine and English data under ocr/, fetched only when a photo is read */
      if (existsSync(resolve('node_modules', 'tesseract.js'))) {
        mkdirSync(join(out, 'ocr'), { recursive: true });
        for (const [from, to] of [['tesseract.js/dist/worker.min.js', 'worker.min.js'], ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
          ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'], ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz']] as const) copyFileSync(resolve('node_modules', from), join(out, 'ocr', to));
      }
      const files: [string, string][] = [];
      const walk = (dir: string): void => {
        for (const f of readdirSync(dir).sort()) {
          const path = join(dir, f);
          if (statSync(path).isDirectory()) { if (relative(out, path) !== 'ocr') walk(path); }
          else if (f !== 'sw.js') files.push([relative(out, path).replace(/\\/g, '/'), createHash('sha256').update(readFileSync(path)).digest('hex')]);
        }
      };
      walk(out);
      const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
      const sw = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
        .replace('__NAME__', () => name).replace('__VERSION__', () => version).replace('/*FILES*/[]', () => JSON.stringify(files));
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}

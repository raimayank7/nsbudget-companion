/* Reads a bank statement file on this device: CSV, Excel (.xlsx, .xls, .ods) or a PDF with text. Nothing is uploaded.
   The PDF and Excel readers are loaded only when such a file is chosen. A scanned PDF (a picture) has no text and cannot be read. */
import { PlainError } from '../core/model';
import { readRows } from './plan';
import { Statement } from './statement';
import { fromPdf, fromRows, type UpiStatement } from './upiapps';

/* What a statement file holds: the rows of a table, and for PhonePe, Google Pay or Paytm the payments themselves (src/import/upiapps.ts). */
export type Read = { rows: unknown[][]; upi: UpiStatement | null };

/* A PDF with a password. again = the password typed was wrong. The password is used only to open the file and is never saved. */
export class NeedPassword extends Error {
  constructor(readonly again: boolean) {
    super('password');
  }
}

export class CannotRead extends PlainError {}

type Item = { str: string; transform: number[]; width: number; height: number };

/* The PDF reader (PDF.js 6) needs a recent browser (about Chrome 122, Firefox 131, Safari 18.4). Older ones get a clear message
   instead of a broken import (owner 11 Dec 2026: every browser). Excel and CSV statements work everywhere. */
const pdfReady = (): boolean => typeof (globalThis as Record<string, unknown>).Iterator === 'function' && typeof (AbortSignal as unknown as Record<string, unknown>).any === 'function';

async function pdfRows(file: File, password?: string): Promise<Read> {
  if (!pdfReady()) throw new CannotRead('This browser is too old to read PDF statements. Download the statement from your bank as Excel or CSV and import that, or update the browser.');
  /* the 'legacy' build brings its own stand-ins for the newest built-ins, which most phones do not have yet */
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;
  const data = new Uint8Array(await file.arrayBuffer());
  /* PDF.js 6 no longer turns font data into code (the CVE-2024-4367 problem), and the app's rules block that too. */
  const task = pdfjs.getDocument({ data, ...(password !== undefined && { password }) });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err?.name === 'PasswordException') throw new NeedPassword(err.code === 2);
    throw new CannotRead('This PDF could not be opened. It may be damaged.');
  }
  const pages: unknown[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const text = await (await doc.getPage(n)).getTextContent();
    pages.push(Statement.pdfLines(text.items.filter((x): x is typeof x & Item => 'str' in x)));
  }
  await task.destroy();
  const upi = fromPdf(pages as Parameters<typeof fromPdf>[0]);
  if (upi) return { rows: [], upi };
  const rows = Statement.pdfTable(pages) as unknown[][];
  if (!rows.some((r) => r.some((c) => String(c ?? '').trim()))) throw new CannotRead('This PDF has no text that can be read. It may be a scanned picture. Download the statement as CSV or Excel from your bank instead.');
  return { rows, upi: null };
}

async function sheetRows(file: File): Promise<Read> {
  const { read } = await import('hucre');
  let book;
  try {
    book = await read(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new CannotRead('This spreadsheet could not be opened. If it has a password, open it in Excel, save a copy without one, and try again.');
  }
  /* A PhonePe or Paytm download; else the sheet with the most statement lines. */
  for (const sheet of book.sheets) {
    const upi = fromRows(sheet.rows as unknown[][]);
    if (upi) return { rows: [], upi };
  }
  let best: unknown[][] = [];
  let most = -1;
  for (const sheet of book.sheets) {
    const rows = sheet.rows as unknown[][];
    const n = readRows(rows).lines.length;
    if (n > most) {
      most = n;
      best = rows;
    }
  }
  return { rows: best, upi: null };
}

/* An Excel file under another name: PhonePe calls its Excel download .csv. Excel files start with PK (a zip) or D0 CF 11 E0 (old .xls). */
async function isExcel(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0);
}

export async function statementOf(file: File, password?: string): Promise<Read> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return pdfRows(file, password);
  if (/\.(xlsx|xls|xlsm|ods)$/.test(name) || await isExcel(file)) return sheetRows(file);
  if (/\.(csv|txt|tsv)$/.test(name) || file.type.startsWith('text/')) return { rows: Statement.csvRows(await file.text()) as unknown[][], upi: null };
  throw new CannotRead('Choose a CSV, Excel or PDF statement.');
}

/* Every sheet of a workbook, for importing your own sheet (a CSV is one sheet). */
export async function sheetsOf(file: File): Promise<{ name: string; rows: unknown[][] }[]> {
  const name = file.name.toLowerCase();
  /* an Excel file under a .csv name (PhonePe) is read as Excel */
  const excel = await isExcel(file);
  if (!excel && (/\.(csv|txt|tsv)$/.test(name) || file.type.startsWith('text/'))) return [{ name: file.name, rows: Statement.csvRows(await file.text()) as unknown[][] }];
  if (!excel && !/\.(xlsx|xls|xlsm|ods)$/.test(name)) throw new CannotRead('Choose an Excel or CSV file.');
  const { read } = await import('hucre');
  let book;
  try {
    book = await read(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new CannotRead('This spreadsheet could not be opened. If it has a password, open it in Excel, save a copy without one, and try again.');
  }
  return book.sheets.map((s: { name?: string; rows: unknown }, i: number) => ({ name: s.name || 'Sheet ' + (i + 1), rows: s.rows as unknown[][] })).filter((s: { rows: unknown[][] }) => s.rows.length);
}

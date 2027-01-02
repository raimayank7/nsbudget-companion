/* Statements from UPI apps: PhonePe, Google Pay and Paytm (owner 7 Dec 2026, work list B2).
   These apps do not write a bank statement: each line is a payment with a name ("Paid to Raju Kirana", "Received from Asha"),
   an amount without a balance, and the bank account or UPI Circle that paid. This file turns such a statement into the same
   lines a bank statement gives (date, narration, reference, money out, money in), so the rest of the import (categories,
   possible duplicates, undo) works unchanged. The name comes from the app itself, not guessed from the narration.
     fromRows(rows)  an Excel download: Paytm (sheet "Passbook Payment History") and PhonePe (sheet "in"; PhonePe names it .csv
                     but it is an Excel file)
     fromPdf(pages)  the PDF of any of the three; pages = Statement.pdfLines() of every page
     linesOf(s, via) the lines the import checks, with the name the app gives; only the payments made through `via` when given
     accounts(s)     the accounts the payments went through, most used first ("ICICI Bank - 16", "UPI Circle")
   Layouts were taken from real statements of December 2026, read on the owner's PC only. Nothing of them is kept here; the tests
   use made-up lines in the same layout. */

import type { Line } from './plan';
import { dayOf, iso, MON } from '../core/daytext';

export { dayOf };

export type UpiApp = 'paytm' | 'phonepe' | 'gpay';
export type UpiLine = { date: string; time: string; what: string; name: string; dir: 'in' | 'out'; amount: number; ref: string; upi: string; via: string; note: string };
export type UpiStatement = { app: UpiApp; lines: UpiLine[] };
type Item = { x: number; x2: number; s: string };
type PdfLine = { y: number; items: Item[] };

const APPNAME: Record<UpiApp, string> = { paytm: 'Paytm', phonepe: 'PhonePe', gpay: 'Google Pay' };
export const appName = (a: UpiApp): string => APPNAME[a];

/* "₹1,234.50", "- Rs.999", "+ Rs.9", "-1,234.00", 1234 -> the number and its sign (0 when none is written) */
function money(v: unknown): { n: number; sign: number } {
  if (typeof v === 'number') return { n: Math.abs(v), sign: Math.sign(v) };
  const s = String(v ?? '').replace(/\s+/g, '');
  const m = s.match(/([+-])?(?:₹|rs\.?|inr)?([+-])?(\d[\d,]*(?:\.\d+)?)/i);
  if (!m) return { n: NaN, sign: 0 };
  const sg = m[1] || m[2];
  return { n: Number(m[3]!.replace(/,/g, '')), sign: sg === '-' ? -1 : sg === '+' ? 1 : 0 };
}
const clean = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();
const INWORDS = /^(received|credited|refund|cashback|money received|reward|reversal|reversed)/i;
/* who the money went to or came from, out of "Paid to X", "Received from X", "Transfer to X", "Payment to X", "Bill Payment of X" */
function nameOf(what: string): string {
  const m = what.match(/^(?:paid to|payment to|transfer(?:red)? to|sent to|received from|money received from|money sent to|refund from|cashback from|bill payment of|bill paid to|paid for|recharge of)\s+(.+)$/i);
  if (m) return m[1]!.trim();
  if (/^mobile recharged/i.test(what)) return what.replace(/^mobile recharged\s*/i, 'Mobile recharge ').trim();
  return what;
}
function line(date: string, time: string, what: string, amt: { n: number; sign: number }, type: string, extra: Partial<UpiLine>): UpiLine | null {
  if (!date || !(amt.n > 0)) return null;
  const t = type.toLowerCase();
  const dir = amt.sign < 0 || /debit/.test(t) ? 'out' : amt.sign > 0 || /credit/.test(t) ? 'in' : INWORDS.test(what) ? 'in' : 'out';
  /* an Excel file keeps a UTR as a number, which drops its leading zeros: drop them everywhere so both downloads match */
  const ref = (extra.ref ?? '').replace(/^0+(?=\d+$)/, '');
  return { date, time, what, name: nameOf(what), dir, amount: Math.round(amt.n * 100) / 100, upi: '', via: '', note: '', ...extra, ref };
}

/* ---------- Excel ---------- */
const cells = (r: unknown[]): string[] => (r ?? []).map((c) => clean(c).toLowerCase());
export function fromRows(rows: unknown[][]): UpiStatement | null {
  for (let h = 0; h < Math.min(rows.length, 30); h++) {
    const c = cells(rows[h]!);
    const at = (re: RegExp): number => c.findIndex((x) => re.test(x));
    const dI = at(/^date$/), tI = at(/^time$/), wI = at(/^transaction details$/), aI = at(/^amount$/);
    if (dI < 0 || wI < 0 || aI < 0) continue;
    const typeI = at(/^transaction type$/), accI = at(/^your account$/), instI = at(/credit\/debit (instrument|information)/);
    const paytm = accI >= 0 || at(/upi ref no/) >= 0, phonepe = typeI >= 0 && (instI >= 0 || at(/^utr$/) >= 0);
    if (!paytm && !phonepe) continue;
    const upiI = at(/^other transaction details/), refI = paytm ? at(/upi ref no/) : at(/^utr$/), noteI = at(/^remarks$/), tagI = at(/^tags$/), comI = at(/^comment$/);
    const out: UpiLine[] = [];
    for (const r of rows.slice(h + 1)) {
      const get = (i: number): string => (i >= 0 ? clean(r?.[i]) : '');
      const via = paytm ? get(accI) : get(instI).replace(/^(paid by|credited to|debited from)\s*/i, '');
      const note = [get(noteI), get(tagI).replace(/^#\s*[^\p{L}\p{N}]*/u, ''), get(comI)].filter((x) => x && !/^payment$/i.test(x)).join(' · ');
      /* the reader's dates are UTC wall time, and a day number's time of day must not round into the next day */
      const d = r?.[dI];
      const day = d instanceof Date && !isNaN(+d) ? d.toISOString() : typeof d === 'number' ? Math.floor(d + 1e-7) : d;
      const l = line(dayOf(day), get(tI).replace(/^time:/, ''), get(wI), money(r?.[aI]), get(typeI), { ref: get(refI).replace(/^int:/, ''), upi: get(upiI), via, note });
      if (l) out.push(l);
    }
    return out.length ? { app: paytm ? 'paytm' : 'phonepe', lines: out } : null;
  }
  return null;
}

/* ---------- PDF ---------- */
const KEYS = /^(upi id|upi ref|upi transaction id|transaction id|utr|paid by|credited to|debited from|tag|note)\b/i;
const DSTART = /^(\d{1,2} [A-Za-z]{3,4}\b|[A-Za-z]{3,4}\.? \d{1,2},)/;
type Col = 'date' | 'what' | 'note' | 'acc' | 'type' | 'amt';

/* the columns, from the heading line ("Date & Time | Transaction Details | Notes & Tags | Your Account | Amount") */
function headCols(l: PdfLine): { x: number; col: Col }[] | null {
  const t = l.items.map((i) => i.s).join(' ').toLowerCase();
  if (!/amount/.test(t) || !/(transaction|details)/.test(t)) return null;
  const groups: { x: number; x2: number; s: string }[] = [];
  for (const it of [...l.items].sort((a, b) => a.x - b.x)) {
    const g = groups[groups.length - 1];
    if (g && it.x - g.x2 < 25) { g.s += ' ' + it.s; g.x2 = it.x2; } else groups.push({ ...it });
  }
  const cols = groups.map((g) => {
    const s = g.s.toLowerCase();
    const col: Col = /amount/.test(s) ? 'amt' : /^type/.test(s) ? 'type' : /account/.test(s) ? 'acc' : /note|tag/.test(s) ? 'note' : /date|time/.test(s) ? 'date' : 'what';
    return { x: g.x, col };
  });
  if (cols[0]!.col !== 'date') cols.unshift({ x: 0, col: 'date' });
  cols[0]!.x = -1e9;
  return cols;
}
const colOf = (cols: { x: number; col: Col }[], x: number): Col => {
  let c: Col = 'date';
  for (const k of cols) if (x + 8 >= k.x) c = k.col;
  return c;
};

function whichApp(text: string): UpiApp | null {
  if (/utr no\.?|credited to|transaction statement for \d{10}/i.test(text) && /\b(debit|credit)\b/i.test(text)) return 'phonepe';
  if (/paytm/i.test(text) && /upi ref no/i.test(text)) return 'paytm';
  if (/upi transaction id/i.test(text) || /google pay/i.test(text)) return 'gpay';
  return null;
}

/* Paytm prints "17 Nov" with no year: the year comes from the period in the heading ("7 Nov'26 - 6 Dec'26"), else from `year` */
function periodOf(text: string): { from: string; to: string } | null {
  const m = text.match(/(\d{1,2}) ([A-Za-z]{3,4})[a-z]*\s*'?\s*(\d{2,4})\s*-\s*(\d{1,2}) ([A-Za-z]{3,4})[a-z]*\s*'?\s*(\d{2,4})/);
  if (!m) return null;
  const a = iso(+m[3]!, MON[m[2]!.toLowerCase()] ?? 0, +m[1]!), b = iso(+m[6]!, MON[m[5]!.toLowerCase()] ?? 0, +m[4]!);
  return a && b ? { from: a, to: b } : null;
}
function withYear(s: string, period: { from: string; to: string } | null, today: string): string {
  const d = dayOf(s);
  if (d) return d;
  const m = s.match(/^(\d{1,2}) ([A-Za-z]{3,4})/);
  if (!m || !MON[m[2]!.toLowerCase()]) return '';
  const mo = MON[m[2]!.toLowerCase()]!, day = +m[1]!;
  const ys = period ? [+period.to.slice(0, 4), +period.from.slice(0, 4)] : [+today.slice(0, 4), +today.slice(0, 4) - 1];
  for (const y of ys) {
    const v = iso(y, mo, day);
    if (v && (period ? v >= period.from && v <= period.to : v <= today)) return v;
  }
  return iso(ys[0]!, mo, day);
}

const localToday = (n = new Date()): string => iso(n.getFullYear(), n.getMonth() + 1, n.getDate());
/* a figure with a currency or a sign: a wide one is right-aligned and can start well left of the Amount heading */
const MONEYISH = /^\s*(?:[+-]?\s*(?:₹|rs\.?|inr)|[+-])\s*[+-]?\s*\d[\d,]*(\.\d+)?\s*$/i;
export function fromPdf(pages: PdfLine[][], today = localToday()): UpiStatement | null {
  const all = pages.flat();
  const text = all.map((l) => l.items.map((i) => i.s).join(' ')).join('\n');
  const app = whichApp(text);
  if (!app) return null;
  const period = periodOf(text);
  type Block = Record<Col, string[]>;
  const blocks: Block[] = [];
  for (const page of pages) {
    let cols: { x: number; col: Col }[] | null = null;
    let cur: Block | null = null;
    for (const l of page) {
      const h = headCols(l);
      if (h) { cols = h; cur = null; continue; }
      if (!cols) continue;
      const txt = l.items.map((i) => i.s).join(' ');
      if (/^page \d+ of \d+/i.test(txt.trim()) || /^(note|disclaimer)\b.*\b(statement|google|paytm|phonepe)\b/i.test(txt)) { cur = null; continue; }
      const parts: Partial<Record<Col, string>> = {};
      const last = cols[cols.length - 1]!;
      for (const it of l.items) { const c = last.col === 'amt' && it.x2 > last.x + 8 && MONEYISH.test(it.s) ? 'amt' : colOf(cols, it.x); parts[c] = parts[c] ? parts[c] + ' ' + it.s : it.s; }
      if (parts.date && DSTART.test(parts.date)) { cur = { date: [], what: [], note: [], acc: [], type: [], amt: [] }; blocks.push(cur); }
      if (!cur) continue;
      for (const c of Object.keys(parts) as Col[]) cur[c].push(parts[c]!);
    }
  }
  const lines: UpiLine[] = [];
  for (const b of blocks) {
    const dt = b.date.join(' ');
    const dm = dt.match(/^(.*?\d{4}|\d{1,2} [A-Za-z]{3,4})\b\s*(.*)$/);
    const date = withYear(dm ? dm[1]! : dt, period, today);
    const time = clean(dm ? dm[2] : '');
    /* the details: the first lines up to a "UPI ID:" / "Transaction ID" line are the description, the rest are keys */
    const what: string[] = [];
    let rest = '';
    let keys = false;
    for (const w of b.what) { if (!keys && KEYS.test(w)) keys = true; if (keys) rest += ' ' + w; else what.push(w); }
    rest = clean(rest);
    const notes = clean(b.note.join(' '));
    const grab = (re: RegExp, s = rest): string => (s.match(re)?.[1] ?? '').trim();
    const ref = grab(/upi ref no:?\s*(\d+)/i) || grab(/upi transaction id:?\s*(\d+)/i) || grab(/utr no\.?:?\s*(\d+)/i) || grab(/transaction id:?\s*(\S+)/i);
    const upi = grab(/upi id:?\s*(\S+)/i);
    const via = clean(b.acc.join(' ')) || grab(/(?:paid by|credited to|debited from)\s+(.+?)(?=\s+(?:upi|transaction|utr)\b|$)/i);
    const note = [grab(/note:?\s*(.+?)(?=\s+tag:|$)/i, notes), grab(/tag:?[^\p{L}\p{N}]*(.+)$/iu, notes)].filter((x) => x && !/^payment$/i.test(x)).join(' · ');
    const l = line(date, time, clean(what.join(' ')), money(b.amt.join(' ')), b.type.join(' '), { ref, upi, via, note });
    if (l) lines.push(l);
  }
  return lines.length ? { app, lines } : null;
}

/* ---------- into a bank-style table ---------- */
export function accounts(s: UpiStatement): { via: string; count: number }[] {
  const n = new Map<string, number>();
  for (const l of s.lines) n.set(l.via, (n.get(l.via) ?? 0) + 1);
  return [...n].map(([via, count]) => ({ via, count })).sort((a, b) => b.count - a.count);
}
/* The narration reads like a bank's UPI line ("UPI/Raju Kirana/raju@ybl/Groceries"); the name is passed on as it is. */
export function linesOf(s: UpiStatement, via?: string): Line[] {
  /* the apps list the newest first: oldest first here, like a bank statement */
  const list = s.lines.filter((l) => via === undefined || l.via === via).map((l, n) => ({ l, n }));
  list.sort((a, b) => a.l.date.localeCompare(b.l.date) || b.n - a.n);
  return list.map(({ l }, i) => ({
    i, date: l.date, desc: ['UPI', l.name, l.upi, l.note].filter(Boolean).join('/'), ref: l.ref,
    dr: l.dir === 'out' ? l.amount : 0, cr: l.dir === 'in' ? l.amount : 0, bal: null, who: l.name,
  }));
}

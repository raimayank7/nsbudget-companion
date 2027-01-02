/* Fill an entry from a bank SMS or a UPI app message the person pastes (owner 6 Dec 2026). A web app cannot read SMS by itself, so the
   person copies the message and pastes it. Read on this device only. Nothing is guessed when a part is not in the message. */

import { toUnits } from './money';
const MON: Record<string, number> ={ jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number): string => String(n).padStart(2, '0');
function ok(y: number, m: number, d: number): string {
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100)) return '';
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : '';
}
/* Indian messages write the day first: 05-12-26, 05/12/2026, 5 Dec 2026, 05-Dec-26, or 2026-12-05. */
export function dateOf(s: string): string {
  let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return ok(+m[1]!, +m[2]!, +m[3]!);
  if ((m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2,4})/))) return ok(+m[3]!, +m[2]!, +m[1]!);
  if ((m = s.match(/^(\d{1,2})[-/. ]?([A-Za-z]{3,9})[-/. ,]*(\d{2,4})/))) { const mo = MON[m[2]!.toLowerCase().slice(0, m[2]!.toLowerCase().startsWith('sept') ? 4 : 3)]; return mo ? ok(+m[3]!, mo, +m[1]!) : ''; }
  return '';
}
/* Names compared without case, spaces, signs or words like Pvt Ltd. */
export const nameKey = (s: string): string => s.toLowerCase().replace(/\b(pvt|private|ltd|limited|llp|inc|co|company|the|stores?|shop)\b/g, '').replace(/[^a-z0-9]+/g, '');

export type Message = { dir: 'in' | 'out' | ''; amount: number; payee: string; date: string; last4: string; ref: string };

const AMOUNT = /(?:(?<![a-z])rs\.?|(?<![a-z])inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)|([0-9][0-9,]*\.[0-9]{2})\s*(?:rs|inr)\b/i;
const OUT = /\b(debited|debit(?!\s*card)|spent|sent|paid|withdrawn|withdrawal|purchase|transferred to|txn of|payment of|deducted|charged)\b/i;
const IN = /\b(credited|credit(?!\s*card)|received|deposited|refund(?:ed)?|reversed|added to)\b/i;

const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/^[\s:.,-]+|[\s:.,-]+$/g, '').trim();
const title = (s: string): string => (s === s.toUpperCase() && /[A-Z]{3}/.test(s) ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s);

/* A UPI id names the person or shop before the @: ramesh.kumar@okaxis -> Ramesh Kumar; numbers alone say nothing. */
function fromVpa(v: string): string {
  const local = v.split('@')[0] ?? '';
  if (!/[a-z]{3}/i.test(local)) return '';
  const words = local.replace(/[._-]+/g, ' ').replace(/\d+/g, ' ').trim();
  return words ? title(words.toUpperCase()) : '';
}

export function readMessage(text: string): Message {
  const t = text.replace(/\s+/g, ' ').trim();
  const m = t.match(AMOUNT);
  const amount = m ? toUnits(parseFloat((m[1] ?? m[2] ?? '').replace(/,/g, ''))) : 0;
  /* the first word that says which way the money went */
  const o = t.search(OUT), i = t.search(IN);
  const dir: Message['dir'] = o < 0 && i < 0 ? '' : o < 0 ? 'in' : i < 0 ? 'out' : o < i ? 'out' : 'in';
  /* the date: the first piece that reads as one */
  let date = '';
  /* also without separators, as SBI writes UPI dates: 05Dec26 */
  for (const c of t.match(/\b\d{1,2}[-/. ](?:\d{1,2}|[A-Za-z]{3,9})[-/. ,]*\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}(?:[Jj][Aa][Nn]|[Ff][Ee][Bb]|[Mm][Aa][Rr]|[Aa][Pp][Rr]|[Mm][Aa][Yy]|[Jj][Uu][Nn]|[Jj][Uu][Ll]|[Aa][Uu][Gg]|[Ss][Ee][Pp]|[Oo][Cc][Tt]|[Nn][Oo][Vv]|[Dd][Ee][Cc])\d{2,4}\b/g) ?? []) {
    date = dateOf(c);
    if (date) break;
  }
  const last4 = (t.match(/\b(?:a\/?c|acct|account|card|ac)\b[^0-9]{0,20}?(?:[x*]+\s*)?(\d{3,6})\b/i)?.[1] ?? '').slice(-4);
  const ref = t.match(/\b(?:upi\s*ref(?:erence)?|ref(?:erence)?|rrn|txn\s*id|utr)\b(?:[\s.]*(?:number|no)(?![a-z])\.?)?[\s:#.-]*([A-Za-z0-9]{6,22})/i)?.[1] ?? '';
  let payee = '';
  const pick = (re: RegExp): void => {
    if (payee) return;
    const x = t.match(re)?.[1];
    if (!x) return;
    const v = tidy(x);
    if (/@/.test(v)) payee = fromVpa(v);
    else if (v && !/^(a\/?c|acct|account|your|the|ur)\b/i.test(v) && /[a-z]/i.test(v)) payee = title(v);
  };
  if (dir === 'out') {
    pick(/\bto\s+vpa\s+(\S+@\S+?)(?=[\s(.,]|$)/i);
    pick(/\b(?:paid|sent)\s+(?:rs\.?|inr|₹)?\s*[0-9.,]*\s*to\s+([A-Za-z][A-Za-z0-9 .&'-]{1,40}?)(?=\s+(?:on|ref|via|using|from|upi|at)\b|[.(,]|$)/i);
    pick(/\bat\s+([A-Za-z0-9][A-Za-z0-9 .&'*-]{1,40}?)(?=\s+(?:on|ref|via|using|txn|avl|available)\b|[.(,]|$)/i);
    pick(/\bto\s+([A-Za-z][A-Za-z0-9 .&'-]{1,40}?)(?=\s+(?:on|ref|via|using|upi|from)\b|[.(,]|$)/i);
    pick(/\binfo[:\s]+(?:upi\/)?([A-Za-z][A-Za-z0-9 .&'-]{1,40}?)(?=[/.(,]|$)/i);
  } else if (dir === 'in') {
    pick(/\bfrom\s+vpa\s+(\S+@\S+?)(?=[\s(.,]|$)/i);
    pick(/\blinked to vpa\s+(\S+@\S+?)(?=[\s(.,]|$)/i);
    /* a dot inside "Rs.500" or "500.00" does not end the sentence */
    pick(/\b(?:received|credited)\b(?:[^.]|(?<=\brs)\.|\.(?=\d))*?\bfrom\s+([A-Za-z][A-Za-z0-9 .&'-]{1,40}?)(?=\s+(?:on|ref|via|upi)\b|[.(,]|$)/i);
    pick(/\bby\s+(?!(?:rs|inr|a\/?c|cash|upi)\b)([A-Za-z][A-Za-z0-9 .&'-]{1,40}?)(?=\s+(?:on|ref|via|upi)\b|[.(,]|$)/i);
  }
  if (/^(upi|imps|neft|rtgs|ach|nach|pos|ecom|bank)$/i.test(payee)) payee = '';
  return { dir, amount, payee: payee.slice(0, 80), date, last4, ref };
}

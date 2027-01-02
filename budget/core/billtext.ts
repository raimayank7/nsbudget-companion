/* What a bill photo says, from the text read off it (owner 6 Dec 2026): the total, the date and the shop. Nothing is guessed when
   the text does not show it; the person checks the entry before saving. */
import { toUnits } from './money';
import { dateOf } from './sms';

export type BillText = { amount: number; date: string; shop: string };

const NUM = /(?:rs\.?|inr|₹)?\s*([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+\.[0-9]{1,2}|[0-9]{2,7})(?![0-9])/gi;
const TOTAL = /\b(grand\s*total|net\s*(?:amount|total|payable|amt)|total\s*(?:amount|amt|payable|due|rs|inr)?|amount\s*(?:payable|due|paid)|to\s*pay|bill\s*amount|payable)\b/i;
const NOT_TOTAL = /\b(sub\s*-?\s*total|total\s*(?:qty|quantity|items?|savings?|discount|tax|gst|cgst|sgst|mrp)|you\s*saved|saving)\b/i;
const STRONG = /\b(grand\s*total|net\s*(?:amount|total|payable|amt)|amount\s*payable|to\s*pay|bill\s*amount)\b/i;
const NOT_SHOP = /\b(tax\s*invoice|invoice|bill\s*(?:no|of\s*supply)|cash\s*memo|receipt|gstin|gst\s*no|phone|ph\.?|tel|mobile|date|time|table|order|token|welcome|thank)\b/i;

const amountsIn = (line: string): number[] => [...line.matchAll(NUM)].map((m) => parseFloat(m[1]!.replace(/,/g, ''))).filter((n) => n > 0 && n < 1e7);

export function readBill(text: string): BillText {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  /* the total: the line that says so (grand total and net amount first), its last number */
  let best = 0, rank = -1;
  for (const l of lines) {
    if (!TOTAL.test(l) || NOT_TOTAL.test(l)) continue;
    const n = amountsIn(l).at(-1);
    if (!n) continue;
    /* "Amount paid" is often the cash handed over, so it counts only when no total line is there */
    const r = STRONG.test(l) ? 2 : /amount\s*paid/i.test(l) && !/total/i.test(l) ? 0 : 1;
    if (r > rank || (r === rank && n > best)) { best = n; rank = r; }
  }
  /* no total line: the biggest amount with paise on the bill */
  if (!best) best = Math.max(0, ...lines.flatMap((l) => [...l.matchAll(/(?<![0-9,])([0-9]{1,3}(?:,[0-9]{2,3})+\.[0-9]{2}|[0-9]+\.[0-9]{2})(?![0-9])/g)].map((m) => parseFloat(m[1]!.replace(/,/g, '')))));
  let date = '';
  for (const l of lines) {
    for (const c of l.match(/\b\d{1,2}[-/. ](?:\d{1,2}|[A-Za-z]{3,9})[-/. ,]*\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g) ?? []) {
      date = dateOf(c);
      if (date) break;
    }
    if (date) break;
  }
  const top = lines.slice(0, 6).find((l) => /[A-Za-z]{3}/.test(l) && !NOT_SHOP.test(l) && !/\d{5,}/.test(l) && l.replace(/[^A-Za-z]/g, '').length >= 3);
  const shop = top ? (top === top.toUpperCase() ? top.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : top).replace(/[^A-Za-z0-9 &.'-]/g, '').trim().slice(0, 80) : '';
  return { amount: toUnits(best), date, shop };
}

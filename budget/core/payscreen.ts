/* A payment screenshot shared from PhonePe, Google Pay, Paytm or a bank app (work list, 7 Dec 2026): the text the phone's photo
   reader found becomes the same parts a bank message gives (amount, who, money in or out, date, reference, account digits), so the
   new entry fills the same way. Read on this device only. Returns null when the text does not look like a payment screen, so a
   shop bill photo still goes to the bill reader. The photo reader often reads "₹" as "%", "Z", "2" or "X"; amounts are taken from
   a line with a money sign or a line that holds only a number. Amounts in paise. */
import { toUnits } from './money';
import { dayOf } from './daytext';
import type { Message } from './sms';

const SCREEN = /paid to|payment (successful|completed|done)|transaction successful|paid successfully|money (sent|received)|received from|sent to|upi (transaction )?id|upi ref|utr\b|transfer details|debited from|credited to/i;
const LINES = (t: string): string[] => t.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
const money = (s: string): number => {
  const n = parseFloat(s.replace(/[,\s]/g, ''));
  return isFinite(n) && n > 0 && n < 1e9 ? toUnits(n) : 0;
};
/* month names only, so a masked phone number such as "+91 eoeee 01234" is not taken for a date */
const DATE = /(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6},?\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}\s+\d{1,2},\s+\d{4}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i;

function cleanName(s: string): string {
  return s
    .replace(/\b[\w.-]+@[a-z]+\b/gi, '')          /* a UPI ID */
    .replace(/\+?91[\s-]?\d{10}\b|\b\d{10}\b/g, '') /* a phone number */
    .replace(/\b(banking name|verified|upi id|upi|to|from)\s*:?/gi, ' ')
    .replace(/[^A-Za-z0-9&.' ऀ-ൿ-]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/\b([A-Z])([A-Z]+)\b/g, (_, a: string, b: string) => a + b.toLowerCase());   /* RAJU KIRANA -> Raju Kirana */
}

export function readPayScreen(text: string): Message | null {
  const lines = LINES(text);
  const all = lines.join('\n');
  if (!SCREEN.test(all)) return null;
  /* money in or out */
  /* Google Pay shows "From <name>" or "To <name>" as the first line above the amount (owner's screenshot, 9 Dec 2026) */
  const at = lines.findIndex((l) => /^(from|to)\s+[A-Za-z]/i.test(l));
  const first = at >= 0 ? lines[at]!.toLowerCase() : '';
  const paidOut = /paid to|sent to|payment to|debited from/i.test(all);
  /* a "From <bank>" line on a "Paid to" screen is the payer's own bank; "To <name>" on a received screen is the person */
  const head = first.startsWith('from') && paidOut ? '' : first.startsWith('to') && /money received|you received|payment received|received from/i.test(all) && !paidOut ? '' : first;
  const dir: Message['dir'] = head.startsWith('from') ? 'in' : head.startsWith('to') ? 'out'
    : /received from|money received|credited to|you received|payment received/i.test(all) && !paidOut ? 'in' : 'out';
  /* start below the head line, unless an amount with a money sign is already above it */
  const start = head && !lines.slice(0, at).some((l) => /(?:₹|\brs\.?|\binr)\s*\d/i.test(l)) ? at : 0;
  /* amount: a money sign, else a line with only a number; the biggest such amount near the top wins over small fees */
  let amount = 0;
  /* when the screen starts with "From <name>" / "To <name>", the amount comes after it: stray marks from a photo above it are skipped */
  for (const l of lines.slice(start)) {
    /* the big amount on its own line; the photo reader may turn ₹ into a stray mark such as ° or ~ */
    const alone = l.match(/^[^\w\s]?\s*([\d,]+(?:\.\d{1,2})?)$/);
    const m = l.match(/(?:₹|\brs\.?|inr|%|\bz)\s*([\d,]+(?:\.\d{1,2})?)\b/i) ?? (alone && alone[1]!.replace(/[,.]/g, '').length <= 8 ? alone : null);
    if (m) { amount = money(m[1]!); if (amount) break; }
  }
  /* who: after "Paid to" / "To" / "Received from" / "From", on the same line or the next one */
  let payee = '';
  const key = dir === 'in' ? /^(?:received from|money received from|from)\b\s*:?\s*(.*)$/i : /^(?:paid to|sent to|payment to|to)\b\s*:?\s*(.*)$/i;
  for (let i = 0; i < lines.length && !payee; i++) {
    const m = lines[i]!.match(key);
    if (!m) continue;
    const here = cleanName(m[1] ?? '');
    const next = cleanName(lines[i + 1] ?? '');
    payee = here.length >= 2 ? here : /^(₹|rs|%|\d)/i.test(lines[i + 1] ?? '') ? '' : next;
  }
  /* date, reference (12-digit UTR / UPI ref), account digits (XXXX1234, •••• 1234, "Bank - 16") */
  const dm = all.match(DATE);
  const date = dm ? dayOf(dm[1]!.replace(',', '')) || dayOf(dm[1]!) : '';
  const ref = (all.match(/(?:utr|upi ref(?:\.|erence)?(?: no\.?)?|transaction id)\s*:?\s*([A-Z0-9]{10,24})/i)?.[1] ?? all.match(/\b(\d{12})\b/)?.[1] ?? '');
  const digitsIn = (s: string): string | undefined => s.match(/(?:x{2,}|\*{2,}|•{2,}|\.{3,})\s*(\d{2,4})(?![\w@.-])/i)?.[1] ?? s.match(/bank\s*-\s*(\d{2,4})\b/i)?.[1] ?? s.match(/bank(?: of [a-z]+)?\s+(\d{4})$/im)?.[1];
  /* the person's own side first ("Debited from", or "Credited to" for money in), not the payee's number above it */
  const own = lines.findIndex((l) => (dir === 'out' ? /^(debited from|paid from|from)\b/i : /^(credited to|received in|to)\b/i).test(l));
  const last4 = (own >= 0 ? digitsIn(lines.slice(own).join('\n')) : undefined) ?? digitsIn(all) ?? '';
  if (!amount && !payee) return null;
  return { dir, amount, payee: payee.slice(0, 80), date, last4, ref };
}

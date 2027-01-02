/* Search in plain words (work list E10, 9 Dec 2026): "food last month", "petrol over 500", "swiggy this week", "income in
   November", "between 1000 and 5000". The dates, amounts, kind of entry and a category name are taken out of the words and
   turned into filters; what is left is searched as usual. Pure, so it can be tested. Amounts in paise (2 decimals). */
import { toUnits } from './money';
import { periodOf } from './ask';
type Named = { id: string; name: string };
export type Read = { words: string; from?: string; to?: string; least?: number; most?: number; kinds?: string[]; account?: string; shown: string[] };

const DATE = /\b(today|yesterday|this week|past week|last week|last 7 days|this month|last month|this year|(?:last\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)(?:\s+20\d\d)?)\b/i;
const num = (s: string): number => {
  const m = /^([\d,]*\.?\d+)\s*(k|thousand|l|lakhs?|lacs?)?$/i.exec(s.trim());
  if (!m) return NaN;
  const n = Number(m[1]!.replace(/,/g, ''));
  const k = (m[2] ?? '').toLowerCase();
  return toUnits(n * (k.startsWith('k') || k === 'thousand' ? 1000 : k.startsWith('l') ? 100000 : 1));
};
const AMT = String.raw`(?:rs\.?|₹|inr)?\s*([\d,]*\.?\d+\s*(?:k|thousand|lakhs?|lacs?|l)?)\b`;

export function readSearch(text: string, today: string, categories: Named[]): Read | null {
  let t = ' ' + text.toLowerCase() + ' ';
  const out: Read = { words: '', shown: [] };
  const take = (re: RegExp): RegExpMatchArray | null => { const m = t.match(re); if (m) t = t.replace(m[0], ' '); return m; };
  let m = take(new RegExp(String.raw`\bbetween\s+${AMT}\s+(?:and|to|-)\s+${AMT}`, 'i'));
  if (m) {
    out.least = num(m[1]!); out.most = num(m[2]!);
    /* "between 1 and 2 lakh": the unit is for both numbers, when the first is the smaller one as typed */
    const u = /[a-z]+$/.exec(m[2]!.trim())?.[0];
    if (u && !/[a-z]$/.test(m[1]!.trim()) && parseFloat(m[1]!.replace(/,/g, '')) < parseFloat(m[2]!.replace(/,/g, ''))) out.least = num(m[1]!.trim() + u);
  }
  if ((m = take(new RegExp(String.raw`(?:\b(?:over|above|more than|greater than|at least)|>=?)\s*${AMT}`, 'i')))) out.least = num(m[1]!);
  if ((m = take(new RegExp(String.raw`(?:\b(?:under|below|less than|at most|upto|up to)|<=?)\s*${AMT}`, 'i')))) out.most = num(m[1]!);
  if (Number.isNaN(out.least)) delete out.least;
  if (Number.isNaN(out.most)) delete out.most;
  const one = toUnits(1);
  if (out.least !== undefined && out.most !== undefined) out.shown.push(`between ${out.least / one} and ${out.most / one}`);
  else if (out.least !== undefined) out.shown.push(`over ${out.least / one}`);
  else if (out.most !== undefined) out.shown.push(`under ${out.most / one}`);
  const d = t.match(DATE);
  if (d && !/\bmay i\b/.test(t)) {
    /* "last november": the month's name; said in November itself, it is the one a year ago */
    const named = /^last\s+(?!week|month|7)/.test(d[0]) ? d[0].replace(/^last\s+/, '') : '';
    let p = periodOf(d[0] === 'last week' ? 'last 7 days' : named || d[0], today);
    if (named && !/\d/.test(named) && p.to === today) p = periodOf(`${named} ${Number(p.from.slice(0, 4)) - 1}`, today);
    out.from = p.from; out.to = p.to;
    out.shown.push(p.words.replace(/^in the /, '').replace(/^in /, ''));
    /* cut out where it was found, not the first same letters inside another word */
    t = (t.slice(0, d.index) + ' ' + t.slice(d.index! + d[0].length)).replace(/\b(in|on|during|of|for|from)\s+(?=\s|$)/g, ' ');
  }
  if ((m = take(/\b(income|earned|received|salary credit)\b/))) { out.kinds = ['income'];out.shown.push('income'); }
  else if ((m = take(/\b(spent|spending|spend|expenses?|kharch)\b/))) { out.kinds = ['expense']; out.shown.push('spending'); }
  else if ((m = take(/\b(transfers?|moved)\b/))) { out.kinds = ['transfer', 'loan-payment', 'advance-in', 'advance-back', 'lend', 'lent-back', 'borrow']; out.shown.push('transfers'); }
  /* the longest category name found among the words */
  const hit = [...categories].sort((a, b) => b.name.length - a.name.length).find((c) => c.name.length > 2 && new RegExp(`(^|\\s)${c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(t));
  if (hit) { out.account = hit.id; out.shown.unshift(hit.name); t = t.replace(new RegExp(`(^|\\s)${hit.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`), ' '); }
  out.words = t.replace(/\b(on|in|at|for|from|of|the|my|all|show|me|what|did|i)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return out.shown.length ? out : null;
}

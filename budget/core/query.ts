/* Search in plain words (work list E10, 9 Dec 2026): "food last month", "petrol over 500", "swiggy this week", "income in
   November", "between 1000 and 5000". The dates, amounts, kind of entry and a category name are taken out of the words and
   turned into filters; what is left is searched as usual. Pure, so it can be tested. Amounts in paise (2 decimals). */
import { periodOf } from './ask';

type Named = { id: string; name: string };
export type Read = { words: string; from?: string; to?: string; least?: number; most?: number; kinds?: string[]; account?: string; shown: string[] };

const DATE = /\b(today|yesterday|this week|past week|last week|last 7 days|this month|last month|this year|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b/i;
const num = (s: string): number => {
  const m = /^([\d,]*\.?\d+)\s*(k|thousand|l|lakhs?|lacs?)?$/i.exec(s.trim());
  if (!m) return NaN;
  const n = Number(m[1]!.replace(/,/g, ''));
  const k = (m[2] ?? '').toLowerCase();
  return Math.round(n * (k.startsWith('k') || k === 'thousand' ? 1000 : k.startsWith('l') ? 100000 : 1) * 100);
};
const AMT = String.raw`(?:rs\.?|₹|inr)?\s*([\d,]*\.?\d+\s*(?:k|thousand|lakhs?|lacs?|l)?)\b`;

export function readSearch(text: string, today: string, categories: Named[]): Read | null {
  let t = ' ' + text.toLowerCase() + ' ';
  const out: Read = { words: '', shown: [] };
  const take = (re: RegExp): RegExpMatchArray | null => { const m = t.match(re); if (m) t = t.replace(m[0], ' '); return m; };
  let m = take(new RegExp(String.raw`\bbetween\s+${AMT}\s+(?:and|to|-)\s+${AMT}`, 'i'));
  if (m) { out.least = num(m[1]!); out.most = num(m[2]!); }
  if ((m = take(new RegExp(String.raw`\b(?:over|above|more than|greater than|at least|>=?)\s*${AMT}`, 'i')))) out.least = num(m[1]!);
  if ((m = take(new RegExp(String.raw`\b(?:under|below|less than|at most|upto|up to|<=?)\s*${AMT}`, 'i')))) out.most = num(m[1]!);
  if (Number.isNaN(out.least)) delete out.least;
  if (Number.isNaN(out.most)) delete out.most;
  if (out.least !== undefined && out.most !== undefined) out.shown.push(`between ${out.least / 100} and ${out.most / 100}`);
  else if (out.least !== undefined) out.shown.push(`over ${out.least / 100}`);
  else if (out.most !== undefined) out.shown.push(`under ${out.most / 100}`);
  const d = t.match(DATE);
  if (d && !/\bmay i\b/.test(t)) {
    const p = periodOf(d[0] === 'last week' ? 'last 7 days' : d[0], today);
    out.from = p.from; out.to = p.to;
    out.shown.push(p.words.replace(/^in the /, '').replace(/^in /, ''));
    t = t.replace(d[0], ' ').replace(/\b(in|on|during|of|for|from)\s+(?=\s|$)/g, ' ');
  }
  if ((m = take(/\b(income|earned|received|salary credit)\b/))) { out.kinds = ['income']; out.shown.push('income'); }
  else if ((m = take(/\b(spent|spending|spend|expenses?|kharch)\b/))) { out.kinds = ['expense']; out.shown.push('spending'); }
  else if ((m = take(/\b(transfers?|moved)\b/))) { out.kinds = ['move']; out.shown.push('transfers'); }
  /* the longest category name found among the words */
  const hit = [...categories].sort((a, b) => b.name.length - a.name.length).find((c) => c.name.length > 2 && new RegExp(`(^|\\s)${c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(t));
  if (hit) { out.account = hit.id; out.shown.unshift(hit.name); t = t.replace(hit.name.toLowerCase(), ' '); }
  out.words = t.replace(/\b(on|in|at|for|from|of|the|my|all|show|me|what|did|i)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return out.shown.length ? out : null;
}

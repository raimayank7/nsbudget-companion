/* Questions to Gullu (owner 6 Dec 2026): "How much did I spend on food this month?", "What is my HDFC balance?",
   "How much do I owe on my card?", "When is rent due?", "How much did I earn last month?". Only these patterns: anything
   else is read as an entry to add (voice.ts). Pure, so it can be tested; the answer is worked out on the device. */
import { addDays } from './extras';
import { amountOf, find } from './voice';
import { everyday, langOf, toEnglish, type Lang } from './hinglish';
import { periodOf as monthOf, periodRange } from './period';

type Named = { id: string; name: string };
export type Period = { from: string; to: string; words: string };
/* lang: how it was asked (Hindi or Hinglish), so Gullu answers the same way; left out for English.
   afford: "can I afford 3000 shoes?" (7 Dec 2026). top: "where did my money go this month?" */
export type Question = (
  | { kind: 'spent' | 'earned'; account: string; period: Period }
  | { kind: 'balance'; account: string }
  | { kind: 'due'; name: string }
  | { kind: 'afford'; amount: number }
  | { kind: 'top'; period: Period }
  /* Batch 1 (8 Dec 2026): "how much did I save this month?", "how much do I usually spend on food?" */
  | { kind: 'saved'; period: Period }
  | { kind: 'usual'; account: string }) & { lang?: Lang };

export function periodOf(t: string, today: string): Period {
  /* months as the budget counts them (they can start on payday); with the 1st as start these are calendar months */
  const now = monthOf(today);
  const month = periodRange(now)[0];
  if (/\btoday\b/i.test(t)) return { from: today, to: today, words: 'today' };
  if (/\byesterday\b/i.test(t)) { const y = addDays(today, -1); return { from: y, to: y, words: 'yesterday' }; }
  if (/\b(this|last|past) week\b|\blast 7 days\b/i.test(t)) return { from: addDays(today, -6), to: today, words: 'in the last 7 days' };
  if (/\blast month\b/i.test(t)) { const [from, to] = periodRange(monthOf(addDays(month, -1))); return { from, to, words: 'last month' }; }
  if (/\blast year\b/i.test(t)) { const y = Number(today.slice(0, 4)) - 1; return { from: y + '-01-01', to: y + '-12-31', words: 'last year' }; }
  if (/\b(this|current) year\b/i.test(t)) return { from: today.slice(0, 5) + '01-01', to: today, words: 'this year' };
  /* a month by name: the latest one that has started ("petrol in March" in December = this year's March) */
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const mm = t.toLowerCase().match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b/);
  if (mm && !/\bmay i\b/i.test(t)) {
    const i = MONTHS.findIndex((m) => m.startsWith(mm[1]!.slice(0, 3)));
    /* a year typed after the month wins */
    const typed = t.toLowerCase().match(new RegExp(`\\b${mm[1]}\\s+(20\\d\\d)\\b`))?.[1];
    let y = Number(typed ?? now.slice(0, 4));
    if (!typed && i + 1 > Number(now.slice(5, 7))) y -= 1;
    const [from, end] = periodRange(`${y}-${String(i + 1).padStart(2, '0')}`);
    const to = end < today ? end : today;
    return { from, to, words: 'in ' + MONTHS[i]!.charAt(0).toUpperCase() + MONTHS[i]!.slice(1) + (y !== Number(today.slice(0, 4)) ? ' ' + y : '') };
  }
  return { from: month, to: today, words: 'this month' };
}

export const isQuestion = (t: string): boolean => /\?\s*$/.test(t.trim()) || /^\s*(how|what|when|which|is|where|can|could|should|kitna|kitne|kab)\b/i.test(t);

export function readQuestion(said: string, lists: { out: Named[]; in: Named[]; money: Named[]; bills: string[] }, today: string): Question | null {
  const lang = langOf(said);
  if (lang !== 'en') {
    if (!isQuestion(said) && !/\b(how much|when|where|can)\b/.test(toEnglish(said))) return null;
    /* read as English, once: words toEnglish does not know would be taken as Hindi again, for ever */
    const q = readEnglish(toEnglish(said) + '?', lists, today);
    if (!q) return null;
    /* the person's own names as said ("किराया", "Chai") first */
    if ('account' in q) {
      const own = q.kind === 'spent' ? find(said, lists.out) : q.kind === 'earned' ? find(said, lists.in) : find(said, lists.money);
      if (own) q.account = own;
    }
    return { ...q, lang };
  }
  return readEnglish(said, lists, today);
}

/* The amount asked about: the price after "for" or "worth", else the largest number ("2 tickets for 500" is 500). */
function affordAmount(t: string): number {
  const from = (re: RegExp): number[] => [...t.matchAll(re)].map((m) => amountOf(t.slice(m.index! + m[0].length)));
  const priced = from(/\b(?:for|worth|costing)\s+(?:₹\s*|rs\.?\s*|inr\s*)?(?=\d)/gi);
  if (priced.length) return priced[0]!;
  const all = from(/(?<![\d.,])(?=\d)/g);
  return all.length ? Math.max(...all) : amountOf(t);
}

function readEnglish(said: string, lists: { out: Named[]; in: Named[]; money: Named[]; bills: string[] }, today: string): Question | null {
  const t = said.trim();
  /* the person's own category first, then everyday words: "food" finds "Eating out" */
  const spentOn = (): string => find(t, lists.out) || find(everyday(t), lists.out);
  if (!isQuestion(t)) return null;
  /* can I afford it: an amount, and afford / can I buy / can I spend */
  if (/\b(afford|can (i )?(buy|spend|get|take)|should i (buy|spend|get))\b/i.test(t) || (/\bcan\b/i.test(t) && /\d/.test(t) && !/\b(how|when|where)\b/i.test(t))) {
    const amount = affordAmount(t);
    if (amount) return { kind: 'afford', amount };
  }
  /* where did the money go: the biggest categories */
  if (/\bwhere\b.*\b(money|spend|spent|go|went|gone)\b|\b(most|biggest|top)\b.*\b(spend|spent|spending|expense|money|went)\b|\b(spend|spent)\b.*\b(most|the most)\b/i.test(t)) return { kind: 'top', period: periodOf(t, today) };
  /* "how much do I have in savings?" asks for a balance, not what was saved this month */
  const holding = /\b(do i have|have i got|is (there )?in)\b/i.test(t) && !/\b(saved?|bachaya|bachai)\b/i.test(t);
  if (/\b(save|saved|saving|savings|bachat|bachaya|bachai)\b/i.test(t) && /\b(how much|kitna|kitni|did i|have i)\b/i.test(t) && !holding && !/\b(balance|account)\b/i.test(t)) return { kind: 'saved', period: periodOf(t, today) };
  if (/\b(usually|normally|average|typical|per month|a month|every month)\b/i.test(t) && /\b(spend|spent|spending|expense)\b/i.test(t)) return { kind: 'usual', account: spentOn() };
  if (/\b(when|due|next)\b/i.test(t) && !/\b(spend|spent|earn|earned|balance|owe)\b/i.test(t)) {
    const low = t.toLowerCase();
    const bill = lists.bills.filter((b) => low.includes(b.toLowerCase()) || b.toLowerCase().split(/\s+/).some((w) => w.length > 3 && low.includes(w))).sort((a, b) => b.length - a.length)[0];
    return { kind: 'due', name: bill ?? '' };
  }
  if (/\b(spend|spent|spending|expense|expenses|kharch)\b/i.test(t)) return { kind: 'spent', account: spentOn(), period: periodOf(t, today) };
  if (/\b(earn|earned|income|received|got)\b/i.test(t)) return { kind: 'earned', account: find(t, lists.in), period: periodOf(t, today) };
  if (/\b(balance|owe|left|have|in my|bacha)\b/i.test(t)) return { kind: 'balance', account: find(t, lists.money) };
  return null;
}

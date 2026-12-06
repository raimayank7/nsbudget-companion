/* Questions to Gullu (owner 6 Dec 2026): "How much did I spend on food this month?", "What is my HDFC balance?",
   "How much do I owe on my card?", "When is rent due?", "How much did I earn last month?". Only these patterns: anything
   else is read as an entry to add (voice.ts). Pure, so it can be tested; the answer is worked out on the device. */
import { addDays } from './extras';
import { find } from './voice';

type Named = { id: string; name: string };
export type Period = { from: string; to: string; words: string };
export type Question =
  | { kind: 'spent' | 'earned'; account: string; period: Period }
  | { kind: 'balance'; account: string }
  | { kind: 'due'; name: string };

export function periodOf(t: string, today: string): Period {
  const month = today.slice(0, 8) + '01';
  if (/\btoday\b/i.test(t)) return { from: today, to: today, words: 'today' };
  if (/\byesterday\b/i.test(t)) { const y = addDays(today, -1); return { from: y, to: y, words: 'yesterday' }; }
  if (/\b(this|last 7 days|past) week\b|\blast 7 days\b/i.test(t)) return { from: addDays(today, -6), to: today, words: 'in the last 7 days' };
  if (/\blast month\b/i.test(t)) { const to = addDays(month, -1); return { from: to.slice(0, 8) + '01', to, words: 'last month' }; }
  if (/\b(this|current) year\b/i.test(t)) return { from: today.slice(0, 5) + '01-01', to: today, words: 'this year' };
  return { from: month, to: today, words: 'this month' };
}

export const isQuestion = (t: string): boolean => /\?\s*$/.test(t.trim()) || /^\s*(how|what|when|which|is|kitna|kitne|kab)\b/i.test(t);

export function readQuestion(said: string, lists: { out: Named[]; in: Named[]; money: Named[]; bills: string[] }, today: string): Question | null {
  const t = said.trim();
  if (!isQuestion(t)) return null;
  if (/\b(when|due|next)\b/i.test(t) && !/\b(spend|spent|earn|earned|balance|owe)\b/i.test(t)) {
    const low = t.toLowerCase();
    const bill = lists.bills.filter((b) => low.includes(b.toLowerCase()) || b.toLowerCase().split(/\s+/).some((w) => w.length > 3 && low.includes(w))).sort((a, b) => b.length - a.length)[0];
    return { kind: 'due', name: bill ?? '' };
  }
  if (/\b(spend|spent|spending|expense|expenses|kharch)\b/i.test(t)) return { kind: 'spent', account: find(t, lists.out), period: periodOf(t, today) };
  if (/\b(earn|earned|income|received|got)\b/i.test(t)) return { kind: 'earned', account: find(t, lists.in), period: periodOf(t, today) };
  if (/\b(balance|owe|left|have|in my|bacha)\b/i.test(t)) return { kind: 'balance', account: find(t, lists.money) };
  return null;
}

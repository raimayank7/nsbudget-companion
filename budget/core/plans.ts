/* Planning helpers (owner 6 Dec 2026): trips and events, savings challenges, tax-saving totals and the month-end forecast.
   They only read entries; nothing here adds or changes anything. Amounts in paise. */
import type { ExtraOf } from './extras';
import type { Entry } from './model';

const live = (e: Entry): boolean => e.state === 'live';
export const tripTag = (name: string): string => name.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 30) || 'trip';

/* A trip or event: spending on entries tagged with its name. */
export function tripSpent(x: ExtraOf<'auto'>, entries: Entry[], isExpense: (id: string) => boolean): number {
  const tag = tripTag(x.data.name);
  return entries.filter((e) => live(e) && e.tags.map((t) => t.toLowerCase()).includes(tag))
    .reduce((n, e) => n + e.lines.filter((l) => isExpense(l.account)).reduce((m, l) => m + l.value, 0), 0);
}

/* A savings challenge: amount more each week (the 52-week challenge with Rs 100 means 100, 200, 300 ...). */
export function challengeOf(x: ExtraOf<'auto'>, entries: Entry[], now: string): { week: number; weeks: number; should: number; saved: number; goal: number } {
  const step = x.data.amount ?? 0, weeks = x.data.months || 52;
  const week = Math.max(0, Math.min(weeks, Math.floor((Date.parse(now) - Date.parse(x.data.start)) / (7 * 864e5)) + 1));
  /* not money saved: what was already there, corrections and interest */
  const saved = entries.filter((e) => live(e) && e.date >= x.data.start && e.date <= now && e.kind !== 'opening' && e.kind !== 'adjust' && e.kind !== 'income').reduce((n, e) => n + e.lines.filter((l) => l.account === x.data.account).reduce((m, l) => m + l.value, 0), 0);
  return { week, weeks, should: (step * week * (week + 1)) / 2, saved, goal: (step * weeks * (weeks + 1)) / 2 };
}

/* Financial year of a date: 2026-27 runs from 1 April 2026. */
export function fyOf(date: string): { from: string; to: string; name: string } {
  const y = date.slice(5) >= '04-01' ? +date.slice(0, 4) : +date.slice(0, 4) - 1;
  return { from: `${y}-04-01`, to: `${y + 1}-03-31`, name: `${y}-${String(y + 1).slice(2)}` };
}

/* Tax saving (old tax regime): money put into the chosen savings and spent on the chosen categories this financial year. */
export function taxSaved(items: ExtraOf<'auto'>[], entries: Entry[], fy: { from: string; to: string }): { c80: number; d80: number; by: Map<string, number> } {
  const by = new Map<string, number>();
  for (const e of entries) {
    if (!live(e) || e.date < fy.from || e.date > fy.to) continue;
    if (e.kind === 'opening' || e.kind === 'adjust' || e.kind === 'income') continue; /* not money put in: what was already there, corrections, interest */
    for (const l of e.lines) if (l.value > 0 && items.some((x) => x.data.account === l.account)) by.set(l.account, (by.get(l.account) ?? 0) + l.value);
  }
  /* an account chosen twice (or under both sections) is the same money: counted once */
  const used = new Set<string>();
  const sum = (s: '80c' | '80d'): number => items.filter((x) => x.data.section === s && x.state === 'live').reduce((n, x) => {
    if (used.has(x.data.account)) return n;
    used.add(x.data.account);
    return n + (by.get(x.data.account) ?? 0);
  }, 0);
  return { c80: sum('80c'), d80: sum('80d'), by };
}

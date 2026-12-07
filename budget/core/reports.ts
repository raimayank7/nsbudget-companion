/* Totals for reports. Everything is worked out from saved entries. */
import { addDays, addMonths } from './extras';
import { groupOf, type Account, type Entry } from './model';
import { dayOfWeek, periodOf, periodRange } from './period';

export type By = 'week' | 'month' | 'year';
export type Side = 'expense' | 'income';
export type Group = 'category' | 'payee' | 'account' | 'who' | 'tag';
type Find = Map<string, Account>;

/* The first and last day of the week, month or year. Weeks and months start on the person's chosen days. */
export function rangeOf(by: By, day: string): [string, string] {
  if (by === 'year') return [day.slice(0, 4) + '-01-01', day.slice(0, 4) + '-12-31'];
  if (by === 'month') return periodRange(periodOf(day));
  const from = addDays(day, -dayOfWeek(day));
  return [from, addDays(from, 6)];
}

export const moveBy = (by: By, day: string, n: number): string => (by === 'week' ? addDays(day, n * 7) : addMonths(rangeOf(by, day)[0], by === 'year' ? n * 12 : n));

/* The period before. If this one has not ended, only the same number of days is compared. */
export function rangeBefore(by: By, day: string, now: string): { from: string; to: string; part: boolean } {
  const [from, to] = rangeOf(by, day);
  const [f, t] = rangeOf(by, moveBy(by, from, -1));
  if (now < from || now >= to) return { from: f, to: t, part: false };
  const end = addDays(f, Math.round((Date.parse(now) - Date.parse(from)) / 86400000));
  return { from: f, to: end < t ? end : t, part: true };
}

/* Income or spending in one entry. Refunds reduce spending. */
export function amountOf(e: Entry, byId: Find, side: Side): number {
  let n = 0;
  for (const l of e.lines) if (byId.get(l.account)?.type === side) n += side === 'expense' ? l.value : 0 - l.value;
  return n;
}

export const totalOf = (entries: Entry[], byId: Find, side: Side): number => entries.reduce((n, e) => n + amountOf(e, byId, side), 0);

/* Totals by category, shop or account, with the largest first. An empty key means there was no name or account. */
export function breakdown(entries: Entry[], byId: Find, side: Side, group: Group): { key: string; name: string; n: number }[] {
  const out = new Map<string, { name: string; n: number }>();
  const add = (key: string, name: string, n: number): void => {
    const x = out.get(key) ?? { name, n: 0 };
    x.n += n;
    out.set(key, x);
  };
  for (const e of entries) {
    if (group === 'category') {
      for (const l of e.lines) {
        const a = byId.get(l.account);
        if (a?.type === side) add(a.id, a.name, side === 'expense' ? l.value : 0 - l.value);
      }
      continue;
    }
    const n = amountOf(e, byId, side);
    if (!n) continue;
    if (group === 'payee') add(e.payee.trim().toLowerCase(), e.payee.trim(), n);
    else if (group === 'who') add(e.who.trim().toLowerCase(), e.who.trim(), n);
    /* tags and places (Home, Office, Travel): an entry with two tags counts in both, one without a tag under "No tag" */
    else if (group === 'tag') { const tags = e.tags.filter((t) => t !== 'auto'); if (!tags.length) add('', '', n); for (const t of tags) add(t.trim().toLowerCase(), t.trim(), n); }
    else {
      const sign = side === 'expense' ? -Math.sign(n) : Math.sign(n);
      const money = e.lines.map((l) => ({ l, a: byId.get(l.account) })).find(({ l, a }) => !!a && ['own', 'owe'].includes(groupOf(a.type)) && Math.sign(l.value) === sign)?.a;
      add(money?.id ?? '', money?.name ?? '', n);
    }
  }
  return [...out].map(([key, x]) => ({ key, ...x })).filter((x) => x.n).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

/* Income, spending, and what is owned minus what is owed, at the end of each month.
   Typed investment values are not included because they may not exist for every month. */
export function monthly(totals: Map<string, number>, byId: Find, last: string, count: number): { month: string; income: number; spending: number; net: number }[] {
  const months = Array.from({ length: count }, (_, i) => addMonths(last + '-01', i - count + 1).slice(0, 7));
  const out = months.map((month) => ({ month, income: 0, spending: 0, net: 0 }));
  for (const [key, n] of totals) {
    const [id = '', month = ''] = key.split('|');
    const account = byId.get(id);
    if (!account) continue;
    const g = groupOf(account.type);
    if ((g === 'own' || g === 'owe') && !account.apart) for (const x of out) if (month <= x.month) x.net += n;
    const at = months.indexOf(month);
    if (at >= 0 && g === 'income') out[at]!.income -= n;
    if (at >= 0 && g === 'expense') out[at]!.spending += n;
  }
  return out;
}

/* One category's total for each month. */
export const monthsOf = (totals: Map<string, number>, id: string, last: string, count: number): { month: string; n: number }[] =>
  Array.from({ length: count }, (_, i) => addMonths(last + '-01', i - count + 1).slice(0, 7)).map((month) => ({ month, n: totals.get(`${id}|${month}`) ?? 0 }));

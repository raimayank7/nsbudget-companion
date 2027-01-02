/* The subscription finder (work list B3, 7 Dec 2026): repeat charges found in past spending, such as Netflix, a gym, a phone
   recharge or insurance, so they can be tracked or noticed before they renew. Nothing is added or changed by itself.
   A charge counts when the same shop (or, without a shop name, the same category) took about the same amount at a steady gap:
   every week, month, quarter or year. At least 3 times (twice for yearly), the last one recent enough that it still runs.
   Pure, so it can be tested. Amounts in paise. */
import { addDays, addMonths } from './extras';

type Ln = { account: string; value: number };
export type Past = { id: string; date: string; kind: string; payee: string; lines: Ln[]; tags?: string[] };
export type Every = 'week' | 'month' | 'quarter' | 'year';
export type Sub = {
  key: string; name: string; category: string; account: string; every: Every;
  amount: number; prev: number; times: number; first: string; last: string; next: string; lastId: string; perYear: number;
};
/* already set up as a recurring entry or bill: its name or category, and amount */
export type Tracked = { name: string; category: string; amount: number };

const GAP: Record<Every, [number, number, number]> = { week: [6, 8, 52], month: [26, 35, 12], quarter: [84, 98, 4], year: [350, 380, 1] };
const days = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const next = (d: string, e: Every): string => (e === 'week' ? addDays(d, 7) : addMonths(d, e === 'month' ? 1 : e === 'quarter' ? 3 : 12));
const kind = (gap: number): Every | null => (Object.keys(GAP) as Every[]).find((e) => gap >= GAP[e][0] && gap <= GAP[e][1]) ?? null;
export const nameKey = (s: string): string => s.toLowerCase().replace(/[^a-z0-9ऀ-ൿ]+/g, '');
const near = (a: number, b: number, part: number): boolean => Math.abs(a - b) <= Math.max(a, b) * part;

export function findSubs(past: Past[], isExpense: (id: string) => boolean, isMoney: (id: string) => boolean, now: string,
  tracked: Tracked[] = []): Sub[] {
  type One = { id: string; date: string; amount: number; category: string; account: string; name: string };
  const groups = new Map<string, One[]>();
  for (const e of past) {
    if (e.kind !== 'expense' || e.tags?.includes('auto')) continue;
    const cats = e.lines.filter((l) => isExpense(l.account) && l.value > 0);
    if (cats.length !== 1) continue;
    const c = cats[0]!;
    const from = e.lines.find((l) => isMoney(l.account) && l.value < 0)?.account ?? '';
    const name = e.payee.trim();
    /* without a shop name, only a fixed amount in one category can be a subscription: group by both */
    const key = name && nameKey(name) ? 'p:' + nameKey(name) : 'c:' + c.account + ':' + c.value;
    const list = groups.get(key) ?? [];
    list.push({ id: e.id, date: e.date, amount: c.value, category: c.account, account: from, name });
    groups.set(key, list);
  }
  const out: Sub[] = [];
  /* one shop can hold two subscriptions: after each run is taken out, what is left is looked at again */
  const queue: [string, One[], boolean][] = [...groups].map(([k, l]) => [k, l, false]);
  for (const [key, all, second] of queue) {
    all.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const last = all[all.length - 1]!;
    /* the run that ends with the latest charge: going back while the amount stays close to the latest (a price rise is allowed once) */
    const run: One[] = [last];
    let rises = 0;
    for (let i = all.length - 2; i >= 0 && run.length < 12; i--) {
      const x = all[i]!, ref = run[0]!;
      if (x.date === ref.date) continue;
      if (near(x.amount, ref.amount, 0.12)) run.unshift(x);
      else if (rises === 0 && x.amount < ref.amount && x.amount >= ref.amount * 0.6) { rises++; run.unshift(x); }
      /* a charge of another repeating amount is stepped over; a one-off ends the run */
      else if (all.filter((y) => near(y.amount, x.amount, 0.12)).length < 2) break;
    }
    if (all.length > run.length) queue.push([key, all.filter((x) => !run.includes(x)), true]);
    if (run.length < 2) continue;
    const gaps = run.slice(1).map((x, i) => days(run[i]!.date, x.date));
    const counts = new Map<Every, number>();
    for (const g of gaps) { const k = kind(g); if (k) counts.set(k, (counts.get(k) ?? 0) + 1); }
    const [every, hits] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!every || !hits) continue;
    /* steady: most gaps fit, and enough times; a yearly charge twice is enough, but only for a named shop at the same amount */
    if (hits / gaps.length < 0.7) continue;
    if (every === 'year' ? !(key.startsWith('p:') && near(run[0]!.amount, last.amount, 0.12)) : hits < 2) continue;
    /* still running: the next one is not long overdue */
    if (days(last.date, now) > (GAP[every][1] * 1.5)) continue;
    const name = last.name || '';
    if (tracked.some((t) => (name && t.name && nameKey(t.name) === nameKey(name)) || (t.category === last.category && near(t.amount, last.amount, 0.15)))) continue;
    const prev = run.length > 1 ? run[run.length - 2]!.amount : last.amount;
    out.push({
      key: second ? `${key}:${last.amount}` : key, name, category: last.category, account: last.account, every, amount: last.amount, prev, times: run.length,
      first: run[0]!.date, last: last.date, next: next(last.date, every), lastId: last.id, perYear: last.amount * GAP[every][2],
    });
  }
  return out.sort((a, b) => b.perYear - a.perYear);
}

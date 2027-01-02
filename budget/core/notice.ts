/* Gullu notices things (owner 7 Dec 2026), always as a gentle word, never a pop-up, and never changing anything by itself:
   - the same spend saved twice today (a double tap or a repeated SMS): "Added twice by mistake?"
   - a category running far above its usual this week: "Eating out is double your usual this week"
   - one spend much bigger than usual for its category: "That was a big one"
   - a bill due within 3 days.
   Pure, so it can be tested; amounts in paise. */
import { isMoneyIn } from './cashflow';

type Ln = { account: string; value: number };
export type Seen = { id: string; date: string; kind: string; payee: string; lines: Ln[] };

/* what an expense entry spent, per category (expense account), in paise */
const spentBy = (e: Seen, isExpense: (id: string) => boolean): Map<string, number> => {
  const m = new Map<string, number>();
  if (e.kind !== 'expense') return m;
  for (const l of e.lines) if (isExpense(l.account) && l.value > 0) m.set(l.account, (m.get(l.account) ?? 0) + l.value);
  return m;
};
const total = (m: Map<string, number>): number => [...m.values()].reduce((a, b) => a + b, 0);

/* two spends today with the same amount and the same shop (or, without a shop, the same category) */
export function twins(today: Seen[], isExpense: (id: string) => boolean): { a: Seen; b: Seen; amount: number } | null {
  const seen = new Map<string, Seen>();
  for (const e of [...today].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    const m = spentBy(e, isExpense);
    const amount = total(m);
    if (!amount) continue;
    const key = `${amount}|${e.payee.trim().toLowerCase() || [...m.keys()].sort().join(',')}`;
    const first = seen.get(key);
    if (first) return { a: first, b: e, amount };
    seen.set(key, e);
  }
  return null;
}

/* a category this week (the last 7 days) at least double its usual week (the 4 weeks before), and ₹500 or more above it */
export function unusual(entries: Seen[], today: string, isExpense: (id: string) => boolean, add: (d: string, n: number) => string): { account: string; now: number; usual: number } | null {
  const weekFrom = add(today, -6), oldFrom = add(today, -34);
  const now = new Map<string, number>(), old = new Map<string, number>();
  for (const e of entries) {
    if (e.date > today || e.date < oldFrom) continue;
    const into = e.date >= weekFrom ? now : old;
    for (const [a, v] of spentBy(e, isExpense)) into.set(a, (into.get(a) ?? 0) + v);
  }
  /* a budget younger than the 4 weeks is divided by the weeks it really has */
  const started = entries.reduce((d, e) => (e.date < d ? e.date : d), weekFrom);
  let weeks = 4;
  while (weeks > 1 && started > add(weekFrom, -7 * (weeks - 1))) weeks--;
  let best: { account: string; now: number; usual: number } | null = null;
  for (const [account, v] of now) {
    const usual = Math.round((old.get(account) ?? 0) / weeks);
    if (usual > 0 && v >= usual * 2 && v - usual >= 50_000 && (!best || v / usual > best.now / best.usual)) best = { account, now: v, usual };
  }
  return best;
}

/* the newest spend: much bigger than this category usually is (3 times its middle spend of the last 90 days, ₹2,000 or more),
   with at least 5 earlier spends to compare */
export function bigOne(last: Seen, earlier: Seen[], isExpense: (id: string) => boolean): { account: string; amount: number; usual: number } | null {
  const m = spentBy(last, isExpense);
  if (m.size !== 1) return null;
  const [account, amount] = [...m][0]!;
  const past = earlier.filter((e) => e.id !== last.id).map((e) => spentBy(e, isExpense).get(account) ?? 0).filter((v) => v > 0).sort((a, b) => a - b);
  if (past.length < 5) return null;
  const usual = past[Math.floor(past.length / 2)]!;
  return amount >= usual * 3 && amount >= 200_000 ? { account, amount, usual } : null;
}

/* a bill due in the next 3 days, the nearest first; money coming in (a salary or rent received set as a bill) is not one */
export function dueSoon<B extends { date: string; status: string; repeat?: { data?: { entry?: { kind: string } } } }>(bills: B[], today: string, add: (d: string, n: number) => string): B | null {
  const until = add(today, 3);
  return bills.filter((b) => b.date >= today && b.date <= until && (b.status === 'open' || b.status === 'part') && !isMoneyIn(b.repeat?.data?.entry?.kind ?? '')).sort((a, b) => (a.date < b.date ? -1 : 1))[0] ?? null;
}

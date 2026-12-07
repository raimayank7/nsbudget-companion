/* Gullu learns your habits (owner 7 Dec 2026): from the spends of the last 90 days, what you usually spend on at this time of
   day (and near this amount), and from which account. Only a suggestion with one tap; nothing is filled in by itself.
   Everything stays on the device. Pure, so it can be tested. Amounts in paise. */
type Ln = { account: string; value: number };
export type Past = { id: string; kind: string; lines: Ln[] };
export type Guess = { category: string; account: string; times: number };

/* the hour an entry was saved, from its ID (IDs start with the time they were made, in base 36) */
export const hourOf = (id: string, offsetMinutes = new Date().getTimezoneOffset()): number => {
  const ms = parseInt(id.slice(0, 9), 36);
  return new Date(ms - offsetMinutes * 60_000).getUTCHours();
};

/* hour: now; amount: what is typed (0 if nothing yet). isExpense / isMoney tell the accounts apart. */
export function guessHabit(past: Past[], hour: number, amount: number, isExpense: (id: string) => boolean, isMoney: (id: string) => boolean,
  hourOfEntry: (id: string) => number = hourOf): Guess | null {
  const score = new Map<string, { n: number; w: number; from: Map<string, number> }>();
  for (const e of past) {
    if (e.kind !== 'expense') continue;
    const cats = e.lines.filter((l) => isExpense(l.account) && l.value > 0);
    if (cats.length !== 1) continue;
    const h = hourOfEntry(e.id);
    const gap = Math.min(Math.abs(h - hour), 24 - Math.abs(h - hour));
    if (gap > 2) continue;
    const c = cats[0]!;
    /* closer in time and closer in amount count more */
    const near = amount > 0 ? Math.max(0, 1 - Math.abs(Math.log(c.value / amount)) / Math.log(3)) : 0.5;
    const w = (gap === 0 ? 1 : gap === 1 ? 0.7 : 0.4) * (0.5 + near);
    const s = score.get(c.account) ?? { n: 0, w: 0, from: new Map<string, number>() };
    s.n += 1;
    s.w += w;
    const money = e.lines.find((l) => isMoney(l.account) && l.value < 0);
    if (money) s.from.set(money.account, (s.from.get(money.account) ?? 0) + 1);
    score.set(c.account, s);
  }
  const all = [...score.values()].reduce((n, s) => n + s.w, 0);
  const [best] = [...score].sort((a, b) => b[1].w - a[1].w);
  /* only a clear habit: seen 4 times or more around this hour, and at least 40% of what happens then */
  if (!best || best[1].n < 4 || best[1].w / all < 0.4) return null;
  const account = [...best[1].from].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  return { category: best[0], account, times: best[1].n };
}

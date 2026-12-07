/* "Safe to spend today" (work list E1, 7 Dec 2026): the money ready to spend, minus what must still go out before the month ends
   (bills not yet paid, rent, EMIs and SIPs that NSBudget adds on their dates), spread over the days left, today included.
   Only a guide: income still to come this month is not counted, so the figure errs on the careful side. Amounts in paise. */
export type Owed = { date: string; amount: number; what: string };
export type Safe = { perDay: number; days: number; held: number; left: number; owed: Owed[] };

const days = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function safeToSpend(ready: number, owed: Owed[], today: string, monthEnd: string): Safe {
  const due = owed.filter((o) => o.date >= today && o.date <= monthEnd && o.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
  const held = due.reduce((n, o) => n + o.amount, 0);
  const left = ready - held;
  const n = Math.max(1, days(today, monthEnd) + 1);
  return { perDay: left > 0 ? Math.floor(left / n) : 0, days: n, held, left, owed: due };
}

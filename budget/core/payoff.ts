/* The debt payoff planner (work list B4, 7 Dec 2026): with a fixed amount each month for all loans and cards, which one to clear
   first. Every month each debt gets its interest and its minimum payment; what is left of the monthly amount (and the minimum of
   every debt already cleared) goes to one debt:
     smallest  the smallest balance first (the "snowball": a debt is gone sooner, which keeps people going)
     highest   the highest interest rate first (the "avalanche": the least interest paid in total)
   An estimate: interest is worked out monthly on the balance at the start of the month, the way most loans and cards come close
   to. Pure, so it can be tested. Amounts in paise, rate in % a year. */
export type Debt = { id: string; balance: number; rate: number; min: number };
export type Method = 'smallest' | 'highest';
export type Plan = { ok: boolean; months: number; interest: number; paid: number; order: { id: string; month: number }[] };

const LIMIT = 600;   /* 50 years: past this, the payments do not clear the debts */

export function payoff(debts: Debt[], monthly: number, method: Method): Plan {
  const d = debts.filter((x) => x.balance > 0).map((x) => ({ ...x, left: x.balance }));
  const mins = d.reduce((n, x) => n + x.min, 0);
  const budget = Math.max(monthly, mins);
  let interest = 0, paid = 0, m = 0;
  const order: Plan['order'] = [];
  while (d.some((x) => x.left > 0) && m < LIMIT) {
    m++;
    for (const x of d) if (x.left > 0) { const i = Math.round((x.left * x.rate) / 1200); x.left += i; interest += i; }
    let pool = budget;
    for (const x of d) {
      if (x.left <= 0) continue;
      const pay = Math.min(x.min, x.left, pool);
      x.left -= pay; pool -= pay; paid += pay;
    }
    while (pool > 0) {
      const open = d.filter((x) => x.left > 0);
      if (!open.length) break;
      open.sort((a, b) => (method === 'smallest' ? a.left - b.left || b.rate - a.rate : b.rate - a.rate || a.left - b.left));
      const t = open[0]!;
      const pay = Math.min(pool, t.left);
      t.left -= pay; pool -= pay; paid += pay;
    }
    for (const x of d) if (x.left <= 0 && !order.some((o) => o.id === x.id)) order.push({ id: x.id, month: m });
  }
  return { ok: !d.some((x) => x.left > 0), months: m, interest, paid, order };
}

/* the least each month that still clears every debt in time: at least the interest of the first month on each */
export const firstInterest = (debts: Debt[]): number => debts.reduce((n, x) => n + Math.round((x.balance * x.rate) / 1200), 0);

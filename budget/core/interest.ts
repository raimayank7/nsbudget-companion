/* Interest worked out by NSBudget (owner 6 Dec 2026): type the rate on a savings account, FD, RD or PPF and the interest entries are
   made for you. These are the sums Indian banks and post offices use; the bank's own figure can differ by a few paise or rupees
   (rounding, holidays, the exact day the interest is added), so every entry can be changed. All amounts in paise. */
import { addMonths } from './extras';

export type InterestKind = 'savings' | 'fd' | 'rd' | 'ppf';
/* fd payout: cumulative = interest stays in the FD (added every quarter); quarter or month = paid out to another account */
export type InterestPlan = {
  kind: InterestKind; rate: number; start: string; months: number; principal: number; monthly: number;
  payout: 'cumulative' | 'quarter' | 'month'; into: string;
};

const r2 = (n: number): number => Math.round(n);

/* FD: under 6 months simple interest; 6 months and more compounded every quarter. */
export function fdMaturity(principal: number, rate: number, months: number): number {
  if (months < 6) return r2(principal * (1 + (rate * months) / 1200));
  return r2(principal * (1 + rate / 400) ** (months / 3));
}

/* RD: each monthly instalment grows, compounded every quarter, for the months it stays. */
export function rdMaturity(monthly: number, rate: number, months: number): number {
  let total = 0;
  for (let k = 1; k <= months; k++) total += monthly * (1 + rate / 400) ** ((months - k + 1) / 3);
  return r2(total);
}

const endOfMonth = (m: string): string => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);

/* The interest dates and amounts of an FD, up to and including maturity. */
export function fdCredits(p: Pick<InterestPlan, 'principal' | 'rate' | 'start' | 'months' | 'payout'>): { date: string; n: number; last: boolean }[] {
  const out: { date: string; n: number; last: boolean }[] = [];
  const end = addMonths(p.start, p.months);
  if (p.months < 6 || p.payout === 'cumulative') {
    if (p.months < 6) return [{ date: end, n: fdMaturity(p.principal, p.rate, p.months) - p.principal, last: true }];
    let bal = p.principal, paid = 0;
    for (let q = 3; q < p.months + 3; q += 3) {
      const n = q >= p.months ? fdMaturity(p.principal, p.rate, p.months) - p.principal - paid : r2(bal * (p.rate / 400));
      out.push({ date: addMonths(p.start, Math.min(q, p.months)), n, last: q >= p.months });
      bal += n;
      paid += n;
    }
    return out;
  }
  const step = p.payout === 'month' ? 1 : 3;
    for (let m = step; m < p.months + step; m += step) out.push({ date: addMonths(p.start, Math.min(m, p.months)), n: r2(p.principal * (p.rate / 100) * ((Math.min(m, p.months) - m + step) / 12)), last: m >= p.months });
  return out;
}

/* Savings account: interest on the balance at the end of each day, added at the end of each quarter (June, September, December, March). */
export function savingsQuarter(balanceOn: (day: string) => number, rate: number, from: string, to: string): number {
  let total = 0;
  for (let d = from; d <= to; d = addDays1(d)) total += Math.max(0, balanceOn(d)) * (rate / 36500);
  return r2(total);
}
const addDays1 = (d: string): string => new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);

export const QUARTER_ENDS = ['03', '06', '09', '12'];
export const quarterEnd = (m: string): string => endOfMonth(m);

/* PPF: each month, interest on the lowest balance between the 5th and the end of the month; the year's total added on 31 March. */
export function ppfYear(lowest: number[], rate: number): number {
  return r2(lowest.reduce((n, b) => n + Math.max(0, b) * (rate / 1200), 0));
}

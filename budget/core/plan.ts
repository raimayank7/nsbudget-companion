/* Emergency fund meter and "what if" (work list E4, E5, 9 Dec 2026). Pure sums; amounts in paise. */

export type MonthSum = { month: string; income: number; spending: number };

/* The usual month: the average of the last full months that have any entries (at most 6), so a new budget is not judged on
   one odd month. Months with nothing at all are left out. */
export function usualMonth(months: MonthSum[]): { income: number; spending: number; count: number } {
  const used = months.filter((m) => m.income || m.spending).slice(-6);
  if (!used.length) return { income: 0, spending: 0, count: 0 };
  const sum = used.reduce((s, m) => ({ income: s.income + m.income, spending: s.spending + m.spending }), { income: 0, spending: 0 });
  return { income: Math.round(sum.income / used.length), spending: Math.round(sum.spending / used.length), count: used.length };
}

/* How many months of usual spending the money kept aside would cover. Aim: 6 months (3 at least). */
export type Fund = { months: number; aim: number; target: number; short: number; level: 'none' | 'low' | 'fair' | 'good' };
export function emergencyFund(kept: number, monthlySpending: number, aim = 6): Fund {
  if (monthlySpending <= 0) return { months: 0, aim, target: 0, short: 0, level: 'none' };
  const months = Math.max(0, kept) / monthlySpending;
  const target = monthlySpending * aim;
  return { months: Math.floor(months * 10) / 10, aim, target, short: Math.max(0, target - kept), level: months >= aim ? 'good' : months >= 3 ? 'fair' : 'low' };
}

/* "What if I spend this much less (or earn this much more) each month?": how long until an amount is reached, now and with
   the change. null = never at the present pace. */
export type WhatIf = { saveNow: number; saveThen: number; monthsNow: number | null; monthsThen: number | null; savedInYear: number };
export function whatIf(usual: { income: number; spending: number }, cutSpending: number, moreIncome: number, need: number): WhatIf {
  const saveNow = usual.income - usual.spending;
  const saveThen = saveNow + cutSpending + moreIncome;
  const months = (perMonth: number): number | null => (need <= 0 ? 0 : perMonth > 0 ? Math.ceil(need / perMonth) : null);
  return { saveNow, saveThen, monthsNow: months(saveNow), monthsThen: months(saveThen), savedInYear: (cutSpending + moreIncome) * 12 };
}

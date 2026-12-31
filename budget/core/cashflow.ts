/* Money ahead (work list E2, 9 Dec 2026): what comes in and goes out on each of the next days, from bills (and incomes set as
   bills), EMIs, SIPs and recurring entries, and how the money ready to spend would move. Days that would go below zero are the
   ones to plan for. Only a guide: spending that is not set up anywhere (food, travel) is not in it. Amounts in paise. */
import { amountOn, datesOf, type Auto } from './auto';
import { addDays, type BillDate, type Extra, type ExtraOf } from './extras';

export type FlowKind = 'bill' | 'income' | 'emi' | 'sip' | 'regular';
/* amount: plus = comes in, minus = goes out */
export type Flow = { date: string; amount: number; what: string; kind: FlowKind };
export type Day = { date: string; flows: Flow[]; in: number; out: number; balance: number };
export type Ahead = { start: number; days: Day[]; lowest: { date: string; balance: number }; firstShort: string | null; totalIn: number; totalOut: number };

const paused = (a: Auto, d: string): boolean => !!a.skip?.includes(d) || (!!a.pauseFrom && d >= a.pauseFrom && (!a.pauseTo || d <= a.pauseTo));

/* Bills not yet settled (paid in part counts what is left) and every recurring item, from (included) to to (included).
   Recurring items count from the day after today, because today's ones have already been added by NSBudget. */
export function flowsOf(bills: BillDate[], extras: Extra[], from: string, to: string, now: string): Flow[] {
  const out: Flow[] = [];
  for (const b of bills) {
    if (b.date < from || b.date > to || !(b.status === 'open' || b.status === 'part')) continue;
    const left = Math.max(0, b.amount - b.paid);
    if (!left) continue;
    const income = b.repeat.data.entry.kind === 'income';
    out.push({ date: b.date, amount: income ? left : -left, what: b.repeat.data.name, kind: income ? 'income' : 'bill' });
  }
  for (const x of extras) {
    if (x.kind !== 'auto' || x.state !== 'live') continue;
    const a = (x as ExtraOf<'auto'>).data;
    if (!a.on) continue;
    let kind: FlowKind | null = null;
    let sign = -1;
    if (a.how === 'emi') kind = 'emi';
    else if (a.how === 'move') kind = 'sip';
    else if (a.how === 'regular' && (a.flow ?? 'out') === 'out') kind = 'regular';
    else if (a.how === 'regular' && a.flow === 'in' && a.kind !== 'pf') { kind = 'income'; sign = 1; }
    if (!kind) continue;
    for (const d of datesOf(a, to)) {
      if (d < from || d <= now || paused(a, d)) continue;
      const n = amountOn(a, d);
      if (n > 0) out.push({ date: d, amount: sign * n, what: a.name || (kind === 'emi' ? 'EMI' : kind === 'sip' ? 'SIP' : kind === 'income' ? 'Income' : 'Recurring'), kind });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);
}

/* The running balance at the end of each day, starting from the money ready to spend today. */
export function ahead(start: number, flows: Flow[], from: string, count: number): Ahead {
  const days: Day[] = [];
  let balance = start;
  let lowest = { date: from, balance: start };
  let firstShort: string | null = start < 0 ? from : null;
  let totalIn = 0;
  let totalOut = 0;
  for (let i = 0; i < count; i++) {
    const date = addDays(from, i);
    const today = flows.filter((f) => f.date === date);
    const inn = today.filter((f) => f.amount > 0).reduce((n, f) => n + f.amount, 0);
    const out = -today.filter((f) => f.amount < 0).reduce((n, f) => n + f.amount, 0);
    balance += inn - out;
    totalIn += inn;
    totalOut += out;
    if (balance < lowest.balance) lowest = { date, balance };
    if (balance < 0 && !firstShort) firstShort = date;
    days.push({ date, flows: today, in: inn, out, balance });
  }
  return { start, days, lowest, firstShort, totalIn, totalOut };
}

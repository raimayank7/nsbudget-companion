/* Money ahead (work list E2, 9 Dec 2026): what comes in and goes out on each of the next days, from bills (and incomes set as
   bills), EMIs, SIPs and recurring entries, and how the money ready to spend would move. Days that would go below zero are the
   ones to plan for. Only a guide: spending that is not set up anywhere (food, travel) is not in it. Amounts in paise. */
import { amountOn, datesOf, type Auto } from './auto';
import { addDays, addMonths, type BillDate, type Extra, type ExtraOf } from './extras';

export type FlowKind = 'bill' | 'income' | 'emi' | 'sip' | 'regular';
/* amount: plus = comes in, minus = goes out */
export type Flow = { date: string; amount: number; what: string; kind: FlowKind };
export type Day = { date: string; flows: Flow[]; in: number; out: number; balance: number };
export type Ahead = { start: number; days: Day[]; lowest: { date: string; balance: number }; firstShort: string | null; totalIn: number; totalOut: number };

const paused = (a: Auto, d: string): boolean => !!a.skip?.includes(d) || (!!a.pauseFrom && d >= a.pauseFrom && (!a.pauseTo || d <= a.pauseTo));

/* kinds of bill that bring money in */
export const isMoneyIn = (kind: string): boolean => ['income', 'salary', 'borrow', 'refund', 'lent-back', 'advance-in'].includes(kind);

/* ready: whether an account is money ready to spend; with it, only what really changes that money counts (a move into savings
   does not, a SIP into a fund does, card spending does not). owed: what is still owed on a loan, so its EMIs stop when paid off. */
export type Accounts = { ready?: (id: string) => boolean; owed?: (id: string) => number };

/* Bills not yet settled (paid in part counts what is left) and every recurring item, from (included) to to (included).
   Money still to be paid on a bill dated before from counts on the first day.
   Recurring items count from the day after today, because today's ones have already been added by NSBudget. */
export function flowsOf(bills: BillDate[], extras: Extra[], from: string, to: string, now: string, accounts: Accounts = {}): Flow[] {
  const out: Flow[] = [];
  const { ready, owed } = accounts;
  for (const b of bills) {
    if (b.date > to || !(b.status === 'open' || b.status === 'part')) continue;
    const left = Math.max(0, b.amount - b.paid);
    if (!left) continue;
    let amount = isMoneyIn(b.repeat.data.entry.kind) ? left : -left;
    if (ready) {
      const net = b.repeat.data.entry.lines.filter((l) => ready(l.account)).reduce((n, l) => n + l.value, 0);
      amount = Math.round(net * (b.amount ? left / b.amount : 1));
    }
    if (!amount || (b.date < from && amount > 0)) continue;   /* late money coming in is not counted on */
    out.push({ date: b.date < from ? from : b.date, amount, what: b.repeat.data.name, kind: amount > 0 ? 'income' : 'bill' });
  }
  for (const x of extras) {
    if (x.kind !== 'auto' || x.state !== 'live') continue;
    const a = (x as ExtraOf<'auto'>).data;
    if (!a.on) continue;
    let kind: FlowKind | null = null;
    let sign = -1;
    /* which account the money leaves and which it reaches, as the runner books it (auto.ts) */
    let move: [string, string] = ['', ''];
    if (a.how === 'emi') { kind = 'emi'; move = [a.other ?? '', a.account]; }
    else if (a.how === 'move') { kind = 'sip'; move = [a.other ?? '', a.account]; }
    else if (a.how === 'regular' && (a.flow ?? 'out') === 'out') { kind = 'regular'; move = [a.account, '']; }
    else if (a.how === 'regular' && a.flow === 'in' && a.kind !== 'pf') { kind = 'income'; sign = 1; move = ['', a.account]; }
    else if (ready && a.how === 'regular' && a.flow === 'move') { kind = 'regular'; move = [a.account, a.other ?? '']; }
    else if (ready && a.how === 'interest' && a.kind === 'rd' && a.into) { kind = 'sip'; move = [a.into, a.account]; }
    if (!kind) continue;
    if (ready) {
      sign = (move[1] && ready(move[1]) ? 1 : 0) - (move[0] && ready(move[0]) ? 1 : 0);
      if (!sign) continue;
      if (kind !== 'emi' && sign > 0) kind = 'income';
    }
    let left = kind === 'emi' && owed ? Math.max(0, owed(a.account)) : Infinity;
    const dates = a.kind === 'rd' && a.how === 'interest' ? Array.from({ length: a.months ?? 12 }, (_, k) => addMonths(a.start, k)) : datesOf(a, to);
    for (const d of dates) {
      if (d > to || d <= now || paused(a, d)) continue;
      let n = amountOn(a, d);
      if (left !== Infinity) {
        const interest = Math.min(n, Math.round((left * (a.rate ?? 0) / 100) / 1200));
        n = Math.min(n, left + interest);
        left -= Math.max(0, n - interest);
      }
      if (d < from) continue;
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

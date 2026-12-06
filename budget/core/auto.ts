/* Things NSBudget works out and adds by itself (owner 6 Dec 2026: "type the interest rate and the interest entries are automatic").
   Until now nothing was ever added by itself; these are switched on one by one by the person, every entry they add is tagged "auto",
   linked to its item (due = item:date) so it is never added twice, and shown on Home with Undo.
   how:
     interest  savings account, FD, RD or PPF interest (kind), at rate; into = where FD interest is paid (else the FD itself)
     move      SIP or RD: amount moves from other to account every month on day
     emi       loan EMI: amount paid from other to the loan account on day, split into principal and interest at rate
     value     a thing loses rate% of its value every year, as spending on other (for example Depreciation)
     rise      a saved bill (repeat) goes up by rate% every year on start
     card      credit card: statement on day, due on due (a reminder only, no entry)
     salary    salary day: repeat is the saved salary, offered on day (a reminder only, no entry)
     regular   any regular entry (owner 6 Dec 2026: "Recurring entries, add, edit and delete"): flow out = spending from account on
               category other, in = income other into account, move = account to other; every week, month, quarter, half year or year,
               on day, from start to end (optional)
   Top-up (move and regular, owner 6 Dec 2026 "Top-up SIP"): every topupEvery months the amount goes up by topup (percent x 100 or
   paise, topupHow), never above topupCap when one is set. Each step is rounded to the rupee, the way fund houses do. */
import { addDays, addMonths, type ExtraOf } from './extras';
import { fdCredits, fdMaturity, ppfYear, rdMaturity } from './interest';
import { RuleError, type Entry, type EntryFields } from './model';
import { earn, move, payLoan, spend, type When } from './rules';

export type AutoHow = 'regular' | 'interest' | 'move' | 'emi' | 'value' | 'rise' | 'card' | 'salary' | 'trip' | 'challenge' | 'tax';
export type Auto = {
  name: string; how: AutoHow; account: string; on: boolean; start: string;
  other?: string; into?: string; kind?: 'savings' | 'fd' | 'rd' | 'ppf'; payout?: 'cumulative' | 'quarter' | 'month';
  rate?: number; amount?: number; months?: number; day?: number; due?: number; repeat?: string;
  /* trip: end date; tax: the section a category or account counts for (old tax regime) */
  end?: string; section?: '80c' | '80d';
  every?: 'week' | 'month' | 'quarter' | 'half' | 'year'; flow?: 'out' | 'in' | 'move';
  topup?: number; topupHow?: 'percent' | 'amount'; topupEvery?: number; topupCap?: number;
};

const STEP: Record<NonNullable<Auto['every']>, number> = { week: 0, month: 1, quarter: 3, half: 6, year: 12 };

/* The amount on a date, after the top-ups since the start. */
export function amountOn(a: Auto, date: string): number {
  const base = a.amount ?? 0;
  if (!a.topup || !a.topupEvery) return base;
  const months = (+date.slice(0, 4) - +a.start.slice(0, 4)) * 12 + (+date.slice(5, 7) - +a.start.slice(5, 7)) - (+date.slice(8) < +a.start.slice(8) ? 1 : 0);
  const steps = Math.max(0, Math.floor(months / a.topupEvery));
  let n = base;
  for (let k = 0; k < steps; k++) {
    n = a.topupHow === 'amount' ? n + a.topup : Math.round((n * (1 + a.topup / 10000)) / 100) * 100;
    if (a.topupCap && n >= a.topupCap) return a.topupCap;
  }
  return n;
}

/* The dates of a regular entry or SIP, from the start, up to and including to (at most 2,000). */
export function datesOf(a: Auto, to: string): string[] {
  const out: string[] = [];
  const every = a.how === 'regular' ? a.every ?? 'month' : 'month';
  const count = a.how === 'regular' ? 2000 : a.months || 2000;
  const day = a.day ?? +a.start.slice(8);
  for (let k = 0; k < count; k++) {
    const d = every === 'week' ? addDays(a.start, 7 * k) : onDay(addMonths(a.start, k * STEP[every]).slice(0, 7), day);
    if (d > to || (a.end && d > a.end)) break;
    if (d >= a.start) out.push(d);
  }
  return out;
}

/* The next date from today and its amount, for the list. */
export function nextOf(a: Auto, now = today()): { date: string; amount: number } | null {
  if (!a.on || !(a.how === 'regular' || a.how === 'move' || a.how === 'emi')) return null;
  const date = datesOf(a, addDays(now, 400)).find((d) => d > now);
  return date ? { date, amount: amountOn(a, date) } : null;
}

export const TAG = 'auto';
const today = (): string => new Date().toISOString().slice(0, 10);
const r = (x: Auto): number => (x.rate ?? 0) / 100;   /* rate is saved times 100: 7.25% is 725 */

/* The balance of one account at the end of each day, from its entries. */
function balances(entries: Entry[], account: string): (day: string) => number {
  const moves = entries.filter((e) => e.state === 'live').flatMap((e) => e.lines.filter((l) => l.account === account).map((l) => [e.date, l.value] as const)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return (day) => {
    let n = 0;
    for (const [d, v] of moves) { if (d > day) break; n += v; }
    return n;
  };
}

const onDay = (month: string, day: number): string => {
  const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
};

export type Due = { date: string; fields: EntryFields | null; text: string };

/* Everything this item would have added up to today, oldest first. The engine leaves out the dates already added. */
export function dueOf(x: ExtraOf<'auto'>, entries: Entry[], now = today()): Due[] {
  const a = x.data;
  if (!a.on) return [];
  const w = (date: string, note: string): When => ({ date, note: note + ' · Worked out by NSBudget', tags: [TAG], due: `${x.id}:${date}` });
  const out: Due[] = [];
  const add = (date: string, make: () => EntryFields | null, text: string): void => {
    if (date > now || date < a.start) return;
    try { out.push({ date, fields: make(), text }); } catch (e) { if (!(e instanceof RuleError)) throw e; }
  };
  if (a.how === 'interest') {
    const income = a.other ?? '';
    if (a.kind === 'fd') {
      for (const c of fdCredits({ principal: a.amount ?? 0, rate: r(a), start: a.start, months: a.months ?? 12, payout: a.payout ?? 'cumulative' })) {
        add(c.date, () => earn(w(c.date, 'FD interest'), a.payout === 'cumulative' || !a.into ? a.account : a.into, income, c.n), 'FD interest');
        if (c.last && a.into && a.into !== a.account) {
          const total = a.payout === 'cumulative' ? fdMaturity(a.amount ?? 0, r(a), a.months ?? 12) : a.amount ?? 0;
          /* its own key (the day after), as the last interest has the same date */
          add(c.date, () => move({ ...w(c.date, 'FD matured'), due: `${x.id}:${addDays(c.date, 1)}` }, a.account, a.into!, total), 'FD matured');
        }
      }
    } else if (a.kind === 'rd') {
      const months = a.months ?? 12, end = addMonths(a.start, months);
      for (let k = 0; k < months; k++) { const d = addMonths(a.start, k); if (a.into) add(d, () => move(w(d, 'RD instalment'), a.into!, a.account, a.amount ?? 0), 'RD instalment'); }
      add(end, () => earn(w(end, 'RD interest'), a.account, income, rdMaturity(a.amount ?? 0, r(a), months) - (a.amount ?? 0) * months), 'RD interest');
    } else if (a.kind === 'savings') {
      const bal = balances(entries, a.account);
      /* quarters end in March, June, September and December */
      let qStart = `${a.start.slice(0, 4)}-${String(Math.floor((+a.start.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
      for (;;) {
        const qEnd = addDays(addMonths(qStart, 3), -1);
        if (qEnd >= now) break;
        let n = 0;
        for (let d = qStart < a.start ? a.start : qStart; d <= qEnd; d = addDays(d, 1)) n += Math.max(0, bal(d)) * (r(a) / 36500);
        const v = Math.round(n);
        if (v > 0) add(qEnd, () => earn(w(qEnd, 'Savings interest'), a.account, income, v), 'Savings interest');
        qStart = addMonths(qStart, 3);
      }
    } else if (a.kind === 'ppf') {
      const bal = balances(entries, a.account);
      for (let y = +a.start.slice(0, 4) + (a.start.slice(5, 7) > '03' ? 1 : 0); `${y}-03-31` < now; y++) {
        const lows: number[] = [];
        for (let k = 0; k < 12; k++) {
          const m = addMonths(`${y - 1}-04-01`, k).slice(0, 7);
          let low = Infinity;
          for (let d = `${m}-05`; d <= onDay(m, 31); d = addDays(d, 1)) low = Math.min(low, bal(d));
          lows.push(low === Infinity ? 0 : low);
        }
        const v = ppfYear(lows, r(a));
        if (v > 0) add(`${y}-03-31`, () => earn(w(`${y}-03-31`, 'PPF interest'), a.account, income, v), 'PPF interest');
      }
    }
  } else if (a.how === 'regular') {
    for (const d of datesOf(a, now)) {
      const n = amountOn(a, d);
      add(d, () => a.flow === 'in' ? earn(w(d, a.name), a.account, a.other ?? '', n)
        : a.flow === 'move' ? move(w(d, a.name), a.account, a.other ?? '', n) : spend(w(d, a.name), a.account, [{ account: a.other ?? '', amount: n }]), a.name);
    }
  } else if (a.how === 'move' || a.how === 'emi') {
    const months = a.months || 600;
    const bal = balances(entries, a.account);
    for (let k = 0; k < months; k++) {
      const d = onDay(addMonths(a.start, k).slice(0, 7), a.day ?? +a.start.slice(8));
      if (d > now) break;
      if (a.how === 'move') add(d, () => move(w(d, a.name), a.other ?? '', a.account, amountOn(a, d)), a.name);
      else add(d, () => {
        const owed = Math.max(0, -bal(addDays(d, -1)));
        const interest = Math.min(a.amount ?? 0, Math.round((owed * r(a)) / 1200));
        const paid = Math.min(a.amount ?? 0, owed + interest);
        if (!paid) return null;
        return payLoan(w(d, 'EMI'), a.other ?? '', a.account, paid, interest ? { principal: paid - interest, costs: [{ account: a.into ?? '', amount: interest }] } : { principal: paid, costs: [] });
      }, 'EMI');
    }
  } else if (a.how === 'value') {
    const bal = balances(entries, a.account);
    for (let y = 1; y < 60; y++) {
      const d = addMonths(a.start, 12 * y);
      if (d > now) break;
      add(d, () => {
        const v = Math.round((Math.max(0, bal(addDays(d, -1))) * r(a)) / 100);
        return v > 0 ? lose(w(d, 'Value lost this year'), a.account, a.other ?? '', v) : null;
      }, 'Value lost');
    }
  }
  return out;
}

/* A thing that lost value: spending on the chosen category, and the thing is worth less. */
function lose(w: When, thing: string, expense: string, amount: number): EntryFields {
  return { date: w.date, kind: 'adjust', payee: '', note: w.note ?? '', lines: [{ account: expense, amount, value: amount }, { account: thing, amount: -amount, value: -amount }], needsDetails: false, tags: w.tags ?? [], who: '', due: w.due ?? '' };
}

/* The entries to add now: every item's due dates that have no entry yet (an entry moved to Trash also counts, so it is not added again). */
export function toAdd(autos: ExtraOf<'auto'>[], entries: Entry[], now = today()): { auto: ExtraOf<'auto'>; due: Due }[] {
  const have = new Set(entries.map((e) => e.due).filter(Boolean));
  return autos.filter((x) => x.state === 'live').flatMap((x) => dueOf(x, entries, now).filter((d) => d.fields && !have.has(d.fields.due)).map((due) => ({ auto: x, due })));
}

/* Reminders for Home: card bills, salary day, FD maturing in a week, and the yearly rise of a bill. */
export type Reminder = { id: string; text: string; date: string; href: string; amount?: number };
export function remindersOf(autos: ExtraOf<'auto'>[], entries: Entry[], now = today()): Reminder[] {
  const out: Reminder[] = [];
  const soon = addDays(now, 7);
  for (const x of autos) {
    const a = x.data;
    if (x.state !== 'live' || !a.on) continue;
    if (a.how === 'card' && a.day && a.due) {
      const m = now.slice(0, 7);
      const stmt = onDay(m, a.day) <= now ? onDay(m, a.day) : onDay(addMonths(m + '-01', -1).slice(0, 7), a.day);
      let dueOn = onDay(stmt.slice(0, 7), a.due);
      if (dueOn <= stmt) dueOn = onDay(addMonths(stmt.slice(0, 7) + '-01', 1).slice(0, 7), a.due);
      const owed = -balances(entries, a.account)(stmt);
      if (owed > 0 && dueOn >= now && dueOn <= soon) out.push({ id: x.id, text: `${a.name}: bill due`, date: dueOn, href: `#/account/${a.account}`, amount: owed });
    } else if (a.how === 'salary' && a.day && a.repeat) {
      const d = onDay(now.slice(0, 7), a.day);
      if (d <= now && addDays(d, 3) >= now) out.push({ id: x.id, text: `Salary day: add ${a.name}`, date: d, href: `#/new?use=${a.repeat}&date=${d}` });
    } else if (a.how === 'interest' && a.kind === 'fd') {
      const end = addMonths(a.start, a.months ?? 12);
      if (end >= now && end <= soon) out.push({ id: x.id, text: `${a.name} matures`, date: end, href: `#/account/${a.account}` });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

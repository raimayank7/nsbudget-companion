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
import { today } from './money';
import { RuleError, type Entry, type EntryFields } from './model';
import { earn, employerBenefit, move, payLoan, spend, type When } from './rules';

export type AutoHow = 'regular' | 'doc' | 'limit' | 'interest' | 'move' | 'emi' | 'value' | 'rise' | 'card' | 'salary' | 'trip' | 'challenge' | 'tax';
export type Auto = {
  name: string; how: AutoHow; account: string; on: boolean; start: string;
  other?: string; into?: string; kind?: 'savings' | 'fd' | 'rd' | 'ppf' | 'epf' | 'pf'; payout?: 'cumulative' | 'quarter' | 'month';
  rate?: number; amount?: number; months?: number; day?: number; due?: number; repeat?: string;
  /* trip: end date; tax: the section a category or account counts for (old tax regime) */
  end?: string; section?: '80c' | '80d';
  every?: 'week' | 'month' | 'quarter' | 'half' | 'year'; flow?: 'out' | 'in' | 'move';
  topup?: number; topupHow?: 'percent' | 'amount'; topupEvery?: number; topupCap?: number;
  /* the rise comes every year in this month (school fees in April, a salary rise in April) instead of counting from the start */
  topupMonth?: number;
  /* rise: years already added to the bill. Kept here so it travels with the bill in backups. */
  risen?: number;
  /* dates left out, and a pause between two dates (both included) */
  skip?: string[]; pauseFrom?: string; pauseTo?: string; /* keys (item:date) of its entries deleted forever */ gone?: string[];
  /* SIP goal check: the amount aimed for and the expected return (% a year, times 100) */
  goal?: number; ret?: number;
  /* doc: remind this many days before end (the expiry); months = renewed every so many months
     limit: spending on category other and/or with match in the shop or note, at most amount a month */
  before?: number; match?: string;
};

const STEP: Record<NonNullable<Auto['every']>, number> = { week: 0, month: 1, quarter: 3, half: 6, year: 12 };

/* The amount on a date, after the top-ups since the start. */
export function amountOn(a: Auto, date: string): number {
  const base = a.amount ?? 0;
  if (!a.topup || !a.topupEvery) return base;
  /* a month is full on the start's day, or on the last day of a shorter month */
  const months = (+date.slice(0, 4) - +a.start.slice(0, 4)) * 12 + (+date.slice(5, 7) - +a.start.slice(5, 7)) - (date < onDay(date.slice(0, 7), +a.start.slice(8)) ? 1 : 0);
  let steps = Math.max(0, Math.floor(months / a.topupEvery));
  if (a.topupMonth) {
    /* every year in that month, after the start month */
    steps = 0;
    const mm = String(a.topupMonth).padStart(2, '0');
    for (let y = +a.start.slice(0, 4); y <= +date.slice(0, 4); y++) if (`${y}-${mm}` > a.start.slice(0, 7) && `${y}-${mm}` <= date.slice(0, 7)) steps++;
  }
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
  /* count is of dates really given: a day before the start in the first month is not one of the instalments */
  for (let k = 0; k <= 2000 && out.length < count; k++) {
    const d = every === 'week' ? addDays(a.start, 7 * k) : onDay(addMonths(a.start, k * STEP[every]).slice(0, 7), day);
    if (d > to || (a.end && d > a.end)) break;
    if (d >= a.start) out.push(d);
  }
  return out;
}

/* The next date from today and its amount, for the list. */
export function nextOf(a: Auto, now = today()): { date: string; amount: number } | null {
  if (!a.on || !(a.how === 'regular' || a.how === 'move' || a.how === 'emi')) return null;
  const date = datesOf(a, addDays(now, 800)).find((d) => d > now && !a.skip?.includes(d) && !(a.pauseFrom && d >= a.pauseFrom && (!a.pauseTo || d <= a.pauseTo)));
  return date ? { date, amount: amountOn(a, date) } : null;
}

/* A new pause replaces the old one, so the dates the old one has already left out are kept as skipped dates. */
export function withPause(a: Auto, from: string, to: string, now = today()): Auto {
  const old = a.pauseFrom ? datesOf(a, now).filter((d) => d >= a.pauseFrom! && (!a.pauseTo || d <= a.pauseTo)) : [];
  const skip = [...new Set([...(a.skip ?? []), ...old])].sort().slice(-200);
  return { ...a, pauseFrom: from, pauseTo: to, ...(skip.length ? { skip } : {}) };
}

export const TAG = 'auto';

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

/* Everything this item would have added up to today, oldest first. The engine leaves out the dates already added.
   compound: the interest found here will be saved together, so each quarter or year also earns on the ones before it. */
export function dueOf(x: ExtraOf<'auto'>, entries: Entry[], now = today(), compound = false): Due[] {
  const a = x.data;
  if (!a.on) return [];
  const w = (date: string, note: string): When => ({ date, note: note + ' · Worked out by NSBudget', tags: [TAG], due: `${x.id}:${date}` });
  const out: Due[] = [];
  const left = (d: string): boolean => !!a.skip?.includes(d) || (!!a.pauseFrom && d >= a.pauseFrom && (!a.pauseTo || d <= a.pauseTo));
  /* interest worked out in this run but not saved yet, so the next quarter or year earns on it too */
  const saved = new Set([...entries.map((e) => e.due), ...(a.gone ?? [])]);
  const unsaved: [string, number][] = [];
  const withUnsaved = (bal: (day: string) => number) => (d: string): number => unsaved.reduce((n, [on, v]) => (on < d ? n + v : n), bal(d));
  const pay = (date: string, income: string, v: number, text: string): void => {
    if (compound && date >= a.start && !saved.has(`${x.id}:${date}`)) unsaved.push([date, v]);
    add(date, () => earn(w(date, text), a.account, income, v), text);
  };
  const add = (date: string, make: () => EntryFields | null, text: string): void => {
    if (date > now || date < a.start) return;
    if ((a.how === 'regular' || a.how === 'move' || a.how === 'emi' || a.kind === 'rd' && text === 'RD instalment') && left(date)) return;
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
      const bal = withUnsaved(balances(entries, a.account));
      /* quarters end in March, June, September and December */
      let qStart = `${a.start.slice(0, 4)}-${String(Math.floor((+a.start.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
      for (;;) {
        const qEnd = addDays(addMonths(qStart, 3), -1);
        if (qEnd >= now) break;
        let n = 0;
        for (let d = qStart < a.start ? a.start : qStart; d <= qEnd; d = addDays(d, 1)) n += Math.max(0, bal(d)) * (r(a) / 36500);
        const v = Math.round(n);
        if (v > 0) pay(qEnd, income, v, 'Savings interest');
        qStart = addMonths(qStart, 3);
      }
    } else if (a.kind === 'epf') {
      /* EPF: interest on each month's closing balance, added once a year on 31 March */
      const bal = withUnsaved(balances(entries, a.account));
      for (let y = +a.start.slice(0, 4) + (a.start.slice(5, 7) > '03' ? 1 : 0); `${y}-03-31` < now; y++) {
        let sum = 0;
        /* only months from the item's start, as for savings */
        for (let k = 0; k < 12; k++) { const m = addMonths(`${y - 1}-04-01`, k).slice(0, 7); if (m >= a.start.slice(0, 7)) sum += Math.max(0, bal(onDay(m, 31))); }
        const v = Math.round((sum * r(a)) / 1200);
        if (v > 0) pay(`${y}-03-31`, income, v, 'EPF interest');
      }
    } else if (a.kind === 'ppf') {
      const bal = withUnsaved(balances(entries, a.account));
      for (let y = +a.start.slice(0, 4) + (a.start.slice(5, 7) > '03' ? 1 : 0); `${y}-03-31` < now; y++) {
        const lows: number[] = [];
        for (let k = 0; k < 12; k++) {
          const m = addMonths(`${y - 1}-04-01`, k).slice(0, 7);
          let low = Infinity;
          if (m < a.start.slice(0, 7)) { lows.push(0); continue; }
          for (let d = `${m}-05`; d <= onDay(m, 31); d = addDays(d, 1)) low = Math.min(low, bal(d));
          lows.push(low === Infinity ? 0 : low);
        }
        const v = ppfYear(lows, r(a));
        if (v > 0) pay(`${y}-03-31`, income, v, 'PPF interest');
      }
    }
  } else if (a.how === 'regular') {
    for (const d of datesOf(a, now)) {
      const n = amountOn(a, d);
      add(d, () => a.kind === 'pf' ? employerBenefit(w(d, a.name), a.account, a.other ?? '', n) : a.flow === 'in' ? earn(w(d, a.name), a.account, a.other ?? '', n)
        : a.flow === 'move' ? move(w(d, a.name), a.account, a.other ?? '', n) : spend(w(d, a.name), a.account, [{ account: a.other ?? '', amount: n }]), a.name);
    }
  } else if ((a.how === 'move' || a.how === 'emi') && a.other) {
    const months = a.months || 600;
    const bal = balances(entries, a.account);
    /* principal of EMIs worked out in this run that are not saved yet */
    const have = new Set(entries.map((e) => e.due));
    let pending = 0;
    /* when the day is before the start's day, month 0 has no instalment and one more month is due at the end */
    const first = onDay(a.start.slice(0, 7), a.day ?? +a.start.slice(8)) < a.start ? 1 : 0;
    for (let k = first; k < months + first; k++) {
      const d = onDay(addMonths(a.start, k).slice(0, 7), a.day ?? +a.start.slice(8));
      if (d > now) break;
      if (a.how === 'move') add(d, () => move(w(d, a.name), a.other ?? '', a.account, amountOn(a, d)), a.name);
      else add(d, () => {
        const owed = Math.max(0, -bal(addDays(d, -1)) - pending);
        const interest = Math.min(a.amount ?? 0, Math.round((owed * r(a)) / 1200));
        const paid = Math.min(a.amount ?? 0, owed + interest);
        if (!paid) return null;
        const fields = payLoan(w(d, 'EMI'), a.other ?? '', a.account, paid, interest ? { principal: paid - interest, costs: [{ account: a.into ?? '', amount: interest }] } : { principal: paid, costs: [] });
        if (!have.has(`${x.id}:${d}`)) pending += paid - interest;
        return fields;
      }, 'EMI');
    }
  } else if (a.how === 'value') {
    const bal = balances(entries, a.account);
    /* years worked out now but not yet saved as entries, so the next year starts from what is left */
    const have = new Set(entries.map((e) => e.due));
    let pending = 0;
    for (let y = 1; y < 60; y++) {
      const d = addMonths(a.start, 12 * y);
      if (d > now) break;
      add(d, () => {
        const v = Math.round((Math.max(0, bal(addDays(d, -1)) - pending) * r(a)) / 100);
        if (!have.has(`${x.id}:${d}`)) pending += v;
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
  const have = new Set([...entries.map((e) => e.due).filter(Boolean), ...autos.flatMap((x) => x.data.gone ?? [])]);
  /* monthly or rarer items add once a month at most, so a changed day does not add past months again */
  const month = (due: string): string => due.slice(0, -3);
  const months = new Set([...have].map(month));
  const monthly = (a: Auto): boolean => a.how === 'move' || a.how === 'emi' || (a.how === 'regular' && a.every !== 'week');
  return autos.filter((x) => x.state === 'live').flatMap((x) => dueOf(x, entries, now, true).filter((d) => d.fields && !have.has(d.fields.due) && !(monthly(x.data) && months.has(month(d.fields.due)))).map((due) => ({ auto: x, due })));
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
      /* less what has been paid (or refunded) to the card since the statement */
      const paid = entries.filter((e) => e.state === 'live' && e.date > stmt && e.date <= now).reduce((n, e) => n + e.lines.reduce((m, l) => (l.account === a.account && l.value > 0 ? m + l.value : m), 0), 0);
      const owed = -balances(entries, a.account)(stmt) - paid;
      if (owed > 0 && dueOn >= now && dueOn <= soon) out.push({ id: x.id, text: `${a.name}: bill due`, date: dueOn, href: `#/account/${a.account}`, amount: owed });
    } else if (a.how === 'salary' && a.day && a.repeat) {
      /* the latest payday, which may be at the end of last month */
      let d = onDay(now.slice(0, 7), a.day);
      if (d > now) d = onDay(addMonths(now.slice(0, 7) + '-01', -1).slice(0, 7), a.day);
      if (d >= a.start && addDays(d, 3) >= now) out.push({ id: x.id, text: `Salary day: add ${a.name}`, date: d, href: `#/new?use=${a.repeat}&date=${d}` });
    } else if (a.how === 'doc') {
      const end = expiryOf(a, now);
      if (end && end >= addDays(now, -30) && end <= addDays(now, a.before ?? 30)) out.push({ id: x.id, text: end < now ? `${a.name}: expired` : `${a.name}: renew by`, date: end, href: '#/planning', amount: a.amount });
    } else if (a.how === 'interest' && a.kind === 'fd') {
      const end = addMonths(a.start, a.months ?? 12);
      if (end >= now && end <= soon) out.push({ id: x.id, text: `${a.name} matures`, date: end, href: `#/account/${a.account}` });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* SIP goal check: the first date the account reaches the goal, with the SIP (and its top-up) and the expected return, or '' within 50 years. */
export function reachDate(a: Auto, balanceNow: number, now = today()): string {
  if (!a.goal) return '';
  let bal = balanceNow;
  if (bal >= a.goal) return now;
  const monthly = (a.ret ?? 0) / 120000;
  const limit = addMonths(now, 600);
  const dates = datesOf(a, limit).filter((d) => d > now && !a.skip?.includes(d) && !(a.pauseFrom && d >= a.pauseFrom && (!a.pauseTo || d <= a.pauseTo)));
  let last = now;
  for (const d of dates) {
    const gap = Math.max(0, Math.round((Date.parse(d) - Date.parse(last)) / (30.44 * 864e5)));
    bal = bal * (1 + monthly) ** gap + amountOn(a, d);
    last = d;
    if (bal >= a.goal) return d;
  }
  /* a SIP that has stopped (or is paused for good): only the return grows the money from then on */
  if (monthly > 0 && bal > 0) for (let d = addMonths(last, 1); d <= limit; d = addMonths(d, 1)) { bal *= 1 + monthly; if (bal >= a.goal) return d; }
  return '';
}

/* A document's next expiry: end, or if it renews every few months, the next one from today. */
export function expiryOf(a: Auto, now = today()): string {
  let d = a.end ?? '';
  if (!d) return '';
  for (let k = 1; a.months && d < now && k < 600; k++) d = addMonths(a.end!, a.months * k);
  return d;
}

/* Spending rules: how much was spent this month on the rule's category and/or shop words. */
export type RuleState = { auto: ExtraOf<'auto'>; spent: number; limit: number; over: boolean; near: boolean };
export function rulesOf(autos: ExtraOf<'auto'>[], monthEntries: Entry[], isExpense: (id: string) => boolean): RuleState[] {
  return autos.filter((x) => x.state === 'live' && x.data.on && x.data.how === 'limit' && x.data.amount).map((x) => {
    const a = x.data;
    const words = (a.match ?? '').toLowerCase().trim();
    let spent = 0;
    for (const e of monthEntries) {
      if (e.state !== 'live' || (words && !`${e.payee} ${e.note}`.toLowerCase().includes(words))) continue;
      for (const l of e.lines) if (a.other ? l.account === a.other : isExpense(l.account)) spent += l.value;
    }
    const limit = a.amount!;
    return { auto: x, spent, limit, over: spent > limit, near: spent >= limit * 0.8 };
  });
}

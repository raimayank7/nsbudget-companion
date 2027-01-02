/* Automatic: things NSBudget works out and adds by itself (owner 6 Dec 2026). The page lists them and sets them up; the runner adds what
   is due each time NSBudget opens or comes back, as one change with Undo; Home shows the reminders. */
import { Bell, BellRing, Repeat } from 'lucide-react';
import { useEffect, useState } from 'react';
import { withPause, amountOn, datesOf, nextOf, reachDate, toAdd, remindersOf, type Auto, type AutoHow } from '../core/auto';
import { apply, db, getDevice, newId, setDevice, type Command } from '../core/db';
import type { ExtraOf } from '../core/extras';
import { checkRules, groupOf, type Account, type Entry, type EntryFields, PlainError } from '../core/model';
import { plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import { addDays, addMonths } from '../core/extras';
import { EmptyPicture } from './Friendly';
import { SubsFound } from './Subs';
import { NEWS, VERSION } from '../version';
import type { Overview } from '../core/read';
import { fdMaturity, rdMaturity } from '../core/interest';
import { Busy, count, Problem, refresh, saved, say, useData, useJob } from './kit';

const autosOf = (view: Overview): ExtraOf<'auto'>[] => view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto');
async function entriesFor(autos: ExtraOf<'auto'>[]): Promise<Entry[]> {
  const ids = [...new Set(autos.flatMap((x) => [x.data.account, x.data.into ?? ''].filter(Boolean)))];
  const onAccounts = ids.length ? await db.entries.where('accounts').anyOf(ids).distinct().toArray() : [];
  /* dates already added are found by their own key too, whatever account the entry or item has now */
  const added = await Promise.all(autos.map((x) => db.entries.where('due').between(x.id + ':', x.id + ':\uffff').toArray()));
  return [...new Map([...onAccounts, ...added.flat()].map((e) => [e.id, e])).values()];
}

/* Whole calendar years from start to now, so the first anniversary counts on its own day. */
export function yearsSince(start: string, now: string): number {
  const n = +now.slice(0, 4) - +start.slice(0, 4);
  return addMonths(start, 12 * n) > now ? n - 1 : n;
}

/* A rate or percent typed as a number, such as 7.5. '7,5' is not read as 7. */
const percentOfText = (t: string): number => (/^\s*(\d+(\.\d*)?|\.\d+)\s*%?\s*$/.test(t) ? Math.round(parseFloat(t) * 100) : NaN);

/* Adds what is due, once when NSBudget opens and when it comes back. */
export function useAutoRunner(view: Overview): void {
  useEffect(() => {
    let busy = false;
    const add = async (): Promise<void> => {
        /* read again here: another run (or another tab) may have just saved */
        const extras = (await db.extras.where('kind').anyOf('auto', 'repeat').toArray()).filter((x) => x.state === 'live');
        const autos = extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.data.on);
        if (!autos.length) return;
        /* one entry the rules refuse must not stop all the others */
        const accounts = new Map((await db.accounts.toArray()).map((a) => [a.id, a]));
        const allowed = (f: EntryFields): boolean => { try { checkRules(f, (id) => accounts.get(id), view.settings.currency); return true; } catch { return false; } };
        const due = toAdd(autos, await entriesFor(autos)).filter((d) => allowed(d.due.fields!));
        const commands: Command[] = due.map((d) => ({ do: 'entry.add', id: newId(), fields: d.due.fields! }));
        /* a bill that goes up every year: once per new year since it started */
        const rises = (await getDevice<Record<string, number>>('auto-rises')) ?? {};
        const raised = new Set<string>();
        for (const x of autos.filter((y) => y.data.how === 'rise' && y.data.repeat)) {
          const years = yearsSince(x.data.start, today());
          const done = x.data.risen ?? rises[x.id] ?? 0;   /* the count kept with the data wins, so a restored backup is raised correctly */
          const bill = extras.find((y): y is ExtraOf<'repeat'> => y.kind === 'repeat' && y.id === x.data.repeat);
          if (!bill) continue;
          const risen = Math.max(years, done, 0);
          if (x.data.risen !== risen) commands.push({ do: 'extra.edit', id: x.id, rev: x.rev, fields: { kind: 'auto', data: { ...x.data, risen } } });
          if (years <= done) continue;
          rises[x.id] = years;
          /* two items on one bill raise it once */
          if (raised.has(bill.id)) continue;
          raised.add(bill.id);
          const k = (1 + (x.data.rate ?? 0) / 10000) ** (years - done);
          const lines = bill.data.entry.lines.map((l) => ({ ...l, amount: Math.round(l.amount * k), value: Math.round(l.value * k) }));
          const fix = lines.reduce((n, l) => n + l.value, 0);
          if (fix) { lines[0]!.value -= fix; lines[0]!.amount -= fix; }
          commands.push({ do: 'extra.edit', id: bill.id, rev: bill.rev, fields: { kind: 'repeat', data: { ...bill.data, entry: { ...bill.data.entry, lines } } } });
        }
        if (!commands.length) return;
        const batch = newId();
        saved(await apply(batch, commands));
        await setDevice('auto-rises', rises);
        const added = commands.filter((c) => !(c.do === 'extra.edit' && c.fields.kind === 'auto')).length;
        if (added) say(`${count(added, 'change')} added by NSBudget (recurring entries). Check them in Entries.`, batch);
    };
    /* one run at a time, also across two open tabs, so nothing is added twice */
    const run = async (): Promise<void> => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        if (navigator.locks) await navigator.locks.request('nsbudget-auto-add', add);
        else await add();
      } catch { /* the next start tries again */ } finally { busy = false; }
    };
    void run();
    const back = (): void => void run();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [view.extras]);
}

/* Home: card bills, salary day and FDs maturing this week. */
export function AutoReminders({ view }: { view: Overview }) {
  const autos = autosOf(view);
  const d = useData(async () => (autos.length ? remindersOf(autos, await entriesFor(autos)) : []), [view.extras]);
  if (!d?.length) return null;
  return (
    <section aria-labelledby="h-auto"><div className="head"><h2 id="h-auto"><Bell className="hi" aria-hidden="true" />Reminders</h2><a href="#/recurring">Recurring entries</a></div>
      <ul className="plain due-list">{d.map((r) => <li key={r.id + r.date} className="between" data-reminder><a href={r.href}><span className="text">{r.text}<small>{showDate(r.date)}</small></span>{r.amount ? <strong>{showMoney(r.amount, view.settings.currency)}</strong> : null}</a></li>)}</ul>
    </section>
  );
}

const KINDS: { how: AutoHow; kind?: Auto['kind']; name: string; help: string; types: Account['type'][] }[] = [
  { how: 'regular', name: 'Regular payment or income', help: 'Rent, school fees, a subscription, salary or a regular transfer: added by itself on its dates.', types: [] },
  { how: 'move', name: 'SIP or monthly saving', help: 'The amount moves into the investment every month on its day. Add a top-up to raise it every year.', types: ['investment', 'savings'] },
  { how: 'interest', kind: 'savings', name: 'Savings account interest', help: 'Added at the end of each quarter, worked out on the balance of each day.', types: ['bank', 'savings'] },
  { how: 'interest', kind: 'fd', name: 'Fixed deposit (FD)', help: 'Interest every quarter (or paid out), and the amount back when it matures.', types: ['savings', 'investment'] },
  { how: 'interest', kind: 'rd', name: 'Recurring deposit (RD)', help: 'The instalment every month, and the interest when it matures.', types: ['savings', 'investment'] },
  { how: 'regular', kind: 'pf', name: 'EPF or NPS from your employer', help: "Your employer's share, added to your EPF or NPS every month. Your own share is in your salary entry (deductions), so it is not counted twice.", types: ['savings', 'investment'] },
  { how: 'interest', kind: 'epf', name: 'EPF interest', help: 'Added on 31 March, on the balance at the end of each month (8.25% for 2024-25; type the rate EPFO announces).', types: ['savings', 'investment'] },
  { how: 'interest', kind: 'ppf', name: 'PPF interest', help: 'Added on 31 March, on the lowest balance between the 5th and the end of each month.', types: ['savings', 'investment'] },
  { how: 'emi', name: 'Loan EMI', help: 'Each EMI is split into interest (spending) and the part off the loan.', types: ['loan', 'borrowed'] },
  { how: 'value', name: 'Loses value every year', help: 'A car, phone or computer is worth less each year, so what you own stays realistic.', types: ['thing'] },
  { how: 'card', name: 'Credit card bill', help: 'A reminder before the due date, with the bill amount.', types: ['card'] },
  { how: 'rise', name: 'Bill goes up every year', help: 'Rent or another saved bill rises by a percentage every year.', types: [] },
  { how: 'salary', name: 'Salary day', help: 'A reminder on payday to add your saved salary.', types: [] },
];
const REMIND: AutoHow[] = ['card', 'rise', 'salary'];
const PLANS: AutoHow[] = ['trip', 'challenge', 'tax', 'doc', 'limit'];
const kindOf = (a: Auto): number => Math.max(0, KINDS.findIndex((y) => y.how === a.how && (y.kind ?? '') === (a.kind ?? '')));
const EVERY: Record<NonNullable<Auto['every']>, string> = { week: 'Every week', month: 'Every month', quarter: 'Every 3 months', half: 'Every 6 months', year: 'Every year' };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pct = (n?: number): string => (n ? String(n / 100) : '');
type Form = { pick: number; name: string; account: string; other: string; into: string; rate: string; amount: string; months: string; day: string; due: string; start: string; end: string;
  payout: Auto['payout']; repeat: string; flow: NonNullable<Auto['flow']>; every: NonNullable<Auto['every']>; topHow: '' | 'percent' | 'amount'; top: string; topEvery: string; topCap: string; topMonth: string;
  goal: string; ret: string; id: string; rev: string };
const blank = (): Form => ({ pick: 0, name: '', account: '', other: '', into: '', rate: '', amount: '', months: '12', day: '', due: '', start: today(), end: '', payout: 'cumulative', repeat: '',
  flow: 'out', every: 'month', topHow: '', top: '', topEvery: '12', topCap: '', topMonth: '', goal: '', ret: '', id: '', rev: '' });
const boxMoney = (n: number | undefined, currency: string): string => (n ? plainMoney(n, currency).replace(/\.0+$/, '') : '');

/* The form filled from a saved item, to change it. */
function formOf(x: ExtraOf<'auto'>, currency: string): Form {
  const a = x.data;
  return { ...blank(), pick: kindOf(a), name: a.name, account: a.account, other: a.other ?? '', into: a.into ?? '', rate: pct(a.rate), amount: boxMoney(a.amount, currency), months: String(a.months ?? 12),
    day: a.day ? String(a.day) : '', due: a.due ? String(a.due) : '', start: a.start, end: a.end ?? '', payout: a.payout ?? 'cumulative', repeat: a.repeat ?? '', flow: a.flow ?? 'out', every: a.every ?? 'month',
    topHow: a.topup ? a.topupHow ?? 'percent' : '', top: a.topup ? (a.topupHow === 'amount' ? boxMoney(a.topup, currency) : pct(a.topup)) : '', topEvery: String(a.topupEvery ?? 12), topCap: boxMoney(a.topupCap, currency), topMonth: a.topupMonth ? String(a.topupMonth) : '',
    goal: boxMoney(a.goal, currency), ret: pct(a.ret), id: x.id, rev: x.rev };
}

export function AutoPage({ view }: { view: Overview }) {
  const [f, setF] = useState<Form | null>(null);
  const [del, setDel] = useState<{ x: ExtraOf<'auto'>; n: number } | null>(null);
  const [pause, setPause] = useState<{ id: string; from: string; to: string } | null>(null);
  /* "Make this recurring" from an entry: #/recurring?from=<entry id> */
  const fromEntry = (from: string, every: NonNullable<Auto['every']> = 'month'): void => {
    void db.entries.get(from).then((e) => {
      if (!e) return;
      const own = (id: string): boolean => { const t = view.byId.get(id)?.type; return !!t && (groupOf(t) === 'own' || groupOf(t) === 'owe'); };
      const minus = e.lines.find((l) => l.value < 0 && own(l.account));
      const plus = e.lines.filter((l) => l.value > 0).sort((a, b) => b.value - a.value)[0];
      const flow: Form['flow'] = e.kind === 'income' ? 'in' : e.kind === 'transfer' ? 'move' : 'out';
      const account = flow === 'in' ? e.lines.find((l) => l.value > 0 && own(l.account))?.account ?? '' : minus?.account ?? '';
      const other = flow === 'in' ? e.lines.find((l) => l.value < 0 && !own(l.account))?.account ?? '' : plus?.account ?? '';
      /* spending split over several categories: the whole spend, under the largest one */
      const spends = e.lines.filter((l) => l.value > 0 && view.byId.get(l.account)?.type === 'expense');
      const split = flow === 'out' && spends.length > 1;
      const amount = flow === 'in' ? -(e.lines.find((l) => l.account === other)?.value ?? 0) : split ? spends.reduce((n, l) => n + l.value, 0) : plus?.value ?? 0;
      const start = every === 'week' ? addDays(e.date, 7) : addMonths(e.date, every === 'quarter' ? 3 : every === 'half' ? 6 : every === 'year' ? 12 : 1);
      setF({ ...blank(), pick: 0, flow, account, other, every, amount: boxMoney(amount, view.settings.currency), name: e.payee || view.byId.get(other)?.name || '', day: String(+e.date.slice(8)), start });
      if (split) say(`This entry had ${spends.length} categories. The whole amount is put under ${view.byId.get(other)?.name ?? 'one'}; change it if needed.`);
      requestAnimationFrame(() => document.getElementById('au-h')?.scrollIntoView({ block: 'start' }));
    });
  };
  useEffect(() => {
    const from = new URLSearchParams(location.hash.split('?')[1] ?? '').get('from');
    if (!from) return;
    history.replaceState(null, '', '#/recurring');
    fromEntry(from);
  }, []);
  const job = useJob();
  const { currency } = view.settings;
  const autos = autosOf(view).filter((x) => x.state === 'live' && !PLANS.includes(x.data.how));
  const adds = autos.filter((x) => !REMIND.includes(x.data.how));
  const reminds = autos.filter((x) => REMIND.includes(x.data.how));
  const live = view.accounts.filter((a) => a.state === 'live');
  const byType = (types: Account['type'][]): Account[] => live.filter((a) => types.includes(a.type));
  const money = live.filter((a) => groupOf(a.type) === 'own' || groupOf(a.type) === 'owe');
  const bills = view.extras.filter((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.state === 'live');
  const k = f ? KINDS[f.pick]! : KINDS[0]!;
  const set = (p: Partial<Form>): void => setF({ ...f!, ...p });
  const sel = (name: string, label: string, value: string, list: { id: string; name: string }[], change: (v: string) => void, none = 'Choose…') => (
    <div className="field"><label htmlFor={'au-' + name}>{label}</label><select id={'au-' + name} name={'au' + name} value={value} onChange={(e) => change(e.target.value)}><option value="">{none}</option>{list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
  );
  /* the usual category, made on Save when the budget does not have it yet */
  const cat = (name: 'other' | 'into', label: string, type: 'income' | 'expense', usual: string) => {
    const list = live.filter((a) => a.type === type);
    const has = list.find((a) => a.name.toLowerCase() === usual.toLowerCase());
    const value = f![name] || (has ? has.id : 'new:' + usual);
    if (!f![name]) queueMicrotask(() => setF((g) => (g && !g[name] ? { ...g, [name]: value } : g)));
    return (
      <div className="field"><label htmlFor={'au-' + name}>{label}</label><select id={'au-' + name} name={'au' + name} value={value} onChange={(e) => set({ [name]: e.target.value } as Partial<Form>)}>
        {has ? null : <option value={'new:' + usual}>{usual} (add as a new category)</option>}{list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
    );
  };
  const inp = (name: keyof Form, label: string, mode: 'decimal' | 'numeric' | 'text' = 'decimal', type = 'text') => (
    <div className="field"><label htmlFor={'au-' + name}>{label}</label><input id={'au-' + name} name={'au' + name} type={type} inputMode={mode === 'text' ? undefined : mode} value={f![name] as string} onChange={(e) => set({ [name]: e.target.value } as Partial<Form>)} /></div>
  );
  const save = (): void => void job.run('Saving…', async () => {
    if (!f) return;
    const usesRate = k.how === 'interest' || k.how === 'emi' || k.how === 'value' || k.how === 'rise';
    const rate = usesRate && f.rate ? percentOfText(f.rate) : 0;
    if (Number.isNaN(rate)) throw new PlainError('Type the rate as a number, such as 7.5.');
    const read = f.amount ? readMoney(f.amount, currency) : 0;
    /* the amount box is not shown for every kind */
    const needs = k.how === 'regular' || k.how === 'move' || k.how === 'emi' || k.kind === 'fd' || k.kind === 'rd';
    if (needs && !read) throw new PlainError(f.amount ? 'Type the amount as a number, such as 5000.' : 'Type the amount.');
    const amount = read ?? 0;
    const data: Auto = { name: f.name.trim() || k.name, how: k.how, account: f.account, on: true, start: f.start };
    const was = f.id ? autos.find((x) => x.id === f.id)?.data : undefined;
    if (was) { data.on = was.on; if (was.skip?.length) data.skip = was.skip; if (was.gone?.length) data.gone = was.gone; if (was.pauseFrom) { data.pauseFrom = was.pauseFrom; if (was.pauseTo) data.pauseTo = was.pauseTo; } }
    if (k.kind) data.kind = k.kind;
    if (f.other) data.other = f.other;
    if (f.into) data.into = f.into;
    if (rate) data.rate = rate;
    if (amount) data.amount = amount;
    if (k.kind === 'fd' || k.kind === 'rd') {
      data.months = parseInt(f.months.trim() || '12', 10);
      if (!(data.months > 0)) throw new PlainError('Type the term in months.');
    } else if (k.how === 'move' || k.how === 'emi') data.months = Math.max(0, parseInt(f.months || '0', 10) || 0);
    if (f.day) data.day = Math.min(31, Math.max(1, parseInt(f.day, 10)));
    if (f.due) data.due = Math.min(31, Math.max(1, parseInt(f.due, 10)));
    if (k.kind === 'fd') data.payout = f.payout;
    if (f.repeat) data.repeat = f.repeat;
    if (k.how === 'rise') data.risen = was?.risen ?? 0;
    if (k.how === 'regular') {
      data.flow = k.kind === 'pf' ? 'in' : f.flow;
      data.every = f.every;
      if (f.every === 'week') delete data.day;
      if (f.end) { if (f.end < f.start) throw new PlainError('The last date is before the first date.'); data.end = f.end; }
      if (!data.other) throw new PlainError(f.flow === 'move' ? 'Choose where the money goes.' : f.flow === 'in' ? 'Choose the income category.' : 'Choose the spending category.');
      if (f.flow === 'move' && data.other === data.account) throw new PlainError('Choose two different accounts.');
    }
    if ((k.how === 'move' || k.how === 'regular') && f.topHow && f.top) {
      const n = f.topHow === 'amount' ? readMoney(f.top, currency) ?? 0 : percentOfText(f.top);
      if (!(n > 0)) throw new PlainError('Type the top-up as a number.');
      if (f.topHow === 'percent' && n > 10000) throw new PlainError('The top-up can be at most 100%.');
      data.topup = n;
      data.topupHow = f.topHow;
      data.topupEvery = Math.min(60, Math.max(1, parseInt(f.topEvery || '12', 10) || 12));
      const cap = f.topCap ? readMoney(f.topCap, currency) ?? 0 : 0;
      if (cap) { if (cap < amount) throw new PlainError('The highest amount is below the amount you start with.'); data.topupCap = cap; }
      if (f.topMonth && data.topupEvery === 12) data.topupMonth = Number(f.topMonth);
    }
    if (k.how === 'move' && f.goal) {
      const g = readMoney(f.goal, currency) ?? 0;
      if (g > 0) {
        data.goal = g;
        if (f.ret) { data.ret = percentOfText(f.ret); if (Number.isNaN(data.ret)) throw new PlainError('Type the expected return as a number, such as 12.'); }
      }
    }
    if (k.kind === 'pf') { data.flow = 'in'; data.every = 'month'; }
    if ((k.how === 'rise' || k.how === 'salary') && !f.repeat) throw new PlainError('Choose the saved bill or salary.');
    if (k.how === 'rise' || k.how === 'salary') data.account = bills.find((b) => b.id === f.repeat)?.data.entry.lines[0]?.account ?? '';
    if (!data.account) throw new PlainError('Choose the account.');
    if ((k.how === 'move' || k.how === 'emi') && !data.other) throw new PlainError('Choose the account it is paid from.');
    /* a loan is paid only with your own money */
    const from = view.byId.get(data.other ?? '');
    if (k.how === 'emi' && (!from || groupOf(from.type) !== 'own')) throw new PlainError('Choose the bank or cash account the EMI is paid from.');
    if (k.how === 'card' && !(data.day && data.due)) throw new PlainError('Type the statement day and the due day.');
    if (k.how === 'salary' && !data.day) throw new PlainError('Type the payday, such as 1.');
    if ((k.how === 'rise' || k.how === 'value') && !rate) throw new PlainError('Type the percentage a year.');
    if (k.how === 'rise' && autos.some((x) => x.id !== f.id && x.data.how === 'rise' && x.data.repeat === data.repeat)) throw new PlainError('This bill already goes up every year. Change that item instead.');
    if (k.how === 'interest' && !rate) throw new PlainError('Type the interest rate.');
    if (k.how === 'interest' && !data.other) throw new PlainError('Choose the income category for the interest (for example Interest).');
    const made: Command[] = [];
    for (const key of ['other', 'into'] as const) {
      const v = data[key];
      if (!v?.startsWith('new:')) continue;
      const id = newId();
      made.push({ do: 'account.add', id, fields: { name: v.slice(4), type: k.kind === 'pf' ? 'benefit' : key === 'other' && k.how === 'interest' ? 'income' : 'expense', currency, from: '', locked: false, hidden: false, note: '' } });
      data[key] = id;
    }
    saved(await apply(newId(), [...made, f.id ? { do: 'extra.edit', id: f.id, rev: f.rev, fields: { kind: 'auto', data } } : { do: 'extra.add', id: newId(), fields: { kind: 'auto', data } }]));
    say(f.id ? 'Changes saved. Entries already added stay as they are; the changes count from the next date.' : 'Saved. NSBudget adds what is due now and from now on.');
    setF(null);
    refresh();
  });
  const stop = (x: ExtraOf<'auto'>, on: boolean): void => void job.run('', async () => {
    /* dates that passed while it was stopped are not added when it starts again */
    const a = x.data;
    const missed = on && (a.how === 'regular' || a.how === 'move' || a.how === 'emi') ? datesOf(a, addDays(today(), -1)) : [];
    const skip = [...new Set([...(a.skip ?? []), ...missed])].sort().slice(-200);
    saved(await apply(newId(), [{ do: 'extra.edit', id: x.id, rev: x.rev, fields: { kind: 'auto', data: { ...a, on, ...(skip.length ? { skip } : {}) } } }]));
    if (on && missed.length) say('Running again. Dates while it was stopped are not added.');
    refresh();
  });
  const change = (x: ExtraOf<'auto'>, data: Auto, text: string): void => void job.run('', async () => {
    saved(await apply(newId(), [{ do: 'extra.edit', id: x.id, rev: x.rev, fields: { kind: 'auto', data } }]));
    say(text);
    setPause(null);
    refresh();
  });
  const added = (x: ExtraOf<'auto'>): Promise<Entry[]> => db.entries.where('state').equals('live').filter((e) => e.due.startsWith(x.id + ':')).toArray();
  const askDelete = (x: ExtraOf<'auto'>): void => void job.run('', async () => setDel({ x, n: (await added(x)).length }));
  const remove = (x: ExtraOf<'auto'>, withEntries: boolean): void => void job.run('Deleting…', async () => {
    const list = withEntries ? await added(x) : [];
    const batch = newId();
    saved(await apply(batch, [{ do: 'extra.trash', id: x.id, rev: x.rev }, ...list.map((e): Command => ({ do: 'entry.trash', id: e.id, rev: e.rev }))]));
    say(withEntries ? `Deleted, with ${count(list.length, 'entry', 'entries')} it added (in Trash).` : 'Deleted. The entries it added stay; nothing more will be added.', batch);
    setDel(null);
    refresh();
  });
  const preview = f && k.kind === 'fd' && f.amount && f.rate ? fdMaturity(readMoney(f.amount, currency) ?? 0, parseFloat(f.rate), parseInt(f.months || '12', 10) || 12)
    : f && k.kind === 'rd' && f.amount && f.rate ? rdMaturity(readMoney(f.amount, currency) ?? 0, parseFloat(f.rate), parseInt(f.months || '12', 10) || 12) : 0;
  const topPreview = (() => {
    if (!f || !f.topHow || !f.top || !f.amount || !(k.how === 'move' || k.how === 'regular')) return '';
    const n0 = readMoney(f.amount, currency) ?? 0;
    const step = f.topHow === 'amount' ? readMoney(f.top, currency) ?? 0 : Math.round(parseFloat(f.top) * 100);
    const cap = f.topCap ? readMoney(f.topCap, currency) ?? 0 : 0;
    const ev = parseInt(f.topEvery || '12', 10) || 12;
    const a: Auto = { name: '', how: 'move', account: '', on: true, start: '2000-01-01', amount: n0, topup: step, topupHow: f.topHow, topupEvery: ev, topupCap: cap || undefined };
    const at = (m: number): string => showMoney(nextAmt(a, m), currency);
    return `Now ${at(0)}, then ${at(ev)}, ${at(2 * ev)}, ${at(3 * ev)}…`;
  })();
  const fyStart = (() => { const t = today(); return (t.slice(5) >= '04-01' ? t.slice(0, 4) : String(+t.slice(0, 4) - 1)) + '-04-01'; })();
  const tds = useData(async () => {
    const list = await db.entries.where('state').equals('live').filter((e) => e.date >= fyStart && e.tags.includes('auto') && /FD interest|RD interest/.test(e.note)).toArray();
    const by = new Map<string, number>();
    for (const e of list) { const a = e.lines.find((l) => l.value > 0); if (a) by.set(a.account, (by.get(a.account) ?? 0) + a.value); }
    return [...by].filter(([, n]) => n > 5_000_000);
  }, [view.extras]);
  const row = (x: ExtraOf<'auto'>) => {
    const nx = nextOf(x.data);
    const a = x.data;
    const what = a.how === 'regular' ? `${EVERY[a.every ?? 'month']} · ${a.flow === 'in' ? 'into' : 'from'} ${view.byId.get(a.account)?.name ?? ''}${a.other ? ` · ${view.byId.get(a.other)?.name ?? ''}` : ''}`
        : [KINDS[kindOf(a)]!.name === a.name ? '' : KINDS[kindOf(a)]!.name, a.amount && (a.how === 'move' || a.how === 'emi') ? showMoney(a.amount, currency) + ' a month' : '', a.rate ? `${pct(a.rate)}%` : '', view.byId.get(a.account)?.name ?? ''].filter(Boolean).join(' · ');
    return (
      <li key={x.id} data-auto={a.how} data-auto-name={a.name}><span><strong>{a.name}</strong>
        <small>{what}{a.topup ? ` · top-up ${a.topupHow === 'amount' ? showMoney(a.topup, currency) : pct(a.topup) + '%'} ${a.topupEvery === 12 ? ' a year' : ` every ${a.topupEvery} months`}` : ''}{a.on ? '' : ' · stopped'}</small>
        {a.on && nx ? <small data-next>Next: {showDate(nx.date)} · {showMoney(nx.amount, currency)}</small> : null}
        {a.skip?.some((d) => d >= today()) ? <small>Skipping {a.skip.filter((d) => d >= today()).map(showDate).join(', ')}</small> : null}
        {a.pauseFrom && (!a.pauseTo || a.pauseTo >= today()) ? <small data-paused>Paused from {showDate(a.pauseFrom)}{a.pauseTo ? ` to ${showDate(a.pauseTo)}` : ''}</small> : null}
        {a.goal ? <small data-goal>{(() => { const d = reachDate(a, view.worth.get(a.account)?.worth ?? view.balances.get(a.account) ?? 0); return d ? `Goal ${showMoney(a.goal, currency)}: about ${new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}` : `Goal ${showMoney(a.goal, currency)}: not within 50 years at this amount`; })()}</small> : null}</span>
        <span className="row tight">
          <button type="button" data-edit onClick={() => { setDel(null); setF(formOf(x, currency)); }}>Edit<span className="sr"> {a.name}</span></button>
          <button type="button" onClick={() => stop(x, !a.on)}>{a.on ? 'Stop' : 'Start again'}<span className="sr"> {a.name}</span></button>
          {a.on && nx ? <button type="button" data-skip onClick={() => change(x, { ...a, skip: [...(a.skip ?? []), nx.date].slice(-200) }, `${showDate(nx.date)} will be skipped.`)}>Skip next<span className="sr"> {a.name}</span></button> : null}
          {a.how === 'regular' || a.how === 'move' || a.how === 'emi' ? (a.pauseFrom && (!a.pauseTo || a.pauseTo >= today())
            ? <button type="button" data-resume onClick={() => { const b = { ...a }; if (a.pauseFrom! < today()) b.pauseTo = addDays(today(), -1); else { delete b.pauseFrom; delete b.pauseTo; } change(x, b, 'Running again.'); }}>Resume<span className="sr"> {a.name}</span></button>
            : <button type="button" data-pause onClick={() => setPause({ id: x.id, from: today(), to: addMonths(today(), 1) })}>Pause<span className="sr"> {a.name}</span></button>) : null}
          <button type="button" className="plain-button" data-delete onClick={() => askDelete(x)}>Delete<span className="sr"> {a.name}</span></button></span>
        {pause?.id === x.id ? <div className="ask" role="group" aria-label={`Pause ${a.name}`} data-ask-pause>
          <p>Nothing is added between these dates. It starts again by itself after.</p>
          <div className="grid pair"><div className="field"><label htmlFor="pz-from">From</label><input id="pz-from" name="pzfrom" type="date" value={pause.from} onChange={(e) => setPause({ ...pause, from: e.target.value })} /></div>
            <div className="field"><label htmlFor="pz-to">To</label><input id="pz-to" name="pzto" type="date" value={pause.to} onChange={(e) => setPause({ ...pause, to: e.target.value })} /></div></div>
          <div className="row"><button type="button" className="main" onClick={() => pause.from && pause.to >= pause.from ? change(x, withPause(a, pause.from, pause.to), `Paused until ${showDate(pause.to)}.`) : undefined}>Pause</button><button type="button" onClick={() => setPause(null)}>Cancel</button></div></div> : null}
        {del?.x.id === x.id ? <div className="ask" role="group" aria-label={`Delete ${a.name}?`} data-ask-delete>
          <p>Delete <strong>{a.name}</strong>? Nothing more will be added. {del.n ? `It has added ${count(del.n, 'entry', 'entries')} so far.` : 'It has not added any entries yet.'}</p>
          <div className="row">{del.n ? <button type="button" className="danger" onClick={() => remove(x, true)}>Delete it and its {count(del.n, 'entry', 'entries')}</button> : null}
            <button type="button" className={del.n ? '' : 'danger'} onClick={() => remove(x, false)}>{del.n ? 'Delete, keep the entries' : 'Delete'}</button>
            <button type="button" onClick={() => setDel(null)}>Cancel</button></div></div> : null}
      </li>
    );
  };
  const otherList = f?.flow === 'in' ? live.filter((a) => a.type === 'income') : f?.flow === 'move' ? money.filter((a) => a.id !== f.account) : live.filter((a) => a.type === 'expense');
  return (
    <>
      <h1 tabIndex={-1}>Recurring entries</h1>
      <p className="lead">Entries that repeat, added by NSBudget on their dates: rent, salary, SIPs (with top-up), EMIs, interest. Every entry it adds is tagged <em>auto</em>, added once only, and can be changed or deleted like any other.</p>
      {tds?.length ? <p className="notice" data-tds>Interest this year passes ₹50,000 on {tds.map(([id]) => view.byId.get(id)?.name).join(', ')}. Banks usually cut 10% TDS on it (the limit is ₹1,00,000 for senior citizens), unless you gave them Form 121 (it replaced Forms 15G and 15H from April 2026). Savings account interest is not counted here: banks do not usually cut TDS on it. Add the TDS the bank cut as spending, or tell your tax filer.</p> : null}
      {!f ? <p><button type="button" className="main" data-auto-add onClick={() => { setDel(null); setF(blank()); }}>Add a recurring entry</button></p> : (
        <section aria-labelledby="au-h" className="auto-form"><h2 id="au-h"><Repeat className="hi" aria-hidden="true" />{f.id ? `Change ${f.name || 'recurring entry'}` : 'Add a recurring entry'}</h2>
          {f.id ? <p className="help">Entries already added stay as they are. The changes count from the next date.</p> : null}
          <div className="field"><label htmlFor="au-pick">What is it?</label><select id="au-pick" name="aupick" value={f.pick} disabled={!!f.id} onChange={(e) => setF({ ...blank(), pick: Number(e.target.value) })}>{KINDS.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select></div>
          <p className="help">{k.help}</p>
          {inp('name', k.how === 'regular' ? 'Name (such as Rent)' : 'Name (optional)', 'text')}
          {k.kind === 'pf' ? <>{sel('account', 'EPF or NPS account', f.account, byType(k.types), (v) => set({ account: v }))}
            {(() => { const list = live.filter((a) => a.type === 'benefit'); const has = list.find((a) => /employer/i.test(a.name)); const value = f.other || (has ? has.id : 'new:Employer contribution');
              if (!f.other) queueMicrotask(() => setF((g) => (g && !g.other ? { ...g, other: value } : g)));
              return <div className="field"><label htmlFor="au-other">Counted as</label><select id="au-other" name="auother" value={value} onChange={(e) => set({ other: e.target.value })}>{has ? null : <option value="new:Employer contribution">Employer contribution (add it)</option>}{list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>; })()}
            {inp('amount', "Employer's share each month")}{inp('day', 'Day of the month (optional)', 'numeric')}</> : k.how === 'regular' ? <>
            <div className="field"><label htmlFor="au-flow">Type</label><select id="au-flow" name="auflow" value={f.flow} onChange={(e) => set({ flow: e.target.value as Form['flow'], other: '' })}><option value="out">Money going out (spending)</option><option value="in">Money coming in (income)</option><option value="move">Moving between my accounts</option></select></div>
            {sel('account', f.flow === 'in' ? 'Into' : 'From', f.account, money, (v) => set({ account: v }))}
            {sel('other', f.flow === 'in' ? 'Income category' : f.flow === 'move' ? 'To' : 'Spending category', f.other, otherList, (v) => set({ other: v }))}
            {inp('amount', 'Amount')}
            <div className="field"><label htmlFor="au-every">How often?</label><select id="au-every" name="auevery" value={f.every} onChange={(e) => set({ every: e.target.value as Form['every'] })}>{Object.entries(EVERY).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
            {f.every === 'week' ? null : inp('day', 'Day of the month (optional)', 'numeric')}
          </> : k.how === 'rise' || k.how === 'salary' ? sel('repeat', k.how === 'salary' ? 'Saved salary' : 'Saved bill', f.repeat, bills.map((b) => ({ id: b.id, name: b.data.name })), (v) => set({ repeat: v }))
            : sel('account', k.kind === 'savings' ? 'Account' : k.how === 'move' ? 'Investment or savings' : 'Account', f.account, byType(k.types.length ? k.types : ['bank']), (v) => set({ account: v }))}
          {k.how === 'interest' ? cat('other', 'Interest goes to (income category)', 'income', 'Interest') : null}
          {k.how === 'interest' || k.how === 'emi' || k.how === 'value' || k.how === 'rise' ? inp('rate', k.how === 'value' ? 'Loses % a year' : k.how === 'rise' ? 'Goes up % a year' : 'Interest rate (% a year)') : null}
          {k.kind === 'fd' ? <>{inp('amount', 'Amount put in')}{inp('months', 'Term in months', 'numeric')}
            <div className="field"><label htmlFor="au-payout">Interest</label><select id="au-payout" name="aupayout" value={f.payout} onChange={(e) => set({ payout: e.target.value as Auto['payout'] })}><option value="cumulative">Added to the FD (paid at maturity)</option><option value="quarter">Paid out every quarter</option><option value="month">Paid out every month</option></select></div>
            {sel('into', f.payout === 'cumulative' ? 'At maturity, the money goes to' : 'Interest is paid into', f.into, money, (v) => set({ into: v }), 'Keep it in the FD')}</> : null}
          {k.kind === 'rd' ? <>{inp('amount', 'Monthly instalment')}{inp('months', 'Term in months', 'numeric')}{sel('into', 'Instalment paid from', f.into, money, (v) => set({ into: v }), 'Do not add the instalments')}</> : null}
          {k.how === 'move' || k.how === 'emi' ? <>{inp('amount', k.how === 'emi' ? 'EMI amount' : 'Monthly amount')}{sel('other', 'Paid from', f.other, k.how === 'emi' ? money.filter((a) => groupOf(a.type) === 'own') : money, (v) => set({ other: v }))}{inp('day', 'Day of the month', 'numeric')}{inp('months', 'For how many months (0 = no end)', 'numeric')}</> : null}
          {k.how === 'emi' ? cat('into', 'Interest is spending on', 'expense', 'Loan interest') : null}
          {k.how === 'value' ? cat('other', 'The lost value is spending on', 'expense', 'Depreciation') : null}
          {k.how === 'card' ? <>{inp('day', 'Statement day of the month', 'numeric')}{inp('due', 'Due day of the month', 'numeric')}</> : null}
          {k.how === 'salary' ? inp('day', 'Payday (day of the month)', 'numeric') : null}
          {inp('start', k.kind === 'fd' || k.kind === 'rd' ? 'Opened on' : k.how === 'regular' ? 'First date' : 'Starts on', 'text', 'date')}
          {k.how === 'regular' ? inp('end', 'Last date (optional)', 'text', 'date') : null}
          {k.how === 'move' || k.how === 'regular' ? <fieldset className="topup" data-topup><legend>{k.how === 'move' ? 'Top-up SIP' : 'Goes up by itself'}</legend>
            <div className="field"><label htmlFor="au-topHow">Increase</label><select id="au-topHow" name="autophow" value={f.topHow} onChange={(e) => set({ topHow: e.target.value as Form['topHow'] })}><option value="">No increase</option><option value="percent">By a percentage</option><option value="amount">By a fixed amount</option></select></div>
            {f.topHow ? <>{inp('top', f.topHow === 'percent' ? 'Increase by (%)' : 'Increase by (amount)')}
              <div className="field"><label htmlFor="au-topEvery">Every</label><select id="au-topEvery" name="autopevery" value={f.topEvery} onChange={(e) => set({ topEvery: e.target.value })}><option value="12">Year</option><option value="6">6 months</option><option value="3">3 months</option></select></div>
              {inp('topCap', 'Highest amount (optional)')}
              {f.topEvery === '12' ? <div className="field"><label htmlFor="au-topMonth">When</label><select id="au-topMonth" name="autopmonth" value={f.topMonth} onChange={(e) => set({ topMonth: e.target.value })}><option value="">A year after the start, and so on</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>Every {m}</option>)}</select></div> : null}</> : null}
            {topPreview ? <p className="help" data-top-preview>{topPreview}</p> : null}
          </fieldset> : null}
          {k.how === 'move' ? <fieldset className="topup" data-goal-form><legend>Goal check (optional)</legend>
            {inp('goal', 'Goal amount')}{inp('ret', 'Expected return (% a year)')}
            <p className="help">Shows when this account may reach the goal with this SIP and its top-up. Returns are not certain; this is only a guide.</p></fieldset> : null}
          {preview ? <p className="help" data-auto-preview>At maturity: <strong>{showMoney(preview, currency)}</strong> (worked out the way banks do, compounded every quarter; your bank's figure can differ slightly).</p> : null}
          <div className="row"><button type="button" className="main" onClick={save}>Save</button><button type="button" onClick={() => setF(null)}>Cancel</button></div>
        </section>
      )}
      <SubsFound view={view} onTrack={(id, every) => { setDel(null); fromEntry(id, every); }} />
      <section aria-labelledby="au-l1"><h2 id="au-l1"><Repeat className="hi" aria-hidden="true" />Added by themselves</h2>
        {adds.length ? <ul className="auto-list">{adds.map(row)}</ul> : <EmptyPicture name="jar" title="Nothing yet."><p className="soft">Add rent, salary, a SIP or an EMI, and NSBudget adds them on their dates.</p></EmptyPicture>}</section>
      {reminds.length ? <section aria-labelledby="au-l2"><h2 id="au-l2"><BellRing className="hi" aria-hidden="true" />Reminders only</h2><p className="help">These add no entries; they remind you on Home.</p><ul className="auto-list">{reminds.map(row)}</ul></section> : null}
      <p className="help">Bills you mark or add yourself each time (nothing added by itself) are in <a href="#/bills">Bills</a>{bills.length ? ` (${bills.length})` : ''}.</p>
      <Busy text={job.busy} /><Problem text={job.problem} />
    </>
  );
}

/* the amount m months after the start, for the top-up preview */
function nextAmt(a: Auto, m: number): number {
  const y = 2000 + Math.floor(m / 12), mo = (m % 12) + 1;
  return amountOn(a, `${y}-${String(mo).padStart(2, '0')}-01`);
}

/* Once after an update: a short note of what is new. A new budget only remembers the version. */
export function useVersionNote(): void {
  useEffect(() => {
    void (async () => {
      const seen = await getDevice<string>('seen-version');
      if (seen === VERSION) return;
      await setDevice('seen-version', VERSION);
      if (seen) say(`Updated to ${VERSION}: ${NEWS} See What's new in Settings.`);
    })().catch(() => undefined);
  }, []);
}

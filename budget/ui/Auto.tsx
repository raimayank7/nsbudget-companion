/* Automatic: things NSBudget works out and adds by itself (owner 6 Dec 2026). The page lists them and sets them up; the runner adds what
   is due each time NSBudget opens or comes back, as one change with Undo; Home shows the reminders. */
import { useEffect, useState } from 'react';
import { amountOn, nextOf, toAdd, remindersOf, type Auto, type AutoHow } from '../core/auto';
import { apply, db, getDevice, newId, setDevice, type Command } from '../core/db';
import type { ExtraOf } from '../core/extras';
import { groupOf, type Account, type Entry } from '../core/model';
import { readMoney, showDate, showMoney, today } from '../core/money';
import type { Overview } from '../core/read';
import { fdMaturity, rdMaturity } from '../core/interest';
import { Busy, count, Problem, refresh, saved, say, useData, useJob } from './kit';

const autosOf = (view: Overview): ExtraOf<'auto'>[] => view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto');
async function entriesFor(autos: ExtraOf<'auto'>[]): Promise<Entry[]> {
  const ids = [...new Set(autos.flatMap((x) => [x.data.account, x.data.into ?? ''].filter(Boolean)))];
  return ids.length ? db.entries.where('accounts').anyOf(ids).distinct().toArray() : [];
}

/* Adds what is due, once when NSBudget opens and when it comes back. */
export function useAutoRunner(view: Overview): void {
  useEffect(() => {
    let busy = false;
    const run = async (): Promise<void> => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const autos = autosOf(view).filter((x) => x.data.on);
        if (!autos.length) return;
        const due = toAdd(autos, await entriesFor(autos));
        const commands: Command[] = due.map((d) => ({ do: 'entry.add', id: newId(), fields: d.due.fields! }));
        /* a bill that goes up every year: once per new year since it started */
        const rises = (await getDevice<Record<string, number>>('auto-rises')) ?? {};
        for (const x of autos.filter((y) => y.data.how === 'rise' && y.data.repeat)) {
          const years = Math.floor((Date.parse(today()) - Date.parse(x.data.start)) / (365.25 * 864e5));
          const done = rises[x.id] ?? 0;
          const bill = view.extras.find((y): y is ExtraOf<'repeat'> => y.kind === 'repeat' && y.id === x.data.repeat && y.state === 'live');
          if (!bill || years <= done) continue;
          const k = (1 + (x.data.rate ?? 0) / 10000) ** (years - done);
          const lines = bill.data.entry.lines.map((l) => ({ ...l, amount: Math.round(l.amount * k), value: Math.round(l.value * k) }));
          const fix = lines.reduce((n, l) => n + l.value, 0);
          if (fix) { lines[0]!.value -= fix; lines[0]!.amount -= fix; }
          commands.push({ do: 'extra.edit', id: bill.id, rev: bill.rev, fields: { kind: 'repeat', data: { ...bill.data, entry: { ...bill.data.entry, lines } } } });
          rises[x.id] = years;
        }
        if (!commands.length) return;
        const batch = newId();
        saved(await apply(batch, commands));
        await setDevice('auto-rises', rises);
        say(`${count(commands.length, 'change')} added by NSBudget (recurring entries). Check them in Entries.`, batch);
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
    <section aria-labelledby="h-auto"><div className="head"><h2 id="h-auto">Reminders</h2><a href="#/recurring">Recurring entries</a></div>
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
  { how: 'interest', kind: 'ppf', name: 'PPF interest', help: 'Added on 31 March, on the lowest balance between the 5th and the end of each month.', types: ['savings', 'investment'] },
  { how: 'emi', name: 'Loan EMI', help: 'Each EMI is split into interest (spending) and the part off the loan.', types: ['loan', 'borrowed'] },
  { how: 'value', name: 'Loses value every year', help: 'A car, phone or computer is worth less each year, so what you own stays realistic.', types: ['thing'] },
  { how: 'card', name: 'Credit card bill', help: 'A reminder before the due date, with the bill amount.', types: ['card'] },
  { how: 'rise', name: 'Bill goes up every year', help: 'Rent or another saved bill rises by a percentage every year.', types: [] },
  { how: 'salary', name: 'Salary day', help: 'A reminder on payday to add your saved salary.', types: [] },
];
const REMIND: AutoHow[] = ['card', 'rise', 'salary'];
const PLANS: AutoHow[] = ['trip', 'challenge', 'tax'];
const kindOf = (a: Auto): number => Math.max(0, KINDS.findIndex((y) => y.how === a.how && (y.kind ?? '') === (a.kind ?? '')));
const EVERY: Record<NonNullable<Auto['every']>, string> = { week: 'Every week', month: 'Every month', quarter: 'Every 3 months', half: 'Every 6 months', year: 'Every year' };

const pct = (n?: number): string => (n ? String(n / 100) : '');
type Form = { pick: number; name: string; account: string; other: string; into: string; rate: string; amount: string; months: string; day: string; due: string; start: string; end: string;
  payout: Auto['payout']; repeat: string; flow: NonNullable<Auto['flow']>; every: NonNullable<Auto['every']>; topHow: '' | 'percent' | 'amount'; top: string; topEvery: string; topCap: string; id: string; rev: string };
const blank = (): Form => ({ pick: 0, name: '', account: '', other: '', into: '', rate: '', amount: '', months: '12', day: '', due: '', start: today(), end: '', payout: 'cumulative', repeat: '',
  flow: 'out', every: 'month', topHow: '', top: '', topEvery: '12', topCap: '', id: '', rev: '' });
const plainMoney = (n?: number): string => (n ? String(n / 100) : '');

/* The form filled from a saved item, to change it. */
function formOf(x: ExtraOf<'auto'>): Form {
  const a = x.data;
  return { ...blank(), pick: kindOf(a), name: a.name, account: a.account, other: a.other ?? '', into: a.into ?? '', rate: pct(a.rate), amount: plainMoney(a.amount), months: String(a.months ?? 12),
    day: a.day ? String(a.day) : '', due: a.due ? String(a.due) : '', start: a.start, end: a.end ?? '', payout: a.payout ?? 'cumulative', repeat: a.repeat ?? '', flow: a.flow ?? 'out', every: a.every ?? 'month',
    topHow: a.topup ? a.topupHow ?? 'percent' : '', top: a.topup ? (a.topupHow === 'amount' ? plainMoney(a.topup) : pct(a.topup)) : '', topEvery: String(a.topupEvery ?? 12), topCap: plainMoney(a.topupCap), id: x.id, rev: x.rev };
}

export function AutoPage({ view }: { view: Overview }) {
  const [f, setF] = useState<Form | null>(null);
  const [del, setDel] = useState<{ x: ExtraOf<'auto'>; n: number } | null>(null);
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
    const rate = f.rate ? Math.round(parseFloat(f.rate) * 100) : 0;
    const amount = f.amount ? readMoney(f.amount, currency) ?? 0 : 0;
    const data: Auto = { name: f.name.trim() || k.name, how: k.how, account: f.account, on: true, start: f.start };
    if (f.id) data.on = autos.find((x) => x.id === f.id)?.data.on ?? true;
    if (k.kind) data.kind = k.kind;
    if (f.other) data.other = f.other;
    if (f.into) data.into = f.into;
    if (rate) data.rate = rate;
    if (amount) data.amount = amount;
    if (['fd', 'rd'].includes(k.kind ?? '') || k.how === 'move' || k.how === 'emi') data.months = Math.max(0, parseInt(f.months || '0', 10) || 0);
    if (f.day) data.day = Math.min(31, Math.max(1, parseInt(f.day, 10)));
    if (f.due) data.due = Math.min(31, Math.max(1, parseInt(f.due, 10)));
    if (k.kind === 'fd') data.payout = f.payout;
    if (f.repeat) data.repeat = f.repeat;
    if (k.how === 'regular') {
      data.flow = f.flow;
      data.every = f.every;
      if (f.every === 'week') delete data.day;
      if (f.end) { if (f.end < f.start) throw new Error('The last date is before the first date.'); data.end = f.end; }
      if (!amount) throw new Error('Type the amount.');
      if (!data.other) throw new Error(f.flow === 'move' ? 'Choose where the money goes.' : f.flow === 'in' ? 'Choose the income category.' : 'Choose the spending category.');
      if (f.flow === 'move' && data.other === data.account) throw new Error('Choose two different accounts.');
    }
    if ((k.how === 'move' || k.how === 'regular') && f.topHow && f.top) {
      const n = f.topHow === 'amount' ? readMoney(f.top, currency) ?? 0 : Math.round(parseFloat(f.top) * 100);
      if (!(n > 0)) throw new Error('Type the top-up as a number.');
      if (f.topHow === 'percent' && n > 10000) throw new Error('The top-up can be at most 100%.');
      data.topup = n;
      data.topupHow = f.topHow;
      data.topupEvery = Math.min(60, Math.max(1, parseInt(f.topEvery || '12', 10) || 12));
      const cap = f.topCap ? readMoney(f.topCap, currency) ?? 0 : 0;
      if (cap) { if (cap < amount) throw new Error('The highest amount is below the amount you start with.'); data.topupCap = cap; }
    }
    if ((k.how === 'rise' || k.how === 'salary') && !f.repeat) throw new Error('Choose the saved bill or salary.');
    if (k.how === 'rise' || k.how === 'salary') data.account = bills.find((b) => b.id === f.repeat)?.data.entry.lines[0]?.account ?? '';
    if (!data.account) throw new Error('Choose the account.');
    if (k.how === 'interest' && !rate) throw new Error('Type the interest rate.');
    if (k.how === 'interest' && !data.other) throw new Error('Choose the income category for the interest (for example Interest).');
    const made: Command[] = [];
    for (const key of ['other', 'into'] as const) {
      const v = data[key];
      if (!v?.startsWith('new:')) continue;
      const id = newId();
      made.push({ do: 'account.add', id, fields: { name: v.slice(4), type: key === 'other' && k.how === 'interest' ? 'income' : 'expense', currency, from: '', locked: false, hidden: false, note: '' } });
      data[key] = id;
    }
    saved(await apply(newId(), [...made, f.id ? { do: 'extra.edit', id: f.id, rev: f.rev, fields: { kind: 'auto', data } } : { do: 'extra.add', id: newId(), fields: { kind: 'auto', data } }]));
    say(f.id ? 'Changes saved. Entries already added stay as they are; the changes count from the next date.' : 'Saved. NSBudget adds what is due now and from now on.');
    setF(null);
    refresh();
  });
  const stop = (x: ExtraOf<'auto'>, on: boolean): void => void job.run('', async () => {
    saved(await apply(newId(), [{ do: 'extra.edit', id: x.id, rev: x.rev, fields: { kind: 'auto', data: { ...x.data, on } } }]));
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
    const list = await db.entries.where('state').equals('live').filter((e) => e.date >= fyStart && e.tags.includes('auto') && /FD interest|RD interest|Savings interest/.test(e.note)).toArray();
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
        {a.on && nx ? <small data-next>Next: {showDate(nx.date)} · {showMoney(nx.amount, currency)}</small> : null}</span>
        <span className="row tight">
          <button type="button" data-edit onClick={() => { setDel(null); setF(formOf(x)); }}>Edit<span className="sr"> {a.name}</span></button>
          <button type="button" onClick={() => stop(x, !a.on)}>{a.on ? 'Stop' : 'Start again'}<span className="sr"> {a.name}</span></button>
          <button type="button" className="plain-button" data-delete onClick={() => askDelete(x)}>Delete<span className="sr"> {a.name}</span></button></span>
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
      {tds?.length ? <p className="notice" data-tds>Interest this year passes ₹50,000 on {tds.map(([id]) => view.byId.get(id)?.name).join(', ')}. Banks usually cut 10% TDS on it (the limit is ₹1,00,000 for senior citizens), unless you gave them Form 15G or 15H. Add the TDS the bank cut as spending, or tell your tax filer.</p> : null}
      {!f ? <p><button type="button" className="main" data-auto-add onClick={() => { setDel(null); setF(blank()); }}>Add a recurring entry</button></p> : (
        <section aria-labelledby="au-h" className="auto-form"><h2 id="au-h">{f.id ? `Change ${f.name || 'recurring entry'}` : 'Add a recurring entry'}</h2>
          {f.id ? <p className="help">Entries already added stay as they are. The changes count from the next date.</p> : null}
          <div className="field"><label htmlFor="au-pick">What is it?</label><select id="au-pick" name="aupick" value={f.pick} disabled={!!f.id} onChange={(e) => setF({ ...blank(), pick: Number(e.target.value) })}>{KINDS.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select></div>
          <p className="help">{k.help}</p>
          {inp('name', k.how === 'regular' ? 'Name (such as Rent)' : 'Name (optional)', 'text')}
          {k.how === 'regular' ? <>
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
          {k.how === 'move' || k.how === 'emi' ? <>{inp('amount', k.how === 'emi' ? 'EMI amount' : 'Monthly amount')}{sel('other', 'Paid from', f.other, money, (v) => set({ other: v }))}{inp('day', 'Day of the month', 'numeric')}{inp('months', 'For how many months (0 = no end)', 'numeric')}</> : null}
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
              {inp('topCap', 'Highest amount (optional)')}</> : null}
            {topPreview ? <p className="help" data-top-preview>{topPreview}</p> : null}
          </fieldset> : null}
          {preview ? <p className="help" data-auto-preview>At maturity: <strong>{showMoney(preview, currency)}</strong> (worked out the way banks do, compounded every quarter; your bank's figure can differ slightly).</p> : null}
          <div className="row"><button type="button" className="main" onClick={save}>Save</button><button type="button" onClick={() => setF(null)}>Cancel</button></div>
        </section>
      )}
      <section aria-labelledby="au-l1"><h2 id="au-l1">Added by themselves</h2>
        {adds.length ? <ul className="auto-list">{adds.map(row)}</ul> : <p className="soft">Nothing yet. Add rent, salary, a SIP or an EMI.</p>}</section>
      {reminds.length ? <section aria-labelledby="au-l2"><h2 id="au-l2">Reminders only</h2><p className="help">These add no entries; they remind you on Home.</p><ul className="auto-list">{reminds.map(row)}</ul></section> : null}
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

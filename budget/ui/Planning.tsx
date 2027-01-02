/* Planning (owner 6 Dec 2026): trips and events with their own small budget, savings challenges, tax saving (80C, 80D), and on Home the
   cards for them and the month-end forecast. Nothing here adds entries; it reads them. */
import { CalendarCheck, Plane, Receipt, Trophy } from 'lucide-react';
import { PlainError } from '../core/model';
import { useState } from 'react';
import { dueOf } from '../core/auto';
import { apply, db, newId } from '../core/db';
import { addMonths, type ExtraOf } from '../core/extras';
import type { Account, Entry } from '../core/model';
import { readMoney, showDate, showMoney, today } from '../core/money';
import { challengeOf, fyOf, taxSaved, tripSpent, tripTag } from '../core/plans';
import { listBills, type Overview } from '../core/read';
import { Busy, Problem, refresh, saved, say, useData, useJob } from './kit';
import { KeepParts } from './Keep';
import { useCheer } from './Friendly';

const items = (view: Overview, how: string): ExtraOf<'auto'>[] => view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live' && x.data.how === how);
const READY: Account['type'][] = ['cash', 'bank', 'wallet', 'savings'];
const monthEnd = (d: string): string => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).toISOString().slice(0, 10);

/* Home: active trips, savings challenges and what ready money should be at the month end. */
export function PlanCards({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const now = today();
  const trips = items(view, 'trip').filter((x) => x.data.start <= now && (!x.data.end || x.data.end >= now));
  const challenges = items(view, 'challenge');
  const autos = view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live' && x.data.on);
  const d = useData(async () => {
    /* only what is needed: the accounts of automatic items and challenges (whole history, for balances), and the dates of the trips */
    const ids = [...new Set([...autos, ...challenges].flatMap((x) => [x.data.account, x.data.into ?? ''].filter(Boolean)))];
    const byAcc = ids.length ? await db.entries.where('accounts').anyOf(ids).distinct().toArray() : [];
    /* from a year before the first trip, so bookings paid early count, as on the Planning page */
    const from = addMonths(trips.reduce((m, x) => (x.data.start < m ? x.data.start : m), now), -12);
    const byDate = trips.length ? await db.entries.where('[state+date]').between(['live', from], ['live', '9999-12-31'], true, true).toArray() : [];
    const seen = new Set<string>();
    const entries: Entry[] = [...byAcc, ...byDate].filter((e) => !seen.has(e.id) && !!seen.add(e.id));
    const end = monthEnd(now);
    /* forecast: bills still to pay or come in this month, and automatic items due before the month ends */
    /* from the 1st, so a bill of this month that is late still counts */
    const bills = (await listBills(now.slice(0, 8) + '01', end)).filter((b) => b.status === 'open' || b.status === 'part');
    let change = 0;
    const isReady = (id: string): boolean => { const a = view.byId.get(id); return !!a && READY.includes(a.type) && !a.locked && !a.apart; };
    for (const b of bills) {
      const total = b.repeat.data.entry.lines.reduce((n, l) => n + (l.value > 0 ? l.value : 0), 0) || 1;
      change += b.repeat.data.entry.lines.filter((l) => isReady(l.account)).reduce((n, l) => n + l.value, 0) * ((b.amount - b.paid) / total);
    }
    for (const x of autos) for (const due of dueOf(x, entries, end)) if (due.date > now && due.fields) change += due.fields.lines.filter((l) => isReady(l.account)).reduce((n, l) => n + l.value, 0);
    return { entries, change: Math.round(change), end, bills: bills.length };
  }, [view.extras, now]);
  if (!d) return null;
  const isExpense = (id: string): boolean => view.byId.get(id)?.type === 'expense';
  return (
    <>
      {d.change || d.bills ? (
        <section aria-labelledby="h-fc" data-forecast><div className="head"><h2 id="h-fc"><CalendarCheck className="hi" aria-hidden="true" />By the end of the month</h2></div>
          <p className="fc"><span>Ready money now <strong>{showMoney(view.ready, currency)}</strong></span><span>Expected on {showDate(d.end)} <strong className={view.ready + d.change < 0 ? 'bad' : ''}>{showMoney(view.ready + d.change, currency)}</strong></span></p>
          <p className="help">From the bills still due this month and your automatic items (SIPs, EMIs, interest).</p></section>
      ) : null}
      {trips.length ? (
        <section aria-labelledby="h-trip"><div className="head"><h2 id="h-trip"><Plane className="hi" aria-hidden="true" />Trips and events</h2><a href="#/planning">See all</a></div>
          <ul className="bars">{trips.map((x) => { const spent = tripSpent(x, d.entries, isExpense), budget = x.data.amount ?? 0; return (
            <li key={x.id} data-trip={x.data.name}><a href="#/planning"><span>{x.data.name}</span><span className={budget && spent > budget ? 'over' : ''}>{showMoney(spent, currency)}{budget ? ` of ${showMoney(budget, currency)}` : ''}</span></a>
              {budget ? <progress className={spent > budget ? 'bad' : ''} max={1} value={Math.min(1, spent / budget)} aria-hidden="true" /> : null}</li>); })}</ul></section>
      ) : null}
      {challenges.length ? (
        <section aria-labelledby="h-ch"><div className="head"><h2 id="h-ch"><Trophy className="hi" aria-hidden="true" />Savings challenge</h2><a href="#/planning">See all</a></div>
          <Cheering keys={challenges.filter((x) => { const c = challengeOf(x, d.entries, now); return c.goal > 0 && c.saved >= c.goal; }).map((x) => 'challenge:' + x.id)} />
          <ul className="bars">{challenges.map((x) => { const c = challengeOf(x, d.entries, now); return (
            <li key={x.id} data-challenge={x.data.name}><a href="#/planning"><span>{x.data.name} · week {c.week} of {c.weeks}</span><span className={c.saved < c.should ? 'near' : ''}>{showMoney(Math.max(0, c.saved), currency)} of {showMoney(c.should, currency)}</span></a>
              <progress max={1} value={c.goal ? Math.max(0, Math.min(1, c.saved / c.goal)) : 0} aria-hidden="true" /></li>); })}</ul></section>
      ) : null}
    </>
  );
}

export function PlanningPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const job = useJob();
  const [form, setForm] = useState<'' | 'trip' | 'challenge' | 'tax'>('');
  const [v, setV] = useState({ name: '', amount: '', start: today(), end: '', account: '', weeks: '52', section: '80c' as '80c' | '80d' });
  const live = view.accounts.filter((a) => a.state === 'live');
  const saving = live.filter((a) => ['savings', 'investment', 'bank'].includes(a.type));
  const fy = fyOf(today());
  const d = useData(async () => {
    const early = items(view, 'trip').map((x) => addMonths(x.data.start, -12)).concat(items(view, 'challenge').map((x) => x.data.start));
    const from = early.reduce((m, x) => (x < m ? x : m), fy.from);
    return { entries: await db.entries.where('[state+date]').between(['live', from], ['live', '9999-12-31'], true, true).toArray() };
  }, [view.extras]);
  const add = (how: 'trip' | 'challenge' | 'tax'): void => void job.run('Saving…', async () => {
    const read = how !== 'tax' && v.amount.trim() ? readMoney(v.amount, currency, true) : 0;
    if (read === null) throw new PlainError('Type the amount as a number, or leave it empty.');
    const amount = read;
    if (how !== 'tax' && !v.name.trim()) throw new PlainError('Type a name.');
    if (how !== 'trip' && !v.account) throw new PlainError(how === 'tax' ? 'Choose the savings, investment or category.' : 'Choose the account you save into.');
    if (how === 'challenge' && !amount) throw new PlainError('Type the amount to add each week.');
    if (how === 'trip' && v.end && v.end < v.start) throw new PlainError('The last day cannot be before the first.');
    if (how === 'trip' && items(view, 'trip').some((x) => tripTag(x.data.name) === tripTag(v.name))) throw new PlainError('A trip with this name is already here. Add the year to the name.');
    if (how === 'tax' && items(view, 'tax').some((x) => x.data.account === v.account)) throw new PlainError('This is already in the list.');
    const data = { name: (how === 'tax' ? view.byId.get(v.account)?.name ?? 'Tax saving' : v.name.trim()).slice(0, 80), how, account: how === 'trip' ? '' : v.account, on: true, start: how === 'tax' ? fy.from : v.start,
      ...(amount ? { amount } : {}), ...(how === 'trip' && v.end ? { end: v.end } : {}), ...(how === 'challenge' ? { months: Math.max(1, Math.min(600, parseInt(v.weeks, 10) || 52)) } : {}), ...(how === 'tax' ? { section: v.section } : {}) };
    saved(await apply(newId(), [{ do: 'extra.add', id: newId(), fields: { kind: 'auto', data } }]));
    say(how === 'trip' ? `Saved. Tag entries with "${tripTag(v.name)}" (a tick on new entries during the trip) to count them.` : 'Saved.');
    setForm('');
    setV({ ...v, name: '', amount: '', account: '' });
    refresh();
  });
  const remove = (x: ExtraOf<'auto'>): void => void job.run('', async () => { saved(await apply(newId(), [{ do: 'extra.trash', id: x.id, rev: x.rev }])); refresh(); });
  const isExpense = (id: string): boolean => view.byId.get(id)?.type === 'expense';
  const tax = d ? taxSaved(items(view, 'tax'), d.entries, fy) : null;
  const inp = (k: keyof typeof v, label: string, type = 'text', mode?: 'decimal' | 'numeric') => <div className="field"><label htmlFor={'pl-' + k}>{label}</label><input id={'pl-' + k} name={'pl' + k} type={type} inputMode={mode} value={v[k] as string} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>;
  const pick = (label: string, list: Account[]) => <div className="field"><label htmlFor="pl-account">{label}</label><select id="pl-account" name="placcount" value={v.account} onChange={(e) => setV({ ...v, account: e.target.value })}><option value="">Choose…</option>{list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>;
  /* the three forms share their boxes, so each starts empty */
  const open = (how: '' | 'trip' | 'challenge' | 'tax'): void => { setV((x) => ({ ...x, name: '', amount: '', account: '' })); setForm(how); };
  const buttons = (how: 'trip' | 'challenge' | 'tax') => <div className="row"><button type="button" className="main" onClick={() => add(how)}>Save</button><button type="button" onClick={() => open('')}>Cancel</button></div>;
  return (
    <>
      <h1 tabIndex={-1}>Planning</h1>
      <section aria-labelledby="pl-t"><h2 id="pl-t"><Plane className="hi" aria-hidden="true" />Trips and events</h2>
        <p className="help">A small budget of its own for a holiday, a wedding or a festival. Spending tagged with its name counts towards it.</p>
        <ul className="auto-list">{items(view, 'trip').map((x) => { const s = d ? tripSpent(x, d.entries, isExpense) : 0; return <li key={x.id} data-trip-row><span><strong>{x.data.name}</strong><small>{showDate(x.data.start)}{x.data.end ? ' to ' + showDate(x.data.end) : ''} · spent {showMoney(s, currency)}{x.data.amount ? ` of ${showMoney(x.data.amount, currency)}` : ''} · tag: {tripTag(x.data.name)}</small></span><button type="button" className="plain-button" onClick={() => remove(x)}>Remove</button></li>; })}</ul>
        {form === 'trip' ? <div className="auto-form">{inp('name', 'Name, for example Goa trip')}{inp('amount', 'Budget (optional)', 'text', 'decimal')}{inp('start', 'From', 'date')}{inp('end', 'To', 'date')}{buttons('trip')}</div>
          : <button type="button" data-add-trip onClick={() => open('trip')}>Add a trip or event</button>}
      </section>
      <section aria-labelledby="pl-c"><h2 id="pl-c"><Trophy className="hi" aria-hidden="true" />Savings challenges</h2>
        <p className="help">Save a little more each week. With ₹100, week 1 is ₹100, week 2 ₹200, and so on; 52 weeks add up to ₹1,37,800.</p>
        <ul className="auto-list">{items(view, 'challenge').map((x) => { const c = d ? challengeOf(x, d.entries, today()) : null; return <li key={x.id}><span><strong>{x.data.name}</strong><small>{showMoney(x.data.amount ?? 0, currency)} more each week · {view.byId.get(x.data.account)?.name}{c ? ` · week ${c.week}: should be ${showMoney(c.should, currency)}, saved ${showMoney(Math.max(0, c.saved), currency)}` : ''}</small></span><button type="button" className="plain-button" onClick={() => remove(x)}>Remove</button></li>; })}</ul>
        {form === 'challenge' ? <div className="auto-form">{inp('name', 'Name, for example 52-week challenge')}{inp('amount', 'More each week', 'text', 'decimal')}{inp('weeks', 'Weeks', 'text', 'numeric')}{pick('Saved into', saving)}{inp('start', 'Starts on', 'date')}{buttons('challenge')}</div>
          : <button type="button" data-add-challenge onClick={() => open('challenge')}>Start a savings challenge</button>}
      </section>
      <section aria-labelledby="pl-x"><h2 id="pl-x"><Receipt className="hi" aria-hidden="true" />Tax saving this year ({fy.name})</h2>
        <p className="help">Only for the old tax regime: the new tax regime does not allow these deductions. Choose the savings and categories that count; NSBudget adds up what went into them since 1 April. Section numbers are those of the Income-tax Act, 2025, which applies from 1 April 2026. Check the details with your tax filer.</p>
        {tax ? <div className="sum-big" data-tax><p><small>Section 123, earlier 80C (PPF, ELSS, LIC, EPF, tuition fees, home loan principal)</small><strong>{showMoney(tax.c80, currency)}</strong><small>{tax.c80 >= 15_000_000 ? 'The ₹1,50,000 limit is reached' : `₹${((15_000_000 - tax.c80) / 100).toLocaleString('en-IN')} more can count (limit ₹1,50,000)`}</small></p>
          <p><small>Section 126, earlier 80D (health insurance)</small><strong>{showMoney(tax.d80, currency)}</strong><small>Limit ₹25,000 for yourself and family (₹50,000 if a senior citizen), more for parents</small></p></div> : null}
        <ul className="auto-list">{items(view, 'tax').map((x) => <li key={x.id}><span><strong>{view.byId.get(x.data.account)?.name}</strong><small>{x.data.section === '80c' ? 'Section 123 (80C)' : 'Section 126 (80D)'} · {showMoney(tax?.by.get(x.data.account) ?? 0, currency)} this year</small></span><button type="button" className="plain-button" onClick={() => remove(x)}>Remove</button></li>)}</ul>
        {form === 'tax' ? <div className="auto-form">{pick('Savings, investment or category', live.filter((a) => ['savings', 'investment', 'expense'].includes(a.type)))}
          <div className="field"><label htmlFor="pl-section">Counts for</label><select id="pl-section" name="plsection" value={v.section} onChange={(e) => setV({ ...v, section: e.target.value as '80c' | '80d' })}><option value="80c">Section 123, earlier 80C</option><option value="80d">Section 126, earlier 80D (health insurance)</option></select></div>{buttons('tax')}</div>
          : <div className="row"><button type="button" data-add-tax onClick={() => open('tax')}>Choose what counts</button><a className="button" href="#/taxyear" data-taxyear-link>Tax year summary</a></div>}
      </section>
      <KeepParts view={view} />
      <Busy text={job.busy} /><Problem text={job.problem} />
    </>
  );
}

function Cheering({ keys }: { keys: string[] }) {
  useCheer(keys);
  return null;
}

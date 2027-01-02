/* Bills, repeating income, and saved entries. Nothing is ever added by itself. */
import { EmptyPicture } from './Friendly';
import { PartnerTip } from './Offers';
import { CalendarClock, CalendarDays, CalendarPlus, ChevronDown, CircleAlert, Download, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apply, newId, type Command } from '../core/db';
import { addDays, datesOf, sizeOf, type BillDate, type ExtraOf, type Repeat } from '../core/extras';
import { RuleError } from '../core/model';
import { showDate, showMoney, today } from '../core/money';
import { listBills, type Overview } from '../core/read';
import { choices, describe, emptyForm, isMoney } from './entry';
import { calendarFile } from './files';
import { AnyFields, buildAny, CommonFields, toAny, withPart, type Any } from './EntryForm';
import { Amount, Ask, back, Busy, count, Field, giveFile, Info, Loading, Problem, saved, say, Text, useData, useDraft, useJob, When } from './kit';

export const STATUS: Record<BillDate['status'], string> = { open: 'Not marked yet', part: 'Part added', paid: 'Paid', settled: 'Already added', skipped: 'Skipped' };

export function everyText(r: Pick<Repeat, 'every' | 'step'>): string {
  if (r.every === 'none') return 'When you need it';
  return r.step === 1 ? `Every ${r.every}` : `Every ${r.step} ${r.every}s`;
}

const isIn = (b: ExtraOf<'repeat'>, view: Overview): boolean => describe(b.data.entry, view.byId).tone === 'in';

/* A small calendar page, such as 5 DEC. The full date is there for screen readers. */
export function DateTile({ date }: { date: string }) {
  const d = new Date(date + 'T12:00:00');
  return <span className="date-tile"><span className="sr">{showDate(date)}</span><b aria-hidden="true">{d.getDate()}</b><i aria-hidden="true">{d.toLocaleDateString('en-IN', { month: 'short' }).slice(0, 3)}</i></span>;
}

/* How far away a date is, in plain words. */
export function whenText(date: string, now: string): string {
  const days = Math.round((Date.parse(date) - Date.parse(now)) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return days > 1 && days <= 14 ? `In ${days} days` : showDate(date);
}

/* The mark for one bill date. A date whose entries went to Trash shows as open but still has its old mark, which is changed. */
function markBill(b: BillDate, what: 'settled' | 'skipped' | 'paid'): Command {
  const fields = { kind: 'due' as const, data: { repeat: b.repeat.id, date: b.date, what } };
  return b.mark ? { do: 'extra.edit', id: b.mark.id, rev: b.mark.rev, fields } : { do: 'extra.add', id: newId(), fields };
}

/* One bill date, with everything that can be done with it. */
export function BillRow({ b, view, level = 3, open = true }: { b: BillDate; view: Overview; level?: 3 | 4; open?: boolean }) {
  const { currency } = view.settings;
  const job = useJob();
  const now = today();
  const late = b.date < now && (b.status === 'open' || b.status === 'part');
  const H = `h${level}` as const;
  const mark = (what: 'settled' | 'skipped' | 'paid', text: string): void => void job.run('', async () => {
    saved(await apply(newId(), [markBill(b, what)]));
    say(text);
  });
  const closed = b.status === 'paid' || b.status === 'settled' || b.status === 'skipped';
  const into = isIn(b.repeat, view);
  const what = `${b.repeat.data.name}, ${showDate(b.date)}`;
  return (
    <li className={'bill' + (late ? ' late' : '')} data-due={b.date} data-status={b.status}>
      <details open={open}>
        <summary><DateTile date={b.date} />
          <span className="text"><H>{b.repeat.data.name}</H>
            <small>{closed || b.status === 'part' ? `${into && b.status === 'paid' ? 'Received' : STATUS[b.status]} · ` : ''}{late ? 'Date has passed' : whenText(b.date, now)}</small></span>
          <Amount n={b.status === 'paid' ? b.paid : b.amount} currency={currency} tone={into ? 'in' : ''} /><ChevronDown size={18} aria-hidden="true" className="go" /></summary>
        <div className="bill-more">
          {b.paid && b.status === 'part' ? <p>{showMoney(b.paid, currency)} of {showMoney(b.amount, currency)} added</p> : null}
          {closed ? (b.mark ? <button type="button" disabled={!!job.busy} onClick={() => void job.run('', async () => {
            saved(await apply(newId(), [{ do: 'extra.trash', id: b.mark!.id, rev: b.mark!.rev }]));
            say(b.entries.length ? 'The mark was removed. Its entries are still here.' : 'The mark was removed.');
          })}>Remove mark<span className="sr"> from {what}</span></button> : <p className="soft">All of this has been added.</p>) : <>
            <a className="button main" href={`#/new?use=${b.repeat.id}&date=${b.date}`}>{into ? 'Add money received' : 'Add payment'}<span className="sr"> for {what}</span></a>
            <div className="two-buttons">
              {b.status === 'part' ? <button type="button" disabled={!!job.busy} onClick={() => mark('paid', 'Marked as paid.')}>That is all<span className="sr"> for {what}</span></button>
                : <button type="button" disabled={!!job.busy} onClick={() => mark('settled', 'Marked as already added. No entry was made.')}>Already added<span className="sr">: {what}</span></button>}
              {b.status === 'part' ? null : <button type="button" disabled={!!job.busy} onClick={() => mark('skipped', 'This date was skipped.')}>Skip<span className="sr"> {what}</span></button>}
            </div>
          </>}
        </div>
      </details>
      <Problem text={job.problem} />
    </li>
  );
}

/* ---- The page ---- */

const AHEAD = 45;

export function BillsPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const now = today();
  const all = view.extras.filter((x): x is ExtraOf<'repeat'> => x.kind === 'repeat').sort((a, b) => a.data.name.localeCompare(b.data.name));
  const bills = all.filter((b) => b.data.every !== 'none');
  const kept = all.filter((b) => b.data.every === 'none');
  const first = bills.reduce((d, b) => (b.data.start < d ? b.data.start : d), now);
  const dates = useData(() => listBills(first, addDays(now, AHEAD)), [first, now]);
  const [limit, setLimit] = useState(10);
  const [ahead, setAhead] = useState(40);
  const job = useJob();
  const open = (dates ?? []).filter((b) => b.status === 'open' || b.status === 'part');
  const late = open.filter((b) => b.date < now);
  const next = open.filter((b) => b.date >= now);
  const done = (dates ?? []).filter((b) => b.status !== 'open' && b.status !== 'part').reverse();
  return (
    <>
      <div className="head"><h1 tabIndex={-1}>Bills</h1><a className="button main" href="#/bill/new">Add bill</a></div>
      <Info><p>NSBudget shows what is due. It does not make payments, and cannot remind you while it is closed. Nothing is added until you add or mark it.</p></Info>
      {!dates ? <Loading /> : null}
      {dates && !all.length ? <EmptyPicture name="calendar" title="No bills yet."><p className="empty">Add rent, a monthly investment, a loan payment or your salary.</p></EmptyPicture> : null}
      {late.length ? (
        <section className="bare" aria-labelledby="l1"><h2 id="l1"><CircleAlert className="hi" aria-hidden="true" />Date has passed ({late.length.toLocaleString('en-IN')})</h2>
          <ul className="bills" data-late={late.length}>{late.slice(0, limit).map((b, i) => <BillRow key={b.repeat.id + b.date} b={b} view={view} open={i === 0} />)}</ul>
          <div className="row">{late.length > limit ? <button type="button" onClick={() => setLimit(limit + 10)}>Show more</button> : null}
            {late.length > 3 ? <span className="edits"><Ask button="Mark all of these as already added" question={`Mark ${count(late.length, 'date')} as already added? No entries will be made.`} yes="Mark all" disabled={!!job.busy} act={() => void job.run('Saving…', async () => {
              saved(await apply(newId(), late.map((b) => markBill(b, b.status === 'part' ? 'paid' : 'settled'))));
              say('All marked.');
            })} /></span> : null}</div>
          <Busy text={job.busy} /><Problem text={job.problem} />
        </section>
      ) : null}
      {bills.length ? (
        <section className="bare" aria-labelledby="l2"><h2 id="l2"><CalendarClock className="hi" aria-hidden="true" />Next {AHEAD} days</h2>
          {next.length ? <ul className="bills" data-next={next.length}>{next.slice(0, ahead).map((b, i) => <BillRow key={b.repeat.id + b.date} b={b} view={view} open={!late.length && i === 0} />)}</ul> : <p className="empty">Nothing due.</p>}
          {next.length > ahead ? <button type="button" onClick={() => setAhead(ahead + 40)}>Show more ({(next.length - ahead).toLocaleString('en-IN')} more)</button> : null}
        </section>
      ) : null}

      {kept.length ? (
        <section className="list" aria-label="Saved entries"><h2><span>Saved entries</span></h2>
          <ul className="rows simple">{kept.map((b) => (
            <li key={b.id} data-kept={b.data.name}><span className="text"><strong>{b.data.name}</strong><small>{describe(b.data.entry, view.byId).sub}</small></span><Amount n={sizeOf(b.data.entry)} currency={currency} />
              <span className="row tight"><a className="button main" href={`#/new?use=${b.id}`}>Use<span className="sr"> {b.data.name}</span></a><a className="button" href={'#/bill/' + b.id}><Pencil size={17} aria-hidden="true" /><span className="sr">Change {b.data.name}</span></a></span></li>))}</ul>
        </section>
      ) : null}
      {bills.length ? (
        <section className="list" aria-label="All bills"><h2><span>All bills</span></h2>
          <ul className="rows">{bills.map((b) => (
            <li key={b.id}><a className="item" href={'#/bill/' + b.id} data-all={b.data.name}><span className="text"><strong>{b.data.name}</strong>
              <small>{everyText(b.data)} from {showDate(b.data.start)}{b.data.end ? ` to ${showDate(b.data.end)}` : ''}</small></span><Amount n={sizeOf(b.data.entry)} currency={currency} /></a></li>))}</ul>
        </section>
      ) : null}

      {done.length ? (
        <details className="more"><summary>Marked dates ({done.length.toLocaleString('en-IN')})</summary><ul className="bills">{done.slice(0, 40).map((b) => <BillRow key={b.repeat.id + b.date} b={b} view={view} />)}</ul></details>
      ) : null}
      {bills.length ? (
        <section aria-labelledby="l4"><h2 id="l4"><CalendarPlus className="hi" aria-hidden="true" />Add dates to your phone's calendar</h2>
          <p>This file has the dates for the next 12 months. Open it in your calendar app, which can remind you. It has bill names, but no amounts. If a bill changes, make a new file and update the dates in your calendar.</p>
          <button type="button" onClick={() => void giveFile(`NSBudget-bills-${now}.ics`, calendarFile(bills.map((b) => ({ id: b.id, name: b.data.name, dates: datesOf(b.data, now, addDays(now, 365)) }))), 'text/calendar').then((r) => say(r.text))}>
            <Download size={18} aria-hidden="true" /> Save calendar file</button>
        </section>
      ) : null}
      <p><a className="button" href="#/calendar"><CalendarDays size={18} aria-hidden="true" /> Open calendar</a></p>
      <PartnerTip kind="airtel" />
    </>
  );
}

/* ---- The form ---- */

type Draft = { name: string; any: Any | null; every: Repeat['every']; step: string; start: string; end: string; saveId: string; id: string; rev: string };

export function BillForm({ view, id, account }: { view: Overview; id: string; account: string }) {
  const item = id === 'new' ? null : view.extras.find((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.id === id);
  if (item === undefined) return <><h1 tabIndex={-1}>Not found</h1><p>This bill or saved entry is no longer here.</p><a className="button" href="#/bills">Open bills</a></>;
  return <TheForm view={view} item={item} to={view.byId.get(account)?.state === 'live' ? account : ''} />;
}

function TheForm({ view, item, to }: { view: Overview; item: ExtraOf<'repeat'> | null; to: string }) {
  const { currency } = view.settings;
  const from = choices(view.accounts, (a) => a.type === 'bank' || a.type === 'cash', '')[0]?.id ?? '';
  const goal = view.byId.get(to);
  const draft = useDraft<Draft>(item ? 'bill ' + item.id : 'new bill ' + to, () => ({
    name: item?.data.name ?? '', any: item ? toAny(item.data.entry, view.byId, currency)
      : { is: 'form', f: { ...emptyForm(from), ...(goal && isMoney(goal) ? { tab: 'move', to, costUnknown: goal.type === 'loan' } : goal?.type === 'income' ? { tab: 'income', income: to } : goal ? { parts: [{ account: to, amount: '' }] } : {}) } },
    every: item?.data.every ?? 'month', step: String(item?.data.step ?? 1), start: item?.data.start ?? today(), end: item?.data.end ?? '',
    saveId: newId(), id: item?.id ?? newId(), rev: item?.rev ?? '',
  }));
  const d = draft.value;
  const job = useJob();
  const [done, setDone] = useState(false);
  const old = !done && d.rev !== (item?.rev ?? '');
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name.');
    const step = /^\d{1,2}$/.test(d.step.trim()) ? Number(d.step) : 0;
    /* "Only when I need it" has no step box */
    if (d.every !== 'none' && (!step || step > 60)) throw new RuleError('Type how often it repeats, from 1 to 60.');
    if (!d.start) throw new RuleError('Choose the first date.');
    if (d.end && d.end < d.start) throw new RuleError('The last date is before the first date.');
    const entry = d.any ? buildAny(withPart(d.any, { date: d.start, due: '' }), view.byId, currency) : { ...item!.data.entry, date: d.start };
    const none = d.every === 'none';
    const fields = { kind: 'repeat' as const, data: { name: d.name.trim(), entry, every: d.every, step: none ? 1 : step, start: d.start, end: none ? '' : d.end, vary: false } };
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: d.id, rev: d.rev, fields } : { do: 'extra.add', id: d.id, fields }]));
    setDone(true);
    draft.clear();
    say(item ? 'Changes saved.' : 'Saved.');
    back('/bills');
  });
  return (
    <>
      <h1 tabIndex={-1}>{item ? 'Change bill or saved entry' : 'Add bill'}</h1>
      {draft.changed && !job.busy ? <p className="soft">Not saved yet. What you typed is kept while the app is open.</p> : null}
      {old ? <div className="notice"><p>This has changed since you started editing it.</p><button type="button" onClick={() => draft.clear()}>Use the newest version</button></div> : null}
      <form onSubmit={(e) => {
        e.preventDefault();
        save();
      }}>
        <Text label="Name" name="billname" placeholder="Such as Rent" value={d.name} set={(name) => draft.set({ name })} />
        {d.any ? <AnyFields view={view} value={d.any} set={(any) => draft.set({ any })} tabs={['spend', 'income', 'move']} />
          : <p className="notice">{describe(item!.data.entry, view.byId).sub}. This entry has special details, so you can change only its name and dates here.</p>}
        {d.any ? <p className="help">If the amount changes each time, type the usual amount. You can change it when you add each entry.</p> : null}
        <div className="grid">
          <Field label="How often?" help={d.every === 'none' ? 'You can use it whenever you need it. It has no due dates.' : undefined}>{(x, h) => (
            <select id={x} name="every" aria-describedby={h} value={d.every} onChange={(e) => draft.set({ every: e.target.value as Repeat['every'] })}>
              <option value="month">Months</option><option value="week">Weeks</option><option value="year">Years</option><option value="day">Days</option><option value="none">Only when I need it</option>
            </select>)}
          </Field>
          {d.every === 'none' ? null : <Text label={`Repeat every how many ${d.every}s?`} name="step" inputMode="numeric" maxLength={2} value={d.step} set={(step) => draft.set({ step })} help="For example, 1 for every one, or 3 for every third one." />}
          {d.every === 'none' ? null : <When label={item ? 'First date from now on' : 'First date'} name="start" value={d.start} set={(start) => draft.set({ start })}
            help={item && d.start !== item.data.start ? 'Earlier dates will no longer be shown. Your entries will not change.' : Number(d.start.slice(8)) > 28 && d.every === 'month' ? 'Shorter months use their last day.' : undefined} />}
          {d.every === 'none' ? null : <When label="Last date (optional)" name="end" required={false} value={d.end} set={(end) => draft.set({ end })} />}
        </div>
        {d.any ? <CommonFields view={view} value={d.any} set={(any) => draft.set({ any })} noDate more="bill" /> : null}
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy || old}>Save</button>
          <button type="button" disabled={!!job.busy} onClick={() => {
            draft.clear();
            back('/bills');
          }}>Cancel</button></div>
      </form>
      {item ? <div className="after"><button type="button" className="danger" disabled={!!job.busy} onClick={() => void job.run('', async () => {
        const batch = newId();
        saved(await apply(batch, [{ do: 'extra.trash', id: item.id, rev: item.rev }]));
        draft.clear();
        say('Moved to Trash. Entries already added are still here.', batch);
        back('/bills');
      })}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button></div> : null}
    </>
  );
}

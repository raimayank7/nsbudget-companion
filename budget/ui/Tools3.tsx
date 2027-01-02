/* Third set of optional tools (owner 23 Dec 2026): Committee (BC / kitty), Gas cylinder, Meter readings, Lent things,
   Function planner and Medicine refills. Loaded only when one of their screens is opened. Like the other tools they never hold
   money: a button only opens a new entry already filled in, for the person to check and save. */
import { useState } from 'react';
import { Check, ChevronRight, Flame, Gauge, Handshake, PartyPopper, Pencil, Pill, Plus, Trash2, Users } from 'lucide-react';
import { apply, newId } from '../core/db';
import { addDays, addMonths, isQty, type Committee, type Cylinder, type EventVendor, type ExtraOf, type FunctionPlan, type Lent, type Medicine, type Meter } from '../core/extras';
import { RuleError } from '../core/model';
import { plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import type { Overview } from '../core/read';
import { Amount, back, Busy, Field, Money, Problem, saved, say, swap, Text, Tick, useDraft, useJob, When } from './kit';
import {
  committeeDue, committeeMonths, committeeMyTurn, committeePot, cylinderBookNow, cylinderDays, cylinderNext, daysBetween, Empty, eventDue, eventTotals, incomeLink,
  lentLeft, live, medicineDays, medicineLeft, meterDue, meterHigh, meterUse, monthName, monthOf, Off, spendLink,
} from './toolsHome';

type Mine = ExtraOf<'committee' | 'cylinder' | 'meter' | 'lent' | 'event' | 'medicine'>;
const plural = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;
const need = (v: number | null, text: string): number => { if (v === null) throw new RuleError(text); return v; };
const whole = (v: string, min: number, max: number, text: string): number => {
  const n = Number(v.replace(/,/g, '').trim());
  if (!v.trim() || !Number.isInteger(n) || n < min || n > max) throw new RuleError(text);
  return n;
};

async function edit<T extends Mine>(item: T, data: Partial<T['data']>, text: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.edit', id: item.id, rev: item.rev, fields: { kind: item.kind, data: { ...item.data, ...data } } as never }]));
  if (text) say(text, batch);
}
async function store(item: Mine | null, kind: Mine['kind'], data: Mine['data'], saveId: string, text: string): Promise<string> {
  const fields = { kind, data } as never;
  const id = item?.id ?? newId();
  saved(await apply(saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id, fields }]));
  say(text, saveId);
  return id;
}
async function trash(item: { id: string; rev: string }, to: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.trash', id: item.id, rev: item.rev }]));
  say('Moved to Trash.', batch);
  /* from an edit screen, back would show the item just removed */
  if (location.hash.includes('edit=1')) swap(to); else back(to);
}
function NotFound({ to, name }: { to: string; name: string }) {
  return <><h1 tabIndex={-1}>Not found</h1><p>It may be in Trash.</p><a className="button" href={'#' + to}>Open {name}</a></>;
}
function Save({ busy, cancel }: { busy: string; cancel: () => void }) {
  return <div className="row save"><button className="main" disabled={!!busy}>Save</button><button type="button" onClick={cancel}>Cancel</button></div>;
}
function TrashButton({ run }: { run: () => void }) {
  return <div className="after"><button type="button" className="danger" onClick={run}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button></div>;
}
function Head({ title, to, crumb }: { title: string; to: string; crumb: string }) {
  return <><p className="crumb"><a href={'#' + to}>{crumb}</a></p><h1 tabIndex={-1}>{title}</h1></>;
}
function RemoveRow({ run }: { run: () => void }) {
  return <button type="button" className="icon plain-button" onClick={run}><Trash2 size={16} aria-hidden="true" /><span className="sr">Remove</span></button>;
}

/* ================= Committee (BC / kitty) ================= */
export function CommitteeListPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const list = live(view, 'committee');
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Committee</h1><a className="button main" href="#/committee/new" data-new-committee><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="committee" name="Committee" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const c = x.data, ms = committeeMonths(c);
        return <li key={x.id}><a className="tool-row" href={'#/committee/' + x.id} data-committee={c.name}>
          <span className="badge c3"><Users size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{c.name}</strong><small>{showMoney(c.share, currency)} a month · {plural(c.members, 'member')} · {monthName(ms[0]!)} to {monthName(ms[ms.length - 1]!)}</small>
            {committeeMyTurn(c) ? <small className="warn-text">Your turn for the pot</small> : committeeDue(c) ? <small className="warn-text">This month's share is due</small> : null}</span>
          <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<Users size={40} aria-hidden="true" />} title="BC, kitty or committee" text="Keep track of a savings group with friends or family: your share each month, who took the pot and when your turn comes." to="#/committee/new" button="Add a committee" />}
    </div>
  );
}

export function CommitteePage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <CommitteeForm view={view} item={null} />;
  const item = live(view, 'committee').find((x) => x.id === id);
  if (!item) return <NotFound to="/committee" name="Committee" />;
  if (ask.get('edit')) return <CommitteeForm view={view} item={item} />;
  return <CommitteeMonths view={view} item={item} />;
}

function CommitteeMonths({ view, item }: { view: Overview; item: ExtraOf<'committee'> }) {
  const c = item.data;
  const { currency } = view.settings;
  const job = useJob();
  const months = committeeMonths(c);
  const now = monthOf(today());
  const [turn, setTurn] = useState({ month: months.find((m) => !c.turns.some((t) => t.m === m)) ?? months[0]!, who: '' });
  const pot = committeePot(c);
  /* months outside the committee (after its first month or size was changed) are not counted */
  const paidTotal = c.paid.filter((m) => months.includes(m)).length * c.share;
  const markPaid = (m: string, spend: boolean): void => void job.run('', async () => {
    await edit(item, { paid: [...c.paid, m].sort() }, `${monthName(m)} share marked paid.`);
    if (spend) location.hash = spendLink(c.share, `committee ${c.name}`, currency);
  });
  const saveTurn = (): void => void job.run('Saving…', async () => {
    const who = turn.who.trim();
    if (!who) throw new RuleError('Type who took the pot.');
    await edit(item, { turns: [...c.turns.filter((t) => t.m !== turn.month), { m: turn.month, who }].sort((a, b) => a.m.localeCompare(b.m)) }, 'Saved.');
    setTurn({ ...turn, who: '' });
  });
  const gotPot = (spend: boolean): void => void job.run('', async () => {
    const m = c.mine || now;
    await edit(item, { got: m, mine: m }, 'Pot marked received.');
    if (spend) location.hash = incomeLink(pot, `committee pot ${c.name}`, currency);
  });
  return (
    <div className="tool-page committee">
      <p className="crumb"><a href="#/committee">Committee</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{c.name}</h1><a className="button" href={`#/committee/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <dl className="between-list" data-committee-stats>
        <div><dt>Pot each month</dt><dd>{showMoney(pot, currency)}</dd></div>
        <div><dt>You have paid</dt><dd data-committee-paid={paidTotal}><Amount n={paidTotal} currency={currency} /> of {showMoney(pot, currency)}</dd></div>
        <div><dt>Your turn</dt><dd>{c.got ? `Pot received in ${monthName(c.got)}` : c.mine ? monthName(c.mine) : 'Not fixed yet'}</dd></div>
      </dl>
      {committeeMyTurn(c) || (!c.got && c.mine && c.mine < now) ? <div className="notice" data-committee-turn><p>{c.mine === now ? 'This month is your turn for the pot.' : `Your turn was in ${monthName(c.mine)}.`} {showMoney(pot, currency)}.</p>
        <div className="row"><button type="button" className="main" disabled={!!job.busy} onClick={() => gotPot(true)}>Got the pot: add as income</button>
          <button type="button" disabled={!!job.busy} onClick={() => gotPot(false)}>Already added</button></div></div> : null}
      <Busy text={job.busy} /><Problem text={job.problem} />
      <h2>Months</h2>
      <ul className="plain rent-months">{months.map((m) => {
        const paid = c.paid.includes(m), who = c.turns.find((t) => t.m === m)?.who ?? (c.got === m || c.mine === m ? 'You' : '');
        return <li key={m} className="between" data-committee-month={m}>
          <span><strong>{monthName(m)}</strong> <small className="soft">{who ? `Pot: ${who}` : 'Pot: not written'}</small></span>
          {paid ? <span className="good" data-share-paid><Check size={16} aria-hidden="true" /> Paid</span>
            : m <= now ? <span className="row tight"><button type="button" className={m === now ? 'main' : ''} data-pay-share={m} disabled={!!job.busy} onClick={() => markPaid(m, true)}>Pay: add as spending</button>
              <button type="button" data-share-done={m} disabled={!!job.busy} onClick={() => markPaid(m, false)}>Already paid</button></span>
              : <span className="soft">Later</span>}
        </li>;
      })}</ul>
      <form className="tool-add" onSubmit={(e) => { e.preventDefault(); saveTurn(); }} data-turn-form>
        <h2>Who took the pot</h2>
        <div className="grid">
          <Field label="Month">{(fid) => <select id={fid} name="turnmonth" value={turn.month} onChange={(e) => setTurn({ ...turn, month: e.target.value })}>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select>}</Field>
          <Text label="Name" name="turnwho" maxLength={60} value={turn.who} set={(who) => setTurn({ ...turn, who })} />
        </div>
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Save</button>
      </form>
      {c.note ? <p className="soft">{c.note}</p> : null}
    </div>
  );
}

type CommitteeDraft = { name: string; members: string; share: string; start: string; mine: string; note: string; saveId: string };
function CommitteeForm({ view, item }: { view: Overview; item: ExtraOf<'committee'> | null }) {
  const { currency } = view.settings;
  const c = item?.data;
  const draft = useDraft<CommitteeDraft>(item ? 'committee ' + item.id : 'new committee', () => ({
    name: c?.name ?? '', members: c ? String(c.members) : '10', share: c ? plainMoney(c.share, currency) : '', start: c?.start ?? monthOf(today()), mine: c?.mine ?? '', note: c?.note ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const members = Number(d.members) || 0;
  const months = members >= 2 && members <= 100 && /^\d{4}-\d{2}$/.test(d.start) ? Array.from({ length: members }, (_, i) => addMonths(d.start + '-01', i).slice(0, 7)) : [];
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name, such as Office BC.');
    const n = whole(d.members, 2, 100, 'Type the number of members, from 2 to 100.');
    const share = need(readMoney(d.share, currency), 'Type the monthly share.');
    if (!/^\d{4}-\d{2}$/.test(d.start)) throw new RuleError('Choose the first month.');
    const data: Committee = { name: d.name.trim(), members: n, share, start: d.start, turns: c?.turns ?? [], paid: c?.paid ?? [], mine: months.includes(d.mine) ? d.mine : '', got: c?.got ?? '', note: d.note.trim() };
    const id = await store(item, 'committee', data, d.saveId, item ? 'Saved.' : `${data.name} added.`);
    draft.clear();
    if (item) back('/committee/' + id); else swap('/committee/' + id);
  });
  return (
    <div className="tool-page">
      <Head title={item ? 'Change ' + item.data.name : 'Add a committee'} to="/committee" crumb="Committee" />
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Name" name="bcname" maxLength={60} placeholder="Such as Office BC" value={d.name} set={(name) => draft.set({ name })} />
          <Text label="Members" name="bcmembers" inputMode="numeric" maxLength={3} value={d.members} set={(members) => draft.set({ members })} help="It runs for one month a member." />
          <Money label="Share each month" name="bcshare" currency={currency} value={d.share} set={(share) => draft.set({ share })} />
          <Field label="First month">{(fid) => <input id={fid} type="month" name="bcstart" value={d.start} onChange={(e) => draft.set({ start: e.target.value })} />}</Field>
          <Field label="Your turn (optional)">{(fid) => <select id={fid} name="bcmine" value={d.mine} onChange={(e) => draft.set({ mine: e.target.value })}><option value="">Not fixed yet</option>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select>}</Field>
        </div>
        <Text label="Note (optional)" name="bcnote" maxLength={300} placeholder="Who collects, how the turn is decided" value={d.note} set={(note) => draft.set({ note })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/committee/' + item.id : '/committee'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, '/committee'))} /> : null}
    </div>
  );
}

/* ================= Gas cylinder ================= */
export function GasListPage({ view }: { view: Overview }) {
  const list = live(view, 'cylinder');
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Gas cylinder</h1><a className="button main" href="#/gas/new" data-new-gas><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="gas" name="Gas cylinder" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const n = cylinderNext(x.data);
        return <li key={x.id}><a className="tool-row" href={'#/gas/' + x.id} data-gas={x.data.name}>
          <span className="badge c7"><Flame size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{x.data.name}</strong><small>{n ? (n.booked ? 'Booked, waiting for delivery' : `Runs out around ${showDate(n.empty)}`) : 'After two deliveries it knows when to book'}</small>
            {cylinderBookNow(x.data) ? <small className="warn-text">Book now</small> : null}</span>
          <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<Flame size={40} aria-hidden="true" />} title="Never run out of gas" text="Write down each cylinder delivery. After two, it knows how long one lasts and tells you when to book the next." to="#/gas/new" button="Add your gas connection" />}
    </div>
  );
}

export function GasPage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <GasForm view={view} item={null} />;
  const item = live(view, 'cylinder').find((x) => x.id === id);
  if (!item) return <NotFound to="/gas" name="Gas cylinder" />;
  if (ask.get('edit')) return <GasForm view={view} item={item} />;
  return <GasLog view={view} item={item} />;
}

function GasLog({ view, item }: { view: Overview; item: ExtraOf<'cylinder'> }) {
  const c = item.data;
  const { currency } = view.settings;
  const job = useJob();
  const [d, setD] = useState({ date: today(), amount: c.price ? plainMoney(c.price, currency) : '', spend: true });
  const n = cylinderNext(c), days = cylinderDays(c);
  /* a booking shows even before two deliveries are known */
  const booked = !!c.booked && c.deliveries.every((x) => x.d <= c.booked);
  const save = (): void => void job.run('Saving…', async () => {
    const amt = d.amount.trim() ? need(readMoney(d.amount, currency, true), 'Type the amount as a number, or leave it empty.') : 0;
    if (c.deliveries.some((x) => x.d === d.date)) throw new RuleError('There is already a delivery on that day.');
    await edit(item, { deliveries: [...c.deliveries, { d: d.date || today(), amt }].sort((a, b) => a.d.localeCompare(b.d)).slice(-500), booked: c.booked && (d.date || today()) < c.booked ? c.booked : '' }, 'Delivery saved.');
    if (amt && d.spend) location.hash = spendLink(amt, `gas cylinder ${c.name}`, currency);
  });
  const shown = c.deliveries.map((x, i) => ({ x, i })).reverse().slice(0, 40);
  return (
    <div className="tool-page gas">
      <p className="crumb"><a href="#/gas">Gas cylinder</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{c.name}</h1><a className="button" href={`#/gas/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <dl className="between-list" data-gas-stats>
        <div><dt>One cylinder lasts</dt><dd data-gas-days={days ?? ''}>{days ? `About ${plural(days, 'day')}` : 'After two deliveries'}</dd></div>
        {n ? <div><dt>Runs out around</dt><dd>{showDate(n.empty)}</dd></div> : null}
        {n && !booked ? <div><dt>Book by</dt><dd>{showDate(n.bookBy)}</dd></div> : null}
        {booked ? <div><dt>Booked on</dt><dd>{showDate(c.booked)}</dd></div> : null}
      </dl>
      {!booked ?<button type="button" className={cylinderBookNow(c) ? 'main' : ''} data-gas-booked disabled={!!job.busy} onClick={() => void job.run('', () => edit(item, { booked: today() }, 'Marked as booked.'))}><Check size={18} aria-hidden="true" /> Booked today</button> : null}
      <form className="tool-add" onSubmit={(e) => { e.preventDefault(); save(); }} data-gas-form>
        <h2>Cylinder delivered</h2>
        <div className="grid"><When label="Date" name="gasdate" value={d.date} set={(date) => setD({ ...d, date })} />
          <Money label="Amount (optional)" name="gasamount" currency={currency} value={d.amount} set={(amount) => setD({ ...d, amount })} /></div>
        <Tick name="gasspend" label="Also add it as spending" on={d.spend} set={(spend) => setD({ ...d, spend })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Save</button>
      </form>
      {shown.length ? <><h2>Deliveries</h2><ul className="plain vlog-list">{shown.map(({ x, i }) => <li key={i} className="between" data-gas-delivery={x.d}>
        <span>{showDate(x.d)}</span><span className="row tight">{x.amt ? showMoney(x.amt, currency) : ''}<RemoveRow run={() => void job.run('', () => edit(item, { deliveries: c.deliveries.filter((_, k) => k !== i) }, 'Removed.'))} /></span></li>)}</ul></> : null}
    </div>
  );
}

type GasDraft = { name: string; price: string; lead: string; saveId: string };
function GasForm({ view, item }: { view: Overview; item: ExtraOf<'cylinder'> | null }) {
  const { currency } = view.settings;
  const c = item?.data;
  const draft = useDraft<GasDraft>(item ? 'gas ' + item.id : 'new gas', () => ({ name: c?.name ?? 'Gas cylinder', price: c?.price ? plainMoney(c.price, currency) : '', lead: c ? String(c.lead) : '3', saveId: newId() }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name, such as Kitchen gas.');
    const price = d.price.trim() ? need(readMoney(d.price, currency, true), 'Type the price as a number, or leave it empty.') : 0;
    const lead = whole(d.lead, 0, 30, 'Type the days a delivery takes, from 0 to 30.');
    const data: Cylinder = { name: d.name.trim(), price, lead, deliveries: c?.deliveries ?? [], booked: c?.booked ?? '' };
    const id = await store(item, 'cylinder', data, d.saveId, item ? 'Saved.' : `${data.name} added.`);
    draft.clear();
    if (item) back('/gas/' + id); else swap('/gas/' + id);
  });
  return (
    <div className="tool-page">
      <Head title={item ? 'Change ' + item.data.name : 'Add your gas connection'} to="/gas" crumb="Gas cylinder" />
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Name" name="gasname" maxLength={40} value={d.name} set={(name) => draft.set({ name })} />
          <Money label="Price of a cylinder (optional)" name="gasprice" currency={currency} value={d.price} set={(price) => draft.set({ price })} />
          <Text label="Days a delivery takes" name="gaslead" inputMode="numeric" maxLength={2} value={d.lead} set={(lead) => draft.set({ lead })} help="You are told to book this many days before it is expected to run out." />
        </div>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/gas/' + item.id : '/gas'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, '/gas'))} /> : null}
    </div>
  );
}

/* ================= Meter readings ================= */
export function MeterListPage({ view }: { view: Overview }) {
  const list = live(view, 'meter');
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Meter readings</h1><a className="button main" href="#/meter/new" data-new-meter><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="meter" name="Meter readings" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const u = meterUse(x.data), last = u[u.length - 1];
        return <li key={x.id}><a className="tool-row" href={'#/meter/' + x.id} data-meter={x.data.name}>
          <span className="badge c6"><Gauge size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{x.data.name}</strong><small>{last ? `${last.units.toLocaleString('en-IN')} ${x.data.unit} up to ${showDate(last.to)}` : 'Add two readings to see the units used'}</small>
            {meterDue(x.data) ? <small className="warn-text">Reading day</small> : meterHigh(x.data) ? <small className="warn-text">Use went up</small> : null}</span>
          <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<Gauge size={40} aria-hidden="true" />} title="Units from your own meter" text="Type your electricity or water meter reading once a month. See the units used, and catch a high bill before it comes." to="#/meter/new" button="Add a meter" />}
    </div>
  );
}

export function MeterPage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <MeterForm item={null} />;
  const item = live(view, 'meter').find((x) => x.id === id);
  if (!item) return <NotFound to="/meter" name="Meter readings" />;
  if (ask.get('edit')) return <MeterForm item={item} />;
  return <MeterLog item={item} />;
}

function MeterLog({ item }: { item: ExtraOf<'meter'> }) {
  const m = item.data;
  const job = useJob();
  const last = [...m.readings].sort((a, b) => a.d.localeCompare(b.d)).pop();
  const [d, setD] = useState({ date: today(), reading: '' });
  const [newMeter, setNewMeter] = useState(false);
  const lower = !!last && d.date > last.d && !!d.reading.trim() && Number(d.reading.replace(/,/g, '')) < last.r;
  const use = meterUse(m);
  const high = meterHigh(m);
  const save = (): void => void job.run('Saving…', async () => {
    const r = whole(d.reading, 0, 99_999_999, 'Type the meter reading as a whole number.');
    if (m.readings.some((x) => x.d === d.date)) throw new RuleError('There is already a reading on that day.');
    if (lower && !newMeter) throw new RuleError(`That is lower than the last reading (${last!.r.toLocaleString('en-IN')}). Check the number, or tick "New or reset meter".`);
    await edit(item, { readings: [...m.readings, { d: d.date || today(), r }].sort((a, b) => a.d.localeCompare(b.d)).slice(-1000) }, 'Reading saved.');
    setD({ ...d, reading: '' });
    setNewMeter(false);
  });
  return (
    <div className="tool-page meter">
      <p className="crumb"><a href="#/meter">Meter readings</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{m.name}</h1><a className="button" href={`#/meter/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      {high ? <p className="notice" data-meter-high={high}>Use went up by {high}% a day since the last reading. A tap, tank or appliance may need a look.</p> : null}
      <form className="tool-add" onSubmit={(e) => { e.preventDefault(); save(); }} data-meter-form>
        <div className="grid"><When label="Date" name="meterdate" value={d.date} set={(date) => setD({ ...d, date })} />
          <Text label="Reading" name="meterreading" inputMode="numeric" maxLength={10} placeholder={last ? String(last.r) : ''} value={d.reading} set={(reading) => setD({ ...d, reading })} /></div>
        {lower ? <Tick name="meternew" label="New or reset meter" on={newMeter} set={setNewMeter} /> : null}
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Save</button>
      </form>
      {use.length ? <><h2>Units used</h2><div className="scroll-x meter-use-wrap"><table className="numbers meter-use" data-meter-use>
        <thead><tr><th scope="col">From</th><th scope="col">To</th><th scope="col">{m.unit.charAt(0).toUpperCase() + m.unit.slice(1)}</th><th scope="col">A day</th></tr></thead>
        <tbody>{[...use].reverse().slice(0, 24).map((u) => <tr key={u.to}><td>{showDate(u.from)}</td><td>{showDate(u.to)}</td><td>{u.units.toLocaleString('en-IN')}</td><td>{(Math.round(u.perDay * 10) / 10).toLocaleString('en-IN')}</td></tr>)}</tbody>
      </table></div></> : <p className="soft">Add two readings to see the units used between them.</p>}
      {m.readings.length ? <><h2>Readings</h2><ul className="plain vlog-list">{m.readings.map((r, i) => ({ r, i })).reverse().slice(0, 40).map(({ r, i }) => <li key={i} className="between">
        <span>{showDate(r.d)}</span><span className="row tight">{r.r.toLocaleString('en-IN')}<RemoveRow run={() => void job.run('', () => edit(item, { readings: m.readings.filter((_, k) => k !== i) }, 'Removed.'))} /></span></li>)}</ul></> : null}
    </div>
  );
}

type MeterDraft = { name: string; unit: string; day: string; saveId: string };
function MeterForm({ item }: { item: ExtraOf<'meter'> | null }) {
  const m = item?.data;
  const draft = useDraft<MeterDraft>(item ? 'meter ' + item.id : 'new meter', () => ({ name: m?.name ?? 'Electricity', unit: m?.unit ?? 'units', day: m ? String(m.day) : '1', saveId: newId() }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name, such as Electricity.');
    if (!d.unit.trim()) throw new RuleError('Type the unit, such as units or litres.');
    const day = whole(d.day, 1, 31, 'Type the reading day, from 1 to 31.');
    const data: Meter = { name: d.name.trim(), unit: d.unit.trim(), day, readings: m?.readings ?? [] };
    const id = await store(item, 'meter', data, d.saveId, item ? 'Saved.' : `${data.name} added.`);
    draft.clear();
    if (item) back('/meter/' + id); else swap('/meter/' + id);
  });
  return (
    <div className="tool-page">
      <Head title={item ? 'Change ' + item.data.name : 'Add a meter'} to="/meter" crumb="Meter readings" />
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="row tight wrap quick-names" aria-label="Kind">{[['Electricity', 'units'], ['Water', 'litres'], ['Piped gas', 'units']].map(([n, u]) => <button type="button" key={n} aria-pressed={d.name === n} onClick={() => draft.set({ name: n!, unit: u! })}>{n}</button>)}</div>
        <div className="grid">
          <Text label="Name" name="metername" maxLength={40} value={d.name} set={(name) => draft.set({ name })} />
          <Text label="Unit" name="meterunit" maxLength={12} value={d.unit} set={(unit) => draft.set({ unit })} />
          <Text label="Reading day of the month" name="meterday" inputMode="numeric" maxLength={2} value={d.day} set={(day) => draft.set({ day })} help="Home reminds you to read the meter on this day." />
        </div>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/meter/' + item.id : '/meter'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, '/meter'))} /> : null}
    </div>
  );
}

/* ================= Lent things ================= */
export function LentListPage({ view }: { view: Overview }) {
  const job = useJob();
  const all = live(view, 'lent');
  const open = all.filter((x) => !x.data.back).sort((a, b) => (a.data.by || '￿').localeCompare(b.data.by || '￿'));
  const done = all.filter((x) => x.data.back).sort((a, b) => b.data.back.localeCompare(a.data.back)).slice(0, 30);
  const row = (x: ExtraOf<'lent'>) => {
    const l = x.data, n = lentLeft(l);
    return <li key={x.id} className="between" data-lent={l.thing}>
      <a href={'#/lent/' + x.id} className="text"><strong>{l.thing}</strong><small>{l.dir === 'lent' ? 'Lent to' : 'Borrowed from'} {l.person} · {showDate(l.on)}</small>
        {l.back ? <small className="soft">Came back {showDate(l.back)}</small> : n !== null ? <small className={n < 0 ? 'warn-text' : 'soft'}>{n < 0 ? `${plural(-n, 'day')} late` : n === 0 ? 'Due back today' : `Due back ${showDate(l.by)}`}</small> : null}</a>
      {!l.back ? <button type="button" data-lent-back={l.thing} disabled={!!job.busy} onClick={() => void job.run('', () => edit(x, { back: today() < l.on ? l.on : today() },l.dir === 'lent' ? 'Marked as back.' : 'Marked as returned.'))}><Check size={18} aria-hidden="true" /> {l.dir === 'lent' ? 'Came back' : 'Returned'}</button> : null}
    </li>;
  };
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Lent things</h1><a className="button main" href="#/lent/new" data-new-lent><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="lent" name="Lent things" />
      <Problem text={job.problem} />
      {all.length ? <>
        {open.length ? <ul className="plain vlog-list lent-list">{open.map(row)}</ul> : <p className="soft">Nothing out right now.</p>}
        {done.length ? <><h2>Came back</h2><ul className="plain vlog-list lent-list">{done.map(row)}</ul></> : null}
      </> : <Empty icon={<Handshake size={40} aria-hidden="true" />} title="Know where your things are" text="Write down books, tools, utensils or anything you lent or borrowed, with when it should come back. Money stays in Loans and lending." to="#/lent/new" button="Add a thing" />}
    </div>
  );
}

export function LentPage({ view, id }: { view: Overview; id: string }) {
  if (id === 'new') return <LentForm item={null} />;
  const item = live(view, 'lent').find((x) => x.id === id);
  if (!item) return <NotFound to="/lent" name="Lent things" />;
  return <LentForm item={item} />;
}

type LentDraft = { thing: string; person: string; dir: Lent['dir']; on: string; by: string; note: string; saveId: string };
function LentForm({ item }: { item: ExtraOf<'lent'> | null }) {
  const l = item?.data;
  const draft = useDraft<LentDraft>(item ? 'lent ' + item.id : 'new lent', () => ({
    thing: l?.thing ?? '', person: l?.person ?? '', dir: l?.dir ?? 'lent', on: l?.on ?? today(), by: l?.by ?? '', note: l?.note ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.thing.trim()) throw new RuleError('Type what it is, such as a book.');
    if (!d.person.trim()) throw new RuleError('Type the person.');
    if (d.by && d.by < d.on) throw new RuleError('The return date cannot be before the date it went.');
    /* "Came back" is kept from the saved item, not from a draft that may be older */
    const data: Lent = { thing: d.thing.trim(), person: d.person.trim(), dir: d.dir, on: d.on || today(), by: d.by, back: l?.back && l.back >= d.on ? l.back : '', note: d.note.trim() };
    await store(item, 'lent', data, d.saveId, item ? 'Saved.' : `${data.thing} added.`);
    draft.clear();
    back('/lent');
  });
  return (
    <div className="tool-page">
      <Head title={item ? 'Change ' + item.data.thing : 'Add a thing'} to="/lent" crumb="Lent things" />
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="chips" role="group" aria-label="Lent or borrowed">{([['lent', 'I lent it'], ['borrowed', 'I borrowed it']] as const).map(([v, t]) => <label key={v}><input type="radio" name="lentdir" checked={d.dir === v} onChange={() => draft.set({ dir: v })} /><span>{t}</span></label>)}</div>
        <div className="grid">
          <Text label="What" name="lentthing" maxLength={80} placeholder="Such as a ladder" value={d.thing} set={(thing) => draft.set({ thing })} />
          <Text label={d.dir === 'lent' ? 'To whom' : 'From whom'} name="lentperson" maxLength={80} value={d.person} set={(person) => draft.set({ person })} />
          <When label="On" name="lenton" value={d.on} set={(on) => draft.set({ on })} />
          <Field label="Back by (optional)">{(fid) => <input id={fid} type="date" name="lentby" value={d.by} min={d.on} onChange={(e) => draft.set({ by: e.target.value })} />}</Field>
        </div>
        <div className="row tight wrap quick-names" aria-label="Back in">{[7, 14, 30].map((n) => <button type="button" key={n} aria-pressed={!!d.by && d.by === addDays(d.on || today(), n)} onClick={() => draft.set({ by: addDays(d.on || today(), n) })}>{n === 30 ? 'In a month' : 'In ' + plural(n / 7, 'week')}</button>)}</div>
        <Text label="Note (optional)" name="lentnote" maxLength={300} value={d.note} set={(note) => draft.set({ note })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back('/lent'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, '/lent'))} /> : null}
    </div>
  );
}

/* ================= Function planner ================= */
export function EventListPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const list = live(view, 'event').sort((a, b) => (a.data.date || '￿').localeCompare(b.data.date || '￿'));
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Function planner</h1><a className="button main" href="#/event/new" data-new-event><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="event" name="Function planner" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const t = eventTotals(x.data);
        return <li key={x.id}><a className="tool-row" href={'#/event/' + x.id} data-event={x.data.name}>
          <span className="badge c8"><PartyPopper size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{x.data.name}</strong><small>{x.data.date ? showDate(x.data.date) + ' · ' : ''}{showMoney(t.cost, currency)}{x.data.plan ? ` of ${showMoney(x.data.plan, currency)} planned` : ''}</small>
            {t.left ? <small className={eventDue(x.data).length ? 'warn-text' : 'soft'}>{showMoney(t.left, currency)} still to pay</small> : null}</span>
          <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<PartyPopper size={40} aria-hidden="true" />} title="Plan a function" text="For a wedding, puja or birthday: your budget, guest count and every vendor with the advance paid and the balance due." to="#/event/new" button="Plan a function" />}
    </div>
  );
}

export function EventPage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <EventForm view={view} item={null} />;
  const item = live(view, 'event').find((x) => x.id === id);
  if (!item) return <NotFound to="/event" name="Function planner" />;
  if (ask.get('edit')) return <EventForm view={view} item={item} />;
  return <EventVendors view={view} item={item} />;
}

function EventVendors({ view, item }: { view: Overview; item: ExtraOf<'event'> }) {
  const e = item.data;
  const { currency } = view.settings;
  const job = useJob();
  const blank = { name: '', what: '', cost: '', paid: '', due: e.date ? addDays(e.date, -3) : '', spend: true };
  const [d, setD] = useState(blank);
  const t = eventTotals(e);
  const over = e.plan && t.cost > e.plan ? t.cost - e.plan : 0;
  const addVendor = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type the vendor, such as Caterer.');
    const cost = need(readMoney(d.cost, currency), 'Type the total cost.');
    const paid = d.paid.trim() ? need(readMoney(d.paid, currency, true), 'Type the advance as a number, or leave it empty.') : 0;
    if (paid > cost) throw new RuleError('The advance cannot be more than the cost.');
    const v: EventVendor = { name: d.name.trim(), what: d.what.trim(), cost, paid, due: paid < cost ? d.due : '' };
    if (e.vendors.length >= 100) throw new RuleError('You can keep up to 100 vendors. Remove one first.');
    await edit(item, { vendors: [...e.vendors, v] }, `${v.name} added.`);
    setD(blank);
    if (paid && d.spend) location.hash = spendLink(paid, `${v.name} advance for ${e.name}`, currency);
  });
  const payRest = (i: number, spend: boolean): void => void job.run('', async () => {
    const v = e.vendors[i]!, left = v.cost - v.paid;
    await edit(item, { vendors: e.vendors.map((x, k) => (k === i ? { ...x, paid: x.cost, due: '' } : x)) }, `${v.name} marked paid.`);
    if (spend) location.hash = spendLink(left, `${v.name} for ${e.name}`, currency);
  });
  return (
    <div className="tool-page event">
      <p className="crumb"><a href="#/event">Function planner</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{e.name}</h1><a className="button" href={`#/event/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <dl className="between-list" data-event-stats>
        {e.date ? <div><dt>Date</dt><dd>{showDate(e.date)}{daysBetween(today(), e.date) > 0 ? ` · in ${plural(daysBetween(today(), e.date), 'day')}` : ''}</dd></div> : null}
        <div><dt>Total cost</dt><dd data-event-cost={t.cost}><Amount n={t.cost} currency={currency} />{e.plan ? ` of ${showMoney(e.plan, currency)} planned` : ''}</dd></div>
        <div><dt>Paid</dt><dd><Amount n={t.paid} currency={currency} /></dd></div>
        <div><dt>Still to pay</dt><dd data-event-left={t.left}><Amount n={t.left} currency={currency} /></dd></div>
        {e.guests ? <div><dt>Cost a guest</dt><dd>{showMoney(Math.round(t.cost / e.guests / 100) * 100, currency)} for {e.guests.toLocaleString('en-IN')} guests</dd></div> : null}
      </dl>
      {over ? <p className="notice" data-event-over>{showMoney(over, currency)} more than planned.</p> : null}
      <Busy text={job.busy} /><Problem text={job.problem} />
      {e.vendors.length ? <><h2>Vendors</h2><ul className="plain vlog-list">{e.vendors.map((v, i) => {
        const left = v.cost - v.paid, late = v.due && left > 0 && v.due < today();
        return <li key={i} className="between" data-vendor={v.name}>
          <span><strong>{v.name}</strong> <small className="soft">{v.what ? v.what + ' · ' : ''}{showMoney(v.cost, currency)}{left > 0 ? ` · ${showMoney(left, currency)} left${v.due ? ', due ' + showDate(v.due) : ''}` : ' · paid'}</small>{late ? <small className="warn-text"> Late</small> : null}</span>
          <span className="row tight">{left > 0 ? <><button type="button" className={v.due && daysBetween(today(), v.due) <= 7 ? 'main' : ''} data-pay-vendor={v.name} disabled={!!job.busy} onClick={() => payRest(i, true)}>Pay the rest</button>
            <button type="button" data-vendor-done={v.name} disabled={!!job.busy} onClick={() => payRest(i, false)}>Already paid</button></> : <Check size={16} aria-hidden="true" className="good" />}
            <RemoveRow run={() => void job.run('', () => edit(item, { vendors: e.vendors.filter((_, k) => k !== i) }, 'Removed.'))} /></span>
        </li>;
      })}</ul></> : null}
      <form className="tool-add" onSubmit={(ev) => { ev.preventDefault(); addVendor(); }} data-vendor-form>
        <h2>Add a vendor</h2>
        <div className="grid">
          <Text label="Vendor" name="vendorname" maxLength={60} placeholder="Such as Caterer" value={d.name} set={(name) => setD({ ...d, name })} />
          <Text label="For (optional)" name="vendorwhat" maxLength={60} placeholder="Food for 200" value={d.what} set={(what) => setD({ ...d, what })} />
          <Money label="Total cost" name="vendorcost" currency={currency} value={d.cost} set={(cost) => setD({ ...d, cost })} />
          <Money label="Advance paid (optional)" name="vendorpaid" currency={currency} value={d.paid} set={(paid) => setD({ ...d, paid })} />
          <Field label="Rest due on (optional)">{(fid) => <input id={fid} type="date" name="vendordue" value={d.due} onChange={(ev) => setD({ ...d, due: ev.target.value })} />}</Field>
        </div>
        <Tick name="vendorspend" label="Add the advance as spending" on={d.spend} set={(spend) => setD({ ...d, spend })} />
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Add</button>
      </form>
    </div>
  );
}

type EventDraft = { name: string; date: string; plan: string; guests: string; saveId: string };
function EventForm({ view, item }: { view: Overview; item: ExtraOf<'event'> | null }) {
  const { currency } = view.settings;
  const e = item?.data;
  const draft = useDraft<EventDraft>(item ? 'event ' + item.id : 'new event', () => ({ name: e?.name ?? '', date: e?.date ?? '', plan: e?.plan ? plainMoney(e.plan, currency) : '', guests: e?.guests ? String(e.guests) : '', saveId: newId() }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError("Type a name, such as Riya's wedding.");
    const plan = d.plan.trim() ? need(readMoney(d.plan, currency, true), 'Type the budget as a number, or leave it empty.') : 0;
    const guests = d.guests.trim() ? whole(d.guests, 0, 100_000, 'Type the guests as a whole number, or leave it empty.') : 0;
    const data: FunctionPlan = { name: d.name.trim(), date: d.date, plan, guests, vendors: e?.vendors ?? [] };
    const id = await store(item, 'event', data, d.saveId, item ? 'Saved.' : `${data.name} added.`);
    draft.clear();
    if (item) back('/event/' + id); else swap('/event/' + id);
  });
  return (
    <div className="tool-page">
      <Head title={item ? 'Change ' + item.data.name : 'Plan a function'} to="/event" crumb="Function planner" />
      <form onSubmit={(ev) => { ev.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Name" name="eventname" maxLength={80} placeholder="Such as Riya's wedding" value={d.name} set={(name) => draft.set({ name })} />
          <Field label="Date (optional)">{(fid) => <input id={fid} type="date" name="eventdate" value={d.date} onChange={(ev) => draft.set({ date: ev.target.value })} />}</Field>
          <Money label="Budget (optional)" name="eventplan" currency={currency} value={d.plan} set={(plan) => draft.set({ plan })} />
          <Text label="Guests (optional)" name="eventguests" inputMode="numeric" maxLength={6} value={d.guests} set={(guests) => draft.set({ guests })} />
        </div>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/event/' + item.id : '/event'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, '/event'))} /> : null}
    </div>
  );
}

/* ================= Medicine refills ================= */
export function MedicineListPage({ view }: { view: Overview }) {
  const list = live(view, 'medicine').sort((a, b) => medicineDays(a.data) - medicineDays(b.data));
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Medicine refills</h1><a className="button main" href="#/medicine/new" data-new-medicine><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="medicine" name="Medicine refills" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const n = medicineDays(x.data);
        return <li key={x.id}><a className="tool-row" href={'#/medicine/' + x.id} data-medicine={x.data.name}>
          <span className="badge c1"><Pill size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{x.data.name}</strong><small>{x.data.forWho ? x.data.forWho + ' · ' : ''}{Math.floor(medicineLeft(x.data))} left · {x.data.perDay} a day</small>
            <small className={n <= x.data.warn ? 'warn-text' : 'soft'}>{n <= 0 ? 'Finished' : `${plural(n, 'day')} left`}</small></span>
          <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<Pill size={40} aria-hidden="true" />} title="Never miss a dose" text="Add a regular medicine with the tablets left and how many a day. You are told a few days before it runs out." to="#/medicine/new" button="Add a medicine" />}
      {list.length ? <p className="soft">This is only a reminder to buy. Follow your doctor for how to take a medicine.</p> : null}
    </div>
  );
}

export function MedicinePage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <MedicineForm view={view} item={null} />;
  const item = live(view, 'medicine').find((x) => x.id === id);
  if (!item) return <NotFound to="/medicine" name="Medicine refills" />;
  if (ask.get('edit')) return <MedicineForm view={view} item={item} />;
  return <MedicineStock view={view} item={item} />;
}

function MedicineStock({ view, item }: { view: Overview; item: ExtraOf<'medicine'> }) {
  const m = item.data;
  const { currency } = view.settings;
  const job = useJob();
  const [d, setD] = useState({ count: '', amount: m.price ? plainMoney(m.price, currency) : '', spend: true });
  const left = Math.floor(medicineLeft(m)), n = medicineDays(m);
  const bought = (): void => void job.run('Saving…', async () => {
    const count = whole(d.count, 1, 10_000, 'Type how many tablets you bought.');
    const amt = d.amount.trim() ? need(readMoney(d.amount, currency, true), 'Type the amount as a number, or leave it empty.') : 0;
    /* while some are left, add to the counted number and keep the count date, so part tablets are not lost */
    const keep = medicineLeft(m) > 0 && m.left + count <= 100_000;
    await edit(item, keep ? { left: m.left + count } : { left: Math.min(100_000, left + count), counted: today() }, `${count} added.`);
    setD({ ...d, count: '' });
    if (amt && d.spend) location.hash = spendLink(amt, `medicine ${m.name}`, currency);
  });
  return (
    <div className="tool-page medicine">
      <p className="crumb"><a href="#/medicine">Medicine refills</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{m.name}</h1><a className="button" href={`#/medicine/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <p className="cash-total" data-medicine-left={left}><span>{m.forWho ? `For ${m.forWho}` : 'Left'}</span><strong>{left} left</strong><small>{n <= 0 ? 'Finished' : `${plural(n, 'day')} at ${m.perDay} a day · runs out ${showDate(addDays(today(), n))}`}</small></p>
      <form className="tool-add" onSubmit={(e) => { e.preventDefault(); bought(); }} data-medicine-form>
        <h2>Bought more</h2>
        <div className="grid"><Text label="Tablets bought" name="medcount" inputMode="numeric" maxLength={5} value={d.count} set={(count) => setD({ ...d, count })} />
          <Money label="Amount (optional)" name="medamount" currency={currency} value={d.amount} set={(amount) => setD({ ...d, amount })} /></div>
        <Tick name="medspend" label="Also add it as spending" on={d.spend} set={(spend) => setD({ ...d, spend })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Save</button>
      </form>
      {m.note ? <p className="soft">{m.note}</p> : null}
      <p className="soft">This is only a reminder to buy. Follow your doctor for how to take a medicine.</p>
    </div>
  );
}

/* left is null until it is typed, so an edit does not write back an old count */
type MedDraft = { name: string; forWho: string; left: string | null;perDay: string; warn: string; price: string; note: string; saveId: string };
function MedicineForm({ view, item }: { view: Overview; item: ExtraOf<'medicine'> | null }) {
  const { currency } = view.settings;
  const m = item?.data;
  const draft = useDraft<MedDraft>(item ? 'medicine ' + item.id : 'new medicine', () => ({
    name: m?.name ?? '', forWho: m?.forWho ?? '', left: null, perDay: m?.perDay ?? '1', warn: m ? String(m.warn) : '5',
    price: m?.price ? plainMoney(m.price, currency) : '', note: m?.note ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const now = m ? String(Math.floor(medicineLeft(m))) : '';
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type the medicine name.');
    const left = whole(d.left ?? now, 0, 100_000, 'Type how many tablets are left now.');
    if (!isQty(d.perDay.trim()) || Number(d.perDay) <= 0) throw new RuleError('Type how many a day, such as 1, 2 or 0.5.');
    const warn = whole(d.warn, 1, 60, 'Type the days before to remind you, from 1 to 60.');
    const price = d.price.trim() ? need(readMoney(d.price, currency, true), 'Type the price as a number, or leave it empty.') : 0;
    /* the count and its date stay unless the number left or the daily dose was changed */
    const same = !!m && (d.left === null || d.left.trim() === now) && Number(d.perDay) === Number(m.perDay);
    const data: Medicine = { name: d.name.trim(), forWho: d.forWho.trim(), left: same ? m.left : left, perDay: d.perDay.trim(), counted: same ? m.counted : today(), warn, price, note: d.note.trim() };
    const id = await store(item, 'medicine', data, d.saveId, item ? 'Saved.' : `${data.name} added.`);
    draft.clear();
    if (item) back('/medicine/' + id); else swap('/medicine/' + id);
  });
  return (
    <div className="tool-page">
      <Head title={item ? 'Change ' + item.data.name : 'Add a medicine'} to="/medicine" crumb="Medicine refills" />
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Medicine" name="medname" maxLength={60} value={d.name} set={(name) => draft.set({ name })} />
          <Text label="For (optional)" name="medfor" maxLength={40} placeholder="Such as Papa" value={d.forWho} set={(forWho) => draft.set({ forWho })} />
          <Text label="Tablets left now" name="medleft" inputMode="numeric" maxLength={6} value={d.left ?? now} set={(left) => draft.set({ left })} />
          <Text label="Taken a day" name="medperday" inputMode="decimal" maxLength={5} value={d.perDay} set={(perDay) => draft.set({ perDay })} />
          <Text label="Remind me days before" name="medwarn" inputMode="numeric" maxLength={2} value={d.warn} set={(warn) => draft.set({ warn })} />
          <Money label="Usual price (optional)" name="medprice" currency={currency} value={d.price} set={(price) => draft.set({ price })} />
        </div>
        <Text label="Note (optional)" name="mednote" maxLength={300} placeholder="Chemist, doctor, after food" value={d.note} set={(note) => draft.set({ note })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/medicine/' + item.id : '/medicine'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, '/medicine'))} /> : null}
    </div>
  );
}

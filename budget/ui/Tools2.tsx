/* More optional tools (owner 23 Dec 2026): Shagun register, Warranty register, House help, Rent register, Vehicle log and
   Pocket money. Loaded only when one of their screens is opened. Like the first tools they never hold money: a button only opens
   a new entry already filled in, for the person to check and save. Pocket money never touches the budget's accounts at all. */
import { useState, type ReactNode } from 'react';
import { Baby, Car, Check, ChevronLeft, ChevronRight, Gift, House, Minus, Pencil, Plus, Search, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { apply, newId } from '../core/db';
import { addDays, addMonths, isQty, sizeOf, VEHICLE_KINDS, type ExtraOf, type Pocket, type Shagun, type Staff, type Tenant, type Vehicle, type VehicleLog, type Warranty } from '../core/extras';
import { groupOf, RuleError } from '../core/model';
import { plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import { listEntries, type Overview } from '../core/read';
import { Amount, back, Busy, Choose, Field, Money, Problem, saved, say, swap, Text, Tick, useData, useDraft, useJob, When } from './kit';
import {
  daysBetween, daysIn, Empty, incomeLink, live, mileage, monthName, monthOf, Off, pocketBalance, pocketDue, POCKET_NOTE, rentDue, serviceDue, spendLink, staffDue,
  staffMonth, warrantyLeft, working,
} from './toolsHome';

type Mine = ExtraOf<'shagun' | 'warranty' | 'staff' | 'tenant' | 'vehicle' | 'pocket'>;
const expenses = (view: Overview) => view.accounts.filter((a) => a.state === 'live' && groupOf(a.type) === 'expense');
const incomes = (view: Overview) => view.accounts.filter((a) => a.state === 'live' && groupOf(a.type) === 'income');
const plural = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;

async function edit<T extends Mine>(item: T, data: Partial<T['data']>, text: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.edit', id: item.id, rev: item.rev, fields: { kind: item.kind, data: { ...item.data, ...data } } as never }]));
  if (text) say(text, batch);
}
async function add(fields: { kind: Mine['kind']; data: Mine['data'] }, text: string, batch = newId()): Promise<string> {
  const id = newId();
  saved(await apply(batch, [{ do: 'extra.add', id, fields: fields as never }]));
  if (text) say(text, batch);
  return id;
}
async function trash(item: { id: string; rev: string }, text: string, to: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.trash', id: item.id, rev: item.rev }]));
  say(text, batch);
  /* already on the list: stay. From an edit screen, back would show the item just removed. */
  if (location.hash === '#' + to) return;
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
const need = (v: number | null, text: string): number => { if (v === null) throw new RuleError(text); return v; };

/* ================= Shagun register ================= */
const OCCASIONS = ['Wedding', 'Birthday', 'Diwali', 'Housewarming', 'Baby', 'Engagement'];

export function ShagunPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const all = live(view, 'shagun').sort((a, b) => b.data.date.localeCompare(a.data.date));
  const [find, setFind] = useState('');
  const [d, setD] = useState({ person: '', side: 'gave' as Shagun['side'], amount: '', gift: '', occasion: '', date: today(), spend: true });
  const job = useJob();
  /* "Ravi" and "ravi" are one person */
  const same = (a: string): string => a.trim().toLowerCase();
  const people = [...new Map(all.map((x) => [same(x.data.person), x.data.person])).values()].sort((a, b) => a.localeCompare(b));
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.person.trim()) throw new RuleError('Type who gave it or who it was for.');
    const amount = d.amount.trim() ? need(readMoney(d.amount, currency), 'Type the amount as a number, or leave it empty for a gift.') : 0;
    if (!amount && !d.gift.trim()) throw new RuleError('Type the amount, or what the gift was.');
    const data: Shagun = { person: d.person.trim(), side: d.side, amount, gift: d.gift.trim(), occasion: d.occasion.trim(), date: d.date || today(), note: '' };
    await add({ kind: 'shagun', data }, d.side === 'gave' ? `Saved: you gave ${data.person} ${amount ? showMoney(amount, currency) : data.gift}.` : `Saved: ${data.person} gave you ${amount ? showMoney(amount, currency) : data.gift}.`);
    setD({ ...d, person: '', amount: '', gift: '' });
    if (d.side === 'gave' && amount && d.spend) location.hash = spendLink(amount, (data.occasion ? data.occasion.toLowerCase() + ' ' : '') + 'shagun for ' + data.person, currency);
  });
  const words = find.trim().toLowerCase();
  const shown = words ? people.filter((p) => p.toLowerCase().includes(words)) : people;
  return (
    <div className="tool-page shagun">
      <h1 tabIndex={-1}>Shagun register</h1>
      <Off view={view} id="shagun" name="Shagun register" />
      <form className="tool-add" onSubmit={(e) => { e.preventDefault(); save(); }} data-shagun-form>
        <div className="chips" role="group" aria-label="Given or received">{([['gave', 'I gave'], ['got', 'I received']] as const).map(([v, l]) => <label key={v}><input type="radio" name="shagunside" checked={d.side === v} onChange={() => setD({ ...d, side: v })} /><span>{l}</span></label>)}</div>
        <div className="grid">
          <Field label={d.side === 'gave' ? 'To whom' : 'From whom'}>{(fid) => <><input id={fid} name="shagunperson" maxLength={80} list="shagun-people" value={d.person} onChange={(e) => setD({ ...d, person: e.target.value })} autoComplete="off" />
            <datalist id="shagun-people">{people.map((p) => <option key={p} value={p} />)}</datalist></>}</Field>
          <Money label="Amount (optional for a gift)" name="shagunamount" currency={currency} value={d.amount} set={(amount) => setD({ ...d, amount })} />
          <Text label="Gift, if not money (optional)" name="shagungift" maxLength={120} placeholder="Such as a silver glass" value={d.gift} set={(gift) => setD({ ...d, gift })} />
          <When label="Date" name="shagundate" value={d.date} set={(date) => setD({ ...d, date })} />
        </div>
        <Text label="Occasion (optional)" name="shagunoccasion" maxLength={80} value={d.occasion} set={(occasion) => setD({ ...d, occasion })} />
        <div className="row tight wrap quick-names">{OCCASIONS.map((o) => <button key={o} type="button" aria-pressed={d.occasion === o} onClick={() => setD({ ...d, occasion: o })}>{o}</button>)}</div>
        {d.side === 'gave' ? <Tick name="shagunspend" label="Also add it as spending" on={d.spend} set={(spend) => setD({ ...d, spend })} /> : null}
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Save</button>
      </form>
      {people.length ? <>
        <label className="search-box"><Search size={18} aria-hidden="true" /><span className="sr">Find a person</span><input type="search" name="findshagun" placeholder="Find a person" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" /></label>
        <ul className="tool-list" data-shagun-people={shown.length}>{shown.map((p) => {
          const mine = all.filter((x) => same(x.data.person) === same(p));
          const gave = mine.filter((x) => x.data.side === 'gave').reduce((t, x) => t + x.data.amount, 0);
          const got = mine.filter((x) => x.data.side === 'got').reduce((t, x) => t + x.data.amount, 0);
          const lastGot = mine.find((x) => x.data.side === 'got');
          return <li key={p}><details className="shagun-person" data-shagun-person={p}>
            <summary className="tool-row"><span className="badge c2"><Gift size={22} aria-hidden="true" /></span>
              <span className="text"><strong>{p}</strong><small>You gave {showMoney(gave, currency)} · they gave {showMoney(got, currency)}{lastGot ? ` · last: ${lastGot.data.amount ? showMoney(lastGot.data.amount, currency) : lastGot.data.gift}${lastGot.data.occasion ? ' at ' + lastGot.data.occasion : ''}` : ''}</small></span></summary>
            <ul className="plain shagun-list">{mine.map((x) => <li key={x.id} className="between"><span>{x.data.side === 'gave' ? 'Gave' : 'Received'} <strong>{x.data.amount ? showMoney(x.data.amount, currency) : x.data.gift}</strong>{x.data.amount && x.data.gift ? ' and ' + x.data.gift : ''} <small className="soft">{x.data.occasion ? x.data.occasion + ', ' : ''}{showDate(x.data.date)}</small></span>
              <button type="button" className="icon plain-button" onClick={() => void job.run('', () => trash(x, 'Removed.', '/shagun'))}><Trash2 size={16} aria-hidden="true" /><span className="sr">Remove</span></button></li>)}</ul>
          </details></li>;
        })}</ul>
      </> : <p className="soft">Nothing yet. Before a function, look up a name here to see what you gave them and what they gave you.</p>}
    </div>
  );
}

/* ================= Warranty register ================= */
export function WarrantiesPage({ view }: { view: Overview }) {
  const list = live(view, 'warranty').sort((a, b) => (a.data.until || '9999').localeCompare(b.data.until || '9999'));
  const day = today();
  const active = list.filter((x) => !x.data.until || x.data.until >= day);
  const ended = list.filter((x) => x.data.until && x.data.until < day);
  const row = (x: ExtraOf<'warranty'>): ReactNode => {
    const n = warrantyLeft(x.data, day);
    return <li key={x.id}><a className="tool-row" href={'#/warranty/' + x.id} data-warranty={x.data.name}>
      <span className="badge c5"><ShieldCheck size={22} aria-hidden="true" /></span>
      <span className="text"><strong>{x.data.name}</strong><small>Bought {showDate(x.data.bought)}{x.data.shop ? ' at ' + x.data.shop : ''}</small>
        {n === null ? <small className="soft">No end date</small> : <small className={n < 0 ? 'soft' : n <= 30 ? 'warn-text' : ''} data-warranty-days={n}>{n < 0 ? `Ended ${showDate(x.data.until)}` : n === 0 ? 'Ends today' : `Ends in ${plural(n, 'day')} (${showDate(x.data.until)})`}</small>}</span>
      <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
  };
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Warranty register</h1><a className="button main" href="#/warranty/new" data-new-warranty><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="warranty" name="Warranty register" />
      {list.length ? <><ul className="tool-list">{active.map(row)}</ul>
        {ended.length ? <details className="wish-done"><summary>Warranty ended ({ended.length})</summary><ul className="tool-list">{ended.map(row)}</ul></details> : null}</>
        : <Empty icon={<ShieldCheck size={40} aria-hidden="true" />} title="Never miss a free repair" text="Add a fridge, phone, TV or AC with the date you bought it and when its warranty ends. A month before it ends, Home reminds you." to="#/warranty/new" button="Add the first one" />}
    </div>
  );
}

type WarDraft = { name: string; bought: string; until: string; shop: string; price: string; serial: string; service: string; note: string; entry: string; saveId: string };
export function WarrantyPage({ view, id }: { view: Overview; id: string }) {
  const item = id === 'new' ? null : live(view, 'warranty').find((x) => x.id === id);
  if (item === undefined) return <NotFound to="/warranty" name="Warranty register" />;
  return <WarrantyForm view={view} item={item} />;
}
function WarrantyForm({ view, item }: { view: Overview; item: ExtraOf<'warranty'> | null }) {
  const { currency } = view.settings;
  const w = item?.data;
  const draft = useDraft<WarDraft>(item ? 'warranty ' + item.id : 'new warranty', () => ({
    name: w?.name ?? '', bought: w?.bought ?? today(), until: w?.until ?? '', shop: w?.shop ?? '', price: w?.price ? plainMoney(w.price, currency) : '',
    serial: w?.serial ?? '', service: w?.service ?? '', note: w?.note ?? '', entry: w?.entry ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type what it is, such as Fridge.');
    if (d.until && d.until < d.bought) throw new RuleError('The warranty cannot end before the date you bought it.');
    const price = d.price.trim() ? need(readMoney(d.price, currency, true), 'Type the price as a number, or leave it empty.') : 0;
    const data: Warranty = { name: d.name.trim(), bought: d.bought || today(), until: d.until, shop: d.shop.trim(), price, serial: d.serial.trim(), service: d.service.trim(), note: d.note.trim(), entry: d.entry };
    const fields = { kind: 'warranty' as const, data };
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id: newId(), fields }]));
    draft.clear();
    say(item ? 'Saved.' : `${data.name} added.`, d.saveId);
    back('/warranty');
  });
  const n = w ? warrantyLeft(w) : null;
  /* the purchase entry, linked by choosing it here (the bill photo can be attached to that entry); the entry form is not changed */
  const near = useData(() => (d.bought ? listEntries(500, '', '', view.byId,{ from: addDays(d.bought, -30), to: addDays(d.bought, 30), kinds: ['expense'] }) : Promise.resolve(null)), [d.bought]);
  const picks = near?.entries ?? [];
  const label = (e: (typeof picks)[number]): string => `${showDate(e.date)} · ${e.payee || e.note || e.accounts.map((a) => view.byId.get(a)?.name).filter(Boolean).slice(0, 1).join('') || 'Spending'} · ${showMoney(sizeOf(e), currency)}`;
  return (
    <div className="tool-page">
      <p className="crumb"><a href="#/warranty">Warranty register</a></p>
      <h1 tabIndex={-1}>{item ? item.data.name : 'Add a warranty'}</h1>
      {n !== null ? <p className={n < 0 ? 'soft' : n <= 30 ? 'notice' : 'soft'}>{n < 0 ? `The warranty ended on ${showDate(w!.until)}.` : n === 0 ? 'The warranty ends today.' : `The warranty ends in ${plural(n, 'day')}, on ${showDate(w!.until)}.`}</p> : null}
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="What is it" name="warname" maxLength={80} placeholder="Such as Fridge" value={d.name} set={(name) => draft.set({ name })} />
          <When label="Bought on" name="warbought" value={d.bought} set={(bought) => draft.set({ bought })} />
          <When label="Warranty ends (optional)" name="waruntil" required={false} value={d.until} set={(until) => draft.set({ until })} />
        </div>
        <div className="row tight wrap quick-names" aria-label="Warranty length">{[[6, '6 months'], [12, '1 year'], [24, '2 years'], [36, '3 years'], [60, '5 years']].map(([m, l]) => <button key={m} type="button" data-war-months={m}
          aria-pressed={!!d.until && d.until === addMonths(d.bought || today(), m as number)} onClick={() => draft.set({ until: addMonths(d.bought || today(), m as number) })}>{l}</button>)}</div>
        <div className="grid">
          <Text label="Shop (optional)" name="warshop" maxLength={80} value={d.shop} set={(shop) => draft.set({ shop })} />
          <Money label="Price (optional)" name="warprice" currency={currency} value={d.price} set={(price) => draft.set({ price })} />
          <Text label="Serial number (optional)" name="warserial" maxLength={60} value={d.serial} set={(serial) => draft.set({ serial })} />
          <Text label="Service number or contact (optional)" name="warservice" maxLength={120} value={d.service} set={(service) => draft.set({ service })} />
        </div>
        <Field label="Purchase entry (optional)">{(fid) => <select id={fid} name="warentry" value={d.entry} onChange={(e) => draft.set({ entry: e.target.value })}>
          <option value="">None</option>
          {d.entry && !picks.some((e) => e.id === d.entry) ? <option value={d.entry}>The linked entry</option> : null}
          {picks.map((e) => <option key={e.id} value={e.id}>{label(e)}</option>)}</select>}</Field>
        {d.entry ? <p className="soft"><a href={'#/entry/' + d.entry} data-war-entry>Open the purchase entry</a>. Add the bill photo to that entry to keep it with the warranty.</p>
          : <p className="soft">Spending from a month around the date bought is listed. Linking it keeps the bill photo of that entry one tap away.</p>}
        <Text label="Note (optional)" name="warnote" maxLength={300} placeholder="Where the bill and warranty card are kept" value={d.note} set={(note) => draft.set({ note })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back('/warranty'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, 'Moved to Trash.', '/warranty'))} /> : null}
    </div>
  );
}

/* ================= House help ================= */
export function StaffListPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const list = live(view, 'staff');
  const month = monthOf(today());
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>House help</h1><a className="button main" href="#/staff/new" data-new-staff><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="staff" name="House help" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const m = staffMonth(x.data, month, currency);
        const due = staffDue(x.data, today(), currency);
        return <li key={x.id}><a className="tool-row" href={'#/staff/' + x.id} data-staff={x.data.name}>
          <span className="badge c4"><UserRound size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{x.data.name}</strong><small>{x.data.role ? x.data.role + ' · ' : ''}{plural(m.leaves, 'leave')} this month{m.advances ? ' · advance ' + showMoney(m.advances, currency) : ''}</small>
            {due ? <small className="warn-text">Salary for {monthName(due.month)} due</small> : null}</span>
          <Amount n={x.data.pay} currency={currency} /><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<UserRound size={40} aria-hidden="true" />} title="Maid, cook or driver" text="Add the monthly pay and the days off allowed. Mark leaves and advances, and NSBudget works out what to pay each month." to="#/staff/new" button="Add the first one" />}
    </div>
  );
}

export function StaffPage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <StaffForm view={view} item={null} />;
  const item = live(view, 'staff').find((x) => x.id === id);
  if (!item) return <NotFound to="/staff" name="House help" />;
  if (ask.get('edit')) return <StaffForm view={view} item={item} />;
  return <StaffMonth view={view} item={item} month={ask.get('month') ?? monthOf(today())} />;
}

function StaffMonth({ view, item, month }: { view: Overview; item: ExtraOf<'staff'>; month: string }) {
  const s = item.data;
  const { currency } = view.settings;
  const day = today();
  const job = useJob();
  const [adv, setAdv] = useState({ amount: '', note: '', spend: true });
  const m = staffMonth(s, month, currency);
  const on = working(s, month);
  const first = new Date(month + '-01T00:00:00').getDay();
  const go = (n: number): string => `#/staff/${item.id}?month=${addMonths(month + '-01', n).slice(0, 7)}`;
  const toggle = (d: string): void => void job.run('', () => edit(item, { leaves: s.leaves.includes(d) ? s.leaves.filter((x) => x !== d) : [...s.leaves, d].sort().slice(-1500) }, s.leaves.includes(d) ? `${showDate(d)}: came to work.` : `${showDate(d)}: on leave.`));
  const giveAdvance = (): void => void job.run('Saving…', async () => {
    const amt = need(readMoney(adv.amount, currency), 'Type the advance amount.');
    /* if this month is already paid, the advance counts for the next month that is not */
    let m = monthOf(day);
    while (s.paid.some((p) => p.m === m)) m = addMonths(m + '-01', 1).slice(0, 7);
    const when = m === monthOf(day) ? day : `${m}-01`;
    await edit(item, { advances: [...s.advances, { d: when, amt, note: adv.note.trim() }].slice(-500) }, `Advance of ${showMoney(amt, currency)} saved. It is taken off ${when === day ? "this month's pay" : `the pay for ${monthName(m)}`}.`);
    setAdv({ ...adv, amount: '', note: '' });
    if (adv.spend) location.hash = spendLink(amt, `advance to ${s.name}`, currency);
  });
  const pay = (open: boolean): void => void job.run('', async () => {
    await edit(item, { paid: [...s.paid.filter((p) => p.m !== month), { m: month, amt: m.owed }].slice(-240) }, open ? '' : 'Marked as paid.');
    if (open) location.hash = spendLink(m.owed, `${s.name} salary`, currency);
  });
  return (
    <div className="tool-page staff">
      <p className="crumb"><a href="#/staff">House help</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{s.name}</h1><a className="button" href={`#/staff/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <p className="soft">{s.role ? s.role + ', ' : ''}{showMoney(s.pay, currency)} a month, paid on day {s.payDay}. {s.offs ? `${plural(s.offs, 'day')} off allowed in a month.` : 'No days off allowed in the pay.'}</p>
      <div className="month-nav"><a className="button icon" href={go(-1)} aria-label="Earlier month" aria-disabled={month <= monthOf(s.start)} onClick={(e) => { if (month <= monthOf(s.start)) e.preventDefault(); }}><ChevronLeft size={20} aria-hidden="true" /></a><h2>{monthName(month)}</h2>
        <a className="button icon" href={go(1)} aria-label="Next month" aria-disabled={month >= monthOf(day)} onClick={(e) => { if (month >= monthOf(day)) e.preventDefault(); }}><ChevronRight size={20} aria-hidden="true" /></a></div>
      <p className="soft">Tap a day to mark a leave. Tap it again if they came.</p>
      <div className="reg-grid" role="grid" aria-label={`Leaves in ${monthName(month)}`}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => <span key={i} className="reg-week" aria-hidden="true">{w}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={'b' + i} />)}
        {Array.from({ length: daysIn(month) }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`;
          const off = s.leaves.includes(d);
          const future = d > day || d < s.start;
          return <button key={d} type="button" role="gridcell" className={'reg-day' + (off ? ' changed leave' : ' got') + (d === day ? ' today' : '')} disabled={future || !!job.busy} aria-pressed={off} data-leave={d}
            onClick={() => toggle(d)} aria-label={`${showDate(d)}: ${future ? 'not yet' : off ? 'on leave' : 'came'}`}><span className="n">{i + 1}</span><span className="q">{future ? '' : off ? 'L' : ''}</span></button>;
        })}
      </div>
      {!on && m.paid === null ? <p className="soft">Not working in {monthName(month)}.</p> : <section className="reg-bill" aria-labelledby="staff-h" data-staff-owed={m.owed}>
        <h2 id="staff-h">Salary for {monthName(month)}</h2>
        <dl className="between-list"><div><dt>Monthly pay</dt><dd>{showMoney(s.pay, currency)}</dd></div>
          <div><dt>Leaves</dt><dd>{m.leaves}{m.extra ? ` (${m.extra} more than allowed)` : ''}</dd></div>
          {m.cut ? <div><dt>Less for extra leaves</dt><dd>−{showMoney(m.cut, currency)}</dd></div> : null}
          {m.advances ? <div><dt>Less advances</dt><dd>−{showMoney(m.advances, currency)}</dd></div> : null}
          {m.carried ? <div><dt>Less advances from earlier months</dt><dd>−{showMoney(m.carried, currency)}</dd></div> : null}
          <div><dt>To pay</dt><dd><Amount n={m.owed} currency={currency} /></dd></div></dl>
        {m.paid !== null ? <p className="good" data-staff-paid><Check size={18} aria-hidden="true" /> Paid {showMoney(m.paid, currency)}. <button type="button" className="link" onClick={() => void job.run('', () => edit(item, { paid: s.paid.filter((p) => p.m !== month) }, 'Marked as not paid.'))}>Undo</button></p>
          : <div className="row"><button type="button" className="main" data-staff-pay onClick={() => pay(true)} disabled={!m.owed}>Pay salary: add as spending</button><button type="button" onClick={() => pay(false)}>Already paid</button></div>}
        <p className="soft">The cut for extra leaves is the monthly pay divided by the days in the month, rounded to the rupee. Change it by hand when you pay if you agreed something else.</p>
      </section>}
      {month === monthOf(day) ? <form className="tool-add" onSubmit={(e) => { e.preventDefault(); giveAdvance(); }}>
        <h2>Give an advance</h2>
        <div className="grid"><Money label="Amount" name="staffadv" currency={currency} value={adv.amount} set={(amount) => setAdv({ ...adv, amount })} />
          <Text label="Note (optional)" name="staffadvnote" maxLength={80} value={adv.note} set={(note) => setAdv({ ...adv, note })} /></div>
        <Tick name="staffadvspend" label="Also add it as spending" on={adv.spend} set={(spend) => setAdv({ ...adv, spend })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button disabled={!!job.busy}>Save the advance</button>
      </form> : <Problem text={job.problem} />}
    </div>
  );
}

type StaffDraft = { name: string; role: string; pay: string; payDay: string; offs: string; start: string; left: string; account: string; saveId: string };
function StaffForm({ view, item }: { view: Overview; item: ExtraOf<'staff'> | null }) {
  const { currency } = view.settings;
  const s = item?.data;
  const draft = useDraft<StaffDraft>(item ? 'staff ' + item.id : 'new staff', () => ({
    name: s?.name ?? '', role: s?.role ?? '', pay: s ? plainMoney(s.pay, currency) : '', payDay: String(s?.payDay ?? 1), offs: String(s?.offs ?? 2),
    start: s?.start ?? `${monthOf(today())}-01`, left: s?.left ?? '', account: s?.account ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name.');
    const pay = need(readMoney(d.pay, currency), 'Type the monthly pay.');
    const payDay = Number(d.payDay), offs = Number(d.offs);
    if (!Number.isInteger(payDay) || payDay < 1 || payDay > 31) throw new RuleError('Type a pay day from 1 to 31.');
    if (!Number.isInteger(offs) || offs < 0 || offs > 31) throw new RuleError('Type the days off allowed, from 0 to 31.');
    if (d.left && d.left < d.start) throw new RuleError('The last day cannot be before the first.');
    const data: Staff = { name: d.name.trim(), role: d.role.trim(), pay, payDay, offs, start: d.start || today(), left: d.left, leaves: s?.leaves ?? [], advances: s?.advances ?? [], paid: s?.paid ?? [], account: d.account };
    const fields = { kind: 'staff' as const, data };
    const id = item?.id ?? newId();
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id, fields }]));
    draft.clear();
    say(item ? 'Saved.' : `${data.name} added.`, d.saveId);
    if (item) back('/staff/' + id); else swap('/staff/' + id);
  });
  return (
    <div className="tool-page">
      <p className="crumb"><a href="#/staff">House help</a></p>
      <h1 tabIndex={-1}>{item ? 'Change ' + item.data.name : 'Add house help'}</h1>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="row tight wrap quick-names">{['Maid', 'Cook', 'Driver', 'Gardener', 'Guard', 'Nanny'].map((r) => <button key={r} type="button" aria-pressed={d.role === r} onClick={() => draft.set({ role: r })}>{r}</button>)}</div>
        <div className="grid">
          <Text label="Name" name="staffname" maxLength={60} value={d.name} set={(name) => draft.set({ name })} />
          <Text label="Work (optional)" name="staffrole" maxLength={40} value={d.role} set={(role) => draft.set({ role })} />
          <Money label="Monthly pay" name="staffpay" currency={currency} value={d.pay} set={(pay) => draft.set({ pay })} />
          <Text label="Pay day of the month" name="staffpayday" inputMode="numeric" maxLength={2} value={d.payDay} set={(payDay) => draft.set({ payDay })} />
          <Text label="Days off allowed in a month" name="staffoffs" inputMode="numeric" maxLength={2} value={d.offs} set={(offs) => draft.set({ offs })} help="Leaves above this are cut from the pay." />
          <When label="Working since" name="staffstart" value={d.start} set={(start) => draft.set({ start })} />
          {item ? <When label="Last working day (optional)" name="staffleft" required={false} value={d.left} set={(left) => draft.set({ left })} /> : null}
        </div>
        <Choose label="Category for the salary (optional)" name="staffaccount" value={d.account} set={(account) => draft.set({ account })} options={expenses(view)} empty="None" />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/staff/' + item.id : '/staff'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, 'Moved to Trash.', '/staff'))} /> : null}
    </div>
  );
}

/* ================= Rent register ================= */
export function RentListPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const list = live(view, 'tenant');
  const deposits = list.filter((x) => !x.data.end || x.data.end >= today()).reduce((t, x) => t + x.data.deposit, 0);
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Rent register</h1><a className="button main" href="#/rent/new" data-new-tenant><Plus size={18} aria-hidden="true" /> Add a tenant</a></div>
      <Off view={view} id="rent" name="Rent register" />
      {list.length ? <>
        {deposits ? <p className="soft" data-deposits={deposits}>Deposits you hold: {showMoney(deposits, currency)}</p> : null}
        <ul className="tool-list">{list.map((x) => {
          const due = rentDue(x.data);
          return <li key={x.id}><a className="tool-row" href={'#/rent/' + x.id} data-tenant={x.data.name}>
            <span className="badge c2"><House size={22} aria-hidden="true" /></span>
            <span className="text"><strong>{x.data.name}</strong><small>{x.data.place ? x.data.place + ' · ' : ''}{showMoney(x.data.rent, currency)} a month, due on day {x.data.dueDay}</small>
              {due.length ? <small className="warn-text" data-rent-due={due.length}>{plural(due.length, 'month')} due: {showMoney(x.data.rent * due.length, currency)}</small> : <small className="good">Up to date</small>}</span>
            <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
        })}</ul></>
        : <Empty icon={<House size={40} aria-hidden="true" />} title="Rent from your tenants" text="Add each tenant with the monthly rent, the rent day and the deposit. See which months are received and which are due." to="#/rent/new" button="Add your first tenant" />}
    </div>
  );
}

export function RentPage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <TenantForm view={view} item={null} />;
  const item = live(view, 'tenant').find((x) => x.id === id);
  if (!item) return <NotFound to="/rent" name="Rent register" />;
  if (ask.get('edit')) return <TenantForm view={view} item={item} />;
  return <TenantMonths view={view} item={item} />;
}

function TenantMonths({ view, item }: { view: Overview; item: ExtraOf<'tenant'> }) {
  const t = item.data;
  const { currency } = view.settings;
  const job = useJob();
  const day = today();
  const due = rentDue(t, day);
  const months: string[] = [];
  /* the last 12 months, and any older month still due */
  for (let m = monthOf(day), i = 0; i < 24 && m >= monthOf(t.start); i++, m = addMonths(m + '-01', -1).slice(0, 7)) if ((!t.end || monthOf(t.end) >= m) && (i < 12 || due.includes(m))) months.push(m);
  const received = (m: string, open: boolean): void => void job.run('', async () => {
    await edit(item, { paid: [...t.paid.filter((p) => p.m !== m), { m, amt: t.rent, d: day }].slice(-240) }, open ? '' : `Rent for ${monthName(m)} marked as received.`);
    if (open) location.hash = incomeLink(t.rent, `rent from ${t.name}`, currency);
  });
  return (
    <div className="tool-page rent">
      <p className="crumb"><a href="#/rent">Rent register</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{t.name}</h1><a className="button" href={`#/rent/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <p className="soft">{t.place ? t.place + '. ' : ''}{showMoney(t.rent, currency)} a month, due on day {t.dueDay}.{t.deposit ? ` Deposit held: ${showMoney(t.deposit, currency)}.` : ''}</p>
      {due.length ? <p className="notice" data-rent-owed={t.rent * due.length}>{plural(due.length, 'month')} not received yet: {showMoney(t.rent * due.length, currency)}.</p> : <p className="good"><Check size={18} aria-hidden="true" /> All rent received.</p>}
      <ul className="tool-list rent-months">{months.map((m) => {
        const p = t.paid.find((x) => x.m === m);
        const isDue = due.includes(m);
        return <li key={m} className="tool-row static" data-rent-month={m}>
          <span className="text"><strong>{monthName(m)}</strong><small>{p ? `Received ${showMoney(p.amt, currency)} on ${showDate(p.d)}` : isDue ? 'Due' : 'Not due yet'}</small></span>
          {p ? <button type="button" className="link" onClick={() => void job.run('', () => edit(item, { paid: t.paid.filter((x) => x.m !== m) }, `${monthName(m)}: marked as not received.`))}>Undo</button>
            : isDue ? <span className="row tight"><button type="button" className="main" data-rent-got={m} onClick={() => received(m, true)}>Received: add as income</button>
              <button type="button" data-rent-mark={m} onClick={() => received(m, false)}>Already added</button></span> : null}
        </li>;
      })}</ul>
      <Problem text={job.problem} />
    </div>
  );
}

type TenantDraft = { name: string; place: string; rent: string; deposit: string; dueDay: string; start: string; end: string; account: string; note: string; saveId: string };
function TenantForm({ view, item }: { view: Overview; item: ExtraOf<'tenant'> | null }) {
  const { currency } = view.settings;
  const t = item?.data;
  const draft = useDraft<TenantDraft>(item ? 'tenant ' + item.id : 'new tenant', () => ({
    name: t?.name ?? '', place: t?.place ?? '', rent: t ? plainMoney(t.rent, currency) : '', deposit: t?.deposit ? plainMoney(t.deposit, currency) : '', dueDay: String(t?.dueDay ?? 5),
    start: t?.start ?? `${monthOf(today())}-01`, end: t?.end ?? '', account: t?.account ?? '', note: t?.note ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError("Type the tenant's name.");
    const rent = need(readMoney(d.rent, currency), 'Type the monthly rent.');
    const deposit = d.deposit.trim() ? need(readMoney(d.deposit, currency, true), 'Type the deposit as a number, or leave it empty.') : 0;
    const dueDay = Number(d.dueDay);
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) throw new RuleError('Type a rent day from 1 to 31.');
    if (d.end && d.end < d.start) throw new RuleError('The tenancy cannot end before it starts.');
    const data: Tenant = { name: d.name.trim(), place: d.place.trim(), rent, deposit, dueDay, start: d.start || today(), end: d.end, paid: t?.paid ?? [], account: d.account, note: d.note.trim() };
    const fields = { kind: 'tenant' as const, data };
    const id = item?.id ?? newId();
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id, fields }]));
    draft.clear();
    say(item ? 'Saved.' : `${data.name} added.`, d.saveId);
    if (item) back('/rent/' + id); else swap('/rent/' + id);
  });
  return (
    <div className="tool-page">
      <p className="crumb"><a href="#/rent">Rent register</a></p>
      <h1 tabIndex={-1}>{item ? 'Change ' + item.data.name : 'Add a tenant'}</h1>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Tenant's name" name="tenname" maxLength={80} value={d.name} set={(name) => draft.set({ name })} />
          <Text label="Flat, shop or room (optional)" name="tenplace" maxLength={80} value={d.place} set={(place) => draft.set({ place })} />
          <Money label="Monthly rent" name="tenrent" currency={currency} value={d.rent} set={(rent) => draft.set({ rent })} />
          <Text label="Rent day of the month" name="tendueday" inputMode="numeric" maxLength={2} value={d.dueDay} set={(dueDay) => draft.set({ dueDay })} />
          <Money label="Deposit held (optional)" name="tendeposit" currency={currency} value={d.deposit} set={(deposit) => draft.set({ deposit })} />
          <When label="Rent starts" name="tenstart" value={d.start} set={(start) => draft.set({ start })} />
          {item ? <When label="Tenancy ended (optional)" name="tenend" required={false} value={d.end} set={(end) => draft.set({ end })} /> : null}
        </div>
        <Choose label="Income category (optional)" name="tenaccount" value={d.account} set={(account) => draft.set({ account })} options={incomes(view)} empty="None" />
        <Text label="Note (optional)" name="tennote" maxLength={300} placeholder="Agreement end date, meter reading" value={d.note} set={(note) => draft.set({ note })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/rent/' + item.id : '/rent'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, 'Moved to Trash.', '/rent'))} /> : null}
    </div>
  );
}

/* ================= Vehicle log ================= */
const KIND_NAMES: Record<Vehicle['kind'], string> = { car: 'Car', bike: 'Motorbike', scooter: 'Scooter', other: 'Other' };
const WHAT_NAMES: Record<VehicleLog['what'], string> = { fuel: 'Fuel', service: 'Service', other: 'Other' };

export function VehiclesPage({ view }: { view: Overview }) {
  const list = live(view, 'vehicle');
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Vehicle log</h1><a className="button main" href="#/vehicle/new" data-new-vehicle><Plus size={18} aria-hidden="true" /> Add a vehicle</a></div>
      <Off view={view} id="vehicle" name="Vehicle log" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const mi = mileage(x.data);
        const s = serviceDue(x.data);
        return <li key={x.id}><a className="tool-row" href={'#/vehicle/' + x.id} data-vehicle={x.data.name}>
          <span className="badge c7"><Car size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{x.data.name}</strong><small>{KIND_NAMES[x.data.kind]}{x.data.number ? ' · ' + x.data.number : ''}{mi ? ` · ${mi} km a litre` : ''}</small>
            {s ? <small className={(s.km !== null && s.km <= 300) || (s.days !== null && s.days <= 15) ? 'warn-text' : ''}>{serviceText(s)}</small> : null}</span>
          <ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<Car size={40} aria-hidden="true" />} title="Fuel, mileage and service" text="Add your car or bike. Write down fuel and service with the km reading, and see your mileage and when the next service is due." to="#/vehicle/new" button="Add your vehicle" />}
    </div>
  );
}
function serviceText(s: { km: number | null; days: number | null }): string {
  const parts = [s.km !== null ? (s.km <= 0 ? `${-s.km} km past the service` : `${s.km} km`) : '', s.days !== null ? (s.days < 0 ? `${-s.days} days late` : `${plural(s.days, 'day')}`) : ''].filter(Boolean);
  return 'Next service: ' + parts.join(' or ');
}

export function VehiclePage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <VehicleForm view={view} item={null} />;
  const item = live(view, 'vehicle').find((x) => x.id === id);
  if (!item) return <NotFound to="/vehicle" name="Vehicle log" />;
  if (ask.get('edit')) return <VehicleForm view={view} item={item} />;
  return <VehicleLogs view={view} item={item} />;
}

function VehicleLogs({ view, item }: { view: Overview; item: ExtraOf<'vehicle'> }) {
  const v = item.data;
  const { currency } = view.settings;
  const job = useJob();
  const lastKm = v.logs.reduce((m, l) => Math.max(m, l.km), 0);
  const [d, setD] = useState({ what: 'fuel' as VehicleLog['what'], date: today(), km: '', litres: '', amount: '', note: '', spend: true });
  const mi = mileage(v);
  const s = serviceDue(v);
  const year = today().slice(0, 4);
  const spentYear = v.logs.filter((l) => l.d.startsWith(year)).reduce((t, l) => t + l.amt, 0);
  const save = (): void => void job.run('Saving…', async () => {
    const km = d.km.trim() ? Number(d.km.replace(/,/g, '')) : 0;
    if (!Number.isInteger(km) || km < 0 || km > 9_999_999) throw new RuleError('Type the km reading as a whole number, or leave it empty.');
    if (d.litres.trim() && !isQty(d.litres.trim())) throw new RuleError('Type the litres as a number, such as 30 or 12.5.');
    const amt = d.amount.trim() ? need(readMoney(d.amount, currency, true), 'Type the amount as a number, or leave it empty.') : 0;
    if (!amt && !km) throw new RuleError('Type the km reading or the amount.');
    const log: VehicleLog = { d: d.date || today(), what: d.what, km, litres: d.what === 'fuel' ? d.litres.trim() : '', amt, note: d.what === 'fuel' ? '' : d.note.trim() };
    await edit(item, { logs: [...v.logs, log].sort((a, b) => a.d.localeCompare(b.d)).slice(-2000) }, `${WHAT_NAMES[d.what]} saved.`);
    setD({ ...d, km: '', litres: '', amount: '', note: '' });
    if (amt && d.spend) location.hash = spendLink(amt, `${d.what === 'fuel' ? 'fuel' : d.what === 'service' ? 'service' : (log.note || 'vehicle')} for ${v.name}`, currency);
  });
  const shown = [...v.logs].map((l, i) => ({ l, i })).sort((a, b) => b.l.d.localeCompare(a.l.d) || b.l.km - a.l.km).slice(0, 50);
  return (
    <div className="tool-page vehicle">
      <p className="crumb"><a href="#/vehicle">Vehicle log</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{v.name}</h1><a className="button" href={`#/vehicle/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <dl className="between-list" data-vehicle-stats>
        <div><dt>Mileage</dt><dd data-mileage={mi ?? ''}>{mi ? `${mi} km a litre` : 'After two fuel fills with km and litres'}</dd></div>
        {lastKm ? <div><dt>Last km reading</dt><dd>{lastKm.toLocaleString('en-IN')}</dd></div> : null}
        <div><dt>Spent in {year}</dt><dd><Amount n={spentYear} currency={currency} /></dd></div>
        {s ? <div><dt>Next service</dt><dd>{serviceText(s).replace('Next service: ', '')}</dd></div> : null}
      </dl>
      <form className="tool-add" onSubmit={(e) => { e.preventDefault(); save(); }} data-vehicle-form>
        <div className="chips" role="group" aria-label="What">{(['fuel', 'service', 'other'] as const).map((w) => <label key={w}><input type="radio" name="vlogwhat" checked={d.what === w} onChange={() => setD({ ...d, what: w })} /><span>{WHAT_NAMES[w]}</span></label>)}</div>
        <div className="grid">
          <When label="Date" name="vlogdate" value={d.date} set={(date) => setD({ ...d, date })} />
          <Text label="Km reading" name="vlogkm" inputMode="numeric" maxLength={9} placeholder={lastKm ? String(lastKm) : ''} value={d.km} set={(km) => setD({ ...d, km })} />
          {d.what === 'fuel' ? <Text label="Litres (fill the tank full)" name="vloglitres" inputMode="decimal" maxLength={8} value={d.litres} set={(litres) => setD({ ...d, litres })} /> : null}
          <Money label="Amount" name="vlogamount" currency={currency} value={d.amount} set={(amount) => setD({ ...d, amount })} />
        </div>
        {d.what !== 'fuel' ? <Text label="Note (optional)" name="vlognote" maxLength={80} placeholder={d.what === 'service' ? 'Oil change, brake pads' : 'Tyres, insurance, wash'} value={d.note} set={(note) => setD({ ...d, note })} /> : null}
        <Tick name="vlogspend" label="Also add it as spending" on={d.spend} set={(spend) => setD({ ...d, spend })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Save</button>
      </form>
      {shown.length ? <><h2>Log</h2><ul className="plain vlog-list">{shown.map(({ l, i }) => <li key={i} className="between" data-vlog={l.what}>
        <span><strong>{WHAT_NAMES[l.what]}</strong> <small className="soft">{showDate(l.d)}{l.km ? ` · ${l.km.toLocaleString('en-IN')} km` : ''}{l.litres ? ` · ${l.litres} L` : ''}{l.note ? ' · ' + l.note : ''}</small></span>
        <span className="row tight">{l.amt ? showMoney(l.amt, currency) : ''}<button type="button" className="icon plain-button" onClick={() => void job.run('', () => edit(item, { logs: v.logs.filter((_, k) => k !== i) }, 'Removed.'))}><Trash2 size={16} aria-hidden="true" /><span className="sr">Remove</span></button></span></li>)}</ul></> : null}
    </div>
  );
}

type VehDraft = { name: string; kind: Vehicle['kind']; number: string; serviceKm: string; serviceMonths: string; account: string; saveId: string };
function VehicleForm({ view, item }: { view: Overview; item: ExtraOf<'vehicle'> | null }) {
  const v = item?.data;
  const draft = useDraft<VehDraft>(item ? 'vehicle ' + item.id : 'new vehicle', () => ({
    name: v?.name ?? '', kind: v?.kind ?? 'bike', number: v?.number ?? '', serviceKm: v ? String(v.serviceKm || '') : '3000', serviceMonths: v ? String(v.serviceMonths || '') : '6', account: v?.account ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name, such as Activa or Swift.');
    const serviceKm = d.serviceKm.trim() ? Number(d.serviceKm) : 0, serviceMonths = d.serviceMonths.trim() ? Number(d.serviceMonths) : 0;
    if (!Number.isInteger(serviceKm) || serviceKm < 0 || serviceKm > 100_000) throw new RuleError('Type the service km as a whole number, or leave it empty.');
    if (!Number.isInteger(serviceMonths) || serviceMonths < 0 || serviceMonths > 60) throw new RuleError('Type the service months from 0 to 60, or leave it empty.');
    const data: Vehicle = { name: d.name.trim(), kind: d.kind, number: d.number.trim().toUpperCase(), serviceKm, serviceMonths, logs: v?.logs ?? [], account: d.account };
    const fields = { kind: 'vehicle' as const, data };
    const id = item?.id ?? newId();
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id, fields }]));
    draft.clear();
    say(item ? 'Saved.' : `${data.name} added.`, d.saveId);
    if (item) back('/vehicle/' + id); else swap('/vehicle/' + id);
  });
  return (
    <div className="tool-page">
      <p className="crumb"><a href="#/vehicle">Vehicle log</a></p>
      <h1 tabIndex={-1}>{item ? 'Change ' + item.data.name : 'Add a vehicle'}</h1>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Name" name="vehname" maxLength={60} placeholder="Such as Activa" value={d.name} set={(name) => draft.set({ name })} />
          <Field label="Type">{(fid) => <select id={fid} name="vehkind" value={d.kind} onChange={(e) => draft.set({ kind: e.target.value as Vehicle['kind'] })}>{VEHICLE_KINDS.map((k) => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}</select>}</Field>
          <Text label="Number plate (optional)" name="vehnumber" maxLength={20} value={d.number} set={(number) => draft.set({ number })} />
          <Text label="Service every (km)" name="vehservicekm" inputMode="numeric" maxLength={6} value={d.serviceKm} set={(serviceKm) => draft.set({ serviceKm })} />
          <Text label="or every (months)" name="vehservicemonths" inputMode="numeric" maxLength={2} value={d.serviceMonths} set={(serviceMonths) => draft.set({ serviceMonths })} help="Whichever comes first. Leave both empty for no service reminder." />
        </div>
        <Choose label="Category for fuel and service (optional)" name="vehaccount" value={d.account} set={(account) => draft.set({ account })} options={expenses(view)} empty="None" />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/vehicle/' + item.id : '/vehicle'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, 'Moved to Trash.', '/vehicle'))} /> : null}
    </div>
  );
}

/* ================= Pocket money ================= */
export function PocketListPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const list = live(view, 'pocket');
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Pocket money</h1><a className="button main" href="#/pocket/new" data-new-pocket><Plus size={18} aria-hidden="true" /> Add a child</a></div>
      <Off view={view} id="pocket" name="Pocket money" />
      {list.length ? <ul className="tool-list">{list.map((x) => <li key={x.id}><a className="tool-row" href={'#/pocket/' + x.id} data-pocket={x.data.name}>
        <span className="badge c8"><Baby size={22} aria-hidden="true" /></span>
        <span className="text"><strong>{x.data.name}</strong><small>{x.data.allowance ? `${showMoney(x.data.allowance, currency)} every ${x.data.every}` : 'No fixed pocket money'}</small>
          {pocketDue(x.data) ? <small className="warn-text">Pocket money day</small> : null}</span>
        <Amount n={pocketBalance(x.data)} currency={currency} /><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>)}</ul>
        : <Empty icon={<Baby size={40} aria-hidden="true" />} title="Teach saving early" text="A little account for each child, with their weekly or monthly pocket money. Write down what they spend and see what they save. It never changes your own accounts." to="#/pocket/new" button="Add a child" />}
    </div>
  );
}

export function PocketPage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <PocketForm view={view} item={null} />;
  const item = live(view, 'pocket').find((x) => x.id === id);
  if (!item) return <NotFound to="/pocket" name="Pocket money" />;
  if (ask.get('edit')) return <PocketForm view={view} item={item} />;
  return <PocketMoves view={view} item={item} />;
}

/* Only 2000 lines are kept. The oldest are added into one line, so the balance stays the same. */
export function trimMoves(moves: Pocket['moves']): Pocket['moves'] {
  if (moves.length <= 2000) return moves;
  const old = moves.slice(0, moves.length - 1999), rest = moves.slice(-1999);
  const sum = old.reduce((t, m) => t + m.amt, 0);
  return sum ? [{ d: old[old.length - 1]!.d, amt: sum, note: 'Earlier' }, ...rest] : rest;
}

function PocketMoves({ view, item }: { view: Overview; item: ExtraOf<'pocket'> }) {
  const p = item.data;
  const { currency } = view.settings;
  const job = useJob();
  const [d, setD] = useState({ dir: 'spent' as 'spent' | 'got', amount: '', note: '' });
  const balance = pocketBalance(p);
  const due = pocketDue(p);
  const move = (amt: number, note: string, text: string): Promise<void> => edit(item, { moves: trimMoves([...p.moves, { d: today(), amt, note }]) }, text);
  const save = (): void => void job.run('Saving…', async () => {
    const amt = need(readMoney(d.amount, currency), 'Type the amount.');
    if (d.dir === 'spent' && amt > balance) throw new RuleError(`${p.name} has only ${showMoney(balance, currency)}.`);
    await move(d.dir === 'spent' ? -amt : amt, d.note.trim(), d.dir === 'spent' ? `Spent ${showMoney(amt, currency)}.` : `Added ${showMoney(amt, currency)}.`);
    setD({ ...d, amount: '', note: '' });
  });
  const shown = p.moves.map((m, i) => ({ m, i })).reverse().slice(0, 60);
  const saved30 = p.moves.filter((m) => daysBetween(m.d, today()) <= 30).reduce((t, m) => t + m.amt, 0);
  return (
    <div className="tool-page pocket">
      <p className="crumb"><a href="#/pocket">Pocket money</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{p.name}</h1><a className="button" href={`#/pocket/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <p className="cash-total" data-pocket-balance={balance}><span>Has</span><strong>{showMoney(balance, currency)}</strong><small>{saved30 > 0 ? `${showMoney(saved30, currency)} saved in the last 30 days` : ''}</small></p>
      {p.allowance ? <div className={due ? 'notice' : ''}><p>{due ? `Pocket money day: ${showMoney(p.allowance, currency)}.` : `${showMoney(p.allowance, currency)} every ${p.every}.`}</p>
        <button type="button" className={due ? 'main' : ''} data-pocket-give disabled={!!job.busy} onClick={() => void job.run('', () => move(p.allowance, POCKET_NOTE, `${showMoney(p.allowance, currency)} given.`))}><Plus size={18} aria-hidden="true" /> Give pocket money</button></div> : null}
      <form className="tool-add" onSubmit={(e) => { e.preventDefault(); save(); }} data-pocket-form>
        <div className="chips" role="group" aria-label="Money out or in">{([['spent', 'Spent'], ['got', 'Got money (gift, prize)']] as const).map(([v, l]) => <label key={v}><input type="radio" name="pocketdir" checked={d.dir === v} onChange={() => setD({ ...d, dir: v })} /><span>{l}</span></label>)}</div>
        <div className="grid"><Money label="Amount" name="pocketamount" currency={currency} value={d.amount} set={(amount) => setD({ ...d, amount })} />
          <Text label="On what (optional)" name="pocketnote" maxLength={80} placeholder={d.dir === 'spent' ? 'Such as a toy' : 'Such as from Nani'} value={d.note} set={(note) => setD({ ...d, note })} /></div>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button className="main" disabled={!!job.busy}>{d.dir === 'spent' ? <Minus size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />} Save</button>
      </form>
      <p className="soft">Pocket money is a little account kept only inside this tool. It never changes your own accounts; add your own spending as usual.</p>
      {shown.length ? <><h2>History</h2><ul className="plain vlog-list">{shown.map(({ m, i }) => <li key={i} className="between" data-pocket-move={m.amt}>
        <span>{m.note || (m.amt > 0 ? 'Got' : 'Spent')} <small className="soft">{showDate(m.d)}</small></span>
        <span className="row tight"><span className={m.amt > 0 ? 'good' : ''}>{m.amt > 0 ? '+' : '−'}{showMoney(Math.abs(m.amt), currency)}</span>
          <button type="button" className="icon plain-button" onClick={() => void job.run('', () => edit(item, { moves: p.moves.filter((_, k) => k !== i) }, 'Removed.'))}><Trash2 size={16} aria-hidden="true" /><span className="sr">Remove</span></button></span></li>)}</ul></> : null}
    </div>
  );
}

type PocketDraft = { name: string; allowance: string; every: Pocket['every']; start: string; saveId: string };
function PocketForm({ view, item }: { view: Overview; item: ExtraOf<'pocket'> | null }) {
  const { currency } = view.settings;
  const p = item?.data;
  const draft = useDraft<PocketDraft>(item ? 'pocket ' + item.id : 'new pocket', () => ({
    name: p?.name ?? '', allowance: p?.allowance ? plainMoney(p.allowance, currency) : '', every: p?.every ?? 'week', start: p?.start ?? today(), saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError("Type the child's name.");
    const allowance = d.allowance.trim() ? need(readMoney(d.allowance, currency, true), 'Type the pocket money as a number, or leave it empty.') : 0;
    const data: Pocket = { name: d.name.trim(), allowance, every: d.every, start: d.start || today(), moves: p?.moves ?? [] };
    const fields = { kind: 'pocket' as const, data };
    const id = item?.id ?? newId();
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id, fields }]));
    draft.clear();
    say(item ? 'Saved.' : `${data.name} added.`, d.saveId);
    if (item) back('/pocket/' + id); else swap('/pocket/' + id);
  });
  return (
    <div className="tool-page">
      <p className="crumb"><a href="#/pocket">Pocket money</a></p>
      <h1 tabIndex={-1}>{item ? 'Change ' + item.data.name : 'Add a child'}</h1>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Name" name="pocketname" maxLength={40} value={d.name} set={(name) => draft.set({ name })} />
          <Money label="Pocket money (optional)" name="pocketallow" currency={currency} value={d.allowance} set={(allowance) => draft.set({ allowance })} />
          <Field label="Given every">{(fid) => <select id={fid} name="pocketevery" value={d.every} onChange={(e) => draft.set({ every: e.target.value as Pocket['every'] })}><option value="week">Week</option><option value="month">Month</option></select>}</Field>
          <When label="First pocket money day" name="pocketstart" value={d.start} set={(start) => draft.set({ start })} />
        </div>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <Save busy={job.busy} cancel={() => { draft.clear(); back(item ? '/pocket/' + item.id : '/pocket'); }} />
      </form>
      {item ? <TrashButton run={() => void job.run('', () => trash(item, 'Moved to Trash.', '/pocket'))} /> : null}
    </div>
  );
}

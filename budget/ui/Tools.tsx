/* Optional tools (owner 22 Dec 2026): Daily register, Cash counter, Insurance register and Wishlist. Each is turned on in
   Settings › Optional features. They never hold money: a bill, premium or purchase becomes money only when the person adds it
   as an entry (the button opens a new entry already filled in, to check and save). */
import { useState, type ReactNode } from 'react';
import { Banknote, CalendarClock, Check, ChevronLeft, ChevronRight, Heart, Milk, Pencil, Plus, Trash2, Umbrella, X } from 'lucide-react';
import { apply, newId } from '../core/db';
import { addDays, addMonths, isQty, POLICY_TYPES, type ExtraOf, type Policy, type Register, type Wish } from '../core/extras';
import { groupOf, RuleError } from '../core/model';
import { plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import type { Overview } from '../core/read';
import { Amount, back, Busy, Choose, Field, Money, Problem, saved, say, swap, Text, useDraft, useJob, When } from './kit';
import { toolOn } from './optional';

type Reg = ExtraOf<'register'>; type Pol = ExtraOf<'policy'>; type Wi = ExtraOf<'wish'>;
const live = <K extends 'register' | 'policy' | 'wish'>(view: Overview, kind: K) => view.extras.filter((x): x is ExtraOf<K> => x.kind === kind && x.state === 'live');
const spendLink = (amount: number, name: string, currency: string): string => '#/new?say=' + encodeURIComponent(`spent ${plainMoney(amount, currency).replace(/,/g, '')} on ${name}`);
const monthOf = (d: string): string => d.slice(0, 7);
const monthName = (m: string): string => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const categories = (view: Overview) => view.accounts.filter((a) => a.state === 'live' && groupOf(a.type) === 'expense');

type Mine = Reg | Pol | Wi;
async function edit<T extends Mine>(item: T, data: Partial<T['data']>, text: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.edit', id: item.id, rev: item.rev, fields: { kind: item.kind, data: { ...item.data, ...data } } as never }]));
  if (text) say(text, batch);
}
async function trash(item: { id: string; rev: string }, text: string, to: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.trash', id: item.id, rev: item.rev }]));
  say(text, batch);
  back(to);
}

/* ================= Daily register ================= */
/* quantities as thousandths, so 1.5 litres adds up exactly */
const milli = (q: string): number => Math.round(Number(q) * 1000);
const showQty = (m: number): string => String(Math.round(m) / 1000);
export function qtyOn(r: Register, d: string): number {
  if (d < r.start) return 0;
  const mark = r.marks.find((x) => x.d === d);
  if (mark) return milli(mark.q);
  return r.days.includes(String(new Date(d + 'T00:00:00').getDay())) ? milli(r.qty) : 0;
}
export function monthBill(r: Register, month: string, upTo = today()): { qty: number; amount: number; days: number } {
  let qty = 0, days = 0;
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  for (let i = 1; i <= last; i++) {
    const d = `${month}-${String(i).padStart(2, '0')}`;
    if (d > upTo) break;
    const q = qtyOn(r, d);
    if (q) { qty += q; days++; }
  }
  return { qty, amount: Math.round((qty * r.rate) / 1000), days };
}
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function RegistersPage({ view }: { view: Overview }) {
  const list = live(view, 'register');
  const { currency } = view.settings;
  const day = today();
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Daily register</h1><a className="button main" href="#/register/new" data-new-register><Plus size={18} aria-hidden="true" /> Add</a></div>
      <Off view={view} id="register" name="Daily register" />
      {list.length ? <ul className="tool-list">{list.map((x) => {
        const m = monthBill(x.data, monthOf(day));
        const q = qtyOn(x.data, day);
        return <li key={x.id}><a className="tool-row" href={'#/register/' + x.id} data-register={x.data.name}>
          <span className="badge c6"><Milk size={22} aria-hidden="true" /></span>
          <span className="text"><strong>{x.data.name}</strong><small>Today: {q ? `${showQty(q)} ${x.data.unit}` : 'not delivered'} · This month: {showQty(m.qty)} {x.data.unit}</small></span>
          <Amount n={m.amount} currency={currency} /><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
      })}</ul> : <Empty icon={<Milk size={40} aria-hidden="true" />} title="Milk, newspaper, tiffin and more"
        text="Add something that comes most days. NSBudget counts it every day by itself; you only change the days it did not come or came more. At the end of the month the bill is ready."
        to="#/register/new" button="Add the first one" />}
    </div>
  );
}

export function RegisterPage({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  if (id === 'new') return <RegisterForm view={view} item={null} />;
  const item = live(view, 'register').find((x) => x.id === id);
  if (!item) return <><h1 tabIndex={-1}>Not found</h1><p>It may be in Trash.</p><a className="button" href="#/register">Open Daily register</a></>;
  if (ask.get('edit')) return <RegisterForm view={view} item={item} />;
  return <RegisterMonth view={view} item={item} month={ask.get('month') ?? monthOf(today())} />;
}

function RegisterMonth({ view, item, month }: { view: Overview; item: Reg; month: string }) {
  const r = item.data;
  const { currency } = view.settings;
  const day = today();
  const [pick, setPick] = useState(month === monthOf(day) ? day : `${month}-01`);
  const [other, setOther] = useState('');
  const job = useJob();
  const bill = monthBill(r, month);
  const first = new Date(month + '-01T00:00:00').getDay();
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const paid = r.paid.includes(month);
  const usual = milli(r.qty);
  const setDay = (q: string | null, text: string): void => void job.run('', async () => {
    const marks = r.marks.filter((x) => x.d !== pick);
    const plain = r.days.includes(String(new Date(pick + 'T00:00:00').getDay())) ? r.qty : '0';
    if (q !== null && milli(q) !== milli(plain)) marks.push({ d: pick, q });
    marks.sort((a, b) => a.d.localeCompare(b.d));
    await edit(item, { marks: marks.slice(-1500) }, text);
  });
  const go = (n: number): string => `#/register/${item.id}?month=${addMonths(month + '-01', n).slice(0, 7)}`;
  const choices: [string, string][] = [['0', 'Did not come'], ...['0.5', '1', '1.5', '2', '3'].filter((q) => q !== r.qty).map((q): [string, string] => [q, `${q} ${r.unit}`])];
  const picked = qtyOn(r, pick);
  return (
    <div className="tool-page register">
      <p className="crumb"><a href="#/register">Daily register</a></p>
      <div className="head-row"><h1 tabIndex={-1}>{r.name}</h1><a className="button" href={`#/register/${item.id}?edit=1`}><Pencil size={18} aria-hidden="true" /> Change</a></div>
      <p className="soft">Usually {r.qty} {r.unit} on {r.days.length === 7 ? 'every day' : r.days.split('').map((d) => WEEK[Number(d)]).join(', ')}, at {showMoney(r.rate, currency)} a {r.unit}.</p>
      <div className="month-nav"><a className="button icon" href={go(-1)} aria-label="Earlier month"><ChevronLeft size={20} aria-hidden="true" /></a><h2>{monthName(month)}</h2>
        <a className="button icon" href={go(1)} aria-label="Next month" aria-disabled={month >= monthOf(day)} onClick={(e) => { if (month >= monthOf(day)) e.preventDefault(); }}><ChevronRight size={20} aria-hidden="true" /></a></div>
      <div className="reg-grid" role="grid" aria-label={`Days of ${monthName(month)}`}>
        {WEEK.map((w) => <span key={w} className="reg-week" aria-hidden="true">{w[0]}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={'b' + i} />)}
        {Array.from({ length: last }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`;
          const q = qtyOn(r, d);
          const future = d > day || d < r.start;
          const changed = r.marks.some((x) => x.d === d);
          return <button key={d} type="button" role="gridcell" className={'reg-day' + (q ? ' got' : '') + (changed ? ' changed' : '') + (d === pick ? ' pick' : '') + (d === day ? ' today' : '')}
            disabled={future} aria-pressed={d === pick} data-day={d} onClick={() => setPick(d)}
            aria-label={`${showDate(d)}: ${future ? 'not yet' : q ? showQty(q) + ' ' + r.unit : 'not delivered'}`}>
            <span className="n">{i + 1}</span><span className="q">{future ? '' : q ? showQty(q) : '–'}</span></button>;
        })}
      </div>
      <section className="reg-pick" aria-label="Change the chosen day" data-pick={pick}>
        <p><strong>{showDate(pick)}</strong>: {picked ? `${showQty(picked)} ${r.unit}` : 'not delivered'}{r.marks.some((x) => x.d === pick) ? ' (changed)' : ''}</p>
        <div className="row tight wrap">{choices.map(([q, label]) => <button key={q} type="button" disabled={!!job.busy} data-set-qty={q} onClick={() => setDay(q, `${showDate(pick)}: ${label}.`)}>{label}</button>)}
          {r.marks.some((x) => x.d === pick) ? <button type="button" disabled={!!job.busy} data-set-usual onClick={() => setDay(null, `${showDate(pick)}: back to usual.`)}>Usual ({r.qty})</button> : null}</div>
        <form className="row tight" onSubmit={(e) => { e.preventDefault(); if (!isQty(other.trim())) { job.setProblem(`Type a number such as 2 or 0.75.`); return; } setDay(other.trim(), `${showDate(pick)}: ${other.trim()} ${r.unit}.`); setOther(''); }}>
          <input name="otherqty" inputMode="decimal" aria-label={`Other quantity in ${r.unit}`} placeholder="Other" value={other} onChange={(e) => setOther(e.target.value)} maxLength={8} />
          <button type="submit" disabled={!!job.busy}>Set</button></form>
        <Problem text={job.problem} />
      </section>
      <section className="reg-bill" aria-labelledby="reg-bill-h" data-bill={bill.amount}>
        <h2 id="reg-bill-h">Bill for {monthName(month)}{month === monthOf(day) ? ' so far' : ''}</h2>
        <dl className="between-list"><div><dt>Days</dt><dd>{bill.days}</dd></div><div><dt>Total</dt><dd>{showQty(bill.qty)} {r.unit}</dd></div>
          <div><dt>Amount</dt><dd><Amount n={bill.amount} currency={currency} /></dd></div></dl>
        {paid ? <p className="good" data-paid><Check size={18} aria-hidden="true" /> Marked as paid. <button type="button" className="link" onClick={() => void job.run('', () => edit(item, { paid: r.paid.filter((m) => m !== month) }, 'Marked as not paid.'))}>Undo</button></p>
          : <div className="row"><a className="button main" href={spendLink(bill.amount, r.name, currency)} data-reg-pay onClick={() => void edit(item, { paid: [...r.paid, month].slice(-240) }, '')}>Add as spending and mark paid</a>
            <button type="button" onClick={() => void job.run('', () => edit(item, { paid: [...r.paid, month].slice(-240) }, 'Marked as paid.'))}>Already paid</button></div>}
        {usual && !bill.amount && month === monthOf(day) ? <p className="soft">Nothing counted yet this month.</p> : null}
      </section>
    </div>
  );
}

type RegDraft = { name: string; unit: string; qty: string; rate: string; start: string; days: string; account: string; saveId: string };
function RegisterForm({ view, item }: { view: Overview; item: Reg | null }) {
  const { currency } = view.settings;
  const r = item?.data;
  const draft = useDraft<RegDraft>(item ? 'register ' + item.id : 'new register', () => ({
    name: r?.name ?? 'Milk', unit: r?.unit ?? 'litre', qty: r?.qty ?? '1', rate: r ? plainMoney(r.rate, currency) : '', start: r?.start ?? `${monthOf(today())}-01`,
    days: r?.days ?? '0123456', account: r?.account ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const leave = (): void => back(item ? '/register/' + item.id : '/register');
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name, such as Milk.');
    if (!d.unit.trim()) throw new RuleError('Type a unit, such as litre or packet.');
    if (!isQty(d.qty.trim()) || milli(d.qty.trim()) === 0) throw new RuleError('Type the usual quantity, such as 1 or 1.5.');
    const rate = readMoney(d.rate, currency);
    if (rate === null) throw new RuleError('Type the price of one ' + (d.unit.trim() || 'unit') + '.');
    if (!d.days) throw new RuleError('Choose at least one day of the week.');
    const data: Register = { name: d.name.trim(), unit: d.unit.trim(), qty: d.qty.trim(), rate, start: d.start || today(), days: d.days.split('').sort().join(''), account: d.account, marks: r?.marks ?? [], paid: r?.paid ?? [] };
    const fields = { kind: 'register' as const, data };
    const id = item?.id ?? newId();
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id, fields }]));
    draft.clear();
    say(item ? 'Saved.' : `${data.name} added. It is counted every day by itself.`, d.saveId);
    if (item) back('/register/' + id); else swap('/register/' + id);
  });
  return (
    <div className="tool-page">
      <h1 tabIndex={-1}>{item ? 'Change ' + item.data.name : 'Add to Daily register'}</h1>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="row tight wrap quick-names">{['Milk', 'Newspaper', 'Tiffin', 'Water can', 'Maid', 'Cook'].map((n) => <button key={n} type="button" aria-pressed={d.name === n}
          onClick={() => draft.set({ name: n, unit: ({ Milk: 'litre', Newspaper: 'copy', Tiffin: 'tiffin', 'Water can': 'can', Maid: 'visit', Cook: 'visit' } as Record<string, string>)[n]! })}>{n}</button>)}</div>
        <div className="grid">
          <Text label="Name" name="regname" maxLength={60} value={d.name} set={(name) => draft.set({ name })} />
          <Text label="Unit" name="regunit" maxLength={20} value={d.unit} set={(unit) => draft.set({ unit })} help="Such as litre, packet, copy, visit." />
          <Text label="Usual quantity a day" name="regqty" inputMode="decimal" maxLength={8} value={d.qty} set={(qty) => draft.set({ qty })} />
          <Money label={`Price of one ${d.unit || 'unit'}`} name="regrate" currency={currency} value={d.rate} set={(rate) => draft.set({ rate })} />
          <When label="Counting starts on" name="regstart" value={d.start} set={(start) => draft.set({ start })} />
        </div>
        <fieldset className="week-pick"><legend>Comes on</legend>
          <div className="row tight wrap">{WEEK.map((w, i) => { const on = d.days.includes(String(i)); return <label key={w} className="week-day"><input type="checkbox" name={'day' + i} checked={on}
            onChange={() => draft.set({ days: on ? d.days.replace(String(i), '') : d.days + i })} /><span>{w}</span></label>; })}</div>
        </fieldset>
        <Choose label="Category when you pay (optional)" name="regaccount" value={d.account} set={(account) => draft.set({ account })} options={categories(view)} empty="None" />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy}>Save</button><button type="button" onClick={() => { draft.clear(); leave(); }}>Cancel</button></div>
      </form>
      {item ? <div className="after"><button type="button" className="danger" onClick={() => void job.run('', () => trash(item, 'Moved to Trash.', '/register'))}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button></div> : null}
    </div>
  );
}

/* ================= Cash counter ================= */
const NOTES = [500, 200, 100, 50, 20, 10];
const COINS = [20, 10, 5, 2, 1];
const CASH_KEY = 'nsbudget-cash-count';
type Count = Record<string, number>;
const readCount = (): Count => { try { const v = JSON.parse(localStorage.getItem(CASH_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };

export function CashCounterPage({ view }: { view: Overview }) {
  const [count, setCountState] = useState<Count>(readCount);
  const { currency } = view.settings;
  const cash = view.accounts.filter((a) => a.state === 'live' && a.type === 'cash');
  const [acc, setAcc] = useState(cash[0]?.id ?? '');
  const setCount = (c: Count): void => { setCountState(c); try { localStorage.setItem(CASH_KEY, JSON.stringify(c)); } catch { /* private mode */ } };
  const row = (kind: 'n' | 'c', v: number): ReactNode => {
    const key = kind + v;
    const n = count[key] ?? 0;
    const put = (x: number): void => setCount({ ...count, [key]: Math.max(0, Math.min(99999, Math.round(x) || 0)) });
    return <li key={key} className="cash-row" data-cash={key}>
      <span className={'cash-den ' + kind}>₹{v}</span><span className="x" aria-hidden="true">×</span>
      <div className="stepper"><button type="button" className="icon" onClick={() => put(n - 1)} aria-label={`One less ₹${v}`} disabled={!n}>−</button>
        <input type="number" inputMode="numeric" min={0} max={99999} name={key} aria-label={`Number of ₹${v} ${kind === 'n' ? 'notes' : 'coins'}`} value={n || ''} placeholder="0" onChange={(e) => put(Number(e.target.value))} />
        <button type="button" className="icon" onClick={() => put(n + 1)} aria-label={`One more ₹${v}`}>+</button></div>
      <span className="line-total">{showMoney(v * n * 100, 'INR')}</span></li>;
  };
  const total = Object.entries(count).reduce((t, [k, n]) => t + Number(k.slice(1)) * n * 100, 0);
  const notes = Object.entries(count).filter(([k]) => k[0] === 'n').reduce((t, [, n]) => t + n, 0);
  const a = cash.find((x) => x.id === acc);
  const book = a ? view.balances.get(a.id) ?? 0 : 0;
  const diff = total - book;
  const text = [...NOTES.map((v) => ['n' + v, v] as const), ...COINS.map((v) => ['c' + v, v] as const)].filter(([k]) => count[k]).map(([k, v]) => `₹${v} × ${count[k]} = ${showMoney(v * count[k]! * 100, 'INR')}`).join('\n') + `\nTotal: ${showMoney(total, 'INR')}`;
  if (currency !== 'INR') return <div className="tool-page"><h1 tabIndex={-1}>Cash counter</h1><p>The cash counter uses Indian notes and coins, so it is ready only for budgets in rupees.</p></div>;
  return (
    <div className="tool-page cash-counter">
      <h1 tabIndex={-1}>Cash counter</h1>
      <Off view={view} id="cash" name="Cash counter" />
      <p className="cash-total" data-cash-total={total}><span>Total</span><strong>{showMoney(total, 'INR')}</strong><small>{notes} note{notes === 1 ? '' : 's'}</small></p>
      <h2>Notes</h2><ul className="plain cash-list">{NOTES.map((v) => row('n', v))}</ul>
      <h2>Coins</h2><ul className="plain cash-list">{COINS.map((v) => row('c', v))}</ul>
      {cash.length ? <section className="cash-check" aria-labelledby="cash-h">
        <h2 id="cash-h">Check against NSBudget</h2>
        {cash.length > 1 ? <Field label="Cash account">{(fid) => <select id={fid} value={acc} onChange={(e) => setAcc(e.target.value)}>{cash.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field> : null}
        <dl className="between-list"><div><dt>{a?.name} in NSBudget</dt><dd><Amount n={book} currency={currency} /></dd></div>
          <div><dt>Counted</dt><dd>{showMoney(total, 'INR')}</dd></div>
          <div data-cash-diff={diff}><dt>{diff === 0 ? 'They match' : diff > 0 ? 'More in hand' : 'Less in hand'}</dt><dd>{diff ? showMoney(Math.abs(diff), 'INR') : <Check size={18} aria-label="Matches" />}</dd></div></dl>
        {diff && total ? <p className="soft">Missed an entry? Add it. Or set the cash balance to what you counted: <a href={`#/account/${a?.id}/edit`}>change {a?.name}'s balance</a>.</p> : null}
      </section> : null}
      <div className="row"><button type="button" disabled={!total} onClick={() => void navigator.clipboard?.writeText(text).then(() => say('Count copied.'))}>Copy the count</button>
        <button type="button" disabled={!total} onClick={() => setCount({})}>Clear</button></div>
      <p className="soft">The count stays only on this device until you clear it.</p>
    </div>
  );
}

/* ================= Insurance register ================= */
const TYPE_NAMES: Record<Policy['type'], string> = { life: 'Life', term: 'Term life', health: 'Health', vehicle: 'Vehicle', home: 'Home', travel: 'Travel', other: 'Other' };
const EVERY_NAMES: Record<Policy['every'], string> = { month: 'every month', quarter: 'every 3 months', half: 'every 6 months', year: 'every year', once: 'once' };
const EVERY_MONTHS: Record<Policy['every'], number> = { month: 1, quarter: 3, half: 6, year: 12, once: 0 };
export const policyDue = (p: Policy, day = today()): number | null => (p.due && !(p.end && p.end < day) ? daysBetween(day, p.due) : null);
const yearly = (p: Policy): number => (p.every === 'once' ? 0 : Math.round((p.premium * 12) / EVERY_MONTHS[p.every]));

export function PoliciesPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const list = live(view, 'policy').sort((a, b) => (a.data.due || '9999').localeCompare(b.data.due || '9999'));
  const day = today();
  const year = list.reduce((t, x) => t + yearly(x.data), 0);
  return (
    <div className="tool-page">
      <div className="head-row"><h1 tabIndex={-1}>Insurance</h1><a className="button main" href="#/policy/new" data-new-policy><Plus size={18} aria-hidden="true" /> Add a policy</a></div>
      <Off view={view} id="insurance" name="Insurance register" />
      {list.length ? <>
        <p className="soft" data-year-premium={year}>{list.length} polic{list.length === 1 ? 'y' : 'ies'}. Premiums about {showMoney(year, currency)} a year.</p>
        <ul className="tool-list">{list.map((x) => {
          const n = policyDue(x.data, day);
          const ended = !!x.data.end && x.data.end < day;
          return <li key={x.id}><a className="tool-row" href={'#/policy/' + x.id} data-policy={x.data.name}>
            <span className="badge c1"><Umbrella size={22} aria-hidden="true" /></span>
            <span className="text"><strong>{x.data.name}</strong><small>{TYPE_NAMES[x.data.type]}{x.data.insurer ? ' · ' + x.data.insurer : ''}{x.data.cover ? ' · cover ' + showMoney(x.data.cover, currency) : ''}</small>
              {ended ? <small className="soft">Ended {showDate(x.data.end)}</small> : n !== null ? <small className={n < 0 ? 'bad' : n <= 30 ? 'warn-text' : ''} data-due-days={n}>{n < 0 ? `Premium ${-n} day${n === -1 ? '' : 's'} late` : n === 0 ? 'Premium due today' : `Next premium in ${n} day${n === 1 ? '' : 's'} (${showDate(x.data.due)})`}</small> : null}</span>
            <span className="amt">{showMoney(x.data.premium, currency)}<small>{EVERY_NAMES[x.data.every]}</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
        })}</ul>
      </> : <Empty icon={<Umbrella size={40} aria-hidden="true" />} title="All your policies in one place" text="Life, health, vehicle and home insurance: policy number, cover, nominee and the next premium date. NSBudget reminds you before a premium is due." to="#/policy/new" button="Add your first policy" />}
    </div>
  );
}

type PolDraft = { name: string; insurer: string; number: string; type: Policy['type']; cover: string; premium: string; every: Policy['every']; due: string; end: string; nominee: string; note: string; account: string; saveId: string };
export function PolicyPage({ view, id }: { view: Overview; id: string }) {
  const item = id === 'new' ? null : live(view, 'policy').find((x) => x.id === id);
  if (item === undefined) return <><h1 tabIndex={-1}>Not found</h1><p>It may be in Trash.</p><a className="button" href="#/insurance">Open Insurance</a></>;
  return <PolicyForm view={view} item={item} />;
}
function PolicyForm({ view, item }: { view: Overview; item: Pol | null }) {
  const { currency } = view.settings;
  const p = item?.data;
  const draft = useDraft<PolDraft>(item ? 'policy ' + item.id : 'new policy', () => ({
    name: p?.name ?? '', insurer: p?.insurer ?? '', number: p?.number ?? '', type: p?.type ?? 'health', cover: p?.cover ? plainMoney(p.cover, currency) : '', premium: p ? plainMoney(p.premium, currency) : '',
    every: p?.every ?? 'year', due: p?.due ?? '', end: p?.end ?? '', nominee: p?.nominee ?? '', note: p?.note ?? '', account: p?.account ?? '', saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name for the policy, such as Family health cover.');
    const premium = readMoney(d.premium, currency, true);
    if (premium === null) throw new RuleError('Type the premium amount.');
    const cover = d.cover.trim() ? readMoney(d.cover, currency, true) : 0;
    if (cover === null) throw new RuleError('Type the cover amount as a number, or leave it empty.');
    if (d.end && d.due && d.end < d.due) throw new RuleError('The next premium date is after the policy ends.');
    const data: Policy = { name: d.name.trim(), insurer: d.insurer.trim(), number: d.number.trim(), type: d.type, cover, premium, every: d.every, due: d.due, end: d.end, nominee: d.nominee.trim(), note: d.note.trim(), account: d.account };
    const fields = { kind: 'policy' as const, data };
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: item.id, rev: item.rev, fields } : { do: 'extra.add', id: newId(), fields }]));
    draft.clear();
    say(item ? 'Policy saved.' : 'Policy added.', d.saveId);
    back('/insurance');
  });
  const paid = (): void => void job.run('', async () => {
    if (!item) return;
    const next = item.data.every === 'once' ? '' : addMonths(item.data.due || today(), EVERY_MONTHS[item.data.every]);
    await edit(item, { due: item.data.end && next > item.data.end ? '' : next }, next ? `Next premium on ${showDate(next)}.` : 'Premium paid.');
    draft.clear();
    location.hash = spendLink(item.data.premium, item.data.name + ' premium', currency);
  });
  return (
    <div className="tool-page">
      <p className="crumb"><a href="#/insurance">Insurance</a></p>
      <h1 tabIndex={-1}>{item ? item.data.name : 'Add a policy'}</h1>
      {item && item.data.due ? <div className="notice"><p>Next premium <strong>{showMoney(item.data.premium, currency)}</strong> on <strong>{showDate(item.data.due)}</strong>.</p>
        <button type="button" className="main" data-premium-paid onClick={paid}><Check size={18} aria-hidden="true" /> Paid it: add as spending</button></div> : null}
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">
          <Text label="Name" name="polname" maxLength={80} placeholder="Such as Family health cover" value={d.name} set={(name) => draft.set({ name })} />
          <Field label="Type">{(fid) => <select id={fid} name="poltype" value={d.type} onChange={(e) => draft.set({ type: e.target.value as Policy['type'] })}>{POLICY_TYPES.map((t) => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}</select>}</Field>
          <Text label="Insurance company (optional)" name="polinsurer" maxLength={80} value={d.insurer} set={(insurer) => draft.set({ insurer })} />
          <Text label="Policy number (optional)" name="polnumber" maxLength={40} value={d.number} set={(number) => draft.set({ number })} />
          <Money label="Premium" name="polpremium" currency={currency} value={d.premium} set={(premium) => draft.set({ premium })} />
          <Field label="Paid">{(fid) => <select id={fid} name="polevery" value={d.every} onChange={(e) => draft.set({ every: e.target.value as Policy['every'] })}>{(Object.keys(EVERY_NAMES) as Policy['every'][]).map((k) => <option key={k} value={k}>{EVERY_NAMES[k][0]!.toUpperCase() + EVERY_NAMES[k].slice(1)}</option>)}</select>}</Field>
          <When label="Next premium date (optional)" name="poldue" required={false} value={d.due} set={(due) => draft.set({ due })} />
          <Money label="Cover (sum insured, optional)" name="polcover" currency={currency} value={d.cover} set={(cover) => draft.set({ cover })} />
          <When label="Policy ends (optional)" name="polend" required={false} value={d.end} set={(end) => draft.set({ end })} />
          <Text label="Nominee (optional)" name="polnominee" maxLength={80} value={d.nominee} set={(nominee) => draft.set({ nominee })} />
        </div>
        <Text label="Note (optional)" name="polnote" maxLength={500} placeholder="Agent's number, claim helpline, where the papers are" value={d.note} set={(note) => draft.set({ note })} />
        <Choose label="Category for premiums (optional)" name="polaccount" value={d.account} set={(account) => draft.set({ account })} options={categories(view)} empty="None" />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy}>Save</button><button type="button" onClick={() => { draft.clear(); back('/insurance'); }}>Cancel</button></div>
      </form>
      {item ? <div className="after"><button type="button" className="danger" onClick={() => void job.run('', () => trash(item, 'Moved to Trash.', '/insurance'))}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button></div> : null}
    </div>
  );
}

/* ================= Wishlist ================= */
export const wishReady = (w: Wish, day = today()): boolean => w.state === 'waiting' && addDays(w.added, w.wait) <= day;

export function WishlistPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const all = live(view, 'wish');
  const waiting = all.filter((x) => x.data.state === 'waiting').sort((a, b) => Number(wishReady(b.data)) - Number(wishReady(a.data)) || a.data.added.localeCompare(b.data.added));
  const done = all.filter((x) => x.data.state !== 'waiting').sort((a, b) => b.data.decided.localeCompare(a.data.decided));
  const kept = all.filter((x) => x.data.state === 'dropped').reduce((t, x) => t + x.data.price, 0);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [wait, setWait] = useState(7);
  const job = useJob();
  const add = (): void => void job.run('Saving…', async () => {
    if (!name.trim()) throw new RuleError('Type what you want to buy.');
    const p = readMoney(price, currency);
    if (p === null) throw new RuleError('Type its price.');
    const batch = newId();
    saved(await apply(batch, [{ do: 'extra.add', id: newId(), fields: { kind: 'wish', data: { name: name.trim(), price: p, wait, added: today(), state: 'waiting', decided: '', note: '' } } }]));
    say(wait ? `Added. I will ask you again on ${showDate(addDays(today(), wait))}.` : 'Added.', batch);
    setName(''); setPrice('');
  });
  const decide = (x: Wi, state: 'bought' | 'dropped'): void => void job.run('', async () => {
    await edit(x, { state, decided: today() }, state === 'bought' ? '' : `Good choice: ${showMoney(x.data.price, currency)} stays with you.`);
    if (state === 'bought') location.hash = spendLink(x.data.price, x.data.name, currency);
  });
  const total = waiting.reduce((t, x) => t + x.data.price, 0);
  return (
    <div className="tool-page wishlist">
      <h1 tabIndex={-1}>Wishlist</h1>
      <Off view={view} id="wishlist" name="Wishlist" />
      <p className="lead">Want something? Add it here and give it a few days. If you still want it then, buy it with a clear mind. Most wants fade.</p>
      <form className="wish-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div className="grid">
          <Text label="What do you want?" name="wishname" maxLength={80} placeholder="Such as Headphones" value={name} set={setName} />
          <Money label="Price" name="wishprice" currency={currency} value={price} set={setPrice} />
        </div>
        <fieldset><legend>Think it over for</legend><div className="chips">{[[0, 'No wait'], [3, '3 days'], [7, '7 days'], [30, '30 days']].map(([n, l]) => <label key={n}><input type="radio" name="wishwait" checked={wait === n} onChange={() => setWait(n as number)} /><span>{l}</span></label>)}</div></fieldset>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button className="main" disabled={!!job.busy}><Plus size={18} aria-hidden="true" /> Add to wishlist</button>
      </form>
      {kept ? <p className="good" data-wish-kept={kept}><Heart size={18} aria-hidden="true" /> {showMoney(kept, currency)} kept by skipping things you did not need.</p> : null}
      {waiting.length ? <><h2>Waiting {total ? <span className="soft">({showMoney(total, currency)})</span> : null}</h2>
        <ul className="tool-list">{waiting.map((x) => {
          const ready = wishReady(x.data);
          const on = addDays(x.data.added, x.data.wait);
          return <li key={x.id} className={'wish' + (ready ? ' ready' : '')} data-wish={x.data.name}>
            <div className="tool-row static"><span className="badge c3"><Heart size={22} aria-hidden="true" /></span>
              <span className="text"><strong>{x.data.name}</strong><small>{ready ? 'Ready to decide. Do you still want it?' : `Think until ${showDate(on)} (${daysBetween(today(), on)} days)`}</small></span>
              <span className="amt">{showMoney(x.data.price, currency)}</span></div>
            <div className="row tight wish-acts">
              <button type="button" className={ready ? 'main' : ''} data-wish-buy onClick={() => decide(x, 'bought')}><Check size={18} aria-hidden="true" /> {ready ? 'Yes, buy it' : 'Buy it now'}</button>
              <button type="button" data-wish-drop onClick={() => decide(x, 'dropped')}><X size={18} aria-hidden="true" /> Don't need it</button>
            </div></li>;
        })}</ul></> : null}
      {done.length ? <details className="wish-done"><summary>Decided ({done.length})</summary><ul className="plain">{done.map((x) => <li key={x.id} className="between"><span>{x.data.name} <small className="soft">{x.data.state === 'bought' ? 'bought' : 'skipped'} {showDate(x.data.decided)}</small></span>
        <span className="row tight">{showMoney(x.data.price, currency)}<button type="button" className="icon plain-button" onClick={() => void job.run('', () => trash(x, 'Removed.', '/wishlist'))}><Trash2 size={16} aria-hidden="true" /><span className="sr">Remove {x.data.name}</span></button></span></li>)}</ul></details> : null}
    </div>
  );
}

/* ================= Shared ================= */
function Off({ view, id, name }: { view: Overview; id: string; name: string }) {
  return toolOn(view.settings, id) ? null : <p className="notice" data-tool-off={id}>{name} is turned off, so it is not in More or on Home. What you saved is kept. <a href="#/settings/tools">Turn it on</a></p>;
}
function Empty({ icon, title, text, to, button }: { icon: ReactNode; title: string; text: string; to: string; button: string }) {
  return <div className="empty note-empty">{icon}<p><strong>{title}</strong></p><p>{text}</p><a className="button main" href={to}><Plus size={18} aria-hidden="true" /> {button}</a></div>;
}

/* Home: today's deliveries, premiums due soon, wishes ready to decide. Only for tools that are on, and only when something shows. */
export function ToolsCard({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const day = today();
  const rows: ReactNode[] = [];
  if (toolOn(view.settings, 'register')) for (const x of live(view, 'register')) {
    const q = qtyOn(x.data, day);
    rows.push(<li key={x.id}><a className="item" href={'#/register/' + x.id} data-home-register><span className="badge c6"><Milk size={20} aria-hidden="true" /></span>
      <span className="text"><strong>{x.data.name} today: {q ? `${showQty(q)} ${x.data.unit}` : 'not coming'}</strong><small>Tap to change today or see the bill</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>);
  }
  if (toolOn(view.settings, 'insurance')) for (const x of live(view, 'policy')) {
    const n = policyDue(x.data, day);
    if (n === null || n > 15) continue;
    rows.push(<li key={x.id}><a className="item" href={'#/policy/' + x.id} data-home-policy><span className={'badge ' + (n < 0 ? 'warn' : 'c1')}><CalendarClock size={20} aria-hidden="true" /></span>
      <span className="text"><strong>{x.data.name} premium {n < 0 ? `${-n} days late` : n === 0 ? 'due today' : `in ${n} day${n === 1 ? '' : 's'}`}</strong><small>{showMoney(x.data.premium, currency)} on {showDate(x.data.due)}</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>);
  }
  if (toolOn(view.settings, 'wishlist')) for (const x of live(view, 'wish').filter((w) => wishReady(w.data)).slice(0, 2)) {
    rows.push(<li key={x.id}><a className="item" href="#/wishlist" data-home-wish><span className="badge c3"><Heart size={20} aria-hidden="true" /></span>
      <span className="text"><strong>Still want {x.data.name}?</strong><small>{showMoney(x.data.price, currency)} · time to decide</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>);
  }
  if (!rows.length) return null;
  return <section aria-labelledby="h-mytools" data-tools-card><h2 id="h-mytools"><Banknote className="hi" aria-hidden="true" />My tools</h2><ul className="plain">{rows}</ul></section>;
}

/* For the helper: a premium due within 7 days, or a wish ready to decide. */
export function toolNotices(view: Overview): { key: string; text: string; go: [string, string] }[] {
  const { currency } = view.settings;
  const out: { key: string; text: string; go: [string, string] }[] = [];
  const day = today();
  if (toolOn(view.settings, 'insurance')) {
    const p = live(view, 'policy').map((x) => ({ x, n: policyDue(x.data, day) })).filter((y) => y.n !== null && y.n <= 7).sort((a, b) => a.n! - b.n!)[0];
    if (p) out.push({ key: 'premium:' + p.x.id + p.x.data.due, text: `${p.x.data.name}: ${showMoney(p.x.data.premium, currency)} premium ${p.n! < 0 ? 'is late' : p.n === 0 ? 'is due today' : `is due in ${p.n} day${p.n === 1 ? '' : 's'}`}. A lapsed policy can lose its cover.`, go: ['#/policy/' + p.x.id, 'Open the policy'] });
  }
  if (toolOn(view.settings, 'wishlist')) {
    const w = live(view, 'wish').find((x) => wishReady(x.data));
    if (w) out.push({ key: 'wish:' + w.id, text: `You added ${w.data.name} (${showMoney(w.data.price, currency)}) to your wishlist. Do you still want it?`, go: ['#/wishlist', 'Decide now'] });
  }
  return out;
}

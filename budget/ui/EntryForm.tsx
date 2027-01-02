/* One form for every kind of entry. Bills and saved entries use the same parts. */
import { LinkedNotes } from './Notes';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpDown, ArrowUpRight, Camera, Copy, MessageSquareText, Mic, Repeat2, SplitSquareHorizontal, Trash2, X, type LucideIcon } from 'lucide-react';

/* Spending, income and transfers each have their own colour, sign and title (owner 11 Dec 2026), the same as on the + menu */
const KINDS: Partial<Record<Tab, [string, LucideIcon]>> = { spend: ['New spending', ArrowUpRight], income: ['New income', ArrowDownLeft], move: ['New transfer', ArrowLeftRight] };
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { apply, db, getDevice, newId, setDevice, type Command } from '../core/db';
import { addDays, sizeOf, type ExtraOf } from '../core/extras';
import { groupOf, RuleError, type Account, type Entry, type EntryFields } from '../core/model';
import { decimals, plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import { periodOf } from '../core/period';
import { listBills, usedWords, type Overview } from '../core/read';
import { employerBenefit, lendTo, percentOf } from '../core/rules';
import {
  ACTIONS, build, buildPay, buildSpecial, choices, describe, emptyForm, emptyPay, emptySpecial, fitsAction, isMoney, KIND_NAMES, takeHome, toForm, toPay, toSpecial, whenOf,
  type Action, type Form, type Pay, type Special, type Tab,
} from './entry';
import { AttachPart, noPending, type Pending } from './Attach';
import { FileError, saveFiles } from '../core/files';
import { Amount, back, Busy, Choose, Field, Info, Loading, markNew, Money, More, Problem, refresh, saved, say, swap, Text, Tick, useData, useDraft, useJob, When } from './kit';
import { feel, getPref, helperName, isTouch, persona } from './motion';
import { loadBudgets, type BudgetRow } from './Plans';
import { nameKey, readMessage } from '../core/sms';
import { readPayScreen } from '../core/payscreen';
import { readBill } from '../core/billtext';
import { hooks } from '../core/hooks';
import { tripTag } from '../core/plans';
import { readSpoken } from '../core/voice';
import { guessHabit } from '../core/habit';
import { prepare } from '../core/files';
import { brandOf } from '../data/brands';

/* ---- Any kind of form ---- */

export type Any = { is: 'form'; f: Form } | { is: 'special'; f: Special } | { is: 'pay'; f: Pay };
type Find = Map<string, Account>;

export function toAny(e: EntryFields, byId: Find, currency: string): Any | null {
  const f = toForm(e, byId, currency);
  if (f) return { is: 'form', f };
  const s = toSpecial(e, byId, currency);
  if (s) return { is: 'special', f: s };
  const p = toPay(e, byId, currency);
  return p ? { is: 'pay', f: p } : null;
}

export function buildAny(a: Any, byId: Find, currency: string): EntryFields {
  return a.is === 'form' ? build(a.f, byId, currency) : a.is === 'special' ? buildSpecial(a.f, byId, currency) : buildPay(a.f, byId, currency);
}

export const withPart = (a: Any, p: Partial<Form> | Partial<Special> | Partial<Pay>): Any => ({ ...a, f: { ...a.f, ...p } }) as Any;

const TABS: { id: Tab; name: string }[] = [{ id: 'spend', name: 'Spending' }, { id: 'income', name: 'Income' }, { id: 'move', name: 'Transfer' }, { id: 'unsure', name: 'Not sure' }];

type Parts<F> = { view: Overview; f: F; set: (p: Partial<F>) => void; first?: Ref<HTMLInputElement>; pad?: number };

/* Puts the categories used most this month first. The order stays the same while the form is open. */
function useUsual(view: Overview, list: Account[]): Account[] {
  const [order] = useState(() => new Map(view.inMonth));
  return [...list].sort((a, b) => Math.abs(order.get(b.id) ?? 0) - Math.abs(order.get(a.id) ?? 0));
}

export function AnyFields({ view, value, set, tabs, first, links, pad = 0 }: { view: Overview; value: Any; set: (a: Any) => void; tabs: Tab[]; first?: Ref<HTMLInputElement>; links?: boolean; pad?: number }) {
  const change = (p: object): void => set(withPart(value, p));
  if (value.is === 'form') return <MainFields view={view} f={value.f} set={change} tabs={tabs} first={first} links={links} pad={pad} />;
  if (value.is === 'special') return <SpecialFields view={view} f={value.f} set={change} first={first} />;
  return <PayFields view={view} f={value.f} set={change} first={first} />;
}

/* Less common income has its own forms. */
const OTHER_INCOME: [string, string][] = [
  ['#/new?what=salary', 'Salary with PF, tax or other deductions'], ['#/new?what=back', 'Money paid back to you'], ['#/new?what=earned', 'Earned from an advance'], ['#/new?what=employer', 'Paid by employer'],
];

/* The date being typed, so the right month's budget is used. */
const EntryDay = createContext('');

/* Says what was left before this entry. It uses the category's budget, or the limit for all spending. */
function BudgetLeft({ rows, id, currency }: { rows: BudgetRow[]; id: string; currency: string }) {
  const r = id ? rows.find((x) => x.account?.id === id) ?? rows.find((x) => !x.account) : undefined;
  if (!r) return null;
  const name = r.account ? `the ${r.account.name} budget` : 'the limit for all spending';
  return <p className={'budget-left' + (r.left < 0 ? ' over' : r.warn ? ' near' : '')} data-budget-left={r.left}>{r.left < 0 ? `${showMoney(-r.left, currency)} over ${name} already` : `${showMoney(r.left, currency)} left in ${name}`}</p>;
}

function MainFields({ view, f, set, first, tabs, links, pad = 0 }: Parts<Form> & { tabs: Tab[]; links?: boolean }) {
  const { currency } = view.settings;
  const all = (fits: (a: Account) => boolean, chosen: string): Account[] => choices(view.accounts, fits, chosen);
  const money = all(isMoney, f.account);
  const spending = (chosen: string): Account[] => all((a) => a.type === 'expense', chosen);
  const usual = useUsual(view, spending(''));
  const earned = useUsual(view, all((a) => a.type === 'income', ''));
  const to = view.byId.get(f.to);
  const loan = f.tab === 'move' && to?.type === 'loan';
  const split = f.tab === 'spend' && f.parts.length > 1;
  const total = f.parts.reduce((n, p) => n + (readMoney(p.amount, currency) ?? 0), 0);
  const day = useContext(EntryDay);
  const left = useData(async () => (links && day ? await loadBudgets(view, periodOf(day)) : null), [view, links, day]);
  /* Gullu's guess from habits (habit.ts): what you usually spend on at this hour and near this amount; one tap, never by itself */
  const past = useData(async () => (links ? await db.entries.where('[state+date]').between(['live', addDays(today(), -90)], ['live', today()], true, true).toArray() : []), [links]);
  const guess = f.tab === 'spend' && !split && !f.parts[0]?.account && past?.length && feel('gullu')
    ? guessHabit(past, new Date().getHours(), readMoney(f.amount, currency) ?? 0, (id) => view.byId.get(id)?.type === 'expense', (id) => { const a = view.byId.get(id); return !!a && isMoney(a); })
    : null;
  const setTab = (tab: Tab): void => set(split ? { tab, amount: '', parts: [f.parts[0]!] } : { tab });
  const part = (i: number, p: Partial<Form['parts'][number]>): void => set({ parts: f.parts.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  return (
    <>
      <fieldset className="tabs kinds"><legend className="sr">Type of entry</legend>
        {TABS.filter((t) => tabs.includes(t.id)).map((t) => <label key={t.id}><input type="radio" name="tab" value={t.id} checked={f.tab === t.id} onChange={() => setTab(t.id)} /><span>{t.name}</span></label>)}
      </fieldset>

            {split ? null : (
        <div className={'big-money ' + f.tab}>
          <Money label={loan ? 'Total paid' : 'Amount'} name="amount" currency={currency} value={f.amount} set={(amount) => set({ amount })} ref={first} pad={pad} />
        </div>)}

      {f.tab === 'spend' ? <>
        {f.parts.map((p, i) => (
          <div key={i} className={split ? 'part' : ''}>
            {split ? <Money label={`Amount ${i + 1}`} name={'amount' + i} currency={currency} value={p.amount} set={(amount) => part(i, { amount })} /> : null}
            {i === 0 && guess && view.byId.get(guess.category) ? <p className="habit-guess" data-guess={guess.category}><button type="button" className="plain-button" onClick={() => set({ parts: [{ ...f.parts[0]!, account: guess.category }], ...(guess.account && view.byId.get(guess.account) ? { account: guess.account } : {}) })}>
              <span aria-hidden="true">{persona().guessIcon}</span> <span>{helperName()}'s guess: <strong>{view.byId.get(guess.category)!.name}</strong>{guess.account && view.byId.get(guess.account) ? `, ${view.byId.get(guess.account)!.name}` : ''}</span></button></p> : null}
            <Choose label={split ? `Category ${i + 1}` : 'Category'} name={'category' + i} value={p.account} set={(account) => part(i, { account })} options={spending(p.account)} quick={split ? undefined : usual} add={{ type: 'expense', currency }} />
            {left ? <BudgetLeft rows={[...left.spend, ...(left.all ? [left.all] : [])]} id={p.account} currency={currency} /> : null}
            {split ? <button type="button" className="link" onClick={() => {
              const parts = f.parts.filter((_, n) => n !== i);
              set(parts.length === 1 ? { parts, amount: parts[0]!.amount } : { parts });
            }}>Remove part {i + 1}</button> : null}
          </div>
        ))}
        {split ? <p data-split-total>Total: <strong>{showMoney(total, currency)}</strong></p> : null}
        <div className="quick">{f.parts.length < 20 ? <button type="button" className="link" onClick={() => set({ parts: [...(split ? f.parts : [{ ...f.parts[0]!, amount: f.amount }]), { account: '', amount: '' }] })}><SplitSquareHorizontal size={18} aria-hidden="true" /> Split with another category</button> : null}
          {links ? <a href="#/bills">Use a saved entry</a> : null}</div>
        <Choose label={f.refund ? 'Refunded to' : 'Paid from'} name="account" value={f.account} set={(account) => set({ account })} options={money} />
      </> : null}

      {f.tab === 'income' ? <>
        <Choose label="What was it for?" name="income" value={f.income} set={(income) => set({ income })} options={all((a) => a.type === 'income', f.income)} quick={earned} add={{ type: 'income', currency }} />
        <Choose label="Received in" name="account" value={f.account} set={(account) => set({ account })} options={money} />
        {links ? <Info title="Full salary, advances and more"><ul className="plain">{OTHER_INCOME.map(([href, text]) => <li key={href}><a href={href} onClick={(e) => {
          e.preventDefault();
          swap(href.slice(1));
        }}>{text}</a></li>)}</ul></Info> : null}
      </> : null}

      {f.tab === 'move' ? <>
        <p className="help">Save, invest, pay a card bill or loan, lend or borrow. Moving your own money is not income or spending.</p>
        <Choose label="From" name="account" value={f.account} set={(account) => set({ account })} options={money} help={help(view.byId.get(f.account), 'from')} />
        {/* owner, 12 Dec 2026: picked From and To the wrong way round? One tap on the round icon between them swaps them */}
        <div className="swap-ft"><button type="button" className="icon" data-swap aria-label="Swap From and To" title="Swap From and To" disabled={!f.account && !f.to} onClick={() => set({ account: f.to, to: f.account })}><ArrowUpDown size={22} aria-hidden="true" /></button></div>
        <Choose label="To" name="to" value={f.to} set={(x) => set({ to: x })} options={all(isMoney, f.to)} help={help(to, 'to')} />
        {loan ? <Tick label="I do not know the interest and fees yet" help="For now, the full payment will reduce the loan balance. The entry will be marked Needs details, so you can correct it later." name="unknown" on={f.costUnknown} set={(costUnknown) => set({ costUnknown })} /> : null}
        {loan && f.costUnknown ? null : <>
          <Money label={loan ? 'Interest and fees in this payment' : 'Transfer fee (optional)'} name="cost" currency={currency} value={f.cost} set={(cost) => set({ cost })}
            help={loan ? 'Check your loan statement. Type 0 if there were none. The rest will reduce the loan.' : 'This is paid on top of the amount above.'} />
          {f.cost.trim() && readMoney(f.cost, currency, true) !== 0 ? <Choose label={loan ? 'Category for interest and fees' : 'Category for the fee'} name="costAccount" value={f.costAccount} set={(costAccount) => set({ costAccount })} options={spending(f.costAccount)} add={{ type: 'expense', currency }} /> : null}
        </>}
      </> : null}

      {f.tab === 'unsure' ? <>
        <p className="help">Your balance will be right. This is not counted as income or spending until you choose a reason.</p>
        <fieldset className="tabs two"><legend>Did the money come in or go out?</legend>
          <label><input type="radio" name="out" checked={!f.out} onChange={() => set({ out: false })} /><span>Came in</span></label>
          <label><input type="radio" name="out" checked={f.out} onChange={() => set({ out: true })} /><span>Went out</span></label>
        </fieldset>
        <Choose label="Account" name="account" value={f.account} set={(account) => set({ account })} options={money} />
      </> : null}
    </>
  );
}

const addLink = (type: string, text: string) => <a href={'#/add-account?type=' + type}>{text}</a>;
const NEEDED: Record<Action, [string, string]> = { back: ['lent', 'Add a person first'], lost: ['expense', 'Add a spending category first'], earned: ['advance', 'Add an advance first'], employer: ['benefit', 'Add a type of payment, such as "Employer EPF"'] };

function SpecialFields({ view, f, set, first }: Parts<Special>) {
  const { currency } = view.settings;
  const a = ACTIONS[f.action];
  const accounts = choices(view.accounts, fitsAction(f.action, 'account'), f.account);
  const others = choices(view.accounts, fitsAction(f.action, 'other'), f.other);
  const [type, text] = NEEDED[f.action];
  const none = type === 'lent' || type === 'advance' ? !accounts.length : !others.length;
  const owed = view.byId.get(f.account);
  const left = owed && f.action !== 'employer' ? Math.abs(view.balances.get(owed.id) ?? 0) : null;
  return (
    <>
      <p className="lead">{a.help}</p>
      <div className="big-money"><Money label={f.action === 'back' ? 'Amount paid back, without interest' : 'Amount'} name="amount" currency={currency} value={f.amount} set={(amount) => set({ amount })} ref={first} /></div>
      <Choose label={a.account} name="account" value={f.account} set={(account) => set({ account })} options={accounts} help={left === null ? '' : `${showMoney(left, currency)} left now.`} />
      <Choose label={a.other} name="other" value={f.other} set={(other) => set({ other })} options={others} />
      {none ? <p>{addLink(type, text)}</p> : null}
      {f.action === 'lost' && !accounts.length ? <p>{addLink('lent', 'Add a person first')}</p> : null}
      {f.action === 'back' ? <>
        <Money label="Interest received (optional)" name="cost" currency={currency} value={f.cost} set={(cost) => set({ cost })} help="Type this only if you were paid more than you lent. It is extra to the amount above." />
        {f.cost.trim() && readMoney(f.cost, currency, true) !== 0 ? <Choose label="Income category for the interest" name="costAccount" value={f.costAccount} set={(costAccount) => set({ costAccount })} options={choices(view.accounts, (x) => x.type === 'income', f.costAccount)} add={{ type: 'income', currency }} /> : null}
      </> : null}
    </>
  );
}

function PayFields({ view, f, set, first }: Parts<Pay>) {
  const { currency } = view.settings;
  const [wage, setWage] = useState('');
  const [percent, setPercent] = useState('12');
  const [note, setNote] = useState('');
  const home = takeHome(f, currency);
  const cut = (i: number, p: Partial<Pay['cuts'][number]>): void => set({ cuts: f.cuts.map((c, n) => (n === i ? { ...c, ...p } : c)) });
  const places = (chosen: string): Account[] => choices(view.accounts, (a) => isMoney(a) || a.type === 'expense', chosen);
  const pf = view.accounts.find((a) => a.type === 'waiting' && /\bepf|\bpf\b|provident/i.test(a.name)) ?? view.accounts.find((a) => groupOf(a.type) === 'own' && /\bepf\b|provident fund|\bpf\b/i.test(a.name) && !/public|ppf/i.test(a.name));
  return (
    <>
      <p className="lead">Type the amounts from your payslip. The full salary is income once, and each deduction goes where it belongs.</p>
      <div className="big-money"><Money label="Total salary, before deductions" name="total" currency={currency} value={f.total} set={(total) => set({ total })} ref={first} help="Do not include your employer's PF share." /></div>
      <div className="grid">
        <Choose label="Income category" name="income" value={f.income} set={(income) => set({ income })} options={choices(view.accounts, (a) => a.type === 'income', f.income)} add={{ type: 'income', currency }} />
        <Choose label="Received in" name="account" value={f.account} set={(account) => set({ account })} options={choices(view.accounts, (a) => ['bank', 'cash', 'wallet'].includes(a.type), f.account)} />
      </div>
      <fieldset><legend>Deductions</legend>
        <p className="help">For example, PF goes to an EPF account, tax is spending, and a salary advance goes to the advance you owe.</p>
        {f.cuts.map((c, i) => (
          <div key={i} className="part grid">
            <Money label={`Deduction ${i + 1}`} name={'cut' + i} currency={currency} value={c.amount} set={(amount) => cut(i, { amount })} />
            <Choose label={`Where deduction ${i + 1} went`} name={'cutTo' + i} value={c.account} set={(account) => cut(i, { account })} options={places(c.account)} />
            <button type="button" className="link" onClick={() => set({ cuts: f.cuts.filter((_, n) => n !== i) })}><X size={16} aria-hidden="true" /> Remove deduction {i + 1}</button>
          </div>
        ))}
        {f.cuts.length < 15 ? <button type="button" onClick={() => set({ cuts: [...f.cuts, { account: '', amount: '' }] })}>Add a deduction</button> : null}
      </fieldset>
      <details className="more"><summary>Work out my PF</summary>
        <p>PF may use only part of your salary. Check the result against your payslip, because companies may use different amounts or rounding.</p>
        <div className="grid">
          <Money label="Part of your salary used for PF" name="wage" currency={currency} value={wage} set={setWage} />
          <Text label="Your PF percentage" name="percent" inputMode="decimal" maxLength={5} value={percent} set={setPercent} />
        </div>
        <p role="status" data-pf>{note}</p>
        <button type="button" onClick={() => {
          const n = readMoney(wage, currency);
          const p = /^\d{1,2}(\.\d{1,2})?$/.test(percent.trim()) ? Math.round(Number(percent) * 100) : 0;
          if (n === null || !p) return setNote('Type the salary amount and a percentage, such as 12.');
          const amount = plainMoney(percentOf(n, p, 10 ** decimals(currency)), currency);
          setNote(`PF: ${showMoney(readMoney(amount, currency, true)!, currency)}. It was added as a deduction.${pf ? '' : ' Choose where it went.'}`);
          set({ cuts: [...f.cuts, { account: pf?.id ?? '', amount }] });
        }}>Work out and add</button>
        <p>Not in your EPF passbook yet? Use an account of the type "Money due to you", such as "EPF waiting for passbook". When it appears in the passbook, transfer it to EPF. It is counted only once.</p>
        <p>{addLink('waiting', 'Add a waiting account')} · {addLink('savings&kind=epf', 'Add an EPF account')}</p>
      </details>
      <p className="notice" data-home={home ?? ''}>{home === null ? 'Take-home pay will appear here.' : <>Take-home pay: <strong>{showMoney(home, currency)}</strong></>}</p>
    </>
  );
}

/* Where money was spent: the usual places offered as one-tap tags */
const PLACES = ['Home', 'Office', 'Travel', 'Online'];
const readTagList = (t: string): string[] => t.split(',').map((x) => x.trim()).filter(Boolean);

/* ---- Date, name, tags and who paid ---- */

export function CommonFields({ view, value, set, noDate, children, more = 'entry', opened = false }: { view: Overview; value: Any; set: (a: Any) => void; noDate?: boolean; children?: ReactNode; more?: string; opened?: boolean }) {
  const id = useId();
  const f = value.f;
  const refund = value.is === 'form' && value.f.tab === 'spend';
  const used = useData(usedWords, []);
  const people = view.extras.filter((x): x is ExtraOf<'payee'> => x.kind === 'payee');
  const names = [...new Set([...people.map((p) => p.data.name), ...(used?.payees ?? [])])];
  const change = (p: object): void => set(withPart(value, p));
  /* Fills in the usual category only if none is chosen. */
  /* the category filled from the name goes again when more letters make it another name */
  const filled = useRef('');
  const payee = (text: string): void => {
    const known = people.find((p) => p.data.name.trim().toLowerCase() === text.trim().toLowerCase());
    const cat = known ? view.byId.get(known.data.account) : undefined;
    const usual = (type: 'expense' | 'income', now: string): string | null => {
      if (now && now !== filled.current) return null;
      filled.current = cat?.type === type ? cat.id : '';
      return filled.current === now ? null : filled.current;
    };
    if (value.is === 'form' && value.f.tab === 'spend' && value.f.parts.length === 1) {
      const next = usual('expense', value.f.parts[0]!.account);
      change(next === null ? { payee: text } : { payee: text, parts: [{ ...value.f.parts[0]!, account: next }] });
    } else if (value.is === 'form' && value.f.tab === 'income') {
      const next = usual('income', value.f.income);
      change(next === null ? { payee: text } : { payee: text, income: next });
    } else change({ payee: text });
  };
  const list = (name: string, items: string[]) => <datalist id={id + name}>{items.slice(0, 300).map((x) => <option key={x} value={x} />)}</datalist>;
  return (
    <>
      {noDate ? null : <When name="date" value={f.date} set={(date) => change({ date })} />}
      {!noDate && f.date === today() ? <button type="button" className="link yesterday" onClick={() => change({ date: addDays(today(), -1) })}>Change date to yesterday</button> : null}
      {/* owner 11 Dec 2026: the first screen asks only the amount, what for, which account and the date; the rest is one tap away
          (and stays open for people who always use it) */}
      <More name={more} data="data-details" label="More details: shop, note, tags, photo" open={opened || !!(f.payee || f.note || f.tags || f.who || (value.is === 'form' && value.f.refund))}>
        <div className="grid pair">
          <Text label="Shop or person" placeholder="Optional" name="payee" list={id + 'p'} value={f.payee} set={payee} />
          <Text label="Note" placeholder="Optional" name="note" maxLength={500} value={f.note} set={(note) => change({ note })} />
        </div>
        {refund ? <Tick label="This is a refund" help="It reduces spending, so it is not counted as income." name="refund" on={value.f.refund} set={(on) => change({ refund: on })} /> : null}
        <div className="grid">
          <Text label="Tags (optional)" name="tags" maxLength={340} help="Put commas between tags, such as: Diwali, Trip" list={id + 't'} value={f.tags} set={(tags) => change({ tags })} />
          <Text label="Who paid or received it? (optional)" name="who" maxLength={40} list={id + 'w'} value={f.who} set={(who) => change({ who })} />
        </div>
        {/* where it was spent (owner 7 Dec 2026, "spend by place"): a tag the person taps, never a location from the phone */}
        <div className="chips place-chips" role="group" aria-label="Where was it? (adds a tag)">{PLACES.map((x) => {
          const on = readTagList(f.tags).some((t) => t.toLowerCase() === x.toLowerCase());
          return <button type="button" key={x} aria-pressed={on} data-place={x} onClick={() => change({ tags: (on ? readTagList(f.tags).filter((t) => t.toLowerCase() !== x.toLowerCase()) : [...readTagList(f.tags), x]).join(', ') })}>{x}</button>;
        })}</div>
        {(used?.who ?? []).length ? <div className="chips who-chips" role="group" aria-label="Family members">{(used?.who ?? []).slice(0, 8).map((x) => <button type="button" key={x} aria-pressed={f.who === x} onClick={() => change({ who: f.who === x ? '' : x })}>{x}</button>)}</div> : null}
        {children}
      </More>
      {list('p', names)}{list('t', used?.tags ?? [])}{list('w', used?.who ?? [])}
    </>
  );
}

/* ---- New and changed entries ---- */

type Employer = { on: boolean; amount: string; account: string; other: string };
type Friend = { name: string; amount: string };
type Friends = { on: boolean; equal: boolean; list: Friend[] };
const noFriends: Friends = { on: false, equal: true, list: [{ name: '', amount: '' }] };
type Draft = { any: Any; saveId: string; id: string; rev: string; keep: boolean; keepName: string; whole: boolean; employer: Employer; files: Pending; friends?: Friends };

/* Each friend's share and yours, in paise. Equal: the bill split by everyone (you too); any paisa left over is yours. */
export function shares(total: number, f: Friends, currency: string): { mine: number; each: { name: string; n: number }[] } | null {
  const people = f.list.filter((x) => x.name.trim());
  if (!people.length || !(total > 0)) return null;
  if (f.equal) {
    const one = Math.floor(total / (people.length + 1));
    return { mine: total - one * people.length, each: people.map((x) => ({ name: x.name.trim(), n: one })) };
  }
  const each = people.map((x) => ({ name: x.name.trim(), n: readMoney(x.amount, currency) ?? NaN }));
  if (each.some((x) => !(x.n > 0))) return null;
  return { mine: total - each.reduce((n, x) => n + x.n, 0), each };
}
type Bill = { repeat: ExtraOf<'repeat'>; date: string; amount: number; paid: number };

const ready = (a: Account): boolean => a.type === 'cash' || a.type === 'bank' || a.type === 'wallet' || a.type === 'card';
const canUse = (view: Overview, id: string): boolean => {
  const a = view.byId.get(id);
  return !!a && a.state === 'live' && !a.hidden && isMoney(a);
};

const Missing = ({ text, to, name }: { text: string; to: string; name: string }) => <><h1 tabIndex={-1}>Not found</h1><p>{text}</p><a className="button" href={to}>{name}</a></>;

/* what is empty, "salary" or a lending or advance action. use is a saved entry or bill, and date is the bill date. */
export function NewEntry({ view, account, what, use, date, tab = '', copy = '' }: { view: Overview; account: string; what: string; use: string; date: string; tab?: string; copy?: string }) {
  const d = useData(async () => ({
    last: (await getDevice<string>('last-account')) ?? '',
    copy: copy ? (await db.entries.get(copy)) ?? null : null,
    bill: use && date ? (await listBills(date, date)).find((b) => b.repeat.id === use) ?? null : null,
  }), [use, date, copy]);
  if (!d) return <Loading />;
  const { currency } = view.settings;
  const asked = TABS.find((t) => t.id === tab)?.id;
  /* Settings can choose the last account, one account every time, or none. */
  const pref = getPref('account');
  const usual = canUse(view, account) ? account : pref === 'none' ? '' : [pref, d.last].find((id) => canUse(view, id)) ?? choices(view.accounts, ready, '')[0]?.id ?? '';
  if (use) {
    const item = view.extras.find((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.id === use);
    const any = item ? toAny(item.data.entry, view.byId, currency) : null;
    if (!item || !any || (date && !d.bill)) return <Missing text="This bill or saved entry has been changed or deleted." to="#/bills" name="Open bills" />;
    const b = d.bill;
    if (b && (b.status === 'paid' || b.status === 'settled' || b.status === 'skipped')) return <Missing text="This bill date has already been marked." to="#/bills" name="Open bills" />;
    const left = b ? b.amount - b.paid : 0;
    let start = withPart(any, { date: today(), due: b ? `${use}:${date}` : '' });
    /* For simple entries, the amount starts at what is left to pay. */
    if (b?.paid && left > 0 && start.is === 'form' && start.f.parts.length === 1 && !start.f.cost) start = withPart(start, { amount: plainMoney(left, currency) });
    return <EntryForm view={view} entry={null} start={start} name={`use ${use} ${date}`} title={item.data.name} bill={b ? { repeat: item, date, amount: b.amount, paid: b.paid } : null} />;
  }
  if (copy) {
    const any = d.copy?.state === 'live' ? toAny(d.copy, view.byId, currency) : null;
    if (!any) return <Missing text="This entry can no longer be copied." to="#/entries" name="Open entries" />;
    return <EntryForm key={'copy ' + copy} view={view} entry={null} start={withPart(any, { date: today(), due: '' })} name={'copy ' + copy} title="Copy entry" />;
  }
  if (what === 'salary') {
    const income = view.accounts.find((a) => a.type === 'income' && /salary/i.test(a.name))?.id ?? '';
    const into = view.byId.get(usual)?.type === 'bank' ? usual : choices(view.accounts, (a) => a.type === 'bank', '')[0]?.id ?? '';
    return <EntryForm key="salary" view={view} entry={null} start={{ is: 'pay', f: emptyPay(into, income) }} name="salary" title="Salary" />;
  }
  if (Object.hasOwn(ACTIONS, what)) return <EntryForm key={what} view={view} entry={null} start={{ is: 'special', f: emptySpecial(what as Action, view.byId.get(account) ? account : '') }} name={what + account} title={ACTIONS[what as Action].title} />;
  return <EntryForm key="new" view={view} entry={null} start={{ is: 'form', f: { ...emptyForm(usual), ...(asked && { tab: asked }) } }} name="entry" title="New entry" links asked={asked} />;
}

export function EditEntry({ view, id }: { view: Overview; id: string }) {
  const found = useData(async () => ({ entry: (await db.entries.get(id)) ?? null }), [id]);
  if (!found) return <Loading />;
  const e = found.entry;
  if (!e || e.state === 'trash') return <Missing text={e ? 'This entry is in Trash.' : 'This entry is no longer in your budget.'} to={e ? '#/trash' : '#/entries'} name={e ? 'Open Trash' : 'Open entries'} />;
  const any = toAny(e, view.byId, view.settings.currency);
  return any ? <EntryForm key={e.id} view={view} entry={e} start={any} name="" title={any.is === 'form' ? 'Change entry' : KIND_NAMES[e.kind]} /> : <FixedEntry view={view} entry={e} />;
}

/* For unusual entries, such as a loan payment split between several fees. They can be seen and moved to Trash. */
function FixedEntry({ view, entry }: { view: Overview; entry: Entry }) {
  const s = describe(entry, view.byId);
  return (
    <>
      <h1 tabIndex={-1}>{KIND_NAMES[entry.kind]}</h1>
      <dl><dt>Date</dt><dd>{showDate(entry.date)}</dd>{entry.payee ? <><dt>Name</dt><dd>{entry.payee}</dd></> : null}<dt>Details</dt><dd>{s.sub}</dd>{entry.note ? <><dt>Note</dt><dd>{entry.note}</dd></> : null}</dl>
      <ul className="plain">{entry.lines.map((l) => <li key={l.account}>{view.byId.get(l.account)?.name}: <Amount n={l.value} currency={view.settings.currency} sign /></li>)}</ul>
      <TrashEntry entry={entry} />
    </>
  );
}

function TrashEntry({ entry, after }: { entry: Entry; after?: () => void }) {
  const job = useJob();
  return (
    <>
      <Problem text={job.problem} />
      <button type="button" className="danger" disabled={!!job.busy} onClick={() => void job.run('', async () => {
        const batch = newId();
        saved(await apply(batch, [{ do: 'entry.trash', id: entry.id, rev: entry.rev }]));
        after?.();
        say('Moved to Trash.', batch);
        back('/entries');
      })}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button>
    </>
  );
}

function EntryForm({ view, entry, start, name, title, bill = null, links = false, asked }: {
  view: Overview; entry: Entry | null; start: Any; name: string; title: string; bill?: Bill | null; links?: boolean; asked?: Tab | undefined;
}) {
  const { currency } = view.settings;
  const fresh = (any: Any, rev = entry?.rev ?? ''): Draft => ({
    any, saveId: newId(), id: entry?.id ?? newId(), rev, keep: false, keepName: '', whole: true, employer: { on: false, amount: '', account: '', other: '' }, files: noPending(),
  });
  const draft = useDraft<Draft>(entry ? 'entry ' + entry.id : 'new ' + name, () => fresh(start));
  const { any, saveId, id, rev, employer } = draft.value;
  const job = useJob();
  const first = useRef<HTMLInputElement>(null);
  /* On a phone, the keypad opens first for a new entry. */
  const padFirst = !entry && !bill && links && isTouch() && innerWidth < 960 && feel('keypad');
  const [pad, setPad] = useState(0);
  const [done, setDone] = useState(false);
  const old = !!entry && !done && rev !== entry.rev;
  const linked = any.f.due ? view.extras.find((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.id === any.f.due.split(':')[0]) : undefined;
  const set = (x: Any): void => draft.set({ any: x });
  /* a photo or voice answer comes later, so it must be added to what is in the form then */
  const latest = useRef(draft.value);
  latest.current = draft.value;
  /* filled by Gullu, a share or a pasted message: the keypad stays closed */
  const [told] = useState(() => /[?&](say|shared|paste)=/.test(location.hash));
  /* the keypad opens once for each request, not again when the amount box is drawn again */
  useEffect(() => { if (pad) setPad(0); }, [pad]);

  const save = (another: boolean): void => void job.run('Saving…', async () => {
    const fields = buildAny(any, view.byId, currency);
    const commands: Command[] = [entry ? { do: 'entry.edit', id, rev, fields } : { do: 'entry.add', id, fields }];
    /* the entry that gets the files */
    let main = id;
    /* Split with friends: your share stays spending; the friends' shares are one entry of money lent to them (owner 6 Dec 2026) */
    const fr = draft.value.friends;
    if (!entry && !bill && fr?.on && any.is === 'form' && any.f.tab === 'spend' && any.f.parts.length === 1) {
      const total = readMoney(any.f.amount, currency) ?? 0;
      const sh = shares(total, fr, currency);
      if (!sh) throw new RuleError("Type each friend's name, and their share if the bill is not split equally.");
      if (sh.mine < 0) throw new RuleError("The friends' shares add up to more than the bill.");
      const made: Command[] = [];
      const lent: { account: string; amount: number }[] = [];
      for (const x of sh.each) {
        const key = x.name.toLowerCase();
        let aid = view.accounts.find((a) => a.state === 'live' && a.type === 'lent' && a.name.trim().toLowerCase() === key)?.id
          ?? made.find((c) => c.do === 'account.add' && (c.fields as { name: string }).name.toLowerCase() === key)?.id;
        if (!aid) {
          aid = newId();
          made.push({ do: 'account.add', id: aid, fields: { name: x.name.slice(0, 80), type: 'lent', currency, from: '', locked: false, hidden: false, note: '' } });
        }
        const same = lent.find((l) => l.account === aid);
        if (same) same.amount += x.n;
        else lent.push({ account: aid, amount: x.n });
      }
      const tags = [any.f.tags, 'split'].filter(Boolean).join(', ');
      commands.length = 0;
      commands.push(...made);
      if (sh.mine > 0) commands.push({ do: 'entry.add', id, fields: build({ ...any.f, amount: plainMoney(sh.mine, currency), tags }, view.byId, currency) });
      const w = whenOf({ ...any.f, tags });
      /* your share is 0: the only entry is the money lent */
      if (sh.mine <= 0) main = id + '-s';
      commands.push({ do: 'entry.add', id: id + '-s', fields: lendTo({ ...w, note: (w.note ? w.note + ' · ' : '') + 'Their share of the bill' }, any.f.account, lent) });
    }
    if (any.is === 'pay' && !entry && employer.on) {
      const amount = readMoney(employer.amount, currency);
      if (amount === null || !view.byId.get(employer.account) || !view.byId.get(employer.other)) throw new RuleError('Complete the employer\'s share, or untick it.');
      /* This entry is not linked to the bill, so the salary is not counted twice. */
      commands.push({ do: 'entry.add', id: id + '-e', fields: employerBenefit({ ...whenOf(any.f), due: '' }, employer.account, employer.other, amount) });
    }
    if (bill && draft.value.whole) commands.push({ do: 'extra.add', id: id + '-d', fields: { kind: 'due', data: { repeat: bill.repeat.id, date: bill.date, what: 'paid' } } });
    if (!entry && !bill && draft.value.keep) {
      const keepName = draft.value.keepName.trim() || describe(fields, view.byId).title.slice(0, 80);
      commands.push({ do: 'extra.add', id: id + '-k', fields: { kind: 'repeat', data: { name: keepName, entry: { ...fields, due: '' }, every: 'none', step: 1, start: fields.date, end: '', vary: false } } });
    }
    saved(await apply(saveId, commands));
    const files = draft.value.files;
    let fileProblem = '';
    if (files.add.length || files.remove.length) {
      try {
        await saveFiles(main, files.add, files.remove);
      } catch (e) {
        fileProblem = e instanceof FileError ? `The entry was saved, but not its files: ${e.message}` : 'The entry was saved, but its files could not be saved. Attach them again.';
      }
    }
    markNew(main);
    if (entry) setDone(true);
    else if (any.is === 'form') {
      await setDevice('last-account', any.f.account).catch(() => undefined);
      refresh();
    }
    const next: Any = any.is === 'form' ? { is: 'form', f: { ...emptyForm(any.f.account), tab: any.f.tab, date: any.f.date, out: any.f.out } } : start;
    draft.clear(fresh(next, ''));
    say(fileProblem ? fileProblem : entry ? 'Changes saved.' : bill && draft.value.whole ? 'Entry saved, and the bill is marked as paid.' : 'Entry saved.');
    if (another && padFirst) setPad((n) => n + 1);
    else if (another) first.current?.focus();
    else back(bill ? '/bills' : '/entries');
  });
  useEffect(() => {
    if (padFirst && !draft.changed && !told) setPad(1);
    else if (!entry) first.current?.focus({ preventScroll: true });
    /* A quick button on Home changes the type of entry, but keeps anything already typed. */
    if (asked && draft.changed && any.is === 'form' && any.f.tab !== asked && any.f.parts.length === 1) set(withPart(any, { tab: asked }));
  }, []);

  const noUnsure = !!bill || (entry && entry.kind !== 'sort');
  const tabs: Tab[] = noUnsure ? ['spend', 'income', 'move'] : ['spend', 'income', 'move', 'unsure'];
  let size: number | null = null;
  try {
    size = bill ? sizeOf(buildAny(any, view.byId, currency)) : null;
  } catch {
    size = null;
  }
  const left = bill ? bill.amount - bill.paid : 0;
  return (
    <>
      <div className="form-head"><h1 tabIndex={-1}>{(() => {
        const k = any.is === 'form' ? KINDS[any.f.tab] : undefined;
        if (!k) return title;
        const Icon = k[1];
        return <><span className="kind-badge" aria-hidden="true"><Icon size={20} /></span>{title === 'New entry' ? k[0] : title}</>;
      })()}</h1>
        <button type="button" className="plain-button" disabled={!!job.busy} onClick={() => {
          draft.clear();
          back(bill ? '/bills' : '/entries');
        }}>Cancel</button></div>
      {bill ? <p className="notice" data-bill={bill.date}>Bill date: <strong>{showDate(bill.date)}</strong>. {bill.paid ? `${showMoney(bill.paid, currency)} of ${showMoney(bill.amount, currency)} has been added.` : `Usual amount: ${showMoney(bill.amount, currency)}.`} NSBudget keeps a record, but does not make the payment.</p> : null}
      {!entry && !bill && any.is === 'form' ? <PasteMessage view={view} f={any.f} set={(p) => set(withPart(latest.current.any, p))} open={location.hash.includes('paste=1')} attach={(row) => { const fl = latest.current.files ?? noPending(); draft.set({ files: { ...fl, add: [...fl.add, row] } }); }} /> : null}
      {draft.changed && !job.busy ? <p className="help" data-draft>Not saved yet. Your typing is kept while the app is open.</p> : null}
      {old ? <div className="notice"><p>This entry has changed since you started editing it. Your typing has not been saved.</p>
        <button type="button" onClick={() => draft.clear(fresh(start))}>Use the newest version</button></div> : null}
      <form className="entry-form" onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}>
        <EntryDay value={any.f.date}><AnyFields view={view} value={any} set={set} tabs={tabs} first={first} links={links} pad={pad} /></EntryDay>

        {any.is === 'pay' && !entry ? <EmployerPart view={view} value={employer} set={(p) => draft.set({ employer: { ...employer, ...p } })} /> : null}
        <CommonFields view={view} value={any} set={set} opened={!!draft.value.friends?.on || !!draft.value.keep || (draft.value.files?.add.length ?? 0) > 0}>
          {any.is === 'form' && any.f.tab === 'spend' ? <TripTicks view={view} tags={any.f.tags} set={(tags) => set(withPart(any, { tags }))} date={any.f.date} /> : null}
          {!entry && !bill && any.is === 'form' && any.f.tab === 'spend' && any.f.parts.length === 1 ? <SplitFriends view={view} total={readMoney(any.f.amount, currency) ?? 0} value={draft.value.friends ?? noFriends} set={(p) => draft.set({ friends: { ...(draft.value.friends ?? noFriends), ...p } })} /> : null}
          <AttachPart entry={entry?.id ?? ''} value={draft.value.files ?? noPending()} set={(files) => draft.set({ files })} />
          {!entry && !bill && !(any.is === 'form' && any.f.tab === 'unsure') ? <>
            <Tick name="keep" label="Save this for next time too" help="It will be under Bills and saved entries. It is never added by itself." on={draft.value.keep} set={(keep) => draft.set({ keep })} />
            {draft.value.keep ? <Text label="Name for the saved entry (optional)" name="keepName" value={draft.value.keepName} set={(keepName) => draft.set({ keepName })} /> : null}
          </> : null}
        </CommonFields>


        {!bill && linked ? <p className="notice">Linked to the bill "{linked.data.name}" for {showDate(any.f.due.split(':')[1]!)}. <button type="button" className="link" onClick={() => set(withPart(any, { due: '' }))}>Remove the link</button></p> : null}
        {bill ? <Tick name="whole" label={`This completes the bill for ${showDate(bill.date)}`} on={draft.value.whole} set={(whole) => draft.set({ whole })}
          help={size !== null && size < left ? `This is ${showMoney(left - size, currency)} less than expected. Untick this if more will be added later.` : 'Untick this if more will be added later.'} /> : null}

        <div className="save-bar"><Busy text={job.busy} /><Problem text={job.problem} />
          <button className="main" disabled={!!job.busy || old}>Save</button>
          {entry || bill || any.is !== 'form' ? null : <button type="button" disabled={!!job.busy} onClick={() => save(true)}>Save and new</button>}
        </div>
      </form>
      {entry ? <div className="after"><div className="row tight"><a className="button" href={'#/new?copy=' + entry.id} onClick={(e) => {
        e.preventDefault();
        swap('/new?copy=' + entry.id);
      }}><Copy size={18} aria-hidden="true" /> Make a copy</a>
        {['expense', 'income', 'transfer'].includes(entry.kind) ? <a className="button" data-make-recurring href={'#/recurring?from=' + entry.id}><Repeat2 size={18} aria-hidden="true" /> Make this recurring</a> : null}</div><LinkedNotes view={view} entry={entry.id} /><TrashEntry entry={entry} after={() => draft.clear()} /></div> : null}
    </>
  );
}

function EmployerPart({ view, value, set }: { view: Overview; value: Employer; set: (p: Partial<Employer>) => void }) {
  const { currency } = view.settings;
  const kinds = choices(view.accounts, (a) => a.type === 'benefit', value.other);
  return (
    <>
      <Tick name="employer" label="Add my employer's EPF share too" help="Add only the part shown in your EPF. Do not add the EPS share. This is not part of your take-home pay." on={value.on} set={(on) => set({ on })} />
      {value.on ? <div className="part grid">
        <Money label="Employer's EPF share" name="employerAmount" currency={currency} value={value.amount} set={(amount) => set({ amount })} />
        <Choose label="Added to" name="employerAccount" value={value.account} set={(account) => set({ account })} options={choices(view.accounts, (a) => groupOf(a.type) === 'own', value.account)} />
        {kinds.length ? <Choose label="Type of payment" name="employerOther" value={value.other} set={(other) => set({ other })} options={kinds} />
          : <Field label="Type of payment">{(id) => <p id={id}>{addLink('benefit', 'Add "Employer EPF" first')}. Your typing here is kept.</p>}</Field>}
      </div> : null}
    </>
  );
}

function help(a: Account | undefined, side: 'from' | 'to'): string {
  if (!a) return '';
  if (a.type === 'card' && side === 'to') return 'This pays the card bill. What you bought was already counted as spending.';
  if (a.type === 'lent') return side === 'to' ? 'This raises how much this person owes you.' : 'This is money this person paid back.';
  if (a.type === 'borrowed') return side === 'to' ? 'This is money you paid back.' : 'This raises how much you owe.';
  if (a.type === 'loan') return side === 'from' ? 'This is new loan money. It raises what you owe.' : '';
  if (a.type === 'advance') return side === 'from' ? 'This is a new advance. It is not income until you earn it.' : 'This is an advance you paid back.';
  return a.locked && groupOf(a.type) === 'own' ? 'This money is locked, so it is not shown as ready to spend.' : '';
}

/* Fill the form from a bank SMS or UPI app message the person pastes (owner 6 Dec 2026). Read on this device only; the person checks
   the form and saves it as usual. The account is found by the last numbers in its name or note; the category by a shop or person
   given one before. */
function PasteMessage({ view, f, set, open: startOpen, attach }: { view: Overview; f: Form; set: (p: Partial<Form>) => void; open: boolean; attach: (row: Awaited<ReturnType<typeof prepare>>) => void }) {
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);
  /* Share › NSBudget from Messages or the gallery: the service worker kept the text or photo (owner 6 Dec 2026) */
  useEffect(() => {
    if (!location.hash.includes('shared=1') || !('caches' in window)) return;
    void (async () => {
      const keep = await caches.open('share-nsbudget-app');
      const t = await keep.match(new URL('shared-text', location.href).href);
      const p = await keep.match(new URL('shared-photo', location.href).href);
      await keep.delete(new URL('shared-text', location.href).href);
      await keep.delete(new URL('shared-photo', location.href).href);
      if (p && hooks.ocr) photo(new File([await p.blob()], decodeURIComponent(p.headers.get('X-Name') || 'photo.jpg'), { type: p.headers.get('Content-Type') || 'image/jpeg' }));
      else if (t) { const text = await t.text(); setText(text); fill(text); }
    })();
  }, []);
  const { currency } = view.settings;
  /* a photo is read for a while: the form as it is then, not as it was when the photo was picked */
  const now = useRef(f);
  now.current = f;
  const SPLIT_NOTE = ' This entry is split, so type the amount of each part.';
  const fill = (t: string): void => {
    const m = readMessage(t);
    if (!m.amount) { setNote('No amount was found in this message. Paste the whole message from your bank or UPI app.'); return; }
    use(m, 'the message');
  };
  /* a bank message or a payment screenshot, read into the form */
  const use = (m: ReturnType<typeof readMessage>, from: string): void => {
    const live = view.accounts.filter((a) => a.state === 'live');
    const acct = m.last4 ? live.find((a) => isMoney(a) && (a.name + ' ' + a.note).includes(m.last4)) : undefined;
    const name = brandOf(m.payee)?.name ?? m.payee;
    const core = nameKey(name);
    const known = core ? view.extras.find((x): x is ExtraOf<'payee'> => x.kind === 'payee' && nameKey(x.data.name) === core) : undefined;
    const cat = known?.data.account ? view.byId.get(known.data.account) : undefined;
    const form = now.current;
    const split = form.parts.length > 1;
    const p: Partial<Form> = { amount: plainMoney(m.amount, currency), payee: name, ...(m.date && { date: m.date }), ...(m.ref && !form.note && { note: 'Ref ' + m.ref }), ...(acct && { account: acct.id }) };
    /* a remembered category never replaces one already chosen */
    if (m.dir === 'in') { p.tab = 'income'; if (cat?.type === 'income' && !form.income) p.income = cat.id; }
    else { p.tab = 'spend'; if (cat?.type === 'expense' && !split && !form.parts[0]?.account) p.parts = [{ account: cat.id, amount: '' }]; }
    set(p);
    setOpen(false);
    setText('');
    setNote(`Filled from ${from}: ${m.dir === 'in' ? 'money in' : 'money out'} ${showMoney(m.amount, currency)}${name ?', ' + name : ''}${m.date ? ', ' + showDate(m.date) : ''}${acct ? ', ' + acct.name : m.last4 ? ` (no account ending ${m.last4} found: choose it)` : ''}. Check it and save.${split && p.tab === 'spend' ? SPLIT_NOTE : ''}`);
  };
  /* A bill photo (NSBudget only): the text is read on this device, the total, date and shop fill the form, the photo is attached. */
  const [reading, setReading] = useState('');
  const photo = (file: File): void => {
    setNote('');
    setReading('Getting the photo ready…');
    void (async () => {
      try {
        const row = await prepare(file);
        attach(row);
        setReading('Reading the bill… (the first time takes longer)');
        const ocr = await hooks.ocr!();
        const text = await ocr.readPhoto(row.blob, (p) => setReading(`Reading the bill… ${Math.round(p * 100)}%`));
        /* a payment screenshot from PhonePe, Google Pay, Paytm or a bank app (7 Dec 2026): read like a bank message */
        const pay = readPayScreen(text);
        if (pay?.amount) { use(pay, 'the payment screenshot'); return; }
        const b = readBill(text);
        const form = now.current;
        const split = form.parts.length > 1;
        const p: Partial<Form> = { tab: 'spend', ...(b.amount && { amount: plainMoney(b.amount, currency) }), ...(b.shop && !form.payee && { payee: b.shop }), ...(b.date && { date: b.date }) };
        const known = b.shop ? view.extras.find((x): x is ExtraOf<'payee'> => x.kind === 'payee' && nameKey(x.data.name) === nameKey(b.shop)) : undefined;
        const cat = known?.data.account ? view.byId.get(known.data.account) : undefined;
        if (cat?.type === 'expense' && !split && !form.parts[0]?.account) p.parts = [{ account: cat.id, amount: '' }];
        set(p);
        setNote(b.amount ? `Read from the photo: ${showMoney(b.amount, currency)}${b.shop ? ', ' + b.shop : ''}${b.date ? ', ' + showDate(b.date) : ''}. The photo is attached. Check it and save.${split ? SPLIT_NOTE : ''}` : 'The total could not be read from this photo. The photo is attached; type the amount. A sharp, straight photo in good light reads best.');
      } catch (e) {
        setNote('The photo could not be read: ' + ((e as Error).message || 'try again') + '.');
      } finally {
        setReading('');
      }
    })();
  };
  /* Voice (owner 6 Dec 2026): the phone's own speech recognition turns what is said into text, read here into the form */
  type Rec = { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onerror: () => void; onend: () => void };
  const SR = (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;
  const heard = (said: string): void => {
    const live = view.accounts.filter((a) => a.state === 'live');
    const s = readSpoken(said, { out: live.filter((a) => a.type === 'expense'), in: live.filter((a) => a.type === 'income'), money: live.filter(isMoney) });
    const p: Partial<Form> = { tab: s.dir === 'in' ? 'income' : s.dir === 'move' ? 'move' : 'spend', ...(s.amount && { amount: plainMoney(s.amount, currency) }), ...(s.account && { account: s.account }), ...(s.payee && { payee: s.payee }), ...(s.to && { to: s.to }), ...(s.back && { date: addDays(today(), -1) }) };
    if (s.category && s.dir !== 'move') { if (s.dir === 'in') p.income = s.category; else p.parts = [{ account: s.category, amount: '' }]; }
    set(p);
    const split = p.tab === 'spend' && !p.parts && now.current.parts.length > 1;
    setNote(s.amount ? `Heard: "${said}". Check it and save.${split ? SPLIT_NOTE : ''}` :`Heard: "${said}". No amount was heard; type it, or try again, for example "200 on tea, cash".`);
  };
  /* told to Gullu (Buddy.tsx): #/new?say=<what was said> fills the form the same way */
  useEffect(() => {
    const [path = '', query = ''] = location.hash.split('?');
    const ask = new URLSearchParams(query);
    const said = ask.get('say');
    if (!said) return;
    heard(said);
    /* taken out of the address, so it is not read again over later corrections */
    ask.delete('say');
    history.replaceState(history.state, '', path + (ask.toString() ? '?' + ask.toString() : ''));
  }, []);
  const listen = (): void => {
    if (!SR) return;
    const rec = new SR();
    rec.lang = feel('hindi') ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => heard(e.results[0]![0].transcript);
    rec.onerror = () => setNote('Nothing was heard. Check that NSBudget may use the microphone, and try again.');
    rec.onend = () => setReading('');
    setNote('');
    setReading(feel('hindi') ? 'सुन रहा हूँ… जैसे बोलो "चाय पर 50, कैश"' : 'Listening… say for example "200 on tea, cash" or "chai pe 50"');
    rec.start();
  };
  if (!open) {
    return (
      <div className="paste-msg">
        <div className="row">
          {SR ? <button type="button" className="plain-button" data-voice onClick={listen}><Mic size={18} aria-hidden="true" />Say it</button> : null}
          <button type="button" className="plain-button" data-paste-open onClick={() => setOpen(true)}><MessageSquareText size={18} aria-hidden="true" />Bank message</button>
          {hooks.ocr ? <label className="button plain-button" data-bill-photo><Camera size={18} aria-hidden="true" />Bill photo<input type="file" accept="image/*" className="sr" name="billphoto" disabled={!!reading} onChange={(e) => { const fl = e.target.files?.[0]; e.target.value = ''; if (fl) photo(fl); }} /></label> : null}
        </div>
        {reading ? <p className="soft" role="status" data-reading>{reading}</p> : null}
        {note ? <p className="help" data-paste-note>{note}</p> : null}
      </div>
    );
  }
  return (
    <div className="paste-msg open" data-paste>
      <label htmlFor="paste-text"><strong>Paste the SMS or UPI app message</strong></label>
      <textarea id="paste-text" name="pastetext" ref={box} rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Rs.450.00 debited from A/c XX1234 on 05-12-26 to VPA shop@bank…" />
      <p className="help">Copy the message in your Messages or UPI app, then paste it here. It is read on this phone only and is not kept.</p>
      {note ? <p className="problem">{note}</p> : null}
      <div className="row">
        <button type="button" className="main" onClick={() => fill(text)} disabled={!text.trim()}>Fill the entry</button>
        {navigator.clipboard?.readText ? <button type="button" onClick={() => void navigator.clipboard.readText().then((t) => { setText(t); fill(t); }, () => setNote('NSBudget was not allowed to read the copied text. Paste it into the box instead.'))}>Paste and fill</button> : null}
        <button type="button" className="plain-button" onClick={() => { setOpen(false); setNote(''); }}>Close</button>
      </div>
    </div>
  );
}

/* Split a bill with friends (owner 6 Dec 2026): you paid the whole bill; your share is spending, theirs is money lent to them and
   shows in Loans and lending until they pay you back. Friends are the people you lend to; a new name becomes a new person there. */
function SplitFriends({ view, total, value, set }: { view: Overview; total: number; value: Friends; set: (p: Partial<Friends>) => void }) {
  const { currency } = view.settings;
  const people = view.accounts.filter((a) => a.state === 'live' && a.type === 'lent').map((a) => a.name).sort();
  const sh = value.on ? shares(total, value, currency) : null;
  const row = (i: number, p: Partial<Friend>): void => set({ list: value.list.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="friends" data-friends>
      <Tick name="friends" label="Split with friends" help="You paid the whole bill. Your share is spending; each friend's share is money they owe you, in Loans and lending." on={value.on} set={(on) => set({ on })} />
      {value.on ? <>
        <datalist id="friend-names">{people.map((n) => <option key={n} value={n} />)}</datalist>
        <Tick name="friendsequal" label="Split equally between everyone, you too" on={value.equal} set={(equal) => set({ equal })} />
        <ul className="friend-list">
          {value.list.map((x, i) => (
            <li key={i}>
              <label className="sr" htmlFor={'fr-' + i}>Friend {i + 1}</label>
              <input id={'fr-' + i} name={'friend' + i} list="friend-names" autoComplete="off" maxLength={80} placeholder="Friend's name" value={x.name} onChange={(e) => row(i, { name: e.target.value })} />
              {value.equal ? <span className="friend-share">{sh && x.name.trim() ? showMoney(sh.each[value.list.filter((y, j) => j < i && y.name.trim()).length]?.n ?? 0, currency) : ''}</span>
                : <input name={'friendamt' + i} inputMode="decimal" aria-label={`${x.name || 'Friend ' + (i + 1)}'s share`} placeholder="Share" value={x.amount} onChange={(e) => row(i, { amount: e.target.value })} />}
              {value.list.length > 1 ? <button type="button" className="icon plain-button" aria-label={`Remove ${x.name || 'this friend'}`} onClick={() => set({ list: value.list.filter((_, j) => j !== i) })}><X size={18} aria-hidden="true" /></button> : null}
            </li>
          ))}
        </ul>
        <button type="button" className="plain-button" onClick={() => set({ list: [...value.list, { name: '', amount: '' }] })}>Add a friend</button>
        {sh ? <p className={'help' + (sh.mine < 0 ? ' problem' : '')} data-split-mine={sh.mine}>{sh.mine < 0 ? "The friends' shares add up to more than the bill." : <>Your share: <strong>{showMoney(sh.mine, currency)}</strong> (spending). Lent: {sh.each.map((e) => `${e.name} ${showMoney(e.n, currency)}`).join(', ')}.</>}</p> : null}
      </> : null}
    </div>
  );
}

/* Spending during a trip or event (owner 6 Dec 2026): one tick adds its tag, so it counts towards that trip's budget. */
function TripTicks({ view, tags, set, date }: { view: Overview; tags: string; set: (t: string) => void; date: string }) {
  const trips = view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live' && x.data.how === 'trip' && x.data.start <= date && (!x.data.end || x.data.end >= date));
  if (!trips.length) return null;
  const list = tags.split(',').map((t) => t.trim()).filter(Boolean);
  return <>{trips.map((x) => {
    const tag = tripTag(x.data.name), on = list.map((t) => t.toLowerCase()).includes(tag);
    return <Tick key={x.id} name={'trip-' + tag} label={`Part of ${x.data.name}`} on={on} set={(v) => set((v ? [...list, tag] : list.filter((t) => t.toLowerCase() !== tag)).join(', '))} />;
  })}</>;
}

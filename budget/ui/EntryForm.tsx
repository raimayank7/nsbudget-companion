/* One form for every kind of entry. Bills and saved entries use the same parts. */
import { Copy, SplitSquareHorizontal, Trash2, X } from 'lucide-react';
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { apply, db, getDevice, newId, setDevice, type Command } from '../core/db';
import { addDays, sizeOf, type ExtraOf } from '../core/extras';
import { groupOf, RuleError, type Account, type Entry, type EntryFields } from '../core/model';
import { plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import { periodOf } from '../core/period';
import { listBills, usedWords, type Overview } from '../core/read';
import { employerBenefit, percentOf } from '../core/rules';
import {
  ACTIONS, build, buildPay, buildSpecial, choices, describe, emptyForm, emptyPay, emptySpecial, fitsAction, isMoney, KIND_NAMES, takeHome, toForm, toPay, toSpecial, whenOf,
  type Action, type Form, type Pay, type Special, type Tab,
} from './entry';
import { AttachPart, noPending, type Pending } from './Attach';
import { FileError, saveFiles } from '../core/files';
import { Amount, back, Busy, Choose, Field, Info, Loading, markNew, Money, Problem, refresh, saved, say, swap, Text, Tick, useData, useDraft, useJob, When } from './kit';
import { feel, getPref, isTouch } from './motion';
import { loadBudgets, type BudgetRow } from './Plans';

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
          const amount = plainMoney(percentOf(n, p, 100), currency);
          setNote(`PF: ${showMoney(readMoney(amount, currency, true)!, currency)}. It was added as a deduction.${pf ? '' : ' Choose where it went.'}`);
          set({ cuts: [...f.cuts, { account: pf?.id ?? '', amount }] });
        }}>Work out and add</button>
        <p>Not in your EPF passbook yet? Use an account of the type "Money due to you", such as "EPF waiting for passbook". When it appears in the passbook, transfer it to EPF. It is counted only once.</p>
        <p>{addLink('waiting', 'Add a waiting account')} · {addLink('savings', 'Add an EPF account')}</p>
      </details>
      <p className="notice" data-home={home ?? ''}>{home === null ? 'Take-home pay will appear here.' : <>Take-home pay: <strong>{showMoney(home, currency)}</strong></>}</p>
    </>
  );
}

/* ---- Date, name, tags and who paid ---- */

export function CommonFields({ view, value, set, noDate, children }: { view: Overview; value: Any; set: (a: Any) => void; noDate?: boolean; children?: ReactNode }) {
  const id = useId();
  const f = value.f;
  const refund = value.is === 'form' && value.f.tab === 'spend';
  const used = useData(usedWords, []);
  const people = view.extras.filter((x): x is ExtraOf<'payee'> => x.kind === 'payee');
  const names = [...new Set([...people.map((p) => p.data.name), ...(used?.payees ?? [])])];
  const change = (p: object): void => set(withPart(value, p));
  /* Fills in the usual category only if none is chosen. */
  const payee = (text: string): void => {
    const known = people.find((p) => p.data.name.trim().toLowerCase() === text.trim().toLowerCase());
    const cat = known ? view.byId.get(known.data.account) : undefined;
    if (value.is === 'form' && cat?.type === 'expense' && value.f.tab === 'spend' && value.f.parts.length === 1 && !value.f.parts[0]!.account) change({ payee: text, parts: [{ ...value.f.parts[0]!, account: cat.id }] });
    else if (value.is === 'form' && cat?.type === 'income' && value.f.tab === 'income' && !value.f.income) change({ payee: text, income: cat.id });
    else change({ payee: text });
  };
  const list = (name: string, items: string[]) => <datalist id={id + name}>{items.slice(0, 300).map((x) => <option key={x} value={x} />)}</datalist>;
  return (
    <>
      <div className="grid pair">
        {noDate ? null : <When name="date" value={f.date} set={(date) => change({ date })} />}
        <Text label="Shop or person" placeholder="Optional" name="payee" list={id + 'p'} value={f.payee} set={payee} />
      </div>
      {!noDate && f.date === today() ? <button type="button" className="link yesterday" onClick={() => change({ date: addDays(today(), -1) })}>Change date to yesterday</button> : null}
      <Text label="Note" placeholder="Optional" name="note" maxLength={500} value={f.note} set={(note) => change({ note })} />
      <details className="more" data-details open={!!(f.tags || f.who || (value.is === 'form' && value.f.refund)) || undefined}><summary>More details</summary>
        {refund ? <Tick label="This is a refund" help="It reduces spending, so it is not counted as income." name="refund" on={value.f.refund} set={(on) => change({ refund: on })} /> : null}
        <div className="grid">
          <Text label="Tags (optional)" name="tags" maxLength={340} help="Put commas between tags, such as: Diwali, Trip" list={id + 't'} value={f.tags} set={(tags) => change({ tags })} />
          <Text label="Who paid or received it? (optional)" name="who" maxLength={40} list={id + 'w'} value={f.who} set={(who) => change({ who })} />
        </div>
        {children}
      </details>
      {list('p', names)}{list('t', used?.tags ?? [])}{list('w', used?.who ?? [])}
    </>
  );
}

/* ---- New and changed entries ---- */

type Employer = { on: boolean; amount: string; account: string; other: string };
type Draft = { any: Any; saveId: string; id: string; rev: string; keep: boolean; keepName: string; whole: boolean; employer: Employer; files: Pending };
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

  const save = (another: boolean): void => void job.run('Saving…', async () => {
    const fields = buildAny(any, view.byId, currency);
    const commands: Command[] = [entry ? { do: 'entry.edit', id, rev, fields } : { do: 'entry.add', id, fields }];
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
        await saveFiles(id, files.add, files.remove);
      } catch (e) {
        fileProblem = e instanceof FileError ? `The entry was saved, but not its files: ${e.message}` : 'The entry was saved, but its files could not be saved. Attach them again.';
      }
    }
    markNew(id);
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
    if (padFirst && !draft.changed) setPad(1);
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
      <div className="form-head"><h1 tabIndex={-1}>{title}</h1>
        <button type="button" className="plain-button" disabled={!!job.busy} onClick={() => {
          draft.clear();
          back(bill ? '/bills' : '/entries');
        }}>Cancel</button></div>
      {bill ? <p className="notice" data-bill={bill.date}>Bill date: <strong>{showDate(bill.date)}</strong>. {bill.paid ? `${showMoney(bill.paid, currency)} of ${showMoney(bill.amount, currency)} has been added.` : `Usual amount: ${showMoney(bill.amount, currency)}.`} NSBudget keeps a record, but does not make the payment.</p> : null}
      {draft.changed && !job.busy ? <p className="help" data-draft>Not saved yet. Your typing is kept while the app is open.</p> : null}
      {old ? <div className="notice"><p>This entry has changed since you started editing it. Your typing has not been saved.</p>
        <button type="button" onClick={() => draft.clear(fresh(start))}>Use the newest version</button></div> : null}
      <form className="entry-form" onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}>
        <EntryDay value={any.f.date}><AnyFields view={view} value={any} set={set} tabs={tabs} first={first} links={links} pad={pad} /></EntryDay>

        {any.is === 'pay' && !entry ? <EmployerPart view={view} value={employer} set={(p) => draft.set({ employer: { ...employer, ...p } })} /> : null}
        <CommonFields view={view} value={any} set={set}>
          {!entry && !bill && !(any.is === 'form' && any.f.tab === 'unsure') ? <>
            <Tick name="keep" label="Save this for next time too" help="It will be under Bills and saved entries. It is never added by itself." on={draft.value.keep} set={(keep) => draft.set({ keep })} />
            {draft.value.keep ? <Text label="Name for the saved entry (optional)" name="keepName" value={draft.value.keepName} set={(keepName) => draft.set({ keepName })} /> : null}
          </> : null}
        </CommonFields>

        <AttachPart entry={entry?.id ?? ''} value={draft.value.files ?? noPending()} set={(files) => draft.set({ files })} />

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
      }}><Copy size={18} aria-hidden="true" /> Make a copy</a></div><TrashEntry entry={entry} after={() => draft.clear()} /></div> : null}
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

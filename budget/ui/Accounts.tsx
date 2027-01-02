/* Accounts and categories, with opening balances and typed values. */
import { LinkedNotes } from './Notes';
import { Banknote, ChevronRight, CreditCard, EyeOff, HandCoins, Handshake, Hourglass, House, Landmark, List, Lock, Pencil, PiggyBank, Receipt, Smartphone, Trash2, TrendingUp, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { apply, newId, type Command } from '../core/db';
import { groupOf, RuleError, type Account, type AccountFields, type AccountType, type Entry, type Value } from '../core/model';
import { plainMoney, readMoney, showDate, today } from '../core/money';
import { isUsed, listValues, openingOf, type Overview } from '../core/read';
import { openingBalance } from '../core/rules';
import { choices, isMoney, shown, TYPES, typeName, hasThread } from './entry';
import { EntryList } from './Entries';
import { Mark } from './icons';
import { LookField } from './Look';
import { Holdings } from './Holdings';
import { PayCard, PAY_TYPES } from './Pay';
import { ACCOUNT_BRANDS, brandOf, findBrands, type Brand } from '../data/brands';
import { hasKinds, KIND_GROUPS, kindOf, KINDS, OTHER_ICON, pickedName, type Kind } from './kinds';
import { CategoryTrend } from './Reports';
import { Amount, back, Busy, Field, Loading, Money, More, Problem, saved, say, Text, Tick, useData, useDraft, useJob, When } from './kit';

type Section = { name: string; types: AccountType[] };
const MONEY: Section[] = [
  { name: 'Everyday money', types: ['cash', 'bank', 'wallet'] },
  { name: 'Savings and investments', types: ['savings', 'investment'] },
  { name: 'Other things you own', types: ['thing'] },
  { name: 'Owed to you', types: ['lent', 'waiting'] },
  { name: 'What you owe', types: ['card', 'loan', 'borrowed', 'advance'] },
];
const CATEGORIES: Section[] = [
  { name: 'Income', types: ['income'] },
  { name: 'Paid by employer', types: ['benefit'] },
  { name: 'Spending', types: ['expense'] },
];

/* open is the account shown beside this list on a computer. */
export function AccountsPage({ view, categories, open = '' }: { view: Overview; categories: boolean; open?: string }) {
  const [hidden, setHidden] = useState(false);
  const { currency } = view.settings;
  const sections = categories ? CATEGORIES : MONEY;
  const ours = view.accounts.filter((a) => sections.some((s) => s.types.includes(a.type)));
  const some = ours.some((a) => a.hidden);
  const size = (a: Account): number => (categories ? shown(a, view.inMonth.get(a.id) ?? 0) : shown(a, view.worth.get(a.id)?.worth ?? view.balances.get(a.id) ?? 0));
  return (
    <>
      <div className="head">{open ? <h2 className="page-name">{categories ? 'Categories' : 'Accounts'}</h2> : <h1 tabIndex={-1}>{categories ? 'Categories' : 'Accounts'}</h1>}<a className="button main" href={categories ? '#/lists?list=E' : '#/add-account'}>{categories ? 'Add category' : 'Add account'}</a></div>
      <nav className="tabs two" aria-label="Accounts or categories">
        <a href="#/accounts" aria-current={categories ? undefined : 'page'}>Accounts</a><a href="#/categories" aria-current={categories ? 'page' : undefined}>Categories</a>
      </nav>
      {categories ? <p className="lead">Amounts are for this month.</p> : null}
      <div className={open ? '' : 'masonry'}>{sections.map((s) => {
        const all = choices(ours, (a) => s.types.includes(a.type), '').concat(hidden ? ours.filter((a) => a.hidden && s.types.includes(a.type)) : []);
        const total = ours.filter((a) => s.types.includes(a.type) && !a.apart).reduce((n, a) => n + size(a), 0);
        /* a section with only hidden accounts still shows its total */
        if (!all.length && !total) return null;
        return (
          <section key={s.name} className="list" aria-label={s.name}>
            <h2><span>{s.name}</span><Amount n={total} currency={currency} /></h2>
            <ul className="rows">{all.map((a) => (
              <li key={a.id}><a className="item" href={'#/account/' + a.id} data-account={a.id} data-name={a.name} aria-current={a.id === open ? 'page' : undefined}><Mark name={a.name} from={a.from} type={a.type} look={a.look} />
                <span className="text"><strong>{a.name}</strong><small>{s.types.length === 1 || a.name === typeName(a.type) ? '' : typeName(a.type)}
                  {a.locked ? <span className="mark"><Lock size={13} aria-hidden="true" /> Locked</span> : null}{a.hidden ? <span className="mark"><EyeOff size={13} aria-hidden="true" /> Hidden</span> : null}{a.apart ? <span className="mark" data-not-counted>Not counted</span> : null}</small></span>
                <Amount n={size(a)} currency={currency} /><ChevronRight size={18} aria-hidden="true" className="go" />
              </a></li>))}</ul>
          </section>
        );
      })}</div>
      {ours.length ? null : <p className="empty">Nothing here yet.</p>}
      {some ? <Tick label={categories ? 'Show hidden categories' : 'Show hidden accounts'} help="Hiding something does not take it out of your totals." on={hidden} set={setHidden} /> : null}
    </>
  );
}

const missing = (
  <><h1 tabIndex={-1}>Account not found</h1><p>It may be in Trash, or it may have been deleted.</p><a className="button" href="#/accounts">Open accounts</a></>
);

export function AccountPage({ view, id }: { view: Overview; id: string }) {
  const a = view.byId.get(id);
  const job = useJob();
  if (!a || a.state === 'trash' || groupOf(a.type) === 'system') return missing;
  const { currency } = view.settings;
  const w = view.worth.get(id);
  const balance = shown(a, view.balances.get(id) ?? 0);
  const valued = a.type === 'investment' || a.type === 'thing';
  const owes = groupOf(a.type) === 'owe';
  const isCategory = !isMoney(a);
  return (
    <>
      <p className="crumb">{typeName(a.type)}{a.locked ? ' · Locked' : ''}{a.hidden ? ' · Hidden' : ''}</p>
      <div className="head"><h1 tabIndex={-1}>{a.name}</h1><a className="button" href={`#/account/${id}/edit`}><Pencil size={17} aria-hidden="true" /> Change</a></div>
      <section className="hero plain-hero">
        <p>{isCategory ? 'All time' : valued ? (w ? 'Current value' : 'Amount put in') : owes ? (balance < 0 ? 'They owe you' : 'You owe') : 'Balance'}</p>
        <p className="huge" data-balance><Amount n={w ? w.worth : owes ? Math.abs(balance) : balance} currency={currency} /></p>
        {isCategory ? <p>This month: <Amount n={shown(a, view.inMonth.get(id) ?? 0)} currency={currency} /></p> : null}
        {w ? <p>{w.items ? `This is the total of your investment list. The newest value is from ${showDate(w.from!)}` : `You typed this value for ${showDate(w.from!)}`}{w.updated ? '' : ', and money added or taken out later is included. Not updated since'}. Amount put in, less money taken out: <Amount n={w.cost} currency={currency} />.</p> : null}
        {valued && !w ? <p>Type its current value below. NSBudget never downloads prices.</p> : null}
        {a.apart ? <p className="soft" data-apart>This account is not counted in what you own, owe or have ready to spend.</p> : null}
        {a.note ? <p>{a.note}</p> : null}
      </section>
      {!isCategory && hasThread(a) ? <p className="row"><a className="button" href={'#/debt/' + id}>Open debt thread</a></p> : null}
      {PAY_TYPES.includes(a.type) ? <PayCard view={view} account={a} /> : null}
      {a.type === 'expense' || a.type === 'income' ? <CategoryTrend key={id} id={id} name={a.name} currency={currency} income={a.type === 'income'} /> : null}
      {a.type === 'investment' ? <Holdings view={view} account={a} /> : null}
      {valued && !w?.items ? <Values view={view} account={a} /> : null}
      <LinkedNotes view={view} account={id} />
      <section className="bare" aria-labelledby="a-entries"><h2 id="a-entries"><List className="hi" aria-hidden="true" />Entries</h2><EntryList view={view} account={id} passbook /></section>
      <div className="after">
        <Problem text={job.problem} />
        <button type="button" className="danger" disabled={!!job.busy} onClick={() => void job.run('', async () => {
          const batch = newId();
          saved(await apply(batch, [{ do: 'account.trash', id, rev: a.rev }]));
          say('Moved to Trash.', batch);
          back('/accounts');
        })}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button>
      </div>
    </>
  );
}

function Values({ view, account }: { view: Overview; account: Account }) {
  const { currency } = view.settings;
  const list = useData(() => listValues(account.id), [account.id]);
  const [edit, setEdit] = useState<Value | null>(null);
  const [value, setValue] = useState('');
  const [date, setDate] = useState(today());
  const job = useJob();
  const stop = (): void => {
    setEdit(null);
    setValue('');
    setDate(today());
  };
  return (
    <section aria-labelledby="a-values">
      <h2 id="a-values"><TrendingUp className="hi" aria-hidden="true" />Value</h2>
      <form onSubmit={(e) => {
        e.preventDefault();
        void job.run('Saving…', async () => {
          const n = readMoney(value, currency, true);
          if (n === null) throw new RuleError('Type the value as a number, such as 25,000.');
          const fields = { account: account.id, date, value: n };
          saved(await apply(newId(), [edit ? { do: 'value.edit', id: edit.id, rev: edit.rev, fields } : { do: 'value.add', id: newId(), fields }]));
          say('Value saved.');
          stop();
        });
      }}>
        <div className="grid">
          <Money label="Total value" name="value" currency={currency} value={value} set={setValue} />
          <When label="Date of this value" name="valuedate" value={date} set={setDate} />
        </div>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row"><button className="main" disabled={!!job.busy}>{edit ? 'Save change' : 'Save value'}</button>{edit ? <button type="button" onClick={stop}>Cancel</button> : null}</div>
      </form>
      <ul className="rows simple">{(list ?? []).sort((a, b) => (a.date < b.date ? 1 : -1)).map((v) => (
        <li key={v.id} data-value={v.value}><span className="text">{showDate(v.date)}</span><Amount n={v.value} currency={currency} />
          <span className="row tight">
            <button type="button" aria-label={`Change the value for ${showDate(v.date)}`} onClick={() => {
              setEdit(v);
              setValue(plainMoney(v.value, currency));
              setDate(v.date);
            }}>Change</button>
            <button type="button" aria-label={`Move the value for ${showDate(v.date)} to Trash`} disabled={!!job.busy} onClick={() => void job.run('', async () => {
              const batch = newId();
              saved(await apply(batch, [{ do: 'value.trash', id: v.id, rev: v.rev }]));
              if (edit?.id === v.id) stop();
              say('Moved to Trash.', batch);
            })}><Trash2 size={17} aria-hidden="true" /></button>
          </span></li>))}</ul>
    </section>
  );
}

/* ---- The form ---- */

type Draft = { fields: AccountFields; opening: string; other: boolean; from: string; rev: string; openRev: string; saveId: string; id: string; openId: string };

export function AccountForm({ view, id, type, kind = '' }: { view: Overview; id: string; type: string; kind?: string }) {
  const a = id ? view.byId.get(id) : undefined;
  const found = useData(async () => (id ? { opening: (await openingOf(id)) ?? null, used: await isUsed(id) } : { opening: null, used: false }), [id]);
  if (id && (!a || a.state === 'trash' || groupOf(a.type) === 'system')) return missing;
  if (!found) return <Loading />;
  if (!id && !TYPES.some((x) => x.type === type)) return <AddChooser />;
  const t = TYPES.find((x) => x.type === type)?.type ?? a?.type ?? 'bank';
  if (!id && hasKinds(t) && !kind) return <KindChooser type={t} />;
  const k = id ? undefined : kindOf(kind, t);
  return <TheForm key={kind} view={view} account={a ?? null} opening={found.opening} used={found.used} type={t} kind={k} />;
}

/* Step 1 of adding (owner 11 Dec 2026: adding an account was too complicated): say what it is in everyday words, then a short
   form asks only the name and how much is in it. Everything else waits under More options. */
type Pick = { type: AccountType; name: string; sub: string; icon: LucideIcon; colour: string };
const PICKS: { group: string; items: Pick[] }[] = [
  { group: 'Money you have', items: [
    { type: 'bank', name: 'Bank account', sub: 'Savings or current account', icon: Landmark, colour: 'c1' },
    { type: 'cash', name: 'Cash', sub: 'Notes and coins', icon: Banknote, colour: 'c5' },
    { type: 'wallet', name: 'Wallet or prepaid card', sub: 'Money kept in a payment app or on a card', icon: Smartphone, colour: 'c7' }] },
  { group: 'Savings and investments', items: [
    { type: 'savings', name: 'Savings', sub: 'FD, RD, PPF, EPF and similar', icon: PiggyBank, colour: 'c4' },
    { type: 'investment', name: 'Investment', sub: 'Mutual funds, shares, NPS, LIC and other policies', icon: TrendingUp, colour: 'c3' },
    { type: 'thing', name: 'Something you own', sub: 'Home, vehicle, jewellery', icon: House, colour: 'c8' }] },
  { group: 'Money you owe', items: [
    { type: 'card', name: 'Credit card or pay later', sub: 'Buying with it raises what you owe', icon: CreditCard, colour: 'c2' },
    { type: 'loan', name: 'Loan', sub: 'Home, vehicle, personal or education loan', icon: Landmark, colour: 'c6' },
    { type: 'borrowed', name: 'Borrowed money or an unpaid bill', sub: 'One for each person or bill', icon: Handshake, colour: 'c3' },
    { type: 'advance', name: 'Advance you received', sub: 'You owe it until you earn it or pay it back', icon: Receipt, colour: 'c7' }] },
  { group: 'Money owed to you', items: [
    { type: 'lent', name: 'Money you lent', sub: 'One for each person', icon: HandCoins, colour: 'c5' },
    { type: 'waiting', name: 'Money due to you', sub: 'Such as a deposit to get back', icon: Hourglass, colour: 'c1' }] },
];
/* the words after "Add " for each type */
const A_OR_AN: Partial<Record<AccountType, string>> = { bank: 'a bank account', cash: 'cash', wallet: 'a wallet or prepaid card', savings: 'savings', investment: 'an investment',
  thing: 'something you own', card: 'a credit card or pay later', loan: 'a loan', borrowed: 'borrowed money or an unpaid bill', advance: 'an advance you received',
  lent: 'money you lent', waiting: 'money due to you' };

function AddChooser() {
  return (
    <div className="add-chooser">
      <h1 tabIndex={-1}>What are you adding?</h1>
      {PICKS.map((g) => (
        <div key={g.group} role="group" aria-labelledby={'ch-' + g.group.replace(/\W+/g, '')}>
          <h2 className="list-head" id={'ch-' + g.group.replace(/\W+/g, '')}>{g.group}</h2>
          <ul className="rows menu">{g.items.map(({ type, name, sub, icon: Icon, colour }) => (
            <li key={type}><a className="item" href={'#/add-account?type=' + type} data-add-type={type}>
              <span className={'badge ' + colour}><Icon size={20} aria-hidden="true" /></span>
              <span className="text"><strong>{name}</strong><small>{sub}</small></span>
              <ChevronRight size={18} className="go" aria-hidden="true" /></a></li>))}</ul>
        </div>))}
      <p className="help">Adding many at once? <a href="#/lists?list=S">Choose from the ready-made list</a>. Spending and income categories are under <a href="#/categories">Categories</a>.</p>
    </div>
  );
}

/* Step 1b (owner 18 Dec 2026): Savings and Investment ask what kind it is, so a policy, a fund or a PPF is easy to find. */
function KindChooser({ type }: { type: 'savings' | 'investment' }) {
  const what = type === 'savings' ? 'savings' : 'investment';
  return (
    <div className="add-chooser" data-kinds={type}>
      <p className="crumb"><a href="#/add-account">‹ Back to What are you adding?</a></p>
      <h1 tabIndex={-1}>What kind of {what}?</h1>
      {KIND_GROUPS[type].map((g) => (
        <div key={g.group} role="group" aria-labelledby={'kg-' + g.group.replace(/\W+/g, '')}>
          <h2 className="list-head" id={'kg-' + g.group.replace(/\W+/g, '')}>{g.group}</h2>
          <ul className="rows menu">{g.ids.map((id) => KINDS.find((k) => k.id === id && k.type === type)!).map(({ id, name, sub, icon: Icon, colour }) => (
            <li key={id}><a className="item" href={`#/add-account?type=${type}&kind=${id}`} data-kind={id}>
              <span className={'badge ' + colour}><Icon size={20} aria-hidden="true" /></span>
              <span className="text"><strong>{name}</strong><small>{sub}</small></span>
              <ChevronRight size={18} className="go" aria-hidden="true" /></a></li>))}</ul>
        </div>))}
      <ul className="rows menu"><li><a className="item" href={`#/add-account?type=${type}&kind=other`} data-kind="other">
        <span className="badge c4"><OTHER_ICON size={20} aria-hidden="true" /></span>
        <span className="text"><strong>Something else</strong><small>Type any name yourself</small></span>
        <ChevronRight size={18} className="go" aria-hidden="true" /></a></li></ul>
      <p className="help">Not here? <a href={type === 'savings' ? '#/lists?list=S' : '#/lists?list=V'}>Search over 100 kinds in the ready-made list</a>.</p>
    </div>
  );
}

/* Quick picks for a kind: insurers, fund houses, brokers or scheme names. A company with a logo in the app shows it. */
function KindPicks({ kind, text, pick }: { kind: Kind; text: string; pick: (name: string) => void }) {
  const names = [...(kind.post ? ['Post office'] : []), ...(kind.names ?? [])];
  if (!names.length) return null;
  const typed = text.trim().toLowerCase();
  /* a name inside the typed words counts only as a whole word: "LIC" is not in "policy" */
  const spaced = (t: string): string => ` ${t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const found = typed && !kind.whole ? names.filter((n) => n.toLowerCase().includes(typed) || spaced(typed).includes(spaced(n))) : names;
  const list = found.length ? found : names;
  const label = kind.picksLabel ?? (kind.names?.length ? 'Or tap one:' : 'Or at a post office:');
  return (
    <div className="brands" role="group" aria-label="Quick picks">
      <p className="soft">{label}</p>
      <div>{list.map((n) => {
        const b = brandOf(n);
        return <button key={n} type="button" className="brand-pick" data-pick={n} onClick={() => pick(n)}>
          {b ? <span className={'badge logo'}><img src={b.file} alt="" width="24" height="24" /></span>
            : <span className={'badge initials ' + kind.colour} aria-hidden="true">{n.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0]).join('').slice(0, 3).toUpperCase()}</span>}{n}</button>;
      })}</div>
    </div>
  );
}

/* After adding, go back past the "What are you adding?" and "What kind?" steps, to where adding started. */
const isChooser = (h: string): boolean => h === '#/add-account' || /^#\/add-account\?type=(savings|investment)$/.test(h);
function leave(otherwise: string): void {
  const again = (): void => {
    window.removeEventListener('hashchange', again);
    if (isChooser(location.hash)) leave(otherwise);
  };
  window.addEventListener('hashchange', again);
  back(otherwise);
}

const NAME_HINT: Partial<Record<AccountType, string>> = { bank: 'Such as SBI or HDFC Bank', cash: 'Such as Cash or Shop cash', wallet: 'Such as Paytm wallet', savings: 'Such as PPF or SBI FD',
  investment: 'Such as Mutual funds', thing: 'Such as Car or Gold', card: 'Such as HDFC credit card', loan: 'Such as Home loan', borrowed: 'Name of the person or bill', lent: 'Name of the person',
  waiting: 'Such as Rent deposit', advance: 'Name of the person', expense: 'Such as Groceries', income: 'Such as Salary' };
/* asked in everyday words: what is in it (or owed) on the chosen day, usually today */
function amountLabel(t: AccountType, from: string): string {
  const when = from === today() ? 'today' : 'on ' + showDate(from);
  if (t === 'lent' || t === 'waiting') return `How much is owed to you ${when}?`;
  if (groupOf(t) === 'owe') return `How much do you owe ${when}?`;
  if (t === 'thing' || t === 'investment') return `What is it worth ${when}?`;
  return `How much is in it ${when}?`;
}

/* Tap a bank or app to use its name, and its logo is shown. Typing a few letters shows the ones that fit. */
function Brands({ text, pick }: { text: string; pick: (x: Brand) => void }) {
  const found = text.trim() ? findBrands(text) : ACCOUNT_BRANDS.slice(0, 8);
  if (!found.length) return null;
  return (
    <div className="brands" role="group" aria-label={text.trim() ? 'Banks and apps that fit' : 'Popular banks'}>
      <p className="soft">{text.trim() ? 'Is it one of these?' : 'Or tap your bank:'}</p>
      <div>{found.map((x) => <button key={x.name} type="button" className="brand-pick" onClick={() => pick(x)}><span className="badge logo"><img src={x.file} alt="" width="24" height="24" /></span>{x.name}</button>)}</div>
    </div>
  );
}

function TheForm({ view, account, opening, used, type, kind }: { view: Overview; account: Account | null; opening: Entry | null; used: boolean; type: AccountType; kind?: Kind }) {
  const { currency } = view.settings;
  const start = (): Draft => {
    const line = opening?.lines.find((l) => l.account === account!.id);
    const owe = account ? groupOf(account.type) === 'owe' : false;
    return {
      fields: account ? { name: account.name, type: account.type, currency: account.currency, from: account.from, locked: account.locked, hidden: account.hidden, note: account.note, ...(account.apart && { apart: true as const }), ...(account.look && { look: account.look }) }
        : { name: '', type, currency, from: '', locked: kind?.locked ?? false, hidden: false, note: '' },
      opening: line ? plainMoney(Math.abs(line.value), currency) : '', other: line ? (owe ? line.value > 0 : line.value < 0) : false, from: opening?.date ?? today(),
      rev: account?.rev ?? '', openRev: opening?.rev ?? '', saveId: newId(), id: account?.id ?? newId(), openId: opening?.id ?? newId(),
    };
  };
  const draft = useDraft<Draft>(account ? 'account ' + account.id : 'new account ' + type + (kind ? ' ' + kind.id : ''), start);
  const d = draft.value;
  const f = d.fields;
  const set = (p: Partial<AccountFields>): void => draft.set({ fields: { ...f, ...p } });
  const job = useJob();
  const [done, setDone] = useState(false);
  const old = !done && (d.rev !== (account?.rev ?? '') || d.openRev !== (opening?.rev ?? ''));
  const group = groupOf(f.type);
  const money = group === 'own' || group === 'owe';
  const what = money ? 'account' : 'category';
  /* A used account can never change its type. A new category stays a category, and a new account stays an account. */
  const types = TYPES.filter((x) => (['own', 'owe'].includes(groupOf(x.type)) === money));

  const save = (): void => void job.run('Saving…', async () => {
    if (!f.name.trim()) throw new RuleError(`Type a name for this ${what}.`);
    const n = money && d.opening.trim() ? readMoney(d.opening, currency, true) : 0;
    if (n === null) throw new RuleError('Type the opening balance as a number, such as 12,500.');
    const commands: Command[] = [];
    const same = account && JSON.stringify({ ...f, name: f.name.trim() }) === JSON.stringify(start().fields);
    if (!account) commands.push({ do: 'account.add', id: d.id, fields: f });
    else if (!same) commands.push({ do: 'account.edit', id: d.id, rev: d.rev, fields: f });
    const signed = (group === 'owe') === d.other ? n : -n;
    if (n) {
      const fields = openingBalance(d.from, d.id, signed);
      if (!opening) commands.push({ do: 'entry.add', id: d.openId, fields });
      else if (opening.date !== fields.date || opening.lines.find((l) => l.account === d.id)!.value !== signed) commands.push({ do: 'entry.edit', id: opening.id, rev: d.openRev, fields });
    } else if (opening) commands.push({ do: 'entry.trash', id: opening.id, rev: d.openRev });
    if (commands.length) saved(await apply(d.saveId, commands));
    setDone(true);
    draft.clear();
    say(account ? 'Changes saved.' : money ? 'Account added.' : 'Category added.');
    leave(money ? '/accounts' : '/categories');
  });

  return (
    <>
      <h1 tabIndex={-1}>{account ? `Change ${what}` : kind ? `Add ${kind.title}` : money ? `Add ${A_OR_AN[f.type] ?? what}` : `Add ${what}`}</h1>
      {!account && money ? <p className="crumb">{hasKinds(type) ? <a href={'#/add-account?type=' + type}>‹ Other kinds of {type === 'savings' ? 'savings' : 'investment'}</a>
        : <a href="#/add-account">Something else? Choose again</a>}</p> : null}
      {draft.changed && !job.busy ? <p className="soft">Not saved yet. What you typed is kept while the app is open.</p> : null}
      {old ? <div className="notice"><p>This {what} has changed since you started editing it.</p><button type="button" onClick={() => draft.clear()}>Use the newest version</button></div> : null}
      <form onSubmit={(e) => {
        e.preventDefault();
        save();
      }}>
        <Text label="Name" name="name" placeholder={kind?.hint ?? NAME_HINT[f.type] ?? ''} value={f.name} set={(name) => set({ name })} />
        {kind && !kind.banks ? <KindPicks kind={kind} text={f.name} pick={(n) => set({ name: pickedName(kind, n, f.name) })} />
          /* what was typed only searched for the bank, so it is not kept after the picked name */
          : kind?.banks && !brandOf(f.name) && !/post office/i.test(f.name) ? <><Brands text={f.name} pick={(x) => set({ name: pickedName(kind, x.name, '') })} />
            <KindPicks kind={{ ...kind, names: [] }} text={f.name} pick={(n) => set({ name: pickedName(kind, n, f.name) })} /></>
          : !kind && ['bank', 'wallet', 'savings', 'investment', 'card', 'loan'].includes(f.type) && !brandOf(f.name) ? <Brands text={f.name} pick={(x) => set({ name: x.name })} /> : null}
        {money ? <div className="big-money"><Money label={amountLabel(f.type, d.from)} name="opening" currency={currency} value={d.opening} set={(x) => draft.set({ opening: x })}
          help={kind?.valueHelp ?? 'Leave it empty if it is 0. Add only entries after this, so the balance matches.'} /></div> : null}
        {kind ? <p className="help kind-tip" data-kind-tip>{kind.tip}</p> : null}
        <LookField name={f.name} from={f.from} type={f.type} value={f.look} set={(look) => {
          const { look: _, ...rest } = f;
          draft.set({ fields: look ? { ...rest, look } : rest });
        }} />
        <More name="account" open={!!account || d.other || f.locked || !!f.note || !!f.apart || f.hidden || (money && d.from !== today())}>
          <Field label="Type" help={used ? 'The type cannot change because this has already been used.' : TYPES.find((x) => x.type === f.type)?.help}>{(x, h) => (
            <select id={x} name="type" aria-describedby={h} value={f.type} disabled={used} onChange={(e) => {
              const next = e.target.value as AccountType;
              const { apart, ...rest } = f;
              draft.set({ fields: { ...rest, type: next, locked: groupOf(next) === 'own' && f.locked, ...(apart && ['own', 'owe'].includes(groupOf(next)) && { apart }) } });
            }}>{types.map((t) => <option key={t.type} value={t.type}>{t.name}</option>)}</select>)}
          </Field>
          {money ? <>
            <When label="Date of that amount" name="from" value={d.from} set={(from) => draft.set({ from })} help="Usually today. Choose an earlier date to add older entries after it." />
            {d.opening.trim() ? <Tick name="other" on={d.other} set={(other) => draft.set({ other })}
              label={group === 'owe' ? 'I had paid extra, so they owed me this amount' : 'This balance was below zero, such as an overdrawn account'} /> : null}
          </> : null}
          {group === 'own' ? <Tick name="locked" label="This money is locked" help="For example, PPF or a fixed deposit. It is never shown as ready to spend." on={f.locked} set={(locked) => set({ locked })} /> : null}
          <Text label="Note (optional)" name="note" maxLength={500} help="Do not type full card numbers, PINs or passwords." value={f.note} set={(note) => set({ note })} />
          {group === 'own' || group === 'owe' ? <Tick name="counted" label="Count this in my totals" help="Untick this for money you only look after, such as a club's account. Its entries still count as income or spending." on={!f.apart} set={(yes) => {
            const { apart: _, ...rest } = f;
            draft.set({ fields: yes ? rest : { ...rest, apart: true } });
          }} /> : null}
          <Tick name="hidden" label={`Hide this ${what}`} help="It is not offered for new entries. Hiding it does not change your totals or old entries." on={f.hidden} set={(hidden) => set({ hidden })} />
        </More>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy || old}>Save</button>
          <button type="button" disabled={!!job.busy} onClick={() => {
            draft.clear();
            back(money ? '/accounts' : '/categories');
          }}>Cancel</button></div>
      </form>
    </>
  );
}

/* Budgets and goals. */
import { ChevronLeft, ChevronRight, History, Lock, Mail, Pencil, Target, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { apply, newId, type Command } from '../core/db';
import { addMonths, carried, goalStates, planFor, planGroup, plannedMoves, type Carry, type ExtraOf, type Goal, type GoalState, type Plan, type PlanGroup } from '../core/extras';
import { groupOf, RuleError, type Account } from '../core/model';
import { decimals, plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import { getMonthStart, periodOf, periodRange } from '../core/period';
import { entriesBetween, monthTotals, type Overview } from '../core/read';
import { choices, typeName } from './entry';
import { Mark } from './icons';
import { GoalPot } from './Gullu';
import { Amount, Ask, back, Busy, Choose, Field, Info, Loading, Money, More, Problem, saved, say, swap, Text, useData, useDraft, useJob, When } from './kit';
import { getPref, setPref, steer, useSwipe } from './motion';

/* Calendar months always use their own name. */
export const plainMonth = (m: string): string => new Date(m + '-15T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const monthName = plainMonth;
/* The dates of a month that does not start on the 1st, such as "25 Nov to 24 Dec". */
export function monthDates(m: string): string {
  if (getMonthStart() === 1) return '';
  const [from, to] = periodRange(m);
  return `${showDate(from).slice(0, -5)} to ${showDate(to).slice(0, -5)}`;
}
export const moveMonth = (m: string, by: number): string => addMonths(m + '-01', by).slice(0, 7);
export const isMonthText = (m: string | null): m is string => !!m && /^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(m);

/* Goes one month back or forward. Both the buttons and swiping use this. */
export function useMonthStep(month: string, set: (m: string) => void): (by: 1 | -1) => void {
  return (by) => {
    const to = moveMonth(month, by);
    if (to < '1900-01' || to > '2199-12') return;
    steer(by > 0 ? 'next' : 'before');
    set(to);
  };
}

/* plain is for the calendar, which always shows whole calendar months. */
export function MonthBar({ month, set, id, plain = false }: { month: string; set: (m: string) => void; id: string; plain?: boolean }) {
  const step = useMonthStep(month, set);
  return (
    <div className="month">
      <button type="button" className="icon" aria-label="Month before" disabled={month <= '1900-01'} onClick={() => step(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
      <h2 id={id} aria-live="polite">{monthName(month)}{!plain && monthDates(month) ? <small data-dates>{monthDates(month)}</small> : null}</h2>
      <button type="button" className="icon" aria-label="Next month" disabled={month >= '2199-12'} onClick={() => step(1)}><ChevronRight size={20} aria-hidden="true" /></button>
    </div>
  );
}

/* ---- Budget sums for one month ---- */

export type BudgetRow = { account: Account | null; plan: Plan; carried: number; total: number; used: number; left: number; warn: boolean };
export type Budgets = { all: BudgetRow | null; spend: BudgetRow[]; save: BudgetRow[]; debt: BudgetRow[]; spending: number; unplanned: number };

export async function loadBudgets(view: Overview, month: string): Promise<Budgets> {
  const plans = view.extras.filter((x): x is ExtraOf<'plan'> => x.kind === 'plan').map((x) => x.data);
  const [totals, entries] = await Promise.all([monthTotals(), entriesBetween(...periodRange(month))]);
  const moved = plannedMoves(entries, (id) => view.byId.get(id));
  const cats = view.accounts.filter((a) => a.type === 'expense');
  const spentIn = (m: string): number => cats.reduce((n, a) => n + (totals.get(`${a.id}|${m}`) ?? 0), 0);
  const row = (account: Account | null, plan: Plan, used: number, spent: (m: string) => number): BudgetRow => {
    const extra = planGroup(account ?? undefined) === 'spend' || !account ? carried(plans, plan.account, month, spent) : 0;
    const total = plan.amount + extra;
    return { account, plan, carried: extra, total, used, left: total - used, warn: plan.warn > 0 && used > 0 && (total <= 0 || used * 100 >= total * plan.warn) };
  };
  const out: Budgets = { all: null, spend: [], save: [], debt: [], spending: spentIn(month), unplanned: 0 };
  const all = planFor(plans, 'all', month);
  if (all) out.all = row(null, all, out.spending, spentIn);
  for (const id of new Set(plans.map((p) => p.account))) {
    const a = view.byId.get(id);
    const plan = planFor(plans, id, month);
    const g = planGroup(a);
    if (!a || !plan || !g) continue;
    const spent = (m: string): number => totals.get(`${id}|${m}`) ?? 0;
    out[g].push(row(a, plan, g === 'spend' ? spent(month) : moved.get(id) ?? 0, spent));
  }
  for (const g of ['spend', 'save', 'debt'] as const) out[g].sort((a, b) => a.account!.name.localeCompare(b.account!.name));
  out.unplanned = out.spending - out.spend.reduce((n, r) => n + r.used, 0);
  return out;
}

export const barText = (r: BudgetRow, g: PlanGroup, currency: string): string => {
  if (g === 'spend') return r.left < 0 ? `${showMoney(-r.left, currency)} over` : `${showMoney(r.left, currency)} left`;
  return r.left > 0 ? `${showMoney(r.left, currency)} to go` : r.left < 0 ? `${showMoney(-r.left, currency)} more than planned` : 'Done';
};

function BudgetLine({ r, g, currency, month }: { r: BudgetRow; g: PlanGroup; currency: string; month: string }) {
  const name = r.account?.name ?? 'All spending';
  const bad = g === 'spend' && r.left < 0;
  const part = r.total > 0 ? Math.max(0, Math.min(1, r.used / r.total)) : r.used > 0 ? 1 : 0;
  return (
    <li className="budget" data-budget={name} data-left={r.left}>
      <div className="line"><Mark name={r.account?.name} from={r.account?.from ?? ''} type={r.account?.type ?? 'expense'} look={r.account?.look} /><span className="text"><strong>{name}</strong>
        <small>{g === 'spend' ? 'Spent' : g === 'save' ? 'Added' : 'Paid off'} {showMoney(r.used, currency)} of {showMoney(r.total, currency)}{r.carried ? `, including ${showMoney(r.carried, currency).replace('-', '−')} carried over` : ''}</small></span>
        <a className="button plain-button" href={`#/budget/${r.plan.account}?month=${month}`}><Pencil size={17} aria-hidden="true" /><span className="sr">Change {name}</span></a></div>
      <progress className={bad ? 'bad' : r.warn && g === 'spend' ? 'warn' : ''} max={1} value={part} aria-hidden="true" />
      <p className={bad ? 'over' : r.warn && g === 'spend' ? 'near' : 'soft'}>{bad ? `Over budget by ${showMoney(-r.left, currency)}` : `${r.warn && g === 'spend' ? 'Getting close: ' : ''}${barText(r, g, currency)}`}</p>
    </li>
  );
}

export function BudgetsPage({ view, month: asked }: { view: Overview; month: string | null }) {
  const month = isMonthText(asked) ? asked : periodOf(today());
  const { currency } = view.settings;
  const pick = (m: string): void => swap('/budgets?month=' + m);
  const swipe = useSwipe<HTMLElement>(useMonthStep(month, pick));
  const b = useData(() => loadBudgets(view, month), [view, month]);
  const sum = (rows: BudgetRow[]): number => rows.reduce((n, r) => n + r.plan.amount, 0);
  const spendPlan = b ? (b.all ? b.all.plan.amount : sum(b.spend)) : 0;
  const any = b && (b.all || b.spend.length || b.save.length || b.debt.length);
  const [env, setEnv] = useState(() => getPref('budget-view') === 'env');
  const pickView = (on: boolean): void => { setPref('budget-view', on ? 'env' : ''); setEnv(on); };
  const block = (title: string, g: PlanGroup, rows: BudgetRow[]) => (rows.length ? g === 'spend' && env ? <Envelopes key={g} rows={rows} currency={currency} month={month} /> : (
    <section key={g} aria-label={title}><h2>{title}</h2><ul className="plain">{rows.map((r) => <BudgetLine key={r.plan.account} r={r} g={g} currency={currency} month={month} />)}</ul></section>
  ) : null);
  return (
    <>
      <div className="head"><h1 tabIndex={-1}>Budgets</h1><a className="button main" href={`#/budget/new?month=${month}`}>Add budget</a></div>
      <section aria-labelledby="bm" className="turns" ref={swipe}>
        <MonthBar month={month} set={pick} id="bm" />
        {!b ? <Loading /> : <>
          {b.all ? <ul className="plain" aria-label="All spending"><BudgetLine r={b.all} g="spend" currency={currency} month={month} /></ul> : null}
          <dl className="three" data-planned={spendPlan + sum(b.save) + sum(b.debt)}>
            <div><dt>Spending plan</dt><dd><Amount n={spendPlan} currency={currency} /></dd></div>
            <div><dt>Saving plan</dt><dd><Amount n={sum(b.save)} currency={currency} /></dd></div>
            <div><dt>Debt payment plan</dt><dd><Amount n={sum(b.debt)} currency={currency} /></dd></div>
          </dl>
          {b.all && b.spend.length && sum(b.spend) !== b.all.plan.amount ? <p className="help">{sum(b.spend) > b.all.plan.amount ? `Your category budgets are ${showMoney(sum(b.spend) - b.all.plan.amount, currency)} more than your limit for all spending.` : `${showMoney(b.all.plan.amount - sum(b.spend), currency)} of your limit for all spending is not set aside for a category.`}</p> : null}
        </>}
      </section>
      {b && !any ? <p className="empty">No budgets for this month. Set a limit for all spending or one category, or plan how much to save or pay off.</p> : null}
      {b ? <>
        {b.spend.length ? <fieldset className="tabs two"><legend className="sr">Show spending budgets as</legend>{([[false, 'List'], [true, 'Envelopes']] as const).map(([v, t]) => <label key={t}><input type="radio" name="bview" checked={env === v} onChange={() => pickView(v)} /><span>{t}</span></label>)}</fieldset> : null}
        {block('Spending by category', 'spend', b.spend)}
        {b.spend.length && b.unplanned ? <p data-unplanned={b.unplanned}>Spending in categories without a budget: <strong>{showMoney(b.unplanned, currency).replace('-', '−')}</strong></p> : null}
        {block('Saving and investing', 'save', b.save)}
        {block('Debt payments', 'debt', b.debt)}
        {any ? <Info title="How budgets are counted"><ul>
          <li>Spending, saving and debt payments are separate, so nothing is counted twice. Money carried over is not included in the plan totals.</li>
          <li><strong>Spending:</strong> refunds reduce it. Interest and fees in loan payments are included.</li>
          <li><strong>Saving:</strong> money put in, less money taken out. Opening balances, interest and changes in value are not counted.</li>
          <li><strong>Debt payments:</strong> only money that reduced the debt. Interest and fees are under spending.</li>
        </ul></Info> : null}
      </> : null}
    </>
  );
}

type PlanDraft = { account: string; from: string; amount: string; carry: Carry; warn: string; saveId: string };

export function BudgetForm({ view, id, month }: { view: Overview; id: string; month: string | null }) {
  const { currency } = view.settings;
  const start = isMonthText(month) ? month : periodOf(today());
  const all = view.extras.filter((x): x is ExtraOf<'plan'> => x.kind === 'plan');
  const isNew = id === 'new';
  const now = isNew ? null : planFor(all.map((x) => x.data), id, start);
  const draft = useDraft<PlanDraft>(`budget ${id} ${start}`, () => ({
    account: isNew ? '' : id, from: start, amount: now ? plainMoney(now.amount, currency) : '', carry: now?.carry ?? 'no', warn: String(now?.warn ?? 80), saveId: newId(),
  }));
  const d = draft.value;
  const job = useJob();
  const a = view.byId.get(d.account);
  const g: PlanGroup = d.account === 'all' || !a ? 'spend' : planGroup(a) ?? 'spend';
  const mine = all.filter((x) => x.data.account === d.account).sort((x, y) => (x.data.from < y.data.from ? -1 : 1));
  const options = choices(view.accounts, (x) => planGroup(x) !== null, d.account);

  const write = async (amount: number, text: string): Promise<void> => {
    if (!d.account) throw new RuleError('Choose what this budget is for.');
    if (!isMonthText(d.from)) throw new RuleError('Choose the month it starts.');
    const warn = /^\d{1,3}$/.test(d.warn.trim()) ? Number(d.warn) : d.warn.trim() ? -1 : 0;
    if (warn < 0 || warn > 100) throw new RuleError('Type a warning percentage from 0 to 100.');
    const fields = { kind: 'plan' as const, data: { account: d.account, from: d.from, amount, carry: g === 'spend' ? d.carry : 'no' as Carry, warn } };
    const same = all.find((x) => x.data.account === d.account && x.data.from === d.from);
    saved(await apply(d.saveId, [same ? { do: 'extra.edit', id: same.id, rev: same.rev, fields } : { do: 'extra.add', id: newId(), fields }]));
    draft.clear();
    say(text);
    back('/budgets?month=' + start);
  };
  const title = d.account === 'all' ? 'All spending' : a?.name ?? '';
  /* from the month on the button, whatever "Starts in" shows; later changes go to Trash so they do not start it again */
  const stop = async (): Promise<void> => {
    const fields = { kind: 'plan' as const, data: { account: d.account, from: start, amount: 0, carry: 'no' as Carry, warn: 0 } };
    const same = mine.find((x) => x.data.from === start);
    const batch = newId();
    saved(await apply(batch, [same ? { do: 'extra.edit', id: same.id, rev: same.rev, fields } : { do: 'extra.add', id: newId(), fields },
      ...mine.filter((x) => x.data.from > start).map((x): Command => ({ do: 'extra.trash', id: x.id, rev: x.rev }))]));
    draft.clear();
    say('The budget was stopped.', batch);
    back('/budgets?month=' + start);
  };
  return (
    <>
      <h1 tabIndex={-1}>{isNew ? 'Add budget' : title}</h1>
      {draft.changed && !job.busy ? <p className="soft">Not saved yet. What you typed is kept while the app is open.</p> : null}
      <form onSubmit={(e) => {
        e.preventDefault();
        void job.run('Saving…', async () => {
          const n = readMoney(d.amount, currency);
          if (n === null) throw new RuleError('Type an amount above 0.');
          await write(n, 'Budget saved.');
        });
      }}>
        {isNew ? <Field label="What is it for?" help={a ? (g === 'spend' ? 'A limit for spending.' : g === 'save' ? 'How much you plan to put in.' : 'How much you plan to pay off, without interest or fees.') : 'Choose a category, or something you want to save or pay off.'}>{(x, h) => (
          <select id={x} name="account" aria-describedby={h} value={d.account} onChange={(e) => draft.set({ account: e.target.value })}>
            <option value="">Choose…</option><option value="all">All spending</option>
            {[...new Set(options.map((o) => o.type))].map((t) => <optgroup key={t} label={typeName(t)}>{options.filter((o) => o.type === t).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>)}
          </select>)}
        </Field> : null}
        <div className="big-money"><Money label="Amount for each month" name="amount" currency={currency} value={d.amount} set={(amount) => draft.set({ amount })} /></div>
        <p className="help" data-budget-plain>{`From ${new Date(d.from + '-15T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`}{g === 'spend' ? `, ${d.carry === 'no' ? 'starting fresh each month' : 'carrying over what is left'}${/^\d{1,3}$/.test(d.warn.trim()) && Number(d.warn) > 0 ? `, with a warning at ${Number(d.warn)}%` : ''}` : ''}. Change these under More options.</p>
        <More name="budget" open={!isNew}>
        <Field label="Starts in" help="It is used from this month until you change it. Earlier months keep their old budget.">{(x, h) => (
          <div className="grid" aria-describedby={h}>
            <select id={x} name="fromMonth" value={d.from.slice(5)} onChange={(e) => draft.set({ from: d.from.slice(0, 5) + e.target.value })}>{Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => <option key={m} value={m}>{new Date(`2026-${m}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'long' })}</option>)}</select>
            <select name="fromYear" aria-label="Year it starts" value={d.from.slice(0, 4)} onChange={(e) => draft.set({ from: e.target.value + d.from.slice(4) })}>{years(d.from).map((y) => <option key={y}>{y}</option>)}</select>
          </div>)}
        </Field>
        {g === 'spend' ? <>
          <Field label="At the end of the month">{(x) => (
            <select id={x} name="carry" value={d.carry} onChange={(e) => draft.set({ carry: e.target.value as Carry })}>
              <option value="no">Start fresh next month</option><option value="left">Carry over money that is left</option><option value="both">Carry over money left or overspent</option>
            </select>)}
          </Field>
          <Text label="Show a warning when this percentage is used" name="warn" inputMode="numeric" maxLength={3} value={d.warn} set={(warn) => draft.set({ warn })} help="Type 0 for no early warning." />
        </> : null}
        </More>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy}>Save</button>
          <button type="button" disabled={!!job.busy} onClick={() => {
            draft.clear();
            back('/budgets');
          }}>Cancel</button></div>
      </form>
      {!isNew && mine.length ? (
        <div className="after">
          <h2><History className="hi" aria-hidden="true" />Changes to this budget</h2>
          <ul className="plain">{mine.map((x) => <li key={x.id}>From {monthName(x.data.from)}: <strong>{x.data.amount ? showMoney(x.data.amount, currency) : 'stopped'}</strong></li>)}</ul>
          <div className="row">
            <Ask button={`Stop from ${monthName(start)}`} question="Stop this budget from this month? Earlier months will not change." yes="Stop it" disabled={!!job.busy} act={() => void job.run('', stop)} />
            <Ask button="Move all of it to Trash" danger question="Move this budget to Trash for every month, including earlier months?" yes="Move to Trash" disabled={!!job.busy} act={() => void job.run('', async () => {
              const batch = newId();
              saved(await apply(batch, mine.map((x): Command => ({ do: 'extra.trash', id: x.id, rev: x.rev }))));
              draft.clear();
              say('Moved to Trash.', batch);
              back('/budgets');
            })} />
          </div>
        </div>
      ) : null}
    </>
  );
}

function years(from: string): string[] {
  const y = Number(today().slice(0, 4));
  const list = new Set([Number(from.slice(0, 4)), ...Array.from({ length: 9 }, (_, i) => y - 4 + i)]);
  return [...list].sort().map(String);
}

/* ---- Goals ---- */

const worthIn = (view: Overview) => (id: string): number => view.worth.get(id)?.worth ?? view.balances.get(id) ?? 0;
export const loadGoals = (view: Overview): GoalState[] => goalStates(view.extras.filter((x): x is ExtraOf<'goal'> => x.kind === 'goal'), worthIn(view));
const percent = (n: number): string => (n / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + '%';

export function GoalsPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const goals = loadGoals(view);
  return (
    <>
      <div className="head"><h1 tabIndex={-1}>Goals</h1><a className="button main" href="#/goal/new">Add goal</a></div>
      <Info><p>Link all or part of your savings and investments. The same money is never used for two goals, and no money is moved. Goals do not show expected returns.</p></Info>
      {goals.length ? null : <p className="empty">No goals yet. Try emergency money, a home, education or travel.</p>}
      {goals.map((s) => {
        const d = s.goal.data;
        const done = Math.floor(Math.min(1, s.saved / d.target) * 100);
        return (
          <section key={s.goal.id} aria-label={d.name} data-goal={d.name} data-saved={s.saved}>
            <div className="line"><Mark from={d.from || 'J11'} tone="in" /><span className="text"><h2>{d.name}</h2><small>{showMoney(s.saved, currency)} of {showMoney(d.target, currency)}{d.by ? `, by ${showDate(d.by)}` : ''}</small></span>
              <a className="button plain-button" href={'#/goal/' + s.goal.id}><Pencil size={17} aria-hidden="true" /><span className="sr">Change {d.name}</span></a></div>
            <progress max={1} value={Math.min(1, s.saved / d.target)} aria-hidden="true" />
            <div className="goal-fill"><GoalPot fill={s.saved / d.target} />
            <p><strong>{done}%</strong>{s.saved >= d.target ? '. You have reached this goal.' : `. ${showMoney(d.target - s.saved, currency)} to go.`}{d.by && d.by < today() && s.saved < d.target ? ' The date has passed.' : ''}
              {/* how much a month gets there by the date (7 Dec 2026) */}
              {d.by && d.by > today() && s.saved < d.target ? (() => { const months = Math.max(1, Math.round((Date.parse(d.by) - Date.parse(today())) / (864e5 * 30.44))); return <small data-goal-month> About {showMoney(Math.ceil((d.target - s.saved) / months / 10 ** decimals(currency)) * 10 ** decimals(currency), currency)} a month gets you there by {showDate(d.by)}.</small>; })() : null}</p></div>
            {s.parts.length ? <ul className="plain">{s.parts.map((p) => {
              const a = view.byId.get(p.link.account);
              const w = view.worth.get(p.link.account);
              return (
                <li key={p.link.account}>{a?.name}: <strong>{showMoney(p.has, currency)}</strong> ({p.link.how === 'percent' ? percent(p.link.n) : 'fixed amount'})
                  {a?.locked ? <span className="mark"><Lock size={13} aria-hidden="true" /> Locked</span> : null}
                  {w?.from ? <small>Value from {showDate(w.from)}{w.updated ? '' : ', with later money added or taken out. Not updated since.'}</small> : null}
                  {p.short ? <small className="over">This account does not have enough for the full {showMoney(p.link.n, currency)}.</small> : null}</li>
              );
            })}</ul> : <p className="soft">No savings are linked yet.</p>}
            {d.note ? <p className="soft">{d.note}</p> : null}
          </section>
        );
      })}
    </>
  );
}

type GoalRow = { account: string; how: 'percent' | 'amount'; n: string };
type GoalDraft = { name: string; target: string; by: string; note: string; links: GoalRow[]; saveId: string; id: string; rev: string };

export function GoalForm({ view, id }: { view: Overview; id: string }) {
  const item = id === 'new' ? null : view.extras.find((x): x is ExtraOf<'goal'> => x.kind === 'goal' && x.id === id);
  if (item === undefined) return <><h1 tabIndex={-1}>Goal not found</h1><p>It may be in Trash.</p><a className="button" href="#/goals">Open goals</a></>;
  return <TheGoal view={view} item={item} />;
}

function TheGoal({ view, item }: { view: Overview; item: ExtraOf<'goal'> | null }) {
  const { currency } = view.settings;
  const d0 = item?.data;
  const draft = useDraft<GoalDraft>(item ? 'goal ' + item.id : 'new goal', () => ({
    name: d0?.name ?? '', target: d0 ? plainMoney(d0.target, currency) : '', by: d0?.by ?? '', note: d0?.note ?? '',
    links: d0?.links.map((l) => ({ account: l.account, how: l.how, n: l.how === 'percent' ? String(l.n / 100) : plainMoney(l.n, currency) })) ?? [],
    saveId: newId(), id: item?.id ?? newId(), rev: item?.rev ?? '',
  }));
  const d = draft.value;
  const job = useJob();
  const [done, setDone] = useState(false);
  const old = !done && d.rev !== (item?.rev ?? '');
  const set = (i: number, p: Partial<GoalRow>): void => draft.set({ links: d.links.map((l, n) => (n === i ? { ...l, ...p } : l)) });
  const others = view.extras.filter((x): x is ExtraOf<'goal'> => x.kind === 'goal' && x.id !== item?.id);
  const worth = worthIn(view);
  const save = (): void => void job.run('Saving…', async () => {
    if (!d.name.trim()) throw new RuleError('Type a name for this goal.');
    const target = readMoney(d.target, currency);
    if (target === null) throw new RuleError('Type the goal amount as a number above 0.');
    const links: Goal['links'] = d.links.map((l, i) => {
      if (!l.account) throw new RuleError(`Choose an account for link ${i + 1}.`);
      if (l.how === 'amount') {
        const n = readMoney(l.n, currency);
        if (n === null) throw new RuleError(`Type the amount for link ${i + 1}.`);
        return { account: l.account, how: 'amount', n };
      }
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(l.n.trim())) throw new RuleError(`Type a percentage for link ${i + 1}, such as 60.`);
      const n = Math.round(Number(l.n) * 100);
      if (n < 1 || n > 10_000) throw new RuleError(`Type a percentage from 0.01 to 100 for link ${i + 1}.`);
      return { account: l.account, how: 'percent', n };
    });
    if (new Set(links.map((l) => l.account)).size !== links.length) throw new RuleError('Use each account only once in this goal.');
    for (const l of links.filter((x) => x.how === 'amount')) {
      const used = others.flatMap((g) => g.data.links).filter((x) => x.account === l.account && x.how === 'amount').reduce((n, x) => n + x.n, 0);
      if (used + l.n > Math.max(0, worth(l.account))) throw new RuleError(`"${view.byId.get(l.account)!.name}" has ${showMoney(Math.max(0, worth(l.account) - used), currency)} that is not already a fixed part of another goal. Use a smaller amount.`);
    }
    const fields = { kind: 'goal' as const, data: { name: d.name.trim(), target, by: d.by, from: d0?.from ?? 'J11', note: d.note.trim(), links } };
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: d.id, rev: d.rev, fields } : { do: 'extra.add', id: d.id, fields }]));
    setDone(true);
    draft.clear();
    say(item ? 'Changes saved.' : 'Goal added.');
    back('/goals');
  });
  return (
    <>
      <h1 tabIndex={-1}>{item ? 'Change goal' : 'Add goal'}</h1>
      {draft.changed && !job.busy ? <p className="soft">Not saved yet. What you typed is kept while the app is open.</p> : null}
      {old ? <div className="notice"><p>This goal has changed since you started editing it.</p><button type="button" onClick={() => draft.clear()}>Use the newest version</button></div> : null}
      <form onSubmit={(e) => {
        e.preventDefault();
        save();
      }}>
        <Text label="Name" name="goalname" placeholder="Such as Emergency money" value={d.name} set={(name) => draft.set({ name })} />
        <div className="grid">
          <Money label="Goal amount" name="target" currency={currency} value={d.target} set={(target) => draft.set({ target })} />
          <When label="Date (optional)" name="by" required={false} value={d.by} set={(by) => draft.set({ by })} />
        </div>
        <fieldset><legend>Linked savings and investments</legend>
          <p className="help"><strong>A percentage</strong> includes that share of money added later. <strong>A fixed amount</strong> stays the same, so later money is not included. Fixed amounts are set aside first, and percentages share what is left.</p>
          {d.links.map((l, i) => {
            const a = view.byId.get(l.account);
            const free = a ? others.flatMap((g) => g.data.links).filter((x) => x.account === a.id && x.how === 'percent').reduce((n, x) => n - x.n, 10_000) : 10_000;
            return (
              <div key={i} className="part grid">
                <Choose label={`Account ${i + 1}`} name={'link' + i} value={l.account} set={(account) => set(i, { account })} options={choices(view.accounts, (x) => groupOf(x.type) === 'own', l.account)}
                  help={a ? `Worth ${showMoney(worth(a.id), currency).replace('-', '−')} now. ${percent(Math.max(0, free))} is not linked to another goal.${a.locked ? ' This money is locked.' : ''}` : ''} />
                <Field label={`Link ${i + 1} as`}>{(x) => <select id={x} name={'how' + i} value={l.how} onChange={(e) => set(i, { how: e.target.value as GoalRow['how'], n: '' })}><option value="percent">A percentage</option><option value="amount">A fixed amount</option></select>}</Field>
                {l.how === 'percent' ? <Text label={`Percentage for link ${i + 1}`} name={'n' + i} inputMode="decimal" maxLength={6} value={l.n} set={(n) => set(i, { n })} />
                  : <Money label={`Amount for link ${i + 1}`} name={'n' + i} currency={currency} value={l.n} set={(n) => set(i, { n })} />}
                <button type="button" className="link" onClick={() => draft.set({ links: d.links.filter((_, n) => n !== i) })}><X size={16} aria-hidden="true" /> Remove link {i + 1}</button>
              </div>
            );
          })}
          {d.links.length < 40 ? <button type="button" onClick={() => draft.set({ links: [...d.links, { account: '', how: 'percent', n: '100' }] })}><Target size={18} aria-hidden="true" /> Link an account</button> : null}
        </fieldset>
        <Text label="Note (optional)" name="goalnote" maxLength={500} value={d.note} set={(note) => draft.set({ note })} />
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy || old}>Save</button>
          <button type="button" disabled={!!job.busy} onClick={() => {
            draft.clear();
            back('/goals');
          }}>Cancel</button></div>
      </form>
      {item ? <div className="after"><button type="button" className="danger" disabled={!!job.busy} onClick={() => void job.run('', async () => {
        const batch = newId();
        saved(await apply(batch, [{ do: 'extra.trash', id: item.id, rev: item.rev }]));
        draft.clear();
        say('Moved to Trash. Your savings have not changed.', batch);
        back('/goals');
      })}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button></div> : null}
    </>
  );
}

/* Envelopes (work list B7, 9 Dec 2026): each spending budget as an envelope of money for the month, showing what is left in it,
   like cash kept in labelled envelopes. The same budgets as the list; only the look changes. */
function Envelopes({ rows, currency, month }: { rows: BudgetRow[]; currency: string; month: string }) {
  return (
    <section aria-label="Spending envelopes" data-envelopes>
      <h2><Mail className="hi" aria-hidden="true" />Spending envelopes</h2>
      <ul className="plain envelopes">{rows.map((r) => {
        const part = r.total > 0 ? Math.max(0, Math.min(1, r.left / r.total)) : 0;
        const tone = r.left < 0 ? 'over' : r.warn ? 'near' : 'ok';
        return (
          <li key={r.plan.account} className={'envelope ' + tone} data-envelope={r.account?.name ?? ''}>
            <a href={`#/budget/${r.plan.account}?month=${month}`}>
              <span className="env-flap" aria-hidden="true" />
              <span className="env-name">{r.account ? <Mark name={r.account.name} from={r.account.from} type={r.account.type} look={r.account.look} /> : null}{r.account?.name ?? 'All spending'}</span>
              <span className="env-left"><Amount n={Math.abs(r.left)} currency={currency} /></span>
              <span className="env-note">{r.left < 0 ? 'over the budget' : `left of ${showMoney(r.total, currency)}`}</span>
              <span className="env-fill" aria-hidden="true"><i style={{ width: part * 100 + '%' }} /></span>
            </a>
          </li>);
      })}</ul>
    </section>
  );
}

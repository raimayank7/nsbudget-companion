/* The Look ahead page itself (loaded when opened); the Home card and the shared sums are in Ahead.tsx. */
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Eye, LifeBuoy, Lightbulb, ShieldAlert, Sparkles, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { addMonths } from '../core/extras';
import { readMoney, showDate, showMoney, today } from '../core/money';
import { periodOf } from '../core/period';
import { emergencyFund, usualMonth, whatIf } from '../core/plan';
import { monthTotals, type Overview } from '../core/read';
import { monthly } from '../core/reports';
import { seenAlerts, useAhead, useAlerts } from './Ahead';
import { Amount, Info, Loading, Money, useData } from './kit';
import { getPref, setPref } from './motion';
import { loadGoals } from './Plans';
import { Bars } from './Reports';

const RANGES = [30, 60, 90] as const;

export function AheadPage({ view }: { view: Overview }) {
  const [days, setDays] = useState<number>(() => +getPref('ahead-days') || 60);
  const pick = (n: number): void => { setPref('ahead-days', String(n)); setDays(n); };
  return (
    <div className="ahead-page">
      <h1 tabIndex={-1}>Look ahead</h1>
      <p className="soft">Worked out from your bills, EMIs, SIPs and recurring entries. Spending that is not set up anywhere, such as food or travel, is not in it.</p>
      <MoneyAhead view={view} days={days} pick={pick} />
      <OddCharges view={view} />
      <Emergency view={view} />
      <WhatIfPart view={view} />
    </div>
  );
}

function MoneyAhead({ view, days, pick }: { view: Overview; days: number; pick: (n: number) => void }) {
  const { currency } = view.settings;
  const a = useAhead(view, days);
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby="h-flow" data-money-ahead>
      <div className="head"><h2 id="h-flow"><TrendingUp className="hi" aria-hidden="true" />Money ahead</h2>
      </div>
      <fieldset className="tabs three-tabs"><legend className="sr">How many days</legend>{RANGES.map((n) => <label key={n}><input type="radio" name="aheaddays" checked={days === n} onChange={() => pick(n)} /><span>{n} days</span></label>)}</fieldset>
      {!a ? <Loading /> : <>
        <dl className="flow">
          <div><dt>Ready now</dt><dd><Amount n={a.start} currency={currency} /></dd></div>
          <div className="in"><dt><ArrowDownLeft size={16} aria-hidden="true" /> Coming in</dt><dd><Amount n={a.totalIn} currency={currency} /></dd></div>
          <div className="out"><dt><ArrowUpRight size={16} aria-hidden="true" /> Going out</dt><dd><Amount n={a.totalOut} currency={currency} /></dd></div>
        </dl>
        {a.firstShort
          ? <p className="warn-line" data-short={a.firstShort}><AlertTriangle size={18} aria-hidden="true" /><span>Below zero from <strong>{showDate(a.firstShort)}</strong>. The lowest point is {showMoney(a.lowest.balance, currency)} on {showDate(a.lowest.date)}. Move money in, or move a payment, before then.</span></p>
          : <p className="ok-line"><span>The lowest point is <strong>{showMoney(a.lowest.balance, currency)}</strong> on {showDate(a.lowest.date)}.</span></p>}
        <Bars line title={`Money ready each day, next ${days} days`} names={['Money ready']} currency={currency}
          items={a.days.map((d, i) => ({ key: d.date, label: i % 7 === 0 ? d.date.slice(8) : '', full: showDate(d.date), n: [d.balance] }))} />
        {(() => {
          const busy = a.days.filter((d) => d.flows.length);
          if (!busy.length) return <p className="soft">Nothing is set up to come in or go out in these days. Add bills, EMIs or recurring entries to see them here.</p>;
          const shown = all ? busy : busy.slice(0, 12);
          return <>
            <ul className="plain ahead-days">{shown.map((d) => (
              <li key={d.date} className={d.balance < 0 ? 'below' : undefined} data-day={d.date}>
                <div className="between"><strong>{showDate(d.date)}</strong><span className="soft">then <Amount n={d.balance} currency={currency} /></span></div>
                <ul className="plain">{d.flows.map((f, i) => <li key={i} className="between"><span>{f.what}</span><Amount n={f.amount} currency={currency} sign tone={f.amount > 0 ? 'in' : undefined} /></li>)}</ul>
              </li>))}</ul>
            {busy.length > shown.length ? <button type="button" onClick={() => setAll(true)}>Show all {busy.length} days</button> : null}
          </>;
        })()}
      </>}
    </section>
  );
}

function OddCharges({ view }: { view: Overview }) {
  const alerts = useAlerts(view);
  const [seen, setSeen] = useState(seenAlerts);
  const hide = (k: string): void => { const next = [...seen, k].slice(-200); setPref('alert-seen', JSON.stringify(next)); setSeen(next); };
  const show = (alerts ?? []).filter((x) => !seen.includes(x.key));
  return (
    <section aria-labelledby="h-odd" id="odd" data-odd>
      <div className="head"><h2 id="h-odd"><Eye className="hi" aria-hidden="true" />Worth a second look</h2></div>
      {!alerts ? <Loading /> : !show.length ? <p className="soft">Nothing odd in the last 30 days: no spend added twice, nothing far above usual and no new repeat charge.</p> : (
        <ul className="plain odd-list">{show.map((x) => (
          <li key={x.key} data-alert={x.kind}>
            <span className={'badge ' + (x.kind === 'twice' || x.kind === 'big' ? 'warn' : 'c6')}>{x.kind === 'new' ? <Sparkles size={18} aria-hidden="true" /> : <ShieldAlert size={18} aria-hidden="true" />}</span>
            <span className="text"><strong>{x.title}</strong><small>{x.text}</small>
              <span className="row tight">{x.entry ? <a href={'#/entry/' + x.entry}>Open the entry</a> : x.account ? <a href={'#/account/' + x.account}>Open {view.byId.get(x.account)?.name ?? 'the category'}</a> : null}</span></span>
            <button type="button" className="icon" aria-label={'Looks fine, hide: ' + x.title} onClick={() => hide(x.key)}><X size={18} aria-hidden="true" /></button>
          </li>))}</ul>
      )}
    </section>
  );
}

function Emergency({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const usual = useData(async () => {
    const last = addMonths(periodOf(today()) + '-01', -1).slice(0, 7);
    return usualMonth(monthly(await monthTotals(), view.byId, last, 6));
  }, [view]);
  if (!usual) return <section aria-labelledby="h-fund"><h2 id="h-fund"><LifeBuoy className="hi" aria-hidden="true" />Emergency fund</h2><Loading /></section>;
  const f = emergencyFund(view.ready, usual.spending);
  return (
    <section aria-labelledby="h-fund" data-fund={f.level}>
      <div className="head"><h2 id="h-fund"><LifeBuoy className="hi" aria-hidden="true" />Emergency fund</h2></div>
      {f.level === 'none' ? <p className="soft">Add a month or two of spending first. Then NSBudget can tell how many months your money would last.</p> : <>
        <p className="fund-big"><strong>{f.months.toLocaleString('en-IN')}</strong> months <span className="soft">of your usual spending</span></p>
        <meter min={0} max={f.aim} low={3} high={f.aim - 0.01} optimum={f.aim} value={Math.min(f.aim, f.months)} aria-label={`${f.months} of ${f.aim} months`} />
        <p>{f.level === 'good' ? `Well done. Your ready money (${showMoney(view.ready, currency)}) would cover ${f.aim} months or more if income stopped.`
          : `Your ready money (${showMoney(view.ready, currency)}) would cover about ${f.months} months. The usual aim is ${f.aim} months, ${showMoney(f.target, currency)}: ${showMoney(f.short, currency)} more.`}</p>
        <Info title="How this works"><p>Usual spending is the average of your last {usual.count} full month{usual.count === 1 ? '' : 's'} ({showMoney(usual.spending, currency)} a month). Ready money is cash, bank, wallet and savings accounts that are not locked. At least 3 months is a fair start; 6 months is the usual aim. This is a guide, not financial advice.</p></Info>
      </>}
    </section>
  );
}

function WhatIfPart({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const [cut, setCut] = useState('');
  const [more, setMore] = useState('');
  const goals = loadGoals(view).filter((g) => g.saved < g.goal.data.target);
  const [goal, setGoal] = useState(goals[0]?.goal.id ?? '');
  const [own, setOwn] = useState('');
  const usual = useData(async () => usualMonth(monthly(await monthTotals(), view.byId, addMonths(periodOf(today()) + '-01', -1).slice(0, 7), 6)), [view]);
  const g = goals.find((x) => x.goal.id === goal);
  const need = g ? g.goal.data.target - g.saved : readMoney(own, currency) ?? 0;
  const w = usual ? whatIf(usual, readMoney(cut, currency, true) ?? 0, readMoney(more, currency, true) ?? 0, need) : null;
  const when = (m: number | null): string => (m === null ? 'not at this pace' : m === 0 ? 'already there' : m > 1200 ? 'in more than 100 years' :`in about ${m} month${m === 1 ? '' : 's'} (${showDate(addMonths(today(), m))})`);
  return (
    <section aria-labelledby="h-whatif" data-whatif>
      <div className="head"><h2 id="h-whatif"><Lightbulb className="hi" aria-hidden="true" />What if</h2></div>
      {!usual?.count ? <p className="soft">After a month of entries, try how spending a little less or earning a little more changes your goals.</p> : <>
        <p className="soft">A usual month: {showMoney(usual.income, currency)} in, {showMoney(usual.spending, currency)} out.</p>
        <div className="two">
          <Money label="Spend less each month" currency={currency} value={cut} set={setCut} name="wicut" />
          <Money label="Earn more each month" currency={currency} value={more} set={setMore} name="wimore" />
        </div>
        {goals.length ? <div className="field"><label htmlFor="wi-goal">Save up for</label><select id="wi-goal" name="wigoal" value={goal} onChange={(e) => setGoal(e.target.value)}>{goals.map((x) => <option key={x.goal.id} value={x.goal.id}>{x.goal.data.name}</option>)}<option value="">Another amount</option></select></div> : null}
        {!g ? <Money label="Amount to save" currency={currency} value={own} set={setOwn} name="wiown" /> : null}
        {w ? <div className="whatif-out" data-whatif-out={w.monthsThen ?? 'never'}>
          <p>Saving now: <strong>{showMoney(w.saveNow, currency)}</strong> a month. With the change: <strong>{showMoney(w.saveThen, currency)}</strong>.</p>
          {need > 0 ? <p>{g ? g.goal.data.name : 'This amount'} ({showMoney(need, currency)} to go): {when(w.monthsNow)} now, {when(w.monthsThen)} with the change.</p> : null}
          {w.savedInYear ? <p className="soft">That is {showMoney(w.savedInYear, currency)} more in a year.</p> : null}
        </div> : null}
      </>}
    </section>
  );
}

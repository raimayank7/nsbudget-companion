import { FirstSteps } from './FirstSteps';
import { SendOutCard } from './SendOut';
import { PlanCards } from './Planning';
import { useCheer } from './Friendly';
import { RuleCards } from './Keep';
import { SafeLine } from './SafeLine';
import { LetterCard, PriceWatch } from './Letter';
import { AutoReminders } from './Auto';
import { AheadCard } from './Ahead';
import { NotesCard } from './Notes';
import { ToolsCard } from './toolsHome';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarClock, ChevronRight, CircleHelp, Eye, EyeOff, Gauge, List, Plus, ShieldCheck, Target, TriangleAlert, Wallet } from 'lucide-react';
import { addDays, type ExtraOf } from '../core/extras';
import { hidden, showDate, showMoney, today } from '../core/money';
import { periodOf } from '../core/period';
import { listBills, listEntries, overview, type Overview } from '../core/read';
import { Logo } from '../Logo';
import { DateTile, whenText } from './Bills';
import { Rows } from './Entries';
import { Mark } from './icons';
import { Amount, count, Loading, useData, useKept, useWide } from './kit';
import { change, feel, getPref, homeOrder, still, type HomePart, takeMove, useSwipe } from './motion';
import { festivalOn } from '../core/festival';
import { greeting } from '../core/talk';
import { barText, loadBudgets, loadGoals, MonthBar, useMonthStep } from './Plans';
import { SpendingNow } from './Reports';

/* Spend, Income and Transfer were tiles here; the + menu does the same, so they went (owner 11 Dec 2026: no buttons twice).
   Bills is in More and in the computer's menu, and late bills show under Needs your attention. */

/* to is the page it opens. */
export type News = { text: string; urgent: boolean; help?: string; to: string };

export default function Home({ view, hide, useNews }: { view: Overview; hide: (on: boolean) => void; useNews: () => News | null }) {
  const { currency } = view.settings;
  const news = useNews();
  const now = periodOf(today());
  const isWide = useWide();
  const [month, keepMonth] = useKept('month', now);
  const setMonth = (m: string): void => change(takeMove('tab'), () => keepMonth(m));
  const swipe = useSwipe<HTMLElement>(useMonthStep(month, setMonth));
  const other = useData(() => overview(month), [month]);
  const latest = useData(() => listEntries(5), []);
  const day = today();
  const bills = view.extras.filter((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.data.every !== 'none');
  const first = bills.reduce((d, b) => (b.data.start < d ? b.data.start : d), day);
  const dates = useData(async () => (bills.length ? (await listBills(first, addDays(day, 14))).filter((b) => b.status === 'open' || b.status === 'part') : []), [view, first, day]);
  const late = (dates ?? []).filter((b) => b.date < day).length;
  const soon = (dates ?? []).filter((b) => b.date >= day).slice(0, 3);
  const budgets = useData(() => loadBudgets(view, now), [view, now]);
  const near = budgets ? [...(budgets.all ? [budgets.all] : []), ...budgets.spend].filter((b) => b.left < 0 || b.warn).sort((a, b) => a.left - b.left).slice(0, 4) : [];
  const allGoals = loadGoals(view);
  const goals = allGoals.filter((g) => g.saved < g.goal.data.target).slice(0, 3);
  /* reached goals leave the list, but are cheered once */
  const reached = allGoals.filter((g) => g.saved >= g.goal.data.target).map((g) => 'goal:' + g.goal.id);
  const m = other?.month === month ? other : null;
  const top = m ? m.accounts.filter((a) => a.type === 'expense').map((a) => ({ a, n: m.inMonth.get(a.id) ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n) : [];
  const left = m ? m.income - m.spending : 0;
  const limit = budgets?.all ?? null;
  const firstMoney = view.accounts.find((a) => a.type === 'bank') ?? view.accounts.find((a) => a.type === 'cash');
  const owes = late || view.toSort || news;
  const parts: Record<HomePart, ReactNode> = {
    tools: <ToolsCard view={view} />,
    notes: <NotesCard view={view} />,
    spent: latest?.entries.length ? <SpendingNow view={view} /> : null,
    soon: <><AheadCard view={view} /><LetterCard view={view} /><PriceWatch view={view} /><AutoReminders view={view} /><RuleCards view={view} /><PlanCards view={view} />{soon.length ? (
              <section aria-labelledby="h-soon"><div className="head"><h2 id="h-soon"><CalendarClock className="hi" aria-hidden="true" />Coming up</h2><a href="#/bills">See all</a></div>
                <ul className="plain due-list">{soon.map((b) => <li key={b.repeat.id + b.date} className="between" data-soon={b.date}><DateTile date={b.date} /><span className="text">{b.repeat.data.name}<small>{whenText(b.date, day)}</small></span><Amount n={Math.max(0, b.amount - b.paid)} currency={currency} /></li>)}</ul>
              </section>
            ) : null}</>,
    near: near.length ? (
              <section aria-labelledby="h-near"><div className="head"><h2 id="h-near"><Gauge className="hi" aria-hidden="true" />Watch these budgets</h2><a href="#/budgets">See all</a></div>
                <ul className="bars">{near.map((r) => <li key={r.plan.account} data-near={r.account?.name ?? 'All spending'}><a href="#/budgets"><span>{r.account?.name ?? 'All spending'}</span><span className={r.left < 0 ? 'over' : 'near'}>{barText(r, 'spend', currency)}</span></a>
                  <progress className={r.left < 0 ? 'bad' : 'warn'} max={1} value={r.total > 0 ? Math.max(0, Math.min(1, r.used / r.total)) : 1} aria-hidden="true" /></li>)}</ul>
              </section>
            ) : null,
    goals: <><Cheers keys={reached} />{goals.length ? (
              <section aria-labelledby="h-goals"><div className="head"><h2 id="h-goals"><Target className="hi" aria-hidden="true" />Goals</h2><a href="#/goals">See all</a></div>
                <ul className="bars">{goals.map((g) => <li key={g.goal.id}><a href={'#/goal/' + g.goal.id}><span>{g.goal.data.name}</span><span>{Math.floor((g.saved / g.goal.data.target) * 100)}%</span></a><progress max={1} value={g.saved / g.goal.data.target} aria-hidden="true" /></li>)}</ul>
              </section>
            ) : null}</>,
    month: (
          <section aria-labelledby="h-month" className="turns" ref={swipe}>
            <MonthBar month={month} set={setMonth} id="h-month" />
            {m ? <>
              <dl className="flow" data-month={month}>
                <div className="in"><dt><ArrowDownLeft size={16} aria-hidden="true" /> Income</dt><dd data-income={m.income}><Amount n={m.income} currency={currency} /></dd></div>
                <div className="out"><dt><ArrowUpRight size={16} aria-hidden="true" /> Spending</dt><dd data-spending={m.spending}><Amount n={m.spending} currency={currency} /></dd></div>
              </dl>
              <p className="between"><span className="soft">{left < 0 ? 'Spent above income' : 'Income left'}</span><Amount n={Math.abs(left)} currency={currency} /></p>
              {m.benefits ? <p className="help">Your employer also paid {showMoney(m.benefits, currency)}. It is not part of your take-home pay.</p> : null}
              {top.length ? <>
                <h3>Most spending</h3>
                <ul className="bars marked">{top.slice(0, 5).map((x) => (
                  <li key={x.a.id}><Mark name={x.a.name} from={x.a.from} type={x.a.type} look={x.a.look} /><div><a href={'#/account/' + x.a.id}><span>{x.a.name}</span><Amount n={x.n} currency={currency} /></a>
                    <progress max={top[0]!.n} value={x.n} aria-hidden="true" /></div></li>))}</ul>
              </> : <p className="soft">No spending this month.</p>}
            </> : <Loading />}
          </section>
    ),
    latest: (
          <section className="bare" aria-labelledby="h-last">
            <div className="head"><h2 id="h-last"><List className="hi" aria-hidden="true" />Latest entries</h2>{latest?.entries.length ? <a href="#/entries">See all</a> : null}</div>
            {latest && !latest.entries.length ? <div className="empty"><p>Your accounts are ready. Add something you spent or received. You can also type how much is in your accounts now.</p><div className="row"><a className="button main" href="#/new"><Plus size={18} aria-hidden="true" /> Add your first entry</a>{firstMoney ? <a className="button" href={`#/account/${firstMoney.id}/edit`}>Add my balance</a> : null}</div></div> : null}
            {latest ? <Rows entries={latest.entries} view={view} /> : null}
          </section>
    ),
  };
  const order = homeOrder().filter((x) => x.on).map((x) => x.part);
  const draw = (list: HomePart[]): ReactNode => list.map((p) => <Fragment key={p}>{parts[p]}</Fragment>);
  const second: HomePart[] = ['month', 'latest'];
  return (
    <div className="home">
      <div className="home-logo"><Logo height={44} animate /><span className="logo-end"><span className="streak-spot" data-streak-spot="phone" /><p className="home-date">{showDate(day)}</p></span></div>
      {/* Home has no visible title any more (owner, 12 Dec 2026): the date sits beside the logo (on a computer, at the right of
          this row), Hide amounts sits in the Ready to spend card, and this whole row is the helper's own place (Buddy.tsx draws it
          here), so the helper never covers a card. The budget's name stays as the page heading for screen readers. */}
      {/* the greeting is a heading above the helper's band (owner 22 Dec 2026), not inside its card */}
      <p className="home-greet" data-greet>{greeting().text}{getPref('gname') ? ', ' + getPref('gname') : ''}!</p>
      <div className="home-head"><h1 tabIndex={-1} className="sr">{view.settings.name}</h1><div id="buddy-slot" className="buddy-slot" /><div className="band-top wide"><span className="streak-spot" data-streak-spot="wide" /><p className="home-date wide">{showDate(day)}</p></div></div>
      <section className="hero" aria-labelledby="h-ready" data-fest={feel('festive') ? festivalOn(day)?.look : undefined}>
        <h2 id="h-ready"><Wallet className="hi" aria-hidden="true" />Ready to spend</h2>
        <button type="button" className="plain-button hide-button hero-hide" data-hide aria-pressed={hidden()} onClick={() => hide(!hidden())}>{hidden() ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}<span>Hide amounts</span></button>
        <p className="huge" data-ready={view.ready}><RollUp n={view.ready} currency={currency} /></p>
        <SafeLine view={view} />
        {limit ? (
          <a className="limit" href="#/budgets"><span>{limit.left < 0 ? `${showMoney(-limit.left, currency)} over this month's limit` : `${showMoney(limit.left, currency)} left of this month's ${showMoney(limit.total, currency)} limit`}</span>
            <progress max={1} value={limit.total > 0 ? Math.max(0, Math.min(1, limit.used / limit.total)) : 1} aria-hidden="true" /></a>
        ) : null}
        <dl>
          <div><dt>You own</dt><dd><Amount n={view.own} currency={currency} /></dd></div>
          <div><dt>You owe</dt><dd><Amount n={view.owe} currency={currency} /></dd></div>
          <div><dt>Own minus owe</dt><dd data-net={view.net}><Amount n={view.net} currency={currency} /></dd></div>
        </dl>
      </section>

      <FirstSteps view={view} />
      <SendOutCard />

      {owes ? (
        <section className="todo" aria-labelledby="h-todo"><h2 id="h-todo"><TriangleAlert className="hi" aria-hidden="true" />Needs your attention</h2>
          <ul className="plain">
            {late ? <li><a className="item" href="#/bills" data-late={late}><span className="badge warn"><CalendarClock size={20} aria-hidden="true" /></span><span className="text"><strong>{count(late, 'bill date has', 'bill dates have')} passed</strong><small>Mark {late === 1 ? 'it' : 'them'} as paid, already added or skipped</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li> : null}
            {view.toSort ? <li><a className="item" href="#/entries?account=sys-sort" data-sort={view.toSort}><span className="badge sort"><CircleHelp size={20} aria-hidden="true" /></span><span className="text"><strong>{count(view.toSort, 'entry needs', 'entries need')} a reason</strong><small>Choose what the money was for</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li> : null}
            {news ? <li><a className="item" href={news.to} data-news><span className={'badge ' + (news.urgent ? 'warn' : 'c1')}><ShieldCheck size={20} aria-hidden="true" /></span><span className="text"><strong>{news.text}</strong><small>{news.help}</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li> : null}
          </ul>
        </section>
      ) : null}

      {isWide ? <div className="home-grid"><div>{draw(order.filter((p) => !second.includes(p)))}</div><div>{draw(order.filter((p) => second.includes(p)))}</div></div> : <div className="home-grid"><div>{draw(order)}</div></div>}
      <p className="arrange"><a href="#/home">Change what Home shows</a></p>
    </div>
  );
}

function Cheers({ keys }: { keys: string[] }) {
  useCheer(keys);
  return null;
}

/* The big number rolls up to its amount when Home opens (work list A2, 9 Dec 2026); later changes roll from the old amount.
   Not with movement turned off or reduced, and never while amounts are hidden. Screen readers get the final amount only. */
function RollUp({ n, currency }: { n: number; currency: string }) {
  const [shown, setShown] = useState(() => (still() || hidden() ? n : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (still() || hidden() || from.current === n) { from.current = n; setShown(n); return; }
    const a = from.current, t0 = performance.now(), len = 650;
    let raf = 0;
    const step = (t: number): void => {
      const k = Math.min(1, (t - t0) / len);
      const v = Math.round(a + (n - a) * (1 - Math.pow(1 - k, 3)));
      setShown(k < 1 ? v : n);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = n;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = n; };
  }, [n]);
  return <><span aria-hidden="true"><Amount n={shown} currency={currency} /></span><span className="sr"><Amount n={n} currency={currency} /></span></>;
}

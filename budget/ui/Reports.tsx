/* Reports and charts. Every chart works with touch, a mouse or a keyboard, and its numbers can be shown as a table. */
import { ArrowRight, ChartColumn, ChartPie, ChevronLeft, ChevronRight, Grid3x3, Printer, Scale, Store } from 'lucide-react';
import { useState } from 'react';
import { addDays } from '../core/extras';
import { hidden, showDate, showMoney, today } from '../core/money';
import { periodOf } from '../core/period';
import { entriesBetween, monthTotals, type Overview } from '../core/read';
import { amountOf, breakdown, monthly, monthsOf, moveBy, rangeBefore, rangeOf, totalOf, type By, type Group, type Side } from '../core/reports';
import { BrandLogo, Mark } from './icons';
import { Amount, Info, Loading, swap, useData, useWide, When } from './kit';
import { steer, useSwipe } from './motion';
import { monthDates, monthName } from './Plans';

/* ---- Charts ---- */

type Bar = { key: string; label: string; full: string; n: number[] };

/* Tap a bar to see its exact amounts above the chart. Amounts below zero are drawn under the line. */
export function Bars({ items, names, currency, start, title, line = false }: { items: Bar[]; names: string[]; currency: string; start?: string; title: string; line?: boolean }) {
  const [picked, setPicked] = useState(start ?? '');
  const now = items.find((x) => x.key === picked) ?? items.at(-1);
  const all = items.flatMap((x) => x.n);
  const high = Math.max(0, ...all);
  const low = Math.min(0, ...all);
  const size = high - low || 1;
  const up = (high / size) * 100;
  const y = (n: number): number => ((high - n) / size) * 100;
  if (!now) return null;
  const scrub = (e: React.PointerEvent<HTMLDivElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.min(items.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * items.length)));
    const k = items[i]?.key;
    if (k && k !== picked) setPicked(k);
  };
  return (
    <figure className="chart" aria-label={title}>
      <figcaption><div role="status"><strong>{now.full}</strong>{now.n.map((n, i) => <span key={names[i]}>{names.length > 1 ? <i className={'swatch s' + i} /> : null}{names[i]} <Amount n={n} currency={currency} /></span>)}</div></figcaption>
      {/* on a phone a finger slides across the chart to pick a day; thin bars (60 days) are too narrow to tap one by one
          (phone test 9 Dec 2026). Up and down still scrolls the page. */}
      <div className="plot" data-scrub onPointerDown={(e) => { if (e.pointerType !== 'mouse') scrub(e); }} onPointerMove={(e) => { if (e.pointerType !== 'mouse' && e.buttons) scrub(e); }}>
        <span className="zero" style={{ top: up + '%' }} />
        {line && items.length > 1 ? <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline vectorEffect="non-scaling-stroke" points={items.map((x, i) => `${((i + 0.5) / items.length) * 100},${y(x.n[0]!)}`).join(' ')} /></svg> : null}
        {items.map((x) => (
          <button key={x.key} type="button" aria-pressed={x.key === now.key} data-bar={x.key} onClick={() => setPicked(x.key)} onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(x.key)}>
            <span className="sr">{`${x.full}: ${x.n.map((n, i) => `${names[i]} ${showMoney(n, currency)}`).join(', ')}`}</span>
            {line ? <span className="dot" style={{ top: y(x.n[0]!) + '%' }} /> : <span className="pair">{x.n.map((n, i) => (
              <span key={names[i]} className={`col s${i}${n < 0 ? ' down' : ''}`} style={{ top: (n < 0 ? up : y(n)) + '%', height: (Math.abs(n) / size) * 100 + '%', left: `calc(${((i + 0.5) / x.n.length) * 100}% - min(12px, ${46 / x.n.length}%))`, width: `min(24px, ${92 / x.n.length}%)` }} />))}</span>}
          </button>
        ))}
      </div>
      <div className="labels" aria-hidden="true">{items.map((x) => <span key={x.key}>{x.label}</span>)}</div>
      <Info title="Show the numbers"><div className="scroll-x" role="region" aria-label={`Numbers: ${title}`} tabIndex={0}><table className="numbers"><caption className="sr">{title}</caption><thead><tr><th scope="col">Date</th>{names.map((n) => <th key={n} scope="col">{n}</th>)}</tr></thead>
        <tbody>{items.map((x) => <tr key={x.key}><th scope="row">{x.full}</th>{x.n.map((n, i) => <td key={names[i]}><Amount n={n} currency={currency} /></td>)}</tr>)}</tbody></table></div></Info>
    </figure>
  );
}

const shortMonth = (m: string): string => monthName(m).slice(0, 3);

/* Shown on each category's page. */
export function CategoryTrend({ id, currency, income, name }: { id: string; currency: string; income: boolean; name: string }) {
  const isWide = useWide();
  const now = periodOf(today());
  const months = useData(async () => monthsOf(await monthTotals(), id, now, isWide ? 12 : 6), [id, now, isWide]);
  if (!months) return null;
  return (
    <section aria-labelledby="trend"><h2 id="trend"><ChartColumn className="hi" aria-hidden="true" />Each month</h2>
      <Bars title={`${name}, each month`} names={[income ? 'Income' : 'Spending']} currency={currency} items={months.map((x) => ({ key: x.month, label: shortMonth(x.month), full: monthName(x.month), n: [income ? 0 - x.n : x.n] }))} /></section>
  );
}

/* How this total compares with the one before, in plain words. */
export function changeText(now: number, before: number, currency: string, than: string): string {
  if (!before) return '';
  if (now === before) return `The same as ${than}`;
  return `${showMoney(Math.abs(now - before), currency)} ${now > before ? 'more' : 'less'} than ${than}`;
}

/* ---- Spending on Home ---- */

const TIMES = [['day', 'Today'], ['week', 'This week'], ['month', 'This month']] as const;

export function SpendingNow({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const day = today();
  const [by, setBy] = useState<'day' | 'week' | 'month'>('month');
  const first = addDays(rangeOf('month', rangeBefore('month', day, day).from)[0], -7);
  const entries = useData(() => entriesBetween(first, addDays(day, 31)), [first, day]);
  if (!entries) return null;
  const sum = (from: string, to: string): number => totalOf(entries.filter((e) => e.date >= from && e.date <= to), view.byId, 'expense');
  const old = by === 'day' ? null : rangeBefore(by, day, day);
  const n = by === 'day' ? sum(day, day) : sum(rangeOf(by, day)[0], day);
  const before = old ? sum(old.from, old.to) : sum(addDays(day, -1), addDays(day, -1));
  const than = by === 'day' ? 'yesterday' : `last ${by}${old!.part ? ' by this time' : ''}`;
  const days = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
  return (
    <section className="spent" aria-labelledby="h-spent">
      <div className="head"><h2 id="h-spent"><ChartPie className="hi" aria-hidden="true" />Spending</h2><a href="#/reports">Reports <ArrowRight size={17} aria-hidden="true" /></a></div>
      <fieldset className="tabs three-tabs"><legend className="sr">Time</legend>{TIMES.map(([id, text]) => <label key={id}><input type="radio" name="spent" checked={by === id} onChange={() => setBy(id)} /><span>{text}</span></label>)}</fieldset>
      <p className="big" data-spent={n}><Amount n={n} currency={currency} /></p>
      <p className="soft">{changeText(n, before, currency, than) || (n ? `Nothing was spent ${by === 'day' ? than : 'in this part of ' + `last ${by}`}` : 'Nothing spent yet')}</p>
      <h3>Last 7 days</h3>
      <Bars title="Spending in the last 7 days" names={['Spending']} currency={currency} items={days.map((d) => ({ key: d, label: new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'short' }), full: d === day ? 'Today' : showDate(d), n: [sum(d, d)] }))} />
    </section>
  );
}

/* ---- The page ---- */

const BYS: [By | 'dates', string][] = [['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['dates', 'Dates']];
const GROUPS: [Group, string][] = [['category', 'Category'], ['payee', 'Shop or person'], ['who', 'Family member'], ['tag', 'Tag or place'], ['account', 'Account']];
const isDay = (d: string | null): d is string => !!d && /^(19|20|21)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d);

export function ReportsPage({ view, ask }: { view: Overview; ask: URLSearchParams }) {
  const { currency } = view.settings;
  const isWide = useWide();
  const now = today();
  const by = BYS.find(([id]) => id === ask.get('by'))?.[0] ?? 'month';
  const at = isDay(ask.get('at')) ? ask.get('at')! : now;
  const side: Side = ask.get('side') === 'income' ? 'income' : 'expense';
  const group = GROUPS.find(([id]) => id === ask.get('group'))?.[0] ?? 'category';
  const [from, to] = by === 'dates' ? [isDay(ask.get('from')) ? ask.get('from')! : rangeOf('month', now)[0], isDay(ask.get('to')) ? ask.get('to')! : now] : rangeOf(by, at);
  const open = (p: Record<string, string>): void => swap('/reports?' + new URLSearchParams({ by, at, side, group, ...(by === 'dates' ? { from, to } : {}), ...p }).toString());
  const old = by === 'dates' ? null : rangeBefore(by, at, now);
  const step = (n: 1 | -1): void => {
    if (by === 'dates' || (n < 0 ? from <= '1901-01-01' : to >= '2198-12-31')) return;
    steer(n > 0 ? 'next' : 'before');
    open({ at: moveBy(by, at, n) });
  };
  const swipe = useSwipe<HTMLDivElement>(step);
  const d = useData(async () => {
    const [entries, before, totals] = await Promise.all([from <= to ? entriesBetween(from, to) : [], old ? entriesBetween(old.from, old.to) : [], monthTotals()]);
    return { key: `${from} ${to}`, entries, before, totals };
  }, [from, to, old?.from, old?.to]);
  const ready = d?.key === `${from} ${to}` ? d : null;
  const sums = ready ? { expense: totalOf(ready.entries, view.byId, 'expense'), income: totalOf(ready.entries, view.byId, 'income') } : null;
  const rows = ready ? breakdown(ready.entries, view.byId, side, group) : [];
  const total = sums?.[side] ?? 0;
  const top = rows[0]?.n ?? 0;
  const positive = rows.reduce((n, r) => n + Math.max(0, r.n), 0);
  /* a year ends in its own December, even when months start late and 31 December counts as January */
  const end = by === 'year' ? at.slice(0, 4) + '-12' : periodOf(to);
  const last = end < periodOf(now) ? end : periodOf(now);
  /* a date half typed (year 0002, 0020…) is kept in its box until it is complete */
  const [typing, setTyping] = useState({ from: ['', ''], to: ['', ''] });
  const box = (k: 'from' | 'to', value: string) => ({
    value: typing[k][1] === value && typing[k][0] ? typing[k][0]! : value,
    set: (x: string): void => {
      setTyping((t) => ({ ...t, [k]: [x, value] }));
      if (isDay(x)) open({ [k]: x });
    },
  });
  const months = ready ? monthly(ready.totals, view.byId, last, isWide ? 12 : 6) : [];
  /* what you own minus what you owe over a longer time (owner 6 Dec 2026): 6 months to 5 years */
  const [span, setSpan] = useState(() => Number(localStorage.getItem('nsbudget-net-span')) || (isWide ? 12 : 6));
  const nets = ready ? monthly(ready.totals, view.byId, last, span) : [];
  const netChange = nets.length > 1 ? nets.at(-1)!.net - nets[0]!.net : 0;
  const title = by === 'month' ? monthName(periodOf(at)) : by === 'year' ? at.slice(0, 4) : `${showDate(from)} to ${showDate(to)}`;
  const link = (r: { key: string; name: string }): string => {
    const q = new URLSearchParams({ from, to, ...(group === 'payee' || group === 'tag' ? { find: r.name, typed: '1' } : group === 'who' ? { who: r.name } : { in: r.key }) });
    return `#/entries?${q.toString()}`;
  };
  return (
    <>
      <div className="head"><h1 tabIndex={-1}>Reports</h1><button type="button" className="noprint" onClick={() => print()}><Printer size={18} aria-hidden="true" /> Print</button></div>
      <fieldset className="tabs four-tabs"><legend className="sr">Time period</legend>{BYS.map(([id, text]) => <label key={id}><input type="radio" name="by" value={id} checked={by === id} onChange={() => open({ by: id })} /><span>{text}</span></label>)}</fieldset>
      {by === 'dates' ? <div className="grid pair"><When label="From" name="rfrom" {...box('from', from)} /><When label="To" name="rto" {...box('to', to)} /></div> : (
        <div className="month">
          <button type="button" className="icon" disabled={from <= '1901-01-01'} onClick={() => step(-1)}><ChevronLeft size={20} aria-hidden="true" /><span className="sr">Before</span></button>
          <h2 aria-live="polite">{title}{by === 'month' && monthDates(periodOf(at)) ? <small data-dates>{monthDates(periodOf(at))}</small> : null}</h2>
          <button type="button" className="icon" disabled={to >= '2198-12-31'} onClick={() => step(1)}><ChevronRight size={20} aria-hidden="true" /><span className="sr">Next</span></button>
        </div>)}
      {from > to ? <p className="problem" role="alert">The first date must be before the last date.</p> : null}
      <div className="turns" ref={swipe}>{!ready || !sums ? <Loading text="Adding it up…" /> : (
        <div className="report-grid">
          <section aria-label="Where the money went or came from">
            <fieldset className="sides"><legend className="sr">Spending or income</legend>
              {(['expense', 'income'] as const).map((s) => <label key={s} className={s}><input type="radio" name="side" value={s} checked={side === s} onChange={() => open({ side: s })} /><span>{s === 'expense' ? 'Spending' : 'Income'}<b data-sum={s} data-n={sums[s]}><Amount n={sums[s]} currency={currency} /></b></span></label>)}
            </fieldset>
            <p className="between"><span className="soft">{sums.income < sums.expense ? 'Spent above income' : 'Income left'}</span><Amount n={Math.abs(sums.income - sums.expense)} currency={currency} /></p>
            {old && totalOf(ready.before, view.byId, side) ? <p className="soft" data-change>{changeText(total, totalOf(ready.before, view.byId, side), currency, `the ${by} before${old.part ? ' by this time' : ''}`)}</p> : null}
            <fieldset className="chips by"><legend className="sr">Show by</legend>{GROUPS.map(([id, text]) => <label key={id}><input type="radio" name="group" value={id} checked={group === id} onChange={() => open({ group: id })} /><span>{text}</span></label>)}</fieldset>
            {rows.length ? <ul className="share">{rows.slice(0, 60).map((r) => {
              const a = view.byId.get(r.key);
              const name = r.name || (group === 'payee' ? 'No name' : group === 'who' ? 'Not marked' : group === 'tag' ? 'No tag' : 'Other');
              const body = <>{a ? <Mark name={a.name} from={a.from} type={a.type} look={a.look} /> : BrandLogo({ name }) ?? <span className="badge c8"><Store size={20} aria-hidden="true" /></span>}
                <span className="share-text"><span><strong>{name}</strong><Amount n={r.n} currency={currency} /></span>
                  <span className="track"><span className={side} style={{ width: `${Math.max(0, top > 0 ? (r.n / top) * 100 : 0)}%` }} /></span></span>
                <small>{r.n > 0 && positive ? `${hidden() ? '••' : r.n / positive < 0.01 ? '<1' : Math.round((r.n / positive) * 100)}%` : '–'}</small></>;
              return <li key={r.key || '-'} data-share={name} data-n={r.n}>{r.key ? <a href={link(r)}>{body}</a> : <div>{body}</div>}</li>;
            })}</ul> : <p className="empty">{side === 'expense' ? 'No spending' : 'No income'} in this period.</p>}
            {rows.length > 60 ? <p className="help">The largest 60 of {rows.length} are shown. The total includes all of them.</p> : null}
          </section>
          <div>
            <section aria-labelledby="r-months"><h2 id="r-months"><ChartColumn className="hi" aria-hidden="true" />Income and spending each month</h2>
              <Bars title="Income and spending each month" names={['Income', 'Spending']} currency={currency} items={months.map((m) => ({ key: m.month, label: shortMonth(m.month), full: monthName(m.month), n: [m.income, m.spending] }))} /></section>
            <section aria-labelledby="r-net"><h2 id="r-net"><Scale className="hi" aria-hidden="true" />What you own minus what you owe</h2>
              <div className="seg net-span" role="group" aria-label="How far back">{[[6, '6 months'], [12, '1 year'], [24, '2 years'], [60, '5 years']].map(([n, l]) => (
                <button key={n} type="button" aria-pressed={span === n} onClick={() => { setSpan(n as number); try { localStorage.setItem('nsbudget-net-span', String(n)); } catch { /* fine */ } }}>{l}</button>))}</div>
              {nets.length > 1 ? <p className="help" data-net-change={netChange}>{netChange >= 0 ? 'Up' : 'Down'} <Amount n={Math.abs(netChange)} currency={currency} /> from {monthName(nets[0]!.month)} to {monthName(nets.at(-1)!.month)}.</p> : null}
              <Bars line title="What you own minus what you owe" names={['At the end of the month']} currency={currency} items={nets.map((m) => ({ key: m.month, label: span > 24 ? (m.month.endsWith('-01') ? m.month.slice(0, 4) : '') : span > 12 ? (Number(m.month.slice(5)) % 3 === 1 ? shortMonth(m.month) : '') : shortMonth(m.month), full: monthName(m.month), n: [m.net] }))} />
              <p className="help">From your entries. Values you typed for investments and belongings are not included here.</p></section>
            <YearHeat view={view} />
          </div>
        </div>
      )}</div>
    </>
  );
}

/* Year at a glance (work list A4, 9 Dec 2026): each day of the last year as a small square, darker for more spending, like a
   calendar on the wall. Tap or hover a day to read its amount; the busiest days and each month's total are in the table. */
export function YearHeat({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const end = today();
  const start = addDays(end, -364);
  const loaded = useData(async () => {
    const by = new Map<string, number>();
    /* the months take refunds off and use the person's own month start, like the chart above */
    const months = new Map<string, number>();
    for (const e of await entriesBetween(start, end)) {
      const n = amountOf(e, view.byId, 'expense');
      if (n > 0) by.set(e.date, (by.get(e.date) ?? 0) + n);
      if (n) months.set(periodOf(e.date), (months.get(periodOf(e.date)) ?? 0) + n);
    }
    return { by, months };
  }, [view, end]);
  const [pick, setPick] = useState('');
  if (!loaded) return null;
  const { by: data, months } = loaded;
  const values = [...data.values()].sort((a, b) => a - b);
  if (!values.length) return null;
  const q = (f: number): number => values[Math.min(values.length - 1, Math.floor(values.length * f))]!;
  const cuts = [q(0.25), q(0.5), q(0.75), q(0.92)];
  const top = values.at(-1)!;
  const level = (n: number): number => (n <= 0 ? 0 : n >= top ? 5 : 1 + cuts.filter((c) => n > c).length);
  /* weeks start on the week day of the first square; the first column is padded */
  const pad = new Date(start + 'T00:00:00Z').getUTCDay();
  const cells: (string | null)[] = [...Array(pad).fill(null), ...Array.from({ length: 365 }, (_, i) => addDays(start, i))];
  const busiest = [...data].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const shown = pick || busiest[0]![0];
  return (
    <section aria-labelledby="r-heat" data-heat>
      <h2 id="r-heat"><Grid3x3 className="hi" aria-hidden="true" />Spending each day, last 12 months</h2>
      <p role="status" className="heat-read"><strong>{showDate(shown)}</strong> <Amount n={data.get(shown) ?? 0} currency={currency} /></p>
      <div className="heat-scroll scroll-x" ref={(el) => { if (el && !el.dataset.end) { el.dataset.end = '1'; el.scrollLeft = el.scrollWidth; } }}>
        {/* one control for the whole year (squares are too small to be buttons of their own): tap or point at a square, or use the
            arrow keys to move a day (up and down a week) */}
        <div className="heat" role="slider" tabIndex={0} aria-label="Day of the year" aria-valuemin={0} aria-valuemax={364} aria-valuenow={Math.max(0, cells.indexOf(shown) - pad)}
          aria-valuetext={`${showDate(shown)}: ${showMoney(data.get(shown) ?? 0, currency)}`} style={{ gridTemplateRows: 'repeat(7, var(--cell))' }}
          onClick={(e) => { const d = (e.target as HTMLElement).dataset.heatDay; if (d) setPick(d); }}
          onPointerOver={(e) => { const d = (e.target as HTMLElement).dataset.heatDay; if (d && e.pointerType === 'mouse') setPick(d); }}
          onKeyDown={(e) => {
            const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -999, End: 999 }[e.key];
            if (!step) return;
            e.preventDefault();
            const i = Math.min(364, Math.max(0, cells.indexOf(shown) - pad + step));
            setPick(addDays(start, i));
          }}>
          {cells.map((d, i) => (d ? <i key={d} className={'h' + level(data.get(d) ?? 0) + (d === shown ? ' on' : '')} data-heat-day={d} /> : <i key={'p' + i} className="pad" />))}
        </div>
      </div>
      <p className="heat-key" aria-hidden="true">Less <i className="h0" /><i className="h1" /><i className="h2" /><i className="h3" /><i className="h4" /><i className="h5" /> More</p>
      <Info title="Show the numbers"><h3>Busiest days</h3><ul className="plain">{busiest.map(([d, n]) => <li key={d} className="between"><span>{showDate(d)}</span><Amount n={n} currency={currency} /></li>)}</ul>
        <h3>Each month</h3><ul className="plain">{[...months].sort().map(([m, n]) => <li key={m} className="between"><span>{monthName(m)}</span><Amount n={n} currency={currency} /></li>)}</ul></Info>
    </section>
  );
}

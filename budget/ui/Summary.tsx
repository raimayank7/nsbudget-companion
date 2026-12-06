/* Month summary (owner 6 Dec 2026): one page for a month, made to print or save as a PDF on one A4 sheet, or to share as text on
   WhatsApp. Income, spending, what was saved, the main categories, the budgets and the biggest spends. */
import { ChevronLeft, ChevronRight, Printer, Share2 } from 'lucide-react';
import { addMonths } from '../core/extras';
import { showDate, showMoney, today } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import { entriesBetween, type Overview } from '../core/read';
import { amountOf, breakdown, totalOf } from '../core/reports';
import { Loading, swap, useData, useRoute } from './kit';
import { loadBudgets, monthName } from './Plans';

const pct = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)}%` : '');

export function SummaryPage({ view }: { view: Overview }) {
  const ask = useRoute().ask;
  if (ask.get('year')) return <YearSummary view={view} year={ask.get('year')!} />;
  const asked = ask.get('month');
  const month = asked && /^\d{4}-\d{2}$/.test(asked) ? asked : periodOf(today());
  const { currency } = view.settings;
  const d = useData(async () => {
    const [from, to] = periodRange(month);
    const before = addMonths(month + '-01', -1).slice(0, 7);
    const [bf, bt] = periodRange(before);
    const [now, last, budgets] = await Promise.all([entriesBetween(from, to), entriesBetween(bf, bt), loadBudgets(view, month)]);
    return { from, to, now, last, budgets };
  }, [month, view]);
  if (!d) return <Loading />;
  const byId = view.byId;
  const income = totalOf(d.now, byId, 'income'), spending = totalOf(d.now, byId, 'expense');
  const lastSpend = totalOf(d.last, byId, 'expense');
  const saved = income - spending;
  const cats = breakdown(d.now, byId, 'expense', 'category').filter((x) => x.n > 0);
  const top = cats.slice(0, 8);
  const rest = cats.slice(8).reduce((n, x) => n + x.n, 0);
  const big = d.now.map((e) => ({ e, n: amountOf(e, byId, 'expense') })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5);
  const budgets = d.budgets.spend.filter((r) => r.total > 0);
  const name = monthName(month);
  const go = (n: number): void => swap('/summary?month=' + addMonths(month + '-01', n).slice(0, 7));
  const m = (n: number): string => showMoney(n, currency);
  const change = lastSpend ? Math.round(((spending - lastSpend) / lastSpend) * 100) : null;

  const text = [
    `NSBudget: ${name}`,
    `Income ${m(income)}`,
    `Spending ${m(spending)}${change !== null ? ` (${change >= 0 ? '+' : ''}${change}% on last month)` : ''}`,
    `${saved >= 0 ? 'Saved' : 'Spent more than earned'} ${m(Math.abs(saved))}${income && saved > 0 ? ` (${pct(saved, income)} of income)` : ''}`,
    '',
    'Main spending:',
    ...top.map((x) => `${x.name}: ${m(x.n)}`),
    ...(rest ? [`Other: ${m(rest)}`] : []),
  ].join('\n');
  const share = (): void => {
    if (navigator.share) void navigator.share({ title: `NSBudget: ${name}`, text }).catch(() => undefined);
    else open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  };

  return (
    <div className="summary" data-summary={month}>
      <div className="head noprint-gap"><h1 tabIndex={-1}>Month summary</h1>
        <div className="row noprint">
          <button type="button" onClick={() => print()}><Printer size={18} aria-hidden="true" /> Print or save as PDF</button>
          <button type="button" onClick={share}><Share2 size={18} aria-hidden="true" /> Share</button>
        </div></div>
      <div className="seg sum-pick noprint" role="group" aria-label="Summary of"><button type="button" aria-pressed="true">Month</button><button type="button" aria-pressed="false" data-year-pick onClick={() => swap('/summary?year=' + month.slice(0, 4))}>Year</button></div>
      <div className="month noprint">
        <button type="button" className="icon" aria-label="Month before" onClick={() => go(-1)}><ChevronLeft aria-hidden="true" /></button>
        <h2>{name}</h2>
        <button type="button" className="icon" aria-label="Month after" onClick={() => go(1)} disabled={month >= periodOf(today())}><ChevronRight aria-hidden="true" /></button>
      </div>
      <p className="print-only sum-title"><strong>{name}</strong> · {showDate(d.from)} to {showDate(d.to)}</p>

      <div className="sum-big">
        <p><small>Income</small><strong className="in">{m(income)}</strong></p>
        <p><small>Spending</small><strong>{m(spending)}</strong>{change !== null ? <small>{change >= 0 ? '+' : ''}{change}% on last month</small> : null}</p>
        <p><small>{saved >= 0 ? 'Saved' : 'Spent more than earned'}</small><strong className={saved >= 0 ? 'in' : 'bad'}>{m(Math.abs(saved))}</strong>{income && saved > 0 ? <small>{pct(saved, income)} of income</small> : null}</p>
      </div>

      {top.length ? (
        <section aria-labelledby="sum-cat"><h2 id="sum-cat">Where the money went</h2>
          <table className="sum-table"><thead><tr><th scope="col">Category</th><th scope="col" className="n">Amount</th><th scope="col" className="n">Share</th></tr></thead>
            <tbody>{top.map((x) => <tr key={x.key}><th scope="row">{x.name}<span className="sum-bar" style={{ width: (x.n / (top[0]!.n || 1)) * 100 + '%' }} aria-hidden="true" /></th><td className="n">{m(x.n)}</td><td className="n">{pct(x.n, spending)}</td></tr>)}
              {rest ? <tr><th scope="row">Other</th><td className="n">{m(rest)}</td><td className="n">{pct(rest, spending)}</td></tr> : null}</tbody></table>
        </section>
      ) : <p className="soft">No spending in {name}.</p>}

      {budgets.length ? (
        <section aria-labelledby="sum-bud"><h2 id="sum-bud">Budgets</h2>
          <table className="sum-table"><thead><tr><th scope="col">Budget</th><th scope="col" className="n">Spent</th><th scope="col" className="n">Budget</th><th scope="col" className="n">Left</th></tr></thead>
            <tbody>{budgets.map((r, i) => <tr key={i} className={r.left < 0 ? 'over' : ''}><th scope="row">{r.account?.name ?? 'All spending'}</th><td className="n">{m(r.used)}</td><td className="n">{m(r.total)}</td><td className="n">{r.left < 0 ? `${m(-r.left)} over` : m(r.left)}</td></tr>)}</tbody></table>
        </section>
      ) : null}

      {big.length ? (
        <section aria-labelledby="sum-big"><h2 id="sum-big">Biggest spends</h2>
          <table className="sum-table"><tbody>{big.map(({ e, n }) => <tr key={e.id}><th scope="row">{e.payee || e.lines.map((l) => byId.get(l.account)).find((a) => a?.type === 'expense')?.name || e.note || 'Entry'}<small> · {showDate(e.date)}</small></th><td className="n">{m(n)}</td></tr>)}</tbody></table>
        </section>
      ) : null}
    </div>
  );
}

/* Year in review (owner 6 Dec 2026): the year on one page, its months side by side. */
function YearSummary({ view, year }: { view: Overview; year: string }) {
  const { currency } = view.settings;
  const y = /^\d{4}$/.test(year) ? year : today().slice(0, 4);
  const d = useData(async () => ({ list: await entriesBetween(`${y}-01-01`, `${y}-12-31`) }), [y, view]);
  if (!d) return <Loading />;
  const byId = view.byId;
  const m = (n: number): string => showMoney(n, currency);
  const income = totalOf(d.list, byId, 'income'), spending = totalOf(d.list, byId, 'expense'), saved = income - spending;
  const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).map((k) => {
    const es = d.list.filter((e) => e.date.startsWith(k));
    return { k, inc: totalOf(es, byId, 'income'), out: totalOf(es, byId, 'expense') };
  });
  const used = months.filter((x) => x.inc || x.out);
  const most = used.reduce<typeof months[number] | null>((a, x) => (!a || x.out > a.out ? x : a), null);
  const least = used.reduce<typeof months[number] | null>((a, x) => (!a || x.out < a.out ? x : a), null);
  const top = breakdown(d.list, byId, 'expense', 'category').filter((x) => x.n > 0).slice(0, 8);
  const high = Math.max(1, ...months.map((x) => x.out));
  const text = [`NSBudget: ${y} in review`, `Income ${m(income)}`, `Spending ${m(spending)}`, `${saved >= 0 ? 'Saved' : 'Spent more than earned'} ${m(Math.abs(saved))}${income && saved > 0 ? ` (${pct(saved, income)} of income)` : ''}`,
    ...(most ? [`Biggest month: ${monthName(most.k)} ${m(most.out)}`] : []), '', 'Main spending:', ...top.map((x) => `${x.name}: ${m(x.n)}`)].join(String.fromCharCode(10));
  return (
    <div className="summary" data-year={y}>
      <div className="head"><h1 tabIndex={-1}>Year in review</h1>
        <div className="row noprint"><button type="button" onClick={() => print()}><Printer size={18} aria-hidden="true" /> Print or save as PDF</button>
          <button type="button" onClick={() => (navigator.share ? void navigator.share({ title: `NSBudget: ${y}`, text }).catch(() => undefined) : void open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'))}><Share2 size={18} aria-hidden="true" /> Share</button></div></div>
      <div className="seg sum-pick noprint" role="group" aria-label="Summary of"><button type="button" aria-pressed="false" onClick={() => swap('/summary')}>Month</button><button type="button" aria-pressed="true">Year</button></div>
      <div className="month noprint">
        <button type="button" className="icon" aria-label="Year before" onClick={() => swap('/summary?year=' + (+y - 1))}><ChevronLeft aria-hidden="true" /></button>
        <h2>{y}</h2>
        <button type="button" className="icon" aria-label="Year after" onClick={() => swap('/summary?year=' + (+y + 1))} disabled={y >= today().slice(0, 4)}><ChevronRight aria-hidden="true" /></button>
      </div>
      <p className="print-only sum-title"><strong>{y} in review</strong></p>
      <div className="sum-big">
        <p><small>Income</small><strong className="in">{m(income)}</strong></p>
        <p><small>Spending</small><strong>{m(spending)}</strong>{used.length ? <small>{m(Math.round(spending / used.length))} a month on average</small> : null}</p>
        <p><small>{saved >= 0 ? 'Saved' : 'Spent more than earned'}</small><strong className={saved >= 0 ? 'in' : 'bad'}>{m(Math.abs(saved))}</strong>{income && saved > 0 ? <small>{pct(saved, income)} of income</small> : null}</p>
      </div>
      <section aria-labelledby="yr-m"><h2 id="yr-m">Each month</h2>
        <table className="sum-table"><thead><tr><th scope="col">Month</th><th scope="col" className="n">Income</th><th scope="col" className="n">Spending</th></tr></thead>
          <tbody>{months.map((x) => <tr key={x.k} className={x === most ? 'most' : ''}><th scope="row">{monthName(x.k).slice(0, 3)}<span className="sum-bar" style={{ width: (x.out / high) * 100 + '%' }} aria-hidden="true" /></th><td className="n">{m(x.inc)}</td><td className="n">{m(x.out)}</td></tr>)}</tbody></table>
        {most && least && most !== least ? <p className="help">Biggest month: <strong>{monthName(most.k)}</strong> ({m(most.out)}). Smallest: {monthName(least.k)} ({m(least.out)}).</p> : null}
      </section>
      {top.length ? <section aria-labelledby="yr-c"><h2 id="yr-c">Where the money went</h2>
        <table className="sum-table"><tbody>{top.map((x) => <tr key={x.key}><th scope="row">{x.name}<span className="sum-bar" style={{ width: (x.n / (top[0]!.n || 1)) * 100 + '%' }} aria-hidden="true" /></th><td className="n">{m(x.n)}</td><td className="n">{pct(x.n, spending)}</td></tr>)}</tbody></table></section> : null}
    </div>
  );
}

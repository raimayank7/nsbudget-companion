/* Month summary (owner 6 Dec 2026): one page for a month, made to print or save as a PDF on one A4 sheet, or to share as text on
   WhatsApp. Income, spending, what was saved, the main categories, the budgets and the biggest spends. */
import { ArrowUpRight, ChartColumn, ChartPie, ChevronLeft, ChevronRight, Gauge, GraduationCap, Mail, Printer, Share2 } from 'lucide-react';
import { addMonths } from '../core/extras';
import { showDate, showMoney, today } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import { entriesBetween, type Overview } from '../core/read';
import { amountOf, breakdown, rangeBefore, totalOf } from '../core/reports';
import { Loading, swap, useData, useRoute } from './kit';
import { loadBudgets, monthName } from './Plans';
import { reportCard, type Card } from '../core/reportcard';
import { Gullu } from './Gullu';
import { helper } from './helper';
import { artUrl } from './artPose';
import { getPref, helperName } from './motion';
import { letterOf } from '../core/letter';

const pct = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)}%` : '');

export function SummaryPage({ view }: { view: Overview }) {
  const ask = useRoute().ask;
  if (ask.get('year')) return <YearSummary view={view} year={ask.get('year')!} />;
  const asked = ask.get('month');
  const month = asked && /^\d{4}-\d{2}$/.test(asked) ? asked : periodOf(today());
  const { currency } = view.settings;
  const d = useData(async () => {
    const [from, to] = periodRange(month);
    /* a month that has not ended is compared with the same number of days of the month before */
    const old = rangeBefore('month', from, today());
    const [now, last, budgets] = await Promise.all([entriesBetween(from, to), entriesBetween(old.from, old.to), loadBudgets(view, month)]);
    return { from, to, now, last, budgets, part: old.part };
  }, [month, view]);
  if (!d) return <Loading />;
  const byId = view.byId;
  const income = totalOf(d.now, byId, 'income'), spending = totalOf(d.now, byId, 'expense');
  const lastSpend = totalOf(d.last, byId, 'expense');
  const saved = income - spending;
  const cats = breakdown(d.now, byId, 'expense', 'category').filter((x) => x.n > 0);
  const top = cats.slice(0, 8);
  /* shares of the categories shown: one with more refunds than spending is not listed */
  const positive = cats.reduce((n, x) => n + x.n, 0);
  const rest = cats.slice(8).reduce((n, x) => n + x.n, 0);
  const big = d.now.map((e) => ({ e, n: amountOf(e, byId, 'expense') })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5);
  /* the limit for all spending counts too */
  const limits = [...(d.budgets.all ? [d.budgets.all] : []), ...d.budgets.spend];
  const budgets = limits.filter((r) => r.total > 0);
  const over = limits.filter((r) => r.left < 0).map((r) => r.account?.name ?? 'Spending');
  /* days the person wrote something down: not opening balances or entries NSBudget added */
  const days = new Set(d.now.filter((e) => e.kind !== 'opening' && !e.tags.includes('auto')).map((e) => e.date)).size;
  const than = d.part ? 'on last month by this time' : 'on last month';
  const name = monthName(month);
  const go = (n: number): void => swap('/summary?month=' + addMonths(month + '-01', n).slice(0, 7));
  const m = (n: number): string => showMoney(n, currency);
  const change = lastSpend ? Math.round(((spending - lastSpend) / lastSpend) * 100) : null;

  const lastCats = breakdown(d.last, byId, 'expense', 'category');
  const card = reportCard({ income, spending, lastSpending: lastSpend, days, budgetsOver: over,
    budgets: limits.length, top: cats[0] ? { name: cats[0].name, n: cats[0].n, last: lastCats.find((x) => x.name === cats[0]!.name)?.n ?? 0 } : null, money: m });
  const letter = letterOf({ month: name, helper: helperName(), name: getPref('gname'), income, spending, lastSpending: lastSpend,
    top: cats[0] ? { name: cats[0].name, n: cats[0].n, last: lastCats.find((x) => x.name === cats[0]!.name)?.n ?? 0 } : null,
    biggest: big[0] ? { what: big[0].e.payee || byId.get(big[0].e.lines.find((l) => l.value > 0 && byId.get(l.account)?.type === 'expense')?.account ?? '')?.name || 'one entry', n: big[0].n } : null,
    days, budgetsOver: over, budgets: limits.length, money: m });
  const text = [
    `NSBudget: ${name}`,
    `Income ${m(income)}`,
    `Spending ${m(spending)}${change !== null ? ` (${change >= 0 ? '+' : ''}${change}% ${than})` : ''}`,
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
      {month < periodOf(today()) || ask.get('letter') ? (
        <section className="letter" aria-labelledby="letter-h" data-letter>
          <h2 id="letter-h"><Mail className="hi" aria-hidden="true" />A letter from {helperName()}</h2>
          <p>{letter.hello}</p>
          {letter.lines.map((l, i) => <p key={i}>{l}</p>)}
          <p className="letter-bye">{letter.bye.split(String.fromCharCode(10)).map((l, i) => <span key={i}>{l}<br /></span>)}</p>
        </section>
      ) : null}
      <p className="print-only sum-title"><strong>{name}</strong> · {showDate(d.from)} to {showDate(d.to)}</p>

      <div className="sum-big">
        <p><small>Income</small><strong className="in">{m(income)}</strong></p>
        <p><small>Spending</small><strong>{m(spending)}</strong>{change !== null ? <small>{change >= 0 ? '+' : ''}{change}% {than}</small> : null}</p>
        <p><small>{saved >= 0 ? 'Saved' : 'Spent more than earned'}</small><strong className={saved >= 0 ? 'in' : 'bad'}>{m(Math.abs(saved))}</strong>{income && saved > 0 ? <small>{pct(saved, income)} of income</small> : null}</p>
      </div>

      <ReportCardBox card={card} name={name} />

      {top.length ? (
        <section aria-labelledby="sum-cat"><h2 id="sum-cat"><ChartPie className="hi" aria-hidden="true" />Where the money went</h2>
          <table className="sum-table"><thead><tr><th scope="col">Category</th><th scope="col" className="n">Amount</th><th scope="col" className="n">Share</th></tr></thead>
            <tbody>{top.map((x) => <tr key={x.key}><th scope="row">{x.name}<span className="sum-bar" style={{ width: (x.n / (top[0]!.n || 1)) * 100 + '%' }} aria-hidden="true" /></th><td className="n">{m(x.n)}</td><td className="n">{pct(x.n, positive)}</td></tr>)}
              {rest ? <tr><th scope="row">Other</th><td className="n">{m(rest)}</td><td className="n">{pct(rest, positive)}</td></tr> : null}</tbody></table>
        </section>
      ) : <p className="soft">No spending in {name}.</p>}

      {budgets.length ? (
        <section aria-labelledby="sum-bud"><h2 id="sum-bud"><Gauge className="hi" aria-hidden="true" />Budgets</h2>
          <table className="sum-table"><thead><tr><th scope="col">Budget</th><th scope="col" className="n">Spent</th><th scope="col" className="n">Budget</th><th scope="col" className="n">Left</th></tr></thead>
            <tbody>{budgets.map((r, i) => <tr key={i} className={r.left < 0 ? 'over' : ''}><th scope="row">{r.account?.name ?? 'All spending'}</th><td className="n">{m(r.used)}</td><td className="n">{m(r.total)}</td><td className="n">{r.left < 0 ? `${m(-r.left)} over` : m(r.left)}</td></tr>)}</tbody></table>
        </section>
      ) : null}

      {big.length ? (
        <section aria-labelledby="sum-big"><h2 id="sum-big"><ArrowUpRight className="hi" aria-hidden="true" />Biggest spends</h2>
          <table className="sum-table"><tbody>{big.map(({ e, n }) => <tr key={e.id}><th scope="row">{e.payee || e.lines.map((l) => byId.get(l.account)).find((a) => a?.type === 'expense')?.name || e.note || 'Entry'}<small>{showDate(e.date)}</small></th><td className="n">{m(n)}</td></tr>)}</tbody></table>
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
  /* this month has not ended, so it is left out of the smallest month and the average */
  const full = used.filter((x) => x.k < today().slice(0, 7));
  const done = full.length ? full : used;
  const least = done.reduce<typeof months[number] | null>((a, x) => (!a || x.out < a.out ? x : a), null);
  const average = done.length ? Math.round(done.reduce((n, x) => n + x.out, 0) / done.length) : 0;
  const cats = breakdown(d.list, byId, 'expense', 'category').filter((x) => x.n > 0);
  const positive = cats.reduce((n, x) => n + x.n, 0);
  const top = cats.slice(0, 8);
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
        <p><small>Spending</small><strong>{m(spending)}</strong>{used.length ? <small>{m(average)} a month on average</small> : null}</p>
        <p><small>{saved >= 0 ? 'Saved' : 'Spent more than earned'}</small><strong className={saved >= 0 ? 'in' : 'bad'}>{m(Math.abs(saved))}</strong>{income && saved > 0 ? <small>{pct(saved, income)} of income</small> : null}</p>
      </div>
      <section aria-labelledby="yr-m"><h2 id="yr-m"><ChartColumn className="hi" aria-hidden="true" />Each month</h2>
        <table className="sum-table"><thead><tr><th scope="col">Month</th><th scope="col" className="n">Income</th><th scope="col" className="n">Spending</th></tr></thead>
          <tbody>{months.map((x) => <tr key={x.k} className={x === most ? 'most' : ''}><th scope="row">{monthName(x.k).slice(0, 3)}{x.out > 0 ? <span className="sum-bar" style={{ width: (x.out / high) * 100 + '%' }} aria-hidden="true" /> : null}</th><td className="n">{m(x.inc)}</td><td className="n">{m(x.out)}</td></tr>)}</tbody></table>
        {most && least && most !== least ? <p className="help">Biggest month: <strong>{monthName(most.k)}</strong> ({m(most.out)}). Smallest: {monthName(least.k)} ({m(least.out)}).</p> : null}
      </section>
      {top.length ? <section aria-labelledby="yr-c"><h2 id="yr-c"><ChartPie className="hi" aria-hidden="true" />Where the money went</h2>
        <table className="sum-table"><tbody>{top.map((x) => <tr key={x.key}><th scope="row">{x.name}<span className="sum-bar" style={{ width: (x.n / (top[0]!.n || 1)) * 100 + '%' }} aria-hidden="true" /></th><td className="n">{m(x.n)}</td><td className="n">{pct(x.n, positive)}</td></tr>)}</tbody></table></section> : null}
    </div>
  );
}

/* Gullu's report card for the month (7 Dec 2026), and the same card as a picture to share */
function ReportCardBox({ card, name }: { card: Card; name: string }) {
  const sharePicture = async (): Promise<void> => {
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1080;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0a4a43'; g.fillRect(0, 0, 1080, 1080);
    g.fillStyle = '#fffdf7'; g.beginPath(); g.roundRect(60, 60, 960, 960, 48); g.fill();
    /* the helper's own picture for the card's mood (owner 13 Dec 2026: the picture showed only a shadow and a gold patch, because a
       copy of the on-screen drawing cannot carry its pictures into the canvas) */
    const who = helper();
    for (const src of [artUrl(who, card.mood), artUrl(who, 'happy')]) {
      const img = new Image();
      img.src = src;
      if (await img.decode().then(() => true, () => false)) { g.drawImage(img, 90, 110, 300, 300); break; }
    }
    g.fillStyle = '#0e7c6f'; g.font = '800 44px system-ui, sans-serif'; g.fillText(`${helperName()}'s report card`, 420, 190);
    g.fillStyle = '#59615d'; g.font = '500 34px system-ui, sans-serif'; g.fillText(name, 420, 245);
    if (card.grade !== '-') { g.fillStyle = '#b9892b'; g.font = '900 170px system-ui, sans-serif'; g.fillText(card.grade, 420, 410); }
    const wrap = (t: string, y: number, color: string, label: string): number => {
      g.fillStyle = '#1d2421'; g.font = '800 36px system-ui, sans-serif'; g.fillText(label, 110, y);
      g.fillStyle = color; g.font = '500 36px system-ui, sans-serif';
      let line = '', yy = y + 52;
      for (const w of t.split(' ')) { if (g.measureText(line + w).width > 860) { g.fillText(line, 110, yy); line = ''; yy += 48; } line += w + ' '; }
      g.fillText(line, 110, yy);
      return yy + 80;
    };
    const y = wrap(card.well, 530, '#1d2421', 'What went well');
    wrap(card.tip, y, '#1d2421', `${helperName()}'s tip`);
    g.fillStyle = '#59615d'; g.font = '500 28px system-ui, sans-serif'; g.fillText('NSBudget · budget.niveshsahayak.in', 110, 990);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (!blob) return;
    const file = new File([blob], `NSBudget report card ${name}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `${helperName()}'s report card` }).catch(() => undefined);
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  };
  return (
    <section className="report-card" aria-labelledby="rc-h" data-grade={card.grade}>
      <Gullu mood={card.mood} size={116} />
      <div><h2 id="rc-h"><GraduationCap className="hi" aria-hidden="true" />{helperName()}'s report card</h2>
        {/* no grade before anything is recorded (owner 13 Dec 2026: an empty gold dash looked like a fault) */}
        {card.grade !== '-' ? <p className="rc-grade" aria-label={'Grade ' + card.grade}>{card.grade}</p> : null}
        <p><strong>What went well:</strong> {card.well}</p>
        <p><strong>{helperName()}'s tip:</strong> {card.tip}</p>
        <p className="noprint"><button type="button" data-card-share onClick={() => void sharePicture()}>Share as a picture</button></p></div>
    </section>
  );
}

/* A month of entries and bill dates. */
import type { BillDate } from '../core/extras';
import type { Entry } from '../core/model';
import { decimals, hidden, showDate, showMoney, today } from '../core/money';
import { getWeekStart } from '../core/period';
import { entriesBetween, listBills, type Overview } from '../core/read';
import { BillRow } from './Bills';
import { describe } from './entry';
import { Rows } from './Entries';
import { gridOf } from './files';
import { count, swap, useData, useWide } from './kit';
import { useSwipe } from './motion';
import { isMonthText, MonthBar, useMonthStep } from './Plans';

/* A short amount for a small space, such as ₹1.2L. The full amount is beside the calendar. */
function short(n: number, currency: string): string {
  if (hidden()) return '••••';
  const f = new Intl.NumberFormat('en-IN', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 });
  return f.format(n / 10 ** decimals(currency));
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function CalendarPage({ view, month: asked, day: askedDay }: { view: Overview; month: string | null; day: string | null }) {
  const now = today();
  const isWide = useWide();
  const month = isMonthText(asked) ? asked : now.slice(0, 7);
  const pick = (m: string): void => swap('/calendar?month=' + m);
  const swipe = useSwipe<HTMLTableElement>(useMonthStep(month, pick));
  const days = gridOf(month, getWeekStart());
  const names = DAYS.map((_, i) => DAYS[(i + getWeekStart()) % 7]!);
  const real = days.filter((d): d is string => !!d);
  const day = askedDay && real.includes(askedDay) ? askedDay : real.includes(now) ? now : real[0]!;
  const { currency } = view.settings;
  const d = useData(async () => ({ month, entries: await entriesBetween(real[0]!, real.at(-1)!), bills: await listBills(real[0]!, real.at(-1)!) }), [month]);
  const entries = new Map<string, Entry[]>();
  const bills = new Map<string, BillDate[]>();
  if (d?.month === month) {
    for (const e of d.entries) entries.set(e.date, [...(entries.get(e.date) ?? []), e]);
    for (const b of d.bills) bills.set(b.date, [...(bills.get(b.date) ?? []), b]);
  }
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const todayEntries = [...(entries.get(day) ?? [])].sort((a, b) => (a.id < b.id ? 1 : -1));
  const todayBills = bills.get(day) ?? [];
  const sums = (list: Entry[]): { spent: number; income: number } => {
    const out = { spent: 0, income: 0 };
    for (const e of list) {
      for (const l of e.lines) {
        const t = view.byId.get(l.account)?.type;
        if (t === 'expense') out.spent += l.value;
        else if (t === 'income') out.income -= l.value;
      }
    }
    return out;
  };
  const sum = sums(todayEntries);
  return (
    <div className="calendar-page">
      <h1 tabIndex={-1}>Calendar</h1>
      <section aria-labelledby="cm">
        <MonthBar month={month} set={pick} id="cm" plain />
        <table className="calendar turns" ref={swipe} aria-labelledby="cm"><thead><tr>{names.map((x) => <th key={x} scope="col"><abbr title={x}>{x.slice(0, 2)}</abbr></th>)}</tr></thead>
          <tbody>{weeks.map((w, i) => <tr key={i}>{w.map((x, n) => {
            if (!x) return <td key={n} />;
            const es = entries.get(x) ?? [];
            const bs = bills.get(x) ?? [];
            const open = bs.some((b) => b.status === 'open' || b.status === 'part');
            const marks = [es.some((e) => describe(e, view.byId).tone === 'in') && 'in', es.some((e) => describe(e, view.byId).tone !== 'in') && 'out', bs.length && (open ? 'due' : 'done')].filter(Boolean);
            const s = isWide ? sums(es) : null;
            const text = [es.length && count(es.length, 'entry', 'entries'), bs.length && count(bs.length, 'bill date') + (open ? '' : ', marked')].filter(Boolean).join(', ') || 'nothing';
            return (
              <td key={n}><button type="button" data-day={x} className={x === now ? 'now' : ''} aria-pressed={x === day} onClick={() => swap(`/calendar?month=${month}&day=${x}`)}>
                <span className="sr">{`${showDate(x)}${x === now ? ', today' : ''}: ${text}${s?.income ? `, income ${showMoney(s.income, currency)}` : ''}${s?.spent ? `, spending ${showMoney(s.spent, currency)}` : ''}`}</span><span aria-hidden="true">{Number(x.slice(8))}</span><span className="dots" aria-hidden="true">{marks.map((m) => <i key={String(m)} className={String(m)} />)}</span>
                {s ? <span className="sums" aria-hidden="true">{s.income ? <b className="in">+{short(s.income, currency)}</b> : null}{s.spent ? <b>{s.spent < 0 ? '+' : '−'}{short(Math.abs(s.spent), currency)}</b> : null}{bs.filter((b) => b.status === 'open' || b.status === 'part').slice(0, 2).map((b) => <em key={b.repeat.id}>{b.repeat.data.name}</em>)}</span> : null}</button></td>
            );
          })}</tr>)}</tbody></table>
        <p className="key soft" aria-hidden="true"><span><i className="in" /> Money in</span><span><i className="out" /> Other entries</span><span><i className="due" /> Bill not marked</span><span><i className="done" /> Bill marked</span></p>
      </section>
      <section className="bare" aria-labelledby="cd" data-shown={day}>
        <div className="head"><h2 id="cd">{showDate(day)}{day === now ? ' (today)' : ''}</h2></div>
        {sum.spent || sum.income ? <p>{sum.income ? `Income: ${showMoney(sum.income, currency)}. ` : ''}{sum.spent ? `Spending: ${showMoney(sum.spent, currency)}.` : ''}</p> : null}
        {todayBills.length ? <ul className="bills">{todayBills.map((b) => <BillRow key={b.repeat.id} b={b} view={view} />)}</ul> : null}
        {todayEntries.length ? <Rows entries={todayEntries} view={view} /> : todayBills.length ? null : <p className="empty">Nothing on this day.</p>}
      </section>
    </div>
  );
}

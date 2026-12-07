/* "Safe to spend today" under Ready to spend on Home (work list E1): about how much a day is free until the month ends, after
   the bills, rent, EMIs and SIPs still due. Tap it to see what is kept back. */
import { useState } from 'react';
import { amountOn, datesOf } from '../core/auto';
import type { ExtraOf } from '../core/extras';
import { showDate, showMoney, today } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import { listBills, type Overview } from '../core/read';
import { safeToSpend, type Owed } from '../core/safe';
import { useData } from './kit';

export function SafeLine({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const [open, setOpen] = useState(false);
  const day = today();
  const end = periodRange(periodOf(day))[1];
  const owed = useData(async (): Promise<Owed[]> => {
    const out: Owed[] = [];
    for (const b of await listBills(day, end)) {
      if ((b.status === 'open' || b.status === 'part') && b.repeat.data.entry.kind !== 'income') out.push({ date: b.date, amount: b.amount - b.paid, what: b.repeat.data.name });
    }
    for (const x of view.extras) {
      if (x.kind !== 'auto' || x.state !== 'live') continue;
      const a = (x as ExtraOf<'auto'>).data;
      if (!a.on || !(a.how === 'emi' || a.how === 'move' || (a.how === 'regular' && (a.flow ?? 'out') === 'out'))) continue;
      for (const d of datesOf(a, end)) {
        if (d <= day || a.skip?.includes(d) || (a.pauseFrom && d >= a.pauseFrom && (!a.pauseTo || d <= a.pauseTo))) continue;
        out.push({ date: d, amount: amountOn(a, d), what: a.name || (a.how === 'emi' ? 'EMI' : a.how === 'move' ? 'SIP' : 'Recurring') });
      }
    }
    return out;
  }, [view, day, end]);
  if (!owed || view.ready <= 0) return null;
  const s = safeToSpend(view.ready, owed, day, end);
  return (
    <div className="safe" data-safe={s.perDay}>
      <button type="button" className="plain-button safe-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        {s.left > 0 ? <>Safe to spend today: <strong>about {showMoney(s.perDay, currency)}</strong> a day until {showDate(end)}</>
          : <>Bills and EMIs still due this month are more than the money ready: <strong>{showMoney(-s.left, currency)} short</strong></>}
      </button>
      {open ? (
        <div className="safe-more" data-safe-more>
          <p>{showMoney(view.ready, currency)} ready, {s.held ? `minus ${showMoney(s.held, currency)} still due` : 'nothing more due'} this month, over {s.days} day{s.days === 1 ? '' : 's'}. Income still to come is not counted.</p>
          {s.owed.length ? <ul className="plain">{s.owed.slice(0, 8).map((o, i) => <li key={i} className="between"><span>{o.what} <small className="soft">{showDate(o.date)}</small></span><span>{showMoney(o.amount, currency)}</span></li>)}</ul> : null}
        </div>
      ) : null}
    </div>
  );
}

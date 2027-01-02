/* "Safe to spend today" under Ready to spend on Home (work list E1): about how much a day is free until the month ends, after
   the bills, rent, EMIs and SIPs still due. Tap it to see what is kept back. */
import { useState } from 'react';
import { flowsOf, isMoneyIn } from '../core/cashflow';
import { addDays, type BillDate } from '../core/extras';
import { showDate, showMoney, today } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import { listBills, type Overview } from '../core/read';
import { safeToSpend, type Owed } from '../core/safe';
import { useData } from './kit';

/* the accounts whose money counts as "ready" (the same rule as core/read.ts) */
const isReady = (view: Overview, id: string | undefined): boolean => {
  const a = id ? view.byId.get(id) : undefined;
  return !!a && !a.apart && !a.locked && ['cash', 'bank', 'wallet', 'savings'].includes(a.type);
};
/* a bill that takes money away: not money coming in, and not a move between two ready accounts */
export const billGoesOut = (view: Overview, b: BillDate): boolean =>
  !isMoneyIn(b.repeat.data.entry.kind) && !b.repeat.data.entry.lines.every((l) => isReady(view, l.account));

/* What must still go out of the ready money up to end, worked out as Look ahead does (core/cashflow.ts): unpaid bills (also
   ones from the last month whose date has passed), EMIs until the loan is paid off, SIPs, RD instalments and recurring
   payments that NSBudget adds on their dates. */
export async function owedUntil(view: Overview, day: string, end: string): Promise<Owed[]> {
  const bills = (await listBills(addDays(day, -31), end)).map((b) => (b.date < day ? { ...b, repeat: { ...b.repeat, data: { ...b.repeat.data, name: b.repeat.data.name + ' (date passed)' } } } : b));
  return flowsOf(bills, view.extras, day, end, day, { ready: (id) => isReady(view, id), owed: (id) => Math.max(0, -(view.balances.get(id) ?? 0)) })
    .filter((f) => f.amount < 0).map((f) => ({ date: f.date, amount: -f.amount, what: f.what }));
}

export function SafeLine({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const [open, setOpen] = useState(false);
  const day = today();
  const end = periodRange(periodOf(day))[1];
  const owed = useData(() => owedUntil(view, day, end), [view, day, end]);
  if (!owed) return null;
  const s = safeToSpend(view.ready, owed, day, end);
  /* with no money ready there is nothing to say, unless payments are still due: that warning matters most then */
  if (view.ready <= 0 && !s.held) return null;
  return (
    <div className="safe" data-safe={s.perDay}>
      <button type="button" className="plain-button safe-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        {s.left >= 0 ? <>Safe to spend today: <strong>about {showMoney(s.perDay, currency)}</strong> a day until {showDate(end)}</>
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

/* Look ahead (work list E2-E5, 9 Dec 2026): money ahead for the next 30, 60 or 90 days with the days that would go below zero,
   odd charges worth a second look, the emergency fund meter and a "what if" planner. Everything is worked out from the budget
   on this device and only shown: nothing is added or changed from this page. */
import { AlertTriangle, CalendarRange, ShieldAlert } from 'lucide-react';
import { alertsOf, type Alert } from '../core/alerts';
import { ahead, flowsOf, type Ahead } from '../core/cashflow';
import { addDays, addMonths } from '../core/extras';
import { groupOf } from '../core/model';
import { showDate, showMoney, today } from '../core/money';
import { entriesBetween, listBills, type Overview } from '../core/read';
import { useData } from './kit';
import { getPref } from './motion';


/* The flows and the running balance from today. Shared by the page and the Home card. */
export function useAhead(view: Overview, days: number): Ahead | undefined {
  const day = today();
  return useData(async () => {
    const to = addDays(day, days - 1);
    /* a payment of the last month that is still open is still to be paid, so it counts today */
    const bills = await listBills(addDays(day, -31), to);
    /* the same accounts as "Ready to spend" (read.ts) */
    const ready = (id: string): boolean => { const a = view.byId.get(id); return !!a && !a.apart && !a.locked && ['cash', 'bank', 'wallet', 'savings'].includes(a.type); };
    const owed = (id: string): number => Math.max(0, -(view.balances.get(id) ?? 0));
    return ahead(view.ready, flowsOf(bills, view.extras, day, to, day, { ready, owed }), day, days);
  }, [view, day, days]);
}

export function useAlerts(view: Overview): Alert[] | undefined {
  const { currency } = view.settings;
  return useData(async () => {
    const now = today();
    const list = await entriesBetween(addMonths(now, -13), now);
    const type = (id: string) => view.byId.get(id)?.type;
    const isMoney = (id: string): boolean => { const t = type(id); return !!t && (groupOf(t) === 'own' || groupOf(t) === 'owe'); };
    /* repeating bills already entered are not told as new subscriptions */
    const tracked = view.extras.flatMap((x) => {
      if (x.state !== 'live') return [];
      if (x.kind === 'auto') return x.data.on && x.data.how === 'regular' ? [{ name: x.data.name, category: x.data.other ?? '', amount: x.data.amount ?? 0 }] : [];
      if (x.kind !== 'repeat') return [];
      const cat = x.data.entry.lines.find((l) => l.value > 0 && type(l.account) === 'expense');
      return [{ name: x.data.name, category: cat?.account ?? '', amount: cat?.value ?? 0 }];
    });
    return alertsOf(list, now, (id) => view.byId.get(id)?.name ?? 'One category', (n) => showMoney(n, currency), (id) => type(id) === 'expense', isMoney, addDays, tracked);
  }, [view]);
}

export const seenAlerts = (): string[] => { try { return JSON.parse(getPref('alert-seen') || '[]') as string[]; } catch { return []; } };

/* On Home: one line for the next 60 days, and how many odd charges wait. */
export function AheadCard({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const a = useAhead(view, 60);
  const alerts = useAlerts(view);
  const open = (alerts ?? []).filter((x) => !seenAlerts().includes(x.key)).length;
  if (!a || (!a.totalIn && !a.totalOut && !open)) return null;
  const short = a.firstShort;
  return (
    <section aria-labelledby="h-ahead" className={'ahead-card' + (short ? ' short' : '')} data-ahead-card>
      <div className="head"><h2 id="h-ahead"><CalendarRange className="hi" aria-hidden="true" />Next 60 days</h2><a href="#/ahead">Look ahead</a></div>
      {a.totalIn || a.totalOut ? (
        <p className="ahead-line">{short
          ? <><AlertTriangle size={18} aria-hidden="true" /> <span>Money ready may go below zero on <strong>{showDate(short)}</strong>. Lowest: <strong>{showMoney(a.lowest.balance, currency)}</strong> on {showDate(a.lowest.date)}.</span></>
          : <><CalendarRange size={18} aria-hidden="true" /> <span>{showMoney(a.totalOut, currency)} going out and {showMoney(a.totalIn, currency)} coming in. Lowest point: <strong>{showMoney(a.lowest.balance, currency)}</strong> on {showDate(a.lowest.date)}.</span></>}</p>
      ) : null}
      {open ? <p className="ahead-line"><a href="#/ahead#odd" data-alert-count={open}><ShieldAlert size={18} aria-hidden="true" /> {open === 1 ? '1 charge is' : `${open} charges are`} worth a second look</a></p> : null}
    </section>
  );
}

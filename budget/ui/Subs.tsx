/* Repeat charges found in past spending (work list B3), shown on Recurring entries. Track it fills the recurring form from the
   last charge; "Not a subscription" hides one on this device. Nothing is added or changed until the person saves. */
import { Repeat } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ExtraOf } from '../core/extras';
import { addMonths } from '../core/extras';
import { groupOf } from '../core/model';
import { showDate, showMoney, today } from '../core/money';
import { entriesBetween, type Overview } from '../core/read';
import { findSubs, type Sub, type Tracked } from '../core/subs';

const HIDE = 'nsbudget-subs-hidden';
const EVERY: Record<Sub['every'], string> = { week: 'every week', month: 'every month', quarter: 'every 3 months', year: 'every year' };
const hidden = (): string[] => { try { return JSON.parse(localStorage.getItem(HIDE) ?? '[]') as string[]; } catch { return []; } };

export function SubsFound({ view, onTrack }: { view: Overview; onTrack: (entryId: string, every: Sub['every']) => void }) {
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [hide, setHide] = useState(hidden);
  const { currency } = view.settings;
  useEffect(() => {
    let live = true;
    const now = today();
    /* two years, so a yearly charge is still seen twice just before it renews */
    void entriesBetween(addMonths(now, -25), now).then((list) => {
      if (!live) return;
      const type = (id: string) => view.byId.get(id)?.type;
      const isExpense = (id: string): boolean => type(id) === 'expense';
      const isMoney = (id: string): boolean => { const t = type(id); return !!t && (groupOf(t) === 'own' || groupOf(t) === 'owe'); };
      const tracked: Tracked[] = [
        ...view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live' && x.data.on && x.data.how === 'regular')
          .map((x) => ({ name: x.data.name, category: x.data.other ?? '', amount: x.data.amount ?? 0 })),
        ...view.extras.filter((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.state === 'live').map((x) => {
          const cat = x.data.entry.lines.find((l) => l.value > 0 && isExpense(l.account));
          return { name: x.data.name, category: cat?.account ?? '', amount: cat?.value ?? 0 };
        }),
      ];
      setSubs(findSubs(list, isExpense, isMoney, now, tracked));
    });
    return () => { live = false; };
  }, [view]);
  const shown = (subs ?? []).filter((s) => !hide.includes(s.key));
  if (!shown.length) return null;
  const notOne = (key: string): void => {
    const next = [...hide, key];
    try { localStorage.setItem(HIDE, JSON.stringify(next)); } catch { /* private window: hidden until NSBudget closes */ }
    setHide(next);
  };
  const total = shown.reduce((n, s) => n + s.perYear, 0);
  return (
    <section aria-labelledby="subs-h" className="subs" data-subs>
      <h2 id="subs-h"><Repeat className="hi" aria-hidden="true" />Found in your spending</h2>
      <p className="help">Charges that came back at a steady gap in the last 2 years, such as streaming, a gym or a recharge. Together about <strong>{showMoney(total, currency)} a year</strong>. Track one to have NSBudget add it on its date, or cancel what you no longer use.</p>
      <ul className="auto-list">{shown.map((s) => {
        const name = s.name || view.byId.get(s.category)?.name || 'A repeat charge';
        const cat = view.byId.get(s.category)?.name;
        return (
          <li key={s.key} data-sub={s.key}>
            <div className="text"><strong>{name}</strong>
              <small>{showMoney(s.amount, currency)} {EVERY[s.every]} · about {showMoney(s.perYear, currency)} a year{cat && s.name ? ` · ${cat}` : ''}</small>
              <small>{s.times} times since {showDate(s.first)} · next around {showDate(s.next)}</small>
              {s.amount > s.prev ? <small className="warn" data-sub-rise>Went up from {showMoney(s.prev, currency)} to {showMoney(s.amount, currency)}.</small> : null}
            </div>
            <div className="row">
              <button type="button" className="main" data-sub-track onClick={() => onTrack(s.lastId, s.every)}>Track it</button>
              <button type="button" data-sub-hide onClick={() => notOne(s.key)}>Not a subscription</button>
            </div>
          </li>
        );
      })}</ul>
    </section>
  );
}

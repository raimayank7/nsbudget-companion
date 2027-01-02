/* Home cards for the monthly money letter and the price watch (work list, 7 Dec 2026).
   - LetterCard: in the first 10 days of a month, "Your <month> letter from Gullu is ready" until it is opened once.
   - PriceWatch: a repeat charge found in the last 13 months that went up in its latest charge (Netflix ₹199 -> ₹249); hidden one by
     one with "Got it" on this device. Both only read; nothing is added or changed. */
import { Mail, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { addDays, addMonths } from '../core/extras';
import { groupOf } from '../core/model';
import { showMoney, today, toUnits } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import { monthName } from './Plans';
import { entriesBetween, type Overview } from '../core/read';
import { findSubs, type Sub, type Tracked } from '../core/subs';
import { helperName } from './helper';
import { useData } from './kit';
import { getPref, setPref } from './motion';

export function LetterCard({ view }: { view: Overview }) {
  const now = today();
  const month = periodOf(now);
  const last = addMonths(month + '-01', -1).slice(0, 7);
  const [seen, setSeen] = useState(() => getPref('letter-seen'));
  const [from, to] = periodRange(last);
  const had = useData(async () => (await entriesBetween(from, to)).length > 0, [from, to, view]);
  /* the first 10 days of the person's own month, which may start on payday */
  if (seen === last || now > addDays(periodRange(month)[0], 9) || !had) return null;
  const open = (): void => { setPref('letter-seen', last); setSeen(last); };
  return (
    <a className="card letter-card" href={'#/summary?month=' + last + '&letter=1'} data-letter-card onClick={open}>
      <span className="badge c4"><Mail size={22} aria-hidden="true" /></span>
      <span className="text"><strong>Your {monthName(last)} letter is ready</strong><small>{helperName()} wrote how last month went. Tap to read it.</small></span>
    </a>
  );
}

export function PriceWatch({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const [gone, setGone] = useState<string[]>(() => { try { return JSON.parse(getPref('price-seen') || '[]') as string[]; } catch { return []; } });
  const subs = useData(async (): Promise<Sub[]> => {
    const now = today();
    const list = await entriesBetween(addMonths(now, -13), now);
    const type = (id: string) => view.byId.get(id)?.type;
    const isExpense = (id: string): boolean => type(id) === 'expense';
    const isMoney = (id: string): boolean => { const t = type(id); return !!t && (groupOf(t) === 'own' || groupOf(t) === 'owe'); };
    /* a recurring entry already set up still counts here: its price going up is worth knowing */
    const tracked: Tracked[] = [];
    const recent = addDays(now, -45);   /* the latest charge within about six weeks: news, not history */
    return findSubs(list, isExpense, isMoney, now, tracked)   /* a rise of at least 2% and one rupee: paise on a bill that varies are not news */
      .filter((s) => s.amount - s.prev >= Math.max(toUnits(1), s.prev * 0.02) && s.last >= recent);
  }, [view]);
  const show = (subs ?? []).filter((s) => !gone.includes(s.key + ':' + s.amount)).slice(0, 2);
  if (!show.length) return null;
  const hide = (k: string): void => { const next = [...gone, k].slice(-50); setPref('price-seen', JSON.stringify(next)); setGone(next); };
  return (
    <section aria-labelledby="h-price" className="price-watch" data-price-watch>
      <div className="head"><h2 id="h-price"><TrendingUp className="hi" aria-hidden="true" />Prices that went up</h2><a href="#/recurring">See all repeat charges</a></div>
      <ul className="plain">{show.map((s) => {
        const name = s.name || view.byId.get(s.category)?.name || 'A repeat charge';
        const k = s.key + ':' + s.amount;
        return (
          <li key={k} className="between" data-price={name}>
            <span className="badge c6"><TrendingUp size={18} aria-hidden="true" /></span>
            <span className="text"><strong>{name}</strong><small>Went up from {showMoney(s.prev, currency)} to {showMoney(s.amount, currency)}, about {showMoney((s.amount - s.prev) * (s.perYear / s.amount), currency)} more a year</small></span>
            <button type="button" className="icon plain-button" aria-label={'Got it: ' + name} onClick={() => hide(k)}><X size={18} aria-hidden="true" /></button>
          </li>
        );
      })}</ul>
    </section>
  );
}

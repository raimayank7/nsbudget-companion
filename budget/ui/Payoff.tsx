/* The debt payoff planner (work list B4) on Loans and lending: rates and minimum payments of the loans and cards, one amount a month
   for all of them, and when each is cleared with "smallest first" or "highest interest first". Rates and minimums start from a
   saved EMI and are kept on this device only. Nothing is added to the budget. */
import { TrendingDown } from 'lucide-react';
import { useState } from 'react';
import type { ExtraOf } from '../core/extras';
import { addMonths } from '../core/extras';
import type { Account } from '../core/model';
import { plainMoney, readMoney, showMoney, today } from '../core/money';
import { payoff, type Debt, type Method } from '../core/payoff';
import type { Overview } from '../core/read';

const KEY = 'nsbudget-payoff';
type Saved = { rows: Record<string, { rate: string; min: string }>; monthly: string; method: Method };
const load = (): Saved => {
  try { return { rows: {}, monthly: '', method: 'highest', ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>) }; } catch { return { rows: {}, monthly: '', method: 'highest' }; }
};
const monthOf = (n: number): string => new Date(addMonths(today().slice(0, 8) + '01', n) + 'T00:00:00Z').toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
/* "12,5" and "18%" are read as meant; null is text that is not a rate */
export const rateOf = (t: string): number | null => {
  const v = t.trim().replace(/\s*%$/, '').replace(/^(\d+),(\d{1,2})$/, '$1.$2');
  return !v ? 0 : /^(\d+(\.\d*)?|\.\d+)$/.test(v) ? Number(v) : null;
};
const yearsOf = (n: number): string => (n < 12 ? `${n} month${n === 1 ? '' : 's'}` : `${Math.floor(n / 12)} yr${n % 12 ? ` ${n % 12} mo` : ''}`);

export function PayoffPlanner({ view, owed }: { view: Overview; owed: { a: Account; left: number }[] }) {
  const { currency } = view.settings;
  const [s, setS] = useState(load);
  const save = (next: Saved): void => { setS(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* not kept in a private window */ } };
  const emi = (id: string) => view.extras.find((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live' && x.data.how === 'emi' && x.data.account === id)?.data;
  const rowOf = (a: Account): { rate: string; min: string } => {
    const e = emi(a.id);
    return s.rows[a.id] ?? { rate: e?.rate ? String(e.rate / 100) : '', min: e?.amount ? plainMoney(e.amount, currency).replace(/\.0+$/, '') : '' };
  };
  const set = (id: string, part: Partial<{ rate: string; min: string }>, a: Account): void => save({ ...s, rows: { ...s.rows, [id]: { ...rowOf(a), ...part } } });
  if (!owed.length) return null;
  const debts: Debt[] = owed.map(({ a, left }) => {
    const r = rowOf(a);
    return { id: a.id, balance: left, rate: rateOf(r.rate) ?? 0, min: readMoney(r.min || '0', currency, true) ?? 0 };
  });
  /* text that cannot be read is pointed out, never counted as 0 without saying */
  const badRate = owed.some(({ a }) => rateOf(rowOf(a).rate) === null);
  const badAll = !!s.monthly.trim() && readMoney(s.monthly, currency, true) === null;
  const mins = debts.reduce((n, d) => n + d.min, 0);
  const monthly = Math.max(readMoney(s.monthly || '0', currency, true) ?? 0, mins);
  const ready = !badRate && debts.every((d) => d.min > 0);
  const plans = ready ? { smallest: payoff(debts, monthly, 'smallest'), highest: payoff(debts, monthly, 'highest') } : null;
  /* only the minimums: each debt on its own, so a cleared one's money does not move to the others */
  const alone = ready ? debts.map((d) => payoff([d], d.min, s.method)) : null;
  const onlyMins = alone ? { ok: alone.every((x) => x.ok), months: Math.max(0, ...alone.map((x) => x.months)), interest: alone.reduce((n, x) => n + x.interest, 0) } : null;
  const p = plans?.[s.method];
  const name = (id: string): string => view.byId.get(id)?.name ?? '';
  return (
    <section aria-labelledby="po-h" className="payoff" data-payoff>
      <h2 id="po-h"><TrendingDown className="hi" aria-hidden="true" />Plan to clear your debts</h2>
      <p className="help">Type each one's interest rate and the least you pay every month, then how much you can pay in all each month. NSBudget works out which to clear first and when you are free of debt. Kept on this device only; nothing is added to your budget.</p>
      <ul className="auto-list">{owed.map(({ a, left }) => {
        const r = rowOf(a);
        return (
          <li key={a.id} data-payoff-row={a.name}>
            <span><strong>{a.name}</strong><small> {showMoney(left, currency)} left</small></span>
            <div className="field"><label htmlFor={'po-r-' + a.id}>Interest (% a year)</label><input id={'po-r-' + a.id} name={'porate-' + a.id} inputMode="decimal" value={r.rate} onChange={(e) => set(a.id, { rate: e.target.value }, a)} /></div>
            <div className="field"><label htmlFor={'po-m-' + a.id}>Least each month</label><input id={'po-m-' + a.id} name={'pomin-' + a.id} inputMode="decimal" value={r.min} onChange={(e) => set(a.id, { min: e.target.value }, a)} /></div>
          </li>
        );
      })}</ul>
      <div className="field"><label htmlFor="po-all">I can pay each month, in all</label><input id="po-all" name="poall" inputMode="decimal" value={s.monthly} placeholder={mins ? plainMoney(mins, currency).replace(/\.0+$/, '') : ''} onChange={(e) => save({ ...s, monthly: e.target.value })} />
        {mins ? <p className="help">At least {showMoney(mins, currency)}, the minimums together. Anything more clears the debts sooner.</p> : null}</div>
      <fieldset className="po-way"><legend>Clear first</legend>
        {(['highest', 'smallest'] as Method[]).map((m) => (
          <label key={m}><input type="radio" name="poway" value={m} checked={s.method === m} onChange={() => save({ ...s, method: m })} />
            <span><strong>{m === 'highest' ? 'Highest interest first' : 'Smallest first'}</strong>
              <small>{plans ? (plans[m].ok ? `Free of debt by ${monthOf(plans[m].months)} · interest ${showMoney(plans[m].interest, currency)}` : 'These payments do not clear the debts') : m === 'highest' ? 'Pays the least interest' : 'Clears a debt sooner, which keeps you going'}</small></span></label>
        ))}
      </fieldset>
      {badAll ? <p className="problem" role="alert">The amount you can pay each month is not a number. Type it like 20000.</p> : null}
      {badRate ? <p className="problem" role="alert">Type each interest rate as a number, such as 12.5.</p> : null}
      {!ready ? <p className="help">Type the least each month for every debt to see the plan.</p> :p && !p.ok ? (
        <p className="notice" data-payoff-never>At these payments the debts are never cleared: the interest is more than what is paid. Pay more each month, or check the rates.</p>
      ) : p ? (
        <div data-payoff-result>
          <p><strong>Free of debt by {monthOf(p.months)}</strong> ({yearsOf(p.months)}), with {showMoney(p.interest, currency)} interest in all.
            {onlyMins?.ok && onlyMins.months > p.months ? ` Paying only the minimums would take until ${monthOf(onlyMins.months)} and cost ${showMoney(onlyMins.interest - p.interest, currency)} more interest.` : ''}
            {plans && plans.highest.ok && plans.smallest.ok && plans.smallest.interest > plans.highest.interest ? ` Highest interest first saves ${showMoney(plans.smallest.interest - plans.highest.interest, currency)} over smallest first.` : ''}</p>
          <ol className="po-order">{p.order.map((o) => <li key={o.id}>{name(o.id)}: cleared in {monthOf(o.month)}</li>)}</ol>
          <p className="help">An estimate: interest is counted monthly on what is left. Your lender's figures can differ a little. Not financial advice.</p>
        </div>
      ) : null}
    </section>
  );
}

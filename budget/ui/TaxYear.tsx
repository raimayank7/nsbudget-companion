/* Year-end tax page (work list B6, 9 Dec 2026): one financial year from the budget, ready to show the person who files the
   return, with the old-regime deductions chosen in Planning and a place to compare with Form 16. Information only, not advice. */
import { ArrowDownLeft, FileCheck, PiggyBank, Printer, Receipt } from 'lucide-react';
import { useState } from 'react';
import type { ExtraOf } from '../core/extras';
import { decimals, readMoney, showDate, showMoney, today } from '../core/money';
import { fyOf, taxSaved } from '../core/plans';
import { entriesBetween, type Overview } from '../core/read';
import { yearSummary } from '../core/taxyear';
import { Amount, Info, Loading, Money, useData } from './kit';
import { getPref, setPref } from './motion';

const KIND = { salary: 'Salary', interest: 'Interest and dividends', rent: 'Rent received', other: 'Other income' } as const;

export function TaxYearPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const now = fyOf(today());
  const years = [now, fyOf(`${+now.from.slice(0, 4) - 1}-06-01`), fyOf(`${+now.from.slice(0, 4) - 2}-06-01`)];
  const [pick, setPick] = useState(now.name);
  const fy = years.find((y) => y.name === pick) ?? now;
  const d = useData(async () => ({ fy: fy.name, entries: await entriesBetween(fy.from, fy.to) }), [fy.name, view]);
  const key = 'form16-' + fy.name;
  /* each year has its own Form 16 figures */
  const read16 = (): { key: string; gross: string; tds: string } => { try { const v = JSON.parse(getPref(key) || '') as { gross: string; tds: string }; return { key, gross: v.gross, tds: v.tds }; } catch { return { key, gross: '', tds: '' }; } };
  const [typed16, setF16] = useState(read16);
  const f16 = typed16.key === key ? typed16 : read16();
  const set16 = (p: Partial<typeof f16>): void => { const n = { ...f16, ...p }; setF16(n); setPref(key, n.gross || n.tds ? JSON.stringify({ gross: n.gross, tds: n.tds }) : ''); };
  const items = view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live' && x.data.how === 'tax');
  const ready = d && d.fy === fy.name;
  const s = ready ? yearSummary(d.entries, view.accounts.map((a) => ({ id: a.id, name: a.name, type: a.type })), fy) : null;
  const ded = ready ? taxSaved(items, d.entries, fy) : null;
  const salary = s ? s.income.filter((x) => x.kind === 'salary').reduce((n, x) => n + x.n, 0) : 0;
  const gross = f16.gross.trim() ? readMoney(f16.gross, currency, true) : null;
  const tds = f16.tds.trim() ? readMoney(f16.tds, currency, true) : null;
  /* within 100 of the currency counts as the same */
  const close = 100 * 10 ** decimals(currency);
  return (
    <div className="taxyear-page" data-taxyear={fy.name}>
      <div className="head"><h1 tabIndex={-1}>Tax year summary</h1><button type="button" className="noprint" onClick={() => print()}><Printer size={18} aria-hidden="true" /> Print or save as PDF</button></div>
      <div className="field noprint"><label htmlFor="ty-fy">Financial year</label><select id="ty-fy" name="tyfy" value={pick} onChange={(e) => setPick(e.target.value)}>{years.map((y) => <option key={y.name} value={y.name}>{y.name} ({showDate(y.from)} to {showDate(y.to)})</option>)}</select></div>
      <p className="soft">From your NSBudget entries between {showDate(fy.from)} and {showDate(fy.to)}{fy.name === now.name ? ', up to today' : ''}. Information to share with whoever files your return; it is not tax advice and does not work out your tax.</p>
      {!s || !ded ? <Loading /> : <>
        <section aria-labelledby="ty-in"><h2 id="ty-in"><ArrowDownLeft className="hi" aria-hidden="true" />Income</h2>
          {s.income.length ? <table className="numbers ty-table"><tbody>{s.income.map((x) => <tr key={x.id}><th scope="row">{x.name}<small>{KIND[x.kind]}</small></th><td><Amount n={x.n} currency={currency} /></td></tr>)}</tbody>
            <tfoot><tr><th scope="row">Total income</th><td><Amount n={s.totalIncome} currency={currency} /></td></tr></tfoot></table> : <p className="soft">No income entries in this year.</p>}
          {s.benefits ? <p className="help">Your employer also paid {showMoney(s.benefits, currency)} (such as their PF share). It is not take-home pay.</p> : null}
        </section>
        <section aria-labelledby="ty-tax"><h2 id="ty-tax"><Receipt className="hi" aria-hidden="true" />Tax already paid</h2>
          {s.taxPaid.length ? <table className="numbers ty-table"><tbody>{s.taxPaid.map((x) => <tr key={x.id}><th scope="row">{x.name}</th><td><Amount n={x.n} currency={currency} /></td></tr>)}</tbody>
            <tfoot><tr><th scope="row">Total</th><td><Amount n={s.totalTax} currency={currency} /></td></tr></tfoot></table> : <p className="soft">No entries in categories such as Income tax, Advance tax or TDS.</p>}
          {s.refunds ? <p>Tax refunds received: <strong>{showMoney(s.refunds, currency)}</strong></p> : null}
        </section>
        <section aria-labelledby="ty-ded"><h2 id="ty-ded"><PiggyBank className="hi" aria-hidden="true" />Deductions (old tax regime)</h2>
          {items.length ? <table className="numbers ty-table"><tbody>
            <tr><th scope="row">Section 123, earlier 80C<small>Limit ₹1,50,000</small></th><td><Amount n={ded.c80} currency={currency} /></td></tr>
            <tr><th scope="row">Section 126, earlier 80D<small>Health insurance</small></th><td><Amount n={ded.d80} currency={currency} /></td></tr></tbody></table>
            : <p className="soft">Choose which savings and categories count in <a href="#/planning">Planning › Tax saving</a>. The new tax regime does not allow these deductions.</p>}
        </section>
        <section aria-labelledby="ty-16" className="noprint-empty"><h2 id="ty-16"><FileCheck className="hi" aria-hidden="true" />Compare with Form 16</h2>
          <p className="soft">Type two figures from the Form 16 your employer gave you, to check them against your entries. Kept on this device.</p>
          <div className="two-fields"><Money label="Gross salary in Form 16" name="tygross" currency={currency} value={f16.gross} set={(gross) => set16({ gross })} />
            <Money label="Tax deducted (TDS) in Form 16" name="tytds" currency={currency} value={f16.tds} set={(t) => set16({ tds: t })} /></div>
          {gross !== null || tds !== null ? <ul className="plain ty-check" data-form16>
            {gross !== null ? <li>{Math.abs(gross - salary) < close ? 'Salary matches your entries.' : `Salary in your entries is ${showMoney(salary, currency)}, ${showMoney(Math.abs(gross - salary), currency)} ${salary < gross ? 'less' : 'more'} than Form 16. Gross salary includes tax, PF and other deductions; check that salary entries are added in full.`}</li> : null}
            {tds !== null ? <li>{Math.abs(tds - s.totalTax) < close ? 'Tax paid matches your entries.' : `Tax paid in your entries is ${showMoney(s.totalTax, currency)}; Form 16 says ${showMoney(tds, currency)}.`}</li> : null}
          </ul> : null}
        </section>
        <Info title="About this page"><p>Income and tax come from the categories of your entries: a category with Income tax, Advance tax, TDS or Self assessment in its name counts as tax paid; Tax refund is shown apart. Section numbers are those of the Income-tax Act, 2025, which applies from 1 April 2026. Rules change: check with your tax filer.</p></Info>
      </>}
    </div>
  );
}

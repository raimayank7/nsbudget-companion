/* Year-end tax page (work list B6, 9 Dec 2026): one financial year (1 April to 31 March) of what NSBudget knows that a tax filer
   asks about: income by category (salary, interest, rent, other), tax already paid (income tax, advance tax, TDS categories),
   the employer's PF share, and the old-regime deductions chosen in Planning. Information only, not tax advice. Pure; paise. */
import type { Entry } from './model';

export type Named = { id: string; name: string; type: string };
export type YearSum = {
  income: { id: string; name: string; n: number; kind: 'salary' | 'interest' | 'rent' | 'other' }[];
  totalIncome: number; taxPaid: { id: string; name: string; n: number }[]; totalTax: number; benefits: number; refunds: number;
};

const kindOf = (name: string): YearSum['income'][number]['kind'] =>
  /cashback|reward/i.test(name) ? 'other' : /salary|\bwages?\b|(?<!\b(?:google|amazon|apple|samsung) )\bpay\b|bonus|stipend/i.test(name) ? 'salary'
    : /interest|dividend/i.test(name) ? 'interest' : /\brent(al)?\b/i.test(name) ? 'rent' : 'other';
const isTax = (name: string): boolean => /income tax|advance tax|\btds\b|self.assessment|capital gains tax/i.test(name);
/* only an income-tax refund: "City tax refund" and property or road tax refunds stay in income */
const isRefund = (name: string): boolean => /\b(income[ -]?tax|tds) refunds?\b|^\s*tax refunds?\s*$/i.test(name);

export function yearSummary(entries: Entry[], accounts: Named[], fy: { from: string; to: string }): YearSum {
  const by = new Map(accounts.map((a) => [a.id, a]));
  const inc = new Map<string, number>();
  const tax = new Map<string, number>();
  let benefits = 0;
  let refunds = 0;
  for (const e of entries) {
    if (e.state !== 'live' || e.date < fy.from || e.date > fy.to) continue;
    for (const l of e.lines) {
      const a = by.get(l.account);
      if (!a) continue;
      if (a.type === 'income') {
        if (isRefund(a.name)) refunds -= l.value;
        else inc.set(a.id, (inc.get(a.id) ?? 0) - l.value);
      } else if (a.type === 'expense' && isTax(a.name)) tax.set(a.id, (tax.get(a.id) ?? 0) + l.value);
      else if (a.type === 'benefit') benefits -= l.value;
    }
  }
  const income = [...inc].filter(([, n]) => n).map(([id, n]) => ({ id, name: by.get(id)!.name, n, kind: kindOf(by.get(id)!.name) }))
    .sort((a, b) => ['salary', 'interest', 'rent', 'other'].indexOf(a.kind) - ['salary', 'interest', 'rent', 'other'].indexOf(b.kind) || b.n - a.n);
  const taxPaid = [...tax].filter(([, n]) => n).map(([id, n]) => ({ id, name: by.get(id)!.name, n })).sort((a, b) => b.n - a.n);
  return { income, totalIncome: income.reduce((n, x) => n + x.n, 0), taxPaid, totalTax: taxPaid.reduce((n, x) => n + x.n, 0), benefits, refunds };
}

/* Makes the right lines for each everyday action. The database checks the result again before saving it. */
import { groupOf, MAX_AMOUNT, OPENING, RuleError, SORT, type Account, type EntryFields, type Kind, type Line } from './model';

export type When = { date: string; payee?: string; note?: string; tags?: string[]; who?: string; due?: string };
export type Part = { account: string; amount: number };

function positive(n: number, what = 'amount'): number {
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_AMOUNT) throw new RuleError(`Type an ${what} above 0.`);
  return n;
}

const sum = (parts: Part[]): number => parts.reduce((n, p) => n + positive(p.amount), 0);

/* Joins lines for the same account and drops zero lines. */
function make(kind: Kind, w: When, plus: Part[], minus: Part[], needsDetails = false): EntryFields {
  if (sum(plus) !== sum(minus)) throw new RuleError('The amounts do not add up.');
  const all = new Map<string, number>();
  for (const p of plus) all.set(p.account, (all.get(p.account) ?? 0) + p.amount);
  for (const p of minus) {
    if (plus.some((x) => x.account === p.account)) throw new RuleError('Choose two different accounts.');
    all.set(p.account, (all.get(p.account) ?? 0) - p.amount);
  }
  const lines: Line[] = [...all].map(([account, n]) => ({ account, amount: n, value: n }));
  return { date: w.date, kind, payee: (w.payee ?? '').trim(), note: (w.note ?? '').trim(), lines, needsDetails, tags: w.tags ?? [], who: (w.who ?? '').trim(), due: w.due ?? '' };
}

export const spend = (w: When, from: string, parts: Part[]): EntryFields => make('expense', w, parts, [{ account: from, amount: sum(parts) }]);
export const refund = (w: When, into: string, parts: Part[]): EntryFields => make('refund', w, [{ account: into, amount: sum(parts) }], parts);
export const earn = (w: When, into: string, income: string, amount: number): EntryFields => make('income', w, [{ account: into, amount }], [{ account: income, amount }]);

/* Money lent to one or more people at once, such as their shares of a bill you paid (owner 6 Dec 2026). Not spending. */
export const lendTo = (w: When, from: string, parts: Part[]): EntryFields => make('lend', w, parts, [{ account: from, amount: sum(parts) }]);

/* Money received or paid for a reason that is not known yet. It is not income or spending until it is sorted. */
export const unknownIn = (w: When, into: string, amount: number): EntryFields => make('sort', w, [{ account: into, amount }], [{ account: SORT, amount }], true);
export const unknownOut = (w: When, from: string, amount: number): EntryFields => make('sort', w, [{ account: SORT, amount }], [{ account: from, amount }], true);

/* Also used for putting money into savings and investments, and for paying a card bill. Only the fee is spending. */
export function move(w: When, from: string, to: string, amount: number, fee?: Part): EntryFields {
  const plus = [{ account: to, amount }, ...(fee ? [fee] : [])];
  return make('transfer', w, plus, [{ account: from, amount: sum(plus) }]);
}

/* Chooses the right kind of entry from the two accounts, such as money lent or borrowed. */
export function moveBetween(w: When, from: Account, to: Account, amount: number, fee?: Part): EntryFields {
  if (fee) return move(w, from.id, to.id, amount, fee);
  const own = (a: Account): boolean => groupOf(a.type) === 'own';
  let kind: Kind = 'transfer';
  if (to.type === 'lent') kind = 'lend';
  else if (from.type === 'lent') kind = 'lent-back';
  else if ((from.type === 'borrowed' || from.type === 'loan') && own(to)) kind = 'borrow';
  else if (from.type === 'advance' && own(to)) kind = 'advance-in';
  else if (to.type === 'advance' && own(from)) kind = 'advance-back';
  return make(kind, w, [{ account: to.id, amount }], [{ account: from.id, amount }]);
}

/* What an account already held, or what was already owed, when the budget started. Less than 0 means overdrawn or owed. */
export function openingBalance(date: string, account: string, balance: number): EntryFields {
  const a = { account, amount: Math.abs(balance) };
  const o = { account: OPENING, amount: Math.abs(balance) };
  return make('opening', { date }, [balance > 0 ? a : o], [balance > 0 ? o : a]);
}

export type LoanSplit = { principal: number; costs: Part[] };

/* Only interest and fees are spending. If they are not known yet, the full payment comes off the loan for now. */
export function payLoan(w: When, from: string, loan: string, paid: number, split: LoanSplit | null): EntryFields {
  positive(paid);
  const principal = split ? split.principal : paid;
  const costs = split?.costs ?? [];
  if (!Number.isSafeInteger(principal) || principal < 0) throw new RuleError('The loan amount cannot be less than 0.');
  if (principal + costs.reduce((n, c) => n + c.amount, 0) !== paid) throw new RuleError('The loan amount, interest and fees must add up to what was paid.');
  if (!principal) throw new RuleError('If nothing came off the loan, add this as spending on interest or fees.');
  return make('loan-payment', w, [{ account: loan, amount: principal }, ...costs], [{ account: from, amount: paid }], !split);
}

/* Adds the missing details to the same payment, so the money paid does not change. */
export function fixLoanPayment(e: EntryFields, loan: string, split: LoanSplit): EntryFields {
  const from = e.lines.filter((l) => l.value < 0);
  if (e.kind !== 'loan-payment' || !e.needsDetails || from.length !== 1) throw new RuleError('This payment does not need details.');
  return payLoan(e, from[0]!.account, loan, -from[0]!.value, split);
}

/* Works out the interest from what the lender says is still owed. */
export function splitFromOwed(paid: number, owedBefore: number, owedNow: number): { principal: number; interest: number } {
  const principal = owedBefore - owedNow;
  if (![paid, owedBefore, owedNow].every((n) => Number.isSafeInteger(n) && n >= 0) || principal < 0 || principal > paid) {
    throw new RuleError('These amounts do not fit this payment. Check for other payments, fees or new borrowing.');
  }
  return { principal, interest: paid - principal };
}

export const advanceIn = (w: When, into: string, advance: string, amount: number): EntryFields => make('advance-in', w, [{ account: into, amount }], [{ account: advance, amount }]);
export const advanceEarned = (w: When, advance: string, income: string, amount: number): EntryFields => make('advance-earned', w, [{ account: advance, amount }], [{ account: income, amount }]);
export const advanceBack = (w: When, advance: string, from: string, amount: number): EntryFields => make('advance-back', w, [{ account: advance, amount }], [{ account: from, amount }]);

export const lend = (w: When, from: string, person: string, amount: number): EntryFields => make('lend', w, [{ account: person, amount }], [{ account: from, amount }]);
export function lentBack(w: When, into: string, person: string, amount: number, interest?: Part): EntryFields {
  const minus = [{ account: person, amount }, ...(interest ? [interest] : [])];
  return make('lent-back', w, [{ account: into, amount: sum(minus) }], minus);
}
export const writeOff = (w: When, person: string, expense: string, amount: number): EntryFields => make('write-off', w, [{ account: expense, amount }], [{ account: person, amount }]);
export const borrow = (w: When, into: string, person: string, amount: number): EntryFields => make('borrow', w, [{ account: into, amount }], [{ account: person, amount }]);

/* The whole salary is income once. It is split between money received, the person's own PF, tax, advances and other deductions. */
export function salary(w: When, income: string, total: number, received: Part[], deductions: Part[]): EntryFields {
  positive(total);
  if (sum(received) + sum(deductions) !== total) throw new RuleError('The money received and deductions must add up to the total salary.');
  return make('salary', w, [...received, ...deductions], [{ account: income, amount: total }]);
}

/* Only the employer's EPF part. EPS is a pension, so it is never added to the EPF balance. */
export const employerBenefit = (w: When, into: string, benefit: string, amount: number): EntryFields => make('benefit', w, [{ account: into, amount }], [{ account: benefit, amount }]);

/* percent has up to two decimal places, so 12% is 1200 and 8.33% is 833. The result is rounded to a whole rupee if roundTo is 100. */
export function percentOf(amount: number, percentTimes100: number, roundTo = 1): number {
  if (![amount, percentTimes100, roundTo].every((n) => Number.isSafeInteger(n) && n >= 0) || roundTo < 1 || percentTimes100 > 10_000) throw new RuleError('Check the amount and percentage.');
  const top = BigInt(amount) * BigInt(percentTimes100);
  const bottom = 10_000n * BigInt(roundTo);
  return Number((top * 2n + bottom) / (bottom * 2n)) * roundTo;
}

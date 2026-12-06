/* Turns what was typed in the entry form into an entry and back, and describes entries in plain words. */
import { groupOf, MAX_TAGS, RuleError, SORT, type Account, type AccountType, type Entry, type EntryFields, type Kind } from '../core/model';
import { plainMoney, readMoney, today } from '../core/money';
import { advanceEarned, earn, employerBenefit, lentBack, moveBetween, payLoan, refund, salary, spend, unknownIn, unknownOut, writeOff, type Part, type When } from '../core/rules';

export type Tab = 'spend' | 'income' | 'move' | 'unsure';
export type Form = {
  tab: Tab; date: string; payee: string; note: string;
  /* Used unless spending is split between categories. Then each part has its own amount. */
  amount: string; account: string;
  parts: { account: string; amount: string }[]; refund: boolean;
  income: string; to: string;
  /* A transfer fee, or the interest and fees inside a loan payment. */
  cost: string; costAccount: string; costUnknown: boolean;
  out: boolean;
  /* Tags are typed with commas between them. due links this entry to a bill date. */
  tags: string; who: string; due: string;
};

export const emptyForm = (account = ''): Form => ({
  tab: 'spend', date: today(), payee: '', note: '', amount: '', account, parts: [{ account: '', amount: '' }], refund: false,
  income: '', to: '', cost: '', costAccount: '', costUnknown: false, out: false,
  tags: '', who: '', due: '',
});

type Find = Map<string, Account>;

export function readTags(text: string): string[] {
  const out: string[] = [];
  for (const t of text.split(',').map((x) => x.trim()).filter(Boolean)) if (!out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  if (out.length > MAX_TAGS) throw new RuleError(`Use up to ${MAX_TAGS} tags.`);
  if (out.some((t) => t.length > 30)) throw new RuleError('Each tag can have up to 30 characters.');
  return out;
}

export const whenOf = (f: Pick<Form, 'date' | 'payee' | 'note' | 'tags' | 'who' | 'due'>): When => {
  if (!f.date) throw new RuleError('Choose a date.');
  return { date: f.date, payee: f.payee, note: f.note, tags: readTags(f.tags), who: f.who, due: f.due };
};
const whenBack = (e: EntryFields): Pick<Form, 'date' | 'payee' | 'note' | 'tags' | 'who' | 'due'> => ({ date: e.date, payee: e.payee, note: e.note, tags: e.tags.join(', '), who: e.who, due: e.due });

/* The example in the message follows the currency: yen has no smaller unit, a dinar has three decimals (sweep, 6 Dec 2026). */
export function amountHelp(what: string, currency: string): string {
  let d = 2;
  try { d = new Intl.NumberFormat('en-IN', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { /* two */ }
  return d === 0 ? `Type the ${what} as a whole number above 0, such as 1,250.` : `Type the ${what} as a number above 0, such as 1,250.${'5'.padEnd(d, '0')}.`;
}

export function build(f: Form, byId: Find, currency: string): EntryFields {
  const money = (text: string, what: string): number => {
    const n = readMoney(text, currency);
    if (n === null) throw new RuleError(amountHelp(what, currency));
    return n;
  };
  const pick = (id: string, what: string): Account => {
    const a = byId.get(id);
    if (!a) throw new RuleError(`Choose ${what}.`);
    return a;
  };
  const w = whenOf(f);
  if (f.tab === 'spend') {
    const parts = f.parts.map((p) => ({ amount: money(f.parts.length > 1 ? p.amount : f.amount, 'amount'), account: pick(p.account, 'a category').id }));
    const a = pick(f.account, f.refund ? 'where the refund went' : 'how you paid').id;
    return f.refund ? refund(w, a, parts) : spend(w, a, parts);
  }
  const amount = money(f.amount, 'amount');
  if (f.tab === 'income') return earn(w, pick(f.account, 'where the money went').id, pick(f.income, 'what it was for').id, amount);
  if (f.tab === 'unsure') {
    const a = pick(f.account, 'the account').id;
    return f.out ? unknownOut(w, a, amount) : unknownIn(w, a, amount);
  }
  const from = pick(f.account, 'where the money came from');
  const to = pick(f.to, 'where the money went');
  const loan = to.type === 'loan';
  if (loan && f.costUnknown) return payLoan(w, from.id, to.id, amount, null);
  if (loan && !f.cost.trim()) throw new RuleError('Type the interest and fees (0 if there were none), or choose "I do not know yet".');
  const cost = f.cost.trim() ? readMoney(f.cost, currency, true) : 0;
  if (cost === null) throw new RuleError(loan ? 'Check the interest and fees amount.' : 'Check the fee amount.');
  const costs: Part[] = cost ? [{ amount: cost, account: pick(f.costAccount, loan ? 'a category for the interest and fees' : 'a category for the fee').id }] : [];
  if (!loan) return moveBetween(w, from, to, amount, costs[0]);
  if (cost > amount) throw new RuleError('The interest and fees cannot be more than the amount paid.');
  return payLoan(w, from.id, to.id, amount, { principal: amount - cost, costs });
}

/* Returns null for entries that this form cannot change yet. */
export function toForm(e: EntryFields, byId: Find, currency: string): Form | null {
  const plus = e.lines.filter((l) => l.value > 0).map((l) => ({ account: l.account, amount: l.value }));
  const minus = e.lines.filter((l) => l.value < 0).map((l) => ({ account: l.account, amount: -l.value }));
  const show = (n: number): string => plainMoney(n, currency);
  const base = { ...emptyForm(), ...whenBack(e) };
  const is = (id: string, t: AccountType): boolean => byId.get(id)?.type === t;
  if (e.kind === 'expense' || e.kind === 'refund') {
    const [money, parts] = e.kind === 'expense' ? [minus, plus] : [plus, minus];
    if (money.length !== 1) return null;
    return { ...base, refund: e.kind === 'refund', account: money[0]!.account, amount: show(money[0]!.amount), parts: parts.map((p) => ({ account: p.account, amount: show(p.amount) })) };
  }
  if (minus.length !== 1) return null;
  const from = minus[0]!;
  if (e.kind === 'income') return plus.length === 1 ? { ...base, tab: 'income', account: plus[0]!.account, income: from.account, amount: show(from.amount) } : null;
  if (e.kind === 'sort') {
    const out = plus[0]!.account === SORT;
    return plus.length === 1 && e.needsDetails ? { ...base, tab: 'unsure', out, account: out ? from.account : plus[0]!.account, amount: show(from.amount) } : null;
  }
  if (!['transfer', 'loan-payment', 'lend', 'lent-back', 'borrow', 'advance-in', 'advance-back'].includes(e.kind)) return null;
  const to = plus.filter((p) => !is(p.account, 'expense'));
  const cost = plus.filter((p) => is(p.account, 'expense'));
  if (to.length !== 1 || cost.length > 1 || is(to[0]!.account, 'loan') !== (e.kind === 'loan-payment')) return null;
  const loan = e.kind === 'loan-payment';
  return {
    ...base, tab: 'move', account: from.account, to: to[0]!.account, amount: show(loan ? from.amount : to[0]!.amount),
    cost: cost[0] ? show(cost[0].amount) : loan && !e.needsDetails ? '0' : '', costAccount: cost[0]?.account ?? '', costUnknown: e.needsDetails,
  };
}

/* ---- Lending, advances and money paid by an employer ---- */

export type Action = 'back' | 'lost' | 'earned' | 'employer';
export type Special = Pick<Form, 'date' | 'payee' | 'note' | 'tags' | 'who' | 'due' | 'amount' | 'cost' | 'costAccount'> & { action: Action; account: string; other: string };

export const ACTIONS: Record<Action, { title: string; account: string; other: string; help: string }> = {
  back: { title: 'Money paid back to you', account: 'Who paid you back?', other: 'Received in', help: 'This is your own money coming back, so it is not income. Only extra interest is income.' },
  lost: { title: 'Money that will not be paid back', account: 'Who owed you?', other: 'Spending category', help: 'Use this only if you no longer expect to get it back. The amount is then counted as spending.' },
  earned: { title: 'Earned from an advance', account: 'Which advance?', other: 'Income category', help: 'You already received this money. It becomes income now, but your bank or cash balance does not change.' },
  employer: { title: 'Paid by your employer', account: 'Added to', other: 'Type of payment', help: 'For example, the employer\'s EPF share. It is not part of your take-home pay. Do not add EPS here, because EPS is a pension and has no balance.' },
};

export const emptySpecial = (action: Action, account = ''): Special => ({ action, account, other: '', date: today(), payee: '', note: '', tags: '', who: '', due: '', amount: '', cost: '', costAccount: '' });

/* Which accounts can be chosen for each action. */
export const fitsAction = (action: Action, side: 'account' | 'other') => (a: Account): boolean => {
  if (action === 'back') return side === 'account' ? a.type === 'lent' : isMoney(a) && a.type !== 'lent';
  if (action === 'lost') return side === 'account' ? a.type === 'lent' : a.type === 'expense';
  if (action === 'earned') return side === 'account' ? a.type === 'advance' : a.type === 'income';
  return side === 'account' ? groupOf(a.type) === 'own' : a.type === 'benefit';
};

export function buildSpecial(f: Special, byId: Find, currency: string): EntryFields {
  const amount = readMoney(f.amount, currency);
  if (amount === null) throw new RuleError(amountHelp('amount', currency));
  const pick = (id: string, what: string): string => {
    if (!byId.get(id)) throw new RuleError(`Choose an answer for "${what}".`);
    return id;
  };
  const w = whenOf(f);
  const account = pick(f.account, ACTIONS[f.action].account);
  const other = pick(f.other, ACTIONS[f.action].other);
  if (f.action === 'lost') return writeOff(w, account, other, amount);
  if (f.action === 'earned') return advanceEarned(w, account, other, amount);
  if (f.action === 'employer') return employerBenefit(w, account, other, amount);
  const cost = f.cost.trim() ? readMoney(f.cost, currency, true) : 0;
  if (cost === null) throw new RuleError('Check the interest amount.');
  return lentBack(w, other, account, amount, cost ? { account: pick(f.costAccount, 'Income category for the interest'), amount: cost } : undefined);
}

export function toSpecial(e: EntryFields, byId: Find, currency: string): Special | null {
  const plus = e.lines.filter((l) => l.value > 0);
  const minus = e.lines.filter((l) => l.value < 0);
  if (plus.length !== 1) return null;
  const size = (n: number): string => plainMoney(Math.abs(n), currency);
  const base = { ...emptySpecial('back'), ...whenBack(e) };
  if (e.kind === 'lent-back') {
    const person = minus.filter((l) => byId.get(l.account)?.type === 'lent');
    const gain = minus.filter((l) => byId.get(l.account)?.type === 'income');
    if (person.length !== 1 || gain.length > 1 || person.length + gain.length !== minus.length || byId.get(plus[0]!.account)?.type === 'lent') return null;
    return { ...base, account: person[0]!.account, other: plus[0]!.account, amount: size(person[0]!.value), cost: gain[0] ? size(gain[0].value) : '', costAccount: gain[0]?.account ?? '' };
  }
  if (minus.length !== 1) return null;
  const amount = size(plus[0]!.value);
  if (e.kind === 'write-off') return { ...base, action: 'lost', account: minus[0]!.account, other: plus[0]!.account, amount };
  if (e.kind === 'advance-earned') return { ...base, action: 'earned', account: plus[0]!.account, other: minus[0]!.account, amount };
  return e.kind === 'benefit' ? { ...base, action: 'employer', account: plus[0]!.account, other: minus[0]!.account, amount } : null;
}

/* ---- Salary ---- */

export type Pay = Pick<Form, 'date' | 'payee' | 'note' | 'tags' | 'who' | 'due'> & {
  income: string; total: string; account: string; cuts: { account: string; amount: string }[];
};
export const emptyPay = (account = '', income = ''): Pay => ({ date: today(), payee: '', note: '', tags: '', who: '', due: '', income, total: '', account, cuts: [] });

/* What reaches the bank. It is null until every amount can be read. */
export function takeHome(f: Pay, currency: string): number | null {
  const total = readMoney(f.total, currency);
  const cuts = f.cuts.map((c) => readMoney(c.amount, currency));
  if (total === null || cuts.some((c) => c === null)) return null;
  return total - cuts.reduce<number>((n, c) => n + c!, 0);
}

export function buildPay(f: Pay, byId: Find, currency: string): EntryFields {
  const w = whenOf(f);
  const total = readMoney(f.total, currency);
  if (total === null) throw new RuleError('Type your total salary as a number above 0.');
  if (!byId.get(f.income)) throw new RuleError('Choose the income category.');
  const cuts: Part[] = f.cuts.map((c, i) => {
    const amount = readMoney(c.amount, currency);
    if (amount === null) throw new RuleError(`Type the amount for deduction ${i + 1}.`);
    if (!byId.get(c.account)) throw new RuleError(`Choose where deduction ${i + 1} went.`);
    return { account: c.account, amount };
  });
  const home = total - cuts.reduce((n, c) => n + c.amount, 0);
  if (home < 0) throw new RuleError('The deductions are more than the total salary.');
  if (home && !byId.get(f.account)) throw new RuleError('Choose where the salary was received.');
  return salary(w, f.income, total, home ? [{ account: f.account, amount: home }] : [], cuts);
}

export function toPay(e: EntryFields, byId: Find, currency: string): Pay | null {
  const minus = e.lines.filter((l) => l.value < 0);
  if (e.kind !== 'salary' || minus.length !== 1) return null;
  const plus = e.lines.filter((l) => l.value > 0);
  const home = plus.find((l) => ['bank', 'cash', 'wallet'].includes(byId.get(l.account)?.type ?? ''));
  const cuts = plus.filter((l) => l !== home).map((l) => ({ account: l.account, amount: plainMoney(l.value, currency) }));
  return { ...whenBack(e), income: minus[0]!.account, total: plainMoney(-minus[0]!.value, currency), account: home?.account ?? '', cuts };
}

export const KIND_NAMES: Record<Kind, string> = {
  expense: 'Spending', refund: 'Refund', income: 'Income', benefit: 'Paid by employer', transfer: 'Transfer', 'loan-payment': 'Loan payment', salary: 'Salary',
  'advance-in': 'Advance received', 'advance-earned': 'Advance earned', 'advance-back': 'Advance returned', lend: 'Money lent', 'lent-back': 'Lent money returned',
  'write-off': 'Lent money not coming back', borrow: 'Money borrowed', sort: 'Reason not added yet', opening: 'Opening balance', adjust: 'Balance correction',
};

export type Tone = 'in' | 'out' | 'move';
export type Summary = { title: string; sub: string; amount: number; tone: Tone; tag: string };

/* The entries can load a moment before the accounts, so an unknown account must never stop the page.
   If an account is given, the amount is how much this entry changed that account. Owed amounts stay positive. */
export function describe(e: EntryFields, byId: Find, account = ''): Summary {
  const name = (id: string): string => byId.get(id)?.name ?? 'Unknown account';
  const names = (sign: 1 | -1): string => e.lines.filter((l) => Math.sign(l.value) === sign).map((l) => name(l.account)).join(', ');
  const plus = e.lines.filter((l) => l.value > 0);
  const size = plus.reduce((n, l) => n + l.value, 0);
  let tone: Tone = 'move';
  let sub = `${names(-1)} to ${names(1)}`;
  let title = KIND_NAMES[e.kind];
  if (e.kind === 'expense') {
    tone = 'out';
    sub = `${e.payee ? names(1) + ', paid' : 'Paid'} from ${names(-1)}`;
    title = names(1);
  } else if (e.kind === 'write-off') {
    tone = 'out';
    sub = names(-1);
  } else if (e.kind === 'refund') {
    tone = 'in';
    sub = `${names(-1)}, to ${names(1)}`;
  } else if (e.kind === 'income' || e.kind === 'salary' || e.kind === 'benefit' || e.kind === 'advance-earned') {
    tone = 'in';
    sub = `${e.payee || e.kind !== 'income' ? names(-1) + ', into' : 'Into'} ${names(1)}`;
    if (e.kind === 'income') title = names(-1);
  } else if (e.kind === 'sort') {
    const out = plus.some((l) => l.account === SORT);
    tone = out ? 'out' : 'in';
    sub = out ? `Paid from ${names(-1)}` : `Received in ${names(1)}`;
  } else if (e.kind === 'opening') {
    sub = e.lines.filter((l) => byId.get(l.account)?.type !== 'opening').map((l) => name(l.account)).join(', ');
  }
  let amount = tone === 'out' ? -size : size;
  if (account) {
    const l = e.lines.find((x) => x.account === account);
    const a = byId.get(account);
    if (l && a) {
      const flip = groupOf(a.type) === 'owe' || groupOf(a.type) === 'income' || groupOf(a.type) === 'benefit';
      amount = flip ? 0 - l.value : l.value;
    }
  }
  return { title: e.payee || title, sub, amount, tone, tag: e.needsDetails ? 'Needs details' : '' };
}

export const TYPES: { type: AccountType; name: string; help: string }[] = [
  { type: 'cash', name: 'Cash', help: 'Notes and coins you have.' },
  { type: 'bank', name: 'Bank account', help: 'A savings or current account you use for everyday money.' },
  { type: 'wallet', name: 'Wallet or prepaid card', help: 'Money kept in a payment app or on a prepaid card.' },
  { type: 'savings', name: 'Savings', help: 'Fixed deposits, recurring deposits, PPF, EPF and similar.' },
  { type: 'investment', name: 'Investment', help: 'Mutual funds, shares, NPS and similar. You can type its current value at any time.' },
  { type: 'thing', name: 'Something you own', help: 'A home, vehicle, jewellery and similar. You can type its current value at any time.' },
  { type: 'lent', name: 'Money you lent', help: 'Use one account for each person.' },
  { type: 'waiting', name: 'Money due to you', help: 'Money you are sure you will receive, such as a deposit, or EPF not yet in your passbook.' },
  { type: 'card', name: 'Credit card or pay later', help: 'Buying something with it raises what you owe. Paying the bill is a transfer, so it is not counted twice.' },
  { type: 'loan', name: 'Loan', help: 'Only interest and fees are counted as spending.' },
  { type: 'borrowed', name: 'Borrowed money or an unpaid bill', help: 'Use one account for each person or bill.' },
  { type: 'advance', name: 'Advance you received', help: 'You owe this until you earn it or pay it back.' },
  { type: 'income', name: 'Income category', help: 'Such as salary, business income or interest received.' },
  { type: 'expense', name: 'Spending category', help: 'Such as groceries, rent or travel.' },
  { type: 'benefit', name: 'Paid by employer', help: 'Such as the employer\'s EPF share. It is not part of your take-home pay.' },
];
export const typeName = (t: AccountType): string => TYPES.find((x) => x.type === t)?.name ?? 'Used by the app';

/* How a balance is shown to the person. What they owe and earn is shown as a positive number. */
export const shown = (a: Pick<Account, 'type'>, balance: number): number => {
  const g = groupOf(a.type);
  return g === 'owe' || g === 'income' || g === 'benefit' ? 0 - balance : balance;
};

export const isMoney = (a: Account): boolean => groupOf(a.type) === 'own' || groupOf(a.type) === 'owe';

/* Sorted by type and then name. Hidden accounts are left out unless already chosen. */
export function choices(accounts: Account[], fits: (a: Account) => boolean, chosen: string): Account[] {
  const order = (a: Account): number => TYPES.findIndex((t) => t.type === a.type);
  return accounts.filter((a) => fits(a) && (!a.hidden || a.id === chosen)).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
}

export type { Entry };

export const DEBTS = ['loan', 'card', 'borrowed', 'advance'];
export const hasThread = (a: Account | undefined): a is Account => !!a && a.state === 'live' && [...DEBTS, 'lent', 'waiting'].includes(a.type);

/* What a budget is made of, and the checks every item must pass before it is saved or restored.

   Every entry has lines that add up to zero. A plus line raises what the person owns or spends, or lowers what they owe.
   A minus line lowers what they own, or raises what they owe or earn. Money is always a whole number of the smallest unit. */

import { isLook } from './look';

export const ACCOUNT_TYPES = {
  cash: 'own', bank: 'own', wallet: 'own', savings: 'own', investment: 'own', thing: 'own', lent: 'own', waiting: 'own',
  card: 'owe', loan: 'owe', borrowed: 'owe', advance: 'owe',
  income: 'income', expense: 'expense',
  /* Paid by an employer for the person, such as employer PF. Not part of take-home pay. */
  benefit: 'benefit',
  /* Used by the app itself. */
  opening: 'system', sort: 'system',
} as const;

export type AccountType = keyof typeof ACCOUNT_TYPES;
export type Group = (typeof ACCOUNT_TYPES)[AccountType];
export const groupOf = (t: AccountType): Group => ACCOUNT_TYPES[t];

export const OPENING = 'sys-opening';
export const SORT = 'sys-sort';

export type AccountFields = {
  name: string; type: AccountType; currency: string;
  /* Which ready-made group it came from, such as "D1". Empty if the person made it. */
  from: string;
  /* Locked money, such as PPF, is never shown as ready to spend. */
  locked: boolean; hidden: boolean; note: string;
  /* Not counted in what the person owns, owes or has ready to spend. */
  apart?: true;
  /* The person's own logo, photo or icon (look.ts). Without it, the app chooses one from the name. */
  look?: string;
};

export const KINDS = [
  'expense', 'refund', 'income', 'benefit', 'transfer', 'loan-payment', 'salary', 'advance-in', 'advance-earned', 'advance-back',
  'lend', 'lent-back', 'write-off', 'borrow', 'sort', 'opening', 'adjust',
] as const;
export type Kind = (typeof KINDS)[number];

/* amount is in the account's own currency. value is in the budget's main currency. They are the same until foreign currencies are added. */
export type Line = { account: string; amount: number; value: number };
/* who is the family member who paid. due links the entry to a bill date, as "bill ID:date". */
export type EntryFields = {
  date: string; kind: Kind; payee: string; note: string; lines: Line[]; needsDetails: boolean;
  tags: string[]; who: string; due: string;
};
/* What an investment or thing was worth at the end of a day, typed by the person. It is never income. */
export type ValueFields = { account: string; date: string; value: number };
/* monthStart is from 1 to 28. weekStart is 0 for Sunday to 6 for Saturday. Without them, months start on the 1st and weeks on Monday. */
/* tools lists the optional features turned on in Settings › Optional features (22 Dec 2026), such as 'notes'. */
export type SettingsFields = { name: string; currency: string; monthStart?: number; weekStart?: number; tools?: string[] };

export type Item = { id: string; rev: string; state: 'live' | 'trash'; trashedAt: string | null };
export type Account = AccountFields & Item;
/* accounts lists the line accounts, so the database can find an account's entries quickly. */
export type Entry = EntryFields & Item & { accounts: string[] };
export type Value = ValueFields & Item;
export type Settings = SettingsFields & { id: 'settings'; rev: string; budgetId: string; made: string };

/* The most one line can hold is ₹1,000 crore, and every total is checked too, so sums always stay exact. */
export const MAX_AMOUNT = 1_000_000_000_000;
export const MAX_LINES = 60;

type Check = (v: unknown) => boolean;
export const text = (max: number, min = 0): Check => (v) => typeof v === 'string' && v.length <= max && v.trim().length >= min;
const bool: Check = (v) => typeof v === 'boolean';
export const isId: Check = (v) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);
export const isRev: Check = (v) => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
export const isTime: Check = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && !Number.isNaN(Date.parse(v));
export const isCurrency: Check = (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v);

export function isDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '1900-01-01' || v > '2199-12-31') return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/* Every part must be present and valid. Extra parts may be missing, and nothing else is allowed. */
export const shape = (s: Record<string, Check>, extra: Record<string, Check> = {}): Check => (v) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  const fits = (parts: Record<string, Check>, k: string): boolean => Object.hasOwn(parts, k) && parts[k]!((v as Record<string, unknown>)[k]);
  return Object.keys(s).every((k) => Object.hasOwn(v, k)) && keys.every((k) => fits(s, k) || fits(extra, k));
};

export const isWhole = (min: number, max: number): Check => (v) => Number.isSafeInteger(v) && !Object.is(v, -0) && (v as number) >= min && (v as number) <= max;
const isLine = shape({
  account: isId,
  amount: (v) => isWhole(-MAX_AMOUNT, MAX_AMOUNT)(v) && v !== 0,
  value: (v) => isWhole(-MAX_AMOUNT, MAX_AMOUNT)(v) && v !== 0,
});

function isLines(v: unknown): boolean {
  if (!Array.isArray(v) || v.length < 2 || v.length > MAX_LINES || !v.every(isLine)) return false;
  const lines = v as Line[];
  return new Set(lines.map((l) => l.account)).size === lines.length
    && lines.every((l) => Math.sign(l.amount) === Math.sign(l.value))
    && lines.reduce((n, l) => n + l.value, 0) === 0;
}

export const MAX_TAGS = 10;
const isTags: Check = (v) => Array.isArray(v) && v.length <= MAX_TAGS && v.every((t) => typeof t === 'string' && t.length <= 30 && t.trim() === t && t !== '' && !t.includes(','))
  && new Set(v.map((t: string) => t.toLowerCase())).size === v.length;
const isDue: Check = (v) => {
  if (v === '') return true;
  const [id, date, more] = typeof v === 'string' ? v.split(':') : [];
  return isId(id) && isDate(date) && more === undefined;
};

const accountParts = {
  name: text(80, 1), type: (v: unknown) => typeof v === 'string' && Object.hasOwn(ACCOUNT_TYPES, v), currency: isCurrency,
  from: (v: unknown) => typeof v === 'string' && /^([A-J]\d{1,2})?$/.test(v), locked: bool, hidden: bool, note: text(500),
};
const entryParts = { date: isDate as Check, kind: (v: unknown) => KINDS.includes(v as Kind), payee: text(80), note: text(500), lines: isLines, needsDetails: bool, tags: isTags, who: text(40), due: isDue };
const valueParts = { account: isId, date: isDate as Check, value: isWhole(0, MAX_AMOUNT) };
const settingsParts = { name: text(80, 1), currency: isCurrency };
/* tools: any short name, so a budget from a newer version still opens in an older one */
const isToolList: Check = (v) => Array.isArray(v) && v.length <= 30 && v.every((t) => typeof t === 'string' && /^[a-z][a-z0-9-]{0,23}$/.test(t)) && new Set(v).size === v.length;
const settingsMore = { monthStart: isWhole(1, 28), weekStart: isWhole(0, 6), tools: isToolList };
const accountMore = { apart: (v: unknown) => v === true, look: isLook };
const itemParts = {
  id: isId, rev: isRev, state: (v: unknown) => v === 'live' || v === 'trash', trashedAt: (v: unknown) => v === null || isTime(v),
};
const stateFits = (v: Item): boolean => (v.state === 'trash') === (v.trashedAt !== null);

export const isAccountFields = shape(accountParts, accountMore);
export const isEntryFields = shape(entryParts);
export const isValueFields = shape(valueParts);
export const isSettingsFields = shape(settingsParts, settingsMore);

const accountShape = shape({ ...accountParts, ...itemParts }, accountMore);
export const isAccount: Check = (v) => accountShape(v) && stateFits(v as Account);
const entryShape = shape({ ...entryParts, ...itemParts, accounts: Array.isArray });
export const isEntry: Check = (v) => entryShape(v) && stateFits(v as Entry) && JSON.stringify((v as Entry).accounts) === JSON.stringify(accountsOf((v as Entry).lines));
const valueShape = shape({ ...valueParts, ...itemParts });
export const isValue: Check = (v) => valueShape(v) && stateFits(v as Value);
export const isSettings = shape({ ...settingsParts, id: (v) => v === 'settings', rev: isRev, budgetId: isId, made: isTime }, settingsMore);

export const accountsOf = (lines: Line[]): string[] => lines.map((l) => l.account).sort();

/* A message that can be shown to the person as it is. */
export class PlainError extends Error {}
/* A change that breaks the budget's rules. */
export class RuleError extends PlainError {}

type Side = { plus: readonly (Group | AccountType)[]; minus: readonly (Group | AccountType)[]; mustPlus?: readonly (Group | AccountType)[]; mustMinus?: readonly (Group | AccountType)[] };
const MONEY = ['own', 'owe'] as const;

/* Which accounts each kind of entry may use. This is what stops, for example, a loan payment from being saved as all spending. */
const RULES: Record<Kind, Side> = {
  expense: { plus: ['expense'], minus: MONEY },
  refund: { plus: MONEY, minus: ['expense'] },
  income: { plus: MONEY, minus: ['income'] },
  benefit: { plus: ['own'], minus: ['benefit'] },
  transfer: { plus: [...MONEY, 'expense'], minus: MONEY, mustPlus: MONEY },
  'loan-payment': { plus: ['loan', 'borrowed', 'card', 'expense'], minus: ['own'], mustPlus: ['loan', 'borrowed', 'card'] },
  salary: { plus: [...MONEY, 'expense'], minus: ['income'] },
  'advance-in': { plus: ['own'], minus: ['advance'] },
  'advance-earned': { plus: ['advance'], minus: ['income'] },
  'advance-back': { plus: ['advance'], minus: ['own'] },
  lend: { plus: ['lent'], minus: MONEY },
  'lent-back': { plus: MONEY, minus: ['lent', 'income'], mustMinus: ['lent'] },
  'write-off': { plus: ['expense'], minus: ['lent'] },
  borrow: { plus: ['own'], minus: ['borrowed', 'loan'] },
  sort: { plus: [...MONEY, 'sort'], minus: [...MONEY, 'sort'] },
  opening: { plus: [...MONEY, 'opening'], minus: [...MONEY, 'opening'] },
  adjust: { plus: [...MONEY, 'expense'], minus: [...MONEY, 'income'] },
};

export function checkRules(e: EntryFields, find: (id: string) => Account | undefined, currency: string): void {
  const rule = RULES[e.kind];
  let plus = false;
  let minus = false;
  let system = 0;
  let money = 0;
  for (const l of e.lines) {
    const a = find(l.account);
    if (!a || a.state !== 'live') throw new RuleError('One of the accounts is not in this budget or is in Trash. Choose another account, or restore it first.');
    if (a.currency !== currency || l.amount !== l.value) throw new RuleError('Foreign currencies are not ready yet.');
    const is = (list: readonly (Group | AccountType)[]): boolean => list.includes(a.type) || list.includes(groupOf(a.type));
    if (!is(l.value > 0 ? rule.plus : rule.minus)) throw new RuleError(`"${a.name}" cannot be used this way in this kind of entry.`);
    if (groupOf(a.type) === 'system') system++;
    if (is(MONEY)) money++;
    if (l.value > 0 && is(rule.mustPlus ?? rule.plus)) plus = true;
    if (l.value < 0 && is(rule.mustMinus ?? rule.minus)) minus = true;
  }
  if (!plus || !minus) throw new RuleError('This entry does not have all the accounts it needs.');
  if ((e.kind === 'sort' || e.kind === 'opening') && (system !== 1 || money !== e.lines.length - 1)) throw new RuleError('This entry does not have all the accounts it needs.');
  if (e.kind === 'adjust' && (e.lines.length !== 2 || money !== 1)) throw new RuleError('A balance correction needs one account and one reason.');
  if (e.needsDetails && e.kind !== 'loan-payment' && e.kind !== 'sort') throw new RuleError('Only loan payments and money to sort can need details.');
}

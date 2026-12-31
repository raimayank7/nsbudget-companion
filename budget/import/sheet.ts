/* Import from your own sheet (owner 6 Dec 2026): any Excel or CSV with one entry a row, NSBudget's own template, or the export of another
   budget app such as Money Manager. Nothing is saved here: the import screen shows the columns, the names and every line first.
   - Columns are matched by their headings; the person can change each one.
   - Names (accounts, categories) are matched to the budget's own by name; a name that is not there becomes a new account or category,
     or goes To sort, as the person chooses.
   - Amounts are kept in paise, like everywhere in NSBudget. */
import { groupOf, SORT, type Account, type AccountType, type EntryFields } from '../core/model';
import { earn, moveBetween, refund, spend, unknownIn, unknownOut, type When } from '../core/rules';
import { Statement } from './statement';

export const FIELDS = ['date', 'type', 'amount', 'out', 'in', 'account', 'category', 'sub', 'to', 'payee', 'note', 'tags'] as const;
export type Field = (typeof FIELDS)[number];
export type Columns = Partial<Record<Field, number>>;

export const FIELD_NAMES: Record<Field, string> = {
  date: 'Date', type: 'Type (spending, income or transfer)', amount: 'Amount', out: 'Money out', in: 'Money in', account: 'Account (paid from or into)',
  category: 'Category', sub: 'Subcategory', to: 'Moved to (account)', payee: 'Shop or person', note: 'Note', tags: 'Tags',
};

/* Heading words for each field. Money Manager writes Period, Accounts, Category, Subcategory, Note, Income/Expense, Description, Amount. */
const HEAD: [Field, RegExp][] = [
  ['date', /^(date|day|period|txn date|transaction date|dated|when)$/],
  ['type', /^(type|income\s*\/\s*expense|expense\s*\/\s*income|in\s*\/\s*out|kind|transaction type|entry type|dr\s*\/\s*cr)$/],
  ['out', /^(expense|expenses|spent|spending|money out|paid out|debit|withdrawal|out)(\s*\(.*\))?$/],
  ['in', /^(income|money in|received|paid in|credit|deposit|in)(\s*\(.*\))?$/],
  ['amount', /^(amount|amt|value|sum|inr|rs\.?|₹|price|total)(\s*\(.*\))?$/],
  ['account', /^(account|accounts|from account|paid from|wallet|payment mode|mode|bank|source)$/],
  ['sub', /^(sub\s*category|subcategory|sub-category|sub)$/],
  ['category', /^(category|categories|head|expense head|group|purpose|for)$/],
  ['to', /^(to account|to|moved to|transfer to|destination)$/],
  ['payee', /^(payee|shop or person|shop|merchant|store|person|paid to|party|name|vendor)$/],
  ['note', /^(note|notes|description|details|remarks|memo|narration|comment|particulars)$/],
  ['tags', /^(tags?|labels?|project|trip|event)$/],
];
const clean = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim();
export const nameKey = (s: string): string => s.toLowerCase().replace(/[^a-z0-9ऀ-ൿ]+/g, '');

/* The heading row (one of the first 20) and which column is which. */
export function findColumns(rows: unknown[][]): { head: number; cols: Columns; names: string[] } {
  let best = { head: -1, cols: {} as Columns, score: 0, names: [] as string[] };
  rows.slice(0, 20).forEach((row, r) => {
    const cols: Columns = {};
    let score = 0;
    (row ?? []).forEach((cell, c) => {
      const h = clean(cell).toLowerCase();
      if (!h || h.length > 40) return;
      for (const [f, re] of HEAD) {
        if (cols[f] === undefined && re.test(h)) {
          cols[f] = c;
          score += f === 'date' || f === 'amount' || f === 'out' || f === 'in' ? 3 : 1;
          break;
        }
      }
    });
    if (score > best.score) best = { head: r, cols, score, names: (row ?? []).map(clean) };
  });
  /* Money Manager has two Accounts columns; the second is the other account of a transfer. */
  const h = best.names;
  if (best.cols.to === undefined) {
    const acc = h.map((x, i) => [x.toLowerCase(), i] as const).filter(([x]) => /^accounts?$/.test(x)).map(([, i]) => i);
    if (acc.length > 1 && rows.slice(best.head + 1).some((r) => /[^\d\s.,₹()+-]/.test(clean(r?.[acc[1]!])))) best.cols.to = acc[1];
  }
  return { head: best.head, cols: best.cols, names: best.names };
}

export type SheetLine = {
  i: number; row: number; date: string; dir: 'in' | 'out' | 'move'; amount: number;
  account: string; other: string; sub: string; payee: string; note: string; tags: string[]; problem: string;
};

const num = (v: unknown): number => {
  if (typeof v === 'number') return v;
  const s = clean(v).replace(/[₹,\s]|rs\.?|inr/gi, '');
  if (!s) return NaN;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /\bdr$/i.test(s);
  const n = parseFloat(s.replace(/[()]/g, '').replace(/^-/, '').replace(/(dr|cr)$/i, ''));
  return neg ? -n : n;
};
const typeOf = (v: string): 'in' | 'out' | 'move' | '' => {
  const t = v.toLowerCase();
  if (!t) return '';
  if (/transfer|move|self|contra/.test(t)) return 'move';
  if (/^(exp|expense|spend|spent|spending|out|debit|dr|paid|payment|withdraw)/.test(t)) return 'out';
  if (/^(inc|income|in|credit|cr|received|receipt|deposit|salary|refund)/.test(t)) return 'in';
  return '';
};

/* Rows under the heading -> lines. A row with neither a date nor an amount (a total, a blank) is left out quietly. */
export function readLines(rows: unknown[][], head: number, cols: Columns): SheetLine[] {
  const at = (r: unknown[], f: Field): unknown => (cols[f] === undefined ? '' : r[cols[f]!]);
  const out: SheetLine[] = [];
  /* one Amount column with minus for money out: then a plus amount is money in */
  const signed = cols.amount !== undefined && rows.slice(head + 1).some((r) => r && num(at(r, 'amount')) < 0);
  rows.slice(head + 1).forEach((r, n) => {
    if (!r || !r.some((c) => clean(c))) return;
    const rawDate = at(r, 'date');
    const date = Statement.date(rawDate) as string;
    let amount = num(at(r, 'amount'));
    const o = num(at(r, 'out')), i = num(at(r, 'in'));
    let dir = typeOf(clean(at(r, 'type')));
    if (!dir) dir = typeOf(/(dr|cr)\.?$/i.exec(clean(at(r, 'amount')))?.[1] ?? '');
    if (!(amount > 0 || amount < 0)) {
      if (o > 0) { amount = o; if (!dir) dir = 'out'; } else if (i > 0) { amount = i; if (!dir) dir = 'in'; }
    }
    if (!clean(rawDate) && !(amount > 0 || amount < 0)) return;
    if (!date && /^(total|grand total|sum|balance)\b/i.test(clean(r.find((c) => clean(c)) ?? ''))) return;
    /* no type: a minus amount is money out; plus is money in when the sheet has minus amounts, else money out (most sheets list spending) */
    if (!dir) dir = amount < 0 || !signed ? 'out' : 'in';
    const paise = Math.round(Math.abs(amount) * 100);
    const other = clean(at(r, dir === 'move' ? (cols.to !== undefined ? 'to' : 'category') : 'category'));
    const tags = clean(at(r, 'tags')).split(/[,;#]/).map((t) => t.trim()).filter(Boolean).slice(0, 10);
    const sub = clean(at(r, 'sub'));
    if (sub && !tags.includes(sub)) tags.push(sub);
    const problem = !date ? 'The date could not be read.' : !paise ? 'No amount.' : paise > 1e12 ? 'The amount is too big.' : dir === 'move' && !other ? 'A transfer needs the account it went to.' : '';
    out.push({ i: out.length, row: head + 2 + n, date, dir, amount: paise, account: clean(at(r, 'account')), other, sub, payee: clean(at(r, 'payee')).slice(0, 80), note: clean(at(r, 'note')).slice(0, 500), tags, problem });
  });
  return out;
}

/* What each name in the sheet becomes: an account or category already in the budget (its id), a new one ('new'), or To sort. */
export type NameKind = 'account' | 'out' | 'in';
export type NameChoice = { name: string; kind: NameKind; to: string; type: AccountType; count: number };

/* A guess at the kind of a new account from its name. */
export function guessType(name: string): AccountType {
  const n = name.toLowerCase();
  if (/cash|wallet\s*cash|petty/.test(n)) return 'cash';
  if (/credit\s*card|\bcard\b|amex|visa|master/.test(n)) return 'card';
  if (/paytm|phonepe|gpay|google pay|amazon pay|wallet|mobikwik/.test(n)) return 'wallet';
  if (/loan|emi/.test(n)) return 'loan';
  if (/saving|fd\b|fixed deposit|rd\b|ppf|nps|epf/.test(n)) return 'savings';
  if (/mutual|fund|stock|shares|sip|demat|gold/.test(n)) return 'investment';
  return 'bank';
}

export function nameChoices(lines: SheetLine[], accounts: Account[]): NameChoice[] {
  const live = accounts.filter((a) => a.state === 'live');
  const byName = (types: (a: Account) => boolean, name: string): Account | undefined => live.find((a) => types(a) && nameKey(a.name) === nameKey(name));
  const own = (a: Account): boolean => groupOf(a.type) === 'own' || groupOf(a.type) === 'owe';
  const map = new Map<string, NameChoice>();
  const add = (name: string, kind: NameKind): void => {
    if (!name) return;
    const k = kind + ':' + nameKey(name);
    const had = map.get(k);
    if (had) { had.count++; return; }
    const hit = kind === 'account' ? byName(own, name) : byName((a) => a.type === (kind === 'out' ? 'expense' : 'income') || (kind === 'in' && a.type === 'expense'), name);
    map.set(k, { name, kind, to: hit ? hit.id : 'new', type: kind === 'account' ? guessType(name) : kind === 'out' ? 'expense' : 'income', count: 1 });
  };
  for (const l of lines) {
    if (l.problem) continue;
    add(l.account, 'account');
    if (l.dir === 'move') add(l.other, 'account');
    else add(l.other, l.dir);
  }
  return [...map.values()].sort((a, b) => (a.kind === b.kind ? b.count - a.count : a.kind === 'account' ? -1 : b.kind === 'account' ? 1 : a.kind.localeCompare(b.kind)));
}

/* The entry for one line, once every name has an account id. */
export function sheetEntry(l: SheetLine, from: string, other: string, byId: Map<string, Account>): EntryFields {
  const w: When = { date: l.date, payee: l.payee, note: l.note, tags: [...l.tags, 'imported'].slice(0, 12) };
  if (l.dir === 'move') {
    const a = byId.get(from), b = byId.get(other);
    if (!a || !b) throw new Error('A transfer needs two accounts.');
    return moveBetween(w, a, b, l.amount);
  }
  if (other === SORT) return l.dir === 'in' ? unknownIn(w, from, l.amount) : unknownOut(w, from, l.amount);
  const o = byId.get(other);
  if (l.dir === 'in') return o?.type === 'expense' ? refund(w, from, [{ account: other, amount: l.amount }]) : earn(w, from, other, l.amount);
  return spend(w, from, [{ account: other, amount: l.amount }]);
}

/* NSBudget's own template, opened by Excel or any spreadsheet. */
export const TEMPLATE = [
  'Date,Type,Amount,Account,Category,Shop or person,Note,Tags',
  '05/12/2026,Spending,450,Cash,Groceries,Sharma Store,Milk and bread,',
  '05/12/2026,Income,52000,HDFC Bank,Salary,My company,December salary,',
  '06/12/2026,Transfer,2000,HDFC Bank,Cash,,ATM,',
  '06/12/2026,Spending,1299,HDFC Bank,Eating out,Swiggy,Dinner,family',
].join('\r\n') + '\r\n';

export const Sheet = { findColumns, readLines, nameChoices, sheetEntry, guessType, TEMPLATE, FIELDS, FIELD_NAMES };

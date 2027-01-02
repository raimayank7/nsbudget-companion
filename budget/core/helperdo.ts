/* What the helper is asked to DO with accounts and categories (owner 9 Dec 2026: "make helpers more advanced: create, edit or
   delete accounts"). Read from plain words; nothing happens here. The chat shows the plan as a card and only the person's tap on
   Save carries it out, through the same apply() as every screen, with Undo.
   "add HDFC bank account with 20000", "create a savings account called PPF", "add credit card ICICI Amazon",
   "rename HDFC to HDFC Salary", "delete account Old wallet", "add category Pets", "add income category Rent received" */
import { amountOf } from './voice';
import type { Account, AccountType } from './model';

export type Plan =
  | { kind: 'add'; name: string; type: AccountType; opening: number }
  | { kind: 'addcat'; name: string; income: boolean }
  | { kind: 'rename'; id: string; from: string; name: string }
  | { kind: 'trash'; id: string; name: string };

const TYPE_WORDS: [RegExp, AccountType][] = [
  [/\bcredit\s*card\b|\bcard\b/i, 'card'],
  [/\bloan\b|\bemi\b/i, 'loan'],
  [/\bwallet\b|\bpaytm\b|\bprepaid\b/i, 'wallet'],
  /* a bank's savings account is a bank account, not a deposit or PPF */
  [/\bbank\b.*\bsavings? account\b|\bsavings? bank\b/i, 'bank'],
  [/\bsavings?\b|\bfd\b|\bfixed deposit\b|\brd\b|\bppf\b|\bepf\b/i, 'savings'],
  [/\binvestments?\b|\bmutual funds?\b|\bshares?\b|\bstocks?\b|\bsip\b|\bdemat\b/i, 'investment'],
  [/\bcash\b/i, 'cash'],
  [/\bbank\b|\bsavings? account\b|\bcurrent account\b/i, 'bank'],
];
const DEFAULT_NAME: Partial<Record<AccountType, string>> = { card: 'Credit card', loan: 'Loan', wallet: 'Wallet', savings: 'Savings', investment: 'Investments', cash: 'Cash', bank: 'Bank account' };

const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/^[\s"'“”]+|[\s"'“”.!?]+$/g, '').trim();
const title = (s: string): string => s.replace(/(^|\s)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
/* letters of every script, so a name in Urdu or Japanese does not become empty and match everything */
const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/* An account or category the person named: the same name first, then one whose name holds what was said (only if just one does). */
export function findAccount(said: string, accounts: Account[]): Account | null {
  const s = norm(said.replace(/\b(account|category|my|the)\b/gi, ' '));
  if (!s) return null;
  const live = accounts.filter((a) => a.state === 'live' && a.type !== 'opening' && a.type !== 'sort');
  const same = live.find((a) => norm(a.name) === s);
  if (same) return same;
  /* whole words only: "Old Cashbook" is not "Cash" */
  const near = live.filter((a) => { const n = norm(a.name); return !!n && (` ${n} `.includes(` ${s} `) || ` ${s} `.includes(` ${n} `)); });
  return near.length === 1 ? near[0]! : null;
}

export function planOf(text: string, accounts: Account[]): Plan | null {
  const t = tidy(text).replace(/^(please|pls|can you|could you|kindly)\s+/i, '');
  /* a category: "add category Pets", "create an income category Rent received" */
  let m = t.match(/^(?:add|create|make|new)\s+(?:a\s+|an\s+|new\s+)*(income\s+|spending\s+|expense\s+)?category\s+(?:called\s+|named\s+)?(.+)$/i);
  if (m) return { kind: 'addcat', name: title(tidy(m[2]!)).slice(0, 60), income: /income/i.test(m[1] ?? '') };
  /* rename: "rename HDFC to HDFC Salary", "change the name of Cash to Cash in hand" */
  m = t.match(/^(?:rename|change\s+the\s+name\s+of|change\s+name\s+of)\s+(?:my\s+|the\s+)?(.+?)\s+(?:account\s+|category\s+)?(?:to|as)\s+(.+)$/i);
  if (m) {
    const a = findAccount(m[1]!, accounts);
    return a ? { kind: 'rename', id: a.id, from: a.name, name: tidy(m[2]!).slice(0, 60) } : null;
  }
  /* remove: "delete account Old wallet", "remove my Paytm account", "close the Axis account" (it goes to Trash, with Undo) */
  m = t.match(/^(?:delete|remove|close|trash)\s+(?:my\s+|the\s+)?(?:account\s+|category\s+)?(.+?)(?:\s+account|\s+category)?$/i);
  if (m) {
    const a = findAccount(m[1]!, accounts);
    /* "delete the groceries entry" is about an entry, not about the Groceries category */
    if (a && norm(m[1]!.replace(/\b(account|category|my|the)\b/gi, ' ')) !== norm(a.name) && /\b(entry|entries|budget|bill|goal|transaction|reminder|plan|payment|expense|note)s?\b/i.test(m[1]!)) return null;
    return a ? { kind: 'trash', id: a.id, name: a.name } : null;
  }
  /* add an account: "add HDFC bank account with 20000", "open a new savings account called PPF", "create account Kotak" */
  m = t.match(/^(?:add|create|make|open|start)\s+(.*\baccount\b.*|.*\b(?:credit\s*card|wallet|loan)\b.*)$/i);
  if (m && !/\b(entry|spent|paid|bill|budget|goal)\b/i.test(t)) {
    const rest = m[1]!;
    /* money being moved is an entry, not a new account: "add 500 to Paytm wallet", "make loan payment of 5000" */
    if (/^(?:₹|rs\.?|inr)?\s*\d/i.test(rest) || /\b(to|into|from|money|payment|instal?lment|repay(ment)?|transfer|top ?up|recharge)\b/i.test(rest)) return null;
    const [before, after = ''] = rest.split(/\baccount\b/i);
    const called = rest.match(/\b(?:called|named)\s+(.+?)(?=\s+(?:with|having|balance)\b|$)/i)?.[1];
    const money = (after + ' | ' + (before ?? '')).match(/\b(?:with|having|balance(?:\s+of)?|of)\s+(?:a\s+)?(?:balance\s+(?:of\s+)?)?((?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?\s*(?:(?:k|lakhs?|lac|thousand|crore)\b)?)/i)?.[1];
    const type = TYPE_WORDS.find(([re]) => re.test(rest))?.[1] ?? 'bank';
    const drop = (x: string): string => tidy(x.replace(/\b(a|an|new|my|the)\b/gi, ' ').replace(/\b(?:with|having|balance|of(?=\s+(?:₹|rs\b|inr\b)?\.?\s*\d))\b.*$/i, ' '));
    /* the name: after "called", else the words before "account", else the words after it ("open a new account Kotak") */
    /* "add a bank account HDFC Bank": when the words before "account" only say its kind, the name is the words after it (test 9 Dec 2026) */
    const kindOnly = (x: string): boolean => !tidy(x.replace(/\b(bank|savings?|current|credit\s*card|card|wallet|loan|cash|investments?|prepaid|joint|salary)\b/gi, ' '));
    const pre = drop(before ?? '');
    let name = called ? tidy(called) : (pre && !(kindOnly(pre) && drop(after)) ? pre : drop(after) || pre);
    if (!called) name = tidy(name.replace(/\b(savings?|current|account)\b\s*$/i, ''));
    /* "credit card ICICI Amazon": the type words are not part of the name when other words are there */
    const bare = tidy(name.replace(/\b(credit\s*card|card|loan|wallet|prepaid)\b/gi, ' '));
    if (bare && bare !== name && type !== 'bank') name = bare;
    if (!name || (!called && kindOnly(name)) || (!called && norm(name).split(' ').length === 1 && type !== 'bank' && TYPE_WORDS.some(([re, ty]) => ty === type && re.test(name)))) name = DEFAULT_NAME[type] || 'Account';
    name = title(name);
    return { kind: 'add', name: name.slice(0, 60), type, opening: money ? amountOf(money) : 0 };
  }
  return null;
}

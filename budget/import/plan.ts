/* What each line of a bank statement becomes in NSBudget. Nothing is saved here; the 
import screen shows every line first.
   Rules (owner's plan, 30 Nov 2026):
   - Each line gets a category only when NSBudget is fairly sure: a shop or person you set up before, a known company (Swiggy is Eating
     out), or plain bank words (ATM cash, interest, charges). Everything else goes to To sort, which is not spending or income yet.
   - Money between your own accounts (cash from an ATM, a card bill, savings) is a move, never spending, so nothing is counted twice.
   - A line that looks like an entry already in NSBudget (same account, amount and direction, within 3 days) is shown, but not ticked.
     Nothing is ever removed by itself.
   - Amounts are kept in paise, like everywhere in NSBudget. */
import { toUnits } from '../core/money';
import { brandOf } from '../data/brands';
import { groupOf, SORT, type Account, type EntryFields } from '../core/model';
import { earn, move, refund, spend, unknownIn, unknownOut, type When } from '../core/rules';
import { Payee } from './payee';
import { Statement } from './statement';

/* who: the name, when the statement gives it by itself (a PhonePe, Google Pay or Paytm statement); else it is found in desc */
export type Line = { i: number; date: string; desc: string; ref: string; dr: number; cr: number; bal: number | null; who?: string };
export type Read = { lines: Line[]; found: boolean };
export type Saved = { date: string; value: number };
export type Known = { name: string; account: string };
export type Plan = {
  line: Line; key: string; payee: string; amount: number; dir: 'in' | 'out';
  /* other = the category, or the other account of a move. SORT = To sort. */
  other: string; why: 'known' | 'company' | 'bank words' | 'sorted' | ''; dup: boolean; take: boolean;
};

/* Rows of cells -> statement lines. */
export function readRows(rows: unknown[][]): Read {
  const s = Statement.statement(rows, undefined, undefined) as { map: unknown; lines: Line[] };
  return { lines: s.lines, found: !!s.map && s.lines.length > 0 };
}

/* How many lines follow from the balance before them. Statements can list the newest line first. */
export function balanceCheck(lines: Line[]): { checked: number; ok: number } {
  let checked = 0;
  let ok = 0;
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1]!;
    const b = lines[i]!;
    if (a.bal === null || b.bal === null) continue;
    checked++;
    const near = (x: number, y: number): boolean => Math.abs(x - y) < 0.02;
    if (near(a.bal + b.cr - b.dr, b.bal) || near(b.bal + a.cr - a.dr, a.bal)) ok++;
  }
  return { checked, ok };
}

const paise = (rupees: number): number => toUnits(rupees);

/* The first category whose name fits one of these words, for money in or out. */
function category(accounts: Account[], type: 'expense' | 'income', names: string[]): string {
  const live = accounts.filter((a) => a.state === 'live' && a.type === type);
  for (const n of names) {
    const hit = live.find((a) => a.name.toLowerCase() === n) ?? live.find((a) => a.name.toLowerCase().includes(n));
    if (hit) return hit.id;
  }
  return '';
}

const COMPANY: Record<string, string[]> = {
  Swiggy: ['eating out', 'food'], Zomato: ['eating out', 'food'], "McDonald's": ['eating out'], KFC: ['eating out'], 'Burger King': ['eating out'], Starbucks: ['eating out'],
  BigBasket: ['groceries'], Airtel: ['mobile and internet', 'mobile'], Jio: ['mobile and internet', 'mobile'], Vodafone: ['mobile and internet', 'mobile'],
  Uber: ['taxi', 'travel'], 'Air India': ['travel'], IndiGo: ['travel'], OYO: ['travel'], Airbnb: ['travel'], 'Booking.com': ['travel'],
  Netflix: ['subscriptions', 'entertainment'], Spotify: ['subscriptions', 'entertainment'], YouTube: ['subscriptions', 'entertainment'], Audible: ['subscriptions', 'books'],
  BookMyShow: ['entertainment', 'movies'], Coursera: ['education'], Udemy: ['education'], Unacademy: ['education'], IKEA: ['household', 'home'], Shell: ['fuel', 'petrol'],
};

export type Context = { account: Account; accounts: Account[]; known: Known[]; saved: Saved[] };

export function plan(lines: Line[], c: Context): Plan[] {
  const keys = Payee.lineKeys(lines) as string[];
  const own = c.accounts.filter((a) => a.state === 'live' && a.id !== c.account.id && (groupOf(a.type) === 'own' || groupOf(a.type) === 'owe'));
  const cash = own.find((a) => a.type === 'cash')?.id ?? '';
  const cards = own.filter((a) => a.type === 'card');
  /* core() keeps Latin letters only: other names are matched as written, and no name matches nothing. */
  const nameKey = (name: string): string => (Payee.core(name) as string) || name.trim().toLowerCase();
  const knownBy = new Map(c.known.filter((k) => k.account && nameKey(k.name)).map((k) => [nameKey(k.name), k] as const));
  /* Each saved entry can be the match for one line only. The closest dates are paired first, so an earlier line cannot take the
     entry that is exactly a later line's. */
  const byValue = new Map<number, number[]>();
  c.saved.forEach((s, j) => { const list = byValue.get(s.value); if (list) list.push(j); else byValue.set(s.value, [j]); });
  const pairs: [number, number, number][] = [];
  lines.forEach((line, n) => {
    const value = line.cr > 0 ? paise(line.cr) : -paise(line.dr);
    const t = Date.parse(line.date);
    for (const j of byValue.get(value) ?? []) {
      const apart = Math.abs(Date.parse(c.saved[j]!.date) - t);
      if (apart <= 3 * 864e5) pairs.push([apart, n, j]);
    }
  });
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const dupLines = new Set<number>();
  const used = new Set<number>();
  for (const [, n, j] of pairs) {
    if (dupLines.has(n) || used.has(j)) continue;
    dupLines.add(n);
    used.add(j);
  }
  return lines.map((line, n) => {
    const dir = line.cr > 0 ? 'in' : 'out';
    const amount = paise(line.cr || line.dr);
    const text = `${line.desc} ${line.ref}`;
    const found = (line.who ? { name: line.who, core: Payee.core(line.who), purpose: '' } : Payee.payee(line.desc)) as { name: string; core: string; purpose: string };
    const brand = (line.who ? undefined : brandOf(text)) ?? (found.name ? brandOf(found.name) : undefined);
    let payee = (brand?.name ?? found.name).slice(0, 80);
    let other = '';
    let why: Plan['why'] = '';
    const fits = (id: string): boolean => {
      const a = c.accounts.find((x) => x.id === id);
      if (!a) return false;
      const g = groupOf(a.type);
      return g === 'own' || g === 'owe' ? a.id !== c.account.id : dir === 'out' ? a.type === 'expense' : a.type === 'income' || a.type === 'expense';
    };
    const k = knownBy.get(nameKey(payee)) ?? (found.core ? knownBy.get(found.core) : undefined);
    if (k && fits(k.account)) {
      other = k.account;
      why = 'known';
    }
    /* Plain bank words come next. */
    if (!other) {
      const w = text.toLowerCase();
      const pick = (id: string): void => {
        if (id) {
          other = id;
          why = 'bank words';
        }
      };
      /* An ATM line names the town or the machine, not a shop. */
      if (dir === 'out' && /^\s*(atw|nwd|eaw)-|\b(atm\s*(wdl|withdrawal|cash)|cash\s*(wdl|withdrawal)|nfs\s*cash)\b/.test(w)) {
        pick(cash);
        payee = 'ATM';
      } else if (dir === 'in' && /\b(cash\s*(dep|deposit)|cdm|by\s*cash)\b/.test(w)) {
        pick(cash);
        payee = 'Cash deposit';
      }
      /* 'debit card payment' is a purchase, not a card bill */
      else if (dir === 'out' && (/\b(credit\s*card|cc\s*payment|cred\s*club|billdesk.*card)\b/.test(w) || (/\bcard\s*payment\b/.test(w) && !/debit|\bpos\b|purchase/.test(w))) && cards.length === 1) pick(cards[0]!.id);
      else if (dir === 'in' && (found.purpose === 'salary' || /\bsalary\b|\bsal\b/.test(w))) pick(category(c.accounts, 'income', ['salary']));
      else if (dir === 'in' && /\b(int(erest)?\.?\s*(credit|paid|pd|cr)|credit\s*interest|savings?\s*interest|fd\s*interest)\b/.test(w)) pick(category(c.accounts, 'income', ['interest']));
      else if (dir === 'out' && /\b(sms\s*(chg|charge)s?|chrg|chgs?|annual\s*maint|debit\s*card\s*(fee|annual)|min(imum)?\s*bal|cheque\s*book|chq\s*book|penal|annual\s*fee)\b|(?:^|[^e]|(?:^|[^r])e)charges?\b/.test(w)) pick(category(c.accounts, 'expense', ['bank charges', 'bank fees', 'fees and charges', 'charges']));
    }
    if (!other && brand && dir === 'out' && COMPANY[brand.name]) {
      const id = category(c.accounts, 'expense', COMPANY[brand.name]!);
      if (id) {
        other = id;
        why = 'company';
      }
    }
    const dup = dupLines.has(n);
    return { line, key: keys[n]!, payee, amount, dir, other: other || SORT, why, dup, take: !dup && amount > 0 };
  });
}

/* A choice for one line is copied to the other lines of the same shop or person that the person has not changed. */
export function teach(plans: Plan[], i: number, other: string, touched: Set<number>): Plan[] {
  const p = plans[i]!;
  const core = Payee.core(p.payee) as string;
  return plans.map((x, j) => {
    if (j === i) return { ...x, other, why: 'sorted' };
    if (touched.has(j) || !core || x.dir !== p.dir || Payee.core(x.payee) !== core) return x;
    return { ...x, other, why: 'sorted' };
  });
}

/* The entry for one line. A move goes in or out of the statement's account; To sort waits for a reason. */
export function entryOf(p: Plan, account: Account, accounts: Account[]): EntryFields {
  const w: When = { date: p.line.date, payee: p.payee, note: p.line.desc.slice(0, 500), tags: ['bank statement'] };
  if (p.other === SORT) return p.dir === 'in' ? unknownIn(w, account.id, p.amount) : unknownOut(w, account.id, p.amount);
  const o = accounts.find((a) => a.id === p.other)!;
  const g = groupOf(o.type);
  if (g === 'own' || g === 'owe') return p.dir === 'in' ? move(w, o.id, account.id, p.amount) : move(w, account.id, o.id, p.amount);
  /* Money back from a shop goes against the spending category: a refund, not income. */
  if (p.dir === 'in') return o.type === 'expense' ? refund(w, account.id, [{ account: o.id, amount: p.amount }]) : earn(w, account.id, o.id, p.amount);
  return spend(w, account.id, [{ account: o.id, amount: p.amount }]);
}

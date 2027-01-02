/* Reads used by the screens. Nothing here changes the budget. */
import { db, entryWriteCount, onChange, SETUP, type HistoryRow, type Thing } from './db';
import { addDays, billDates, holdingsOf, type BillDate, type Extra, type ExtraOf } from './extras';
import { setCurrency, today } from './money';
import { periodOf, setStarts } from './period';
import { groupOf, SORT, type Account, type Entry, type Settings, type Value } from './model';

export type Worth = { worth: number; cost: number; from: string | null; updated: boolean; items: number };

export type Overview = {
  settings: Settings; accounts: Account[]; byId: Map<string, Account>;
  /* Plus means what the person owns or spent, and minus means what they owe or earned. */
  balances: Map<string, number>;
  /* Investments and things use the last typed value, plus money added or taken out since. */
  worth: Map<string, Worth>;
  /* Live budgets, bills, goals and other saved items, but not bill date marks. */
  extras: Extra[];
  own: number; ready: number; owe: number; net: number;
  /* Each account's own total for the chosen month. */
  inMonth: Map<string, number>;
  month: string; income: number; spending: number; benefits: number; toSort: number;
  entries: number; trash: number;
};

export function worthOf(account: string, balance: number, values: Value[], entries: Entry[], extras: Extra[] = []): Worth {
  const items = holdingsOf(extras, account).map((x) => x.data);
  const last = items.length
    ? { date: items.reduce((d, x) => (x.date > d ? x.date : d), ''), value: items.reduce((n, x) => n + x.value, 0) }
    : values.filter((v) => v.state === 'live' && v.account === account).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!last) return { worth: balance, cost: balance, from: null, updated: false, items: 0 };
  let since = 0;
  let any = false;
  for (const e of entries) {
    if (e.state !== 'live' || e.date <= last.date) continue;
    for (const l of e.lines) {
      if (l.account === account) {
        since += l.value;
        any = true;
      }
    }
  }
  return { worth: last.value + since, cost: balance, from: last.date, updated: !any, items: items.length };
}

/* Without a month, it uses the one that today is in. */
export async function overview(asked?: string): Promise<Overview | null> {
  return db.transaction('r', [db.settings, db.accounts, db.entries, db.values, db.extras, db.totals], async () => {
    const settings = await db.settings.get('settings');
    if (!settings) return null;
    setStarts(settings);
    setCurrency(settings.currency);
    const month = asked ?? periodOf(today());
    const [accounts, totals, values, entries, trashE, trashA, trashV, trashX, extras] = await Promise.all([
      db.accounts.toArray(), db.totals.toArray(), db.values.where('state').equals('live').toArray(), db.entries.count(),
      db.entries.where('state').equals('trash').count(), db.accounts.where('state').equals('trash').count(), db.values.where('state').equals('trash').count(),
      db.extras.where('state').equals('trash').count(), db.extras.where('state').equals('live').toArray().then((all) => all.filter((x) => x.kind !== 'due')),
    ]);
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const balances = new Map<string, number>();
    const inMonth = new Map<string, number>();
    const sums = { income: 0, expense: 0, benefit: 0 };
    for (const t of totals) {
      balances.set(t.account, (balances.get(t.account) ?? 0) + t.sum);
      const g = groupOf(byId.get(t.account)!.type);
      if (t.month !== month) continue;
      inMonth.set(t.account, t.sum);
      if (g === 'income' || g === 'expense' || g === 'benefit') sums[g] += t.sum;
    }
    const worth = new Map<string, Worth>();
    for (const id of new Set([...values.map((v) => v.account), ...extras.filter((x) => x.kind === 'holding').map((x) => x.data.account)])) {
      worth.set(id, worthOf(id, balances.get(id) ?? 0, values, await db.entries.where('accounts').equals(id).toArray(), extras));
    }
    let own = 0;
    let ready = 0;
    let owe = 0;
    for (const a of accounts) {
      if (a.state !== 'live' || a.apart) continue;
      const n = worth.get(a.id)?.worth ?? balances.get(a.id) ?? 0;
      if (groupOf(a.type) === 'own') {
        own += n;
        if (!a.locked && (a.type === 'cash' || a.type === 'bank' || a.type === 'wallet' || a.type === 'savings')) ready += n;
      } else if (groupOf(a.type) === 'owe') owe -= n;
    }
    const toSort = (await db.entries.where('accounts').equals(SORT).toArray()).filter((e) => e.state === 'live').length;
    return {
      settings, accounts: accounts.filter((a) => a.state === 'live'), byId, balances, worth, extras, own, ready, owe, net: own - owe,
      inMonth, month, income: 0 - sums.income, spending: sums.expense, benefits: 0 - sums.benefit, toSort,
      entries: entries - trashE, trash: trashE + trashA + trashV + trashX,
    };
  });
}

export type Found = { entries: Entry[]; more: boolean };
/* Empty parts are not used. "more" also needs details, and least and most are amounts. */
export type Filter = { from?: string; to?: string; kinds?: string[]; tag?: string; who?: string; least?: number; most?: number; needsDetails?: boolean };

/* Items are loaded in groups and then filtered. Checking them one by one in the database is much slower, most of all in the Companion. */
const newestFirst = (a: Entry, b: Entry): number => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1);

/* Looks back through the entries, a month at first and then more at a time, until there are enough.
   One transaction, so a save in the middle cannot show an entry twice or leave one out. */
const lookBack = (from: string, to: string, most: number, fits: (e: Entry) => boolean): Promise<Entry[]> => db.transaction('r', db.entries, async () => {
  const range = (a: string, b: string) => db.entries.where('[state+date]').between(['live', a], ['live', b], true, true);
  const [first, last] = await Promise.all([range(from, to).first(), range(from, to).last()]);
  const out: Entry[] = [];
  if (!first || !last) return out;
  let end = last.date;
  for (let days = 31; out.length < most; days = Math.min(days * 2, 730)) {
    const back = addDays(end, 1 - days);
    const start = back < first.date ? first.date : back;
    for (const e of (await range(start, end).toArray()).sort(newestFirst)) if (out.length < most && fits(e)) out.push(e);
    if (start === first.date) break;
    end = addDays(start, -1);
  }
  return out;
});

/* Search index (6 Dec 2026): the words of every live entry, newest first, made once and kept in memory until something changes.
   A search then reads only the entries that contain every word, so it stays quick with 100,000 entries or more. */
type Words = { id: string; date: string; t: string };
let index: { names: Map<string, string>; rows: Words[]; stamp: string } | null = null;
let watching = false;
const textOf = (e: Entry, name: (id: string) => string): string => `${e.payee} ${e.note} ${e.tags.join(' ')} ${e.who} ${e.accounts.map(name).join(' ')}`.toLowerCase();
async function searchIndex(byId: Map<string, Account>): Promise<Words[]> {
  if (!watching) { watching = true; onChange(() => { index = null; }); }
  const names = new Map([...byId].map(([id, a]) => [id, a.name]));
  /* every write in this tab is counted; history rows also catch changes made by another tab */
  const stamp = `${entryWriteCount()}:${await db.history.count()}:${await db.entries.count()}`;
  const same = index && index.stamp === stamp && index.names.size === names.size && [...names].every(([id, n]) => index!.names.get(id) === n);
  if (!index || !same) {
    const rows: Words[] = [];
    /* toArray, not a cursor: cursors are very slow in the Companion's memory copy */
    for (const e of await db.entries.where('[state+date]').between(['live', ''], ['live', '￿']).toArray()) rows.push({ id: e.id, date: e.date, t: textOf(e, (id) => names.get(id) ?? '') });
    rows.sort((a, b) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1));
    index = { names, rows, stamp };
  }
  return index.rows;
}

/* Newest first. Search looks at the payee, note, tags, who paid and account names. */
export async function listEntries(limit: number, search = '', account = '', byId = new Map<string, Account>(), f: Filter = {}): Promise<Found> {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (e: Entry): boolean => {
    if (account && !e.accounts.includes(account)) return false;
    if ((f.from && e.date < f.from) || (f.to && e.date > f.to) || (f.kinds?.length && !f.kinds.includes(e.kind)) || (f.needsDetails && !e.needsDetails)) return false;
    if ((f.tag && !e.tags.some((t) => t.toLowerCase() === f.tag!.toLowerCase())) || (f.who && e.who.toLowerCase() !== f.who.toLowerCase())) return false;
    if (f.least !== undefined || f.most !== undefined) {
      const n = e.lines.reduce((s, l) => s + (l.value > 0 ? l.value : 0), 0);
      if ((f.least !== undefined && n < f.least) || (f.most !== undefined && n > f.most)) return false;
    }
    if (!words.length) return true;
    const t = `${e.payee} ${e.note} ${e.tags.join(' ')} ${e.who} ${e.accounts.map((id) => byId.get(id)?.name ?? '').join(' ')}`.toLowerCase();
    return words.every((w) => t.includes(w));
  };
  let rows: Entry[];
  if (words.length && !account) {
    /* through the index: only entries with every word are read */
    rows = [];
    const hits = (await searchIndex(byId)).filter((r) => (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) && words.every((w) => r.t.includes(w)));
    for (let i = 0; i < hits.length && rows.length <= limit; i += 200) {
      for (const e of await db.entries.bulkGet(hits.slice(i, i + 200).map((h) => h.id))) if (e && e.state === 'live' && fits(e) && rows.length <= limit) rows.push(e);
    }
  } else if (account) {
    rows = (await db.entries.where('accounts').equals(account).toArray()).filter((e) => e.state === 'live' && fits(e)).sort(newestFirst).slice(0, limit + 1);
  } else rows = await lookBack(f.from ?? '', f.to || '￿', limit + 1, fits);
  return { entries: rows.slice(0, limit), more: rows.length > limit };
}

/* Live entries between two dates, including both dates. */
export const entriesBetween = (from: string, to: string): Promise<Entry[]> => db.entries.where('[state+date]').between(['live', from], ['live', to], true, true).toArray();

/* Bill dates, with the entries that paid them. */
export async function listBills(from: string, to: string): Promise<BillDate[]> {
  return db.transaction('r', [db.extras, db.entries], async () => {
    const [repeats, marks, linked] = await Promise.all([
      db.extras.where('kind').equals('repeat').toArray(), db.extras.where('kind').equals('due').toArray(), db.entries.where('due').above('').toArray(),
    ]);
    return billDates(repeats as ExtraOf<'repeat'>[], marks as ExtraOf<'due'>[], linked, from, to);
  });
}

/* Each account's total for every month, used for budgets. */
export async function monthTotals(): Promise<Map<string, number>> {
  return new Map((await db.totals.toArray()).map((t) => [t.key, t.sum]));
}

export async function usedWords(): Promise<{ tags: string[]; who: string[]; payees: string[] }> {
  const tags = new Map<string, string>();
  const who = new Map<string, string>();
  const payees = new Map<string, string>();
  /* The latest 2,000 entries are enough for suggestions. */
  for (const e of await lookBack('', '￿', 2000, () => true)) {
    for (const t of e.tags) if (!tags.has(t.toLowerCase())) tags.set(t.toLowerCase(), t);
    if (e.who && !who.has(e.who.toLowerCase())) who.set(e.who.toLowerCase(), e.who);
    if (e.payee && !payees.has(e.payee.toLowerCase())) payees.set(e.payee.toLowerCase(), e.payee);
  }
  const list = (m: Map<string, string>): string[] => [...m.values()].sort((a, b) => a.localeCompare(b));
  return { tags: list(tags), who: list(who), payees: list(payees) };
}

export async function listTrash(): Promise<{ entries: Entry[]; accounts: Account[]; values: Value[]; extras: Extra[] }> {
  const newest = <T extends { trashedAt: string | null }>(x: T[]): T[] => x.sort((a, b) => (a.trashedAt! < b.trashedAt! ? 1 : -1));
  const [entries, accounts, values, extras] = await Promise.all([
    db.entries.where('state').equals('trash').toArray(), db.accounts.where('state').equals('trash').toArray(), db.values.where('state').equals('trash').toArray(), db.extras.where('state').equals('trash').toArray(),
  ]);
  return { entries: newest(entries), accounts: newest(accounts), values: newest(values), extras: newest(extras) };
}

export const listValues = (account: string): Promise<Value[]> => db.values.where('account').equals(account).filter((v) => v.state === 'live').toArray();

/* The entry that holds an account's opening balance, if it has one. */
export const openingOf = async (account: string): Promise<Entry | undefined> => (await db.entries.where('accounts').equals(account).toArray()).find((e) => e.state === 'live' && e.kind === 'opening' && e.lines.length === 2);

/* Once an account is used, even by something in Trash, its type cannot change. */
export const isUsed = async (account: string): Promise<boolean> => (await db.entries.where('accounts').equals(account).count()) + (await db.values.where('account').equals(account).count()) + (await db.extras.where('accounts').equals(account).count()) > 0;

/* rows holds at most 20 items from a save. total is how many it has. */
export type Change = { batch: string; at: string; rows: (HistoryRow & { now: Thing | null })[]; total: number; undoOf: string | null; canUndo: boolean };

/* One item for each save, newest first. "now" is how the item looked just after that change. */
export async function listHistory(limit: number): Promise<{ changes: Change[]; more: boolean }> {
  return db.transaction('r', [db.history, db.entries, db.accounts, db.values, db.extras, db.settings], async () => {
    const batches: string[] = [];
    await db.history.orderBy('seq').reverse().until(() => batches.length > limit).each((r) => {
      if (!batches.includes(r.batch)) batches.push(r.batch);
    });
    const changes: Change[] = [];
    for (const batch of batches.slice(0, limit)) {
      const blocked = batch === SETUP || !!(await db.history.where('batch').equals(batch).filter((r) => r.undone || r.what === 'purge').count());
      const rows = (await db.history.where('batch').equals(batch).limit(20).toArray()).sort((a, b) => a.seq - b.seq);
      const out: Change['rows'] = [];
      for (const r of rows) {
        const later = (await db.history.where('id').equals(r.id).filter((h) => h.seq > r.seq && h.item === r.item).sortBy('seq'))[0];
        let now: Thing | null = null;
        if (r.what !== 'purge') {
          if (later) now = later.before;
          else now = (r.item === 'entry' ? await db.entries.get(r.id) : r.item === 'account' ? await db.accounts.get(r.id) : r.item === 'value' ? await db.values.get(r.id) : r.item === 'extra' ? await db.extras.get(r.id) : await db.settings.get('settings')) ?? null;
        }
        out.push({ ...r, now });
      }
      changes.push({ batch, at: rows[0]!.at, rows: out, total: await db.history.where('batch').equals(batch).count(), undoOf: rows[0]!.undoOf, canUndo: !blocked });
    }
    return { changes, more: batches.length > limit };
  });
}

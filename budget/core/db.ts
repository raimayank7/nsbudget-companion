/* The budget database. Every change goes through apply() or undo(), and nothing else writes to the budget tables,
   except createBudget() and replaceAll(). Entries, totals, history and the save ID are stored in one transaction. */
import Dexie, { type EntityTable, type Table } from 'dexie';
import { random, sha256, toHex, utf8 } from '../../shared/bytes';
import { checkExtra, isExtraFields, keyOf, SAME, usesOf, type Extra, type ExtraFields, type ExtraOf } from './extras';
import { dropOrphans, filesChanged, filesForBackup, fromBackup, type FileData, type FileRow } from './files';
import { periodOf } from './period';
import {
  accountsOf, checkRules, groupOf, isAccountFields, isEntryFields, isId, isSettingsFields, isValueFields, OPENING, RuleError, SORT,
  type Account, type AccountFields, type Entry, type EntryFields, type Settings, type SettingsFields, type Value, type ValueFields,
} from './model';

export type Command =
  | { do: 'entry.add'; id: string; fields: EntryFields }
  | { do: 'entry.edit'; id: string; rev: string; fields: EntryFields }
  | { do: 'account.add'; id: string; fields: AccountFields }
  | { do: 'account.edit'; id: string; rev: string; fields: AccountFields }
  | { do: 'value.add'; id: string; fields: ValueFields }
  | { do: 'value.edit'; id: string; rev: string; fields: ValueFields }
  | { do: 'extra.add'; id: string; fields: ExtraFields }
  | { do: 'extra.edit'; id: string; rev: string; fields: ExtraFields }
  | { do: `${'entry' | 'account' | 'value' | 'extra'}.${'trash' | 'restore' | 'purge'}`; id: string; rev: string }
  | { do: 'settings.edit'; id: 'settings'; rev: string; fields: SettingsFields };

export type ItemKind = 'entry' | 'account' | 'value' | 'extra' | 'settings';
export type Thing = Entry | Account | Value | Extra | Settings;
export type What = 'add' | 'edit' | 'trash' | 'restore' | 'purge';

/* before is the item as it was. The item after this change is the next row's "before" for the same item, or the item now. */
export type HistoryRow = {
  seq: number; batch: string; at: string; item: ItemKind; id: string; what: What;
  before: Thing | null; after: string | null; undoOf: string | null; undone: boolean;
};
export type SaveRow = { saveId: string; hash: string; revs: [string, string | null][] };
/* Each account's total for each calendar month. All of an account's months add up to its balance. */
export type TotalRow = { key: string; account: string; month: string; sum: number };

/* Everything in a backup. */
export type BackupData = {
  format: 'nsbudget-data'; version: 2 | 3;
  settings: Settings; accounts: Account[]; entries: Entry[]; values: Value[]; extras: Extra[]; history: HistoryRow[]; saves: SaveRow[];
  /* Version 3 only: the supporting files of entries. A budget without files still makes a version 2 backup. */
  files?: FileData[];
  /* Used to check that nothing is missing. */
  counts: number[]; total: string;
};

/* One save: some changes, or the undo of an earlier save. */
export type Save = { saveId: string; commands: Command[] } | { saveId: string; undo: string };

export type Result =
  | { ok: true; again: boolean; revs: [string, string | null][] }
  | { ok: false; why: 'changed' | 'rule' | 'reused' | 'missing'; text: string };

class BudgetDb extends Dexie {
  settings!: EntityTable<Settings, 'id'>;
  accounts!: EntityTable<Account, 'id'>;
  entries!: EntityTable<Entry, 'id'>;
  values!: EntityTable<Value, 'id'>;
  extras!: Table<Extra, string>;
  totals!: EntityTable<TotalRow, 'key'>;
  history!: Table<HistoryRow, number, Omit<HistoryRow, 'seq'>>;
  saves!: EntityTable<SaveRow, 'saveId'>;
  /* Things that belong to this device only. They are never in backups. */
  device!: EntityTable<{ key: string; value: unknown }, 'key'>;
  safety!: EntityTable<{ key: 'last'; at: string; data: BackupData }, 'key'>;
  /* Supporting files of entries (files.ts). In backups, not in saves or undo. */
  files!: EntityTable<FileRow, 'id'>;

  constructor() {
    super('nsbudget', { chromeTransactionDurability: 'strict' });
    this.version(1).stores({
      settings: 'id', accounts: 'id, state', entries: 'id, [state+date], *accounts, state, due', values: 'id, account, state',
      extras: 'id, kind, key, state, *accounts',
      totals: 'key, account, month', history: '++seq, batch, id', saves: 'saveId', device: 'key', safety: 'key',
    });
    this.version(2).stores({ files: 'id, entry' });
    /* counts every write to entries, however it is made (a save, a restore, the Companion's copy), for the search index */
    this.use({ stack: 'dbcore', name: 'count-entry-writes', create: (down) => ({ ...down, table: (name) => {
      const t = down.table(name);
      return name === 'entries' ? { ...t, mutate: (req) => { entryWrites++; return t.mutate(req); } } : t;
    } }) });
  }
}
let entryWrites = 0;
/* Goes up with every write to the entries of this tab's database. */
export const entryWriteCount = (): number => entryWrites;

export const db = new BudgetDb();
export const BUDGET_TABLES = [db.settings, db.accounts, db.entries, db.values, db.extras, db.totals, db.history, db.saves];

/* Starts with the time, so entries with the same date are listed newest first. The rest is random. */
let lastTime = 0;
let more = 0;
export function newId(now = Date.now()): string {
  more = now > lastTime ? 0 : more + 1;
  lastTime = Math.max(now, lastTime);
  return `${lastTime.toString(36).padStart(9, '0')}-${more.toString(36).padStart(5, '0')}-${toHex(random(8))}`;
}
/* An ID for every saved version. Numbers could match by chance after an older backup is restored. */
export const newRev = (): string => toHex(random(8));
/* A save's version IDs start from a number made from its random save ID, then count up by one. The Companion and the phone get
   the same IDs for the same save, so later changes waiting on the Companion still fit. */
export const revAt = (seed: bigint, n: number): string => BigInt.asUintN(64, seed + BigInt(n)).toString(16).padStart(16, '0');

/* The save that started the budget. It stays in the history, but cannot be undone. */
export const SETUP = 'setup';

class Stop extends Error {
  constructor(readonly why: 'changed' | 'rule' | 'missing', text: string) {
    super(text);
  }
}

const CHANGED = 'This was changed after you opened it. Nothing was saved. Check the newer version and try again.';
const MISSING = 'This is no longer in the budget. Nothing was saved.';

/* ---- Watching for changes ---- */

const listeners = new Set<() => void>();
export function onChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
/* A problem in a screen must never make a finished save look like it failed. */
function tell(): void {
  for (const f of listeners) queueMicrotask(f);
}

/* Which items a save changed. revs has each item's new version, in the same order. "all" means the whole budget was replaced. */
export type Changed = { save: Save; items: [ItemKind, string][]; revs: [string, string | null][] } | 'all';
const savers = new Set<(c: Changed) => void>();
export function onSave(f: (c: Changed) => void): () => void {
  savers.add(f);
  return () => savers.delete(f);
}
function tellSaved(c: Changed): void {
  for (const f of savers) queueMicrotask(() => f(c));
  tell();
}
/* The Companion uses this to stop a change before it is saved. It returns the reason, or nothing. */
let guard: (s: Save) => string = () => '';
export function setGuard(f: (s: Save) => string): void {
  guard = f;
  guarded = true;
}
/* true in the Companion: changes go to the phone, so a very big change is sent in parts */
let guarded = false;
export const sentElsewhere = (): boolean => guarded;

/* ---- Making changes ---- */

const LIMIT = BigInt(Number.MAX_SAFE_INTEGER) / 4n;

/* Used when saving and when checking a backup, so every budget that can be saved can also be restored. */
export function totalsFit(rows: { account: string; sum: number }[]): boolean {
  const size = new Map<string, bigint>();
  for (const r of rows) {
    if (!Number.isSafeInteger(r.sum)) return false;
    const n = (size.get(r.account) ?? 0n) + BigInt(Math.abs(r.sum));
    if (n > LIMIT) return false;
    size.set(r.account, n);
  }
  return true;
}

class Work {
  readonly at = new Date().toISOString();
  readonly revs: [string, string | null][] = [];
  readonly items: [ItemKind, string][] = [];
  private totals = new Map<string, number>();
  private history: Omit<HistoryRow, 'seq'>[] = [];
  private accounts = new Map<string, Account | undefined>();
  private start: number;
  private rebuild = false;

  private used = 0;

  private constructor(private batch: string, private undoOf: string | null, readonly settings: Settings, private seed: bigint | null) {
    this.start = settings.monthStart ?? 1;
  }

  static async start(batch: string, undoOf: string | null = null, seed: bigint | null = null): Promise<Work> {
    const s = await db.settings.get('settings');
    if (!s) throw new Stop('missing', 'There is no budget on this device.');
    return new Work(batch, undoOf, s, seed);
  }

  rev(): string {
    return this.seed === null ? newRev() : revAt(this.seed, this.used++);
  }

  private async account(id: string): Promise<Account | undefined> {
    if (!this.accounts.has(id)) this.accounts.set(id, await db.accounts.get(id));
    return this.accounts.get(id);
  }

  private note(item: ItemKind, id: string, what: What, before: Thing | null, after: string | null): void {
    this.history.push({ batch: this.batch, at: this.at, item, id, what, before, after, undoOf: this.undoOf, undone: false });
    this.revs.push([id, after]);
    this.items.push([item, id]);
  }

  private count(e: Entry | undefined, sign: 1 | -1): void {
    if (e?.state !== 'live') return;
    for (const l of e.lines) {
      const key = l.account + '|' + periodOf(e.date, this.start);
      this.totals.set(key, (this.totals.get(key) ?? 0) + sign * l.value);
    }
  }

  async putEntry(next: Entry, before: Entry | undefined, what: What): Promise<void> {
    if (next.state === 'live') {
      for (const id of next.accounts) await this.account(id);
      checkRules(next, (id) => this.accounts.get(id), this.settings.currency);
    }
    this.count(before, -1);
    this.count(next, 1);
    await db.entries.put(next);
    this.note('entry', next.id, what, before ?? null, next.rev);
  }

  async putAccount(next: Account, before: Account | undefined, what: What): Promise<void> {
    if (next.id === OPENING || next.id === SORT || groupOf(next.type) === 'system') throw new RuleError('This account is used by the app and cannot be changed.');
    if (next.currency !== this.settings.currency) throw new RuleError('Foreign currencies are not ready yet.');
    if (next.apart && !['own', 'owe'].includes(groupOf(next.type))) throw new RuleError('Only money you own or owe can be left out of your totals.');
    if (before && (before.type !== next.type || before.currency !== next.currency) && (await db.entries.where('accounts').equals(next.id).count() || await db.values.where('account').equals(next.id).count() || await db.extras.where('accounts').equals(next.id).count())) {
      throw new RuleError('The type and currency cannot change after an account has been used. Make a new account instead.');
    }
    if (next.state === 'live') {
      const name = next.name.trim().toLowerCase();
      const same = await db.accounts.where('state').equals('live').filter((a) => a.id !== next.id && a.type === next.type && a.name.trim().toLowerCase() === name).first();
      if (same) throw new RuleError('There is already an account with this name and type. Use a different name.');
    } else if ((await db.entries.where('accounts').equals(next.id).toArray()).some((e) => e.state === 'live') || await db.values.where('account').equals(next.id).filter((v) => v.state === 'live').count()) {
      throw new RuleError('This account has entries or values, so it cannot go to Trash. You can hide it instead.');
    } else if ((await db.extras.where('accounts').equals(next.id).toArray()).some((x) => x.state === 'live')) {
      throw new RuleError('A budget, bill, goal or saved item uses this account. Change or delete that first. You can also hide the account.');
    }
    await db.accounts.put(next);
    this.accounts.set(next.id, next);
    this.note('account', next.id, what, before ?? null, next.rev);
  }

  async putValue(next: Value, before: Value | undefined, what: What): Promise<void> {
    if (next.state === 'live') {
      const a = await this.account(next.account);
      if (!a || a.state !== 'live') throw new RuleError('The account is not in this budget or is in Trash.');
      if (a.type !== 'investment' && a.type !== 'thing') throw new RuleError('Only investments and things you own can have a typed value.');
      const same = await db.values.where('account').equals(next.account).filter((v) => v.id !== next.id && v.state === 'live' && v.date === next.date).first();
      if (same) throw new RuleError('This account already has a value for this date. Change that one instead.');
    }
    await db.values.put(next);
    this.note('value', next.id, what, before ?? null, next.rev);
  }

  async putExtra(next: Extra, before: Extra | undefined, what: What): Promise<void> {
    if (before && before.kind !== next.kind) throw new Stop('rule', 'This change is not valid.');
    if (next.state === 'live') {
      for (const id of next.accounts) await this.account(id);
      /* a note's link is not in accounts (it never stops an account going to Trash), so its account is loaded here to check it */
      if ((next.kind === 'note' || next.kind === 'register' || next.kind === 'policy' || next.kind === 'staff' || next.kind === 'tenant' || next.kind === 'vehicle') && next.data.account) await this.account(next.data.account);
      const repeat = next.kind === 'due' ? await db.extras.get(next.data.repeat) : undefined;
      const goals = next.kind === 'goal' ? ((await db.extras.where('kind').equals('goal').toArray()).filter((x) => x.state === 'live' && x.id !== next.id) as ExtraOf<'goal'>[]).map((x) => x.data) : [];
      checkExtra(next, (id) => this.accounts.get(id), () => repeat?.kind === 'repeat' && repeat.state === 'live', goals, this.settings.currency);
      if (next.key && await db.extras.where('key').equals(next.key).filter((x) => x.state === 'live' && x.id !== next.id).count()) throw new RuleError(SAME[next.kind]!);
    }
    await db.extras.put(next);
    this.note('extra', next.id, what, before ?? null, next.rev);
  }

  async putSettings(next: Settings, before: Settings): Promise<void> {
    if (next.currency !== before.currency && (await db.entries.count() || await db.values.count() || await db.extras.count() || await db.accounts.filter((a) => groupOf(a.type) !== 'system').count())) {
      throw new RuleError('The main currency cannot change after the budget has been used.');
    }
    await db.settings.put(next);
    /* A different first day changes which month an entry is in, so every total is worked out again with this save. */
    if ((next.monthStart ?? 1) !== this.start) {
      this.start = next.monthStart ?? 1;
      this.rebuild = true;
    }
    if (next.currency !== before.currency) for (const id of [OPENING, SORT]) await db.accounts.put({ ...(await db.accounts.get(id))!, currency: next.currency });
    this.note('settings', 'settings', 'edit', before, next.rev);
  }

  /* Deletes an item that is already in Trash. Its old details are also removed from the history. */
  async purge(item: 'entry' | 'account' | 'value' | 'extra', thing: Thing): Promise<void> {
    if (!('state' in thing) || thing.state !== 'trash') throw new RuleError('Move this to Trash first.');
    if (item === 'account') {
      if (await db.entries.where('accounts').equals(thing.id).count() || await db.values.where('account').equals(thing.id).count() || await db.extras.where('accounts').equals(thing.id).count()) {
        throw new RuleError('Something in Trash still uses this account. Delete that forever first.');
      }
      /* Notes and the other optional tools keep a link that usesOf leaves out: clear it so no item points at a missing account. */
      for (const x of await db.extras.filter((x) => (x.data as { account?: string }).account === thing.id).toArray()) await db.extras.put({ ...x, data: { ...x.data, account: '' } } as Extra);
      await db.accounts.delete(thing.id);
    } else if (item === 'entry') {
      await db.entries.delete(thing.id);
      /* Remember the date of an automatic entry, so it is never added again. rev stays: the item may be purged in this same save. */
      const due = (thing as Entry).due;
      const auto = due ? await db.extras.get(due.slice(0, due.lastIndexOf(':'))) : undefined;
      if (auto?.kind === 'auto') await db.extras.put({ ...auto, data: { ...auto.data, gone: [...(auto.data.gone ?? []), due] } });
    }
    else if (item === 'extra') {
      /* A bill's date marks mean nothing without the bill, so they are deleted with it. */
      if ((thing as Extra).kind === 'repeat') {
        for (const x of await db.extras.where('kind').equals('due').toArray()) if (x.kind === 'due' && x.data.repeat === thing.id) await this.purge('extra', { ...x, state: 'trash' });
      }
      await db.extras.delete(thing.id);
    }
    else await db.values.delete(thing.id);
    const rows = await db.history.where('id').equals(thing.id).toArray();
    await db.history.bulkPut(rows.map((r) => ({ ...r, before: null, undone: true })));
    this.note(item, thing.id, 'purge', null, null);
  }

  /* Writes the totals and history last. */
  async finish(): Promise<void> {
    if (this.rebuild) {
      const rows = totalRows(totalsOf(await db.entries.toArray(), this.start));
      if (!totalsFit(rows)) throw new RuleError('The totals would be too large to add up exactly.');
      await db.totals.clear();
      await db.totals.bulkAdd(rows);
      await db.history.bulkAdd(this.history);
      return;
    }
    const keys = [...this.totals].filter(([, n]) => n !== 0).map(([k]) => k);
    const old = await db.totals.bulkGet(keys);
    const put: TotalRow[] = [];
    const remove: string[] = [];
    keys.forEach((key, i) => {
      const sum = (old[i]?.sum ?? 0) + this.totals.get(key)!;
      const [account, month] = key.split('|') as [string, string];
      if (sum) put.push({ key, account, month, sum });
      else remove.push(key);
    });
    await db.totals.bulkPut(put);
    await db.totals.bulkDelete(remove);
    for (const account of new Set(put.map((r) => r.account))) {
      if (!totalsFit(await db.totals.where('account').equals(account).toArray())) throw new RuleError('The totals would be too large to add up exactly. Check the amount.');
    }
    await db.history.bulkAdd(this.history);
  }
}

const LIVE = { state: 'live', trashedAt: null } as const;

async function run(w: Work, c: Command): Promise<void> {
  if (!isId(c.id)) throw new Stop('rule', 'This change is not valid.');
  const [item, what] = c.do.split('.') as [ItemKind, What];
  if (item === 'settings') {
    const x = c as Extract<Command, { do: 'settings.edit' }>;
    const before = (await db.settings.get('settings'))!;
    if (before.rev !== x.rev) throw new Stop('changed', CHANGED);
    if (!isSettingsFields(x.fields)) throw new Stop('rule', 'Check the budget name and currency.');
    return w.putSettings({ ...before, ...x.fields, name: x.fields.name.trim(), rev: w.rev() }, before);
  }
  const table = { entry: db.entries, account: db.accounts, value: db.values, extra: db.extras }[item] as unknown as Table<Entry | Account | Value | Extra, string>;
  const before = await table.get(c.id);
  if (what === 'add') {
    if (before) throw new Stop('changed', 'This has already been added.');
  } else {
    if (!before) throw new Stop('missing', MISSING);
    if (before.rev !== (c as { rev: string }).rev) throw new Stop('changed', CHANGED);
    if (what === 'purge') return w.purge(item, before);
    if ((what === 'restore') !== (before.state === 'trash')) throw new Stop('changed', what === 'restore' ? 'This is not in Trash.' : 'This is in Trash. Restore it first.');
  }
  const put = (next: Entry | Account | Value | Extra): Promise<void> => {
    if (item === 'extra') return w.putExtra(next as Extra, before as Extra | undefined, what);
    if (item === 'entry') return w.putEntry(next as Entry, before as Entry | undefined, what);
    if (item === 'account') return w.putAccount(next as Account, before as Account | undefined, what);
    return w.putValue(next as Value, before as Value | undefined, what);
  };
  const id = { id: c.id, rev: w.rev() };
  if (what === 'trash') return put({ ...before!, ...id, state: 'trash', trashedAt: w.at });
  if (what === 'restore') return put({ ...before!, ...id, ...LIVE });
  const fields = (c as { fields: unknown }).fields;
  if (item === 'entry') {
    if (!isEntryFields(fields)) throw new Stop('rule', 'Check the date, amount and other details.');
    const f = fields as EntryFields;
    return put({ ...f, ...id, ...LIVE, accounts: accountsOf(f.lines) });
  }
  if (item === 'account') {
    if (!isAccountFields(fields)) throw new Stop('rule', 'Check the account name and other details.');
    const f = fields as AccountFields;
    return put({ ...f, name: f.name.trim(), ...id, ...LIVE });
  }
  if (item === 'extra') {
    if (!isExtraFields(fields)) throw new Stop('rule', 'Check the name, dates and amounts.');
    return put({ kind: fields.kind, data: fields.data, ...id, ...LIVE, key: keyOf(fields), accounts: usesOf(fields) } as Extra);
  }
  if (!isValueFields(fields)) throw new Stop('rule', 'Check the date and value.');
  return put({ ...(fields as ValueFields), ...id, ...LIVE });
}

function refused(e: unknown): Result {
  if (e instanceof Stop) return { ok: false, why: e.why, text: e.message };
  if (e instanceof RuleError) return { ok: false, why: 'rule', text: e.message };
  throw e;
}

/* Object keys are sorted, so the same change always has the same hash. */
function plain(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)]));
  return v;
}

/* Hashes cannot be worked out inside a database transaction, so they are made first. */
export type Ready = { save: Save; hash: string; seed: bigint };
export async function prepare(save: Save): Promise<Ready> {
  const text = 'undo' in save ? 'undo:' + save.undo : JSON.stringify(plain(save.commands));
  const seed = toHex((await sha256(utf8('nsbudget rev v1:' + save.saveId))).slice(0, 8));
  return { save, hash: toHex(await sha256(utf8(text))), seed: BigInt('0x' + seed) };
}

/* Must run inside a transaction on every budget table. If it throws, the whole transaction must stop. */
export async function saveIn({ save, hash, seed }: Ready): Promise<{ result: Result; items: [ItemKind, string][] }> {
  const { saveId } = save;
  const done = await db.saves.get(saveId);
  if (done) return { result: done.hash === hash ? { ok: true, again: true, revs: done.revs } : { ok: false, why: 'reused', text: 'This save was already used for another change.' }, items: [] };
  const w = await Work.start(saveId, 'undo' in save ? save.undo : null, seed);
  if ('undo' in save) await undoIn(w, save.undo);
  else for (const c of save.commands) await run(w, c);
  await w.finish();
  if ('undo' in save) await db.history.where('batch').equals(save.undo).modify({ undone: true });
  await db.saves.add({ saveId, hash, revs: w.revs });
  return { result: { ok: true, again: false, revs: w.revs }, items: w.items };
}

/* Saves everything in it or nothing. If the same save is sent again, it does nothing and returns the first result. */
export async function saveAll(save: Save): Promise<Result> {
  if (!isId(save.saveId) || ('undo' in save ? !isId(save.undo) : !save.commands.length)) return { ok: false, why: 'rule', text: 'This change is not valid.' };
  const stop = guard(save);
  if (stop) return { ok: false, why: 'rule', text: stop };
  const ready = await prepare(save);
  let done: Awaited<ReturnType<typeof saveIn>>;
  try {
    done = await db.transaction('rw', BUDGET_TABLES, async () => await saveIn(ready));
  } catch (e) {
    return refused(e);
  }
  if (done.result.ok && !done.result.again) tellSaved({ save, items: done.items, revs: done.result.revs });
  return done.result;
}

export const apply = (saveId: string, commands: Command[]): Promise<Result> => saveAll({ saveId, commands });

/* Undoes one save, but only if nothing in it has changed since. The undo is also in the history, so it can be undone too. */
export const undo = (batch: string, saveId = newId()): Promise<Result> => saveAll({ saveId, undo: batch });

async function undoIn(w: Work, batch: string): Promise<void> {
  const rows = (await db.history.where('batch').equals(batch).sortBy('seq')).reverse();
  if (!rows.length) throw new Stop('missing', 'This change is no longer in the history.');
  if (batch === SETUP || rows.some((r) => r.undone || r.what === 'purge')) throw new Stop('rule', 'This change cannot be undone.');
  /* If one save changed the same item more than once, only its newest version must still be there. */
  const seen = new Set<string>();
  for (const r of rows) {
    const now = await (({ entry: db.entries, account: db.accounts, value: db.values, extra: db.extras, settings: db.settings })[r.item] as unknown as Table<Thing, string>).get(r.id);
    const key = r.item + ':' + r.id;
    if (!now || (!seen.has(key) && now.rev !== r.after)) throw new Stop('changed', 'Something in this change was changed again later. Undo the later change first.');
    seen.add(key);
    const rev = w.rev();
    if (r.item === 'settings') {
      await w.putSettings({ ...(r.before as Settings), rev }, now as Settings);
      continue;
    }
    const next = r.before ? { ...r.before, rev } : { ...now, rev, state: 'trash' as const, trashedAt: w.at };
    const state = (x: Thing): string => ('state' in x ? x.state : '');
    const what: What = state(next) === state(now) ? 'edit' : state(next) === 'trash' ? 'trash' : 'restore';
    if (r.item === 'entry') await w.putEntry(next as Entry, now as Entry, what);
    else if (r.item === 'account') await w.putAccount(next as Account, now as Account, what);
    else if (r.item === 'extra') await w.putExtra(next as Extra, now as Extra, what);
    else await w.putValue(next as Value, now as Value, what);
  }
}

/* Deletes everything in Trash forever, in an order that always works. */
export async function emptyTrash(): Promise<Result> {
  const inTrash = async (t: Table<Entry | Account | Value | Extra, string>): Promise<{ id: string; rev: string }[]> => t.where('state').equals('trash').toArray();
  const list = async (item: 'entry' | 'value' | 'extra' | 'account', t: unknown): Promise<Command[]> => (await inTrash(t as Table<Entry | Account | Value | Extra, string>)).map(({ id, rev }) => ({ do: `${item}.purge`, id, rev }));
  /* A bill also deletes its own date marks, so they are not deleted twice. */
  const extras = async (): Promise<Command[]> => {
    const all = await db.extras.where('state').equals('trash').toArray();
    const bills = new Set(all.filter((x) => x.kind === 'repeat').map((x) => x.id));
    return all.filter((x) => x.kind !== 'due' || !bills.has(x.data.repeat)).map(({ id, rev }) => ({ do: 'extra.purge', id, rev }));
  };
  const commands = [...await list('entry', db.entries), ...await list('value', db.values), ...await extras(), ...await list('account', db.accounts)];
  const r: Result = commands.length ? await apply(newId(), commands) : { ok: true, again: false, revs: [] };
  await dropOrphans().catch(() => 0);   /* deleted entries take their files with them */
  return r;
}

/* ---- Starting a budget ---- */

export const hasBudget = async (): Promise<boolean> => (await db.settings.count()) > 0;

function systemAccounts(currency: string): Account[] {
  const one = (id: string, name: string, type: 'opening' | 'sort'): Account => ({ id, name, type, currency, from: '', locked: false, hidden: false, note: '', rev: newRev(), ...LIVE });
  return [one(OPENING, 'Opening balances', 'opening'), one(SORT, 'To sort', 'sort')];
}

/* Makes the budget and its first accounts together. If anything fails, no budget is made. */
export async function createBudget(fields: SettingsFields, commands: Command[]): Promise<Result> {
  if (!isSettingsFields(fields)) return { ok: false, why: 'rule', text: 'Check the budget name and currency.' };
  try {
    const result = await db.transaction('rw', BUDGET_TABLES, async (): Promise<Result> => {
      if (await hasBudget()) throw new Stop('changed', 'There is already a budget on this device.');
      await db.settings.add({ ...fields, name: fields.name.trim(), id: 'settings', rev: newRev(), budgetId: newId(), made: new Date().toISOString() });
      await db.accounts.bulkAdd(systemAccounts(fields.currency));
      const w = await Work.start(SETUP);
      for (const c of commands) await run(w, c);
      await w.finish();
      return { ok: true, again: false, revs: w.revs };
    });
    tellSaved('all');
    return result;
  } catch (e) {
    return refused(e);
  }
}

/* ---- Totals ---- */

export function totalsOf(entries: Iterable<Entry>, start: number): Map<string, number> {
  /* Very large numbers are used on the way, so the order of entries can never change the result. */
  const all = new Map<string, bigint>();
  for (const e of entries) {
    if (e.state !== 'live') continue;
    for (const l of e.lines) {
      const key = l.account + '|' + periodOf(e.date, start);
      all.set(key, (all.get(key) ?? 0n) + BigInt(l.value));
    }
  }
  return new Map([...all].filter(([, n]) => n !== 0n).map(([k, n]) => [k, Number(n)]));
}

export const totalRows = (t: Map<string, number>): TotalRow[] => [...t].map(([key, sum]) => {
  const [account, month] = key.split('|') as [string, string];
  return { key, account, month, sum };
});

/* Adds up every entry again and compares the result with the saved totals. If they differ, the saved totals are replaced. */
export async function checkTotals(): Promise<{ entries: number; wrong: number }> {
  const r = await db.transaction('rw', db.settings, db.entries, db.totals, async () => {
    const all = await db.entries.toArray();
    const right = totalsOf(all, (await db.settings.get('settings'))?.monthStart ?? 1);
    const saved = new Map((await db.totals.toArray()).map((t) => [t.key, t.sum]));
    let wrong = 0;
    for (const key of new Set([...right.keys(), ...saved.keys()])) if (right.get(key) !== saved.get(key)) wrong++;
    if (wrong) {
      await db.totals.clear();
      await db.totals.bulkAdd(totalRows(right));
    }
    return { entries: all.length, wrong };
  });
  if (r.wrong) tell();
  return r;
}

/* ---- All of the data, for backups ---- */

export async function readAll(): Promise<BackupData> {
  const data = await readBudget();
  /* A file left by an entry that was deleted forever is not put in the backup: the restore check would refuse all of it. */
  const owners = new Set([...data.entries.map((x) => x.id), ...data.extras.filter((x) => x.kind === 'auto').map((x) => x.id)]);
  const files = (await filesForBackup()).filter((f) => owners.has(f.entry));
  return files.length ? { ...data, version: 3, files } : data;
}
async function readBudget(): Promise<BackupData> {
  return db.transaction('r', BUDGET_TABLES, async () => {
    const [settings, accounts, entries, values, extras, history, saves] = await Promise.all([
      db.settings.get('settings'), db.accounts.toArray(), db.entries.toArray(), db.values.toArray(), db.extras.toArray(), db.history.toArray(), db.saves.toArray(),
    ]);
    if (!settings) throw new Error('There is no budget.');
    const total = entries.reduce((n, e) => n + e.lines.reduce((m, l) => m + BigInt(Math.abs(l.value)), 0n), 0n);
    return { format: 'nsbudget-data', version: 2, settings, accounts, entries, values, extras, history, saves, counts: [accounts.length, entries.length, values.length, extras.length, history.length, saves.length], total: total.toString() };
  });
}

/* Replaces the whole budget in one step. If anything stops it, the browser keeps the old budget.
   data must have passed checkData(). The old budget is saved in the same step, so a restore can be undone. */
export async function replaceAll(data: BackupData): Promise<void> {
  const totals = totalRows(totalsOf(data.entries, data.settings.monthStart ?? 1));
  const files = fromBackup(data.files ?? []);
  const before = (await hasBudget()) ? await readAll() : null;
  await db.transaction('rw', [...BUDGET_TABLES, db.safety, db.files], async () => {
    if (before) await db.safety.put({ key: 'last', at: new Date().toISOString(), data: before });
    await Promise.all([...BUDGET_TABLES, db.files].map((t) => t.clear()));
    if (files.length) await db.files.bulkAdd(files);
    await db.settings.add(data.settings);
    await db.accounts.bulkAdd(data.accounts);
    await db.entries.bulkAdd(data.entries);
    await db.values.bulkAdd(data.values);
    await db.extras.bulkAdd(data.extras);
    await db.totals.bulkAdd(totals);
    await db.history.bulkPut(data.history);
    await db.saves.bulkAdd(data.saves);
  });
  /* a restored bill brings its own count of rises: forget what this device remembered for it */
  const rises = await getDevice<Record<string, number>>('auto-rises');
  if (rises) {
    for (const x of data.extras) if (x.kind === 'auto' && x.data.risen !== undefined) delete rises[x.id];
    await setDevice('auto-rises', rises);
  }
  filesChanged();
  tellSaved('all');
}

export async function safetyCopy(): Promise<{ at: string; name: string; entries: number } | null> {
  const s = await db.safety.get('last');
  return s ? { at: s.at, name: s.data.settings.name, entries: s.data.entries.length } : null;
}

export async function undoRestore(): Promise<boolean> {
  const s = await db.safety.get('last');
  if (!s) return false;
  await replaceAll(s.data);
  return true;
}

export async function getDevice<T>(key: string): Promise<T | null> {
  return ((await db.device.get(key))?.value as T | undefined) ?? null;
}
export async function setDevice(key: string, value: unknown): Promise<void> {
  if (value === null) await db.device.delete(key);
  else await db.device.put({ key, value });
}

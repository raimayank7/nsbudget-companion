/* The temporary copy: the phone's items, with the waiting saves on top. It is never the official budget.

   "base" is what the phone last sent. The screens read the database in memory, which is base plus the waiting saves.
   When something changes, the waiting saves are taken off, the new items are put in, and the saves are made again. */
import { BUDGET_TABLES, db, prepare, saveIn, totalRows, totalsOf, type HistoryRow } from '../budget/core/db';
import { isExtra } from '../budget/core/extras';
import { isAccount, isEntry, isSettings, isValue, OPENING, SORT, type Entry, type Settings } from '../budget/core/model';
import { periodOf } from '../budget/core/period';
import { TABLES, type ChangedItem, type TableName, type Thing } from '../shared/protocol';
import { idOf, type Job } from './jobs';

/* kept means the phone has made this save, so its history stays. */
type Drawn = Job & { kept?: boolean };

export class BadCopy extends Error {}
class Again extends Error {}

type Row = Thing & { id: string; rev: string };
export type Base = Record<TableName, Map<string, Row>>;
export const emptyBase = (): Base => ({ settings: new Map(), accounts: new Map(), values: new Map(), extras: new Map(), entries: new Map() });

const CHECKS = { settings: isSettings, accounts: isAccount, values: isValue, extras: isExtra, entries: isEntry } as Record<TableName, (v: unknown) => boolean>;
export function checked(t: TableName, x: Thing): Row {
  if (!CHECKS[t](x)) throw new BadCopy('The phone sent something that does not fit the budget rules.');
  return x as Row;
}

/* Every entry must use accounts that are in the copy. */
function checkAccounts(has: (id: string) => boolean, entries: Iterable<Row>): void {
  for (const e of entries) for (const id of (e as unknown as Entry).accounts) if (!has(id)) throw new BadCopy('The phone sent an entry with an unknown account.');
}

export function checkBase(base: Base): void {
  if (base.settings.size !== 1 || !base.accounts.has(OPENING) || !base.accounts.has(SORT)) throw new BadCopy('The phone did not send a full budget.');
  checkAccounts((id) => base.accounts.has(id), base.entries.values());
}

const start = (base: Base): number => (base.settings.get('settings') as unknown as Settings | undefined)?.monthStart ?? 1;
const table = (t: TableName) => db[t] as unknown as { get(id: string): Promise<Row | undefined>; put(x: Row): Promise<unknown>; delete(id: string): Promise<void>; bulkAdd(x: Row[]): Promise<unknown> };

export class Copy {
  base = emptyBase();
  /* Saves that are on top of base in the database now. */
  private drawn: Drawn[] = [];
  private line: Promise<unknown> = Promise.resolve();
  /* A change did not finish, so next time everything is drawn again. */
  private broken = false;

  /* jobs gives the saves to show. It is asked again just before drawing, because the person may have just saved something. */
  constructor(private jobs: () => Job[]) {}

  private next<T>(f: () => Promise<T>): Promise<T> {
    const job = this.line.then(f);
    this.line = job.catch(() => undefined);
    return job;
  }

  /* A save the person just made is already in the database. */
  added(j: Job): void {
    this.drawn.push(j);
  }

  /* The phone has made this save. Its history stays, so Undo still works. */
  finished(saveId: string): void {
    this.drawn = this.drawn.map((j) => (idOf(j) === saveId ? { ...j, kept: true } : j));
  }

  clear(): Promise<void> {
    return this.next(async () => {
      this.base = emptyBase();
      this.drawn = [];
      await db.transaction('rw', BUDGET_TABLES, async () => {
        for (const t of BUDGET_TABLES) await t.clear();
      });
    });
  }

  /* Uses a full set of items. If only a few are different from the old copy, only those are changed. */
  load(base: Base): Promise<void> {
    return this.next(async () => {
      checkBase(base);
      const changes: ChangedItem[] = [];
      for (const t of TABLES) {
        for (const x of base[t].values()) if (this.base[t].get(x.id)?.rev !== x.rev) changes.push([t, x.id, x]);
        for (const id of this.base[t].keys()) if (!base[t].has(id)) changes.push([t, id, null]);
      }
      if (!this.broken && this.base.settings.size && changes.length < 2000 && start(base) === start(this.base)) return this.draw(changes);
      await this.all(base);
    });
  }

  change(items: ChangedItem[]): Promise<void> {
    return this.next(async () => {
      for (const [t, , x] of items) if (x) checked(t, x);
      const settings = items.find(([t, , x]) => t === 'settings' && x)?.[2] as unknown as Settings | undefined;
      if (items.some(([t, , x]) => t === 'settings' && !x)) throw new BadCopy('The phone did not send a full budget.');
      if (this.broken || (settings && (settings.monthStart ?? 1) !== start(this.base))) {
        this.put(items);
        return this.all(this.base);
      }
      return this.draw(items);
    });
  }

  private put(items: ChangedItem[]): void {
    /* Everything is checked first, so a bad item changes nothing. */
    const accounts = new Set(items.flatMap(([t, id, x]) => (t === 'accounts' && x ? [id] : [])));
    checkAccounts((id) => accounts.has(id) || this.base.accounts.has(id), items.flatMap(([t, , x]) => (t === 'entries' && x ? [x as Row] : [])));
    for (const [t, id, x] of items) {
      if (x) this.base[t].set(id, x as Row);
      else this.base[t].delete(id);
    }
  }

  private async all(base: Base): Promise<void> {
    this.broken = true;
    this.base = base;
    this.drawn = [];
    const totals = totalRows(totalsOf(base.entries.values() as Iterable<unknown> as Iterable<Entry>, start(base)));
    await db.transaction('rw', BUDGET_TABLES, async () => {
      for (const t of BUDGET_TABLES) await t.clear();
      for (const t of TABLES) {
        const rows = [...base[t].values()];
        for (let i = 0; i < rows.length; i += 2000) await table(t).bulkAdd(rows.slice(i, i + 2000));
      }
      await db.totals.bulkAdd(totals);
    });
    await this.draw([]);
  }

  private async draw(items: ChangedItem[]): Promise<void> {
    this.put(items);
    this.broken = true;
    const touched = new Map<string, [TableName, string]>();
    const touch = (t: TableName, id: string): void => void touched.set(t + ' ' + id, [t, id]);
    const first = start(this.base);
    const failed = new Set<string>();
    for (let tries = 0; ; tries++) {
      const prepared = new Map(await Promise.all(this.jobs().map(async (j) => [idOf(j), await prepare(j.save)] as const)));
      let at = '';
      const now: Job[] = [];
      try {
        await db.transaction('rw', BUDGET_TABLES, async () => {
          /* This read waits for any save that is still being made. Only then is the list of saves up to date. */
          await db.settings.count();
          const jobs = this.jobs().filter((j) => !failed.has(idOf(j)));
          if (jobs.some((j) => !prepared.has(idOf(j)))) throw new Again();
          now.length = 0;
          touched.clear();
          for (const [t, id] of items) touch(t, id);
          for (const j of [...this.drawn, ...jobs]) for (const o of j.out) touch(o.table, o.id);
          for (const j of [...this.drawn.filter((x) => !x.kept), ...jobs]) {
            await db.saves.delete(idOf(j));
            await db.history.where('batch').equals(idOf(j)).delete();
            if ('undo' in j.save) await db.history.where('batch').equals(j.save.undo).modify((r: HistoryRow) => void (r.undone = false));
          }
          const totals = new Map<string, number>();
          const count = (e: Row | undefined, sign: 1 | -1): void => {
            const x = e as unknown as Entry | undefined;
            if (x?.state === 'live') for (const l of x.lines) totals.set(l.account + '|' + periodOf(x.date, first), (totals.get(l.account + '|' + periodOf(x.date, first)) ?? 0) + sign * l.value);
          };
          for (const [t, id] of touched.values()) {
            const want = this.base[t].get(id);
            if (t === 'entries') {
              count(await table(t).get(id), -1);
              count(want, 1);
            }
            if (want) await table(t).put(want);
            else await table(t).delete(id);
          }
          for (const [key, n] of totals) {
            if (!n) continue;
            const [account, month] = key.split('|') as [string, string];
            const sum = ((await db.totals.get(key))?.sum ?? 0) + n;
            if (sum) await db.totals.put({ key, account, month, sum });
            else await db.totals.delete(key);
          }
          for (const j of jobs) {
            at = idOf(j);
            /* The phone may have already sent the items this save made. */
            if (j.out.length && j.out.every((o) => this.base[o.table].get(o.id)?.rev === o.after)) continue;
            await saveIn(prepared.get(at)!);
            now.push(j);
            at = '';
          }
        });
        this.drawn = [...now];
        this.broken = false;
        return;
      } catch (e) {
        if (e instanceof Again && tries < 50) continue;
        if (!at || tries > 500) throw e;
        /* The phone's budget changed, so this save no longer fits. It is still sent, and the phone's answer decides what happens next. */
        failed.add(at);
      }
    }
  }
}

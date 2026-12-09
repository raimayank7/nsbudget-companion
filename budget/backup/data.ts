/* What a backup holds, and the checks it must pass before anything on this device is replaced. */
import { totalRows, totalsFit, totalsOf, type BackupData, type HistoryRow, type SaveRow } from '../core/db';
import { checkExtra, isExtra, type ExtraOf } from '../core/extras';
import {
  checkRules, groupOf, isAccount, isEntry, isId, isRev, isSettings, isTime, isValue, OPENING, RuleError, SORT,
} from '../core/model';
import { fromUtf8, utf8, type Bytes } from '../../shared/bytes';
import { BackupError, openFile, type Unlock } from './file';
import { fileOk } from '../core/files';

export type { BackupData };

const KEYS = ['format', 'version', 'settings', 'accounts', 'entries', 'values', 'extras', 'history', 'saves', 'counts', 'total'];
const HISTORY = ['after', 'at', 'batch', 'before', 'id', 'item', 'seq', 'undoOf', 'undone', 'what'].join();

function historyOk(v: unknown): boolean {
  const r = v as HistoryRow;
  if (!r || typeof r !== 'object' || Object.keys(r).sort().join() !== HISTORY) return false;
  const before = { entry: isEntry, account: isAccount, value: isValue, extra: isExtra, settings: isSettings };
  return Number.isSafeInteger(r.seq) && r.seq > 0 && isId(r.batch) && isTime(r.at) && isId(r.id) && Object.hasOwn(before, r.item)
    && ['add', 'edit', 'trash', 'restore', 'purge'].includes(r.what) && (r.after === null || isRev(r.after))
    && (r.undoOf === null || isId(r.undoOf)) && typeof r.undone === 'boolean'
    && (r.before === null || (before[r.item](r.before) && r.before.id === r.id));
}

function saveOk(v: unknown): boolean {
  const s = v as SaveRow;
  return !!s && typeof s === 'object' && Object.keys(s).sort().join() === 'hash,revs,saveId' && isId(s.saveId) && typeof s.hash === 'string' && /^[0-9a-f]{64}$/.test(s.hash)
    && Array.isArray(s.revs) && s.revs.every((r) => Array.isArray(r) && r.length === 2 && isId(r[0]) && (r[1] === null || isRev(r[1])));
}

export function checkData(v: unknown): asserts v is BackupData {
  const bad = (what: string): never => {
    throw new BackupError(`This backup did not pass its checks (${what}). Nothing was replaced.`);
  };
  const d = v as BackupData;
  if (!d || typeof d !== 'object' || d.format !== 'nsbudget-data') return bad('format');
  if ((d.version as number) === 1) throw new BackupError('This backup is from the early test app and cannot be opened here.');
  if (d.version !== 2 && d.version !== 3) throw new BackupError('This backup was made by a newer version. Update NSBudget and try again.');
  const keys = d.version === 3 ? [...KEYS, 'files'] : KEYS;   /* version 3 = with supporting files */
  if (Object.keys(d).length !== keys.length || !keys.every((k) => Object.hasOwn(d, k))) return bad('parts');
  if (!isSettings(d.settings)) return bad('settings');
  const lists = [d.accounts, d.entries, d.values, d.extras, d.history, d.saves];
  if (!lists.every(Array.isArray) || !Array.isArray(d.counts) || d.counts.length !== 6 || !lists.every((l, i) => l.length === d.counts[i])) return bad('number of items');

  const unique = (ids: unknown[], what: string): void => {
    if (new Set(ids).size !== ids.length) bad('repeated ' + what);
  };
  if (!d.accounts.every(isAccount)) return bad('an account');
  unique(d.accounts.map((a) => a.id), 'account');
  const byId = new Map(d.accounts.map((a) => [a.id, a]));
  if (byId.get(OPENING)?.type !== 'opening' || byId.get(SORT)?.type !== 'sort') return bad('app accounts');
  if (d.accounts.filter((a) => groupOf(a.type) === 'system').length !== 2 || !d.accounts.every((a) => a.currency === d.settings.currency && (groupOf(a.type) !== 'system' || a.state === 'live'))) return bad('an account');

  let total = 0n;
  for (const e of d.entries) {
    if (!isEntry(e)) return bad('an entry');
    for (const l of e.lines) {
      total += BigInt(Math.abs(l.value));
      if (!byId.has(l.account)) return bad('an entry with an unknown account');
    }
    if (e.state === 'live') {
      try {
        checkRules(e, (id) => byId.get(id), d.settings.currency);
      } catch (err) {
        if (err instanceof RuleError) return bad('entry rules');
        throw err;
      }
    }
  }
  unique(d.entries.map((e) => e.id), 'entry');
  if (d.version === 3) {
    /* files belong to an entry, or to a document reminder (an automatic item) */
    const ids = new Set([...d.entries.map((e) => e.id), ...d.extras.filter((x) => x.kind === 'auto').map((x) => x.id)]);
    if (!Array.isArray(d.files) || !d.files.length || !d.files.every((f) => fileOk(f, ids))) return bad('an attached file');
    unique(d.files.map((f) => f.id), 'attached file');
  }
  if (total.toString() !== d.total) return bad('total');
  if (!totalsFit(totalRows(totalsOf(d.entries, d.settings.monthStart ?? 1)))) return bad('totals too large');

  const days = new Set<string>();
  for (const x of d.values) {
    if (!isValue(x)) return bad('a value');
    const a = byId.get(x.account);
    if (!a || (a.type !== 'investment' && a.type !== 'thing') || (x.state === 'live' && a.state !== 'live')) return bad('a value');
    if (x.state === 'live') {
      const day = x.account + x.date;
      if (days.has(day)) return bad('repeated value date');
      days.add(day);
    }
  }
  unique(d.values.map((x) => x.id), 'value');

  if (!d.extras.every(isExtra)) return bad('a plan, bill, goal or saved item');
  unique(d.extras.map((x) => x.id), 'saved item');
  const live = d.extras.filter((x) => x.state === 'live');
  unique(live.filter((x) => x.key).map((x) => x.key), 'plan or name');
  const bills = new Map(d.extras.filter((x) => x.kind === 'repeat').map((x) => [x.id, x.state]));
  const goals = live.filter((x): x is ExtraOf<'goal'> => x.kind === 'goal');
  for (const x of d.extras) {
    if (!x.accounts.every((id) => byId.has(id)) || (x.kind === 'due' && !bills.has(x.data.repeat))) return bad('something with an unknown account or bill');
    if (x.state !== 'live') continue;
    try {
      /* A bill's marks stay live while the bill is in Trash. */
      checkExtra(x, (id) => byId.get(id), (id) => bills.has(id), goals.filter((g) => g.id !== x.id).map((g) => g.data), d.settings.currency);
    } catch (err) {
      if (err instanceof RuleError) return bad('a plan, bill, goal or saved item');
      throw err;
    }
  }
  if (!d.history.every(historyOk)) return bad('history');
  unique(d.history.map((h) => h.seq), 'history item');
  if (!d.saves.every(saveOk)) return bad('save history');
  unique(d.saves.map((s) => s.saveId), 'save');
}

export const toBytes = (d: BackupData): Bytes => utf8(JSON.stringify(d));

/* Opens the file and checks everything inside it. It does not change the budget. */
export async function openBackup(file: Bytes, unlock?: Unlock): Promise<BackupData> {
  const plain = await openFile(file, unlock);
  let data: unknown;
  try {
    data = JSON.parse(fromUtf8(plain));
  } catch {
    throw new BackupError('This backup cannot be read.');
  }
  checkData(data);
  return data;
}

/* The only messages NSBudget and the Companion can send each other. Both apps hold the same copy of this folder.
   Raise PROTOCOL when a message changes: the apps then ask for an update and do not guess. */

export const PROTOCOL = 1;
export const MAX_MESSAGE = 120_000;
export const MAX_PAISE = 9_000_000_000_000;

export type Account = { id: string; name: string; kind: AccountKind };
export type AccountKind = 'have' | 'owe' | 'income' | 'expense';
export type EntryFields = { date: string; from: string; to: string; paise: number; note: string };
export type Entry = EntryFields & { id: string; rev: string; deleted: boolean };
export type Access = 'view' | 'edit';
export type Role = 'host' | 'companion';

export type SaveRequest =
  | { op: 'add'; saveId: string; id: string; fields: EntryFields }
  | { op: 'edit'; saveId: string; id: string; baseRev: string; fields: EntryFields }
  | { op: 'delete'; saveId: string; id: string; baseRev: string };

export type RefusedWhy = 'view-only' | 'bad-account' | 'save-id-reused' | 'not-ready' | 'failed';

export type Message =
  | { t: 'hello'; protocol: number; role: Role; name: string }
  | { t: 'commit'; hash: string }
  | { t: 'nonce'; value: string }
  | { t: 'proof'; value: string }
  | { t: 'confirm' }
  | { t: 'open'; budgetId: string; budgetName: string; access: Access; accounts: Account[]; total: number }
  | { t: 'page'; req: number; after: string }
  | { t: 'entries'; req: number; entries: Entry[]; next: string | null }
  | { t: 'save'; save: SaveRequest }
  /* rev is the version this save made. If the save is repeated, entry may already be newer. */
  | { t: 'saved'; saveId: string; rev: string; entry: Entry }
  | { t: 'conflict'; saveId: string; current: Entry | null }
  | { t: 'refused'; saveId: string; why: RefusedWhy }
  | { t: 'changed'; entry: Entry }
  | { t: 'reload' }
  | { t: 'trust'; value: string }
  | { t: 'trusted'; pairId: string }
  | { t: 'ping'; n: number }
  | { t: 'pong'; n: number }
  | { t: 'bye'; why: 'user' | 'removed' | 'update' | 'closed' };

export class BadMessage extends Error {}

type Check = (v: unknown) => boolean;
const str = (max: number, min = 0): Check => (v) => typeof v === 'string' && v.length >= min && v.length <= max;
const match = (re: RegExp): Check => (v) => typeof v === 'string' && re.test(v);
const int = (min: number, max: number): Check => (v) => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const one = (...list: unknown[]): Check => (v) => list.includes(v);
const list = (item: Check, max: number): Check => (v) => Array.isArray(v) && v.length <= max && v.every(item);
const maybe = (c: Check): Check => (v) => v === null || c(v);

/* Every key must be present and valid, and no other keys are allowed. */
const shape = (s: Record<string, Check>): Check => (v) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  return keys.length === Object.keys(s).length && keys.every((k) => Object.hasOwn(s, k) && s[k]!((v as Record<string, unknown>)[k]));
};

export const ID = /^[a-z0-9-]{1,40}$/;
export const REV = /^[0-9a-f]{16}$/;
const HASH = /^[0-9a-f]{64}$/;
const id = match(ID);
const rev = match(REV);
const hash = match(HASH);

export function realDate(v: unknown): boolean {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '1900-01-01' || v > '2199-12-31') return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const fieldShape = { date: realDate, from: id, to: id, paise: int(1, MAX_PAISE), note: str(500) };
const plainFields = shape(fieldShape);
export const isFields: Check = (v) => plainFields(v) && (v as EntryFields).from !== (v as EntryFields).to;
const plainEntry = shape({ ...fieldShape, id, rev, deleted: one(true, false) });
export const isEntry: Check = (v) => plainEntry(v) && (v as Entry).from !== (v as Entry).to;
export const isAccount: Check = shape({ id, name: str(80, 1), kind: one('have', 'owe', 'income', 'expense') });

const saves: Record<string, Check> = {
  add: shape({ op: one('add'), saveId: id, id, fields: isFields }),
  edit: shape({ op: one('edit'), saveId: id, id, baseRev: rev, fields: isFields }),
  delete: shape({ op: one('delete'), saveId: id, id, baseRev: rev }),
};
export const isSave: Check = (v) => {
  const op = (v as { op?: unknown } | null)?.op;
  return typeof op === 'string' && Object.hasOwn(saves, op) && saves[op]!(v);
};

const messages: { [K in Message['t']]: Check } = {
  hello: shape({ t: str(9), protocol: int(1, 9999), role: one('host', 'companion'), name: str(60) }),
  commit: shape({ t: str(9), hash }),
  nonce: shape({ t: str(9), value: hash }),
  proof: shape({ t: str(9), value: hash }),
  confirm: shape({ t: str(9) }),
  open: shape({ t: str(9), budgetId: id, budgetName: str(80), access: one('view', 'edit'), accounts: list(isAccount, 1000), total: int(0, 10_000_000) }),
  page: shape({ t: str(9), req: int(1, 1e9), after: match(/^[a-z0-9-]{0,40}$/) }),
  entries: shape({ t: str(9), req: int(1, 1e9), entries: list(isEntry, 1000), next: maybe(id) }),
  save: shape({ t: str(9), save: isSave }),
  saved: shape({ t: str(9), saveId: id, rev, entry: isEntry }),
  conflict: shape({ t: str(9), saveId: id, current: maybe(isEntry) }),
  refused: shape({ t: str(9), saveId: id, why: one('view-only', 'bad-account', 'save-id-reused', 'not-ready', 'failed') }),
  changed: shape({ t: str(9), entry: isEntry }),
  reload: shape({ t: str(9) }),
  trust: shape({ t: str(9), value: hash }),
  trusted: shape({ t: str(9), pairId: rev }),
  ping: shape({ t: str(9), n: int(0, 1e12) }),
  pong: shape({ t: str(9), n: int(0, 1e12) }),
  bye: shape({ t: str(9), why: one('user', 'removed', 'update', 'closed') }),
};

export function readMessage(raw: unknown): Message {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) throw new BadMessage('The other device sent something we cannot read.');
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    throw new BadMessage('The other device sent something we cannot read.');
  }
  const t = (v as { t?: unknown } | null)?.t;
  if (typeof t !== 'string' || !Object.hasOwn(messages, t) || !messages[t as Message['t']](v)) throw new BadMessage('The other device sent something we do not allow.');
  return v as Message;
}

export const newId = (): string => crypto.randomUUID();

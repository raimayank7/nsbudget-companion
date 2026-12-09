/* The only messages NSBudget and the Companion can send each other. Both apps hold the same copy of this folder.
   Raise PROTOCOL when a message changes: the apps then ask for an update and do not guess. */

export const PROTOCOL = 3;
export const MAX_MESSAGE = 200_000;
/* One save can hold this many changes, and this many letters. */
export const MAX_CHANGES = 1000;
export const MAX_SAVE = 150_000;

export type Access = 'view' | 'edit';
export type Role = 'host' | 'companion';

/* Budget items are checked again with the budget's own rules by the app that receives them. */
export const TABLES = ['settings', 'accounts', 'values', 'extras', 'entries'] as const;
export type TableName = (typeof TABLES)[number];
export type Thing = Record<string, unknown>;
/* null means the item was deleted forever. */
export type ChangedItem = [TableName, string, Thing | null];
/* Some changes saved together, or the undo of an earlier save. */
export type SaveRequest = { saveId: string; commands: Thing[] } | { saveId: string; undo: string };
/* changed and missing: the budget on the phone is different now. rule: the change breaks one of the budget's rules. */
export type RefusedWhy = 'view-only' | 'changed' | 'missing' | 'rule' | 'reused' | 'failed';

/* Supporting files (bill photos, PDFs) of entries (owner 9 Dec 2026). They stay on the phone; the Companion asks for them,
   and sends new ones, in parts. A part is at most FILE_PART bytes, 128,000 letters as base64. */
export type FileMeta = { id: string; entry: string; name: string; type: string; size: number; made: string };
export const FILE_PART = 96_000;
export const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const FILE_MAX = 5 * 1024 * 1024;

export type Message =
  | { t: 'hello'; protocol: number; role: Role; name: string }
  | { t: 'commit'; hash: string }
  | { t: 'nonce'; value: string }
  | { t: 'proof'; value: string }
  | { t: 'confirm' }
  | { t: 'open'; budgetId: string; budgetName: string; access: Access; total: number }
  | { t: 'page'; req: number; table: TableName; after: string }
  | { t: 'items'; req: number; table: TableName; items: Thing[]; next: string | null }
  | { t: 'save'; save: SaveRequest }
  /* The items are as they are now, so they may already be newer than this save. null means load everything again. */
  | { t: 'saved'; saveId: string; items: ChangedItem[] | null }
  | { t: 'refused'; saveId: string; why: RefusedWhy; text: string; items: ChangedItem[] | null }
  | { t: 'changed'; items: ChangedItem[] }
  | { t: 'reload' }
  | { t: 'trust'; value: string }
  | { t: 'trusted'; pairId: string }
  | { t: 'ping'; n: number }
  | { t: 'pong'; n: number }
  | { t: 'bye'; why: 'user' | 'removed' | 'update' | 'closed' }
  /* Files: the list (without the bytes), one part of a file, a part of a new file, files to take off, and the answers. */
  | { t: 'fidx'; req: number; after: string }
  | { t: 'fidxs'; req: number; items: FileMeta[]; next: string | null }
  | { t: 'fget'; req: number; id: string; part: number }
  | { t: 'fpart'; req: number; id: string; part: number; data: string; last: boolean }
  | { t: 'fput'; req: number; file: FileMeta; part: number; data: string; last: boolean }
  | { t: 'fdel'; req: number; ids: string[] }
  | { t: 'fdone'; req: number; ok: boolean; text: string }
  /* The files on the phone changed. */
  | { t: 'fchanged' };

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

const thing: Check = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const table = one(...TABLES);
const changedItem: Check = (v) => Array.isArray(v) && v.length === 3 && table(v[0]) && id(v[1]) && (v[2] === null || (thing(v[2]) && (v[2] as Thing).id === v[1]));
const changedItems = list(changedItem, MAX_CHANGES);
const anySave = [shape({ saveId: id, commands: (v) => list(thing, MAX_CHANGES)(v) && (v as unknown[]).length > 0 }), shape({ saveId: id, undo: id })];
export const isSave: Check = (v) => anySave.some((c) => c(v));

const FILE_ID = /^[\w-]{4,40}$/;
const fileId = match(FILE_ID);
const b64 = (v: unknown): boolean => typeof v === 'string' && v.length <= (FILE_PART / 3) * 4 && /^[A-Za-z0-9+/]*={0,2}$/.test(v) && v.length % 4 === 0;
export const isFileMeta: Check = shape({ id: fileId, entry: id, name: str(120, 1), type: one(...FILE_TYPES), size: int(1, FILE_MAX), made: str(40) });

const messages: { [K in Message['t']]: Check } = {
  hello: shape({ t: str(9), protocol: int(1, 9999), role: one('host', 'companion'), name: str(60) }),
  commit: shape({ t: str(9), hash }),
  nonce: shape({ t: str(9), value: hash }),
  proof: shape({ t: str(9), value: hash }),
  confirm: shape({ t: str(9) }),
  open: shape({ t: str(9), budgetId: id, budgetName: str(80), access: one('view', 'edit'), total: int(0, 10_000_000) }),
  page: shape({ t: str(9), req: int(1, 1e9), table, after: match(/^[a-z0-9-]{0,40}$/) }),
  items: shape({ t: str(9), req: int(1, 1e9), table, items: list(thing, 2000), next: maybe(id) }),
  save: shape({ t: str(9), save: isSave }),
  saved: shape({ t: str(9), saveId: id, items: maybe(changedItems) }),
  refused: shape({ t: str(9), saveId: id, why: one('view-only', 'changed', 'missing', 'rule', 'reused', 'failed'), text: str(300), items: maybe(changedItems) }),
  changed: shape({ t: str(9), items: changedItems }),
  reload: shape({ t: str(9) }),
  trust: shape({ t: str(9), value: hash }),
  trusted: shape({ t: str(9), pairId: rev }),
  ping: shape({ t: str(9), n: int(0, 1e12) }),
  pong: shape({ t: str(9), n: int(0, 1e12) }),
  bye: shape({ t: str(9), why: one('user', 'removed', 'update', 'closed') }),
  fidx: shape({ t: str(9), req: int(1, 1e9), after: (v) => v === '' || fileId(v) }),
  fidxs: shape({ t: str(9), req: int(1, 1e9), items: list(isFileMeta, 1000), next: maybe(fileId) }),
  fget: shape({ t: str(9), req: int(1, 1e9), id: fileId, part: int(0, 100) }),
  fpart: shape({ t: str(9), req: int(1, 1e9), id: fileId, part: int(0, 100), data: b64, last: one(true, false) }),
  fput: shape({ t: str(9), req: int(1, 1e9), file: isFileMeta, part: int(0, 100), data: b64, last: one(true, false) }),
  fdel: shape({ t: str(9), req: int(1, 1e9), ids: (v) => list(fileId, 50)(v) && (v as unknown[]).length > 0 }),
  fdone: shape({ t: str(9), req: int(1, 1e9), ok: one(true, false), text: str(300) }),
  fchanged: shape({ t: str(9) }),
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

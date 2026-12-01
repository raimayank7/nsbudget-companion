/* What a trusted PC may keep. The copy and waiting changes are encrypted, but the key is also in this browser.
   Someone who can get into this browser profile may be able to read them. */
import Dexie, { type EntityTable } from 'dexie';
import { fromUtf8, random, utf8, type Bytes } from '../shared/bytes';
import { TABLES, type Access, type TableName, type Thing } from '../shared/protocol';
import { checkBase, checked, emptyBase, type Base } from './copy';
import type { Job } from './jobs';

export const WEEK = 7 * 864e5;

export type Budget = { budgetId: string; name: string; access: Access };
export type TrustRow = {
  pairId: string; name: string; secret: CryptoKey; certificate: RTCCertificate; peerFingerprint: string;
  budgetId: string; made: number; used: number; expires: number;
};
type Kind = 'copy' | 'queue';
type Box = { name: string; kind: Kind; budgetId: string; at: number; iv: Bytes; data: ArrayBuffer };
export type Saved = { budget: Budget; at: number };

class Store extends Dexie {
  keys!: EntityTable<{ name: 'local'; key: CryptoKey }, 'name'>;
  trusts!: EntityTable<TrustRow, 'pairId'>;
  boxes!: EntityTable<Box, 'name'>;

  constructor() {
    /* The browser's own database. Everything else uses the one in memory. */
    super('nsbudget-companion', { chromeTransactionDurability: 'strict', indexedDB: globalThis.indexedDB, IDBKeyRange: globalThis.IDBKeyRange });
    this.version(1).stores({ keys: 'name', trusts: 'pairId', boxes: 'name, kind, budgetId' });
  }
}

export const store = new Store();

async function localKey(make: boolean): Promise<CryptoKey | null> {
  const found = await store.keys.get('local');
  if (found || !make) return found?.key ?? null;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return store.transaction('rw', store.keys, async () => {
    const other = await store.keys.get('local');
    if (other) return other.key;
    await store.keys.add({ name: 'local', key });
    return key;
  });
}

async function put(kind: Kind, budgetId: string, value: unknown, at: number): Promise<void> {
  const name = kind + ':' + budgetId;
  const key = (await localKey(true))!;
  const iv = random(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(name + ':' + at) }, key, utf8(JSON.stringify(value)));
  await store.boxes.put({ name, kind, budgetId, at, iv, data });
}

async function get<T>(kind: Kind, budgetId: string): Promise<T | null> {
  const name = kind + ':' + budgetId;
  const box = await store.boxes.get(name);
  if (!box) return null;
  const key = await localKey(false);
  if (!key) throw new Error('The key is missing.');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv, additionalData: utf8(name + ':' + box.at) }, key, box.data);
  return JSON.parse(fromUtf8(plain)) as T;
}

type CopyBox = Saved & { items: Record<TableName, Thing[]> };

/* at is when the phone was last connected. */
export function saveCopy(budget: Budget, base: Base, at: number): Promise<void> {
  const items = Object.fromEntries(TABLES.map((t) => [t, [...base[t].values()]]));
  return put('copy', budget.budgetId, { budget, at, items }, at);
}

export async function loadCopy(budgetId: string): Promise<(Saved & { base: Base }) | null> {
  const c = await get<CopyBox>('copy', budgetId);
  if (!c) return null;
  const base = emptyBase();
  for (const t of TABLES) for (const x of c.items[t]) base[t].set(x.id as string, checked(t, x));
  checkBase(base);
  return { budget: c.budget, at: c.at, base };
}

export async function saveQueue(budget: Budget, jobs: Job[], at: number): Promise<void> {
  if (jobs.length) await put('queue', budget.budgetId, { budget, jobs, at }, at);
  else await store.boxes.delete('queue:' + budget.budgetId);
}
export const loadQueue = (budgetId: string): Promise<(Saved & { jobs: Job[] }) | null> => get('queue', budgetId);

/* Runs before anything is shown. It deletes old copies, but never waiting changes, because nobody else has them. */
export async function clean(now = Date.now()): Promise<void> {
  await store.boxes.where('kind').equals('copy').and((b) => now - b.at > WEEK || b.at - now > 864e5).delete();
  await store.trusts.where('pairId').above('').and((t) => t.expires <= now).delete();
  await dropCopies();
}

/* A copy is kept only while a phone trusts this PC. Waiting changes stay. */
export async function dropCopies(): Promise<void> {
  if (!(await store.trusts.count())) await store.boxes.where('kind').equals('copy').delete();
}

export async function savedBudgets(): Promise<string[]> {
  return [...new Set((await store.boxes.toArray()).map((b) => b.budgetId))];
}

/* Never use update() or modify() on trusts. Dexie then copies the record and turns its RTCCertificate into a plain object,
   so one scan stops working. Read the whole record and put it back. */
export async function trustUsed(pairId: string, budgetId: string): Promise<void> {
  await store.transaction('rw', store.trusts, async () => {
    const t = await store.trusts.get(pairId);
    if (t) await store.trusts.put({ ...t, used: Date.now(), budgetId });
  });
}

export async function forget(budgetId: string): Promise<void> {
  await store.boxes.where('budgetId').equals(budgetId).delete();
}

export async function clearAll(): Promise<void> {
  await store.transaction('rw', store.keys, store.trusts, store.boxes, async () => {
    await Promise.all([store.boxes.clear(), store.trusts.clear(), store.keys.clear()]);
  });
}

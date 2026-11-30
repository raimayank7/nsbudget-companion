/* What a trusted PC may keep. The copy and waiting changes are encrypted, but the key is also in this browser.
   Someone who can get into this browser profile may be able to read them. */
import Dexie, { type EntityTable } from 'dexie';
import { fromUtf8, random, utf8, type Bytes } from '../shared/bytes';
import type { Access, Account, Entry } from '../shared/protocol';
import type { Change } from './queue';

export const WEEK = 7 * 864e5;

export type Budget = { budgetId: string; name: string; access: Access; accounts: Account[] };
export type TrustRow = {
  pairId: string; name: string; secret: CryptoKey; certificate: RTCCertificate; peerFingerprint: string;
  budgetId: string; made: number; used: number; expires: number;
};
type Kind = 'copy' | 'queue';
type Box = { name: string; kind: Kind; budgetId: string; at: number; iv: Bytes; data: ArrayBuffer };
export type Copy = { budget: Budget; entries: Entry[]; at: number };
export type Queue = { budget: Budget; changes: Change[]; at: number };

class Store extends Dexie {
  keys!: EntityTable<{ name: 'local'; key: CryptoKey }, 'name'>;
  trusts!: EntityTable<TrustRow, 'pairId'>;
  boxes!: EntityTable<Box, 'name'>;

  constructor() {
    super('nsbudget-companion-test', { chromeTransactionDurability: 'strict' });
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

/* at = when the phone was last connected. */
export const saveCopy = (budget: Budget, entries: Entry[], at: number): Promise<void> => put('copy', budget.budgetId, { budget, entries, at }, at);
export const loadCopy = (budgetId: string): Promise<Copy | null> => get<Copy>('copy', budgetId);
export const saveQueue = (budget: Budget, changes: Change[], at: number): Promise<void> => (changes.length ? put('queue', budget.budgetId, { budget, changes, at }, at) : store.boxes.delete('queue:' + budget.budgetId));
export const loadQueue = (budgetId: string): Promise<Queue | null> => get<Queue>('queue', budgetId);

/* Runs before anything is shown. It deletes old copies, but never waiting changes, because nobody else has them. */
export async function clean(now = Date.now()): Promise<void> {
  await store.boxes.where('kind').equals('copy').and((b) => now - b.at > WEEK || b.at - now > 864e5).delete();
  await store.trusts.where('pairId').above('').and((t) => t.expires <= now).delete();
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

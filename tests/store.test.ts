import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBudget, db, newId } from '../budget/core/db';
import { spend } from '../budget/core/rules';
import { TABLES, type Thing } from '../shared/protocol';
import { checked, emptyBase, type Base } from '../src/copy';
import type { Job } from '../src/jobs';
import { clean, clearAll, dropCopies, forget, loadCopy, loadQueue, saveCopy, saveQueue, savedBudgets, store, WEEK, type Budget, type TrustRow } from '../src/store';

/* What a trusted PC keeps. */

const budget: Budget = { budgetId: 'b1', name: 'Home', access: 'edit' };
const job = (note: string): Job => ({ save: { saveId: newId(), commands: [{ do: 'entry.add', id: 'e1', fields: spend({ date: '2026-12-01', note }, 'cash', [{ account: 'food', amount: 5 }]) }] }, out: [], sent: true, at: 1, stuck: null });
const text = async (): Promise<string> => (await store.boxes.toArray()).map((b) => JSON.stringify({ ...b, data: new TextDecoder('latin1').decode(b.data) })).join();

async function base(): Promise<Base> {
  if (!(await db.settings.count())) await createBudget({ name: 'Secret home', currency: 'INR' }, []);
  const out = emptyBase();
  for (const t of TABLES) for (const x of await db[t].toArray()) out[t].set(x.id, checked(t, x as unknown as Thing));
  return out;
}

/* Any record will do here. Only the number of trusted phones matters. */
const trust = (): Promise<unknown> => store.trusts.put({ pairId: 'p1', name: 'x', budgetId: 'b1', peerFingerprint: '', made: 1, used: 1, expires: Date.now() * 2, secret: null, certificate: null } as unknown as TrustRow);

beforeEach(async () => {
  await clearAll();
  await trust();
});

describe('what a trusted PC keeps', () => {
  it('keeps the copy and waiting changes encrypted, and gives them back the same', async () => {
    const b = await base();
    const jobs = [job('Secret note'), job('Another')];
    await saveCopy(budget, b, 1000);
    await saveQueue(budget, jobs, 2000);
    const raw = await text();
    expect(raw).not.toContain('Secret');
    expect(raw).not.toContain('Opening balances');
    expect(await loadCopy('b1')).toEqual({ budget, at: 1000, base: b });
    expect(await loadQueue('b1')).toEqual({ budget, at: 2000, jobs });
    const key = (await store.keys.get('local'))!.key;
    expect(key.extractable).toBe(false);
  });

  it('deletes a copy after 7 days but never waiting changes', async () => {
    const now = Date.now();
    await saveCopy(budget, await base(), now - WEEK + 1000);
    await saveQueue(budget, [job('x')], now - WEEK * 50);
    await clean(now);
    expect(await loadCopy('b1')).toBeTruthy();
    await clean(now + 2000);
    expect(await loadCopy('b1')).toBeNull();
    expect((await loadQueue('b1'))!.jobs.length).toBe(1);
    expect(await savedBudgets()).toEqual(['b1']);
  });

  it('does not trust a copy date in the future, or a copy that was changed', async () => {
    const now = Date.now();
    await saveCopy(budget, await base(), now + 10 * 864e5);
    await clean(now);
    expect(await loadCopy('b1')).toBeNull();
    /* Changing the date cannot make a copy last longer. */
    await saveCopy(budget, await base(), now - 1000);
    const box = (await store.boxes.get('copy:b1'))!;
    await store.boxes.put({ ...box, at: now });
    await expect(loadCopy('b1')).rejects.toThrow();
    await store.boxes.put(box);
    expect(await loadCopy('b1')).toBeTruthy();
    /* A missing key is a problem to report. It never means there are no waiting changes. */
    await saveQueue(budget, [job('x')], now);
    await store.keys.clear();
    await expect(loadQueue('b1')).rejects.toThrow();
  });

  it('deletes the copy but not waiting changes when no phone trusts this PC', async () => {
    const now = Date.now();
    await saveCopy(budget, await base(), now);
    await saveQueue(budget, [job('x')], now);
    await dropCopies();
    expect(await loadCopy('b1')).toBeTruthy();
    await store.trusts.clear();
    await clean(now);
    expect(await loadCopy('b1')).toBeNull();
    expect((await loadQueue('b1'))!.jobs.length).toBe(1);
  });

  it('removes an empty list, one budget, or everything', async () => {
    const other = { ...budget, budgetId: 'b2' };
    await saveQueue(budget, [job('x')], 1);
    await saveQueue(budget, [], 1);
    expect(await savedBudgets()).toEqual([]);
    await saveCopy(budget, await base(), 1);
    await saveCopy(other, await base(), 1);
    await forget('b1');
    expect(await savedBudgets()).toEqual(['b2']);
    await clearAll();
    expect(await Promise.all([store.boxes.count(), store.keys.count(), store.trusts.count()])).toEqual([0, 0, 0]);
  });
});

import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { isSave, type Entry, type EntryFields, type SaveRequest } from '../shared/protocol';
import { addChange, drop, markSent, nextToSend, NO_REV, onConflict, onRefused, onSaved, toRequest, tryAgain, useMine, withChanges, type Change } from '../src/queue';
import { clean, clearAll, loadCopy, loadQueue, saveCopy, saveQueue, store, WEEK, type Budget } from '../src/store';

const f = (paise: number): EntryFields => ({ date: '2026-11-30', from: 'cash', to: 'groceries', paise, note: '' });
const entry = (id: string, rev: string, paise: number, deleted = false): Entry => ({ ...f(paise), id, rev, deleted });
const R = (n: number): string => n.toString(16).padStart(16, '0');

describe('waiting changes', () => {
  it('join only when nothing has been sent', () => {
    let q = addChange([], { op: 'add', id: 'a', fields: f(1) });
    q = addChange(q, { op: 'edit', id: 'a', fields: f(2), rev: '' });
    expect(q).toHaveLength(1);
    expect([q[0]!.op, q[0]!.fields!.paise]).toEqual(['add', 2]);
    expect(addChange(q, { op: 'delete', id: 'a', rev: '' })).toEqual([]);
    let e = addChange([], { op: 'edit', id: 'b', fields: f(3), rev: R(1) });
    e = addChange(e, { op: 'delete', id: 'b', rev: R(1) });
    expect(toRequest(e[0]!)).toEqual({ op: 'delete', saveId: e[0]!.saveId, id: 'b', baseRev: R(1) });
    expect(() => addChange(e, { op: 'edit', id: 'b', fields: f(9), rev: R(1) })).toThrow();
  });

  it('never change something that may have reached the phone', () => {
    let q = addChange([], { op: 'add', id: 'a', fields: f(1) });
    const first = q[0]!.saveId;
    q = markSent(q, first);
    q = addChange(q, { op: 'edit', id: 'a', fields: f(2), rev: '' });
    q = addChange(q, { op: 'edit', id: 'a', fields: f(3), rev: '' });
    expect(q.map((c) => [c.fields!.paise, c.after])).toEqual([[1, null], [3, first]]);
    expect(nextToSend(q)!.saveId).toBe(first);
    q = onSaved(q, first, R(7));
    expect(toRequest(q[0]!)).toEqual({ op: 'edit', saveId: q[0]!.saveId, id: 'a', baseRev: R(7), fields: f(3) });
  });

  it('always send a valid version, even if none is known', () => {
    const q = addChange([], { op: 'edit', id: 'a', fields: f(1), rev: '' });
    expect(isSave(toRequest(q[0]!))).toBe(true);
    expect(q[0]!.baseRev).toBe(NO_REV);
  });

  it('show both versions, then use the one chosen', () => {
    const phone = entry('a', R(5), 99);
    let q = markSent(addChange([], { op: 'edit', id: 'a', fields: f(1), rev: R(1) }), '');
    q = markSent(q, q[0]!.saveId);
    const sent = q[0]!.saveId;
    q = addChange(q, { op: 'edit', id: 'a', fields: f(2), rev: R(1) });
    q = onConflict(q, sent, phone);
    expect(q).toHaveLength(1);
    expect([q[0]!.fields!.paise, q[0]!.conflict!.current, nextToSend(q)]).toEqual([2, phone, null]);
    expect(q[0]!.saveId).not.toBe(sent);
    expect(() => addChange(q, { op: 'delete', id: 'a', rev: R(5) })).toThrow();
    expect(drop(q, q[0]!.saveId)).toEqual([]);
    expect(toRequest(useMine(q, q[0]!.saveId)[0]!)).toMatchObject({ op: 'edit', id: 'a', baseRev: R(5), fields: f(2) });
    for (const gone of [null, entry('a', R(6), 99, true)]) {
      const g = useMine(q.map((c) => ({ ...c, conflict: { current: gone } })), q[0]!.saveId)[0]!;
      expect([g.op, g.baseRev]).toEqual(['add', null]);
      expect(g.id).not.toBe('a');
    }
  });

  it('do nothing if both sides deleted it', () => {
    let q = addChange([], { op: 'delete', id: 'a', rev: R(1) });
    q = markSent(q, q[0]!.saveId);
    expect(onConflict(q, q[0]!.saveId, entry('a', R(2), 1, true))).toEqual([]);
    const still = onConflict(q, q[0]!.saveId, entry('a', R(2), 1));
    expect(toRequest(useMine(still, still[0]!.saveId)[0]!)).toMatchObject({ op: 'delete', baseRev: R(2) });
  });

  it('keep refused changes until the person decides', () => {
    let q = markSent(addChange([], { op: 'add', id: 'a', fields: f(1) }), '');
    q = markSent(q, q[0]!.saveId);
    const id = q[0]!.saveId;
    const failed = onRefused(q, id, 'failed');
    expect([failed[0]!.saveId, nextToSend(failed)]).toEqual([id, null]);
    expect(nextToSend(tryAgain(failed, id))!.saveId).toBe(id);
    const view = onRefused(addChange(q, { op: 'edit', id: 'a', fields: f(2), rev: '' }), id, 'view-only');
    expect(view.map((c) => [c.op, c.fields!.paise, c.problem])).toEqual([['add', 2, 'view-only']]);
    expect(view[0]!.saveId).not.toBe(id);
    const blocked = addChange([], { op: 'add', id: 'z', fields: f(1) });
    expect(nextToSend([...failed, ...blocked])!.id).toBe('z');
  });

  it('show the phone\'s entries with changes on top', () => {
    const base = new Map([['a', entry('a', R(1), 10)], ['b', entry('b', R(2), 20)]]);
    let q = addChange([], { op: 'edit', id: 'a', fields: f(11), rev: R(1) });
    q = addChange(q, { op: 'delete', id: 'b', rev: R(2) });
    q = addChange(q, { op: 'add', id: 'c', fields: f(30) });
    const v = withChanges(base, q);
    expect([v.get('a')!.paise, v.get('a')!.waiting, v.get('b')!.deleted, v.get('c')!.paise]).toEqual([11, true, true, 30]);
    expect(base.get('a')!.paise).toBe(10);
  });
});

/* A stand-in phone that follows the same rules, with lost messages and changes made on the phone. */
describe('random test', () => {
  it('never saves twice, never loses a change and never silently replaces a phone change', () => {
    let x = 12345;
    const rnd = (n: number): number => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0), Math.floor((x / 4294967296) * n));
    let revs = 0;
    for (let round = 0; round < 400; round++) {
      const phone = new Map<string, Entry>();
      const log = new Map<string, { body: string; rev: string }>();
      const applied: string[] = [];
      let q: Change[] = [];
      let base = new Map<string, Entry>();
      const save = (s: SaveRequest) => {
        const body = JSON.stringify(s);
        const done = log.get(s.saveId);
        const now = phone.get(s.id) ?? null;
        if (done) {
          expect(done.body).toBe(body);
          return { ok: true as const, rev: done.rev, entry: now! };
        }
        if (s.op === 'add' ? now : !now || now.deleted || now.rev !== s.baseRev) return { ok: false as const, now };
        const rev = R(++revs);
        const e: Entry = s.op === 'delete' ? { ...now!, deleted: true, rev } : { ...s.fields, id: s.id, deleted: false, rev };
        phone.set(s.id, e);
        log.set(s.saveId, { body, rev });
        applied.push(s.saveId);
        return { ok: true as const, rev, entry: e };
      };
      const step = (safe: boolean): void => {
        const c = nextToSend(q);
        if (!c) return;
        q = markSent(q, c.saveId);
        const req = toRequest(q.find((k) => k.saveId === c.saveId)!);
        if (!safe && rnd(4) === 0) return; /* the message was lost on the way */
        const before = phone.get(req.id);
        const r = save(req);
        if (!safe && rnd(3) === 0) return; /* the reply was lost, but the phone may have saved it */
        if (r.ok) {
          base.set(r.entry.id, r.entry);
          q = onSaved(q, c.saveId, r.rev);
        } else {
          expect(phone.get(req.id)).toBe(before);
          q = onConflict(q, c.saveId, r.now);
        }
      };
      for (let i = 0; i < 25; i++) {
        const shown = [...withChanges(base, q).values()].filter((e) => !e.deleted && !e.stuck);
        const pick = shown[rnd(shown.length || 1)];
        const what = rnd(10);
        if (what < 3 || !pick) q = addChange(q, { op: 'add', id: `e${round}-${i}`, fields: f(1 + rnd(1000)) });
        else if (what < 6) q = addChange(q, { op: 'edit', id: pick.id, fields: f(1 + rnd(1000)), rev: pick.rev });
        else if (what === 6) q = addChange(q, { op: 'delete', id: pick.id, rev: pick.rev });
        else if (what === 7) {
          const on = [...phone.values()].filter((e) => !e.deleted);
          const p = on[rnd(on.length || 1)];
          if (p) phone.set(p.id, { ...p, rev: R(++revs), paise: 5_000_000 + rnd(1000) });
        } else step(false);
        if (rnd(6) === 0) base = new Map(phone);
        const stuck = q.find((c) => c.conflict);
        if (stuck && rnd(2)) q = rnd(2) ? useMine(q, stuck.saveId) : drop(q, stuck.saveId);
        expect(new Set(q.map((c) => c.saveId)).size).toBe(q.length);
        for (const c of q) if (c.after) expect(q.some((k) => k.saveId === c.after)).toBe(true);
      }
      for (let n = 0; n < 200 && q.length; n++) {
        step(true);
        const stuck = q.find((c) => c.conflict);
        if (stuck) q = useMine(q, stuck.saveId);
      }
      expect(q).toEqual([]);
      expect(new Set(applied).size).toBe(applied.length);
    }
  });
});

describe('what a trusted PC keeps', () => {
  const budget: Budget = { budgetId: 'b1', name: 'Test', access: 'edit', accounts: [] };
  it('is encrypted, and old copies go but waiting changes stay', async () => {
    const now = Date.now();
    const q = addChange([], { op: 'add', id: 'a', fields: { ...f(1), note: 'SECRET-NOTE' } });
    await saveQueue(budget, q, now - 30 * 864e5);
    await saveCopy(budget, [{ ...entry('a', R(1), 5), note: 'SECRET-NOTE' }], now - WEEK + 60_000);
    const raw = await store.boxes.toArray();
    for (const b of raw) expect(new TextDecoder().decode(b.data)).not.toContain('SECRET');
    expect((await store.keys.get('local'))!.key.extractable).toBe(false);
    await clean(now);
    expect((await loadCopy('b1'))!.entries[0]!.note).toBe('SECRET-NOTE');
    await clean(now + 120_000);
    expect(await loadCopy('b1')).toBeNull();
    expect((await loadQueue('b1'))!.changes).toEqual(q);
    await store.boxes.update('queue:b1', { at: now });
    await expect(loadQueue('b1')).rejects.toThrow();
    await saveQueue(budget, [], now);
    expect(await store.boxes.count()).toBe(0);
    await clearAll();
    expect(await store.keys.count()).toBe(0);
  });
});

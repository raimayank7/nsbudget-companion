import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import type { Command, ItemKind, Save } from '../budget/core/db';
import type { AccountFields, AccountType } from '../budget/core/model';
import { TABLES, type ChangedItem, type TableName, type Thing } from '../shared/protocol';

/* A phone and a computer, each with its own database, change the same budget in many different orders. */

const separate = (): void => {
  vi.resetModules();
  Dexie.dependencies = { indexedDB: new IDBFactory(), IDBKeyRange } as unknown as typeof Dexie.dependencies;
};
type Db = typeof import('../budget/core/db');

async function pair() {
  separate();
  const phone: Db = await import('../budget/core/db');
  const { spend } = await import('../budget/core/rules');
  separate();
  const pc: Db = await import('../budget/core/db');
  const { Copy, emptyBase, checked, BadCopy } = await import('../src/copy');
  const jobs = await import('../src/jobs');
  expect(phone.db).not.toBe(pc.db);

  const account = (name: string, type: AccountType): AccountFields => ({ name, type, currency: 'INR', from: '', locked: false, hidden: false, note: '' });
  const add = (id: string, name: string, type: AccountType): Command => ({ do: 'account.add', id, fields: account(name, type) });
  expect((await phone.createBudget({ name: 'Home', currency: 'INR' }, [add('cash', 'Cash', 'cash'), add('bank', 'Bank', 'bank'), add('food', 'Food', 'expense'), add('rent', 'Rent', 'expense')])).ok).toBe(true);

  const KIND: Record<ItemKind, TableName> = { settings: 'settings', account: 'accounts', value: 'values', extra: 'extras', entry: 'entries' };
  const read = async (items: [ItemKind, string][]): Promise<ChangedItem[]> => {
    const out: ChangedItem[] = [];
    for (const [kind, id] of items) out.push([KIND[kind], id, ((await (phone.db[KIND[kind]] as { get(x: string): Promise<unknown> }).get(id)) as Thing | undefined) ?? null]);
    return out;
  };
  const w = {
    phone, pc, jobs, spend, account, add, Copy, emptyBase, checked, BadCopy, read,
    list: [] as import('../src/jobs').Job[],
    copy: null as unknown as InstanceType<typeof Copy>,
    changed: [] as ChangedItem[][],
    /* Loads the whole budget from the phone. */
    load: async () => {
      const base = emptyBase();
      for (const t of TABLES) for (const x of await phone.db[t].toArray()) base[t].set(x.id, checked(t, x as unknown as Thing));
      w.changed = [];
      await w.copy.load(base);
    },
    /* The computer sends one save. "lost" means the phone makes it, but its answer never arrives. */
    send: async (lost = false) => {
      const j = jobs.ready(w.list)[0];
      if (!j) return;
      const id = jobs.idOf(j);
      w.list = jobs.markSent(w.list, id);
      const r = await phone.saveAll(j.save);
      const touched: [ItemKind, string][] = 'undo' in j.save ? (await phone.db.history.where('batch').equals(j.save.undo).toArray()).map((h) => [h.item, h.id]) : j.save.commands.map((c) => [c.do.split('.')[0] as ItemKind, c.id]);
      const items = await read(touched);
      if (lost) return;
      if (r.ok) {
        w.copy.finished(id);
        w.list = jobs.done(w.list, id);
      } else w.list = jobs.refuse(w.list, id, { why: r.why, text: r.text, phone: items });
      await w.flush();
      await w.copy.change(items);
    },
    flush: async () => {
      const all = w.changed;
      w.changed = [];
      for (const items of all) await w.copy.change(items);
    },
  };
  w.copy = new Copy(() => jobs.ready(w.list));
  pc.onSave((c) => {
    if (c === 'all') return;
    const j = { save: c.save, out: c.items.map(([k, id], i) => ({ table: KIND[k], id, after: c.revs[i]![1] })), sent: false, at: 0, stuck: null };
    w.list = [...w.list, j];
    w.copy.added(j);
  });
  await w.load();
  return w;
}
type World = Awaited<ReturnType<typeof pair>>;

const look = async (d: Db): Promise<string> => {
  const out: Record<string, unknown> = {};
  for (const t of TABLES) out[t] = (await d.db[t].toArray()).map((x) => ({ ...x, trashedAt: 'trashedAt' in x && x.trashedAt ? 'yes' : null })).sort((a, b) => (a.id < b.id ? -1 : 1));
  out.totals = (await d.db.totals.toArray()).sort((a, b) => (a.key < b.key ? -1 : 1));
  return JSON.stringify(out);
};
const same = async (w: World): Promise<void> => expect(JSON.parse(await look(w.pc))).toEqual(JSON.parse(await look(w.phone)));
const entry = (w: World, d: Db, id: string, amount: number, to = 'food', from = 'cash'): Promise<{ ok: boolean }> => d.apply(d.newId(), [{ do: 'entry.add', id, fields: w.spend({ date: '2026-12-01' }, from, [{ account: to, amount }]) }]);

describe('the temporary copy', () => {
  it('starts the same as the phone, and no history or device data is copied', async () => {
    const w = await pair();
    await same(w);
    expect(await w.pc.db.history.count()).toBe(0);
    expect(await w.pc.db.saves.count()).toBe(0);
  });

  it('gives an offline save, and saves behind it, the same versions as the phone', async () => {
    const w = await pair();
    await entry(w, w.pc, 'e1', 500);
    for (const amount of [600, 700, 800]) {
      const e = (await w.pc.db.entries.get('e1'))!;
      expect((await w.pc.apply(w.pc.newId(), [{ do: 'entry.edit', id: 'e1', rev: e.rev, fields: w.spend({ date: '2026-12-02' }, 'bank', [{ account: 'rent', amount }]) }])).ok).toBe(true);
    }
    expect(w.list.length).toBe(4);
    expect(await w.phone.db.entries.count()).toBe(0);
    for (let i = 0; i < 4; i++) await w.send();
    expect(w.list).toEqual([]);
    await same(w);
  });

  it('never makes a change twice if the phone saved it but its answer was lost', async () => {
    const w = await pair();
    await entry(w, w.pc, 'e1', 500);
    await w.send(true);
    await w.load();
    expect((await w.pc.db.entries.get('e1'))!.lines.some((l) => l.value === 500)).toBe(true);
    await same(w);
    await w.send();
    expect(w.list).toEqual([]);
    expect(await w.phone.db.entries.count()).toBe(1);
    await same(w);
  });

  it('can undo a change before and after the phone has saved it', async () => {
    const w = await pair();
    await entry(w, w.pc, 'e1', 500);
    const first = w.jobs.idOf(w.list[0]!);
    expect((await w.pc.undo(first)).ok).toBe(true);
    expect(w.list.length).toBe(2);
    await w.send();
    await w.send();
    expect((await w.phone.db.entries.get('e1'))!.state).toBe('trash');
    await same(w);
    await entry(w, w.pc, 'e2', 900);
    const second = w.jobs.idOf(w.list[0]!);
    await w.send();
    await w.copy.change(await w.read([['account', 'cash']]));
    expect((await w.pc.undo(second)).ok).toBe(true);
    await w.send();
    expect((await w.phone.db.entries.get('e2'))!.state).toBe('trash');
    await same(w);
  });

  it('leaves out a refused change and everything behind it, then lets the person choose', async () => {
    for (const choice of ['phone', 'mine'] as const) {
      const w = await pair();
      await entry(w, w.phone, 'e1', 100);
      await w.load();
      for (const amount of [200, 300]) {
        const e = (await w.pc.db.entries.get('e1'))!;
        await w.pc.apply(w.pc.newId(), [{ do: 'entry.edit', id: 'e1', rev: e.rev, fields: w.spend({ date: '2026-12-01', note: 'PC' }, 'cash', [{ account: 'food', amount }]) }]);
      }
      await entry(w, w.pc, 'other', 50);
      const p = (await w.phone.db.entries.get('e1'))!;
      await w.phone.apply(w.phone.newId(), [{ do: 'entry.edit', id: 'e1', rev: p.rev, fields: w.spend({ date: '2026-12-01', note: 'phone' }, 'cash', [{ account: 'food', amount: 999 }]) }]);
      await w.send();
      const stuck = w.list.find((j) => j.stuck)!;
      expect(stuck.stuck!.why).toBe('changed');
      expect((await w.pc.db.entries.get('e1'))!.note).toBe('phone');
      expect(await w.pc.db.entries.get('other')).toBeTruthy();
      /* A different change is still sent. */
      await w.send();
      expect(w.list.length).toBe(2);
      w.list = choice === 'phone' ? w.jobs.drop(w.list, w.jobs.idOf(stuck)) : await w.jobs.useMine(w.list, w.jobs.idOf(stuck));
      await w.copy.change([]);
      expect((await w.pc.db.entries.get('e1'))!.lines.find((l) => l.value > 0)!.value).toBe(choice === 'phone' ? 999 : 300);
      await w.send();
      await w.send();
      expect(w.list).toEqual([]);
      expect((await w.phone.db.entries.get('e1'))!.lines.find((l) => l.value > 0)!.value).toBe(choice === 'phone' ? 999 : 300);
      await same(w);
    }
  });

  it('keeps both versions if the phone moved the entry to Trash', async () => {
    const w = await pair();
    await entry(w, w.phone, 'e1', 100);
    await w.load();
    const e = (await w.pc.db.entries.get('e1'))!;
    await w.pc.apply(w.pc.newId(), [{ do: 'entry.edit', id: 'e1', rev: e.rev, fields: w.spend({ date: '2026-12-01' }, 'cash', [{ account: 'food', amount: 777 }]) }]);
    await w.phone.apply(w.phone.newId(), [{ do: 'entry.trash', id: 'e1', rev: e.rev }]);
    await w.send();
    const j = w.list[0]!;
    expect(w.jobs.addsCopy(j)).toBe(true);
    w.list = await w.jobs.useMine(w.list, w.jobs.idOf(j));
    await w.copy.change([]);
    await w.send();
    expect(w.list).toEqual([]);
    expect((await w.phone.db.entries.toArray()).map((x) => x.state).sort()).toEqual(['live', 'trash']);
    await same(w);
  });

  it('leaves out a save that no longer fits, and still sends it so the phone can answer', async () => {
    const w = await pair();
    await w.pc.apply(w.pc.newId(), [w.add('new', 'New place', 'expense')]);
    await entry(w, w.pc, 'e1', 100, 'rent');
    const rent = (await w.phone.db.accounts.get('rent'))!;
    expect((await w.phone.apply(w.phone.newId(), [{ do: 'account.trash', id: 'rent', rev: rent.rev }])).ok).toBe(true);
    await w.copy.change(await w.read([['account', 'rent']]));
    expect(await w.pc.db.entries.get('e1')).toBeUndefined();
    expect(await w.pc.db.accounts.get('new')).toBeTruthy();
    await w.send();
    await w.send();
    expect(w.list.map((j) => j.stuck?.why)).toEqual(['rule']);
    w.list = w.jobs.drop(w.list, w.jobs.idOf(w.list[0]!));
    await w.copy.change([]);
    await same(w);
  });

  it('works out every total again if the phone changes when months start', async () => {
    const w = await pair();
    await entry(w, w.phone, 'e1', 100);
    await w.load();
    await entry(w, w.pc, 'e2', 250);
    const s = (await w.phone.db.settings.get('settings'))!;
    expect((await w.phone.apply(w.phone.newId(), [{ do: 'settings.edit', id: 'settings', rev: s.rev, fields: { name: 'Home', currency: 'INR', monthStart: 25 } }])).ok).toBe(true);
    await w.copy.change(await w.read([['settings', 'settings']]));
    expect((await w.pc.checkTotals()).wrong).toBe(0);
    expect(await w.pc.db.entries.get('e2')).toBeTruthy();
    await w.send();
    await same(w);
  });

  it('refuses anything from the phone that does not fit the budget rules', async () => {
    const w = await pair();
    const before = await look(w.pc);
    expect(() => w.checked('entries', { id: 'x' })).toThrow(w.BadCopy);
    await entry(w, w.phone, 'e1', 100);
    const good = (await w.phone.db.entries.get('e1'))! as unknown as Thing;
    await expect(w.copy.change([['entries', 'e1', { ...good, accounts: ['cash'] }]])).rejects.toThrow(w.BadCopy);
    await expect(w.copy.change([['entries', 'e1', { ...good, accounts: ['food', 'gone'], lines: [{ account: 'food', amount: 100, value: 100 }, { account: 'gone', amount: -100, value: -100 }] }]])).rejects.toThrow(w.BadCopy);
    await w.copy.change([]);
    expect(w.copy.base.entries.size).toBe(0);
    await expect(w.copy.change([['settings', 'settings', null]])).rejects.toThrow(w.BadCopy);
    await expect(w.copy.load(w.emptyBase())).rejects.toThrow(w.BadCopy);
    expect(await look(w.pc)).toBe(before);
  });

  it('keeps a change made while new items arrive', async () => {
    const w = await pair();
    for (let round = 0; round < 25; round++) {
      await entry(w, w.phone, 'p' + round, 10 + round);
      const items = await w.read([['entry', 'p' + round]]);
      const work = [w.copy.change(items), entry(w, w.pc, 'a' + round, 100), w.copy.change([]), entry(w, w.pc, 'b' + round, 200)];
      await Promise.all(work);
      expect(await w.pc.db.entries.get('a' + round)).toBeTruthy();
      expect(await w.pc.db.entries.get('b' + round)).toBeTruthy();
    }
    expect(w.list.length).toBe(50);
    expect((await w.pc.checkTotals()).wrong).toBe(0);
    while (w.list.length) await w.send();
    await same(w);
  }, 60_000);

  it('always ends the same as the phone after hundreds of random changes', async () => {
    let sent = 0;
    let clashes = 0;
    let lost = 0;
    for (let seed = 1; seed <= 6; seed++) {
      let n = seed * 7919;
      const random = (max: number): number => {
        n = (Math.imul(n, 1103515245) + 12345) >>> 0;
        return Math.floor((n / 2 ** 32) * max);
      };
      const w = await pair();
      let next = 0;
      const change = async (d: Db): Promise<Save | null> => {
        const all = await d.db.entries.toArray();
        const e = all.length ? all[random(all.length)]! : null;
        const what = random(10);
        const fields = w.spend({ date: `2026-${10 + random(3)}-${10 + random(18)}`, note: 'n' + random(99) }, ['cash', 'bank'][random(2)]!, [{ account: ['food', 'rent'][random(2)]!, amount: 1 + random(9999) }]);
        const id = `s${seed}-${next++}`;
        const save: Save = !e || what < 4 ? { saveId: id, commands: [{ do: 'entry.add', id: 'e' + id, fields }] }
          : e.state === 'trash' ? { saveId: id, commands: [{ do: 'entry.restore', id: e.id, rev: e.rev }] }
            : what < 8 ? { saveId: id, commands: [{ do: 'entry.edit', id: e.id, rev: e.rev, fields }] }
              : { saveId: id, commands: [{ do: 'entry.trash', id: e.id, rev: e.rev }] };
        return (await d.saveAll(save)).ok ? save : null;
      };
      for (let step = 0; step < 110; step++) {
        const what = random(12);
        if (what < 5) await change(w.pc);
        else if (what < 7) {
          const save = await change(w.phone);
          /* Sometimes the news arrives later. */
          if (save && 'commands' in save) {
            w.changed.push(await w.read(save.commands.map((c) => ['entry', c.id])));
            if (random(2)) await w.flush();
          }
        } else if (what < 10) {
          await w.send();
          sent++;
        } else if (what === 10) {
          await w.send(true);
          lost++;
          await w.load();
        } else {
          const j = w.list.find((x) => x.stuck);
          if (j) {
            clashes++;
            const id = w.jobs.idOf(j);
            w.list = random(2) && w.jobs.canUseMine(j) ? await w.jobs.useMine(w.list, id) : w.jobs.drop(w.list, id);
            await w.copy.change([]);
          } else if (w.list.length && random(2)) await w.pc.undo(w.jobs.idOf(w.list[random(w.list.length)]!));
        }
        expect((await w.pc.checkTotals()).wrong).toBe(0);
      }
      await w.load();
      for (let i = 0; w.list.length && i < 500; i++) {
        const j = w.list.find((x) => x.stuck);
        if (j) {
          w.list = w.jobs.drop(w.list, w.jobs.idOf(j));
          await w.copy.change([]);
        } else await w.send();
      }
      expect(w.list).toEqual([]);
      await same(w);
      expect((await w.phone.checkTotals()).wrong).toBe(0);
    }
    expect(sent).toBeGreaterThan(50);
    expect(clashes).toBeGreaterThan(3);
    expect(lost).toBeGreaterThan(10);
  }, 120_000);
});

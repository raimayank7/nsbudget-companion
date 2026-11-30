/* Changes that wait until the phone has saved them. These are plain functions, so every case can be tested.

   A change that may have reached the phone ("sent") is never edited, because the phone could already have saved it.
   A later change to the same entry waits behind it ("after") until the phone answers. */
import { newId, REV, type Entry, type EntryFields, type RefusedWhy, type SaveRequest } from '../shared/protocol';

export type Change = {
  saveId: string; id: string; op: 'add' | 'edit' | 'delete'; fields: EntryFields | null;
  baseRev: string | null; after: string | null; sent: boolean; at: number;
  conflict: { current: Entry | null } | null; problem: RefusedWhy | null;
};

export type NewChange =
  | { op: 'add'; id: string; fields: EntryFields }
  | { op: 'edit'; id: string; fields: EntryFields; rev: string }
  | { op: 'delete'; id: string; rev: string };

/* Matches no version, so the phone shows both versions instead of replacing one. */
export const NO_REV = '0'.repeat(16);

export function addChange(list: Change[], c: NewChange, at = Date.now()): Change[] {
  const last = list.findLast((x) => x.id === c.id);
  if (last?.conflict || last?.problem) throw new Error('Sort out the waiting change first.');
  if (last?.op === 'delete') throw new Error('This entry is waiting to be deleted.');
  if (last && !last.sent && !last.after) {
    if (c.op === 'delete' && last.op === 'add') return list.filter((x) => x !== last);
    const merged: Change = c.op === 'delete' ? { ...last, op: 'delete', fields: null, at } : { ...last, fields: c.fields, at };
    return list.map((x) => (x === last ? merged : x));
  }
  if (last && !last.sent) {
    const merged: Change = c.op === 'delete' ? { ...last, op: 'delete', fields: null, at } : { ...last, fields: c.fields, at };
    return list.map((x) => (x === last ? merged : x));
  }
  return [...list, {
    saveId: newId(), id: c.id, op: c.op, fields: c.op === 'delete' ? null : c.fields,
    baseRev: last || c.op === 'add' ? null : REV.test(c.rev) ? c.rev : NO_REV, after: last?.saveId ?? null, sent: false, at, conflict: null, problem: null,
  }];
}

/* The next change to send. Sent changes without an answer are sent again with the same save ID. */
export const nextToSend = (list: Change[]): Change | null => list.find((c) => !c.after && !c.conflict && !c.problem) ?? null;

export const markSent = (list: Change[], saveId: string): Change[] => list.map((c) => (c.saveId === saveId ? { ...c, sent: true } : c));

export function toRequest(c: Change): SaveRequest {
  if (c.op === 'add') return { op: 'add', saveId: c.saveId, id: c.id, fields: c.fields! };
  if (c.op === 'edit') return { op: 'edit', saveId: c.saveId, id: c.id, baseRev: c.baseRev!, fields: c.fields! };
  return { op: 'delete', saveId: c.saveId, id: c.id, baseRev: c.baseRev! };
}

/* rev is the version this save made, so a change that was behind it cannot replace a newer change made on the phone. */
export function onSaved(list: Change[], saveId: string, rev: string): Change[] {
  return list.filter((c) => c.saveId !== saveId).map((c) => (c.after === saveId ? { ...c, after: null, baseRev: rev } : c));
}

/* Joins a change and everything waiting behind it. None of them was saved, so the result gets a new save ID. */
function joined(list: Change[], saveId: string): { rest: Change[]; one: Change | null } {
  const first = list.find((c) => c.saveId === saveId);
  if (!first) return { rest: list, one: null };
  const chain = [first];
  for (let next = list.find((c) => c.after === saveId); next; next = list.find((c) => c.after === chain.at(-1)!.saveId)) chain.push(next);
  const last = chain.at(-1)!;
  const op = last.op === 'delete' ? 'delete' : first.op;
  return {
    rest: list.filter((c) => !chain.includes(c)),
    one: op === 'delete' && first.op === 'add' ? null : { ...last, op, saveId: newId(), baseRev: first.baseRev, after: null, sent: false },
  };
}

export function onConflict(list: Change[], saveId: string, current: Entry | null): Change[] {
  const { rest, one } = joined(list, saveId);
  if (!one || (one.op === 'delete' && (!current || current.deleted))) return rest;
  return [...rest, { ...one, conflict: { current } }];
}

export function onRefused(list: Change[], saveId: string, why: RefusedWhy): Change[] {
  /* "failed" and "not-ready" may be temporary, so keep the same save ID for trying again. */
  if (why === 'failed' || why === 'not-ready') return list.map((c) => (c.saveId === saveId ? { ...c, problem: why } : c));
  const { rest, one } = joined(list, saveId);
  return one ? [...rest, { ...one, problem: why }] : rest;
}

export const tryAgain = (list: Change[], saveId: string): Change[] => list.map((c) => (c.saveId === saveId ? { ...c, problem: null } : c));

/* Removes a change and everything waiting behind it. */
export const drop = (list: Change[], saveId: string): Change[] => joined(list, saveId).rest;

export function useMine(list: Change[], saveId: string): Change[] {
  return list.map((c): Change => {
    if (c.saveId !== saveId || !c.conflict) return c;
    const now = c.conflict.current;
    const clean = { ...c, conflict: null, sent: false, after: null, saveId: newId() };
    if (c.op === 'delete') return { ...clean, baseRev: now!.rev };
    /* The phone's entry is gone, so this is added as a new entry. */
    if (!now || now.deleted) return { ...clean, op: 'add', id: newId(), baseRev: null };
    return { ...clean, op: 'edit', baseRev: now.rev };
  });
}

export type Shown = Entry & { waiting: boolean; stuck: boolean };

/* The phone's entries with the waiting changes on top. */
export function withChanges(base: Map<string, Entry>, list: Change[]): Map<string, Shown> {
  const out = new Map<string, Shown>();
  for (const e of base.values()) out.set(e.id, { ...e, waiting: false, stuck: false });
  for (const c of list) {
    const old = out.get(c.id);
    const stuck = !!c.conflict || !!c.problem;
    if (c.op === 'delete') {
      if (old) out.set(c.id, { ...old, deleted: true, waiting: true, stuck });
    } else {
      out.set(c.id, { ...c.fields!, id: c.id, rev: old?.rev ?? '', deleted: false, waiting: true, stuck });
    }
  }
  return out;
}

/* Saves that wait until the phone has made them too. These are plain functions, so every case can be tested.

   Each save keeps its save ID, so sending it again never makes a change twice. A save's version IDs come from its save ID.
   They are the same on both devices, so a later save can wait behind an earlier one. */
import { newId, prepare, revAt, type Command, type Save } from '../budget/core/db';
import type { ChangedItem, RefusedWhy, SaveRequest, TableName, Thing } from '../shared/protocol';

/* after is the item's version made by this save. */
export type Out = { table: TableName; id: string; after: string | null };
/* phone has the items as they were on the phone when it answered. null if they were not sent. */
export type Stuck = { why: RefusedWhy; text: string; phone: ChangedItem[] | null };
export type Job = { save: Save; out: Out[]; sent: boolean; at: number; stuck: Stuck | null };

export const idOf = (j: Job): string => j.save.saveId;
export const toRequest = (j: Job): SaveRequest => ('undo' in j.save ? j.save : { saveId: j.save.saveId, commands: j.save.commands as unknown as Thing[] });
export const isClash = (j: Job): boolean => j.stuck?.why === 'changed' || j.stuck?.why === 'missing';

/* A later save needs an earlier one if it changes the same item, uses something the earlier save added, or undoes it. */
function needs(later: Job, earlier: Job): boolean {
  if ('undo' in later.save && later.save.undo === idOf(earlier)) return true;
  if (later.out.some((x) => earlier.out.some((y) => x.id === y.id && x.table === y.table))) return true;
  if ('undo' in earlier.save || 'undo' in later.save) return false;
  const text = JSON.stringify(later.save.commands);
  /* A bill date is written as "bill ID:date". */
  return earlier.save.commands.some((c) => c.do.endsWith('.add') && (text.includes(`"${c.id}"`) || text.includes(`"${c.id}:`)));
}

/* The save IDs waiting behind this one, including saves behind those. */
export function behind(list: Job[], saveId: string): string[] {
  const at = list.findIndex((j) => idOf(j) === saveId);
  if (at < 0) return [];
  const chain = [list[at]!];
  for (const j of list.slice(at + 1)) if (chain.some((x) => needs(j, x))) chain.push(j);
  return chain.slice(1).map(idOf);
}

/* Saves that can be shown and sent now, in order. Stuck saves and everything behind them are left out. */
export function ready(list: Job[]): Job[] {
  const held = new Set(list.filter((j) => j.stuck).flatMap((j) => [idOf(j), ...behind(list, idOf(j))]));
  return list.filter((j) => !held.has(idOf(j)));
}

export const markSent = (list: Job[], saveId: string): Job[] => list.map((j) => (idOf(j) === saveId ? { ...j, sent: true } : j));
export const done = (list: Job[], saveId: string): Job[] => list.filter((j) => idOf(j) !== saveId);
export const refuse = (list: Job[], saveId: string, stuck: Stuck): Job[] => list.map((j) => (idOf(j) === saveId ? { ...j, stuck } : j));

/* Keeps the phone's version. It removes this save and everything waiting behind it. */
export function drop(list: Job[], saveId: string): Job[] {
  const gone = new Set([saveId, ...behind(list, saveId)]);
  return list.filter((j) => !gone.has(idOf(j)));
}

export const tryAgain = (list: Job[], saveId: string): Job[] => list.map((j) => (idOf(j) === saveId && !isClash(j) ? { ...j, stuck: null } : j));

/* Works out this save again from the phone's newest items. null means only the phone's version can be kept. */
function again(j: Job): { commands: Command[]; ids: [string, string][] } | null {
  if ('undo' in j.save || !isClash(j) || !j.stuck!.phone) return null;
  const phone = new Map(j.stuck!.phone.map(([, id, x]) => [id, x]));
  const ids: [string, string][] = [];
  const commands: Command[] = [];
  const all = j.save.commands;
  for (const c of all) {
    if (all.filter((x) => x.id === c.id).length > 1) return null;
    const now = phone.get(c.id) ?? null;
    if (c.do.endsWith('.add')) {
      if (now) return null;
      commands.push(c);
    } else if (!now || (now.state === 'trash') !== c.do.endsWith('.restore')) {
      /* The entry is in Trash or gone, so the changed version is added as a new entry. */
      if (c.do !== 'entry.edit') return null;
      const id = newId();
      ids.push([c.id, id]);
      commands.push({ do: 'entry.add', id, fields: c.fields });
    } else commands.push({ ...c, rev: String(now.rev) } as Command);
  }
  return { commands, ids };
}

export const canUseMine = (j: Job): boolean => again(j) !== null;
export const addsCopy = (j: Job): boolean => !!again(j)?.ids.length;

/* Uses this computer's version. It gets a new save ID, and the saves behind it are changed to fit.
   None of them has been sent, because only one save is sent at a time. */
export async function useMine(list: Job[], saveId: string): Promise<Job[]> {
  const old = list.find((j) => idOf(j) === saveId);
  const next = old && again(old);
  if (!old || !next) return list;
  const save: Save = { saveId: newId(), commands: next.commands };
  const { seed } = await prepare(save);
  const out = next.commands.map((c, i): Out => ({ table: old.out[i]!.table, id: c.id, after: revAt(seed, i) }));
  const swaps: [string, string][] = [...next.ids, [saveId, save.saveId]];
  old.out.forEach((o, i) => o.after && swaps.push([o.after, out[i]!.after!]));
  const chain = new Set(behind(list, saveId));
  return list.map((j): Job => {
    if (j === old) return { save, out, sent: false, at: j.at, stuck: null };
    if (!chain.has(idOf(j))) return j;
    /* These IDs are long and random, so only the ones being replaced can match. */
    let text = JSON.stringify({ save: j.save, out: j.out });
    for (const [a, b] of swaps) text = text.replaceAll(a, b);
    return { ...j, ...(JSON.parse(text) as Pick<Job, 'save' | 'out'>) };
  });
}

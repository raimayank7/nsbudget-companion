import { apply, newId, type Command } from './db';
import { hooks } from './hooks';
import { RuleError } from './model';

/* Saves many changes, such as an import. NSBudget saves them in one step. A Companion sends each save to the phone in one message,
   so there they are saved in parts, in order (hooks.saveLimit). Returns the last part's batch (Undo takes back that part). */
export async function applyInParts(commands: Command[]): Promise<{ batch: string; parts: number }> {
  const lim = hooks.saveLimit;
  const parts: Command[][] = [];
  let part: Command[] = [];
  let size = 0;
  for (const c of commands) {
    const n = JSON.stringify(c).length;
    if (lim && part.length && (part.length >= lim.changes || size + n > lim.letters)) {
      parts.push(part);
      part = [];
      size = 0;
    }
    part.push(c);
    size += n;
  }
  if (part.length) parts.push(part);
  let batch = '';
  for (const [i, p] of parts.entries()) {
    batch = newId();
    const r = await apply(batch, p);
    if (!r.ok) throw new RuleError(i ? `${r.text} The first ${i} of ${parts.length} parts ${i === 1 ? 'was' : 'were'} saved; check Entries before you import again.` : r.text);
  }
  return { batch, parts: parts.length };
}
/* " Saved in 3 parts." for the message after a big import on a Companion. */
export const partsNote = (parts: number): string => (parts > 1 ? ` Saved in ${parts} parts; Undo takes back the last part only.` : '');

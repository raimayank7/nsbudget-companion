/* The helper DOES things (owner 9 Dec 2026: "make helpers more advanced"): add, rename and remove accounts and categories, and
   record spending, income and transfers, straight from the chat. Each action is first shown as a card; only the person's tap
   on its button carries it out, through apply() like every screen, so Undo, History and Trash work as usual. */
import { apply, newId, type Command } from '../core/db';
import type { Plan } from '../core/helperdo';
import { groupOf, RuleError, type Account, type AccountFields } from '../core/model';
import { readMoney, showDate, showMoney, today } from '../core/money';
import type { Overview } from '../core/read';
import { openingBalance } from '../core/rules';
import { build, emptyForm, typeName, type Form } from './entry';
import { saved } from './kit';

export type Act = Plan | { kind: 'entry'; form: Partial<Form>; said: string };

const fieldsOf = (a: Account): AccountFields => ({ name: a.name, type: a.type, currency: a.currency, from: a.from, locked: a.locked, hidden: a.hidden, note: a.note, ...(a.apart ? { apart: a.apart } : {}), ...(a.look ? { look: a.look } : {}) });

/* the card's question, in plain words */
export function question(a: Act, view: Overview): string {
  const c = view.settings.currency;
  const name = (id: string): string => view.byId.get(id)?.name ?? '';
  switch (a.kind) {
    case 'add': return `Add the ${typeName(a.type).toLowerCase()} "${a.name}"${a.opening ? ` with ${showMoney(a.opening, c)} in it today` : ''}?`;
    case 'addcat': return `Add the ${a.income ? 'income ' : ''}category "${a.name}"?`;
    case 'rename': return `Rename "${a.from}" to "${a.name}"?`;
    case 'trash': return `Move "${a.name}" to Trash? You can bring it back from Trash, or tap Undo.`;
    case 'entry': {
      const f = a.form, n = f.amount ? readMoney(f.amount, c) : null, amt = n ? showMoney(n, c) : f.amount ?? '';
      /* the day is said when it is not today: a card can be tapped days later */
      const on = f.date && f.date !== today() ? ` on ${showDate(f.date)}` : '';
      if (f.tab === 'move') return `Record a transfer of ${amt}${f.account ? ` from ${name(f.account)}` : ''}${f.to ? ` to ${name(f.to)}` : ''}${on}?`;
      if (f.tab === 'income') return `Record ${amt} received${f.income ? ` as ${name(f.income)}` : ''}${f.account ? ` into ${name(f.account)}` : ''}${on}?`;
      const cat = f.parts?.[0]?.account;
      return `Record ${amt} spent${cat ? ` on ${name(cat)}` : ''}${f.account ? ` from ${name(f.account)}` : ''}${f.payee ? ` at ${f.payee}` : ''}${on}?`;
    }
  }
}

/* what still has to be chosen before an entry can be saved */
export function missing(a: Act): ('account' | 'to' | 'category' | 'amount')[] {
  if (a.kind !== 'entry') return [];
  const f = a.form, out: ('account' | 'to' | 'category' | 'amount')[] = [];
  if (!f.amount) out.push('amount');
  if (!f.account) out.push('account');
  if (f.tab === 'move' && !f.to) out.push('to');
  if (f.tab === 'income' && !f.income) out.push('category');
  if (f.tab === 'spend' && !f.parts?.[0]?.account) out.push('category');
  return out;
}

/* carries the action out; returns what to say and the batch for Undo */
export async function run(a: Act, view: Overview): Promise<{ text: string; batch: string; go?: [string, string] }> {
  const batch = newId();
  const currency = view.settings.currency;
  const live = view.accounts.filter((x) => x.state === 'live');
  const commands: Command[] = [];
  if (a.kind === 'add' || a.kind === 'addcat') {
    const name = a.name.trim();
    if (live.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new RuleError(`There is already one called "${name}".`);
    const id = newId();
    const type = a.kind === 'add' ? a.type : a.income ? 'income' : 'expense';
    commands.push({ do: 'account.add', id, fields: { name, type, currency, from: '', locked: false, hidden: false, note: '' } });
    if (a.kind === 'add' && a.opening) commands.push({ do: 'entry.add', id: newId(), fields: openingBalance(today(), id, groupOf(type) === 'owe' ? -a.opening : a.opening) });
    saved(await apply(batch, commands));
    return { text: a.kind === 'add' ? `Done. "${name}" is added to your accounts.` : `Done. "${name}" is added to your categories.`, batch, go: ['#/account/' + id, 'Open it'] };
  }
  if (a.kind === 'rename' || a.kind === 'trash') {
    const acc = view.byId.get(a.id);
    if (!acc || acc.state !== 'live') throw new RuleError('That account is not there any more.');
    if (a.kind === 'rename') {
      if (live.some((x) => x.id !== acc.id && x.name.toLowerCase() === a.name.toLowerCase())) throw new RuleError(`There is already one called "${a.name}".`);
      saved(await apply(batch, [{ do: 'account.edit', id: acc.id, rev: acc.rev, fields: { ...fieldsOf(acc), name: a.name.trim() } }]));
      return { text: `Done. "${a.from}" is now "${a.name}".`, batch, go: ['#/account/' + acc.id, 'Open it'] };
    }
    saved(await apply(batch, [{ do: 'account.trash', id: acc.id, rev: acc.rev }]));
    return { text: `Done. "${acc.name}" is in Trash. Tap Undo if that was a mistake.`, batch, go: ['#/trash', 'Open Trash'] };
  }
  const f: Form = { ...emptyForm(), ...a.form, parts: a.form.parts ?? [{ account: '', amount: '' }] };
  /* a payment into a loan: the card cannot split off interest, so it is saved as "I do not know yet" (Needs details) */
  const unsplit = f.tab === 'move' && view.byId.get(f.to)?.type === 'loan' && !f.cost.trim() && !f.costUnknown;
  if (unsplit) f.costUnknown = true;
  const fields = build(f, view.byId, currency);
  const id = newId();
  saved(await apply(batch, [{ do: 'entry.add', id, fields }]));
  return { text: unsplit ? 'Done. The entry is saved. Open it to add the interest and fees when you know them.' : 'Done. The entry is saved.', batch, go: ['#/entry/' + id, 'Open the entry'] };
}

/* Notes (Optional features, owner 22 Dec 2026): notes and checklists, pinned to Home, linked to an entry or account, with a
   reminder date. They are saved like everything else in the budget (Undo, Trash, History, backups, Companion), and never
   change a balance. */
import { Bell, ListChecks, NotebookPen, Pin } from 'lucide-react';
import { apply, newId } from '../core/db';
import { type ExtraOf, type Note, type NoteColour } from '../core/extras';
import { showDate, today } from '../core/money';
import type { Overview } from '../core/read';
import { Problem, saved, say, Tick, useJob } from './kit';
import { toolOn } from './optional';

export type NoteX = ExtraOf<'note'>;
export const notesOf = (view: Overview): NoteX[] => view.extras.filter((x): x is NoteX => x.kind === 'note' && x.state === 'live');

export const COLOUR_NAMES: Record<NoteColour, string> = { none: 'Plain', yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink', purple: 'Purple' };
export const titleOf = (n: Note): string => n.title.trim() || n.body.trim().split('\n')[0]!.slice(0, 80) || n.items[0]?.t || 'Note';
export const doneOf = (n: Note): string => (n.items.length ? `${n.items.filter((i) => i.done).length} of ${n.items.length} done` : '');
/* A reminder is "due" on its day and after, until every item of a checklist is ticked. */
export const dueOf = (n: Note, day = today()): boolean => !!n.remind && n.remind <= day && !(n.items.length && n.items.every((i) => i.done));
/* newest note first (the ID starts with the time it was made); pinned and due notes at the top */
export const order = (list: NoteX[]): NoteX[] => [...list].sort((a, b) => Number(b.data.pinned) - Number(a.data.pinned) || Number(dueOf(b.data)) - Number(dueOf(a.data)) || b.id.localeCompare(a.id));

export async function saveNote(item: NoteX, data: Partial<Note>, text: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.edit', id: item.id, rev: item.rev, fields: { kind: 'note', data: { ...item.data, ...data } } }]));
  say(text, batch);
}

/* One note in a list: tap to open; a checklist's first items can be ticked right here. */
export function NoteCard({ view, note, items = 4 }: { view: Overview; note: NoteX; items?: number }) {
  const n = note.data;
  const job = useJob();
  const tick = (i: number, done: boolean): void => void job.run('', () => saveNote(note, { items: n.items.map((x, k) => (k === i ? { ...x, done } : x)) }, done ? 'Ticked.' : 'Unticked.'));
  const account = n.account ? view.byId.get(n.account) : undefined;
  return (
    <article className={'note-card c-' + n.colour} data-note={note.id}>
      <a className="note-open" href={'#/note/' + note.id}>
        <strong className="note-title">{n.pinned ? <Pin size={14} aria-label="Pinned" /> : null}{titleOf(n)}</strong>
        {n.title.trim() && n.body.trim() ? <span className="note-body">{n.body.trim()}</span> : !n.title.trim() && n.body.trim().includes('\n') ? <span className="note-body">{n.body.trim().split('\n').slice(1).join('\n')}</span> : null}
      </a>
      {n.items.length ? <ul className="note-items">{n.items.slice(0, items).map((x, i) => <li key={i}><Tick name={`ni-${note.id}-${i}`} label={x.t} on={x.done} set={(on) => tick(i, on)} /></li>)}
        {n.items.length > items ? <li className="soft">and {n.items.length - items} more</li> : null}</ul> : null}
      <p className="note-meta">
        {n.items.length ? <span><ListChecks size={14} aria-hidden="true" />{doneOf(n)}</span> : null}
        {n.remind ? <span className={dueOf(n) ? 'due' : ''} data-note-remind={n.remind}><Bell size={14} aria-hidden="true" />{n.remind === today() ? 'Today' : showDate(n.remind)}</span> : null}
        {account ? <a href={'#/account/' + account.id}>{account.name}</a> : null}
        {n.entry ? <a href={'#/entry/' + n.entry}>Open the entry</a> : null}
      </p>
      <Problem text={job.problem} />
    </article>
  );
}

export function NotesCard({ view }: { view: Overview }) {
  if (!toolOn(view.settings, 'notes')) return null;
  /* only three fit on Home, so due reminders come before pinned notes; all of them are counted */
  const all = order(notesOf(view).filter((x) => x.data.pinned || dueOf(x.data))).sort((a, b) => Number(dueOf(b.data)) - Number(dueOf(a.data)));
  const list = all.slice(0, 3);
  if (!list.length) return null;
  const due = all.filter((x) => dueOf(x.data)).length;
  return (
    <section aria-labelledby="h-notes" data-notes-card>
      <div className="head"><h2 id="h-notes"><NotebookPen className="hi" aria-hidden="true" />Notes{due ? <span className="tag due">{due} reminder{due === 1 ? '' : 's'}</span> : null}</h2><a href="#/notes">See all</a></div>
      <ul className="note-grid compact">{list.map((x) => <li key={x.id}><NoteCard view={view} note={x} items={3} /></li>)}</ul>
    </section>
  );
}

/* On an account or an entry: its notes, and a way to add one. Only when Notes is on. */
export function LinkedNotes({ view, account = '', entry = '' }: { view: Overview; account?: string; entry?: string }) {
  if (!toolOn(view.settings, 'notes')) return null;
  const list = order(notesOf(view).filter((x) => (account && x.data.account === account) || (entry && x.data.entry === entry)));
  const add = '#/note/new?' + (account ? 'account=' + account : 'entry=' + entry);
  return (
    <section className="linked-notes" aria-label="Notes" data-linked-notes>
      {list.length ? <ul className="note-grid compact">{list.map((x) => <li key={x.id}><NoteCard view={view} note={x} items={3} /></li>)}</ul> : null}
      <a className="button" href={add} data-add-note><NotebookPen size={18} aria-hidden="true" /> {list.length ? 'Add another note' : 'Add a note'}</a>
    </section>
  );
}

/* For the helper: the first note whose reminder day has come. */
export function noteDue(view: Overview): NoteX | undefined {
  return toolOn(view.settings, 'notes') ? order(notesOf(view).filter((x) => dueOf(x.data)))[0] : undefined;
}

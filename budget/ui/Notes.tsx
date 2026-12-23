/* Notes (Optional features, owner 22 Dec 2026): notes and checklists, pinned to Home, linked to an entry or account, with a
   reminder date. They are saved like everything else in the budget (Undo, Trash, History, backups, Companion), and never
   change a balance. */
import { useState } from 'react';
import { Bell, CheckSquare, ListChecks, NotebookPen, Pin, PinOff, Plus, Search, Trash2, X } from 'lucide-react';
import { apply, newId } from '../core/db';
import { NOTE_COLOURS, NOTE_MAX, type ExtraOf, type Note, type NoteColour, type NoteItem } from '../core/extras';
import { groupOf, RuleError } from '../core/model';
import { showDate, today } from '../core/money';
import type { Overview } from '../core/read';
import { back, Busy, Choose, Field, Problem, saved, say, Text, Tick, useDraft, useJob, When } from './kit';
import { toolOn } from './optional';

type NoteX = ExtraOf<'note'>;
export const notesOf = (view: Overview): NoteX[] => view.extras.filter((x): x is NoteX => x.kind === 'note' && x.state === 'live');

const COLOUR_NAMES: Record<NoteColour, string> = { none: 'Plain', yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink', purple: 'Purple' };
export const titleOf = (n: Note): string => n.title.trim() || n.body.trim().split('\n')[0]!.slice(0, 80) || n.items[0]?.t || 'Note';
const doneOf = (n: Note): string => (n.items.length ? `${n.items.filter((i) => i.done).length} of ${n.items.length} done` : '');
/* A reminder is "due" on its day and after, until every item of a checklist is ticked. */
const dueOf = (n: Note, day = today()): boolean => !!n.remind && n.remind <= day && !(n.items.length && n.items.every((i) => i.done));
/* newest change first; pinned and due notes at the top */
const order = (list: NoteX[]): NoteX[] => [...list].sort((a, b) => Number(b.data.pinned) - Number(a.data.pinned) || Number(dueOf(b.data)) - Number(dueOf(a.data)) || b.rev.localeCompare(a.rev));

async function saveNote(item: NoteX, data: Partial<Note>, text: string): Promise<void> {
  const batch = newId();
  saved(await apply(batch, [{ do: 'extra.edit', id: item.id, rev: item.rev, fields: { kind: 'note', data: { ...item.data, ...data } } }]));
  say(text, batch);
}

type Filter = 'all' | 'pinned' | 'lists' | 'remind';
const FILTERS: [Filter, string][] = [['all', 'All'], ['pinned', 'Pinned'], ['lists', 'Checklists'], ['remind', 'Reminders']];

export function NotesPage({ view }: { view: Overview }) {
  const [find, setFind] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const all = order(notesOf(view));
  const words = find.trim().toLowerCase();
  const shown = all.filter((x) => (filter === 'all' || (filter === 'pinned' ? x.data.pinned : filter === 'lists' ? x.data.items.length > 0 : !!x.data.remind))
    && (!words || [x.data.title, x.data.body, ...x.data.items.map((i) => i.t)].join(' ').toLowerCase().includes(words)));
  return (
    <div className="notes-page">
      <div className="head-row"><h1 tabIndex={-1}>Notes</h1><a className="button main" href="#/note/new" data-new-note><Plus size={18} aria-hidden="true" /> New note</a></div>
      {!toolOn(view.settings, 'notes') ? <p className="notice" data-notes-off>Notes is turned off, so it is not in More or on Home. Your notes are kept. <a href="#/settings/tools">Turn it on</a></p> : null}
      {all.length ? <>
        <div className="note-tools">
          <label className="search-box"><Search size={18} aria-hidden="true" /><span className="sr">Search notes</span><input type="search" name="findnote" placeholder="Search notes" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" /></label>
          <div className="chips" role="group" aria-label="Show">{FILTERS.map(([id, name]) => <button key={id} type="button" className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>{name}</button>)}</div>
        </div>
        {shown.length ? <ul className="note-grid" data-notes={shown.length}>{shown.map((x) => <li key={x.id}><NoteCard view={view} note={x} /></li>)}</ul>
          : <p className="soft" data-notes-none>No notes match.</p>}
      </> : (
        <div className="empty note-empty" data-notes-empty>
          <NotebookPen size={40} aria-hidden="true" />
          <p><strong>Keep notes beside your money</strong></p>
          <p>Things to pay this month, what to ask the bank, a shopping list for a function. Pin a note to see it on Home, or add a reminder date.</p>
          <a className="button main" href="#/note/new"><Plus size={18} aria-hidden="true" /> Write your first note</a>
        </div>
      )}
    </div>
  );
}

/* One note in a list: tap to open; a checklist's first items can be ticked right here. */
function NoteCard({ view, note, items = 4 }: { view: Overview; note: NoteX; items?: number }) {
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

type Draft = { title: string; body: string; items: NoteItem[]; colour: NoteColour; pinned: boolean; account: string; entry: string; remind: string; saveId: string; id: string; rev: string };

export function NoteForm({ view, id, ask }: { view: Overview; id: string; ask: URLSearchParams }) {
  const item = id === 'new' ? null : view.extras.find((x): x is NoteX => x.kind === 'note' && x.id === id && x.state === 'live');
  if (item === undefined) return <><h1 tabIndex={-1}>Note not found</h1><p>It may be in Trash.</p><a className="button" href="#/notes">Open notes</a></>;
  return <TheNote view={view} item={item} ask={ask} />;
}

function TheNote({ view, item, ask }: { view: Overview; item: NoteX | null; ask: URLSearchParams }) {
  const d0 = item?.data;
  const draft = useDraft<Draft>(item ? 'note ' + item.id : 'new note', () => ({
    title: d0?.title ?? '', body: d0?.body ?? '', items: d0?.items ?? (ask.get('list') ? [{ t: '', done: false }] : []), colour: d0?.colour ?? 'none',
    pinned: d0?.pinned ?? false, account: d0?.account ?? (view.byId.has(ask.get('account') ?? '') ? ask.get('account')! : ''),
    entry: d0?.entry ?? (/^[a-z0-9-]{1,40}$/.test(ask.get('entry') ?? '') ? ask.get('entry')! : ''), remind: d0?.remind ?? '',
    saveId: newId(), id: item?.id ?? newId(), rev: item?.rev ?? '',
  }));
  const d = draft.value;
  const job = useJob();
  const [done, setDone] = useState(false);
  const old = !done && d.rev !== (item?.rev ?? '');
  const setItem = (i: number, p: Partial<NoteItem>): void => draft.set({ items: d.items.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const leave = (): void => back(d.account ? '/account/' + d.account : d.entry ? '/entry/' + d.entry : '/notes');
  const save = (): void => void job.run('Saving…', async () => {
    const items = d.items.map((x) => ({ t: x.t.trim(), done: x.done })).filter((x) => x.t);
    if (!d.title.trim() && !d.body.trim() && !items.length) throw new RuleError('Type something in the note first.');
    if (items.some((x) => x.t.length > NOTE_MAX.item)) throw new RuleError(`Keep each checklist item under ${NOTE_MAX.item} letters.`);
    const data: Note = { title: d.title.trim(), body: d.body.replace(/\s+$/, ''), items, colour: d.colour, pinned: d.pinned, account: d.account, entry: d.entry, remind: d.remind, made: d0?.made ?? today() };
    const fields = { kind: 'note' as const, data };
    saved(await apply(d.saveId, [item ? { do: 'extra.edit', id: d.id, rev: d.rev, fields } : { do: 'extra.add', id: d.id, fields }]));
    setDone(true);
    draft.clear();
    say(item ? 'Note saved.' : 'Note added.', d.saveId);
    leave();
  });
  const account = d.account ? view.byId.get(d.account) : undefined;
  return (
    <div className={'note-form c-' + d.colour}>
      <h1 tabIndex={-1}>{item ? 'Note' : 'New note'}</h1>
      {draft.changed && !job.busy ? <p className="soft">Not saved yet. What you typed is kept while the app is open.</p> : null}
      {old ? <div className="notice"><p>This note has changed since you started editing it.</p><button type="button" onClick={() => draft.clear()}>Use the newest version</button></div> : null}
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Text label="Title (optional)" name="notetitle" maxLength={NOTE_MAX.title} value={d.title} set={(title) => draft.set({ title })} />
        <Field label="Note">{(fid) => <textarea id={fid} name="notebody" rows={6} maxLength={NOTE_MAX.body} value={d.body} onChange={(e) => draft.set({ body: e.target.value })} placeholder="Write anything" />}</Field>
        <fieldset className="note-list"><legend><CheckSquare size={18} aria-hidden="true" /> Checklist</legend>
          {d.items.map((x, i) => (
            <div key={i} className="note-row">
              <input type="checkbox" aria-label={`Done: item ${i + 1}`} checked={x.done} onChange={(e) => setItem(i, { done: e.target.checked })} />
              <input type="text" name={'item' + i} aria-label={`Item ${i + 1}`} maxLength={NOTE_MAX.item} value={x.t} autoComplete="off" enterKeyHint="next"
                onChange={(e) => setItem(i, { t: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  if (d.items.length < NOTE_MAX.items) draft.set({ items: [...d.items.slice(0, i + 1), { t: '', done: false }, ...d.items.slice(i + 1)] });
                  requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[name=item${i + 1}]`)?.focus());
                }} />
              <button type="button" className="icon plain-button" onClick={() => draft.set({ items: d.items.filter((_, k) => k !== i) })}><X size={18} aria-hidden="true" /><span className="sr">Remove item {i + 1}</span></button>
            </div>
          ))}
          {d.items.length < NOTE_MAX.items ? <button type="button" data-add-item onClick={() => {
            draft.set({ items: [...d.items, { t: '', done: false }] });
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[name=item${d.items.length}]`)?.focus());
          }}><Plus size={18} aria-hidden="true" /> Add an item</button> : null}
        </fieldset>
        <fieldset className="note-colours"><legend>Colour</legend>
          <div className="swatches">{NOTE_COLOURS.map((c) => <label key={c} className={'swatch c-' + c}><input type="radio" name="notecolour" value={c} checked={d.colour === c} onChange={() => draft.set({ colour: c })} /><span>{COLOUR_NAMES[c]}</span></label>)}</div>
        </fieldset>
        <Tick name="notepin" label="Pin to Home" help="Pinned notes show on Home and at the top of Notes." on={d.pinned} set={(pinned) => draft.set({ pinned })} />
        <div className="grid">
          <When label="Reminder date (optional)" name="noteremind" required={false} value={d.remind} set={(remind) => draft.set({ remind })} help="On that day the note shows on Home and your helper mentions it." />
          <Choose label="Linked account or category (optional)" name="noteaccount" value={d.account} set={(a) => draft.set({ account: a })} empty="None"
            options={view.accounts.filter((a) => a.state === 'live' && groupOf(a.type) !== 'system')} />
        </div>
        {account || d.account ? <button type="button" className="link" onClick={() => draft.set({ account: '' })}><X size={16} aria-hidden="true" /> Remove the link to {account?.name ?? 'the account'}</button> : null}
        {d.entry ? <p className="soft">Linked to an entry. <a href={'#/entry/' + d.entry}>Open it</a> · <button type="button" className="link" onClick={() => draft.set({ entry: '' })}>Remove the link</button></p> : null}
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy || old}>Save</button>
          <button type="button" disabled={!!job.busy} onClick={() => { draft.clear(); leave(); }}>Cancel</button></div>
      </form>
      {item ? <div className="after">
        <button type="button" disabled={!!job.busy} onClick={() => void job.run('', async () => { await saveNote(item, { pinned: !item.data.pinned }, item.data.pinned ? 'Unpinned.' : 'Pinned to Home.'); draft.clear(); })}>
          {item.data.pinned ? <><PinOff size={18} aria-hidden="true" /> Unpin</> : <><Pin size={18} aria-hidden="true" /> Pin to Home</>}</button>
        <button type="button" className="danger" disabled={!!job.busy} onClick={() => void job.run('', async () => {
          const batch = newId();
          saved(await apply(batch, [{ do: 'extra.trash', id: item.id, rev: item.rev }]));
          draft.clear();
          say('Note moved to Trash.', batch);
          back('/notes');
        })}><Trash2 size={18} aria-hidden="true" /> Move to Trash</button>
      </div> : null}
    </div>
  );
}

/* Home: pinned notes and notes whose reminder day has come. Nothing when Notes is off or there is nothing to show. */
export function NotesCard({ view }: { view: Overview }) {
  if (!toolOn(view.settings, 'notes')) return null;
  const list = order(notesOf(view).filter((x) => x.data.pinned || dueOf(x.data))).slice(0, 3);
  if (!list.length) return null;
  const due = list.filter((x) => dueOf(x.data)).length;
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

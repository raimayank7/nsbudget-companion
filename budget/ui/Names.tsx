/* Shops, companies, employers and people, with an icon and usual category. */
import { brandOf } from '../data/brands';
import { Pencil, Trash2, UserPen } from 'lucide-react';
import { useState } from 'react';
import { apply, newId } from '../core/db';
import type { ExtraOf, Payee } from '../core/extras';
import { GROUP_LIST, groupName, SECTIONS } from '../core/lists';
import { RuleError } from '../core/model';
import { usedWords, type Overview } from '../core/read';
import { choices } from './entry';
import { BrandLogo, Mark } from './icons';
import { Busy, Choose, count, Field, Problem, saved, say, Text, useData, useJob } from './kit';

const EMPTY: Payee = { name: '', from: '', account: '' };

export function NamesPage({ view }: { view: Overview }) {
  const all = view.extras.filter((x): x is ExtraOf<'payee'> => x.kind === 'payee').sort((a, b) => a.data.name.localeCompare(b.data.name));
  const used = useData(usedWords, []);
  const have = new Set(all.map((x) => x.data.name.trim().toLowerCase()));
  const others = (used?.payees ?? []).filter((p) => !have.has(p.toLowerCase())).slice(0, 12);
  const [edit, setEdit] = useState<ExtraOf<'payee'> | null>(null);
  const [f, setF] = useState<Payee>(EMPTY);
  const job = useJob();
  const set = (p: Partial<Payee>): void => setF({ ...f, ...p });
  const stop = (): void => {
    setEdit(null);
    setF(EMPTY);
  };
  return (
    <>
      <h1 tabIndex={-1}>Shops and people</h1>
      <p className="lead">Save the names of shops, companies, employers and people. NSBudget will suggest them in new entries, show an icon, and fill in the usual category.</p>
      <section aria-labelledby="n-form"><h2 id="n-form"><UserPen className="hi" aria-hidden="true" />{edit ? 'Change name' : 'Add name'}</h2>
        <form onSubmit={(e) => {
          e.preventDefault();
          void job.run('Saving…', async () => {
            if (!f.name.trim()) throw new RuleError('Type a name.');
            const fields = { kind: 'payee' as const, data: { ...f, name: f.name.trim() } };
            saved(await apply(newId(), [edit ? { do: 'extra.edit', id: edit.id, rev: edit.rev, fields } : { do: 'extra.add', id: newId(), fields }]));
            say(edit ? 'Changes saved.' : 'Name saved.');
            stop();
          });
        }}>
          <Text label="Name" name="person" value={f.name} set={(name) => set({ name })} help={edit ? 'Changing this name does not change entries already added.' : undefined} />
          <div className="grid">
            <Field label="Group, for the icon (optional)">{(id) => (
              <select id={id} name="group" value={f.from} onChange={(e) => set({ from: e.target.value })}><option value="">No group</option>
                {Object.entries(SECTIONS).map(([k, title]) => <optgroup key={k} label={title}>{GROUP_LIST.filter((g) => g.id[0] === k).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</optgroup>)}
              </select>)}
            </Field>
            <Choose label="Usual category (optional)" name="usual" empty="None" value={f.account} set={(account) => set({ account })} options={choices(view.accounts, (a) => a.type === 'expense' || a.type === 'income', f.account)} />
          </div>
          <Busy text={job.busy} /><Problem text={job.problem} />
          <div className="row"><button className="main" disabled={!!job.busy}>{edit ? 'Save change' : 'Add name'}</button>{edit ? <button type="button" onClick={stop}>Cancel</button> : null}</div>
        </form>
        {others.length && !edit ? <><h3>Already used in your entries</h3><div className="row tight">{others.map((o) => <button key={o} type="button" className={brandOf(o) ? 'brand-pick' : undefined} onClick={() => set({ name: o })}><BrandLogo name={o} />{o}</button>)}</div></> : null}
      </section>
      <section className="list" aria-label="Saved names"><h2><span>{count(all.length, 'saved name')}</span></h2>
        {all.length ? <ul className="rows simple">{all.map((x) => (
          <li key={x.id} data-person={x.data.name}><Mark name={x.data.name} from={x.data.from} type="expense" payee /><span className="text"><strong>{x.data.name}</strong><small>{[groupName(x.data.from), view.byId.get(x.data.account)?.name].filter(Boolean).join(' · ')}</small></span>
            <span className="row tight">
              <button type="button" onClick={() => {
                setEdit(x);
                setF(x.data);
                scrollTo(0, 0);
              }}><Pencil size={17} aria-hidden="true" /><span className="sr">Change {x.data.name}</span></button>
              <button type="button" disabled={!!job.busy} onClick={() => void job.run('', async () => {
                const batch = newId();
                saved(await apply(batch, [{ do: 'extra.trash', id: x.id, rev: x.rev }]));
                if (edit?.id === x.id) stop();
                say('Moved to Trash. Your entries have not changed.', batch);
              })}><Trash2 size={17} aria-hidden="true" /><span className="sr">Move {x.data.name} to Trash</span></button>
            </span></li>))}</ul> : <p className="empty">No saved names yet.</p>}
      </section>
    </>
  );
}

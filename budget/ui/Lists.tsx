/* Adding accounts and categories from the ready-made lists. */
import { Check, ChevronRight, Plus, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { apply, newId, type Command } from '../core/db';
import { groupOf, RuleError, type AccountType } from '../core/model';
import { readMoney, today } from '../core/money';
import { LISTS, READY, searchReady, SECTIONS, type ListId, type Ready } from '../core/lists';
import { openingBalance } from '../core/rules';
import type { Overview } from '../core/read';
import { TYPES, typeName } from './entry';
import { iconFor, Mark } from './icons';
import { back, Busy, count, Field, Money, Problem, saved, say, Text, Tick, useDraft, useJob, When } from './kit';

/* What a ready-made choice can become. This stops a debt or category from becoming money the person owns. */
const CAN_BE: Record<ListId, AccountType[]> = {
  E: ['expense'], I: ['income'],
  S: ['cash', 'bank', 'wallet', 'savings', 'waiting', 'thing'],
  V: ['investment', 'savings', 'thing'],
  D: ['card', 'loan', 'borrowed', 'advance', 'lent', 'waiting'],
  O: ['thing', 'waiting', 'investment'],
};

type Row = { key: string; ready: string; company: string; name: string; type: AccountType; locked: boolean; opening: string };
/* kept holds what was typed while the person is back in the lists */
type Draft = { picked: string[]; rows: Row[] | null; kept?: Row[]; date: string; saveId: string };
const byId = new Map(READY.map((r) => [r.id, r]));
const MOST = 30;
const PAGE = 60;

export function ListsPage({ view, list }: { view: Overview; list: string }) {
  const draft = useDraft<Draft>('lists', () => ({ picked: [], rows: null, date: today(), saveId: newId() }));
  const [chosen, setChosen] = useState<ListId | ''>(Object.hasOwn(LISTS, list) ? (list as ListId) : '');
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [group, setGroup] = useState('');
  const words = useDeferredValue(text);
  const found = useMemo(() => searchReady(words, chosen), [words, chosen]);
  const d = draft.value;
  const tabs = useRef<HTMLFieldSetElement>(null);
  /* The chosen list stays in view in the row of tabs, which slides sideways on a phone. */
  useEffect(() => { tabs.current?.querySelector(':checked')?.closest('label')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [chosen, !!d.rows]);
  if (d.rows) return <Review view={view} draft={draft} rows={d.rows} />;

  const toggle = (id: string): void => draft.set({ picked: d.picked.includes(id) ? d.picked.filter((x) => x !== id) : [...d.picked, id] });
  const next = (): void => {
    draft.set({ rows: d.picked.map((id) => { const r = byId.get(id)!; return d.kept?.find((k) => k.ready === id) ?? { key: newId(), ready: id, company: '', name: r.name, type: r.type, locked: r.locked, opening: '' }; }) });
    scrollTo(0, 0);
  };
  const pick = (r: Ready, showGroup: boolean) => {
    const on = d.picked.includes(r.id);
    return (
      <li key={r.id}><label className={'choice' + (on ? ' on' : '')}>
        <input type="checkbox" checked={on} disabled={!on && d.picked.length >= MOST} onChange={() => toggle(r.id)} />
        <Mark from={r.group} type={r.type} />
        <span className="text"><strong>{r.name}</strong><small>{showGroup ? `${r.groupName} · ` : ''}{chosen ? typeName(r.type) : LISTS[r.list]}</small></span>
        <span className="tick-round" aria-hidden="true">{on ? <Check size={16} strokeWidth={3} /> : null}</span>
      </label></li>
    );
  };
  const searching = !!words.trim();
  const groups = searching ? [] : [...new Set(found.map((r) => r.group))];
  return (
    <>
      <h1 tabIndex={-1}>Add from the list</h1>
      <p className="sr">Tick one or more. You can change the names next. This does not open a real account.</p>
      <label className="search"><Search size={20} aria-hidden="true" /><span className="sr">Search the lists</span>
        <input type="search" name="find" placeholder="Search, such as LIC or PPF" value={text} onChange={(e) => {
          setText(e.target.value);
          setLimit(PAGE);
        }} /></label>
      <fieldset className="chips list-tabs scroll-x" ref={tabs}><legend className="sr">Which list?</legend>
        {(['', ...Object.keys(LISTS)] as (ListId | '')[]).map((l) => (
          <label key={l}><input type="radio" name="list" value={l} checked={chosen === l} onChange={() => {
            setChosen(l);
            setGroup('');
            setLimit(PAGE);
          }} /><span>{l ? LISTS[l] : 'All'}</span></label>))}
      </fieldset>


      <h2 className="sr">Choices</h2>
      {searching ? <>
        <p className="soft" role="status" data-found={found.length}>{count(found.length, 'choice')} found</p>
        <ul className="rows choices">{found.slice(0, limit).map((r) => pick(r, true))}</ul>
        {found.length > limit ? <button type="button" onClick={() => setLimit(limit + PAGE)}>Show more</button> : null}
        {found.length ? null : <div className="empty"><p>Nothing matches{chosen ? ` in ${LISTS[chosen]}` : ''}. Try another word, or add your own below.</p>{chosen ? <button type="button" onClick={() => setChosen('')}>Search all lists</button> : null}</div>}
      </> : Object.entries(SECTIONS).map(([letter, title]) => {
        const here = groups.filter((g) => g[0] === letter);
        return here.length ? (
          <section key={letter} className="list" aria-label={title}><h3>{title}</h3>
            {here.map((g) => {
              const items = found.filter((r) => r.group === g);
              const Icon = iconFor(g);
              const open = group === g;
              return (
                <div key={g} className="fold">
                  <button type="button" aria-expanded={open} data-group={g} onClick={() => setGroup(open ? '' : g)}><Icon size={20} aria-hidden="true" /><span>{items[0]!.groupName}</span><small>{items.length}</small></button>
                  {open ? <ul className="rows choices">{items.map((r) => pick(r, false))}</ul> : null}
                </div>
              );
            })}
          </section>
        ) : null;
      })}

      <p className="own-line"><a href="#/add-account" data-own><Plus size={20} aria-hidden="true" />Not here? Add your own</a></p>

      {d.picked.length ? (
        <div className="picked go-bar" data-picked={d.picked.length}>
          {d.picked.length >= MOST ? <p>Add these first, then choose more.</p> : null}
          <button type="button" className="link-button" onClick={() => draft.clear()}>Clear</button>
          <button type="button" className="main" onClick={next}>Continue<span className="count">{count(d.picked.length, 'chosen', 'chosen')}<ChevronRight size={18} aria-hidden="true" /></span></button>
        </div>
      ) : null}
    </>
  );
}

const fullName = (r: Row): string => (r.company.trim() ? `${r.company.trim()} ${r.name.trim()}` : r.name.trim());

function Review({ view, draft, rows }: { view: Overview; draft: ReturnType<typeof useDraft<Draft>>; rows: Row[] }) {
  const { currency } = view.settings;
  const job = useJob();
  const set = (key: string, p: Partial<Row>): void => draft.set({ rows: rows.map((r) => (r.key === key ? { ...r, ...p } : r)) });
  const isMoney = (t: AccountType): boolean => ['own', 'owe'].includes(groupOf(t));
  const remove = (r: Row): void => {
    const left = rows.filter((x) => x.key !== r.key);
    draft.set({ rows: left.length ? left : null, kept: left, picked: left.map((x) => x.ready) });
  };
  const save = (): void => void job.run('Saving…', async () => {
    const commands: Command[] = [];
    const names = new Set(view.accounts.map((a) => a.type + a.name.trim().toLowerCase()));
    for (const r of rows) {
      const name = fullName(r);
      if (!r.name.trim()) throw new RuleError('Type a name for each one, or remove it.');
      if (name.length > 80) throw new RuleError(`"${name.slice(0, 40)}…" is too long. Use up to 80 characters in total.`);
      const key = r.type + name.toLowerCase();
      if (names.has(key)) throw new RuleError(`You already have "${name}". Add a bank, company or person, or use a different name.`);
      names.add(key);
      const id = newId();
      commands.push({ do: 'account.add', id, fields: { name, type: r.type, currency, from: byId.get(r.ready)!.group, locked: groupOf(r.type) === 'own' && r.locked, hidden: false, note: '' } });
      const n = isMoney(r.type) && r.opening.trim() ? readMoney(r.opening, currency, true) : 0;
      if (n === null) throw new RuleError(`Check the amount for "${name}".`);
      if (n && !draft.value.date) throw new RuleError('Choose the balance date.');
      if (n) commands.push({ do: 'entry.add', id: newId(), fields: openingBalance(draft.value.date, id, groupOf(r.type) === 'owe' ? -n : n) });
    }
    saved(await apply(draft.value.saveId, commands));
    const first = rows[0]!.type;
    draft.clear();
    say(`${count(rows.length, 'item')} added.`);
    back(isMoney(first) ? '/accounts' : '/categories');
  });
  return (
    <>
      <h1 tabIndex={-1}>Check before adding</h1>
      <p className="lead">Nothing has been added yet. Add a bank, company or person if you want. For example, "ABC Bank" makes the name "ABC Bank Savings account".</p>
      <form onSubmit={(e) => {
        e.preventDefault();
        save();
      }}>
        {rows.some((r) => isMoney(r.type)) ? <When label="Date of the balances below" name="from" help="Add only entries that are not already in these balances." value={draft.value.date} set={(date) => draft.set({ date })} /> : null}
        {rows.map((r) => {
          const ready = byId.get(r.ready)!;
          const types = CAN_BE[ready.list];
          const money = isMoney(r.type);
          return (
            <fieldset key={r.key} className="pick on" data-row={ready.name}>
              <legend className="sr">{fullName(r) || ready.name}</legend>
              <p className="review"><Mark from={ready.group} type={r.type} /><strong>{fullName(r) || ready.name}</strong></p>
              {ready.note ? <p className="notice">{ready.note}</p> : null}
              <div className="grid">
                <Text label="Bank, company or person (optional)" name="company" maxLength={60} value={r.company} set={(company) => set(r.key, { company })} />
                <Text label="Name" name="name" value={r.name} set={(name) => set(r.key, { name })} />
                {types.length > 1 ? <Field label="Type" help={TYPES.find((t) => t.type === r.type)?.help}>{(id, h) => (
                  <select id={id} name="type" aria-describedby={h} value={r.type} onChange={(e) => set(r.key, { type: e.target.value as AccountType })}>{types.map((t) => <option key={t} value={t}>{typeName(t)}</option>)}</select>)}
                </Field> : null}
                {money ? <Money label={groupOf(r.type) === 'owe' ? 'Amount you owe now' : 'Balance now'} name="opening" currency={currency} value={r.opening} set={(opening) => set(r.key, { opening })} help="Leave it empty if it is 0." /> : null}
              </div>
              {groupOf(r.type) === 'own' ? <Tick name="locked" label="This money is locked" help="It is not shown as ready to spend." on={r.locked} set={(locked) => set(r.key, { locked })} /> : null}
              <button type="button" className="link" onClick={() => remove(r)}><X size={16} aria-hidden="true" /> Remove {fullName(r) || ready.name}</button>
            </fieldset>
          );
        })}
        <Busy text={job.busy} /><Problem text={job.problem} />
        <div className="row save"><button className="main" disabled={!!job.busy}>Add {count(rows.length, 'item')}</button>
          <button type="button" disabled={!!job.busy} onClick={() => draft.set({ rows: null, kept: rows })}>Back to the lists</button></div>
      </form>
    </>
  );
}

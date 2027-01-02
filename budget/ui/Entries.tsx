/* The list of entries, with search and filters. */
import { EmptyPicture } from './Friendly';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CircleHelp, Flag, Paperclip, Search, Trash2, type LucideIcon } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { apply, newId } from '../core/db';
import { fileCounts, filesVersion, onFiles } from '../core/files';
import type { ExtraOf } from '../core/extras';
import { groupOf, KINDS, OPENING, SORT, type Entry, type Kind } from '../core/model';
import { readMoney, showDate, today } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import { entriesBetween, listEntries, usedWords, type Filter, type Overview } from '../core/read';
import { readSearch } from '../core/query';
import { totalOf } from '../core/reports';
import { choices, describe, isMoney, KIND_NAMES, shown } from './entry';
import { colourFor, guessFrom, iconFor, OwnLook } from './icons';
import { Amount, Choose, count, Field, go, isNew, Loading, Money, say, Tick, useData, useKept, useWide, When } from './kit';
import { buzz, closeRow } from './motion';
import { moveMonth } from './Plans';

/* On a phone, swiping left shows a Trash button. The same button is also on the entry's own page. */
let openRow: (() => void) | null = null;
function Swipe({ entry, name, children }: { entry: Entry; name: string; children: ReactNode }) {
  const row = useRef<HTMLLIElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);
  const turn = (yes: boolean): void => {
    opened.current = yes;
    setOpen(yes);
    const front = row.current?.querySelector<HTMLElement>('.item');
    if (front) front.style.translate = yes ? '-88px 0' : '';
  };
  useEffect(() => {
    const el = row.current!;
    let x = 0;
    let y = 0;
    let way: '' | 'x' | 'no' = 'no';
    let slid = false;
    const close = (): void => turn(false);
    const front = (): HTMLElement => el.querySelector('.item')!;
    const start = (e: TouchEvent): void => {
      slid = false;
      way = e.touches.length > 1 || e.touches[0]!.clientX > innerWidth - 24 || (e.target as Element).closest('button') ? 'no' : '';
      x = e.touches[0]!.clientX;
      y = e.touches[0]!.clientY;
    };
    const drag = (e: TouchEvent): void => {
      if (way === 'no') return;
      const dx = e.touches[0]!.clientX - x;
      const dy = e.touches[0]!.clientY - y;
      if (!way && Math.hypot(dx, dy) > 10) {
        way = Math.abs(dx) > Math.abs(dy) * 1.5 && (dx < 0 || opened.current) ? 'x' : 'no';
        if (way === 'x') {
          slid = true;
          if (openRow && openRow !== close) openRow();
          setOpen(true);
          front().style.transition = 'none';
        }
      }
      if (way !== 'x') return;
      if (e.cancelable) e.preventDefault();
      front().style.translate = `${Math.max(-110, Math.min(0, dx + (opened.current ? -88 : 0)))}px 0`;
    };
    const end = (e: TouchEvent): void => {
      if (way !== 'x') return;
      way = 'no';
      front().style.transition = '';
      const dx = (e.changedTouches[0]?.clientX ?? x) - x + (opened.current ? -88 : 0);
      const yes = e.type === 'touchend' && dx < -44;
      if (yes && !opened.current) buzz();
      turn(yes);
      openRow = yes ? close : openRow === close ? null : openRow;
    };
    /* Letting go after a swipe must not open the entry. Tapping an open row closes it. */
    const click = (e: MouseEvent): void => {
      if ((e.target as Element).closest('button')) return;
      if (!slid && !opened.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (!slid) close();
      slid = false;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', drag, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('click', click, true);
    return () => {
      if (openRow === close) openRow = null;
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', drag);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('click', click, true);
    };
  }, []);
  return (
    <li ref={row} className={'swipe' + (isNew(entry.id) ? ' fresh' : '')}>
      {open ? <button type="button" className="to-trash" data-swipe-trash disabled={busy} onClick={() => void (async () => {
        setBusy(true);
        const batch = newId();
        await closeRow(row.current);
        const r = await apply(batch, [{ do: 'entry.trash', id: entry.id, rev: entry.rev }]).catch(() => null);
        if (r?.ok) return say('Moved to Trash.', batch);
        /* the row was closed for the delete; show it again */
        row.current?.getAnimations().forEach((a) => a.cancel());
        if (row.current) row.current.style.overflow = '';
        setBusy(false);
        turn(false);
        say(r ? r.text : 'That did not work. Nothing was changed.');
      })()}><Trash2 size={20} aria-hidden="true" /><span>Trash<span className="sr">: {name}</span></span></button> : null}
      {children}
    </li>
  );
}

const ICONS: Record<string, LucideIcon> = { in: ArrowDownLeft, out: ArrowUpRight, move: ArrowLeftRight, sort: CircleHelp, opening: Flag };

/* Uses the payee's icon first, then the category's, then a plain arrow. */
function iconOf(e: Entry, view: Overview, tone: string): [LucideIcon, string] {
  if (e.kind === 'sort' || e.kind === 'opening') return [ICONS[e.kind]!, e.kind === 'sort' ? 'sort' : 'c8'];
  const key = 'payee|' + e.payee.trim().toLowerCase();
  const known = e.payee ? view.extras.find((x): x is ExtraOf<'payee'> => x.kind === 'payee' && x.key === key)?.data.from : '';
  if (known) return [iconFor(known), colourFor(known)];
  for (const l of e.lines) {
    const a = view.byId.get(l.account);
    const g = a ? a.from || guessFrom(a.name) : '';
    if (a && g && ['expense', 'income'].includes(groupOf(a.type))) return [iconFor(g, a.type), colourFor(g, a.type)];
  }
  return [ICONS[tone]!, tone === 'in' ? 'c5' : tone === 'move' ? 'c1' : 'c8'];
}

/* A category with the person's own logo or icon shows that. */
function EntryBadge({ e, view, tone }: { e: Entry; view: Overview; tone: string }) {
  if (e.kind !== 'sort' && e.kind !== 'opening') for (const l of e.lines) {
    const a = view.byId.get(l.account);
    const own = a?.look && ['expense', 'income'].includes(groupOf(a.type)) ? OwnLook({ look: a.look }) : null;
    if (own) return own;
  }
  const [Icon, colour] = iconOf(e, view, tone);
  return <span className={'badge ' + colour}><Icon size={20} aria-hidden="true" /></span>;
}

/* With totals, each day also shows its income and spending. The last day is left out if more of it may follow. */
export function Rows({ entries, view, account = '', totals = false, more = false }: { entries: Entry[]; view: Overview; account?: string; totals?: boolean; more?: boolean }) {
  const days: { date: string; items: Entry[] }[] = [];
  for (const e of entries) {
    if (days.at(-1)?.date === e.date) days.at(-1)!.items.push(e);
    else days.push({ date: e.date, items: [e] });
  }
  const now = today();
  const ver = useSyncExternalStore(onFiles, filesVersion);
  const clips = useData(fileCounts, [ver]);
  return days.map((d, at) => {
    const show = totals && !(more && at === days.length - 1);
    const income = show ? totalOf(d.items, view.byId, 'income') : 0;
    const spent = show ? totalOf(d.items, view.byId, 'expense') : 0;
    return (
    <div key={d.date} className="day">
      <div className="day-head"><h3>{showDate(d.date)}{d.date === now ? ' (today)' : d.date > now ? ' (later date)' : ''}</h3>
        {income || spent ? <p>{income ? <Amount n={income} currency={view.settings.currency} tone="in" sign /> : null}{spent ? <Amount n={0 - spent} currency={view.settings.currency} sign /> : null}</p> : null}</div>
      <ul className="rows">
        {d.items.map((e) => {
          const s = describe(e, view.byId, account);
          return (
            <Swipe key={e.id + e.rev} entry={e} name={s.title}>
              <a className="item" href={e.kind === 'opening' && e.lines.length === 2 ? `#/account/${e.accounts.find((x) => x !== OPENING)}/edit` : `#/entry/${e.id}`} data-entry={e.id}>
                <EntryBadge e={e} view={view} tone={s.tone} />
                <span className="text"><strong>{s.title}{clips?.get(e.id) ? <span className="clip" title={`${clips.get(e.id)} file${clips.get(e.id) === 1 ? '' : 's'} attached`}><Paperclip size={14} aria-hidden="true" /><span className="sr">, {clips.get(e.id)} file{clips.get(e.id) === 1 ? '' : 's'} attached</span></span> : null}</strong><small>{s.sub}{e.note ? ` · ${e.note}` : ''}{e.who ? ` · ${e.who}` : ''}</small>
                  {s.tag || e.tags.length ? <span className="tags">{s.tag ? <em className="tag">{s.tag}</em> : null}{e.tags.map((t) => <em key={t} className="tag quiet">{t}</em>)}</span> : null}</span>
                <Amount n={s.amount} currency={view.settings.currency} tone={account ? '' : s.tone} sign={account ? false : s.tone === 'in'} />
              </a>
            </Swipe>
          );
        })}
      </ul>
    </div>
    );
  });
}

/* Up and Down move between rows. */
function moveRow(e: KeyboardEvent<HTMLTableSectionElement>): void {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const here = (e.target as Element).closest('tr');
  const next = e.key === 'ArrowDown' ? here?.nextElementSibling : here?.previousElementSibling;
  const link = next?.querySelector('a');
  if (!link) return;
  e.preventDefault();
  link.focus();
}

/* The computer version. An account's table also shows the balance after each entry, like a passbook. */
function EntryTable({ entries, view, account, open, balances }: { entries: Entry[]; view: Overview; account: string; open: string; balances: boolean }) {
  const { currency } = view.settings;
  const name = (id: string): string => view.byId.get(id)?.name ?? '';
  const a = view.byId.get(account);
  const all = !!a && balances && isMoney(a) && a.type !== 'investment' && a.type !== 'thing';
  const now = today();
  const ver = useSyncExternalStore(onFiles, filesVersion);
  const clips = useData(fileCounts, [ver]);
  let left = a ? shown(a, view.balances.get(a.id) ?? 0) : 0;
  return (
    <div className="table-box"><table className={'entries' + (account ? ' passbook' : '')}>
      <thead><tr><th scope="col">Date</th><th scope="col">Details</th><th scope="col" className="col-cat">Category</th><th scope="col" className="col-acc">{account ? 'Other account' : 'Account'}</th><th scope="col" className="num">Amount</th>{all ? <th scope="col" className="num">Balance</th> : null}</tr></thead>
      <tbody onKeyDown={moveRow}>{entries.map((e) => {
        const s = describe(e, view.byId, account);
        const href = e.kind === 'opening' && e.lines.length === 2 ? `#/account/${e.accounts.find((x) => x !== OPENING)}/edit` : `#/entry/${e.id}`;
        const part = (money: boolean, sign: number): string => e.lines.filter((l) => {
          const x = view.byId.get(l.account);
          return !!x && isMoney(x) === money && l.account !== account && (!sign || Math.sign(l.value) === sign);
        }).map((l) => name(l.account)).join(', ');
        const from = part(true, -1);
        const to = part(true, 1);
        const after = left;
        left -= s.amount;
        return (
          <tr key={e.id} className={isNew(e.id) ? 'fresh' : ''} data-entry={e.id} aria-current={e.id === open || undefined} onClick={(x) => (x.target as Element).closest('a') || go(href.slice(1))}>
            <td className="nowrap">{showDate(e.date)}{e.date > now ? <small>Later date</small> : null}</td>
            <td><div className="cell"><EntryBadge e={e} view={view} tone={s.tone} /><span className="text"><a href={href}>{s.title}</a>{clips?.get(e.id) ? <span className="clip" title={`${clips.get(e.id)} file${clips.get(e.id) === 1 ? '' : 's'} attached`}><Paperclip size={14} aria-hidden="true" /><span className="sr">, {clips.get(e.id)} file{clips.get(e.id) === 1 ? '' : 's'} attached</span></span> : null}{e.note || e.who ? <small>{[e.note, e.who].filter(Boolean).join(' · ')}</small> : null}
              {s.tag || e.tags.length ? <span className="tags">{s.tag ? <em className="tag">{s.tag}</em> : null}{e.tags.map((t) => <em key={t} className="tag quiet">{t}</em>)}</span> : null}</span></div></td>
            <td className="col-cat">{part(false, 0) || KIND_NAMES[e.kind]}</td>
            <td className="col-acc">{from && to ? `${from} → ${to}` : from || to || '–'}</td>
            <td className="num"><Amount n={s.amount} currency={currency} tone={account ? (s.amount > 0 ? 'in' : '') : s.tone} sign={account ? true : s.tone === 'in'} /></td>
            {all ? <td className="num"><Amount n={after} currency={currency} /></td> : null}
          </tr>
        );
      })}</tbody>
    </table></div>
  );
}

const PAGE = 50;
const NONE: Filter = {};

export function EntryList({ view, account = '', search = '', filter = NONE, open = '', passbook = false }: { view: Overview; account?: string; search?: string; filter?: Filter; open?: string; passbook?: boolean }) {
  const isWide = useWide();
  const [limit, setLimit] = useKept('limit ' + account + JSON.stringify(filter), PAGE);
  const words = useDeferredValue(search);
  const found = useData(() => listEntries(limit, words, account, view.byId, filter), [limit, words, account, view, filter]);
  if (!found) return <Loading />;
  if (!found.entries.length && account === SORT && !words.trim()) return <p className="empty">Nothing left to sort.</p>;
  if (!found.entries.length) return words.trim() || Object.keys(filter).length ? <p className="empty">No entries match your search.</p> : <EmptyPicture name="plant" title="No entries yet."><p className="empty">Add your first spending or income with the + button.</p></EmptyPicture>;
  return (
    <>
      {isWide ? <EntryTable entries={found.entries} view={view} account={account} open={open} balances={passbook} /> : <Rows entries={found.entries} view={view} account={account} totals={!account && !words.trim() && !Object.keys(filter).some((k) => k !== 'from' && k !== 'to')} more={found.more} />}
      {found.more ? <button type="button" onClick={() => setLimit(limit + PAGE)}>Show more</button> : <p className="soft end">{count(found.entries.length, 'entry', 'entries')} shown. That is all.</p>}
    </>
  );
}

const QUICK: [string, string, Kind[]][] = [
  ['', 'All', []], ['out', 'Spending', ['expense', 'refund', 'write-off']], ['in', 'Income', ['income', 'salary', 'benefit', 'advance-earned']],
  ['move', 'Transfers', ['transfer', 'loan-payment', 'advance-in', 'advance-back', 'lend', 'lent-back', 'borrow']],
];
type Typed = { quick: string; from: string; to: string; kind: string; account: string; tag: string; who: string; least: string; most: string; needs: boolean };
const EMPTY: Typed = { quick: '', from: '', to: '', kind: '', account: '', tag: '', who: '', least: '', most: '', needs: false };

/* beside is true when an entry is open next to this list on a computer. */
export function EntriesPage({ view, account, beside = false, open = '', ask }: { view: Overview; account: string; beside?: boolean; open?: string; ask?: URLSearchParams }) {
  const isWide = useWide();
  const [search, setSearch] = useKept('search', ask?.get('find') ?? '');
  const [t, setT] = useKept<Typed>('filters', { ...EMPTY, from: ask?.get('from') ?? '', to: ask?.get('to') ?? '', account: ask?.get('in') ?? (account === SORT ? '' : account), who: ask?.get('who') ?? '' });
  const set = (p: Partial<Typed>): void => setT({ ...t, ...p });
  const { currency } = view.settings;
  const used = useData(usedWords, []);
  const sort = account === SORT;
  const least = t.least.trim() ? readMoney(t.least, currency, true) : undefined;
  const most = t.most.trim() ? readMoney(t.most, currency, true) : undefined;
  const filter = useMemo<Filter>(() => ({
    ...(t.from && { from: t.from }), ...(t.to && { to: t.to }), ...(t.kind ? { kinds: [t.kind] } : t.quick && { kinds: QUICK.find(([id]) => id === t.quick)![2] }), ...(t.tag && { tag: t.tag }), ...(t.who && { who: t.who }),
    ...(typeof least === 'number' && { least }), ...(typeof most === 'number' && { most }), ...(t.needs && { needsDetails: true }),
  }), [t, least, most]);
  const on = Object.keys(filter).length + (t.account ? 1 : 0) - (t.quick && !t.kind ? 1 : 0);
  /* plain words (9 Dec 2026): "food last month over 500" becomes filters; "Search the words as typed" turns it off */
  /* typed=1: a shop or tag name from Reports, searched as it is */
  const [asTyped, setAsTyped] = useKept('typed', ask?.get('typed') === '1');
  const plain = useMemo(() => (asTyped || sort ? null : readSearch(search, today(), view.accounts.filter((a) => a.type === 'expense' || a.type === 'income'))), [search, asTyped, sort, view]);
  const useFilter = useMemo<Filter>(() => (plain ? { ...filter, ...(plain.from && { from: plain.from, to: plain.to }), ...(plain.least !== undefined && { least: plain.least }), ...(plain.most !== undefined && { most: plain.most }), ...(plain.kinds && { kinds: plain.kinds[0] === 'income' && plain.kinds.length === 1 ? QUICK.find(([id]) => id === 'in')![2] : plain.kinds }) } : filter), [plain, filter]);
  const period = useData(async () => (t.from && t.to && t.from <= t.to && !sort ? entriesBetween(t.from, t.to) : null), [t.from, t.to, sort]);
  const month = periodOf(today());
  const last = moveMonth(month, -1);
  const times: [string, string, string][] = [['All dates', '', ''], ['This month', ...periodRange(month)], ['Last month', ...periodRange(last)]];
  return (
    <>
      <div className="head">{beside ? <h2 className="page-name">{sort ? 'To sort' : 'Entries'}</h2> : <h1 tabIndex={-1}>{sort ? 'To sort' : 'Entries'}</h1>}</div>
      {sort ? <p className="lead">These do not have a reason yet, so they are not counted as income or spending. Open each one and choose what it was for.</p> : <>
        <label className="search"><Search size={20} aria-hidden="true" /><span className="sr">Search entries</span>
          <input type="search" name="search" placeholder={isWide ? 'Search, such as "food last month over 500" (Ctrl+K)' : 'Search, such as "food last month"'} aria-keyshortcuts="Control+K" value={search} onChange={(e) => { setSearch(e.target.value); setAsTyped(false); }} /></label>
        {plain ? <p className="plain-read" data-plain-read role="status"><span>Showing: {plain.shown.join(' · ')}{plain.words ? ` · "${plain.words}"` : ''}</span><button type="button" className="link" onClick={() => setAsTyped(true)}>Search the words as typed</button></p> : null}
        <div className="filter-row scroll-x"><fieldset className="chips kinds-row"><legend className="sr">Type</legend>{QUICK.map(([id, text]) => <label key={id}><input type="radio" name="fquick" value={id} checked={t.quick === id && !t.kind} onChange={() => set({ quick: id, kind: '' })} /><span>{text}</span></label>)}</fieldset>
        <fieldset className="chips times"><legend className="sr">Dates</legend>{times.map(([text, from, to]) => <label key={text}><input type="radio" name="ftime" checked={t.from === from && t.to === to} onChange={() => set({ from, to })} /><span>{text}</span></label>)}</fieldset></div>
        {period ? <dl className="period" data-period><div><dt>Income</dt><dd><Amount n={totalOf(period, view.byId, 'income')} currency={currency} /></dd></div><div><dt>Spending</dt><dd><Amount n={totalOf(period, view.byId, 'expense')} currency={currency} /></dd></div>
          <div><dt>Left</dt><dd><Amount n={totalOf(period, view.byId, 'income') - totalOf(period, view.byId, 'expense')} currency={currency} /></dd></div></dl> : null}
        {period ? <p className="help period-note">Totals for all entries from {showDate(t.from)} to {showDate(t.to)}.</p> : null}
        <details className="more filters"><summary>Filters{on ? ` (${on} used)` : ''}</summary>
          <div className="grid">
            <When label="From date" name="ffrom" required={false} value={t.from} set={(from) => set({ from })} />
            <When label="To date" name="fto" required={false} value={t.to} set={(to) => set({ to })} />
            <Choose label="Account or category" name="faccount" empty="All" value={t.account} set={(x) => set({ account: x })} options={choices(view.accounts, (a) => groupOf(a.type) !== 'system', t.account)} />
            <Field label="Type of entry">{(id) => <select id={id} name="fkind" value={t.kind} onChange={(e) => set({ kind: e.target.value })}><option value="">All</option>{KINDS.map((k: Kind) => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}</select>}</Field>
            <Money label="Lowest amount" name="fleast" currency={currency} value={t.least} set={(x) => set({ least: x })} />
            <Money label="Highest amount" name="fmost" currency={currency} value={t.most} set={(x) => set({ most: x })} />
            <Field label="Tag">{(id) => <select id={id} name="ftag" value={t.tag} onChange={(e) => set({ tag: e.target.value })}><option value="">All</option>{(used?.tags ?? []).map((x) => <option key={x}>{x}</option>)}</select>}</Field>
            <Field label="Who paid or received it">{(id) => <select id={id} name="fwho" value={t.who} onChange={(e) => set({ who: e.target.value })}><option value="">Anyone</option>{(used?.who ?? []).map((x) => <option key={x}>{x}</option>)}</select>}</Field>
          </div>
          <Tick name="fneeds" label="Only entries that need details" on={t.needs} set={(needs) => set({ needs })} />
          {least === null || most === null ? <p className="problem" role="alert">Type the amount as a number, such as 1,250.</p> : null}
          {on ? <button type="button" onClick={() => setT({ ...EMPTY, quick: t.quick })}>Clear filters</button> : null}
        </details>
      </>}
      <h2 className="sr">List of entries</h2>
      <EntryList key={JSON.stringify(useFilter) + t.account + (plain?.account ?? '')} view={view} account={sort ? SORT : plain?.account || t.account} search={plain ? plain.words : search} filter={sort ? NONE : useFilter} open={open} />
    </>
  );
}

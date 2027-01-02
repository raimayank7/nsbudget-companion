/* Small parts shared by all the screens. */
import { note } from '../core/problems';
import { Check, CheckCircle2, ChevronDown, CircleHelp, Ellipsis, Plus, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type DependencyList, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { apply, newId, onChange, undo, type Result } from '../core/db';
import { PlainError, RuleError, type Account, type AccountType } from '../core/model';
import { isSum, sumText } from '../core/calc';
import { everyday } from '../core/hinglish';
import { showMoney, symbol } from '../core/money';
import { CalculatorButton } from './Calculator';
import { whichPlace } from '../install';
import { typeName } from './entry';
import { Mark } from './icons';
import { atOnce, buzz, change, feel, loads, type Move, onceReady, takeMove } from './motion';
import { Sheet, shut } from './Sheet';

/* ---- Pages. The address after # chooses the page, so the Back button works. ---- */

/* Counts how many pages were opened before this one. Back then never closes the app by accident. */
let depth = 0;
let replacing = false;
const depthHere = (): unknown => (history.state as { depth?: unknown } | null)?.depth;
if (typeof depthHere() === 'number') depth = depthHere() as number;
else history.replaceState({ depth }, '');
addEventListener('hashchange', () => {
  const here = depthHere();
  if (typeof here === 'number') depth = here;
  else {
    if (!replacing) depth++;
    history.replaceState({ depth }, '');
  }
  replacing = false;
  show();
});

/* The page being shown. It changes a moment after the address, once the new page is ready. */
const address = (): string => location.hash.slice(1) || '/';
const pageOf = (key: string): string => key.split('?')[0]!.split('/')[1] ?? '';
let shown = address();
let shownDepth = depth;
const watchPage = new Set<() => void>();
const onHash = (f: () => void): (() => void) => {
  watchPage.add(f);
  return () => watchPage.delete(f);
};
const TABS = ['', 'entries', 'reports', 'accounts', 'more'];

function moveFor(from: string, to: string, by: number): Move {
  const [a, b] = [pageOf(from), pageOf(to)];
  if (a === b && by === 0) return 'tab';
  if (b === 'new' && a !== 'new') return 'up';
  if (a === 'new') return 'down';
  if (TABS.includes(a) && TABS.includes(b)) return 'tab';
  return by < 0 ? 'back' : by > 0 ? 'open' : 'tab';
}

/* iPhones already move the screen when someone swipes back from its edge. */
let moved = false;
addEventListener('popstate', (e) => {
  moved = (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true;
});

/* Back returns to the same place, with the same search and filters. Opening a page again starts it fresh. */
history.scrollRestoration = 'manual';
const places = new Map<number, number>();
const kept = new Map<string, unknown>();
let returning = false;
const forget = (from: number): void => {
  for (const k of kept.keys()) if (Number(k.split('|')[0]) >= from) kept.delete(k);
  for (const k of places.keys()) if (k >= from) places.delete(k);
};
export const isReturning = (): boolean => returning;
export function returnToPlace(): void {
  const y = places.get(shownDepth) ?? 0;
  if (returning && y) onceReady(() => scrollTo(0, y));
}

function show(): void {
  const to = address();
  if (to === shown && depth === shownDepth) return;
  places.set(shownDepth, scrollY);
  /* The address is read again here. If two changes are close together, the first can finish last. */
  const update = (): void => {
    const now = address();
    if (now === shown && depth === shownDepth) return;
    const by = depth - shownDepth;
    returning = by < 0;
    if (by > 0 || (by === 0 && pageOf(now) !== pageOf(shown))) forget(depth);
    shown = now;
    shownDepth = depth;
    watchPage.forEach((f) => f());
  };
  if (moved) atOnce(update);
  else change(takeMove(moveFor(shown, to, depth - shownDepth)), update);
  moved = false;
}

/* Like useState, but Back brings the value back too. */
export function useKept<T>(name: string, start: T): [T, (v: T) => void] {
  const [key] = useState(() => `${shownDepth}|${pageOf(shown)}|${name}`);
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : start));
  return [value, (v) => {
    kept.set(key, v);
    setValue(() => v);
  }];
}

export type Route = { key: string; page: string; id: string; more: string; ask: URLSearchParams };
export function useRoute(): Route {
  const key = useSyncExternalStore(onHash, () => shown);
  const [path = '', ask = ''] = key.split('?');
  const [, page = '', id = '', more = ''] = path.split('/');
  return { key, page, id, more, ask: new URLSearchParams(ask) };
}
export function go(to: string): void {
  location.hash = to;
}
/* Opens a page in place of this one, so Back does not return to a finished form. */
export function swap(to: string): void {
  replacing = '#' + to !== location.hash;
  location.replace('#' + to);
}

export function back(otherwise: string): void {
  if (depth > 0) history.back();
  else swap(otherwise);
}

/* Computers have room for tables, and for a list beside the details. */
const wide = matchMedia('(min-width: 1200px)');
const onWide = (f: () => void): (() => void) => {
  wide.addEventListener('change', f);
  return () => wide.removeEventListener('change', f);
};
export const useWide = (): boolean => useSyncExternalStore(onWide, () => wide.matches);

/* ---- Data ---- */

/* Asks the screens to load again after a change that is not in the budget itself, such as a new backup. */
const screens = new Set<() => void>();
export function refresh(): void {
  screens.forEach((f) => f());
}

/* Loads again after every saved change. A slow older load never replaces a newer one. */
export function useData<T>(load: () => Promise<T>, deps: DependencyList): T | undefined {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let on = true;
    let turn = 0;
    const get = (): void => {
      const mine = ++turn;
      const job = load();
      loads(job);
      job.then((v) => on && mine === turn && setValue(() => v), (e) => on && mine === turn && setError(e ?? new Error('Load failed')));
    };
    get();
    const stop = onChange(get);
    screens.add(get);
    return () => {
      on = false;
      screens.delete(get);
      stop();
    };
  }, deps);
  if (error) throw error;
  return value;
}

/* Typed text is kept while the app is open, even if the person goes to another page and comes back. */
const drafts = new Map<string, unknown>();
export const clearDrafts = (): void => drafts.clear();
addEventListener('beforeunload', (e) => {
  if (drafts.size) e.preventDefault();
});
export function useDraft<T extends object>(key: string, start: () => T): { value: T; set: (p: Partial<T>) => void; clear: (next?: T) => void; changed: boolean } {
  const [value, setValue] = useState<T>(() => (drafts.get(key) as T | undefined) ?? start());
  const now = useRef(value);
  return {
    value,
    changed: drafts.has(key),
    set: (p) => {
      now.current = { ...now.current, ...p };
      drafts.set(key, now.current);
      setValue(now.current);
    },
    clear: (next) => {
      drafts.delete(key);
      now.current = next ?? start();
      setValue(now.current);
    },
  };
}

/* Less-used screens load after Home is ready. They are also saved for offline use, like the rest of the app. */
const waiting: (() => Promise<unknown>)[] = [];
export const loadLater = (): void => waiting.splice(0).forEach((f) => void f().catch(() => undefined));
/* With early = false, it loads only when someone opens it. */
export function later<P extends object>(get: () => Promise<(p: P) => ReactNode>, early = true): (p: P) => ReactNode {
  let Part: ((p: P) => ReactNode) | null = null;
  const load = async (): Promise<(p: P) => ReactNode> => (Part ??= await get());
  if (early) waiting.push(load);
  return function Later(p: P) {
    const part = useData(async () => ({ Part: await load() }), []);
    const Ready = Part ?? part?.Part;
    return Ready ? <Ready {...p} /> : <Loading />;
  };
}

/* ---- Messages ---- */

let message = { n: 0, text: '', batch: '' };
const watching = new Set<() => void>();
/* batch is a save that can be undone from the message. */
/* The Companion says where a change is saved, so "saved" never means only on the computer. */
let words: (text: string) => string = (text) => text;
export function setWords(f: (text: string) => string): void {
  words = f;
}
export const lastBatch = (): string => message.batch;
export function say(text: string, batch = ''): void {
  message = { n: message.n + 1, text: words(text), batch };
  watching.forEach((f) => f());
  if (/saved|added|Trash|undone/i.test(text)) buzz(12);
}

/* The entry saved last is marked for a moment, so it is easy to find in the list. */
let latest = { id: '', at: 0 };
export const markNew = (id: string): void => void (latest = { id, at: Date.now() });
export const isNew = (id: string): boolean => id === latest.id && Date.now() - latest.at < 4000;
export function Messages() {
  const m = useSyncExternalStore((f) => {
    watching.add(f);
    return () => watching.delete(f);
  }, () => message);
  useEffect(() => {
    if (!m.text) return;
    /* short, like an Android snackbar (owner, 12 Dec 2026: Undo stayed too long, and a deleted item is in Trash anyway) */
    const t = setTimeout(() => say(''), m.text.length > 60 ? 6000 : 4000);
    return () => clearTimeout(t);
  }, [m]);
  return (
    /* one bar with the message and Undo inside it, like an Android snackbar (owner, 12 Dec 2026: two boxes looked like two pop-ups).
       Tapping the message closes it early. */
    <div className="toast"><div role="status" data-toast className={m.text ? 'snack' : undefined}>{m.text ? <p key={m.n} className={m.text.length > 60 ? 'long' : undefined} onClick={() => say('')}>{/saved|added|undone/i.test(m.text) && !/\bnot\b/i.test(m.text) ? <CheckCircle2 size={20} aria-hidden="true" /> : null}<span>{m.text}</span>
      {m.batch ? <button type="button" className="plain-button" data-undo onClick={(e) => { e.stopPropagation(); void undo(m.batch).then((r) => say(r.ok ? 'Change undone.' : r.text), () => say('That could not be undone. Nothing was changed.')); }}>Undo</button> : null}</p> : null}</div></div>
  );
}

export function problemText(e: unknown): string {
  if (e instanceof PlainError) return e.message;
  note(String((e as Error)?.message ?? e));   /* not the person's mistake: kept in the problem log */
  if ((e as Error)?.name === 'QuotaExceededError') return 'This device does not have enough free storage. Nothing was changed. Free some space and try again.';
  return 'That did not work. Nothing was changed. Try again, or close and open the app.';
}

/* Throws the reason if a save was refused. */
export function saved(r: Result): void {
  if (!r.ok) throw new RuleError(r.text);
}

/* Runs one job at a time, so a double tap cannot do something twice. */
export function useJob(): { busy: string; problem: string; run: (text: string, job: () => Promise<void>) => Promise<boolean>; setProblem: (t: string) => void } {
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const working = useRef(false);
  return {
    busy, problem, setProblem,
    run: async (text, job) => {
      if (working.current) return false;
      working.current = true;
      setBusy(text);
      setProblem('');
      try {
        await job();
        return true;
      } catch (e) {
        setProblem(problemText(e));
        return false;
      } finally {
        working.current = false;
        setBusy('');
      }
    },
  };
}

export const Problem = ({ text }: { text: string }) => <p role="alert" className={text ? 'problem' : 'none'} data-problem>{text}</p>;
/* Grey shapes show where the page will be. They appear only if it takes more than a moment. */
export const Loading = ({ text = 'Opening…' }: { text?: string }) => <div className="opening"><span className="sr">{text}</span><i /><i /><i /><i /></div>;
export const Busy = ({ text }: { text: string }) => <p role="status" className={text ? 'soft' : 'none'} data-busy={text ? '1' : undefined}>{text}</p>;

/* ---- Form parts ---- */

export function Field({ label, help, children }: { label: string; help?: ReactNode; children: (id: string, helpId: string | undefined) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id, help ? id + 'h' : undefined)}
      {help ? <p className="help" id={id + 'h'}>{help}</p> : null}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: string; help?: ReactNode; value: string; set: (v: string) => void; ref?: Ref<HTMLInputElement> };
export function Text({ label, help, set, ...rest }: InputProps) {
  return <Field label={label} help={help}>{(id, h) => <input id={id} aria-describedby={h} autoComplete="off" maxLength={80} {...rest} onChange={(e) => set(e.target.value)} />}</Field>;
}

/* Sums such as 500+50 are worked out when someone leaves the box or presses Enter. */
export function Money({ label, help, currency, set, pad = 0, ...rest }: InputProps & { currency: string; pad?: number }) {
  const finish = (): boolean => {
    const done = isSum(rest.value) ? sumText(rest.value, currency) : null;
    if (done === null) return false;
    set(done);
    return true;
  };
  return (
    <Field label={label} help={help}>{(id, h) => (
      <div className="money"><span aria-hidden="true">{symbol(currency).trim()}</span>
        <input id={id} aria-describedby={h} inputMode="decimal" autoComplete="off" maxLength={60} placeholder="0.00" {...rest} onChange={(e) => set(e.target.value)} onBlur={finish} onKeyDown={(e) => {
          /* Ctrl+S saves from inside the box: the sum is worked out and drawn first, so Save sees the result */
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') flushSync(() => void finish());
          else if (e.key === 'Enter' && finish()) e.preventDefault();
        }} />
        <CalculatorButton value={rest.value} set={set} currency={currency} label={label} pad={pad} /></div>)}
    </Field>
  );
}

export const When = ({ label = 'Date', ...rest }: Omit<InputProps, 'label'> & { label?: string }) => <Text label={label} type="date" min="1900-01-01" max="2199-12-31" required {...rest} />;

/* Less-used fields behind one tap (owner 11 Dec 2026: forms felt complicated). It opens by itself when something inside is
   filled, and remembers on this device whether the person keeps it open, so someone who always needs it sees it open. */
const moreKey = (name: string): string => 'nsbudget-more-' + name;
export function More({ name, label = 'More options', open, children, data }: { name: string; label?: string; open?: boolean; children: ReactNode; data?: string }) {
  const kept = typeof localStorage !== 'undefined' && localStorage.getItem(moreKey(name)) === '1';
  /* once filled it stays open: clearing the last box must not close the section while the person is in it */
  const filled = useRef(false);
  if (open) filled.current = true;
  return (
    <details className="more" data-more={name} {...(data ? { [data]: '' } : {})} open={filled.current || kept || undefined}>
      {/* only the person's own tap is remembered, not an opening because something inside was filled */}
      <summary onClick={(e) => { const was = (e.currentTarget.parentElement as HTMLDetailsElement).open; try { localStorage.setItem(moreKey(name), was ? '0' : '1'); } catch { /* private mode */ } }}>{label}</summary>
      {children}
    </details>
  );
}

/* sw: an on/off setting, drawn as a switch at the end of its row (owner 2 Jan 2027); without it, a tick box for forms and lists */
export function Tick({ label, help, on, set, name, sw }: { label: ReactNode; help?: string; on: boolean; set: (v: boolean) => void; name?: string; sw?: boolean }) {
  const id = useId();
  return (
    <label className={sw ? 'tick sw' : 'tick'}>
      <input type="checkbox" role={sw ? 'switch' : undefined} name={name} checked={on} aria-describedby={help ? id : undefined} onChange={(e) => set(e.target.checked)} />
      <span>{label}{help ? <small id={id}>{help}</small> : null}</span>
    </label>
  );
}

/* Short help that opens only when someone wants it. */
export const Info = ({ title = 'How this works', children }: { title?: string; children: ReactNode }) => (
  <details className="info"><summary><CircleHelp size={17} aria-hidden="true" /> {title}</summary>{children}</details>
);

/* Opens a searchable list with icons. quick shows a few choices as tiles first. */
/* add: the pick list also offers "Add a new category" of that type, saved at once and chosen (owner 4 Dec 2026). */
export function Choose({ label, help, name, value, set, options, empty = 'Choose…', quick, add }: {
  label: string; help?: ReactNode; name: string; value: string; set: (v: string) => void; options: Account[]; empty?: string; quick?: Account[];
  add?: { type: AccountType; currency: string };
}) {
  const id = useId();
  const sheet = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  useEffect(() => {
    if (!open) return;
    /* On a phone, the keyboard opens only when someone taps the search box. */
    if (matchMedia('(pointer: fine)').matches) search.current?.focus();
  }, [open]);
  const now = options.find((a) => a.id === value);
  const words = find.trim().toLowerCase();
  /* everyday Hindi and Hinglish words find the category too: doodh or kirana finds Groceries, bijli finds Electricity (review 17 Dec 2026) */
  const alts = words ? everyday(words).split(' ').filter((w) => w.length > 3 && !words.includes(w)) : [];
  const found = words ? options.filter((a) => { const n = `${a.name} ${typeName(a.type)}`.toLowerCase(); return n.includes(words) || alts.some((w) => n.includes(w)); }) : options;
  const types = [...new Set(found.map((a) => a.type))];
  const choose = (v: string): void => {
    buzz();
    set(v);
    shut(sheet.current);
  };
  const tiles = quick && quick.length > 2 ? (now && !quick.slice(0, 7).includes(now) ? [...quick.slice(0, 6), now] : quick.slice(0, 7)) : null;
  const row = (a: Account) => (
    <li key={a.id}><button type="button" className="option" data-option={a.name} aria-current={a.id === value || undefined} onClick={() => choose(a.id)}>
      <Mark name={a.name} from={a.from} type={a.type} look={a.look} /><span>{a.name}</span>{a.id === value ? <Check size={20} aria-hidden="true" /> : null}</button></li>
  );
  const open_ = { type: 'button', name, value, ref: field, 'aria-haspopup': 'dialog', onClick: () => setOpen(true) } as const;
  return (
    <div className="field">
      <span className="name" id={id + 'l'}>{label}</span>
      {tiles ? (
        <div className="tiles" role="group" aria-labelledby={id + 'l'}>
          {tiles.map((a) => <button key={a.id} type="button" className="tile" data-tile={a.name} aria-pressed={a.id === value} onClick={() => {
            buzz();
            set(a.id);
          }}><Mark name={a.name} from={a.from} type={a.type} look={a.look} /><span>{a.name}</span></button>)}
          <button {...open_} className="tile" aria-label={`More choices: ${label}`}><span className="badge"><Ellipsis size={20} aria-hidden="true" /></span><span aria-hidden="true">More</span></button>
        </div>
      ) : (
        <button {...open_} className={'picker' + (now ? '' : ' blank')} aria-labelledby={`${id}l ${id}v`} aria-describedby={help ? id + 'h' : undefined}>
          {now ? <Mark name={now.name} from={now.from} type={now.type} look={now.look} /> : null}<span id={id + 'v'}>{now?.name ?? empty}</span><ChevronDown size={18} aria-hidden="true" />
        </button>
      )}
      {help ? <p className="help" id={id + 'h'}>{help}</p> : null}
      {open ? (
        <Sheet title={label} box={sheet} onClose={() => {
          setOpen(false);
          setFind('');
          field.current?.focus({ preventScroll: true });
        }}>
            {options.length > 7 ? <label className="search"><Search size={20} aria-hidden="true" /><span className="sr">Search</span><input ref={search} type="search" data-find placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (words && found.length === 1) choose(found[0]!.id);
              }} /></label> : null}
            <div className="sheet-list">
              {empty !== 'Choose…' && !words ? <ul className="plain"><li><button type="button" className="option" data-option={empty} aria-current={!value || undefined} onClick={() => choose('')}><span>{empty}</span>{value ? null : <Check size={20} aria-hidden="true" />}</button></li></ul> : null}
              {types.map((t) => <div key={t}>{types.length > 1 ? <h3>{typeName(t)}</h3> : null}<ul className="plain">{found.filter((a) => a.type === t).map(row)}</ul></div>)}
              {found.length ? null : <p className="empty" role="status">{options.length ? 'No matches.' : 'There is nothing to choose yet.'}</p>}
            </div>
            {add ? <AddChoice add={add} start={found.length ? '' : find.trim()} done={(id) => choose(id)} /> : null}
        </Sheet>
      ) : null}
    </div>
  );
}

/* A new category (or income reason) typed inside a pick list. It is saved at once, like one made in Categories,
   and can be renamed or hidden there later. */
function AddChoice({ add, start, done }: { add: { type: AccountType; currency: string }; start: string; done: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const what = add.type === 'income' ? 'income category' : 'category';
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  const save = async (): Promise<void> => {
    const name = text.trim();
    if (!name) return setProblem(`Type a name for the new ${what}.`);
    if (name.length > 60) return setProblem('Use a shorter name, up to 60 letters.');
    setBusy(true);
    setProblem('');
    const id = newId();
    try {
      saved(await apply(newId(), [{ do: 'account.add', id, fields: { name, type: add.type, currency: add.currency, from: '', locked: false, hidden: false, note: '' } }]));
      say(`${name} added.`);
      done(id);
    } catch (e) {
      setProblem(e instanceof RuleError ? e.message.replace('an account with this name and type', `a ${what} with this name`) : 'It could not be added. Try again.');
      setBusy(false);
    }
  };
  if (!open) return <div className="add-choice"><button type="button" className="option" data-add-choice onClick={() => {
    setText(start);
    setOpen(true);
  }}><span className="badge c1"><Plus size={18} aria-hidden="true" /></span><span>{start ? `Add "${start}" as a new ${what}` : `Add a new ${what}`}</span></button></div>;
  return (
    <div className="add-choice open">
      <label className="name" htmlFor="add-choice">Name of the new {what}</label>
      <div className="row tight"><input id="add-choice" ref={box} value={text} maxLength={60} autoComplete="off" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void save();
        }
      }} /><button type="button" className="main" disabled={busy} onClick={() => void save()}>Add</button></div>
      <p className="help">To rename or hide categories later, open Accounts › Categories.</p>
      {problem ? <p className="problem" role="alert">{problem}</p> : null}
    </div>
  );
}

/* Asks before doing something important. The question appears in place of the button. */
export function Ask({ button, question, yes, act, danger, disabled, main, link }: { button: ReactNode; question: string; yes: string; act: () => void; danger?: boolean; disabled?: boolean; main?: boolean; link?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  useEffect(() => {
    if (open) box.current?.focus();
    else if (was.current) first.current?.focus();
    was.current = open;
  }, [open]);
  if (!open) return <button type="button" ref={first} className={link ? 'link' : main ? 'main' : danger ? 'danger' : ''} disabled={disabled} onClick={() => setOpen(true)}>{button}</button>;
  return (
    <div className="ask" role="group" aria-label={question} tabIndex={-1} ref={box} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } }}>
      <p>{question}</p>
      <div className="row">
        <button type="button" className={danger ? 'danger full' : 'main'} disabled={disabled} onClick={() => {
          setOpen(false);
          act();
        }}>{yes}</button>
        <button type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}

export function Amount({ n, currency, tone, sign }: { n: number; currency: string; tone?: string; sign?: boolean }) {
  const text = (sign && n > 0 ? '+' : '') + showMoney(n, currency).replace('-', '−⁠');
  const [, whole, small] = /^(.*\d)(\.\d+\D*)$/.exec(text) ?? ['', text, ''];
  return <span className={'amount' + (tone ? ' ' + tone : '')}>{whole}{small && (feel('zeros') || !/^\.0+$/.test(small)) ? <span className="paise">{small}</span> : null}</span>;
}

export const count = (n: number, one: string, many = one + 's'): string => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export function showTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/* ---- Files ---- */

export function stamp(now = new Date()): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
}

/* iPhone and iPad share the file, so it can be saved to Files or iCloud Drive (they keep downloads hidden away). Android and
   computers download it to the Downloads folder with its real name. Chrome on Android refuses to share a file whose ending it
   does not know, such as .nsbudget (Android emulator test, 12 Dec 2026), but downloads it normally, and Android shows it in its
   notifications like any app's file. */
export async function giveFile(name: string, parts: BlobPart, type: string): Promise<{ given: boolean; text: string }> {
  const file = new File([parts], name, { type });
  let unsure = false;
  if (whichPlace() === 'ios' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return { given: true, text: 'The file was passed to the app you chose. Check that it was saved there.' };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { given: false, text: 'The file was not saved because sharing was closed.' };
      unsure = true;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  /* sharing failed on iPhone or iPad: a download there may save nothing, so it is not counted as saved */
  if (unsure) return { given: false, text: 'Sharing did not open, so the file was sent to your downloads. Check that it is there, or try again.' };
  return { given: true, text: whichPlace() === 'android' ? `Saved in Downloads as ${name}.` : 'The file was sent to your downloads. Check that it is there.' };
}

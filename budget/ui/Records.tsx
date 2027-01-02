/* Trash and the history of changes. */
import { useState } from 'react';
import { apply, emptyTrash, newId, undo, type Command, type HistoryRow, type Thing } from '../core/db';
import type { Extra } from '../core/extras';
import type { Account, Entry, Settings, Value } from '../core/model';
import { showDate, showMoney } from '../core/money';
import { monthName } from './Plans';
import { listHistory, listTrash, type Change, type Overview } from '../core/read';
import { describe, KIND_NAMES, typeName } from './entry';
import { Ask, Busy, count, Loading, Problem, saved, say, showTime, useData, useJob } from './kit';

type Kind = 'entry' | 'account' | 'value' | 'extra';

const EXTRAS: Record<Extra['kind'], string> = { plan: 'Budget', repeat: 'Bill or saved entry', due: 'Bill date', goal: 'Goal', payee: 'Saved name', past: 'Older payment', holding: 'Investment', auto: 'Worked out by NSBudget', payinfo: 'Payment details', note: 'Note', register: 'Daily register', policy: 'Insurance policy', wish: 'Wishlist item',
  shagun: 'Shagun', warranty: 'Warranty', staff: 'House help', tenant: 'Tenant', vehicle: 'Vehicle', pocket: 'Pocket money',
  committee: 'Committee', cylinder: 'Gas cylinder', meter: 'Meter', lent: 'Lent or borrowed thing', event: 'Function', medicine: 'Medicine' };

function extraLine(x: Extra, view: Overview): string {
  const { currency } = view.settings;
  const name = (id: string): string => (id === 'all' ? 'All spending' : view.byId.get(id)?.name ?? 'Account');
  if (x.kind === 'plan') return `${name(x.data.account)}, ${x.data.amount ? showMoney(x.data.amount, currency) : 'stopped'} from ${monthName(x.data.from)}`;
  if (x.kind === 'due') {
    const bill = view.extras.find((b) => b.id === x.data.repeat);
    return `${bill?.kind === 'repeat' ? bill.data.name : 'Bill'}, ${showDate(x.data.date)}, ${{ paid: 'marked as paid', settled: 'marked as already added', skipped: 'skipped' }[x.data.what]}`;
  }
  if (x.kind === 'goal') return `${x.data.name}, ${showMoney(x.data.target, currency)}`;
  if (x.kind === 'past') return `${name(x.data.account)}, ${showMoney(x.data.paid, currency)} on ${showDate(x.data.date)}`;
  if (x.kind === 'holding') return `${x.data.name}, ${showMoney(x.data.value, currency)}`;
  if (x.kind === 'payinfo') return `Payment details of ${name(x.data.account)}`;
  if (x.kind === 'register' || x.kind === 'policy') return x.data.name;
  if (x.kind === 'wish') return `${x.data.name}, ${showMoney(x.data.price, currency)}`;
  if (x.kind === 'lent') return `${x.data.thing}, ${x.data.dir === 'lent' ? 'lent to' : 'borrowed from'} ${x.data.person}`;
  if (x.kind === 'medicine') return x.data.name + (x.data.forWho ? ` (${x.data.forWho})` : '');
  if (x.kind === 'shagun') return `${x.data.side === 'gave' ? 'Gave' : 'Got'} ${x.data.amount ? showMoney(x.data.amount, currency) : x.data.gift}, ${x.data.person}`;
  if (x.kind === 'note') return x.data.title.trim() || x.data.body.trim().split('\n')[0]!.slice(0, 60) || x.data.items[0]?.t || 'Note';
  return x.data.name;
}

/* Shows only what changed. Names, dates and amounts are written in plain words. */
function extraDetails(x: Extra, y: Extra, view: Overview): string[] {
  const { currency } = view.settings;
  const LABELS: Record<string, string> = {
    name: 'Name', amount: 'Amount', from: x.kind === 'plan' ? 'Starts in' : 'Group', carry: 'Carry over', warn: 'Warning', every: 'How often', step: 'Repeat every', start: 'First date', end: 'Last date', what: 'Marked as',
    target: 'Goal amount', by: 'Date', note: 'Note', links: 'Linked accounts', account: 'Account or category', paid: 'Paid', cost: 'Cost, or interest and fees', units: 'Units', value: 'Value', date: 'Date', entry: 'Entry details',
    price: 'Price', premium: 'Premium', cover: 'Cover', rent: 'Rent', deposit: 'Deposit', pay: 'Pay', rate: x.kind === 'register' ? 'Price of one' : 'Interest rate', allowance: 'Pocket money',
    plan: 'Budget', goal: 'Goal amount', topup: 'Top-up', topupCap: 'Top-up limit', share: 'Share', ret: 'Expected return', other: 'Category', into: 'Goes into', repeat: 'Bill',
  };
  const MONEY = ['amount', 'target', 'paid', 'cost', 'value', 'price', 'premium', 'cover', 'rent', 'deposit', 'pay', 'allowance', 'plan', 'goal', 'topupCap', 'share'];
  const VALUES: Record<string, string> = { no: 'No', left: 'Money left', both: 'Money left or overspent', none: 'When needed', day: 'Days', week: 'Weeks', month: 'Months', year: 'Years', paid: 'Paid', settled: 'Already added', skipped: 'Skipped' };
  const word = (k: string, v: unknown, data: Record<string, unknown>): string => {
    if (v === undefined) return 'empty';
    if (typeof v === 'number') {
      /* percents are saved times 100 */
      if ((k === 'rate' && x.kind === 'auto') || k === 'ret' || (k === 'topup' && data.topupHow !== 'amount')) return `${v / 100}%`;
      return MONEY.includes(k) || k === 'rate' || k === 'topup' ? showMoney(v, currency) : k === 'warn' && x.kind === 'plan' ? `${v}%` : String(v);
    }
    const s = String(v);
    if (['account', 'other', 'into'].includes(k)) return s === 'all' ? 'All spending' : view.byId.get(s)?.name ?? (s || 'None');
    if (k === 'repeat') {
      const bill = view.extras.find((b) => b.id === s);
      return bill?.kind === 'repeat' ? bill.data.name : s ? 'A bill' : 'None';
    }
    if (k === 'from' && x.kind === 'plan') return monthName(s);
    if (['carry', 'every', 'what'].includes(k)) return VALUES[s] ?? s;
    return /^\d{4}-\d\d-\d\d$/.test(s) ? showDate(s) : s || 'empty';
  };
  const [a, b] = [x.data, y.data] as unknown as Record<string, unknown>[];
  return [...new Set([...Object.keys(a!), ...Object.keys(b!)])].filter((k) => JSON.stringify(a![k]) !== JSON.stringify(b![k]))
    .map((k) => (typeof a![k] === 'object' || typeof b![k] === 'object' || (k === 'entry' && x.kind !== 'due') ? `${LABELS[k] ?? 'Details'} changed.` : `${LABELS[k] ?? 'Details'}: ${word(k, a![k], a!)} → ${word(k, b![k], b!)}`));
}

/* One item in plain words. The Companion uses this for changes that need a choice. */
export const thingLine = (kind: HistoryRow['item'], x: Thing, view: Overview): string => (kind === 'extra' ? `${EXTRAS[(x as Extra).kind]}: ` : '') + line(kind, x, view);

function line(kind: HistoryRow['item'], x: Thing, view: Overview): string {
  const { currency } = view.settings;
  if (kind === 'entry') {
    const e = x as Entry;
    const s = describe(e, view.byId);
    return `${s.title}, ${showMoney(Math.abs(s.amount), currency)}, ${showDate(e.date)}`;
  }
  if (kind === 'account') {
    const { name, type } = x as Account;
    return name === typeName(type) ? name : `${name} (${typeName(type)})`;
  }
  if (kind === 'value') return `${view.byId.get((x as Value).account)?.name ?? 'Account'}, ${showMoney((x as Value).value, currency)} on ${showDate((x as Value).date)}`;
  if (kind === 'extra') return extraLine(x as Extra, view);
  return `${(x as Settings).name}, ${(x as Settings).currency}`;
}

export function TrashPage({ view, canDelete }: { view: Overview; canDelete: boolean }) {
  const t = useData(listTrash, []);
  const job = useJob();
  if (!t) return <Loading />;
  const total = t.entries.length + t.accounts.length + t.values.length + t.extras.length;
  const act = (kind: Kind, what: 'restore' | 'purge', x: { id: string; rev: string }): void => void job.run('', async () => {
    saved(await apply(newId(), [{ do: `${kind}.${what}`, id: x.id, rev: x.rev } as Command]));
    say(what === 'restore' ? 'Restored.' : 'Deleted forever.');
  });
  const list = (kind: Kind, title: string, items: (Entry | Account | Value | Extra)[]) => (items.length ? (
    <section key={kind} aria-label={title}>
      <h2>{title}</h2>
      <ul className="rows simple">{items.slice(0, 200).map((x) => (
        <li key={x.id} data-trash={x.id}>
          <span className="text">{kind === 'extra' ? `${EXTRAS[(x as Extra).kind]}: ` : ''}{line(kind, x, view)}<small>Moved here {showTime(x.trashedAt!)}</small></span>
          <span className="row tight">
            <button type="button" disabled={!!job.busy} onClick={() => act(kind, 'restore', x)}>Restore</button>
            {canDelete ? <Ask button="Delete" danger question="Delete this forever? This cannot be undone." yes="Delete forever" disabled={!!job.busy} act={() => act(kind, 'purge', x)} /> : null}
          </span>
        </li>))}</ul>
      {items.length > 200 ? <p className="soft">Showing the latest 200 of {items.length.toLocaleString('en-IN')}.</p> : null}
    </section>
  ) : null);
  return (
    <>
      <h1 tabIndex={-1}>Trash</h1>
      <p className="lead">Items stay here until you restore them or {canDelete ? 'delete them forever' : 'delete them forever on your phone'}. They are not counted in your totals.</p>
      <Busy text={job.busy} /><Problem text={job.problem} />
      {total ? null : <p className="empty">Trash is empty.</p>}
      {list('entry', 'Entries', t.entries)}{list('account', 'Accounts and categories', t.accounts)}{list('value', 'Values', t.values)}{list('extra', 'Budgets, bills, goals and other saved items', t.extras)}
      {total && canDelete ? <Ask button="Empty Trash" danger question={`Delete ${count(total, 'item')} forever? This cannot be undone. Older backups may still have them.`} yes="Delete all forever" disabled={!!job.busy} act={() => void job.run('Emptying Trash…', async () => {
        saved(await emptyTrash());
        say('Trash is empty.');
      })} /> : null}
    </>
  );
}

/* ---- History ---- */

const THING = { entry: 'Entry', account: 'Account', value: 'Value', extra: 'Saved item', settings: 'Budget settings' };
const DONE = { add: 'added', edit: 'changed', trash: 'moved to Trash', restore: 'restored', purge: 'deleted forever' };

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function details(r: Pick<Change['rows'][number], 'item' | 'what' | 'before' | 'now'>, view: Overview): string[] {
  const { before: a, now: b } = r;
  if (r.what !== 'edit' || !a || !b) return [];
  const out: string[] = [];
  const note = (name: string, x: unknown, y: unknown): void => {
    if (x !== y) out.push(`${name}: ${String(x) || 'empty'} → ${String(y) || 'empty'}`);
  };
  const { currency } = view.settings;
  const yes = (v: boolean): string => (v ? 'Yes' : 'No');
  if (r.item === 'entry') {
    const [x, y] = [a as Entry, b as Entry];
    const [p, q] = [describe(x, view.byId), describe(y, view.byId)];
    note('Type', KIND_NAMES[x.kind], KIND_NAMES[y.kind]);
    note('Amount', showMoney(Math.abs(p.amount), currency), showMoney(Math.abs(q.amount), currency));
    /* The name is left out, so adding or removing it does not look like an account change. */
    const [k, m] = [describe({ ...x, payee: ' ' }, view.byId).sub, describe({ ...y, payee: ' ' }, view.byId).sub];
    note('Accounts', k, m);
    if (p.amount === q.amount && k === m && JSON.stringify(x.lines) !== JSON.stringify(y.lines)) out.push('The split between accounts changed.');
    note('Date', showDate(x.date), showDate(y.date));
    note('Name', x.payee, y.payee);
    note('Note', x.note, y.note);
    note('Tags', x.tags.join(', '), y.tags.join(', '));
    note('Who paid', x.who, y.who);
    if (x.due !== y.due) out.push('The link to a bill date changed.');
    note('Needs details', yes(x.needsDetails), yes(y.needsDetails));
  } else if (r.item === 'account') {
    const [x, y] = [a as Account, b as Account];
    note('Name', x.name, y.name);
    note('Type', typeName(x.type), typeName(y.type));
    note('Locked', yes(x.locked), yes(y.locked));
    note('Counted in totals', yes(!x.apart), yes(!y.apart));
    note('Hidden', yes(x.hidden), yes(y.hidden));
    if (x.look !== y.look) out.push('The logo or icon changed.');
    note('Note', x.note, y.note);
  } else if (r.item === 'extra') return extraDetails(a as Extra, b as Extra, view);
  else if (r.item === 'value') {
    note('Value', showMoney((a as Value).value, currency), showMoney((b as Value).value, currency));
    note('Date', showDate((a as Value).date), showDate((b as Value).date));
  } else {
    note('Name', (a as Settings).name, (b as Settings).name);
    note('Currency', (a as Settings).currency, (b as Settings).currency);
    note('First day of the month', (a as Settings).monthStart ?? 1, (b as Settings).monthStart ?? 1);
    note('First day of the week', WEEK[(a as Settings).weekStart ?? 1], WEEK[(b as Settings).weekStart ?? 1]);
  }
  return out;
}

export function HistoryPage({ view }: { view: Overview }) {
  const [limit, setLimit] = useState(30);
  const h = useData(() => listHistory(limit), [limit]);
  const job = useJob();
  if (!h) return <Loading />;
  const undone = new Set(h.changes.map((c) => c.undoOf));
  return (
    <>
      <h1 tabIndex={-1}>History</h1>
      <p className="lead">See what changed and when. You can undo a change if nothing in it has changed since.</p>
      <Busy text={job.busy} /><Problem text={job.problem} />
      <ul className="history">{h.changes.map((c) => {
        const extra = c.total - c.rows.length;
        return (
          <li key={c.batch} data-batch={c.batch}>
            <p className="soft">{showTime(c.at)}{c.batch === 'setup' ? ' · Budget set up' : ''}{c.undoOf ? ' · Undo' : ''}{undone.has(c.batch) ? ' · Undone' : ''}</p>
            {c.rows.map((r) => {
              const x = r.now ?? r.before;
              return (
                <div key={r.seq}><strong>{r.item === 'extra' && x ? EXTRAS[(x as Extra).kind] : THING[r.item]} {DONE[r.what]}</strong>{x && !(r.what === 'edit' && r.item === 'settings') ? <span>: {line(r.item, x, view)}</span> : null}
                  {details(r, view).map((t) => <small key={t}>{t}</small>)}</div>
              );
            })}
            {extra > 0 ? <p className="soft">And {extra.toLocaleString('en-IN')} more.</p> : null}
            {c.canUndo ? <button type="button" disabled={!!job.busy} onClick={() => void job.run('Undoing…', async () => {
              saved(await undo(c.batch));
              say('Change undone.');
            })}>Undo<span className="sr"> the change from {showTime(c.at)}</span></button> : null}
          </li>
        );
      })}</ul>
      {h.more ? <button type="button" onClick={() => setLimit(limit + 30)}>Show more</button> : null}
    </>
  );
}

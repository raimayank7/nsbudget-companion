/* Import from your own sheet (owner 6 Dec 2026): Excel or CSV with one entry a row, NSBudget's template, or another budget app's export
   such as Money Manager. Three checks before anything is added: which column is which, what each name becomes, and every line.
   All lines are added as one change that Undo takes back. The file is read on this device only. */
import { Columns3, FileSpreadsheet, Rows3, Tags } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { apply, newId, type Command } from '../core/db';
import { groupOf, SORT, type Account, type AccountType } from '../core/model';
import { showDate, showMoney } from '../core/money';
import { entriesBetween, type Overview } from '../core/read';
import { CannotRead, sheetsOf } from '../import/files';
import { nameKey, Sheet, type Columns, type Field, type NameChoice, type SheetLine } from '../import/sheet';
import { Statement } from '../import/statement';
import { Busy, count, go, Problem, saved, say, useJob } from './kit';

const PAGE = 100;
const OWN_TYPES: [AccountType, string][] = [['bank', 'Bank account'], ['cash', 'Cash'], ['wallet', 'Wallet (UPI, Paytm)'], ['card', 'Credit card'], ['savings', 'Savings'], ['investment', 'Investment'], ['loan', 'Loan']];

function downloadTemplate(): void {
  const u = URL.createObjectURL(new Blob(['﻿' + Sheet.TEMPLATE], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = u;
  a.download = 'NSBudget import template.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}

export function ImportSheet({ view, before }: { view: Overview; before?: ReactNode }) {
  const [sheets, setSheets] = useState<{ name: string; rows: unknown[][] }[] | null>(null);
  const [which, setWhich] = useState(0);
  const [head, setHead] = useState(0);
  const [cols, setCols] = useState<Columns>({});
  const [names, setNames] = useState<NameChoice[]>([]);
  const [fallback, setFallback] = useState('');
  const [off, setOff] = useState(new Set<number>());
  const [dups, setDups] = useState(new Set<number>());
  const [shown, setShown] = useState(PAGE);
  const [checking, setChecking] = useState(false);
  const job = useJob();
  const { currency } = view.settings;
  const live = view.accounts.filter((a) => a.state === 'live');
  const own = live.filter((a) => groupOf(a.type) === 'own' || groupOf(a.type) === 'owe').sort((a, b) => a.name.localeCompare(b.name));
  const cats = (t: 'expense' | 'income'): Account[] => live.filter((a) => a.type === t).sort((a, b) => a.name.localeCompare(b.name));

  const rows = sheets?.[which]?.rows ?? [];
  const lines = useMemo(() => (sheets ? Sheet.readLines(rows, head, cols) : []), [sheets, which, head, cols]);
  /* head is -1 for a sheet with no heading row: every row is a line, and the columns are numbered */
  const heads = (head < 0 ? Array.from({ length: Math.max(0, ...rows.slice(0, 50).map((r) => r.length)) }, () => '') : rows[head] ?? []).map((c, i) => String(c ?? '').trim() || `Column ${i + 1}`);

  /* new columns or a new file: the names and the possible duplicates are worked out again */
  const refresh = (ls: SheetLine[]): void => {
    setNames(Sheet.nameChoices(ls, view.accounts));
    setOff(new Set());
    setShown(PAGE);
  };
  /* A possible duplicate has the same account, amount and direction within 3 days, as in the statement import. Worked out again
     when the columns or what a name becomes change; an older result never replaces a newer one. */
  useEffect(() => {
    let on = true;
    setDups(new Set());
    const ds = lines.filter((l) => l.date).map((l) => l.date).sort();
    if (!ds.length) { setChecking(false); return; }
    setChecking(true);
    const pad = (d: string, n: number): string => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
    void entriesBetween(pad(ds[0]!, -3), pad(ds[ds.length - 1]!, 3)).then((near) => {
      if (!on) return;
      const to = new Map(names.filter((n) => n.kind === 'account').map((n) => [nameKey(n.name), n.to] as const));
      const used = new Set<string>();
      const hit = new Set<number>();
      /* same day first, so an earlier line cannot take the entry that is exactly a later line's */
      for (const days of [0, 3]) for (const l of lines) {
        const account = l.account ? to.get(nameKey(l.account)) : fallback;
        if (!l.date || hit.has(l.i) || !account) continue;
        const t = Date.parse(l.date);
        const value = l.dir === 'in' ? l.amount : -l.amount;
        const e = near.find((x) => !used.has(x.id) && Math.abs(Date.parse(x.date) - t) <= days * 864e5 && x.lines.some((y) => y.account === account && y.value === value));
        if (e) { used.add(e.id); hit.add(l.i); }
      }
      setDups(hit);
      setChecking(false);
    }, () => { if (on) setChecking(false); });
    return () => { on = false; };
  }, [lines, names, fallback]);

  const open = (f: File): void => void job.run('Reading the file…', async () => {
    const all = await sheetsOf(f);
    if (!all.length) throw new CannotRead('This file has nothing in it.');
    /* the sheet whose headings fit best */
    let best = 0, bestN = -1;
    all.forEach((s, i) => { const c = Sheet.findColumns(s.rows); const n = Object.keys(c.cols).length * 1000 + s.rows.length; if (n > bestN) { bestN = n; best = i; } });
    pick(all, best);
  });
  const pick = (all: { name: string; rows: unknown[][] }[], i: number): void => {
    const f = Sheet.findColumns(all[i]!.rows);
    job.setProblem(f.cols.date === undefined || (f.cols.amount === undefined && f.cols.out === undefined && f.cols.in === undefined)
      ? 'NSBudget could not find the Date and Amount columns by their headings. Choose them below.' : '');
    /* no heading row, and the first row already has a date: it is a line, not headings */
    const at = f.head >= 0 ? f.head : (all[i]!.rows[0] ?? []).some((c) => Statement.date(c)) ? -1 : 0;
    setSheets(all);
    setWhich(i);
    setHead(at);
    setCols(f.cols);
    refresh(Sheet.readLines(all[i]!.rows, at, f.cols));
    setFallback(own.find((a) => a.type === 'cash')?.id ?? own[0]?.id ?? '');
  };
  const setCol = (f: Field, v: string): void => {
    job.setProblem('');
    const next = { ...cols };
    if (v === '') delete next[f];
    else next[f] = Number(v);
    setCols(next);
    refresh(Sheet.readLines(rows, head, next));
  };
  const setName = (n: NameChoice, patch: Partial<NameChoice>): void => setNames(names.map((x) => (x === n ? { ...x, ...patch } : x)));

  const good = lines.filter((l) => !l.problem);
  const found = cols.date !== undefined && (cols.amount !== undefined || cols.out !== undefined || cols.in !== undefined) && good.length > 0;
  /* a line that may already be in NSBudget starts unticked: off holds -1 - i once it is ticked by hand */
  const take = (l: SheetLine): boolean => !l.problem && !off.has(l.i) && (!dups.has(l.i) || off.has(-1 - l.i));
  const picked = good.filter(take);
  const toggle = (l: SheetLine, on: boolean): void => {
    const s = new Set(off);
    if (dups.has(l.i)) { if (on) s.add(-1 - l.i); else s.delete(-1 - l.i); s.delete(l.i); }
    else if (on) s.delete(l.i); else s.add(l.i);
    setOff(s);
  };
  const ins = picked.filter((l) => l.dir === 'in').reduce((n, l) => n + l.amount, 0);
  const outs = picked.filter((l) => l.dir === 'out').reduce((n, l) => n + l.amount, 0);
  const noAccount = picked.some((l) => !l.account);

  const add = (): void => void job.run('Adding the entries…', async () => {
    const list = lines.filter(take);
    if (!list.length) throw new CannotRead('Tick at least one line to add.');
    if (noAccount && !fallback) throw new CannotRead('Choose the account for lines that name none.');
    const commands: Command[] = [];
    const ids = new Map<string, string>();
    const byId = new Map(view.accounts.map((a) => [a.id, a] as const));
    const made = { accounts: 0, cats: 0 };
    /* only names that a ticked line uses become new accounts or categories */
    const needed = new Set<string>();
    for (const l of list) {
      if (l.account) needed.add('account:' + nameKey(l.account));
      if (l.other) needed.add((l.dir === 'move' ? 'account' : l.dir) + ':' + nameKey(l.other));
    }
    let skipped = 0;
    for (const n of names) {
      const k = n.kind + ':' + nameKey(n.name);
      if (n.to !== 'new') { ids.set(k, n.to); continue; }
      if (!needed.has(k)) continue;
      const id = newId();
      const fields = { name: n.name.slice(0, 80), type: n.type, currency, from: '', locked: false, hidden: false, note: 'Added by an import' };
      commands.push({ do: 'account.add', id, fields });
      byId.set(id, { ...fields, id, rev: '', state: 'live', trashedAt: null } as Account);
      ids.set(k, id);
      if (n.kind === 'account') made.accounts++; else made.cats++;
    }
    const idOf = (kind: 'account' | 'out' | 'in', name: string): string => ids.get(kind + ':' + nameKey(name)) ?? '';
    for (const l of list) {
      const from = l.account ? idOf('account', l.account) : fallback;
      const other = l.dir === 'move' ? idOf('account', l.other) : l.other ? idOf(l.dir, l.other) || SORT : SORT;
      if (!from || !other || from === other) { skipped++; continue; }
      commands.push({ do: 'entry.add', id: newId(), fields: Sheet.sheetEntry(l, from, other, byId) });
    }
    const n = commands.filter((c) => c.do === 'entry.add').length;
    if (!n) throw new CannotRead('None of the ticked lines could be added. Check the accounts chosen for them.');
    const batch = newId();
    saved(await apply(batch, commands));
    say(`${count(n, 'entry', 'entries')} added from the sheet` + (made.accounts || made.cats ? ` (${[made.accounts ? count(made.accounts, 'new account') : '', made.cats ? count(made.cats, 'new category', 'new categories') : ''].filter(Boolean).join(', ')})` : '') + '.'
      + (skipped ? ` ${count(skipped, 'line')} could not be added: a transfer needs two different accounts.` : ''), batch);
    setSheets(null);
    go('/entries');
  });

  if (!sheets) {
    return (
      <>{before}<section aria-labelledby="sh-1">
        <h2 id="sh-1"><FileSpreadsheet className="hi" aria-hidden="true" />Your own sheet or another app's export</h2>
        <p>Any Excel or CSV file with one entry on each row: date, amount and, if you have them, type, account, category, shop, note and tags. An export from Money Manager or another budget app works too.</p>
        <p><button type="button" onClick={downloadTemplate}>Download the template (CSV, opens in Excel)</button></p>
        <div className="field"><label htmlFor="sh-file">Sheet file</label>
          <input id="sh-file" name="sheetfile" type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,.xlsm,.ods,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) open(f); }} /></div>
        <p className="help">Excel (.xlsx, .xls), OpenOffice (.ods) or CSV. Read on this device only; nothing is uploaded.</p>
        <Busy text={job.busy} /><Problem text={job.problem} />
      </section></>
    );
  }

  const kindName = { account: 'Accounts', out: 'Spending categories', in: 'Income categories' } as const;
  return (
    <>
      <h1 tabIndex={-1}>Check the sheet</h1>
      <p className="lead">{count(lines.length, 'line')} found{good.length ? `, ${showDate(good.map((l) => l.date).sort()[0] ?? '')} to ${showDate(good.map((l) => l.date).sort().pop() ?? '')}` : ''}. Nothing is added until you choose Add.</p>

      <section aria-labelledby="sh-cols" className="sh-part">
        <h2 id="sh-cols"><Columns3 className="hi" aria-hidden="true" />1. Which column is which</h2>
        <details className="sh-fold" open={!found}>
        <summary>{found ? `${count(Object.keys(cols).length, 'column')} matched by their headings. Change` : 'Choose the columns'}</summary>
        {sheets.length > 1 ? <div className="field"><label htmlFor="sh-sheet">Sheet</label>
          <select id="sh-sheet" value={which} onChange={(e) => pick(sheets, Number(e.target.value))}>{sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></div> : null}
        <div className="sh-cols">
          {Sheet.FIELDS.map((f) => (
            <div className="field" key={f}><label htmlFor={'sh-c-' + f}>{Sheet.FIELD_NAMES[f]}</label>
              <select id={'sh-c-' + f} name={'col-' + f} value={cols[f] ?? ''} onChange={(e) => setCol(f, e.target.value)}>
                <option value="">Not in this file</option>
                {heads.map((h, i) => <option key={i} value={i}>{h}</option>)}
              </select></div>
          ))}
        </div>
        </details>
      </section>

      <section aria-labelledby="sh-names" className="sh-part">
        <h2 id="sh-names"><Tags className="hi" aria-hidden="true" />2. What each name becomes</h2>
        {noAccount ? <div className="field"><label htmlFor="sh-fb">Account for lines that name none</label>
          <select id="sh-fb" name="fallback" value={fallback} onChange={(e) => setFallback(e.target.value)}>{own.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div> : null}
        {(['account', 'out', 'in'] as const).map((k) => {
          const list = names.filter((n) => n.kind === k);
          if (!list.length) return null;
          return (
            <div key={k}>
              <h3>{kindName[k]}</h3>
              <ul className="sh-names">
                {list.map((n) => (
                  <li key={k + n.name}>
                    <span><strong>{n.name}</strong><small>{count(n.count, 'line')}</small></span>
                    <select aria-label={`${n.name} becomes`} value={n.to} onChange={(e) => setName(n, { to: e.target.value })}>
                      <option value="new">Add as new {k === 'account' ? 'account' : 'category'}</option>
                      {k === 'account' ? own.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)
                        : <><option value={SORT}>To sort later</option>{cats(k === 'out' ? 'expense' : 'income').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                          {k === 'in' ? <optgroup label="Money back (refund)">{cats('expense').map((a) => <option key={'r' + a.id} value={a.id}>{a.name}</option>)}</optgroup> : null}</>}
                    </select>
                    {k === 'account' && n.to === 'new' ? <select aria-label={`Kind of ${n.name}`} value={n.type} onChange={(e) => setName(n, { type: e.target.value as AccountType })}>{OWN_TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}</select> : null}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <section aria-labelledby="sh-lines" className="sh-part">
        <h2 id="sh-lines"><Rows3 className="hi" aria-hidden="true" />3. The lines</h2>
        <div className="imp-sum">
          <p><strong>{count(picked.length, 'line')}</strong> ticked</p>
          <p>In <strong>{showMoney(ins, currency)}</strong></p>
          <p>Out <strong>{showMoney(outs, currency)}</strong></p>
          {lines.length - good.length ? <p className="warn">{count(lines.length - good.length, 'line')} cannot be added (shown in red). Fix the file or choose other columns.</p> : null}
          {dups.size ? <p className="warn">{count(dups.size, 'line')} may already be in NSBudget, so {dups.size === 1 ? 'it is' : 'they are'} not ticked.</p> : null}
        </div>
        <ul className="imp-list">
          {lines.slice(0, shown).map((l) => (
            <li key={l.i} className={(take(l) ? '' : 'off ') + (dups.has(l.i) ? 'dup' : '')} data-sline={l.i}>
              <label className="imp-tick"><input type="checkbox" disabled={!!l.problem} checked={take(l)} onChange={(e) => toggle(l, e.target.checked)} /><span className="sr">Add this line</span></label>
              <span className="imp-text"><strong>{l.payee || l.other || l.note || 'No name'}</strong>
                <small>{l.date ? showDate(l.date) : 'Row ' + l.row} · {l.dir === 'move' ? `${l.account || 'Account'} → ${l.other}` : `${l.account || 'Account'}${l.other ? ' · ' + l.other : ''}`}{l.note && l.payee ? ' · ' + l.note : ''}</small>
                {l.problem ? <small className="bad">{l.problem}</small> : dups.has(l.i) ? <small className="warn">May already be in NSBudget</small> : null}</span>
              <span className={'amount ' + (l.dir === 'in' ? 'in' : '')}>{l.dir === 'in' ? '+' : l.dir === 'out' ? '−' : ''}{showMoney(l.amount, currency)}</span>
            </li>
          ))}
        </ul>
        {shown < lines.length ? <p><button type="button" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, lines.length - shown)} more lines</button></p> : null}
      </section>
      <div className="save-bar">
        <button type="button" className="main" disabled={!!job.busy || checking || !picked.length} onClick={add}>Add {count(picked.length, 'entry', 'entries')}</button>
        <button type="button" disabled={!!job.busy} onClick={() => setSheets(null)}>Cancel</button>
        <p className="help">All the lines, and any new accounts and categories, are added as one change. If something looks wrong afterwards, choose Undo, or find the change in History.</p>
      </div>
      <Busy text={job.busy} /><Problem text={job.problem} />
    </>
  );
}

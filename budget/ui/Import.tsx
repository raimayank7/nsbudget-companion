/* Import a bank statement: choose the account and the file, check every line, then add them all in one change that Undo takes back.
   The file is read on this device only (src/import). Shops and people chosen here are remembered for next month's statement. */
import { FileUp } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { apply, newId, sentElsewhere, type Command } from '../core/db';
import type { ExtraOf } from '../core/extras';
import { groupOf, SORT, type Account } from '../core/model';
import { showDate, showMoney } from '../core/money';
import { entriesBetween, type Overview } from '../core/read';
import { CannotRead, NeedPassword, statementOf } from '../import/files';
import { balanceCheck, entryOf, plan, readRows, teach, type Line, type Plan } from '../import/plan';
import { accounts as upiAccounts, appName, linesOf, type UpiStatement } from '../import/upiapps';
import { BrandLogo, Mark } from './icons';
import { ImportSheet } from './ImportSheet';
import { Busy, count, go, Problem, saved, say, useJob } from './kit';

const PAGE = 100;
const STATEMENT_TYPES: Account['type'][] = ['bank', 'card', 'wallet', 'savings', 'loan'];
/* the choice value for payments whose account the app does not show ('' already means all of them) */
const UNNAMED = '?';

/* Two kinds of import (owner 6 Dec 2026): a bank statement, or your own sheet / another app's export. */
export function ImportPage({ view }: { view: Overview }) {
  const [what, setWhat] = useState<'statement' | 'sheet'>(() => (location.hash.includes('what=sheet') ? 'sheet' : 'statement'));
  const pick = (
    <fieldset className="imp-what">
      <legend>What are you importing?</legend>
      <label><input type="radio" name="impwhat" value="statement" checked={what === 'statement'} onChange={() => setWhat('statement')} /><span><strong>A bank statement</strong><small>Or PhonePe, Google Pay, Paytm. CSV, Excel or PDF from your bank. Categories are suggested.</small></span></label>
      <label><input type="radio" name="impwhat" value="sheet" checked={what === 'sheet'} onChange={() => setWhat('sheet')} /><span><strong>My own sheet or another app</strong><small>Excel or CSV with date, amount, category… or a Money Manager export.</small></span></label>
    </fieldset>
  );
  if (what === 'sheet') return <SheetStart view={view} pick={pick} />;
  return <StatementImport view={view} pick={pick} />;
}

/* The sheet import draws its own page once a file is read; before that it sits under the same heading and choice. */
function SheetStart({ view, pick }: { view: Overview; pick: ReactNode }) {
  return <ImportSheet view={view} before={<><h1 tabIndex={-1}>Import</h1><p className="lead">Add many entries at once. Files are read on this device only. Nothing is uploaded.</p>{pick}</>} />;
}

function StatementImport({ view, pick }: { view: Overview; pick: ReactNode }) {
  const accounts = view.accounts.filter((a) => a.state === 'live' && STATEMENT_TYPES.includes(a.type));
  const [account, setAccount] = useState(accounts[0]?.id ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState<{ again: boolean } | null>(null);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  /* a PhonePe, Google Pay or Paytm statement, and which of its accounts to bring in ('' = all) */
  const [upi, setUpi] = useState<UpiStatement | null>(null);
  const [via, setVia] = useState('');
  const [check, setCheck] = useState({ checked: 0, ok: 0 });
  const [touched, setTouched] = useState(new Set<number>());
  const [shown, setShown] = useState(PAGE);
  const job = useJob();
  const acct = view.byId.get(account);
  const { currency } = view.settings;

  /* the lines of the statement, checked against what is already in NSBudget */
  const planFrom = async (r: { found: boolean; lines: Line[] }, from: Account): Promise<void> => {
    if (!r.found) throw new CannotRead('No statement lines were found in this file. Check that it is a bank statement with dates and amounts. If it is a PDF, try the CSV or Excel version from your bank.');
    const dates = r.lines.map((l) => l.date).sort();
    const pad = (d: string, n: number): string => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
    const near = await entriesBetween(pad(dates[0]!, -4), pad(dates[dates.length - 1]!, 4));
    const saved = near.flatMap((e) => e.lines.filter((l) => l.account === from.id).map((l) => ({ date: e.date, value: l.value })));
    const known = view.extras.filter((x): x is ExtraOf<'payee'> => x.kind === 'payee').map((x) => ({ name: x.data.name, account: x.data.account }));
    setPlans(plan(r.lines, { account: from, accounts: view.accounts, known, saved }));
    setCheck(balanceCheck(r.lines));
    setTouched(new Set());
    setShown(PAGE);
  };

  const read = (f: File, pw?: string): void => void job.run('Reading the statement…', async () => {
    if (!acct) throw new CannotRead('Choose the account this statement is for.');
    let got;
    try {
      got = await statementOf(f, pw);
    } catch (e) {
      if (e instanceof NeedPassword) {
        setPassword({ again: e.again });
        return;
      }
      throw e;
    }
    setPassword(null);
    setUpi(got.upi);
    if (got.upi) {
      /* an app statement can mix payments from several banks and UPI Circle: start with the account used most */
      const list = upiAccounts(got.upi);
      const first = list.length > 1 ? list[0]!.via || UNNAMED : '';
      setVia(first);
      const lines = linesOf(got.upi, first === UNNAMED ? '' : first || undefined);
      await planFrom({ found: lines.length > 0, lines }, acct);
    } else await planFrom(readRows(got.rows), acct);
  });

  const pickVia = (v: string): void => void job.run('Reading the statement…', async () => {
    if (!upi || !acct) return;
    setVia(v);
    const lines = linesOf(upi, v === UNNAMED ? '' : v || undefined);
    await planFrom({ found: lines.length > 0, lines }, acct);
  });

  const options = useMemo(() => {
    const live = view.accounts.filter((a) => a.state === 'live' && a.id !== account);
    const sort = (list: Account[]) => list.sort((a, b) => a.name.localeCompare(b.name));
    return {
      out: sort(live.filter((a) => a.type === 'expense')),
      in: sort(live.filter((a) => a.type === 'income')),
      refund: sort(live.filter((a) => a.type === 'expense')),
      own: sort(live.filter((a) => groupOf(a.type) === 'own' || groupOf(a.type) === 'owe')),
    };
  }, [view.accounts, account]);

  const add = (): void => void job.run('Adding the entries…', async () => {
    if (!plans || !acct) return;
    const picked = plans.filter((p) => p.take);
    if (!picked.length) throw new CannotRead('Tick at least one line to add.');
    const commands: Command[] = picked.map((p) => ({ do: 'entry.add', id: newId(), fields: entryOf(p, acct, view.accounts) }));
    /* Remember the shops and people given a category here, so the next statement fills them in. */
    const have = new Map(view.extras.filter((x): x is ExtraOf<'payee'> => x.kind === 'payee').map((x) => [x.data.name.trim().toLowerCase(), x] as const));
    const learnt = new Set<string>();
    /* what the person chose goes before what was only guessed from the company's name */
    for (const p of [...picked].sort((a, b) => Number(b.why === 'sorted') - Number(a.why === 'sorted'))) {
      const name = p.payee.trim();
      if (!name || p.other === SORT || learnt.has(name.toLowerCase())) continue;
      if (p.why !== 'sorted' && p.why !== 'company') continue;
      /* only a spending or income category is remembered: a move to an own account is not */
      const type = view.byId.get(p.other)?.type;
      if (type !== 'expense' && type !== 'income') continue;
      learnt.add(name.toLowerCase());
      const old = have.get(name.toLowerCase());
      if (!old) commands.push({ do: 'extra.add', id: newId(), fields: { kind: 'payee', data: { name, from: '', account: p.other } } });
      else if (p.why === 'sorted' && old.data.account !== p.other) commands.push({ do: 'extra.edit', id: old.id, rev: old.rev, fields: { kind: 'payee', data: { ...old.data, account: p.other } } });
    }
    /* In the Companion every change travels to the phone, which takes at most a few hundred at once: a long statement goes in parts */
    const PART = 250;
    let batch = newId();
    if (sentElsewhere() && commands.length > PART) {
      let done = 0;
      try {
        for (; done < commands.length; done += PART) saved(await apply(batch = newId(), commands.slice(done, done + PART)));
      } catch (e) {
        /* the parts already saved are unticked, so pressing Add again does not add them twice */
        const gone = new Set(picked.slice(0, done).map((p) => p.key));
        setPlans((list) => list && list.map((p) => (gone.has(p.key) ? { ...p, take: false, dup: true } : p)));
        throw e;
      }
      say(`${count(picked.length, 'entry', 'entries')} added from the statement, in ${Math.ceil(commands.length / PART)} parts. Each part can be undone in History on your phone.`);
    } else {
      saved(await apply(batch, commands));
      say(`${count(picked.length, 'entry', 'entries')} added from the statement.`, batch);
    }
    setPlans(null);
    setUpi(null);
    setFile(null);
    go('/entries?account=' + account);
  });

  if (!accounts.length) {
    return <><h1 tabIndex={-1}>Import</h1>{pick}<p>Add a bank account first. Then import its statement here.</p><p><a className="button main" href="#/add-account?type=bank">Add a bank account</a></p></>;
  }

  if (!plans) {
    return (
      <>
        <h1 tabIndex={-1}>Import</h1>
        <p className="lead">Add many entries at once. Files are read on this device only. Nothing is uploaded.</p>
        {pick}
        <section aria-labelledby="imp-1">
          <h2 id="imp-1"><FileUp className="hi" aria-hidden="true" />1. Choose the account and the file</h2>
          <div className="field"><label htmlFor="imp-acct">Statement of</label>
            <select id="imp-acct" name="account" value={account} disabled={!!job.busy} onChange={(e) => setAccount(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <div className="field"><label htmlFor="imp-file">Statement file</label>
            <input id="imp-file" name="file" type="file" disabled={!!job.busy} accept=".csv,.txt,.xlsx,.xls,.ods,.pdf,text/csv,application/pdf" onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              setPassword(null);
              if (f) read(f);
            }} /></div>
          <p className="help">CSV, Excel or PDF, as downloaded from your bank's website or app. A PhonePe, Google Pay or Paytm statement works too: choose the bank account the app pays from. A scanned picture of a statement cannot be read.</p>
          {password && file ? (
            <form className="notice" onSubmit={(e) => {
              e.preventDefault();
              read(file, (new FormData(e.currentTarget).get('pw') as string) ?? '');
            }}>
              <p><strong>{password.again ? 'That password did not open the file. Try again.' : 'This statement has a password.'}</strong> Banks often use your customer ID, date of birth or part of your name and mobile number. It is used only to open the file and is not saved.</p>
              <div className="field"><label htmlFor="imp-pw">PDF password</label><input id="imp-pw" name="pw" type="password" autoComplete="off" /></div>
              <button className="main">Open</button>
            </form>
          ) : null}
          <Busy text={job.busy} /><Problem text={job.problem} />
        </section>
      </>
    );
  }

  const picked = plans.filter((p) => p.take);
  const money = (dir: 'in' | 'out'): number => picked.filter((p) => p.dir === dir).reduce((n, p) => n + p.amount, 0);
  const dups = plans.filter((p) => p.dup).length;
  const toSort = picked.filter((p) => p.other === SORT).length;
  const set = (i: number, other: string): void => {
    setTouched(new Set(touched).add(i));
    setPlans(teach(plans, i, other, touched));
  };
  const optionsFor = (p: Plan) => (
    <>
      <option value={SORT}>To sort later</option>
      {p.dir === 'out' ? <optgroup label="Spending">{options.out.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup>
        : <><optgroup label="Income">{options.in.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup>
          <optgroup label="Money back (refund)">{options.refund.map((a) => <option key={'r' + a.id} value={a.id}>{a.name}</option>)}</optgroup></>}
      <optgroup label={p.dir === 'out' ? 'Moved to my account' : 'Moved from my account'}>{options.own.map((a) => <option key={'o' + a.id} value={a.id}>{a.name}</option>)}</optgroup>
    </>
  );
  return (
    <>
      <h1 tabIndex={-1}>Check the statement</h1>
      <p className="lead">{acct?.name}{upi ? ` (${appName(upi.app)} statement)` : ''}: {count(plans.length, 'line')} from {showDate(plans.map((p) => p.line.date).sort()[0]!)} to {showDate(plans.map((p) => p.line.date).sort().pop()!)}. Nothing is added until you choose Add.</p>
      {upi && upiAccounts(upi).length > 1 ? (
        <div className="field imp-via"><label htmlFor="imp-via">Payments made through</label>
          <select id="imp-via" name="via" value={via} disabled={!!job.busy} onChange={(e) => pickVia(e.target.value)}>
            {upiAccounts(upi).map((a) => <option key={a.via} value={a.via || UNNAMED}>{a.via || 'Not shown'} ({count(a.count, 'payment')})</option>)}
            <option value="">All of them ({count(upi.lines.length, 'payment')})</option>
          </select>
          <p className="help">This {appName(upi.app)} statement has payments from more than one account. Bring in only the ones from {acct?.name}, so nothing is counted twice. UPI Circle payments are paid from the other person's bank.</p></div>
      ) : null}
      <div className="imp-sum">
        <p><strong>{count(picked.length, 'line')}</strong> ticked</p>
        <p>In <strong>{showMoney(money('in'), currency)}</strong></p>
        <p>Out <strong>{showMoney(money('out'), currency)}</strong></p>
        {check.checked ? <p className={check.ok === check.checked ? 'good' : 'warn'}>{check.ok === check.checked ? 'Every balance on the statement checks out.' : `${check.checked - check.ok} of ${check.checked} balances do not follow from the line before. Some lines may have been read wrongly: check them.`}</p> : null}
        {dups ? <p className="warn">{count(dups, 'line')} may already be in NSBudget, so {dups === 1 ? 'it is' : 'they are'} not ticked. Tick {dups === 1 ? 'it' : 'them'} only if {dups === 1 ? 'it is' : 'they are'} new.</p> : null}
        {toSort ? <p>{count(toSort, 'line')} will go to To sort. Choose a category now, or sort them later from Entries.</p> : null}
      </div>
      <ul className="imp-list">
        {plans.slice(0, shown).map((p, i) => {
          const o = view.byId.get(p.other);
          return (
            <li key={p.key} className={(p.take ? '' : 'off ') + (p.dup ? 'dup' : '')} data-line={i}>
              <label className="imp-tick"><input type="checkbox" checked={p.take} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, take: e.target.checked } : x)))} /><span className="sr">Add this line</span></label>
              <span className="imp-who">{BrandLogo({ name: p.payee }) ?? (o ? <Mark name={o.name} from={o.from} type={o.type} look={o.look} /> : <span className="badge c8"><FileUp size={18} aria-hidden="true" /></span>)}</span>
              <span className="imp-text"><strong>{p.payee || 'No name'}</strong><small>{showDate(p.line.date)} · {p.line.desc}</small>{p.dup ? <small className="warn">May already be in NSBudget</small> : null}</span>
              <span className={'amount ' + (p.dir === 'in' ? 'in' : '')}>{p.dir === 'in' ? '+' : '−'}{showMoney(p.amount, currency)}</span>
              <select aria-label={`Category for ${p.payee || p.line.desc}`} value={p.other} onChange={(e) => set(i, e.target.value)}>{optionsFor(p)}</select>
            </li>
          );
        })}
      </ul>
      {shown < plans.length ? <p><button type="button" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, plans.length - shown)} more lines</button></p> : null}
      <div className="save-bar">
        <button type="button" className="main" disabled={!!job.busy || !picked.length} onClick={add}>Add {count(picked.length, 'entry', 'entries')}</button>
        <button type="button" disabled={!!job.busy} onClick={() => { setPlans(null); setUpi(null); }}>Cancel</button>
        <p className="help">All the lines are added as one change. If something looks wrong afterwards, choose Undo, or find the change in History.</p>
      </div>
      <Busy text={job.busy} /><Problem text={job.problem} />
    </>
  );
}


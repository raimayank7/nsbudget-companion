import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { EntryForm } from '../shared/EntryForm';
import { showDate, showPaise } from '../shared/money';
import { offlineState, onOffline, useUpdate as startUpdate } from '../shared/offline';
import { newId, type Entry } from '../shared/protocol';
import { CopyText, QrCode, ReadCode } from '../shared/qr';
import { Client, type State } from './client';
import { withChanges, type Change, type Shown } from './queue';

const client = new Client();

const WHY = {
  'view-only': 'The phone allows view only.', 'bad-account': 'This account is no longer on the phone.', 'save-id-reused': 'The phone did not accept this change.',
  'not-ready': 'The phone was not ready.', failed: 'The phone could not save this.',
};

function Connecting({ s }: { s: State }) {
  const c = s.connect;
  if (c.at === 'working') return <p role="status">Making a code…</p>;
  if (c.at === 'one') return <>
    <p>On {c.name}, open NSBudget, choose Companion and scan this code. Nothing needs to be scanned back.</p>
    <QrCode text={c.code} label="Code to scan with NSBudget" />
    <CopyText text={c.code} label="Or copy this code to the phone. A new code appears about every 45 seconds, and the old one stops working." />
    <p>Not working? A firewall may be blocking it.</p>
    <button onClick={() => void client.twoCodes()}>Use two codes</button><button onClick={() => client.cancel()}>Stop</button>
  </>;
  if (c.at === 'two') return <>
    <h3>1. Scan this code with NSBudget</h3>
    <p>On the phone, open NSBudget and choose Companion.</p>
    <QrCode text={c.code} label="Code to scan with NSBudget" />
    <CopyText text={c.code} label="Or copy this code to the phone" />
    <h3>2. Scan the phone's code here</h3>
    {c.sent ? <p role="status">Connecting… Keep both screens open. If nothing happens, check that both devices are on the same Wi-Fi.</p>
      : <ReadCode scan="Scan the phone's code" paste="No camera? Paste the phone's code" onText={(t) => void client.useAnswer(t)} problem={s.problem} />}
    <button onClick={() => client.cancel()}>Stop</button>
  </>;
  if (c.at === 'check') return <>
    <p>Check that both screens show the same code. <strong>If they are different, choose Stop.</strong></p>
    <p className="big" data-check>{c.code}</p>
    {c.confirmed ? <p role="status">Waiting for the phone…</p> : <button className="main" onClick={() => client.confirm()}>The codes match</button>}
    <button onClick={() => client.cancel()}>Stop</button>
  </>;
  return <>
    {s.problem ? <p className="warn" role="alert">{s.problem}</p> : null}
    {s.trusts.map((t) => (
      <div key={t.pairId} className="row"><button className="main" onClick={() => void client.oneScan(t)}>Connect to {t.name} with one scan</button>
        <button onClick={() => void client.removeTrust(t.pairId)} aria-label={'Remove ' + t.name}>Remove</button></div>
    ))}
    <button className={s.trusts.length ? '' : 'main'} onClick={() => void client.twoCodes()}>{s.trusts.length ? 'Use two codes' : 'Connect to NSBudget'}</button>
    <p className="soft">Both devices must be on the same Wi-Fi. Use this only on a computer you trust.</p>
  </>;
}

function Details({ e, name }: { e: Entry | null; name(id: string): string }) {
  if (!e || e.deleted) return <p>This entry was deleted.</p>;
  return <dl><dt>Date</dt><dd>{showDate(e.date)}</dd><dt>From</dt><dd>{name(e.from)}</dd><dt>To</dt><dd>{name(e.to)}</dd><dt>Amount</dt><dd>{showPaise(e.paise)}</dd><dt>Note</dt><dd>{e.note || 'None'}</dd></dl>;
}

function Waiting({ s, name }: { s: State; name(id: string): string }) {
  const stuck = s.changes.filter((c) => c.conflict || c.problem);
  if (!s.changes.length) return null;
  const words = (c: Change): string => ({ add: 'New entry', edit: 'Changed entry', delete: 'Deleted entry' })[c.op];
  const mine = (c: Change): Entry | null => (c.fields ? { ...c.fields, id: c.id, rev: '', deleted: false } : null);
  return (
    <section className="alert" aria-labelledby="waiting">
      <h2 id="waiting">Waiting changes</h2>
      <p className="wait" role="status" data-waiting={s.changes.length}>{s.changes.length === 1 ? '1 change is' : `${s.changes.length} changes are`} not saved on your phone yet.</p>
      <p>{s.remembered ? 'All waiting changes are also kept in this browser on this PC. Clearing browser data deletes them.' : 'Waiting changes are only in this window. If you close it, they will be lost.'} They are not in the phone's backups yet.</p>
      {s.budget?.access === 'view' ? <p>The phone now allows view only. To send these changes, connect again with View and edit.</p> : null}
      {stuck.map((c) => (
        <div key={c.saveId} data-stuck={c.saveId}>
          {c.conflict ? <>
            <h3>This entry also changed on the phone</h3>
            <div className="two"><div><strong>On the phone</strong><Details e={c.conflict.current} name={name} /></div>
              <div><strong>Your change here</strong><Details e={mine(c)} name={name} /></div></div>
            <button onClick={() => void client.sortOut(c.saveId, 'phone')}>Keep the phone's version</button>
            <button onClick={() => void client.sortOut(c.saveId, 'mine')}>Use my change</button>
          </> : <>
            <h3>{words(c)}: {WHY[c.problem!]}</h3>
            <Details e={mine(c)} name={name} />
            <button onClick={() => void client.sortOut(c.saveId, 'again')}>Try again</button>
            <button onClick={() => confirm('Remove this waiting change? It cannot be brought back.') && void client.sortOut(c.saveId, 'phone')}>Remove this change</button>
          </>}
        </div>))}
    </section>
  );
}

function BudgetView({ s }: { s: State }) {
  const [edit, setEdit] = useState<Shown | null>(null);
  const [find, setFind] = useState('');
  const [note, setNote] = useState('');
  const look = useDeferredValue(find.trim().toLowerCase());
  const budget = s.budget!;
  const canEdit = budget.access === 'edit';
  const names = useMemo(() => new Map(budget.accounts.map((a) => [a.id, a.name])), [budget]);
  const name = (id: string): string => names.get(id) ?? 'Unknown';
  const all = useMemo(() => withChanges(s.base, s.changes), [s.base, s.changes]);

  const { sums, live } = useMemo(() => {
    const t = new Map<string, number>();
    const list: Shown[] = [];
    for (const e of all.values()) {
      if (e.deleted) continue;
      list.push(e);
      t.set(e.from, (t.get(e.from) ?? 0) - e.paise);
      t.set(e.to, (t.get(e.to) ?? 0) + e.paise);
    }
    list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));
    return { sums: t, live: list };
  }, [all]);
  const found = useMemo(() => (look ? live.filter((e) => `${e.note} ${names.get(e.from)} ${names.get(e.to)}`.toLowerCase().includes(look)) : live), [live, look, names]);

  /* If the entry changes while it is being edited, the form keeps the version it started with, so the phone can catch it. */
  const run = async (job: () => Promise<void>): Promise<string> => {
    try {
      await job();
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  };

  return <>
    <Waiting s={s} name={name} />
    <section aria-labelledby="budget"><h2 id="budget">{budget.name}</h2>
      <p>{canEdit ? 'You can view and edit.' : 'You can only view.'} {s.changes.length ? <strong className="wait">Totals include changes not saved on your phone yet.</strong> : null}</p>
      <ul className="list">{budget.accounts.map((a) => {
        const n = sums.get(a.id) ?? 0;
        return <li key={a.id}><div>{a.name}</div><span className="amount" data-account={a.id}>{showPaise(a.kind === 'owe' || a.kind === 'income' ? -n : n)}</span></li>;
      })}</ul></section>

    {canEdit ? <section aria-labelledby="add"><h2 id="add">{edit ? 'Change entry' : 'Add an entry'}</h2>
      {edit ? <EntryForm key={edit.id} accounts={budget.accounts} start={edit} label="Save changes" onCancel={() => setEdit(null)} onSave={async (fields) => {
        const problem = await run(() => client.change({ op: 'edit', id: edit.id, rev: edit.rev, fields }));
        if (!problem) setEdit(null);
        return problem;
      }} /> : <EntryForm accounts={budget.accounts} label="Add entry" onSave={(fields) => run(() => client.change({ op: 'add', id: newId(), fields }))} />}</section> : null}

    <section aria-labelledby="entries"><h2 id="entries">Entries</h2>
      <p data-total={s.base.size} data-load={s.loadMs} role="status">{s.loading ? `Loading ${s.loading.done.toLocaleString('en-IN')} of about ${s.loading.total.toLocaleString('en-IN')}…` : `${found.length.toLocaleString('en-IN')} entries. Showing up to 50.`}</p>
      <label htmlFor="find">Search</label><input id="find" type="search" value={find} onChange={(e) => setFind(e.target.value)} />
      <p className="warn" role="alert">{note}</p>
      <ul className="list">{found.slice(0, 50).map((e) => (
        <li key={e.id} data-entry={e.id}><div><strong>{name(e.from)} → {name(e.to)}</strong><br /><span className="soft">{showDate(e.date)}{e.note ? ' · ' + e.note : ''}</span>
          {e.waiting ? <><br /><span className="wait">Not saved on your phone yet</span></> : null}</div>
          <span className="amount">{showPaise(e.paise)}</span>
          {canEdit && !e.stuck ? <span><button onClick={() => setEdit(e)} aria-label={`Change ${showPaise(e.paise)} on ${showDate(e.date)}`}>Change</button>
            <button onClick={() => void run(() => client.change({ op: 'delete', id: e.id, rev: e.rev })).then(setNote)} aria-label={`Delete ${showPaise(e.paise)} on ${showDate(e.date)}`}>Delete</button></span> : null}</li>))}</ul></section>
  </>;
}

export default function App() {
  const s = useSyncExternalStore(client.subscribe, client.snapshot);
  const offline = useSyncExternalStore(onOffline, offlineState);
  useEffect(() => void client.start(), []);
  const waiting = s.changes.length;
  useEffect(() => {
    if (!waiting) return;
    const warn = (e: BeforeUnloadEvent): void => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [waiting]);

  if (!s.started) return <p className="opening">Opening Companion…</p>;
  const lose = waiting ? `\n\n${waiting} waiting change(s) will also be deleted. They are not saved on your phone.` : '';

  return (
    <main>
      <h1>NSBudget Companion test</h1>
      <p className="soft">Use only made-up entries. The official budget stays on your phone.</p>
      {offline.update ? <section className="alert"><p>An update is ready.{waiting && !s.remembered ? ' Connect your phone first, because your waiting changes are only in this window.' : ''}</p>
        <button className="main" disabled={waiting > 0 && !s.remembered} onClick={startUpdate}>Use the update</button></section> : null}
      {s.storeProblem ? <p className="warn" role="alert">{s.storeProblem}</p> : null}

      <section aria-labelledby="connect" className="notice"><h2 id="connect">Connection</h2>
        <p role="status" data-link={s.link}>{s.link === 'on' ? `Connected to ${s.peer}.`
          : s.link === 'quiet' ? 'Phone paused. You can keep working.'
            : s.budget ? `Not connected. ${s.base.size ? 'You can keep working with the temporary copy.' : 'There is no temporary copy, but your waiting changes are safe here.'} Last connected: ${new Date(s.lastOn).toLocaleString('en-IN')}.` : 'Not connected.'}</p>
        {s.link === 'off' ? <Connecting s={s} /> : <>
          {s.trust === 'yes' ? <p>This phone is trusted. Next time, you need only one scan.</p>
            : s.trust === 'asked' ? <p role="status">Now choose Trust this device on the phone too.</p>
              : s.budget ? <><p>{s.trust === 'peer' ? 'The phone wants to trust this computer. ' : ''}A trusted computer keeps a temporary copy for up to 7 days after it last connected. Waiting changes are kept until you send or delete them. People who can use this browser profile may be able to read both.</p>
                <button onClick={() => client.askTrust()}>Trust this device</button></> : null}
        </>}
        {s.budget ? <button onClick={() => confirm('Disconnect and clear this budget from this computer?' + lose) && void client.disconnect()}>Disconnect and clear budget</button> : null}
        {s.budget || s.trusts.length ? <button onClick={() => confirm('Clear the budget copy and all trusted phones from this computer?' + lose) && void client.clearPc()}>Clear this PC</button> : null}
      </section>

      {s.budget ? <BudgetView s={s} /> : null}
      <p className="soft" data-offline={offline.ready ? offline.version : ''}>{offline.ready ? `Ready offline (version ${offline.version}).` : offline.problem || 'Getting ready for offline use…'}</p>
      <p className="soft">GitHub hosts this page and can see visitors' IP addresses. It does not receive your entries. <a href="./licences.txt" target="_blank" rel="noreferrer">Open-source licences</a></p>
      <p className="soft">Designed &amp; Developed by: <a href="https://www.niveshsahayak.in/" target="_blank" rel="noreferrer">Nivesh Sahayak</a></p>
    </main>
  );
}

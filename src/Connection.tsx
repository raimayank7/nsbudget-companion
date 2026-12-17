/* Connects to the phone, shows waiting changes and manages what this computer keeps. */
import { Smartphone } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import type { Command, HistoryRow, Thing } from '../budget/core/db';
import type { Overview } from '../budget/core/read';
import { Ask, Busy, count, Info, Problem, showTime } from '../budget/ui/kit';
import { details, thingLine } from '../budget/ui/Records';
import { CopyText, QrCode, ReadCode } from '../shared/qr';
import { client, type State } from './client';
import { addsCopy, behind, canUseMine, idOf, isClash, type Job } from './jobs';
import { english, type T } from './startLang';

export const useClient = (): State => useSyncExternalStore(client.subscribe, client.snapshot);

function Other({ t }: { t: T }) {
  return <details className="more"><summary>{t('Other ways to connect')}</summary>
    <p>{t('Two codes do not use the pairing helper, so the computer needs no internet once this page has opened. You scan or copy one code on each device.')}</p>
    <button type="button" onClick={() => void client.twoCodes()}>{t('Use two codes')}</button>
  </details>;
}

function Connecting({ s, t }: { s: State; t: T }) {
  const c = s.connect;
  const stop = <button type="button" onClick={() => client.cancel()}>{t('Stop')}</button>;
  if (c.at === 'working' || (c.at === 'pair' && !c.digits)) return <><Busy text={t('Making a code…')} /><div className="row">{stop}</div></>;
  if (c.at === 'pair' && c.joined) return <><p role="status">{t('Connecting to your phone… Keep both screens open.')}</p><div className="row">{stop}</div></>;
  if (c.at === 'pair') return <>
    <div className="pair">
      <div><h2>{t('Scan this with your phone')}</h2>
        <p>{t('On your phone, open NSBudget, then More and Companion.')}</p>
        <QrCode text={c.scan} label={t('Code to scan with NSBudget')} /></div>
      <div><h2>{t('Or type these six digits')}</h2>
        <p className="check-code" data-digits={c.digits}>{c.digits.slice(0, 3)} {c.digits.slice(3)}</p>
        <p className="soft">{t('You do not need to scan or type anything here. The code works once and changes every 2 minutes.')}</p></div>
    </div>
    <div className="row">{stop}</div>
    <Other t={t} />
  </>;
  if (c.at === 'one') return <>
    {c.back ? <><h2>{t('Waiting for {name} to come back', { name: c.name })}</h2>
      <p role="status">{t('The phone stopped answering, usually because its screen turned off. Open NSBudget on it: it reconnects by itself within a few seconds. Your waiting changes stay here.')}</p>
      <p className="soft">{t('If it does not, scan this code with it:')}</p></>
    : <><h2>{t('Scan this with {name}', { name: c.name })}</h2>
      <p>{t('On your phone, open NSBudget, then More and Companion. Scan this code. You do not need to scan anything here.')}</p></>}
    <QrCode text={c.code} label={t('Code to scan with NSBudget')} />
    <CopyText text={c.code} label={t('Or copy this code to your phone')} />
    <p className="soft">{t('The code changes about every 45 seconds. If it does not work, connect as a new device.')}</p>
    <div className="row"><button type="button" onClick={() => void client.pair()}>{t('Connect as a new device')}</button>{stop}</div>
  </>;
  if (c.at === 'two') return <>
    <h2>{t('1. Scan this with your phone')}</h2>
    <p>{t('On your phone, open NSBudget, then More and Companion. Scan this code.')}</p>
    <QrCode text={c.code} label={t('Code to scan with NSBudget')} />
    <CopyText text={c.code} label={t('Or copy this code to your phone. Send it only to yourself.')} />
    <h2>{t("2. Scan your phone's code here")}</h2>
    {c.sent ? <p role="status">{t('Connecting… Keep both screens open. If nothing happens, check that both devices use the same Wi-Fi.')}</p>
      : <ReadCode scan={t("Scan your phone's code")} paste={t("No camera? Paste your phone's code")} onText={(x) => void client.useAnswer(x)} problem={t(s.problem)} />}
    <div className="row">{stop}</div>
  </>;
  if (c.at === 'check') return <>
    <h2>{t('Do both screens show this number?')}</h2>
    <p className="check-code" data-check>{c.code}</p>
    <p><strong>{t('If the numbers are different, choose Stop.')}</strong></p>
    {c.phoneOnly ? <p role="status">{t('If they are the same, choose They match on your phone.')}</p> : c.confirmed ? <p role="status">{t('Now confirm it on your phone.')}</p> : null}
    <div className="row">{c.confirmed ? null : <button type="button" className="main" onClick={() => client.confirm()}>{t('They match')}</button>}{stop}</div>
  </>;
  return <>
    <Problem text={t(s.problem)} />
    {s.trusts.map((x) => <p key={x.pairId}><button type="button" className="main" onClick={() => void client.oneScan(x)}>{t('Connect with one scan')}</button></p>)}
    <p><button type="button" className={s.trusts.length ? '' : 'main'} onClick={() => void client.pair()}>{s.trusts.length ? t('Connect as a new device') : t('Connect to my phone')}</button></p>
    <p className="soft">{t('Both devices must use the same Wi-Fi. Use this only on your own computer.')}</p>
    <Other t={t} />
  </>;
}

/* ---- Waiting changes ---- */

const KIND: Record<string, HistoryRow['item']> = { entries: 'entry', accounts: 'account', values: 'value', extras: 'extra' };
const WHAT: Record<string, string> = { add: 'Add', edit: 'Change', trash: 'Move to Trash', restore: 'Restore' };

function Item({ c, job, view }: { c: Command; job: Job; view: Overview }) {
  const [item, what] = c.do.split('.') as [HistoryRow['item'], string];
  const sent = job.stuck?.phone?.find(([t, id]) => KIND[t] === item && id === c.id);
  const now = (sent?.[2] ?? null) as unknown as Thing | null;
  const mine = 'fields' in c ? (c.fields as unknown as Thing) : null;
  const diff = now && mine ? details({ item, what: 'edit', before: now, now: mine }, view) : [];
  const old = now ?? (Object.values(client.copy.base).map((m) => m.get(c.id)).find(Boolean) as unknown as Thing | undefined);
  return (
    <div className="waiting-item">
      <p><strong>{WHAT[what] ?? what}:</strong> {mine ? thingLine(item, mine, view) : old ? thingLine(item, old, view) : 'this item'}</p>
      {isClash(job) && sent ? <p><strong>On your phone:</strong> {now ? thingLine(item, now, view) + ('state' in now && now.state === 'trash' ? ' (in Trash)' : '') : 'deleted forever'}</p> : null}
      {diff.length ? <><p className="soft">Phone → your change</p><ul>{diff.map((d) => <li key={d}>{d}</li>)}</ul></> : null}
    </div>
  );
}

function Choice({ job, s, view }: { job: Job; s: State; view: Overview }) {
  const id = idOf(job);
  const more = behind(s.jobs, id).length;
  const also = more ? ` This also removes ${count(more, 'later change')} that ${more === 1 ? 'needs' : 'need'} it.` : '';
  const commands = 'undo' in job.save ? [] : job.save.commands;
  return (
    <li data-stuck={job.stuck!.why}>
      <h3>{isClash(job) ? 'This also changed on your phone' : 'Your phone could not save this'}</h3>
      {commands.length ? commands.slice(0, 5).map((c, i) => <Item key={i} c={c} job={job} view={view} />) : <p>Undo an earlier change</p>}
      {commands.length > 5 ? <p className="soft">And {count(commands.length - 5, 'more part')}.</p> : null}
      <p className="warn">{job.stuck!.text}</p>
      <div className="row">
        {isClash(job) ? (canUseMine(job) ? <button type="button" className="main" onClick={() => void client.sortOut(id, 'mine')}>{addsCopy(job) ? 'Add mine as a new entry' : 'Use my change'}</button> : null)
          : <button type="button" className="main" onClick={() => void client.sortOut(id, 'again')}>Try again</button>}
        <Ask button={isClash(job) ? "Keep the phone's version" : 'Remove this change'} question={'Remove your waiting change? It cannot be brought back.' + also} yes="Remove it" act={() => void client.sortOut(id, 'phone')} />
      </div>
    </li>
  );
}

export const stuckOf = (s: State): Job[] => s.jobs.filter((j) => j.stuck);

function Waiting({ s, view }: { s: State; view: Overview | null }) {
  if (!s.jobs.length) return null;
  const stuck = stuckOf(s);
  const one = s.jobs.length === 1;
  return (
    <section aria-labelledby="waiting"><h2 id="waiting">Waiting changes</h2>
      <p data-waiting={s.jobs.length}><strong>{count(s.jobs.length, 'change')} not saved on your phone yet.</strong> {s.remembered && !s.storeProblem ? `${one ? 'It is' : 'They are'} also kept in this browser until your phone saves ${one ? 'it' : 'them'}. Clearing browser data deletes ${one ? 'it' : 'them'}.` : `${one ? 'It is' : 'They are'} only in this window. If you close it, ${one ? 'it is' : 'they are'} lost.`} Your phone's backups do not include {one ? 'it' : 'them'}.</p>
      {s.budget?.access === 'view' ? <p>Your phone now allows View only. To send these changes, allow View and edit on your phone.</p> : null}
      {stuck.length ? view ? <ul className="plain">{stuck.map((j) => <Choice key={idOf(j)} job={j} s={s} view={view} />)}</ul>
        : <p>{count(stuck.length, 'change')} {stuck.length === 1 ? 'needs' : 'need'} your choice. Connect your phone to see {stuck.length === 1 ? 'it' : 'them'}.</p> : null}
    </section>
  );
}

/* ---- The page ---- */

export function Linked({ s }: { s: State }) {
  return <>
    <p className="linked"><span className="badge c5"><Smartphone size={22} aria-hidden="true" /></span><span><strong>{s.link === 'quiet' ? 'Phone paused' : `Connected to ${s.peer}`}</strong>
      <small>{s.link === 'quiet' ? 'Waiting for your phone…' : s.budget?.access === 'edit' ? 'You can view and edit.' : 'You can only view.'}</small></span></p>
    {s.loading ? <Progress s={s} /> : null}
  </>;
}

export function Progress({ s }: { s: State }) {
  const { done, total } = s.loading!;
  return <><progress aria-label="Loading the budget" value={Math.min(done, total)} max={Math.max(1, total)} /><p className="soft">Loading {done.toLocaleString('en-IN')} of about {total.toLocaleString('en-IN')} items…</p></>;
}

/* t: the start screen's language (startLang.ts); everywhere else English */
export function Connection({ view, t = english }: { view: Overview | null; t?: T }) {
  const s = useClient();
  const [busy, setBusy] = useState('');
  const lose = s.jobs.length ? ` ${count(s.jobs.length, 'waiting change')} will also be deleted. Your phone has not saved ${s.jobs.length === 1 ? 'it' : 'them'}.` : '';
  const run = (text: string, job: () => Promise<void>): void => {
    setBusy(text);
    void job().finally(() => setBusy(''));
  };
  return (
    <>
      <Problem text={s.storeProblem} />
      <section aria-label="Connection" data-link={s.link} data-load={s.loadMs || undefined}>
        {s.link === 'off' ? <>
          {s.full && s.connect.at === 'none' ? <p><strong>{t('Not connected.')}</strong> {t('You are using the temporary copy. Your phone was last connected on {date}.', { date: showTime(new Date(s.lastOn).toISOString()) })}</p> : null}
          <Connecting s={s} t={t} />
        </> : <>
          <Linked s={s} />
          {s.trust === 'yes' ? <p>This phone is trusted. Next time, you need only one scan.</p>
            : s.trust === 'asked' ? <p role="status">Now choose Trust this computer on your phone.</p>
              : s.full ? <>
                <p>{s.trust === 'peer' ? <strong>Your phone wants to trust this computer. </strong> : null}Use this only on your own computer. It keeps an encrypted temporary copy for up to 7 days after it last connected. Waiting changes stay until you send or delete them. Someone who can use this browser may still be able to read both.</p>
                <button type="button" onClick={() => client.askTrust()}>Trust this phone</button></> : null}
          <div className="row"><button type="button" onClick={() => client.cancel()}>Disconnect</button></div>
        </>}
      </section>
      <Waiting s={s} view={view} />
      {s.connect.at === 'none' && (s.budget || s.trusts.length || s.storeProblem) ? (
        <section aria-labelledby="clear"><h2 id="clear">{t('On this computer')}</h2>
          <Busy text={busy} />
          {s.trusts.length ? <ul className="plain">{s.trusts.map((x) => <li key={x.pairId} className="row">
            <span>{t('Trusted phone, last connected {date}', { date: showTime(new Date(x.used).toISOString()) })}</span>
            <Ask button={t('Remove')} question={t('Remove this phone? To use it again, connect it as a new phone. The copy saved on this computer is deleted, but waiting changes are kept.')} yes={t('Remove')} act={() => run(t('Removing…'), () => client.removeTrust(x.pairId))} /></li>)}</ul> : null}
          <div className="row">
            {s.budget ? <Ask button={t('Clear this budget')} question={`${t('Disconnect and delete the temporary copy from this computer?')}${lose} ${t("Your phone's budget will not change.")}`} yes={t('Clear it')} act={() => run(t('Clearing…'), () => client.disconnect())} /> : null}
            <Ask button={t('Clear this PC')} question={`${t('Delete the temporary copy and trusted phones from this computer?')}${lose} ${t("Your phone's budget will not change.")}`} yes={t('Clear everything')} act={() => run(t('Clearing…'), () => client.clearPc())} />
          </div>
        </section>
      ) : null}
      <Info title={t('How this works')}>
        <p>{t('Your budget is always on your phone. This computer works from a temporary copy. Your phone checks every change before saving it.')}</p>
        <p>{t('The devices connect directly, and WebRTC encrypts what is sent.')} <strong>{t('Your budget does not go to us or over the internet.')}</strong></p>
        <p>{t("When you connect a new phone, a small online helper passes connection details between the two devices. These include their addresses on your Wi-Fi and one-time connection codes, but nothing from your budget. Our helper does not save or log them. It runs on Cloudflare, which receives each device's internet address and may keep its own records. Trusted phones and two codes do not use the helper.")}</p>
        <p>{t('If your phone stops, you can keep working. Changes wait here until you reconnect.')}</p>
        <p>{t('Settings, backups, restores and deleting things forever are only on your phone.')}</p>
        <p>{t('It may not work on guest, office or hotel Wi-Fi, or with a VPN or some firewalls.')}</p>
      </Info>
    </>
  );
}

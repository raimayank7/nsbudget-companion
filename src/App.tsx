import { Archive, FileUp, MonitorSmartphone, Repeat2, Settings as Gear, Trash2 } from 'lucide-react';
import { AutoPage } from '../budget/ui/Auto';
import { VERSION } from '../budget/version';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { hidden, setHidden } from '../budget/core/money';
import type { Overview } from '../budget/core/read';
import { Logo } from '../budget/Logo';
import { LegalLinks, LegalPage } from '../budget/ui/Legal';
import { DeviceChoices } from '../budget/ui/Device';
import { BudgetSettings } from '../budget/ui/BudgetSettings';
import type { News } from '../budget/ui/Home';
import { count, lastBatch, Loading, Messages, refresh, say, setWords, showTime } from '../budget/ui/kit';
import { getPref, setPref } from '../budget/ui/motion';
import Shell, { type Site } from '../budget/ui/Shell';
import { offlineState, onOffline, useUpdate as startUpdate } from '../shared/offline';
import { client, type State } from './client';
import { Connection, Progress, stuckOf, useClient } from './Connection';
import { PcBackup } from './PcBackup';
import { later } from '../budget/ui/kit';

/* Loaded when first opened, like in NSBudget. */
const ImportPage = later(async () => (await import('../budget/ui/Import')).ImportPage);
import { canInstall, framed, install, isInstalled, leaveToBudget, onInstall } from './install';

client.onCopy = refresh;

/* "Saved" must mean saved on the phone. These words are used only just after a change made here. */
setWords((text) => {
  const { id, at, done } = client.lastSave;
  if (!text || !id || Date.now() - at > 1500 || !/saved|added|trash|undone|restored|changed|marked|skipped/i.test(text) || /\bnot\b|could/i.test(text)) return text;
  const { link, loading, remembered, storeProblem, jobs } = client.state;
  const where = done ? 'Saved on your phone.'
    : link === 'on' && !loading && !jobs.some((j) => j.stuck) ? 'Sending to your phone…'
      : `Kept ${remembered && !storeProblem ? 'on this PC' : 'in this window'}. Not saved on your phone yet.`;
  /* an import says how many entries and parts, so that stays (9 Dec 2026) */
  return /saved|added/i.test(text) && !/ from the (statement|sheet)/.test(text) ? where : `${text} ${where}`;
});
client.onDone = (id) => {
  const last = client.lastSave;
  if (id !== last.id || Date.now() - last.at > 15_000) return;
  say('Saved on your phone.', lastBatch() === id ? id : '');
};

function useNews(): News | null {
  const s = useClient();
  const stuck = stuckOf(s).length;
  if (stuck) return { text: `${count(stuck, 'change')} ${stuck === 1 ? 'needs' : 'need'} your choice.`, urgent: true, to: '/connection' };
  if (s.storeProblem) return { text: s.storeProblem, urgent: true, to: '/connection' };
  if (s.jobs.length && s.link === 'off') {
    return { text: `${count(s.jobs.length, 'change')} not saved on your phone yet.`, urgent: !s.remembered, to: '/connection', help: s.remembered ? 'Connect your phone to save them.' : 'Connect your phone before you close this window.' };
  }
  return null;
}

/* Where changes are being saved. Shown on every page. */
function Bar() {
  const s = useClient();
  const stuck = stuckOf(s).length;
  const canEdit = s.budget?.access === 'edit';
  const link = s.link === 'on' ? (s.loading ? `Connected. Loading ${Math.min(100, Math.floor((100 * s.loading.done) / Math.max(1, s.loading.total)))}%…` : 'Connected to your phone.')
    : s.link === 'quiet' ? `Phone paused. You can keep ${canEdit ? 'working' : 'viewing'}.`
      : `Not connected. Temporary copy from ${showTime(new Date(s.lastOn).toISOString())}.`;
  const wait = stuck ? ` ${count(stuck, 'change')} ${stuck === 1 ? 'needs' : 'need'} your choice.`
    : s.jobs.length ? ` ${count(s.jobs.length, 'change')} not saved on your phone yet. Totals include ${s.jobs.length === 1 ? 'it' : 'them'}.` : '';
  return <>
    <a className={'linked-bar ' + (stuck || (s.jobs.length && s.link !== 'on') ? 'attention' : '')} href="#/connection" data-bar={s.link}><MonitorSmartphone size={18} aria-hidden="true" /><span>{link}{wait}{canEdit ? '' : ' View only.'}</span></a>
    <p className="sr" role="status">{s.link === 'on' ? 'Connected to your phone.' : s.link === 'quiet' ? 'Phone paused.' : 'Not connected.'}</p>
  </>;
}

/* Shown until the Companion is installed. The browser offers the button only when it allows installing. */
function Install() {
  const ready = useSyncExternalStore(onInstall, canInstall);
  if (isInstalled() || framed()) return null;
  return (
    <section className="notice install" aria-labelledby="inst"><h2 id="inst">Install the Companion on this computer</h2>
      <p>It then opens from its own icon on the desktop and taskbar, in its own window, like other programs.</p>
      {ready ? <button type="button" className="main" onClick={() => void install()}>Install the Companion</button>
        : <p>In Chrome or Edge, click the install icon at the end of the address bar, or choose Install in the browser menu.</p>}
    </section>
  );
}

function About({ show }: { show?: (id: string) => void }) {
  const offline = useSyncExternalStore(onOffline, offlineState);
  return (
    <section aria-labelledby="about"><h2 id="about">About NSBudget Companion</h2>
      <p data-offline={offline.ready ? offline.version : ''}>{offline.problem || (offline.ready ? `Version ${VERSION}. Ready to use offline (build ${offline.version}).` : 'Saving the app files for offline use…')}</p>
      <p>The Companion has no ads, trackers or account. Your entries are not sent to us. GitHub hosts the app's files and can see visitors' IP addresses.</p>
      {framed() ? <p><button type="button" data-leave onClick={leaveToBudget}>Use a budget on this computer instead</button></p> : null}
      <LegalLinks show={show} />
      <p>Designed &amp; Developed by: <a href="https://www.niveshsahayak.in/" target="_blank" rel="noreferrer">Nivesh Sahayak</a></p>
    </section>
  );
}

const site = (s: State): Site => ({
  name: 'NSBudget Companion',
  /* Recurring entries (owner 9 Dec 2026: "can't find recurring entries in Companion"): the list and its changes; the phone adds the due entries */
  manage: [['/recurring', 'Recurring entries', Repeat2], ...(s.budget?.access === 'edit' ? [['/import', 'Import entries', FileUp] as [string, string, typeof FileUp]] : []), ['/backup', 'Backup', Archive], ['/connection', 'Connection', MonitorSmartphone], ['/trash', 'Trash', Trash2], ['/settings', 'Settings', Gear]],
  pages: { import: { title: 'Import entries', draw: (view: Overview) => <ImportPage view={view} /> }, backup: { title: 'Backup', draw: () => <PcBackup /> }, recurring: { title: 'Recurring entries', draw: (view: Overview) => <AutoPage view={view} /> }, automatic: { title: 'Recurring entries', draw: (view: Overview) => <AutoPage view={view} /> }, connection: { title: 'Connection', draw: (view: Overview) => <><h1 tabIndex={-1}>Connection</h1><Connection view={view} /></> } },
  useNews,
  bar: <Bar />,
  viewOnly: s.budget?.access !== 'edit',
  canDelete: s.budget?.access === 'edit',
  settings: (view) => <>
    <h1 tabIndex={-1}>Settings</h1>
    {s.budget?.access === 'edit' ? <><p className="lead">The budget's settings are saved on your phone, like any other change.</p><BudgetSettings key={view.settings.rev} view={view} /></>
      : <p className="lead">This computer can only view the budget. Change the budget's settings on your phone.</p>}
    <p className="lead">The choices below are only for this computer.</p>
    <DeviceChoices view={view} />
    <Install />
    <About />
  </>,
});

function Start({ s }: { s: State }) {
  const offline = useSyncExternalStore(onOffline, offlineState);
  /* Before connecting there are no app screens, so the legal pages open here, with a Back button. */
  const [legal, setLegal] = useState('');
  useEffect(() => {
    document.title = 'NSBudget Companion';
    const go = (e: Event): void => setLegal((e as CustomEvent<string>).detail);
    addEventListener('nsb-legal', go);
    return () => removeEventListener('nsb-legal', go);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [legal]);
  if (legal) return <main className="gate" id="main"><LegalPage id={legal} back={() => setLegal('')} /></main>;
  return (
    <main className="gate" id="main">
      <Logo height={72} />
      <h1 tabIndex={-1}>NSBudget Companion</h1>
      <p>Use your phone's budget on this computer, or on a family member's phone. The budget always stays on the phone it belongs to.</p>
      {offline.update ? <p className="notice news"><span>An update is ready.</span><button type="button" onClick={startUpdate}>Use the update</button></p> : null}
      {s.loading && s.link !== 'off' ? <section aria-label="Loading"><h2>Opening {s.budget?.name}</h2><Progress s={s} /></section> : null}
      <Connection view={null} />
      <Install />
      <About show={setLegal} />
    </main>
  );
}

export default function App() {
  const s = useClient();
  const [mask, setMask] = useState(() => {
    setHidden(getPref('hide') === 'yes');
    return hidden();
  });
  useEffect(() => void client.start(), []);
  /* These changes would be lost if this window closes. */
  const risky = s.jobs.length > 0 && (!s.remembered || !!s.storeProblem);
  useEffect(() => {
    if (!risky) return;
    const warn = (e: BeforeUnloadEvent): void => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [risky]);

  if (!s.started) return <Loading text="Opening NSBudget Companion…" />;
  return (
    <>
      {s.full ? <Shell key={String(mask)} site={site(s)} hide={(on) => {
        setHidden(on);
        setMask(on);
        setPref('hide', on ? 'yes' : '');
        setTimeout(() => document.querySelector<HTMLElement>('[data-hide]')?.focus(), 200);
      }} /> : <Start s={s} />}
      <Messages />
    </>
  );
}

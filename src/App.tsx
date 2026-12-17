import { ChevronRight, Shirt, CalendarRange, FileText, FileUp, Flame, MonitorSmartphone, Plane, QrCode, Repeat2, Settings as Gear, ShoppingCart, Trash2, type LucideIcon } from 'lucide-react';
import { AutoPage } from '../budget/ui/Auto';
import { Buddy } from '../budget/ui/Buddy';
import { HelperFace } from '../budget/ui/HelperFace';
import { helperName, onHelper, picked } from '../budget/ui/helper';
import { PlanningPage } from '../budget/ui/Planning';
import { ReceivePage } from '../budget/ui/Pay';
import { StreakPage, WardrobePage } from '../budget/ui/Streak';
import { VERSION } from '../budget/version';
import { CheckUpdate } from '../budget/ui/CheckUpdate';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { hidden, setHidden } from '../budget/core/money';
import type { Overview } from '../budget/core/read';
import { Logo } from '../budget/Logo';
import { LegalLinks, LegalPage } from '../budget/ui/Legal';
import { DeviceChoices } from '../budget/ui/Device';
import type { News } from '../budget/ui/Home';
import { count, lastBatch, later, Loading, Messages, refresh, say, setWords, showTime } from '../budget/ui/kit';
import { getPref, setPref } from '../budget/ui/motion';
import Shell, { type Site } from '../budget/ui/Shell';
import { offlineState, onOffline, useUpdate as startUpdate } from '../shared/offline';
import { client, type State } from './client';
import { Connection, Progress, stuckOf, useClient } from './Connection';
import { canInstall, framed, install, isInstalled, leaveToBudget, onInstall } from './install';
import { english, setStartLang, translator, useStartLang, type StartLang, type T } from './startLang';

client.onCopy = refresh;

/* "Saved" must mean saved on the phone. These words are used only just after a change made here. */
setWords((text) => {
  const { id, at, done } = client.lastSave;
  if (!text || !id || Date.now() - at > 1500 || !/saved|added|trash|undone|restored|changed|marked|skipped/i.test(text) || /\bnot\b|could/i.test(text)) {
    /* a message with details that comes a moment after its last change ("600 entries added, in 3 parts") is kept for "Saved on your phone" */
    if (text && /added/i.test(text) && /\d/.test(text)) { lead = text; leadAt = Date.now(); }
    return text;
  }
  const { link, loading, remembered, storeProblem, jobs } = client.state;
  const where = done ? 'Saved on your phone.'
    : link === 'on' && !loading && !jobs.some((j) => j.stuck) ? 'Sending to your phone…'
      : `Kept ${remembered && !storeProblem ? 'on this PC' : 'in this window'}. Not saved on your phone yet.`;
  /* a plain "Saved" becomes where it is saved; a message with details ("600 entries added, in 3 parts") keeps them (9 Dec 2026) */
  /* a plain "Saved" from one part of a long import must not wipe the detailed message said a moment before */
  const plain = /saved|added/i.test(text) && !/\d/.test(text);
  if (!plain) { lead = text; leadAt = Date.now(); } else if (Date.now() - leadAt > 8000) lead = '';
  return lead ? `${lead} ${where}` : where;
});
let lead = '';
let leadAt = 0;
client.onDone = (id) => {
  const last = client.lastSave;
  if (id !== last.id || Date.now() - last.at > 15_000) return;
  /* parts of a long import still on their way: say it once, when the last one is saved */
  if (client.state.jobs.length) return;
  say(lead ? `${lead} Saved on your phone.` : 'Saved on your phone.', lastBatch() === id ? id : '');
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
function Install({ t = english }: { t?: T }) {
  const ready = useSyncExternalStore(onInstall, canInstall);
  if (isInstalled() || framed()) return null;
  return (
    <section className="notice install" aria-labelledby="inst"><h2 id="inst">{t('Install the Companion on this computer')}</h2>
      <p>{t('It then opens from its own icon on the desktop and taskbar, in its own window, like other programs.')}</p>
      {ready ? <button type="button" className="main" onClick={() => void install()}>{t('Install the Companion')}</button>
        : <p>{t('In Chrome or Edge, click the install icon at the end of the address bar, or choose Install in the browser menu.')}</p>}
    </section>
  );
}

function About({ show, t = english, lang = 'en' }: { show?: (id: string) => void; t?: T; lang?: StartLang }) {
  const offline = useSyncExternalStore(onOffline, offlineState);
  return (
    <section aria-labelledby="about"><h2 id="about">{t('About NSBudget Companion')}</h2>
      <CheckUpdate version={VERSION} />
      <p data-offline={offline.ready ? offline.version : ''} className="soft">{t(offline.problem) || (offline.ready ? t('Ready to use offline (build {build}).', { build: offline.version }) : t('Saving the app files for offline use…'))}</p>
      <p>{t("The Companion has no ads, trackers or account. Your entries stay on your phone and are never sent to us. The app's files come from GitHub, which, like any website host, sees your device's internet address when they load.")}</p>
      {framed() ? <p><button type="button" data-leave onClick={leaveToBudget}>{t('Use a budget on this computer instead')}</button></p> : null}
      {lang === 'en' ? <LegalLinks show={show} /> : <>
        {/* the start screen in Hindi or Punjabi: the reading pages open in that language on budget.niveshsahayak.in (owner 17 Dec 2026); the licences stay English, inside the app */}
        <ul className="rows menu legal" data-about-langs>{([['help', t('Help')], ['whats-new', t("What's new")], ['keyboard-shortcuts', t('Keyboard shortcuts')], ['privacy-policy', t('Privacy policy')], ['terms-of-use', t('Terms of use')], ['disclaimer', t('Disclaimer')]] as [string, string][]).map(([id, name]) =>
          <li key={id}><a className="item" href={id === 'help' ? `https://help.niveshsahayak.in/${lang}/nsbudget/help/` : `https://budget.niveshsahayak.in/${lang}/${id}/`} lang={lang} target="_blank" rel="noopener noreferrer"><span className="text"><strong>{name}</strong></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>)}
          <li><a className="item" href="#/legal/licences" onClick={show ? (e) => { e.preventDefault(); show('licences'); } : undefined}><span className="text"><strong>{t('Open-source licences')}</strong></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li></ul>
        <p className="soft">{t('These pages open on our website.')}</p></>}
      <p>Designed &amp; Developed by: <a href="https://www.niveshsahayak.in/" target="_blank" rel="noreferrer">Nivesh Sahayak</a></p>
    </section>
  );
}

/* The same screens as NSBudget, loaded when first opened. What they change is sent to the phone like any other change. */
const HelperPage = later(async () => (await import('../budget/ui/HelperPage')).HelperPage);
const AheadPage = later(async () => (await import('../budget/ui/AheadPage')).AheadPage);
const SummaryPage = later(async () => (await import('../budget/ui/Summary')).SummaryPage);
const ShoppingPage = later(async () => (await import('../budget/ui/Shopping')).ShoppingPage);
const TaxYearPage = later(async () => (await import('../budget/ui/TaxYear')).TaxYearPage);
const ImportPage = later(async () => (await import('../budget/ui/Import')).ImportPage);
const ReportProblemPage = later(async () => (await import('../budget/ui/ReportProblem')).ReportProblemPage);

/* The helper in the corner of Home; its reminder here is about changes still waiting for the phone. */
function Helpers({ view }: { view: Overview }) {
  const news = useNews();
  return <Buddy view={view} news={news} />;
}

const site = (s: State): Site => ({
  name: 'NSBudget Companion',
  /* Recurring entries (owner 9 Dec 2026: "can't find recurring entries in Companion"): the list and its changes; the phone adds the due entries */
  /* Every NSBudget screen except the phone's own: backups, budget settings, PIN, History and the Companion link (owner 9 Dec 2026) */
  manage: [['/ahead', 'Look ahead', CalendarRange], ['/summary', 'Month summary', FileText], ['/recurring', 'Recurring entries', Repeat2], ['/planning', 'Planning', Plane], ['/shopping', 'Shopping list', ShoppingCart], ['/streak', 'Streak and badges', Flame], ['/wardrobe', 'Wardrobe', Shirt], ['/receive', 'Receive money', QrCode], ['/import', 'Import entries', FileUp], ['/connection', 'Connection', MonitorSmartphone], ['/trash', 'Trash', Trash2], ['/settings', 'Settings', Gear]],
  pages: {
    recurring: { title: 'Recurring entries', draw: (view: Overview) => <AutoPage view={view} /> },
    automatic: { title: 'Recurring entries', draw: (view: Overview) => <AutoPage view={view} /> },
    connection: { title: 'Connection', draw: (view: Overview) => <><h1 tabIndex={-1}>Connection</h1><Connection view={view} /></> },
    helper: { title: 'Helper', draw: (view: Overview) => <HelperPage view={view} /> },
    ahead: { title: 'Look ahead', draw: (view: Overview) => <AheadPage view={view} /> },
    summary: { title: 'Month summary', draw: (view: Overview) => <SummaryPage view={view} /> },
    planning: { title: 'Planning', draw: (view: Overview) => <PlanningPage view={view} /> },
    shopping: { title: 'Shopping list', draw: (view: Overview) => <ShoppingPage view={view} /> },
    taxyear: { title: 'Tax year summary', draw: (view: Overview) => <TaxYearPage view={view} /> },
    streak: { title: 'Streak', draw: () => <StreakPage /> },
    wardrobe: { title: 'Wardrobe', draw: () => <WardrobePage /> },
    receive: { title: 'Receive money', draw: (view: Overview) => <ReceivePage view={view} /> },
    import: { title: 'Import entries', draw: (view: Overview) => <ImportPage view={view} /> },
    'report-problem': { title: 'Send a problem', draw: () => <ReportProblemPage /> },
  },
  tab: { to: '/helper', name: () => (picked() ? helperName() : 'Helper'), Icon: HelperFace as unknown as LucideIcon, watch: onHelper },
  Background: Helpers,
  useNews,
  bar: <Bar />,
  viewOnly: s.budget?.access !== 'edit',
  settings: (view) => <>
    <h1 tabIndex={-1}>Settings</h1>
    <p className="lead">These choices are only for this computer. Change the budget's own settings on your phone.</p>
    <DeviceChoices view={view} />
    <Install />
    <About />
  </>,
});

function Start({ s }: { s: State }) {
  const offline = useSyncExternalStore(onOffline, offlineState);
  /* the start screen alone can be read in Hindi or Punjabi (owner 17 Dec 2026); once connected, everything is English */
  const lang = useStartLang();
  const t = translator(lang);
  useEffect(() => {
    document.documentElement.lang = lang;
    return () => { document.documentElement.lang = 'en'; };
  }, [lang]);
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
      <div className="start-langs" role="group" aria-label="Language of this screen">{([['en', 'English'], ['hi', 'हिन्दी'], ['pa', 'ਪੰਜਾਬੀ']] as [StartLang, string][]).map(([c, name]) =>
        <button key={c} type="button" lang={c} aria-pressed={lang === c} data-start-lang={c} onClick={() => setStartLang(c)}>{name}</button>)}</div>
      <h1 tabIndex={-1}>NSBudget Companion</h1>
      <p>{t("Use your phone's budget on this computer, or on a family member's phone. The budget always stays on the phone it belongs to.")}</p>
      {lang !== 'en' ? <p className="soft">{t('Once connected, the Companion is in English, like NSBudget.')}</p> : null}
      {offline.update ? <p className="notice news"><span>{t('An update is ready.')}</span><button type="button" onClick={startUpdate}>{t('Use the update')}</button></p> : null}
      {s.loading && s.link !== 'off' ? <section aria-label="Loading"><h2>{t('Opening {name}', { name: s.budget?.name ?? '' })}</h2><Progress s={s} /></section> : null}
      <Connection view={null} t={t} />
      <Install t={t} />
      <About show={setLegal} t={t} lang={lang} />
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

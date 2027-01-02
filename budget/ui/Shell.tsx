/* The menu and all the screens used by NSBudget and the Companion. */
import { FromUs, SponsorCard } from './Offers';
import { noteOpen } from './opens';
import { keepSeason } from './wardrobe';
import { hooks } from '../core/hooks';
import { VERSION } from '../version';
import { LegalPage, LEGAL } from './Legal';
import { MENU_KEYS, startKeyTips } from './keytips';
import { Blocks, X, RefreshCw, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, ChartNoAxesColumn, ChartPie, Contact, HandCoins, House, List, Menu, Plus, Repeat, Tags, Target, WalletMinimal, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { offlineState, onOffline, useUpdate } from '../../shared/offline';
import { today } from '../core/money';
import { overview, type Overview } from '../core/read';
import { isMoney } from './entry';
import { startRows } from './rows';
import { Logo } from '../Logo';
import { AccountForm, AccountPage, AccountsPage } from './Accounts';
import { BillForm, BillsPage } from './Bills';
import { HomeParts } from './Device';
import { toolsOn } from './optional';
import { EntriesPage } from './Entries';
import { EditEntry, NewEntry } from './EntryForm';
import Home, { type News } from './Home';
import { back, go, isReturning, later, Loading, loadLater, refresh, returnToPlace, swap, useData, useRoute, useWide, type Route } from './kit';
import { getPref, START_PAGES, still } from './motion';
import { setCoinCurrency } from './Gullu';
import { BudgetForm, BudgetsPage, GoalForm, GoalsPage } from './Plans';
import { ReportsPage } from './Reports';

/* Optional tools' screens load only when one is opened (owner 23 Dec 2026), so people who never turn them on never load them.
   They are still saved for offline use with the rest of the app. */
type V = { view: Overview }; type VI = V & { id: string }; type VIA = VI & { ask: URLSearchParams };
const notesPages = () => import('./NotesPages');
const tools1 = () => import('./Tools');
const tools2 = () => import('./Tools2');
const NotesPage = later<V>(() => notesPages().then((m) => m.NotesPage), false);
const NoteForm = later<VIA>(() => notesPages().then((m) => m.NoteForm), false);
const RegistersPage = later<V>(() => tools1().then((m) => m.RegistersPage), false);
const RegisterPage = later<VIA>(() => tools1().then((m) => m.RegisterPage), false);
const CashCounterPage = later<V>(() => tools1().then((m) => m.CashCounterPage), false);
const PoliciesPage = later<V>(() => tools1().then((m) => m.PoliciesPage), false);
const PolicyPage = later<VI>(() => tools1().then((m) => m.PolicyPage), false);
const WishlistPage = later<V>(() => tools1().then((m) => m.WishlistPage), false);
const ShagunPage = later<V>(() => tools2().then((m) => m.ShagunPage), false);
const WarrantiesPage = later<V>(() => tools2().then((m) => m.WarrantiesPage), false);
const WarrantyPage = later<VI>(() => tools2().then((m) => m.WarrantyPage), false);
const StaffListPage = later<V>(() => tools2().then((m) => m.StaffListPage), false);
const StaffPage = later<VIA>(() => tools2().then((m) => m.StaffPage), false);
const RentListPage = later<V>(() => tools2().then((m) => m.RentListPage), false);
const RentPage = later<VIA>(() => tools2().then((m) => m.RentPage), false);
const VehiclesPage = later<V>(() => tools2().then((m) => m.VehiclesPage), false);
const VehiclePage = later<VIA>(() => tools2().then((m) => m.VehiclePage), false);
const PocketListPage = later<V>(() => tools2().then((m) => m.PocketListPage), false);
const PocketPage = later<VIA>(() => tools2().then((m) => m.PocketPage), false);
const tools3 = () => import('./Tools3');
const CommitteeListPage = later<V>(() => tools3().then((m) => m.CommitteeListPage), false);
const CommitteePage = later<VIA>(() => tools3().then((m) => m.CommitteePage), false);
const GasListPage = later<V>(() => tools3().then((m) => m.GasListPage), false);
const GasPage = later<VIA>(() => tools3().then((m) => m.GasPage), false);
const MeterListPage = later<V>(() => tools3().then((m) => m.MeterListPage), false);
const MeterPage = later<VIA>(() => tools3().then((m) => m.MeterPage), false);
const LentListPage = later<V>(() => tools3().then((m) => m.LentListPage), false);
const LentPage = later<VI>(() => tools3().then((m) => m.LentPage), false);
const EventListPage = later<V>(() => tools3().then((m) => m.EventListPage), false);
const EventPage = later<VIA>(() => tools3().then((m) => m.EventPage), false);
const MedicineListPage = later<V>(() => tools3().then((m) => m.MedicineListPage), false);
const MedicinePage = later<VIA>(() => tools3().then((m) => m.MedicinePage), false);

const CalendarPage = later(async () => (await import('./Calendar')).CalendarPage);
const DebtsPage = later(async () => (await import('./Debts')).DebtsPage);
const DebtPage = later(async () => (await import('./Debts')).DebtPage);
const ListsPage = later(async () => (await import('./Lists')).ListsPage);
const NamesPage = later(async () => (await import('./Names')).NamesPage);
const TrashPage = later(async () => (await import('./Records')).TrashPage);

const noWatch = (): (() => void) => () => undefined;
const noName = (): string => '';
const NAV: [string, string, LucideIcon][] = [['/', 'Home', House], ['/entries', 'Entries', List], ['/reports', 'Reports', ChartNoAxesColumn], ['/accounts', 'Accounts', WalletMinimal], ['/more', 'More', Menu]];
const SIDE: [string, [string, string, LucideIcon][]][] = [['Your money', [['/', 'Home', House], ['/entries', 'Entries', List], ['/accounts', 'Accounts', WalletMinimal], ['/reports', 'Reports', ChartNoAxesColumn], ['/calendar', 'Calendar', CalendarDays]]],
  ['Plan', [['/budgets', 'Budgets', ChartPie], ['/bills', 'Bills', Repeat], ['/goals', 'Goals', Target], ['/debts', 'Loans and lending', HandCoins]]]];
const MANAGE: Item[] = [['/categories', 'Categories', Tags], ['/names', 'Shops and people', Contact]];

/* NSBudget and the Companion use these screens. Each one adds its own parts here. */
export type Site = {
  name: string;
  /* More links for the Manage menu. */
  manage: Item[];
  pages: Record<string, { title: string; draw: (view: Overview) => ReactNode }>;
  /* What Home shows under Needs your attention. It is a hook, so each app must always use the same one. */
  useNews: () => News | null;
  /* Shown above every page. */
  bar?: ReactNode;
  /* Nothing can be changed. */
  viewOnly?: boolean;
  /* NSBudget shows its offers (Offers.tsx); the Companion does not. */
  offers?: boolean;
  /* Only NSBudget can delete things forever. */
  canDelete?: boolean;
  /* An extra tab before More, with a name that can change (NSBudget: the helper, owner 9 Dec 2026). */
  tab?: { to: string; name: () => string; Icon: LucideIcon; watch?: (cb: () => void) => () => void };
  /* Runs while the app is open, with the budget (NSBudget: automatic items). */
  Background?: (p: { view: Overview }) => ReactNode;
  settings: (view: Overview) => ReactNode;
};
type Item = [string, string, LucideIcon];
const TOOLS: [string, string, LucideIcon, string][] = [
  ['/budgets', 'Budgets', ChartPie, 'c4'], ['/bills', 'Bills', Repeat, 'c7'], ['/goals', 'Goals', Target, 'c5'],
  ['/calendar', 'Calendar', CalendarDays, 'c1'], ['/debts', 'Loans and lending', HandCoins, 'c3'],
];

/* Screens that plan money ahead sit with Budgets and Bills under Plan, not in the Manage list (owner, 12 Dec 2026). Each app
   still lists them in its own Manage items; only the ones an app has are shown. */
const PLAN_MORE: Record<string, string> = { '/ahead': 'c6', '/recurring': 'c2', '/planning': 'c1', '/shopping': 'c5', '/summary': 'c8' };
const planOf = (items: Item[]): [string, string, LucideIcon, string][] => items.filter(([to]) => PLAN_MORE[to]).map(([to, name, Icon]) => [to, name, Icon, PLAN_MORE[to]!]);
const manageOf = (items: Item[]): Item[] => items.filter(([to]) => !PLAN_MORE[to]);

/* A new version (owner, 12 Dec 2026: "every update notification is strict and user can't hide it"): a slim bar at the top
   with Update and a close button. Closed, it stays away until NSBudget is opened again, and More offers the update instead. */
const LATER = 'nsbudget-update-later';
const updateLaterNow = (): boolean => { try { return sessionStorage.getItem(LATER) === '1'; } catch { return false; } };
const laterUpdate = (): void => { try { sessionStorage.setItem(LATER, '1'); } catch { /* private mode: it stays closed until the page reloads */ } };
function UpdateBar({ later }: { later: () => void }) {
  return (
    <div className="update-bar" data-update role="status">
      <RefreshCw size={18} aria-hidden="true" /><span>A new version is ready</span>
      <button type="button" className="main" onClick={useUpdate}>Update</button>
      <button type="button" className="icon plain-button" data-update-later aria-label="Later" title="Later" onClick={later}><X size={18} aria-hidden="true" /></button>
    </div>
  );
}

const MANAGE_COLOUR: Record<string, string> = { '/categories': 'c5', '/names': 'c1', '/streak': 'c7', '/wardrobe': 'c4', '/receive': 'c6', '/offers': 'c3', '/recommend': 'c3', '/import': 'c2', '/backup': 'c1', '/companion': 'c6' };

/* More (owner, 2 Jan 2027: the long list of cards looked scattered; he chose icons, one box per group, Settings at the top). */
type Tile = { to: string; name: string; Icon: LucideIcon; colour: string; tool?: string; invite?: boolean };
const MORE_GROUPS: [string, string[]][] = [
  ['Plan', ['/budgets', '/goals', '/planning', '/shopping']],
  ['Bills and money', ['/bills', '/recurring', '/debts', '/receive']],
  ['Calendar and summary', ['/calendar', '/ahead', '/summary']],
  ['Set up', ['/categories', '/names', '/import']],
  ['Backup and devices', ['/backup', '/companion', '/connection', '/history', '/trash']],
  ['Rewards and sharing', ['/streak', '/wardrobe', '/offers', '/recommend']],
];
const SHORT: Record<string, string> = { '/recommend': 'Recommend' };
function MoreBox({ title, list }: { title: string; list: Tile[] }) {
  return (
    <section className="more-group" aria-label={title}>
      <h2>{title}</h2>
      <ul className="more-grid" {...(list[0]?.tool ? { 'data-my-tools': '' } : {})}>{list.map((x) => <li key={x.to}><a href={'#' + x.to} {...(x.tool ? { 'data-my-tool': x.tool } : {})} {...(x.invite ? { 'data-opt-invite': '' } : {})}><span className={'badge ' + x.colour}><x.Icon size={22} aria-hidden="true" /></span><span>{x.name}</span></a></li>)}</ul>
    </section>
  );
}

function MorePage({ items, offers, view, canTurn }: { items: Item[]; offers?: boolean; view: Overview; canTurn: boolean }) {
  const offline = useSyncExternalStore(onOffline, offlineState);
  const mine = toolsOn(view.settings);
  /* What this app has (the Companion has fewer), by address; whatever no group names goes under Backup and devices. */
  const all: Tile[] = [...TOOLS, ...items.map(([to, name, Icon]): (typeof TOOLS)[number] => [to, name, Icon, PLAN_MORE[to] ?? MANAGE_COLOUR[to] ?? 'c8'])].map(([to, name, Icon, colour]) => ({ to, name: SHORT[to] ?? name, Icon, colour }));
  const gear = all.find((x) => x.to === '/settings'), settings = gear ? { Icon: gear.Icon } : null;
  const named = new Set(MORE_GROUPS.flatMap(([, list]) => list));
  const groups = MORE_GROUPS.map(([title, list]): [string, Tile[]] => {
    const out = list.map((to) => all.find((x) => x.to === to)).filter((x): x is Tile => !!x);
    if (title === 'Set up' && canTurn) out.push({ to: '/settings/tools', name: 'Optional tools', Icon: Blocks, colour: 'c3', invite: !mine.length });
    if (title === 'Backup and devices') out.push(...all.filter((x) => !named.has(x.to) && x.to !== '/settings'));
    return [title, out];
  }).filter(([, list]) => list.length);
  /* The optional features that are on (owner 22 Dec 2026) have their own box. */
  if (mine.length) groups.splice(3, 0, ['My tools', mine.map((t): Tile => ({ to: t.to, name: t.name, Icon: t.Icon, colour: t.colour, tool: t.id }))]);
  return (
    <>
      <div className="more-top"><h1 tabIndex={-1}>More</h1>{settings ? <a className="button more-set" href="#/settings" data-more-settings><settings.Icon size={18} aria-hidden="true" />Settings</a> : null}</div>
      {offline.update ? <button type="button" className="news update-row" data-update-more onClick={useUpdate}><RefreshCw size={20} aria-hidden="true" /><span>A new version is ready. Tap to update.</span></button> : null}
      <div className="more-groups">{groups.map(([title, list]) => <MoreBox key={title} title={title} list={list} />)}</div>
      {offers ? <div className="more-offers"><FromUs /><SponsorCard spot={0} /></div> : null}
    </>
  );
}

function section(r: Route): string {
  if (r.page === 'new' || r.page === 'entry') return '/entries';
  if (r.page === 'account' || r.page === 'add-account' || r.page === 'lists') return '/accounts';
  const parent: Record<string, string> = { budget: '/budgets', bill: '/bills', goal: '/goals', debt: '/debts', home: '/settings', note: '/notes', policy: '/insurance' };
  if (Object.hasOwn(parent, r.page)) return parent[r.page]!;
  return '/' + r.page;
}

const TITLES: Record<string, string> = {
  '': 'Home', entries: 'Entries', new: 'New entry', entry: 'Entry', accounts: 'Accounts', categories: 'Categories', account: 'Account', 'add-account': 'Add account or category',
  lists: 'Add from the lists', budgets: 'Budgets', budget: 'Budget', reports: 'Reports', bills: 'Bills', bill: 'Bill', calendar: 'Calendar', goals: 'Goals', goal: 'Goal', debts: 'Loans and lending', debt: 'Debt thread', names: 'Shops and people',
  more: 'More', legal: 'Help and legal pages', trash: 'Trash', settings: 'Settings', home: 'What Home shows', notes: 'Notes', note: 'Note', register: 'Daily register', 'cash-count': 'Cash counter', insurance: 'Insurance', policy: 'Policy', wishlist: 'Wishlist',
  shagun: 'Shagun register', warranty: 'Warranty register', staff: 'House help', rent: 'Rent register', vehicle: 'Vehicle log', pocket: 'Pocket money',
  committee: 'Committee', gas: 'Gas cylinder', meter: 'Meter readings', lent: 'Lent things', event: 'Function planner', medicine: 'Medicine refills',
};

type PageProps = { route: Route; view: Overview; hide: (on: boolean) => void; site: Site };

/* With View only, forms show their details but cannot be changed. */
const isForm = (r: Route): boolean => ['new', 'entry', 'add-account', 'lists', 'bill', 'budget', 'goal', 'note', 'policy'].includes(r.page) || (r.page === 'account' && r.more === 'edit')
  || (r.page === 'warranty' && !!r.id) || (r.page === 'lent' && !!r.id) || (TOOL_FORMS.includes(r.page) && (r.id === 'new' || !!r.ask.get('edit')));
const TOOL_FORMS = ['staff', 'rent', 'vehicle', 'pocket', 'register', 'committee', 'gas', 'meter', 'event', 'medicine'];
function Page(p: PageProps) {
  const { route: r, site } = p;
  if (!site.viewOnly || !isForm(r)) return <Content {...p} />;
  const close = <button type="button" className="close-view" onClick={() => back(section(r))}>Close</button>;
  const isNew = ['new', 'add-account', 'lists'].includes(r.page) || !r.id || r.id === 'new';
  if (isNew) return <><h1 tabIndex={-1}>View only</h1><p>This computer can only view the budget. Someone can change this on the phone, in Companion.</p>{close}</>;
  return <><p className="notice">View only. Nothing here can be changed.</p><fieldset disabled className="plain-set view-form"><Content {...p} /></fieldset>{close}</>;
}

function Content({ route: r, view, hide, site }: PageProps) {
  if (Object.hasOwn(site.pages, r.page)) return site.pages[r.page]!.draw(view);
  switch (r.page) {
    case '': return <Home view={view} hide={hide} useNews={site.useNews} />;
    case 'reports': return <ReportsPage view={view} ask={r.ask} />;
    case 'entries': return <EntriesPage view={view} account={r.ask.get('account') ?? ''} ask={r.ask} />;
    case 'new': return <NewEntry view={view} account={r.ask.get('account') ?? ''} what={r.ask.get('what') ?? ''} use={r.ask.get('use') ?? ''} date={r.ask.get('date') ?? ''} tab={r.ask.get('tab') ?? ''} copy={r.ask.get('copy') ?? ''} />;
    case 'entry': return <EditEntry view={view} id={r.id} />;
    case 'accounts': return <AccountsPage view={view} categories={false} />;
    case 'categories': return <AccountsPage view={view} categories />;
    case 'add-account': return <AccountForm view={view} id="" type={r.ask.get('type') ?? ''} kind={r.ask.get('kind') ?? ''} />;
    case 'account': return r.more === 'edit' ? <AccountForm view={view} id={r.id} type="" /> : <AccountPage view={view} id={r.id} />;
    case 'lists': return <ListsPage view={view} list={r.ask.get('list') ?? ''} />;
    case 'budgets': return <BudgetsPage view={view} month={r.ask.get('month')} />;
    case 'budget': return <BudgetForm view={view} id={r.id} month={r.ask.get('month')} />;
    case 'bills': return <BillsPage view={view} />;
    case 'bill': return <BillForm view={view} id={r.id} account={r.ask.get('account') ?? ''} />;
    case 'calendar': return <CalendarPage view={view} month={r.ask.get('month')} day={r.ask.get('day')} />;
    case 'goals': return <GoalsPage view={view} />;
    case 'goal': return <GoalForm view={view} id={r.id} />;
    case 'debts': return <DebtsPage view={view} />;
    case 'debt': return <DebtPage view={view} id={r.id} />;
    case 'names': return <NamesPage view={view} />;
    case 'trash': return <TrashPage view={view} canDelete={!!site.canDelete} />;
    case 'settings': return site.settings(view);
    case 'home': return <HomeParts view={view} />;
    case 'notes': return <NotesPage view={view} />;
    case 'register': return r.id ? <RegisterPage view={view} id={r.id} ask={r.ask} /> : <RegistersPage view={view} />;
    case 'cash-count': return <CashCounterPage view={view} />;
    case 'insurance': return <PoliciesPage view={view} />;
    case 'policy': return <PolicyPage view={view} id={r.id || 'new'} />;
    case 'wishlist': return <WishlistPage view={view} />;
    case 'shagun': return <ShagunPage view={view} />;
    case 'warranty': return r.id ? <WarrantyPage view={view} id={r.id} /> : <WarrantiesPage view={view} />;
    case 'staff': return r.id ? <StaffPage view={view} id={r.id} ask={r.ask} /> : <StaffListPage view={view} />;
    case 'rent': return r.id ? <RentPage view={view} id={r.id} ask={r.ask} /> : <RentListPage view={view} />;
    case 'vehicle': return r.id ? <VehiclePage view={view} id={r.id} ask={r.ask} /> : <VehiclesPage view={view} />;
    case 'pocket': return r.id ? <PocketPage view={view} id={r.id} ask={r.ask} /> : <PocketListPage view={view} />;
    case 'committee': return r.id ? <CommitteePage view={view} id={r.id} ask={r.ask} /> : <CommitteeListPage view={view} />;
    case 'gas': return r.id ? <GasPage view={view} id={r.id} ask={r.ask} /> : <GasListPage view={view} />;
    case 'meter': return r.id ? <MeterPage view={view} id={r.id} ask={r.ask} /> : <MeterListPage view={view} />;
    case 'lent': return r.id ? <LentPage view={view} id={r.id} /> : <LentListPage view={view} />;
    case 'event': return r.id ? <EventPage view={view} id={r.id} ask={r.ask} /> : <EventListPage view={view} />;
    case 'medicine': return r.id ? <MedicinePage view={view} id={r.id} ask={r.ask} /> : <MedicineListPage view={view} />;
    case 'note': return <NoteForm view={view} id={r.id || 'new'} ask={r.ask} />;
    case 'legal': return <LegalPage id={r.id} />;
    case 'more': return <MorePage items={[...MANAGE, ...site.manage]} offers={site.offers} view={view} canTurn={!site.viewOnly && !!site.canDelete} />;
    default: return <><h1 tabIndex={-1}>Page not found</h1><a className="button" href="#/">Open Home</a></>;
  }
}

/* On a computer, the list stays open beside an entry or account. Its search, filters and position are kept. */
function beside(r: Route, isWide: boolean): 'entries' | 'accounts' | '' {
  if (!isWide) return '';
  if (r.page === 'entries' || r.page === 'new' || r.page === 'entry') return 'entries';
  return (r.page === 'account' && r.more !== 'edit') || r.page === 'accounts' || r.page === 'categories' ? 'accounts' : '';
}

function Workspace({ route: r, view, kind, hide, site }: PageProps & { kind: 'entries' | 'accounts' }) {
  const panel = r.page === 'new' || r.page === 'entry' || r.page === 'account';
  const [list, setList] = useState('');
  useEffect(() => {
    if (r.page === 'entries') setList(r.ask.get('account') ?? '');
  }, [r.key]);
  const type = view.byId.get(r.id)?.type;
  const categories = r.page === 'categories' || (r.page === 'account' && (type === 'expense' || type === 'income' || type === 'benefit'));
  return (
    <div className={`workspace ${kind}${panel ? ' open' : ''}`}>
      <div className="list-pane">{kind === 'entries'
        ? <EntriesPage view={view} account={r.page === 'entries' ? r.ask.get('account') ?? '' : list} beside={panel} open={r.page === 'entry' ? r.id : ''} ask={r.ask} />
        : <AccountsPage view={view} categories={categories} open={panel ? r.id : ''} />}</div>
      {panel ? <div className="side-panel" key={r.key}><Page route={r} view={view} hide={hide} site={site} /></div> : null}
    </div>
  );
}

/* Opens the page chosen in Settings, but only when the app starts without another address. */
let started = false;
function openStart(): void {
  if (started) return;
  started = true;
  const to = getPref('start');
  if (to && START_PAGES.some(([p]) => p === to) && ['', '#', '#/'].includes(location.hash)) go(to);
}

const PLUS: [string, string, LucideIcon][] = [['spend', 'Spending', ArrowUpRight], ['income', 'Income', ArrowDownLeft], ['move', 'Transfer', ArrowLeftRight]];

export default function Shell({ hide, site }: { hide: (on: boolean) => void; site: Site }) {
  const tabName = useSyncExternalStore(site.tab?.watch ?? noWatch, site.tab?.name ?? noName);
  const route = useRoute();
  const isWide = useWide();
  const kind = beside(route, isWide);
  const view = useData(() => overview(), []);
  setCoinCurrency(view?.settings.currency);   /* Gullu's coin shows the budget's currency */
  /* opening NSBudget counts for the streak (owner 11 Dec 2026); the date only, kept on this device */
  const hasBudget = !!view?.settings;
  useEffect(() => {
    if (!hasBudget) return;
    noteOpen(); keepSeason();   /* a bundle opened in its season stays (11 Dec 2026) */
    const back = (): void => { if (document.visibilityState === 'visible') { noteOpen(); keepSeason(); } };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [hasBudget]);
  const offline = useSyncExternalStore(onOffline, offlineState);
  const [updateLater, setUpdateLater] = useState(updateLaterNow);
  /* On an account or debt page the + and New entry buttons start the entry in that account
     (owner 11 Dec 2026: the page's own Add entry button only repeated the + button). */
  const shownAccount = (route.page === 'account' && route.more !== 'edit') || route.page === 'debt' ? view?.byId.get(route.id) : undefined;
  const newHref = shownAccount && isMoney(shownAccount) ? '#/new?account=' + route.id : '#/new';
  const [asking, setAsking] = useState(false);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const lastKind = useRef<string>('');
  const here = section(route);
  const routeNow = useRef(route);
  routeNow.current = route;
  /* Ctrl+K opens the search, Alt+N adds an entry, Ctrl+S saves the open form and F1 shows the keys. None of them types a letter. */
  useEffect(() => {
    const press = (e: KeyboardEvent): void => {
      if (!main.current?.offsetParent || document.querySelector('dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const box = document.querySelector<HTMLInputElement>('[name=search]');
        if (box) return box.select();
        go('/entries');
        setTimeout(() => document.querySelector<HTMLInputElement>('[name=search]')?.focus(), 150);
      } else if (e.key === 'F1' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        go('/legal/keyboard-shortcuts');
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        /* Saves the form that is open, like desktop programs. The browser's own "save page" is never wanted here. */
        e.preventDefault();
        /* The form being typed in comes first, then the first form on the page. */
        const where = (document.activeElement as HTMLElement | null)?.closest('form') ?? main.current;
        const save = [...where.querySelectorAll<HTMLButtonElement>('button[type=submit], form button:not([type]), .save-bar button.main')].find((b) => b.offsetParent && !b.disabled);
        save?.click();
      } else if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && !e.defaultPrevented) {
        /* Esc steps back like desktop programs (owner, 12 Dec 2026: "Esc isn't working"): first it closes what is open on top
           (the helper's bubble, an open menu), then it leaves the screen like Back. A search box with text clears itself first. */
        const at = document.activeElement as HTMLInputElement | null;
        if (at?.type === 'search' && at.value) return;
        if (document.querySelector('[data-bubble], [data-tell], [data-quip]')) { dispatchEvent(new Event('nsb-helper-close')); return; }
        const open = document.querySelector<HTMLDetailsElement>('details[open].menu, details[open][data-menu], .menu-pop details[open]');
        if (open) { open.open = false; return; }
        const r = routeNow.current;
        if (!r.page) return;
        e.preventDefault();
        back(section(r));
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyN' && !site.viewOnly) {
        e.preventDefault();
        if (location.hash !== '#/new') go('/new');
      }
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [site.viewOnly]);
  /* Changing the month or day stays on the same page, so the focus and position are kept. */
  const pageKey = route.page === 'calendar' || route.page === 'budgets' || route.page === 'reports' ? route.page : route.key;
  /* Categories is a tab on the Accounts page. Everything else without its own button is under More. */
  const onPhone = here === '/categories' ? '/accounts' : NAV.some(([to]) => to === here) || site.tab?.to === here ? here : '/more';

  useEffect(openStart, []);
  useEffect(startRows, []);
  useEffect(() => {
    const t = setTimeout(loadLater, 1500);
    return () => clearTimeout(t);
  }, []);
  /* A shortcut on the app icon uses this window, so nothing typed is lost. */
  useEffect(() => {
    type Queue = { setConsumer: (f: (p: { targetURL?: string; files?: { getFile(): Promise<File> }[] }) => void) => void };
    (window as Window & { launchQueue?: Queue }).launchQueue?.setConsumer((p) => {
      /* a .nsbudget file opened from the Files app or the desktop (owner 6 Dec 2026): Backup opens with it chosen */
      if (p.files?.length) {
        void p.files[0]!.getFile().then((f) => { hooks.openBackup = f; go('/backup'); refresh(); });
        return;
      }
      const to = p.targetURL ? new URL(p.targetURL).hash.slice(1) : '';
      if (to) go(to);
    });
  }, []);
  /* The round + button moves out of the way while someone scrolls down. */
  useEffect(() => {
    let last = scrollY;
    const look = (): void => {
      const y = Math.max(0, scrollY);
      if (Math.abs(y - last) < 8) return;
      const end = y + innerHeight > document.documentElement.scrollHeight - 30;
      document.documentElement.toggleAttribute('data-away', y > last && y > 60 && !end);
      last = y;
    };
    addEventListener('scroll', look, { passive: true });
    return () => {
      document.documentElement.removeAttribute('data-away');
      removeEventListener('scroll', look);
    };
  }, []);
  /* While the phone keyboard is open, the bottom menu steps aside and a form's Save row stays just above the keyboard
     (found in the phone walk-through, 6 Dec 2026). Only on touch screens; a computer keyboard changes nothing. */
  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) return;
    const typing = (el: Element | null): boolean => !!el && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=button]):not([type=submit]), textarea, [contenteditable=true]');
    const on = (): void => { document.documentElement.toggleAttribute('data-kb', typing(document.activeElement)); };
    const off = (): void => void setTimeout(on, 120);
    addEventListener('focusin', on);
    addEventListener('focusout', off);
    return () => { removeEventListener('focusin', on); removeEventListener('focusout', off); document.documentElement.removeAttribute('data-kb'); };
  }, []);
  /* The month may have changed while the app was out of sight or the PC was asleep. */
  useEffect(() => {
    let day = today();
    const look = (): void => {
      if (today() === day) return;
      day = today();
      refresh();
    };
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  useEffect(() => startKeyTips(), []);
  useEffect(() => {
    document.title = `${(route.page === 'legal' && (route as { id?: string }).id && LEGAL[(route as { id?: string }).id as string]) || site.pages[route.page]?.title || TITLES[route.page] || 'Page not found'} - ${site.name}`;   // audit 3 Dec: each in-app page has its own tab title
    if (first.current) {
      first.current = false;
      lastKind.current = kind;
      return;
    }
    if (kind && kind === lastKind.current) document.querySelector('.side-panel')?.scrollTo(0, 0);
    else {
      scrollTo(0, 0);
      if (isReturning()) returnToPlace();
    }
    lastKind.current = kind;
    const h = main.current?.querySelector('h1');
    if (h && !main.current!.contains(document.activeElement)) h.focus({ preventScroll: true });
  }, [pageKey]);

  if (view === undefined) return <Loading text="Opening your budget…" />;
  if (!view) return null;
  const key = (to: string): string | undefined => MENU_KEYS['#' + to];
  const link = (phone: boolean) => ([to, name, Icon]: [string, string, LucideIcon]) => (
    <a key={to} href={'#' + to} title={key(to) ? `${name} (Alt+${key(to)})` : undefined} aria-keyshortcuts={key(to) ? 'Alt+' + key(to) : undefined} aria-current={(phone ? onPhone : here) === to ? 'page' : undefined} onClick={() => {
      /* Tapping the open tab again goes to the top of the page. */
      if (route.key === to) scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' });
    }}><Icon size={22} aria-hidden="true" /><span>{name}</span></a>
  );
  const tab: [string, string, LucideIcon][] = site.tab ? [[site.tab.to, tabName, site.tab.Icon]] : [];
  const sides = [[SIDE[0]![0], [SIDE[0]![1][0]!, ...tab, ...SIDE[0]![1].slice(1)]] as (typeof SIDE)[number],
    [SIDE[1]![0], [...SIDE[1]![1], ...planOf(site.manage).map(([to, name, Icon]) => [to, name, Icon] as Item)]] as (typeof SIDE)[number],
    ...SIDE.slice(2), ['Manage', manageOf([...MANAGE, ...site.manage])] as (typeof SIDE)[number]];
  return (
    <div data-view-only={site.viewOnly || undefined} className={'shell' + (route.page === 'new' || route.page === 'entry' ? ' typing' : '') + (route.page === 'add-account' || route.page === 'lists' || route.more === 'edit' || ['bill', 'budget', 'goal', 'policy'].includes(route.page) || (TOOL_FORMS.includes(route.page) && (route.id === 'new' || !!route.ask.get('edit'))) || (route.page === 'lent' && !!route.id) || route.page === 'note' || (route.page === 'warranty' && !!route.id) ? ' form-page' : '')}>
      <div className="titlebar" aria-hidden="true"><img src="./brand/mark-dark.webp" alt="" width="28" height="20" /><span>{site.name}</span><span className="tb-page">{(route.page === 'legal' && (route as { id?: string }).id && LEGAL[(route as { id?: string }).id as string]) || site.pages[route.page]?.title || TITLES[route.page] || ''}</span></div>
      <a className="skip" href="#main" onClick={(e) => {
        e.preventDefault();
        main.current?.focus();
      }}>Skip to content</a>
      <header className="side">
        <a className="brand" href="#/"><Logo height={43} /><small>{view.settings.name}</small></a>
        <a className="button main add" href={newHref} aria-keyshortcuts="Alt+N" onClick={(e) => {
          /* One form replaces another, so Cancel goes back to the page before both. */
          if (route.page !== 'new') return;
          e.preventDefault();
          swap('/new');
        }}><Plus size={20} aria-hidden="true" /> New entry<kbd aria-hidden="true">Alt+N</kbd></a>
        <nav aria-label="Main menu" className="side-nav">{sides.map(([title, items]) => <div key={title} role="group" aria-label={title}><p aria-hidden="true">{title}</p>{items.map(link(false))}</div>)}</nav>
      </header>
      <main ref={main} tabIndex={-1} id="main">
        {offline.update && !updateLater ? <UpdateBar later={() => { laterUpdate(); setUpdateLater(true); }} /> : null}
        {site.bar}
        {site.Background ? <site.Background view={view} /> : null}
        <div key={kind || pageKey} data-route={route.key} className={'page on-' + (route.page || 'home')}>{kind ? <Workspace route={route} view={view} kind={kind} hide={hide} site={site} /> : <Page route={route} view={view} hide={hide} site={site} />}</div>
        <p className="print-credit" aria-hidden="true">Made with NSBudget · Designed &amp; Developed by: Nivesh Sahayak · www.niveshsahayak.in</p>
      </main>
      <StatusBar />
      <nav aria-label="Main menu" className="bottom" style={{ gridTemplateColumns: `repeat(${NAV.length + tab.length}, minmax(0,1fr))` }}>
        {[...NAV.slice(0, 4), ...tab, ...NAV.slice(4)].map(link(true))}
        <a className="plus" href={newHref} aria-haspopup="dialog" onClick={(e) => {
          /* Owner 11 Dec 2026: + first asks what kind of entry, then opens that form. */
          e.preventDefault();
          setAsking(true);
        }}><Plus size={28} aria-hidden="true" /><span className="sr">New entry</span></a>
      </nav>
      {asking ? <dialog ref={(d) => { if (d && !d.open) {
        /* the ✕ and the three choices line up with the real + (in the phone's bottom bar its place depends on the screen width) */
        const p = [...document.querySelectorAll('nav.bottom a.plus, a.plus')].map((x) => x.getBoundingClientRect()).find((r) => r.width > 0);
        if (p && p.width) { d.style.setProperty('--px', Math.round(innerWidth - p.right + p.width / 2) + 'px'); d.style.setProperty('--py', Math.round(innerHeight - p.bottom + p.height / 2) + 'px'); }
        d.showModal(); } }} className="plus-menu" aria-label="New entry" onClose={() => setAsking(false)} onClick={(e) => { if (e.target === e.currentTarget) setAsking(false); }}>
        {/* Three separate round buttons in a line straight above the + (owner 11 Dec 2026: no box around them). */}
        <div className="pm-list">{PLUS.map(([tab, name, Icon], i) => <a key={tab} className={'pm-' + tab} style={{ '--i': PLUS.length - 1 - i } as React.CSSProperties} href={newHref + (newHref.includes('?') ? '&' : '?') + 'tab=' + tab} onClick={() => setAsking(false)}><span className="pm-name">{name}</span><span className="pm-ic"><Icon size={24} aria-hidden="true" /></span></a>)}</div>
        <button type="button" className="pm-close main" onClick={() => setAsking(false)}><X size={28} aria-hidden="true" /><span className="sr">Close</span></button>
      </dialog> : null}
    </div>
  );
}

/* A status bar along the bottom on a computer, like desktop programs have. */
function StatusBar() {
  const offline = useSyncExternalStore(onOffline, offlineState);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = (): void => setOnline(navigator.onLine);
    addEventListener('online', on);
    addEventListener('offline', on);
    return () => {
      removeEventListener('online', on);
      removeEventListener('offline', on);
    };
  }, []);
  return (
    <footer className="statusbar" aria-label="Status">
      <span><i className={online ? 'dot on' : 'dot'} aria-hidden="true" />{online ? 'Online' : 'Offline'}</span>
      <span>{offline.ready ? 'Works offline' : 'Saving files for offline use…'}</span>
      <span className="grow" />
      <span><kbd>Alt</kbd> shortcuts</span><span><kbd>Ctrl</kbd>+<kbd>K</kbd> search</span><span><kbd>Alt</kbd>+<kbd>N</kbd> new entry</span>
      <span title={offline.version ? 'Build ' + offline.version : undefined}>Version {VERSION}</span>
    </footer>
  );
}

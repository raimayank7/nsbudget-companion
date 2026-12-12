/* Streak and badges (owner 6 Dec 2026): the gentle streak of days with entries, rest days, a small calendar and badges.
   Worked out on the device; can be hidden in Settings › Show my streak. */
import { Award, BookOpen, ChevronLeft, ChevronRight, CalendarCheck, CalendarRange, Crown, Flame, Footprints, Gem, Goal, Heart, Hourglass, Lock, MapPin, Medal, NotebookPen, PiggyBank, Shirt, Sparkles, Sun, Target, Trophy, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db } from '../core/db';
import { addDays } from '../core/extras';
import { showDate, today } from '../core/money';
import { badgesOf, monthsTracked, REST_DAYS, streakOf, type Streak } from '../core/streak';
import { useData } from './kit';
import { BUNDLES, READY, bundleKeys, comingSoon, lockWords, nextUp, outfitsFor, placesReady, type Soon } from '../core/wardrobe';
import { helper, onHelper } from './helper';
import { isEarned, keepEarned, keepSeason, keptEarned, outfitOf, placeOf, placeUrl, setOutfit, setPlace } from './wardrobe';
import { openDays } from './opens';
import { PlaceBg } from './PlaceBg';
import { artUrl } from './artPose';
import { Gullu } from './Gullu';

/* The Wardrobe, its own page (owner, 12 Dec 2026: "independent should be better instead of all at one place"): a stage with
   the helper on the chosen place; tapping an outfit or place tries it on the stage, a button keeps it; Gullu or Nidhi; Outfits
   and Places tabs with what you have first, the next few to unlock, the rest folded; seasonal sets as their own row. */
const NEXT_SHOWN = 4;
export function WardrobePage() {
  const d = useData(loadStreak, []);
  const [, redraw] = useState(0);
  useEffect(() => onHelper(() => redraw((n) => n + 1)), []);
  const [who, setWho] = useState<'gullu' | 'nidhi'>(helper());
  const [tab, setTab] = useState<'outfits' | 'places'>(() => (location.hash.includes('places') ? 'places' : 'outfits'));
  const [tryOn, setTryOn] = useState<{ outfit?: string; place?: string }>({});
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => { setTryOn({}); setAllOpen(false); }, [who, tab]);
  if (!d) return <h1 tabIndex={-1}>Wardrobe</h1>;
  const best = d.s.best, total = d.s.total;
  keepEarned(best); keepSeason();
  const kept = keptEarned();
  const name = who === 'nidhi' ? 'Nidhi' : 'Gullu';
  const cur = outfitOf(who), pl = placeOf();
  const outfit = tryOn.outfit ?? cur, place = tryOn.place ?? pl;
  const nx = nextUp(best, who, undefined, kept, total);
  const items = tab === 'outfits'
    ? [{ id: '', key: '', name: 'Everyday', pic: artUrl(who, 'happy') }, ...outfitsFor(who).map((o) => ({ id: o.id, key: `${who}-${o.id}`, name: o.name, pic: artUrl(who, o.id + '-happy') }))]
    : placesReady().map((p) => ({ id: p.id, key: 'place-' + p.id, name: p.name, pic: placeUrl(p.id) }));
  const open = (k: string): boolean => !k || isEarned(k, best, total);
  const mine = items.filter((x) => open(x.key)), locked = items.filter((x) => !open(x.key));
  const shown = allOpen ? locked : locked.slice(0, NEXT_SHOWN);
  const chosen = (x: { id: string }): boolean => (tab === 'outfits' ? cur === x.id : pl === x.id);
  const trying = (x: { id: string }): boolean => (tab === 'outfits' ? outfit === x.id : place === x.id);
  const keep = (): void => { if (tab === 'outfits' && tryOn.outfit !== undefined) setOutfit(who, tryOn.outfit); if (tab === 'places' && tryOn.place !== undefined) setPlace(tryOn.place); setTryOn({}); };
  const tried = tab === 'outfits' ? tryOn.outfit !== undefined && tryOn.outfit !== cur : tryOn.place !== undefined && tryOn.place !== pl;
  const tile = (x: { id: string; key: string; name: string; pic: string }, lockedOne: boolean) => (
    <button key={x.key || 'everyday'} type="button" role="radio" aria-checked={trying(x)} className={'ward-item' + (lockedOne ? ' locked' : '') + (chosen(x) ? ' chosen' : '')} data-ward={tab === 'places' ? x.key : x.id || 'everyday'}
      onClick={() => setTryOn(tab === 'outfits' ? { ...tryOn, outfit: x.id } : { ...tryOn, place: x.id })}>
      <img src={x.pic} alt="" width={tab === 'places' ? 160 : 72} height={tab === 'places' ? 90 : 72} loading="lazy" /><strong>{x.name}</strong>
      <small>{lockedOne ? <><Lock size={13} aria-hidden="true" /> {lockWords(x.key)}</> : chosen(x) ? (tab === 'outfits' ? 'Wearing now' : 'Showing now') : 'Tap to try'}</small></button>);
  const lockedTry = tab === 'outfits' ? tryOn.outfit !== undefined && !open(tryOn.outfit ? `${who}-${tryOn.outfit}` : '') : tryOn.place !== undefined && !open('place-' + tryOn.place);
  return (
    <div className="wardrobe-page">
      <h1 tabIndex={-1}>Wardrobe</h1>
      <div className="tabs two ward-who" role="radiogroup" aria-label="Whose wardrobe">{(['gullu', 'nidhi'] as const).map((w) => <label key={w}><input type="radio" name="ward-who" checked={who === w} onChange={() => setWho(w)} /><span>{w === 'nidhi' ? 'Nidhi' : 'Gullu'}</span></label>)}</div>
      <div className="ward-stage big" data-place={place || undefined} style={place ? { backgroundImage: `url(${placeUrl(place)})` } : undefined}>{place ? <PlaceBg key={place} id={place} /> : null}
        <Gullu key={who + outfit} who={who} wear={outfit} mood="happy" size={200} lively video /><span className="name-tag stage-name">{name}</span></div>
      <div className="ward-keep" aria-live="polite">{tried ? (lockedTry
        ? <p className="help"><Lock size={14} aria-hidden="true" /> Just trying it on. {lockWords(tab === 'outfits' ? `${who}-${tryOn.outfit}` : 'place-' + tryOn.place)}.</p>
        : <><button type="button" className="main" data-ward-keep onClick={keep}>{tab === 'outfits' ? 'Wear this' : 'Use this place'}</button><button type="button" className="plain-button" onClick={() => setTryOn({})}>Back to {tab === 'outfits' ? 'the one I wear' : 'my place'}</button></>)
        : <p className="help" data-next>{nx ? `${nx.left} more ${nx.left === 1 ? 'day' : 'days'} ${nx.total ? 'of using NSBudget' : 'in a row'} to unlock ${nx.name}.` : 'You have unlocked everything here. Wonderful!'}</p>}</div>
      <div className="tabs two ward-tabs" role="tablist">{(['outfits', 'places'] as const).map((t) => <label key={t}><input type="radio" name="ward-tab" checked={tab === t} onChange={() => setTab(t)} /><span>{t === 'outfits' ? 'Outfits' : 'Places'}</span></label>)}</div>
      <h2 className="ward-sub">Yours</h2>
      <div className="ward-grid" role="radiogroup" aria-label={tab === 'outfits' ? 'Outfit' : 'Place'} data-ward-mine>{mine.map((x) => tile(x, false))}</div>
      {locked.length ? <><h2 className="ward-sub">Next to unlock</h2>
        <div className="ward-grid ward-next" data-ward-next>{shown.map((x) => tile(x, true))}</div>
        {locked.length > NEXT_SHOWN ? <button type="button" className="plain-button ward-more" data-ward-more aria-expanded={allOpen} onClick={() => setAllOpen(!allOpen)}>{allOpen ? 'Show fewer' : `${locked.length - NEXT_SHOWN} more to unlock`}</button> : null}</> : null}
      <Sets who={who} best={best} total={total} />
      <ComingSoon who={who} />
    </div>
  );
}

/* the seasonal and special sets: one card each, with its outfit pictures and place */
function Sets({ who, best, total }: { who: 'gullu' | 'nidhi'; best: number; total: number }) {
  const sets = BUNDLES.map((b) => ({ b, keys: bundleKeys(b).filter((k) => READY.has(k)) })).filter((x) => x.keys.length);
  if (!sets.length) return null;
  return (<><h2 className="ward-sub">Seasonal sets</h2>
    <ul className="ward-sets">{sets.map(({ b, keys }) => { const got = keys.filter((k) => isEarned(k, best, total)).length; const pic = keys.find((k) => k.startsWith('place-')); return (
      <li key={b.id} className="ward-set" data-set={b.id} style={pic ? { backgroundImage: `linear-gradient(180deg,#0000 25%,#000b),url(${placeUrl(pic.slice(6))})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
        <strong>{b.name}</strong><small>{got === keys.length ? 'All yours' : lockWords(keys.find((k) => !isEarned(k, best, total)) ?? keys[0]!)}</small>
        <span className="set-pics">{keys.filter((k) => !k.startsWith('place-') && k.startsWith(who)).map((k) => <img key={k} src={artUrl(who, k.slice(who.length + 1) + '-happy')} alt="" width="48" height="48" loading="lazy" />)}</span></li>); })}</ul></>);
}

/* Coming soon (owner 11 Dec 2026): everything planned whose pictures are not in the app yet, at the end of the wardrobe; the
   bundles first, each with its own heading. An item moves up into the wardrobe by itself once its key is in READY. */
function SoonItem({ s, who }: { s: Soon; who: string }) {
  const Icon = s.kind === 'place' ? MapPin : Shirt;
  return (
    <li className="ward-item ward-soon" data-soon={s.key}>
      <span className={'soon-pic' + (s.kind === 'place' ? ' soon-place' : '')} aria-hidden="true"><Icon size={26} /></span>
      <strong>{s.name}</strong>
      {s.who && s.who !== who ? <small>For {s.who === 'gullu' ? 'Gullu' : 'Nidhi'}</small> : null}
      <small><Hourglass size={13} aria-hidden="true" /> {s.words}</small>
    </li>
  );
}
function ComingSoon({ who }: { who: 'gullu' | 'nidhi' }) {
  const c = comingSoon(who);
  if (!c.bundles.length && !c.outfits.length && !c.places.length) return null;
  return (
    <div className="ward-coming" data-coming>
      <h3>Coming soon</h3>
      <p className="help">These are being drawn now. Each one joins the wardrobe above by itself when its pictures are ready, and opens the way it says.</p>
      <div className="soon-bundles">{c.bundles.map((b) => (
        <section key={b.id} className="soon-bundle" aria-labelledby={'sb-' + b.id} data-bundle={b.id}>
          <h4 id={'sb-' + b.id}>{b.name} bundle</h4>
          <ul className="ward-grid">{b.items.map((s) => <SoonItem key={s.key} s={s} who={who} />)}</ul>
        </section>))}</div>
      {c.outfits.length ? <><h4>More outfits</h4><ul className="ward-grid">{c.outfits.map((s) => <SoonItem key={s.key} s={s} who={who} />)}</ul></> : null}
      {c.places.length ? <><h4>More places</h4><ul className="ward-grid ward-places">{c.places.map((s) => <SoonItem key={s.key} s={s} who={who} />)}</ul></> : null}
    </div>
  );
}

/* The days with entries the person made (not the ones NSBudget added by itself), and the days NSBudget was opened on this
   device (owner 11 Dec 2026), for the last two years. Full months still need entries. */
export async function loadStreak(): Promise<{ s: Streak; months: number; cheered: string[]; entries: number }> {
  const now = today();
  const dates: string[] = [];
  for (const e of await db.entries.where('[state+date]').between(['live', addDays(now, -730)], ['live', now], true, true).toArray()) if (!e.tags.includes('auto') && e.kind !== 'opening') dates.push(e.date);
  let cheered: string[] = [];
  try { cheered = (localStorage.getItem('nsbudget-cheered') ?? '').split('|').filter(Boolean); } catch { /* none */ }
  const since = addDays(now, -730), used = [...dates, ...openDays().filter((x) => x >= since && x <= now)];
  return { s: streakOf(used, now), months: monthsTracked(dates, now), cheered, entries: dates.length };
}

const ICONS = { first: Footprints, week: Flame, fortnight: Flame, month: CalendarCheck, fifty: Zap, century: Medal, halfyear: Sun, year: Trophy, hundred: Medal,
  regular: Heart, tracked: Award, quarter: CalendarRange, fullyear: Crown, entries100: NotebookPen, entries1000: BookOpen, goal: Goal, goals3: Target,
  challenge: PiggyBank, challenges3: Gem };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BADGES_NEXT = 3;
/* Streak, its own page (owner, 12 Dec 2026): the flame card, what unlocks next, this month's calendar with arrows, badges with
   the earned ones first. The wardrobe has its own page. */
export function StreakPage() {
  const d = useData(loadStreak, []);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [allBadges, setAllBadges] = useState(false);
  if (!d) return <h1 tabIndex={-1}>Streak</h1>;
  const { s } = d;
  keepEarned(s.best); keepSeason();
  const badges = badgesOf(s, d.months, d.cheered, d.entries);
  const got = badges.filter((b) => b.got), notYet = badges.filter((b) => !b.got);
  const who = helper();
  const nx = nextUp(s.best, who, undefined, keptEarned(), s.total);
  const first = Object.keys(s.states).sort()[0]?.slice(0, 7) ?? month;
  const now = today().slice(0, 7);
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = new Date(y, m, 0).getDate(), pad = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const move = (n: number): void => { const t = new Date(y, m - 1 + n, 1); setMonth(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`); };
  const badge = (b: (typeof badges)[number]) => { const Icon = ICONS[b.id as keyof typeof ICONS] ?? Sparkles; return (
    <li key={b.id} className={b.got ? 'got' : ''} data-badge={b.id} data-got={b.got}><span className="badge-ic"><Icon size={24} aria-hidden="true" /></span><strong>{b.name}</strong><small>{b.got ? b.text : 'Not yet: ' + b.text.charAt(0).toLowerCase() + b.text.slice(1)}</small></li>); };
  return (
    <div className="streak-page">
      <h1 tabIndex={-1}>Streak</h1>
      <div className="flame-card" data-streak={s.current}>
        <Flame size={44} aria-hidden="true" className="flame-big" />
        <p className="flame-now"><strong>{s.current.toLocaleString('en-IN')}</strong><span>{s.current === 1 ? 'day in a row' : 'days in a row'}</span><small>{s.current ? `since ${showDate(s.since)}` : 'Open NSBudget each day to start'}</small></p>
        <dl><div><dt>Best ever</dt><dd>{s.best.toLocaleString('en-IN')}</dd></div><div><dt>Days used</dt><dd>{s.total.toLocaleString('en-IN')}</dd></div><div><dt>Rest days left</dt><dd>{s.restLeft} of {REST_DAYS}</dd></div></dl>
      </div>
      <p className="help">Each day you open NSBudget or add something counts. Missed a day? A rest day keeps your streak going ({REST_DAYS} a month).</p>
      {nx ? <a className="next-unlock" href={'#/wardrobe' + (nx.key.startsWith('place-') ? '?places' : '')} data-next>
        <img src={nx.key.startsWith('place-') ? placeUrl(nx.key.slice(6)) : artUrl(who, nx.key.slice(who.length + 1) + '-happy')} alt="" width="64" height="64" />
        <span><small>Next to unlock</small><strong>{nx.name}</strong><small>{nx.left} more {nx.left === 1 ? 'day' : 'days'} {nx.total ? 'of using NSBudget' : 'in a row'}</small></span><ChevronRight size={20} aria-hidden="true" /></a>
        : <a className="next-unlock" href="#/wardrobe" data-next><span><strong>Everything is unlocked</strong><small>Open the wardrobe</small></span><ChevronRight size={20} aria-hidden="true" /></a>}
      <section aria-labelledby="st-c" className="streak-cal"><div className="cal-head"><button type="button" className="icon" aria-label="Earlier month" disabled={month <= first} onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
        <h2 id="st-c">{MONTHS[m - 1]} {y}</h2><button type="button" className="icon" aria-label="Later month" disabled={month >= now} onClick={() => move(1)}><ChevronRight size={20} aria-hidden="true" /></button></div>
        <p className="streak-week" aria-hidden="true">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</p>
        <ol className="streak-days" aria-label="Each day: used, rest day or missed">{Array.from({ length: pad }, (_, i) => <li key={'pad' + i} className="sd-pad" aria-hidden="true" />)}{Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`, t = today(), st = date > t ? 'later' : s.states[date] ?? (date === t ? 'today' : 'missed');
          return <li key={date} aria-current={date === t ? 'date' : undefined} className={'sd-' + st + (date === t ? ' sd-now' : '')}><span className="sr">{showDate(date)}: {st === 'done' ? 'used' : st === 'rest' ? 'rest day' : st === 'today' ? 'today, not yet' : st === 'later' ? 'still to come' : 'not used'}</span><b aria-hidden="true">{i + 1}</b></li>; })}</ol>
        <p className="help streak-key"><span className="sd-done">Used</span><span className="sd-rest">Rest day</span><span className="sd-missed">Not used</span><span className="sd-now">Today</span></p>
      </section>
      <section aria-labelledby="st-b"><h2 id="st-b"><Award className="hi" aria-hidden="true" />Badges <small className="count">{got.length} of {badges.length}</small></h2>
        <ul className="badges">{[...got, ...(allBadges ? notYet : notYet.slice(0, BADGES_NEXT))].map(badge)}</ul>
        {notYet.length > BADGES_NEXT ? <button type="button" className="plain-button ward-more" data-badges-more aria-expanded={allBadges} onClick={() => setAllBadges(!allBadges)}>{allBadges ? 'Show fewer' : `${notYet.length - BADGES_NEXT} more badges to earn`}</button> : null}
      </section>
      <p className="help">No points and no comparing with others: this is just for you, and it stays on this device. Hide it in Settings › Your helper › Show my streak.</p>
    </div>
  );
}

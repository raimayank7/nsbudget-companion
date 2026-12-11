/* Streak and badges (owner 6 Dec 2026): the gentle streak of days with entries, rest days, a small calendar and badges.
   Worked out on the device; can be hidden in Settings › Show my streak. */
import { Award, BookOpen, CalendarCheck, CalendarDays, CalendarRange, Crown, Flame, Footprints, Gem, Goal, Heart, Lock, Medal, NotebookPen, PiggyBank, Shirt, Sparkles, Sun, Target, Trophy, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db } from '../core/db';
import { addDays } from '../core/extras';
import { showDate, today } from '../core/money';
import { badgesOf, monthsTracked, REST_DAYS, streakOf, type Streak } from '../core/streak';
import { useData } from './kit';
import { byTotal, nextUp, outfitsFor, placesReady } from '../core/wardrobe';
import { helper, helperName, onHelper } from './helper';
import { isEarned, keepEarned, keptEarned, outfitOf, placeOf, placeUrl, setOutfit, setPlace } from './wardrobe';
import { openDays } from './opens';
import { PlaceBg } from './PlaceBg';
import { artUrl } from './artPose';
import { Gullu } from './Gullu';

/* The helper's wardrobe (owner 9 Dec 2026): outfits and places earned with the best run of days in a row. Shown only once some
   pictures are in the app (core/wardrobe.ts READY). */
function Wardrobe({ best, total }: { best: number; total: number }) {
  const [, redraw] = useState(0);
  useEffect(() => onHelper(() => redraw((n) => n + 1)), []);
  const who = helper();
  const outfits = outfitsFor(who), places = placesReady();
  if (!outfits.length && !places.length) return null;
  keepEarned(best);   /* anything earned under the shorter unlock days stays (11 Dec 2026) */
  const kept = keptEarned();
  const cur = outfitOf(who), pl = placeOf();
  const nx = nextUp(best, who, undefined, kept, total);
  const when = (n: number): string => (byTotal(n) ? `At ${days(n)} used in all` : `At ${days(n)} in a row`);
  const days = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;
  return (
    <section aria-labelledby="st-w" className="wardrobe"><h2 id="st-w"><Shirt className="hi" aria-hidden="true" />{helperName()}'s wardrobe</h2>
      <div className="ward-stage" data-place={pl || undefined} style={pl ? { backgroundImage: `url(${placeUrl(pl)})` } : undefined}>{pl ? <PlaceBg id={pl} /> : null}<Gullu mood="happy" size={200} lively video /></div>
      <p className="help" data-next>{nx ? (nx.total ? `${nx.left} more ${nx.left === 1 ? 'day' : 'days'} of using NSBudget to unlock ${nx.name}. After the first year every day you use it counts, in a row or not.` : `${nx.left} more ${nx.left === 1 ? 'day' : 'days'} in a row to unlock ${nx.name}. Your best run counts, so a missed day never takes anything away.`) : 'You have unlocked everything here. Wonderful!'}</p>
      {outfits.length ? <><h3>Outfits</h3>
        <div className="ward-grid" role="radiogroup" aria-label="Outfit">{[{ id: '', name: 'Everyday', days: 0 }, ...outfits].map((o) => { const open = !o.id || isEarned(`${who}-${o.id}`, o.days, best, total); return (
          <button key={o.id || 'everyday'} type="button" role="radio" aria-checked={cur === o.id} aria-disabled={!open} className="ward-item" data-ward={o.id || 'everyday'} onClick={() => open && setOutfit(who, o.id)}>
            <img src={artUrl(who, (o.id ? o.id + '-' : '') + 'happy')} alt="" width="72" height="72" loading="lazy" /><strong>{o.name}</strong>
            <small>{!open ? <><Lock size={13} aria-hidden="true" /> {when(o.days)}</> : cur === o.id ? 'Wearing now' : 'Tap to wear'}</small></button>); })}</div></> : null}
      {places.length ? <><h3>Places</h3>
        <div className="ward-grid ward-places" role="radiogroup" aria-label="Place">{places.map((p) => { const open = isEarned('place-' + p.id, p.days, best, total); return (
          <button key={p.id} type="button" role="radio" aria-checked={pl === p.id} aria-disabled={!open} className="ward-item" data-ward={'place-' + p.id} onClick={() => open && setPlace(p.id)}>
            <img src={placeUrl(p.id)} alt="" width="160" height="90" loading="lazy" /><strong>{p.name}</strong>
            <small>{!open ? <><Lock size={13} aria-hidden="true" /> {when(p.days)}</> : pl === p.id ? 'Showing now' : 'Tap to show'}</small></button>); })}</div></> : null}
    </section>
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

export function StreakPage() {
  const d = useData(loadStreak, []);
  if (!d) return <h1 tabIndex={-1}>Streak and badges</h1>;
  const { s } = d;
  const badges = badgesOf(s, d.months, d.cheered, d.entries);
  return (
    <>
      <h1 tabIndex={-1}>Streak and badges</h1>
      <p className="lead">Each day you open NSBudget or add something counts. Missed a day? A rest day keeps your streak going ({REST_DAYS} a month). Entries NSBudget adds by itself do not count.</p>
      <div className="sum-big streak-big" data-streak={s.current}>
        <p><small>Days in a row</small><strong><Flame size={26} aria-hidden="true" /> {s.current.toLocaleString('en-IN')}</strong><small>{s.current ? `since ${showDate(s.since)}` : 'Open NSBudget each day to start'}</small></p>
        <p><small>Best ever</small><strong>{s.best.toLocaleString('en-IN')}</strong><small>{s.total.toLocaleString('en-IN')} {s.total === 1 ? 'day' : 'days'} used in all</small></p>
        <p><small>Rest days left this month</small><strong>{s.restLeft}</strong><small>of {REST_DAYS}</small></p>
      </div>
      <Wardrobe best={s.best} total={s.total} />
      <section aria-labelledby="st-c"><h2 id="st-c"><CalendarDays className="hi" aria-hidden="true" />The last five weeks</h2>
        {/* lined up under the weekdays (Monday first), today always outlined (6 Dec 2026, from the phone walk-through) */}
        <p className="streak-week" aria-hidden="true">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</p>
        <ol className="streak-days" aria-label="Each day: used, rest day or missed">{s.days.length ? Array.from({ length: (new Date(s.days[0]!.date + 'T00:00').getDay() + 6) % 7 }, (_, i) => <li key={'pad' + i} className="sd-pad" aria-hidden="true" />) : null}{s.days.map((x) => (
          <li key={x.date} aria-current={x.date === today() ? 'date' : undefined} className={'sd-' + x.state + (x.date === today() ? ' sd-now' : '')} title={`${showDate(x.date)}: ${x.state === 'done' ? 'used' : x.state === 'rest' ? 'rest day' : x.state === 'today' ? 'today' : 'not used'}`}>
            <span className="sr">{showDate(x.date)}: {x.state === 'done' ? 'used' : x.state === 'rest' ? 'rest day' : x.state === 'today' ? 'today, not yet' : 'not used'}</span><b aria-hidden="true">{+x.date.slice(8)}</b></li>))}</ol>
        <p className="help streak-key"><span className="sd-done">Used</span><span className="sd-rest">Rest day</span><span className="sd-missed">Not used</span><span className="sd-now">Today</span></p>
      </section>
      <section aria-labelledby="st-b"><h2 id="st-b"><Award className="hi" aria-hidden="true" />Badges</h2>
        <ul className="badges">{badges.map((b) => { const Icon = ICONS[b.id as keyof typeof ICONS] ?? Sparkles; return (
          <li key={b.id} className={b.got ? 'got' : ''} data-badge={b.id} data-got={b.got}><span className="badge-ic"><Icon size={24} aria-hidden="true" /></span><strong>{b.name}</strong><small>{b.got ? b.text : 'Not yet: ' + b.text.charAt(0).toLowerCase() + b.text.slice(1)}</small></li>); })}</ul>
      </section>
      <p className="help">No points and no comparing with others: this is just for you, and it stays on this device. Hide it in Settings › Your helper › Show my streak.</p>
    </>
  );
}

/* Gullu as a companion (owner 6 Dec 2026): a small Gullu floating in the corner of Home, taking no room.
   - Tap it, or now and then it speaks up by itself, in a speech bubble: a greeting, a question, a suggestion from the budget
     (with a button that goes there), a streak milestone, or a tip.
   - Tell me: type or say an entry ("200 on tea, cash", "moved 5000 to savings") and the new-entry form opens filled, to check
     and save (Gullu never saves by itself); or ask "How much did I spend on food this month?" and Gullu answers.
   - It hops when something is saved. It shows only on Home, speaks up by itself at most once each time NSBudget opens and
     three times a day, never says the same thing twice in a day, and can be turned off in Settings › Show Gullu.
   Everything is worked out on the device; speech goes through the phone's own speech recognition. */
import { noteDue, titleOf } from './Notes';
import { toolNotices } from './toolsHome';
import { keepEarned, keepSeason, keptEarned, keptOld, placeOf, placeUrl } from './wardrobe';
import { Flame, MessageSquareText, Mic, Send, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight } from 'lucide-react';
import { readQuestion, type Question } from '../core/ask';
import { PERIOD_WORDS } from '../core/hinglish';
import { bigOne, dueSoon, twins, unusual } from '../core/notice';
import { festivalOn } from '../core/festival';
import { rulesOf } from '../core/auto';
import { db, onChange } from '../core/db';
import { addDays, goalStates, type ExtraOf } from '../core/extras';
import { groupOf } from '../core/model';
import { showDate, showMoney, today } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import { billGoesOut, owedUntil } from './SafeLine';
import { MILESTONES, type Streak } from '../core/streak';
import { newlyOpen } from '../core/wardrobe';
import { greeting, suggestions, TIPS, type Say } from '../core/talk';
import { listBills, type Overview } from '../core/read';
import type { News } from './Home';
import { cheer } from './Friendly';
import { Gullu, type Cue, type Mood } from './Gullu';
import { addLine, ASK } from './helperlog';
import { markTold, newProblems, shouldMention } from '../core/problems';
import { aboutApp, helpAnswer } from '../core/helpknow';
import { planOf } from '../core/helperdo';
import { readSpoken } from '../core/voice';
import { plainMoney } from '../core/money';
import { question } from './helperact';
import type { Form } from './entry';
import type { Action } from './gulluLife';
import { sound } from './gulluSound';
import { feel, getPref } from './motion';
import { helper, helperName, onHelper, persona } from './helper';
import { loadStreak } from './Streak';

const store = {
  get: (k: string): string => { try { return localStorage.getItem('nsbudget-gullu-' + k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string): void => { try { localStorage.setItem('nsbudget-gullu-' + k, v); } catch { /* fine */ } },
};

const PLACES = ['', '#/'];
const onHash = (f: () => void): (() => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
const place = (): string => location.hash.split('?')[0]!;
type Rec = { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; abort?(): void; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onerror: () => void; onend: () => void };
const SR = (): (new () => Rec) | undefined => (window as unknown as { SpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;

/* news: a reminder the helper may mention (NSBudget: backups; the Companion: changes waiting for the phone) */
export function Buddy({ view, news = null }: { view: Overview; news?: News | null }) {
  const here = useSyncExternalStore(onHash, place);
  /* Gullu or Nidhi: the same knowledge, their own looks and moves; switching in Settings changes the corner at once */
  const who = useSyncExternalStore(onHelper, helper);
  const [say, setSay] = useState<Say | null>(null);
  const [tell, setTell] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [tip, setTip] = useState(() => Math.floor(Date.parse(today()) / 864e5) % TIPS.length);
  const [cue, setCue] = useState<Cue | null>(null);
  const act = (a: Action, dx?: number, dy?: number): void => setCue((c) => ({ a, n: (c?.n ?? 0) + 1, dx, dy }));
  const row = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  /* payday: money came in today (salary or income): Gullu is in a cheerful mood all day (7 Dec 2026) */
  const [payday, setPayday] = useState(false);
  const [streak, setStreak] = useState<Streak | null>(null);
  /* what the helper is saying on Home's stage when nothing else is (owner, 12 Dec 2026: like Tarsi, always something useful) */
  const [line, setLine] = useState<Say | null>(null);
  const list = useRef<Say[]>([]);
  const alive = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => { alive.current = false; }, []);
  const day = today();
  const { currency } = view.settings;
  /* today's festival look, if any (Settings: Festival looks) */
  const fest = feel('festive') ? festivalOn(today()) : null;
  /* how full Gullu's pot is: how far all live savings goals have come together (7 Dec 2026) */
  const pot = useMemo(() => {
    const goals = goalStates(view.extras.filter((x): x is ExtraOf<'goal'> => x.kind === 'goal'), (id) => view.worth.get(id)?.worth ?? view.balances.get(id) ?? 0);
    const target = goals.reduce((n, g) => n + g.goal.data.target, 0);
    return target ? goals.reduce((n, g) => n + Math.min(g.saved, g.goal.data.target), 0) / target : 0;
  }, [view.extras, view.worth, view.balances]);
  /* the newest budget for the save reaction, which is set up once */
  const viewRef = useRef(view);
  viewRef.current = view;
  const currencyRef = useRef(currency);
  currencyRef.current = currency;
  const show = feel('gullu') && PLACES.includes(here);
  /* the microphone in use, if any: closing Tell me stops it */
  const hearing = useRef<Rec | null>(null);
  const close = (): void => {
    setSay(null); setTell(null);
    const r = hearing.current;
    if (r) { hearing.current = null; r.abort?.(); setListening(false); }
  };

  /* what to say, worked out from the budget */
  useEffect(() => {
    if (!feel('gullu') && !feel('streak')) return;
    void (async () => {
      const autos = view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live');
      const month = periodRange(periodOf(day))[0];   /* the person's own month */
      const [todayCount, bills, monthEntries, entries, st, recent, before] = await Promise.all([
        db.entries.where('[state+date]').equals(['live', day]).count(),
        listBills(addDays(day, -60), addDays(day, 3)),
        autos.some((x) => x.data.how === 'limit') ? db.entries.where('[state+date]').between(['live', month], ['live', day], true, true).toArray() : Promise.resolve([]),
        db.entries.where('state').equals('live').count(),
        loadStreak(),
        db.entries.where('[state+date]').between(['live', addDays(day, -34)], ['live', day], true, true).toArray(),
        db.entries.where('[state+date]').between(['live', ''], ['live', day], true, false).last(),
      ]);
      if (!alive.current) return;
      setStreak(st.s);
      setPayday(recent.some((e) => e.date === day && (e.kind === 'salary' || e.kind === 'income')));
      setOver(rulesOf(autos, monthEntries, (id) => view.byId.get(id)?.type === 'expense').some((r) => r.over));
      /* on another screen nothing would be seen, so nothing is marked as told */
      if (!feel('gullu') || !show) return;
      const over = rulesOf(autos, monthEntries, (id) => view.byId.get(id)?.type === 'expense').filter((r) => r.over).map((r) => r.auto.data.name);
      /* nothing recorded yet: point at + to show where to start */
      if (entries === 0 && place() !== '#/new') window.setTimeout(() => {
        const plus = document.querySelector('.bottom .plus, .side .new-entry, a[href="#/new"]')?.getBoundingClientRect();
        const me = box.current?.querySelector('.buddy-button')?.getBoundingClientRect();
        if (!alive.current || !plus || !me || !plus.width) return;
        const dx = plus.left + plus.width / 2 - (me.left + me.width / 2), dy = plus.top + plus.height / 2 - (me.top + me.height / 2), r = Math.hypot(dx, dy) || 1;
        act('point', dx / r, dy / r);
        setQuip('Tap + to add your first spend!');
      }, 2600);
      const incomes = await db.entries.where('state').equals('live').filter((e) => e.kind === 'income').limit(3).count();
      /* what Gullu noticed (notice.ts, 7 Dec 2026): each said once a day at most, as a question, never changing anything */
      const isExp = (id: string): boolean => view.byId.get(id)?.type === 'expense';
      const notices: Say[] = [];
      /* a festival greeting, once on the day */
      if (fest) notices.unshift({ key: 'fest:' + fest.key, mood: 'cheer', text: feel('hindi') ? fest.hinglish : fest.en });
      /* the pot passed a quarter mark: said once for each mark */
      const quarter = Math.floor(pot * 4);
      if (quarter >= 1 && quarter > Number(localStorage.getItem('nsbudget-pot-told') ?? 0)) {
        notices.push({ key: 'pot:' + quarter, mood: 'cheer', text: quarter >= 4 ? `My ${persona().pot} is full! Your savings goals are all reached. So proud of you!` : `My ${persona().pot} is ${quarter * 25}% full: that is your savings goals growing. Keep going!`, go: ['#/goals', 'See goals'] });
      }
      const tw = twins(recent.filter((e) => e.date === day), isExp);
      if (tw) notices.push({ key: 'twin:' + tw.b.id, mood: 'think', text: `I see ${showMoney(tw.amount, currency)}${tw.b.payee ? ' at ' + tw.b.payee : ''} twice today. Added twice by mistake?`, go: [`#/entries?from=${day}&to=${day}`, 'Check today'] });
      const soon = dueSoon(bills.filter((b) => billGoesOut(view, b)), day, addDays);
      if (soon) {
        const d = Math.round((Date.parse(soon.date) - Date.parse(day)) / 864e5);
        notices.push({ key: 'soon:' + soon.repeat.id + soon.date, mood: 'think', text: `${soon.repeat.data.name} is due ${d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`}: ${showMoney(soon.amount - soon.paid, currency)}. All set for it?`, go: ['#/bills', 'Open bills'] });
      }
      /* a new problem noted on this device (owner 9 Dec 2026): at most once a day; the person decides whether to send it */
      if (shouldMention()) {
        const n = newProblems().length;
        notices.unshift({ key: 'problem:' + day, mood: 'worry', text: `Something went wrong in NSBudget${n > 1 ? ` ${n} times` : ''} on this device. Would you like to send the details to the developer on WhatsApp or by email, so it can be fixed? No entries or amounts are sent.`, go: ['#/report-problem', 'Send the details'] });
      }
      /* a note whose reminder day has come (Optional features › Notes, 22 Dec 2026) */
      const due = noteDue(view);
      if (due) notices.push({ key: 'notedue:' + due.id + day, mood: 'think', text: `Reminder from your notes: "${titleOf(due.data)}". Want to look at it?`, go: ['#/note/' + due.id, 'Open the note'] });
      for (const t of toolNotices(view)) notices.push({ key: t.key, mood: 'think', text: t.text, go: t.go });
      const un = unusual(recent, day, isExp, addDays);
      if (un) notices.push({ key: 'unusual:' + un.account + day, mood: 'worry', text: `${view.byId.get(un.account)?.name ?? 'One category'} is about ${Math.round(un.now / un.usual * 10) / 10} times your usual week (${showMoney(un.now, currency)}, usually about ${showMoney(un.usual, currency)}). Just so you know!`, go: ['#/reports', 'See reports'] });
      list.current = suggestions({
        notices, name: getPref('gname'), helper: helperName(), hello: persona().hello,
        hour: new Date().getHours(), first: store.get('day') !== day, todayCount, entries,
        late: bills.filter((b) => b.date < day && (b.status === 'open' || b.status === 'part')).length,
        /* a backup reminder (NSBudget) or another reminder with its own screen (the Companion: changes waiting for the phone) */
        backup: news && news.to.endsWith('/backup') ? news.text : '', note: news && !news.to.endsWith('/backup') ? { text: news.text, to: news.to.startsWith('#') ? news.to : '#' + news.to } : undefined, over, incomes,
        recurring: autos.filter((x) => ['regular', 'move', 'emi'].includes(x.data.how)).length,
        budgets: view.extras.filter((x) => x.kind === 'plan' && x.state === 'live').length,
        payday: recent.some((e) => e.date === day && (e.kind === 'salary' || e.kind === 'income')),
        away: before && !todayCount ? Math.round((Date.parse(day) - Date.parse(before.date)) / 864e5) : 0,
        near: rulesOf(autos, monthEntries, (id) => view.byId.get(id)?.type === 'expense').filter((r) => r.near && !r.over).map((r) => r.auto.data.name),
        daysLeft: (() => { const d0 = new Date(day + 'T00:00'); return new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate() - d0.getDate(); })(),
        weekDay: new Date(day + 'T00:00').getDay(),
        week: (() => { const from = addDays(day, -6); let t = 0; for (const e of recent) if (e.date >= from) for (const l of e.lines) if (isExp(l.account) && l.value > 0) t += l.value; return t ? showMoney(t, currency) : ''; })(),
      });
      { const first = list.current.find((x) => !x.ask || x.ask.some(([to]) => to)) ?? null; setLine(first); }
      /* a streak milestone first, once per run (with a burst of colour) */
      const n = st.s.current;
      const mark = `${n}:${st.s.since}`;
      if (feel('streak') && MILESTONES.includes(n) && !store.get('milestones').split('|').includes(mark)) {
        store.set('milestones', [...store.get('milestones').split('|').slice(-30), mark].join('|'));
        cheer('streak:' + mark);
        sound('cheer');
        window.setTimeout(() => act('cheer'), 900);
        const m: Say = { key: 'streak', mood: 'cheer', text: `${n} days in a row! You are building a really good habit. Keep it going.`, go: ['#/streak', 'See my streak'] };
        window.setTimeout(() => alive.current && setSay(m), 900);
        return;
      }
      /* something new in the wardrobe, earned with the best run (9 Dec 2026): announced once each */
      keepEarned(st.s.best);   /* earned under the shorter unlock days: kept, and not announced again (11 Dec 2026) */
      keepSeason();   /* a bundle whose season is on: kept for good, and announced once below */
      const seen = [...store.get('unlocked').split('|').filter(Boolean), ...keptOld()];
      const fresh = feel('streak') ? newlyOpen(st.s.best, seen, undefined, st.s.total, today(), keptEarned()).filter((x) => !x.who || x.who === helper()) : [];
      if (fresh.length) {
        store.set('unlocked', [...new Set([...seen, ...fresh.map((x) => x.key)])].join('|'));   /* never cut: a dropped key was announced again */
        sound('cheer');
        window.setTimeout(() => act('cheer'), 900);
        const first = fresh[0]!, more = fresh.length - 1;
        const text = first.bundle ? `The ${first.bundle} bundle is open: ${first.name}${more ? ` and ${more} more` : ''}! It stays yours. Want to try it?` : `You unlocked ${first.kind === 'place' ? 'a new place' : 'a new outfit'}: ${first.name}${more ? ` and ${more} more` : ''}! Want to try it?`;
        const m: Say = { key: 'unlock', mood: 'cheer', text, go: ['#/wardrobe', 'Open the wardrobe'] };
        window.setTimeout(() => alive.current && setSay(m), 900);
        return;
      }
      /* speak up by itself: once each time NSBudget opens, three times a day at most, each thing once a day */
      const said = store.get('said').startsWith(day) ? store.get('said').slice(11).split('|') : [];
      const next = list.current.find((s) => !said.includes(s.key));
      if (next && said.length < 3 && !sessionStorage.getItem('nsbudget-gullu-spoke')) {
        sessionStorage.setItem('nsbudget-gullu-spoke', '1');
        store.set('said', day + ' ' + [...said, next.key].join('|'));
        store.set('day', day);
        /* not cancelled when the budget loads a moment later: it is already marked as said */
        window.setTimeout(() => alive.current && setSay((s) => s ?? next), 1600);
      }
    })().catch(() => undefined);
  }, [view.extras, news?.text, who, show]);

  /* a quarter of the pot is marked as told only once it is on the screen */
  useEffect(() => {
    if (!show) return;
    const key = [say?.key, line?.key].find((k) => k?.startsWith('pot:'));
    if (key) try { localStorage.setItem('nsbudget-pot-told', key.slice(4)); } catch { /* fine */ }
  }, [show, say, line]);

  /* a hop when something is saved, and a short word about it the next time Home shows */
  const [quip, setQuip] = useState('');
  const pending = useRef('');
  useEffect(() => onChange(() => {
    /* how it reacts depends on what was saved: money in makes the coin jingle, a spend gets a thumbs up */
    void db.entries.orderBy(':id').last().then((e) => {
      if (!e || Date.now() - parseInt(e.id.slice(0, 9), 36) > 8000) { act('hop'); return; }   /* IDs start with the time they were made */
      if (['income', 'salary', 'refund', 'benefit', 'lent-back', 'advance-in'].includes(e.kind)) { act('jingle'); sound('jingle'); }
      else if (e.kind === 'expense') { act('thumbs'); sound('boop'); }
      /* money put into savings or an investment: proud of you (Batch 1, 8 Dec 2026) */
      else if (e.kind === 'transfer' && e.lines.some((l) => l.amount > 0 && ['savings', 'investment'].includes(viewRef.current.byId.get(l.account)?.type ?? ''))) { act('proud'); sound('jingle'); }
      else act('hop');
    }).catch(() => act('hop'));
    void (async () => {
      /* Only a new entry gets a word. Any other change (a category, a setting, a deletion) used to end in "Saved. 0 entries
         today, nice!", which felt like mocking (owner, 12 Dec 2026). An entry for another day says that day, not today's count. */
      const last = await db.entries.orderBy(':id').last();
      if (!last || last.state !== 'live' || Date.now() - parseInt(last.id.slice(0, 9), 36) > 8000) return;
      const n = await db.entries.where('[state+date]').equals(['live', today()]).count();
      const lines = last.date !== today() ? [`Saved for ${showDate(last.date)}.`, `Noted for ${showDate(last.date)}.`]
        : n <= 1 ? ['Noted! Your first entry today.', 'Got it! First one today.'] : [`Noted! ${n} entries today.`, `Done! That makes ${n} today.`, `Saved. ${n} entries today, nice!`];
      let word = lines[Math.floor(Math.random() * lines.length)]!;
      /* a spend much bigger than usual for its category: a gentle word instead (notice.ts, 7 Dec 2026) */
      if (last && last.kind === 'expense' && Date.now() - parseInt(last.id.slice(0, 9), 36) < 8000) {
        const v = viewRef.current;
        const earlier = await db.entries.where('[state+date]').between(['live', addDays(today(), -90)], ['live', today()], true, true).toArray();
        const big = bigOne(last, earlier, (id) => v.byId.get(id)?.type === 'expense');
        if (big) { word = `That was a big one for ${v.byId.get(big.account)?.name ?? 'it'}! Usually about ${showMoney(big.usual, currencyRef.current)}. Add a note so you remember why?`; act('surprise'); }
        /* the same spend as one earlier today: ask right away (a double tap, or the same SMS pasted twice) */
        const tw = earlier.filter((x) => x.date === last.date && x.id !== last.id).map((x) => twins([x, last], (id) => v.byId.get(id)?.type === 'expense')).find((x) => !!x);
        if (tw) word = `Same ${showMoney(tw.amount, currencyRef.current)}${last.payee ? ' at ' + last.payee : ''} as earlier today. Added twice by mistake?`;
      }
      if (last && last.kind === 'transfer' && Date.now() - parseInt(last.id.slice(0, 9), 36) < 8000 && last.lines.some((l) => l.amount > 0 && ['savings', 'investment'].includes(viewRef.current.byId.get(l.account)?.type ?? ''))) {
        const into = last.lines.find((l) => l.amount > 0)!;
        const pr = ['Into savings! Future you says thank you.', `${showMoney(into.amount, currencyRef.current)} saved. That is how goals get done!`, 'Saving first, spending later. Proud of you!'];
        word = pr[Math.floor(Math.random() * pr.length)]!;
      }
      pending.current = word;
      if (place() === '' || place() === '#/') { setQuip(pending.current); pending.current = ''; }
    })().catch(() => undefined);
  }), []);
  useEffect(() => { if (show && pending.current) { setQuip(pending.current); pending.current = ''; } }, [here]);
  useEffect(() => {
    if (!quip) return;
    /* long enough to read: a longer remark stays longer */
    const t = window.setTimeout(() => setQuip(''), Math.max(3800, quip.length * 75));
    return () => clearTimeout(t);
  }, [quip]);
  /* it looks towards where you tap (it no longer ducks while scrolling: it sits in its own place on Home) */
  const [look, setLook] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!show) return;
    let t = 0;
    const tap = (e: PointerEvent): void => {
      const b = box.current?.querySelector('.buddy-button')?.getBoundingClientRect();
      if (!b || box.current?.contains(e.target as Node)) return;
      const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2), r = Math.hypot(dx, dy) || 1;
      setLook({ x: dx / r, y: dy / r });
      clearTimeout(t);
      t = window.setTimeout(() => setLook(null), 2500);
    };
    document.addEventListener('pointerdown', tap, true);
    return () => { document.removeEventListener('pointerdown', tap, true); clearTimeout(t); };
  }, [show]);
  /* Home keeps a place for the helper beside its title (#buddy-slot); the helper is drawn there and never floats over the page's
     cards (owner, 12 Dec 2026: Nidhi covered the spending chart). The slot comes and goes with Home, so it is looked for again. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!show) { setSlot(null); return; }
    const find = (): void => setSlot((was) => { const el = document.getElementById('buddy-slot'); return el === was ? was : el; });
    find();
    const watch = new MutationObserver(find);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [show]);
  /* tapped three times quickly: it giggles; held down: Tell me */
  const taps = useRef<number[]>([]);
  const pokes = useRef<number[]>([]);
  const held = useRef(0);
  const longPress = useRef(false);
  /* a bubble without buttons goes away by itself */
  useEffect(() => {
    if (!say || say.go || say.ask || say.key === 'tip' || tell !== null) return;
    const t = window.setTimeout(() => setSay(null), 15000);
    return () => clearTimeout(t);
  }, [say, tell]);
  /* the bubble closes on another screen, or a tap anywhere else */
  useEffect(() => close(), [here]);
  /* Esc closes the bubble (Shell asks) */
  useEffect(() => { const f = (): void => { close(); setQuip(''); }; addEventListener('nsb-helper-close', f); return () => removeEventListener('nsb-helper-close', f); }, []);
  useEffect(() => {
    if (!say && tell === null) return;
    const out = (e: PointerEvent): void => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [say, tell]);
  useEffect(() => { if (tell !== null) input.current?.focus(); }, [tell === null]);

  const sayText = say?.text ?? '';
  /* before the browser draws: otherwise a new bubble flashes the whole text once (the count was the last bubble's) */
  /* On Home the words show at once (owner 22 Dec 2026: calm, like a message board); the helper's mouth moves for a moment
     as if saying them. */
  const [sayTalk, setSayTalk] = useState(false);
  useLayoutEffect(() => {
    if (!sayText) return;
    if ('still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sound('pop');
    setSayTalk(true);
    const t = window.setTimeout(() => setSayTalk(false), Math.min(2600, 600 + sayText.length * 25));
    return () => clearTimeout(t);
  }, [sayText]);
  /* Gullu reads aloud (Settings, off until turned on): the device's own voice, a Hindi voice for Hindi words if there is one */
  useEffect(() => {
    if (!sayText || !feel('gvoice') || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(sayText.replace(/[₹]/g, 'rupees '));
    const hindi = /[ऀ-ॿ]/.test(sayText);
    u.lang = hindi ? 'hi-IN' : 'en-IN';
    /* voices on the device first (localService), so the words stay on the device when it can */
    /* a woman's voice for Nidhi and a man's for Gullu when the device names its voices that way (persona in helper.ts) */
    const { want, avoid } = persona().voice;
    const score = (x: SpeechSynthesisVoice): number => Number(x.localService) * 2 + (want.test(x.name) ? 1 : 0) - (avoid.test(x.name) ? 1 : 0);
    const all = [...speechSynthesis.getVoices()].sort((a, b) => score(b) - score(a));
    const v = all.find((x) => x.lang.toLowerCase().startsWith(hindi ? 'hi' : 'en-in')) ?? all.find((x) => x.lang.toLowerCase().startsWith(hindi ? 'hi' : 'en'));
    if (v) u.voice = v;
    u.rate = 1.02;
    u.pitch = persona().pitch;
    /* lips in time with the voice (work list A3, 9 Dec 2026): each spoken word keeps the mouth moving for a moment, so the mouth
       stops in the pauses and when the voice ends, not when the typing on screen ends */
    let quiet = 0;
    const word = (): void => { setVoiceTalk(true); clearTimeout(quiet); quiet = window.setTimeout(() => setVoiceTalk(false), 420); };
    u.onstart = word;
    u.onboundary = (e) => { if (e.name !== 'sentence') word(); };
    u.onend = u.onerror = () => { clearTimeout(quiet); setVoiceTalk(false); };
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    return () => { clearTimeout(quiet); setVoiceTalk(false); speechSynthesis.cancel(); };
  }, [sayText]);
  const [voiceTalk, setVoiceTalk] = useState(false);
  const [quipTalk, setQuipTalk] = useState(false);
  useEffect(() => {
    if (!quip) return;
    setQuipTalk(true);
    const t = window.setTimeout(() => setQuipTalk(false), Math.min(2200, quip.length * 55));
    return () => clearTimeout(t);
  }, [quip]);
  const standText = line?.text ?? TIPS[tip % TIPS.length]!;
  const [standSays, setStandSays] = useState(false);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-still')) return;
    setStandSays(true);
    const t = window.setTimeout(() => setStandSays(false), Math.min(2600, 600 + standText.length * 25));
    return () => clearTimeout(t);
  }, [standText]);
  const standTalk = standSays && !say && tell === null && !quip;
  const talking = standTalk || (sayTalk && !!sayText && !(feel('gvoice') && 'speechSynthesis' in window)) || quipTalk || voiceTalk;
  /* it peeks in and waves the first time Home shows in a visit, and when you come back after a while */
  useEffect(() => {
    if (!show) return;
    if (!sessionStorage.getItem('nsbudget-gullu-peek')) {
      sessionStorage.setItem('nsbudget-gullu-peek', '1');
      window.setTimeout(() => act('peek'), 300);
    }
    let away = 0;
    const vis = (): void => {
      if (document.visibilityState === 'hidden') away = Date.now();
      else if (away && Date.now() - away > 60_000) act('peek');
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [show]);
  /* a spending rule has gone over: a worried look now and then on Home */
  useEffect(() => {
    if (!show || !over) return;
    const t = window.setTimeout(() => act('worry'), 4200);
    return () => clearTimeout(t);
  }, [show, over]);

  const answer = async (q: Question): Promise<Say> => {
    const live = view.accounts.filter((a) => a.state === 'live');
    const name = (id: string): string => view.byId.get(id)?.name ?? '';
    /* asked in Hindi or Hinglish: Gullu answers the same way, like a friend (tum) (7 Dec 2026) */
    const L = (en: string, hinglish: string, hi: string): string => (q.lang === 'hi' ? hi : q.lang === 'hinglish' ? hinglish : en);
    if (q.kind === 'balance') {
      const a = view.byId.get(q.account);
      if (!a) return { key: 'answer', mood: 'think', text: L('Which account? Say its name, for example "HDFC balance" or "what do I owe on my card".', 'Kaunsa account? Naam bolo, jaise "HDFC mein kitna bacha".', 'कौन सा अकाउंट? नाम बोलो, जैसे "HDFC में कितना बचा"।') };
      const n = view.worth.get(a.id)?.worth ?? view.balances.get(a.id) ?? 0;
      const owe = showMoney(Math.max(0, -n), currency), has = showMoney(n, currency);
      if (groupOf(a.type) === 'owe' && n > 0) return { key: 'answer', mood: 'happy', text: L(`You owe nothing on ${a.name}: it is ${has} in your favour.`, `${a.name} pe kuch nahi chukana, ${has} tumhare jama hain.`, `${a.name} पर कुछ नहीं चुकाना, ${has} तुम्हारे जमा हैं।`), go: ['#/account/' + a.id, 'Open it'] };
      return { key: 'answer', mood: 'happy', text: groupOf(a.type) === 'owe' ? L(`You owe ${owe} on ${a.name}.`, `${a.name} pe ${owe} chukane hain.`, `${a.name} पर ${owe} चुकाने हैं।`)
        : L(`${a.name} has ${has}.`, `${a.name} mein ${has} hain.`, `${a.name} में ${has} हैं।`), go: ['#/account/' + a.id, 'Open it'] };
    }
    if (q.kind === 'afford') {
      /* ready to spend, minus the bills still due this month, minus what they want to spend (7 Dec 2026) */
      /* the same payments "Safe to spend" holds back, to the end of the person's own month */
      const due = (await owedUntil(view, day, periodRange(periodOf(day))[1])).reduce((n, o) => n + o.amount, 0);
      const after = view.ready - due - q.amount;
      const amt = showMoney(q.amount, currency), dueM = showMoney(due, currency);
      if (after >= 0) {
        const left = showMoney(after, currency);
        return { key: 'answer', mood: 'cheer', text: due
          ? L(`Yes! After ${amt} you would still have ${left} ready, with ${dueM} of bills still due this month already kept aside.`, `Haan! ${amt} ke baad bhi ${left} bachenge, aur is mahine ke ${dueM} ke bill bhi cover hain.`, `हाँ! ${amt} के बाद भी ${left} बचेंगे, और इस महीने के ${dueM} के बिल भी कवर हैं।`)
          : L(`Yes! After ${amt} you would still have ${left} ready to spend.`, `Haan! ${amt} ke baad bhi ${left} bachenge. Enjoy!`, `हाँ! ${amt} के बाद भी ${left} बचेंगे। मज़े करो!`), go: ['#/', 'See Home'] };
      }
      const short = showMoney(-after, currency);
      return { key: 'answer', mood: 'worry', text: due
        ? L(`Hmm, careful. ${dueM} of bills are still due this month, so ${amt} would leave you ${short} short. Maybe wait for your next income?`, `Hmm, dhyan se. Is mahine ${dueM} ke bill baaki hain, ${amt} lene se ${short} kam pad jaayenge. Thoda ruk jao?`, `हम्म, ध्यान से। इस महीने ${dueM} के बिल बाकी हैं, ${amt} लेने से ${short} कम पड़ जाएँगे। थोड़ा रुक जाओ?`)
        /* plain words (owner screenshot 9 Dec 2026: "2,000 is 2,000 more than you have ready" read oddly) */
        : L(view.ready > 0 ? `Hmm, careful. You have ${showMoney(view.ready, currency)} ready to spend right now, so ${amt} would leave you ${short} short.` : `Hmm, careful. You have nothing ready to spend right now, so ${amt} would leave you ${short} short.`,
          view.ready > 0 ? `Hmm, dhyan se. Abhi ${showMoney(view.ready, currency)} hi kharch karne ko hain, ${amt} lene se ${short} kam pad jaayenge.` : `Hmm, dhyan se. Abhi kharch karne ko kuch nahi bacha, ${amt} lene se ${short} kam pad jaayenge.`,
          view.ready > 0 ? `हम्म, ध्यान से। अभी ${showMoney(view.ready, currency)} ही खर्च करने को हैं, ${amt} लेने से ${short} कम पड़ जाएँगे।` : `हम्म, ध्यान से। अभी खर्च करने को कुछ नहीं बचा, ${amt} लेने से ${short} कम पड़ जाएँगे।`), go: due ? ['#/bills', 'See bills'] : ['#/', 'See Home'] };
    }
    if (q.kind === 'top') {
      /* the biggest categories in the time asked about */
      const by = new Map<string, number>();
      for (const e of await db.entries.where('[state+date]').between(['live', q.period.from], ['live', q.period.to], true, true).toArray())
        for (const l of e.lines) if (view.byId.get(l.account)?.type === 'expense' && l.value) by.set(l.account, (by.get(l.account) ?? 0) + l.value);
      const rows = [...by].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      const all = rows.reduce((n, [, v]) => n + v, 0);
      const pw = PERIOD_WORDS[q.period.words];
      if (!rows.length || all <= 0) return { key: 'answer', mood: 'happy', text: L(`Nothing spent ${q.period.words} yet.`, `${pw?.hinglish ?? q.period.words} abhi tak kuch kharch nahi hua.`, `${pw?.hi ?? q.period.words} अभी तक कुछ खर्च नहीं हुआ।`) };
      const [first, ...rest] = rows.slice(0, 3).map(([id, v]) => ({ n: name(id), m: showMoney(v, currency), p: Math.round((v / all) * 100) }));
      const tail = (and: string): string => rest.map((r) => `${r.n} (${r.m})`).join(` ${and} `);
      return { key: 'answer', mood: 'think', text: L(`Most went to ${first!.n}: ${first!.m}, ${first!.p}% of your spending ${q.period.words}.${rest.length ? ` Then ${tail('and')}.` : ''}`,
        `Sabse zyada ${first!.n} pe gaya: ${first!.m}, kul kharche ka ${first!.p}%.${rest.length ? ` Phir ${tail('aur')}.` : ''}`,
        `सबसे ज़्यादा ${first!.n} पर गया: ${first!.m}, कुल खर्च का ${first!.p}%।${rest.length ? ` फिर ${tail('और')}।` : ''}`), go: [`#/reports?by=dates&from=${q.period.from}&to=${q.period.to}`, 'See reports'] };
    }
    if (q.kind === 'due') {
      const bills = (await listBills(addDays(day, -60), addDays(day, 60))).filter((b) => (b.status === 'open' || b.status === 'part') && (q.name ? b.repeat.data.name === q.name : billGoesOut(view, b)));
      const b = bills[0];
      if (b) {
        const n = b.repeat.data.name, d = showDate(b.date), m = showMoney(b.amount - b.paid, currency);
        if (b.date < day) return { key: 'answer', mood: 'worry', text: L(`${n} was due on ${d} and is not marked yet: ${m}.`, `${n} ki date ${d} thi, abhi mark nahi hua: ${m}.`, `${n} की तारीख़ ${d} थी, अभी दर्ज नहीं हुआ: ${m}।`), go: ['#/bills', 'Open bills'] };
        return { key: 'answer', mood: 'happy', text: L(`${n} is due on ${d}: ${m}.`, `${n} ki date ${d} hai: ${m}.`, `${n} की तारीख़ ${d} है: ${m}।`), go: ['#/bills', 'Open bills'] };
      }
      return { key: 'answer', mood: 'think', text: q.name ? L(`${q.name} has no date due in the next 60 days.`, `${q.name} ki agle 60 din mein koi date nahi hai.`, `${q.name} की अगले 60 दिनों में कोई तारीख़ नहीं है।`)
        : L('No bills are due in the next 60 days.', 'Agle 60 din mein koi bill nahi hai. Mast!', 'अगले 60 दिनों में कोई बिल नहीं है। मस्त!') };
    }
    if (q.kind === 'saved') {
      /* what came in minus what was spent, in the time asked about (Batch 1, 8 Dec 2026) */
      let inn = 0, out = 0;
      for (const e of await db.entries.where('[state+date]').between(['live', q.period.from], ['live', q.period.to], true, true).toArray())
        for (const l of e.lines) { const t = view.byId.get(l.account)?.type; if (t === 'income') inn -= l.value; else if (t === 'expense') out += l.value; }
      const kept = inn - out, pw = PERIOD_WORDS[q.period.words];
      const wh = (lang: 'hi' | 'hinglish'): string => pw?.[lang] ?? q.period.words;
      if (!inn && !out) return { key: 'answer', mood: 'think', text: L(`Nothing recorded ${q.period.words} yet.`, `${wh('hinglish')} abhi kuch record nahi hua.`, `${wh('hi')} अभी कुछ दर्ज नहीं हुआ।`) };
      return kept >= 0
        ? { key: 'answer', mood: 'cheer', text: L(`You kept ${showMoney(kept, currency)} ${q.period.words}: ${showMoney(inn, currency)} came in and ${showMoney(out, currency)} went out. Nicely done!`, `${wh('hinglish')} ${showMoney(kept, currency)} bache: ${showMoney(inn, currency)} aaye, ${showMoney(out, currency)} gaye. Badhiya!`, `${wh('hi')} ${showMoney(kept, currency)} बचे: ${showMoney(inn, currency)} आए, ${showMoney(out, currency)} गए। बढ़िया!`), go: ['#/summary', 'Month summary'] }
        : { key: 'answer', mood: 'worry', text: L(`You spent ${showMoney(-kept, currency)} more than came in ${q.period.words} (${showMoney(inn, currency)} in, ${showMoney(out, currency)} out).`, `${wh('hinglish')} aamdani se ${showMoney(-kept, currency)} zyada kharch hua.`, `${wh('hi')} आमदनी से ${showMoney(-kept, currency)} ज़्यादा खर्च हुआ।`), go: ['#/reports', 'See reports'] };
    }
    if (q.kind === 'usual') {
      /* the average of the last three full months */
      const thisMonth = day.slice(0, 8) + '01';
      const to = addDays(thisMonth, -1);
      const from = addDays(addDays(addDays(to.slice(0, 8) + '01', -1).slice(0, 8) + '01', -1).slice(0, 8) + '01', 0);
      let sum = 0;
      for (const e of await db.entries.where('[state+date]').between(['live', from], ['live', to], true, true).toArray())
        for (const l of e.lines) if (q.account ? l.account === q.account : view.byId.get(l.account)?.type === 'expense') sum += l.value;
      const first = await db.entries.where('[state+date]').between(['live', ''], ['live', to], true, true).first();
      const since = first && first.date > from ? first.date : from;
      const months = Math.min(3, Math.max(1, (Number(to.slice(0, 4)) - Number(since.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(since.slice(5, 7)) + 1));
      const avg = Math.round(sum / months), what = q.account ? name(q.account) : '';
      if (sum <= 0) return { key: 'answer', mood: 'think', text: L(`I have no spending${what ? ' on ' + what : ''} in the last three months to go by yet.`, `Pichhle teen mahine ka${what ? ' ' + what + ' ka' : ''} koi kharch nahi mila.`, `पिछले तीन महीनों का${what ? ' ' + what + ' का' : ''} कोई खर्च नहीं मिला।`) };
      return { key: 'answer', mood: 'think', text: L(`You usually spend about ${showMoney(avg, currency)} a month${what ? ' on ' + what : ''} (${months === 3 ? 'the average of the last three months' : months === 2 ? 'the average of the last two months' : 'going by last month'}).`, `Aam taur pe${what ? ' ' + what + ' pe' : ''} mahine ka lagbhag ${showMoney(avg, currency)} kharch hota hai.`, `आम तौर पर${what ? ' ' + what + ' पर' : ''} महीने का लगभग ${showMoney(avg, currency)} खर्च होता है।`), go: ['#/reports', 'See reports'] };
    }
    const type = q.kind === 'spent' ? 'expense' : 'income';
    const sum = (await db.entries.where('[state+date]').between(['live', q.period.from], ['live', q.period.to], true, true).toArray())
      .reduce((n, e) => n + e.lines.reduce((m, l) => m + ((q.account ? l.account === q.account : live.some((a) => a.id === l.account && a.type === type)) ? (type === 'expense' ? l.value : -l.value) : 0), 0), 0);
    const what = q.account ? ` on ${name(q.account)}` : '';
    const m = showMoney(sum, currency), pw = PERIOD_WORDS[q.period.words];
    const when = (lang: 'hi' | 'hinglish'): string => { const w = pw?.[lang] ?? q.period.words; return w.charAt(0).toUpperCase() + w.slice(1); };
    const spent = L(`You spent ${m}${what} ${q.period.words}.`, `${when('hinglish')} tumne${q.account ? ` ${name(q.account)} pe` : ''} ${m} kharch kiye.`, `${when('hi')} तुमने${q.account ? ` ${name(q.account)} पर` : ''} ${m} खर्च किए।`);
    const got = L(`You received ${m}${q.account ? ' as ' + name(q.account) : ''} ${q.period.words}.`, `${when('hinglish')} tumhe ${m} mile${q.account ? ` (${name(q.account)})` : ''}.`, `${when('hi')} तुम्हें ${m} मिले${q.account ? ` (${name(q.account)})` : ''}।`);
    return { key: 'answer', mood: 'happy', text: q.kind === 'spent' ? spent : got,
      go: [`#/entries?from=${q.period.from}&to=${q.period.to}${q.account ? '&in=' + q.account : ''}`, 'See the entries'] };
  };
  /* from the Helper page (owner 9 Dec 2026): the same answers, written into the helper's chat instead of the corner bubble */
  const fromPage = async (t: string): Promise<void> => {
    addLine({ who: 'me', text: t });
    const live = view.accounts.filter((a) => a.state === 'live');
    const own = live.filter((a) => groupOf(a.type) === 'own' || groupOf(a.type) === 'owe');
    const bills = view.extras.filter((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.state === 'live').map((x) => x.data.name);
    const q = readQuestion(t, { out: live.filter((a) => a.type === 'expense'), in: live.filter((a) => a.type === 'income'), money: own, bills }, day);
    if (q) { const s = await answer(q); addLine({ who: 'helper', text: s.text, go: s.go }); act(s.mood === 'cheer' ? 'hop' : 'nod'); return; }
    if (/\b(qr|receive money|get paid|payment qr)\b/i.test(t) && !/\d/.test(t)) { addLine({ who: 'helper', text: 'Here is your QR for anyone to pay you.', go: ['#/receive', 'Receive money'] }); return; }
    /* account details in a message are not an entry: the long number would be read as an amount (owner 9 Dec 2026) */
    if (/\b(ifsc|a\/c|account (no|number)|vpa|upi id)\b/i.test(t) && /\d{9,}/.test(t)) {
      addLine({ who: 'helper', text: 'Those look like bank account details, not something you spent or received. To keep your own account\'s details, open the account and choose Payment details.', go: ['#/accounts', 'Open accounts'] });
      return;
    }
    /* something to DO with accounts or categories (owner 9 Dec 2026: "helpers should do it too"): a card to confirm */
    const plan = planOf(t, view.accounts);
    if (plan) { addLine({ who: 'helper', text: question(plan, view), act: plan, state: 'wait' }); act('nod'); return; }
    /* a question about using NSBudget or the Companion (owner 9 Dec 2026): answered from NSBudget's own Help, on this device */
    if (aboutApp(t) || !/\d/.test(t)) {
      const h = helpAnswer(t);
      if (h) { addLine({ who: 'helper', text: h.text, go: h.go, title: h.title, intro: h.intro, steps: h.steps, tip: h.tip }); act('nod'); return; }
      if (!/\d/.test(t)) {
        addLine({ who: 'helper', text: 'I am not sure about that one. Try asking in other words, such as "How do I make a backup?", or tell me an entry like "200 on tea, cash". Help has every part of NSBudget.', go: ['#/legal/help', 'Open Help'] });
        return;
      }
    }
    /* spending, income or a transfer: recorded right here after one tap; anything not said is chosen on the card */
    const s = readSpoken(t, { out: live.filter((a) => a.type === 'expense'), in: live.filter((a) => a.type === 'income'), money: own });
    if (s.amount) {
      const form: Partial<Form> = { tab: s.dir === 'in' ? 'income' : s.dir === 'move' ? 'move' : 'spend', amount: plainMoney(s.amount, currency), account: s.account, payee: s.payee, to: s.to, date: addDays(today(), s.back ? -1 : 0) };
      if (s.dir === 'in') form.income = s.category; else if (s.dir === 'out') form.parts = [{ account: s.category, amount: '' }];
      const entry = { kind: 'entry' as const, form, said: t };
      addLine({ who: 'helper', text: question(entry, view), act: entry, state: 'wait' });
      act('nod');
      return;
    }
    addLine({ who: 'helper', text: 'I filled in a new entry from that. Check it and save.', go: ['#/new?say=' + encodeURIComponent(t), 'Open the entry'] });
    location.hash = '#/new?say=' + encodeURIComponent(t);
  };
  const pageAsk = useRef(fromPage);
  pageAsk.current = fromPage;
  useEffect(() => {
    const on = (e: Event): void => { void pageAsk.current(String((e as CustomEvent<string>).detail ?? '').trim()).catch(() => undefined); };
    addEventListener(ASK, on);
    return () => removeEventListener(ASK, on);
  }, []);
  /* what the corner helper says goes into the chat too, so it can be read again later */
  useEffect(() => { if (say?.text && say.key !== 'tip') addLine({ who: 'helper', text: say.text, go: say.go }); if (say?.key.startsWith('problem:')) markTold(); }, [say]);
  const submit = (text: string): void => {
    const t = text.trim();
    if (!t) return;
    if (/\b(ifsc|a\/c|account (no|number)|vpa|upi id)\b/i.test(t) && /\d{9,}/.test(t)) { setTell(null); setSay({ key: 'answer', mood: 'think', text: 'Those look like bank account details, not something you spent or received. To keep your own account\'s details, open the account and choose Payment details.', go: ['#/accounts', 'Open accounts'] }); return; }
    const live = view.accounts.filter((a) => a.state === 'live');
    const own = live.filter((a) => groupOf(a.type) === 'own' || groupOf(a.type) === 'owe');
    const bills = view.extras.filter((x): x is ExtraOf<'repeat'> => x.kind === 'repeat' && x.state === 'live').map((x) => x.data.name);
    const q = readQuestion(t, { out: live.filter((a) => a.type === 'expense'), in: live.filter((a) => a.type === 'income'), money: own, bills }, day);
    if (q) { setTell(null); void answer(q).then((s) => alive.current && setSay(s)); return; }
    /* "show my QR", "receive money", "share my account details" */
    if (/\b(qr|receive money|get paid|payment qr)\b/i.test(t) && !/\d/.test(t)) { close(); location.hash = '#/receive'; return; }
    const pay = view.extras.find((x): x is ExtraOf<'payinfo'> => x.kind === 'payinfo' && x.state === 'live');
    if (/\b(account (number|details)|ifsc|bank details|upi id)\b/i.test(t) && !/\d/.test(t) && pay) { close(); location.hash = '#/account/' + pay.data.account; return; }
    /* something to do with accounts, or a question about the app: answered in the helper's chat, as from the Helper page */
    if (planOf(t, view.accounts) || ((aboutApp(t) || !/\d/.test(t)) && helpAnswer(t))) { close(); void fromPage(t).catch(() => undefined); location.hash = '#/helper'; return; }
    close();
    location.hash = '#/new?say=' + encodeURIComponent(t);
  };
  const listen = (): void => {
    const R = SR();
    if (!R) return;
    const rec = new R();
    rec.lang = feel('hindi') ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => { if (hearing.current !== rec) return; const t = e.results[0]![0].transcript; setTell(t); submit(t); };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    hearing.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };

  /* the chosen place (Streak page wardrobe) behind the helper on Home's band (owner, 12 Dec 2026); teal until it has loaded,
     and teal on data saver or a slow line */
  const band = slot?.closest('.home-head') as HTMLElement | null;
  const placeId = useSyncExternalStore(onHelper, placeOf);
  useEffect(() => {
    if (!band || !show || !placeId) return;
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (net?.saveData || /(^|-)2g|3g/.test(net?.effectiveType ?? '')) return;
    const url = new URL(placeUrl(placeId), location.href).href;
    let gone = false;
    const img = new Image();
    img.onload = () => { if (gone) return; band.style.setProperty('--place', `url("${url}")`); band.dataset.place = placeId; };
    img.src = url;
    return () => { gone = true; band.style.removeProperty('--place'); delete band.dataset.place; };
  }, [band, show, placeId]);
  /* on Home the streak flame sits in the top row beside the date, like everyday apps (owner, 12 Dec 2026: beside the name it
     looked odd); elsewhere it stays beside the helper */
  const spot = document.querySelector<HTMLElement>(`[data-streak-spot="${matchMedia('(min-width: 960px)').matches ? 'wide' : 'phone'}"]`);
  const chip = <a className="streak-chip" href="#/streak" data-streak-chip={streak?.current}><Flame size={16} aria-hidden="true" />{streak?.current}<span className="sr"> days in a row. Open streak and badges</span></a>;
  if (!show || !slot) return null;
  const tap = (): void => {
    if (longPress.current) { longPress.current = false; return; }
    const now = Date.now();
    /* lots of pokes in a row: a sneeze (7 Dec 2026) */
    pokes.current = [...pokes.current.filter((t) => now - t < 4000), now];
    if (pokes.current.length >= 7 && !say && tell === null && persona().sneezes) { pokes.current = []; taps.current = []; act('nod'); act('hop'); sound('pop'); setQuip(['Aaachoo! Too many tickles!', 'Achoo! Okay okay, I am awake!'][Math.floor(Math.random() * 2)]!); return; }
    taps.current = [...taps.current.filter((t) => now - t < 1200), now];
    if (taps.current.length >= 3 && !say && tell === null) { taps.current = []; act('dance'); sound('giggle'); setQuip(persona().giggles[Math.floor(Math.random() * persona().giggles.length)]!); return; }
    sound('boop');
    if (say || tell !== null) return close();
    const fresh = list.current[0];
    if (fresh) { setSay(fresh); list.current = list.current.slice(1); return; }
    setSay({ key: 'tip', mood: 'happy', text: TIPS[tip % TIPS.length]! });
    setTip(tip + 1);
  };
  /* his mood follows the money: worried while a spending rule is over, cheerful on payday, asleep at night */
  const mood: Mood = say?.mood ?? (tell !== null ? 'think' : greeting().time === 'night' ? 'sleep' : over ? 'worry' : payday ? 'cheer' : 'happy');
  const main = createPortal(
    <div className="buddy docked" data-buddy ref={box}>
      {tell !== null ? (
        <form className="bubble tell" data-tell onSubmit={(e) => { e.preventDefault(); submit(tell); }}>
          <label htmlFor="tell-box"><strong>Tell me</strong> an entry or a question</label>
          <div className="tell-row">
            <input id="tell-box" ref={input} name="tell" value={tell} onChange={(e) => setTell(e.target.value)} placeholder='"200 on tea, cash"' autoComplete="off" enterKeyHint="send" />
            {SR() ? <button type="button" className="icon" aria-pressed={listening} onClick={listen}><Mic size={20} aria-hidden="true" /><span className="sr">{listening ? 'Listening' : 'Say it'}</span></button> : null}
            <button className="icon main"><Send size={18} aria-hidden="true" /><span className="sr">Go</span></button>
          </div>
          <p className="help">For example: "spent 450 on groceries from SBI", "moved 5000 to savings", "how much did I spend on food this month?", "when is rent due?". Hindi and Hinglish too: "chai pe 50 kharch kiye", "is mahine kitna kharch hua?". You check an entry before it is saved.</p>
        </form>
      ) : say ? (
        /* A calm message card (owner 22 Dec 2026): only the words. A message with one place to go is the card itself, with a ›;
           a question keeps its answers as small links at its foot. Tell me is the round button at the card's corner. */
        !say.ask && say.go ? (
          <a className="bubble card-link" aria-live="polite" data-bubble={say.key} href={say.go[0]} onClick={close}>
            <p><span aria-hidden="true">{say.text}</span><span className="sr">{say.text}</span></p><span className="card-go">{say.go[1]}<ChevronRight size={16} aria-hidden="true" /></span>
          </a>
        ) : (
          <div className="bubble" role="status" data-bubble={say.key}>
            <p><span aria-hidden="true">{say.text}</span><span className="sr">{say.text}</span></p>
            {say.key === 'tip' ? <div className="bubble-acts"><button type="button" className="card-answer plain-button more-tip" onClick={() => { setSay({ key: 'tip', mood: 'happy', text: TIPS[tip % TIPS.length]! }); setTip(tip + 1); }}>Another tip</button></div> : null}
            {say.ask ? <div className="bubble-acts">{say.ask.map(([to, text]) => to
              ? <a key={text} className="card-answer" href={to} onClick={close}>{text}</a>
              : <button key={text} type="button" className="card-answer plain-button" onClick={close}>{text}</button>)}</div> : null}
          </div>
        )
      ) : null}
      {quip && !say && tell === null ? <p className="quip" data-quip aria-hidden="true">{quip}</p> : null}
      {!quip && !say && tell === null ? (() => {
        const to = line?.go?.[0] ?? line?.ask?.find(([x]) => x)?.[0];
        /* the greeting is Home's own heading now (owner 22 Dec 2026); the card holds only the helper's words */
        const body = <span className="stand-line">{standText}</span>;
        const label = line?.go?.[1] ?? line?.ask?.find(([x]) => x)?.[1] ?? 'Open';
        return to ? <a className="stand" data-stand href={to}>{body}<span className="card-go">{label}<ChevronRight size={16} aria-hidden="true" /></span></a>
          : <button type="button" className="stand plain-button" data-stand onClick={tap}>{body}</button>;
      })() : null}
      {/* Tell me: a round button at the card's corner; while Tell me is open it closes it */}
      <button type="button" className="icon card-tell" data-tell-open aria-pressed={tell !== null} aria-label={tell !== null ? 'Close Tell me' : `Tell ${helperName()} an entry or a question`}
        onClick={() => { if (tell !== null) close(); else { setSay(null); setTell(''); } }}>{tell !== null ? <X size={18} aria-hidden="true" /> : <MessageSquareText size={18} aria-hidden="true" />}</button>
      <div className="buddy-row" ref={row}>
        <button type="button" className="buddy-button" aria-expanded={!!say || tell !== null} aria-label={say || tell !== null ? `Close ${helperName()}` : `${helperName()}: tips, questions and Tell me`} onClick={tap}
          onPointerDown={() => { longPress.current = false; clearTimeout(held.current); held.current = window.setTimeout(() => { longPress.current = true; setSay(null); setTell(''); }, 550); }}
          onPointerUp={() => clearTimeout(held.current)} onPointerLeave={() => clearTimeout(held.current)} onContextMenu={(e) => e.preventDefault()}>
          <Gullu key={who + mood} mood={mood} size={104} lively video look={look} cue={cue} talking={talking} fill={pot} deco={fest?.look} hat={persona().hats && (say?.key === 'streak' || (!!streak && MILESTONES.includes(streak.current)))} />
        </button>
        <div className="name-row"><a className="name-tag" href="#/wardrobe" aria-label={`${helperName()}'s wardrobe`}>{helperName()}</a>
        {feel('streak') && streak && streak.current > 0 && !spot ? chip : null}</div>
      </div>
    </div>,
    slot,
  );
  return <>{main}{spot && feel('streak') && streak && streak.current > 0 ? createPortal(chip, spot) : null}</>;
}

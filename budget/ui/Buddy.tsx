/* Gullu as a companion (owner 6 Dec 2026): a small Gullu floating in the corner of the main screens, not taking any room.
   Tap it, or now and then it speaks up by itself, in a speech bubble: a greeting, a question, a suggestion from the budget
   (with a button that goes there), or a tip. It hops when something is saved. It stays quiet on forms, speaks up by itself at
   most once each time NSBudget opens and three times a day, never says the same suggestion twice in a day, and can be
   turned off in Settings › Show Gullu. Nothing leaves the device. */
import { X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { rulesOf } from '../core/auto';
import { db, onChange } from '../core/db';
import type { ExtraOf } from '../core/extras';
import { today } from '../core/money';
import { listBills, type Overview } from '../core/read';
import { useBackupNews } from './Backup';
import { Gullu, type Mood } from './Gullu';
import { greeting, suggestions, TIPS, type Say } from '../core/talk';
import { feel } from './motion';

const store = {
  get: (k: string): string => { try { return localStorage.getItem('nsbudget-gullu-' + k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string): void => { try { localStorage.setItem('nsbudget-gullu-' + k, v); } catch { /* fine */ } },
};

const PLACES = ['', '#/', '#/entries', '#/reports', '#/bills', '#/planning', '#/recurring', '#/accounts', '#/budgets', '#/goals', '#/more'];
const onHash = (f: () => void): (() => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
const place = (): string => location.hash.split('?')[0]!;

export function Buddy({ view }: { view: Overview }) {
  const here = useSyncExternalStore(onHash, place);
  const [say, setSay] = useState<Say | null>(null);
  const [tip, setTip] = useState(() => Math.floor(Date.parse(today()) / 864e5) % TIPS.length);
  const [hop, setHop] = useState(0);
  const news = useBackupNews();
  const list = useRef<Say[]>([]);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const day = today();
  const show = feel('gullu') && PLACES.includes(here);

  /* what to say, worked out from the budget */
  useEffect(() => {
    if (!feel('gullu')) return;
    let stop = false;
    void (async () => {
      const autos = view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live');
      const month = day.slice(0, 8) + '01';
      const [todayCount, bills, monthEntries, entries] = await Promise.all([
        db.entries.where('[state+date]').equals(['live', day]).count(),
        listBills(addMonthsBack(day), day),
        autos.some((x) => x.data.how === 'limit') ? db.entries.where('[state+date]').between(['live', month], ['live', day], true, true).toArray() : Promise.resolve([]),
        db.entries.where('state').equals('live').count(),
      ]);
      const over = rulesOf(autos, monthEntries, (id) => view.byId.get(id)?.type === 'expense').filter((r) => r.over).map((r) => r.auto.data.name);
      const incomes = await db.entries.where('state').equals('live').filter((e) => e.kind === 'income').limit(3).count();
      if (stop) return;
      list.current = suggestions({
        hour: new Date().getHours(), first: store.get('day') !== day, todayCount, entries,
        late: bills.filter((b) => b.date < day && (b.status === 'open' || b.status === 'part')).length,
        backup: news ? news.text : '', over, incomes,
        recurring: autos.filter((x) => ['regular', 'move', 'emi'].includes(x.data.how)).length,
        budgets: view.extras.filter((x) => x.kind === 'plan' && x.state === 'live').length,
      });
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
    return () => { stop = true; };
  }, [view.extras, news?.text]);

  /* a hop when something is saved */
  useEffect(() => onChange(() => setHop((n) => n + 1)), []);
  /* a bubble without buttons goes away by itself */
  useEffect(() => {
    if (!say || say.go || say.ask) return;
    const t = window.setTimeout(() => setSay(null), 12000);
    return () => clearTimeout(t);
  }, [say]);

  if (!show) return null;
  const tap = (): void => {
    if (say) return setSay(null);
    const fresh = list.current[0];
    if (fresh) { setSay(fresh); list.current = list.current.slice(1); return; }
    setSay({ key: 'tip', mood: 'happy', text: TIPS[tip % TIPS.length]! });
    setTip(tip + 1);
  };
  const mood: Mood = say?.mood ?? (greeting().time === 'night' ? 'sleep' : 'happy');
  return (
    <div className="buddy" data-buddy>
      {say ? (
        <div className="bubble" role="status" data-bubble={say.key}>
          <p>{say.text}</p>
          {say.go || say.ask ? <div className="row tight">{(say.ask ?? [say.go!]).map(([to, text]) => to
            ? <a key={text} className="button main" href={to} onClick={() => setSay(null)}>{text}</a>
            : <button key={text} type="button" onClick={() => setSay(null)}>{text}</button>)}</div> : null}
          {say.key === 'tip' ? <button type="button" className="plain-button more-tip" onClick={() => { setSay({ key: 'tip', mood: 'happy', text: TIPS[tip % TIPS.length]! }); setTip(tip + 1); }}>Another tip</button> : null}
          <button type="button" className="icon plain-button close" onClick={() => setSay(null)}><X size={16} aria-hidden="true" /><span className="sr">Close</span></button>
        </div>
      ) : null}
      <button type="button" className="buddy-button" aria-expanded={!!say} aria-label={say ? 'Close what Gullu says' : 'Gullu: tips and suggestions'} onClick={tap}>
        <Gullu key={mood} mood={mood} size={58} poke={hop} />
      </button>
    </div>
  );
}

/* the last 60 days, for bill dates that have passed */
function addMonthsBack(d: string): string {
  const t = new Date(d + 'T12:00:00');
  t.setDate(t.getDate() - 60);
  return t.toISOString().slice(0, 10);
}

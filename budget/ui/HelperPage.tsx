/* The helper's own page (owner 9 Dec 2026: "a proper space for the helper, beside keeping it on Home"): Gullu or Nidhi big,
   a chat of what they said and what you asked, a box to type or say an entry or a question, questions to tap, and the
   wardrobe and helper settings. Answers come from the same helper as the corner bubble on Home (Buddy.tsx). */
import { ArrowDownLeft, ArrowUpRight, CalendarClock, CalendarDays, ChartPie, ChevronRight, CircleDollarSign, CircleHelp, EllipsisVertical, HandCoins, MessageCircle, Mic, PiggyBank, Send, Settings2, Shirt, Sparkles, Trash2, UserRound, Wallet, X } from 'lucide-react';
import { placeOf, placeUrl } from './wardrobe';
import { PlaceBg } from './PlaceBg';
import { HelperFace } from './HelperFace';
import { missing, run, type Act } from './helperact';
import { isMoney } from './entry';
import { say } from './kit';
import { setLine, addLine, type Line } from './helperlog';
import { Amount } from './kit';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { feel } from './motion';
import { greeting } from '../core/talk';
import type { Overview } from '../core/read';
import { Gullu } from './Gullu';
import { helper, helperName, onHelper, picked, setHelper, type Helper } from './helper';
import { HELPERS, HelperSettings } from './Device';
import { GulluPot } from './Gullu';
import { Nidhi } from './Nidhi';
import { ask, clearLog, onLog, readLog } from './helperlog';
import { askAboutProblems, newProblems } from '../core/problems';

const QUICK: [string, typeof Wallet][] = [['How much did I spend this month?', Wallet], ['Where did my money go this month?', ChartPie], ['What is due next?', CalendarClock], ['How much did I save this month?', PiggyBank], ['Can I afford 2000?', HandCoins]];
type Rec = { lang: string; interimResults: boolean; start(): void; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void };
const SR = (): (new () => Rec) | undefined => (window as unknown as { SpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;
const time = (iso: string): string => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function HelperPage({ view }: { view: Overview }) {
  useSyncExternalStore(onHelper, helper);
  const chosen = useSyncExternalStore(onHelper, picked);
  const log = useSyncExternalStore(onLog, readLog);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const box = useRef<HTMLDialogElement>(null);
  const closeMenu = (): void => { if (menu.current) menu.current.open = false; };
  const settings = (): void => { closeMenu(); box.current?.showModal(); };
  const name = helperName();
  /* on a computer the page is locked to the window and only the chat scrolls (owner 9 Dec 2026): the space between the page's top
     and the status bar is measured, so a window title bar, browser bars or zoom never push the typing box out of sight */
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = (): void => {
      const el = page.current;
      if (!el) return;
      /* phones too (owner 10 Dec 2026: the greeting scrolled away and messages showed under the typing box): the page ends at the
         top of the bottom menu on a phone, or of the status bar on a computer */
      const bars = [...document.querySelectorAll<HTMLElement>('.statusbar, nav.bottom')].filter((b) => getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().height > 0);
      const top = Math.min(innerHeight, ...bars.map((b) => b.getBoundingClientRect().top));
      const phone = innerWidth < 1180;
      el.style.setProperty('--hp-h', Math.max(phone ? 300 : 440, Math.floor(top - (el.getBoundingClientRect().top + scrollY) - (phone ? 8 : 14))) + 'px');
    };
    fit();
    const again = (): void => void requestAnimationFrame(fit);
    /* once more after fonts and the title settle, so the page top is where it stays */
    const later = window.setTimeout(fit, 400);
    addEventListener('resize', again);
    visualViewport?.addEventListener('resize', again);
    return () => { window.clearTimeout(later); removeEventListener('resize', again); visualViewport?.removeEventListener('resize', again); };
    /* measured again once the helper is chosen: before that the page is the 'who should help' screen */
  }, [chosen]);
  /* the newest line's time: the log stops growing at 60 lines */
  const newest = log.at(-1)?.at ?? '';
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [newest]);
  /* the helper talks while a new answer appears (owner 10 Dec 2026: talking clips): about as long as reading it out, 1.2 to 5 seconds */
  const [talking, setTalking] = useState(false);
  const seen = useRef(newest);
  useEffect(() => {
    const last = log[log.length - 1];
    const fresh = newest > seen.current && last?.who === 'helper';
    seen.current = newest;
    if (!fresh) return;
    const words = [last.title, last.intro, last.text, ...(last.steps ?? [])].join(' ').length;
    setTalking(true);
    const t = window.setTimeout(() => setTalking(false), Math.min(5000, Math.max(1200, words * 45)));
    return () => window.clearTimeout(t);
  }, [log]);
  /* the menu closes when tapping elsewhere or pressing Escape */
  useEffect(() => {
    const away = (e: Event): void => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape' && menu.current?.open) { e.preventDefault(); menu.current.open = false; menu.current.querySelector('summary')?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, []);
  const send = (t: string): void => { const x = t.trim(); if (!x) return; setText(''); ask(x); };
  const listen = (): void => {
    const R = SR();
    if (!R) return;
    const rec = new R();
    rec.lang = feel('hindi') ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => send(e.results[0]![0].transcript);
    rec.onend = rec.onerror = () => setListening(false);
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };
  if (!chosen) return <ChooseHelper />;
  const pl = placeOf();
  return (
    <div className="helper-page" data-helper-page ref={page}>
      {/* built from NSBudget's own pieces (owner 9 Dec 2026: "it should look like a part of NSBudget, not another screen"): a page
          title like every page, the helper standing in their wardrobe place like the Streak page, the chat in a normal card, and
          questions to ask as list rows like "Needs your attention" */}
      <header className="helper-head">
        <div><h1 tabIndex={-1}>{name}</h1><p className="soft">Tell me what you spent or got, ask me to add or change an account, or ask me anything about NSBudget.</p></div>
        <details className="helper-menu" ref={menu} data-helper-menu>
          <summary aria-label={`${name} menu`} className="button icon plain-button"><EllipsisVertical size={22} aria-hidden="true" /></summary>
          <div className="helper-menu-list" role="menu">
            <button type="button" role="menuitem" onClick={settings} data-helper-settings><Settings2 size={18} aria-hidden="true" /> Helper settings</button>
            <button type="button" role="menuitem" onClick={settings}><UserRound size={18} aria-hidden="true" /> Choose your helper</button>
            <a role="menuitem" href="#/wardrobe" onClick={closeMenu}><Shirt size={18} aria-hidden="true" /> Wardrobe</a>
            {log.length ? <button type="button" role="menuitem" onClick={() => { clearLog(); closeMenu(); }} data-clear-chat><Trash2 size={18} aria-hidden="true" /> Clear the chat</button> : null}
            <p className="help">The chat stays on this device. Answers are worked out on this device from your budget and NSBudget's own help; nothing is sent anywhere.</p>
          </div>
        </details>
      </header>
      <dialog ref={box} className="sheet helper-settings" aria-labelledby="hs-h" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className="row spread"><h2 id="hs-h">Helper settings</h2><button type="button" className="icon plain-button" aria-label="Close" onClick={() => box.current?.close()}><X size={20} aria-hidden="true" /></button></div>
        <HelperSettings />
      </dialog>
      {askAboutProblems() && newProblems().length ? <p className="helper-problem" data-helper-problem>Something went wrong in NSBudget on this device. <a href="#/report-problem">Send the details to the developer</a> on WhatsApp or by email, so it can be fixed.</p> : null}
      <div className="helper-cols">
        <div className="helper-main">
          <div className="ward-stage helper-stage" data-place={pl || undefined} style={pl ? { backgroundImage: `url(${placeUrl(pl)})` } : undefined}>
            {pl ? <PlaceBg id={pl} /> : null}
            <Gullu mood="wave" size={170} lively video talking={talking} />
            <p className="stage-say">{greeting().text}! I am {name}. Ask me anything, or tell me what you spent.</p>
          </div>
          <section className="chat-card" aria-labelledby="h-chat" data-chat>
            <h2 id="h-chat"><MessageCircle className="hi" aria-hidden="true" />Chat</h2>
            <div className="chat">
              {!log.length ? <p className="soft chat-empty">Nothing here yet. Try "200 on tea, cash", "add HDFC bank account with 20000", "rename Cash to Cash in hand" or "How do I make a backup?". I always ask before I change anything.</p> : null}
              <ol className="plain chat-list">{log.map((l) => (
                <li key={l.at} className={'chat-line ' + l.who} data-chat-line={l.who}>
                  {l.who === 'helper' ? <span className="chat-face" aria-hidden="true"><HelperFace size={28} /></span> : null}
                  <div className="chat-msg">
                    <div className="chat-bubble">
                      {l.steps?.length ? (<>
                        {l.title ? <strong className="chat-title">{l.title}</strong> : null}
                        <p>{l.intro}</p>
                        <ol className="chat-steps">{l.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                        {l.tip ? <p className="chat-tip"><strong>Tip:</strong> {l.tip}</p> : null}
                      </>) : <p>{l.text}</p>}
                      {l.go ? <a className="chat-go" href={l.go[0]}>{l.go[1]} <ChevronRight size={16} aria-hidden="true" /></a> : null}
                      {l.act ? <ActCard line={l} view={view} /> : null}
                    </div>
                    <small>{time(l.at)}</small>
                  </div>
                </li>))}</ol>
              <div ref={end} />
            </div>
            <form className="chat-box" onSubmit={(e) => { e.preventDefault(); send(text); }}>
              <label htmlFor="helper-say" className="sr">Tell {name} or ask a question</label>
              <input id="helper-say" name="helpersay" value={text} onChange={(e) => setText(e.target.value)} placeholder='"200 on tea, cash" or a question' autoComplete="off" enterKeyHint="send" />
              {SR() ? <button type="button" className="icon" aria-label={listening ? 'Listening' : 'Say it'} aria-pressed={listening} onClick={listen}><Mic size={20} aria-hidden="true" /></button> : null}
              <button type="submit" className="main icon" aria-label="Send"><Send size={20} aria-hidden="true" /></button>
            </form>
          </section>
        </div>
        <div className="helper-side">
          <section className="todo" aria-labelledby="h-ask"><h2 id="h-ask"><CircleHelp className="hi" aria-hidden="true" />Ask {name}</h2>
            <ul className="plain quick-asks">{QUICK.map(([q, Icon]) => (
              <li key={q}><button type="button" className="item" onClick={() => send(q)}><span className="badge c1"><Icon size={20} aria-hidden="true" /></span><span className="text"><strong>{q}</strong></span><ChevronRight size={18} aria-hidden="true" /></button></li>))}</ul>
          </section>
          {/* what the helper knows about this month, at a glance, with the month summary one tap away */}
          <section className="todo helper-month" aria-labelledby="h-month"><h2 id="h-month"><CalendarDays className="hi" aria-hidden="true" />This month</h2>
            <ul className="plain">
              <li><a className="item" href="#/summary"><span className="badge c5"><ArrowDownLeft size={20} aria-hidden="true" /></span><span className="text"><strong>Money in</strong></span><span className="amount"><Amount n={view.income} currency={view.settings.currency} /></span></a></li>
              <li><a className="item" href="#/summary"><span className="badge c7"><ArrowUpRight size={20} aria-hidden="true" /></span><span className="text"><strong>Money out</strong></span><span className="amount"><Amount n={view.spending} currency={view.settings.currency} /></span></a></li>
              <li><a className="item" href="#/"><span className="badge c1"><CircleDollarSign size={20} aria-hidden="true" /></span><span className="text"><strong>Ready to spend</strong></span><span className="amount"><Amount n={view.ready} currency={view.settings.currency} /></span></a></li>
            </ul>
          </section>
          <section className="todo helper-more" aria-labelledby="h-more"><h2 id="h-more"><Sparkles className="hi" aria-hidden="true" />{name}'s corner</h2>
            <ul className="plain">
              <li><a className="item" href="#/wardrobe"><span className="badge c2"><Shirt size={20} aria-hidden="true" /></span><span className="text"><strong>Wardrobe</strong><small>Outfits and places you have earned</small></span><ChevronRight size={18} aria-hidden="true" /></a></li>
              <li><button type="button" className="item" onClick={settings}><span className="badge c3"><Settings2 size={20} aria-hidden="true" /></span><span className="text"><strong>Helper settings</strong><small>Voice, sounds, festival looks, or another helper</small></span><ChevronRight size={18} aria-hidden="true" /></button></li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

/* The first time (owner 9 Dec 2026): pick who helps you. Changeable later in Settings › Your helper. */
function ChooseHelper() {
  const pick = (h: Helper): void => { setHelper(h); setTimeout(() => document.querySelector<HTMLElement>('[data-helper-page] h1')?.focus(), 0); };   /* after the new screen is drawn */
  return (
    <div className="helper-page choose-helper" data-choose-helper>
      <h1 tabIndex={-1}>Choose your helper</h1>
      <p className="soft">Your helper answers questions about your money, adds entries you type or say, and keeps an eye on bills and budgets. Both know the same things; choose the one you like. You can change it any time in Settings.</p>
      <div className="choose-grid">{HELPERS.map(([id, name, about]) => (
        <button key={id} type="button" className="choose-card" data-choose={id} onClick={() => pick(id)}>
          <span aria-hidden="true" className="choose-face">{id === 'gullu' ? <GulluPot mood="wave" size={144} /> : <Nidhi mood="wave" size={144} />}</span>
          <strong>{name}</strong><small>{about}</small><span className="choose-go">Choose {name}</span>
        </button>))}</div>
    </div>
  );
}

/* An action the helper offers (owner 9 Dec 2026): what it will do, anything still to choose, and one tap to do it. Nothing happens
   before that tap; after it, Undo is on the message at the bottom of the screen and the change is in History. */
function ActCard({ line, view }: { line: Line; view: Overview }) {
  const [act, setAct] = useState<Act>(line.act!);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (line.state === 'done') return <p className="act-state done" data-act-done>Done</p>;
  if (line.state === 'no') return <p className="act-state" data-act-no>Not done</p>;
  const live = view.accounts.filter((a) => a.state === 'live');
  const money = live.filter(isMoney), cats = (inc: boolean) => live.filter((a) => a.type === (inc ? 'income' : 'expense'));
  const need = missing(act);
  /* a box stays after it is filled, so the choice is seen and can be changed */
  const asked = missing(line.act!);
  const f = act.kind === 'entry' ? act.form : null;
  const set = (p: Partial<NonNullable<typeof f>>): void => { if (act.kind === 'entry') setAct({ ...act, form: { ...act.form, ...p } }); };
  const pick = (label: string, value: string, list: typeof live, on: (v: string) => void, key: string) => (
    <label className="act-pick" key={key}><span>{label}</span><select value={value} onChange={(e) => on(e.target.value)} data-act-pick={key}><option value="">Choose…</option>{list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>);
  const go = async (): Promise<void> => {
    setBusy(true); setProblem('');
    try {
      const r = await run(act, view);
      setLine(line.at, { state: 'done', act });
      addLine({ who: 'helper', text: r.text, go: r.go });
      say(r.text, r.batch);
    } catch (e) { setProblem((e as Error).message || 'That could not be done.'); }
    setBusy(false);
  };
  const label = act.kind === 'trash' ? 'Move to Trash' : act.kind === 'rename' ? 'Rename' : act.kind === 'entry' ? 'Save' : 'Add';
  return (
    <div className="act-card" data-act={act.kind}>
      {f && asked.includes('amount') ? <label className="act-pick"><span>Amount</span><input inputMode="decimal" value={f.amount ?? ''} onChange={(e) => set({ amount: e.target.value })} data-act-pick="amount" /></label> : null}
      {f && (asked.includes('account') || f.account === '') ? pick(f.tab === 'income' ? 'Into' : 'From', f.account ?? '', money, (v) => set({ account: v }), 'account') : null}
      {f && f.tab === 'move' && asked.includes('to') ? pick('To', f.to ?? '', money, (v) => set({ to: v }), 'to') : null}
      {f && f.tab === 'spend' && asked.includes('category') ? pick('Category', f.parts?.[0]?.account ?? '', cats(false), (v) => set({ parts: [{ account: v, amount: '' }] }), 'category') : null}
      {f && f.tab === 'income' && asked.includes('category') ? pick('What was it for?', f.income ?? '', cats(true), (v) => set({ income: v }), 'category') : null}
      {problem ? <p className="problem" role="alert">{problem}</p> : null}
      <div className="row">
        <button type="button" className={act.kind === 'trash' ? 'danger' : 'main'} disabled={busy || need.length > 0} onClick={() => void go()} data-act-yes>{label}</button>
        <button type="button" disabled={busy} onClick={() => setLine(line.at, { state: 'no' })} data-act-no-button>Not now</button>
        {act.kind === 'entry' ? <a className="chat-go" href={'#/new?say=' + encodeURIComponent(act.said)}>Open the full entry</a> : null}
      </div>
    </div>
  );
}

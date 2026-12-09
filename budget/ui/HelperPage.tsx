/* The helper's own page (owner 9 Dec 2026: "a proper space for the helper, beside keeping it on Home"): Gullu or Nidhi big,
   a chat of what they said and what you asked, a box to type or say an entry or a question, questions to tap, and the
   wardrobe and helper settings. Answers come from the same helper as the corner bubble on Home (Buddy.tsx). */
import { CalendarClock, ChartPie, ChevronRight, EllipsisVertical, HandCoins, Mic, PiggyBank, Send, Settings2, Shirt, Trash2, UserRound, Wallet, X } from 'lucide-react';
import { placeOf, placeUrl } from './wardrobe';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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

export function HelperPage(_p: { view: Overview }) {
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
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [log.length]);
  /* the menu closes when tapping elsewhere or pressing Escape */
  useEffect(() => {
    const away = (e: Event): void => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape' && menu.current?.open) { menu.current.open = false; menu.current.querySelector('summary')?.focus(); } };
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
    rec.start();
  };
  if (!chosen) return <ChooseHelper />;
  const pl = placeOf();
  return (
    <div className="helper-page" data-helper-page>
      {/* built from NSBudget's own pieces (owner 9 Dec 2026: "it should look like a part of NSBudget, not another screen"): a page
          title like every page, the helper standing in their wardrobe place like the Streak page, the chat in a normal card, and
          questions to ask as list rows like "Needs your attention" */}
      <header className="helper-head">
        <div><h1 tabIndex={-1}>{name}</h1><p className="soft">Tell me what you spent or got, or ask me anything about NSBudget.</p></div>
        <details className="helper-menu" ref={menu} data-helper-menu>
          <summary aria-label={`${name} menu`} className="button icon plain-button"><EllipsisVertical size={22} aria-hidden="true" /></summary>
          <div className="helper-menu-list" role="menu">
            <button type="button" role="menuitem" onClick={settings} data-helper-settings><Settings2 size={18} aria-hidden="true" /> Helper settings</button>
            <button type="button" role="menuitem" onClick={settings}><UserRound size={18} aria-hidden="true" /> Choose your helper</button>
            <a role="menuitem" href="#/streak" onClick={closeMenu}><Shirt size={18} aria-hidden="true" /> Wardrobe and streak</a>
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
            <Gullu mood="wave" size={170} lively />
            <p className="stage-say">{greeting().text}! I am {name}. Ask me anything, or tell me what you spent.</p>
          </div>
          <section className="chat-card" aria-labelledby="h-chat" data-chat>
            <h2 id="h-chat">Chat</h2>
            <div className="chat">
              {!log.length ? <p className="soft chat-empty">Nothing here yet. Ask a question, or type "200 on tea, cash" to add an entry.</p> : null}
              <ol className="plain chat-list">{log.map((l, i) => (
                <li key={i} className={'chat-line ' + l.who} data-chat-line={l.who}>
                  <p>{l.text}</p>
                  {l.go ? <a className="button" href={l.go[0]}>{l.go[1]}</a> : null}
                  <small>{time(l.at)}</small>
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
          <section className="todo" aria-labelledby="h-ask"><h2 id="h-ask">Ask {name}</h2>
            <ul className="plain quick-asks">{QUICK.map(([q, Icon]) => (
              <li key={q}><button type="button" className="item" onClick={() => send(q)}><span className="badge c1"><Icon size={20} aria-hidden="true" /></span><span className="text"><strong>{q}</strong></span><ChevronRight size={18} aria-hidden="true" /></button></li>))}</ul>
          </section>
          <section className="todo helper-more" aria-labelledby="h-more"><h2 id="h-more">{name}'s corner</h2>
            <ul className="plain">
              <li><a className="item" href="#/streak"><span className="badge c2"><Shirt size={20} aria-hidden="true" /></span><span className="text"><strong>Wardrobe and streak</strong><small>Outfits and places you have earned</small></span><ChevronRight size={18} aria-hidden="true" /></a></li>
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
  const pick = (h: Helper): void => { setHelper(h); document.querySelector<HTMLElement>('.helper-page h1')?.focus(); };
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

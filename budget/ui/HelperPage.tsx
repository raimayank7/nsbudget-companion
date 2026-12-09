/* The helper's own page (owner 9 Dec 2026: "a proper space for the helper, beside keeping it on Home"): Gullu or Nidhi big,
   a chat of what they said and what you asked, a box to type or say an entry or a question, questions to tap, and the
   wardrobe and helper settings. Answers come from the same helper as the corner bubble on Home (Buddy.tsx). */
import { Mic, Send, Shirt, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { feel } from './motion';
import { greeting } from '../core/talk';
import type { Overview } from '../core/read';
import { Gullu } from './Gullu';
import { helper, helperName, onHelper, picked, setHelper, type Helper } from './helper';
import { HELPERS } from './Device';
import { GulluPot } from './Gullu';
import { Nidhi } from './Nidhi';
import { ask, clearLog, onLog, readLog } from './helperlog';
import { askAboutProblems, newProblems } from '../core/problems';

const QUICK = ['How much did I spend this month?', 'Where did my money go this month?', 'What is due next?', 'How much did I save this month?', 'Can I afford 2000?'];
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
  const name = helperName();
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [log.length]);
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
  return (
    <div className="helper-page" data-helper-page>
      <div className="helper-hero">
        <Gullu mood="wave" size={150} lively />
        <div><h1 tabIndex={-1}>{name}</h1><p className="soft">{greeting().text}! Tell me what you spent or got, or ask me about your money.</p></div>
      </div>
      {askAboutProblems() && newProblems().length ? <p className="helper-problem" data-helper-problem>Something went wrong in NSBudget on this device. <a href="#/report-problem">Send the details to the developer</a> on WhatsApp or by email, so it can be fixed.</p> : null}
      <section aria-label={`Chat with ${name}`} className="chat" data-chat>
        {!log.length ? <p className="soft chat-empty">Nothing here yet. Try a question below, or type "200 on tea, cash" to add an entry.</p> : null}
        <ol className="plain chat-list">{log.map((l, i) => (
          <li key={i} className={'chat-line ' + l.who} data-chat-line={l.who}>
            <p>{l.text}</p>
            {l.go ? <a className="button" href={l.go[0]}>{l.go[1]}</a> : null}
            <small>{time(l.at)}</small>
          </li>))}</ol>
        <div ref={end} />
      </section>
      <div className="quick-asks" role="group" aria-label="Questions to ask">{QUICK.map((q) => <button key={q} type="button" className="chip" onClick={() => send(q)}>{q}</button>)}</div>
      <form className="chat-box" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <label htmlFor="helper-say" className="sr">Tell {name} or ask a question</label>
        <input id="helper-say" name="helpersay" value={text} onChange={(e) => setText(e.target.value)} placeholder='"200 on tea, cash" or a question' autoComplete="off" enterKeyHint="send" />
        {SR() ? <button type="button" className="icon" aria-label={listening ? 'Listening' : 'Say it'} aria-pressed={listening} onClick={listen}><Mic size={20} aria-hidden="true" /></button> : null}
        <button type="submit" className="main icon" aria-label="Send"><Send size={20} aria-hidden="true" /></button>
      </form>
      <div className="row helper-links">
        <a className="button" href="#/streak"><Shirt size={18} aria-hidden="true" /> Wardrobe and streak</a>
        <a className="button" href="#/settings">Choose your helper</a>
        {log.length ? <button type="button" className="plain-button" onClick={clearLog}><Trash2 size={17} aria-hidden="true" /> Clear the chat</button> : null}
      </div>
      <p className="help">The chat stays on this device. Answers are worked out from your own budget; nothing is sent anywhere.</p>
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
          <span aria-hidden="true" className="choose-face">{id === 'gullu' ? <GulluPot mood="wave" size={130} /> : <Nidhi mood="wave" size={130} />}</span>
          <strong>{name}</strong><small>{about}</small><span className="choose-go">Choose {name}</span>
        </button>))}</div>
    </div>
  );
}

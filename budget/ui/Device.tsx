/* Choices kept only on this device. */
import { ChevronDown, ChevronUp, LayoutList } from 'lucide-react';
import { useState } from 'react';
import type { Overview } from '../core/read';
import { getTheme, setTheme, type Theme } from '../theme';
import { choices, isMoney } from './entry';
import { Field, Tick } from './kit';
import { buzz, type Feel, feel, getPref, HOME_PARTS, homeOrder, saveHome, setFeel, setPref, START_PAGES } from './motion';

const FEELS: [Feel, string, string][] = [
  ['motion', 'Show animations', 'If your device is set to reduce motion, animations stay off.'],
  ['vibration', 'Vibrate gently when I tap or save', 'This works on Android phones that support it.'],
  ['keypad', 'Open the keypad first for a new entry', 'This works on phones.'],
  ['swipe', 'Swipe left or right to change the month', 'The arrow buttons always work too.'],
  ['zeros', '', ''],
];

/* Choose what Home shows, and in what order. */
export function HomeParts() {
  const [list, setList] = useState(homeOrder);
  const [news, setNews] = useState('');
  const save = (next: typeof list, text: string): void => {
    saveHome(next);
    setList(next);
    setNews(text);
    buzz();
  };
  const move = (i: number, by: number): void => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    save(next, `${HOME_PARTS[list[i]!.part]} is now number ${i + by + 1}.`);
  };
  return (
    <>
      <h1 tabIndex={-1}>What Home shows</h1>
      <p className="lead">Your money summary, quick buttons and anything that needs your attention always stay at the top. Parts with nothing to show stay hidden. On a computer, This month and Latest entries are in the second column.</p>
      <section aria-label="Parts of Home"><ul className="plain order">{list.map((x, i) => {
        const name = HOME_PARTS[x.part];
        return (
          <li key={x.part} data-part={x.part}>
            <Tick name={'part-' + x.part} label={name} on={x.on} set={(on) => save(list.map((y) => (y.part === x.part ? { ...y, on } : y)), `${name} is ${on ? 'shown' : 'hidden'}.`)} />
            <span className="row tight"><button type="button" className="icon" disabled={i === 0} onClick={() => move(i, -1)}><ChevronUp size={20} aria-hidden="true" /><span className="sr">Move {name} up</span></button>
              <button type="button" className="icon" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ChevronDown size={20} aria-hidden="true" /><span className="sr">Move {name} down</span></button></span>
          </li>
        );
      })}</ul></section>
      <p role="status" className="sr">{news}</p>
      <div className="row"><a className="button main" href="#/">Open Home</a><button type="button" onClick={() => {
        setPref('home', '');
        setList(homeOrder());
        setNews('Home is back to how it started.');
      }}>Put it back</button></div>
    </>
  );
}

export function DeviceChoices({ view }: { view: Overview }) {
  const [theme, pickTheme] = useState<Theme>(getTheme);
  const [feels, setFeels] = useState(() => ({ motion: feel('motion'), vibration: feel('vibration'), keypad: feel('keypad'), swipe: feel('swipe'), zeros: feel('zeros') }));
  const [page, setPage] = useState(() => getPref('start'));
  const [account, setAccount] = useState(() => getPref('account'));
  const money = choices(view.accounts, isMoney, '');
  return (
    <>
      <section aria-labelledby="s9"><h2 id="s9">Everyday use</h2>
        <div className="grid">
          <Field label="Open the app on">{(id) => <select id={id} name="startpage" value={page} onChange={(e) => {
            setPref('start', e.target.value);
            setPage(e.target.value);
          }}>{START_PAGES.map(([to, text]) => <option key={to} value={to}>{text}</option>)}</select>}</Field>
          <Field label="Account for a new entry">{(id) => <select id={id} name="startaccount" value={money.some((a) => a.id === account) || account === 'none' ? account : ''} onChange={(e) => {
            setPref('account', e.target.value);
            setAccount(e.target.value);
          }}><option value="">The last one I used</option><option value="none">None, so I choose each time</option>{money.map((a) => <option key={a.id} value={a.id}>Always {a.name}</option>)}</select>}</Field>
        </div>
        <p><a className="button" href="#/home"><LayoutList size={18} aria-hidden="true" /> Change what Home shows</a></p>
        <p className="help">These choices, and the ones under Colours and Movement and touch, are kept only on this device.</p>
      </section>

      <section aria-labelledby="s6"><h2 id="s6">Colours</h2>
        <fieldset className="tabs three-tabs"><legend className="sr">Colours</legend>{([['device', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']] as [Theme, string][]).map(([id, text]) => <label key={id}><input type="radio" name="theme" value={id} checked={theme === id} onChange={() => {
          setTheme(id);
          pickTheme(id);
        }} /><span>{text}</span></label>)}</fieldset>
        <Tick name="feel-zeros" label="Show .00 after whole amounts" help="Amounts with paise always show them in full." on={feels.zeros} set={(yes) => {
          setFeel('zeros', yes);
          setFeels({ ...feels, zeros: yes });
        }} />
      </section>

      <section aria-labelledby="s7"><h2 id="s7">Movement and touch</h2>
        {FEELS.filter(([id]) => id !== 'zeros').map(([id, text, help]) => <Tick key={id} name={'feel-' + id} label={text} help={help} on={feels[id]} set={(yes) => {
          setFeel(id, yes);
          setFeels({ ...feels, [id]: yes });
          if (id === 'vibration') buzz(12);
        }} />)}
      </section>
    </>
  );
}

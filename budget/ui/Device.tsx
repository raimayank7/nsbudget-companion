/* Choices kept only on this device. */
import { MENU_KEYS } from './keytips';
import { offersHere } from './Offers';
import { ChevronDown, ChevronUp, Hand, Keyboard, LayoutList, Palette, Smartphone, Smile } from 'lucide-react';
import { useState } from 'react';
import type { Overview } from '../core/read';
import { FONTS, getLook, getTheme, PALETTES, setLook, setTheme, type Look, type Theme } from '../theme';
import { choices, isMoney } from './entry';
import { Field, Tick } from './kit';
import { toolOn } from './optional';
import { buzz, type Feel, feel, getPref, helper, type Helper, setHelper, HOME_PARTS, homeOrder, saveHome, setFeel, setPref, START_PAGES } from './motion';
import { GulluPot } from './Gullu';
import { Nidhi } from './Nidhi';

const FEELS: [Feel, string, string][] = [
  ['motion', 'Show animations', 'If your device is set to reduce motion, animations stay off.'],
  ['vibration', 'Vibrate gently when I tap or save', 'This works on Android phones that support it.'],
  ['keypad', 'Open the number pad first for a new entry', 'On phones, a new entry starts with the number pad for the amount. Off: the entry screen opens first, and the calculator button beside the amount opens the pad.'],
  ['swipe', 'Swipe left or right to change the month', 'The arrow buttons always work too.'],
  ['zeros', '', ''],
  ['gullu', 'Show my helper', 'Gullu or Nidhi in the corner gives tips and suggestions and asks short questions. Nothing leaves this device.'],
  ['cover', 'Hide NSBudget when you switch apps', 'In the list of open apps and while another app is in front, NSBudget shows only its logo, so your amounts are not seen. It shows again as soon as you come back.'],
  ['gvoice', 'Read aloud', "Your helper says the words out loud with your device's own voice (Hindi words with a Hindi voice when the device has one)."],
  ['festive', 'Festival looks', 'A diya at Diwali, colours at Holi, a kite at Sankranti and more, with a greeting on the day.'],
  ['hindi', 'Speak in Hindi', 'The microphone listens for Hindi ("चाय पर 50 खर्च किए"). Typed Hindi and Hinglish ("chai pe 50") work either way, and your helper answers the way you ask.'],
  ['gsound', "Helper's sounds", 'Small sounds when your helper jumps, giggles or a coin goes in. Made on this device, quiet, and only after you tap.'],
  ['offers', 'Show offers', 'One labelled sponsor card on More and after a backup, and a partner tip on Receive money and Bills. The offers are part of the app: showing one sends nothing anywhere, and nothing about you or your budget is used to choose it.'],
  ['streak', 'Show my streak', 'A small flame beside your helper counts the days in a row you recorded something, with rest days and badges. Just for you; nothing is shared.'],
];

/* Choose what Home shows, and in what order. */
export function HomeParts({ view }: { view?: Overview }) {
  const [all, setList] = useState(homeOrder);
  /* Notes and My tools are listed only when those optional features are on */
  const list = all.filter((x) => !view || (x.part !== 'notes' || toolOn(view.settings, 'notes')) && (x.part !== 'tools' || ['register', 'insurance', 'wishlist', 'shagun', 'warranty', 'staff', 'rent', 'vehicle', 'pocket', 'committee', 'gas', 'meter', 'lent', 'event', 'medicine'].some((t) => toolOn(view.settings, t))));
  const [news, setNews] = useState('');
  const save = (next: typeof list, text: string): void => {
    /* parts of features that are off are not listed: they keep their place and their switch */
    const shownParts = new Set(list.map((x) => x.part));
    let i = 0;
    const whole = all.map((x) => (shownParts.has(x.part) ? next[i++]! : x));
    saveHome(whole);
    setList(whole);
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
            <Tick sw name={'part-' + x.part} label={name} on={x.on} set={(on) => save(list.map((y) => (y.part === x.part ? { ...y, on } : y)), `${name} is ${on ? 'shown' : 'hidden'}.`)} />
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
  const [look, setLookState] = useState(() => ({ palette: getLook('palette'), font: getLook('font') }));
  const pickLook = (what: Look, value: string): void => {
    setLook(what, value);
    setLookState((x) => ({ ...x, [what]: value }));
  };
  const [feels, setFeels] = useState(() => ({ motion: feel('motion'), vibration: feel('vibration'), keypad: feel('keypad'), swipe: feel('swipe'), zeros: feel('zeros'), gullu: feel('gullu'), streak: feel('streak'), gsound: feel('gsound'), cover: feel('cover'), hindi: feel('hindi'), festive: feel('festive'), gvoice: feel('gvoice'), offers: feel('offers') }));
  const [page, setPage] = useState(() => getPref('start'));
  const [account, setAccount] = useState(() => getPref('account'));
  const money = choices(view.accounts, isMoney, '');
  return (
    <>
      <section aria-labelledby="s9"><h2 id="s9"><Smartphone className="hi" aria-hidden="true" />Everyday use</h2>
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
        <p className="help">These choices, and the ones under Look and Movement and touch, are kept only on this device.</p>
      </section>

      <section aria-labelledby="s6"><h2 id="s6"><Palette className="hi" aria-hidden="true" />Look</h2>
        <fieldset><legend>Colour theme</legend><div className="look-pick">{PALETTES.map(([id, name, c]) => <label key={id}><input type="radio" name="palette" value={id} checked={look.palette === id} onChange={() => pickLook('palette', id)} />
          <span><span className="pal" aria-hidden="true">{c.map((x) => <i key={x} style={{ background: x }} />)}</span>{name}</span></label>)}</div></fieldset>
        <fieldset><legend>Font style</legend><div className="look-pick five">{FONTS.map(([id, name, family]) => <label key={id}><input type="radio" name="font" value={id} checked={look.font === id} onChange={() => pickLook('font', id)} />
          <span><span className="font-sample" style={{ fontFamily: family }} aria-hidden="true">Aa ₹1,250</span>{name}</span></label>)}</div></fieldset>
        <fieldset className="tabs three-tabs"><legend>Light or dark</legend>{([['device', 'Match device'], ['light', 'Light'], ['dark', 'Dark']] as [Theme, string][]).map(([id, text]) => <label key={id}><input type="radio" name="theme" value={id} checked={theme === id} onChange={() => {
          setTheme(id);
          pickTheme(id);
        }} /><span>{text}</span></label>)}</fieldset>
        <Tick sw name="feel-zeros" label="Show .00 after whole amounts" help="Amounts with paise always show them in full." on={feels.zeros} set={(yes) => {
          setFeel('zeros', yes);
          setFeels({ ...feels, zeros: yes });
        }} />
      </section>

      <section aria-labelledby="helper-h"><h2 id="helper-h"><Smile className="hi" aria-hidden="true" />Your helper</h2>
        <HelperPick />
        <GulluName />
        {FEELS.filter(([id]) => HELPER_FEELS.includes(id)).map(([id, text, help]) => <Tick sw key={id} name={'feel-' + id} label={text} help={help} on={feels[id]} set={(yes) => {
          setFeel(id, yes);
          setFeels({ ...feels, [id]: yes });
        }} />)}
      </section>
      <section aria-labelledby="s7"><h2 id="s7"><Hand className="hi" aria-hidden="true" />Movement and touch</h2>
        {FEELS.filter(([id]) => id !== 'zeros' && !HELPER_FEELS.includes(id) && (id !== 'offers' || offersHere())).map(([id, text, help]) => <Tick sw key={id} name={'feel-' + id} label={text} help={help} on={feels[id]} set={(yes) => {
          setFeel(id, yes);
          setFeels({ ...feels, [id]: yes });
          if (id === 'vibration') buzz(12);
        }} />)}
      </section>
      {matchMedia('(pointer: fine)').matches ? <Shortcuts /> : null}
    </>
  );
}

const NAMES: Record<string, string> = { '#/': 'Home', '#/entries': 'Entries', '#/accounts': 'Accounts', '#/reports': 'Reports', '#/calendar': 'Calendar', '#/budgets': 'Budgets', '#/bills': 'Bills',
  '#/goals': 'Goals', '#/debts': 'Loans and lending', '#/categories': 'Categories', '#/names': 'Shops and people', '#/backup': 'Backup', '#/companion': 'Companion', '#/connection': 'Connection',
  '#/history': 'History', '#/import': 'Import entries', '#/summary': 'Month summary', '#/recurring': 'Recurring entries', '#/automatic': 'Recurring entries', '#/planning': 'Planning', '#/streak': 'Streak', '#/wardrobe': 'Wardrobe', '#/receive': 'Receive money', '#/offers': 'Offers', '#/ahead': 'Look ahead', '#/trash': 'Trash', '#/settings': 'Settings', '#/more': 'More', '#/new': 'New entry' };

/* The keys, like the list in a desktop program's Help menu. Menu items that this app does not have are left out. */
function Shortcuts() {
  const here = (h: string): boolean => h === '#/new' || h === '#/' || !!document.querySelector(`a[href="${h}"]`);
  return (
    <section aria-labelledby="keys"><h2 id="keys"><Keyboard className="hi" aria-hidden="true" />Keyboard shortcuts</h2>
      <p>Press and let go of <kbd>Alt</kbd> to show a letter on every button and menu item. Type the letter to use it, or press <kbd>Esc</kbd> to hide them.</p>
      <table className="keys-table"><tbody>
        <tr><th scope="row"><kbd>Ctrl</kbd> + <kbd>S</kbd></th><td>Save what is open</td></tr>
        <tr><th scope="row"><kbd>Ctrl</kbd> + <kbd>K</kbd></th><td>Search entries</td></tr>
        <tr><th scope="row"><kbd>F1</kbd></th><td>All keyboard shortcuts</td></tr>
        {Object.entries(MENU_KEYS).filter(([h]) => here(h)).map(([h, k]) => <tr key={h}><th scope="row"><kbd>Alt</kbd> + <kbd>{k}</kbd></th><td>{NAMES[h]}</td></tr>)}
      </tbody></table>
      <p><a href="#/legal/keyboard-shortcuts">See every keyboard shortcut</a></p>
    </section>
  );
}

/* The helper's own choices, also shown from the helper tab's menu (owner 9 Dec 2026: "setting related to the helper can move there") */
/* also listed under Settings › Your helper (11 Dec 2026); the rest stay under Movement and touch */
const HELPER_FEELS: Feel[] = ['gullu', 'gvoice', 'hindi', 'gsound', 'festive', 'streak'];
export function HelperSettings() {
  const [feels, setFeels] = useState(() => Object.fromEntries(HELPER_FEELS.map((id) => [id, feel(id)])) as Record<Feel, boolean>);
  return (
    <>
      <HelperPick />
      <GulluName />
      {FEELS.filter(([id]) => HELPER_FEELS.includes(id)).map(([id, text, help]) => <Tick sw key={id} name={'hfeel-' + id} label={text} help={help} on={feels[id]} set={(yes) => {
        setFeel(id, yes);
        setFeels({ ...feels, [id]: yes });
      }} />)}
    </>
  );
}

/* What Gullu calls you (7 Dec 2026): kept on this device only, never in backups or sent anywhere */
function GulluName() {
  const [name, setName] = useState(() => getPref('gname'));
  return (
    <div className="field"><label htmlFor="g-name">What should your helper call you? (optional)</label>
      <input id="g-name" name="gname" maxLength={30} autoComplete="given-name" value={name} onChange={(e) => { setName(e.target.value); setPref('gname', e.target.value.trim()); }} placeholder="Such as Asha" />
      <p className="help">Your helper greets you by this name. It stays on this device only.</p></div>
  );
}

/* Who helps you (7 Dec 2026): Gullu, the clay gullak, or Nidhi, a small figure in the style of Goddess Lakshmi. Device only. */
export const HELPERS: [Helper, string, string][] = [
  ['gullu', 'Gullu', 'A cheerful clay gullak with a coin.'],
  ['nidhi', 'Nidhi', 'A calm helper in the style of Goddess Lakshmi, on a lotus.'],
];
function HelperPick() {
  const [who, setWho] = useState<Helper>(helper);
  return (
    <fieldset className="helper-pick"><legend>Who helps you</legend>
      {HELPERS.map(([id, name, about]) => <label key={id}><input type="radio" name="helper" value={id} checked={who === id} onChange={() => {
        setHelper(id);
        setWho(id);
        buzz();
      }} /><span><span aria-hidden="true" className="helper-face">{id === 'gullu' ? <GulluPot mood="happy" size={80} /> : <Nidhi mood="happy" size={80} />}</span><strong>{name}{who === id ? <em className="chosen"> ✓ Chosen</em> : null}</strong><small>{about}</small></span></label>)}
    </fieldset>
  );
}

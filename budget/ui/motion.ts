/* Movement, vibration and swiping. Everything also works without them. */
import { useEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';

/* ---- Choices kept on this device ---- */

export type Feel = 'motion' | 'vibration' | 'keypad' | 'swipe' | 'zeros' | 'gullu' | 'streak' | 'gsound' | 'cover' | 'hindi' | 'festive' | 'gvoice' | 'offers';
/* Most choices are on until turned off. The number pad first for a new entry is off until turned on (owner 6 Dec 2026:
   "let the user decide"), kept as nsbudget-keypad-first. */
const OFF_FIRST: Feel[] = ['keypad', 'gsound', 'hindi', 'gvoice'];   /* Gullu's sounds too: off until turned on (7 Dec 2026) */
const read = (name: Feel): boolean => {
  try {
    if (OFF_FIRST.includes(name)) return localStorage.getItem('nsbudget-' + name + '-first') === 'yes';
    return localStorage.getItem('nsbudget-no-' + name) !== 'yes';
  } catch {
    return true;
  }
};
const on: Record<Feel, boolean> = { motion: read('motion'), vibration: read('vibration'), keypad: read('keypad'), swipe: read('swipe'), zeros: read('zeros'), gullu: read('gullu'), streak: read('streak'), gsound: read('gsound'), cover: read('cover'), hindi: read('hindi'), festive: read('festive'), gvoice: read('gvoice'), offers: read('offers') };
const mark = (): void => {
  if (on.motion) delete document.documentElement.dataset.still;
  else document.documentElement.dataset.still = '';
};
mark();
export const feel = (name: Feel): boolean => on[name];
export function setFeel(name: Feel, yes: boolean): void {
  on[name] = yes;
  mark();
  try {
    if (OFF_FIRST.includes(name)) { if (yes) localStorage.setItem('nsbudget-' + name + '-first', 'yes'); else localStorage.removeItem('nsbudget-' + name + '-first'); }
    else if (yes) localStorage.removeItem('nsbudget-no-' + name);
    else localStorage.setItem('nsbudget-no-' + name, 'yes');
  } catch {
    /* The choice still works until the app closes. */
  }
}

/* Other choices kept on this device, such as the order of Home. */
export function getPref(name: string): string {
  try {
    return localStorage.getItem('nsbudget-' + name) ?? '';
  } catch {
    return '';
  }
}
export function setPref(name: string, value: string): void {
  try {
    if (value) localStorage.setItem('nsbudget-' + name, value);
    else localStorage.removeItem('nsbudget-' + name);
  } catch {
    /* The choice is not kept, but everything still works. */
  }
}

export const START_PAGES: [string, string][] = [['', 'Home'], ['/entries', 'Entries'], ['/calendar', 'Calendar'], ['/accounts', 'Accounts'], ['/reports', 'Reports'], ['/new', 'New entry']];

export const HOME_PARTS = { tools: 'My tools', notes: 'Notes', spent: 'Spending', soon: 'Coming up', near: 'Budgets to watch', goals: 'Goals', month: 'This month', latest: 'Latest entries' } as const;
export type HomePart = keyof typeof HOME_PARTS;
/* The order of Home. A part that starts with "-" is hidden. A saved order from an older version also works. */
export function homeOrder(): { part: HomePart; on: boolean }[] {
  const all = Object.keys(HOME_PARTS) as HomePart[];
  const saved = getPref('home').split(',').map((x) => ({ part: x.replace('-', '') as HomePart, on: !x.startsWith('-') })).filter((x, i, list) => all.includes(x.part) && list.findIndex((y) => y.part === x.part) === i);
  const list = [...saved, ...all.filter((p) => !saved.some((x) => x.part === p)).map((part) => ({ part, on: true }))];
  /* Notes (22 Dec 2026) comes first when a saved order from before it does not place it */
  const fresh = (['tools', 'notes'] as HomePart[]).filter((p) => saved.length && !saved.some((x) => x.part === p));
  return [...list.filter((x) => fresh.includes(x.part)), ...list.filter((x) => !fresh.includes(x.part))];
}
export const saveHome = (list: { part: HomePart; on: boolean }[]): void => setPref('home', list.map((x) => (x.on ? '' : '-') + x.part).join());

const less = matchMedia('(prefers-reduced-motion: reduce)');
export const still = (): boolean => !on.motion || less.matches;
const touch = matchMedia('(pointer: coarse)');
export const isTouch = (): boolean => touch.matches;

/* A very short vibration. iPhones do not support this. */
export function buzz(ms = 8): void {
  if (on.vibration && touch.matches && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
}

/* ---- Waiting for a screen's data ---- */

let loading = 0;
export function loads(job: Promise<unknown>): void {
  loading++;
  const end = (): void => void loading--;
  job.then(end, end);
}
/* Faster than a timer, which browsers slow down when one follows another. */
const pipe = new MessageChannel();
const next: (() => void)[] = [];
pipe.port1.onmessage = () => next.shift()?.();
const pause = (): Promise<void> => new Promise((r) => {
  next.push(r);
  pipe.port2.postMessage(0);
});
/* Slow data never holds up a screen for more than 0.3 seconds. */
async function settled(): Promise<void> {
  const end = performance.now() + 300;
  let calm = 0;
  while (calm < 3 && performance.now() < end) {
    await pause();
    calm = loading ? 0 : calm + 1;
  }
}

/* ---- Moving between screens ---- */

export type Move = 'open' | 'back' | 'tab' | 'up' | 'down' | 'next' | 'before';
let turn = 0;
let after: (() => void) | null = null;
let running: ViewTransition | null = null;
/* Runs once the new screen has its data, and before it is shown. */
export function onceReady(f: () => void): void {
  after = f;
}
const finish = (): void => {
  const f = after;
  after = null;
  f?.();
};

/* The old screen stays until the new one has its data, so nothing flashes. Browsers without this feature change at once. */
/* WebKit's Windows build (Playwright's WebKit on Windows, used by our tests; no real user runs it) closes the page while moving
   to Reports, Look ahead, Month summary, Tax year and Streak (found 11 Dec 2026). Real Safari on a Mac with the iOS 18 and 27
   engines (WebKit 18.5 and 27.2, GitHub Actions run 48722331193) opened every screen with the movement, so only WebKit on
   Windows changes screens at once; iPhone, iPad and Mac keep the movement. Its user agent claims a Mac, so navigator.platform
   ('Win32' there, 'MacIntel' / 'iPhone' / 'iPad' on Apple devices) tells them apart. */
const webkit = typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && /^Win/.test(navigator.platform) && !/(Chrome|Chromium|Edg|OPR|SamsungBrowser)\//.test(navigator.userAgent);

/* Changes the screen with no movement (the phone has already moved it), and still runs what waits for the new screen. */
export function atOnce(update: () => void): void {
  const mine = ++turn;
  after = null;
  update();
  void settled().then(() => mine === turn && finish());
}

export function change(move: Move, update: () => void): void {
  if (webkit || typeof document.startViewTransition !== 'function' || document.hidden) return atOnce(update);
  const mine = ++turn;
  after = null;
  const root = document.documentElement;
  root.dataset.move = move;
  let ran = false;
  const t = running = document.startViewTransition(async () => {
    ran = true;
    flushSync(update);
    await settled();
    if (mine === turn) finish();
  });
  /* The browser starts the movement only when the window draws a frame. A window partly covered or not being drawn may not,
     so after 0.6 seconds the screen changes without the movement (Companion test 10 Dec 2026: the screen stayed put). */
  setTimeout(() => {
    if (ran || mine !== turn) return;
    t.skipTransition();
    flushSync(update);
    void settled().then(() => mine === turn && finish());
  }, 600);
  const end = (): void => {
    if (mine !== turn) return;
    delete root.dataset.move;
    running = null;
  };
  /* A newer move can stop this one early. That is fine, because its change has already been made. */
  t.ready.catch(() => undefined);
  t.updateCallbackDone.catch(() => undefined);
  t.finished.then(end, end);
}

/* While a screen moves, the browser gives taps to the whole page. The movement ends at once, and the tap goes to what is under it. */

addEventListener('click', (e) => {
  const t = running;
  if (!t || !e.isTrusted || e.target !== document.documentElement) return;
  const send = (): void => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('a, button, label, summary, input')?.click();
  t.finished.then(send, send);
  t.skipTransition();
});

/* The month buttons and swipes say which way to move. */
let wanted: Move | null = null;
export function steer(move: Move): void {
  wanted = move;
}
export function takeMove(otherwise: Move): Move {
  const m = wanted ?? otherwise;
  wanted = null;
  return m;
}

/* ---- Swiping ---- */

/* Left goes to the next month and right goes back, the same as the arrow buttons. */
export function useSwipe<T extends HTMLElement>(move: (by: 1 | -1) => void): RefObject<T | null> {
  const ref = useRef<T>(null);
  const run = useRef(move);
  run.current = move;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let x = 0;
    let y = 0;
    let way: '' | 'x' | 'no' = 'no';
    const start = (e: TouchEvent): void => {
      const p = e.touches[0]!;
      /* The edges belong to the phone's own Back gesture. */
      const skip = !on.swipe || e.touches.length > 1 || p.clientX < 28 || p.clientX > innerWidth - 28 || (e.target as Element).closest('.scroll-x, .swipe, input:not([type=radio]), select, textarea, dialog');
      way = skip ? 'no' : '';
      x = p.clientX;
      y = p.clientY;
    };
    const drag = (e: TouchEvent): void => {
      if (way === 'no') return;
      const dx = e.touches[0]!.clientX - x;
      const dy = e.touches[0]!.clientY - y;
      if (!way && Math.hypot(dx, dy) > 10) way = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'no';
      if (way !== 'x') return;
      if (e.cancelable) e.preventDefault();
      if (!still()) el.style.transform = `translateX(${Math.max(-60, Math.min(60, dx * 0.35))}px)`;
    };
    const end = (e: TouchEvent): void => {
      const dx = (e.changedTouches[0]?.clientX ?? x) - x;
      const go = way === 'x' && e.type === 'touchend' && Math.abs(dx) > 60;
      way = 'no';
      el.style.transform = '';
      if (!go) return;
      buzz();
      run.current(dx < 0 ? 1 : -1);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', drag, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.style.transform = '';
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', drag);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);
  return ref;
}

/* Makes a removed row close up before the list is drawn again. */
export async function closeRow(row: HTMLElement | null): Promise<void> {
  if (!row || still() || document.hidden) return;
  row.style.overflow = 'hidden';
  row.animate([{ height: row.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
  await new Promise((r) => setTimeout(r, 170));
}

export { helper, helperName, persona, setHelper, type Helper } from './helper';

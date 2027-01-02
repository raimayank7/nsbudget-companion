/* Light, dark, or the same as the device. This choice is kept only on this device. */
export type Theme = 'device' | 'light' | 'dark';
const KEY = 'nsbudget-theme';

export function getTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'device';
  } catch {
    return 'device';
  }
}

export function startTheme(t = getTheme()): void {
  if (t === 'device') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  startLook();
}

export function setTheme(t: Theme): void {
  try {
    if (t === 'device') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* The choice still works until the app is closed. */
  }
  startTheme(t);
}

/* Colour theme, font style and text size. Kept only on this device, like light and dark. */
export const PALETTES = [
  ['teal', 'Teal and gold', ['#05302b', '#13877a', '#e7c56d', '#f7f4ec']],
  ['royal', 'Royal blue', ['#0b1f4d', '#2b5fd0', '#e7c56d', '#f4f6fb']],
  ['plum', 'Plum', ['#3a0d35', '#93347f', '#e7c56d', '#f8f3f6']],
  ['graphite', 'Graphite', ['#1b1f24', '#3f4a57', '#e7c56d', '#f4f4f2']],
] as const;
export const FONTS = [
  ['classic', 'Classic', '"Plus Jakarta Sans Variable", system-ui, sans-serif'],
  ['modern', 'Modern', '"Inter Variable", system-ui, sans-serif'],
  ['friendly', 'Friendly', '"Figtree Variable", system-ui, sans-serif'],
  ['clear', 'Clear', '"Manrope Variable", system-ui, sans-serif'],
  ['device', "Device's own", 'system-ui, sans-serif'],
] as const;
/* Text size is no longer a choice in NSBudget (owner, 12 Dec 2026): the phone's own text size setting still works. */
export type Look = 'palette' | 'font';
const FIRST: Record<Look, string> = { palette: 'teal', font: 'classic' };

/* choices the browser would not store: they hold until the app is closed */
const unsaved: Partial<Record<Look, string>> = {};

export function getLook(what: Look): string {
  const now = unsaved[what];
  if (now) return now;
  try {
    return localStorage.getItem('nsbudget-' + what) || FIRST[what];
  } catch {
    return FIRST[what];
  }
}

export function setLook(what: Look, value: string): void {
  try {
    if (value === FIRST[what]) localStorage.removeItem('nsbudget-' + what);
    else localStorage.setItem('nsbudget-' + what, value);
    delete unsaved[what];
  } catch {
    unsaved[what] = value;   /* The choice still works until the app is closed. */
  }
  startLook();
}

export function startLook(): void {
  /* a text size chosen before it was dropped is forgotten */
  delete document.documentElement.dataset.size;
  try { localStorage.removeItem('nsbudget-size'); } catch { /* fine */ }
  for (const what of ['palette', 'font'] as Look[]) {
    const v = getLook(what);
    if (v === FIRST[what]) delete document.documentElement.dataset[what];
    else document.documentElement.dataset[what] = v;
  }
  syncBar();
}

/* The phone's status bar and the installed window's title bar take the app's own background colour, so they follow
   NSBudget's Light or Dark choice and its colour theme, not only the phone's setting (11 Dec 2026). */
function syncBar(): void {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (!bg) return;
  const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')];
  const one = metas[0] ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }));
  for (const m of metas.slice(1)) m.remove();
  one.removeAttribute('media');
  one.content = bg;
}
if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => syncBar());

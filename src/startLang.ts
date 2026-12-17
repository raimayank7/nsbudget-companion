/* The start screen in Hindi and Punjabi (owner 17 Dec 2026: "start screen only"). Once connected, the Companion is English like
   NSBudget. The texts are the English sentences of the start screen; startText.json holds their Hindi and Punjabi, translated with
   Gemini on the owner's account and checked (owner rule: all translations through Gemini). A sentence with no translation stays
   English, so a new English text never breaks the screen; add it to startText.json (scripts/start_text.py lists what is missing).
   The choice is kept only on this computer. */
import { useSyncExternalStore } from 'react';
import TEXT from './startText.json';

export type StartLang = 'en' | 'hi' | 'pa';
const KEY = 'nsbudget-pc-startlang';
const listeners = new Set<() => void>();
let lang: StartLang = (() => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'hi' || v === 'pa' ? v : 'en';
  } catch {
    return 'en';
  }
})();

export const startLang = (): StartLang => lang;
export function setStartLang(next: StartLang): void {
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* private window */ }
  listeners.forEach((f) => f());
}
export const useStartLang = (): StartLang => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, startLang);

const table = TEXT as unknown as Record<'hi' | 'pa', Record<string, string>>;

/* The text in this language. {name} and the like are filled from vars. Longer messages made of several sentences are looked up as a
   whole first, then sentence by sentence. */
export type T = (en: string, vars?: Record<string, string | number>) => string;
export function translator(l: StartLang): T {
  return (en, vars) => {
    let out = en;
    if (l !== 'en') {
      const t = table[l];
      out = t[en.trim()] ?? en.trim().split(/(?<=[.?!])\s+/).map((s) => t[s] ?? s).join(' ');
    }
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split('{' + k + '}').join(String(v));
    return out;
  };
}
export const english: T = translator('en');

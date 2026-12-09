/* Who helps you (owner 7 Dec 2026: "an optional assistant Nidhi like Gullu, chosen from Settings"): Gullu, the clay gullak, or
   Nidhi, a small figure in the style of Goddess Lakshmi. Kept on this device.
   Owner, same day: "the transition engine and actions are different for Gullu and Nidhi, but not how they work on information
   within NSBudget". So:
   - what the helper knows, notices, suggests and answers is ONE shared piece of code (Buddy.tsx with core/talk, ask, notice,
     habit, reportcard): the same for both;
   - how each one looks and moves is their own: Gullu.tsx + gulluLife.ts, Nidhi.tsx + nidhiLife.ts. Buddy asks for the same
     action names (hop, jingle, cheer...) and each engine performs them in its own way;
   - the few words that are personal (name, greeting, "pot" or "kalash", giggle lines, voice, hats) are in PERSONA below.
   Its own file, with nothing that needs a page, so the drawings can also be made outside a browser (tests). */
export type Helper = 'gullu' | 'nidhi';
const KEY = 'nsbudget-helper';
const EVENT = 'nsbudget-helper';
const read = (): string => { try { return globalThis.localStorage?.getItem(KEY) ?? ''; } catch { return ''; } };
export const helper = (): Helper => (read() === 'nidhi' ? 'nidhi' : 'gullu');
/* chosen by the person (owner 9 Dec 2026): until then the tab says Helper and its page asks who it should be. Choosing Nidhi
   in an older version counts as chosen. */
const PICKED = 'nsbudget-helper-picked';
export const picked = (): boolean => { try { return read() === 'nidhi' || globalThis.localStorage?.getItem(PICKED) === '1'; } catch { return true; } };

/* changing the helper tells every part of the page at once (the corner bubble is already on screen) */
export function setHelper(h: Helper): void {
  try { if (h === 'gullu') localStorage.removeItem(KEY); else localStorage.setItem(KEY, h); localStorage.setItem(PICKED, '1'); } catch { /* not kept, still works */ }
  globalThis.dispatchEvent?.(new Event(EVENT));
}
export function onHelper(cb: () => void): () => void {
  const other = (e: StorageEvent): void => { if (e.key === KEY || e.key === PICKED) cb(); };   /* chosen in another window of the app */
  addEventListener(EVENT, cb);
  addEventListener('storage', other);
  return () => { removeEventListener(EVENT, cb); removeEventListener('storage', other); };
}

/* only the personal words and manners differ */
export type Persona = {
  name: string; hello: string; pot: string; giggles: string[]; sneezes: boolean; hats: boolean; pitch: number;
  voice: { want: RegExp; avoid: RegExp }; guessIcon: string;
};
const HER = /swara|neerja|heera|kalpana|lekha|veena|female|woman|zira|aria|jenny|ava|emma/i;
const HIM = /prabhat|madhur|hemant|ravi|\bmale|david|guy|brian|andrew|mark/i;
export const PERSONA: Record<Helper, Persona> = {
  gullu: {
    name: 'Gullu', hello: 'Hello', pot: 'pot', sneezes: true, hats: true, pitch: 1.15, voice: { want: HIM, avoid: HER }, guessIcon: '🐷',
    giggles: ['Hehe! That tickles.', 'Hee hee! Stop it!', 'Ha ha! I am awake, I promise.'],
  },
  nidhi: {
    name: 'Nidhi', hello: 'Namaste', pot: 'kalash', sneezes: false, hats: false, pitch: 1.05, voice: { want: HER, avoid: HIM }, guessIcon: '🪷',
    giggles: ['Hehe! I am right here with you.', 'Smile! Your money is in good hands.', 'Hehe! Shall we look at your savings?'],
  },
};
export const persona = (): Persona => PERSONA[helper()];
export const helperName = (): string => persona().name;

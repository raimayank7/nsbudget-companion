/* The helper's chat (owner 9 Dec 2026: "a proper space for the helper"): what the helper said and what was asked, newest last,
   kept on this device only (not in backups), last 60. The Helper page shows it; the corner helper on Home adds to it. */
import type { Act } from './helperact';
/* act: something the helper offers to do, shown as a card; state: waiting for the tap, done, or not wanted */
export type Line = { at: string; who: 'me' | 'helper'; text: string; go?: [string, string]; title?: string; intro?: string; steps?: string[]; tip?: string; act?: Act; state?: 'wait' | 'done' | 'no' };
const KEY = 'nsbudget-helper-log';
const subs = new Set<() => void>();
let cache: Line[] | null = null;

export function readLog(): Line[] {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) || '[]') as Line[]; } catch { cache = []; }
  return cache;
}
export function addLine(l: Omit<Line, 'at'>): void {
  const list = readLog();
  const last = list.at(-1);
  /* said twice in a row only if it also leads to the same place: two saved cards say the same words but open different entries */
  if (last && last.who === l.who && last.text === l.text && last.go?.[0] === l.go?.[0] && !l.act) return;
  /* every line has its own time: a card is found by it, and the screen keeps each line by it */
  const at = new Date(Math.max(Date.now(), last ? Date.parse(last.at) + 1 : 0)).toISOString();
  cache = [...list, { ...l, at }].slice(-60);
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage full: the chat is not kept */ }
  subs.forEach((f) => f());
}
/* a card's state after the person tapped it (found by its time, which is unique enough within one chat) */
export function setLine(at: string, patch: Partial<Line>): void {
  cache = readLog().map((l) => (l.at === at ? { ...l, ...patch } : l));
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* not kept */ }
  subs.forEach((f) => f());
}
export function clearLog(): void {
  cache = [];
  try { localStorage.removeItem(KEY); } catch { /* fine */ }
  subs.forEach((f) => f());
}
export const onLog = (f: () => void): (() => void) => { subs.add(f); return () => subs.delete(f); };

/* The Helper page asks; the helper (Buddy.tsx, always running) answers with the same knowledge as the corner bubble. */
export const ASK = 'nsb-helper-ask';
export const ask = (text: string): void => { dispatchEvent(new CustomEvent(ASK, { detail: text })); };

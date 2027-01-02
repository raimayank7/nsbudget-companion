/* Days NSBudget was opened on this device (owner 11 Dec 2026: "opening NSBudget app should also count as streak").
   Only the date, kept on this device for two years; nothing is sent anywhere. noteOpen() runs when the app shows with a
   budget, and again when it comes back to the screen on a new day. */
import { addDays } from '../core/extras';

const KEY = 'nsbudget-open-days';
const day = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const openDays = (): string[] => { try { return (localStorage.getItem(KEY) ?? '').split('|').filter(Boolean); } catch { return []; } };

export function noteOpen(): void {
  const t = day(), from = addDays(t, -36500);
  const have = openDays();
  if (have.includes(t)) return;
  try { localStorage.setItem(KEY, [...have.filter((d) => d >= from), t].join('|')); } catch { /* not kept, the app still works */ }
}

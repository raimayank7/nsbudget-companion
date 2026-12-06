/* A small log of problems on this device (owner 6 Dec 2026): errors the app met, kept only here, last 40. The person can look at it and
   send it to Nivesh Sahayak on WhatsApp. It holds no budget: only the error text, the screen's address and the time. */
export type Trouble = { at: string; what: string; where: string; v: string };
const KEY = 'nsbudget-problems';
let version = '';
export function startProblemLog(v: string): void {
  version = v;
  addEventListener('error', (e) => note(e.message || String(e.error)));
  addEventListener('unhandledrejection', (e) => note(String((e.reason as Error)?.message ?? e.reason)));
}
export function note(what: string): void {
  try {
    const list = problems();
    list.push({ at: new Date().toISOString(), what: what.replace(/\d{4,}/g, '…').slice(0, 300), where: (location.hash.split('?')[0] ?? '').slice(0, 40), v: version });
    localStorage.setItem(KEY, JSON.stringify(list.slice(-40)));
  } catch { /* storage full or blocked: nothing to do */ }
}
export function problems(): Trouble[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as Trouble[]; } catch { return []; }
}
export function clearProblems(): void {
  try { localStorage.removeItem(KEY); } catch { /* fine */ }
}
export const problemText = (list: Trouble[]): string => ['NSBudget problem log', ...list.map((t) => `${t.at.slice(0, 16).replace('T', ' ')} v${t.v} ${t.where || '#/'}: ${t.what}`)].join(String.fromCharCode(10));

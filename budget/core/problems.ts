/* A small log of problems on this device (owner 6 Dec 2026): errors the app met, kept only here, last 40. The person can look at it and
   send it to Nivesh Sahayak on WhatsApp or by email. It holds no budget: only the error text, the screen's address and the time.
   Owner 9 Dec 2026: the helper mentions new problems (at most once a day, never sending anything by itself), so only real
   problems are kept: a dropped connection, a browser add-on's error and harmless browser warnings are left out. */
export type Trouble = { at: string; what: string; where: string; v: string };
const KEY = 'nsbudget-problems';
const TOLD = 'nsbudget-problems-told';
const QUIET = 'nsbudget-problems-quiet';
const SEEN = 'nsbudget-problems-seen';   /* {v, at}: the version running now and when it was first opened */
const KEEP_OLD_DAYS = 30;
export const DEV_WHATSAPP = '918054009300';
export const DEV_EMAIL = 'loveraimfd@gmail.com';
let version = '';

/* not NSBudget's own fault, or nothing anyone can fix */
const NOISE = [/failed to fetch/i, /load failed/i, /networkerror/i, /network request failed/i, /the internet connection/i, /resizeobserver loop/i,
  /^script error\.?$/i, /extension:\/\//i, /chrome-extension|moz-extension|safari-extension/i, /aborterror|the (operation|user) (was )?abort/i,
  /^undefined$|^null$/i, /importing a module script failed|failed to fetch dynamically imported module/i];
export const isNoise = (what: string): boolean => !what.trim() || NOISE.some((re) => re.test(what));

/* Owner 12 Dec 2026: a problem may be fixed by an update, but the device cannot know that. So after an update, problems noted by an
   older version step aside: they are not mentioned or sent, are shown apart as "may already be fixed", and go 30 days after the
   update. If the same thing happens again in the new version, it is noted as a new problem. */
export function setProblemVersion(v: string, now = new Date()): void {
  version = v;
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN) || '{}') as { v?: string; at?: string };
    if (seen.v !== v) localStorage.setItem(SEEN, JSON.stringify({ v, at: now.toISOString() }));
  } catch { /* fine */ }
  tidyOld(now);
}
const isOld = (t: Trouble): boolean => !!version && !!t.v && t.v !== version;
function tidyOld(now = new Date()): void {
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN) || '{}') as { at?: string };
    if (!seen.at || now.getTime() - Date.parse(seen.at) < KEEP_OLD_DAYS * 86400000) return;
    const all = problems(), keep = all.filter((t) => !isOld(t));
    if (keep.length !== all.length) { if (keep.length) localStorage.setItem(KEY, JSON.stringify(keep)); else localStorage.removeItem(KEY); }
  } catch { /* fine */ }
}
/* problems of the version running now (the ones worth sending), and those of older versions */
export const currentProblems = (): Trouble[] => problems().filter((t) => !isOld(t));
export const olderProblems = (): Trouble[] => problems().filter(isOld);
export function clearOlderProblems(): void {
  try { const keep = currentProblems(); if (keep.length) localStorage.setItem(KEY, JSON.stringify(keep)); else localStorage.removeItem(KEY); } catch { /* fine */ }
}

export function startProblemLog(v: string): void {
  setProblemVersion(v);
  addEventListener('error', (e) => { if (!/extension:\/\//.test(e.filename ?? '')) note(e.message || String(e.error)); });
  addEventListener('unhandledrejection', (e) => note(String((e.reason as Error)?.message ?? e.reason)));
}
export function note(what: string): void {
  if (isNoise(what)) return;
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
  try { localStorage.removeItem(KEY); localStorage.removeItem(TOLD); } catch { /* fine */ }
}
export const problemText = (list: Trouble[]): string => ['NSBudget problem log', ...list.map((t) => `${t.at.slice(0, 16).replace('T', ' ')} v${t.v} ${t.where || '#/'}: ${t.what}`)].join(String.fromCharCode(10));

/* ---- the helper mentions new problems ---- */
const get = (k: string): string => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const put = (k: string, v: string): void => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* fine */ } };
/* problems newer than the last time the helper mentioned them (or the person sent them) */
export const newProblems = (): Trouble[] => { const told = get(TOLD); return currentProblems().filter((t) => t.at > told); };
export const markTold = (): void => put(TOLD, new Date().toISOString());
export const askAboutProblems = (): boolean => get(QUIET) !== '1';
export const setAskAboutProblems = (on: boolean): void => put(QUIET, on ? '' : '1');
/* at most once a day, and only for new problems */
export function shouldMention(now = new Date()): boolean {
  if (!askAboutProblems() || !newProblems().length) return false;
  const told = get(TOLD);
  return !told || now.getTime() - Date.parse(told) > 20 * 3600 * 1000;
}

/* the message, with the version and the newest 15 lines; the person sees it before sending */
export function reportText(list = currentProblems()): string {
  return ['Hello, NSBudget had a problem on my device. Here are the details from its problem log (no budget data):', '', problemText(list.slice(-15))].join('\n');
}
export const whatsappLink = (text: string): string => `https://wa.me/${DEV_WHATSAPP}?text=${encodeURIComponent(text)}`;
export const emailLink = (text: string, v = version): string => `mailto:${DEV_EMAIL}?subject=${encodeURIComponent(`NSBudget problem report (version ${v})`)}&body=${encodeURIComponent(text)}`;

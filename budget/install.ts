/* Budget screens open only from the installed app. This controls how the app opens. It is not a security lock. */
type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

export function isInstalled(): boolean {
  const modes = ['standalone', 'window-controls-overlay', 'minimal-ui'];
  return modes.some((m) => matchMedia(`(display-mode: ${m})`).matches) || (navigator as { standalone?: boolean }).standalone === true;
}

/* Some browsers cannot install web apps at all (DuckDuckGo makes only a home-screen shortcut that opens a tab, and it reports itself
   as Chrome, so it cannot be told apart). There the person may choose to use NSBudget in the tab (owner 11 Dec 2026); a lasting
   note then says that clearing the browser's data deletes the budget too. Kept on this device only. */
const IN_TAB = 'nsbudget-intab';
export const tabOnly = (): boolean => { try { return localStorage.getItem(IN_TAB) === '1'; } catch { return false; } };
export function runInTab(): void { localStorage.setItem(IN_TAB, '1'); location.reload(); }

let saved: InstallPrompt | null = null;
const listeners = new Set<() => void>();

export function watchInstall(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    saved = e as InstallPrompt;
    listeners.forEach((f) => f());
  });
  addEventListener('appinstalled', () => {
    saved = null;
    listeners.forEach((f) => f());
  });
}

export const canInstall = (): boolean => saved !== null;
export function onInstall(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export async function install(): Promise<boolean> {
  const p = saved;
  if (!p) return false;
  saved = null;
  listeners.forEach((f) => f());
  await p.prompt();
  return (await p.userChoice).outcome === 'accepted';
}

export type Place = 'ios' | 'android' | 'desktop' | 'inside';
export function whichPlace(): Place {
  const ua = navigator.userAgent;
  if (/FBAN|FBAV|Instagram|Line\/|WhatsApp|; wv\)/i.test(ua)) return 'inside';
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(ua) ? 'android' : 'desktop';
}

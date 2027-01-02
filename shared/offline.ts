/* Saves the app's files for offline use. An update waits until the person chooses to use it. */
export type OfflineState = { ready: boolean; version: string; update: boolean; problem: string };

let state: OfflineState = { ready: false, version: '', update: false, problem: '' };
const listeners = new Set<() => void>();
let waiting: ServiceWorker | null = null;
let reload = false;

function set(next: Partial<OfflineState>): void {
  state = { ...state, ...next };
  listeners.forEach((f) => f());
}

/* Why the app files could not be saved, in plain words, with the next step and what still works (review 17 Dec 2026: the old
   message only said "check the internet"). The likely causes, checked in order: no internet, the phone or computer is out of
   space, a private window (it gets very little room, or none), then anything else. */
const STILL = 'NSBudget still works while this page stays open.';
const NO_WORKER = `This browser cannot keep NSBudget for use without the internet. A private window is the usual reason: open NSBudget in a normal window. ${STILL}`;
export async function whyNot(err?: unknown): Promise<string> {
  const name = (err as { name?: string } | undefined)?.name ?? '';
  if (!navigator.onLine) return `The app files could not be saved because there is no internet connection. Connect to the internet and open NSBudget again. ${STILL}`;
  let quota = 0;
  let used = 0;
  try {
    const est = await navigator.storage?.estimate?.();
    quota = est?.quota ?? 0;
    used = est?.usage ?? 0;
  } catch { /* some browsers do not tell */ }
  const free = quota - used;
  if (name === 'QuotaExceededError' || (quota > 0 && free < 80 * 1024 * 1024 && quota >= 400 * 1024 * 1024))
    return `The app files could not be saved because this device is almost out of space. Free some space (delete old photos, videos or apps), then open NSBudget again. ${STILL}`;
  if (name === 'SecurityError' || (quota > 0 && quota < 400 * 1024 * 1024))
    return `The app files could not be saved: the browser gives NSBudget very little room. This happens in a private window, or when the device is low on space. Open NSBudget in a normal window, or free some space, then open it again. ${STILL}`;
  return `The app files could not be saved for use without the internet. Check that the internet works, then open NSBudget again. ${STILL}`;
}

export const offlineState = (): OfflineState => state;
export function onOffline(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/* "Ready" is shown only after the saved files have been read back and their hashes match. */
function check(worker: ServiceWorker): Promise<{ ready: boolean; version: string }> {
  return new Promise((ok) => {
    const c = new MessageChannel();
    const timer = setTimeout(() => ok({ ready: false, version: '' }), 15000);
    c.port1.onmessage = (e: MessageEvent<{ ready: boolean; version: string }>) => {
      clearTimeout(timer);
      ok(e.data);
    };
    worker.postMessage('check', [c.port2]);
  });
}

export async function startOffline(): Promise<void> {
  if (!('serviceWorker' in navigator)) return set({ problem: NO_WORKER });
  if (import.meta.env.DEV) return;
  try {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reload) location.reload();
    });
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
    const seen = (w: ServiceWorker | null): void => {
      if (!w) return;
      const look = (): void => {
        if (w.state === 'installed' && reg.active && reg.active !== w) {
          waiting = w;
          set({ update: true });
        }
        if (w.state === 'activated') void check(w).then((r) => set(r));
        if (w.state === 'redundant' && !reg.active) void whyNot().then((problem) => set({ problem }));
      };
      w.addEventListener('statechange', look);
      look();
    };
    seen(reg.waiting);
    seen(reg.installing);
    /* listened for before the saved files are read back, which can take a while: an update may start meanwhile */
    reg.addEventListener('updatefound', () => seen(reg.installing));
    if (reg.active) set(await check(reg.active));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
    });
  } catch (e) {
    set({ problem: await whyNot(e) });
  }
}

export function useUpdate(): void {
  reload = true;
  /* another window may have applied it already: then no further change of worker will come, so load the new files now */
  if (waiting && waiting.state !== 'installed') return location.reload();
  waiting?.postMessage('use-update');
}

/* "Check for updates" in About (owner 13 Dec 2026): ask the website now instead of waiting for the next visit. Only the
   app's own sw.js is fetched; nothing about the budget is sent. */
export type CheckResult = 'new' | 'none' | 'offline' | 'error';
export async function checkForUpdate(): Promise<CheckResult> {
  if (state.update) return 'new';
  if (!navigator.onLine) return 'offline';
  if (!('serviceWorker' in navigator)) return 'error';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return 'error';
    await reg.update();
    const busy = reg.installing;
    if (!busy && reg.waiting && reg.active) {
      waiting = reg.waiting;
      set({ update: true });
    }
    if (!busy) return state.update ? 'new' : 'none';
    /* a new version is downloading: wait until it is ready (or gives up) */
    return await new Promise<CheckResult>((ok) => {
      const timer = setTimeout(() => ok(state.update ? 'new' : 'error'), 60000);
      const look = (): void => {
        if (busy.state === 'installed' || state.update) { clearTimeout(timer); ok('new'); }
        else if (busy.state === 'redundant') { clearTimeout(timer); ok('error'); }
      };
      busy.addEventListener('statechange', look);
      look();
    });
  } catch {
    return navigator.onLine ? 'error' : 'offline';
  }
}

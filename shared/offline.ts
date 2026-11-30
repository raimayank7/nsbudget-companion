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
  if (!('serviceWorker' in navigator)) return set({ problem: 'This browser cannot save the app for offline use.' });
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
        if (w.state === 'redundant' && !reg.active) set({ problem: 'The app files could not be saved for offline use. Check the internet and open the app again.' });
      };
      w.addEventListener('statechange', look);
      look();
    };
    seen(reg.waiting);
    seen(reg.installing);
    if (reg.active) set(await check(reg.active));
    reg.addEventListener('updatefound', () => seen(reg.installing));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
    });
  } catch {
    set({ problem: 'The app files could not be saved for offline use. Check the internet and open the app again.' });
  }
}

export function useUpdate(): void {
  reload = true;
  waiting?.postMessage('use-update');
}

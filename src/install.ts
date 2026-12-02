/* The browser's own install prompt, so the Companion can have an Install button. */
type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

export function isInstalled(): boolean {
  const modes = ['standalone', 'window-controls-overlay', 'minimal-ui'];
  return modes.some((m) => matchMedia(`(display-mode: ${m})`).matches) || (navigator as { standalone?: boolean }).standalone === true;
}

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


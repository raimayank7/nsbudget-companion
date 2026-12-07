/* Other websites must never show NSBudget or the Companion inside their own pages (owner 7 Dec 2026: "don't let any other app
   breach securities within the app"). A hidden frame on another site could trick taps (clickjacking). GitHub Pages cannot send the
   frame-ancestors header and a meta tag cannot carry it, so the apps check for themselves:
   - NSBudget runs only on its own, or inside a page of its own address (no other site).
   - The Companion runs on its own, or inside NSBudget, which proves itself with a message from NSBudget's own address.
   Local test copies on this computer (localhost) are allowed to frame each other. */
export const BUDGET_ORIGIN = 'https://budget.niveshsahayak.in';
const local = (o: string): boolean => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);

/* true when another site (a different address) holds this page in a frame */
export function framedByOtherSite(): boolean {
  if (window.top === window.self) return false;
  try {
    return window.top!.location.origin !== location.origin;
  } catch {
    return true;
  }
}

/* Inside a frame, the Companion waits for NSBudget's hello. Resolves with NSBudget's address, or null if no proper hello comes. */
export function waitForHost(ms = 5000): Promise<string | null> {
  return new Promise((done) => {
    const hear = (e: MessageEvent): void => {
      if (e.source !== window.parent || (e.data as { nsb?: string } | null)?.nsb !== 'host') return;
      if (e.origin !== BUDGET_ORIGIN && !(local(e.origin) && local(location.origin))) return;
      clearTimeout(t);
      removeEventListener('message', hear);
      done(e.origin);
    };
    const t = setTimeout(() => { removeEventListener('message', hear); done(null); }, ms);
    addEventListener('message', hear);
  });
}

/* NSBudget says hello to the Companion in its frame, a few times in case the Companion is still starting. */
export function helloCompanion(frame: HTMLIFrameElement, origin: string): () => void {
  const say = (): void => frame.contentWindow?.postMessage({ nsb: 'host' }, origin);
  const timers = [0, 400, 1200, 2500].map((ms) => setTimeout(say, ms));
  return () => timers.forEach(clearTimeout);
}

/* What a page shows instead of itself when another site holds it. Plain page parts only: nothing of the budget is opened. */
export function showBlocked(name: string): void {
  const main = document.createElement('main');
  main.className = 'lock';
  main.dataset.blocked = '';
  const h = document.createElement('h1');
  h.textContent = name + ' opens only on its own';
  const p = document.createElement('p');
  p.textContent = 'For your safety, ' + name + ' does not work inside other websites or apps. Open it directly from its own address or your installed app.';
  const a = document.createElement('a');
  a.className = 'button main';
  a.href = location.href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = 'Open ' + name;
  main.append(h, p, a);
  const root = document.getElementById('app') ?? document.body;
  root.replaceChildren(main);
}

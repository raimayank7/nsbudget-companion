/* One app for both (owner, 2 Dec 2026): on a computer, NSBudget can show the Companion instead of a budget of its own.
   The Companion still runs from its own address in a frame, so its saved copy and waiting changes stay apart from any budget
   on this computer, exactly as when it is opened by itself. The budget on this computer, if there is one, is only hidden. */
import { helloCompanion } from '../../shared/frame';
import { useEffect } from 'react';

const KEY = 'nsbudget-mode';
const LIVE = 'https://pc.niveshsahayak.in/';

/* Tests can point NSBudget at a local Companion. The live site always uses the real one. */
export const pcUrl = (): string => (location.hostname === 'budget.niveshsahayak.in' ? LIVE : localStorage.getItem('nsbudget-pc-url') || LIVE);

export function isPcMode(): boolean {
  try {
    return localStorage.getItem(KEY) === 'pc';
  } catch {
    return false;
  }
}

export function setPcMode(on: boolean): void {
  if (on) localStorage.setItem(KEY, 'pc');
  else localStorage.removeItem(KEY);
  location.replace(location.pathname + '#/');
  location.reload();
}

/* a mouse alone is not enough: Firefox on Android says its pointer is fine (seen on the test phone, 11 Dec 2026), so phones and
   tablets are also told apart by what the browser says it runs on */
export const onComputer = (): boolean => matchMedia('(pointer: fine)').matches && !/Android|iPhone|iPad|iPod/.test(navigator.userAgent)
  && !(navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

export function CompanionFrame() {
  const url = pcUrl();
  useEffect(() => {
    document.title = 'NSBudget Companion';
    const leave = (e: MessageEvent): void => {
      const frame = document.querySelector<HTMLIFrameElement>('iframe.pc-frame');
      if (e.origin !== new URL(url).origin || e.source !== frame?.contentWindow) return;
      if ((e.data as { nsb?: string })?.nsb === 'leave') setPcMode(false);
    };
    addEventListener('message', leave);
    /* the Companion opens only after NSBudget proves, from its own address, that it is the page around it */
    const frame = document.querySelector<HTMLIFrameElement>('iframe.pc-frame');
    let stop = (): void => undefined;
    const loaded = (): void => { stop(); if (frame) stop = helloCompanion(frame, new URL(url).origin); };
    frame?.addEventListener('load', loaded);
    return () => { removeEventListener('message', leave); frame?.removeEventListener('load', loaded); stop(); };
  }, [url]);
  return (
    <div className="pc-mode">
      <div className="titlebar" aria-hidden="true"><img src="./brand/mark-dark.webp" alt="" width="28" height="20" /><span>NSBudget</span><span className="tb-page">Companion</span></div>
      <iframe className="pc-frame" src={url} title="NSBudget Companion" allow="camera; clipboard-write" />
    </div>
  );
}

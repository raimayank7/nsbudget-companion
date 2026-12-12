/* The privacy policy, terms of use, disclaimer and open-source licences, shown inside the app instead of a browser tab.
   They are the same files as the website pages (scripts/make_legal.py), so there is only one text to keep true.
   NSBudget lives in /app/, so its pages are one folder up. The Companion keeps its own copies next to it. */
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HelpCentre, shotUrl, splitParts, type Part } from './HelpCentre';

export const LEGAL: Record<string, string> = { help: 'Help', 'whats-new': "What's new", 'keyboard-shortcuts': 'Keyboard shortcuts', 'privacy-policy': 'Privacy policy', 'terms-of-use': 'Terms of use', disclaimer: 'Disclaimer', licences: 'Open-source licences' };
const base = (): string => (location.pathname.includes('/app/') ? '../' : './');

/* Links that open the pages inside the app. Inside the app's own screens they change the address. Elsewhere, pass show. */
export function LegalLinks({ show }: { show?: (id: string) => void }) {
  return (
    <ul className="rows menu legal">{Object.entries(LEGAL).map(([id, name]) => <li key={id}><a className="item" href={'#/legal/' + id} onClick={show ? (e) => {
      e.preventDefault();
      show(id);
    } : undefined}><span className="text"><strong>{name}</strong></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>)}</ul>
  );
}

type Got = { html: string } | { text: string } | { parts: Part[] } | { failed: true };

/* Each page is read once and kept while the app is open, so it opens at once the next time (owner, 12 Dec 2026: Help took a
   moment, and the list of pages showed first). Help is also read quietly soon after the app starts (preloadLegal). A page that
   is kept is shown at once and checked for a newer copy in the background. */
const kept = new Map<string, Got>();
const reading = new Map<string, Promise<Got>>();

function read(id: string): Promise<Got> {
  const busy = reading.get(id);
  if (busy) return busy;
  const url = id === 'licences' ? './licences.txt' : `${base()}${id}/`;
  const p = fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then((t): Got => {
    if (id === 'licences') return { text: t };
    /* the website's own <style> and <script> are taken out of the text before it is read: some browsers report the app's
       style rules refusing them even while the page is only being read (Office PC test, 11 Dec 2026) */
    const main = new DOMParser().parseFromString(t.replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, ''), 'text/html').querySelector('main');
    if (!main) throw new Error('No page');
    main.querySelector('nav.legal')?.remove();
    main.querySelector('h1')?.remove();
    for (const a of main.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href')!;
      const slug = /^\.\.\/([a-z-]+)\/$/.exec(href)?.[1];
      if (slug && LEGAL[slug]) a.setAttribute('href', '#/legal/' + slug);
      /* a link to a part of the same page (Help's contents) opens that part inside the app */
      else if (href.startsWith('#')) a.setAttribute('href', `#/legal/${id}?part=${href.slice(1)}`);
      else if (href.endsWith('licences.txt')) a.setAttribute('href', '#/legal/licences');
      else {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noreferrer');
      }
    }
    for (const s of main.querySelectorAll('script, style')) s.remove();
    /* pictures: only Help's own screenshots stay, loaded from this app (NSBudget: ../app/help-shots/, the Companion: its own copy) */
    for (const im of main.querySelectorAll('img')) {
      const name = /\/app\/help-shots\/([a-z0-9-]+\.webp)$/.exec(im.getAttribute('src') ?? '')?.[1];
      if (name) im.setAttribute('src', shotUrl(name)); else im.remove();
    }
    /* Help is shown as a help centre: topics first, one topic at a time (11 Dec 2026) */
    if (id === 'help') { main.querySelector('nav.toc')?.remove(); main.querySelector('.lead')?.remove(); main.querySelector('.date')?.remove(); return { parts: splitParts(main) }; }
    return { html: main.innerHTML };
  }).then((g) => { kept.set(id, g); return g; }).finally(() => reading.delete(id));
  reading.set(id, p);
  return p;
}

/* Reads a page ahead, quietly, when the phone is not busy. Nothing shows if it fails. */
export function preloadLegal(id = 'help'): void {
  if (kept.has(id)) return;
  const go = (): void => void read(id).catch(() => undefined);
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 8000 }); else setTimeout(go, 3000);
}

export function LegalPage({ id, back }: { id: string; back?: () => void }) {
  const [got, setGot] = useState<Got | null>(() => kept.get(id) ?? null);
  useEffect(() => {
    let on = true;
    setGot(kept.get(id) ?? null);
    read(id).then((g) => on && setGot(g)).catch(() => on && !kept.has(id) && setGot({ failed: true }));
    return () => {
      on = false;
    };
  }, [id]);
  /* #/legal/help?part=backup opens Help at that part (the helper's "Read more", 9 Dec 2026) */
  useEffect(() => {
    if (!got || !('html' in got)) return;
    const part = new URLSearchParams(location.hash.split('?')[1] ?? '').get('part');
    const el = part ? document.getElementById(part) : null;
    if (el) { el.scrollIntoView({ block: 'start' }); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }
  }, [got]);
  const onLink = back ? (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    const slug = a?.getAttribute('href')?.match(/^#\/legal\/([a-z-]+)$/)?.[1];
    if (!slug) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('nsb-legal', { detail: slug }));
  } : undefined;
  const name = LEGAL[id] ?? 'Page not found';
  return (
    <div className="legal-page">
      {back ? <button type="button" className="plain back" onClick={back}><ArrowLeft size={18} aria-hidden="true" /> Back</button> : null}
      <h1 tabIndex={-1}>{name}</h1>
      {!LEGAL[id] ? <p>This page does not exist.</p>
        : !got ? <div className="legal-wait" role="status" aria-label="Opening"><span /><span /><span /><span /></div>
        : 'failed' in got ? <p>This page could not be opened. It needs the internet the first time. Check your connection and try again.</p>
        : 'text' in got ? <pre className="licences">{got.text}</pre>
        : 'parts' in got ? <HelpCentre parts={got.parts} inPlace={!!back} onLink={onLink} />
        : <div className="legal-text" onClick={onLink} dangerouslySetInnerHTML={{ __html: got.html }} />}
    </div>
  );
}

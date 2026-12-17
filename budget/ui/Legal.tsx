/* The privacy policy, terms of use, disclaimer and open-source licences, shown inside the app instead of a browser tab.
   They are the same files as the website pages (scripts/make_legal.py), so there is only one text to keep true.
   NSBudget lives in /app/, so its pages are one folder up. The Companion keeps its own copies next to it. */
import { ArrowLeft, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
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

/* one part of the open-source licences page (written by scripts/offline.ts as licences.json) */
type Lic = { name: string; kind: string; use: string; version: string; licence: string; url: string; text: string };
type Got = { html: string } | { text: string } | { libs: Lic[] } | { parts: Part[] } | { failed: true };

/* Each page is read once and kept while the app is open, so it opens at once the next time (owner, 12 Dec 2026: Help took a
   moment, and the list of pages showed first). Help is also read quietly soon after the app starts (preloadLegal). A page that
   is kept is shown at once and checked for a newer copy in the background. */
const kept = new Map<string, Got>();
const reading = new Map<string, Promise<Got>>();

function read(id: string): Promise<Got> {
  const busy = reading.get(id);
  if (busy) return busy;
  const url = id === 'licences' ? './licences.json' : `${base()}${id}/`;
  const p = fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then((t): Got => {
    if (id === 'licences') return { libs: JSON.parse(t) as Lic[] };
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
        : 'libs' in got ? <Licences libs={got.libs} />
        : 'text' in got ? <pre className="licences">{got.text}</pre>
        : 'parts' in got ? <HelpCentre parts={got.parts} inPlace={!!back} onLink={onLink} />
        : <div className="legal-text" onClick={onLink} dangerouslySetInnerHTML={{ __html: got.html }} />}
    </div>
  );
}

/* The open-source licences page (owner 13 Dec 2026: "should be written properly"): what each part does, its licence and website;
   the full licence text, which every one of them asks to be passed on, opens under each. */
/* Organised by what each part does for the person, not by kind of file (owner 17 Dec 2026: "Organize the License page"); A to Z
   inside each group. A part not listed here goes by its kind. */
const GROUPS: [string, string][] = [['app', 'How the app works'], ['files', 'Reading files, photos and QR codes'], ['look', 'Fonts'], ['logos', 'Logos']];
const GROUP_OF: Record<string, string> = {
  react: 'app', 'react-dom': 'app', scheduler: 'app', dexie: 'app', 'fake-indexeddb': 'app', 'lucide-react': 'app',
  qr: 'files', hucre: 'files', 'pdfjs-dist': 'files', 'tesseract.js': 'files', 'tesseract.js-core': 'files', 'Tesseract English data': 'files',
  'FinAssets logos': 'logos', 'Simple Icons': 'logos',
};
const groupOf = (l: Lic): string => GROUP_OF[l.name] ?? (l.kind === 'font' ? 'look' : l.kind === 'data' ? 'logos' : 'app');
/* what the licence names mean, in plain words (only those on the page are shown) */
const MEANS: [RegExp, string, string][] = [
  [/^MIT$/, 'MIT', 'Free to use and share. We keep the makers’ copyright notice with it.'],
  [/^ISC$/, 'ISC', 'The same as MIT, in shorter words.'],
  [/^Apache-2\.0$/, 'Apache-2.0', 'Free to use and share. We keep the makers’ notices with it, and the makers also promise not to make patent claims against users.'],
  [/^MIT OR Apache-2\.0$/, 'MIT OR Apache-2.0', 'The makers let us choose either of the two licences above.'],
  [/^OFL-1\.1$/, 'OFL-1.1', 'The font licence: free to use in apps and to share, but the font may not be sold on its own.'],
  [/^CC0$/, 'CC0', 'No rights kept: anyone may use it for anything.'],
];
function Licences({ libs }: { libs: Lic[] }) {
  const sorted = [...libs].sort((x, y) => x.name.localeCompare(y.name, 'en', { sensitivity: 'base' }));
  const names = [...new Set(libs.map((l) => l.licence))];
  const means = MEANS.filter(([re]) => names.some((n) => re.test(n)));
  return (
    <div className="lic">
      <p className="lic-intro">NSBudget is built with free, open-source work by other people. Thank you to everyone who makes it.</p>
      <p className="lic-sum" data-lic-count={libs.length}><strong>{libs.length} parts by other people</strong>, all free to use. Their licences ask that we name them and pass on the licence text: tap a part to read it.</p>
      {means.length ? <details className="lic-means"><summary>What the licence names mean <ChevronDown size={16} aria-hidden="true" className="go" /></summary>
        <dl>{means.map(([, n, say]) => <div key={n}><dt><span className="lic-tag">{n}</span></dt><dd>{say}</dd></div>)}</dl>
        <p className="soft">The full licence text under each part is what counts.</p></details> : null}
      {GROUPS.map(([k, title]) => {
        const list = sorted.filter((l) => groupOf(l) === k);
        return list.length ? (
          <section key={k} aria-labelledby={'lic-' + k} data-lic-group={k}>
            <h2 id={'lic-' + k}>{title} <span className="lic-n">{list.length}</span></h2>
            <ul className="lic-list">
              {list.map((l) => (
                <li key={l.name}>
                  <details>
                    <summary>
                      <span className="lic-head"><b>{l.name}</b>{l.version ? <span className="lic-ver">{l.version}</span> : null}</span>
                      <span className="lic-tag">{l.licence}</span>
                      {l.use ? <span className="lic-use">{l.use}</span> : null}
                      <ChevronDown size={18} aria-hidden="true" className="go" />
                    </summary>
                    {l.url ? <a className="lic-link" href={l.url} target="_blank" rel="noreferrer">{l.url.replace(/^https?:\/\//, '')} <ExternalLink size={14} aria-hidden="true" /></a> : null}
                    <pre className="licences">{l.text}</pre>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}

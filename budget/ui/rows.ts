/* Groups of choice buttons (Entries filters, Reports "Show by", "6 months / 1 year..."), laid out like an app
   (owner 11 Dec 2026: rows looked uneven). Each group gets equal columns: all buttons in one row when they fit,
   otherwise the fewest even rows (4 as 2 + 2, 5 as 3 + 2, 3 as one under the other), never a lone button.
   The last row's buttons share the width, so both edges always line up. Works for any text size. */
/* no :has() here: a browser without it threw, and the whole app showed "Something went wrong" */
const GROUPS = '.chips, .seg';
const groups = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(GROUPS)]
  .filter((g) => g.matches('.seg') || !!g.querySelector(':scope > label > input[type=radio]'));
const GAP = 6;
const seen = new WeakSet<Element>();

function fit(group: HTMLElement): void {
  const items = [...group.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.tagName !== 'LEGEND' && !c.hidden);
  const width = group.clientWidth;
  if (!items.length || !width) return;
  /* the widest button at its natural size decides how many fit side by side. It is measured on an invisible copy
     taken out of the page's flow, so the screen never moves (moving it broke Back returning to the same place). */
  const probe = group.cloneNode(true) as HTMLElement;
  probe.dataset.measure = '';
  probe.dataset.rows = '';
  probe.removeAttribute('id');
  probe.setAttribute('aria-hidden', 'true');
  probe.inert = true;
  Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', pointerEvents: 'none', left: '0', top: '0', width: width + 'px', contain: 'layout style' });
  for (const i of probe.querySelectorAll('input')) { i.name = ''; i.removeAttribute('id'); }
  group.parentElement!.append(probe);
  const widest = Math.max(...[...probe.children].filter((c) => c.tagName !== 'LEGEND').map((c) => c.getBoundingClientRect().width));
  probe.remove();
  const n = items.length;
  let cols = 1;
  for (let c = n; c >= 1; c--) if (widest * c + GAP * (c - 1) <= width + 0.5) { cols = c; break; }
  /* the same number of rows, with the buttons spread as evenly as possible */
  cols = Math.ceil(n / Math.ceil(n / cols));
  if (group.style.getPropertyValue('--cols') !== String(cols)) group.style.setProperty('--cols', String(cols));
  group.dataset.rows = '';
}

const resize = typeof ResizeObserver === 'function' ? new ResizeObserver((all) => { for (const e of all) fit(e.target as HTMLElement); }) : null;

function scan(): void {
  for (const g of groups()) {
    if (seen.has(g)) continue;
    seen.add(g);
    fit(g);
    resize?.observe(g);
  }
}

/* Groups appear as screens open; text size or fonts loading later change the widths. */
export function startRows(): void {
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  const all = (): void => { for (const g of groups()) fit(g); };
  void document.fonts?.ready.then(all);
  /* the text size and font choices in Settings change the buttons, not the width of their group */
  new MutationObserver(all).observe(document.documentElement, { attributes: true, attributeFilter: ['data-size', 'data-font', 'style', 'class'] });
}

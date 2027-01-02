/* Office-style key letters. Press and release Alt to show a letter on every button and menu item on the screen, then type the
   letter to use it. Hold Alt and press a menu letter (Alt+H for Home) to go there straight away. Esc, a click or scrolling hides them.
   Works in NSBudget and the Companion, on whatever is on top: an open list or question first, else the menu and the page. */

/* Menu letters never change, so people can learn them. */
export const MENU_KEYS: Record<string, string> = {
  '#/': 'H', '#/entries': 'E', '#/accounts': 'A', '#/reports': 'R', '#/calendar': 'C', '#/budgets': 'B', '#/bills': 'L', '#/goals': 'G', '#/debts': 'D',
  '#/categories': 'T', '#/names': 'P', '#/backup': 'K', '#/companion': 'M', '#/connection': 'O', '#/history': 'Y', '#/import': 'U', '#/summary': 'S', '#/recurring': 'W', '#/planning': 'J', '#/streak': 'V', '#/trash': 'X', '#/offers': 'Z', '#/ahead': 'F', '#/settings': 'I', '#/more': 'Q', '#/new': 'N',
};

type Tip = { el: HTMLElement; code: string; box: HTMLElement };
let tips: Tip[] = [];
let typed = '';
let layer: HTMLElement | null = null;

const shown = (el: HTMLElement): boolean => {
  if (el.checkVisibility ? !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : el.offsetParent === null) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
};
const usable = (el: HTMLElement): boolean => !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true' && !el.closest('[inert],[hidden]');

function targets(): HTMLElement[] {
  const top = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].pop();
  const root: ParentNode = top ?? document;
  const pick = 'a[href], button, [role=tab], label:has(> input[type=radio]), label:has(> input[type=checkbox]), select, input:not([type=hidden]):not([type=radio]):not([type=checkbox]), textarea, summary';
  const all = [...root.querySelectorAll<HTMLElement>(pick)].filter((el) => shown(el) && usable(el) && !el.closest('.keytips') && !el.matches('.skip, .sr, .brand'));
  /* On a phone the menu at the bottom is used; on a computer the side menu. */
  return all.filter((el, i) => all.indexOf(el) === i);
}

const label = (el: HTMLElement): string => (el.getAttribute('aria-label') || el.textContent || (el as HTMLInputElement).labels?.[0]?.textContent || (el as HTMLInputElement).placeholder || '').trim().toUpperCase();

function assign(list: HTMLElement[]): Map<HTMLElement, string> {
  const out = new Map<HTMLElement, string>();
  const used = new Set<string>();
  for (const el of list) {
    const k = MENU_KEYS[el.getAttribute('href') ?? ''];
    if (k && el.closest('.side, .bottom, .side-nav') && !used.has(k)) {
      out.set(el, k);
      used.add(k);
    }
  }
  /* Other buttons get the first free letter of their name, then any free letter, then two letters. When two letters are
     needed, their first letter is kept free, so no code is the start of another and every one can be typed. */
  const free = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const prefix = list.length > 26 ? [...free].reverse().find((c) => !used.has(c)) ?? 'Z' : '';
  if (prefix) used.add(prefix);
  const rest: HTMLElement[] = [];
  for (const el of list) {
    if (out.has(el)) continue;
    const words = label(el).replace(/[^A-Z0-9 ]/g, ' ');
    const want = [...words.replace(/ /g, '')].find((c) => /[A-Z]/.test(c) && !used.has(c) && free.includes(c)) ?? free.find((c) => !used.has(c));
    if (want) {
      out.set(el, want);
      used.add(want);
      continue;
    }
    rest.push(el);
  }
  rest.forEach((el, i) => out.set(el, (prefix || 'Z') + (rest.length <= 26 ? free[i]! : String(i + 1).padStart(2, '0'))));
  return out;
}

export function hideTips(): void {
  layer?.remove();
  layer = null;
  tips = [];
  typed = '';
  document.documentElement.removeAttribute('data-keytips');
}

function showTips(): void {
  hideTips();
  const list = targets();
  if (!list.length) return;
  layer = document.createElement('div');
  layer.className = 'keytips';
  layer.setAttribute('aria-hidden', 'true');
  const host = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].pop() ?? document.body;
  for (const [el, code] of assign(list)) {
    const r = el.getBoundingClientRect();
    const box = document.createElement('span');
    box.className = 'keytip';
    box.textContent = code;
    box.style.left = `${Math.max(2, Math.min(innerWidth - 30, r.left + Math.min(10, r.width / 4)))}px`;
    box.style.top = `${Math.max(2, Math.min(innerHeight - 24, r.top + r.height - 12))}px`;
    layer.append(box);
    tips.push({ el, code, box });
  }
  host.append(layer);
  document.documentElement.setAttribute('data-keytips', '');
}

function use(el: HTMLElement): void {
  hideTips();
  if (el.matches('input, select, textarea')) return el.focus();
  el.focus({ preventScroll: true });
  el.click();
}

let armed = false;

export function startKeyTips(): () => void {
  const down = (e: KeyboardEvent): void => {
    if (e.key === 'Alt') {
      armed = !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.repeat;
      return;
    }
    if (e.altKey) armed = false;
    /* a Ctrl or Cmd shortcut is the browser's or the app's, never a tip letter */
    if (layer && (e.ctrlKey || e.metaKey)) return hideTips();
    if (layer) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return hideTips();
      if (e.key === 'Backspace') typed = typed.slice(0, -1);
      else if (/^[a-z0-9]$/i.test(e.key)) typed += e.key.toUpperCase();
      else return;
      const fit = tips.filter((t) => t.code.startsWith(typed));
      if (!fit.length) typed = typed.slice(0, -1);
      for (const t of tips) t.box.classList.toggle('dim', !t.code.startsWith(typed));
      if (fit.length === 1 && fit[0]!.code === typed) use(fit[0]!.el);
      return;
    }
    /* Alt + a menu letter goes straight there. Alt+N is handled by the page frame, which knows about unsaved forms. */
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^Key[A-Z]$/.test(e.code) && e.code !== 'KeyN') {
      const letter = e.code.slice(3);
      const href = Object.keys(MENU_KEYS).find((h) => MENU_KEYS[h] === letter);
      const link = href && [...document.querySelectorAll<HTMLAnchorElement>(`a[href="${href}"]`)].find((a) => usable(a) && a.getClientRects().length > 0 && getComputedStyle(a).visibility !== 'hidden');   /* also below the fold of the side menu */
      if (link && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        link.click();
      }
    }
  };
  const up = (e: KeyboardEvent): void => {
    if (e.key !== 'Alt' || !armed) return;
    armed = false;
    e.preventDefault();
    if (layer) hideTips();
    else showTips();
  };
  const away = (): void => {
    armed = false;
    if (layer) hideTips();
  };
  const scroll = (e: Event): void => {
    if (layer && !(e.target instanceof Node && layer.contains(e.target))) hideTips();
  };
  addEventListener('keydown', down, true);
  addEventListener('keyup', up, true);
  addEventListener('pointerdown', away, true);
  addEventListener('blur', away);
  addEventListener('resize', away);
  addEventListener('hashchange', away);
  addEventListener('scroll', scroll, true);
  return () => {
    hideTips();
    removeEventListener('keydown', down, true);
    removeEventListener('keyup', up, true);
    removeEventListener('pointerdown', away, true);
    removeEventListener('blur', away);
    removeEventListener('resize', away);
    removeEventListener('hashchange', away);
    removeEventListener('scroll', scroll, true);
  };
}

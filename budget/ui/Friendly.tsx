/* A friendlier NSBudget (owner 6 Dec 2026): Gullu greets by the time of day, sits on empty pages and tips, and jumps up with a
   burst of colour when a goal is reached. All drawn for NSBudget; nothing copied from other apps.
   Movement stops when the device asks for less motion or Settings › Show animations is off. */
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Gullu } from './Gullu';
import { placeOf, placeUrl } from './wardrobe';
import { helper } from './helper';
import { feel } from './motion';
export { greeting } from '../core/talk';

const store = {
  get: (k: string): string => { try { return localStorage.getItem('nsbudget-' + k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string): void => { try { localStorage.setItem('nsbudget-' + k, v); } catch { /* fine */ } },
};
const still = (): boolean => !feel('motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/* A page with nothing yet: a drawing, a line and what to do. */
export function EmptyPicture({ name, title, children }: { name: string; title: string; children?: React.ReactNode }) {
  return <div className="empty-pic" data-empty-pic={name}><Gullu mood="think" size={134} /><p><strong>{title}</strong></p>{children}</div>;
}

/* A short burst of colour, once for each key on this device (a goal reached, a challenge finished). */
export function cheer(key: string): void {
  const done = store.get('cheered').split('|');
  if (done.includes(key)) return;
  store.set('cheered', [...done.slice(-200), key].join('|'));
  if (still()) return;
  const c = document.createElement('canvas');
  c.className = 'cheer';
  c.setAttribute('aria-hidden', 'true');
  const w = (c.width = innerWidth), h = (c.height = innerHeight);
  document.body.append(c);
  const x = c.getContext('2d');
  if (!x) return c.remove();
  const colours = ['#0b5f56', '#c9952c', '#57c2a8', '#e8b94a', '#d9643a'];
  const bits = Array.from({ length: 90 }, () => ({ x: w / 2, y: h * 0.35, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 11 - 3, r: Math.random() * Math.PI, s: 5 + Math.random() * 5, c: colours[Math.floor(Math.random() * colours.length)]! }));
  /* the chosen helper appears for a moment: Gullu pops up with a bounce, Nidhi rises gently (each in their own way) */
  const pop = document.createElement('div');
  pop.className = 'cheer-helper for-' + helper();
  /* the place chosen in the wardrobe behind the helper (9 Dec 2026) */
  const place = placeOf();
  if (place) { pop.classList.add('with-place'); pop.style.backgroundImage = `url(${placeUrl(place)})`; }
  pop.setAttribute('aria-hidden', 'true');
  document.body.append(pop);
  const root = createRoot(pop);
  root.render(<Gullu mood="cheer" size={168} />);
  /* after Nidhi's 2.2 s rise; unmounting stops the helper's timers */
  setTimeout(() => { root.unmount(); pop.remove(); }, 2300);
  const start = performance.now();
  const frame = (t: number): void => {
    const k = (t - start) / 1400;
    x.clearRect(0, 0, w, h);
    for (const b of bits) {
      b.vy += 0.35; b.x += b.vx; b.y += b.vy; b.r += 0.15;
      x.save(); x.globalAlpha = Math.max(0, 1 - k); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.c; x.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); x.restore();
    }
    if (k < 1) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

/* Cheers for the keys given, when they first show up. */
export function useCheer(keys: string[]): void {
  useEffect(() => { for (const k of keys) cheer(k); }, [keys.join()]);
}

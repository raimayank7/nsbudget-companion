/* A friendlier NSBudget (owner 6 Dec 2026): Gullu greets by the time of day, sits on empty pages and tips, and jumps up with a
   burst of colour when a goal is reached. All drawn for NSBudget; nothing copied from other apps.
   Movement stops when the device asks for less motion or Settings › Show animations is off. */
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Gullu } from './Gullu';
import { feel } from './motion';

const store = {
  get: (k: string): string => { try { return localStorage.getItem('nsbudget-' + k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string): void => { try { localStorage.setItem('nsbudget-' + k, v); } catch { /* fine */ } },
};
const still = (): boolean => !feel('motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function greeting(hour = new Date().getHours()): { text: string; time: 'morning' | 'day' | 'evening' | 'night' } {
  if (hour < 5) return { text: 'Good night', time: 'night' };
  if (hour < 12) return { text: 'Good morning', time: 'morning' };
  if (hour < 17) return { text: 'Good afternoon', time: 'day' };
  if (hour < 21) return { text: 'Good evening', time: 'evening' };
  return { text: 'Good night', time: 'night' };
}

/* A page with nothing yet: a drawing, a line and what to do. */
export function EmptyPicture({ name, title, children }: { name: string; title: string; children?: React.ReactNode }) {
  return <div className="empty-pic" data-empty-pic={name}><Gullu mood="think" size={92} /><p><strong>{title}</strong></p>{children}</div>;
}

/* Home: "Good morning" with a drawing for the time of day. */
export function Greeting({ date }: { date: string }) {
  const g = greeting();
  return <p className="greeting" data-greeting={g.time}><Gullu mood={g.time === 'morning' ? 'wave' : g.time === 'night' ? 'sleep' : 'happy'} size={46} /><span><strong>{g.text}</strong><small>{date}</small></span></p>;
}

const TIPS = [
  'Long-press the NSBudget icon to add spending without opening the app first.',
  'Recurring entries add rent, salary and SIPs by themselves. More › Recurring entries.',
  'Share a bank SMS to NSBudget and the entry fills itself in.',
  'Say it: on a new entry, press Say it and say "200 on tea, cash".',
  'Mark who spent it (More details on an entry), then Reports shows each family member.',
  'Spending rules warn you before a shop eats your budget. More › Planning.',
  'Keep a photo of your insurance or PUC and NSBudget reminds you before it runs out.',
  'Save a backup after a big change. A backup file is the only way to move your budget.',
  'Press the eye on Home to hide the amounts when others are around.',
  'Make this recurring: open any entry and repeat it every month with one tap.',
];

/* Home: one tip a day, which can be closed for the day. */
export function TipOfDay({ day }: { day: string }) {
  const [gone, setGone] = useState(() => store.get('tip-gone') === day || store.get('tips') === 'off');
  if (gone) return null;
  const n = Math.floor(Date.parse(day) / 864e5);
  return (
    <aside className="tip" aria-label="Tip of the day" data-tip><Gullu mood="happy" size={42} /><p><strong>Tip</strong> {TIPS[n % TIPS.length]}</p>
      <button type="button" className="icon plain-button" onClick={() => { store.set('tip-gone', day); setGone(true); }}><X size={18} aria-hidden="true" /><span className="sr">Close the tip for today</span></button></aside>
  );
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
  /* Gullu jumps up for a moment */
  const pop = document.createElement('div');
  pop.className = 'cheer-gullu';
  pop.setAttribute('aria-hidden', 'true');
  document.body.append(pop);
  createRoot(pop).render(<Gullu mood="cheer" size={120} />);
  setTimeout(() => pop.remove(), 1900);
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

/* Gullu (owner 6 Dec 2026: "design some friendly character"): NSBudget's own character, a small clay gullak (the Indian piggy bank
   pot) with a coin in its slot. Drawn for NSBudget; not based on any other app's character. Moods change what it does:
   wave (hello), happy, think (an empty page), cheer (a goal reached), worry (over a limit), sleep (late at night).
   It moves only when movement is allowed (Settings › Show animations, and the device's reduce-motion choice). */
export type Mood = 'wave' | 'happy' | 'think' | 'cheer' | 'worry' | 'sleep';

import { useEffect, useRef } from 'react';
import { Life, type Action } from './gulluLife';
import { signOf } from '../core/currency';

/* The motion engine (gulluLife.ts) moves every part: breathing, swaying, blinking, hops with squash and stretch, arms, the coin,
   little walks, and a talking mouth. A tap makes it hop; `poke` asks for a hop (something was saved); `cue` asks for any action. */
export type Cue = { a: Action; n: number; dx?: number; dy?: number };
function useLife(mood: Mood, poke: number, lively: boolean, cue?: Cue | null, talking = false, walker?: React.RefObject<HTMLElement | null>): { ref: React.RefObject<SVGSVGElement | null>; tap: () => void } {
  const ref = useRef<SVGSVGElement>(null);
  const life = useRef<Life | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const l = new Life(ref.current, { mood, lively, walker: walker?.current });
    life.current = l;
    if (mood === 'wave') l.act('wave');
    if (mood === 'cheer') l.act('cheer');
    if (mood === 'worry') l.act('worry');
    return () => { l.destroy(); life.current = null; };
  }, [mood, lively]);
  useEffect(() => { if (poke) life.current?.act('hop'); }, [poke]);
  useEffect(() => { if (cue?.n) life.current?.act(cue.a, cue.dx, cue.dy); }, [cue?.n]);
  useEffect(() => { life.current?.setTalking(talking); }, [talking]);
  return { ref, tap: () => { life.current?.act('hop'); if (mood === 'wave') window.setTimeout(() => life.current?.act('wave'), 300); } };
}

/* The sign on Gullu's coin follows the budget's currency (owner 7 Dec 2026). The common signs are drawn as lines, so no
   currency text appears on the page (hidden amounts stay hidden); any other currency shows its own short symbol. */
let coinCode = 'INR';
export const setCoinCurrency = (code: string | undefined): void => { if (code) coinCode = code; };
const SIGNS: Record<string, string> = {
  '₹': 'M56.6 11.4h6.8M56.6 13.8h6.8M57.6 11.4c3.6 0 3.6 4.8 0 4.8h-1l5.2 3.4',
  '$': 'M62.6 12.2c-.6-.9-1.6-1.3-2.7-1.3-1.5 0-2.6.8-2.6 1.9 0 2.6 5.5 1.4 5.5 4.1 0 1.2-1.2 2-2.8 2-1.2 0-2.3-.5-2.9-1.4M60 9.6v10.8',
  '€': 'M63.2 11.6c-.7-.8-1.7-1.2-2.8-1.2-2.1 0-3.6 2-3.6 4.6s1.5 4.6 3.6 4.6c1.1 0 2.1-.4 2.8-1.2M55.6 14h5.4M55.6 16.2h5',
  '£': 'M62.8 11.8c-.3-1-1.1-1.6-2.2-1.6-1.4 0-2.3 1-2.3 2.4 0 1.9.8 2.9.8 4.4 0 1.2-.6 2.2-1.6 2.8h5.6M56.6 15.2h4.2',
  '¥': 'M56.8 10.6l3.2 4.4 3.2-4.4M60 15v4.8M57.2 15.6h5.6M57.2 17.6h5.6',
};
export const coinSymbol = (code = coinCode): string => signOf(code);
function coinSign(): React.ReactNode {
  const sym = coinSymbol();
  const d = SIGNS[sym];
  if (d) return <path d={d} stroke="#7a5a14" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />;
  /* every other sign as text, smaller the longer it is, so it always fits the coin */
  const n = [...sym].length;
  /* Arabic, Indian and Khmer letters look smaller at the same size, so they get a little more room */
  const script = /[؀-ۿހ-޿ऀ-෿ក-៿]/.test(sym) ? 1.4 : 1;
  const size = Math.min(11, (n <= 1 ? 8 : n === 2 ? 6 : n === 3 ? 4.8 : 3.8) * script);
  /* drawn as a small picture, so no text sits inside Gullu's button (screen readers and checkers read the button's name) */
  const pic = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><text x="10" y="${10 + size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="800" font-family="system-ui,'Noto Sans','Noto Sans Arabic','Noto Sans Devanagari','Noto Sans Sinhala','Segoe UI',sans-serif" fill="#7a5a14">${sym.replace(/[<>&"]/g, '')}</text></svg>`;
  return <image href={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pic)} x="50" y="5" width="20" height="20" />;
}

/* look: where to look, -1 to 1 on each side (the companion looks towards a tap) */
export function Gullu({ mood = 'happy', size = 96, label, poke = 0, lively = false, look, cue, talking = false, hat = false, walker }: { mood?: Mood; size?: number; label?: string; poke?: number; lively?: boolean; look?: { x: number; y: number } | null; cue?: Cue | null; talking?: boolean; hat?: boolean; walker?: React.RefObject<HTMLElement | null> }) {
  const { ref, tap } = useLife(mood, poke, lively, cue, talking, walker);
  const ink = '#3b2418';
  const eyes = mood === 'sleep'
    ? <g stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none"><path d="M43 60q5 4 10 0" /><path d="M67 60q5 4 10 0" /></g>
    : mood === 'cheer'
      ? <g stroke={ink} strokeWidth="3.4" strokeLinecap="round" fill="none"><path d="M43 61q5-7 10 0" /><path d="M67 61q5-7 10 0" /></g>
      : <g className="g-look"><g className="g-eyes" data-p="eyes" fill={ink}><ellipse cx="48" cy="59" rx="4.2" ry="5.4" /><ellipse cx="72" cy="59" rx="4.2" ry="5.4" /><circle cx="49.6" cy="57" r="1.5" fill="#fff" /><circle cx="73.6" cy="57" r="1.5" fill="#fff" /></g></g>;
  const mouth = {
    wave: <path d="M52 71q8 8 16 0" />, happy: <path d="M52 71q8 8 16 0" />, think: <path d="M55 74h10" />,
    cheer: <path d="M50 70q10 14 20 0z" fill={ink} />, worry: <path d="M52 76q8-6 16 0" />, sleep: <path d="M56 74q4 3 8 0" />,
  }[mood];
  const brows = mood === 'worry' ? <g stroke={ink} strokeWidth="2.6" strokeLinecap="round"><path d="M42 52l9-4" /><path d="M78 52l-9-4" /></g>
    : mood === 'think' ? <path d="M66 49q6-3 11 0" stroke={ink} strokeWidth="2.6" strokeLinecap="round" fill="none" /> : null;
  return (
    <svg ref={ref} onPointerDown={tap} style={look ? ({ '--lx': `${(look.x * 3).toFixed(2)}px`, '--ly': `${(look.y * 2).toFixed(2)}px` } as React.CSSProperties) : undefined} className={'gullu g-' + mood + (look ? ' g-looking' : '')} width={size} height={size} viewBox="0 0 120 120" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <ellipse cx="60" cy="113" rx="32" ry="4.5" fill="#000" opacity=".12" className="g-shadow" data-p="shadow" />
      <g className="g-hop" data-p="hop"><g className="g-body" data-p="body">
        {/* feet */}
        <ellipse data-p="footL" cx="46" cy="106" rx="9" ry="5" fill="#a9532b" /><ellipse data-p="footR" cx="74" cy="106" rx="9" ry="5" fill="#a9532b" />
        {/* the clay pot */}
        <path d="M45 26h30c0 5-2 8-4 10 18 6 30 20 30 36 0 22-18 36-41 36S19 94 19 72c0-16 12-30 30-36-2-2-4-5-4-10z" fill="#d9824a" />
        <path d="M32 52c4-8 10-12 16-14" stroke="#f0b483" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".9" />
        <path d="M21 80q39 12 78 0" stroke="#0e7c6f" strokeWidth="6" fill="none" />
        <path d="M23 88q37 10 74 0" stroke="#c4952f" strokeWidth="3" fill="none" />
        <rect x="42" y="19" width="36" height="9" rx="4.5" fill="#0e7c6f" />
        <rect x="52" y="21.5" width="16" height="3.6" rx="1.8" fill="#063a34" />
        {/* the coin in the slot */}
        <g className="g-coin" data-p="coin"><circle cx="60" cy="15" r="7.5" fill="#e7c56d" stroke="#c4952f" strokeWidth="2" />{coinSign()}</g>
        {/* left arm, and the right arm that waves or cheers */}
        <path className="g-arm-l" data-p="armL" d="M24 78q-13 0-19-11" stroke="#a24d25" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path className="g-arm-r" data-p="armR" d={mood === 'think' ? 'M97 78q-4 12-22 6' : mood === 'cheer' || mood === 'wave' ? 'M96 76q13 0 19-11' : 'M96 78q13 0 19-11'} stroke="#a24d25" strokeWidth="7" strokeLinecap="round" fill="none" />
        {/* face */}
        <circle cx="38" cy="70" r="5.5" fill="#f08a7e" opacity=".55" /><circle cx="82" cy="70" r="5.5" fill="#f08a7e" opacity=".55" />
        {eyes}{brows}
        <g data-p="mouth" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none">{mouth}</g>
        <ellipse data-p="talk" cx="60" cy="73" rx="5.5" ry="1" fill={ink} style={{ opacity: 0 }} />
        {hat ? <g className="g-hat"><path d="M47 22 60 -6 73 22z" fill="#0e7c6f" stroke="#063a34" strokeWidth="1.5" strokeLinejoin="round" /><path d="M51 14l18 0M54 6l12 0" stroke="#e7c56d" strokeWidth="2.4" strokeLinecap="round" /><circle cx="60" cy="-7" r="4" fill="#e7c56d" /></g> : null}
      </g></g>
      {mood === 'think' ? <g className="g-dots" data-p="extra" fill="#0e7c6f"><circle cx="96" cy="34" r="3" /><circle cx="104" cy="26" r="4" /><circle cx="113" cy="16" r="5" /></g> : null}
      {mood === 'sleep' ? <g className="g-z" data-p="extra" stroke="#0e7c6f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M92 25h8l-8 9h8" /><path d="M103 15h6l-6 7h6" /></g> : null}
      {mood === 'cheer' ? <g className="g-spark" stroke="#c4952f" strokeWidth="3" strokeLinecap="round"><path d="M10 30l6 4M12 18l4 8M24 12l2 9" /><path d="M110 40l-6 3" /></g> : null}
      {mood === 'worry' ? <path className="g-drop" d="M100 44q4 6 0 9q-4-3 0-9z" fill="#5aa9e6" /> : null}
    </svg>
  );
}

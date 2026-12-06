/* Gullu (owner 6 Dec 2026: "design some friendly character"): NSBudget's own character, a small clay gullak (the Indian piggy bank
   pot) with a coin in its slot. Drawn for NSBudget; not based on any other app's character. Moods change what it does:
   wave (hello), happy, think (an empty page), cheer (a goal reached), worry (over a limit), sleep (late at night).
   It moves only when movement is allowed (Settings › Show animations, and the device's reduce-motion choice). */
export type Mood = 'wave' | 'happy' | 'think' | 'cheer' | 'worry' | 'sleep';

import { useEffect, useRef } from 'react';

/* Small actions Gullu does on its own for a little while after it appears, at uneven times like a living thing, then it rests.
   A tap makes it hop. Each action is a data-* mark on the drawing; the CSS plays it once. */
type Act = 'in' | 'blink' | 'blink2' | 'look' | 'hop' | 'wave' | 'tilt' | 'shiver';
/* Settings › Show animations off marks the page data-still (motion.ts) */
const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;
function useLife(mood: Mood, poke: number, lively: boolean): { ref: React.RefObject<SVGSVGElement | null>; tap: () => void } {
  const ref = useRef<SVGSVGElement>(null);
  const play = (act: Act, ms: number): void => {
    const el = ref.current;
    if (!el || calm()) return;
    el.removeAttribute('data-' + act);
    void el.getBoundingClientRect();
    el.setAttribute('data-' + act, '');
    window.setTimeout(() => el.removeAttribute('data-' + act), ms);
  };
  useEffect(() => {
    if (calm()) return;
    const timers: number[] = [];
    const at = (ms: number, f: () => void): void => void timers.push(window.setTimeout(f, ms));
    play('in', 600);
    if (mood === 'wave') at(450, () => play('wave', 1900));
    if (mood === 'cheer') { at(250, () => play('hop', 800)); at(1100, () => play('hop', 800)); }
    /* a few idle actions at uneven times, then rest */
    const idle: [Act, number][] = mood === 'sleep' ? [] : mood === 'worry' ? [['shiver', 700], ['blink', 260], ['look', 1700]]
      : mood === 'think' ? [['tilt', 2400], ['look', 1700], ['blink', 260]] : [['blink', 260], ['look', 1700], ['blink2', 520], ['blink', 260]];
    let t = 1400;
    for (const [act, ms] of idle) {
      t += 1300 + Math.random() * 2600;
      at(t, () => play(act, ms));
    }
    /* lively (the companion on Home): small actions keep coming at uneven times while the page is in view */
    let loop = 0;
    if (lively && mood !== 'sleep') {
      const acts: [Act, number][] = [['blink', 260], ['look', 1700], ['blink2', 520], ['blink', 260], ['look', 1700], ['hop', 800], ['tilt', 2400]];
      const next = (): void => {
        loop = window.setTimeout(() => {
          if (document.visibilityState === 'visible') { const [act, ms] = acts[Math.floor(Math.random() * acts.length)]!; play(act, ms); }
          next();
        }, 6000 + Math.random() * 9000);
      };
      next();
    }
    return () => { timers.forEach(clearTimeout); clearTimeout(loop); };
  }, [mood, lively]);
  /* poke: the parent asks for a hop (something was saved) */
  useEffect(() => { if (poke) play('hop', 800); }, [poke]);
  return { ref, tap: () => { play('hop', 800); if (mood === 'wave') window.setTimeout(() => play('wave', 1900), 300); } };
}

/* look: where to look, -1 to 1 on each side (the companion looks towards a tap) */
export function Gullu({ mood = 'happy', size = 96, label, poke = 0, lively = false, look }: { mood?: Mood; size?: number; label?: string; poke?: number; lively?: boolean; look?: { x: number; y: number } | null }) {
  const { ref, tap } = useLife(mood, poke, lively);
  const ink = '#3b2418';
  const eyes = mood === 'sleep'
    ? <g stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none"><path d="M43 60q5 4 10 0" /><path d="M67 60q5 4 10 0" /></g>
    : mood === 'cheer'
      ? <g stroke={ink} strokeWidth="3.4" strokeLinecap="round" fill="none"><path d="M43 61q5-7 10 0" /><path d="M67 61q5-7 10 0" /></g>
      : <g className="g-look"><g className="g-eyes" fill={ink}><ellipse cx="48" cy="59" rx="4.2" ry="5.4" /><ellipse cx="72" cy="59" rx="4.2" ry="5.4" /><circle cx="49.6" cy="57" r="1.5" fill="#fff" /><circle cx="73.6" cy="57" r="1.5" fill="#fff" /></g></g>;
  const mouth = {
    wave: <path d="M52 71q8 8 16 0" />, happy: <path d="M52 71q8 8 16 0" />, think: <path d="M55 74h10" />,
    cheer: <path d="M50 70q10 14 20 0z" fill={ink} />, worry: <path d="M52 76q8-6 16 0" />, sleep: <path d="M56 74q4 3 8 0" />,
  }[mood];
  const brows = mood === 'worry' ? <g stroke={ink} strokeWidth="2.6" strokeLinecap="round"><path d="M42 52l9-4" /><path d="M78 52l-9-4" /></g>
    : mood === 'think' ? <path d="M66 49q6-3 11 0" stroke={ink} strokeWidth="2.6" strokeLinecap="round" fill="none" /> : null;
  return (
    <svg ref={ref} onPointerDown={tap} style={look ? ({ '--lx': `${(look.x * 3).toFixed(2)}px`, '--ly': `${(look.y * 2).toFixed(2)}px` } as React.CSSProperties) : undefined} className={'gullu g-' + mood + (look ? ' g-looking' : '')} width={size} height={size} viewBox="0 0 120 120" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <ellipse cx="60" cy="113" rx="32" ry="4.5" fill="#000" opacity=".12" className="g-shadow" />
      <g className="g-hop"><g className="g-body">
        {/* feet */}
        <ellipse cx="46" cy="106" rx="9" ry="5" fill="#a9532b" /><ellipse cx="74" cy="106" rx="9" ry="5" fill="#a9532b" />
        {/* left arm, and the right arm that waves or cheers */}
        <path className="g-arm-l" d="M24 76q-10-2-12-12" stroke="#b8602f" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path className="g-arm-r" d={mood === 'think' ? 'M97 78q-4 12-22 6' : mood === 'cheer' || mood === 'wave' ? 'M96 74q10-6 12-20' : 'M96 76q10-2 12-12'} stroke="#b8602f" strokeWidth="7" strokeLinecap="round" fill="none" />
        {/* the clay pot */}
        <path d="M45 26h30c0 5-2 8-4 10 18 6 30 20 30 36 0 22-18 36-41 36S19 94 19 72c0-16 12-30 30-36-2-2-4-5-4-10z" fill="#d9824a" />
        <path d="M32 52c4-8 10-12 16-14" stroke="#f0b483" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".9" />
        <path d="M21 80q39 12 78 0" stroke="#0e7c6f" strokeWidth="6" fill="none" />
        <path d="M23 88q37 10 74 0" stroke="#c4952f" strokeWidth="3" fill="none" />
        <rect x="42" y="19" width="36" height="9" rx="4.5" fill="#0e7c6f" />
        <rect x="52" y="21.5" width="16" height="3.6" rx="1.8" fill="#063a34" />
        {/* the coin in the slot */}
        <g className="g-coin"><circle cx="60" cy="15" r="7.5" fill="#e7c56d" stroke="#c4952f" strokeWidth="2" /><path d="M56.6 11.4h6.8M56.6 13.8h6.8M57.6 11.4c3.6 0 3.6 4.8 0 4.8h-1l5.2 3.4" stroke="#7a5a14" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" /></g>
        {/* face */}
        <circle cx="38" cy="70" r="5.5" fill="#f08a7e" opacity=".55" /><circle cx="82" cy="70" r="5.5" fill="#f08a7e" opacity=".55" />
        {eyes}{brows}
        <g stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none">{mouth}</g>
      </g></g>
      {mood === 'think' ? <g className="g-dots" fill="#0e7c6f"><circle cx="96" cy="34" r="3" /><circle cx="104" cy="26" r="4" /><circle cx="113" cy="16" r="5" /></g> : null}
      {mood === 'sleep' ? <g className="g-z" fill="#0e7c6f" fontWeight="800" fontFamily="system-ui,sans-serif"><text x="92" y="34" fontSize="14">z</text><text x="102" y="22" fontSize="11">z</text></g> : null}
      {mood === 'cheer' ? <g className="g-spark" stroke="#c4952f" strokeWidth="3" strokeLinecap="round"><path d="M10 30l6 4M12 18l4 8M24 12l2 9" /><path d="M110 40l-6 3" /></g> : null}
      {mood === 'worry' ? <path className="g-drop" d="M100 44q4 6 0 9q-4-3 0-9z" fill="#5aa9e6" /> : null}
    </svg>
  );
}

/* Nidhi (owner 7 Dec 2026): NSBudget's second helper, chosen in Settings › Your helper. A small, friendly figure in the style of
   Goddess Lakshmi, drawn as a cute chibi cartoon (owner: "livelier and friendly", "more attention", and that the earlier drawing
   looked amateur). Design rules that make her read well even at 34-62 px:
   - a big round head (almost half her height) with large sparkling eyes, rosy cheeks and an open, happy smile;
   - one dark outline on every shape, bold simple shapes, soft rounded mitten hands;
   - her look, from a photo the owner shared, as a cartoon style only: long black hair parted in the middle with a line of
     sindoor, a small red bindi, a nose stud and gold jhumkas, a pink-red saree with a gold border, a coral blouse, a mangalsutra
     with a round gold pendant, red and gold bangles;
   - a small gold tiara with a ruby; she sits inside an open pink lotus on a green leaf, a lotus in her right hand, her left
     hand raised in blessing, gold coins dropping from it into a kalash that fills as the savings goals fill.
   Her own motion engine is nidhiLife.ts (parts marked data-n). Kept respectful: no party or Santa hats, no sneezing, no Zs. */
import { HelperArt, artSeen } from './HelperArt';
import { outfitOf } from './wardrobe';
import { useEffect, useId, useRef } from 'react';
import type { Look } from '../core/festival';
import type { Cue, Mood } from './Gullu';
import { NidhiLife } from './nidhiLife';

const C = {
  line: '#5a2418', hair: '#22140f', hairHi: '#5b3a2c', skin: '#f4c49d', skinHi: '#fcdcc0', skinShade: '#e3a57c',
  gold: '#f0b93b', goldHi: '#ffe38f', goldDark: '#a5730f', saree: '#e0306a', sareeHi: '#f25a8b', sareeDeep: '#b3164a',
  blouse: '#f06a50', mouth: '#9e1b32', tongue: '#f27c8c', cheek: '#ff8a8a', iris: '#6b3a1e', lotusDeep: '#d9578b', leafDeep: '#2b7443',
};

function useNidhi(mood: Mood, poke: number, lively: boolean, cue?: Cue | null, talking = false): { ref: React.RefObject<SVGSVGElement | null>; tap: () => void } {
  const ref = useRef<SVGSVGElement>(null);
  const life = useRef<NidhiLife | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const l = new NidhiLife(ref.current, { mood, lively });
    life.current = l;
    if (mood === 'wave' || mood === 'cheer' || mood === 'worry') l.act(mood);
    if (talking) l.setTalking(true);   /* a new engine must know she is already talking */
    return () => { l.destroy(); life.current = null; };
  }, [mood, lively]);
  useEffect(() => { if (poke) life.current?.act('hop'); }, [poke]);
  useEffect(() => { if (cue?.n) life.current?.act(cue.a, cue.dx, cue.dy); }, [cue?.n]);
  useEffect(() => { life.current?.setTalking(talking); }, [talking]);
  return { ref, tap: () => life.current?.tapped() };
}

export function Nidhi({ mood = 'happy', size = 96, label, poke = 0, lively = false, look, cue, talking = false, deco, video = false, wear }: { wear?: string; mood?: Mood; size?: number; label?: string; poke?: number; lively?: boolean; look?: { x: number; y: number } | null; cue?: Cue | null; talking?: boolean; hat?: boolean; walker?: React.RefObject<HTMLElement | null>; fill?: number; deco?: Look | null; video?: boolean }) {
  const { ref, tap } = useNidhi(mood, poke, lively, cue, talking);
  const id = 'n' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const u = (x: string): string => `url(#${id}${x})`;
  const heart = 'M0 1.6C-2.6-.4-3.4-2.6-1.8-3.6C-.9-4.2 0-3.6 0-2.6C0-3.6.9-4.2 1.8-3.6C3.4-2.6 2.6-.4 0 1.6z';

  return (
    <svg ref={ref} onPointerDown={tap} data-who="nidhi" data-art={artSeen('nidhi') ? '1' : undefined} style={look ? ({ '--lx': `${(look.x * 1.4).toFixed(2)}px`, '--ly': `${(look.y * 0.9).toFixed(2)}px` } as React.CSSProperties) : undefined} className={'helper nidhi n-' + mood + (look ? ' n-looking' : '')} width={size} height={size} viewBox="0 0 120 120" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id={id + 'glow'} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff3c2" stopOpacity={mood === 'cheer' ? '.95' : '.75'} /><stop offset=".6" stopColor="#ffd56b" stopOpacity=".26" /><stop offset="1" stopColor="#ffd56b" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="60" cy="115" rx="40" ry="3.4" fill="#000" opacity=".14" data-n="shadow" />
      <circle cx="60" cy="46" r="34" fill={u('glow')} data-n="glow" />
      <g data-n="float">
        {/* the new pictures (9 Dec 2026) */}
        <HelperArt who="nidhi" mood={mood} outfit={wear ?? outfitOf('nidhi')} video={video} lively={lively} />

        {deco === 'diya' ? <g data-deco="diya"><ellipse cx="11" cy="105" rx="11" ry="7" fill="#ffb020" opacity=".22" /><path d="M3 106q8 6 16 0z" fill="#d0703f" stroke={C.line} strokeWidth=".9" /><path d="M11 105q-3.2-4.8 0-10.6q3.2 5.8 0 10.6z" fill="#ffb020" /><path d="M11 104q-1.4-2.4 0-5q1.4 2.6 0 5z" fill="#fff3c4" /></g> : null}
        {deco === 'colours' ? <g data-deco="colours" opacity=".6"><circle cx="20" cy="88" r="3.4" fill="#ff4fa3" /><circle cx="100" cy="62" r="3" fill="#2ecc71" /><circle cx="92" cy="30" r="2.8" fill="#ffd43b" /><circle cx="26" cy="36" r="2.8" fill="#4dabf7" /></g> : null}
        {deco === 'tricolour' ? <g data-deco="tricolour"><rect x="5" y="91" width="11" height="2.8" rx="1" fill="#ff9933" /><rect x="5" y="93.8" width="11" height="2.8" fill="#fff" /><rect x="5" y="96.6" width="11" height="2.8" rx="1" fill="#138808" /><circle cx="10.5" cy="95.2" r=".9" fill="#000080" /></g> : null}
        {deco === 'kite' ? <g data-deco="kite" transform="translate(-92 2)"><path d="M106 6l8 10-8 12-8-12z" fill="#ff7a1a" stroke="#c2410c" strokeWidth=".8" /><path d="M106 6v22M98 16h16" stroke="#c2410c" strokeWidth=".6" /></g> : null}
      </g>

      {/* little hearts that float up now and then */}
      {[0, 1].map((i) => <path key={i} d={heart} data-n={'heart' + i} fill="#ff5d8f" stroke="#c2185b" strokeWidth=".5" opacity="0" />)}

      {mood === 'think' ? <g data-n="extra" fill="#0e7c6f"><circle cx="86" cy="30" r="2.2" /><circle cx="93" cy="23" r="3" /><circle cx="101" cy="14" r="4" /></g> : null}
      {mood === 'cheer' ? <g stroke="#e0a91f" strokeWidth="2.2" strokeLinecap="round"><path d="M14 28l5 3M16 16l3 7M28 9l2 8" /><path d="M106 34l-5 3M102 20l-3 6" /></g> : null}
      {mood === 'worry' ? <path d="M80 34q3 4.4 0 7q-3-2.6 0-7z" fill="#5aa9e6" stroke="#2f7fc1" strokeWidth=".5" /> : null}
    </svg>
  );
}

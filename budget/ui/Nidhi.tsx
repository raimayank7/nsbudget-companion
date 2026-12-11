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
import { HelperArt } from './HelperArt';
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
const W = 1.5;                                                         /* outline width */
const KALASH = 'M101 95q-1-3 3-4h6q4 1 3 4q5 3 5 8.4q0 7.6-11 7.6t-11-7.6q0-5.4 5-8.4z';
const PETAL = 'M0 0C-10-4-10.4-13 0-21C10.4-13 10-4 0 0z';           /* one broad lotus petal, pointing up from (0,0) */

function useNidhi(mood: Mood, poke: number, lively: boolean, cue?: Cue | null, talking = false): { ref: React.RefObject<SVGSVGElement | null>; tap: () => void } {
  const ref = useRef<SVGSVGElement>(null);
  const life = useRef<NidhiLife | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const l = new NidhiLife(ref.current, { mood, lively });
    life.current = l;
    if (mood === 'wave' || mood === 'cheer' || mood === 'worry') l.act(mood);
    return () => { l.destroy(); life.current = null; };
  }, [mood, lively]);
  useEffect(() => { if (poke) life.current?.act('hop'); }, [poke]);
  useEffect(() => { if (cue?.n) life.current?.act(cue.a, cue.dx, cue.dy); }, [cue?.n]);
  useEffect(() => { life.current?.setTalking(talking); }, [talking]);
  return { ref, tap: () => life.current?.tapped() };
}

export function Nidhi({ mood = 'happy', size = 96, label, poke = 0, lively = false, look, cue, talking = false, fill = 0, deco, video = false }: { mood?: Mood; size?: number; label?: string; poke?: number; lively?: boolean; look?: { x: number; y: number } | null; cue?: Cue | null; talking?: boolean; hat?: boolean; walker?: React.RefObject<HTMLElement | null>; fill?: number; deco?: Look | null; video?: boolean }) {
  const { ref, tap } = useNidhi(mood, poke, lively, cue, talking);
  const id = 'n' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const f = Math.max(0, Math.min(1, fill));
  const level = 111 - f * 19;
  const u = (x: string): string => `url(#${id}${x})`;
  const ln = { stroke: C.line, strokeWidth: W, strokeLinejoin: 'round' as const };
  const petal = (x: number, y: number, deg: number, len: number, g: string, key: string) =>
    <path key={key} d={PETAL} transform={`translate(${x} ${y}) rotate(${deg}) scale(${(len / 21).toFixed(3)})`} fill={u(g)} stroke={C.lotusDeep} strokeWidth={(1.3 * 21 / len).toFixed(2)} strokeLinejoin="round" />;
  /* an arm drawn as a soft tube with an outline: a dark stroke under a skin stroke */
  const tube = (d: string) => <><path d={d} stroke={C.line} strokeWidth="7.8" strokeLinecap="round" fill="none" /><path d={d} stroke={C.skin} strokeWidth="5" strokeLinecap="round" fill="none" /></>;

  /* big sparkling eyes; the iris looks up when she thinks */
  const up = mood === 'think' ? -1.2 : 0, side = mood === 'think' ? 0.9 : 0;
  const eye = (cx: number, n: string) => (
    <g data-n={n}>
      <ellipse cx={cx} cy="48.2" rx="4.5" ry="5.4" fill="#fff" />
      <g className="g-look">
        <circle cx={cx + side} cy={48.6 + up} r="3.7" fill={u('iris')} />
        <circle cx={cx + side} cy={48.8 + up} r="1.9" fill="#1a0c06" />
      </g>
      <g data-n={n + 'Spark'}><circle cx={cx + 1.4 + side} cy={46.6 + up} r="1.45" fill="#fff" /><circle cx={cx - 1.3 + side} cy={50.6 + up} r=".7" fill="#fff" /></g>
      <path d={`M${cx - 5} 46.6Q${cx} 40.6 ${cx + 5} 46.6`} stroke={C.line} strokeWidth="1.9" fill="none" strokeLinecap="round" />
      <path d={cx < 60 ? `M${cx - 4.6} 45.8l-1.8-1.4` : `M${cx + 4.6} 45.8l1.8-1.4`} stroke={C.line} strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
  const closed = (smile: boolean) => <g stroke={C.line} strokeWidth="1.9" strokeLinecap="round" fill="none">
    <path d={smile ? 'M47 49.4q4.5-5.6 9 0' : 'M47 47.6q4.5 4 9 0'} /><path d={smile ? 'M64 49.4q4.5-5.6 9 0' : 'M64 47.6q4.5 4 9 0'} /></g>;
  const eyes = mood === 'sleep' ? closed(false) : mood === 'cheer' ? closed(true) : <g data-n="eyes">{eye(51.5, 'eyeL')}{eye(68.5, 'eyeR')}</g>;
  const brows = <g stroke={C.hair} strokeWidth="1.5" strokeLinecap="round" fill="none">{mood === 'worry'
    ? <><path d="M47.6 40.6q3.4-.8 6.6-2.6" /><path d="M72.4 40.6q-3.4-.8-6.6-2.6" /></>
    : mood === 'think' ? <><path d="M47.6 39.4q3.6-2.4 7 -.6" /><path d="M65.4 38q3.6-2.8 7 -.2" /></>
      : <><path d="M47.6 39.6q3.6-2.4 7 -.4" /><path d="M65.4 39.2q3.6-2 7 .4" /></>}</g>;
  /* open happy smile with a little tongue; others small */
  const grin = (big: boolean) => <>
    <path d={big ? 'M53.6 56.4Q60 66.4 66.4 56.4Q60 58 53.6 56.4z' : 'M54.8 57Q60 64.4 65.2 57Q60 58.4 54.8 57z'} fill={C.mouth} stroke={C.line} strokeWidth="1" strokeLinejoin="round" />
    <path d={big ? 'M56.6 61.4Q60 59.4 63.4 61.4Q60 64.4 56.6 61.4z' : 'M57.4 60.4Q60 58.8 62.6 60.4Q60 62.6 57.4 60.4z'} fill={C.tongue} />
  </>;
  const mouth = {
    wave: grin(false), happy: grin(false), cheer: grin(true),
    think: <path d="M57.6 59q2.6 1.4 5.2-.6" stroke={C.line} strokeWidth="1.5" strokeLinecap="round" fill="none" />,
    worry: <path d="M56.4 60.4q3.6-2.6 7.2 0" stroke={C.line} strokeWidth="1.6" strokeLinecap="round" fill="none" />,
    sleep: <path d="M57.6 58.4q2.4 1.6 4.8 0" stroke={C.line} strokeWidth="1.4" strokeLinecap="round" fill="none" />,
  }[mood];
  const coin = <g><circle r="2.6" fill={u('gold')} stroke={C.goldDark} strokeWidth=".7" /><circle cx="-.8" cy="-.9" r=".7" fill="#fff6cc" /></g>;
  const heart = 'M0 1.6C-2.6-.4-3.4-2.6-1.8-3.6C-.9-4.2 0-3.6 0-2.6C0-3.6.9-4.2 1.8-3.6C3.4-2.6 2.6-.4 0 1.6z';

  return (
    <svg ref={ref} onPointerDown={tap} data-who="nidhi" style={look ? ({ '--lx': `${(look.x * 1.4).toFixed(2)}px`, '--ly': `${(look.y * 0.9).toFixed(2)}px` } as React.CSSProperties) : undefined} className={'helper nidhi n-' + mood + (look ? ' n-looking' : '')} width={size} height={size} viewBox="0 0 120 120" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id={id + 'glow'} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff3c2" stopOpacity={mood === 'cheer' ? '.95' : '.75'} /><stop offset=".6" stopColor="#ffd56b" stopOpacity=".26" /><stop offset="1" stopColor="#ffd56b" stopOpacity="0" /></radialGradient>
        <linearGradient id={id + 'sari'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.sareeHi} /><stop offset=".6" stopColor={C.saree} /><stop offset="1" stopColor={C.sareeDeep} /></linearGradient>
        <linearGradient id={id + 'gold'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.goldHi} /><stop offset=".55" stopColor={C.gold} /><stop offset="1" stopColor="#cf961f" /></linearGradient>
        <radialGradient id={id + 'face'} cx="42%" cy="35%" r="72%"><stop offset="0" stopColor={C.skinHi} /><stop offset=".75" stopColor={C.skin} /><stop offset="1" stopColor={C.skinShade} /></radialGradient>
        <radialGradient id={id + 'iris'} cx="40%" cy="30%" r="80%"><stop offset="0" stopColor="#b5733f" /><stop offset="1" stopColor={C.iris} /></radialGradient>
        <linearGradient id={id + 'pb'} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#e7679c" /><stop offset=".6" stopColor="#f7a6c6" /><stop offset="1" stopColor="#fde6ef" /></linearGradient>
        <linearGradient id={id + 'pf'} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#f07eac" /><stop offset=".55" stopColor="#f9bbd3" /><stop offset="1" stopColor="#fff2f7" /></linearGradient>
        <linearGradient id={id + 'leaf'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#66c083" /><stop offset="1" stopColor={C.leafDeep} /></linearGradient>
        <clipPath id={id + 'k'}><path d={KALASH} /></clipPath>
      </defs>
      <ellipse cx="60" cy="115" rx="40" ry="3.4" fill="#000" opacity=".14" data-n="shadow" />
      <circle cx="60" cy="46" r="34" fill={u('glow')} data-n="glow" />
      <g data-n="float">
        <g className="drawn">
        {/* the lotus leaf and the petals behind her */}
        <ellipse cx="60" cy="110" rx="46" ry="5.4" fill={u('leaf')} stroke={C.leafDeep} strokeWidth="1" />
        {[[44, 101, -30, 30], [76, 101, 30, 30], [36, 103, -58, 27], [84, 103, 58, 27], [30, 106, -84, 22], [90, 106, 84, 22]].map(([x, y, d, l]) => petal(x!, y!, d!, l!, 'pb', 'b' + x))}

        <g data-n="upper">
          {/* her long hair behind her shoulders, swaying a little */}
          <g data-n="hairBack">
            <path d="M60 21C38 21 30.6 37 31.8 53C32.6 64 29.6 73 33 82C35.6 88.4 42.6 89 45 85.4L75 85.4C77.4 89 84.4 88.4 87 82C90.4 73 87.4 64 88.2 53C89.4 37 82 21 60 21z" fill={C.hair} {...ln} />
            <path d="M36.4 62q-2 10 1.4 18M83.6 62q2 10-1.4 18" stroke={C.hairHi} strokeWidth="1.3" fill="none" strokeLinecap="round" />
          </g>
          {/* neck, blouse and the saree's pallu over her left shoulder */}
          <path d="M55.6 63h8.8v8q-4.4 2.4-8.8 0z" fill={C.skin} {...ln} />
          <path d="M45.4 73.6Q60 66 74.6 73.6L76.4 85Q60 89.4 43.6 85z" fill={C.blouse} {...ln} />
          <path d="M70.4 69.8Q77 71 77.6 75.8Q66 83.6 50.4 90Q46.4 88 47.2 84.6Q61.6 79.4 70.4 69.8z" fill={u('sari')} {...ln} />
          <path d="M70.8 71.2Q62.4 80 48.4 85.6" stroke={u('gold')} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M76.8 76.4Q65 84.4 50.6 89.2" stroke={u('gold')} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* mangalsutra with a round gold pendant */}
          <path d="M53 71.4q2.6 6.4 7 8.4q4.4-2 7-8.4" stroke="#2a160e" strokeWidth="1.1" fill="none" strokeDasharray="1 .9" />
          <circle cx="60" cy="81" r="2.6" fill={u('gold')} stroke={C.goldDark} strokeWidth=".8" />

          {/* her right arm (our left) holds a lotus */}
          <g data-n="armL">
            {tube('M47.6 75.6Q38.6 81 34.6 72')}
            <path d="M35 76.8l3.6-2.2M36.2 78.6l3.6-2.2" stroke="#c8102e" strokeWidth="1.6" strokeLinecap="round" /><path d="M35.6 77.7l3.6-2.2" stroke={C.gold} strokeWidth="1.3" strokeLinecap="round" />
            <circle cx="34" cy="70.6" r="3.6" fill={C.skin} {...ln} />
            <g data-n="lotusHand">
              <path d="M33.6 67.6v-5" stroke="#2f8f45" strokeWidth="1.4" strokeLinecap="round" />
              <g transform="translate(33.6 61)">
                <path d="M0 2q-6.4-1-8-7.6q6.6-.6 8 7.6zM0 2q6.4-1 8-7.6q-6.6-.6-8 7.6z" fill={u('pf')} stroke={C.lotusDeep} strokeWidth=".9" strokeLinejoin="round" />
                <path d="M0 2q-5-4.6-.8-11q5.6 6.4.8 11z" fill={u('pf')} stroke={C.lotusDeep} strokeWidth=".9" strokeLinejoin="round" />
                <circle cy="-1.6" r="1.3" fill={C.gold} />
              </g>
            </g>
          </g>
          {/* her left arm (our right) raised in blessing; coins drop from this hand */}
          <g data-n="armR">
            {mood === 'think' ? tube('M72.4 75.6Q80 82 70 84') : <>
              {tube('M72.4 75.6Q81.4 81 85.4 72')}
              <path d="M85 76.8l-3.6-2.2M83.8 78.6l-3.6-2.2" stroke="#c8102e" strokeWidth="1.6" strokeLinecap="round" /><path d="M84.4 77.7l-3.6-2.2" stroke={C.gold} strokeWidth="1.3" strokeLinecap="round" />
              <path d="M82.4 71.6q-.6-5.6 1.4-7.6q1.6-1.2 2.6.6q1-2.2 2.8-1.2q1.6 1 1.2 3.6l-.6 4.4q-.4 3.4-3.6 3.6q-3.2.2-3.8-3.4z" fill={C.skin} {...ln} />
              <circle cx="86.4" cy="68.8" r="1.1" fill="#e0463c" opacity=".8" />
            </>}
          </g>

          {/* her head: tilts, nods and smiles */}
          <g data-n="head">
            <circle cx="60" cy="46" r="21.4" fill={u('face')} {...ln} />
            <ellipse cx="45.6" cy="55" rx="3.8" ry="2.5" fill={C.cheek} opacity=".5" /><ellipse cx="74.4" cy="55" rx="3.8" ry="2.5" fill={C.cheek} opacity=".5" />
            {/* bangs parted in the middle, side locks framing her cheeks, a shine on her hair */}
            <path d="M60 24.6C48.6 24.6 40.6 31.6 38.8 43.4C43.6 37.4 51.4 33.4 60 33C68.6 33.4 76.4 37.4 81.2 43.4C79.4 31.6 71.4 24.6 60 24.6z" fill={C.hair} {...ln} />
            <path d="M38.8 43.4C36.6 51.6 37.6 59.6 41 64.6C40.8 56.6 41.8 50 44.4 45.2z" fill={C.hair} {...ln} />
            <path d="M81.2 43.4C83.4 51.6 82.4 59.6 79 64.6C79.2 56.6 78.2 50 75.6 45.2z" fill={C.hair} {...ln} />
            <path d="M46.4 30.6Q52 26.6 58.4 26.2" stroke={C.hairHi} strokeWidth="1.8" fill="none" strokeLinecap="round" />
            {/* sindoor in the parting, bindi */}
            <path d="M60 25.4v6.2" stroke="#f0531c" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="60" cy="37.6" r="1.5" fill="#b0122a" />
            {/* jhumkas */}
            {([[39.4, 'jhL'], [80.6, 'jhR']] as const).map(([X, n]) => (
              <g key={n} data-n={n}><circle cx={X} cy="55.4" r="1.2" fill={C.gold} stroke={C.goldDark} strokeWidth=".5" /><path d={`M${X - 2.6} 61.6q2.6-5.4 5.2 0z`} fill={u('gold')} stroke={C.goldDark} strokeWidth=".6" strokeLinejoin="round" /><g fill={C.gold}><circle cx={X - 1.9} cy="62.6" r=".55" /><circle cx={X} cy="63.1" r=".55" /><circle cx={X + 1.9} cy="62.6" r=".55" /></g></g>
            ))}
            {eyes}{brows}
            {/* little nose and a gold nose stud */}
            <path d="M60.4 51.6q1 1.6-.6 2.2" stroke={C.skinShade} strokeWidth="1.2" strokeLinecap="round" fill="none" />
            <circle cx="62.2" cy="53" r=".8" fill={C.goldHi} stroke={C.goldDark} strokeWidth=".3" />
            <g data-n="mouth">{mouth}</g>
            <g data-n="grin" opacity="0">{grin(true)}</g>
            <ellipse data-n="talk" cx="60" cy="58.8" rx="2.8" ry="1" fill={C.mouth} stroke={C.line} strokeWidth=".9" style={{ opacity: 0 }} />
            {/* a small gold tiara with a ruby */}
            <path d="M49 26.2Q60 22.6 71 26.2L72.6 18.2L67.2 21.4L64.8 15.2L60 18.8L55.2 15.2L52.8 21.4L47.4 18.2z" fill={u('gold')} stroke={C.goldDark} strokeWidth="1" strokeLinejoin="round" />
            <path d="M60 18.6l2.6 2.8-2.6 2.8-2.6-2.8z" fill="#d1132e" stroke={C.goldDark} strokeWidth=".7" />
            <circle cx="59.3" cy="20.4" r=".55" fill="#ffd3da" />
          </g>
        </g>

        {/* the saree over her lap, sitting in the lotus */}
        <path d="M44.6 84Q30.6 90 30.4 100.6Q60 109.4 89.6 100.6Q89.4 90 75.4 84Q60 89 44.6 84z" fill={u('sari')} {...ln} />
        <path d="M60 88.4l-3 12.6M60 88.4v13.4M60 88.4l3 12.6" stroke={C.sareeDeep} strokeWidth=".9" opacity=".55" fill="none" />
        <path d="M31.6 99.8Q60 107.6 88.4 99.8" stroke={u('gold')} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <g fill={C.goldHi}><circle cx="41" cy="95.6" r=".9" /><circle cx="51" cy="98.6" r=".9" /><circle cx="69" cy="98.6" r=".9" /><circle cx="79" cy="95.6" r=".9" /></g>
        {/* the front petals of the lotus */}
        {[[36, 112, -36, 15], [84, 112, 36, 15], [46.4, 113.6, -15, 14.6], [73.6, 113.6, 15, 14.6], [60, 114.4, 0, 14]].map(([x, y, d, l]) => petal(x!, y!, d!, l!, 'pf', 'f' + x))}

        {/* the kalash: fills as the savings goals fill, bumps when a coin lands */}
        <g data-n="kalash" data-fill={f > 0.01 ? Math.round(f * 100) : undefined}>
          <path d={KALASH} fill="#d0703f" stroke={C.line} strokeWidth="1.1" strokeLinejoin="round" />
          {f > 0.01 ? <g clipPath={u('k')}><rect x="90" y={level} width="30" height="30" fill="#f6cf55" /><path d={`M90 ${level}h30`} stroke="#fff3c4" strokeWidth=".9" /></g> : null}
          <path d="M99.6 98q7.4 3 14.8 0" stroke={u('gold')} strokeWidth="1.9" fill="none" />
          <path d="M104.4 91.2q-4.4-6 0-9.4q3.2 4.4 0 9.4zM109.6 91.2q4.4-6 0-9.4q-3.2 4.4 0 9.4z" fill="#3aa356" stroke={C.leafDeep} strokeWidth=".6" />
        </g>
        </g>
        {/* the new pictures (9 Dec 2026) */}
        <HelperArt who="nidhi" mood={mood} outfit={outfitOf('nidhi')} video={video} lively={lively} />

        {deco === 'diya' ? <g data-deco="diya"><ellipse cx="11" cy="105" rx="11" ry="7" fill="#ffb020" opacity=".22" /><path d="M3 106q8 6 16 0z" fill="#d0703f" stroke={C.line} strokeWidth=".9" /><path d="M11 105q-3.2-4.8 0-10.6q3.2 5.8 0 10.6z" fill="#ffb020" /><path d="M11 104q-1.4-2.4 0-5q1.4 2.6 0 5z" fill="#fff3c4" /></g> : null}
        {deco === 'colours' ? <g data-deco="colours" opacity=".6"><circle cx="20" cy="88" r="3.4" fill="#ff4fa3" /><circle cx="100" cy="62" r="3" fill="#2ecc71" /><circle cx="92" cy="30" r="2.8" fill="#ffd43b" /><circle cx="26" cy="36" r="2.8" fill="#4dabf7" /></g> : null}
        {deco === 'tricolour' ? <g data-deco="tricolour"><rect x="5" y="91" width="11" height="2.8" rx="1" fill="#ff9933" /><rect x="5" y="93.8" width="11" height="2.8" fill="#fff" /><rect x="5" y="96.6" width="11" height="2.8" rx="1" fill="#138808" /><circle cx="10.5" cy="95.2" r=".9" fill="#000080" /></g> : null}
        {deco === 'kite' ? <g data-deco="kite" transform="translate(-92 2)"><path d="M106 6l8 10-8 12-8-12z" fill="#ff7a1a" stroke="#c2410c" strokeWidth=".8" /><path d="M106 6v22M98 16h16" stroke="#c2410c" strokeWidth=".6" /></g> : null}
      </g>

      {/* coins from her palm to the kalash: still, two shown mid-fall; moving, the engine drops them one by one */}
      <g data-n="restCoins"><g transform="translate(90.4 79)">{coin}</g><g transform="translate(98.6 87.6) scale(.6 1)">{coin}</g></g>
      {[0, 1, 2].map((i) => <g key={i} data-n={'coin' + i} opacity="0">{coin}</g>)}
      {/* little hearts that float up now and then */}
      {[0, 1].map((i) => <path key={i} d={heart} data-n={'heart' + i} fill="#ff5d8f" stroke="#c2185b" strokeWidth=".5" opacity="0" />)}

      {mood === 'think' ? <g data-n="extra" fill="#0e7c6f"><circle cx="86" cy="30" r="2.2" /><circle cx="93" cy="23" r="3" /><circle cx="101" cy="14" r="4" /></g> : null}
      {mood === 'cheer' ? <g stroke="#e0a91f" strokeWidth="2.2" strokeLinecap="round"><path d="M14 28l5 3M16 16l3 7M28 9l2 8" /><path d="M106 34l-5 3M102 20l-3 6" /></g> : null}
      {mood === 'worry' ? <path d="M80 34q3 4.4 0 7q-3-2.6 0-7z" fill="#5aa9e6" stroke="#2f7fc1" strokeWidth=".5" /> : null}
    </svg>
  );
}

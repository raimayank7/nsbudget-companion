/* Nidhi (owner 7 Dec 2026: "an optional assistant Nidhi like Gullu, a small female figure like Goddess Lakshmi", chosen in Settings).
   Drawn for NSBudget: a small figure in a red and gold saree with a gold crown, seated on a pink lotus, a lotus in her left hand
   and her right hand raised in blessing, with gold coins falling from it into a kalash. The kalash fills as the savings goals fill.
   She shares Gullu's motion engine (the same data-p parts), but kept respectful: no party hat, no Santa hat, no sneezing,
   no snoring Zs; at festivals only a diya, a kite or colours. */
import { useId } from 'react';
import type { Look } from '../core/festival';
import { useLife, coinSign, type Cue, type Mood } from './Gullu';

const ink = '#3b2418';
const skin = '#f2c29b';
const arm = '#e9b083';
const gold = '#e7b53c';
const goldDark = '#a87a14';
const red = '#c8102e';
const KALASH = 'M100 94q-1-3 3-4h6q4 1 3 4q5 3 5 8q0 8-11 8t-11-8q0-5 5-8z';

export function Nidhi({ mood = 'happy', size = 96, label, poke = 0, lively = false, look, cue, talking = false, walker, fill = 0, deco }: { mood?: Mood; size?: number; label?: string; poke?: number; lively?: boolean; look?: { x: number; y: number } | null; cue?: Cue | null; talking?: boolean; hat?: boolean; walker?: React.RefObject<HTMLElement | null>; fill?: number; deco?: Look | null }) {
  const { ref, tap } = useLife(mood, poke, lively, cue, talking, walker);
  const clip = 'nk' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const f = Math.max(0, Math.min(1, fill));
  const level = 110 - f * 20;
  const eyes = mood === 'sleep'
    ? <g stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none"><path d="M50 60q3 2.6 6 0" /><path d="M64 60q3 2.6 6 0" /></g>
    : mood === 'cheer'
      ? <g stroke={ink} strokeWidth="2.2" strokeLinecap="round" fill="none"><path d="M50 61q3-4.4 6 0" /><path d="M64 61q3-4.4 6 0" /></g>
      : <g className="g-look"><g className="g-eyes" data-p="eyes">
        <ellipse cx="53" cy="59.5" rx="2.6" ry="3.3" fill={ink} /><ellipse cx="67" cy="59.5" rx="2.6" ry="3.3" fill={ink} />
        <circle cx="54" cy="58.4" r=".9" fill="#fff" /><circle cx="68" cy="58.4" r=".9" fill="#fff" />
        <path d="M50 57.6l-1.6-1.2M70 57.6l1.6-1.2" stroke={ink} strokeWidth="1" strokeLinecap="round" />
      </g></g>;
  const lips = '#a3343a';
  const mouth = {
    wave: <path d="M56.5 66q3.5 3.2 7 0" />, happy: <path d="M56.5 66q3.5 3.2 7 0" />, think: <path d="M57.5 67.2h5" />,
    cheer: <path d="M55.5 65.5q4.5 6 9 0z" fill={lips} />, worry: <path d="M56.5 68q3.5-2.6 7 0" />, sleep: <path d="M58 67q2 1.4 4 0" />,
  }[mood];
  const brows = mood === 'worry' ? <g stroke={ink} strokeWidth="1.4" strokeLinecap="round" fill="none"><path d="M49 54l6-2" /><path d="M71 54l-6-2" /></g>
    : <g stroke={ink} strokeWidth="1.2" strokeLinecap="round" fill="none" opacity=".8"><path d="M49.5 54.2q3.5-2 7 0" /><path d="M63.5 54.2q3.5-2 7 0" /></g>;
  return (
    <svg ref={ref} onPointerDown={tap} data-who="nidhi" style={look ? ({ '--lx': `${(look.x * 2).toFixed(2)}px`, '--ly': `${(look.y * 1.4).toFixed(2)}px` } as React.CSSProperties) : undefined} className={'gullu nidhi g-' + mood + (look ? ' g-looking' : '')} width={size} height={size} viewBox="0 0 120 120" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <ellipse cx="60" cy="113" rx="34" ry="4.5" fill="#000" opacity=".12" className="g-shadow" data-p="shadow" />
      {mood === 'cheer' ? <circle cx="60" cy="58" r="40" fill="#ffd77a" opacity=".22" /> : null}
      <g className="g-hop" data-p="hop"><g className="g-body" data-p="body">
        {/* the lotus she sits on */}
        <path d="M18 106q6-16 20-11q4-11 14-12q8 0 8 9q0-9 8-9q10 1 14 12q14-5 20 11z" fill="#f6a5c5" stroke="#d9558a" strokeWidth="1" />
        {/* feet, peeping out under the saree */}
        <ellipse data-p="footL" cx="50" cy="104" rx="6" ry="3" fill={skin} /><ellipse data-p="footR" cx="70" cy="104" rx="6" ry="3" fill={skin} />
        {/* hair behind, down to the shoulders */}
        <path d="M39 60q0-24 21-24t21 24v18q-5 5-10 0V64H49v14q-5 5-10 0z" fill="#2a1a12" />
        {/* the saree */}
        <path d="M37 79q23-10 46 0l13 22q-36 9-72 0z" fill={red} />
        <path d="M26 101q34 8.6 68 0" stroke={gold} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M45 77q16 6 34 24" stroke={gold} strokeWidth="3.6" fill="none" strokeLinecap="round" />
        <path d="M48 79q15 6 31 21" stroke="#f3d27a" strokeWidth="1" fill="none" strokeDasharray="1.5 2.5" />
        {/* neck and necklace */}
        <path d="M55 70h10v8q-5 3-10 0z" fill={skin} />
        <path d="M51 77q9 7 18 0" stroke={gold} strokeWidth="2.2" fill="none" />
        <circle cx="60" cy="81.5" r="2.2" fill={red} stroke={gold} strokeWidth="1" />
        {/* the kalash, filling with gold as the savings goals fill */}
        <g data-fill={f > 0.01 ? Math.round(f * 100) : undefined}>
          <path d={KALASH} fill="#c8663a" stroke="#8a3d1c" strokeWidth=".9" />
          {f > 0.01 ? <><clipPath id={clip}><path d={KALASH} /></clipPath>
            <g clipPath={`url(#${clip})`}><rect x="90" y={level} width="30" height="30" fill="#f2c94c" opacity=".85" /></g></> : null}
          <path d="M99 97q7 3 14 0" stroke={gold} strokeWidth="1.6" fill="none" />
          <path d="M103 90q-3-6 1-8q2 4-1 8zM109 90q3-6-1-8q-2 4 1 8z" fill="#2f9e44" />
        </g>
        {/* gold coins falling from her hand */}
        <g fill={gold} stroke={goldDark} strokeWidth=".7"><ellipse cx="107" cy="78" rx="2.6" ry="1.4" /><ellipse cx="105" cy="84.5" rx="2.4" ry="1.3" /></g>
        {/* left arm with a lotus, right arm raised in blessing */}
        <g className="g-arm-l" data-p="armL">
          <path d="M38 82q-14 1-22-10" stroke={arm} strokeWidth="5.5" strokeLinecap="round" fill="none" />
          <path d="M20 77l-2.4 2" stroke={gold} strokeWidth="2.4" strokeLinecap="round" />
          <g transform="translate(12 64)"><path d="M0 6q-6-6 0-13q6 7 0 13z" fill="#f6a5c5" stroke="#d9558a" strokeWidth=".7" /><path d="M0 6q-8-1-8-8q6 0 8 8zM0 6q8-1 8-8q-6 0-8 8z" fill="#f48cb5" stroke="#d9558a" strokeWidth=".7" /></g>
        </g>
        <g className="g-arm-r" data-p="armR">
          <path d={mood === 'think' ? 'M82 82q4 8-12 6' : 'M82 82q14 1 22-10'} stroke={arm} strokeWidth="5.5" strokeLinecap="round" fill="none" />
          {mood === 'think' ? null : <><path d="M100 77l2.4 2" stroke={gold} strokeWidth="2.4" strokeLinecap="round" /><ellipse cx="105.5" cy="68.5" rx="3.6" ry="4.6" fill={arm} /></>}
        </g>
        {/* face */}
        <circle cx="60" cy="59" r="14.5" fill={skin} />
        <path d="M45.6 56q2-14 14.4-14.6q12.4.6 14.4 14.6q-6-7-14.4-7.4q-8.4.4-14.4 7.4z" fill="#2a1a12" />
        <circle cx="51" cy="65" r="3.2" fill="#f08a7e" opacity=".45" /><circle cx="69" cy="65" r="3.2" fill="#f08a7e" opacity=".45" />
        <circle cx="60" cy="51.6" r="1.4" fill={red} />
        <circle cx="45.4" cy="64" r="1.8" fill={gold} /><circle cx="74.6" cy="64" r="1.8" fill={gold} />
        {eyes}{brows}
        <g data-p="mouth" stroke={lips} strokeWidth="2" strokeLinecap="round" fill="none">{mouth}</g>
        <ellipse data-p="talk" cx="60" cy="66.6" rx="3.6" ry="1" fill={lips} style={{ opacity: 0 }} />
        {/* the crown, with a coin at its centre (the coin jingles like Gullu's) */}
        <path d="M45 46l2.4-11 6 6 6.6-10 6.6 10 6-6 2.4 11q-15-4-30 0z" fill={gold} stroke={goldDark} strokeWidth=".9" strokeLinejoin="round" />
        <circle cx="50" cy="43" r="1.2" fill={red} /><circle cx="70" cy="43" r="1.2" fill={red} />
        <g className="g-coin" data-p="coin"><g transform="translate(60 27) scale(.62) translate(-60 -15)"><circle cx="60" cy="15" r="7.5" fill="#f2d27a" stroke={goldDark} strokeWidth="2" />{coinSign()}</g></g>
        {/* festival looks, kept small and respectful */}
        {deco === 'diya' ? <g data-deco="diya"><ellipse cx="14" cy="103" rx="13" ry="9" fill="#ffb020" opacity=".18" /><path d="M4 104q10 8 20 0z" fill="#c8663a" stroke="#8a3d1c" strokeWidth=".8" /><path d="M14 103q-3.6-5.4 0-12q3.6 6.6 0 12z" fill="#ffb020" /><path d="M14 102q-1.6-2.6 0-5.4q1.6 2.8 0 5.4z" fill="#fff3c4" /></g> : null}
        {deco === 'colours' ? <g data-deco="colours" opacity=".55"><circle cx="30" cy="92" r="4" fill="#ff4fa3" /><circle cx="90" cy="92" r="3.6" fill="#2ecc71" /><circle cx="84" cy="40" r="3" fill="#ffd43b" /><circle cx="36" cy="40" r="3" fill="#4dabf7" /></g> : null}
        {deco === 'tricolour' ? <g data-deco="tricolour"><rect x="6" y="96" width="12" height="3" rx="1" fill="#ff9933" /><rect x="6" y="99" width="12" height="3" fill="#fff" /><rect x="6" y="102" width="12" height="3" rx="1" fill="#138808" /><circle cx="12" cy="100.5" r="1" fill="#000080" /></g> : null}
        {deco === 'kite' ? <g data-deco="kite" transform="translate(-90 0)"><path d="M106 6l8 10-8 12-8-12z" fill="#ff7a1a" stroke="#c2410c" strokeWidth=".8" /><path d="M106 6v22M98 16h16" stroke="#c2410c" strokeWidth=".6" /></g> : null}
      </g></g>
      {mood === 'think' ? <g className="g-dots" data-p="extra" fill="#0e7c6f"><circle cx="92" cy="40" r="2.6" /><circle cx="100" cy="32" r="3.4" /><circle cx="109" cy="22" r="4.4" /></g> : null}
      {mood === 'cheer' ? <g className="g-spark" stroke="#c4952f" strokeWidth="2.6" strokeLinecap="round"><path d="M12 30l5 3M14 18l3 7M26 12l2 8" /><path d="M108 36l-5 3M104 24l-3 6" /></g> : null}
      {mood === 'worry' ? <path className="g-drop" d="M84 46q3.4 5 0 8q-3.4-3 0-8z" fill="#5aa9e6" /> : null}
    </svg>
  );
}

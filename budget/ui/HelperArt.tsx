/* The helper's pictures inside its SVG (see artPose.ts). The mood's picture loads first; the other poses follow a moment later,
   only when movement is on (with movement off the helper never changes pose). When the first picture has loaded, the SVG gets
   data-art and the drawn figure hides (CSS); if it cannot load, the drawn figure simply stays.
   outfit (9 Dec 2026): an outfit earned with the streak has its own five poses (core/wardrobe.ts OUTFIT_POSES); if its first
   picture cannot load, the helper goes back to its everyday look. */
import { useEffect, useState } from 'react';
import FACE from '../data/facepatch.json';
import ARMS from '../data/armparts.json';
import CLIPS from '../data/clips.json';
import COINS from '../data/coins.json';
import type { ReactNode } from 'react';

type Arm = [number, number, number, number, number, number];
import { POSES, artUrl, firstPose, type Who } from './artPose';
import { OUTFIT_POSES } from '../core/wardrobe';
import { setOutfit } from './wardrobe';

const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HelperArt({ who, mood, outfit = '', coin }: { who: Who; mood: string; outfit?: string; coin?: ReactNode }) {
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (all || calm()) return;
    const t = window.setTimeout(() => setAll(true), 1200);
    return () => window.clearTimeout(t);
  }, [all]);
  const set = outfit ? OUTFIT_POSES : POSES[who];
  const want = firstPose(mood);
  const first = set.includes(want) ? want : 'happy';
  /* Gullu's resting picture cut into the pot and two arms (scripts/arm_layers.py, owner 9 Dec 2026), so the motion engine can
     really wave, cheer and shiver: then the wave picture is not used, the arm moves instead */
  const arms = who === 'gullu' ? (ARMS as unknown as Record<string, Record<string, Arm>>)[outfit ? `gullu-${outfit}` : 'gullu'] : undefined;
  const start = arms && first === 'wave' ? 'happy' : first;
  const list = all ? set : [start];
  const name = outfit ? `${outfit}-` : '';
  /* blinking and talking change only the eyes or the mouth (owner 9 Dec 2026: "looks like picture switching", then "dark circles"):
     small face pictures made by scripts/face_patches.py lie over the resting picture and fade in and out */
  /* a gentle 'alive' moment now and then (LivePortrait clip of the head, owner 9 Dec 2026): loaded with the other poses */
  const clip = (CLIPS as unknown as Record<string, number[]>)[outfit ? `${who}-${outfit}` : who];
  const patches = ((FACE as unknown as Record<string, [string, number, number, number, number][]>)[outfit ? `${who}-${outfit}` : who] ?? []);
  return (
    <g className="helper-art" data-outfit={outfit || undefined} /* Nidhi is slender and seated on a lotus, so she is drawn a little larger to look the same size as round Gullu (owner 9 Dec 2026) */ transform={who === 'nidhi' ? 'translate(60 117) scale(1.1) translate(-60 -117)' : 'translate(60 117) scale(1.12) translate(-60 -117)'}>
      {list.map((p) => (p === 'happy' && arms ? (
        <g key={name + p} data-pose="happy" data-arms="1" opacity={p === start ? 1 : 0}>
          <image href={`./helpers/parts/${who}-${name}body.webp`} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet"
            onLoad={p === start ? (e) => { const s = e.currentTarget.ownerSVGElement; if (s) s.dataset.art = '1'; } : undefined}
            onError={p === start ? (e) => { if (outfit) { setOutfit(who, ''); return; } const s = e.currentTarget.ownerSVGElement; if (s) delete s.dataset.art; } : undefined} />
          {(['armL', 'armR'] as const).map((k) => arms[k] ? <g key={k} data-artp={k} data-px={arms[k]![4]} data-py={arms[k]![5]}>
            <image href={`./helpers/parts/${who}-${name}${k}.webp`} x={arms[k]![0]} y={arms[k]![1]} width={arms[k]![2]} height={arms[k]![3]} preserveAspectRatio="none" /></g> : null)}
        </g>
      ) : (
        <image key={name + p} data-pose={p} href={artUrl(who, name + p)} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet" opacity={p === start ? 1 : 0}
          onLoad={p === start ? (e) => { const s = e.currentTarget.ownerSVGElement; if (s) s.dataset.art = '1'; } : undefined}
          onError={p === start ? (e) => { if (outfit) { setOutfit(who, ''); return; } const s = e.currentTarget.ownerSVGElement; if (s) delete s.dataset.art; } : (e) => { /* a pose without a picture: the helper uses its happy picture instead */ delete e.currentTarget.dataset.pose; e.currentTarget.style.opacity = '0'; }} />
      )))}
      {clip && all ? <image data-clip={clip[4]} href={`./helpers/clips/${who}-${name}alive.webp`} x={clip[0]} y={clip[1]} width={clip[2]} height={clip[3]} preserveAspectRatio="none" opacity={0} /> : null}
      {patches.map(([p, x, y, w, h]) => <image key={'face-' + name + p} data-patch={p} href={`./helpers/mask/${who}-${name}${p}.webp`} x={x} y={y} width={w} height={h} preserveAspectRatio="none" opacity={0} />)}
      {/* the currency sign on each picture's own coin (scripts/coin_spots.py, owner 9 Dec 2026: "sign is a little off"); the sign is
          drawn for a coin of radius 7.5 centred at (60, 15), so it is moved and sized to the coin found in that picture */}
      {coin ? list.map((p) => { const c = (COINS as unknown as Record<string, [number, number, number]>)[`${who}-${name}${p}`]; return c ? (
        <g key={'coin-' + name + p} data-coinpose={p} opacity={p === start ? 1 : 0} transform={`translate(${c[0]} ${c[1]}) scale(${(c[2] / 7.5).toFixed(3)}) translate(-60 -15)`}>{coin}</g>) : null; }) : null}
    </g>
  );
}

/* The helper's pictures inside its SVG (see artPose.ts). The mood's picture loads first; the other poses follow a moment later,
   only when movement is on (with movement off the helper never changes pose). When the first picture has loaded, the SVG gets
   data-art and the drawn figure hides (CSS); if it cannot load, the drawn figure simply stays.
   outfit (9 Dec 2026): an outfit earned with the streak has its own five poses (core/wardrobe.ts OUTFIT_POSES); if its first
   picture cannot load, the helper goes back to its everyday look. */
import { useEffect, useState } from 'react';
import { POSES, artUrl, firstPose, type Who } from './artPose';
import { OUTFIT_POSES } from '../core/wardrobe';
import { setOutfit } from './wardrobe';

const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HelperArt({ who, mood, outfit = '' }: { who: Who; mood: string; outfit?: string }) {
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (all || calm()) return;
    const t = window.setTimeout(() => setAll(true), 1200);
    return () => window.clearTimeout(t);
  }, [all]);
  const set = outfit ? OUTFIT_POSES : POSES[who];
  const want = firstPose(mood);
  const first = set.includes(want) ? want : 'happy';
  const list = all ? set : [first];
  const name = outfit ? `${outfit}-` : '';
  return (
    <g className="helper-art" data-outfit={outfit || undefined} /* Nidhi is slender and seated on a lotus, so she is drawn a little larger to look the same size as round Gullu (owner 9 Dec 2026) */ transform={who === 'nidhi' ? 'translate(60 117) scale(1.1) translate(-60 -117)' : 'translate(60 117) scale(1.12) translate(-60 -117)'}>
      {list.map((p) => (
        <image key={name + p} data-pose={p} href={artUrl(who, name + p)} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet" opacity={p === first ? 1 : 0}
          onLoad={p === first ? (e) => { const s = e.currentTarget.ownerSVGElement; if (s) s.dataset.art = '1'; } : undefined}
          onError={p === first ? (e) => { if (outfit) { setOutfit(who, ''); return; } const s = e.currentTarget.ownerSVGElement; if (s) delete s.dataset.art; } : (e) => { /* a pose without a picture: the helper uses its happy picture instead */ delete e.currentTarget.dataset.pose; e.currentTarget.style.opacity = '0'; }} />
      ))}
    </g>
  );
}

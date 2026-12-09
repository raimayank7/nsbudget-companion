/* The helper's pictures inside its SVG (see artPose.ts). The mood's picture loads first; the other poses follow a moment later,
   only when movement is on (with movement off the helper never changes pose). When the first picture has loaded, the SVG gets
   data-art and the drawn figure hides (CSS); if it cannot load, the drawn figure simply stays. */
import { useEffect, useState } from 'react';
import { POSES, artUrl, firstPose, type Who } from './artPose';

const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HelperArt({ who, mood }: { who: Who; mood: string }) {
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (all || calm()) return;
    const t = window.setTimeout(() => setAll(true), 1200);
    return () => window.clearTimeout(t);
  }, [all]);
  const first = firstPose(mood);
  const list = all ? POSES[who] : [first];
  return (
    <g className="helper-art" transform={who === 'nidhi' ? 'translate(7.5 11.7) scale(.875)' : undefined}>
      {list.map((p) => (
        <image key={p} data-pose={p} href={artUrl(who, p)} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet" opacity={p === first ? 1 : 0}
          onLoad={p === first ? (e) => { const s = e.currentTarget.ownerSVGElement; if (s) s.dataset.art = '1'; } : undefined}
          onError={p === first ? (e) => { const s = e.currentTarget.ownerSVGElement; if (s) delete s.dataset.art; } : undefined} />
      ))}
    </g>
  );
}

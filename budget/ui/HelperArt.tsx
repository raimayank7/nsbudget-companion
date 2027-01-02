/* Where the helper is drawn inside its SVG (owner 13 Dec 2026: one canvas, see helperStage.ts).
   - A helper that moves (Home stage, Helper tab, wardrobe, corner) is ONE canvas: the stage's director decides what it shows
     (a clip or a picture) and draws it frame by frame. The motion engines move the group around it (breathing, swaying, hops).
   - A helper that never moves (choosers, empty pages, the summary card) and every helper with movement turned off is ONE
     picture: its mood's pose.
   Until the first frame is ready, the last picture this helper showed in this visit stays (so a new mood never blinks out).
   outfit (9 Dec 2026): an outfit earned with the streak has its own poses (core/wardrobe.ts OUTFIT_POSES); if its first picture
   cannot load, the helper goes back to its everyday look. */
import { useEffect, useRef, useState } from 'react';
import { OUTFIT_POSES } from '../core/wardrobe';
import { outfitFailed } from './wardrobe';
import { HelperStage, POSES, artUrl, calm, canvasInSvg, clipKind, type Who } from './helperStage';

/* the last picture each helper showed in this visit (see above) */
const shown = new Map<string, string>();
export const artSeen = (who: Who): boolean => [...shown.keys()].some((k) => k.startsWith(who + ':'));

/* a slow or metered line: the places behind the helper load later (PlaceBg) */
export const slowNet = (): boolean => {
  const c = (navigator as unknown as { connection?: { effectiveType?: string; downlink?: number } }).connection;
  return !!c && (/(^|-)2g|3g/.test(c.effectiveType ?? '') || (typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 1.5));
};

/* lively = a helper that moves; video = it may use the clips (Home stage, Helper tab, wardrobe) */
export function HelperArt({ who, mood, outfit = '', video = false, lively = true }: { who: Who; mood: string; outfit?: string; video?: boolean; lively?: boolean }) {
  const g = useRef<SVGGElement>(null);
  const moving = lively && typeof document !== 'undefined' && !calm();
  const set = outfit ? OUTFIT_POSES : POSES[who];
  const first = set.includes(mood) ? mood : 'happy';
  const name = outfit ? `${outfit}-` : '';
  const holdKey = `${who}:${name}`;
  /* read once, when this copy appears: afterwards the canvas or picture is the only layer (no second figure behind it) */
  const [hold] = useState(() => shown.get(holdKey));
  const kind = moving && video ? clipKind() : '';
  /* the stage exists as soon as the canvas does (also before a motion engine starts) and remembers the first frame it drew */
  useEffect(() => {
    const el = g.current;
    const svg = el?.ownerSVGElement;
    if (!el || !svg || !moving) return;
    HelperStage.for(svg);
    const drawn = (e: Event): void => { shown.set(holdKey, (e as CustomEvent<string>).detail); };
    el.addEventListener('helper-drawn', drawn);
    return () => el.removeEventListener('helper-drawn', drawn);
  }, [moving, holdKey]);
  return (
    <g ref={g} className="helper-art" data-who={who} data-outfit={outfit || undefined} data-kind={kind || undefined}
      /* Nidhi is slender and seated on a lotus, so she is drawn a little larger to look the same size as round Gullu (owner 9 Dec 2026) */
      transform={who === 'nidhi' ? 'translate(60 117) scale(1.1) translate(-60 -117)' : 'translate(60 117) scale(1.12) translate(-60 -117)'}>
      {/* the last picture shown, kept until this copy's own first frame is drawn */}
      {hold ? <image data-hold="1" href={hold} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet" opacity={1} /> : null}
      {moving ? (
        <>
          {/* the helper's frame: the canvas covers it, and on Safari the canvas over the SVG follows it */}
          <rect data-anchor="1" x="0" y="0" width="120" height="120" fill="none" pointerEvents="none" />
          {canvasInSvg() ? (
            <foreignObject x="0" y="0" width="120" height="120" pointerEvents="none">
              <canvas data-stage="in" aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block' }} />
            </foreignObject>
          ) : null}
        </>
      ) : (
        <image data-pose={first} href={artUrl(who, name + first)} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet"
          onLoad={(e) => { const s = e.currentTarget.ownerSVGElement; if (s) s.dataset.art = '1'; shown.set(holdKey, artUrl(who, name + first)); e.currentTarget.ownerSVGElement?.querySelectorAll('[data-hold]').forEach((h) => h.setAttribute('opacity', '0')); }}
          onError={(e) => { if (outfit) { outfitFailed(who, outfit); return; } const s = e.currentTarget.ownerSVGElement; if (s) delete s.dataset.art; }} />
      )}
    </g>
  );
}

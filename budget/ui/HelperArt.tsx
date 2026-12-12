/* The helper's pictures inside its SVG (see artPose.ts). The mood's picture loads first; the other poses follow a moment later,
   only when movement is on (with movement off the helper never changes pose). When the first picture has loaded, the SVG gets
   data-art. The helpers are these pictures only: the old hand-drawn figures were removed (owner 12 Dec 2026).
   outfit (9 Dec 2026): an outfit earned with the streak has its own five poses (core/wardrobe.ts OUTFIT_POSES); if its first
   picture cannot load, the helper goes back to its everyday look. */
import { useEffect, useState } from 'react';
import FACE from '../data/facepatch.json';
import ARMS from '../data/armparts.json';
import CLIPS from '../data/clips.json';
import COINS from '../data/coins.json';
import VIDEOS from '../data/videos.json';
import type { ReactNode } from 'react';

type Arm = [number, number, number, number, number, number];
import { attachStack, clipBox, clipVideo, stackVideo } from './stackPlayer';
import { ONCE_CLIPS, POSES, artUrl, firstPose, type Who } from './artPose';
import { OUTFIT_POSES } from '../core/wardrobe';
import { setOutfit } from './wardrobe';

/* Once a helper's picture has shown in this visit, a new copy of the helper (a new mood makes one) starts with its pictures on and
   keeps the last picture on screen until its own first picture has loaded, so the helper never blinks out in between
   (owner 12 Dec 2026: "still old character look after 4-5 seconds"). */
const shown = new Map<string, string>();
export const artSeen = (who: Who): boolean => [...shown.keys()].some((k) => k.startsWith(who + ':'));
const loaded = (img: SVGElement, key: string, url: string): void => {
  shown.set(key, url);
  img.ownerSVGElement?.querySelectorAll('[data-hold]').forEach((h) => h.setAttribute('opacity', '0'));
};

const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;
/* a video with a see-through background (VP9 WebM with alpha): Chrome, Edge, Firefox and Android. iPhone, iPad and Safari cannot
   show the see-through part, so they keep the pictures; so do phones asking to save data */
const alphaVideo = (): boolean => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return false;
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua)) return false;
  if ((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData) return false;
  return !!document.createElement('video').canPlayType('video/webm; codecs="vp9"');
};

/* a slow or metered line (owner 10 Dec 2026: smooth on slow mobile connections): action clips then load only when first asked for */
export const slowNet = (): boolean => {
  const c = (navigator as unknown as { connection?: { effectiveType?: string; downlink?: number } }).connection;
  return !!c && (/(^|-)2g|3g/.test(c.effectiveType ?? '') || (typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 1.5));
};
/* the order people meet the clips in: talking and waving first, the rest after */
const CLIP_ORDER = ['talk', 'wave', 'cheer', 'surprise', 'proud', 'thumbs', 'bless', 'yawn', 'think', 'worry', 'sleep'];
/* give the action clips their files one at a time (each after the one before has loaded), unless the line is slow */
const loadClips = (g: Element): void => {
  if (slowNet()) return;
  const waiting = [...g.querySelectorAll('[data-actvideo]')].map((f) => clipVideo(f)).filter((v): v is HTMLVideoElement => !!v && !v.getAttribute('src') && !!v.dataset.src)
    .sort((x, y) => CLIP_ORDER.indexOf(clipBox(x)?.getAttribute('data-actvideo') ?? '') - CLIP_ORDER.indexOf(clipBox(y)?.getAttribute('data-actvideo') ?? ''));
  const v = waiting[0];
  if (!v) return;
  const next = (): void => { window.setTimeout(() => loadClips(g), 250); };
  v.addEventListener('loadeddata', next, { once: true });
  v.addEventListener('error', next, { once: true });
  v.src = v.dataset.src ?? '';
};

/* lively = a helper that moves (corner, Helper tab, wardrobe); a still one (choosers, empty pages, summary card) only ever shows
   its first picture, so it loads nothing more (owner 10 Dec 2026: smooth on slow connections) */
export function HelperArt({ who, mood, outfit = '', coin, video = false, lively = true }: { who: Who; mood: string; outfit?: string; coin?: ReactNode; video?: boolean; lively?: boolean }) {
  const [all, setAll] = useState(false);
  /* the other pose pictures: with a resting video they are only a backup, so they wait until it plays (or 6 s), leaving the slow
     line to the video first; without one they follow 1.2 s after the first picture as before */
  const [poses, setPoses] = useState(false);
  /* which clips this browser gets: see-through WebM (Chrome, Edge, Firefox, Android), or on iPhone, iPad and Safari the stacked
     MP4 joined by WebGL (stackPlayer.ts); none when saving data or with movement off */
  const kind = !video || typeof document === 'undefined' ? '' : alphaVideo() ? 'webm' : stackVideo() ? 'mp4' : '';
  const videoFirst = !!video && !!(VIDEOS as unknown as Record<string, unknown>)[outfit ? `${who}-${outfit}` : who] && !!kind;
  useEffect(() => {
    if (all || calm() || !lively) return;
    const t = window.setTimeout(() => setAll(true), 1200);
    return () => window.clearTimeout(t);
  }, [all]);
  useEffect(() => {
    if (poses || !all) return;
    const t = window.setTimeout(() => setPoses(true), videoFirst ? 6000 : 0);
    return () => window.clearTimeout(t);
  }, [all, poses]);
  const set = outfit ? OUTFIT_POSES : POSES[who];
  const want = firstPose(mood);
  const first = set.includes(want) ? want : 'happy';
  /* Gullu's resting picture cut into the pot and two arms (scripts/arm_layers.py, owner 9 Dec 2026), so the motion engine can
     really wave, cheer and shiver: then the wave picture is not used, the arm moves instead */
  const arms = who === 'gullu' ? (ARMS as unknown as Record<string, Record<string, Arm>>)[outfit ? `gullu-${outfit}` : 'gullu'] : undefined;
  const start = arms && first === 'wave' ? 'happy' : first;
  const list = poses ? set : [start];
  const name = outfit ? `${outfit}-` : '';
  /* blinking and talking change only the eyes or the mouth (owner 9 Dec 2026: "looks like picture switching", then "dark circles"):
     small face pictures made by scripts/face_patches.py lie over the resting picture and fade in and out */
  /* a gentle 'alive' moment now and then (LivePortrait clip of the head, owner 9 Dec 2026): loaded with the other poses */
  const clip = (CLIPS as unknown as Record<string, number[]>)[outfit ? `${who}-${outfit}` : who];
  /* the resting moment as a short Veo video (owner 10 Dec 2026: "smooth" helper on the Helper tab and in the wardrobe): only where
     asked (video), after the first pictures, for a look that has one (data/videos.json: its place on the 120 frame). The motion
     engine (artPose.ts) shows it while the helper rests and goes back to the pictures for talking, waving and other poses. */
  const vkey = outfit ? `${who}-${outfit}` : who;
  const vrec = (VIDEOS as unknown as Record<string, { box: number[]; v?: string; acts?: Record<string, { box: number[]; v?: string }> }>)[vkey];
  /* talking and waving as clips too (owner 10 Dec 2026: "action clips"): talk loops while she speaks, wave plays once */
  const acts = Object.entries(vrec?.acts ?? {});
  const vbox = vrec?.box;
  const vid = video && all && vbox && !calm() && !!kind;
  const stack = kind === 'mp4' ? attachStack : undefined;
  /* the stacked video itself stays nearly invisible: the canvas above the helper shows it */
  const vstyle = { width: '100%', height: '100%', display: 'block', pointerEvents: 'none' as const, opacity: 1 };
  const holdKey = `${who}:${name}`;
  const hold = shown.get(holdKey);
  const patches = ((FACE as unknown as Record<string, [string, number, number, number, number][]>)[outfit ? `${who}-${outfit}` : who] ?? []);
  return (
    <g className="helper-art" data-outfit={outfit || undefined} /* Nidhi is slender and seated on a lotus, so she is drawn a little larger to look the same size as round Gullu (owner 9 Dec 2026) */ transform={who === 'nidhi' ? 'translate(60 117) scale(1.1) translate(-60 -117)' : 'translate(60 117) scale(1.12) translate(-60 -117)'}>
      {/* the last picture shown, kept until this copy's own first picture has loaded */}
      {hold ? <image data-hold="1" href={hold} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet" opacity={1} /> : null}
      {list.map((p) => (p === 'happy' && arms ? (
        <g key={name + p} data-pose="happy" data-arms="1" opacity={p === start ? 1 : 0}>
          <image href={`./helpers/parts/${who}-${name}body.webp`} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet"
            onLoad={(e) => { const g = e.currentTarget.parentElement; if (g) g.dataset.ok = '1'; const s = e.currentTarget.ownerSVGElement; if (s && p === start) { s.dataset.art = '1'; loaded(e.currentTarget, holdKey, `./helpers/parts/${who}-${name}body.webp`); } }}
            onError={p === start ? (e) => { if (outfit) { setOutfit(who, ''); return; } const s = e.currentTarget.ownerSVGElement; if (s) delete s.dataset.art; } : undefined} />
          {(['armL', 'armR'] as const).map((k) => arms[k] ? <g key={k} data-artp={k} data-px={arms[k]![4]} data-py={arms[k]![5]}>
            <image href={`./helpers/parts/${who}-${name}${k}.webp`} x={arms[k]![0]} y={arms[k]![1]} width={arms[k]![2]} height={arms[k]![3]} preserveAspectRatio="none" /></g> : null)}
        </g>
      ) : (
        <image key={name + p} data-pose={p} href={artUrl(who, name + p)} x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet" opacity={p === start ? 1 : 0}
          onLoad={(e) => { e.currentTarget.dataset.ok = '1'; const s = e.currentTarget.ownerSVGElement; if (s && p === start) { s.dataset.art = '1'; loaded(e.currentTarget, holdKey, artUrl(who, name + p)); } }}
          onError={p === start ? (e) => { if (outfit) { setOutfit(who, ''); return; } const s = e.currentTarget.ownerSVGElement; if (s) delete s.dataset.art; } : (e) => { /* a pose without a picture: the helper uses its happy picture instead */ delete e.currentTarget.dataset.pose; e.currentTarget.style.opacity = '0'; }} />
      )))}
      {vid ? (
        <foreignObject ref={stack} data-video={vkey} x={vbox[0]} y={vbox[1]} width={vbox[2]} height={vbox[3]} style={{ opacity: 0 }}>
          <video src={`./helpers/video/${who}-${name}idle.${kind}?v=${vrec?.v ?? ''}`} muted loop playsInline autoPlay preload="auto" aria-hidden="true" tabIndex={-1}
            style={vstyle}
            onPlaying={(e) => { const f = clipBox(e.currentTarget) as HTMLElement | null; if (f) f.dataset.ok = '1'; const g = f?.parentElement; if (g) loadClips(g); setPoses(true); }}
            onError={(e) => { const f = clipBox(e.currentTarget) as HTMLElement | null; if (f) delete f.dataset.ok; }} />
        </foreignObject>
      ) : null}
      {vid ? acts.map(([a, r]) => (
        <foreignObject ref={stack} key={'act-' + a} data-actvideo={a} data-vkey={vkey} x={r.box[0]} y={r.box[1]} width={r.box[2]} height={r.box[3]} style={{ opacity: 0 }}>
          {/* no src yet: the clips load one after another once the resting clip plays (loadClips), so on a slow line the clip
              you see first is not fighting nine others for the same connection */}
          <video data-src={`./helpers/video/${who}-${name}${a}.${kind}?v=${r.v ?? ''}`} muted loop={!ONCE_CLIPS.has(a)} playsInline preload="auto" aria-hidden="true" tabIndex={-1}
            style={vstyle}
            onLoadedData={(e) => { const f = clipBox(e.currentTarget) as HTMLElement | null; if (f) f.dataset.ok = '1'; }}
            onError={(e) => { const f = clipBox(e.currentTarget) as HTMLElement | null; if (f) delete f.dataset.ok; }} />
        </foreignObject>
      )) : null}
      {clip && all && !vid ? <image data-clip={clip[4]} href={`./helpers/clips/${who}-${name}alive.webp`} x={clip[0]} y={clip[1]} width={clip[2]} height={clip[3]} preserveAspectRatio="none" opacity={0} /> : null}
      {patches.map(([p, x, y, w, h]) => <image key={'face-' + name + p} data-patch={p} href={`./helpers/mask/${who}-${name}${p}.webp`} x={x} y={y} width={w} height={h} preserveAspectRatio="none" opacity={0} />)}
      {/* the currency sign on each picture's own coin (scripts/coin_spots.py, owner 9 Dec 2026: "sign is a little off"); the sign is
          drawn for a coin of radius 7.5 centred at (60, 15), so it is moved and sized to the coin found in that picture */}
      {coin ? <g data-coinmove="1">{list.map((p) => { const c = (COINS as unknown as Record<string, [number, number, number]>)[`${who}-${name}${p}`]; return c ? (
        <g key={'coin-' + name + p} data-coinpose={p} opacity={p === start ? 1 : 0} transform={`translate(${c[0]} ${c[1]}) scale(${(c[2] / 7.5).toFixed(3)}) translate(-60 -15)`}>{coin}</g>) : null; })}</g> : null}
    </g>
  );
}

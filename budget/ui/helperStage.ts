/* The helper drawn on ONE canvas (owner 13 Dec 2026: "proper solution, not patching").

   Before, a helper was up to 30 layers (a picture per pose, eye and mouth pieces, an "alive" clip, a video player per clip and,
   on iPhone, a second canvas) each fading in and out on its own; two of them showing at once made every glitch: two figures, a
   see-through helper, a dark outline. Now:
   - the DIRECTOR (wanted()) is the only place that decides what the helper looks like at this moment: a clip (resting, talking,
     waving, cheering) or a picture (a mood or pose), plus the eye or mouth piece over the resting picture;
   - the RENDERER draws exactly that, one frame at a time, on one canvas. If what is wanted is not ready yet (a clip still
     loading), the canvas keeps showing what it showed, so the helper never disappears, flickers or shows twice;
   - clips play in hidden video decoders: only the ones the helper really uses, each loaded the first time it is needed (the
     browser keeps the file), at most two at a time; a decoder plays only while its clip is on the canvas;
   - Chrome, Edge, Firefox and Android draw the see-through WebM clips straight onto the canvas; iPhone, iPad and Safari get the
     stacked MP4 clips, joined into a see-through frame by a small WebGL step first. The canvas sits inside the helper's SVG, so
     the motion engines (gulluLife.ts, nidhiLife.ts) still breathe, sway and hop it; Safari draws canvases inside an SVG in the
     wrong place, so there the canvas sits over the SVG and follows the helper's exact position and tilt every frame.
   The motion engines talk to it through Poser (artPose.ts): play(), frame(), rest(). */

import VIDEOS from '../data/videos.json';
import FACE from '../data/facepatch.json';
import { OUTFIT_POSES } from '../core/wardrobe';
import { outfitFailed } from './wardrobe';

export type Who = 'gullu' | 'nidhi';
export const POSES: Record<Who, string[]> = {
  gullu: ['happy', 'blink', 'talk', 'wave', 'cheer', 'think', 'worry', 'surprise', 'proud', 'sleep', 'yawn', 'thumbs'],
  nidhi: ['happy', 'blink', 'talk', 'wave', 'cheer', 'think', 'worry', 'surprise', 'proud', 'sleep', 'yawn', 'bless'],
};
export const artUrl = (who: Who, pose: string): string => `./helpers/${who}-${pose}.webp`;
/* clips kept as video (owner 13 Dec 2026): resting, talking, waving, cheering; every other mood or moment is its picture */
export const KEEP_CLIPS = ['talk', 'wave', 'cheer'];
export const ONCE_CLIPS = new Set(['wave', 'cheer']);
/* the picture for each action, and how long it shows (ms) */
const ACTS: Record<string, [string, number]> = {
  wave: ['wave', 2200], thumbs: ['thumbs', 1500], cheer: ['cheer', 1700], worry: ['worry', 1700], surprise: ['surprise', 1200],
  proud: ['proud', 1600], yawn: ['yawn', 1700], stretch: ['cheer', 1500], dance: ['cheer', 1800], jingle: ['bless', 1500],
  point: ['wave', 1500], peek: ['wave', 1400], look: ['think', 1800],
};
/* a pose this character has no picture for */
const ALIAS: Record<string, string> = { thumbs: 'bless', bless: 'thumbs' };

type Vid = { box: number[]; v?: string; dur?: number; acts?: Record<string, Vid> };
type Patch = [string, number, number, number, number];

const isWebKit = (): boolean => {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua));
};
const saveData = (): boolean => !!(navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData;
/* which clips this browser can draw: see-through WebM, the stacked MP4 (WebKit), or none (saving data) */
/* asked once: Safari allows only a few WebGL contexts and drops the oldest, which may be the one drawing the helper */
let gl1: boolean | null = null;
const hasGl = (): boolean => { if (gl1 === null) { try { gl1 = !!document.createElement('canvas').getContext('webgl'); } catch { gl1 = false; } } return gl1; };
export function clipKind(): '' | 'webm' | 'mp4' {
  if (typeof document === 'undefined' || saveData()) return '';
  const v = document.createElement('video');
  if (!isWebKit() && v.canPlayType('video/webm; codecs="vp9"')) return 'webm';
  if (v.canPlayType('video/mp4; codecs="avc1.4D401E"')) return hasGl() ? 'mp4' : '';
  return '';
}
export const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;
/* the canvas goes inside the SVG except on WebKit (see the top) */
export const canvasInSvg = (): boolean => !isWebKit();

/* ---- pictures: loaded once per page, shared by every helper ---- */
const pics = new Map<string, HTMLImageElement & { ok?: boolean; bad?: boolean }>();
/* a picture that failed while offline is tried again when the line is back */
globalThis.addEventListener?.('online', () => { for (const [url, i] of pics) if (i.bad) pics.delete(url); });
function pic(url: string): HTMLImageElement & { ok?: boolean; bad?: boolean } {
  let i = pics.get(url);
  if (!i) {
    i = new Image() as HTMLImageElement & { ok?: boolean; bad?: boolean };
    i.decoding = 'async';
    const im = i;
    im.onload = () => { void im.decode().catch(() => undefined).finally(() => { im.ok = true; }); };
    im.onerror = () => { im.bad = true; };
    i.src = url;
    pics.set(url, i);
  }
  return i;
}

/* ---- hidden video decoders, shared: at most two ---- */
type Dec = { url: string; v: HTMLVideoElement; used: number; ready: boolean; failed?: number };
const decs: Dec[] = [];
let shelf: HTMLElement | null = null;
/* the clip each helper has on its canvas now: never let go while it is shown */
const showing = new Map<object, string>();
/* an open decoder, or none: looking never loads anything */
const found = (url: string): Dec | null => decs.find((x) => x.url === url) ?? null;
/* load a clip: at most two decoders, the clip on the canvas and the next one. To make room, the one used longest ago that no
   helper is showing is let go (the browser keeps its file, so it comes back quickly). With no room, nothing loads now. */
function decoder(url: string, loop: boolean): Dec | null {
  const d = found(url);
  if (d) {
    d.used = performance.now();
    if (d.failed && d.used - d.failed > 10_000) { d.failed = 0; d.v.load(); }   /* a clip that failed is tried again */
    return d;
  }
  const shown = new Set(showing.values());
  while (decs.length >= 2) {
    const free = decs.filter((x) => !shown.has(x.url));
    if (!free.length) return null;
    const old = free.reduce((a, b) => (a.used < b.used ? a : b));
    old.v.pause(); old.v.removeAttribute('src'); old.v.load(); old.v.remove();
    decs.splice(decs.indexOf(old), 1);
  }
  if (!shelf) {
    /* Safari only decodes a video that is on the screen: the decoders sit in a corner, too small and faint to see */
    shelf = document.createElement('div');
    shelf.setAttribute('aria-hidden', 'true');
    Object.assign(shelf.style, { position: 'fixed', left: '0', bottom: '0', width: '2px', height: '2px', overflow: 'hidden', opacity: '0.01', pointerEvents: 'none', zIndex: '-1' });
    document.body.appendChild(shelf);
  }
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.loop = loop; v.preload = 'auto';
  v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  Object.assign(v.style, { width: '320px', height: '320px', transform: 'scale(0.005)', transformOrigin: '0 0' });
  const nd: Dec = { url, v, used: performance.now(), ready: false };
  v.addEventListener('loadeddata', () => { nd.ready = true; });
  v.addEventListener('error', () => { nd.ready = false; nd.failed = performance.now(); });
  v.src = url;
  shelf.appendChild(v);
  decs.push(nd);
  return nd;
}

/* ---- the WebGL step for the stacked MP4 clips (picture on top, its see-through mask below) ---- */
const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FRAG = 'precision mediump float;uniform sampler2D t;varying vec2 v;void main(){vec3 c=texture2D(t,vec2(v.x,v.y*.5)).rgb;float m=texture2D(t,vec2(v.x,v.y*.5+.5)).r;float a=clamp((m-.06)/.88,0.,1.);gl_FragColor=vec4(min(c*(a/max(m,.06)),vec3(a)),a);}';
let joinCanvas: HTMLCanvasElement | null = null;
let joinGl: WebGLRenderingContext | null = null;
function joined(v: HTMLVideoElement): HTMLCanvasElement | null {
  if (!joinCanvas) {
    joinCanvas = document.createElement('canvas');
    joinCanvas.width = 320; joinCanvas.height = 320;
    const gl = joinCanvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (gl) {
      const sh = (type: number, src: string): WebGLShader => { const x = gl.createShader(type)!; gl.shaderSource(x, src); gl.compileShader(x); return x; };
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.clearColor(0, 0, 0, 0);
      /* a lost context is built afresh at the next frame */
      joinCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); joinCanvas = null; joinGl = null; });
      joinGl = gl;
    }
  }
  const gl = joinGl;
  if (!gl || !joinCanvas) return null;
  gl.viewport(0, 0, 320, 320);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return joinCanvas;
}

/* what the helper shows at one moment */
type Look = { clip: string } | { pic: string; patch?: string };

type Stage = SVGSVGElement & { __stage?: HelperStage };

export class HelperStage {
  /* director state */
  base = 'happy';
  private act = '';
  private until = 0;
  private once = '';
  private onceUntil = 0;
  private quietFrom = 0;
  private blink = false;
  private open = 0;
  /* renderer state */
  private shown: Look | null = null;
  private raf = 0;
  private drawnFirst = false;
  private overlay: HTMLCanvasElement | null = null;
  /* what the canvas shows now (clip address and time, or picture and piece): drawn again only when it changes */
  private lastKey = '';
  private sized = 0;

  static for(svg: SVGSVGElement): HelperStage {
    const s = svg as Stage;
    if (!s.__stage) s.__stage = new HelperStage(svg);
    return s.__stage;
  }
  private constructor(private svg: SVGSVGElement) {
    /* a new copy of the helper takes over at once: the canvas of a copy that has gone is removed now, not a frame later (Safari) */
    svg.parentElement?.querySelectorAll<HTMLCanvasElement>(':scope>canvas[data-stage="over"]').forEach((c) => { if (!(c as unknown as { __svg?: Element }).__svg?.isConnected) c.remove(); });
    this.raf = requestAnimationFrame(this.tick);
    document.addEventListener('visibilitychange', this.onVis);
  }

  /* what is on this helper right now, read from HelperArt's settings on the SVG */
  private get art(): SVGGElement | null { return this.svg.querySelector<SVGGElement>('.helper-art[data-who]'); }
  private get who(): Who { return (this.art?.dataset.who as Who) || 'gullu'; }
  private get outfit(): string { return this.art?.dataset.outfit ?? ''; }
  private get key(): string { return this.outfit ? `${this.who}-${this.outfit}` : this.who; }
  private get kind(): string { return this.art?.dataset.kind ?? ''; }
  private get poses(): string[] { return this.outfit ? OUTFIT_POSES : POSES[this.who]; }
  private picUrl(pose: string): string { return artUrl(this.who, (this.outfit ? this.outfit + '-' : '') + pose); }
  private patches(): Patch[] { return (FACE as unknown as Record<string, Patch[]>)[this.key] ?? []; }

  /* ---- the director ---- */
  private hasClip(name: string): boolean {
    if (!this.kind || calm()) return false;
    const rec = (VIDEOS as unknown as Record<string, Vid>)[this.key];
    if (!rec) return false;
    return name === 'idle' ? true : KEEP_CLIPS.includes(name) && !!rec.acts?.[name];
  }
  private clipUrl(name: string): string {
    const rec = (VIDEOS as unknown as Record<string, Vid>)[this.key];
    const r = name === 'idle' ? rec : rec?.acts?.[name];
    return `./helpers/video/${this.who}-${this.outfit ? this.outfit + '-' : ''}${name}.${this.kind}?v=${r?.v ?? ''}`;
  }
  /* load: only the director's next clip and a wave or cheer action ask for one; find: everything else only looks */
  private load(name: string): Dec | null { return this.hasClip(name) ? decoder(this.clipUrl(name), !ONCE_CLIPS.has(name)) : null; }
  private find(name: string): Dec | null { return this.hasClip(name) ? found(this.clipUrl(name)) : null; }
  private havePose(p: string): boolean { return this.poses.includes(p) && !pic(this.picUrl(p)).bad; }
  private pick(p: string): string {
    if (this.havePose(p)) return p;
    const a = ALIAS[p];
    if (a && this.havePose(a)) return a;
    if (this.havePose(this.base)) return this.base;
    return 'happy';
  }

  /* the one decision: what the helper looks like now */
  private wanted(now: number): Look {
    /* speaking takes over from a wave or cheer clip */
    if (this.once && this.open > 0.05) { this.find(this.once)?.v.pause(); this.onceUntil = 0; }
    if (this.once && now < this.onceUntil) return { clip: this.once };
    this.once = '';
    const pose = this.pick(now < this.until ? this.act : this.base);
    const resting = pose === 'happy';
    if (this.open > 0.05) this.quietFrom = now + 700;
    const speaking = now < this.quietFrom;
    if (resting && speaking && this.hasClip('talk')) return { clip: 'talk' };
    if (resting && !speaking && this.hasClip('idle')) return { clip: 'idle' };
    if (resting) {
      const has = (p: string): boolean => this.patches().some((x) => x[0] === p);
      if (this.open > 0.3) return has('talk') ? { pic: 'happy', patch: 'talk' } : { pic: this.pick('talk') };
      if (this.blink) return has('blink') ? { pic: 'happy', patch: 'blink' } : { pic: this.pick('blink') };
    }
    return { pic: pose };
  }

  /* an action asks for its clip or picture for a moment; true when a clip plays it (the figure then does not move its arm) */
  play(action: string, now: number): boolean {
    const x = ACTS[action];
    if (!x) return false;
    /* a new action takes over from a wave or cheer clip still playing: with one canvas there is never a moment showing both */
    if (this.once && now < this.onceUntil) { this.find(this.once)?.v.pause(); this.once = ''; this.onceUntil = 0; }
    /* only a real wave or cheer plays its clip; small moments that borrow the pose (a stretch, a point) show the picture */
    if (action === x[0] && ONCE_CLIPS.has(action) && ['happy', action].includes(this.pick(this.base)) && this.hasClip(action)) {
      const d = this.load(x[0]);
      if (d?.ready) {
        try { d.v.currentTime = 0; } catch { /* not ready */ }
        void d.v.play().catch(() => undefined);
        const rec = (VIDEOS as unknown as Record<string, Vid>)[this.key]?.acts?.[x[0]];
        this.once = x[0];
        this.onceUntil = now + (rec?.dur ?? x[1] / 1000) * 1000;
        return true;
      }
      /* still loading: this time the picture plays; next time the clip */
    }
    this.act = x[0];
    this.until = now + x[1];
    return false;
  }
  /* every frame of the motion engine: blinking and the mouth */
  frame(blink: boolean, open: number): void { this.blink = blink; this.open = open; }
  /* back to rest when the motion engine settles */
  rest(): void { this.act = ''; this.until = 0; this.blink = false; this.open = 0; }

  /* ---- the renderer ---- */
  private ready(l: Look): boolean {
    if ('clip' in l) { const d = this.find(l.clip); return !!d?.ready && d.v.readyState >= 2; }
    const p = pic(this.picUrl(l.pic));
    if (!p.ok) return false;
    if (l.patch) { const pt = this.patches().find((x) => x[0] === l.patch); return !pt || !!pic(this.patchUrl(l.patch)).ok; }
    return true;
  }
  private patchUrl(p: string): string { return `./helpers/mask/${this.who}-${this.outfit ? this.outfit + '-' : ''}${p}.webp`; }

  private canvas(): HTMLCanvasElement | null {
    const inside = this.svg.querySelector<HTMLCanvasElement>('canvas[data-stage]');
    if (inside) return inside;
    if (!this.art) return null;
    if (!this.overlay) {
      const host = this.svg.parentElement;
      if (!host) return null;
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      const c = document.createElement('canvas');
      c.dataset.stage = 'over';
      (c as unknown as { __svg?: Element }).__svg = this.svg;
      c.setAttribute('aria-hidden', 'true');
      Object.assign(c.style, { position: 'absolute', left: '0', top: '0', width: '120px', height: '120px', transformOrigin: '0 0', pointerEvents: 'none' });
      host.appendChild(c);
      this.overlay = c;
    }
    return this.overlay;
  }

  private tick = (): void => {
    if (!this.svg.isConnected) { this.stop(); return; }
    this.raf = requestAnimationFrame(this.tick);
    const anchor = this.svg.querySelector<SVGGraphicsElement>('[data-anchor]');
    const c = this.canvas();
    if (!anchor || !c) {
      /* movement turned off: nothing is drawn, so nothing plays on unseen and no canvas stays over the picture */
      if (this.shown) {
        this.shown = null; this.lastKey = '';
        showing.delete(this);
        this.pauseUnshown();
        this.overlay?.remove(); this.overlay = null;
      }
      return;
    }
    const now = performance.now();
    const want = this.wanted(now);
    /* start loading what is wanted (and the next likely clips) so it is ready when asked */
    if ('clip' in want) { if (!this.shown || !('clip' in this.shown) || this.shown.clip !== want.clip) this.load(want.clip); } else pic(this.picUrl(want.pic));
    if (this.ready(want)) this.shown = want;
    else {
      if (this.shown && !this.ready(this.shown)) this.shown = null;
      /* the clip wanted is not there (loading, offline): a finished wave or worry picture gives way to the resting one */
      const rest: Look = { pic: this.pick(this.base) };
      if ('clip' in want && this.shown && 'pic' in this.shown && this.shown.pic !== rest.pic && this.ready(rest)) this.shown = rest;
    }
    if (!this.shown) {
      /* nothing ready yet: the first picture, as soon as it has loaded */
      const first: Look = { pic: this.pick(this.base) };
      if (this.ready(first)) this.shown = first;
      else { this.checkOutfit(); return; }
    }
    /* clips play only while they are on a canvas, this one's or another helper's */
    if ('clip' in this.shown) showing.set(this, this.clipUrl(this.shown.clip)); else showing.delete(this);
    const onCanvas = new Set(showing.values());
    for (const d of decs) {
      const mine = 'clip' in this.shown && d.url === this.clipUrl(this.shown.clip);
      if (mine) { d.used = now; if (d.v.paused && !(ONCE_CLIPS.has((this.shown as { clip: string }).clip) && d.v.ended)) void d.v.play().catch(() => undefined); }
      else if (!onCanvas.has(d.url) && !d.v.paused) d.v.pause();
    }
    /* size: the canvas is as sharp as the helper is big on screen. Measured twice a second, not every frame (measuring makes
       the browser work out the page layout again); in steps of 48 px, so breathing and swaying never resize it (a resize clears it) */
    if (c.width !== c.height || now - this.sized > 500) {
      this.sized = now;
      const r = anchor.getBoundingClientRect();
      const raw = Math.max(r.width, r.height) * (window.devicePixelRatio || 1);
      const px = Math.max(96, Math.min(768, Math.ceil(raw / 48) * 48));
      if (c.width !== c.height || c.width < px || c.width > px + 96) { c.width = px; c.height = px; this.lastKey = ''; }
    }
    if (c === this.overlay) {
      /* WebKit: follow the helper's place, size and tilt exactly */
      const m = anchor.getScreenCTM(), h = (this.svg.parentElement as HTMLElement).getBoundingClientRect();
      if (m) c.style.transform = `matrix(${m.a},${m.b},${m.c},${m.d},${m.e - h.left},${m.f - h.top})`;
    }
    /* what is on the canvas, for anyone checking (tests): clip:wave, pic:cheer, pic:happy+blink */
    const look = 'clip' in this.shown ? `clip:${this.shown.clip}` : `pic:${this.shown.pic}${this.shown.patch ? '+' + this.shown.patch : ''}`;
    if (this.svg.dataset.look !== look) this.svg.dataset.look = look;
    this.draw(c, this.shown);
  };

  private draw(c: HTMLCanvasElement, l: Look): void {
    const g = c.getContext('2d');
    if (!g) return;
    const k = c.width / 120;
    if ('clip' in l) {
      /* never clear the canvas without a ready frame to put on it */
      const d = this.find(l.clip);
      if (!d?.ready || d.v.readyState < 2) return;
      /* a new frame only when the clip has moved on */
      const key = `${d.url}@${d.v.currentTime}`;
      if (key === this.lastKey) return;
      this.lastKey = key;
      const rec = (VIDEOS as unknown as Record<string, Vid>)[this.key];
      const box = (l.clip === 'idle' ? rec?.box : rec?.acts?.[l.clip]?.box) ?? [0, 0, 120, 120];
      const src = this.kind === 'mp4' ? joined(d.v) : d.v;
      if (!src) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(src, box[0]! * k, box[1]! * k, box[2]! * k, box[3]! * k);
    } else {
      const key = `${this.picUrl(l.pic)}|${l.patch ?? ''}`;
      if (key === this.lastKey) return;
      this.lastKey = key;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(pic(this.picUrl(l.pic)), 0, 0, c.width, c.height);
      if (l.patch) {
        const pt = this.patches().find((x) => x[0] === l.patch);
        if (pt) g.drawImage(pic(this.patchUrl(l.patch)), pt[1] * k, pt[2] * k, pt[3] * k, pt[4] * k);
      }
    }
    if (!this.drawnFirst) {
      this.drawnFirst = true;
      this.svg.dataset.art = '1';
      this.svg.querySelectorAll('[data-hold]').forEach((h) => h.setAttribute('opacity', '0'));
      this.art?.dispatchEvent(new CustomEvent('helper-drawn', { bubbles: true, detail: this.picUrl(this.pick(this.base)) }));
      /* the other pose pictures (small) come next, so a mood or moment is ready the first time it is asked for */
      window.setTimeout(() => { for (const p of this.poses) pic(this.picUrl(p)); for (const pt of this.patches()) pic(this.patchUrl(pt[0])); }, 1200);
    }
  }

  private pauseUnshown(): void {
    const onCanvas = new Set(showing.values());
    for (const d of decs) if (!onCanvas.has(d.url)) d.v.pause();
  }

  /* a new copy of the helper (another mood) or another outfit: draw afresh */
  redraw(): void { this.lastKey = ''; this.shown = null; }

  private onVis = (): void => {
    if (document.hidden) for (const d of decs) if (d.url.includes(`/${this.who}-`)) d.v.pause();
  };

  stop(): void {
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVis);
    showing.delete(this);
    this.overlay?.remove();
    this.pauseUnshown();
    delete (this.svg as Stage).__stage;
  }

  /* outfit pictures missing: back to the everyday look */
  checkOutfit(): void {
    if (this.outfit && pic(this.picUrl(this.pick(this.base))).bad) outfitFailed(this.who, this.outfit);
  }
}

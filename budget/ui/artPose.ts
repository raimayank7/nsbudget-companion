/* The helpers' new pictures (owner 9 Dec 2026: "Characters like this", art made by the owner with an image tool).
   Each character has one picture per pose (public/app/helpers/<who>-<pose>.webp, all on the same frame, feet on one line).
   The motion engines (gulluLife.ts, nidhiLife.ts) keep moving the whole figure: breathing, swaying, hops, tilts. This part picks
   which picture shows: the mood's pose at rest, an action's pose for a moment (wave, cheer, surprise, yawn...), a blink now and
   then, and the talking picture while the helper speaks. Pictures cross-fade quickly. The drawn figure stays underneath for
   when the pictures cannot load. */

import VIDEOS from '../data/videos.json';
import { clipVideo } from './stackPlayer';

export type Who = 'gullu' | 'nidhi';
/* the resting videos (scripts/make_video.py): place on the 120 frame and, for Gullu, where his coin is in every frame */
type Coin = { k: number; at: number[]; xy: number[] };
type Vid = { box: number[]; coin?: Coin; dur?: number; acts?: Record<string, Vid> };
export const POSES: Record<Who, string[]> = {
  gullu: ['happy', 'blink', 'talk', 'wave', 'cheer', 'think', 'worry', 'surprise', 'proud', 'sleep', 'yawn', 'thumbs'],
  nidhi: ['happy', 'blink', 'talk', 'wave', 'cheer', 'think', 'worry', 'surprise', 'proud', 'sleep', 'yawn', 'bless'],
};
export const artUrl = (who: Who, pose: string): string => `./helpers/${who}-${pose}.webp`;

/* the picture for each action, and how long it shows (ms) */
const ACTS: Record<string, [string, number]> = {
  wave: ['wave', 2200], thumbs: ['thumbs', 1500], cheer: ['cheer', 1700], worry: ['worry', 1700], surprise: ['surprise', 1200],
  proud: ['proud', 1600], yawn: ['yawn', 1700], stretch: ['cheer', 1500], dance: ['cheer', 1800], jingle: ['bless', 1500],
  point: ['wave', 1500], peek: ['wave', 1400], look: ['think', 1800],
};
/* actions that only move the arms */
const ARM_ACTS = new Set(['wave', 'thumbs', 'point', 'peek', 'stretch', 'dance']);
/* a pose this character has no picture for */
const ALIAS: Record<string, string> = { thumbs: 'bless', bless: 'thumbs' };
/* clips that play once from the resting picture and end back at rest (owner 10 Dec 2026: wave, then cheer, then the short
   actions: surprise, proud, thumbs up, yawn, Nidhi's blessing); every other action clip (talk, think, worry, sleep) loops while
   its pose shows */
/* an action clip's file is given only when it is needed or its turn in the queue comes (HelperArt loadClips, owner 10 Dec 2026:
   smooth on slow mobile connections) */
export const loadClip = (v: HTMLVideoElement): void => { if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.src; };
export const ONCE_CLIPS = new Set(['wave', 'cheer', 'surprise', 'proud', 'thumbs', 'yawn', 'bless']);

/* the resting picture for a mood (a greeting starts with a wave, then rests happy) */
export const restPose = (mood: string): string => (mood === 'wave' ? 'happy' : mood);
export const firstPose = (mood: string): string => mood;

export class Poser {
  private imgs = new Map<string, SVGGraphicsElement>();
  /* the eyes-only and mouth-only layers over the resting picture, and how visible each is */
  private patches = new Map<string, SVGGraphicsElement>();
  private seen = new Map<string, number>();
  /* the 'alive' clip: from when to when it shows, and how many times it has been started */
  private clipFrom = 0;
  private clipTo = 0;
  private starts = 0;
  private cur = '';
  private prev = '';
  private coins = new Map<string, SVGGraphicsElement>();
  private mix = 1;
  private act = '';
  private until = 0;
  constructor(private svg: SVGSVGElement, private base: string) {}

  private scan(): void {
    this.imgs.clear();
    /* only pictures that have finished loading: switching to one still on its way showed nothing for a moment (owner 10 Dec 2026: flicker) */
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-pose]').forEach((i) => { if (i.dataset.ok) this.imgs.set(i.dataset.pose!, i); });
    this.coins.clear();
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-coinpose]').forEach((i) => this.coins.set(i.dataset.coinpose!, i));
    this.patches.clear();
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-patch]').forEach((i) => this.patches.set(i.dataset.patch!, i));
  }
  private has(p: string): boolean {
    /* rescan when a picture is new or was replaced (another outfit) */
    const el = this.imgs.get(p);
    if (!el?.isConnected || el.dataset.pose !== p || !el.dataset.ok) this.scan();
    return this.imgs.has(p);
  }
  private pick(p: string): string {
    if (this.has(p)) return p;
    const a = ALIAS[p];
    if (a && this.has(a)) return a;
    if (this.has(this.base)) return this.base;
    if (this.has('happy')) return 'happy';
    /* the wanted pictures have not loaded yet: keep the one that shows now, or any that has loaded (a helper that just appeared
       waving has only its wave picture for a moment) */
    if (this.cur && this.has(this.cur)) return this.cur;
    return this.imgs.keys().next().value ?? (this.cur || p);
  }

  /* a gentle moment of life (a LivePortrait clip of the head), only over the resting picture; false if there is none */
  alive(now: number): boolean {
    const el = this.svg.querySelector<SVGImageElement>('[data-clip]');
    if (!el || this.cur !== 'happy' || now < this.until || this.vidOn) return false;
    /* start the clip from its first frame: a new address (same file, kept by the browser) restarts the animation */
    const base = (el.getAttribute('href') ?? '').split('#')[0];
    el.setAttribute('href', `${base}#${++this.starts}`);
    this.clipFrom = now + 120;
    this.clipTo = now + 120 + Number(el.dataset.clip || 3000);
    return true;
  }

  /* an action asks for its picture for a moment; true when a clip plays it (then the figure itself does not move its arm) */
  play(action: string, now: number): boolean {
    const x = ACTS[action];
    if (!x) return false;
    /* nothing interrupts a once clip while it plays (another pose started half-way showed both at once) */
    if (now < this.onceUntil) return true;
    /* a wave or cheer clip (action clips, owner 10 Dec 2026) plays once over the resting picture instead of the picture or the arm */
    if (ONCE_CLIPS.has(x[0]) && this.cur === 'happy') {
      /* Gullu has no blessing clip and Nidhi no thumbs-up clip: each uses the other (as with the pictures) */
      const w = this.svg.querySelector<SVGGraphicsElement>(`[data-actvideo="${x[0]}"]`)
        ?? (ALIAS[x[0]] ? this.svg.querySelector<SVGGraphicsElement>(`[data-actvideo="${ALIAS[x[0]]}"]`) : null);
      /* not loaded yet (slow line, or the queue has not reached it): start it now for next time; this time the picture plays */
      if (w && !w.dataset.ok) { const lv = clipVideo(w); if (lv) loadClip(lv); }
      const v = w?.dataset.ok ? clipVideo(w) : null;
      if (w && v) {
        const r = (VIDEOS as unknown as Record<string, Vid>)[w.dataset.vkey ?? '']?.acts?.[w.dataset.actvideo ?? x[0]];
        try { v.currentTime = 0; } catch { /* not ready */ }
        void v.play().catch(() => undefined);
        this.onceUntil = now + (r?.dur ?? x[1] / 1000) * 1000;
        this.onceEl = w;
        return true;
      }
    }
    /* with arms cut out of the resting picture, the arm itself moves for these: no other picture */
    if (ARM_ACTS.has(action) && this.svg.querySelector('[data-arms]')) return false;
    this.act = x[0]; this.until = now + x[1];
    return false;
  }

  /* every frame: blink and talk only over the resting happy face, so other poses keep their look */
  frame(now: number, dt: number, blink: boolean, open: number): void {
    if (!this.svg.dataset.art) return;
    let want = now < this.until ? this.act : this.base;
    /* over the resting picture, blinking and talking are only the eyes or the mouth (no whole-picture swap, so the body never jumps) */
    const layers = this.has('happy') && (this.patches.size || this.svg.querySelector('[data-patch]')) ? (this.patches.size ? this.patches : (this.scan(), this.patches)) : null;
    const resting = this.pick(want) === 'happy';
    /* talking or another pose ends the clip; while it shows, its own face does the blinking */
    if (open > 0.3 || !resting) this.clipTo = Math.min(this.clipTo, now);
    const clip = now >= this.clipFrom && now < this.clipTo;
    this.fadeClip(clip ? 1 : 0, dt);
    /* the resting video (HelperArt video): shown while the helper rests and is not talking; it has its own blinking */
    const vid = this.svg.querySelector<SVGGraphicsElement>('[data-video]');
    const talkV = this.svg.querySelector<SVGGraphicsElement>('[data-actvideo="talk"]');
    const onceV = now < this.onceUntil ? this.onceEl : null;
    /* a mood other than happy (think, worry, sleep) or a short action pose (worry) shows its own looping clip when it has one */
    const poseNow = this.pick(want);
    const moodV = poseNow !== 'happy' && poseNow !== 'talk' && !ONCE_CLIPS.has(poseNow) ? this.svg.querySelector<SVGGraphicsElement>(`[data-actvideo="${poseNow}"]`) : null;
    /* speech opens and closes the mouth many times a second: the video stays away until she has been quiet for a moment */
    /* a clip about to be wanted that has no file yet asks for it (slow line: clips load when first needed) */
    for (const w of [open > 0.05 ? talkV : null, moodV]) if (w && !w.dataset.ok) { const lv = clipVideo(w); if (lv) loadClip(lv); }
    if (open > 0.05) this.quietFrom = now + 700;
    const speaking = now < this.quietFrom;
    /* which clip shows: a wave while it plays, the talking loop while she speaks, the resting video when she is quiet */
    const on = onceV?.dataset.ok && this.cur === 'happy' ? onceV
      : resting && speaking && talkV?.dataset.ok && !clip ? talkV
      : resting && !speaking && vid?.dataset.ok && !clip ? vid
      : moodV?.dataset.ok && this.cur === poseNow ? moodV : null;
    this.vidOn = !!on;
    this.vidPose = on === moodV && on ? poseNow : 'happy';
    this.talkClip = on === talkV && !!on;
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-video],[data-actvideo]').forEach((el) => this.fadeVideo(el, el === on, dt));
    this.moveCoin(on);
    if (layers) {
      this.fade('blink', resting && blink && !clip && !this.vidOn ? 1 : 0, dt, 0.05);
      this.fade('talk', resting && open > 0.3 && !this.talkClip ? 1 : 0, dt, 0.06);
    } else if (want === 'happy' || want === 'wave') {
      if (open > 0.3 && !this.talkClip) want = 'talk';
      else if (blink && want === 'happy') want = 'blink';
    }
    want = this.pick(want);
    if (want !== this.cur) {
      if (this.cur) { this.prev = this.cur; this.mix = 0; }
      this.cur = want;
    }
    /* blinks and syllables swap at once; poses fade in about a tenth of a second */
    const quick = want === 'blink' || want === 'talk' || this.prev === 'blink' || this.prev === 'talk';
    /* a pose change (wave, cheer...) cross-fades over about a quarter of a second, while the motion engine moves the figure */
    /* owner 13 Dec 2026: poses switch at once (a fade showed two figures over each other for a moment); the motion engine's
       movement makes the change feel smooth */
    void quick; this.mix = 1;
    this.show();
  }

  private shown = 0;
  /* the video comes in over the resting picture, which stays solid underneath until the video is fully in; going back, the picture
     is there at once and the video fades away over it, so the helper never looks see-through */
  private vidOn = false;
  private talkClip = false;
  private onceUntil = 0;
  private onceEl: SVGGraphicsElement | null = null;
  private vidPose = 'happy';
  private quietFrom = 0;
  private vShown = 0;
  private vs = new Map<Element, number>();
  /* while the video shows, the currency sign rides on the coin in the video (it moves as he sways) */
  private moveCoin(vid: SVGGraphicsElement | null): void {
    const w = this.svg.querySelector<SVGGElement>('[data-coinmove]');
    if (!w) return;
    const rec = vid ? (VIDEOS as unknown as Record<string, Vid>)[vid.dataset.video ?? vid.dataset.vkey ?? ''] : undefined;
    const act = vid?.dataset.actvideo;
    const c = act ? rec?.acts?.[act]?.coin : rec?.coin;
    const v = c ? clipVideo(vid) : null;
    if (!c || !v) { if (w.hasAttribute('transform')) w.removeAttribute('transform'); return; }
    const n = c.xy.length / 2, f = Math.floor(v.currentTime * 15), i = act && ONCE_CLIPS.has(act) ? Math.min(f, n - 1) : f % n;
    w.setAttribute('transform', `translate(${c.xy[i * 2]} ${c.xy[i * 2 + 1]}) scale(${c.k}) translate(${-c.at[0]!} ${-c.at[1]!})`);
  }
  private fadeVideo(el: SVGGraphicsElement, show: boolean, dt: number): void {
    /* owner 13 Dec 2026: a clip shows or hides at once, only when its frame is ready (data-ok), never half see-through over a picture */
    void dt;
    const v = show ? 1 : 0;
    this.vs.set(el, v);
    if (show) this.vShown = v;
    else if (!this.vidOn) this.vShown = 0;
    const s = v > 0.999 ? '1' : v < 0.001 ? '0' : v.toFixed(2); if (el.style.opacity !== s) el.style.opacity = s;
    /* a looping clip (resting, talk) plays only while it shows, so one clip at most uses the phone at a time */
    if (!el.dataset.actvideo || !ONCE_CLIPS.has(el.dataset.actvideo)) { const vv = clipVideo(el); if (vv && el.dataset.ok) { if (show && vv.paused) void vv.play().catch(() => undefined); else if (!show && v === 0 && !vv.paused) vv.pause(); } }
  }

  private fadeClip(to: number, dt: number): void {
    const el = this.svg.querySelector<SVGImageElement>('[data-clip]');
    if (!el) return;
    const v = to > this.shown ? Math.min(to, this.shown + dt / 0.18) : Math.max(to, this.shown - dt / 0.25);
    if (v === this.shown) return;
    this.shown = v;
    el.style.opacity = v > 0.999 ? '1' : v < 0.001 ? '0' : v.toFixed(2);
  }

  private fade(p: string, to: number, dt: number, s: number): void {
    const el = this.patches.get(p);
    if (!el) return;
    const now = this.seen.get(p) ?? 0;
    const v = to > now ? Math.min(to, now + dt / s) : Math.max(to, now - dt / s);
    if (v === now) return;
    this.seen.set(p, v);
    el.style.opacity = v > 0.999 ? '1' : v < 0.001 ? '0' : v.toFixed(2);
  }

  /* back to the resting picture when the engine stops */
  rest(): void {
    if (!this.svg.dataset.art) return;
    this.act = ''; this.until = 0;
    this.cur = this.pick(this.base); this.prev = ''; this.mix = 1;
    for (const [p, el] of this.patches) { el.style.opacity = '0'; this.seen.set(p, 0); }
    this.vidOn = false; this.vShown = 0; this.talkClip = false; this.onceUntil = 0; this.onceEl = null; this.vidPose = 'happy'; this.vs.clear();
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-video],[data-actvideo]').forEach((v) => { v.style.opacity = '0'; });
    this.show();
  }

  private show(): void {
    /* the figure stays solid while it changes pose (owner 10 Dec 2026: flicker): the new picture comes in fully over the first half,
       the old one leaves over the second half. A plain cross-fade left both half see-through in the middle, so the helper
       looked faded for a moment. */
    const inn = Math.min(1, this.mix * 2), out = Math.min(1, (1 - this.mix) * 2);
    for (const [p, el] of this.imgs) {
      let o = p === this.cur ? inn : p === this.prev ? out : 0;
      if (p === this.vidPose && this.vidOn && this.vShown >= 1) o = 0;
      const s = o > 0.999 ? '1' : o < 0.001 ? '0' : o.toFixed(2);
      if (el.style.opacity !== s) el.style.opacity = s;
      /* the coin's sign goes with its picture */
      const c = this.coins.get(p);
      /* the resting sign stays while the video shows (the picture under it is hidden then) */
      const cs = p === 'happy' && this.vidOn ? '1' : s;
      if (c && c.style.opacity !== cs) c.style.opacity = cs;
    }
  }
}

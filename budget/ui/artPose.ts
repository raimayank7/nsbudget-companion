/* The helpers' new pictures (owner 9 Dec 2026: "Characters like this", art made by the owner with an image tool).
   Each character has one picture per pose (public/app/helpers/<who>-<pose>.webp, all on the same frame, feet on one line).
   The motion engines (gulluLife.ts, nidhiLife.ts) keep moving the whole figure: breathing, swaying, hops, tilts. This part picks
   which picture shows: the mood's pose at rest, an action's pose for a moment (wave, cheer, surprise, yawn...), a blink now and
   then, and the talking picture while the helper speaks. Pictures cross-fade quickly. The drawn figure stays underneath for
   when the pictures cannot load. */

export type Who = 'gullu' | 'nidhi';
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
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-pose]').forEach((i) => this.imgs.set(i.dataset.pose!, i));
    this.coins.clear();
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-coinpose]').forEach((i) => this.coins.set(i.dataset.coinpose!, i));
    this.patches.clear();
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-patch]').forEach((i) => this.patches.set(i.dataset.patch!, i));
  }
  private has(p: string): boolean {
    /* rescan when a picture is new or was replaced (another outfit) */
    const el = this.imgs.get(p);
    if (!el?.isConnected || el.dataset.pose !== p) this.scan();
    return this.imgs.has(p);
  }
  private pick(p: string): string {
    if (this.has(p)) return p;
    const a = ALIAS[p];
    if (a && this.has(a)) return a;
    return this.has(this.base) ? this.base : 'happy';
  }

  /* a gentle moment of life (a LivePortrait clip of the head), only over the resting picture; false if there is none */
  alive(now: number): boolean {
    const el = this.svg.querySelector<SVGImageElement>('[data-clip]');
    if (!el || this.cur !== 'happy' || now < this.until) return false;
    /* start the clip from its first frame: a new address (same file, kept by the browser) restarts the animation */
    const base = (el.getAttribute('href') ?? '').split('#')[0];
    el.setAttribute('href', `${base}#${++this.starts}`);
    this.clipFrom = now + 120;
    this.clipTo = now + 120 + Number(el.dataset.clip || 3000);
    return true;
  }

  /* an action asks for its picture for a moment */
  play(action: string, now: number): void {
    const x = ACTS[action];
    if (!x) return;
    /* with arms cut out of the resting picture, the arm itself moves for these: no other picture */
    if (ARM_ACTS.has(action) && this.svg.querySelector('[data-arms]')) return;
    this.act = x[0]; this.until = now + x[1];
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
    if (layers) {
      this.fade('blink', resting && blink && !clip ? 1 : 0, dt, 0.05);
      this.fade('talk', resting && open > 0.3 ? 1 : 0, dt, 0.06);
    } else if (want === 'happy' || want === 'wave') {
      if (open > 0.3) want = 'talk';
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
    this.mix = quick ? 1 : Math.min(1, this.mix + dt / 0.24);
    this.show();
  }

  private shown = 0;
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
    this.show();
  }

  private show(): void {
    for (const [p, el] of this.imgs) {
      const o = p === this.cur ? this.mix : p === this.prev ? 1 - this.mix : 0;
      const s = o > 0.999 ? '1' : o < 0.001 ? '0' : o.toFixed(2);
      if (el.style.opacity !== s) el.style.opacity = s;
      /* the coin's sign goes with its picture */
      const c = this.coins.get(p);
      if (c && c.style.opacity !== s) c.style.opacity = s;
    }
  }
}

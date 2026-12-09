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
/* a pose this character has no picture for */
const ALIAS: Record<string, string> = { thumbs: 'bless', bless: 'thumbs' };

/* the resting picture for a mood (a greeting starts with a wave, then rests happy) */
export const restPose = (mood: string): string => (mood === 'wave' ? 'happy' : mood);
export const firstPose = (mood: string): string => mood;

export class Poser {
  private imgs = new Map<string, SVGGraphicsElement>();
  private cur = '';
  private prev = '';
  private mix = 1;
  private act = '';
  private until = 0;
  constructor(private svg: SVGSVGElement, private base: string) {}

  private scan(): void {
    this.imgs.clear();
    this.svg.querySelectorAll<SVGGraphicsElement>('[data-pose]').forEach((i) => this.imgs.set(i.dataset.pose!, i));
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

  /* an action asks for its picture for a moment */
  play(action: string, now: number): void {
    const x = ACTS[action];
    if (!x) return;
    this.act = x[0]; this.until = now + x[1];
  }

  /* every frame: blink and talk only over the resting happy face, so other poses keep their look */
  frame(now: number, dt: number, blink: boolean, open: number): void {
    if (!this.svg.dataset.art) return;
    let want = now < this.until ? this.act : this.base;
    if (want === 'happy' || want === 'wave') {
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
    this.mix = quick ? 1 : Math.min(1, this.mix + dt / 0.11);
    this.show();
  }

  /* back to the resting picture when the engine stops */
  rest(): void {
    if (!this.svg.dataset.art) return;
    this.act = ''; this.until = 0;
    this.cur = this.pick(this.base); this.prev = ''; this.mix = 1;
    this.show();
  }

  private show(): void {
    for (const [p, el] of this.imgs) {
      const o = p === this.cur ? this.mix : p === this.prev ? 1 - this.mix : 0;
      const s = o > 0.999 ? '1' : o < 0.001 ? '0' : o.toFixed(2);
      if (el.style.opacity !== s) el.style.opacity = s;
    }
  }
}

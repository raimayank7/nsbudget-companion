/* Nidhi's own motion engine (owner 7 Dec 2026: "don't give Nidhi Gullu's movements, they will get mixed up; new code for Nidhi").
   Gullu hops, squashes, walks and dances like a clay pot with legs. Nidhi sits on her lotus and moves gracefully:
   - always: a slow float on the lotus, a gentle sway of her upper body, her head tilting a little, soft blinks,
     her jhumkas swinging, the lotus in her hand nodding, and the golden glow breathing;
   - now and then (while awake): gold coins drop one by one from her blessing hand into the kalash, which gives a little bump;
   - actions asked from outside (the same names Buddy uses for Gullu, with her own meaning):
     hop = a small rise and a coin, wave = her blessing hand moves in greeting, cheer = a shower of coins and a bright glow,
     worry = her head tilts and her hand comes towards her cheek, thumbs = a nod and a coin, point = she turns and points,
     jingle = coins pour into the kalash (money came in), dance = a graceful sway, nod = a small nod, peek = she rises into view,
     walk = she stays on her lotus (only a turn of the head).
   Runs only while the page is visible and movement is allowed; settles to her resting pose when quiet.
   Transforms are SVG attributes, so the page's animation list stays empty (tests count it).
   Parts are marked data-n="..." in Nidhi.tsx. */
import type { Action } from './gulluLife';

const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;

/* a soft spring: Nidhi's moves ease in and out, with almost no overshoot */
class Ease {
  v = 0;
  constructor(public x: number, public to = x, private k = 60, private d = 13) {}
  step(dt: number): void { const a = -this.k * (this.x - this.to) - this.d * this.v; this.v += a * dt; this.x += this.v * dt; }
  get still(): boolean { return Math.abs(this.v) < 0.002 && Math.abs(this.x - this.to) < 0.002; }
}

/* where things turn, in the drawing's own units (viewBox 0 0 120 120) */
const AT = { upper: [60, 92], head: [60, 66], armL: [42, 76], armR: [78, 76], lotusHand: [28.4, 70], jhL: [45.4, 57.2], jhR: [74.6, 57.2], eyes: [60, 51], kalash: [107, 110] } as const;
/* a coin's way: from her palm to the mouth of the kalash */
const PALM = { x: 93, y: 70 }, MOUTH = { x: 107, y: 94 };

type Coin = { t: number; el: SVGGraphicsElement | null; spin: number };
type Opts = { mood: string; lively: boolean };

export class NidhiLife {
  private raf = 0;
  private last = 0;
  private t = 0;
  private quietUntil = 0;
  private timers: number[] = [];
  private p: Record<string, SVGGraphicsElement | null> = {};
  private rise = new Ease(0, 0, 40, 11);
  private sway = new Ease(0, 0, 30, 9);
  private tilt = new Ease(0, 0, 36, 10);
  private nodE = new Ease(0, 0, 70, 12);
  private armL = new Ease(0, 0, 45, 11);
  private armR = new Ease(0, 0, 45, 11);
  private bump = new Ease(1, 1, 220, 12);
  private glow = new Ease(0, 0, 25, 8);
  private greet = 0;
  private blink = 0;
  private nextBlink = 1.6;
  private talking = false;
  private talkOpen = 0;
  private nextSyllable = 0;
  private coins: Coin[] = [];
  private queue = 0;
  private nextDrop = 2.2;
  private nextIdle = 3;

  constructor(public svg: SVGSVGElement, private o: Opts) {
    for (const el of svg.querySelectorAll<SVGGraphicsElement>('[data-n]')) this.p[el.dataset.n!] = el;
    this.coins = [0, 1, 2].map((i) => ({ t: -1, el: this.p['coin' + i] ?? null, spin: 0 }));
    document.addEventListener('visibilitychange', this.onVisible);
    /* tests set window.__gullus = [] to reach every helper on the page and ask for an action */
    (window as unknown as { __gullus?: NidhiLife[] }).__gullus?.push(this);
    if (!calm()) this.wake(o.lively ? 40 : 7);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.timers.forEach(clearTimeout);
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  private onVisible = (): void => { if (document.visibilityState === 'visible') this.wake(this.o.lively ? 30 : 4); };

  wake(seconds = 20): void {
    if (calm()) return;
    this.quietUntil = Math.max(this.quietUntil, this.t + seconds);
    if (!this.raf && document.visibilityState === 'visible') { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  }

  setTalking(on: boolean): void { this.talking = on; if (on) this.wake(10); }

  private at(ms: number, f: () => void): void { this.timers.push(window.setTimeout(f, ms)); }
  private drop(n = 1): void { this.queue = Math.min(6, this.queue + n); }

  act(a: Action, dx = 0, dy = 0): void {
    if (calm()) return;
    this.wake(9);
    switch (a) {
      case 'hop': this.rise.to = 2.6; this.at(500, () => { this.rise.to = 0; }); this.drop(1); break;
      case 'nod': this.nodE.x = 0; this.nodE.v = 34; break;
      case 'wave': this.greet = 2.4; this.armR.to = -10; this.tilt.to = 4; this.at(2400, () => { this.armR.to = 0; this.tilt.to = 0; }); break;
      case 'thumbs': this.nodE.v = 30; this.drop(1); break;
      case 'cheer':
        this.glow.to = 1; this.rise.to = 3; this.armL.to = -12; this.armR.to = -14; this.drop(5);
        this.at(1800, () => { this.glow.to = 0; this.rise.to = 0; this.armL.to = 0; this.armR.to = 0; }); break;
      case 'jingle': this.drop(3); this.glow.to = 0.6; this.at(1500, () => { this.glow.to = 0; }); break;
      case 'dance':
        for (let i = 0; i < 4; i++) this.at(i * 650, () => { this.sway.to = i % 2 ? 4 : -4; this.tilt.to = i % 2 ? -5 : 5; });
        this.at(2700, () => { this.sway.to = 0; this.tilt.to = 0; }); break;
      case 'worry':
        this.tilt.to = -7; this.armR.to = 38; this.at(1800, () => { this.tilt.to = 0; this.armR.to = 0; }); break;
      case 'point': {
        /* she turns towards the spot and points with her blessing hand (dx, dy from her, -1..1) */
        this.sway.to = Math.max(-4, Math.min(4, dx * 4)); this.tilt.to = Math.max(-6, Math.min(6, dx * 6));
        this.armR.to = Math.max(-40, Math.min(50, Math.atan2(dy, Math.max(0.2, dx)) * 180 / Math.PI + 20));
        this.at(2600, () => { this.sway.to = 0; this.tilt.to = 0; this.armR.to = 0; }); break;
      }
      case 'peek': this.rise.x = -14; this.rise.v = 0; this.rise.to = 0; this.at(900, () => this.act('wave')); break;
      case 'walk': this.tilt.to = 5; this.at(1600, () => { this.tilt.to = -4; }); this.at(3000, () => { this.tilt.to = 0; }); break;
    }
  }

  private idle(): void {
    const m = this.o.mood;
    if (m === 'sleep') return;
    const pool: Action[] = m === 'worry' ? ['worry', 'nod'] : m === 'think' ? ['nod', 'walk'] : this.o.lively
      ? ['nod', 'walk', 'hop', 'wave', 'dance', 'nod', 'hop'] : ['nod', 'hop'];
    this.act(pool[Math.floor(Math.random() * pool.length)]!);
  }

  private frame = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    const m = this.o.mood;
    for (const s of [this.rise, this.sway, this.tilt, this.nodE, this.armL, this.armR, this.bump, this.glow]) s.step(dt);
    this.nodE.to = 0;
    const slow = m === 'sleep' ? 0.5 : 1;
    /* always: floating on the lotus, a slow sway, breathing */
    const float = Math.sin(this.t * 1.3 * slow) * (m === 'sleep' ? 0.5 : 1.1);
    const sway = this.sway.x + Math.sin(this.t * 0.7 * slow) * (m === 'sleep' ? 0.6 : 1.4);
    const head = this.tilt.x + Math.sin(this.t * 0.55 + 1) * (m === 'sleep' ? 3 : 1.6) + (m === 'sleep' ? 6 : 0);
    const nod = this.nodE.x * 0.2;
    /* blinking: slow and soft */
    if (m !== 'sleep' && m !== 'cheer') {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) { this.blink = 0.2; this.nextBlink = 2.4 + Math.random() * 3.4; }
    }
    this.blink = Math.max(0, this.blink - dt);
    const eyeY = this.blink > 0 ? Math.max(0.1, Math.abs(this.blink - 0.1) / 0.1) : 1;
    /* talking */
    if (this.talking) {
      this.nextSyllable -= dt;
      if (this.nextSyllable <= 0) { this.talkOpen = this.talkOpen > 0.3 ? 0.1 : 0.4 + Math.random() * 0.5; this.nextSyllable = 0.08 + Math.random() * 0.1; }
    } else this.talkOpen = Math.max(0, this.talkOpen - dt * 6);
    /* the blessing hand moves gently in greeting */
    let armR = this.armR.x;
    if (this.greet > 0) { this.greet -= dt; armR += Math.sin(this.greet * 7) * 9; }
    /* coins: start a new one now and then while awake, and every one asked for */
    this.nextDrop -= dt;
    if (this.nextDrop <= 0 && m !== 'sleep') { this.nextDrop = (this.o.lively ? 3.5 : 5) + Math.random() * 3; if (this.t < this.quietUntil - 1) this.drop(1); }
    if (this.queue > 0) { const c = this.coins.find((x) => x.t < 0); if (c && !this.coins.some((x) => x.t >= 0 && x.t < 0.28)) { c.t = 0; c.spin = Math.random() * 6; this.queue--; } }
    for (const c of this.coins) {
      if (c.t < 0) { c.el?.setAttribute('opacity', '0'); continue; }
      c.t += dt / 0.9;
      if (c.t >= 1) { c.t = -1; c.el?.setAttribute('opacity', '0'); this.bump.x = 1.07; this.bump.v = 0; continue; }
      /* falls with gravity, curving towards the kalash, turning as it falls */
      const k = c.t;
      const x = PALM.x + (MOUTH.x - PALM.x) * k + Math.sin(k * Math.PI) * 2;
      const y = PALM.y + (MOUTH.y - PALM.y) * k * k;
      const squeeze = Math.abs(Math.cos((k * 3 + c.spin) * Math.PI));
      c.el?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(0.35 + squeeze * 0.65).toFixed(2)} 1)`);
      c.el?.setAttribute('opacity', k > 0.92 ? ((1 - k) / 0.08).toFixed(2) : '1');
    }

    const P = this.p, A = AT;
    P.restCoins?.setAttribute('opacity', '0');
    P.float?.setAttribute('transform', `translate(0 ${(-(float + this.rise.x)).toFixed(2)})`);
    P.upper?.setAttribute('transform', `rotate(${sway.toFixed(2)} ${A.upper.join(' ')})`);
    P.head?.setAttribute('transform', `rotate(${head.toFixed(2)} ${A.head.join(' ')}) translate(0 ${nod.toFixed(2)})`);
    P.armL?.setAttribute('transform', `rotate(${(this.armL.x + Math.sin(this.t * 0.9) * 1.5).toFixed(2)} ${A.armL.join(' ')})`);
    P.armR?.setAttribute('transform', `rotate(${(armR + Math.sin(this.t * 0.9 + 2) * 1.5).toFixed(2)} ${A.armR.join(' ')})`);
    P.lotusHand?.setAttribute('transform', `rotate(${(Math.sin(this.t * 1.7) * 6).toFixed(2)} ${A.lotusHand.join(' ')})`);
    const jh = Math.sin(this.t * 2.6) * 7 - head * 0.8;
    P.jhL?.setAttribute('transform', `rotate(${jh.toFixed(2)} ${A.jhL.join(' ')})`);
    P.jhR?.setAttribute('transform', `rotate(${jh.toFixed(2)} ${A.jhR.join(' ')})`);
    P.eyes?.setAttribute('transform', `translate(0 ${A.eyes[1]}) scale(1 ${eyeY.toFixed(2)}) translate(0 ${-A.eyes[1]})`);
    P.kalash?.setAttribute('transform', `translate(${A.kalash.join(' ')}) scale(${(2 - this.bump.x).toFixed(3)} ${this.bump.x.toFixed(3)}) translate(${-A.kalash[0]} ${-A.kalash[1]})`);
    P.glow?.setAttribute('opacity', (0.75 + Math.sin(this.t * 1.4) * 0.12 + this.glow.x * 0.5).toFixed(2));
    if (P.talk) { P.talk.setAttribute('ry', (0.6 + this.talkOpen * 1.5).toFixed(2)); P.talk.style.opacity = this.talkOpen > 0.02 ? '1' : '0'; }
    if (P.mouth) P.mouth.style.opacity = this.talkOpen > 0.02 ? '0' : '1';
    if (P.shadow) P.shadow.setAttribute('opacity', (0.13 - (float + this.rise.x) * 0.01).toFixed(3));
    if (P.extra) P.extra.setAttribute('transform', `translate(0 ${(Math.sin(this.t * 1.6) * 2.5).toFixed(2)})`);

    this.nextIdle -= dt;
    if (this.nextIdle <= 0) { this.nextIdle = (this.o.lively ? 6 : 4) + Math.random() * 7; if (this.t < this.quietUntil - 2) this.idle(); }

    const busy = this.greet > 0 || this.talking || this.talkOpen > 0 || this.queue > 0 || this.coins.some((c) => c.t >= 0)
      || ![this.rise, this.sway, this.tilt, this.nodE, this.armL, this.armR, this.bump, this.glow].every((s) => s.still);
    if (this.t < this.quietUntil || busy) this.raf = requestAnimationFrame(this.frame);
    else { this.raf = 0; this.settle(); }
  };

  /* resting pose when the loop stops */
  private settle(): void {
    for (const k of ['float', 'upper', 'head', 'armL', 'armR', 'lotusHand', 'jhL', 'jhR', 'eyes', 'kalash', 'extra']) this.p[k]?.removeAttribute('transform');
    for (const c of this.coins) c.el?.setAttribute('opacity', '0');
    this.p.glow?.removeAttribute('opacity');
    this.p.restCoins?.removeAttribute('opacity');
    if (this.p.talk) this.p.talk.style.opacity = '0';
    if (this.p.mouth) this.p.mouth.style.opacity = '1';
  }
}

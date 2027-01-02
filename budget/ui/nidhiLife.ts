/* Nidhi's own motion engine (owner 7 Dec 2026: "don't give Nidhi Gullu's movements; new code for Nidhi", then "livelier and
   friendly"). Gullu hops, squashes, walks and dances like a clay pot with legs. Nidhi sits on her lotus and moves gracefully,
   with a lot of expression in her face:
   - always: she floats a little on the lotus, sways, her head tilts, her hair follows a moment later, her jhumkas swing,
     the lotus in her hand nods, the sparkles in her eyes twinkle, she blinks, and the golden glow breathes;
   - now and then while awake: a coin drops from her blessing hand into the kalash, she winks or smiles wide;
   - a tap: a big smile and a nod (no heart: owner 11 Dec 2026, a heart on being touched looks wrong);
   - actions asked from outside (the same names Buddy uses for Gullu, with her own meaning):
     hop = a small rise, a smile and a coin; wave = her blessing hand greets you; cheer = a shower of coins, a bright glow and hearts;
     worry = her head tilts and her hand comes near her cheek; thumbs = a nod, a smile and a coin; point = she turns and points;
     jingle = coins pour into the kalash (money came in); dance = a graceful sway; nod; peek = she rises into view and greets;
     walk = she stays on her lotus and looks around.
   Runs only while the page is visible and movement is allowed; settles to her resting pose when quiet.
   Transforms are SVG attributes, so the page's animation list stays empty (tests count it). Parts are data-n="..." in Nidhi.tsx. */
import type { Action } from './gulluLife';

import { Poser, restPose } from './artPose';
const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;

/* a soft spring: her moves ease in and out with almost no overshoot */
class Ease {
  v = 0;
  constructor(public x: number, public to = x, private k = 60, private d = 13) {}
  step(dt: number): void { const a = -this.k * (this.x - this.to) - this.d * this.v; this.v += a * dt; this.x += this.v * dt; }
  get still(): boolean { return Math.abs(this.v) < 0.002 && Math.abs(this.x - this.to) < 0.002; }
}

/* where things turn, in the drawing's own units (viewBox 0 0 120 120) */
const AT = { upper: [60, 92], head: [60, 66], hair: [60, 40], armL: [47.6, 75.6], armR: [72.4, 75.6], lotusHand: [34, 70.6], jhL: [39.4, 55.4], jhR: [80.6, 55.4], eyes: [60, 48], kalash: [107, 110] } as const;
/* a coin's way: from her palm to the mouth of the kalash */
const PALM = { x: 87, y: 71 }, MOUTH = { x: 107, y: 93 };

type Flyer = { t: number; el: SVGGraphicsElement | null; spin: number; x: number };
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
  private hairLag = new Ease(0, 0, 18, 5);
  private nodE = new Ease(0, 0, 70, 12);
  private armL = new Ease(0, 0, 45, 11);
  private armR = new Ease(0, 0, 45, 11);
  private bump = new Ease(1, 1, 220, 12);
  private glow = new Ease(0, 0, 25, 8);
  private greet = 0;
  private smile = 0;
  private blink = 0;
  private wink = 0;
  private nextBlink = 1.6;
  private talking = false;
  private talkOpen = 0;
  private nextSyllable = 0;
  private coins: Flyer[] = [];
  private hearts: Flyer[] = [];
  private queue = 0;
  private nextDrop = 2.2;
  private nextIdle = 3;
  private poser: Poser;

  constructor(public svg: SVGSVGElement, private o: Opts) {
    for (const el of svg.querySelectorAll<SVGGraphicsElement>('[data-n]')) this.p[el.dataset.n!] = el;
    this.coins = [0, 1, 2].map((i) => ({ t: -1, el: this.p['coin' + i] ?? null, spin: 0, x: 0 }));
    this.hearts = [0, 1].map((i) => ({ t: -1, el: this.p['heart' + i] ?? null, spin: 0, x: 0 }));
    this.poser = new Poser(svg, restPose(o.mood));
    this.poser.rest();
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

  /* tapped: a big smile and a nod. No heart (owner 11 Dec 2026: it looked as if she loves being touched) */
  tapped(): void { if (calm()) return; this.wake(8); this.smile = 1.4; this.nodE.v = 32; }

  private at(ms: number, f: () => void): void { this.timers.push(window.setTimeout(f, ms)); }
  private drop(n = 1): void { this.queue = Math.min(6, this.queue + n); }
  private heartUp(): void { const h = this.hearts.find((x) => x.t < 0); if (h) { h.t = 0; h.x = (Math.random() - 0.5) * 10; } }

  act(a: Action, dx = 0, dy = 0): void {
    if (calm()) return;
    this.wake(9);
    const clip = this.poser.play(a, performance.now());
    switch (a) {
      case 'hop': this.rise.to = 2.6; this.smile = 1.2; this.at(500, () => { this.rise.to = 0; }); this.drop(1); break;
      case 'nod': this.nodE.v = 34; break;
      case 'wave': if (clip) break; this.greet = 2.4; this.smile = 2; this.armR.to = -10; this.tilt.to = 5; this.at(2400, () => { this.armR.to = 0; this.tilt.to = 0; }); break;
      case 'thumbs': this.nodE.v = 30; this.smile = 1.2; this.drop(1); break;
      case 'cheer':
        /* the cheer clip moves her itself: only the glow and hearts stay */
        if (clip) { this.glow.to = 1; this.heartUp(); this.at(500, () => this.heartUp()); this.at(1800, () => { this.glow.to = 0; }); break; }
        this.glow.to = 1; this.rise.to = 3; this.smile = 2.2; this.armL.to = -12; this.armR.to = -14; this.drop(5); this.heartUp(); this.at(500, () => this.heartUp());
        this.at(1800, () => { this.glow.to = 0; this.rise.to = 0; this.armL.to = 0; this.armR.to = 0; }); break;
      case 'jingle': this.drop(3); this.smile = 1.6; this.glow.to = 0.6; this.at(1500, () => { this.glow.to = 0; }); break;
      case 'dance':
        this.smile = 2.6;
        for (let i = 0; i < 4; i++) this.at(i * 650, () => { this.sway.to = i % 2 ? 4 : -4; this.tilt.to = i % 2 ? -6 : 6; });
        this.at(1300, () => this.heartUp());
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
      case 'walk': this.tilt.to = 6; this.at(1600, () => { this.tilt.to = -5; }); this.at(3000, () => { this.tilt.to = 0; }); break;
      /* Batch 1 (8 Dec 2026): calm versions for Nidhi; no yawning (kept respectful, as with her other moods) */
      case 'surprise': this.rise.to = 2; this.tilt.to = -5; this.glow.to = 0.5; this.smile = 0.6; this.at(900, () => { this.rise.to = 0; this.tilt.to = 0; this.glow.to = 0; }); break;
      case 'proud': this.smile = 2.2; this.glow.to = 0.7; this.nodE.v = 30; this.drop(2); this.heartUp(); this.at(1600, () => { this.glow.to = 0; }); break;
      case 'yawn': case 'stretch': this.nodE.v = 16; this.sway.to = 3; this.at(1200, () => { this.sway.to = 0; }); break;
      case 'look': this.sway.to = -3; this.at(900, () => { this.sway.to = 3; }); this.at(1900, () => { this.sway.to = 0; }); break;
    }
  }

  private idle(): void {
    const m = this.o.mood;
    if (m === 'sleep') return;
    if (m === 'worry') { this.act(Math.random() < 0.5 ? 'worry' : 'nod'); return; }
    if (m === 'think') { this.act(Math.random() < 0.5 ? 'nod' : 'walk'); return; }
    /* now and then a gentle moment of life: the head moves a little, the eyes look round, a soft smile */
    if ((m === 'happy' || m === 'wave') && Math.random() < 0.35 && this.poser.alive(performance.now())) return;
    const r = Math.random();
    /* her own small things: a wink, a wide smile, a coin for the kalash, a nod, a look around, a greeting, a little sway */
    if (r < 0.18) this.wink = 0.38;
    else if (r < 0.34) this.smile = 1.6;
    else if (r < 0.46 && this.o.lively) this.drop(1);
    else if (r < 0.62) this.act('nod');
    else if (r < 0.76) this.act('walk');
    else if (r < 0.88 && this.o.lively) this.act('wave');
    else this.act(this.o.lively ? 'dance' : 'nod');
  }

  private fly(list: Flyer[], dt: number, dur: number, place: (f: Flyer, k: number) => string, done?: () => void): void {
    for (const f of list) {
      if (f.t < 0) { f.el?.setAttribute('opacity', '0'); continue; }
      f.t += dt / dur;
      if (f.t >= 1) { f.t = -1; f.el?.setAttribute('opacity', '0'); done?.(); continue; }
      f.el?.setAttribute('transform', place(f, f.t));
      f.el?.setAttribute('opacity', f.t > 0.85 ? ((1 - f.t) / 0.15).toFixed(2) : f.t < 0.1 ? (f.t / 0.1).toFixed(2) : '1');
    }
  }

  private frame = (now: number): void => {
    if (calm()) { this.raf = 0; this.settle(); return; }   /* movement turned off while it ran */
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    const m = this.o.mood;
    for (const s of [this.rise, this.sway, this.tilt, this.nodE, this.armL, this.armR, this.bump, this.glow]) s.step(dt);
    this.nodE.to = 0;
    const slow = m === 'sleep' ? 0.5 : 1;
    const float = Math.sin(this.t * 1.3 * slow) * (m === 'sleep' ? 0.5 : 1.1);
    const sway = this.sway.x + Math.sin(this.t * 0.7 * slow) * (m === 'sleep' ? 0.6 : 1.4);
    const head = this.tilt.x + Math.sin(this.t * 0.55 + 1) * (m === 'sleep' ? 3 : 1.8) + (m === 'sleep' ? 6 : 0);
    /* her hair follows the head a moment later */
    this.hairLag.to = -head * 0.35; this.hairLag.step(dt);
    const nod = this.nodE.x * 0.2;
    /* blinking, now and then a wink */
    if (m !== 'sleep' && m !== 'cheer') {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) { this.blink = 0.2; this.nextBlink = 2.2 + Math.random() * 3.4; }
    }
    this.blink = Math.max(0, this.blink - dt);
    this.wink = Math.max(0, this.wink - dt);
    const shut = (v: number, len: number): number => (v > 0 ? Math.max(0.1, Math.abs(v - len / 2) / (len / 2)) : 1);
    const eyeY = shut(this.blink, 0.2), winkY = Math.min(eyeY, shut(this.wink, 0.38));
    /* talking */
    if (this.talking) {
      this.nextSyllable -= dt;
      if (this.nextSyllable <= 0) { this.talkOpen = this.talkOpen > 0.3 ? 0.1 : 0.4 + Math.random() * 0.5; this.nextSyllable = 0.08 + Math.random() * 0.1; }
    } else this.talkOpen = Math.max(0, this.talkOpen - dt * 6);
    this.smile = Math.max(0, this.smile - dt);
    /* the blessing hand moves gently in greeting */
    let armR = this.armR.x;
    if (this.greet > 0) { this.greet -= dt; armR += Math.sin(this.greet * 7) * 9; }
    /* coins: one now and then while awake, and every one asked for */
    this.nextDrop -= dt;
    if (this.nextDrop <= 0 && m !== 'sleep') { this.nextDrop = (this.o.lively ? 3.5 : 5) + Math.random() * 3; if (this.t < this.quietUntil - 1) this.drop(1); }
    if (this.queue > 0) { const c = this.coins.find((x) => x.t < 0); if (c && !this.coins.some((x) => x.t >= 0 && x.t < 0.28)) { c.t = 0; c.spin = Math.random() * 6; this.queue--; } }
    this.fly(this.coins, dt, 0.9, (c, k) => {
      const x = PALM.x + (MOUTH.x - PALM.x) * k + Math.sin(k * Math.PI) * 2.4;
      const y = PALM.y + (MOUTH.y - PALM.y) * k * k;
      const squeeze = Math.abs(Math.cos((k * 3 + c.spin) * Math.PI));
      return `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(0.35 + squeeze * 0.65).toFixed(2)} 1)`;
    }, () => { this.bump.x = 1.07; this.bump.v = 0; });
    this.fly(this.hearts, dt, 1.6, (h, k) => `translate(${(60 + h.x + Math.sin(k * 9) * 2.2).toFixed(2)} ${(13 - k * 12).toFixed(2)}) scale(${(0.8 + k * 0.5).toFixed(2)})`);

    const P = this.p, A = AT;
    P.restCoins?.setAttribute('opacity', '0');
    P.float?.setAttribute('transform', `translate(0 ${(-(float + this.rise.x)).toFixed(2)})`);
    P.upper?.setAttribute('transform', `rotate(${sway.toFixed(2)} ${A.upper.join(' ')})`);
    P.head?.setAttribute('transform', `rotate(${head.toFixed(2)} ${A.head.join(' ')}) translate(0 ${nod.toFixed(2)})`);
    P.hairBack?.setAttribute('transform', `rotate(${(head * 0.6 + this.hairLag.x).toFixed(2)} ${A.hair.join(' ')})`);
    P.armL?.setAttribute('transform', `rotate(${(this.armL.x + Math.sin(this.t * 0.9) * 1.5).toFixed(2)} ${A.armL.join(' ')})`);
    P.armR?.setAttribute('transform', `rotate(${(armR + Math.sin(this.t * 0.9 + 2) * 1.5).toFixed(2)} ${A.armR.join(' ')})`);
    P.lotusHand?.setAttribute('transform', `rotate(${(Math.sin(this.t * 1.7) * 7).toFixed(2)} ${A.lotusHand.join(' ')})`);
    const jh = Math.sin(this.t * 2.6) * 8 - head * 0.9;
    P.jhL?.setAttribute('transform', `rotate(${jh.toFixed(2)} ${A.jhL.join(' ')})`);
    P.jhR?.setAttribute('transform', `rotate(${jh.toFixed(2)} ${A.jhR.join(' ')})`);
    const ey = A.eyes[1];
    P.eyeL?.setAttribute('transform', `translate(0 ${ey}) scale(1 ${eyeY.toFixed(2)}) translate(0 ${-ey})`);
    P.eyeR?.setAttribute('transform', `translate(0 ${ey}) scale(1 ${winkY.toFixed(2)}) translate(0 ${-ey})`);
    /* the sparkles in her eyes twinkle */
    const tw = 0.75 + Math.abs(Math.sin(this.t * 2.2)) * 0.25;
    P.eyeLSpark?.setAttribute('opacity', tw.toFixed(2));
    P.eyeRSpark?.setAttribute('opacity', (1.75 - tw).toFixed(2));
    P.kalash?.setAttribute('transform', `translate(${A.kalash.join(' ')}) scale(${(2 - this.bump.x).toFixed(3)} ${this.bump.x.toFixed(3)}) translate(${-A.kalash[0]} ${-A.kalash[1]})`);
    P.glow?.setAttribute('opacity', (0.75 + Math.sin(this.t * 1.4) * 0.12 + this.glow.x * 0.5).toFixed(2));
    /* mouth: talking, a big smile, or her own mood's mouth */
    const talk = this.talkOpen > 0.02, grin = !talk && this.smile > 0 && (m === 'happy' || m === 'wave' || m === 'cheer');
    if (P.talk) { P.talk.setAttribute('ry', (0.6 + this.talkOpen * 1.6).toFixed(2)); P.talk.style.opacity = talk ? '1' : '0'; }
    if (P.grin) P.grin.setAttribute('opacity', grin ? '1' : '0');
    if (P.mouth) P.mouth.style.opacity = talk || grin ? '0' : '1';
    this.poser.frame(now, dt, this.blink > 0, this.talkOpen);
    if (P.shadow) P.shadow.setAttribute('opacity', (0.14 - (float + this.rise.x) * 0.01).toFixed(3));
    if (P.extra) P.extra.setAttribute('transform', `translate(0 ${(Math.sin(this.t * 1.6) * 2.5).toFixed(2)})`);

    this.nextIdle -= dt;
    if (this.nextIdle <= 0) { this.nextIdle = (this.o.lively ? 4 : 4) + Math.random() * 5; if (this.t < this.quietUntil - 2) this.idle(); }

    const busy = this.greet > 0 || this.talking || this.talkOpen > 0 || this.queue > 0 || this.smile > 0 || this.wink > 0
      || this.coins.some((c) => c.t >= 0) || this.hearts.some((h) => h.t >= 0)
      || ![this.rise, this.sway, this.tilt, this.nodE, this.armL, this.armR, this.bump, this.glow].every((s) => s.still);
    if (this.t < this.quietUntil || busy) this.raf = requestAnimationFrame(this.frame);
    else { this.raf = 0; this.settle(); }
  };

  /* resting pose when the loop stops */
  private settle(): void {
    for (const k of ['float', 'upper', 'head', 'hairBack', 'armL', 'armR', 'lotusHand', 'jhL', 'jhR', 'eyeL', 'eyeR', 'kalash', 'extra']) this.p[k]?.removeAttribute('transform');
    for (const c of [...this.coins, ...this.hearts]) c.el?.setAttribute('opacity', '0');
    for (const k of ['glow', 'restCoins', 'eyeLSpark', 'eyeRSpark']) this.p[k]?.removeAttribute('opacity');
    this.p.grin?.setAttribute('opacity', '0');
    if (this.p.talk) this.p.talk.style.opacity = '0';
    if (this.p.mouth) this.p.mouth.style.opacity = '1';
    this.poser.rest();
  }
}

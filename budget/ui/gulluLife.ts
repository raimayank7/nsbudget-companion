/* Gullu's motion engine (owner 7 Dec 2026: "Gullu isn't that much friendly and lively"). Instead of separate CSS steps, one small
   loop moves every part with springs, so Gullu always breathes, sways, blinks and looks around, squashes when it lands, swings
   its arms and wobbles its coin, and walks a little now and then. Actions (hop, wave, cheer, worry, thumbs up, point, jingle,
   talk, peek in) are asked for from outside.
   - It runs only while the page is visible and movement is allowed (Settings › Show animations, and reduce motion).
   - After a while with nothing happening it settles and the loop stops; any tap, scroll or action wakes it again.
   - Transforms are set as SVG attributes, so the browser's animation list stays empty (tests count it). */

export type Action = 'hop' | 'wave' | 'cheer' | 'worry' | 'thumbs' | 'point' | 'jingle' | 'dance' | 'nod' | 'peek' | 'walk'
  /* Batch 1 (owner 8 Dec 2026: "livelier"): surprised at a big amount, proud of a saving, a yawn and stretch at night, looking around */
  | 'surprise' | 'proud' | 'yawn' | 'stretch' | 'look';
import { Poser, restPose } from './artPose';
const calm = (): boolean => 'still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;

/* a spring that follows its target, with a little overshoot */
class Spring {
  v = 0;
  constructor(public x: number, public to = x, private k = 170, private d = 14) {}
  kick(v: number): void { this.v += v; }
  step(dt: number): void {
    const a = -this.k * (this.x - this.to) - this.d * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
  }
  get still(): boolean { return Math.abs(this.v) < 0.002 && Math.abs(this.x - this.to) < 0.002; }
}

type Opts = { mood: string; lively: boolean; walker?: HTMLElement | null };

export class Life {
  private raf = 0;
  private last = 0;
  private t = 0;
  private quietUntil = 0;
  private timers: number[] = [];
  private parts: Record<string, SVGGraphicsElement | null> = {};
  /* hop height (px up), squash (1 = normal, <1 flat and wide), body tilt (deg), arms (deg), coin, feet, walk */
  private y = 0; private vy = 0;
  private squash = new Spring(1, 1, 320, 12);
  private tilt = new Spring(0, 0, 90, 9);
  private armL = new Spring(0, 0, 140, 11);
  private armR = new Spring(0, 0, 140, 11);
  private artArmL: SVGGElement | null = null;
  private artArmR: SVGGElement | null = null;
  private coin = new Spring(0, 0, 120, 6);
  private coinY = new Spring(0, 0, 200, 10);
  private walkX = new Spring(0, 0, 40, 11);
  private blink = 0;
  private nextBlink = 1.2;
  private talking = false;
  private talkOpen = 0;
  private nextSyllable = 0;
  private wave = 0;
  private shiver = 0;
  private stepPhase = 0;
  private nextIdle = 2.5;
  private eyeS = new Spring(1, 1, 220, 12);   /* eye size: wide when surprised */
  private eyeX = new Spring(0, 0, 90, 10);    /* where the eyes look, sideways */
  private oMouth = 0;                         /* a round open mouth (surprise, yawn), seconds left */
  private oSize = 0;
  private poser: Poser;

  constructor(public svg: SVGSVGElement, private o: Opts) {
    for (const k of ['hop', 'body', 'armL', 'armR', 'coin', 'eyes', 'footL', 'footR', 'talk', 'mouth', 'shadow', 'extra']) this.parts[k] = svg.querySelector(`[data-p="${k}"]`);
    this.poser = new Poser(svg, restPose(o.mood));
    this.poser.rest();
    document.addEventListener('visibilitychange', this.onVisible);
    /* tests set window.__gullus = [] to reach each Gullu and ask for an action */
    (window as unknown as { __gullus?: Life[] }).__gullus?.push(this);
    if (!calm()) this.wake(o.lively ? 40 : 7);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.timers.forEach(clearTimeout);
    document.removeEventListener('visibilitychange', this.onVisible);
    if (this.o.walker) this.o.walker.style.transform = '';
  }

  private onVisible = (): void => { if (document.visibilityState === 'visible') this.wake(this.o.lively ? 30 : 4); };

  /* keep moving for at least this many seconds */
  wake(seconds = 20): void {
    if (calm()) return;
    this.quietUntil = Math.max(this.quietUntil, this.t + seconds);
    if (!this.raf && document.visibilityState === 'visible') { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  }

  setTalking(on: boolean): void { this.talking = on; if (on) this.wake(10); }

  private at(ms: number, f: () => void): void { this.timers.push(window.setTimeout(f, ms)); }

  private jump(power = 1): void {
    if (this.y > 0.5) return;
    this.squash.x = 0.82; this.squash.v = 0;       /* crouch first */
    this.at(90, () => { this.vy = 150 * power; this.squash.x = 1.14; this.coin.kick(-260 * power); this.coinY.kick(-120 * power); });
  }

  act(a: Action, dx = 0, dy = 0): void {
    if (calm()) return;
    this.wake(a === 'walk' ? 14 : 8);
    const clip = this.poser.play(a, performance.now());
    switch (a) {
      case 'hop': this.jump(); break;
      case 'nod': this.tilt.kick(-60); this.squash.kick(-1.2); break;
      case 'wave': if (clip) break; this.wave = 2.2; this.armR.to = -18; this.at(2200, () => { this.armR.to = 0; }); break;
      case 'thumbs': this.armR.to = -22; this.jump(0.6); this.at(1400, () => { this.armR.to = 0; }); break;
      case 'cheer':
        if (clip) break;   /* the cheer clip moves him itself */
        this.armL.to = 22; this.armR.to = -22; this.jump(1.2); this.at(700, () => this.jump(1));
        this.at(1700, () => { this.armL.to = 0; this.armR.to = 0; }); break;
      case 'dance':
        for (let i = 0; i < 4; i++) this.at(i * 420, () => { this.tilt.to = i % 2 ? 9 : -9; this.armL.to = i % 2 ? 45 : -15; this.armR.to = i % 2 ? 15 : -45; this.jump(0.5); });
        this.at(1800, () => { this.tilt.to = 0; this.armL.to = 0; this.armR.to = 0; }); break;
      case 'worry':
        this.armL.to = 40; this.armR.to = -40; this.shiver = 0.9;
        this.at(1600, () => { this.armL.to = 0; this.armR.to = 0; }); break;
      case 'point': {
        /* lean and point towards a spot (dx, dy from Gullu, -1..1) */
        /* the arms rest pointing out and a little up (right -40 deg, left -140 deg); turn them to the spot */
        const ang = Math.atan2(dy, dx) * 180 / Math.PI;
        const turn = (from: number): number => ((ang - from + 540) % 360) - 180;
        if (dx >= 0) this.armR.to = turn(-40); else this.armL.to = turn(-140);
        this.tilt.to = Math.max(-8, Math.min(8, dx * 8));
        this.at(2600, () => { this.armL.to = 0; this.armR.to = 0; this.tilt.to = 0; }); break;
      }
      case 'jingle':
        /* the coin spins up out of the slot and drops back in */
        this.coinY.kick(-260); this.coin.kick(900); this.jump(0.5); break;
      case 'peek':
        this.walkX.x = -110; this.walkX.v = 0; this.walkX.to = 0; this.stepPhase = 0;
        this.at(150, () => this.jump(0.5)); this.at(650, () => this.jump(0.5)); this.at(1300, () => this.act('wave')); break;
      case 'surprise':
        this.eyeS.to = 1.35; this.oMouth = 1.1; this.oSize = 0.75; this.tilt.kick(-80); this.squash.x = 1.12; this.coinY.kick(-160);
        this.armL.to = 30; this.armR.to = -30;
        this.at(1100, () => { this.eyeS.to = 1; this.armL.to = 0; this.armR.to = 0; }); break;
      case 'proud':
        this.squash.to = 1.07; this.tilt.kick(40); this.armL.to = -25; this.armR.to = 25; this.coin.kick(500);
        this.at(450, () => { this.tilt.kick(-60); }); this.at(1500, () => { this.squash.to = 1; this.armL.to = 0; this.armR.to = 0; }); break;
      case 'yawn':
        this.oMouth = 1.6; this.oSize = 1; this.eyeS.to = 0.55; this.armL.to = 35; this.armR.to = -35; this.squash.to = 1.06;
        this.at(1600, () => { this.eyeS.to = 1; this.armL.to = 0; this.armR.to = 0; this.squash.to = 1; }); break;
      case 'stretch':
        this.armL.to = 42; this.armR.to = -42; this.squash.to = 1.08; this.tilt.to = 4;
        this.at(900, () => { this.tilt.to = -4; }); this.at(1700, () => { this.armL.to = 0; this.armR.to = 0; this.squash.to = 1; this.tilt.to = 0; }); break;
      case 'look':
        this.eyeX.to = -2.6; this.at(900, () => { this.eyeX.to = 2.6; }); this.at(1900, () => { this.eyeX.to = 0; }); break;
      case 'walk': {
        if (!this.o.walker) break;
        const max = Math.min(90, (innerWidth - 140) / 3);
        this.walkX.to = max * (0.5 + Math.random() * 0.5);
        this.at(2600, () => { this.walkX.to = 0; });
        break;
      }
    }
  }

  private idle(): void {
    /* a small thing to do now and then, chosen by mood */
    const m = this.o.mood;
    if (m === 'sleep') { if (Math.random() < 0.3) this.act('yawn'); return; }
    /* now and then a gentle moment of life: the head moves a little, the eyes look round, a soft smile */
    if ((m === 'happy' || m === 'wave') && Math.random() < 0.35 && this.poser.alive(performance.now())) return;
    const late = new Date().getHours() >= 22 || new Date().getHours() < 5;
    const pool: Action[] = m === 'worry' ? ['worry', 'nod', 'look'] : m === 'think' ? ['nod', 'look', 'look'] : this.o.lively
      ? ['hop', 'nod', 'wave', 'jingle', 'dance', 'walk', 'walk', 'nod', 'hop', 'look', 'look', 'stretch', ...(late ? ['yawn', 'yawn'] as Action[] : [])] : ['nod', 'hop', 'look'];
    const a = pool[Math.floor(Math.random() * pool.length)]!;
    this.act(a);
  }

  private frame = (now: number): void => {
    if (calm()) { this.raf = 0; this.settle(); return; }   /* movement turned off while it ran */
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    const m = this.o.mood;
    /* gravity for hops; landing squashes */
    if (this.y > 0 || this.vy > 0) {
      this.vy -= 900 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) { this.y = 0; if (this.vy < -40) { this.squash.x = 1 - Math.min(0.14, -this.vy / 1400); this.squash.v = 0; this.coin.kick(this.vy * 0.8); } this.vy = 0; }
    }
    for (const s of [this.squash, this.tilt, this.armL, this.armR, this.coin, this.coinY, this.walkX, this.eyeS, this.eyeX]) s.step(dt);
    this.oMouth = Math.max(0, this.oMouth - dt);
    /* breathing and a slow sway, always */
    const slow = m === 'sleep' ? 0.55 : 1;
    const breath = Math.sin(this.t * 2.1 * slow) * (m === 'sleep' ? 0.03 : 0.018);
    const sway = Math.sin(this.t * 0.9 * slow) * (m === 'sleep' ? 1 : 2.2);
    /* blinking at uneven times */
    if (m !== 'sleep' && m !== 'cheer') {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) { this.blink = 0.16; this.nextBlink = 1.6 + Math.random() * 3.6 + (Math.random() < 0.2 ? -1.3 : 0); }
    }
    this.blink = Math.max(0, this.blink - dt);
    const eyeY = this.blink > 0 ? Math.max(0.08, Math.abs(this.blink - 0.08) / 0.08) : 1;
    /* talking: the mouth opens and closes in syllables */
    if (this.talking) {
      this.nextSyllable -= dt;
      if (this.nextSyllable <= 0) { this.talkOpen = this.talkOpen > 0.3 ? 0.1 : 0.45 + Math.random() * 0.55; this.nextSyllable = 0.07 + Math.random() * 0.1; }
    } else this.talkOpen = Math.max(0, this.talkOpen - dt * 6);
    /* waving and shivering */
    let armR = this.armR.x, armL = this.armL.x, shake = 0;
    if (this.wave > 0) { this.wave -= dt; armR += Math.sin(this.wave * 14) * 24; }
    if (this.shiver > 0) { this.shiver -= dt; shake = Math.sin(this.t * 70) * 1.6; }
    /* walking: little steps while moving sideways */
    const moving = Math.abs(this.walkX.v) > 4;
    if (moving) this.stepPhase += dt * 14;
    const stepL = moving ? Math.max(0, Math.sin(this.stepPhase)) * 4 : 0;
    const stepR = moving ? Math.max(0, -Math.sin(this.stepPhase)) * 4 : 0;
    const bob = moving ? Math.abs(Math.sin(this.stepPhase)) * 3 : 0;

    const sq = this.squash.x;
    const sx = 1 + (1 - sq) * 0.6 - breath * 0.5;
    const sy = sq + breath;
    const P = this.parts;
    P.hop?.setAttribute('transform', `translate(${shake.toFixed(2)} ${(-(this.y + bob)).toFixed(2)})`);
    P.body?.setAttribute('transform', `rotate(${(this.tilt.x + sway * (moving ? 2 : 1)).toFixed(2)} 60 112) translate(60 112) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-60 -112)`);
    P.armL?.setAttribute('transform', `rotate(${armL.toFixed(1)} 24 75)`);
    P.armR?.setAttribute('transform', `rotate(${armR.toFixed(1)} 96 75)`);
    /* the arms cut from the picture (HelperArt), turning at their own shoulders, with a small easy swing while resting */
    const idle = Math.sin(this.t * 1.3) * 1.6;
    for (const [el, deg] of [[this.artArmL, armL + idle], [this.artArmR, armR - idle]] as const) {
      if (!el?.isConnected) continue;
      el.setAttribute('transform', `rotate(${deg.toFixed(1)} ${el.dataset.px} ${el.dataset.py})`);
    }
    if (!this.artArmL?.isConnected || !this.artArmR?.isConnected) { this.artArmL = this.svg.querySelector('[data-artp="armL"]'); this.artArmR = this.svg.querySelector('[data-artp="armR"]'); }
    P.coin?.setAttribute('transform', `translate(0 ${this.coinY.x.toFixed(2)}) rotate(${(this.coin.x * 0.08).toFixed(1)} 60 22)`);
    P.eyes?.setAttribute('transform', `translate(${this.eyeX.x.toFixed(2)} 0) translate(60 59) scale(${this.eyeS.x.toFixed(3)} ${(this.eyeS.x * eyeY).toFixed(3)}) translate(-60 -59)`);
    P.footL?.setAttribute('transform', `translate(0 ${(-stepL).toFixed(2)})`);
    P.footR?.setAttribute('transform', `translate(0 ${(-stepR).toFixed(2)})`);
    const open = Math.max(this.talkOpen, this.oMouth > 0 ? this.oSize * Math.min(1, this.oMouth * 3) : 0);
    if (P.talk) { P.talk.setAttribute('ry', (0.5 + open * 5.5).toFixed(2)); P.talk.style.opacity = open > 0.02 ? '1' : '0'; }
    if (P.mouth) P.mouth.style.opacity = open > 0.02 ? '0' : '1';
    this.poser.frame(now, dt, this.blink > 0, open);
    if (P.shadow) { const k = Math.max(0.55, 1 - this.y / 90); P.shadow.setAttribute('transform', `translate(60 113) scale(${k.toFixed(2)} 1) translate(-60 -113)`); }
    if (P.extra && (m === 'sleep' || m === 'think')) P.extra.setAttribute('transform', `translate(0 ${(Math.sin(this.t * 1.6) * 3).toFixed(2)})`);
    if (this.o.walker) this.o.walker.style.transform = Math.abs(this.walkX.x) > 0.3 ? `translateX(${this.walkX.x.toFixed(1)}px)` : '';

    /* something small to do now and then while awake */
    this.nextIdle -= dt;
    if (this.nextIdle <= 0) { this.nextIdle = (this.o.lively ? 5 : 3) + Math.random() * 7; if (this.t < this.quietUntil - 2) this.idle(); }

    const busy = this.y > 0 || this.wave > 0 || this.shiver > 0 || this.talking || this.talkOpen > 0 || this.oMouth > 0 || moving || ![this.squash, this.armL, this.armR, this.coin, this.coinY, this.walkX, this.eyeS, this.eyeX].every((s) => s.still);
    if (this.t < this.quietUntil || busy) this.raf = requestAnimationFrame(this.frame);
    else { this.raf = 0; this.settle(); }
  };

  /* resting pose when the loop stops */
  private settle(): void {
    for (const k of ['hop', 'body', 'armL', 'armR', 'coin', 'eyes', 'footL', 'footR', 'shadow', 'extra']) this.parts[k]?.removeAttribute('transform');
    if (this.parts.talk) this.parts.talk.style.opacity = '0';
    if (this.parts.mouth) this.parts.mouth.style.opacity = '1';
    this.poser.rest();
    if (this.o.walker) this.o.walker.style.transform = '';
  }
}

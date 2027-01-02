/* Gullu's own little sounds (owner 7 Dec 2026), made on the device with the Web Audio API: no sound files are downloaded.
   Off unless the person turns on Settings › Gullu's sounds; only after a tap or key press (browsers allow sound only then),
   and never while the page is hidden. */
import { feel } from './motion';

let ctx: AudioContext | null = null;
const audio = (): AudioContext | null => {
  if (!feel('gsound') || document.visibilityState !== 'visible') return null;
  try {
    /* before any tap the browser keeps sound asleep: notes asked for then would all play later, together */
    if (ctx?.state !== 'running' && navigator.userActivation && !navigator.userActivation.isActive) return null;
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
};

/* one soft note: frequency, start (s from now), length (s), loudness, wave shape, an optional slide to another frequency */
function note(a: AudioContext, f: number, at: number, len: number, vol = 0.08, type: OscillatorType = 'sine', to?: number): void {
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

export type Sound = 'boop' | 'jingle' | 'giggle' | 'pop' | 'cheer' | 'uh-oh';
export function sound(s: Sound): void {
  const a = audio();
  if (!a) return;
  switch (s) {
    case 'boop': note(a, 520, 0, 0.12, 0.07, 'sine', 780); break;
    case 'pop': note(a, 880, 0, 0.07, 0.05, 'triangle', 1320); break;
    case 'jingle': [1568, 2093, 2637].forEach((f, i) => note(a, f, i * 0.07, 0.22, 0.05, 'triangle')); break;
    case 'giggle': for (let i = 0; i < 5; i++) note(a, 900 - i * 70, i * 0.075, 0.06, 0.05, 'square', 700 - i * 60); break;
    case 'cheer': [523, 659, 784, 1047].forEach((f, i) => note(a, f, i * 0.09, 0.2, 0.06, 'triangle')); break;
    case 'uh-oh': note(a, 440, 0, 0.16, 0.06, 'sine', 400); note(a, 330, 0.2, 0.25, 0.06, 'sine', 290); break;
  }
}

/* The link between the motion engines (gulluLife.ts, nidhiLife.ts) and the helper's one canvas (helperStage.ts).
   The engines move the whole figure (breathing, swaying, hops, tilts) and tell this what happens: an action (wave, cheer, a
   surprise...), blinking and the mouth while talking. What the helper then looks like is decided in one place only, the stage's
   director (owner 13 Dec 2026: one canvas instead of many fading layers). */

import { HelperStage } from './helperStage';

export { POSES, artUrl, ONCE_CLIPS, type Who } from './helperStage';

/* the resting picture for a mood (a greeting starts with a wave, then rests happy) */
export const restPose = (mood: string): string => (mood === 'wave' ? 'happy' : mood);
export const firstPose = (mood: string): string => mood;

export class Poser {
  private stage: HelperStage;
  constructor(svg: SVGSVGElement, base: string) {
    this.stage = HelperStage.for(svg);
    this.stage.base = base;
    this.stage.redraw();
  }
  /* an action asks for its clip or picture; true when a clip plays it (then the figure itself does not move its arm) */
  play(action: string, now: number): boolean { return this.stage.play(action, now); }
  /* the 'alive' head clip was one more layer; the resting clip gives the helper life now */
  alive(_now: number): boolean { return false; }
  /* every frame of the motion engine */
  frame(_now: number, _dt: number, blink: boolean, open: number): void { this.stage.frame(blink, open); }
  /* back to rest when the engine settles */
  rest(): void { this.stage.rest(); }
}

/* The outfit and place chosen on this device (core/wardrobe.ts has what exists and when it unlocks). Changing them tells the
   page at once, through the same event as changing the helper, so the corner helper redraws. */
import { OUTFITS, PLACES, READY, outfitKey, placeKey, type Who } from '../core/wardrobe';

const get = (k: string): string => { try { return globalThis.localStorage?.getItem('nsbudget-' + k) ?? ''; } catch { return ''; } };
const put = (k: string, v: string): void => {
  try { if (v) localStorage.setItem('nsbudget-' + k, v); else localStorage.removeItem('nsbudget-' + k); } catch { /* not kept, still works */ }
  globalThis.dispatchEvent?.(new Event('nsbudget-helper'));
};

/* '' = the helper's everyday look; an outfit whose pictures are gone from the app counts as everyday */
export const outfitOf = (who: Who): string => { const id = get('outfit-' + who); const o = OUTFITS.find((x) => x.who === who && x.id === id); return o && READY.has(outfitKey(o)) ? id : ''; };
export const setOutfit = (who: Who, id: string): void => put('outfit-' + who, id);
export const placeOf = (): string => { const id = get('place'); const p = PLACES.find((x) => x.id === id) ?? PLACES[0]!; return READY.has(placeKey(p)) ? p.id : ''; };
export const setPlace = (id: string): void => put('place', id);
export const placeUrl = (id: string): string => `./helpers/place-${id}.webp`;
/* places that also have a gently moving clip (11 Dec 2026, owner: every still picture becomes a video): helpers/video/place-<id>.mp4 */
export const PLACE_CLIPS = new Set<string>(['kerala']);
export const placeClip = (id: string): string => (PLACE_CLIPS.has(id) ? `./helpers/video/place-${id}.mp4` : '');

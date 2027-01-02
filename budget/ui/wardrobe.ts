/* The outfit and place chosen on this device (core/wardrobe.ts has what exists and when it unlocks). Changing them tells the
   page at once, through the same event as changing the helper, so the corner helper redraws. */
import { OLD_DAYS, OUTFITS, PLACES, READY, earnedBefore, opens, outfitKey, placeKey, seasonKeysOn, type Who } from '../core/wardrobe';
import { today } from '../core/money';

const get = (k: string): string => { try { return globalThis.localStorage?.getItem('nsbudget-' + k) ?? ''; } catch { return ''; } };
const put = (k: string, v: string): void => {
  try { if (v) localStorage.setItem('nsbudget-' + k, v); else localStorage.removeItem('nsbudget-' + k); } catch { /* not kept, still works */ }
  globalThis.dispatchEvent?.(new Event('nsbudget-helper'));
};

/* '' = the helper's everyday look; an outfit whose pictures are gone from the app counts as everyday */
/* outfits whose picture did not load (offline, a slow line): the everyday look for now; the choice is kept */
const broken = new Set<string>();
const redraw = (): void => { globalThis.dispatchEvent?.(new Event('nsbudget-helper')); };
export function outfitFailed(who: Who, id: string): void {
  if (!id || broken.has(who + '-' + id)) return;
  broken.add(who + '-' + id);
  redraw();
}
globalThis.addEventListener?.('online', () => { if (broken.size) { broken.clear(); redraw(); } });
export const outfitOf = (who: Who): string => { const id = get('outfit-' + who); const o = OUTFITS.find((x) => x.who === who && x.id === id); return o && READY.has(outfitKey(o)) && !broken.has(outfitKey(o)) ? id : ''; };
export const setOutfit = (who: Who, id: string): void => put('outfit-' + who, id);
export const placeOf = (): string => { const id = get('place'); const p = PLACES.find((x) => x.id === id) ?? PLACES[0]!; return READY.has(placeKey(p)) ? p.id : ''; };
export const setPlace = (id: string): void => put('place', id);
/* outfits and places earned before the unlock days got longer (11 Dec 2026): kept for good. Written once, the first time the
   best run is known after the update; an empty list is written too, so it is never worked out again. */
export const keepEarned = (best: number): void => {
  /* not while the best run still reads 0: on a phone the entries may not have loaded yet, and a new user has nothing to keep */
  if (!(best > 0)) return;
  try {
    const now = localStorage.getItem('nsbudget-wardrobe-kept');
    /* the old-days list is worked out once. keepSeason may write the list first: then it leaves a mark, and the old-days list
       is added to it here, once. */
    if (now === null) localStorage.setItem('nsbudget-wardrobe-kept', earnedBefore(best).join('|'));
    else if (localStorage.getItem('nsbudget-wardrobe-old-due')) {
      localStorage.setItem('nsbudget-wardrobe-kept', [...new Set([...now.split('|').filter(Boolean), ...earnedBefore(best)])].join('|'));
      localStorage.removeItem('nsbudget-wardrobe-old-due');
    }
  } catch { /* fine */ }
};
/* bundle items whose season is on today are kept for good (owner 11 Dec 2026: opens in the season, stays once opened).
   Runs whenever NSBudget is opened (Shell) and on the Streak page. */
export const keepSeason = (day = today()): void => {
  const add = seasonKeysOn(day);
  if (!add.length) return;
  try {
    const now = localStorage.getItem('nsbudget-wardrobe-kept');
    const have = (now ?? '').split('|').filter(Boolean);
    if (add.every((k) => have.includes(k))) return;
    if (now === null) localStorage.setItem('nsbudget-wardrobe-old-due', '1');
    localStorage.setItem('nsbudget-wardrobe-kept', [...new Set([...have, ...add])].join('|'));
  } catch { /* fine */ }
};
export const keptEarned = (): string[] => get('wardrobe-kept').split('|').filter(Boolean);
/* only what was kept from the shorter unlock days: those are not announced again; season items are, once */
export const keptOld = (): string[] => keptEarned().filter((k) => k in OLD_DAYS);
export const isEarned = (key: string, best: number, total = best): boolean => opens(key, { best, total, kept: keptEarned(), today: today() });
export const placeUrl = (id: string): string => `./helpers/place-${id}.webp`;
/* places that also have a gently moving clip (11 Dec 2026, owner: every still picture becomes a video): helpers/video/place-<id>.mp4 */
export const PLACE_CLIPS = new Set<string>(['kerala', 'himalaya', 'desert', 'marinedrive', 'tea', 'ladakh', 'goa', 'kutch']);
/* raise it when a place clip is drawn again: the service worker keeps a video until its address changes */
const PLACE_V = 1;
export const placeClip = (id: string): string => (PLACE_CLIPS.has(id) ? `./helpers/video/place-${id}.mp4?v=${PLACE_V}` : '');

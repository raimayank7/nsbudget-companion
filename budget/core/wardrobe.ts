/* Outfits and places for the helpers (owner 9 Dec 2026: "outfits and places for streak unlocks"). Earned by recording on days
   in a row: the BEST run counts, so nothing is taken away after a missed day. A few things are free from the start.
   Pictures are made by the owner (Guides/Plans and Ideas/NSBudget Characters/Outfits and Places - Your Steps.html) and
   cut out like the poses; an item shows only once its pictures are in public/app/helpers (READY below).
   Pure, so it can be tested. */
export type Who = 'gullu' | 'nidhi';
export type Outfit = { id: string; who: Who; name: string; days: number };
export type Place = { id: string; name: string; days: number };

export const OUTFITS: Outfit[] = [
  { id: 'kurta', who: 'gullu', name: 'Kurta and jacket', days: 3 },
  { id: 'cricket', who: 'gullu', name: 'Cricket day', days: 7 },
  { id: 'wedding', who: 'gullu', name: 'Wedding pagri', days: 14 },
  { id: 'winter', who: 'gullu', name: 'Winter muffler', days: 21 },
  { id: 'traveller', who: 'gullu', name: 'Traveller', days: 30 },
  { id: 'blue', who: 'nidhi', name: 'Royal blue saree', days: 3 },
  { id: 'green', who: 'nidhi', name: 'Emerald saree', days: 7 },
  { id: 'festive', who: 'nidhi', name: 'Festive maroon', days: 14 },
  { id: 'winter', who: 'nidhi', name: 'Kashmiri shawl', days: 21 },
  { id: 'golden', who: 'nidhi', name: 'Golden lotus', days: 30 },
];
export const PLACES: Place[] = [
  { id: 'kerala', name: 'Kerala backwaters', days: 0 },
  { id: 'himalaya', name: 'Himalayan valley', days: 5 },
  { id: 'desert', name: 'Desert dunes', days: 10 },
  { id: 'marinedrive', name: 'Seaside at night', days: 25 },
  { id: 'tea', name: 'Tea gardens', days: 40 },
  { id: 'ladakh', name: 'Mountain lake', days: 50 },
];
/* the poses each outfit has; actions with no picture in an outfit use its happy picture (the figure still moves) */
export const OUTFIT_POSES = ['happy', 'blink', 'talk', 'wave', 'cheer'];

/* items whose pictures are in the app: 'gullu-kurta', 'nidhi-blue', 'place-kerala' ... */
export const READY = new Set<string>(['gullu-kurta', 'gullu-cricket', 'gullu-wedding', 'gullu-winter', 'gullu-traveller', 'nidhi-blue', 'nidhi-green', 'nidhi-festive', 'nidhi-winter', 'nidhi-golden', 'place-kerala', 'place-himalaya', 'place-desert', 'place-marinedrive', 'place-tea', 'place-ladakh']);
export const outfitKey = (o: Outfit): string => `${o.who}-${o.id}`;
export const placeKey = (p: Place): string => `place-${p.id}`;

export const isOpen = (days: number, best: number): boolean => best >= days;
export const outfitsFor = (who: Who, ready = READY): Outfit[] => OUTFITS.filter((o) => o.who === who && ready.has(outfitKey(o)));
export const placesReady = (ready = READY): Place[] => PLACES.filter((p) => ready.has(placeKey(p)));

/* things newly earned with this best run that were not announced yet (free ones are never announced) */
export function newlyOpen(best: number, seen: string[], ready = READY): { key: string; name: string; kind: 'outfit' | 'place'; who?: Who }[] {
  const out: { key: string; name: string; kind: 'outfit' | 'place'; who?: Who }[] = [];
  for (const o of OUTFITS) { const k = outfitKey(o); if (ready.has(k) && o.days > 0 && isOpen(o.days, best) && !seen.includes(k)) out.push({ key: k, name: o.name, kind: 'outfit', who: o.who }); }
  for (const p of PLACES) { const k = placeKey(p); if (ready.has(k) && p.days > 0 && isOpen(p.days, best) && !seen.includes(k)) out.push({ key: k, name: p.name, kind: 'place' }); }
  return out;
}

/* the next thing to earn, for "3 more days to unlock Cricket day" */
export function nextUp(best: number, who: Who, ready = READY): { name: string; days: number; left: number } | null {
  const all = [...outfitsFor(who, ready).map((o) => ({ name: o.name, days: o.days })), ...placesReady(ready).map((p) => ({ name: p.name, days: p.days }))]
    .filter((x) => !isOpen(x.days, best)).sort((a, b) => a.days - b.days);
  const n = all[0];
  return n ? { ...n, left: n.days - best } : null;
}

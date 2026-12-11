/* Outfits and places for the helpers (owner 9 Dec 2026: "outfits and places for streak unlocks"). Earned by recording on days
   in a row: the BEST run counts, so nothing is taken away after a missed day. A few things are free from the start.
   Pictures are made by the owner (Guides/Plans and Ideas/NSBudget Characters/Outfits and Places - Your Steps.html) and
   cut out like the poses; an item shows only once its pictures are in public/app/helpers (READY below).
   Pure, so it can be tested. */
export type Who = 'gullu' | 'nidhi';
export type Outfit = { id: string; who: Who; name: string; days: number };
export type Place = { id: string; name: string; days: number };

export const OUTFITS: Outfit[] = [
  { id: 'kurta', who: 'gullu', name: 'Kurta and jacket', days: 7 },
  { id: 'cricket', who: 'gullu', name: 'Cricket day', days: 21 },
  { id: 'wedding', who: 'gullu', name: 'Wedding pagri', days: 45 },
  { id: 'winter', who: 'gullu', name: 'Winter muffler', days: 75 },
  { id: 'traveller', who: 'gullu', name: 'Traveller', days: 100 },
  { id: 'blue', who: 'nidhi', name: 'Royal blue saree', days: 7 },
  { id: 'green', who: 'nidhi', name: 'Emerald saree', days: 21 },
  { id: 'festive', who: 'nidhi', name: 'Festive maroon', days: 45 },
  { id: 'winter', who: 'nidhi', name: 'Kashmiri shawl', days: 75 },
  { id: 'golden', who: 'nidhi', name: 'Golden lotus', days: 100 },
  /* owner 11 Dec 2026: "Character outfits is minimum, let's introduce more": one more outfit every 30 days up to a year; they show once
     their pictures are in public/app/helpers and the key is in READY */
  { id: 'raincoat', who: 'gullu', name: "Monsoon raincoat", days: 135 },
  { id: 'holi', who: 'gullu', name: "Holi colours", days: 165 },
  { id: 'kite', who: 'gullu', name: "Kite day", days: 195 },
  { id: 'chef', who: 'gullu', name: "Chef's apron", days: 225 },
  { id: 'farmer', who: 'gullu', name: "Punjabi farmer", days: 255 },
  { id: 'lala', who: 'gullu', name: "Shopkeeper", days: 285 },
  { id: 'diwali', who: 'gullu', name: "Diwali kurta", days: 315 },
  { id: 'graduate', who: 'gullu', name: "Graduation day", days: 345 },
  { id: 'kasavu', who: 'nidhi', name: 'Kerala kasavu', days: 135 },
  { id: 'durga', who: 'nidhi', name: 'Durga Puja red and white', days: 165 },
  { id: 'navratri', who: 'nidhi', name: 'Navratri chaniya choli', days: 195 },
  { id: 'banarasi', who: 'nidhi', name: 'Banarasi silk', days: 225 },
  { id: 'ghagra', who: 'nidhi', name: 'Rajasthani ghagra', days: 255 },
  { id: 'paithani', who: 'nidhi', name: 'Paithani', days: 285 },
  { id: 'kanjeevaram', who: 'nidhi', name: 'Kanjeevaram', days: 315 },
  { id: 'bridal', who: 'nidhi', name: 'Bridal lehenga', days: 345 },
  /* year two and later (owner 11 Dec 2026: "why thinking of only 1 year?"): days above a year count the days NSBudget was used
     in all, not in a row (see isOpen); more can be added every year the same way */
  { id: 'bhangra', who: 'gullu', name: 'Bhangra day', days: 395 },
  { id: 'trekker', who: 'gullu', name: 'Snow trekker', days: 455 },
  { id: 'beach', who: 'gullu', name: 'Beach holiday', days: 515 },
  { id: 'yoga', who: 'gullu', name: 'Morning yoga', days: 575 },
  { id: 'pilot', who: 'gullu', name: 'Little pilot', days: 635 },
  { id: 'astronaut', who: 'gullu', name: 'Space explorer', days: 695 },
  { id: 'mekhela', who: 'nidhi', name: 'Assamese mekhela chador', days: 395 },
  { id: 'phulkari', who: 'nidhi', name: 'Phulkari suit', days: 455 },
  { id: 'sambalpuri', who: 'nidhi', name: 'Sambalpuri saree', days: 515 },
  { id: 'chikankari', who: 'nidhi', name: 'Lucknowi chikankari', days: 575 },
  { id: 'mysoresilk', who: 'nidhi', name: 'Mysore silk', days: 635 },
  { id: 'silver', who: 'nidhi', name: 'Silver moonlight', days: 695 },
];
export const PLACES: Place[] = [
  { id: 'kerala', name: 'Kerala backwaters', days: 0 },
  { id: 'himalaya', name: 'Himalayan valley', days: 14 },
  { id: 'desert', name: 'Desert dunes', days: 30 },
  { id: 'marinedrive', name: 'Seaside at night', days: 60 },
  { id: 'tea', name: 'Tea gardens', days: 90 },
  { id: 'ladakh', name: 'Mountain lake', days: 120 },
  { id: 'goa', name: 'Goa beach at sunset', days: 150 },
  { id: 'kutch', name: 'White desert of Kutch', days: 210 },
  { id: 'meghalaya', name: 'Meghalaya waterfall', days: 270 },
  { id: 'hampi', name: 'Hampi at dawn', days: 330 },
  { id: 'mysore', name: 'Mysore palace lights', days: 365 },
  { id: 'andaman', name: 'Andaman lagoon', days: 425 },
  { id: 'sundarbans', name: 'Sundarbans mangroves', days: 485 },
  { id: 'jaipur', name: 'Jaipur pink city', days: 545 },
  { id: 'darjeeling', name: 'Darjeeling hills', days: 605 },
  { id: 'spiti', name: 'Spiti valley', days: 665 },
  { id: 'kanyakumari', name: 'Kanyakumari sunrise', days: 730 },
];
/* the poses each outfit has; actions with no picture in an outfit use its happy picture (the figure still moves) */
export const OUTFIT_POSES = ['happy', 'blink', 'talk', 'wave', 'cheer'];

/* items whose pictures are in the app: 'gullu-kurta', 'nidhi-blue', 'place-kerala' ... */
export const READY = new Set<string>(['gullu-kurta', 'gullu-cricket', 'gullu-wedding', 'gullu-winter', 'gullu-traveller', 'nidhi-blue', 'nidhi-green', 'nidhi-festive', 'nidhi-winter', 'nidhi-golden', 'place-kerala', 'place-himalaya', 'place-desert', 'place-marinedrive', 'place-tea', 'place-ladakh', 'gullu-raincoat', 'nidhi-kasavu', 'place-goa', 'gullu-holi', 'gullu-kite', 'gullu-chef', 'gullu-farmer', 'gullu-lala', 'nidhi-durga', 'nidhi-navratri', 'nidhi-banarasi', 'nidhi-ghagra', 'nidhi-paithani', 'place-kutch', 'place-meghalaya']);
export const outfitKey = (o: Outfit): string => `${o.who}-${o.id}`;
export const placeKey = (p: Place): string => `place-${p.id}`;

/* owner 11 Dec 2026: "the unlock between times should be longer": an outfit or place about every two to four weeks, the gaps
   growing (7, 14, 21, 30, 45, 60, 75, 90, 100, 120 days). What someone had already earned under the shorter days they keep:
   ui/wardrobe.ts keepEarned() writes that list once, from these old days. */
export const OLD_DAYS: Record<string, number> = { 'gullu-kurta': 3, 'gullu-cricket': 7, 'gullu-wedding': 14, 'gullu-winter': 21, 'gullu-traveller': 30, 'nidhi-blue': 3, 'nidhi-green': 7, 'nidhi-festive': 14, 'nidhi-winter': 21, 'nidhi-golden': 30, 'place-kerala': 0, 'place-himalaya': 5, 'place-desert': 10, 'place-marinedrive': 25, 'place-tea': 40, 'place-ladakh': 50 };
export const earnedBefore = (best: number): string[] => Object.keys(OLD_DAYS).filter((k) => OLD_DAYS[k]! > 0 && best >= OLD_DAYS[k]!);
/* up to a year: the best run of days in a row; above a year: the days NSBudget was used in all (a 700-day run is not something
   to ask of anyone, but a long-time user keeps getting something new). total defaults to best for old callers. */
export const YEAR = 365;
export const byTotal = (days: number): boolean => days > YEAR;
export const isOpen = (days: number, best: number, total = best): boolean => (byTotal(days) ? total : best) >= days;
export const outfitsFor = (who: Who, ready = READY): Outfit[] => OUTFITS.filter((o) => o.who === who && ready.has(outfitKey(o)));
export const placesReady = (ready = READY): Place[] => PLACES.filter((p) => ready.has(placeKey(p)));

/* things newly earned with this best run that were not announced yet (free ones are never announced) */
export function newlyOpen(best: number, seen: string[], ready = READY, total = best): { key: string; name: string; kind: 'outfit' | 'place'; who?: Who }[] {
  const out: { key: string; name: string; kind: 'outfit' | 'place'; who?: Who }[] = [];
  for (const o of OUTFITS) { const k = outfitKey(o); if (ready.has(k) && o.days > 0 && isOpen(o.days, best, total) && !seen.includes(k)) out.push({ key: k, name: o.name, kind: 'outfit', who: o.who }); }
  for (const p of PLACES) { const k = placeKey(p); if (ready.has(k) && p.days > 0 && isOpen(p.days, best, total) && !seen.includes(k)) out.push({ key: k, name: p.name, kind: 'place' }); }
  return out;
}

/* the next thing to earn, for "3 more days to unlock Cricket day" */
export function nextUp(best: number, who: Who, ready = READY, kept: string[] = [], total = best): { name: string; days: number; left: number; total: boolean } | null {
  const all = [...outfitsFor(who, ready).map((o) => ({ key: outfitKey(o), name: o.name, days: o.days })), ...placesReady(ready).map((p) => ({ key: placeKey(p), name: p.name, days: p.days }))]
    .filter((x) => !isOpen(x.days, best, total) && !kept.includes(x.key)).sort((a, b) => a.days - b.days).map(({ name, days }) => ({ name, days }));
  const n = all[0];
  return n ? { ...n, left: n.days - (byTotal(n.days) ? total : best), total: byTotal(n.days) } : null;
}

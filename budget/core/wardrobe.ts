/* Outfits and places for the helpers (owner 9 Dec 2026: "outfits and places for streak unlocks"). Earned by recording on days
   in a row: the BEST run counts, so nothing is taken away after a missed day. A few things are free from the start.
   Pictures are made by the owner (Guides/Plans and Ideas/NSBudget Characters/Outfits and Places - Your Steps.html) and
   cut out like the poses; an item shows only once its pictures are in public/app/helpers (READY below).
   Pure, so it can be tested. */
export type Who = 'gullu' | 'nidhi';
/* days: the unlock day count (see isOpen). Items that open only through their bundle (a season, or the bundle's best run)
   have no days of their own. */
export type Outfit = { id: string; who: Who; name: string; days?: number };
export type Place = { id: string; name: string; days?: number };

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
  /* bundles (owner 11 Dec 2026, BUNDLES below): these open only through their bundle */
  { id: 'monsoon', who: 'nidhi', name: 'Monsoon saree and umbrella' },
  { id: 'crown', who: 'gullu', name: 'Gold-edged pot' },
  { id: 'crown', who: 'nidhi', name: 'Lotus jewel crown' },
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
  { id: 'monsoon', name: 'Rainy street' },
  { id: 'lohri', name: 'Mustard fields' },
  { id: 'treasure', name: 'Treasure hall' },
];

/* Outfit bundles (owner 11 Dec 2026, Guides/Plans and Ideas/NSBudget Characters/Outfit Bundles and Community Outfits - Plan.html):
   a Gullu outfit, a Nidhi outfit and a place on one theme, earned and free, never sold. A bundle opens in its season (and
   stays once opened: ui/wardrobe.ts keepSeason) or at a best run of days in a row. An item that also has its own days opens
   by either rule, whichever comes first. Nothing is ever taken away. */
export type SeasonId = 'monsoon' | 'lohri';
/* month-day windows, both ends included; a window may run over the new year (from > to) */
export const SEASONS: Record<SeasonId, { from: string; to: string; words: string; short: string }> = {
  monsoon: { from: '06-01', to: '09-30', words: 'Opens in the monsoon (June to September)', short: 'in the monsoon' },
  lohri: { from: '01-10', to: '01-16', words: 'Opens in Lohri week', short: 'in Lohri week' },
};
export type Bundle = { id: string; name: string; gullu: string; nidhi: string; place: string; season?: SeasonId; run?: number };
export const BUNDLES: Bundle[] = [
  { id: 'monsoon', name: 'Monsoon', gullu: 'raincoat', nidhi: 'monsoon', place: 'monsoon', season: 'monsoon' },
  { id: 'lohri', name: 'Lohri', gullu: 'bhangra', nidhi: 'phulkari', place: 'lohri', season: 'lohri' },
  { id: 'crown', name: "Saver's crown", gullu: 'crown', nidhi: 'crown', place: 'treasure', run: 60 },
];
export const bundleKeys = (b: Bundle): string[] => [`gullu-${b.gullu}`, `nidhi-${b.nidhi}`, `place-${b.place}`];
export const bundleOf = (key: string): Bundle | undefined => BUNDLES.find((b) => bundleKeys(b).includes(key));
/* is today ('YYYY-MM-DD') inside the season? */
export function inSeason(id: SeasonId, today: string): boolean {
  const s = SEASONS[id], md = today.slice(5, 10);
  return s.from <= s.to ? md >= s.from && md <= s.to : md >= s.from || md <= s.to;
}
/* the season items to keep for good when NSBudget is opened today */
export const seasonKeysOn = (today: string): string[] => BUNDLES.filter((b) => b.season && inSeason(b.season, today)).flatMap(bundleKeys);
/* how an item opens: its own days, else its bundle's run; and its bundle's season */
export function ruleOf(key: string): { days?: number; season?: SeasonId } {
  const o = key.startsWith('place-') ? PLACES.find((p) => placeKey(p) === key) : OUTFITS.find((x) => outfitKey(x) === key);
  const b = bundleOf(key);
  return { days: o?.days ?? b?.run, season: b?.season };
}
/* open by any rule: days (best run or days in all, see isOpen), a season that is on today, or kept (earned before, or a season
   that was on when NSBudget was opened) */
export type Ctx = { best: number; total?: number; kept?: string[]; today?: string };
export function opens(key: string, c: Ctx): boolean {
  const r = ruleOf(key);
  if (r.days !== undefined && isOpen(r.days, c.best, c.total ?? c.best)) return true;
  if (r.season && c.today && inSeason(r.season, c.today)) return true;
  return !!c.kept?.includes(key);
}
const dayWords = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;
/* the words under a locked item: "At 60 days in a row", "Opens in Lohri week", "At 135 days in a row, or in the monsoon" */
export function lockWords(key: string): string {
  const r = ruleOf(key);
  const at = r.days === undefined ? '' : byTotal(r.days) ? `At ${dayWords(r.days)} used in all` : `At ${dayWords(r.days)} in a row`;
  if (!r.season) return at;
  return at ? `${at}, or ${SEASONS[r.season].short}` : SEASONS[r.season].words;
}
/* the poses each outfit has; actions with no picture in an outfit use its happy picture (the figure still moves) */
export const OUTFIT_POSES = ['happy', 'blink', 'talk', 'wave', 'cheer'];

/* items whose pictures are in the app: 'gullu-kurta', 'nidhi-blue', 'place-kerala' ... */
export const READY = new Set<string>(['gullu-kurta', 'gullu-cricket', 'gullu-wedding', 'gullu-winter', 'gullu-traveller', 'nidhi-blue', 'nidhi-green', 'nidhi-festive', 'nidhi-winter', 'nidhi-golden', 'place-kerala', 'place-himalaya', 'place-desert', 'place-marinedrive', 'place-tea', 'place-ladakh', 'gullu-raincoat', 'nidhi-kasavu', 'place-goa', 'gullu-holi', 'gullu-kite', 'gullu-chef', 'gullu-farmer', 'gullu-lala', 'nidhi-durga', 'nidhi-navratri', 'nidhi-banarasi', 'nidhi-ghagra', 'nidhi-paithani', 'place-kutch', 'place-meghalaya', 'gullu-diwali', 'gullu-graduate', 'gullu-bhangra', 'gullu-trekker', 'gullu-beach', 'gullu-yoga', 'gullu-pilot', 'gullu-astronaut', 'gullu-crown', 'nidhi-kanjeevaram', 'nidhi-bridal', 'nidhi-mekhela', 'nidhi-phulkari', 'nidhi-sambalpuri', 'nidhi-chikankari', 'nidhi-mysoresilk', 'nidhi-silver', 'nidhi-monsoon', 'nidhi-crown', 'place-hampi', 'place-mysore', 'place-andaman', 'place-sundarbans', 'place-jaipur', 'place-darjeeling', 'place-spiti', 'place-kanyakumari', 'place-monsoon', 'place-lohri', 'place-treasure']);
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
/* bundle: set when the item is part of a bundle, so the helper can name the bundle. today and kept let bundle items open by
   their season (now, or kept from an earlier visit in the season). */
export type Fresh = { key: string; name: string; kind: 'outfit' | 'place'; who?: Who; bundle?: string };
export function newlyOpen(best: number, seen: string[], ready = READY, total = best, today = '', kept: string[] = []): Fresh[] {
  const out: Fresh[] = [];
  const c: Ctx = { best, total, today, kept };
  const free = (k: string): boolean => ruleOf(k).days === 0;
  for (const o of OUTFITS) { const k = outfitKey(o); if (ready.has(k) && !free(k) && opens(k, c) && !seen.includes(k)) out.push({ key: k, name: o.name, kind: 'outfit', who: o.who, bundle: bundleOf(k)?.name }); }
  for (const p of PLACES) { const k = placeKey(p); if (ready.has(k) && !free(k) && opens(k, c) && !seen.includes(k)) out.push({ key: k, name: p.name, kind: 'place', bundle: bundleOf(k)?.name }); }
  /* bundle items first, so the announcement names the bundle */
  return [...out.filter((x) => x.bundle), ...out.filter((x) => !x.bundle)];
}

/* what is defined but has no pictures yet, for "Coming soon" at the end of the wardrobe: the bundles (both helpers and the
   place, only the parts not in the app yet), then this helper's other outfits and the other places */
export type Soon = { key: string; name: string; kind: 'outfit' | 'place'; who?: Who; words: string };
export function comingSoon(who: Who, ready = READY): { bundles: { id: string; name: string; items: Soon[] }[]; outfits: Soon[]; places: Soon[] } {
  const soon = (key: string): Soon => {
    const o = OUTFITS.find((x) => outfitKey(x) === key), p = PLACES.find((x) => placeKey(x) === key);
    return { key, name: (o ?? p)!.name, kind: o ? 'outfit' : 'place', who: o?.who, words: lockWords(key) };
  };
  const inBundle = new Set(BUNDLES.flatMap(bundleKeys));
  const bundles = BUNDLES.map((b) => ({ id: b.id, name: b.name, items: bundleKeys(b).filter((k) => !ready.has(k)).map(soon) })).filter((b) => b.items.length);
  const order = (k: string): number => ruleOf(k).days ?? 1e9;
  const outfits = OUTFITS.filter((o) => o.who === who).map(outfitKey).filter((k) => !ready.has(k) && !inBundle.has(k)).sort((a, b) => order(a) - order(b)).map(soon);
  const places = PLACES.map(placeKey).filter((k) => !ready.has(k) && !inBundle.has(k)).sort((a, b) => order(a) - order(b)).map(soon);
  return { bundles, outfits, places };
}

/* the next thing to earn, for "3 more days to unlock Cricket day" */
export function nextUp(best: number, who: Who, ready = READY, kept: string[] = [], total = best): { key: string; name: string; days: number; left: number; total: boolean } | null {
  /* items that open only in a season are not "next": there is nothing to count towards */
  const all = [...outfitsFor(who, ready).map((o) => ({ key: outfitKey(o), name: o.name })), ...placesReady(ready).map((p) => ({ key: placeKey(p), name: p.name }))]
    .map((x) => ({ ...x, days: ruleOf(x.key).days })).filter((x): x is { key: string; name: string; days: number } => x.days !== undefined)
    .filter((x) => !isOpen(x.days, best, total) && !kept.includes(x.key)).sort((a, b) => a.days - b.days).map(({ key, name, days }) => ({ key, name, days }));
  const n = all[0];
  return n ? { ...n, left: n.days - (byTotal(n.days) ? total : best), total: byTotal(n.days) } : null;
}

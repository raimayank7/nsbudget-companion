/* Dates as apps and banks write them ("17/11/2026", "Nov 17, 2026", "Sept 3, 2026", "17 Nov, 2026"), shared by the statement
   import and the payment screenshot reader. */
/* with the first four letters too, as a full month name is often cut there ("june", "janu") */
export const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  janu: 1, febr: 2, marc: 3, apri: 4, june: 6, july: 7, augu: 8, octo: 10, nove: 11, dece: 12 };
const pad = (n: number): string => String(n).padStart(2, '0');
export function iso(y: number, m: number, d: number): string {
  if (y < 100) y += 2000;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : '';
}
/* "17/11/2026", "Nov 17, 2026", "Sept 7, 2026", "17 Nov, 2026", "17 Nov 2026", an Excel date or day number. "17 Nov" (no year) gives ''. */
export function dayOf(v: unknown): string {
  if (v instanceof Date && !isNaN(+v)) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v + 1e-6) * 864e5).toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return iso(+m[1]!, +m[2]!, +m[3]!);
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/))) return iso(+m[3]!, +m[2]!, +m[1]!);
  if ((m = s.match(/^([A-Za-z]{3})[A-Za-z]*\.? (\d{1,2}),? (\d{4})\b/)) && MON[m[1]!.toLowerCase()]) return iso(+m[3]!, MON[m[1]!.toLowerCase()]!, +m[2]!);
  if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[A-Za-z]*,? (\d{4})\b/)) && MON[m[2]!.toLowerCase()]) return iso(+m[3]!, MON[m[2]!.toLowerCase()]!, +m[1]!);
  return '';
}

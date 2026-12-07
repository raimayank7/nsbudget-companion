/* Festival looks for Gullu (owner 7 Dec 2026), drawn by us, switchable off in Settings (Festival looks).
   Moving festivals only on dates checked against panchang listings (7 Dec 2026): Diwali 29 Oct 2027 and 17 Oct 2028
   (Lakshmi Puja, New Delhi), Holi 22 Mar 2027. Add each new year's dates here once they are confirmed; a missing year simply
   shows no look. Pure, so it can be tested. */
export type Look = 'diya' | 'colours' | 'kite' | 'santa' | 'tricolour' | 'newyear';
export type Festival = { key: string; look: Look; en: string; hinglish: string };

const MOVING: { date: string; before: number; after: number; f: Omit<Festival, 'key'> & { name: string } }[] = [
  { date: '2027-10-29', before: 2, after: 1, f: { name: 'diwali', look: 'diya', en: 'Happy Diwali! May your pot always stay full of light and savings.', hinglish: 'Happy Diwali! Tumhara gullak hamesha bhara rahe!' } },
  { date: '2028-10-17', before: 2, after: 1, f: { name: 'diwali', look: 'diya', en: 'Happy Diwali! May your pot always stay full of light and savings.', hinglish: 'Happy Diwali! Tumhara gullak hamesha bhara rahe!' } },
  { date: '2027-03-22', before: 1, after: 0, f: { name: 'holi', look: 'colours', en: 'Happy Holi! Lots of colour, and a little less spending on gulal, maybe?', hinglish: 'Happy Holi! Rang khoob, kharcha thoda kam!' } },
];
/* every year on the same date: [month-day, look, words] */
const FIXED: [string, Look, string, string, string][] = [
  ['01-01', 'newyear', 'newyear', 'Happy New Year! A fresh year for your savings.', 'Happy New Year! Naya saal, nayi bachat!'],
  ['01-13', 'kite', 'lohri', 'Happy Lohri!', 'Lohri di lakh lakh vadhaiyan!'],
  ['01-14', 'kite', 'sankranti', 'Happy Makar Sankranti! Fly high, save higher.', 'Happy Sankranti! Patang oonchi, bachat aur oonchi!'],
  ['01-26', 'tricolour', 'republic', 'Happy Republic Day!', 'Republic Day ki shubhkamnayein!'],
  ['08-15', 'tricolour', 'independence', 'Happy Independence Day!', 'Swatantrata Diwas ki shubhkamnayein!'],
  ['12-25', 'santa', 'christmas', 'Merry Christmas! Ho ho ho, and a full pot.', 'Merry Christmas! Gullak bhara rahe!'],
];

const days = (a: string, b: string): number => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);

export function festivalOn(day: string): Festival | null {
  for (const m of MOVING) {
    const d = days(day, m.date);
    if (d >= -m.before && d <= m.after) return { key: m.f.name + ':' + m.date, look: m.f.look, en: m.f.en, hinglish: m.f.hinglish };
  }
  const f = FIXED.find(([md]) => day.slice(5) === md);
  return f ? { key: f[2] + ':' + day.slice(0, 4), look: f[1], en: f[3], hinglish: f[4] } : null;
}

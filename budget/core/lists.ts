/* The ready-made lists. They hold only general names, such as "Fixed deposit". Company names are typed by the person. */
import data from '../data/lists.json';
import type { AccountType } from './model';

export type ListId = 'E' | 'S' | 'V' | 'D' | 'I' | 'O';
export type Ready = { id: string; name: string; list: ListId; type: AccountType; locked: boolean; note: string; group: string; groupName: string; search: string };

export const LISTS = data.lists as Record<ListId, string>;
export const SECTIONS = data.sections as Record<string, string>;
export const GROUP_LIST: { id: string; name: string }[] = data.groups.map(({ id, name }) => ({ id, name }));
export const groupName = (id: string): string => GROUP_LIST.find((g) => g.id === id)?.name ?? '';

export const READY: Ready[] = data.groups.flatMap((g) => (g.items as [string, string, string, number, number][]).map(([name, list, type, locked, note]) => ({
  id: `${g.id}|${list}|${name}`, name, list: list as ListId, type: type as AccountType, locked: !!locked, note: data.notes[note]!, group: g.id, groupName: g.name, search: `${name} ${g.name}`.toLowerCase(),
})));

/* Other words people may type. */
const WORDS: Record<string, string> = {
  fd: 'fixed deposit', rd: 'recurring deposit', sip: 'fund', mf: 'mutual fund', ppf: 'public provident fund', ssy: 'sukanya', scss: 'senior citizens savings', nsc: 'national savings certificate', kvp: 'kisan vikas',
  bike: 'two-wheeler', scooter: 'two-wheeler', emi: 'loan', udhaar: 'shop credit', bijli: 'electricity', kirana: 'groceries', ration: 'groceries', petrol: 'petrol', dish: 'dth', doctor: 'doctor', tuition: 'tuition',
  jewellery: 'jewellery', jewelry: 'jewellery', uber: 'taxi', cab: 'taxi', gpf: 'general provident fund', bnpl: 'pay later', lpg: 'cooking gas', cylinder: 'cooking gas',
};

/* Names that start with the search come first, then other names, and then groups. All words must match. */
export function searchReady(text: string, list: ListId | ''): Ready[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const all = list ? READY.filter((x) => x.list === list) : READY;
  if (!words.length) return all;
  const whole = words.join(' ');
  const fits = (x: Ready, w: string): boolean => x.search.includes(w) || (!!WORDS[w] && x.search.includes(WORDS[w]));
  const rank = (x: Ready): number => {
    const n = x.name.toLowerCase();
    if (n === whole) return 0;
    if (n.startsWith(whole)) return 1;
    return words.every((w) => n.includes(w) || (!!WORDS[w] && n.includes(WORDS[w]))) ? 2 : 3;
  };
  return all.filter((x) => words.every((w) => fits(x, w))).map((x) => ({ x, r: rank(x) })).sort((a, b) => a.r - b.r || a.x.name.localeCompare(b.x.name)).map((y) => y.x);
}

/* Who helps you (owner 7 Dec 2026: "an optional assistant Nidhi like Gullu, chosen from Settings"): Gullu, the clay gullak, or
   Nidhi, a small figure in the style of Goddess Lakshmi. Kept on this device. Its own file, with nothing that needs a page,
   so the drawings can also be made outside a browser (tests). */
export type Helper = 'gullu' | 'nidhi';
const read = (): string => { try { return globalThis.localStorage?.getItem('nsbudget-helper') ?? ''; } catch { return ''; } };
export const helper = (): Helper => (read() === 'nidhi' ? 'nidhi' : 'gullu');
export const helperName = (): string => (helper() === 'nidhi' ? 'Nidhi' : 'Gullu');

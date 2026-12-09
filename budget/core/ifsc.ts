/* Branch from an IFSC (owner 9 Dec 2026): when a full IFSC is typed in payment details, the bank and branch are looked up in
   the open list behind ifsc.shareyourgroup.com (RBI and NPCI's branch lists). For privacy, only the list file for the bank's
   first four letters is downloaded (one of a few parts for big banks), never the exact code: the site cannot tell which
   branch was asked for. Read only; nothing about the budget is sent. */
export const IFSC_DATA = 'https://ifsc.shareyourgroup.com/data/';

export type Branch = { bank: string; branch: string; place: string; state: string; address: string; micr: string; neft: boolean; rtgs: boolean; imps: boolean; upi: boolean };
type Index = { asof: string; parts: Record<string, number>; banks: [string, string][]; states: [string, string][] };
type Row = [number, string, string, number, string, string, string, string, number];

/* which file holds a code: the bank's four letters, plus a part number for big banks (sum of the other characters' codes) */
export function fileOf(code: string, parts: Record<string, number>): string | null {
  const four = code.slice(0, 4), part = parts[four];
  if (part == null) return null;
  return four + (part ? '-' + (code.slice(4).split('').reduce((n, c) => n + c.charCodeAt(0), 0) % part) : '') + '.json';
}

export function readRow(code: string, file: Record<string, Row>, ix: Pick<Index, 'banks' | 'states'>): Branch | null {
  const r = file[code.slice(4)];
  if (!r) return null;
  const place = r[2] && !r[1].toLowerCase().includes(r[2].toLowerCase()) ? r[2] : '';
  const f = r[8] ?? 0;
  return { bank: ix.banks[r[0]]?.[0] ?? '', branch: r[1], place, state: ix.states[r[3]]?.[0] ?? '', address: r[4] ?? '', micr: r[5] ?? '', neft: !!(f & 1), rtgs: !!(f & 2), imps: !!(f & 4), upi: !!(f & 8) };
}

let index: Promise<Index> | null = null;
const files = new Map<string, Promise<Record<string, Row>>>();
const get = async <T>(name: string): Promise<T> => {
  const r = await fetch(IFSC_DATA + name, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('not found');
  return (await r.json()) as T;
};

/* null = no branch has this code; throws when the list could not be reached (offline) */
export async function lookupIfsc(code: string): Promise<Branch | null> {
  index ??= get<Index>('index.json').catch((e) => { index = null; throw e; });
  const ix = await index;
  const name = fileOf(code, ix.parts);
  if (!name) return null;
  if (!files.has(name)) files.set(name, get<Record<string, Row>>(name).catch((e) => { files.delete(name); throw e; }));
  return readRow(code, await files.get(name)!, ix);
}

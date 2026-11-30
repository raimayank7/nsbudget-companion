/* The short codes that two devices show each other. A code is text (also drawn as a QR code):
   "NSB1." + base64url(bytes + 2 check bytes). Everything read from a code is checked before it is used,
   because its parts go into a WebRTC session description. */
import { concat, fromB64Url, fromHex, toB64Url, toHex, utf8, fromUtf8, type Bytes } from './bytes';

export type Candidate = { address: string; port: number };
export type PairCode = { kind: 'offer' | 'answer'; ufrag: string; pwd: string; fingerprint: string; candidates: Candidate[] };
export type TrustedCode = { kind: 'trusted'; ufrag: string; pwd: string; pairId: string; candidates: Candidate[] };
export type Code = PairCode | TrustedCode;

export const PREFIX = 'NSB1.';
export const MAX_CODE = 900;
const KINDS = ['offer', 'answer', 'trusted'] as const;
const ICE = /^[A-Za-z0-9+/]+$/;
const MDNS = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
const MAX_CANDIDATES = 8;

function check16(b: Uint8Array): number {
  let c = 0xffff;
  for (const x of b) {
    c ^= x << 8;
    for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c;
}

export function ip4Bytes(s: string): Bytes | null {
  const p = s.split('.');
  if (p.length !== 4 || !p.every((x) => /^(0|[1-9]\d{0,2})$/.test(x) && +x < 256)) return null;
  return Uint8Array.from(p, Number);
}

export function ip6Bytes(s: string): Bytes | null {
  if (!/^[0-9a-f:]+$/i.test(s) || (s.match(/::/g) ?? []).length > 1 || s.includes(':::')) return null;
  const [a = '', b] = s.split('::');
  const left = a ? a.split(':') : [];
  const right = b ? b.split(':') : [];
  const gap = 8 - left.length - right.length;
  if (b === undefined ? gap !== 0 : gap < 1) return null;
  const all = [...left, ...Array<string>(b === undefined ? 0 : gap).fill('0'), ...right];
  if (all.length !== 8 || !all.every((x) => /^[0-9a-f]{1,4}$/i.test(x))) return null;
  return Uint8Array.from(all.flatMap((x) => [parseInt(x, 16) >> 8, parseInt(x, 16) & 255]));
}

function packAddress(address: string): [number, Bytes] | null {
  const four = ip4Bytes(address);
  if (four) return [1, four];
  const m = MDNS.exec(address);
  if (m) return [3, fromHex(m.slice(1).join(''))];
  const six = ip6Bytes(address);
  return six ? [2, six] : null;
}

/* Only addresses we know how to carry. Others (for example with a zone, or TCP) are left out. */
export function usable(list: Candidate[]): Candidate[] {
  const seen = new Set<string>();
  return list
    .filter((c) => {
      const key = c.address.toLowerCase() + ' ' + c.port;
      if (seen.has(key) || !Number.isInteger(c.port) || c.port < 1 || c.port > 65535 || !packAddress(c.address)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_CANDIDATES);
}

export function encodeCode(code: Code): string {
  if (!ICE.test(code.ufrag) || !ICE.test(code.pwd) || code.ufrag.length > 255 || code.pwd.length > 255) throw new Error('This browser gave connection details we cannot use');
  const list = usable(code.candidates);
  const id = code.kind === 'trusted' ? fromHex(code.pairId) : fromHex(code.fingerprint);
  if (id.length !== (code.kind === 'trusted' ? 8 : 32)) throw new Error('Wrong ID length');
  const parts: Uint8Array[] = [
    Uint8Array.of(KINDS.indexOf(code.kind)),
    Uint8Array.of(code.ufrag.length), utf8(code.ufrag),
    Uint8Array.of(code.pwd.length), utf8(code.pwd),
    id, Uint8Array.of(list.length),
  ];
  for (const c of list) {
    const [type, bytes] = packAddress(c.address)!;
    parts.push(Uint8Array.of(type), bytes, Uint8Array.of(c.port >> 8, c.port & 255));
  }
  const body = concat(...parts);
  const sum = check16(body);
  return PREFIX + toB64Url(concat(body, Uint8Array.of(sum >> 8, sum & 255)));
}

export class BadCode extends Error {}

export function decodeCode(text: string): Code {
  const t = text.replace(/\s+/g, '');
  if (!t.startsWith(PREFIX)) throw new BadCode('This is not an NSBudget code.');
  if (t.length > MAX_CODE) throw new BadCode('This code is too long.');
  let all: Bytes;
  try {
    all = fromB64Url(t.slice(PREFIX.length));
  } catch {
    throw new BadCode('This code is damaged. Copy or scan all of it.');
  }
  if (all.length < 8) throw new BadCode('This code is not complete.');
  const body = all.subarray(0, -2);
  if (check16(body) !== all[all.length - 2]! * 256 + all[all.length - 1]!) throw new BadCode('This code is damaged or not complete. Copy or scan all of it.');
  let at = 0;
  const take = (n: number): Bytes => {
    if (at + n > body.length) throw new BadCode('This code is not complete.');
    return body.slice(at, (at += n));
  };
  const text8 = (min: number): string => {
    const raw = take(take(1)[0]!);
    let s: string;
    try {
      s = fromUtf8(raw);
    } catch {
      throw new BadCode('This code has details we cannot use.');
    }
    if (s.length < min || !ICE.test(s)) throw new BadCode('This code has details we cannot use.');
    return s;
  };
  const kind = KINDS[take(1)[0]!];
  if (!kind) throw new BadCode('This code is from a different version. Update both apps.');
  const ufrag = text8(4);
  const pwd = text8(22);
  const id = toHex(take(kind === 'trusted' ? 8 : 32));
  const n = take(1)[0]!;
  if (n > MAX_CANDIDATES) throw new BadCode('This code has too many addresses.');
  const candidates: Candidate[] = [];
  for (let i = 0; i < n; i++) {
    const type = take(1)[0]!;
    if (type < 1 || type > 3) throw new BadCode('This code has an address we cannot use.');
    const b = take(type === 1 ? 4 : 16);
    const p = take(2);
    const port = p[0]! * 256 + p[1]!;
    if (!port) throw new BadCode('This code has an address we cannot use.');
    const h = toHex(b);
    const address = type === 1 ? b.join('.')
      : type === 2 ? h.match(/.{4}/g)!.join(':')
        : `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`;
    candidates.push({ address, port });
  }
  if (at !== body.length) throw new BadCode('This code has extra details we cannot use.');
  return kind === 'trusted' ? { kind, ufrag, pwd, pairId: id, candidates } : { kind, ufrag, pwd, fingerprint: id, candidates };
}

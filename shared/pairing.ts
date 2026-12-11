/* Connecting a new computer by scanning one code, or by typing six digits.
   A small online helper passes the phone's reply to the computer. It never gets anything from the budget, and the two devices
   still connect directly to each other.

   Scan: the code holds the computer's details and a secret that never reaches the helper. The phone's reply is encrypted with
   a key from that secret, so the helper cannot read or change it. Both devices then prove that they have the secret.
   Six digits: they only find the right computer, so they can be short. The helper could see or change these details, and a wrong
   number could belong to someone else's computer. So the person must check that both screens show the same number (session.ts). */
import { fromB64Url, fromUtf8, random, sha256, toB64Url, toHex, utf8, type Bytes } from './bytes';
import { BadCode, decodeCode, MAX_CODE, PREFIX, type PairCode, type TrustedCode } from './code';

/* The same address is in both apps' security policies (index.html). */
export const HELPER = 'nsbudget-pair.send-meet.workers.dev';
export const SCAN = 'NSBQ1.';
const SEED = 16;
const WAIT_MS = 12_000;

export type PairKeys = { room: string; box: CryptoKey; proof: CryptoKey };
export type HelperWhy = 'offline' | 'busy' | 'code' | 'gone' | 'bad';
export class HelperError extends Error {
  constructor(public why: HelperWhy) {
    super(why);
  }
}

export const newSeed = (): Bytes => random(SEED);

export function encodeScan(seed: Bytes, offer: string): string {
  return SCAN + toB64Url(seed) + '.' + offer.slice(PREFIX.length);
}

export type ScanCode = { seed: Bytes; offer: string };
export function decodeScan(text: string): ScanCode {
  const t = text.replace(/\s+/g, '');
  if (!t.startsWith(SCAN) || t.length > MAX_CODE + 40) throw new BadCode('This is not an NSBudget code.');
  const [first = '', rest = '', more] = t.slice(SCAN.length).split('.');
  let seed: Bytes;
  try {
    seed = fromB64Url(first);
  } catch {
    throw new BadCode('This code is damaged. Scan it again.');
  }
  if (seed.length !== SEED || more !== undefined) throw new BadCode('This code is damaged. Scan it again.');
  readOffer(PREFIX + rest);
  return { seed, offer: PREFIX + rest };
}

export function readOffer(text: string): PairCode {
  const c = decodeCode(text);
  if (c.kind !== 'offer') throw new BadCode('This is not a computer\'s code. Use the code shown in the Companion.');
  return c;
}

export function readAnswer(text: string): PairCode {
  const c = decodeCode(text);
  if (c.kind !== 'answer') throw new BadCode('This is not a phone\'s code.');
  return c;
}

/* One scan of a trusted computer (owner 9 Dec 2026): the phone also sends its own addresses through the helper, locked with a key
   from the secret the two devices already share. Without them the phone has to reach in to the computer, and a computer's firewall
   usually blocks that; with them the computer reaches out first, as with a new device. The helper sees only a room name and a
   locked box. The code's own login is part of the key, so each code has its own room. */
export async function trustedKeys(secret: CryptoKey, code: TrustedCode): Promise<PairKeys> {
  const about = ['nsbudget trusted room v1', code.pairId, code.ufrag, code.pwd].join(':');
  const seed = new Uint8Array(await crypto.subtle.sign('HMAC', secret, utf8(about)));
  return pairKeys(seed, about);
}

/* The computer's details are part of every key. If they were changed, the two devices get different keys. */
export async function pairKeys(seed: Bytes, offer: string): Promise<PairKeys> {
  const from = await crypto.subtle.importKey('raw', seed, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const salt = await sha256(utf8(offer));
  const use = (what: string): HkdfParams => ({ name: 'HKDF', hash: 'SHA-256', salt, info: utf8('nsbudget pair v1 ' + what) });
  const [room, box, proof] = await Promise.all([
    crypto.subtle.deriveBits(use('room'), from, 128),
    crypto.subtle.deriveKey(use('box'), from, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    crypto.subtle.deriveKey(use('proof'), from, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']),
  ]);
  return { room: toHex(new Uint8Array(room)), box, proof };
}

const ABOUT = utf8('nsbudget answer v1');

export async function closeBox(keys: PairKeys, answer: string): Promise<string> {
  const iv = random(12);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: ABOUT }, keys.box, utf8(answer)));
  const all = new Uint8Array(12 + data.length);
  all.set(iv);
  all.set(data, 12);
  return toB64Url(all);
}

export async function openBox(keys: PairKeys, box: string): Promise<PairCode> {
  let answer: string;
  try {
    const all = fromB64Url(box);
    answer = fromUtf8(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12), additionalData: ABOUT }, keys.box, all.slice(12)));
  } catch {
    throw new BadCode('The phone\'s reply was changed or damaged.');
  }
  return readAnswer(answer);
}

/* ---- The helper ---- */

/* No cookies are sent, and no address of the page. */
async function ask(path: string, body: object): Promise<Record<string, unknown>> {
  let r: Response;
  let v: unknown;
  try {
    r = await fetch(`https://${HELPER}${path}`, {
      method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' },
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT_MS),
    });
    v = await r.json();
  } catch {
    throw new HelperError('offline');
  }
  const x = Object(v) as Record<string, unknown>;
  if (r.ok && x.ok === true) return x;
  throw new HelperError(['busy', 'code', 'gone', 'bad'].includes(x.why as string) ? x.why as HelperWhy : 'offline');
}

export async function joinDigits(digits: string): Promise<{ offer: string; ticket: string }> {
  const r = await ask('/join', { digits });
  if (typeof r.offer !== 'string' || typeof r.ticket !== 'string') throw new HelperError('bad');
  return { offer: r.offer, ticket: r.ticket };
}
export const sendAnswer = async (ticket: string, answer: string): Promise<void> => void (await ask('/answer', { ticket, answer }));
export const sendScan = async (room: string, box: string): Promise<void> => void (await ask('/scan', { room, box }));

export type Reply = { how: 'digits'; answer: string } | { how: 'scan'; box: string };
export type RoomEvents = { code(digits: string): void; joined(): void; reply(r: Reply): void; end(why: 'expired' | HelperWhy): void };

/* The computer waits here for one reply. end() is called at most once, and never after close() or a reply. */
export function openRoom(room: string, offer: string, on: RoomEvents): { close(): void } {
  let over = false;
  let shown = false;
  let ws: WebSocket;
  const finish = (f: () => void): void => {
    if (over) return;
    over = true;
    clearTimeout(late);
    f();
    ws.close();
  };
  const late = setTimeout(() => finish(() => on.end('offline')), WAIT_MS);
  ws = new WebSocket(`wss://${HELPER}/open`);
  ws.addEventListener('open', () => ws.send(JSON.stringify({ room, offer })));
  ws.addEventListener('message', (e) => {
    if (over) return;
    let m: Record<string, unknown>;
    try {
      m = Object(JSON.parse(String(e.data).slice(0, 3000))) as Record<string, unknown>;
    } catch {
      return finish(() => on.end('bad'));
    }
    if (m.t === 'code' && !shown && typeof m.digits === 'string' && /^\d{6}$/.test(m.digits)) {
      shown = true;
      clearTimeout(late);
      on.code(m.digits);
    } else if (m.t === 'joined' && shown) on.joined();
    else if (m.t === 'answer' && shown && typeof m.answer === 'string') finish(() => on.reply({ how: 'digits', answer: m.answer as string }));
    else if (m.t === 'scan' && shown && typeof m.box === 'string') finish(() => on.reply({ how: 'scan', box: m.box as string }));
    else finish(() => on.end('bad'));
  });
  ws.addEventListener('close', (e) => finish(() => on.end(e.reason === 'busy' ? 'busy' : shown && e.code === 1000 ? 'expired' : shown ? 'gone' : 'offline')));
  return { close: () => finish(() => undefined) };
}

/* ---- Coming back after the phone's screen was off (owner 11 Dec 2026) ----
   A phone page stops when its screen turns off, and the connection is lost. For a while afterwards the computer leaves a note at
   the helper with its newest one-scan code, locked with the secret the two devices share. The note's room changes every
   BACK_SLOT_MS, so it cannot be followed over time. When the phone wakes, it works out the same room, picks up the note and connects
   exactly as if it had scanned that code. */
export const BACK_SLOT_MS = 90_000;
export const backSlot = (at = Date.now()): number => Math.floor(at / BACK_SLOT_MS);

export async function backKeys(secret: CryptoKey, pairId: string, slot: number): Promise<PairKeys> {
  const about = ['nsbudget come back v1', pairId, String(slot)].join(':');
  const seed = new Uint8Array(await crypto.subtle.sign('HMAC', secret, utf8(about)));
  return pairKeys(seed, about);
}

/* The note holds the computer's one-scan code (a trusted code). */
export async function openBackBox(keys: PairKeys, box: string): Promise<string> {
  let text: string;
  try {
    const all = fromB64Url(box);
    text = fromUtf8(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12), additionalData: ABOUT }, keys.box, all.slice(12)));
  } catch {
    throw new BadCode('The note was changed or damaged.');
  }
  if (decodeCode(text).kind !== 'trusted') throw new BadCode('The note was changed or damaged.');
  return text;
}

export async function fetchBack(room: string): Promise<string> {
  const r = await ask('/back', { room });
  if (typeof r.box !== 'string') throw new HelperError('bad');
  return r.box;
}

/* The computer keeps the note while this connection is open (at most two minutes). */
export function leaveBack(room: string, box: string): { close(): void } {
  let over = false;
  const ws = new WebSocket(`wss://${HELPER}/open`);
  ws.addEventListener('open', () => { if (!over) ws.send(JSON.stringify({ room, back: box })); });
  const close = (): void => { if (over) return; over = true; try { ws.close(); } catch { /* not open yet */ } };
  ws.addEventListener('close', () => { over = true; });
  ws.addEventListener('error', () => { over = true; });
  return { close };
}

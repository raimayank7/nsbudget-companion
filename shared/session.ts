/* Starts every connection in the same order, before any budget data is allowed:
   1. Both apps say hello and compare versions.
   2. The Companion locks in a random number (sends its hash), the phone sends its own, then the Companion shows its number.
      Neither side, nor anyone between them, can choose numbers to make a fake check code match.
   3. Two codes or six digits: both screens show the same 6-digit check code, and each app must confirm. With six digits, the
      Companion confirms by itself, so the person checks and confirms once, on the phone. The phone's budget needs that confirmation.
      New scan: each side proves it has the one-time secret from the scanned code instead.
      Trusted device: each side proves it has the saved secret instead.
   Both steps also use the two WebRTC IDs, so they are tied to this connection. */
import { concat, fromHex, random, sameBytes, sha256, toHex, utf8, type Bytes } from './bytes';
import { fingerprints, type Link } from './link';
import { PROTOCOL, readMessage, type Message, type Role } from './protocol';

export type Trust = { pairId: string; secret: CryptoKey; peerFingerprint: string };
export type SessionEnd = { why: 'user' | 'removed' | 'update' | 'closed' | 'lost' | 'bad' | 'proof'; text: string };

export type SessionEvents = {
  code(code: string): void;
  ready(): void;
  message(m: Message): void;
  quiet(isQuiet: boolean): void;
  trust(state: { peerWants: boolean }): void;
  newTrust(t: Trust): Promise<void>;
  trusted(): void;
  end(e: SessionEnd): void;
};

const PING_MS = 2000;
const QUIET_MS = 7000;
const START_MS = 20000;

const ENDS: Record<SessionEnd['why'], string> = {
  user: 'Disconnected.', removed: 'This device was removed from Trusted devices.', update: 'The two apps have different versions. Update both, then connect again.',
  closed: 'The other app was closed.', lost: 'The connection was lost.', bad: 'The other device sent something we do not allow, so the connection was closed.', proof: 'The other device could not prove that it is trusted. Remove it, then connect again as a new device.',
};

export async function checkCode(host: Bytes, companion: Bytes, hostFp: string, companionFp: string): Promise<string> {
  const h = await sha256(utf8('nsbudget check v1'), fromHex(hostFp), fromHex(companionFp), host, companion);
  const n = ((h[0]! << 24) | (h[1]! << 16) | (h[2]! << 8) | h[3]!) >>> 0;
  return String(n % 1_000_000).padStart(6, '0').replace(/(...)(...)/, '$1 $2');
}

export class Session {
  peerName = '';
  confirmedHere = false;
  private confirmedThere = false;
  private step: 'hello' | 'numbers' | 'confirm' | 'ready' | 'ended' = 'hello';
  private channel: RTCDataChannel | null = null;
  private mine = random(32);
  private theirs: Bytes | null = null;
  private lock: string | null = null;
  private fp: { host: string; companion: string };
  private heard = performance.now();
  private isQuiet = false;
  private timers: ReturnType<typeof setInterval>[] = [];
  private trustMine: Bytes | null = null;
  private trustTheirs: Bytes | null = null;
  private trustMade: string | null = null;
  private trustPeer: string | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private link: Link, private role: Role, private name: string, private trust: Trust | null, private on: SessionEvents, private once: CryptoKey | null = null) {
    this.fp = { host: '', companion: '' };
  }

  /* true once the two devices have really connected */
  get opened(): boolean { return this.channel !== null; }

  get ready(): boolean {
    return this.step === 'ready';
  }

  async start(waitMs?: number): Promise<void> {
    const timeout = waitMs ? new Promise<never>((_, no) => setTimeout(() => no(new Error('It took too long to connect.')), waitMs)) : null;
    let channel: RTCDataChannel;
    try {
      channel = await (timeout ? Promise.race([this.link.channel, timeout]) : this.link.channel);
    } catch (e) {
      /* After the caller has had the rejection, so its own message is shown; this only clears up. */
      if (this.step !== 'ended') setTimeout(() => this.finish('lost'));
      throw e;
    }
    if (this.step === 'ended') throw new Error('This connection has ended.');
    const f = fingerprints(this.link.pc);
    this.fp = this.role === 'host' ? { host: f.mine, companion: f.theirs } : { host: f.theirs, companion: f.mine };
    if (this.trust && f.theirs !== this.trust.peerFingerprint) {
      this.finish('proof');
      throw new Error(ENDS.proof);
    }
    this.channel = channel;
    channel.addEventListener('message', (e) => this.receive(e.data as unknown));
    channel.addEventListener('close', () => this.finish('lost'));
    this.link.pc.addEventListener('connectionstatechange', () => {
      if (this.link.pc.connectionState === 'failed' || this.link.pc.connectionState === 'closed') this.finish('lost');
    });
    this.send({ t: 'hello', protocol: PROTOCOL, role: this.role, name: this.name.slice(0, 60) });
    this.timers.push(setInterval(() => this.beat(), PING_MS));
    setTimeout(() => {
      if (this.step === 'hello' || this.step === 'numbers') this.finish('lost');
    }, START_MS);
  }

  send(m: Message): boolean {
    if (this.channel?.readyState !== 'open' || this.step === 'ended') return false;
    try {
      this.channel.send(JSON.stringify(m));
      return true;
    } catch {
      return false;
    }
  }

  confirm(): void {
    if (this.step !== 'confirm' || this.confirmedHere) return;
    this.confirmedHere = true;
    this.send({ t: 'confirm' });
    this.maybeReady();
  }

  /* Trust starts only after both people choose it. Both add random bytes to the secret. */
  askTrust(): void {
    if (this.step !== 'ready' || this.trust || this.trustMine) return;
    this.trustMine = random(32);
    this.send({ t: 'trust', value: toHex(this.trustMine) });
    this.queue = this.queue.then(() => this.makeTrust()).catch(() => this.finish('bad'));
  }

  end(why: 'user' | 'removed' | 'update' | 'closed' = 'user'): void {
    if (this.step === 'ended') return;
    this.send({ t: 'bye', why });
    this.finish(why, 150);
  }

  private finish(why: SessionEnd['why'], wait = 0, said?: string): void {
    if (this.step === 'ended') return;
    this.step = 'ended';
    this.timers.forEach(clearInterval);
    setTimeout(() => this.link.close(), wait);
    this.on.end({ why, text: said ?? (why === 'proof' && this.once ? 'The scanned code did not match the other device, so nothing was sent. Start again on both devices.' : ENDS[why]) });
  }

  private beat(): void {
    const quiet = performance.now() - this.heard > QUIET_MS;
    if (quiet !== this.isQuiet && this.step === 'ready') {
      this.isQuiet = quiet;
      this.on.quiet(quiet);
    }
    if ((this.channel?.bufferedAmount ?? 0) < 1_000_000) this.send({ t: 'ping', n: Math.round(performance.now()) });
  }

  private receive(raw: unknown): void {
    let m: Message;
    try {
      m = readMessage(raw);
    } catch {
      this.finish('bad');
      return;
    }
    this.heard = performance.now();
    if (this.isQuiet) {
      this.isQuiet = false;
      this.on.quiet(false);
    }
    if (m.t === 'ping') {
      this.send({ t: 'pong', n: m.n });
      return;
    }
    if (m.t === 'pong') return;
    if (m.t === 'bye') {
      this.finish(m.why === 'user' ? 'user' : m.why);
      return;
    }
    /* One message at a time, in order. */
    this.queue = this.queue.then(() => (this.step === 'ended' ? undefined : this.handle(m))).catch(() => this.finish('bad'));
  }

  private async handle(m: Message): Promise<void> {
    if (this.step === 'ready') {
      if (m.t === 'trust' || m.t === 'trusted') return this.handleTrust(m);
      if (['hello', 'commit', 'nonce', 'proof', 'confirm'].includes(m.t)) return this.finish('bad');
      this.on.message(m);
      return;
    }
    if (this.step === 'hello') {
      if (m.t !== 'hello') return this.finish('bad');
      if (m.protocol !== PROTOCOL) {
        this.send({ t: 'bye', why: 'update' });
        return this.finish('update', 150);
      }
      if (m.role === this.role) return this.finish('bad');
      this.peerName = m.name;
      this.step = 'numbers';
      if (this.role === 'companion') this.send({ t: 'commit', hash: toHex(await sha256(utf8('nsbudget lock v1'), this.mine)) });
      return;
    }
    if (this.step === 'numbers') {
      if (this.role === 'host' && m.t === 'commit' && !this.lock) {
        this.lock = m.hash;
        this.send({ t: 'nonce', value: toHex(this.mine) });
        return;
      }
      if (m.t === 'nonce' && !this.theirs) {
        if (this.role === 'host') {
          if (!this.lock || toHex(await sha256(utf8('nsbudget lock v1'), fromHex(m.value))) !== this.lock) return this.finish('bad');
        } else {
          this.send({ t: 'nonce', value: toHex(this.mine) });
        }
        this.theirs = fromHex(m.value);
        this.step = 'confirm';
        if (this.trust || this.once) {
          this.send({ t: 'proof', value: toHex(await this.proof(this.role)) });
        } else {
          const [h, c] = this.role === 'host' ? [this.mine, this.theirs] : [this.theirs, this.mine];
          this.on.code(await checkCode(h, c, this.fp.host, this.fp.companion));
        }
        return;
      }
      return this.finish('bad');
    }
    if (this.step === 'confirm') {
      if (this.trust || this.once) {
        const want = await this.proof(this.role === 'host' ? 'companion' : 'host');
        if (m.t !== 'proof' || !sameBytes(fromHex(m.value), want)) return this.finish('proof');
        this.confirmedHere = this.confirmedThere = true;
      } else {
        if (m.t !== 'confirm') return this.finish('bad');
        this.confirmedThere = true;
      }
      this.maybeReady();
    }
  }

  private async proof(by: Role): Promise<Bytes> {
    const [h, c] = this.role === 'host' ? [this.mine, this.theirs!] : [this.theirs!, this.mine];
    const data = concat(utf8('nsbudget proof v1:' + by + ':'), fromHex(this.fp.host), fromHex(this.fp.companion), h, c);
    return new Uint8Array(await crypto.subtle.sign('HMAC', this.trust?.secret ?? this.once!, data));
  }

  private maybeReady(): void {
    if (this.step === 'confirm' && this.confirmedHere && this.confirmedThere) {
      this.step = 'ready';
      this.on.ready();
    }
  }

  private async handleTrust(m: Message): Promise<void> {
    if (this.trust) return this.finish('bad');
    if (m.t === 'trust') {
      if (this.trustTheirs) return this.finish('bad');
      this.trustTheirs = fromHex(m.value);
      if (!this.trustMine) this.on.trust({ peerWants: true });
      await this.makeTrust();
    } else if (m.t === 'trusted') {
      this.trustPeer = m.pairId;
      this.finishTrust();
    }
  }

  private async makeTrust(): Promise<void> {
    if (!this.trustMine || !this.trustTheirs || this.trustMade) return;
    const [h, c] = this.role === 'host' ? [this.trustMine, this.trustTheirs] : [this.trustTheirs, this.trustMine];
    const ids = concat(fromHex(this.fp.host), fromHex(this.fp.companion));
    const raw = await sha256(utf8('nsbudget trust v1'), ids, h, c);
    const pairId = toHex((await sha256(utf8('nsbudget pair v1'), raw)).slice(0, 8));
    const secret = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    raw.fill(0);
    this.trustMade = pairId;
    try {
      await this.on.newTrust({ pairId, secret, peerFingerprint: this.role === 'host' ? this.fp.companion : this.fp.host });
    } catch {
      /* this device's own failure (its storage): do not blame what the other one sent */
      this.send({ t: 'bye', why: 'closed' });
      this.finish('closed', 150, 'This device could not save the other one as trusted, so the connection was closed. Check its free storage, then connect again.');
      return;
    }
    this.send({ t: 'trusted', pairId });
    this.finishTrust();
  }

  private finishTrust(): void {
    if (!this.trustMade || !this.trustPeer) return;
    if (this.trustMade !== this.trustPeer) return this.finish('bad');
    this.on.trusted();
  }
}

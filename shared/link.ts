/* Direct connection between two devices on the same network. There is no STUN or TURN. pairing.ts can pass the connection
   details between the devices, but nothing else. */
import { toHex, utf8 } from './bytes';
import { usable, type Candidate, type PairCode, type TrustedCode } from './code';

export type Link = { pc: RTCPeerConnection; channel: Promise<RTCDataChannel>; close(): void };
export type IceLogin = { ufrag: string; pwd: string };

const GATHER_MS = 5000;

export function newCertificate(): Promise<RTCCertificate> {
  const days = 365;
  return RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256', expires: days * 864e5 } as EcKeyGenParams);
}

function gathered(pc: RTCPeerConnection): Promise<void> {
  return new Promise((done) => {
    if (pc.iceGatheringState === 'complete') return done();
    const timer = setTimeout(done, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        done();
      }
    });
  });
}

const line = (sdp: string, re: RegExp): string => {
  const m = re.exec(sdp);
  if (!m?.[1]) throw new Error('This browser did not give all the connection details.');
  return m[1].trim();
};

export function fingerprintOf(sdp: string): string {
  return line(sdp, /^a=fingerprint:sha-256 (.+)$/im).replace(/:/g, '').toLowerCase();
}

export function detailsOf(sdp: string): IceLogin & { fingerprint: string; candidates: Candidate[] } {
  const candidates = [...sdp.matchAll(/^a=candidate:(.+)$/gm)]
    .map((m) => m[1]!.trim().split(/\s+/))
    .filter((c) => c[2]?.toLowerCase() === 'udp' && c[7] === 'host')
    .map((c) => ({ address: c[4]!, port: Number(c[5]) }));
  return { ufrag: line(sdp, /^a=ice-ufrag:(.+)$/m), pwd: line(sdp, /^a=ice-pwd:(.+)$/m), fingerprint: fingerprintOf(sdp), candidates: usable(candidates) };
}

/* All values here come from decodeCode (already checked) or from our own keys. */
function makeSdp(type: 'offer' | 'answer', login: IceLogin, fingerprint: string, candidates: Candidate[]): string {
  return [
    'v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    'a=ice-ufrag:' + login.ufrag, 'a=ice-pwd:' + login.pwd,
    'a=fingerprint:sha-256 ' + fingerprint.toUpperCase().match(/../g)!.join(':'),
    'a=setup:' + (type === 'offer' ? 'actpass' : 'active'),
    'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
    ...candidates.map((c, i) => `a=candidate:${i + 1} 1 udp ${2122260223 - i} ${c.address} ${c.port} typ host`),
  ].join('\r\n') + '\r\n';
}

export async function trustedLogin(secret: CryptoKey, from: IceLogin): Promise<IceLogin> {
  const h = toHex(new Uint8Array(await crypto.subtle.sign('HMAC', secret, utf8('nsbudget ice v1:' + from.ufrag + ':' + from.pwd))));
  return { ufrag: h.slice(0, 16), pwd: h.slice(16, 56) };
}

function opened(channel: RTCDataChannel): Promise<RTCDataChannel> {
  return new Promise((ok, no) => {
    if (channel.readyState === 'open') return ok(channel);
    channel.addEventListener('open', () => ok(channel), { once: true });
    channel.addEventListener('close', () => no(new Error('The connection closed before it opened.')), { once: true });
  });
}

function makeLink(pc: RTCPeerConnection, channel: Promise<RTCDataChannel>): Link {
  channel.catch(() => undefined);
  return { pc, channel, close: () => pc.close() };
}

function newPc(certificate: RTCCertificate): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: [], certificates: [certificate] });
}

async function startOffer(certificate: RTCCertificate) {
  const pc = newPc(certificate);
  const channel = opened(pc.createDataChannel('nsbudget'));
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  return { link: makeLink(pc, channel), mine: detailsOf(pc.localDescription!.sdp) };
}

/* Computer, two codes: show this code, then call finishOffer with the phone's code. */
export async function createOffer(certificate: RTCCertificate): Promise<{ link: Link; code: PairCode }> {
  const { link, mine } = await startOffer(certificate);
  return { link, code: { kind: 'offer', ...mine } };
}

export async function finishOffer(link: Link, answer: PairCode): Promise<void> {
  await link.pc.setRemoteDescription({ type: 'answer', sdp: makeSdp('answer', answer, answer.fingerprint, answer.candidates) });
}

function incoming(pc: RTCPeerConnection): Promise<RTCDataChannel> {
  return new Promise((ok, no) => {
    pc.addEventListener('datachannel', (e) => opened(e.channel).then(ok, no), { once: true });
  });
}

/* Phone, two codes. */
export async function acceptOffer(offer: PairCode, certificate: RTCCertificate): Promise<{ link: Link; code: PairCode }> {
  const pc = newPc(certificate);
  const link = makeLink(pc, incoming(pc));
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: makeSdp('offer', offer, offer.fingerprint, offer.candidates) });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    return { link, code: { kind: 'answer', ...detailsOf(pc.localDescription!.sdp) } };
  } catch (e) {
    link.close();
    throw e;
  }
}

/* Computer, one scan: the computer works out the phone's reply, so nothing has to come back. */
export async function createTrustedOffer(certificate: RTCCertificate, pairId: string, secret: CryptoKey, peerFingerprint: string): Promise<{ link: Link; code: TrustedCode }> {
  const { link, mine } = await startOffer(certificate);
  try {
    const login = await trustedLogin(secret, mine);
    await link.pc.setRemoteDescription({ type: 'answer', sdp: makeSdp('answer', login, peerFingerprint, []) });
    return { link, code: { kind: 'trusted', ufrag: mine.ufrag, pwd: mine.pwd, pairId, candidates: mine.candidates } };
  } catch (e) {
    link.close();
    throw e;
  }
}

/* Phone, one scan. Throws if the browser will not use the worked-out details, and the app then offers two codes. */
export async function acceptTrusted(code: TrustedCode, certificate: RTCCertificate, secret: CryptoKey, peerFingerprint: string): Promise<Link> {
  const pc = newPc(certificate);
  const link = makeLink(pc, incoming(pc));
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: makeSdp('offer', code, peerFingerprint, code.candidates) });
    const login = await trustedLogin(secret, code);
    const answer = (await pc.createAnswer()).sdp!
      .replace(/^a=ice-ufrag:.+$/gm, 'a=ice-ufrag:' + login.ufrag)
      .replace(/^a=ice-pwd:.+$/gm, 'a=ice-pwd:' + login.pwd);
    await pc.setLocalDescription({ type: 'answer', sdp: answer });
    const used = detailsOf(pc.localDescription!.sdp);
    if (used.ufrag !== login.ufrag || used.pwd !== login.pwd) throw new Error('This browser does not allow one-scan connections.');
    return link;
  } catch (e) {
    link.close();
    throw e;
  }
}

/* Computer, one scan: the phone's own addresses, sent through the helper, so the computer can reach out to the phone. */
export async function addPhoneAddresses(link: Link, list: Candidate[]): Promise<void> {
  for (const [i, c] of usable(list).entries()) {
    await link.pc.addIceCandidate({ candidate: `candidate:${i + 101} 1 udp ${2122260223 - i} ${c.address} ${c.port} typ host`, sdpMid: '0', sdpMLineIndex: 0 }).catch(() => undefined);
  }
}

/* Phone, one scan: its own connection details once it has found its addresses (at most a few seconds). */
export async function myDetails(link: Link): Promise<IceLogin & { fingerprint: string; candidates: Candidate[] }> {
  await gathered(link.pc);
  return detailsOf(link.pc.localDescription!.sdp);
}

export function fingerprints(pc: RTCPeerConnection): { mine: string; theirs: string } {
  return { mine: fingerprintOf(pc.localDescription!.sdp), theirs: fingerprintOf(pc.remoteDescription!.sdp) };
}

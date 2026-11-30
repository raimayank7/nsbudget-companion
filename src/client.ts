/* Connects to the phone, keeps a temporary copy and sends waiting changes. The official budget is always on the phone. */
import { BadCode, decodeCode, encodeCode } from '../shared/code';
import { createOffer, createTrustedOffer, finishOffer, newCertificate, type Link } from '../shared/link';
import type { Entry, Message } from '../shared/protocol';
import { Session, type Trust } from '../shared/session';
import * as queue from './queue';
import type { Change, NewChange } from './queue';
import { clean, clearAll, forget, loadCopy, loadQueue, saveCopy, savedBudgets, saveQueue, store, trustUsed, type Budget, type TrustRow } from './store';

const YEAR = 365 * 864e5;
const PC_NAME = 'Companion on this computer';
/* A new one-scan code is made this often while the phone has not scanned it. */
const NEW_CODE_MS = 45_000;

export type Connect =
  | { at: 'none' }
  | { at: 'working' }
  | { at: 'two'; code: string; sent: boolean }
  | { at: 'one'; code: string; name: string }
  | { at: 'check'; code: string; confirmed: boolean };

export type State = {
  started: boolean; connect: Connect; link: 'off' | 'on' | 'quiet'; peer: string; problem: string;
  budget: Budget | null; base: Map<string, Entry>; changes: Change[]; fresh: boolean; lastOn: number;
  loading: { done: number; total: number } | null; loadMs: number; remembered: boolean; storeProblem: string;
  trust: 'no' | 'asked' | 'peer' | 'yes'; trusts: TrustRow[];
};

export class Client {
  state: State = {
    started: false, connect: { at: 'none' }, link: 'off', peer: '', problem: '', budget: null, base: new Map(), changes: [], fresh: false,
    lastOn: 0, loading: null, loadMs: 0, remembered: false, storeProblem: '', trust: 'no', trusts: [],
  };
  private listeners = new Set<() => void>();
  private link: Link | null = null;
  private session: Session | null = null;
  private cert: RTCCertificate | null = null;
  private pairTrust: Trust | null = null;
  private attempt = 0;
  private renew: ReturnType<typeof setTimeout> | undefined;
  private inFlight: string | null = null;
  private sending = false;
  private load: { map: Map<string, Entry>; touched: Set<string>; req: number; from: number } | null = null;
  private lastReq = 0;
  private opened = false;
  /* Which version each of our own saves made. A form may have been opened before the phone answered. */
  private made = new Map<string, string>();
  private copyTimer: ReturnType<typeof setTimeout> | undefined;
  private writes: Promise<void> = Promise.resolve();

  subscribe = (f: () => void): (() => void) => {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  };
  snapshot = (): State => this.state;

  private set(next: Partial<State>): void {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((f) => f());
  }

  async start(): Promise<void> {
    try {
      await clean();
      const [first] = await savedBudgets();
      if (first) await this.loadSaved(first);
      this.set({ trusts: await store.trusts.toArray() });
    } catch {
      this.set({ storeProblem: 'What was saved on this PC could not be opened. It has not been deleted.' });
    }
    this.set({ started: true });
  }

  private async loadSaved(budgetId: string): Promise<boolean> {
    const q = await loadQueue(budgetId);
    const c = await loadCopy(budgetId);
    const budget = c?.budget ?? q?.budget;
    if (!budget) return false;
    this.set({
      budget, base: new Map((c?.entries ?? []).map((e) => [e.id, e])), changes: q?.changes ?? [],
      fresh: false, lastOn: c?.at ?? q!.at, remembered: true,
    });
    return true;
  }

  /* ---- Connecting ---- */

  private endAttempt(): number {
    clearTimeout(this.renew);
    this.attempt++;
    const s = this.session;
    const l = this.link;
    this.session = null;
    this.link = null;
    s?.end('closed');
    if (!s) l?.close();
    return this.attempt;
  }

  cancel(): void {
    this.endAttempt();
    this.set({ connect: { at: 'none' }, link: 'off' });
  }

  async twoCodes(): Promise<void> {
    const n = this.endAttempt();
    this.set({ connect: { at: 'working' }, problem: '', link: 'off' });
    try {
      const cert = await newCertificate();
      const { link, code } = await createOffer(cert);
      if (n !== this.attempt) return link.close();
      this.cert = cert;
      this.link = link;
      this.set({ connect: { at: 'two', code: encodeCode(code), sent: false } });
    } catch {
      if (n === this.attempt) this.set({ connect: { at: 'none' }, problem: 'This browser could not start a connection. Try Chrome or Edge.' });
    }
  }

  async useAnswer(text: string): Promise<void> {
    const at = this.state.connect;
    const link = this.link;
    if (at.at !== 'two' || at.sent || !link) return;
    try {
      const code = decodeCode(text);
      if (code.kind !== 'answer') throw new BadCode('This is not the phone\'s code. Scan or paste the code shown on the phone.');
      this.set({ connect: { ...at, sent: true }, problem: '' });
      this.run(link, null);
      await finishOffer(link, code);
    } catch (e) {
      if (e instanceof BadCode) return this.set({ problem: e.message });
      this.cancel();
      this.set({ problem: 'That code did not work. Start again on both devices.' });
    }
  }

  async oneScan(row: TrustRow): Promise<void> {
    const n = this.endAttempt();
    this.set({ connect: { at: 'working' }, problem: '', link: 'off' });
    try {
      const { link, code } = await createTrustedOffer(row.certificate, row.pairId, row.secret, row.peerFingerprint);
      if (n !== this.attempt) return link.close();
      this.cert = row.certificate;
      this.link = link;
      this.set({ connect: { at: 'one', code: encodeCode(code), name: row.name } });
      this.run(link, row);
      this.renew = setTimeout(() => {
        if (this.link === link && this.state.connect.at === 'one' && link.pc.connectionState !== 'connected') void this.oneScan(row);
      }, NEW_CODE_MS);
    } catch {
      if (n === this.attempt) this.set({ connect: { at: 'none' }, problem: 'This browser does not allow one scan. Use two codes.' });
    }
  }

  confirm(): void {
    if (this.state.connect.at !== 'check') return;
    this.set({ connect: { ...this.state.connect, confirmed: true } });
    this.session?.confirm();
  }

  askTrust(): void {
    this.set({ trust: 'asked' });
    this.session?.askTrust();
  }

  private run(link: Link, trust: Trust | null): void {
    this.pairTrust = trust;
    const s: Session = new Session(link, 'companion', PC_NAME, trust, {
      code: (code) => this.session === s && this.set({ connect: { at: 'check', code, confirmed: false }, peer: s.peerName }),
      ready: () => {
        if (this.session !== s) return;
        clearTimeout(this.renew);
        this.inFlight = null;
        this.load = null;
        this.opened = false;
        this.set({ connect: { at: 'none' }, link: 'on', peer: s.peerName || 'Phone', problem: '', trust: trust ? 'yes' : 'no' });
      },
      message: (m) => void (this.session === s && this.receive(m, s).catch(() => this.fail(s))),
      quiet: (q) => this.session === s && this.set({ link: q ? 'quiet' : 'on' }),
      trust: () => this.state.trust === 'no' && this.set({ trust: 'peer' }),
      newTrust: async (t) => {
        const budget = this.state.budget;
        if (!budget || this.session !== s) throw new Error('Not ready');
        const cert = this.cert!;
        await store.trusts.put({ ...t, name: this.state.peer, certificate: cert, budgetId: budget.budgetId, made: Date.now(), used: Date.now(), expires: Math.min(Date.now() + YEAR, cert.expires) });
      },
      trusted: () => void this.nowTrusted(s),
      end: (e) => {
        if (this.session !== s) return;
        clearTimeout(this.renew);
        this.session = null;
        this.link = null;
        this.inFlight = null;
        this.load = null;
        this.set({ link: 'off', connect: { at: 'none' }, loading: null, trust: 'no', fresh: false, problem: ['lost', 'closed', 'user'].includes(e.why) ? '' : e.text });
        if (e.why === 'removed' && this.pairTrust) void store.trusts.delete(this.pairTrust.pairId).then(() => this.refreshTrusts());
      },
    });
    this.session = s;
    s.start().catch(() => undefined);
  }

  private fail(s: Session): void {
    s.end('closed');
    this.set({ problem: 'Something went wrong, so the connection was closed. Your waiting changes are still here.' });
  }

  private async refreshTrusts(): Promise<void> {
    this.set({ trusts: await store.trusts.toArray() });
  }

  private async nowTrusted(s: Session): Promise<void> {
    if (this.session !== s) return;
    this.set({ trust: 'yes', remembered: true });
    await this.refreshTrusts();
    await this.keepQueue();
    this.keepCopySoon(0);
  }

  /* ---- Messages from the phone ---- */

  private async receive(m: Message, s: Session): Promise<void> {
    if (m.t === 'open') return this.open(m, s);
    if (!this.state.budget || !this.opened) return;
    if (m.t === 'entries') {
      const l = this.load;
      if (!l || l.req !== m.req) return;
      for (const e of m.entries) if (!l.touched.has(e.id)) l.map.set(e.id, e);
      if (m.next) {
        this.set({ loading: { done: l.map.size, total: Math.max(this.state.loading?.total ?? 0, l.map.size) } });
        l.req = ++this.lastReq;
        s.send({ t: 'page', req: l.req, after: m.next });
      } else {
        this.load = null;
        this.set({ base: l.map, fresh: true, loading: null, loadMs: Math.round(performance.now() - l.from), lastOn: Date.now() });
        this.keepCopySoon(0);
      }
    } else if (m.t === 'changed') {
      this.put(m.entry);
    } else if (m.t === 'reload') {
      this.reload(s);
    } else if (m.t === 'saved') {
      const mine = this.state.changes.find((c) => c.saveId === m.saveId);
      if (mine && this.inFlight === m.saveId) this.made.set(mine.id + ':' + (mine.baseRev ?? ''), m.rev);
      this.put(m.entry);
      await this.answered(m.saveId, (c) => queue.onSaved(c, m.saveId, m.rev));
    } else if (m.t === 'conflict') {
      if (m.current) this.put(m.current);
      await this.answered(m.saveId, (c) => queue.onConflict(c, m.saveId, m.current));
    } else if (m.t === 'refused') {
      await this.answered(m.saveId, (c) => queue.onRefused(c, m.saveId, m.why));
    }
  }

  private async open(m: Message & { t: 'open' }, s: Session): Promise<void> {
    const budget: Budget = { budgetId: m.budgetId, name: m.budgetName, access: m.access, accounts: m.accounts };
    const old = this.state.budget;
    const again = this.opened && old?.budgetId === m.budgetId;
    if (old && old.budgetId !== m.budgetId) {
      this.opened = false;
      if (this.state.changes.length) {
        s.end('user');
        this.set({ problem: `The phone has a different budget. Your waiting changes are for "${old.name}", so nothing was sent. Connect the phone with that budget. To delete these changes, choose Disconnect and clear budget.` });
        return;
      }
      this.set({ budget: null, base: new Map(), remembered: false, fresh: false });
    }
    if (!this.state.budget) {
      try {
        await this.loadSaved(m.budgetId);
      } catch {
        this.set({ storeProblem: 'What was saved on this PC could not be opened. It has not been deleted.' });
      }
      if (this.session !== s) return;
    }
    this.opened = true;
    this.set({ budget, remembered: this.state.remembered || !!this.pairTrust, lastOn: Date.now(), loading: { done: 0, total: m.total } });
    if (this.pairTrust && !again) await trustUsed(this.pairTrust.pairId, m.budgetId);
    if (!again) this.reload(s);
    void this.pump();
  }

  private reload(s: Session): void {
    this.load = { map: new Map(), touched: new Set(), req: ++this.lastReq, from: performance.now() };
    this.set({ loading: { done: 0, total: this.state.loading?.total ?? 0 } });
    s.send({ t: 'page', req: this.load.req, after: '' });
  }

  private put(e: Entry): void {
    const base = new Map(this.state.base);
    base.set(e.id, e);
    if (this.load) {
      this.load.map.set(e.id, e);
      this.load.touched.add(e.id);
    }
    this.set({ base, lastOn: Date.now() });
    this.keepCopySoon();
  }

  /* ---- Waiting changes ---- */

  async change(c: NewChange): Promise<void> {
    if (!this.state.budget || this.state.budget.access !== 'edit') throw new Error('This budget is view only.');
    let change = c;
    for (let next; change.op !== 'add' && (next = this.made.get(change.id + ':' + change.rev)); ) change = { ...change, rev: next };
    this.set({ changes: queue.addChange(this.state.changes, change) });
    await this.keepQueue();
    void this.pump();
  }

  async sortOut(saveId: string, choice: 'mine' | 'phone' | 'again'): Promise<void> {
    const f = { mine: queue.useMine, phone: queue.drop, again: queue.tryAgain }[choice];
    this.set({ changes: f(this.state.changes, saveId) });
    await this.keepQueue();
    void this.pump();
  }

  private async answered(saveId: string, next: (c: Change[]) => Change[]): Promise<void> {
    if (this.inFlight !== saveId) return;
    this.inFlight = null;
    this.set({ changes: next(this.state.changes) });
    await this.keepQueue();
    void this.pump();
  }

  /* One change at a time. "Sent" is stored before the change leaves this PC. */
  private async pump(): Promise<void> {
    const s = this.session;
    if (this.sending || this.inFlight || !s?.ready || !this.opened || this.state.budget?.access !== 'edit') return;
    const c = queue.nextToSend(this.state.changes);
    if (!c) return;
    this.sending = true;
    try {
      if (!c.sent) {
        this.set({ changes: queue.markSent(this.state.changes, c.saveId) });
        if (!(await this.keepQueue())) return;
      }
      if (this.session !== s || !s.ready) return;
      const now = this.state.changes.find((x) => x.saveId === c.saveId);
      if (!now) return;
      this.inFlight = c.saveId;
      if (!s.send({ t: 'save', save: queue.toRequest(now) })) this.inFlight = null;
    } finally {
      this.sending = false;
    }
  }

  private keepQueue(): Promise<boolean> {
    const { remembered, budget, changes, lastOn } = this.state;
    if (!remembered || !budget) return Promise.resolve(true);
    const job = this.writes.then(async () => {
      try {
        await saveQueue(budget, changes, lastOn);
        if (this.state.storeProblem) this.set({ storeProblem: '' });
        return true;
      } catch {
        this.set({ storeProblem: 'Waiting changes could not be kept on this PC. They are only in this window, so do not close it. Check free space.' });
        return false;
      }
    });
    this.writes = job.then(() => undefined);
    return job;
  }

  private keepCopySoon(wait = 1500): void {
    clearTimeout(this.copyTimer);
    if (!this.state.remembered) return;
    this.copyTimer = setTimeout(() => {
      const { budget, base, lastOn, remembered, fresh } = this.state;
      if (!budget || !remembered || !fresh) return;
      this.writes = this.writes.then(() => saveCopy(budget, [...base.values()], lastOn)).catch(() => {
        this.set({ storeProblem: 'The temporary copy could not be kept on this PC. Check free space.' });
      });
    }, wait);
  }

  /* ---- Clearing ---- */

  private reset(): void {
    clearTimeout(this.copyTimer);
    this.opened = false;
    this.made.clear();
    this.endAttempt();
    this.set({ connect: { at: 'none' }, link: 'off', budget: null, base: new Map(), changes: [], fresh: false, remembered: false, loading: null, trust: 'no', problem: '', storeProblem: '' });
  }

  /* Clears this budget and its waiting changes from the PC. Trusted devices stay. */
  async disconnect(): Promise<void> {
    const id = this.state.budget?.budgetId;
    this.session?.end('user');
    this.session = null;
    this.link = null;
    this.reset();
    await this.writes;
    if (id) await forget(id);
  }

  async clearPc(): Promise<void> {
    this.session?.end('user');
    this.session = null;
    this.link = null;
    this.reset();
    await this.writes;
    await clearAll();
    await this.refreshTrusts();
  }

  async removeTrust(pairId: string): Promise<void> {
    await store.trusts.delete(pairId);
    if (this.pairTrust?.pairId === pairId) this.session?.end('user');
    await this.refreshTrusts();
  }
}

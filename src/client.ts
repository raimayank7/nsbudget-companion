/* Connects to the phone, keeps the temporary copy up to date and sends the waiting saves. The official budget is always on the phone. */
import { onSave, setGuard, type Changed, type ItemKind, type Save } from '../budget/core/db';
import { BadCode, decodeCode, encodeCode } from '../shared/code';
import { addPhoneAddresses, createOffer, createTrustedOffer, finishOffer, newCertificate, type Link } from '../shared/link';
import { encodeScan, newSeed, openBox, openRoom, pairKeys, readAnswer, trustedKeys, type HelperWhy } from '../shared/pairing';
import { MAX_CHANGES, MAX_SAVE, TABLES, type ChangedItem, type Message, type TableName } from '../shared/protocol';
import { filesChanged } from '../budget/core/files';
import { Session, type Trust } from '../shared/session';
import { BadCopy, checked, Copy, emptyBase, type Base } from './copy';
import * as jobs from './jobs';
import { idOf, type Job } from './jobs';
import { clean, clearAll, dropCopies, forget, loadCopy, loadQueue, saveCopy, savedBudgets, saveQueue, store, trustUsed, type Budget, type TrustRow } from './store';

const YEAR = 365 * 864e5;
const PC_NAME = 'My computer';
/* A new one-scan code is made this often while the phone has not scanned it. */
const NEW_CODE_MS = 45_000;
/* A new-computer code lasts two minutes. After this many, the person asks for another, so an open page does not keep using the helper. */
const MOST_CODES = 5;
const HELPER_TEXT: Record<HelperWhy, string> = {
  offline: 'The Companion could not reach the pairing helper. Check this computer\'s internet and try again, or use two codes.',
  busy: 'There have been too many tries. Wait 10 minutes, or use two codes.',
  gone: 'The pairing helper stopped. Try again, or use two codes.',
  code: 'The pairing helper stopped. Try again, or use two codes.',
  bad: 'The pairing helper could not be used. Reload this page to update it, or use two codes.',
};

export type Connect =
  | { at: 'none' }
  | { at: 'working' }
  | { at: 'pair'; scan: string; digits: string; joined: boolean }
  | { at: 'two'; code: string; sent: boolean }
  | { at: 'one'; code: string; name: string }
  /* With six digits, the person confirms only on the phone. */
  | { at: 'check'; code: string; confirmed: boolean; phoneOnly: boolean };

export type State = {
  started: boolean; connect: Connect; link: 'off' | 'on' | 'quiet'; peer: string; problem: string;
  /* full means there is a whole copy to show. fresh means it is up to date with the connected phone. */
  budget: Budget | null; full: boolean; fresh: boolean; jobs: Job[]; lastOn: number;
  loading: { done: number; total: number } | null; loadMs: number; remembered: boolean; storeProblem: string;
  trust: 'no' | 'asked' | 'peer' | 'yes'; trusts: TrustRow[];
};

export type FileAsk = Message extends infer M ? M extends { t: 'fidx' | 'fget' | 'fput' | 'fdel'; req: number } ? Omit<M, 'req'> : never : never;
export type FileAnswer = Message & { t: 'fidxs' | 'fpart' | 'fdone' };

const TABLE: Record<ItemKind, TableName> = { settings: 'settings', account: 'accounts', value: 'values', extra: 'extras', entry: 'entries' };

class Client {
  state: State = {
    started: false, connect: { at: 'none' }, link: 'off', peer: '', problem: '', budget: null, full: false, fresh: false, jobs: [],
    lastOn: 0, loading: null, loadMs: 0, remembered: false, storeProblem: '', trust: 'no', trusts: [],
  };
  readonly copy = new Copy(() => jobs.ready(this.state.jobs));
  /* Called after the phone has made a save. */
  onDone: (saveId: string) => void = () => undefined;
  lastSave = { id: '', at: 0, done: false };
  /* Called when the copy has changed, so the screens load again. */
  onCopy: () => void = () => undefined;
  private listeners = new Set<() => void>();
  private link: Link | null = null;
  private session: Session | null = null;
  private room: { close(): void } | null = null;
  private cert: RTCCertificate | null = null;
  private pairTrust: Trust | null = null;
  private attempt = 0;
  private renew: ReturnType<typeof setTimeout> | undefined;
  private inFlight: string | null = null;
  private sending = false;
  private load: { base: Base; table: number; touched: Map<string, ChangedItem>; req: number; from: number; count: number } | null = null;
  private lastReq = 0;
  private opened = false;
  /* What was saved on this PC could not be opened, so it must not be replaced. */
  private broken = false;
  private copyTimer: ReturnType<typeof setTimeout> | undefined;
  private writes: Promise<void> = Promise.resolve();
  /* Messages are handled one at a time, in order. */
  private line: Promise<void> = Promise.resolve();
  /* Questions to the phone about files, by their number, waiting for the answer. */
  private asks = new Map<number, { done: (m: FileAnswer) => void; fail: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  /* Called when the files on the phone change, so the list is read again. */
  onFiles: () => void = () => undefined;

  constructor() {
    setGuard((s) => this.refuse(s));
    onSave((c) => this.savedHere(c));
  }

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
      this.set({ trusts: await store.trusts.toArray() });
      /* Show the budget with waiting changes first, because nobody else has them. */
      const ids = await savedBudgets();
      const withJobs = (await Promise.all(ids.map(async (id) => ((await store.boxes.get('queue:' + id)) ? id : '')))).find(Boolean);
      const first = withJobs ?? ids[0];
      if (first) await this.loadSaved(first);
    } catch {
      this.cannotOpen();
    }
    this.set({ started: true });
  }

  private cannotOpen(): void {
    this.broken = true;
    this.set({ remembered: false, storeProblem: 'What was saved on this PC could not be opened. It has not been deleted or replaced. New changes are only in this window until your phone saves them.' });
  }

  private async loadSaved(budgetId: string): Promise<boolean> {
    const q = await loadQueue(budgetId);
    if (q) this.set({ jobs: q.jobs, budget: q.budget, remembered: true, lastOn: q.at });
    const c = await loadCopy(budgetId);
    if (c) {
      await this.copy.load(c.base);
      this.onCopy();
    }
    const budget = c?.budget ?? q?.budget;
    if (!budget) return false;
    this.set({ budget, full: !!c, fresh: false, lastOn: c?.at ?? q!.at, remembered: true });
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
    this.room?.close();
    this.room = null;
    s?.end('closed');
    if (!s) l?.close();
    return this.attempt;
  }

  cancel(): void {
    this.endAttempt();
    this.set({ connect: { at: 'none' }, link: 'off', fresh: false, loading: null });
  }

  /* Shows one code to scan and six digits to type. The phone's reply comes back through the pairing helper. */
  async pair(made = 1): Promise<void> {
    const n = this.endAttempt();
    this.set({ connect: { at: 'working' }, problem: '', link: 'off', fresh: false });
    const stop = (problem: string): void => {
      if (n !== this.attempt) return;
      this.cancel();
      this.set({ problem });
    };
    try {
      const cert = await newCertificate();
      const { link, code } = await createOffer(cert);
      if (n !== this.attempt) return link.close();
      this.cert = cert;
      this.link = link;
      const offer = encodeCode(code);
      const seed = newSeed();
      const keys = await pairKeys(seed, offer);
      if (n !== this.attempt) return;
      const show = (p: { digits?: string; joined?: boolean }): void => {
        if (n !== this.attempt) return;
        const now = this.state.connect;
        this.set({ connect: { at: 'pair', scan: encodeScan(seed, offer), digits: '', joined: false, ...(now.at === 'pair' ? now : null), ...p } });
      };
      this.room = openRoom(keys.room, offer, {
        code: (digits) => show({ digits }),
        joined: () => show({ joined: true }),
        reply: (r) => void (async () => {
          if (n !== this.attempt) return;
          const answer = r.how === 'scan' ? await openBox(keys, r.box) : readAnswer(r.answer);
          if (n !== this.attempt) return;
          show({ joined: true });
          this.run(link, null, r.how === 'scan' ? keys.proof : null, r.how === 'digits', 30_000);
          await finishOffer(link, answer);
        })().catch(() => stop('The phone\'s reply could not be used. Start again on both devices.')),
        end: (why) => {
          if (n !== this.attempt) return;
          if (why === 'expired' && made < MOST_CODES) void this.pair(made + 1);
          else stop(why === 'expired' ? 'The code has expired. Choose Connect to my phone for a new one.' : HELPER_TEXT[why]);
        },
      });
    } catch {
      stop('This browser could not start a connection. Try Chrome or Edge.');
    }
  }

  async twoCodes(): Promise<void> {
    const n = this.endAttempt();
    this.set({ connect: { at: 'working' }, problem: '', link: 'off', fresh: false });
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

  async oneScan(row: TrustRow, made = 1): Promise<void> {
    const n = this.endAttempt();
    this.set({ connect: { at: 'working' }, problem: '', link: 'off', fresh: false });
    try {
      const { link, code } = await createTrustedOffer(row.certificate, row.pairId, row.secret, row.peerFingerprint);
      if (n !== this.attempt) return link.close();
      this.cert = row.certificate;
      this.link = link;
      const text = encodeCode(code);
      this.set({ connect: { at: 'one', code: text, name: row.name } });
      this.run(link, row);
      /* The phone sends its own addresses through the helper (owner 9 Dec 2026), locked with the pair's secret: this computer then
         reaches out to the phone, which its firewall allows, instead of waiting for the phone to reach in, which it usually blocks. */
      const keys = await trustedKeys(row.secret, code);
      if (n !== this.attempt) return;
      this.room = openRoom(keys.room, text, {
        code: () => undefined, joined: () => undefined, end: () => undefined,
        reply: (r) => void (async () => {
          if (n !== this.attempt || r.how !== 'scan') return;
          const phone = await openBox(keys, r.box);
          if (n === this.attempt) await addPhoneAddresses(link, phone.candidates);
        })().catch(() => undefined),
      });
      this.renew = setTimeout(() => {
        if (this.link !== link || this.state.connect.at !== 'one' || link.pc.connectionState === 'connected') return;
        /* a new code every 45 seconds for about 7 minutes, so an open page does not keep using the helper */
        if (made < MOST_CODES * 2) void this.oneScan(row, made + 1);
        else { this.cancel(); this.set({ problem: 'The code has expired. Choose Connect with one scan for a new one.' }); }
      }, NEW_CODE_MS);
    } catch {
      if (n === this.attempt) this.set({ connect: { at: 'none' }, problem: 'This browser does not allow one scan. Connect as a new device.' });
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

  private run(link: Link, trust: Trust | null, once: CryptoKey | null = null, phoneOnly = false, waitMs?: number): void {
    this.pairTrust = trust;
    const s: Session = new Session(link, 'companion', PC_NAME, trust, {
      code: (code) => {
        if (this.session !== s) return;
        this.set({ connect: { at: 'check', code, confirmed: phoneOnly, phoneOnly }, peer: s.peerName });
        if (phoneOnly) s.confirm();
      },
      ready: () => {
        if (this.session !== s) return;
        clearTimeout(this.renew);
        this.inFlight = null;
        this.load = null;
        this.opened = false;
        this.set({ connect: { at: 'none' }, link: 'on', peer: s.peerName === 'NSBudget' ? 'your phone' : s.peerName || 'your phone', problem: '', trust: trust ? 'yes' : 'no' });
      },
      message: (m) => {
        this.line = this.line.then(() => (this.session === s ? this.receive(m, s) : undefined)).catch((e) => this.fail(s, e));
      },
      quiet: (q) => this.session === s && this.set({ link: q ? 'quiet' : 'on' }),
      trust: () => this.state.trust === 'no' && this.set({ trust: 'peer' }),
      newTrust: async (t) => {
        const budget = this.state.budget;
        if (!budget || this.session !== s) throw new Error('Not ready');
        const cert = this.cert!;
        await store.trusts.put({ ...t, name: 'your phone', certificate: cert, budgetId: budget.budgetId, made: Date.now(), used: Date.now(), expires: Math.min(Date.now() + YEAR, cert.expires) });
      },
      trusted: () => void this.nowTrusted(s),
      end: (e) => {
        if (this.session !== s) return;
        clearTimeout(this.renew);
        this.session = null;
        this.link = null;
        this.inFlight = null;
        this.load = null;
        this.opened = false;
        this.failAsks();
        this.set({ link: 'off', connect: { at: 'none' }, loading: null, trust: 'no', fresh: false, problem: ['lost', 'closed', 'user'].includes(e.why) ? '' : e.text });
        if (e.why === 'removed' && this.pairTrust) void this.removeTrust(this.pairTrust.pairId);
      },
    }, once);
    this.session = s;
    s.start(waitMs).catch(() => {
      if (waitMs && !this.session && this.state.link === 'off' && this.state.connect.at === 'none' && !this.state.problem) this.set({ problem: 'The devices did not connect. Both must use the same Wi-Fi, without a VPN or guest network.' });
    });
  }

  private fail(s: Session, e: unknown): void {
    if (this.session !== s) return;
    s.end('closed');
    this.set({ problem: (e instanceof BadCopy ? e.message + ' The connection was closed. ' : 'Something went wrong, so the connection was closed. ') + (this.state.jobs.length ? 'Your waiting changes are still here.' : '') });
  }

  private async refreshTrusts(): Promise<void> {
    this.set({ trusts: await store.trusts.toArray() });
  }

  private async nowTrusted(s: Session): Promise<void> {
    if (this.session !== s) return;
    this.set({ trust: 'yes', remembered: !this.broken });
    await this.refreshTrusts();
    await this.keepQueue();
    this.keepCopySoon(0);
  }

  /* ---- Messages from the phone ---- */

  private async receive(m: Message, s: Session): Promise<void> {
    if (m.t === 'open') return this.open(m, s);
    if (!this.state.budget || !this.opened) return;
    if (m.t === 'fidxs' || m.t === 'fpart' || m.t === 'fdone') return this.answer(m);
    if (m.t === 'fchanged') {
      this.onFiles();
      filesChanged();
      return;
    }
    if (m.t === 'items') await this.items(m, s);
    else if (m.t === 'changed') await this.change(m.items);
    else if (m.t === 'reload') this.reload(s);
    else if (m.t === 'saved' && this.inFlight === m.saveId) {
      this.copy.finished(m.saveId);
      this.set({ jobs: jobs.done(this.state.jobs, m.saveId) });
      if (m.items) await this.change(m.items);
      else this.reload(s);
      if (this.lastSave.id === m.saveId) this.lastSave.done = true;
      await this.answered();
      this.onDone(m.saveId);
    } else if (m.t === 'refused' && this.inFlight === m.saveId) {
      this.set({ jobs: jobs.refuse(this.state.jobs, m.saveId, { why: m.why, text: m.text, phone: m.items }) });
      await this.change(m.items ?? []);
      await this.answered();
    }
  }

  private async open(m: Message & { t: 'open' }, s: Session): Promise<void> {
    const budget: Budget = { budgetId: m.budgetId, name: m.budgetName, access: m.access };
    const old = this.state.budget;
    const again = this.opened && old?.budgetId === m.budgetId;
    if (old && old.budgetId !== m.budgetId) {
      this.opened = false;
      if (this.state.jobs.length) {
        s.end('user');
        this.set({ problem: `The phone has a different budget. Your waiting changes are for "${old.name}", so nothing was sent. Connect the phone with that budget. To delete these changes instead, choose Disconnect and clear.` });
        return;
      }
      await this.copy.clear();
      this.set({ budget: null, full: false, remembered: false, fresh: false });
    }
    if (!this.state.budget) {
      try {
        await this.loadSaved(m.budgetId);
      } catch {
        this.cannotOpen();
      }
      if (this.session !== s) return;
    }
    this.opened = true;
    /* These changes were stopped only because the phone allowed View only. */
    if (budget.access === 'edit') this.set({ jobs: this.state.jobs.map((j) => (j.stuck?.why === 'view-only' ? { ...j, stuck: null } : j)) });
    this.set({ budget, remembered: !this.broken && (this.state.remembered || !!this.pairTrust), lastOn: Date.now() });
    if (this.pairTrust && !again) await trustUsed(this.pairTrust.pairId, m.budgetId);
    if (!again) this.reload(s, m.total);
    void this.keepQueue();
    this.onCopy();
    void this.pump();
  }

  private reload(s: Session, total = Math.max(1, TABLES.reduce((n, t) => n + this.copy.base[t].size, 0))): void {
    this.load = { base: emptyBase(), table: 0, touched: new Map(), req: 0, from: performance.now(), count: 0 };
    this.set({ loading: { done: 0, total }, fresh: false });
    this.askPage(s, '');
  }

  private askPage(s: Session, after: string): void {
    const l = this.load!;
    l.req = ++this.lastReq;
    s.send({ t: 'page', req: l.req, table: TABLES[l.table]!, after });
  }

  private async items(m: Message & { t: 'items' }, s: Session): Promise<void> {
    const l = this.load;
    if (!l || l.req !== m.req || TABLES[l.table] !== m.table) return;
    for (const x of m.items) {
      const row = checked(m.table, x);
      l.base[m.table].set(row.id, row);
    }
    l.count += m.items.length;
    if (m.next && !m.items.length) throw new BadCopy('The phone did not send a full budget.');
    if (!m.next) l.table++;
    if (l.table < TABLES.length) {
      this.set({ loading: { done: l.count, total: Math.max(this.state.loading?.total ?? 0, l.count) } });
      return this.askPage(s, m.next ?? '');
    }
    /* Changes that arrived while the pages were loading are newer than the pages. */
    for (const [t, id, x] of l.touched.values()) {
      if (x) l.base[t].set(id, checked(t, x));
      else l.base[t].delete(id);
    }
    if ((l.base.settings.get('settings')?.budgetId ?? '') !== this.state.budget!.budgetId) throw new BadCopy('The phone sent a different budget.');
    await this.copy.load(l.base);
    if (this.load !== l) return;
    this.load = null;
    this.set({ full: true, fresh: true, loading: null, loadMs: Math.round(performance.now() - l.from), lastOn: Date.now() });
    this.onCopy();
    this.keepCopySoon(0);
    void this.pump();
  }

  private async change(items: ChangedItem[]): Promise<void> {
    /* While everything is loading, the new items are kept for the end. The old copy may not have their accounts. */
    if (this.load) for (const x of items) this.load.touched.set(x[0] + ' ' + x[1], x);
    else if (this.state.full) await this.copy.change(items);
    this.set({ lastOn: Date.now() });
    this.onCopy();
    this.keepCopySoon();
  }

  /* ---- Supporting files (owner 9 Dec 2026). They stay on the phone; the Companion asks for them while connected. ---- */

  /* Whether files can be read or sent now: connected, with the whole budget loaded. */
  filesReady(): boolean {
    return this.state.link === 'on' && this.opened && this.state.full && !this.load && !!this.session;
  }

  /* Sends one question about files and waits for its answer (one minute at most). */
  askFiles(m: FileAsk): Promise<FileAnswer> {
    const s = this.session;
    if (!s || !this.filesReady()) return Promise.reject(new Error('Connect to your phone to see and attach files.'));
    const req = ++this.lastReq;
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        this.asks.delete(req);
        fail(new Error('The phone did not answer. Check the connection, then try again.'));
      }, 60_000);
      this.asks.set(req, { done, fail, timer });
      if (!s.send({ ...m, req } as Message)) {
        clearTimeout(timer);
        this.asks.delete(req);
        fail(new Error('Connect to your phone to see and attach files.'));
      }
    });
  }

  private answer(m: FileAnswer): void {
    const a = this.asks.get(m.req);
    if (!a) return;
    clearTimeout(a.timer);
    this.asks.delete(m.req);
    a.done(m);
  }

  private failAsks(): void {
    for (const a of this.asks.values()) {
      clearTimeout(a.timer);
      a.fail(new Error('The phone was disconnected. Connect it, then try again.'));
    }
    this.asks.clear();
  }

  /* A file belongs to an entry, so it is sent only after the phone has saved that entry (two minutes at most). */
  waitSaved(id: string): Promise<void> {
    const waiting = (): boolean => this.state.jobs.some((j) => j.out.some((o) => o.id === id));
    if (!waiting()) return Promise.resolve();
    return new Promise((done, fail) => {
      const stop = (): void => {
        clearTimeout(timer);
        off();
      };
      const timer = setTimeout(() => {
        stop();
        fail(new Error('The entry is not saved on your phone yet, so its files were not sent. Attach them again when it is.'));
      }, 120_000);
      const off = this.subscribe(() => {
        if (waiting() && !this.state.jobs.some((j) => j.stuck && j.out.some((o) => o.id === id))) return;
        stop();
        if (waiting()) fail(new Error('The entry is not saved on your phone yet, so its files were not sent. Attach them again when it is.'));
        else done();
      });
    });
  }

  /* ---- Waiting saves ---- */

  /* Checked before a change is made on this computer. */
  private refuse(s: Save): string {
    const { budget, full, jobs: list } = this.state;
    if (!budget || !full) return 'Connect to your phone first. Nothing was changed.';
    if (budget.access !== 'edit') return 'This computer can only view the budget. Nothing was changed.';
    if ('undo' in s) return list.some((j) => j.stuck) ? 'First choose what to do with the changes in Connection. Nothing was undone.' : '';
    /* Deleting forever and the budget's own settings are allowed since 9 Dec 2026 (owner); the phone checks them like its own. */
    if (s.commands.length > MAX_CHANGES || JSON.stringify(s.commands).length > MAX_SAVE) return 'This is too much to save at once. Save it in smaller parts. Nothing was changed.';
    const stuck = new Set(list.filter((j) => !jobs.ready(list).includes(j)).flatMap((j) => j.out.map((o) => o.id)));
    if (s.commands.some((c) => stuck.has(c.id))) return 'An earlier change to this is waiting for your choice. Open Connection first. Nothing was changed.';
    return '';
  }

  /* The change is already in the temporary copy. Now it waits for the phone. */
  private savedHere(c: Changed): void {
    if (c === 'all') return;
    const job: Job = { save: c.save, out: c.items.map(([kind, id], i) => ({ table: TABLE[kind], id, after: c.revs[i]![1] })), sent: false, at: Date.now(), stuck: null };
    /* Added at once, so the copy can never be drawn without it. */
    this.set({ jobs: [...this.state.jobs, job] });
    this.copy.added(job);
    this.lastSave = { id: idOf(job), at: Date.now(), done: false };
    void this.keepQueue().then(() => this.pump());
  }

  async sortOut(saveId: string, choice: 'mine' | 'phone' | 'again'): Promise<void> {
    if (choice === 'mine') this.set({ jobs: await jobs.useMine(this.state.jobs, saveId) });
    else this.set({ jobs: (choice === 'phone' ? jobs.drop : jobs.tryAgain)(this.state.jobs, saveId) });
    await this.copy.change([]);
    this.onCopy();
    await this.keepQueue();
    void this.pump();
  }

  private async answered(): Promise<void> {
    this.inFlight = null;
    await this.keepQueue();
    /* A PC that is no longer trusted stops keeping anything once its last waiting change is saved. */
    if (!this.state.jobs.length && !this.state.trusts.length) this.set({ remembered: false });
    void this.pump();
  }

  /* One save at a time, after the whole budget has loaded. "Sent" is stored before the save leaves this PC. */
  private async pump(): Promise<void> {
    const s = this.session;
    if (this.sending || this.inFlight || this.load || !s?.ready || !this.opened || this.state.budget?.access !== 'edit') return;
    const j = jobs.ready(this.state.jobs)[0];
    if (!j) return;
    this.sending = true;
    try {
      if (!j.sent) {
        this.set({ jobs: jobs.markSent(this.state.jobs, idOf(j)) });
        if (!(await this.keepQueue())) return;
      }
      if (this.session !== s || !s.ready) return;
      this.inFlight = idOf(j);
      if (!s.send({ t: 'save', save: jobs.toRequest(j) })) this.inFlight = null;
    } finally {
      this.sending = false;
    }
  }

  private keepQueue(): Promise<boolean> {
    const { remembered, budget } = this.state;
    if (!remembered || !budget) return Promise.resolve(true);
    const job = this.writes.then(async () => {
      try {
        /* The newest list is always written, even if this write had to wait. */
        if (this.state.budget?.budgetId === budget.budgetId) await saveQueue(budget, this.state.jobs, this.state.lastOn);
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

  private keepCopySoon(wait = 4000): void {
    clearTimeout(this.copyTimer);
    if (!this.state.remembered || !this.state.trusts.length) return;
    this.copyTimer = setTimeout(() => {
      const { budget, lastOn, remembered, full, loading } = this.state;
      if (!budget || !remembered || !full || loading) return;
      /* Trust may have been removed while this waited for its turn. */
      this.writes = this.writes.then(() => (this.state.budget?.budgetId === budget.budgetId && this.state.trusts.length ? saveCopy(budget, this.copy.base, lastOn) : undefined)).catch(() => {
        this.set({ storeProblem: 'The temporary copy could not be kept on this PC. Check free space.' });
      });
    }, wait);
  }

  /* ---- Clearing ---- */

  private async reset(): Promise<void> {
    clearTimeout(this.copyTimer);
    this.opened = false;
    this.load = null;
    this.session?.end('user');
    this.session = null;
    this.endAttempt();
    this.set({ connect: { at: 'none' }, link: 'off', budget: null, full: false, jobs: [], fresh: false, remembered: false, loading: null, trust: 'no', problem: '', storeProblem: '' });
    await this.writes;
    await this.copy.clear();
  }

  /* Clears this budget and its waiting changes from this PC. Trusted devices stay. */
  async disconnect(): Promise<void> {
    const id = this.state.budget?.budgetId;
    await this.reset();
    if (id) await forget(id);
  }

  async clearPc(): Promise<void> {
    await this.reset();
    await clearAll();
    this.broken = false;
    await this.refreshTrusts();
  }

  async removeTrust(pairId: string): Promise<void> {
    await store.trusts.delete(pairId);
    if (this.pairTrust?.pairId === pairId) this.session?.end('user');
    await this.refreshTrusts();
    /* After any copy that is being saved now, so it cannot come back. */
    this.writes = this.writes.then(dropCopies).catch(() => undefined);
    await this.writes;
  }
}

export const client = new Client();

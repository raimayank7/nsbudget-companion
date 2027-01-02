/* Budgets, bills, goals, payees, older loan payments and investment items.
   They never hold money. Balances come only from entries. The typed values of investment items can only change what an account is worth. */
import type { Auto } from './auto';
import {
  checkRules, groupOf, isDate, isEntryFields, isId, isRev, isTime, isWhole, MAX_AMOUNT, RuleError, shape, text,
  type Account, type Entry, type EntryFields, type Item,
} from './model';

export type Carry = 'no' | 'left' | 'both';
export type GoalLink = { account: string; how: 'percent' | 'amount'; n: number };

/* account is "all" for a limit on all spending. The newest plan from this month or earlier is used. 0 stops a plan. */
export type Plan = { account: string; from: string; amount: number; carry: Carry; warn: number };
/* every "none" is a saved entry that is added when needed. Nothing is ever added by itself. */
export type Repeat = { name: string; entry: EntryFields; every: 'none' | 'day' | 'week' | 'month' | 'year'; step: number; start: string; end: string; vary: boolean };
/* What happened to a bill on one date. "settled" means it was paid with an entry that is not linked to the bill. */
export type Due = { repeat: string; date: string; what: 'paid' | 'settled' | 'skipped' };
/* A percent is saved times 100, so 60% is 6000. */
export type Goal = { name: string; target: number; by: string; from: string; note: string; links: GoalLink[] };
/* account is the usual category. */
export type Payee = { name: string; from: string; account: string };
/* A payment made before the budget started. It is only for the history of a debt and never changes a balance. */
export type Past = { account: string; date: string; paid: number; cost: number; note: string };
/* units is text, so it stays exactly as typed. */
export type Holding = { account: string; name: string; from: string; units: string; cost: number; value: number; date: string; karat?: 24 | 22 | 18 | 14 };

/* Payment details of one own account (owner 6 Dec 2026): shared with one tap, and the UPI ID makes a QR to receive money.
   Kept on this device and in backups like everything else. Each part may be empty. */
export type PayInfo = { account: string; holder: string; bank: string; number: string; ifsc: string; upi: string; branch: string };
export const isIfsc = (v: string): boolean => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v);
export const isUpi = (v: string): boolean => /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/.test(v);

/* A note (Optional features › Notes, 22 Dec 2026). items makes it a checklist. It may be pinned to Home, linked to one account
   or entry, and have a reminder date. It never holds money. A link that later goes away leaves the note as it is. */
export const NOTE_COLOURS = ['none', 'yellow', 'green', 'blue', 'pink', 'purple'] as const;
export type NoteColour = typeof NOTE_COLOURS[number];
export type NoteItem = { t: string; done: boolean };
export type Note = { title: string; body: string; items: NoteItem[]; colour: NoteColour; pinned: boolean; account: string; entry: string; remind: string; made: string };
export const NOTE_MAX = { title: 120, body: 10_000, items: 200, item: 200 };

/* Optional features (22 Dec 2026). None of them holds money: a bill, premium or purchase becomes money only when the person
   adds it as an entry. Quantities are text (such as 1.5), so they stay exactly as typed. */
/* Daily register: something delivered most days, such as milk. days lists the usual weekdays (0 Sunday to 6 Saturday).
   A mark changes one day (q "0" = not delivered). paid lists months already paid (YYYY-MM). rate is per unit. */
export type RegMark = { d: string; q: string };
export type Register = { name: string; unit: string; qty: string; rate: number; start: string; days: string; account: string; marks: RegMark[]; paid: string[] };
/* Insurance register. due is the next premium date. */
export const POLICY_TYPES = ['life', 'term', 'health', 'vehicle', 'home', 'travel', 'other'] as const;
export type Policy = { name: string; insurer: string; number: string; type: typeof POLICY_TYPES[number]; cover: number; premium: number;
  every: 'month' | 'quarter' | 'half' | 'year' | 'once'; due: string; end: string; nominee: string; note: string; account: string };
/* Wishlist: wait is the days to think it over before deciding. */
export type Wish = { name: string; price: number; wait: number; added: string; state: 'waiting' | 'bought' | 'dropped'; decided: string; note: string };
export const isQty = (v: unknown): boolean => typeof v === 'string' && /^\d{1,4}(\.\d{1,3})?$/.test(v);

/* More optional tools (owner 23 Dec 2026). Like the first ones, none of them holds money: a button only opens a new entry
   already filled in, for the person to check and save. */
/* Shagun register: one gift given or received, in money or as a thing. */
export type Shagun = { person: string; side: 'gave' | 'got'; amount: number; gift: string; occasion: string; date: string; note: string };
/* Warranty register: entry may link the purchase entry (which can hold the bill photo). until is when the warranty ends. */
export type Warranty = { name: string; bought: string; until: string; shop: string; price: number; serial: string; service: string; note: string; entry: string };
/* House help: monthly pay, days off allowed in a month, leaves taken (dates), advances given, months paid. */
export type StaffAdvance = { d: string; amt: number; note: string };
export type StaffPaid = { m: string; amt: number };
export type Staff = { name: string; role: string; pay: number; payDay: number; offs: number; start: string; left: string; leaves: string[]; advances: StaffAdvance[]; paid: StaffPaid[]; account: string };
/* Rent register (for landlords): one tenant. paid lists the months received. */
export type RentPaid = { m: string; amt: number; d: string };
export type Tenant = { name: string; place: string; rent: number; deposit: number; dueDay: number; start: string; end: string; paid: RentPaid[]; account: string; note: string };
/* Vehicle log: km is the odometer reading. Mileage is worked out from fuel fills; service is due by km or by months. */
export const VEHICLE_KINDS = ['car', 'bike', 'scooter', 'other'] as const;
export type VehicleLog = { d: string; what: 'fuel' | 'service' | 'other'; km: number; litres: string; amt: number; note: string };
export type Vehicle = { name: string; kind: typeof VEHICLE_KINDS[number]; number: string; serviceKm: number; serviceMonths: number; logs: VehicleLog[]; account: string };
/* Pocket money: a child's own little account inside the tool. It never touches the budget's accounts. amt is + given, - spent. */
export type PocketMove = { d: string; amt: number; note: string };
export type Pocket = { name: string; allowance: number; every: 'week' | 'month'; start: string; moves: PocketMove[] };

/* Third set of optional tools (owner 23 Dec 2026), same rules: none of them holds money. */
/* Committee (BC / kitty): members each pay share every month from start; one member takes the whole pot each month.
   turns lists who took it in which month; paid lists the months I paid my share; got is the month I took the pot. */
export type CommitteeTurn = { m: string; who: string };
export type Committee = { name: string; members: number; share: number; start: string; turns: CommitteeTurn[]; paid: string[]; mine: string; got: string; note: string };
/* Gas cylinder: deliveries tell how long one lasts; booked is the day the next one was booked; lead is the days a delivery takes. */
export type CylinderDelivery = { d: string; amt: number };
export type Cylinder = { name: string; price: number; deliveries: CylinderDelivery[]; booked: string; lead: number };
/* Meter readings: one reading per date (r is the meter number). day is the usual reading day of the month. */
export type MeterReading = { d: string; r: number };
export type Meter = { name: string; unit: string; day: number; readings: MeterReading[] };
/* Lent things: something lent to or borrowed from someone. back is the day it came back. */
export type Lent = { thing: string; person: string; dir: 'lent' | 'borrowed'; on: string; by: string; back: string; note: string };
/* Function planner: a wedding, puja or birthday with its vendors. plan is the budget for it. */
export type EventVendor = { name: string; what: string; cost: number; paid: number; due: string };
export type FunctionPlan = { name: string; date: string; plan: number; guests: number; vendors: EventVendor[] };
/* Medicine refills: left tablets were counted on the date counted; perDay is how many are taken a day (text, such as 0.5). */
export type Medicine = { name: string; forWho: string; left: number; perDay: string; counted: string; warn: number; price: number; note: string };

export type ExtraMap = { plan: Plan; repeat: Repeat; due: Due; goal: Goal; payee: Payee; past: Past; holding: Holding; auto: Auto; payinfo: PayInfo; note: Note;
  register: Register; policy: Policy; wish: Wish; shagun: Shagun; warranty: Warranty; staff: Staff; tenant: Tenant; vehicle: Vehicle; pocket: Pocket;
  committee: Committee; cylinder: Cylinder; meter: Meter; lent: Lent; event: FunctionPlan; medicine: Medicine };
export type ExtraKind = keyof ExtraMap;
export type ExtraFields = { [K in ExtraKind]: { kind: K; data: ExtraMap[K] } }[ExtraKind];
/* key stops two of the same thing. accounts lists every account it uses. Both are worked out from the data. */
export type Extra = ExtraFields & Item & { key: string; accounts: string[] };
export type ExtraOf<K extends ExtraKind> = Extract<Extra, { kind: K }>;

type Check = (v: unknown) => boolean;
const one = (...list: string[]): Check => (v) => list.includes(v as string);
const bool: Check = (v) => typeof v === 'boolean';
export const isFrom: Check = (v) => typeof v === 'string' && /^([A-J]\d{1,2})?$/.test(v);
export const isMonth: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) && isDate(v + '-01');
const money = isWhole(0, MAX_AMOUNT);
const dateOrNone: Check = (v) => v === '' || isDate(v);

const isLink = shape({ account: isId, how: one('percent', 'amount'), n: isWhole(1, MAX_AMOUNT) });
function isLinks(v: unknown): boolean {
  return Array.isArray(v) && v.length <= 40 && v.every(isLink) && new Set((v as GoalLink[]).map((l) => l.account)).size === v.length
    && (v as GoalLink[]).every((l) => l.how === 'amount' || l.n <= 10_000);
}

const isNoteItems: Check = (v) => Array.isArray(v) && v.length <= NOTE_MAX.items
  && v.every((x) => !!x && typeof x === 'object' && Object.keys(x).sort().join() === 'done,t' && typeof x.done === 'boolean' && text(NOTE_MAX.item, 1)(x.t));

const isMarks: Check = (v) => Array.isArray(v) && v.length <= 1500 && v.every((x) => !!x && typeof x === 'object' && Object.keys(x).sort().join() === 'd,q' && isDate(x.d) && isQty(x.q))
  && new Set((v as RegMark[]).map((x) => x.d)).size === v.length;
const listOf = (max: number, item: Check, key?: string): Check => (v) => Array.isArray(v) && v.length <= max && v.every(item)
  && (!key || new Set((v as Record<string, unknown>[]).map((x) => x[key])).size === v.length);
const exact = (keys: string, parts: Record<string, Check>): Check => (v) => !!v && typeof v === 'object' && Object.keys(v).sort().join() === keys
  && Object.entries(parts).every(([k, c]) => c((v as Record<string, unknown>)[k]));
const signed: Check = (v) => isWhole(-MAX_AMOUNT, MAX_AMOUNT)(v) && v !== 0;
const linkOrNone: Check = (v) => v === '' || isId(v);
const isPaidMonths: Check = (v) => Array.isArray(v) && v.length <= 240 && v.every(isMonth) && new Set(v).size === v.length;

const PARTS: Record<ExtraKind, Check> = {
  register: shape({ name: text(60, 1), unit: text(20, 1), qty: isQty, rate: money, start: isDate, days: (v) => typeof v === 'string' && /^0?1?2?3?4?5?6?$/.test(v) && v.length > 0,
    account: (v) => v === '' || isId(v), marks: isMarks, paid: isPaidMonths }),
  policy: shape({ name: text(80, 1), insurer: text(80), number: text(40), type: one(...POLICY_TYPES), cover: money, premium: money,
    every: one('month', 'quarter', 'half', 'year', 'once'), due: dateOrNone, end: dateOrNone, nominee: text(80), note: text(500), account: (v) => v === '' || isId(v) }),
  shagun: shape({ person: text(80, 1), side: one('gave', 'got'), amount: money, gift: text(120), occasion: text(80), date: isDate, note: text(300) }),
  warranty: shape({ name: text(80, 1), bought: isDate, until: dateOrNone, shop: text(80), price: money, serial: text(60), service: text(120), note: text(300), entry: linkOrNone }),
  staff: shape({ name: text(60, 1), role: text(40), pay: money, payDay: isWhole(1, 31), offs: isWhole(0, 31), start: isDate, left: dateOrNone,
    leaves: (v) => listOf(1500, isDate)(v) && new Set(v as string[]).size === (v as string[]).length,
    advances: listOf(500, exact('amt,d,note', { d: isDate, amt: isWhole(1, MAX_AMOUNT), note: text(80) })),
    paid: listOf(240, exact('amt,m', { m: isMonth, amt: money }), 'm'), account: linkOrNone }),
  tenant: shape({ name: text(80, 1), place: text(80), rent: money, deposit: money, dueDay: isWhole(1, 31), start: isDate, end: dateOrNone,
    paid: listOf(240, exact('amt,d,m', { m: isMonth, amt: money, d: isDate }), 'm'), account: linkOrNone, note: text(300) }),
  vehicle: shape({ name: text(60, 1), kind: one(...VEHICLE_KINDS), number: text(20), serviceKm: isWhole(0, 100_000), serviceMonths: isWhole(0, 60),
    logs: listOf(2000, exact('amt,d,km,litres,note,what', { d: isDate, what: one('fuel', 'service', 'other'), km: isWhole(0, 9_999_999), litres: (v) => v === '' || isQty(v), amt: money, note: text(80) })),
    account: linkOrNone }),
  pocket: shape({ name: text(40, 1), allowance: money, every: one('week', 'month'), start: isDate, moves: listOf(2000, exact('amt,d,note', { d: isDate, amt: signed, note: text(80) })) }),
  committee: shape({ name: text(60, 1), members: isWhole(2, 100), share: isWhole(1, MAX_AMOUNT), start: isMonth,
    turns: listOf(240, exact('m,who', { m: isMonth, who: text(60, 1) }), 'm'), paid: isPaidMonths, mine: (v) => v === '' || isMonth(v), got: (v) => v === '' || isMonth(v), note: text(300) }),
  cylinder: shape({ name: text(40, 1), price: money, deliveries: listOf(500, exact('amt,d', { d: isDate, amt: money }), 'd'), booked: dateOrNone, lead: isWhole(0, 30) }),
  meter: shape({ name: text(40, 1), unit: text(12, 1), day: isWhole(1, 31), readings: listOf(1000, exact('d,r', { d: isDate, r: isWhole(0, 99_999_999) }), 'd') }),
  lent: shape({ thing: text(80, 1), person: text(80, 1), dir: one('lent', 'borrowed'), on: isDate, by: dateOrNone, back: dateOrNone, note: text(300) }),
  event: shape({ name: text(80, 1), date: dateOrNone, plan: money, guests: isWhole(0, 100_000),
    vendors: listOf(100, exact('cost,due,name,paid,what', { name: text(60, 1), what: text(60), cost: money, paid: money, due: dateOrNone })) }),
  medicine: shape({ name: text(60, 1), forWho: text(40), left: isWhole(0, 100_000), perDay: (v) => isQty(v) && Number(v) > 0, counted: isDate, warn: isWhole(1, 60), price: money, note: text(300) }),
  wish: shape({ name: text(80, 1), price: money, wait: isWhole(0, 365), added: isDate, state: one('waiting', 'bought', 'dropped'), decided: dateOrNone, note: text(300) }),
  note: shape({ title: text(NOTE_MAX.title), body: text(NOTE_MAX.body), items: isNoteItems, colour: one(...NOTE_COLOURS), pinned: bool,
    account: (v) => v === '' || isId(v), entry: (v) => v === '' || isId(v), remind: dateOrNone, made: isDate }),
  plan: shape({ account: isId, from: isMonth, amount: money, carry: one('no', 'left', 'both'), warn: isWhole(0, 100) }),
  repeat: shape({ name: text(80, 1), entry: isEntryFields, every: one('none', 'day', 'week', 'month', 'year'), step: isWhole(1, 60), start: isDate, end: dateOrNone, vary: bool }),
  due: shape({ repeat: isId, date: isDate, what: one('paid', 'settled', 'skipped') }),
  goal: shape({ name: text(80, 1), target: isWhole(1, MAX_AMOUNT), by: dateOrNone, from: isFrom, note: text(500), links: isLinks }),
  payee: shape({ name: text(80, 1), from: isFrom, account: (v) => v === '' || isId(v) }),
  past: shape({ account: isId, date: isDate, paid: isWhole(1, MAX_AMOUNT), cost: money, note: text(500) }),
  holding: shape({ account: isId, name: text(80, 1), from: isFrom, units: (v) => typeof v === 'string' && /^(\d{1,12}(\.\d{1,8})?)?$/.test(v), cost: money, value: money, date: isDate }, { karat: (v) => [24, 22, 18, 14].includes(v as number) }),
  payinfo: shape({ account: isId, holder: text(80), bank: text(80), number: (v) => typeof v === 'string' && /^(\d{6,18})?$/.test(v),
    ifsc: (v) => typeof v === 'string' && (v === '' || isIfsc(v)), upi: (v) => typeof v === 'string' && (v === '' || isUpi(v)), branch: text(80) }),
  auto: shape({ name: text(80, 1), how: one('regular', 'doc', 'limit', 'interest', 'move', 'emi', 'value', 'rise', 'card', 'salary', 'trip', 'challenge', 'tax'), account: (v) => v === '' || isId(v), on: bool, start: isDate }, {
    end: dateOrNone, section: one('80c', '80d'),
    every: one('week', 'month', 'quarter', 'half', 'year'), flow: one('out', 'in', 'move'),
    topup: isWhole(1, MAX_AMOUNT), topupHow: one('percent', 'amount'), topupEvery: isWhole(1, 60), topupCap: money, topupMonth: isWhole(1, 12),
    skip: (v) => Array.isArray(v) && v.length <= 200 && v.every(isDate), pauseFrom: dateOrNone, pauseTo: dateOrNone, gone: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length <= 80),
    risen: isWhole(0, 1000), goal: money, ret: isWhole(0, 5000), before: isWhole(0, 365), match: text(40),
    other: (v) => v === '' || isId(v), into: (v) => v === '' || isId(v), kind: one('savings', 'fd', 'rd', 'ppf', 'epf', 'pf'), payout: one('cumulative', 'quarter', 'month'),
    rate: isWhole(0, 5000), amount: money, months: isWhole(0, 600), day: isWhole(1, 31), due: isWhole(1, 31), repeat: (v) => v === '' || isId(v),
  }),
};

export function isExtraFields(v: unknown): v is ExtraFields {
  const x = v as ExtraFields;
  if (!x || typeof x !== 'object' || Object.keys(x).length !== 2 || typeof x.kind !== 'string' || !Object.hasOwn(PARTS, x.kind) || !PARTS[x.kind](x.data)) return false;
  if (x.kind === 'repeat') return x.data.entry.date === x.data.start && x.data.entry.due === '' && (!x.data.end || x.data.end >= x.data.start);
  if (x.kind === 'past') return x.data.cost <= x.data.paid;
  if (x.kind === 'note') return !!(x.data.title.trim() || x.data.body.trim() || x.data.items.length);
  if (x.kind === 'shagun') return x.data.amount > 0 || !!x.data.gift.trim();
  if (x.kind === 'warranty') return !x.data.until || x.data.until >= x.data.bought;
  if (x.kind === 'lent') return x.data.thing.trim().length > 0 && (!x.data.by || x.data.by >= x.data.on) && (!x.data.back || x.data.back >= x.data.on);
  if (x.kind === 'event') return x.data.vendors.every((v) => v.paid <= v.cost || v.cost === 0);
  if (x.kind === 'staff' || x.kind === 'tenant') return !(x.kind === 'staff' ? x.data.left : x.data.end) || (x.kind === 'staff' ? x.data.left : x.data.end) >= x.data.start;
  return true;
}

export function keyOf(x: ExtraFields): string {
  if (x.kind === 'plan') return `plan|${x.data.account}|${x.data.from}`;
  if (x.kind === 'due') return `due|${x.data.repeat}|${x.data.date}`;
  if (x.kind === 'payee') return `payee|${x.data.name.trim().toLowerCase()}`;
  if (x.kind === 'payinfo') return `payinfo|${x.data.account}`;
  return '';
}

export function usesOf(x: ExtraFields): string[] {
  /* a note never stops an account from going to Trash, so its link is not listed */
  if (x.kind === 'note' || x.kind === 'register' || x.kind === 'policy' || x.kind === 'wish' || x.kind === 'shagun' || x.kind === 'warranty' || x.kind === 'staff'
    || x.kind === 'tenant' || x.kind === 'vehicle' || x.kind === 'pocket' || x.kind === 'committee' || x.kind === 'cylinder' || x.kind === 'meter'
    || x.kind === 'lent' || x.kind === 'event' || x.kind === 'medicine') return [];
  const list = x.kind === 'plan' ? (x.data.account === 'all' ? [] : [x.data.account])
    : x.kind === 'repeat' ? x.data.entry.lines.map((l) => l.account)
      : x.kind === 'goal' ? x.data.links.map((l) => l.account)
        : x.kind === 'payee' ? (x.data.account ? [x.data.account] : [])
          : x.kind === 'auto' ? [x.data.account, x.data.other ?? '', x.data.into ?? ''].filter(Boolean)
          : x.kind === 'due' ? [] : [x.data.account];
  return [...new Set(list)].sort();
}

const EXTRA_KEYS = ['accounts', 'data', 'id', 'key', 'kind', 'rev', 'state', 'trashedAt'].join();
export function isExtra(v: unknown): v is Extra {
  const x = v as Extra;
  return !!x && typeof x === 'object' && Object.keys(x).sort().join() === EXTRA_KEYS && isExtraFields({ kind: x.kind, data: x.data })
    && isId(x.id) && isRev(x.rev) && (x.state === 'live' || x.state === 'trash') && (x.trashedAt === null || isTime(x.trashedAt)) && (x.state === 'trash') === (x.trashedAt !== null)
    && x.key === keyOf(x) && JSON.stringify(x.accounts) === JSON.stringify(usesOf(x));
}

export const PLAN_SAVE = ['savings', 'investment'] as const;
export const PLAN_DEBT = ['card', 'loan', 'borrowed'] as const;
export type PlanGroup = 'spend' | 'save' | 'debt';
export function planGroup(a: Account | undefined): PlanGroup | null {
  if (!a) return null;
  if (a.type === 'expense') return 'spend';
  if ((PLAN_SAVE as readonly string[]).includes(a.type)) return 'save';
  return (PLAN_DEBT as readonly string[]).includes(a.type) ? 'debt' : null;
}

/* Checks for one live item. goals are the other live goals, so no account can be linked for more than 100%. */
export function checkExtra(x: ExtraFields, find: (id: string) => Account | undefined, hasRepeat: (id: string) => boolean, goals: Goal[], currency: string): void {
  const live = (id: string): Account => {
    const a = find(id);
    if (!a || a.state !== 'live') throw new RuleError('One of its accounts is not in this budget or is in Trash. Choose another account, or restore it first.');
    return a;
  };
  if (x.kind === 'plan') {
    if (x.data.account === 'all') return;
    const g = planGroup(live(x.data.account));
    if (!g) throw new RuleError('This account cannot have a plan.');
    if (g !== 'spend' && x.data.carry !== 'no') throw new RuleError('Only spending plans can carry money over.');
  } else if (x.kind === 'repeat') checkRules(x.data.entry, find, currency);
  else if (x.kind === 'due') {
    if (!hasRepeat(x.data.repeat)) throw new RuleError('This bill is no longer in the budget.');
  } else if (x.kind === 'goal') {
    for (const l of x.data.links) {
      const a = live(l.account);
      if (groupOf(a.type) !== 'own') throw new RuleError('Goals can use only money or things you own.');
      const used = [x.data, ...goals].flatMap((g) => g.links).filter((k) => k.account === l.account && k.how === 'percent').reduce((n, k) => n + k.n, 0);
      if (used > 10_000) throw new RuleError(`More than 100% of "${a.name}" would be linked to goals. Use a smaller part.`);
    }
  } else if (x.kind === 'payee') {
    if (!x.data.account) return;
    const g = groupOf(live(x.data.account).type);
    if (g !== 'expense' && g !== 'income') throw new RuleError('Choose a spending or income category.');
  } else if (x.kind === 'auto') {
    for (const id of [x.data.account, x.data.other ?? '', x.data.into ?? ''].filter(Boolean)) live(id);
  } else if (x.kind === 'payinfo') {
    if (!['bank', 'wallet', 'savings'].includes(live(x.data.account).type)) throw new RuleError('Payment details can be kept only on a bank, wallet or savings account.');
  } else if (x.kind === 'note' || x.kind === 'register' || x.kind === 'policy' || x.kind === 'staff' || x.kind === 'tenant' || x.kind === 'vehicle') {
    if (x.data.account && !find(x.data.account)) throw new RuleError('The linked account or category is not in this budget. Choose another or remove the link.');
  } else if (x.kind === 'wish' || x.kind === 'shagun' || x.kind === 'warranty' || x.kind === 'pocket' || x.kind === 'committee' || x.kind === 'cylinder'
    || x.kind === 'meter' || x.kind === 'lent' || x.kind === 'event' || x.kind === 'medicine') {
    return;
  } else if (x.kind === 'past') {
    if (!['loan', 'borrowed', 'card', 'lent'].includes(live(x.data.account).type)) throw new RuleError('Earlier payments can be added only to money owed or lent.');
  } else if (live(x.data.account).type !== 'investment') throw new RuleError('Only an investment account can have a list of investments.');
}

export const SAME: Record<string, string> = {
  plan: 'This already has a plan that starts in that month. Change that plan instead.',
  due: 'This bill date has already been marked.',
  payee: 'This name is already in your list.',
  payinfo: 'This account already has payment details. Change those instead.',
};

/* ---- Bill dates ---- */

const DAY = 864e5;
const at = (d: string): number => Date.parse(d + 'T00:00:00Z');
const day = (n: number): string => new Date(n).toISOString().slice(0, 10);
export const addDays = (d: string, n: number): string => day(at(d) + n * DAY);

/* Bills due on the 31st move to the last day of shorter months, then back to the 31st. */
export function addMonths(d: string, n: number): string {
  const m = Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1 + n;
  const y = Math.floor(m / 12);
  const last = new Date(Date.UTC(y, (m % 12) + 1, 0)).getUTCDate();
  return `${String(y).padStart(4, '0')}-${String((m % 12) + 1).padStart(2, '0')}-${String(Math.min(last, Number(d.slice(8)))).padStart(2, '0')}`;
}

export function dateAt(r: Pick<Repeat, 'every' | 'step' | 'start'>, n: number): string {
  if (r.every === 'day') return addDays(r.start, n * r.step);
  if (r.every === 'week') return addDays(r.start, n * r.step * 7);
  return addMonths(r.start, n * r.step * (r.every === 'year' ? 12 : 1));
}

/* Every date of a bill from one day to another, including both days. The limit is more than 100 years of daily dates. */
export function datesOf(r: Repeat, from: string, to: string, most = 40_000): string[] {
  if (r.every === 'none') return [];
  const end = r.end && r.end < to ? r.end : to;
  const step = r.every === 'day' ? r.step : r.every === 'week' ? r.step * 7 : r.step * (r.every === 'year' ? 365 : 28);
  /* Starts near the first date needed, then checks each date. */
  let n = 0;
  if (from > r.start) n = Math.max(0, Math.floor((at(from) - at(r.start)) / DAY / (r.every === 'month' ? r.step * 31 : r.every === 'year' ? r.step * 366 : step)) - 1);
  const out: string[] = [];
  for (; out.length < most; n++) {
    const d = dateAt(r, n);
    if (d > end || d > '2199-12-31') break;
    if (d >= from) out.push(d);
  }
  return out;
}

export type BillDate = { repeat: ExtraOf<'repeat'>; date: string; amount: number; paid: number; status: 'open' | 'part' | 'paid' | 'settled' | 'skipped'; mark: ExtraOf<'due'> | null; entries: Entry[] };
export const dueText = (repeat: string, date: string): string => `${repeat}:${date}`;

export const sizeOf = (e: Pick<EntryFields, 'lines'>): number => e.lines.reduce((n, l) => n + (l.value > 0 ? l.value : 0), 0);

/* A date marked as paid opens again if all its linked entries are moved to Trash. */
export function billDates(repeats: ExtraOf<'repeat'>[], marks: ExtraOf<'due'>[], linked: Entry[], from: string, to: string): BillDate[] {
  const byKey = new Map(marks.filter((m) => m.state === 'live').map((m) => [dueText(m.data.repeat, m.data.date), m]));
  const paid = new Map<string, Entry[]>();
  for (const e of linked) if (e.state === 'live' && e.due) paid.set(e.due, [...(paid.get(e.due) ?? []), e]);
  const out: BillDate[] = [];
  for (const r of repeats) {
    if (r.state !== 'live') continue;
    for (const date of datesOf(r.data, from, to)) {
      const key = dueText(r.id, date);
      const entries = paid.get(key) ?? [];
      const mark = byKey.get(key) ?? null;
      const what = mark && (mark.data.what !== 'paid' || entries.length) ? mark.data.what : entries.length ? 'part' : 'open';
      out.push({ repeat: r, date, amount: sizeOf(r.data.entry), paid: entries.reduce((n, e) => n + sizeOf(e), 0), status: what, mark, entries });
    }
  }
  return out.sort((a, b) => (a.date === b.date ? a.repeat.data.name.localeCompare(b.repeat.data.name) : a.date < b.date ? -1 : 1));
}

/* ---- Budgets ---- */

/* The plan used in a month is the newest one that starts in that month or earlier. */
export function planFor(plans: Plan[], account: string, month: string): Plan | null {
  let best: Plan | null = null;
  for (const p of plans) if (p.account === account && p.from <= month && (!best || p.from > best.from)) best = p;
  return best && best.amount > 0 ? best : null;
}

/* Money carried in from earlier months. It starts again at 0 when a plan is stopped, or if it does not carry money over. */
export function carried(plans: Plan[], account: string, month: string, spent: (month: string) => number): number {
  const first = plans.filter((p) => p.account === account && p.from < month).reduce((m, p) => (p.from < m ? p.from : m), month);
  let carry = 0;
  for (let m = first; m < month; m = addMonths(m + '-01', 1).slice(0, 7)) {
    const p = planFor(plans, account, m);
    if (!p) {
      carry = 0;
      continue;
    }
    const left = p.amount + (p.carry === 'no' ? 0 : carry) - spent(m);
    carry = p.carry === 'no' ? 0 : p.carry === 'left' ? Math.max(0, left) : left;
  }
  const now = planFor(plans, account, month);
  return now && now.carry !== 'no' ? carry : 0;
}

/* Money put into savings less money taken out, or money that lowered a debt. Opening balances, interest, refunds and corrections do not count. */
export function plannedMoves(entries: Entry[], find: (id: string) => Account | undefined): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) {
    if (e.state !== 'live') continue;
    for (const l of e.lines) {
      const g = planGroup(find(l.account));
      const counts = g === 'save' ? e.kind === 'transfer' || e.kind === 'salary'
        : g === 'debt' && l.value > 0 && ['transfer', 'loan-payment', 'salary', 'lent-back'].includes(e.kind);
      if (counts) out.set(l.account, (out.get(l.account) ?? 0) + l.value);
    }
  }
  return out;
}

/* ---- Goals ---- */

export type GoalPart = { link: GoalLink; has: number; short: boolean };
export type GoalState = { goal: ExtraOf<'goal'>; saved: number; parts: GoalPart[] };

/* Fixed amounts come first, starting with the oldest goal. Percentages share only what is left, so the same money is never used twice. */
export function goalStates(goals: ExtraOf<'goal'>[], worth: (account: string) => number): GoalState[] {
  const live = goals.filter((g) => g.state === 'live').sort((a, b) => (a.id < b.id ? -1 : 1));
  const left = new Map<string, number>();
  for (const l of live.flatMap((g) => g.data.links)) left.set(l.account, Math.max(0, worth(l.account)));
  const got = new Map<GoalLink, number>();
  for (const l of live.flatMap((g) => g.data.links)) {
    if (l.how !== 'amount') continue;
    const has = Math.min(l.n, left.get(l.account)!);
    got.set(l, has);
    left.set(l.account, left.get(l.account)! - has);
  }
  for (const l of live.flatMap((g) => g.data.links)) {
    if (l.how === 'percent') got.set(l, Number((BigInt(left.get(l.account)!) * BigInt(l.n)) / 10_000n));
  }
  return live.map((goal) => {
    const parts = goal.data.links.map((link) => ({ link, has: got.get(link)!, short: link.how === 'amount' && got.get(link)! < link.n }));
    return { goal, parts, saved: parts.reduce((n, p) => n + p.has, 0) };
  });
}

/* ---- Debt threads ---- */

export type ThreadRow = {
  id: string; date: string; entry: Entry | null; past: ExtraOf<'past'> | null;
  /* For this debt only. more raises what is owed, and off lowers it. */
  paid: number; more: number; off: number; cost: number; left: number;
};
export type Thread = { rows: ThreadRow[]; left: number; more: number; paid: number; off: number; cost: number; pastPaid: number; pastCost: number };

/* Works for money owed by the person and money lent by them. Amounts are positive. It uses the real entries and keeps no copies. */
export function threadOf(account: Account, entries: Entry[], past: ExtraOf<'past'>[], find: (id: string) => Account | undefined): Thread {
  const lent = groupOf(account.type) === 'own';
  const real = entries.filter((e) => e.state === 'live').sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));
  const t: Thread = { rows: [], left: 0, more: 0, paid: 0, off: 0, cost: 0, pastPaid: 0, pastCost: 0 };
  for (const p of past.filter((x) => x.state === 'live').sort((a, b) => (a.data.date < b.data.date ? -1 : 1))) {
    t.rows.push({ id: p.id, date: p.data.date, entry: null, past: p, paid: p.data.paid, more: 0, off: p.data.paid - p.data.cost, cost: p.data.cost, left: 0 });
    t.pastPaid += p.data.paid;
    t.pastCost += p.data.cost;
  }
  for (const e of real) {
    const own = e.lines.find((l) => l.account === account.id);
    if (!own) continue;
    const owed = lent ? own.value : -own.value;
    const off = Math.max(0, -owed);
    let cost = 0;
    /* Interest and fees count only in payments. */
    if (off && ['loan-payment', 'transfer', 'lent-back'].includes(e.kind)) {
      const debts = e.lines.filter((l) => ['loan', 'borrowed', 'card', 'lent'].includes(find(l.account)?.type ?? '') && Math.sign(l.value) === Math.sign(own.value));
      if (debts.length === 1) cost = e.lines.filter((l) => find(l.account)?.type === (lent ? 'income' : 'expense')).reduce((n, l) => n + (lent ? -l.value : l.value), 0);
    }
    const pays = off > 0 && !['write-off', 'adjust', 'opening', 'refund', 'advance-earned'].includes(e.kind);
    t.left += owed;
    const row = { id: e.id, date: e.date, entry: e, past: null, paid: pays ? off + cost : 0, more: Math.max(0, owed), off, cost, left: t.left };
    t.rows.push(row);
    t.more += row.more;
    t.paid += row.paid;
    t.off += row.off;
    t.cost += row.cost;
  }
  return t;
}

/* ---- Investment items ---- */

/* If an account lists its investments, its value is the total of that list, plus money added or taken out after the newest date on the list. */
export function holdingsOf(extras: Extra[], account: string): ExtraOf<'holding'>[] {
  return extras.filter((x): x is ExtraOf<'holding'> => x.kind === 'holding' && x.state === 'live' && x.data.account === account);
}

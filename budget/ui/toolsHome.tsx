/* What the optional tools show outside their own screens (owner 23 Dec 2026): the My tools card on Home and the helper's notices.
   Kept small and separate, so the tools' own screens (Tools.tsx, Tools2.tsx) load only when they are opened.
   Rule for Home: a tool shows a line only when something needs doing (a bill ready, a premium or salary due, a warranty ending).
   Nothing here changes the budget. */
import type { ReactNode } from 'react';
import { Baby, Banknote, CalendarClock, Car, ChevronRight, Flame, Gauge, Handshake, Heart, House, Milk, PartyPopper, Pill, Plus, ShieldCheck, UserRound, Users } from 'lucide-react';
import { addDays, addMonths, type Committee, type Cylinder, type ExtraOf, type ExtraKind, type FunctionPlan, type Lent, type Medicine, type Meter, type Pocket, type Register, type Staff, type Tenant, type Vehicle, type Warranty, type Wish, type Policy } from '../core/extras';
import { decimals, plainMoney, showDate, showMoney, today } from '../core/money';
import type { Overview } from '../core/read';
import { toolOn } from './optional';

export const live = <K extends ExtraKind>(view: Overview, kind: K): ExtraOf<K>[] => view.extras.filter((x): x is ExtraOf<K> => x.kind === kind && x.state === 'live');
export const spendLink = (amount: number, name: string, currency: string): string => '#/new?say=' + encodeURIComponent(`spent ${plainMoney(amount, currency).replace(/,/g, '')} on ${name}`);
export const incomeLink = (amount: number, name: string, currency: string): string => '#/new?say=' + encodeURIComponent(`got ${plainMoney(amount, currency).replace(/,/g, '')} ${name}`);
export const monthOf = (d: string): string => d.slice(0, 7);
export const monthName = (m: string): string => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const daysIn = (month: string): number => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
const prevMonth = (m: string): string => addMonths(m + '-01', -1).slice(0, 7);
const plural = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;

/* ---- Daily register ---- */
/* quantities as thousandths, so 1.5 litres adds up exactly */
export const milli = (q: string): number => Math.round(Number(q) * 1000);
export const showQty = (m: number): string => String(Math.round(m) / 1000);
export function qtyOn(r: Register, d: string): number {
  if (d < r.start) return 0;
  const mark = r.marks.find((x) => x.d === d);
  if (mark) return milli(mark.q);
  return r.days.includes(String(new Date(d + 'T00:00:00').getDay())) ? milli(r.qty) : 0;
}
export function monthBill(r: Register, month: string, upTo = today()): { qty: number; amount: number; days: number } {
  let qty = 0, days = 0;
  for (let i = 1; i <= daysIn(month); i++) {
    const d = `${month}-${String(i).padStart(2, '0')}`;
    if (d > upTo) break;
    const q = qtyOn(r, d);
    if (q) { qty += q; days++; }
  }
  return { qty, amount: Math.round((qty * r.rate) / 1000), days };
}
/* A month's bill is ready on the month's last day, and stays until it is marked paid. Only the newest unpaid month is shown. */
export function registerBillDue(r: Register, day = today()): { month: string; amount: number } | null {
  const now = monthOf(day);
  const last = `${now}-${String(daysIn(now)).padStart(2, '0')}`;
  for (const m of day === last ? [now, prevMonth(now)] : [prevMonth(now)]) {
    if (m < monthOf(r.start) || r.paid.includes(m)) continue;
    const b = monthBill(r, m, day);
    if (b.amount > 0) return { month: m, amount: b.amount };
  }
  return null;
}

/* ---- Insurance and wishlist ---- */
export const policyDue = (p: Policy, day = today()): number | null => (p.due && !(p.end && p.end < day) ? daysBetween(day, p.due) : null);
export const wishReady = (w: Wish, day = today()): boolean => w.state === 'waiting' && addDays(w.added, w.wait) <= day;

/* ---- Warranty ---- */
export const warrantyLeft = (w: Warranty, day = today()): number | null => (w.until ? daysBetween(day, w.until) : null);

/* ---- House help ---- */
const monthAdvances = (s: Staff, month: string): number => s.advances.filter((a) => monthOf(a.d) === month).reduce((t, a) => t + a.amt, 0);
const leaveCut = (s: Staff, month: string, currency: string): { leaves: number; extra: number; cut: number } => {
  const leaves = s.leaves.filter((d) => monthOf(d) === month).length;
  const extra = Math.max(0, leaves - s.offs);
  /* whole rupees (or whole units of the currency), as people pay */
  const unit = 10 ** decimals(currency);
  return { leaves, extra, cut: Math.round((s.pay * extra) / daysIn(month) / unit) * unit };
};
/* carried is the part of earlier advances that was more than that month's pay. It is taken off here. */
export function staffMonth(s: Staff, month: string, currency = 'INR'): { leaves: number; extra: number; cut: number; advances: number; carried: number; owed: number; paid: number | null } {
  const { leaves, extra, cut } = leaveCut(s, month, currency);
  const advances = monthAdvances(s, month);
  let carried = 0;
  const first = s.advances.reduce((m, a) => (monthOf(a.d) < m ? monthOf(a.d) : m), month);
  for (let m = first; m < month; m = addMonths(m + '-01', 1).slice(0, 7)) {
    carried = Math.max(0, carried + monthAdvances(s, m) - (working(s, m) ? s.pay - leaveCut(s, m, currency).cut : 0));
  }
  const paid = s.paid.find((p) => p.m === month)?.amt ?? null;
  return { leaves, extra, cut, advances, carried, owed: Math.max(0, s.pay - cut - advances - carried), paid };
}
const payDate = (month: string, payDay: number): string => `${month}-${String(Math.min(payDay, daysIn(month))).padStart(2, '0')}`;
export const working = (s: Staff, month: string): boolean => monthOf(s.start) <= month && (!s.left || monthOf(s.left) >= month);
/* The salary is due from its pay day until it is marked paid. The newest unpaid month is shown.
   If the pay day came before the first working day, that month is due at its end. */
export function staffDue(s: Staff, day = today(), currency = 'INR'): { month: string; owed: number } | null {
  const now = monthOf(day);
  for (const m of [now, prevMonth(now)]) {
    const on = payDate(m, s.payDay) < s.start ? payDate(m, 31) : payDate(m, s.payDay);
    if (!working(s, m) || s.paid.some((p) => p.m === m) || on > day) continue;
    const { owed } = staffMonth(s, m, currency);
    if (owed > 0) return { month: m, owed };
  }
  return null;
}

/* ---- Rent register ---- */
/* Months whose rent day has come and that are not marked received, oldest first (at most 24 back). */
export function rentDue(t: Tenant, day = today()): string[] {
  const out: string[] = [];
  let m = monthOf(day);
  for (let i = 0; i < 24 && m >= monthOf(t.start); i++, m = prevMonth(m)) {
    if (t.end && monthOf(t.end) < m) continue;
    /* nothing before the tenancy starts, or for a rent day after the tenant left */
    if (payDate(m, t.dueDay) > day || day < t.start || (t.end && payDate(m, t.dueDay) > t.end && monthOf(t.start) !== m) || t.paid.some((p) => p.m === m)) continue;
    out.unshift(m);
  }
  return out;
}

/* ---- Vehicle log ---- */
const byKm = (v: Vehicle) => [...v.logs].sort((a, b) => a.km - b.km || a.d.localeCompare(b.d));
/* km per litre from full fuel fills: distance from the first fill to the last, over the fuel put in after the first. */
export function mileage(v: Vehicle): number | null {
  const fuel = v.logs.filter((l) => l.what === 'fuel');
  let fills = byKm(v).filter((l) => l.what === 'fuel' && l.litres && l.km > 0);
  /* a fill with no litres leaves the fuel unknown, so the count starts again after it */
  type Log = Vehicle['logs'][number];
  const after = (x: Log, f: Log): boolean => (x.km ? x.km > f.km : x.d > f.d);
  const end = fills[fills.length - 1];
  const gaps = end ? fuel.filter((x) => !x.litres && !after(x, end)) : [];
  fills = fills.filter((f) => !gaps.some((g) => after(g, f)));
  if (fills.length < 2) return null;
  const first = fills[0]!, last = fills[fills.length - 1]!;
  const km = last.km - first.km;
  /* fills written without a km reading still count, by date */
  const litres = fills.slice(1).reduce((t, l) => t + Number(l.litres), 0)
    + fuel.filter((l) => !l.km && l.litres && l.d > first.d && l.d <= last.d).reduce((t, l) => t + Number(l.litres), 0);
  return km > 0 && litres > 0 ? Math.round((km / litres) * 10) / 10 : null;
}
export function serviceDue(v: Vehicle, day = today()): { km: number | null; days: number | null } | null {
  if (!v.logs.length || (!v.serviceKm && !v.serviceMonths)) return null;
  const byDay = [...v.logs].sort((a, b) => a.d.localeCompare(b.d) || a.km - b.km);
  const services = byDay.filter((l) => l.what === 'service');
  /* the latest service by date; one written without km cannot give a km reminder */
  const base = services.length ? services[services.length - 1]! : byDay[0]!;
  const lastKm = v.logs.reduce((m, l) => Math.max(m, l.km), 0);
  const km = v.serviceKm && base.km ? base.km + v.serviceKm - lastKm : null;
  const days = v.serviceMonths ? daysBetween(day, addMonths(base.d, v.serviceMonths)) : null;
  return km === null && days === null ? null : { km, days };
}
const serviceSoon = (v: Vehicle, day = today()): boolean => {
  const s = serviceDue(v, day);
  return !!s && ((s.km !== null && s.km <= 300) || (s.days !== null && s.days <= 15));
};

/* ---- Pocket money ---- */
export const pocketBalance = (p: Pocket): number => p.moves.reduce((t, m) => t + m.amt, 0);
export const POCKET_NOTE = 'Pocket money';
/* The latest pocket money day on or before today; due until a pocket money "given" is added on or after it. */
export function pocketDue(p: Pocket, day = today()): string | null {
  if (!p.allowance || p.start > day) return null;
  let d = p.start;
  for (let i = 1; i < 2000; i++) {
    const next = p.every === 'week' ? addDays(p.start, i * 7) : addMonths(p.start, i);
    if (next > day) break;
    d = next;
  }
  return p.moves.some((m) => m.amt > 0 && m.note === POCKET_NOTE && m.d >= d) ? null : d;
}

/* ---- Committee (BC / kitty) ---- */
/* The months it runs: one a member, from the start month. */
export const committeeMonths = (c: Committee): string[] => Array.from({ length: c.members }, (_, i) => addMonths(c.start + '-01', i).slice(0, 7));
export const committeePot = (c: Committee): number => c.share * c.members;
/* This month's share, when the committee is running this month and it is not marked paid yet. */
export function committeeDue(c: Committee, day = today()): string | null {
  const m = monthOf(day);
  return committeeMonths(c).includes(m) && !c.paid.includes(m) ? m : null;
}
/* This month is my turn and the pot is not marked received yet. */
export const committeeMyTurn = (c: Committee, day = today()): boolean => !!c.mine && c.mine === monthOf(day) && c.got !== c.mine;

/* ---- Gas cylinder ---- */
const byDate = <T extends { d: string }>(a: T[]): T[] => [...a].sort((x, y) => x.d.localeCompare(y.d));
/* Days one cylinder lasts: the average of the last five gaps between deliveries. Needs two deliveries. */
export function cylinderDays(c: Cylinder): number | null {
  const ds = byDate(c.deliveries).map((x) => x.d).slice(-6);
  if (ds.length < 2) return null;
  const gaps = ds.slice(1).map((d, i) => daysBetween(ds[i]!, d)).filter((g) => g > 0);
  return gaps.length ? Math.round(gaps.reduce((t, g) => t + g, 0) / gaps.length) : null;
}
/* When it is expected to run out, and the day to book by (lead days before). Null until two deliveries, or while a booking waits. */
export function cylinderNext(c: Cylinder): { empty: string; bookBy: string; booked: boolean } | null {
  const last = byDate(c.deliveries).pop();
  const days = cylinderDays(c);
  if (!last || !days) return null;
  const empty = addDays(last.d, days);
  return { empty, bookBy: addDays(empty, -c.lead), booked: !!c.booked && c.booked >= last.d };
}
export const cylinderBookNow = (c: Cylinder, day = today()): boolean => { const n = cylinderNext(c); return !!n && !n.booked && n.bookBy <= day; };

/* ---- Meter readings ---- */
export type MeterUse = { from: string; to: string; units: number; perDay: number };
/* Units used between each pair of readings (a reading lower than the one before, such as a new meter, starts afresh). */
export function meterUse(m: Meter): MeterUse[] {
  const r = byDate(m.readings);
  const out: MeterUse[] = [];
  for (let i = 1; i < r.length; i++) {
    const days = daysBetween(r[i - 1]!.d, r[i]!.d), units = r[i]!.r - r[i - 1]!.r;
    if (days > 0 && units >= 0) out.push({ from: r[i - 1]!.d, to: r[i]!.d, units, perDay: units / days });
  }
  return out;
}
/* The last period used a quarter more a day than the ones before it (at least two before). */
export function meterHigh(m: Meter): number | null {
  const u = meterUse(m);
  if (u.length < 3) return null;
  const last = u[u.length - 1]!, before = u.slice(-7, -1);
  const avg = before.reduce((t, x) => t + x.perDay, 0) / before.length;
  /* only about the latest reading: after a new meter the last period is an old one */
  if (m.readings.some((r) => r.d > last.to)) return null;
  return avg > 0 && last.perDay > avg * 1.25 ? Math.round((last.perDay / avg - 1) * 100) : null;
}
/* Reading day: on or after the reading day this month, with no reading since. */
export function meterDue(m: Meter, day = today()): boolean {
  const month = monthOf(day);
  const want = `${month}-${String(Math.min(m.day, daysIn(month))).padStart(2, '0')}`;
  return want <= day && !m.readings.some((r) => r.d >= addDays(want, -3));
}

/* ---- Lent things ---- */
/* Days until it should come back (negative = late); null when it has come back or has no date. */
export const lentLeft = (l: Lent, day = today()): number | null => (!l.back && l.by ? daysBetween(day, l.by) : null);

/* ---- Function planner ---- */
export function eventTotals(e: FunctionPlan): { cost: number; paid: number; left: number } {
  const cost = e.vendors.reduce((t, v) => t + v.cost, 0), paid = e.vendors.reduce((t, v) => t + v.paid, 0);
  /* vendor by vendor, so extra paid to one does not hide what another is owed */
  return { cost, paid, left: e.vendors.reduce((t, v) => t + Math.max(0, v.cost - v.paid), 0) };
}
/* Vendors with money left to pay and a due date within a week (or past). */
export const eventDue = (e: FunctionPlan, day = today()) => e.vendors.filter((v) => v.cost > v.paid && v.due && daysBetween(day, v.due) <= 7);

/* ---- Medicine refills ---- */
/* Tablets left today, counting perDay from the day they were counted. */
/* counted in thousandths, so a dose such as 0.1 does not lose a tablet or a day */
export const medicineLeft = (m: Medicine, day = today()): number => Math.max(0, m.left * 1000 - milli(m.perDay) * Math.max(0, daysBetween(m.counted, day))) / 1000;
export const medicineDays = (m: Medicine, day = today()): number => Math.floor(Math.round(medicineLeft(m, day) * 1000) / milli(m.perDay));

/* ================= Home ================= */
function Row({ href, data, badge, icon, title, small }: { href: string; data: string; badge: string; icon: ReactNode; title: string; small: string }) {
  return <li><a className="item" href={href} {...{ [data]: '' }}><span className={'badge ' + badge}>{icon}</span><span className="text"><strong>{title}</strong><small>{small}</small></span><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>;
}

export function ToolsCard({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const day = today();
  const on = (id: string): boolean => toolOn(view.settings, id);
  const rows: ReactNode[] = [];
  if (on('register')) for (const x of live(view, 'register')) {
    const due = registerBillDue(x.data, day);
    if (due) rows.push(<Row key={x.id} href={`#/register/${x.id}?month=${due.month}`} data="data-home-register" badge="c6" icon={<Milk size={20} aria-hidden="true" />}
      title={`${x.data.name} bill for ${monthName(due.month).split(' ')[0]}: ${showMoney(due.amount, currency)}`} small="Ready to pay" />);
  }
  if (on('insurance')) for (const x of live(view, 'policy')) {
    const n = policyDue(x.data, day);
    if (n === null || n > 15) continue;
    rows.push(<Row key={x.id} href={'#/policy/' + x.id} data="data-home-policy" badge={n < 0 ? 'warn' : 'c1'} icon={<CalendarClock size={20} aria-hidden="true" />}
      title={`${x.data.name} premium ${n < 0 ? `${-n} days late` : n === 0 ? 'due today' : `in ${plural(n, 'day')}`}`} small={`${showMoney(x.data.premium, currency)} on ${showDate(x.data.due)}`} />);
  }
  if (on('wishlist')) for (const x of live(view, 'wish').filter((w) => wishReady(w.data, day)).slice(0, 2)) {
    rows.push(<Row key={x.id} href="#/wishlist" data="data-home-wish" badge="c3" icon={<Heart size={20} aria-hidden="true" />} title={`Still want ${x.data.name}?`} small={`${showMoney(x.data.price, currency)} · time to decide`} />);
  }
  if (on('staff')) for (const x of live(view, 'staff')) {
    const due = staffDue(x.data, day, currency);
    if (due) rows.push(<Row key={x.id} href={`#/staff/${x.id}?month=${due.month}`} data="data-home-staff" badge="c4" icon={<UserRound size={20} aria-hidden="true" />}
      title={`Pay ${x.data.name}: ${showMoney(due.owed, currency)}`} small={`Salary for ${monthName(due.month)}`} />);
  }
  if (on('rent')) for (const x of live(view, 'tenant')) {
    const due = rentDue(x.data, day);
    if (due.length) rows.push(<Row key={x.id} href={'#/rent/' + x.id} data="data-home-rent" badge="c2" icon={<House size={20} aria-hidden="true" />}
      title={`Rent from ${x.data.name}: ${due.length === 1 ? 'due' : plural(due.length, 'month') + ' due'}`} small={showMoney(x.data.rent * due.length, currency)} />);
  }
  if (on('warranty')) for (const x of live(view, 'warranty')) {
    const n = warrantyLeft(x.data, day);
    if (n === null || n < 0 || n > 30) continue;
    rows.push(<Row key={x.id} href={'#/warranty/' + x.id} data="data-home-warranty" badge="c5" icon={<ShieldCheck size={20} aria-hidden="true" />}
      title={`${x.data.name} warranty ends ${n === 0 ? 'today' : `in ${plural(n, 'day')}`}`} small="Get it checked while it is free" />);
  }
  if (on('vehicle')) for (const x of live(view, 'vehicle').filter((v) => serviceSoon(v.data, day))) {
    rows.push(<Row key={x.id} href={'#/vehicle/' + x.id} data="data-home-vehicle" badge="c7" icon={<Car size={20} aria-hidden="true" />} title={`${x.data.name}: service due soon`} small="See the vehicle log" />);
  }
  if (on('pocket')) for (const x of live(view, 'pocket').filter((p) => pocketDue(p.data, day))) {
    rows.push(<Row key={x.id} href={'#/pocket/' + x.id} data="data-home-pocket" badge="c8" icon={<Baby size={20} aria-hidden="true" />} title={`${x.data.name}'s pocket money day`} small={showMoney(x.data.allowance, currency)} />);
  }
  if (on('committee')) for (const x of live(view, 'committee')) {
    if (committeeMyTurn(x.data, day)) rows.push(<Row key={x.id + 't'} href={'#/committee/' + x.id} data="data-home-committee-turn" badge="c3" icon={<Users size={20} aria-hidden="true" />}
      title={`Your turn for the ${x.data.name} pot`} small={showMoney(committeePot(x.data), currency)} />);
    if (committeeDue(x.data, day)) rows.push(<Row key={x.id} href={'#/committee/' + x.id} data="data-home-committee" badge="c3" icon={<Users size={20} aria-hidden="true" />}
      title={`${x.data.name}: pay this month's share`} small={showMoney(x.data.share, currency)} />);
  }
  if (on('gas')) for (const x of live(view, 'cylinder').filter((c) => cylinderBookNow(c.data, day))) {
    rows.push(<Row key={x.id} href={'#/gas/' + x.id} data="data-home-gas" badge="warn" icon={<Flame size={20} aria-hidden="true" />}
      title={`Book ${x.data.name}`} small={`Expected to run out around ${showDate(cylinderNext(x.data)!.empty)}`} />);
  }
  if (on('meter')) for (const x of live(view, 'meter').filter((m) => meterDue(m.data, day))) {
    rows.push(<Row key={x.id} href={'#/meter/' + x.id} data="data-home-meter" badge="c6" icon={<Gauge size={20} aria-hidden="true" />} title={`Read the ${x.data.name.toLowerCase()} meter`} small="Reading day" />);
  }
  if (on('lent')) for (const x of live(view, 'lent')) {
    const n = lentLeft(x.data, day);
    if (n === null || n > 2) continue;
    const late = n < 0 ? `${plural(-n, 'day')} late` : n === 0 ? 'due today' : `due in ${plural(n, 'day')}`;
    rows.push(<Row key={x.id} href={'#/lent/' + x.id} data="data-home-lent" badge={n < 0 ? 'warn' : 'c2'} icon={<Handshake size={20} aria-hidden="true" />}
      title={x.data.dir === 'lent' ? `${x.data.thing} with ${x.data.person}` : `Return ${x.data.thing} to ${x.data.person}`} small={late} />);
  }
  if (on('event')) for (const x of live(view, 'event')) {
    const due = eventDue(x.data, day);
    if (due.length) rows.push(<Row key={x.id} href={'#/event/' + x.id} data="data-home-event" badge="c8" icon={<PartyPopper size={20} aria-hidden="true" />}
      title={`${x.data.name}: pay ${due.length === 1 ? due[0]!.name : plural(due.length, 'vendor')}`} small={showMoney(due.reduce((t, v) => t + v.cost - v.paid, 0), currency) + ' due'} />);
  }
  if (on('medicine')) for (const x of live(view, 'medicine').filter((m) => medicineDays(m.data, day) <= m.data.warn)) {
    const n = medicineDays(x.data, day);
    rows.push(<Row key={x.id} href={'#/medicine/' + x.id} data="data-home-medicine" badge={n <= 2 ? 'warn' : 'c1'} icon={<Pill size={20} aria-hidden="true" />}
      title={`Buy ${x.data.name}${x.data.forWho ? ' for ' + x.data.forWho : ''}`} small={n <= 0 ? 'Finished' : `${plural(n, 'day')} left`} />);
  }
  if (!rows.length) return null;
  return <section aria-labelledby="h-mytools" data-tools-card><h2 id="h-mytools"><Banknote className="hi" aria-hidden="true" />My tools</h2><ul className="plain">{rows}</ul></section>;
}

/* For the helper: one line per item, the same calm card as everything else (the helper shows each key at most once a day). */
export function toolNotices(view: Overview): { key: string; text: string; go: [string, string] }[] {
  const { currency } = view.settings;
  const on = (id: string): boolean => toolOn(view.settings, id);
  const out: { key: string; text: string; go: [string, string] }[] = [];
  const day = today();
  if (on('insurance')) {
    const p = live(view, 'policy').map((x) => ({ x, n: policyDue(x.data, day) })).filter((y) => y.n !== null && y.n <= 7).sort((a, b) => a.n! - b.n!)[0];
    if (p) out.push({ key: 'premium:' + p.x.id + p.x.data.due, text: `${p.x.data.name}: ${showMoney(p.x.data.premium, currency)} premium ${p.n! < 0 ? 'is late' : p.n === 0 ? 'is due today' : `is due in ${plural(p.n!, 'day')}`}. A lapsed policy can lose its cover.`, go: ['#/policy/' + p.x.id, 'Open the policy'] });
  }
  if (on('wishlist')) {
    const w = live(view, 'wish').find((x) => wishReady(x.data, day));
    if (w) out.push({ key: 'wish:' + w.id, text: `You added ${w.data.name} (${showMoney(w.data.price, currency)}) to your wishlist. Do you still want it?`, go: ['#/wishlist', 'Decide now'] });
  }
  if (on('register')) for (const x of live(view, 'register')) {
    const due = registerBillDue(x.data, day);
    if (due) { out.push({ key: 'regbill:' + x.id + due.month, text: `The ${x.data.name.toLowerCase()} bill for ${monthName(due.month).split(' ')[0]} is ready: ${showMoney(due.amount, currency)}.`, go: [`#/register/${x.id}?month=${due.month}`, 'See the bill'] }); break; }
  }
  if (on('staff')) for (const x of live(view, 'staff')) {
    const due = staffDue(x.data, day, currency);
    if (due) { out.push({ key: 'staff:' + x.id + due.month, text: `${x.data.name}'s salary for ${monthName(due.month).split(' ')[0]} is due: ${showMoney(due.owed, currency)}.`, go: [`#/staff/${x.id}?month=${due.month}`, 'Open'] }); break; }
  }
  if (on('rent')) for (const x of live(view, 'tenant')) {
    const due = rentDue(x.data, day);
    if (due.length) { out.push({ key: 'rent:' + x.id + due[due.length - 1], text: `Rent from ${x.data.name} for ${monthName(due[due.length - 1]!).split(' ')[0]} is not marked as received yet.`, go: ['#/rent/' + x.id, 'Open'] }); break; }
  }
  if (on('warranty')) {
    const w = live(view, 'warranty').map((x) => ({ x, n: warrantyLeft(x.data, day) })).filter((y) => y.n !== null && y.n >= 0 && y.n <= 7).sort((a, b) => a.n! - b.n!)[0];
    if (w) out.push({ key: 'warranty:' + w.x.id, text: `The warranty on ${w.x.data.name} ends ${w.n === 0 ? 'today' : `in ${plural(w.n!, 'day')}`}. Any problem with it? Get it checked while it is free.`, go: ['#/warranty/' + w.x.id, 'Open'] });
  }
  if (on('vehicle')) {
    const v = live(view, 'vehicle').find((x) => serviceSoon(x.data, day));
    if (v) out.push({ key: 'service:' + v.id + v.data.logs.length, text: `${v.data.name} is due for a service soon.`, go: ['#/vehicle/' + v.id, 'Open'] });
  }
  if (on('medicine')) {
    const m = live(view, 'medicine').find((x) => medicineDays(x.data, day) <= Math.min(3, x.data.warn));
    if (m) out.push({ key: 'medicine:' + m.id + m.data.counted, text: `${m.data.name}${m.data.forWho ? ' for ' + m.data.forWho : ''} is running out. Buy it before it finishes.`, go: ['#/medicine/' + m.id, 'Open'] });
  }
  if (on('gas')) {
    const c = live(view, 'cylinder').find((x) => cylinderBookNow(x.data, day));
    if (c) out.push({ key: 'gas:' + c.id + cylinderNext(c.data)!.empty, text: `Time to book ${c.data.name}. It usually runs out around ${showDate(cylinderNext(c.data)!.empty)}.`, go: ['#/gas/' + c.id, 'Open'] });
  }
  if (on('committee')) {
    const c = live(view, 'committee').find((x) => committeeMyTurn(x.data, day));
    if (c) out.push({ key: 'bcturn:' + c.id + c.data.mine, text: `This month is your turn for the ${c.data.name} pot: ${showMoney(committeePot(c.data), currency)}.`, go: ['#/committee/' + c.id, 'Open'] });
  }
  if (on('meter')) {
    const m = live(view, 'meter').map((x) => ({ x, p: meterHigh(x.data) })).find((y) => y.p !== null);
    if (m) out.push({ key: 'meterhigh:' + m.x.id + m.x.data.readings.length, text: `${m.x.data.name} use went up by ${m.p}% a day since the last reading. A tap or appliance may need a look.`, go: ['#/meter/' + m.x.id, 'Open'] });
  }
  return out;
}

/* ================= Shared by the tool screens ================= */
export function Off({ view, id, name }: { view: Overview; id: string; name: string }) {
  return toolOn(view.settings, id) ? null : <p className="notice" data-tool-off={id}>{name} is turned off, so it is not in More or on Home. What you saved is kept. <a href="#/settings/tools">Turn it on</a></p>;
}
export function Empty({ icon, title, text, to, button }: { icon: ReactNode; title: string; text: string; to: string; button: string }) {
  return <div className="empty note-empty">{icon}<p><strong>{title}</strong></p><p>{text}</p><a className="button main" href={to}><Plus size={18} aria-hidden="true" /> {button}</a></div>;
}

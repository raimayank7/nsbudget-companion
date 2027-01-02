/* Odd-charge alerts (work list E3, 9 Dec 2026): one list of things worth a second look in the last 30 days, built from the same
   checks Gullu uses for his gentle words. Nothing is changed by itself: each alert only opens the entry or the report.
   - twice: two spends on one day with the same amount and the same shop (or category)
   - big: a spend about 3 times the usual one for its category
   - high: a category this week at least double its usual week
   - new: a charge that looks like a new subscription (seen 2 or 3 times at a steady gap, first time within 100 days)
   Pure; amounts in paise. */
import { bigOne, twins, unusual, type Seen } from './notice';
import { findSubs, type Past, type Tracked } from './subs';

export type Alert = { key: string; kind: 'twice' | 'big' | 'high' | 'new'; date: string; title: string; text: string; entry?: string; account?: string; amount: number };

export function alertsOf(list: (Seen & Past)[], today: string, name: (id: string) => string, money: (n: number) => string,
  isExpense: (id: string) => boolean, isMoney: (id: string) => boolean, add: (d: string, n: number) => string, tracked: Tracked[] = []): Alert[] {
  const out: Alert[] = [];
  const from = add(today, -29);
  const recent = list.filter((e) => e.date >= from && e.date <= today);
  /* paid twice: every day of the last 30, once per pair */
  const days = [...new Set(recent.map((e) => e.date))];
  for (const d of days) {
    let rest = recent.filter((e) => e.date === d);
    for (let k = 0; k < 5; k++) {
      const t = twins(rest, isExpense);
      if (!t) break;
      out.push({ key: `twice:${t.a.id}:${t.b.id}`, kind: 'twice', date: d, title: 'Added twice?', text: `Two spends of ${money(t.amount)}${t.b.payee ? ' at ' + t.b.payee : ''} on the same day. If one was a mistake, move it to Trash.`, entry: t.b.id, amount: t.amount });
      rest = rest.filter((e) => e.id !== t.b.id && e.id !== t.a.id);
    }
  }
  /* much bigger than usual: each spend of the last 30 days against the 90 days before it */
  for (const e of recent) {
    const before = list.filter((x) => x.date < e.date && x.date >= add(e.date, -90));
    const b = bigOne(e, before, isExpense);
    if (b) out.push({ key: `big:${e.id}`, kind: 'big', date: e.date, title: 'Much bigger than usual', text: `${money(b.amount)} on ${name(b.account)}${e.payee ? ' (' + e.payee + ')' : ''}. A usual one is about ${money(b.usual)}.`, entry: e.id, account: b.account, amount: b.amount });
  }
  /* this week, against the 4 weeks before */
  const u = unusual(list, today, isExpense, add);
  /* the key names the week (its Monday), so "Looks fine" holds for the week and not only till midnight */
  const monday = add(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7));
  if (u) out.push({ key: `high:${u.account}:${monday}`, kind: 'high', date: today, title: `${name(u.account)} is high this week`, text: `${money(u.now)} in the last 7 days. A usual week is about ${money(u.usual)}.`, account: u.account, amount: u.now });
  /* new subscriptions */
  for (const s of findSubs(list, isExpense, isMoney, today, tracked)) {
    if (s.times > 3 || s.first < add(today, -100) || s.last < from) continue;
    const who = s.name || name(s.category);
    out.push({ key: `new:${s.key}`, kind: 'new', date: s.last, title: 'A new repeat charge?', text: `${who}: ${money(s.amount)} every ${s.every}, ${s.times} times since ${s.first}. About ${money(s.perYear)} a year. If you did not sign up for it, check with the bank or app.`, entry: s.lastId, account: s.category, amount: s.amount });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

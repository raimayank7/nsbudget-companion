/* Settle up with friends (work list E7, 9 Dec 2026): split bills put each friend's share in an "owed to you" account, and money
   borrowed sits in an "you owe" account. For each person both are added up into one figure, and a message with a UPI link can
   be sent to ask for it. Pure; amounts in paise. */
import { upiLink } from './upi';

export type Side = { id: string; name: string; type: 'lent' | 'borrowed'; left: number };
export type Person = { key: string; name: string; theyOwe: number; youOwe: number; net: number; accounts: string[] };

/* "Ravi", "ravi " and "Ravi (borrowed)" are the same person */
export const personKey = (name: string): string => name.toLowerCase().replace(/\((lent|borrowed|loan|owes me|i owe)\)/g, '').replace(/[^a-z0-9ऀ-ൿ]+/g, '');

export function settleUp(sides: Side[]): Person[] {
  const by = new Map<string, Person>();
  for (const s of sides) {
    if (!s.left) continue;
    const key = personKey(s.name) || s.id;
    const p = by.get(key) ?? { key, name: s.name.replace(/\s*\((lent|borrowed|loan|owes me|i owe)\)\s*/i, '').trim(), theyOwe: 0, youOwe: 0, net: 0, accounts: [] };
    if (s.type === 'lent') p.theyOwe += s.left;
    else p.youOwe += s.left;
    p.accounts.push(s.id);
    p.net = p.theyOwe - p.youOwe;
    by.set(key, p);
  }
  return [...by.values()].filter((p) => p.net !== 0).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}

/* The message to ask for the money, with a UPI link when the person's own UPI ID is saved. */
export function askText(p: Person, me: { name: string; upi: string } | null, money: (n: number) => string): string {
  const lines = [`Hi ${p.name}, a gentle reminder: ${money(p.net)} is pending for our shared bills.`];
  if (p.youOwe) lines.push(`(${money(p.theyOwe)} your share, less ${money(p.youOwe)} I owe you.)`);
  if (me?.upi) lines.push(`You can pay by UPI to ${me.upi}: ${upiLink({ upi: me.upi, name: me.name, amount: p.net, note: 'Shared bills' })}`);
  lines.push('Thank you!');
  return lines.join('\n');
}

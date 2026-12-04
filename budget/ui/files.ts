/* Calendar files, spreadsheet files and the calendar grid. */
import { dayOfWeek } from '../core/period';
import { addDays, addMonths, type Thread } from '../core/extras';
import { plainMoney } from '../core/money';

/* ---- Calendar file ---- */

const clean = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/* Lines in calendar files can have up to 75 bytes. Longer lines continue after a space. */
export function fold(line: string): string {
  const enc = new TextEncoder();
  let out = '';
  let size = 0;
  for (const c of line) {
    const n = enc.encode(c).length;
    if (size + n > 74) {
      out += '\r\n ';
      size = 1;
    }
    out += c;
    size += n;
  }
  return out;
}

/* Every date is listed separately, so a bill due on the 31st is right in every month. Amounts are left out for privacy. */
export function calendarFile(bills: { id: string; name: string; dates: string[] }[], now = new Date()): string {
  const day = (d: string): string => d.replace(/-/g, '');
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nivesh Sahayak//NSBudget//EN', 'CALSCALE:GREGORIAN'];
  for (const b of bills) {
    for (const d of b.dates) {
      lines.push('BEGIN:VEVENT', `UID:${b.id}-${day(d)}@nsbudget`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day(d)}`, `DTEND;VALUE=DATE:${day(addDays(d, 1))}`, `SUMMARY:${clean(b.name)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

const csv = (v: string): string => (/^[=+\-@\t\r]/.test(v) ? `"'${v.replace(/"/g, '""')}"` : /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/* Text that looks like a formula gets a ' in front, so a spreadsheet does not run it. */
export function threadCsv(t: Thread, currency: string, what: (r: Thread['rows'][number]) => string): string {
  const money = (n: number): string => plainMoney(n, currency);
  const rows = t.rows.map((r) => [r.date, csv(what(r)), money(r.more), money(r.paid), money(r.off), money(r.cost), r.past ? '' : money(r.left), csv(r.entry?.note ?? r.past?.data.note ?? '')]);
  return '﻿' + [['Date', 'Details', 'Added', 'Paid', 'Off the balance', 'Interest and fees', 'Balance left', 'Note'], ...rows].map((r) => r.join(',')).join('\r\n') + '\r\n' + CREDIT_CSV;
}

/* the last line of every statement CSV NSBudget makes (owner 4 Dec 2026: statements carry the credit) */
const CREDIT_CSV = '\r\nMade with NSBudget,Designed & Developed by: Nivesh Sahayak,https://www.niveshsahayak.in/\r\n';

/* Every day shown in the month, starting on a Monday. Days from other months are empty. */
export function gridOf(month: string, week = 1): (string | null)[] {
  const first = month + '-01';
  const gap = dayOfWeek(first, week);
  const out: (string | null)[] = Array<null>(gap).fill(null);
  const next = addMonths(first, 1);
  for (let d = first; d < next; d = addDays(d, 1)) out.push(d);
  while (out.length % 7) out.push(null);
  return out;
}

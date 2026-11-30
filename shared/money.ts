/* Money is always a whole number of paise. Text is turned into paise without using decimal sums. */
import { MAX_PAISE } from './protocol';

export function readPaise(text: string): number | null {
  const m = /^(\d{1,14})(?:\.(\d{1,2}))?$/.exec(text.trim().replace(/^₹\s*/, '').replace(/,/g, ''));
  if (!m) return null;
  const n = Number(m[1] + (m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(n) && n > 0 && n <= MAX_PAISE ? n : null;
}

const whole = new Intl.NumberFormat('en-IN');
export function showPaise(paise: number): string {
  const n = Math.abs(paise);
  return (paise < 0 ? '-₹' : '₹') + whole.format(Math.floor(n / 100)) + '.' + String(n % 100).padStart(2, '0');
}

export const plainPaise = (paise: number): string => Math.floor(paise / 100) + '.' + String(paise % 100).padStart(2, '0');

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const showDate = (d: string): string => d.split('-').reverse().join('-');

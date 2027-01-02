/* Turns typed text into whole smallest units, and back, without decimal sums. */
import { MAX_AMOUNT } from './model';

const places = new Map<string, number>();
export function decimals(currency: string): number {
  let n = places.get(currency);
  if (n === undefined) {
    n = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
    places.set(currency, n);
  }
  return n;
}

/* The budget's own currency, set each time the budget is read (read.ts), for the UPI link, which pays only rupees. */
let budget = 'INR';
export const setCurrency = (currency: string): void => void (budget = currency);
export const budgetCurrency = (): string => budget;

/* An amount read from text (150.5) in the budget's smallest unit: not every currency has two decimals. */
export const toUnits = (amount: number): number => Math.round(amount * 10 ** decimals(budget));

/* Returns null if the text is not a clear amount. Commas are allowed only between digits. */
export function readMoney(text: string, currency: string, allowZero = false): number | null {
  const d = decimals(currency);
  const t = text.trim().replace(/^(₹|Rs\.?)\s*/i, '');
  if (!/^\d[\d,]*(\.\d+)?$/.test(t) || /,,|,(\.|$)/.test(t)) return null;
  const [whole = '', part = ''] = t.replace(/,/g, '').split('.');
  if (part.length > d || whole.length > 15) return null;
  const n = Number(whole + part.padEnd(d, '0'));
  return Number.isSafeInteger(n) && n <= MAX_AMOUNT && (n > 0 || allowZero) ? n : null;
}

const formats = new Map<string, Intl.NumberFormat>();
const group = (currency: string): Intl.NumberFormat => {
  let f = formats.get(currency);
  if (!f) formats.set(currency, (f = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en', { maximumFractionDigits: 0 })));
  return f;
};

const signs = new Map<string, string>();
export function symbol(currency: string): string {
  let s = signs.get(currency);
  if (s === undefined) {
    s = new Intl.NumberFormat('en-IN', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;
    if (/[A-Za-z]$/.test(s)) s += ' ';
    signs.set(currency, s);
  }
  return s;
}

function split(n: number, currency: string): [bigint, string] {
  const d = decimals(currency);
  const size = 10n ** BigInt(d);
  const v = BigInt(Math.abs(n));
  return [v / size, d ? '.' + (v % size).toString().padStart(d, '0') : ''];
}

/* Hides amounts on the screen. Amount boxes and files always use the real numbers. */
let hide = false;
export const hidden = (): boolean => hide;
export function setHidden(on: boolean): void {
  hide = on;
}

export function showMoney(n: number, currency: string): string {
  if (hide) return symbol(currency) + '••••';
  const [whole, part] = split(n, currency);
  return (n < 0 ? '-' : '') + symbol(currency) + group(currency).format(whole) + part;
}

/* For putting an amount back into a text box. */
export function plainMoney(n: number, currency: string): string {
  const [whole, part] = split(n, currency);
  return (n < 0 ? '-' : '') + whole + part;
}

export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const showDate = (d: string): string => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

/* A small calculator. It keeps exact fractions and rounds only the final answer. */
import { MAX_AMOUNT } from './model';
import { decimals, plainMoney } from './money';

type Part = [bigint, bigint];

export const isSum = (text: string): boolean => /[+\-−×÷*/xX]/.test(text.trim().replace(/^[-−]/, ''));

/* Returns the amount in its smallest unit, or null if the sum is not clear. × and ÷ are done before + and −. */
export function workOut(text: string, currency: string): number | null {
  const t = text.replace(/[₹\s]/g, '').replace(/(\d),(?=\d)/g, '$1').replace(/−/g, '-').replace(/[×xX]/g, '*').replace(/÷/g, '/');
  if (t.length > 60 || !/^\d+(\.\d{1,6})?([+\-*/]\d+(\.\d{1,6})?)*$/.test(t)) return null;
  const numbers = t.split(/[+\-*/]/).map((n): Part => {
    const [whole = '0', part = ''] = n.split('.');
    return [BigInt(whole + part), 10n ** BigInt(part.length)];
  });
  const signs = t.replace(/[\d.]/g, '');
  const sums: Part[] = [numbers[0]!];
  for (let i = 0; i < signs.length; i++) {
    const [a, b] = numbers[i + 1]!;
    const last = sums.at(-1)!;
    if (signs[i] === '*') sums[sums.length - 1] = [last[0] * a, last[1] * b];
    else if (signs[i] === '/') {
      if (!a) return null;
      sums[sums.length - 1] = [last[0] * b, last[1] * a];
    } else sums.push([signs[i] === '-' ? 0n - a : a, b]);
  }
  const [top, bottom] = sums.reduce(([a, b], [c, d]): Part => [a * d + c * b, b * d]);
  if (top < 0n) return null;
  const size = top * 10n ** BigInt(decimals(currency));
  const answer = (size * 2n + bottom) / (bottom * 2n);
  return answer <= BigInt(MAX_AMOUNT) ? Number(answer) : null;
}

/* The answer as text for an amount box, or null. */
export function sumText(text: string, currency: string): string | null {
  const n = workOut(text, currency);
  return n === null ? null : plainMoney(n, currency);
}

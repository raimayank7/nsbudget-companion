/* The person's own month and week.

   A month can start on another day, such as payday. It is named after the calendar month that has most of its days.
   If months start on the 5th, December is from 5 December to 4 January. If they start on the 25th, it is from 25 November to 24 December. */
import { addDays, addMonths } from './extras';

export const LAST_START = 28;
let monthStart = 1;
/* 0 is Sunday and 1 is Monday. */
let weekStart = 1;

/* Called each time the budget is read, so every screen uses its choices. */
export function setStarts(s: { monthStart?: number; weekStart?: number }): void {
  monthStart = s.monthStart ?? 1;
  weekStart = s.weekStart ?? 1;
}
export const getWeekStart = (): number => weekStart;
export const getMonthStart = (): number => monthStart;

export function periodOf(date: string, start = monthStart): string {
  const month = date.slice(0, 7);
  const late = Number(date.slice(8)) >= start;
  const move = start > 15 ? Number(late) : late ? 0 : -1;
  return move ? addMonths(month + '-01', move).slice(0, 7) : month;
}

/* The first and last day of a month. */
export function periodRange(month: string, start = monthStart): [string, string] {
  const first = month + '-01';
  if (start <= 1) return [first, addDays(addMonths(first, 1), -1)];
  const day = (n: number): string => String(n).padStart(2, '0');
  const from = start > 15 ? addMonths(first, -1) : first;
  return [from.slice(0, 8) + day(start), addMonths(from, 1).slice(0, 8) + day(start - 1)];
}

/* How many days after the start of the week a date is. */
export const dayOfWeek = (date: string, start = weekStart): number => (new Date(date + 'T12:00:00Z').getUTCDay() - start + 7) % 7;

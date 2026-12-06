/* A gentle streak (owner 6 Dec 2026): the days in a row you recorded something in NSBudget. Kind on purpose:
   - a day without entries uses a rest day (2 a month) instead of ending the streak;
   - today is not counted as missed until it is over;
   - entries NSBudget added by itself (tagged auto) do not count.
   No points, no leaderboard; everything is worked out on the device. Pure, so it can be tested. */
import { addDays } from './extras';

export const REST_DAYS = 2;
export type Day = { date: string; state: 'done' | 'rest' | 'missed' | 'today' };
/* since: the first day of the current run (a milestone is celebrated once per run) */
export type Streak = { current: number; best: number; restLeft: number; total: number; days: Day[]; since: string };

export function streakOf(dates: Iterable<string>, today: string, rest = REST_DAYS): Streak {
  const done = new Set(dates);
  const sorted = [...done].filter((d) => d <= today).sort();
  const states = new Map<string, Day['state']>();
  let run = 0, best = 0, since = '';
  const used = new Map<string, number>();
  if (sorted.length) {
    for (let d = sorted[0]!; d <= today; d = addDays(d, 1)) {
      if (done.has(d)) { if (!run) since = d; run++; best = Math.max(best, run); states.set(d, 'done'); continue; }
      if (d === today) { states.set(d, 'today'); continue; }
      const month = d.slice(0, 7);
      if (run > 0 && (used.get(month) ?? 0) < rest) { used.set(month, (used.get(month) ?? 0) + 1); states.set(d, 'rest'); continue; }
      run = 0;
      states.set(d, 'missed');
    }
  }
  /* the last 35 days, oldest first, for the little calendar */
  const days: Day[] = [];
  for (let i = 34; i >= 0; i--) { const d = addDays(today, -i); days.push({ date: d, state: states.get(d) ?? (d === today ? 'today' : 'missed') }); }
  return { since: run ? since : '', current: run, best, restLeft: Math.max(0, rest - (used.get(today.slice(0, 7)) ?? 0)), total: sorted.length, days };
}

/* Gullu says something at these streak lengths. */
export const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];

/* Badges: earned once, kept. cheered = the goals and challenges NSBudget has already celebrated (Friendly.tsx). */
export type Badge = { id: string; name: string; text: string; got: boolean };
export function badgesOf(s: Streak, monthsTracked: number, cheered: string[]): Badge[] {
  return [
    { id: 'first', name: 'First step', text: 'Recorded your first day.', got: s.total >= 1 },
    { id: 'week', name: 'One week', text: '7 days in a row.', got: s.best >= 7 },
    { id: 'month', name: 'One month', text: '30 days in a row.', got: s.best >= 30 },
    { id: 'hundred', name: 'Hundred days', text: 'Recorded on 100 different days.', got: s.total >= 100 },
    { id: 'tracked', name: 'Full month', text: 'Recorded on at least 20 days of a month.', got: monthsTracked >= 1 },
    { id: 'goal', name: 'Goal reached', text: 'Saved up for a goal.', got: cheered.some((k) => k.startsWith('goal:')) },
    { id: 'challenge', name: 'Challenge done', text: 'Finished a savings challenge.', got: cheered.some((k) => k.startsWith('challenge:')) },
    { id: 'year', name: 'A whole year', text: '365 days in a row.', got: s.best >= 365 },
  ];
}

/* Months (before this one) with entries on at least 20 of their days. */
export function monthsTracked(dates: Iterable<string>, today: string): number {
  const by = new Map<string, number>();
  for (const d of new Set(dates)) if (d.slice(0, 7) < today.slice(0, 7)) by.set(d.slice(0, 7), (by.get(d.slice(0, 7)) ?? 0) + 1);
  return [...by.values()].filter((n) => n >= 20).length;
}

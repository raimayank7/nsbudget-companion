export type Mood = 'wave' | 'happy' | 'think' | 'cheer' | 'worry' | 'sleep';
/* What Gullu says (6 Dec 2026): pure, so it can be tested. Buddy.tsx shows it. */
export function greeting(hour = new Date().getHours()): { text: string; time: 'morning' | 'day' | 'evening' | 'night' } {
  if (hour < 5) return { text: 'Good night', time: 'night' };
  if (hour < 12) return { text: 'Good morning', time: 'morning' };
  if (hour < 17) return { text: 'Good afternoon', time: 'day' };
  if (hour < 21) return { text: 'Good evening', time: 'evening' };
  return { text: 'Good night', time: 'night' };
}

export type Say = { key: string; mood: Mood; text: string; go?: [string, string]; ask?: [string, string][] };


export const TIPS: string[] = [
  'Long-press the NSBudget icon to add spending without opening the app first.',
  'Share a bank SMS to NSBudget and the entry fills itself in.',
  'On a new entry, press Say it and say "200 on tea, cash".',
  'Mark who spent it under More details, then Reports shows each family member.',
  'Open any entry and press Make this recurring to repeat it every month.',
  'Keep a photo of your insurance or PUC in Planning, and I will remind you before it runs out.',
  'Press the eye on Home to hide the amounts when others are around.',
  'Swipe the month on Home left or right to see another month.',
  'A SIP can go up by itself every year: add a top-up in Recurring entries.',
  'Save a backup after a big change. A backup file is the only way to move your budget.',
  'Getting paid? Long-press the NSBudget icon and choose Receive money to show your UPI QR.',
  'Keep your account number, IFSC and UPI ID on the account, and share them with one tap.',
  'Hold me down to open Tell me straight away.',
];

/* What Gullu would say now, most useful first. Pure, so it can be tested. */
export function suggestions(d: { hour: number; first: boolean; todayCount: number; late: number; backup: string; note?: { text: string; to: string }; over: string[]; recurring: number; incomes: number; budgets: number; entries: number; notices?: Say[]; name?: string; helper?: string; hello?: string;
  /* Batch 1 (owner 8 Dec 2026: "more helpful"): payday, a few days away, near a limit, the last days of the month, Sunday's week */
  payday?: boolean; away?: number; near?: string[]; daysLeft?: number; weekDay?: number; week?: string }): Say[] {
  const out: Say[] = [];
  const g = greeting(d.hour);
  if (d.late) out.push({ key: 'late', mood: 'worry', text: `${d.late === 1 ? 'A bill date has' : `${d.late} bill dates have`} passed. Shall we mark ${d.late === 1 ? 'it' : 'them'}?`, go: ['#/bills', 'Open bills'] });
  /* what Gullu noticed (notice.ts): a double entry, a bill due soon, a category far above usual */
  out.push(...(d.notices ?? []));
  if (d.over.length) out.push({ key: 'over:' + d.over.join(), mood: 'worry', text: `${d.over[0]} is over its limit this month. Maybe go easy on it for a few days?`, go: ['#/planning', 'See the rule'] });
  if (d.near?.length && !d.over.length) out.push({ key: 'near:' + d.near.join(), mood: 'think', text: `${d.near[0]} has used most of its limit for this month. Want to see what is left?`, go: ['#/planning', 'See limits'] });
  if (d.payday && d.first) out.push({ key: 'payday', mood: 'cheer', text: `Payday! Shall we put some into savings first, before it gets spent?`, ask: [['#/new?tab=move', 'Move to savings'], ['', 'Later']] });
  if (d.away && d.away >= 3 && d.entries && d.first) out.push({ key: 'away', mood: 'wave', text: `Welcome back${d.name ? ', ' + d.name : ''}! It has been ${d.away} days. Anything spent in between? Add it with the date it happened.`, ask: [['#/new', 'Add it'], ['', 'Nothing']] });
  if (d.daysLeft !== undefined && d.daysLeft <= 2 && d.entries >= 10) out.push({ key: 'monthend', mood: 'think', text: d.daysLeft === 0 ? 'Last day of the month! Want to see how it went?' : `${d.daysLeft === 1 ? 'One day' : `${d.daysLeft} days`} left this month. Want a quick look at how it went?`, go: ['#/summary', 'Month summary'] });
  if (d.weekDay === 0 && d.week && d.first) out.push({ key: 'week', mood: 'happy', text: `Sunday check-in: you spent ${d.week} in the last 7 days. Want to see where it went?`, go: ['#/reports', 'See the week'] });
  if (d.backup) out.push({ key: 'backup', mood: 'think', text: `${d.backup} Shall we save a backup now?`, go: ['#/backup', 'Save a backup'] });
  if (d.note) out.push({ key: 'note', mood: 'think', text: d.note.text, go: [d.note.to, 'Open it'] });
  if (d.first && g.time !== 'night' && !d.todayCount && d.entries) out.push({ key: 'today', mood: g.time === 'morning' ? 'wave' : 'happy', text: `${g.text}${d.name ? ', ' + d.name : ''}! Did you spend anything today?`, ask: [['#/new', 'Yes, add it'], ['', 'Not yet']] });
  if (d.incomes >= 2 && !d.recurring) out.push({ key: 'recur', mood: 'think', text: 'Is your salary or rent the same every month? I can add it by itself on its date.', go: ['#/recurring', 'Set it up'] });
  if (d.entries >= 20 && !d.budgets) out.push({ key: 'budget', mood: 'think', text: 'Want a monthly limit for spending? I will tell you when it gets close.', go: ['#/budgets', 'Add a budget'] });
  if (!d.entries) out.push({ key: 'start', mood: 'wave', text: `${d.hello ?? 'Hello'}${d.name ? ' ' + d.name : ''}, I am ${d.helper ?? 'Gullu'}! Add your first spending or income, and I will keep an eye on it with you.`, go: ['#/new', 'Add an entry'] });
  return out;
}


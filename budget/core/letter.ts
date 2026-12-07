/* The monthly money letter (work list, 7 Dec 2026): in the first days of a month, Gullu or Nidhi writes a short letter about the
   month before, from the figures of the month summary. Only facts the budget holds; warm, short, and never advice to buy or invest.
   Pure, so it can be tested. Amounts in paise; money() turns them into text. */
export type LetterFacts = {
  month: string; helper: string; name: string;
  income: number; spending: number; lastSpending: number;
  top: { name: string; n: number; last: number } | null;
  biggest: { what: string; n: number } | null;
  days: number; budgetsOver: string[]; budgets: number;
  money: (n: number) => string;
};

export function letterOf(f: LetterFacts): { hello: string; lines: string[]; bye: string } {
  const m = f.money;
  const saved = f.income - f.spending;
  const lines: string[] = [];
  if (!f.income && !f.spending) {
    return { hello: `Dear ${f.name || 'friend'},`, lines: [`Nothing was written down in ${f.month}. That is fine. This month, add your spending as it happens and I will tell you the story next month.`], bye: `With you,\n${f.helper}` };
  }
  if (f.income) lines.push(saved >= 0
    ? `In ${f.month} you earned ${m(f.income)} and spent ${m(f.spending)}, so ${m(saved)} stayed with you (${Math.round((saved / f.income) * 100)}% of what came in).${saved / f.income >= 0.2 ? ' That is a good month.' : ''}`
    : `In ${f.month} you spent ${m(f.spending)}, which is ${m(-saved)} more than the ${m(f.income)} that came in.`);
  else lines.push(`In ${f.month} you spent ${m(f.spending)}.`);
  if (f.lastSpending) {
    const ch = Math.round(((f.spending - f.lastSpending) / f.lastSpending) * 100);
    if (Math.abs(ch) >= 5) lines.push(ch < 0 ? `You spent ${-ch}% less than the month before. Well done.` : `You spent ${ch}% more than the month before.`);
    else lines.push('Your spending was about the same as the month before.');
  }
  if (f.top) {
    const up = f.top.last ? Math.round(((f.top.n - f.top.last) / f.top.last) * 100) : 0;
    lines.push(`Most of it went on ${f.top.name}: ${m(f.top.n)}${f.top.last && Math.abs(up) >= 10 ? ` (${up > 0 ? 'up' : 'down'} ${Math.abs(up)}% on the month before)` : ''}.`);
  }
  if (f.biggest && f.biggest.n > 0) lines.push(`The biggest single spend was ${f.biggest.what} for ${m(f.biggest.n)}.`);
  if (f.budgetsOver.length) lines.push(`${f.budgetsOver.length === 1 ? f.budgetsOver[0] + ' went' : f.budgetsOver.slice(0, -1).join(', ') + ' and ' + f.budgetsOver[f.budgetsOver.length - 1] + ' went'} over budget. A small limit there this month may help.`);
  else if (f.budgets) lines.push('Every budget stayed within its limit.');
  else if (f.top) lines.push(`Setting a monthly budget for ${f.top.name} could help you see it coming next time.`);
  if (f.days >= 20) lines.push(`You wrote things down on ${f.days} days. That is what makes these numbers true.`);
  return { hello: `Dear ${f.name || 'friend'},`, lines, bye: `See you next month,\n${f.helper}` };
}

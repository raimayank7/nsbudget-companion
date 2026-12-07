/* Gullu's monthly report card (owner 7 Dec 2026): a grade, one thing that went well, one friendly tip. Worked out only from the
   month's own numbers on the device; never advice on investments. Pure, so it can be tested. Amounts in paise. */
export type Card = { grade: 'A+' | 'A' | 'B' | 'C' | 'D' | '-'; well: string; tip: string; mood: 'cheer' | 'happy' | 'think' | 'worry' };

export function reportCard(d: {
  income: number; spending: number; lastSpending: number; days: number; budgetsOver: string[]; budgets: number;
  top: { name: string; n: number; last: number } | null; money: (n: number) => string;
}): Card {
  const saved = d.income - d.spending;
  const rate = d.income > 0 ? saved / d.income : null;
  if (!d.income && !d.spending) return { grade: '-', well: 'Nothing recorded this month yet.', tip: 'Add a few entries and I will write your report card.', mood: 'think' };
  const grade: Card['grade'] = rate === null ? (d.spending > 0 ? 'C' : '-') : rate >= 0.3 ? 'A+' : rate >= 0.2 ? 'A' : rate >= 0.1 ? 'B' : rate >= 0 ? 'C' : 'D';
  const well = rate !== null && rate >= 0.1 ? `You saved ${Math.round(rate * 100)}% of what came in. Great going!`
    : d.lastSpending > d.spending && d.spending > 0 ? `You spent ${d.money(d.lastSpending - d.spending)} less than last month.`
      : d.days >= 15 ? `You kept track on ${d.days} days this month. That is the hardest part!`
        : 'You kept track of your money this month. Every entry counts!';
  const up = d.top && d.top.last > 0 ? d.top.n - d.top.last : 0;
  const tip = d.budgetsOver.length ? `${d.budgetsOver[0]} went over its budget. A few easy days on it next month will fix that.`
    : d.top && up > d.top.last * 0.2 && up >= 50_000 ? `${d.top.name} went up by ${d.money(up)} from last month. A small limit there could help.`
      : !d.budgets && d.top ? `Try a monthly budget for ${d.top.name}, your biggest spend.`
        : rate !== null && rate < 0.1 ? 'Try putting a little aside the day money comes in, before spending starts.'
          : 'Keep it up! A savings goal can make my pot even fuller.';
  return { grade, well, tip, mood: grade === 'A+' || grade === 'A' ? 'cheer' : grade === 'B' ? 'happy' : grade === 'C' ? 'think' : 'worry' };
}

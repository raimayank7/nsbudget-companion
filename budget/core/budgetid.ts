/* The NSBudget ID (owner 4 Dec 2026): a short code that tells budgets apart, such as NSBG-7K3P-9QXM-4D2F.
   It is worked out from the budget's own hidden number, so it stays the same on a new phone after a backup is restored,
   and a new budget gets a new one. It is never sent anywhere; the person may share it with Nivesh Sahayak for help. */
import { sha256, utf8 } from '../../shared/bytes';

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export async function budgetCode(budgetId: string): Promise<string> {
  const h = await sha256(utf8('nsbudget-id|' + budgetId));
  let s = '';
  for (let i = 0; i < 12; i++) s += LETTERS[h[i]! % 32];
  return `NSBG-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/* The NSBudget ID (owner 4 Dec 2026): a short code that tells budgets apart, such as NSBG-7K3P-9QXM-4D2F; the last letter is a check letter.
   It is worked out from the budget's own hidden number, so it stays the same on a new phone after a backup is restored,
   and a new budget gets a new one. It is never sent anywhere; the person may share it with Nivesh Sahayak for help. */
import { sha256, utf8 } from '../../shared/bytes';

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export async function budgetCode(budgetId: string): Promise<string> {
  const h = await sha256(utf8('nsbudget-id|' + budgetId));
  let s = '';
  for (let i = 0; i < 11; i++) s += LETTERS[h[i]! % 32];
  s += checkLetter(s);
  return `NSBG-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/* The last letter checks the other eleven, so a mistyped or made-up ID is found at once (13 for NSBudget; the Key Maker uses the same rule). */
export function checkLetter(s11: string): string {
  let n = 13;
  for (let i = 0; i < 11; i++) n += LETTERS.indexOf(s11[i]!) * (2 * i + 1);   /* odd weights: no single wrong letter can give the same check */
  return LETTERS[n % 32]!;
}
export function validCode(code: string): boolean {
  const m = /^NSBG-([2-9A-HJ-NP-Z]{4})-([2-9A-HJ-NP-Z]{4})-([2-9A-HJ-NP-Z]{4})$/.exec(code);
  if (!m) return false;
  const s = m[1]! + m[2]! + m[3]!;
  return checkLetter(s.slice(0, 11)) === s[11];
}

/* Voice entry (owner 6 Dec 2026): what was said, as text from the phone's speech recognition, becomes an entry to check.
   "200 on tea cash", "spent 450 on groceries from HDFC", "got salary 52000 in bank", "1.5 lakh rent". Nothing is guessed that was not said. */
import { everyday, hindiRoles, langOf, toEnglish } from './hinglish';

/* back: 1 when it was yesterday ("kal") */
export type Spoken = { dir: 'in' | 'out' | 'move'; amount: number; category: string; account: string; payee: string; to: string; back?: 1 };
type Named = { id: string; name: string };

const WORDS: Record<string, number> = { hundred: 100, thousand: 1000, k: 1000, lakh: 100000, lac: 100000, lakhs: 100000, crore: 10000000 };
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/* The amount in rupees, in paise: 450, 1,200, 1.5 lakh, 2 thousand, five hundred. */
export function amountOf(t: string): number {
  const m = t.match(/(\d[\d,]*(?:\.\d+)?)\s*(hundred|thousand|k|lakhs?|lac|crore)?\b/i);
  if (m) return Math.round(parseFloat(m[1]!.replace(/,/g, '')) * (m[2] ? WORDS[m[2].toLowerCase()]! : 1) * 100);
  const w = t.match(new RegExp(`\\b(${Object.keys(NUM).join('|')})\\s+(hundred|thousand|lakh)\\b`, 'i'));
  return w ? NUM[w[1]!.toLowerCase()]! * WORDS[w[2]!.toLowerCase()]! * 100 : 0;
}

const norm = (s: string): string => ` ${s.toLowerCase().replace(/[^a-z0-9ऀ-ൿ]+/g, ' ').trim()} `;
/* The longest name said (whole words), or one of its words of 4 letters or more (tea -> "Tea and snacks" only if that is the one) */
export function find(said: string, list: Named[]): string {
  const s = norm(said);
  const whole = list.filter((a) => s.includes(norm(a.name))).sort((a, b) => b.name.length - a.name.length)[0];
  if (whole) return whole.id;
  const part = list.filter((a) => norm(a.name).trim().split(' ').some((w) => w.length >= 3 && s.includes(` ${w} `)));
  return part.length === 1 ? part[0]!.id : '';
}

export function readSpoken(said: string, lists: { out: Named[]; in: Named[]; money: Named[] }): Spoken {
  /* Hindi or Hinglish (7 Dec 2026): read in the English words below; the person's own names are still looked for as said */
  const lang = langOf(said);
  if (lang !== 'en') {
    const e = toEnglish(said);
    const back: { back?: 1 } = /\byesterday\b/.test(e) ? { back: 1 } : {};
    if (/\bmoved\b/.test(e)) {
      const r = hindiRoles(said, lists.money);
      if (r.to) return { dir: 'move', amount: amountOf(e), category: '', account: r.from, payee: '', to: r.to, ...back };
    }
    const dir: Spoken['dir'] = /\b(got|salary|interest|earned)\b/.test(e) && !/\bspent\b/.test(e) ? 'in' : 'out';
    const pick = (list: Named[]): string => find(said, list) || find(everyday(said), list);
    /* "Ramesh ko 500 diye": the one word before "to" is the person, if it is not a word of the sentence itself */
    const who = e.match(/(?:^|\s)([a-z][a-z.&'-]{2,20}) to\b/)?.[1] ?? '';
    const known = /^(spent|got|moved|from|in|on|for|how|much|when|left|today|yesterday|month|cash|bank|card|savings|tea|eating|groceries|rent|electricity|travel|health|education|shopping|mobile|salary|interest)$/;
    const payee = who && !known.test(who) && !lists.money.some((a) => norm(a.name).trim() === who) ? who.replace(/\b\w/g, (c) => c.toUpperCase()) : '';
    return { dir, amount: amountOf(e), category: pick(dir === 'in' ? lists.in : lists.out), account: pick(lists.money), payee, to: '', ...back };
  }
  const t = said.trim();
  /* a transfer between own accounts: "moved 5000 from HDFC to savings", "transfer 2000 to PPF" (Gullu, 6 Dec 2026) */
  if (/\b(moved?|transfer(red)?|shift(ed)?|deposit(ed)?|put)\b/i.test(t) && /\bto\b/i.test(t)) {
    const part = (w: string): string => t.match(new RegExp(`\\b${w}\\s+(.+?)(?=\\s+(?:from|to)\\b|$)`, 'i'))?.[1] ?? '';
    const from = find(part('from'), lists.money), to = find(part('to'), lists.money);
    if (to) return { dir: 'move', amount: amountOf(t), category: '', account: from && from !== to ? from : '', payee: '', to };
  }
  const dir: Spoken['dir'] = /\b(got|received|receive|income|salary|credited|earned|interest|refund|came in)\b/i.test(t) && !/\b(spent|paid|bought|gave)\b/i.test(t) ? 'in' : 'out';
  const money = find(t.replace(/\b(cash)\b/i, ' cash '), lists.money);
  /* everyday words find the usual category too: petrol -> Travel, medicine -> Health (hinglish.ts) */
  const category = find(t, dir === 'in' ? lists.in : lists.out) || find(everyday(t), dir === 'in' ? lists.in : lists.out);
  /* the shop or person: "at" or "to" first; "from" only for money coming in (for money going out it names the account) */
  const after = (w: string): string => (t.match(new RegExp(`\\b${w}\\s+([A-Za-z][A-Za-z .&'-]{1,30}?)(?=\\s+(?:on|for|in|with|by|using|from|at|cash|card|upi)\\b|[.,]|$)`, 'i'))?.[1] ?? '').trim();
  const payee = after('at') || after('to') || (dir === 'in' ? after('from') : '');
  const isMoneyName = payee && lists.money.some((a) => norm(a.name) === norm(payee));
  return { dir, amount: amountOf(t), category, account: money, payee: isMoneyName ? '' : payee.replace(/\b\w/g, (c) => c.toUpperCase()), to: '' };
}

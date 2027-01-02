/* Kinds of savings and investments (owner 18 Dec 2026: "Investment should have a child list", Savings too).
   Tapping Savings or Investment first asks what kind it is in everyday words. Each kind only shapes the form
   (title, example name, quick picks, one tip, whether the money is locked): every kind still saves the same
   Savings or Investment account, so nothing about saved budgets, backups or reports changes. */
import { Baby, ChartColumn, Clock, Coins, FileText, Hexagon, Landmark, Layers, Mail, PiggyBank, Plus, Receipt, Repeat, Shield,
  TrendingUp, Umbrella, CalendarDays, Flower2, Armchair, BadgePercent, type LucideIcon } from 'lucide-react';

/* banks: tap a bank (with its logo); names: tap a company or name. A name in "names" is used as it is when "whole" is set. */
export type Kind = {
  id: string; type: 'savings' | 'investment'; name: string; sub: string; icon: LucideIcon; colour: string;
  title: string; hint: string; suffix?: string; banks?: boolean; post?: boolean; names?: string[]; whole?: boolean;
  locked: boolean; tip: string; valueHelp?: string; picksLabel?: string;
};

const INSURERS = ['LIC', 'SBI Life', 'HDFC Life', 'ICICI Life', 'Axis Max Life', 'Tata AIA', 'Bajaj Life', 'Kotak Life', 'PNB MetLife', 'Aditya Birla Sun Life'];
const FUNDS = ['SBI Mutual Fund', 'HDFC Mutual Fund', 'ICICI Prudential Mutual Fund', 'Nippon India Mutual Fund', 'Kotak Mutual Fund', 'Axis Mutual Fund',
  'Aditya Birla Sun Life Mutual Fund', 'UTI Mutual Fund', 'Parag Parikh Mutual Fund', 'Mirae Asset Mutual Fund'];
const BROKERS = ['Zerodha', 'Groww', 'Angel One', 'Upstox', 'ICICI Direct', 'HDFC Securities', 'Kotak Neo', 'Motilal Oswal'];

const POLICY_VALUE = 'Type the value on your latest policy statement (surrender value, or premiums paid plus bonus). Leave it empty if you do not know it yet.';
const PREMIUMS = 'After saving, add each premium as a Transfer from your bank to this policy, then tap Make this recurring (yearly, half-yearly, quarterly or monthly). It is your own money moving, so it is not counted as spending.';
const policy = (id: string, name: string, sub: string, icon: LucideIcon, colour: string, title: string, hint: string, suffix: string, extra = ''): Kind =>
  ({ id, type: 'investment', name, sub, icon, colour, title, hint, suffix, names: INSURERS, picksLabel: 'Or tap your insurer:', locked: true, tip: PREMIUMS + extra, valueHelp: POLICY_VALUE });

export const KINDS: Kind[] = [
  /* Investment */
  { id: 'mf', type: 'investment', name: 'Mutual funds or SIP', sub: 'Equity, debt, ELSS, index funds', icon: TrendingUp, colour: 'c1', title: 'a mutual fund', hint: 'Such as SBI Mutual Fund SIP',
    suffix: 'SIP', names: FUNDS, picksLabel: 'Or tap the fund house:', locked: false, tip: 'Each SIP is a Transfer from your bank. More › Recurring entries › SIP or monthly saving adds it by itself. Type the value from your statement now and then: NSBudget does not fetch fund prices.' },
  { id: 'shares', type: 'investment', name: 'Shares and demat', sub: 'Shares you hold with a broker', icon: ChartColumn, colour: 'c5', title: 'shares', hint: 'Such as Zerodha shares',
    suffix: 'shares', names: BROKERS, picksLabel: 'Or tap your broker:', locked: false, tip: 'Money you add to your broker is a Transfer. Type the value of your shares from the broker app now and then: NSBudget does not fetch share prices.' },
  { id: 'etf', type: 'investment', name: 'ETFs', sub: 'Index, gold and other ETFs', icon: Layers, colour: 'c7', title: 'an ETF', hint: 'Such as Nifty 50 ETF',
    suffix: 'ETF', names: BROKERS, picksLabel: 'Or tap your broker:', locked: false, tip: 'Money you add to your broker is a Transfer. Type the value from the broker app now and then: NSBudget does not fetch prices.' },
  { id: 'nps', type: 'investment', name: 'NPS', sub: 'Tier I, Tier II, NPS Vatsalya', icon: Landmark, colour: 'c4', title: 'an NPS account', hint: 'Such as NPS Tier I',
    names: ['NPS Tier I', 'NPS Tier II', 'NPS Vatsalya'], whole: true, locked: true,
    tip: "Your own payments are Transfers. More › Recurring entries › EPF or NPS from your employer adds your employer's share. Type the value from your NPS statement now and then." },
  policy('lic', 'LIC or endowment policy', 'LIC and other life insurers', Umbrella, 'c3', 'an LIC or endowment policy', 'Such as LIC Jeevan Anand 123456789', 'policy'),
  policy('moneyback', 'Money-back policy', 'Pays part back every few years', Repeat, 'c8', 'a money-back policy', 'Such as LIC Money Back 123456789', 'money-back policy',
    ' A money-back payment is a Transfer from this policy to your bank.'),
  policy('ulip', 'ULIP', 'Insurance plus a market-linked fund', Shield, 'c2', 'a ULIP', 'Such as HDFC Life ULIP', 'ULIP'),
  policy('child', 'Child plan', 'Savings policy for a child', Baby, 'c6', 'a child plan', 'Such as LIC child plan for Riya', 'child plan'),
  policy('pension', 'Pension plan or annuity', 'Pays you a pension later', Clock, 'c1', 'a pension plan', 'Such as LIC Jeevan Shanti', 'pension plan'),
  { id: 'gold', type: 'investment', name: 'Gold', sub: 'Digital gold, Sovereign Gold Bond, gold savings plan', icon: Coins, colour: 'c7', title: 'a gold investment', hint: 'Such as Sovereign Gold Bond',
    names: ['Digital gold', 'Sovereign Gold Bond', 'Gold savings plan'], whole: true, locked: false, tip: 'Type what it is worth today. NSBudget does not fetch gold prices. Interest paid to your bank (as on a Sovereign Gold Bond) is income.' },
  { id: 'bonds', type: 'investment', name: 'Bonds and debentures', sub: 'Government, RBI and company bonds', icon: FileText, colour: 'c5', title: 'a bond', hint: 'Such as RBI Floating Rate Savings Bond',
    names: ['RBI Floating Rate Savings Bond', 'Government bond', 'Company bond', 'Company fixed deposit'], whole: true, locked: true, tip: 'Interest paid to your bank is income. Type the value now and then.' },
  { id: 'crypto', type: 'investment', name: 'Crypto', sub: 'Coins and tokens', icon: Hexagon, colour: 'c3', title: 'crypto', hint: 'Such as Bitcoin', locked: false,
    tip: 'Type what it is worth today. NSBudget does not fetch prices.' },

  /* Savings */
  { id: 'fd', type: 'savings', name: 'Fixed deposit (FD)', sub: 'A sum kept in a bank for a fixed time', icon: PiggyBank, colour: 'c4', title: 'a fixed deposit', hint: 'Such as SBI FD 2027',
    suffix: 'FD', banks: true, locked: true, tip: 'To let NSBudget add the interest by itself, after saving go to More › Recurring entries and add Fixed deposit (FD).' },
  { id: 'rd', type: 'savings', name: 'Recurring deposit (RD)', sub: 'A fixed amount every month', icon: CalendarDays, colour: 'c1', title: 'a recurring deposit', hint: 'Such as HDFC Bank RD',
    suffix: 'RD', banks: true, post: true, locked: true, tip: 'More › Recurring entries › Recurring deposit (RD) adds each instalment from your bank and the interest when it matures.' },
  { id: 'taxfd', type: 'savings', name: 'Tax-saving FD', sub: 'Five-year FD for tax saving', icon: BadgePercent, colour: 'c5', title: 'a tax-saving FD', hint: 'Such as SBI tax-saving FD',
    suffix: 'tax-saving FD', banks: true, post: true, locked: true, tip: 'Under the old tax regime it counts for section 123 (earlier 80C): add it in Planning › Tax saving.' },
  { id: 'ppf', type: 'savings', name: 'PPF', sub: 'Public Provident Fund', icon: Landmark, colour: 'c7', title: 'a PPF account', hint: 'Such as SBI PPF',
    suffix: 'PPF', banks: true, post: true, locked: true, tip: 'Each deposit is a Transfer from your bank. More › Recurring entries › PPF interest adds the yearly interest. Under the old tax regime, add it in Planning › Tax saving.' },
  { id: 'epf', type: 'savings', name: 'EPF or VPF', sub: 'Provident fund from your job', icon: Receipt, colour: 'c3', title: 'an EPF account', hint: 'Such as EPF', locked: true,
    tip: "Type the balance from your EPFO passbook. More › Recurring entries › EPF or NPS from your employer adds your employer's share, and EPF interest adds the yearly interest." },
  { id: 'ssy', type: 'savings', name: 'Sukanya Samriddhi', sub: "Savings for a daughter's future", icon: Flower2, colour: 'c6', title: 'a Sukanya Samriddhi account', hint: 'Such as Sukanya Samriddhi for Riya',
    suffix: 'Sukanya Samriddhi', banks: true, post: true, locked: true, tip: 'Each deposit is a Transfer from your bank. Under the old tax regime it counts for section 123 (earlier 80C): add it in Planning › Tax saving.' },
  { id: 'scss', type: 'savings', name: 'Senior Citizens Savings Scheme', sub: 'SCSS, interest every quarter', icon: Armchair, colour: 'c8', title: 'a Senior Citizens Savings Scheme', hint: 'Such as Post office SCSS',
    suffix: 'SCSS', banks: true, post: true, locked: true, tip: 'The interest paid into your bank every quarter is income.' },
  { id: 'nsc', type: 'savings', name: 'NSC or KVP', sub: 'Post office savings certificates', icon: Mail, colour: 'c2', title: 'an NSC or KVP', hint: 'Such as NSC 2026',
    names: ['Post office NSC', 'Post office KVP'], whole: true, locked: true, tip: 'Type what you put in. The interest stays in the certificate and is paid when it matures.' },
  { id: 'pomis', type: 'savings', name: 'Post office MIS or time deposit', sub: 'Monthly Income Scheme, TD', icon: Mail, colour: 'c4', title: 'a post office deposit', hint: 'Such as Post office MIS',
    names: ['Post office MIS', 'Post office time deposit'], whole: true, locked: true, tip: 'Interest paid into your account is income.' },
];

export const KIND_GROUPS: Record<'savings' | 'investment', { group: string; ids: string[] }[]> = {
  investment: [
    { group: 'Funds and shares', ids: ['mf', 'shares', 'etf', 'nps'] },
    { group: 'Insurance with savings', ids: ['lic', 'moneyback', 'ulip', 'child', 'pension'] },
    { group: 'Gold, bonds and others', ids: ['gold', 'bonds', 'crypto'] },
  ],
  savings: [
    { group: 'Bank deposits', ids: ['fd', 'rd', 'taxfd'] },
    { group: 'Government savings schemes', ids: ['ppf', 'epf', 'ssy', 'scss', 'nsc', 'pomis'] },
  ],
};

export const OTHER_ICON = Plus;
export const kindOf = (id: string, type: string): Kind | undefined => KINDS.find((k) => k.id === id && k.type === type);
export const hasKinds = (type: string): type is 'savings' | 'investment' => type === 'savings' || type === 'investment';

/* The name a quick pick gives: the company plus what it is, keeping anything already typed after it. */
export function pickedName(k: Kind, company: string, typed: string): string {
  if (k.whole) return company;
  /* a partly typed company ("HD" before tapping HDFC Bank) is replaced, not added after it */
  const rest = company.toLowerCase().startsWith(typed.trim().toLowerCase()) ? '' : typed.trim();
  return rest && !rest.toLowerCase().startsWith(company.toLowerCase()) ? `${company} ${rest}` : `${company} ${k.suffix ?? ''}`.trim();
}

/* A neutral icon for every group and account type. */
import { readLook } from '../core/look';
import { lookIcon } from './lookIcons';
import { brandOf } from '../data/brands';
import {
  ArrowRightLeft, Award, Baby, Banknote, Bike, Bitcoin, BookOpen, Briefcase, Building2, Bus, Car, ChartLine, ChartPie, CircleHelp, Clapperboard, Coins, CreditCard, Droplets, Dumbbell,
  FileText, Flame, Fuel, Gamepad2, Gavel, Gem, Gift, Globe, GraduationCap, Hammer, HandCoins, HandHeart, Heart, House, KeyRound, Landmark, Leaf, Lightbulb, Monitor, Music, PartyPopper,
  Newspaper, PawPrint, Phone, PiggyBank, Plane, Printer, Receipt, Recycle, Scale, Scissors, Shield, Shirt, ShoppingBag, ShoppingCart, Smartphone, Sprout, Stamp, Star, Stethoscope, Store, Sun, Sunset, Target,
  TrainFront, TriangleAlert, Trophy, Truck, Tv, Umbrella, Users, Utensils, Wallet, Wheat, Wifi, Wine, Wrench, Zap, type LucideIcon,
} from 'lucide-react';
import type { AccountType } from '../core/model';

const GROUPS: Record<string, LucideIcon> = {
  A1: Landmark, A2: Landmark, A3: Landmark, A4: Landmark, A5: Users, A6: Banknote, A7: Receipt, A8: CircleHelp,
  B1: CreditCard, B2: CreditCard, B3: Wallet, B4: Smartphone, B5: Globe, B6: Bus, B7: Gift, B8: Star, B9: ArrowRightLeft, B10: ShoppingBag, B11: Coins,
  C1: HandCoins, C2: HandCoins, C3: House, C4: Smartphone, C5: Scale, C6: Briefcase, C7: Users, C8: HandCoins, C9: Wheat, C10: FileText,
  D1: ChartPie, D2: ChartPie, D3: ChartLine, D4: ChartLine, D5: ChartLine, D6: ChartLine, D7: ChartLine, D8: FileText, D9: Building2, D10: ChartPie, D11: Briefcase, D12: FileText, D13: Users, D14: Coins,
  D15: ChartLine, D16: Award, D17: FileText, D18: FileText, D19: Sprout,
  E1: Umbrella, E2: Shield, E3: Shield, E4: Users, E5: Shield, E6: Umbrella,
  F1: Sunset, F2: FileText, F3: PiggyBank, F4: Sunset, F5: PiggyBank, F6: PiggyBank,
  G1: Zap, G2: Flame, G3: Flame, G4: Droplets, G5: Phone, G6: Wifi, G7: Tv, G8: Music, G9: KeyRound, G10: GraduationCap, G11: Building2, G12: TriangleAlert, G13: Users, G14: Sun,
  H1: ShoppingBag, H2: ShoppingCart, H3: Utensils, H4: Shirt, H5: Monitor, H6: Gift, H7: Fuel, H8: TrainFront, H9: Plane, H10: Car, H11: Stethoscope, H12: Dumbbell, H13: Clapperboard, H14: Gamepad2,
  H15: Truck, H16: Scale, H17: Wine, H18: Hammer, H19: PawPrint, H20: Baby, H21: PartyPopper, H22: Heart, H23: Printer, H24: Recycle,
  I1: Briefcase, I2: Store, I3: Landmark, I4: Receipt, I5: Stamp, I6: Users, I7: HandHeart, I8: Wheat, I9: Trophy, I10: Gavel,
  J1: Gem, J2: KeyRound, J3: Store, J4: Users, J5: Globe, J6: Bitcoin, J7: Lightbulb, J8: Users, J9: BookOpen, J10: CircleHelp, J11: Target,
};
/* only for names a person typed (guessFrom below), not groups of the ready-made lists */
const NAMED: Record<string, LucideIcon> = { K1: Bike, K2: Wrench, K3: House, K4: Scissors, K5: Newspaper };

/* A category a person adds has no group, so it showed a shopping bag whatever its name (owner, 12 Dec 2026: "Household
   Expenses" and "Bike repair" both got a bag). The name's words pick the closest group instead. Earlier rules win, so "Bike
   repair" is a bike and "Home loan" is a loan. Words are matched whole, or by their start when the key is 4 letters or more. */
const GUESS: [string, string][] = [
  ['emi loan interest', 'C1'], ['bike bicycle cycle scooter scooty motorcycle motorbike', 'K1'], ['car cars vehicle', 'H10'],
  ['petrol diesel fuel cng', 'H7'], ['electricity electric bijli power', 'G1'], ['gas lpg cylinder', 'G2'], ['water', 'G4'],
  ['mobile phone recharge', 'G5'], ['internet wifi broadband', 'G6'], ['tv dth cable netflix ott subscription', 'G7'], ['rent', 'G9'],
  ['school college tuition fees education course books book coaching', 'G10'], ['insurance premium', 'E1'],
  ['grocery groceries kirana vegetable vegetables fruit fruits milk dairy ration', 'H2'],
  ['restaurant eating dining food swiggy zomato snacks tea coffee lunch dinner breakfast canteen', 'H3'],
  ['cloth clothes clothing shirt dress saree shoes fashion laundry tailor', 'H4'],
  ['bus train metro taxi cab auto rickshaw travel commute transport toll parking', 'H8'], ['flight trip holiday vacation tour', 'H9'],
  ['doctor medical medicine medicines hospital health pharmacy clinic dental', 'H11'], ['gym fitness yoga sports sport', 'H12'],
  ['movie movies cinema entertainment', 'H13'], ['game games gaming', 'H14'], ['pet pets dog cat', 'H19'],
  ['baby kids kid child children toys', 'H20'], ['party wedding festival celebration diwali', 'H21'],
  ['donation charity temple pooja puja gurudwara church mosque religious', 'H22'], ['alcohol wine beer liquor', 'H17'],
  ['salon haircut parlour beauty cosmetics grooming', 'K4'], ['newspaper magazine', 'K5'], ['tax taxes', 'H16'],
  ['gold jewellery jewelry silver', 'J1'], ['maid servant driver cook staff', 'G13'],
  ['repair repairs maintenance service servicing mechanic plumber electrician carpenter', 'K2'],
  ['house household home kitchen furniture decor cleaning', 'K3'], ['gift gifts', 'H6'], ['shopping amazon flipkart', 'H1'],
  ['salary wages wage pay', 'I1'], ['bonus incentive', 'I9'], ['dividend', 'I3'], ['business shop sales', 'I2'],
];
export function guessFrom(name: string): string {
  const words = name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const [keys, code] of GUESS) {
    for (const k of keys.split(' ')) if (words.some((w) => w === k || (k.length >= 4 && w.startsWith(k)))) return code;
  }
  return '';
}
/* the group to draw: its own, else guessed from the name for categories (spending, income) */
const drawn = (from: string, type: AccountType | undefined, name: string): string =>
  from || (name && (!type || type === 'expense' || type === 'income') ? guessFrom(name) : '');

const TYPES: Record<AccountType, LucideIcon> = {
  cash: Banknote, bank: Landmark, wallet: Wallet, savings: PiggyBank, investment: ChartPie, thing: Gem, lent: Users, waiting: Receipt, card: CreditCard, loan: HandCoins, borrowed: Users, advance: Briefcase,
  income: Leaf, expense: ShoppingBag, benefit: Briefcase, opening: FileText, sort: CircleHelp,
};

export const groupIcons = GROUPS;
export const iconFor = (from: string, type?: AccountType): LucideIcon => GROUPS[from] ?? NAMED[from] ?? (type ? TYPES[type] : Wrench);

/* A bank or payment app named in an account's name shows its logo, on a white tile beside the full name (src/data/brands.ts).
   Only money accounts: categories and people keep their own icons. */
const ACCT = new Set<AccountType>(['cash', 'bank', 'wallet', 'savings', 'investment', 'thing', 'lent', 'waiting', 'card', 'loan', 'borrowed', 'advance']);
const BRANDED: AccountType[] = ['bank', 'wallet', 'savings', 'investment', 'card', 'loan'];

/* Each kind of thing has its own colour, so it is easier to find in a list. Names are always shown too. */
const COLOURS: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 1, J: 6 };
const SPENDING: Record<string, number> = { K1: 2, K2: 7, K3: 6, K4: 4, K5: 1, H1: 8, H2: 5, H3: 7, H4: 4, H5: 2, H6: 3, H7: 7, H8: 1, H9: 1, H10: 2, H11: 3, H12: 5, H13: 4, H14: 4, H15: 2, H17: 3, H19: 7, H20: 3, H21: 4, H22: 3, G1: 7, G3: 3, G4: 1, G5: 2, G6: 2, G7: 4, G9: 8, G10: 1, C3: 8 };
const OF: Partial<Record<AccountType, number>> = { cash: 5, bank: 1, wallet: 2, savings: 6, investment: 4, thing: 7, lent: 8, waiting: 2, card: 2, loan: 3, borrowed: 3, advance: 7, income: 5, expense: 8, benefit: 1 };
export const colourFor = (from: string, type?: AccountType): string => `c${type === 'income' ? 5 : SPENDING[from] ?? (type && type !== 'expense' ? OF[type] : undefined) ?? COLOURS[from[0] ?? ''] ?? 8}`;

/* The logo of a company named in a shop's or account's name, or nothing. */
export function BrandLogo({ name, box = '' }: { name: string; box?: string }) {
  const brand = brandOf(name);
  return brand ? <span className={'badge logo' + box} title={brand.name}><img src={brand.file} alt="" width="26" height="26" loading="lazy" decoding="async" /></span> : null;
}

/* payee: a shop, company or person you pay, so a company's logo can show. */
/* The logo, photo or icon the person chose, or nothing if it cannot be shown. */
export function OwnLook({ look, box = '' }: { look?: string | undefined; box?: string }) {
  const l = readLook(look);
  if (!l) return null;
  if ('src' in l) return <span className={'badge logo photo' + box} data-own><img src={l.src} alt="" width="26" height="26" decoding="async" /></span>;
  const Icon = lookIcon(l.icon);
  return Icon ? <span className={'badge c' + l.colour + box} data-own><Icon size={20} aria-hidden="true" /></span> : null;
}

export function Mark({ name = '', from, type, tone = 'plain', payee = false, look }: { name?: string; from: string; type?: AccountType; tone?: string; payee?: boolean; look?: string | undefined }) {
  /* Every account has a box of one fixed size, whatever is in it, so names line up (owner, 19 Dec 2026). */
  const box = type && ACCT.has(type) ? ' acct' : '';
  const own = OwnLook({ look, box });
  if (own) return own;
  if (payee || (type && BRANDED.includes(type))) {
    const logo = BrandLogo({ name, box });
    if (logo) return logo;
  }
  const g = drawn(from, type, name);
  const Icon = iconFor(g, type);
  return <span className={'badge ' + (tone === 'plain' ? colourFor(g, type) : tone) + box}><Icon size={20} aria-hidden="true" /></span>;
}

/* The WhatsApp mark on buttons that open WhatsApp (owner 9 Dec 2026: "Chat icon instead of WhatsApp icon, why?"). The same
   official logo file as in the payment-app list (public/app/logos), shown at icon size. */
export const WhatsAppMark = ({ size = 20 }: { size?: number }) => <img className="wa-mark" src="./logos/app-whatsapp.svg" alt="" width={size} height={size} decoding="async" />;

/* Follow Nivesh Sahayak (owner 13 Dec 2026): round icon buttons, never plain text links. The marks are drawn here (no picture
   or script from the networks is loaded); each opens the page in the browser or the network's own app. */
const SOCIAL: [string, string, string, string][] = [
  ['facebook', 'Facebook', 'https://www.facebook.com/niveshsahayakin', 'M14 8.5V6.8c0-.8.2-1.3 1.4-1.3H17V2.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v1.7H7.5v3.2h2.8V22h3.7v-10.3h2.8l.4-3.2H14z'],
  ['instagram', 'Instagram', 'https://www.instagram.com/niveshsahayakin/', 'M12 7.3A4.7 4.7 0 1 0 12 16.7 4.7 4.7 0 0 0 12 7.3zm0 7.8a3.1 3.1 0 1 1 0-6.2 3.1 3.1 0 0 1 0 6.2zM17.8 5.1a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zM21.9 7.4c-.1-1.6-.4-3-1.6-4.2S17.7 1.7 16.1 1.6C14.4 1.5 9.6 1.5 7.9 1.6 6.3 1.7 4.9 2 3.7 3.2S2.1 5.8 2 7.4c-.1 1.7-.1 6.5 0 8.2.1 1.6.4 3 1.6 4.2s2.6 1.5 4.2 1.6c1.7.1 6.5.1 8.2 0 1.6-.1 3-.4 4.2-1.6s1.5-2.6 1.6-4.2c.1-1.7.1-6.5 0-8.2zm-2.1 10.1a3.2 3.2 0 0 1-1.8 1.8c-1.2.5-4.2.4-5.6.4s-4.4.1-5.6-.4a3.2 3.2 0 0 1-1.8-1.8c-.5-1.2-.4-4.2-.4-5.6s-.1-4.4.4-5.6a3.2 3.2 0 0 1 1.8-1.8c1.2-.5 4.2-.4 5.6-.4s4.4-.1 5.6.4a3.2 3.2 0 0 1 1.8 1.8c.5 1.2.4 4.2.4 5.6s.1 4.4-.4 5.6z'],
  ['linkedin', 'LinkedIn', 'https://www.linkedin.com/company/niveshsahayakin/', 'M6.9 21.5H2.8V8.8h4.1v12.7zM4.8 7a2.4 2.4 0 1 1 0-4.8 2.4 2.4 0 0 1 0 4.8zm16.7 14.5h-4.1v-6.2c0-1.5 0-3.4-2.1-3.4s-2.4 1.6-2.4 3.3v6.3H8.8V8.8h3.9v1.7h.1c.5-1 1.9-2.1 3.8-2.1 4.1 0 4.9 2.7 4.9 6.2v6.9z'],
  ['x', 'X', 'https://x.com/niveshsahayakin', 'M17.8 2.5h3.2l-7 8 8.2 10.9h-6.4l-5-6.6-5.8 6.6H1.8l7.5-8.6L1.4 2.5H8l4.5 6 5.3-6zm-1.1 17h1.8L7.4 4.3H5.5l11.2 15.2z'],
  ['youtube', 'YouTube', 'https://www.youtube.com/@niveshsahayakin', 'M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.7 15V9l5.8 3-5.8 3z'],
];
export const FollowUs = () => (
  <div className="follow" data-follow>
    <span className="follow-label">Follow Nivesh Sahayak</span>
    <div className="follow-row">{SOCIAL.map(([k, name, url, d]) => (
      <a key={k} className={'si si-' + k} href={url} target="_blank" rel="noopener noreferrer" aria-label={'Nivesh Sahayak on ' + name} title={name}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d={d} /></svg>
      </a>))}</div>
  </div>
);

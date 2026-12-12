/* A neutral icon for every group and account type. */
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
const BRANDED: AccountType[] = ['bank', 'wallet', 'savings', 'investment', 'card', 'loan'];

/* Each kind of thing has its own colour, so it is easier to find in a list. Names are always shown too. */
const COLOURS: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 1, J: 6 };
const SPENDING: Record<string, number> = { K1: 2, K2: 7, K3: 6, K4: 4, K5: 1, H1: 8, H2: 5, H3: 7, H4: 4, H5: 2, H6: 3, H7: 7, H8: 1, H9: 1, H10: 2, H11: 3, H12: 5, H13: 4, H14: 4, H15: 2, H17: 3, H19: 7, H20: 3, H21: 4, H22: 3, G1: 7, G3: 3, G4: 1, G5: 2, G6: 2, G7: 4, G9: 8, G10: 1, C3: 8 };
const OF: Partial<Record<AccountType, number>> = { cash: 5, bank: 1, wallet: 2, savings: 6, investment: 4, thing: 7, lent: 8, waiting: 2, card: 2, loan: 3, borrowed: 3, advance: 7, income: 5, expense: 8, benefit: 1 };
export const colourFor = (from: string, type?: AccountType): string => `c${type === 'income' ? 5 : SPENDING[from] ?? (type && type !== 'expense' ? OF[type] : undefined) ?? COLOURS[from[0] ?? ''] ?? 8}`;

/* The logo of a company named in a shop's or account's name, or nothing. */
export function BrandLogo({ name }: { name: string }) {
  const brand = brandOf(name);
  return brand ? <span className="badge logo" title={brand.name}><img src={brand.file} alt="" width="26" height="26" loading="lazy" decoding="async" /></span> : null;
}

/* payee: a shop, company or person you pay, so a company's logo can show. */
export function Mark({ name = '', from, type, tone = 'plain', payee = false }: { name?: string; from: string; type?: AccountType; tone?: string; payee?: boolean }) {
  if (payee || (type && BRANDED.includes(type))) {
    const logo = BrandLogo({ name });
    if (logo) return logo;
  }
  const g = drawn(from, type, name);
  const Icon = iconFor(g, type);
  return <span className={'badge ' + (tone === 'plain' ? colourFor(g, type) : tone)}><Icon size={20} aria-hidden="true" /></span>;
}

/* The WhatsApp mark on buttons that open WhatsApp (owner 9 Dec 2026: "Chat icon instead of WhatsApp icon, why?"). The same
   official logo file as in the payment-app list (public/app/logos), shown at icon size. */
export const WhatsAppMark = ({ size = 20 }: { size?: number }) => <img className="wa-mark" src="./logos/app-whatsapp.svg" alt="" width={size} height={size} decoding="async" />;

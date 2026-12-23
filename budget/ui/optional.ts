/* Optional features (owner 22 Dec 2026): extra tools someone can turn on in Settings › Optional features. A tool that is on
   shows under More › My tools, can show a card on Home when it has something to show, and its own links in other screens.
   Turning one off only hides it: nothing it saved is removed. Which tools are on is part of the budget (settings.tools), so it
   travels with backups and to the Companion. */
import { Baby, Banknote, Car, Gift, Heart, House, Milk, NotebookPen, ShieldCheck, Umbrella, UserRound, type LucideIcon } from 'lucide-react';
import type { SettingsFields } from '../core/model';

export type OptionalTool = { id: string; name: string; line: string; about: string[]; Icon: LucideIcon; to: string; colour: string };

export const OPTIONAL: OptionalTool[] = [
  {
    id: 'notes', name: 'Notes', line: 'Notes, checklists and reminders', Icon: NotebookPen, to: '/notes', colour: 'c3',
    about: [
      'Write notes and checklists, such as things to pay this month or what to ask the bank.',
      'Pin a note to keep it on Home, and add a reminder date.',
      'Add a note to any entry or account.',
    ],
  },
  {
    id: 'register', name: 'Daily register', line: 'Milk, newspaper, tiffin: counted every day', Icon: Milk, to: '/register', colour: 'c6',
    about: [
      'Add something that comes most days, with its usual quantity and price.',
      'It is counted every day by itself; tap a day only when it did not come or came more.',
      'At the end of the month the bill is ready to pay and add as spending.',
    ],
  },
  {
    id: 'cash', name: 'Cash counter', line: 'Count notes and coins, match with your cash', Icon: Banknote, to: '/cash-count', colour: 'c5',
    about: [
      'Type how many notes and coins of each kind you have, and see the total.',
      'Compare it with the cash in NSBudget and see the difference.',
    ],
  },
  {
    id: 'insurance', name: 'Insurance register', line: 'Policies, cover, nominee and premium dates', Icon: Umbrella, to: '/insurance', colour: 'c1',
    about: [
      'Keep every life, health, vehicle and home policy in one list.',
      'See the next premium date, and get a reminder on Home before it is due.',
    ],
  },
  {
    id: 'wishlist', name: 'Wishlist', line: 'Think it over before you buy', Icon: Heart, to: '/wishlist', colour: 'c3',
    about: [
      'Add something you want to buy and choose how long to think it over.',
      'When the time is up, decide: buy it, or skip it and see how much you kept.',
    ],
  },
  {
    id: 'shagun', name: 'Shagun register', line: 'Gifts given and received at weddings and festivals', Icon: Gift, to: '/shagun', colour: 'c2',
    about: [
      'Write down shagun and gifts you give and receive: who, how much, and the occasion.',
      'Before the next function, see what you gave them and what they gave you last time.',
    ],
  },
  {
    id: 'warranty', name: 'Warranty register', line: 'Warranty end dates, serial and service numbers', Icon: ShieldCheck, to: '/warranty', colour: 'c5',
    about: [
      'Keep the date you bought something, when its warranty ends, the shop, serial number and service number.',
      'Home tells you a month before a warranty ends, so a fault can be fixed while it is free.',
    ],
  },
  {
    id: 'staff', name: 'House help', line: 'Maid, cook or driver: pay, leaves and advances', Icon: UserRound, to: '/staff', colour: 'c4',
    about: [
      'Add the monthly pay, pay day and the days off allowed in a month.',
      'Mark leaves and advances; NSBudget works out what to pay this month.',
      'On pay day, pay and add it as spending in one tap.',
    ],
  },
  {
    id: 'rent', name: 'Rent register', line: 'For landlords: tenants, rent and deposits', Icon: House, to: '/rent', colour: 'c2',
    about: [
      'Add each tenant with the monthly rent, the rent day and the deposit.',
      'See which months are received and which are due, and add the rent as income in one tap.',
    ],
  },
  {
    id: 'vehicle', name: 'Vehicle log', line: 'Fuel, mileage and service due', Icon: Car, to: '/vehicle', colour: 'c7',
    about: [
      'Write down fuel and service with the km reading, and see your mileage.',
      'Set a service every so many km or months, and Home tells you when it is near.',
    ],
  },
  {
    id: 'pocket', name: 'Pocket money', line: "Children's pocket money: given, spent and saved", Icon: Baby, to: '/pocket', colour: 'c8',
    about: [
      'A little account for each child inside this tool, with their weekly or monthly pocket money.',
      'Write what they spent and saved. It never changes your own accounts.',
    ],
  },
];

export const toolOn = (s: Pick<SettingsFields, 'tools'>, id: string): boolean => !!s.tools?.includes(id);
export const toolsOn = (s: Pick<SettingsFields, 'tools'>): OptionalTool[] => OPTIONAL.filter((t) => toolOn(s, t.id));

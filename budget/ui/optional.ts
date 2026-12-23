/* Optional features (owner 22 Dec 2026): extra tools someone can turn on in Settings › Optional features. A tool that is on
   shows under More › My tools, can show a card on Home when it has something to show, and its own links in other screens.
   Turning one off only hides it: nothing it saved is removed. Which tools are on is part of the budget (settings.tools), so it
   travels with backups and to the Companion. */
import { Banknote, Heart, Milk, NotebookPen, Umbrella, type LucideIcon } from 'lucide-react';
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
];

export const toolOn = (s: Pick<SettingsFields, 'tools'>, id: string): boolean => !!s.tools?.includes(id);
export const toolsOn = (s: Pick<SettingsFields, 'tools'>): OptionalTool[] => OPTIONAL.filter((t) => toolOn(s, t.id));

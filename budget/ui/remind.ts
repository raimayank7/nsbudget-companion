/* Bill reminders while NSBudget is closed (work list E17, 9 Dec 2026). Only the installed app on Android Chrome offers periodic
   background sync; elsewhere the setting says so. While NSBudget is open it leaves the next 14 days' payments (bills, EMIs,
   SIPs, recurring entries going out) in a small list the service worker reads about twice a day. With a PIN or hidden amounts,
   the reminder only says that a payment is due, without names or amounts. */
import { flowsOf } from '../core/cashflow';
import { addDays } from '../core/extras';
import { hidden, showMoney, today } from '../core/money';
import { getDevice } from '../core/db';
import { listBills, type Overview } from '../core/read';
import { getPref, setPref } from './motion';
import { isDemo } from '../demoFlag';

type SyncReg = ServiceWorkerRegistration & { periodicSync?: { register: (tag: string, o: { minInterval: number }) => Promise<void>; unregister: (tag: string) => Promise<void> } };
const LIST = 'remind-nsbudget-app';

export const remindOn = (): boolean => getPref('remind') === 'on';
export const canRemind = (): boolean => 'serviceWorker' in navigator && 'Notification' in window && typeof (window as { PeriodicSyncManager?: unknown }).PeriodicSyncManager !== 'undefined';

export async function turnRemind(on: boolean): Promise<string> {
  const reg = (await navigator.serviceWorker?.getRegistration()) as SyncReg | undefined;
  if (!on) {
    setPref('remind', '');
    await reg?.periodicSync?.unregister('nsb-bills').catch(() => undefined);
    await caches.delete(LIST).catch(() => false);
    return 'Reminders are off.';
  }
  if (isDemo()) return 'Reminders are not part of the demo. Install NSBudget to get reminders for your own bills.';
  if (!canRemind() || !reg?.periodicSync) return 'This browser cannot remind you while NSBudget is closed. Install NSBudget with Chrome on an Android phone for this.';
  if ((await Notification.requestPermission()) !== 'granted') return 'Notifications are not allowed for NSBudget. Allow them in the phone settings, then try again.';
  try {
    await reg.periodicSync.register('nsb-bills', { minInterval: 12 * 60 * 60 * 1000 });
  } catch {
    return 'Chrome did not allow background reminders yet. Chrome allows them for apps used often; try again after a few days.';
  }
  setPref('remind', 'on');
  return 'Reminders are on. NSBudget checks about twice a day and tells you on the day a payment is due.';
}

/* Called while NSBudget is open, each time the budget changes. */
export async function writeRemindList(view: Overview): Promise<void> {
  if (!remindOn() || !('caches' in window)) return;
  const day = today();
  const to = addDays(day, 13);
  const flows = flowsOf(await listBills(day, to), view.extras, day, to, addDays(day, -1)).filter((f) => f.amount < 0);
  /* the PIN row is read directly, so this file also builds in the Companion, which has no PIN of its own */
  const plain = hidden() || !!(await getDevice('pin').catch(() => null));
  const { currency } = view.settings;
  const items = flows.map((f) => ({ key: `${f.date}:${f.what}:${f.amount}`, date: f.date, title: f.what, text: `${f.what}: ${showMoney(-f.amount, currency)}` }));
  const keep = await caches.open(LIST);
  await keep.put(new URL('remind-list', location.href.split('#')[0]!.replace(/[^/]*$/, '')).href, new Response(JSON.stringify({ items, plain })));
}

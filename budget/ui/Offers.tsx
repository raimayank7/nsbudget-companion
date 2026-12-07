/* Ways NSBudget earns while keeping trust (owner 7 Dec 2026: "work on 1-4"):
   1. "From Nivesh Sahayak": our own products (NSBiz, website designs, DeskOrg). Never GroupChatOn's: the two brands are kept apart.
   2. One labelled sponsor card in a calm place (More, and after a backup is saved).
   3. A Support NSBudget link to the UPI page at sponsor.niveshsahayak.in.
   4. Clearly labelled partner tips only where they fit (UPI apps on Receive money, Airtel on Bills).
   Rules:
   - The offers are part of the app: their pictures are inside NSBudget, so showing one asks no other website for anything.
   - Nothing about the person or their budget is used to choose an offer, and nothing is sent: the choice follows the day.
   - Links open separately with rel="sponsored noopener noreferrer", so the other site is not told where the click came from.
   - Only offers that fit a money app: no loans, lending, credit cards or betting (LenDenClub and the credit card are left out).
   - Settings › Show offers turns 2 and 4 off (on unless turned off); 1 and 3 are our own and stay.
   The sponsors are the same ones the other sites use (share.groupchaton.com/promos.json, copied here 7 Dec 2026):
   update this list and the pictures in public/app/offers together. */
import { ExternalLink, Heart, X } from 'lucide-react';
import { useState } from 'react';
import { feel, setFeel } from './motion';

type Offer = { id: string; href: string; img: string; title: string; line: string; cta: string; small?: string };
const PIC = (f: string): string => './offers/' + f;
const REL = 'sponsored noopener noreferrer';

export const SPONSORS: Offer[] = [
  { id: 'phonepe', href: 'https://phon.pe/5dxexdks', img: 'phonepe.webp', title: 'Pay anyone with UPI', line: 'Link your bank, set your UPI PIN and pay anyone, any shop, any bill.', cta: 'Get PhonePe', small: 'Free · Android and iPhone' },
  { id: 'gpay', href: 'https://gpay.app.goo.gl/invite-5v1kt', img: 'gpay.webp', title: 'Get ₹21 on your first payment', line: 'New to Google Pay, or not used it in the last 90 days? Join with this link and get ₹21 on your first payment.', cta: 'Get Google Pay', small: 'Free · Android and iPhone · T&C apply' },
  { id: 'airtel-wifi', href: 'https://u.airtel.in/u72FEp', img: 'airtel-wifi.webp', title: 'Save ₹300 on Airtel Wi-Fi', line: 'Installation within hours, speeds up to 1 Gbps, unlimited data and OTT apps.', cta: 'Get Airtel Wi-Fi', small: 'Referral offer · T&C apply' },
  { id: 'airtel-postpaid', href: 'https://u.airtel.in/53NfuL', img: 'airtel-postpaid.webp', title: '₹300 off Airtel Postpaid', line: 'No daily data limit, Amazon Prime and more, and your SIM delivered home.', cta: 'Get Airtel Postpaid', small: 'Referral offer · T&C apply' },
  { id: 'airtel-black', href: 'https://u.airtel.in/RgAEc6', img: 'airtel-black.webp', title: '₹300 off Airtel Black', line: 'One bill for mobile, Wi-Fi and DTH, with 24x7 priority support.', cta: 'Get Airtel Black', small: 'Referral offer · T&C apply' },
];

export const OWN: Offer[] = [
  { id: 'nsbiz', href: 'https://app.niveshsahayak.in/', img: 'nsbiz.webp', title: 'NSBiz for your shop or business', line: 'Free billing, GST, stock and accounts. Works offline, no sign-up.', cta: 'Open NSBiz' },
  { id: 'designs', href: 'https://designs.niveshsahayak.in/', img: 'designs.webp', title: 'A website for your business', line: 'Ready designs for shops, clinics, CA firms and more.', cta: 'See the designs' },
  { id: 'deskorg', href: 'https://deskorg.niveshsahayak.in/', img: 'deskorg.webp', title: 'DeskOrg keeps your desktop tidy', line: 'Sorts the files on your Windows desktop into folders by itself. Free.', cta: 'Get DeskOrg' },
];

export const SUPPORT = 'https://sponsor.niveshsahayak.in/';

/* the sponsor for today; another place on the same day shows the next one, so the same card is not everywhere */
const dayNo = (): number => Math.floor(Date.now() / 864e5);
export const sponsorFor = (spot: number, list = SPONSORS, day = dayNo()): Offer => list[(day + spot) % list.length]!;

/* Only NSBudget shows offers: its App.tsx calls showOffersHere(). The Companion shares these screens but has no offers. */
let here = false;
export const showOffersHere = (): void => { here = true; };
export const offersHere = (): boolean => here;

function useOffers(): [boolean, () => void] {
  const [on, setOn] = useState(() => here && feel('offers'));
  return [on, () => { setFeel('offers', false); setOn(false); }];
}

/* 2. One labelled sponsor card. spot: 0 = More, 1 = after a backup is saved. */
export function SponsorCard({ spot }: { spot: number }) {
  const [on, hide] = useOffers();
  if (!on) return null;
  const o = sponsorFor(spot);
  return (
    <aside className="offer" aria-label="Sponsored offer" data-offer={o.id}>
      <div className="offer-head"><span className="offer-label">Sponsored</span>
        <button type="button" className="plain-button offer-hide" data-hide-offers onClick={hide}><X size={14} aria-hidden="true" /> Hide offers</button></div>
      <img src={PIC(o.img)} alt="" loading="lazy" />
      <p><strong>{o.title}</strong></p>
      <p>{o.line}</p>
      <a className="button" href={o.href} target="_blank" rel={REL}>{o.cta} <ExternalLink size={16} aria-hidden="true" /><span className="sr"> (opens another website)</span></a>
      <p className="offer-small">{o.small ? o.small + ' · ' : ''}NSBudget may earn from this link. Nothing about you or your budget is shared.</p>
    </aside>
  );
}

/* 4. A partner tip, only where it fits */
export function PartnerTip({ ids }: { ids: string[] }) {
  const [on, hide] = useOffers();
  if (!on) return null;
  const list = SPONSORS.filter((o) => ids.includes(o.id));
  if (!list.length) return null;
  const o = sponsorFor(0, list);
  return (
    <p className="partner-tip" data-partner-tip={o.id}>
      <span className="offer-label">Partner tip</span> {o.title}.{' '}
      <a href={o.href} target="_blank" rel={REL}>{o.cta}<span className="sr"> (opens another website)</span></a>
      <span className="offer-small"> NSBudget may earn from this link.</span>{' '}
      <button type="button" className="plain-button offer-hide" onClick={hide}>Hide offers</button>
    </p>
  );
}

/* 1 and 3: our own products, and a way to say thanks. Shown on More. */
export function FromUs() {
  return (
    <section aria-labelledby="from-us" className="from-us">
      <h2 id="from-us">From Nivesh Sahayak</h2>
      <ul className="rows menu">{OWN.map((o) => (
        <li key={o.id}><a className="item" href={o.href} target="_blank" rel="noopener noreferrer" data-own={o.id}>
          <img className="own-pic" src={PIC(o.img)} alt="" width="40" height="40" loading="lazy" />
          <span className="text"><strong>{o.title}</strong><small>{o.line}</small></span><ExternalLink size={18} aria-hidden="true" className="go" /><span className="sr"> (opens another website)</span></a></li>))}
        <li><a className="item" href={SUPPORT} target="_blank" rel="noopener noreferrer" data-support>
          <span className="badge c6"><Heart size={20} aria-hidden="true" /></span>
          <span className="text"><strong>Support NSBudget</strong><small>NSBudget is free and always will be. If it helps you, say thanks with any amount by UPI.</small></span><ExternalLink size={18} aria-hidden="true" className="go" /><span className="sr"> (opens another website)</span></a></li>
      </ul>
    </section>
  );
}

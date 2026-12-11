/* Ways NSBudget earns while keeping trust (owner 7 Dec 2026: "work on 1-4"):
   1. "From Nivesh Sahayak": our own products (NSBiz, website designs, DeskOrg). Never GroupChatOn's: the two brands are kept apart.
   2. One labelled sponsor card in a calm place (More, and after a backup is saved).
   3. A Support NSBudget link to the UPI page at sponsor.niveshsahayak.in.
   4. Clearly labelled partner tips only where they fit (UPI apps on Receive money, Airtel on Bills).
   Rules:
   - The offers are part of the app: their pictures are inside NSBudget, so showing one asks no other website for anything.
   - Nothing about the person or their budget is used to choose an offer, and nothing is sent: the choice is chance.
   - Links open separately with rel="sponsored noopener noreferrer", so the other site is not told where the click came from.
   - Only offers that fit a money app: no loans, lending, credit cards or betting (LenDenClub and the credit card are left out).
   - Settings › Show offers turns 2 and 4 off (on unless turned off); 1 and 3 are our own and stay.
   The sponsors are the same ones the other sites use (share.groupchaton.com/promos.json, copied here 7 Dec 2026):
   update this list and the pictures in public/app/offers together. */
import { BadgeCheck, ExternalLink, Gift, Heart, Megaphone, X } from 'lucide-react';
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
export const PROMO = 'https://promo.niveshsahayak.in/';   /* owner 8 Dec 2026: businesses that want to advertise contact us there */

/* A different offer each time NSBudget opens (owner 7 Dec 2026: "it should be new every time"): picked at random, never the one shown
   last time on this device, and never the same in two places at once. It stays the same while the app is open, so the card does not
   jump while the person reads it. Still nothing about the person is used: only chance and the last card's name on this device. */
const LAST = 'nsbudget-offer-last';
const chosen = new Map<string, Offer>();
const lastShown = (): string[] => { try { return JSON.parse(localStorage.getItem(LAST) ?? '[]') as string[]; } catch { return []; } };
export function sponsorFor(spot: number | string, list = SPONSORS, rnd = Math.random): Offer {
  const key = String(spot) + ':' + list.map((o) => o.id).join(',');
  const had = chosen.get(key);
  if (had) return had;
  const taken = new Set([...chosen.values()].map((o) => o.id));
  const before = lastShown();
  const fresh = list.filter((o) => !taken.has(o.id) && !before.includes(o.id));
  const pool = fresh.length ? fresh : list.filter((o) => !taken.has(o.id)).length ? list.filter((o) => !taken.has(o.id)) : list;
  const o = pool[Math.floor(rnd() * pool.length)]!;
  chosen.set(key, o);
  try { localStorage.setItem(LAST, JSON.stringify([...new Set([o.id, ...before])].slice(0, Math.max(1, Math.min(3, list.length - 1))))); } catch { /* private window: chance alone */ }
  return o;
}

/* Only NSBudget shows offers: its App.tsx calls showOffersHere(). The Companion shares these screens but has no offers. */
let here = false;
export const showOffersHere = (): void => { here = true; };
export const offersHere = (): boolean => here;

function useOffers(): [boolean, () => void, boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => here && feel('offers'));
  const [asking, setAsking] = useState(false);
  return [on, () => { setFeel('offers', false); setOn(false); }, asking, setAsking];
}

/* Hide offers asks first (owner 7 Dec 2026): a kind word on why they are there, with keeping them as the main button. */
function HideAsk({ hide, keep }: { hide: () => void; keep: () => void }) {
  return (
    <div className="ask offer-ask" role="group" aria-label="Hide offers?" data-hide-ask>
      <p><strong>Hide offers?</strong> These few offers help keep NSBudget free for everyone. They stay out of your way, and they never use anything about you or your budget.</p>
      <p className="offer-small">If you change your mind, turn them on again in Settings › Movement and touch › Show offers.</p>
      <div className="row">
        <button type="button" className="main" data-keep-offers onClick={keep}>Keep showing them</button>
        <button type="button" data-hide-yes onClick={hide}>Hide offers</button>
      </div>
    </div>
  );
}

/* 2. One labelled sponsor card. spot: 0 = More, 1 = after a backup is saved. */
export function SponsorCard({ spot }: { spot: number }) {
  const [on, hide, asking, setAsking] = useOffers();
  if (!on) return null;
  const o = sponsorFor(spot);
  return (
    <aside className="offer" aria-label="Sponsored offer" data-offer={o.id}>
      <div className="offer-head"><span className="offer-label">Sponsored</span>
        <button type="button" className="plain-button offer-hide" data-hide-offers aria-expanded={asking} onClick={() => setAsking(true)}><X size={14} aria-hidden="true" /> Hide offers</button></div>
      {asking ? <HideAsk hide={hide} keep={() => setAsking(false)} /> : null}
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
  const [on, hide, asking, setAsking] = useOffers();
  if (!on) return null;
  const list = SPONSORS.filter((o) => ids.includes(o.id));
  if (!list.length) return null;
  const o = sponsorFor('tip', list);
  return (
    <div className="partner-tip" data-partner-tip={o.id}>
      {/* owner screenshot 8 Dec 2026: the label, text, link and button ran together in one wrapped line; now three tidy lines */}
      <div className="pt-top">
        <span className="offer-label">Partner tip</span>
        <button type="button" className="plain-button offer-hide" data-hide-offers aria-expanded={asking} onClick={() => setAsking(true)}>Hide offers</button>
      </div>
      <p className="pt-text">{o.title}. <a href={o.href} target="_blank" rel={REL}>{o.cta}<ExternalLink size={14} aria-hidden="true" /><span className="sr"> (opens another website)</span></a></p>
      <p className="offer-small">NSBudget may earn from this link. Nothing about you or your budget is shared.</p>
      {asking ? <HideAsk hide={hide} keep={() => setAsking(false)} /> : null}
    </div>
  );
}

/* 1 and 3: our own products, and a way to say thanks. Shown on More. */
export function FromUs() {
  return (
    <section aria-labelledby="from-us" className="from-us">
      <h2 id="from-us"><BadgeCheck className="hi" aria-hidden="true" />From Nivesh Sahayak</h2>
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

/* 5. The offers page (owner 8 Dec 2026: "offer walls within NSBudget where users can see our sponsor offers in one place"): every
   partner offer and our own products on one page under More › Offers. The person opens it on purpose, so it shows the offers even
   when Settings › Show offers is off (it only says so). Same rules as everywhere: pictures inside the app, links that tell the other
   site nothing, chosen for nobody. */
export function OfferWall() {
  const off = !feel('offers');
  return (
    <div className="offer-wall">
      <h1 tabIndex={-1}>Offers</h1>
      <p className="lead">Offers from our partners, in one place. They help keep NSBudget free for everyone. Nothing about you or your budget is used to show them, and nothing is shared when you open one.</p>
      {off ? <p className="offer-small" data-offers-off>You have hidden offers elsewhere in NSBudget (Settings › Movement and touch › Show offers). This page shows them because you opened it.</p> : null}
      <h2 id="ow-p"><Gift className="hi" aria-hidden="true" />Partner offers</h2>
      <ul className="ow-list" aria-labelledby="ow-p">{SPONSORS.map((o) => (
        <li key={o.id} className="offer" data-wall={o.id}>
          <div className="offer-head"><span className="offer-label">Sponsored</span></div>
          <img src={PIC(o.img)} alt="" loading="lazy" />
          <p><strong>{o.title}</strong></p>
          <p>{o.line}</p>
          <a className="button" href={o.href} target="_blank" rel={REL}>{o.cta} <ExternalLink size={16} aria-hidden="true" /><span className="sr"> (opens another website)</span></a>
          <p className="offer-small">{o.small ? o.small + ' · ' : ''}NSBudget may earn from this link.</p>
        </li>))}</ul>
      <h2 id="ow-u"><BadgeCheck className="hi" aria-hidden="true" />From Nivesh Sahayak</h2>
      <ul className="ow-list" aria-labelledby="ow-u">{OWN.map((o) => (
        <li key={o.id} className="offer ow-own" data-wall={o.id}>
          <div className="ow-row"><img className="own-pic" src={PIC(o.img)} alt="" width="48" height="48" loading="lazy" />
            <div><p><strong>{o.title}</strong></p><p>{o.line}</p></div></div>
          <a className="button" href={o.href} target="_blank" rel="noopener noreferrer">{o.cta} <ExternalLink size={16} aria-hidden="true" /><span className="sr"> (opens another website)</span></a>
        </li>))}</ul>
      <div className="ow-promo" data-promo>
        <h2><Megaphone className="hi" aria-hidden="true" />Want your business here?</h2>
        <p>If you would like to show your offer to NSBudget users, tell us about it. We only take offers that fit a money app: no loans, lending, credit cards or betting.</p>
        <a className="button" href={PROMO} target="_blank" rel="noopener noreferrer">Advertise with us <ExternalLink size={16} aria-hidden="true" /><span className="sr"> (opens another website)</span></a>
      </div>
      <div className="offer ow-own ow-support">
        <div className="ow-row"><span className="ow-heart" aria-hidden="true"><Heart size={24} /></span>
          <div><p><strong>Help keep NSBudget free</strong></p>
            <p>A small team builds it, with no data selling and no ads that follow you. Even ₹10 by UPI keeps it free for everyone.</p></div></div>
        <a className="button" href={SUPPORT} target="_blank" rel="noopener noreferrer" data-support>Support by UPI <ExternalLink size={16} aria-hidden="true" /><span className="sr"> (opens another website)</span></a>
      </div>
    </div>
  );
}

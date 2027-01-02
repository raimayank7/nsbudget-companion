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
   The sponsors come from the list all our sites use (share.groupchaton.com/promos.json), brought in by scripts/sync_offers.py
   (owner 2 Jan 2027). An offer opens on its own screen inside NSBudget (OfferPage: benefits, fees, conditions, steps); only the last
   button there opens the company's website or app. */
import { BadgeCheck, CheckCircle2, ChevronRight, CircleAlert, ExternalLink, Gift, Heart, Megaphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useRoute } from './kit';
import LIST from '../data/offers.json';
import { feel, setFeel } from './motion';

type Kind = 'upi' | 'bank' | 'airtel';
type Offer = { kind?: Kind; w?: number; h?: number; id: string; href: string; img?: string; title: string; line: string; cta: string; small?: string };
const PIC = (o: Offer): string => './offers/' + (o.img ?? o.id + '.webp');
const REL = 'sponsored noopener noreferrer';

/* Made by scripts/sync_offers.py from the sponsor list all our sites share; it runs by itself every day. Never edit the file by hand. */
export const SPONSORS = LIST as Offer[];
const GROUPS: [Kind, string][] = [['upi', 'Pay by UPI'], ['bank', 'Savings accounts'], ['airtel', 'Mobile and Wi-Fi']];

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
const lastShown = (): string[] => { try { const x: unknown = JSON.parse(localStorage.getItem(LAST) ?? '[]'); return Array.isArray(x) ? x as string[] : []; } catch { return []; } };
export function sponsorFor(spot: number | string, list = SPONSORS, rnd = Math.random): Offer {
  const key = String(spot) + ':' + list.map((o) => o.id).join(',');
  const had = chosen.get(key);
  if (had) return had;
  const taken = new Set([...chosen.values()].map((o) => o.id));
  const before = lastShown();
  const fresh = list.filter((o) => !taken.has(o.id) && !before.includes(o.id));
  const free = list.filter((o) => !taken.has(o.id));
  const notLast = free.filter((o) => o.id !== before[0]);   /* all shown lately: still not the very last one again */
  const pool = fresh.length ? fresh : notLast.length ? notLast : free.length ? free : list;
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
      <img src={PIC(o)} alt="" loading="lazy" width={o.w} height={o.h} />
      <p><strong>{o.title}</strong></p>
      <p>{o.line}</p>
      <a className="button" href={'#/offers/' + o.id} data-offer-more={o.id}>See the offer <ChevronRight size={16} aria-hidden="true" /><span className="sr">: {o.title}</span></a>
      <p className="offer-small">{o.small ? o.small + ' · ' : ''}NSBudget may earn from this link. Nothing about you or your budget is shared.</p>
    </aside>
  );
}

/* 4. A partner tip, only where it fits */
export function PartnerTip({ kind }: { kind: Kind }) {
  const [on, hide, asking, setAsking] = useOffers();
  if (!on) return null;
  const list = SPONSORS.filter((o) => o.kind === kind);
  if (!list.length) return null;
  const o = sponsorFor('tip', list);
  return (
    <div className="partner-tip" data-partner-tip={o.id}>
      {/* owner screenshot 8 Dec 2026: the label, text, link and button ran together in one wrapped line; now three tidy lines */}
      <div className="pt-top">
        <span className="offer-label">Partner tip</span>
        <button type="button" className="plain-button offer-hide" data-hide-offers aria-expanded={asking} onClick={() => setAsking(true)}>Hide offers</button>
      </div>
      <p className="pt-text">{o.title}. <a href={'#/offers/' + o.id} data-offer-more={o.id}>See the offer<ChevronRight size={14} aria-hidden="true" /></a></p>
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
          <img className="own-pic" src={PIC(o)} alt="" width="40" height="40" loading="lazy" />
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
type Details = { what: string[]; who: string[]; get: string[]; fees: string[]; apply: string[]; steps: string[]; check: string[]; faq: string[][]; by: string; code: string; risk: string; checked: string };

/* One offer, with everything worth knowing before signing up (owner 2 Jan 2027: "Build it inside"). Its words come from our own page
   about it and are part of the app, so reading it asks no website for anything. */
function OfferPage({ o }: { o: Offer }) {
  const [all, setAll] = useState<Record<string, Details> | null>(null);
  useEffect(() => { void import('../data/offerinfo.json').then((m) => setAll(m.default as Record<string, Details>), () => setAll({})); }, []);
  const d = all?.[o.id];
  const company = d?.by.split(' · ')[0] ?? '';
  const List = ({ title, items, kind }: { title: string; items: string[]; kind?: 'get' | 'check' | 'steps' }) => {
    if (!items.length) return null;
    const rows = items.map((x) => <li key={x}>{kind === 'get' ? <CheckCircle2 size={18} aria-hidden="true" /> : kind === 'check' ? <CircleAlert size={18} aria-hidden="true" /> : null}<span>{x}</span></li>);
    return <section><h2>{title}</h2>{kind === 'steps' ? <ol className="of-list steps">{rows}</ol> : <ul className={'of-list ' + (kind ?? 'dots')}>{rows}</ul>}</section>;
  };
  const go = <a className="button main" href={o.href} target="_blank" rel={REL} data-offer-go>{o.cta} <ExternalLink size={16} aria-hidden="true" /><span className="sr"> (opens another website)</span></a>;
  return (
    <div className="offer-page" data-offer-page={o.id}>
      <p className="crumb"><a href="#/offers">Offers</a></p>
      <section className="of-top">
        <img src={PIC(o)} alt="" width={o.w} height={o.h} />
        <div><span className="offer-label">Sponsored</span>
          <h1 tabIndex={-1}>{o.title}</h1>
          {d ? <p className="soft">{d.by}</p> : null}
          <p>{o.line}</p>
          {d?.code ? <p>Referral code: <code>{d.code}</code></p> : null}
          {d?.risk ? <p className="notice">{d.risk}</p> : null}
          {go}
          <p className="offer-small">{o.small ? o.small + ' · ' : ''}NSBudget may earn if you sign up, at no cost to you. This is not financial advice.</p></div>
      </section>
      {d ? <>
        <section><h2>What it is</h2>{d.what.map((x) => <p key={x}>{x}</p>)}{d.who.length ? <p><strong>Who it suits:</strong> {d.who.join(' ')}</p> : null}</section>
        <List title="What you get" items={d.get} kind="get" />
        <List title="Fees and charges" items={d.fees} />
        <List title="Points to check before you sign up" items={d.check} kind="check" />
        <List title="Who can apply" items={d.apply} />
        <List title="How to apply" items={d.steps} kind="steps" />
        {d.faq.length ? <section><h2>Questions</h2>{d.faq.map(([q, a]) => <details key={q} className="of-faq"><summary>{q}</summary><p>{a}</p></details>)}</section> : null}
        <section><h2>Ready?</h2><p>The next button leaves NSBudget and opens the website or app where you sign up with {company}{o.href.includes('banksathi.com') ? ', through our partner BankSathi, which may ask for your mobile number' : ''}. Nothing about you or your budget is sent with it.</p>{go}
          <p className="offer-small">These facts were checked on {d.checked}. Offers, rates and charges change often: what the company shows on the day you apply is what counts.</p></section>
      </> : all ? null : <p className="soft" role="status">Opening…</p>}
    </div>
  );
}

export function OfferWall() {
  const asked = useRoute().id;
  const one = SPONSORS.find((o) => o.id === asked);
  if (one) return <OfferPage key={one.id} o={one} />;
  const off = !feel('offers');
  return (
    <div className="offer-wall">
      <h1 tabIndex={-1}>Offers</h1>
      <p className="lead">Offers from our partners, in one place. They help keep NSBudget free for everyone. Nothing about you or your budget is used to show them, and nothing is shared when you open one.</p>
      {off ? <p className="offer-small" data-offers-off>You have hidden offers elsewhere in NSBudget (Settings › Movement and touch › Show offers). This page shows them because you opened it.</p> : null}
      <h2 id="ow-p"><Gift className="hi" aria-hidden="true" />Partner offers</h2>
      {GROUPS.filter(([kind]) => SPONSORS.some((o) => o.kind === kind)).map(([kind, name]) => <div key={kind} data-wall-group={kind}><h3 id={'ow-' + kind}>{name}</h3>
      <ul className="ow-list" aria-labelledby={'ow-' + kind}>{SPONSORS.filter((o) => o.kind === kind).map((o) => (
        <li key={o.id} className="offer" data-wall={o.id}>
          <div className="offer-head"><span className="offer-label">Sponsored</span></div>
          <img src={PIC(o)} alt="" loading="lazy" width={o.w} height={o.h} />
          <p><strong>{o.title}</strong></p>
          <p>{o.line}</p>
          <a className="button" href={'#/offers/' + o.id} data-offer-more={o.id}>See the offer <ChevronRight size={16} aria-hidden="true" /><span className="sr">: {o.title}</span></a>
          <p className="offer-small">{o.small ? o.small + ' · ' : ''}NSBudget may earn from this link.</p>
        </li>))}</ul></div>)}
      <h2 id="ow-u"><BadgeCheck className="hi" aria-hidden="true" />From Nivesh Sahayak</h2>
      <ul className="ow-list" aria-labelledby="ow-u">{OWN.map((o) => (
        <li key={o.id} className="offer ow-own" data-wall={o.id}>
          <div className="ow-row"><img className="own-pic" src={PIC(o)} alt="" width="48" height="48" loading="lazy" />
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

/* Banks and payment apps whose logos are in the app (public/app/logos). The files come from jothachil/FinAssets (MIT, commit 5aced4fb27)
   and were checked for hidden pictures and code. Owner's decision (30 Nov 2026): logos are shown only beside the right name, to help people
   recognise their own accounts. A logo is never changed or used for another company. The names belong to their owners. */
export type Brand = { name: string; file: string; also: string[] };

const b = (name: string, file: string, ...also: string[]): Brand => ({ name, file: `./logos/${file}.svg`, also });

export const BRANDS: Brand[] = [
  b('State Bank of India', 'bank-sbin', 'SBI'),
  b('HDFC Bank', 'bank-hdfc', 'HDFC'),
  b('ICICI Bank', 'bank-icic', 'ICICI'),
  b('Axis Bank', 'bank-utib', 'Axis'),
  b('Kotak Mahindra Bank', 'bank-kkbk', 'Kotak Bank', 'Kotak'),
  b('Punjab National Bank', 'bank-punb', 'PNB'),
  b('Bank of Baroda', 'bank-barb', 'BOB', 'BoB'),
  b('Canara Bank', 'bank-cnrb', 'Canara'),
  b('Union Bank of India', 'bank-ubin', 'Union Bank'),
  b('Bank of India', 'bank-bkid', 'BOI'),
  b('Indian Bank', 'bank-idib'),
  b('Central Bank of India', 'bank-cbin', 'Central Bank'),
  b('Indian Overseas Bank', 'bank-ioba', 'IOB'),
  b('UCO Bank', 'bank-ucba', 'UCO'),
  b('Bank of Maharashtra', 'bank-mahb'),
  b('Punjab & Sind Bank', 'bank-psib', 'Punjab and Sind Bank', 'PSB'),
  b('IDBI Bank', 'bank-ibkl', 'IDBI'),
  b('IDFC FIRST Bank', 'bank-idfb', 'IDFC First', 'IDFC'),
  b('IndusInd Bank', 'bank-indb', 'IndusInd'),
  b('Yes Bank', 'bank-yesb'),
  b('Federal Bank', 'bank-fdrl'),
  b('Bandhan Bank', 'bank-bdbl', 'Bandhan'),
  b('AU Small Finance Bank', 'bank-aubl', 'AU Bank'),
  b('Jammu & Kashmir Bank', 'bank-jaka', 'J&K Bank', 'Jammu and Kashmir Bank'),
  b('Karnataka Bank', 'bank-karb'),
  b('South Indian Bank', 'bank-sibl'),
  b('Airtel Payments Bank', 'bank-airp', 'Airtel Bank'),
  b('Fino Payments Bank', 'bank-fino', 'Fino Bank'),
  b('India Post Payments Bank', 'app-india-post-payments-bank', 'IPPB'),
  b('Paytm', 'app-paytm'),
  b('PhonePe', 'app-phonepe'),
  b('Google Pay', 'app-google-pay', 'GPay', 'G Pay'),
  b('Amazon Pay', 'app-amazon-pay'),
  b('BHIM', 'app-bhim', 'BHIM UPI'),
  b('CRED', 'app-cred'),
  b('MobiKwik', 'app-mobikwik'),
  b('Navi', 'app-navi'),
  b('slice', 'app-slice'),
  b('super.money', 'app-super-money', 'Super Money'),
  b('Jupiter', 'app-jupiter'),
  b('Groww', 'app-groww'),
  b('Bajaj Finserv', 'app-bajaj-finserv', 'Bajaj Finance'),
  b('WhatsApp Pay', 'app-whatsapp'),
];

const plain = (s: string): string => ` ${s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9.]+/g, ' ').trim()} `;
const KEYS = BRANDS.flatMap((x) => [x.name, ...x.also].map((k) => ({ k: plain(k), x }))).sort((p, q) => q.k.length - p.k.length);

/* The brand named in an account's name, such as "SBI savings" or "My HDFC Bank card". Whole words only. When two names fit,
   the one that starts first wins, then the longer one, so "Central Bank of India" is not read as "Bank of India". */
export function brandOf(name: string): Brand | undefined {
  const n = plain(name);
  let best: { at: number; len: number; x: Brand } | undefined;
  for (const { k, x } of KEYS) {
    const at = n.indexOf(k);
    if (at >= 0 && (!best || at < best.at || (at === best.at && k.length > best.len))) best = { at, len: k.length, x };
  }
  return best?.x;
}

/* Brands whose name starts with what is typed come first. */
export function findBrands(text: string): Brand[] {
  const t = plain(text).trim();
  if (t.length < 2) return [];
  const score = (x: Brand): number => Math.min(...[x.name, ...x.also].map((k) => { const p = plain(k).trim(); return p.startsWith(t) ? 0 : p.includes(t) ? 1 : 9; }));
  return BRANDS.map((x) => ({ x, s: score(x) })).filter((y) => y.s < 9).sort((p, q) => p.s - q.s).map((y) => y.x).slice(0, 6);
}

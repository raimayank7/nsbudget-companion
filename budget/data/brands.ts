/* Banks, payment apps, card networks and everyday companies whose logos are in the app (public/app/logos). Bank, app and card files come
   from jothachil/FinAssets (MIT, commit 5aced4fb27); everyday companies (si-*) from Simple Icons 16.39.0 (CC0). All were checked for hidden
   pictures and code. Owner's decision (30 Nov 2026): logos are shown only beside the right name, to help people
   recognise their own accounts. A logo is never changed or used for another company. The names belong to their owners. */
export type Brand = { name: string; file: string; also: string[] };

const b = (name: string, file: string, ...also: string[]): Brand => ({ name, file: `./logos/${file}.svg`, also });
/* Insurers, fund houses, brokers and India Post (owner 18 Dec 2026: "without logo it's looking odd"): the logo from each company's
   own website, shown only beside that company's name (owner's fair-use decision of 30 Nov 2026). Made into plain PNG pictures
   (no code inside), cut down to the company's symbol only, because its name is already beside it (owner, 19 Dec 2026). */
const w = (name: string, file: string, ...also: string[]): Brand => ({ name, file: `./logos/co-${file}.png`, also });

export const BRANDS: Brand[] = [
  w('LIC', 'lic', 'Life Insurance Corporation', 'Life Insurance Corporation of India'),
  w('SBI Life', 'sbi-life', 'SBI Life Insurance'),
  w('HDFC Life', 'hdfc-life', 'HDFC Life Insurance'),
  w('Axis Max Life', 'axis-max-life', 'Max Life', 'Max Life Insurance', 'Axis Max Life Insurance'),
  w('Tata AIA', 'tata-aia', 'Tata AIA Life'),
  w('PNB MetLife', 'pnb-metlife', 'PNB Met Life'),
  w('Aditya Birla Sun Life', 'aditya-birla-sun-life', 'ABSLI', 'Aditya Birla Sun Life Insurance'),
  w('ICICI Prudential Mutual Fund', 'icici-pru-mf', 'ICICI Prudential MF', 'ICICI Pru MF'),
  w('Nippon India Mutual Fund', 'nippon-india-mf', 'Nippon India MF', 'Nippon MF'),
  w('Kotak Mutual Fund', 'kotak-mf', 'Kotak MF'),
  w('UTI Mutual Fund', 'uti-mf', 'UTI MF'),
  w('Parag Parikh Mutual Fund', 'ppfas-mf', 'PPFAS', 'PPFAS Mutual Fund', 'Parag Parikh'),
  w('Mirae Asset Mutual Fund', 'mirae-mf', 'Mirae Asset', 'Mirae MF'),
  w('Angel One', 'angel-one', 'Angel Broking'),
  w('Upstox', 'upstox'),
  w('Kotak Neo', 'kotak-neo', 'Kotak Securities'),
  w('Motilal Oswal', 'motilal-oswal'),
  w('ICICI Life', 'icici-life', 'ICICI Prudential Life', 'ICICI Life Insurance', 'ICICI Prudential Life Insurance'),
  w('Bajaj Life', 'bajaj-life', 'Bajaj Allianz Life', 'Bajaj Life Insurance'),
  w('Kotak Life', 'kotak-life', 'Kotak Life Insurance', 'Kotak Mahindra Life'),
  w('SBI Mutual Fund', 'sbi-mf', 'SBI MF'),
  w('HDFC Mutual Fund', 'hdfc-mf', 'HDFC MF'),
  w('Axis Mutual Fund', 'axis-mf', 'Axis MF'),
  w('Aditya Birla Sun Life Mutual Fund', 'aditya-birla-mf', 'Aditya Birla Sun Life MF', 'ABSL Mutual Fund', 'ABSL MF'),
  w('ICICI Direct', 'icici-direct', 'ICICI Securities'),
  w('HDFC Securities', 'hdfc-securities'),
  w('India Post', 'india-post', 'Post office', 'Post Office'),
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
  b('Visa', 'card-visa'),
  b('Mastercard', 'card-mastercard'),
  b('RuPay', 'card-rupay'),
  b('American Express', 'card-american-express', 'Amex'),
  b('Diners Club', 'card-diners'),
  b('Swiggy', 'si-swiggy', 'Instamart'),
  b('Zomato', 'si-zomato'),
  b('BigBasket', 'si-bigbasket', 'bb now'),
  b('Netflix', 'si-netflix'),
  b('Spotify', 'si-spotify'),
  b('YouTube', 'si-youtube', 'YouTube Premium'),
  b('Audible', 'si-audible'),
  b('Airtel', 'si-airtel', 'Airtel Xstream', 'Airtel broadband'),
  b('Jio', 'si-jio', 'JioFiber', 'Jio Fiber'),
  b('Vodafone', 'si-vodafone'),
  b('Uber', 'si-uber'),
  b('OYO', 'si-oyo'),
  b('Airbnb', 'si-airbnb'),
  b('Booking.com', 'si-bookingdotcom'),
  b('BookMyShow', 'si-bookmyshow'),
  b('Air India', 'si-airindia'),
  b('IndiGo', 'si-indigo'),
  b('KFC', 'si-kfc'),
  b("McDonald's", 'si-mcdonalds', 'McDonalds'),
  b('Burger King', 'si-burgerking'),
  b('Starbucks', 'si-starbucks'),
  b('IKEA', 'si-ikea'),
  b('Coursera', 'si-coursera'),
  b('Udemy', 'si-udemy'),
  b('Unacademy', 'si-unacademy'),
  b('Zerodha', 'si-zerodha'),
  b('Zoom', 'si-zoom'),
  b('Shell', 'si-shell', 'Shell petrol pump'),
  b('Tata', 'si-tata'),
  b('Google', 'si-google', 'Google One', 'Google Play'),
];

/* Only these show in the "tap your bank" row of the account form. */
export const ACCOUNT_BRANDS = BRANDS.filter((x) => /^(bank|app|card)-/.test(x.file.slice(8)));

const plain = (s: string): string => ` ${s.toLowerCase().replace(/&/g, ' and ').replace(/'/g, '').replace(/[^a-z0-9.]+/g, ' ').trim()} `;
const KEYS = BRANDS.flatMap((x) => [x.name, ...x.also].map((k) => ({ k: plain(k), x }))).sort((p, q) => q.k.length - p.k.length);

/* The brand named in an account's name, such as "SBI savings" or "My HDFC Bank card". Whole words only. When two names fit,
   the one that starts first wins, then the longer one, so "Central Bank of India" is not read as "Bank of India". */
/* A brand followed by one of these words is another company of the same group, such as SBI Life, HDFC Securities or Tata AIA:
   it gets no logo, because a logo is never used for another company (owner, 30 Nov 2026). */
const OTHER_COMPANY = /^(life|metlife|aia|mutual|mf|securities|direct|sky|general|ergo|lombard|prudential|amc|asset|max|insurance|health|pension|capital)\b/;

export function brandOf(name: string): Brand | undefined {
  const n = plain(name);
  let best: { at: number; len: number; x: Brand } | undefined;
  for (const { k, x } of KEYS) {
    const at = n.indexOf(k);
    if (at >= 0 && OTHER_COMPANY.test(n.slice(at + k.length))) continue;
    if (at >= 0 && (!best || at < best.at || (at === best.at && k.length > best.len))) best = { at, len: k.length, x };
  }
  return best?.x;
}

/* Brands whose name starts with what is typed come first. */
export function findBrands(text: string): Brand[] {
  const t = plain(text).trim();
  if (t.length < 2) return [];
  const score = (x: Brand): number => Math.min(...[x.name, ...x.also].map((k) => { const p = plain(k).trim(); return p.startsWith(t) ? 0 : p.includes(t) ? 1 : 9; }));
  return ACCOUNT_BRANDS.map((x) => ({ x, s: score(x) })).filter((y) => y.s < 9).sort((p, q) => p.s - q.s).map((y) => y.x).slice(0, 6);
}

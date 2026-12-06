/* Every currency NSBudget offers, with the sign people use for it (owner 7 Dec 2026: "every currency in the world has a sign, so
   every currency our app supports should be ready for Gullu"). The sign is the one used in that country, written the way
   it is written there (रू for Nepal, د.إ for the UAE, ৳ for Bangladesh). Codes no longer in use, or not money people spend
   (HRK, SLL, ZWL, CUC, ANG, SVC, XDR, XSU), are not offered for a new budget; a budget that already uses one still works and
   shows its code. */
export const SIGNS: Record<string, string> = {
  AED: 'د.إ', AFN: '؋', ALL: 'L', AMD: '֏', AOA: 'Kz', ARS: '$', AUD: '$', AWG: 'ƒ', AZN: '₼', BAM: 'KM', BBD: '$', BDT: '৳',
  BGN: 'лв', BHD: 'د.ب', BIF: 'FBu', BMD: '$', BND: '$', BOB: 'Bs', BRL: 'R$', BSD: '$', BTN: 'Nu.', BWP: 'P', BYN: 'Br', BZD: '$',
  CAD: '$', CDF: 'FC', CHF: 'Fr', CLP: '$', CNY: '¥', COP: '$', CRC: '₡', CUP: '₱', CVE: '$', CZK: 'Kč', DJF: 'Fdj', DKK: 'kr',
  DOP: '$', DZD: 'د.ج', EGP: 'E£', ERN: 'Nfk', ETB: 'Br', EUR: '€', FJD: '$', FKP: '£', GBP: '£', GEL: '₾', GHS: '₵', GIP: '£',
  GMD: 'D', GNF: 'FG', GTQ: 'Q', GYD: '$', HKD: '$', HNL: 'L', HTG: 'G', HUF: 'Ft', IDR: 'Rp', ILS: '₪', INR: '₹', IQD: 'ع.د',
  IRR: '﷼', ISK: 'kr', JMD: '$', JOD: 'د.ا', JPY: '¥', KES: 'KSh', KGS: 'сом', KHR: '៛', KMF: 'CF', KPW: '₩', KRW: '₩', KWD: 'د.ك',
  KYD: '$', KZT: '₸', LAK: '₭', LBP: 'ل.ل', LKR: 'රු', LRD: '$', LSL: 'L', LYD: 'ل.د', MAD: 'د.م.', MDL: 'L', MGA: 'Ar', MKD: 'ден',
  MMK: 'K', MNT: '₮', MOP: 'MOP$', MRU: 'UM', MUR: '₨', MVR: 'ރ.', MWK: 'MK', MXN: '$', MYR: 'RM', MZN: 'MT', NAD: '$', NGN: '₦',
  NIO: 'C$', NOK: 'kr', NPR: 'रू', NZD: '$', OMR: 'ر.ع.', PAB: 'B/.', PEN: 'S/', PGK: 'K', PHP: '₱', PKR: '₨', PLN: 'zł', PYG: '₲',
  QAR: 'ر.ق', RON: 'lei', RSD: 'дин', RUB: '₽', RWF: 'FRw', SAR: 'ر.س', SBD: '$', SCR: '₨', SDG: 'ج.س', SEK: 'kr', SGD: '$', SHP: '£',
  SLE: 'Le', SOS: 'Sh', SRD: '$', SSP: '£', STN: 'Db', SYP: 'ل.س', SZL: 'E', THB: '฿', TJS: 'SM', TMT: 'm', TND: 'د.ت', TOP: 'T$',
  TRY: '₺', TTD: '$', TWD: '$', TZS: 'TSh', UAH: '₴', UGX: 'USh', USD: '$', UYU: '$', UZS: 'soʻm', VES: 'Bs', VND: '₫', VUV: 'VT',
  WST: 'T', XAF: 'FCFA', XCD: '$', XCG: 'Cg', XOF: 'CFA', XPF: '₣', YER: '﷼', ZAR: 'R', ZMW: 'K', ZWG: 'ZiG',
};

/* the sign of a currency: from the list, else the device's short symbol, else the code itself */
export function signOf(code: string): string {
  const s = SIGNS[code];
  if (s) return s;
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((x) => x.type === 'currency')?.value ?? code;
  } catch {
    return code;
  }
}

/* the currencies a new budget can use: INR first, then the rest by code */
export const OFFERED: string[] = ['INR', ...Object.keys(SIGNS).filter((c) => c !== 'INR').sort()];

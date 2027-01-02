/* Hindi and Hinglish for Gullu (owner 7 Dec 2026): "chai pe 50 kharch kiye", "salary aayi 52000 HDFC mein",
   "इस महीने खाने पर कितना खर्च हुआ?", "HDFC se savings mein 5000 daale", "kal petrol 500".
   The words are turned into the English words voice.ts and ask.ts already read; names of the person's own accounts and
   categories are left as they are, so a category called "Chai" or "किराया" still matches. Pure, so it can be tested. */
export type Lang = 'en' | 'hi' | 'hinglish';

const DEV = /[ऀ-ॿ]/;
/* Hinglish when any word is a Hindi word written in English letters (words that are also English do not count) */
const ALSO_ENGLISH = new Set(['me', 'main', 'do', 'par', 'li', 'dia', 'fees', 'recharge', 'petrol', 'diesel', 'tuition', 'rickshaw', 'ration', 'is', 'the', 'ki', 'ka', 'ne', 'rs', 'rupees', 'lakh', 'lac', 'atta', 'dhaba', 'kal', 'tin', 'tees', 'bees', 'das', 'aya', 'teen', 'char']);
/* lookup tables have no inherited members, so a word such as "constructor" is not found in them */
const table = <T,>(o: Record<string, T> = {}): Record<string, T> => Object.assign(Object.create(null) as Record<string, T>, o);
export function langOf(t: string): Lang {
  if (DEV.test(t)) return 'hi';
  const words = t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  const hindi = (w: string): boolean => !ALSO_ENGLISH.has(w) && (W[w] !== undefined || NUM[w] !== undefined || TIMES[w] !== undefined || DROP.has(w) || HALF.has(w));
  const pair = words.some((w, i) => PAIRS[w + ' ' + (words[i + 1] ?? '')] !== undefined);
  /* "kal petrol 500": kal with an amount is Hindi for yesterday */
  return words.some(hindi) || pair || (words.includes('kal') && /\d/.test(t)) ? 'hinglish' : 'en';
}

/* numbers said in words */
const NUM: Record<string, number> = table({
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12,
  pandrah: 15, bees: 20, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12,
  'पंद्रह': 15, 'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
  dedh: 1.5, 'डेढ़': 1.5, 'डेढ': 1.5, dhai: 2.5, dhaai: 2.5, 'ढाई': 2.5,
});
const TIMES: Record<string, number> = table({ sau: 100, 'सौ': 100, hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, 'हज़ार': 1000, 'हजार': 1000, lakh: 100000, lac: 100000, 'लाख': 100000 });
const HALF = new Set(['saadhe', 'sadhe', 'साढ़े', 'साढे']);

/* two words together */
const PAIRS: Record<string, string> = table({
  'is mahine': 'this month', 'is mahina': 'this month', 'iss mahine': 'this month', 'इस महीने': 'this month',
  'pichhle mahine': 'last month', 'pichle mahine': 'last month', 'pichhla mahina': 'last month', 'पिछले महीने': 'last month',
  'is hafte': 'this week', 'iss hafte': 'this week', 'इस हफ्ते': 'this week', 'इस हफ़्ते': 'this week',
  'is saal': 'this year', 'iss saal': 'this year', 'इस साल': 'this year',
  'ke liye': 'for', 'के लिए': 'for', 'kab hai': 'when due', 'कब है': 'when due', 'kitna bacha': 'how much left', 'कितना बचा': 'how much left', 'kitne bache': 'how much left', 'कितने बचे': 'how much left',
  'sabse zyada': 'most', 'sabse jyada': 'most', 'sabse jyaada': 'most', 'sabse zyaada': 'most', 'सबसे ज़्यादा': 'most', 'सबसे ज्यादा': 'most',
});

/* one word: [English, kind]. kind 'post' marks the little words after a name in Hindi word order (se, mein, ko, pe). */
const W: Record<string, string> = table();
const add = (english: string, ...words: string[]): void => words.forEach((w) => { W[w] = english; });
add('spent', 'kharch', 'kharcha', 'kharche', 'kharchi', 'खर्च', 'खर्चा', 'खर्चे', 'diye', 'diya', 'dia', 'दिए', 'दिये', 'दिया', 'bhara', 'bhari', 'bhare', 'भरा', 'भरी', 'भरे',
  'kharida', 'kharidi', 'kharide', 'खरीदा', 'खरीदी', 'खरीदे', 'liya', 'li', 'liye', 'लिया', 'ली', 'लिए', 'udaye', 'udaya', 'उड़ाए');
add('got', 'aaya', 'aayi', 'aaye', 'aayee', 'aya', 'ayi', 'aaee', 'आया', 'आई', 'आयी', 'आए', 'आये', 'mila', 'mili', 'mile', 'मिला', 'मिली', 'मिले');
add('moved', 'daale', 'dale', 'daala', 'dala', 'daali', 'डाले', 'डाला', 'डाली', 'jama', 'जमा', 'bheje', 'bheja', 'भेजे', 'भेजा', 'ट्रांसफर');
add('from', 'se', 'से');
add('in', 'mein', 'me', 'main', 'में', 'मे');
add('to', 'ko', 'को');
add('on', 'pe', 'par', 'पे', 'पर');
add('how much', 'kitna', 'kitne', 'kitni', 'कितना', 'कितने', 'कितनी');
add('when', 'kab', 'कब');
add('left', 'bacha', 'bache', 'bachi', 'बचा', 'बचे', 'बची');
add('balance', 'बैलेंस');
add('earned', 'kamaya', 'kamai', 'kamaaye', 'कमाई', 'कमाया', 'कमाए');
add('today', 'aaj', 'आज');
add('yesterday', 'kal', 'कल');
add('month', 'mahine', 'mahina', 'महीने', 'महीना');
add('tea eating', 'chai', 'chaay', 'चाय');
add('eating', 'nashta', 'khana', 'khane', 'dhaba', 'नाश्ता', 'खाना', 'खाने', 'ढाबा', 'होटल');
add('groceries', 'sabzi', 'sabji', 'sabziyan', 'doodh', 'dudh', 'rashan', 'ration', 'kirana', 'atta', 'सब्जी', 'सब्ज़ी', 'दूध', 'राशन', 'किराना', 'आटा');
add('rent', 'kiraya', 'kiraaya', 'किराया');
add('electricity', 'bijli', 'बिजली');
add('travel', 'petrol', 'diesel', 'rickshaw', 'पेट्रोल', 'डीज़ल', 'डीजल', 'ऑटो', 'रिक्शा', 'बस', 'ट्रेन', 'मेट्रो');
add('health', 'dawai', 'dawa', 'davai', 'दवाई', 'दवा', 'डॉक्टर', 'अस्पताल');
add('education', 'padhai', 'tuition', 'fees', 'फीस', 'पढ़ाई', 'ट्यूशन', 'स्कूल');
add('shopping', 'kapde', 'kapda', 'कपड़े', 'कपड़ा');
add('mobile', 'recharge', 'रिचार्ज', 'मोबाइल');
add('salary', 'tankhwah', 'tankha', 'pagar', 'सैलरी', 'तनख्वाह', 'पगार');
add('interest', 'byaj', 'byaaj', 'ब्याज');
add('cash', 'nakad', 'कैश', 'नकद');
add('bank', 'बैंक');
add('card', 'कार्ड');
add('savings', 'bachat', 'बचत');
add('can', 'sakta', 'sakti', 'sakte', 'skta', 'सकता', 'सकती', 'सकते');
add('where', 'kahan', 'kahaan', 'kaha', 'कहाँ', 'कहां');
add('went', 'gaya', 'gayi', 'gaye', 'गया', 'गई', 'गए');
add('money', 'paisa', 'paise', 'pesa', 'पैसा', 'पैसे');
/* words that only hold the sentence together */
const DROP = new Set(['hoon', 'hu', 'hun', 'हूँ', 'हूं', 'kar', 'कर', 'le', 'ले', 'hai', 'hain', 'tha', 'thi', 'the', 'hua', 'hui', 'hue', 'kiye', 'kiya', 'ki', 'ka', 'ke', 'maine', 'mera', 'meri', 'mere', 'mujhe', 'ne', 'tumne', 'aapne',
  'rupaye', 'rupay', 'rupees', 'rupaiye', 'rs', 'है', 'हैं', 'था', 'थी', 'हुआ', 'हुई', 'हुए', 'किए', 'किये', 'किया', 'की', 'का', 'के', 'मैंने', 'मेरा', 'मेरी', 'मेरे', 'ने', 'रुपये', 'रुपए', 'रु', 'क्या', 'kya']);

const digits = (s: string): string => s.replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)));

/* everyday English words that point to the usual categories (used only to find a category, never to tell the language) */
const EVERYDAY: Record<string, string> = table();
const day = (to: string, ...words: string[]): void => words.forEach((w) => { EVERYDAY[w] = to; });
day('eating', 'food', 'lunch', 'dinner', 'breakfast', 'snacks', 'coffee', 'pizza', 'burger', 'swiggy', 'zomato', 'restaurant', 'cafe');
day('travel', 'fuel', 'cab', 'taxi', 'uber', 'ola', 'rapido', 'bus', 'train', 'metro', 'auto', 'flight', 'toll', 'parking');
day('groceries', 'milk', 'vegetables', 'veggies', 'fruits', 'grocery', 'bread', 'eggs', 'blinkit', 'zepto', 'bigbasket');
day('health', 'medicine', 'medicines', 'doctor', 'hospital', 'pharmacy', 'chemist', 'tablets');
day('mobile', 'wifi', 'internet', 'broadband', 'jio', 'airtel');
day('shopping', 'clothes', 'shoes', 'amazon', 'flipkart', 'myntra');
day('education', 'school', 'college', 'books', 'coaching');
day('electricity', 'power');
export const everyday = (t: string): string => toEnglish(t).split(' ').map((w) => EVERYDAY[w] ?? w).join(' ');

/* the sentence in the English words the readers know; numbers said in words become digits */
export function toEnglish(said: string): string {
  const toks = digits(said).toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/[₹,]/g, ' ').split(/[\s?.!।]+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!, two = t + ' ' + (toks[i + 1] ?? '');
    if (PAIRS[two]) { out.push(PAIRS[two]!); i++; continue; }
    /* a number: digits or words, then sau / hazaar / lakh (paanch sau, dedh hazaar, 2 lakh, saadhe teen sau) */
    /* "ke saath" is "with": saath is 60 only before sau or hazaar or rupees, or when no other number is typed */
    const next = toks[i + 1] ?? '';
    if (t === 'saath' && TIMES[next] === undefined && !/^(rupaye|rupay|rupees|rupaiye|rs)$/.test(next) && /\d/.test(digits(said))) continue;
    let n = /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NUM[t];
    let half = 0;
    if (n === undefined && HALF.has(t) && (NUM[toks[i + 1] ?? ''] !== undefined || /^\d+$/.test(toks[i + 1] ?? ''))) {
      i++; n = NUM[toks[i]!] ?? parseFloat(toks[i]!); half = 0.5;
    }
    if (n !== undefined) {
      let v = n + half;
      let last = 0;
      while (TIMES[toks[i + 1] ?? ''] !== undefined) { last = TIMES[toks[i + 1]!]!; v *= last; i++; }
      /* the smaller parts that follow are added: "ek hazaar paanch sau", "do sau pachas", "ek lakh bees hazaar" */
      while (last) {
        let j = i + 1, extra = 0;
        if (HALF.has(toks[j] ?? '')) { extra = 0.5; j++; }
        const word = toks[j] ?? '';
        let m = /^\d+$/.test(word) ? parseFloat(word) : word === 'do' || word === 'saath' ? undefined : NUM[word];
        if (word === 'do' && TIMES[toks[j + 1] ?? ''] !== undefined) m = 2;
        if (m === undefined) break;
        const times = TIMES[toks[j + 1] ?? ''];
        if (times !== undefined && times < last) { v += (m + extra) * times; last = times; i = j + 1; }
        else if (times === undefined && !extra && NUM[word] !== undefined && m >= 10 && m < last) { v += m; i = j; break; }
        else break;
      }
      /* "do" is also English: only a number when sau / hazaar / lakh follows */
      if (t === 'do' && v === 2) { out.push('do'); continue; }
      out.push(String(Math.round(v * 100) / 100));
      continue;
    }
    if (TIMES[t] !== undefined) { out.push(String(TIMES[t])); continue; }
    if (DROP.has(t)) continue;
    out.push(W[t] ?? t);
  }
  return out.join(' ');
}

/* In Hindi word order the little word comes after the name: "HDFC se savings mein". For a transfer, which named account
   is "from" and which is "to". names = the person's own money accounts. */
export function hindiRoles(said: string, names: { id: string; name: string }[]): { from: string; to: string } {
  const e = ` ${toEnglish(said)} `;
  const low = (s: string): string => s.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, ' ').trim();
  let from = '', to = '';
  for (const a of [...names].sort((x, y) => y.name.length - x.name.length)) {
    /* the whole name, or one of its words said alone ("HDFC" for "HDFC Bank") when no other account has that word */
    const forms = [low(a.name), ...low(a.name).split(' ').filter((w) => w.length >= 3 && names.filter((b) => low(b.name).split(' ').includes(w)).length === 1)];
    /* the sentence was translated, so a name that is itself a Hindi word ("Bachat", "Nakad") is looked for translated too */
    forms.push(...forms.map((n) => low(toEnglish(n))).filter((n, i) => n && n !== forms[i]));
    const m = forms.map((n) => e.match(new RegExp(` ${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (from|in|to|on) `))).find(Boolean);
    if (!m) continue;
    if (m[1] === 'from' && !from) from = a.id;
    else if (m[1] !== 'from' && !to && a.id !== from) to = a.id;
  }
  return { from, to };
}

/* What Gullu says back, in the way he was asked. */
export const PERIOD_WORDS: Record<string, { hi: string; hinglish: string }> = {
  'today': { hi: 'आज', hinglish: 'aaj' }, 'yesterday': { hi: 'कल', hinglish: 'kal' }, 'in the last 7 days': { hi: 'पिछले 7 दिनों में', hinglish: 'pichhle 7 din mein' },
  'last month': { hi: 'पिछले महीने', hinglish: 'pichhle mahine' }, 'this year': { hi: 'इस साल', hinglish: 'is saal' }, 'this month': { hi: 'इस महीने', hinglish: 'is mahine' },
  'last year': { hi: 'पिछले साल', hinglish: 'pichhle saal' },
};

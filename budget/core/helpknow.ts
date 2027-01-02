/* The helper answers questions about NSBudget and the Companion (owner 9 Dec 2026: "they should know all in and out of the
   software, except confidential information"). The knowledge is NSBudget's own Help and privacy policy, cut into parts by
   scripts/make_legal.py (src/data/helpknow.json), searched here on the device: nothing is sent anywhere. Questions about the
   developer's private matters (code, keys, servers, accounts, personal details) get a polite no. */
import KNOW from '../data/helpknow.json';

export type Part = { page: string; id: string; title: string; text: string };
export type HelpAnswer = { text: string; go?: [string, string]; part?: Part; title?: string; intro?: string; steps?: string[]; tip?: string };
const PARTS = KNOW as Part[];

/* words that mean the same thing in a question and in Help */
const SAME: [RegExp, string][] = [
  [/\b(back ?up|backups|save a copy|copy of my data|restore|new phone|change (my )?phone|move (my )?(data|budget))\b/g, ' backup '],
  [/\b(pc|laptop|desktop|computer|companion|windows|mac)\b/g, ' computer companion '],
  [/\b(pin|lock|password|passcode|fingerprint|face unlock|recovery code)\b/g, ' pin lock safety '],
  [/\b(delete|remove|erase|trash|bin|undo)\b/g, ' delete trash '],
  [/\b(statement|bank file|excel|csv|xls|xlsx|pdf statement|import)\b/g, ' import statement '],
  [/\b(emi|rent|sip|salary|repeat|recurring|every month|monthly|automatic)\b/g, ' recurring '],
  [/\b(limit|budget|budgets)\b/g, ' budget '],
  [/\b(envelope|envelopes|jar|jars)\b/g, ' envelope '],
  [/\b(bill|bills|due|reminder|reminders|notification|notifications)\b/g, ' bill reminder '],
  [/\b(photo|picture|screenshot|camera|scan|receipt)\b/g, ' photo '],
  [/\b(sms|message|bank message|text message)\b/g, ' message '],
  [/\b(dark|light|theme|colour|color|font|text size|bigger text)\b/g, ' look '],
  [/\b(lend|lent|borrow|borrowed|loan|loans|owe|owes|udhaar|udhar|settle|split)\b/g, ' loans '],
  [/\b(voice|speak|say|mic|microphone|bol)\b/g, ' voice '],
  [/\b(qr|upi|receive money|get paid|payment details|ifsc)\b/g, ' pay receive '],
  [/\b(private|privacy|safe|secure|data|share my|sent anywhere|tracking|ads)\b/g, ' privacy '],
  [/\b(gullu|nidhi|helper|outfit|wardrobe|streak|badge)\b/g, ' helper '],
  [/\b(install|download|app store|play store|add to home)\b/g, ' install '],
  [/\b(kaise|kaisa|kese)\b/g, ' how '],
];
const STOP = new Set('a an the i me my mine we you your is are am was be do does did can could should would will to of in on for with and or it this that there how what when where which who why please tell about any some get make use using have has kya hai ka ki ke ko se mein me main mujhe set add use change open see make work need want nsbudget app karu karna kar'.split(' '));
/* one and many give the same stem: note and notes, file and files, box and boxes */
const stem = (w: string): string => w.replace(/ies$/, 'y').replace(/(ch|sh|x|ss)es$/, '$1').replace(/([^s])s$/, '$1').replace(/(ing|ed)$/, '').slice(0, 8);
const words = (t: string): string[] => {
  let x = ' ' + t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ') + ' ';
  for (const [re, to] of SAME) x = x.replace(re, to);
  return x.split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
};

/* how rare each word is across the parts, so "entry" counts less than "envelope" */
/* parts of the privacy policy also answer to "privacy" */
const tag = (p: Part): string => (p.page === 'privacy-policy' ? 'privacy ' : '');
const INDEX = PARTS.map((p) => ({ p, title: new Set(words(tag(p) + p.title)), body: words(tag(p) + p.title + ' ' + p.text) }));
const DF = new Map<string, number>();
for (const x of INDEX) for (const w of new Set(x.body)) DF.set(w, (DF.get(w) ?? 0) + 1);
const weight = (w: string): number => Math.log(1 + PARTS.length / (DF.get(w) ?? 0.5));

/* the developer's own matters: never answered (passwords, keys, code, servers, earnings, personal details) */
const SECRET = /\b(source code|api key|secret key|private key|admin|password of (the )?(developer|owner|nivesh)|developer'?s? (password|phone|address|account|income|earning)|owner'?s? (password|address|bank)|server password|hack|database password|how much (do you|does nivesh|does the developer) earn)\b/i;

/* a question about the app (not about the person's own money, which ask.ts answers) */
export const aboutApp = (t: string): boolean =>
  /\b(how (do|can|to|does)|where (is|do|can)|what (is|does|are)|can i|is (it|my)|does (it|nsbudget)|kaise|kya|why)\b/i.test(t) || /\?\s*$/.test(t);

export function findPart(q: string): { part: Part; score: number } | null {
  const ws = [...new Set(words(q))];
  if (!ws.length) return null;
  let best: { part: Part; score: number } | null = null;
  for (const x of INDEX) {
    let s = 0;
    for (const w of ws) {
      if (x.title.has(w)) s += 4 * weight(w);
      else if (x.body.includes(w)) s += weight(w);
    }
    /* the step-by-step guides (11 Dec 2026) repeat everyday words such as "add" and "month" in their titles, so they count a
       little less: a guide wins only when it fits clearly better than the part of Help on the same subject */
    if (x.p.id.startsWith('guide-')) s *= 0.8;
    if (!best || s > best.score) best = { part: x.p, score: s };
  }
  return best && best.score >= 2.2 ? best : null;
}

/* An answer that reads like a person talking (owner 9 Dec 2026: "too much like copy paste"): a short opening line, the steps
   numbered with only their first sentence, and one tip. The full help text stays one tap away (Read the full help). */
/* the first sentence, not stopping at a full stop or question mark inside brackets: "open Category (or What was it for?) and …" */
const first = (s: string): string => {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (!depth && '.!?'.includes(c) && (i === s.length - 1 || /\s/.test(s[i + 1]!))) return s.slice(0, i + 1).trim();
  }
  return s.trim();
};
export function friendly(part: Part): { title: string; intro: string; steps: string[]; tip?: string; text: string } {
  const lines = part.text.split('\n').map((l) => l.trim()).filter(Boolean);
  const steps = lines.filter((l) => l.startsWith('•')).map((l) => first(l.replace(/^•\s*/, ''))).slice(0, 4);
  const before = lines.findIndex((l) => l.startsWith('•'));
  const lead = before > 0 ? first(lines[0]!) : '';
  const rest = lines.filter((l, i) => !l.startsWith('•') && (before < 0 ? i > 0 : i > before));
  const intro = steps.length ? (lead ? lead + ' Here is how:' : 'Sure, here is how, step by step:') : first(lines[0] ?? '');
  const tipRaw = steps.length ? rest[0] : rest.find((l) => l !== lines[0]);
  const tip = tipRaw ? first(tipRaw) : undefined;
  const text = [intro, ...steps.map((s, i) => `${i + 1}. ${s}`), tip ? `Tip: ${tip}` : ''].filter(Boolean).join('\n');
  return { title: part.title, intro, steps, tip, text: short(text, 480) };
}

/* the first steps or sentences of a part, short enough for a chat bubble */
function short(text: string, max = 420): string {
  let out = '';
  for (const line of text.split('\n')) {
    if ((out + '\n' + line).length > max && out) break;
    out += (out ? '\n' : '') + line;
  }
  return out.length > max ? out.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : out;
}

export function helpAnswer(q: string): HelpAnswer | null {
  if (SECRET.test(q)) return { text: "That is the developer's private matter, so I cannot share it. I can help with anything about using NSBudget or the Companion, or with your own money." };
  const hit = findPart(q);
  if (!hit) return null;
  const { part } = hit;
  const where = part.page === 'help' ? 'help' : 'privacy-policy';
  return { part, ...friendly(part), go: [`#/legal/${where}${part.id ? '?part=' + part.id : ''}`, 'Read the full help'] };
}

// @ts-nocheck
/* Finds the shop, company or person in a bank line ("UPI/6138.../SWIGGY/...", "NEFT-SBIN...-M S ASHOK KUMAR SONS-..."). Ported from
   NSBiz (engine/bankimport.js, ns-docs main e39de6549, 2 Dec 2026), tested there with a real ICICI statement. Unchanged, except that
   NSBudget does not keep a business's parties.
     payee(desc) -> { name: 'Garg Trading Company', core: 'gargtrading', purpose: 'salary' }   (name '' when none)
     lineKeys(lines) -> a key per line that stays the same when the same statement is read again. */

function r2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function key(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function days(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }

/* ---------- the narration ---------- */
var STOP = {}; ('upi neft imps rtgs ach nach ecs chq cheque clg clearing by to from transfer trf tfr payment pay paid ref txn trxn mob mobile bank ltd pvt private limited and the ' +
  'inward outward credit debit upiint upiin ybl ibl axl apl okhdfcbank okaxis oksbi okicici paytm phonepe gpay googlepay phone sbi hdfc icici axis pnb bob ifsc utr tpt mmt int self acct account ' +
  'mobile banking transfer via cash dep deposit wdl withdrawal atm pos ecom towards sent received rec bill bil for with online mps ft fund funds hdfcn sbin icic utib barb punb kkbk').split(' ').forEach(function (w) { STOP[w] = 1; });
function segments(desc) { return String(desc || '').split(/[\/|~]|\s-\s|-(?=[A-Za-z])/).map(function (s) { return s.trim(); }).filter(Boolean); }
function words(seg) {
  return String(seg).toLowerCase().replace(/[0-9]+/g, ' ').split(/[^a-z]+/).filter(function (w) { return w.length >= 3 && !STOP[w]; });
}
/* all the meaningful words of a line (for finding a party's name in it) */
function tokens(desc) { var o = {}, out = []; segments(desc).forEach(function (s) { words(s).forEach(function (w) { if (!o[w]) { o[w] = 1; out.push(w); } }); }); return out; }
/* the pattern a rule is kept under: the first part of the narration that has a name in it, up to three words ('rajesh kumar', 'big bazaar') */
function pattern(desc) {
  var s = segments(desc);
  for (var j = 0; j < s.length; j++) if (s[j].indexOf('@') > 0) { var v = words(s[j].split('@')[0]); if (v.length) return v.slice(0, 3).join(' '); }   /* a UPI address names the payee better than the remark */
  for (var i = 0; i < s.length; i++) { var w = words(s[i]); if (w.length) return w.slice(0, 3).join(' '); }
  return '';
}
function hasAll(toks, pat) { return !!pat && pat.split(' ').every(function (w) { return toks.indexOf(w) >= 0; }); }

/* ---------- keys of lines (a line posted once is never posted again) ---------- */
function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
/* two identical lines on a day (same amount, same text) are two lines: the occurrence number keeps them apart */
function lineKeys(lines) {
  var seen = {};
  return lines.map(function (l) {
    var base = [l.date, l.dr, l.cr, key(l.ref), key(l.desc)].join('|'); seen[base] = (seen[base] || 0) + 1;
    return hash(base) + '.' + seen[base];
  });
}

/* ---------- the payee: the name a bank prints in the narration (25 Nov 2026, after a real ICICI statement) ----------
   Banks write the name between codes: RTGS/ICICR4202.../CIUB0000219/GARG TRADING COMPANY, NEFT-SBIN2261...-M S ASHOK KUMAR
   SONS-ATTNINBINVOICE-0000107...-SBIN0001550, CLG/SAECO STRIPS PRIVATE LT/062451/CBI/..., MMT/IMPS/6094.../salary/sonu/CIUB...,
   UPI/6138.../remark/shahafajil.sidd/Kotak Mahindra /KOT..., TRFR TO: LUDHIANA WIRES. The parts with numbers mixed in (references,
   IFSC codes, account numbers), the channel words and the bank names are dropped; of what is left, the longest part is the name.
   Before this the first word left over was taken, which was often a code (icicr, ciub): one choice then spread to unrelated lines. */
var CHAN = {}; ('upi neft rtgs imps mmt inf inft clg trf trfr ach nach ecs bil onl ift ft chq cheque by to from ib int ft nft tpt mob mobile banking ' +
  'transfer transfered transferred inward outward fund funds bulk net online cms ref txn').split(' ').forEach(function (w) { CHAN[w] = 1; });
var PURP = /^(salary|salaries|wages?|rent|advance|payment|pay|paid|upi pay|bill|bills|invoice|inv|fees?|emi|loan|refund|ac|a c|acct|account|self|na|n a|others?|misc|attninbinvoice|sent using.*|payment from.*|paid via.*|payment to.*|collect request.*|pay to.*|trf to.*|neft txn|imps txn)$/i;
/* words that also begin ordinary firm names (Indian Oil, Central Stores) mean the bank only when they stand alone */
var BANKSEG = /\b(bank|bnk)\b|^(state bank|punjab national|kotak mahindra|hdfc|icici|sbi|pnb|idbi|indusind|indian overseas|paytm payments|airtel payments|ptax|ybl|ibl|axl|okhdfcbank|okaxis|oksbi|okicici)\b|^(axis|canara|union|indian|central|yes|federal)$/i;
var SUFFIX = { pvt: 1, private: 1, ltd: 1, limited: 1, llp: 1, co: 1, company: 1, corp: 1, corporation: 1, inc: 1, the: 1, and: 1, m: 1, s: 1, ms: 1, mrs: 1, mr: 1, sh: 1, shri: 1, smt: 1, lt: 1, pv: 1 };
/* letters only, without the words every firm name carries: 'M/S Sharu Industries Pvt. Ltd.' -> 'sharuindustries' */
function core(name) {
  var w = String(name || '').toLowerCase().replace(/&/g, ' and ').replace(/\([^)]*\)/g, ' ').replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(Boolean);
  var k = w.filter(function (x) { return !SUFFIX[x]; }); if (!k.length) k = w;
  var c = k.join('');
  /* a name the bank printed as one word keeps its tail on: SHARUINDUSTRIESPRIVATELIMITED */
  return c.replace(/(privatelimited|pvtltd|private|limited|pvt|ltd|llp|company)$/, '') || c;
}
function title(s) { return String(s || '').toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).replace(/\s+/g, ' ').trim(); }
function isCode(seg) {
  var t = seg.replace(/\s+/g, ''), dg = (t.match(/\d/g) || []).length, lt = (t.match(/[a-z]/gi) || []).length;
  if (!lt) return true;
  if (/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(t)) return true;   /* IFSC */
  return dg >= 3 && dg * 2 >= lt;
}
function cleanSeg(seg) {
  var x = String(seg).replace(/\b\w*X{4,}\w*\b/g, ' ').replace(/@.*$/, '').replace(/[._]+/g, ' ').replace(/[^A-Za-z&' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  x = x.replace(/^(m\s*\/?\s*s|ms|messrs|trfr to|trf to|by|to)\s+/i, '').trim();
  x = x.replace(/^(ach\s+[dc]\s+|(pos|tp|ach|wdl|tfr|dep|inb|nach|ecs|upi|imps|neft|rtgs|micr|cts)\s+)+/i, '').replace(/\s+pos(\s+debit)?$|\s+debit$/i, '').trim();
  return x.replace(/\s+[A-Za-z]$/, '');   /* a name the bank cut off: 'CHINTPURNI CHARAN I' */
}
function candidates(desc) {
  var d = String(desc || ''), out = [], purpose = '';
  var segs = d.split(/[\/|~:;*\[\]]|\s+-\s*|-(?=\S)/);
  /* where some banks always print the other side's name (HDFC UPI-NAME-vpa@bank-..., SBI UPI/DR/ref/NAME/..., card POS 4160XXXX NAME) */
  [/^\s*UPI-([^-]+?)-[^-\s]*@/i, /UPI\/(?:DR|CR)\/\d+\/([^\/]+)/i, /^\s*POS\s+\S*X{3,}\S*\s+(.+?)\s*$/i].forEach(function (re) {
    var m = re.exec(d), c = m && cleanSeg(m[1]); if (c && c.replace(/[^a-z]/gi, '').length >= 3 && !PURP.test(c.toLowerCase())) out.push({ s: c, sc: 1000 });
  });
  var upi = /^\s*upi\b/i.test(d) && d.split('/').length >= 4;
  segs.forEach(function (seg, i) {
    seg = seg.trim(); if (!seg || isCode(seg)) return;
    var c = cleanSeg(seg), lw = c.toLowerCase();
    if (!c || c.replace(/[^a-z]/gi, '').length < 3) return;
    var ws = lw.split(' ').filter(function (w) { return w && !CHAN[w] && !STOP[w]; });
    if (!ws.length) return;
    if (PURP.test(lw)) { purpose = purpose || lw; return; }
    if (BANKSEG.test(lw) && ws.length <= 3) return;
    var sc = c.replace(/[^a-z]/gi, '').length;
    if (upi && i === 3) sc += 40;              /* UPI/ref/remark/address/bank/...: the address names the other side */
    if (upi && i === 2) sc -= 20;              /* the remark is often the payer's own note */
    out.push({ s: c, sc: sc });
  });
  out.sort(function (a, b) { return b.sc - a.sc; });
  return { names: out.map(function (o) { return o.s; }), purpose: purpose };
}
/* the payee of a line: { name: 'Garg Trading Company', core: 'gargtrading', purpose: 'salary' } (name '' when none) */
function payee(desc) {
  var c = candidates(desc), n = c.names[0] || '', k = core(n);
  if (k.length < 3) { n = ''; k = ''; }
  return { name: n ? title(n) : '', core: k, purpose: c.purpose };
}
/* bulk transfer files (INF/INFT/<ref>/<batch>/<name>): lines of one batch are usually the same kind of payment (wages) */
function batchOf(desc) { var m = String(desc || '').match(/^\s*INFT?\/[^\/]*\/[^\/]*\/\s*(\d{4,})\s*\//i); return m ? m[1] : ''; }
/* edit distance, stopped early (for names spelt a little differently: LUDHIANA GASSES / Ludhiana Gases) */
function near(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  var prev = [], cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i]; var low = i;
    for (j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < low) low = cur[j]; }
    if (low > max) return false; prev = cur;
  }
  return prev[b.length] <= max;
}

export const Payee = { payee, core, title, near, lineKeys, batchOf };

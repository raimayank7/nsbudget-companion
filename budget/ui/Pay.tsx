/* Payment details and Receive money (owner 6 Dec 2026).
   - On a bank, wallet or savings account: name, bank, account number, IFSC, branch and UPI ID, shared as a message with one tap.
     The account number shows only its last 4 digits until Show is pressed.
   - Receive money: a QR made on the phone from the UPI ID (with an amount and note if wanted). The payer scans it with any UPI
     app. The QR can be shared as a picture. NSBudget never sees or checks the payment; add it as income when it arrives. */
/* the QR maker loads only when a QR is shown (Batch 1 speed, 8 Dec 2026): it was 44 KB of every start */
type Encode = typeof import('qr').default;
let encodeQR: Encode | null = null;
const loadQR = async (): Promise<Encode> => (encodeQR ??= (await import('qr')).default);
import { PlainError } from '../core/model';
import { Check, Copy, Eye, EyeOff, Landmark, Pencil, QrCode as QrIcon, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apply, newId } from '../core/db';
import { isIfsc, isUpi, type ExtraOf, type PayInfo } from '../core/extras';
import { lookupIfsc, type Branch } from '../core/ifsc';
import type { Account } from '../core/model';
import { plainMoney, readMoney, showMoney } from '../core/money';
import type { Overview } from '../core/read';
import { masked, payText, upiLink } from '../core/upi';
import { Busy, giveFile, Problem, refresh, saved, say, useJob } from './kit';
import { PartnerTip } from './Offers';

export const PAY_TYPES: Account['type'][] = ['bank', 'wallet', 'savings'];
export const payOf = (view: Overview, account: string): ExtraOf<'payinfo'> | undefined =>
  view.extras.find((x): x is ExtraOf<'payinfo'> => x.kind === 'payinfo' && x.state === 'live' && x.data.account === account);

async function shareText(text: string, title: string): Promise<string> {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return ''; } catch (e) { if ((e as Error).name === 'AbortError') return ''; }
  }
  try { await navigator.clipboard.writeText(text); return 'Copied. Paste it in WhatsApp, SMS or email.'; } catch { return 'Could not share or copy here.'; }
}

/* The account page: the details, Share, Copy, Edit and Receive money. */
export function PayCard({ view, account }: { view: Overview; account: Account }) {
  const p = payOf(view, account.id);
  const [edit, setEdit] = useState(false);
  const [show, setShow] = useState(false);
  const [note, setNote] = useState('');
  const [qr, setQr] = useState(false);
  if (edit || !p) {
    return edit ? <PayForm account={account} item={p} done={() => setEdit(false)} /> : (
      <section className="pay-card empty" aria-labelledby="pay-h"><h2 id="pay-h"><Landmark className="hi" aria-hidden="true" />Payment details</h2>
        <p className="help">Keep the account number, IFSC and UPI ID here to share them with one tap, and to show a QR when someone pays you.</p>
        <button type="button" data-pay-add onClick={() => setEdit(true)}>Add payment details</button></section>
    );
  }
  const d = p.data;
  const copy = (what: string, v: string): void => void navigator.clipboard.writeText(v).then(() => setNote(`${what} copied.`), () => setNote('Could not copy here.'));
  const row = (label: string, value: string, shown = value, what = label) => value ? (
    <div className="pay-row"><dt>{label}</dt><dd><span data-pay={what}>{shown}</span><button type="button" className="icon plain-button" onClick={() => copy(what, value)}><Copy size={16} aria-hidden="true" /><span className="sr">Copy {what}</span></button></dd></div>
  ) : null;
  return (
    <section className="pay-card" aria-labelledby="pay-h" data-pay-card>
      <div className="head"><h2 id="pay-h"><Landmark className="hi" aria-hidden="true" />Payment details</h2><button type="button" className="plain-button" onClick={() => setEdit(true)}><Pencil size={16} aria-hidden="true" /> Edit</button></div>
      <dl>
        {row('Name', d.holder)}{row('Bank', d.bank)}
        {d.number ? <div className="pay-row"><dt>Account number</dt><dd><span data-pay="Account number">{show ? d.number : masked(d.number)}</span>
          <button type="button" className="icon plain-button" aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}<span className="sr">{show ? 'Hide' : 'Show'} the account number</span></button>
          <button type="button" className="icon plain-button" onClick={() => copy('Account number', d.number)}><Copy size={16} aria-hidden="true" /><span className="sr">Copy the account number</span></button></dd></div> : null}
        {row('IFSC', d.ifsc)}{row('Branch', d.branch)}{row('UPI ID', d.upi)}
      </dl>
      <div className="row tight pay-actions">
        <button type="button" className="main" data-pay-share onClick={() => void shareText(payText(d, account.name), `Payment details: ${account.name}`).then(setNote)}><Share2 size={18} aria-hidden="true" /> Share details</button>
        {d.upi ? <button type="button" aria-expanded={qr} data-pay-receive onClick={() => setQr(!qr)}><QrIcon size={18} aria-hidden="true" /> Receive money</button> : null}
      </div>
      {note ? <p className="soft" role="status">{note}</p> : null}
      {qr ? <ReceiveBox view={view} only={account.id} /> : null}
    </section>
  );
}

/* the usual slips (owner's problem log 9 Dec 2026): spaces or dashes inside, small letters, and the letter O typed for the zero */
export const fixIfsc = (t: string): string => { const c = t.replace(/[\s-]/g, '').toUpperCase(); return c.length === 11 && c[4] === 'O' ? c.slice(0, 4) + '0' + c.slice(5) : c; };

type Draft = { holder: string; bank: string; number: string; ifsc: string; upi: string; branch: string };
function PayForm({ account, item, done }: { account: Account; item?: ExtraOf<'payinfo'>; done: () => void }) {
  const [f, setF] = useState<Draft>(() => item ? { ...item.data } : { holder: '', bank: account.name, number: '', ifsc: '', upi: '', branch: '' });
  const job = useJob();
  /* the branch of a full IFSC, looked up as soon as it is typed (owner 9 Dec 2026); empty Bank and Branch boxes are filled in */
  const [found, setFound] = useState<{ code: string; b: Branch | null | 'offline' } | null>(null);
  const code = fixIfsc(f.ifsc);
  /* what was filled in from an IFSC, so a corrected code replaces it; and the version the form was opened with */
  const filled = useRef({ bank: '', branch: '' });
  const [opened] = useState(item);
  useEffect(() => {
    if (!isIfsc(code) || found?.code === code) return;
    let live = true;
    lookupIfsc(code).then((b) => {
      if (!live) return;
      setFound({ code, b });
      if (!b) return;
      const was = filled.current;
      const branch = [b.branch, b.place].filter(Boolean).join(', ');
      filled.current = { bank: b.bank, branch };
      /* saved words that belong to the old code, and were not typed again */
      const moved = !!opened?.data.ifsc && code !== opened.data.ifsc;
      setF((x) => ({
        ...x,
        bank: !x.bank.trim() || x.bank.trim() === account.name || x.bank === was.bank || (moved && x.bank === opened!.data.bank) ? b.bank : x.bank,
        branch: !x.branch.trim() || x.branch === was.branch || (moved && x.branch === opened!.data.branch) ? branch : x.branch,
      }));
    }, () => live && setFound({ code, b: 'offline' }));
    return () => { live = false; };
  }, [code]);
  const branchLine = found && found.code === code ? (found.b === 'offline' ? <p className="help" data-ifsc-found="offline">The branch could not be looked up now (no internet). You can type it yourself.</p>
    : found.b ? <p className="ifsc-found" data-ifsc-found="yes" role="status"><strong>{found.b.bank}</strong>, {[found.b.branch, found.b.place, found.b.state].filter(Boolean).join(', ')}<small>{[found.b.neft && 'NEFT', found.b.rtgs && 'RTGS', found.b.imps && 'IMPS', found.b.upi && 'UPI'].filter(Boolean).join(' · ')}</small></p>
    : <p className="problem" data-ifsc-found="no" role="status">No bank branch has this IFSC in the list. Check the code on your cheque book or passbook.</p>) : null;
  const field = (k: keyof Draft, label: string, help?: string, mode?: 'numeric' | 'email') => (
    <div className="field"><label htmlFor={'pay-' + k}>{label}</label><input id={'pay-' + k} name={'pay' + k} inputMode={mode} autoCapitalize={k === 'ifsc' ? 'characters' : 'off'} autoComplete="off" spellCheck={false}
      value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />{help ? <p className="help">{help}</p> : null}</div>
  );
  const save = (): void => void job.run('Saving…', async () => {
    const data: PayInfo = { account: account.id, holder: f.holder.trim(), bank: f.bank.trim(), number: f.number.replace(/\s/g, ''), ifsc: fixIfsc(f.ifsc), upi: f.upi.trim(), branch: f.branch.trim() };
    if (data.number && !/^\d{6,18}$/.test(data.number)) throw new PlainError('The account number should be 6 to 18 digits.');
    if (data.ifsc && !isIfsc(data.ifsc)) throw new PlainError('An IFSC has 11 characters: 4 letters, a zero, then 6 letters or digits, such as SBIN0001234.');
    if (data.upi && !isUpi(data.upi)) throw new PlainError('A UPI ID looks like name@bank, such as asha.rai@oksbi or 9876543210@paytm.');
    if (!data.holder && !data.number && !data.upi) throw new PlainError('Type at least the name, the account number or the UPI ID.');
    saved(await apply(newId(), [opened ? { do: 'extra.edit', id: opened.id, rev: opened.rev, fields: { kind: 'payinfo', data } } :{ do: 'extra.add', id: newId(), fields: { kind: 'payinfo', data } }]));
    say('Payment details saved.');
    refresh();
    done();
  });
  const remove = (): void => void job.run('', async () => {
    if (opened) saved(await apply(newId(), [{ do: 'extra.trash', id: opened.id, rev: opened.rev }]));
    say('Payment details removed.');
    refresh();
    done();
  });
  return (
    <section className="pay-card auto-form" aria-labelledby="pay-h" data-pay-form><h2 id="pay-h"><Landmark className="hi" aria-hidden="true" />Payment details</h2>
      {field('holder', 'Name on the account')}{field('bank', 'Bank')}{field('number', 'Account number', undefined, 'numeric')}
      {field('ifsc', 'IFSC', 'On your cheque book or passbook, such as SBIN0001234. The bank and branch are filled in from it.')}{branchLine}{field('branch', 'Branch (optional)')}
      {field('upi', 'UPI ID', 'In your UPI app, under your profile, such as asha.rai@oksbi.', 'email')}
      <p className="help">These stay on this phone and in your backups. Lock your backups with a password if you keep account numbers here.</p>
      <div className="row"><button type="button" className="main" onClick={save}>Save</button><button type="button" onClick={done}>Cancel</button>{item ? <button type="button" className="plain-button" onClick={remove}>Remove</button> : null}</div>
      <Busy text={job.busy} /><Problem text={job.problem} />
    </section>
  );
}

/* The QR as a picture to share: white card, the QR, the name, the UPI ID and the amount. */
async function qrPicture(link: string, lines: string[]): Promise<Blob> {
  const rows = (await loadQR())(link, 'raw', { ecc: 'medium', border: 4 });
  const cell = 10, size = rows.length * cell, w = size + 80, h = size + 80 + lines.length * 34;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#000';
  rows.forEach((row, r) => row.forEach((on, k) => { if (on) x.fillRect(40 + k * cell, 40 + r * cell, cell, cell); }));
  x.textAlign = 'center';
  lines.forEach((t, i) => { x.font = i ? '24px sans-serif' : 'bold 28px sans-serif'; x.fillStyle = i ? '#333' : '#000'; x.fillText(t, w / 2, size + 76 + i * 34); });
  return new Promise((ok) => c.toBlob((b) => ok(b!), 'image/png'));
}

export function ReceivePage({ view }: { view: Overview }) {
  const has = view.accounts.some((a) => a.state === 'live' && payOf(view, a.id)?.data.upi);
  if (!has) {
    return (<><h1 tabIndex={-1}>Receive money</h1>
      <p className="lead">Add your UPI ID to a bank or wallet account first: open the account, then Payment details. Then this page shows a QR anyone can scan to pay you.</p>
      <a className="button main" href="#/accounts">Open accounts</a>
      <PartnerTip kind="upi" /></>);
  }
  return (<><h1 tabIndex={-1}>Receive money</h1>
    <p className="lead">The person paying scans this QR with any UPI app (GPay, PhonePe, Paytm, BHIM or a bank app). Made on this phone; nothing is sent anywhere.</p>
    <ReceiveBox view={view} only={new URLSearchParams(location.hash.split('?')[1] ?? '').get('account') ?? ''} pick />
    <PartnerTip kind="upi" /></>);
}

/* The QR with an optional amount and note; on the account page (only that account) or the Receive money page (pick one). */
export function ReceiveBox({ view, only, pick = false }: { view: Overview; only: string; pick?: boolean }) {
  const { currency } = view.settings;
  const withUpi = view.accounts.filter((a) => a.state === 'live' && payOf(view, a.id)?.data.upi && (pick || a.id === only));
  const asked = only;
  const [account, setAccount] = useState(withUpi.some((a) => a.id === asked) ? asked : withUpi[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const p = payOf(view, account)?.data;
  const a = view.byId.get(account);
  /* UPI takes only rupees, so a budget in another currency makes the QR without an amount */
  const rupees = currency === 'INR';
  const read = rupees && amount.trim() ? readMoney(amount, currency) : 0;
  const bad = read === null;
  const paise = read ?? 0;
  const name = p?.holder || view.settings.name;
  const link = p && !bad ? upiLink({ upi: p.upi, name, amount: paise, note }) : '';
  const [qrReady, setQrReady] = useState(!!encodeQR);
  useEffect(() => { if (!encodeQR) void loadQR().then(() => setQrReady(true)); }, []);
  const qr = useMemo(() => {
    if (!link || !qrReady || !encodeQR) return null;
    const rows = encodeQR(link, 'raw', { ecc: 'medium', border: 4 });
    let d = '';
    rows.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
    return { size: rows.length, d };
  }, [link, qrReady]);
  if (!withUpi.length) return null;
  return (
    <div className="receive-box" data-receive>
      <div className="receive">
        <div className="receive-form">
          {withUpi.length > 1 ? <div className="field"><label htmlFor="rc-acc">Into</label><select id="rc-acc" name="rcacc" value={account} onChange={(e) => setAccount(e.target.value)}>{withUpi.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div> : null}
          {rupees ? <div className="field"><label htmlFor="rc-amount">Amount (optional)</label><input id="rc-amount" name="rcamount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Let them type it" />
            {bad ? <p className="problem" role="alert">Type the amount as a number, such as 500.</p> : null}</div> : null}
          <div className="field"><label htmlFor="rc-note">Note (optional)</label><input id="rc-note" name="rcnote" maxLength={50} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Such as Rent December" /></div>
        </div>
        {qr && p ? (
          <figure className="qr-card" data-receive-qr={p.upi}>
            <svg className="qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={`UPI QR to pay ${name}${paise ? ' ' + showMoney(paise, currency) : ''}`} shapeRendering="crispEdges"><rect width={qr.size} height={qr.size} fill="#fff" /><path d={qr.d} fill="#000" /></svg>
            <figcaption><strong>{name}</strong><span>{p.upi}</span>{paise ? <b data-receive-amount>{showMoney(paise, currency)}</b> : null}{note ? <small>{note}</small> : null}</figcaption>
          </figure>
        ) : null}
      </div>
      <div className="row tight recv-actions">
        <button type="button" className="main" data-receive-share disabled={bad} onClick={() => void qrPicture(link, [name, p!.upi, ...(paise ? ['Amount ' + showMoney(paise, currency)] : []), ...(note ? [note] : [])]).then((b) => giveFile(`Pay ${name}.png`, b, 'image/png')).then((r) => setMsg(r.given ? '' : r.text))}><Share2 size={18} aria-hidden="true" /> Share the QR</button>
        <button type="button" onClick={() => void navigator.clipboard.writeText(p!.upi).then(() => setMsg('UPI ID copied.'), () => setMsg('Could not copy here.'))}><Copy size={18} aria-hidden="true" /> Copy UPI ID</button>
        <a className="button" data-receive-got href={`#/new?tab=income&account=${account}${paise ? `&say=${encodeURIComponent(`received ${plainMoney(paise, currency)} in ${a?.name ?? ''}`)}` : ''}`}><Check size={18} aria-hidden="true" /> Got it? Add as income</a>
      </div>
      {msg ? <p className="soft" role="status">{msg}</p> : null}
      <p className="help">Check in your bank or UPI app that the money has arrived before you treat it as received.</p>
    </div>
  );
}

/* Loans, cards, and money lent or borrowed, with a debt thread for each one. */
import { ChevronRight, Download, Handshake, History, Printer, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { apply, db, newId } from '../core/db';
import { threadOf, type ExtraOf, type Thread } from '../core/extras';
import { groupOf, OPENING, RuleError, type Account } from '../core/model';
import { hidden, readMoney, setHidden, showDate, showMoney, today } from '../core/money';
import { listBills, type Overview } from '../core/read';
import { choices, DEBTS, hasThread, KIND_NAMES, shown, typeName } from './entry';
import { threadCsv } from './files';
import { Mark, WhatsAppMark } from './icons';
import { PayoffPlanner } from './Payoff';
import { askText, settleUp, type Side } from '../core/settle';
import type { PayInfo } from '../core/extras';
import { Amount, Busy, count, giveFile, Loading, Money, Problem, saved, say, Text, useData, useJob, When } from './kit';


export function DebtsPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const left = (a: Account): number => shown(a, view.balances.get(a.id) ?? 0);
  const list = (title: string, types: string[]) => {
    const all = choices(view.accounts, (a) => types.includes(a.type), '').concat(view.accounts.filter((a) => a.hidden && types.includes(a.type) && left(a)));
    return (
      <section className="list" aria-label={title}><h2><span>{title}</span><Amount n={all.reduce((n, a) => n + (a.apart ? 0 : left(a)), 0)} currency={currency} /></h2>
        {all.length ? <ul className="rows">{all.map((a) => (
          <li key={a.id}><a className="item" href={'#/debt/' + a.id} data-debt={a.name}><Mark name={a.name} from={a.from} type={a.type} look={a.look} /><span className="text"><strong>{a.name}</strong><small>{a.name === typeName(a.type) ? '' : typeName(a.type)}</small></span>
            <Amount n={left(a)} currency={currency} /><ChevronRight size={18} aria-hidden="true" className="go" /></a></li>))}</ul> : <p className="empty">Nothing here.</p>}
      </section>
    );
  };
  return (
    <>
      <h1 tabIndex={-1}>Loans and lending</h1>
      <p className="lead">Open one to see what was added, what was paid and what is left.</p>
      {list('What you owe', DEBTS)}
      {list('What is owed to you', ['lent', 'waiting'])}
      <SettleUp view={view} />
      <PayoffPlanner view={view} owed={view.accounts.filter((a) => a.state === 'live' && ['loan', 'card', 'borrowed'].includes(a.type)).map((a) => ({ a, left: left(a) })).filter((x) => x.left > 0)} />
      <section aria-labelledby="d-add"><h2 id="d-add"><UserPlus className="hi" aria-hidden="true" />Add a loan or person</h2>
        <p>Use one account for each loan and person. Keep money lent and borrowed in separate accounts, even for the same person.</p>
        <div className="row"><a className="button main" href="#/lists?list=D">Choose from the list</a><a className="button" href="#/add-account?type=loan">Add a loan</a><a className="button" href="#/add-account?type=lent">Add someone I lent to</a><a className="button" href="#/add-account?type=borrowed">Add someone I borrowed from</a></div>
      </section>
    </>
  );
}

export function DebtPage({ view, id }: { view: Overview; id: string }) {
  const a = view.byId.get(id);
  const { currency } = view.settings;
  const now = today();
  const d = useData(async () => {
    const bills = view.extras.filter((x) => x.kind === 'repeat' && x.accounts.includes(id));
    const first = bills.reduce((x, b) => (b.kind === 'repeat' && b.data.start < x ? b.data.start : x), now);
    return {
      entries: await db.entries.where('accounts').equals(id).toArray(),
      dates: bills.length ? (await listBills(first, now)).filter((b) => b.repeat.accounts.includes(id) && (b.status === 'open' || b.status === 'part') && b.date < now) : [],
    };
  }, [id, view, now]);
  if (!hasThread(a)) return <><h1 tabIndex={-1}>Not found</h1><p>It may be in Trash.</p><a className="button" href="#/debts">Open loans and lending</a></>;
  if (!d) return <Loading />;
  const lent = groupOf(a.type) === 'own';
  const past = view.extras.filter((x): x is ExtraOf<'past'> => x.kind === 'past' && x.data.account === id);
  const t = threadOf(a, d.entries, past, (x) => view.byId.get(x));
  const opening = d.entries.some((e) => e.state === 'live' && e.accounts.includes(OPENING));
  const what = (r: Thread['rows'][number]): string => (r.past ? 'Earlier payment, for history only' : r.entry!.payee || KIND_NAMES[r.entry!.kind]);
  const cell = (n: number) => (n ? <Amount n={n} currency={currency} /> : <span className="soft">–</span>);
  const heads = ['Date', 'Details', 'Added', 'Paid', 'Off the balance', 'Interest and fees', 'Balance left'];
  const rows = [...t.rows].reverse();
  return (
    <div className="thread">
      <p className="crumb">{typeName(a.type)}</p>
      <div className="head"><h1 tabIndex={-1}>{a.name}</h1><a className="button noprint" href={'#/account/' + id}>Open account</a></div>
      <section className="hero">
        <p>{lent ? (t.left < 0 ? 'You owe them' : 'Owed to you') : t.left < 0 ? 'They owe you' : 'You owe'}</p>
        <p className="huge" data-left={t.left}><Amount n={Math.abs(t.left)} currency={currency} /></p>
        <dl>
          <div><dt>{lent ? 'Paid back, with interest' : 'Total paid'}</dt><dd data-paid={t.paid}><Amount n={t.paid} currency={currency} /></dd></div>
          <div><dt>Off the balance</dt><dd data-off={t.off}><Amount n={t.off} currency={currency} /></dd></div>
          <div><dt>{lent ? 'Interest received' : 'Interest and fees'}</dt><dd data-cost={t.cost}><Amount n={t.cost} currency={currency} /></dd></div>
        </dl>
      </section>
      <p className="soft">These totals {opening && !lent ? 'cover payments since you started using NSBudget' : 'come from your real entries'}. Interest and fees include only amounts added as part of a payment.{t.pastPaid ? ` Earlier payments added for history: ${showMoney(t.pastPaid, currency)}, including ${showMoney(t.pastCost, currency)} in interest and fees. They do not change any balance or total above.` : ''}</p>
      {d.dates.length ? <p className="notice news urgent" data-missed={d.dates.length}><span>{count(d.dates.length, 'payment date has', 'payment dates have')} passed and {d.dates.length === 1 ? 'is' : 'are'} not marked.</span> <a href="#/bills">Open bills</a></p> : null}
      <div className="row noprint">
        {lent ? <>
          {a.type === 'lent' ? <><a className="button main" href={'#/new?what=back&account=' + id}>Money paid back</a><a className="button" href={'#/new?what=lost&account=' + id}>Will not be paid back</a></> : null}
        </> : a.type === 'advance' ? <a className="button main" href={'#/new?what=earned&account=' + id}>I earned some of this</a>
          : <a className="button main" href={'#/bill/new?account=' + id}>Plan repeating payments</a>}
      </div>

      <section className="bare" aria-labelledby="t-rows"><h2 id="t-rows"><History className="hi" aria-hidden="true" />What happened</h2>
        {rows.length ? (
          <table className="cards"><thead><tr>{heads.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 300).map((r) => (
              <tr key={r.id} data-row={r.id}>
                <td data-l="Date">{showDate(r.date)}</td>
                <th scope="row" data-l="Details">{r.entry ? <a href={r.entry.kind === 'opening' && r.entry.lines.length === 2 ? `#/account/${id}/edit` : '#/entry/' + r.entry.id}>{what(r)}</a> : what(r)}
                  {r.entry?.needsDetails ? <em className="tag">Needs details</em> : null}{r.entry?.note || r.past?.data.note ? <small>{r.entry?.note ?? r.past?.data.note}</small> : null}
                  {r.past ? <PastDelete item={r.past} /> : null}</th>
                <td data-l="Added">{cell(r.more)}</td><td data-l="Paid">{cell(r.paid)}</td><td data-l="Off the balance">{cell(r.off)}</td><td data-l="Interest and fees">{cell(r.cost)}</td>
                <td data-l="Balance left">{r.past ? <span className="soft">–</span> : <Amount n={r.left} currency={currency} />}</td>
              </tr>))}</tbody></table>
        ) : <p className="empty">Nothing yet.</p>}
        {rows.length > 300 ? <p className="soft">Showing the latest 300 of {rows.length.toLocaleString('en-IN')}. The saved file has all of them.</p> : null}
      </section>

      <div className="row noprint">
        <button type="button" onClick={() => print()}><Printer size={18} aria-hidden="true" /> Print</button>
        <button type="button" onClick={() => void giveFile(`NSBudget-${a.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}-${now}.csv`, threadCsv(t, currency, what), 'text/csv').then((r) => say(r.text))}><Download size={18} aria-hidden="true" /> Save as a spreadsheet (CSV)</button>
      </div>
      <p className="help noprint">Printed pages and CSV files are not encrypted. Keep them private.</p>
      {['loan', 'borrowed', 'card', 'lent'].includes(a.type) ? <PastForm account={id} currency={currency} lent={lent} /> : null}
    </div>
  );
}

function PastDelete({ item }: { item: ExtraOf<'past'> }) {
  const job = useJob();
  return (
    <>
      <button type="button" className="link noprint" disabled={!!job.busy} onClick={() => void job.run('', async () => {
        const batch = newId();
        saved(await apply(batch, [{ do: 'extra.trash', id: item.id, rev: item.rev }]));
        say('Moved to Trash.', batch);
      })}><Trash2 size={16} aria-hidden="true" /> Move to Trash<span className="sr">: payment from {showDate(item.data.date)}</span></button>
      <Problem text={job.problem} />
    </>
  );
}

function PastForm({ account, currency, lent }: { account: string; currency: string; lent: boolean }) {
  const [date, setDate] = useState('');
  const [paid, setPaid] = useState('');
  const [cost, setCost] = useState('');
  const [note, setNote] = useState('');
  const job = useJob();
  return (
    <details className="more noprint"><summary>Add an older payment (optional)</summary>
      <p>Use this only for payments made before you started using NSBudget. They are for history only, and do not change your bank balance, spending or what is {lent ? 'owed to you' : 'owed'}.</p>
      <form onSubmit={(e) => {
        e.preventDefault();
        void job.run('Saving…', async () => {
          const p = readMoney(paid, currency);
          const c = cost.trim() ? readMoney(cost, currency, true) : 0;
          if (!date) throw new RuleError('Choose the date.');
          if (p === null) throw new RuleError('Type the amount paid.');
          if (c === null || c > p) throw new RuleError('Check the interest and fees. They cannot be more than the amount paid.');
          saved(await apply(newId(), [{ do: 'extra.add', id: newId(), fields: { kind: 'past', data: { account, date, paid: p, cost: c, note: note.trim() } } }]));
          setDate('');
          setPaid('');
          setCost('');
          setNote('');
          say('Added to the history.');
        });
      }}>
        <div className="grid">
          <When label="Date it was paid" name="pastdate" max={today()} value={date} set={setDate} />
          <Money label="Amount paid" name="pastpaid" currency={currency} value={paid} set={setPaid} />
          <Money label="Interest and fees in it (optional)" name="pastcost" currency={currency} value={cost} set={setCost} />
          <Text label="Note (optional)" name="pastnote" maxLength={500} value={note} set={setNote} />
        </div>
        <Busy text={job.busy} /><Problem text={job.problem} />
        <button disabled={!!job.busy}>Add to history</button>
      </form>
    </details>
  );
}

/* Settle up with friends (work list E7, 9 Dec 2026): one figure per person across split bills and money borrowed, with a
   message (and UPI link) to ask for it. Nothing is sent by itself: WhatsApp opens with the message for the person to send. */
function SettleUp({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const sides: Side[] = view.accounts.filter((a) => a.type === 'lent' || a.type === 'borrowed').map((a) => ({ id: a.id, name: a.name, type: a.type as Side['type'], left: shown(a, view.balances.get(a.id) ?? 0) }));
  const people = settleUp(sides);
  if (!people.length) return null;
  const pay = view.extras.find((x): x is ExtraOf<'payinfo'> => x.kind === 'payinfo' && x.state === 'live' && !!(x.data as PayInfo).upi);
  const me = pay ? { name: pay.data.holder || view.settings.name, upi: pay.data.upi } : null;
  /* the message carries the real figure, even while amounts are hidden on the screen */
  const money = (n: number): string => {
    const was = hidden();
    setHidden(false);
    const text = showMoney(n, currency);
    setHidden(was);
    return text;
  };
  /* the account on the side of what is owed, not just the first one */
  const pick = (ids: string[], type: string): string => sides.filter((s) => ids.includes(s.id) && s.type === type).sort((a, b) => b.left - a.left)[0]?.id ?? ids[0]!;
  return (
    <section aria-labelledby="d-settle" data-settle>
      <h2 id="d-settle"><Handshake className="hi" aria-hidden="true" />Settle up with friends</h2>
      <p className="soft">Shares of split bills and money borrowed, added up for each person.{me ? '' : ' Add your UPI ID to a bank account to put a payment link in the message.'}</p>
      <ul className="plain settle-list">{people.map((p) => {
        const text = askText(p, me, money);
        return (
          <li key={p.key} data-person={p.name}>
            <div className="between"><strong>{p.name}</strong><span className={p.net > 0 ? 'in' : 'out'}>{p.net > 0 ? 'owes you ' : 'you owe '}<Amount n={Math.abs(p.net)} currency={currency} /></span></div>
            <div className="row tight">
              {p.net > 0 ? <a className="button" data-settle-ask href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noopener noreferrer"><WhatsAppMark /> Ask on WhatsApp</a> : null}
              {p.net > 0 ? <button type="button" onClick={() => void navigator.clipboard.writeText(text).then(() => say('Message copied.'), () => say('Could not copy here.'))}>Copy message</button> : null}
              <a className="button" href={'#/debt/' + pick(p.accounts, p.net > 0 ? 'lent' : 'borrowed')}>Record a payment</a>
            </div>
          </li>);
      })}</ul>
    </section>
  );
}

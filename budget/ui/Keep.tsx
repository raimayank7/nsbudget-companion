/* Planning, part 2 (owner 6 Dec 2026): documents and renewals with a photo, gold by weight, and spending rules (with a Home card).
   Nothing here adds entries. Documents and rules are automatic items (how doc / limit); gold is a holding with its karat. */
import { Coins, FileText, Scale } from 'lucide-react';
import { PlainError } from '../core/model';
import { useState } from 'react';
import { expiryOf, rulesOf, type Auto } from '../core/auto';
import { apply, db, getDevice, newId, setDevice, type Command } from '../core/db';
import type { ExtraOf } from '../core/extras';
import { saveFiles } from '../core/files';
import type { Account } from '../core/model';
import { plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import { periodOf, periodRange } from '../core/period';
import type { Overview } from '../core/read';
import { AttachPart, noPending, type Pending } from './Attach';
import { Gullu } from './Gullu';
import { Busy, Problem, refresh, saved, say, useData, useJob } from './kit';

const items = (view: Overview, how: Auto['how']): ExtraOf<'auto'>[] => view.extras.filter((x): x is ExtraOf<'auto'> => x.kind === 'auto' && x.state === 'live' && x.data.how === how);
const money = (n: number | undefined, currency: string): string => (n ? plainMoney(n, currency) : '');
/* the person's own month, as budgets use */
const monthStart = (d: string): string => periodRange(periodOf(d))[0];
/* Empty means no amount. Text that cannot be read stops the save, so an amount is never erased by mistake. */
const optional = (text: string, currency: string): number => {
  if (!text.trim()) return 0;
  const n = readMoney(text, currency, true);
  if (n === null) throw new PlainError('Type the amount as a number, or leave it empty.');
  return n;
};

/* Home: spending rules that are near or over their limit this month. */
export function RuleCards({ view }: { view: Overview }) {
  const rules = items(view, 'limit').filter((x) => x.data.on);
  const d = useData(async () => (rules.length ? rulesOf(rules, await db.entries.where('[state+date]').between(['live', monthStart(today())], ['live', today()], true, true).toArray(), (id) => view.byId.get(id)?.type === 'expense') : []), [view.extras]);
  const shown = (d ?? []).filter((r) => r.near);
  if (!shown.length) return null;
  const { currency } = view.settings;
  return (
    <section aria-labelledby="h-rules" data-rules><div className="head"><h2 id="h-rules">{shown.some((r) => r.over) ? <Gullu mood="worry" size={34} /> : null}Spending rules</h2><a href="#/planning">See all</a></div>
      <ul className="bars">{shown.map((r) => (
        <li key={r.auto.id} data-rule={r.auto.data.name}><a href="#/planning"><span>{r.auto.data.name}{r.over ? ' · over the limit' : ' · close to the limit'}</span><span className={r.over ? 'bad' : 'near'}>{showMoney(r.spent, currency)} of {showMoney(r.limit, currency)}</span></a>
          <progress max={1} value={Math.min(1, r.spent / r.limit)} aria-hidden="true" /></li>))}</ul>
    </section>
  );
}

type Doc = { id: string; rev: string; name: string; end: string; months: string; before: string; amount: string; files: Pending };
type Rule = { id: string; rev: string; name: string; other: string; match: string; amount: string };
type Gold = { id: string; rev: string; name: string; account: string; grams: string; karat: '24' | '22' | '18' | '14'; cost: string };

export function KeepParts({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const job = useJob();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [rule, setRule] = useState<Rule | null>(null);
  const [gold, setGold] = useState<Gold | null>(null);
  const [rate, setRate] = useState('');
  const live = view.accounts.filter((a) => a.state === 'live');
  const spendCats = live.filter((a) => a.type === 'expense');
  const golds = view.extras.filter((x): x is ExtraOf<'holding'> => x.kind === 'holding' && x.state === 'live' && !!x.data.karat);
  const goldAccounts = live.filter((a) => a.type === 'investment');
  const last = useData(() => getDevice<{ rate: number; date: string }>('gold-rate'), [view.extras]);
  const now = today();
  const states = useData(async () => {
    const rules = items(view, 'limit');
    return rules.length ? rulesOf(rules, await db.entries.where('[state+date]').between(['live', monthStart(now)], ['live', now], true, true).toArray(), (id) => view.byId.get(id)?.type === 'expense') : [];
  }, [view.extras]);
  const remove = (x: { id: string; rev: string }, text: string): void => void job.run('', async () => { saved(await apply(newId(), [{ do: 'extra.trash', id: x.id, rev: x.rev }])); say(text); refresh(); });
  const put = (id: string, rev: string, data: Auto): Command => (rev ? { do: 'extra.edit', id, rev, fields: { kind: 'auto', data } } : { do: 'extra.add', id, fields: { kind: 'auto', data } });

  const saveDoc = (): void => void job.run('Saving…', async () => {
    if (!doc) return;
    if (!doc.name.trim()) throw new PlainError('Type a name, for example Car insurance.');
    if (!doc.end) throw new PlainError('Choose the expiry or renewal date.');
    const data: Auto = { name: doc.name.trim().slice(0, 80), how: 'doc', account: '', on: true, start: today() < doc.end ? today() : doc.end, end: doc.end, before: Math.min(365, Math.max(0, parseInt(doc.before || '30', 10) || 0)) };
    const months = parseInt(doc.months, 10) || 0;
    if (months) data.months = Math.min(600, months);
    const amount = optional(doc.amount, currency);
    if (amount) data.amount = amount;
    saved(await apply(newId(), [put(doc.id, doc.rev, data)]));
    /* keep the new revision, so Save can be pressed again if the photos fail */
    const row = await db.extras.get(doc.id);
    if (row) setDoc({ ...doc, rev: row.rev });
    await saveFiles(doc.id, doc.files.add, doc.files.remove);
    say('Saved. Home reminds you before it is due.');
    setDoc(null);
    refresh();
  });
  const saveRule = (): void => void job.run('Saving…', async () => {
    if (!rule) return;
    const amount = readMoney(rule.amount, currency) ?? 0;
    if (!rule.other && !rule.match.trim()) throw new PlainError('Choose a category, or type a shop name, or both.');
    if (!amount) throw new PlainError('Type the most you want to spend in a month.');
    const typed = rule.name.trim() || rule.match.trim();
    const name = (typed ? typed.charAt(0).toUpperCase() + typed.slice(1) : '') || view.byId.get(rule.other)?.name || 'Spending rule';
    const data: Auto = { name: name.slice(0, 80), how: 'limit', account: '', on: true, start: today(), amount };
    if (rule.other) data.other = rule.other;
    if (rule.match.trim()) data.match = rule.match.trim().slice(0, 40);
    saved(await apply(newId(), [put(rule.id, rule.rev, data)]));
    say('Saved. Home warns you when spending gets close to it.');
    setRule(null);
    refresh();
  });
  const saveGold = (): void => void job.run('Saving…', async () => {
    if (!gold) return;
    if (!/^\d{1,6}(\.\d{1,3})?$/.test(gold.grams.trim()) || !(parseFloat(gold.grams) > 0)) throw new PlainError('Type the weight in grams, for example 10 or 8.5.');
    const commands: Command[] = [];
    let account = gold.account;
    if (!account) {
      account = newId();
      commands.push({ do: 'account.add', id: account, fields: { name: 'Gold', type: 'investment', currency, from: '', locked: false, hidden: false, note: '' } });
    }
    const karat = Number(gold.karat) as 24 | 22 | 18 | 14;
    const r = last?.rate ?? 0;
    const value = r ? Math.round((parseFloat(gold.grams) * r * karat) / 24) : 0;
    const cost = optional(gold.cost, currency);
    /* no rate on this device (new phone or restore): keep the saved value, scaled to a changed weight or purity */
    const old = golds.find((x) => x.id === gold.id)?.data;
    const weight = old ? parseFloat(old.units || '0') * old.karat! : 0;
    const kept = old && weight ? Math.round((old.value * parseFloat(gold.grams) * karat) / weight) : 0;
    const data = { account, name: (gold.name.trim() || `${karat}K gold`).slice(0, 80), from: old?.from ?? '', units: gold.grams.trim(), cost, value: value || kept || cost, date: !r && old ? old.date : today(), karat };
    commands.push(gold.rev ? { do: 'extra.edit', id: gold.id, rev: gold.rev, fields: { kind: 'holding', data } } : { do: 'extra.add', id: gold.id, fields: { kind: 'holding', data } });
    saved(await apply(newId(), commands));
    say(r ? 'Saved, valued at the last gold rate.' : 'Saved. Type today\'s gold rate to value it.');
    setGold(null);
    refresh();
  });
  const revalue = (): void => void job.run('Saving…', async () => {
    const r = readMoney(rate, currency) ?? 0;
    if (!r) throw new PlainError('Type today\'s rate for 1 gram of 24 carat gold.');
    const commands: Command[] = golds.map((x) => ({ do: 'extra.edit', id: x.id, rev: x.rev, fields: { kind: 'holding', data: { ...x.data, value: Math.round((parseFloat(x.data.units || '0') * r * x.data.karat!) / 24), date: today() } } }));
    if (commands.length) saved(await apply(newId(), commands));
    await setDevice('gold-rate', { rate: r, date: today() });
    say(commands.length ? `Gold valued at ${showMoney(r, currency)} a gram (24K).` : 'Rate saved.');
    setRate('');
    refresh();
  });
  const field = <T,>(v: T, setV: (x: T) => void, k: keyof T & string, label: string, type = 'text', mode?: 'decimal' | 'numeric') => (
    <div className="field"><label htmlFor={'kp-' + k}>{label}</label><input id={'kp-' + k} name={'kp' + k} type={type} inputMode={mode} value={v[k] as string} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>
  );
  /* one form at a time: they use the same field ids */
  const closeForms = (): void => { setDoc(null); setRule(null); setGold(null); };
  const pick = (label: string, value: string, list: Account[], change: (v: string) => void, none: string) => (
    <div className="field"><label htmlFor="kp-pick">{label}</label><select id="kp-pick" name="kppick" value={value} onChange={(e) => change(e.target.value)}><option value="">{none}</option>{list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
  );
  const docs = items(view, 'doc').sort((a, b) => (expiryOf(a.data, now) < expiryOf(b.data, now) ? -1 : 1));
  return (
    <>
      <section aria-labelledby="kp-d"><h2 id="kp-d"><FileText className="hi" aria-hidden="true" />Documents and renewals</h2>
        <p className="help">Insurance, vehicle PUC, passport, driving licence, warranties: Home reminds you before the date. Keep a photo of each.</p>
        <ul className="auto-list">{docs.map((x) => { const end = expiryOf(x.data, now); return (
          <li key={x.id} data-doc={x.data.name}><span><strong>{x.data.name}</strong><small>{end < now ? 'Expired ' : 'Due '}{showDate(end)}{x.data.months ? ` · renews every ${x.data.months === 12 ? 'year' : x.data.months + ' months'}` : ''}{x.data.amount ? ` · ${showMoney(x.data.amount, currency)}` : ''}</small></span>
            <span className="row tight"><button type="button" onClick={() => { closeForms(); setDoc({ id: x.id, rev: x.rev, name: x.data.name, end: x.data.end ?? '', months: String(x.data.months ?? ''), before: String(x.data.before ?? 30), amount: money(x.data.amount, currency), files: noPending() }); }}>Edit<span className="sr"> {x.data.name}</span></button>
              <button type="button" className="plain-button" onClick={() => remove(x, 'Deleted.')}>Delete<span className="sr"> {x.data.name}</span></button></span></li>); })}</ul>
        {doc ? <div className="auto-form" data-doc-form>{field(doc, setDoc, 'name', 'Name, for example Car insurance')}{field(doc, setDoc, 'end', 'Expiry or renewal date', 'date')}
          <div className="field"><label htmlFor="kp-months">Renews</label><select id="kp-months" name="kpmonths" value={doc.months} onChange={(e) => setDoc({ ...doc, months: e.target.value })}><option value="">Once (no renewal)</option><option value="12">Every year</option><option value="6">Every 6 months</option><option value="3">Every 3 months</option><option value="120">Every 10 years</option></select></div>
          {field(doc, setDoc, 'before', 'Remind me this many days before', 'text', 'numeric')}{field(doc, setDoc, 'amount', 'Amount to pay (optional)', 'text', 'decimal')}
          <AttachPart entry={doc.rev ? doc.id : ''} value={doc.files} set={(files) => setDoc({ ...doc, files })} />
          <div className="row"><button type="button" className="main" onClick={saveDoc}>Save</button><button type="button" onClick={() => setDoc(null)}>Cancel</button></div></div>
          : <button type="button" data-add-doc onClick={() => { closeForms(); setDoc({ id: newId(), rev: '', name: '', end: '', months: '12', before: '30', amount: '', files: noPending() }); }}>Add a document or renewal</button>}
      </section>

      <section aria-labelledby="kp-r"><h2 id="kp-r"><Scale className="hi" aria-hidden="true" />Spending rules</h2>
        <p className="help">For example "Swiggy, at most ₹3,000 a month". Home warns you at 80% and when it is over. Choose a category, a shop name, or both.</p>
        <ul className="auto-list">{items(view, 'limit').map((x) => { const s = states?.find((r) => r.auto.id === x.id); return (
          <li key={x.id} data-rule-row={x.data.name}><span><strong>{x.data.name}</strong><small>{[x.data.other ? view.byId.get(x.data.other)?.name : '', x.data.match ? `"${x.data.match}"` : ''].filter(Boolean).join(' · ')} · this month {showMoney(s?.spent ?? 0, currency)} of {showMoney(x.data.amount ?? 0, currency)}{s?.over ? ' · over' : ''}</small></span>
            <span className="row tight"><button type="button" onClick={() => { closeForms(); setRule({ id: x.id, rev: x.rev, name: x.data.name, other: x.data.other ?? '', match: x.data.match ?? '', amount: money(x.data.amount, currency) }); }}>Edit<span className="sr"> {x.data.name}</span></button>
              <button type="button" className="plain-button" onClick={() => remove(x, 'Deleted.')}>Delete<span className="sr"> {x.data.name}</span></button></span></li>); })}</ul>
        {rule ? <div className="auto-form" data-rule-form>{field(rule, setRule, 'name', 'Name (optional)')}{pick('Category', rule.other, spendCats, (other) => setRule({ ...rule, other }), 'Any category')}
          {field(rule, setRule, 'match', 'Shop or word in the note (optional), for example Swiggy')}{field(rule, setRule, 'amount', 'At most, each month', 'text', 'decimal')}
          <div className="row"><button type="button" className="main" onClick={saveRule}>Save</button><button type="button" onClick={() => setRule(null)}>Cancel</button></div></div>
          : <button type="button" data-add-rule onClick={() => { closeForms(); setRule({ id: newId(), rev: '', name: '', other: '', match: '', amount: '' }); }}>Add a spending rule</button>}
      </section>

      <section aria-labelledby="kp-g"><h2 id="kp-g"><Coins className="hi" aria-hidden="true" />Gold by weight</h2>
        <p className="help">Keep jewellery and coins by weight and purity. Type today's rate for 1 gram of 24 carat gold and NSBudget values them all (22K is 22/24 of it). Making charges are not counted.</p>
        <ul className="auto-list">{golds.map((x) => (
          <li key={x.id} data-gold={x.data.name}><span><strong>{x.data.name}</strong><small>{x.data.units} g · {x.data.karat}K · {view.byId.get(x.data.account)?.name} · worth {showMoney(x.data.value, currency)} ({showDate(x.data.date)})</small></span>
            <span className="row tight"><button type="button" onClick={() => { closeForms(); setGold({ id: x.id, rev: x.rev, name: x.data.name, account: x.data.account, grams: x.data.units, karat: String(x.data.karat) as Gold['karat'], cost: money(x.data.cost, currency) }); }}>Edit<span className="sr"> {x.data.name}</span></button>
              <button type="button" className="plain-button" onClick={() => remove(x, 'Deleted.')}>Delete<span className="sr"> {x.data.name}</span></button></span></li>))}</ul>
        {golds.length ? <div className="row gold-rate"><div className="field"><label htmlFor="kp-rate">Today's rate, 1 gram 24K{last ? ` (last ${showMoney(last.rate, currency)} on ${showDate(last.date)})` : ''}</label><input id="kp-rate" name="kprate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
          <button type="button" data-revalue onClick={revalue}>Value my gold</button></div> : null}
        {gold ? <div className="auto-form" data-gold-form>{field(gold, setGold, 'name', 'Name, for example Mother\'s bangles')}{pick('Kept in', gold.account, goldAccounts, (account) => setGold({ ...gold, account }), 'A new account called Gold')}
          {field(gold, setGold, 'grams', 'Weight in grams', 'text', 'decimal')}
          <div className="field"><label htmlFor="kp-karat">Purity</label><select id="kp-karat" name="kpkarat" value={gold.karat} onChange={(e) => setGold({ ...gold, karat: e.target.value as Gold['karat'] })}><option value="24">24K (coins, bars)</option><option value="22">22K (most jewellery)</option><option value="18">18K</option><option value="14">14K</option></select></div>
          {field(gold, setGold, 'cost', 'What you paid (optional)', 'text', 'decimal')}
          <div className="row"><button type="button" className="main" onClick={saveGold}>Save</button><button type="button" onClick={() => setGold(null)}>Cancel</button></div></div>
          : <button type="button" data-add-gold onClick={() => { closeForms(); setGold({ id: newId(), rev: '', name: '', account: goldAccounts.find((a) => /gold/i.test(a.name))?.id ?? '', grams: '', karat: '22', cost: '' }); }}>Add gold</button>}
      </section>
      <Busy text={job.busy} /><Problem text={job.problem} />
    </>
  );
}

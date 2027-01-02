/* The list of items in an investment account. */
import { ChartPie, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apply, newId } from '../core/db';
import type { ExtraOf } from '../core/extras';
import { RuleError, type Account } from '../core/model';
import { plainMoney, readMoney, showDate, showMoney, today } from '../core/money';
import type { Overview } from '../core/read';
import { Mark } from './icons';
import { Amount, Busy, Money, Problem, saved, say, Text, useJob, When } from './kit';

type Typed = { name: string; units: string; cost: string; value: string; date: string };
const blank = (): Typed => ({ name: '', units: '', cost: '', value: '', date: today() });

export function Holdings({ view, account }: { view: Overview; account: Account }) {
  const { currency } = view.settings;
  const all = view.extras.filter((x): x is ExtraOf<'holding'> => x.kind === 'holding' && x.data.account === account.id).sort((a, b) => a.data.name.localeCompare(b.data.name));
  const [edit, setEdit] = useState<ExtraOf<'holding'> | null>(null);
  const [f, setF] = useState(blank);
  const set = (p: Partial<Typed>): void => setF({ ...f, ...p });
  const job = useJob();
  const stop = (): void => {
    setEdit(null);
    setF(blank());
  };
  return (
    <section aria-labelledby="a-items"><h2 id="a-items"><ChartPie className="hi" aria-hidden="true" />Investments in this account</h2>
      <p>You can list each fund, share or other investment. When you do, <strong>the total of this list is the account's value</strong>. Any total value you typed for the account is not used, so nothing is counted twice. Money added or taken out after the newest date here is included. NSBudget does not get prices.</p>
      {all.length ? <ul className="rows simple">{all.map((x) => (
        <li key={x.id} data-holding={x.data.name}><Mark name={x.data.name} from={x.data.from || account.from} type="investment" /><span className="text"><strong>{x.data.name}</strong><small>{x.data.units ? `${x.data.units} units · ` : ''}{x.data.cost ? `Cost ${showMoney(x.data.cost, currency)} · ` : ''}Value from {showDate(x.data.date)}</small></span>
          <Amount n={x.data.value} currency={currency} />
          <span className="row tight">
            <button type="button" onClick={() => {
              setEdit(x);
              setF({ name: x.data.name, units: x.data.units, cost: plainMoney(x.data.cost, currency), value: plainMoney(x.data.value, currency), date: x.data.date });
            }}>Change<span className="sr"> {x.data.name}</span></button>
            <button type="button" disabled={!!job.busy} onClick={() => void job.run('', async () => {
              const batch = newId();
              saved(await apply(batch, [{ do: 'extra.trash', id: x.id, rev: x.rev }]));
              if (edit?.id === x.id) stop();
              say('Moved to Trash.', batch);
            })}><Trash2 size={17} aria-hidden="true" /><span className="sr">Move {x.data.name} to Trash</span></button>
          </span></li>))}</ul> : null}
      <details className="more" open={!!edit || undefined}><summary>{edit ? 'Change investment' : 'Add an investment'}</summary>
        <form onSubmit={(e) => {
          e.preventDefault();
          void job.run('Saving…', async () => {
            if (!f.name.trim()) throw new RuleError('Type its name.');
            const units = f.units.trim().replace(/,/g, '');
            if (!/^(\d{1,12}(\.\d{1,8})?)?$/.test(units)) throw new RuleError('Type the units as a number, such as 12.345.');
            const value = readMoney(f.value, currency, true);
            const cost = f.cost.trim() ? readMoney(f.cost, currency, true) : 0;
            if (value === null) throw new RuleError('Type the current value as a number.');
            if (cost === null) throw new RuleError('Check the cost.');
            if (!f.date) throw new RuleError('Choose the date of this value.');
            const fields = { kind: 'holding' as const, data: { account: account.id, name: f.name.trim(), from: edit?.data.from ?? '', units, cost, value, date: f.date, ...(edit?.data.karat && { karat: edit.data.karat }) } };
            saved(await apply(newId(), [edit ? { do: 'extra.edit', id: edit.id, rev: edit.rev, fields } : { do: 'extra.add', id: newId(), fields }]));
            say('Investment saved.');
            stop();
          });
        }}>
          <div className="grid">
            <Text label="Name" name="hname" value={f.name} set={(name) => set({ name })} />
            <Text label="Units (optional)" name="hunits" inputMode="decimal" maxLength={24} value={f.units} set={(units) => set({ units })} />
            <Money label="Total cost (optional)" name="hcost" currency={currency} value={f.cost} set={(cost) => set({ cost })} />
            <Money label="Current value" name="hvalue" currency={currency} value={f.value} set={(value) => set({ value })} />
            <When label="Date of this value" name="hdate" value={f.date} set={(date) => set({ date })} />
          </div>
          <Busy text={job.busy} /><Problem text={job.problem} />
          <div className="row"><button className="main" disabled={!!job.busy}>{edit ? 'Save change' : 'Add investment'}</button>{edit ? <button type="button" onClick={stop}>Cancel</button> : null}</div>
        </form>
      </details>
    </section>
  );
}

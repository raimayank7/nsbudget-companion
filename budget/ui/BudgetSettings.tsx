/* The budget's own settings: its name and where months and weeks start. They are part of the budget, its backups and its history,
   so NSBudget and a Companion with View and edit (owner 9 Dec 2026) both show them here. */
import { useState } from 'react';
import { apply, newId } from '../core/db';
import { budgetCode } from '../core/budgetid';
import { showDate, today } from '../core/money';
import { LAST_START, periodOf, periodRange } from '../core/period';
import type { Overview } from '../core/read';
import { Busy, Field, Problem, saved, say, Text, useData, useJob } from './kit';
import { plainMonth } from './Plans';

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* These change totals, so they are part of the budget, its backups and its history. */
function StartDays({ view }: { view: Overview }) {
  const s = view.settings;
  const [day, setDay] = useState(s.monthStart ?? 1);
  const job = useJob();
  const month = periodOf(today(), day);
  const [from, to] = periodRange(month, day);
  const save = (p: { monthStart?: number; weekStart?: number }, text: string): void => void job.run('Saving…', async () => {
    const batch = newId();
    saved(await apply(batch, [{ do: 'settings.edit', id: 'settings', rev: s.rev, fields: { name: s.name, currency: s.currency, ...p } }]));
    say(text, batch);
  });
  return (
    <>
      <div className="grid">
        <Field label="First day of the month" help="For example, choose 25 if you are paid on the 25th.">{(id, h) => <select id={id} name="monthstart" aria-describedby={h} value={day} onChange={(e) => setDay(Number(e.target.value))}>{Array.from({ length: LAST_START }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>}</Field>
        <Field label="First day of the week">{(id) => <select id={id} name="weekstart" value={s.weekStart ?? 1} disabled={!!job.busy} onChange={(e) => save({ weekStart: Number(e.target.value) }, 'First day of the week saved.')}>{WEEK.map((w, i) => <option key={w} value={i}>{w}</option>)}</select>}</Field>
      </div>
      <p data-month-preview>{plainMonth(month)} will be from <strong>{showDate(from)}</strong> to <strong>{showDate(to)}</strong>.</p>
      <p className="help">This changes the months in Home, budgets and reports, including earlier months. Your entries and their dates do not change. The calendar and yearly reports still use calendar months and years.</p>
      <Busy text={job.busy} /><Problem text={job.problem} />
      <button type="button" data-save-start disabled={!!job.busy || day === (s.monthStart ?? 1)} onClick={() => save({ monthStart: day }, 'First day of the month saved.')}>Save the first day</button>
    </>
  );
}

export function BudgetSettings({ view }: { view: Overview }) {
  const [name, setName] = useState(view.settings.name);
  const job = useJob();
  return (
    <>
      <section aria-labelledby="s1">
        <h2 id="s1">Budget</h2>
        <form onSubmit={(e) => {
          e.preventDefault();
          void job.run('Saving…', async () => {
            saved(await apply(newId(), [{ do: 'settings.edit', id: 'settings', rev: view.settings.rev, fields: { name, currency: view.settings.currency } }]));
            say('Name saved.');
          });
        }}>
          <Text label="Budget name" name="budget" value={name} set={setName} />
          {!name.trim() && <p className="soft" role="status">Type a name for the budget. The old name stays until you save a new one.</p>}
          <Problem text={job.problem} />
          <button disabled={!!job.busy || !name.trim() || name.trim() === view.settings.name}>Save name</button>
        </form>
        <p className="soft">Main currency: {view.settings.currency}. It cannot change now because this budget already has accounts.</p>
      </section>

      <section aria-labelledby="s10" id="budget-id"><h2 id="s10">Your NSBudget ID</h2><BudgetId budgetId={view.settings.budgetId} /></section>

      <section aria-labelledby="s8"><h2 id="s8">Months and weeks</h2>
        <StartDays key={view.settings.rev} view={view} />
      </section>
    </>
  );
}

/* Tells this budget apart from others when someone asks Nivesh Sahayak for help. Kept only here; never sent. */
function BudgetId({ budgetId }: { budgetId: string }) {
  const code = useData(() => budgetCode(budgetId), [budgetId]);
  return (
    <>
      <p className="budget-id"><code data-budget-id>{code ?? '…'}</code>
        <button type="button" disabled={!code} onClick={() => void navigator.clipboard.writeText(code!).then(() => say('NSBudget ID copied.'), () => say(code!))}>Copy</button></p>
      <p className="soft">This ID belongs to this budget. It stays the same if you restore a backup on a new phone, and a new budget gets a new ID. It is never sent anywhere; share it with Nivesh Sahayak only if you ask for help.</p>
    </>
  );
}


/* First steps (6 Dec 2026): a short checklist on Home for a new budget. Each step ticks itself when it is done, Gullu cheers
   when all are done, and then the card goes away. "Hide this" hides it for good on this device. NSBudget only: it needs to
   know about backups, which the Companion does not keep. */
import { Check, Footprints, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db } from '../core/db';
import { hooks } from '../core/hooks';
import type { Overview } from '../core/read';
import { cheer } from './Friendly';
import { useData } from './kit';
import { getPref, setPref } from './motion';

type Step = { key: string; text: string; to: string; done: boolean };

export function FirstSteps({ view }: { view: Overview }) {
  const [hidden, setHidden] = useState(() => getPref('first-steps') === 'hidden');
  const steps = useData(async (): Promise<Step[] | null> => {
    if (!hooks.backedUp) return null;
    const [entries, backedUp] = await Promise.all([
      db.entries.where('state').equals('live').filter((e) => e.kind !== 'opening' && !(e.tags.includes('auto') && !!e.due)).count(),   /* "auto" typed by a person (auto-rickshaw) counts */
      hooks.backedUp(),
    ]);
    const live = view.extras.filter((x) => x.state === 'live');
    return [
      { key: 'entry', text: 'Add your first spending or income', to: '#/new', done: entries > 0 },
      { key: 'budget', text: 'Set a monthly budget for one category', to: '#/budget/new', done: live.some((x) => x.kind === 'plan') },
      { key: 'recurring', text: 'Add something that repeats, such as rent or salary', to: '#/recurring', done: live.some((x) => (x.kind === 'repeat' && x.data.every !== 'none') || (x.kind === 'auto' && ['regular', 'move', 'emi', 'interest', 'salary', 'card', 'rise', 'value'].includes(x.data.how))) },
      { key: 'backup', text: 'Save your first backup', to: '#/backup', done: backedUp },
    ];
  }, [view.extras]);
  const done = steps ? steps.filter((s) => s.done).length : 0;
  const all = !!steps && done === steps.length;
  useEffect(() => { if (all && !hidden) cheer('first-steps'); }, [all]);
  if (hidden || !steps || all) return null;
  return (
    <section className="first-steps" aria-labelledby="h-first" data-first-steps={done}>
      <div className="head"><h2 id="h-first"><Footprints className="hi" aria-hidden="true" />First steps</h2><span className="soft">{done} of {steps.length} done</span>
        <button type="button" className="icon plain-button" onClick={() => { setPref('first-steps', 'hidden'); setHidden(true); }}><X size={18} aria-hidden="true" /><span className="sr">Hide first steps</span></button></div>
      <progress max={steps.length} value={done} aria-hidden="true" />
      <ol className="plain">{steps.map((s) => (
        <li key={s.key} data-step-done={s.done}>{s.done
          ? <span className="fs-done"><Check size={18} aria-hidden="true" /> <s>{s.text}</s><span className="sr"> (done)</span></span>
          : <a href={s.to}><span className="fs-dot" aria-hidden="true" />{s.text}</a>}</li>))}</ol>
    </section>
  );
}

/* Once a week on a phone (owner, 12 Dec 2026): the budget is kept only in NSBudget on the device, so when nothing was backed up for
   a week this card offers the same two choices as the Backup page: start online backup (Google Drive, when it is set up) or save
   a copy on this device. An app card, never a browser box. NSBudget only: it shows only when hooks.sendOut is there, which the
   Companion leaves out. */
import { CloudUpload, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { hooks } from '../core/hooks';
import { Problem, refresh, say, useData, useJob } from './kit';

export function SendOutCard() {
  const [gone, setGone] = useState(false);
  const due = useData(async () => (hooks.sendOut ? hooks.sendOut.due() : false), []);
  /* Google Drive backup is set up but not on: the card offers it first */
  const drive = useData(async () => (hooks.sendOut ? hooks.sendOut.drive() : false), []);
  const job = useJob();
  if (!due || gone || !hooks.sendOut) return null;
  const s = hooks.sendOut;
  const close = (days: number): void => { s.later(days); setGone(true); };
  const save = (
    <button type="button" className={drive ? undefined : 'main'} data-send-now disabled={!!job.busy} onClick={() => void job.run('', async () => {
      const text = await s.send();
      if (text) {
        say(text);
        setGone(true);
        refresh();
      }
    })}><Save size={18} aria-hidden="true" /> Save a copy</button>
  );
  return (
    <section className="send-out" aria-labelledby="h-send" data-send-out data-send-drive={drive ? '' : undefined}>
      <h2 id="h-send"><ShieldCheck className="hi" aria-hidden="true" />Keep your budget safe</h2>
      <p>Your budget is kept only in NSBudget on this phone. Back it up, so you can bring it back if the phone is lost.</p>
      <Problem text={job.problem} />
      <div className="row">
        {drive ? <button type="button" className="main" data-send-drive-start disabled={!!job.busy} onClick={() => void job.run('', () => s.startDrive())}><CloudUpload size={18} aria-hidden="true" /> Start online backup</button> : null}
        {save}
        <button type="button" data-send-later onClick={() => close(1)}>Later</button>
        <button type="button" data-send-not-now onClick={() => close(7)}>Not now</button>
      </div>
    </section>
  );
}

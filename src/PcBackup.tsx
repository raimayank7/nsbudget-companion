/* A backup of the phone's budget, saved on this computer (owner 9 Dec 2026). It is made from the temporary copy while the
   Companion is connected and every change here has been saved on the phone, so it holds the budget exactly as the phone has it,
   with the attached files read from the phone. It is the same .nsbudget file the phone makes, so NSBudget on a phone can restore
   it (Backup, Restore). The history of changes is left out: the copy here does not have the phone's full history. */
import { useState, useSyncExternalStore } from 'react';
import { makeFile, makeKeys, MIN_PASSPHRASE } from '../budget/backup/file';
import { checkData, toBytes } from '../budget/backup/data';
import { readAll } from '../budget/core/db';
import { Busy, giveFile, Problem, stamp, Text, Tick, useJob } from '../budget/ui/kit';
import { client } from './client';

export function PcBackup() {
  const s = useSyncExternalStore(client.subscribe, client.snapshot);
  const [lock, setLock] = useState(false);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const job = useJob();
  const why = !s.full || s.link !== 'on' || s.loading ? 'Connect to your phone first. The backup is made from the budget on your phone.'
    : s.jobs.length ? 'Some changes made here are not saved on your phone yet. Wait until they are, then make the backup.' : '';
  const make = (): void => void job.run(lock ? 'Locking the backup. This takes a few seconds on purpose…' : 'Making the backup…', async () => {
    setNote('');
    setCode('');
    let keys = null;
    let recovery = '';
    if (lock) {
      if (pass !== again) throw new Error('The two passwords are different.');
      const k = await makeKeys(pass, false);
      keys = k.keys;
      recovery = k.recoveryCode;
    }
    const all = await readAll();
    /* this computer has only its own part of the history, so a backup made here has none */
    const data = { ...all, history: [], saves: [], counts: [all.accounts.length, all.entries.length, all.values.length, all.extras.length, 0, 0] };
    checkData(data);
    const file = await makeFile(toBytes(data), keys);
    const r = await giveFile(`NSBudget-${stamp()}.nsbudget`, file, 'application/octet-stream');
    setPass('');
    setAgain('');
    setCode(recovery);
    setNote(r.text + (data.version === 3 ? ` It holds ${data.files?.length ?? 0} attached file${data.files?.length === 1 ? '' : 's'}.` : ''));
  });
  return (
    <>
      <h1 tabIndex={-1}>Backup</h1>
      <p className="lead">Save a backup of the budget on your phone as a file on this computer. You can restore it in NSBudget on a phone, under Backup.</p>
      <ul>
        <li>It is the budget exactly as your phone has it now, with the attached bill photos and PDFs.</li>
        <li>The history of changes is not in it, so Undo starts fresh after a restore.</li>
        <li>Without a password, anyone who has the file can read it. Keep it somewhere safe, or lock it with a password.</li>
      </ul>
      {why ? <p className="notice" role="status" data-backup-wait>{why}</p> : null}
      <Tick label="Lock this backup with a password" name="lock" on={lock} set={setLock} />
      {lock ? <>
        <Text label="Password" name="pass" type="password" autoComplete="new-password" maxLength={1000} help={`At least ${MIN_PASSPHRASE} characters. NSBudget never keeps it.`} value={pass} set={setPass} />
        <Text label="Type it again" name="again" type="password" autoComplete="new-password" maxLength={1000} value={again} set={setAgain} />
      </> : null}
      <Busy text={job.busy} /><Problem text={job.problem} />
      <button type="button" className="main" data-pc-backup disabled={!!why || !!job.busy || (lock && !pass)} onClick={make}>Save a backup on this computer</button>
      {note ? <p role="status" data-backup-note>{note}</p> : null}
      {code ? <section aria-labelledby="rc" data-pc-recovery><h2 id="rc">Recovery code for this backup</h2>
        <p>It opens this backup if you forget the password. Write it on paper and keep it safe. It is not shown again.</p>
        <p className="keep">{code}</p></section> : null}
    </>
  );
}

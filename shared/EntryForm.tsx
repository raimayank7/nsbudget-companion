import { useId, useState } from 'react';
import { plainPaise, readPaise, today } from './money';
import { isFields, type Account, type EntryFields } from './protocol';

export function EntryForm({ accounts, start, label, onSave, onCancel }: {
  accounts: Account[]; start?: EntryFields; label: string; onSave(f: EntryFields): Promise<string>; onCancel?: () => void;
}) {
  const id = useId();
  const [date, setDate] = useState(start?.date ?? today());
  const [from, setFrom] = useState(start?.from ?? accounts[0]?.id ?? '');
  const [to, setTo] = useState(start?.to ?? accounts[1]?.id ?? '');
  const [amount, setAmount] = useState(start ? plainPaise(start.paise) : '');
  const [note, setNote] = useState(start?.note ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (): Promise<void> => {
    if (busy) return;
    const paise = readPaise(amount);
    const fields = { date, from, to, paise: paise ?? 0, note: note.trim() };
    if (!paise) return setProblem('Type an amount above 0, such as 500 or 500.50.');
    if (from === to) return setProblem('Choose two different accounts.');
    if (!isFields(fields)) return setProblem('Check the date and the note. A note can have up to 500 characters.');
    setBusy(true);
    const result = await onSave(fields).catch(() => 'This could not be saved. Your typing is still here.');
    setBusy(false);
    setProblem(result);
    if (!result && !start) {
      setAmount('');
      setNote('');
    }
  };

  const pick = (name: string, value: string, set: (v: string) => void, text: string) => (
    <div><label htmlFor={id + name}>{text}</label>
      <select id={id + name} name={name} value={value} onChange={(e) => set(e.target.value)}>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select></div>
  );

  return (
    <form className="entry" onSubmit={(e) => {
      e.preventDefault();
      void save();
    }}>
      <div><label htmlFor={id + 'd'}>Date</label><input id={id + 'd'} name="date" type="date" required min="1900-01-01" max="2199-12-31" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      {pick('from', from, setFrom, 'From')}
      {pick('to', to, setTo, 'To')}
      <div><label htmlFor={id + 'a'}>Amount (₹)</label><input id={id + 'a'} name="amount" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
      <div className="wide"><label htmlFor={id + 'n'}>Note</label><input id={id + 'n'} name="note" maxLength={500} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="row wide"><button className="main" type="submit" disabled={busy}>{label}</button>
        {onCancel ? <button type="button" onClick={onCancel}>Cancel</button> : null}</div>
      <p className={problem ? 'warn wide' : 'wide'} role="alert">{problem}</p>
    </form>
  );
}

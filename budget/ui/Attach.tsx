/* Supporting files on an entry: attach bill photos, receipts or PDFs, see them, save a copy, or take them off (owner 4 Dec 2026).
   New files and removals wait in the form and are saved together with the entry. */
import { Download, FileText, Paperclip, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { canAttach, FileError, filesOf, MAX_FILES, prepare, type FileRow } from '../core/files';
import { Sheet, shut } from './Sheet';

export type Pending = { add: Omit<FileRow, 'entry'>[]; remove: string[] };
export const noPending = (): Pending => ({ add: [], remove: [] });

const kb = (n: number): string => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

function save(f: Pick<FileRow, 'name' | 'blob'>): void {
  const url = URL.createObjectURL(f.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function Pic({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img src={url} alt={alt} /> : null;
}

/* The full view of one file. */
function Look({ f, close }: { f: Pick<FileRow, 'name' | 'type' | 'blob'>; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const pdf = f.type === 'application/pdf';
  return (
    <Sheet title={f.name} className="file-look" box={box} onClose={close}>
      {pdf ? <p>This is a PDF. Open it to read it, or save a copy.</p> : <div className="file-big"><Pic blob={f.blob} alt={f.name} /></div>}
      <div className="row">
        {pdf ? <button type="button" className="main" onClick={() => {
          const u = URL.createObjectURL(f.blob);
          window.open(u, '_blank', 'noopener');
          setTimeout(() => URL.revokeObjectURL(u), 60_000);
        }}><FileText size={18} aria-hidden="true" /> Open the PDF</button> : null}
        <button type="button" onClick={() => save(f)}><Download size={18} aria-hidden="true" /> Save a copy</button>
        <button type="button" onClick={() => shut(box.current)}>Close</button>
      </div>
    </Sheet>
  );
}

/* The part of the entry form. entry is the saved entry's id, or '' for a new entry. */
export function AttachPart({ entry, value, set }: { entry: string; value: Pending; set: (p: Pending) => void }) {
  const id = useId();
  const pick = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState<FileRow[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState<Pick<FileRow, 'name' | 'type' | 'blob'> | null>(null);
  useEffect(() => {
    let live = true;
    if (entry) void filesOf(entry).then((r) => live && setSaved(r)).catch(() => undefined);
    else setSaved([]);
    return () => void (live = false);
  }, [entry]);
  /* reading a photo takes a moment: the newest value and setter are used after it */
  const latest = useRef({ value, set });
  latest.current = { value, set };
  if (!canAttach()) return null;
  const shown = [...saved.filter((f) => !value.remove.includes(f.id)), ...value.add];
  const room = MAX_FILES - shown.length;
  const add = async (list: FileList | null): Promise<void> => {
    setProblem('');
    const files = [...(list ?? [])];
    if (!files.length) return;
    if (files.length > room) {
      if (pick.current) pick.current.value = '';   /* so the same files can be chosen again */
      setProblem(room > 0 ? `You can attach ${room} more file${room === 1 ? '' : 's'} to this entry.` : `An entry can have up to ${MAX_FILES} files.`);
      return;
    }
    setBusy(true);
    try {
      const ready = [];
      for (const f of files) ready.push(await prepare(f));
      const now = latest.current;
      now.set({ ...now.value, add: [...now.value.add, ...ready] });
    } catch (e) {
      setProblem(e instanceof FileError ? e.message : 'The file could not be read. Try again.');
    } finally {
      setBusy(false);
      if (pick.current) pick.current.value = '';
    }
  };
  const drop = (f: { id: string }): void => {
    if (value.add.some((x) => x.id === f.id)) set({ ...value, add: value.add.filter((x) => x.id !== f.id) });
    else set({ ...value, remove: [...value.remove, f.id] });
  };
  return (
    <div className="field attach" data-attach>
      <span className="name" id={id + 'l'}>Supporting files (optional)</span>
      {shown.length ? <ul className="plain files" aria-labelledby={id + 'l'}>{shown.map((f) => (
        <li key={f.id} data-file={f.name}>
          <button type="button" className="file-open" onClick={() => setLook(f)} aria-label={`See ${f.name}`}>
            {f.type === 'application/pdf' ? <span className="file-pdf"><FileText size={22} aria-hidden="true" /></span> : <span className="file-thumb"><Pic blob={f.blob} alt="" /></span>}
            <span><strong>{f.name}</strong><small>{kb(f.size)}{value.add.includes(f as Omit<FileRow, 'entry'>) ? ' · not saved yet' : ''}</small></span>
          </button>
          <button type="button" className="plain-button" onClick={() => drop(f)} aria-label={`Take off ${f.name}`}><X size={18} aria-hidden="true" /></button>
        </li>))}</ul> : null}
      {room > 0 ? <label className="button attach-add"><Paperclip size={18} aria-hidden="true" /> {busy ? 'Reading…' : shown.length ? 'Attach another' : 'Attach a photo or PDF'}
        <input ref={pick} type="file" accept="image/*,application/pdf" multiple className="sr" disabled={busy} onChange={(e) => void add(e.target.files)} /></label> : null}
      <p className="help">Bill photos, receipts or PDFs, up to {MAX_FILES}. They stay on this device and are in your backups. Photos are made smaller to save space.</p>
      {problem ? <p className="problem" role="alert">{problem}</p> : null}
      {look ? <Look f={look} close={() => setLook(null)} /> : null}
    </div>
  );
}

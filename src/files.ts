/* Supporting files (bill photos, PDFs) on the Companion (owner 9 Dec 2026). The files stay on the phone. While connected, the
   Companion reads the list of files and shows a file by asking the phone for it in parts. A file attached here is sent to the
   phone in parts after the phone has saved its entry, and the phone checks it like a file attached there. Nothing about files
   is kept on this computer: the list and the files seen are kept only in this window. */
import { FileError, useRemoteFiles, type FileData, type FileRow } from '../budget/core/files';
import { FILE_PART, type FileMeta } from '../shared/protocol';
import { client, type FileAnswer } from './client';

let index: Promise<FileMeta[]> | null = null;
const seen = new Map<string, Blob>();
const SEEN_MAX = 60 * 1024 * 1024;

const b64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function problem(m: FileAnswer): never {
  throw new FileError(m.t === 'fdone' ? m.text || 'The phone could not do this. Try again.' : 'The phone sent something unexpected. Try again.');
}

async function ask(m: Parameters<typeof client.askFiles>[0]): Promise<FileAnswer> {
  try {
    return await client.askFiles(m);
  } catch (e) {
    throw new FileError(e instanceof Error ? e.message : 'Connect to your phone to see and attach files.');
  }
}

/* The list of files on the phone, without their bytes. */
function list(): Promise<FileMeta[]> {
  if (!client.filesReady()) return Promise.resolve([]);
  index ??= (async () => {
    const out: FileMeta[] = [];
    let after = '';
    for (let i = 0; i < 1000; i++) {
      const m = await ask({ t: 'fidx', after });
      if (m.t !== 'fidxs') problem(m);
      out.push(...m.items);
      if (!m.next) return out;
      after = m.next;
    }
    return out;
  })().catch((e: unknown) => {
    index = null;
    throw e;
  });
  return index;
}

async function bytesOf(f: FileMeta): Promise<Blob> {
  const had = seen.get(f.id);
  if (had) return had;
  const parts: Uint8Array[] = [];
  for (let part = 0; part <= Math.ceil(f.size / FILE_PART); part++) {
    const m = await ask({ t: 'fget', id: f.id, part });
    if (m.t !== 'fpart' || m.part !== part) problem(m);
    parts.push(unb64(m.data));
    if (m.last) break;
  }
  const blob = new Blob(parts as BlobPart[], { type: f.type });
  if (blob.size !== f.size) throw new FileError('The file did not arrive in one piece. Try again.');
  let total = blob.size;
  for (const b of seen.values()) total += b.size;
  if (total > SEEN_MAX) seen.clear();
  seen.set(f.id, blob);
  return blob;
}

const rowOf = async (f: FileMeta): Promise<FileRow> => ({ ...f, blob: await bytesOf(f) });

export function startFiles(): void {
  client.onFiles = () => void (index = null);
  useRemoteFiles({
    async counts() {
      const out = new Map<string, number>();
      for (const f of await list().catch(() => [])) out.set(f.entry, (out.get(f.entry) ?? 0) + 1);
      return out;
    },
    async list(entry) {
      if (!client.filesReady()) throw new FileError('Connect to your phone to see the attached files.');
      const mine = (await list()).filter((f) => f.entry === entry).sort((a, b) => a.made.localeCompare(b.made));
      const out: FileRow[] = [];
      for (const f of mine) out.push(await rowOf(f));
      return out;
    },
    async save(entry, add, remove) {
      if (!client.filesReady()) throw new FileError('Connect to your phone to attach or take off files.');
      if (client.state.budget?.access !== 'edit') throw new FileError('This computer can only view the budget.');
      await client.waitSaved(entry).catch((e: unknown) => { throw new FileError(e instanceof Error ? e.message : String(e)); });
      try {
        for (const f of add) {
          const bytes = new Uint8Array(await f.blob.arrayBuffer());
          const meta: FileMeta = { id: f.id, entry, name: f.name, type: f.type, size: f.size, made: f.made };
          const count = Math.max(1, Math.ceil(bytes.length / FILE_PART));
          for (let part = 0; part < count; part++) {
            const m = await ask({ t: 'fput', file: meta, part, data: b64(bytes.subarray(part * FILE_PART, (part + 1) * FILE_PART)), last: part === count - 1 });
            if (m.t !== 'fdone' || !m.ok) problem(m);
          }
          seen.set(f.id, f.blob);
        }
        if (remove.length) {
          for (let i = 0; i < remove.length; i += 50) {
            const m = await ask({ t: 'fdel', ids: remove.slice(i, i + 50) });
            if (m.t !== 'fdone' || !m.ok) problem(m);
          }
          remove.forEach((id) => seen.delete(id));
        }
      } finally {
        index = null;
      }
    },
    /* For a backup saved on this computer: every file, read from the phone. */
    async all() {
      if (!client.filesReady()) throw new FileError('Connect to your phone to put the attached files in the backup.');
      const out: FileData[] = [];
      for (const f of await list()) out.push({ ...f, data: b64(new Uint8Array(await (await bytesOf(f)).arrayBuffer())) });
      return out;
    },
  });
}

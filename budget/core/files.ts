/* Supporting files of an entry: bill photos, receipts, PDFs (owner 4 Dec 2026).
   They are kept on this device in their own table, next to the budget, and go into backups. They are not part of an entry,
   so the money rules, totals and undo history never depend on them. A file belongs to one entry by its id; files whose
   entry is gone (deleted forever, or a form that was never saved) are removed by dropOrphans(). */
import { db } from './db';

export type FileRow = { id: string; entry: string; name: string; type: string; size: number; made: string; blob: Blob };
/* A file as it travels in a backup: the bytes as base64. */
export type FileData = Omit<FileRow, 'blob'> & { data: string };

export const MAX_FILES = 5;
export const MAX_SIZE = 5 * 1024 * 1024;
export const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const PHOTO_SIDE = 1600;

/* The files stay on the phone. A Companion that cannot reach them has none; a connected one (owner 9 Dec 2026) reads and adds
   them through the phone (RemoteFiles). */
let can = true;
export const noFiles = (): void => void (can = false);
export const canAttach = (): boolean => can;
export type RemoteFiles = {
  list(entry: string): Promise<FileRow[]>;
  counts(): Promise<Map<string, number>>;
  save(entry: string, add: Omit<FileRow, 'entry'>[], remove: string[]): Promise<void>;
  all(): Promise<FileData[]>;
};
let remote: RemoteFiles | null = null;
export function useRemoteFiles(r: RemoteFiles): void {
  remote = r;
  can = true;
}
export const filesOnPhone = (): boolean => !!remote;

export class FileError extends Error {}

/* A number that goes up when files change, so lists can show their paperclips again. */
let ver = 0;
const watchers = new Set<() => void>();
export const filesVersion = (): number => ver;
export function onFiles(f: () => void): () => void {
  watchers.add(f);
  return () => void watchers.delete(f);
}
export const filesChanged = (): void => {
  ver++;
  watchers.forEach((f) => f());
};

export async function filesOf(entry: string): Promise<FileRow[]> {
  if (!can) return [];
  if (remote) return remote.list(entry);
  return (await db.files.where('entry').equals(entry).toArray()).sort((a, b) => a.made.localeCompare(b.made));
}

/* How many files each entry has, for the paperclip in lists. */
export async function fileCounts(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!can) return out;
  if (remote) return remote.counts();
  await db.files.each((f) => void out.set(f.entry, (out.get(f.entry) ?? 0) + 1));
  return out;
}

const id = (): string => Date.now().toString(36) + '-' + crypto.getRandomValues(new Uint32Array(2)).join('').slice(0, 12);

/* A photo is made smaller (longest side 1600 pixels, JPEG), so a backup stays small. PDFs are kept as they are. */
export async function prepare(file: File): Promise<Omit<FileRow, 'entry'>> {
  let type = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const name = (file.name || 'file').slice(0, 120);
  if (!TYPES.includes(type) && /^image\//.test(type)) type = 'image/other';
  if (!TYPES.includes(type) && type !== 'image/other') throw new FileError(`"${name}" cannot be attached. Attach a photo or a PDF.`);
  let blob: Blob = file;
  if (type.startsWith('image/')) {
    try {
      const pic = await createImageBitmap(file);
      const scale = Math.min(1, PHOTO_SIDE / Math.max(pic.width, pic.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(pic.width * scale));
      c.height = Math.max(1, Math.round(pic.height * scale));
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(pic, 0, 0, c.width, c.height);
      pic.close();
      const small = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
      if (small && (small.size < file.size || type === 'image/other')) {
        blob = small;
        type = 'image/jpeg';
      }
    } catch {
      if (type === 'image/other') throw new FileError(`"${name}" could not be read as a photo. Attach a JPEG, PNG or PDF.`);
    }
  }
  if (blob.size > MAX_SIZE) throw new FileError(`"${name}" is larger than 5 MB. Attach a smaller file.`);
  return { id: id(), name: type === 'image/jpeg' && !/\.jpe?g$/i.test(name) && file.type !== type ? name.replace(/\.\w{2,5}$/, '') + '.jpg' : name, type, size: blob.size, made: new Date().toISOString(), blob };
}

/* Saves new files and removes the ones taken off, for one entry, in one step. */
export async function saveFiles(entry: string, add: Omit<FileRow, 'entry'>[], remove: string[]): Promise<void> {
  if (!can || (!add.length && !remove.length)) return;
  if (remote) {
    await remote.save(entry, add, remove);
    filesChanged();
    return;
  }
  await db.transaction('rw', db.files, async () => {
    if (remove.length) await db.files.bulkDelete(remove);
    const have = await db.files.where('entry').equals(entry).count();
    if (have + add.length > MAX_FILES) throw new FileError(`An entry can have up to ${MAX_FILES} files.`);
    if (add.length) await db.files.bulkAdd(add.map((f) => ({ ...f, entry })));
  });
  filesChanged();
}

/* Removes files whose entry (or document reminder) no longer exists. Items in Trash keep their files. */
export async function dropOrphans(): Promise<number> {
  if (!can || remote) return 0;
  const gone: string[] = [];
  const known = new Set<string>([...(await db.entries.toCollection().primaryKeys()), ...(await db.extras.toCollection().primaryKeys())]);
  await db.files.each((f) => {
    if (!known.has(f.entry)) gone.push(f.id);
  });
  if (gone.length) {
    await db.files.bulkDelete(gone);
    filesChanged();
  }
  return gone.length;
}

/* ---- For backups ---- */
const b64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
export async function filesForBackup(): Promise<FileData[]> {
  if (!can) return [];
  if (remote) return remote.all();
  const rows = await db.files.toArray();
  const out: FileData[] = [];
  for (const { blob, ...r } of rows) out.push({ ...r, data: b64(new Uint8Array(await blob.arrayBuffer())) });
  return out;
}
export function fromBackup(list: FileData[]): FileRow[] {
  return list.map(({ data, ...r }) => {
    const bin = atob(data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { ...r, blob: new Blob([bytes], { type: r.type }) };
  });
}
/* The check of one file in a backup. */
export function fileOk(v: unknown, entries: Set<string>): boolean {
  const f = v as FileData;
  if (!f || typeof f !== 'object' || Object.keys(f).sort().join() !== 'data,entry,id,made,name,size,type') return false;
  if (typeof f.id !== 'string' || !/^[\w-]{4,40}$/.test(f.id) || !entries.has(f.entry) || typeof f.name !== 'string' || f.name.length > 120) return false;
  if (!TYPES.includes(f.type) || !Number.isInteger(f.size) || f.size < 1 || f.size > MAX_SIZE || typeof f.made !== 'string' || typeof f.data !== 'string') return false;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(f.data)) return false;
  const pad = f.data.endsWith('==') ? 2 : f.data.endsWith('=') ? 1 : 0;
  return f.data.length % 4 === 0 && (f.data.length / 4) * 3 - pad === f.size;
}

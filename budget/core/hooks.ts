/* Parts only NSBudget has (the Companion leaves them out): NSBudget's start file fills these in, shared screens show a part only when it is here. */
export type Ocr = { readPhoto(photo: Blob, progress: (p: number) => void): Promise<string> };
/* backedUp: whether a backup was ever saved on this device (NSBudget only; the Companion has no backups of its own) */
/* saveLimit: the Companion sends each save to the phone in one message, so a big import is saved there in parts (applyInParts in kit). */
export const hooks: { ocr?: () => Promise<Ocr>; openBackup?: File; backedUp?: () => Promise<boolean>; saveLimit?: { changes: number; letters: number } } = {};

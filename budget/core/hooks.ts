/* Parts only NSBudget has (the Companion leaves them out): NSBudget's start file fills these in, shared screens show a part only when it is here. */
export type Ocr = { readPhoto(photo: Blob, progress: (p: number) => void): Promise<string> };
/* backedUp: whether a backup was ever saved on this device (NSBudget only; the Companion has no backups of its own) */
/* sendOut: the weekly card that asks to back up (phones only, NSBudget only). send() saves a copy on this device and returns what
   to say, or '' when nothing went out. later(days) puts the card off. */
/* drive: Google Drive backup can be turned on here (set up, and not on yet); the card then offers that instead of the share sheet.
   startDrive() goes to Google's sign-in page. */
export type SendOut = { due(): Promise<boolean>; send(): Promise<string>; later(days: number): void; drive(): Promise<boolean>; startDrive(): Promise<void> };
export const hooks: { ocr?: () => Promise<Ocr>; openBackup?: File; backedUp?: () => Promise<boolean>; sendOut?: SendOut } = {};

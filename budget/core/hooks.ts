/* Parts only NSBudget has (the Companion leaves them out): NSBudget's start file fills these in, shared screens show a part only when it is here. */
export type Ocr = { readPhoto(photo: Blob, progress: (p: number) => void): Promise<string> };
export const hooks: { ocr?: () => Promise<Ocr>; openBackup?: File } = {};

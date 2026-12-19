/* A person's own logo, photo or icon for an account or category (owner, 19 Dec 2026). It is part of the account, so undo,
   backups and the Companion keep it without anything extra. Nothing is sent anywhere.
   Icon:    "i:<icon>:<colour 1 to 8>"
   Picture: "p:<data address>", a small square that fills the account's box exactly. The picture is made small on the device
   before it is saved, and only PNG, JPEG and WebP are allowed (never SVG, which can hold code). */
export const MAX_LOOK = 60_000;
const ICON = /^i:([a-z][a-z0-9-]{1,29}):([1-8])$/;
const PICTURE = /^p:(data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2})$/;

export type Look = { icon: string; colour: number } | { src: string };
export function readLook(v: string | undefined): Look | null {
  if (!v || v.length > MAX_LOOK) return null;
  const i = ICON.exec(v);
  if (i) return { icon: i[1]!, colour: Number(i[2]) };
  const p = PICTURE.exec(v);
  return p ? { src: p[1]! } : null;
}
export const isLook = (v: unknown): boolean => typeof v === 'string' && readLook(v) !== null;

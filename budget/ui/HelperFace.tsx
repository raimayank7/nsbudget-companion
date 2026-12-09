/* The helper's face as the icon of its tab (owner 9 Dec 2026): Gullu or Nidhi once chosen; before that a plain icon. */
import { Sparkles } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { helper, onHelper, picked } from './helper';

export function HelperFace({ size = 22 }: { size?: number | string }) {
  const who = useSyncExternalStore(onHelper, () => (picked() ? helper() : ''));
  if (!who) return <Sparkles size={Number(size)} aria-hidden="true" />;
  return <img className="tab-face" src={`./helpers/${who}-happy.webp`} alt="" width={Number(size) + 6} height={Number(size) + 6} decoding="async" />;
}

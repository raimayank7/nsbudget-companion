/* The helper's face as the icon of its tab (owner 9 Dec 2026): Gullu or Nidhi once chosen; before that a plain icon. */
import { Sparkles } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { helper, onHelper, picked } from './helper';

export function HelperFace({ size = 22 }: { size?: number | string }) {
  const who = useSyncExternalStore(onHelper, () => (picked() ? helper() : ''));
  if (!who) return <Sparkles size={Number(size)} aria-hidden="true" />;
  return <img className="tab-face" src={`./helpers/${who}-happy.webp`} alt="" width={Number(size) + 6} height={Number(size) + 6} decoding="async" />;
}

/* The helper's tab shows the NS emblem (owner 13 Dec 2026): the helper already stands on Home, and the emblem marks it as
   NSBudget's own guide. Light and dark versions follow the app's theme. */
export function TabEmblem() {
  return (
    <span className="tab-emblem" aria-hidden="true">
      <img className="on-light" src="./brand/mark-light.webp" alt="" width={34} height={24} decoding="async" />
      <img className="on-dark" src="./brand/mark-dark.webp" alt="" width={34} height={24} decoding="async" />
    </span>
  );
}

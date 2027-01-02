/* "Check for updates" (owner 13 Dec 2026): the version, a button that asks the website now, and what it found.
   Automatic updates stay as they were; this only lets people look straight away. Used in NSBudget and the Companion. */
import { useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { checkForUpdate, offlineState, onOffline, useUpdate, type CheckResult } from '../../shared/offline';

const SAY: Record<Exclude<CheckResult, 'new'>, string> = {
  none: 'You have the newest version.',
  offline: "You're offline. NSBudget checks again by itself when you're back online.",
  error: 'Could not check just now. Please try again in a little while.',
};

export function CheckUpdate({ version, whatsNew = '' }: { version: string; whatsNew?: string }) {
  const offline = useSyncExternalStore(onOffline, offlineState);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<CheckResult | null>(null);
  const ready = offline.update || found === 'new';
  return (
    <div className="check-update" data-check-update>
      <p className="check-update-line"><strong>Version {version}</strong>
        {!ready ? <button type="button" data-check-now disabled={busy} onClick={() => {
          setBusy(true);
          setFound(null);
          void checkForUpdate().then((r) => { setFound(r); setBusy(false); });
        }}><RefreshCw size={16} aria-hidden="true" className={busy ? 'spin' : undefined} /> {busy ? 'Checking…' : 'Check for updates'}</button> : null}
      </p>
      {ready ? (
        <div className="notice news" role="status" data-update-found>
          <p><strong>A new version is ready.</strong> Save anything you are typing first.{whatsNew ? <> <a href={whatsNew}>See what's new</a></> : null}</p>
          <button type="button" className="main" data-use-update onClick={useUpdate}>Use it now</button>
        </div>
      ) : found ? <p role="status" data-check-result={found}>{SAY[found]}</p> : null}
    </div>
  );
}

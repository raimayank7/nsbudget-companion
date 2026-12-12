/* Send a problem to the developer (owner 9 Dec 2026): the helper points here when NSBudget noted a new problem. The person sees
   exactly what will be sent, and chooses WhatsApp or email; nothing is sent by NSBudget itself. When an update is ready, it asks
   to use the update first, because the problem may already be fixed. */
import { Copy, Mail } from 'lucide-react';
import { WhatsAppMark } from './icons';
import { useState, useSyncExternalStore } from 'react';
import { offlineState, onOffline, useUpdate } from '../../shared/offline';
import { DEV_EMAIL, currentProblems, emailLink, markTold, reportText, setAskAboutProblems, whatsappLink } from '../core/problems';
import { say } from './kit';

export function ReportProblemPage() {
  const offline = useSyncExternalStore(onOffline, offlineState);
  const [list] = useState(currentProblems);
  const [done, setDone] = useState(false);
  const text = reportText(list);
  const sent = (): void => { markTold(); setDone(true); };
  if (!list.length) return <div><h1 tabIndex={-1}>Send a problem</h1><p className="soft" data-report-empty>No problems are noted on this device. Thank you!</p><a className="button" href="#/">Back to Home</a></div>;
  return (
    <div className="report-page" data-report-page>
      <h1 tabIndex={-1}>Send a problem to the developer</h1>
      <p>NSBudget noted {list.length === 1 ? 'a problem' : `${list.length} problems`} on this device. Sending the details helps get it fixed. This is what will be sent: only what went wrong, on which screen and when, never your entries or amounts.</p>
      {offline.update ? <div className="notice news" data-report-update><span>An update is ready and may already fix this. Use it first; if the problem comes back, send it then.</span> <button type="button" onClick={useUpdate}>Use the update</button></div> : null}
      <pre className="problem-log" data-report-text>{text}</pre>
      <div className="row report-send">
        <a className="button main" data-report-whatsapp href={whatsappLink(text)} target="_blank" rel="noopener noreferrer" onClick={sent}><WhatsAppMark /> Send on WhatsApp</a>
        <a className="button main" data-report-email href={emailLink(text)} onClick={sent}><Mail size={18} aria-hidden="true" /> Send by email</a>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(text).then(() => say('The details are copied.'), () => say('Could not copy here.'))}><Copy size={18} aria-hidden="true" /> Copy</button>
      </div>
      {done ? <p className="soft" role="status" data-report-done>Thank you! Press Send in WhatsApp or your email app to finish.</p> : null}
      <p className="help">WhatsApp: +{'91 80540 09300'}. Email: {DEV_EMAIL}. Your phone number or email address is shared with the developer when you send.</p>
      <div className="row">
        <a className="button plain-button" href="#/" onClick={markTold}>Not now</a>
        <button type="button" className="plain-button" data-report-quiet onClick={() => { setAskAboutProblems(false); markTold(); say('Your helper will not ask about problems again. You can turn it back on in Settings.'); location.hash = '#/'; }}>Don't ask me again</button>
      </div>
    </div>
  );
}

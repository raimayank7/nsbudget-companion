/* This must be first. Everything after it then uses the database in memory. */
import './memory';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../budget/ui/app.css';
import { hooks } from '../budget/core/hooks';
import { startFiles } from './files';
import { startTheme } from '../budget/theme';
import { Loading } from '../budget/ui/kit';
import { startOffline } from '../shared/offline';
import App from './App';
import { framed, setHost, watchInstall } from './install';
import { showBlocked, waitForHost } from '../shared/frame';
/* Attached files stay on the phone; while connected the Companion shows them and sends new ones there (owner 9 Dec 2026). */
startFiles();
/* Each save goes to the phone in one message, so a big import is saved in parts (well inside MAX_CHANGES and MAX_SAVE). */
hooks.saveLimit = { changes: 200, letters: 60_000 };

/* Two Companion windows could replace each other's waiting changes, so only one can be used at a time. */
function OneWindow({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'wait' | 'mine' | 'other'>('wait');
  useEffect(() => {
    if (!navigator.locks) return setState('other');
    let free: () => void = () => undefined;
    navigator.locks.request('nsbudget-companion-window', { ifAvailable: true }, (lock) => {
      setState(lock ? 'mine' : 'other');
      return lock ? new Promise<void>((done) => (free = done)) : undefined;
    }).catch(() => setState('other'));
    return () => free();
  }, []);
  if (state === 'mine') return children;
  if (state === 'wait') return <Loading text="Opening NSBudget Companion…" />;
  return <main className="lock"><h1>The Companion is already open</h1><p>It is open in another window, or this browser cannot keep it to one window. Use that window, or close it and try again.</p><button type="button" className="main" onClick={() => location.reload()}>Try again</button></main>;
}

class Catch extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <main className="lock"><h1>Something went wrong</h1><p>Everything saved on your phone is still there. If this computer is trusted, its waiting changes should still be in this browser. If not, they will be lost when you open the app again.</p>
        <button type="button" className="main" onClick={() => location.reload()}>Open again</button></main>
    ) : this.props.children;
  }
}

function start(): void {
  watchInstall();
  void startOffline();
  createRoot(document.getElementById('app')!).render(<Catch><OneWindow><App /></OneWindow></Catch>);
}

startTheme();
/* In a frame, the Companion opens only inside NSBudget, after NSBudget's hello from its own address (7 Dec 2026).
   Inside any other website nothing opens: no pairing, no saved copy, no camera. */
if (framed()) {
  void waitForHost().then((origin) => {
    if (!origin) return showBlocked('NSBudget Companion');
    setHost(origin);
    /* Inside NSBudget on a computer, NSBudget draws the window's title bar. */
    document.documentElement.dataset.framed = '';
    start();
  });
} else start();

/* This must be first. Everything after it then uses the database in memory. */
import './memory';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../budget/ui/app.css';
import { noFiles } from '../budget/core/files';
import { startTheme } from '../budget/theme';
import { Loading } from '../budget/ui/kit';
import { startOffline } from '../shared/offline';
import App from './App';
import { framed, watchInstall } from './install';
/* Attached files stay on the phone; the Companion never stores or shows them (4 Dec 2026). */
noFiles();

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

/* Inside NSBudget on a computer, NSBudget draws the window's title bar. */
if (framed()) document.documentElement.dataset.framed = '';
watchInstall();
startTheme();
void startOffline();
createRoot(document.getElementById('app')!).render(<Catch><OneWindow><App /></OneWindow></Catch>);

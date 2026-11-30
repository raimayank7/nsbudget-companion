import { Component, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/app.css';
import { startOffline } from '../shared/offline';
import App from './App';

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
  if (state === 'wait') return <p className="opening">Opening Companion…</p>;
  return <main><h1>Companion is open in another window</h1><p>Use that window, or close it and try again.</p><button className="main" onClick={() => location.reload()}>Try again</button></main>;
}

class Catch extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <main><h1>Something went wrong</h1><p>The budget on your phone has not changed. If this computer is trusted, its waiting changes are also kept here. If not, opening the app again will lose them.</p>
        <button className="main" onClick={() => location.reload()}>Open again</button></main>
    ) : this.props.children;
  }
}

void startOffline();
createRoot(document.getElementById('app')!).render(<Catch><OneWindow><App /></OneWindow></Catch>);

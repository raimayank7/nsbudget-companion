/* Light, dark, or the same as the device. This choice is kept only on this device. */
export type Theme = 'device' | 'light' | 'dark';
const KEY = 'nsbudget-theme';

export function getTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'device';
  } catch {
    return 'device';
  }
}

export function startTheme(t = getTheme()): void {
  if (t === 'device') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

export function setTheme(t: Theme): void {
  try {
    if (t === 'device') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* The choice still works until the app is closed. */
  }
  startTheme(t);
}

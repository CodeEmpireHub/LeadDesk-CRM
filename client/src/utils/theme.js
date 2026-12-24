export const THEME_KEY = 'leaddesk-theme';

export function readTheme() {
  try {
    return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme, persist = false) {
  const selected = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = selected;
  if (persist) {
    try { window.localStorage.setItem(THEME_KEY, selected); } catch { /* Theme still applies if storage is unavailable. */ }
  }
}

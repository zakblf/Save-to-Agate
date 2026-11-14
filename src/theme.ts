// The extension's appearance: the system's, or always light or dark.

export type Theme = 'system' | 'light' | 'dark';

export function applyTheme(theme: Theme | undefined) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
}

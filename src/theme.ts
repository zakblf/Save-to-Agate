// The extension's look, as Agate's Settings › Appearance sets the app's:
// the system's light or dark (or always one), Ink or one of Agate's eight
// accent colors, and Boring Mode. Off, the accent tints the page, mixed at
// 10% into white or black (Ink: soft paper or matte charcoal); on, the
// page is plain white or black.

export type Theme = 'system' | 'light' | 'dark';

/** Agate's accents (AccentChoice), by the names its settings keep. Ink,
 * the default, is black in light mode and white in dark mode: the style
 * sheet draws it from `data-accent="ink"`, its value here is the light one. */
export const ACCENTS = {
  ink: '#000000',
  apricot: '#FF5A1F',
  coral: '#EE412F',
  rose: '#E93D9A',
  lilac: '#8B4CF6',
  sky: '#2F7BFF',
  mint: '#18A957',
  honey: '#E0A100',
  ash: '#A88779',
} as const;

export type Accent = keyof typeof ACCENTS;

export interface Look {
  theme?: Theme;
  accent?: Accent;
  boring?: boolean;
}

/** The look on the page: the style sheet mixes the rest from these. */
export function applyLook(look: Look) {
  const root = document.documentElement;
  if (look.theme === 'light' || look.theme === 'dark') root.dataset.theme = look.theme;
  else delete root.dataset.theme;
  const accent = look.accent && look.accent in ACCENTS ? look.accent : 'ink';
  root.dataset.accent = accent;
  if (accent === 'ink') root.style.removeProperty('--accent');
  else root.style.setProperty('--accent', ACCENTS[accent]);
  if (look.boring) root.dataset.boring = '';
  else delete root.dataset.boring;
}

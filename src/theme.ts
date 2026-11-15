// The extension's look, as Agate's Settings › Appearance sets the app's:
// the system's light or dark (or always one), one of Agate's eight accent
// colors, and Boring Mode. Off, the accent tints the page, mixed at 10%
// into white or black; on, the page is plain white or black.

export type Theme = 'system' | 'light' | 'dark';

/** Agate's accent colors (AccentChoice), by the names its settings keep. */
export const ACCENTS = {
  apricot: '#F06322',
  coral: '#F75265',
  rose: '#ED539B',
  lilac: '#B36DF5',
  sky: '#3D96FF',
  mint: '#29B159',
  honey: '#CF961D',
  ash: '#A3918A',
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
  root.style.setProperty('--accent', ACCENTS[look.accent ?? 'apricot'] ?? ACCENTS.apricot);
  if (look.boring) root.dataset.boring = '';
  else delete root.dataset.boring;
}

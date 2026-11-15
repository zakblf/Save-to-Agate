// What the extension keeps in the browser: the configurations pasted from
// Agate, and what was changed here on top of them. A configuration pasted
// again replaces the old one of its vault; the changes made here stay.

import type { Config, ConfigBase, ConfigField, Value } from './contract';
import type { Source } from './fill';
import type { Accent, Theme } from './theme';

export interface FieldPrefs {
  hidden?: boolean;
  source?: Source;
  /** The value of a field set to `fixed`. */
  fixed?: Value;
}

/**
 * What fills the note's text, as a field: the page's text (or the
 * selection), its description or address, a fixed text, or nothing.
 * `auto` follows Agate: the page's text when the base keeps it.
 */
export type ContentSource = 'auto' | 'page' | 'description' | 'url' | 'fixed' | 'ask';

export interface BasePrefs {
  hidden?: boolean;
  /** What fills the text; unset is `auto`. */
  contentSource?: ContentSource;
  /** The text of a base set to `fixed`. */
  contentFixed?: string;
  /** Whether the note's text is off: the popup shows none and sends none. */
  textOff?: boolean;
  /** From an earlier version: whether the page's text was kept. */
  content?: boolean;
  fields?: Record<string, FieldPrefs>;
}

export interface Settings {
  configs: Config[];
  /** Whether Agate shows the note after saving, unless a base says otherwise. */
  openAfterSave: boolean;
  /** Changes to each base, by `baseKey`. */
  bases: Record<string, BasePrefs>;
  /** The base last used on each site, by host name. */
  sites: Record<string, string>;
  /** The base last used anywhere. */
  lastBase?: string;
  /** The popup's and the settings' appearance, as Agate's: light or dark, */
  theme: Theme;
  /** the accent color, */
  accent: Accent;
  /** and Boring Mode, the page without the accent's tint. */
  boring: boolean;
}

export const EMPTY: Settings = { configs: [], openAfterSave: true, bases: {}, sites: {}, theme: 'system', accent: 'apricot', boring: false };

/** A base, wherever it comes from: its vault's id, then its path. */
export function baseKey(vaultID: string, path: string): string {
  return `${vaultID}\n${path}`;
}

export interface BaseRef {
  key: string;
  config: Config;
  base: ConfigBase;
}

/** Every base of every vault pasted, in their order. */
export function allBases(settings: Settings): BaseRef[] {
  return settings.configs.flatMap((config) =>
    config.bases.map((base) => ({ key: baseKey(config.vault.id, base.path), config, base })),
  );
}

/** The bases offered in the popup: those not hidden. */
export function shownBases(settings: Settings): BaseRef[] {
  return allBases(settings).filter((ref) => !settings.bases[ref.key]?.hidden);
}

/** A configuration pasted: in place of its vault's, or after the others. */
export function importConfig(settings: Settings, config: Config): Settings {
  const index = settings.configs.findIndex((c) => c.vault.id === config.vault.id);
  const configs = [...settings.configs];
  if (index >= 0) configs[index] = config;
  else configs.push(config);
  return { ...settings, configs };
}

export function removeVault(settings: Settings, vaultID: string): Settings {
  const prefix = baseKey(vaultID, '');
  const bases = Object.fromEntries(Object.entries(settings.bases).filter(([key]) => !key.startsWith(prefix)));
  const sites = Object.fromEntries(Object.entries(settings.sites).filter(([, key]) => !key.startsWith(prefix)));
  return {
    ...settings,
    configs: settings.configs.filter((c) => c.vault.id !== vaultID),
    bases,
    sites,
    lastBase: settings.lastBase?.startsWith(prefix) ? undefined : settings.lastBase,
  };
}

/** The base the popup opens on: the last used on this site, else the last used, else the first. */
export function preferredBase(settings: Settings, host: string): BaseRef | undefined {
  const shown = shownBases(settings);
  for (const key of [settings.sites[host], settings.lastBase]) {
    const ref = shown.find((r) => r.key === key);
    if (ref) return ref;
  }
  return shown[0];
}

/** Remembers the base a page of this site was saved to. */
export function rememberBase(settings: Settings, host: string, key: string): Settings {
  return { ...settings, lastBase: key, sites: host ? { ...settings.sites, [host]: key } : settings.sites };
}

export function fieldPrefs(settings: Settings, key: string, field: ConfigField): FieldPrefs {
  return settings.bases[key]?.fields?.[field.id] ?? {};
}

export function shownFields(settings: Settings, ref: BaseRef): ConfigField[] {
  return ref.base.fields.filter((field) => !fieldPrefs(settings, ref.key, field).hidden);
}

/** Whether a base's text is turned off in the settings. */
export function textOff(settings: Settings, ref: BaseRef): boolean {
  return settings.bases[ref.key]?.textOff === true;
}

/** What fills a base's text as chosen, `auto` included. */
export function chosenContentSource(settings: Settings, ref: BaseRef): ContentSource {
  const prefs = settings.bases[ref.key];
  if (prefs?.contentSource) return prefs.contentSource;
  if (prefs?.content !== undefined) return prefs.content ? 'page' : 'ask';
  return 'auto';
}

/** What fills a base's text, `auto` resolved. */
export function contentSource(settings: Settings, ref: BaseRef): Exclude<ContentSource, 'auto'> {
  const chosen = chosenContentSource(settings, ref);
  return chosen === 'auto' ? (ref.base.content ? 'page' : 'ask') : chosen;
}

/** The note's text before any edit, from what fills it. */
export function initialContent(settings: Settings, ref: BaseRef, page: { content: string; selection: string; description: string; url: string }): string {
  switch (contentSource(settings, ref)) {
    case 'page':
      return page.selection || page.content;
    case 'description':
      return page.description;
    case 'url':
      return page.url;
    case 'fixed':
      return settings.bases[ref.key]?.contentFixed ?? '';
    case 'ask':
      return '';
  }
}

/** A base's changes, made with `change` on a copy. */
export function updateBase(settings: Settings, key: string, change: (prefs: BasePrefs) => BasePrefs): Settings {
  return { ...settings, bases: { ...settings.bases, [key]: change({ ...settings.bases[key] }) } };
}

export function updateField(settings: Settings, key: string, fieldID: string, change: (prefs: FieldPrefs) => FieldPrefs): Settings {
  return updateBase(settings, key, (base) => ({
    ...base,
    fields: { ...base.fields, [fieldID]: change({ ...base.fields?.[fieldID] }) },
  }));
}

// Storage: one object under one key, in the browser's local storage.

const STORAGE_KEY = 'settings';

export async function loadSettings(): Promise<Settings> {
  const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] as Partial<Settings> | undefined;
  return { ...EMPTY, ...stored };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: settings });
}

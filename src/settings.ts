// What the extension keeps in the browser: the configurations pasted from
// Agate, and what was changed here on top of them. A configuration pasted
// again replaces the old one of its vault; the changes made here stay.

import type { Config, ConfigBase, ConfigField, Value } from './contract';
import type { Source } from './fill';
import { ACCENTS, type Accent, type Theme } from './theme';

export interface FieldPrefs {
  hidden?: boolean;
  source?: Source;
  /** The value of a field set to `fixed`. */
  fixed?: Value;
}

/**
 * What fills the note's text, as a field: the page's text (or the
 * selection), its description or address, a fixed text, or nothing.
 */
export type ContentSource = 'page' | 'description' | 'url' | 'fixed' | 'ask';

export interface BasePrefs {
  hidden?: boolean;
  /** What fills the text; unset, it follows Agate: the page's text when the base keeps it. */
  contentSource?: ContentSource;
  /** The text of a base set to `fixed`. */
  contentFixed?: string;
  /** Whether the note's text is off: the popup shows none and sends none. */
  textOff?: boolean;
  fields?: Record<string, FieldPrefs>;
}

/** A rule: the popup opens on this base for the pages of this site. */
export interface SiteRule {
  /** A site, or a part of one: `youtube.com`, `github.com/zakblf`. */
  site: string;
  /** The base's `baseKey`. */
  base: string;
}

export interface Settings {
  configs: Config[];
  /** Whether saving and opening the note in Agate is the popup's main button. */
  openAfterSave: boolean;
  /** Changes to each base, by `baseKey`. */
  bases: Record<string, BasePrefs>;
  /** The base each site opens on, as set in the settings. */
  rules: SiteRule[];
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

export const EMPTY: Settings = { configs: [], openAfterSave: true, bases: {}, rules: [], sites: {}, theme: 'system', accent: 'apricot', boring: true };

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

/**
 * A configuration pasted: in place of its vault's, or after the others.
 * The extension takes the look Agate had when it made it.
 */
export function importConfig(settings: Settings, config: Config): Settings {
  const index = settings.configs.findIndex((c) => c.vault.id === config.vault.id);
  const configs = [...settings.configs];
  if (index >= 0) configs[index] = config;
  else configs.push(config);
  const { theme, accent, boring } = config.look ?? {};
  return {
    ...settings,
    configs,
    ...(theme ? { theme: theme === 'auto' ? 'system' as const : theme } : {}),
    ...(accent !== undefined && accent in ACCENTS ? { accent: accent as Accent } : {}),
    ...(boring !== undefined ? { boring } : {}),
  };
}

export function removeVault(settings: Settings, vaultID: string): Settings {
  const prefix = baseKey(vaultID, '');
  const bases = Object.fromEntries(Object.entries(settings.bases).filter(([key]) => !key.startsWith(prefix)));
  const sites = Object.fromEntries(Object.entries(settings.sites).filter(([, key]) => !key.startsWith(prefix)));
  return {
    ...settings,
    configs: settings.configs.filter((c) => c.vault.id !== vaultID),
    bases,
    rules: settings.rules.filter((rule) => !rule.base.startsWith(prefix)),
    sites,
    lastBase: settings.lastBase?.startsWith(prefix) ? undefined : settings.lastBase,
  };
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/** A site as a rule keeps it: no scheme, no `www.`, no query, in lowercase. */
export function cleanSite(text: string): string {
  return text.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
}

/**
 * The rule for a page: its site is the page's or one above it
 * (`youtube.com` for `music.youtube.com`), and its path, if it has one,
 * starts the page's. The rule that says the most wins.
 */
export function ruleFor(settings: Settings, url: string): SiteRule | undefined {
  let page: URL;
  try {
    page = new URL(url);
  } catch {
    return undefined;
  }
  // With its port when the rule gives one.
  const hosts = [page.hostname, page.host].map((host) => host.toLowerCase().replace(/^www\./, ''));
  const path = page.pathname.toLowerCase();
  let best: SiteRule | undefined;
  let bestLength = 0;
  for (const rule of settings.rules) {
    const site = cleanSite(rule.site);
    if (!site || site.length <= bestLength) continue;
    const slash = site.indexOf('/');
    const ruleHost = slash < 0 ? site : site.slice(0, slash);
    const rulePath = slash < 0 ? '' : site.slice(slash);
    if (!hosts.some((host) => host === ruleHost || host.endsWith(`.${ruleHost}`))) continue;
    if (rulePath && path !== rulePath && !path.startsWith(`${rulePath}/`)) continue;
    best = rule;
    bestLength = site.length;
  }
  return best;
}

/** The base the popup opens on: the one a rule gives the page, else the last used on its site, else the last used, else the first. */
export function preferredBase(settings: Settings, url: string): BaseRef | undefined {
  const shown = shownBases(settings);
  for (const key of [ruleFor(settings, url)?.base, settings.sites[hostOf(url)], settings.lastBase]) {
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

/** What fills a base's text: what the settings chose, else what Agate checked. */
export function contentSource(settings: Settings, ref: BaseRef): ContentSource {
  return settings.bases[ref.key]?.contentSource ?? (ref.base.content ? 'page' : 'ask');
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

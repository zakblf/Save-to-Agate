// The two messages exchanged with Agate, as docs/CONTRACT.md sets them out:
// the configuration Agate gives (pasted in the settings), and the page sent
// back in an `agate://save` link. Agate's side is VaultKit's WebSave.swift.

import { t } from './i18n';

/** The version of both messages this extension reads and writes. */
export const FORMAT = 1;

/** Above this many characters, the message goes through the clipboard. */
export const INLINE_LIMIT = 60_000;

export const FIELD_TYPES = ['text', 'number', 'rating', 'date', 'select', 'multiSelect', 'checkbox', 'url', 'image'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type Value = string | number | boolean | string[] | null;

export interface ConfigField {
  id: string;
  name: string;
  type: FieldType;
  options?: string[];
  /** The color of each option in Agate, by its text: one of the base colors' names. */
  colors?: Record<string, string>;
  max?: number;
  /** The value the base's template gives it. */
  default?: Value;
}

export interface ConfigBase {
  /** Where the base is in the vault, its category included. */
  path: string;
  name: string;
  /** An emoji, or nothing for one of Apple's symbols. */
  icon?: string | null;
  color?: string | null;
  /** The print of the base's fields when the configuration was made. */
  rev: string;
  /** Whether the page's text is kept, as checked in Agate. */
  content: boolean;
  template?: string | null;
  fields: ConfigField[];
}

/** Agate's look when the configuration was made. */
export interface ConfigLook {
  theme?: 'auto' | 'light' | 'dark';
  /** One of Agate's nine accents, by its name in lowercase (`ink`, `apricot`…). */
  accent?: string;
  boring?: boolean;
}

export interface Config {
  agate: number;
  key: string;
  vault: { id: string; name: string };
  /** When Agate made it. */
  made: string;
  look?: ConfigLook;
  bases: ConfigBase[];
}

export interface SaveMessage {
  agate: number;
  key: string;
  vault: string;
  base: string;
  rev: string;
  template?: string | null;
  title: string;
  /** Only the fields that have a value. */
  fields: Record<string, Value>;
  content?: string;
  page: { url: string; title: string };
  open: boolean;
  ticket?: number;
}

export class ConfigError extends Error {}

/** Reads a configuration copied from Agate; says what is wrong in the browser's language. */
export function parseConfig(text: string): Config {
  let data: unknown;
  try {
    data = JSON.parse(text.trim());
  } catch {
    throw new ConfigError(t('configNotAgate'));
  }
  if (!isObject(data) || typeof data.agate !== 'number') {
    throw new ConfigError(t('configNotAgate'));
  }
  if (data.agate > FORMAT) {
    throw new ConfigError(t('configNewer'));
  }
  const vault = data.vault;
  if (typeof data.key !== 'string' || !data.key || !isObject(vault) || typeof vault.id !== 'string' || !Array.isArray(data.bases)) {
    throw new ConfigError(t('configIncomplete'));
  }
  const bases = data.bases.filter(isObject).map(readBase).filter((base): base is ConfigBase => base !== null);
  return {
    agate: data.agate,
    key: data.key,
    vault: { id: vault.id, name: typeof vault.name === 'string' ? vault.name : 'Agate' },
    made: typeof data.made === 'string' ? data.made : '',
    ...(isObject(data.look) ? { look: readLook(data.look) } : {}),
    bases,
  };
}

function readLook(look: Record<string, unknown>): ConfigLook {
  return {
    ...(look.theme === 'auto' || look.theme === 'light' || look.theme === 'dark' ? { theme: look.theme } : {}),
    ...(typeof look.accent === 'string' ? { accent: look.accent } : {}),
    ...(typeof look.boring === 'boolean' ? { boring: look.boring } : {}),
  };
}

function readBase(base: Record<string, unknown>): ConfigBase | null {
  if (typeof base.path !== 'string' || !base.path) return null;
  const fields = Array.isArray(base.fields) ? base.fields.filter(isObject).map(readField) : [];
  return {
    path: base.path,
    name: typeof base.name === 'string' ? base.name : base.path,
    icon: typeof base.icon === 'string' ? base.icon : null,
    color: typeof base.color === 'string' ? base.color : null,
    rev: typeof base.rev === 'string' ? base.rev : '',
    content: base.content !== false,
    template: typeof base.template === 'string' ? base.template : null,
    // A type this extension does not know yet is left out.
    fields: fields.filter((field): field is ConfigField => field !== null),
  };
}

function readField(field: Record<string, unknown>): ConfigField | null {
  if (typeof field.id !== 'string' || !(FIELD_TYPES as readonly unknown[]).includes(field.type)) return null;
  return {
    id: field.id,
    name: typeof field.name === 'string' ? field.name : field.id,
    type: field.type as FieldType,
    options: Array.isArray(field.options) ? field.options.filter((o): o is string => typeof o === 'string') : undefined,
    colors: isObject(field.colors)
      ? Object.fromEntries(Object.entries(field.colors).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : undefined,
    max: typeof field.max === 'number' ? field.max : undefined,
    default: isValue(field.default) ? field.default : undefined,
  };
}

/**
 * The link that sends a page. A message too long for a link goes in the
 * clipboard, with a number the link repeats, which Agate checks.
 */
export function buildLink(message: SaveMessage, random: () => number = Math.random): { link: string; clipboard?: string } {
  const inline = 'agate://save?d=' + encodeBase64Url(JSON.stringify(message));
  if (inline.length <= INLINE_LIMIT) return { link: inline };
  const ticket = 10000 + Math.floor(random() * 90000);
  return { link: `agate://save?clipboard=${ticket}`, clipboard: JSON.stringify({ ...message, ticket }) };
}

/** UTF-8, then base64 with `-` and `_`, without padding. */
export function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64Url(text: string): string {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** Whether a value is worth sending: not empty. */
export function hasValue(value: Value | undefined): value is Exclude<Value, null> {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  return true;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValue(value: unknown): value is Value {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    (Array.isArray(value) && value.every((v) => typeof v === 'string'))
  );
}

// What fills each field of a base from the page: the source picked in the
// settings, or, left on automatic, a guess from the field's type and name.

import type { ConfigField, FieldType, Value } from './contract';

/** What the extension reads from a page. */
export interface PageData {
  url: string;
  title: string;
  description: string;
  author: string;
  site: string;
  /** As the page gives it; `publishedDay` is the day, when it can be read. */
  published: string;
  /** The page's main image. */
  image: string;
  /** Other images worth offering as a cover, the main one first. */
  images: string[];
  /** The article, in Markdown. */
  content: string;
  /** What was selected, in Markdown; empty when nothing was. */
  selection: string;
}

export type Source = 'auto' | 'title' | 'url' | 'description' | 'author' | 'site' | 'published' | 'image' | 'fixed' | 'ask';

/** What `auto` became: a part of the page, the template's value, or nothing. */
export type AutoSource = Exclude<Source, 'auto' | 'fixed'> | 'template';

export const SOURCE_LABELS: Record<Source, string> = {
  auto: 'Automatique',
  title: 'Titre de la page',
  url: 'Adresse de la page',
  description: 'Description',
  author: 'Auteur',
  site: 'Nom du site',
  published: 'Date de publication',
  image: 'Image principale',
  fixed: 'Valeur fixe',
  ask: 'Laisser vide',
};

/** The sources that make sense for a type of field, in menu order. */
export function sourcesFor(type: FieldType): Source[] {
  switch (type) {
    case 'text':
      return ['auto', 'title', 'url', 'description', 'author', 'site', 'published', 'fixed', 'ask'];
    case 'url':
      return ['auto', 'url', 'image', 'fixed', 'ask'];
    case 'image':
      return ['auto', 'image', 'fixed', 'ask'];
    case 'date':
      return ['auto', 'published', 'fixed', 'ask'];
    default:
      return ['auto', 'fixed', 'ask'];
  }
}

/** Lowercase, without accents, for matching names in French or English. */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

const NAMES: { pattern: RegExp; type: FieldType[]; source: AutoSource }[] = [
  { pattern: /\b(auteur|autrice|author|ecrit par|par|by|writer)\b/, type: ['text'], source: 'author' },
  { pattern: /\b(description|resume|summary|extrait|excerpt|chapeau)\b/, type: ['text'], source: 'description' },
  { pattern: /\b(site|media|publication|journal|source)\b/, type: ['text'], source: 'site' },
  { pattern: /\b(titre|title)\b/, type: ['text'], source: 'title' },
  { pattern: /\b(publie|publiee|publication|published|parution|paru|date)\b/, type: ['date'], source: 'published' },
  { pattern: /\b(url|lien|link|adresse|source|page|web)\b/, type: ['url'], source: 'url' },
  { pattern: /\b(couverture|cover|image|vignette|thumbnail|illustration|photo)\b/, type: ['image', 'url'], source: 'image' },
];

/**
 * What a field left on automatic takes: its name first (Auteur, Source,
 * Publié…), then its type: the first web address field takes the page's
 * address, the first image field its main image. Choices, numbers, stars
 * and boxes keep the template's value. Anything else stays empty.
 */
export function autoSource(field: ConfigField, fields: ConfigField[]): AutoSource {
  const name = plain(field.name);
  for (const rule of NAMES) {
    if (rule.type.includes(field.type) && rule.pattern.test(name)) return rule.source;
  }
  const first = fields.find((f) => f.type === field.type);
  if (field.type === 'url' && first?.id === field.id) return 'url';
  if (field.type === 'image' && first?.id === field.id) return 'image';
  if (['select', 'multiSelect', 'checkbox', 'rating', 'number'].includes(field.type)) return 'template';
  return 'ask';
}

/** The value a field starts with in the popup. */
export function initialValue(field: ConfigField, fields: ConfigField[], page: PageData, source: Source = 'auto', fixed?: Value): Value {
  const resolved = source === 'auto' ? autoSource(field, fields) : source;
  switch (resolved) {
    case 'fixed':
      return fit(fixed ?? null, field);
    case 'template':
      return fit(field.default ?? null, field);
    case 'ask':
      return null;
    case 'title':
      return fit(page.title, field);
    case 'url':
      return fit(page.url, field);
    case 'description':
      return fit(page.description, field);
    case 'author':
      return fit(page.author, field);
    case 'site':
      return fit(page.site, field);
    case 'published':
      return fit(field.type === 'date' ? day(page.published) : page.published, field);
    case 'image':
      return fit(page.image, field);
  }
}

/** A value in the shape its field keeps; null when it does not fit. */
export function fit(value: Value, field: ConfigField): Value {
  if (value === null || value === undefined) return null;
  switch (field.type) {
    case 'text':
    case 'url':
    case 'image':
    case 'select':
      if (Array.isArray(value)) return value[0] ?? null;
      return String(value).replace(/\s*\n\s*/g, ' ').trim() || null;
    case 'multiSelect':
      if (Array.isArray(value)) return value;
      return typeof value === 'string' && value.trim() ? [value.trim()] : null;
    case 'number': {
      const n = typeof value === 'number' ? value : parseFloat(String(value));
      return Number.isFinite(n) ? n : null;
    }
    case 'rating': {
      const n = typeof value === 'number' ? value : parseFloat(String(value));
      if (!Number.isFinite(n)) return null;
      const stars = Math.min(Math.round(n), field.max ?? 5);
      return stars >= 1 ? stars : null;
    }
    case 'date':
      return typeof value === 'string' ? day(value) : null;
    case 'checkbox':
      if (typeof value === 'boolean') return value;
      if (value === 'true' || value === 'false') return value === 'true';
      return null;
  }
}

/** `2025-03-02` from a date as pages write it; null when it can't be read. */
export function day(text: string): string | null {
  const trimmed = text.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

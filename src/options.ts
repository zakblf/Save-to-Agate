// The settings, in one column in the middle of the page, as Agate's, with
// a quiet list of the sections on the left: General (the look, what
// happens after saving, the shortcut), Agate (the configuration pasted
// from it), then each base: whether the popup offers it, and what fills
// each field and the note's text. Every change is saved at once.

import { ConfigError, parseConfig, type ConfigField, type Value } from './contract';
import { BASE_COLORS, h } from './dom';
import { autoSource, sourceLabel, sourcesFor, type Source } from './fill';
import { count, localizePage, t, uiLanguage } from './i18n';
import {
  allBases,
  fieldPrefs,
  importConfig,
  chosenContentSource,
  loadSettings,
  removeVault,
  saveSettings,
  updateBase,
  updateField,
  type BaseRef,
  type ContentSource,
  type Settings,
} from './settings';
import { ACCENTS, applyLook, type Accent, type Theme } from './theme';

const app = document.getElementById('app')!;
let settings: Settings;
/** What the last paste did, shown under the box. */
let notice: { text: string; error: boolean } | null = null;
let shortcut = '';

localizePage();
document.title = t('settingsTitle');
void Promise.all([loadSettings(), chrome.commands?.getAll?.() ?? []]).then(([loaded, commands]) => {
  settings = loaded;
  shortcut = commands.find((c) => c.name === '_execute_action')?.shortcut ?? '';
  render();
});

async function change(next: Settings, redraw = false) {
  settings = next;
  await saveSettings(settings);
  if (redraw) render();
}

function render() {
  applyLook(settings);
  const bases = allBases(settings);
  app.replaceChildren(
    h('nav', { class: 'toc', 'aria-label': t('onThisPage') },
      h('a', { href: '#general' }, t('general')),
      h('a', { href: '#agate' }, t('sectionAgate')),
      ...(bases.length ? [h('a', { href: '#bases' }, t('sectionBases'))] : []),
      ...bases.map((ref, index) => h('a', { href: `#base-${index}`, class: 'sub' }, ref.base.name)),
    ),
    h('header', { class: 'settings-head' },
      h('img', { src: 'icons/128.png', alt: '', class: 'settings-icon' }),
      h('h1', {}, t('extName')),
    ),
    generalSection(),
    agateSection(),
    ...(settings.configs.length ? [basesSection()] : []),
  );
  followSections();
}

/** The list on the left lights the section in view. */
let observer: IntersectionObserver | undefined;
function followSections() {
  observer?.disconnect();
  const links = new Map(Array.from(document.querySelectorAll<HTMLAnchorElement>('.toc a')).map((a) => [a.hash.slice(1), a]));
  const visible = new Set<string>();
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target.id);
      else visible.delete(entry.target.id);
    }
    const current = [...links.keys()].reverse().find((id) => visible.has(id) && document.getElementById(id)?.classList.contains('base'))
      ?? [...links.keys()].find((id) => visible.has(id));
    for (const [id, link] of links) link.classList.toggle('current', id === current);
  }, { rootMargin: '-10% 0px -45% 0px' });
  for (const id of links.keys()) {
    const target = document.getElementById(id);
    if (target) observer.observe(target);
  }
}

// MARK: General

function generalSection(): HTMLElement {
  const themes: [Theme, string][] = [['system', t('themeSystem')], ['light', t('themeLight')], ['dark', t('themeDark')]];
  return h('section', { id: 'general' },
    h('h2', { class: 'section-title' }, t('general')),
    h('div', { class: 'card rows' },
      h('div', { class: 'row' },
        h('span', { class: 'row-title', id: 'appearance' }, t('appearance')),
        h('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': 'appearance' },
          ...themes.map(([theme, label]) =>
            h('button', { type: 'button', role: 'radio', 'aria-checked': String(settings.theme === theme), 'data-theme-choice': theme,
              onclick: () => void change({ ...settings, theme }, true) }, label)),
        ),
      ),
      h('div', { class: 'row' },
        h('span', { class: 'row-title', id: 'accent' }, t('accentColor')),
        h('div', { class: 'swatches', role: 'radiogroup', 'aria-labelledby': 'accent' },
          ...(Object.keys(ACCENTS) as Accent[]).map((accent) =>
            h('button', { type: 'button', role: 'radio', class: 'swatch', 'aria-checked': String(settings.accent === accent),
              'aria-label': t(`accent_${accent}` as const), title: t(`accent_${accent}` as const), 'data-accent': accent,
              style: `--swatch: ${ACCENTS[accent]}`, onclick: () => void change({ ...settings, accent }, true) })),
        ),
      ),
      h('label', { class: 'row' },
        h('span', { class: 'row-title' }, t('boringMode')),
        toggle(settings.boring, (on) => void change({ ...settings, boring: on }, true), 'boring'),
      ),
      h('label', { class: 'row' },
        h('span', { class: 'row-title' }, t('openAfterSave')),
        toggle(settings.openAfterSave, (on) => void change({ ...settings, openAfterSave: on }), 'open-after-save'),
      ),
      h('div', { class: 'row' },
        h('span', { class: 'row-title' }, t('shortcut')),
        h('button', { type: 'button', class: 'pill', onclick: () => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }) },
          shortcut || t('notSet')),
      ),
    ),
  );
}

/** A switch: a checkbox drawn as one. */
function toggle(checked: boolean, onChange: (on: boolean) => void, id?: string, label?: string): HTMLElement {
  return h('input', { type: 'checkbox', class: 'switch', id, checked, role: 'switch', 'aria-label': label,
    onchange: (event: Event) => onChange((event.target as HTMLInputElement).checked) });
}

// MARK: Agate

function agateSection(): HTMLElement {
  const area = h('textarea', { rows: 3, placeholder: t('pastePlaceholder'), spellcheck: false, 'aria-label': t('pastePlaceholder') });
  const paste = () => {
    try {
      const config = parseConfig(area.value);
      const known = settings.configs.some((c) => c.vault.id === config.vault.id);
      notice = { text: known ? t('vaultUpdated', config.vault.name) : t('vaultAdded', config.vault.name), error: false };
      void change(importConfig(settings, config), true);
    } catch (error) {
      notice = { text: error instanceof ConfigError ? error.message : String(error), error: true };
      render();
      const again = document.querySelector<HTMLTextAreaElement>('#agate textarea');
      if (again) again.value = area.value;
    }
  };
  return h('section', { id: 'agate' },
    h('h2', { class: 'section-title' }, t('sectionAgate')),
    h('div', { class: 'card rows' },
      ...settings.configs.map((config) =>
        h('div', { class: 'row' },
          h('div', { class: 'row-text' },
            h('span', { class: 'row-title' }, config.vault.name),
            h('span', { class: 'hint' }, [count(config.bases.length, 'basesOne', 'basesMany'), config.made ? t('configOf', madeDate(config.made)) : ''].filter(Boolean).join(' · ')),
          ),
          h('button', { type: 'button', class: 'pill', onclick: () => { notice = null; void change(removeVault(settings, config.vault.id), true); } }, t('remove')),
        )),
      h('div', { class: 'row paste' },
        h('span', { class: 'hint' }, t('linkHint')),
        area,
        h('div', { class: 'paste-actions' },
          notice ? h('p', { class: notice.error ? 'status error' : 'status', role: 'status' }, notice.text) : h('span', {}),
          h('button', { type: 'button', class: 'primary', id: 'paste', onclick: paste }, settings.configs.length ? t('importConfig') : t('connect')),
        ),
      ),
    ),
  );
}

function madeDate(made: string): string {
  const date = new Date(made);
  return Number.isNaN(date.getTime()) ? made : date.toLocaleDateString(uiLanguage(), { day: 'numeric', month: 'long', year: 'numeric' });
}

// MARK: Bases

function basesSection(): HTMLElement {
  return h('section', { id: 'bases' },
    h('h2', { class: 'section-title' }, t('sectionBases')),
    ...allBases(settings).map((ref, index) => baseCard(ref, index)),
  );
}

function baseCard(ref: BaseRef, index: number): HTMLElement {
  const prefs = settings.bases[ref.key] ?? {};
  const shown = !prefs.hidden;
  const several = settings.configs.length > 1;
  return h('div', { id: `base-${index}`, class: shown ? 'card rows base' : 'card rows base hidden-base', 'data-base': ref.base.path },
    h('label', { class: 'row base-head' },
      h('span', { class: 'base-dot', style: `--dot: ${BASE_COLORS[ref.base.color ?? ''] ?? BASE_COLORS.gray}`, 'aria-hidden': 'true' }),
      h('span', { class: 'base-name' }, ref.base.name, several ? h('span', { class: 'hint' }, ` · ${ref.config.vault.name}`) : null),
      h('span', { class: 'hint' }, t('inPopup')),
      toggle(shown, (on) => void change(updateBase(settings, ref.key, (p) => ({ ...p, hidden: !on })), true)),
    ),
    ...(shown ? [
      ...(ref.base.fields.length === 0 ? [h('p', { class: 'hint fields-none' }, t('noFields'))] : []),
      h('table', { class: 'fields' },
        h('thead', {}, h('tr', {}, h('th', {}, t('colField')), h('th', {}, t('colFilledBy')), h('th', {}, t('colShown')))),
        h('tbody', {}, ...ref.base.fields.map((field) => fieldRow(ref, field)), textRow(ref)),
      ),
    ] : []),
  );
}

/** The note's text, filled as a field is: the page's text, or something else. */
function textRow(ref: BaseRef): HTMLElement {
  const chosen = chosenContentSource(settings, ref);
  const sources: [ContentSource, string][] = [
    ['auto', ref.base.content ? t('autoFrom', t('pageText').toLocaleLowerCase(uiLanguage())) : t('autoEmpty')],
    ['page', t('pageText')],
    ['description', t('source_description')],
    ['url', t('source_url')],
    ['fixed', t('source_fixed')],
    ['ask', t('source_ask')],
  ];
  const label = `${t('noteText')}: ${t('colFilledBy')}`;
  return h('tr', { class: 'text-row', 'data-field': 'text' },
    h('td', {}, t('noteText')),
    h('td', {},
      h('span', { class: 'select pill-select' },
        h('select', { 'aria-label': label, onchange: (event: Event) => {
          const contentSource = (event.target as HTMLSelectElement).value as ContentSource;
          void change(updateBase(settings, ref.key, (p) => ({ ...p, contentSource, content: undefined })), true);
        } }, ...sources.map(([value, name]) => h('option', { value, selected: value === chosen }, name))),
      ),
      chosen === 'fixed'
        ? h('div', { class: 'fixed' }, h('textarea', { rows: 3, 'aria-label': `${t('noteText')}: ${t('source_fixed')}`,
            value: settings.bases[ref.key]?.contentFixed ?? '',
            onchange: (event: Event) => {
              const contentFixed = (event.target as HTMLTextAreaElement).value;
              void change(updateBase(settings, ref.key, (p) => ({ ...p, contentFixed })));
            } }))
        : null,
    ),
    h('td', {}),
  );
}

function fieldRow(ref: BaseRef, field: ConfigField): HTMLElement {
  const prefs = fieldPrefs(settings, ref.key, field);
  const source = prefs.source ?? 'auto';
  const auto = autoSource(field, ref.base.fields);
  const autoLabel = auto === 'template'
    ? hasDefault(field.default) ? t('autoTemplateValue', shown(field.default!)) : t('autoTemplate')
    : auto === 'ask' ? t('autoEmpty') : t('autoFrom', sourceLabel(auto).toLocaleLowerCase(uiLanguage()));
  return h('tr', { class: prefs.hidden ? 'off' : '', 'data-field': field.id },
    h('td', {}, field.name),
    h('td', {},
      h('span', { class: 'select pill-select' },
        h('select', { 'aria-label': `${field.name}: ${t('colFilledBy')}`, onchange: (event: Event) => {
          const next = (event.target as HTMLSelectElement).value as Source;
          void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, source: next })), true);
        } },
          ...sourcesFor(field.type).map((s) => h('option', { value: s, selected: s === source }, s === 'auto' ? autoLabel : sourceLabel(s))),
        ),
      ),
      source === 'fixed' ? fixedInput(ref, field, prefs.fixed ?? null) : null,
    ),
    h('td', {}, h('input', { type: 'checkbox', checked: !prefs.hidden, 'aria-label': t('showField', field.name),
      onchange: (event: Event) => {
        const on = (event.target as HTMLInputElement).checked;
        void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, hidden: !on })), true);
      } })),
  );
}

/** A template's value as the menu shows it. */
function shown(value: Value): string {
  if (typeof value === 'boolean') return value ? t('checked') : t('unchecked');
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function hasDefault(value: Value | undefined): boolean {
  return value !== undefined && value !== null && value !== '';
}

/** The value of a field set to a fixed value, in its type's input. */
function fixedInput(ref: BaseRef, field: ConfigField, value: Value): HTMLElement {
  const save = (fixed: Value) => void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, fixed })));
  const label = `${field.name}: ${t('source_fixed')}`;
  const input = (() => {
    switch (field.type) {
      case 'checkbox':
        return h('input', { type: 'checkbox', checked: value === true, 'aria-label': label, onchange: (e: Event) => save((e.target as HTMLInputElement).checked) });
      case 'select':
        return h('span', { class: 'select pill-select' }, h('select', { 'aria-label': label, onchange: (e: Event) => save((e.target as HTMLSelectElement).value || null) },
          h('option', { value: '' }, ''), ...(field.options ?? []).map((o) => h('option', { value: o, selected: o === value }, o))));
      case 'multiSelect':
        return h('input', { type: 'text', 'aria-label': label, placeholder: t('commaValues'), value: Array.isArray(value) ? value.join(', ') : '',
          onchange: (e: Event) => save((e.target as HTMLInputElement).value.split(',').map((s) => s.trim()).filter(Boolean)) });
      case 'rating':
      case 'number':
        return h('input', { type: 'number', 'aria-label': label, step: 'any', min: field.type === 'rating' ? 1 : undefined, max: field.type === 'rating' ? field.max ?? 5 : undefined,
          value: typeof value === 'number' ? String(value) : '',
          onchange: (e: Event) => { const n = parseFloat((e.target as HTMLInputElement).value); save(Number.isFinite(n) ? n : null); } });
      case 'date':
        return h('input', { type: 'date', 'aria-label': label, value: typeof value === 'string' ? value : '', onchange: (e: Event) => save((e.target as HTMLInputElement).value || null) });
      default:
        return h('input', { type: 'text', 'aria-label': label, value: typeof value === 'string' ? value : '', onchange: (e: Event) => save((e.target as HTMLInputElement).value) });
    }
  })();
  return h('div', { class: 'fixed' }, input);
}

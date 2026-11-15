// The settings, in one column in the middle of the page, as Agate's, with
// a quiet list of the sections on the left: General (the look, what
// happens after saving, the shortcut), Agate (the configurations pasted
// from it), then the bases, each closed to one row until opened to show
// what fills its fields and the note's text. Every change is saved at once.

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
  const y = window.scrollY;
  app.replaceChildren(
    h('nav', { class: 'toc', 'aria-label': t('onThisPage') },
      h('a', { href: '#general' }, t('general')),
      h('a', { href: '#agate' }, t('sectionAgate')),
      ...(settings.configs.length ? [h('a', { href: '#bases' }, t('sectionBases'))] : []),
    ),
    h('header', { class: 'settings-head' },
      h('img', { src: 'icons/128.png', alt: '', class: 'settings-icon' }),
      h('h1', {}, t('extName')),
    ),
    generalSection(),
    agateSection(),
    ...(settings.configs.length ? [basesSection()] : []),
  );
  window.scrollTo(0, y);
  markCurrent();
}

/** The list on the left lights the section being read: the last one whose
    title has passed the upper third of the window, or the last one when the
    page is scrolled to its end. A click lights its link until the next
    scroll by hand, even when the page cannot bring that section to the top. */
let clicked: string | undefined;
function markCurrent() {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.toc a'));
  const sections = links.map((a) => document.getElementById(a.hash.slice(1))).filter((s): s is HTMLElement => s !== null);
  if (sections.length === 0) return;
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  let current = sections[0].id;
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= window.innerHeight / 3) current = section.id;
  }
  if (atEnd) current = sections[sections.length - 1].id;
  if (clicked) current = clicked;
  for (const link of links) link.classList.toggle('current', link.hash.slice(1) === current);
}
window.addEventListener('scroll', () => requestAnimationFrame(markCurrent), { passive: true });
window.addEventListener('resize', () => requestAnimationFrame(markCurrent));
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest?.<HTMLAnchorElement>('.toc a');
  if (!link) return;
  event.preventDefault();
  clicked = link.hash.slice(1);
  document.getElementById(clicked)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  markCurrent();
});
// Scrolling by hand lets the position decide again.
for (const type of ['wheel', 'touchmove', 'keydown'] as const) {
  window.addEventListener(type, () => { clicked = undefined; }, { passive: true });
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
        h('button', { type: 'button', class: 'quiet', onclick: () => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }) },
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

/** Whether the box to paste a configuration is open; it always is before the first. */
let pasting = false;

function agateSection(): HTMLElement {
  const open = pasting || settings.configs.length === 0;
  const area = h('textarea', { rows: 3, placeholder: t('pastePlaceholder'), spellcheck: false, 'aria-label': t('pastePlaceholder') });
  const paste = () => {
    try {
      const config = parseConfig(area.value);
      const known = settings.configs.some((c) => c.vault.id === config.vault.id);
      notice = { text: known ? t('vaultUpdated', config.vault.name) : t('vaultAdded', config.vault.name), error: false };
      pasting = false;
      void change(importConfig(settings, config), true);
    } catch (error) {
      notice = { text: error instanceof ConfigError ? error.message : String(error), error: true };
      render();
      const again = document.querySelector<HTMLTextAreaElement>('#agate textarea');
      if (again) again.value = area.value;
    }
  };
  const status = notice ? h('p', { class: notice.error ? 'status error' : 'status', role: 'status' }, notice.text) : null;
  return h('section', { id: 'agate' },
    h('h2', { class: 'section-title' }, t('sectionAgate')),
    h('div', { class: 'card rows' },
      ...settings.configs.map((config) =>
        h('div', { class: 'row' },
          h('span', { class: 'row-title' }, config.vault.name),
          h('span', { class: 'row-value' }, count(config.bases.length, 'basesOne', 'basesMany')),
          h('button', { type: 'button', class: 'quiet', onclick: () => { notice = null; void change(removeVault(settings, config.vault.id), true); } }, t('remove')),
        )),
      open
        ? h('div', { class: 'row paste' },
            h('span', { class: 'hint' }, t('linkHint')),
            area,
            h('div', { class: 'paste-actions' },
              status ?? h('span', {}),
              h('div', { class: 'paste-buttons' },
                settings.configs.length ? h('button', { type: 'button', class: 'quiet', onclick: () => { pasting = false; notice = null; render(); } }, t('cancel')) : null,
                h('button', { type: 'button', class: 'primary', id: 'paste', onclick: paste }, settings.configs.length ? t('importConfig') : t('connect')),
              ),
            ),
          )
        : h('div', { class: 'row' },
            status ?? h('span', { class: 'row-title' }),
            h('button', { type: 'button', class: 'quiet accent', id: 'paste-new', onclick: () => {
              pasting = true;
              notice = null;
              render();
              document.querySelector<HTMLTextAreaElement>('#agate textarea')?.focus();
            } }, t('pasteNew')),
          ),
    ),
  );
}

// MARK: Bases

/** The bases opened to show their fields; all are closed at first. */
const opened = new Set<string>();

function basesSection(): HTMLElement {
  return h('section', { id: 'bases' },
    h('h2', { class: 'section-title' }, t('sectionBases')),
    h('div', { class: 'card rows' }, ...allBases(settings).map((ref) => baseRow(ref))),
  );
}

/** A base: its name, which opens its fields, and whether the popup offers it. */
function baseRow(ref: BaseRef): HTMLElement {
  const prefs = settings.bases[ref.key] ?? {};
  const shown = !prefs.hidden;
  const open = shown && opened.has(ref.key);
  const several = settings.configs.length > 1;
  const mark = ref.base.icon
    ? h('span', { class: 'base-icon', 'aria-hidden': 'true' }, ref.base.icon)
    : h('span', { class: 'base-dot', style: `--dot: ${BASE_COLORS[ref.base.color ?? ''] ?? BASE_COLORS.gray}`, 'aria-hidden': 'true' });
  return h('div', { class: ['base', shown ? '' : 'hidden-base', open ? 'open' : ''].filter(Boolean).join(' '), 'data-base': ref.base.path },
    h('div', { class: 'row base-head' },
      h('button', { type: 'button', class: 'disclosure', 'aria-expanded': String(open), disabled: !shown,
        onclick: () => { if (opened.has(ref.key)) opened.delete(ref.key); else opened.add(ref.key); render(); } },
        h('span', { class: 'chevron', 'aria-hidden': 'true' }),
        mark,
        h('span', { class: 'base-name' }, ref.base.name),
        several ? h('span', { class: 'row-value' }, ref.config.vault.name) : null,
      ),
      toggle(shown, (on) => void change(updateBase(settings, ref.key, (p) => ({ ...p, hidden: !on })), true), undefined, t('inPopup')),
    ),
    ...(open ? [h('div', { class: 'fields' },
      ...(ref.base.fields.length === 0 ? [h('p', { class: 'hint fields-none' }, t('noFields'))] : []),
      ...ref.base.fields.map((field) => fieldRow(ref, field)),
      textRow(ref),
    )] : []),
  );
}

/** A menu without a box: the chosen source in gray, a chevron after it.
    The words are drawn by a span, as wide as they are; the menu lies over it,
    unseen, and opens on a click. */
function quietSelect(label: string, options: [string, string][], chosen: string, onChange: (value: string) => void): HTMLElement {
  return h('span', { class: 'quiet-select' },
    h('span', { class: 'quiet-label', 'aria-hidden': 'true' }, options.find(([value]) => value === chosen)?.[1] ?? ''),
    h('select', { 'aria-label': label, onchange: (event: Event) => onChange((event.target as HTMLSelectElement).value) },
      ...options.map(([value, name]) => h('option', { value, selected: value === chosen }, name))));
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
  return h('div', { class: 'field text-row', 'data-field': 'text' },
    h('span', {}),
    h('span', { class: 'field-name' }, t('noteText')),
    quietSelect(`${t('noteText')}: ${t('colFilledBy')}`, sources, chosen, (value) => {
      const contentSource = value as ContentSource;
      void change(updateBase(settings, ref.key, (p) => ({ ...p, contentSource, content: undefined })), true);
    }),
    chosen === 'fixed'
      ? h('div', { class: 'fixed' }, h('textarea', { rows: 3, 'aria-label': `${t('noteText')}: ${t('source_fixed')}`,
          value: settings.bases[ref.key]?.contentFixed ?? '',
          onchange: (event: Event) => {
            const contentFixed = (event.target as HTMLTextAreaElement).value;
            void change(updateBase(settings, ref.key, (p) => ({ ...p, contentFixed })));
          } }))
      : null,
  );
}

/** A field: shown in the popup or not, and what fills it. */
function fieldRow(ref: BaseRef, field: ConfigField): HTMLElement {
  const prefs = fieldPrefs(settings, ref.key, field);
  const source = prefs.source ?? 'auto';
  const auto = autoSource(field, ref.base.fields);
  const autoLabel = auto === 'template'
    ? hasDefault(field.default) ? t('autoTemplateValue', shown(field.default!)) : t('autoTemplate')
    : auto === 'ask' ? t('autoEmpty') : t('autoFrom', sourceLabel(auto).toLocaleLowerCase(uiLanguage()));
  return h('div', { class: prefs.hidden ? 'field off' : 'field', 'data-field': field.id },
    h('input', { type: 'checkbox', checked: !prefs.hidden, 'aria-label': t('showField', field.name), title: t('colShown'),
      onchange: (event: Event) => {
        const on = (event.target as HTMLInputElement).checked;
        void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, hidden: !on })), true);
      } }),
    h('span', { class: 'field-name' }, field.name),
    quietSelect(`${field.name}: ${t('colFilledBy')}`,
      sourcesFor(field.type).map((s): [string, string] => [s, s === 'auto' ? autoLabel : sourceLabel(s)]), source,
      (value) => void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, source: value as Source })), true)),
    source === 'fixed' ? fixedInput(ref, field, prefs.fixed ?? null) : null,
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

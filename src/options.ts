// The settings, in one column in the middle of the page, as Agate's:
// General (the look, what happens after saving, the shortcut), Agate (the
// configurations pasted from it), then the bases, each closed to one row
// until opened to show what fills its fields and the note's text. Every change is saved at once.

import { ConfigError, parseConfig, type ConfigField, type Value } from './contract';
import { BASE_COLORS, choiceMenu, h } from './dom';
import { autoSource, sourceLabel, sourcesFor, type Source } from './fill';
import { count, localizePage, t, uiLanguage } from './i18n';
import {
  allBases,
  fieldPrefs,
  importConfig,
  contentSource,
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
    h('header', { class: 'settings-head' },
      h('img', { src: 'icons/128.png', alt: '', class: 'settings-icon' }),
      h('h1', {}, t('extName')),
    ),
    generalSection(),
    agateSection(),
    ...(settings.configs.length ? [basesSection()] : []),
  );
  window.scrollTo(0, y);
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

/** Whether the field to paste a configuration is open; it always is before the first. */
let pasting = false;

function agateSection(): HTMLElement {
  const first = settings.configs.length === 0;
  const open = pasting || first;
  const close = () => { pasting = false; notice = null; render(); };
  const input = h('input', { type: 'text', class: 'paste-input', placeholder: t('pastePlaceholder'), spellcheck: false, autocomplete: 'off',
    'aria-label': t('pastePlaceholder'),
    onkeydown: (event: KeyboardEvent) => {
      if (event.key === 'Enter') { event.preventDefault(); paste(); }
      if (event.key === 'Escape' && !first) { event.preventDefault(); close(); }
    },
    // Left empty, the field closes again.
    onfocusout: (event: FocusEvent) => {
      if (!first && !input.value && (event.relatedTarget as Element | null)?.id !== 'paste') close();
    },
  });
  const paste = () => {
    try {
      const config = parseConfig(input.value);
      const known = settings.configs.some((c) => c.vault.id === config.vault.id);
      notice = { text: known ? t('vaultUpdated', config.vault.name) : t('vaultAdded', config.vault.name), error: false };
      pasting = false;
      void change(importConfig(settings, config), true);
    } catch (error) {
      notice = { text: error instanceof ConfigError ? error.message : String(error), error: true };
      const value = input.value;
      render();
      const again = document.querySelector<HTMLInputElement>('#agate .paste-input');
      if (again) { again.value = value; again.focus(); }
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
            input,
            h('button', { type: 'button', class: 'primary', id: 'paste', onclick: paste }, first ? t('connect') : t('importConfig')),
          )
        : h('div', { class: 'row' },
            h('span', { class: 'row-title' }),
            h('button', { type: 'button', class: 'quiet accent', id: 'paste-new', onclick: () => {
              pasting = true;
              notice = null;
              render();
              document.querySelector<HTMLInputElement>('#agate .paste-input')?.focus();
            } }, t('pasteNew')),
          ),
    ),
    status,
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

/** A group of a field's menu: what the page gives, the field's values, or none. */
interface MenuGroup { label?: string; items: [string, string][] }

/** A menu without a box: what the field takes, drawn as wide as it is, a
    chevron after it; the menu lies over it, unseen, and opens on a click. */
function quietMenu(label: string, groups: MenuGroup[], chosen: string, shown: Node | string, onChange: (value: string) => void): HTMLElement {
  return h('span', { class: 'quiet-select' },
    h('span', { class: 'quiet-label', 'aria-hidden': 'true' }, shown),
    h('select', { 'aria-label': label, onchange: (event: Event) => onChange((event.target as HTMLSelectElement).value) },
      ...groups.flatMap((group): HTMLElement[] => {
        const options = group.items.map(([value, name]) => h('option', { value, selected: value === chosen }, name));
        // A group with no name is set apart by a line, as menus do.
        return group.label ? [h('optgroup', { label: group.label }, ...options)] : [h('hr'), ...options];
      })));
}

/** What comes from the page: a small pill in the accent. */
function pagePill(text: string): HTMLElement {
  return h('span', { class: 'page-pill' }, text);
}

const gray = (text: string) => h('span', { class: 'gray' }, text);

/** The note's text, filled as a field is: from the page, a value, or empty. */
function textRow(ref: BaseRef): HTMLElement {
  const source = contentSource(settings, ref);
  const off = settings.bases[ref.key]?.textOff === true;
  const fromPage: [ContentSource, string][] = [['page', t('pageText')], ['description', t('source_description')], ['url', t('source_url')]];
  const fixedText = settings.bases[ref.key]?.contentFixed ?? '';
  const chosen = source === 'fixed' ? 'custom' : source === 'ask' ? 'empty' : `src:${source}`;
  const shownAs = source === 'fixed' ? (fixedText.trim() ? fixedText.trim().split('\n')[0] : gray(t('customValue')))
    : source === 'ask' ? gray(t('empty'))
    : pagePill(fromPage.find(([s]) => s === source)?.[1] ?? '');
  return h('div', { class: off ? 'field text-row off' : 'field text-row', 'data-field': 'text' },
    h('input', { type: 'checkbox', checked: !off, 'aria-label': t('showField', t('noteText')), title: t('colShown'),
      onchange: (event: Event) => {
        const on = (event.target as HTMLInputElement).checked;
        void change(updateBase(settings, ref.key, (p) => ({ ...p, textOff: !on })), true);
      } }),
    h('span', { class: 'field-name' }, t('noteText')),
    quietMenu(`${t('noteText')}: ${t('colFilledBy')}`, [
      { label: t('fromPage'), items: fromPage.map(([s, name]) => [`src:${s}`, name]) },
      { label: t('valueGroup'), items: [['custom', t('customValue')]] },
      { items: [['empty', t('empty')]] },
    ], chosen, shownAs, (value) => {
      const contentSource: ContentSource = value === 'custom' ? 'fixed' : value === 'empty' ? 'ask' : value.slice(4) as ContentSource;
      void change(updateBase(settings, ref.key, (p) => ({ ...p, contentSource, content: undefined })), true);
    }),
    source === 'fixed' && !off
      ? h('div', { class: 'fixed' }, h('textarea', { rows: 3, 'aria-label': `${t('noteText')}: ${t('customValue')}`,
          value: fixedText,
          onchange: (event: Event) => {
            const contentFixed = (event.target as HTMLTextAreaElement).value;
            void change(updateBase(settings, ref.key, (p) => ({ ...p, contentFixed })), true);
          } }))
      : null,
  );
}

/** The values a field's menu offers, by type; `custom` asks for one. */
function valueItems(field: ConfigField, current: Value): [string, string][] {
  const val = (value: Value) => `val:${JSON.stringify(value)}`;
  switch (field.type) {
    case 'select': {
      const options = [...(field.options ?? [])];
      if (typeof current === 'string' && current && !options.includes(current)) options.push(current);
      return options.map((o) => [val(o), o]);
    }
    case 'multiSelect':
      return [...(field.options ?? []).map((o): [string, string] => [val([o]), o]), ['custom', t('customValue')]];
    case 'checkbox':
      return [[val(true), capital(t('checked'))], [val(false), capital(t('unchecked'))]];
    case 'rating':
      return Array.from({ length: field.max ?? 5 }, (_, i): [string, string] => [val(i + 1), '★'.repeat(i + 1)]);
    default:
      return [['custom', t('customValue')]];
  }
}

function capital(text: string): string {
  return text.charAt(0).toLocaleUpperCase(uiLanguage()) + text.slice(1);
}

/** A field: shown in the popup or not, and what fills it, all in one menu. */
function fieldRow(ref: BaseRef, field: ConfigField): HTMLElement {
  const prefs = fieldPrefs(settings, ref.key, field);
  // Left on automatic, the field takes what the guess gives: a part of the
  // page, the value a new note gets in Agate, or nothing.
  const auto = autoSource(field, ref.base.fields);
  const set = prefs.source ?? 'auto';
  const fromTemplate = set === 'auto' && auto === 'template';
  const source: Source = set !== 'auto' ? set : fromTemplate ? (hasDefault(field.default) ? 'fixed' : 'ask') : auto as Source;
  const fixed: Value = fromTemplate ? field.default ?? null : prefs.fixed ?? null;
  const values = valueItems(field, fixed);
  const pageSources = sourcesFor(field.type).filter((s) => !['auto', 'fixed', 'ask'].includes(s));

  let chosen: string;
  let shownAs: Node | string;
  if (source === 'ask') {
    chosen = 'empty';
    shownAs = gray(t('empty'));
  } else if (source === 'fixed') {
    const key = `val:${JSON.stringify(fixed)}`;
    chosen = values.some(([value]) => value === key) ? key : 'custom';
    shownAs = hasDefault(fixed ?? undefined)
      ? field.type === 'rating' ? '★'.repeat(Number(fixed)) : field.type === 'checkbox' ? capital(fixed ? t('checked') : t('unchecked')) : shown(fixed)
      : gray(t('customValue'));
  } else {
    chosen = `src:${source}`;
    shownAs = pagePill(sourceLabel(source));
  }

  const choose = (value: string) => {
    const next: { source: Source; fixed?: Value } =
      value === 'empty' ? { source: 'ask' }
      : value === 'custom' ? { source: 'fixed', fixed: chosen === 'custom' ? fixed : null }
      : value.startsWith('val:') ? { source: 'fixed', fixed: JSON.parse(value.slice(4)) as Value }
      : { source: value.slice(4) as Source };
    void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, ...next })), true);
  };

  return h('div', { class: prefs.hidden ? 'field off' : 'field', 'data-field': field.id },
    h('input', { type: 'checkbox', checked: !prefs.hidden, 'aria-label': t('showField', field.name), title: t('colShown'),
      onchange: (event: Event) => {
        const on = (event.target as HTMLInputElement).checked;
        void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, hidden: !on })), true);
      } }),
    h('span', { class: 'field-name' }, field.name),
    quietMenu(`${field.name}: ${t('colFilledBy')}`, [
      ...(pageSources.length ? [{ label: t('fromPage'), items: pageSources.map((s): [string, string] => [`src:${s}`, sourceLabel(s)]) }] : []),
      { label: t('valueGroup'), items: values },
      { items: [['empty', t('empty')]] },
    ], chosen, shownAs, choose),
    chosen === 'custom' ? fixedInput(ref, field, fixed) : null,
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
  const save = (fixed: Value) => void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, fixed })), true);
  const label = `${field.name}: ${t('source_fixed')}`;
  const input = (() => {
    switch (field.type) {
      case 'checkbox':
        return h('input', { type: 'checkbox', checked: value === true, 'aria-label': label, onchange: (e: Event) => save((e.target as HTMLInputElement).checked) });
      case 'select':
        return choiceMenu(field.options ?? [], typeof value === 'string' ? value : null, save, { 'aria-label': label, class: 'pill-select' });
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

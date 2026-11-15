// The settings, in one column in the middle of the page, as Agate's:
// General (the look, what happens after saving, the shortcut), Agate (the
// configurations pasted from it), the bases, each closed to one row until
// opened to show what fills its fields and the note's text, then the sites
// that open on a base of their own. Every change is saved at once.

import { ConfigError, hasValue, parseConfig, type ConfigField, type Value } from './contract';
import { choiceMenu, multiMenu, starsControl } from './controls';
import { BASE_COLORS, h } from './dom';
import { autoSource, pageSources, sourceLabel, type Source } from './fill';
import { count, localizePage, t, uiLanguage } from './i18n';
import {
  allBases,
  cleanSite,
  fieldPrefs,
  importConfig,
  contentSource,
  loadSettings,
  removeVault,
  saveSettings,
  shownBases,
  updateBase,
  updateField,
  type BaseRef,
  type FieldPrefs,
  type ContentSource,
  type Settings,
  type SiteRule,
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
    ...(settings.configs.length ? [basesSection(), sitesSection()] : []),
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
    h('p', { class: 'hint' }, t('agateHint')),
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
  return h('div', { class: shown ? 'base' : 'base hidden-base', 'data-base': ref.base.path },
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

// MARK: A base's fields

/** A row as the popup's: whether it is shown, the name, then the value. */
function row(id: string, name: string, off: boolean, onShown: (on: boolean) => void, ...value: (HTMLElement | null)[]): HTMLElement {
  return h('div', { class: off ? 'field off' : 'field', 'data-field': id },
    h('input', { type: 'checkbox', checked: !off, 'aria-label': t('showField', name), title: t('colShown'),
      onchange: (event: Event) => onShown((event.target as HTMLInputElement).checked) }),
    h('span', { class: 'prop-name' }, name),
    h('div', { class: 'prop-value' }, ...value),
  );
}

/**
 * The browser's menu of what a field typed in can take: nothing, a part of
 * the page, or a value, which is then typed beside it.
 */
function sourceMenu(label: string, fromPage: [string, string][], chosen: string, onChange: (value: string) => void): HTMLElement {
  const option = ([value, name]: [string, string]) => h('option', { value, selected: value === chosen }, name);
  // Beside a value typed in, the menu is only its chevron, at the end of the row.
  return h('span', { class: ['select', chosen === 'fixed' ? 'chevron-only' : '', chosen === 'ask' ? 'empty' : ''].filter(Boolean).join(' ') },
    h('select', { 'aria-label': label, onchange: (event: Event) => onChange((event.target as HTMLSelectElement).value) },
      option(['ask', t('empty')]),
      ...(fromPage.length ? [h('hr'), ...fromPage.map(option)] : []),
      h('hr'),
      option(['fixed', t('valueGroup')])));
}

/** The note's text, filled as a field is: from the page, a value, or empty. */
function textRow(ref: BaseRef): HTMLElement {
  const source = contentSource(settings, ref);
  const off = settings.bases[ref.key]?.textOff === true;
  const label = `${t('noteText')}: ${t('colFilledBy')}`;
  const menu = sourceMenu(label, [['page', t('pageText')], ['description', t('source_description')], ['url', t('source_url')]], source, (value) => {
    void change(updateBase(settings, ref.key, (p) => ({ ...p, contentSource: value as ContentSource })), true)
      .then(() => { if (value === 'fixed') document.querySelector<HTMLElement>(`[data-base="${CSS.escape(ref.base.path)}"] [data-field="text"] textarea`)?.focus(); });
  });
  return row('text', t('noteText'), off,
    (on) => void change(updateBase(settings, ref.key, (p) => ({ ...p, textOff: !on })), true),
    source === 'fixed'
      ? h('div', { class: 'source-row' },
          h('textarea', { class: 'typed', rows: 3, placeholder: t('customValue'), 'aria-label': `${t('noteText')}: ${t('valueGroup')}`,
            value: settings.bases[ref.key]?.contentFixed ?? '',
            oninput: (event: Event) => {
              const contentFixed = (event.target as HTMLTextAreaElement).value;
              void change(updateBase(settings, ref.key, (p) => ({ ...p, contentFixed })));
            } }),
          menu)
      : menu,
  );
}

/**
 * A field: shown in the popup or not, and the value it starts with, set
 * with the control the popup has for it. Fields a page can fill have a menu
 * for that too.
 */
function fieldRow(ref: BaseRef, field: ConfigField): HTMLElement {
  const prefs = fieldPrefs(settings, ref.key, field);
  // Left on automatic, the field takes what the guess gives: a part of the
  // page, the value a new note gets in Agate, or nothing.
  const auto = autoSource(field, ref.base.fields);
  const set = prefs.source ?? 'auto';
  const fromTemplate = set === 'auto' && auto === 'template';
  const source: Source = set !== 'auto' ? set : fromTemplate ? (hasValue(field.default) ? 'fixed' : 'ask') : auto as Source;
  const fixed: Value = source !== 'fixed' ? null : fromTemplate ? field.default ?? null : prefs.fixed ?? null;
  const save = (next: Partial<FieldPrefs>, redraw = false) =>
    change(updateField(settings, ref.key, field.id, (p) => ({ ...p, ...next })), redraw);
  const keep = (value: Value) => void save(hasValue(value) ? { source: 'fixed', fixed: value } : { source: 'ask', fixed: null });
  const label = `${field.name}: ${t('valueGroup')}`;

  const value = ((): (HTMLElement | null)[] => {
    switch (field.type) {
      case 'select':
        return [choiceMenu(field.options ?? [], typeof fixed === 'string' ? fixed : null, keep, { label, colors: field.colors })];
      case 'multiSelect':
        return [multiMenu(field.options ?? [], Array.isArray(fixed) ? fixed : [], keep, { label, colors: field.colors })];
      case 'rating':
        return [starsControl(field.max ?? 5, typeof fixed === 'number' ? fixed : null, keep, { label })];
      case 'checkbox':
        return [h('span', { class: 'select' },
          h('select', { 'aria-label': label, onchange: (event: Event) => keep((event.target as HTMLSelectElement).value === 'true') },
            h('option', { value: 'false', selected: fixed !== true }, capital(t('unchecked'))),
            h('option', { value: 'true', selected: fixed === true }, capital(t('checked')))))];
      default: {
        const type = field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
        const menu = sourceMenu(`${field.name}: ${t('colFilledBy')}`, pageSources(field.type).map((s) => [s, sourceLabel(s)]), source, (chosen) => {
          void save({ source: chosen as Source }, true)
            .then(() => { if (chosen === 'fixed') document.querySelector<HTMLElement>(`[data-base="${CSS.escape(ref.base.path)}"] [data-field="${CSS.escape(field.id)}"] .typed`)?.focus(); });
        });
        if (source !== 'fixed') return [menu];
        return [h('div', { class: 'source-row' },
          h('input', { class: 'typed', type, placeholder: t('customValue'), 'aria-label': label, step: type === 'number' ? 'any' : undefined,
            value: fixed !== null ? String(fixed) : '',
            oninput: (event: Event) => {
              const text = (event.target as HTMLInputElement).value;
              const typed: Value = type === 'number' ? (Number.isFinite(parseFloat(text)) ? parseFloat(text) : null) : text.trim() || null;
              void save({ fixed: typed });
            } }),
          menu)];
      }
    }
  })();

  return row(field.id, field.name, prefs.hidden === true, (on) => void save({ hidden: !on }, true), ...value);
}

function capital(text: string): string {
  return text.charAt(0).toLocaleUpperCase(uiLanguage()) + text.slice(1);
}

// MARK: Sites

/**
 * The base the popup opens on for a site: a rule a row, the site typed,
 * its base in a menu. Without a rule, a site opens on the base last used
 * on it.
 */
function sitesSection(): HTMLElement {
  const several = settings.configs.length > 1;
  const name = (ref: BaseRef) => (several ? `${ref.base.name} (${ref.config.vault.name})` : ref.base.name);
  const setRules = (rules: SiteRule[], redraw = false) => change({ ...settings, rules }, redraw);
  const add = async () => {
    // One empty rule at a time: it is the one to fill.
    if (!settings.rules.some((rule) => !rule.site.trim())) {
      const first = shownBases(settings)[0] ?? allBases(settings)[0];
      if (!first) return;
      await setRules([...settings.rules, { site: '', base: first.key }], true);
    }
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('#sites .site-input'));
    inputs.find((input) => !input.value.trim())?.focus();
  };
  return h('section', { id: 'sites' },
    h('h2', { class: 'section-title' }, t('sectionSites')),
    h('div', { class: 'card rows' },
      ...settings.rules.map((rule, index) => {
        const keep = (next: Partial<SiteRule>) => void setRules(settings.rules.map((r, i) => (i === index ? { ...r, ...next } : r)));
        const remove = () => void setRules(settings.rules.filter((_, i) => i !== index), true);
        // The bases the popup offers, and the rule's own if it is no longer one.
        const offered = shownBases(settings);
        const known = offered.some((ref) => ref.key === rule.base);
        const input = h('input', { type: 'text', class: 'site-input', placeholder: 'example.com', spellcheck: false, autocomplete: 'off',
          'aria-label': t('site'), value: rule.site,
          oninput: () => keep({ site: input.value }),
          // Left, the site is shown as it is kept: no scheme, no `www.`.
          onchange: () => { input.value = cleanSite(input.value); keep({ site: input.value }); },
          onkeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') input.blur(); },
          // Left empty, the rule goes.
          onfocusout: (event: FocusEvent) => {
            const next = event.relatedTarget as Element | null;
            if (!input.value.trim() && next?.closest('.rule') !== row && next?.id !== 'add-site') remove();
          },
        });
        const select = h('select', { 'aria-label': t('saveTo'), onchange: () => keep({ base: select.value }) },
          ...(known ? [] : [h('option', { value: rule.base, selected: true, hidden: true }, t('empty'))]),
          ...offered.map((ref) => h('option', { value: ref.key, selected: ref.key === rule.base }, name(ref))));
        const row = h('div', { class: 'row rule' },
          input,
          h('span', { class: known ? 'select' : 'select empty' }, select),
          h('button', { type: 'button', class: 'quiet', onclick: remove }, t('remove')));
        return row;
      }),
      h('div', { class: 'row' },
        h('span', { class: 'row-title' }),
        h('button', { type: 'button', class: 'quiet accent', id: 'add-site', onclick: () => void add() }, t('addSite'))),
    ),
    h('p', { class: 'hint' }, t('sitesHint')),
  );
}

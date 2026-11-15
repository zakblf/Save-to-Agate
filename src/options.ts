// The settings, in one column in the middle of the page, as Agate's:
// General (the look, what happens after saving, the shortcut), Agate (the
// configurations pasted from it), then the bases, each closed to one row
// until opened to show what fills its fields and the note's text. Every change is saved at once.

import { ConfigError, parseConfig, type ConfigField, type Value } from './contract';
import { BASE_COLORS, h } from './dom';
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
  type FieldPrefs,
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

// MARK: A field's menu

/** The field whose menu is open, as `base key/field id`; one at a time. */
let openMenu: string | null = null;

interface MenuItem {
  label: Node | string;
  checked: boolean;
  /** Several of a field's choices can be checked: the menu stays open. */
  keepOpen?: boolean;
  pick: () => void;
}

interface MenuSection {
  title?: string;
  items: MenuItem[];
  /** A value typed in, under the section's items. */
  input?: HTMLElement;
  /** Whether what is typed in is the field's value now. */
  inputChecked?: boolean;
}

function closeMenu() {
  if (openMenu === null) return;
  openMenu = null;
  render();
}

// A click outside the open menu, or Escape, closes it.
document.addEventListener('pointerdown', (event) => {
  if (openMenu !== null && !(event.target as Element).closest?.('.menu-anchor.open')) closeMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && openMenu !== null) {
    event.preventDefault();
    const id = openMenu;
    closeMenu();
    document.querySelector<HTMLButtonElement>(`.menu-anchor[data-menu="${CSS.escape(id)}"] .quiet-select`)?.focus();
  }
});

/** What a field takes, drawn without a box, and the menu it opens: sections
    with a title, ticks on what is chosen, a value typed in, Empty last. */
function fieldMenu(id: string, label: string, shownAs: Node | string, sections: MenuSection[]): HTMLElement {
  const open = openMenu === id;
  const tick = (on: boolean) => h('span', { class: 'menu-tick', 'aria-hidden': 'true' }, on ? '✓' : '');
  return h('span', { class: open ? 'menu-anchor open' : 'menu-anchor', 'data-menu': id },
    h('button', { type: 'button', class: 'quiet-select', 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': String(open),
      onclick: () => {
        openMenu = open ? null : id;
        render();
        if (!open) document.querySelector<HTMLElement>(`.menu-anchor[data-menu="${CSS.escape(id)}"] .menu-pop input, .menu-anchor[data-menu="${CSS.escape(id)}"] .menu-pop textarea`)?.focus({ preventScroll: true });
      } },
      h('span', { class: 'quiet-label' }, shownAs)),
    open ? h('div', { class: 'menu-pop', role: 'menu', 'aria-label': label },
      ...sections.flatMap((section, index) => [
        ...(index > 0 && !section.title ? [h('div', { class: 'menu-line', role: 'separator' })] : []),
        ...(section.title ? [h('div', { class: 'menu-title' }, section.title)] : []),
        ...section.items.map((item) =>
          h('button', { type: 'button', class: 'menu-item', role: item.keepOpen ? 'menuitemcheckbox' : 'menuitemradio', 'aria-checked': String(item.checked),
            onclick: () => {
              if (!item.keepOpen) openMenu = null;
              item.pick();
            } },
            tick(item.checked), h('span', { class: 'menu-text' }, item.label))),
        ...(section.input ? [h('div', { class: 'menu-input' }, tick(section.inputChecked === true), section.input)] : []),
      ])) : null,
  );
}

/** What comes from the page: a small pill in the accent. */
function pagePill(text: string): HTMLElement {
  return h('span', { class: 'page-pill' }, text);
}

const gray = (text: string) => h('span', { class: 'gray' }, text);

/** Enter in a value typed in closes the menu; what is typed is already saved. */
function closesOnEnter(event: KeyboardEvent) {
  if (event.key === 'Enter' && !(event.target instanceof HTMLTextAreaElement && !event.metaKey && !event.ctrlKey)) {
    event.preventDefault();
    closeMenu();
  }
}

/** The note's text, filled as a field is: from the page, a value, or empty. */
function textRow(ref: BaseRef): HTMLElement {
  const source = contentSource(settings, ref);
  const off = settings.bases[ref.key]?.textOff === true;
  const fromPage: [ContentSource, string][] = [['page', t('pageText')], ['description', t('source_description')], ['url', t('source_url')]];
  const fixedText = settings.bases[ref.key]?.contentFixed ?? '';
  const set = (contentSource: ContentSource) => void change(updateBase(settings, ref.key, (p) => ({ ...p, contentSource, content: undefined })), true);
  const shownAs = source === 'fixed' ? (fixedText.trim() ? fixedText.trim().split('\n')[0] : gray(t('customValue')))
    : source === 'ask' ? gray(t('empty'))
    : pagePill(fromPage.find(([s]) => s === source)?.[1] ?? '');
  const area = h('textarea', { rows: 3, placeholder: t('customValue'), 'aria-label': `${t('noteText')}: ${t('valueGroup')}`, value: fixedText,
    oninput: (event: Event) => {
      const contentFixed = (event.target as HTMLTextAreaElement).value;
      void change(updateBase(settings, ref.key, (p) => ({ ...p, contentSource: 'fixed', contentFixed, content: undefined })));
    },
    onkeydown: closesOnEnter });
  return h('div', { class: off ? 'field text-row off' : 'field text-row', 'data-field': 'text' },
    h('input', { type: 'checkbox', checked: !off, 'aria-label': t('showField', t('noteText')), title: t('colShown'),
      onchange: (event: Event) => {
        const on = (event.target as HTMLInputElement).checked;
        void change(updateBase(settings, ref.key, (p) => ({ ...p, textOff: !on })), true);
      } }),
    h('span', { class: 'field-name' }, t('noteText')),
    fieldMenu(`${ref.key}/text`, `${t('noteText')}: ${t('colFilledBy')}`, shownAs, [
      { title: t('fromPage'), items: fromPage.map(([s, name]) => ({ label: name, checked: source === s, pick: () => set(s) })) },
      { title: t('valueGroup'), items: [], input: area, inputChecked: source === 'fixed' },
      { items: [{ label: t('empty'), checked: source === 'ask', pick: () => set('ask') }] },
    ]),
  );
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
  const pageSources = sourcesFor(field.type).filter((s) => !['auto', 'fixed', 'ask'].includes(s));
  const save = (next: Partial<FieldPrefs>, redraw = true) =>
    void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, ...next })), redraw);
  const isFixed = source === 'fixed';

  // The field's own values: its choices, checked or not, the stars; or one typed in.
  const items: MenuItem[] = [];
  let input: HTMLElement | undefined;
  switch (field.type) {
    case 'select': {
      const options = [...(field.options ?? [])];
      if (typeof fixed === 'string' && fixed && !options.includes(fixed)) options.push(fixed);
      for (const option of options) items.push({ label: option, checked: isFixed && fixed === option, pick: () => save({ source: 'fixed', fixed: option }) });
      break;
    }
    case 'multiSelect': {
      const chosen = isFixed && Array.isArray(fixed) ? fixed : [];
      const options = [...(field.options ?? []), ...chosen.filter((c) => !(field.options ?? []).includes(c))];
      for (const option of options) {
        const on = chosen.includes(option);
        items.push({ label: option, checked: on, keepOpen: true,
          pick: () => {
            const next = on ? chosen.filter((c) => c !== option) : [...chosen, option];
            save(next.length ? { source: 'fixed', fixed: next } : { source: 'ask' });
          } });
      }
      break;
    }
    case 'checkbox':
      for (const on of [true, false]) items.push({ label: capital(on ? t('checked') : t('unchecked')), checked: isFixed && fixed === on, pick: () => save({ source: 'fixed', fixed: on }) });
      break;
    case 'rating':
      for (let n = 1; n <= (field.max ?? 5); n++) items.push({ label: '★'.repeat(n), checked: isFixed && fixed === n, pick: () => save({ source: 'fixed', fixed: n }) });
      break;
    default: {
      const type = field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
      input = h('input', { type, placeholder: t('customValue'), 'aria-label': `${field.name}: ${t('valueGroup')}`, step: type === 'number' ? 'any' : undefined,
        value: isFixed && fixed !== null ? String(fixed) : '',
        oninput: (event: Event) => {
          const text = (event.target as HTMLInputElement).value;
          const value: Value = type === 'number' ? (Number.isFinite(parseFloat(text)) ? parseFloat(text) : null) : text.trim() || null;
          save(value === null ? { source: 'ask' } : { source: 'fixed', fixed: value }, false);
        },
        onkeydown: closesOnEnter });
    }
  }

  let shownAs: Node | string;
  if (source === 'ask' || (isFixed && !hasDefault(fixed ?? undefined))) shownAs = gray(t('empty'));
  else if (isFixed) {
    shownAs = field.type === 'rating' ? '★'.repeat(Number(fixed))
      : field.type === 'checkbox' ? capital(fixed ? t('checked') : t('unchecked'))
      : Array.isArray(fixed) ? fixed.join(', ') : String(fixed);
  } else shownAs = pagePill(sourceLabel(source));

  return h('div', { class: prefs.hidden ? 'field off' : 'field', 'data-field': field.id },
    h('input', { type: 'checkbox', checked: !prefs.hidden, 'aria-label': t('showField', field.name), title: t('colShown'),
      onchange: (event: Event) => {
        const on = (event.target as HTMLInputElement).checked;
        save({ hidden: !on });
      } }),
    h('span', { class: 'field-name' }, field.name),
    fieldMenu(`${ref.key}/${field.id}`, `${field.name}: ${t('colFilledBy')}`, shownAs, [
      ...(pageSources.length ? [{ title: t('fromPage'), items: pageSources.map((s): MenuItem => ({ label: sourceLabel(s), checked: source === s, pick: () => save({ source: s }) })) }] : []),
      { title: t('valueGroup'), items, input, inputChecked: isFixed && input !== undefined && hasDefault(fixed ?? undefined) },
      { items: [{ label: t('empty'), checked: source === 'ask' || (isFixed && !hasDefault(fixed ?? undefined)), pick: () => save({ source: 'ask' }) }] },
    ]),
  );
}

function hasDefault(value: Value | undefined): boolean {
  return value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0);
}

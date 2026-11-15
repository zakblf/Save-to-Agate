// The popup: reads the page, shows it as the note it will be (its title,
// the base's fields filled from the page, its text, which can be edited),
// and sends it to Agate in an `agate://save` link.

import { buildLink, FORMAT, hasValue, type ConfigField, type SaveMessage, type Value } from './contract';
import { choiceMenu, gearIcon, h } from './dom';
import { fit, initialValue, type PageData } from './fill';
import { localizePage, t } from './i18n';
import { renderMarkdown } from './markdown';
import {
  fieldPrefs,
  contentSource,
  initialContent,
  loadSettings,
  preferredBase,
  rememberBase,
  saveSettings,
  shownBases,
  shownFields,
  textOff,
  type BaseRef,
  type Settings,
} from './settings';
import { applyLook } from './theme';

const app = document.getElementById('app')!;

interface State {
  settings: Settings;
  tab: chrome.tabs.Tab;
  page: PageData;
  /** The page could not be read: only its title and address are known. */
  unreadable: boolean;
  ref: BaseRef;
  title: string;
  values: Record<string, Value>;
  /** The note's text, as edited; the page's or the selection's at first. */
  text: string;
  /** Whether the text goes in the note. */
  keepText: boolean;
  editingText: boolean;
}

let state: State;

localizePage();
main().catch((error) => showMessage(t('errorTitle'), String(error)));

async function main() {
  const settings = await loadSettings();
  applyLook(settings);
  if (shownBases(settings).length === 0) return showSetup();
  const tab = await targetTab();
  // Only web pages can be saved, as in Obsidian's clipper: not the
  // browser's own pages, nor a tab with no address.
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) return showNotice(t('cannotSave'));

  shell(h('p', { class: 'loading' }, t('readingPage')));
  let page: PageData;
  let unreadable = false;
  try {
    page = await readTab(tab.id);
  } catch {
    page = pageFromTab(tab);
    unreadable = true;
  }
  const ref = preferredBase(settings, hostOf(page.url))!;
  state = { settings, tab, page, unreadable, ref, title: page.title, values: {}, text: '', keepText: true, editingText: false };
  chooseBase(ref);
}

/** The tab the popup works on: the one in front, or the one a test names. */
async function targetTab(): Promise<chrome.tabs.Tab | undefined> {
  const named = Number(new URLSearchParams(location.search).get('tab'));
  if (named) return chrome.tabs.get(named);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function readTab(tabId: number): Promise<PageData> {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['inject.js'] });
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: () => globalThis.saveToAgateRead?.() });
  if (!result?.result) throw new Error(t('pageSilent'));
  return result.result as PageData;
}

/** What a tab tells without reading its page: browser pages, the store, PDFs. */
function pageFromTab(tab: chrome.tabs.Tab): PageData {
  return {
    url: tab.url ?? '',
    title: tab.title ?? '',
    description: '',
    author: '',
    site: '',
    published: '',
    image: '',
    images: [],
    content: '',
    selection: '',
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/** Switches to a base: its fields and its text filled again from the page. */
function chooseBase(ref: BaseRef) {
  const { settings, page } = state;
  const values: Record<string, Value> = {};
  for (const field of shownFields(settings, ref)) {
    const prefs = fieldPrefs(settings, ref.key, field);
    values[field.id] = initialValue(field, ref.base.fields, page, prefs.source ?? 'auto', prefs.fixed);
  }
  state = { ...state, ref, values, text: initialContent(settings, ref, page), keepText: true, editingText: false };
  render();
}

// MARK: The popup's frame: a bar above, the note, the buttons below

/** The bar with the settings button, then what the popup shows. */
function shell(...content: Node[]) {
  app.replaceChildren(
    h('header', { class: 'top' },
      h('img', { class: 'app-icon', src: 'icons/32.png', alt: '' }),
      h('span', { class: 'app-name' }, t('extName')),
      h('button', { type: 'button', class: 'icon-button', 'aria-label': t('settings'), title: t('settings'), onclick: () => chrome.runtime.openOptionsPage() },
        gearIcon()),
    ),
    ...content,
  );
}

function render() {
  const { settings, ref } = state;
  const opens = settings.openAfterSave;
  const save = h('button', { type: 'button', id: 'save', onclick: () => void send(false) }, t('save'));
  const saveOpen = h('button', { type: 'button', id: 'save-open', onclick: () => void send(true) }, t('saveAndOpen'));
  // The one the settings make the default is on the right, in the accent,
  // and Return presses it.
  const [secondary, primary] = opens ? [save, saveOpen] : [saveOpen, save];
  secondary.className = 'secondary';
  primary.className = 'primary';
  primary.type = 'submit';
  primary.onclick = null;
  const form = h('form', { class: 'sheet', id: 'note', onsubmit: (event: Event) => { event.preventDefault(); void send(opens); } },
    h('div', { class: 'note' },
      h('input', {
        id: 'title', class: 'title', type: 'text', value: state.title, required: true, 'aria-label': t('title'),
        oninput: (event: Event) => { state.title = (event.target as HTMLInputElement).value; },
      }),
      propertyRows(),
      textSection(),
    ),
    h('footer', { class: 'bar' },
      baseMenu(settings, ref),
      secondary,
      primary,
    ),
  );
  // ⌘Return or Ctrl+Return saves from anywhere, the text too.
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void send(opens);
    }
  });
  shell(form);
  keepMarginsEven(form.querySelector<HTMLElement>('.note')!);
  const title = document.getElementById('title') as HTMLInputElement;
  title.focus();
  title.select();
}

/** The note scrolls with a scrollbar that takes room on the right on some
    systems and none on others: the right padding gives that room back, so
    the margins stay 16px on both sides whether the bar is there or not. */
let scrollbarObserver: ResizeObserver | undefined;
function keepMarginsEven(scroller: HTMLElement, margin = 16) {
  scrollbarObserver?.disconnect();
  // The padding changes on the next frame, not inside the observer, which
  // would otherwise report a loop of sizes.
  scrollbarObserver = new ResizeObserver(() => requestAnimationFrame(() => {
    const bar = scroller.offsetWidth - scroller.clientWidth;
    const padding = `${Math.max(0, margin - bar)}px`;
    if (scroller.style.paddingRight !== padding) scroller.style.paddingRight = padding;
  }));
  scrollbarObserver.observe(scroller);
}

function baseMenu(settings: Settings, current: BaseRef): HTMLElement {
  const bases = shownBases(settings);
  const vaults = new Set(bases.map((ref) => ref.config.vault.id));
  const option = (ref: BaseRef) => h('option', { value: ref.key, selected: ref.key === current.key }, ref.base.name);
  const select = h('select', {
    id: 'base', 'aria-label': t('saveTo'), disabled: bases.length < 2,
    onchange: (event: Event) => {
      const ref = bases.find((r) => r.key === (event.target as HTMLSelectElement).value);
      if (ref) chooseBase(ref);
    },
  },
  ...(vaults.size > 1
    ? settings.configs.map((config) =>
        h('optgroup', { label: config.vault.name }, ...bases.filter((r) => r.config === config).map(option)))
    : bases.map(option)));
  // A pill: the base's icon when Agate gives one, its name, and a chevron
  // when there is a choice.
  const icon = current.base.icon;
  return h('div', { class: ['base-pick', bases.length > 1 ? '' : 'single', icon ? 'with-icon' : ''].filter(Boolean).join(' ') },
    icon ? h('span', { class: 'base-icon', 'aria-hidden': 'true' }, icon) : null,
    select);
}

// MARK: The fields

function setValue(field: ConfigField, value: Value) {
  state.values[field.id] = value;
}

function propertyRows(): HTMLElement | null {
  const fields = shownFields(state.settings, state.ref);
  if (fields.length === 0) return null;
  return h('div', { class: 'props' }, ...fields.map((field, index) => {
    const id = `field-${index}`;
    return h('div', { class: 'prop', 'data-field': field.id },
      h('label', { class: 'prop-name', for: id, id: `${id}-name` }, field.name),
      h('div', { class: 'prop-value' }, fieldInput(field, id)),
    );
  }));
}

function fieldInput(field: ConfigField, id: string): HTMLElement {
  const value = state.values[field.id] ?? null;
  switch (field.type) {
    case 'checkbox':
      return h('input', { id, type: 'checkbox', checked: value === true, onchange: (event: Event) => setValue(field, (event.target as HTMLInputElement).checked) });
    case 'select': {
      const options = [...(field.options ?? [])];
      if (typeof value === 'string' && value && !options.includes(value)) options.push(value);
      return choiceMenu(options, typeof value === 'string' ? value : null, (chosen) => setValue(field, chosen), { id });
    }
    case 'multiSelect':
      return multiSelect(field, id);
    case 'rating':
      return stars(field, id);
    case 'date':
      return h('input', { id, type: 'date', value: typeof value === 'string' ? value : '',
        oninput: (event: Event) => setValue(field, (event.target as HTMLInputElement).value || null) });
    case 'number':
      return h('input', { id, type: 'number', step: 'any', value: typeof value === 'number' ? String(value) : '',
        oninput: (event: Event) => {
          const n = parseFloat((event.target as HTMLInputElement).value);
          setValue(field, Number.isFinite(n) ? n : null);
        } });
    case 'image':
      return imageInput(field, id);
    case 'text':
    case 'url':
      return h('input', { id, type: field.type === 'url' ? 'url' : 'text', value: typeof value === 'string' ? value : '', spellcheck: field.type === 'text',
        oninput: (event: Event) => setValue(field, (event.target as HTMLInputElement).value) });
  }
}

function stars(field: ConfigField, id: string): HTMLElement {
  const max = field.max ?? 5;
  const group = h('div', { class: 'stars', id, role: 'group', 'aria-labelledby': `${id}-name` });
  const draw = () => {
    const given = typeof state.values[field.id] === 'number' ? (state.values[field.id] as number) : 0;
    group.replaceChildren(...Array.from({ length: max }, (_, i) =>
      h('button', {
        type: 'button', class: i < given ? 'star on' : 'star', 'aria-label': t('starOf', i + 1, max), 'aria-pressed': String(i < given),
        onclick: () => { setValue(field, given === i + 1 ? null : i + 1); draw(); },
      }, '★')));
  };
  draw();
  return group;
}

/**
 * Several choices: those picked as tokens, then a box that filters the
 * base's options as you type. Arrows move in the list, Return picks,
 * Backspace in the empty box takes the last token back.
 */
function multiSelect(field: ConfigField, id: string): HTMLElement {
  const options = field.options ?? [];
  const listID = `${id}-list`;
  const chosen = (): string[] => (Array.isArray(state.values[field.id]) ? (state.values[field.id] as string[]) : []);
  const tokens = h('span', { class: 'tokens' });
  const input = h('input', {
    id, type: 'text', class: 'token-input', role: 'combobox', autocomplete: 'off', spellcheck: false,
    'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': listID,
  });
  const list = h('ul', { class: 'listbox', id: listID, role: 'listbox', 'aria-labelledby': `${id}-name`, hidden: true });
  let active = 0;

  const toggle = (option: string) => {
    const now = chosen();
    const next = now.includes(option) ? now.filter((o) => o !== option) : [...now, option];
    // In the base's order, as Agate shows them.
    setValue(field, options.filter((o) => next.includes(o)).concat(next.filter((o) => !options.includes(o))));
    input.value = '';
    draw();
  };
  const matches = () => {
    const query = plain(input.value.trim());
    return options.filter((o) => plain(o).includes(query));
  };
  const drawList = () => {
    const found = matches();
    active = Math.min(active, Math.max(found.length - 1, 0));
    const picked = chosen();
    list.replaceChildren(...(found.length
      ? found.map((option, index) => h('li', {
          id: `${listID}-${index}`, role: 'option', class: index === active ? 'active' : '',
          'aria-selected': String(picked.includes(option)),
          onmousedown: (event: Event) => event.preventDefault(),
          onclick: () => { toggle(option); input.focus(); },
        }, h('span', { class: 'tick', 'aria-hidden': 'true' }, picked.includes(option) ? '✓' : ''), option))
      : [h('li', { class: 'none' }, t('noMatch'))]));
    if (found.length) input.setAttribute('aria-activedescendant', `${listID}-${active}`);
    else input.removeAttribute('aria-activedescendant');
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  };
  const open = (on: boolean) => {
    list.hidden = !on;
    input.setAttribute('aria-expanded', String(on));
    if (on) drawList();
  };
  const draw = () => {
    const picked = chosen();
    tokens.replaceChildren(...picked.map((option) => h('span', { class: 'token' }, option,
      h('button', { type: 'button', class: 'token-remove', 'aria-label': t('removeValue', option),
        onmousedown: (event: Event) => event.preventDefault(),
        onclick: () => toggle(option) }, '×'))));
    input.placeholder = picked.length ? '' : t('add');
    if (!list.hidden) drawList();
  };

  input.addEventListener('focus', () => open(true));
  input.addEventListener('blur', () => open(false));
  input.addEventListener('input', () => { active = 0; open(true); });
  input.addEventListener('keydown', (event) => {
    const found = matches();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) return open(true);
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(found.length, 1);
      drawList();
    } else if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
      // Return picks in the list; it does not send the note.
      event.preventDefault();
      if (!list.hidden && found[active]) toggle(found[active]);
    } else if (event.key === 'Backspace' && !input.value && chosen().length) {
      toggle(chosen()[chosen().length - 1]);
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      open(false);
    }
  });
  draw();
  return h('div', { class: 'multi', onclick: (event: Event) => { if (event.target === event.currentTarget || event.target === tokens) input.focus(); } },
    tokens, input, list);
}

function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** An image's address, its preview, and the page's other images to pick from. */
function imageInput(field: ConfigField, id: string): HTMLElement {
  const input = h('input', { id, type: 'url', value: typeof state.values[field.id] === 'string' ? (state.values[field.id] as string) : '' });
  const preview = h('img', { class: 'preview', alt: '' });
  const showPreview = () => {
    const src = input.value.trim();
    preview.hidden = !src;
    if (src) preview.src = src;
  };
  input.addEventListener('input', () => { setValue(field, input.value); showPreview(); });
  showPreview();
  const others = state.page.images.slice(0, 12);
  const gallery = others.length > 1
    ? h('div', { class: 'gallery' }, ...others.map((src) =>
        h('button', { type: 'button', class: 'thumb', 'aria-label': t('imageAddress'), title: src, onclick: () => {
          input.value = src;
          setValue(field, src);
          showPreview();
        } }, h('img', { src, alt: '', loading: 'lazy' }))))
    : null;
  return h('div', { class: 'image-field' }, h('div', { class: 'image-row' }, preview, input), gallery);
}

// MARK: The text

/**
 * The note's text as the note will show it: the page's, or what the
 * settings put there, or nothing yet. A click edits its Markdown, and
 * leaving it shows it again; it can be removed and restored. Bases whose
 * text is turned off in the settings show none.
 */
function textSection(): HTMLElement | null {
  const { settings, ref, unreadable, page } = state;
  if (textOff(settings, ref)) return null;
  const source = contentSource(settings, ref);
  if (unreadable && source === 'page') return h('p', { class: 'text-note' }, t('unreadable'));
  const label = source === 'page' ? (page.selection ? t('selectionText') : t('pageText')) : t('noteText');
  const section = h('section', { class: 'text', 'aria-label': label });
  const edit = (on: boolean) => { state.editingText = on; draw(); };
  const body = (): HTMLElement => {
    if (!state.keepText) return h('p', { class: 'text-note' }, t('textRemoved'));
    if (state.editingText) {
      const area = h('textarea', { class: 'markdown', id: 'text', spellcheck: true, 'aria-label': label });
      area.value = state.text;
      const fitHeight = () => { area.style.height = 'auto'; area.style.height = `${Math.max(area.scrollHeight + 2, 140)}px`; };
      area.addEventListener('input', () => { state.text = area.value; fitHeight(); });
      // Leaving the text, or Escape, shows it again.
      area.addEventListener('blur', () => { state.editingText = false; area.replaceWith(body()); });
      area.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); area.blur(); } });
      requestAnimationFrame(() => { fitHeight(); area.focus(); });
      return area;
    }
    const empty = !state.text.trim();
    return h('div', { class: empty ? 'preview-text empty' : 'preview-text', id: 'text-preview', tabindex: 0, role: 'button', 'aria-label': `${label}, ${t('edit')}`,
      onclick: (event: Event) => {
        if ((event.target as Element).closest('a')) event.preventDefault();
        edit(true);
      },
      onkeydown: (event: KeyboardEvent) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.metaKey && !event.ctrlKey) { event.preventDefault(); edit(true); }
      },
    }, ...(empty ? [t('writeText')] : renderMarkdown(state.text)));
  };
  const draw = () => {
    section.replaceChildren(
      h('div', { class: 'text-head' },
        h('span', { class: 'text-label' }, label),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'link', id: 'keep-text', onclick: () => { state.keepText = !state.keepText; edit(false); } },
          state.keepText ? t('removeText') : t('restoreText')),
      ),
      body(),
    );
  };
  draw();
  return section;
}

// MARK: Sending

async function send(open: boolean) {
  const { settings, ref, page, tab } = state;
  const fields: Record<string, Value> = {};
  for (const field of shownFields(settings, ref)) {
    const value = fit(state.values[field.id] ?? null, field);
    if (hasValue(value)) fields[field.id] = value;
  }
  const content = !textOff(settings, ref) && state.keepText ? state.text.trim() : '';
  const message: SaveMessage = {
    agate: FORMAT,
    key: ref.config.key,
    vault: ref.config.vault.id,
    base: ref.base.path,
    rev: ref.base.rev,
    template: ref.base.template ?? null,
    title: state.title.trim() || page.title,
    fields,
    ...(content ? { content } : {}),
    page: { url: page.url, title: page.title },
    open,
  };
  const { link, clipboard } = buildLink(message);
  if (clipboard) await navigator.clipboard.writeText(clipboard);
  (window as unknown as { lastLink: string }).lastLink = link;
  await saveSettings(rememberBase(settings, hostOf(page.url), ref.key));
  await chrome.tabs.update(tab.id!, { url: link });
  showMessage(t('sent'), open ? t('sentOpen') : t('sentIn', ref.base.name), true);
  setTimeout(() => window.close(), 900);
}

// MARK: Other screens

function showSetup() {
  shell(h('div', { class: 'message' },
    h('h1', {}, t('setupTitle')),
    h('p', {}, t('setupDetail')),
    h('button', { type: 'button', class: 'primary', onclick: () => chrome.runtime.openOptionsPage() }, t('openSettings')),
  ));
}

/** A short sentence alone in the middle, the bar kept above. */
function showNotice(text: string) {
  shell(h('div', { class: 'message notice' }, h('p', {}, text)));
}

function showMessage(title: string, detail: string, done = false) {
  shell(h('div', { class: done ? 'message done' : 'message' }, h('h1', {}, title), h('p', {}, detail)));
}

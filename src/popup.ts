// The popup: reads the page, offers the bases and their fields filled from
// it, and sends the note to Agate in an `agate://save` link.

import { buildLink, FORMAT, hasValue, type ConfigField, type SaveMessage, type Value } from './contract';
import { baseMark, h } from './dom';
import { fit, initialValue, type PageData } from './fill';
import {
  fieldPrefs,
  keepsContent,
  loadSettings,
  opensNote,
  preferredBase,
  rememberBase,
  saveSettings,
  shownBases,
  shownFields,
  type BaseRef,
  type Settings,
} from './settings';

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
  content: boolean;
  open: boolean;
}

let state: State;

main().catch((error) => showMessage('Une erreur est survenue', String(error)));

async function main() {
  const settings = await loadSettings();
  if (shownBases(settings).length === 0) return showSetup();
  const tab = await targetTab();
  if (!tab?.id || !tab.url) return showMessage('Aucune page', 'Ouvrez une page web, puis recommencez.');

  app.replaceChildren(h('p', { class: 'loading' }, 'Lecture de la page…'));
  let page: PageData;
  let unreadable = false;
  try {
    page = await readTab(tab.id);
  } catch {
    page = pageFromTab(tab);
    unreadable = true;
  }
  const ref = preferredBase(settings, hostOf(page.url))!;
  state = { settings, tab, page, unreadable, ref, title: page.title, values: {}, content: false, open: true };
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
  if (!result?.result) throw new Error('La page ne répond pas.');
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

/** Switches to a base: its fields filled again from the page. */
function chooseBase(ref: BaseRef) {
  const { settings, page } = state;
  const fields = ref.base.fields;
  const values: Record<string, Value> = {};
  for (const field of shownFields(settings, ref)) {
    const prefs = fieldPrefs(settings, ref.key, field);
    values[field.id] = initialValue(field, fields, page, prefs.source ?? 'auto', prefs.fixed);
  }
  state = {
    ...state,
    ref,
    values,
    content: keepsContent(settings, ref) && !state.unreadable,
    open: opensNote(settings, ref),
  };
  render();
}

// MARK: The form

function render() {
  const { settings, ref, page } = state;
  const form = h(
    'form',
    { class: 'popup-form', onsubmit: (event: Event) => { event.preventDefault(); void send(); } },
    h('div', { class: 'row base-row' }, h('label', { for: 'base' }, 'Enregistrer dans'), baseMenu(settings, ref)),
    h('label', { class: 'field' },
      h('span', { class: 'field-name' }, 'Titre'),
      h('input', {
        id: 'title', type: 'text', value: state.title, required: true,
        oninput: (event: Event) => { state.title = (event.target as HTMLInputElement).value; },
      }),
    ),
    ...shownFields(settings, ref).map((field) => fieldInput(field)),
    state.unreadable
      ? h('p', { class: 'note' }, 'Cette page ne peut pas être lue : seuls son titre et son adresse sont connus.')
      : checkRow(contentLabel(page), state.content, (on) => { state.content = on; }),
    checkRow('Ouvrir dans Agate', state.open, (on) => { state.open = on; }),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'quiet', onclick: () => chrome.runtime.openOptionsPage(), title: 'Réglages' }, 'Réglages'),
      h('button', { type: 'submit', class: 'primary' }, 'Enregistrer'),
    ),
  );
  app.replaceChildren(form);
  const title = document.getElementById('title') as HTMLInputElement;
  title.focus();
  title.select();
}

function contentLabel(page: PageData): string {
  if (page.selection) return 'Texte sélectionné';
  const words = page.content.split(/\s+/).filter(Boolean).length;
  return words ? `Texte de la page (${words.toLocaleString('fr-FR')} mots)` : 'Texte de la page';
}

function baseMenu(settings: Settings, current: BaseRef): HTMLElement {
  const bases = shownBases(settings);
  const vaults = new Set(bases.map((ref) => ref.config.vault.id));
  const option = (ref: BaseRef) =>
    h('option', { value: ref.key, selected: ref.key === current.key }, ref.base.name);
  const select = h(
    'select',
    { id: 'base', onchange: (event: Event) => {
      const ref = bases.find((r) => r.key === (event.target as HTMLSelectElement).value);
      if (ref) chooseBase(ref);
    } },
    ...(vaults.size > 1
      ? settings.configs.map((config) =>
          h('optgroup', { label: config.vault.name }, ...bases.filter((r) => r.config === config).map(option)))
      : bases.map(option)),
  );
  return h('div', { class: 'base-pick' }, baseMark(current.base.icon, current.base.color), select);
}

function checkRow(label: string, checked: boolean, change: (on: boolean) => void): HTMLElement {
  return h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked, onchange: (event: Event) => change((event.target as HTMLInputElement).checked) }),
    h('span', {}, label),
  );
}

function setValue(field: ConfigField, value: Value) {
  state.values[field.id] = value;
}

function fieldInput(field: ConfigField): HTMLElement {
  const value = state.values[field.id] ?? null;
  const name = h('span', { class: 'field-name' }, field.name);
  switch (field.type) {
    case 'checkbox':
      return checkRow(field.name, value === true, (on) => setValue(field, on));
    case 'select': {
      const options = [...(field.options ?? [])];
      if (typeof value === 'string' && value && !options.includes(value)) options.push(value);
      return h('label', { class: 'field' }, name,
        h('select', { onchange: (event: Event) => setValue(field, (event.target as HTMLSelectElement).value || null) },
          h('option', { value: '' }, '—'),
          ...options.map((o) => h('option', { value: o, selected: o === value }, o)),
        ),
      );
    }
    case 'multiSelect': {
      const chosen = new Set(Array.isArray(value) ? value : []);
      return h('div', { class: 'field' }, name,
        h('div', { class: 'chips' }, ...(field.options ?? []).map((option) =>
          h('button', {
            type: 'button', class: chosen.has(option) ? 'chip on' : 'chip', 'aria-pressed': String(chosen.has(option)),
            onclick: (event: Event) => {
              if (chosen.has(option)) chosen.delete(option);
              else chosen.add(option);
              setValue(field, (field.options ?? []).filter((o) => chosen.has(o)));
              const button = event.currentTarget as HTMLElement;
              button.classList.toggle('on', chosen.has(option));
              button.setAttribute('aria-pressed', String(chosen.has(option)));
            },
          }, option))),
      );
    }
    case 'rating': {
      const max = field.max ?? 5;
      const stars = h('div', { class: 'stars', role: 'radiogroup', 'aria-label': field.name });
      const draw = () => {
        const given = typeof state.values[field.id] === 'number' ? (state.values[field.id] as number) : 0;
        stars.replaceChildren(...Array.from({ length: max }, (_, i) =>
          h('button', {
            type: 'button', class: i < given ? 'star on' : 'star', 'aria-label': `${i + 1} sur ${max}`,
            onclick: () => { setValue(field, given === i + 1 ? null : i + 1); draw(); },
          }, '★')));
      };
      draw();
      return h('div', { class: 'field' }, name, stars);
    }
    case 'date':
      return h('label', { class: 'field' }, name,
        h('input', { type: 'date', value: typeof value === 'string' ? value : '',
          oninput: (event: Event) => setValue(field, (event.target as HTMLInputElement).value || null) }));
    case 'number':
      return h('label', { class: 'field' }, name,
        h('input', { type: 'number', step: 'any', value: typeof value === 'number' ? String(value) : '',
          oninput: (event: Event) => {
            const n = parseFloat((event.target as HTMLInputElement).value);
            setValue(field, Number.isFinite(n) ? n : null);
          } }));
    case 'image':
      return imageInput(field, name);
    case 'text':
    case 'url':
      return h('label', { class: 'field' }, name,
        h('input', { type: field.type === 'url' ? 'url' : 'text', value: typeof value === 'string' ? value : '',
          oninput: (event: Event) => setValue(field, (event.target as HTMLInputElement).value) }));
  }
}

/** An image's address, its preview, and the page's other images to pick from. */
function imageInput(field: ConfigField, name: HTMLElement): HTMLElement {
  const input = h('input', { type: 'url', value: typeof state.values[field.id] === 'string' ? (state.values[field.id] as string) : '' });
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
        h('button', { type: 'button', class: 'thumb', title: src, onclick: () => {
          input.value = src;
          setValue(field, src);
          showPreview();
        } }, h('img', { src, alt: '', loading: 'lazy' }))))
    : null;
  return h('div', { class: 'field' }, h('label', {}, name), h('div', { class: 'image-row' }, preview, input), gallery);
}

// MARK: Sending

async function send() {
  const { settings, ref, page, tab } = state;
  const fields: Record<string, Value> = {};
  for (const field of shownFields(settings, ref)) {
    const value = fit(state.values[field.id] ?? null, field);
    if (hasValue(value)) fields[field.id] = value;
  }
  const content = page.selection || page.content;
  const message: SaveMessage = {
    agate: FORMAT,
    key: ref.config.key,
    vault: ref.config.vault.id,
    base: ref.base.path,
    rev: ref.base.rev,
    template: ref.base.template ?? null,
    title: state.title.trim() || page.title,
    fields,
    ...(state.content && content ? { content } : {}),
    page: { url: page.url, title: page.title },
    open: state.open,
  };
  const { link, clipboard } = buildLink(message);
  if (clipboard) await navigator.clipboard.writeText(clipboard);
  (window as unknown as { lastLink: string }).lastLink = link;
  await saveSettings(rememberBase(settings, hostOf(page.url), ref.key));
  await chrome.tabs.update(tab.id!, { url: link });
  showMessage('Envoyé à Agate', state.open ? 'La note va s’ouvrir.' : `Dans ${ref.base.name}.`, true);
  setTimeout(() => window.close(), 900);
}

// MARK: Other screens

function showSetup() {
  app.replaceChildren(
    h('div', { class: 'message' },
      h('h1', {}, 'Reliez l’extension à Agate'),
      h('p', {}, 'Dans Agate, ouvrez Réglages › Extension web, cochez vos bases et copiez la configuration. Collez-la ensuite dans les réglages de l’extension.'),
      h('button', { class: 'primary', onclick: () => chrome.runtime.openOptionsPage() }, 'Ouvrir les réglages'),
    ),
  );
}

function showMessage(title: string, detail: string, done = false) {
  app.replaceChildren(
    h('div', { class: done ? 'message done' : 'message' }, h('h1', {}, title), h('p', {}, detail)),
  );
}

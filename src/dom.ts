// Builds the popup's and the settings' elements. Text from pages goes in
// as text nodes, never as HTML.

import { t } from './i18n';

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; style?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') element.className = String(value);
    else if (key === 'style') element.setAttribute('style', String(value));
    else if (key.startsWith('on') && typeof value === 'function') {
      element.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (key.startsWith('aria-') || key.startsWith('data-') || key === 'for' || key === 'role') {
      element.setAttribute(key, String(value));
    } else {
      (element as unknown as Record<string, unknown>)[key] = value;
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return element;
}

/** Agate's nine base colors, by the names `base.json` keeps. */
export const BASE_COLORS: Record<string, string> = {
  orange: '#F06322',
  red: '#F75265',
  pink: '#ED539B',
  purple: '#B36DF5',
  blue: '#3D96FF',
  teal: '#29A9AF',
  green: '#29B159',
  yellow: '#CF961D',
  gray: '#A3918A',
};

/** The settings' gear, drawn with the text's color. */
export function gearIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [name, value] of Object.entries({ viewBox: '0 0 24 24', width: '17', height: '17', 'aria-hidden': 'true' })) svg.setAttribute(name, value);
  const circle = document.createElementNS(svg.namespaceURI, 'circle');
  for (const [name, value] of Object.entries({ cx: '12', cy: '12', r: '3' })) circle.setAttribute(name, value);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z');
  svg.append(circle, path);
  return svg;
}

const NONE = '\u0000none';

/**
 * A menu of a field's choices. Empty, it says "Choose…" in gray, as "Add…"
 * does for several; its first item, "None", empties it again.
 */
export function choiceMenu(options: string[], value: string | null, onChange: (value: string | null) => void, props: { id?: string; 'aria-label'?: string; class?: string } = {}): HTMLElement {
  const choices = value && !options.includes(value) ? [...options, value] : options;
  const select = h('select', {
    id: props.id,
    'aria-label': props['aria-label'],
    onchange: () => {
      const chosen = select.value === NONE || select.value === '' ? null : select.value;
      if (chosen === null) select.value = '';
      wrap.classList.toggle('empty', chosen === null);
      onChange(chosen);
    },
  },
  h('option', { value: '', hidden: true, selected: !value }, t('choose')),
  h('option', { value: NONE }, t('none')),
  ...choices.map((o) => h('option', { value: o, selected: o === value }, o)));
  const wrap = h('span', { class: ['select', props.class, value ? '' : 'empty'].filter(Boolean).join(' ') }, select);
  return wrap;
}

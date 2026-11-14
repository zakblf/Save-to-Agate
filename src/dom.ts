// Builds the popup's and the settings' elements. Text from pages goes in
// as text nodes, never as HTML.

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

/** A base's mark: its emoji, or a dot of its color. */
export function baseMark(icon: string | null | undefined, color: string | null | undefined): HTMLElement {
  if (icon) return h('span', { class: 'mark', 'aria-hidden': 'true' }, icon);
  return h('span', { class: 'mark dot', style: `--dot: ${BASE_COLORS[color ?? ''] ?? BASE_COLORS.gray}`, 'aria-hidden': 'true' });
}

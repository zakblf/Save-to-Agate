// The page's text, shown as it will read in the note. Pages write the
// Markdown, so what it becomes is cleaned: only text, structure, links
// and images stay, never scripts, styles or event handlers.

import { marked } from 'marked';

const KEPT = new Set([
  'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'EM', 'STRONG', 'DEL', 'S',
  'A', 'IMG', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'HR', 'BR', 'SUP', 'SUB', 'MARK', 'FIGURE', 'FIGCAPTION',
]);
/** Gone with what they hold; any other element gives way to its content. */
const DROPPED = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'LINK', 'META', 'BASE', 'FRAME', 'FRAMESET']);

/** The Markdown as clean HTML elements, to put in the popup. */
export function renderMarkdown(markdown: string): Node[] {
  const html = marked.parse(markdown, { async: false, gfm: true }) as string;
  const body = new DOMParser().parseFromString(`<!doctype html><html><body>${html}</body></html>`, 'text/html').body;
  clean(body);
  return Array.from(body.childNodes).map((node) => document.importNode(node, true));
}

function clean(parent: Element) {
  for (const child of Array.from(parent.children)) {
    const tag = child.tagName.toUpperCase();
    if (DROPPED.has(tag)) {
      child.remove();
      continue;
    }
    clean(child);
    if (!KEPT.has(tag)) {
      child.replaceWith(...Array.from(child.childNodes));
      continue;
    }
    for (const attribute of Array.from(child.attributes)) {
      const name = attribute.name.toLowerCase();
      const keep =
        (name === 'href' && tag === 'A' && isWeb(attribute.value, ['http:', 'https:', 'mailto:'])) ||
        (name === 'src' && tag === 'IMG' && isWeb(attribute.value, ['http:', 'https:'])) ||
        ((name === 'alt' || name === 'title') && (tag === 'IMG' || tag === 'A')) ||
        ((name === 'colspan' || name === 'rowspan' || name === 'align') && (tag === 'TD' || tag === 'TH'));
      if (!keep) child.removeAttribute(attribute.name);
    }
  }
}

function isWeb(address: string, protocols: string[]): boolean {
  try {
    return protocols.includes(new URL(address).protocol);
  } catch {
    return false;
  }
}

/** How many words a text has. */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

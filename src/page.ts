// Reads a page: its article in Markdown with Defuddle, what it says about
// itself (author, site, date, image), the images worth offering as a
// cover, and the selection. Runs in the page, injected when the popup
// opens; takes the document as an argument so the tests can give one.

import Defuddle, { createMarkdownContent } from 'defuddle/full';
import type { PageData } from './fill';

const MAX_IMAGES = 24;
/** Smaller images are icons, buttons or trackers. */
const MIN_SIDE = 120;

export function readPage(doc: Document, url: string, selectionHTML = ''): PageData {
  let result: ReturnType<Defuddle['parse']> | null = null;
  try {
    // No async extractors: the page is read as it is, with nothing fetched.
    result = new Defuddle(doc, { url, markdown: true, useAsync: false }).parse();
  } catch {
    result = null;
  }
  const image = absolute(result?.image ?? '', url);
  return {
    url,
    title: clean(result?.title || doc.title || ''),
    description: clean(result?.description ?? ''),
    author: clean(result?.author ?? ''),
    site: clean(result?.site ?? ''),
    published: clean(result?.published ?? ''),
    image,
    images: pageImages(doc, url, image),
    content: (result?.content ?? '').trim(),
    selection: selectionHTML.trim() ? createMarkdownContent(selectionHTML, url).trim() : '',
  };
}

/** What is selected in the page, as HTML; empty when nothing is. */
export function selectionHTML(win: Window): string {
  const selection = win.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return '';
  const holder = win.document.createElement('div');
  for (let i = 0; i < selection.rangeCount; i++) holder.appendChild(selection.getRangeAt(i).cloneContents());
  return holder.innerHTML;
}

/** The main image first, then the page's large images, each once. */
export function pageImages(doc: Document, url: string, main: string): string[] {
  const found: string[] = [];
  const add = (src: string | null | undefined) => {
    const link = absolute(src ?? '', url);
    if (link && !found.includes(link)) found.push(link);
  };
  add(main);
  for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]', 'meta[property="twitter:image"]']) {
    doc.querySelectorAll(selector).forEach((meta) => add(meta.getAttribute('content')));
  }
  doc.querySelectorAll('link[rel="image_src"]').forEach((link) => add(link.getAttribute('href')));
  doc.querySelectorAll('img').forEach((img) => {
    if (isSmall(img)) return;
    add(largestSource(img));
  });
  return found.slice(0, MAX_IMAGES);
}

/** An image drawn small, or declared small, is not a cover. */
function isSmall(img: HTMLImageElement): boolean {
  const width = img.naturalWidth || Number(img.getAttribute('width')) || 0;
  const height = img.naturalHeight || Number(img.getAttribute('height')) || 0;
  return (width > 0 && width < MIN_SIDE) || (height > 0 && height < MIN_SIDE);
}

/** The largest of an image's sources: its srcset's widest, then lazy-loading attributes, then src. */
export function largestSource(img: Element): string {
  const srcset = img.getAttribute('srcset') || img.getAttribute('data-srcset') || '';
  let best = '';
  let bestSize = 0;
  for (const candidate of srcset.split(/,\s+/)) {
    const [src, size] = candidate.trim().split(/\s+/);
    if (!src) continue;
    const value = parseFloat(size ?? '') || 1;
    if (value >= bestSize) {
      best = src;
      bestSize = value;
    }
  }
  return (
    best ||
    img.getAttribute('data-src') ||
    img.getAttribute('data-lazy-src') ||
    img.getAttribute('data-original') ||
    (img as HTMLImageElement).currentSrc ||
    img.getAttribute('src') ||
    ''
  );
}

/** A link made absolute; empty for data and blob images, which a note cannot keep. */
export function absolute(src: string, base: string): string {
  const trimmed = src.trim();
  if (!trimmed || /^(data|blob|javascript):/i.test(trimmed)) return '';
  try {
    const link = new URL(trimmed, base);
    return link.protocol === 'http:' || link.protocol === 'https:' ? link.href : '';
  } catch {
    return '';
  }
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

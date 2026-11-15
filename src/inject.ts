// Injected into the page when the popup opens: leaves `readPage` within
// reach of the popup's next call, which runs in the same isolated world.

import { readPage } from './page';
import type { PageData } from './fill';

declare global {
  // eslint-disable-next-line no-var
  var saveToAgateRead: (() => PageData) | undefined;
}

globalThis.saveToAgateRead = () => {
  const selection = window.getSelection();
  let selectionHTML = '';
  if (selection && selection.rangeCount > 0 && !selection.isCollapsed) {
    const holder = document.createElement('div');
    for (let i = 0; i < selection.rangeCount; i++) holder.appendChild(selection.getRangeAt(i).cloneContents());
    selectionHTML = holder.innerHTML;
  }
  return readPage(document, document.URL, selectionHTML);
};

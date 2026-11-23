// Injected into the page when the popup opens: leaves `readPage` within
// reach of the popup's next call, which runs in the same isolated world.

import { readPage, selectionHTML } from './page';
import type { PageData } from './fill';

declare global {
  // eslint-disable-next-line no-var
  var saveToAgateRead: (() => PageData) | undefined;
}

globalThis.saveToAgateRead = () => readPage(document, document.URL, selectionHTML(window));

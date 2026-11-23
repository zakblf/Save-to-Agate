// Run by Safari on iPhone in the page shared to Agate, before Agate's
// sheet opens: reads it as the popup does in a browser (`readPage`), and
// hands it to the sheet. Built into dist-ios/Share.js, which Agate's
// share extension carries (`npm run build`, then copy it there).

import { readPage, selectionHTML } from './page';

interface Arguments {
  completionFunction: (result: Record<string, unknown>) => void;
}

/** Safari calls it with the page loaded; the sheet gets what it passes. */
export function run(args: Arguments): void {
  try {
    args.completionFunction({ ...readPage(document, document.URL, selectionHTML(window)) });
  } catch {
    // A page Defuddle can't read still gives its address and title.
    args.completionFunction({ url: document.URL, title: document.title });
  }
}

/** Called after the sheet closes; nothing to do. */
export function finalize(): void {}

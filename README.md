<p align="center"><img src="static/icons/icon.svg" width="96" alt=""></p>

# Save to Agate

A browser extension that saves web pages as notes in [Agate](https://github.com/zakblf/Agate): the page's article in Markdown, and the fields of the base you pick filled from it (address, author, cover, date…). Chrome first, then Firefox.

It has no server and makes no network request. It sends each page to Agate in an `agate://save` link, and learns your bases from a configuration copied in Agate. The format of both is in [docs/CONTRACT.md](docs/CONTRACT.md). How it looks, and why, is in [docs/DESIGN.md](docs/DESIGN.md).

## Install (Chrome)

1. `npm install`, then `npm run build`.
2. In Chrome, open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the `dist` folder.
3. In Agate: **Settings › Web Extension**, check the bases the extension may fill, then **Copy Configuration**.
4. In the extension's settings (right-click its icon › Options), paste it and click **Connect**.

Agate must be a build that knows `agate://save` links (the Web Extension pane in Settings is the sign).

## Use

Click the icon, press <kbd>⌥⇧S</kbd>, or right-click a page or a selection › **Save to Agate**. The popup shows the note as it will be: its title, the base's fields filled from the page, and the page's text, which a click turns into its Markdown to edit (or **Remove**). The base is chosen at the bottom: the one the settings give that site (**Sites**: `youtube.com`, or more exactly `github.com/someone`), else the last used on it; then **Save**, or **Save & Open** to show the note in Agate. <kbd>Return</kbd> presses the one the settings make the default, <kbd>⌘Return</kbd> works from the text too. With text selected, only the selection is kept.

The extension speaks the browser's language: English, French, German, Spanish, Japanese, Brazilian Portuguese or Simplified Chinese, as Agate does (`static/_locales`). Its look follows Agate's Settings › Appearance: light, dark or the system's, one of Agate's eight accent colors, and Boring Mode, chosen in its settings (the gear at the top of the popup).

In the settings, for each base: whether it is offered, what fills each field (automatic, a part of the page, a fixed value, or empty), whether the page's text is kept and whether Agate opens the note.

## Develop

| | |
| --- | --- |
| `npm run build` | Builds `dist/` |
| `npm run watch` | Rebuilds on change |
| `npm run check` | Type-checks |
| `npm test` | Unit tests, and the fixture pages read into Markdown (`UPDATE=1` rewrites the expected Markdown) |
| `npm run e2e` | A whole save in Chromium with Playwright (`SHOTS=1` keeps screenshots in `test/shots`) |

The code: `src/contract.ts` (the two messages), `src/page.ts` (reading a page with [Defuddle](https://github.com/kepano/defuddle)), `src/fill.ts` (what fills each field), `src/settings.ts`, `src/popup.ts`, `src/markdown.ts` (the text's preview, cleaned), `src/options.ts`, `src/i18n.ts`, `src/theme.ts`, `src/background.ts` (the right-click menu). The icons are drawn from Agate's own (`node scripts/icons.mjs`).

Permissions: `activeTab` and `scripting` to read the page you save, only when you ask; `storage` for the settings; `contextMenus`; `clipboardWrite` for very long pages, which go to Agate through the clipboard.

## License

The code is under the [MIT license](LICENSE). The name Agate, its icon and its logo are not: please don't publish a copy of the extension under them. The built extension bundles [Defuddle](https://github.com/kepano/defuddle) (with Turndown, Temml, mathml-to-latex and xmldom) and [marked](https://github.com/markedjs/marked), all under the MIT license; the build writes their licenses in `dist/THIRD_PARTY_LICENSES.txt`.

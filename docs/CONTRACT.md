# The contract between Agate and the extension

Two messages, both JSON. Agate's side is `Packages/VaultKit/Sources/VaultKit/WebSave.swift` in the Agate repository; the extension's is `src/contract.ts`. A change to one is a change to the other, and to this file.

`agate` is the format, 1 for now. It changes only when the other side could no longer read a message; adding an optional key does not change it, and each side ignores keys it does not know.

## The configuration (Agate → extension)

Made in Agate, Settings › Web Extension, copied and pasted in the extension's settings. One per vault.

```json
{
  "agate": 1,
  "key": "q8Zt3hV0mR7cXyL2aP5sWn9bK4fJ1uE6",
  "vault": { "id": "6F1C2A4E-90B3-4D7A-8E21-3C5F0A9B7D14", "name": "Mes notes" },
  "made": "2026-11-14T17:30:00+01:00",
  "look": { "theme": "auto", "accent": "apricot", "boring": true },
  "bases": [
    {
      "path": "Lectures",
      "name": "Lectures",
      "icon": "📚",
      "color": "blue",
      "rev": "7c41e0",
      "content": true,
      "template": "default",
      "fields": [
        { "id": "source", "name": "Source", "type": "url" },
        { "id": "statut", "name": "Statut", "type": "select", "options": ["À lire", "Lu"], "colors": { "À lire": "blue", "Lu": "green" }, "default": "À lire" },
        { "id": "note", "name": "Note", "type": "rating", "max": 5 }
      ]
    }
  ]
}
```

| Key | |
| --- | --- |
| `key` | 32 random letters and digits, made by Agate and kept on the Mac; the same for every vault. Changed in Agate, it refuses every configuration pasted before. |
| `vault.id` | The vault's id in Agate's list of vaults on that Mac; `name` is for display. |
| `look` | Agate's look when the configuration was made, which the extension takes when it is pasted: `theme` is `auto`, `light` or `dark`; `accent` one of `ink apricot coral rose lilac sky mint honey ash`; `boring` is Boring Mode. Optional, as each of its keys: without it the extension keeps its own. |
| `bases[].path` | The base's folder, relative to the vault, category included (`Travail/Veille`). How Agate finds it. A locked base keeps the path it has in clear, without `.lockedbase`: locking it or removing its lock changes nothing here. |
| `icon` | An emoji, or null for one of Apple's symbols. `color` is one of `orange red pink purple blue teal green yellow gray`, or null. |
| `rev` | Six hex digits: SHA-256 of the base's fields (id, name, type, options, stars) and of the template's text. A field shown or hidden does not change it. |
| `content` | Whether the page's text is kept, as checked in Agate. |
| `template` | The template's id; null for the base's first template. |
| `fields` | The fields checked in Agate, in the base's order. Types: `text number rating date select multiSelect checkbox url image`. A field linking to a note is never given. `default` is the template's value. `colors` gives, for a `select` or `multiSelect`, the color each option shows in, by the same names as a base's; an option without one is gray. Neither the look nor the colors change `rev`. |

A locked base is given only while it is unlocked in Agate, its fields being sealed otherwise. Nothing else is given: no note, title or text.

## The link (extension → Agate)

`agate://save?d=<message>`, the message in base64url (UTF-8, `-` and `_`, no padding). Above 60,000 characters, the extension puts the message in the clipboard with a random `ticket` and opens `agate://save?clipboard=<ticket>`; Agate saves it only if the two numbers match.

```json
{
  "agate": 1,
  "key": "q8Zt3hV0mR7cXyL2aP5sWn9bK4fJ1uE6",
  "vault": "6F1C2A4E-90B3-4D7A-8E21-3C5F0A9B7D14",
  "base": "Lectures",
  "rev": "7c41e0",
  "template": "default",
  "title": "Comment Defuddle nettoie une page",
  "fields": { "source": "https://stephango.com/defuddle", "note": 4 },
  "content": "Defuddle retire les menus…",
  "page": { "url": "https://stephango.com/defuddle", "title": "Defuddle — Steph Ango" },
  "open": true
}
```

`fields` holds only the fields that have a value; a field left out takes its template's value. `content` is left out when the page's text is not kept; with text selected, it is the selection. `open` defaults to true.

| Type | Value | When it does not fit |
| --- | --- | --- |
| text, select, url, image | a string; line breaks become spaces | left out when empty |
| multiSelect | a list of strings, or one string | left out when empty |
| number | a number, or a string of one | left out |
| rating | a whole number, kept between 1 and the stars | left out at 0 or less |
| date | a day, `2025-03-02`; a date with a time gives its day | left out |
| checkbox | `true` or `false` | left out |

## What Agate does

1. Reads the message. An unknown format: nothing is saved, Agate asks to be updated.
2. Checks the key. Wrong or missing: nothing is saved.
3. Finds the vault by its id, and opens it to save if it is not open.
4. Finds the base by its path. Gone or renamed: Agate asks which base to save to. Locked: Agate asks to unlock it (Touch ID), and seals the note in it with the base's key; the page can also go to another base.
5. Compares `rev`. Different, or a field sent that the base no longer has: the note is saved with what fits, and Agate says once that the configuration is out of date.
6. Makes the note: the title as a file name (`/` and `:` become `-`, at most 200 characters; empty, the page's title, then its site); `created`, then the template's values, then the values sent, which win; the template's text, a blank line, then `content`. A name already taken gets " 2".
7. With `open`, Agate shows the note. Without, it gives the focus back to the browser and confirms with a notification.

# Design

Save to Agate looks like Agate. Its rules are Agate's (`docs/DESIGN.md` in Agate), brought to a browser: this page says what the extension takes from them, what it has of its own, and where it differs on purpose. Everything is in `static/style.css`; the controls two pages share are in `src/controls.ts`.

## Spirit

- **Light.** The browser's own controls wherever one exists: its menus, its date field, its text fields. Nothing is drawn that the browser already draws.
- **Quiet.** No sentence explains what a label already says. No screen confirms what worked: the popup closes.
- **One way.** A field looks and behaves the same in the popup and in the settings. A kind of value has one control.
- **The accent acts.** Color marks what acts or is chosen, nothing else.

## Tokens

Each token holds its light and its dark value (`light-dark()`); the root's `color-scheme` picks one. The script sets `--accent`, `data-theme` and `data-boring` on the root (`src/theme.ts`).

| Token | Use |
| --- | --- |
| `--page` | The page: white or black, tinted with 10% of the accent. Plain in Boring Mode. |
| `--card` | A block that groups: the note's properties, its text, a settings group. |
| `--fill` | A control at rest (button, text field) or with the focus. |
| `--hover` | What the pointer is over, when it has no fill of its own. |
| `--chosen` | The chosen segment of a segmented choice. |
| `--text`, `--secondary`, `--tertiary` | Text; labels and what is seldom used; placeholders and "Empty". |
| `--border` | Lines between rows, table borders. |
| `--accent` | The default button, switches and checkboxes when on, the focus ring. |
| `--accent-text` | The accent as text: links, a web address, a quiet button that acts. |
| `--on-accent` | Text on the accent. |
| `--empty-star` | A star not given. A given star takes `--text`, never the accent. |
| `--error` | An error line. |
| `--menu` | The background of a native menu's items. |
| `--scroll` | A scrollbar's thumb. |

The accent is one of Agate's nine: ink (default), apricot, coral, rose, lilac, sky, mint, honey, ash. Ink is black in light mode and white in dark mode: what sits on it inverts, a switch stays gray in dark mode so its white knob shows, a link takes the text's color with a thin underline, and out of Boring Mode the page is soft paper (`#F5F5F5`) or matte charcoal (`#141414`). The appearance, the accent and Boring Mode come from Agate with the configuration, and can be changed in the settings; before any configuration, Boring Mode is on, as in a new Agate.

A base's dot takes the base's own color, and a choice the color it has in Agate (`--tag`, one of Agate's nine): a light fill of it (16%, 22% in dark), the text in a deeper one.

## Shape

| Radius | For |
| --- | --- |
| 4px | A thumbnail, a star. |
| 8px | A control: text field, menu. |
| 12px | A settings group. |
| 16px | A note's blocks: title, properties, text. |
| Capsule | Buttons, the base picker, a segmented choice, a token, the highlight of a row that opens. |

Cards are flat: a gray, no border, no shadow. Lines separate rows only inside a settings group.

Spacing goes by 2, 4, 6, 8, 10, 12, 16. The popup's margin is 16px on both sides, kept equal when the scrollbar shows. Inside a block, what is written starts 10px from its edge; the title and the text's label line up with it.

## Type

The system's font. 13px/1.4 is the base.

| Size | For |
| --- | --- |
| 20px, bold | The note's title; the settings' title. |
| 17px, bold | What the popup says instead of a note; a heading 1 in the text. |
| 15px | A heading 2 in the text. |
| 14px | The one sentence of a notice. |
| 13px | Everything else. Semibold for the default button and the chosen segment, medium for a base's name. |
| 12px | Section titles, the text's label, links, status lines, tokens, Markdown as typed (monospace). |

## Controls

- **Button.** A capsule, 28px high. One default per screen, in the accent, last on the right. The others are gray (`.secondary`). `.quiet` has no box and is gray, for what is seldom used; `.quiet.accent` for the one that adds. `.link` is small accent text, inside the note.
- **Text field.** Gray, no border. Inside a block it has no background until hovered (`--hover`) or focused (`--fill`).
- **Menu.** Always the browser's `<select>`, with a chevron of ours on the right. Its first item is "Empty"; empty, the row shows "Empty" in `--tertiary`. Groups are separated by a line, never by a title. No menu is drawn by the extension.
- **Token.** A choice or a tag, as Agate's: a capsule 20px high, 12px medium, in its color; gray without one.
- **One choice.** A menu; what is chosen shows as a token (the menu lies over it, unseen).
- **Several choices.** One menu that ticks (✓) what is chosen, and takes a choice back when it is picked again; the row shows them as tokens.
- **Checkbox.** Round, 16px: a gray ring, filled with the accent and a white tick when on.
- **Switch.** 32 × 18px, in the accent when on. For a setting that takes effect at once.
- **Stars.** As many as the field's maximum; clicking the last given one takes them all away.
- **Segmented choice.** A gray capsule, the chosen segment lighter and semibold.
- **Disclosure.** A chevron that turns, before the name of what opens.

**States.** Hover is a gray, never a color. The focus ring (2px, accent) shows only from the keyboard (`:focus-visible`); what is typed in shows its focus by its fill, not by a ring. What is off or hidden is dimmed, not removed.

## The popup

380 × 600px, always: the same size whatever it shows.

1. **Bar** (44px): icon, name in gray, the settings' gear.
2. **Note**, which scrolls: the title, the properties in one block (name in gray, 92px; value), then the text (label, Remove, the Markdown as it will read; a click edits it, Escape or leaving shows it again).
3. **Buttons**, always in sight above a line: the base on the left, then Save and Save & Open. The default one is on the right and follows the setting "Open the note in Agate after saving".

Saving closes the popup. Only what failed is said. What the popup shows instead of a note is quiet, as Agate's empty pages: one gray sentence in the middle, the bar kept, and the one button that helps, if any (a tab that is not a web page; no configuration yet).

## The settings

One column, 620px, in the middle. Section title (12px, gray) above a group (card, 12px). A row is 44px: its name on the left, its control on the right.

A base is a row that opens to its fields. A field's row is the popup's row with one thing before it: a checkbox for whether the popup shows it. Its value is what fills it: a part of the page, a value, or Empty, in one menu. A value typed in takes the row, and the menu shrinks to its chevron.

A site's rule is a row too: the site typed (shown as it is kept, without `https://` or `www.`), the base it opens on in a menu, and Remove. Left empty, a rule goes. What adds a row is last in its group, a quiet button in the accent: "Paste a new configuration", "Add a site".

## Writing

Sentence case, no final period on a label, no explanation under a control. A group whose name does not say what it is for (Agate, Sites) has one gray line under it, 12px, that does. Seven languages (`static/_locales`), generated together; French says "vous".

## Differences from Agate, on purpose

- **Menus are the browser's.** Agate draws its own panels; the extension stays light.
- **Checkboxes are round** everywhere. Agate's are square outside its Checklist view.

// The settings: the configuration pasted from Agate, then, for each base,
// whether it shows, what fills each field, whether the page's text is
// kept and whether the note opens. Every change is saved at once.

import { ConfigError, parseConfig, type ConfigField, type Value } from './contract';
import { baseMark, h } from './dom';
import { autoSource, SOURCE_LABELS, sourcesFor, type Source } from './fill';
import {
  allBases,
  fieldPrefs,
  importConfig,
  keepsContent,
  loadSettings,
  removeVault,
  saveSettings,
  updateBase,
  updateField,
  type BaseRef,
  type OpenChoice,
  type Settings,
} from './settings';

const app = document.getElementById('app')!;
let settings: Settings;

void loadSettings().then((loaded) => {
  settings = loaded;
  render();
});

async function change(next: Settings, redraw = false) {
  settings = next;
  await saveSettings(settings);
  if (redraw) render();
}

function render() {
  app.replaceChildren(
    h('h1', {}, 'Save to Agate'),
    configSection(),
    ...(settings.configs.length ? [generalSection()] : []),
    ...allBases(settings).map(baseSection),
  );
}

// MARK: Configuration

function configSection(): HTMLElement {
  const area = h('textarea', { rows: 5, placeholder: 'Collez ici la configuration copiée dans Agate', spellcheck: false });
  const status = h('p', { class: 'status', role: 'status' });
  const paste = () => {
    try {
      const config = parseConfig(area.value);
      const known = settings.configs.some((c) => c.vault.id === config.vault.id);
      void change(importConfig(settings, config), true).then(() => {
        const done = document.querySelector('.config .status');
        if (done) done.textContent = known ? `${config.vault.name} : mis à jour, vos réglages sont gardés.` : `${config.vault.name} : ajouté.`;
      });
    } catch (error) {
      status.textContent = error instanceof ConfigError ? error.message : String(error);
      status.classList.add('error');
    }
  };
  return h('section', { class: 'card config' },
    h('h2', {}, 'Configuration'),
    h('p', { class: 'hint' }, 'Dans Agate : Réglages › Extension web, cochez les bases puis copiez la configuration. Recollez-la ici après avoir changé les champs d’une base.'),
    ...settings.configs.map((config) =>
      h('div', { class: 'vault' },
        h('div', {},
          h('strong', {}, config.vault.name),
          h('span', { class: 'hint' }, ` · ${config.bases.length} base${config.bases.length > 1 ? 's' : ''}${config.made ? ` · configuration du ${madeDate(config.made)}` : ''}`),
        ),
        h('button', { class: 'quiet', onclick: () => void change(removeVault(settings, config.vault.id), true) }, 'Retirer'),
      )),
    area,
    h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: paste }, settings.configs.length ? 'Importer' : 'Relier à Agate')),
    status,
  );
}

function madeDate(made: string): string {
  const date = new Date(made);
  return Number.isNaN(date.getTime()) ? made : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

// MARK: General

function generalSection(): HTMLElement {
  return h('section', { class: 'card' },
    h('h2', {}, 'Après l’enregistrement'),
    check('Ouvrir la note dans Agate', settings.openAfterSave, (on) => void change({ ...settings, openAfterSave: on }),
      'Décoché, Agate reste derrière et une notification confirme la note.'),
  );
}

// MARK: Bases

function baseSection(ref: BaseRef): HTMLElement {
  const prefs = settings.bases[ref.key] ?? {};
  const shown = !prefs.hidden;
  const several = settings.configs.length > 1;
  return h('section', { class: shown ? 'card base' : 'card base hidden-base' },
    h('div', { class: 'base-head' },
      baseMark(ref.base.icon, ref.base.color),
      h('h2', {}, ref.base.name, several ? h('span', { class: 'hint' }, ` · ${ref.config.vault.name}`) : null),
      check('Proposée', shown, (on) => void change(updateBase(settings, ref.key, (p) => ({ ...p, hidden: !on })), true)),
    ),
    shown ? h('div', { class: 'base-body' },
      ref.base.fields.length === 0
        ? h('p', { class: 'hint' }, 'Aucun champ coché dans Agate pour cette base : seuls le titre et le texte sont envoyés.')
        : h('table', { class: 'fields' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Champ'), h('th', {}, 'Rempli par'), h('th', {}, 'Affiché'))),
        h('tbody', {}, ...ref.base.fields.map((field) => fieldRow(ref, field))),
      ),
      check('Garder le texte de la page', keepsContent(settings, ref),
        (on) => void change(updateBase(settings, ref.key, (p) => ({ ...p, content: on })))),
      h('label', { class: 'line' }, 'Ouvrir la note ',
        h('select', { onchange: (event: Event) => {
          const open = (event.target as HTMLSelectElement).value as OpenChoice;
          void change(updateBase(settings, ref.key, (p) => ({ ...p, open })));
        } },
          ...([['default', 'comme le réglage général'], ['open', 'toujours'], ['stay', 'jamais']] as const).map(([value, label]) =>
            h('option', { value, selected: (prefs.open ?? 'default') === value }, label)),
        ),
      ),
    ) : null,
  );
}

function fieldRow(ref: BaseRef, field: ConfigField): HTMLElement {
  const prefs = fieldPrefs(settings, ref.key, field);
  const source = prefs.source ?? 'auto';
  const auto = autoSource(field, ref.base.fields);
  const autoLabel = auto === 'template'
    ? `Automatique (valeur du modèle${hasDefault(field.default) ? ` : ${shown(field.default!)}` : ''})`
    : auto === 'ask' ? 'Automatique (vide)' : `Automatique (${SOURCE_LABELS[auto].toLowerCase()})`;
  return h('tr', { class: prefs.hidden ? 'off' : '' },
    h('td', {}, field.name),
    h('td', {},
      h('select', { onchange: (event: Event) => {
        const next = (event.target as HTMLSelectElement).value as Source;
        void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, source: next })), true);
      } },
        ...sourcesFor(field.type).map((s) => h('option', { value: s, selected: s === source }, s === 'auto' ? autoLabel : SOURCE_LABELS[s])),
      ),
      source === 'fixed' ? fixedInput(ref, field, prefs.fixed ?? null) : null,
    ),
    h('td', {}, h('input', { type: 'checkbox', checked: !prefs.hidden, 'aria-label': `Afficher ${field.name}`,
      onchange: (event: Event) => {
        const on = (event.target as HTMLInputElement).checked;
        void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, hidden: !on })), true);
      } })),
  );
}

/** A template's value as the menu shows it. */
function shown(value: Value): string {
  if (typeof value === 'boolean') return value ? 'coché' : 'décoché';
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function hasDefault(value: Value | undefined): boolean {
  return value !== undefined && value !== null && value !== '';
}

/** The value of a field set to a fixed value, in its type's input. */
function fixedInput(ref: BaseRef, field: ConfigField, value: Value): HTMLElement {
  const save = (fixed: Value) => void change(updateField(settings, ref.key, field.id, (p) => ({ ...p, fixed })));
  switch (field.type) {
    case 'checkbox':
      return h('input', { type: 'checkbox', checked: value === true, onchange: (e: Event) => save((e.target as HTMLInputElement).checked) });
    case 'select':
      return h('select', { onchange: (e: Event) => save((e.target as HTMLSelectElement).value || null) },
        h('option', { value: '' }, '—'), ...(field.options ?? []).map((o) => h('option', { value: o, selected: o === value }, o)));
    case 'multiSelect':
      return h('input', { type: 'text', placeholder: 'Valeurs séparées par des virgules', value: Array.isArray(value) ? value.join(', ') : '',
        onchange: (e: Event) => save((e.target as HTMLInputElement).value.split(',').map((s) => s.trim()).filter(Boolean)) });
    case 'rating':
    case 'number':
      return h('input', { type: 'number', step: 'any', min: field.type === 'rating' ? 1 : undefined, max: field.type === 'rating' ? field.max ?? 5 : undefined,
        value: typeof value === 'number' ? String(value) : '',
        onchange: (e: Event) => { const n = parseFloat((e.target as HTMLInputElement).value); save(Number.isFinite(n) ? n : null); } });
    case 'date':
      return h('input', { type: 'date', value: typeof value === 'string' ? value : '', onchange: (e: Event) => save((e.target as HTMLInputElement).value || null) });
    default:
      return h('input', { type: 'text', value: typeof value === 'string' ? value : '', onchange: (e: Event) => save((e.target as HTMLInputElement).value) });
  }
}

function check(label: string, checked: boolean, onChange: (on: boolean) => void, hint?: string): HTMLElement {
  return h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked, onchange: (event: Event) => onChange((event.target as HTMLInputElement).checked) }),
    h('span', {}, label, hint ? h('span', { class: 'hint block' }, hint) : null),
  );
}

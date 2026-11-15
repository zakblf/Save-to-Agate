// The controls a field's value is set with, the same in the popup and in
// the settings: the browser's own menus, stars, and tokens for several
// choices. Each keeps its value itself and reports every change.

import { h } from './dom';
import { t } from './i18n';

interface Props { id?: string; label?: string; labelledby?: string; class?: string }

/**
 * A menu of a field's choices. Empty, it says "Empty" in gray, and "Empty"
 * is also its first item, so what it shows is always what was chosen.
 */
export function choiceMenu(options: string[], value: string | null, onChange: (value: string | null) => void, props: Props = {}): HTMLElement {
  const choices = value && !options.includes(value) ? [...options, value] : options;
  const select = h('select', {
    id: props.id,
    'aria-label': props.label,
    onchange: () => {
      const chosen = select.value || null;
      wrap.classList.toggle('empty', chosen === null);
      onChange(chosen);
    },
  },
  h('option', { value: '', selected: !value }, t('empty')),
  ...choices.map((o) => h('option', { value: o, selected: o === value }, o)));
  const wrap = h('span', { class: ['select', props.class, value ? '' : 'empty'].filter(Boolean).join(' ') }, select);
  return wrap;
}

/** Stars to click; the last one given, clicked again, takes them all back. */
export function starsControl(max: number, value: number | null, onChange: (value: number | null) => void, props: Props = {}): HTMLElement {
  let given = value ?? 0;
  const group = h('div', { class: 'stars', id: props.id, role: 'group', 'aria-labelledby': props.labelledby, 'aria-label': props.label });
  const draw = () => {
    group.replaceChildren(...Array.from({ length: max }, (_, i) =>
      h('button', {
        type: 'button', class: i < given ? 'star on' : 'star', 'aria-label': t('starOf', i + 1, max), 'aria-pressed': String(i < given),
        onclick: () => {
          given = given === i + 1 ? 0 : i + 1;
          onChange(given || null);
          draw();
          (group.children[i] as HTMLElement | undefined)?.focus();
        },
      }, '★')));
  };
  draw();
  return group;
}

/**
 * Several choices: those picked as tokens, each with a cross to take it
 * back, then a menu, "Add…", of the choices left.
 */
export function multiChoice(options: string[], value: string[], onChange: (value: string[]) => void, props: Props = {}): HTMLElement {
  let chosen = value;
  const wrap = h('div', { class: 'multi' });
  const set = (next: string[]) => {
    // In the base's order, as Agate shows them.
    chosen = options.filter((o) => next.includes(o)).concat(next.filter((o) => !options.includes(o)));
    onChange(chosen);
    draw();
    wrap.querySelector('select')?.focus();
  };
  const draw = () => {
    const left = options.filter((o) => !chosen.includes(o));
    const select = h('select', { id: props.id, 'aria-label': props.label, 'aria-labelledby': props.labelledby,
      onchange: () => set([...chosen, select.value]) },
      h('option', { value: '', hidden: true, selected: true }, t('add')),
      ...left.map((o) => h('option', { value: o }, o)));
    wrap.replaceChildren(
      ...chosen.map((option) => h('span', { class: 'token' }, option,
        h('button', { type: 'button', class: 'token-remove', 'aria-label': t('removeValue', option),
          onclick: () => set(chosen.filter((o) => o !== option)) }, '×'))),
      ...(left.length ? [h('span', { class: 'select fit empty token-add' }, select)] : []),
    );
  };
  draw();
  return wrap;
}

/**
 * Several choices in one menu, as a row of the settings: the row names
 * those picked, the menu ticks them, and picking one again takes it back.
 * "Empty" takes them all back.
 */
export function multiMenu(options: string[], value: string[], onChange: (value: string[]) => void, props: Props = {}): HTMLElement {
  let chosen = value;
  const select = h('select', { id: props.id, 'aria-label': props.label, onchange: () => {
    const picked = select.value;
    const next = picked === CLEAR ? [] : chosen.includes(picked) ? chosen.filter((o) => o !== picked) : [...chosen, picked];
    // In the base's order, as Agate shows them.
    chosen = options.filter((o) => next.includes(o)).concat(next.filter((o) => !options.includes(o)));
    onChange(chosen);
    draw();
  } });
  const wrap = h('span', { class: 'select' }, select);
  const draw = () => {
    const all = [...options, ...chosen.filter((o) => !options.includes(o))];
    select.replaceChildren(
      // What the row shows; the menu itself does not list it.
      h('option', { value: '', hidden: true, selected: true }, chosen.length ? chosen.join(', ') : t('empty')),
      h('option', { value: CLEAR }, t('empty')),
      h('hr'),
      ...all.map((o) => h('option', { value: o }, chosen.includes(o) ? `✓ ${o}` : o)));
    select.value = '';
    wrap.classList.toggle('empty', chosen.length === 0);
  };
  draw();
  return wrap;
}

const CLEAR = '\u0000clear';

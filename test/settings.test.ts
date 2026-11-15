import assert from 'node:assert/strict';
import test from 'node:test';
import { parseConfig } from '../src/contract';
import {
  allBases,
  baseKey,
  EMPTY,
  importConfig,
  contentSource,
  initialContent,
  preferredBase,
  rememberBase,
  removeVault,
  shownBases,
  shownFields,
  updateBase,
  updateField,
} from '../src/settings';
import { SAMPLE_CONFIG } from './sample';

const config = parseConfig(SAMPLE_CONFIG);
const vault = config.vault.id;
const lectures = baseKey(vault, 'Lectures');
const veille = baseKey(vault, 'Travail/Veille');

test('pasting a configuration again keeps the changes made here', () => {
  let settings = importConfig(EMPTY, config);
  settings = updateBase(settings, veille, (p) => ({ ...p, hidden: true }));
  settings = updateField(settings, lectures, 'genres', (p) => ({ ...p, hidden: true }));

  const newer = parseConfig(SAMPLE_CONFIG.replace('"made" : "2026-11-14T17:30:00+01:00"', '"made" : "2026-12-01T10:00:00+01:00"'));
  settings = importConfig(settings, newer);
  assert.equal(settings.configs.length, 1);
  assert.equal(settings.configs[0].made, '2026-12-01T10:00:00+01:00');
  assert.deepEqual(shownBases(settings).map((r) => r.key), [lectures]);
  const ref = allBases(settings)[0];
  assert.ok(!shownFields(settings, ref).some((f) => f.id === 'genres'));
});

test('the extension takes the look Agate had, and keeps its own without one', () => {
  const look = (text: string) => parseConfig(SAMPLE_CONFIG.replace('{ "theme" : "auto", "accent" : "apricot", "boring" : false }', text));
  // Before any configuration, as a new Agate: Boring Mode on.
  assert.equal(EMPTY.boring, true);
  let settings = importConfig(EMPTY, look('{ "theme" : "dark", "accent" : "sky", "boring" : false }'));
  assert.deepEqual([settings.theme, settings.accent, settings.boring], ['dark', 'sky', false]);
  settings = importConfig(settings, look('{ "theme" : "auto", "accent" : "neon" }'));
  assert.deepEqual([settings.theme, settings.accent, settings.boring], ['system', 'sky', false]);
  // A configuration from an Agate that gives no look changes nothing.
  const without = parseConfig(SAMPLE_CONFIG.replace(/  "look" : .*\n/, ''));
  assert.equal(without.look, undefined);
  settings = importConfig({ ...settings, theme: 'light' }, without);
  assert.deepEqual([settings.theme, settings.accent, settings.boring], ['light', 'sky', false]);
});

test('another vault comes after the first', () => {
  const other = parseConfig(SAMPLE_CONFIG.replace('6F1C2A4E-90B3-4D7A-8E21-3C5F0A9B7D14', 'OTHER').replace('Mes notes', 'Travail'));
  const settings = importConfig(importConfig(EMPTY, config), other);
  assert.deepEqual(settings.configs.map((c) => c.vault.name), ['Mes notes', 'Travail']);
  assert.equal(allBases(settings).length, 4);
  const removed = removeVault(rememberBase(settings, 'a.fr', baseKey('OTHER', 'Lectures')), 'OTHER');
  assert.deepEqual(removed.configs.map((c) => c.vault.name), ['Mes notes']);
  assert.deepEqual(removed.sites, {});
  assert.equal(removed.lastBase, undefined);
});

test('the popup opens on the base last used on the site, then the last used', () => {
  let settings = importConfig(EMPTY, config);
  assert.equal(preferredBase(settings, 'a.fr')?.key, lectures);
  settings = rememberBase(settings, 'veille.fr', veille);
  assert.equal(preferredBase(settings, 'veille.fr')?.key, veille);
  assert.equal(preferredBase(settings, 'autre.fr')?.key, veille);
  // A base hidden since is skipped.
  settings = updateBase(settings, veille, (p) => ({ ...p, hidden: true }));
  assert.equal(preferredBase(settings, 'veille.fr')?.key, lectures);
});

test("the note's text follows Agate, then what the settings put in it", () => {
  let settings = importConfig(EMPTY, config);
  const [lecturesRef, veilleRef] = allBases(settings);
  const page = { content: 'Article', selection: '', description: 'Résumé', url: 'https://a.fr/x' };
  assert.equal(contentSource(settings, lecturesRef), 'page');
  assert.equal(contentSource(settings, veilleRef), 'ask');
  assert.equal(initialContent(settings, lecturesRef, page), 'Article');
  assert.equal(initialContent(settings, lecturesRef, { ...page, selection: 'Passage' }), 'Passage');
  assert.equal(initialContent(settings, veilleRef, page), '');
  settings = updateBase(settings, veille, (p) => ({ ...p, contentSource: 'url' }));
  assert.equal(initialContent(settings, veilleRef, page), 'https://a.fr/x');
  settings = updateBase(settings, veille, (p) => ({ ...p, contentSource: 'fixed', contentFixed: 'À trier' }));
  assert.equal(initialContent(settings, veilleRef, page), 'À trier');
  settings = updateBase(settings, lectures, (p) => ({ ...p, contentSource: 'description' }));
  assert.equal(initialContent(settings, lecturesRef, page), 'Résumé');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import type { ConfigField } from '../src/contract';
import { autoSource, day, fit, initialValue, sourcesFor, type PageData } from '../src/fill';

const page: PageData = {
  url: 'https://carnet.example/articles/corbeaux',
  title: 'Pourquoi les corbeaux se souviennent',
  description: 'Une expérience de dix ans.',
  author: 'Léa Martin',
  site: 'Carnet de terrain',
  published: '2025-03-02T08:30:00+01:00',
  image: 'https://carnet.example/corbeau.jpg',
  images: ['https://carnet.example/corbeau.jpg'],
  content: 'Texte',
  selection: '',
};

const field = (id: string, name: string, type: ConfigField['type'], extra: Partial<ConfigField> = {}): ConfigField => ({ id, name, type, ...extra });

const fields = [
  field('source', 'Source', 'url'),
  field('lien2', 'Autre lien', 'url'),
  field('auteur', 'Auteur', 'text'),
  field('site', 'Site', 'text'),
  field('resume', 'Résumé', 'text'),
  field('notes', 'Mes notes', 'text'),
  field('couverture', 'Couverture', 'image'),
  field('publie', 'Publié le', 'date'),
  field('lu_le', 'Lu le', 'date'),
  field('statut', 'Statut', 'select', { options: ['À lire', 'Lu'], default: 'À lire' }),
  field('note', 'Note', 'rating', { max: 5 }),
];

test('fields left on automatic take what their name and type say', () => {
  const sources = Object.fromEntries(fields.map((f) => [f.id, autoSource(f, fields)]));
  assert.deepEqual(sources, {
    source: 'url',
    lien2: 'url',
    auteur: 'author',
    site: 'site',
    resume: 'description',
    notes: 'ask',
    couverture: 'image',
    publie: 'published',
    lu_le: 'ask',
    statut: 'template',
    note: 'template',
  });
});

test('the first web address field takes the page address, whatever its name', () => {
  const only = [field('x', 'Référence', 'url'), field('y', 'Référence 2', 'url')];
  assert.equal(autoSource(only[0], only), 'url');
  assert.equal(autoSource(only[1], only), 'ask');
});

test('the values a page gives its fields', () => {
  const value = (id: string) => initialValue(fields.find((f) => f.id === id)!, fields, page);
  assert.equal(value('source'), page.url);
  assert.equal(value('auteur'), 'Léa Martin');
  assert.equal(value('couverture'), page.image);
  assert.equal(value('publie'), '2025-03-02');
  assert.equal(value('statut'), 'À lire');
  assert.equal(value('note'), null);
  assert.equal(value('notes'), null);
});

test('a source or a fixed value picked in the settings wins', () => {
  const notes = fields.find((f) => f.id === 'notes')!;
  assert.equal(initialValue(notes, fields, page, 'title'), page.title);
  assert.equal(initialValue(notes, fields, page, 'fixed', 'À trier'), 'À trier');
  const auteur = fields.find((f) => f.id === 'auteur')!;
  assert.equal(initialValue(auteur, fields, page, 'ask'), null);
});

test('values take their field’s shape', () => {
  assert.equal(fit('  deux\nlignes ', field('t', 'T', 'text')), 'deux lignes');
  assert.equal(fit(9, field('r', 'R', 'rating', { max: 5 })), 5);
  assert.equal(fit(0, field('r', 'R', 'rating')), null);
  assert.equal(fit('12.5', field('n', 'N', 'number')), 12.5);
  assert.equal(fit('beaucoup', field('n', 'N', 'number')), null);
  assert.deepEqual(fit('Essai', field('m', 'M', 'multiSelect')), ['Essai']);
  assert.equal(fit('true', field('c', 'C', 'checkbox')), true);
  assert.equal(fit('hier', field('d', 'D', 'date')), null);
});

test('dates as pages write them become a day', () => {
  assert.equal(day('2025-03-02T08:30:00+01:00'), '2025-03-02');
  assert.equal(day('2025-03-02'), '2025-03-02');
  assert.match(day('March 2, 2025') ?? '', /^2025-03-0[12]$/);
  assert.equal(day(''), null);
  assert.equal(day('bientôt'), null);
});

test('each type offers the sources that fit it', () => {
  assert.ok(sourcesFor('text').includes('author'));
  assert.deepEqual(sourcesFor('rating'), ['auto', 'fixed', 'ask']);
  assert.deepEqual(sourcesFor('image'), ['auto', 'image', 'fixed', 'ask']);
});

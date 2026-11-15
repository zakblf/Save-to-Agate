import assert from 'node:assert/strict';
import test from 'node:test';
import { SAMPLE_CONFIG } from './sample';
import { buildLink, ConfigError, decodeBase64Url, encodeBase64Url, hasValue, INLINE_LIMIT, parseConfig, type SaveMessage } from '../src/contract';

const message: SaveMessage = {
  agate: 1,
  key: 'k',
  vault: 'v',
  base: 'Lectures',
  rev: '7c41e0',
  template: null,
  title: 'Café — « là »',
  fields: { note: 4, lu: true, genres: ['Tech'] },
  content: 'Texte',
  page: { url: 'https://a.fr/x', title: 'X' },
  open: true,
};

test('a configuration from Agate is read', () => {
  const config = parseConfig(SAMPLE_CONFIG);
  assert.equal(config.vault.name, 'Mes notes');
  assert.equal(config.bases.length, 2);
  const lectures = config.bases[0];
  assert.equal(lectures.icon, '📚');
  // A type this version does not know is left out.
  assert.deepEqual(lectures.fields.map((f) => f.id), ['source', 'auteur', 'couverture', 'statut', 'genres', 'note', 'lu', 'publie']);
  assert.equal(lectures.fields[3].default, 'À lire');
  // Agate's look, and each choice's color; what is not a color's name is left out.
  assert.deepEqual(config.look, { theme: 'auto', accent: 'apricot', boring: false });
  assert.deepEqual(lectures.fields[3].colors, { 'À lire': 'blue', 'En cours': 'orange', Lu: 'green' });
  assert.deepEqual(lectures.fields[4].colors, { Essai: 'purple', Tech: 'teal' });
  assert.equal(lectures.fields[0].colors, undefined);
  assert.equal(config.bases[1].path, 'Travail/Veille');
  assert.equal(config.bases[1].content, false);
});

test('what is not a configuration is refused with a reason', () => {
  assert.throws(() => parseConfig('bonjour'), ConfigError);
  assert.throws(() => parseConfig('{"hello": 1}'), ConfigError);
  assert.throws(() => parseConfig('{"agate": 1, "vault": {"id": "v"}, "bases": []}'), /incomplete/);
  assert.throws(() => parseConfig('{"agate": 2, "key": "k", "vault": {"id": "v"}, "bases": []}'), /newer version/);
});

test('a page goes in the link, which Agate reads back', () => {
  const { link, clipboard } = buildLink(message);
  assert.equal(clipboard, undefined);
  assert.match(link, /^agate:\/\/save\?d=[A-Za-z0-9_-]+$/);
  assert.deepEqual(JSON.parse(decodeBase64Url(link.slice('agate://save?d='.length))), message);
});

test('a long page waits in the clipboard, with the number the link gives', () => {
  const long = { ...message, content: 'é'.repeat(INLINE_LIMIT) };
  const { link, clipboard } = buildLink(long, () => 0.5);
  assert.equal(link, 'agate://save?clipboard=55000');
  assert.deepEqual(JSON.parse(clipboard!), { ...long, ticket: 55000 });
});

test('base64url as Agate decodes it', () => {
  // The same bytes as Swift's base64, with - and _ and no padding.
  assert.equal(encodeBase64Url('{"a":"é"}'), Buffer.from('{"a":"é"}').toString('base64url'));
  assert.equal(decodeBase64Url(encodeBase64Url('Ça ? / + =')), 'Ça ? / + =');
  const big = 'x'.repeat(200_000);
  assert.equal(decodeBase64Url(encodeBase64Url(big)), big);
});

test('empty values are not sent', () => {
  for (const empty of [null, undefined, '', '  ', [], NaN]) assert.equal(hasValue(empty as never), false);
  for (const full of ['a', 0, false, ['x']]) assert.equal(hasValue(full), true);
});

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { count, t } from '../src/i18n';

type Messages = Record<string, { message: string }>;
const read = (lang: string): Messages => JSON.parse(readFileSync(`static/_locales/${lang}/messages.json`, 'utf8'));
const english = read('en');

test('the languages are those of Agate', () => {
  assert.deepEqual(readdirSync('static/_locales').sort(), ['de', 'en', 'es', 'fr', 'ja', 'pt_BR', 'zh_CN']);
});

test('every language has every message, with the same substitutions', () => {
  const subs = (message: string) => (message.match(/\$\d/g) ?? []).sort().join();
  for (const lang of readdirSync('static/_locales')) {
    const messages = read(lang);
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(english).sort(), lang);
    for (const [key, { message }] of Object.entries(messages)) {
      assert.ok(message.trim(), `${lang} ${key} is empty`);
      assert.equal(subs(message), subs(english[key].message), `${lang} ${key}`);
    }
  }
});

test('the manifest names only messages that exist', () => {
  const manifest = readFileSync('static/manifest.json', 'utf8');
  for (const [, key] of manifest.matchAll(/__MSG_(\w+)__/g)) assert.ok(english[key], key);
});

test('without a browser, the English words, filled in', () => {
  assert.equal(t('vaultAdded', 'Mes notes'), 'Mes notes: added.');
  assert.equal(count(1, 'wordsOne', 'wordsMany'), '1 word');
  assert.equal(count(1240, 'wordsOne', 'wordsMany'), '1,240 words');
});

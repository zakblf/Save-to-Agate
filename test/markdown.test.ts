import assert from 'node:assert/strict';
import test from 'node:test';
import { renderMarkdown, wordCount } from '../src/markdown';

// What the popup shows is built in a document of its own.
const { DOMParser } = require('linkedom');
const html = (markdown: string) => {
  const doc = new DOMParser().parseFromString('<!doctype html><html><body></body></html>', 'text/html');
  (globalThis as Record<string, unknown>).DOMParser = DOMParser;
  (globalThis as Record<string, unknown>).document = doc;
  doc.body.append(...renderMarkdown(markdown));
  return doc.body.innerHTML as string;
};

test('the text shows as the note will read it', () => {
  const out = html('## Masks\n\nCrows **remember** [faces](https://a.fr/x).\n\n| A | B |\n|---|---|\n| 1 | 2 |');
  assert.match(out, /<h2>Masks<\/h2>/);
  assert.match(out, /<strong>remember<\/strong>/);
  assert.match(out, /<a href="https:\/\/a.fr\/x">faces<\/a>/);
  assert.match(out, /<table>/);
});

test('what a page could run is taken out', () => {
  const out = html('Hi <script>alert(1)</script><img src="x" onerror="alert(2)"> <a href="javascript:alert(3)">link</a> <iframe src="https://a.fr"></iframe><span style="color:red" onclick="x()">kept</span>');
  assert.doesNotMatch(out, /script|onerror|onclick|javascript|iframe|style=/);
  assert.match(out, /kept/);
  assert.match(out, /<a>link<\/a>/);
});

test('words are counted, not signs', () => {
  assert.equal(wordCount('Les corbeaux — ils se souviennent : 3 fois.'), 7);
  assert.equal(wordCount(''), 0);
});

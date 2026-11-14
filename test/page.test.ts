// Reading pages: each fixture page gives the metadata and the Markdown
// expected. Run with UPDATE=1 to write the Markdown again after a change
// to Defuddle, then read the difference before keeping it.

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { absolute, largestSource, readPage } from '../src/page';

function page(name: string, url: string, selection = '') {
  const { document } = parseHTML(readFileSync(`test/fixtures/${name}.html`, 'utf8'));
  return readPage(document as unknown as Document, url, selection);
}

function matchesFile(markdown: string, file: string) {
  if (process.env.UPDATE) writeFileSync(file, markdown + '\n');
  assert.equal(markdown + '\n', readFileSync(file, 'utf8'));
}

test('an article gives its metadata', () => {
  const read = page('article', 'https://carnet.example/articles/corbeaux-visages');
  assert.equal(read.title, 'Pourquoi les corbeaux se souviennent des visages');
  assert.equal(read.author, 'Léa Martin');
  assert.equal(read.site, 'Carnet de terrain');
  assert.match(read.published, /^2025-03-02/);
  assert.match(read.description, /^Une expérience de dix ans/);
  assert.equal(read.image, 'https://carnet.example/images/corbeau-1200.jpg');
  assert.equal(read.selection, '');
});

test("an article's text, without the site around it", () => {
  const read = page('article', 'https://carnet.example/articles/corbeaux-visages');
  assert.doesNotMatch(read.content, /S'abonner|Lettre d'information|©/);
  assert.match(read.content, /\*\*menacés\*\*/);
  assert.match(read.content, /\| Année \| Corbeaux qui crient \|/);
  assert.match(read.content, /```python/);
  matchesFile(read.content, 'test/fixtures/article.md');
});

test('the images offered as a cover: the main one first, no pixels', () => {
  const read = page('article', 'https://carnet.example/articles/corbeaux-visages');
  assert.deepEqual(read.images, ['https://carnet.example/images/corbeau-1200.jpg']);
});

test('a selection is kept on its own, in Markdown', () => {
  const read = page('article', 'https://carnet.example/a', '<p>Un corbeau <em>n’oublie pas</em> un visage.</p>');
  assert.equal(read.selection, 'Un corbeau *n’oublie pas* un visage.');
});

test('the largest source of an image', () => {
  const { document } = parseHTML('<img src="s.jpg" srcset="a.jpg 320w, b.jpg 1024w, c.jpg 640w"><img data-src="lazy.jpg" src="placeholder.gif"><img src="only.jpg">');
  const images = [...document.querySelectorAll('img')];
  assert.equal(largestSource(images[0]), 'b.jpg');
  assert.equal(largestSource(images[1]), 'lazy.jpg');
  assert.equal(largestSource(images[2]), 'only.jpg');
});

test('links are made absolute; data and script links are dropped', () => {
  assert.equal(absolute('/img/a.png', 'https://site.fr/blog/x'), 'https://site.fr/img/a.png');
  assert.equal(absolute('//cdn.fr/a.png', 'https://site.fr/'), 'https://cdn.fr/a.png');
  assert.equal(absolute('data:image/png;base64,AAAA', 'https://site.fr/'), '');
  assert.equal(absolute('javascript:alert(1)', 'https://site.fr/'), '');
  assert.equal(absolute('', 'https://site.fr/'), '');
});

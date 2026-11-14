// A whole save in Chromium: the extension loaded, a configuration pasted
// in its settings, a test page read by the popup, the link it sends
// checked. The link goes nowhere here: Agate is not on this machine.
//
//     npm run e2e            (SHOTS=1 also saves screenshots in test/shots)
//
// Needs Playwright with its Chromium, installed for the machine.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}

execSync('node scripts/build.mjs --e2e', { stdio: 'inherit' });
const extension = path.resolve('dist-e2e');
const shots = process.env.SHOTS ? 'test/shots' : null;
if (shots) mkdirSync(shots, { recursive: true });

const article = readFileSync('test/fixtures/article.html');
const server = createServer((request, response) => {
  if (request.url?.startsWith('/articles/')) {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(article);
  } else {
    response.writeHead(404);
    response.end();
  }
}).listen(0);
const port = server.address().port;
const pageURL = `http://127.0.0.1:${port}/articles/corbeaux-visages`;

// The full Chromium, not the headless shell, which loads no extension.
const context = await playwright.chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  viewport: { width: 900, height: 900 },
  deviceScaleFactor: shots ? 2 : 1,
});

try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;

  // The configuration of the contract's example, pasted in the settings.
  const sample = readFileSync('test/sample.ts', 'utf8');
  const config = sample.slice(sample.indexOf('`') + 1, sample.lastIndexOf('`'));
  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options.html`);
  await options.fill('textarea', config);
  await options.click('text=Relier à Agate');
  await options.waitForSelector('text=Mes notes : ajouté.');
  // The settings change a field: Statut fixed at "En cours".
  const statut = options.locator('section.base', { hasText: 'Lectures' }).locator('tr', { hasText: 'Statut' }).locator('select').first();
  await statut.selectOption('fixed');
  await options.locator('section.base', { hasText: 'Lectures' }).locator('tr', { hasText: 'Statut' }).locator('select').nth(1).selectOption('En cours');
  if (shots) await options.screenshot({ path: `${shots}/settings.png`, fullPage: true });

  // The page, then the popup working on its tab.
  const article = await context.newPage();
  await article.goto(pageURL);
  const tabId = await worker.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, pageURL);
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 380, height: 760 });
  await popup.goto(`chrome-extension://${id}/popup.html?tab=${tabId}`);
  await popup.waitForSelector('#title');

  assert.equal(await popup.inputValue('#title'), 'Pourquoi les corbeaux se souviennent des visages');
  assert.equal(await popup.locator('label.field', { hasText: 'Auteur' }).locator('input').inputValue(), 'Léa Martin');
  assert.equal(await popup.locator('label.field', { hasText: 'Source' }).locator('input').inputValue(), pageURL);
  assert.equal(await popup.locator('label.field', { hasText: 'Statut' }).locator('select').inputValue(), 'En cours');
  assert.equal(await popup.locator('label.field', { hasText: 'Publié' }).locator('input').inputValue(), '2025-03-02');

  // Four stars, a genre, then save.
  await popup.locator('.stars button').nth(3).click();
  await popup.locator('.chip', { hasText: 'Tech' }).click();
  if (shots) await popup.screenshot({ path: `${shots}/popup.png`, fullPage: true });
  await popup.click('button.primary');
  const link = await popup.waitForFunction(() => window.lastLink).then((handle) => handle.jsonValue());

  assert.match(link, /^agate:\/\/save\?d=/);
  const message = JSON.parse(Buffer.from(link.slice('agate://save?d='.length), 'base64url').toString('utf8'));
  assert.equal(message.agate, 1);
  assert.equal(message.key, 'q8Zt3hV0mR7cXyL2aP5sWn9bK4fJ1uE6');
  assert.equal(message.vault, '6F1C2A4E-90B3-4D7A-8E21-3C5F0A9B7D14');
  assert.equal(message.base, 'Lectures');
  assert.equal(message.rev, '7c41e0');
  assert.deepEqual(message.fields, {
    source: pageURL,
    auteur: 'Léa Martin',
    couverture: 'https://carnet.example/images/corbeau-1200.jpg',
    statut: 'En cours',
    genres: ['Tech'],
    note: 4,
    lu: false,
    publie: '2025-03-02',
  });
  assert.match(message.content, /\| Année \| Corbeaux qui crient \|/);
  assert.equal(message.open, true);
  console.log('e2e: ok, link of', link.length, 'characters');
} finally {
  await context.close();
  server.close();
}

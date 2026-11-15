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
  // Scrollbars drawn, as on a desktop, to check the room they take.
  ignoreDefaultArgs: ['--hide-scrollbars'],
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
  // Before any configuration: Boring Mode on, as a new Agate, and the popup
  // says one thing, with the button that leads here.
  assert.equal(await options.evaluate(() => 'boring' in document.documentElement.dataset), true);
  const unlinked = await context.newPage();
  await unlinked.setViewportSize({ width: 380, height: 600 });
  await unlinked.goto(`chrome-extension://${id}/popup.html`);
  assert.equal(await unlinked.locator('.message.notice p').textContent(), 'Not linked to Agate yet.');
  assert.equal(await unlinked.locator('.message button.primary').textContent(), 'Open Settings');
  if (shots) await unlinked.screenshot({ path: `${shots}/popup-not-linked.png` });
  await unlinked.close();
  await options.fill('#agate .paste-input', config);
  await options.click('#paste');
  await options.waitForSelector('text=Mes notes: added.');
  // The look comes with the configuration: Agate's had Boring Mode off.
  assert.equal(await options.evaluate(() => 'boring' in document.documentElement.dataset), false);
  // The settings change a field: Statut fixed at "En cours".
  // The bases are closed to one row; Lectures opens to its fields.
  assert.equal(await options.locator('.base .field').count(), 0);
  await options.click('.base[data-base="Lectures"] .disclosure');
  const row = (id) => options.locator(`.base[data-base="Lectures"] [data-field="${id}"]`);
  // Each field has the popup's control: a choice in the browser's menu.
  assert.deepEqual(await row('statut').locator('option').allTextContents(), ['Empty', 'À lire', 'En cours', 'Lu']);
  assert.equal(await row('statut').locator('select').inputValue(), 'À lire');
  // What is chosen shows as in Agate: a token in the choice's color.
  const tokens = (id) => row(id).locator('.select-value .token').allTextContents();
  assert.deepEqual(await tokens('statut'), ['À lire']);
  await row('statut').locator('select').selectOption('En cours');
  assert.deepEqual(await tokens('statut'), ['En cours']);
  assert.equal(await row('statut').locator('.token.tinted').evaluate((token) => token.style.getPropertyValue('--tag')), '#F06322');
  // Several of a multiple choice in one menu, the row naming them; then none again.
  const shownGenres = () => row('genres').locator('select').evaluate((select) => select.selectedOptions[0].textContent);
  await row('genres').locator('select').selectOption('Essai');
  await row('genres').locator('select').selectOption('Tech');
  assert.equal(await shownGenres(), 'Essai, Tech');
  assert.deepEqual(await tokens('genres'), ['Essai', 'Tech']);
  assert.deepEqual(await row('genres').locator('option:not([hidden])').allTextContents(), ['Empty', '✓ Essai', 'Roman', '✓ Tech']);
  await row('genres').locator('select').selectOption('Essai');
  assert.equal(await shownGenres(), 'Tech');
  if (shots) await options.screenshot({ path: `${shots}/settings-fields.png`, fullPage: true });
  await row('genres').locator('select').selectOption({ label: 'Empty' });
  assert.equal(await shownGenres(), 'Empty');
  assert.equal(await row('genres').locator('.select-value').textContent(), 'Empty');
  // A field the page can fill: a part of the page, or a value typed beside the menu.
  assert.equal(await row('source').locator('select').inputValue(), 'url');
  assert.equal(await row('auteur').locator('select').inputValue(), 'author');
  await row('auteur').locator('select').selectOption('fixed');
  await row('auteur').locator('input.typed').fill('Léa M.');
  if (shots) await options.locator('#bases').screenshot({ path: `${shots}/settings-value.png` });
  await row('auteur').locator('select').selectOption('author');
  assert.equal(await row('auteur').locator('input.typed').count(), 0);
  if (shots) await options.screenshot({ path: `${shots}/settings.png`, fullPage: true });

  // Pasting again is one click away, and Escape closes the field.
  assert.equal(await options.locator('#agate .paste-input').count(), 0);
  await options.click('#paste-new');
  if (shots) await options.locator('#agate').screenshot({ path: `${shots}/settings-paste.png` });
  await options.press('#agate .paste-input', 'Escape');
  assert.equal(await options.locator('#agate .paste-input').count(), 0);

  // The page, then the popup working on its tab, at the popup's largest.
  const article = await context.newPage();
  await article.goto(pageURL);
  const tabId = await worker.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, pageURL);
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 380, height: 600 });
  const openPopup = async () => {
    await popup.goto(`chrome-extension://${id}/popup.html?tab=${tabId}`);
    await popup.waitForSelector('#title');
  };
  await openPopup();
  const field = (fieldID) => popup.locator(`.prop[data-field="${fieldID}"]`);

  // The scrollbar takes no more room on the right than the margin on the left.
  const margins = await popup.evaluate(() => {
    const box = document.querySelector('.props').getBoundingClientRect();
    return [box.left, document.documentElement.clientWidth - box.right];
  });
  assert.equal(margins[0], 16);
  assert.deepEqual(margins, [16, 16]);

  assert.equal(await popup.inputValue('#title'), 'Pourquoi les corbeaux se souviennent des visages');
  assert.equal(await field('auteur').locator('input').inputValue(), 'Léa Martin');
  assert.equal(await field('source').locator('input').inputValue(), pageURL);
  assert.equal(await field('statut').locator('select').inputValue(), 'En cours');
  assert.equal(await field('publie').locator('input').inputValue(), '2025-03-02');
  // An empty choice shows nothing, not a dash.
  assert.deepEqual(await field('statut').locator('option').allTextContents(), ['Empty', 'À lire', 'En cours', 'Lu']);
  // The buttons stay in sight, however long the page.
  const saveBox = await popup.locator('#save-open').boundingBox();
  assert.ok(saveBox && saveBox.y + saveBox.height <= 600, 'Save & Open is in sight');
  assert.equal(await popup.locator('#text-preview table').count(), 1);
  assert.equal(await popup.locator('#word-count, #edit-text').count(), 0);
  if (shots) await popup.screenshot({ path: `${shots}/popup.png` });

  // Four stars, a genre ticked in its menu, then the text edited.
  await field('note').locator('.stars button').nth(3).click();
  await field('genres').locator('select').selectOption('Tech');
  if (shots) await popup.screenshot({ path: `${shots}/popup-genres.png` });
  assert.equal(await field('genres').locator('.token.tinted').count(), 1);
  assert.equal(await field('statut').locator('.token').textContent(), 'En cours');
  await popup.click('#text-preview');
  const text = popup.locator('textarea#text');
  assert.match(await text.inputValue(), /\| Année \| Corbeaux qui crient \|/);
  await text.press('ControlOrMeta+End');
  await text.pressSequentially('\n\nNote ajoutée.');
  if (shots) await popup.screenshot({ path: `${shots}/popup-text.png` });
  // Escape shows the text again, edited.
  await text.press('Escape');
  assert.match(await popup.locator('#text-preview').textContent(), /Note ajoutée\./);
  // The save sends one link to the tab and closes the popup: both are caught here.
  await popup.evaluate(() => {
    window.sent = [];
    chrome.tabs.update = async (_tab, change) => { window.sent.push(change.url); };
    window.close = () => { window.closedAfterSave = true; };
  });
  await popup.click('#save-open');
  await popup.waitForFunction(() => window.closedAfterSave);
  const sent = await popup.evaluate(() => window.sent);
  assert.equal(sent.length, 1, 'one link, sent once');
  const link = sent[0];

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
  assert.match(message.content, /Note ajoutée\.$/);
  assert.equal(message.open, true);

  // The text turned off in the base: the popup shows none.
  await options.locator('.base[data-base="Lectures"] [data-field="text"] input[type="checkbox"]').uncheck();
  await openPopup();
  assert.equal(await popup.locator('.text').count(), 0);
  await options.locator('.base[data-base="Lectures"] [data-field="text"] input[type="checkbox"]').check();

  // Dark, chosen in the settings: the popup and the settings follow.
  await options.click('[data-theme-choice="dark"]');
  assert.equal(await options.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await openPopup();
  assert.equal(await popup.evaluate(() => document.documentElement.dataset.theme), 'dark');
  if (shots) {
    await popup.screenshot({ path: `${shots}/popup-dark.png` });
    await options.screenshot({ path: `${shots}/settings-dark.png`, fullPage: true });
  }

  // Another of Agate's colors, and Boring Mode: the page is plain again.
  await options.click('[data-theme-choice="light"]');
  await options.click('[data-accent="sky"]');
  await options.click('#boring');
  const look = await options.evaluate(() => ({
    accent: document.documentElement.style.getPropertyValue('--accent'),
    boring: 'boring' in document.documentElement.dataset,
    page: getComputedStyle(document.body).backgroundColor,
  }));
  assert.deepEqual(look, { accent: '#3D96FF', boring: true, page: 'rgb(255, 255, 255)' });
  await openPopup();
  if (shots) await popup.screenshot({ path: `${shots}/popup-sky-boring.png` });

  // Not opening the note by default: Save becomes the main button, on the right.
  assert.equal(await popup.locator('.bar button').last().getAttribute('id'), 'save-open');
  await options.click('#open-after-save');
  await openPopup();
  assert.equal(await popup.locator('.bar button.primary').getAttribute('id'), 'save');
  assert.equal(await popup.locator('.bar button').last().getAttribute('id'), 'save');
  if (shots) await options.screenshot({ path: `${shots}/settings-sky-boring.png`, fullPage: true });
  // A rule for the site: the popup opens on its base, whatever was used last there.
  assert.equal(await popup.locator('#base option:checked').textContent(), 'Lectures');
  assert.match(await options.locator('#sites .hint').textContent(), /^The pages of a site open on the base you give it\./);
  assert.match(await options.locator('#agate .hint').textContent(), /Copy it in Agate › Settings › Web Extension/);
  await options.click('#add-site');
  await options.locator('#sites .site-input').pressSequentially(`http://127.0.0.1:${port}/articles/`);
  await options.locator('#sites .rule select').selectOption({ label: 'Veille' });
  // Left, the site shows as it is kept.
  await options.locator('#sites .site-input').blur();
  assert.equal(await options.locator('#sites .site-input').inputValue(), `127.0.0.1:${port}/articles`);
  if (shots) await options.locator('#sites').screenshot({ path: `${shots}/settings-sites.png` });
  await openPopup();
  assert.equal(await popup.locator('#base option:checked').textContent(), 'Veille');
  // Emptied and left, the rule goes, and the site opens as before.
  await options.locator('#sites .site-input').fill('');
  await options.locator('#sites .site-input').blur();
  await options.waitForFunction(() => document.querySelectorAll('#sites .rule').length === 0);
  await openPopup();
  assert.equal(await popup.locator('#base option:checked').textContent(), 'Lectures');
  // A tab that is not a web page: one sentence, the bar kept, the full height.
  const blank = await context.newPage();
  await blank.goto('about:blank');
  const blankId = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'about:blank' }))[0]?.id);
  if (blankId !== undefined) {
    await popup.goto(`chrome-extension://${id}/popup.html?tab=${blankId}`);
    await popup.waitForSelector('.message.notice');
    assert.equal(await popup.locator('.message.notice').textContent(), 'This page can’t be saved.');
    assert.equal(await popup.locator('.top .app-name').count(), 1);
    if (shots) await popup.screenshot({ path: `${shots}/popup-cannot-save.png` });
  }
  console.log('e2e: ok, link of', link.length, 'characters');
} finally {
  await context.close();
  server.close();
}

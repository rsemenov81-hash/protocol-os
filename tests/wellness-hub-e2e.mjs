// Wellness Hub in a real browser, against a stand-in server with invented data. No credentials, no live site.
// Run: node tests/wellness-hub-e2e.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './helpers/playwright.mjs';
import { startMock } from './helpers/wellness-hub-mock.mjs';

const { chromium } = await loadPlaywright();
const out = fileURLToPath(new URL('../.playwright/wellness-hub/', import.meta.url)); await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const ROUTES = ['home', 'peds', 'stack', 'library/peptides', 'library/supplements', 'library/medications', 'library/trt', 'library/derm', 'c/trenbolone', 'c/bpc-157', 'inbox', 'access', 'guides', 'new'];
let failed = 0, passed = 0;

// Scenarios share nothing (own server, own browser profile), so four run at a time.
const queue = [];
const scenario = (name, opts, fn) => queue.push(() => run(name, opts, fn));
async function run(name, { width = 390, height = 844, ...opts }, fn) {
  const mock = await startMock(opts), ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // The live server answers a missing file with the page itself, so a lost picture has to be caught by its type.
  page.on('response', r => { if (r.url().includes('/img/') && !/^image\//.test(r.headers()['content-type'] || '')) errors.push(`missing picture ${new URL(r.url()).pathname}`); });
  const open = async (r) => { await page.goto(`${mock.url}/#/${r}`); await page.reload(); await page.waitForSelector('.main h1, .main .cattabs, .main .label, .main h2'); };
  const saved = () => mock.db.stacks.find(s => s.isCurrent).items.map(i => i.id);
  const savedIs = async (ids) => { for (let i = 0; i < 40 && saved().join() !== ids.join(); i++) await page.waitForTimeout(50); assert.deepEqual(saved(), ids); };
  try { await fn({ page, open, saved, savedIs, mock, db: mock.db }); assert.deepEqual(errors, []); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 12).join('\n     ')}`); await page.screenshot({ path: `${out}${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); }
  await ctx.close(); mock.close();
}

for (const width of [360, 390, 768, 1360]) scenario(`every page fits at ${width}px, with no status labels`, { width, stack: ['testosterone', 'nac'] }, async ({ page, open }) => {
  for (const r of ROUTES) {
    await open(r);
    const v = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, status: [...document.querySelectorAll('#app *')].map(e => e.textContent.trim()).filter(t => /^(i )?(own|owned|owning|plan|planned|planning|research|researching)( *\(?\d+\)?)?$/i.test(t)), blank: document.querySelector('.main').innerText.trim().length }));
    assert.ok(v.over <= 0, `${r} scrolls sideways by ${v.over}px`); assert.ok(v.blank > 10, `${r} is blank`);
    assert.deepEqual(v.status, [], `${r} still shows a status label`);
  }
});

scenario('every compound in the library can be added', { width: 1360 }, async ({ page, open, savedIs, mock }) => {
  const ids = [];
  for (const cat of ['peptides', 'supplements', 'medications', 'trt', 'derm']) {
    await open(`library/${cat}`);
    const cards = await page.locator('.ccard').count(), here = mock.lib.filter(x => x.category === cat).length; assert.equal(cards, here, `${cat} shows every profile`);
    for (let i = 0; i < cards; i++) { const b = page.locator('.ccard .add').nth(i); assert.equal(await b.getAttribute('aria-pressed'), 'false'); ids.push(await b.getAttribute('data-toggle')); await b.click(); assert.equal(await page.locator('.ccard .add').nth(i).getAttribute('aria-pressed'), 'true'); }
    await savedIs(ids);
  }
  await open('stack'); assert.equal(await page.locator('.rk').count(), mock.lib.length); assert.equal(await page.locator('.side button.on .badge').innerText(), String(mock.lib.length));
});

scenario('PEDs guide: add, see it on the shelf, open the stack', {}, async ({ page, open, savedIs }) => {
  await open('peds'); assert.equal(await page.locator('.rk').count(), 0);
  assert.equal(await page.locator('.tile').count(), 19); assert.equal(await page.locator('.tile .add').count(), 19);
  await page.locator('.tile .add[data-toggle="testosterone"]').click();
  assert.deepEqual(await page.locator('.rk span').allInnerTexts(), ['Testosterone']); await savedIs(['testosterone']);
  assert.match(await page.locator('#toast').innerText(), /Added Testosterone/);
  await page.locator('#toast a').click(); await page.waitForSelector('.sitem'); assert.match(page.url(), /#\/stack$/);
  assert.equal(await page.locator('.tabbar .on').innerText().then(t => t.replace(/\s+/g, ' ').trim()), 'My current stack 1');
});

scenario('doses save, removing can be undone with the dose intact', { stack: ['testosterone', 'nac', 'tadalafil'] }, async ({ page, open, savedIs, db }) => {
  await open('stack'); await page.locator('input[data-dose="nac"]').fill('600 mg'); await page.locator('input[data-dose="nac"]').blur();
  await page.locator('.x[data-toggle="nac"]').click(); await savedIs(['testosterone', 'tadalafil']); assert.equal(await page.locator('.rk').count(), 2);
  await page.locator('#toast button').click(); await savedIs(['testosterone', 'nac', 'tadalafil']);
  assert.equal(db.stacks[0].items[1].dose, '600 mg'); assert.equal(await page.locator('input[data-dose="nac"]').inputValue(), '600 mg');
});

scenario('adding one half of a "never mix" pair warns at once', { stack: ['nandrolone'] }, async ({ page, open }) => {
  await open('peds'); await page.locator('.tile .add[data-toggle="trenbolone"]').click();
  await page.waitForFunction(() => /Don’t mix/.test(document.getElementById('toast').textContent)); assert.ok(await page.locator('.mx.hit').count() >= 1, 'the never-mix card is marked');
  await page.locator('#toast a').click(); await page.waitForSelector('.alert'); assert.match(await page.locator('.alert').innerText(), /1 pair here should not be mixed/);
  await page.locator('.alert').click(); await page.waitForTimeout(100); assert.ok((await page.locator('#checks').boundingBox()).y < 844, 'the alert jumps to the checks');
});

scenario('compound page: one add button in view, and it works', { width: 1360, height: 900 }, async ({ page, open, savedIs }) => {
  await open('c/trenbolone'); assert.equal(await page.locator('.addw:visible').count(), 1); await page.locator('.addw:visible').click(); await savedIs(['trenbolone']);
  await page.setViewportSize({ width: 390, height: 844 }); assert.equal(await page.locator('.addw:visible').count(), 1); assert.equal(await page.locator('.addw:visible').getAttribute('aria-pressed'), 'true');
});

scenario('PEDs guide controls: edits, map, list, body map, keyboard', { width: 1360, height: 900, stack: ['testosterone'] }, async ({ page, open }) => {
  await open('peds');
  for (const b of await page.locator('[data-pededit]').all()) { const k = await b.getAttribute('data-pededit'); await page.locator(`[data-pededit="${k}"]`).click(); assert.equal(await page.locator('.ph-edits [aria-pressed="true"]').count(), 1); assert.ok(await page.locator('.ph-m img').count() >= 1); }
  await page.locator('[data-pedpick="oxandrolone"]').first().click(); assert.match(await page.locator('#peddetail').innerText(), /Anavar/);
  await page.locator('[data-pedview="list"]').click(); assert.ok(await page.locator('[data-pedsort]').count() > 0);
  await page.locator('[data-pedfilter]').nth(2).click(); await page.locator('[data-pedview="map"]').click();
  const n = await page.locator('.body-l [data-symptom], .body [data-symptom]').count(); assert.ok(n >= 8); await page.locator('button[data-symptom="3"]').first().click(); assert.match(await page.locator('#symdetail').innerText(), /liver/i);
  const add = page.locator('.tile .add[data-toggle="boldenone"]'); await add.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(60);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.toggle), 'boldenone', 'focus stays on the button after it redraws'); assert.equal(await add.getAttribute('aria-pressed'), 'true');
});

scenario('old status-shelf bookmarks land on the stack', { stack: ['nac'] }, async ({ page, open }) => { await open('stack'); await page.goto(page.url().replace('stack', 'shelf')); await page.waitForFunction(() => location.hash === '#/stack'); assert.equal(await page.locator('.rk').count(), 1); });

scenario('nothing the app does writes a status', { stack: ['nac'] }, async ({ page, open, db }) => { for (const r of ROUTES) await open(r); await page.waitForTimeout(100); assert.deepEqual(db.calls.filter(c => /status/i.test(c.key) || 'status' in (c.body || {})), []); });

await Promise.all([1, 2, 3, 4].map(async () => { for (let next; (next = queue.shift());) await next(); }));
await browser.close(); console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);

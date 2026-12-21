// The live street and its two short films: where the sun is, what the camera may show, how often a film
// plays, and that skipping one can never press a button hidden underneath it. No browser or live API.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { isWinter, sunAltitude, lookFor, look, OPENING, FINALE, WINDOWS } from '../scott/street.js';

const html = readFileSync(new URL('../scott/index.html', import.meta.url), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/render\(\);\s*if \(S.token\) pull\(\);\s*$/, '');
const curtain = html.match(/<script data-curtain>([\s\S]*?)<\/script>/)[1];

test('the sun over Washington is where an almanac puts it', () => {
  const near = (utc, degrees) => assert.ok(Math.abs(sunAltitude(Date.parse(utc)) - degrees) < 1, `${utc}: ${sunAltitude(Date.parse(utc))}`);
  near('2026-06-21T17:10:00Z', 74.5);  // midsummer noon: 90 − 38.9 + 23.4
  near('2026-12-21T17:06:00Z', 27.6);  // midwinter noon: 90 − 38.9 − 23.4
  near('2026-12-21T21:50:00Z', -0.8);  // sunset
  assert.ok(sunAltitude(Date.parse('2026-12-22T05:00:00Z')) < -60, 'midnight');
});

test('light changes smoothly through the day, with no jump and no missing value', () => {
  let before = lookFor(-90);
  for (let a = -90; a <= 90; a += .5) {
    const now = lookFor(a);
    for (const v of Object.values(now).flat()) assert.ok(Number.isFinite(v));
    assert.ok(Math.abs(now.exp - before.exp) < .15, `exposure jumps at ${a}`); before = now;
  }
});

test('snow only in winter', () => {
  assert.deepEqual([0, 1, 2, 5, 8, 10, 11].map(m => isWinter(new Date(2026, m, 15))), [true, true, false, false, false, false, true]);
});

test('the camera never shows past the edge of the photograph, on any screen', () => {
  for (const [w, h] of [[320, 568], [390, 844], [430, 932], [844, 390], [1280, 720], [1920, 1080], [2560, 1080]])
    for (const film of [OPENING, FINALE]) for (const [, camera] of film.keys) {
      const c = camera(w, h);
      assert.ok(c.x - w / 2 / c.s >= -.01 && c.x + w / 2 / c.s <= 1920.01, `${w}×${h} x`);
      assert.ok(c.y - h / 2 / c.s >= -.01 && c.y + h / 2 / c.s <= 1080.01, `${w}×${h} y`);
    }
  assert.ok(look(0, 0)(390, 844).x > 0);
});

test('the finale lights every window, and the still picture uses the same windows', () => {
  assert.equal(FINALE.lit(0), 0); assert.equal(FINALE.lit(FINALE.seconds), WINDOWS.length);
  const house = vm.runInNewContext(html.match(/const HOUSE_WINDOWS = (\[[\s\S]*?\n\]);/)[1]);
  assert.deepEqual(house.map(w => String(w).match(/\d+/g).map(Number)).join('|'), WINDOWS.join('|'));
});

test('the opening shot plays once a day, and never when he asked for less motion, data or a direct link', () => {
  const visit = ({ store = { scott_token: 'x' }, reduced = false, saveData = false, search = '', hash = '', gl = true } = {}) => {
    const classes = new Set(), win = { WebGL2RenderingContext: gl ? class {} : undefined };
    vm.runInNewContext(curtain, { document: { documentElement: { classList: { add: c => classes.add(c), remove: c => classes.delete(c) } } }, window: win, location: { search, hash },
      localStorage: { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = v; } }, matchMedia: () => ({ matches: reduced }), navigator: { connection: { saveData } }, setTimeout() {}, Date });
    return classes.has('curtain');
  };
  const store = { scott_token: 'x' };
  assert.equal(visit({ store }), true); assert.equal(visit({ store }), false, 'second visit the same day');
  assert.equal(visit({ store: {} }), false, 'signed out');
  for (const no of [{ reduced: true }, { saveData: true }, { search: '?tab=protocol' }, { hash: '#x' }, { gl: false }, { store: { scott_token: 'x', scott_motion_paused: '1' } }]) assert.equal(visit(no), false, JSON.stringify(no));
});

const DOSE = { id: 'c_a', name: 'Example', category: 'Injection', doseMcg: 1000, mcgPerUnit: 100, unit: 'mcg', timing: 'Morning', schedule: { days: [0, 1, 2, 3, 4, 5, 6] } };
function page({ role = 'member', store = {}, street = {} } = {}) {
  const heard = {}, played = [], elements = new Map(), classes = new Set();
  const el = () => ({ innerHTML: '', textContent: '', style: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, addEventListener() {}, setAttribute() {}, removeAttribute() {}, focus() {}, querySelector: () => el(), querySelectorAll() { return []; } });
  const get = s => { if (!elements.has(s)) elements.set(s, el()); return elements.get(s); };
  const window = { addEventListener(type, fn) { (heard[type] ??= []).push(fn); }, raiseCurtain() { classes.delete('curtain'); },
    street: { allowed: true, filming: false, FINALE: { name: 'finale' }, OPENING: { name: 'opening' }, cut() { this.cuts = (this.cuts || 0) + 1; }, async film(f) { played.push(f.name); this.onTime = f.onTime; }, ...street } };
  const ctx = vm.createContext({ document: { querySelector: get, querySelectorAll() { return []; }, addEventListener() {}, body: el(), activeElement: null, documentElement: { classList: { contains: c => classes.has(c), remove: c => classes.delete(c) } } },
    localStorage: { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = v; }, removeItem() {} }, navigator: { userAgent: 'test' }, window, location: { search: '', hash: '' }, URLSearchParams, URL, AbortController, Response,
    fetch: async () => new Response('{}'), setTimeout: fn => { fn(); return 1; }, clearTimeout() {}, setInterval() {}, requestAnimationFrame(fn) { fn(); }, console });
  vm.runInContext(source, ctx);
  ctx.dose = structuredClone(DOSE);
  vm.runInContext(`S.token='x';S.role='${role}';S.loaded=true;S.data.compounds=[dose];`, ctx);
  const run = code => vm.runInContext(code, ctx);
  const event = (extra = {}) => ({ target: {}, stopped: false, preventDefault() {}, stopPropagation() { this.stopped = true; }, ...extra });
  const fire = (type, extra) => { const e = event(extra); for (const fn of heard[type] || []) fn(e); return e.stopped; };
  return { run, played, window, classes, fire, log: () => run("S.data.logs=[{id:'l',compoundId:'c_a',datetime:nowLocal(),doseMcg:1000,units:10,by:'member'}]") };
}

test('the finale plays once a day, only when everything due today is logged, and never for Roman', () => {
  const store = {}, a = page({ store });
  a.run('finale()'); assert.deepEqual(a.played, [], 'a dose is still open');
  a.log(); a.run('finale();finale()'); assert.deepEqual(a.played, ['finale']);
  const again = page({ store }); again.log(); again.run('finale()'); assert.deepEqual(again.played, [], 'same day, app reopened');
  const admin = page({ role: 'admin' }); admin.log(); admin.run('finale()'); assert.deepEqual(admin.played, []);
  const calm = page({ street: { allowed: false } }); calm.log(); calm.run('finale()'); assert.deepEqual(calm.played, [], 'paused or reduced motion');
});

test('undo during the finale ends it, and a broken film never reaches the code that saved the dose', () => {
  const a = page(); a.log(); a.run('finale()'); a.run('S.data.logs=[]'); a.window.street.onTime(2, false); assert.equal(a.window.street.cuts, 1);
  const broken = page(); Object.defineProperty(broken.window.street, 'allowed', { get() { throw new Error('no graphics'); } }); broken.log(); broken.run('finale()');
});

test('the tap that skips a film is swallowed whole, and the next tap works', () => {
  for (const start of [a => { a.window.street.filming = true; }, a => a.classes.add('curtain')]) {
    const a = page(); start(a);
    assert.equal(a.fire('pointerdown'), true); assert.equal(a.window.street.cuts, 1);
    a.window.street.filming = false; assert.equal(a.classes.has('curtain'), false);
    assert.equal(a.fire('click'), true, 'its click lands after the film has gone');
    assert.equal(a.fire('pointerdown'), false); assert.equal(a.fire('click'), false);
  }
  const a = page(); a.window.street.filming = true;
  assert.equal(a.fire('pointerdown', { target: { closest: s => s === '#toast' } }), false, 'Undo stays usable while a film plays');
});

test('the drawn liquid ends exactly at the dose on every barrel size', () => {
  const a = page();
  for (const [units, cap] of [[10, 30], [16.7, 30], [30, 30], [42, 50], [50, 50], [80, 100]]) {
    const svg = a.run(`syringeHTML(${units}, dose)`), x = 40 + units / cap * 166;
    assert.ok(Math.abs(Number(svg.match(/<svg width="([\d.]+)"/)[1]) - x) < .06, `${units} of ${cap}`);
    assert.match(svg, new RegExp(`x="206.0"[^>]*>${cap}<`), 'the last number is the barrel size');
  }
});

test('an oil is drawn gold, a water-based mix clear', () => {
  const a = page(), fluid = name => a.run(`fluidOf({name:${JSON.stringify(name)}})`);
  for (const oil of ['Testosterone Cypionate', 'Nandrolone Decanoate', 'Masteron', 'Primobolan Enanthate', 'Deca']) assert.equal(fluid(oil), 'oil', oil);
  for (const water of ['HCG', 'BPC-157', 'Tesamorelin']) assert.equal(fluid(water), 'water', water);
  assert.equal(fluid('KLOW'), 'copper');
});

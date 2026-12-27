// Wellness Hub files that must agree with each other. The live server answers a missing file with the page itself,
// so a picture that was never made would fail silently.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { bodyMap, hasMol, heroMol, mol, pack } from '../wellness-hub/visuals.js';
import { MOLECULES } from '../wellness-hub/molecules.js';

const HUB = new URL('../wellness-hub/', import.meta.url), text = (f) => readFileSync(new URL(f, HUB), 'utf8');
const pictures = (html) => [...html.matchAll(/img\/[\w/-]+\.webp/g)].map(m => m[0]);
const allExist = (html, what) => { const files = pictures(html); assert.ok(files.length, `${what} has a picture`); for (const f of files) assert.ok(existsSync(new URL(f, HUB)), `${what} needs ${f}`); };

test('every molecule has its pictures', () => {
  for (const id of [...Object.keys(MOLECULES), 'gonadorelin', 'hcg', 'hmg']) { assert.ok(hasMol(id)); allExist(mol(id), id); }
  for (const id of ['testosterone', 'methyltestosterone', 'dht', 'boldenone', 'nandrolone']) allExist(heroMol(id), `hero ${id}`);
});

test('every pack has a picture in every colour, and an unknown one falls back', () => {
  const tones = ['test', 'dht', 'nor19', 'sarm', 'anc', 'peptides', 'supplements', 'medications', 'derm', 'ink', 'nonsense'];
  for (const kind of ['vial', 'bottle', 'jar', 'pump', 'nonsense']) for (const t of tones) allExist(pack(kind, 'nac', `var(--${t})`, 'NAC'), `${kind} ${t}`);
});

test('label text from the library cannot inject markup', () => {
  assert.ok(!/<img|<script/.test(pack('vial', '', 'var(--ink)', '<img/src=x>&<script>')));
});

test('the body map draws all eight spots and lights the chosen one', () => {
  const spots = ['chest', 'joints', 'heart', 'liver', 'artery', 'brain', 'hair', 'groin'].map((at, i) => ({ i, at, mine: i < 2 }));
  for (const { i } of spots) { const svg = bodyMap(spots, i); assert.equal(svg.match(/data-symptom=/g).length, 8); assert.equal(svg.match(/class="spot on/g).length, 1); allExist(svg, 'body map'); }
});

test('shelf pictures exist and every file asks for the same version', () => {
  allExist(text('styles.css'), 'styles.css');
  const stamps = new Set(['index.html', 'app.js', 'visuals.js'].flatMap(f => text(f).match(/\?v=\w+/g))); assert.equal(stamps.size, 1, [...stamps].join(' '));
});

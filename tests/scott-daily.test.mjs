// The daily checklist: one-tap logging, "Log all", undo, and what must never be logged without a look.
// Runs the real inline frontend against an in-memory record. No browser, credentials or live API.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../scott/index.html', import.meta.url), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/render\(\);\s*if \(S.token\) pull\(\);\s*$/, '');
const EVERY = [0, 1, 2, 3, 4, 5, 6];
const TEST = { id: 'c_test', name: 'Example oil', category: 'Injection', doseMcg: 75000, mcgPerUnit: 2500, unit: 'mg', timing: 'Morning', schedule: { days: EVERY } };
const ORAL = { id: 'c_oral', name: 'Example tablet', category: 'Oral', doseMcg: 10000, unit: 'mg', timing: 'Morning', schedule: { days: EVERY } };

function app({ compounds = [TEST, ORAL], logs = [], before } = {}) {
  const store = { logs: structuredClone(logs) }, posts = [], elements = new Map();
  const el = () => ({ innerHTML: '', textContent: '', style: {}, inert: true, disabled: false, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, addEventListener() {}, setAttribute() {}, removeAttribute() {}, focus() {}, querySelectorAll() { return []; } });
  const get = (s) => { if (!elements.has(s)) elements.set(s, el()); return elements.get(s); };
  const fetch = async (url, opt = {}) => {
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
    if (!url.endsWith('/log')) return reply({ role: 'member', compounds, logs: store.logs, labs: [], scans: [], _rev: 1 });
    const body = JSON.parse(opt.body); posts.push(body);
    const early = before?.(body, store, posts); if (early) return early;
    if (body.deleteId) store.logs = store.logs.filter(l => l.id !== body.deleteId);
    else store.logs = [{ ...body.log, by: 'member' }, ...store.logs.filter(l => l.id !== body.log.id)];
    return reply({ ok: true });
  };
  const ctx = vm.createContext({
    document: { querySelector: get, querySelectorAll() { return []; }, addEventListener() {}, body: el(), activeElement: null },
    localStorage: { getItem() { return ''; }, setItem() {}, removeItem() {} }, navigator: { userAgent: 'test' }, window: { addEventListener() {} },
    location: { search: '', hash: '' }, URLSearchParams, URL, fetch, Response, AbortController, structuredClone,
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; }, clearTimeout, setInterval() {}, requestAnimationFrame(fn) { fn(); }, console,
  });
  vm.runInContext(source, ctx);
  ctx.fixture = { compounds: structuredClone(compounds), logs: structuredClone(logs), labs: [], scans: [] };
  vm.runInContext("S.token='x';S.role='member';S.loaded=true;Object.assign(S.data,fixture);", ctx);
  const run = (code) => vm.runInContext(code, ctx);
  return { run, posts, store, get, settle: async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); }, today: run('todayKey()') };
}
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const log = (c, n, extra = {}) => ({ id: `old_${c.id}_${n}`, compoundId: c.id, datetime: `${daysAgo(n)}T08:00`, doseMcg: c.doseMcg, units: c.mcgPerUnit ? c.doseMcg / c.mcgPerUnit : null, by: 'member', ...extra });
const check = (a, c) => a.run(`doseCheck(S.data.compounds.find(c=>c.id==='${c.id}'))`);

test('one tap is offered only for a dose and draw he has logged before', () => {
  assert.equal(check(app({ logs: [log(TEST, 3)] }), TEST), '');
  assert.match(check(app(), TEST), /First time/);
  assert.match(check(app({ logs: [log(TEST, 3, { doseMcg: 50000, units: 20 })] }), TEST), /Dose changed/);
  assert.match(check(app({ logs: [log(TEST, 3, { units: 20 })] }), TEST), /Draw changed/, 'new vial strength, same dose');
  assert.match(check(app({ logs: [log(TEST, 3, { units: null })] }), TEST), /Check the draw/);
  assert.equal(check(app({ logs: [log(ORAL, 1)] }), ORAL), '', 'an oral has no draw to compare');
});

test('a first or changed dose shows no one-tap button and tapping anyway opens the sheet', async () => {
  const a = app({ logs: [log(ORAL, 1)] });
  assert.doesNotMatch(a.run("doseCardHTML(S.data.compounds[0],false)"), /data-act="quicklog"/);
  assert.match(a.run("doseCardHTML(S.data.compounds[1],false)"), /data-act="quicklog"/);
  a.run('var opened=[]; openDose=(c)=>{opened.push(c.id)}');
  await a.run('quickLog(S.data.compounds[0])');
  assert.equal(a.run('opened.join()'), 'c_test');
  assert.equal(a.posts.length, 0);
});

test('one tap records exactly the planned dose, once, even when tapped twice', async () => {
  const a = app({ logs: [log(TEST, 3), log(ORAL, 1)] });
  await Promise.all([a.run('quickLog(S.data.compounds[0])'), a.run('quickLog(S.data.compounds[0])')]);
  await a.settle();
  assert.equal(a.posts.length, 1);
  const sent = a.posts[0].log;
  assert.deepEqual([sent.id, sent.compoundId, sent.doseMcg, sent.units, sent.datetime.slice(0, 10)], [`${a.today}_c_test`, 'c_test', 75000, 30, a.today]);
});

test('a retry after a lost reply cannot record the dose twice', async () => {
  let first = true;
  const a = app({ logs: [log(TEST, 3)], before: (body, store) => {
    if (!first || !body.log) return null;
    first = false; store.logs = [{ ...body.log, by: 'member' }, ...store.logs]; throw new TypeError('connection lost');
  } });
  await a.run('quickLog(S.data.compounds[0])');
  assert.equal(a.run("!!logFor(S.data.compounds[0],todayKey())"), false, 'shown as not saved');
  await a.run('quickLog(S.data.compounds[0])'); await a.settle();
  assert.equal(a.store.logs.filter(l => l.compoundId === 'c_test' && l.datetime.startsWith(a.today)).length, 1);
});

test('no dose can be logged on a future day', async () => {
  const a = app({ logs: [log(TEST, 3), log(ORAL, 1)] });
  a.run('var opened=0; openDose=()=>{opened++}; S.viewDate=new Date(); S.viewDate.setDate(S.viewDate.getDate()+2)');
  assert.equal(a.run("readyDoses('am').length"), 0);
  await a.run('quickLog(S.data.compounds[0])');
  assert.equal(a.posts.length, 0);
  assert.doesNotMatch(a.run('protocolView()'), /data-act="(quicklog|logblock)"/);
});

test('"Log all" leaves out new, changed and already logged doses', () => {
  const NEW = { ...TEST, id: 'c_new', name: 'Brand new' };
  const a = app({ compounds: [TEST, ORAL, NEW], logs: [log(TEST, 3), log(ORAL, 0)] });
  assert.equal(a.run("readyDoses('am').map(c=>c.id).join()"), 'c_test');
});

test('undo of a new log removes it and the save check does not put it back', async () => {
  const a = app({ logs: [log(TEST, 3)] });
  await a.run('quickLog(S.data.compounds[0])');
  const undo = a.get('#tundo').onclick; undo(); await a.settle();
  assert.equal(a.store.logs.some(l => l.datetime.startsWith(a.today)), false);
  assert.equal(a.posts.filter(p => p.log).length, 1);
  assert.equal(a.posts.at(-1).deleteId, `${a.today}_c_test`);
});

test('undo of a changed dose restores the earlier record instead of deleting it', async () => {
  const was = log(TEST, 0), a = app({ logs: [was] });
  a.run(`var now={...S.data.logs[0],doseMcg:50000,units:20}, was=S.data.logs[0]`);
  await a.run('recordDoses([now])'); assert.equal(a.store.logs[0].doseMcg, 50000);
  await a.run('undoDoses([now],was)()');
  assert.equal(a.store.logs.length, 1);
  assert.equal(a.store.logs[0].doseMcg, 75000);
  assert.equal(a.posts.some(p => p.deleteId), false);
});

test('a dose the record lost after saving is posted again', async () => {
  let dropped = false;
  const a = app({ logs: [log(TEST, 3)], before: (body) => { if (dropped || !body.log) return null; dropped = true; return new Response('{"ok":true}'); } });
  await a.run('quickLog(S.data.compounds[0])'); await a.settle();
  assert.equal(a.posts.filter(p => p.log).length, 2);
  assert.equal(a.store.logs.filter(l => l.datetime.startsWith(a.today)).length, 1);
});

test('days before an item was in use never count as missed', () => {
  const a = app({ compounds: [TEST], logs: [log(TEST, 2), log(TEST, 1)] });
  const stats = (n) => a.run(`(()=>{const d=new Date();d.setDate(d.getDate()-${n});const s=dayStats(d,S.data.compounds);return s.due+':'+s.done})()`);
  assert.deepEqual([stats(5), stats(2), stats(1), stats(0)], ['0:0', '1:1', '1:1', '1:0']);
  assert.equal(a.run('streakDays(S.data.compounds)'), 2, 'today still open does not break the run');
});

test('the headline counts down and the picture carries its scale', () => {
  const a = app({ logs: [log(TEST, 3), log(ORAL, 0)] });
  assert.match(a.run('protocolView()'), /One to go/);
  assert.match(a.run('syringeHTML(16.7)'), />10<\/text>[\s\S]*>20<\/text>[\s\S]*>30<\/text>/);
});

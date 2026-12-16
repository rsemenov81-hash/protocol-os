// Tests for kris/worker.js (the kris-protocol Cloudflare Worker). Plain Node 22: `node --test tests/kris-worker.test.mjs`.
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { protocolOn, StateStore } from '../kris/worker.js';
import { fakeStateStore } from './helpers/fake-state-store.mjs';

const BASE = 'https://kris-protocol.example.workers.dev';
const APP_ORIGIN = 'https://rsemenov81-hash.github.io';

function fakeKV() {
  const store = new Map();
  return {
    store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
  };
}
let env;
beforeEach(() => { env = { KRIS_KV: fakeKV(), ADMIN_CODE: 'roman-code', MEMBER_CODE: 'kris-code' };env.STATE=fakeStateStore(StateStore,()=>env); });

async function call(path, { method = 'GET', token, body, origin } = {}) {
  const h = new Headers();
  if (token) h.set('Authorization', 'Bearer ' + token);
  if (origin) h.set('Origin', origin);
  const init = { method, headers: h };
  if (body !== undefined) { h.set('Content-Type', 'application/json'); init.body = typeof body === 'string' ? body : JSON.stringify(body); }
  const res = await worker.fetch(new Request(BASE + path, init), env);
  let j = null; try { j = await res.json(); } catch {}
  return { status: res.status, body: j, headers: res.headers };
}
const state = (token = 'kris-code') => call('/state', { token }).then(r => r.body);
const logAs = (token, log) => call('/log', { method: 'POST', token, body: { log } });

describe('auth and health', () => {
  test('health needs no code', async () => {
    const r = await call('/health');
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
  });
  test('wrong or missing code is 401 with the message the app shows', async () => {
    assert.equal((await call('/state')).status, 401);
    const r = await call('/state', { token: 'nope' });
    assert.equal(r.status, 401);
    assert.equal(r.body.error, 'Bad access code');
  });
  test('each code gets its role', async () => {
    assert.equal((await state('roman-code')).role, 'admin');
    assert.equal((await state('kris-code')).role, 'member');
  });
  test('missing secrets fail closed', async () => {
    env.MEMBER_CODE = '';
    assert.equal((await call('/state', { token: 'roman-code' })).status, 500);
  });
});

describe('Kris seed protocol', () => {
  test('an empty KV serves the five compounds at rev 1', async () => {
    const s = await state();
    assert.equal(s._rev, 1);
    assert.deepEqual(s.compounds.map(c => c.name), ['Retatrutide', 'HCG', 'KLOW', 'Nandrolone', 'Testosterone Cypionate']);
    assert.deepEqual(s.logs, []);
  });
  test('doses, days and syringe strengths', async () => {
    const by = Object.fromEntries((await state()).compounds.map(c => [c.name, c]));
    // same formula as the app's concOf(): mcg per U-100 unit
    const conc = (c) => {
      if (c.vialAmount > 0 && c.bacMl > 0) return c.unit === 'IU' ? c.vialAmount / (c.bacMl * 100) : (c.vialAmount * 1000) / (c.bacMl * 100);
      return Number(c.mcgPerUnit) || 0;
    };
    const units = (c) => Math.round((c.doseMcg / conc(c)) * 10) / 10;

    const reta = by.Retatrutide;
    assert.deepEqual(reta.schedule.days, [6]);
    assert.equal(reta.doseMcg, 2000);
    assert.equal(conc(reta), 50);
    assert.equal(reta.doseMcg / conc(reta), 40); // 40 units = 0.4 mL

    assert.equal(by.HCG.unit, 'IU');
    assert.equal(by.HCG.doseMcg, 250);
    assert.deepEqual(by.HCG.schedule.days, [2, 6]);
    assert.equal(conc(by.HCG), 50); // 10,000 IU in 2 mL
    assert.equal(units(by.HCG), 5);

    const klow = by.KLOW;
    assert.deepEqual(klow.schedule.days, [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(klow.doseMcg, 2400); // same as Trey
    assert.equal(units(klow), 9); // 9 units from the 80 mg / 3 mL cartridge
    assert.equal(klow.ingredients.reduce((a, i) => a + i.mg, 0), 80);

    assert.equal(by.Nandrolone.doseMcg, 100000);
    assert.deepEqual(by.Nandrolone.schedule.days, [6]);
    assert.equal(units(by.Nandrolone), 33.3); // 300 mg/mL

    const test = by['Testosterone Cypionate'];
    assert.deepEqual(test.schedule.days, [2, 6]);
    assert.equal(conc(test), 2500); // 250 mg/mL
    assert.equal(units(test), 30); // 0.3 mL = 75 mg
  });
});

describe('admin writes', () => {
  test('Roman saves with the current rev; a stale rev is 409', async () => {
    const s = await state('roman-code');
    const next = s.compounds.map(c => c.id === 'c_klow' ? { ...c, doseMcg: 2400 } : c);
    const ok = await call('/admin', { method: 'POST', token: 'roman-code', body: { baseRev: s._rev, compounds: next } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body._rev, 2);
    const stale = await call('/admin', { method: 'POST', token: 'roman-code', body: { baseRev: s._rev, labs: [] } });
    assert.equal(stale.status, 409);
    const after = await state();
    assert.equal(after.compounds.find(c => c.id === 'c_klow').doseMcg, 2400);
  });
  test('Kris cannot change the protocol', async () => {
    const r = await call('/admin', { method: 'POST', token: 'kris-code', body: { baseRev: 1, compounds: [] } });
    assert.equal(r.status, 403);
    assert.equal((await state()).compounds.length, 5);
  });
  test('malformed lists are refused', async () => {
    const r = await call('/admin', { method: 'POST', token: 'roman-code', body: { baseRev: 1, compounds: [{ name: 'no id' }] } });
    assert.equal(r.status, 400);
  });
});

describe('dose logs', () => {
  const reta = { id: 'l1', compoundId: 'c_reta', datetime: '2026-10-03T08:00', doseMcg: 2000, units: 40 };

  test('Kris logs a dose and it is stamped as his', async () => {
    const r = await logAs('kris-code', reta);
    assert.equal(r.status, 200);
    const s = await state();
    assert.equal(s.logs.length, 1);
    assert.equal(s.logs[0].by, 'member');
    assert.equal(s.logs[0].units, 40);
  });
  test('re-posting the same id updates instead of duplicating', async () => {
    await logAs('kris-code', reta);
    await logAs('kris-code', { ...reta, doseMcg: 1500, units: 30 });
    const s = await state();
    assert.equal(s.logs.length, 1);
    assert.equal(s.logs[0].doseMcg, 1500);
  });
  test('the dose gate refuses 5x or more, server side', async () => {
    const r = await logAs('kris-code', { ...reta, doseMcg: 10000 });
    assert.equal(r.status, 422);
    assert.match(r.body.error, /dose gate/);
    assert.equal((await logAs('kris-code', { ...reta, doseMcg: 9999 })).status, 200);
  });
  test('bad input is refused', async () => {
    assert.equal((await logAs('kris-code', { ...reta, compoundId: 'nope' })).status, 400);
    assert.equal((await logAs('kris-code', { ...reta, doseMcg: 0 })).status, 400);
    assert.equal((await logAs('kris-code', { ...reta, datetime: 'yesterday' })).status, 400);
    assert.equal((await call('/log', { method: 'POST', token: 'kris-code', body: 'not json' })).status, 400);
  });
  test('Kris cannot change or remove a dose Roman logged; Roman can remove any', async () => {
    await logAs('roman-code', reta);
    assert.equal((await logAs('kris-code', { ...reta, doseMcg: 1000 })).status, 403);
    assert.equal((await call('/log', { method: 'POST', token: 'kris-code', body: { deleteId: 'l1' } })).status, 403);
    await logAs('kris-code', { ...reta, id: 'l2', compoundId: 'c_hcg', doseMcg: 250, units: null });
    const del = await call('/log', { method: 'POST', token: 'roman-code', body: { deleteId: 'l2' } });
    assert.equal(del.body.removed, true);
    assert.deepEqual((await state()).logs.map(l => l.id), ['l1']);
  });
  test('logging does not bump the rev, so it never blocks an admin save', async () => {
    await logAs('kris-code', reta);
    assert.equal((await state()).logs.length, 1);
    const r = await call('/admin', { method: 'POST', token: 'roman-code', body: { baseRev: 1, labs: [] } });
    assert.equal(r.status, 200);
    assert.equal((await state()).logs.length, 1);
  });
});

describe('CORS', () => {
  test('the GitHub Pages origin is echoed, others are not', async () => {
    const ok = await call('/state', { token: 'kris-code', origin: APP_ORIGIN });
    assert.equal(ok.headers.get('Access-Control-Allow-Origin'), APP_ORIGIN);
    const bad = await call('/state', { token: 'kris-code', origin: 'https://evil.example' });
    assert.equal(bad.headers.get('Access-Control-Allow-Origin'), null);
  });
  test('preflight allows the Authorization header', async () => {
    const r = await worker.fetch(new Request(BASE + '/log', { method: 'OPTIONS', headers: { Origin: APP_ORIGIN } }), env);
    assert.equal(r.status, 204);
    assert.match(r.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  });
});

describe('date-effective protocol changes and IU precision', () => {
  const earlier = { id: 'fixture', name: 'Earlier item', unit: 'mcg', doseMcg: 4000, active: true, schedule: { days: [1, 5] } };
  const changed = { ...earlier, doseMcg: 1000, schedule: { days: [1, 3, 5] }, scheduleHistory: [{ through: '2026-11-22', protocol: earlier }] };
  const retired = { ...earlier, id: 'retired', active: false, endDate: '2026-11-22', scheduleHistory: [{ through: '2026-11-22', protocol: { ...earlier, id: 'retired' } }] };
  const iu = { id: 'iu-fixture', name: 'IU fixture', unit: 'IU', doseMcg: 2, mcgPerUnit: 0.1, active: true, startDate: '2026-11-23', schedule: { days: [1, 2, 3, 4, 5] } };
  async function seed() {
    const s = { _rev: 3, compounds: [changed, retired, iu], logs: [], labs: [], scans: [] };
    await env.KRIS_KV.put('state', JSON.stringify(s));
  }
  test('history restores prior weekdays, dose and active state at inclusive date boundaries', () => {
    assert.equal(protocolOn(changed, '2026-11-22').doseMcg, 4000);
    assert.deepEqual(protocolOn(changed, '2026-11-22').schedule.days, [1, 5]);
    assert.equal(protocolOn(changed, '2026-11-23').doseMcg, 1000);
    assert.equal(protocolOn(retired, '2026-11-22').active, true);
    assert.equal(protocolOn(retired, '2026-11-23').active, false);
    assert.equal(protocolOn(iu, '2026-11-22').active, false);
    assert.equal(protocolOn(iu, '2026-11-23').active, true);
    assert.equal(changed.doseMcg, 1000, 'date lookup must not mutate stored state');
  });
  test('historical logging uses its historical gate and keeps old logs after current changes', async () => {
    await seed();
    const historic = await logAs('roman-code', { id: 'old', compoundId: 'fixture', datetime: '2026-11-20T09:00', doseMcg: 6000 });
    assert.equal(historic.status, 200, '1.5x old dose is not evaluated as 6x new dose');
    const current = await logAs('roman-code', { id: 'current', compoundId: 'fixture', datetime: '2026-11-23T09:00', doseMcg: 6000 });
    assert.equal(current.status, 422, 'current 5x gate remains enforced');
    assert.equal((await state()).logs[0].doseMcg, 6000);
  });
  test('logs outside explicit start and end dates are rejected without altering history', async () => {
    await seed();
    assert.equal((await logAs('roman-code', { compoundId: 'iu-fixture', datetime: '2026-11-22T21:00', doseMcg: 2, units: 20 })).status, 400);
    assert.equal((await logAs('roman-code', { compoundId: 'retired', datetime: '2026-11-23T08:00', doseMcg: 4000 })).status, 400);
    assert.deepEqual((await state()).logs, []);
    assert.equal((await logAs('roman-code', { compoundId: 'retired', datetime: '2026-11-20T08:00', doseMcg: 4000 })).status, 200);
  });
  test('IU values and fractional adjustments retain IU rather than rounding or converting to mass', async () => {
    await seed();
    const full = await logAs('kris-code', { id: 'iu-full', compoundId: 'iu-fixture', datetime: '2026-11-23T21:00', doseMcg: 2, units: 20 });
    assert.equal(full.status, 200);
    assert.equal(full.body.log.doseMcg, 2);
    assert.equal(full.body.log.units, 20);
    const fraction = await logAs('kris-code', { id: 'iu-fraction', compoundId: 'iu-fixture', datetime: '2026-11-24T21:00', doseMcg: 2.05, units: 20.5 });
    assert.equal(fraction.status, 200);
    assert.equal(fraction.body.log.doseMcg, 2.05);
    assert.equal(fraction.body.log.units, 20.5);
    assert.equal((await state()).compounds.find(c => c.id === 'iu-fixture').unit, 'IU');
    assert.equal((await logAs('kris-code', { compoundId: 'iu-fixture', datetime: '2026-11-25T21:00', doseMcg: 10, units: 100 })).status, 422, '5x IU gate remains enforced');
  });
});

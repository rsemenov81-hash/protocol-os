// The Scott / Rob / Sean / Trey / Jamal / Kris workers keep the record in one Durable Object (StateStore), not read from KV.
// Regression for 2026-12-15: KV served the previous record for ~60 s after a save, so the app showed the
// old schedule after "Saved", a retry hit 409, and a dose logged in that window wrote the old record back.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { fakeStateStore } from './helpers/fake-state-store.mjs';

function fakeKV() {
  const store = new Map();
  return { store, async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, String(v)); }, async delete(k) { store.delete(k); } };
}
const WEEKLY = { id: 'c_weekly', name: 'Weekly fixture', doseMcg: 1000, mcgPerUnit: 50, timing: 'Morning', schedule: { days: [2] } };
const DAILY = { id: 'c_daily', name: 'Daily fixture', doseMcg: 300, mcgPerUnit: 30, timing: 'Evening', schedule: { days: [0, 1, 2, 3, 4, 5, 6] } };
const OLD = { _rev: 5, compounds: [WEEKLY, DAILY], logs: [{ id: 'l1', compoundId: 'c_daily', datetime: '2026-01-04T20:00', doseMcg: 300, units: 10, by: 'member' }], labs: [], scans: [] };

// [client, KV binding, record key, access-code secret names, does every saved change bump _rev?]
const CLIENTS = [
  ['scott', 'SCOTT_KV', 'state', ['ADMIN_CODE', 'MEMBER_CODE'], false],
  ['rob', 'ROB_KV', 'state', ['ADMIN_CODE', 'MEMBER_CODE'], false],
  ['sean', 'SEAN_KV', 'state', ['ADMIN_CODE', 'MEMBER_CODE'], false],
  ['kris', 'KRIS_KV', 'state', ['ADMIN_CODE', 'MEMBER_CODE'], false],
  ['trey', 'TREY_KV', 'trey:state', ['ADMIN_TOKEN', 'MEMBER_TOKEN'], true],
  ['jamal', 'JAMAL_KV', 'jamal:state', ['ADMIN_TOKEN', 'MEMBER_TOKEN'], true],
];
for (const [client, KV, KEY, [ADMIN, MEMBER], logsBumpRev] of CLIENTS) {
  describe(`${client}: one consistent record`, async () => {
    const mod = await import(`../${client}/worker.js`);
    const worker = mod.default;
    const setup = () => {
      const env = { [KV]: fakeKV(), [ADMIN]: 'roman-code', [MEMBER]: 'member-code' };
      env.STATE = fakeStateStore(mod.StateStore, () => env);
      env[KV].store.set(KEY, JSON.stringify(OLD));
      const call = async (path, token, body) => {
        const h = { Authorization: 'Bearer ' + token };
        const init = body === undefined ? { headers: h } : { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
        const r = await worker.fetch(new Request('https://w.test' + path, init), env);
        return { status: r.status, body: await r.json() };
      };
      return { env, call, state: () => call('/state', 'roman-code').then(r => r.body) };
    };
    const moved = (s) => s.compounds.map(c => c.id === 'c_weekly' ? { ...c, schedule: { days: [4] } } : c);
    const dose = { log: { id: 'l2', compoundId: 'c_daily', datetime: '2026-01-05T20:00', doseMcg: 300, units: 10 } };

    test('adopts the record from KV on first use, then reads its own latest save at once', async () => {
      const { call, state } = setup();
      const s = await state();
      assert.equal(s._rev, 5); assert.equal(s.logs.length, 1);
      assert.equal((await call('/admin', 'roman-code', { baseRev: 5, compounds: moved(s) })).status, 200);
      const after = await state();
      assert.equal(after._rev, 6);
      assert.deepEqual(after.compounds.find(c => c.id === 'c_weekly').schedule.days, [4]);
    });

    test('a dose logged while KV still holds the old record does not undo the save', async () => {
      const { env, call, state } = setup();
      const s = await state();
      assert.equal((await call('/admin', 'roman-code', { baseRev: 5, compounds: moved(s) })).status, 200);
      env[KV].store.set(KEY, JSON.stringify(OLD)); // the stale copy an edge location could still serve
      assert.equal((await call('/log', 'member-code', dose)).status, 200);
      const after = await state();
      assert.equal(after._rev, logsBumpRev ? 7 : 6);
      assert.deepEqual(after.compounds.find(c => c.id === 'c_weekly').schedule.days, [4], 'the edit survives');
      assert.deepEqual(after.logs.map(l => l.id).sort(), ['l1', 'l2'], 'both logs kept');
    });

    test('an edit and a dose sent at the same moment both land', async () => {
      const { call, state } = setup();
      const s = await state();
      const [a, b] = await Promise.all([call('/admin', 'roman-code', { baseRev: 5, compounds: moved(s) }), call('/log', 'member-code', dose)]);
      assert.equal(a.status, 200); assert.equal(b.status, 200);
      const after = await state();
      assert.deepEqual(after.compounds.find(c => c.id === 'c_weekly').schedule.days, [4]);
      assert.equal(after.logs.length, 2);
    });

    test('a refused change leaves the record untouched; the KV copy follows every change', async () => {
      const { env, call, state } = setup();
      const s = await state();
      assert.equal((await call('/admin', 'roman-code', { baseRev: 5, compounds: moved(s), labs: 'not a list' })).status, 400);
      const same = await state();
      assert.equal(same._rev, 5);
      assert.deepEqual(same.compounds.find(c => c.id === 'c_weekly').schedule.days, [2], 'no half-applied edit');
      assert.equal((await call('/log', 'member-code', dose)).status, 200);
      const copy = JSON.parse(env[KV].store.get(KEY));
      assert.equal(copy.logs.length, 2);
    });

    test('the store itself refuses a protocol change that is not from Roman', async () => {
      const { env, state } = setup();
      await state();
      const r = await env.STATE.get(env.STATE.idFromName('record')).fetch('https://state.internal/admin', { method: 'POST', body: JSON.stringify({ op: 'admin', role: 'member', body: { baseRev: 5, compounds: [] } }) });
      assert.equal((await r.json()).status, 403);
      assert.equal((await state()).compounds.length, 2);
    });

    test('without the STATE binding the worker says so instead of falling back to KV', async () => {
      const { env, call } = setup();
      delete env.STATE;
      const r = await call('/state', 'roman-code');
      assert.equal(r.status, 500); assert.match(r.body.error, /STATE/);
    });
  });
}

// Schedule-engine unit tests. The engine is extracted from src/app/main.jsx at test time (see
// tests/helpers/engine.mjs), so these run against whatever is in the source right now, no build needed.
//
// One `test()` per assertion, named as in the original harness: the summary should read `# tests 65`.
// TODAY is pinned, every date below is explicit, and nothing here depends on the wall clock.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadEngine } from './helpers/engine.mjs';

const m = loadEngine();
const TODAY = '2026-10-02';
const eq = (actual, expected, name) => test(name, () => assert.deepEqual(actual, expected));

// Shared fixtures (built once; every function under test is pure).
const eod = { schedule: { every: 2, anchor: '2026-10-02', days: [0, 1, 2, 3, 4, 5, 6] } };
const base = { id: 't', profile: 'Roman', schedule: { days: [2, 4, 6], timeOfDay: 'morning' }, doseMcg: 20000, doseUnit: null, doseValue: null, startDate: '2026-05-29', active: true };
// Dated revision in the past: daily 20 mg from Aug 22.
const rev = m.applyRevision(base, '2026-08-22', { schedule: { days: [0, 1, 2, 3, 4, 5, 6], timeOfDay: 'morning' }, doseMcg: 20000, doseUnit: 'mg', doseValue: 20 }, TODAY);
// Dated revision in the future: MWF evenings 25 mg from Oct 6.
const fut = m.applyRevision(base, '2026-10-06', { schedule: { days: [1, 3, 5], timeOfDay: 'evening' }, doseMcg: 25000, doseUnit: 'mg', doseValue: 25 }, TODAY);

describe('date keys', () => {
  eq(m.dkAdd('2026-08-31', 1), '2026-09-01', 'dkAdd month roll');
  eq(m.dkAdd('2026-03-08', 1), '2026-03-09', 'dkAdd across DST');
  eq(m.dkDiff('2026-09-28', '2026-08-22'), 37, 'dkDiff');
  eq(m.dkDow('2026-10-02'), 5, 'dow Fri');
});

describe('schedules: due, labels, frequency, normalization', () => {
  eq([m.dueOn(eod, '2026-10-02'), m.dueOn(eod, '2026-10-03'), m.dueOn(eod, '2026-10-04'), m.dueOn(eod, '2026-09-30'), m.dueOn(eod, '2026-09-29')], [true, false, true, true, false], 'EOD due pattern incl. before anchor');
  eq(m.dueOn({ schedule: { every: 3, anchor: '2026-10-01' } }, '2026-10-07'), true, 'q3d');
  eq(m.schedLabel(eod.schedule), 'Every other day', 'label eod');
  eq(m.schedLabel(eod.schedule, true), 'EOD', 'label eod short');
  eq(m.schedLabel({ days: [1, 2, 3, 4, 5] }), 'Weekdays', 'label wkdys');
  eq(m.schedLabel({ days: [2, 4, 6] }, true), 'TTS', 'label letters');
  eq(m.freqPerWeek(eod.schedule), 3.5, 'freq eod');
  eq(m.freqPerWeek({ days: [] }), null, 'freq prn');
  eq(m.isPrnSched({ days: [] }), true, 'prn');
  eq(m.isPrnSched({ days: [], every: 2 }), false, 'interval not prn');
  eq(m.normSched({ days: [3, 1], every: '2', anchor: '2026-10-05' }).every, 2, 'normSched coerces every');
  eq(m.normSched({ days: [3, 1] }).days, [1, 3], 'normSched sorts days');
});

describe('timeline: dated revisions', () => {
  eq(rev.timeline.length, 2, 'revision creates baseline + entry');
  eq(rev.timeline[0].from, null, 'baseline first');
  eq(rev.timeline[0].schedule.days, [2, 4, 6], 'baseline snapshot');
  eq(rev.schedule.days, [0, 1, 2, 3, 4, 5, 6], 'materialized base = today effective');
  eq(rev.doseUnit, 'mg', 'materialized unit');
  eq(m.protoAt(rev, '2026-08-21').schedule.days, [2, 4, 6], 'before effective -> baseline');
  eq(m.protoAt(rev, '2026-08-22').schedule.days, [0, 1, 2, 3, 4, 5, 6], 'on effective date -> new');
  eq(m.dueOn(m.protoAt(rev, '2026-08-21'), '2026-08-21'), false, 'Fri Aug 21 not due on Tue/Thu/Sat');
  eq(m.dueOn(m.protoAt(rev, '2026-08-22'), '2026-08-22'), true, 'Sat Aug 22 due (daily)');

  // future revision: base stays old until the day comes
  eq(fut.schedule.days, [2, 4, 6], 'future revision does not change base today');
  eq(m.nextRevision(fut, TODAY).from, '2026-10-06', 'nextRevision');
  eq(m.materializeProto(fut, '2026-10-06').schedule.days, [1, 3, 5], 'materialize on the day flips base');
  eq(m.materializeProto(fut, '2026-10-06').doseMcg, 25000, 'materialize dose');
  eq(m.materializeProto(fut, TODAY) === fut, true, 'materialize is identity when nothing changes');

  // replace an entry on the same date, keep others
  const two = m.applyRevision(fut, '2026-10-06', { schedule: { days: [0], timeOfDay: 'morning' }, doseMcg: 1000, doseUnit: null, doseValue: null }, TODAY);
  eq(two.timeline.length, 2, 'same-date revision replaces');
  eq(m.removeRevision(two, two.timeline[1].id, TODAY).timeline, undefined, 'removing last dated entry drops timeline');
  eq(m.removeRevision(two, two.timeline[1].id, TODAY).schedule.days, [2, 4, 6], '…and restores baseline fields');
});

describe('interval schedules mirror legacy days', () => {
  // legacy days mirror the next 7 days from today (Fri Oct 2 anchor -> Fri,Sun,Tue,Thu)
  const eodP = { id: 'e', schedule: { every: 2, anchor: '2026-10-02', days: [0, 1, 2, 3, 4, 5, 6], timeOfDay: 'morning' }, doseMcg: 100000 };
  const eodM = m.materializeProto(eodP, TODAY);
  eq(eodM.schedule.days, [0, 2, 4, 5], 'EOD mirrors due weekdays of today..+6 into legacy days');
  eq(m.materializeProto(eodM, TODAY) === eodM, true, 'EOD materialize stable');
  eq(m.materializeProto(eodM, '2026-10-03').schedule.days, [0, 2, 4], '…and shifts with the window (Sat Oct 3..Fri Oct 9 holds Sun/Tue/Thu)');
});

describe('range, finish and resume', () => {
  const fin = m.finishProto(fut, '2026-09-30', TODAY);
  eq(fin.endDate, '2026-09-30', 'finish sets endDate');
  eq(fin.active, false, 'finished in the past -> inactive for legacy readers');
  eq(fin.timeline, undefined, 'future revision after end dropped (and timeline collapsed)');
  eq([m.activeOn(fin, '2026-09-30'), m.activeOn(fin, '2026-10-01'), m.activeOn(fin, '2026-05-28'), m.activeOn(fin, '2026-06-01')], [true, false, false, true], 'activeOn range');
  eq(m.activeOn({ active: false }, '2026-10-01'), false, 'archived without endDate hidden');
  const res = m.resumeProto(fin, TODAY);
  eq([res.endDate, res.active], [undefined, true], 'resume');
  const finToday = m.finishProto(base, TODAY, TODAY);
  eq(finToday.active, true, 'finish today keeps active until tomorrow');
  eq(m.materializeProto(finToday, '2026-10-03').active, false, '…flips next day');
});

describe('back-dated entries', () => {
  const logs0 = [
    { id: 'x', protocolId: 't', datetime: '2026-08-25T07:00', doseMcg: 20000 },
    { id: 's', protocolId: 't', datetime: '2026-08-27T08:00', doseMcg: 0, skipped: true },
  ];
  const bf = m.buildBackfillLogs(rev, '2026-08-22', '2026-08-28', { idPrefix: 'bf_', doseMcg: 20000, doseUnit: 'mg', mcgPerMl: 200000, time: '07:00' }, logs0);
  eq(bf.map((l) => l.datetime.slice(0, 10)), ['2026-08-22', '2026-08-23', '2026-08-24', '2026-08-26', '2026-08-28'], 'backfill skips logged + skipped days');
  eq([bf[0].id, bf[0].doseMl, bf[0].doseUnit, bf[0].doseValue, bf[0].backfilled], ['bf_2026-08-22', 0.1, 'mg', 20, true], 'backfill log shape');
  const bfSched = m.buildBackfillLogs(base, '2026-08-17', '2026-08-23', { idPrefix: 'q_' }, []);
  eq(bfSched.map((l) => l.datetime.slice(0, 10)), ['2026-08-18', '2026-08-20', '2026-08-22'], 'onlyScheduled respects Tue/Thu/Sat');
  eq(m.buildBackfillLogs(base, '2026-08-17', '2026-08-19', { onlyScheduled: false }, []).length, 3, 'every-day mode');
});

describe('migration m1 (Roman: daily testosterone + Anavar cycle) against a live-shaped blob', () => {
  const live = {
    protocols: [
      { id: 'p_live_t', profile: 'Roman', peptideId: 'testosterone', peptideName: 'Testosterone Cyp (20mg / 10u)', doseMcg: 20000, schedule: { days: [2, 4, 6], timeOfDay: 'morning' }, cycleDays: 365, startDate: '2026-05-29', active: true },
      { id: 'other', profile: 'Roman', peptideId: 'hcg', peptideName: 'HCG', doseMcg: 500, schedule: { days: [2, 6], timeOfDay: 'morning' }, active: true },
    ],
    logs: [
      { id: 'l1', protocolId: 'p_live_t', peptideId: 'testosterone', peptide: 'Testosterone Cyp (20mg / 10u)', profile: 'Roman', datetime: '2026-10-01T07:06', doseMcg: 20000, doseMl: 0.1 },
      { id: 'l2', protocolId: 'p_live_t', peptideId: 'testosterone', profile: 'Roman', datetime: '2026-09-24T07:00', doseMcg: 20000 },
    ],
    vials: [{ id: 'v1', peptideId: 'testosterone', active: true, mcgPerMl: 200000 }],
    meta: {},
  };
  const r1 = m.runMigrations(live, 'Roman', TODAY);
  eq(r1.changed, true, 'm1 ran');
  eq(r1.meta.migrations.includes('m1_roman_test_daily_anavar_2026-10'), true, 'marker written');
  const t = r1.protocols.find((p) => p.id === 'p_live_t');
  eq(t.timeline.length, 2, 'testosterone timeline');
  eq(t.timeline[1].from, '2026-08-22', 'daily from Aug 22');
  const tm = m.materializeProto(t, TODAY);
  eq([tm.schedule.days, tm.doseUnit, tm.doseValue], [[0, 1, 2, 3, 4, 5, 6], 'mg', 20], 'materialized daily 20 mg');
  const tLogs = r1.logs.filter((l) => l.protocolId === 'p_live_t');
  const days = m.dkDiff('2026-10-01', '2026-08-22') + 1;
  eq(tLogs.length, days, 'testosterone has one entry per day Aug 22..Oct 1 (today untouched)');
  eq(tLogs.filter((l) => l.backfilled).length, days - 2, '…of which all but the 2 real ones are back-filled');
  eq(tLogs.find((l) => l.id === 'bf_m1_test_2026-08-22').vialId, 'v1', 'backfill uses the live vial');
  eq(r1.logs.some((l) => l.datetime.startsWith('2026-10-02') && l.protocolId === 'p_live_t'), false, 'today not auto-logged');
  const an = r1.protocols.find((p) => p.id === 'p_m1_anavar');
  eq([an.active, an.endDate, an.startDate, an.route], [false, '2026-09-28', '2026-08-22', 'oral'], 'anavar protocol');
  eq(r1.logs.filter((l) => l.protocolId === 'p_m1_anavar').length, 38, '38 anavar days');
  eq(m.activeOn(an, '2026-09-10'), true, 'anavar visible in range');
  eq(m.activeOn(an, '2026-09-29'), false, 'anavar hidden after end');
  const r2 = m.runMigrations({ ...r1, vials: live.vials }, 'Roman', TODAY);
  eq(r2.changed, false, 'second run is a no-op (marker)');
  const r3 = m.runMigrations({ ...r1, vials: live.vials, meta: {} }, 'Roman', TODAY);
  eq(r3.logs.length, r1.logs.length, 're-run without marker adds nothing (deterministic ids)');
  eq(r3.protocols.find((p) => p.id === 'p_live_t').timeline.length, 2, 're-run does not duplicate timeline entry');
  eq(m.runMigrations(live, 'Scott', TODAY).changed, false, 'does not run for other profiles');
  const fresh = { protocols: [], logs: [], meta: {} };
  eq(m.runMigrations(fresh, 'Roman', TODAY).changed, false, 'empty install stays empty');
  const recent = { ...fresh, protocols: [{ ...live.protocols[0], startDate: '2026-10-14' }], logs: [{ ...live.logs[0], datetime: '2026-10-14T07:00' }] };
  const recentResult = m.runMigrations(recent, 'Roman', '2026-10-14');
  eq(recentResult.changed, false, 'first new regimen cannot trigger historical backfill after reload');
  eq(recentResult.logs.length, 1, 'new regimen keeps only its actual log');
  eq(m.runMigrations({ ...fresh, logs: [{ ...live.logs[0], profile: 'Scott' }] }, 'Roman', TODAY).changed, false, 'another profile history cannot seed Roman');
});

describe('migration m2 (Roman: HGH since Jun 1 + Tren Ace 10 -> 15 mg)', () => {
  const T2 = '2026-11-21';
  const live = {
    protocols: [{ id: 'p_live_t', profile: 'Roman', peptideId: 'testosterone', peptideName: 'Testosterone Cyp (20mg / 10u)', doseMcg: 40000, doseUnit: 'mg', schedule: { days: [1, 3, 5], timeOfDay: 'morning' }, startDate: '2026-05-29', active: true }],
    logs: [], vials: [], meta: { migrations: ['m1_roman_test_daily_anavar_2026-10'] },
  };
  const r1 = m.runMigrations(live, 'Roman', T2);
  eq(r1.meta.migrations.includes('m2_roman_hgh_tren_2026-11'), true, 'm2 marker written');
  const h = r1.protocols.find((p) => p.id === 'p_m2_hgh');
  eq([h.active, h.doseUnit, h.doseValue, h.startDate, h.schedule.days.length, h.needsReview], [true, 'IU', 2, '2026-06-01', 7, true], 'HGH protocol');
  const hLogs = r1.logs.filter((l) => l.protocolId === 'p_m2_hgh');
  eq(hLogs.length, m.dkDiff('2026-11-20', '2026-06-01') + 1, 'HGH back-filled every day Jun 1..Nov 20');
  eq([hLogs[0].doseUnit, hLogs[0].doseValue, hLogs[0].needsReview], ['IU', 2, true], 'HGH log shape');
  const tr = r1.protocols.find((p) => p.id === 'p_m2_tren');
  eq(m.materializeProto(tr, T2).doseValue, 15, 'Tren 15 mg from today');
  eq(m.protoAt(tr, '2026-11-10').doseValue, 10, 'Tren 10 mg before today');
  const trLogs = r1.logs.filter((l) => l.protocolId === 'p_m2_tren');
  eq(trLogs.length, 18, 'Tren back-filled Nov 3..Nov 20');
  eq(trLogs.every((l) => l.doseValue === 10 && l.doseUnit === 'mg'), true, 'all back-filled Tren entries are 10 mg');
  eq(r1.logs.some((l) => l.datetime.startsWith(T2)), false, 'today not auto-logged');
  const r3 = m.runMigrations({ ...r1, meta: { migrations: ['m1_roman_test_daily_anavar_2026-10'] } }, 'Roman', T2);
  eq(r3.logs.length, r1.logs.length, 're-run adds nothing');
  eq(m.runMigrations(live, 'Scott', T2).changed, false, 'Roman only');
  const recent = { protocols: [{ ...live.protocols[0], startDate: '2026-11-01' }], logs: [], meta: {} };
  eq(m.runMigrations(recent, 'Roman', T2).changed, false, 'a newer install never gets this history');
});

describe('migration m3 (Roman: Test Prop, Masteron, Tren Ace 5 mg, Clenbuterol)', () => {
  const T3 = '2026-12-05';
  const done = ['m1_roman_test_daily_anavar_2026-10', 'm2_roman_hgh_tren_2026-11', 'm5_roman_slu332_bam15_2026-12'];
  const live = {
    protocols: [
      { id: 'p_t', profile: 'Roman', peptideId: 'testosterone', peptideName: 'Testosterone', doseMcg: 50000, doseUnit: 'mg', doseValue: 50, schedule: { days: [1, 3, 5], timeOfDay: 'morning' }, startDate: '2026-05-29', active: true },
      { id: 'p_m2_tren', profile: 'Roman', peptideId: 'tren-ace', peptideName: 'Trenbolone Acetate', doseMcg: 15000, doseUnit: 'mg', doseValue: 15, schedule: { days: [0, 1, 2, 3, 4, 5, 6], timeOfDay: 'morning' }, startDate: '2026-11-03', endDate: '2026-11-27', active: false },
      { id: 'p_hcg', profile: 'Roman', peptideId: 'hcg', peptideName: 'HCG', doseMcg: 250, doseUnit: 'IU', doseValue: 250, schedule: { days: [2, 6], timeOfDay: 'morning' }, startDate: '2026-05-29', active: true },
    ],
    logs: [{ id: 'l_t', protocolId: 'p_t', peptideId: 'testosterone', peptide: 'Testosterone', profile: 'Roman', datetime: '2026-12-02T07:00', doseMcg: 50000, doseUnit: 'mg', doseValue: 50 }],
    vials: [], meta: { migrations: done },
  };
  const r = m.runMigrations(live, 'Roman', T3);
  const P = (id) => r.protocols.find((p) => p.id === id);
  eq(r.meta.migrations.includes('m3_roman_prop_mast_tren_clen_2026-12'), true, 'm3 marker written');
  eq([P('p_t').endDate, P('p_t').active, m.activeOn(P('p_t'), '2026-12-04'), m.activeOn(P('p_t'), T3)], ['2026-12-04', false, true, false], 'old testosterone finished Dec 4, history kept');
  eq(P('p_m2_tren').endDate, '2026-11-27', 'finished Tren left alone');
  eq(P('p_hcg').active, true, 'HCG untouched');
  const tp = P('p_m3_testprop');
  eq([m.protoAt(tp, T3).doseValue, m.protoAt(tp, '2026-12-11').doseValue, m.protoAt(tp, '2026-12-12').doseValue, m.dueOn(m.protoAt(tp, T3), T3)], [10, 10, 20, true], 'Test Prop 10 mg daily, 20 mg from Sat Dec 12');
  const ma = P('p_m3_masteron');
  eq([ma.doseValue, ma.startDate, m.activeOn(ma, '2026-12-06'), m.activeOn(ma, '2026-12-07'), ma.schedule.days.length], [10, '2026-12-07', false, true, 7], 'Masteron 10 mg daily from Mon Dec 7');
  const mLog = r.logs.filter((l) => l.peptideId === 'masteron');
  eq(mLog.map((l) => [l.datetime.slice(0, 10), l.doseValue, l.doseUnit, l.needsReview]), [['2026-12-03', 30, 'mg', true]], 'Thursday 30 mg Masteron logged once');
  const tr = P('p_m3_tren');
  eq([tr.doseMcg, tr.doseValue, tr.startDate, m.activeOn(tr, T3), tr.schedule.days.length], [5000, 5, T3, true, 7], 'Tren Ace 5 mg daily from today');
  const cl = P('p_m3_clen');
  eq([cl.doseMcg, cl.doseUnit, cl.route, cl.startDate, cl.schedule.days.length], [20, null, 'oral', T3, 7], 'Clenbuterol 20 mcg daily from today');
  eq(r.logs.some((l) => l.datetime >= T3), false, 'nothing logged for today');
  const again = m.runMigrations({ ...r, meta: { migrations: done } }, 'Roman', T3);
  eq([again.protocols.length, again.logs.length], [r.protocols.length, r.logs.length], 're-run adds nothing');
  const already = { ...live, logs: live.logs.concat([{ id: 'x', profile: 'Roman', peptide: 'Masteron', datetime: '2026-12-03T09:00', doseMcg: 30000 }]) };
  eq(m.runMigrations(already, 'Roman', T3).logs.filter((l) => /masteron/i.test(l.peptide)).length, 1, 'an existing Thursday Masteron entry is not duplicated');
  eq(m.runMigrations(live, 'Scott', T3).changed, false, 'Roman only');
});

describe('migration m4 (Roman: Vesugen, Cortagen, Thymalin courses from Dec 12)', () => {
  const T4 = '2026-12-12';
  const done = ['m1_roman_test_daily_anavar_2026-10', 'm2_roman_hgh_tren_2026-11', 'm3_roman_prop_mast_tren_clen_2026-12', 'm5_roman_slu332_bam15_2026-12'];
  const live = {
    protocols: [
      { id: 'p_hcg', profile: 'Roman', peptideId: 'hcg', peptideName: 'HCG', doseMcg: 250, doseUnit: 'IU', doseValue: 250, schedule: { days: [2, 6], timeOfDay: 'morning' }, startDate: '2026-05-29', active: true },
      { id: 'p_pin', profile: 'Roman', peptideId: 'pinealon', peptideName: 'Pinealon', doseMcg: 1000, schedule: { days: [0, 1, 2, 3, 4, 5, 6], timeOfDay: 'morning' }, startDate: '2026-09-28', active: true },
    ],
    logs: [{ id: 'l_h', protocolId: 'p_hcg', peptideId: 'hcg', peptide: 'HCG', profile: 'Roman', datetime: '2026-12-08T07:00', doseMcg: 250, doseUnit: 'IU', doseValue: 250 }],
    vials: [], meta: { migrations: done },
  };
  const r = m.runMigrations(live, 'Roman', T4);
  const P = (id) => r.protocols.find((p) => p.id === id);
  eq(r.meta.migrations.includes('m4_roman_vesugen_cortagen_thymalin_2026-12'), true, 'm4 marker written');
  const ve = P('p_m4_vesugen'), co = P('p_m4_cortagen'), th = P('p_m4_thymalin');
  eq([ve.doseMcg, ve.doseUnit, ve.doseValue, ve.route, ve.schedule.days.length, ve.schedule.timeOfDay, ve.needsReview], [1000, 'mg', 1, 'inj', 7, 'morning', true], 'Vesugen 1 mg every morning, flagged');
  eq([co.doseMcg, co.doseUnit, co.doseValue, co.route, co.schedule.days.length, co.needsReview], [1000, 'mg', 1, 'inj', 7, true], 'Cortagen 1 mg every morning, flagged');
  eq([th.doseMcg, th.doseUnit, th.doseValue, th.route, th.schedule.days.length, th.needsReview], [5000, 'mg', 5, 'inj', 7, true], 'Thymalin 5 mg every morning, flagged');
  const window = (p, a, b) => [m.activeOn(p, m.dkAdd(a, -1)), m.dueOn(m.protoAt(p, a), a) && m.activeOn(p, a), m.activeOn(p, b), m.activeOn(p, m.dkAdd(b, 1))];
  eq(window(ve, T4, '2026-12-31'), [false, true, true, false], 'Vesugen runs Dec 12–31 (20 days)');
  eq(window(co, T4, '2026-12-31'), [false, true, true, false], 'Cortagen runs Dec 12–31 (20 days)');
  eq(window(th, T4, '2026-12-21'), [false, true, true, false], 'Thymalin runs Dec 12–21 (10 days)');
  eq([m.dkDiff(ve.endDate, ve.startDate) + 1, m.dkDiff(th.endDate, th.startDate) + 1, ve.cycleDays, th.cycleDays], [20, 10, 20, 10], 'course lengths match cycleDays');
  eq([P('p_hcg').active, P('p_pin').active, r.logs.length], [true, true, 1], 'existing protocols and logs untouched');
  eq(r.logs.some((l) => /vesugen|cortagen|thymalin/i.test(l.peptide || '')), false, 'nothing logged');
  const again = m.runMigrations({ ...r, meta: { migrations: done } }, 'Roman', T4);
  eq(again.protocols.length, r.protocols.length, 're-run adds nothing');
  const manual = { ...live, protocols: live.protocols.concat([{ id: 'p_x', profile: 'Roman', peptideId: 'thymalin', peptideName: 'Thymalin', doseMcg: 5000, schedule: { days: [0, 1, 2, 3, 4, 5, 6], timeOfDay: 'morning' }, startDate: T4, active: true }]) };
  eq(m.runMigrations(manual, 'Roman', T4).protocols.filter((p) => p.peptideId === 'thymalin').length, 1, 'a Thymalin course already added in the app is not duplicated');
  eq(m.runMigrations(live, 'Scott', T4).changed, false, 'Roman only');
});

describe('migration m5 (Roman: SLU-PP-332 and BAM-15 every morning from Dec 29)', () => {
  const T5 = '2026-12-30';
  const done = ['m1_roman_test_daily_anavar_2026-10', 'm2_roman_hgh_tren_2026-11', 'm3_roman_prop_mast_tren_clen_2026-12', 'm4_roman_vesugen_cortagen_thymalin_2026-12'];
  const daily = { days: [0, 1, 2, 3, 4, 5, 6], timeOfDay: 'morning' };
  const live = {
    protocols: [
      { id: 'p_hcg', profile: 'Roman', peptideId: 'hcg', peptideName: 'HCG', doseMcg: 250, doseUnit: 'IU', doseValue: 250, schedule: { days: [2, 6], timeOfDay: 'morning' }, startDate: '2026-05-29', active: true },
      { id: 'p_oldslu', profile: 'Roman', peptideId: 'slu-pp-332', peptideName: 'SLU-PP-332', doseMcg: 500, schedule: daily, startDate: '2026-05-29', endDate: '2026-06-14', active: false },
    ],
    logs: [{ id: 'l_s', protocolId: 'p_oldslu', peptideId: 'slu-pp-332', peptide: 'SLU-PP-332', profile: 'Roman', datetime: '2026-06-14T22:24', doseMcg: 500 }],
    vials: [], meta: { migrations: done },
  };
  const r = m.runMigrations(live, 'Roman', T5);
  const P = (id) => r.protocols.find((p) => p.id === id);
  const slu = P('p_m5_slu332'), bam = P('p_m5_bam15');
  eq(r.meta.migrations.includes('m5_roman_slu332_bam15_2026-12'), true, 'm5 marker written');
  eq([slu.doseMcg, slu.doseUnit, slu.doseValue, slu.route, slu.schedule.days.length, slu.schedule.timeOfDay, slu.needsReview], [100000, 'mg', 100, 'oral', 7, 'morning', true], 'SLU-PP-332 100 mg every morning, flagged');
  eq([bam.doseMcg, bam.doseUnit, bam.doseValue, bam.route, bam.schedule.days.length, bam.schedule.timeOfDay, bam.needsReview], [50000, 'mg', 50, 'oral', 7, 'morning', true], 'BAM-15 50 mg every morning, flagged');
  for (const p of [slu, bam]) eq([m.activeOn(p, '2026-12-28'), m.activeOn(p, '2026-12-29') && m.dueOn(m.protoAt(p, '2026-12-29'), '2026-12-29'), m.activeOn(p, T5)], [false, true, true], p.peptideName + ' starts Dec 29 and keeps running');
  eq([P('p_hcg').active, P('p_oldslu').doseMcg, P('p_oldslu').endDate, r.logs[0].doseMcg], [true, 500, '2026-06-14', 500], 'old SLU record, other protocols and logs untouched');
  eq(r.logs.slice(1).map((l) => [l.peptide, l.datetime, l.doseMcg, l.doseValue, l.protocolId, l.needsReview]), [
    ['SLU-PP-332', '2026-12-29T06:30', 100000, 100, 'p_m5_slu332', true], ['SLU-PP-332', '2026-12-30T06:30', 100000, 100, 'p_m5_slu332', true],
    ['BAM-15', '2026-12-29T06:30', 50000, 50, 'p_m5_bam15', true], ['BAM-15', '2026-12-30T06:30', 50000, 50, 'p_m5_bam15', true]], 'both doses logged at 6:30 on Dec 29 and 30');
  eq(m.runMigrations({ ...r, meta: { migrations: done } }, 'Roman', T5).logs.length, 5, 're-run logs nothing twice');
  const own = { ...live, logs: live.logs.concat([{ id: 'x', profile: 'Roman', peptideId: 'bam15', peptide: 'BAM-15', datetime: '2026-12-30T06:40', doseMcg: 50000 }]) };
  eq(m.runMigrations(own, 'Roman', T5).logs.filter((l) => l.peptideId === 'bam15' && l.datetime.startsWith('2026-12-30')).length, 1, 'a dose already logged that day is not duplicated');
  eq([slu.doseMcg / slu.oralPerUnitMcg, bam.doseMcg / bam.oralPerUnitMcg], [1, 1], 'one pill of each');
  eq(m.runMigrations({ ...r, meta: { migrations: done } }, 'Roman', T5).protocols.length, r.protocols.length, 're-run adds nothing');
  const manual = { ...live, protocols: live.protocols.concat([{ id: 'p_x', profile: 'Roman', peptideId: 'custom', peptideName: 'BAM15', doseMcg: 25000, schedule: daily, startDate: T5, active: true }]) };
  const mr = m.runMigrations(manual, 'Roman', T5);
  eq([mr.protocols.filter((p) => /bam-?15/i.test(p.peptideName)).length, mr.protocols.find((p) => p.id === 'p_x').doseMcg], [1, 25000], 'a BAM-15 entry already added in the app is kept, not duplicated');
  eq(m.runMigrations(live, 'Scott', T5).changed, false, 'Roman only');
});

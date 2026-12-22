// A stand-in for the wellness-hub Worker: serves wellness-hub/ with the live site's security headers and keeps
// stacks in memory. The compound data is invented test data in the shape app.js reads. It is not the real library.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../wellness-hub/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const GOALS = ['Fat loss', 'Muscle', 'Recovery', 'Sleep', 'Cognition', 'Longevity', 'Skin/hair', 'Libido', 'Hormones'];

// id, name, class, anabolic, androgenic, aromatizes, hepatotoxic, progestogenic, route
const PEDS = [
  ['testosterone', 'Testosterone', 'Testosterone derivative', 100, 100, 'Yes, freely converts', 'Injectable enanthate is non-C17aa', '', 'Intramuscular'],
  ['boldenone', 'Boldenone Undecylenate', 'Testosterone derivative', 100, 50, 'About half the rate', 'Low', '', 'Intramuscular'],
  ['methandrostenolone', 'Methandrostenolone', 'Testosterone derivative, C17aa', 210, 60, 'Readily converts', 'High C17aa', '', 'Oral'],
  ['fluoxymesterone', 'Fluoxymesterone', 'Testosterone derivative, C17aa', 1900, 850, 'No', 'Extreme C17aa', '', 'Oral'],
  ['drostanolone', 'Drostanolone Propionate', 'DHT derivative', 62, 25, 'SERM-like', 'Low', '', 'Intramuscular'],
  ['methenolone', 'Methenolone Enanthate', 'DHT derivative', 88, 44, 'No', 'Injectable enanthate is non-C17aa', '', 'Intramuscular'],
  ['oxandrolone', 'Oxandrolone', 'DHT derivative, C17aa', 322, 24, 'No', 'Mild-to-moderate C17aa', '', 'Oral'],
  ['stanozolol', 'Stanozolol', 'DHT derivative, C17aa', 320, 30, 'No', 'High C17aa', '', 'Oral'],
  ['oxymetholone', 'Oxymetholone', 'DHT derivative, C17aa', 320, 45, 'Paradoxically estrogenic', 'Severe C17aa', '', 'Oral'],
  ['dht', 'Dihydrotestosterone', 'DHT', 60, 220, 'No', 'Low', '', 'Topical'],
  ['nandrolone', 'Nandrolone Decanoate', '19-nor derivative', 125, 37, '~20% of testosterone', 'Low', 'Strong progesterone activity', 'Intramuscular'],
  ['trenbolone', 'Trenbolone Acetate', '19-nor derivative', 500, 500, 'No', 'Frequently causes hepatic stress, non-C17aa', 'Strong progesterone activity', 'Intramuscular'],
  ['rad-140', 'RAD-140', 'SARM', 90, 1, 'No', 'High DILI', '', 'Oral'],
  ['lgd-4033', 'LGD-4033', 'SARM', 10, 1, 'No', 'Moderate-to-high DILI', '', 'Oral'],
  ['anastrozole', 'Anastrozole', 'Ancillary', null, null, '', '', '', 'Oral'], ['enclomiphene', 'Enclomiphene', 'Ancillary', null, null, '', '', '', 'Oral'],
  ['hcg', 'Human Chorionic Gonadotropin', 'Ancillary', null, null, '', '', '', 'Subcutaneous'], ['hmg', 'Human Menopausal Gonadotropin', 'Ancillary', null, null, '', '', '', 'Subcutaneous'],
  ['gonadorelin', 'Gonadorelin', 'Ancillary', null, null, '', '', '', 'Subcutaneous'],
];
const OTHER = [
  ['bpc-157', 'BPC-157', 'peptides', ['Recovery'], ['any']], ['tesamorelin', 'Tesamorelin', 'peptides', ['Fat loss'], ['bed']], ['ghk-cu', 'GHK-Cu', 'peptides', ['Skin/hair'], ['any']],
  ['nac', 'NAC (N-Acetyl Cysteine)', 'supplements', ['Longevity'], ['meal']], ['omega-3', 'Omega-3', 'supplements', ['Longevity'], ['meal']], ['melatonin', 'Melatonin', 'supplements', ['Sleep'], ['bed']],
  ['glycine', 'Glycine', 'supplements', ['Sleep'], ['bed']], ['magnesium-glycinate', 'Magnesium Glycinate', 'supplements', ['Sleep'], ['bed']], ['glutathione', 'Glutathione', 'supplements', ['Longevity'], ['any']],
  ['finasteride', 'Finasteride', 'medications', ['Skin/hair'], ['wake']], ['tadalafil', 'Tadalafil', 'medications', ['Libido'], ['wake']], ['minoxidil', 'Minoxidil', 'derm', ['Skin/hair'], ['wake', 'bed']],
];
const RULES = [
  { a: 'nandrolone', b: 'finasteride', tier: 'red', title: 'Speeds up hair loss', why: 'Test rule.' }, { a: 'trenbolone', b: 'nandrolone', tier: 'red', title: 'Two 19-nor compounds', why: 'Test rule.' },
  { a: 'melatonin', b: 'glycine', tier: 'grn', title: 'Both suit bedtime', why: 'Test rule.' }, { a: 'testosterone', b: 'tadalafil', tier: 'amb', title: 'Watch blood pressure', why: 'Test rule.', fix: 'Check it weekly.' },
];

export function startMock({ stack = [], role = 'owner', port = 0 } = {}) {
  const lib = [
    ...PEDS.map(([id, name, cls, ana, and, , , , route]) => ({ id, name, category: 'trt', aliases: [], summary: `Test summary for ${name}.`, goals: ana ? ['Muscle', 'Hormones'] : ['Hormones'], evidence: 'Label', slots: ['weekly'], typicalDose: 'test dose', halfLife: 'test', pedClass: cls, aaRatio: ana ? `${ana}:${and}` : '', route })),
    ...OTHER.map(([id, name, category, goals, slots]) => ({ id, name, category, goals, slots, aliases: [], summary: `Test summary for ${name}, long enough to wrap onto a second line of the card.`, evidence: 'Trials', typicalDose: 'test dose', halfLife: 'test' })),
  ].map((x, i) => ({ ...x, status: i % 3 ? null : 'own', researchStatus: 'complete', updatedAt: `2026-12-${String(1 + (i % 20)).padStart(2, '0')}T00:00:00Z` }));
  const byId = Object.fromEntries(lib.map(x => [x.id, x]));
  const pedOf = ([, , cls, anabolic, androgenic, aromatizes, hepatotoxic, progestogenic]) => ({ class: cls, anabolic, androgenic, aromatizes, hepatotoxic, progestogenic });
  const peds = PEDS.map(p => ({ ...byId[p[0]], quick: { route: p[8] }, ped: pedOf(p) }));
  const named = RULES.map(r => ({ ...r, aName: byId[r.a].name, bName: byId[r.b].name }));
  const db = { stacks: [{ id: 's1', name: 'My stack', goal: 'Recomp', isCurrent: true, items: stack.map(id => ({ id, dose: '', slot: '' })) }], calls: [] };
  const profile = (x) => { const p = PEDS.find(q => q[0] === x.id); return { ...x, version: 3, quick: { halfLife: 'test', route: x.route || 'Oral', bestTime: 'Morning', typicalDose: 'test dose', cycle: 'test' }, ped: p ? { ...pedOf(p), commonPairings: [{ compound: 'Tadalafil', id: 'tadalafil', role: 'Support', note: 'Test note.' }], neverMix: [{ compound: 'Finasteride', id: 'finasteride', why: 'Test reason.' }], ancillaries: [{ sideEffect: 'Test effect', medicine: 'Test medicine', note: '' }] } : null, useCases: [{ kind: 'use', text: 'Test use.' }], rules: named.filter(r => r.a === x.id || r.b === x.id), dosing: { range: { low: 1, typical: 2, high: 4, unit: 'mg' }, protocols: [{ name: 'Test protocol', detail: 'Test detail.', tier: 'trial' }] }, safety: { avoidIf: ['Test'], sideEffects: ['Test'], stopIf: [], monitor: ['Lipids'] }, labs: { improves: [{ marker: 'Test marker', change: 'up', note: 'Test', basis: 'trial', standard: '1-2', ideal: '2', acceptable: '1.5', concern: '>3' }], biometrics: [{ metric: 'Weight', change: 'down', effect: 'better', note: '', basis: 'expected' }] }, cycle: { pattern: 'cycled', on: '12 weeks', off: '4 weeks', basis: 'community' }, sections: { mechanism: 'Test **text**.' }, notes: [], sources: [{ title: 'Test source', tier: 'review' }] }; };

  const routes = {
    'GET /auth/me': () => ({ user: { id: 'u1' } }),
    'GET /api/me': () => ({ user: { name: 'Test Person', role }, goals: GOALS, pendingProposals: 1, unconfirmedStatuses: 5, aiReady: true }),
    'GET /api/compounds': () => ({ items: lib }), 'GET /api/stacks': () => ({ items: structuredClone(db.stacks) }), 'GET /api/peds': () => ({ items: peds, rules: named.filter(r => byId[r.a].category === 'trt') }),
    'GET /api/guides': () => ({ items: [{ id: 'recon', title: 'Reconstitution' }] }), 'GET /api/guides/recon': () => ({ title: 'Reconstitution', body: 'Test.' }), 'GET /api/proposals': () => ({ items: [] }),
    'GET /api/passkeys': () => ({ items: [{ id: 'k', label: 'iPhone', createdAt: '2026-12-01T00:00:00Z' }] }), 'GET /api/people': () => ({ items: [{ id: 'u1', name: 'Test Person', role: 'owner', passkeys: 1 }], invites: [] }), 'GET /api/ai': () => ({ items: [] }),
    'POST /api/check': (b) => { const rules = named.filter(r => b.ids.includes(r.a) && b.ids.includes(r.b)); const counts = { red: 0, amb: 0, blu: 0, grn: 0 }; rules.forEach(r => counts[r.tier]++); return { rules, counts, monitor: b.ids.length ? ['Hematocrit', 'Lipids'] : [] }; },
  };
  const server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), key = `${req.method} ${path}`;
    let raw = ''; for await (const c of req) raw += c; const body = raw ? JSON.parse(raw) : undefined;
    const json = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (path.startsWith('/api') || path.startsWith('/auth')) {
      db.calls.push({ key, body });
      if (routes[key]) return json(routes[key](body));
      let m; if ((m = path.match(/^\/api\/stacks\/(.+)$/)) && req.method === 'PUT') { Object.assign(db.stacks.find(s => s.id === m[1]), body); return json({ ok: true }); }
      if ((m = path.match(/^\/api\/compounds\/([^/]+)$/)) && byId[m[1]] && req.method === 'GET') return json(profile(byId[m[1]]));
      return json({ error: { message: `Not mocked: ${key}` } }, 404);
    }
    const file = normalize(path === '/' ? '/index.html' : path);   // like the live site, unknown paths fall back to index.html
    const data = await readFile(join(ROOT, file)).then(d => [d, TYPES[extname(file)]], async () => [await readFile(join(ROOT, 'index.html')), 'text/html']);
    res.writeHead(200, { 'content-type': data[1] || 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' }); res.end(data[0]);
  });
  return new Promise(ok => server.listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, db, lib, peds, close: () => server.close() })));
}

// Wellness Hub web app. Vanilla JS, hash routes, no external requests. All data comes from same-origin /api with the session cookie.
import { mol, heroMol, hasMol, isBigChain, pack, bodyMap, icon } from './visuals.js?v=20261222b';
const CATS = { peptides: 'Peptides', supplements: 'Supplements', medications: 'Medications', trt: 'TRT & PEDs', derm: 'Derm & Topicals' };
const SLOTS = [['wake', 'Wake'], ['pre', 'Before training'], ['post', 'After training'], ['meal', 'With a meal'], ['bed', 'Bedtime'], ['weekly', 'Weekly'], ['prn', 'As needed'], ['any', 'Any time']];
const TIER = { red: 'Don’t', amb: 'Careful', blu: 'Timing', grn: 'Good with' };
const EVCOL = { 'Label': 'var(--grn)', 'Strong trials': 'var(--grn)', 'Trials': 'var(--grn)', 'Early human': 'var(--amb)', 'Animal': 'var(--red)', 'Anecdotal': 'var(--red)' };
const GOAL_STACKS = ['Recomp', 'Fat loss', 'Muscle', 'Recovery', 'Sleep', 'Cognition', 'Longevity', 'Skin/hair', 'Libido', 'Hormones'];
const S = { me: null, items: [], byId: {}, goal: 'All', q: '', stack: null, stacks: [], check: null, review: null, busy: {}, profile: null, edit: false, peds: null, pedFilter: 'all', pedSort: 'potency', pedView: 'map', pedPick: 'testosterone', pedEdit: 'c17', pedSym: null, anim: '', justAdded: '' };
const $app = document.getElementById('app');

// ---------------------------------------------------------------- utils
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class ApiError extends Error { constructor(m, code, status) { super(m); this.name = 'ApiError'; this.code = code; this.status = status; } }
async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(path, { method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (r.ok && j && j.error && j.error.message) throw new ApiError(j.error.message, j.error.code, 200);   // streamed endpoints report errors in-body
  if (!r.ok) { if (r.status === 401 && !path.startsWith('/auth/')) { S.me = null; renderSignin(); } throw new ApiError(j?.error?.message || `Request failed (${r.status})`, j?.error?.code, r.status); }
  return j;
}
// `link` adds one action to the message: { label, href } or { label, run }.
function toast(msg, ms = 3200, link) { const t = document.getElementById('toast'); t.textContent = msg; if (link) { const a = document.createElement(link.href ? 'a' : 'button'); if (link.href) a.href = link.href; else a.onclick = () => { t.classList.remove('show', 'act'); link.run(); }; a.textContent = link.label; t.append(' ', a); } t.classList.toggle('act', !!link); t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms); }
const fail = (e) => toast(e?.message || 'Something went wrong.', 5000);
function md(src) {           // tiny safe markdown: headings, bold, italics, code, tables, bullets, paragraphs, links (https only)
  const lines = esc(src || '').split('\n'); let out = '', list = false;
  const inline = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*(?!\s)(.+?)\*(?=\W|$)/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\[\[([^\]]+)\]\]/g, '$1');
  const splitRow = (line) => { let s = line.trim(); if (s.startsWith('|')) s = s.slice(1); if (s.endsWith('|')) s = s.slice(0, -1); return s.split('|').map(c => c.trim()); };
  const isSep = (line) => { const t = line.trim(); if (!t.includes('|')) return false; const c = splitRow(t); return c.length >= 2 && c.every(x => /^:?-{2,}:?$/.test(x)); };
  const alignOf = (c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : '');
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (i + 1 < lines.length && t.includes('|') && isSep(lines[i + 1])) {
      if (list) { out += '</ul>'; list = false; }
      const hdr = splitRow(t), aligns = splitRow(lines[i + 1]).map(alignOf);
      let tb = `<div class="mdtbl-wrap"><table class="mdtbl"><thead><tr>${hdr.map((h, j) => `<th${aligns[j] ? ` style="text-align:${aligns[j]}"` : ''}>${inline(h)}</th>`).join('')}</tr></thead><tbody>`;
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|') && !/^[-*•#] /.test(lines[i].trim())) {
        const row = splitRow(lines[i]);
        tb += `<tr>${hdr.map((_, j) => `<td${aligns[j] ? ` style="text-align:${aligns[j]}"` : ''}>${inline(row[j] ?? '')}</td>`).join('')}</tr>`;
        i++;
      }
      i--;
      out += tb + '</tbody></table></div>';
      continue;
    }
    if (/^[-*•] /.test(t)) { if (!list) { out += '<ul>'; list = true; } out += `<li>${inline(t.slice(2))}</li>`; continue; }
    if (list) { out += '</ul>'; list = false; }
    if (/^#{1,6} /.test(t)) out += `<h4>${inline(t.replace(/^#+ /, ''))}</h4>`; else if (t) out += `<p>${inline(t)}</p>`;
  }
  return `<div class="md">${out}${list ? '</ul>' : ''}</div>`;
}
const fmt = (n) => (n === null || n === undefined || n === '' ? '' : Number.isInteger(n) ? String(n) : String(+n.toFixed(3)));
const ago = (iso) => { if (!iso) return ''; const m = (Date.now() - Date.parse(iso)) / 60000; if (m < 1) return 'just now'; if (m < 60) return `${Math.floor(m)} min ago`; if (m < 1440) return `${Math.floor(m / 60)} h ago`; const d = m / 1440; return d < 2 ? 'yesterday' : d < 30 ? `${Math.floor(d)} days ago` : iso.slice(0, 10); };
const isOwner = () => S.me?.user?.role === 'owner';
const canPropose = () => ['owner', 'editor'].includes(S.me?.user?.role);

// ---------------------------------------------------------------- passkeys (helpers adapted from Health Hub v2)
const b64u = (buf) => { const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (str) => { const s = String(str).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); const o = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i); return o.buffer; };
function createOpts(j) { const P = window.PublicKeyCredential; if (P?.parseCreationOptionsFromJSON) { try { return P.parseCreationOptionsFromJSON(j); } catch {} } return { ...j, challenge: unb64u(j.challenge), user: { ...j.user, id: unb64u(j.user.id) }, excludeCredentials: (j.excludeCredentials ?? []).map(c => ({ ...c, id: unb64u(c.id) })) }; }
function getOpts(j) { const P = window.PublicKeyCredential; if (P?.parseRequestOptionsFromJSON) { try { return P.parseRequestOptionsFromJSON(j); } catch {} } return { ...j, challenge: unb64u(j.challenge), allowCredentials: [] }; }
function credJSON(c) {
  if (typeof c?.toJSON === 'function') { try { return c.toJSON(); } catch {} }
  const r = c.response, resp = { clientDataJSON: b64u(r.clientDataJSON) };
  if (r.attestationObject) { resp.attestationObject = b64u(r.attestationObject); resp.transports = r.getTransports?.() ?? []; }
  else { resp.authenticatorData = b64u(r.authenticatorData); resp.signature = b64u(r.signature); if (r.userHandle) resp.userHandle = b64u(r.userHandle); }
  return { id: c.id, rawId: b64u(c.rawId), type: c.type, response: resp, clientExtensionResults: c.getClientExtensionResults?.() ?? {} };
}
function passkeyError(e, phase) {
  if (e?.name === 'ApiError') return e.message;
  if (e?.name === 'NotAllowedError' || e?.name === 'AbortError') return phase === 'create' ? 'The passkey was not created (the prompt was closed). Try again when ready.' : 'Sign-in was cancelled. Try again when ready.';
  if (e?.name === 'InvalidStateError') return 'This device already has a passkey for Wellness Hub. Use “Sign in with passkey”.';
  return phase === 'create' ? 'The passkey could not be created. Try again.' : 'Sign-in did not work. Try again.';
}
const deviceLabel = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows PC' : 'This device'; };

// ---------------------------------------------------------------- sign-in / invite
let pendingLogin = null, pendingReg = null;
async function renderSignin(info = {}) {
  const invite = (location.hash.match(/invite=([A-Za-z0-9_-]{16,64})/) || [])[1];
  if (invite) return renderInvite(invite);
  const setPw = (location.hash.match(/setpassword=([A-Za-z0-9_-]{16,64})/) || [])[1];
  if (setPw) return renderSetPassword(setPw);
  $app.innerHTML = `<div class="signin" style="grid-column:1/-1"><div class="signin-art">${[['vial', 'peptides'], ['jar', 'supplements'], ['bottle', 'medications'], ['vial', 'test'], ['pump', 'derm']].map(([k, c]) => pack(k, '', `var(--${c})`)).join('')}</div><h1>Wellness Hub</h1><p>Your private library of peptides, supplements, medications, TRT and skin compounds.</p>
    ${info.setupNeeded ? '<p class="hint">This hub has not been set up yet. Open the setup link you were given.</p>' : ''}
    <button class="btn" id="signin" style="width:100%;margin-top:16px">Sign in with passkey</button><p class="hint" style="margin-top:14px">Uses Face ID / Touch ID.</p>
    ${info.passwordOffered ? `<div style="margin-top:22px;border-top:1px solid var(--line,rgba(0,0,0,.1));padding-top:18px">
      <label class="hint" for="pw" style="display:block;margin-bottom:8px">Or sign in with your password</label>
      <form id="pwform" autocomplete="on"><input type="password" id="pw" name="password" autocomplete="current-password" placeholder="Password" style="width:100%;box-sizing:border-box" aria-label="Password">
      <button class="btn" id="pwgo" type="submit" style="width:100%;margin-top:10px">Sign in</button></form></div>` : ''}</div>`;
  pendingLogin = api('/auth/login/options', { method: 'POST', body: {} }).catch(() => null);   // fetched before the tap (WebKit gesture rule)
  document.getElementById('signin').onclick = async () => {
    try {
      let opts = await pendingLogin; if (!opts) opts = await api('/auth/login/options', { method: 'POST', body: {} });
      const cred = await navigator.credentials.get({ publicKey: getOpts(opts.publicKey) });
      await api('/auth/login/verify', { method: 'POST', body: { challengeId: opts.challengeId, credential: credJSON(cred) } });
      boot();
    } catch (e) { toast(passkeyError(e, 'signin'), 5000); pendingLogin = api('/auth/login/options', { method: 'POST', body: {} }).catch(() => null); }
  };
  const form = document.getElementById('pwform');
  if (form) form.onsubmit = async (ev) => {
    ev.preventDefault();
    const field = document.getElementById('pw'), btn = document.getElementById('pwgo');
    if (!field.value) return toast('Enter your password.');
    btn.disabled = true; btn.textContent = 'Signing in…';
    try { await api('/auth/password/login', { method: 'POST', body: { password: field.value } }); field.value = ''; boot(); }
    catch (e) { fail(e); field.value = ''; field.focus(); btn.disabled = false; btn.textContent = 'Sign in'; }
  };
}

// Opened from a one-time #setpassword=… link. Sets the password and signs you straight in.
async function renderSetPassword(code) {
  const min = 12;
  $app.innerHTML = `<div class="signin" style="grid-column:1/-1"><h1>Choose a password</h1>
    <p>This adds a password to your hub. Your passkeys keep working — this is a second way in, not a replacement.</p>
    <form id="spform" autocomplete="on">
      <input type="password" id="p1" name="new-password" autocomplete="new-password" placeholder="New password" style="width:100%;box-sizing:border-box;margin-top:14px" aria-label="New password">
      <input type="password" id="p2" name="new-password" autocomplete="new-password" placeholder="Type it again" style="width:100%;box-sizing:border-box;margin-top:10px" aria-label="Confirm new password">
      <p class="hint" id="sperr" style="margin-top:10px">At least ${min} characters. Length beats symbols — a long ordinary phrase is stronger than a short jumbled one. Do not reuse a password from anywhere else.</p>
      <button class="btn" id="spgo" type="submit" style="width:100%;margin-top:12px">Set password and sign in</button>
    </form></div>`;
  document.getElementById('spform').onsubmit = async (ev) => {
    ev.preventDefault();
    const p1 = document.getElementById('p1'), p2 = document.getElementById('p2');
    const err = document.getElementById('sperr'), btn = document.getElementById('spgo');
    const show = (m) => { err.textContent = m; err.style.color = 'var(--danger,#A32D2D)'; };
    if (p1.value.length < min) return show(`Too short — use at least ${min} characters.`);
    if (p1.value !== p2.value) return show('The two entries do not match.');
    btn.disabled = true; btn.textContent = 'Setting…';
    try {
      await api('/auth/password/set', { method: 'POST', body: { code, password: p1.value } });
      p1.value = p2.value = '';
      history.replaceState(null, '', location.pathname);      // drop the one-time code out of the address bar
      boot();
    } catch (e) { show(e?.message || 'That did not work.'); btn.disabled = false; btn.textContent = 'Set password and sign in'; }
  };
}
async function renderInvite(code) {
  $app.innerHTML = `<div class="signin" style="grid-column:1/-1"><h1>Welcome</h1><p id="inv">Checking your invite…</p></div>`;
  try {
    pendingReg = await api('/auth/invite/options', { method: 'POST', body: { code } });
    const who = pendingReg.invite?.kind === 'device' ? 'Add this device to your Wellness Hub account.' : pendingReg.invite?.kind === 'setup' ? 'Set up your Wellness Hub. You will be the owner.' : `${esc(pendingReg.invite?.name || '')}, you’ve been invited to Wellness Hub as ${pendingReg.invite?.role === 'editor' ? 'an editor' : 'a viewer'}.`;
    document.getElementById('inv').outerHTML = `<p>${who}</p><div class="field" style="text-align:left;margin-top:16px"><label>Name this device</label><input id="dlabel" value="${esc(deviceLabel())}"></div>
      <button class="btn" id="mk" style="width:100%">Create my passkey</button><p class="hint" style="margin-top:12px">Your phone or computer stores the key. Nothing to remember.</p>`;
    document.getElementById('mk').onclick = async () => {
      try {
        const cred = await navigator.credentials.create({ publicKey: createOpts(pendingReg.publicKey) });
        await api('/auth/register/verify', { method: 'POST', body: { challengeId: pendingReg.challengeId, credential: credJSON(cred), label: document.getElementById('dlabel').value } });
        history.replaceState(null, '', '/#/home'); boot();
      } catch (e) { toast(passkeyError(e, 'create'), 6000); }
    };
  } catch (e) { document.getElementById('inv').textContent = e.message; history.replaceState(null, '', '/'); }
}

// ---------------------------------------------------------------- data
async function loadLibrary() { const r = await api('/api/compounds'); S.items = r.items; S.byId = Object.fromEntries(r.items.map(x => [x.id, x])); S.peds = null; }
async function loadStacks() {
  const r = await api('/api/stacks'); S.stacks = r.items; S.stack = r.items.find(s => s.isCurrent) || null;
  if (S.stack?.review) S.review = S.stack.review;
}
async function ensureStack() { if (S.stack) return S.stack; const r = await api('/api/stacks', { method: 'POST', body: { name: 'My stack', goal: 'Recomp', items: [], isCurrent: true } }); await loadStacks(); return S.stack ?? { id: r.id, items: [] }; }
let saveT = null;
function saveStackSoon() { const st = S.stack; clearTimeout(saveT); saveT = setTimeout(() => api(`/api/stacks/${st.id}`, { method: 'PUT', body: { name: st.name, goal: st.goal, items: st.items } }).catch(fail), 500); }
async function toggleStack(id) {
  await ensureStack(); const i = S.stack.items.findIndex(x => x.id === id), had = i >= 0;
  const gone = had ? S.stack.items.splice(i, 1)[0] : null; if (!had) S.stack.items.push({ id, dose: '', slot: '' });
  S.check = null; S.review = null; saveStackSoon();
  if (had) toast(`Removed ${shortName(id)} from my current stack`, 6000, { label: 'Undo', run: () => { if (inStack(id)) return; S.stack.items.splice(i, 0, gone); S.check = null; saveStackSoon(); render(); } });
  else toast(`Added ${shortName(id)} to my current stack`, 3200, route().a !== 'stack' ? { label: 'Open stack', href: '#/stack' } : null);
  S.justAdded = had ? '' : id; await render(); S.justAdded = '';
  if (!had && route().a !== 'stack') warnIfClash(id);
}
// Adding something can create a "don't mix" pair, so say so right away instead of waiting for the stack page.
async function warnIfClash(id) {
  const ids = S.stack.items.map(i => i.id); if (ids.length < 2) return;
  try {
    const ch = await api('/api/check', { method: 'POST', body: { ids } });
    if (ids.join() !== S.stack.items.map(i => i.id).join()) return;
    S.check = ch; const name = S.byId[id]?.name, hit = ch.rules.find(r => r.tier === 'red' && [r.a, r.b, r.aName, r.bName].some(v => v && (v === id || v === name)));
    if (hit) toast(`Don’t mix: ${[hit.aName, hit.bName || hit.bLabel].filter(Boolean).join(' + ')}. ${hit.title}`, 8000, { label: 'See checks', href: '#/stack' });
  } catch { /* the stack page runs the same check and reports its own errors */ }
}
const inStack = (id) => !!S.stack?.items.some(x => x.id === id);
const stackItems = () => (S.stack?.items || []).map(i => ({ ...i, c: S.byId[i.id] })).filter(i => i.c);

// ---------------------------------------------------------------- shared pieces: names, colours, drawings, add buttons
const shortName = (id) => PED_META[id]?.short || S.byId[id]?.name || id;
const hrefOf = (id) => `#/c/${esc(encodeURIComponent(id))}`;
const canOpen = (id) => !!(id && (S.byId[id] || S.peds?.items?.some(x => x.id === id)));
function famOf(x) {        // PED family: the known ones by id, anything added later by its class
  const known = PED_FAMILIES.find(f => f.ids.includes(x.id)); if (known) return known.key;
  const c = String(x.ped?.class || x.pedClass || '').toLowerCase();
  if (x.ped ? x.ped.anabolic == null : !x.aaRatio) return 'anc';
  return c.includes('19-nor') || c.includes('nandrolone') ? 'nor19' : c.includes('sarm') ? 'sarm' : c.includes('dht') || c.includes('5α') ? 'dht' : 'test';
}
const itemOf = (x) => (typeof x === 'string' ? S.byId[x] || S.peds?.items?.find(i => i.id === x) || { id: x, category: PED_META[x] ? 'trt' : 'medications' } : x);
const toneOf = (x) => { const it = itemOf(x); return `t-${(it.category ?? 'trt') === 'trt' ? famOf(it) : it.category}`; };
const colorOf = (x) => `var(--${toneOf(x).slice(2)})`;
const kindOf = (x) => ((x.category ?? 'trt') === 'trt' ? { inj: 'vial', oral: 'bottle', sarm: 'bottle', topical: 'pump' }[pedRouteGrp(x)] : { peptides: 'vial', supplements: 'jar', medications: 'bottle', derm: 'pump' }[x.category]) || 'vial';
const packOf = (it, color = 'var(--ink)') => pack(kindOf(it), it.id, color, shortName(it.id));
const artOf = (x, sizes) => { const it = itemOf(x); return hasMol(it.id) ? mol(it.id, sizes) : packOf(it); };
// Thumbnails: a chain of 200+ beads turns to noise that small, so those show their pack instead.
const thumbOf = (x) => { const it = itemOf(x); return isBigChain(it.id) ? packOf(it) : artOf(it, '80px'); };
const addBtn = (id) => { if (!S.byId[id]) return ''; const on = inStack(id); return `<button class="add ${on ? 'in' : ''}" data-toggle="${esc(id)}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${esc(shortName(id))} ${on ? 'from' : 'to'} my current stack" title="${on ? 'In my current stack' : 'Add to my current stack'}">${icon(on ? 'check' : 'plus')}</button>`; };
const addWide = (id) => { if (!S.byId[id]) return ''; const on = inStack(id); return `<button class="btn addw ${on ? 'in' : ''}" data-toggle="${esc(id)}" aria-pressed="${on}" ${on ? 'title="Tap to remove"' : ''}>${icon(on ? 'check' : 'plus')}${on ? 'In my current stack' : 'Add to my current stack'}</button>`; };
const cchip = (l, id) => `<span class="cchip ${inStack(id) ? 'in' : ''}">${canOpen(id) ? `<a href="${hrefOf(id)}">${esc(l)}</a>` : `<span>${esc(l)}</span>`}${addBtn(id)}</span>`;
const rack = (items, empty) => (items.length ? `<div class="rack">${items.map(i => `<a class="rk ${S.justAdded === i.id ? 'drop' : ''}" href="${hrefOf(i.id)}">${packOf(i.c, colorOf(i.c))}<span>${esc(shortName(i.id).replace(/\s*\(.*\)$/, ''))}</span></a>`).join('')}</div>` : `<div class="rack none"><p>${empty}</p></div>`);

// ---------------------------------------------------------------- shell
function route() { const h = location.hash.replace(/^#\/?/, ''); const [a, b, c] = h.split('/').map(decodeURIComponent); return { a: a || 'home', b, c }; }
const go = (h) => { location.hash = h; };
function shell(sub, inner) {
  const r = route(), n = stackItems().length, ib = S.me?.pendingProposals ?? 0, own = isOwner();
  const on = (k) => r.a === k || (k === 'library' && (r.a === 'c' || r.a === 'new'));
  const count = (k) => (k === 'stack' && n ? n : k === 'inbox' && ib ? ib : 0);
  const nav = [['home', 'Home'], ['library', 'Library'], ['stack', 'My current stack'], ...(own ? [['inbox', 'Inbox']] : []), ['access', own ? 'Access' : 'Account']];
  const side = [['home', 'Home'], ['stack', 'My current stack'], ['peds', 'PEDs guide'], ...(own ? [['guides', 'How-to guides'], ['inbox', 'Review inbox']] : []), ['access', own ? 'Access and AI' : 'Account']];
  const btn = ([k, l]) => `<button class="${on(k) ? 'on' : ''}" ${on(k) ? 'aria-current="page"' : ''} data-go="#/${k}">${icon(k)}<span>${l}</span>${count(k) ? `<span class="badge">${count(k)}</span>` : ''}</button>`;
  return `<header class="topbar"><button class="brand" data-go="#/home">Wellness Hub<small>${esc(sub)}</small></button><button class="iconbtn" data-go="#/library" aria-label="Search the library">${icon('search')}</button></header>
  <aside class="side">${side.map(btn).join('')}
    <h2>Library</h2>${Object.entries(CATS).map(([k, v]) => `<button class="${r.a === 'library' && r.b === k ? 'on' : ''}" data-go="#/library/${k}"><i class="sdot" style="background:var(--${k})"></i><span>${v}</span><span class="cnt">${S.items.filter(x => x.category === k).length}</span></button>`).join('')}</aside>
  <main class="main" id="main">${inner}</main>
  <nav class="tabbar" style="--n:${nav.length}" aria-label="Main">${nav.map(btn).join('')}</nav>`;
}
function card(x) {
  const facts = [x.evidence, x.halfLife && `Half-life ${x.halfLife}`, x.bestTime, x.researchOnly && 'Research only', x.researchStatus === 'needs_research' && 'Needs research'].filter(Boolean);
  return `<article class="ccard ${inStack(x.id) ? 'in' : ''}"><div class="cart ${toneOf(x)}">${thumbOf(x)}</div><div class="cbody"><h3><a href="${hrefOf(x.id)}">${esc(x.name)}</a></h3>
    <p>${esc(x.summary || 'Profile not researched yet.')}</p><ul class="cmeta">${facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>${addBtn(x.id)}</article>`;
}

// ---------------------------------------------------------------- screens
function home() {
  const recent = [...S.items].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 4), c = S.check?.counts, mine = stackItems();
  const hour = new Date().getHours(), greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const kinds = { peptides: 'vial', supplements: 'jar', medications: 'bottle', trt: 'vial', derm: 'pump' };
  return `<h1 class="h">${greet}, ${esc((S.me?.user?.name || '').split(' ')[0])}</h1>
  <section class="strip"><div class="strip-h"><h2>My current stack</h2><a class="btn ghost small" href="#/stack">Open stack</a></div>${rack(mine, 'Nothing here yet. Tap + on any compound to put it on the shelf.')}${c && mine.length ? `<div class="sum">${pills(c)}</div>` : ''}</section>
  <div class="search">${icon('search')}<input id="q" aria-label="Search the library" placeholder="Search ${S.items.length} compounds, goals, side effects" value="${esc(S.q)}" enterkeyhint="search"></div>
  <div class="cats">${Object.entries(CATS).map(([k, v]) => `<button class="cat t-${k}" data-go="#/library/${k}"><b>${v}</b><span>${((n) => `${n} ${n === 1 ? 'profile' : 'profiles'}`)(S.items.filter(x => x.category === k).length)}</span>${pack(kinds[k], '', k === 'trt' ? 'var(--dht)' : 'var(--ink)')}</button>`).join('')}</div>
  <button class="pedpromo t-test" data-go="#/peds"><span><b>PEDs guide</b><span>Families, strength, side effects and what never to mix.</span></span>${mol('trenbolone')}</button>
  <div class="homegrid"><section><h2>Browse by goal</h2><div class="chips wrap">${(S.me?.goals ?? []).map(g => `<button class="chip" data-goal="${esc(g)}">${esc(g)}</button>`).join('')}</div>
    ${isOwner() ? `<h2>For you to do</h2><a class="todo" href="#/inbox"><b>${S.me.pendingProposals || 'No'} draft${S.me.pendingProposals === 1 ? '' : 's'} to review</b><span>${S.me.pendingProposals ? 'From your AI tools and editors.' : 'All clear.'}</span></a><a class="todo" href="#/guides"><b>How-to guides</b><span>Reconstitution, injection, storage, dose math.</span></a>` : ''}</section>
  <section><h2>Recently updated</h2><div class="list">${recent.map(card).join('')}</div></section></div>`;
}
const pills = (c) => `${c.red ? `<span class="pill p-red">${c.red} don’t mix</span>` : ''}${c.amb ? `<span class="pill p-amb">${c.amb} careful</span>` : ''}${c.blu ? `<span class="pill p-blu">${c.blu} timing</span>` : ''}${c.grn ? `<span class="pill p-grn">${c.grn} work well</span>` : ''}${!c.red && !c.amb && !c.blu && !c.grn ? '<span class="pill">No known rules, which is not the same as safe</span>' : ''}`;

function library(cat) {
  const words = S.q.toLowerCase().split(/\s+/).filter(Boolean);
  let list = S.items;
  if (cat && CATS[cat] && !words.length) list = list.filter(x => x.category === cat);
  if (S.goal !== 'All') list = list.filter(x => (x.goals || []).includes(S.goal));
  if (words.length) list = list.filter(x => { const h = [x.name, ...(x.aliases || []), x.summary, (x.goals || []).join(' '), x.pedClass || ''].join(' ').toLowerCase(); return words.every(w => h.includes(w)); });
  const pedBanner = cat === 'trt' && !words.length ? `<button class="pedpromo t-test" data-go="#/peds"><span><b>PEDs guide</b><span>Families, strength, side effects and what never to mix.</span></span>${mol('trenbolone')}</button>` : '';
  return `<div class="cattabs" data-keep="cattabs">${Object.entries(CATS).map(([k, v]) => `<button class="ctab ${cat === k && !words.length ? 'on' : ''}" style="--c:var(--${k})" data-go="#/library/${k}">${v}</button>`).join('')}</div>
  <div class="search">${icon('search')}<input id="q" aria-label="Search the library" placeholder="Search every tab" value="${esc(S.q)}" enterkeyhint="search">${S.q ? `<button class="x" data-clearq aria-label="Clear search">${icon('close')}</button>` : ''}</div>
  <div class="chips" data-keep="goals">${['All', ...(S.me?.goals ?? [])].map(g => `<button class="chip ${S.goal === g ? 'on' : ''}" aria-pressed="${S.goal === g}" data-goal="${esc(g)}">${g === 'All' ? 'Any goal' : esc(g)}</button>`).join('')}</div>
  ${pedBanner}
  <div class="listhead"><span>${list.length} ${words.length ? (list.length === 1 ? 'match' : 'matches') + ' across every tab' : list.length === 1 ? 'profile' : 'profiles'}</span>${canPropose() ? '<a href="#/new">Add a compound</a>' : ''}</div>
  <div class="grid2 list">${list.map(card).join('') || '<div class="empty">Nothing matches. Clear the search or pick another goal.</div>'}</div>`;
}

// ---- labs & tracking + cycle blocks (2026-12-08)
const BASIS_LABEL = { label: 'Label', trial: 'Trial', community: 'Community', expected: 'Expected' };
const ARROW = { up: '↑', down: '↓', either: '↕' };
const CYCLE_LABEL = { continuous: 'Can run continuously', cycled: 'Run in cycles', course: 'Fixed course, then stop', 'as-needed': 'Take as needed', unknown: 'Not established' };
const CONT_LABEL = { yes: 'Yes', no: 'No', 'with caveats': 'Yes, with caveats', unknown: 'Unknown' };
const EFF_META = { better: ['good', 'Better'], worse: ['bad', 'Worse'], mixed: ['neutral', 'Mixed'] };
const LAB_RANGES = [['standard', 'std', 'Normal (Standard)'], ['ideal', 'idl', 'Ideal'], ['acceptable', 'acc', 'Acceptable'], ['concern', 'con', 'Needs attention']];
function markerRows(rows, nameKey, tone) {
  return (rows || []).map(m => {
    const bio = tone === 'bio' ? EFF_META[m.effect] : null;
    const aTone = tone === 'bio' ? (bio?.[0] ?? 'neutral') : tone;
    const eff = bio ? ` <span class="eff ${esc(m.effect)}">${bio[1]}</span>` : '';
    const rng = LAB_RANGES.filter(([k]) => m[k]).map(([k, cls, lbl]) => `<span class="rng ${cls}"><i>${lbl}</i><b>${esc(m[k])}</b></span>`).join('');
    const trk = m.track ? `<div class="mk-t"><span>How to track</span>${esc(m.track)}</div>` : '';
    return `<div class="mk"><span class="mk-a ${aTone}">${ARROW[m.change] || '↕'}</span><div><b>${esc(m[nameKey])}</b>${eff}${rng ? `<div class="mk-r">${rng}</div>` : ''}${trk}${m.note ? `<small>${esc(m.note)}</small>` : ''}</div><span class="src ${m.basis}">${BASIS_LABEL[m.basis] || ''}</span></div>`;
  }).join('');
}
function hasLabs(l) { return !!l && ['improves', 'worsens', 'biometrics', 'baseline', 'working', 'fakeSigns', 'notWorking'].some(k => (l[k] || []).length) || !!l?.retest; }
function labsSection(x) {
  const l = x.labs;
  if (!hasLabs(l)) return `<section class="psec" id="sec-Labs"><h2>Labs to watch &amp; tracking</h2>${(x.safety?.monitor || []).length ? `<div class="card"><ul class="b">${x.safety.monitor.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '<p class="hint">No tracking guidance yet.</p>'}</section>`;
  const block = (title, body, cls = '') => body ? `<div class="card lb ${cls}"><div class="label" style="margin-top:0">${title}</div>${body}</div>` : '';
  const ul = (a) => (a || []).length ? `<ul class="b">${a.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '';
  const wk = [
    ['Working / genuine signals', l.working, 'bg-grn'],
    ['Fake, underdosed or swapped signs', l.fakeSigns, 'bg-blu'],
    ['Not working / when to adjust or stop', l.notWorking, 'bg-amb'],
  ].filter(([, a]) => (a || []).length);
  const wkCls = wk.length === 3 ? 'wk wk3' : wk.length === 1 ? 'wk wk1' : 'wk';
  return `<section class="psec" id="sec-Labs"><h2>Labs to watch &amp; tracking</h2>
    ${block('Blood markers — improves', markerRows(l.improves || [], 'marker', 'good'))}
    ${block('Blood markers — worsens / watch', markerRows(l.worsens || [], 'marker', 'bad'))}
    ${block('Biometrics to track', markerRows(l.biometrics || [], 'metric', 'bio'))}
    ${(l.baseline || []).length || l.retest ? `<div class="card lb"><div class="label" style="margin-top:0">What to test &amp; when</div>${(l.baseline || []).length ? `<b class="lb-h">Before you start</b>${ul(l.baseline)}` : ''}${l.retest ? `<b class="lb-h">Recheck</b><p class="lb-p">${esc(l.retest)}</p>` : ''}</div>` : ''}
    ${wk.length ? `<div class="${wkCls}">${wk.map(([t, a, cls]) => `<div class="card lb ${cls}"><div class="label" style="margin-top:0">${t}</div>${ul(a)}</div>`).join('')}</div>` : ''}
    <ul class="keys">${[['↑', 'raises'], ['↓', 'lowers'], ['↕', 'can move either way'], ['Normal', 'lab reference'], ['Ideal', 'best target'], ['Acceptable', 'reasonable on the compound'], ['Needs attention', 'act or adjust'], ['Label', 'prescribing info'], ['Trial', 'human trial'], ['Community', 'practice'], ['Expected', 'from how it works']].map(([k, v]) => `<li><b>${k}</b> ${v}</li>`).join('')}</ul></section>`;
}
function cycleSection(x) {
  const c = x.cycle || {}, q = x.quick || {};
  const known = c.pattern && c.pattern !== 'unknown' || c.on || c.why;
  if (!known) return `<section class="psec" id="sec-Cycle"><h2>Cycle</h2><p style="font-size:14px">${esc(q.cycle || 'No cycling guidance yet.')}</p></section>`;
  const row = (k, v) => v ? `<div class="fact"><span>${k}</span><b>${esc(v)}</b></div>` : '';
  return `<section class="psec" id="sec-Cycle"><h2>Cycle</h2><div class="card">
    <div class="cyc"><b>${esc(CYCLE_LABEL[c.pattern] || 'Not established')}</b><span class="src ${c.basis}">${BASIS_LABEL[c.basis] || ''}</span></div>
    <div class="facts" style="margin-top:10px">${row('On', c.on)}${row('Off', c.off)}${row('Run it constantly?', CONT_LABEL[c.continuous])}</div>
    ${c.why ? `<p class="lb-p"><b>Why:</b> ${esc(c.why)}</p>` : ''}${c.notes ? `<p class="lb-p">${esc(c.notes)}</p>` : ''}</div></section>`;
}

// ---- PED profile block (2026-12-20)
function hasPed(p) {
  if (!p || typeof p !== 'object') return false;
  return !!(
    p.class || p.anabolic != null || p.androgenic != null || p.ratioNote ||
    p.aromatizes || p.fiveAlpha || p.progestogenic || p.hepatotoxic ||
    (p.commonPairings || []).length || (p.ancillaries || []).length ||
    (p.neverMix || []).length || (p.extraNotes || []).length
  );
}
function pedSection(x) {
  const p = x.ped;
  if (!hasPed(p)) return '';
  const hasRatio = p.anabolic != null && p.androgenic != null;
  const traits = [
    ['Aromatization', p.aromatizes],
    ['5α-Reduction', p.fiveAlpha],
    ['Progestogenic', p.progestogenic],
    ['Hepatotoxicity / C17aa', p.hepatotoxic],
  ].filter(([, v]) => v);
  const link = (name, id) => (id && S.byId[id] ? `<a href="#/c/${esc(encodeURIComponent(id))}">${esc(name)}</a>` : esc(name));
  const pharmCard = (hasRatio || p.class || p.ratioNote || traits.length) ? `<div class="card ped-card">
    <div class="ped-head">
      <div>
        <div class="label" style="margin:0 0 6px">Anabolic : Androgenic &amp; pharmacology</div>
        ${hasRatio
          ? `<div class="ped-ratio"><span>${esc(fmt(p.anabolic))}</span><small>:</small><span>${esc(fmt(p.androgenic))}</span></div>`
          : `<span class="ped-nonana">Non-anabolic ancillary</span>`}
      </div>
      ${p.class ? `<span class="ped-cls">${esc(p.class)}</span>` : ''}
    </div>
    ${hasRatio ? pedBars(p, pedRouteGrp(x) === 'sarm') : ''}
    ${p.ratioNote ? `<p class="ped-rnote">${esc(p.ratioNote)}</p>` : ''}
    ${traits.length ? `<div class="ped-traits">${traits.map(([k, v]) => `<div class="ped-trait"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
  </div>` : '';
  const pairingsCard = (p.commonPairings || []).length ? `<div class="card lb">
    <div class="label" style="margin-top:0">Common forum pairings</div>
    ${p.commonPairings.map(it => `<div class="ped-row"><div class="ped-rtop"><b>${link(it.compound, it.id)}</b>${it.role ? `<span class="ped-role">${esc(it.role)}</span>` : ''}</div>${it.note ? `<small>${esc(it.note)}</small>` : ''}</div>`).join('')}
  </div>` : '';
  const ancillariesCard = (p.ancillaries || []).length ? `<div class="card lb">
    <div class="label" style="margin-top:0">Countering side effects (medicines &amp; ancillaries)</div>
    ${p.ancillaries.map(it => `<div class="ped-row"><div class="ped-anc-top"><b>${esc(it.sideEffect || 'Side effect')}</b><span class="ped-arr">→</span><span class="ped-med">${esc(it.medicine || '—')}</span></div>${it.note ? `<small>${esc(it.note)}</small>` : ''}</div>`).join('')}
  </div>` : '';
  const neverMixCard = (p.neverMix || []).length ? `<div class="card lb ped-never">
    <div class="label" style="margin-top:0;color:var(--red)">Never mix with</div>
    ${p.neverMix.map(it => `<div class="pair bg-red"><span class="tg">Don’t</span><div><b>${link(it.compound, it.id)}</b>${esc(it.why)}</div></div>`).join('')}
  </div>` : '';
  const extraCard = (p.extraNotes || []).length ? `<div class="card lb">
    <div class="label" style="margin-top:0">Additional forum &amp; harm-reduction intel</div>
    <ul class="b">${p.extraNotes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
  </div>` : '';
  return `<section class="psec" id="sec-PEDprofile"><div class="ped-sec-hd"><h2>PED profile</h2><a class="ped-backlink" href="#/peds">Compare in the PEDs guide</a></div>${pharmCard}${pairingsCard}${ancillariesCard}${neverMixCard}${extraCard}</section>`;
}

function profileView(x) {
  const q = x.quick || {}, rng = x.dosing?.range;
  const facts = `<div class="facts"><div class="fact"><span>Half-life</span><b>${esc(q.halfLife || '—')}</b></div><div class="fact"><span>Route</span><b>${esc(q.route || '—')}</b></div><div class="fact"><span>Best time</span><b>${esc(q.bestTime || '—')}</b></div><div class="fact"><span>Typical dose</span><b>${esc(q.typicalDose || '—')}</b></div><div class="fact"><span>Evidence</span><b style="color:${EVCOL[x.evidence] || 'inherit'}">${esc(x.evidence || '—')}</b></div><div class="fact"><span>Cycle</span><b>${esc(q.cycle || '—')}</b></div>${x.ped?.anabolic != null && x.ped?.androgenic != null ? `<div class="fact" style="grid-column:1/-1"><span>Anabolic : Androgenic</span><b>${esc(fmt(x.ped.anabolic))} : ${esc(fmt(x.ped.androgenic))}</b></div>` : ''}${q.storage ? `<div class="fact" style="grid-column:1/-1"><span>Storage</span><b>${esc(q.storage)}</b></div>` : ''}</div>`;
  const sec = x.sections || {}; const secNames = { mechanism: 'How it works', whatToExpect: 'What to expect', science: 'What the science shows', reports: 'What people report', dosingDetail: 'Dosing detail', stacking: 'Stacking', faq: 'Common questions' };
  const rules = x.rules || [];
  const ruleHtml = rules.map(r => { const other = r.a === x.id ? (r.b ? { id: r.b, name: r.bName } : r.bLabel ? { name: r.bLabel } : null) : { id: r.a, name: r.aName };
    return `<div class="pair bg-${r.tier}"><span class="tg">${TIER[r.tier]}</span><div><b>${other ? (other.id ? `<a href="#/c/${esc(other.id)}">${esc(other.name)}</a>` : esc(other.name)) + ' · ' : ''}${esc(r.title)}${r.personal ? ' · <i>your rule</i>' : ''}</b>${esc(r.why)}${r.fix ? `<br><i>${esc(r.fix)}</i>` : ''}</div></div>`; }).join('');
  const span = rng ? [rng.low, rng.typical, rng.high].filter(v => v !== null && v !== undefined) : [];
  const max = span.length ? Math.max(...span) * 1.25 : 0, pos = (v) => (max ? Math.min(96, (v / max) * 100) : 0);
  const ptabs = ['Overview', ...(hasPed(x.ped) ? ['PED profile'] : []), 'Timing', 'Dosing', 'Cycle', 'Labs', 'Pairing', 'Safety', 'Deep read', 'My notes', 'Sources'];
  return `<div class="profgrid"><div>
  <div class="phero ${toneOf(x)}"><div class="phero-art">${artOf(x, '(min-width:900px) 560px, 100vw')}</div><div class="phero-t"><span class="phero-k">${CATS[x.category]}${x.researchOnly ? ', no approved human use' : ''}</span>
    <h1>${esc(x.name)}</h1><div class="caka">${esc((x.aliases || []).join(', '))}</div><p>${esc(x.summary || 'Not researched yet.')}</p>${addWide(x.id)}</div></div>
  <div class="inlinefacts">${facts}</div>
  <div class="ptabs">${ptabs.map(t => `<button data-jump="sec-${t.replace(/\s/g, '')}">${t}</button>`).join('')}</div>
  ${x.researchStatus !== 'complete' ? `<div class="banner bg-amb">${x.researchStatus === 'needs_research' ? 'Thin profile: key facts are missing.' : 'Partly researched: some fields are empty.'} ${S.me?.researchReady && canPropose() ? '<a href="#" data-research>Research it with AI</a>' : 'Ask any connected AI to “research this into the hub”.'}</div>` : ''}
  <section class="psec" id="sec-Overview"><h2>What it’s for</h2><div class="chips" style="flex-wrap:wrap;margin-bottom:8px">${(x.goals || []).map(g => `<span class="chip">${esc(g)}</span>`).join('')}</div>
    ${(x.useCases || []).map(u => `<div class="note"><b>${u.kind === 'skip' ? 'Skip it when' : 'Use it when'}</b>${esc(u.text.replace(/^(use it when|skip it when)[:,]?\s*/i, ''))}</div>`).join('') || '<p class="hint">No use cases written yet.</p>'}</section>
  ${pedSection(x)}
  <section class="psec" id="sec-Timing"><h2>When to take it</h2><div class="clock">${SLOTS.map(([k, l]) => `<div class="${(x.slots || []).includes(k) ? 'hit' : ''}">${icon(k)}${l}</div>`).join('')}</div>
    <p style="font-size:14px">${esc([x.fasted ? `Take ${x.fasted}.` : '', x.timingNotes].filter(Boolean).join(' ') || 'No timing guidance yet.')}</p></section>
  <section class="psec" id="sec-Dosing"><h2>Dosing &amp; protocols</h2>
    ${span.length ? `<div class="range"><div class="rbar">${rng.low != null ? `<div class="rmark" style="left:${pos(rng.low)}%"></div>` : ''}${rng.typical != null ? `<div class="rmark" style="left:${pos(rng.typical)}%;width:3px"></div>` : ''}${rng.high != null ? `<div class="rmark" style="left:${pos(rng.high)}%"></div>` : ''}</div><div class="rlabels"><span>${rng.low != null ? 'low ' + fmt(rng.low) + ' ' + esc(rng.unit) : ''}</span><span>${rng.typical != null ? 'typical ' + fmt(rng.typical) + ' ' + esc(rng.unit) : ''}</span><span>${rng.high != null ? 'high ' + fmt(rng.high) + ' ' + esc(rng.unit) : ''}</span></div></div>` : ''}
    <div class="card" style="margin-top:10px">${(x.dosing?.protocols || []).map(p => `<div class="proto"><b>${esc(p.name || 'Protocol')}</b><span class="src ${p.tier}">${esc(BASIS_LABEL[p.tier] || p.tier)}</span><small>${esc(p.detail)}</small></div>`).join('') || '<p class="hint" style="margin:0">No protocols recorded.</p>'}</div>
    <p class="hint" style="margin-top:6px">Label = approved prescribing info. Trial = published human study. Community = practice, not proof.</p></section>
  ${cycleSection(x)}
  ${labsSection(x)}
  <section class="psec" id="sec-Pairing"><h2>Pairing</h2>${ruleHtml || '<p class="hint">No known pairing rules. “No rule” never means safe.</p>'}</section>
  <section class="psec" id="sec-Safety"><h2>Do’s and don’ts</h2><div class="card">
    ${[['Don’t take if', x.safety?.avoidIf], ['Side effects', x.safety?.sideEffects], ['Stop and check if', x.safety?.stopIf], ...(hasLabs(x.labs) ? [] : [['Labs to watch', x.safety?.monitor]])].map(([t, l]) => l?.length ? `<div class="proto"><b>${t}</b><small><ul class="b">${l.map(i => `<li>${esc(i)}</li>`).join('')}</ul></small></div>` : '').join('') || '<p class="hint" style="margin:0">No safety notes recorded.</p>'}</div></section>
  <section class="psec" id="sec-Deepread"><h2>Deep read</h2>${Object.entries(secNames).filter(([k]) => sec[k]).map(([k, t], i) => `<details class="more" ${i === 0 ? 'open' : ''}><summary>${t}</summary>${md(sec[k])}</details>`).join('') || '<p class="hint">Nothing here yet.</p>'}</section>
  <section class="psec" id="sec-Mynotes"><h2>My experience</h2>
    ${(x.notes || []).map(n => `<div class="note"><b>${esc(n.date)}${n.dose ? ' · ' + esc(n.dose) : ''}${n.rating ? ' · ' + '★'.repeat(n.rating) : ''}</b>${esc(n.body)} <button class="x" data-delnote="${esc(n.id)}" aria-label="Delete note">✕</button></div>`).join('')}
    <details class="more"><summary>+ Add an entry</summary>
      <div class="field"><label>What you noticed</label><textarea id="nbody" placeholder="Sleep deeper by week 2, mild water retention…"></textarea></div>
      <div class="btnrow"><div class="field" style="flex:1"><label>Dose</label><input id="ndose" placeholder="e.g. 1 mg nightly"></div><div class="field" style="flex:1"><label>Rating</label><select id="nrate"><option value="">—</option>${[5, 4, 3, 2, 1].map(r => `<option value="${r}">${'★'.repeat(r)}</option>`).join('')}</select></div></div>
      <button class="btn small" data-addnote>Save note</button><p class="hint">Private to you.</p></details></section>
  <section class="psec" id="sec-Sources"><h2>Sources</h2><div class="card">${(x.sources || []).map(s => `<div class="cite"><span>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)}${s.pmid ? ` · <a href="https://pubmed.ncbi.nlm.nih.gov/${esc(s.pmid)}/" target="_blank" rel="noopener noreferrer">PMID ${esc(s.pmid)}</a>` : ''}</span><span class="src ${esc(s.tier)}">${esc(s.tier)}</span></div>`).join('') || '<p class="hint" style="margin:0">No sources yet.</p>'}
    <div class="cite hint"><span>Version ${x.version} · updated ${ago(x.updatedAt)}${x.updatedBy ? ' by ' + esc(x.updatedBy.split(':').slice(2).join(':') || x.updatedBy) : ''}</span><a href="#" data-history>History</a></div></div>
    <div id="hist"></div>
    ${canPropose() ? `<div class="btnrow" style="margin-top:10px"><button class="btn ghost small" data-edit>${isOwner() ? 'Edit profile' : 'Suggest an edit'}</button>${isOwner() ? '<button class="btn ghost small" data-hide>Hide from library</button>' : ''}</div>` : ''}</section>
  <div class="cta">${addWide(x.id)}<a class="btn ghost" href="#/stack">Open stack</a></div>
  </div><div class="rail">${facts}
    ${(x.safety?.monitor || []).length || hasLabs(x.labs) ? `<div class="card" style="margin-top:10px"><div class="label" style="margin-top:0">Labs to watch</div>${(x.safety?.monitor || []).length ? `<div class="meta">${x.safety.monitor.map(m => `<span class="m">${esc(m)}</span>`).join('')}</div>` : ''}${hasLabs(x.labs) ? '<button class="btn ghost small" style="width:100%;margin-top:8px" data-jump="sec-Labs">Full ranges and how to track</button>' : ''}</div>` : ''}</div></div>`;
}

// ---- edit form (owner edits directly; editor's edit becomes a proposal)
const linesOf = (a) => (a || []).join('\n');
const pipeOf = (rows, keys) => (rows || []).map(r => keys.map(k => r[k] ?? '').join(' | ')).join('\n');
const fromLines = (s) => s.split('\n').map(x => x.trim()).filter(Boolean);
const fromPipes = (s, keys) => fromLines(s).map(l => { const p = l.split('|').map(x => x.trim()); return Object.fromEntries(keys.map((k, i) => [k, i === keys.length - 1 ? p.slice(i).join(' | ') : (p[i] ?? '')])); });
const EFF_SET = new Set(['better', 'worse', 'mixed']);
const CHG_SET = new Set(['up', 'down', 'either']);
const BAS_SET = new Set(['label', 'trial', 'community', 'expected']);
const markerPipeOf = (rows, nameKey) => (rows || []).map(r => {
  const hasExt = r.standard || r.ideal || r.acceptable || r.concern || r.track || (nameKey === 'metric' && r.effect);
  if (!hasExt) return [r[nameKey] ?? '', r.change ?? '', r.note ?? '', r.basis ?? ''].join(' | ');
  const mid = nameKey === 'metric'
    ? [r.effect ?? '', r.standard ?? '', r.ideal ?? '', r.acceptable ?? '', r.concern ?? '', r.track ?? '']
    : [r.standard ?? '', r.ideal ?? '', r.acceptable ?? '', r.concern ?? '', r.track ?? ''];
  return [r[nameKey] ?? '', r.change ?? '', ...mid, r.note ?? '', r.basis ?? ''].join(' | ');
}).join('\n');
const markersFromPipes = (text, nameKey) => fromLines(text).map(l => {
  const p = l.split('|').map(x => x.trim());
  const isBio = nameKey === 'metric';
  let change = 'either', effect = '', standard = '', ideal = '', acceptable = '', concern = '', track = '', note = '', basis = 'expected';
  if (p.length <= 4) {
    change = p[1] || 'either';
    note = p[2] ?? '';
    basis = p[3] || 'expected';
  } else if (isBio && p.length === 5 && EFF_SET.has((p[2] || '').toLowerCase())) {
    change = p[1] || 'either';
    effect = p[2].toLowerCase();
    note = p[3] ?? '';
    basis = p[4] || 'expected';
  } else if (isBio && p.length >= 10) {
    change = p[1] || 'either';
    effect = p[2] ?? '';
    [standard, ideal, acceptable, concern, track] = [p[3] ?? '', p[4] ?? '', p[5] ?? '', p[6] ?? '', p[7] ?? ''];
    note = p.slice(8, -1).join(' | ');
    basis = p[p.length - 1] || 'expected';
  } else if (isBio && p.length === 9) {
    change = p[1] || 'either';
    if (p[2] === '' || EFF_SET.has((p[2] || '').toLowerCase())) {
      effect = p[2] ?? '';
      [standard, ideal, acceptable, concern] = [p[3] ?? '', p[4] ?? '', p[5] ?? '', p[6] ?? ''];
      note = p[7] ?? '';
      basis = p[8] || 'expected';
    } else {
      [standard, ideal, acceptable, concern, track] = [p[2] ?? '', p[3] ?? '', p[4] ?? '', p[5] ?? '', p[6] ?? ''];
      note = p[7] ?? '';
      basis = p[8] || 'expected';
    }
  } else if (!isBio && p.length >= 9) {
    change = p[1] || 'either';
    [standard, ideal, acceptable, concern, track] = [p[2] ?? '', p[3] ?? '', p[4] ?? '', p[5] ?? '', p[6] ?? ''];
    note = p.slice(7, -1).join(' | ');
    basis = p[p.length - 1] || 'expected';
  } else if (p.length >= 8) {
    change = p[1] || 'either';
    if (isBio && EFF_SET.has((p[2] || '').toLowerCase())) {
      effect = p[2].toLowerCase();
      [standard, ideal, acceptable, concern] = [p[3] ?? '', p[4] ?? '', p[5] ?? '', p[6] ?? ''];
      note = p[7] ?? '';
    } else {
      [standard, ideal, acceptable, concern] = [p[2] ?? '', p[3] ?? '', p[4] ?? '', p[5] ?? ''];
      note = p[6] ?? '';
      basis = p[7] || 'expected';
    }
  } else {
    change = p[1] || 'either';
    const lastLow = (p[p.length - 1] || '').toLowerCase();
    const hasTailBasis = BAS_SET.has(lastLow);
    if (hasTailBasis) basis = lastLow;
    const mid = hasTailBasis ? p.slice(2, -1) : p.slice(2);
    if (isBio && EFF_SET.has((mid[0] || '').toLowerCase())) effect = mid.shift().toLowerCase();
    [standard = '', ideal = '', acceptable = '', concern = '', note = ''] = mid;
  }
  const chgLow = change.toLowerCase(), basLow = basis.toLowerCase(), effLow = effect.toLowerCase();
  const out = { [nameKey]: p[0] ?? '', change: CHG_SET.has(chgLow) ? chgLow : 'either' };
  if (isBio && EFF_SET.has(effLow)) out.effect = effLow;
  if (standard) out.standard = standard;
  if (ideal) out.ideal = ideal;
  if (acceptable) out.acceptable = acceptable;
  if (concern) out.concern = concern;
  if (track) out.track = track;
  out.note = note;
  out.basis = BAS_SET.has(basLow) ? basLow : 'expected';
  return out;
});
function editView(x) {
  const q = x.quick || {}, r = x.dosing?.range || {}, ped = x.ped || {}, f = (id, label, val, ta) => `<div class="field"><label>${label}</label>${ta ? `<textarea id="${id}" rows="${ta}">${esc(val)}</textarea>` : `<input id="${id}" value="${esc(val)}">`}</div>`;
  const sel = (id, label, opts, cur) => `<div class="field"><label>${label}</label><select id="${id}">${opts.map(o => `<option value="${o}" ${o === cur ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
  return `<h1 class="h">${isOwner() ? 'Edit' : 'Suggest an edit to'} ${esc(x.name)}</h1>
  ${!isOwner() ? '<div class="banner bg-blu">Your edit goes to the owner’s review inbox.</div>' : ''}
  ${f('e_name', 'Name', x.name)}<div class="field"><label>Tab</label><select id="e_cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  ${f('e_alias', 'Other names (one per line)', linesOf(x.aliases), 2)}${f('e_summary', 'Summary', x.summary, 3)}
  <div class="field"><label>Goals</label><div class="chips" style="flex-wrap:wrap">${(S.me.goals || []).map(g => `<label class="chip"><input type="checkbox" class="e_goal" value="${esc(g)}" ${(x.goals || []).includes(g) ? 'checked' : ''}> ${esc(g)}</label>`).join('')}</div></div>
  ${f('e_use', 'Use cases (one per line; start a line with "skip:" for when to skip)', (x.useCases || []).map(u => (u.kind === 'skip' ? 'skip: ' : '') + u.text).join('\n'), 3)}
  <div class="field"><label>Evidence</label><select id="e_ev">${['Label', 'Strong trials', 'Trials', 'Early human', 'Animal', 'Anecdotal'].map(e => `<option ${x.evidence === e ? 'selected' : ''}>${e}</option>`).join('')}</select> <label style="display:inline;text-transform:none;font:13px var(--sans)"><input type="checkbox" id="e_ro" ${x.researchOnly ? 'checked' : ''}> No approved human use</label></div>
  <div class="grid2">${f('e_hl', 'Half-life', q.halfLife)}${f('e_route', 'Route', q.route)}${f('e_bt', 'Best time', q.bestTime)}${f('e_td', 'Typical dose', q.typicalDose)}${f('e_cy', 'Cycle', q.cycle)}${f('e_sto', 'Storage', q.storage)}</div>
  <div class="field"><label>Time slots</label><div class="chips" style="flex-wrap:wrap">${SLOTS.map(([k, l]) => `<label class="chip"><input type="checkbox" class="e_slot" value="${k}" ${(x.slots || []).includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
  <div class="field"><label>Fasting</label><select id="e_fast">${['', 'fasted', 'with food', 'either'].map(v => `<option ${x.fasted === v ? 'selected' : ''} value="${v}">${v || '—'}</option>`).join('')}</select></div>
  ${f('e_tn', 'Timing notes', x.timingNotes, 2)}
  <div class="grid2">${f('e_rl', 'Dose low', r.low ?? '')}${f('e_rt', 'Dose typical', r.typical ?? '')}${f('e_rh', 'Dose high', r.high ?? '')}${f('e_ru', 'Unit', r.unit ?? '')}</div>
  ${f('e_pro', 'Protocols — name | detail | tier (label, trial, community)', pipeOf(x.dosing?.protocols, ['name', 'detail', 'tier']).replace(/ \| (label|trial|community|mine)$/gm, ' | $1'), 4)}
  ${f('e_avoid', 'Don’t take if (one per line)', linesOf(x.safety?.avoidIf), 3)}${f('e_side', 'Side effects', linesOf(x.safety?.sideEffects), 3)}${f('e_stop', 'Stop and check if', linesOf(x.safety?.stopIf), 2)}${f('e_mon', 'Labs to watch', linesOf(x.safety?.monitor), 2)}
  <div class="label" style="margin-top:18px">Labs &amp; tracking</div>
  <p class="hint">Marker lines: 4-col (name | up/down/either | note | basis) or 9-col with ranges &amp; tracking (name | change | standard | ideal | acceptable | concern | track | note | basis). Biometrics 10-col adds effect (better/worse/mixed) after change. Legacy 8/9-col lines also work. One per line.</p>
  ${f('e_li', 'Blood markers — improves', markerPipeOf(x.labs?.improves, 'marker'), 3)}${f('e_lw', 'Blood markers — worsens / watch', markerPipeOf(x.labs?.worsens, 'marker'), 3)}
  ${f('e_lb', 'Biometrics to track', markerPipeOf(x.labs?.biometrics, 'metric'), 3)}
  ${f('e_lbase', 'Test before starting (one per line)', linesOf(x.labs?.baseline), 2)}${f('e_lre', 'Recheck when', x.labs?.retest || '')}
  ${f('e_lok', 'Working / genuine signals (one per line)', linesOf(x.labs?.working), 2)}${f('e_lfake', 'Fake, underdosed or swapped signs (one per line)', linesOf(x.labs?.fakeSigns), 2)}${f('e_lno', 'Not working / when to adjust or stop (one per line)', linesOf(x.labs?.notWorking), 2)}
  <div class="label" style="margin-top:18px">Cycle</div>
  <div class="grid2">${sel('e_cp', 'Pattern', ['continuous', 'cycled', 'course', 'as-needed', 'unknown'], x.cycle?.pattern || 'unknown')}${sel('e_cc', 'Can run constantly?', ['yes', 'no', 'with caveats', 'unknown'], x.cycle?.continuous || 'unknown')}
  ${f('e_con', 'On (e.g. 12 weeks)', x.cycle?.on || '')}${f('e_coff', 'Off (e.g. 4 weeks)', x.cycle?.off || '')}</div>
  ${f('e_cwhy', 'Why', x.cycle?.why || '', 2)}${f('e_cnotes', 'Cycle notes', x.cycle?.notes || '', 2)}${sel('e_cb', 'How solid is the cycle advice?', ['label', 'trial', 'community', 'expected'], x.cycle?.basis || 'expected')}
  <details class="more" ${hasPed(ped) || x.category === 'trt' ? 'open' : ''} style="margin:14px 0"><summary>PED profile (TRT &amp; PEDs)</summary>
    ${f('e_ped_cls', 'Class (e.g. Testosterone derivative, DHT derivative, 19-nor derivative, SARM, Ancillary)', ped.class || '')}
    <div class="grid2">${f('e_ped_ana', 'Anabolic rating (blank if non-anabolic)', ped.anabolic ?? '')}${f('e_ped_and', 'Androgenic rating (blank if non-anabolic)', ped.androgenic ?? '')}</div>
    ${f('e_ped_rn', 'Ratio note (Hershberger assay vs real-world caveat)', ped.ratioNote || '', 2)}
    <div class="grid2">${f('e_ped_arom', 'Aromatization', ped.aromatizes || '')}${f('e_ped_5a', '5α-Reduction', ped.fiveAlpha || '')}${f('e_ped_prog', 'Progestogenic', ped.progestogenic || '')}${f('e_ped_hep', 'Hepatotoxicity / C17aa', ped.hepatotoxic || '')}</div>
    ${f('e_ped_pair', 'Common pairings — compound | id (optional) | role | note', pipeOf(ped.commonPairings, ['compound', 'id', 'role', 'note']), 3)}
    ${f('e_ped_anc', 'Countering side effects — side effect | medicine / ancillary | note', pipeOf(ped.ancillaries, ['sideEffect', 'medicine', 'note']), 3)}
    ${f('e_ped_nm', 'Never mix with — compound | id (optional) | why', pipeOf(ped.neverMix, ['compound', 'id', 'why']), 3)}
    ${f('e_ped_ex', 'Extra forum & harm-reduction notes (one per line)', linesOf(ped.extraNotes), 3)}
  </details>
  ${f('e_pairs', 'Pairs — compound id or name | tier (red, amb, blu, grn) | title | why', pipeOf(x.pairs, ['with', 'tier', 'title', 'why']), 4)}
  ${['mechanism', 'whatToExpect', 'science', 'reports', 'dosingDetail', 'stacking', 'faq'].map(k => f('e_s_' + k, k.replace(/([A-Z])/g, ' $1'), x.sections?.[k], 4)).join('')}
  ${f('e_src', 'Sources — title | pmid | url | tier (label, trial, review, animal, lab, community, vault)', pipeOf(x.sources, ['title', 'pmid', 'url', 'tier']), 4)}
  <div class="field"><label>Research status</label><select id="e_rs">${['complete', 'partial', 'needs_research'].map(v => `<option ${x.researchStatus === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  ${f('e_why', 'What did you change? (shows in history)', '')}
  <div class="btnrow"><button class="btn" data-saveedit>${isOwner() ? 'Save new version' : 'Send for review'}</button><button class="btn ghost" data-canceledit>Cancel</button></div>`;
}
function readEdit(x) {
  const v = (id) => document.getElementById(id).value.trim(), n = (id) => (v(id) === '' ? null : Number(v(id)));
  const sections = {}; for (const k of ['mechanism', 'whatToExpect', 'science', 'reports', 'dosingDetail', 'stacking', 'faq']) sections[k] = document.getElementById('e_s_' + k).value;
  return { name: v('e_name'), category: v('e_cat'), aliases: fromLines(v('e_alias')), summary: v('e_summary'),
    goals: [...document.querySelectorAll('.e_goal:checked')].map(i => i.value), useCases: fromLines(v('e_use')).map(l => /^skip:/i.test(l) ? { kind: 'skip', text: l.replace(/^skip:\s*/i, '') } : { kind: 'use', text: l }),
    evidence: v('e_ev'), researchOnly: document.getElementById('e_ro').checked,
    quick: { halfLife: v('e_hl'), route: v('e_route'), bestTime: v('e_bt'), typicalDose: v('e_td'), cycle: v('e_cy'), storage: v('e_sto') },
    slots: [...document.querySelectorAll('.e_slot:checked')].map(i => i.value), fasted: v('e_fast'), timingNotes: v('e_tn'),
    dosing: { range: { low: n('e_rl'), typical: n('e_rt'), high: n('e_rh'), unit: v('e_ru') }, protocols: fromPipes(v('e_pro'), ['name', 'detail', 'tier']).map(p => ({ ...p, tier: (p.tier || 'community').toLowerCase() })) },
    safety: { avoidIf: fromLines(v('e_avoid')), sideEffects: fromLines(v('e_side')), stopIf: fromLines(v('e_stop')), monitor: fromLines(v('e_mon')) },
    pairs: fromPipes(v('e_pairs'), ['with', 'tier', 'title', 'why']), sections, sources: fromPipes(v('e_src'), ['title', 'pmid', 'url', 'tier']).map(s => ({ ...s, tier: (s.tier || 'community').toLowerCase() })),
    labs: { improves: markersFromPipes(v('e_li'), 'marker'), worsens: markersFromPipes(v('e_lw'), 'marker'), biometrics: markersFromPipes(v('e_lb'), 'metric'),
      baseline: fromLines(v('e_lbase')), retest: v('e_lre'), working: fromLines(v('e_lok')), fakeSigns: fromLines(v('e_lfake')), notWorking: fromLines(v('e_lno')) },
    cycle: { pattern: v('e_cp'), continuous: v('e_cc'), on: v('e_con'), off: v('e_coff'), why: v('e_cwhy'), notes: v('e_cnotes'), basis: v('e_cb') },
    ped: { class: v('e_ped_cls'), anabolic: n('e_ped_ana'), androgenic: n('e_ped_and'), ratioNote: v('e_ped_rn'),
      aromatizes: v('e_ped_arom'), fiveAlpha: v('e_ped_5a'), progestogenic: v('e_ped_prog'), hepatotoxic: v('e_ped_hep'),
      commonPairings: fromPipes(v('e_ped_pair'), ['compound', 'id', 'role', 'note']),
      ancillaries: fromPipes(v('e_ped_anc'), ['sideEffect', 'medicine', 'note']),
      neverMix: fromPipes(v('e_ped_nm'), ['compound', 'id', 'why']),
      extraNotes: fromLines(v('e_ped_ex')) },
    researchStatus: v('e_rs'), baseVersion: x.version, changeSummary: v('e_why') || 'Edited in the app' };
}
function newView() {
  return `<h1 class="h">Add a compound</h1><p class="hint">Start with a name and tab. ${S.me?.researchReady ? 'Then press “Research it with AI” on the new profile, or ask' : 'Then ask'} any connected AI to research it into the hub.</p>
  <div class="field"><label>Name</label><input id="n_name" placeholder="e.g. Pinealon"></div>
  <div class="field"><label>Tab</label><select id="n_cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
  <div class="field"><label>One-line summary (optional)</label><input id="n_sum"></div>
  <button class="btn" data-create>${isOwner() ? 'Create profile' : 'Send for review'}</button>`;
}

function stackView() {
  const st = S.stack, items = stackItems(), ch = S.check, red = (ch?.rules || []).filter(x => x.tier === 'red').length, sched = {};
  for (const i of items) { const s = i.slot || i.c.slots?.[0] || 'any'; (sched[SLOTS.some(([k]) => k === s) ? s : 'any'] ??= []).push(i); }
  const goalFit = { Recomp: ['Fat loss', 'Muscle'] }[st?.goal] ?? [st?.goal];
  const sugg = S.items.filter(x => !inStack(x.id) && (x.goals || []).some(g => goalFit.includes(g))).slice(0, 4);
  return `<div class="strip-h"><h1 class="h">My current stack</h1>${S.stacks.length > 1 ? `<select id="pickstack" aria-label="Switch stack">${S.stacks.map(s => `<option value="${esc(s.id)}" ${s.id === st?.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}</div>
  <section class="strip big">${rack(items, 'Your shelf is empty. Tap + on any compound you are taking and it lands here.')}
    ${items.length ? '' : '<div class="btnrow"><a class="btn" href="#/library/peptides">Browse the library</a><a class="btn ghost" href="#/peds">Open the PEDs guide</a></div>'}</section>
  ${red ? `<button class="alert" data-jump="checks"><b>${red === 1 ? '1 pair here should not be mixed' : `${red} pairs here should not be mixed`}</b><span>See checks</span></button>` : ''}
  <div class="stackgrid"><div>
  <h2>${items.length ? `${items.length} compound${items.length === 1 ? '' : 's'} by time of day` : 'Your day'}</h2>
  ${items.length ? `<div class="day">${SLOTS.filter(([k]) => sched[k]).map(([k, l]) => `<section class="slot"><h3>${icon(k)}${l}</h3>${sched[k].map(it => `<div class="sitem"><span class="mini ${toneOf(it.c)}">${thumbOf(it.c)}</span><div class="grow"><a href="${hrefOf(it.id)}">${esc(it.c.name)}</a><input data-dose="${esc(it.id)}" aria-label="Dose for ${esc(it.c.name)}" value="${esc(it.dose)}" placeholder="Your dose${it.c.typicalDose ? `, typical ${esc(it.c.typicalDose)}` : ''}"></div><button class="x" data-toggle="${esc(it.id)}" aria-label="Remove ${esc(it.c.name)} from my current stack">${icon('close')}</button></div>`).join('')}</section>`).join('')}</div>` : '<p class="hint">Compounds sort themselves into morning, training, meals and bedtime once you add them.</p>'}
  </div><div>
  <h2 id="checks">Checks</h2>
  ${ch ? `<div class="sum">${pills(ch.counts)}</div>${ch.rules.map(r => `<div class="pair bg-${r.tier}"><span class="tg">${TIER[r.tier]}</span><div><b>${esc([r.aName, r.bName || r.bLabel].filter(Boolean).join(' + '))}: ${esc(r.title)}${r.personal ? ' <i>(your rule)</i>' : ''}</b>${esc(r.why)}${r.fix ? `<br><i>${esc(r.fix)}</i>` : ''}</div></div>`).join('')}
    ${ch.monitor.length ? `<h2>Labs to watch</h2><div class="meta">${ch.monitor.map(m => `<span class="m">${esc(m)}</span>`).join('')}</div>` : ''}` : items.length ? '<p class="hint"><span class="spin"></span>Checking…</p>' : '<p class="hint">Warnings and good pairings show up here.</p>'}
  <div class="btnrow" style="margin-top:16px"><button class="btn" data-assess ${!items.length || S.busy.assess ? 'disabled' : ''}>${S.busy.assess ? '<span class="spin"></span>AI is reviewing…' : 'Assess with AI'}</button></div>
  ${!S.me?.aiReady ? '<p class="hint">AI review switches on once an AI key is connected (see Access). The checks above work without it.</p>' : S.busy.assess ? '<p class="hint">Usually 1–2 minutes. Keep this screen open.</p>' : ''}
  ${S.review ? reviewView(S.review) : ''}
  <h2>Goal</h2><div class="chips wrap">${GOAL_STACKS.map(g => `<button class="chip ${st?.goal === g ? 'on' : ''}" aria-pressed="${st?.goal === g}" data-sgoal="${esc(g)}">${esc(g)}</button>`).join('')}</div>
  ${sugg.length ? `<h2>Others tagged ${esc((st?.goal || '').toLowerCase())}</h2>${sugg.map(x => `<div class="sitem"><span class="mini ${toneOf(x)}">${thumbOf(x)}</span><div class="grow"><a href="${hrefOf(x.id)}">${esc(x.name)}</a><small>${esc(x.evidence || '')}</small></div>${addBtn(x.id)}</div>`).join('')}` : ''}
  <div class="btnrow" style="margin-top:20px"><button class="btn ghost small" data-newstack>Save a copy as a new stack</button>${S.stacks.length > 1 ? '<button class="btn ghost small" data-delstack>Delete this stack</button>' : ''}</div>
  </div></div>`;
}
function reviewView(rv) {
  const p = rv.primary ?? (rv.claude ? { by: 'Claude', ...rv.claude } : null); const r = p?.review; if (!r) return '';
  const V = { fix_first: 'Fix before starting', workable_with_changes: 'Workable, with changes', coherent: 'Coherent stack' };
  const li = (a) => (a || []).map(i => `<li><b>${esc(i.title)}:</b> ${esc(i.why)}</li>`).join('') || '<li>—</li>';
  const g = rv.second;
  return `<div class="aibox"><span class="hint">${esc(p.by)} · ${esc(p.model)} · ${ago(rv.at)} · goal ${esc(rv.goal)}</span>
  <h2>${V[r.verdict] || 'Review'}</h2><p style="margin:0;color:var(--ink2)">${esc(r.headline)}</p>
  ${r.highRisk ? `<div class="pair bg-red" style="margin-top:8px"><span class="tg">High risk</span><div>${esc(r.highRiskWhy)} Take this to a clinician before acting.</div></div>` : ''}
  <div class="label">Change</div><ol>${li(r.change)}</ol><div class="label">Keep</div><ol>${li(r.keep)}</ol><div class="label">Consider</div><ol>${li(r.consider)}</ol>
  ${r.schedule?.length ? `<div class="label">Suggested schedule</div><ol>${r.schedule.map(s => `<li><b>${esc(s.when)}:</b> ${esc(s.what)}</li>`).join('')}</ol>` : ''}
  ${r.monitor?.length ? `<div class="label">Monitor</div><div class="meta">${r.monitor.map(m => `<span class="m">${esc(m)}</span>`).join('')}</div>` : ''}
  ${r.questions?.length ? `<div class="label">To sharpen this, it needs</div><ol>${r.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ol>` : ''}
  <div class="pair ${g?.status === 'ok' ? (g.disagreements?.length || g.missed?.length ? 'bg-amb' : 'bg-grn') : 'bg-blu'}" style="margin-top:10px"><span class="tg">Second opinion</span><div>${g?.status === 'ok'
    ? `<b>${esc(g.by || 'Gemini')} agrees on ${g.agrees} of ${g.total} points</b>${(g.disagreements || []).map(d => `<br>Disagrees: ${esc(d.point)} — ${esc(d.why)}`).join('')}${(g.missed || []).map(m => `<br>Missed: ${esc(m)}`).join('')}`
    : esc(g?.note || 'No second opinion.')}</div></div>
  <p class="hint" style="margin:8px 0 0">Suggestions only. Nothing changes in your stack, Protocol-OS or STATE unless you do it.</p></div>`;
}

function inboxView(items) {
  const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v, null, 1));
  return `<h1 class="h">Review inbox</h1><p class="hint">AI tools and editors draft changes here. Nothing is live until you approve. Every version is kept.</p>
  ${items.map(p => {
    let body = '';
    if (p.kind === 'update') { const keys = Object.keys(p.payload).filter(k => !['baseVersion', 'changeSummary'].includes(k));
      body = keys.map(k => { const before = p.current?.[k], after = p.payload[k]; if (JSON.stringify(before) === JSON.stringify(after)) return ''; return `<div class="k">${esc(k)}</div>${before !== undefined && before !== '' ? `<del>${esc(show(before)).slice(0, 1500)}</del>` : ''}<ins>${esc(show(after)).slice(0, 2500)}</ins>`; }).join('') || '<i>No visible changes.</i>'; }
    else if (p.kind === 'create') body = `<div class="k">New profile · ${esc(CATS[p.payload.category] || p.payload.category)}</div><ins><b>${esc(p.payload.name)}</b> — ${esc(p.payload.summary || '')}\nEvidence: ${esc(p.payload.evidence || '?')} · ${(p.payload.sources || []).length} sources · ${(p.payload.dosing?.protocols || []).length} protocols</ins>`;
    else body = `<div class="k">Pairing rule</div><ins>${esc(p.payload.a)} + ${esc(p.payload.b || '—')} → ${esc(TIER[p.payload.tier] || p.payload.tier)}: ${esc(p.payload.title)}\n${esc(p.payload.why)}</ins>`;
    return `<div class="card"><div class="rowx"><span class="av">${esc((p.actor.label || '?')[0])}</span><div class="grow"><div class="ctitle">${esc(p.summary || p.kind)}</div><div class="caka">${esc(p.actor.label)} · ${ago(p.createdAt)}${p.compoundId ? ` · <a href="#/c/${esc(p.compoundId)}">${esc(S.byId[p.compoundId]?.name || p.compoundId)}</a>` : ''}</div></div></div>
      <div class="diff">${body}</div><div class="btnrow"><button class="btn small" data-decide="${p.id}" data-d="approve">Approve</button><button class="btn ghost small" data-decide="${p.id}" data-d="reject">Reject</button></div></div>`;
  }).join('') || '<div class="card empty">All clear ✓</div>'}`;
}

async function accessView() {
  const own = isOwner();
  const [pk, people, ai] = await Promise.all([api('/api/passkeys'), own ? api('/api/people') : null, own ? api('/api/ai') : null]);
  const kinds = { 'claude-code': 'Claude Code (Mac)', codex: 'Codex / GPT (Mac)', gemini: 'Gemini CLI', 'claude-web': 'claude.ai', chatgpt: 'ChatGPT', script: 'Other script' };
  return `<h1 class="h">${own ? 'Access & AI' : 'Account'}</h1>
  ${own ? `<div class="label" style="margin-top:0">People</div><div class="card">${people.items.map(u => `<div class="acct"><span class="av">${esc(u.name[0])}</span><div class="grow"><b>${esc(u.name)}</b><div class="caka">${u.role}${u.disabledAt ? ' · switched off' : ''} · ${u.passkeys} passkey${u.passkeys === 1 ? '' : 's'}${u.lastSeen ? ' · seen ' + ago(u.lastSeen) : ''}</div></div>
      ${u.role === 'owner' ? '' : `<select data-role="${u.id}"><option value="viewer" ${u.role === 'viewer' ? 'selected' : ''}>Viewer</option><option value="editor" ${u.role === 'editor' ? 'selected' : ''}>Editor</option></select><button class="x" data-disable="${u.id}" data-on="${u.disabledAt ? 1 : 0}" title="${u.disabledAt ? 'Switch back on' : 'Switch off'}">${u.disabledAt ? '↺' : '⏻'}</button>`}</div>`).join('')}
    ${people.invites.map(i => `<div class="acct"><span class="av" style="background:var(--muted)">✉︎</span><div class="grow"><b>${esc(i.name)}</b><div class="caka">invite pending · ${i.role} · expires ${i.expiresAt.slice(0, 10)}</div></div><button class="x" data-cancelinv="${i.id}">✕</button></div>`).join('')}</div>
    <details class="more" style="margin-top:8px"><summary>+ Invite someone</summary><div class="btnrow"><div class="field" style="flex:2"><label>Their name</label><input id="i_name"></div><div class="field" style="flex:1"><label>Role</label><select id="i_role"><option value="viewer">Viewer</option><option value="editor">Editor</option></select></div></div>
      <p class="hint">Viewer: reads the library, keeps private stacks and notes. Editor: also suggests edits (they land in your inbox). Nobody sees your personal data.</p><button class="btn small" data-invite>Create invite link</button><div id="i_out"></div></details>
  <div class="label">AI tools · each has its own key you can switch off</div><div class="card">${ai.items.filter(g => !g.revoked_at).map(g => `<div class="acct"><span class="av" style="background:#4A5568">${esc(g.label[0])}</span><div class="grow"><b>${esc(g.label)}</b><div class="caka">${esc(kinds[g.client_kind] || g.client_kind)} · ${g.scopes.join(', ')} · ${g.last_used_at ? 'used ' + ago(g.last_used_at) : 'never used'}</div></div><button class="btn ghost small" data-revoke="${g.id}">Revoke</button></div>`).join('') || '<p class="hint" style="margin:0">No AI tools connected yet.</p>'}</div>
    <details class="more" style="margin-top:8px"><summary>+ Connect an AI tool</summary>
      <div class="field"><label>Tool</label><select id="g_kind">${Object.entries(kinds).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="field"><label>Permissions</label>${[['read', 'Read the library (always)'], ['personal', 'See my stacks, notes and old shelf labels; add notes'], ['propose', 'Draft changes into my inbox'], ['write', 'Edit profiles directly (skips the inbox)']].map(([k, l]) => `<label style="display:block;text-transform:none;font:14px var(--sans);letter-spacing:0;color:var(--ink);margin:4px 0"><input type="checkbox" class="g_scope" value="${k}" ${k === 'read' ? 'checked disabled' : k === 'write' ? '' : 'checked'}> ${l}</label>`).join('')}</div>
      <button class="btn small" data-grant>Create key</button><div id="g_out"></div>
      <p class="hint">claude.ai and ChatGPT: add a custom connector with the address <b>${esc(location.origin)}/mcp</b> and sign in with your passkey when asked; no key needed.</p></details>` : ''}
  <div class="label">My passkeys</div><div class="card">${pk.items.map(k => `<div class="acct"><span class="av" style="background:var(--muted)">🔑</span><div class="grow"><b>${esc(k.label)}</b><div class="caka">added ${k.createdAt.slice(0, 10)}${k.lastUsedAt ? ' · used ' + ago(k.lastUsedAt) : ''}</div></div>${pk.items.length > 1 ? `<button class="x" data-delpk="${esc(k.id)}">✕</button>` : ''}</div>`).join('')}</div>
  <div class="btnrow" style="margin-top:8px"><button class="btn ghost small" data-addpk>Add a passkey on this device</button><button class="btn ghost small" data-devlink>Link another device</button></div><div id="d_out"></div>
  <div class="label">AI review</div><div class="card"><p style="margin:0">${S.me.claudeReady ? '✓ Claude leads “Assess with AI”; GPT gives the second opinion.' : S.me.aiReady ? '✓ “Assess with AI” is on: GPT leads the review; Gemini tries a second opinion (your Gemini key is on Google’s free tier, so it sometimes can’t answer). Adding a Claude key makes Claude the lead, GPT the second opinion, and switches on “Research it with AI”.' : 'AI review is not connected.'}</p></div>
  <div class="label">My data</div><div class="btnrow"><a class="btn ghost small" href="/api/export" download>Export everything (JSON)</a><button class="btn ghost small" data-logout>Sign out</button></div>`;
}
function setupSnippet(kind, token) {
  const url = `${location.origin}/mcp`;
  if (kind === 'claude-code') return `claude mcp add --transport http wellness-hub ${url} --header "Authorization: Bearer ${token}"`;
  if (kind === 'codex') return `# ~/.codex/config.toml\n[mcp_servers.wellness-hub]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${token}" }`;
  if (kind === 'gemini') return `# ~/.gemini/settings.json → "mcpServers"\n"wellness-hub": { "httpUrl": "${url}", "headers": { "Authorization": "Bearer ${token}" } }`;
  return `URL: ${url}\nHeader: Authorization: Bearer ${token}`;
}
async function guidesView(id) {
  if (id) { const g = await api(`/api/guides/${encodeURIComponent(id)}`); return `<a href="#/guides" class="hint">All guides</a><h1 class="h">${esc(g.title)}</h1><div class="card">${md(g.body)}</div>`; }
  const r = await api('/api/guides'); return `<h1 class="h">Guides</h1><div class="list">${r.items.map(g => `<a class="todo" href="#/guides/${esc(g.id)}"><b>${esc(g.title)}</b></a>`).join('')}</div>`;
}

// ---- Visual PEDs Overview (#/peds) (2026-12-20)
const PED_FAMILIES = [
  {
    key: 'test',
    name: 'Testosterone',
    does: 'Provides the baseline male hormone plus estrogen (E2) needed for joints, brain, libido, and steady muscle growth.',
    tradeoff: 'Most convert to estrogen (water retention, gyno risk) or DHT (hair/skin); oral versions add heavy liver load.',
    ids: ['testosterone', 'boldenone', 'methandrostenolone', 'fluoxymesterone'],
  },
  {
    key: 'dht',
    name: 'DHT derivatives',
    does: 'Deliver a lean, dry, vascular look with zero estrogen conversion (and sometimes mild estrogen-blocking effects).',
    tradeoff: 'Zero protection from finasteride for scalp hair, harsher on HDL cholesterol, and dry joints on the oral versions.',
    ids: ['drostanolone', 'methenolone', 'oxandrolone', 'stanozolol', 'oxymetholone', 'dht'],
  },
  {
    key: 'nor19',
    name: '19-nor',
    does: 'Pound-for-pound the strongest injectable mass and recomposition drivers, acting on both androgen and progesterone pathways.',
    tradeoff: 'Deepest mental, sleep, prolactin, and sexual side effects—plus lingering metabolites that break standard PCT for months.',
    ids: ['nandrolone', 'trenbolone'],
  },
  {
    key: 'sarm',
    name: 'SARMs',
    does: 'Non-steroidal pills designed to bind muscle androgen receptors selectively without converting into estrogen or DHT.',
    tradeoff: 'Unapproved for human use, high counterfeit rate, still suppress natural testosterone (crashing E2), and carry liver & lipid risk.',
    ids: ['rad-140', 'lgd-4033'],
  },
  {
    key: 'anc',
    name: 'Support medicines',
    does: 'Non-anabolic medicines that control estrogen, protect testicular function/fertility on cycle, or restart natural testosterone.',
    tradeoff: 'Easy to overuse—crashing estrogen with an AI feels worse than high estrogen, and timing matters after long esters.',
    ids: ['anastrozole', 'enclomiphene', 'hcg', 'hmg', 'gonadorelin'],
  },
];

const PED_META = {
  testosterone:       { short: 'Testosterone',          fam: 'Test',   routeGrp: 'inj',     routeTag: 'Inj / Gel',  potency: 5,  gentle: 1,  risk: 'Baseline',  takeaway: 'The 100:100 ruler and gold-standard base: predictable, dose-linear muscle + healthy E2 when dialed in.' },
  boldenone:          { short: 'Boldenone (EQ)',        fam: 'Test',   routeGrp: 'inj',     routeTag: 'Inj',        potency: 6,  gentle: 5,  risk: 'Moderate',  takeaway: 'Slow, lean mass & endurance—often acts like an aromatase inhibitor and quietly crashes E2 while raising hematocrit.' },
  methandrostenolone: { short: 'Dianabol (Dbol)',       fam: 'Test',   routeGrp: 'oral',    routeTag: 'Oral C17aa', potency: 3,  gentle: 10, risk: 'High',      takeaway: 'Fast wet mass & strength via potent methyl-estradiol, but brings rapid water/BP spikes and real C17aa liver strain.' },
  fluoxymesterone:    { short: 'Halotestin (Halo)',     fam: 'Test',   routeGrp: 'oral',    routeTag: 'Oral C17aa', potency: 13, gentle: 14, risk: 'Extreme',   takeaway: '1900:850 rat score is deceptive—builds very little muscle, hits extreme CNS aggression/strength and severe liver toxicity.' },
  drostanolone:       { short: 'Masteron (Mast)',       fam: 'DHT',    routeGrp: 'inj',     routeTag: 'Inj',        potency: 8,  gentle: 4,  risk: 'Moderate',  takeaway: 'Mild tissue builder that shines for a dry, hard look and masking E2 bloat—tough on hairlines if genetically prone.' },
  methenolone:        { short: 'Primobolan (Primo)',    fam: 'DHT',    routeGrp: 'inj',     routeTag: 'Inj / Oral', potency: 7,  gentle: 2,  risk: 'Moderate',  takeaway: 'Widely viewed as the cleanest injectable add-on; acts like a mild AI (can drop E2) and is heavily counterfeited.' },
  oxandrolone:        { short: 'Anavar (Var)',          fam: 'DHT',    routeGrp: 'oral',    routeTag: 'Oral C17aa', potency: 10, gentle: 3,  risk: 'Moderate',  takeaway: 'Gentlest C17aa oral for lean strength and pumps, yet still tanks HDL cholesterol by 30–50% and is frequently faked.' },
  stanozolol:         { short: 'Winstrol (Winny)',      fam: 'DHT',    routeGrp: 'oral',    routeTag: 'Oral C17aa', potency: 9,  gentle: 11, risk: 'High',      takeaway: 'Rat score (320:30) hides brutal real-world hair shedding, brittle dry joints/tendons, cholestatic liver risk, and crashed HDL.' },
  oxymetholone:       { short: 'Anadrol (Adrol)',       fam: 'DHT',    routeGrp: 'oral',    routeTag: 'Oral C17aa', potency: 2,  gentle: 12, risk: 'Extreme',   takeaway: 'Explosive mass & strength—does not aromatize, yet directly triggers ER gyno (needs SERM, not AI) and severe liver stress.' },
  dht:                { short: 'DHT (Andractim)',       fam: 'DHT',    routeGrp: 'topical', routeTag: 'Topical',    potency: 14, gentle: 6,  risk: 'Moderate',  takeaway: 'Pure 5α-reduced hormone: almost no skeletal-muscle growth (inactivated by 3α-HSD in muscle), mainly androgenic/libido.' },
  nandrolone:         { short: 'Nandrolone (Deca/NPP)', fam: '19-Nor', routeGrp: 'inj',     routeTag: 'Inj',        potency: 4,  gentle: 7,  risk: 'High',      takeaway: 'Classic mass builder with joint comfort—progestogenic sides, mood/ED ("Deca dick"), and metabolites linger 6–18 months.' },
  trenbolone:         { short: 'Trenbolone (Tren)',     fam: '19-Nor', routeGrp: 'inj',     routeTag: 'Inj',        potency: 1,  gentle: 13, risk: 'Extreme',   takeaway: 'Unmatched recomp/nutrient partitioning at a steep price: insomnia, night sweats, paranoia, cardiotoxicity, and ECLIA E2 lab errors.' },
  'rad-140':          { short: 'RAD-140 (Testolone)',   fam: 'SARM',   routeGrp: 'sarm',    routeTag: 'SARM',       potency: 11, gentle: 9,  risk: 'High',      takeaway: 'Strongest oral SARM for dry strength; ratio (90:1) is prostate-selectivity, NOT Test=100. High DILI liver risk & crashes E2 solo.' },
  'lgd-4033':         { short: 'LGD-4033 (Ligandrol)',  fam: 'SARM',   routeGrp: 'sarm',    routeTag: 'SARM',       potency: 12, gentle: 8,  risk: 'High',      takeaway: 'Fuller wet mass SARM; 10:1 selectivity ratio still causes deep HPTA suppression, crashed HDL, and idiosyncratic liver injury.' },
  anastrozole:        { short: 'Anastrozole',           fam: 'Anc',    routeGrp: 'oral',    routeTag: 'Oral' },
  enclomiphene:       { short: 'Enclomiphene',          fam: 'Anc',    routeGrp: 'oral',    routeTag: 'Oral' },
  hcg:                { short: 'HCG',                   fam: 'Anc',    routeGrp: 'inj',     routeTag: 'Inj' },
  hmg:                { short: 'HMG',                   fam: 'Anc',    routeGrp: 'inj',     routeTag: 'Inj' },
  gonadorelin:        { short: 'Gonadorelin',           fam: 'Anc',    routeGrp: 'inj',     routeTag: 'Inj' },
};

const PED_GLOSSARY = [
  ['Anabolic vs. Androgenic', 'Anabolic = muscle/tissue-building pull; Androgenic = masculinizing effects (voice, body/facial hair, acne, scalp shedding, prostate, aggression).'],
  ['Aromatization (Estrogen / E2)', 'Conversion of testosterone-like hormones into estradiol (E2) via the aromatase enzyme—too high causes water/gyno, too low wrecks joints, mood, and bone.'],
  ['DHT (Dihydrotestosterone)', 'A more potent androgen made from testosterone by 5α-reductase; drives dry muscle hardness and libido, plus scalp hair loss, acne, and prostate growth.'],
  ['19-Nor / Progestin', 'Steroids missing the 19th carbon (Nandrolone, Trenbolone) that activate progesterone receptors—raising prolactin, sexual/mental sides, and months-long shutdown.'],
  ['C17aa (Oral Liver Stress)', 'A chemical tweak (17α-alkylation) that lets oral steroids survive digestion—at the cost of liver strain, bile backup (cholestasis), and crashed HDL.'],
  ['HPTA Suppression', 'When external hormones tell your brain (LH/FSH) to shut off natural testosterone and sperm production, shrinking the testes until cleared and restarted.'],
  ['PCT vs. Blast & Cruise', 'PCT uses SERMs (like Enclomiphene) after a cycle to restart natural T; Blast & Cruise drops back to a TRT maintenance dose instead of coming completely off.'],
  ['LC-MS/MS Bloodwork', 'High-precision mass-spectrometry lab testing that avoids false readings—essential for sensitive E2 and when Trenbolone or Nandrolone is in your system.'],
];

const PED_BLUEPRINTS = [
  {
    title: 'TRT / Baseline',
    tag: 'Foundation',
    compounds: [['Testosterone', 'testosterone']],
    ratio: '80–160 mg/wk split 2×/wk (or EOD) to keep peaks smooth and E2 steady.',
    watch: 'Check hematocrit, BP, lipids, and LC-MS/MS E2 at week 6–8 before touching any AI.',
  },
  {
    title: 'Lean / Dry Recomp',
    tag: 'Low-Water',
    compounds: [['Testosterone', 'testosterone'], ['Primobolan', 'methenolone'], ['or Masteron', 'drostanolone']],
    ratio: 'Often 1:1 to 2:1 Test : Primo (or Mast) so Testosterone provides enough E2.',
    watch: 'Primo can quietly crush E2 if run too high relative to Test; both can speed up hair shedding.',
  },
  {
    title: 'Classic Mass',
    tag: 'Size & Fullness',
    compounds: [['Testosterone', 'testosterone'], ['Boldenone (EQ)', 'boldenone'], ['or Nandrolone', 'nandrolone']],
    ratio: 'Test base + EQ (typically Test ≥ EQ to protect E2) OR Test + Deca/NPP for joint-friendly mass.',
    watch: 'EQ spikes hematocrit & can crash E2; Nandrolone lingers 6–18 months (do not plan a quick PCT).',
  },
  {
    title: 'Oral Kickstarter / Finisher',
    tag: 'Short 4–6 wk Burst',
    compounds: [['Testosterone', 'testosterone'], ['Dianabol', 'methandrostenolone'], ['or Anavar', 'oxandrolone']],
    ratio: 'Test base throughout + ONE oral for 4–6 weeks max (Dbol for fast mass, Anavar for dry strength).',
    watch: 'Never run two C17aa orals together; track AST/ALT/GGT, bilirubin, BP, and HDL.',
  },
  {
    title: 'SARM + SERM Base',
    tag: 'Oral-Only Workaround',
    compounds: [['RAD-140', 'rad-140'], ['or LGD-4033', 'lgd-4033'], ['+ Enclomiphene', 'enclomiphene']],
    ratio: 'Low-dose Enclomiphene (6.25–12.5 mg/day) added to keep endogenous T and E2 alive during an 8-week SARM run.',
    watch: 'Unapproved research chemicals with real DILI liver & HDL toxicity—confirm genuine Enclomiphene vs Clomid.',
  },
  {
    title: 'Fertility & HPTA Preservation',
    tag: 'Testicular Support',
    compounds: [['Testosterone', 'testosterone'], ['+ HCG', 'hcg'], ['± HMG', 'hmg']],
    ratio: 'HCG 250–500 IU 2–3×/wk on TRT to maintain testicular volume; add HMG (FSH+LH) when actively trying to conceive.',
    watch: 'HCG increases intratesticular aromatization (E2 spikes that Anastrozole struggles to block); skip Gonadorelin.',
  },
];

const PED_MEDS = [
  {
    symptom: 'High Estrogen / Water / Gyno',
    culprits: [['Testosterone', 'testosterone'], ['Dianabol', 'methandrostenolone'], ['Anadrol', 'oxymetholone'], ['HCG', 'hcg']],
    helps: [['Anastrozole', 'anastrozole', 'for aromatizers (Test/Dbol/HCG)'], ['Raloxifene / Tamoxifen (Rx)', null, 'for Anadrol direct-ER gyno']],
    trap: 'Anastrozole will NOT stop Anadrol gyno because Anadrol does not aromatize—you need a breast-tissue SERM.',
  },
  {
    symptom: 'Crashed Estrogen (Dry Joints, Flat Mood)',
    culprits: [['Anastrozole', 'anastrozole'], ['Boldenone (EQ)', 'boldenone'], ['Primobolan', 'methenolone'], ['RAD-140', 'rad-140'], ['LGD-4033', 'lgd-4033']],
    helps: [['Stop / pause Anastrozole', 'anastrozole', ''], ['Raise Testosterone ratio', 'testosterone', 'relative to EQ or Primo']],
    trap: 'Never dose an AI "preventively" on day 1—confirm high E2 with symptoms + LC-MS/MS bloodwork first.',
  },
  {
    symptom: 'High Blood Pressure & Thick Blood (HCT)',
    culprits: [['Boldenone (EQ)', 'boldenone'], ['Anadrol', 'oxymetholone'], ['Dianabol', 'methandrostenolone'], ['Trenbolone', 'trenbolone'], ['Testosterone', 'testosterone']],
    helps: [['Telmisartan / Nebivolol (Rx)', null, 'first-line BP control'], ['Tadalafil', 'tadalafil', 'mild vascular support'], ['Hydration + cardio + lower dose', null, '']],
    trap: 'Repeated blood donations crash iron/ferritin without fixing the dose or sleep apnea driving hematocrit up.',
  },
  {
    symptom: 'Liver Stress from Orals / SARMs',
    culprits: [['Halotestin', 'fluoxymesterone'], ['Anadrol', 'oxymetholone'], ['Winstrol', 'stanozolol'], ['Dianabol', 'methandrostenolone'], ['RAD-140', 'rad-140'], ['LGD-4033', 'lgd-4033']],
    helps: [['TUDCA (bile flow)', null, ''], ['NAC', 'nac', ''], ['Glutathione', 'glutathione', ''], ['Stop oral immediately if bilirubin rises', null, '']],
    trap: 'Never stack 2 C17aa orals. Check GGT + CK alongside AST/ALT so heavy lifting soreness isn’t confused for liver damage.',
  },
  {
    symptom: 'Cholesterol / Lipid Crash (Low HDL)',
    culprits: [['Winstrol', 'stanozolol'], ['Anavar', 'oxandrolone'], ['Anadrol', 'oxymetholone'], ['Trenbolone', 'trenbolone'], ['RAD-140', 'rad-140'], ['LGD-4033', 'lgd-4033']],
    helps: [['Ezetimibe / Rosuvastatin (Rx)', null, 'for ApoB / LDL'], ['Omega-3', 'omega-3', ''], ['Psyllium', 'psyllium', ''], ['Citrus Bergamot', null, '']],
    trap: 'Even "mild" Anavar can slash HDL by 30–50% in weeks—recheck a full lipid panel + ApoB mid-cycle.',
  },
  {
    symptom: 'Prolactin & 19-Nor Mental / Sleep Sides',
    culprits: [['Trenbolone', 'trenbolone'], ['Nandrolone', 'nandrolone']],
    helps: [['P5P (Vitamin B6)', null, 'mild first step'], ['Cabergoline (Rx)', null, 'ONLY if lab-confirmed high'], ['Melatonin', 'melatonin', ''], ['Magnesium Glycinate', 'magnesium-glycinate', ''], ['Glycine', 'glycine', '']],
    trap: 'Never take Cabergoline "just in case" (heart-valve & impulse risks); dialing in E2 often keeps prolactin normal.',
  },
  {
    symptom: 'Hair Shedding, Acne & Prostate (BPH)',
    culprits: [['Masteron', 'drostanolone'], ['Winstrol', 'stanozolol'], ['DHT', 'dht'], ['Trenbolone', 'trenbolone'], ['Testosterone', 'testosterone'], ['Primobolan', 'methenolone']],
    helps: [['Finasteride', 'finasteride', 'Testosterone ONLY'], ['Minoxidil', 'minoxidil', ''], ['Ketoconazole shampoo', null, ''], ['Tadalafil', 'tadalafil', '5 mg/day for BPH']],
    trap: 'NEVER take Finasteride with Nandrolone (accelerates hair loss)—and Finasteride gives zero protection against DHTs or Tren.',
  },
  {
    symptom: 'Testicular Atrophy, Suppression & Fertility',
    culprits: [['Testosterone', 'testosterone'], ['Nandrolone', 'nandrolone'], ['Trenbolone', 'trenbolone'], ['RAD-140', 'rad-140'], ['LGD-4033', 'lgd-4033']],
    helps: [['HCG', 'hcg', 'on-cycle LH mimic'], ['HMG', 'hmg', 'FSH+LH for fertility'], ['Enclomiphene', 'enclomiphene', 'PCT after short esters clear']],
    trap: 'Gonadorelin does NOT replace HCG (2–4 min half-life), and Enclomiphene PCT fails if 19-nor metabolites are still active.',
  },
];

const PED_NEVER_MIX = [
  {
    title: 'C17aa Oral + C17aa Oral',
    chips: [['Dianabol', 'methandrostenolone'], ['Anadrol', 'oxymetholone'], ['Winstrol', 'stanozolol'], ['Halotestin', 'fluoxymesterone'], ['Anavar', 'oxandrolone']],
    why: 'Doubles liver cholestasis/hepatitis risk and craters HDL cholesterol for minimal extra muscle.',
  },
  {
    title: 'Trenbolone + Nandrolone',
    chips: [['Trenbolone', 'trenbolone'], ['Nandrolone', 'nandrolone']],
    why: 'Stacked 19-nor progestin load triggers severe insomnia, mood swings, stubborn ED ("Deca/Tren dick"), and months-long shutdown.',
  },
  {
    title: 'Boldenone + Anadrol',
    chips: [['Boldenone (EQ)', 'boldenone'], ['Anadrol', 'oxymetholone']],
    why: 'Both aggressively push red blood cells/hematocrit—compounding blood pressure, headaches, and clotting risk.',
  },
  {
    title: 'Nandrolone + Finasteride',
    chips: [['Nandrolone', 'nandrolone'], ['Finasteride', 'finasteride']],
    why: 'Blocking 5α-reductase stops nandrolone from converting to gentler DHN, leaving harsher nandrolone to accelerate hair loss.',
  },
  {
    title: 'Anastrozole + E2-Lowering PEDs (or Tamoxifen)',
    chips: [['Anastrozole', 'anastrozole'], ['Boldenone (EQ)', 'boldenone'], ['Primobolan', 'methenolone']],
    why: 'Combining an AI with EQ or Primo crashes E2 to zero (dry joints, bone loss, flat mood); Tamoxifen also cuts Anastrozole levels ~27%.',
  },
  {
    title: 'Winstrol + Masteron / Halotestin',
    chips: [['Winstrol', 'stanozolol'], ['Masteron', 'drostanolone'], ['Halotestin', 'fluoxymesterone']],
    why: 'Stacked dry DHT/androgenic load shreds hairlines, dries out tendons (rupture risk), and wrecks lipids.',
  },
  {
    title: 'RAD-140 + LGD-4033 (Dual SARMs)',
    chips: [['RAD-140', 'rad-140'], ['LGD-4033', 'lgd-4033']],
    why: 'Both compete for the same androgen receptors while doubling DILI liver injury risk, lipid damage, and total T/E2 crash.',
  },
  {
    title: '19-Nor + Immediate Enclomiphene PCT',
    chips: [['Nandrolone', 'nandrolone'], ['Trenbolone', 'trenbolone'], ['Enclomiphene', 'enclomiphene']],
    why: '19-nor metabolites linger for 6–18+ months—running a standard 4-week PCT too soon crashes you right back to low T.',
  },
];

const PED_TRAPS = [
  {
    title: 'Rat numbers ≠ human muscle',
    body: 'Classic Hershberger scores come from castrated rats and mislead constantly: Halotestin (1900:850) builds very little muscle, while Winstrol (320:30) still shreds hair and tendons in humans.',
    links: [['Halotestin', 'fluoxymesterone'], ['Winstrol', 'stanozolol']],
  },
  {
    title: 'Bloodwork assay traps',
    body: 'Standard ECLIA estrogen tests mistake Trenbolone for sky-high E2, and standard immunoassays mistake Nandrolone for testosterone. Always order LC-MS/MS assays when running either.',
    links: [['Trenbolone', 'trenbolone'], ['Nandrolone', 'nandrolone']],
  },
  {
    title: 'Counterfeit UGL traps',
    body: 'Expensive or high-demand compounds are routinely faked or swapped: Primo is often swapped for Test/Mast, Anavar for Winstrol/Dbol, and Enclomiphene for Clomid. Verify with labwork signals.',
    links: [['Primobolan', 'methenolone'], ['Anavar', 'oxandrolone'], ['Enclomiphene', 'enclomiphene']],
  },
  {
    title: 'Why 19-nors break PCT',
    body: 'Nandrolone and Trenbolone leave active suppressive metabolites in the body for 6–18+ months—so a standard 4-week Enclomiphene PCT fails after a 19-nor cycle.',
    links: [['Nandrolone', 'nandrolone'], ['Trenbolone', 'trenbolone'], ['Enclomiphene', 'enclomiphene']],
  },
  {
    title: 'Oral-only or SARM-only E2 crash',
    body: 'Running non-aromatizing orals or SARMs without a Testosterone (or SERM) base shuts down your own testosterone—starving your brain, joints, and libido of estrogen.',
    links: [['Anavar', 'oxandrolone'], ['Winstrol', 'stanozolol'], ['RAD-140', 'rad-140'], ['LGD-4033', 'lgd-4033']],
  },
  {
    title: 'Gonadorelin is NOT HCG',
    body: 'Many TRT clinics prescribe Gonadorelin instead of HCG, but Gonadorelin’s 2–4 minute half-life fails to maintain testicular function or fertility when injected twice weekly.',
    links: [['Gonadorelin', 'gonadorelin'], ['HCG', 'hcg']],
  },
];

function pedTraitsOf(it) {
  const p = it.ped || {};
  const arom = String(p.aromatizes || '').toLowerCase();
  const hep = String(p.hepatotoxic || '').toLowerCase();
  const prog = String(p.progestogenic || '').toLowerCase();
  const cls = String(p.class || '').toLowerCase();
  // Estrogen badge
  let e2 = ['Neutral (0 E2)', 'neu'];
  if (it.id === 'oxymetholone' || /direct.*er|paradoxically/i.test(arom)) e2 = ['Direct ER (gyno)', 'amb'];
  else if (it.id === 'boldenone' || it.id === 'methenolone' || (!cls.includes('sarm') && /inhibit aromatase|aromatase inhibitor|mild ai/i.test(arom))) e2 = ['AI-like ↓E2', 'blu'];
  else if (it.id === 'drostanolone' || /serm-like/i.test(arom)) e2 = ['SERM-like (masks E2)', 'blu'];
  else if (it.id === 'nandrolone' || /~20%|low \(~20/i.test(arom)) e2 = ['Low E2 (~20%)', 'neu'];
  else if (/freely converts|readily converts|^yes/i.test(arom)) e2 = ['Raises E2', 'amb'];
  // Liver badge (check non-steroidal DILI and non-C17aa hepatic stress BEFORE C17aa tiers)
  let liv = ['Low', 'grn'];
  if (/dili/i.test(hep)) liv = /moderate-to-high/i.test(hep) ? ['Mod–High DILI', 'red'] : ['High DILI', 'red'];
  else if (/cholestatic\/hepatic stress|frequently causes/i.test(hep) || (hep.includes('non-c17aa') && /stress|oxidative/i.test(hep))) liv = ['Moderate (non-C17aa)', 'amb'];
  else if (/injectable enanthate is non-c17aa/i.test(hep)) liv = ['Low Inj / Mild Oral', 'grn'];
  else if (/(extreme|severe)\s+c17aa/i.test(hep)) liv = ['Severe C17aa', 'red'];
  else if (/high c17aa/i.test(hep)) liv = ['High C17aa', 'red'];
  else if (/mild-to-moderate c17aa/i.test(hep)) liv = ['Mild C17aa', 'amb'];
  // Suppression badge
  let sup = ['High HPTA', 'amb'];
  if (cls.includes('19-nor') || /strong progesterone/i.test(prog) || it.id === 'nandrolone' || it.id === 'trenbolone') sup = ['Long 19-nor', 'red'];
  else if (cls.includes('sarm')) sup = ['High (crashes E2)', 'amb'];
  return { e2, liv, sup };
}

// ---- how each compound differs from testosterone (the part drawn in the highlight colour)
const PED_EDITS = [
  { key: 'base', label: 'Testosterone', show: 'testosterone', title: 'The starting point', body: 'Four fused rings. Your body can turn it into estrogen or DHT, which is why it is the base of most stacks.', ids: ['testosterone'] },
  { key: 'c17', label: 'Add a methyl at C17', show: 'methyltestosterone', title: 'Now it works as a pill', body: 'The liver can no longer switch it off on the first pass. That is also what strains the liver and drops HDL.', ids: ['methandrostenolone', 'fluoxymesterone', 'oxandrolone', 'stanozolol', 'oxymetholone'] },
  { key: 'c45', label: 'Remove the C4 double bond', show: 'dht', title: 'No conversion to estrogen', body: 'This is the DHT family: dry, hard, and finasteride cannot protect your hair from it. Anadrol can still cause gyno by another route.', ids: ['drostanolone', 'methenolone', 'oxandrolone', 'stanozolol', 'oxymetholone', 'dht'] },
  { key: 'c12', label: 'Add a double bond at C1', show: 'boldenone', title: 'Slower conversion to estrogen', body: 'Less of it aromatizes. Dianabol is the catch: the little estrogen it does make is unusually strong.', ids: ['boldenone', 'methandrostenolone', 'methenolone'] },
  { key: 'c19', label: 'Remove carbon 19', show: 'nandrolone', title: 'It hits a second receptor', body: 'Nandrolone and trenbolone also switch on the progesterone receptor. Expect prolactin and mood effects, and suppression that lingers for months.', ids: ['nandrolone', 'trenbolone'] },
];
const PED_DIFF = {
  testosterone: 'The starting point', boldenone: 'Double bond at C1', methandrostenolone: 'Double bond at C1, methyl at C17', fluoxymesterone: 'Fluorine at C9, hydroxyl at C11, methyl at C17',
  drostanolone: 'No C4 double bond, methyl at C2', methenolone: 'Double bond moved to C1, methyl at C1', oxandrolone: 'Oxygen replaces C2, methyl at C17', stanozolol: 'Extra pyrazole ring, methyl at C17',
  oxymetholone: 'Hydroxymethylene at C2, methyl at C17', dht: 'No C4 double bond', nandrolone: 'Carbon 19 removed', trenbolone: 'Carbon 19 removed, two extra double bonds',
  'rad-140': 'Not a steroid', 'lgd-4033': 'Not a steroid', anastrozole: 'Blocks aromatase', enclomiphene: 'Blocks estrogen feedback in the brain', hcg: 'Two chains, 237 amino acids', hmg: 'Two hormones, FSH and LH', gonadorelin: 'Ten amino acids',
};
// where each PED_MEDS group sits on the body map, in the same order
const PED_SPOTS = [['chest', 'High estrogen'], ['joints', 'Crashed estrogen'], ['heart', 'Blood pressure and thick blood'], ['liver', 'Liver stress'], ['artery', 'Cholesterol'], ['brain', 'Prolactin, sleep and mood'], ['hair', 'Hair, acne and prostate'], ['groin', 'Suppression and fertility']];
// which two sides of each PED_NEVER_MIX card clash, in the same order. No b: any two of a.
const PED_CLASH = [
  { a: ['methandrostenolone', 'oxymetholone', 'stanozolol', 'fluoxymesterone', 'oxandrolone'] }, { a: ['trenbolone'], b: ['nandrolone'] }, { a: ['boldenone'], b: ['oxymetholone'] }, { a: ['nandrolone'], b: ['finasteride'] },
  { a: ['anastrozole'], b: ['boldenone', 'methenolone'] }, { a: ['stanozolol'], b: ['drostanolone', 'fluoxymesterone'] }, { a: ['rad-140'], b: ['lgd-4033'] }, { a: ['nandrolone', 'trenbolone'], b: ['enclomiphene'] },
];
const clashHits = ({ a, b }) => { const x = a.filter(inStack); if (!b) return x.length > 1 ? x : []; const y = b.filter(inStack); return x.length && y.length ? [...x, ...y] : []; };

const RISK_N = { Baseline: 1, Moderate: 2, High: 3, Extreme: 4 };
const riskMeter = (risk) => `<span class="risk" title="Harshness: ${esc(risk)}"><span class="pips" aria-hidden="true">${[1, 2, 3, 4].map(i => `<i class="${i <= (RISK_N[risk] || 3) ? 'f' : ''}"></i>`).join('')}</span>${esc(risk)}</span>`;
const pedPct = (v) => { const n = Math.max(0, Number(v) || 0); return n === 0 ? 0 : Math.min(100, Math.max(4, (Math.log10(1 + n / 10) / Math.log10(201)) * 100)); };
const PED_REF = pedPct(100).toFixed(1);
const pedBars = (p, sarm) => `<div class="ped-bars">
  ${[['Anabolic', p.anabolic, 'ana'], ['Androgenic', p.androgenic, 'and']].map(([l, v, c]) => `<div class="ped-brow"><span class="ped-blbl">${l}</span><div class="ped-track"><div class="ped-fill ${c}" style="width:${pedPct(v).toFixed(1)}%"></div><div class="ped-ref" style="left:${PED_REF}%"></div></div><b class="ped-bval">${esc(fmt(v))}</b></div>`).join('')}
  <div class="ped-scale"><span></span><div class="ped-scale-in"><span class="ped-reflbl" style="left:${PED_REF}%">${sarm ? '100 (not the testosterone scale)' : 'Testosterone = 100'}</span></div><span></span></div>
</div>`;
const pedBadges = (it) => { const t = pedTraitsOf(it); return `<div class="ped-tbadges">${[['Estrogen', t.e2], ['Liver', t.liv], ['Suppression', t.sup]].map(([l, [v, c]]) => `<span class="ped-tb ped-tb-${c}"><i>${l}</i>${esc(v)}</span>`).join('')}</div>`; };

function pedHero() {
  const e = PED_EDITS.find(x => x.key === S.pedEdit) || PED_EDITS[0];
  return `<section class="ph t-test">
    <div class="ph-t"><h1>Every steroid here is testosterone, edited.</h1>
      <p>Pick an edit to see what it changes and which compounds carry it.</p>
      <div class="ph-edits" role="group" aria-label="Edits to testosterone">${PED_EDITS.map(x => `<button class="${x === e ? 'on' : ''}" aria-pressed="${x === e}" data-pededit="${x.key}">${esc(x.label)}</button>`).join('')}</div></div>
    <div class="ph-m ${S.anim === 'edit' ? 'play' : ''}">${heroMol(e.show)}</div>
    <div class="ph-c" aria-live="polite"><h2>${esc(e.title)}</h2><p>${esc(e.body)}</p><div class="cchips">${e.ids.map(id => cchip(shortName(id), id)).join('')}</div></div>
  </section>`;
}
function pedTile(it) {
  const m = PED_META[it.id] || {}, inS = inStack(it.id);
  return `<article class="tile ${inS ? 'in' : ''}"><div class="tile-art ${toneOf(it)} ${/sarm|anc/.test(toneOf(it)) ? 'clear' : ''}">${artOf(it)}</div>${addBtn(it.id)}
    <h4><a href="${hrefOf(it.id)}">${esc(m.short || it.name)}</a></h4>
    <p>${esc(PED_DIFF[it.id] || it.ped?.class || '')}</p>
    <div class="tile-f"><span>${esc(pedRouteTag(it))}</span>${m.risk ? riskMeter(m.risk) : ''}</div></article>`;
}
const pedRouteGrp = (it) => {
  if (PED_META[it.id]?.routeGrp) return PED_META[it.id].routeGrp;
  const cls = String(it.ped?.class || it.pedClass || '').toLowerCase(), rt = String(it.quick?.route || '').toLowerCase();
  if (cls.includes('sarm')) return 'sarm';
  if (cls.includes('c17aa') || (rt.includes('oral') && !rt.includes('intramuscular'))) return 'oral';
  if (rt.includes('topical') && !rt.includes('intramuscular')) return 'topical';
  return 'inj';
};
const ROUTE_WORDS = { 'Inj': 'Injection', 'Inj / Gel': 'Injection or gel', 'Inj / Oral': 'Injection or oral', 'Oral C17aa': 'Oral', 'SARM': 'Oral' };
const pedRouteTag = (it) => { const t = PED_META[it.id]?.routeTag; return t ? ROUTE_WORDS[t] || t : { sarm: 'Oral', oral: 'Oral', topical: 'Topical', inj: 'Injection' }[pedRouteGrp(it)]; };

function pedDetail(it) {
  const m = PED_META[it.id] || {}, p = it.ped || {}, text = m.takeaway || it.summary || p.ratioNote || '';
  return `<div class="sd" id="peddetail"><div class="sd-art ${toneOf(it)}">${artOf(it, '420px')}</div><div class="sd-b">
    <div class="sd-h"><h3><a href="${hrefOf(it.id)}">${esc(m.short || it.name)}</a></h3>${m.risk ? riskMeter(m.risk) : ''}</div>
    ${text ? `<p>${esc(text)}</p>` : ''}${pedBars(p, pedRouteGrp(it) === 'sarm')}${pedBadges(it)}
    <div class="btnrow">${addWide(it.id)}<a class="btn ghost" href="${hrefOf(it.id)}">Open profile</a></div></div></div>`;
}
function pedStrength(anabolics) {
  const flt = S.pedFilter || 'all', srt = S.pedSort || 'potency', list = S.pedView === 'list';
  const n = (g) => anabolics.filter(x => pedRouteGrp(x) === g).length;
  const fits = (x) => flt === 'all' || pedRouteGrp(x) === flt;
  const byRank = (k) => (a, b) => (PED_META[a.id]?.[k] ?? 99) - (PED_META[b.id]?.[k] ?? 99) || a.name.localeCompare(b.name);
  const score = (k) => (a, b) => (Number(b.ped?.[k]) || 0) - (Number(a.ped?.[k]) || 0) || a.name.localeCompare(b.name);
  const sorted = [...anabolics].sort(srt === 'anabolic' || srt === 'androgenic' ? score(srt) : byRank(srt));
  const ranked = [...anabolics].filter(x => PED_META[x.id]?.potency).sort(byRank('potency')), unranked = anabolics.filter(x => !PED_META[x.id]?.potency);
  const maxG = Math.max(2, ...ranked.map(x => PED_META[x.id].gentle));
  const pick = anabolics.find(x => x.id === S.pedPick) || ranked[0] || anabolics[0];
  const chip = (attr, k, l, on) => `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-${attr}="${k}">${l}</button>`;
  return `<section class="psec" id="sec-ped-strength"><h2>Strength against harshness</h2>
    <p>Higher is stronger in real use. Further right is harder on the body. Positions are rankings, not measurements.</p>
    <div class="ped-ctrl"><div class="chips">${[['all', `All ${anabolics.length}`], ['inj', `Injectables ${n('inj')}`], ['oral', `Orals ${n('oral')}`], ['sarm', `SARMs ${n('sarm')}`]].map(([k, l]) => chip('pedfilter', k, l, flt === k)).join('')}</div>
      <div class="seg" role="group" aria-label="View"><button class="${list ? '' : 'on'}" aria-pressed="${!list}" data-pedview="map">Map</button><button class="${list ? 'on' : ''}" aria-pressed="${list}" data-pedview="list">List</button></div></div>
    ${list ? `<div class="chips" style="margin-bottom:12px">${[['potency', 'Real-world potency'], ['anabolic', 'Anabolic score'], ['androgenic', 'Androgenic score'], ['gentle', 'Gentlest first']].map(([k, l]) => chip('pedsort', k, l, srt === k)).join('')}</div>
      <div class="ped-slist">${sorted.filter(fits).map(pedDetail).join('').replaceAll(' id="peddetail"', '') || '<div class="empty">No compounds match this filter.</div>'}</div>`
    : `<div class="sgrid"><div class="smap"><div class="smap-y"><span>Strongest</span><span>Mildest</span></div><div class="smap-in">
        ${ranked.map(x => { const at = (PED_META[x.id].gentle - 1) / (maxG - 1); return `<button class="sm ${toneOf(x)} ${at > .5 ? 'flip' : ''} ${fits(x) ? '' : 'dim'} ${x === pick ? 'on' : ''}" style="--x:${at.toFixed(3)}" aria-pressed="${x === pick}" data-pedpick="${esc(x.id)}"><i></i><span>${esc(shortName(x.id))}${inStack(x.id) ? `<em aria-label="in your stack">${icon('check')}</em>` : ''}</span></button>`; }).join('')}
        </div><div class="smap-x"><span>Gentlest</span><span>Harshest</span></div>
        <div class="legend">${PED_FAMILIES.filter(f => f.key !== 'anc').map(f => `<span><i class="t-${f.key}"></i>${esc(f.name)}</span>`).join('')}</div>
        ${unranked.length ? `<p class="hint">Not ranked yet: ${unranked.map(x => esc(x.name)).join(', ')}. See the list.</p>` : ''}</div>${pick ? pedDetail(pick) : ''}</div>`}
    <details class="more"><summary>Why the anabolic and androgenic scores mislead</summary><p>Testosterone is set at 100:100. The scores come from 1950s tests on rats and often miss what happens in people. Halotestin (1900:850) builds very little muscle, and Winstrol (320:30) still sheds hair and dries out tendons. SARM ratios (90:1, 10:1) measure prostate selectivity on a different scale.</p></details></section>`;
}
function pedStacks() {
  const item = ([lbl, id]) => { const mt = lbl.match(/^(or|\+|±)\s+(.*)$/), how = mt ? { or: 'or', '+': 'plus', '±': 'optional' }[mt[1]] : '';
    return `<div class="bp-i"><span class="mini ${toneOf(id)}">${thumbOf(id)}</span><div class="grow">${how ? `<small>${how}</small>` : ''}<a href="${hrefOf(id)}">${esc(mt ? mt[2] : lbl)}</a></div>${addBtn(id)}</div>`; };
  return `<section class="psec" id="sec-ped-stacks"><h2>How people combine them</h2>
    <p>Most real-world protocols are built from the bottom up.</p>
    <div class="layers"><div class="t-anc"><b>Support and bloodwork</b><span>Blood pressure, lipid and liver protection, HCG or HMG to keep fertility, LC-MS/MS bloodwork to guide every change.</span></div>
      <div class="t-dht"><b>One goal compound</b><span>Optional. Primo or Masteron for dry, EQ or Deca for mass, or one short oral.</span></div>
      <div class="t-test"><b>Testosterone base</b><span>Supplies the estrogen your brain, joints, lipids and libido need while your own production is off.</span></div></div>
    <div class="bpgrid">${PED_BLUEPRINTS.map(bp => `<article class="bp"><h3>${esc(bp.title)}</h3><small>${esc(bp.tag)}</small>${bp.compounds.map(item).join('')}<p>${esc(bp.ratio)}</p><p class="watch"><b>Watch for</b> ${esc(bp.watch)}</p></article>`).join('')}</div></section>`;
}
function pedBody() {
  const mine = PED_MEDS.map(m => m.culprits.filter(([, id]) => inStack(id)).map(([, id]) => id));
  const i = S.pedSym ?? Math.max(0, mine.findIndex(x => x.length)), m = PED_MEDS[i], n = mine.filter(x => x.length).length;
  return `<section class="psec" id="sec-ped-meds"><h2>Where side effects show up</h2>
    <p>${n ? `Your current stack can cause ${n} of these 8. They are filled in on the figure.` : 'Tap a spot or a name to see what causes it and what helps.'}</p>
    <div class="body"><div class="body-fig">${bodyMap(PED_SPOTS.map(([at], k) => ({ i: k, at, mine: mine[k].length > 0 })), i)}</div>
      <div class="body-list" role="group" aria-label="Side effects">${PED_SPOTS.map(([, l], k) => `<button class="${k === i ? 'on' : ''}" aria-pressed="${k === i}" data-symptom="${k}">${esc(l)}${mine[k].length ? `<em>${mine[k].length} in your stack</em>` : ''}</button>`).join('')}</div>
      <div class="body-d" id="symdetail"><h3>${esc(m.symptom)}</h3>
        <h4>What causes it</h4><div class="cchips">${m.culprits.map(([l, id]) => cchip(l, id)).join('')}</div>
        <h4>What helps</h4><ul class="helps">${m.helps.map(([l, id, note]) => `<li>${canOpen(id) ? `<a href="${hrefOf(id)}">${esc(l)}</a>` : `<b>${esc(l)}</b>`}${note ? ` <span>${esc(note)}</span>` : ''}${S.byId[id] && !/^(stop|raise)/i.test(l) ? addBtn(id) : ''}</li>`).join('')}</ul>
        <p class="watch"><b>Watch for</b> ${esc(m.trap)}</p></div></div></section>`;
}
function pedNever(redRules) {
  const side = (ids) => `<div class="mx-s">${ids.map(id => `<a class="mini ${toneOf(id)} ${inStack(id) ? 'in' : ''}" href="${hrefOf(id)}" title="${esc(shortName(id))}">${thumbOf(id)}</a>`).join('')}</div>`;
  const plink = (l, id) => (canOpen(id) ? `<a href="${hrefOf(id)}">${esc(l)}</a>` : esc(l));
  const cards = PED_NEVER_MIX.map((nm, k) => ({ nm, c: PED_CLASH[k], hits: clashHits(PED_CLASH[k]) })).sort((x, y) => (y.hits.length > 0) - (x.hits.length > 0));
  return `<section class="psec" id="sec-ped-never"><h2>Never mix</h2><p>Combinations where the toxicity stacks up or recovery breaks down.</p>
    <div class="mxgrid">${cards.map(({ nm, c, hits }) => `<article class="mx ${hits.length ? 'hit' : ''}">
      <div class="mx-v">${side(c.a)}<span class="mx-x" aria-hidden="true">${icon('close')}</span>${c.b ? side(c.b) : '<b class="mx-any">any second one</b>'}</div>
      <h3>${esc(nm.title)}</h3><p>${esc(nm.why)}</p>${hits.length ? `<p class="mx-hit">You have ${hits.map(id => esc(shortName(id))).join(' and ')} in your current stack.</p>` : ''}</article>`).join('')}</div>
    ${redRules.length ? `<details class="more" data-keep="liverules"><summary>All “don’t mix” rules in the library (${redRules.length})</summary>${redRules.map(r => `<div class="pair bg-red"><span class="tg">Don’t</span><div><b>${plink(r.aName || r.a, r.a)}${r.b || r.bLabel ? ' + ' + plink(r.bName || r.bLabel || r.b, r.b) : ''}: ${esc(r.title)}</b>${esc(r.why)}${r.fix ? `<br><i>${esc(r.fix)}</i>` : ''}</div></div>`).join('')}</details>` : ''}</section>`;
}
function pedsOverviewView(data) {
  const items = Array.isArray(data?.items) ? data.items : [], rules = Array.isArray(data?.rules) ? data.rules : [];
  const anabolics = items.filter(x => x.ped && x.ped.anabolic != null && x.ped.androgenic != null);
  const jump = [['sec-ped-families', 'Families'], ['sec-ped-strength', 'Strength'], ['sec-ped-stacks', 'Combining'], ['sec-ped-meds', 'Side effects'], ['sec-ped-never', 'Never mix'], ['sec-ped-traps', 'Common mistakes'], ['sec-ped-glossary', 'Glossary']];
  return `<div class="peds">${pedHero()}
  <section class="strip"><div class="strip-h"><h2>My current stack</h2><a class="btn ghost small" href="#/stack">Open stack</a></div>${rack(stackItems(), 'Nothing here yet. Tap + on any compound to put it on the shelf.')}</section>
  <div class="ptabs" data-keep="ptabs">${jump.map(([id, l]) => `<button data-jump="${id}">${l}</button>`).join('')}</div>
  <section class="psec" id="sec-ped-families"><h2>The five families</h2><p>The coloured part of each model is what testosterone does not have.</p>
    ${PED_FAMILIES.map(f => { const list = items.filter(x => famOf(x) === f.key).sort((a, b) => (f.ids.indexOf(a.id) + 99) % 99 - (f.ids.indexOf(b.id) + 99) % 99); return list.length ? `<div class="fam"><div class="fam-h"><h3>${esc(f.name)}</h3><p>${esc(f.does)}</p><p class="fam-t"><b>Trade-off</b> ${esc(f.tradeoff)}</p></div><div class="tiles" data-keep="fam-${f.key}">${list.map(pedTile).join('')}</div></div>` : ''; }).join('')}</section>
  ${pedStrength(anabolics)}${pedStacks()}${pedBody()}${pedNever(rules.filter(r => r.tier === 'red'))}
  <section class="psec" id="sec-ped-traps"><h2>What beginners get wrong</h2><div class="traps">${PED_TRAPS.map(t => `<article><h3>${esc(t.title)}</h3><p>${esc(t.body)}</p><div class="cchips">${t.links.map(([l, id]) => cchip(l, id)).join('')}</div></article>`).join('')}</div></section>
  <section class="psec" id="sec-ped-glossary"><h2>Glossary</h2><dl class="gloss">${PED_GLOSSARY.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></section></div>`;
}

// ---------------------------------------------------------------- render + events
const FOCUS_KEYS = ['toggle', 'pededit', 'pedpick', 'pedfilter', 'pedsort', 'pedview', 'symptom', 'goal', 'sgoal'];
function snapshot() {
  const at = document.activeElement, k = FOCUS_KEYS.find(x => at?.dataset?.[x] !== undefined), sel = k && `[data-${k}="${CSS.escape(at.dataset[k])}"]`;
  return { keep: [...document.querySelectorAll('[data-keep]')].map(e => [e.dataset.keep, e.scrollLeft, e.open]), sel, nth: sel ? [...document.querySelectorAll(sel)].indexOf(at) : 0 };
}
function restore({ keep, sel, nth }) {
  for (const [k, x, open] of keep) { const e = document.querySelector(`[data-keep="${k}"]`); if (!e) continue; e.scrollLeft = x; if (open) e.open = true; }
  if (sel) { const all = document.querySelectorAll(sel); (all[nth] || all[0])?.focus({ preventScroll: true }); }
}
async function render() {
  if (!S.me) return;
  const { a, b } = route(); const y = window.scrollY; const keep = render.lastRoute === location.hash; render.lastRoute = location.hash;
  let sub = 'Your library', inner = '';
  try {
    if (a === 'home') inner = home();
    else if (a === 'library') { sub = CATS[b] || 'Library'; inner = library(b || 'peptides'); }
    else if (a === 'c') {
      if (!S.profile || S.profile.id !== b || !keep) { $app.innerHTML = shell('Loading…', '<p class="hint"><span class="spin"></span>Loading…</p>'); S.profile = await api(`/api/compounds/${encodeURIComponent(b)}`); S.edit = false; }
      sub = CATS[S.profile.category]; inner = S.edit ? editView(S.profile) : profileView(S.profile);
    }
    else if (a === 'new') { sub = 'New compound'; inner = newView(); }
    else if (a === 'stack') { sub = 'My current stack'; inner = stackView(); if (!S.check && S.stack?.items.length) runCheck(); }
    else if (a === 'inbox' && isOwner()) { sub = 'Review inbox'; const r = await api('/api/proposals'); S.me.pendingProposals = r.items.length; S.inbox = r.items; inner = inboxView(r.items); }
    else if (a === 'access') { sub = isOwner() ? 'Access & AI' : 'Account'; inner = await accessView(); }
    else if (a === 'shelf') { go('#/stack'); return; }   // old bookmark
    else if (a === 'guides') { sub = 'Guides'; inner = await guidesView(b); }
    else if (a === 'peds') {
      sub = 'PEDs guide';
      if (!S.peds) { $app.innerHTML = shell('Loading…', '<p class="hint"><span class="spin"></span>Loading the PEDs guide…</p>'); S.peds = await api('/api/peds'); }
      inner = pedsOverviewView(S.peds);
    }
    else { go('#/home'); return; }
  } catch (e) { inner = `<div class="card empty">${esc(e.message)}</div>`; }
  const kept = keep ? snapshot() : null;
  $app.innerHTML = shell(sub, inner); S.anim = '';
  if (keep) { restore(kept); window.scrollTo(0, y); } else window.scrollTo(0, 0);
  const q = document.getElementById('q');
  if (q) { q.oninput = () => { S.q = q.value; clearTimeout(q.t); q.t = setTimeout(() => { if (route().a !== 'library') go('#/library'); else render().then(() => { const n = document.getElementById('q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); }; }
}
async function runCheck() {
  try { S.check = await api('/api/check', { method: 'POST', body: { ids: S.stack.items.map(i => i.id) } }); if (route().a === 'stack' || route().a === 'home') render(); } catch (e) { fail(e); }
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// On a phone the detail sits below what was tapped, so bring it into view.
const reveal = (id) => { const el = document.getElementById(id); if (el && el.getBoundingClientRect().bottom > innerHeight) el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'nearest' }); };
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-go],[data-open],[data-toggle],[data-goal],[data-jump],[data-sgoal],[data-assess],[data-decide],[data-invite],[data-grant],[data-revoke],[data-delpk],[data-addpk],[data-devlink],[data-logout],[data-addnote],[data-delnote],[data-history],[data-edit],[data-canceledit],[data-saveedit],[data-hide],[data-create],[data-research],[data-newstack],[data-delstack],[data-clearq],[data-cancelinv],[data-disable],[data-restore],[data-pedfilter],[data-pedsort],[data-pedview],[data-pedpick],[data-pededit],[data-symptom]');
  if (!t) return; const d = t.dataset;
  try {
    if (d.toggle !== undefined) { ev.stopPropagation(); ev.preventDefault(); return toggleStack(d.toggle); }
    if (d.go !== undefined) return go(d.go);
    if (d.open !== undefined) return go('#/c/' + encodeURIComponent(d.open));
    if (d.goal !== undefined) { S.goal = d.goal; if (route().a === 'home') return go('#/library/all'); return render(); }
    if (d.pedfilter !== undefined) { S.pedFilter = d.pedfilter; return render(); }
    if (d.pedsort !== undefined) { S.pedSort = d.pedsort; return render(); }
    if (d.pedview !== undefined) { S.pedView = d.pedview; return render(); }
    if (d.pededit !== undefined) { S.pedEdit = d.pededit; S.anim = 'edit'; return render(); }
    if (d.pedpick !== undefined) { S.pedPick = d.pedpick; await render(); return reveal('peddetail'); }
    if (d.symptom !== undefined) { S.pedSym = +d.symptom; await render(); return reveal('symdetail'); }
    if (d.clearq !== undefined) { S.q = ''; return render(); }
    if (d.jump !== undefined) { const el = document.getElementById(d.jump); if (el) { if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); } return; }
    if (d.sgoal !== undefined) { await ensureStack(); S.stack.goal = d.sgoal; S.review = null; saveStackSoon(); return render(); }
    if (d.assess !== undefined) {
      S.busy.assess = true; S.review = null; render();
      try { S.review = await api('/api/assess', { method: 'POST', body: { ids: S.stack.items.map(i => i.id), goal: S.stack.goal, doses: Object.fromEntries(S.stack.items.filter(i => i.dose).map(i => [i.id, i.dose])), stackId: S.stack.id } }); }
      catch (e) { S.busy.assess = false; render(); await loadStacks().catch(() => {}); if (S.stack?.review && Date.now() - Date.parse(S.stack.review.at) < 300000) { S.review = S.stack.review; toast('The connection dropped, but the review finished — here it is.'); return render(); } throw e; }
      finally { S.busy.assess = false; } return render();
    }
    if (d.newstack !== undefined) { const name = prompt('Name this stack', `${S.stack?.goal || 'New'} stack`); if (!name) return; await api('/api/stacks', { method: 'POST', body: { name, goal: S.stack?.goal, items: S.stack?.items || [], isCurrent: true } }); await loadStacks(); S.check = null; toast('Saved as a new stack'); return render(); }
    if (d.delstack !== undefined) { if (!confirm(`Delete “${S.stack.name}”?`)) return; await api(`/api/stacks/${S.stack.id}`, { method: 'DELETE' }); const next = S.stacks.find(s => s.id !== S.stack.id); if (next) await api(`/api/stacks/${next.id}`, { method: 'PUT', body: { ...next, isCurrent: true } }); await loadStacks(); S.check = null; return render(); }
    if (d.decide !== undefined) { t.disabled = true; await api(`/api/proposals/${d.decide}/decide`, { method: 'POST', body: { decision: d.d } }); toast(d.d === 'approve' ? 'Approved — live now' : 'Rejected'); await loadLibrary(); return render(); }
    if (d.addnote !== undefined) { const body = document.getElementById('nbody').value.trim(); if (!body) return toast('Write something first.'); await api(`/api/compounds/${encodeURIComponent(S.profile.id)}/notes`, { method: 'POST', body: { body, dose: document.getElementById('ndose').value, rating: +document.getElementById('nrate').value || null } }); S.profile = null; toast('Note saved'); return render(); }
    if (d.delnote !== undefined) { if (!confirm('Delete this note?')) return; await api(`/api/notes/${d.delnote}`, { method: 'DELETE' }); S.profile = null; return render(); }
    if (d.history !== undefined) { ev.preventDefault(); const r = await api(`/api/compounds/${encodeURIComponent(S.profile.id)}/history`); document.getElementById('hist').innerHTML = `<div class="card" style="margin-top:8px">${r.items.map(h => `<div class="cite"><span>v${h.version} · ${esc(h.summary || '')} · ${esc((h.changedBy || '').split(':').slice(2).join(':') || h.changedBy || '')} · ${h.changedAt.slice(0, 10)}</span>${isOwner() && h.version !== S.profile.version ? `<a href="#" data-restore="${h.version}">Restore</a>` : '<span class="hint">current</span>'}</div>`).join('')}</div>`; return; }
    if (d.restore !== undefined) { ev.preventDefault(); if (!confirm(`Restore version ${d.restore}? The current version stays in history.`)) return; await api(`/api/compounds/${encodeURIComponent(S.profile.id)}/revert`, { method: 'POST', body: { version: +d.restore } }); S.profile = null; await loadLibrary(); toast('Restored'); return render(); }
    if (d.edit !== undefined) { S.edit = true; return render(); }
    if (d.canceledit !== undefined) { S.edit = false; return render(); }
    if (d.saveedit !== undefined) { t.disabled = true; const body = readEdit(S.profile); const r = await api(`/api/compounds/${encodeURIComponent(S.profile.id)}`, { method: 'PUT', body }); toast(r.status === 'pending' ? 'Sent to the owner for review' : `Saved as version ${r.version}`); S.profile = null; S.edit = false; await loadLibrary(); return render(); }
    if (d.hide !== undefined) { if (!confirm(`Hide ${S.profile.name} from the library? It can be restored later.`)) return; await api(`/api/compounds/${encodeURIComponent(S.profile.id)}`, { method: 'DELETE' }); await loadLibrary(); return go('#/library/' + S.profile.category); }
    if (d.create !== undefined) { const name = document.getElementById('n_name').value.trim(); if (!name) return toast('Give it a name.'); const r = await api('/api/compounds', { method: 'POST', body: { name, category: document.getElementById('n_cat').value, summary: document.getElementById('n_sum').value, researchStatus: 'needs_research' } }); await loadLibrary(); if (r.status === 'pending') { toast('Sent for review'); return go('#/home'); } return go('#/c/' + r.id); }
    if (d.research !== undefined) { ev.preventDefault(); t.textContent = 'Researching… (1–3 minutes, keep this open)'; const r = await api('/api/research', { method: 'POST', body: { id: S.profile.id } }); toast('Draft is in your review inbox'); S.me.pendingProposals++; return go(isOwner() ? '#/inbox' : '#/home'); }
    if (d.invite !== undefined) { const r = await api('/api/invites', { method: 'POST', body: { name: document.getElementById('i_name').value, role: document.getElementById('i_role').value } }); document.getElementById('i_out').innerHTML = `<p class="hint">Send this link (works once, for 7 days):</p><div class="secret">${esc(r.link)}</div><div class="btnrow" style="margin-top:6px"><button class="btn small" id="share">Share…</button></div>`; document.getElementById('share').onclick = () => (navigator.share ? navigator.share({ title: 'Wellness Hub invite', url: r.link }) : navigator.clipboard.writeText(r.link).then(() => toast('Copied'))); return; }
    if (d.cancelinv !== undefined) { await api(`/api/invites/${d.cancelinv}`, { method: 'DELETE' }); return render(); }
    if (d.disable !== undefined) { const on = d.on === '1'; if (!on && !confirm('Switch this person off? They are signed out everywhere.')) return; await api(`/api/people/${d.disable}`, { method: 'PUT', body: { disabled: !on } }); return render(); }
    if (d.grant !== undefined) { const kind = document.getElementById('g_kind').value; const scopes = ['read', ...[...document.querySelectorAll('.g_scope:checked')].map(i => i.value).filter(s => s !== 'read')]; const r = await api('/api/ai', { method: 'POST', body: { label: document.getElementById('g_kind').selectedOptions[0].text, clientKind: kind, scopes } }); document.getElementById('g_out').innerHTML = `<p class="hint"><b>Shown once.</b> Copy it into the tool now; it cannot be shown again.</p><pre class="code">${esc(setupSnippet(kind, r.token))}</pre>`; return; }
    if (d.revoke !== undefined) { if (!confirm('Revoke this AI tool’s access?')) return; await api(`/api/ai/${d.revoke}`, { method: 'DELETE' }); toast('Revoked'); return render(); }
    if (d.delpk !== undefined) { if (!confirm('Remove this passkey?')) return; await api(`/api/passkeys/${encodeURIComponent(d.delpk)}`, { method: 'DELETE' }); return render(); }
    if (d.addpk !== undefined) { const o = await api('/auth/passkey/options', { method: 'POST', body: {} }); try { const c = await navigator.credentials.create({ publicKey: createOpts(o.publicKey) }); await api('/auth/register/verify', { method: 'POST', body: { challengeId: o.challengeId, credential: credJSON(c), label: deviceLabel() } }); toast('Passkey added'); return render(); } catch (e) { return toast(passkeyError(e, 'create'), 5000); } }
    if (d.devlink !== undefined) { const r = await api('/api/device-link', { method: 'POST', body: {} }); document.getElementById('d_out').innerHTML = `<p class="hint">Open this on the other device within 24 hours:</p><div class="secret">${esc(r.link)}</div>`; return; }
    if (d.logout !== undefined) { await api('/auth/logout', { method: 'POST', body: {} }); S.me = null; return renderSignin(); }
  } catch (e) { fail(e); t.disabled = false; }
});
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  try {
    if (t.dataset.dose !== undefined) { const it = S.stack.items.find(i => i.id === t.dataset.dose); if (it) { it.dose = t.value; saveStackSoon(); } }
    if (t.id === 'pickstack') { const st = S.stacks.find(s => s.id === t.value); await api(`/api/stacks/${st.id}`, { method: 'PUT', body: { ...st, isCurrent: true } }); await loadStacks(); S.check = null; S.review = S.stack?.review ?? null; render(); }
    if (t.dataset.role !== undefined) { await api(`/api/people/${t.dataset.role}`, { method: 'PUT', body: { role: t.value } }); toast('Role changed'); }
  } catch (e) { fail(e); }
});
window.addEventListener('hashchange', () => { if (S.me) render(); else if (/invite=|setpassword=/.test(location.hash)) renderSignin(); });

async function boot() {
  const who = await api('/auth/me').catch(() => ({ user: null }));
  if (!who.user) return renderSignin(who);
  S.me = await api('/api/me');
  await Promise.all([loadLibrary(), loadStacks()]);
  if (!location.hash || location.hash.includes('invite=')) history.replaceState(null, '', '/#/home');
  render();
}
boot();

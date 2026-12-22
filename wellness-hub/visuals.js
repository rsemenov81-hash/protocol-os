// Wellness Hub drawings: molecules, packs, the body map and icons. Pure functions that return SVG strings.
import { MOLECULES } from './molecules.js?v=20261222a';

const r1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------- molecules
// Chain hormones have no small structure to draw, so they are shown as their amino-acid chains, one bead per residue.
const CHAINS = {
  gonadorelin: { seq: ['Glu', 'His', 'Trp', 'Ser', 'Tyr', 'Gly', 'Leu', 'Arg', 'Pro', 'Gly'] },
  hcg: { chains: [['alpha', 92], ['beta', 145]] },
  hmg: { chains: [['FSH', 203], ['LH', 213]] },
};
function chainSvg(id) {
  const c = CHAINS[id];
  if (c.seq) {
    const pts = c.seq.map((t, i) => [28 + i * 31, 72 + (i % 2 ? 26 : -26), t]);
    return `<svg class="mol" viewBox="-6 6 338 132" aria-hidden="true"><polyline class="mb" points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}"/>${pts.map(([x, y, t]) => `<circle class="bead" cx="${x}" cy="${y}" r="18"/><text class="beadt" x="${x}" y="${y + 4}">${t}</text>`).join('')}</svg>`;
  }
  const per = 26; let y = 14, out = '';
  for (const [i, [, n]] of c.chains.entries()) {
    for (let k = 0; k < n; k++) { const row = Math.floor(k / per), col = row % 2 ? per - 1 - (k % per) : k % per; out += `<circle class="${i ? 'dot2' : 'dot1'}" cx="${r1(12 + col * 12.4)}" cy="${y + row * 12.4}" r="4.6"/>`; }
    y += Math.ceil(n / per) * 12.4 + 12;
  }
  return `<svg class="mol" viewBox="0 0 334 ${r1(y - 2)}" aria-hidden="true">${out}</svg>`;
}
export const isBigChain = (id) => !!CHAINS[id]?.chains;
export const hasMol = (id) => !!(MOLECULES[id] || CHAINS[id]);
export function mol(id) {
  if (CHAINS[id]) return chainSvg(id);
  const o = MOLECULES[id]; if (!o) return '';
  const text = (o.t || []).map(([x, y, t, edit, left]) => `<text class="${edit ? 'me-t' : 'mb-t'}" x="${r1(x + (left ? 4.8 : -4.8))}" y="${r1(y + 4.8)}" text-anchor="${left ? 'end' : 'start'}">${t}</text>`).join('');
  return `<svg class="mol" viewBox="${o.v}" aria-hidden="true"><path class="mb" d="${o.b}"/>${o.e ? `<path class="me" d="${o.e}"/>` : ''}${o.g ? `<path class="mg" d="${o.g}"/>` : ''}${text}</svg>`;
}

// ---------------------------------------------------------------- packs: what a compound looks like once it is on your shelf
const label = (id, x, y, w, h) => {
  const o = MOLECULES[id];
  const inner = o ? `<svg x="${x + 3}" y="${y + 9}" width="${w - 6}" height="${h - 12}" viewBox="${o.v}"><path d="${o.b}${o.e || ''}" class="pk-mol"/></svg>`
    : [0, 1, 2].map(i => `<rect x="${x + 5}" y="${y + 13 + i * 6}" width="${(w - 10) * [1, .72, .86][i]}" height="2.4" class="pk-line"/>`).join('');
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="pk-label"/><rect x="${x}" y="${y}" width="${w}" height="6" class="pk-c"/>${inner}`;
};
const PACKS = {
  vial: (id) => `<rect x="21" y="3" width="26" height="10" rx="2.5" class="pk-c"/><rect x="23" y="13" width="22" height="8" class="pk-metal"/><path d="M27 21h14v5c0 4 13 5 13 13v52a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V39c0-8 13-9 13-13z" class="pk-glass"/><path d="M14 46h40v45a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5z" class="pk-fluid"/>${label(id, 14, 52, 40, 32)}`,
  bottle: (id) => `<rect x="14" y="16" width="40" height="15" rx="2.5" class="pk-c"/><path d="M21 20v8M28 20v8M34 20v8M40 20v8M47 20v8" class="pk-ridge"/><path d="M18 31h32v4c5 1 7 4 7 8v48a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5V43c0-4 2-7 7-8z" class="pk-plastic"/>${label(id, 11, 50, 46, 34)}`,
  jar: (id) => `<rect x="9" y="28" width="50" height="14" rx="2.5" class="pk-c"/><path d="M9 42h50v0a5 5 0 0 1 4 5v44a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V47a5 5 0 0 1 4-5z" class="pk-plastic"/>${label(id, 5, 54, 58, 32)}`,
  pump: (id) => `<path d="M22 8h20a4 4 0 0 1 4 4v4H34v10h-8V16h-4z" class="pk-c"/><rect x="20" y="26" width="22" height="7" class="pk-metal"/><rect x="13" y="33" width="38" height="63" rx="5" class="pk-plastic"/>${label(id, 13, 48, 38, 34)}`,
};
export const pack = (kind, id, color) => `<svg class="pack" viewBox="0 0 68 97" style="--c:${color}" aria-hidden="true">${(PACKS[kind] || PACKS.vial)(id)}</svg>`;

// ---------------------------------------------------------------- body map
// Each spot is one group from the side-effect guide; the page wires the taps.
const FIGURE = 'M100 12c17 0 29 13 29 31 0 12-5 22-13 28v13c3 6 13 9 27 13 15 4 22 13 24 28l13 92c1 8-3 14-10 15-6 1-11-3-12-10l-17-78-3 60c0 14 4 24 5 40l-6 176c-1 8-6 12-13 12s-12-4-13-12l-9-142h-4l-9 142c-1 8-6 12-13 12s-12-4-13-12L57 244c1-16 5-26 5-40l-3-60-17 78c-1 7-6 11-12 10-7-1-11-7-10-15l13-92c2-15 9-24 24-28 14-4 24-7 27-13V71c-8-6-13-16-13-28 0-18 12-31 29-31z';
const SPOTS = {
  hair: '<path d="M71 40c0-17 12-28 29-28s29 11 29 28c-7-9-16-13-29-13s-22 4-29 13z"/>',
  brain: '<path d="M80 45c0-9 9-14 19-14v26c-3 3-8 3-10 0-6 0-9-5-9-12zM120 45c0-9-9-14-19-14v26c3 3 8 3 10 0 6 0 10-5 10-12z"/>',
  chest: '<circle cx="77" cy="127" r="14"/><circle cx="123" cy="127" r="14"/>',
  heart: '<path d="M106 164c-12-8-18-15-18-23 0-6 4-10 9-10 4 0 7 2 9 6 2-4 5-6 9-6 5 0 9 4 9 10 0 8-6 15-18 23z"/>',
  artery: '<path d="M40 128l-11 84M160 128l11 84" class="tube"/>',
  liver: '<path d="M66 174c12-6 32-6 50-1-3 13-18 22-34 24-10 1-17-8-16-23z"/>',
  groin: '<circle cx="93" cy="252" r="8.5"/><circle cx="107" cy="252" r="8.5"/>',
  joints: '<circle cx="75" cy="334" r="12"/><circle cx="125" cy="334" r="12"/>',
};
export function bodyMap(spots, on) {
  return `<svg class="bodymap" viewBox="0 0 200 440" role="group" aria-label="Where side effects show up">
    <path class="fig" d="${FIGURE}"/>
    ${spots.map(s => `<g class="spot ${s.i === on ? 'on' : ''} ${s.mine ? 'mine' : ''}" data-symptom="${s.i}">${SPOTS[s.at]}</g>`).join('')}</svg>`;
}

// ---------------------------------------------------------------- icons (24px, one stroke weight)
const ICONS = {
  home: '<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5.5h-5V20H4z"/>',
  library: '<path d="M5 4.5v15M9.5 4.5v15M14 5l4.5 14.2"/>',
  stack: '<path d="M3.5 20h17M6 20v-8.5h4.5V20M7 11.5V8h2.5v3.5M14 20v-6.5h4.5V20M14.5 13.500V11h3.500v2.500"/>',
  peds: '<path d="M12 3.500 19 7.700v8.600l-7 4.200-7-4.200V7.700zM12 8v8"/>',
  inbox: '<path d="M4 13.500 6.500 5h11l2.500 8.500V19H4zM4 13.500h5c.5 2 1.500 2.500 3 2.500s2.500-.5 3-2.500h5"/>',
  access: '<circle cx="12" cy="8.500" r="3.700"/><path d="M4.500 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/>',
  guides: '<path d="M6 4h9l3 3v13H6zM9 11h6M9 15h6"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m15.500 15.500 4.500 4.500"/>',
  plus: '<path d="M12 5.500v13M5.500 12h13"/>',
  check: '<path d="m5.500 12.500 4.500 4.500 8.500-10"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  wake: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 6v3M5.500 9.500l2 2M18.500 9.500l-2 2"/>',
  pre: '<path d="M12 19V6M6.500 11.500 12 6l5.500 5.500"/>',
  post: '<path d="M12 5v13M6.500 12.500 12 18l5.500-5.500"/>',
  meal: '<path d="M7 4v16M4.500 4v5a2.500 2.500 0 0 0 5 0V4M17 20V4c-2.500 1.500-3.500 4.500-3.500 8.500H17"/>',
  bed: '<path d="M19 14.500A7.500 7.500 0 1 1 10 5a6 6 0 0 0 9 9.500z"/>',
  weekly: '<path d="M5 6.500h14V19H5zM5 10.500h14M9 4v4M15 4v4"/>',
  prn: '<path d="M12 5v8M8 9h8M8 18h8"/>',
  any: '<circle cx="12" cy="12" r="7.500"/><path d="M12 8v4l3 2"/>',
};
export const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;

// Wellness Hub pictures: ray-traced photos (img/) with a vector layer on top, plus icons. Pure functions that return markup.
import { MOLECULES } from './molecules.js?v=20261222b';

const r1 = (n) => Math.round(n * 10) / 10;

const V = '?v=20261222b';

// ---------------------------------------------------------------- molecules: ray-traced from each compound's real 3D shape (tools/render-molecules.py)
const CHAINS = new Set(['gonadorelin', 'hcg', 'hmg']);
export const isBigChain = (id) => id === 'hcg' || id === 'hmg';
export const hasMol = (id) => !!(MOLECULES[id] || CHAINS.has(id));
const img = (id, sizes, eager) => `<img class="mol" src="img/mol/${id}-s.webp${V}" srcset="img/mol/${id}-s.webp${V} 440w, img/mol/${id}.webp${V} 1100w" sizes="${sizes}" width="1100" height="660" alt="" decoding="async"${eager ? '' : ' loading="lazy"'}>`;
export const mol = (id, sizes = '280px') => (hasMol(id) ? img(id, sizes) : '');

// The big one in the PEDs guide. The vector layer circles the atoms that changed; positions are fractions of the picture.
const EDITS = {
  methyltestosterone: { at: [[.765, .24]], r: .058, tag: 'Methyl added', to: [.6, .1] },
  dht: { at: [[.343, .711]], r: .075, tag: 'Double bond gone', to: [.3, .93] },
  boldenone: { at: [[.296, .44]], r: .08, tag: 'Double bond added', to: [.22, .17] },
  nandrolone: { at: [[.446, .589]], r: .055, tag: 'Carbon 19 gone', to: [.62, .92] },
};
export function heroMol(id) {
  const e = EDITS[id], file = id === 'dht' || id === 'nandrolone' ? `hero-${id}` : id;
  const ring = e ? e.at.map(([x, y]) => { const [tx, ty] = [e.to[0] * 500, e.to[1] * 300], [cx, cy, r] = [x * 500, y * 300, e.r * 500], d = Math.hypot(tx - cx, ty - cy);
    return `<circle class="co-r" cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" pathLength="1"/><path class="co-l" pathLength="1" d="M${r1(cx + (tx - cx) * r / d)} ${r1(cy + (ty - cy) * r / d)}L${r1(tx)} ${r1(ty)}"/><text class="co-t" x="${r1(tx)}" y="${r1(ty + (ty > cy ? 17 : -7))}" text-anchor="middle">${e.tag}</text>`; }).join('') : '';
  return `<div class="molx">${img(file, '(min-width:900px) 640px, 100vw', true)}<svg viewBox="0 0 500 300" aria-hidden="true">${ring}</svg></div>`;
}

// ---------------------------------------------------------------- packs: rendered empty (tools/render-packs.py), label printed here
const SHOTS = { vial: ['test', 'dht', 'nor19', 'sarm', 'anc', 'peptides', 'ink'], bottle: ['test', 'dht', 'nor19', 'sarm', 'anc', 'medications', 'ink'], jar: ['supplements', 'ink'], pump: ['test', 'dht', 'derm', 'ink'] };
// picture width and height, then the flat front of the label: x, y, w, h
const BOX = { vial: [324, 564, 57, 316, 210, 172], bottle: [324, 564, 50, 308, 224, 180], jar: [414, 564, 53, 342, 308, 158], pump: [324, 564, 62, 302, 200, 184] };
const atoms = (o) => (o.t || []).map(([x, y, t, , left]) => `<text class="at" x="${r1(x + (left ? 7 : -7))}" y="${r1(y + 6.5)}" style="text-anchor:${left ? 'end' : 'start'}">${t}</text>`).join('');
function print(id, name, [x, y, w, h]) {
  const words = String(name).replace(/\s*\(.*\)$/, '').split(/[\s/]+/).filter(Boolean), lines = words.reduce((a, t) => (a.length && (a.at(-1) + ' ' + t).length <= 11 ? [...a.slice(0, -1), a.at(-1) + ' ' + t] : [...a, t]), []).slice(0, 2);
  const size = Math.min(40, w / (.6 * Math.max(4, ...lines.map(l => l.length)))), top = y + 14 + size * .8, end = top + (lines.length - 1) * size, o = MOLECULES[id], left = y + h - end - 16;
  const text = lines.map((l, i) => `<text x="${x + w / 2}" y="${r1(top + i * size)}" font-size="${r1(size)}">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('');
  return text + (o ? `<svg x="${x + 16}" y="${r1(end + 8)}" width="${w - 32}" height="${r1(left)}" viewBox="${o.v}"><path d="${o.b}${o.e || ''}"/>${atoms(o)}</svg>` : [0, 1, 2].map(i => `<rect x="${x + 22}" y="${r1(end + 22 + i * 17)}" width="${r1((w - 44) * [1, .72, .86][i])}" height="5" rx="2"/>`).join(''));
}
export function pack(kind, id, color, name = '') {
  const k = SHOTS[kind] ? kind : 'vial', tone = /--(\w+)/.exec(color)?.[1], box = BOX[k], shot = SHOTS[k].includes(tone) ? tone : 'ink';
  return `<svg class="pack" viewBox="0 0 ${box[0]} ${box[1]}" aria-hidden="true"><image href="img/pack/${k}-${shot}.webp${V}" width="${box[0]}" height="${box[1]}"/><g class="pk-print">${name || MOLECULES[id] ? print(id, name, box.slice(2)) : ''}</g></svg>`;
}

// ---------------------------------------------------------------- body map: a rendered man (tools/render-person.py) with organs drawn over him
// Each spot is one group from the side-effect guide; the page wires the taps. pins are where to tap.
const SPOTS = {
  hair: { pins: [[86, 10]], d: '<path d="M80 24C78 9 88 3 100 3s22 6 20 21c-2-4-4-5-7-5-9 2-18 1-26-1-3 1-5 3-7 6z"/>' },
  brain: { pins: [[113, 25]], d: '<path d="M99 13c-4-3-9-2-11 1-4 1-5 5-4 8-1 4 2 7 6 7 3 2 7 2 9-1zM101 13c4-3 9-2 11 1 4 1 5 5 4 8 1 4-2 7-6 7-3 2-7 2-9-1z"/>' },
  chest: { pins: [[76, 124]], d: '<circle cx="76" cy="124" r="10"/><circle cx="124" cy="124" r="10"/>' },
  heart: { pins: [[107, 119]], d: '<path d="M106 132c-9-6-13-11-13-17 0-5 4-8 8-7 2 0 4 2 5 4 2-3 5-5 9-4 4 1 6 5 5 9-1 6-6 11-14 15zM101 109c-1-5 1-8 4-9M107 111c0-6 3-9 7-9" class="vessel"/>' },
  artery: { pins: [[47, 152]], d: '<path d="M103 112C92 96 74 90 60 96c-8 5-9 30-11 58-1 18-3 34-4 46M107 112c12-16 28-22 40-16 8 5 9 30 11 58 1 18 2 34 3 46" class="tube"/>' },
  liver: { pins: [[88, 153]], d: '<path d="M72 151c7-8 24-9 40-5-4 9-14 15-25 18-9 2-17-3-15-13z"/>' },
  groin: { pins: [[100, 217]], d: '<ellipse cx="100" cy="217" rx="19" ry="9"/>' },
  joints: { pins: [[73, 309], [127, 309]], d: '<circle cx="73" cy="309" r="12"/><circle cx="127" cy="309" r="12"/>' },
};
export function bodyMap(spots, on) {
  const order = [...spots].sort((a, b) => (a.i === on) - (b.i === on));
  return `<svg class="bodymap" viewBox="25 0 150 350" role="group" aria-label="Where side effects show up"><defs><filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.4"/></filter><radialGradient id="hot" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#FF7A9E"/><stop offset=".5" stop-color="#E0195F"/><stop offset="1" stop-color="#8F0A3C"/></radialGradient></defs>
    <image href="img/person.webp${V}" width="200" height="440"/>
    ${order.map(({ i, at, mine }) => `<g class="spot ${i === on ? 'on' : ''} ${mine ? 'mine' : ''}" data-symptom="${i}">${i === on ? `<g class="organ halo" filter="url(#glow)">${SPOTS[at].d}</g><g class="organ">${SPOTS[at].d}</g>` : ''}${SPOTS[at].pins.map(([x, y]) => `<circle class="hit" cx="${x}" cy="${y}" r="15"/>${i === on ? '' : `<circle class="pin" cx="${x}" cy="${y}" r="5"/>`}`).join('')}</g>`).join('')}</svg>`;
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

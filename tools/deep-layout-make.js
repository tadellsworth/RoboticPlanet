// node tools/deep-layout-make.js: the hand-drawn lines of the deep cavern, turned into tiles: writes tools/deep-layout.json.
// Everything is in "layout tiles": (0, 0) is the top left corner of the layout, x to the right, y down, 1 = one tile.
const fs = require('fs'), path = require('path');
const W = 80, H = 58;
let sd = 41; const rnd = () => ((sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const curve = (P, n, closed) => { // a smooth line through the points P (their third number, a width, goes along)
  const out = [], m = P.length, at = (k) => (closed ? P[(k + m) % m] : P[Math.max(0, Math.min(m - 1, k))]);
  for (let k = 0; k < (closed ? m : m - 1); k++) for (let q = 0; q < n; q++) {
    const t = q / n, a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
    out.push(b.map((_, i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t)));
  }
  if (!closed) out.push(P[m - 1].slice());
  return out;
};
const inside = (p, x, y) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on; };
const wander = (p, a) => p.map(([x, y], k) => { const s = Math.sin(k * 0.9) * 0.6 + Math.sin(k * 2.3 + 1) * 0.4; const [px, py] = p[(k + p.length - 1) % p.length], [nx, ny] = p[(k + 1) % p.length], l = Math.hypot(nx - px, ny - py) || 1; return [x + ((ny - py) / l) * a * s, y - ((nx - px) / l) * a * s]; });
const G = Array.from({ length: H }, () => Array(W).fill('#'));
const each = (f) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f(x, y); };
const get = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? G[y][x] : '#');
const fill = (poly, ch, only) => each((x, y) => { if ((!only || only.includes(G[y][x])) && inside(poly, x + 0.5, y + 0.5)) G[y][x] = ch; });

// The cavern, clockwise from the way in (its neck at the south-west).
const edge = wander(curve([[13.4, 40], [12.2, 36], [8, 31], [7, 24], [10, 17], [16, 13], [22, 8], [30, 5.5], [39, 4], [47, 6], [54, 4], [62, 6], [68, 11], [74, 16], [76, 24], [74, 31], [76.5, 38], [71, 45], [64, 48], [57, 52], [49, 50], [42, 53], [34, 54], [27, 51.5], [22, 50], [18.6, 47.2], [15.6, 49], [12.6, 53], [7.6, 54.6], [3.4, 53.2], [3.6, 49.6], [7.6, 48], [11.2, 45.8], [12.8, 43]], 6, true), 0.55);
fill(edge, '.');
// The raised middle: a low, broad rise of the floor (walked over like the rest), a ring of open floor round it.
const rise = curve([[31, 27.5], [33, 22.5], [38, 19.5], [44, 19.6], [48.6, 22], [49.8, 27], [49, 32], [44, 35.2], [37, 35.4], [32.6, 32.4]], 8, true);
fill(rise, '^', '.');
// The mound, solid: 9 by 7 tiles about (40.5, 27.5), its corners rounded off.
each((x, y) => { const dx = (x + 0.5 - 40.5) / 4.75, dy = (y + 0.5 - 27.5) / 3.75; if (dx * dx + dy * dy < 1) G[y][x] = 'M'; });
// Lakes: one by the way in, one in the north-east that runs in under the wall.
const lakeA = wander(curve([[12.5, 29], [13, 24.5], [17, 22], [21, 23], [25, 21.8], [27.5, 25], [26.5, 29.5], [23.5, 32.6], [19.5, 32], [16, 33.2]], 6, true), 0.3);
const lakeB = wander(curve([[55, 12.5], [58, 9.5], [63, 10], [68, 9], [73, 13], [74, 18], [69, 19.6], [65, 17], [60, 18], [56, 16]], 6, true), 0.3);
fill(lakeA, '~', '.'); fill(lakeB, '~', '.');
// Chasms: a long thin one out of the east wall, and the wide pit by the mound.
const crack = curve([[79, 36.5, 2.6], [74, 38, 3], [69, 40.6, 2.4], [63.5, 41.5, 3.2], [58, 44, 2.6], [53, 43.6, 2.8], [48.5, 45.6, 2.0], [45, 45.2, 1.0]], 8);
each((x, y) => { if (G[y][x] !== '.') return; for (const [a, b, w] of crack) if (Math.hypot(x + 0.5 - a, y + 0.5 - b) < w / 2 + 0.12) { G[y][x] = 'x'; return; } });
const pit = wander(curve([[51, 24], [52.2, 20.6], [55.5, 19], [59.2, 20.2], [61, 23.5], [60, 27.2], [56.6, 29], [53, 27.8]], 6, true), 0.25);
fill(pit, 'x', '.^');

// Pillars: an exact lattice, 6 tiles apart both ways, centred on the mound's middle tile; and a few that are not on it.
const pillars = [], put = (x, y, r, h, on) => { if (get(x, y) !== '.' && get(x, y) !== '^') throw new Error(`pillar on ${get(x, y)} at ${x},${y}`); G[y][x] = 'o'; pillars.push({ x: x + 0.5, y: y + 0.5, r, h, lattice: on }); };
for (const [i, j] of [[-1, -3], [0, -3], [1, -3], [-3, -1], [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [-2, -1], [-1, -1], [1, -1], [-2, 0], [4, 0], [-2, 1], [-1, 1], [1, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [2, 2], [5, 1], [-1, 3], [0, 3], [-1, 4]]) put(40 + 6 * i, 27 + 6 * j, 0.62, 4.2, 1);
for (const [x, y, r, h] of [[12, 19, 0.5, 2.6], [66, 22, 0.7, 3.4], [61, 47, 0.55, 3], [51, 9, 0.6, 3.2], [73, 28, 0.5, 2.8]]) put(x, y, r, h, 0);

// Deposits: four rich Crystal fields, two of Uranium.
const fields = [], field = (k, cx, cy, n, sx, sy) => {
  const l = []; each((x, y) => { if (G[y][x] === '.') l.push([Math.hypot((x + 0.5 - cx) / sx, (y + 0.5 - cy) / sy) + rnd() * 0.45, x, y]); });
  const t = l.sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => [q[1], q[2]]); for (const [x, y] of t) G[y][x] = k === 'crystal' ? 'C' : 'U';
  fields.push({ kind: k, x: cx, y: cy, tiles: t });
};
field('crystal', 26, 46.6, 22, 1.7, 1); field('crystal', 22, 13.5, 20, 1.4, 1); field('crystal', 67.5, 27, 22, 1, 1.3); field('crystal', 53.5, 48.6, 18, 1.8, 1);
field('uranium', 43.5, 9, 8, 1.3, 1); field('uranium', 31, 36.4, 8, 1.3, 1);

// Robot parts in ruled rows: each row one kind, all at one angle, at one distance; 7 rows, 0.8 tile apart, pieces 0.8 tile apart. Two places are empty.
const kinds = ['battery', 'wheel', 'plate', 'arm', 'chip', 'foot', 'cable'], angle = { battery: 0, wheel: 0, plate: 0, arm: -0.5, chip: 0, foot: 0, cable: 0 };
const parts = { x0: 54, y0: 31.2, x1: 65, y1: 36.8, step: 0.8, rows: [], items: [] };
kinds.forEach((k, r) => { const y = 31.6 + r * 0.8; parts.rows.push({ y, kind: k }); for (let c = 0; c < 13; c++) { if ((r === 2 && c === 8) || (r === 5 && c === 3)) continue; const x = 54.6 + c * 0.8; if ('.p'.includes(get(x | 0, y | 0))) { parts.items.push({ x: +x.toFixed(2), y: +y.toFixed(2), kind: k, a: angle[k] }); G[y | 0][x | 0] = 'p'; } } });

// Floating masses of Crystal: x, y the middle of its shadow on the floor, r its half width, h how high it hangs (in tiles, up the screen from the shadow).
const crystals = [[55.8, 24.2, 3.1, 2.6], [31, 18.2, 1.9, 2.2], [50.5, 36, 2.2, 2.4], [20.5, 27.2, 2.5, 2.6], [65.5, 14, 2.7, 2.8], [38.5, 45.2, 1.7, 2.0]].map(([x, y, r, h]) => ({ x, y, r, h }));

// Bloom veins: lines from the walls and the lakes to the mound; the third number is the width at that point, in tiles. `of`: the vein a branch leaves.
const veins = [
  { from: 'wall', p: [[39, 3.4, 0.2], [37.2, 9, 0.26], [39.6, 13.6, 0.3], [38.2, 18.6, 0.36], [39.6, 23.6, 0.46]] },
  { from: 'wall', p: [[14, 14, 0.18], [19, 17.4, 0.24], [25.4, 17.2, 0.28], [30.4, 21.4, 0.34], [36.6, 25, 0.46]] },
  { from: 'lake', p: [[24.6, 26.6, 0.26], [29.6, 28.6, 0.3], [32.6, 27.4, 0.36], [36.2, 28, 0.46]] },
  { from: 'wall', p: [[11.4, 36.6, 0.16], [17, 36, 0.22], [23, 34.4, 0.26], [28.4, 34.4, 0.32], [32.6, 31, 0.36], [36.8, 29.8, 0.44]] },
  { from: 'wall', p: [[36.4, 54, 0.18], [36.2, 48.4, 0.24], [38.4, 42.4, 0.28], [37.4, 37.6, 0.34], [39.8, 31, 0.46]] },
  { from: 'wall', p: [[68.6, 47.4, 0.18], [66.4, 43.6, 0.22], [59.4, 39, 0.26], [52.4, 38.4, 0.3], [47, 34.4, 0.36], [43.2, 30.4, 0.46]] },
  { from: 'wall', p: [[76, 26, 0.2], [70.4, 30.6, 0.24], [63, 30.2, 0.28], [55.4, 30.4, 0.32], [49.4, 29.8, 0.36], [44.8, 28.4, 0.46]] },
  { from: 'lake', p: [[60, 15.6, 0.24], [56, 17.2, 0.25], [52.4, 17.6, 0.28], [48.4, 21, 0.34], [44, 25, 0.46]] },
  { of: 0, p: [[37.2, 9, 0.18], [33, 11, 0.14], [30.6, 14.4, 0.08]] }, { of: 0, p: [[39.6, 13.6, 0.18], [43.6, 13.4, 0.14], [46.4, 11.6, 0.06]] },
  { of: 1, p: [[25.4, 17.2, 0.18], [26.4, 12.4, 0.14], [23.6, 10.6, 0.06]] }, { of: 1, p: [[19, 17.4, 0.16], [18.4, 20.8, 0.12], [18.8, 23.6, 0.08]] },
  { of: 3, p: [[17, 36, 0.16], [17.8, 33.6, 0.12], [17.4, 31.4, 0.08]] }, { of: 3, p: [[28.4, 34.4, 0.18], [30, 38.6, 0.14], [28.4, 42.2, 0.06]] },
  { of: 4, p: [[38.4, 42.4, 0.18], [42.6, 41, 0.14], [46.4, 44.4, 0.1]] }, { of: 4, p: [[36.2, 48.4, 0.16], [32, 47.6, 0.12], [29.4, 48.6, 0.05]] },
  { of: 5, p: [[59.4, 39, 0.16], [60.6, 36.8, 0.12], [63.8, 37.6, 0.06]] }, { of: 6, p: [[70.4, 30.6, 0.18], [70.8, 34.6, 0.14], [74.4, 35.4, 0.06]] },
  { of: 6, p: [[55.4, 30.4, 0.18], [55.2, 27.4, 0.16]] }, { of: 7, p: [[52.4, 17.6, 0.18], [54.4, 20.6, 0.16]] }, { of: 7, p: [[48.4, 21, 0.18], [47.4, 16.4, 0.12], [50.2, 13.2, 0.05]] },
].map((v) => ({ ...v, p: curve(v.p, 10).map((q) => q.map((n) => +n.toFixed(3))) }));

// The colony's foothold by the way in. Road tiles as runs; buildings; robots (x, y in tiles, face in radians: 0 east, clockwise).
const runs = [[8, 51, 10, 51], [10, 51, 10, 49], [10, 49, 12, 49], [12, 49, 12, 47], [12, 47, 14, 47], [14, 47, 14, 43], [14, 43, 31, 43], [21, 43, 21, 37], [21, 37, 27, 37]];
const road = []; for (const [x0, y0, x1, y1] of runs) for (let x = x0, y = y0; ; x += Math.sign(x1 - x), y += Math.sign(y1 - y)) { if (!road.some((t) => t[0] === x && t[1] === y)) road.push([x, y]); if (x === x1 && y === y1) break; }
const up = -Math.PI / 2;
const colony = {
  tunnel: { x: 7, y: 51 }, road,
  buildings: [{ type: 'outpost', x: 18, y: 42 }, { type: 'charger', x: 23, y: 42 }, { type: 'mine', x: 24, y: 44 }, { type: 'mine', x: 28, y: 44 }],
  robots: [
    { type: 'hauler', x: 14.5, y: 45.2, face: up }, { type: 'hauler', x: 17.2, y: 43.5, face: 0 }, { type: 'hauler', x: 26, y: 43.5, face: Math.PI }, { type: 'hauler', x: 21.5, y: 40.2, face: up },
    { type: 'warbot', x: 21.4, y: 33.7, face: up, over: 'lake' },
    { type: 'warbot', x: 29.4, y: 37.9, face: -0.55 }, { type: 'warbot', x: 30.4, y: 39.2, face: -0.4 }, { type: 'warbot', x: 28.2, y: 39.6, face: -0.45 }, { type: 'warbot', x: 31.5, y: 41, face: -0.2 }, { type: 'warbot', x: 29.6, y: 41.4, face: -0.25 },
    { type: 'warbot', x: 33.4, y: 43.6, face: 0.1 }, { type: 'warbot', x: 25.3, y: 35.6, face: -0.9 },
  ],
};
for (const [x, y] of road) { if (!'.p='.includes(get(x, y))) console.log('road on', get(x, y), x, y); if (get(x, y) !== '#') G[y][x] = '='; }
for (const b of colony.buildings) { if (!'.C'.includes(get(b.x, b.y))) console.log(b.type, 'on', get(b.x, b.y)); }
for (const u of colony.robots) if (!'.=^'.includes(get(u.x | 0, u.y | 0))) console.log(u.type, 'on', get(u.x | 0, u.y | 0), u.x, u.y);
const out = {
  about: 'One deep cavern, laid out by hand. Units: tiles, (0,0) the top left corner. Made by tools/deep-layout-make.js.',
  w: W, h: H, legend: { '#': 'rock', '.': 'floor', '^': 'floor of the raised middle', '~': 'lake', x: 'chasm', o: 'pillar', M: 'mound', C: 'Crystal deposit', U: 'Uranium deposit', p: 'floor with robot parts', '=': 'road' },
  rows: G.map((r) => r.join('')),
  rise: rise.map((p) => p.map((n) => +n.toFixed(3))), mound: { x: 36, y: 24, w: 9, h: 7, cx: 40.5, cy: 27.5 },
  pillars, crystals, fields, parts, veins, colony,
  cameras: { wide: { x: 40, y: 28.4, z: 16.2 }, middle: { x: 48, y: 27, z: 40 }, foothold: { x: 23.4, y: 40.4, z: 36 } },
};
// (one line for each row and each item, so it reads and diffs well)
const js = JSON.stringify(out, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)(?:,\s+(-?[\d.]+))?\s+\]/g, (m, a, b, c) => `[${a}, ${b}${c === undefined ? '' : ', ' + c}]`).replace(/\{\n\s+("[^{}\[\]]*?)\n\s+\}/g, (m, a) => `{ ${a.replace(/\n\s+/g, ' ')} }`);
fs.writeFileSync(path.join(__dirname, 'deep-layout.json'), js + '\n');
const n = {}; for (const r of G) for (const c of r) n[c] = (n[c] || 0) + 1;
console.log(JSON.stringify(n), pillars.length, 'pillars,', pillars.filter((p) => p.lattice).length, 'on the lattice;', parts.items.length, 'parts');
if (process.argv[2]) console.log(out.rows.map((r, y) => String(y).padStart(2) + ' ' + r).join('\n'));

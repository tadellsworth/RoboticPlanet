'use strict';
/* The Salt Mirror: draft of the map, for the plan page. */
const SALT = {
  base: [18, 61],
  land: [[17, 60.5, 11.5, 7.6], [25, 62.5, 8, 6.2], [9.5, 62.5, 4.5, 3.8], [15, 45.5, 3.7, 2.7], [17.4, 44, 2.2, 1.6], [31, 50, 3.4, 2.4], [29.2, 51.4, 2, 1.7]], mid: [24, 36, 5.6, 3.9], // firm ground: [x, y, half width, half height], on a map of 48 by 72
  ridge: [[9, 57], [5.4, 50], [6.8, 41], [5.2, 32], [8, 22.5], [13.5, 15.8], [20, 11.5]], wide: 1.35, // the long firm way up the side
  eyes: [[23, 50.4, 2.1, 1.3], [24.6, 51.2, 1.1, 0.9], [11.4, 37.4, 1.5, 2.2], [34, 42.4, 2.4, 1.5], [35.8, 43.4, 1.2, 1.1]], // open brine
  rock: [[8.5, 65.5, 1.5], [29.5, 64.5, 1.4], [20, 34, 1.1], [13, 44.4, 0.8], [33, 51.2, 0.9], [26, 68, 1.2]],
  fields: [['ore', 24.5, 61.5, 6], ['soil', 11.5, 60.5, 9], ['crystal', 13, 55.8, 6], ['stalk', 18, 66.6, 8], ['stone', 27, 57.6, 5], ['ore', 15.6, 45.6, 6], ['stone', 17.6, 46.6, 3], ['crystal', 30.6, 49.6, 7], ['ore', 22.4, 37, 7], ['crystal', 24, 39, 3], ['oil', 36.4, 45.2, 3]],
};
function saltGap(x, y, l, seed) { const a = Math.atan2((y - l[1]) / l[3], (x - l[0]) / l[2]), n = fbm(Math.cos(a) * 1.6 + l[0], Math.sin(a) * 1.6 + l[1], seed, 3) - 0.5; return (1 - Math.hypot((x - l[0]) / l[2], (y - l[1]) / l[3]) + n * 0.5) * Math.min(l[2], l[3]); }
function saltSeg(x, y, p) { let d = 99; for (let k = 1; k < p.length; k++) d = Math.min(d, gemSeg(x, y, p[k - 1][0], p[k - 1][1], p[k][0], p[k][1])); return d; }
/** How far inside firm ground (x, y) is, in tiles (below 0: out on the crust); and inside open brine. (Both halves of the map.) */
function saltFirm(x, y, seed) { const half = (u, v) => { let b = -99; for (const l of SALT.land) b = Math.max(b, saltGap(u, v, l, seed)); return Math.max(b, SALT.wide + (fbm(u / 2.2, v / 2.2, seed + 9, 2) - 0.5) * 1.1 - saltSeg(u, v, SALT.ridge)); }; const m = (saltGap(x, y, SALT.mid, seed) + saltGap(48 - x, 72 - y, SALT.mid, seed)) / 2; return Math.max(m, half(x, y), half(48 - x, 72 - y)); }
function saltEye(x, y, seed) { let b = -99; for (const l of SALT.eyes) b = Math.max(b, saltGap(x, y, l, seed), saltGap(48 - x, 72 - y, l, seed)); return b; }
function saltMap(seed, W, H, cfg) {
  const O = SALT, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const terrain = new Uint8Array(N).fill(T_GROUND), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1), firm = new Uint8Array(N);
  const rng = makeRng((seed ^ 0x5a17) >>> 0), both = (t, fn) => { fn(t); fn(N - 1 - t); };
  for (let t = 0; t < N; t++) { const x = t % W + 0.5, y = (t / W | 0) + 0.5; if (saltFirm(x, y, seed) > 0) firm[t] = 1; else if (saltEye(x, y, seed) > 0.05) { terrain[t] = T_ROCK; firm[t] = 2; } }
  for (const [x, y, r] of O.rock) for (let t = 0; t < N; t++) if (Math.hypot(t % W + 0.5 - x, (t / W | 0) + 0.5 - y) < r && firm[t] === 1) both(t, (q) => { terrain[q] = T_ROCK; });
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  for (const [kind, x, y, n] of O.fields) { const near = [];
    for (let t = 0; t < N; t++) { const i = t % W, j = t / W | 0; if (terrain[t] !== T_GROUND || res[t] || fert[t] || (kind !== 'oil' && firm[t] !== 1) || Math.hypot(i - O.base[0], j - O.base[1]) < 3.4) continue; const d = Math.hypot(i + 0.5 - x, j + 0.5 - y); if (d < 5) near.push([d + rng() * 0.9, t]); }
    near.sort((a, b) => a[0] - b[0]); for (const [, t] of near.slice(0, n)) both(t, (q) => { if (kind === 'soil') { fert[q] = 1; return; } res[q] = TYPE[kind]; amt[q] = clamp(Math.round(RES[res[q]].amount * RPR.amount), 1, 255); }); }
  return { terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: O.base[0], y: O.base[1] }, { x: W - 1 - O.base[0], y: H - 1 - O.base[1] }], spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null, salt: { firm: [...firm] } };
}

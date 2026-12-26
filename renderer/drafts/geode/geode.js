'use strict';
/*
 * The Geode (SHAPE_PRESETS geode; IDEAS.md): the inside of a hollow crystal, for two. This file holds the map (geodeMap) and
 * where the light goes (geodeLight). Angles are eighths of a turn: 0 right, 2 down, 4 left, 6 up.
 * One half of the map is the other turned half a turn.
 */
const GEODE = {
  ver: 1, seed: 0x6e0de,
  base: [17, 61], half: [21.3, 33.2], pow: 2.6,
  ridges: [[[2, 52], [8.8, 52.6]], [[13.2, 52.6], [19.4, 51.8]], [[28.6, 52.2], [34.4, 52.9]], [[7.4, 40.4], [8.6, 40.7]], [[12.4, 41.3], [14.2, 41.5]], [[19, 44.2], [19.6, 46.6]], [[29.4, 44.4], [28.6, 46.6]], [[33.8, 41.3], [35.5, 41.0]], [[39.6, 40.4], [41.0, 40.0]]],
  // crystals: [x, y, the way they point, kind]: 'turn' robots can turn, 'wall' stand in the wall and can't be, 'src' under a crack in the roof
  gems: [[24.5, 55.5, 0, 'turn'], [37.5, 49.5, 4, 'turn'], [10.5, 49.5, 6, 'turn'], [43.5, 55.5, 5, 'wall'], [5.5, 55.5, 0, 'src'], [3.5, 35.5, 0, 'src']],
  burst: [[11, 52.6], [10.5, 41], [16.6, 41.9], [32.2, 41.6], [27, 52], [20.8, 47.8]],
  fields: [['ore', 24, 61.5, 1.7, 6], ['soil', 30.5, 60.6, 1.9, 8], ['crystal', 9.8, 59.6, 1.7, 7], ['stalk', 19, 66, 1.9, 8], ['stone', 35, 58.5, 1.6, 5], ['crystal', 33, 64.5, 1.8, 7], ['oil', 39.6, 59, 1.2, 3],
    ['ore', 29.6, 39.6, 1.9, 8], ['crystal', 7, 45, 1.9, 8], ['crystal', 40.6, 45.4, 1.9, 8], ['stone', 32.4, 46.6, 1.5, 5], ['stalk', 15.5, 46.2, 1.7, 6], ['crystal', 24, 43.6, 1.3, 4], ['soil', 34.4, 37.8, 1.4, 5], ['oil', 6.6, 38.6, 1.1, 3]],
};

/** The Geode: what generateMap returns. */
function geodeMap(seed, W, H, cfg) {
  const O = GEODE, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], kx = W / 48, ky = H / 72;
  const terrain = new Uint8Array(N).fill(T_ROCK), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const mir = (t) => N - 1 - t, rng = makeRng((seed ^ O.seed) >>> 0), sH = seed * 7 + 3, both = (t, fn) => { fn(t); fn(mir(t)); };
  const wob = (x, y) => (fbm(x / 5.5, y / 5.5, sH, 3) + fbm((W - x) / 5.5, (H - y) / 5.5, sH, 3) - 1) * 0.17;
  const inside = (x, y) => 1 + wob(x, y) - Math.abs((x - W / 2) / (O.half[0] * kx)) ** O.pow - Math.abs((y - H / 2) / (O.half[1] * ky)) ** O.pow; // (over 0: in the hollow)
  const seg = (x, y, [[ax, ay], [bx, by]]) => { const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - ax - dx * k, y - ay - dy * k); };
  const turn = ([x, y]) => [W - x, H - y], ridges = [...O.ridges, ...O.ridges.map((r) => r.map(turn))].map((r) => r.map(([x, y]) => [x * kx, y * ky]));
  const gems = [...O.gems, ...O.gems.map(([x, y, a, k]) => [48 - x, 72 - y, (a + 4) % 8, k])].map(([x, y, a, k]) => [x * kx, y * ky, a, k]), burst = [...O.burst, ...O.burst.map(([x, y]) => [48 - x, 72 - y])].map(([x, y]) => [x * kx, y * ky]);
  gems.push([W / 2, H / 2, -1, 'heart']) /* (it points at the roof until robots turn it) */;
  for (let t = 0; t < N; t++) { const x = t % W + 0.5, y = ((t / W) | 0) + 0.5; if (inside(x, y) > 0 && !ridges.some((r) => seg(x, y, r) < 0.95)) terrain[t] = T_GROUND; }
  const solid = {}; const stand = (x, y, r, k) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (i >= 0 && j >= 0 && i < W && j < H && Math.hypot(i + 0.5 - x, j + 0.5 - y) < r) { terrain[j * W + i] = T_ROCK; solid[j * W + i] = k; } };
  gems.forEach(([x, y, , k], i) => stand(x, y, k === 'heart' ? 2.3 : 1.05, i + 1)); burst.forEach(([x, y], i) => stand(x, y, 0.95, 100 + i));
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  for (const [kind, u, v, r, n] of O.fields) {
    const x = u * kx, y = v * ky, near = []; for (let j = Math.floor(y - 4); j <= y + 4; j++) for (let i = Math.floor(x - 4); i <= x + 4; i++) { const t = j * W + i; if (i > 1 && j > 1 && i < W - 2 && j < H - 2 && terrain[t] === T_GROUND && !res[t] && !fert[t]) near.push([Math.hypot(i + 0.5 - x, j + 0.5 - y) + rng() * 0.9, t]); }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [, t] of near.slice(0, n)) both(t, (q) => { if (kind === 'soil') fert[q] = 1; else { res[q] = TYPE[kind]; amt[q] = clamp(Math.round(RES[res[q]].amount * RPR.amount * (kind === 'ore' ? 0.6 : kind === 'crystal' ? 1.8 : 1.2)), 1, 255); } });
  }
  const [bx, by] = [Math.round(O.base[0] * kx), Math.round(O.base[1] * ky)];
  return { terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }], spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null, geode: { gems, burst, ridges, solid, broken: {} } };
}
function geodeStart(m) { S.geode = m; }

/**
 * Where the light goes: [{ x, y, x1, y1, a, on, from, to }], one for each crystal that has any, `on` the sources in it as bits. What
 * reaches a crystal leaves it the way it points; rock and unbroken heaps stop it. Two sources in one place burn.
 */
function geodeLight(G = S.geode) {
  const W = S.W, n = G.gems.length, src = G.gems.map((g, i) => i).filter((i) => G.gems[i][3] === 'src'), mask = new Array(n).fill(0), next = new Array(n).fill(-1), end = new Array(n);
  G.gems.forEach(([x, y, a, k], i) => {
    if (a === -1) return; const c = Math.cos(a * Math.PI / 4), s = Math.sin(a * Math.PI / 4); let d = k === 'heart' ? 2.6 : 1.3;
    for (; d < 120; d += 0.1) { const X = Math.floor(x + c * d), Y = Math.floor(y + s * d); if (!inMap(X, Y)) break; const t = Y * W + X, q = G.solid[t]; if (q && (q < 100 ? G.gems[q - 1][3] === 'gone' : G.broken[q - 100])) continue; if (q && q < 100 && q - 1 !== i) { next[i] = q - 1; break; } if (S.terrain[t] === T_ROCK && q !== i + 1) break; }
    end[i] = [x + c * d, y + s * d];
  });
  src.forEach((i, k) => { mask[i] = 1 << k; });
  for (let go = true; go;) { go = false; for (let i = 0; i < n; i++) if (mask[i] && next[i] >= 0 && G.gems[next[i]][3] !== 'src' && (mask[next[i]] | mask[i]) !== mask[next[i]]) { mask[next[i]] |= mask[i]; go = true; } }
  return G.gems.map(([x, y, a], i) => (mask[i] && a >= 0 ? { x, y, x1: next[i] >= 0 && G.gems[next[i]][3] !== 'heart' ? G.gems[next[i]][0] : end[i][0], y1: next[i] >= 0 && G.gems[next[i]][3] !== 'heart' ? G.gems[next[i]][1] : end[i][1], a, on: mask[i], from: i, to: next[i] } : null)).filter(Boolean);
}

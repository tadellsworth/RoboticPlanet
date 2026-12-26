'use strict';
/*
 * Under the Ice: the second ocean map (SHAPE_PRESETS ocean and ice; IDEAS.md, "Next map: Under the Ice"). A dark sea
 * beneath a frozen ceiling. This file holds the map (iceMap, called by oceanMap in js/ocean.js) and what is its own:
 *   lead     the open crack across the ceiling (S.ocean.ice.lead, a list of tiles): daylight, and no ice to fall.
 *   wall     heaps of old ice on the sea bed (S.ocean.ice.wall): rock to every robot, until a blast opens them.
 *   plate    the ceiling in plates: which one is over each tile (S.ocean.ice.plate), 0 where there is none (the lead).
 *   thick    how much a plate takes: 1 thin (along the lead), 2 ordinary, 3 thick (over a Command Base).
 * One half of the map is the other turned half a turn, as on The Grey Sound.
 */
const ICE = {
  ver: 1,
  seed: 0x1cece,
  base: [0.28, 0.865],  // a Command Base stands here (the rival's: the same, turned half a turn)
  // The lead: a winding crack from side to side, `slope` tiles down for each tile across, `w` tiles wide and `pool` more in the middle.
  lead: { slope: 0.42, w: 4.4, pool: 3.2, reach: 9, bend: 2.2 },
  // The ice wall before each base: `off` tiles from the lead's middle toward the base, `w` thick, with gaps [across 0..1, tiles wide].
  wall: { off: 16.5, w: 2.6, bend: 2.4, gaps: [[0.2, 5], [0.72, 3]] },
  // Loose heaps on the way: [u, v, half length, half width, turned].
  heaps: [[0.56, 0.665, 3.4, 1.1, 0.5], [0.93, 0.745, 2.4, 1.2, 1.2], [0.05, 0.585, 2.2, 1.1, 0.3]],
  caves: [
    { u: 0.86, v: 0.93, rx: 2.5, ry: 1.9, mouths: [[-1, 0, 2]] },
    { u: 0.8, v: 0.735, rx: 3.3, ry: 2.1, mouths: [[0, -1, 3], [-1, 0, 2]] },
  ],
  vents: [[0.36, 0.605]],
  hide: [[0.545, 0.765, 1.9], [0.12, 0.485, 2]],
  plate: 5.2,           // about this many tiles from the middle of one plate to the next
  thick: 11,            // tiles round a Command Base under thick ice
  thin: 5.5,            // tiles from the lead's middle under thin ice
  home: [['ore', -5, -6, 1.6, 0.9, 5], ['crystal', 5, -6, 1.6, 0.9, 5], ['stalk', -7, -1, 2, 0.85, 9], ['stone', 7, 0, 1.8, 0.9, 7],
    ['stalk', -5, 5, 1.4, 0.8, 4], ['stone', 3, 6, 1.2, 0.8, 4], ['soil', 0, -7.5, 1.8, 0.85, 7]],
  fields: [['ore', 0.5, 0.535, 2, 7], ['crystal', 0.26, 0.455, 1.7, 6], ['crystal', 0.64, 0.585, 1.4, 4], ['ore', 0.66, 0.9, 1.7, 5], ['oil', 0.52, 0.93, 1.3, 4],
    ['oil', 0.22, 0.6, 1.2, 3], ['crystal', 0.6, 0.83, 1.6, 5], ['stone', 0.485, 0.612, 1.6, 5], ['stalk', 0.9, 0.655, 1.8, 7], ['stalk', 0.92, 0.835, 2, 8],
    ['ore', 0.1, 0.545, 1.6, 5], ['soil', 0.7, 0.62, 1.8, 7], ['stalk', 0.35, 0.525, 1.6, 6]],
};

/** Under the Ice (oceanMap): what generateMap returns. */
function iceMap(seed, W, H, cfg) {
  const I = ICE, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const terrain = new Uint8Array(N).fill(T_GROUND), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1), cave = new Uint8Array(N);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const X = (u) => u * (W - 1), Y = (v) => v * (H - 1), rng = makeRng((seed ^ I.seed) >>> 0), sH = seed * 7 + 11, k0 = W / 48;
  const both = (t, fn) => { fn(t); fn(mir(t)); };
  const bx = Math.round(X(I.base[0])), by = Math.round(Y(I.base[1])), kept = new Uint8Array(N), cx0 = (W - 1) / 2, cy0 = (H - 1) / 2;
  const mid = (i) => { const q = (i - cx0) / cx0; return cy0 + (i - cx0) * I.lead.slope + dsin(q * 5.2) * I.lead.bend * k0; }; // (odd about the middle, so it is its own twin)

  // 1) The lead: which tiles have open water over them.
  const lead = [], off = (i, j) => (j - mid(i)) * 0.92; // (tiles from its middle, across it)
  for (let t = 0; t < N; t++) {
    const m = Math.min(t, mir(t)), i = m % W, j = (m / W) | 0, d = dist(i, j, cx0, cy0);
    const w = I.lead.w / 2 + I.lead.pool * clamp(1 - d / (I.lead.reach * k0), 0, 1) + (fbm(i / 3.4, j / 3.4, sH, 2) - 0.5) * 2.2;
    if (Math.abs(off(i, j)) <= w) lead.push(t);
  }

  // 2) The ice on the sea bed: a wall before each base, and loose heaps.
  const wall = [], ice = new Uint8Array(N), heap = (t) => { if (!ice[t] && terrain[t] === T_GROUND && !kept[t]) { ice[t] = 1; terrain[t] = T_ROCK; } };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const d = off(i, j) - I.wall.off * k0 - dsin(i / (W - 1) * 7.5 + 0.6) * I.wall.bend, w = I.wall.w / 2 + (fbm(i / 2.6, j / 2.6, sH + 5, 2) - 0.5) * 1.6;
    if (Math.abs(d) > w || I.wall.gaps.some(([u, g]) => Math.abs(i - X(u)) <= g / 2)) continue;
    both(id(i, j), heap);
  }
  for (const [u, v, a, b, turn] of I.heaps) for (let j = Math.floor(Y(v) - a - 2); j <= Y(v) + a + 2; j++) for (let i = Math.floor(X(u) - a - 2); i <= X(u) + a + 2; i++) {
    if (!inside(i, j)) continue;
    const dx = i - X(u), dy = j - Y(v), p = dx * dcos(turn) + dy * dsin(turn), q = -dx * dsin(turn) + dy * dcos(turn), e = 0.8 + 0.5 * fbm(i / 2, j / 2, sH + 9, 2);
    if ((p * p) / (a * a) + (q * q) / (b * b) <= e) both(id(i, j), heap);
  }

  // 3) The sea caves, as on The Grey Sound: a floor, the rock round it, and the mouths through it.
  for (const c of I.caves) {
    const cx = X(c.u), cy = Y(c.v), rx = c.rx, ry = c.ry, m = OCEAN.rock;
    for (let j = Math.floor(cy - ry - 4); j <= Math.ceil(cy + ry + 4); j++) for (let i = Math.floor(cx - rx - 4); i <= Math.ceil(cx + rx + 4); i++) {
      if (!inside(i, j)) continue;
      const t = id(i, j), sq2 = (a, b) => ((i - cx) / a) * ((i - cx) / a) + ((j - cy) / b) * ((j - cy) / b);
      if (sq2(rx, ry) <= 1) both(t, (u) => { terrain[u] = T_GROUND; cave[u] = 1; ice[u] = 0; });
      else if (sq2(rx + m, ry + m) <= 1 && cave[t] !== 1) both(t, (u) => { terrain[u] = T_ROCK; cave[u] = 2; ice[u] = 0; });
    }
    for (const [dx, dy, w] of c.mouths) for (let s = 0; s <= Math.max(rx, ry) + 3; s += 0.4) for (let q = -(w - 1) / 2; q <= (w - 1) / 2 + 0.01; q += 0.5) {
      const i = Math.round(cx + dx * s - dy * q), j = Math.round(cy + dy * s + dx * q);
      if (inside(i, j) && cave[id(i, j)] === 2) both(id(i, j), (u) => { terrain[u] = T_GROUND; cave[u] = 1; });
    }
  }
  for (let t = 0; t < N; t++) if (ice[t]) wall.push(t);

  // 4) The hot vents and the hiding kelp.
  const vents = [], hide = [];
  for (const [u, v] of I.vents) both(id(Math.round(X(u)), Math.round(Y(v))), (t) => { if (terrain[t] === T_GROUND && !kept[t]) { kept[t] = 1; vents.push(t); } });
  for (const [u, v, r] of I.hide) {
    const cx = X(u), cy = Y(v), one = [];
    for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if (inside(i, j) && dist2(i, j, cx, cy) <= r * r && terrain[id(i, j)] === T_GROUND && !kept[id(i, j)] && !cave[id(i, j)]) one.push(id(i, j));
    for (const t of one) both(t, (q) => { kept[q] = 1; });
    hide.push(one, one.map(mir).reverse());
  }

  // 5) The deposits, each with its twin.
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  const byIce = (t) => { for (let q = 0; q < 9; q++) { const i = t % W + (q % 3) - 1, j = ((t / W) | 0) + ((q / 3) | 0) - 1; if (inside(i, j) && ice[id(i, j)]) return true; } return false; };
  const free = (t) => terrain[t] === T_GROUND && !res[t] && !fert[t] && !kept[t] && !cave[t] && !byIce(t); // (nothing right beside the ice, whose heaps lean over it)
  const field = (kind, x, y, r, fill, least) => {
    const R = Math.max(r, 4.5), near = []; let have = 0;
    for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
      if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
      const t = id(i, j), d = dist2(i, j, x, y);
      if (d <= R * R && free(t) && dist2(i, j, bx, by) > OCEAN.kit * OCEAN.kit && dist2(i, j, W - 1 - bx, H - 1 - by) > OCEAN.kit * OCEAN.kit) near.push([d, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const put = (t) => { both(t, (u) => { if (kind === 'soil') fert[u] = 1; else res[u] = TYPE[kind]; }); have++; };
    for (const [d, t] of near) if (d <= r * r && rng() < fill * (1 - 0.45 * d / (r * r + 0.01)) && free(t)) put(t);
    for (const [, t] of near) { if (have >= least) break; if (free(t)) put(t); }
  };
  for (const [kind, dx, dy, r, fill, least] of I.home) field(kind, bx + dx, by + dy, r, fill, least);
  for (const [kind, u, v, r, least] of I.fields) field(kind, X(u), Y(v), r, kind === 'oil' ? 0.95 : 0.85, least);
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) if (res[t]) {
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    amt[t] = clamp(Math.round(RES[res[t]].amount * RPR.amount * (RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1) * OCEAN.rich), 1, 255);
  }

  // 6) The ceiling: plates round points on a loose grid, a twin for each.
  const open = new Uint8Array(N), at = [], plate = new Uint8Array(N), thick = [0]; for (const t of lead) open[t] = 1;
  for (let y = I.plate / 2; y < H / 2 + I.plate; y += I.plate * 0.9) { const odd = Math.round(y / I.plate) & 1; for (let x = (odd ? 0 : I.plate / 2); x < W + I.plate / 2; x += I.plate) at.push([x + (rng() - 0.5) * 3, y + (rng() - 0.5) * 2.6]); }
  const n = at.length, all = [...at, ...at.map(([x, y]) => [W - 1 - x, H - 1 - y])], who = new Uint16Array(N), seen = new Map();
  for (let t = 0; t <= (N - 1) >> 1; t++) { let best = -1, bd = 1e9; const i = t % W, j = (t / W) | 0; for (let k = 0; k < all.length; k++) { const d = dist2(i, j, all[k][0], all[k][1]); if (d < bd) { bd = d; best = k; } } who[t] = best; who[mir(t)] = (best + n) % (2 * n); }
  for (let t = 0; t < N; t++) if (!open[t]) { let k = seen.get(who[t]); if (!k) { seen.set(who[t], (k = seen.size + 1)); const [x, y] = all[who[t]]; thick[k] = Math.min(dist(x, y, bx, by), dist(x, y, W - 1 - bx, H - 1 - by)) <= I.thick ? 3 : Math.abs(off(x, y)) <= I.thin + 1.5 ? 1 : 2; } plate[t] = k; }
  return {
    terrain, res, amt, grow, elev, ramp, fert, cave, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    ocean: { v: OCEAN.ver, br: [], vents, hide, ice: { v: I.ver, lead, wall, plate: [...plate], thick } },
  };
}

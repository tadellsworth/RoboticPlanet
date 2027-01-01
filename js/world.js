'use strict';
/*
 * Terrafall — world state: map generation, entities, territory, placement rules, save/load.
 *
 * All game state lives in the global `S` and is plain JSON-friendly data (entities refer to
 * each other by numeric id, never by object reference), so saving is just serialising S.
 */

let S = null;

function tIdx(i, j) { return j * S.W + i; }
function inMap(i, j) { return i >= 0 && j >= 0 && i < S.W && j < (S.ug ? S.ug.rows : S.H); }
/*
 * Caves under the map (S.ug: js/caves.js, UG in js/defs.js). The grid has more rows then: the surface's own (0 to S.H - 1,
 * as in any game), UG.gap rows of solid rock, and the caves', each cave tile S.ug.k rows below the surface tile it lies
 * under. S.H stays the surface's height: what asks for the map's edge, its middle or its whole ground means the surface.
 * mapRows() is the whole grid's height, for whatever keeps an array of tiles or works round something that may stand in a cave.
 */
/** Rows of the whole grid: the surface's, and the caves' below them. */
function mapRows() { return S.ug ? S.ug.rows : S.H; }
/** The surface's height, where there are caves: the first row that is not the surface's. (S.H itself, but while a rival thinks on Blackrock: brockThink, js/blackrock-ai.js.) */
function ugTop() { return S.ug.k - UG.gap; }
/** Is row (or height) y down in the caves' rows? */
function ugRow(y) { return !!S.ug && y >= ugTop(); }
/** Which level height y is on: 0 the surface, 1 the caves under it, 2 the great cavern under those (js/deep.js), once somebody has dug down to it. */
function ugTier(y) { return !S.ug || y < ugTop() ? 0 : S.uc && S.uc.open && ucRow(y) ? 2 : 1; }
/** Are heights y1 and y2 on the same level? */
function ugSame(y1, y2) { return !S.ug || ugTier(y1) === ugTier(y2); }
/** Height y as it lies on the plan of the surface (a cave's, the surface's right above it; in the great cavern under them, js/deep.js: the map's last row). */
function ugFlat(y) { return S.ug && y >= ugTop() ? Math.min(y - S.ug.k, ugTop() - 1) : y; }
/** The same, but down in the great cavern as many rows south of the map as it lies: for how far away it is. */
function ugPlanY(y) { return S.ug && y >= ugTop() ? y - S.ug.k : y; }
/**
 * How far apart two points are for choosing the nearest of several (a store, a charger, who goes): as ever on one level; from one
 * level to the other as on the plan, the way there being a tunnel, and UG.cross tiles more. ugD2 is its square. (Ranges, sight
 * and claims keep to dist2: there the levels are far apart, as they lie in the grid.)
 */
function ugD(ax, ay, bx, by) {
  const dx = ax - bx;
  if (!S.ug || (ay >= ugTop()) === (by >= ugTop())) { const dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  const dy = ugPlanY(ay) - ugPlanY(by);
  return Math.sqrt(dx * dx + dy * dy) + UG.cross;
}
function ugD2(ax, ay, bx, by) {
  if (!S.ug || (ay >= ugTop()) === (by >= ugTop())) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  const d = ugD(ax, ay, bx, by);
  return d * d;
}
/** The same along the grid (steps across and down). */
function ugMan(ax, ay, bx, by) { return !S.ug || (ay >= ugTop()) === (by >= ugTop()) ? Math.abs(ax - bx) + Math.abs(ay - by) : Math.abs(ax - bx) + Math.abs(ugPlanY(ay) - ugPlanY(by)) + UG.cross; }
/** Tile t's place on the plan of the surface: itself, or for a cave tile the surface tile right above it (in the great cavern: one in the map's last row). */
function ugFold(t) { if (!S.ug || t < ugTop() * S.W) return t; const f = t - S.ug.k * S.W; return f < ugTop() * S.W ? f : (ugTop() - 1) * S.W + (f % S.W); }
function getE(id) { return id ? S.byId.get(id) || null : null; }

/* ------------------------------------------------------------------ map generation */

/* What a tile of The Narrows's shape is (narrowsPlan): 0 the land outside it. */
const NK_ROCK = 1, NK_SHELF = 2, NK_HILL = 3, NK_RAMP = 4, NK_OPEN = 5, NK_TARN = 6;

/**
 * The Narrows, the Narrows (NARROWS): its whole shape on a W x H planet, worked out from the seed alone. Two mountains come
 * in from the sides and leave one wide neck in the middle of the planet, where a steep hill stands with a ramp toward each
 * colony; a shelf road, a step up, runs round each mountain: along the neck's edge at the middle line (a balcony over the
 * lane), then out in a slow S to a door in the mountain's foot on either side. Below the neck lies an open forecourt, and an
 * open valley runs from it home. Laid out on player 0's (bottom) half, each tile with its twin turned half round.
 * kind: what each tile is (NK_*). dz: how many steps it is from the shape's own ground (the neck, hill, shelves and ways),
 * dm: from the mountains. mouths: for each shelf road the row of tiles at the top of its ramp (the bottom half's), where a
 * Wall shuts it. wide: the two lanes and the hill (the bottom half's), too wide to wall. ore, crystal, oil, home: its fields
 * [x, y, radius] on the bottom half; scree: a place at each mountain's foot; balcony: a tile on one balcony.
 * home2: how far out from the middle each of two allies side by side lands (2 vs 2: pairMap), each with its own valley home; 0 for one colony.
 */
function narrowsPlan(seed, W, H, home2 = 0) {
  const P = NARROWS, N = W * H, half = H >> 1, hW = W >> 1, r = makeRng((seed ^ 0x6c3a9e15) >>> 0), sN = seed * 47 + 29;
  let z = 0;
  SIZE_PRESETS.forEach((s, k) => { if (Math.abs(s.w - W) < Math.abs(SIZE_PRESETS[z].w - W)) z = k; });
  const hw = P.hw[z], hl = P.hl[z], nw = hw + P.lane[z], side = P.side[z], mw = hW - nw, ta = P.ta[z], te = P.te[z], bR = H - 7 - half;
  const flip = r() < 0.5, kind = new Uint8Array(N), sc = 2.6 + z * 0.55;
  // A tile by its side (0 or 1, right or left before the mirror), its column out from the middle and its row down from the
  // middle line: its middle lies k + 0.5 across and row + 0.5 down.
  const tile = (s, k, row) => (half + row) * W + ((s === 0) !== flip ? hW + k : hW - 1 - k);
  const mid = (u, v) => [(W - 1) / 2 + (flip ? -u : u), (H - 1) / 2 + v]; // (a place, not a tile)
  const noise = (s, k, row, n) => fbm(k / sc, row / sc, sN + s * 101 + n * 1009, 3) - 0.5;
  // The mountains' outline: how far down each reaches at column k.
  const reach = [0, 1].map(() => ta + (te - ta) * (P.reach[0] + (P.reach[1] - P.reach[0]) * r()));
  const T = (s, k) => { const q = clamp((k + 0.5 - nw) / mw, 0, 1); return ta + (reach[s] - ta) * q * (1.25 - 0.25 * q); };
  const doors = [0, 1].map(() => clamp(Math.round(nw + mw * (P.door[0] + (P.door[1] - P.door[0]) * r()) - side / 2), nw + 1, hW - side - 1));
  const rows = [0, 0], mouths = [], put = (t, v) => { kind[t] = v; }, spur = [0, 0]; // (spur: how far down the crags between shelf and forecourt reach, at the neck)
  for (let s = 0; s < 2; s++) {
    const a = doors[s];
    // The door's row: the first one clear of the mountain right across the shelf and a tile either side.
    let rd = side + 2;
    for (let k = a - 1; k <= a + side; k++) rd = Math.max(rd, Math.ceil(T(s, k) - 0.5));
    rows[s] = rd = Math.min(rd, bR - 5);
    for (let k = nw; k < hW; k++) for (let row = 0; row < half - 1; row++) {
      const far = clamp((k - a - side) / 3, 0, 1);
      if (row + 0.5 < T(s, k) + P.rough[z] * 3 * noise(s, k, row, 0) * far) put(tile(s, k, row), NK_ROCK);
    }
    // The shelf: a block side x side tiles slid along its way, so a road, a track and a file of robots fit all along it.
    const led = Math.round(side / 2 + 0.4), last = rd - side, from = new Int16Array(rd).fill(99), to = new Int16Array(rd).fill(-1);
    let at = nw;
    for (let row = 0; row <= last; row++) {
      const f = clamp((row - led + 1) / (last - led + 1), 0, 1);
      const back = P.wind[z] * Math.max(0, 0.4 + 5 * noise(s, 0, row * 1.4, 11)) * clamp(row / 2, 0, 1) * (1 - f); // (its edge draws back from the lane here and there)
      const x = Math.min(a, Math.round(nw + back + (a - nw) * (0.35 * f * (2 - f) + 0.65 * smoothstep01(Math.min(1, f * 1.15)))));
      const early = !z && row ? 1 : 0; // (on Small it moves over a row sooner, which rounds the shelf's corner off)
      for (let y = row - early; y < row - early + side; y++) { from[y] = Math.min(from[y], at, x); to[y] = Math.max(to[y], at + side - 1, x + side - 1); }
      if (early) { from[row + side - 1] = x; to[row + side - 1] = x + side - 1; }
      at = x;
    }
    if (mw > 9) for (let y = 0; y < led; y++) to[y]++; // (the balcony: a tile deeper)
    // Between the shelf and the forecourt a spur of crags, from the balcony's end to the door (too thin on Small: open there).
    const end = ta + 0.7 * (rd - ta), rise = (rd - 0.6 - end) / Math.max(1, a - nw), foot = (k) => end + (k + 0.5 - nw) * rise + (z > 1 ? P.rough[z] * noise(s, k, 0, 9) : 0) - (k === nw ? 1 : 0), crags = [];
    // (Its face to the lane is ragged, and opens out toward the forecourt.)
    const face = (y) => clamp((y - led) / 3, 0, 1) * (P.wind[z] * clamp(0.5 + 7 * noise(s, 0, y * 1.3, 13), 0, 2) + (z > 1 ? 0.3 * (a - nw) * (y - led) / (rd - led) : 0)) - 0.5;
    for (let y = led; y < rd - 1; y++) for (let k = nw; k < from[y]; k++) if (y + 0.5 < foot(k) && k - nw >= face(y)) crags.push(y * hW + k);
    const spurs = crags.length >= 5;
    spur[s] = spurs ? foot(nw + 1) - 0.5 : ta;
    for (let y = 0; y < rd; y++) {
      for (let k = nw; k < from[y]; k++) put(tile(s, k, y), spurs && crags.includes(y * hW + k) ? NK_ROCK : NK_OPEN);
      for (let k = from[y]; k <= to[y]; k++) put(tile(s, k, y), NK_SHELF);
      for (let k = to[y] + 1; k <= to[y] + 2 && k < hW; k++) put(tile(s, k, y), NK_ROCK); // (the mountain behind it, all along)
    }
    for (let k = a - 1; k <= a + side; k++) for (let y = rd; y < rd + 3; y++) put(tile(s, k, y), y === rd && k >= a && k < a + side ? NK_RAMP : NK_OPEN);
    mouths.push(Array.from({ length: side }, (_, k) => tile(s, a + k, rd - 1)).sort((x, y) => x - y));
  }
  // The neck, the hill in it and the hill's ramp. The hill leans over to one side a little, never nearer the lanes' far edges.
  const r0 = Math.ceil(ta + 3), rw = P.ramp[z] / 2, wide = [[], [], []], lean = P.lean[z] * r(), hu = Math.sqrt(hw * hw - sq(lean * hl)), off = Math.round(lean * hl * 0.6);
  for (let s = 0; s < 2; s++) for (let row = 0; row < r0; row++) for (let k = 0; k < nw; k++) {
    const u = (s ? -1 : 1) * (k + 0.5), a = Math.abs(u - lean * (row + 0.5)) / hu, b = (row + 0.5) / hl, t = tile(s, k, row), c = Math.abs(u - off);
    const hill = row < hl && k < hw && (row > 0 && row >= hl - 2 && c < rw + 1 || a * a * a + b * b * b + (z ? 1.8 * Math.max(0, noise(s, k, row, 3)) * clamp(row / 3, 0, 1) : 0) < 1);
    put(t, hill ? NK_HILL : row === hl && c < rw ? NK_RAMP : NK_OPEN);
  }
  // The forecourt, narrowing into the valley home, which winds a little.
  const ph = r() * 6.283, bend = P.bend[z] * (r() < 0.5 ? -1 : 1), span = Math.max(1, bR - 6 - r0);
  const cx = (row) => bend * dsin(Math.PI * clamp((row - r0) / span, 0, 1)) + 0.25 * bend * dsin(2 * Math.PI * clamp((row - r0) / span, 0, 1) + ph) * (row > r0 ? 1 : 0);
  const open = (t) => { if (!kind[t] || kind[t] === NK_ROCK) kind[t] = NK_OPEN; };
  const uOf = (s, k) => (s ? -1 : 1) * (k + 0.5);
  // (Two allies: the valley parts below the forecourt, a branch home to each.)
  const part = (s, row) => (home2 ? (s ? -1 : 1) * home2 * smoothstep01(clamp((row - r0) / span, 0, 1)) : 0);
  for (let s = 0; s < 2; s++) for (let row = r0; row <= bR; row++) for (let k = 0; k < hW; k++) {
    const f = clamp(1 - (row - r0 - P.lane[z]) / (0.9 * nw), 0, 1);
    if (Math.abs(uOf(s, k) - cx(row) * (home2 ? 0.5 : 1) - part(s, row)) <= P.way[z] + (nw - P.way[z]) * f * f + 2 * noise(s, k, row, 5) * (1 - f)) open(tile(s, k, row));
  }
  // From each door a way slants in to the valley.
  const strip = (x0, y0, x1, y1, w) => {
    for (let s = 0; s < 2; s++) for (let row = Math.max(0, Math.floor(Math.min(y0, y1) - w)); row <= Math.min(half - 2, Math.ceil(Math.max(y0, y1) + w)); row++) for (let k = 0; k < hW - 1; k++) {
      const x = uOf(s, k), y = row + 0.5, l2 = sq(x1 - x0) + sq(y1 - y0), f = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / l2, 0, 1);
      if (dist2(x, y, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f) <= w * w) open(tile(s, k, row));
    }
  };
  for (let s = 0; s < 2; s++) {
    const u = (s ? -1 : 1) * (doors[s] + side / 2), v = rows[s] + 2.5, end = Math.min(bR - 2, Math.round(rows[s] + 3 + (Math.abs(u) - P.way[z]) * 0.8));
    strip(u, v, cx(end) * (home2 ? 0.5 : 1) + part(s, end), end, side * 0.71 + 0.6);
  }
  if (home2) strip(-home2, bR, home2, bR, P.way[z] - 0.3); // (level ground between the two allies)
  // The fields' places, open round them.
  const fieldAt = (u, v, rad, gap) => { strip(u, v, u, v + 0.01, rad + gap); return [...mid(u, v), rad]; };
  const ore = fieldAt(-(nw + 0.5), spur[1] + P.ore.off[z], P.ore.r[z], 0.8), oil = fieldAt(nw + 0.5, spur[0] + P.oil.off[z], P.oil.r[z], 0.8);
  const crystal = [...mid(hw - P.crystal.u[z], hl * P.crystal.v), P.crystal.r[z]], home = {};
  if (!home2) for (const key in P.home[z] || {}) { const [u, v] = P.home[z][key]; home[key] = fieldAt(u, v, key === 'oil' ? 1.1 : 1.6, 1); }
  // Its twin for every tile, then the mountains' outline smoothed: no lone tile sticks out of it, no notch one tile wide.
  for (let t = 0; t < N / 2; t++) kind[t] = kind[N - 1 - t];
  const near = (t, f) => { const i = t % W; let n = 0; if (i === 0 || f(t - 1)) n++; if (i === W - 1 || f(t + 1)) n++; if (t < W || f(t - W)) n++; if (t >= N - W || f(t + W)) n++; return n; };
  for (let pass = 0; pass < 3; pass++) {
    const was = kind.slice();
    for (let t = 0; t < N; t++) {
      if (was[t] === NK_ROCK && near(t, (u) => was[u] === NK_ROCK || was[u] === NK_SHELF) <= 1) kind[t] = 0;
      else if (!was[t] && near(t, (u) => was[u] === NK_ROCK) >= 3) kind[t] = NK_ROCK;
      else if (was[t] === NK_OPEN && near(t, (u) => was[u] === NK_HILL) >= 3) kind[t] = NK_HILL;
      else if (was[t] === NK_HILL && near(t, (u) => was[u] === NK_HILL) <= 1) kind[t] = NK_OPEN;
    }
  }
  for (let s = 0; s < 2; s++) for (let row = 0; row < hl; row++) for (let k = 0; k < nw; k++) { const t = tile(s, k, row); wide[kind[t] === NK_HILL ? 2 : s].push(t); }
  const steps = (from) => {
    const d = new Int16Array(N).fill(-1), q = [];
    for (let t = 0; t < N; t++) if (from(kind[t])) { d[t] = 0; q.push(t); }
    for (let h = 0; h < q.length; h++) { const t = q[h], i = t % W; for (const u of [i ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && d[u] < 0) { d[u] = d[t] + 1; q.push(u); } }
    return d;
  };
  // A small lake high in each mountain, from Large up: well inside it, so nobody walks to it.
  if (z > 1) {
    const inn = steps((k) => k !== NK_ROCK), s = r() < 0.5 ? 0 : 1, spots = [];
    for (let row = 1; row < half - 1; row++) for (let k = nw; k < hW - 3; k++) { const t = tile(s, k, row); if (inn[t] >= 4) spots.push([s, k, row]); }
    if (spots.length) {
      const [, k0, y0] = spots[Math.floor(r() * spots.length)], rad = 1.3 + z * 0.45;
      for (let row = 0; row < half - 1; row++) for (let k = nw; k < hW; k++) {
        const t = tile(s, k, row);
        if (inn[t] >= 3 && dhypot(k - k0, (row - y0) * 1.25) + 5 * noise(s, k, row, 7) < rad) kind[t] = kind[N - 1 - t] = NK_TARN;
      }
    }
  }
  return { z, flip, b: P.blend[z], kind, dz: steps((k) => k >= NK_SHELF && k <= NK_OPEN), dm: steps((k) => k === NK_ROCK), mouths, wide, neck: r0,
    ore, oil, crystal, home, scree: [0, 1].map((s) => [s, doors[s] + side + 2]), balcony: tile(0, nw + (mw > 9 ? side : side - 1), 1), tile };
}

/* ------------------------------------------------------------------ The Vale */

/**
 * The Vale (SHAPE_PRESETS vale): each colony lives behind its own mountain ridge, with a wide gate and a narrow one
 * down through it into the low, green vale between the two ridges, where the riches are. VALE holds what grows with the
 * planet, one number for each map size (SIZE_PRESETS): `mid` and `end`, how deep my half of the vale is at the middle of
 * the map and out by the gates and beyond (rows); `sway`, how far the vale bends to one side of the middle line; `ridge`,
 * how thick a ridge is (rows); `gate`, how far each gate lies from the middle of the map; `wide` and `slim`, the two
 * gates' widths (tiles); `foot`, how near the ridge may come to the landing site (rows); `warp`, how ragged its outline is;
 * and the fields down in the vale (radius): Ore, Crystal, Oil and fertile ground; on the bigger planets a few tarns and
 * tors down there (how many a half, and how big), so that so much level ground is no bare plain.
 */
const VALE = {
  mid: [3, 5, 7, 9, 14, 22], end: [4, 7, 11, 14, 22, 34], sway: [0.6, 1.4, 2.2, 3, 5, 8], ridge: [2.8, 4.2, 5.6, 7, 9.6, 13],
  gate: [8, 11, 14, 17, 24, 34], wide: [4, 5, 6, 7, 9, 12], slim: [3, 3, 3, 3, 4, 5], foot: [8, 10, 11, 13, 17, 22], warp: [0.5, 0.9, 1.3, 1.6, 2.2, 3],
  ore: [1.5, 1.8, 2.1, 2.5, 3.2, 4.2], crystal: [1.3, 1.6, 1.9, 2.2, 2.8, 3.8], oil: [1, 1.2, 1.2, 1.5, 1.8, 2.2], soil: [1.2, 1.6, 2, 2.4, 3, 4],
  tarns: [0, 0, 1, 1, 1, 2], tors: [0, 0, 0, 1, 2, 3], bulk: [0, 0, 1.5, 1.9, 2.7, 3.7],
  // The two rocks that part the valley into three lanes, one from each gate to the gate facing it and one past the Trade
  // Post: how far each is from the middle of the map, half its width and half its length at most (0: none, Small is too shallow).
  block: { u: [0, 6.3, 8, 9.7, 13.6, 19.5], hw: [0, 1.7, 2.3, 3, 4.6, 7.5], hl: [0, 2.6, 3.8, 5, 9, 15] }, room: 3.5, // (room: rows left free past each end)
  rich: 1.5, // (a deposit in the valley holds this much more)
};
/** What a tile of player 0's (bottom) half is on The Vale (valePlan's `zone`): the colony's land, the vale, a ridge, a gate's floor, the ramp at its foot, the level ground in front of it. */
const VZ_HOME = 0, VZ_VALE = 1, VZ_RIDGE = 2, VZ_GATE = 3, VZ_RAMP = 4, VZ_APRON = 5;

/**
 * The vale's plan on player 0's (bottom) half of the map, for generateMap; the half turn lays the other half, so the
 * rival's narrow gate opens across the vale from my wide one. The seed deals which side the wide gate is on, which way the
 * vale bends and the outline of the ridge; the gates' width and place never change. Rows count down from the middle line.
 *   zone    what each tile is (VZ_*), from the middle row down; free: how far each tile is left to the usual hills, crags
 *           and ponds (0 on the ways between the landing site and the gates, 1 out in the open)
 *   edge    the vale's depth in each column (rows); gates: the wide one and the narrow one, { wide, x, w, y0, y1 } (its middle
 *           column, its width, its rows from the ramp to the last one through the ridge); wide, narrow: the row of tiles
 *           across each where a line of Walls shuts it, as S.chokeWide and S.choke hold them
 */
function valePlan(seed, W, H, off = 0) {
  let z = 0;
  SIZE_PRESETS.forEach((s, k) => { if (Math.abs(s.w - W) < Math.abs(SIZE_PRESETS[z].w - W)) z = k; });
  const V = {}; for (const k in VALE) V[k] = Array.isArray(VALE[k]) ? VALE[k][z] : VALE[k];
  const half = H >> 1, cx = (W - 1) / 2, rng = makeRng((seed ^ 0x3d5a17c9) >>> 0), sN = seed * 47 + 13;
  const by = H - 7 - half, bx = Math.floor(W / 2), sites = off ? [off, W - 1 - off] : [bx]; // (the landing site: rows below the middle line; `off`: the left one's column, for two allies side by side, one behind each gate: pairMap)
  const flip = rng() < 0.5 ? -1 : 1, bend = (rng() < 0.5 ? -1 : 1) * V.sway * (0.55 + 0.45 * rng()); // (flip: the side the wide gate is on)
  const smooth = (x) => smoothstep01(clamp(x, 0, 1));
  const noise = (x, k) => (fbm(x, k * 7.3, sN + k * 101, 2) - 0.5) * 2; // (along the ridge: about -0.7 to 0.7)
  const gates = [1, -1].map((s) => { const w = s > 0 ? V.wide : V.slim, x0 = Math.round(cx + flip * s * V.gate - (w - 1) / 2 - flip * 1e-6); return { wide: s > 0, x: x0 + (w - 1) / 2, w }; });
  // How far tile column i is from the nearest gate's posts (0 in a gate), and how much the outline may wander there.
  const post = (i) => Math.max(0, Math.min(...gates.map((g) => Math.abs(i - g.x) - (g.w - 1) / 2)));
  // (Nor much along the two rocks between the lanes, or a spur of the ridge would shut the way past one.)
  const past = (i) => (V.block.u[z] ? smooth((Math.abs(Math.abs(i - cx) - V.block.u[z]) - V.block.hw[z] - 1.5) / 2.5) : 1);
  const loose = (i) => smooth((post(i) - 0.6) / (2.4 + z * 0.7)) * (0.2 + 0.8 * past(i));
  const wave = W / 5.5; // (tiles from one spur of the ridge to the next, about)
  const deep = (i) => {
    const u = i - cx, q = clamp(Math.abs(u) / (V.gate + 1), 0, 1);
    return V.mid + (V.end - V.mid) * smooth(q) + bend * dsin((clamp(u / V.gate, -1.35, 1.35) * Math.PI) / 2);
  };
  // (The outline by the gates is level for a few columns, so their ramps lie in one row.)
  const at = (i) => { let e = deep(i); for (const g of gates) { const k = 1 - smooth((Math.abs(i - g.x) - (g.w - 1) / 2 - 0.8) / 2.6); e += (deep(g.x) - e) * k; } return e; };
  const edgeOf = (i) => at(i) + V.warp * 1.5 * (noise(i / wave, 1) * 0.8 + noise(i / (wave * 0.45), 4) * 0.45) * loose(i);
  const most = (i) => by - V.foot - 0.5 + Math.max(0, Math.min(...sites.map((x) => Math.abs(i - x))) - 6) * 0.8; // (the ridge keeps off the landing site)
  const thickOf = (i) => {
    const out = smooth((Math.abs(i - cx) - V.gate - V.wide / 2) / (W / 2 - V.gate - V.wide / 2));
    const n = noise(i / wave + 31, 2) * 0.8 + noise(i / (wave * 0.4) + 7, 3) * 0.4;
    return clamp(V.ridge * (0.95 + 0.3 * loose(i) + 1.05 * n * (0.35 + 0.65 * loose(i)) + 0.45 * out * loose(i)), Math.max(2.2, V.ridge * 0.6), V.ridge * 2.2);
  };
  const top = [], foot = [];
  for (let i = -8; i < W + 8; i++) { const e = edgeOf(i); top[i + 8] = e; foot[i + 8] = Math.max(e + 2.2, Math.min(e + thickOf(i), Math.max(most(i), e + Math.max(2.2, V.ridge * 0.7)))); }
  const pick = (a, x) => { x = clamp(x + 8, 0, W + 14.99); const k = Math.floor(x), f = x - k; return a[k] + (a[k + 1] - a[k]) * f; };
  const rows = H - half, zone = new Uint8Array(rows * W), free = new Float32Array(rows * W), wx = (i, j, k) => (fbm(i / 3.4, j / 3.4, sN + k * 517, 2) - 0.5) * 2;
  for (let j = 0; j < rows; j++) for (let i = 0; i < W; i++) {
    // (Its outline is the two lines above, pulled about a little in both directions: spurs and gullies, not steps.)
    const v = j + 0.5, k = V.warp * loose(i), a = i + k * 1.1 * wx(i, j, 1), b = v + k * wx(i, j, 2), e = pick(top, a), f = pick(foot, a);
    const mid = (pick(top, i) + pick(foot, i)) / 2, core = Math.abs(v - mid) < 1.15; // (never thinner than a couple of rows)
    zone[j * W + i] = b >= e && b < f || core ? VZ_RIDGE : b < e ? VZ_VALE : VZ_HOME;
  }
  // The gates: level ground through the ridge at the base's level, as wide as said in every row, a long one bending a
  // little on its way; it opens out toward the colony. The ramp down lies between the gate's posts, a row in from the vale.
  const tiles = [];
  for (const g of gates) {
    const x0 = Math.round(g.x - (g.w - 1) / 2), y0 = Math.round(at(g.x)), x1 = x0 + g.w - 1;
    let y1 = y0 + 1; for (let i = x0 - 1; i <= x1 + 1; i++) if (i >= 0 && i < W) for (let j = rows - 1; j > y1; j--) if (zone[j * W + i] === VZ_RIDGE) { y1 = Math.max(y1, j); break; }
    const len = y1 - y0 + 1, sway = len >= 7 ? Math.min(2.4, (len - 5) * 0.3) * (rng() < 0.5 ? -1 : 1) : 0;
    const shift = (j) => Math.round(sway * dsin((Math.PI * clamp((j - y0 - 1) / (len - 1), 0, 1))));
    const open = (j) => { const q = (j - y0) / len; return q > 0.6 && len > 3 ? Math.round((q - 0.6) * 2.5 * Math.min(3, V.warp + 0.6)) : 0; };
    Object.assign(g, { x0, y0, y1 });
    for (let j = 0; j <= y1; j++) for (let i = x0 - 5; i <= x1 + 5; i++) {
      if (i < 0 || i >= W) continue;
      const t = j * W + i, s = [shift(j - 2), shift(j - 1), shift(j), shift(j + 1)], lo = x0 + Math.min(...s), hi = x1 + Math.max(...s); // (where it bends, three rows are a tile wider: a road or track three wide goes round)
      if (j < y0) { if (i >= x0 && i <= x1) zone[t] = VZ_VALE; continue; }
      if (i >= lo && i <= hi) { zone[t] = j === y0 ? VZ_RAMP : VZ_GATE; continue; }
      if (i >= lo - open(j) && i <= hi + open(j)) { zone[t] = VZ_GATE; continue; }
      if ((j <= y0 + 1 && i >= x0 - 1 && i <= x1 + 1) || (zone[t] === VZ_VALE && i >= x0 - 3 && i <= x1 + 3)) zone[t] = VZ_RIDGE; // (its posts: the vale never comes up beside it)
    }
    // The apron: level ground in front of it.
    const e = shift(y1), wide = 2 + (len > 3 ? open(y1) : 0);
    for (let j = y1 + 1; j <= Math.min(rows - 2, y1 + 3); j++) for (let i = x0 + e - wide; i <= x1 + e + wide; i++) if (i >= 1 && i < W - 1 && zone[j * W + i] !== VZ_VALE) zone[j * W + i] = VZ_APRON;
    g.ax = g.x + e; g.ay = y1 + 2; g.turn = (rng() - 0.5) * 0.22 * Math.min(...sites.map((x) => dist(g.ax, g.ay, x, by)));
    const j = Math.min(y1, y0 + 1 + (len >= 6 ? 1 : 0)), s = [shift(j - 2), shift(j - 1), shift(j), shift(j + 1)];
    g.wall = []; for (let i = x0 + Math.min(...s); i <= x1 + Math.max(...s); i++) g.wall.push((j + half) * W + i);
    tiles.push(g.wall);
  }
  // No loose bits: a scrap of ridge off the range, or a scrap of the vale or of the colony's land shut up in it, goes to
  // what is round it.
  const near = (t, f) => { const i = t % W; if (i > 0) f(t - 1); if (i < W - 1) f(t + 1); if (t >= W) f(t - W); if (t + W < zone.length) f(t + W); };
  const patches = (is) => {
    const seen = new Uint8Array(zone.length), out = [];
    for (let t = 0; t < zone.length; t++) { if (seen[t] || !is(t)) continue; const q = [t]; seen[t] = 1; for (let h = 0; h < q.length; h++) near(q[h], (u) => { if (!seen[u] && is(u)) { seen[u] = 1; q.push(u); } }); out.push(q); }
    return out.sort((a, b) => b.length - a.length);
  };
  for (const kind of [VZ_VALE, VZ_HOME]) {
    const is = kind === VZ_VALE ? (t) => zone[t] === VZ_VALE || zone[t] === VZ_RAMP : (t) => zone[t] !== VZ_VALE && zone[t] !== VZ_RIDGE && zone[t] !== VZ_RAMP;
    const main = kind === VZ_VALE ? 0 : by * W + bx;
    for (const q of patches(is)) if (!q.includes(main)) for (const t of q) zone[t] = VZ_RIDGE;
  }
  for (const q of patches((t) => zone[t] === VZ_RIDGE)) {
    if (q.length > V.ridge * 4) continue;
    let vale = 0, home = 0; for (const t of q) near(t, (u) => { if (zone[u] === VZ_VALE) vale++; else if (zone[u] !== VZ_RIDGE) home++; });
    if (!vale || !home) for (const t of q) zone[t] = vale ? VZ_VALE : VZ_HOME;
  }
  // The ways from the landing site to each gate, kept clear and at the base's own level.
  for (let j = 0; j < rows; j++) for (let i = 0; i < W; i++) {
    const t = j * W + i;
    if (zone[t] !== VZ_HOME) continue;
    let d = Math.max(0, Math.min(...sites.map((x) => dist(i, j, x, by))) - 7.5);
    for (const g of gates) for (const bx of sites) {
      // (A way winds: as far to one side as `turn` says, and not at its two ends.)
      const ex = bx + Math.sign(g.x - bx) * 5, ey = by - 1, dx = g.ax - ex, dy = g.ay - ey, l = dhypot(dx, dy), q = clamp(((i - ex) * dx + (j - ey) * dy) / (l * l), 0, 1);
      const off = g.turn * dsin(q * Math.PI) + (noise(q * l / 9, g.wide ? 5 : 6)) * Math.min(3.5, l * 0.09) * dsin(q * Math.PI);
      d = Math.min(d, Math.max(0, dist(i, j, ex + dx * q - (dy / l) * off, ey + dy * q + (dx / l) * off) - Math.max(z ? 2.7 : 2.3, 1.9 + 0.2 * z - wx(i, j, 4) * V.warp * 0.9)), Math.max(0, Math.abs(i - g.ax) - g.w / 2 - 2, Math.abs(j - g.ay) - 1.5));
    }
    free[t] = smooth(d / (3.2 + 0.6 * z));
  }
  const edge = []; for (let i = 0; i < W; i++) { let j = 0; while (j < rows && (zone[j * W + i] === VZ_VALE || zone[j * W + i] === VZ_RAMP)) j++; edge.push(j); }
  return { z, V, flip, bend, zone, free, edge, gates: gates.map((g) => ({ wide: g.wide ? 1 : 0, x: g.x0, w: g.w, y0: g.y0 + half, y1: g.y1 + half, ax: Math.round(g.ax), ay: g.ay + half })), wide: [tiles[0]], narrow: [tiles[1]], rows, half, by, bx, cx };
}

/**
 * Generates a point-symmetric map (rotated 180°) so both sides are equally fair.
 * Player 0 starts near the bottom, player 1 near the top.
 *
 * Terrain has several elevation levels. Cliffs between levels block bots; slopes (ramps)
 * at a few narrow passes connect them, so every reachable area is linked but routes can be long.
 * cfg.rough (0 flat … 4 mountainous) and cfg.rich (0 scarce … 4 abundant) come from the
 * new-game settings.
 */
function generateMap(seed, W, H, cfg) {
  cfg = cfg || {};
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).hollow) return hollowMap(seed, W, H, cfg); // (its own layout: see hollowMap)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).asteroids) return ringMap(seed, W, H, cfg); // (The Ring: asteroids in space, see ringMap)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).orbital) return orbitalMap(seed, W, H, cfg); // (Orbital platforms: station decks and drawbridges, see orbitalMap)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).graveyard) return graveMap(seed, W, H, cfg); // (The Graveyard: hulks of dead ships in space, see graveMap)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).vfleet) return voidMap(seed, W, H, cfg); // (The Void Fleet: two home stations and open void, see voidMap)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).caves) return cavesMap(seed, W, H, cfg); // (Hollowgate: caves and surface, see cavesMap)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).world) return worldMap(seed, W, H, cfg); // (Ithaca I: the whole planet from the atlas, see js/worldmap.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).forest) return forestMap(seed, W, H, cfg); // (The Giant Forest: see js/forest.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).geode) return geodeMap(seed, W, H, cfg); // (The Geode: see js/geode.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).salt) return saltMap(seed, W, H, cfg); // (The Salt Mirror: see js/salt.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).stilts) return stiltMap(seed, W, H, cfg); // (Stormhold: see js/stormhold.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).rock) return brockMap(seed, W, H, cfg); // (Blackrock: see js/blackrock.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).caldera) return caldMap(seed, W, H, cfg); // (Emerald Caldera: see js/caldera.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).ocean) return oceanMap(seed, W, H, cfg); // (The Gray Sound: the ocean floor, see js/ocean.js)
  const TPR = TERRAIN_PRESETS[cfg.rough ?? DEFAULT_ROUGH];
  const RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const N = W * H;
  const terrain = new Uint8Array(N), res = new Uint8Array(N), amt = new Uint8Array(N);
  const elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N);
  const minE = new Int8Array(N).fill(-1); // shaped features (plateaus): the lowest a tile may be smoothed to
  const id = (i, j) => j * W + i;
  const orth = (t, fn) => {
    const i = t % W, j = (t / W) | 0;
    if (i > 0) fn(t - 1);
    if (i < W - 1) fn(t + 1);
    if (j > 0) fn(t - W);
    if (j < H - 1) fn(t + W);
  };
  const mir = (t) => N - 1 - t; // the tile rotated 180° about the map centre
  const sH = seed * 7 + 11, sM = seed * 13 + 5, sB = seed * 31 + 9, sC = seed * 17 + 3, sR = seed * 3 + 1;
  const sE = seed * 19 + 23, sO = seed * 29 + 41;
  const half = Math.floor(H / 2);
  const SH = SHAPE_PRESETS[cfg.shape || 0] || SHAPE_PRESETS[0];
  // Three players: a round planet (crags, or sea on Islands, beyond the circle) with the bases 120°
  // apart. Player 0's third (the sector pointing down) is generated and turned round onto the
  // other two, so every start is the same. Two players: the bottom half, rotated onto the top.
  // Crossroads for three or four players (quad): a square map in four quarters, one base in each
  // corner (three players leave the quarter beside you to the north free). The bottom-left quarter is generated
  // and turned a quarter at a time onto the other three, tile for tile, so every quarter is the same.
  // Long Haul 2v2 (h4): a tall map, two bases side by side at each end. The bottom-left quarter is generated and
  // mirrored left to right and end to end (so its top-right twin is the half turn), tile for tile: every colony the same.
  // Long haul 1 vs 2 (v12): laid out as for two, then the far end split in two (see split12 below).
  const quad = quadMap(cfg), h4 = haul4Map(cfg), v12 = vs12Map(cfg);
  const np = quad || h4 ? 4 : layoutSeats(cfg) === 3 && !v12 ? 3 : 2; // (2 vs 2 on The Narrows and The Vale, pairMap: laid out as for two, with two landing sites a side)
  const pairX = pairMap(cfg) ? Math.round(W * 0.25) : 0; // (the left one's column; the right one's is as far from the other edge)
  let sheared = false; // (Long haul 1 vs 2, once the far end is split: no twins any more)
  const hw = W / 2; // (quad: W === H, even; h4: W even)
  const lr = (t) => { const i = t % W; return t - i + (W - 1 - i); }; // h4: mirrored left to right
  const tb = (t) => { const i = t % W, j = (t / W) | 0; return (H - 1 - j) * W + i; }; // ...and end to end
  const r4 = (t) => { const i = t % W, j = (t / W) | 0; return i * W + (W - 1 - j); }; // a quarter turn: BL → TL → TR → BR
  const r4back = (t) => { const i = t % W, j = (t / W) | 0; return (W - 1 - i) * W + j; };
  const quarter = (i, j) => (i < hw ? (j >= hw ? 0 : 1) : (j < hw ? 2 : 3)); // BL, TL, TR, BR
  // The tile with its twins (the same spot on every other side of the map).
  // (Twin Valleys: four corner quarters, but split west from east by a spine, so only the half turn holds.)
  // (Long Haul 2v2: in player order, SW, SE, NE, NW.)
  const orbit = (t) => sheared ? [t] : h4 ? [t, lr(t), mir(t), tb(t)] : np === 2 || SH.twin ? [t, mir(t)] : quad ? [t, r4(t), r4(r4(t)), r4(r4(r4(t)))] : [t];
  const ccx = (W - 1) / 2, ccy = (H - 1) / 2, discR = Math.min(W, H) / 2 - 0.5, SEC = (2 * Math.PI) / 3;
  const sector = (x, y) => { let a = datan2(y - ccy, x - ccx) - Math.PI / 6; a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return Math.floor(a / SEC) % 3; };
  const rot = (x, y, k) => { const a = k * SEC, c = dcos(a), sn = dsin(a), dx = x - ccx, dy = y - ccy; return [ccx + dx * c - dy * sn, ccy + dx * sn + dy * c]; };
  const inDisc = (i, j) => dist2(i, j, ccx, ccy) <= discR * discR;
  const canon = np === 2 ? (i, j) => j >= half : quad ? (i, j) => i < hw && j >= hw : h4 ? (i, j) => i < hw && j >= half : (i, j) => sector(i, j) === 0 && inDisc(i, j);
  // A random point in the generated part of the map (three players, or a quarter).
  const canonPoint = (rng, margin) => {
    if (quad) return [margin + rng() * (hw - 2 * margin), hw + margin + rng() * (hw - 2 * margin)];
    if (h4) return [margin + rng() * (hw - margin - 0.5), half + margin + rng() * (H - half - 2 * margin)]; // (up to the middle line: its twin is beside it)
    for (;;) {
      const a = Math.PI / 6 + 0.06 + rng() * (SEC - 0.12), r = Math.sqrt(rng()) * (discR - margin);
      const x = ccx + dcos(a) * r, y = ccy + dsin(a) * r;
      if (x >= 1 && y >= 1 && x < W - 2 && y < H - 2) return [x, y];
    }
  };
  // Crater and Plateau maps need cliffs: at least three levels, the rest kept flat on Flat terrain.
  // Tidal flats and River delta are flat (low islands and a delta plain), whatever the Terrain setting.
  const L = SH.flat ? 1 : Math.max(TPR.levels, SH.minLevels || 1), flatRest = TPR.levels === 1 && L > 1;
  const thresholds = [];
  const step = L >= 5 ? 0.07 : L >= 4 ? 0.085 : 0.1;
  for (let k = 0; k < L - 1; k++) thresholds.push(0.5 + (k - (L - 2) / 2) * step);
  const baseLevel = Math.floor((L - 1) / 2);
  const midE = L < 2 ? 0.5 : 0.5 + (baseLevel - (L - 1) / 2) * step; // (the middle of the base level's span of heights)
  const dens = RPR.density;
  // The Narrows (two players): its shape (the Narrows: narrowsPlan). The land outside it is the planet's own, evened out
  // toward the shape's ground: no crags or water in the neck and the ways, every cliff as far off as it has levels to climb,
  // and the ground rising toward the mountains' feet.
  const NK = np === 2 && SH.choke ? narrowsPlan(seed, W, H, pairX ? (W - 1) / 2 - pairX : 0) : null;

  const vale = np === 2 && SH.vale ? valePlan(seed, W, H, pairX) : null; // (The Vale: the valley, its two ridges and their gates)
  // 1) Terrain and elevation for the bottom half.
  for (let j = half; j < H; j++) {
    for (let i = 0; i < W; i++) {
      let h = fbm(i / 8.5, j / 8.5, sH, 4);
      const t = id(i, j), f = NK ? smoothstep01(clamp(NK.dz[t] / NK.b, 0, 1)) : 1;
      if (NK) h = NK.kind[t] === NK_ROCK ? 1 : NK.kind[t] === NK_TARN ? 0 : 0.5 + (h - 0.5) * f;
      const k = vale ? vale.free[t - half * W] : 1; // (The Vale: by the ways from the landing site to the gates the land levels out to the base's own level, and no crag or pond stands in them.)
      if (vale) h = 0.5 + (h - 0.5) * k;
      terrain[t] = h > TPR.rock ? T_ROCK : h < 0.29 ? T_WATER : T_GROUND;
      let e = fbm(i / TPR.scale, j / TPR.scale, sE, 3);
      if (NK) e = midE + (e - midE + 0.07 * clamp(1 - (NK.dm[t] - 1) / NK.b, 0, 1)) * f;
      if (vale) e = midE + (e - midE) * k;
      let lv = 0;
      for (const th of thresholds) if (e >= th) lv++;
      elev[t] = flatRest ? baseLevel : lv;
      if (NK) { minE[t] = minE[mir(t)] = Math.max(0, baseLevel - NK.dz[t]); elev[t] = clamp(elev[t], minE[t], baseLevel + NK.dz[t]); }
    }
  }
  // The Vale: the ridges, the valley (a level below the bases) and the gates, laid before the fields so nothing is dealt a
  // place in the rock (and laid again over the finished levels: valeShape, after step 6). valeAt: what tile t is.
  const valeAt = (i, j) => vale.zone[(j - half) * W + i];
  const valeGround = () => {
    for (let t = half * W; t < N; t++) {
      const k = vale.zone[t - half * W];
      if (k === VZ_HOME) continue;
      terrain[t] = k === VZ_RIDGE ? T_ROCK : T_GROUND;
      elev[t] = k === VZ_VALE || k === VZ_RAMP ? baseLevel - 1 : baseLevel;
      if (k !== VZ_VALE) { res[t] = R_NONE; fert[t] = 0; }
      if (k !== VZ_RIDGE) for (const u of orbit(t)) minE[u] = elev[t];
    }
  };
  if (vale) valeGround();
  // Islands: the sea covers everything but a home island round each base, two or three medium
  // islands between and a few islets, so the ways across are ships or long bridges. Land is kept at least
  // ISLE_GAP tiles from any other island's shore. Applied to the bottom half after the fields are
  // laid (anything left in the sea is cleared), then mirrored with the rest.
  let isleCut = null, seaRivers = null, seaHomeY = Infinity; // (Long Haul: Seas: the rivers, and the top of the home land's coast)
  if (SH.islands) {
    const bx0 = Math.floor(W / 2), by0 = H - 7, halfH = H - half;
    let isles;
    const edgeD = (o, x, y) => o.home ? o.coast - y : (Math.sqrt(sq((x - o.x) / o.rx) + sq((y - o.y) / o.ry)) - 1) * Math.min(o.rx, o.ry);
    const irng = makeRng((seed ^ 0x1514) >>> 0);
    if (SH.seas) {
      // Long Haul: Seas: the home land fills the end of the planet below a wobbling coast (`home`: land below it), a
      // deep sea runs across the middle, and two rich islands stand side by side in it on the middle line (the left
      // one's bottom half and the right one's are laid here, and the half turn lays each one's other half from its
      // twin's). Two rivers run inland from the coast toward the base (seaRivers, cut in isleCut), so ships reach in.
      const coast = H - Math.round(clamp(H * 0.215, 18, 44));
      const rx = clamp(W * 0.17, 5, 18), ry = clamp(H * 0.12, 7, 30), ix = W * 0.25;
      seaHomeY = coast - 2;
      isles = [{ home: true, coast }, { x: ix, y: ccy, rx, ry }, { x: W - 1 - ix, y: ccy, rx, ry }];
      const bx0s = Math.floor(W / 2), by0s = H - 7;
      seaRivers = [-1, 1].map((k) => ({ x0: bx0s + k * W * 0.36, y0: coast - 3, x1: bx0s + k * Math.max(14, W * 0.27), y1: by0s - 5, ph: irng() * 6.283 }));
    } else if (quad) {
      // Four Isles: a home island in each corner quarter, a rich island in the middle, and (where there's room for
      // the sea round it) an islet on the line between each pair of neighbours. Only the bottom-left quarter is
      // cut (it holds the islet below the middle and its twin to the left); the turn lays it on the others.
      const qb = Math.max(10, Math.round(hw * 0.42)), hx = qb, hy = H - 1 - qb;
      const immense = cfg.size === IMMENSE_SIZE;
      const hr = clamp(hw * 0.29, 8.5, immense ? 14 : 11), cR = clamp(hw * 0.2, 4.5, immense ? 9.5 : 7.5);
      const mR = clamp(hw * 0.1, 2.6, 4), gap = ISLE_GAP + 1.5;
      isles = [{ x: hx, y: hy, rx: hr, ry: hr }, { x: ccx, y: ccy, rx: cR, ry: cR }];
      for (let d = cR + mR + gap; d < hw - mR - 1; d += 0.5) {
        if (dist(hx, hy, ccx, ccy + d) - hr - mR < gap) continue;
        isles.push({ x: ccx, y: ccy + d, rx: mR, ry: mR }, { x: ccx - d, y: ccy, rx: mR, ry: mR });
        break;
      }
    } else if (np === 2) {
      // A home island each, and in the middle two or three medium islands (by the seed) with a couple of
      // little islets out in the open sea, everything a wide sea apart: ships, or long, dear bridges.
      const homeTop = H - 21.5 - Math.max(0, (halfH - 41) * 0.5);
      const gapH = homeTop - half;
      const sym2 = (o) => [o, { x: W - 1 - o.x, y: H - 1 - o.y, rx: o.rx, ry: o.ry }];
      isles = [{ x: bx0, y: (by0 + 6 + homeTop) / 2, rx: W * 0.4, ry: (by0 + 6 - homeTop) / 2 }];
      if (gapH < 12) {
        // A small planet: one medium island in the middle.
        isles.push({ x: ccx, y: ccy, rx: W * 0.24, ry: Math.max(2.5, gapH - ISLE_GAP - 1) });
      } else if (irng() < 0.5) {
        // Two: a pair facing each other across the middle, each a few tiles off a home island.
        const ry = clamp(gapH * 0.32, 3.5, 9);
        isles.push(...sym2({ x: W * (0.36 + irng() * 0.04), y: homeTop - ISLE_GAP - 2.5 - ry, rx: clamp(W * 0.2, 5, 13), ry }));
      } else {
        // Three: one in the middle, and a pair out to the sides nearer the home islands.
        isles.push({ x: ccx, y: ccy, rx: clamp(W * 0.17, 4.5, 11), ry: clamp(Math.min(W * 0.13, gapH * 0.32), 3.5, 8) });
        const ry = clamp(gapH * 0.27, 3, 7);
        isles.push(...sym2({ x: W * (0.2 + irng() * 0.04), y: homeTop - ISLE_GAP - 2.5 - ry, rx: clamp(W * 0.15, 4, 9), ry }));
      }
      for (let k = 0, tries = 0; k < 2 && tries < 400; tries++) {
        const r = 2.1 + irng() * 0.7, x = 3 + irng() * (W - 6), y = half + 1 + irng() * Math.max(1, gapH - 2);
        if (isles.some((o) => edgeD(o, x, y) < r + ISLE_GAP + 3.5)) continue;
        isles.push(...sym2({ x, y, rx: r, ry: r }));
        k++;
      }
    } else {
      // Three home islands, three medium islands between them (one between each pair) and an islet in the middle.
      // The medium islands sit out toward the rim, sized to leave about the same sea to each home island
      // as on a two-way map, with open sea round an islet in the middle.
      const dB = dist(bx0, by0, ccx, ccy), hr = clamp(dB * 0.42, 9, 15.5), r1 = dist(bx0, by0 - 4, ccx, ccy);
      const homeA = datan2(by0 - 4 - ccy, bx0 - ccx), mA = homeA + Math.PI / 3, cR = clamp(dB * 0.1, 2.6, 4);
      const toHome = (m) => Math.sqrt(r1 * r1 + m * m - r1 * m), size = (m) => clamp(toHome(m) - hr - ISLE_GAP - 2.5, 3.5, 11);
      const mD = Math.min(dB * 0.95, ccy - 2 - size(dB * 0.95)), mR = size(mD);   // (a copy of it points at the top edge)
      const base = [{ x: bx0, y: by0 - 4, rx: hr, ry: hr }, { x: ccx + dcos(mA) * mD, y: ccy + dsin(mA) * mD, rx: mR, ry: mR }];
      isles = [{ x: ccx, y: ccy, rx: cR, ry: cR }];
      for (const o of base) for (let k = 0; k < 3; k++) { const [x, y] = rot(o.x, o.y, k); isles.push({ x, y, rx: o.rx, ry: o.ry }); }
    }
    // Sky islands: a home island, a small mesa in the middle and a dozen or so smaller mesas
    // between (laid out the same for every side), so there's a lot to bridge.
    if (SH.sky) {
      const srng = makeRng((seed ^ 0x51c7) >>> 0);
      const sym = (o) => np === 2 ? [o, { x: W - 1 - o.x, y: H - 1 - o.y, rx: o.rx, ry: o.ry }]
        : [0, 1, 2].map((k) => { const [x, y] = rot(o.x, o.y, k); return { x, y, rx: o.rx, ry: o.ry }; });
      const home = np === 2 ? { x: bx0, y: by0 - 3, rx: Math.min(W * 0.27, 11), ry: 8 } : { x: bx0, y: by0 - 4, rx: 8.5, ry: 8.5 };
      isles = [...sym(home), { x: ccx, y: ccy, rx: 4, ry: 4 }];
      // A chain of stepping-stone mesas from the home island to the middle one, at most a few
      // tiles of canyon apart (and roughly in line, so straight Viaducts can span each gap): the
      // sides can always reach each other.
      {
        const fx = home.x, fy = home.y - home.ry * 0.9, tx = ccx, ty = ccy + 4;
        const d = dist(fx, fy, tx, ty), n = Math.max(0, Math.ceil(d / 7.5) - 1);
        for (let k = 1; k <= n; k++) {
          const f = k / (n + 1), r = 3 + srng() * 0.8;
          isles.push(...sym({ x: fx + (tx - fx) * f + (srng() - 0.5) * 1.5, y: fy + (ty - fy) * f, rx: r + 0.6, ry: r }));
        }
      }
      const cell = np === 2 ? 14 : 12;
      for (let gy = cell / 2; gy < H; gy += cell) for (let gx = cell / 2; gx < W; gx += cell) {
        const x = gx + (srng() - 0.5) * 5, y = gy + (srng() - 0.5) * 5, r = 4.2 + srng() * 2, sq = 0.8 + srng() * 0.4;
        const ci = Math.round(x), cj = Math.round(y);
        if (ci < 2 || cj < 2 || ci > W - 3 || cj > H - 3 || !canon(ci, cj)) continue;
        if (isles.some((o) => dist(x, y, o.x, o.y) < Math.max(o.rx, o.ry) + r + 1.5)) continue;
        isles.push(...sym({ x, y, rx: r, ry: r * sq }));
      }
    }
    // Sky islands keep their canyons narrow (short Viaducts); Islands keep a wider sea.
    const gapMin = (SH.sky ? SKY_GAP : ISLE_GAP) + 1.5;
    const out = (o, i, j) => o.home ? o.coast + (fbm(i / 9, o.coast / 9, sO + 3, 2) - 0.5) * 7 - j : (Math.sqrt(sq((i - o.x) / o.rx) + sq((j - o.y) / o.ry)) - 1) * Math.min(o.rx, o.ry);
    isleCut = () => {
      for (let j = half; j < H; j++) for (let i = 0; i < W; i++) {
        if (!canon(i, j)) continue;
        const t = id(i, j), wob = (fbm(i / 4, j / 4, sO, 2) - 0.5) * 3;
        let k = -1, best = Infinity;
        isles.forEach((o, n) => { const d = out(o, i, j) - wob; if (d < best) { best = d; k = n; } });
        const land = best <= 0 && isles.every((o, n) => n === k || out(o, i, j) >= gapMin); // + the most a shore wobbles out
        if (!land) { terrain[t] = T_WATER; res[t] = R_NONE; fert[t] = 0; }
        else if (terrain[t] === T_WATER) terrain[t] = T_GROUND;
      }
      // Long Haul: Seas: the rivers, about three tiles wide, from the sea up to a few tiles short of the base, winding a little.
      if (seaRivers) for (const r of seaRivers) {
        for (let j = Math.floor(r.y0); j <= Math.ceil(r.y1); j++) {
          const f = clamp((j - r.y0) / (r.y1 - r.y0), 0, 1), xc = r.x0 + (r.x1 - r.x0) * (1 - sq(1 - f)) + dsin(f * 4.4 + r.ph) * 1.6;
          for (let i = Math.floor(xc - 2); i <= Math.ceil(xc + 2); i++) {
            if (i < 1 || i > W - 2 || j < half || j > H - 2 || Math.abs(i - xc) > 1.25) continue;
            const t = id(i, j);
            terrain[t] = T_WATER; res[t] = R_NONE; fert[t] = 0;
          }
        }
      }
      // Specks of land the wobble cut off from their island go under.
      const lab = new Int32Array(N).fill(-1);
      for (let t = half * W; t < N; t++) {
        if (terrain[t] === T_WATER || lab[t] >= 0 || !canon(t % W, (t / W) | 0)) continue;
        const q = [t];
        lab[t] = t;
        let edge = false;
        for (let h = 0; h < q.length; h++) orth(q[h], (u) => {
          if (!canon(u % W, (u / W) | 0)) { edge = true; return; }
          if (lab[u] < 0 && terrain[u] !== T_WATER) { lab[u] = t; q.push(u); }
        });
        if (!edge && q.length < 8) for (const u of q) { terrain[u] = T_WATER; res[u] = R_NONE; fert[u] = 0; }
      }
    };
    isleCut();
  }
  // 2) Resources come in separate fields (clusters) with open ground between them, so holding
  //    the land around a field matters. Fields are laid out on the bottom half, then mirrored.
  const rng = makeRng(seed ^ 0x5bd1e995);
  // Crossroads: in a corner quarter (with four, in the corner of the bottom-left quarter, as far in from both edges).
  // (Long Haul 2v2: at the south end, about 21 tiles from the ally's base beside it, close enough to share roads.)
  // (Passenger Town for four: each colony on an edge, a little to the left of its middle, in front of an avenue: townQuad.)
  const qc = quad ? Math.max(10, Math.round(hw * 0.42)) : 0, edge4 = quad && (SH.city || SH.dam); // (The Dam for four: each on an edge, at its middle)
  const bx = pairX ? pairX : edge4 ? hw - 1 - (SH.city ? townQuad(W).off : 0) : quad ? qc : h4 ? clamp(Math.round(hw - 11), 9, hw - 9) : SH.cross ? Math.max(8, Math.round(W * 0.25)) : Math.floor(W / 2), by = quad && !edge4 ? H - 1 - qc : H - 7;
  const bases = [{ x: bx, y: by }];
  if (pairX) bases.push({ x: W - 1 - bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }, { x: bx, y: H - 1 - by }); // (in player order: south-west, south-east, north-east, north-west)
  else if (np === 2) bases.push({ x: W - 1 - bx, y: H - 1 - by });
  else if (h4) for (const t of orbit(id(bx, by)).slice(1)) bases.push({ x: t % W, y: (t / W) | 0 });
  else if (quad) for (let k = 1, t = id(bx, by); k < 4; k++) { t = r4(t); bases.push({ x: t % W, y: (t / W) | 0 }); }
  else for (let k = 1; k < 3; k++) { const [x, y] = rot(bx, by, k); bases.push({ x: Math.round(x), y: Math.round(y) }); }
  // The Redoubt (SHAPE_PRESETS fort): player 0's hill in the middle of the planet (`hillB`, its landing site; the edge
  // sites are `bases`, player 0's part's first). Its top is fortR tiles out (a little more or less round it: fortEdge),
  // a terrace FORT_T tiles wide a level down round it, then a broken ring of crags. The ramps up, laid in step 6, go
  // up the cliff at the angles in fortA (player 0's part's: with two edge sites, two either side of the way in from
  // the edge site, turned half round onto the other half; with three, one facing each edge site). The hill is shaped after the Wheel's hub, its ramps by fortRamps.
  const fort = !!SH.fort, FORT_T = 2.5, fortR = fort ? clamp(dist(bx, by, ccx, ccy) * 0.31, 10, 17) : 0;
  const hillB = fort ? { x: Math.round(ccx), y: Math.round(ccy) } : null;
  const fortA = np === 3 ? [Math.PI / 2] : [Math.PI / 2 - 0.87, Math.PI / 2 + 0.87];
  const fortEdge = (i, j) => {
    const a = datan2(j - ccy, i - ccx), ph = (seed % 997) * 0.37;
    return fortR * (1 + 0.05 * dcos(np * a + ph) + 0.03 * dcos(2 * np * a + ph * 1.7)) - dist(i, j, ccx, ccy);
  };
  // (How far out from the hill's middle tile (i, j) is, past the hill and its terrace: under 0 is on them.)
  const offHill = (i, j) => (fort ? dist(i, j, ccx, ccy) - fortR * 1.08 - FORT_T : Infinity);
  // High Relay (SHAPE_PRESETS summit): a peak in the middle of the planet, its top pkR tiles round (the one Uplink stands
  // in the middle of it), PEAK.climbs levels above its foot. Out from the top toward each colony (pkA: straight at its
  // landing site) a switchback road: ledges PEAK.ledge tiles deep, one under the other, each running pkP tiles either
  // side of the road's middle line, a one-lane ramp at alternate ends; all else out to pkD is rock. Its foot, all round
  // out to pkD + PK_SKIRT, is one level (the levels laid before step 6), the peak itself laid over the finished levels
  // (summitShape, after step 6).
  const summit = !!SH.summit, PK_SKIRT = 4;
  const pkR = summit ? clamp(Math.round(dhypot(W, H) * PEAK.top), PEAK.topMin, PEAK.topMax) : 0, pkP = pkR - 1;
  const pkM = pkR + (PEAK.climbs - 1) * PEAK.ledge, pkD = summit ? dhypot(pkM, pkP + 2) + 0.5 : 0;
  const pkA = summit ? bases.map((b) => datan2(b.y - ccy, b.x - ccx)) : [];
  // Crossroads: a mesa in each corner of the planet, its top CR_TOP levels above the lowland between them, ringed by a
  // terrace a level down (about two tiles wide). The lowland between makes a cross, one arm along each middle line from
  // the edge of the planet to the plaza in the middle. Each mesa has three slopes down, three tiles wide: one off each
  // face toward the corner across that arm (with four, the slopes either side of an arm meet head on) and one off its
  // rounded inner corner toward the plaza. Laid out on player 0's part of the map: with three or four, one mesa (the bottom-left quarter, turned onto
  // the others); with two, the bottom half's two mesas, player 0's on the left and the free one on the right (the
  // planet is narrower, so the free one is smaller and the arm between them lies right of the middle), turned half
  // round onto the top half. A mesa: its inner corner (xc, yc), `ex` +1 if it lies west of its face at xc (-1: east);
  // every mesa here lies south of its face at yc. `rc` rounds the inner corner.
  let CM = null;
  if (SH.cross) {
    const ms = [], cs = seed * 53 + 29;
    let armX = hw - 0.5, floor; // (the middle of the arm between the bottom two mesas, and how wide its floor is)
    if (quad) {
      const R = clamp(Math.round((ccx - bx) * 0.55), 9, 15);
      ms.push({ xc: bx + R, ex: 1, yc: by - R, rc: Math.round(R * 0.75) });
      floor = W - 2 * (bx + R + 3);
    } else {
      const F = clamp(Math.round(W * 0.17), 6, 12), xE = bx + clamp(Math.round((ccx - bx) * 0.75), 8, 11), xW = xE + 5 + F;
      const yN = by - clamp(by - Math.ceil((H + F + 6) / 2), 8, 20), rc = Math.round(Math.min(xE - bx, by - yN) * 0.75);
      ms.push({ xc: xE, ex: 1, yc: yN, rc }, { xc: xW, ex: -1, yc: yN, rc: Math.min(rc, Math.floor((W - 1 - xW) * 0.45)) });
      armX = xE + 3 + (F - 1) / 2; floor = F;
    }
    for (const m of ms) {
      // The face slopes: across the middle of each face's straight part (the north one with four players turned from
      // the east one, so the mesa is the same either side of its diagonal), and the corner slope from the middle of the
      // rounding straight toward the plaza.
      m.row = Math.round((m.yc + m.rc + H - 1) / 2);
      m.col = quad ? W - 1 - m.row : m.ex > 0 ? Math.round((m.xc - m.rc) / 2) : clamp(Math.round((m.xc + m.rc + W - 1) / 2), m.xc + m.rc + 1, W - 3);
      m.ox = m.xc - m.ex * m.rc; m.oy = m.yc + m.rc;
      const d = dist(m.ox, m.oy, ccx, ccy);
      m.dx = (ccx - m.ox) / d; m.dy = (ccy - m.oy) / d; m.far = d;
    }
    // How far inside a mesa's top tile (i, j) is (negative: out past its edge), its outline wobbling a little.
    const inside = (m, i, j) => {
      const u = m.ex * (m.xc - i), v = j - m.yc, rc = m.rc;
      return u < rc && v < rc ? rc - Math.sqrt(sq(rc - u) + sq(rc - v)) : Math.min(u, v);
    };
    // (The outline wobbles less where the arms are narrow, so they stay open.)
    const amp = clamp((floor - 4) / 6, 0.4, 1);
    const e = (i, j) => {
      let b = -Infinity;
      for (const m of ms) b = Math.max(b, inside(m, i, j));
      return b + amp * ((fbm(i / 6, j / 6, cs, 2) - 0.5) * 3.4 + (fbm(i / 2.5, j / 2.5, cs + 7, 1) - 0.5) * 1.2);
    };
    CM = { ms, e, armX };
  }
  const CR_TOP = 2; // (the terrace is a level lower, the lowland two)
  const F_FERTILE = 100;
  // The tile of the generated part a tile's value comes from: itself, or -1 outside it. (The Dam for four: each base
  // stands on its quarter's edge, so the half of its landing zone and starter fields over the edge is laid at the spot
  // in the bottom-left quarter that the turn copies there: beside the next colony's base, (bx1, by1).)
  const dam4 = edge4 && !!SH.dam, bx1 = W - 1 - by, by1 = bx;
  const src4 = (i, j) => {
    if (canon(i, j)) return id(i, j);
    if (!dam4 || i < 0 || j < 0 || i >= W || j >= H) return -1;
    let s = id(i, j);
    for (let n = quarter(i, j); n > 0; n--) s = r4back(s);
    return s;
  };
  // Is (x, y) within r of a base's landing ground in the generated part (the Dam for four: the other half of it too)?
  const nearHome = (x, y, r) => dist2(x, y, bx, by) < r * r || (!!pairX && dist2(x, y, W - 1 - bx, by) < r * r) || (dam4 && dist2(x, y, bx1, by1) < r * r);
  const stampDens = clamp(dens, 0.7, 1.15);
  const fields = [];
  // force: the field and a ring of ground around it become open land, so it is never cut off by
  // water or crags (used for the guaranteed fields). Fields near the base sit on its terrace.
  const field = (cx, cy, rad, type, fill, force) => {
    fields.push({ x: cx, y: cy, r: rad });
    const near = dist2(cx, cy, bx, by) < 100 || (!!pairX && dist2(cx, cy, W - 1 - bx, by) < 100);
    if (force && type !== -1) {
      const m = rad + 1.5;
      for (let j = Math.floor(cy - m); j <= Math.ceil(cy + m); j++) {
        for (let i = Math.floor(cx - m); i <= Math.ceil(cx + m); i++) {
          if (i < 1 || src4(i, j) < 0 || i >= W - 1 || j >= H - 1 || dist2(i, j, cx, cy) > m * m) continue;
          terrain[src4(i, j)] = T_GROUND;
          if (near) elev[src4(i, j)] = baseLevel;
        }
      }
    }
    for (let j = Math.floor(cy - rad); j <= Math.ceil(cy + rad); j++) {
      for (let i = Math.floor(cx - rad); i <= Math.ceil(cx + rad); i++) {
        if (i < 1 || src4(i, j) < 0 || i >= W - 1 || j >= H - 1) continue;
        const d2 = dist2(i, j, cx, cy);
        if (d2 > rad * rad) continue;
        const t = src4(i, j);
        if (force) terrain[t] = T_GROUND;
        else if (terrain[t] !== T_GROUND) continue;
        if (type === -1) { res[t] = R_NONE; fert[t] = 0; elev[t] = baseLevel; continue; }
        // Denser in the middle of the field, thinning out at the edge.
        if (rng() >= fill * (1 - 0.45 * d2 / (rad * rad + 0.01))) continue;
        if (type === F_FERTILE) { fert[t] = 1; res[t] = R_NONE; } else { res[t] = type; fert[t] = 0; }
      }
    }
  };
  const jit = () => Math.floor(rng() * 3) - 1;
  const homeFields = [], tight = new Set();
  for (const [bx, d] of pairX ? [[pairX, 1], [W - 1 - pairX, -1]] : [[bases[0].x, 1]]) { // (allies side by side: the right one's fields are the left one's mirrored)
    // The landing zone is one flat terrace so the starter fields are always within easy reach.
    for (let j = by - 7; j <= Math.min(H - 1, by + 7); j++) {
      for (let i = bx - 7; i <= bx + 7; i++) if (dist2(i, j, bx, by) <= 49.5 && (!dam4 || src4(i, j) >= 0)) elev[dam4 ? src4(i, j) : id(i, j)] = baseLevel;
    }
    // Starter fields inside the landing zone.
    field(bx + d * (-6 + jit()), by - 2 + jit(), 2.5, R_STALK, 0.85 * stampDens, true);
    field(bx + d * -4, by + 4, 1.4, R_STALK, 0.8 * stampDens, true);
    field(bx + d * (6 + jit()), by + jit(), 1.8, R_BOULDER, 0.8 * stampDens, true);
    const oreX = bx + d * (-4 + jit()); field(oreX, by - 5, 1.3, R_ORE, 0.9 * stampDens, true);
    const crysX = bx + d * (4 + jit()); field(crysX, by - 5, 1.3, R_CRYSTAL, 0.9 * stampDens, true);
    field(bx + d * 2, by + 4, 1.2, R_BOULDER, 0.7 * stampDens, true);
    field(bx, by - 7.5, 2.0, F_FERTILE, 0.85, true);
    homeFields.push([oreX, crysX, bx]);
  }
  // The Vale: a field on the colony's own land as near (u, v) as it fits (from the middle of the map, u toward the wide
  // gate's side): all of it on home ground, a tile clear of the ridge, of the ways to the gates and of the other fields.
  const valeRoom = (x, y, r, gap) => {
    if (x - r < 1 || x + r > W - 2 || y + r > H - 2 || fields.some((o) => dist2(x, y, o.x, o.y) < sq(o.r + r + gap))) return false;
    for (let j = Math.floor(y - r - 1); j <= Math.ceil(y + r + 1); j++) for (let i = Math.floor(x - r - 1); i <= Math.ceil(x + r + 1); i++) {
      if (dist2(i, j, x, y) > sq(r + 1) || i < 0 || i >= W || j >= H) continue;
      if (j < half || valeAt(i, j) !== VZ_HOME || (vale.free[(j - half) * W + i] === 0 && dist2(i, j, x, y) <= r * r && !nearHome(i, j, Math.sqrt(58.5)))) return false;
    }
    return !nearHome(x, y, 3.6 + r);
  };
  const valeHome = ([u, v], r, type, fill) => homeNear(ccx + vale.flip * u, ccy + v, r, type, fill, valeRoom);
  // (The nearest place to (x0, y0) on the bottom half that `room` lets a field of radius r lie.)
  const homeNear = (x0, y0, r, type, fill, room) => {
    let best = null, bd = Infinity;
    for (let y = half + 4; y < H - 2; y += 0.5) for (let x = 2; x < W - 2; x += 0.5) { const d = dist2(x, y, x0, y0); if (d < bd && room(x, y, r, 0.6)) { bd = d; best = [x, y]; } }
    if (!best) return false;
    field(best[0], best[1], r, type, fill, true);
    // (At least three tiles of it, whatever the dice said.)
    const c = []; for (let j = Math.floor(best[1] - r); j <= Math.ceil(best[1] + r); j++) for (let i = Math.floor(best[0] - r); i <= Math.ceil(best[0] + r); i++) { const d = dist2(i, j, best[0], best[1]); if (d <= r * r) c.push([d, id(i, j)]); }
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let n = c.filter((q) => res[q[1]] === type).length; for (const [, t] of c) if (n < 3 && res[t] !== type) { res[t] = type; n++; }
    return true;
  };
  // Richer fields just beyond the starting border reward expanding with Outposts. (In a corner
  // quarter, they lie out toward the middle of the map, turned 45° and a little closer on small maps.)
  // (Long Haul 2v2: squeezed into the colony's half of the width, and stretched up the map.)
  const beyond = quad && !edge4 ? (dx, dy) => { const f = clamp((hw - 4) / 31, 0.7, 1), c = Math.SQRT1_2; return [bx + (dx * c - dy * c) * f, by + (dx * c + dy * c) * f]; }
    : h4 ? (dx, dy) => [bx + dx * 0.7, by + dy * 1.25] : (dx, dy) => [bx + dx, by + dy];
  if (CM) {
    // Crossroads: down in the lowland in front of the mesa, to draw the colony down off it: Ore out past its east face
    // and Crystal past its north face (each between that face's slope and the corner one), and Oil beside the foot of
    // the corner slope.
    const m = CM.ms[0], ox = m.xc + 5 + jit() * 0.5, oy = Math.round((m.yc + m.rc + m.row) / 2) + jit();
    field(ox, oy, 1.6, R_ORE, 0.8 * stampDens, true);
    const [cx, cy] = quad ? [W - 1 - oy, W - 1 - ox] : [Math.round((m.col + m.xc - m.rc) / 2) + jit(), m.yc - 5 + jit() * 0.5];
    field(cx, cy, 1.5, R_CRYSTAL, 0.8 * stampDens, true);
    const f = m.rc + 4.5;
    field(m.ox + m.dx * f - m.dy * 3.2, m.oy + m.dy * f + m.dx * 3.2, 1.1, R_OIL, 0.9, true);
  } else if (pairX) {
    // 2 vs 2 on The Narrows and The Vale: each ally's second Ore and Crystal field and its oil seep as near its own landing
    // site as they fit, the Ore on its outer side, the right one's the left one's mirrored: behind the ridge, or clear of the mountains.
    const room = vale ? valeRoom : (x, y, r, gap) => {
      if (x - r < 1 || x + r > W - 2 || y + r > H - 2 || fields.some((o) => dist2(x, y, o.x, o.y) < sq(o.r + r + gap))) return false;
      for (let j = Math.floor(y - r - 1); j <= Math.ceil(y + r + 1); j++) for (let i = Math.floor(x - r - 1); i <= Math.ceil(x + r + 1); i++) {
        if (dist2(i, j, x, y) > sq(r + 1) || i < 0 || i >= W || j >= H) continue;
        if (j < half + NK.neck + 1 || (NK.kind[id(i, j)] && NK.kind[id(i, j)] !== NK_OPEN)) return false;
      }
      return !nearHome(x, y, 3.6 + r);
    };
    for (const [type, dx, dy, r, fill] of [[R_ORE, -8, -11, 1.6, 0.8 * stampDens], [R_CRYSTAL, 7, -10, 1.5, 0.8 * stampDens], [R_OIL, -1, -13, 1.1, 0.9]])
      for (const [x, d] of [[pairX, 1], [W - 1 - pairX, -1]]) if (!homeNear(x + d * dx, by + dy, r, type, fill, room) && !homeNear(x + d * dx, by + dy, 1.1, type, fill, (x, y, r) => room(x, y, r, -0.6))) tight.add(x + ':' + type); // (a tight home on Small: a smaller field closer to the others, or a bigger starter field instead)
  } else if (NK) {
    // (The Narrows: on the mirrored side if its shape is, and out of the mountains' way on Small and Medium: NARROWS.home.)
    const m = NK.home, d = NK.flip ? -1 : 1;
    field(...(m.ore || beyond(d * (8 + jit()), -11 + jit())).slice(0, 2), 1.6, R_ORE, 0.8 * stampDens, true);
    field(...(m.crystal || beyond(d * (-9 + jit()), -10 + jit())).slice(0, 2), 1.5, R_CRYSTAL, 0.8 * stampDens, true);
    field(...(m.oil || beyond(d + jit(), -13)).slice(0, 2), 1.1, R_OIL, 0.9, true);
  } else if (vale) {
    // The Vale: a second Ore and Crystal field and an oil seep at home, behind the ridge, clear of the ways to the gates.
    const z = vale.z, at = z === 0 ? [[11.5, 10], [-11.5, 10], [12, 14.5]] : z === 1 ? [[13.5, 14.5], [-13.5, 14.5], [2, 11.5]] : [[8.5, H - 18 - ccy], [-8.5, H - 17 - ccy], [1.5, H - 20 - ccy]];
    valeHome(at[0], 1.6, R_ORE, 0.8 * stampDens);
    valeHome(at[1], 1.5, R_CRYSTAL, 0.8 * stampDens);
    valeHome(at[2], 1.1, R_OIL, 0.9);
  } else {
    // (Long Haul: Seas: these are a thin home land's only fields past the starter ones: a little bigger, for the crossing.)
    field(...beyond(8 + jit(), -11 + jit()), SH.seas ? 2.1 : 1.6, R_ORE, 0.8 * stampDens, true);
    field(...beyond(-9 + jit(), -10 + jit()), SH.seas ? 2.4 : 1.5, R_CRYSTAL, 0.8 * stampDens, true);
    field(...beyond(1 + jit(), -13), 1.1, R_OIL, 0.9, true);
    // (Long Haul: Seas: Fiber for its Smelters while the crossing gets going: the thin home land's Ore is little use without.)
    if (SH.seas) { field(bx - 5 + jit(), by - 15, 2.6, R_STALK, 0.8 * stampDens, true); field(bx + 5 + jit(), by - 16, 2.6, R_STALK, 0.8 * stampDens, true); }
  }
  // Contested fields near the middle (mirrored, so there is one on each side) and an oil field
  // right in the centre that both sides want.
  if (quad && CM) {
    // (Crossroads: by the plaza, either side of the way down to it off the mesa's corner.)
    field(ccx - 8, ccy + 2.5, 1.6, R_ORE, 0.85, true);
    field(ccx - 2.5, ccy + 8, 1.4, R_CRYSTAL, 0.85, true);
  } else if (quad) {
    // (By the plaza; Four Isles lays its own fields over the middle.)
    field(ccx - 7, ccy + 3.5, 1.6, R_ORE, 0.85, true);
    field(ccx - 3.5, ccy + 7, 1.4, R_CRYSTAL, 0.85, true);
  } else if (h4) {
    // Long Haul 2v2: the richest fields are strung along the long middle (each with its three twins, one for every
    // colony at the same spot), and round the plaza at the very centre (laid in shapeExtras), where both teams meet.
    const span = by - ccy, out = (f, x, rad, type, fill) => field(clamp(x + rng() * 2 - 1, 2, hw - 1.5), ccy + span * f + rng() * 2 - 1, rad, type, fill, true);
    field(ccx - 6, ccy + 4.5, 1.6, R_ORE, 0.85, true);
    field(ccx - 2.5, ccy + 7.5, 1.4, R_CRYSTAL, 0.85, true);
    field(ccx - 9.5, ccy + 1.5, 1.1, R_OIL, 0.9, true);
    out(0.2, hw * 0.25, 1.5, R_CRYSTAL, 0.85);
    out(0.32, hw * 0.62, 1.7, R_ORE, 0.85);
    out(0.45, hw * 0.3, 1.6, R_BOULDER, 0.8);
    out(0.5, hw * 0.8, 1.1, R_OIL, 0.9);
    out(0.6, hw * 0.45, 1.6, R_ORE, 0.85);
  } else if (SH.seas && np === 2) {
    // Long Haul: Seas: the richest fields on the two islands (laid on each one's bottom half; the half turn lays its
    // twin's on the other half), an oil seep on each, and none in the sea between.
    const lx = W * 0.25, rx2 = W - 1 - lx, d = clamp(H * 0.12, 7, 30);
    field(lx - 2.5, half + d * 0.3, 1.8, R_ORE, 0.85, true);
    field(lx + 2.5, half + d * 0.62, 1.6, R_CRYSTAL, 0.85, true);
    field(lx - 1, half + 1.5, 1.1, R_OIL, 0.9, true);
    field(rx2 + 2.5, half + d * 0.3, 1.6, R_CRYSTAL, 0.85, true);
    field(rx2 - 2, half + d * 0.62, 1.8, R_ORE, 0.85, true);
    field(rx2 + 1, half + 1.5, 1.6, R_BOULDER, 0.8, true);
  } else if (fort) {
    // The Redoubt: the rich fields below the hill, between its ramps, as near the hill as the edge sites (amt: richer for
    // being out from every base): Ore and Crystal on each flank, and an oil seep out toward the edge site.
    const rr = fortR + FORT_T + 6.5, at = (a, r) => [ccx + dcos(a) * r, ccy + dsin(a) * r];
    const side = np === 3 ? 0.79 : 1.22;
    field(...at(Math.PI / 2 + side, rr), 1.9, R_ORE, 0.85, true);
    field(...at(Math.PI / 2 - side, rr), 1.7, R_CRYSTAL, 0.85, true);
    field(...at(Math.PI / 2 + (np === 3 ? 0.42 : 0), rr + (np === 3 ? 3 : 1)), 1.1, R_OIL, 0.9, true);
  } else if (NK) {
    // (The Narrows: its own fields, on the hill and in the forecourts, go down with the shape: narrowsShape.)
  } else if (vale) {
    // (The Vale: they lie down in the valley: valeFields, once the levels are done.)
  } else if (np === 2) {
    field(Math.floor(W / 2) - 6, half + 3, 1.7, R_ORE, 0.85, true);
    field(Math.floor(W / 2) + 5, half + 2, 1.4, R_CRYSTAL, 0.85, true);
    field(Math.floor(W / 2) - 1, half + 1, 1.2, R_OIL, 0.9, true);
  } else {
    field(ccx - 3.5, ccy + 6, 1.7, R_ORE, 0.85, true);
    field(ccx + 3.5, ccy + 6, 1.4, R_CRYSTAL, 0.85, true);
    field(ccx, ccy + 3, 1.0, R_OIL, 0.9, true);
  }
  // More fields scattered over the rest of the half, kept apart from each other and the base.
  // Richer settings mean more fields and slightly bigger ones. Rare fields are placed first so a
  // crowded map never squeezes them out.
  // (Long Haul 2v2: a little sparser, its quarters being narrow; the middle's own fields make up for it.)
  const areaK = ((W * H) / (40 * 56)) * (h4 ? 0.75 : 1), rK = Math.sqrt(Math.sqrt(dens)); // (the fourth root: Math.pow may differ by a bit between browsers)
  const want = (n) => { const x = n * areaK * Math.sqrt(dens); return Math.floor(x) + (rng() < x - Math.floor(x) ? 1 : 0); };
  const bag = [];
  const add = (n, type, r0, r1, fill) => { for (let k = want(n); k > 0; k--) bag.push({ type, r: (r0 + rng() * (r1 - r0)) * rK, fill }); };
  add(0.6, R_OIL, 0.9, 1.2, 0.9);
  add(1.5, F_FERTILE, 1.8, 2.5, 0.85);
  add(2, R_ORE, 1.3, 1.7, 0.8);
  add(2, R_CRYSTAL, 1.2, 1.6, 0.8);
  add(4, R_BOULDER, 1.4, 2.0, 0.75);
  add(5, R_STALK, 2.2, 3.0, 0.75);
  // (The Vale: past the fields above, a colony's own land holds Stone, Fiber and fertile soil, and only on the bigger
  // planets a little more Ore and Crystal: the rest, and Oil, lies down in the vale. valeBag: what lies there.)
  const valeBag = [], valeSpare = { [R_ORE]: vale ? [0, 0, 1, 1, 2, 4][vale.z] : 0, [R_CRYSTAL]: vale ? [0, 0, 1, 1, 2, 4][vale.z] : 0 };
  if (vale) for (const f of bag.splice(0)) {
    const [x, y] = [rng(), rng()]; // (as often down in the vale as its share of the land)
    const down = f.type === R_OIL || ((f.type === R_ORE || f.type === R_CRYSTAL) && !(valeSpare[f.type]-- > 0)) || (f.type !== R_BOULDER && y < 0.3);
    (down ? valeBag : bag).push(f);
  }
  for (const f of bag) {
    for (let tries = 0, gap = 1.5; tries < 80; tries++) {
      if (tries === 30) gap = 0; // crowded map: let fields sit closer together
      if (tries === 55) gap = -1;
      const [x, y] = np === 2 ? [2 + rng() * (W - 5), half + 1 + rng() * (H - half - 3)] : canonPoint(rng, 3);
      if (terrain[id(Math.floor(x), Math.floor(y))] !== T_GROUND) continue;
      if (nearHome(x, y, 8) || offHill(x, y) < f.r + 1) continue;
      if (vale && !valeRoom(x, y, f.r, Math.min(gap, 0))) continue; // (The Vale: on the colony's own land)
      // (Long Haul: Seas: the home land is thin: Ore, Crystal and oil only out on the islands.)
      if (SH.seas && y >= seaHomeY && (f.type === R_ORE || f.type === R_CRYSTAL || f.type === R_OIL)) continue;
      if (fields.some((o) => dist2(x, y, o.x, o.y) < sq(o.r + f.r + gap))) continue;
      field(x, y, f.r, f.type, f.fill, false);
      break;
    }
  }

  // Nuclear race: a few single uranium deposits, mostly out towards the middle of the map.
  if (cfg.nuke && !SH.grandCanyon && !vale) {
    let placed = 0;
    for (let tries = 0; tries < 600 && placed < URANIUM_DEPOSITS; tries++) {
      const [x, y] = np === 2 ? [1 + Math.floor(rng() * (W - 2)), half + 1 + Math.floor(rng() * (H - half - 2))] : canonPoint(rng, 2).map(Math.floor);
      const t = id(x, y), d = Math.sqrt(pairX ? Math.min(dist2(x, y, bx, by), dist2(x, y, W - 1 - bx, by)) : dist2(x, y, bx, by));
      if (terrain[t] !== T_GROUND || res[t] || fert[t] || d < 11 || nearHome(x, y, 11) || offHill(x, y) < 4) continue;
      if (rng() > clamp((d - 8) / 20, 0.25, 1)) continue; // deposits near the base are rarer
      res[t] = R_URANIUM;
      placed++;
    }
  }

  // The starter Ore and Crystal fields hold at least HOME_FIELD tiles each: a small random stamp can come to a tile, and on
  // maps whose richer fields beyond lie over water, down a mesa or out of reach that was all a colony had at home. Laid
  // once every other field is down (a later one can stamp over part of a starter field): the free tiles nearest the
  // field's middle, on the landing terrace's level and off the landing zone, within 3 tiles, else 4.5. The twins follow
  // with the map's symmetry (see symmetrize below).
  const floorField = (cx, cy, type, min) => {
    for (const R of [3, 4.5]) {
      let have = 0;
      const c = [], seen = new Set();
      for (let j = Math.floor(cy - R); j <= Math.ceil(cy + R); j++) {
        for (let i = Math.floor(cx - R); i <= Math.ceil(cx + R); i++) {
          const d2 = dist2(i, j, cx, cy), t = i < 1 || j < 1 || i >= W - 1 || j >= H - 1 ? -1 : src4(i, j);
          if (d2 > R * R || t < 0 || seen.has(t)) continue;
          seen.add(t);
          if (res[t] === type) have++;
          else if (terrain[t] === T_GROUND && !res[t] && !fert[t] && elev[t] === baseLevel && !nearHome(i, j, 3.9)) c.push([d2, t]);
        }
      }
      c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (let k = 0; k < c.length && have < min; k++, have++) res[c[k][1]] = type;
      if (have >= min) return;
    }
  };
  for (const [oreX, crysX, x] of homeFields) for (const [fx, type] of [[oreX, R_ORE], [crysX, R_CRYSTAL]]) floorField(fx, by - 5, type, HOME_FIELD + (tight.has(x + ':' + type) ? 3 : 0));

  // 3) Player 0 base: a flat landing zone.
  for (const b of pairX ? bases.slice(0, 2) : [bases[0]]) { field(b.x, b.y, 3.4, -1, 0, true); fields.pop(); }
  if (isleCut) isleCut(); // fields that spilled into the sea are trimmed back to the shore
  if (vale) valeGround(); // (a field cuts nothing out of a ridge)

  // 4) Mirror the bottom half onto the top half.
  // Four quarters: each tile of the other three takes the value of its twin in the bottom-left quarter.
  const turn4 = () => {
    for (let t = 0; t < N; t++) {
      const i = t % W, j = (t / W) | 0, k = quarter(i, j);
      if (!k) continue;
      let s = t;
      for (let n = 0; n < k; n++) s = r4back(s);
      terrain[t] = terrain[s]; res[t] = res[s]; elev[t] = elev[s]; fert[t] = fert[s]; minE[t] = minE[s];
    }
  };
  const mirror = () => {
    for (let t = 0; t < N; t++) {
      if (((t / W) | 0) >= half) continue;
      const m2 = mir(t);
      terrain[t] = terrain[m2]; res[t] = res[m2]; elev[t] = elev[m2]; fert[t] = fert[m2];
    }
  };
  // Long Haul 2v2: each tile of the other three quarters takes the value of its mirror image in the bottom-left one.
  const mirror4 = () => {
    for (let t = 0; t < N; t++) {
      const i = t % W, j = (t / W) | 0;
      if (i < hw && j >= half) continue;
      const s = id(i < hw ? i : W - 1 - i, j >= half ? j : H - 1 - j);
      terrain[t] = terrain[s]; res[t] = res[s]; elev[t] = elev[s]; fert[t] = fert[s]; minE[t] = minE[s];
    }
  };
  // Three players: turn player 0's third round onto the other two (each tile takes the value of
  // its twin in the first third), and close the corners off.
  const turn = () => {
    const arrs = [terrain, res, elev, fert, minE], snap = arrs.map((a) => a.slice());
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const t = id(i, j);
      if (!inDisc(i, j)) { terrain[t] = SH.islands ? T_WATER : T_ROCK; res[t] = R_NONE; fert[t] = 0; continue; }
      const k = sector(i, j);
      if (k === 0) continue;
      const [sx, sy] = rot(i, j, -k);
      let src = -1;
      for (const [ox, oy] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.5, 0.5], [-0.5, -0.5]]) {
        const si = Math.round(sx + ox), sj = Math.round(sy + oy);
        if (si >= 0 && sj >= 0 && si < W && sj < H && sector(si, sj) === 0) { src = id(si, sj); break; }
      }
      if (src < 0) continue;
      for (let a = 0; a < arrs.length; a++) arrs[a][t] = snap[a][src];
    }
    // Resources and fertile soil are placed tile for tile at their turned spots instead, so each
    // third ends up with exactly as many.
    const res0 = snap[1], fert0 = snap[3];
    for (let t = 0; t < N; t++) if (sector(t % W, (t / W) | 0) !== 0) { res[t] = R_NONE; fert[t] = 0; }
    for (let t = 0; t < N; t++) {
      const i = t % W, j = (t / W) | 0;
      if ((!res0[t] && !fert0[t]) || sector(i, j) !== 0 || !inDisc(i, j)) continue;
      for (let k = 1; k < 3; k++) {
        const [x, y] = rot(i, j, k);
        let best = -1, bd = Infinity;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const u = Math.round(x) + di, v = Math.round(y) + dj;
          if (u < 0 || v < 0 || u >= W || v >= H || !inDisc(u, v) || sector(u, v) !== k) continue;
          const q = id(u, v);
          if (res[q] || fert[q] || terrain[q] !== terrain[t]) continue;
          const d = dist2(u, v, x, y);
          if (d < bd) { bd = d; best = q; }
        }
        if (best < 0) continue;
        if (res0[t]) res[best] = res0[t];
        if (fert0[t]) fert[best] = fert0[t];
      }
    }
  };
  const symmetrize = np === 2 ? mirror : quad ? turn4 : h4 ? mirror4 : turn;
  symmetrize();

  // The Narrows: the shape again over the fields (a field cuts itself open ground): the mountains solid, the hill and the
  // shelf roads rock too for now (narrowsShape cuts them once the levels are done, so no other ramp climbs them), the neck and the
  // ways open at the bases' level, nothing lying in the neck. Then what the planet's own land left by it is tidied: loose
  // rocks and puddles go, ground shut in behind crags or water becomes crag, or gets a way out if it is wide.
  const narrowsLand = () => {
    const comps = (is, f) => {
      const seen = new Uint8Array(N);
      for (let t = 0; t < N; t++) {
        if (seen[t] || !is(t)) continue;
        const q = [t];
        seen[t] = 1;
        for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!seen[u] && is(u)) { seen[u] = 1; q.push(u); } });
        f(q);
      }
    };
    for (let t = 0; t < N; t++) {
      const k = NK.kind[t];
      if (!k) continue;
      const solid = k <= NK_HILL;
      terrain[t] = solid ? T_ROCK : k === NK_TARN ? T_WATER : T_GROUND;
      elev[t] = k === NK_ROCK ? Math.min(L - 1, baseLevel + (NK.dz[t] > 2 ? 2 : 1)) : solid || k === NK_TARN ? baseLevel + 1 : baseLevel;
      const row = Math.abs(2 * ((t / W) | 0) - H + 1) / 2;
      if (solid || k === NK_TARN || k === NK_RAMP || row < NK.neck) { res[t] = R_NONE; fert[t] = 0; }
    }
    for (const [kind, least] of [[T_ROCK, 6], [T_WATER, 5]]) comps((t) => terrain[t] === kind, (q) => { if (q.length < least && q.some((t) => NK.dz[t] <= 8 || NK.dm[t] <= 5)) for (const t of q) if (!NK.kind[t]) terrain[t] = T_GROUND; });
    let cut = 0;
    for (let pass = 0; pass < 4; pass++) {
      const home = reachable(false), pockets = [];
      comps((t) => terrain[t] === T_GROUND && !home[t], (q) => pockets.push(q));
      if (!pockets.length) break;
      for (const q of pockets) if (q.length <= 24) for (const t of q) { terrain[t] = T_ROCK; res[t] = R_NONE; fert[t] = 0; }
      for (const q of pockets) if (q.length > 24 && q[0] <= N - 1 - q[0]) {
        // (The shortest way out to ground the colony walks to, three tiles wide, never through the mountains.)
        const from = new Int32Array(N).fill(-1), w = q.slice();
        let end = -1;
        for (const t of w) from[t] = t;
        for (let h = 0; h < w.length && end < 0; h++) orth(w[h], (u) => { if (end >= 0 || from[u] >= 0 || (NK.kind[u] && NK.kind[u] !== NK_OPEN)) return; from[u] = w[h]; if (home[u]) end = u; else w.push(u); });
        if (end < 0) { for (const t of q) for (const u of [t, mir(t)]) { terrain[u] = T_ROCK; res[u] = R_NONE; fert[u] = 0; } continue; }
        for (let t = from[end]; terrain[t] !== T_GROUND; t = from[t]) for (const u of [t, t - 1, t + 1, t - W, t + W]) if (u >= 0 && u < N && Math.abs((u % W) - (t % W)) <= 1 && terrain[u] !== T_GROUND && !NK.kind[u]) { terrain[u] = terrain[mir(u)] = T_GROUND; cut++; }
      }
    }
    return cut;
  };
  // Rift, Ring valley, Oases, Crossroads and Lakes (two players): laid over the whole map, each tile with
  // its twin turned half round, and laid again after a corridor is cut (so it can't cut through them).
  // Each uses its own random numbers from the seed, so laying it again gives the same map. `links` are
  // the places (on the bottom half) the base must reach by land: every way across (each arch, valley or
  // gap), so that its twin reaches the other base too. `wall` marks the shape's own barrier (a chasm, the
  // massif, a ridge), which a link never cuts through.
  let links = [];
  const wall = new Uint8Array(N);
  // Tiles with something special about them (returned with the map): lava (water you can't sail),
  // fords (shallow water bots can wade) and tidal flats (sea at high tide, sand at low tide). Each is set with its twin.
  // (The fault, ground until an earthquake opened it, came only with Fault line: removed, so a new map never has one;
  // S.fault lives on in saves from before.)
  const lavaA = new Uint8Array(N), fordA = new Uint8Array(N), tidalA = new Uint8Array(N);
  const flag = (arr, t, v = 1) => { for (const u of orbit(t)) arr[u] = v; };
  let volcanoAt = null;
  const nearBase = (i, j, r) => bases.some((b) => dist2(i, j, b.x, b.y) <= r * r) || (!!hillB && dist2(i, j, hillB.x, hillB.y) <= r * r);
  const put = (t, kind, lv, fixed) => {
    for (const u of orbit(t)) {
      terrain[u] = kind; res[u] = R_NONE; fert[u] = 0; wall[u] = fixed ? 1 : 0;
      if (kind === T_GROUND && lv !== undefined) elev[u] = lv;
    }
  };
  const putRes = (t, type) => {
    for (const u of orbit(t)) {
      if (terrain[u] !== T_GROUND) continue;
      if (type === F_FERTILE) { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; }
    }
  };
  const stampRes = (cr, x, y, rad, type, fill) => {
    for (let j = Math.floor(y - rad); j <= Math.ceil(y + rad); j++) for (let i = Math.floor(x - rad); i <= Math.ceil(x + rad); i++) {
      if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || dist2(i, j, x, y) > rad * rad) continue;
      if (cr() < fill) putRes(id(i, j), type);
    }
  };
  const ca = Math.floor((W - 1) / 2), cb = Math.ceil((W - 1) / 2);
  // Rift: a chasm right across the middle, two to four tiles deep each side of the line, crossed only by
  // natural rock arches: a pair (each with its twin), and sometimes one down the middle.
  const riftShape = () => {
    const cr = makeRng(seed ^ 0x2a1f77), p1 = cr() * 6.28, f1 = 0.2 + cr() * 0.15;
    const depth = (i) => clamp(Math.round(2.7 + 1.1 * dsin(i * f1 + p1)), 2, 4);
    for (let i = 0; i < W; i++) for (let j = half; j < half + depth(i); j++) put(id(i, j), T_CHASM, undefined, true);
    const c = 3 + Math.floor(cr() * Math.max(1, ca - 7));
    const cols = [c, c + 1, W - 2 - c, W - 1 - c];
    if (cr() < 0.45) cols.push(ca, cb);
    for (const i of cols) for (let j = half; j < half + 4; j++) if (terrain[id(i, j)] === T_CHASM) put(id(i, j), T_GROUND, baseLevel);
    links = [[c, half], [W - 1 - c, half]];
    if (cols.length > 4) links.push([ca, half]);
  };
  // Ring valley: a massif no one can cross fills the middle; a valley runs round it on each side, the
  // bases at either end, with a field or two along the way.
  const ringShape = () => {
    const cr = makeRng(seed ^ 0x3b2e11), p = cr() * 6.28;
    const rx = Math.max(5, W / 2 - 7), ry = Math.max(5, half - 15);
    const inside = (i, j) => {
      const a = datan2(j - ccy, i - ccx), w = 1 + 0.08 * dcos(2 * a + p) + 0.05 * dcos(4 * a + p * 1.7);
      return sq((i - ccx) / rx) + sq((j - ccy) / ry) <= w * w;
    };
    for (let j = half; j < H; j++) for (let i = 0; i < W; i++) {
      const t = id(i, j);
      // (Its foot wobbles out further on a big planet: it stops short of the landing zone and the fertile soil just past it.)
      if (inside(i, j)) { if (!nearBase(i, j, 9.5)) put(t, T_ROCK, undefined, true); }
      else if ((i <= 5 || i >= W - 6) && terrain[t] !== T_GROUND && !nearBase(i, j, 3)) put(t, T_GROUND, baseLevel); // the valleys stay open
    }
    stampRes(cr, 3.2, ccy + ry * 0.45, 1.5, R_ORE, 0.8);
    stampRes(cr, W - 4.2, ccy + ry * 0.2, 1.4, R_CRYSTAL, 0.8);
    links = [[2, half], [W - 3, half]];
  };
  // Oases: a barren waste strewn with crags, where only round your base and in a few rich oases (three
  // on each side, five at Immense or seven at Planetary, and one in the middle) is anything worth having; narrow passes wind between them.
  const oasesShape = () => {
    const cr = makeRng(seed ^ 0x4c5d23), sO2 = seed * 37 + 7, home = clamp(Math.round(W * 0.3), 9, 13); // less round the base on a small map
    const pts = [], want = cfg.size === PLANETARY_SIZE ? 7 : cfg.size === IMMENSE_SIZE ? 5 : 3;
    for (let tries = 0; pts.length < want && tries < 600; tries++) {
      const x = 4 + cr() * (W - 8), y = half + 4 + cr() * Math.max(1, H - half - 9);
      if (nearBase(x, y, home + 2) || dist2(x, y, ccx, ccy) < 100 || pts.some((q) => dist2(x, y, q.x, q.y) < 90)) continue;
      pts.push({ x, y });
    }
    const centre = { x: ccx, y: ccy };
    const inOasis = (i, j) => pts.some((q) => dist2(i, j, q.x, q.y) <= 13) || dist2(i, j, centre.x, centre.y) <= 17;
    for (let j = half; j < H; j++) for (let i = 0; i < W; i++) {
      if (nearBase(i, j, home) || inOasis(i, j)) continue;
      const t = id(i, j);
      if (fbm(i / 3.2, j / 3.2, sO2, 2) > 0.52) put(t, T_ROCK);
      else if (terrain[t] === T_GROUND) for (const u of [t, mir(t)]) { res[u] = R_NONE; fert[u] = 0; } // barren
    }
    const kinds = [[R_ORE, R_CRYSTAL], [R_CRYSTAL, R_OIL], [R_ORE, R_BOULDER]];
    pts.forEach((q, k) => {
      for (let j = Math.floor(q.y - 4); j <= Math.ceil(q.y + 4); j++) for (let i = Math.floor(q.x - 4); i <= Math.ceil(q.x + 4); i++) {
        if (i >= 1 && j >= half && i < W - 1 && j < H - 1 && dist2(i, j, q.x, q.y) <= 13) put(id(i, j), T_GROUND);
      }
      stampRes(cr, q.x, q.y, 3.4, F_FERTILE, 0.35);
      stampRes(cr, q.x - 1.2, q.y - 0.8, 1.5, kinds[k % 3][0], 0.85);
      stampRes(cr, q.x + 1.4, q.y + 0.9, 1.3, kinds[k % 3][1], 0.85);
    });
    for (let j = half; j < H; j++) for (let i = 0; i < W; i++) if (dist2(i, j, centre.x, centre.y) <= 17) put(id(i, j), T_GROUND);
    stampRes(cr, centre.x + 0.5, centre.y + 0.5, 1.1, R_OIL, 0.9);
    stampRes(cr, centre.x - 2, centre.y + 2, 1.4, R_ORE, 0.85);
    stampRes(cr, centre.x + 2.2, centre.y + 1.6, 1.3, R_CRYSTAL, 0.85);
    // Narrow passes, winding: home to the nearest oasis, oasis to oasis, and on to the middle.
    const carve = (a, b) => {
      let x = a.x, y = a.y;
      for (let k = 0; k < 300 && dist2(x, y, b.x, b.y) > 1; k++) {
        const d = Math.sqrt(dist2(x, y, b.x, b.y));
        x += (b.x - x) / d + (cr() - 0.5) * 0.9; y += (b.y - y) / d + (cr() - 0.5) * 0.9;
        for (const [di, dj] of [[0, 0], [1, 0]]) {
          const i = Math.round(x) + di, j = Math.round(y) + dj;
          if (i >= 1 && j >= 1 && i < W - 1 && j < H - 1 && terrain[id(i, j)] !== T_GROUND) put(id(i, j), T_GROUND);
        }
      }
    };
    const order = pts.slice().sort((a, b) => dist2(a.x, a.y, bx, by) - dist2(b.x, b.y, bx, by));
    let prev = { x: bx, y: by };
    for (const q of order) { carve(prev, q); prev = q; }
    carve(prev, centre);
    if (order.length) carve(order[0], centre);
    links = [[ca, half]];
  };
  // Crossroads (the mesas and the arms between them: see CM): no water anywhere, and no crags on a mesa's cliffs (its
  // terrace, the foot below it and a rim along the top's edge, so every slope off a mesa is joined to the others along
  // the rim) or on the ways: each slope and the way on from its foot (straight across the arm, or on to the plaza), and
  // down the middle of each arm. crLane marks the ways, which no hill is laid on. Each tile with its twins (put's
  // orbit), on player 0's part of the map.
  const crLane = new Uint8Array(N);
  const crossOpen = () => {
    const clear = (i, j, mark) => {
      if (i < 0 || j < 0 || i >= W || j >= H || !canon(i, j)) return;
      for (const u of orbit(id(i, j))) {
        if (terrain[u] !== T_GROUND) { terrain[u] = T_GROUND; res[u] = R_NONE; fert[u] = 0; }
        if (mark) crLane[u] = 1;
      }
    };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!canon(i, j)) continue;
      const e = CM.e(i, j);
      if (terrain[id(i, j)] === T_WATER || (e >= -3.5 && e < 3.5)) clear(i, j, false);
    }
    const midX = Math.round(CM.armX), midY = quad ? hw : half; // (the middle of the arm east of the mesa, and the first row of player 0's part)
    for (const m of CM.ms) {
      // Off the east (or west) face: from inside the top out across the arm, to its middle (two players: the arm's
      // far side, where the free mesa's slope comes down to meet it).
      for (let k = -2; k <= 2; k++) for (let i = m.xc - m.ex * 4; m.ex > 0 ? i <= midX : i >= midX; i += m.ex) clear(i, m.row + k, Math.abs(k) <= 1);
      // Off the north face, up to the middle line.
      for (let k = -2; k <= 2; k++) for (let j = m.yc + 4; j >= midY; j--) clear(m.col + k, j, Math.abs(k) <= 1);
      // Off the corner, on to the plaza.
      const r0 = m.rc - 4;
      for (let j = Math.floor(Math.min(m.oy, ccy)) - 3; j <= Math.ceil(Math.max(m.oy, ccy)) + 3; j++) {
        for (let i = Math.floor(Math.min(m.ox, ccx)) - 3; i <= Math.ceil(Math.max(m.ox, ccx)) + 3; i++) {
          const s = (i - m.ox) * m.dx + (j - m.oy) * m.dy, p = Math.abs((j - m.oy) * m.dx - (i - m.ox) * m.dy);
          if (s >= r0 && s <= m.far && p <= 2.2) clear(i, j, p <= 1.5);
        }
      }
    }
    // Down the middle of each arm: three tiles either side of the middle line (two players: the arm between the
    // bottom mesas, which lies right of the middle, and the middle row, across the planet).
    if (quad) {
      for (let j = hw; j < H; j++) for (let i = hw - 3; i < hw; i++) clear(i, j, true);
      for (let j = hw; j < hw + 3; j++) for (let i = 0; i < hw; i++) clear(i, j, true);
    } else {
      for (let j = half; j < H; j++) for (let i = midX - 2; i <= midX + 2; i++) clear(i, j, true);
      for (let j = half; j < half + 3; j++) for (let i = 0; i < W; i++) clear(i, j, true);
    }
  };
  // The plaza: open ground in the middle (where a neutral Trade Post lands, as near every colony), with Oil, Ore and
  // Crystal round its rim (with three or four, at each quarter's corner of it).
  const crossPlaza = (cr) => {
    if (quad) {
      for (let j = hw; j < H; j++) for (let i = 0; i < hw; i++) if (dist2(i, j, ccx, ccy) <= 31) put(id(i, j), T_GROUND);
      stampRes(cr, ccx - 3.4, ccy + 3.4, 0.95, R_OIL, 0.9);
      stampRes(cr, ccx - 4.6, ccy + 1.1, 1.05, R_ORE, 0.85);
      stampRes(cr, ccx - 1.1, ccy + 4.6, 1.05, R_CRYSTAL, 0.85);
    } else {
      for (let j = half; j < H; j++) for (let i = 0; i < W; i++) if (dist2(i, j, ccx, ccy) <= 21) put(id(i, j), T_GROUND);
      stampRes(cr, ccx + 0.5, ccy + 0.5, 1.1, R_OIL, 0.9);
      stampRes(cr, ccx - 2.6, ccy + 2.2, 1.3, R_ORE, 0.85);
      stampRes(cr, ccx + 2.6, ccy + 2.0, 1.3, R_CRYSTAL, 0.85);
    }
  };
  // Crossroads for two: the bases on two opposite mesas (bottom left and top right); the other two mesas are free and
  // rich, so worth a fight. (The same planet as for four, narrower: see CM.)
  const crossShape = () => {
    const cr = makeRng(seed ^ 0x5e6f31);
    crossOpen();
    crossPlaza(cr);
    // The free mesa (bottom right; its twin, top left): rich fields on its top.
    const sp = CM.ms[1];
    const rich = [[R_ORE, 1.8], [R_CRYSTAL, 1.6], [R_OIL, 1.1], [F_FERTILE, 2.2], [R_BOULDER, 1.6], [R_ORE, 1.5]];
    for (const [type, rad] of rich) {
      for (let tries = 0; tries < 60; tries++) {
        const x = sp.xc + 1 + cr() * (W - 3 - sp.xc), y = sp.yc + 1 + cr() * (H - 3 - sp.yc);
        if (terrain[id(Math.floor(x), Math.floor(y))] !== T_GROUND || CM.e(x, y) < rad + 0.5) continue;
        stampRes(cr, x, y, rad, type, type === F_FERTILE ? 0.8 : 0.85);
        break;
      }
    }
    links = [[ca, half], [Math.round(CM.armX), H - 2], [1, half], [W - 2, half]]; // the plaza, and the outer ends of the arms
  };
  // Crossroads for three or four: the mesa, the arms either side of it and its quarter of the plaza, laid on the
  // bottom-left quarter and turned onto the others.
  const crossShape4 = () => {
    const cr = makeRng(seed ^ 0x5e6f31);
    crossOpen();
    crossPlaza(cr);
    links = [[hw - 1, hw], [hw - 1, H - 2], [1, hw]]; // the plaza, and the outer ends of the arms either side
  };
  // Four Isles: the island in the middle holds the riches (the Trade Post lands there too).
  const isles4Shape = () => {
    const cr = makeRng(seed ^ 0x41e5c7);
    const k = clamp(hw * 0.12, 3, 4.4); // (round its rim: the middle is kept clear for the Trade Post)
    stampRes(cr, ccx - k * 0.72, ccy + k * 0.72, 0.9, R_OIL, 0.9);
    stampRes(cr, ccx - k, ccy + 0.6, 1.0, R_ORE, 0.85);
    stampRes(cr, ccx - 0.6, ccy + k, 1.0, R_CRYSTAL, 0.85);
    links = [];
  };
  // Lakes: a land of many small lakes, roads weaving between them.
  // Lakes: a big lake in the middle and a scatter of smaller ones, wide enough for ships (it's a naval map);
  // the way by land runs round either side of the middle lake.
  const lakesShape = () => {
    const sL = seed * 43 + 19, cr = makeRng(seed ^ 0x6a7b45);
    const rx = W * (0.2 + cr() * 0.06), ry = Math.max(4, half * (0.24 + cr() * 0.08)), p = cr() * 6.28;
    for (let j = half; j < H; j++) for (let i = 0; i < W; i++) {
      if (nearBase(i, j, 9)) continue;
      const a = datan2(j - ccy, i - ccx), w = 1 + 0.14 * dcos(2 * a + p) + 0.3 * (fbm(i / 3, j / 3, sL + 5, 2) - 0.5);
      if (sq((i - ccx) / rx) + sq((j - ccy) / ry) <= w * w || fbm(i / 6, j / 6, sL, 3) < LAKES_WET) put(id(i, j), T_WATER);
    }
    // Ponds too small for a ship go back to land.
    const lab = new Int32Array(N).fill(-1);
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_WATER || lab[t] >= 0) continue;
      const q = [t];
      lab[t] = t;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (lab[u] < 0 && terrain[u] === T_WATER) { lab[u] = t; q.push(u); } });
      if (q.length < 14) for (const u of q) { terrain[u] = T_GROUND; res[u] = R_NONE; fert[u] = 0; }
    }
    links = [[3, half], [W - 4, half]];
  };

  // River delta: a wide braided river along the middle of the planet, with sandbar islets in it (the
  // middle one rich), shallow fords bots can wade across (trucks need a bridge), fertile banks, and a
  // side channel branching off toward each flank. Flat ground (see SH.flat).
  const deltaShape = () => {
    const cr = makeRng(seed ^ 0x8d9e67), p1 = cr() * 6.28, p2 = cr() * 6.28;
    // How far the river reaches into the bottom half at column i (its top half is the twin of column W-1-i's).
    const hw = (i) => clamp(Math.round(3.2 + 1.1 * dsin(i * 0.23 + p1) + 0.7 * dsin(i * 0.61 + p2)), 2, 5);
    for (let i = 0; i < W; i++) for (let j = half; j < half + hw(i); j++) put(id(i, j), T_WATER, undefined, true);
    // A side channel off each flank: from the river out toward the bottom-left edge (its twin, top right).
    const sx0 = Math.round(W * 0.34), sy0 = half + hw(Math.round(W * 0.34)) - 1, ex = 0, ey = Math.round(half + (H - half) * 0.62);
    let x = sx0, y = sy0, a = datan2(ey - sy0, ex - sx0);
    const side = [];
    for (let k = 0; k < 400 && x > 0.5 && y < H - 3; k++) {
      a += (cr() - 0.5) * 0.35 + 0.15 * (datan2(ey - y, ex - x) - a);
      x += dcos(a) * 0.5; y += dsin(a) * 0.5;
      const i = Math.round(x), j = Math.round(y);
      if (i < 0 || j < half || j >= H || nearBase(i, j, 9)) continue;
      for (const [di, dj] of [[0, 0], [0, 1], [1, 0]]) {
        const u = i + di, v = j + dj;
        if (u >= 0 && u < W && v >= half && v < H && !nearBase(u, v, 8.5)) { put(id(u, v), T_WATER, undefined, true); side.push(id(u, v)); }
      }
    }
    // Islets midstream: one in the middle with oil and crystal, and a couple more off to the sides.
    const islet = (x0, x1, j0, j1) => { for (let j = j0; j <= j1; j++) for (let i = x0; i <= x1; i++) if (j >= half) put(id(i, j), T_GROUND, baseLevel, true); };
    islet(ca - 2, cb + 2, half, half);
    stampRes(cr, ccx + 0.5, half, 1.2, R_OIL, 0.9);
    stampRes(cr, ccx - 1.5, half, 0.8, R_CRYSTAL, 0.95);
    const ix = Math.round(W * (0.16 + cr() * 0.08));
    if (hw(ix) >= 4 && hw(ix + 3) >= 4) { islet(ix, ix + 3, half + 1, half + 1); stampRes(cr, ix + 1.5, half + 1, 1.2, R_ORE, 0.85); }
    // Fords: a pair of shallow crossings right across the river (each column with its twin), and one
    // across each side channel.
    const fc = Math.round(W * (0.42 + cr() * 0.03));
    for (const c of [fc, fc + 1, W - 2 - fc, W - 1 - fc]) for (let j = half; j < half + hw(c); j++) if (terrain[id(c, j)] === T_WATER) flag(fordA, id(c, j));
    if (side.length > 12) {
      const k0 = Math.floor(side.length * 0.55), c0 = side[k0], ci = c0 % W, cj = (c0 / W) | 0;
      for (const t of side) { const i = t % W, j = (t / W) | 0; if (Math.abs(i - ci) <= 1 && Math.abs(j - cj) <= 1) flag(fordA, t); }
    }
    // Fertile banks.
    for (let i = 0; i < W; i++) { const j = half + hw(i); if (j < H && terrain[id(i, j)] === T_GROUND && cr() < 0.55) putRes(id(i, j), F_FERTILE); }
    links = [[fc, half + hw(fc)], [W - 1 - fc, half + hw(W - 1 - fc)]];
  };
  // Grand Canyon: put the south bank and its half-turn in together, even where the river bends
  // past the middle row. Two terraces rise to each rim, with a side canyon opening at one end.
  const grandCanyonShape = () => {
    const cr = makeRng(seed ^ 0x4c671f), bend = cr() < 0.5 ? -1 : 1, wave = 2 + cr();
    const narrow = Math.round(W * (0.32 + 0.04 * cr())), ford = Math.round(W * 0.42);
    // Ease bends across columns so even the two-tile narrows have a connected channel.
    const centerline = new Float32Array(W);
    let offset = 0;
    for (let i = Math.ceil(ccx); i < W; i++) {
      const a = (i - ccx) / ccx;
      const next = Math.round(bend * (3 * dsin(a * wave) + 0.9 * dsin(a * 8)));
      if (i - ccx > 0.5) offset = clamp(next, offset - 1, offset + 1);
      centerline[i] = ccy + offset;
      centerline[W - 1 - i] = ccy - offset;
    }
    const river = (i) => centerline[i];
    const main = Math.floor(ccx) - 2, flank = Math.round(W * 0.14);
    const onMain = (i) => i >= main && i <= main + 4;
    const onFlank = (i) => i >= flank - 3 && i <= flank + 1;
    const fromNarrows = (i) => Math.min(Math.abs(i - narrow), Math.abs(i - (W - 1 - narrow)));
    const basin = (i, center, radius) => Math.max(0, 1 - sq((i - center) / radius));
    const islandX = Math.round(W * (0.16 + cr() * 0.025));
    const islandR = clamp(W * (0.055 + cr() * 0.011), 2.4, 8);
    const meadowX = Math.round(W * (0.41 + cr() * 0.035));
    const widthAt = (i) => {
      const left = Math.min(i, W - 1 - i);
      return 6 * basin(left, islandX, W * 0.12) + 4 * basin(left, meadowX, W * 0.075);
    };
    const floorEdge = (i) => {
      if (fromNarrows(i) <= 1) return 3.4;
      if (onMain(i)) return 7;
      if (onFlank(i)) return 11;
      const bank = 6 + widthAt(i) + (fbm(i / 8, 0, sE, 2) - 0.5) * (2 + TPR.levels * 0.4);
      const side = 6 * clamp(1 - i / (W * 0.24), 0, 1);
      return Math.max(3.5, bank - Math.max(0, 5 - fromNarrows(i))) + side;
    };
    const isFord = (i) => i === ford || i === ford + 1 || i === W - 1 - ford || i === W - 2 - ford;
    const waterWidth = (i) => {
      if (fromNarrows(i) <= 1) return 1.5;
      if (isFord(i)) return 2;
      const left = Math.min(i, W - 1 - i);
      return 2 + 4.4 * basin(left, islandX, islandR * 1.6) + 0.9 * basin(left, meadowX, W * 0.065);
    };
    const bankRow = (i) => Math.ceil(river(i) + waterWidth(i));
    for (let i = 0; i < W; i++) {
      const mid = river(i), n = fromNarrows(i), wet = waterWidth(i);
      // Keep neighboring stretches of the riverbank joined, even where a wide bend meets the narrows.
      const bank = Math.max(bankRow(Math.max(0, i - 1)), bankRow(Math.min(W - 1, i + 1)));
      const edge = Math.max(floorEdge(i), wet + (n <= 1 ? 1.9 : 3), bank - mid + 1);
      const island = n <= 1 || isFord(i) ? 0 : 2.55 * Math.sqrt(basin(Math.min(i, W - 1 - i), islandX, islandR));
      const step = onMain(i) || onFlank(i) ? 3 : 1 + clamp((n - 1) * 0.65, 0, 2);
      for (let j = Math.ceil(mid); j < H; j++) {
        const t = id(i, j), depth = j - mid;
        if (depth < wet) {
          if (depth < island) {
            put(t, T_GROUND, 0);
            if (depth + 0.8 < island && hash2(i, j, sO) < 0.83) putRes(t, F_FERTILE);
          } else {
            put(t, T_WATER, undefined, true);
            flag(elev, t, 0);
            if (isFord(i)) flag(fordA, t);
          }
          continue;
        }
        const level = depth < edge ? 0 : depth < edge + step ? 1 : depth < edge + 2 * step ? 2 : 3;
        // Keep terraces clear near the two descents. Away from them, crags break up the high shelves.
        const crag = level === 2 && Math.abs(i - main) > 7 && Math.abs(i - flank) > 7 && n > 3 &&
          fbm(i / 4, j / 4, sB, 2) > 0.65;
        const abutment = n <= 1 && depth < edge + 2 * step + 1;
        if (crag) { put(t, T_ROCK, undefined, true); flag(elev, t, level); }
        else if (level < 3 || abutment || terrain[t] !== T_GROUND) put(t, T_GROUND, level);
        else flag(elev, t, level);
        // Patches follow the broad bends. Leave the first shoreline tile bare for docks and crossings.
        if (level === 0 && n > 2 && !isFord(i) && depth > wet + 0.7 && depth < edge - 0.7 &&
            fbm(i / 4, j / 3, sC, 2) + 0.045 * widthAt(i) > 0.67) putRes(t, F_FERTILE);
      }
    }

    // One natural ramp at each terrace of two single-lane descents. Stagger the middle ramp for a switchback.
    for (const [x, dir] of [[main, 1], [flank, -1]]) {
      for (let level = 0; level < 3; level++) {
        const i = x + (level === 1 ? 3 * dir : 0);
        for (let j = Math.ceil(river(i)) + 2; j < H - 1; j++) {
          const t = id(i, j);
          if (terrain[t] !== T_GROUND || terrain[t + W] !== T_GROUND ||
              elev[t] !== level || elev[t + W] !== level + 1) continue;
          flag(ramp, t);
          break;
        }
      }
    }

    // Ore and Crystal on broad river flats, with stretches of bare shoreline for Ports.
    for (const [part, type, rad] of [[0.11, R_ORE, 1.8], [0.23, R_CRYSTAL, 1.5], [0.47, R_ORE, 1.8],
      [0.55, R_CRYSTAL, 1.5], [0.78, R_ORE, 1.9], [0.91, R_CRYSTAL, 1.6]]) {
      const i = Math.round((W - 1) * part), j = Math.ceil(river(i) + waterWidth(i) + 1.1);
      stampRes(cr, i, j, rad, type, 0.85 * stampDens);
      putRes(id(i, j), type);
    }
    if (cfg.nuke) {
      const spots = [];
      for (let i = 2; i < W - 2; i++) {
        for (let j = Math.ceil(river(i) + waterWidth(i)); j < river(i) + floorEdge(i); j++) {
          const t = id(i, j);
          if (!res[t] && !ramp[t]) spots.push(t);
        }
      }
      for (let n = 0; n < URANIUM_DEPOSITS && spots.length; n++) {
        const k = Math.floor(cr() * spots.length);
        putRes(spots[k], R_URANIUM);
        spots[k] = spots[spots.length - 1];
        spots.pop();
      }
    }
    for (let t = 0; t < N; t++) if (ramp[t]) { res[t] = R_NONE; fert[t] = 0; }
  };
  // Volcano: a cone in the middle of the planet, rising level by level to a crater of lava, with lava
  // rivers running down its flanks (bridge them, or go round where they end) and the richest deposits
  // on its slopes. It erupts every few minutes (see updateVolcano).
  const volcanoShape = () => {
    const cr = makeRng(seed ^ 0x9eaf13), sV = seed * 53 + 29;
    const rS = Math.min(W, H) * 0.3, rC = Math.max(2.2, rS * 0.17), top = L - 1, rings = Math.max(1, top - baseLevel);
    for (let j = half; j < H; j++) for (let i = 0; i < W; i++) {
      const t = id(i, j), d = dist(i, j, ccx, ccy) * (1 + 0.12 * (fbm(i / 4, j / 4, sV, 2) - 0.5));
      if (d <= rC) { put(t, T_WATER, undefined, true); flag(lavaA, t); continue; }
      if (d > rS) continue;
      const lv = baseLevel + clamp(Math.ceil(rings * (1 - (d - rC) / (rS - rC)) + 0.001), 0, rings);
      if (terrain[t] === T_ROCK && d > rS * 0.55 && fbm(i / 3, j / 3, sV + 3, 2) > 0.55) continue; // a few crags on the lower slopes
      put(t, T_GROUND, lv);
    }
    // Lava rivers: two down the bottom flanks (their twins down the top ones), each ending in a pool.
    for (const a0 of [Math.PI / 2 + 0.75 + cr() * 0.35, Math.PI / 2 - 0.75 - cr() * 0.35]) {
      let a = a0, r = rC - 0.5, x = ccx + dcos(a) * r, y = ccy + dsin(a) * r;
      const rEnd = rS * (1.45 + cr() * 0.25);
      for (let k = 0; k < 300 && r < rEnd; k++) {
        a += (cr() - 0.5) * 0.3 + 0.2 * (a0 - a);
        x += dcos(a) * 0.5; y += dsin(a) * 0.5; r = dist(x, y, ccx, ccy);
        const i = Math.round(x), j = Math.round(y);
        if (i < 4 || i > W - 5 || j > H - 6 || nearBase(i, j, 10)) break;
        for (const [di, dj] of [[0, 0], [1, 0]]) { const u = id(i + di, j + dj); put(u, T_WATER, undefined, true); flag(lavaA, u); }
      }
      for (let j = Math.round(y) - 2; j <= Math.round(y) + 2; j++) for (let i = Math.round(x) - 2; i <= Math.round(x) + 2; i++) {
        if (i >= 4 && i <= W - 5 && j >= half && j <= H - 6 && dist2(i, j, x, y) <= 2.6 && !nearBase(i, j, 10)) { put(id(i, j), T_WATER, undefined, true); flag(lavaA, id(i, j)); }
      }
    }
    // Rich fields on the slopes, between the rivers.
    const slope = [[R_ORE, 1.7], [R_CRYSTAL, 1.4], [R_ORE, 1.3], [R_BOULDER, 1.4]];
    if (cfg.nuke) slope.push([R_URANIUM, 0.6]);
    slope.forEach(([type, rad], k) => {
      for (let tries = 0; tries < 80; tries++) {
        const a = Math.PI * (0.08 + cr() * 0.84), r = rS * (0.45 + cr() * 0.4), x = ccx + dcos(a) * r, y = ccy + dsin(a) * r;
        const t = id(Math.round(x), Math.round(y));
        if (y < half || terrain[t] !== T_GROUND || lavaA[t] || res[t]) continue;
        stampRes(cr, x, y, rad, type, type === R_URANIUM ? 1 : 0.85);
        break;
      }
    });
    volcanoAt = { x: ccx + 0.5, y: ccy + 0.5, r: rS, crater: rC };
    links = [[2, half], [W - 3, half]];
  };
  // The cheapest way by land from the base to (tx, ty) on the bottom half, round the shape's barrier,
  // opened up two tiles wide where it isn't ground (a ford, a cut through crags); a long way round on
  // open ground is preferred to cutting more than a tile or two.
  const linkBase = (tx, ty) => {
    const goal = id(Math.round(tx), Math.round(ty)), start = id(bx, by);
    const cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), heap = new MinHeap();
    cost[start] = 0; heap.push(start, 0);
    while (heap.size) {
      const t = heap.pop();
      if (t === goal) break;
      orth(t, (u) => {
        if (!canon(u % W, (u / W) | 0) || wall[u]) return;
        const c = cost[t] + (terrain[u] === T_GROUND ? 1 : 25);
        if (c < cost[u]) { cost[u] = c; from[u] = t; heap.push(u, c); }
      });
    }
    if (from[goal] < 0) return;
    for (let t = goal; t !== start && t >= 0; t = from[t]) {
      const side = Math.abs(from[t] - t) === 1 ? W : 1;
      for (const u of [t, t + side]) {
        if (u >= N || !canon(u % W, (u / W) | 0) || wall[u] || terrain[u] === T_GROUND || (side === 1 && (u % W) === 0)) continue;
        terrain[u] = T_GROUND; res[u] = R_NONE; fert[u] = 0;
      }
    }
  };
  // Long Haul 2v2: a plaza of open, level ground at the very centre (where the first Trade Post lands, as near every
  // colony), the ground round it kept within a level of it, and a way to it from the base.
  const haul4Shape = () => {
    for (let j = half; j < H; j++) for (let i = 0; i < hw; i++) {
      const d2 = dist2(i, j, ccx, ccy), t = id(i, j);
      if (d2 <= 13) put(t, T_GROUND, baseLevel);
      else if (d2 <= 42 && terrain[t] === T_GROUND) for (const u of orbit(t)) elev[u] = clamp(elev[u], Math.max(0, baseLevel - 1), baseLevel + 1);
    }
    links = [[hw - 1, half]];
  };
  const shapeExtras = () => {
    if (h4) haul4Shape();
    else if (quad) {
      if (SH.twin || SH.city || SH.walker || SH.dam || SH.std4 || SH.summit) return; // (Twin Valleys: its spine is laid later, after the turns: see below; Passenger Town: the town is; the Walking Factory: its yard is; The Dam: damShape; High Relay: its peak is)
      if (SH.isles4) isles4Shape();
      else crossShape4();
    }
    else if (np !== 2) return;
    else if (SH.grandCanyon) { grandCanyonShape(); return; }
    else if (SH.rift) riftShape();
    else if (SH.ring) ringShape();
    else if (SH.oases) oasesShape();
    else if (SH.cross) crossShape();
    else if (SH.lakes) lakesShape();
    else if (SH.delta) deltaShape();
    else if (SH.volcano) volcanoShape();
    else return;
    for (const [x, y] of links) linkBase(x, y);
    symmetrize();
  };
  shapeExtras();

  const ground = (t) => terrain[t] === T_GROUND;
  // The Redoubt's ramps (step 6): clear the ramps on the hill's cliff, then lay one up at each of fortA (with two edge
  // sites, each with its twin turned half round; with three, at the three turns of it). Each is the tiles at the cliff's
  // foot within a lane of the line out from the hill's middle, at least the two nearest it (three where the cliff runs on
  // the slant and those two touch only at a corner), so it is two lanes wide however the cliff runs there.
  const fortRamps = () => {
    // (The hill as laid: the top level, there being no other ground that high; on a turned map it can be a tile off fortEdge.)
    const top = L - 1, R2 = sq(fortR * 1.1 + 2), hill = (i, j) => elev[id(i, j)] === top && ground(id(i, j)) && dist2(i, j, ccx, ccy) <= R2;
    const up = (t) => { let f = false; orth(t, (u) => { if (hill(u % W, (u / W) | 0) && elev[u] === elev[t] + 1) f = true; }); return f; };
    for (let t = 0; t < N; t++) if (ramp[t] && up(t)) ramp[t] = 0;
    for (const a of np === 3 ? [0, 1, 2].map((k) => fortA[0] + k * SEC) : fortA) {
      const dx = dcos(a), dy = dsin(a), c = [];
      for (let j = Math.max(1, Math.floor(ccy - fortR * 1.1 - 2)); j <= Math.min(H - 2, Math.ceil(ccy + fortR * 1.1 + 2)); j++) for (let i = 1; i < W - 1; i++) {
        const t = id(i, j), s = (i - ccx) * dx + (j - ccy) * dy, p = Math.abs((j - ccy) * dx - (i - ccx) * dy);
        if (dist2(i, j, ccx, ccy) > R2 || s <= 0 || p > 2.2 || !ground(t) || hill(i, j) || !up(t)) continue;
        c.push({ t, p });
      }
      c.sort((x, y) => x.p - y.p || x.t - y.t);
      const most = c.length > 1 && Math.abs(c[0].t - c[1].t) !== 1 && Math.abs(c[0].t - c[1].t) !== W ? 3 : 2;
      c.forEach((f, k) => { if (f.p <= 1.2 || k < most) for (const u of np === 2 ? [f.t, mir(f.t)] : [f.t]) { ramp[u] = 1; res[u] = R_NONE; } });
    }
  };
  const reachable = (useElev) => {
    const seen = new Uint8Array(N), q = [id(bx, by)];
    seen[q[0]] = 1;
    while (q.length) {
      const t = q.pop();
      orth(t, (u) => {
        if (seen[u] || !(ground(u) || fordA[u])) return;
        if (useElev && elev[u] !== elev[t] && !(Math.abs(elev[u] - elev[t]) === 1 && (ramp[u] || ramp[t]))) return;
        seen[u] = 1; q.push(u);
      });
    }
    return seen;
  };
  const joinedAll = (useElev) => { const seen = reachable(useElev); return bases.every((b) => seen[id(b.x, b.y)]) && (!hillB || seen[id(hillB.x, hillB.y)]); };

  if (NK) narrowsLand();

  // 5) Make sure the two bases are connected by land; carve a winding corridor if not (except on
  //    Islands, where bridges are the only way across).
  if (!SH.islands && np === 3 && !joinedAll(false)) {
    // Three players: a corridor from player 0's base to the middle, turned round with the rest.
    let x = bx, y = by;
    for (let n = 0; n < 200 && dist(x, y, ccx, ccy) > 1; n++) {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = Math.round(x) + di, j = Math.round(y) + dj;
        if (i >= 0 && j >= 0 && i < W && j < H && terrain[id(i, j)] !== T_GROUND) { terrain[id(i, j)] = T_GROUND; res[id(i, j)] = R_NONE; }
      }
      const d = dist(x, y, ccx, ccy);
      x += (ccx - x) / d + clamp((rng() - 0.5) * 1.2, -0.6, 0.6);
      y += (ccy - y) / d;
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (dist2(i, j, ccx, ccy) <= 6.5) { terrain[id(i, j)] = T_GROUND; res[id(i, j)] = R_NONE; }
    symmetrize();
  }
  if ((quad || h4) && !SH.islands && !joinedAll(false)) {
    // Four quarters: a corridor from player 0's base to the plaza, inside its quarter, turned onto the
    // others; then the ridges are laid again (and linked up) so it can't cut a new way through them.
    // (Long Haul 2v2: to the plaza at the very centre, mirrored onto the others.)
    let x = bx, y = by;
    for (let n = 0; n < 200 && dist(x, y, ccx, ccy) > 1; n++) {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = Math.round(x) + di, j = Math.round(y) + dj;
        if (canon(i, j) && terrain[id(i, j)] !== T_GROUND) { terrain[id(i, j)] = T_GROUND; res[id(i, j)] = R_NONE; }
      }
      const d = dist(x, y, ccx, ccy);
      x += (ccx - x) / d + clamp((rng() - 0.5) * 1.2, -0.6, 0.6);
      y += (ccy - y) / d;
    }
    symmetrize();
    shapeExtras();
  }
  if (!SH.islands && np === 2 && !reachable(false)[id(W - 1 - bx, H - 1 - by)]) {
    let x = bx, y = by;
    while (y >= half) {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = Math.round(x) + di, j = Math.round(y) + dj;
        if (i >= 0 && j >= half && i < W && j < H && terrain[id(i, j)] !== T_GROUND) {
          terrain[id(i, j)] = T_GROUND; res[id(i, j)] = R_NONE;
        }
      }
      y -= 1;
      x += clamp((W / 2 - x) * 0.25 + (rng() - 0.5) * 1.5, -1, 1);
    }
    mirror();
    shapeExtras(); // ...nor through a rift, a massif or a ridge (which are then linked up again)
  }

  // Crater maps: a sunken crater in the middle of the map, one level below a ring of rim, with the
  // richest fields on its floor. The outline wobbles only with even harmonics, so it stays
  // symmetric under the half-turn.
  const crR = Math.max(5, Math.round(Math.min(W, H) * 0.18));
  const crEdge = (i, j) => {
    const a = datan2(j - ccy, i - ccx), h = np === 2 ? 2 : 3; // harmonics that repeat with the bases
    return crR * (1 + 0.08 * dcos(h * a + seed) + 0.05 * dsin(2 * h * a + seed * 0.7)) - Math.sqrt(dist2(i, j, ccx, ccy));
  };
  const floorLv = 0; // the lowest level, so nothing round it can wear the rim away
  if (SH.crater) {
    for (let t = 0; t < N; t++) {
      const i = t % W, j = (t / W) | 0, e = crEdge(i, j);
      // The crater floor is the only ground on the lowest level: everything else stands higher.
      if (e < 0) { elev[t] = Math.max(elev[t], floorLv + 1); minE[t] = floorLv + 1; continue; }
      terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; ramp[t] = 0;
      elev[t] = e >= 2 ? floorLv : floorLv + 1;
      if (e < 2) minE[t] = floorLv + 1;
    }
    // Fields on the floor, each placed with its mirror image.
    const stamp = (x, y, rad, type, fill) => {
      for (let j = Math.floor(y - rad); j <= Math.ceil(y + rad); j++) for (let i = Math.floor(x - rad); i <= Math.ceil(x + rad); i++) {
        if (i < 0 || j < 0 || i >= W || j >= H || dist2(i, j, x, y) > rad * rad || crEdge(i, j) < 2.5) continue;
        if (rng() >= fill) continue;
        res[id(i, j)] = type;
        if (np === 2) res[mir(id(i, j))] = type;
      }
    };
    stamp(ccx - crR * 0.35, ccy + crR * 0.3, 1.9, R_ORE, 0.8);
    stamp(ccx + crR * 0.35, ccy + crR * 0.25, 1.7, R_CRYSTAL, 0.8);
    stamp(ccx - crR * 0.05, ccy + crR * 0.5, 1.4, R_BOULDER, 0.7);
    stamp(ccx + 0.5, ccy + 0.5, 1.0, R_OIL, 0.9);
    if (cfg.nuke) stamp(ccx + crR * 0.15, ccy + crR * (np === 2 ? 0.1 : 0.3), 0.6, R_URANIUM, 1);
    if (np === 3) symmetrize();
  }
  // Plateau maps: each base stands on a high plateau ringed by cliffs, with a terrace one level
  // down all round it. (Shaped on the bottom half and mirrored.)
  const P = L - 1;
  const plR = 9.5, plEdge = (i, j) => {
    const a = datan2(j - by, i - bx);
    return plR * (1 + 0.1 * dcos(3 * a + seed) + 0.05 * dsin(5 * a + seed * 1.3)) - Math.sqrt(dist2(i, j, bx, by));
  };
  if (SH.plateau) {
    const low = new Int8Array(N).fill(-1), q = [];
    for (let j = half; j < H; j++) for (let i = 0; i < W; i++) {
      if (!canon(i, j)) continue;
      const t = id(i, j), e = plEdge(i, j);
      if (e >= 0) { if (terrain[t] === T_WATER) terrain[t] = T_GROUND; elev[t] = P; low[t] = P; }
      else if (e >= -2) { terrain[t] = T_GROUND; elev[t] = P - 1; low[t] = P - 1; q.push(t); }
      else elev[t] = Math.min(elev[t], P - 1); // the plateaus are the only ground on the top level
    }
    // Below the terrace the ground steps down at most a level a tile, so smoothing the cliffs
    // later can't wear the terraces away however low the land around them is.
    for (let h = 0; h < q.length; h++) {
      const t = q[h];
      orth(t, (u) => {
        if (!canon(u % W, (u / W) | 0) || low[u] >= low[t] - 1) return;
        low[u] = low[t] - 1;
        if (elev[u] < low[u]) elev[u] = low[u];
        if (low[u] > 0) q.push(u);
      });
    }
    for (let t = half * W; t < N; t++) if (low[t] >= 0) { minE[t] = low[t]; if (np === 2) minE[mir(t)] = low[t]; }
    symmetrize();
  }
  // Crossroads: the levels, whatever the Terrain setting (only the hills depend on it). Each mesa's top is CR_TOP, its
  // terrace a level down and the lowland between at 0, with a few low hills a level up out in the lowland (more on
  // rougher terrain, none on Flat), kept off the ways (crLane) and well clear of the mesas and the plaza. crBand: 2 on
  // a mesa's top, 1 on its terrace (the slopes are cut through it in step 6). Player 0's part, each tile with its twins.
  const crBand = new Uint8Array(N);
  if (CM) {
    const thr = [2, 0.7, 0.66, 0.62, 0.6][clamp(cfg.rough ?? DEFAULT_ROUGH, 0, 4)], sHill = seed * 67 + 5;
    const nearLane = (i, j) => { for (let y = j - 1; y <= j + 1; y++) for (let x = i - 1; x <= i + 1; x++) if (x >= 0 && y >= 0 && x < W && y < H && crLane[id(x, y)]) return true; return false; };
    const lay = (t, lv, band) => { for (const u of orbit(t)) { elev[u] = lv; minE[u] = band ? lv : -1; crBand[u] = band; } };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!canon(i, j)) continue;
      const e = CM.e(i, j), band = e >= 0 ? 2 : e >= -2 ? 1 : 0;
      const hill = !band && e < -5.5 && dist2(i, j, ccx, ccy) > 81 && !nearLane(i, j) && fbm(i / 4.5, j / 4.5, sHill, 2) > thr;
      lay(id(i, j), band ? CR_TOP - 2 + band : hill ? 1 : 0, band);
    }
    // Every drop off a top is a single level: lowland right beside one (where the outline wobbles in) joins the terrace.
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const t = id(i, j);
      if (!canon(i, j) || crBand[t]) continue;
      let top = false;
      orth(t, (u) => { if (crBand[u] === 2) top = true; });
      if (top) lay(t, CR_TOP - 1, 1);
    }
  }

  // Three players, the planet in thirds: how far tile (i, j) of player 0's third is from the nearer of its two
  // sides (the lines at 30° and 150° out from the middle).
  const S3 = 0.8660254037844386;
  const sideD = (i, j) => { const dx = i - ccx, dy = j - ccy; return Math.min(Math.abs(0.5 * dx - S3 * dy), Math.abs(0.5 * dx + S3 * dy)); };
  // (Any tile: turned into player 0's third first.)
  const inThird0 = (i, j) => { const k = sector(i, j); return k ? rot(i, j, -k) : [i, j]; };
  // A straight way, three tiles wide, from (x0, y0) toward (x1, y1) as far as `stop` tiles short of it: crags and
  // water on it become open ground (player 0's third only; the turn lays it on the others).
  const clearWay = (x0, y0, x1, y1, stop) => {
    const d = dist(x0, y0, x1, y1);
    for (let s = 0; s <= d - stop; s += 0.5) {
      const x = x0 + ((x1 - x0) * s) / d, y = y0 + ((y1 - y0) * s) / d;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = Math.round(x) + di, j = Math.round(y) + dj, t = id(i, j);
        if (i >= 1 && j >= 1 && i < W - 1 && j < H - 1 && canon(i, j) && terrain[t] !== T_GROUND) { terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; }
      }
    }
  };
  // Nothing grows or lies within `w` tiles of the line from the base to the middle, between r0 and r1 tiles from the
  // middle (player 0's third): where the ramps up or down go, so laying them takes the same from every third.
  const clearRes = (r0, r1, w) => {
    const d = dist(bx, by, ccx, ccy), ux = (ccx - bx) / d, uy = (ccy - by) / d;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const r = dist(i, j, ccx, ccy);
      if (!canon(i, j) || r < r0 || r > r1 || Math.abs((i - bx) * uy - (j - by) * ux) > w) continue;
      res[id(i, j)] = R_NONE; fert[id(i, j)] = 0;
    }
  };
  // The Wheel (three players): a raised hub in the middle (the richest fields, the only ground on the top level),
  // a terrace a level down round it, rock spokes from the hub's cliff out along the lines between the thirds, and a
  // rim road of open ground round the outside where the spokes stop. Everything else is kept below the hub (stepping
  // down at most a level a tile from the terrace, so smoothing can't wear it away). One ramp up to the hub from each
  // third (set in step 6).
  const rHub = Math.max(4.5, discR * 0.24), rRing = rHub + 2.5, rimW = 5;
  if (SH.wheel && np === 3) {
    const top = L - 1, mid = L - 2, sW = seed * 61 + 17, low = new Int8Array(N).fill(-1), q = [];
    clearWay(bx, by, ccx, ccy, rRing - 0.5); // the way from the base to the terrace below the hub
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!canon(i, j)) continue;
      const t = id(i, j), r = dist(i, j, ccx, ccy);
      if (r <= rHub) { terrain[t] = T_GROUND; elev[t] = top; minE[t] = top; continue; }
      if (r < discR - rimW && sideD(i, j) < 1.4 + 0.8 * fbm(i / 3, j / 3, sW, 2)) { terrain[t] = T_ROCK; res[t] = R_NONE; fert[t] = 0; continue; }
      if (r >= discR - rimW && terrain[t] !== T_GROUND) { terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; }
      if (r <= rRing) { terrain[t] = T_GROUND; elev[t] = mid; minE[t] = mid; low[t] = mid; q.push(t); }
      else elev[t] = Math.min(elev[t], mid);
    }
    for (let h = 0; h < q.length; h++) {
      orth(q[h], (u) => {
        if (!canon(u % W, (u / W) | 0) || low[u] >= low[q[h]] - 1) return;
        low[u] = low[q[h]] - 1;
        if (elev[u] < low[u]) elev[u] = low[u];
        minE[u] = Math.max(minE[u], low[u]);
        if (low[u] > 0) q.push(u);
      });
    }
    // The hub's riches (its third of them: the turn lays the rest).
    const cr = makeRng(seed ^ 0x3e1f9b);
    stampRes(cr, ccx - 2.4, ccy + 2.6, 1.3, R_ORE, 0.85);
    stampRes(cr, ccx + 2.4, ccy + 2.6, 1.2, R_CRYSTAL, 0.85);
    if (cfg.nuke) putRes(id(Math.round(ccx + 1), Math.round(ccy + 4)), R_URANIUM);
    clearRes(rHub - 1.5, rRing + 1, 2);
    symmetrize();
  }
  // The Redoubt: the hill: its top the only ground on the top level, flat and open, a terrace a level down
  // round it, and everything else kept below the terrace, stepping down at most a level a tile from it (so smoothing
  // can't wear it away), as round the Wheel's hub. Past the terrace, a broken ring of crags, rough ground with a gap in
  // front of each ramp and on the way in from each edge site (a lane cleared from it to the terrace). The hill's own
  // fields go down once the map is done (see the end). Player 0's part, turned onto the rest.
  if (fort) {
    const top = L - 1, mid = L - 2, low = new Int8Array(N).fill(-1), q = [], sF = seed * 71 + 13;
    const lanes = [...fortA, Math.PI / 2]; // (the ramps', and the way in from the edge site's)
    const inLane = (i, j, w) => lanes.some((a) => { const dx = i - ccx, dy = j - ccy; return dx * dcos(a) + dy * dsin(a) > 0 && Math.abs(-dx * dsin(a) + dy * dcos(a)) < w; });
    const setMin = (t, lv) => { minE[t] = lv; if (np === 2) minE[mir(t)] = lv; };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!canon(i, j)) continue;
      const t = id(i, j), e = fortEdge(i, j);
      if (e >= -FORT_T) {
        terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0;
        if (e >= 0) { elev[t] = top; setMin(t, top); } else { elev[t] = mid; setMin(t, mid); low[t] = mid; q.push(t); }
        continue;
      }
      elev[t] = Math.min(elev[t], mid);
      if (e < -FORT_T - 1 && e >= -FORT_T - 3.2 && !inLane(i, j, 3.5) && fbm(i / 3, j / 3, sF, 2) > 0.38) { terrain[t] = T_ROCK; res[t] = R_NONE; fert[t] = 0; }
    }
    for (let h = 0; h < q.length; h++) {
      orth(q[h], (u) => {
        if (!canon(u % W, (u / W) | 0) || low[u] >= low[q[h]] - 1) return;
        low[u] = low[q[h]] - 1;
        if (elev[u] < low[u]) elev[u] = low[u];
        if (low[u] > 0) q.push(u);
      });
    }
    for (let t = 0; t < N; t++) if (low[t] >= 0 && minE[t] < low[t]) setMin(t, low[t]);
    clearWay(bx, by, ccx, ccy, fortR + FORT_T);
    symmetrize();
  }
  // High Relay: the planet kept at or below the peak's foot level, and the peak's ground and its skirt round it all at
  // that level for now (summitShape lays the peak over it once the levels are done). Player 0's part, turned onto the rest.
  if (summit) {
    const foot = L - 1 - PEAK.climbs;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!canon(i, j)) continue;
      const t = id(i, j);
      if (minE[t] > foot) minE[t] = foot;
      if (dist(i, j, ccx, ccy) < pkD + PK_SKIRT) { terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; elev[t] = foot; minE[t] = foot; }
      else elev[t] = Math.min(elev[t], foot);
    }
    symmetrize();
  }
  // Three Mesas (three players): each colony on a tall mesa (level 3) that fills most of its third, with terraces a
  // level and two levels down round its edge and the canyon floor (level 0) below: a basin in the middle, holding the
  // riches, and a narrow canyon along each line between the thirds, where the mesas come within a Viaduct's span
  // of each other. One way down off each mesa, toward the basin (set in step 6).
  const MESA = 3, mesaGap = 4.5, rBasin = discR * 0.45;
  const mesaE = (i, j) => { const [x, y] = inThird0(i, j); return Math.min(sideD(x, y) - mesaGap, dist(x, y, ccx, ccy) - rBasin); };
  if (SH.mesas && np === 3) {
    clearWay(bx, by, ccx, ccy, rBasin - 5); // the way down to the basin
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!canon(i, j)) continue;
      const t = id(i, j), e = mesaE(i, j), lv = e >= 0 ? MESA : e >= -2 ? MESA - 1 : e >= -3.5 ? MESA - 2 : 0;
      elev[t] = lv; minE[t] = lv;
    }
    const cr = makeRng(seed ^ 0x5a3e17), rIn = rBasin - 4.5;
    stampRes(cr, ccx - rIn * 0.42, ccy + rIn * 0.38, 1.7, R_ORE, 0.85);
    stampRes(cr, ccx + rIn * 0.42, ccy + rIn * 0.38, 1.5, R_CRYSTAL, 0.85);
    stampRes(cr, ccx + rIn * 0.62, ccy + rIn * 0.05, 1.4, R_BOULDER, 0.8);
    stampRes(cr, ccx - rIn * 0.62, ccy + rIn * 0.05, 1.8, F_FERTILE, 0.8);
    if (cfg.nuke) putRes(id(Math.round(ccx), Math.round(ccy + rIn * 0.5)), R_URANIUM);
    clearRes(rBasin - 5, rBasin + 1.5, 2.5);
    symmetrize();
  }
  // Twin Valleys (four players): a mountain spine down the middle of the planet splits it into a west valley (the
  // colonies in the bottom-left and top-left corners) and an east one, crossed only by two passes, a south one and its
  // twin in the north, with rich fields at both ends of each. Laid after the quarters are turned (it is only
  // symmetric under the half turn), with the ways from each base to the passes, and up its valley, kept open.
  if (SH.twin && quad) {
    const sT = seed * 59 + 31, pass = Math.round(hw * 0.45), spine = new Uint8Array(N);
    const th = (j) => 2 + (fbm(3.5, Math.min(j, H - 1 - j) / 3, sT, 2) > 0.55 ? 1 : 0); // half its width (the same at the twin row)
    const inPass = (j) => Math.abs(j - (hw + pass)) <= 1 || Math.abs(j - (hw - 1 - pass)) <= 1;
    for (let j = 0; j < H; j++) for (let i = hw - th(j); i <= hw - 1 + th(j); i++) {
      const t = id(i, j);
      if (inPass(j)) { terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; continue; }
      terrain[t] = T_ROCK; res[t] = R_NONE; fert[t] = 0; spine[t] = 1;
    }
    // The cheapest way by land from tile s to tile g (never through the spine), opened up where it isn't ground,
    // with its twin.
    const carve = (s, g) => {
      const cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), heap = new MinHeap();
      cost[s] = 0; heap.push(s, 0);
      while (heap.size) {
        const t = heap.pop();
        if (t === g) break;
        orth(t, (u) => { if (spine[u]) return; const c = cost[t] + (terrain[u] === T_GROUND ? 1 : 25); if (c < cost[u]) { cost[u] = c; from[u] = t; heap.push(u, c); } });
      }
      if (from[g] < 0) return;
      for (let t = g; t >= 0; t = from[t]) {
        for (const u of [t, mir(t)]) if (terrain[u] !== T_GROUND) { terrain[u] = T_GROUND; res[u] = R_NONE; fert[u] = 0; }
        if (t === s) break;
      }
    };
    // (To the passes' own west ends, so the twins reach their east ends.)
    const sw = id(hw - th(hw + pass), hw + pass), nw = id(hw - th(hw - 1 - pass), hw - 1 - pass), tl = bases[1];
    carve(id(bx, by), sw); carve(id(tl.x, tl.y), nw); carve(id(bx, by), id(tl.x, tl.y));
    // Rich fields at the west end of each pass (and, by the half turn, the east end of the other).
    const cr = makeRng(seed ^ 0x2b7d41);
    const stamp = (x, y, rad, type, fill) => {
      for (let j = Math.floor(y - rad); j <= Math.ceil(y + rad); j++) for (let i = Math.floor(x - rad); i <= Math.ceil(x + rad); i++) {
        const t = id(i, j);
        if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || dist2(i, j, x, y) > rad * rad || cr() >= fill) continue;
        for (const u of [t, mir(t)]) if (terrain[u] === T_GROUND && !spine[u]) { res[u] = type; fert[u] = 0; }
      }
    };
    for (const pj of [hw + pass, hw - 1 - pass]) {
      const x = hw - th(pj) - 3.5, up = pj < hw ? -1 : 1;
      stamp(x - 1, pj + up * 3, 1.4, R_ORE, 0.85);
      stamp(x - 1, pj - up * 3, 1.3, R_CRYSTAL, 0.85);
      stamp(x - 4, pj, 1.0, R_OIL, 0.9);
    }
  }

  // Long haul 1 vs 2: the far end is split in two, a colony on each side of it: the left half of the far end takes the
  // ground round the far landing site shifted left, the right half takes it shifted right, so each rival has the far
  // colony's whole landing zone, starter fields and fields beyond. Below that the shift tapers off, row by row, to none
  // (the map's width and the near end as in 1 vs 1). On a planet too narrow for the two side by side (under 26
  // tiles apart, or a fifth of the planet's length), the right-hand one lands further down the map, that far from the
  // other. The levels and ramps are laid after this, the land joined up first if the seam cut a colony off.
  if (v12) {
    const fx = W - 1 - bx, fy = H - 1 - by, lx = Math.round(W * 0.25), rx = W - 1 - lx, gap = rx - lx;
    const apart = Math.min(26, H * 0.2), dy = gap >= apart ? 0 : Math.round(Math.sqrt(apart * apart - gap * gap));
    const y0 = fy + dy + 14, y1 = y0 + 16, mid = Math.ceil(W / 2);
    const arrs = [terrain, res, elev, fert, minE, ramp, fordA], snap = arrs.map((a) => a.slice());
    for (let j = 0; j < y1; j++) {
      const f = j <= y0 ? 1 : (y1 - j) / (y1 - y0);
      for (let i = 0; i < W; i++) {
        const right = i >= mid, si = clamp(right ? i - Math.round((rx - fx) * f) : i + Math.round((fx - lx) * f), 0, W - 1);
        const sj = clamp(right ? j - Math.round(dy * f) : j, 0, H - 1), s0 = id(si, sj), t = id(i, j);
        for (let k = 0; k < arrs.length; k++) arrs[k][t] = snap[k][s0];
      }
    }
    bases[1] = { x: lx, y: fy }; bases.push({ x: rx, y: fy + dy });
    sheared = true;
    if (!SH.islands) for (const b of bases.slice(1)) {
      if (reachable(false)[id(b.x, b.y)]) continue;
      const seen = reachable(false);
      for (let j = b.y; j < H && !seen[id(b.x, j)]; j++) for (let i = b.x - 1; i <= b.x + 1; i++) if (terrain[id(i, j)] !== T_GROUND) { terrain[id(i, j)] = T_GROUND; res[id(i, j)] = R_NONE; }
    }
  }

  // The Vale: by the ways to the gates the ground steps at most a level a tile, so smoothing never wears them away.
  if (vale) {
    const q = [];
    for (let t = half * W; t < N; t++) if (valeAt(t % W, (t / W) | 0) === VZ_HOME && vale.free[t - half * W] === 0) { for (const u of orbit(t)) { elev[u] = baseLevel; minE[u] = baseLevel; } }
    for (let t = half * W; t < N; t++) if (minE[t] >= 0 && valeAt(t % W, (t / W) | 0) !== VZ_VALE) q.push(t);
    for (let h = 0; h < q.length; h++) orth(q[h], (u) => {
      if (u < half * W || valeAt(u % W, (u / W) | 0) !== VZ_HOME || minE[u] >= minE[q[h]] - 1) return;
      for (const w of orbit(u)) { minE[w] = minE[q[h]] - 1; elev[w] = Math.max(elev[w], minE[w]); }
      if (minE[u] > 0) q.push(u);
    });
  }
  // 6) Shape the levels into clean terraces, then connect them with ramps.
  if (L > 1 && !SH.grandCanyon) {
    const levelComponents = () => {
      const comp = new Int32Array(N).fill(-1), sizes = [];
      for (let t = 0; t < N; t++) {
        if (!ground(t) || comp[t] >= 0) continue;
        const c = sizes.length, q = [t];
        comp[t] = c;
        let n = 0;
        while (q.length) {
          const a = q.pop();
          n++;
          orth(a, (b) => { if (comp[b] < 0 && ground(b) && elev[b] === elev[a]) { comp[b] = c; q.push(b); } });
        }
        sizes.push(n);
      }
      return { comp, sizes };
    };
    // Absorb tiny specks of one level into their surroundings (decide for all, then apply,
    // so the result stays symmetric).
    for (let pass = 0; pass < 2; pass++) {
      const { comp, sizes } = levelComponents();
      const hist = new Map();
      for (let t = 0; t < N; t++) {
        if (!ground(t) || sizes[comp[t]] >= (NK ? 26 : 10)) continue; // (The Narrows: bigger patches too, so the land in front of the neck reads at a glance)
        const hc = hist.get(comp[t]) || {};
        orth(t, (u) => { if (ground(u) && elev[u] !== elev[t]) hc[elev[u]] = (hc[elev[u]] || 0) + 1; });
        hist.set(comp[t], hc);
      }
      const target = new Map();
      for (const [c, hc] of hist) {
        let best = -1, bn = 0;
        for (const k in hc) if (hc[k] > bn || (hc[k] === bn && +k < best)) { bn = hc[k]; best = +k; }
        if (best >= 0) target.set(c, best);
      }
      for (let t = 0; t < N; t++) if (ground(t) && target.has(comp[t])) elev[t] = Math.max(target.get(comp[t]), minE[t]);
    }
    // Neighbouring tiles differ by at most one level, so every cliff is climbable with a ramp.
    const smooth = () => {
      for (let changed = true; changed;) {
        changed = false;
        for (let t = 0; t < N; t++) {
          if (!ground(t)) continue;
          let m = elev[t];
          orth(t, (u) => { if (ground(u) && elev[u] + 1 < m) m = elev[u] + 1; });
          if (m < elev[t]) { elev[t] = m; changed = true; }
        }
      }
    };
    smooth();
    // Three players: the specks and slopes above came out a little differently in each third (a patch just under the
    // size limit in one, just over it in another), so player 0's third is turned onto the others again.
    if (np === 3) { symmetrize(); smooth(); }
    // Ramps: first the fewest needed to connect every level-area (narrow passes), then a few
    // extras along long cliffs. Each ramp is placed together with its mirror image.
    const { comp } = levelComponents();
    const parent = [];
    for (let c = 0; c < N; c++) parent.push(c);
    const find = (c) => { while (parent[c] !== c) { parent[c] = parent[parent[c]]; c = parent[c]; } return c; };
    const cands = [];
    for (let t = 0; t < N; t++) {
      if (!ground(t)) continue;
      orth(t, (u) => {
        if (!ground(u) || elev[u] !== elev[t] + 1) return;
        // (The key is the same for a tile pair and its twins, so they sort together.)
        const ot = orbit(t), k = ot.indexOf(Math.min(...ot)), ct = ot[k], cu = orbit(u)[k];
        cands.push({ t, u, key: hash2(ct, cu - ct + 3 * W, seed) });
      });
    }
    cands.sort((a, b) => a.key - b.key || a.t - b.t);
    const addRamp = (t, u) => {
      const ou = orbit(u);
      for (const [n, a] of orbit(t).entries()) {
        const b = ou[n];
        ramp[a] = 1;
        res[a] = R_NONE;
        parent[find(comp[a])] = find(comp[b]);
      }
      // Sometimes make the pass two tiles wide.
      if (hash2(t, u, seed + 99) < 0.4) {
        const p = Math.abs(u - t) === 1 ? W : 1;
        for (const d of [p, -p]) {
          const t2 = t + d, u2 = u + d;
          if (t2 < 0 || u2 < 0 || t2 >= N || u2 >= N || Math.abs((t2 % W) - (t % W)) > 1) continue;
          if (ground(t2) && ground(u2) && !ramp[t2] && elev[t2] === elev[t] && elev[u2] === elev[t] + 1) {
            for (const v of orbit(t2)) { ramp[v] = 1; res[v] = R_NONE; }
            break;
          }
        }
      }
    };
    for (const c of cands) if (find(comp[c.t]) !== find(comp[c.u])) addRamp(c.t, c.u);
    const nearRamp = (t, r) => {
      const i = t % W, j = (t / W) | 0;
      for (let y = Math.max(0, j - r); y <= Math.min(H - 1, j + r); y++) {
        for (let x = Math.max(0, i - r); x <= Math.min(W - 1, i + r); x++) if (ramp[id(x, y)]) return true;
      }
      return false;
    };
    for (const c of cands) {
      if (hash2(c.t, c.u, seed + 7) < TPR.extra && !nearRamp(c.t, TPR.gap) && !nearRamp(c.u, TPR.gap)) addRamp(c.t, c.u);
    }
    // Crater and Plateau maps: replace the ramps that happened to land on the crater's or the
    // plateaus' cliffs with set ones: one into the crater on each side (facing each base) and two
    // down off each plateau (one toward the middle, one to the side). Each is two tiles wide.
    // (The Wheel, Three Mesas and Crossroads lay their own too.)
    if (SH.crater || SH.plateau || SH.wheel || SH.mesas || SH.cross || fort) {
      const keep = ramp.slice();
      const set = (t) => { ramp[t] = 1; res[t] = R_NONE; if (np === 2) { ramp[mir(t)] = 1; res[mir(t)] = R_NONE; } };
      // The lower tile of a cliff step on ray (x0,y0) → angle a, from `inside` to outside.
      const rayRamp = (x0, y0, a, inside) => {
        let prev = -1;
        for (let k = 0; k < 30; k++) {
          const i = Math.round(x0 + dcos(a) * k), j = Math.round(y0 + dsin(a) * k);
          if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) return false;
          let t = id(i, j);
          if (prev >= 0 && !inside(i, j)) {
            // The ray can leave past a corner of the cliff (a diagonal step): a slope there would climb nothing, so the
            // step is taken in two, through whichever of the two tiles between has the cliff on one side.
            if (Math.abs(t - prev) !== 1 && Math.abs(t - prev) !== W) {
              let ok = false;
              for (const m of [id(i, (prev / W) | 0), id(prev % W, j)]) {
                const [p, q] = inside(m % W, (m / W) | 0) ? [m, t] : [prev, m];
                if (!ground(p) || !ground(q) || Math.abs(elev[p] - elev[q]) !== 1) continue;
                prev = p; t = q; ok = true;
                break;
              }
              if (!ok) return false;
            }
            const lo = elev[t] < elev[prev] ? t : prev, hi = lo === t ? prev : t;
            if (!ground(lo) || !ground(hi) || Math.abs(elev[t] - elev[prev]) !== 1) return false;
            set(lo);
            // A second lane beside it.
            const side = Math.abs(hi - lo) === 1 ? W : 1;
            for (const d of [side, -side]) if (ground(lo + d) && ground(hi + d) && elev[lo + d] === elev[lo] && elev[hi + d] === elev[hi]) { set(lo + d); break; }
            return true;
          }
          prev = t;
        }
        return false;
      };
      // A crag in the way: try a little to either side.
      const tryRamp = (x0, y0, a, inside) => { for (const d of [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5]) if (rayRamp(x0, y0, a + d, inside)) return true; return false; };
      if (SH.wheel) {
        // Clear the ramps on the hub's cliff, then lay one up to it from each third (from the hub out toward its base).
        const hub = (i, j) => dist2(i, j, ccx, ccy) <= rHub * rHub;
        for (let t = 0; t < N; t++) {
          if (!ramp[t]) continue;
          let edge = false;
          orth(t, (u) => { if (hub(u % W, (u / W) | 0) && elev[u] === elev[t] + 1) edge = true; });
          if (edge) ramp[t] = 0;
        }
        for (const b of bases) tryRamp(ccx, ccy, datan2(b.y - ccy, b.x - ccx), hub);
      } else if (fort) {
        fortRamps();
      } else if (SH.mesas) {
        // The canyon floor is all one level, so every cliff is a mesa's: clear them all and lay one way down off
        // each mesa, a ramp at each step from its base straight toward the basin (two tiles wide where it can).
        ramp.fill(0);
        for (const b of bases) {
          let a = id(b.x, b.y), x = b.x, y = b.y;
          const d = dist(b.x, b.y, ccx, ccy), ux = (ccx - b.x) / d, uy = (ccy - b.y) / d, sx = Math.sign(ux), sy = Math.sign(uy);
          const off = (px, py) => Math.abs((px - b.x) * uy - (py - b.y) * ux); // how far (px, py) is off the straight line
          for (let n = 0; n < 4 * d && elev[a] > 0; n++) {
            // A step along the way, across or down, whichever keeps nearer the straight line.
            if (sx && (!sy || off(x + sx, y) < off(x, y + sy))) x += sx; else y += sy;
            const t = id(x, y);
            if (!ground(t) || elev[t] > elev[a] || elev[t] < elev[a] - 1) break;
            if (elev[t] === elev[a] - 1) {
              ramp[t] = 1; res[t] = R_NONE;
              // A second lane: a tile beside it on the same level, under the same step (straight across first).
              const side = Math.abs(t - a) === 1 ? W : 1, up = (v) => { let ok = false; orth(v, (w) => { if (ground(w) && elev[w] === elev[t] + 1) ok = true; }); return ok; };
              for (const v of [t + side, t - side, t + (t - a), t - (t - a)]) if (v >= 0 && v < N && v !== a && ground(v) && !ramp[v] && elev[v] === elev[t] && Math.abs((v % W) - (t % W)) <= 1 && up(v)) { ramp[v] = 1; res[v] = R_NONE; break; }
            }
            a = t;
          }
        }
      } else if (SH.cross) {
        // Crossroads: clear every ramp on a mesa's cliffs (on its terrace, or at the terrace's foot), then cut its three
        // slopes (see CM), each three lanes wide with a ramp at both steps, on player 0's part with their twins.
        for (let t = 0; t < N; t++) {
          if (!ramp[t]) continue;
          let cliff = crBand[t] === 1;
          if (!crBand[t]) orth(t, (u) => { if (crBand[u] === 1) cliff = true; });
          if (cliff) ramp[t] = 0;
        }
        const setR = (t) => { for (const u of orbit(t)) { ramp[u] = 1; res[u] = R_NONE; } };
        // A lane straight down off a face, from (i, j) on the top: a ramp at the foot of each step, down to the lowland.
        const lane = (i, j, di, dj) => {
          for (let n = 0, a = id(i, j); n < 14; n++) {
            i += di; j += dj;
            if (i < 0 || j < 0 || i >= W || j >= H) return;
            const t = id(i, j);
            if (!ground(a) || !ground(t) || elev[t] > elev[a]) return;
            if (elev[t] === elev[a] - 1) setR(t);
            if (!crBand[t] && elev[t] === 0) return;
            a = t;
          }
        };
        // Is tile t at the foot of a step up onto a tile at level lv (of the mesa: its top, or its terrace)?
        const under = (t, lv) => { let up = false; orth(t, (u) => { if (ground(u) && elev[u] === lv && crBand[u]) up = true; }); return up; };
        for (const m of CM.ms) {
          for (let k = -1; k <= 1; k++) lane(m.xc - m.ex * 3, m.row + k, m.ex, 0);
          for (let k = -1; k <= 1; k++) lane(m.col + k, m.yc + 3, 0, -1);
          // Off the rounded corner, toward the plaza: at each step down the cliff, the tiles at its foot within a
          // lane-and-a-half of the line from the corner's centre out (the three nearest, where the cliff runs so that
          // fewer are).
          const r = m.rc + 6, steps = [[], []];
          for (let j = Math.floor(m.oy - r); j <= Math.ceil(m.oy + r); j++) for (let i = Math.floor(m.ox - r); i <= Math.ceil(m.ox + r); i++) {
            if (i < 0 || j < 0 || i >= W || j >= H || !canon(i, j)) continue;
            const t = id(i, j), s = (i - m.ox) * m.dx + (j - m.oy) * m.dy, p = Math.abs((j - m.oy) * m.dx - (i - m.ox) * m.dy);
            if (p > 2.6 || s < m.rc - 4 || !ground(t)) continue;
            if (crBand[t] === 1 && elev[t] === CR_TOP - 1 && under(t, CR_TOP)) steps[0].push({ t, p });
            else if (!crBand[t] && elev[t] === CR_TOP - 2 && under(t, CR_TOP - 1)) steps[1].push({ t, p });
          }
          for (const st of steps) st.sort((a, b) => a.p - b.p || a.t - b.t).forEach((c, k) => { if (c.p <= 1.3 || k < 3) setR(c.t); });
        }
      } else if (SH.crater) {
        // Clear every ramp onto the floor (on the floor, or on the rim right beside it).
        for (let t = 0; t < N; t++) {
          if (!ramp[t]) continue;
          let onto = crEdge(t % W, (t / W) | 0) >= 2;
          orth(t, (u) => { if (crEdge(u % W, (u / W) | 0) >= 2 && elev[u] + 1 === elev[t]) onto = true; });
          if (onto) ramp[t] = 0;
        }
        // From the floor's centre out toward player 0's base (and its mirror toward player 1's).
        if (np === 2) tryRamp(ccx, ccy, datan2(by - ccy, bx - ccx), (i, j) => crEdge(i, j) >= 2);
        else for (const b of bases) tryRamp(ccx, ccy, datan2(b.y - ccy, b.x - ccx), (i, j) => crEdge(i, j) >= 2);
      } else if (np === 3) {
        // Three plateaus: the same, round each base.
        const plAll = (i, j) => { let e = -99; for (let k = 0; k < 3; k++) { const [x, y] = rot(i, j, -k); e = Math.max(e, plEdge(x, y)); } return e; };
        for (let t = 0; t < N; t++) {
          if (!ramp[t]) continue;
          const e = plAll(t % W, (t / W) | 0);
          if (e >= 0 || e < -1.5) continue;
          let edge = false;
          orth(t, (u) => { if (plAll(u % W, (u / W) | 0) >= 0 && elev[u] === elev[t] + 1) edge = true; });
          if (edge) ramp[t] = 0;
        }
        const side = hash2(seed, 5, 77) < 0.5 ? -1 : 1;
        bases.forEach((b, k) => {
          tryRamp(b.x, b.y, -Math.PI / 2 + side * 0.35 + k * SEC, (i, j) => plAll(i, j) >= 0);
          tryRamp(b.x, b.y, -Math.PI / 2 - side * 1.25 + k * SEC, (i, j) => plAll(i, j) >= 0);
        });
      } else {
        // Clear the ramps on the plateau's cliff (their lower tile is on the terrace below it).
        for (let t = 0; t < N; t++) {
          const i = t % W, j = (t / W) | 0;
          if (!ramp[t] || j < half || plEdge(i, j) >= 0 || plEdge(i, j) < -1.5) continue;
          let edge = false;
          orth(t, (u) => { if (plEdge(u % W, (u / W) | 0) >= 0 && elev[u] === elev[t] + 1) edge = true; });
          if (edge) { ramp[t] = 0; ramp[mir(t)] = 0; }
        }
        const side = hash2(seed, 5, 77) < 0.5 ? -1 : 1;
        tryRamp(bx, by, -Math.PI / 2 + side * 0.35, (i, j) => plEdge(i, j) >= 0);
        tryRamp(bx, by, -Math.PI / 2 - side * 1.25, (i, j) => plEdge(i, j) >= 0);
      }
      if (!joinedAll(true)) ramp.set(keep);
    }
    // Three players: the ramps the same in every third. Those in player 0's third are turned onto the other two
    // (each onto the nearest tile at the foot of the same step) and the others dropped; then any ground that loses its
    // way up or down gets one back, the same in every third. (Laid one by one above, each third came out with its own
    // ramps: one colony could have half as many ways up as another.)
    if (np === 3) {
      const before = reachable(true), keep3 = ramp.slice();
      const foot = (q, lv) => { let up = false; orth(q, (u) => { if (ground(u) && elev[u] === lv + 1) up = true; }); return up; };
      const turned = (t, k) => {
        const i = t % W, j = (t / W) | 0, [x, y] = rot(i, j, k);
        let best = -1, bd = 7; // (within two tiles or so: the turned ground can sit a tile off)
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
          const u = Math.round(x) + di, v = Math.round(y) + dj;
          if (u < 0 || v < 0 || u >= W || v >= H) continue;
          const q = id(u, v), d = dist2(u, v, x, y);
          if (ground(q) && elev[q] === elev[t] && foot(q, elev[t]) && d < bd) { bd = d; best = q; }
        }
        return best;
      };
      const in0 = (t) => sector(t % W, (t / W) | 0) === 0;
      const place3 = (t) => { for (const q of [t, turned(t, 1), turned(t, 2)]) if (q >= 0) { ramp[q] = 1; res[q] = R_NONE; } };
      for (let t = 0; t < N; t++) if (!in0(t)) ramp[t] = 0;
      for (let t = 0; t < N; t++) if (keep3[t] && in0(t)) place3(t);
      let after = reachable(true);
      for (let pass = 0; pass < 6; pass++) {
        let fixed = false;
        for (let t = 0; t < N && !fixed; t++) {
          if (!ground(t)) continue;
          orth(t, (u) => {
            if (fixed || !ground(u) || elev[u] !== elev[t] + 1 || after[t] === after[u] || !(before[t] && before[u])) return;
            // (t, at the foot of the step, turned into player 0's third: a ramp there and its two twins)
            const k = sector(t % W, (t / W) | 0), t0 = k ? turned(t, 3 - k) : t;
            if (t0 >= 0 && !ramp[t0]) { place3(t0); fixed = true; }
          });
        }
        if (!fixed) break;
        after = reachable(true);
      }
      // Still cut off somewhere (the thirds' ground differs by a tile here and there): the old ramp that joins it back,
      // one at a time; failing that, the ramps as they were.
      for (let pass = 0; pass < 12; pass++) {
        let fixed = false;
        for (let t = 0; t < N && !fixed; t++) {
          if (!keep3[t] || ramp[t]) continue;
          orth(t, (u) => { if (!fixed && ground(u) && Math.abs(elev[u] - elev[t]) === 1 && after[t] !== after[u] && before[t] && before[u]) { ramp[t] = 1; fixed = true; } });
        }
        if (!fixed) break;
        after = reachable(true);
      }
      for (let t = 0; t < N; t++) if (before[t] && !after[t]) { ramp.set(keep3); break; }
    }
    // (The Redoubt for four: the turn above lays the hill's ramps from player 0's third onto ground that is a tile or so off;
    // laid again here, each the same two lanes up the cliff.)
    if (fort && np === 3) fortRamps();
    // Safety net: if the bases still can't reach each other, flatten the map (Islands are joined
    // by bridges, not land).
    if (!SH.islands && !joinedAll(true)) { elev.fill(baseLevel); ramp.fill(0); }
  } else if (!SH.grandCanyon) {
    elev.fill(0);
  }
  // High Relay (SHAPE_PRESETS summit): the peak, laid over the finished levels. Each tile out to pkD is the top (within
  // pkR of the middle), rock, or, in a road's window (out from the top toward its colony, within pkP of its middle line),
  // the ledge its distance out along the road puts it on: the top's own level out to pkR, a level lower every
  // PEAK.ledge tiles, and past pkM the apron at its foot, the skirt's level. Each climb is one ramp tile, at the end of
  // its ledge, alternating ends: up from the apron at one end, up off that ledge at the other, and so on, so a road is
  // a switchback, a lane wide on its ramps and two on its ledges. Two or four colonies: player 0's road laid and turned
  // onto the others, tile for tile; three: each laid by the same rule, and evened out after (the turn is rounded).
  // Then the rich fields on the slopes: an Ore and a Crystal field on the skirt midway between each two roads.
  // Returns the peak (x, y: the Uplink's tile; r, rm, rd: pkR, pkM, pkD; top: its level; roads: each road's ramp tiles, foot first).
  const summitShape = () => {
    const top = L - 1, K = PEAK.climbs, Rm = pkM, cr = makeRng((seed ^ 0x51a7c3) >>> 0);
    const routes = np === 3 ? [0, 1, 2] : [0];
    const fr = pkA.map((a) => ({ ux: dcos(a), uy: dsin(a) }));
    const frame = (k, i, j) => { const dx = i - ccx, dy = j - ccy, f = fr[k]; return { s: dx * f.ux + dy * f.uy, p: dy * f.ux - dx * f.uy }; };
    const band = (s) => (s < pkR ? 0 : s < Rm ? 1 + Math.floor((s - pkR) / PEAK.ledge) : K); // (0 the top, 1 .. K - 1 the ledges, K the apron)
    // (-1: left as it is; -2: rock; else the band.)
    const what = (i, j) => {
      const r = dist(i, j, ccx, ccy);
      if (r < pkR) return 0;
      for (const k of routes) { const { s, p } = frame(k, i, j); if (s > 0 && Math.abs(p) <= pkP) return r < pkD ? band(s) : -1; }
      return r < pkD ? -2 : -1;
    };
    const twins = (t) => (np === 3 ? [t] : orbit(t));
    const x0 = Math.max(0, Math.floor(ccx - pkD - 1)), x1 = Math.min(W - 1, Math.ceil(ccx + pkD + 1));
    const y0 = Math.max(0, Math.floor(ccy - pkD - 1)), y1 = Math.min(H - 1, Math.ceil(ccy + pkD + 1));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      if (np !== 3 && !canon(i, j)) continue;
      const b = what(i, j);
      if (b === -1) continue;
      const r = dist(i, j, ccx, ccy);
      for (const u of twins(id(i, j))) {
        ramp[u] = 0; res[u] = R_NONE; fert[u] = 0; minE[u] = -1;
        if (b === -2) { terrain[u] = T_ROCK; elev[u] = top - clamp(Math.floor((r - pkR) / PEAK.ledge), 0, K - 1); }
        else { terrain[u] = T_GROUND; elev[u] = top - b; }
      }
    }
    // The ramps: for each climb, from band b up to b - 1, the tile of band b at the end of its row nearest the peak
    // (side +1 or -1 of the middle line) with the next ledge up (or the top) beside it (`spots`: the candidates, best first).
    const spots = (k, b) => {
      const side = (K - b) % 2 ? -1 : 1, inner = b === K ? Rm : pkR + (b - 1) * PEAK.ledge, c = [];
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const t = id(i, j), { s, p } = frame(k, i, j);
        if (!ground(t) || s <= 0 || Math.abs(p) > pkP || s < inner || s >= inner + 1 || elev[t] !== top - b) continue;
        let up = false;
        orth(t, (u) => { if (ground(u) && elev[u] === elev[t] + 1) up = true; });
        if (up) c.push({ t, sc: side * p * 10 - s });
      }
      return c.sort((a, z) => z.sc - a.sc || a.t - z.t).map((x) => x.t);
    };
    const roads = [];
    for (const k of routes) {
      const road = [];
      for (let b = K; b >= 1; b--) {
        const best = spots(k, b)[0];
        if (best === undefined) continue;
        road.push(best);
        for (const u of twins(best)) { ramp[u] = 1; res[u] = R_NONE; }
      }
      roads.push(road);
    }
    // (Three colonies: the turn is rounded, so the roads come out a step or two apart. Each longer one's last ramp, up
    // onto the top, moves along its ledge toward where the ledge is come onto, until the road is as short as the shortest.)
    if (np === 3) {
      const climb = (from) => {
        const d = new Map([[from, 0]]), q = [from];
        for (let h = 0; h < q.length; h++) {
          const t = q[h];
          if (elev[t] === top) return d.get(t);
          orth(t, (u) => {
            if (d.has(u) || !ground(u) || dist(u % W, (u / W) | 0, ccx, ccy) >= pkD + 1) return;
            const e = elev[u] - elev[t];
            if (e === 0 || (Math.abs(e) === 1 && (ramp[t] || ramp[u]))) { d.set(u, d.get(t) + 1); q.push(u); }
          });
        }
        return Infinity;
      };
      const len = roads.map((r) => (r.length === K ? climb(r[0]) : Infinity)), want = Math.min(...len);
      roads.forEach((r, k) => {
        if (r.length !== K || len[k] <= want) return;
        let best = r[K - 1], bd = len[k] - want;
        ramp[best] = 0;
        for (const t of spots(k, 1)) {
          ramp[t] = 1;
          const d = Math.abs(climb(r[0]) - want);
          ramp[t] = 0;
          if (d < bd) { bd = d; best = t; }
          if (!d) break;
        }
        ramp[best] = 1; r[K - 1] = best;
      });
    }
    // (Two or four colonies: the other roads are player 0's turned.)
    if (np !== 3) for (let n = 1; n < pkA.length; n++) roads.push(roads[0].map((t) => orbit(t)[n]));
    // The slope fields: midway between road 0 and the next one round, an Ore field and a Crystal field side by side on
    // the skirt (the next colony's way round the peak a Crystal field first, so every colony has one of each nearer it
    // than the other), turned onto every other gap between roads (with three, each laid by the same rule).
    const gap = pkA[0] + Math.PI / pkA.length, rr = pkD + 2, dA = 2.6 / rr, rich = new Uint8Array(N);
    const lay = [];
    for (const [type, da, rad] of [[R_ORE, -dA, 1.8], [R_CRYSTAL, dA, 1.7]]) {
      const cx = ccx + dcos(gap + da) * rr, cy = ccy + dsin(gap + da) * rr;
      for (let j = Math.floor(cy - rad); j <= Math.ceil(cy + rad); j++) for (let i = Math.floor(cx - rad); i <= Math.ceil(cx + rad); i++) {
        if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || dist2(i, j, cx, cy) > rad * rad || cr() >= 0.88) continue;
        lay.push([i, j, type]);
      }
    }
    const turns = np === 3 ? [0, 1, 2] : [0];
    for (const [i, j, type] of lay) for (const k of turns) {
      const [x, y] = k ? rot(i, j, k).map(Math.round) : [i, j];
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      for (const u of np === 3 ? [id(x, y)] : orbit(id(x, y))) {
        if (!ground(u) || ramp[u] || dist(u % W, (u / W) | 0, ccx, ccy) < pkD) continue;
        res[u] = type; fert[u] = 0; rich[u] = 1;
      }
    }
    return { x: Math.round(ccx), y: Math.round(ccy), r: pkR, rm: Rm, rd: Math.round(pkD * 100) / 100, top, roads, rich };
  };
  const peak = summit ? summitShape() : null;
  // The Spine (SHAPE_PRESETS spine): a range of solid rock across the middle of the planet, too steep to climb anywhere,
  // with three ways through. Laid over the finished levels on player 0's (bottom) half, each tile with its twin turned
  // half round. The half turn pairs a crossing on the west with one on the east, so the two flank crossings are one
  // kind of road each way: on each colony's left a narrow high pass climbs two levels to a one-tile neck on the
  // crest, where it meets the far end of the rival's bore; on its right the old Accord bore, a tunnel (road through
  // rock, laid in newGame) from a portal at the foot up through the rock to the crest of the rival's high pass. In the
  // middle, straight through the centre of the map, the wide pass: low, level and several tiles wide, with a basin on
  // the middle line holding rich Ore and Crystal. Each mouth opens onto a level apron at the foot of the range, joined
  // to the colony's ground; rich fields lie in the foothills between the mouths, and Crystal on a shelf of the high
  // pass. Returns where the bore, the neck and the mouths are (both halves), or null on a planet without room.
  const spineShape = () => {
    const cr = makeRng((seed ^ 0x5b17e3) >>> 0), rich = new Uint8Array(N);
    const Tb = clamp(Math.round(H * 0.075), 3, 9), Tc = Tb + 1, n = Tc; // (the range is Tb..Tb+2 rows deep on each half; Tc at the crossings)
    const k = clamp(Math.round(W * 0.05), 2, 4), xH = Math.max(5, Math.round(W * 0.2)), xT = W - 1 - xH;
    if (xT - xH < 2 * k + 14 || H - half < Tc + 12) return null;
    const set = (t, kind, lv) => { for (const u of orbit(t)) { terrain[u] = kind; res[u] = R_NONE; fert[u] = 0; ramp[u] = 0; if (lv !== undefined) elev[u] = lv; } };
    const setRamp = (t) => { for (const u of orbit(t)) { ramp[u] = 1; res[u] = R_NONE; } };
    const a1 = cr() * 6.28, a2 = cr() * 6.28, f1 = 0.21 + cr() * 0.1, f2 = 0.5 + cr() * 0.2;
    const atCross = (i) => Math.abs(i - ccx) <= k + 6 || Math.abs(i - xH) <= 5 || Math.abs(i - xT) <= 4;
    const thick = (i) => atCross(i) ? Tc : Tb + clamp(Math.round(1 + 1.2 * (0.6 * dsin(i * f1 + a1) + 0.4 * dsin(i * f2 + a2))), 0, 2);
    // The range: solid rock, all of it, from edge to edge.
    for (let i = 0; i < W; i++) for (let j = half; j < half + thick(i); j++) set(id(i, j), T_ROCK, L - 1);
    // The level each mouth opens at: the commonest level of the ground the colony reaches just below it.
    let R = reachable(true);
    const foot = half + Tc;
    const footLv = (x0, x1) => {
      const cnt = [];
      for (let j = foot; j < Math.min(H - 1, foot + 3); j++) for (let i = x0; i <= x1; i++) { const t = id(i, j); if (R[t] && ground(t)) cnt[elev[t]] = (cnt[elev[t]] || 0) + 1; }
      let best = baseLevel, bn = 0;
      cnt.forEach((c, e) => { if (c > bn) { bn = c; best = e; } });
      return best;
    };
    const wl = footLv(ca - k, cb + k), f = Math.min(footLv(xH - 2, xH + 2), L - 3), top = f + 2;
    const pf = clamp(footLv(xT - 1, xT + 1), Math.max(0, f - 1), Math.min(L - 1, f + 3));
    const aprons = [], mouths = [];
    const apron = (x0, x1, lv) => { const a = []; for (let j = foot; j < foot + 2; j++) for (let i = x0; i <= x1; i++) { set(id(i, j), T_GROUND, lv); a.push(id(i, j)); } aprons.push(a); };
    // The wide pass: level, 2k + 2 tiles wide (2k + 1 on an odd planet), bending a little in the rock and straight
    // through the middle line, where a basin two tiles wider each side holds Ore (west) and Crystal (east).
    const bend = (cr() < 0.5 ? -1 : 1) * (Tc >= 6 ? 2 : 1), dc = (j) => Math.round(bend * dsin(Math.PI * (j - half) / (Tc - 1)));
    const wide = [];
    for (let j = half; j < foot; j++) {
      const basin = j <= half + 1 ? 2 : 0, x0 = ca - k - basin + dc(j), x1 = cb + k + basin + dc(j);
      for (let i = x0; i <= x1; i++) {
        set(id(i, j), T_GROUND, wl);
        if (basin && (i < x0 + 2 || i > x1 - 2)) { for (const u of orbit(id(i, j))) res[u] = i < x0 + 2 ? R_ORE : R_CRYSTAL; rich[id(i, j)] = rich[mir(id(i, j))] = 1; }
        if (j === foot - 1) wide.push(id(i, j));
      }
    }
    if (cfg.nuke) for (const u of orbit(id(ca - k - 2 + dc(half + 1), half + 1))) res[u] = R_URANIUM;
    apron(ca - k - 1, cb + k + 1, wl);
    mouths.push(wide);
    // The high pass: a lane two tiles wide from its foot, a tile across per row toward the neck, climbing a level at
    // each step (a Ramp on the lower tile), then the neck: one tile wide, two rows, on the crest at the top level.
    const n2 = n - 2, n1 = Math.max(1, Math.floor(n2 / 2)), mag = Math.min(n - 3, 1 + Math.floor(cr() * 3)), side = cr() < 0.5 ? -1 : 1;
    const goal = side > 0 ? xH : xH - 1, lvAt = (r) => r >= n2 ? top : r >= n1 ? f + 1 : f;
    let x = goal + side * mag;
    const xF = x, lane = [];
    for (let r = 0; r < n; r++) {
      const j = foot - 1 - r, cols = r >= n2 ? [xH] : [x, x + 1];
      // (A shelf beside the lane on the middle level, where the lane has room: Crystal on its outer tiles.)
      if (r >= n1 && r < n2 && n2 - n1 >= 2) { const s = side > 0 ? [x - 2, x - 1] : [x + 2, x + 3]; for (const i of s) { set(id(i, j), T_GROUND, f + 1); for (const u of orbit(id(i, j))) res[u] = R_CRYSTAL; rich[id(i, j)] = rich[mir(id(i, j))] = 1; } }
      for (const i of cols) { set(id(i, j), T_GROUND, lvAt(r)); lane.push(id(i, j)); }
      if (r < n2 - 1 && x !== goal) x += x < goal ? 1 : -1;
    }
    for (const t of lane) if (terrain[t - W] === T_GROUND && elev[t - W] === elev[t] + 1) setRamp(t);
    apron(xF - 1, xF + 2, f);
    if (cfg.nuke) for (const u of orbit(id(xF + 2, foot + 1))) res[u] = R_URANIUM;
    const neck = [id(xH, half), id(xH, half + 1)];
    mouths.push(lane.filter((t) => ((t / W) | 0) === foot - 1));
    // The bore: rock, at a level between the portal's and the crest's, straight up from the portal to the middle
    // line, where its twin's end meets the high pass's neck. newGame lays the road through it.
    const bore = [];
    for (let j = half; j < foot; j++) { set(id(xT, j), T_ROCK, top - 1); bore.push(id(xT, j)); }
    apron(xT - 1, xT + 1, pf);
    mouths.push([id(xT, foot)]);
    // Each apron opens onto the ground round it: a Ramp where it meets ground a level off.
    for (const a of aprons) for (const t of a) orth(t, (u) => { if (ground(u) && !aprons.some((b) => b.includes(u)) && ((u / W) | 0) >= foot && Math.abs(elev[u] - elev[t]) === 1) setRamp(t); });
    // An apron the colony still can't reach: a lane to the nearest ground it does, stepping a level a tile.
    R = reachable(true);
    for (const a of aprons) {
      if (a.some((t) => R[t])) continue;
      const from = new Int32Array(N).fill(-1), dd = new Int32Array(N), q = [];
      for (const t of a) { from[t] = t; q.push(t); }
      let hit = -1;
      for (let h = 0; h < q.length && hit < 0; h++) {
        const t = q[h];
        orth(t, (u) => {
          if (hit >= 0 || from[u] >= 0) return;
          const i = u % W, j = (u / W) | 0;
          if (j < half + thick(i) || j >= H - 1 || i < 1 || i >= W - 1) return;
          from[u] = t; dd[u] = dd[t] + 1;
          if (R[u] && ground(u) && Math.abs(elev[u] - elev[a[0]]) <= dd[u]) hit = u;
          else q.push(u);
        });
      }
      if (hit < 0) continue;
      const path = [];
      for (let v = from[hit]; !a.includes(v); v = from[v]) path.unshift(v);
      let lv = elev[a[0]];
      const want = elev[hit];
      for (const t of path) {
        const next = lv + Math.sign(want - lv);
        set(t, T_GROUND, next);
        if (next !== lv) setRamp(t);
        lv = next;
      }
      if (lv !== want) setRamp(path.length ? path[path.length - 1] : hit);
      R = reachable(true);
    }
    // Rich fields in the foothills, between the mouths: Ore toward the high pass, Crystal toward the bore.
    const stamp = (x0, y0, rad, type) => {
      for (let j = Math.floor(y0 - rad); j <= Math.ceil(y0 + rad); j++) for (let i = Math.floor(x0 - rad); i <= Math.ceil(x0 + rad); i++) {
        const t = id(i, j);
        if (dist2(i, j, x0, y0) > rad * rad || !ground(t) || ramp[t] || !R[t] || aprons.some((b) => b.includes(t)) || cr() >= 0.85) continue;
        for (const u of orbit(t)) { res[u] = type; fert[u] = 0; rich[u] = 1; }
      }
    };
    stamp((xF + 2 + ca - k - 1) / 2, foot + 2.5, 1.7, R_ORE);
    stamp((cb + k + 1 + xT - 1) / 2, foot + 2.5, 1.6, R_CRYSTAL);
    const both = (ts) => ts.flatMap((t) => [t, mir(t)]);
    // (The flank crossings' ground, both halves: the lane, its shelf and the aprons of the high pass and the portal.)
    const flank = [];
    for (let j = foot - n; j < foot + 2; j++) for (let i = 0; i < W; i++) { const t = id(i, j); if (Math.abs(i - ccx) > k + 4 && terrain[t] === T_GROUND && (j < foot || aprons[1].includes(t) || aprons[2].includes(t))) flank.push(t); }
    return { rich, bore: both(bore), neck: both(neck), mouths: mouths.map((m) => m.slice()), flank: both(flank) };
  };
  const spine = SH.spine && np === 2 ? spineShape() : null;
  // The Narrows: the hill and the shelf roads, cut a step up into the finished land, each reached only by its own ramps; then
  // the shape's fields (NARROWS), Stone at the mountains' feet, and Uranium on the balconies in a Nuclear race. Returns
  // which tiles hold its rich Ore and Crystal.
  const narrowsShape = () => {
    const cr = makeRng((seed ^ 0x4e7a21) >>> 0), rich = new Uint8Array(N), up = baseLevel + 1, K = NK.kind;
    const high = (t) => K[t] === NK_SHELF || K[t] === NK_HILL;
    for (let t = 0; t < N; t++) if (K[t] && K[t] !== NK_ROCK && K[t] !== NK_TARN) {
      terrain[t] = T_GROUND; elev[t] = high(t) ? up : baseLevel; ramp[t] = 0;
      if (high(t) || K[t] === NK_RAMP) { res[t] = R_NONE; fert[t] = 0; }
    }
    for (let t = 0; t < N; t++) if (high(t)) orth(t, (u) => { if (!high(u)) ramp[u] = 0; });
    for (let t = 0; t < N; t++) if (K[t] === NK_RAMP) ramp[t] = 1;
    // Ground beside the shape that the levels cut off from its colony: a ramp where one step parts it from ground that isn't, else crag.
    for (let pass = 0; pass < 60; pass++) {
      const R = reachable(true);
      let at = -1;
      for (let t = 0; t < N && at < 0; t++) if (ground(t) && !R[t]) orth(t, (u) => { if (at < 0 && ground(u) && R[u] && !high(t) && !high(u) && Math.abs(elev[u] - elev[t]) === 1) at = elev[u] < elev[t] ? u : t; });
      if (at < 0) { for (let t = 0; t < N; t++) if (ground(t) && !R[t]) { terrain[t] = T_ROCK; res[t] = R_NONE; fert[t] = 0; ramp[t] = 0; } break; }
      for (const u of [at, mir(at)]) { ramp[u] = 1; res[u] = R_NONE; }
    }
    const R = reachable(true);
    const lay = (t, type) => { for (const u of [t, mir(t)]) { res[u] = type; fert[u] = 0; if (type === R_ORE || type === R_CRYSTAL) rich[u] = 1; } };
    const stamp = ([x, y, rad], type, ok) => {
      for (let j = Math.max(half, Math.floor(y - rad)); j <= Math.min(H - 2, Math.ceil(y + rad)); j++) for (let i = Math.max(1, Math.floor(x - rad)); i <= Math.min(W - 2, Math.ceil(x + rad)); i++) {
        const t = id(i, j), d2 = dist2(i, j, x, y);
        if (d2 <= rad * rad && ground(t) && R[t] && !ramp[t] && ok(t, i, j) && (d2 < 1.2 || rad < 1.6 || cr() < 0.88)) lay(t, type);
      }
    };
    const low = (t) => elev[t] === baseLevel;
    stamp(NK.crystal, R_CRYSTAL, (t, i, j) => K[t] === NK_HILL && !(Math.abs(i - ccx) < 2 && Math.abs(j - ccy) < 2));
    stamp(NK.oil, R_OIL, low);
    stamp(NK.ore, R_ORE, low);
    // Scree: Stone against each mountain's foot, out past its door.
    for (const [s, k0] of NK.scree) {
      const spots = [];
      for (let j = half; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
        const t = id(i, j);
        if (ground(t) && R[t] && !K[t] && !res[t] && !fert[t] && !ramp[t] && NK.dm[t] >= 1 && NK.dm[t] <= 2 && ((i > ccx) === (NK.tile(s, 0, 0) % W > ccx)) && Math.abs(i - ccx) >= k0) spots.push(t);
      }
      if (!spots.length) continue;
      const c = spots[Math.floor(cr() * spots.length)], n = 3 + Math.floor(cr() * 4), d = (t) => dist2(t % W, (t / W) | 0, c % W, (c / W) | 0);
      for (const t of spots.sort((a, b) => d(a) - d(b) || a - b).slice(0, n)) if (d(t) < 12) lay(t, R_BOULDER);
    }
    if (cfg.nuke) lay(NK.balcony, R_URANIUM);
    return rich;
  };
  const narrowsRich = NK ? narrowsShape() : null;
  // The Vale, over the finished levels: the ridges, the vale and the gates as planned (valePlan), a ramp right across the
  // foot of each gate; no ground left that nobody can walk to; no loose crags by a gate; then the vale's own fields, and
  // stone lying as scree along the foot of the ridge. Player 0's half, each tile with its twin.
  const valeShape = () => {
    const cr = makeRng((seed ^ 0x71c3ab5d) >>> 0), rich = new Uint8Array(N), V = vale.V, from = half * W;
    const set = (t, kind, lv) => { for (const u of orbit(t)) { terrain[u] = kind; res[u] = R_NONE; fert[u] = 0; ramp[u] = 0; if (lv !== undefined) elev[u] = lv; } };
    for (let t = from; t < N; t++) {
      const k = vale.zone[t - from];
      if (k === VZ_HOME) continue;
      set(t, k === VZ_RIDGE ? T_ROCK : T_GROUND, k === VZ_VALE || k === VZ_RAMP ? baseLevel - 1 : baseLevel);
      if (k === VZ_RAMP) for (const u of orbit(t)) ramp[u] = 1;
    }
    // (On the colony's side of the gates: level all the way; where a cliff still crosses the way, the ramp up it is as wide as the way.)
    const patch = (is) => {
      const seen = new Uint8Array(N), out = [];
      for (let t = from; t < N; t++) { if (seen[t] || !is(t)) continue; const q = [t]; seen[t] = 1; for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (u >= from && !seen[u] && is(u)) { seen[u] = 1; q.push(u); } }); out.push(q); }
      return out;
    };
    const homely = (t) => valeAt(t % W, (t / W) | 0) === VZ_HOME;
    const levelled = () => { // (the colony's land in patches of one level)
      const seen = new Uint8Array(N), out = [];
      for (let t = from; t < N; t++) { if (seen[t] || !homely(t) || !ground(t)) continue; const q = [t]; seen[t] = 1; for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (u >= from && !seen[u] && ground(u) && elev[u] === elev[t]) { seen[u] = 1; q.push(u); } }); out.push(q); }
      return out;
    };
    // Loose crags: a few tiles of rock on their own out on the colony's land go, and any within 6 tiles of a gate's mouth.
    for (const q of patch((t) => terrain[t] === T_ROCK)) {
      if (q.some((t) => !homely(t))) continue;
      if (q.length >= 6 && !q.some((t) => vale.gates.some((g) => dist(t % W, (t / W) | 0, g.ax, g.ay) < 6 + g.w / 2))) continue;
      for (const t of q) {
        let lv = -1; orth(t, (u) => { if (ground(u)) lv = Math.max(lv, elev[u]); });
        set(t, T_GROUND, lv < 0 ? baseLevel : lv);
      }
    }
    // (And puddles of a few tiles are filled in.)
    for (const q of patch((t) => terrain[t] === T_WATER)) if (q.length < 5) for (const t of q) { let lv = -1; orth(t, (u) => { if (ground(u)) lv = Math.max(lv, elev[u]); }); set(t, T_GROUND, lv < 0 ? baseLevel : lv); }
    // (A shelf or a hollow of a few tiles comes level with the ground round it; a ramp that led up to one goes.)
    for (let n = 0; n < 2; n++) for (const q of levelled()) {
      if (q.length >= 14 + 3 * vale.z) continue;
      const by = {}; for (const t of q) orth(t, (u) => { if (u >= from && ground(u) && elev[u] !== elev[t]) by[elev[u]] = (by[elev[u]] || 0) + 1; });
      const ks = Object.keys(by).map(Number), lv = ks.length === 1 && Math.abs(ks[0] - elev[q[0]]) === 1 ? ks[0] : -1; // (not a step between a lower and a higher one)
      if (lv >= 0) for (const t of q) for (const u of orbit(t)) { elev[u] = lv; ramp[u] = 0; }
    }
    // (Nor does a pit lie shut in between the ridge's foot and the colony: it comes level with the ground round it.)
    for (let n = 0; n < 4; n++) for (const q of levelled()) {
      const lv = elev[q[0]];
      if (lv >= baseLevel || q.length > 40 + 30 * vale.z) continue;
      let foot = 0, to = baseLevel, low = 0;
      for (const t of q) orth(t, (u) => { if (u < from) return; if (vale.zone[u - from] === VZ_RIDGE) foot++; else if (ground(u) && elev[u] < lv) low = 1; else if (ground(u) && elev[u] > lv) to = Math.min(to, elev[u]); });
      if (foot > 2 && !low) for (const t of q) for (const u of orbit(t)) { elev[u] = to; ramp[u] = 0; }
    }
    for (let t = from; t < N; t++) if (ramp[t] && homely(t)) { let up = 0; orth(t, (u) => { if (ground(u) && elev[u] === elev[t] + 1) up = 1; }); if (!up) for (const u of orbit(t)) ramp[u] = 0; }
    // Ground the colony cannot reach: shut in by crags, it is crag; else by water, it is water; a shelf with no ramp up gets one.
    for (let n = 0; n < 6; n++) {
      const R = reachable(true), lost = patch((t) => ground(t) && !R[t]);
      if (!lost.length) break;
      for (const q of lost) {
        let up = -1, rock = 0, wet = 0;
        for (const t of q) orth(t, (u) => { if (R[u] && ground(u) && Math.abs(elev[u] - elev[t]) === 1 && up < 0) up = elev[u] < elev[t] ? u : t; if (terrain[u] === T_ROCK) rock++; else if (terrain[u] === T_WATER) wet++; });
        if (up >= 0 && q.length >= 10) for (const u of orbit(up)) { ramp[u] = 1; res[u] = R_NONE; }
        else if (up >= 0) { const rise = q.includes(up) ? 1 : -1; for (const t of q) for (const u of orbit(t)) { elev[u] += rise; ramp[u] = 0; } } // (a small shelf comes level with the ground beside it)
        else if (!wet && rock < 3 && q.length < 10) { let lv = baseLevel; for (const t of q) orth(t, (u) => { if (R[u]) lv = elev[u]; }); for (const t of q) set(t, T_GROUND, lv); }
        else for (const t of q) set(t, wet > rock ? T_WATER : T_ROCK);
      }
    }
    // The vale's fields, half as rich again: by the wide gate Ore and by the narrow one Crystal, each out in the bowl at that
    // end; Oil and fertile soil near the middle; then what the seed dealt it (valeBag), clear of the ramps and the middle.
    const laid = [], inVale = (i, j, m) => { for (let y = Math.floor(j - m); y <= Math.ceil(j + m); y++) for (let x = Math.floor(i - m); x <= Math.ceil(i + m); x++) { if (dist2(x, y, i, j) > m * m + 0.01) continue; if (x < 0 || x >= W || y >= H) return false; const c = y >= half ? valeAt(x, y) : vale.zone[(H - 1 - y - half) * W + W - 1 - x]; if (c !== VZ_VALE) return false; } return true; };
    const stamp = (x, y, r, type, fill, least = 0) => {
      const put = (t) => { for (const u of orbit(t)) { if (type === F_FERTILE) { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; rich[u] = 1; } } };
      const gaps = []; let n = 0; // (`least`: the share of its tiles a field has whatever the dice say)
      laid.push({ x, y, r }, { x: W - 1 - x, y: H - 1 - y, r });
      for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
        const d2 = dist2(i, j, x, y);
        if (d2 > r * r || i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
        const t = id(i, j), on = cr() < fill * (1 - 0.3 * d2 / (r * r + 0.01));
        if (!ground(t) || ramp[t] || !inVale(i, j, 0)) continue;
        if (on) { put(t); n++; } else gaps.push([d2, t]);
      }
      gaps.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const all = n + gaps.length;
      for (const [, t] of gaps) if (n < all * least) { put(t); n++; }
    };
    // (The two rocks between the lanes, each the other turned half round, set midway between the ridges: longer than wide.)
    const B = VALE.block, col = (x) => vale.edge[clamp(Math.round(x), 0, W - 1)];
    let parted = false;
    if (B.u[vale.z]) {
      const x = ccx + vale.flip * B.u[vale.z], hw = B.hw[vale.z], least = (c) => { let m = H; for (let i = Math.floor(c - hw - 2); i <= Math.ceil(c + hw + 2); i++) m = Math.min(m, col(i)); return m; }, p = least(x), q = least(W - 1 - x), y = ccy + (p - q) / 2, hl = Math.min(B.hl[vale.z], (p + q) / 2 - VALE.room), ph = cr() * 6.28;
      if (hl >= 0.9) {
        parted = true;
        const q = new Set();
        for (let j = Math.floor(y - hl - 1); j <= Math.ceil(y + hl + 1); j++) for (let i = Math.floor(x - hw - 1); i <= Math.ceil(x + hw + 1); i++) {
          const a = datan2((j - y) / hl, (i - x) / hw);
          if (dhypot((i - x) / hw, (j - y) / hl) <= 1 + 0.1 * dsin(2 * a + ph) + 0.07 * dsin(3 * a + ph * 1.7)) q.add(id(i, j));
        }
        const heart = (t) => Math.abs((t % W) - x) <= hw * 0.85 && Math.abs(((t / W) | 0) - y) <= 1.1; // (its middle stands however short it is)
        for (const t of [...q]) if (heart(t) || ((q.has(t - 1) || q.has(t + 1)) && (q.has(t - W) || q.has(t + W)))) set(t, T_ROCK, baseLevel - 1); // (no spur a tile wide)
        for (let k = -1; k <= 1; k++) for (const [lx, ly] of [[x, y + k * hl * 0.6], [W - 1 - x, H - 1 - y - k * hl * 0.6]]) laid.push({ x: lx, y: ly, r: hw });
      }
    }
    // (And the lanes themselves, gate to gate: nothing but the fields lies in them.)
    for (const g of vale.gates) for (let y = H - 1 - g.y0; y <= g.y0; y += 2) laid.push({ x: g.x + (g.w - 1) / 2, y, r: g.w / 2 + 0.5, lane: 1 }, { x: W - 1 - g.x - (g.w - 1) / 2, y: H - 1 - y, r: g.w / 2 + 0.5, lane: 1 });
    const out = 0.8 * W / 2, deep = (u) => vale.edge[clamp(Math.round(ccx + vale.flip * u), 0, W - 1)];
    const lay = (u, v, r, type, fill = 0.92) => stamp(ccx + vale.flip * u, ccy + v, r, type, fill, 0.75);
    lay(out, 0.45 * deep(out), V.ore, R_ORE);
    lay(-out, 0.45 * deep(-out), V.crystal, R_CRYSTAL);
    // (With the rocks in: Oil and soil side by side before my ridge in the middle lane, clear of the Trade Post.)
    if (parted) { const v = (u) => Math.max(3 + 0.6 * vale.z, deep(u) - V.soil - 0.6), u = B.u[vale.z] * 0.36; lay(u, v(u), V.oil, R_OIL); lay(-u, v(-u), V.soil, F_FERTILE, 0.95); }
    else { lay(4 + 0.8 * vale.z, 1, V.oil, R_OIL); lay(-(4 + 1.2 * vale.z), V.mid / 2, V.soil, F_FERTILE, 0.95); }
    laid.push({ x: ccx, y: ccy, r: 2.5 });
    for (const g of vale.gates) for (const [x, y] of [[g.x + (g.w - 1) / 2, g.y0 - 1.5], [W - 1 - g.x - (g.w - 1) / 2, H - 1 - g.y0 + 1.5]]) laid.push({ x, y, r: g.w / 2 + 1, gate: 1 });
    // (The tarns and tors: each a ragged round of water or crag, well clear of the gates, the fields and the middle, the
    // vale's walls and their own twins, so the way past is never less than four tiles.)
    for (let k = 0; k < V.tarns + V.tors; k++) for (let n = 0; n < 80; n++) {
      const r = V.bulk * (k % 2 ? 0.6 + 0.35 * cr() : 1 + 0.45 * cr()), x = 2 + cr() * (W - 5), y = half + 1 + cr() * (H - half) * 0.6, kind = k < V.tarns ? T_WATER : T_ROCK, ph = cr() * 6.28, flat = 0.6 + 0.3 * cr();
      if (!inVale(x, y, r * 1.25 + 4) || dist2(x, y, W - 1 - x, H - 1 - y) < sq(2.5 * r + 5) || laid.some((o) => dist2(x, y, o.x, o.y) < sq(o.r + r * 1.25 + 2 + (o.gate ? 4 : 0)))) continue;
      const q = [];
      for (let j = Math.floor(y - r * 1.3); j <= Math.ceil(y + r * 1.3); j++) for (let i = Math.floor(x - r * 1.3); i <= Math.ceil(x + r * 1.3); i++) {
        const a = datan2((j - y) / flat, i - x);
        if (dhypot(i - x, (j - y) / flat) <= r * (1 + 0.16 * dsin(2 * a + ph) + 0.1 * dsin(3 * a + ph * 1.7))) q.push(id(i, j));
      }
      const one = [id(Math.round(x), Math.round(y))]; for (let h = 0; h < one.length; h++) orth(one[h], (u) => { if (q.includes(u) && !one.includes(u)) one.push(u); });
      if (one.length < 7) continue; // (in one piece, and no speck)
      for (const t of one) set(t, kind, baseLevel - 1);
      laid.push({ x, y, r: r * 1.1 }, { x: W - 1 - x, y: H - 1 - y, r: r * 1.1 });
      break;
    }
    for (const f of valeBag) for (let n = 0; n < 60; n++) {
      const x = 1.5 + cr() * (W - 4), y = half + 0.5 + cr() * (H - half) * 0.6, gap = n < 35 ? 1.2 : 0.4;
      if (!inVale(x, y, f.r + 0.4) || dist2(x, y, W - 1 - x, H - 1 - y) < sq(2 * f.r + gap) || laid.some((o) => dist2(x, y, o.x, o.y) < sq(o.r + f.r + gap))) continue;
      stamp(x, y, f.r, f.type, f.fill);
      break;
    }
    // Stone, as scree along the foot of the ridge on the colony's side.
    const clear = (t) => ground(t) && !res[t] && !fert[t] && !ramp[t] && homely(t) && vale.free[t - from] > 0;
    for (const s of [1, -1]) {
      const c = [];
      for (let t = from; t < N; t++) { if (!clear(t) || Math.sign((t % W) - ccx) !== s) continue; let r = 0; orth(t, (u) => { if (u >= from && vale.zone[u - from] === VZ_RIDGE) r = 1; }); if (r) c.push(t); }
      if (!c.length) continue;
      const by1 = (t) => { for (const w of [t - 1, t + 1, t - W, t + W, t - 2 * W, t - W - 1, t - W + 1]) if (w >= from && w < N && vale.zone[w - from] === VZ_RIDGE) return true; return false; };
      const q = [c[Math.floor(cr() * c.length)]], n = 3 + Math.floor(cr() * 4);
      for (let k = 0; k < 40 && q.length < n; k++) { const u = q[Math.floor(cr() * q.length)] + [1, -1, W, -W, W + 1, W - 1][Math.floor(cr() * 6)]; if (u >= from && u < N && !q.includes(u) && clear(u) && by1(u)) q.push(u); }
      for (const t of q) for (const u of orbit(t)) res[u] = R_BOULDER;
    }
    // Nuclear race: a deposit of Uranium in each bowl, on the middle line, and the rest scattered over the vale.
    if (cfg.nuke) {
      let n = 0;
      const ura = (t) => { if (!ground(t) || ramp[t] || fert[t]) return; for (const u of orbit(t)) { res[u] = R_URANIUM; rich[u] = 0; } n++; };
      ura(id(Math.round(ccx + vale.flip * out), half));
      for (let k = 0; k < 600 && n < Math.min(URANIUM_DEPOSITS, 2 + vale.z); k++) { const x = 1 + Math.floor(cr() * (W - 2)), y = half + Math.floor(cr() * (H - half) * 0.6), t = id(x, y); if (inVale(x, y, 0) && !res[t] && dist(x, y, ccx, ccy) > 3) ura(t); }
    }
    return { rich };
  };
  if (vale) vale.rich = valeShape().rich;

  // Islands: specks of land too small to hold anything (left by the shoreline's wobble) go under.
  if (SH.islands && !SH.sky) {
    const lab = new Int32Array(N).fill(-1);
    for (let t = 0; t < N; t++) {
      if (terrain[t] === T_WATER || lab[t] >= 0) continue;
      const q = [t];
      lab[t] = t;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (lab[u] < 0 && terrain[u] !== T_WATER) { lab[u] = t; q.push(u); } });
      if (q.length < 8 && !q.some((u) => bases.some((b) => id(b.x, b.y) === u))) for (const u of q) { terrain[u] = T_WATER; res[u] = R_NONE; fert[u] = 0; ramp[u] = 0; }
    }
  }
  // Four Isles in a team game: a sandbar joins allies' islands, two tiles wide, from the bottom-left island straight
  // up to the top-left one (its twin, by the half turn, joins the right-hand pair): shallow water robots can wade
  // across (trucks need a bridge).
  if (SH.isles4 && quad && cfg.teams) {
    const tl = bases[1];
    for (const i of [bx, bx + 1]) for (let j = tl.y; j <= by; j++) {
      const t = id(i, j);
      if (terrain[t] === T_WATER) for (const u of [t, mir(t)]) { fordA[u] = 1; elev[u] = elev[id(bx, by)]; }
      else if (terrain[t] !== T_GROUND) for (const u of [t, mir(t)]) { terrain[u] = T_GROUND; res[u] = R_NONE; elev[u] = elev[id(bx, by)]; } // (a crag in the way)
    }
  }
  // Crossroads for three: the quarter beside you to the north (top left) has no one in it, and is rich.
  // The red rival lands across the plaza (it borders the free quarter too) and the green one beside you
  // to the east, so neither rival starts out with only you to fight.
  const spare = quad && cfg.players === 3 ? bases[1] : null;
  if (spare) {
    const cr = makeRng((seed ^ 0x3a7c51) >>> 0);
    const rich = [[R_ORE, 1.8], [R_CRYSTAL, 1.6], [R_OIL, 1.1], [F_FERTILE, 2.2], [R_BOULDER, 1.6], [R_ORE, 1.5], [R_CRYSTAL, 1.3]];
    const x0 = 3, x1 = hw - 4, y0 = 3, y1 = hw - 4;
    for (const [type, rad] of rich) {
      for (let tries = 0; tries < 60; tries++) {
        const x = x0 + cr() * (x1 - x0), y = y0 + cr() * (y1 - y0);
        if (terrain[id(Math.floor(x), Math.floor(y))] !== T_GROUND || dist2(x, y, spare.x, spare.y) < 9) continue;
        if (CM && crBand[id(Math.floor(x), Math.floor(y))] !== 2) continue; // (Crossroads: on the free mesa's top)
        for (let j = Math.floor(y - rad); j <= Math.ceil(y + rad); j++) for (let i = Math.floor(x - rad); i <= Math.ceil(x + rad); i++) {
          const t = id(i, j);
          if (quarter(i, j) !== 1 || dist2(i, j, x, y) > rad * rad || terrain[t] !== T_GROUND || ramp[t] || (CM && crBand[t] !== 2) || cr() >= (type === F_FERTILE ? 0.8 : 0.85)) continue;
          if (type === F_FERTILE) { fert[t] = 1; res[t] = R_NONE; } else { res[t] = type; fert[t] = 0; }
        }
        break;
      }
    }
  }
  // The Redoubt: the hill's own fields, player 0's starter fields (nothing else lies on the hill or its terrace): the
  // landing site's usual set, a little bigger (it has none of the fields just beyond an edge site's border: the terrace
  // and the crags are bare), laid round the hill's landing site on the top (a tile in from its cliff, and two from the
  // head of a ramp, so the ways up stay open), with a second Ore and Crystal field across the hill from the first.
  // The richer fields are below it (see the contested fields). Not twinned: the hill is only player 0's.
  if (fort) {
    const top = elev[id(hillB.x, hillB.y)], fr = makeRng((seed ^ 0x7e3d01) >>> 0), hx = hillB.x, hy = hillB.y;
    for (let t = 0; t < N; t++) if (offHill(t % W, (t / W) | 0) < 0.5 && terrain[t] === T_GROUND) { res[t] = R_NONE; fert[t] = 0; }
    const nearRampTile = (i, j) => { for (let y = j - 2; y <= j + 2; y++) for (let x = i - 2; x <= i + 2; x++) if (x >= 0 && y >= 0 && x < W && y < H && ramp[id(x, y)]) return true; return false; };
    const ok = (i, j) => i >= 1 && j >= 1 && i < W - 1 && j < H - 1 && ground(id(i, j)) && elev[id(i, j)] === top && fortEdge(i, j) >= 1.2 && dist2(i, j, hx, hy) > 3.4 * 3.4 && !nearRampTile(i, j);
    const hf = (dx, dy, rad, type, fill) => {
      const cx = hx + dx, cy = hy + dy;
      for (let j = Math.floor(cy - rad); j <= Math.ceil(cy + rad); j++) for (let i = Math.floor(cx - rad); i <= Math.ceil(cx + rad); i++) {
        const d2 = dist2(i, j, cx, cy);
        if (d2 > rad * rad || !ok(i, j) || fr() >= fill * (1 - 0.45 * d2 / (rad * rad + 0.01))) continue;
        const t = id(i, j);
        if (type === F_FERTILE) { fert[t] = 1; res[t] = R_NONE; } else { res[t] = type; fert[t] = 0; }
      }
    };
    hf(-6.5, -1, 2.6, R_STALK, 1.15 * stampDens);
    hf(-4, 5.5, 2.2, R_STALK, 1.15 * stampDens);
    hf(1.5, 7, 1.8, R_STALK, 1.1 * stampDens);
    hf(6.5, 0, 1.9, R_BOULDER, 1 * stampDens);
    hf(3, 4, 1.3, R_BOULDER, 0.75 * stampDens);
    hf(-4, -5.5, 1.6, R_ORE, 0.95 * stampDens);
    hf(4, -5.5, 1.8, R_CRYSTAL, 0.95 * stampDens);
    hf(0, -7.5, 1.8, F_FERTILE, 0.85);
    hf(6, 4.5, 1.4, R_ORE, 0.9 * stampDens);
    hf(-7.5, 3.5, 1.5, R_CRYSTAL, 0.9 * stampDens);
  }
  // Richer deposits out towards the middle of the map, so pushing out pays.
  const ox = pairX ? bx : W - 1 - bx, oy = H - 1 - by, reach = Math.max(1, (np === 2 ? dist(bx, by, ox, oy) / 2 : dist(bx, by, ccx, ccy)) - RICH_FROM);
  for (let t = 0; t < N; t++) {
    if (!res[t]) continue;
    const i = t % W, j = (t / W) | 0;
    let d = Infinity;
    for (const b of bases) d = Math.min(d, dist(i, j, b.x, b.y));
    if (hillB) d = Math.min(d, dist(i, j, ccx, ccy)); // (from the hill's very middle, the same for every twin)
    const rich = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1;
    const canyonRich = SH.grandCanyon && elev[t] === 0 && (res[t] === R_ORE || res[t] === R_CRYSTAL) ? 1.5 : 1;
    // (Long haul's Ore and Crystal hold SH.haulRich times as much: the economy audit of Nov 26 2026)
    // (Long Haul: Seas: only out on the islands; the home land is thin.)
    const haulRich = SH.haulRich && (res[t] === R_ORE || res[t] === R_CRYSTAL) && !(j >= seaHomeY || j <= H - 1 - seaHomeY) ? SH.haulRich : 1;
    // (The Spine: the fields by the range and in its crossings hold half as much again.)
    const spineRich = spine && spine.rich[t] && (res[t] === R_ORE || res[t] === R_CRYSTAL) ? 1.5 : 1;
    const valeRich = vale && vale.rich[t] ? vale.V.rich : 1; // (The Vale: what lies down in the valley)
    const peakRich = peak && peak.rich[t] ? PEAK.rich : 1; // (High Relay: the slope fields)
    const chokeRich = narrowsRich && narrowsRich[t] ? NARROWS.rich : 1; // (The Narrows: the fields on the hill and in the forecourts)
    amt[t] = clamp(Math.round(RES[res[t]].amount * RPR.amount * rich * canyonRich * haulRich * spineRich * peakRich * chokeRich * valeRich), 1, 255);
  }
  const grow = new Float32Array(N).fill(1);
  // Sky islands: no water anywhere. The islands are towering mesas (the middle one and the islets a
  // level higher than the home islands) standing over a canyon floor far below: real ground, at
  // least three levels down, with sheer drops all round and no slopes, so no Ramp can reach it (a
  // Ropeway can, for the few boulders and ore down there). Viaducts cross between the clifftops.
  // Small inland pools fill in as land.
  let floorMask = null; // Sky islands: the canyon floor (see below)
  if (SH.sky) {
    const wl = new Int32Array(N).fill(-1);
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_WATER || wl[t] >= 0) continue;
      const q = [t];
      wl[t] = t;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (wl[u] < 0 && terrain[u] === T_WATER) { wl[u] = t; q.push(u); } });
      if (q.length >= 40) continue;
      let lv = 99;
      for (const a of q) orth(a, (u) => { if (terrain[u] === T_GROUND) lv = Math.min(lv, elev[u]); });
      for (const a of q) { terrain[a] = T_GROUND; elev[a] = lv === 99 ? 0 : lv; res[a] = R_NONE; fert[a] = 0; ramp[a] = 0; }
    }
    const lab = new Int32Array(N).fill(-1), span = Math.min(W, H);
    for (let t = 0; t < N; t++) {
      if (terrain[t] === T_WATER || lab[t] >= 0) continue;
      const q = [t];
      lab[t] = t;
      let sx = 0, sy = 0;
      for (let h = 0; h < q.length; h++) { const a = q[h]; sx += a % W; sy += (a / W) | 0; orth(a, (u) => { if (lab[u] < 0 && terrain[u] !== T_WATER) { lab[u] = t; q.push(u); } }); }
      const cx = sx / q.length, cy = sy / q.length;
      const lift = dist(cx, cy, ccx, ccy) < span * 0.2 || q.length < 70 ? 4 : 3;
      // A small mesa is flat-topped (its most common level), so no part of it is cut off by a cliff.
      if (q.length < 140) {
        const n = {};
        for (const a of q) n[elev[a]] = (n[elev[a]] || 0) + 1;
        const lv = +Object.keys(n).sort((p, r) => n[r] - n[p])[0];
        for (const a of q) { elev[a] = lv; ramp[a] = 0; }
      }
      for (const a of q) elev[a] = Math.min(elev[a] + lift, TERRA.high);
    }
    const sd = (seed ^ 0x5c1) >>> 0, isFloor = new Uint8Array(N);
    floorMask = isFloor;
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_WATER) continue;
      terrain[t] = T_GROUND; elev[t] = 0; ramp[t] = 0; res[t] = R_NONE; fert[t] = 0; isFloor[t] = 1;
    }
    // Every clifftop's edge stays clear of resources and crags, so a Viaduct can start from (or
    // land on) any rim: a crag on the edge becomes ground at the level of the mesa beside it, and a
    // resource moves a tile inland (or goes, if there's no room).
    const rim = new Uint8Array(N);
    for (let t = 0; t < N; t++) if (isFloor[t]) orth(t, (u) => { if (!isFloor[u]) rim[u] = 1; });
    // (Each change here depends on the ones before it, so with two players it is worked out on player 0's half and
    // made to each tile's twin as well: the map stays the same turned half round.)
    const twin = np === 2 ? (t) => [t, mir(t)] : (t) => [t];
    for (let u = np === 2 ? half * W : 0; u < N; u++) {
      if (!rim[u]) continue;
      if (terrain[u] === T_ROCK) {
        let lv = 99;
        orth(u, (v) => { if (!isFloor[v] && terrain[v] === T_GROUND && elev[v] >= 3) lv = Math.min(lv, elev[v]); });
        if (lv === 99) continue;
        for (const a of twin(u)) { terrain[a] = T_GROUND; elev[a] = lv; ramp[a] = 0; }
      }
      if (terrain[u] !== T_GROUND || !res[u]) continue;
      const ui = u % W, uj = (u / W) | 0;
      let to = -1, td = 99;
      for (let j = uj - 3; j <= uj + 3; j++) for (let i = ui - 3; i <= ui + 3; i++) {
        if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
        const v = j * W + i, d = dist2(i, j, ui, uj);
        if (d < td && !isFloor[v] && !rim[v] && terrain[v] === T_GROUND && !res[v] && !ramp[v] && elev[v] === elev[u]) { td = d; to = v; }
      }
      const from = twin(u), dest = to >= 0 ? twin(to) : [];
      from.forEach((a, k) => { if (to >= 0) { res[dest[k]] = res[a]; amt[dest[k]] = amt[a]; } res[a] = R_NONE; });
    }
    // The canyon floor isn't a flat plain: low rises a level up and rock formations, both kept clear
    // of the walls (so every drop stays sheer), plants (see makeDecor) and, very rarely, a boulder or
    // some ore (the same for both sides of the map).
    const fd = new Int16Array(N).fill(-1), fq = [];
    for (let t = 0; t < N; t++) if (!isFloor[t] && terrain[t] === T_GROUND) { fd[t] = 0; fq.push(t); }
    for (let h = 0; h < fq.length; h++) { const a = fq[h]; orth(a, (u) => { if (fd[u] < 0 && isFloor[u]) { fd[u] = fd[a] + 1; fq.push(u); } }); }
    for (let t = 0; t < N; t++) {
      if (!isFloor[t]) continue;
      const i = t % W, j = (t / W) | 0, m = Math.min(t, N - 1 - t), mi = m % W, mj = (m / W) | 0;
      const away = fd[t] < 0 ? 99 : fd[t];
      if (away >= 2 && fbm(mi / 2.6, mj / 2.6, sd + 11, 2) > 0.72) { terrain[t] = T_ROCK; continue; }
      if (away >= 3 && fbm(mi / 6, mj / 6, sd + 23, 2) > 0.58) elev[t] = 1;
      const h = hash2(mi, mj, sd);
      if (h < 0.006) { res[t] = h < 0.002 ? R_ORE : R_BOULDER; amt[t] = clamp(Math.round(RES[res[t]].amount * RPR.amount), 1, 255); }
    }
    // The canyons cut away part of each base's fields: every home mesa is topped up to a working
    // minimum of Ore and Crystal, a compact field a few tiles out from the base (the same for every side).
    for (const bs of bases) {
      const b0 = id(Math.round(bs.x), Math.round(bs.y)), mesa = new Uint8Array(N), q = [b0];
      mesa[b0] = 1;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!mesa[u] && !isFloor[u] && terrain[u] !== T_WATER) { mesa[u] = 1; q.push(u); } });
      const free = (t) => mesa[t] && !rim[t] && terrain[t] === T_GROUND && !res[t] && !ramp[t] && elev[t] === elev[b0];
      const sym = (t) => { const m = Math.min(t, N - 1 - t); return hash2(m % W, (m / W) | 0, sd + 41); };
      for (const [r, want] of [[R_ORE, 10], [R_CRYSTAL, 8]]) {
        let have = 0;
        for (const t of q) if (res[t] === r) have++;
        if (have >= want) continue;
        const ring = q.filter((t) => { const d = dist(t % W, (t / W) | 0, bs.x, bs.y); return d >= 5 && d <= 7.5 && free(t); });
        if (!ring.length) continue;
        ring.sort((a, c) => sym(a) - sym(c));
        const c0 = ring[0], cx = c0 % W, cy = (c0 / W) | 0;
        const near = q.filter((t) => free(t) && dist(t % W, (t / W) | 0, bs.x, bs.y) >= 3.5)
          .sort((a, c) => (dist2(a % W, (a / W) | 0, cx, cy) - dist2(c % W, (c / W) | 0, cx, cy)) || (sym(a) - sym(c)));
        for (let k = 0; k < near.length && have < want; k++, have++) { res[near[k]] = r; amt[near[k]] = clamp(Math.round(RES[r].amount * RPR.amount), 1, 255); }
      }
    }
    // Half the resource fields fall into the canyons: what's left on the mesas holds more.
    for (let t = 0; t < N; t++) if (!isFloor[t] && SKY_RICH.includes(res[t])) amt[t] = clamp(Math.round(amt[t] * SKY_RES_MUL), 1, 255);
  }
  // Island maps: Cement is made from Stone alone, and every crossing to more land costs Cement, so
  // each home island (or mesa) is topped up to HOME_STONE near the base: a compact boulder field on
  // free, level ground a few tiles out, placed the same way for every side (by distance from the base
  // and angle from the way to the middle of the map).
  if (SH.islands) {
    const per = clamp(Math.round(RES[R_BOULDER].amount * RPR.amount * (SH.sky ? SKY_RES_MUL : 1)), 1, 255);
    const target = Math.round(HOME_STONE * RPR.amount);
    for (const bs of bases) {
      const b0 = id(Math.round(bs.x), Math.round(bs.y)), land = new Uint8Array(N), q = [b0];
      land[b0] = 1;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!land[u] && terrain[u] !== T_WATER && !(floorMask && floorMask[u])) { land[u] = 1; q.push(u); } });
      let have = 0;
      for (const t of q) if (res[t] === R_BOULDER) have += amt[t];
      if (have >= target) continue;
      const level = (t) => { let ok = true; orth(t, (u) => { if (!land[u] || terrain[u] !== T_GROUND || elev[u] !== elev[t]) ok = false; }); return ok; };
      const free = (t) => land[t] && terrain[t] === T_GROUND && !res[t] && !ramp[t] && !fert[t] && elev[t] === elev[b0] && level(t) &&
        dist(t % W, (t / W) | 0, bs.x, bs.y) >= 4;
      // Each tile's place relative to the base, turned so the way to the middle of the map is +x: the
      // same for every side, so ties are broken the same way everywhere and the map stays symmetric.
      const a0 = datan2(ccy - bs.y, ccx - bs.x), ca = dcos(-a0), sa = dsin(-a0);
      const rel = (t) => { const dx = (t % W) - bs.x, dy = ((t / W) | 0) - bs.y; return [Math.round((dx * ca - dy * sa) * 100), Math.round((dx * sa + dy * ca) * 100)]; };
      const before = (a, b) => { const ra = rel(a), rb = rel(b); return ra[0] - rb[0] || ra[1] - rb[1]; };
      const side = (t) => { const r = rel(t); return Math.abs(Math.abs(datan2(r[1], r[0])) - Math.PI / 2); };
      // The field's centre: the free tile 5 to 9 out with the most free ground round it, off to the side.
      let c = -1, cs = -Infinity;
      for (const t of q) {
        const d = dist(t % W, (t / W) | 0, bs.x, bs.y);
        if (d < 5 || d > 9 || !free(t)) continue;
        let room = 0;
        for (const u of q) if (free(u) && dist2(u % W, (u / W) | 0, t % W, (t / W) | 0) <= 5) room++;
        const sc = Math.round((room * 10 - side(t) * 3 - Math.abs(d - 6.5)) * 1000);
        if (sc > cs || (sc === cs && before(t, c) < 0)) { cs = sc; c = t; }
      }
      if (c < 0) continue;
      const cx = c % W, cy = (c / W) | 0;
      const spots = q.filter(free).sort((a, b) => (dist2(a % W, (a / W) | 0, cx, cy) - dist2(b % W, (b / W) | 0, cx, cy)) || before(a, b));
      for (let k = 0; k < spots.length && have < target; k++) { res[spots[k]] = R_BOULDER; amt[spots[k]] = per; have += per; }
    }
  }
  // The tiles reached from `from` (a list of tiles, marked too) over neighbours that `ok` lets through.
  const flood = (from, ok) => {
    const m = new Uint8Array(N), q = from.slice();
    for (const t of q) m[t] = 1;
    for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!m[u] && ok(u)) { m[u] = 1; q.push(u); } });
    return m;
  };
  // Is tile t on the map's outermost row or column?
  const rim = (t) => { const i = t % W, j = (t / W) | 0; return i < 1 || j < 1 || i > W - 2 || j > H - 2; };
  // The cheapest way from the tiles `from` to a tile of `goal`, as a list from its end back. `step(u)` is what tile u costs:
  // 1 as it lies, more if it must be made passable (40 more again at the map's edge), 0 for never. Tiles wait in a list
  // for each cost: whole numbers only, so it is the same in every browser.
  const cheapWay = (from, goal, step) => {
    const cost = new Int32Array(N).fill(-1), prev = new Int32Array(N).fill(-1), list = [from], way = [];
    for (const t of from) cost[t] = 0;
    let end = -1;
    for (let c = 0; c < list.length && end < 0; c++) for (const t of list[c] || []) {
      if (cost[t] !== c) continue;
      if (goal[t]) { end = t; break; }
      orth(t, (u) => {
        const s = step(u), v = c + s + (s > 1 && rim(u) ? 40 : 0);
        if (!s) return;
        if (cost[u] >= 0 && cost[u] <= v) return;
        cost[u] = v; prev[u] = t;
        (list[v] = list[v] || []).push(u);
      });
    }
    for (let t = end; t >= 0; t = prev[t]) way.push(t);
    return way;
  };
  // Tidal flats: sandbars join the islands, laid like the cheapest set of links that joins them all
  // (shortest first), each 2 tiles wide and laid with its twin. They're sea at high tide and sand at low
  // tide (see updateTide); nothing can be built on them.
  if (SH.tidal) {
    const comp = new Int32Array(N).fill(-1), coasts = [];
    // (Open ground only: a sandbar never runs ashore onto crags.)
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_GROUND || comp[t] >= 0) continue;
      const c = coasts.length, q = [t], coast = [];
      comp[t] = c;
      for (let h = 0; h < q.length; h++) {
        let shore = false;
        orth(q[h], (u) => { if (terrain[u] === T_WATER) shore = true; else if (terrain[u] === T_GROUND && comp[u] < 0) { comp[u] = c; q.push(u); } });
        if (shore) coast.push(q[h]);
      }
      coasts.push(q.length >= 6 ? coast : []);
    }
    const edges = [];
    for (let a1 = 0; a1 < coasts.length; a1++) for (let b1 = a1 + 1; b1 < coasts.length; b1++) {
      let best = Infinity, ta = -1, tb = -1;
      for (const u of coasts[a1]) for (const v of coasts[b1]) {
        const d = dist2(u % W, (u / W) | 0, v % W, (v / W) | 0);
        if (d < best || (d === best && u + v < ta + tb)) { best = d; ta = u; tb = v; }
      }
      if (ta >= 0) edges.push({ a: a1, b: b1, d: best, ta, tb });
    }
    edges.sort((e1, e2) => e1.d - e2.d || e1.ta - e2.ta);
    const parent = coasts.map((_, k) => k), find = (k) => { while (parent[k] !== k) k = parent[k] = parent[parent[k]]; return k; };
    const trng = makeRng(seed ^ 0x7d1de);
    const bar = (ta, tb) => {
      let x = ta % W, y = (ta / W) | 0;
      const ex = tb % W, ey = (tb / W) | 0;
      for (let k = 0; k < 200 && (Math.round(x) !== ex || Math.round(y) !== ey); k++) {
        const d = dist(x, y, ex, ey);
        x += (ex - x) / d * 0.6 + (trng() - 0.5) * 0.35; y += (ey - y) / d * 0.6 + (trng() - 0.5) * 0.35;
        const i = Math.round(x), j = Math.round(y);
        for (const [di, dj] of [[0, 0], [1, 0], [0, 1]]) {
          const u = i + di, v = j + dj;
          if (u >= 0 && v >= 0 && u < W && v < H && terrain[id(u, v)] === T_WATER) flag(tidalA, id(u, v));
        }
      }
    };
    for (const e of edges) {
      const ra = find(e.a), rb = find(e.b);
      if (ra === rb) continue;
      parent[ra] = rb;
      bar(e.ta, e.tb);
      // Its twin joins the twin islands, so join those in the union too.
      const ma = comp[mir(e.ta)], mb = comp[mir(e.tb)];
      if (ma >= 0 && mb >= 0) { const r1 = find(ma), r2 = find(mb); if (r1 !== r2) parent[r1] = r2; }
    }
    // A crag in a sandbar's way, or a sandbar setting off slantwise from a corner of the shore, can still leave no way
    // between the landing sites even at low tide. Then sand is laid where the least is missing, about three tiles wide,
    // with its twin (round a crag sooner than through it); every other map stays as it is.
    const sand = (t) => ground(t) || tidalA[t] > 0, met = flood([id(bx, by)], sand);
    if (!met[mir(id(bx, by))]) {
      const from = [], goal = new Uint8Array(N), gap = [];
      for (let t = 0; t < N; t++) { if (met[t]) from.push(t); goal[t] = met[mir(t)]; }
      const cost = (t) => (sand(t) ? 1 : (terrain[t] === T_WATER ? 8 : 30) + Math.floor(trng() * 3)); // (a little by chance: it winds)
      for (const t of cheapWay(from, goal, cost)) if (!sand(t)) { gap.push(t); orth(t, (u) => { if (!rim(u) && !sand(u) && (terrain[u] === T_WATER || terrain[t] === T_ROCK)) gap.push(u); }); }
      for (const t of gap) if (terrain[t] === T_WATER) flag(tidalA, t); else for (const u of orbit(t)) { terrain[u] = T_GROUND; res[u] = R_NONE; amt[u] = 0; elev[u] = 0; }
    }
    for (let t = 0; t < N; t++) if (tidalA[t]) { res[t] = R_NONE; amt[t] = 0; elev[t] = 0; }
  }
  // The Hard Crossing (SHAPE_PRESETS frost): wide rivers between the colonies' banks, laid over the finished land. One arm
  // of river runs out from the middle of the planet between each pair of neighbouring colonies (two: one river right
  // across; three: three arms between the thirds, meeting in a pond; four: a cross along the middle lines, as the
  // corners' quarters, meeting in a pond), every arm the same: winding a little, about five or six tiles wide. Each arm
  // has a ford across it halfway out (and a second further out on a long one), two tiles wide, with open ground at
  // both ends. The river is the `tidal` layer (frozen over in winter: updateSeason in sim.js), the fords the `ford`
  // one (open the year round). Laid on player 0's part and copied with each tile's twins (with three, tile by tile
  // round the planet, as its turn is).
  if (SH.frost) {
    const fr = makeRng((seed ^ 0x51ce7) >>> 0);
    const arms = np === 2 ? [0, Math.PI] : np === 3 ? [0, 1, 2].map((k) => Math.PI / 6 + k * SEC) : [0, 1, 2, 3].map((k) => k * Math.PI / 2);
    const len = np === 2 ? W / 2 : np === 3 ? discR : hw, w0 = clamp(4.4 + len * 0.04, 4.8, 6.4);
    const A = clamp(len * 0.07, 1, 2.6), f1 = (2 * Math.PI * (1.1 + fr() * 0.5)) / len, p1 = fr() * 6.283, f2 = (2 * Math.PI * (1.6 + fr() * 0.8)) / len, p2 = fr() * 6.283;
    const pond = np === 2 ? 0 : w0 * 0.8, fords = len >= 30 ? [0.5, 0.82] : [0.52];
    const mid = (s) => A * dsin(f1 * s + p1) * clamp((s - pond) / 5, 0, 1), wide = (s) => w0 + 0.8 * dsin(f2 * s + p2);
    // (0 not by a river; 1 river, 2 ford, 3 the open ground at a ford's ends)
    const kind = (i, j) => {
      const dx = i - ccx, dy = j - ccy;
      const rank = [0, 2, 3, 1]; // (a ford over the river, the river over a ford's open ground)
      let k = dx * dx + dy * dy <= pond * pond ? 1 : 0;
      for (const a of arms) {
        const c = dcos(a), sn = dsin(a), s = dx * c + dy * sn, off = Math.abs(-dx * sn + dy * c - mid(s)), hwd = wide(s) / 2;
        if (s < 0 || off > hwd + 2) continue;
        const atFord = fords.some((f) => Math.abs(s - f * len) < 1.2), k2 = off <= hwd ? (atFord ? 2 : 1) : atFord ? 3 : 0;
        if (rank[k2] > rank[k]) k = k2;
      }
      return k;
    };
    const lay = (t, k) => {
      for (const u of np === 3 ? [t] : orbit(t)) {
        if (k === 3) { if (terrain[u] !== T_GROUND) { terrain[u] = T_GROUND; elev[u] = baseLevel; } res[u] = R_NONE; amt[u] = 0; continue; }
        terrain[u] = T_WATER; res[u] = R_NONE; amt[u] = 0; fert[u] = 0; ramp[u] = 0; elev[u] = baseLevel;
        if (k === 2) { fordA[u] = 1; tidalA[u] = 0; } else { tidalA[u] = 1; fordA[u] = 0; }
      }
    };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (np === 3 ? !inDisc(i, j) : !canon(i, j)) continue;
      const k = kind(i, j);
      if (k) lay(id(i, j), k);
    }
    // Every ford leads across. The river lies over finished land, so a lake or crags can stand where a ford comes out and
    // leave its end cut off. There a neck of open ground, about three tiles wide, is laid from the ford's end to the
    // nearest ground its colony walks to from its landing site (`home`), through as little lake and rock as can be, never
    // over the river. Where every ford leads on already nothing is touched. Laid on player 0's bank and copied with each
    // tile's twins (with three, on each colony's own).
    const dry = (t) => !tidalA[t] && !fordA[t], land = (t) => dry(t) && ground(t);
    const ways = []; // (each ford's tiles; a loose tile or two at a slanting ford's corner is no way)
    const got = new Uint8Array(N);
    for (let t = 0; t < N; t++) {
      if (!fordA[t] || got[t]) continue;
      const q = [t];
      got[t] = 1;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (fordA[u] && !got[u]) { got[u] = 1; q.push(u); } });
      if (q.length >= 4) ways.push(q);
    }
    for (const b of np === 3 ? bases : bases.slice(0, 1)) {
      const at = [id(b.x, b.y)], bank = flood(at, (t) => dry(t) && (np !== 3 || inDisc(t % W, (t / W) | 0)));
      let home = flood(at, land);
      for (const way of ways) {
        const ends = [], cut = [];
        for (const t of way) orth(t, (u) => { if (bank[u] && ground(u) && !ends.includes(u)) ends.push(u); });
        if (!ends.length || ends.some((t) => home[t])) continue;
        const cost = (t) => (!bank[t] ? 0 : ground(t) ? 1 : 8 + Math.floor(fr() * 3)); // (a little by chance: it winds)
        for (const t of cheapWay(ends, home, cost)) if (!ground(t)) { cut.push(t); orth(t, (u) => { if (bank[u] && !rim(u) && !ground(u)) cut.push(u); }); }
        for (const t of cut) for (const u of np === 3 ? [t] : orbit(t)) { terrain[u] = T_GROUND; res[u] = R_NONE; amt[u] = 0; fert[u] = 0; ramp[u] = 0; elev[u] = baseLevel; }
        home = flood(at, land);
      }
    }
  }
  for (let t = 0; t < N; t++) {
    if (terrain[t] !== T_GROUND) fert[t] = 0;
    if (terrain[t] !== T_WATER) { lavaA[t] = 0; fordA[t] = 0; tidalA[t] = 0; }
  }
  // Lava rivers and fords sit level with their banks.
  for (let t = 0; t < N; t++) {
    if (!fordA[t]) continue;
    let lv = -1;
    orth(t, (u) => { if (terrain[u] === T_GROUND && (lv < 0 || elev[u] < lv)) lv = elev[u]; });
    if (lv >= 0) elev[t] = lv;
  }
  // The volcano's slopes hold the planet's richest deposits.
  if (volcanoAt) for (let t = 0; t < N; t++) {
    if (!res[t] || dist(t % W, (t / W) | 0, ccx, ccy) > volcanoAt.r) continue;
    if (RICH_TYPES.includes(res[t])) amt[t] = clamp(Math.round(amt[t] * 1.6), 1, 255);
  }
  const any = (arr) => { for (let t = 0; t < N; t++) if (arr[t]) return arr; return null; };
  const out = {
    terrain, res, amt, grow, elev, ramp, fert, bases: hillB ? [hillB, ...bases].slice(0, cfg.players) : spare ? [bases[0], bases[2], bases[3]] : bases, spare, choke: NK ? NK.mouths : vale ? vale.narrow : null, chokeWide: NK ? NK.wide : vale ? vale.wide : null, vale: vale ? { lv: baseLevel - 1, edge: vale.edge, gates: vale.gates } : null,
    lava: any(lavaA), ford: any(fordA), tidal: any(tidalA), fault: null, volcano: volcanoAt,
    spine: spine ? { bore: spine.bore, neck: spine.neck, mouths: spine.mouths, flank: spine.flank } : null,
    summit: peak ? { x: peak.x, y: peak.y, r: peak.r, rm: peak.rm, rd: peak.rd, top: peak.top, roads: peak.roads.map((r) => r.slice()) } : null,
  };
  if (SH.dam) damShape(out, seed, W, H, cfg); // (The Dam: the shelf, the reservoirs and their dams, laid over the flat land)
  return out;
}

/* ------------------------------------------------------------------ The Dam */

/**
 * Each colony's frame on The Dam (SHAPE_PRESETS dam), for `np` colonies: for tile (i, j), [u, v], u from the middle of
 * the map toward that colony's base and v across. The frames are the map's own turns (the half turn for two, a quarter
 * turn for four, a third for three), so a tile and its twin on another side get the same numbers in their own frames,
 * to the last bit (two and four): anything laid out by (u, v) in every frame is the same on every side.
 */
function damFrames(W, H, np) {
  const ccx = (W - 1) / 2, ccy = (H - 1) / 2, out = [];
  for (let k = 0; k < np; k++) {
    if (np === 3) { const a = -k * (2 * Math.PI) / 3, c = dcos(a), s = dsin(a); out.push((i, j) => { const dx = i - ccx, dy = j - ccy; return [dx * s + dy * c, dx * c - dy * s]; }); }
    else if (np === 4) out.push([(i, j) => [j - ccy, i - ccx], (i, j) => [ccx - i, j - ccy], (i, j) => [ccy - j, ccx - i], (i, j) => [i - ccx, ccy - j]][k]);
    else out.push(k ? (i, j) => [ccy - j, ccx - i] : (i, j) => [j - ccy, i - ccx]);
  }
  return out;
}

/**
 * The Dam: lay the high ground, the reservoirs and their dams over the flat map m (generateMap's, its bases placed).
 * In every colony's frame (damFrames): a shelf one level up runs from behind the middle of the map to `rim` (DAM.rim of
 * the way to its base, DAM.room short of it at least), DAM.shelf of the map wide each side, its edges wobbling; the
 * shelves meet in the middle as one high ground. On each shelf a reservoir (water, one level up), its throat reaching
 * the front edge, where the dam (rock, under its art) closes a notch between two crags; below it a short gorge between
 * two more opens onto the valley. Two ramps up, one at each front corner of the shelf, and a rich Crystal field on
 * each side of the lake. Anything cut off by the cliffs becomes crag. Then, from the dam's foot, the ground its flood
 * would cover: the valley's open ground, fanning out DAM.spread a tile, stopping DAM.keep short of the Command Base
 * (by steps over the map, round crags), each tile with when the front reaches it (its distance from the dam's foot), and
 * the river it leaves down the middle (to DAM.chan of the way, ending in a pool). Writes m.dam: S.dam for newGame.
 */
function damShape(m, seed, W, H, cfg) {
  const N = W * H, np = m.bases.length, fr = damFrames(W, H, np);
  const { terrain, res, amt, elev, ramp, fert, grow } = m;
  if (!m.ford) m.ford = new Uint8Array(N);
  const ford = m.ford, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const [Db] = fr[0](m.bases[0].x, m.bases[0].y);
  const rim = Math.min(Db * DAM.rim, Db - DAM.room), ws = clamp(Math.round(Db * DAM.shelf), 6, 11);
  const au = Math.max(2.5, rim * 0.3), av = ws - 2.5, ul = rim - 1.5 - au, G = DAM.gap;
  const sW = seed * 41 + 17;
  const wob = (u, v) => (fbm(u / 4.5, v / 4.5, sW, 2) - 0.5) * 3;
  const r0 = Math.max(ws - 3.5, G + 3), rampBand = (v) => Math.abs(v) >= r0 && Math.abs(v) < r0 + 2; // (two tiles wide)
  // What a tile is in frame f's own layout: 0 low ground, 1 shelf, 2 lake, 3 dam, 4 crag at the dam (elev 1),
  // 5 crag at the gorge (elev 0), 6 ramp top, 7 ramp foot.
  const kind = (u, v) => {
    const a = Math.abs(v), du = u - rim;
    if (Math.abs(du) < 0.5 && a <= G) return 3;
    if (du >= -1.5 && du < 0.5 && a > G && a <= G + 2) return 4;
    if (du >= 0.5 && du < 2.5 && a > G + 1 && a <= G + 2.5) return 5;
    if ((sq((u - ul) / au) + sq(v / av) <= 1 + wob(u, v) * 0.08) || (a <= G && u >= ul && du < -0.5)) return 2;
    if (rampBand(v) && Math.abs(du) < 0.5) return 6;
    if (rampBand(v) && du >= 0.5 && du < 1.5) return 7;
    const edge = a <= G + 3 || (a >= r0 - 1 && a < r0 + 3) ? rim : rim + wob(u, v * 0.7);
    if (u >= -ws && u < edge + 0.5 && a <= ws + wob(v, u) * 0.6) return 1;
    return 0;
  };
  const K = new Uint8Array(N), of = new Int8Array(N).fill(-1);
  for (let t = 0; t < N; t++) {
    const i = t % W, j = (t / W) | 0;
    for (let f = 0; f < np; f++) {
      const [u, v] = fr[f](i, j), k = kind(u, v);
      if (k > K[t] || (k === 2 && K[t] === 1)) { K[t] = k; of[t] = f; }
      else if (k === 1 && !K[t]) K[t] = 1;
    }
    const k = K[t];
    if (!k) continue;
    if (k > 1) { res[t] = R_NONE; fert[t] = 0; }
    ramp[t] = 0; ford[t] = 0;
    if (k === 1 || k === 6) { if (terrain[t] !== T_GROUND) { terrain[t] = T_GROUND; res[t] = R_NONE; } elev[t] = 1; }
    if (k === 2) { terrain[t] = T_WATER; elev[t] = 1; }
    if (k === 3 || k === 4) { terrain[t] = T_ROCK; elev[t] = 1; }
    if (k === 5) { terrain[t] = T_ROCK; elev[t] = 0; }
    if (k === 6 || k === 7) { terrain[t] = T_GROUND; res[t] = R_NONE; ramp[t] = 1; elev[t] = k === 6 ? 1 : 0; }
  }
  // The ramps' ways in, kept open: low ground in front of each foot, shelf ground behind each top. The gorge's floor too.
  for (let t = 0; t < N; t++) {
    if (K[t] >= 2) continue;
    const i = t % W, j = (t / W) | 0;
    for (let f = 0; f < np; f++) {
      const [u, v] = fr[f](i, j), du = u - rim, a = Math.abs(v);
      const foot = Math.abs(a - (r0 + 1)) <= 2.2 && du >= 1.5 && du < 4.5, top = Math.abs(a - (r0 + 1)) <= 1.6 && du >= -3.5 && du < -0.5;
      const gorge = a <= G + 1 && du >= 0.5 && du < 4.5;
      if (!foot && !top && !gorge) continue;
      if (terrain[t] !== T_GROUND) { terrain[t] = T_GROUND; res[t] = R_NONE; }
      if (gorge && res[t] !== R_NONE) res[t] = R_NONE;
      elev[t] = top ? 1 : 0;
      if (top) K[t] = 1;
    }
  }
  // A rich Crystal field each side of the lake, out toward the middle.
  for (let t = 0; t < N; t++) {
    if (K[t] !== 1) continue;
    const i = t % W, j = (t / W) | 0;
    for (let f = 0; f < np; f++) {
      const [u, v] = fr[f](i, j);
      if (dist(u, Math.abs(v), ul - au * 0.2, av + 0.9) > 1.7 || terrain[t] !== T_GROUND) continue;
      if (fbm(u * 1.7, Math.abs(v) * 1.7, sW + 5, 1) < 0.35) continue;
      res[t] = R_CRYSTAL; amt[t] = clamp(Math.round(RES[R_CRYSTAL].amount * RPR.amount * 1.8), 1, 255); grow[t] = 1; fert[t] = 0;
    }
  }
  // Ground the cliffs cut off from every base becomes crag (by steps over the land, up and down the ramps).
  const seen = new Uint8Array(N), q = [];
  for (const b of m.bases) { const t = b.y * W + b.x; if (!seen[t]) { seen[t] = 1; q.push(t); } }
  for (let h = 0; h < q.length; h++) {
    const a = q[h], i = a % W;
    for (const b of [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W]) {
      if (b < 0 || b >= N || seen[b] || terrain[b] !== T_GROUND) continue;
      const d = elev[a] - elev[b];
      if (d && !(Math.abs(d) === 1 && (ramp[a] || ramp[b]))) continue;
      seen[b] = 1; q.push(b);
    }
  }
  for (let t = 0; t < N; t++) if (terrain[t] === T_GROUND && !seen[t]) { terrain[t] = T_ROCK; res[t] = R_NONE; fert[t] = 0; ramp[t] = 0; }
  // Each dam, and the flood it would let loose.
  const dams = [];
  for (let f = 0; f < np; f++) {
    const base = m.bases[f], tiles = [], gap = [], lake = [], stream = [];
    for (let t = 0; t < N; t++) {
      const i = t % W, j = (t / W) | 0, [u, v] = fr[f](i, j);
      if (K[t] === 3 && of[t] === f) { tiles.push(t); if (Math.abs(v) <= DAM.breach) gap.push(t); }
      if (K[t] === 2 && of[t] === f) { lake.push(t); if (Math.abs(v) <= 1 && u >= ul - au * 0.85) stream.push(t); }
    }
    // (the lake drains toward the dam: the far shore first)
    const far = (t) => { const [u, v] = fr[f](t % W, (t / W) | 0); return dist(u, v, rim, 0); };
    lake.sort((a, b) => far(b) - far(a) || a - b);
    // The flood: open low ground from the gorge down the valley, by steps (4-way), within the fan, short of the base.
    const D = new Float64Array(N).fill(-1), fq = [];
    for (let t = 0; t < N; t++) {
      const [u, v] = fr[f](t % W, (t / W) | 0);
      if (u - rim >= 0.5 && u - rim < 1.5 && Math.abs(v) <= G && terrain[t] !== T_ROCK && !elev[t]) { D[t] = dist(u, v, rim, 0); fq.push(t); }
    }
    const L = Db - rim - 1;
    for (let h = 0; h < fq.length; h++) {
      const a = fq[h], i = a % W;
      for (const b of [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W]) {
        if (b < 0 || b >= N || D[b] >= 0 || terrain[b] === T_ROCK || elev[b] || ramp[b]) continue;
        const bi = b % W, bj = (b / W) | 0, [u, v] = fr[f](bi, bj), du = u - rim;
        if (du < 0.5 || Math.abs(v) > G + 0.5 + du * DAM.spread || dist(u, v, rim, 0) > L || dist(bi, bj, base.x, base.y) < DAM.keep) continue;
        D[b] = dist(u, v, rim, 0); fq.push(b);
      }
    }
    fq.sort((a, b) => D[a] - D[b] || a - b);
    const cl = (Db - rim) * DAM.chan;
    const chan = fq.filter((t) => { const [u, v] = fr[f](t % W, (t / W) | 0), du = u - rim; return (Math.abs(v) <= 1 && du <= cl) || dist(du, v, cl, 0) <= 1.8; });
    const xs = tiles.map((t) => t % W), ys = tiles.map((t) => (t / W) | 0);
    dams.push({
      k: f, hp: DAM.hp, by: 0, mend: 0, hitT: -1e9, hitBy: -1, warn: 0, broke: -1, brokeBy: -1, fi: 0, ri: 0, li: 0,
      x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys),
      tiles, gap, lake, stream, flood: fq, fd: fq.map((t) => Math.round(D[t] * 100)), chan, wet: [],
    });
  }
  m.dam = { v: 1, ver: 0, d: dams };
}

/* ------------------------------------------------------------------ the Hollow */

/**
 * The Hollow (SHAPE_PRESETS hollow; two colonies): the Murmur's cavern lair (LORE.md). Solid rock carved into caverns
 * joined by winding passages, laid out for player 0 (the bottom half) and turned half round onto player 1's: every
 * change is made to a tile and its twin together (put), so both sides are exactly the same.
 *   - A home cavern round each Command Base, under a breach (a shaft of daylight down through the cavern roof).
 *   - A chasm hall between home and the middle, split across by a chasm with one natural rock arch, and a mass of
 *     floating Crystal hanging in the chasm on a raised platform (reached by Ropeway, a sky bridge or a Viaduct).
 *   - A west and an east cavern off the home cavern: a black lake and a slow river in the west one; in the east one,
 *     from Medium up, another mass of floating Crystal. Each leads on to a flank cavern on the middle line, which holds
 *     two contested breaches (one nearer each colony).
 *   - The cathedral in the middle, where the Deep's mound stands in a ring of stone pillars, with Bloom veins and
 *     Crystal round it.
 *   - A side chamber off each side cavern, where robot parts (crates of Alloy and Chips) lie laid out in rows.
 *   - Smooth stone pillars (rock) standing in the caverns, Bloom veins on the floors and along the walls, oil seeps.
 * No stalk groves or fertile soil: nothing grows without light. Every cavern floor is one level; the Crystal masses
 * stand two levels up; the chasms drop away below. No Trade Posts or Uplinks: the Pathfinder never mapped the Hollow
 * (LORE.md). Returns what generateMap does, plus `hollow`: { breaches: [{x, y, r, home}], masses: [{x, y}], nests:
 * [{x, y}] (sites in twin pairs), deep: {x, y}, relics: [{x, y, goods}], pillars: [tile], chambers: [{x, y}] (the side
 * chambers' middles, for their art) }.
 */
function hollowMap(seed, W, H, cfg) {
  const RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const N = W * H, half = Math.floor(H / 2), FLOOR = 1, MASS = 3;
  const terrain = new Uint8Array(N).fill(T_ROCK), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N).fill(FLOOR);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  // What each open tile belongs to (for placing things): 1 home, 2 the chasm hall, 3 a side cavern, 4 a flank cavern,
  // 5 the cathedral, 6 a passage, 7 a side chamber, 8 a floating Crystal mass.
  const kind = new Uint8Array(N), mass = new Uint8Array(N), pillar = new Uint8Array(N);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inner = (i, j) => i >= 1 && j >= 1 && i < W - 1 && j < H - 1;
  const orth = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t + W < N) fn(t + W); };
  const cr = makeRng((seed ^ 0x4011a3) >>> 0), sW = seed * 67 + 5, sV = seed * 71 + 13;
  const ccx = (W - 1) / 2, ccy = (H - 1) / 2, bx = Math.floor(W / 2), by = H - 8, Dy = by - ccy;
  const sz = clamp(cfg.size ?? 1, 0, HOLLOW.nests.length - 1);
  const P = (u, v) => [u * (W - 1), ccy + v * Dy]; // a place on player 0's side: u across (0 west, 1 east), v from the middle line (0) to the base (1)
  // Every change to a tile is made to its twin too (the same spot turned half round, on player 1's side).
  const put = (t, terr, lv, k) => {
    for (const u of [t, mir(t)]) {
      terrain[u] = terr; res[u] = R_NONE; amt[u] = 0;
      if (lv !== undefined) elev[u] = lv;
      if (k !== undefined) kind[u] = k;
    }
  };
  const open = (i, j, k) => {
    if (!inner(i, j)) return;
    const t = id(i, j);
    if (terrain[t] === T_ROCK && !pillar[t]) put(t, T_GROUND, FLOOR, kind[t] || k);
  };
  const wob = (i, j) => fbm(i / 3.2, j / 3.2, sW, 2) - 0.5;
  // A cavern: an ellipse with a ragged edge (`w`: how ragged).
  const blob = (cx, cy, rx, ry, k, w = 0.45) => {
    for (let j = Math.floor(cy - ry - 2); j <= Math.ceil(cy + ry + 2); j++) for (let i = Math.floor(cx - rx - 2); i <= Math.ceil(cx + rx + 2); i++) {
      if (inner(i, j) && Math.sqrt(sq((i - cx) / rx) + sq((j - cy) / ry)) + wob(i, j) * w <= 1) open(i, j, k);
    }
  };
  // A passage: a winding tunnel `w` tiles wide from (x0, y0) to (x1, y1), through rock only.
  const passage = (x0, y0, x1, y1, w) => {
    let x = x0, y = y0;
    const r = w / 2 - 0.01;
    for (let n = 0; n < 400; n++) {
      for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) if (dist2(i, j, x, y) <= r * r + 0.3) open(i, j, 6);
      const d = dist(x, y, x1, y1);
      if (d < 0.6) break;
      const a = datan2(y1 - y, x1 - x) + (cr() - 0.5) * 0.9 * Math.min(1, d / 4);
      x += dcos(a) * 0.6; y += dsin(a) * 0.6;
    }
  };

  // 1) The caverns.
  const homeR = { rx: clamp(W * 0.24, 7.5, 13), ry: clamp(Dy * 0.27, 6, 9) };
  blob(bx, by - 1.5, homeR.rx, homeR.ry, 1);
  for (let j = by - 5; j <= by + 5; j++) for (let i = bx - 5; i <= bx + 5; i++) if (dist2(i, j, bx, by) <= 4.6 * 4.6) open(i, j, 1); // the landing ground
  const rC = clamp(Math.min(W, H) * 0.16, 5.5, 10);
  blob(ccx, ccy, rC, rC, 5, 0.25);
  const hall = { x: P(0.52, 0)[0], y: P(0, 0.47)[1], rx: W * 0.17, ry: clamp(Dy * 0.15, 3.5, 6) };
  blob(hall.x, hall.y, hall.rx, hall.ry, 2, 0.3);
  const west = { x: P(0.17, 0)[0], y: P(0, 0.68)[1], rx: clamp(W * 0.12, 4.2, 8), ry: clamp(Dy * 0.15, 3.6, 6.5) };
  const east = { x: P(0.84, 0)[0], y: P(0, 0.6)[1], rx: clamp(W * 0.11, 4.2, 7.5), ry: clamp(Dy * 0.15, 3.6, 6) };
  blob(west.x, west.y, west.rx, west.ry, 3);
  blob(east.x, east.y, east.rx, east.ry, 3);
  const flank = { x: P(0.15, 0)[0], y: ccy, rx: clamp(W * 0.12, 4.5, 8), ry: Math.max(Dy * 0.26, 6.6) };
  blob(flank.x, flank.y, flank.rx, flank.ry, 4, 0.35); // (and its twin: the east flank)
  const chamberR = 2.3, chambers = [{ x: P(0.08, 0)[0] + 1, y: P(0, 1.02)[1] }, { x: P(0.93, 0)[0] - 1, y: P(0, 0.92)[1] }];
  for (const c of chambers) blob(c.x, c.y, chamberR, chamberR * 0.85, 7, 0.15);

  // 2) The passages between them.
  const pw = W >= 44 ? 3 : 2;
  passage(...P(0.5, 0.72), ...P(0.52, 0.58), pw); // home to the chasm hall
  passage(...P(0.52, 0.36), ...P(0.5, 0.18), pw); // the hall to the cathedral
  passage(...P(0.36, 0.95), west.x + west.rx * 0.5, west.y + west.ry * 0.4, pw); // home to the west cavern
  passage(...P(0.66, 0.9), east.x - east.rx * 0.5, east.y + east.ry * 0.5, pw); // home to the east cavern
  passage(west.x, west.y - west.ry * 0.7, flank.x + 0.5, flank.y + flank.ry * 0.75, 2); // the west cavern to the west flank
  passage(east.x, east.y - east.ry * 0.7, W - 1 - flank.x - 0.5, flank.y + flank.ry * 0.75, 2); // the east cavern to the east flank
  passage(flank.x + flank.rx * 0.6, ccy + 1.5, ccx - rC * 0.7, ccy + 1.5, 2); // the west flank to the cathedral (its twin: the east flank)
  passage(west.x - west.rx * 0.4, west.y + west.ry * 0.6, chambers[0].x, chambers[0].y - 1.5, 2); // to the side chambers
  passage(east.x + east.rx * 0.3, east.y + east.ry * 0.6, chambers[1].x, chambers[1].y - 1.5, 2);

  // 3) The chasm across the hall, with one natural rock arch, and a floating Crystal mass in a wider pocket of it.
  const yc = Math.round(hall.y) - 1, side = cr() < 0.5 ? -1 : 1;
  const archX = Math.round(hall.x + side * hall.rx * (0.35 + cr() * 0.15)), masses = [];
  for (let j = yc; j <= yc + 1; j++) for (let i = 1; i < W - 1; i++) {
    const t = id(i, j);
    if (terrain[t] !== T_GROUND || Math.abs(i - hall.x) > hall.rx + 1.5) continue;
    if (i === archX || i === archX + 1) put(t, T_GROUND, FLOOR, 6); // (the arch: kept clear, like a passage)
    else put(t, T_CHASM, 0, 0);
  }
  // A Crystal mass: a raised platform two levels up, ringed by chasm (a tile of it at least all round).
  const pocket = (mx, my, rx, ry, crx, cry) => {
    for (let j = Math.floor(my - ry - 1); j <= Math.ceil(my + ry + 1); j++) for (let i = Math.floor(mx - rx - 1); i <= Math.ceil(mx + rx + 1); i++) {
      if (!inner(i, j) || pillar[id(i, j)]) continue;
      const t = id(i, j), dp = Math.sqrt(sq((i - mx) / rx) + sq((j - my) / ry)) + wob(i, j) * 0.2;
      if (dp > 1) continue;
      if (sq((i - mx) / crx) + sq((j - my) / cry) <= 1) { put(t, T_GROUND, MASS, 8); mass[t] = mass[mir(t)] = 1; } else put(t, T_CHASM, 0, 0);
    }
    // Wear the platform back from anything it touches but chasm, so it stands clear.
    for (let pass = 0; pass < 2; pass++) for (let t = 0; t < N; t++) {
      if (!mass[t]) continue;
      let clear = true;
      orth(t, (u) => { if (!mass[u] && terrain[u] !== T_CHASM) clear = false; });
      if (!clear) { put(t, T_CHASM, 0, 0); mass[t] = mass[mir(t)] = 0; }
    }
    masses.push({ x: mx, y: my });
  };
  pocket(Math.round(hall.x - side * hall.rx * 0.45), yc + 0.5, 4.3, 3.3, 2.7, 2.0);
  if (sz >= 1) pocket(Math.round(east.x + east.rx * 0.25), Math.round(east.y - 0.5), 3.9, 3.1, 2.4, 1.8);

  // 4) A black lake in the west cavern, fed by a slow river from the wall.
  const lake = { x: west.x - west.rx * 0.35, y: west.y - 0.3, r: clamp(west.rx * 0.38, 1.8, 3) };
  const lakeTiles = [];
  for (let j = Math.floor(lake.y - lake.r - 1); j <= Math.ceil(lake.y + lake.r + 1); j++) for (let i = Math.floor(lake.x - lake.r - 1); i <= Math.ceil(lake.x + lake.r + 1); i++) {
    const t = id(i, j);
    if (inner(i, j) && terrain[t] === T_GROUND && kind[t] === 3 && dist(i, j, lake.x, lake.y) + wob(i, j) * 0.8 <= lake.r) lakeTiles.push(t);
  }
  lakeTiles.sort((a, b) => dist2(a % W, (a / W) | 0, lake.x, lake.y) - dist2(b % W, (b / W) | 0, lake.x, lake.y) || a - b);
  lakeTiles.splice(SEA_MIN - 10); // (the lake's middle, and room left for its river)
  {
    let x = lake.x, y = lake.y - lake.r, a = -Math.PI / 2 - 0.5 - cr() * 0.4;
    for (let n = 0; n < 40; n++) {
      a += (cr() - 0.5) * 0.5;
      x += dcos(a) * 0.5; y += dsin(a) * 0.5;
      const i = Math.round(x), j = Math.round(y), t = id(i, j);
      if (!inner(i, j) || terrain[t] !== T_GROUND || kind[t] === 6) break;
      if (!lakeTiles.includes(t)) lakeTiles.push(t);
    }
  }
  // (Far too small for ships: the lake and its river together stay well under SEA_MIN.)
  lakeTiles.splice(SEA_MIN - 6);
  for (const t of lakeTiles) put(t, T_WATER, FLOOR, 0);

  // 5) Make sure every floor is joined to every other (a passage can miss its cavern, a pocket or the lake can cut a
  //    sliver off): a sliver is filled in, and any bigger area the base can't walk to gets the cheapest way through
  //    from the ground it can (through rock or water, over a chasm only if nothing else will do, never a mass).
  const floorOk = (t) => terrain[t] === T_GROUND && !mass[t];
  const flood = () => {
    const seen = new Uint8Array(N), q = [id(bx, by)];
    seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!seen[u] && floorOk(u)) { seen[u] = 1; q.push(u); } });
    return seen;
  };
  const joinAll = () => {
    for (let pass = 0; pass < 24; pass++) {
      const seen = flood();
      let lost = -1;
      for (let t = 0; t < N && lost < 0; t++) if (floorOk(t) && !seen[t]) lost = t;
      if (lost < 0) break;
      const area = [lost], inA = new Uint8Array(N);
      inA[lost] = 1;
      for (let h = 0; h < area.length; h++) orth(area[h], (u) => { if (!inA[u] && floorOk(u)) { inA[u] = 1; area.push(u); } });
      if (area.length < 10) { for (const t of area) put(t, T_ROCK, FLOOR, 0); continue; }
      const cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), heap = new MinHeap();
      for (let t = 0; t < N; t++) if (seen[t]) { cost[t] = 0; heap.push(t, 0); }
      while (heap.size) {
        const t = heap.pop();
        if (inA[t]) { for (let u = t; u >= 0 && !seen[u]; u = from[u]) if (!floorOk(u)) put(u, T_GROUND, FLOOR, terrain[u] === T_WATER ? 3 : 6); break; }
        orth(t, (u) => {
          if (mass[u] || pillar[u] || !inner(u % W, (u / W) | 0)) return;
          const c = cost[t] + (floorOk(u) ? 0.1 : terrain[u] === T_CHASM ? 40 : terrain[u] === T_WATER ? 5 : 3);
          if (c < cost[u]) { cost[u] = c; from[u] = t; heap.push(u, c); }
        });
      }
    }
  };
  joinAll();

  // 6) The breaches: one over each Command Base, and two in each flank cavern (the lower one in each laid on player 0's
  //    side, with its twin, the upper one in the other flank).
  const breaches = [], off = Math.max(3.2, flank.ry * 0.45);
  breaches.push({ x: bx, y: by, r: HOLLOW.breach.home, home: true }, { x: W - 1 - bx, y: H - 1 - by, r: HOLLOW.breach.home, home: true });
  for (const fx of [flank.x, W - 1 - flank.x]) {
    const x = Math.round(fx + (fx < ccx ? 0.5 : -0.5)), y = Math.round(ccy + off);
    for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) open(i, j, 4);
    breaches.push({ x, y, r: HOLLOW.breach.open }, { x: W - 1 - x, y: H - 1 - y, r: HOLLOW.breach.open });
  }
  const inBreach = (i, j, pad) => breaches.some((b) => dist2(i, j, b.x, b.y) <= sq(b.r + pad));
  const deep = { x: bx, y: half };
  joinAll(); // (what that opened is joined up too)

  // 7) Stone pillars, worn smooth: a ring of them round the Deep's mound, and some in the caverns (more on rougher
  //    Terrain). A pillar stands alone, with open floor all round it, so it never closes a way.
  const freeRound = (t) => {
    const i = t % W, j = (t / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const u = id(i + di, j + dj);
      if (!inner(i + di, j + dj) || terrain[u] !== T_GROUND || mass[u] || pillar[u] || kind[u] === 6) return false;
    }
    return true;
  };
  const addPillar = (i, j) => {
    const t = id(i, j);
    if (!inner(i, j) || !freeRound(t) || dist(i, j, ccx, ccy) < 2.5 || inBreach(i, j, 1.5)) return false;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (inner(i + di, j + dj) && pillar[id(i + di, j + dj)]) return false;
    put(t, T_ROCK, FLOOR, 0);
    pillar[t] = pillar[mir(t)] = 1;
    return true;
  };
  for (let k = 0; k < 4; k++) { const a = (k + 0.5) * (Math.PI / 4); addPillar(Math.round(ccx + dcos(a) * rC * 0.62), Math.round(ccy + dsin(a) * rC * 0.62)); }
  const per = [0.4, 0.7, 1, 1.4, 1.8][cfg.rough ?? DEFAULT_ROUGH] * (W * H) / (46 * 70);
  for (let k = 0, made = 0, want = Math.round(9 * per); k < 600 && made < want; k++) {
    const i = 2 + Math.floor(cr() * (W - 4)), j = half + Math.floor(cr() * (H - half - 2)), t = id(i, j);
    if (kind[t] === 6 || kind[t] === 7 || dist(i, j, bx, by) < 6) continue;
    if (addPillar(i, j)) made++;
  }

  // 8) Resources: no stalk groves or fertile soil, nothing grows down here. Bloom veins (Fiber) on the cavern floors
  //    and along the walls; Ore, Crystal, boulders and oil seeps (the only Fuel) in fields; the richest Crystal on the
  //    floating masses.
  const free = (t) => terrain[t] === T_GROUND && !res[t] && !mass[t] && kind[t] !== 6;
  // A field of `type` round (x, y); with `min`, at least that many tiles of it (topped up on the free floor nearest it,
  // where the cavern's edge cut the field short).
  const stamp = (x, y, rad, type, fill, ok, min = 0) => {
    let n = 0;
    const can = (t) => (ok ? ok(t) : free(t)) && dist2(t % W, (t / W) | 0, bx, by) >= 6.5;
    for (let j = Math.floor(y - rad); j <= Math.ceil(y + rad); j++) for (let i = Math.floor(x - rad); i <= Math.ceil(x + rad); i++) {
      if (!inner(i, j) || dist2(i, j, x, y) > rad * rad) continue;
      const t = id(i, j);
      if (cr() >= fill || !can(t)) continue;
      for (const u of [t, mir(t)]) res[u] = type;
      n++;
    }
    if (n >= min) return;
    const near = [];
    for (let j = Math.floor(y - 6); j <= Math.ceil(y + 6); j++) for (let i = Math.floor(x - 6); i <= Math.ceil(x + 6); i++) if (inner(i, j) && j >= half && can(id(i, j))) near.push(id(i, j));
    near.sort((a, b) => dist2(a % W, (a / W) | 0, x, y) - dist2(b % W, (b / W) | 0, x, y) || a - b);
    for (const t of near) { if (n >= min) break; for (const u of [t, mir(t)]) res[u] = type; n++; }
  };
  // Home: two vein patches, Ore, Crystal, two boulder fields and an oil seep.
  stamp(bx - 6, by - 2, 1.8, R_VEIN, 0.85, null, 5);
  stamp(bx + 5.5, by + 2.5, 1.5, R_VEIN, 0.85, null, 3);
  stamp(bx - 4, by - 5.5, 1.35, R_ORE, 0.9, null, 3);
  stamp(bx + 4, by - 5.5, 1.3, R_CRYSTAL, 0.9, null, 3);
  stamp(bx + 6.5, by - 1.5, 1.6, R_BOULDER, 0.8, null, 3);
  stamp(bx - 2.5, by + 4.2, 1.1, R_BOULDER, 0.8);
  stamp(bx - 7, by + 2.5, 1.3, R_OIL, 0.95, null, 3); // (the only Fuel down here: a good seep by every base)
  // The chasm hall: boulders and veins on the near side, Ore and Crystal across the chasm.
  stamp(hall.x - side * hall.rx * 0.1, hall.y + hall.ry * 0.55, 1.5, R_BOULDER, 0.8);
  stamp(hall.x + side * hall.rx * 0.7, hall.y + hall.ry * 0.45, 1.3, R_VEIN, 0.85);
  stamp(hall.x + side * hall.rx * 0.65, hall.y - hall.ry * 0.6, 1.4, R_ORE, 0.85);
  stamp(hall.x - side * hall.rx * 0.2, hall.y - hall.ry * 0.65, 1.2, R_CRYSTAL, 0.85);
  // The side caverns.
  stamp(west.x + west.rx * 0.3, west.y + west.ry * 0.25, 1.9, R_VEIN, 0.85);
  stamp(west.x + west.rx * 0.35, west.y - west.ry * 0.45, 1.4, R_BOULDER, 0.8);
  stamp(west.x - west.rx * 0.2, west.y + west.ry * 0.6, 1.2, R_ORE, 0.85);
  stamp(east.x - east.rx * 0.45, east.y - east.ry * 0.2, 1.3, R_OIL, 0.9);
  stamp(east.x - east.rx * 0.2, east.y + east.ry * 0.55, 1.6, R_VEIN, 0.85);
  stamp(east.x + east.rx * 0.45, east.y + east.ry * 0.45, 1.2, R_ORE, 0.85);
  // The flank caverns (each lower half, and so by the turn each upper one): rich fields, contested.
  for (const s of [-1, 1]) {
    const fx = s < 0 ? flank.x : W - 1 - flank.x, inw = s < 0 ? 1 : -1;
    stamp(fx - inw * flank.rx * 0.45, ccy + flank.ry * 0.75, 1.3, s < 0 ? R_ORE : R_CRYSTAL, 0.85);
    stamp(fx + inw * flank.rx * 0.55, ccy + off + 0.5, 1.2, s < 0 ? R_OIL : R_VEIN, 0.9);
    stamp(fx + inw * flank.rx * 0.5, ccy + 0.6, 1.25, s < 0 ? R_VEIN : R_ORE, 0.85);
  }
  // The cathedral: the Deep's hoard of Crystal spires and Bloom round its mound.
  for (let k = 0; k < 3; k++) {
    const a = 0.35 + k * 1.2;
    stamp(ccx + dcos(a) * rC * 0.4, ccy + dsin(a) * rC * 0.4, 1.0, k === 1 ? R_VEIN : R_CRYSTAL, 0.8, (t) => free(t) && dist(t % W, (t / W) | 0, deep.x, deep.y) >= 2.2);
  }
  // Bloom on the walls: veins along the cavern edges, away from home.
  for (let t = half * W; t < N; t++) {
    const i = t % W, j = (t / W) | 0;
    if (!free(t) || kind[t] === 1 || kind[t] === 7 || inBreach(i, j, 0.5) || dist(i, j, bx, by) < 9) continue;
    let wall = false;
    orth(t, (u) => { if (terrain[u] === T_ROCK && !pillar[u]) wall = true; });
    if (wall && hash2(i, j, sV) < 0.16) for (const u of [t, mir(t)]) res[u] = R_VEIN;
  }
  // The floating masses: the richest Crystal, on the far half of each platform (the near half, toward the middle of
  // the map, is left clear for a Ropeway's far station and a Crystal Tap).
  for (const m of masses) {
    const tiles = [];
    for (let t = half * W; t < N; t++) if (mass[t] && Math.abs((t % W) - m.x) + Math.abs(((t / W) | 0) - m.y) <= 6) tiles.push(t);
    const far = (t) => { const i = t % W, j = (t / W) | 0; return (i - m.x) * (m.x - ccx) + (j - m.y) * (m.y - ccy) * 0.6 + hash2(i, j, sV + 3) * 0.5; };
    tiles.sort((a, b) => far(b) - far(a) || a - b);
    for (const t of tiles.slice(0, Math.min(tiles.length - 3, Math.max(5, Math.round(tiles.length * 0.6))))) for (const u of [t, mir(t)]) res[u] = R_CRYSTAL;
  }
  if (cfg.nuke) {
    let placed = 0;
    for (let k = 0; k < 400 && placed < Math.ceil(URANIUM_DEPOSITS / 2); k++) {
      const i = 2 + Math.floor(cr() * (W - 4)), j = half + 1 + Math.floor(cr() * (H - half - 3)), t = id(i, j);
      if (!free(t) || kind[t] === 1 || dist(i, j, bx, by) < 12 || inBreach(i, j, 0.5)) continue;
      for (const u of [t, mir(t)]) res[u] = R_URANIUM;
      placed++;
    }
  }
  // Small maps: a second seep on the other side of home. Their side caverns are too cramped for more oil within reach,
  // so with the one seep by home each colony was slow to get its Fuel going. (Last, so nothing above moves.)
  if (sz === 0) stamp(bx + 4, by - 4, 0.5, R_OIL, 1, null, 3); // (three tiles, as the first: one here and the two free tiles nearest)
  // How much each holds: richer out toward the middle (as on every map), the masses' Crystal HOLLOW.crystal times more.
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) {
    if (!res[t]) continue;
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    const rich = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1;
    // The larger caverns have more distance to supply, while their authored Ore and Oil clusters stay few.
    const reserves = sz >= IMMENSE_SIZE && (res[t] === R_ORE || res[t] === R_OIL) ? 1.5 : 1;
    amt[t] = clamp(Math.round(RES[res[t]].amount * (res[t] === R_URANIUM ? 1 : RPR.amount) * rich * reserves * (mass[t] ? HOLLOW.crystal : 1)), 1, 255);
  }

  // 9) The Murmur's nest sites (the nests themselves go down with the Murmur: see placeNests): the Deep's mound in the
  //    middle of the cathedral, and HOLLOW.nests on each side, out in the caverns, each with its twin.
  const nests = [];
  {
    const want = HOLLOW.nests[sz], cands = [];
    for (let t = half * W; t < N; t++) {
      const i = t % W, j = (t / W) | 0;
      if (!free(t) || ![2, 3, 4, 5, 7].includes(kind[t])) continue;
      if (dist(i, j, bx, by) < Math.min(16, Dy * 0.72) || dist(i, j, W - 1 - bx, H - 1 - by) < 12 || dist(i, j, deep.x, deep.y) < 5 || inBreach(i, j, 1.5)) continue;
      // (Not by a floating Crystal mass: its guards would keep every colony's gatherers off it for good.)
      if (masses.some((m) => dist(m.x, m.y, i, j) < 9 || dist(W - 1 - m.x, H - 1 - m.y, i, j) < 9)) continue;
      let room = 0;
      orth(t, (u) => { if (terrain[u] === T_GROUND && !res[u]) room++; });
      if (room < 3) continue;
      cands.push({ i, j, h: hash2(i, j, (seed ^ 0x6e35) >>> 0) });
    }
    cands.sort((a, b) => a.h - b.h);
    for (const apart of [8, 7, 6, 5]) {
      for (const c of cands) {
        if (nests.length >= want * 2) break;
        const tw = { x: W - 1 - c.i, y: H - 1 - c.j };
        if (dist(c.i, c.j, tw.x, tw.y) < apart || nests.some((n) => dist(n.x, n.y, c.i, c.j) < apart || dist(n.x, n.y, tw.x, tw.y) < apart)) continue;
        nests.push({ x: c.i, y: c.j }, tw);
      }
      if (nests.length >= want * 2) break;
    }
  }

  // 10) The side chambers' rows of robot parts: crates of Alloy (and some Chips) in two rows of three.
  const relics = [];
  for (const c of chambers) {
    const ci = Math.round(c.x), cj = Math.round(c.y);
    for (let r = 0; r < 2; r++) for (let k = -1; k <= 1; k++) {
      const i = ci + k, j = cj - 1 + r * 2, t = id(i, j);
      if (!inner(i, j) || terrain[t] !== T_GROUND || res[t]) continue;
      const chip = (k + r) % 3 === 0, R0 = chip ? HOLLOW.relics.chip : HOLLOW.relics.alloy;
      const n = R0[0] + Math.floor(hash2(i, j, seed + 17) * (R0[1] - R0[0] + 1)), g = chip ? 'chip' : 'alloy';
      relics.push({ x: i, y: j, goods: { [g]: n } }, { x: W - 1 - i, y: H - 1 - j, goods: { [g]: n } });
    }
  }
  const pillars = [];
  for (let t = 0; t < N; t++) if (pillar[t]) pillars.push(t);
  return {
    terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    hollow: { breaches, masses: masses.flatMap((m) => [{ x: Math.round(m.x), y: Math.round(m.y) }, { x: W - 1 - Math.round(m.x), y: H - 1 - Math.round(m.y) }]), nests, deep, relics, pillars,
      chambers: chambers.flatMap((c) => [{ x: Math.round(c.x), y: Math.round(c.y) }, { x: W - 1 - Math.round(c.x), y: H - 1 - Math.round(c.y) }]) },
  };
}

/* ------------------------------------------------------------------ The Ring */

/**
 * The Ring (SHAPE_PRESETS asteroids, RING in defs.js): two colonies on asteroids in open space. Its own generator, called by
 * generateMap first thing, because everything is laid out round the rocks and nothing is the usual noise. Point-symmetric
 * (every tile is made to its twin, the same spot turned half round), the noise read at each tile's canonical place, so
 * both colonies get exactly the same.
 *   - A home asteroid at each end (player 0's at the bottom), a rich rock at the middle of the map (its own twin), and
 *     between them a chain of stepping stones along the middle line, the empty space between neighbours RING.gap wide
 *     (a Viaduct spans one more than that, and every rock has a rim tile to start or land it on: the rim is kept clear).
 *   - Resource rocks (flank rocks) beside the stones where the map is wide enough: Ore, Crystal, Stone and oil, each
 *     joined by a short span to the stone or the home rock beside it.
 *   - The space is T_CHASM that bridgeable() and the road code refuse (voidTile): nothing crosses or is built on it. The
 *     rocks are flat ground, level 0, with a few crags.
 *   - Resources: the standard colony's starter fields on the home asteroid (the same offsets from the Command Base), the
 *     richer fields out beyond it, more oil than a standard map has (RING.oil: seeps on the home rock, each resource rock
 *     and the middle one), Stone topped up to RING.stone, Ore, Crystal, Stalk and Stone RING.mul richer (small rocks, few
 *     fields), and richer toward the middle as everywhere.
 * Returns what generateMap does, with `ring`: { rocks: [{ x, y, rx, ry, kind }] } (the nominal rocks, twins too, for tests).
 */
function ringMap(seed, W, H, cfg) {
  const RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], TPR = TERRAIN_PRESETS[cfg.rough ?? DEFAULT_ROUGH];
  const N = W * H, half = Math.floor(H / 2), ccx = (W - 1) / 2, ccy = (H - 1) / 2;
  const terrain = new Uint8Array(N).fill(T_CHASM), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t;
  const orth = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t + W < N) fn(t + W); };
  const rng = makeRng((seed ^ 0x2b7e15) >>> 0), sO = seed * 29 + 41, sH = seed * 7 + 11;
  const dens = RPR.density, stampDens = clamp(dens, 0.7, 1.15);
  // 1) The rocks, laid out for player 0's half (the bottom) and turned onto the other. Rows from the bottom: the home
  //    asteroid, space, stepping stones with space between, the middle rock.
  const homeRy = clamp(Math.round(W * 0.2), 9, 13), homeRx = clamp(W * 0.33, 10.5, 17);
  const homeY = H - 2.5 - homeRy, bx = Math.floor(W / 2), by = Math.round(homeY + 1.5);
  const midRx = clamp(W * 0.2, 7, 11), midRy = clamp(H * 0.06, 4.5, 8);
  const yH = homeY - homeRy, yM = ccy + midRy, D = yH - yM; // the rows between the home's top edge and the middle rock's bottom edge
  const [gLo, gHi] = RING.gap;
  let plan = null;
  for (let n = 0; n <= 8 && !plan; n++) {
    for (const rs of n ? [5.5, 5, 4.5, 4, 3.6, 3.3] : [0]) {
      const g = (D - 2 * rs * n) / (n + 1);
      if (g >= gLo - 0.1 && g <= gHi + 0.3) { plan = { n, rs, g }; break; }
    }
  }
  if (!plan) { const n = Math.max(0, Math.round(D / 11)); plan = { n, rs: 4.5, g: Math.max(2.5, (D - 9 * n) / (n + 1)) }; }
  const twin = (o) => ({ ...o, x: W - 1 - o.x, y: H - 1 - o.y });
  const rocks = [{ x: ccx, y: homeY, rx: homeRx, ry: homeRy, kind: 'home' }];
  const mid = { x: ccx, y: ccy, rx: midRx, ry: midRy, kind: 'mid' };
  const edgeD = (o, x, y) => (Math.sqrt(sq((x - o.x) / o.rx) + sq((y - o.y) / o.ry)) - 1) * Math.min(o.rx, o.ry);
  // The empty space between two rocks (about): the nearest two points of their outlines.
  const outline = (o) => { const pts = []; for (let k = 0; k < 40; k++) { const an = (k / 40) * Math.PI * 2; pts.push([o.x + dcos(an) * o.rx, o.y + dsin(an) * o.ry]); } return pts; };
  const spaceBetween = (a, b) => { const pa = outline(a), pb = outline(b); let m = Infinity; for (const p of pa) for (const q of pb) m = Math.min(m, dist(p[0], p[1], q[0], q[1])); return m; };
  for (let k = 0; k < plan.n; k++) {
    const rs = plan.rs, y = yM + plan.g * (k + 1) + 2 * rs * k + rs, x = ccx + (k % 2 ? 1 : -1) * Math.min(1.6, rs * 0.3);
    rocks.push({ x, y, rx: rs * 1.25, ry: rs, kind: 'stone', k });
  }
  // The side rocks: a resource rock to each side of the middle one on the middle row (the same distance from both colonies: where the
  // Trade Posts go). Both are laid out here and stamped, as the middle rock is: every other rock's twin is made from the bottom half.
  const sides = [];
  if (W >= 40) {
    for (const s of [-1, 1]) {
      const avail = s < 0 ? mid.x - mid.rx - 2.5 : W - 1 - (mid.x + mid.rx) - 2.5, rx = Math.min(5.5, (avail - plan.g) / 2);
      if (rx < 3.2) continue;
      sides.push({ x: mid.x + s * (mid.rx + plan.g + rx), y: ccy, rx, ry: Math.min(rx * 0.9, 4.8), kind: 'side', k: s });
    }
  }
  // The resource rocks beside the stones, to either side: as big as the room out to the map's edge allows (at most the stone's size),
  // their space to the stone `g` and to the home rock at least the least gap.
  if (W >= 40) {
    for (const st of rocks.filter((o) => o.kind === 'stone')) {
      for (const s of [-1, 1]) {
        const avail = s < 0 ? st.x - st.rx - 2.5 : W - 1 - (st.x + st.rx) - 2.5, rx = Math.min(5.8, (avail - plan.g) / 2);
        if (rx < 3.2) continue;
        const ry = Math.min(rx * 0.85, plan.rs * 1.05);
        // (Beside the stone, then a little nearer the middle if the home rock crowds it.)
        for (let d = 0; d <= 6; d += 1) {
          const o = { x: st.x + s * (st.rx + plan.g + rx), y: st.y - d, rx, ry, kind: 'flank', k: st.k }, o2 = twin(o);
          const rest = [mid, ...sides, ...rocks, ...rocks.map(twin)];
          if (rest.every((r) => spaceBetween(r, o) >= gLo) && spaceBetween(o2, o) >= gLo) { rocks.push(o); break; }
        }
      }
    }
  }
  const all = [mid, ...sides, ...rocks, ...rocks.map(twin)];
  // 2) The land: each tile belongs to the rock it is nearest, wobbling the outline; every other rock stays a gap away.
  const gapMin = Math.max(2, gLo - 1.2);
  for (let t = 0; t < N; t++) {
    const i = t % W, j = (t / W) | 0, m = Math.min(t, mir(t)), mi = m % W, mj = (m / W) | 0;
    const wob = (fbm(mi / 4, mj / 4, sO, 2) - 0.5) * 3;
    let k = -1, best = Infinity;
    for (let n = 0; n < all.length; n++) { const d = edgeD(all[n], i, j) - wob; if (d < best) { best = d; k = n; } }
    if (best > 0 || i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
    let clear = true;
    for (let n = 0; n < all.length && clear; n++) if (n !== k && edgeD(all[n], i, j) < gapMin) clear = false;
    if (clear) terrain[t] = T_GROUND;
  }
  // Specks the wobble cut off from their rock go back to space.
  {
    const lab = new Int32Array(N).fill(-1);
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_GROUND || lab[t] >= 0) continue;
      const q = [t];
      lab[t] = t;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (lab[u] < 0 && terrain[u] === T_GROUND) { lab[u] = t; q.push(u); } });
      if (q.length < 14) for (const u of q) terrain[u] = T_CHASM;
    }
  }
  // The rim: ground with space beside it. Kept clear (no deposit, crag or fertile soil), so a Viaduct can start or land on any of it.
  const rim = new Uint8Array(N);
  const markRim = () => { rim.fill(0); for (let t = 0; t < N; t++) if (terrain[t] !== T_CHASM) { const i = t % W, j = (t / W) | 0; if (i === 0 || j === 0 || i === W - 1 || j === H - 1) { rim[t] = 1; continue; } orth(t, (u) => { if (terrain[u] === T_CHASM) rim[t] = 1; }); } };
  markRim();
  const near = new Uint8Array(N); // (rim, or beside it)
  for (let t = 0; t < N; t++) if (rim[t]) { near[t] = 1; orth(t, (u) => { near[u] = 1; }); }
  // The middle of the middle rock and of every stepping stone stays bare, open ground (5 × 5): a Trade Post or an Uplink can stand there.
  const bare = new Uint8Array(N);
  for (const o of [mid, ...sides, ...rocks.filter((r) => r.kind === 'stone')]) {
    for (let j = Math.round(o.y) - 2; j <= Math.round(o.y) + 2; j++) for (let i = Math.round(o.x) - 2; i <= Math.round(o.x) + 2; i++) if (i >= 0 && j >= 0 && i < W && j < H) bare[id(i, j)] = bare[mir(id(i, j))] = 1; // (each tile and its twin: rounding a twin's centre can differ by one)
  }
  // A few crags, away from the rim, the middle and the bases.
  for (let t = 0; t < N; t++) {
    if (terrain[t] !== T_GROUND || near[t] || bare[t]) continue;
    const i = t % W, j = (t / W) | 0, m = Math.min(t, mir(t)), mi = m % W, mj = (m / W) | 0;
    if (dist2(i, j, bx, by) < 100 || dist2(i, j, W - 1 - bx, H - 1 - by) < 100 || dist2(i, j, ccx, ccy) < 20) continue;
    if (fbm(mi / 6.5, mj / 6.5, sH, 3) > TPR.rock + 0.05) terrain[t] = T_ROCK;
  }
  // 3) The resources. Every tile is made to its twin as well, so the map is the same turned half round.
  const free = (t) => terrain[t] === T_GROUND && !rim[t] && !res[t] && !fert[t] && !bare[t];
  const stamp = (x, y, rad, type, fill) => {
    for (let j = Math.max(half, Math.floor(y - rad)); j <= Math.min(H - 2, Math.ceil(y + rad)); j++) {
      for (let i = Math.max(1, Math.floor(x - rad)); i <= Math.min(W - 2, Math.ceil(x + rad)); i++) {
        const d2 = dist2(i, j, x, y), t = id(i, j);
        if (d2 > rad * rad || !free(t)) continue;
        if (rng() >= fill * (1 - 0.45 * d2 / (rad * rad + 0.01))) continue;
        for (const u of [t, mir(t)]) { if (type === 'fert') { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; } }
      }
    }
  };
  // An oil field: the `k` free tiles nearest (x, y) become seeps (always as many: Fuel on every rock).
  const oil = (x, y, k) => {
    const c = [];
    for (let j = Math.max(half, Math.floor(y - 3)); j <= Math.min(H - 2, Math.ceil(y + 3)); j++) for (let i = Math.max(1, Math.floor(x - 3)); i <= Math.min(W - 2, Math.ceil(x + 3)); i++) { const t = id(i, j); if (free(t)) c.push([dist2(i, j, x, y), t]); }
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of c.slice(0, k)) for (const u of [t, mir(t)]) res[u] = R_OIL;
  };
  // A field sure of its size (as orbitalMap's): the stamp, then, where the rim or the asteroid's edge took part of it, the free
  // tiles nearest its middle (within 4 tiles, else 6) until it holds `min` (RING.field).
  const field = (x, y, rad, type, fill, min) => {
    stamp(x, y, rad, type, fill);
    for (const R of [4, 6]) {
      let have = 0;
      const c = [];
      for (let j = Math.max(half, Math.floor(y - R)); j <= Math.min(H - 2, Math.ceil(y + R)); j++) {
        for (let i = Math.max(1, Math.floor(x - R)); i <= Math.min(W - 2, Math.ceil(x + R)); i++) {
          const t = id(i, j), d2 = dist2(i, j, x, y);
          if (d2 > R * R) continue;
          if (res[t] === type) have++; else if (free(t)) c.push([d2, t]);
        }
      }
      c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (let k = 0; k < c.length && have < min; k++, have++) for (const u of [c[k][1], mir(c[k][1])]) { res[u] = type; fert[u] = 0; }
      if (have >= min) return;
    }
  };
  // The landing zone: open ground (no crags, no deposits) round each Command Base.
  for (let j = by - 4; j <= by + 4; j++) for (let i = bx - 4; i <= bx + 4; i++) { const t = id(i, j); if (terrain[t] === T_ROCK) for (const u of [t, mir(t)]) terrain[u] = T_GROUND; }
  // The home asteroid: the standard colony's starter fields, then the richer ones out beyond, and oil. The Ore and Crystal fields
  // each hold at least RING.field tiles (the asteroid's edge can cut a plain stamp down to a tile).
  stamp(bx - 6, by - 2, 2.5, R_STALK, 0.85 * stampDens);
  stamp(bx - 4, by + 4, 1.4, R_STALK, 0.8 * stampDens);
  stamp(bx + 6, by, 1.8, R_BOULDER, 0.8 * stampDens);
  field(bx - 4, by - 5, 1.3, R_ORE, 0.9 * stampDens, RING.field);
  field(bx + 4, by - 5, 1.3, R_CRYSTAL, 0.9 * stampDens, RING.field);
  stamp(bx + 2, by + 4, 1.2, R_BOULDER, 0.7 * stampDens);
  stamp(bx - 1, by - 6.5, 2.0, 'fert', 0.85);
  field(bx + 9, by - 3.5, 1.6, R_ORE, 0.8 * stampDens, RING.field);
  field(bx - 10, by + 2.5, 1.5, R_CRYSTAL, 0.8 * stampDens, RING.field);
  for (const [dx, dy] of [[7.5, 4.5], [-9, -4], [8, -8]].slice(0, RING.oil.home)) oil(bx + dx, by + dy, 4);
  stamp(bx - 8, by + 6, 1.4, R_BOULDER, 0.75 * stampDens);
  // The middle rock, in the bottom half (the top half is its twin): ore, crystal and oil round a clear centre for the Trade Post.
  const mp = (u, v) => [mid.x + u * mid.rx, mid.y + v * mid.ry];
  stamp(...mp(-0.55, 0.5), 1.6, R_ORE, 0.85);
  stamp(...mp(0.55, 0.5), 1.4, R_CRYSTAL, 0.85);
  for (const [u, v] of [[-0.12, 0.72], [0.78, 0.18]].slice(0, RING.oil.mid)) oil(...mp(u, v), 3);
  stamp(...mp(-0.8, 0.12), 1.3, R_BOULDER, 0.8);
  // The stepping stones and resource rocks of player 0's half: stone on every stone (Cement for the next span), the rest on the rocks beside.
  for (const o of [...sides, ...rocks]) {
    const at = (u, v) => [o.x + u * o.rx, o.y + v * o.ry];
    if (o.kind === 'side') {
      stamp(...at(-0.45 * o.k, 0.5), 1.6, o.k < 0 ? R_ORE : R_CRYSTAL, 0.85);
      stamp(...at(0.5 * o.k, 0.55), 1.3, R_BOULDER, 0.8);
      for (let n = 0; n < RING.oil.rock; n++) oil(...at(0, n ? 0.85 : 0.6), 3);
    } else if (o.kind === 'stone') {
      stamp(...at(0, 0.05), 1.7, R_BOULDER, 0.8);
      if (o.k % 2) stamp(...at(-0.3, -0.35), 1.2, R_CRYSTAL, 0.85); else stamp(...at(0.3, -0.35), 1.3, R_ORE, 0.85);
    } else if (o.kind === 'flank') {
      stamp(...at(-0.3, -0.2), 1.7, o.k % 2 ? R_CRYSTAL : R_ORE, 0.85);
      stamp(...at(0.3, 0.3), 1.4, o.k % 2 ? R_ORE : R_CRYSTAL, 0.85);
      for (let n = 0; n < RING.oil.rock; n++) oil(...at(n ? 0.5 : 0, 0.62), 3);
      stamp(...at(0.35, -0.5), 1.3, R_BOULDER, 0.8);
    }
  }
  if (cfg.nuke) {
    let placed = 0;
    for (let tries = 0; tries < 600 && placed < Math.ceil(URANIUM_DEPOSITS / 2); tries++) {
      const i = 2 + Math.floor(rng() * (W - 4)), j = half + 1 + Math.floor(rng() * (H - half - 3)), t = id(i, j);
      if (!free(t) || dist(i, j, bx, by) < 12) continue;
      for (const u of [t, mir(t)]) res[u] = R_URANIUM;
      placed++;
    }
  }
  // Stone: each home asteroid is topped up to RING.stone (Cement comes from Stone alone, and every span costs Cement).
  {
    const per = clamp(Math.round(RES[R_BOULDER].amount * RPR.amount * RING.mul), 1, 255), target = Math.round(RING.stone * RPR.amount);
    const b0 = id(bx, by), land = new Uint8Array(N), q = [b0];
    land[b0] = 1;
    for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!land[u] && terrain[u] !== T_CHASM) { land[u] = 1; q.push(u); } });
    let have = 0;
    for (const t of q) if (res[t] === R_BOULDER) have += per;
    const spots = q.filter((t) => free(t) && dist((t % W), (t / W) | 0, bx, by) >= 4.5)
      .sort((a, c) => (dist2(a % W, (a / W) | 0, bx + 3, by + 7) - dist2(c % W, (c / W) | 0, bx + 3, by + 7)) || a - c);
    for (let k = 0; k < spots.length && have < target; k++) { for (const u of [spots[k], mir(spots[k])]) res[u] = R_BOULDER; have += per; }
  }
  // 4) The rim and the Command Base's ground stay clear.
  for (let t = 0; t < N; t++) {
    if (rim[t]) { if (terrain[t] === T_ROCK) terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; }
    if (terrain[t] !== T_GROUND) { res[t] = R_NONE; fert[t] = 0; }
  }
  // How much each holds: Ore, Crystal, Stalk and Stone RING.mul times as much, richer out toward the middle as on every map.
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) {
    if (!res[t]) continue;
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    const rich = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1;
    amt[t] = clamp(Math.round(RES[res[t]].amount * (res[t] === R_URANIUM ? 1 : RPR.amount) * rich * (SKY_RICH.includes(res[t]) ? RING.mul : 1)), 1, 255);
  }
  return {
    terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    ring: { rocks: all.map((o) => ({ x: o.x, y: o.y, rx: o.rx, ry: o.ry, kind: o.kind })) },
  };
}

/* ------------------------------------------------------------------ Hollowgate */

/**
 * Hollowgate (SHAPE_PRESETS caves, CAVES in defs.js): a surface half and a cave half, a solid wall between them
 * broken by two or three entrances. Its own generator, called by generateMap first thing. The whole map is laid out with the
 * caves to the north and then, on half the seeds, turned over end to end (so player 0 is inside on those). It is
 * mirror-symmetric (every tile made to its twin, west to east: the noise read at each tile's canonical place), so the two
 * colonies of a kind get the same to the bit; an inside colony and an outside one are alike in the totals (not tile for tile).
 *   - Colonies: two (one outside, one inside, on the middle line), three (PARKED: an outside pair and one inside on the line; the map takes
 *     two or four, SHAPE_PRESETS evenOnly, but older three-colony saves still load), four
 *     (an outside and an inside pair: west team, outside and inside, against east team in Teams). Half of them start inside.
 *   - The wall: a rock band across the middle (S.cave 2) that no road tunnels through; the entrances cut it. By seed: a
 *     narrow middle gate with wide mouths to each side, a wide middle mouth with narrow gates to each side, or two middle-sized
 *     mouths only. Each opens into a funnel of open floor on both sides.
 *   - Inside: the Hollow's look; winding passages and pillars, no stalks or fertile soil, plenty of Ore and Crystal, Stone and oil.
 *     Outside: flat ground with crags, the standard colony's stalk groves, fertile soil, Stone and oil, and NO Ore or Crystal (the caves hold it all).
 *   - Returns what generateMap does, plus `cave` (the S.cave tile mask) and `caves`: { south, seats: [{x, y, inside}],
 *     entrances: [{x, y, hw}], nests: [{x, y}] (twin pairs, inside), nestsOut: the same on the surface, wall: [y of the wall's middle at each column] }.
 */
function cavesMap(seed, W, H, cfg) {
  const RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], TPR = TERRAIN_PRESETS[cfg.rough ?? DEFAULT_ROUGH];
  const N = W * H, ccx = (W - 1) / 2, np = clamp(cfg.players || 2, 2, 4), sz = clamp(cfg.size ?? 1, 0, SIZE_PRESETS.length - 1);
  const terrain = new Uint8Array(N), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1), cave = new Uint8Array(N);
  const id = (i, j) => j * W + i, mir = (t) => t - (t % W) + (W - 1 - (t % W));
  const orth = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t + W < N) fn(t + W); };
  const rng = makeRng((seed ^ 0xca7e5) >>> 0), sN = seed * 31 + 7, sW = seed * 13 + 5, sH = seed * 7 + 11, sE = (Math.imul(seed, 0x9e3779b1) ^ 0x77e1) >>> 0;
  const dens = RPR.density, stampDens = clamp(dens, 0.7, 1.15);
  const mi = (i) => Math.min(i, W - 1 - i);
  // 1) The wall's middle line (wc: the row at each column), its thickness and the entrances. Laid out with the caves in the north.
  const yb = Math.floor(H / 2), th = CAVES.wall;
  const wc = new Int16Array(W);
  for (let i = 0; i < W; i++) wc[i] = yb + Math.round((fbm(mi(i) / 7, 3.3, sW, 2) - 0.5) * 4);
  const hwOf = (k) => clamp(Math.round(CAVES.mouth[k] * (W >= 60 ? 1.25 : W < 40 ? 0.8 : 1)), 1, 7);
  const variant = Math.floor(hash2(3, 5, sE) * 3); // 0: narrow middle gate, wide side mouths; 1: wide middle mouth, narrow side gates; 2: two middle mouths
  const pairX = Math.round(W * 0.17), jit = Math.floor(hash2(7, 1, sE) * 3) - 1;
  const entrances = [];
  if (variant === 0) entrances.push({ x: Math.round(ccx), hw: hwOf(0) }, { x: pairX + jit, hw: hwOf(2) });
  else if (variant === 1) entrances.push({ x: Math.round(ccx), hw: hwOf(2) }, { x: pairX + jit, hw: hwOf(0) });
  else entrances.push({ x: pairX + jit, hw: hwOf(1) });
  for (const e of entrances.slice()) if (e.x !== Math.round(ccx)) entrances.push({ x: W - 1 - e.x, hw: e.hw });
  for (const e of entrances) e.y = wc[clamp(e.x, 0, W - 1)];
  // The colonies' places (the caves north, so an inside colony is in the top half): outside ones south of the wall.
  const yOut = H - 1 - Math.round(H * 0.15), yIn = Math.round(H * 0.15), bxs = Math.round(W * 0.25);
  const seats = np === 2 ? [{ x: Math.round(ccx), y: yOut, inside: false }, { x: Math.round(ccx), y: yIn, inside: true }]
    : np === 3 ? [{ x: bxs, y: yOut, inside: false }, { x: Math.round(ccx), y: yIn, inside: true }, { x: W - 1 - bxs, y: yOut, inside: false }]
      : [{ x: bxs, y: yOut, inside: false }, { x: bxs, y: yIn, inside: true }, { x: W - 1 - bxs, y: yIn, inside: true }, { x: W - 1 - bxs, y: yOut, inside: false }];
  // 2) The land: every tile starts as ground; the caves' rock by noise, the wall, the edge.
  const put = (t, v) => { terrain[t] = v; terrain[mir(t)] = v; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = id(i, j), m = mi(i), inside = j <= wc[i], band = Math.abs(j - wc[i]) <= th;
    cave[t] = band ? 2 : inside ? 1 : 0;
    if (band) { terrain[t] = T_ROCK; continue; }
    if (inside) {
      const edge = j <= 1 || i <= 1 || i >= W - 2;
      const wall = fbm(m / 5.2, j / 5.2, sN, 3) > 0.555 || fbm(m / 2.6 + 9, j / 2.6, sN + 5, 2) > 0.72;
      terrain[t] = edge || wall ? T_ROCK : T_GROUND;
    } else if (fbm(m / 6.5, j / 6.5, sH, 3) > TPR.rock + 0.07) terrain[t] = T_ROCK;
  }
  // The entrances: the gap through the wall (with wobbling sides), and a funnel of open floor on each side.
  const open = (i, j) => { if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) return; const t = id(i, j); if (cave[t] === 2) return; terrain[t] = T_GROUND; terrain[mir(t)] = T_GROUND; };
  for (const e of entrances) {
    for (let i = e.x - e.hw - 3; i <= e.x + e.hw + 3; i++) {
      if (i < 1 || i >= W - 1) continue;
      const wob = (fbm(mi(i) / 2.5, 5.5, sW + 3, 2) - 0.5) * 1.6;
      for (let j = wc[i] - th - 5; j <= wc[i] + th + 5; j++) {
        if (j < 1 || j >= H - 1) continue;
        const band = Math.abs(j - wc[i]) <= th, d = Math.abs(i - e.x);
        if (band) { if (d <= e.hw + wob) { cave[id(i, j)] = j <= wc[i] ? 1 : 0; cave[mir(id(i, j))] = cave[id(i, j)]; open(i, j); } }
        else { const k = Math.abs(j - wc[i]) - th; if (d <= e.hw + 1 + (k > 1 ? 1.4 * (k - 1) : 0) - wob * 0.4 && k <= 5) open(i, j); }
      }
    }
  }
  // Make the whole thing symmetric now (the loop above read noise at canonical columns, but wrote only on the first side).
  for (let t = 0; t < N; t++) { const u = mir(t); if (t < u) { terrain[u] = terrain[t]; cave[u] = cave[t]; } }
  // 3) Open ground round each colony and ways from it to every entrance on its own side (so no start is walled in).
  const carve = (ax, ay, bx, by, w) => {
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2 + 1;
    for (let k = 0; k <= n; k++) {
      const f = k / n, x = ax + (bx - ax) * f + (fbm(k / 5, 1.7, sN + 21, 2) - 0.5) * 3 * dsin(Math.PI * f), y = ay + (by - ay) * f;
      for (let dj = -w; dj <= w; dj++) for (let di = -w; di <= w; di++) { if (di * di + dj * dj > w * w + 0.5) continue; open(Math.round(x + di), Math.round(y + dj)); }
    }
  };
  for (const s of seats) {
    for (let j = s.y - 6; j <= s.y + 6; j++) for (let i = s.x - 6; i <= s.x + 6; i++) if (dist2(i, j, s.x, s.y) <= 38) open(i, j);
    for (const e of entrances) { const sx = e.x, sy = s.inside ? wc[clamp(e.x, 0, W - 1)] - th - 3 : wc[clamp(e.x, 0, W - 1)] + th + 3; carve(s.x, s.y, sx, sy, s.inside ? 1 : 1); }
  }
  // Pillars for the passages' shape: the inside's wide-open spaces get a few single rock tiles.
  for (let j = 3; j < H - 3; j++) for (let i = 3; i < W - 3; i++) {
    const t = id(i, j);
    if (cave[t] !== 1 || terrain[t] !== T_GROUND || hash2(mi(i), j, sN + 99) > 0.02) continue;
    if (seats.some((s) => dist2(i, j, s.x, s.y) < 49) || entrances.some((e) => dist2(i, j, e.x, e.y) < sq(e.hw + 7))) continue;
    let nr = 0; orth(t, (u) => { if (terrain[u] === T_ROCK) nr++; });
    if (!nr) { terrain[t] = T_ROCK; terrain[mir(t)] = T_ROCK; }
  }
  // 4) Everything on the map has to join up with the colonies: ground cut off from player 0's is carved to the nearest ground that is
  //    joined (the colonies' own twin ground is joined through the middle, so the map stays symmetric), or filled in if it is small.
  const reach = new Uint8Array(N);
  const flood = () => { reach.fill(0); const q = []; for (const s of seats) { const t = id(s.x, s.y); if (!reach[t]) { reach[t] = 1; q.push(t); } } for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!reach[u] && terrain[u] === T_GROUND) { reach[u] = 1; q.push(u); } }); };
  flood();
  for (let pass = 0; pass < 4; pass++) {
    const lab = new Int32Array(N).fill(-1); let bad = false;
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_GROUND || reach[t] || lab[t] >= 0) continue;
      const q = [t]; lab[t] = t;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (lab[u] < 0 && terrain[u] === T_GROUND && !reach[u]) { lab[u] = t; q.push(u); } });
      if (q.length < 30) { for (const u of q) { terrain[u] = T_ROCK; terrain[mir(u)] = T_ROCK; } bad = true; continue; }
      // a pocket of size: carve to the nearest reached tile in a straight line out of its middle point
      let best = Infinity, bu = -1, bv = -1;
      for (const u of q) { const ui = u % W, uj = (u / W) | 0; if (u % 3) continue; for (let v = 0; v < N; v += 5) { if (!reach[v] || cave[v] !== cave[u]) continue; const d = dist2(ui, uj, v % W, (v / W) | 0); if (d < best) { best = d; bu = u; bv = v; } } }
      if (bu >= 0) carve(bu % W, (bu / W) | 0, bv % W, (bv / W) | 0, 1);
      bad = true;
    }
    if (!bad) break;
    flood();
  }
  // Flat ground: no levels, no ramps. Landing zone: no crags, no deposits, open ground round each Command Base.
  for (const s of seats) for (let j = s.y - 4; j <= s.y + 4; j++) for (let i = s.x - 4; i <= s.x + 4; i++) { if (cave[id(i, j)] === 2) continue; put(id(i, j), T_GROUND); }
  // 5) The resources. Every field is made to its twin as well.
  const basePts = seats.map((s) => ({ x: s.x, y: s.y })).concat(seats.map((s) => ({ x: W - 1 - s.x, y: s.y })));
  const free = (t) => { if (terrain[t] !== T_GROUND || res[t] || fert[t] || cave[t] === 2) return false; const i = t % W, j = (t / W) | 0; for (const p of basePts) if (dist2(i, j, p.x, p.y) < 5) return false; return true; };
  const stamp = (x, y, rad, type, fill, region) => {
    for (let j = Math.max(1, Math.floor(y - rad)); j <= Math.min(H - 2, Math.ceil(y + rad)); j++) {
      for (let i = Math.max(1, Math.floor(x - rad)); i <= Math.min(W - 2, Math.ceil(x + rad)); i++) {
        const d2 = dist2(i, j, x, y), t = id(i, j);
        if (d2 > rad * rad || !free(t) || (region !== undefined && cave[t] !== region)) continue;
        if (rng() >= fill * (1 - 0.45 * d2 / (rad * rad + 0.01))) continue;
        for (const u of [t, mir(t)]) { if (type === 'fert') { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; } }
      }
    }
  };
  const oil = (x, y, k, region) => {
    const c = [];
    for (let j = Math.max(1, Math.floor(y - 3)); j <= Math.min(H - 2, Math.ceil(y + 3)); j++) for (let i = Math.max(1, Math.floor(x - 3)); i <= Math.min(W - 2, Math.ceil(x + 3)); i++) { const t = id(i, j); if (free(t) && (region === undefined || cave[t] === region)) c.push([dist2(i, j, x, y), t]); }
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of c.slice(0, k)) for (const u of [t, mir(t)]) res[u] = R_OIL;
  };
  // Each colony's own fields (a kit round its Command Base: dx sideways, fy toward the middle of the map). The east colonies get the
  // mirror of the west's; a colony on the middle line stamps its west half, and the mirror is its east.
  const KIT = {
    out: [[-6, 2, 2.6, R_STALK, 0.85], [-4, -4, 1.6, R_STALK, 0.8], [7, -3, 1.6, R_STALK, 0.8], [1, 8, 2.0, R_STALK, 0.8],
      [6, 0, 1.8, R_BOULDER, 0.8], [2, -4, 1.2, R_BOULDER, 0.7], [-8, -6, 1.4, R_BOULDER, 0.75],
      [-1, 6.5, 2.2, 'fert', 0.85], [5, 7, 1.8, 'fert', 0.85], [-9, 5, 1.7, 'fert', 0.85]], // (no Ore or Crystal on the surface: it comes through the mouths)
    in: [[6, 0, 1.8, R_BOULDER, 0.8], [2, -4, 1.2, R_BOULDER, 0.7], [-8, -6, 1.4, R_BOULDER, 0.75], [-5, 7, 1.3, R_BOULDER, 0.7],
      [-4, 5, 1.9, R_ORE, 0.9], [9, 3.5, 1.9, R_ORE, 0.85], [-8, -4, 1.6, R_ORE, 0.85], [-1, 9, 1.8, R_ORE, 0.8],
      [4, 5, 1.7, R_CRYSTAL, 0.9], [-10, -1, 1.6, R_CRYSTAL, 0.85], [10, -4, 1.6, R_CRYSTAL, 0.8], [5, 10, 1.5, R_CRYSTAL, 0.8]],
    oil: [[7.5, -4.5, 4], [-9, 4, 4]],
  };
  const kit = (s) => {
    const ey = s.inside ? 1 : -1; // (+y is south: toward the middle for the north colonies, away from it for the south ones)
    const items = (s.inside ? KIT.in : KIT.out);
    for (const [dx, fy, r, ty, fill] of items) {
      for (const sx of s.x === Math.round(ccx) ? [1] : [1, -1]) {
        const x = s.x + (s.x === Math.round(ccx) ? -Math.abs(dx) : dx * sx), y = s.y + ey * fy;
        stamp(x, y, r, ty, fill * stampDens);
      }
    }
    for (const [dx, fy, k] of KIT.oil) for (const sx of s.x === Math.round(ccx) ? [1] : [1, -1]) oil(s.x + (s.x === Math.round(ccx) ? -Math.abs(dx) : dx * sx), s.y + ey * fy, k);
  };
  // (West seats only: the east ones are their mirror; the seat on the line stamps itself.)
  for (const s of seats) if (s.x <= Math.round(ccx)) kit(s);
  // The rest of the map: fields scattered over each half (the west half of the map, mirrored), by the area there is to fill.
  const area = [0, 0];
  for (let t = 0; t < N; t++) if (terrain[t] === T_GROUND && cave[t] < 2) area[cave[t]]++;
  const scatter = (region, type, per, rad, fill, minBase) => {
    const n = Math.round(area[region] / 1000 * per * RPR.density * (RPR.density > 0 ? 1 : 1));
    for (let k = 0, tries = 0; k < n && tries < n * 60; tries++) {
      const i = 2 + Math.floor(rng() * Math.ceil(ccx)), j = 2 + Math.floor(rng() * (H - 4)), t = id(i, j);
      if (cave[t] !== region || terrain[t] !== T_GROUND || !free(t)) continue;
      if (seats.some((s) => dist2(i, j, s.x, s.y) < sq(minBase) || dist2(i, j, W - 1 - s.x, s.y) < sq(minBase))) continue;
      if (type === R_OIL) oil(i, j, 4, region); else stamp(i, j, rad, type, fill, region);
      k++;
    }
  };
  const C = CAVES;
  scatter(1, R_ORE, C.inside.ore, 1.9, 0.85, 8); scatter(1, R_CRYSTAL, C.inside.crystal, 1.7, 0.85, 8); scatter(1, R_BOULDER, C.inside.stone, 1.5, 0.8, 7); scatter(1, R_OIL, C.inside.oil, 0, 0, 8);
  scatter(0, R_STALK, C.outside.stalk, 2.1, 0.8, 8); scatter(0, 'fert', C.outside.fert, 2.0, 0.85, 8); scatter(0, R_BOULDER, C.outside.stone, 1.5, 0.8, 7);
  scatter(0, R_ORE, C.outside.ore, 1.2, 0.85, 8); scatter(0, R_CRYSTAL, C.outside.crystal, 1.1, 0.85, 8); scatter(0, R_OIL, C.outside.oil, 0, 0, 8);
  // A little Ore and Crystal just inside each entrance (a reason to come in) and a patch of stalk grove just outside (a reason to come out).
  for (const e of entrances) {
    if (e.x > ccx) continue;
    stamp(e.x - e.hw - 2, e.y - th - 5, 1.6, R_ORE, 0.85, 1); stamp(e.x + e.hw + 2, e.y - th - 6, 1.5, R_CRYSTAL, 0.85, 1);
    stamp(e.x - e.hw - 2, e.y + th + 5, 1.7, R_STALK, 0.8, 0); stamp(e.x + e.hw + 2, e.y + th + 6, 1.5, 'fert', 0.85, 0);
  }
  if (cfg.nuke) {
    let placed = 0;
    for (let tries = 0; tries < 800 && placed < Math.ceil(URANIUM_DEPOSITS / 2); tries++) {
      const i = 2 + Math.floor(rng() * (W - 4)), j = 2 + Math.floor(rng() * (H - 4)), t = id(i, j);
      if (!free(t) || cave[t] !== 1 || seats.some((s) => dist(i, j, s.x, s.y) < 12)) continue;
      for (const u of [t, mir(t)]) res[u] = R_URANIUM;
      placed++;
    }
  }
  // Nothing grows inside; no deposit on rock, in the gaps' floor or the landing ground.
  for (let t = 0; t < N; t++) {
    if (cave[t] === 1 && (res[t] === R_STALK || res[t] === R_CROP)) res[t] = R_NONE;
    if (cave[t] !== 0) fert[t] = 0;
    if (terrain[t] !== T_GROUND) { res[t] = R_NONE; fert[t] = 0; }
  }
  for (const s of seats) for (const sx of [s.x, W - 1 - s.x]) for (let j = s.y - 2; j <= s.y + 2; j++) for (let i = sx - 2; i <= sx + 2; i++) { const t = id(i, j); res[t] = R_NONE; fert[t] = 0; }
  // How much each holds: richer out toward the middle as on every map.
  const bases = basePts, reachD = Math.max(1, H * 0.4 - RICH_FROM);
  for (let t = 0; t < N; t++) {
    if (!res[t]) continue;
    const i = t % W, j = (t / W) | 0;
    let d = Infinity; for (const b of bases) d = Math.min(d, dist(i, j, b.x, b.y));
    const rich = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reachD, 0, 1) : 1;
    amt[t] = clamp(Math.round(RES[res[t]].amount * (res[t] === R_URANIUM ? 1 : RPR.amount) * rich), 1, 255);
  }
  // The Murmur's nest sites (used only with the Murmur on): open inside floor away from the colonies and the entrances, in twin pairs.
  const nests = [], want = C.nests[sz] || 2;
  // (Crowded out, a little closer to the colonies and the mouths and to each other, only to have as many as the Size's: the small maps.)
  for (let pass = 0; pass < 4 && nests.length < want * 2; pass++) {
    const fromSeat = [15, 12, 10, 8][pass], fromMouth = [11, 9, 7, 5][pass], apart = [9, 8, 7, 6][pass], cands = [];
    for (let j = 3; j < H - 3; j++) for (let i = 3; i <= Math.floor(ccx); i++) {
      const t = id(i, j);
      if (cave[t] !== 1 || terrain[t] !== T_GROUND || res[t] || mir(t) === t) continue;
      let o = 0; orth(t, (u) => { if (terrain[u] === T_GROUND) o++; });
      if (o < 3 || seats.some((s) => dist(i, j, s.x, s.y) < fromSeat || dist(i, j, W - 1 - s.x, s.y) < fromSeat) || entrances.some((e) => dist(i, j, e.x, e.y) < e.hw + fromMouth) || !reach[t]) continue;
      cands.push({ x: i, y: j, h: hash2(i, j, sE ^ 0x1234) });
    }
    cands.sort((a, b) => a.h - b.h || a.x - b.x || a.y - b.y);
    for (const c of cands) { if (nests.length >= want * 2) break; if (nests.every((n) => dist(n.x, n.y, c.x, c.y) >= apart && dist(n.x, n.y, W - 1 - c.x, c.y) >= apart)) nests.push({ x: c.x, y: c.y }, { x: W - 1 - c.x, y: c.y }); }
  }
  // ...and the same on the surface, where the Murmur live as on any map: the ordinary rule (placeNestsVersus: MURMUR.active's `orbits` at most, one orbit
  // of nests a colony, `perTiles` of ground for each, and the Murmur Quiet's one orbit; here a pair is an orbit's two nests: the map is mirrored west to east, not turned).
  // Open ground off the colonies' ground (MURMUR.minBase), the mouths and the ways between them (MURMUR.offRoute), twin pairs as the cave ones. They are fair
  // between the two kinds of start: each colony faces the nests of its own half (an outside one these, an inside one the cave ones), the same number a colony.
  const nestsOut = [];
  {
    let ground = 0; for (let t = 0; t < N; t++) if (cave[t] === 0 && terrain[t] === T_GROUND) ground++;
    const A = MURMUR.active, orbits = clamp(Math.round(ground / (A.perTiles * Math.max(1, np / 2))), 1, A.orbits), pairs = Math.round(orbits * np / 2);
    // The ways: from each colony to each mouth (its own half; the east ones mirrored in the same loop) and between the outside colonies.
    const ways = [];
    for (const s of seats) for (const e of entrances) { const ey = wc[clamp(e.x, 0, W - 1)] + (s.inside ? -th - 3 : th + 3); for (const sx of [s.x, W - 1 - s.x]) ways.push([sx, s.y, e.x, ey]); }
    const outs = seats.filter((s) => !s.inside); if (np === 4) ways.push([outs[0].x, outs[0].y, W - 1 - outs[0].x, outs[0].y]);
    const toWay = (i, j) => { let d = Infinity; for (const [ax, ay, bx, by] of ways) { const dx = bx - ax, dy = by - ay, f = clamp(((i - ax) * dx + (j - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); d = Math.min(d, dist(i, j, ax + dx * f, ay + dy * f)); } return d; };
    const span = dhypot(W, H);
    for (let pass = 0; pass < 5 && nestsOut.length < pairs * 2; pass++) { // (crowded out: a little closer in, closer together, nearer the ways, as placeNestsVersus does)
      const minBase = Math.max(MURMUR.minBase, span * 0.2) * [1, 0.85, 0.7, 0.55, 0.45][pass], apart = [12, 10, 8, 7, 6][pass], offRoute = [MURMUR.offRoute, 3, 0, 0, 0][pass];
      const cands = [];
      for (let j = 3; j < H - 3; j++) for (let i = 3; i <= Math.floor(ccx); i++) {
        const t = id(i, j);
        if (cave[t] !== 0 || terrain[t] !== T_GROUND || res[t] || fert[t] || mir(t) === t || !reach[t]) continue;
        let o = 0; orth(t, (u) => { if (terrain[u] === T_GROUND) o++; });
        if (o < 3 || seats.some((s) => dist(i, j, s.x, s.y) < minBase || dist(i, j, W - 1 - s.x, s.y) < minBase) || entrances.some((e) => dist(i, j, e.x, e.y) < e.hw + 11) || toWay(i, j) < offRoute) continue;
        cands.push({ x: i, y: j, h: hash2(i, j, sE ^ 0x5eed) });
      }
      cands.sort((a, b) => a.h - b.h || a.x - b.x || a.y - b.y);
      for (const c of cands) {
        if (nestsOut.length >= pairs * 2) break;
        const tw = { x: W - 1 - c.x, y: c.y };
        if (dist(c.x, c.y, tw.x, tw.y) >= apart && nestsOut.every((n) => dist(n.x, n.y, c.x, c.y) >= apart && dist(n.x, n.y, tw.x, tw.y) >= apart)) nestsOut.push({ x: c.x, y: c.y }, tw);
      }
    }
  }
  // Turn it over end to end for half the seeds (the caves south: player 0 inside), and put the colonies in order: south first, the west team first.
  const south = hash2(9, 9, sE) < 0.5;
  let out = { terrain, res, amt, grow, elev, ramp, fert, cave }, order = seats.map((s, k) => k);
  if (south) {
    const flip = (a) => { const b = new a.constructor(N); for (let j = 0; j < H; j++) b.set(a.subarray(j * W, j * W + W), (H - 1 - j) * W); return b; };
    for (const k of Object.keys(out)) out[k] = flip(out[k]);
    for (const s of seats) s.y = H - 1 - s.y;
    for (const e of entrances) e.y = H - 1 - e.y;
    for (const n of nests) n.y = H - 1 - n.y;
    for (const n of nestsOut) n.y = H - 1 - n.y;
    order = np === 2 ? [1, 0] : np === 3 ? [1, 0, 2] : [1, 0, 3, 2];
  }
  const ordered = order.map((k) => seats[k]);
  return {
    ...out, bases: ordered.map((s) => ({ x: s.x, y: s.y })),
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    caves: { south, seats: ordered.map((s) => ({ x: s.x, y: s.y, inside: s.inside })), entrances, nests, nestsOut, variant },
  };
}

/* ------------------------------------------------------------------ Orbital platforms */

/**
 * Orbital platforms (SHAPE_PRESETS orbital, ORBITAL in defs.js): two colonies on station decks high over the planet. Its own
 * generator (called by generateMap first thing, as ringMap is), point-symmetric to the tile (every tile has its twin, the same
 * spot turned half round), so both colonies get exactly the same. The decks are rectangles with their corners cut, level
 * ground (elevation 0), the space between them `T_CHASM` (voidTile: nothing is built on it or crosses it); the decks are
 * joined by bridges, strips of BW tiles across a gap of `g` tiles.
 *   Small and Medium, five decks: a home deck at each end (player 0's at the bottom), a big middle deck (its own twin), and a
 *     side deck to each side (twins), each beside the middle deck and under (or over) a home deck. Six bridges: each home deck to
 *     the middle deck and to its side deck, and the side decks to the middle one.
 *   Large and up, seven decks: the same homes and middle deck (now a tall spine), and two side decks on each side, one beside
 *     each home deck's end. Eight bridges: each home deck to a side deck on each side, and the four side decks to the middle one.
 * Every bridge starts down (a strip of ground), and has a control box on each deck at its two ends (S.orb.bx), standing
 * on the rim's clear ground beside the bridge head. The rim (any ground beside space) and the heads stay clear of deposits and
 * crags; the middle of the middle deck and of each side deck stays bare (a Trade Post or an Uplink can stand there).
 * Resources: the standard colony's starter fields on each home deck (the same offsets from the Command Base as every map, and
 * the Ring's: Stalk, Stone, Ore, Crystal, fertile soil and three oil fields), the other decks get fields scattered over them (more
 * the bigger the deck) and an oil seep or two, so Fuel is never short.
 * Returns what generateMap does, with `orbital`: { plats: [{ id, x0, y0, x1, y1, kind, tw }], br: [{ id, ax, x0, y0, x1, y1, a, b }] }
 * (the decks and the bridges, boxes are made by newGame).
 */
function orbitalMap(seed, W, H, cfg) {
  const RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], TPR = TERRAIN_PRESETS[cfg.rough ?? DEFAULT_ROUGH];
  const N = W * H, half = Math.floor(H / 2);
  const terrain = new Uint8Array(N).fill(T_CHASM), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t;
  const orth = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t + W < N) fn(t + W); };
  const rng = makeRng((seed ^ 0x6f1d3b) >>> 0), sH = seed * 7 + 11;
  const dens = RPR.density, stampDens = clamp(dens, 0.7, 1.15);
  const seven = (cfg.size ?? 1) >= 2, BW = ORBITAL.width, CH = 2, M = 2;
  const g = clamp(Math.round(H * 0.075), 4, 7);
  const twinR = (r) => ({ x0: W - 1 - r.x1, x1: W - 1 - r.x0, y0: H - 1 - r.y1, y1: H - 1 - r.y0 });
  // 1) The decks (as rectangles). Index 0 is player 0's home deck, 1 its twin, 2 the middle deck; then side decks, each followed by its twin.
  const plats = [];
  const add = (r, kind, tw) => { plats.push({ id: plats.length, ...r, kind, tw }); return plats.length - 1; };
  const hh = clamp(Math.round(H * (seven ? 0.2 : 0.23)), 12, 28);
  const yA0 = H - M - hh, lw = clamp(Math.round(W * 0.2), 7, 40), lx0 = M, lx1 = M + lw - 1;
  const aX = clamp(Math.round(W * 0.14), 3, lx1 - 2 * CH - BW + 1);
  add({ x0: aX, x1: W - 1 - aX, y0: yA0, y1: H - 1 - M }, 'home', 1);
  add(twinR(plats[0]), 'home', 0);
  const mx0 = lx1 + 1 + g;
  const link = []; // [deck, deck] of the bridges (canonical ones; their twins are made below)
  if (!seven) {
    const yM1 = yA0 - 1 - g, hL = clamp(Math.round(H * 0.2), 9, 40);
    add({ x0: mx0, x1: W - 1 - mx0, y0: H - 1 - yM1, y1: yM1 }, 'mid', 2);
    const L = add({ x0: lx0, x1: lx1, y0: yM1 - hL + 1, y1: yM1 }, 'deck', 4), R = add(twinR(plats[L]), 'deck', L);
    plats[L].tw = R;
    link.push([0, 2], [0, L], [L, 2]);
  } else {
    const yL1 = yA0 - 1 - g, yL2 = M + hh + g, hL = Math.floor((yL1 - yL2 + 1 - g) / 2);
    add({ x0: mx0, x1: W - 1 - mx0, y0: H - 1 - yL1, y1: yL1 }, 'mid', 2);
    const L1 = add({ x0: lx0, x1: lx1, y0: yL1 - hL + 1, y1: yL1 }, 'deck', 0), R1 = add(twinR(plats[L1]), 'deck', L1);
    const L2 = add({ x0: lx0, x1: lx1, y0: yL2, y1: yL2 + hL - 1 }, 'deck', 0), R2 = add(twinR(plats[L2]), 'deck', L2);
    plats[L1].tw = R1; plats[L2].tw = R2;
    link.push([0, L1], [0, R2], [L1, 2], [L2, 2]);
  }
  const inDeck = (r, i, j) => { if (i < r.x0 || i > r.x1 || j < r.y0 || j > r.y1) return false; return Math.min(i - r.x0, r.x1 - i) + Math.min(j - r.y0, r.y1 - j) >= CH; };
  for (const r of plats) for (let j = r.y0; j <= r.y1; j++) for (let i = r.x0; i <= r.x1; i++) if (inDeck(r, i, j)) terrain[id(i, j)] = T_GROUND;
  // 2) The bridges: a strip of BW tiles across the gap between two decks, in the middle of the stretch both can reach (their corners are cut).
  const br = [];
  const strip = (a, b) => {
    const p = plats[a], q = plats[b];
    const ox0 = Math.max(p.x0, q.x0) + CH, ox1 = Math.min(p.x1, q.x1) - CH, oy0 = Math.max(p.y0, q.y0) + CH, oy1 = Math.min(p.y1, q.y1) - CH;
    if (ox1 - ox0 + 1 >= BW && (p.y1 < q.y0 || q.y1 < p.y0)) { // one over the other
      const c = Math.floor((ox0 + ox1) / 2), top = p.y1 < q.y0 ? p : q, bot = top === p ? q : p;
      return { ax: 'v', x0: c - 1, x1: c + 1, y0: top.y1 + 1, y1: bot.y0 - 1, a: top.id, b: bot.id };
    }
    if (oy1 - oy0 + 1 >= BW && (p.x1 < q.x0 || q.x1 < p.x0)) { // side by side
      const c = Math.floor((oy0 + oy1) / 2), lf = p.x1 < q.x0 ? p : q, rt = lf === p ? q : p;
      return { ax: 'h', x0: lf.x1 + 1, x1: rt.x0 - 1, y0: c - 1, y1: c + 1, a: lf.id, b: rt.id };
    }
    return null;
  };
  for (const [a, b] of link) {
    const s = strip(a, b);
    if (!s) continue;
    br.push(s);
    // its twin: the same strip turned half round (the deck at its low end is now the twin of the other end's)
    br.push({ ax: s.ax, x0: W - 1 - s.x1, x1: W - 1 - s.x0, y0: H - 1 - s.y1, y1: H - 1 - s.y0, a: plats[s.b].tw, b: plats[s.a].tw });
  }
  br.forEach((s, k) => { s.id = k; });
  // 3) The rim (kept clear), the heads of the bridges and the bare middles.
  const rim = new Uint8Array(N), bare = new Uint8Array(N), near = new Uint8Array(N);
  for (let t = 0; t < N; t++) if (terrain[t] !== T_CHASM) { const i = t % W, j = (t / W) | 0; if (i === 0 || j === 0 || i === W - 1 || j === H - 1) { rim[t] = 1; continue; } orth(t, (u) => { if (terrain[u] === T_CHASM) rim[t] = 1; }); }
  for (let t = 0; t < N; t++) if (rim[t]) { near[t] = 1; orth(t, (u) => { near[u] = 1; }); }
  const mark = (arr, x0, y0, x1, y1) => { for (let j = Math.max(0, y0); j <= Math.min(H - 1, y1); j++) for (let i = Math.max(0, x0); i <= Math.min(W - 1, x1); i++) arr[id(i, j)] = 1; };
  for (const s of br) {
    // a head's ground: 3 tiles into each deck, 2 tiles either side of the strip (the control boxes stand on it; any more and the
    // small decks would be all heads, with no room for a field)
    if (s.ax === 'v') { mark(bare, s.x0 - 2, s.y0 - 3, s.x1 + 2, s.y0 - 1); mark(bare, s.x0 - 2, s.y1 + 1, s.x1 + 2, s.y1 + 3); }
    else { mark(bare, s.x0 - 3, s.y0 - 2, s.x0 - 1, s.y1 + 2); mark(bare, s.x1 + 1, s.y0 - 2, s.x1 + 3, s.y1 + 2); }
  }
  for (const r of plats) if (r.kind !== 'home' && r.id <= r.tw) { const cx = Math.round((r.x0 + r.x1) / 2), cy = Math.round((r.y0 + r.y1) / 2); mark(bare, cx - 2, cy - 2, cx + 2, cy + 2); mark(bare, W - 1 - cx - 2, H - 1 - cy - 2, W - 1 - cx + 2, H - 1 - cy + 2); } // (a deck's middle, and its twin's turned half round)
  // The control boxes: one on each deck at each end of a bridge, on clear ground just beside the head.
  const bx = [];
  for (const s of br) for (const end of [0, 1]) {
    if (s.id % 2) { const o = bx.find((b) => b.br === s.id - 1 && b.end === 1 - end); if (o) bx.push({ id: bx.length, br: s.id, end, x: W - 1 - o.x, y: H - 1 - o.y, owner: -1 }); continue; } // (a twin bridge's boxes are its original's, turned half round)
    const cand = [];
    for (const d of [2, 3]) for (const side of [-1, 1]) {
      const along = side < 0 ? (s.ax === 'v' ? s.x0 - 2 : s.y0 - 2) : (s.ax === 'v' ? s.x1 + 2 : s.y1 + 2);
      const ins = end === 0 ? (s.ax === 'v' ? s.y0 - d : s.x0 - d) : (s.ax === 'v' ? s.y1 + d : s.x1 + d);
      cand.push(s.ax === 'v' ? [along, ins] : [ins, along]);
    }
    const pick = cand.find(([i, j]) => i > 0 && j > 0 && i < W - 1 && j < H - 1 && terrain[id(i, j)] === T_GROUND && !rim[id(i, j)] && !near[id(i, j)]) || cand.find(([i, j]) => terrain[id(i, j)] === T_GROUND);
    if (pick) bx.push({ id: bx.length, br: s.id, end, x: pick[0], y: pick[1], owner: -1 });
  }
  // A few crags, away from the rim, the heads, the middles and the bases (and the home deck's fields round them).
  const base = { x: Math.floor(W / 2), y: yA0 + Math.round(hh * 0.56) };
  base.y = Math.min(base.y, H - M - 6);
  const bxx = base.x, byy = base.y;
  for (let t = 0; t < N; t++) {
    if (terrain[t] !== T_GROUND || near[t] || bare[t] || rim[t]) continue;
    const i = t % W, j = (t / W) | 0, m = Math.min(t, mir(t)), mi = m % W, mj = (m / W) | 0;
    if (dist2(i, j, bxx, byy) < 169 || dist2(i, j, W - 1 - bxx, H - 1 - byy) < 169) continue; // (13 tiles: the home deck's fields stay clear)
    if (fbm(mi / 6.5, mj / 6.5, sH, 3) > TPR.rock + 0.05) terrain[t] = T_ROCK;
  }
  for (let t = 0; t < N; t++) if (bx.some((b) => id(b.x, b.y) === t) && terrain[t] === T_ROCK) terrain[t] = T_GROUND;
  // 4) Resources, every tile made to its twin as well. `jmin`: the middle deck is its own twin, so it is laid out in its lower half.
  const free = (t) => terrain[t] === T_GROUND && !rim[t] && !res[t] && !fert[t] && !bare[t];
  const stamp = (x, y, rad, type, fill, jmin) => {
    for (let j = Math.max(jmin || 0, Math.floor(y - rad)); j <= Math.min(H - 2, Math.ceil(y + rad)); j++) {
      for (let i = Math.max(1, Math.floor(x - rad)); i <= Math.min(W - 2, Math.ceil(x + rad)); i++) {
        const d2 = dist2(i, j, x, y), t = id(i, j);
        if (d2 > rad * rad || !free(t) || !free(mir(t))) continue;
        if (rng() >= fill * (1 - 0.45 * d2 / (rad * rad + 0.01))) continue;
        for (const u of [t, mir(t)]) { if (type === 'fert') { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; } }
      }
    }
  };
  const oil = (x, y, k, jmin) => {
    const c = [];
    for (let j = Math.max(jmin || 0, Math.floor(y - 3)); j <= Math.min(H - 2, Math.ceil(y + 3)); j++) for (let i = Math.max(1, Math.floor(x - 3)); i <= Math.min(W - 2, Math.ceil(x + 3)); i++) { const t = id(i, j); if (free(t) && free(mir(t))) c.push([dist2(i, j, x, y), t]); }
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of c.slice(0, k)) for (const u of [t, mir(t)]) res[u] = R_OIL;
  };
  // A field sure of its size: the stamp, then, where the rim, a bridge head, a crag or another field took part of it, the free
  // tiles nearest its middle (within 4 tiles, else 6) until it holds `min` (ORBITAL.field). The home deck is short and its top edge
  // carries the bridge heads, so a plain stamp there could come to one tile or none.
  const field = (x, y, rad, type, fill, min, jmin) => {
    stamp(x, y, rad, type, fill, jmin);
    for (const R of [4, 6]) { // (out to 6 tiles where a bridge head covers all the ground within 4)
      let have = 0;
      const c = [];
      for (let j = Math.max(jmin || 0, Math.floor(y - R)); j <= Math.min(H - 2, Math.ceil(y + R)); j++) {
        for (let i = Math.max(1, Math.floor(x - R)); i <= Math.min(W - 2, Math.ceil(x + R)); i++) {
          const t = id(i, j), d2 = dist2(i, j, x, y);
          if (d2 > R * R) continue;
          if (type === 'fert' ? fert[t] : res[t] === type) have++; else if (free(t) && free(mir(t))) c.push([d2, t]);
        }
      }
      c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (let k = 0; k < c.length && have < min; k++) {
        if (!free(c[k][1])) continue;
        for (const u of [c[k][1], mir(c[k][1])]) { if (type === 'fert') { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; } }
        have++;
      }
      if (have >= min) return;
    }
  };
  // The landing zone: open ground round each Command Base.
  for (let j = byy - 4; j <= byy + 4; j++) for (let i = bxx - 4; i <= bxx + 4; i++) { const t = id(i, j); if (terrain[t] === T_ROCK) for (const u of [t, mir(t)]) terrain[u] = T_GROUND; }
  // The home decks: the standard colony's starter fields, then the richer ones out beyond, and oil. Ore and Crystal first, each
  // at least ORBITAL.field.home tiles, so the Stalk and soil beside them can't crowd them out; the fertile soil at least `soil`.
  const FH = ORBITAL.field.home;
  field(bxx - 4, byy - 5, 1.5, R_ORE, 0.9 * stampDens, FH);
  field(bxx + 4, byy - 5, 1.5, R_CRYSTAL, 0.9 * stampDens, FH);
  field(bxx + 9, byy - 3.5, 1.7, R_ORE, 0.85 * stampDens, FH);
  field(bxx - 10, byy + 2.5, 1.6, R_CRYSTAL, 0.85 * stampDens, FH);
  stamp(bxx - 6, byy - 2, 2.5, R_STALK, 0.85 * stampDens);
  stamp(bxx - 4, byy + 4, 1.4, R_STALK, 0.8 * stampDens);
  stamp(bxx + 6, byy, 1.8, R_BOULDER, 0.8 * stampDens);
  stamp(bxx + 2, byy + 4, 1.2, R_BOULDER, 0.7 * stampDens);
  field(bxx - 1, byy - 6.5, 2.0, 'fert', 0.85, ORBITAL.field.soil);
  for (const [dx, dy] of [[7.5, 4.5], [-9, -4], [8, -8]].slice(0, ORBITAL.oil.home)) oil(bxx + dx, byy + dy, 4);
  stamp(bxx - 8, byy + 6, 1.4, R_BOULDER, 0.75 * stampDens);
  // The other decks: fields scattered over them (the more the bigger), best-candidate spaced, Ore, Crystal and Stone in turn, and oil.
  const scatter = (r, jmin) => {
    const x0 = r.x0 + 2, x1 = r.x1 - 2, y0 = Math.max(r.y0 + 2, jmin || 0), y1 = r.y1 - 2;
    if (x1 < x0 || y1 < y0) return;
    const area = (x1 - x0 + 1) * (y1 - y0 + 1), n = clamp(Math.round(area / 34), 3, 36), sites = [], types = [R_ORE, R_CRYSTAL, R_BOULDER, R_ORE, R_CRYSTAL, R_BOULDER, R_ORE, R_CRYSTAL];
    const pickSite = (minD) => {
      let best = null, bs = -1;
      for (let k = 0; k < 30; k++) {
        const x = x0 + rng() * (x1 - x0), y = y0 + rng() * (y1 - y0), t = id(Math.round(x), Math.round(y));
        if (!free(t) || !free(mir(t))) continue;
        let d = Infinity; for (const s of sites) d = Math.min(d, dist(x, y, s[0], s[1]));
        if (d >= minD && d > bs) { bs = d; best = [x, y]; }
      }
      return best;
    };
    const oils = r.kind === 'mid' ? ORBITAL.oil.mid : ORBITAL.oil.deck + Math.floor(area / 420);
    for (let k = 0; k < oils; k++) { const s = pickSite(4); if (s) { sites.push(s); oil(s[0], s[1], 3, jmin); } }
    for (let k = 0; k < n; k++) {
      const s = pickSite(4.2) || (k < 2 ? pickSite(0) : null); // (the first Ore and Crystal fields always find a place)
      if (!s) continue;
      sites.push(s);
      const type = types[k % types.length];
      if (type === R_BOULDER) stamp(s[0], s[1], 1.5, type, 0.85, jmin);
      else field(s[0], s[1], 1.7, type, 0.85, ORBITAL.field.deck, jmin);
    }
  };
  for (const r of plats) {
    if (r.kind === 'mid') scatter(r, half);
    else if (r.kind === 'deck' && r.id < r.tw) scatter(r);
  }
  if (cfg.nuke) {
    let placed = 0;
    for (let tries = 0; tries < 600 && placed < Math.ceil(URANIUM_DEPOSITS / 2); tries++) {
      const i = 2 + Math.floor(rng() * (W - 4)), j = half + 1 + Math.floor(rng() * (H - half - 3)), t = id(i, j);
      if (!free(t) || !free(mir(t)) || dist(i, j, bxx, byy) < 12) continue;
      for (const u of [t, mir(t)]) res[u] = R_URANIUM;
      placed++;
    }
  }
  // Stone: each home deck is topped up to ORBITAL.stone (Cement comes from Stone alone, and every Viaduct costs Cement).
  {
    const per = clamp(Math.round(RES[R_BOULDER].amount * RPR.amount * ORBITAL.mul), 1, 255), target = Math.round(ORBITAL.stone * RPR.amount);
    const b0 = id(bxx, byy), land = new Uint8Array(N), q = [b0];
    land[b0] = 1;
    for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!land[u] && terrain[u] !== T_CHASM) { land[u] = 1; q.push(u); } });
    let have = 0;
    for (const t of q) if (res[t] === R_BOULDER) have += per;
    const spots = q.filter((t) => free(t) && free(mir(t)) && dist((t % W), (t / W) | 0, bxx, byy) >= 4.5)
      .sort((a, c) => (dist2(a % W, (a / W) | 0, bxx + 3, byy + 7) - dist2(c % W, (c / W) | 0, bxx + 3, byy + 7)) || a - c);
    for (let k = 0; k < spots.length && have < target; k++) { for (const u of [spots[k], mir(spots[k])]) res[u] = R_BOULDER; have += per; }
  }
  // The rim and the heads stay clear; nothing lies off the ground.
  for (let t = 0; t < N; t++) {
    if (rim[t]) { if (terrain[t] === T_ROCK) terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; }
    if (terrain[t] !== T_GROUND) { res[t] = R_NONE; fert[t] = 0; }
  }
  // How much each holds (as on every map: richer out toward the middle).
  const reach = Math.max(1, dist(bxx, byy, W - 1 - bxx, H - 1 - byy) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) {
    if (!res[t]) continue;
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bxx, byy), dist(i, j, W - 1 - bxx, H - 1 - byy));
    const rich = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1;
    amt[t] = clamp(Math.round(RES[res[t]].amount * (res[t] === R_URANIUM ? 1 : RPR.amount) * rich * (SKY_RICH.includes(res[t]) ? ORBITAL.mul : 1)), 1, 255);
  }
  // The bridges start down: the strips are ground (flat, bare: nothing is ever built or grown on them).
  for (const s of br) for (let j = s.y0; j <= s.y1; j++) for (let i = s.x0; i <= s.x1; i++) { const t = id(i, j); terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; }
  return {
    terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bxx, y: byy }, { x: W - 1 - bxx, y: H - 1 - byy }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    orbital: { plats: plats.map((r) => ({ id: r.id, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, kind: r.kind, tw: r.tw })), br, bx },
  };
}

/* ------------------------------------------------------------------ The Graveyard */

/**
 * The Graveyard (SHAPE_PRESETS graveyard, GRAVE in defs.js): two colonies on the hulks of dead Accord ships, adrift in space.
 * Its own generator (called by generateMap first thing, as orbitalMap is), point-symmetric to the tile (every tile has its
 * twin, the same spot turned half round), so both colonies get exactly the same. The hulks are the flat decks of wrecked
 * ships: rectangles with their corners cut and their ends broken off ragged, bites torn out of their sides, level ground
 * (elevation 0), a few piles of wreckage (crags) on them; the space between is `T_CHASM` (voidTile: nothing is built on it
 * or crosses it but a Viaduct or a Ropeway, and craft fly over it). Laid out for player 0 (the bottom right) and turned onto
 * player 1:
 *   - its home hulk (GRAVE.home), at the bottom right;
 *   - the Arbiter's hulk in the middle (its own twin), the relay at its middle on `core` tiles that stay bare;
 *   - a bridge wreck between the home hulk and the Arbiter, GRAVE.gap tiles of space from each (a Viaduct spans it), where
 *     the map is tall enough; on a small map the home hulk lies that close to the Arbiter itself;
 *   - a far wreck at the bottom left, GRAVE.farGap tiles of space from the home hulk, where the map is wide enough.
 * Resources: the standard colony's starter fields on the home hulk (the same offsets from the Command Base as every map, and
 * Orbital's: Stalk, Stone, Ore, Crystal, fertile soil and three oil fields), and past home only the cargo spilled on the
 * bridge and far wrecks (GRAVE.spill: a small Ore and Crystal field each, Stone, an oil seep on the far wreck). The rest of
 * a colony's Alloy and Chips is salvage, towed in by Shuttle (DRIFT.salvage: spaceSetup lays the lanes).
 * Returns what generateMap does, with `grave`: { hulks: [{ id, x0, y0, x1, y1, kind, tw }], core: { x0, y0, x1, y1 } }.
 */
function graveMap(seed, W, H, cfg) {
  const RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], TPR = TERRAIN_PRESETS[cfg.rough ?? DEFAULT_ROUGH];
  const N = W * H, G = GRAVE, M = 2, CH = 2;
  const terrain = new Uint8Array(N).fill(T_CHASM), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inMap = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const orth = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t + W < N) fn(t + W); };
  const rng = makeRng((seed ^ 0x67a7e5) >>> 0), sH = seed * 7 + 11;
  const stampDens = clamp(RPR.density, 0.7, 1.15);
  const pick = ([f, lo, hi], n) => clamp(Math.round(f * n), lo, hi);
  const twinR = (r) => ({ x0: W - 1 - r.x1, x1: W - 1 - r.x0, y0: H - 1 - r.y1, y1: H - 1 - r.y0 });
  // 1) The hulks, as rectangles. 0 and 1: the home hulks; 2: the Arbiter's; then each wreck of player 0's half and its twin.
  const hulks = [];
  const add = (r, kind, tw) => { hulks.push({ id: hulks.length, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, kind, tw }); return hulks.length - 1; };
  const hh = pick(G.home.hh, H), hw = pick(G.home.hw, W), mx = Math.max(M, Math.round(W * 0.05));
  const home = { x0: W - mx - hw, x1: W - 1 - mx, y0: H - M - hh, y1: H - 1 - M };
  add(home, 'home', 1); add(twinR(home), 'home', 0);
  const ah = pick(G.arb.ah, H), aw = pick(G.arb.aw, W), ax0 = Math.floor((W - aw) / 2), ay0 = Math.floor((H - ah) / 2);
  const arb = { x0: ax0, x1: W - 1 - ax0, y0: ay0, y1: H - 1 - ay0 };
  add(arb, 'arb', 2);
  const room = home.y0 - arb.y1 - 1, g = clamp(Math.floor((room - 5) / 2), 3, G.gap);
  if (room >= 2 * g + 5) { // (a bridge wreck between: over the home hulk's left end, under the Arbiter's left half)
    const b = { x0: Math.max(M + 1, Math.round(W * 0.08)), x1: Math.min(arb.x1 - 4, home.x0 + 5), y0: arb.y1 + g + 1, y1: home.y0 - g - 1 };
    const k = add(b, 'bridge', 0), k2 = add(twinR(b), 'bridge', 0); hulks[k].tw = k2; hulks[k2].tw = k;
  }
  { // (a far wreck at the bottom left, a long span from home)
    const f = { x0: Math.max(M, Math.round(W * 0.04)), x1: home.x0 - G.farGap - 1, y0: home.y0 + 2, y1: home.y1 - 1 };
    if (f.x1 - f.x0 + 1 >= 9 && f.y1 - f.y0 + 1 >= 8) { const k = add(f, 'far', 0), k2 = add(twinR(f), 'far', 0); hulks[k].tw = k2; hulks[k2].tw = k; }
  }
  // The hulls: corners cut, and each ship broken off at its two ends (the ends of a long hull run ragged, a tile or two in).
  // Every tile is made from its canonical twin's noise, so the map stays symmetric.
  const inHulk = (r, i, j) => {
    if (i < r.x0 || i > r.x1 || j < r.y0 || j > r.y1) return false;
    if (Math.min(i - r.x0, r.x1 - i) + Math.min(j - r.y0, r.y1 - j) < CH) return false;
    if (r.kind === 'arb') return true; // (the Arbiter is whole: only its corners)
    const m = Math.min(id(i, j), mir(id(i, j))), mi = m % W, mj = (m / W) | 0, wide = r.x1 - r.x0 >= r.y1 - r.y0;
    const end = wide ? Math.min(i - r.x0, r.x1 - i) : Math.min(j - r.y0, r.y1 - j);
    const torn = Math.floor(hash2(wide ? mj : mi, r.kind === 'home' ? 3 : 5, sH) * 2.4);
    return end >= torn;
  };
  for (const r of hulks) for (let j = r.y0; j <= r.y1; j++) for (let i = r.x0; i <= r.x1; i++) if (inHulk(r, i, j)) terrain[id(i, j)] = T_GROUND;
  // Bites torn out of the long edges (a tile or two deep), away from the Command Base and the heads of the spans.
  const bx = Math.floor((home.x0 + home.x1) / 2), by = Math.min(home.y0 + Math.round(hh * 0.55), home.y1 - 7);
  for (const r of hulks) {
    if (r.kind === 'arb' || r.id === 1 || (r.kind !== 'home' && r.id > r.tw)) continue; // (each pair once: its twin is cut by mir)
    const n = 1 + Math.floor(rng() * 2.5);
    for (let k = 0; k < n; k++) {
      const top = rng() < 0.5, w = 2 + Math.floor(rng() * 3), d = 1 + Math.floor(rng() * 2), i0 = r.x0 + CH + 2 + Math.floor(rng() * Math.max(1, r.x1 - r.x0 - 2 * CH - 4 - w));
      for (let dj = 0; dj < d; dj++) for (let di = 0; di < w; di++) {
        const i = i0 + di, j = top ? r.y0 + dj : r.y1 - dj;
        if (!inMap(i, j) || (r.kind === 'home' && dist2(i, j, bx, by) < 13 * 13)) continue;
        if (r.kind === 'bridge' && (i >= r.x1 - 7 || (top && i <= arb.x1 - 3))) continue; // (the spans' heads: to home and up to the Arbiter)
        if (r.kind === 'home' && top && i <= r.x0 + 9) continue;
        if (r.kind === 'far' && !top) continue;
        terrain[id(i, j)] = T_CHASM; terrain[mir(id(i, j))] = T_CHASM;
      }
    }
  }
  // Specks cut off from their hulk go back to space.
  {
    const lab = new Int32Array(N).fill(-1);
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_GROUND || lab[t] >= 0) continue;
      const q = [t];
      lab[t] = t;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (lab[u] < 0 && terrain[u] === T_GROUND) { lab[u] = t; q.push(u); } });
      if (q.length < 14) for (const u of q) terrain[u] = T_CHASM;
    }
  }
  // 2) The rim (kept clear), the Arbiter's relay and the bare middles.
  const rim = new Uint8Array(N), bare = new Uint8Array(N), near = new Uint8Array(N);
  for (let t = 0; t < N; t++) if (terrain[t] !== T_CHASM) { const i = t % W, j = (t / W) | 0; if (i === 0 || j === 0 || i === W - 1 || j === H - 1) { rim[t] = 1; continue; } orth(t, (u) => { if (terrain[u] === T_CHASM) rim[t] = 1; }); }
  for (let t = 0; t < N; t++) if (rim[t]) { near[t] = 1; orth(t, (u) => { near[u] = 1; }); }
  const cw = G.arb.core.w + (W % 2), chh = G.arb.core.h + (H % 2), cx0 = (W - cw) / 2, cy0 = (H - chh) / 2;
  const core = { x0: cx0, y0: cy0, x1: cx0 + cw - 1, y1: cy0 + chh - 1 };
  for (let j = arb.y0; j <= arb.y1; j++) for (let i = arb.x0; i <= arb.x1; i++) bare[id(i, j)] = 1; // (nothing on the Arbiter's deck: its relay, and room round it)
  for (const r of hulks) if (r.kind === 'bridge' || r.kind === 'far') { const cx = Math.round((r.x0 + r.x1) / 2), cy = Math.round((r.y0 + r.y1) / 2); for (let j = cy - 2; j <= cy + 2; j++) for (let i = cx - 2; i <= cx + 2; i++) if (inMap(i, j)) { bare[id(i, j)] = 1; bare[mir(id(i, j))] = 1; } }
  // Piles of wreckage (crags), away from the rim, the middles and the home hulk's fields.
  for (let t = 0; t < N; t++) {
    if (terrain[t] !== T_GROUND || near[t] || bare[t] || rim[t]) continue;
    const i = t % W, j = (t / W) | 0, m = Math.min(t, mir(t)), mi = m % W, mj = (m / W) | 0;
    if (dist2(i, j, bx, by) < 169 || dist2(i, j, W - 1 - bx, H - 1 - by) < 169) continue;
    if (fbm(mi / 5.5, mj / 5.5, sH, 3) > TPR.rock + 0.08) terrain[t] = T_ROCK;
  }
  // 3) Resources, every tile made to its twin as well.
  const free = (t) => terrain[t] === T_GROUND && !rim[t] && !res[t] && !fert[t] && !bare[t];
  const stamp = (x, y, rad, type, fill) => {
    for (let j = Math.max(0, Math.floor(y - rad)); j <= Math.min(H - 2, Math.ceil(y + rad)); j++) {
      for (let i = Math.max(1, Math.floor(x - rad)); i <= Math.min(W - 2, Math.ceil(x + rad)); i++) {
        const d2 = dist2(i, j, x, y), t = id(i, j);
        if (d2 > rad * rad || !free(t) || !free(mir(t))) continue;
        if (rng() >= fill * (1 - 0.45 * d2 / (rad * rad + 0.01))) continue;
        for (const u of [t, mir(t)]) { if (type === 'fert') { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; } }
      }
    }
  };
  const oil = (x, y, k) => {
    const c = [];
    for (let j = Math.max(0, Math.floor(y - 3)); j <= Math.min(H - 2, Math.ceil(y + 3)); j++) for (let i = Math.max(1, Math.floor(x - 3)); i <= Math.min(W - 2, Math.ceil(x + 3)); i++) { const t = id(i, j); if (free(t) && free(mir(t))) c.push([dist2(i, j, x, y), t]); }
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of c.slice(0, k)) for (const u of [t, mir(t)]) res[u] = R_OIL;
  };
  // A field sure of its size (as orbitalMap's): the stamp, then the free tiles nearest its middle until it holds `min`.
  const field = (x, y, rad, type, fill, min) => {
    stamp(x, y, rad, type, fill);
    for (const R of [4, 6]) {
      let have = 0;
      const c = [];
      for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(H - 2, Math.ceil(y + R)); j++) {
        for (let i = Math.max(1, Math.floor(x - R)); i <= Math.min(W - 2, Math.ceil(x + R)); i++) {
          const t = id(i, j), d2 = dist2(i, j, x, y);
          if (d2 > R * R) continue;
          if (type === 'fert' ? fert[t] : res[t] === type) have++; else if (free(t) && free(mir(t))) c.push([d2, t]);
        }
      }
      c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (let k = 0; k < c.length && have < min; k++) {
        if (!free(c[k][1])) continue;
        for (const u of [c[k][1], mir(c[k][1])]) { if (type === 'fert') { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; } }
        have++;
      }
      if (have >= min) return;
    }
  };
  // The landing zone: open ground round each Command Base.
  for (let j = by - 4; j <= by + 4; j++) for (let i = bx - 4; i <= bx + 4; i++) { const t = id(i, j); if (terrain[t] === T_ROCK) for (const u of [t, mir(t)]) terrain[u] = T_GROUND; }
  // The home hulk: the standard colony's starter fields (Ore and Crystal first, each at least GRAVE.field), then the rest, and oil.
  field(bx - 4, by - 5, 1.5, R_ORE, 0.9 * stampDens, G.field);
  field(bx + 4, by - 5, 1.5, R_CRYSTAL, 0.9 * stampDens, G.field);
  field(bx + 9, by - 3.5, 1.7, R_ORE, 0.85 * stampDens, G.field);
  field(bx - 10, by + 2.5, 1.6, R_CRYSTAL, 0.85 * stampDens, G.field);
  field(bx - 6, by - 2, 2.5, R_STALK, 0.85 * stampDens, G.stalk); // (Fiber is sure too: a thin stalk stamp left a colony with no way to start)
  stamp(bx - 4, by + 4, 1.4, R_STALK, 0.8 * stampDens);
  stamp(bx + 6, by, 1.8, R_BOULDER, 0.8 * stampDens);
  stamp(bx + 2, by + 4, 1.2, R_BOULDER, 0.7 * stampDens);
  field(bx - 1, by - 6.5, 2.0, 'fert', 0.85, 8);
  for (const [dx, dy] of [[7.5, 4.5], [-9, -4], [8, -8]].slice(0, G.oil.home)) oil(bx + dx, by + dy, 4);
  stamp(bx - 8, by + 6, 1.4, R_BOULDER, 0.75 * stampDens);
  // The wrecks: spilled cargo (a small Ore and a small Crystal field each, Stone), an oil seep on the far one.
  for (const r of hulks) {
    if ((r.kind !== 'bridge' && r.kind !== 'far') || r.id > r.tw) continue;
    const at = (u, v) => [r.x0 + (r.x1 - r.x0) * u, r.y0 + (r.y1 - r.y0) * v];
    for (let k = 0; k < G.spill.n; k++) {
      field(...at(0.22 + 0.1 * k, 0.4), G.spill.r, R_ORE, 0.85, 3);
      field(...at(0.78 - 0.1 * k, 0.6), G.spill.r, R_CRYSTAL, 0.85, 3);
    }
    for (let k = 0; k < G.spill.stone; k++) stamp(...at(0.5, 0.25), 1.5, R_BOULDER, 0.85);
    if (r.kind === 'far') for (let k = 0; k < G.oil.far; k++) oil(...at(0.5, 0.75), 3);
  }
  if (cfg.nuke) {
    let placed = 0;
    for (let tries = 0; tries < 600 && placed < Math.ceil(URANIUM_DEPOSITS / 2); tries++) {
      const i = 2 + Math.floor(rng() * (W - 4)), j = Math.floor(H / 2) + 1 + Math.floor(rng() * (H - Math.floor(H / 2) - 3)), t = id(i, j);
      if (!free(t) || !free(mir(t)) || dist(i, j, bx, by) < 12) continue;
      for (const u of [t, mir(t)]) res[u] = R_URANIUM;
      placed++;
    }
  }
  // Stone: each home hulk is topped up to GRAVE.stone (Cement comes from Stone alone, and every Viaduct costs Cement).
  {
    const per = clamp(Math.round(RES[R_BOULDER].amount * RPR.amount * G.mul), 1, 255), target = Math.round(G.stone * RPR.amount);
    const b0 = id(bx, by), land = new Uint8Array(N), q = [b0];
    land[b0] = 1;
    for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (!land[u] && terrain[u] !== T_CHASM) { land[u] = 1; q.push(u); } });
    let have = 0;
    for (const t of q) if (res[t] === R_BOULDER) have += per;
    const spots = q.filter((t) => free(t) && free(mir(t)) && dist((t % W), (t / W) | 0, bx, by) >= 4.5)
      .sort((a, c) => (dist2(a % W, (a / W) | 0, bx + 3, by + 7) - dist2(c % W, (c / W) | 0, bx + 3, by + 7)) || a - c);
    for (let k = 0; k < spots.length && have < target; k++) { for (const u of [spots[k], mir(spots[k])]) res[u] = R_BOULDER; have += per; }
  }
  // The rim stays clear; nothing lies off the ground; the relay's tiles are bare deck.
  for (let t = 0; t < N; t++) {
    if (rim[t]) { if (terrain[t] === T_ROCK) terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; }
    if (terrain[t] !== T_GROUND) { res[t] = R_NONE; fert[t] = 0; }
  }
  for (let j = core.y0; j <= core.y1; j++) for (let i = core.x0; i <= core.x1; i++) { const t = id(i, j); terrain[t] = T_GROUND; res[t] = R_NONE; fert[t] = 0; }
  // How much each holds (as on every map: richer out toward the middle).
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) {
    if (!res[t]) continue;
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    const rich = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1;
    amt[t] = clamp(Math.round(RES[res[t]].amount * (res[t] === R_URANIUM ? 1 : RPR.amount) * rich * (SKY_RICH.includes(res[t]) ? G.mul : 1)), 1, 255);
  }
  return {
    terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    grave: { hulks: hulks.map((r) => ({ id: r.id, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, kind: r.kind, tw: r.tw })), core },
  };
}

/* ------------------------------------------------------------------ The Void Fleet */

/**
 * The Void Fleet (SHAPE_PRESETS vfleet, VFLEET in defs.js; space expansion, phase 3): two colonies on home stations at the
 * map's two ends, open void between. Its own generator (called by generateMap first thing, as graveMap is), point-symmetric to
 * the tile. Laid out for player 0 (the bottom) and turned onto player 1:
 *   - its home station (VFLEET.home): an Accord station deck across the bottom, its corners cut, two berths standing out on
 *     its far edge (drawn as Orbital platforms' decks are: js/fleet.js);
 *   - a small rock out on its side of the void (VFLEET.rock), and the middle rock (its own twin) in the middle.
 * Resources: the standard colony's starter fields on the home station (as The Graveyard's home hulk) and a small Crystal
 * reserve out at its east end (VFLEET.reserve), a small Ore and Crystal
 * field on each small rock and a richer pair on the middle rock (VFLEET.spill); the drifting asteroids (spaceSetup) carry
 * the rest. The space between is T_CHASM (voidTile). Returns what generateMap does, with `vfleet`: { st: [{ x0, y0, x1, y1 }]
 * (the two stations' boxes, berths in), rocks: [{ x, y, r }] }.
 */
function voidMap(seed, W, H, cfg) {
  const RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], V = VFLEET, M = 2, CH = 2;
  const N = W * H, terrain = new Uint8Array(N).fill(T_CHASM), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inMap = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const orth = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t + W < N) fn(t + W); };
  const rng = makeRng((seed ^ 0x5f1ee7) >>> 0), sH = seed * 5 + 3;
  const stampDens = clamp(RPR.density, 0.7, 1.15);
  const pick = ([f, lo, hi], n) => clamp(Math.round(f * n), lo, hi);
  const set = (t, v) => { terrain[t] = v; terrain[mir(t)] = v; };
  // 1) The home station: a deck across the bottom, its corners cut, two berths on its far edge.
  const hh = pick(V.home.hh, H), hw = pick(V.home.hw, W), x0 = Math.floor((W - hw) / 2), x1 = W - 1 - x0, y1 = H - 1 - M, y0 = y1 - hh + 1;
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (Math.min(i - x0, x1 - i) + Math.min(j - y0, y1 - j) >= CH) set(id(i, j), T_GROUND);
  const B = V.home.berth, berths = [[x0 + 2, y0 - B], [x1 - 1 - B, y0 - B]];
  for (const [bx0, by0] of berths) for (let j = by0; j < y0; j++) for (let i = bx0; i < bx0 + B; i++) if (inMap(i, j) && !((i === bx0 || i === bx0 + B - 1) && j === by0)) set(id(i, j), T_GROUND);
  const st = { x0, y0: y0 - B, x1, y1 };
  // 2) The small rock on its side of the void, and the middle rock: round, a little ragged (from the canonical twin's noise).
  const blob = (cx, cy, r) => {
    for (let j = Math.floor(cy - r - 1); j <= Math.ceil(cy + r + 1); j++) for (let i = Math.floor(cx - r - 1); i <= Math.ceil(cx + r + 1); i++) {
      if (!inMap(i, j)) continue;
      const t = id(i, j), m = Math.min(t, mir(t)), n = fbm((m % W) / 2.5, ((m / W) | 0) / 2.5, sH, 2);
      if (dist(i + 0.5, j + 0.5, cx, cy) <= r + (n - 0.5) * 1.2) set(t, T_GROUND);
    }
  };
  const rx = Math.round(W * V.rock.at[0]) + 0.5, ry = Math.round(H * V.rock.at[1]) + 0.5;
  blob(rx, ry, V.rock.r);
  blob(W / 2, H / 2, V.mid);
  // Specks cut off go back to space.
  {
    const lab = new Int32Array(N).fill(-1);
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== T_GROUND || lab[t] >= 0) continue;
      const q = [t];
      lab[t] = t;
      for (let h = 0; h < q.length; h++) orth(q[h], (u) => { if (lab[u] < 0 && terrain[u] === T_GROUND) { lab[u] = t; q.push(u); } });
      if (q.length < 9) for (const u of q) terrain[u] = T_CHASM;
    }
  }
  // 3) Resources, every tile made to its twin as well. The rim (ground beside the void) stays clear.
  const rim = new Uint8Array(N);
  for (let t = 0; t < N; t++) if (terrain[t] !== T_CHASM) { const i = t % W, j = (t / W) | 0; if (i === 0 || j === 0 || i === W - 1 || j === H - 1) { rim[t] = 1; continue; } orth(t, (u) => { if (terrain[u] === T_CHASM) rim[t] = 1; }); }
  const free = (t) => terrain[t] === T_GROUND && !rim[t] && !res[t] && !fert[t];
  const put = (t, type) => { for (const u of [t, mir(t)]) { if (type === 'fert') { fert[u] = 1; res[u] = R_NONE; } else { res[u] = type; fert[u] = 0; } } };
  const stamp = (x, y, rad, type, fill) => {
    for (let j = Math.max(0, Math.floor(y - rad)); j <= Math.min(H - 2, Math.ceil(y + rad)); j++) {
      for (let i = Math.max(1, Math.floor(x - rad)); i <= Math.min(W - 2, Math.ceil(x + rad)); i++) {
        const d2 = dist2(i, j, x, y), t = id(i, j);
        if (d2 > rad * rad || !free(t) || !free(mir(t))) continue;
        if (rng() >= fill * (1 - 0.45 * d2 / (rad * rad + 0.01))) continue;
        put(t, type);
      }
    }
  };
  const field = (x, y, rad, type, fill, min, keepRim) => { // (sure of its size: the stamp, then the free tiles nearest its middle)
    stamp(x, y, rad, type, fill);
    for (const R of [4, 6]) {
      let have = 0;
      const c = [];
      for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(H - 2, Math.ceil(y + R)); j++) for (let i = Math.max(1, Math.floor(x - R)); i <= Math.min(W - 2, Math.ceil(x + R)); i++) {
        const t = id(i, j), d2 = dist2(i, j, x, y);
        if (d2 > R * R) continue;
        if (type === 'fert' ? fert[t] : res[t] === type) have++;
        else if ((free(t) && free(mir(t))) || (keepRim && terrain[t] === T_GROUND && terrain[mir(t)] === T_GROUND && !res[t] && !res[mir(t)] && !fert[t])) c.push([d2, t]);
      }
      c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (let k = 0; k < c.length && have < min; k++) { if (res[c[k][1]]) continue; put(c[k][1], type); have++; }
      if (have >= min) return;
    }
  };
  const oil = (x, y, k) => {
    const c = [];
    for (let j = Math.max(0, Math.floor(y - 3)); j <= Math.min(H - 2, Math.ceil(y + 3)); j++) for (let i = Math.max(1, Math.floor(x - 3)); i <= Math.min(W - 2, Math.ceil(x + 3)); i++) { const t = id(i, j); if (free(t) && free(mir(t))) c.push([dist2(i, j, x, y), t]); }
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of c.slice(0, k)) put(t, R_OIL);
  };
  const bx = Math.floor((x0 + x1) / 2) + (W % 2 ? 0 : 1), by = Math.min(y0 + Math.round(hh * 0.5), y1 - 6);
  // The home station: the standard colony's starter fields (Ore and Crystal first, each at least VFLEET.field), then the rest, and oil.
  field(bx - 4, by - 5, 1.5, R_ORE, 0.9 * stampDens, V.field);
  field(bx + 4, by - 5, 1.5, R_CRYSTAL, 0.9 * stampDens, V.field);
  field(bx + 9, by - 3.5, 1.7, R_ORE, 0.85 * stampDens, V.field);
  field(bx - 10, by + 2.5, 1.6, R_CRYSTAL, 0.85 * stampDens, V.field);
  field(bx - 6, by - 2, 2.5, R_STALK, 0.85 * stampDens, V.stalk);
  stamp(bx - 4, by + 4, 1.4, R_STALK, 0.8 * stampDens);
  stamp(bx + 6, by, 1.8, R_BOULDER, 0.8 * stampDens);
  stamp(bx + 2, by + 4, 1.2, R_BOULDER, 0.7 * stampDens);
  field(bx - 1, by - 6.5, 2.0, 'fert', 0.85, 8);
  for (const [dx, dy] of [[7.5, 4.5], [-9, -4], [8, -8]].slice(0, V.oil)) oil(bx + dx, by + dy, 4);
  stamp(bx - 8, by + 6, 1.4, R_BOULDER, 0.75 * stampDens);
  // The reserve: a small Crystal field out at the station's east end (VFLEET.reserve tiles), by the second Ore field and the
  // twin of the second Crystal field's place: Chips to rebuild Line Ships once the starter fields run dry (the owner's call,
  // Nov 28 2026: a colony out of Crystal could never rebuild its fleet).
  field(bx + V.reserve.at[0], by + V.reserve.at[1], 1.1, R_CRYSTAL, 0.85 * stampDens, V.reserve.n);
  // The rocks: a small Ore and Crystal field on the small one, a richer pair on the middle one (its fields to both colonies alike).
  field(rx - 1, ry - 0.5, 1.2, R_ORE, 0.85, V.spill.n, true);
  field(rx + 1, ry + 0.5, 1.2, R_CRYSTAL, 0.85, V.spill.n, true);
  field(W / 2 - 2.9, H / 2 + 0.5, 1.2, R_ORE, 0.85, V.spill.mid, true); // (each its own twin across the middle: Ore east and west, Crystal north and south)
  field(W / 2 + 0.5, H / 2 + 2.9, 1.2, R_CRYSTAL, 0.85, V.spill.mid, true);
  if (cfg.nuke) {
    let placed = 0;
    for (let tries = 0; tries < 600 && placed < Math.ceil(URANIUM_DEPOSITS / 2); tries++) {
      const i = x0 + 2 + Math.floor(rng() * (x1 - x0 - 4)), j = y0 + 2 + Math.floor(rng() * (y1 - y0 - 4)), t = id(i, j);
      if (!free(t) || !free(mir(t)) || dist(i, j, bx, by) < 7) continue;
      put(t, R_URANIUM);
      placed++;
    }
  }
  // Stone: each home station is topped up to VFLEET.stone (Cement comes from Stone alone).
  {
    const per = clamp(Math.round(RES[R_BOULDER].amount * RPR.amount * V.mul), 1, 255), target = Math.round(V.stone * RPR.amount);
    let have = 0;
    for (let j = st.y0; j <= st.y1; j++) for (let i = st.x0; i <= st.x1; i++) if (res[id(i, j)] === R_BOULDER) have += per;
    const spots = [];
    for (let j = st.y0; j <= st.y1; j++) for (let i = st.x0; i <= st.x1; i++) { const t = id(i, j); if (free(t) && free(mir(t)) && dist(i, j, bx, by) >= 4.5) spots.push(t); }
    spots.sort((a, c) => (dist2(a % W, (a / W) | 0, bx + 3, by + 5) - dist2(c % W, (c / W) | 0, bx + 3, by + 5)) || a - c);
    for (let k = 0; k < spots.length && have < target; k++) { put(spots[k], R_BOULDER); have += per; }
  }
  // Nothing lies off the ground; the station's rim stays clear (a rock's may hold its spill).
  for (let t = 0; t < N; t++) if (terrain[t] !== T_GROUND) { res[t] = R_NONE; fert[t] = 0; }
  for (let j = st.y0; j <= st.y1; j++) for (let i = st.x0; i <= st.x1; i++) { const t = id(i, j); if (rim[t]) for (const u of [t, mir(t)]) { res[u] = R_NONE; fert[u] = 0; } }
  // How much each holds (richer out toward the middle, as on every map).
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) {
    if (!res[t]) continue;
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    const rich = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1;
    amt[t] = clamp(Math.round(RES[res[t]].amount * (res[t] === R_URANIUM ? 1 : RPR.amount) * rich * (SKY_RICH.includes(res[t]) ? V.mul : 1)), 1, 255);
  }
  const twin = (r) => ({ x0: W - 1 - r.x1, x1: W - 1 - r.x0, y0: H - 1 - r.y1, y1: H - 1 - r.y0 });
  return {
    terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    vfleet: { st: [st, twin(st)], rocks: [{ x: rx, y: ry, r: V.rock.r }, { x: W - rx, y: H - ry, r: V.rock.r }, { x: W / 2, y: H / 2, r: V.mid }] },
  };
}

/* ------------------------------------------------------------------ new game */

/** The most players map type `shape` has room for: 4 (Crossroads), 3 (the free-for-all maps) or 2. */
function maxPlayers(shape) { const sh = SHAPE_PRESETS[shape || 0] || {}; return sh.players || (sh.ffa ? 3 : 2); }
/** The fewest players map type `shape` is made for: 2, or 3 on the maps built round three or four colonies. */
function minPlayers(shape) { const sh = SHAPE_PRESETS[shape || 0] || {}; return sh.minPlayers || 2; }

/**
 * Map types with `evenOnly` (Hollowgate) take two or four colonies, never three (the owner's call, Nov 2026; its three-colony layout
 * is parked in cavesMap). A three that arrives (a saved setting, a lobby, a link) becomes two, or four with `up` (a lobby of three people:
 * all of them need a place).
 */
function snapPlayers(shape, n, up) { const sh = SHAPE_PRESETS[shape || 0] || {}; return sh.evenOnly && n === 3 ? (up ? 4 : 2) : n; }
/** Can map type `shape` (a number, or Random: -1) hold exactly `n` colonies? */
function playersFit(shape, n) { return shape < 0 || (n >= minPlayers(shape) && n <= maxPlayers(shape) && snapPlayers(shape, n) === n); }

/** How many players a game asking for `want` gets: as many as the map type has room for (Versus only). */
function playerCount(mode, shape, want) { return mode === 'versus' ? snapPlayers(shape, clamp(Math.round(want) || 2, minPlayers(shape), maxPlayers(shape))) : minPlayers(shape); }

/** Planetary is sized for a solo colony or a two-colony match. */
function mapSizeForPlayers(size, players) {
  return size === PLANETARY_SIZE && players > 2 ? IMMENSE_SIZE : size;
}
/** A map type's smallest size (SHAPE_PRESETS minSize: Long Haul: Seas is Large or bigger): a smaller size asked for plays as that. (maxSize: its biggest, the same way: The Geode.) */
function shapeSize(shape, size) { const sh = SHAPE_PRESETS[shape || 0] || {}; return Math.min(Math.max(size, sh.minSize || 0), sh.maxSize ?? Infinity); }

/**
 * The deep sea (SHAPE_PRESETS seas: Long Haul: Seas): open water DEEP_SEA tiles or more from any land. No bridge, track
 * or Maglev pylon goes there (canRoad, railBlocked, magSpotWhy), so the sea is crossed by ship and by air; rivers and the
 * shallows by the shore bridge as anywhere.
 */
/** Is map type `sh` one with a deep sea (deepSea: Long Haul: Seas and Ithaca I)? */
function seasShape(sh) { return !!sh && !!(sh.seas || sh.world); }
function deepSea(t) {
  if (!S || !S.settings || S.terrain[t] !== T_WATER || !seasShape(SHAPE_PRESETS[S.settings.shape || 0])) return false;
  return shoreDist()[t] >= DEEP_SEA;
}

/**
 * Is this a four-quarter map: Crossroads for three or four players (one corner quarter each; three
 * leave the quarter beside you to the north free)?
 */
function quadMap(st) { const sh = SHAPE_PRESETS[(st && st.shape) || 0] || {}; return !!st && ((st.players >= 3 && !!(sh.cross || sh.quad4)) || (st.players === 4 && !!(sh.city || sh.walker || sh.dam || sh.std4 || sh.summit))); }
/** Does map type `sh` turn four ways with `n` colonies (Crossroads and the four-quarter maps; Passenger Town, the Walking Factory, The Dam and High Relay with four)? */
function quadShape(sh, n) { return !!(sh && (sh.cross || sh.quad4 || ((sh.city || sh.walker || sh.dam || sh.std4 || sh.summit) && n === 4))); }

/**
 * Is this Long Haul 2v2: a tall map with two colonies side by side at each end (south-west, south-east, north-east,
 * north-west in player order), its bottom-left quarter mirrored left to right and end to end onto the others?
 */
function haul4Map(st) { const sh = SHAPE_PRESETS[(st && st.shape) || 0] || {}; return !!st && st.players >= 3 && !!sh.haul4; }

/**
 * Is this 2 vs 2 on a two-colony map (SHAPE_PRESETS pair4: The Narrows and The Vale with four): two colonies side by side at
 * each end, in the order south-west, south-east, north-east, north-west, on the next map size up? Only the half turn holds
 * (the wide gate is on one side), so each colony's twin is the one across from it, players 0 and 2, 1 and 3: the teams are alike.
 */
function pairMap(st) { const sh = SHAPE_PRESETS[(st && st.shape) || 0] || {}; return !!st && st.players === 4 && !!sh.pair4; }

/**
 * Is this Long haul 1 vs 2 (SHAPE_PRESETS v12): three colonies on the long, narrow planet of the 1 vs 1 game, at its
 * size, you alone at the south end and the two others, a team, side by side at the far end?
 */
function vs12Map(st) { const sh = SHAPE_PRESETS[(st && st.shape) || 0] || {}; return !!st && st.players === 3 && !!sh.v12; }

/**
 * Is this The Redoubt (SHAPE_PRESETS fort): player 0 on the hill in the middle (`fort` in generateMap), every other colony
 * round the edges? (In multiplayer, the host's seat: seat 0.)
 */
function fortMap(st) { return !!st && !!(SHAPE_PRESETS[st.shape || 0] || {}).fort; }
/** The Hard Crossing (SHAPE_PRESETS frost): rivers that freeze in winter (its `tidal` layer; see updateSeason in sim.js)? */
function frostMap(st) { return !!st && !!(SHAPE_PRESETS[st.shape || 0] || {}).frost; }
/** The Hard Crossing's river open water at tile t (summer): a bridge, track or pipe can cross it there, as any water; never on the ice. */
function riverOpen(t) { return S.terrain[t] === T_WATER && frostMap(S.settings); }
/** Why nothing can be built on a tile of the `tidal` layer: a tidal flat, or The Hard Crossing's river. */
function flatWhy() { return frostMap(S.settings) ? 'You can\'t build on the river: it freezes in winter and thaws again.' : 'You can\'t build on the tidal flats: the sea covers them at high tide.'; }
/**
 * How many colonies the map's symmetry is laid out for: the players, but on The Redoubt only the edge sites round the hill
 * (the hill, player 0's, is its own: in the middle, the same under any turn). Two or three players there: the half turn
 * (an edge site at each end; with two the far one is free); four: the three-way turn of a round planet.
 */
function layoutSeats(st) { return fortMap(st) ? (st.players === 4 ? 3 : 2) : st.players; }
/** Map width and height for these settings (size and shape); the height stays even so the map mirrors cleanly. */
function mapDims(st) {
  const d = mapDims0(st), sh = SHAPE_PRESETS[st.shape || 0];
  if (sh.world) return { W: PLANET.w, H: PLANET.h };
  if (sh.stilts) return stiltDims(st); // (Stormhold: a grid of deck sections)
  if (sh.rock) return brockDims(st); // (Blackrock: one size for two, one for more)
  if (sh.caldera) return caldDims(st); // (Emerald Caldera: always square)
  // Hollowgate: an odd width (a middle column to mirror about), and wider for four colonies (two side by side in each half).
  if (sh.caves) return { W: (st.players === 4 ? Math.round(d.W * 1.45) : d.W) | 1, H: d.H };
  // The Redoubt: its bigger planet kept within Planetary's tile budget (Immense for four would be half as big again).
  const B = SIZE_PRESETS[PLANETARY_SIZE].w * SIZE_PRESETS[PLANETARY_SIZE].h;
  if (sh.fort && d.W * d.H > B) { const k = Math.sqrt(B / (d.W * d.H)); return { W: 2 * Math.floor((d.W * k) / 2), H: 2 * Math.floor((d.H * k) / 2) }; }
  return d;
}
function mapDims0(st) {
  const size = Math.min(PLANETARY_SIZE, shapeSize(st.shape, mapSizeForPlayers(st.size, st.players)) + (pairMap(st) ? 1 : 0)); // (2 vs 2 on The Narrows and The Vale: the next size's planet, 78% more ground or so)
  const sz = SIZE_PRESETS[size], sh = SHAPE_PRESETS[st.shape || 0];
  // Crossroads for three or four: a square map in four quarters, 80% more ground than for two.
  if (quadMap(st)) { const side = 2 * Math.round(Math.sqrt(sz.w * sz.h * sh.w * sh.h * 1.8) / 2); return { W: side, H: side }; }
  // Long Haul 2v2: its own proportions, the width even too (it is mirrored left to right).
  if (haul4Map(st)) return { W: 2 * Math.round((sz.w * sh.w) / 2), H: 2 * Math.round((sz.h * sh.h) / 2) };
  // Three players: a square map (the planet is the circle inside it), 40% more ground.
  if (layoutSeats(st) === 3 && !vs12Map(st)) { const side = 2 * Math.round(Math.sqrt(sz.w * sz.h * sh.w * sh.h * 1.4) / 2); return { W: side, H: side }; }
  const W = Math.round(sz.w * sh.w), H = 2 * Math.round((sz.h * sh.h) / 2);
  // Long and naval layouts preserve their proportions inside the Standard Planetary tile budget.
  if (size === PLANETARY_SIZE && W * H > sz.w * sz.h) {
    const scale = Math.sqrt((sz.w * sz.h) / (W * H));
    return { W: Math.floor(W * scale), H: 2 * Math.floor(H * scale / 2) };
  }
  return { W, H };
}

/**
 * Are the megastructures in this game (the Lance of Corvane, the Shield Dome, Arrival City, the Orbital Lift, the Deep Core)? The Megastructures setting (on unless the
 * game setup turned it off; a save from before it: off), and in a mission only one that teaches them (S.mission.mega).
 */
function megaOn() { return !!(S && S.settings && S.settings.mega) && (!S.mission || !!S.mission.mega); }

/** Why owner can't build megastructure `type` now ('' if it can): the setting, one per colony, Arrival City's hour (cityOpen). */
function megaBlocked(owner, type) {
  if (!megaOn()) return S && S.mission ? 'No megastructures in this mission.' : 'Megastructures are off in this game (game setup).';
  if (BDEFS[type].gup && !gupWinOn()) return S && S.mission ? 'No Great Uplink in this mission.' : S && S.settings && S.settings.upWin ? 'No Great Uplink on this map: it needs open sky.' : 'The Great Uplink win is off in this game (game setup, beside Victory).';
  if (BDEFS[type].atmos && !atmosOpen()) return `The Atmosphere Engine opens ${Math.round(ATMOS.at / 60)} minutes into a game: in ${fmtSecs(Math.ceil(ATMOS.at - S.time))}.`;
  if (BDEFS[type].deepcore && !deepOpen()) return `The Deep Core opens ${Math.round(DEEP.at / 60)} minutes into a game: in ${fmtSecs(Math.ceil(DEEP.at - S.time))}.`;
  if (BDEFS[type].city && !cityOpen()) return `Arrival City opens ${Math.round(CITY.at / 60)} minutes into a game: in ${fmtSecs(Math.ceil(CITY.at - S.time))}.`;
  if (BDEFS[type].rsv && !rsvOpen()) return `The Reservoir opens ${Math.round(RSV.at / 60)} minutes into a game: in ${fmtSecs(Math.ceil(RSV.at - S.time))}.`;
  if (BDEFS[type].lvl && !lvlOpen()) return `The Leveler opens ${Math.round(LVL.at / 60)} minutes into a game: in ${fmtSecs(Math.ceil(LVL.at - S.time))}.`;
  if (BDEFS[type].sunder && !sunderOpen()) return `The Sundering Ray opens ${Math.round(SUNDER.at / 60)} minutes into a game: in ${fmtSecs(Math.ceil(SUNDER.at - S.time))}.`;
  if (S.buildings.some((b) => !b.dead && b.owner === owner && b.type === type && b.id !== MOVE_OF)) return `One ${BDEFS[type].name} per colony: you have one${S.buildings.some((b) => !b.dead && b.owner === owner && b.type === type && b.built) ? '' : ' under construction'} already.`;
  return '';
}

/**
 * The megastructure being moved while its new spot is checked (startMove; the placing overlay, asMoving): the one per
 * colony rule doesn't count it (MEGA_MOVE). 0 the rest of the time.
 */
let MOVE_OF = 0;
/** fn() with megastructure `id` the one being moved (MOVE_OF), as the overlay and ghost check its new spots. */
function asMoving(id, fn) { const was = MOVE_OF; MOVE_OF = id || 0; try { return fn(); } finally { MOVE_OF = was; } }

/**
 * Is the Great Uplink win in this game (GUP)? The game-setup switch (off unless it was turned on; a save from before it:
 * off), with Megastructures on, in a Versus game (never Colony), and never in the Hollow, which has no sky.
 */
function gupWinOn() { return !!(S && S.settings && S.settings.upWin) && megaOn() && S.mode !== 'colony' && !S.hollow && !S.caves; }

/** Can the Deep Core be built yet (DEEP.at s into a free-play game; at once in a mission that teaches it)? */
function deepOpen() { return !!S && (!!S.mission || S.time >= DEEP.at); }

/** Can the Atmosphere Engine be built yet (ATMOS.at s into a free-play game; at once in a mission that teaches it)? */
function atmosOpen() { return !!S && (!!S.mission || S.time >= ATMOS.at); }

/** Can the Reservoir or the Leveller be built yet (RSV.at, LVL.at s into a free-play game; at once in a mission)? */
function rsvOpen() { return !!S && (!!S.mission || S.time >= RSV.at); }
function lvlOpen() { return !!S && (!!S.mission || S.time >= LVL.at); }

/** Can Arrival City be built yet (CITY.at s into a free-play game; at once in a mission that teaches it)? */
function cityOpen() { return !!S && (!!S.mission || S.time >= CITY.at); }

/** Is this a Nuclear race (the optional Versus setting with uranium and nuclear missiles)? Not in a mission, unless it teaches it. */
function nukeOn() { return !!(S && S.settings && S.settings.nuke) && (!S.mission || !!S.mission.nuke) && !S.hollow; } // (no missiles under the Hollow's roof)

/**
 * Are military buildings, warbots and missiles available? Always in Versus; in Colony free play too
 * (a sandbox to try everything); not in Colony missions, which are about building, unless one teaches defence.
 */
function warOn() { return !!S && (S.mode !== 'colony' || !S.mission || !!S.mission.war); }

/** Is the Research Lab available? In Colony free play, and in a Colony mission that teaches it. */
/** Is the Research Lab in this game? A mission's own `lab` flag; otherwise the Upgrades setting (none in an older save: Colony's on, Versus's off). */
function labOn() {
  if (!S) return false;
  if (S.mission) return S.mode === 'colony' && !!S.mission.lab;
  const u = S.settings && S.settings.upgrades;
  return u ? u !== 'off' : S.mode === 'colony';
}
/** Is the Refit Works in this game (the army's tiers: REFITS)? With the Upgrades setting on Full, or in a mission that teaches it (its own `refit` flag), and where there is an army. */
function refitOn() { return !!S && (S.mission ? !!S.mission.refit : !!S.settings && S.settings.upgrades === 'full') && warOn(); }

/**
 * Is Titanium in this game (settings.advanced: the "Titanium" switch of Custom Game, off unless it was turned on; a save
 * without it: off)? In a mission only one that teaches it (its own `advanced` flag). With it off there is no Titanium on
 * the map, no Plate Mill or Machine Shop to build, and its goods are in no list (liveGoods): the game is exactly the one
 * it was before.
 */
function advOn() { return !!S && (S.mission ? !!S.mission.advanced : !!S.settings && S.settings.advanced === true); }
/** Why there is no Titanium on map type `shape`, in a few words ('' if there can be): The Gray Sound's (oceanOpts). */
function advWhyNot(shape) { const P = SHAPE_PRESETS[shape] || {}; return P.ocean || P.stilts ? 'Not on this map' : ''; }
/** Can the Plate Mill and the Machine Shop be built yet (ADV.at s into a free-play game; at once in a mission that teaches them)? */
function advOpen() { return !!S && (!!S.mission || S.time >= ADV.at); }
/** Why a Plate Mill or a Machine Shop can't be built now ('' if it can): the switch, then the hour. */
function advBlocked(type) {
  if (!advOn()) return S && S.mission ? `No ${BDEFS[type].name} in this mission.` : 'Titanium is off in this game (game setup).';
  return advOpen() ? '' : `The ${BDEFS[type].name} opens ${Math.round(ADV.at / 60)} minutes into a game: in ${fmtSecs(Math.ceil(ADV.at - S.time))}.`;
}
/** Every good there is in this game: all of GOODS with Titanium on (no Plate in a mission without warbots), without its three (ADV_GOODS) with it off. */
function liveGoods() { return !advOn() ? BASE_GOODS : warOn() ? GOODS : ADV_PEACE; }

/*
 * Where the three parts of the Titanium switch hang in the game: js/titanium.js (the land), js/plate.js (the armor) and
 * js/parts.js (Machine Parts) each have their own functions of these, and nothing else calls them. All of it runs only
 * with the switch on, but for the save check. (Many tests load a few files only: hence typeof.)
 */
/** Each step, before the robots are given work (simStep). */
function advStep(dt) {
  if (typeof tiStep === 'function') tiStep(dt);
  if (typeof plateStep === 'function') plateStep(dt);
  if (typeof partsStep === 'function') partsStep(dt);
}
/** What building b wants brought, added to `out` as needsOf has it ([good, n, supply order]). */
function advNeeds(b, out) {
  if (typeof plateNeeds === 'function') plateNeeds(b, out);
  if (typeof partsNeeds === 'function') partsNeeds(b, out);
  if (typeof jugNeeds === 'function') jugNeeds(b, out);
}
/** Their state in the game's fingerprint (hashState). */
function advHash(int, num, str) {
  int(-150);
  if (typeof tiHash === 'function') tiHash(int, num, str);
  if (typeof plateHash === 'function') plateHash(int, num, str);
  if (typeof partsHash === 'function') partsHash(int, num, str);
  if (typeof jugHash === 'function') jugHash(int, num, str);
}
/** Their fields in a save o (checkSaveIn): bad() refuses it. Asked of every save, with the switch on or off. */
function advCheckSave(o, bad) {
  const st = o.settings, M = o.mission;
  if (st && st.advanced != null && typeof st.advanced !== 'boolean') bad();
  if (M && M.advanced != null && typeof M.advanced !== 'boolean') bad();
  for (const b of o.buildings || []) if (b && b.stock && typeof b.stock === 'object') for (const g of ADV_GOODS) { const n = b.stock[g]; if (n != null && !(typeof n === 'number' && n >= 0 && n <= 1e6)) bad(); } // (saves from before Titanium have none of the three)
  if (typeof tiCheckSave === 'function') tiCheckSave(o, bad);
  if (typeof plateCheckSave === 'function') plateCheckSave(o, bad);
  if (typeof partsCheckSave === 'function') partsCheckSave(o, bad);
  if (typeof jugCheckSave === 'function') jugCheckSave(o, bad);
}

/** The resources a building of `type` gathers: its own, plus for Ore Mines uranium in a Nuclear race and Titanium where it is in the game (those first). */
function gatherTypes(type) {
  const g = gatherRes(type);
  if (!g) return [];
  if (type === 'mine' && advOn()) return nukeOn() ? [R_URANIUM, R_TITANIUM, g] : [R_TITANIUM, g];
  return type === 'mine' && nukeOn() ? [R_URANIUM, g] : [g];
}

/** The resource a `type` gathers in this world (its BDEFS gather): in the Hollow a Harvester cuts Bloom veins, not stalks. */
function gatherRes(type) {
  const g = BDEFS[type] && BDEFS[type].gather;
  return g === R_STALK && hollowOn() ? R_VEIN : g;
}

/**
 * A rock face: open ground right against a crag or a cliff (a neighbour a level up or down with no
 * slope between), where a Quarry's worker can cut Stone that never runs out.
 */
function rockFace(t) {
  if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t]) return false;
  const W = S.W, i = t % W, j = (t / W) | 0;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    if (S.terrain[u] === T_ROCK && !(S.uc && ucKeep(u))) return true; // (nobody cuts at the pillars or the mound: js/deep.js)
    if (S.terrain[u] === T_GROUND && S.elev[u] !== S.elev[t] && !canStep(t, u)) return true;
  }
  return false;
}

/** Rock faces within `radius` of (cx, cy) that bots from there can walk to. */
function rockFacesIn(cx, cy, radius) {
  const zone = S.zone[tIdx(cx, cy)], r2 = radius * radius + 0.3;
  let n = 0;
  for (let j = Math.max(0, cy - radius); j <= Math.min(mapRows() - 1, cy + radius); j++) {
    for (let i = Math.max(0, cx - radius); i <= Math.min(S.W - 1, cx + radius); i++) {
      const t = j * S.W + i;
      if (dist2(i, j, cx, cy) <= r2 && S.zone[t] === zone && rockFace(t)) n++;
    }
  }
  return n;
}

/** How many nodes a `type` gatherer at (i, j) could reach. */
function gatherReach(i, j, type) {
  let n = 0;
  for (const r of gatherTypes(type)) n += reachableRes(i, j, BDEFS[type].radius, r);
  return n;
}

/** Is tile t still scorched by a nuclear blast (nothing can be built or paved there)? */
function scorched(t) { return !!(S.scorch && S.scorch[t] > S.time); }
/** Was tile t fertile soil, burned for good by napalm or a Torch (S.burnt: see scorchSoil)? Nothing grows there again. */
function burntSoil(t) { return !!(S.burnt && S.burnt[t]); }
/** Can a Bio Farm plant a crop on tile t: fertile soil, or wet ground (a Water Pump's: IRR) not scorched, and no grove on it? */
function cropSoil(t) { return !!((S.fert[t] || (S.stilt && S.terrain[t] === T_GROUND) /* (Stormhold: a Bio Farm lays soil trays on the deck) */ || (S.wet && S.wet[t] && S.terrain[t] === T_GROUND && !burntSoil(t))) && !(S.grove && S.grove[t])); }

/** Is the resource on tile t a rich deposit (much more than usual, out towards the frontier)? */
function richRes(t) {
  const r = S.res[t];
  if (!r || !RICH_TYPES.includes(r)) return false;
  const pr = RESOURCE_PRESETS[(S.settings && S.settings.rich) ?? DEFAULT_RICH] || RESOURCE_PRESETS[DEFAULT_RICH];
  const sky = S.settings && SHAPE_PRESETS[S.settings.shape || 0].sky && SKY_RICH.includes(r) ? SKY_RES_MUL : 1;
  return S.amt[t] >= RES[r].amount * pr.amount * RICH_MARK * sky;
}

/**
 * opts.mode: 'versus' (race a rival AI to capture its Command Base) or 'colony' (no rival, a bigger
 * map to settle at your own pace). opts.difficulty applies to versus only.
 */
function newGame(opts) {
  gameMoves(true); // (a new game being laid out: dangerMap in js/sim.js)
  try { return layGame(opts); } finally { gameMoves(false); }
}
/** newGame's work. */
function layGame(opts) {
  // A co-op scenario (opts.scen: { id }, see js/scenarios.js): its own map, players, rival and rules, whatever else the options say.
  if (opts.scen && typeof scenOpts === 'function') opts = scenOpts(opts);
  // Horde (opts.horde: { level, goal }, see HORDE): a Colony game on Long haul against the waves from the Maw.
  const horde = opts.horde && typeof opts.horde === 'object' && !opts.mission && !opts.layout ? opts.horde : null;
  const mode = horde || opts.mode === 'colony' ? 'colony' : 'versus';
  const settings = {
    size: clamp(opts.size ?? (horde ? HORDE.size : DEFAULT_SIZE[mode]), 0, SIZE_PRESETS.length - 1),
    rough: clamp(opts.rough ?? DEFAULT_ROUGH, 0, TERRAIN_PRESETS.length - 1),
    rich: clamp(opts.rich ?? DEFAULT_RICH, 0, RESOURCE_PRESETS.length - 1),
    resV: RES_V,
  };
  // (Horde co-op side by side, horde.pair: two colonies, allies at the south end of Long Haul 2v2, the Maw at the north.)
  const pair = !!(horde && horde.pair);
  settings.shape = horde ? hordeShape(pair) : liveShape(clamp(opts.shape ?? 0, 0, SHAPE_PRESETS.length - 1)); // (a removed map type: the one standing in for it)
  if (SHAPE_PRESETS[settings.shape].geode) opts = geodeOpts(opts); // (The Geode: a closed roof, so no events or missiles)
  if (SHAPE_PRESETS[settings.shape].stilts) opts = stiltOpts(opts); // (Stormhold: its own weather)
  if (SHAPE_PRESETS[settings.shape].rock) opts = brockOpts(opts); // (Blackrock: no weather, nothing from the sky)
  if (SHAPE_PRESETS[settings.shape].ocean) opts = oceanOpts(opts); // (The Gray Sound: no events, missiles or megastructures down there)
  // Free-for-all: three players (you and two rivals) on the map shapes that have room for three, or
  // four (you and three rivals) on Crossroads.
  settings.players = playerCount(mode, settings.shape, opts.players);
  settings.size = shapeSize(settings.shape, mapSizeForPlayers(settings.size, settings.players)); // (Long Haul: Seas: Large or bigger)
  settings.nuke = !!opts.nuke;
  settings.mega = opts.mega !== false; // Megastructures (on unless the setup turned them off: megaOn)
  settings.upgrades = UPGRADE_LEVELS.includes(opts.upgrades) ? opts.upgrades : upgradesDefault(mode); // (the Upgrades setting: labOn)
  if (opts.greenWin && opts.mode === 'colony' && !opts.mission) settings.greenWin = true; // (Terraforming stage 5: the Colony goal Made ready, GREEN.goal; set only when on, so older games and saves read as before)
  // The Great Uplink win (off unless the setup turned it on: gupWinOn), alongside any Victory. Not in Colony or the Hollow.
  if (opts.upWin && mode === 'versus' && !SHAPE_PRESETS[settings.shape].hollow && !SHAPE_PRESETS[settings.shape].caves) settings.upWin = true;
  // Titanium (advOn): only when asked for, so older games, saves and replays read as before. Not in Horde, a co-op scenario,
  // Contingency or under the sea (advWhyNot); a mission says for itself (S.mission.advanced).
  if (opts.advanced === true && !horde && !opts.scen && !opts.contingency && !advWhyNot(settings.shape)) settings.advanced = true;
  // The Moveable Command Base (BASE_MOVE in js/sim.js): only when asked for, in Versus against the computer.
  if (opts.moveBase === true && mode === 'versus' && !opts.scen && !opts.contingency && !opts.mission && !baseMoveWhy(settings.shape)) settings.moveBase = true;
  if (opts.fog === true) settings.fog = true; // Fog of war (FOG in js/sim.js): only when asked for
  settings.biome = biomeAllowed(opts.biome, settings.shape) && !(horde && !murmurGround(opts.biome)) ? opts.biome : 'desert'; // (Horde: never the silent moon)
  if (secondBiomeAllowed(opts.biome2, settings.biome, settings.size, settings.shape)) settings.biome2 = opts.biome2;
  if (SHAPE_PRESETS[settings.shape].hollow) settings.biome = 'hollow'; // (the Hollow has its own look, whatever the Biome setting)
  if (SHAPE_PRESETS[settings.shape].caves) delete settings.biome2; // (Hollowgate: the surface's biome is one, the caves' look is the Hollow's)
  if (SHAPE_PRESETS[settings.shape].asteroids || SHAPE_PRESETS[settings.shape].orbital || SHAPE_PRESETS[settings.shape].graveyard || SHAPE_PRESETS[settings.shape].vfleet) { settings.biome = 'lunar'; delete settings.biome2; } // (The Ring, Orbital platforms and The Graveyard have Argos's look and rules, whatever the Biome setting)
  if (SHAPE_PRESETS[settings.shape].world) { settings.biome = 'desert'; delete settings.biome2; settings.worldV = PLANET.ver; if (worldLandingOk(opts.landing)) settings.landing = opts.landing; } // (Ithaca I: a biome for every region, S.region: this one is only what asks for the game's own)
  if (SHAPE_PRESETS[settings.shape].ocean) { settings.biome = 'seafloor'; delete settings.biome2; } // (The Gray Sound: its own sea bed)
  if (SHAPE_PRESETS[settings.shape].forest) { settings.biome = 'jungle'; delete settings.biome2; } // (The Giant Forest: Greenreach)
  if (SHAPE_PRESETS[settings.shape].geode) { settings.biome = 'geode'; delete settings.biome2; } // (The Geode: its own look)
  if (SHAPE_PRESETS[settings.shape].salt) { settings.biome = 'salt'; delete settings.biome2; } // (The Salt Mirror: its own look)
  if (SHAPE_PRESETS[settings.shape].stilts) { settings.biome = 'storm'; delete settings.biome2; } // (Stormhold: its own look)
  if (SHAPE_PRESETS[settings.shape].rock) { settings.biome = 'blackrock'; delete settings.biome2; } // (Blackrock: its own look)
  if (SHAPE_PRESETS[settings.shape].caldera) { settings.biome = 'emerald'; delete settings.biome2; } // (Emerald Caldera: its own look)
  if (modList(opts.mods, mode).length) settings.mods = modList(opts.mods, mode); // challenge modifiers (MODS; see modsSetup)
  settings.scars = scarsOk(opts.scars) ? opts.scars : 'full'; // War scars (SCARS: the Settings menu's, fixed for the game)
  const { W, H } = mapDims(settings);
  // The players people play: you (player 0), or in multiplayer everyone in opts.humans. The rest are the computer's,
  // with the difficulty's head start.
  const humans = Array.isArray(opts.humans) ? opts.humans : [0];
  const rival = (p) => !humans.includes(p);
  const seed = opts.seed >>> 0;
  const diff = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
  // (Four Isles joins allies' islands with a sandbar in a team game.)
  const m = generateMap(seed, W, H, opts.teams && mode === 'versus' && settings.players === 4 && !SHAPE_PRESETS[settings.shape].noTeams ? { ...settings, teams: true } : settings);
  if (opts.layout) opts.layout(m, W, H); // missions hand-place features on their planet
  if (settings.biome2) settings.biomeBoundary = biomeBoundary(m.terrain, W, H, seed);
  S = {
    v: 1, mode, seed, W, H, settings, difficulty: diff, time: 0, nextId: 1, winner: -1, milestone: 0,
    terrain: m.terrain, res: m.res, amt: m.amt, grow: m.grow, elev: m.elev, ramp: m.ramp, fert: m.fert, choke: m.choke, ...(m.vale ? { chokeWide: m.chokeWide, vale: m.vale } : null),
    lava: m.lava || null, ford: m.ford || null, tidal: m.tidal || null, fault: m.fault || null,
    road: new Uint8Array(W * H), rail: new Uint8Array(W * H), pave: new Uint8Array(W * H), wear: new Uint16Array(W * H), paveMark: new Uint8Array(W * H), xdir: new Uint8Array(W * H), oneRoad: true, roadVer: 0, lights: {}, over: {}, sig: {}, scorch: {}, burnt: {}, green: {}, aeFade: [], drought: {}, fires: [],
    plan: new Uint8Array(W * H), planVer: 0, paveRes: {}, owe: new Uint8Array(W * H), railPlan: new Uint8Array(W * H), planQ: [], junPlan: {},
    pipe: new Uint8Array(W * H), pipePlan: new Uint8Array(W * H), pipeVer: 0,
    owner: new Int8Array(W * H).fill(-1), wown: new Int8Array(W * H).fill(-1),
    resRes: new Uint8Array(W * H),
    bAt: new Int32Array(W * H),
    players: Array.from({ length: settings.players }, (_, p) => ({
      id: p,
      absent: mode === 'colony' && p !== 0 && !(pair && p === 1) && !(opts.scenDef && !opts.scenDef.crew && p < opts.scenDef.seats.length), // (a co-op scenario's seats are all colonies)
      ai: (rival(p) && mode !== 'colony') || (p === 0 && !!opts.autoplay),
      mult: rival(p) ? DIFFICULTY[diff].mult : 1,
      boon: rival(p) && mode !== 'colony' && DIFFICULTY[diff].boon ? 1 : 0, // (Sovereign's income: incomeMul)
      lander: 0,
      stats: { built: 0, bots: 0, captured: 0, lost: 0, outposts: 0, startBots: 0, ramps: 0, moved: 0, dismantled: 0, nukes: 0 },
      made: {}, madeBots: {},
      aiT: 0, nextAttack: 0,
    })),
    buildings: [], bots: [], fx: [], decals: [], msgs: [], rallies: [], missiles: [], cans: [], liftFalls: [], rads: [], ruins: [], loot: [],
    dirtyTiles: [], territoryVer: 0, tick: 0, hist: newHistory(settings.players),
  };
  if (settings.fog) S.fog = { seen: S.players.map(() => []) };
  S.farWork = FAR_WORK; // (whose Workers take jobs across a ferry or an Airship line with no charger there: farWorks)
  if (opts.autoplay) S.players[0].mult = DIFFICULTY[diff].mult;
  // Horde: the waves' state (see hordeTick); the Maw goes down at the far end, the absent colony's landing spot.
  if (horde) {
    const lv = hordeLevelOn(horde.level) ? horde.level : DIFFICULTY[horde.level] ? 'warlord' : 'normal'; // (Sovereign: Warlord waves)
    S.horde = { p: 0, lv, goal: horde.goal === 'endless' || hordeLevel(lv).endless ? 'endless' : 'fixed', of: HORDE.waves, n: 0, at: hordeGap(1, lv), warned: 0,
      q: [], open: [], cleared: 0, kills: 0, sides: 0, rr: 0, maw: 0, lanes: [], mx: m.bases[1] ? m.bases[1].x : Math.floor(W / 2), my: m.bases[1] ? m.bases[1].y : 2 };
    // Co-op: side by side (two colonies, allies: the Maw midway across the far end, between the empty landing sites;
    // the waves HORDE.pair.mul times as big), or a shared colony (horde.crew people running it: HORDE.crew).
    const crew = Number.isInteger(horde.crew) ? clamp(horde.crew, 1, 8) : 1;
    if (pair && settings.players >= 4) {
      Object.assign(S.horde, { ps: [0, 1], pair: 1, mul: HORDE.pair.mul, mx: Math.floor(W / 2), my: Math.round((m.bases[2].y + m.bases[3].y) / 2) });
      S.teams = [0, 0, 1, 1];
    } else if (crew > 1) S.horde.mul = Math.min(HORDE.crew.most, 1 + HORDE.crew.per * (crew - 1));
  }
  // Teams: four colonies, two against two, side by side (Crossroads: the two on the left against the two on the right).
  // A team game is won by taking the other team's Command Bases (no Domination or Uplinks).
  if (opts.teams && mode === 'versus' && S.players.length === 4 && !SHAPE_PRESETS[settings.shape].noTeams) { S.teams = [0, 0, 1, 1]; S.victory = 'capture'; } // (not on The Redoubt: free-for-all only)
  // Long haul 1 vs 2: the two at the far end are a team (any Victory: Domination and Uplinks are each colony's own).
  // The Redoubt 1 vs 2 (Players: opts.teams with three): the hill against the two at its ends, allied. The map is the free-for-all's.
  const duo = mode === 'versus' && (vs12Map(settings) || (!!opts.teams && fortMap(settings) && S.players.length === 3));
  if (duo) S.teams = [0, 1, 1];
  if (opts.scenDef) scenInit(opts.scenDef, opts, m); // (a co-op scenario: S.scen, its teams, and Relief column's waves: js/scenarios.js)
  if (m.chokeWide) S.chokeWide = m.chokeWide; // The Narrows: the two lanes and the hill between them (narrowsPlan)
  if (m.spare) S.spare = { x: m.spare.x, y: m.spare.y }; // Crossroads for three: the free quarter's corner
  // The Hollow: its breaches, floating Crystal masses, the Murmur's nest sites and the pillars (see hollowMap).
  // Hollowgate: the cave mask (S.cave) and where its seats, entrances and the Murmur's nest sites are (see cavesMap).
  if (m.caves) { S.cave = m.cave; S.caves = { south: m.caves.south, seats: m.caves.seats, entrances: m.caves.entrances, nests: m.caves.nests, nestsOut: m.caves.nestsOut, variant: m.caves.variant }; }
  if (m.hollow) S.hollow = { breaches: m.hollow.breaches, masses: m.hollow.masses, nests: m.hollow.nests, deep: m.hollow.deep, pillars: m.hollow.pillars, chambers: m.hollow.chambers };
  if (m.world) { S.region = m.region; S.world = m.world; } // (Ithaca I: each tile's biome, and the shape it was made with: js/worldmap.js)
  if (m.forest) forestStart(m.forest); // (The Giant Forest: its trees, ravine and mushrooms: js/forest.js)
  if (m.geode) geodeStart(m.geode); // (The Geode: its crystals: js/geode.js)
  if (m.salt) saltStart(m.salt); // (The Salt Mirror: its crust: js/salt.js)
  if (m.stilt) stiltStart(m.stilt); // (Stormhold: its decks and seabed: js/stormhold.js)
  if (m.brock) brockStart(m.brock); // (Blackrock: its caves: js/blackrock.js)
  if (m.cald) caldStart(m.cald); // (Emerald Caldera: its tubes and surges: js/caldera.js)
  if (typeof caldRules === 'function') caldRules(); // (Emerald Caldera: a Thermal Plant's Fuel)
  if (m.ocean) oceanStart(m); // (The Gray Sound: its caves, bridges, vents and hiding kelp: js/ocean.js)
  mapEventsStart(m);
  if (m.dam) S.dam = m.dam; // (The Dam: its dams, their lakes and floods: damShape)
  // The Spine: the old Accord bore, a road tunnel through the range, no one's till a colony's land takes it (spineShape).
  if (m.summit) S.summit = m.summit; // (High Relay: the peak, its Uplink's tile and its roads)
  if (m.spine) { S.spine = m.spine; for (const t of m.spine.bore) { S.road[t] = 1; S.pave[t] = 1; S.wown[t] = -1; } S.roadVer++; }
  if (m.orbital) S.orb = orbInit(m.orbital, m.bases); // (Orbital platforms: its decks, drawbridges and control boxes: orbitalMap)
  if (m.grave) S.grave = { hulks: m.grave.hulks, core: m.grave.core, owner: -1, jam: 0, held: 0, paid: 0 }; // (The Graveyard: its hulks and the Arbiter: graveMap, graveTick)
  if (m.vfleet) S.vf = { st: m.vfleet.st, rocks: m.vfleet.rocks }; // (The Void Fleet: its home stations and rocks: voidMap; the Flagships, vfSetup)
  const preRes = S.res.slice(), preAmt = S.amt.slice(); // (what the town or the yard cuts at home is laid again beside it: homeFieldFloor)
  if (SHAPE_PRESETS[settings.shape].city) townSetup(seed, m.bases); // (Passenger Town: the empty town between the bases)
  if (SHAPE_PRESETS[settings.shape].walker) walkerSetup(m.bases); // (the Walking Factory: its yard and loop round the middle)
  if (!opts.layout && !['hollow', 'caves', 'orbital', 'asteroids', 'graveyard', 'vfleet', 'world', 'ocean', 'stilts', 'rock'].some((k) => SHAPE_PRESETS[settings.shape][k])) {
    // (The Redoubt: the edge sites by their symmetry, the hill on its own.)
    if (fortMap(settings)) { if (m.bases.length > 1) homeFieldFloor(m.bases.slice(1), settings, preRes, preAmt); homeFieldFloor(m.bases.slice(0, 1), settings, preRes, preAmt, true); }
    else homeFieldFloor(m.bases, settings, preRes, preAmt); // (what a later layer cut from the starter fields: see homeFieldFloor)
  }
  // Planetary events (see EVENTS): the first one comes after EVENT_FIRST seconds.
  if (opts.events) { S.events = true; S.event = null; S.nextEvent = EVENT_FIRST; }
  // The Bloom tide (BLOOM_TIDE): on the Bloom, with Planetary events on and its own switch (on unless set off), never in a mission.
  if (opts.events && opts.bloomTide !== false && settings.biome === 'alien' && !opts.mission) tideStart();
  // The Carrier drop (CARRIER_DROP): with Planetary events on and its own switch (on unless set off), never in a mission.
  if (opts.events && opts.carrierDrop !== false && !opts.mission && cdMapOk()) cdStart();
  // The Ring eclipse (ECLIPSE): the same, on maps under the sky.
  if (opts.events && opts.eclipse !== false && !opts.mission && eclMapOk()) eclStart();
  // Flood season (FLOOD): the same, on maps with rivers or lakes.
  if (opts.events && opts.floodSeason !== false && !opts.mission && fsMapOk()) fsStart();
  // Unlimited resources (a testing option on the new-game screen): see unlimitedTopUp.
  if (opts.unlimited && !opts.mission) S.unlimited = true;
  // How the game is won (Versus): see VICTORY. Capture unless another way was picked.
  if (mode === 'versus' && !opts.mission && !opts.layout && (!S.teams || duo || opts.victory === 'territories') && VICTORY[opts.victory] && opts.victory !== 'capture') S.victory = opts.victory;
  if (S.victory === 'uplinks' && (m.hollow || m.caves || m.vfleet)) delete S.victory; // (no Uplinks in the Hollow, which the Pathfinder never mapped, nor on The Void Fleet, won by Capture or by the Flagship: Capture)
  // The Murmur (see MURMUR and WILD): opts.murmur ('off', 'quiet' or 'active'); unset, the map type's own (SHAPE_PRESETS
  // murmur: the Hollow, their lair, has them Active) except on a hand-made map (a mission's: it switches them on in its
  // setup, see missionOptions), else off. An older Colony game's switch (opts.wildlife) is Active. Never on a silent
  // biome (Argos: see murmurGround). The nests go down once the landing sites are in (murmurStart; in the Hollow, on
  // the sites its map laid out: placeHollowNests).
  const hand = !!(opts.layout || opts.setup || opts.mission);
  let murmur = horde ? 'active' : murmurLevelOk(opts.murmur) ? opts.murmur : opts.wildlife && mode === 'colony' && !hand ? 'active' : !hand && murmurLevelOk(SHAPE_PRESETS[settings.shape].murmur) ? SHAPE_PRESETS[settings.shape].murmur : 'off';
  if (!murmurGround(settings.biome) || !murmurShape(settings.shape)) murmur = 'off'; // (nor on a map type without room for nests)
  // Each computer player's doctrine (PERSONALITIES): opts.styles names one for each computer player in turn (the
  // computer's colonies in player order: in Custom Game players 1, 2, 3; in multiplayer the ones nobody took), else
  // opts.style names one for them all. 'random' deals one at random, picked from the planet's seed, that no other
  // computer player has (the ones asked for by name are taken out first). Missions and tests that don't ask get the
  // Steward (balanced). (Only from the game's setup, so every device in a multiplayer game deals the same ones.)
  {
    const rng = makeRng(seed ^ 0x2f6a1c3b);
    const seats = S.players.filter((P) => P.ai && !P.absent && rival(P.id));
    const want = (P) => { const k = Array.isArray(opts.styles) ? opts.styles[seats.indexOf(P)] : undefined; return isDoctrine(k) || k === 'random' ? k : opts.style; };
    const pool = PERSONALITY_ORDER.filter((k) => !seats.some((P) => want(P) === k));
    for (const P of S.players) {
      if (!P.ai || P.absent) continue;
      if (P.id === 0 || !rival(P.id)) { P.style = 'balanced'; continue; }
      const k = want(P);
      if (isDoctrine(k)) { P.style = k; continue; }
      if (k !== 'random') { P.style = 'balanced'; continue; }
      if (!pool.length) pool.push(...PERSONALITY_ORDER); // (more on Random than doctrines left over: they may repeat)
      P.style = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    }
    for (const P of S.players) if (P.style && PERSONALITIES[P.style].econ) P.mult *= PERSONALITIES[P.style].econ;
  }
  S.byId = new Map();
  for (let p = 0; p < S.players.length; p++) {
    if (S.players[p].absent) continue;
    const base = m.bases[p];
    const L = addBuilding(p, 'lander', base.x, base.y, true);
    S.players[p].lander = L.id;
    if (S.players[p].ai && mode !== 'colony') L.ammoKeep = AI_LANDER_AMMO; // (the rival's Keep Ammo here for its guards: see aiLogistics)
    for (const g in START_STOCK) L.stock[g] = START_STOCK[g] + (rival(p) ? DIFFICULTY[diff].bonus : 0);
    // (Hollowgate: a colony that starts inside has no way to make Fiber, one outside little Ore or Crystal: its opening stock is bigger by what it lacks, CAVES.stock.)
    const inCave = !!(m.caves && m.caves.seats[p] && m.caves.seats[p].inside);
    if (m.caves) for (const g in CAVES.stock[inCave ? 'inside' : 'outside']) L.stock[g] = (L.stock[g] || 0) + CAVES.stock[inCave ? 'inside' : 'outside'][g];
    // (The Hollow, and a colony inside the caves: nothing grows, so a Worker comes down in the Agribot's place.)
    for (const type in START_BOTS) for (let k = 0; k < START_BOTS[type]; k++) enterBuilding(addBot(p, (m.hollow || inCave) && type === 'agribot' ? 'worker' : type, base.x, base.y), L);
    for (let k = 0; k < (horde ? HORDE.start.warbot : mode === 'colony' ? 0 : START_WARBOTS); k++) {
      const w = addBot(p, 'warbot', base.x, base.y);
      enterBuilding(w, L);
    }
    S.players[p].stats.startBots = S.players[p].stats.bots;
  }
  if (S.stilt) stiltHomes(); // (Stormhold: whose each home platform is, more stock, and the salvage)
  if (S.brock) brockHomes(); // (Blackrock: more stock, a Tunneler and a Grove Lamp)
  if (S.ocean) for (const b of S.buildings) if (b.type === 'lander') seaUp(b); // (The Gray Sound: a Command Base comes down with its dome)
  modsSetup(humans);
  computeZones();
  computeTerritory();
  for (const P of S.players) { const L = getE(P.lander); if (L) starterRoads(L); }
  // Reserve the canyon's scarce landing pads before the Murmur claim the river flats.
  const grandCanyon = SHAPE_PRESETS[settings.shape].grandCanyon;
  if (grandCanyon) placePosts(seed);
  if (murmur !== 'off') murmurStart(murmur);
  // The Hollow's side chambers: robot parts laid out in rows, crates for warbots to carry home (they never rot).
  if (m.hollow) for (const r of m.hollow.relics) if (!S.bAt[tIdx(r.x, r.y)]) addLoot(r.x, r.y, r.goods, true);
  if (S.region) worldLandmarks(seed);
  if (!grandCanyon) placePosts(seed);
  if (S.victory === 'uplinks' || (S.summit && mode === 'versus')) placeUplinks(seed); // (High Relay: its one Uplink with any Victory)
  if (S.victory === 'territories' && (typeof ttyPlace !== 'function' || noTerrWhy(settings.shape) || !ttyPlace(seed))) delete S.victory; // (Territories: js/territories.js; no room for them: Capture)
  if (S.terr && opts.supply) { settings.supply = true; S.terr.sup = { b: [] }; } // (Supply lines: every new Territories game's, js/territories.js; set only when asked for, so older games, saves and replays read as before)
  if (S.scen) scenSetup(); // (a co-op scenario's head starts: js/scenarios.js)
  if ((opts.movingNight || opts.localStorms) && typeof skiesStart === 'function') skiesStart(opts); // (Moving night and Local storms: js/skies.js)
  if (opts.setup) opts.setup(S);
  clearPadGround(mode === 'versus' && !hand && nColonies() > 1); // (no deposits on a Trade Post's pad: moved just off it, the map's symmetry kept)
  if (spaceMap() && mode === 'versus' && !hand) spaceSetup(seed); // (space: the drifting asteroids' lanes and the derelict modules)
  if (S.vf && mode === 'versus' && !hand) vfSetup(); // (The Void Fleet: each colony's Flagship, parked off its station)
  S.decor = makeDecor();
  if (S.orb || S.grave || S.vf || (S.ocean && S.ocean.reef)) S.decor.fill(0); // (no plants on a station's decks, nor on a wreck's)
  if (S.orb) orbRoads(); // (and the lowered bridges carry roads)
  for (const p of S.posts) S.decor[tIdx(p.x, p.y)] = 0; // (no plants on a landing pad)
  if (S.landmarks && typeof lmDecor === 'function') lmDecor(); // (nor on a landmark's ground: js/landmarks.js)
  if (S.town) for (let j = S.town.y0; j <= S.town.y1; j++) for (let i = S.town.x0; i <= S.town.x1; i++) if (townIn(i, j)) S.decor[j * S.W + i] = 0; // (nor in Passenger Town's streets)
  if (S.walker) for (let t = 0; t < S.W * S.H; t++) if (walkerYard(t % S.W, (t / S.W) | 0)) S.decor[t] = 0; // (nor on the Walking Factory's yard)
  for (const u of S.uplinks || []) S.decor[tIdx(u.x, u.y)] = 0;
  if (S.terr) for (const m of S.terr.m) S.decor[tIdx(m.x, m.y)] = 0; // (nor on a territory's relay mast)
  if (S.space) for (const m of S.space.mods) for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) S.decor[tIdx(m.x + di, m.y + dj)] = 0; // (nor on a derelict module)
  scarSetup(); // (War scars: its layers and lists)
  if (opts.caves === true && !opts.layout && typeof ugMake === 'function' && !ugWhyNot(settings.shape) && !S.horde && !S.scen && !opts.contingency) ugMake(seed); // (Caves under the map: js/caves.js; only when asked for, so older games and saves play as before)
  if (S.brock) brockLast(); // (Blackrock: every layer as long as its grid)
  if (opts.under && S.ug) opts.under(S); // (a mission's setup down in the caves: What Lies Under)
  if (settings.advanced && !opts.layout && !S.mission && typeof tiPlace === 'function') tiPlace(seed); // (Titanium's spots: js/titanium.js; last of all, so that nothing else moves for them)
  // A word on how this kind of planet plays.
  const SH = SHAPE_PRESETS[settings.shape], quadTip = quadMap(settings) && (settings.players === 3 ? SH.spareTip : SH.quadTip);
  const L0 = getE(S.players[ME] ? S.players[ME].lander : 0), tip = !S.mission && (mode === 'versus' || SH.hollow) && (quadTip || (S.caves && S.caves.seats[ME] ? (S.caves.seats[ME].inside ? SH.tipIn : SH.tipOut) : SH.rivalTip && ME !== 0 ? SH.rivalTip : SH.tip)); // (The Redoubt: the hill's tip is player 0's)
  if (tip && L0) postMsg(ME, tip, L0.x, L0.y, 'info');
  for (const b of S.buildings) if (BDEFS[b.type].airfield && !b.rwy) runwayEnds(b); // (one put out ready-made has its runway from the start)
  return S;
}

/**
 * The starter fields' floor, once every layer of the map is down (generateMap's floorField lays it; a later layer can cut
 * a starter field again: the Walking Factory's yard, Passenger Town's streets). First, the Ore and
 * Crystal that the town or the yard cut within HOME_CUT_R tiles of a Command Base (`pre`, `preAmt`: the map before them;
 * Passenger Town's streets run over a colony's second fields, out in front of its base) are laid again just outside, as
 * many tiles as rich, round the free tiles nearest where they lay. Then each colony's home, within HOME_FIELD_R tiles of
 * its Command Base, holds at least HOME_FIELD Ore and HOME_FIELD Crystal tiles: short of that, the field nearest the base
 * grows by the free tiles nearest it (open ground on the base's level, off the landing zone, the town and the yard). Laid
 * on player 0's home and copied onto each twin with the map's symmetry (the half turn, the quarter turns, Long Haul 2v2's
 * mirrors); three colonies on a turned map are each made up on their own (the turn is rounded, so tile for tile does not
 * hold), to the same count. Last, Fuel: each colony has an oil seep it walks to within HOME_OIL.r tiles, or one is laid
 * (see HOME_OIL), with the same symmetry. (The Redoubt: called for the edge sites, by their symmetry, and for the hill
 * with `solo`: bases[0] alone, no twins.)
 */
const HOME_FIELD_R = 9, HOME_CUT_R = 16;
function homeFieldFloor(bases, st, pre, preAmt, solo) {
  const W = S.W, H = S.H, N = W * H, sh = SHAPE_PRESETS[st.shape || 0] || {}, quad = quadMap(st), h4 = haul4Map(st);
  const np = solo ? 1 : quad || h4 ? 4 : layoutSeats(st) === 3 ? 3 : 2; // (solo: one colony with no twins, The Redoubt's hill)
  const mir = (t) => N - 1 - t, lr = (t) => t - (t % W) + (W - 1 - (t % W)), tb = (t) => (H - 1 - ((t / W) | 0)) * W + (t % W), r4 = (t) => (t % W) * W + (W - 1 - ((t / W) | 0));
  const orbit = (t) => solo ? [t] : h4 ? [t, lr(t), mir(t), tb(t)] : np === 2 || sh.twin ? [t, mir(t)] : quad ? [t, r4(t), r4(r4(t)), r4(r4(r4(t)))] : [t];
  const free = (t, e) => {
    const i = t % W, j = (t / W) | 0;
    if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || S.terrain[t] !== T_GROUND || S.res[t] || S.fert[t] || S.ramp[t] || S.elev[t] !== e) return false;
    if ((S.tidal && S.tidal[t]) || (S.fault && S.fault[t]) || (S.lava && S.lava[t]) || (S.ford && S.ford[t])) return false;
    if (bases.some((b) => b && dist2(i, j, b.x, b.y) <= 3.9 * 3.9)) return false; // (the landing zone)
    return !(S.town && townIn(i, j)) && !(S.walker && walkerYard(i, j));
  };
  const amtOf = (r) => clamp(Math.round(RES[r].amount * (RESOURCE_PRESETS[st.rich ?? DEFAULT_RICH] || RESOURCE_PRESETS[DEFAULT_RICH]).amount * (sh.seas ? 1 : sh.haulRich || 1)), 1, 255); // (Long Haul: Seas: the home land's are plain)
  const homes = np === 3 ? bases.slice(0, 3) : pairMap(st) ? bases.slice(0, 2) : [bases[0]]; // (2 vs 2 side by side: the south's two, each with its twin across)
  for (const b of homes) {
    if (!b) continue;
    const e = S.elev[b.y * W + b.x];
    // What the town or the yard cut (only theirs: the map's own fields are as generateMap laid them).
    for (const r of pre ? [R_ORE, R_CRYSTAL] : []) {
      const lost = [];
      for (let t = 0; t < N; t++) if (pre[t] === r && S.res[t] !== r && dist2(t % W, (t / W) | 0, b.x, b.y) <= HOME_CUT_R * HOME_CUT_R) lost.push(t);
      if (!lost.length) continue;
      const cx = lost.reduce((a, t) => a + (t % W), 0) / lost.length, cy = lost.reduce((a, t) => a + ((t / W) | 0), 0) / lost.length;
      const amt = Math.round(lost.reduce((a, t) => a + preAmt[t], 0) / lost.length), c = [];
      for (let t = 0; t < N; t++) {
        const i = t % W, j = (t / W) | 0;
        if (dist2(i, j, b.x, b.y) > (HOME_CUT_R + 2) * (HOME_CUT_R + 2) || !orbit(t).every((u) => free(u, e))) continue;
        c.push([dist2(i, j, cx, cy), t]);
      }
      c.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      let laid = 0;
      for (let k = 0; k < c.length && laid < lost.length; k++) {
        if (!orbit(c[k][1]).every((u) => free(u, e))) continue;
        for (const u of orbit(c[k][1])) { S.res[u] = r; S.amt[u] = amt; if (S.grow) S.grow[u] = 1; }
        laid++;
      }
    }
    for (const r of [R_ORE, R_CRYSTAL]) {
      let have = 0, near = -1, nd = Infinity;
      for (let j = Math.max(0, b.y - HOME_FIELD_R); j <= Math.min(H - 1, b.y + HOME_FIELD_R); j++) for (let i = Math.max(0, b.x - HOME_FIELD_R); i <= Math.min(W - 1, b.x + HOME_FIELD_R); i++) {
        const d = dist2(i, j, b.x, b.y);
        if (d > HOME_FIELD_R * HOME_FIELD_R || S.res[j * W + i] !== r) continue;
        have++;
        if (d < nd) { nd = d; near = j * W + i; }
      }
      if (have >= HOME_FIELD) continue;
      // (no field at home at all: the standard starter spot, up and to the side of the base)
      const fx = near >= 0 ? near % W : b.x + (r === R_ORE ? -4 : 4), fy = near >= 0 ? (near / W) | 0 : b.y - 5, c = [];
      for (let j = fy - 4; j <= fy + 4; j++) for (let i = fx - 4; i <= fx + 4; i++) {
        if (i < 0 || j < 0 || i >= W || j >= H || dist2(i, j, b.x, b.y) > HOME_FIELD_R * HOME_FIELD_R) continue;
        const t = j * W + i;
        if (orbit(t).every((u) => free(u, e))) c.push([dist2(i, j, fx, fy), t]);
      }
      c.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      for (let k = 0; k < c.length && have < HOME_FIELD; k++) {
        if (!orbit(c[k][1]).every((u) => free(u, e))) continue;
        for (const u of orbit(c[k][1])) { S.res[u] = r; S.amt[u] = near >= 0 ? S.amt[near] : amtOf(r); if (S.grow) S.grow[u] = 1; } // (as rich as the field it joins)
        have++;
      }
    }
    // Fuel at home (HOME_OIL): an oil seep the colony walks to within HOME_OIL.r tiles. Short of one (the map's own
    // features covered the fields beyond and in the middle: a massif, the town, the yard), a seep of
    // HOME_OIL.tiles is laid HOME_OIL.near to far tiles out, on open ground this colony walks to, each twin on ground its
    // own colony walks to (the same spot on every side).
    const reach = walkFrom(b);
    let oil = false;
    for (let j = Math.max(0, b.y - HOME_OIL.r); j <= Math.min(H - 1, b.y + HOME_OIL.r) && !oil; j++) for (let i = Math.max(0, b.x - HOME_OIL.r); i <= Math.min(W - 1, b.x + HOME_OIL.r); i++) {
      const t = j * W + i;
      if (S.res[t] === R_OIL && reach[t] && dist2(i, j, b.x, b.y) <= HOME_OIL.r * HOME_OIL.r) { oil = true; break; }
    }
    if (oil) continue;
    // (The twins only need open ground: the map's symmetry is exact here, so a twin lies on ground its own colony walks to.)
    const ok = (t) => orbit(t).every((u) => free(u, S.elev[u]));
    const c = [];
    for (let j = Math.max(1, Math.floor(b.y - HOME_OIL.far)); j <= Math.min(H - 2, Math.ceil(b.y + HOME_OIL.far)); j++) for (let i = Math.max(1, Math.floor(b.x - HOME_OIL.far)); i <= Math.min(W - 2, Math.ceil(b.x + HOME_OIL.far)); i++) {
      const t = j * W + i, d = dist(i, j, b.x, b.y);
      if (d < HOME_OIL.near || d > HOME_OIL.far || !reach[t] || !ok(t)) continue;
      let room = 0; // (open ground round it for the rest of the seep)
      for (const u of [t - 1, t + 1, t - W, t + W]) if (ok(u)) room++;
      if (room < 2) continue;
      c.push([Math.abs(d - (HOME_OIL.near + HOME_OIL.far) / 2) - room * 0.5, t]);
    }
    c.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    if (!c.length) continue;
    const o = c[0][1], oi = o % W, oj = (o / W) | 0, near = [];
    for (let j = oj - 1; j <= oj + 1; j++) for (let i = oi - 1; i <= oi + 1; i++) near.push([dist2(i, j, oi, oj), j * W + i]);
    near.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    let laid = 0;
    for (const [, t] of near) {
      if (laid >= HOME_OIL.tiles || !reach[t] || !ok(t)) continue;
      for (const u of orbit(t)) { S.res[u] = R_OIL; S.amt[u] = amtOf(R_OIL); if (S.grow) S.grow[u] = 1; }
      laid++;
    }
  }
}
/**
 * The tiles a robot walks to from (b.x, b.y), as a mask: over ground, roads and fords (homeFieldFloor, before any road;
 * placePosts and placeUplinks). With `tide`, over the tidal flats too, as at low tide.
 */
function walkFrom(b, tide) {
  const W = S.W, N = W * S.H, m = new Uint8Array(N), s = b.y * W + b.x, q = [s], fl = tide && S.tidal;
  m[s] = 1;
  for (let h = 0; h < q.length; h++) {
    const a = q[h], i = a % W;
    for (const u of [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W]) {
      if (u < 0 || u >= N || m[u]) continue;
      if (fl && (fl[a] || fl[u]) ? !(walkable(u) || fl[u]) : !walkable(u) || !canStep(a, u)) continue;
      m[u] = 1; q.push(u);
    }
  }
  return m;
}

/** The biome of the current game. */
function biome() { return (S && S.settings && S.settings.biome) || 'desert'; }
/** The biome under the middle of the view (Ithaca I: js/worldview.js), or the game's own: what a whole view's weather, light and sounds go by. For the eye and the ear only, never the rules. */
function viewBiome() { return S && S.region && typeof R === 'object' && R.world && R.world.of === S && R.world.view ? R.world.view : biome(); }

/**
 * The biome of tile t, on any map: Ithaca I's region there (S.region: js/worldmap.js; open sea counts as the nearest
 * land's), the second biome's where a map with two has it, or the game's own. The one way for the rules to ask.
 */
function biomeAt(t) {
  if (S && S.ug) t = ugFold(t); // (in a cave: that of the ground above)
  if (S && S.region) return BIOME_ORDER[S.region[t] & 31] || biome();
  const b2 = S && S.settings && S.settings.biome2;
  if (!b2) return biome();
  return biomeMixAt(t % S.W, (t / S.W) | 0, S.W, S.H, S.seed, S.settings.biomeBoundary) >= 0.5 ? b2 : biome();
}
/** Is the water on tile t lava (the Cinderlands' lakes; the open sea off them is sea)? */
function lavaWater(t) { return S.region ? !(S.region[t] & WORLD_SEA) && biomeAt(t) === 'volcanic' : biome() === 'volcanic'; }

/** Signed distance along the seed’s winding biome frontier. */
function biomeFrontierAt(x, y, w, h, seed) {
  const a = Math.floor(hash2(0, 0, seed ^ 0x4145) * 8) * Math.PI / 4;
  const nx = (x + 0.5) / w - 0.5, ny = (y + 0.5) / h - 0.5;
  const bend = (fbm(nx * 5, ny * 5, (seed % 100000) + 117, 2) - 0.5) * 0.35;
  return nx * dcos(a) + ny * dsin(a) + bend;
}

/** Place the middle of the transition so the primary biome covers 65% of the original land. */
function biomeBoundary(terrain, w, h, seed) {
  const land = [];
  for (let t = 0; t < terrain.length; t++) {
    if (terrain[t] === T_GROUND || terrain[t] === T_ROCK) land.push(biomeFrontierAt(t % w, (t / w) | 0, w, h, seed));
  }
  const primary = Math.round(land.length * 0.65);
  if (primary < 1 || primary === land.length) return 0;
  land.sort((a, b) => a - b);
  return (land[primary - 1] + land[primary]) * 0.5;
}

/** The seed supplies the direction and bends; the boundary is saved even if terrain changes. */
function biomeMixAt(x, y, w, h, seed, boundary = 0) {
  const v = clamp(0.5 + (biomeFrontierAt(x, y, w, h, seed) - boundary) / 0.2, 0, 1);
  return Math.fround(v * v * (3 - 2 * v));
}

/** Plant variants from both regions intermingle in the transition. */
function secondBiomePlant(x, y, seed, mix) {
  return mix > 0 && (mix >= 1 || hash2(x, y, seed ^ 0x5a95) < mix);
}

/** Is this game in the Hollow (the Murmur's cavern lair: see hollowMap)? */
function hollowOn() { return !!(S && S.hollow); }

/**
 * Why building `type` is out on this map for space's sake ('' if it isn't): out in space (spaceMap) no Airfield, Mooring
 * Mast or Flak Gun (spacecraft fly from Launch Pads; Point-Defence takes Flak's place); anywhere else no Launch Pad or
 * Point-Defence Turret (BDEFS space). The build menu leaves them out altogether (spaceHidden).
 */
function spaceOff(type) {
  const def = BDEFS[type];
  if (!def || !S || !S.settings) return '';
  if (S.ocean) return seaOff(type); // (The Gray Sound: what doesn't work under the sea: js/ocean.js)
  if (S.geode && gemOff(type)) return gemOff(type); // (The Geode: what a closed roof rules out: js/geode.js)
  if (S.stilt && stiltOff(type)) return stiltOff(type); // (Stormhold: what needs land: js/stormhold.js)
  if (S.brock && brockOff(type)) return brockOff(type); // (Blackrock: what needs a sky: js/blackrock.js)
  if (def.stilts && !S.stilt) return `The ${def.name} can only be built on Stormhold.`;
  if (def.rock && !S.brock) return `The ${def.name} can only be built on Blackrock.`;
  if (def.sea && !S.stilt) return `The ${def.name} can only be built on the ocean floor maps.`;
  if (spaceMap()) {
    if (def.airfield || def.mast) return 'No aircraft in space. Build a Launch Pad for spacecraft.';
    if (def.flak) return 'No Flak Gun in space. Build a Point-Defense Turret instead.';
    return '';
  }
  return def.space ? `The ${def.name} can only be built on the space maps.` : '';
}
/** Is building `type` left out of the build menu on this map (spaceOff)? */
function spaceHidden(type) { return !!spaceOff(type); }

/**
 * Why a `type` can't be built in this game's world at all ('' if it can): in the Hollow, no aircraft fly underground
 * (no Airfields, and no missiles: no Missile Factory, Silo or Nuclear race), nothing grows without light (no Grove Planters or Bio Farms), and there are no Trade Posts to dock
 * at (no Trade Terminals: the Pathfinder never mapped it). canPlace says so, and the build menu greys them out.
 */
function worldBan(type, t) {
  // (Space, phase 1: out in space nothing flies on wings and no Flak fires; the Launch Pad and Point-Defence are for space alone: spaceOff.)
  const sp = spaceOff(type);
  if (sp) return sp;
  if (S && S.ocean) return t === undefined ? '' : seaSpotWhy(type, t);
  if (S && S.brock && BDEFS[type] && BDEFS[type].door && t !== undefined && !wkOn(t)) return 'A Blast Door goes in a dug tunnel.';
  if (BDEFS[type] && BDEFS[type].lamp) return lampWhy(type, t); // (grow lamps, for caves alone: js/lamps.js)
  // (Terraforming stage 2: nothing to grow on the moon or under a cavern roof, and no water in the lava lakes.)
  if (BDEFS[type] && BDEFS[type].t2) {
    if (biome() === 'lunar') return 'Nothing can grow on Argos: there is no air or water for soil, groves or irrigation.';
    if (hollowOn()) return 'Nothing can grow on this map: there is no light underground.';
    if (S && S.ug && t !== undefined && !(S.brock && BDEFS[type].wpump)) { const w = caveBan('grower', t) && 'There is no light in the caves. Build it on the surface.'; if (w) return w; }
    if (BDEFS[type].wpump && biome() === 'volcanic') return 'No Water Pump in the Cinderlands: its lakes are lava.';
    if (S && S.caves && t !== undefined) { const w = caveBan('grower', t); if (w) return w; }
  }
  if (BDEFS[type] && BDEFS[type].seedmast && biome() === 'lunar') return 'No Seed Mast on Argos: there is no Ring Crystal here to seed from.';
  if (BDEFS[type] && BDEFS[type].city && biome() === 'lunar') return 'Arrival City can\'t be built on Argos.';
  if (BDEFS[type] && BDEFS[type].atmos && biome() === 'lunar') return 'No Atmosphere Engine on Argos: there is no air here.';
  // (Terraforming stage 5: no air for the Dew Towers to wring water from on the moon, and neither big project under the cavern roof.)
  if (BDEFS[type] && BDEFS[type].rsv && biome() === 'lunar') return 'No Reservoir on Argos: there is no air here to condense water from.';
  if (BDEFS[type] && BDEFS[type].lvl && biome() === 'lunar') return 'The Leveler can\'t be built on Argos.';
  if (BDEFS[type] && (BDEFS[type].rsv || BDEFS[type].lvl) && hollowOn()) return `The ${BDEFS[type].name} can't be built in the Hollow.`;
  if (S && S.ug && t !== undefined) { const w = caveBan(type, t); if (w) return w; } // (the caves under the map: what the roof rules out)
  if (S && S.caves) { // (Hollowgate: the Pathfinder never mapped the caves, so no Trade Posts anywhere; and what the roof rules out, tile by tile)
    if (BDEFS[type] && BDEFS[type].terminal) return 'No Trade Posts on this map, so there is nowhere to dock a Trade Terminal.';
    return t === undefined ? '' : caveBan(type, t);
  }
  if (!hollowOn()) return '';
  if (BDEFS[type] && BDEFS[type].atmos) return 'No Atmosphere Engine in the Hollow: it needs open sky.';
  if (BDEFS[type] && BDEFS[type].gup) return 'No Great Uplink in the Hollow: it needs open sky.';
  if (BDEFS[type] && BDEFS[type].lift) return 'No Orbital Lift in the Hollow: it needs open sky.';
  if (BDEFS[type] && BDEFS[type].terminal) return 'No Trade Posts in the Hollow, so there is nowhere to dock a Trade Terminal.';
  if (BDEFS[type] && (BDEFS[type].airfield || BDEFS[type].mast)) return 'No aircraft on this map: it is underground.';
  if (BDEFS[type] && (BDEFS[type].mdriver || BDEFS[type].catcher)) return 'No Mass Driver on this map: it is underground.';
  if (BDEFS[type] && BDEFS[type].lance) return 'No Lance of Corvane on this map: it is underground.';
  // (Nor missiles: nothing flies under the cavern roof. No Missile Factory or Silo, and no Nuclear race: see nukeOn.)
  if (type === 'munitions' || (BDEFS[type] && (BDEFS[type].missile || BDEFS[type].nukeSilo))) return 'No Missiles on this map: it is underground.';
  if (type === 'grower' || (BDEFS[type] && BDEFS[type].farm)) return 'No crops on this map: there is no light underground. Harvesters get Fiber from Bloom veins, and Fuel comes from oil seeps.';
  return '';
}

/**
 * Why a `type` can't be built on tile t inside the caves of Hollowgate ('' if it can): nothing grows without light (no Bio Farms or
 * Grove Planters), no aircraft or missile can fly in or out through the roof (no Airfields, Mooring Masts, Mass Drivers, Silos, Lance, Sundering Ray,
 * Orbital Lift, Atmosphere Engine or Great Uplink). The same buildings go up on the surface.
 */
function caveBan(type, t) {
  if (!S || !S.cave || !caveTile(t)) return '';
  const d = BDEFS[type];
  if (!d) return '';
  if (S.caves && (type === 'grower' || d.farm)) return 'Nothing can grow in the caves: there is no light. Build it on the surface. The caves have Ore, Crystal, Stone and oil.';
  if (type === 'grower') return 'There is no light in the caves. Build a Grove Lamp instead (Terraform tab).';
  if (d.farm && !lampFarm(t)) return 'There is no light in the caves. Build a Farm Lamp first (Terraform tab), and the Bio Farm in its light.';
  if (d.airfield || d.mast) return 'No aircraft in the caves: the roof is in the way. Build it on the surface.';
  if (d.mdriver || d.catcher) return 'No Mass Driver in the caves: the roof is in the way. Build it on the surface.';
  if (type === 'munitions' || d.missile || (d.nukeSilo && !S.brock)) return 'No Missiles from the caves: the roof is in the way. Build it on the surface.';
  if (d.lance || (d.sunder && !S.brock)) return 'It can\'t fire from under the roof. Build it on the surface.';
  if (d.atmos || d.lift || (S.caves && d.gup)) return 'It needs open sky. Build it on the surface.';
  if (d.coreworks) return 'The Earthshaker is too big to get out of a cave. Build it on the surface.';
  if (S.uc && ucAt(t) && (d.port || d.coast)) return 'No ships down here: these lakes don\'t join open water.';
  if (S.ug && (d.rsv || d.lvl)) return `The ${d.name} reshapes the land above. Build it on the surface.`; // (the Shield Dome, Arrival City, the Deep Core, the Great Uplink and the Mandate Array do stand in a cave: the owner, Dec 29 2026)
  return '';
}

/* ---- Grow lamps: plants underground (BDEFS.grovelamp, BDEFS.farmlamp, LAMP; what they are is told in js/lamps.js) */

/** Is tile t in a cave under the map, or in the Underway, where lamps can stand? (Not in the Hollow or Hollowgate, which are about what they lack, nor in a sea cave.) */
function lampRoof(t) { return !!S.ug && caveTile(t); }
/** Does this map have any such ground (the build menu shows the lamps only then)? */
function lampMap() { return !!S.ug; }
/** Why lamp `type` can't stand on tile t ('' if it can): worldBan asks. */
function lampWhy(type, t) {
  if (!lampMap()) return `The ${BDEFS[type].name} is only for caves, and there are none under this map.`;
  if (t !== undefined && !lampRoof(t)) return `The ${BDEFS[type].name} goes in a cave. Up here ${type === 'grovelamp' ? 'a Grove Planter does the same for less' : 'Bio Farms use fertile soil'}.`;
  return '';
}
/** Is there farm ground in a Bio Farm's reach at t, in a cave? Only Farm Lamps make it. */
function lampFarm(t) {
  return fertileIn(t % S.W, (t / S.W) | 0, BDEFS.farm.radius) > 0;
}
/** Can tile t be the farm ground of a Farm Lamp b of `owner`? */
function lampSoilOk(t, owner, zone) {
  return S.terrain[t] === T_GROUND && lampRoof(t) && S.zone[t] === zone && !S.bAt[t] && !S.road[t] && !S.plan[t] && !S.ramp[t] && !(S.rail && S.rail[t]) &&
    (!S.res[t] || S.res[t] === R_CROP) && !burntSoil(t) && !(S.owner[t] >= 0 && S.owner[t] !== owner);
}
/** Each tile in reach of a lamp at (x, y), its own left out: f(t, distance squared). */
function lampEach(x, y, f) {
  const R0 = LAMP.reach, r2 = R0 * R0 + 0.3;
  for (let j = Math.max(0, y - R0); j <= Math.min(mapRows() - 1, y + R0); j++) for (let i = Math.max(0, x - R0); i <= Math.min(S.W - 1, x + R0); i++) {
    const d = dist2(i, j, x, y);
    if (d > 0 && d <= r2) f(j * S.W + i, d);
  }
}
/** The farm ground in a Farm Lamp's reach: [laid, still to lay, the next tile or -1]. */
function lampSoil(b) {
  let n = 0, more = 0, best = -1, bd = Infinity;
  const zone = S.zone[tIdx(b.x, b.y)];
  lampEach(b.x, b.y, (t, d) => {
    if (S.fert[t]) { if (!S.bAt[t] && !S.road[t] && S.zone[t] === zone) n++; return; }
    if (!lampSoilOk(t, b.owner, zone)) return;
    more++;
    if (d < bd) { bd = d; best = t; }
  });
  return [n, more, best];
}
/** A Farm Lamp at work (updateBuilding). */
function updateFarmLamp(b) {
  b.working = true;
  const k = LAMP.every * 30;
  if (b.status && S.tick % k !== b.id % k) return;
  const [n, more, t] = lampSoil(b);
  if (t >= 0) { S.fert[t] = 1; markDirty(t % S.W, (t / S.W) | 0); }
  b.status = more ? `Laying farm ground: ${n} of ${n + more} tiles` : n ? `Lighting ${n} tiles of farm ground` : 'No open ground in reach';
}
/** A Farm Lamp is gone (destroyBuilding): its farm ground with it, but for what another one reaches. */
function lampOut(b) {
  const r2 = LAMP.reach * LAMP.reach + 0.3, rest = S.buildings.filter((c) => c !== b && !c.dead && c.built && c.type === 'farmlamp' && dist2(c.x, c.y, b.x, b.y) <= 4 * r2);
  const dark = (t) => {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!S.fert[t] || !lampRoof(t) || rest.some((c) => dist2(c.x, c.y, i, j) <= r2)) return;
    S.fert[t] = 0; markDirty(i, j);
  };
  lampEach(b.x, b.y, dark); dark(tIdx(b.x, b.y)); // (and the tile it stood on, if another had lit it before)
}

/** The breach (a shaft of daylight down through the Hollow's roof: S.hollow.breaches) over (x, y), or null. */
function breachAt(x, y, pad) {
  if (!S || !S.hollow) return null;
  for (const b of S.hollow.breaches) if (dist2(x, y, b.x + 0.5, b.y + 0.5) <= sq(b.r + (pad || 0))) return b;
  return null;
}

/** Is tile t down in The Vale's valley (S.vale: its level, and how deep it is in each column of the bottom half, the top half its twin turned half round)? */
function valeTile(t) {
  const V = S.vale;
  if (!V || S.elev[t] !== V.lv || S.terrain[t] !== T_GROUND || t >= S.W * S.H) return false;
  if (t < S.W * (S.H >> 1)) t = S.W * S.H - 1 - t;
  return ((t / S.W) | 0) - (S.H >> 1) < V.edge[t % S.W];
}
/** The fertile meadows and their grassy edges on the Grand Canyon's floor. */
function canyonMeadow(t) {
  if (S.elev[t] !== 0 || !S.fert) return false;
  const i = t % S.W;
  return !!(S.fert[t] || (i > 0 && S.fert[t - 1]) || (i < S.W - 1 && S.fert[t + 1]) ||
    S.fert[t - S.W] || S.fert[t + S.W]);
}

/**
 * Decorative plants (scenery only): a plant variety 1..PLANT_KINDS on some open ground tiles, in
 * loose patches. Made from the seed with a hash, so the map itself is the same in every biome.
 */
function makeDecor() {
  const W = S.W, H = S.H, d = new Uint8Array(W * H), sd = S.seed % 100000;
  const primary = BIOMES[biome()], second = S.caves ? BIOMES.hollow : BIOMES[S.settings?.biome2]; // (Hollowgate: the caves wear the Hollow's plants)
  const canyon = SHAPE_PRESETS[S.settings?.shape || 0].grandCanyon;
  // Sky islands: the canyon floor, sheltered down there, is greener than the mesas.
  const sky = !!(S.settings && SHAPE_PRESETS[S.settings.shape || 0] && SHAPE_PRESETS[S.settings.shape || 0].sky);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = j * W + i;
    if (S.terrain[t] !== T_GROUND || S.res[t] || S.fert[t] || S.ramp[t] || S.road[t] || S.plan[t] || S.bAt[t] || (S.tidal && S.tidal[t])) continue;
    if (j > 0 && S.terrain[t - W] === T_GROUND && S.elev[t - W] > S.elev[t]) continue; // the foot of a cliff
    const local = S.region ? BIOMES[worldPlants(i, j)] : second && (S.caves ? S.cave[t] : secondBiomePlant(i, j, S.seed, biomeMixAt(i, j, W, H, S.seed, S.settings.biomeBoundary))) ? second : primary;
    const dens0 = (canyon && canyonMeadow(t)) || (S.vale && valeTile(t)) ? Math.max(0.38, local.plants) : local.plants; // (and The Vale's valley is the greener ground)
    const patch = fbm(i / 5, j / 5, sd + 77, 2), dens = sky && S.elev[t] <= 1 ? Math.max(0.16, dens0 * 2.5) : dens0;
    if (hash2(i, j, sd + 501) > dens * (0.25 + 1.5 * patch)) continue;
    const r = hash2(i * 3 + 1, j * 5 + 2, sd + 733);
    if (local.groves) {
      // Stands of conifers (1, 2) and of leafy trees (3, 4), mixed where they meet, with fallen
      // logs (5) and ferns (6) in the undergrowth.
      const g = fbm(i / 7, j / 7, sd + 91, 2), u = hash2(i * 5 + 3, j * 7 + 1, sd + 919);
      d[t] = u < 0.07 ? 5 : u < 0.17 ? 6 : g > 0.53 ? (r < 0.62 ? 1 : 2) : g < 0.47 ? (r < 0.6 ? 3 : 4) : 1 + Math.floor(r * 4);
      continue;
    }
    const wts = local.weights;
    if (wts) { // some varieties rarer than others
      let x = r * wts.reduce((a, w) => a + w, 0), k = 0;
      while (k < wts.length - 1 && x >= wts[k]) x -= wts[k++];
      d[t] = k + 1;
      continue;
    }
    d[t] = 1 + Math.floor(r * PLANT_KINDS);
  }
  return d;
}

/** A road, planned road or building clears the plants on its tile for good (and a grove: GROVE; not an Earthworks site: its Grader does). */
function clearDecor(t) {
  if (S.decor && S.decor[t]) { S.decor[t] = 0; S.dirtyTiles.push(t); }
  if (S.grove && S.grove[t]) { const b = S.bAt[t] ? getE(S.bAt[t]) : null; if (!(b && BDEFS[b.type].earthwork)) { groveClear(t); S.dirtyTiles.push(t); } }
}

/** Every Command Base starts with a ring of road around it, the start of the colony's road network. */
function starterRoads(L) {
  const lt = tIdx(L.x, L.y);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if ((!di && !dj) || !inMap(L.x + di, L.y + dj)) continue;
    const t = tIdx(L.x + di, L.y + dj);
    if (S.terrain[t] !== T_GROUND || S.elev[t] !== S.elev[lt] || S.res[t] || S.bAt[t]) continue;
    S.road[t] = 1; S.pave[t] = 1; S.wown[t] = L.owner;
  }
  S.roadVer = (S.roadVer || 0) + 1;
}

/* ------------------------------------------------------------------ elevation */

/**
 * Can a bot step between orthogonally adjacent tiles a and b? Same level: yes. One level apart:
 * only if either tile is a ramp. Cliffs of more than one level are never climbable.
 */
function canStep(a, b) {
  const ga = groundLike(a), gb = groundLike(b);
  if (!ga || !gb) {
    // Bridges and tunnels (road over water or through rock) join any neighbour, whatever its level,
    // except that a tunnel can't come out on ground more than two levels from the crag it runs
    // through: no digging down a sheer cliff (Sky islands' canyon walls).
    if (!((ga || S.road[a] > 0) && (gb || S.road[b] > 0))) return false;
    if (S.terrain[a] === T_ROCK && S.terrain[b] === T_GROUND && Math.abs(S.elev[b] - S.elev[a]) > 2) return false;
    if (S.terrain[b] === T_ROCK && S.terrain[a] === T_GROUND && Math.abs(S.elev[a] - S.elev[b]) > 2) return false;
    return true;
  }
  const d = S.elev[a] - S.elev[b];
  if (d === 0) return true;
  return (d === 1 || d === -1) && (S.ramp[a] === 1 || S.ramp[b] === 1);
}

/**
 * Outposts stand astride roads: their tile joins the road network (a road can run straight through
 * one), but like Gates only their owner's bots go through: an enemy has to break in (capture it).
 * Pass `who` (a player) to ask whether that player's bots may cross; leave it out to ask about the
 * road network. A Viaduct's abutment is open to everyone.
 */
function passTile(t, who) {
  const id = S.bAt[t];
  if (!id) return false;
  const b = getE(id);
  if (!b) return false;
  if (b.type === 'viaduct') return true;
  if (BDEFS[b.type].pylon) return !!S.road[t];
  if (b.type === 'saphead' || b.type === 'sapexit') return who !== undefined && who === b.owner; // (stage 4: its owner's robots go down and up a sap through it)
  if (b.type === 'portal') return who === undefined ? !!(b.built && typeof tunAt === 'function' && tunAt(t) && tunRoad(tunAt(t))) : who === b.owner || (S.ug && tunCave(tunById(b.tun))); // (a tunnel's portal: its owner's robots go through, anyone's where it leads to a cave; the road network joins through one with road laid inside: TUNNEL)
  return (b.type === 'outpost' || b.type === 'keep' || BDEFS[b.type].gate || b.type === 'ropeway') && (who === undefined || who === b.owner);
}

/** The tile at the far end of the Viaduct whose abutment stands on tile t (both built), or -1. */
function viaLink(t) {
  const id = S.bAt[t];
  if (!id) return -1;
  const b = getE(id);
  if (!b || b.type !== 'viaduct' || !b.built || !b.link) return -1;
  const o = getE(b.link);
  return o && !o.dead && o.built ? o.y * S.W + o.x : -1;
}

/** What a construction site needs in all: its own cost (a Viaduct's depends on its length) or its type's. */
function siteCost(b) { return b.cost || BDEFS[b.type].cost; }

/** The tile at the far end of the ropeway whose station stands on tile t (both built), or -1. */
function ropeLink(t) {
  const id = S.bAt[t];
  if (!id) return -1;
  const b = getE(id);
  if (!b || b.type !== 'ropeway' || !b.built || !b.link) return -1;
  const o = getE(b.link);
  return o && !o.dead && o.built ? o.y * S.W + o.x : -1;
}

/** The Narrows maps: where the pass runs through the crags (columns p0..p1, rows top..bot), or null. */
function chokePass() {
  const sh = SHAPE_PRESETS[(S.settings && S.settings.shape) || 0];
  if (!sh || !(sh.choke || sh.vale)) return null;
  const half = Math.floor(S.H / 2);
  // The mouths on each side: where a Wall shuts a shelf road (in older saves, a channel through the crags). The bottom
  // half's come from the map generator, the top's are their twins. The wide ways are in S.chokeWide: nothing walls them.
  if (S.choke) {
    const N = S.W * S.H;
    return { mouths: S.choke.flatMap((ts) => [ts, ts.map((t) => N - 1 - t)]) };
  }
  // An older save: the single pass straight through the middle.
  const p0 = Math.floor((S.W - 1) / 2) - 1, p1 = Math.ceil((S.W - 1) / 2) + 1, top = half - CHOKE_BAND, bot = half + CHOKE_BAND - 1, mouths = [];
  for (const row of [top, bot]) { const ts = []; for (let i = p0; i <= p1; i++) ts.push(row * S.W + i); mouths.push(ts); }
  return { mouths };
}

/** The Vale's gates, all four as rectangles of tiles from the ramp to the level ground in front: { x0, x1, y0, y1, wide } (none on a save from before the vale). */
function valeGates() {
  if (!S.vale || !S.vale.gates) return [];
  return S.vale.gates.flatMap((g) => {
    const a = { x0: Math.min(g.x, g.ax - (g.w >> 1)), x1: Math.max(g.x + g.w - 1, g.ax + (g.w >> 1)), y0: g.y0, y1: g.y1 + 3, wide: g.wide };
    return [a, { x0: S.W - 1 - a.x1, x1: S.W - 1 - a.x0, y0: S.H - 1 - a.y1, y1: S.H - 1 - a.y0, wide: g.wide }];
  });
}
/** Is (x, y) within `pad` tiles of one of those gates? (What is put on the map by itself, a landmark, a Trade Post, a cave's opening, keeps off them.) */
function nearValeGate(x, y, pad) { return !!S.vale && valeGates().some((g) => x >= g.x0 - pad && x <= g.x1 + pad && y >= g.y0 - pad && y <= g.y1 + pad); }

/**
 * The Narrows: is tile t in one of its ways through, or within `r` tiles (0 to 2) of one: a shelf road's mouth (S.choke), a lane
 * beside the hill or the hill itself (S.chokeWide), on either half? Nothing the game sets down by itself goes there: no
 * landmark, no nest, no way down to the caves.
 */
function chokeKeepOff(t, r = 0) {
  if (!S.choke) return false;
  const N = S.W * S.H;
  if (chokeKeepOff.of !== S.choke) {
    const near = new Uint8Array(N);
    for (const ts of [...S.choke, ...(S.chokeWide || [])]) for (const a of ts) for (const u of [a, N - 1 - a]) {
      const x = u % S.W, y = (u / S.W) | 0;
      for (let j = Math.max(0, y - 2); j <= Math.min(S.H - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(S.W - 1, x + 2); i++) {
        const v = 3 - Math.max(Math.abs(i - x), Math.abs(j - y)), b = j * S.W + i;
        if (near[b] < v) near[b] = v;
      }
    }
    chokeKeepOff.of = S.choke; chokeKeepOff.near = near;
  }
  return chokeKeepOff.near[t] >= 3 - r;
}

/**
 * Is the building on tile t an enemy Wall, Gate or Outpost that player `who`'s warbots could break
 * through? (Shooting an Outpost down to nothing captures it, and then it lets them through.)
 */
function breachable(t, who) {
  const b = S.bAt[t] ? getE(S.bAt[t]) : null;
  return !!b && b.owner !== who && (!!BDEFS[b.type].barrier || ((b.type === 'outpost' || b.type === 'keep') && b.built));
}

/** An Outpost went up or came down: the road network changes, and the roads beside it redraw. */
function outpostRoads(x, y) {
  S.roadVer = (S.roadVer || 0) + 1;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(x + di, y + dj) && S.dirtyTiles) S.dirtyTiles.push(tIdx(x + di, y + dj));
}

/** A road tile, or an Outpost the road runs through. */
function roadLike(t) { return (S.road[t] > 0 && !tideShut(t) && !(S.fs && S.fs.on && fsAt(t))) || (S.bAt[t] > 0 && passTile(t)); } // (a road under the Bloom tide is closed: BLOOM_TIDE)

/**
 * The surface of a building tile a road runs through (an Outpost or a Gate): as good as the best road
 * leading into it, and never worn, so it never slows the traffic going through. Asphalt on either
 * side makes it asphalt (Freight Trucks and Road Trains keep their speed).
 */
function throughPave(t) {
  const i = t % S.W, j = (t / S.W) | 0;
  let best = 1;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    if (S.road[u] && S.pave[u] > best) best = S.pave[u];
  }
  return best;
}

/** Can bots walk on tile t? Open ground, or a bridge or tunnel. */
function walkable(t) { return S.terrain[t] === T_GROUND || S.road[t] > 0 || (S.ford !== null && S.ford !== undefined && S.ford[t] === 1 && !(S.fs && S.fs.on)); } // (no ford can be crossed in Flood season's flood: FLOOD)

/** Open ground, or a ford (shallow water bots can wade across: River delta). */
function groundLike(t) { return S.terrain[t] === T_GROUND || (S.ford !== null && S.ford !== undefined && S.ford[t] === 1); }

/** Is tile t water or rock, where a road would be a bridge or tunnel? */
function crossTile(t) { return S.terrain[t] !== T_GROUND; }

/** Could bots step between a and b once roads are on them? (Planning: water and rock count as bridges and tunnels.) */
function stepPlan(a, b) {
  if (S.terrain[a] === T_ROCK && S.terrain[b] === T_GROUND && Math.abs(S.elev[b] - S.elev[a]) > 2) return false;
  if (S.terrain[b] === T_ROCK && S.terrain[a] === T_GROUND && Math.abs(S.elev[a] - S.elev[b]) > 2) return false;
  return S.terrain[a] !== T_GROUND || S.terrain[b] !== T_GROUND ? true : canStep(a, b);
}

/**
 * Label every walkable tile with the id of the area bots can reach from it (ignoring buildings). Nobody turns on
 * an overpass (see findPath): the areas are joined straight across one, and its own tile goes with its east-west road.
 */
function computeZones() { S.zone = zoneFill(true); }

/**
 * The areas of computeZones as a label per tile: with `links`, a Ropeway, Viaduct, ferry line or Airship line joins
 * the areas at its two ends (S.zone); without, only ground a robot can walk (roads, bridges and tunnels included), as
 * a Mass Driver's rate asks (walkZones).
 */
function zoneFill(links) {
  const N = S.W * mapRows(), W = S.W, ov = anyOverpass();
  const z = new Int32Array(N).fill(-1);
  let next = 0;
  // Straight on from a onto b (b itself, or past the overpass(es) b starts), or -1.
  const across = (a, b) => {
    if (!canStep(a, b)) return -1;
    if (!ov || !S.over[b]) return b;
    const c = overHop(a, b);
    if (c < 0) return -1;
    for (let x = b, d = b - a; x !== c; x += d) if (!canStep(x, x + d)) return -1;
    return c;
  };
  for (let t = 0; t < N; t++) {
    if (!walkable(t) || z[t] >= 0 || (ov && S.over[t])) continue;
    const q = [t];
    z[t] = next;
    while (q.length) {
      const a = q.pop(), i = a % W;
      const nb = [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W];
      for (const b0 of nb) {
        if (b0 < 0 || b0 >= N) continue;
        const b = across(a, b0);
        if (b < 0 || z[b] >= 0) continue;
        z[b] = next;
        q.push(b);
      }
      // A Ropeway, a Viaduct, a ferry line or an Airship line joins the areas at its two ends, whatever lies between.
      if (links && S.bAt[a]) { for (const r of [ropeLink(a), viaLink(a), ferryLink(a), airLink(a), S.tunnels ? tunLink(a) : -1]) if (r >= 0 && z[r] < 0) { z[r] = next; q.push(r); } } // (and an open tunnel: TUNNEL)
      else if (links && S.ug) { const r = ugOpening(a); if (r >= 0 && z[r] < 0) { z[r] = next; q.push(r); } } // (and a natural opening down to a cave)
    }
    next++;
  }
  if (ov) for (const k in S.over) {
    const t = +k, i = t % W;
    if (!walkable(t) || z[t] >= 0) continue;
    for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && z[u] >= 0 && !S.over[u] && canStep(t, u)) { z[t] = z[u]; break; }
    if (z[t] < 0) z[t] = next++;
  }
  return z;
}

/** The areas a robot can walk between, links aside (zoneFill without them): worked out again when S.zone is. Not saved. */
let _walkZones = { of: null, z: null };
function walkZones() {
  if (_walkZones.of !== S.zone) _walkZones = { of: S.zone, z: zoneFill(false) };
  return _walkZones.z;
}

/** The area a player's bots can reach (the one their Command Base stands in). */
/** The tiles across the cliff from tile t: open ground one level up or down that bots can't step to from t. */
function rampSides(t) {
  const out = [], i = t % S.W, j = (t / S.W) | 0;
  if (S.terrain[t] !== T_GROUND) return out;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    if (S.terrain[u] === T_GROUND && Math.abs(S.elev[u] - S.elev[t]) === 1 && !canStep(t, u)) out.push(u);
  }
  return out;
}

function homeZone(p) {
  const L = getE(S.players[p].lander);
  return L && L.owner === p ? S.zone[tIdx(L.x, L.y)] : -2;
}

/**
 * The bodies of land player p can build on: its Command Base's, and every one where it holds a built store or
 * garrison (a Drop Outpost dropped on another island, a Port founded by sea, an Outpost taken in a landing...), and out
 * in space every one where its Workers or warbots stand (landed by Dropship: footLanded).
 * Cached for the tick.
 */
let _buildZones = { S: null, key: '', zone: null, sets: [] };
function buildZones(p) {
  const key = S.tick * 1e5 + S.buildings.length; // (a number: asked tens of thousands of times in one search over a big map)
  // (computeZones numbers the areas afresh, into a new S.zone: sets worked out before it mean nothing after.)
  if (_buildZones.S !== S || _buildZones.key !== key || _buildZones.zone !== S.zone) _buildZones = { S, key, zone: S.zone, sets: [] };
  let set = _buildZones.sets[p];
  if (set) return set;
  set = new Set([homeZone(p)]);
  for (const b of S.buildings) if (!b.dead && b.owner === p && b.built && (BDEFS[b.type].store || BDEFS[b.type].mil)) set.add(S.zone[tIdx(b.x, b.y)]);
  if (spaceMap()) for (const u of S.bots) if (u.owner === p && footBot(u)) set.add(S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))]); // (out in space: where its Workers or warbots stand, landed by Dropship, see footLanded)
  _buildZones.sets[p] = set;
  return set;
}

/**
 * Out in space (spaceMap): does `owner` have Workers or warbots standing in area `zone` (landed there by Dropship)? They
 * can build there (buildZones), an Outpost first, a foothold on a deck or rock no bridge reaches, as a Drop Outpost is on
 * a planet; only while they stand there (the owner's calls: Workers, Nov 27 2026; warbots too, Nov 28 2026).
 */
function footLanded(owner, zone) {
  if (!spaceMap() || zone < 0) return false;
  for (const u of S.bots) if (u.owner === owner && footBot(u) && S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === zone) return true;
  return false;
}
/** Does robot u, standing out on the ground, make a foothold where it stands (footLanded): a Worker or a warbot, alive, not inside a building or waiting aboard a craft. */
function footBot(u) { return !u.dead && (u.type === 'worker' || isArmy(u)) && !u.inside && !u.ferryWait; }

/** The neutral Trade Post on tile t, or null. */
function postAt(t) {
  if (!S.posts) return null;
  for (const p of S.posts) if (p.y * S.W + p.x === t) return p;
  return null;
}

/** The Trade Post a Terminal at (i, j) would dock at: one within TRADE_POST.dock tiles, or null. */
function nearPost(i, j) {
  if (!S.posts) return null;
  for (const p of S.posts) if (Math.max(Math.abs(p.x - i), Math.abs(p.y - j)) <= TRADE_POST.dock && (p.x !== i || p.y !== j)) return p;
  return null;
}

/** Can `owner`'s bots get to tile t over land (its home island, or one joined by a bridge, or held by a Port, Airfield or Outpost of theirs)? */
function reachZone(owner, t) { return buildZones(owner).has(S.zone[t]); }

/**
 * How far (in 8-way steps) each tile is from something of `owner`'s that reaches out: a finished building
 * that holds land (or a Trade Terminal, which holds none), or road or track of theirs, or the foot of a way down to the great cavern that they dug. Kept until land, roads or track change.
 */
let _reach = { S: null, key: '', maps: [] };
function reachMap(owner) {
  const key = S.territoryVer + ':' + (S.roadVer || 0) + ':' + (S.railVer || 0) + (S.uc ? ':' + S.uc.nw : '');
  if (_reach.S !== S || _reach.key !== key) _reach = { S, key, maps: [] };
  if (_reach.maps[owner]) return _reach.maps[owner];
  const W = S.W, H = mapRows(), N = W * H, dist = new Uint8Array(N).fill(255), q = [];
  const seed = (t) => { if (dist[t]) { dist[t] = 0; q.push(t); } };
  for (const b of S.buildings) if (!b.dead && b.owner === owner && b.built && (BDEFS[b.type].mil || civClaims(b) || BDEFS[b.type].terminal)) seed(tIdx(b.x, b.y)); // (a Trade Terminal reaches out though it holds no land)
  for (let t = 0; t < N; t++) if ((S.road[t] || (S.rail && S.rail[t])) && wayOwner(t) === owner) seed(t);
  if (S.ug) for (const T of S.tunnels || []) if (T.wk && T.o === owner && tunOpen(T)) for (const k of [0, 1]) if (!wkUp(T, k)) seed(wkFloor(T, k ? T.p.length - 1 : 0)); // (where a tunnel it dug opens into a cave)
  if (S.uc) for (const T of ucWays()) if (T.by === owner) seed(T.p[1]); // (the foot of a way it dug to the great cavern: js/deep.js)
  for (let h = 0; h < q.length; h++) {
    const t = q[h], d = dist[t];
    if (d >= BUILD_REACH) continue;
    const i = t % W, j = (t / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const x = i + di, y = j + dj;
      if ((!di && !dj) || x < 0 || y < 0 || x >= W || y >= H) continue;
      const u = y * W + x;
      if (dist[u] > d + 1) { dist[u] = d + 1; q.push(u); }
    }
  }
  return (_reach.maps[owner] = dist);
}

/**
 * Would a new land-claiming building of `owner`'s at (i, j), with a ring of r tiles, take the ground under a
 * rival's ordinary building (cutting it off)? Not allowed: buildings are cut off when the fort that holds
 * them falls or is captured, not by planting a fort beside them.
 */
function ringOverRival(owner, i, j, r) {
  const r2 = r * r + 0.3;
  for (const b of S.buildings) if (dist2(b.x, b.y, i, j) <= r2 && !b.dead && b.owner !== owner && b.owner >= 0 && !BDEFS[b.type].wild && !landFort(BDEFS[b.type])) return true; // (the distance first: most are far off)
  return false;
}

/** Is tile t within BUILD_REACH of something of `owner`'s (see reachMap)? */
function inReach(owner, t) { return reachMap(owner)[t] <= BUILD_REACH; }

/**
 * Where `owner` may put a building of `type` on tile t, as far as the land goes: anywhere they hold, or on
 * no-one's ground within BUILD_REACH of their buildings, roads or track; never on a rival's. Defences
 * (DEFENCE_TYPES) only on their own land. '' if fine, or why not.
 */
function landRule(owner, type, t) {
  const h = S.owner[t];
  if (h === owner) return '';
  if (h >= 0) return 'A rival holds this ground. Build on your own land or on land no one holds.';
  // Walls and Gates go anywhere out on no-one's land your bots can walk to (to fence off a pass, a field, a far road).
  if (BDEFS[type] && BDEFS[type].barrier) return reachZone(owner, t) ? '' : 'Your bots can\'t walk there yet.';
  if (DEFENCE_TYPES.has(type)) return 'Defenses can only be built inside your border. An Outpost or Keep extends it.';
  if (BDEFS[type] && BDEFS[type].barracks) return 'A Barracks can only be built inside your border. An Outpost or Keep extends it.';
  if (type === 'terminal' && nearPost(t % S.W, (t / S.W) | 0)) return ''; // docking at a Trade Post: out wherever it stands (a road still has to reach it)
  if (!inReach(owner, t) && !(type === 'ramp' && rampByPlan(owner, t))) {
    if (type === 'outpost' && S.terr && S.terr.post) { // (by a relay mast its side holds: js/territories.js)
      if (ttyPost(owner, t)) return '';
      return ttyPost(owner, t, true) ? 'Enemy robots stand at this mast: drive them off first.' : `Too far out: build within ${BUILD_REACH} tiles of your buildings, roads or track, or within ${TERR.post} tiles of a relay mast you hold.`;
    }
    return `Too far out: build within ${BUILD_REACH} tiles of your buildings, roads or track.`;
  }
  return '';
}

/*
 * A Ramp an Express lane climbs may stand out past BUILD_REACH, on the lane's own road planned in the same plan: the
 * paths order places such Ramps again once the plan's road is planned (RAMP_PLAN.by its colony: a road of its planned
 * beside the tile), and the Express tool asks with RAMP_PLAN.any (the lane will be planned beside it). Only while the
 * order or the sketch asks: set and cleared at once, so the same on every device.
 */
const RAMP_PLAN = { by: -1, any: false };
function rampByPlan(owner, t) {
  if (RAMP_PLAN.by !== owner) return false;
  if (RAMP_PLAN.any) return true;
  const i = t % S.W, j = (t / S.W) | 0;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + di, j + dj) && planBy(tIdx(i + di, j + dj), owner)) return true;
  return false;
}

/** Count resource nodes in reach of (cx, cy) that bots there can actually walk to. */
function reachableRes(cx, cy, radius, type) {
  return countResIn(cx, cy, radius, type, false, S.zone[tIdx(cx, cy)]);
}

/** How many times a building's reach a walk to one of its nodes may be, for walkRes. */
const REACH_WALK = 3;
const _walk = { n: 0, seen: null, q: null, gen: 0 };

/**
 * Nodes in reach of (cx, cy) that are a short walk away too: no more than REACH_WALK times the radius in steps,
 * round cliffs and buildings (reachableRes counts the whole walkable area, so groves on a clifftop two tiles off
 * count as much as those beside the building, when the only way up is fifty tiles round). For the AI's choice of
 * a spot for a gatherer (aiSearchSpot). If supplied, visit receives each matching tile once.
 */
function walkRes(cx, cy, radius, type, visit) {
  const start = tIdx(cx, cy), n = reachableRes(cx, cy, radius, type);
  if (!n) return 0;
  const W = S.W, N = W * mapRows(), r2 = radius * radius + 0.3;
  if (_walk.n !== N) { _walk.n = N; _walk.seen = new Uint32Array(N); _walk.q = new Int32Array(N); _walk.gen = 0; }
  const seen = _walk.seen, q = _walk.q, gen = ++_walk.gen;
  // Breadth first from the building's tile, a ring of steps at a time (straight steps: cliffs block, Ramps join levels).
  let head = 0, tail = 1, found = 0;
  seen[start] = gen; q[0] = start;
  for (let steps = radius * REACH_WALK; steps >= 0 && head < tail && found < n; steps--) {
    for (const end = tail; head < end; head++) {
      const t = q[head], i = t % W;
      if (S.res[t] === type && dist2(i, (t / W) | 0, cx, cy) <= r2) {
        found++;
        if (visit) visit(t);
      }
      if (!steps) continue;
      for (let d = 0; d < 4; d++) {
        const u = d === 0 ? (i + 1 < W ? t + 1 : -1) : d === 1 ? (i > 0 ? t - 1 : -1) : d === 2 ? (t + W < N ? t + W : -1) : t - W;
        if (u < 0 || seen[u] === gen || !walkable(u) || !canStep(t, u) || (S.bAt[u] && !passTile(u))) continue;
        seen[u] = gen; q[tail++] = u;
      }
    }
  }
  return found;
}

/* ------------------------------------------------------------------ entities */

function addBuilding(owner, type, x, y, built) {
  const def = BDEFS[type];
  const b = {
    id: S.nextId++, ent: 'b', type, owner, x, y,
    built: !!built, progress: built ? 1 : 0,
    stock: {}, inc: {}, res: {},
    staff: 0, staffInc: 0, builder: 0,
    garrison: [], garInc: 0,
    timer: 0, cd: 0, shots: 0, aim: -Math.PI / 2,
    armor: built ? def.armor * (DEFENCE_TYPES.has(type) ? refitVal(owner, 'defence', 'armor') : 1) : 4, lastHit: -99, lastAlert: -99, // (a defence refitted to Mk III: armorMax)
    // The player's Foundry builds only bots they order; an AI-run Foundry picks its own mode.
    mode: !S.players[owner].ai ? 'off' : S.mode === 'colony' ? 'worker' : 'alt', altNext: 'worker', status: '', born: S.time,
  };
  // Co-op (S.crew): the person whose order placed this site (ORDER_BY, orders.js), for its badge and the log.
  if (!built && S.crew && typeof ORDER_BY !== 'undefined' && ORDER_BY >= 0 && S.crew[ORDER_BY]) b.by = ORDER_BY;
  S.buildings.push(b);
  S.byId.set(b.id, b);
  S.bAt[tIdx(x, y)] = b.id;
  clearDecor(tIdx(x, y));
  if (def.station) { S.sigVer = (S.sigVer || 0) + 1; if (built) stationRail(b); } // (the track beside it: platforms, sections of their own: railBlocks; through it: railThru)
  if (def.long) { b.mdAxis = 'ew'; longClaim(b); } // (a Mass Driver: two tiles, see longTile)
  if (def.foot) footClaim(b); // (a megastructure: a square of tiles, see footTiles)
  if (type === 'outpost' || type === 'keep' || def.gate || type === 'ropeway' || type === 'viaduct') outpostRoads(x, y); // roads run through it
  return b;
}

/**
 * A two-tile building (def.long: the Mass Driver) stands on its own tile (b.x, b.y) and the tile east of it (b.mdAxis
 * 'ew') or south of it ('ns'): longTile gives that second tile. S.bAt holds the building on both, so the second tile
 * blocks the way, can't be built on, and a tap on it picks the building; everything else (its door, its conveyors'
 * reach, its land) works from its own tile, with touching() looking round both.
 */
function longTile(x, y, axis) { return axis === 'ns' ? [x, y + 1] : [x + 1, y]; }
function longClaim(b) {
  const [i, j] = longTile(b.x, b.y, b.mdAxis);
  if (inMap(i, j) && !S.bAt[tIdx(i, j)]) { S.bAt[tIdx(i, j)] = b.id; clearDecor(tIdx(i, j)); }
}
function longRelease(b) {
  const [i, j] = longTile(b.x, b.y, b.mdAxis);
  if (inMap(i, j) && S.bAt[tIdx(i, j)] === b.id) S.bAt[tIdx(i, j)] = 0;
}
/** Lay two-tile building b along `axis` ('ew' or 'ns'). */
function setLongAxis(b, axis) { longRelease(b); b.mdAxis = axis === 'ns' ? 'ns' : 'ew'; longClaim(b); }
/** The middle of building b's footprint (a two-tile one's between its tiles, a megastructure's in the middle of its square). */
function bCentre(b) {
  const d = BDEFS[b.type], F = d && d.foot;
  if (F) return { x: b.x + F / 2, y: b.y + F / 2 };
  const L = d && d.long, ns = b.mdAxis === 'ns';
  return { x: b.x + 0.5 + (L && !ns ? 0.5 : 0), y: b.y + 0.5 + (L && ns ? 0.5 : 0) };
}

/*
 * A megastructure (def.foot: the Lance of Corvane 3, the Shield Dome 2) stands on a square of foot x foot tiles: its
 * own tile (b.x, b.y) at the north-west corner, and the rest east and south of it. S.bAt holds it on every one, so they
 * block the way, can't be built on, and a tap on any picks it. Its door (where its Workers and Haulers come to) is its
 * own tile, the corner, like a Mass Driver's; its middle (bCentre) is what its reach is measured from.
 */
function footTiles(type, x, y) {
  const F = (BDEFS[type] && BDEFS[type].foot) || 1, out = [];
  for (let dj = 0; dj < F; dj++) for (let di = 0; di < F; di++) out.push([x + di, y + dj]);
  return out;
}
function footClaim(b) {
  for (const [i, j] of footTiles(b.type, b.x, b.y)) if (inMap(i, j) && (!S.bAt[tIdx(i, j)] || S.bAt[tIdx(i, j)] === b.id)) { S.bAt[tIdx(i, j)] = b.id; clearDecor(tIdx(i, j)); }
}
function footRelease(b) {
  for (const [i, j] of footTiles(b.type, b.x, b.y)) if (inMap(i, j) && S.bAt[tIdx(i, j)] === b.id) { S.bAt[tIdx(i, j)] = 0; markDirty(i, j); }
}
/** The distance from (x, y) to the nearest point of building b's footprint (0 inside it). */
function footDist(b, x, y) {
  const d = BDEFS[b.type], F = (d && d.foot) || 1;
  const dx = Math.max(b.x - x, 0, x - (b.x + F)), dy = Math.max(b.y - y, 0, y - (b.y + F));
  return Math.sqrt(dx * dx + dy * dy);
}

function addBot(owner, type, x, y) {
  const maxHp = refitHp(owner, type); // (refitted: REFITS)
  const bot = {
    id: S.nextId++, ent: 'u', type, owner,
    x: x + 0.5, y: y + 0.5, path: null, pi: 0,
    task: null, carry: null, carryN: 0, hp: maxHp, maxHp,
    inside: 0, cd: 0, fight: 0, scanT: 0, idleT: 0, face: 0, busy: 0, bat: 100,
  };
  if (type === 'warbot' || BOTS[type].flank || BOTS[type].railgun || BOTS[type].jugg) bot.ammo = botMag(type, owner);
  if (botTank(type)) bot.gel = botTank(type, owner).cap;
  if (BOTS[type].shield) { bot.sh = refitVal(owner, type, 'shield'); bot.shAim = 0; }
  S.bots.push(bot);
  S.byId.set(bot.id, bot);
  S.players[owner].stats.bots++;
  return bot;
}

function enterBuilding(bot, b) {
  if (BOTS[bot.type].jugg) return; // (too big: js/juggernaut.js)
  bot.march = 0;
  bot.inside = b.id;
  bot.x = b.x + 0.5; bot.y = b.y + 0.5;
  bot.path = null;
  if (BOTS[bot.type].army && BDEFS[b.type].mil && !b.garrison.includes(bot.id)) b.garrison.push(bot.id);
}

function exitBuilding(bot) {
  if (!bot.inside) return;
  const b = getE(bot.inside);
  if (b) {
    const k = b.garrison.indexOf(bot.id);
    if (k >= 0) b.garrison.splice(k, 1);
  }
  bot.inside = 0;
}

function playerBuildings(p) { return S.buildings.filter((b) => b.owner === p && !b.dead); }
function playerBots(p) { return S.bots.filter((u) => u.owner === p && !u.dead); }

/* ------------------------------------------------------------------ territory */

/**
 * Each tile belongs to the nearest military building (Command Base/Outpost) whose radius covers it.
 * A tile holding a player's building stays theirs as long as one of their military buildings
 * still covers it. (Older notes: see computeTerritory for the rules now.)
 */
/**
 * Does finished building b hold a little ground round itself (CIV_CLAIM)? Every building does but the
 * military ones (they claim a wider ring, BDEFS terr), Walls and Gates, Ramps and creature nests.
 */
function civClaims(b) {
  const def = BDEFS[b.type];
  // (Nor a Trade Terminal: docked on a Trade Post's neutral ground, where nothing can be attacked, a ring of its own land
  // would shut everyone else's roads out of there for good. The owner's call, Nov 2026.)
  return b.built && !def.mil && !def.wild && !def.barrier && !def.gate && !def.ramp && !def.terminal && !def.pylon && b.type !== 'wall'; // (nor a Maglev pylon: a line claims no land)
}

/**
 * Who holds each tile (S.owner): a colony's influence, drawn on the ground. Military buildings (the Command
 * Base, Outposts, Keeps...) claim a wide ring (BDEFS terr, or b.claim for a Port founded from a Ferry);
 * every other finished building claims CIV_CLAIM tiles round itself, so a colony's land grows as it builds.
 * A military claim outranks the small ones: where a rival's military ring covers ground only your
 * buildings' small rings hold, the rival holds it (and those buildings are cut off: see below). Nearest
 * claim wins within each kind; on an exact tie whoever held the tile keeps it.
 */
function computeTerritory() {
  const W = S.W, H = mapRows(), N = W * H;
  const d = S.players.map(() => new Float32Array(N).fill(Infinity)); // military claims
  const c = S.players.map(() => new Float32Array(N).fill(Infinity)); // the small claims of everything else
  const stamp = (arr, b, r) => {
    const r2 = r * r + 0.3;
    for (let j = Math.max(0, b.y - r); j <= Math.min(H - 1, b.y + r); j++) {
      for (let i = Math.max(0, b.x - r); i <= Math.min(W - 1, b.x + r); i++) {
        const dd = dist2(i, j, b.x, b.y);
        const t = j * W + i;
        if (dd <= r2 && dd < arr[b.owner][t]) arr[b.owner][t] = dd;
      }
    }
  };
  for (const b of S.buildings) {
    if (b.dead || !b.built) continue;
    // A Bunker or Barracks claims no wide ring; a Port founded from a Ferry (b.claim) claims a little round it.
    if (landFort(BDEFS[b.type]) || b.claim > 0) stamp(d, b, b.claim || BDEFS[b.type].terr);
    else if (BDEFS[b.type].city) for (const t of cityRing(b)) { const dd = cityRingD(b, t); if (dd < d[b.owner][t]) d[b.owner][t] = dd; } // (Arrival City: a military claim round its middle)
    else if (civClaims(b)) stamp(c, b, CIV_CLAIM);
  }
  if (S.ug) for (const T of S.tunnels || []) if (T.wk && tunOpen(T)) for (const k of [0, 1]) if (!wkUp(T, k)) { const t = wkFloor(T, k ? T.p.length - 1 : 0); stamp(c, { x: t % W, y: (t / W) | 0, owner: T.o }, CIV_CLAIM); } // (a dug tunnel's end down in a cave, which has no portal: js/caves.js)
  const nearest = (arr, t) => {
    let best = Infinity, who = -1, tie = false;
    for (let p = 0; p < arr.length; p++) {
      const v = arr[p][t];
      if (v < best) { best = v; who = p; tie = false; } else if (v === best && v < Infinity) tie = true;
    }
    return tie ? -2 : who;
  };
  for (let t = 0; t < N; t++) {
    const bid = S.bAt[t];
    if (bid) {
      const b = getE(bid);
      if (b && d[b.owner][t] < Infinity) { S.owner[t] = b.owner; continue; }
    }
    // The nearest military claim; where there's none, the nearest small one.
    let who = nearest(d, t);
    if (who === -1) who = nearest(c, t);
    if (who === -1) S.owner[t] = -1;
    else if (who >= 0) S.owner[t] = who;
  }
  // Where one of our bridges comes ashore on no-one's land, the ground within VIA_CLAIM of the landing
  // is ours too (land only, never anyone's), so an Outpost can go well onto the new island.
  // (A bridge pushed out past the border belongs to whoever's land or bridge it runs out from.)
  const span = (t) => S.road[t] && (S.terrain[t] === T_WATER || S.terrain[t] === T_CHASM);
  const nb4 = (t) => { const ti = t % W; return [ti > 0 ? t - 1 : -1, ti < W - 1 ? t + 1 : -1, t - W, t + W].filter((u) => u >= 0 && u < N); };
  const bOwner = new Int8Array(N).fill(-1), bq = [];
  const grow = (from) => { for (let h = from; h < bq.length; h++) for (const u of nb4(bq[h])) if (span(u) && bOwner[u] < 0) { bOwner[u] = bOwner[bq[h]]; bq.push(u); } };
  // Bridge tiles inside someone's border first, then any still unclaimed that start from someone's shore.
  for (let t = 0; t < N; t++) if (span(t) && S.owner[t] >= 0) { bOwner[t] = S.owner[t]; bq.push(t); }
  grow(0);
  const mark = bq.length;
  for (let t = 0; t < N; t++) {
    if (!span(t) || bOwner[t] >= 0) continue;
    for (const u of nb4(t)) if (S.terrain[u] === T_GROUND && S.owner[u] >= 0) { bOwner[t] = S.owner[u]; bq.push(t); break; }
  }
  grow(mark);
  for (const t of bq) {
    const p = bOwner[t];
    for (const u of nb4(t)) {
      if (S.terrain[u] !== T_GROUND || S.owner[u] >= 0) continue;
      const ui = u % W, uj = (u / W) | 0, r = VIA_CLAIM, r2 = r * r + 0.3;
      for (let j = Math.max(0, uj - r); j <= Math.min(H - 1, uj + r); j++) {
        for (let i = Math.max(0, ui - r); i <= Math.min(W - 1, ui + r); i++) {
          const v = j * W + i;
          if (S.owner[v] < 0 && S.terrain[v] === T_GROUND && dist2(i, j, ui, uj) <= r2) S.owner[v] = p;
        }
      }
    }
  }
  // A Viaduct's far end claims the no-one's ground within VIA_CLAIM of it (never anyone's land), so
  // a new mesa can be built on: an Outpost there claims the rest.
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.type !== 'viaduct' || !b.far) continue;
    const r = VIA_CLAIM, r2 = r * r + 0.3;
    for (let j = Math.max(0, b.y - r); j <= Math.min(H - 1, b.y + r); j++) {
      for (let i = Math.max(0, b.x - r); i <= Math.min(W - 1, b.x + r); i++) {
        const t = j * W + i;
        if (S.owner[t] < 0 && dist2(i, j, b.x, b.y) <= r2) S.owner[t] = b.owner;
      }
    }
  }
  if (ringShape() || S.ocean) for (let t = 0; t < N; t++) if (S.terrain[t] === T_CHASM) S.owner[t] = -1; // (the void of The Ring is no one's land, nor a trench of The Gray Sound)
  if (S.stilt) stiltLand(); // (Stormhold: a deck no one holds is its builder's)
  S.territoryVer++;
  // Roads, track and pipe a rival left inside our military ring (an Outpost, Keep or the Command Base
  // took the ground) are ours now: we can use them, change them or rip them up, and the rival can't.
  // (The small rings round other buildings don't take a rival's ways: they're only ours to tear up.)
  let took = false;
  for (let t = 0; t < N; t++) {
    const o = S.owner[t];
    if (o < 0 || isWild(o) || d[o][t] === Infinity) continue;
    if ((S.road[t] || S.rail[t]) && S.wown[t] >= 0 && S.wown[t] !== o) {
      S.wown[t] = o;
      if (S.paveMark) S.paveMark[t] = 0;
      if (S.lights && S.lights[t]) S.lights[t].owner = o;
      if (S.over && S.over[t]) S.over[t].owner = o;
      took = true;
    }
    if (S.pipe && S.pipe[t] && S.pipe[t] !== o + 1) { setPipe(t, o + 1); took = true; }
  }
  if (took) { S.roadVer = (S.roadVer || 0) + 1; S.railVer = (S.railVer || 0) + 1; }
  // Buildings on a rival's ground: a construction site there is lost; a finished building is cut off
  // (it stops working and crumbles, see cutOff) until its owner takes the land back. On no-one's ground,
  // or its owner's, it's fine.
  for (const b of S.buildings.slice()) {
    if (b.dead || landFort(BDEFS[b.type]) || BDEFS[b.type].wild || (BDEFS[b.type].city && b.built) || rampBreakSite(b)) continue; // (Arrival City holds its own ground; a Break Ramp plan goes into a foe's land: rampBreakJob)
    const o = S.owner[tIdx(b.x, b.y)];
    let rival = o >= 0 && o !== b.owner;
    // A Viaduct can land in a rival's land (a bridgehead for an attack): it's only cut off once neither
    // end stands in its owner's land.
    if (rival && b.type === 'viaduct') {
      const e = b.link && getE(b.link);
      if ((e && !e.dead && S.owner[tIdx(e.x, e.y)] === b.owner) || S.owner[tIdx(b.x, b.y)] === b.owner) rival = false;
    }
    if (!rival) {
      if (b.cut) { b.cut = 0; markDirty(b.x, b.y); postMsg(b.owner, `${BDEFS[b.type].name} is yours again and working.`, b.x, b.y, 'good'); }
      continue;
    }
    if (!b.built) {
      // A site on a rival's land: lost, and what was brought for it spills out.
      const n = dropLoot(b);
      postMsg(b.owner, `A ${BDEFS[b.type].name} site was lost: a rival has taken the land.` + (n ? ' The goods delivered to it are on the ground in crates.' : ''), b.x, b.y, 'bad');
      destroyBuilding(b, false);
      continue;
    }
    if (!b.cut) cutOff(b);
  }
}

/**
 * The tiles Arrival City b holds (CITY.land round the middle of its square, as an Outpost holds its ring), in order;
 * cityRingD: how far one is from its middle (squared, in tiles, as computeTerritory compares claims).
 */
function cityRing(b) {
  const F = BDEFS[b.type].foot, cx = b.x + F / 2 - 0.5, cy = b.y + F / 2 - 0.5, r = CITY.land, r2 = r * r + 0.3, out = [];
  for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(mapRows() - 1, Math.ceil(cy + r)); j++) {
    for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(S.W - 1, Math.ceil(cx + r)); i++) if (dist2(i, j, cx, cy) <= r2) out.push(j * S.W + i);
  }
  return out;
}
function cityRingD(b, t) { const F = BDEFS[b.type].foot; return dist2(t % S.W, (t / S.W) | 0, b.x + F / 2 - 0.5, b.y + F / 2 - 0.5); }

/**
 * Finished building b now stands on a rival's ground: cut off. It stops working (its worker walks away,
 * nothing is hauled to it) and crumbles over CUT_CRUMBLE seconds unless its owner takes the land back
 * (an Outpost or Keep of theirs nearer than the rival's).
 */
function cutOff(b) {
  b.cut = S.time || 0.001;
  b.working = false;
  if (BDEFS[b.type].staff && typeof unstaff === 'function') unstaff(b);
  markDirty(b.x, b.y);
  postMsg(b.owner, `${BDEFS[b.type].name} is cut off: it now stands on a rival's land. It has stopped working and will be destroyed unless you take the land back. Build an Outpost or Keep nearer to it than theirs.`, b.x, b.y, 'bad');
  if (isMe(b.owner) && typeof sfx === 'function') sfx('alert');
}

/** Share of the walkable land (ground tiles) a player has claimed, 0..1. */
function landShare(p) {
  let land = 0, mine = 0;
  const home = homeZone(p);
  for (let t = S.brock ? S.W * S.H : 0, N = S.W * (S.brock ? S.ug.rows : S.H); t < N; t++) { // (the surface: caves under it count for nobody's share, but on Blackrock they are the land)
    if (S.terrain[t] !== T_GROUND || S.zone[t] !== home) continue;
    land++;
    if (S.owner[t] === p) mine++;
  }
  return land ? mine / land : 0;
}

/* ------------------------------------------------------------------ placement */

function countResIn(cx, cy, radius, type, matureOnly, zone) {
  let n = 0;
  const r2 = radius * radius + 0.3;
  for (let j = Math.max(0, cy - radius); j <= Math.min(mapRows() - 1, cy + radius); j++) {
    for (let i = Math.max(0, cx - radius); i <= Math.min(S.W - 1, cx + radius); i++) {
      const t = j * S.W + i;
      if (zone !== undefined && S.zone[t] !== zone) continue;
      if (S.res[t] === type && dist2(i, j, cx, cy) <= r2 && (!matureOnly || S.grow[t] >= 1)) n++;
    }
  }
  return n;
}

/** Fertile tiles around (cx, cy) a Bio Farm there could plant (not built on, same walkable area). */
function fertileIn(cx, cy, radius) {
  let n = 0;
  const r2 = radius * radius + 0.3, zone = S.zone[tIdx(cx, cy)];
  for (let j = Math.max(0, cy - radius); j <= Math.min(mapRows() - 1, cy + radius); j++) {
    for (let i = Math.max(0, cx - radius); i <= Math.min(S.W - 1, cx + radius); i++) {
      const t = j * S.W + i;
      if (!cropSoil(t) || S.bAt[t] || S.ramp[t] || S.zone[t] !== zone || (i === cx && j === cy)) continue;
      if (dist2(i, j, cx, cy) <= r2) n++;
    }
  }
  return n;
}

function isWalkable(i, j) {
  if (!inMap(i, j)) return false;
  const t = tIdx(i, j);
  return walkable(t) && !S.bAt[t];
}

/**
 * Would a building on tile t cut the walkable tiles around it off from each other (for example by
 * plugging a narrow pass or the foot of a slope)? Searches out from all of them at once, a tile of each in turn: over as
 * soon as their searches have all met (no), or one of them has nowhere left to go before that (yes). (It was a small
 * window round the tile, then the whole map from one of them: the same answers, but a big map's cliffs asked for
 * the whole map time and again, a quarter of a second in one step of a Planetary game: Dec 22 2026.)
 */
const _wb = { seen: null, gen: 0, q: null };

function wouldBlock(t) {
  const W = S.W, N = S.W * mapRows(), bAt = S.bAt;
  const ends = [];
  for (let k = 0; k < 4; k++) {
    const u = k === 0 ? (t % W > 0 ? t - 1 : -1) : k === 1 ? (t % W < W - 1 ? t + 1 : -1) : k === 2 ? t - W : t + W;
    if (u >= 0 && u < N && (!bAt[u] || passTile(u)) && canStep(t, u)) ends.push(u);
  }
  if (ends.length <= 1) return false;
  if (!_wb.seen || _wb.seen.length !== N || _wb.gen > 0x3ffffffe) { _wb.seen = new Uint32Array(N); _wb.q = new Int32Array(N); _wb.gen = 0; }
  // (seen: this search's number * 4 + which of `ends` reached the tile; root: which search each has been joined to; todo: tiles a joined search has still to look round)
  const seen = _wb.seen, q = _wb.q, gen = ++_wb.gen, root = [0, 1, 2, 3], todo = [0, 0, 0, 0];
  let head = 0, tail = 0, left = ends.length - 1;
  for (let e = 0; e < ends.length; e++) { seen[ends[e]] = gen * 4 + e; todo[e] = 1; q[tail++] = ends[e]; }
  while (head < tail) {
    const a = q[head++], e = seen[a] - gen * 4, i = a % W;
    for (let k = 0; k < 4; k++) {
      const b = k === 0 ? (i > 0 ? a - 1 : -1) : k === 1 ? (i < W - 1 ? a + 1 : -1) : k === 2 ? a - W : a + W;
      if (b < 0 || b >= N || b === t) continue;
      const f = seen[b] - gen * 4;
      if (f >= 0) {
        const x = root[e], y = root[f];
        if (x === y || !canStep(a, b)) continue;
        for (let n = 0; n < 4; n++) if (root[n] === y) root[n] = x;
        todo[x] += todo[y];
        if (--left === 0) return false;
        continue;
      }
      if ((bAt[b] && !passTile(b)) || !canStep(a, b)) continue;
      seen[b] = gen * 4 + e; todo[root[e]]++;
      q[tail++] = b;
    }
    if (--todo[root[e]] === 0) return true;
  }
  return true;
}

/** Can `owner` start a `type` construction site at tile (i, j)? Returns {ok, reason}. */
/* ------------------------------------------------------------------ Airfield runways */

/*
 * Every runway tile and the Airfield it belongs to (tile -> building id; null while there are no runways).
 * canRoad and canPlace ask about a tile at a time, thousands of times in one road search, so the runways are
 * mapped once and kept until the list of buildings changes, an Airfield is given its runway (runwayEnds)
 * or the tick moves on; a new or loaded game starts afresh (a different S).
 */
let _rwy = { S: null, list: null, n: -1, tick: -1, at: null };
function runwayMap() {
  if (_rwy.S === S && _rwy.list === S.buildings && _rwy.n === S.buildings.length && _rwy.tick === S.tick) return _rwy.at;
  let at = null;
  for (const b of S.buildings) {
    if (b.dead || !b.rwy || !BDEFS[b.type].airfield) continue;
    if (!at) at = new Map();
    for (let k = 1; k <= RUNWAY_LEN; k++) {
      const x = b.x + b.rwy.dx * k, y = b.y + b.rwy.dy * k;
      if (inMap(x, y) && !at.has(tIdx(x, y))) at.set(tIdx(x, y), b.id);
    }
  }
  _rwy = { S, list: S.buildings, n: S.buildings.length, tick: S.tick, at };
  return at;
}

/** The Airfield whose runway covers tile t (built or being built), or null. */
function runwayAt(t) {
  for (let again = 0; again < 2; again++) {
    const at = runwayMap(), id = at ? at.get(t) : 0;
    if (!id) return null;
    const b = getE(id);
    if (b && !b.dead) return b;
    _rwy.S = null; // that Airfield has gone since they were mapped: map them again
  }
  return null;
}

/** Could a runway run from a hangar at (i, j) in direction (dx, dy): RUNWAY_LEN tiles of open, level ground of the owner's? */
function runwayFits(owner, i, j, dx, dy, self) {
  if (!inMap(i, j)) return false;
  const lv = S.elev[tIdx(i, j)];
  for (let k = 1; k <= RUNWAY_LEN; k++) {
    const x = i + dx * k, y = j + dy * k;
    if (!inMap(x, y)) return false;
    const t = tIdx(x, y);
    if (S.terrain[t] !== T_GROUND || S.elev[t] !== lv || S.bAt[t] || S.road[t] || S.plan[t] || S.res[t] || S.ramp[t] || scorched(t) || (S.owner[t] >= 0 && S.owner[t] !== owner)) return false;
    if (S.rail && (S.rail[t] || (S.railPlan && S.railPlan[t]))) return false;
    const o = runwayAt(t);
    if (o && o !== self) return false;
  }
  return true;
}

/** Which way a runway can run from (i, j): east, west, south or north (the first that fits), or null. */
function runwayDir(owner, i, j, self) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (runwayFits(owner, i, j, dx, dy, self)) return { dx, dy };
  return null;
}

/** Airfield b's runway: its head (x0, y0), where planes park and start their roll, its far end (x1, y1), and direction. */
function runwayEnds(b) {
  let r = b.rwy;
  if (!r) {
    r = runwayDir(b.owner, b.x, b.y, b);
    if (DANGER.on && (b.rwy = r)) _rwy.S = null; // (kept clear from now on: see runwayMap. Drawing it settles nothing: see dangerMap)
  }
  r = r || { dx: 1, dy: 0 };
  return { x0: b.x + 0.5 + r.dx * 1.45, y0: b.y + 0.5 + r.dy * 1.45, x1: b.x + 0.5 + r.dx * RUNWAY_LEN, y1: b.y + 0.5 + r.dy * RUNWAY_LEN, dx: r.dx, dy: r.dy };
}

function canPlace(owner, type, i, j, skipBlockCheck, axis) {
  const def = BDEFS[type];
  if (!def || !def.cost) return { ok: false, reason: 'Cannot build that.' };
  if (def.mega) { const why = megaBlocked(owner, type); if (why) return { ok: false, reason: why }; }
  if (def.adv) { const why = advBlocked(type); if (why) return { ok: false, reason: why }; }
  if (S.scen && typeof scenBan === 'function') { const why = scenBan(owner, type, i, j); if (why) return { ok: false, reason: why }; } // (a co-op scenario's seat without a factory: js/scenarios.js)
  // A megastructure: its own tile's checks, then every tile of its square has to be open, level ground of yours.
  if (def.foot && axis !== '_') return footPlace(owner, type, i, j, skipBlockCheck, axis);
  // A two-tile building (the Mass Driver): both its tiles must do, on one level. (axis '_': one tile's own checks.)
  if (def.long && axis !== '_') {
    const r = canPlace(owner, type, i, j, skipBlockCheck, '_');
    if (!r.ok) return r;
    const [i2, j2] = longTile(i, j, axis);
    const r2 = canPlace(owner, type, i2, j2, skipBlockCheck, '_');
    if (!r2.ok) return { ok: false, reason: `It is two tiles long, and its other end won't go there: ${r2.reason}` };
    if (S.elev[tIdx(i, j)] !== S.elev[tIdx(i2, j2)]) return { ok: false, reason: 'It is two tiles long and needs level ground under both.' };
    if (def.sluice) { const sw = sluiceWhy(i, j, axis); if (sw) return { ok: false, reason: sw }; } // (stage 4: on the bank, water on one side, low ground on the other)
    return r;
  }
  if (!inMap(i, j)) return { ok: false, reason: 'Outside the map.' };
  const t = tIdx(i, j);
  if (def.portal) { const why = typeof portalWhy === 'function' ? portalWhy(owner, t) : 'Cannot build that.'; if (why) return { ok: false, reason: why }; } // (only on a sealed end of a tunnel of yours: TUNNEL)
  if (S.bt && tideAt(t)) return { ok: false, reason: 'The Bloom tide covers this ground. Burn it away with Torches (select them, right-click it) or let a Harvester cut it.' };
  if (S.terr && ttyClear(i, j)) return { ok: false, reason: 'You can\'t build on or right next to a relay mast.' };
  if (postAt(t)) return { ok: false, reason: 'A neutral Trade Post stands here: dock a Trade Terminal beside it.' };
  if (padAt(i + 0.5, j + 0.5)) return { ok: false, reason: 'You can\'t build on the Trade Post\'s pad. Dock a Trade Terminal 2 tiles out from its center.' };
  if (S.forest) { const why = woodKeepWhy(t); if (why) return { ok: false, reason: why }; } // (a tree, or a fallen trunk)
  if (S.geode) { const why = gemPlaceWhy(t); if (why) return { ok: false, reason: why }; } // (The Geode: a crystal, or where the light burns)
  if (S.salt) { const why = saltKeepWhy(t); if (why) return { ok: false, reason: why }; } // (The Salt Mirror: deep brine, or a hole)
  if (S.cald) { const why = caldKeepWhy(t) || caldGeoWhy(type, t); if (why) return { ok: false, reason: why }; } // (Emerald Caldera: the lava's way, the mountain)
  if (S.stilt) { const why = stiltPlaceWhy(type, t); if (why) return { ok: false, reason: why }; } // (Stormhold: open water, a falling deck)
  if (S.ocean) { const why = seaKeepWhy(t); if (why) return { ok: false, reason: why }; } // (a natural bridge, a hot vent, hiding kelp)
  if (orbTile(t)) return { ok: false, reason: 'You can\'t build on a drawbridge.' };
  if (uplinkAt(t)) return { ok: false, reason: 'A neutral Uplink stands here: build an Outpost near it, and it\'s yours while it stands in your land.' };
  if (S.space && spaceModAt(t)) return { ok: false, reason: 'A derelict module stands here: build an Outpost near it, and it\'s yours while it stands in your land.' };
  if (S.grave && graveCoreAt(t)) return { ok: false, reason: 'The Arbiter\'s relay stands here: build an Outpost near it, and the Arbiter is yours while its relay stands in your land.' };
  if (S.landmarks && typeof lmWhy === 'function') { const lw = lmWhy(t); if (lw) return { ok: false, reason: lw }; } // (a landmark's ground: js/landmarks.js)
  if (S.dam && typeof damAt === 'function' && damAt(t)) return { ok: false, reason: 'The dam stands here: tap it to Demolish or Reinforce it.' };
  if (S.town && townRuinAt(t)) return { ok: false, reason: `${TOWN_KINDS[townRuinAt(t).k].name.replace(/^the /i, 'The ')} of Passenger Town stands here: tap it and Strip for salvage to open its lot.` };
  if (S.walker && walkerYard(i, j)) return { ok: false, reason: 'The Walking Factory\'s yard: it walks here, so nothing can be built on it.' };
  { const why = evBuildWhy(t); if (why) return { ok: false, reason: why }; } // (the planet events' ground: the Carrier pod's)
  if (S.ewK && S.ewK[t]) return { ok: false, reason: 'An earthwork stands here (an Earth Bank, a Fire Trench or Dragon\'s Teeth).' };
  const land = def.portal ? '' : landRule(owner, type, t); // (a tunnel's portal goes back on its end, whoever's land that is now)
  if (land) return { ok: false, reason: land };
  if (S.terrain[t] !== T_GROUND) return { ok: false, reason: 'The ground here is not buildable.' };
  if (S.tidal && S.tidal[t]) return { ok: false, reason: flatWhy() };
  if (scorched(t)) return { ok: false, reason: 'This ground is still scorched from a nuclear blast.' };
  if (typeof radAt === 'function' && radAt(i + 0.5, j + 0.5)) return { ok: false, reason: radWhy(i, j) };
  if (liftWreckAt(t)) return { ok: false, reason: LIFT_WRECK_WHY };
  // (A rival keeps its buildings off its own Orbital Lift's fall line: aiOnLiftLine.)
  if (!def.lift && S.players[owner] && S.players[owner].ai && typeof aiOnLiftLine === 'function' && aiOnLiftLine(owner, t)) return { ok: false, reason: 'That is on its Orbital Lift\'s fall line.' };
  if (def.coreworks && !(typeof coreOpen === 'function' && coreOpen())) return { ok: false, reason: 'It needs a Harrow\'s core, and those are in the Underway: with the Murmur on, open the way down first.' };
  if (def.nuke && !nukeOn()) return { ok: false, reason: 'Only in a Nuclear race.' };
  if (def.nukeSilo && S.nukesOff) return { ok: false, reason: 'Nukes are switched off (Boosts).' };
  const ban = worldBan(type, t) || (S.ocean ? seaPlaceWhy(owner, type, t) : ''); // (The Gray Sound: what needs air, and what can't be under glass)
  if (ban) return { ok: false, reason: ban };
  if (def.wpump && !tfSides(t).some((u) => S.terrain[u] === T_WATER && !(S.lava && S.lava[u]))) return { ok: false, reason: 'A Water Pump goes on the shore, right beside water (a lake, the sea or a canal).' };
  // (Terraforming stage 3: a Thermal Plant beside hot ground; a Seed Mast clear of another's beds.)
  if (def.burner && def.burner.heat && !S.cald && !thermalHeat(t)) return { ok: false, reason: 'A Thermal Plant goes right beside lava, the hot water of the Cinderlands or the Steamwells, or a Steamwells steam vent.' };
  if (def.seedmast && S.buildings.some((e) => !e.dead && e.owner === owner && BDEFS[e.type].seedmast && dist2(e.x, e.y, i, j) < SEED.apart * SEED.apart)) return { ok: false, reason: `Too close to your other Seed Mast: keep them ${SEED.apart} tiles apart, so each has its own beds.` };
  if (def.pump) {
    if (S.res[t] !== R_OIL) return { ok: false, reason: 'Build an Oil Pump right on top of an oil seep.' };
  } else if (S.res[t] && !(S.res[t] === R_OIL && (S.road[t] || planBy(t, owner)))) return { ok: false, reason: S.res[t] === R_TITANIUM ? TI_BUILD : 'Clear the resources here first.' }; // (oil under a road stays underground: the road rules below decide)
  if (S.bAt[t]) return { ok: false, reason: 'There is already a building here.' };
  if (S.uc && ucDigAt(t)) return { ok: false, reason: 'You can\'t build here: a Tunneler is digging down.' };
  if (S.ug && ugNatAt(t)) return { ok: false, reason: ugNatAt(t).sh ? 'The way up to a tunnel portal: you can\'t build on it.' : ugNatAt(t).deep ? `The way ${ucRow(j) ? 'up to the caves' : `down to ${ucThe()}`}: you can't build on it. Guard it from beside it.` : 'A natural opening down to a cave: you can\'t build on it. Guard it from beside it.' };
  if (runwayAt(t)) return { ok: false, reason: 'That\'s an Airfield\'s runway: keep it clear.' };
  if (def.colony && !labOn()) return { ok: false, reason: 'Upgrades are off in this game (game setup: Upgrades).' };
  if (def.refit && !refitOn()) return { ok: false, reason: 'Refits are only with Upgrades on Full (game setup: Upgrades).' };
  // A Ramp can go under track (to carry it up a level), and a Gate across it (your trains run through, as on a road).
  if (S.rail && (S.rail[t] || (S.railPlan && wayPlanBy('railPlan', t, owner))) && !def.ramp && !def.gate) return { ok: false, reason: S.rail[t] ? 'There is railway track here.' : 'Track is planned here.' };
  if (def.port && !navalOk()) return { ok: false, reason: hollowOn() ? 'No ships in the Hollow: its lakes are too small for a Port.' : 'Ports are for naval maps (Islands and Lakes), and the lake a Reservoir has filled.' };
  if (def.port && !portDocks(i, j).length) return { ok: false, reason: 'A Port goes on the shore, right beside open water wide enough for ships.' };
  if (def.coast && !navalOk()) return { ok: false, reason: 'Coastal Batteries are for naval maps: they guard Ports and beaches.' };
  if (def.coast && !portDocks(i, j).length) return { ok: false, reason: 'A Coastal Battery goes on the shore, right beside open water wide enough for ships.' };
  if (S.wildlife) for (const e of S.buildings) {
    if (!e.dead && isNestB(e) && Math.max(Math.abs(e.x - i), Math.abs(e.y - j)) <= WILD.clear) return { ok: false, reason: 'Too close to a Murmur nest: clear it with warbots first.' };
  }
  if (S.ramp[t]) return { ok: false, reason: 'Too steep: this is a slope.' };
  // A Ramp is built from either side of its cliff (see rampStands), so it only needs one side your bots can reach.
  const zones = buildZones(owner);
  const byMast = () => type === 'outpost' && !!S.terr && !!S.terr.post && !!ttyPost(owner, t); // (by a relay mast its side holds, across the water too: js/territories.js)
  if (!zones.has(S.zone[t]) && !byMast() && !(def.ramp && rampSides(t).some((u) => zones.has(S.zone[u]) && !S.bAt[u]))) {
    return { ok: false, reason: def.ramp ? 'Your bots can\'t reach either side of this cliff yet.'
      : spaceMap() ? 'Your bots cannot reach this spot. Span the gap with a Viaduct, or land Workers here by Dropship: they can build there (an Outpost first).'
      : 'Your bots cannot reach this spot. Find a slope, or build a Ramp from the side they can reach (on another island, hold an Outpost, Drop Outpost or Port there first).' };
  }
  if (def.ramp) {
    let cliff = false;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(i + di, j + dj)) continue;
      const u = tIdx(i + di, j + dj);
      if (S.terrain[u] === T_GROUND && Math.abs(S.elev[u] - S.elev[t]) === 1 && !canStep(t, u)) cliff = true;
    }
    if (!cliff) return { ok: false, reason: 'Place a Ramp right at the top or foot of a one-level cliff.' };
    if (!skipBlockCheck && wouldBlock(t)) return { ok: false, reason: 'That would block the only way through here.' };
    return { ok: true, reason: '' };
  }
  // An Outpost or a Gate can stand on a road: the road runs through it. (Another colony's plan is no road: a building
  // put up there calls it off, PLAN_X.)
  if ((S.road[t] || planBy(t, owner)) && type !== 'outpost' && type !== 'keep' && !def.gate && type !== 'ropeway' && type !== 'viaduct') {
    return { ok: false, reason: def.barrier ? 'There is a road here: a wall line across a road gets a Gate there.' : S.road[t] ? 'There is a road here.' : 'A road is planned here.' };
  }
  if (def.barrier && (S.road[t] || planBy(t, owner)) && crossTile(t)) return { ok: false, reason: 'Not on a bridge or tunnel.' };
  // Buildings may stand side by side, as long as every building keeps at least one open side
  // that bots can walk in from (and the Command Base, which is bigger, keeps a clear ring around it).
  let open = 0, roadSide = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue;
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    const nb = S.bAt[u] ? getE(S.bAt[u]) : null;
    if (nb && nb.type === 'lander') return { ok: false, reason: 'Too close to the Command Base.' };
    if (def.foot && di >= 0 && dj >= 0) continue; // (a megastructure's own square: see footPlace)
    if (di !== 0 && dj !== 0) continue;
    if (!nb && canStep(t, u)) open++;
    if (!nb && canStep(t, u) && (S.road[u] || canRoad(owner, i + di, j + dj))) roadSide++;
    if (nb && !keepsAccess(u, t)) return { ok: false, reason: `That would wall in the ${BDEFS[nb.type].name} next to it.` };
    if (nb && nb.owner === owner && !keepsRoadSide(u, t)) return { ok: false, reason: `That would cut the ${BDEFS[nb.type].name} next to it off from roads.` };
  }
  if (open < 1) return { ok: false, reason: 'Bots could not reach this spot.' };
  // Walls and Gates are meant to close a way through, and they need no road: workers build them
  // with Cement paid up front.
  if (def.barrier || def.glass) {
    // (The computer pays up front; your plans wait for the goods: see settlePlans.)
    if (def.prepaid && !skipBlockCheck && (S.players[owner].ai || def.glass) && !canPay(owner, def.cost)) return { ok: false, reason: `Not enough ${missingGoods(owner, def.cost)}.` };
    return { ok: true, reason: '' };
  }
  if (!roadSide && !byMast()) return { ok: false, reason: 'Haulers need a road to every building: leave a side open where a road can go (open ground no rival holds).' };
  if (def.airfield) {
    const rwy = runwayDir(owner, i, j);
    if (!rwy) return { ok: false, reason: `An Airfield needs room for its runway: ${RUNWAY_LEN} tiles of open, level ground of yours in a straight line from it (east, west, north or south), with no road, deposit or building.` };
    return { ok: true, reason: '', rwy };
  }
  if (def.terminal) {
    const post = nearPost(i, j);
    if (!post) return { ok: false, reason: `A Trade Terminal docks at a neutral Trade Post (gold on the minimap): within ${TRADE_POST.dock} tiles of one. Lay a road out to it.` };
    if (S.buildings.some((b) => !b.dead && b.owner === owner && BDEFS[b.type].terminal && nearPost(b.x, b.y) === post)) return { ok: false, reason: 'You have a Trade Terminal at this Trade Post already: one per post.' };
  }
  if (def.mil && def.terr > 0 && ringOverRival(owner, i, j, def.terr)) return { ok: false, reason: `Too close to a rival's buildings: its ring (${def.terr} tiles) would cut them off. Capture or destroy the fort that holds them first.` };
  if (def.keep && S.buildings.some((b) => !b.dead && b.owner === owner && BDEFS[b.type].keep && dist2(b.x, b.y, i, j) < KEEP.spacing * KEEP.spacing)) {
    return { ok: false, reason: `Keeps stand at least ${KEEP.spacing} tiles apart: one of yours is too close.` };
  }
  if (landFort(def)) { // Bunkers and Barracks can go right beside Outposts (and each other)
    for (const b of S.buildings) {
      if (!b.dead && b.owner === owner && landFort(BDEFS[b.type]) && dist2(b.x, b.y, i, j) < 16) {
        return { ok: false, reason: 'Too close to another military building.' };
      }
    }
  }
  if (def.gather && gatherReach(i, j, type) === 0) {
    return { ok: false, reason: `No ${RES[gatherRes(type)].name.toLowerCase()}s within reach.` };
  }
  if (def.farm && fertileIn(i, j, def.radius) === 0) return { ok: false, reason: 'No fertile soil within reach.' };
  // The most expensive check goes last. (Bots walk through Outposts and Viaducts' ends, so those never block.)
  if (!skipBlockCheck && type !== 'outpost' && type !== 'keep' && type !== 'viaduct' && wouldBlock(t)) return { ok: false, reason: 'That would block the only way through here.' };
  return { ok: true, reason: '' };
}

/**
 * Can a megastructure (def.foot) go with its corner at (i, j)? Its own tile takes every usual check (and is its door);
 * the others must be open, level ground of yours with nothing on them; the buildings round it keep a side open; and it
 * mustn't close the only way through.
 */
function footPlace(owner, type, i, j, skipBlockCheck, dir) {
  const tiles = footTiles(type, i, j), F = BDEFS[type].foot, name = BDEFS[type].name;
  for (const [a, c] of tiles) if (!inMap(a, c)) return { ok: false, reason: 'Outside the map.' };
  const r = canPlace(owner, type, i, j, true, '_');
  if (!r.ok) return r;
  // (Arrival City can never be destroyed: not on a fault line that will open into a chasm under it.)
  if (BDEFS[type].city && S.fault && S.quake && !S.quake.done && tiles.some(([a, c]) => S.fault[tIdx(a, c)])) return { ok: false, reason: 'Arrival City can\'t stand on the fault line: the ground there will give way.' };
  const lv = S.elev[tIdx(i, j)], set = new Set(tiles.map(([a, c]) => tIdx(a, c)));
  for (const [a, c] of tiles) {
    const t = tIdx(a, c);
    if (a === i && c === j) continue;
    const why = S.ocean && (seaWall(t) || S.cave[t] || seaKeepWhy(t)) ? 'part of it would be under a dome or in its wall, in a sea cave, or on a bridge, a vent or hiding kelp' : S.terrain[t] !== T_GROUND ? (S.forest && woodKeepWhy(t) ? 'part of it would be on a tree or a fallen trunk' : 'the ground there is not buildable') : (S.tidal && S.tidal[t]) ? (frostMap(S.settings) ? 'part of it is on the river' : 'the sea covers part of it at high tide')
      : scorched(t) ? 'part of it is still scorched' : typeof radAt === 'function' && radAt(a + 0.5, c + 0.5) ? 'part of it is in a radiation zone' : S.owner[t] !== owner ? 'all of it must stand on your own land' : S.bAt[t] ? 'there is a building in the way'
      : S.res[t] ? 'there are resources in the way' : (S.road[t] || planBy(t, owner)) ? 'there is a road in the way' : (S.rail && (S.rail[t] || (S.railPlan && wayPlanBy('railPlan', t, owner)))) ? 'there is track in the way'
      : S.ramp[t] ? 'part of it is on a slope' : S.elev[t] !== lv ? 'it needs level ground' : runwayAt(t) ? 'an Airfield\'s runway is in the way'
      : padAt(a + 0.5, c + 0.5) || postAt(t) || uplinkAt(t) ? 'neutral ground is in the way' : (S.pipe && S.pipe[t]) ? 'a pipeline is in the way' : liftWreckAt(t) ? 'fallen cable lies across it (Haulers cut it up first)' : S.bt && tideAt(t) ? 'the Bloom tide has grown over part of it' : '';
    if (why) return { ok: false, reason: `The ${name} is ${F} by ${F} tiles, and ${why}.` };
  }
  // Every building beside it keeps a side bots can walk in from.
  for (let c = j - 1; c <= j + F; c++) for (let a = i - 1; a <= i + F; a++) {
    if (!inMap(a, c) || set.has(tIdx(a, c)) || !S.bAt[tIdx(a, c)]) continue;
    const u = tIdx(a, c), nb = getE(S.bAt[u]);
    if (!nb || BDEFS[nb.type].foot) continue;
    if (nb.type === 'lander') return { ok: false, reason: 'Too close to the Command Base.' };
    let open = false;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(a + di, c + dj)) continue;
      const v = tIdx(a + di, c + dj);
      if (!set.has(v) && !S.bAt[v] && canStep(u, v)) { open = true; break; }
    }
    if (!open) return { ok: false, reason: `That would wall in the ${BDEFS[nb.type].name} next to it.` };
  }
  // (A Reservoir's basin is left out: it will be water.)
  const basin = BDEFS[type].rsv ? rsvBasin(owner, i, j) : null;
  if (basin && basin.why) return { ok: false, reason: basin.why };
  if (!skipBlockCheck && footBlocks(set, i, j, F, basin ? new Set(basin.ts) : null)) return { ok: false, reason: 'That would block the only way through here.' };
  // The Orbital Lift: its fall line (dir, turned with R) must fit on the map and cross no one else's land (liftLineWhy).
  if (BDEFS[type].lift) { const why = liftLineWhy(owner, i, j, liftDirOf(dir)); if (why) return { ok: false, reason: why }; }
  return { ok: true, reason: '' };
}

/*
 * The Orbital Lift's fall line (LIFT): from the middle of its 3 x 3 pad, liftLen tiles straight out in direction d (one
 * of LIFT_DIRS), starting from the tile beside the pad. liftLineTiles gives them in order out from the anchor (off the
 * map as -1), liftLineWhy why a line won't do ('' if it will).
 */
/** A fall direction from an order's argument: 0..7 (anything else: 0, east). */
function liftDirOf(d) { const k = Number.isInteger(+d) ? +d : 0; return k >= 0 && k < 8 ? k : 0; }
/** How long a Lift's fall line is here: half the map's width for its size (Small 15 tiles, Medium 20, Large 25, Huge 30). */
function liftLen() { const sz = SIZE_PRESETS[(S.settings && S.settings.size) ?? 1] || SIZE_PRESETS[1]; return Math.round(sz.w / 2); }
/** The tiles of the fall line of a Lift with its corner at (i, j), falling d: tile indices out from the pad (-1 off the map). */
function liftLineTiles(i, j, d) {
  const [dx, dy] = LIFT_DIRS[liftDirOf(d)], cx = i + 1, cy = j + 1, out = [], n = liftLen(), diag = dx && dy;
  // (straight: n tiles; on a diagonal as many as cover the same length)
  const m = diag ? Math.round(n / Math.SQRT2) : n;
  for (let k = 2; k < m + 2; k++) { const x = cx + dx * k, y = cy + dy * k; out.push(inMap(x, y) ? tIdx(x, y) : -1); }
  return out;
}
/** Why a Lift with its corner at (i, j) can't fall d: off the map, or across another colony's land, a Trade Post or an Uplink. */
function liftLineWhy(owner, i, j, d) {
  const L = liftLineTiles(i, j, d), name = LIFT_DIR_NAMES[liftDirOf(d)];
  if (L.some((t) => t < 0)) return `Its fall line (${L.length} tiles ${name}) runs off the map: press R to turn it.`;
  for (const t of L) {
    if (S.owner[t] >= 0 && S.owner[t] !== owner && !isWild(S.owner[t])) return `Its fall line (${name}) crosses ${playerName(S.owner[t], true)}'s land: press R to turn it.`;
    if (postAt(t) || padAt((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5)) return `Its fall line (${name}) crosses a Trade Post: press R to turn it.`;
    if (uplinkAt(t)) return `Its fall line (${name}) crosses a neutral Uplink: press R to turn it.`;
  }
  return '';
}

/*
 * Cable wreckage (a fallen Orbital Lift: liftFall): scrap piles of kind 4 (s.cb) on the tiles it came down on, kept for
 * good like War scars' craters until Haulers cut them up (salvageRun). Nothing is built or laid on such a tile, and
 * robots cross it at LIFT.slow. liftWreckAt reads a map of them made again whenever the scrap changes.
 */
const LIFT_WRECK_WHY = 'Fallen cable lies here: Haulers cut it up first (it needs a road within reach).';
// (_lwN is the map size it was made for: a 'no cable' answer is kept as an empty map, so the size can't be read off it.)
let _lwS = null, _lwV = -1, _lwM = null, _lwN = -1;
function liftWreckMap() {
  if (!S || !S.scrap || !S.scrap.length) return null;
  if (_lwS !== S || _lwV !== (S.scrapVer || 0) || !_lwM || _lwN !== S.W * mapRows()) {
    _lwS = S; _lwV = S.scrapVer || 0; _lwN = S.W * mapRows();
    let any = false;
    for (const s of S.scrap) if (s.cb) { any = true; break; }
    if (!any) { _lwM = new Uint8Array(0); return null; }
    _lwM = new Uint8Array(S.W * mapRows());
    for (const s of S.scrap) if (s.cb) { const i = Math.floor(s.x), j = Math.floor(s.y); if (inMap(i, j)) _lwM[tIdx(i, j)] = 1; }
  }
  return _lwM.length ? _lwM : null;
}
/** Does fallen cable lie on tile t? */
function liftWreckAt(t) { const m = liftWreckMap(); return !!(m && m[t]); }

/** Would building on the tiles in `set` (a square of F from (i, j)) cut the open ground round it in two, near by? */
function footBlocks(set, i, j, F, skip) {
  const ring = [];
  for (let c = j - 1; c <= j + F; c++) for (let a = i - 1; a <= i + F; a++) {
    if (!inMap(a, c)) continue;
    const t = tIdx(a, c);
    if (!set.has(t) && !(skip && skip.has(t)) && walkable(t) && (!S.bAt[t] || passTile(t))) ring.push(t);
  }
  if (ring.length <= 1) return false;
  const seen = new Set([ring[0]]), q = [ring[0]], lim = 6;
  let left = ring.length - 1;
  const want = new Set(ring.slice(1));
  for (let h = 0; h < q.length; h++) {
    const t = q[h], a = t % S.W, c = (t / S.W) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = a + di, y = c + dj;
      if (!inMap(x, y) || x < i - lim || y < j - lim || x > i + F + lim || y > j + F + lim) continue;
      const u = tIdx(x, y);
      if (seen.has(u) || set.has(u) || !walkable(u) || (S.bAt[u] && !passTile(u)) || !canStep(t, u)) continue;
      seen.add(u); q.push(u);
      if (want.has(u) && --left === 0) return false;
    }
  }
  return true;
}

/** Would building u still have an open side bots can walk in from if tile t were built on? */
function keepsAccess(u, t) {
  const ui = u % S.W, uj = (u / S.W) | 0;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(ui + di, uj + dj)) continue;
    const v = tIdx(ui + di, uj + dj);
    if (v !== t && !S.bAt[v] && canStep(u, v)) return true;
  }
  return false;
}

/**
 * Would building u keep a side where a road is or could go if tile t were built on? (Only asked
 * when it has one now.)
 */
function keepsRoadSide(u, t) {
  const ui = u % S.W, uj = (u / S.W) | 0, b = getE(S.bAt[u]);
  if (!b) return true;
  let had = false;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(ui + di, uj + dj)) continue;
    const v = tIdx(ui + di, uj + dj);
    if (S.bAt[v] || !canStep(u, v) || !(S.road[v] || canRoad(b.owner, ui + di, uj + dj))) continue;
    if (v !== t) return true;
    had = true;
  }
  return !had;
}

function siteCount(owner) {
  let n = 0;
  for (const b of S.buildings) if (!b.dead && b.owner === owner && (b.built ? b.sw != null : !BDEFS[b.type].prepaid && !BDEFS[b.type].ramp && !BDEFS[b.type].earthwork)) n++; // (b.sw: half a swap, startSwap) Ramps are part of a path, like roads
  return n;
}

/**
 * How many more of the sites MAX_SITES leaves alone (Walls, Gates, Ramps, Viaducts, Earthworks) colony `owner` may have
 * waiting to be built: MAX_OPEN at once, in a multiplayer game and for a person's colony. Every page works on everyone's
 * sites at every step, and a page that asked for the whole map as Earthworks made the game five times as slow for good.
 */
function sitesLeft(owner) {
  if (typeof MP === 'undefined' || !MP.on || S.players[owner].ai) return Infinity;
  let n = MAX_OPEN;
  for (const b of S.buildings) if (!b.dead && b.owner === owner && !b.built && (BDEFS[b.type].prepaid || BDEFS[b.type].ramp || BDEFS[b.type].earthwork || BDEFS[b.type].deck)) n--;
  return Math.max(0, n);
}
const OPEN_WHY = `${MAX_OPEN} Walls, Gates, Ramps, Viaducts and Earthworks are waiting to be built, the most at once in multiplayer.`;

/** What `owner` has on hand to spend of each good (storage and finished goods not already promised). */
function spendable(owner) {
  const have = {};
  for (const b of S.buildings) {
    if (b.dead || b.owner !== owner) continue;
    for (const g in b.stock) { const n = supplyOf(b, g); if (n > 0) have[g] = (have[g] || 0) + n; }
  }
  return have;
}

/** Could `owner` pay `cost` right now, from storage? */
function canPay(owner, cost) {
  const have = spendable(owner);
  for (const g in cost) if ((have[g] || 0) < cost[g]) return false;
  return true;
}

/** The names of the goods in `cost` that `owner` doesn't have enough of, e.g. 'Cement or Alloy'. */
function missingGoods(owner, cost) {
  const have = spendable(owner);
  return Object.keys(cost).filter((g) => (have[g] || 0) < cost[g]).map((g) => GOOD[g].name).join(' or ') || 'materials';
}

function placeSite(owner, type, i, j, cost, fromStore, axis) {
  const chk = canPlace(owner, type, i, j, false, axis);
  if (!chk.ok) return chk;
  const def = BDEFS[type];
  if (def.prepaid || def.ramp ? !sitesLeft(owner) : siteCount(owner) >= MAX_SITES) return { ok: false, reason: def.prepaid || def.ramp ? OPEN_WHY : `Maximum of ${MAX_SITES} construction sites reached.` };
  // An Outpost on a road takes the road's place (its Cement comes back); the road runs through it. A Gate
  // holds the road it stands on (b.road): the road is laid again when the Gate goes (destroyBuilding), so its
  // Cement stays in it. A road only planned there is called off: there was no road, so none comes back.
  const t = tIdx(i, j);
  const held = def.gate && S.road[t] > 0 && roadOwnedBy(owner, t);
  if (S.plan[t]) cancelPlan(t);
  if (S.road[t]) removeRoad(owner, i, j, held);
  if (def.long) { const [i2, j2] = longTile(i, j, axis), t2 = tIdx(i2, j2); if (S.plan[t2]) cancelPlan(t2); if (S.road[t2]) removeRoad(owner, i2, j2, false); markDirty(i2, j2); }
  if (def.foot) for (const [a, c] of footTiles(type, i, j)) { if (S.plan[tIdx(a, c)]) cancelPlan(tIdx(a, c)); markDirty(a, c); } // (another colony's plan under it: PLAN_X)
  const b = addBuilding(owner, type, i, j, false);
  if (def.long) setLongAxis(b, axis);
  if (def.lift) b.lfDir = liftDirOf(axis); // (the Orbital Lift: its fall line, set as it was placed)
  if (held) b.road = true;
  if (chk.rwy) { b.rwy = chk.rwy; _rwy.S = null; } // an Airfield's runway is kept clear from now on (see runwayMap)
  // Walls, Gates, Viaducts (and Ramps a rail line needs) are paid straight from storage: the
  // computer pays now; your plans queue and are paid for as the goods come in (settlePlans).
  if (cost) b.cost = cost;
  if (fromStore || (type === 'outpost' && S.terr && S.terr.post && ttyPost(owner, t))) b.fromStore = true; // (by a held mast: no road needed, js/territories.js)
  // A site in the land of a place supplied by air (a Drop Outpost, or an Outpost you set to it) that no road or
  // ferry line from home reaches is supplied by air too.
  if (!storeFunded(b) && S.buildings.some((d) => !d.dead && d.owner === owner && d.airSupply && BDEFS[d.type].terr && dist2(d.x, d.y, i, j) <= sq(BDEFS[d.type].terr + 1) && !onHomeGroup(d))) b.airSupply = true;
  if (storeFunded(b)) {
    if (S.players[owner].ai) { if (!payInto(b)) queuePlan('b', b.id, owner); }
    else { queuePlan('b', b.id, owner); settlePlans(); } // what storage has goes in now (after older plans)
  }
  markDirty(i, j);
  return { ok: true, building: b };
}

/**
 * Roads can go on open ground you hold or no-one does (where your bots can reach), and through resources (clearing them, at
 * ROAD_CLEAR times the cost), oil seeps included so a pump is never walled in; not through a node
 * a bot is working. Over water or rock a road is a bridge or tunnel; a bridge can also be pushed
 * out over the water beyond your border, a tile at a time from your land or the end of a bridge
 * (so a channel the enemy's border covers can still be crossed).
 */
function pylonAt(t) { return !!(S.bAt[t] && getE(S.bAt[t])?.type === 'magpylon'); }

/** Does rival p leave tile t alone for now: a foe's Grader cleared a road there or close by (roadKeepOff in js/sim.js), off its own land? */
function roadKept(p, t) {
  const K = p >= 0 && S.players[p] && S.players[p].roadKeep;
  if (!K || !K.length || S.owner[t] === p) return false;
  const i = t % S.W, j = (t / S.W) | 0;
  return K.some((k) => k.until > S.time && Math.abs(k.t % S.W - i) <= ROAD_KEEP.near && Math.abs(((k.t / S.W) | 0) - j) <= ROAD_KEEP.near);
}

function canRoad(owner, i, j, extra) {
  if (!inMap(i, j)) return false;
  const t = tIdx(i, j);
  if (roadKept(owner, t)) return false;
  if (S.owner[t] >= 0 && S.owner[t] !== owner && !bridgeable(t)) return false; // (another's ground: only a bridge goes there. Asked first: on a big map late in a game that is most of what a road search asks about)
  if ((S.bAt[t] && !pylonAt(t)) || S.resRes[t] || scorched(t) || runwayAt(t) || postAt(t) || (S.tidal && S.tidal[t] && !riverOpen(t)) || liftWreckAt(t)) return false; // (The Hard Crossing: a bridge over the river's open water, never a road on its ice)
  if (voidTile(t)) return false; // (the void of The Ring: no road, bridge or tunnel)
  if (deepSea(t)) return false; // (Long Haul: Seas: no bridge over the deep sea)
  if (S.space && spaceModAt(t)) return false; // (a derelict module: space)
  if (S.grave && graveCoreAt(t)) return false; // (the Arbiter's relay: The Graveyard)
  if (S.forest && woodKeepWhy(t)) return false; // (The Giant Forest: no road through a tree or a fallen trunk)
  if (S.geode && gemKeepWhy(t)) return false; // (The Geode: nor where a crystal stands or grows back)
  if (S.cald && caldKeepWhy(t, true)) return false; // (Emerald Caldera: no tunnel through the mountain)
  if (S.salt && saltKeepWhy(t)) return false; // (The Salt Mirror: nor over deep brine or a hole)
  if (S.ocean && (seaKeepWhy(t) || (seaDome(t) && foes(seaDome(t).owner, owner)))) return false; // (a natural bridge has its road; none through a hot vent, hiding kelp or a rival's dome)
  if (orbTile(t)) return false; // (a drawbridge's strip carries its own road while it is down: orbFlip)
  if (S.cave && S.cave[t] === 2) return false; // (Hollowgate: the wall between the caves and the surface is solid, no road tunnels through it)
  if (S.uc && ucHard(t)) return false; // (nor through a pillar or the mound: js/deep.js)
  if (S.landmarks && typeof lmNoBuild === 'function' && lmNoBuild(t)) return false; // (a landmark's ground: js/landmarks.js)
  if (S.town && townRuinAt(t)) return false; // (Passenger Town's buildings: no road or tunnel through one, strip it)
  if (S.dam && typeof damAt === 'function' && damAt(t)) return false; // (The Dam: no road or tunnel through a dam)
  if (S.ewK && S.ewK[t]) return false; // (stage 4: an earthwork stands here)
  if (S.res[t] === R_TITANIUM) return false; // (too rare to pave over: TI_KEEP)
  if (S.owner[t] === owner) return true;
  // No-one's ground your bots can reach: roads can run anywhere out there (a rival's ground is theirs).
  if (S.owner[t] < 0 && !crossTile(t) && reachZone(owner, t)) return true;
  if (S.uc && ucLanding(owner, t, extra)) return true; // (the far side of a bridge in the great cavern: js/deep.js)
  // A tunnel into rock on no-one's land, from your land, your road or plan, or open ground your bots reach (the owner,
  // Dec 7 2026: road and rail tunnels follow the same rule as other road and track out there; never on a rival's land).
  if (S.owner[t] < 0 && S.terrain[t] === T_ROCK) return tunnelHead(owner, i, j, extra);
  return bridgeable(t) && bridgeHead(owner, i, j);
}

/**
 * Could a tunnel go into rock tile (i, j) on no-one's land for `owner`: does it touch `owner`'s land, open no-one's
 * ground its bots reach, a road of its own or a tunnel, a tile it has planned, or `extra(t)` (a sketch, a route's last tile)?
 */
function tunnelHead(owner, i, j, extra) {
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    if (S.owner[u] === owner || planBy(u, owner) || (S.road[u] && (S.terrain[u] === T_ROCK || wayOwner(u) === owner)) || (extra && extra(u))) return true;
    if (S.owner[u] < 0 && !crossTile(u) && !S.bAt[u] && reachZone(owner, u)) return true;
  }
  return false;
}

/** Does water tile (i, j) touch `owner`'s land, a bridge, or a bridge tile `owner` has planned (or `extra(t)`)? */
function bridgeHead(owner, i, j, extra) {
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    if (S.owner[u] === owner || planBy(u, owner) || (S.road[u] && (bridgeable(u) || wayOwner(u) === owner)) || (extra && extra(u))) return true;
  }
  return false;
}

/**
 * What a new road on tile t costs in road tiles' worth of Cement: 1, ROAD_CLEAR through resources,
 * a bridge's or tunnel's Cement over water or rock (which also take Alloy), 0 if it's already road or planned.
 */
function roadTileMul(t, owner) {
  if (S.road[t] || (owner === undefined ? S.plan[t] : planBy(t, owner))) return 0;
  const c = CROSS[S.terrain[t]];
  if (c) return (c.cost.cement * bridgeMul(t)) / PAVE[1].cost.cement;
  return roadClears(t) ? ROAD_CLEAR : 1;
}

/** Does a road laid on tile t clear a resource off it? Not an oil seep: the oil is underground, and stays there under the road (or track). */
function roadClears(t) { return !!S.res[t] && S.res[t] !== R_OIL && S.res[t] !== R_TITANIUM; } // (nor Titanium: no road goes there, canRoad)

/** Is this a naval map (Islands, Lakes): Ports and ships, and long bridges cost more? */
/** Can Ports and ships be used here: a naval map, or a map with a Reservoir's lake on it (S.rsvLake; rivals keep to navalMap)? */
function navalOk() { return navalMap() || !!(S && S.rsvLake); }

function navalMap() {
  if (!NAVAL_ON) return false;
  const sh = S && S.settings && SHAPE_PRESETS[S.settings.shape || 0];
  return !!(sh && sh.naval);
}

/** For each tile, how many tiles it is from dry land (0 on land; 8-way steps over water). Kept per game. */
let _shoreFor = null, _shoreArr = null;
function shoreDist() {
  if (_shoreFor === S && _shoreArr && _shoreArr.length === S.W * mapRows()) return _shoreArr;
  const W = S.W, H = mapRows(), N = W * H, d = new Uint8Array(N).fill(255), q = [];
  for (let t = 0; t < N; t++) if (S.terrain[t] !== T_WATER) { d[t] = 0; q.push(t); }
  for (let h = 0; h < q.length; h++) {
    const t = q[h], i = t % W, j = (t / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const x = i + di, y = j + dj;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const u = y * W + x;
      if (d[u] > d[t] + 1) { d[u] = d[t] + 1; q.push(u); }
    }
  }
  _shoreFor = S; _shoreArr = d;
  return d;
}

/** How many times the usual price a bridge over tile t costs (see BRIDGE_NEAR): 1 except far out on a naval map. */
function bridgeMul(t) {
  if (S.terrain[t] !== T_WATER || !navalMap()) return 1;
  const d = shoreDist()[t];
  return d <= BRIDGE_NEAR ? 1 : 1 + BRIDGE_STEP * (d - BRIDGE_NEAR);
}

/* ------------------------------------------------------------------ the sea (naval maps) */

/** Bodies of open water: comp[t] (-1 off the water) and each one's size in tiles. Water never changes, so kept per game. */
let _seaFor = null, _sea = null;
function seaNet() {
  if (_seaFor === S && _sea && _sea.comp.length === S.W * mapRows()) return _sea;
  const W = S.W, N = W * mapRows(), comp = new Int32Array(N).fill(-1), size = [];
  for (let t = 0; t < N; t++) {
    if (S.terrain[t] !== T_WATER || comp[t] >= 0) continue;
    const c = size.length, q = [t];
    comp[t] = c;
    for (let h = 0; h < q.length; h++) {
      const a = q[h], i = a % W;
      for (const v of [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W]) {
        if (v >= 0 && v < N && comp[v] < 0 && S.terrain[v] === T_WATER) { comp[v] = c; q.push(v); }
      }
    }
    size.push(q.length);
  }
  _seaFor = S; _sea = { comp, size };
  return _sea;
}

/** The open-water tiles right beside land tile (i, j) where a ship can tie up (water big enough to sail: SEA_MIN tiles). */
function portDocks(i, j) {
  const out = [], net = seaNet();
  for (const [di, dj] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    if (!inMap(i + di, j + dj)) continue;
    const t = tIdx(i + di, j + dj), c = net.comp[t];
    if (c >= 0 && net.size[c] >= SEA_MIN) out.push(t);
  }
  return out;
}

/** The bodies of water a Port's ships can sail on. */
function portComps(b) { const c = seaNet().comp; return [...new Set(portDocks(b.x, b.y).map((t) => c[t]))]; }

/** Can ships sail between Ports a and b (on the same water)? */
function seaLinked(a, b) { const cb = portComps(b); return portComps(a).some((c) => cb.includes(c)); }

/**
 * Ferry lines: a Port with a ferry line (b.ferryTo, set on both ends) and a Ferry of its owner serving
 * it carries its owner's bots across to the other end, as a link in their routes (like a Ropeway).
 * Map of port id -> the far port's tile, worked out once a tick.
 */
let _ferryTick = -1, _ferryFor = null, _ferryMap = null;
const _noFerries = new Map(); // (a planet with no sea has no Ports and no ferry lines: nothing to work out)
function ferryLines() {
  if (!navalOk()) return _noFerries;
  if (_ferryFor === S && _ferryTick === S.tick && _ferryMap) return _ferryMap;
  const m = new Map(), served = new Set();
  // (A Ferry out on a landing, or sailing under your orders, isn't running its line meanwhile.)
  for (const u of S.bots) if (!u.dead && BOTS[u.type].ferry && !u.landing && !u.manual) served.add(u.home);
  for (const b of S.buildings) {
    if (b.dead || !b.built || !b.ferryTo || !BDEFS[b.type].port) continue;
    const o = getE(b.ferryTo);
    if (!o || o.dead || !o.built || o.owner !== b.owner || o.ferryTo !== b.id) continue;
    if (!served.has(b.id) && !served.has(o.id)) continue;
    m.set(b.id, o.y * S.W + o.x);
  }
  _ferryFor = S; _ferryTick = S.tick; _ferryMap = m;
  return m;
}

/** The tile of the far Port of the ferry line from the Port on tile t, or -1. */
function ferryLink(t) {
  const id = S.bAt[t];
  if (!id) return -1;
  const v = ferryLines().get(id);
  return v === undefined ? -1 : v;
}

/** The other Mooring Mast of Mast b's Airship line (b.line on both, both built, both its owner's), or null. */
function mastPartner(b) {
  if (!b || b.dead || !b.built || !b.line || !BDEFS[b.type].mast) return null;
  const o = getE(b.line);
  return o && !o.dead && o.built && o.owner === b.owner && o.line === b.id && BDEFS[o.type].mast ? o : null;
}

/**
 * Airship lines: two Mooring Masts linked (see mastPartner) with an Airship of their owner serving the line (its home
 * is either Mast) carry their owner's Workers and Warbots across, as a link in their routes (like a ferry line). Map of
 * mast id -> the far Mast's tile, worked out once a tick (airChanged: at once).
 */
let _airTick = -1, _airFor = null, _airMap = null;
function airLines() {
  if (_airFor === S && _airTick === S.tick && _airMap) return _airMap;
  const m = new Map();
  if (S.buildings && S.bots && S.buildings.some((b) => b.line && !b.dead)) {
    const served = new Set();
    for (const u of S.bots) if (!u.dead && u.home && BOTS[u.type].airship) served.add(u.home);
    for (const b of S.buildings) {
      const o = b.line ? mastPartner(b) : null;
      if (o && (served.has(b.id) || served.has(o.id))) m.set(b.id, o.y * S.W + o.x);
    }
  }
  _airFor = S; _airTick = S.tick; _airMap = m;
  return m;
}

/** The tile of the far Mast of the Airship line from the Mast on tile t, or -1. */
function airLink(t) {
  const id = S.bAt[t];
  if (!id) return -1;
  const v = airLines().get(id);
  return v === undefined ? -1 : v;
}

/** An Airship line or an Airship came or went: routes and reachable areas change. */
function airChanged() { _airTick = -1; computeZones(); }

/** In a Contingency battle, what colony p's callsign and sealed orders do to `k` (contEffect, js/contingency-battle.js): a factor, 1 anywhere else. */
function contFx(k, p, x) { return S.contingency && typeof contEffect === 'function' ? contEffect(k, p, x) : 1; }

/** What a bridge, tunnel or sky-bridge tile on t costs colony `owner` (null if t is open ground). */
function crossCost(t, owner) {
  const c = CROSS[S.terrain[t]];
  if (!c) return null;
  const m = bridgeMul(t) * contFx('cross', owner);
  if (m === 1) return c.cost;
  const out = {};
  for (const g in c.cost) out[g] = Math.round(c.cost[g] * m * 100) / 100;
  return out;
}

/** Everything a new road tile on t costs colony `owner`: road Cement, or a bridge's or tunnel's Cement and Alloy. */
function roadTileCost(t, owner) {
  const c = CROSS[S.terrain[t]];
  if (c) return crossCost(t, owner);
  const mul = (roadClears(t) ? ROAD_CLEAR : 1) * contFx('road', owner), out = {};
  for (const g in PAVE[1].cost) out[g] = PAVE[1].cost[g] * mul;
  return out;
}

/* Planned roads: S.plan[t] is owner + 1 on tiles waiting for workers to pave them. */

function setPlan(t, owner) {
  const v = owner < 0 ? 0 : owner + 1;
  if (S.plan[t] === v) return;
  S.plan[t] = v;
  if (!v && S.owe) S.owe[t] = 0;
  if (v) clearDecor(t);
  S.planVer = (S.planVer || 0) + 1;
}

/*
 * Plans never block another colony (the owner's rule, Nov 28 2026): two colonies may plan road, track or pipe on the same
 * tile, and only what is actually built (or a building site, which is a real building) stands in anyone's way. S.plan[t]
 * (S.railPlan, S.pipePlan) holds the first colony to plan the tile, owner + 1, so "anything planned here?" is still
 * S.plan[t]; S.owe[t] and S.xdir[t] are that first plan's. The others are bits (1 << owner) in a sparse layer of their
 * own, made the first time two plans meet: S.planX (and S.oweX, which of those road plans still wait for their goods),
 * S.railPlanX, S.pipePlanX. When the first plan goes, the next colony's moves up into S.plan. Whoever builds the tile
 * first has it (a Worker paves it, track or pipe is paid for and laid, a building goes up there): every other colony's
 * plan there is called off then, a road tile's refunded as any called-off plan is (cancelPlan).
 */
const PLAN_X = { plan: 'planX', railPlan: 'railPlanX', pipePlan: 'pipePlanX' };
/** Has colony p planned road (k 'plan'), track ('railPlan') or pipe ('pipePlan') on tile t? */
function wayPlanBy(k, t, p) { return p >= 0 && !!S[k] && (S[k][t] === p + 1 || !!(S[PLAN_X[k]] && (S[PLAN_X[k]][t] >> p) & 1)); }
/** Has colony p planned road on tile t (first or not)? */
function planBy(t, p) { return wayPlanBy('plan', t, p); }
/** The colonies with a plan of kind k on tile t: the first one, then the others by number. */
function wayPlanners(k, t) {
  const out = [], X = S[PLAN_X[k]];
  if (S[k] && S[k][t]) out.push(S[k][t] - 1);
  if (X && X[t]) for (let p = 0; p < 8; p++) if ((X[t] >> p) & 1) out.push(p);
  return out;
}
function _setWayPlan(k, t, v) { if (k === 'plan') setPlan(t, v - 1); else if (k === 'railPlan') setRailPlan(t, v); else S.pipePlan[t] = v; }
/** Colony p plans k on tile t too (first, or beside another colony's plan). Road: `owe` 1 while it waits for its goods. */
function addWayPlan(k, t, p, owe) {
  if (wayPlanBy(k, t, p)) return;
  if (!S[k][t]) { _setWayPlan(k, t, p + 1); if (k === 'plan') setOwe(t, owe ? 1 : 0); return; }
  const xk = PLAN_X[k];
  if (!S[xk]) S[xk] = new Uint8Array(S.W * mapRows());
  S[xk][t] |= 1 << p;
  if (k === 'plan') {
    if (owe) { if (!S.oweX) S.oweX = new Uint8Array(S.W * mapRows()); S.oweX[t] |= 1 << p; }
    S.planVer = (S.planVer || 0) + 1;
  }
}
/** Drop colony p's plan of kind k on tile t (nothing refunded here: see cancelPlan). The next colony's moves up if it was first. */
function dropWayPlan(k, t, p) {
  const xk = PLAN_X[k], X = S[xk], bit = 1 << p;
  if (S[k][t] === p + 1) {
    const rest = X ? X[t] : 0;
    if (k === 'plan' && S.xdir) S.xdir[t] = 0; // (a planned Express lane was the first plan's)
    if (!rest) { _setWayPlan(k, t, 0); return; }
    let q = 0;
    while (!((rest >> q) & 1)) q++;
    X[t] &= ~(1 << q);
    _setWayPlan(k, t, q + 1);
    if (k === 'plan') { const ow = S.oweX ? (S.oweX[t] >> q) & 1 : 0; if (S.oweX) S.oweX[t] &= ~(1 << q); setOwe(t, ow); }
    return;
  }
  if (!X || !(X[t] & bit)) return;
  X[t] &= ~bit;
  if (k === 'plan') { if (S.oweX) S.oweX[t] &= ~bit; S.planVer = (S.planVer || 0) + 1; }
}
/** Every plan of kind k on tile t dropped at once (nothing refunded: the ground itself is gone, say). */
function dropWayPlans(k, t) {
  if (S[k]) { if (k === 'plan') { setPlan(t, -1); if (S.xdir) S.xdir[t] = 0; } else _setWayPlan(k, t, 0); }
  const X = S[PLAN_X[k]];
  if (X && X[t]) { X[t] = 0; if (k === 'plan') { if (S.oweX) S.oweX[t] = 0; S.planVer = (S.planVer || 0) + 1; } }
}
/** Is colony p's planned road on tile t still waiting for its goods? */
function planOwed(t, p) { return S.plan[t] === p + 1 ? !!(S.owe && S.owe[t]) : !!(S.oweX && (S.oweX[t] >> p) & 1); }
/** Colony p's planned road tile t is paid for (0) or waits for its goods (1). */
function setPlanOwe(t, p, v) {
  if (S.plan[t] === p + 1) { setOwe(t, v); return; }
  if (!S.planX || !((S.planX[t] >> p) & 1)) return;
  if (!S.oweX) S.oweX = new Uint8Array(S.W * mapRows());
  const was = (S.oweX[t] >> p) & 1;
  if (was === (v ? 1 : 0)) return;
  if (v) S.oweX[t] |= 1 << p; else S.oweX[t] &= ~(1 << p);
  S.planVer = (S.planVer || 0) + 1;
}

const _plans = { ver: -1, of: null, lists: [[], []], all: [[], []] };
function _planLists() {
  if (_plans.of !== S || _plans.ver !== S.planVer) {
    _plans.lists = S.players.map(() => []); _plans.all = S.players.map(() => []);
    const X = S.planX;
    for (let t = 0; t < S.W * mapRows(); t++) {
      if (!S.plan[t]) continue;
      _plans.all[S.plan[t] - 1].push(t); if (!(S.owe && S.owe[t])) _plans.lists[S.plan[t] - 1].push(t);
      if (X && X[t]) for (let p = 0; p < _plans.all.length; p++) if ((X[t] >> p) & 1) { _plans.all[p].push(t); if (!(S.oweX && (S.oweX[t] >> p) & 1)) _plans.lists[p].push(t); }
    }
    _plans.of = S; _plans.ver = S.planVer;
  }
}
/** The road tiles `owner` has planned and paid for, ready for workers to pave (cached until a plan changes). */
function planList(owner) { _planLists(); return _plans.lists[owner]; }
/** Every road tile `owner` has planned, paid for or still waiting for its goods. */
function planAll(owner) { _planLists(); return _plans.all[owner]; }

/**
 * Is the road (or track) on tile t `owner`'s to change: its own, anything on land it holds (a rival's
 * road left behind there is de facto ours), or a bridge it has pushed out past the border (unclaimed
 * water joined to its land or bridges)? A rival's roads on anyone else's ground aren't.
 */
function roadOwnedBy(owner, t) {
  if (S.road[t] || S.rail[t]) return wayOwner(t) === owner || S.owner[t] === owner;
  return S.owner[t] === owner || (S.owner[t] < 0 && crossTile(t) && bridgeHead(owner, t % S.W, (t / S.W) | 0));
}

/**
 * Can `owner` take the road on tile t by marking it for asphalt (or an Express lane), so it becomes theirs: another
 * colony's road on land `owner` holds, or an enemy's out on no-one's land. A rival's road only holds you back while
 * the rival holds the ground under it (the owner, Nov 29 2026: roads left in no-man's land between your patches after
 * you took the Outposts round them stayed the rival's, so you couldn't pave them). Not under a building, not a town's
 * road (it has no owner) and not the Murmur's. Read off the land as it stands, so taking or losing an Outpost changes
 * it at once; only a mark moves the road over (claimRoad).
 */
function roadClaimable(owner, t) {
  if (!S.road[t] || S.bAt[t]) return false;
  const o = wayOwner(t), l = S.owner[t];
  if (o < 0 || o === owner || isWild(o)) return false;
  return l === owner || (l < 0 && foes(o, owner));
}

/** The road on tile t is `owner`'s now, with the light or overpass on it; another colony's asphalt mark there goes. */
function claimRoad(owner, t) {
  S.wown[t] = owner;
  S.paveMark[t] = 0;
  if (S.lights && S.lights[t]) S.lights[t].owner = owner;
  if (S.over && S.over[t]) S.over[t].owner = owner;
  S.roadVer = (S.roadVer || 0) + 1;
  markDirty(t % S.W, (t / S.W) | 0);
}

/** Mark planned road tile t as waiting for its goods (1) or paid for (0). */
function setOwe(t, v) {
  if ((S.owe[t] || 0) === v) return;
  S.owe[t] = v;
  S.planVer = (S.planVer || 0) + 1;
}

/** Planned track waiting to go down on tile t: its owner + 1, or 0. */
function setRailPlan(t, v) { S.railPlan[t] = v; }

/** Pipe on tile t: its owner + 1, or 0 (none). */
function setPipe(t, v) {
  if ((S.pipe[t] || 0) === v) return;
  S.pipe[t] = v;
  S.pipeVer = (S.pipeVer || 0) + 1;
}

/** Why `owner` can't run pipe over tile t ('' if it can): its own ground, open or carrying a road or track. */
function pipeBlocked(owner, t) {
  if (t < 0 || t >= S.W * mapRows()) return 'That\'s off the map.';
  if (S.forest) { const why = woodKeepWhy(t); if (why) return why; }
  if (S.geode) { const why = gemKeepWhy(t); if (why) return why; }
  if (S.salt) { const why = saltKeepWhy(t); if (why) return why; }
  if (S.cald) { const why = caldKeepWhy(t, true); if (why) return why; }
  if (S.ocean) { const why = seaKeepWhy(t) || (seaDome(t) && foes(seaDome(t).owner, owner) ? 'That is under a rival\'s dome.' : ''); if (why) return why; }
  if (S.owner[t] >= 0 && S.owner[t] !== owner) return 'A rival holds that ground. Pipe can only run on your land or on land no one holds.';
  if (S.owner[t] < 0 && (crossTile(t) || !reachZone(owner, t))) return crossTile(t) ? 'Pipe can\'t cross open water or a chasm outside your border.' : 'Your bots can\'t reach there yet.';
  if (scorched(t)) return 'The ground there is still scorched.';
  if (S.tidal && S.tidal[t] && !riverOpen(t)) return flatWhy();
  if (postAt(t)) return 'A Trade Post stands here.';
  if (S.terr && ttyMastAt(t)) return 'A relay mast stands here.';
  if (S.pipe[t] && S.pipe[t] !== owner + 1) return 'Someone else\'s pipe runs here.';
  return '';
}

/**
 * Who owns the road or track on tile t (S.wown: roads and track have an owner of their own, so they can run
 * out past a border), -1 for none.
 */
function wayOwner(t) {
  if (!(S.road[t] || (S.rail && S.rail[t]))) return -1;
  const o = S.wown ? S.wown[t] : -1;
  return o >= 0 ? o : S.owner[t]; // (one with no owner recorded is whoever's land it's on)
}

/** Lay (on) or take up the road on tile (i, j); a new road is `owner`'s (by default whoever holds the tile). */
function setRoad(i, j, on, owner) {
  const t = tIdx(i, j);
  if (!!S.road[t] === !!on) return;
  S.road[t] = on ? 1 : 0;
  if (on) S.wown[t] = owner ?? (S.wown[t] >= 0 && S.rail[t] ? S.wown[t] : S.owner[t]);
  else if (!S.rail[t]) S.wown[t] = -1;
  S.pave[t] = on ? 1 : 0;
  if (S.wear) S.wear[t] = 0;
  if (on) clearDecor(t);
  if (!on && S.paveMark) S.paveMark[t] = 0;
  if (!on && S.xdir) S.xdir[t] = 0;
  S.roadVer = (S.roadVer || 0) + 1;
  markDirty(i, j);
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + di, j + dj)) markDirty(i + di, j + dj);
  dirtySpan(t);
}

/** Set an existing road tile's surface: 1 road, 2 asphalt (fresh), 3 an Express lane (fresh). */
function setPave(i, j, tier) {
  const t = tIdx(i, j);
  if (!S.road[t] || S.pave[t] === tier) return;
  S.pave[t] = tier;
  if (S.wear) S.wear[t] = 0;
  S.topPaveCache = 0;
  markDirty(i, j);
}

/**
 * Is the step from road tile t to its neighbour u only a move across into a parallel one-way lane (both tiles one-way
 * along the same axis, the step across it: an Express lane's two carriageways side by side)? Not a junction then, so it
 * doesn't slow the traffic on it (the owner, Nov 21 2026: every tile of a two-way Express lane counted as a junction).
 */
function sideLane(t, u) {
  const a = S.road[t], b = S.road[u];
  if (a < 2 || b < 2) return false;
  const vert = (v) => v === 3 || v === 5, across = Math.abs(u - t) === 1; // (a step east or west)
  return across ? vert(a) && vert(b) : !vert(a) && !vert(b);
}

/** The best path surface anywhere on the map (route planning needs it for an exact estimate). */
function topPave() {
  if (S.topPaveCache) return S.topPaveCache;
  let top = 1;
  for (let t = 0; t < S.W * mapRows() && top < 3; t++) if (S.road[t] && S.pave[t] > top) top = S.pave[t];
  if (DANGER.on) S.topPaveCache = top; // (kept by the game alone, not when the screen asks: see dangerMap)
  return top;
}

/** Make an existing path tile two-way (1) or one-way (2 east, 3 south, 4 west, 5 north). */
function setRoadDir(i, j, v) {
  const t = tIdx(i, j);
  if (!S.road[t] || S.road[t] === v) return;
  if (v < 2 && S.pave[t] === 3) return; // an Express lane is always one-way
  S.road[t] = v;
  roadTurned();
  markDirty(i, j);
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + di, j + dj)) markDirty(i + di, j + dj);
}

function markDirty(i, j) { S.dirtyTiles.push(tIdx(i, j)); }

/** A bridge is drawn as one level span (see deckLevel), so a change at either end repaints all of it. */
function dirtySpan(t) {
  const W = S.W, N = W * mapRows(), seen = new Set(), q = [];
  const add = (u) => { if (u >= 0 && u < N && !seen.has(u) && bridgeable(u) && (S.road[u] || (S.rail && S.rail[u]))) { seen.add(u); q.push(u); } };
  const around = (a) => { const i = a % W; add(a); if (i > 0) add(a - 1); if (i < W - 1) add(a + 1); add(a - W); add(a + W); };
  around(t);
  for (let h = 0; h < q.length && h < 400; h++) { const a = q[h]; markDirty(a % W, (a / W) | 0); around(a); }
}

/** How a Roadworks chooses roads: 'marked' (the roads marked in Paths) or 'all' joined to it. */
function paveMode(b) { return b.pmode || (S.players[b.owner].ai ? 'all' : 'marked'); }

/** The surface tile t is marked for: 3 an Express lane (paveMark 2), else 2 asphalt. */
function paveWant(t) { return S.paveMark[t] === 2 ? 3 : 2; }

/** Does this tile want a Paver: a road not yet at the surface it's marked for, or one worn enough to resurface? */
function needsPaving(t) { return S.road[t] && (S.pave[t] < paveWant(t) || S.wear[t] >= REPAVE_AT); }

/** Is road tile t an Express lane (surface tier 3)? */
function isExpress(t) { return S.road[t] > 0 && S.pave[t] === 3; }

/**
 * The side (0 N, 1 E, 2 S, 3 W) of Express lane t where its partner lane runs the other way beside it (the median
 * goes between them), or -1 for a lane on its own. Only the sides across the lane's own direction count.
 */
function laneMate(t) {
  const r = S.road[t], i = t % S.W, j = (t / S.W) | 0;
  if (!(r >= 2)) return -1;
  const ew = r === 2 || r === 4, back = r === 2 ? 4 : r === 4 ? 2 : r === 3 ? 5 : 3;
  for (const [k, di, dj] of ew ? [[0, 0, -1], [2, 0, 1]] : [[1, 1, 0], [3, -1, 0]]) {
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    if (isExpress(u) && S.road[u] === back) return k;
  }
  return -1;
}

/**
 * The service path: every Express tile carries a narrow walkway along its outer edge (its shoulder). A bot barred from
 * the lane itself (laneSpeed 0: Workers, Haulers, Agribots, Crawlers) travels along a lane tile on it, either way, at
 * Asphalt speed, out of the trucks' way: it doesn't count in the lane's traffic (countTraffic), queue behind trucks or
 * slow them, and nothing queues behind it (the owner, Dec 21 2026: no ordinary road needed beside a lane any more).
 */
function onShoulder(bt, t) { return S.pave[t] === 3 && S.road[t] >= 2 && !laneSpeed(bt); }
/** The side (0 N, 1 E, 2 S, 3 W) of lane t its service path runs along: away from its partner lane, or a lone lane's right (kerb) side. */
function laneShoulder(t) { const m = laneMate(t); return m >= 0 ? (m + 2) % 4 : S.road[t] % 4; }

/** Speed multiplier for bot kind `bt` on an Express lane with this much wear: its own lane speed (Asphalt's for a bot on its service path or only crossing it), worn like asphalt. */
function expressSpeed(bt, w) { return (laneSpeed(bt) || PAVE[2].speed) * asphaltSpeed(w) / PAVE[2].speed; }

/** Speed multiplier for a bot on asphalt with this much wear. */
function asphaltSpeed(w) {
  return w <= WEAR_SLOW ? PAVE[2].speed : PAVE[2].speed - (PAVE[2].speed - WEAR_WORN_SPEED) * (w - WEAR_SLOW) / (WEAR_MAX - WEAR_SLOW);
}

/** Wear asphalt (or an Express lane) as a bot drives onto it. Worn right through, asphalt drops back to plain road, a lane to asphalt. */
function wearRoad(t, u) {
  if (S.pave[t] < 2 || !S.wear) return;
  const before = S.wear[t], w = Math.min(WEAR_MAX, before + (REFIT_OF[u.type] === 'truck' ? Math.round((BOTS[u.type].train ? WEAR_TRAIN : WEAR_TRUCK) * refitVal(u.owner, 'truck', 'wear') / WEAR_TRUCK) : BOTS[u.type].train ? WEAR_TRAIN : BOTS[u.type].truck ? WEAR_TRUCK : WEAR_BOT)); // (trucks and Road Trains refitted wear roads a third less: REFITS)
  S.wear[t] = w;
  const i = t % S.W, j = (t / S.W) | 0;
  if (w >= WEAR_MAX) {
    const lane = S.pave[t] === 3;
    setPave(i, j, lane ? 2 : 1);
    const P = S.players[wayOwner(t)];
    if (P && !P.ai && isMe(wayOwner(t)) && !S.paveMark[t] && S.time - (P.wornMsgAt || -1e9) > 240) {
      P.wornMsgAt = S.time;
      postMsg(ME, lane ? 'A busy Express lane has worn down to asphalt, so trucks on it are slower. Mark it in Paths (Express) and a Roadworks will keep it surfaced.'
        : 'Busy asphalt has worn back to plain road. Mark roads in Paths (Pave) and a Roadworks will keep them surfaced.', i, j, 'warn');
    }
  } else if ((before / 250 | 0) !== (w / 250 | 0)) markDirty(i, j); // shows its cracks
}

/** How many of this player's road tiles are marked for asphalt. */
function roadsMarked(owner) {
  let n = 0;
  for (let t = 0; t < S.W * mapRows(); t++) if (S.paveMark[t] && S.road[t] && wayOwner(t) === owner) n++;
  return n;
}

/**
 * Mark (or unmark) a road for asphalt (tier 2, the default) or an Express lane (tier 3): a Roadworks paves and
 * maintains marked roads. Marking for asphalt leaves an Express mark as it is. Marking another colony's road that
 * `owner` may take (roadClaimable) makes it `owner`'s first.
 */
function setPaveMark(owner, i, j, on, tier) {
  const t = tIdx(i, j), v = !on ? 0 : tier === 3 ? 2 : 1;
  if (!S.road[t] || (wayOwner(t) !== owner && !(on && roadClaimable(owner, t)))) return false;
  if (wayOwner(t) !== owner) claimRoad(owner, t); // (a rival's road outside its land: marking it makes it ours)
  if (S.paveMark[t] === v || (v === 1 && S.paveMark[t] === 2)) return false;
  S.paveMark[t] = v;
  markDirty(i, j);
  return true;
}

/**
 * Does `owner` have any road marked (or planned) as an Express lane? Looked up once a second, by the game; the screen gets
 * the game's last answer (its asking first used to settle it for that second on its device alone: see dangerMap). The
 * answer is kept in the game (S.xm: the second, and yes or no for each colony), so in a save too: a paused game goes to a
 * device that comes back in the middle of a second, and with a lane marked in that second it answered yes at once there,
 * and at the second's end everywhere else (Dec 24 2026).
 */
function expressMarked(owner) {
  const at = Math.ceil(S.tick / 30), xm = S.xm;
  if (!xm || (DANGER.on && xm.at !== at)) {
    const by = S.players.map(() => false);
    for (let t = 0; t < S.W * mapRows(); t++) {
      if (S.paveMark[t] === 2 && S.road[t]) { const o = wayOwner(t); if (o >= 0) by[o] = true; }
      else if (S.xdir && S.xdir[t] && S.plan[t]) by[S.plan[t] - 1] = true;
    }
    if (DANGER.on) S.xm = { at, by }; // (else the game has yet to ask)
    return !!by[owner];
  }
  return !!xm.by[owner];
}

/* ------------------------------------------------------------------ road network */

/*
 * Road tiles joined along roads (respecting cliffs and ramps) form networks. Haulers can only
 * carry goods between buildings that touch the same network. A junction is a road tile with
 * roads on three or four sides (junc holds how many: 3, or 4 for a crossing). Labels are rebuilt
 * lazily whenever S.roadVer changes.
 *
 * roadNet(who) is player who's own view: an Outpost, Keep, Gate or Ropeway station joins roads only
 * for its owner (as findPath lets only its owner's bots through), so a road running through one the
 * enemy holds is cut for us, and nothing counts as linked that a hauler couldn't drive. Each player's
 * networks are numbered apart from the others' (from (who + 1) * RN_SPAN), so ferry lines joining
 * them (netGroups) never mix two players' networks up. roadNet() is everyone's at once: for drawing
 * roads and junctions.
 *
 * An overpass carries two roads that cross without meeting (nobody turns there: see findPath). Its
 * east-west road is the tile's own label (comp); its north-south road has a label of its own (compV,
 * by the overpass's place in ovk), so two roads that only meet at an overpass are two networks. Ask
 * tileNets for the networks a tile is on, laneComp for the one a bot drives onto from a neighbour.
 *
 * Turning a road one-way doesn't raise S.roadVer (robots don't look their routes over for it), but a junction depends on
 * it (sideLane), so the nets are worked out again then too (roadTurned): until Dec 24 2026 the game kept the junctions as
 * they had been till the next road was laid, while a device that had just loaded the game had them as they were now, and
 * the two parted. And the screen, asking between steps, never works out the game's (see dangerMap): it reads the game's
 * while that is right for the roads as they are, and else works out its own (_rnScr).
 */
const rnNew = () => ({ ver: -1, of: null, comp: null, compT: null, junc: null, bnet: new Map(), bnetT: new Map() });
const _rn = rnNew();
const _rnBy = [], _rnScr = [];
/** Is road net rn right for the roads as they are? */
function rnFits(rn, N) { return rn.of === S && rn.ver === (S.roadVer || 0) && !!rn.comp && rn.comp.length === N; }
/** A road was turned one-way, or back: the nets kept are worked out again (setRoadDir). */
function roadTurned() { for (const rn of [_rn, ..._rnBy, ..._rnScr]) if (rn) rn.ver = -1; }
const RN_SPAN = 1 << 20;

/**
 * Does tile t carry player who's bots along a road: a road with nothing built on it, or a building of theirs the road
 * runs through? (As findPath has it: a building they can't pass blocks the way, whatever lies under it.)
 */
function roadLikeFor(t, who) { if (S.ocean && who != null && who >= 0 && seaFoes(who, t)) return false; return S.bAt[t] > 0 ? passTile(t, who) : S.road[t] > 0 && !tideShut(t) && !(S.fs && S.fs.on && fsAt(t)); } // (and by the water in Flood season: FLOOD)

/** Is there an overpass anywhere on the map? (Most games have none: the searches skip asking about each tile.) */
function anyOverpass() { if (S.over) for (const k in S.over) return true; return false; }

function roadNet(who) {
  const own = who !== undefined && who !== null && who >= 0;
  let rn = _rn;
  if (own) rn = _rnBy[who] || (_rnBy[who] = rnNew());
  const N = S.W * mapRows();
  if (rnFits(rn, N)) return rn;
  if (!DANGER.on) { const k = own ? who + 1 : 0; rn = _rnScr[k] || (_rnScr[k] = rnNew()); if (rnFits(rn, N)) return rn; }
  const rl = own ? (t) => roadLikeFor(t, who) : roadLike;
  const W = S.W;
  // Overpasses: node t is the east-west road over tile t, node N + k the north-south road under the k-th overpass.
  const ovs = [], ovk = new Map();
  if (S.over) for (const k in S.over) { const t = +k; if (t >= 0 && t < N && rl(t)) { ovk.set(t, ovs.length); ovs.push(t); } }
  const lab = new Int32Array(N + ovs.length).fill(-1), junc = new Uint8Array(N);
  // The node a road from tile a runs onto at its neighbour b: on an overpass, the road that goes straight on from a's side.
  const enter = (a, b) => { const k = ovs.length ? ovk.get(b) : undefined; return k === undefined || b - a === 1 || a - b === 1 ? b : N + k; };
  let next = 0;
  const q = [];
  const flood = (s) => {
    lab[s] = next; q.length = 0; q.push(s);
    while (q.length) {
      const x = q.pop(), a = x < N ? x : ovs[x - N], ai = a % W;
      const k = x >= N ? 2 : ovs.length && ovk.has(a) ? 1 : 0; // (on an overpass: only straight on, along its own road)
      for (const b of [k === 2 || ai === 0 ? -1 : a - 1, k === 2 || ai === W - 1 ? -1 : a + 1, k === 1 ? -1 : a - W, k === 1 ? -1 : a + W]) {
        if (b < 0 || b >= N || !rl(b) || !canStep(a, b)) continue;
        const y = enter(a, b);
        if (lab[y] < 0) { lab[y] = next; q.push(y); }
      }
    }
    next++;
  };
  for (let t = 0; t < N; t++) {
    if (!rl(t)) continue;
    let k = 0;
    const i = t % W;
    for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && rl(u) && canStep(t, u) && !sideLane(t, u)) k++;
    if (k >= 3 && S.road[t]) junc[t] = k;
    if (lab[t] < 0) flood(t);
  }
  for (let k = 0; k < ovs.length; k++) if (lab[N + k] < 0) flood(N + k);
  const comp = lab.slice(0, N), compV = lab.slice(N);
  // Ropeways join networks for the light bots that ride them (comp); trucks keep to the roads
  // (compT). Viaducts join both: anything can drive across one.
  const compT = comp.slice(), compVT = compV.slice(), parent = Array.from({ length: next }, (_, k) => k), parentT = parent.slice();
  const find = (p, k) => { while (p[k] !== k) { p[k] = p[p[k]]; k = p[k]; } return k; };
  for (const b of S.buildings) {
    if (b.dead || !b.built || (b.type !== 'ropeway' && b.type !== 'viaduct' && b.type !== 'portal')) continue;
    const t = b.y * W + b.x, o = b.type === 'ropeway' ? ropeLink(t) : b.type === 'portal' ? (tunAt(t, own ? who : undefined) && tunRoad(tunAt(t)) ? tunLink(t) : -1) : viaLink(t);
    if (o < 0 || comp[t] < 0 || comp[o] < 0) continue;
    parent[find(parent, comp[t])] = find(parent, comp[o]);
    if (b.type !== 'ropeway') parentT[find(parentT, compT[t])] = find(parentT, compT[o]); // (a Viaduct, or a tunnel with road laid through it: TUNNEL)
  }
  // (a natural opening down to a cave with road up to it at both ends: anyone's)
  if (S.ug) for (const T of S.tunnels || []) if (T.nat && !T.sh && !T.plug && comp[T.p[0]] >= 0 && comp[T.p[T.p.length - 1]] >= 0) {
    const t = T.p[0], o = T.p[T.p.length - 1];
    parent[find(parent, comp[t])] = find(parent, comp[o]);
    parentT[find(parentT, compT[t])] = find(parentT, compT[o]);
  }
  const base = own ? (who + 1) * RN_SPAN : 0;
  for (let t = 0; t < N; t++) if (comp[t] >= 0) { comp[t] = find(parent, comp[t]) + base; compT[t] = find(parentT, compT[t]) + base; }
  for (let k = 0; k < ovs.length; k++) { compV[k] = find(parent, compV[k]) + base; compVT[k] = find(parentT, compVT[k]) + base; }
  Object.assign(rn, { of: S, ver: S.roadVer || 0, comp, compT, junc, ovk, compV, compVT });
  rn.bnet.clear();
  rn.bnetT.clear();
  return rn;
}

/**
 * The road networks tile t is on, in roadNet `net` (compT's with trucks): one (-1 off the roads), or on an
 * overpass its east-west road's and its north-south road's, when they aren't joined elsewhere.
 */
function tileNets(net, t, trucks) {
  const c = (trucks ? net.compT : net.comp)[t], k = net.ovk.size ? net.ovk.get(t) : undefined;
  if (k === undefined) return [c];
  const v = (trucks ? net.compVT : net.compV)[k];
  return v === c ? [c] : [c, v];
}

/** Is tile t on any of the road networks in `nets` (an array)? (On an overpass, either of its roads.) */
function onNets(net, t, nets, trucks) {
  for (const c of tileNets(net, t, trucks)) if (c >= 0 && nets.indexOf(c) >= 0) return true;
  return false;
}

/** The road network of tile u for a bot driving onto it from neighbour a: on an overpass, that of the road going straight on. */
function laneComp(net, a, u, trucks) {
  const k = net.ovk.size ? net.ovk.get(u) : undefined;
  if (k === undefined || u - a === 1 || a - u === 1) return (trucks ? net.compT : net.comp)[u];
  return (trucks ? net.compVT : net.compV)[k];
}

/** Is road tile t a crossing: roads on all four sides (where an overpass can go)? */
function isCrossing(t) { return roadNet().junc[t] === 4; }

/**
 * Straight on from tile a onto its neighbour b, an overpass, and over (or under) it and any more beyond: the first
 * tile past them, or -1 at the map's edge. Nobody turns on an overpass (see findPath).
 */
function overHop(a, b) {
  const d = b - a, W = S.W, N = W * mapRows();
  let t = b;
  while (S.over[t]) {
    const i = t % W;
    if ((d === 1 && i === W - 1) || (d === -1 && i === 0) || t + d < 0 || t + d >= N) return -1;
    t += d;
  }
  return t;
}

/** Can a Freight Truck or Road Train drive between buildings a and b (by road, not by ropeway)? */
function truckLinked(a, b) {
  if (a === b) return true;
  const na = buildingGroups(a, true), nb = buildingGroups(b, true);
  for (const c of na) if (nb.indexOf(c) >= 0) return true;
  return false;
}

/*
 * Road networks joined by a working ferry line (see ferryLines) count as one for getting goods about: a Ferry
 * carries Haulers, Workers and trucks across. Each line is a node both its Ports touch (roads round them or
 * not), joined with the road networks round both Ports; a network's group is the lowest id among those
 * joined. Worked out once a tick, separately for trucks (their networks leave out Ropeways).
 */
const FERRY_NODE = 1 << 24; // above any road network's id
let _ngTick = -1, _ngFor = null, _ngVer = -1, _ng = null;
function netGroups() {
  if (_ngFor === S && _ngTick === S.tick && _ngVer === (S.roadVer || 0) && _ng) return _ng; // (roads renumber when they change)
  const out = { g: new Map(), gT: new Map(), port: new Map(), bg: new Map(), bgT: new Map(), find: null };
  const lines = typeof ferryLines === 'function' && S.bots ? ferryLines() : null;
  if (lines && lines.size) {
    const find = (m, c) => { let r = c; while (m.has(r) && m.get(r) !== r) r = m.get(r); return r; };
    const join = (m, a, b) => { const ra = find(m, a), rb = find(m, b); if (ra === rb) return; const lo = Math.min(ra, rb); m.set(Math.max(ra, rb), lo); if (!m.has(lo)) m.set(lo, lo); };
    for (const [id, tile] of lines) {
      const a = getE(id), b = getE(S.bAt[tile]);
      if (!a || !b) continue;
      const node = FERRY_NODE + Math.min(a.id, b.id);
      out.port.set(a.id, node);
      for (const [m, tr] of [[out.g, false], [out.gT, true]]) {
        if (!m.has(node)) m.set(node, node);
        for (const c of buildingNets(a, tr)) join(m, node, c);
      }
    }
    out.find = find;
  }
  _ngFor = S; _ngTick = S.tick; _ngVer = S.roadVer || 0; _ng = out;
  return out;
}

/** Road network c's group (networks joined by ferry lines share one, see netGroups). */
function netGroup(c, trucks) { const G = netGroups(); return G.find ? G.find(trucks ? G.gT : G.g, c) : c; }

/** The groups building b touches: its road networks' (see netGroups), and its ferry line's if it's a Port on one. */
function buildingGroups(b, trucks) {
  const G = netGroups();
  if (!G.find) return buildingNets(b, trucks);
  const cache = trucks ? G.bgT : G.bg;
  let out = b.id ? cache.get(b.id) : null;
  if (out) return out;
  const m = trucks ? G.gT : G.g;
  out = [];
  for (const c of buildingNets(b, trucks)) { const r = G.find(m, c); if (out.indexOf(r) < 0) out.push(r); }
  const node = G.port.get(b.id);
  if (node !== undefined) { const r = G.find(m, node); if (out.indexOf(r) < 0) out.push(r); }
  if (b.id) cache.set(b.id, out);
  return out;
}

/** The road networks touching building b (the road tiles right next to it), as its owner's bots can drive them (see roadNet). */
function buildingNets(b, trucks) {
  const net = roadNet(b.owner), comp = trucks ? net.compT : net.comp, cache = trucks ? net.bnetT : net.bnet;
  let nets = cache.get(b.id);
  if (nets) return nets;
  nets = [];
  const t = tIdx(b.x, b.y);
  if (comp[t] >= 0) nets.push(comp[t]); // an Outpost is part of the road through it
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(b.x + di, b.y + dj)) continue;
    const u = tIdx(b.x + di, b.y + dj), c = laneComp(net, t, u, trucks); // (an Outpost beside an overpass: the road through both)
    if (c >= 0 && canStep(t, u) && nets.indexOf(c) < 0) nets.push(c);
  }
  if (b.id) cache.set(b.id, nets);
  return nets;
}

/** Do buildings a and b share a road network, or networks a ferry line joins (can haulers carry goods between them)? */
function roadLinked(a, b) {
  if (a === b) return true;
  const na = buildingGroups(a), nb = buildingGroups(b);
  for (const c of na) if (nb.indexOf(c) >= 0) return true;
  return false;
}

function isJunction(t) { return !!roadNet().junc[t]; }

/**
 * The straight stretch of road tile t lies on (its tiles, from one end to the other, junctions and bends left out) and
 * its axis (0 east-west, 1 north-south); a junction or a bend is a stretch of its own, axis -1. Colony p's roads only.
 * (Sim side since Dec 11 2026, for colony p, so the rival's think can ask too: IDEAS.md, the rival's one-way roads.)
 */
function roadStretch(t, p) {
  const W = S.W, i = t % W, j = (t / W) | 0, rd = (x, y) => inMap(x, y) && !!S.road[tIdx(x, y)];
  const ew = rd(i - 1, j) || rd(i + 1, j), ns = rd(i, j - 1) || rd(i, j + 1);
  if (isJunction(t) || (ew && ns) || (!ew && !ns)) return { tiles: [t], axis: -1 };
  const axis = ew ? 0 : 1, dx = axis ? 0 : 1, dy = axis ? 1 : 0, tiles = [t];
  const ok = (x, y) => { if (!rd(x, y)) return false; const u = tIdx(x, y); return !isJunction(u) && wayOwner(u) === p && !(axis ? rd(x - 1, y) || rd(x + 1, y) : rd(x, y - 1) || rd(x, y + 1)); };
  for (let k = 1; k < 40 && ok(i + dx * k, j + dy * k); k++) tiles.push(tIdx(i + dx * k, j + dy * k));
  for (let k = 1; k < 40 && ok(i - dx * k, j - dy * k); k++) tiles.unshift(tIdx(i - dx * k, j - dy * k));
  return { tiles, axis };
}
/** A two-way stretch of colony p's running beside stretch st, 2 to 4 tiles off, over most of its length (a one-way pair), or null. */
function roadPairOf(st, p) {
  if (st.axis < 0 || st.tiles.length < 3) return null;
  for (const off of [2, -2, 3, -3, 4, -4]) {
    const tiles = [];
    for (const t of st.tiles) {
      const i = (t % S.W) + (st.axis ? off : 0), j = ((t / S.W) | 0) + (st.axis ? 0 : off);
      if (!inMap(i, j)) continue;
      const u = tIdx(i, j);
      if (S.road[u] === 1 && wayOwner(u) === p && !isJunction(u) && roadStretch(u, p).axis === st.axis) tiles.push(u);
    }
    if (tiles.length >= st.tiles.length * 0.8) return tiles;
  }
  return null;
}

/**
 * The road networks joined to the owner's Command Base(s). Goods only flow along roads, so a building
 * (or a Depot) is linked to storage when it touches one of these.
 */
function homeNets(owner) {
  const nets = [];
  for (const L of S.buildings) {
    if (L.dead || L.owner !== owner || L.type !== 'lander') continue;
    for (const c of buildingNets(L)) if (nets.indexOf(c) < 0) nets.push(c);
  }
  return nets;
}

/** Is building b joined by road to its owner's Command Base network? (Road only: see onHomeGroup for ferry lines too.) */
function onHomeNet(b) {
  const h = homeNets(b.owner);
  for (const c of buildingNets(b)) if (h.indexOf(c) >= 0) return true;
  return false;
}

/** Is building b joined to its owner's Command Base by road, or by road and a working ferry line (see netGroups)? */
function onHomeGroup(b) {
  const h = [];
  for (const L of S.buildings) {
    if (L.dead || L.owner !== b.owner || L.type !== 'lander') continue;
    for (const c of buildingGroups(L)) if (h.indexOf(c) < 0) h.push(c);
  }
  for (const c of buildingGroups(b)) if (h.indexOf(c) >= 0) return true;
  return false;
}

/** Tiles next to the owner's Command Base(s), and the road networks joined to them. */
function roadGoals(owner, except) {
  const stores = S.buildings.filter((s) => !s.dead && s.owner === owner && s.built && s.type === 'lander' && s !== except);
  const nets = new Set(), next = new Uint8Array(S.W * mapRows());
  for (const s of stores) {
    for (const c of buildingNets(s)) nets.add(c);
    const st = tIdx(s.x, s.y);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inMap(s.x + di, s.y + dj)) { const u = tIdx(s.x + di, s.y + dj); if (canStep(st, u)) next[u] = 1; }
    }
  }
  return { stores, nets, next };
}

/*
 * Cheapest road through the owner's land, by Dijkstra: existing road is free, open ground costs 1
 * and resources (which a road clears) ROAD_AVOID, so routes go round fields unless the detour is
 * long (an oil seep a road would only cover, but it couldn't be pumped till the road went). Starting from `seeds`, stopping at the first tile where done(t) holds (or exploring
 * everything if done is null). Returns { cost, prev, end }. A route to a goal also pays ROAD_TURN for every turn,
 * so of the routes that cost the same the straightest is laid, never a longer one (twenty turns weigh one tile):
 * bots brake for every corner, trucks most of all. The map of costs with no goal (roadReach) stays in whole tiles.
 */
const ROAD_AVOID = 10, ROAD_TURN = 0.05;
function roadWeight(t, owner) {
  if (S.road[t] || (owner === undefined ? S.plan[t] : planBy(t, owner)) || (S.bAt[t] && passTile(t))) return 0; // (another colony's plan is still to pay for: PLAN_X)
  const c = CROSS[S.terrain[t]];
  return c ? c.weight * bridgeMul(t) : S.res[t] ? ROAD_AVOID : 1;
}

/**
 * A rival's roads keep out of the circle a Murmur nest's guards bite in (Versus: GUARD_VERSUS tiles round the nest, and
 * a tile more) where there's a way round: each tile there costs ROAD_NEST_AVOID tiles more (null: no such tiles). Its
 * Haulers and Workers keep off that circle, so a road through it was never paved, or was driven by no one: on Standard
 * Large seed 31 on Active the roads to both rivals' Crystal ran past nests and neither colony grew after minute 9 (the
 * balance audit of Nov 22 2026).
 */
const ROAD_NEST_AVOID = 30;
function roadNestAvoid(owner) {
  if (!S.wildlife || S.mode === 'colony' || !S.players[owner] || !S.players[owner].ai) return null;
  let m = null;
  const R = GUARD_VERSUS + 1, W = S.W;
  for (const b of S.buildings) {
    if (b.dead || !isNestB(b)) continue;
    const cx = b.x + 0.5, cy = b.y + 0.5;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(mapRows() - 1, Math.floor(cy + R)); j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(W - 1, Math.floor(cx + R)); i++)
        if (dist2(i + 0.5, j + 0.5, cx, cy) <= R * R) (m || (m = new Uint8Array(W * mapRows())))[j * W + i] = 1;
  }
  return m;
}
/**
 * With `safe` (a rival re-planning a road its Workers couldn't lay: aiRoadDetour), each tile its Workers won't pave now
 * (paveHot: an enemy gun reaches it, enemy warbots or the Murmur bite there) costs ROAD_HOT_AVOID tiles more.
 */
const ROAD_HOT_AVOID = 40;
/** What roadSearch asks of each tile (is it road, can it be, what it costs), kept for searches that share it while nothing in the game changes. */
function roadAsk() { const N = S.W * mapRows(); return { like: new Uint8Array(N), open: new Uint8Array(N), w: new Float64Array(N).fill(-1) }; }
function roadSearch(owner, seeds, done, safe, limit = Infinity, ask = roadAsk()) {
  const W = S.W, N = S.W * mapRows();
  const nestAv = roadNestAvoid(owner), hot = safe ? (t) => paveHot(owner, t) : null;
  const cost = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-2); // (doubles, like the heap's keys: see the stale test below)
  const heap = new MinHeap();
  for (const t of seeds) { cost[t] = roadWeight(t, owner); prev[t] = -1; heap.push(t, cost[t]); }
  // (Through our own Outposts and Gates, never a rival's: its bots can't pass one, so a road through it links nothing.)
  // (Nor through a foe's portal down to a cave: anyone may walk in there, but no road of ours joins it.)
  const shut = S.ug ? (t) => S.bAt[t] > 0 && getE(S.bAt[t]).type === 'portal' && getE(S.bAt[t]).owner !== owner : () => false;
  const like0 = (t) => roadLikeFor(t, owner) && !shut(t);
  const open0 = (t) => (passTile(t, owner) && !shut(t)) || canRoad(owner, t % W, (t / W) | 0) || (!S.bAt[t] && S.road[t]);
  // (Each tile's answers are kept for the run: each is asked from every side, and canRoad's checks are many. 1 yes, 2 no.
  // `ask`: kept from one search to the next as well, see roadAsk.)
  const likeM = ask.like, openM = ask.open, wM = ask.w;
  const like = (t) => { let m = likeM[t]; if (!m) m = likeM[t] = like0(t) ? 1 : 2; return m === 1; };
  const open = (t) => { let m = openM[t]; if (!m) m = openM[t] = open0(t) ? 1 : 2; return m === 1; };
  const wt = (t) => { let w = wM[t]; if (w < 0) w = wM[t] = roadWeight(t, owner); return w; };
  const turn = done ? ROAD_TURN : 0, ov = anyOverpass(), rope = hollowOn();
  const step = (a, b) => (like(a) && like(b) ? canStep(a, b) : stepPlan(a, b));
  // The way the route came into tile t: from prev[t], or straight over the overpass(es) just behind it.
  const way = (t) => {
    const d = t - prev[t];
    if (!ov || d === 1 || d === -1 || d === W || d === -W) return d;
    const e = d > 0 ? (d < W ? 1 : W) : (d > -W ? -1 : -W);
    return S.over[t - e] ? e : d;
  };
  while (heap.size) {
    const c = heap.pri[0], t = heap.pop();
    if (c > cost[t]) continue;
    if (c > limit) break; // (roadReach with a limit: every tile that costs no more is settled; the rest read as more than it)
    if (done && done(t)) return { cost, prev, end: t };
    const i = t % W;
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (i > 0 ? t - 1 : -1) : k === 1 ? (i < W - 1 ? t + 1 : -1) : k === 2 ? t - W : t + W;
      if (n < 0 || n >= N) continue;
      // (Reached as cheaply already, whatever else this step costs: the dear questions, open and step, are not asked. That is most of the tiles about t.)
      if (!(ov && S.over[n]) && (turn ? Math.fround(c + wt(n)) : c + wt(n)) >= cost[n]) continue;
      if (!open(n) || !step(t, n)) continue;
      let u = n, nc0 = c + wt(n) + (nestAv && nestAv[n] ? ROAD_NEST_AVOID : 0) + (hot && !S.road[n] && hot(n) ? ROAD_HOT_AVOID : 0);
      if (ov && S.over[n]) {
        // An overpass: the road runs straight on over (or under) it, never round the corner there.
        u = overHop(t, n);
        for (let x = n; u >= 0 && x !== u; x += n - t) if (!open(x + n - t) || !step(x, x + n - t)) u = -1; else nc0 += wt(x + n - t);
        if (u < 0) continue;
      }
      const nc = turn ? Math.fround(nc0 + (prev[t] >= 0 && n - t !== way(t) ? turn : 0)) : nc0; // (with turns: as cost[] holds it, a turn being no whole number)
      if (nc < cost[u]) { cost[u] = nc; prev[u] = t; heap.push(u, nc); }
    }
    // Across a Viaduct: its deck carries the road from one end to the other.
    const v = viaLink(t);
    if (v >= 0) { const nc = c + roadWeight(v, owner); if (nc < cost[v]) { cost[v] = nc; prev[v] = t; heap.push(v, nc); } }
    // (The Hollow: across one of our Ropeways too, out to a floating Crystal mass, which only a Ropeway or a bridge reaches.)
    const r = rope ? ropeLink(t) : -1;
    if (r >= 0 && getE(S.bAt[t]).owner === owner) { const nc = c + roadWeight(r, owner); if (nc < cost[r]) { cost[r] = nc; prev[r] = t; heap.push(r, nc); } }
    // (Caves under the map: down one of our tunnels with road in it, or being laid, and down a natural opening.)
    const q = S.ug ? tunRoadWay(t, owner) : -1;
    if (q >= 0) { const nc = c + roadWeight(q, owner); if (nc < cost[q]) { cost[q] = nc; prev[q] = t; heap.push(q, nc); } }
  }
  return { cost, prev, end: -1 };
}

/** The open sides of tile (x, y) where a road is or could go. (Beside an overpass: the road straight on past it.) */
function roadSides(owner, x, y) {
  const out = [], bt = tIdx(x, y);
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(x + di, y + dj)) continue;
    const u = tIdx(x + di, y + dj);
    if (!((roadLike(u) || canRoad(owner, x + di, y + dj)) && (roadLike(u) ? canStep(bt, u) : stepPlan(bt, u)))) continue;
    if (S.over[u]) { const v = overHop(bt, u); if (v >= 0 && roadLike(v) && canStep(v - (u - bt), v)) out.push(v); } else out.push(u);
  }
  return out;
}

/**
 * The cheapest run of new road tiles that would link building b to one of its owner's storage
 * buildings by road: a list of tiles to pave (empty if it is already linked), or null if there is
 * no way through the owner's land. `.cost` is its price in road tiles (resources cost more); `.planned` the tiles on
 * the way already planned (waiting for Workers to pave them). `safe`: round ground its Workers won't pave now (see
 * roadSearch). `also(t)`: tiles it may end at as well (a road being planned along with it: ucRoadPlan).
 */
function roadRouteTo(owner, b, join, safe, ask, also) {
  const g = roadGoals(owner, b);
  if (!g.stores.length) return null;
  // (With join, b is a Command Base of ours on roads of its own, a captured one: the way to the others' roads.)
  if (join ? g.stores.some((s) => roadLinked(s, b)) : onHomeNet(b)) { const r = []; r.cost = 0; r.pending = 0; r.planned = []; return r; }
  const net = roadNet(owner);
  let res = roadSearch(owner, roadSides(owner, b.x, b.y), (t) => (net.comp[t] >= 0 && g.nets.has(net.comp[t])) || g.next[t] || (!!also && also(t)), safe, Infinity, ask);
  if (res.end < 0 && !join && S.ug && ugRow(b.y)) { // (down in a cave no road of ours leads out of: to its Rail Station, the trains take it from there)
    const c = ugCaveAt(tIdx(b.x, b.y)), s = S.buildings.filter((q) => !q.dead && q.built && q !== b && q.owner === owner && BDEFS[q.type].station && !BDEFS[q.type].terminal && ugRow(q.y) && ugCaveAt(tIdx(q.x, q.y)) === c);
    if (s.some((q) => roadLinked(q, b))) { const r = []; r.cost = 0; r.pending = 0; r.planned = []; return r; }
    const at = new Set(); // (beside one, or on road that comes up to one)
    for (const q of s) { for (const t of roadSides(owner, q.x, q.y)) at.add(t); for (const n of buildingNets(q)) for (const t of ugTiles(c)) if (net.comp[t] === n) at.add(t); }
    if (at.size) res = roadSearch(owner, roadSides(owner, b.x, b.y), (t) => at.has(t), safe, Infinity, ask);
  }
  if (res.end < 0) return null;
  const out = [];
  out.cost = 0; out.pending = 0; out.goods = {}; out.cross = 0; out.planned = [];
  for (let k = res.end; k >= 0; k = res.prev[k]) {
    if (planBy(k, owner)) { out.pending++; out.planned.push(k); } // already planned: waiting for workers to pave it
    else if (!roadLike(k) && !(S.ug && tunRoadWay(k, owner) >= 0 && S.bAt[k])) { // (a portal whose tunnel's road is still being laid takes none)
      out.push(k); out.cost += roadTileMul(k, owner);
      const c = roadTileCost(k, owner);
      for (const g in c) out.goods[g] = (out.goods[g] || 0) + c[g];
      if (crossTile(k)) out.cross++;
    }
  }
  return out;
}

/**
 * The shortest buildable road joining two of owner's road networks: the one building `a` stands on (where goods are
 * stored) and the one building `b` stands on (one that waits for them). The Economy panel's Join the roads (js/economy.js)
 * shows it and plans it as Route to would. It uses Route to's search (routeTree) from every tile of a's network, on to
 * the cheapest tile of b's: round fields where it can, up one-level cliffs over a Ramp, over water as a bridge where
 * allowed, along roads already planned. It only reads S. Returns { tiles (a's end first), add (the tiles that need new
 * road), ramps (the tiles for a Ramp, one at each cliff step), cost (goods), planned (tiles and Ramps on the way already planned) }, with
 * joined: true when a road already links them (no add and no ramps: a plan joins them once it's built), or { why } when
 * no road can.
 */
function roadJoinRoute(owner, a, b) {
  const ga = buildingGroups(a), gb = buildingGroups(b);
  if (ga.some((c) => gb.indexOf(c) >= 0)) return { tiles: [], add: [], ramps: [], cost: {}, planned: 0, joined: true };
  const net = roadNet(owner), W = S.W, N = W * mapRows(), seeds = [tIdx(a.x, a.y)], goal = new Uint8Array(N);
  for (let t = 0; t < N; t++) {
    const c = net.comp[t];
    if (c < 0) continue;
    const g = netGroup(c);
    if (ga.indexOf(g) >= 0) seeds.push(t);
    else if (gb.indexOf(g) >= 0) goal[t] = 1;
  }
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(b.x + di, b.y + dj) && !S.bAt[tIdx(b.x + di, b.y + dj)] && stepPlan(tIdx(b.x + di, b.y + dj), tIdx(b.x, b.y))) goal[tIdx(b.x + di, b.y + dj)] = 1; // (not at the foot of its cliff)
  // (A Ramp of ours still being built counts as the road it will be: a join already planned isn't planned twice.)
  const rampSite = (t) => { const s = S.bAt[t] ? getE(S.bAt[t]) : null; return s && !s.dead && !s.built && s.owner === owner && s.type === 'ramp' ? 2 : 0; };
  const T = routeTree(owner, 'road', seeds, rampSite);
  let end = -1, bc = Infinity;
  if (!T.why) for (let t = 0; t < N; t++) if (goal[t]) for (let d = 0; d < 4; d++) if (T.best[t * 4 + d] < bc) { bc = T.best[t * 4 + d]; end = t; }
  if (end < 0) {
    const za = S.zone[tIdx(a.x, a.y)], zb = S.zone[tIdx(b.x, b.y)];
    return { why: za !== zb ? 'water or a cliff too high for a Ramp lies between them, so no road can join them' : 'a rival\'s land, deep water or a high cliff is in the way of every road between them' };
  }
  const r = routeFromTree(T, end, seeds.length);
  if (!r.tiles) return { why: r.why };
  // The tiles to pave, and a Ramp at each one-level cliff the way climbs (on whichever side can take one, a tile with no
  // road on it first, as a drag in Paths plans it: dragCliff, ui.js).
  const add = [], ramps = [], cost = {};
  let planned = 0;
  for (let k = 0; k < r.tiles.length; k++) {
    const t = r.tiles[k], p = k ? r.tiles[k - 1] : -1;
    const at = p >= 0 && Math.abs((p % W) - (t % W)) + Math.abs(((p / W) | 0) - ((t / W) | 0)) === 1 ? cliffRamp(owner, p, t, (u) => rampSite(u) || ramps.includes(u)) : '';
    if (typeof at === 'number') {
      ramps.push(at);
      const ai = add.indexOf(at);
      if (ai >= 0) { add.splice(ai, 1); const c = roadTileCost(at, owner); for (const g in c) cost[g] -= c[g]; } // (the Ramp is the road there)
      for (const g in BDEFS.ramp.cost) cost[g] = (cost[g] || 0) + BDEFS.ramp.cost[g];
    }
    if (rampSite(t) || (planBy(t, owner) && !S.road[t])) { planned++; continue; }
    if (S.road[t] || roadLike(t) || ramps.includes(t)) continue;
    add.push(t);
    const c = roadTileCost(t, owner);
    for (const g in c) cost[g] = (cost[g] || 0) + c[g];
  }
  for (const g in cost) cost[g] = Math.round(cost[g] * 100) / 100;
  return { tiles: r.tiles, add, ramps, cost, planned };
}

/**
 * A road or track stepping from tile p to its neighbour t: does it need a Ramp, and where? '' (no: the same level, a
 * slope, a bridge or tunnel), 'have' (a Ramp is already planned on one side: `has(u)`), 'steep' (two levels or more: no
 * Ramp climbs that), 'nope' (no room for one on either side), or the tile to build it on: whichever side can take one,
 * a tile with no road or track on it yet first, so nothing is cut while it's built. A drag in Paths (dragCliff, ui.js),
 * Route to (its plan and its preview: routeWorks) and Join the roads (roadJoinRoute) all choose so.
 */
function cliffRamp(owner, p, t, has) {
  if (S.terrain[t] !== T_GROUND || S.terrain[p] !== T_GROUND) return '';
  const d = Math.abs(S.elev[t] - S.elev[p]);
  if (!d || canStep(p, t)) return '';
  if (d > 1) return 'steep';
  if (has && (has(t) || has(p))) return 'have';
  const busy = (u) => (S.road[u] || S.plan[u] || (S.rail && S.rail[u]) ? 1 : 0);
  const ok = [t, p].filter((u) => canPlace(owner, 'ramp', u % S.W, (u / S.W) | 0).ok).sort((a, b) => busy(a) - busy(b));
  return ok.length ? ok[0] : 'nope';
}

/**
 * What building a route's `tiles` (routeFromTree) adds besides plain road or track: { ramps (a Ramp at each one-level
 * cliff it climbs, as cliffRamp places them), cross (new bridge, tunnel or sky-bridge tiles), steep (cliff steps no Ramp
 * can take: none on a route Route to found) }. `has(u)`: a Ramp already planned on tile u. The preview of Route to
 * draws these, so a way up a cliff never looks like a way off one.
 */
function routeWorks(owner, kind, tiles, has) {
  const W = S.W, ramps = [], cross = [], steep = [], rail = kind === 'rail';
  const planned = (u) => (has && has(u)) || ramps.includes(u);
  for (let k = 0; k < tiles.length; k++) {
    const t = tiles[k], p = k ? tiles[k - 1] : -1;
    if (crossTile(t) && !(rail ? S.rail[t] : S.road[t])) cross.push(t);
    if (p < 0 || Math.abs((p % W) - (t % W)) + Math.abs(((p / W) | 0) - ((t / W) | 0)) !== 1) continue;
    const at = cliffRamp(owner, p, t, planned);
    if (typeof at === 'number') ramps.push(at);
    else if (at === 'steep' || at === 'nope') steep.push(t);
  }
  return { ramps, cross, steep };
}

/*
 * Route to (Paths, for Roads and Track): the cheapest way to lay road (kind 'road') or track ('rail')
 * for `owner` from any of the `seeds` to tile `goal` (or beside it, if a building stands there). It runs
 * over ground the owner could pave or lay track on, along its own roads or track (almost free), round
 * resource fields unless the detour is long, up or down a one-level cliff where a Ramp could go (a Ramp
 * costs as much as several tiles), over water as a bridge and through rock as a tunnel where those are
 * allowed (dear, so only when it saves a long way round), track across roads rather than along them (ROUTE_ROAD_RAIL a
 * road tile), and with few bends. `have(t)` marks tiles
 * already in the plan (they count as laid). Returns { tiles } (seed first, goal last; consecutive tiles
 * are neighbours, except across a Viaduct) or { why } when there's no way.
 */
const ROUTE_RAMP = 6, ROUTE_RES = 8, ROUTE_OWN = 0.15, ROUTE_BEND = { road: 0.25, rail: 0.6 }, ROUTE_ROAD_RAIL = 6;
function pathRoute(owner, kind, seeds, goal, have, from) {
  if (goal < 0 || goal >= S.W * mapRows()) return { why: 'Outside the map.' };
  const T = from ? from.to(goal) : routeSearch(owner, kind, seeds, goal, have); // (`from`: a routeFrom of the same, to go on with)
  return T.why ? T : routeFromTree(T, goal, seeds.length);
}

/** The whole search from `seeds` (no goal): read routes to any tile from it with routeFromTree. */
function routeTree(owner, kind, seeds, have) { return routeSearch(owner, kind, seeds, -1, have); }

function routeSearch(owner, kind, seeds, goal, have) { return routeFrom(owner, kind, seeds, have).to(goal); }
/**
 * The search itself, which can go on from goal to goal: `to(goal)` runs it as far as that goal needs and returns what a
 * search of its own would (routeSearch), so several asked for from the same network cost one search between them
 * (aiRampCut: a rival's cut-off sites one after another). Good only while nothing in the game changes; `goal` -1 (the
 * whole network) and a goal beside another building take a search of their own.
 */
function routeFrom(owner, kind, seeds, have) {
  const W = S.W, N = W * mapRows(), rail = kind === 'rail';
  const mine0 = (t) => (have && have(t)) || (rail
    ? (S.rail[t] && wayOwner(t) === owner) || wayPlanBy('railPlan', t, owner)
    : (roadLike(t) && (S.owner[t] < 0 || S.owner[t] === owner || wayOwner(t) === owner)) || planBy(t, owner));
  // (Each tile's answers are kept for the search, which asks for them from every side: mine, weight and open. mineM:
  // 1 yes, 2 no. openM: 1 yes, 2 no, 3 only as a bridge carrying on from the water before it.)
  const mineM = new Uint8Array(N), openM = new Uint8Array(N), weightM = new Float64Array(N).fill(-1);
  const mine = (t) => { let m = mineM[t]; if (!m) m = mineM[t] = mine0(t) ? 1 : 2; return m === 1; };
  // Could new road or track go on t, coming from `from` (a bridge carries on from the water tile before it)?
  // (`from` is always the tile beside t the route comes from, or -1 at its start.)
  const open0 = (t, from) => {
    // (a tunnel carries on through the rock from the tile before it, as a bridge does over water)
    const back = from >= 0 && S.terrain[t] === T_ROCK ? (u) => u === from : undefined;
    if (rail) return railBlocked(owner, t, true, back) ? 2 : 1;
    if (canRoad(owner, t % W, (t / W) | 0, back)) return 1;
    return from >= 0 && bridgeable(t) && !S.bAt[t] && !scorched(t) && S.owner[t] < 0 && !deepSea(t) ? 3 : 2;
  };
  const open = (t, from) => {
    const m = from < 0 ? open0(t, from) : openM[t] || (openM[t] = open0(t, from));
    return m === 1 || (m === 3 && bridgeable(from));
  };
  const weight = (t) => { let w = weightM[t]; if (w < 0) w = weightM[t] = weight0(t); return w; };
  const weight0 = (t) => {
    if (mine(t)) return ROUTE_OWN;
    const c = CROSS[S.terrain[t]];
    if (c) return c.weight * bridgeMul(t);
    if (rail && S.road[t]) return ROUTE_ROAD_RAIL; // (track crosses a road, but doesn't run along one: road traffic would drive on the line)
    return S.res[t] ? ROUTE_RES : 1;
  };
  const rampM = new Uint8Array(N); // (1 yes, 2 no)
  const rampOk = (t) => { let m = rampM[t]; if (!m) m = rampM[t] = canPlace(owner, 'ramp', t % W, (t / W) | 0).ok ? 1 : 2; return m === 1; };
  // What stepping from a to b costs on top of b's own weight: 0, a Ramp's worth (if one can go there: rampOk), or -1 (no way).
  const climb = (a, b) => {
    if (stepPlan(a, b)) return 0;
    if (S.terrain[a] !== T_GROUND || S.terrain[b] !== T_GROUND || Math.abs(S.elev[a] - S.elev[b]) !== 1) return -1;
    if (have && (have(a) === 2 || have(b) === 2)) return 0; // (a Ramp already being built there: roadJoinRoute)
    return ROUTE_RAMP;
  };
  // A building in the way: a route can end beside it (a station, a factory), not go through it.
  const blocks = (t) => S.bAt[t] && !mine(t) && (rail ? !!railBlocked(owner, t, true) : !passTile(t));
  // (Only from a side bots can step onto it from: not from the foot of the cliff a building stands on top of.)
  const goalsOf = (g) => {
    const out = new Set();
    if (!blocks(g)) { out.add(g); return out; }
    const gi = g % W, gj = (g / W) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(gi + di, gj + dj) && stepPlan(tIdx(gi + di, gj + dj), g)) out.add(tIdx(gi + di, gj + dj));
    return out;
  };
  const starts = [];
  for (const t of seeds) {
    if (!blocks(t)) { starts.push(t); continue; }
    const i = t % W, j = (t / W) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + di, j + dj) && stepPlan(t, tIdx(i + di, j + dj))) starts.push(tIdx(i + di, j + dj));
  }
  const best = new Float64Array(N * 4).fill(Infinity), prev = new Int32Array(N * 4).fill(-1), heap = new MinHeap();
  for (const t of starts) {
    if (!(mine(t) || open(t, -1))) continue;
    const c = mine(t) ? 0 : weight(t);
    for (let d = 0; d < 4; d++) if (c < best[t * 4 + d]) { best[t * 4 + d] = c; prev[t * 4 + d] = -2; heap.push(t * 4 + d, c); }
  }
  if (!heap.size) return { to: () => ({ why: rail ? 'Start from your own ground, track or a Rail Station.' : 'Start from your own ground or road.' }) };
  const DIRS = [1, W, -1, -W], bend = ROUTE_BEND[rail ? 'rail' : 'road'], ov = !rail && anyOverpass();
  const ord = new Int32Array(N * 4); // (when each tile, come to in each direction, was settled: 1 the first)
  let steps = 0, no = 0, held = -1, used = false, spent = false;
  const to = (goal) => {
  const goals = goal >= 0 ? goalsOf(goal) : null;
  const alone = !goals || [...goals].some(blocks);
  if (spent || (alone && used)) return routeSearch(owner, kind, seeds, goal, have);
  used = true; spent = alone;
  let end = -1;
  if (goals) for (const g of goals) for (let d = 0; d < 4; d++) { const o = ord[g * 4 + d]; if (o && (end < 0 || o < ord[end])) end = g * 4 + d; }
  while (end < 0 && (held >= 0 || heap.size)) {
    let s = held, c;
    if (s >= 0) { held = -1; c = best[s]; } // (the last goal: looked round only now)
    else {
      c = heap.pri[0]; s = heap.pop();
      if (c > best[s]) continue;
      ord[s] = ++no;
      if (goals && goals.has(s >> 2)) { end = held = s; break; }
    }
    const t = s >> 2, d = s & 3;
    if (++steps > 600000) break;
    if (goals === null && blocks(t)) continue; // (a whole-network search reaches buildings, but goes no further)
    const i = t % W;
    const go = (u, nd, extra) => {
      const ns = u * 4 + nd, nc = c + weight(u) + extra + (nd !== d ? bend : 0);
      if (nc < best[ns]) { best[ns] = nc; prev[ns] = s; heap.push(ns, nc); }
    };
    const over = ov && S.over[t] && prev[s] !== -2; // nobody turns on an overpass: the road goes straight on (see findPath)
    for (let nd = 0; nd < 4; nd++) {
      if (over && nd !== d) continue;
      const u = t + DIRS[nd];
      if (u < 0 || u >= N || (nd === 0 && i === W - 1) || (nd === 2 && i === 0)) continue;
      if (c + weight(u) + (nd !== d ? bend : 0) >= best[u * 4 + nd]) continue; // (as cheap already, even with no Ramp to pay for: no need to ask the rest. Three of a tile's four times round end here.)
      if (blocks(u) && !(goals ? goals.has(u) : false)) continue;
      if (!mine(u) && !open(u, t)) continue;
      const k = climb(t, u);
      if (k < 0) continue;
      // (Whether a Ramp can go there is a costly question, wouldBlock: asked only of a step that would better the way there.)
      if (k > 0 && (!(c + weight(u) + k + (nd !== d ? bend : 0) < best[u * 4 + nd]) || !(rampM[t] === 1 || rampM[u] === 1 || rampOk(t) || rampOk(u)))) continue; // (one known to do: the other isn't asked)
      go(u, nd, k);
    }
    // Across a Viaduct: its deck carries the road from one end to the other.
    if (!rail) { const v = viaLink(t); if (v >= 0) go(v, d, 0); }
  }
  return { owner, kind, best, prev, end, goalsOf, blocks };
  };
  return { to };
}

/** The route to `goal` read from a search (routeSearch or routeTree): { tiles } or { why }. */
function routeFromTree(T, goal, nSeeds) {
  const rail = T.kind === 'rail', owner = T.owner;
  let end = T.end;
  if (end < 0 || (end >> 2) !== goal) {
    // A whole-network search: the cheapest way into any tile the route may end on.
    let bc = Infinity;
    for (const g of T.goalsOf(goal)) for (let d = 0; d < 4; d++) if (T.best[g * 4 + d] < bc) { bc = T.best[g * 4 + d]; end = g * 4 + d; }
    if (bc === Infinity) end = -1;
  }
  if (end < 0) {
    const g = goal;
    if (T.blocks(g) && !T.goalsOf(g).size) return { why: `No ${rail ? 'track' : 'road'} can reach that building: it has a cliff on every side.` };
    if (S.owner[g] >= 0 && S.owner[g] !== owner) return { why: `A rival holds that ground. ${rail ? 'Track' : 'Roads'} can only run on your land or on land no one holds.` };
    if (!rail && S.owner[g] < 0 && !crossTile(g) && !reachZone(owner, g)) return { why: 'Your bots can\'t reach there yet: it\'s across water or a cliff from your land.' };
    if (rail && !T.blocks(g) && railBlocked(owner, g, true)) return { why: railBlocked(owner, g, true) };
    return { why: `No way to ${rail ? 'lay track' : 'build a road'} there from ${nSeeds > 1 ? 'your network' : 'here'}: a cliff two levels high, a rival's land or deep water in the way?` };
  }
  const tiles = [];
  for (let s = end; s >= 0; s = T.prev[s]) tiles.push(s >> 2);
  return { tiles: tiles.reverse() };
}

/**
 * For every tile, how many road tiles (in Cement terms) it would take to link it to storage:
 * a map for choosing building spots a road can reach cheaply. With `limit`, only the tiles that cost no more than it are
 * worked out exactly; every other tile reads as more than `limit` (Infinity, or a dearer way not yet bettered). Its
 * callers only ask which tiles are within a budget, so this is the same answer, and far quicker on a big map: the whole
 * map's search took 8 to 45 ms a time on Huge and Immense maps late in a game (Dec 18 2026).
 */
function roadReach(owner, limit) {
  const g = roadGoals(owner, null), net = roadNet(owner), seeds = [];
  // (Not an overpass's own tile: roads leave it only straight on, from the roads either side, which are seeds if joined.)
  for (let t = 0; t < S.W * mapRows(); t++) if (((net.comp[t] >= 0 && g.nets.has(net.comp[t])) || g.next[t]) && !S.over[t]) seeds.push(t);
  return roadSearch(owner, seeds, null, undefined, limit).cost;
}

/* ------------------------------------------------------------------ removal */

/** Release any reservations a bot's current task holds, then clear the task. */
function cancelTask(bot, keepLoad = false) {
  const t = bot.task;
  if (!t) return;
  switch (t.type) {
    case 'haul': {
      const src = getE(t.src), dst = getE(t.dst);
      if (t.phase === 'toSrc' && src) bump(src.res, t.good, -(t.n || 1));
      if (dst) bump(dst.inc, t.good, -(t.n || 1));
      if (t.mix) for (const k in t.mix) { if (t.phase === 'toSrc' && src) bump(src.res, k, -t.mix[k]); if (dst) bump(dst.inc, k, -t.mix[k]); }
      if (!keepLoad) dropCarried(bot); // interruption by danger still puts its load down in crates
      break;
    }
    case 'crate': {
      const l = t.phase === 'toPile' && S.loot && S.loot.find((x) => x.id === t.pile);
      if (l) unclaimCrate(l, t.good, t.n);
      const dst = t.phase === 'toDst' && getE(t.dst);
      if (dst) bump(dst.inc, t.good, -t.n);
      if (!keepLoad) dropCarried(bot);
      break;
    }
    case 'strip': townDropLoad(bot, t); break; // (Passenger Town: what it stripped, set down as crates)
    case 'build': {
      const s = getE(t.site);
      if (s && s.builder === bot.id) s.builder = 0;
      break;
    }
    case 'magfix': { // (a Maglev line's repair: the job is free for another Worker; one out on the line gets off at the Terminal)
      const b = getE(t.bld);
      if (b && b.magFix && b.magFix.u === bot.id) { b.magFix.u = 0; b.magFix.since = 0; }
      if (bot.inside && t.phase === 'ride') { const E = getE(bot.inside); exitBuilding(bot); if (E) { bot.x = E.x + 0.5; bot.y = E.y + 0.5; } }
      break;
    }
    case 'staff': {
      const b = getE(t.bld);
      if (b) {
        if (b.staff === bot.id) {
          b.staff = 0;
          // (A Roadworks has two Pavers: the other one, at work, is its staff now.)
          if (BDEFS[b.type].crews > 1) for (const v of S.bots) if (v !== bot && !v.dead && v.task && v.task.type === 'staff' && v.task.bld === b.id && v.task.phase !== 'go') { b.staff = v.id; break; }
        }
        if (b.staffInc === bot.id) b.staffInc = 0;
      }
      if (t.node >= 0) S.resRes[t.node] = 0;
      break;
    }
    case 'pave':
      if (S.paveRes && S.paveRes[t.tile] === bot.id) delete S.paveRes[t.tile];
      break;
    case 'fix': {
      const b = getE(t.bld);
      if (b && b.fixer === bot.id) b.fixer = 0;
      break;
    }
    case 'garrison': {
      const b = getE(t.bld);
      if (b) b.garInc = Math.max(0, b.garInc - 1);
      break;
    }
    case 'carry': // (on its way to a Troop Carrier, or aboard one: what it was doing before is called off too)
      if (t.keep) { bot.task = t.keep; cancelTask(bot, keepLoad); }
      break;
    case 'loot': {
      // Called off: release its claim on the pile, and put down any crate it was carrying.
      const l = t.phase === 'pick' && S.loot && S.loot.find((x) => x.id === t.pile);
      if (l) l.claimed = Math.max(0, (l.claimed || 0) - 1);
      if (bot.loot && typeof addLoot === 'function') { addLoot(Math.floor(bot.x), Math.floor(bot.y), { [bot.loot]: 1 }); bot.loot = null; }
      break;
    }
    case 'lay': // (a Track Layer called off: what it was standing on stays laid, sim.js doLay)
      break;
    case 'assault': // (an armored train's assault run called off: anyone aboard out, its riders on their way freed: sim.js assaultEnd)
      if (typeof assaultEnd === 'function') assaultEnd(bot, '');
      break;
  }
  bot.task = null;
  bot.path = null;
}

function taskRefs(task, id) {
  if (!task) return false;
  return (task.src === id && (task.type !== 'haul' || task.phase === 'toSrc')) || task.dst === id || task.site === id || task.bld === id || task.target === id || task.home === id;
}

function killBot(bot, quiet) {
  if (bot.dead) return;
  if (S.contingency && !quiet && typeof contFell === 'function') contFell(bot); // (into a Crucible near by: js/contingency-units.js)
  if (BOTS[bot.type].btruck && !quiet && typeof btruckFell === 'function') btruckFell(bot); // (js/bombtruck.js)
  if (bot.j && !quiet && typeof jugFell === 'function') jugFell(bot); // (js/juggernaut.js)
  // A warbot carrying loot drops its crate where it falls (anyone's warbots can pick it up).
  if (bot.loot && typeof addLoot === 'function' && inMap(Math.floor(bot.x), Math.floor(bot.y))) { addLoot(Math.floor(bot.x), Math.floor(bot.y), { [bot.loot]: 1 }); bot.loot = null; }
  // A Crawler wrecked on the move spills the goods it was carrying. (A plane's load is lost with it.)
  if (bot.cargo && !BOTS[bot.type].air && !BOTS[bot.type].craft && typeof addLoot === 'function' && inMap(Math.floor(bot.x), Math.floor(bot.y))) { addLoot(Math.floor(bot.x), Math.floor(bot.y), bot.cargo); bot.cargo = null; }
  // A Tanker with a load on board explodes (see fuelBlast), and its load burns. Any other hauler, truck
  // or train with goods on board drops them.
  const boom = !quiet && (BOTS[bot.type].tanker || BOTS[bot.type].tankShip) && bot.carry && bot.carryN > 0 && typeof fuelBlast === 'function' ? Math.min(1, bot.carryN / BOTS[bot.type].carry) : -1;
  const load = boom >= 0 ? GOOD[bot.carry].name : '';
  if (boom >= 0 || BOTS[bot.type].sea) { bot.carry = null; bot.carryN = 0; } // a ship's load goes down with it
  // A Freight Train's Tank Car with Crude or Fuel aboard blows up the same way (TRAIN_CARS); its goods still spill.
  const wet = !quiet && BOTS[bot.type].rail && typeof trainLiquid === 'function' ? trainLiquid(bot) : null;
  if (wet) { if (bot.carry === wet[0]) { const m = bot.mix ? Object.keys(bot.mix)[0] : null; bot.carry = m; bot.carryN = m ? bot.mix[m] : 0; if (m) delete bot.mix[m]; } else delete bot.mix[wet[0]]; }
  if (BOTS[bot.type].rail && !quiet && typeof trainLost === 'function') trainLost(bot); // (its riders go down with it, below)
  // A Ferry sunk with bots aboard takes them down with it; anyone waiting for a ferry stops.
  if (BOTS[bot.type].air && typeof planeLost === 'function') planeLost(bot);
  if (BOTS[bot.type].craft && typeof craftLost === 'function') craftLost(bot); // (space: a Shuttle's promised load, a towed rock)
  if (BOTS[bot.type].troop && !quiet && typeof carrierLost === 'function') carrierLost(bot); // (a Troop Carrier: its riders go down with it, below)
  if (bot.aboard) for (const id of bot.aboard) { const v = getE(id); if (v && !v.dead) { v.ferryWait = null; killBot(v, true); } }
  if (bot.ferryWait) bot.ferryWait = null;
  const wasFerry = BOTS[bot.type].ferry;
  if (bot.carry && typeof dropCarried === 'function') dropCarried(bot);
  cancelTask(bot);
  exitBuilding(bot);
  for (const b of S.buildings) {
    if (b.staff === bot.id) b.staff = 0;
    if (b.staffInc === bot.id) b.staffInc = 0;
    if (b.builder === bot.id) b.builder = 0;
  }
  if (bot.hw && S.horde) S.horde.kills = (S.horde.kills || 0) + 1; // (one of Horde's waves: hordeTick)
  if (!quiet && typeof metaSlew === 'function') metaSlew(bot, HITBY >= 0 ? HITBY : DMGBY ? DMGBY.owner : -1); // (for the killer's medals)
  bot.dead = true;
  S.byId.delete(bot.id);
  S.players[bot.owner].stats.lost++;
  if (wasFerry && typeof ferryChanged === 'function') ferryChanged(); // its line stops
  if (BOTS[bot.type].airship && typeof airChanged === 'function') airChanged(); // (its line may have no Airship left)
  // The Harrow: it lies where it fell a while, and its hoard spills out (harrowDied).
  if (BOTS[bot.type].behemoth && !quiet && typeof harrowDied === 'function') { harrowDied(bot); return; }
  // One of the Murmur on Active: no blast, no fire; the body lies where it fell until they drag it off (murmurBody).
  if (BOTS[bot.type].wild && !quiet && typeof murmurBody === 'function' && murmurBody(bot)) return;
  if (!quiet && typeof scarBotDown === 'function') scarBotDown(bot); // (its scrap stays where it fell: War scars)
  if (boom >= 0) {
    postMsg(bot.owner, `A ${BOTS[bot.type].name} carrying ${load} exploded!`, Math.floor(bot.x), Math.floor(bot.y), 'bad');
    fuelBlast(bot.x, bot.y, 'tanker', boom * (BOTS[bot.type].tanker ? refitVal(bot.owner, 'truck', 'blast') : 1), bot.owner); // (a Tanker with an armored cab: REFITS.truck)
    return;
  }
  if (wet) {
    postMsg(bot.owner, `A Freight Train's Tank Car carrying ${GOOD[wet[0]].name} exploded!`, Math.floor(bot.x), Math.floor(bot.y), 'bad');
    fuelBlast(bot.x, bot.y, 'tankcar', Math.min(1, wet[1] / TRAIN_CARS.tank.hold), bot.owner);
    return;
  }
  // A Torch destroyed with fuel aboard goes up in a fireball that hurts anyone close, friend or foe.
  if (!quiet && BOTS[bot.type].flame && (bot.gel ?? 0) > 1 && typeof fuelBlast === 'function') { fuelBlast(bot.x, bot.y, 'torch', (bot.gel / TORCH.tank) * refitVal(bot.owner, 'torch', 'blast'), bot.owner); return; }
  blastFx(bot.x, bot.y, BOTS[bot.type].army ? 0.6 : 0.4, { small: true });
  // what's left of it burns for a few seconds (a big vehicle longer)
  if (!quiet) addFx('fire', bot.x, bot.y, { r: BOTS[bot.type].truck || BOTS[bot.type].rail || BOTS[bot.type].crawler ? 0.3 : 0.18, life: BOTS[bot.type].truck || BOTS[bot.type].crawler ? 9 : 5, t: -0.3, seed: bot.id % 97 });
  if (!quiet) sfx('botboom', bot.x, bot.y);
}

/**
 * Another finished building of b's owner for the bots aboard a Ferry or a plane to count as inside once b
 * is gone (see releaseBotsFrom): a Port or Airfield first, a garrison only if there's nothing else. Null if none.
 */
function aboardHold(b) {
  let best = null, bs = 0;
  for (const o of S.buildings) {
    if (o === b || o.dead || !o.built || o.owner !== b.owner) continue;
    const d = BDEFS[o.type], s = d.port || d.airfield ? 3 : d.mil ? 1 : 2;
    if (s > bs) { bs = s; best = o; }
  }
  return best;
}

/** Detach every bot that depends on building b (tasks, staff, garrison, idle inside). */
function releaseBotsFrom(b, killInside) {
  let hold;
  for (const u of S.bots) {
    if (u.dead) continue;
    // Its owner's bots drop jobs there; attackers keep their orders (an attack moves on, a march goes on).
    if (u.owner === b.owner && taskRefs(u.task, b.id)) cancelTask(u, u.task?.dst === b.id);
    if (u.inside === b.id) {
      // Aboard a Ferry or a plane that took it on here ("inside" only keeps it out of sight and out of reach):
      // it isn't in the building, wherever its ride is by now. It stays aboard, and stays hidden.
      if (u.ferryWait && u.ferryWait.ferry) { if (hold === undefined) hold = aboardHold(b); u.inside = hold ? hold.id : 0; continue; }
      // A plane parked in a hangar goes with it; so do warbots in an ordinary building, but a fort's garrison
      // (an Outpost or Bunker a Missile or bomb knocks out) scrambles out alive. (A nuke kills them first.)
      if (killInside && ((BOTS[u.type].army && !BDEFS[b.type].mil) || b.staff === u.id || BOTS[u.type].air)) { killBot(u); continue; }
      exitBuilding(u);
    }
  }
  b.staff = 0; b.staffInc = 0; b.builder = 0; b.garInc = 0;
  b.garrison.length = 0;
  b.inc = {}; b.res = {};
  if ((b.mpDig || b.mpT > 0 || b.mpOn !== undefined || b.mpOff) && typeof partsGone === 'function') partsGone(b); // (Machine Parts: its machine's spot let go, js/parts.js)
}

/**
 * A Viaduct between abutments a and c is coming down: every bot out on its deck scrambles back to
 * the nearer end (never left standing in mid-air, or dropped on the canyon floor).
 */
function offDeck(a, c) {
  const ax = a.x + 0.5, ay = a.y + 0.5, cx = c.x + 0.5, cy = c.y + 0.5, ta = tIdx(a.x, a.y), tc = tIdx(c.x, c.y);
  for (const u of S.bots) {
    if (u.dead || u.inside) continue;
    const on = u.deck ? u.deck.includes(ta) || u.deck.includes(tc)
      : a.x === c.x ? Math.abs(u.x - ax) < 0.7 && u.y > Math.min(ay, cy) + 0.5 && u.y < Math.max(ay, cy) - 0.5
        : Math.abs(u.y - ay) < 0.7 && u.x > Math.min(ax, cx) + 0.5 && u.x < Math.max(ax, cx) - 0.5;
    if (!on) continue;
    const near = dist2(u.x, u.y, ax, ay) <= dist2(u.x, u.y, cx, cy) ? a : c;
    u.x = near.x + 0.5; u.y = near.y + 0.5; u.deck = null;
    if (u.path) {
      u.path = null; u.pi = 0;
      // A civilian bot releases its delivery reservation but keeps any load, like one whose next
      // step jumps a gap that's gone (see moveAlong): left with the order and no route, it counted as arrived,
      // and delivered across the canyon. Warbots, Crawlers and creatures plan their way again (travel).
      const bt = BOTS[u.type];
      if (u.task && !bt.army && !bt.wild && !bt.crawler) cancelTask(u, true);
    }
    u.vel = 0;
  }
}

/** Remove a building. `burn` = destroyed by force (bots inside die); otherwise bots walk out. */
function destroyBuilding(b, burn, quiet) {
  if (b.dead) return;
  // Arrival City can never be destroyed: anything that would knock it down knocks it to 0 (see cityDown). Only a colony
  // leaving the game, or its own Workers' site being dropped, removes one.
  if (BDEFS[b.type].city && b.built && !b.gone && typeof cityDown === 'function') { b.armor = 0; cityDown(b, -1); return; }
  // An Orbital Lift destroyed by force: a foe's doing, its cable falls along its line (liftDown); a climber on it is lost.
  if (BDEFS[b.type].lift && b.built && typeof liftDown === 'function') liftDown(b, !!burn);
  // A Deep Core destroyed by force: its depth and stock are lost, and its open shaft can become a Murmur exit (deepShaft, below).
  const shaft = !!(BDEFS[b.type].deepcore && b.built && burn && !b.gone && typeof deepShaft === 'function');
  // A Nuclear Reactor destroyed by a foe: its core is breached, a ruin and a radiation zone (reactorDown, RAD).
  if (b.type === 'reactor' && b.built && burn && typeof reactorDown === 'function') reactorDown(b);
  if (b.type === 'farmlamp' && b.built) lampOut(b); // (its farm ground goes with it: js/lamps.js)
  // A building on the move: losing the old one calls the move off; a cancelled new site frees the old.
  if (b.sw != null && b.moving && burn && typeof swapMate === 'function') { const c = swapMate(b); if (c) postMsg(b.owner, `The swap is off: your ${BDEFS[b.type].name} was destroyed.`, c.x, c.y, 'warn'); }
  if (b.moving && typeof cancelMove === 'function') cancelMove(b);
  if (b.moveFrom && !b.built) { const o = getE(b.moveFrom); if (o) { o.moving = 0; if (!o.dead && BDEFS[o.type].mega && typeof megaUnpack === 'function' && !megaDark(o)) megaUnpack(o); } b.moveFrom = 0; } // (a megastructure packed up for it goes back to work: MEGA_MOVE)
  // A Refinery destroyed by force explodes: its Crude and Fuel burn in the blast (see fuelBlast).
  const boom = burn && b.built && BDEFS[b.type].explodes && typeof burnLiquids === 'function' ? burnLiquids(b) : -1;
  // Whatever was inside spills out as crates on its tile, for haulers (or raiding warbots) to collect. A construction
  // site destroyed by force (wrecked, blown up) is simply lost, what had been delivered for it with it.
  if (typeof dropLoot === 'function' && (b.built || !burn) && !shaft) dropLoot(b); // (a Deep Core's stock is lost with it)
  if (BDEFS[b.type].magterm) magTermDown(b);
  // (stage 4: a Sap Exit gone shuts its sap; a Sap Head gone takes its exit with it)
  if (BDEFS[b.type].sapexit && typeof sapExitLost === 'function') sapExitLost(b, b.lastHitBy ?? -1);
  if (BDEFS[b.type].portal && typeof tunPortalLost === 'function') tunPortalLost(b); // (a tunnel's portal: that end is sealed, TUNNEL)
  if (BDEFS[b.type].saphead && b.sap && b.sap.exit) { const e = getE(b.sap.exit); b.sap.exit = 0; if (e && !e.dead) { e.head = 0; destroyBuilding(e, false, true); } }
  releaseBotsFrom(b, !!burn);
  if (b.gl) seaGone(b); // (its glass goes with it, and the sea comes in: js/ocean.js)
  // A rival AI doesn't build again for five minutes within four tiles of where a building or site of its own was
  // destroyed by force (P.avoid, see aiSearchSpot): it used to put the next one up in the same crater.
  if (burn && b.owner >= 0 && S.players[b.owner] && S.players[b.owner].ai) (S.players[b.owner].avoid = S.players[b.owner].avoid || []).push({ x: b.x, y: b.y, until: S.time + 300, r2: 16 });
  if (BDEFS[b.type].station) { S.sigVer = (S.sigVer || 0) + 1; if (b.built) stationRail(b); } // (its platforms are plain track again: railBlocks; none runs through it: railThru)
  b.dead = true;
  if (BDEFS[b.type].nukeSilo && !quiet && typeof nukeScrub === 'function') nukeScrub(b);
  if (b.core && !quiet) coreSpill(b); // (a missile still in its shaft goes with it; not when the Silo has moved)
  S.byId.delete(b.id);
  S.bAt[tIdx(b.x, b.y)] = 0;
  if (BDEFS[b.type].long) { longRelease(b); const [i2, j2] = longTile(b.x, b.y, b.mdAxis); if (inMap(i2, j2)) markDirty(i2, j2); }
  if (BDEFS[b.type].foot) footRelease(b);
  if (b.type === 'outpost' || b.type === 'keep' || BDEFS[b.type].gate || b.type === 'ropeway' || b.type === 'viaduct') outpostRoads(b.x, b.y);
  // A Ropeway is two stations, a Viaduct two abutments: one going takes the other with it.
  if ((b.type === 'ropeway' || b.type === 'viaduct') && b.link) {
    const o = getE(b.link); b.link = 0;
    if (b.type === 'viaduct' && o) offDeck(b, o);
    if (o && !o.dead) { o.link = 0; destroyBuilding(o, burn); }
    S.roadVer = (S.roadVer || 0) + 1; S.railVer = (S.railVer || 0) + 1;
    computeZones();
  }
  // A Gate that stood on a road leaves the road behind when it goes.
  if (BDEFS[b.type].gate && b.road) setRoad(b.x, b.y, true, b.owner);
  markDirty(b.x, b.y);
  // A Port at one end of a ferry line: the line goes with it, and the areas it joined are apart again.
  if (BDEFS[b.type].port && b.ferryTo) {
    const o = getE(b.ferryTo);
    if (o && o.ferryTo === b.id) o.ferryTo = 0;
    if (typeof ferryChanged === 'function') ferryChanged();
  }
  // A Maglev pylon down cuts its line.
  if (BDEFS[b.type].pylon && typeof magPylonDown === 'function') { if (b.built) magPylonDown(b); else if (b.magFrom) magLineCancel(b); }
  // So does a Mooring Mast at one end of an Airship line (its Airships wait at the other Mast for a new one).
  if (BDEFS[b.type].mast && b.line) {
    const o = getE(b.line);
    if (o && o.line === b.id) o.line = 0;
    b.line = 0;
    airChanged();
  }
  // (blown up: an explosion; taken down on purpose, dismantled or moved: no wreck, the rubble just comes down)
  if (!quiet) { collapseFx(b, burn); sfx(burn ? 'boom' : b.built && typeof bsCan === 'function' && bsCan(b.type) ? 'takedown' : 'collapse', b.x + 0.5, b.y + 0.5); }
  if ((BDEFS[b.type].mil || civClaims(b)) && b.built && !(typeof LAND_HOLD !== 'undefined' && LAND_HOLD)) computeTerritory(); // (a nuclear blast works the land out once, when it's done: nukeImpact)
  if (burn && b.built && !quiet && typeof scarBuildingDown === 'function') { const pile = scarBuildingDown(b); if (typeof bruinAdd === 'function') bruinAdd(b, pile); } // (its rubble stays, War scars; and its ruin, BRUIN)
  if (boom >= 0) fuelBlast(b.x + 0.5, b.y + 0.5, b.type, boom, b.owner);
  if (shaft) deepShaft(b);
  if (BDEFS[b.type].atmos && b.built && typeof atmosGone === 'function') atmosGone(b); // (its land stays changed; its calm and its hold on the Bloom fade)
}

/* ------------------------------------------------------------------ messages & effects */

/*
 * Who's who. ME is the player on this device: 0 in a single-player game; in multiplayer the lobby sets it. It decides
 * only what's shown and heard here (messages, sounds, panels, the camera), never the rules: every device runs the same
 * game, so anything that changes it must come out the same whoever is watching. human(p) is the rules' question
 * (is colony p played by a person?), the same on every device.
 */
let ME = 0;
function isMe(p) { return p === ME; }
function human(p) { const P = S.players[p]; return !!P && !P.ai; }
/**
 * Teams (S.teams[p], a 2-vs-2 game): are players p and q enemies? Without teams, everyone but yourself is (so this is
 * just p !== q); neutral owners (-1) are everyone's. Allies don't shoot, shell, bomb, raid or capture each other.
 */
function foes(p, q) {
  if (p === q) return false;
  // (a colony held by a Mandate Array is on its holder's side: hjBoss)
  if (S && S.hj && p >= 0 && q >= 0) { p = hjBoss(p); q = hjBoss(q); if (p === q) return false; }
  return !(S && S.teams && p >= 0 && q >= 0 && S.teams[p] !== undefined && S.teams[p] === S.teams[q]);
}
/** The colony commanding colony p: its holder while a Mandate Array holds it (S.hj, MANDATE), else p itself. */
function hjBoss(p) { const h = S && S.hj && p >= 0 ? S.hj[p] : -1; return h >= 0 && h !== undefined ? h : p; }
/** Is colony p held by a Mandate Array (by colony `by`, if given)? */
function hjHeld(p, by) { const h = S && S.hj && p >= 0 ? S.hj[p] : -1; return h >= 0 && h !== undefined && (by === undefined || h === by); }
/** The Murmur's player slot (owner of their nests, exits and creatures): Colony's empty second slot, else one after the colonies. */
function wildOwner() { return S && S.wildOwner !== undefined ? S.wildOwner : WILD_OWNER; }
/** Is p the Murmur (in a game that has them)? */
function isWild(p) { return !!(S && S.wildlife && p === wildOwner()); }
/** Player p's colour where a colour stands for them (the Murmur: their violet). */
function ownerColor(p) { return isWild(p) || (S && S.mode === 'colony' && !S.wildSlot && p === WILD_OWNER && S.wildlife) ? WILD_COLOR : PLAYER_COLORS[p] || '#9aa2ab'; }
/** Is building b a Murmur nest (a nest, or the Hollow's Deep's mound, the biggest of them)? */
function isNestB(b) { return !!b && (b.type === 'nest' || b.type === 'mound' || b.type === 'maw'); } // (the Maw: Horde's)
/** How many colonies the game was set up for (the Murmur's own slot, in a Versus game with them, isn't one). */
function nColonies() { return S.players.length - (S.wildSlot ? 1 : 0); }
/** ...on the same team (and not the same player). */
function allies(p, q) { return p !== q && !foes(p, q); }
/** Player p's team (without teams: their own number). */
function teamOf(p) { p = hjBoss(p); return S && S.teams && S.teams[p] !== undefined ? S.teams[p] : p; } // (a held colony: its holder's team)

/** A message for player `player`: shown on their device only (the others' messages aren't kept here). `ask`: a commander's request, with its own buttons (cmdAsk). */
function postMsg(player, text, x, y, kind, ask) {
  if (player !== ME) return;
  if (S.stilt) text = stiltWords(text);
  if (S.ocean) text = seaWords(text); // (The Gray Sound: its submarines are spacecraft to the shared code)
  S.msgs.push(ask ? { text, x, y, kind: kind || 'info', t: S.time, ask } : { text, x, y, kind: kind || 'info', t: S.time });
}

/*
 * The story's voices (see NARRATOR and PERSONALITIES[k].voice in defs.js). Text only: a line goes to its player's
 * messages, and S.lore remembers what has been said (when, by key and player) so a line isn't said again too soon.
 * No rule reads S.lore and the multiplayer fingerprint (hashState) leaves it out; it is kept with a save, so a loaded
 * game doesn't say its "first Uplink" twice. Missions keep their own texts: no narrator and no voices there.
 */
function loreDue(key, every) {
  if (!S || S.mission) return false;
  const L = S.lore || (S.lore = {});
  if (L[key] !== undefined && (!every || S.time - L[key] < every)) return false;
  L[key] = S.time;
  return true;
}
/**
 * The narrator (your colony's Command AI) tells player p: NARRATOR[key] (or `text`), once a game, or with `every`
 * at most once every that many seconds. The simulation calls it for every player alike; the interface calls it for
 * this device's player only (the first nightfall, nightfallLine), so S.lore can differ between devices, which is why
 * nothing but these lines reads it.
 */
function narrate(p, key, x, y, every, text) {
  if (p < 0 || !loreDue(`n.${key}.${p}`, every)) return;
  postMsg(p, text || NARRATOR[key], x, y, 'narr');
}
/**
 * Computer player p, in its doctrine's voice, to player `to` (its enemy): what = 'attack', 'missile', 'nuke' (a
 * nuclear launch: the Missile lines, under a key of its own, so an earlier Missile's line doesn't silence it) or
 * 'surrender', at most once every `every` seconds for each of them (without `every`: once a game). The line is picked
 * by the time and the players, not the RNG.
 */
function doctrineVoice(p, to, what, x, y, every) {
  const P = S && S.players[p];
  if (!P || !P.ai || S.mode === 'colony' || to < 0 || !foes(p, to) || !isDoctrine(P.style)) return;
  const D = PERSONALITIES[P.style], lines = D.voice && D.voice[what === 'nuke' ? 'missile' : what];
  if (!lines || !lines.length || !loreDue(`v.${what}.${p}.${to}`, every)) return;
  const line = lines[Math.floor(hash2(p * 7 + to, Math.floor(S.time), what.length + (S.seed | 0)) * lines.length)].replace('{day}', wardenDay(S.time));
  postMsg(to, `${callsign(p)} (${D.name}): \u201c${line}\u201d`, x, y, 'voice');
}

function addFx(type, x, y, data) {
  const f = { type, x, y, t: 0, life: type === 'smoke' ? 2.5 : type === 'laser' ? 0.25 : type === 'float' ? 1.2 : 0.6, tick: S.tick };
  if (data) Object.assign(f, data);
  S.fx.push(f);
}

/*
 * Weapon effects (all cosmetic; see drawEffects and drawDecals, and FX_ART for the art that can
 * replace each one). The pseudo-random spread comes from hash2, so it doesn't touch the game's RNG.
 */
const FX_MAX = 700;    // past this many live effects, the small ones (dust, wisps) are skipped
const DECAL_MAX = 350; // ground marks kept at once (the oldest go first)

/** A mark left on the ground: 'pock' (bullet holes) or 'scorch' (a burn), fading out over `life` seconds. */
function addDecal(kind, x, y, r, life) {
  S.decals = S.decals || [];
  S.decals.push({ kind, x, y, r, t0: S.time, life, s: Math.floor(hash2(Math.floor(x * 7), Math.floor(y * 7), S.tick) * 997) });
  if (S.decals.length > DECAL_MAX) S.decals.splice(0, S.decals.length - DECAL_MAX);
}

/**
 * A shot from (x, y) at (tx, ty): a muzzle flash and a wisp of gun smoke at the barrel, a tracer, and
 * where it lands a few rounds peppering the ground round the target (dust kicked up, pockmarks left).
 * opts.color: the shooter's team; opts.pulse: an energy weapon (a glow, no smoke or tracer; scorch
 * pocks); opts.structure: hitting a building (sparks off its plating, no marks on the ground).
 */
function shotFx(x, y, tx, ty, opts) {
  const o = opts || {}, a = datan2(ty - y, tx - x), mx = x + dcos(a) * 0.32, my = y + dsin(a) * 0.32;
  const busy = S.fx.length > FX_MAX;
  addFx('muzzle', mx, my, { a, color: o.pulse ? o.color : '#fff1b8', life: 0.1, pulse: !!o.pulse });
  if (!o.pulse) {
    if (!busy) addFx('puff', mx, my - 0.05, { r: 0.16, life: 0.9 });
    // A short burst of tracer rounds, glowing in the shooter's colour, each flying out to the target (about 17
    // tiles a second); hitting armour, now and then one glances off and skips away.
    const fly = Math.max(0.1, dist(mx, my, tx, ty) / 17), n = busy ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const h = hash2(Math.floor(tx * 17) + k, Math.floor(ty * 13), S.tick + 11);
      addFx('tracer', mx, my, { x2: tx + (h - 0.5) * 0.25, y2: ty + (hash2(k, S.tick, 3) - 0.5) * 0.25, life: fly, t: -k * 0.07, color: o.color || '#ffe08a' });
    }
    if (o.structure && !busy && hash2(Math.floor(tx * 7), S.tick, 19) < 0.4) {
      const ra = hash2(S.tick, Math.floor(ty * 9), 23) * Math.PI * 2, rl = 0.6 + 0.6 * hash2(S.tick, 5, 29);
      addFx('tracer', tx, ty, { x2: tx + dcos(ra) * rl, y2: ty + dsin(ra) * rl * 0.7, life: 0.14, t: -fly, rico: true, color: '#ffd27a' });
    }
  }
  const n = o.pulse ? 1 : 3;
  for (let k = 0; k < n; k++) {
    const h1 = hash2(Math.floor(tx * 13) + k, Math.floor(ty * 13), S.tick), h2 = hash2(Math.floor(ty * 11), Math.floor(tx * 17) + k, S.tick + 3);
    const spread = k === 0 ? 0.12 : 0.45, px = tx + (h1 - 0.5) * 2 * spread, py = ty + (h2 - 0.5) * 2 * spread;
    if (o.pulse && k === 0) addFx('heat', px, py, { color: '#aa5cff', life: 1.4 }); // the spot it struck glows, cooling (the beam's violet)
    if (o.structure) addFx('spark', px, py, { color: '#ffd27a', life: 0.35, hit: true });
    else {
      if (!busy) addFx('dust', px, py, { life: 0.55, seed: k + S.tick });
      if (k > 0 || o.pulse) addDecal(o.pulse ? 'burn' : 'pock', px, py, o.pulse ? 0.14 : 0.1, o.pulse ? 30 : 25);
    }
  }
}

/**
 * An explosion of radius r at (x, y): a white flash, the fireball, chunks of debris thrown out, a
 * column of smoke and a scorch mark left on the ground. opts.small: a robot or a mortar shell.
 */
function blastFx(x, y, r, opts) {
  const o = opts || {}, t = -(o.delay || 0); // a delayed blast waits (t < 0) before it shows
  addFx('flash', x, y, { r: r * 1.3, life: 0.15, t });
  addFx('boom', x, y, { r, t, life: o.small ? 0.75 : 1.0, small: !!o.small, seed: (x * 3.7 + y * 1.3) % 1 });
  addFx('debris', x, y, { r: Math.max(0.6, r), life: 0.9, n: o.small ? 5 : 9, seed: S.tick + Math.floor(x * 31 + y * 17), t });
  addFx('smoke', x, y, { r: Math.max(0.4, r * 0.6), life: o.small ? 1.6 : 3, t });
  addDecal('scorch', x, y, Math.max(0.35, r * 0.7), o.small ? 35 : 70);
}

/**
 * A building coming down. Destroyed (burn): a fireball and two more blasts as it goes, then it sinks
 * and crumbles into a cloud of dust. Dismantled or lost: it comes apart piece by piece (bsDown, js/buildsite-ui.js; a kind without that sinks, without the fire).
 * Either way it leaves rubble on the ground for a while (and a scorch mark if it burned).
 */
function collapseFx(b, burn) {
  const big = b.type === 'lander' ? 1.6 : 1, x = b.x + 0.5, y = b.y + 0.5;
  const h = (k) => hash2(b.x * 7 + k, b.y * 13, b.id), apart = !burn && typeof bsCan === 'function' && bsCan(b.type); // (taken down piece by piece: bsDown, js/buildsite-ui.js)
  if (b.built && !BDEFS[b.type].viaduct && b.type !== 'ropeway') {
    addFx('collapse', x, y, { btype: b.type, owner: b.owner, life: apart && b.built ? BSITE.down : 1.5, aim: b.aim, s: big, lean: h(1) < 0.5 ? -1 : 1, t: burn ? -0.15 : 0, burn: !!burn }); // (burn: destroyed by force, not taken down: js/warfx.js sets an oil well alight)
  }
  addFx('dustcloud', x, y + 0.25 * big, { r: (apart ? 0.5 : 0.9) * big, life: 2.2, t: burn ? -0.3 : apart && b.built ? -2.6 : 0, seed: b.id });
  if (burn) {
    addFx('fire', x, y + 0.1, { r: 0.42 * big, life: 16, t: -0.4, seed: b.id % 97 }); // the wreck burns for a while
    blastFx(x, y, 1.1 * big);
    blastFx(x + (h(2) - 0.5) * 0.8 * big, y + (h(3) - 0.6) * 0.6 * big, 0.6 * big, { small: true, delay: 0.35 });
    blastFx(x + (h(4) - 0.5) * 0.8 * big, y + (h(5) - 0.4) * 0.6 * big, 0.5 * big, { small: true, delay: 0.7 });
  }
  addDecal('rubble', x, y + 0.08, 0.55 * big, 90);
}

/** An electric arc from (x, y) to (x2, y2), crackling for a moment. */
function arcFx(x, y, x2, y2, color) { addFx('arc', x, y, { x2, y2, color: color || '#8fd8ff', life: 0.3, seed: S.tick }); }

/* ------------------------------------------------------------------ save / load */

const SAVE_KEY = 'botfall.save.v1'; // the game's first name: kept so saves carry over
const MAP_LAYERS = ['lava', 'ford', 'tidal', 'fault', 'tun', 'cave', 'region']; // optional per-tile layers some games have (null otherwise; tun: the Murmur's tunnels)
/** Per-tile layers kept in a save as [tile, value, tile, value, ...] for the tiles that aren't 0 (most aren't): War scars' craters and ash. */
const SPARSE_LAYERS = ['crater', 'ash', 'crk', 'clr', 'soil', 'grove', 'grvF', 'grvO', 'wet', 'tform', 'shift', 'sbed', 'sbO', 'sbS', 'ewK', 'ewO', 'ewH', 'fld', 'caveIn', 'rsvBank', 'planX', 'oweX', 'railPlanX', 'pipePlanX']; // (planX, oweX, railPlanX, pipePlanX: a second colony's plans on a tile, see PLAN_X; crk: a Sundering Ray's cracked roads and track, see sunderLand; clr: ground marked to clear, owner + 1, see clearWhy; then Terraforming stage 2, T2_LAYERS, and stage 3's Crystal Seedbeds, T3_LAYERS)
function sparseOut(a) { const o = []; for (let t = 0; t < a.length; t++) if (a[t]) o.push(t, a[t]); return o; }
function sparseIn(o, N) { const a = new Uint8Array(N); for (let k = 0; k + 1 < o.length; k += 2) a[o[k]] = o[k + 1]; return a; }
const TYPED_FIELDS = {
  terrain: Uint8Array, res: Uint8Array, amt: Uint8Array, grow: Float32Array, road: Uint8Array, owner: Int8Array,
  resRes: Uint8Array, elev: Uint8Array, ramp: Uint8Array, fert: Uint8Array, pave: Uint8Array, plan: Uint8Array,
  wear: Uint16Array, paveMark: Uint8Array, xdir: Uint8Array, decor: Uint8Array, rail: Uint8Array, owe: Uint8Array, railPlan: Uint8Array,
  pipe: Uint8Array, pipePlan: Uint8Array, wown: Int8Array, lava: Uint8Array, ford: Uint8Array, tidal: Uint8Array, fault: Uint8Array,
  heat: Float32Array, // (the traffic map's flow: see HEAT)
  tun: Uint8Array, // (the Murmur's tunnels: see murmurTick)
  region: Uint8Array, // (Ithaca I: each tile's biome, see biomeAt and js/worldmap.js)
  cave: Uint8Array, // (Hollowgate: 0 surface, 1 inside the caves, 2 the wall; see cavesMap)
};

/*
 * A save is the game exactly as it stands (a multiplayer game reloads one to catch up or rejoin, and the loaded game
 * must hash, hashState, and play on just as the one it was made from: tools/save-hash-test.js). So the buildings and
 * robots that died this step and are not yet swept out of the lists (every 15 ticks: simStep) are kept too, in their
 * places, and SAVE_EXACT marks a save from this version on: deserializeGame then takes it as it is, not working
 * anything out afresh that the save already holds (the land, a Foundry's mode, the Trade Posts' pads: older saves
 * only). What each step rebuilds (a Bulwark's cover, covIds: a Set, written as {}) is dropped as it loads.
 */
const SAVE_EXACT = 2;
function serializeGame() {
  const o = {};
  for (const k in S) {
    if (k === 'byId' || k === 'fx' || k === 'decals' || k === 'msgs' || k === 'dirtyTiles' || k === 'bAt' || k === 'zone') continue;
    o[k] = k === 'tdel' && S[k] ? sparseOut(S[k]) : TYPED_FIELDS[k] && S[k] ? (S.ug ? ugPack(o, k, S[k]) : Array.from(S[k])) : SPARSE_LAYERS.includes(k) && S[k] ? sparseOut(S[k]) : S[k]; // (exactly: a multiplayer game reloads a save to catch up)
  }
  o.exact = SAVE_EXACT;
  return JSON.stringify(o);
}

/** Is k one of table's own entries? (A save's type "constructor" is not a building.) */
function ownKey(table, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(table, k); }

/*
 * A save is untrusted: people pass save files around, and one may be damaged, hand-edited or from a newer
 * version (and a multiplayer catch-up comes from another device). checkSave throws on one this version
 * can't run, before anything is loaded: unknown building, robot, good, biome, map type, mission or event,
 * map layers of the wrong size, owners or places off the map. And no text in a save may hold < > or ":
 * the game never writes them (statuses are plain sentences, names are letters and digits), and the panels
 * show what a save holds as HTML, so a file carrying markup would run it the moment it loaded.
 */
function checkSave(o) {
  // (Caves under the map: the grid has more rows than the surface, mapRows, and things may stand in any of them.)
  if (o && o.ug && Number.isInteger(o.H) && Number.isInteger(o.ug.rows)) {
    const H = o.H;
    if (typeof ugCheckSave !== 'function' || !ugUnpack(o) || !ugCheckSave(o)) throw new Error('Unsupported save');
    o.H = o.ug.rows;
    try { checkSaveIn(o, H); } finally { o.H = H; }
  } else { if (o && (o.ug != null || o.ugl != null || o.hubs != null)) throw new Error('Unsupported save'); checkSaveIn(o); }
}
function checkSaveIn(o, high = o && o.H) { // (high: the surface's own rows, with caves under it)
  const bad = () => { throw new Error('Unsupported save'); };
  const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(o) || o.v !== 1) bad();
  if (o.exact != null && !(Number.isInteger(o.exact) && o.exact > 0)) bad(); // (SAVE_EXACT)
  // (the Mandate Array's holds: S.hj, a holder or -1 for each colony; S.hjA, the Array's id; S.hjImm, until when it can't be taken)
  for (const k of ['hj', 'hjA', 'hjImm']) if (o[k] != null && !(Array.isArray(o[k]) && o[k].length <= 16 && o[k].every((v) => Number.isFinite(v) && (k !== 'hj' || (Number.isInteger(v) && v >= -1 && v < 16))))) bad();
  if (o.xm != null && !(obj(o.xm) && Number.isInteger(o.xm.at) && Array.isArray(o.xm.by) && o.xm.by.length <= 16 && o.xm.by.every((v) => typeof v === 'boolean'))) bad(); // (expressMarked)
  if (o.spent != null && !(obj(o.spent) && Object.entries(o.spent).every(([p, v]) => /^\d{1,2}$/.test(p) && Number.isInteger(v) && v > 0 && v < 1e6))) bad(); // (ORDER_WORK: js/orders.js)
  if (!Number.isInteger(o.W) || !Number.isInteger(o.H) || o.W < 1 || o.H < 1 || o.W * o.H > 1e6) bad();
  if (o.settings?.size != null && (!Number.isInteger(o.settings.size) || !SIZE_PRESETS[o.settings.size])) bad();
  if (o.mode != null && o.mode !== 'versus' && o.mode !== 'colony') bad();
  if (o.weekly != null && !(typeof o.weekly === 'string' && /^\d{4}-\d\d-\d\d$/.test(o.weekly))) bad(); // (the Weekly Planet's week: js/weekly.js)
  if (o.daily != null && !(typeof o.daily === 'string' && /^\d{4}-\d\d-\d\d$/.test(o.daily))) bad(); // (the Daily Planet's day: js/polish3.js)
  if (o.run != null && typeof ldRunOk === 'function' && !ldRunOk(o.run)) delete o.run; // (its orders so far, for the leaderboard: one that isn't right just doesn't count. js/leaders.js)
  // Horde's waves (S.horde: see hordeTick): its level and goal, plain numbers, the queue and the lanes.
  if (o.horde != null) {
    const H = o.horde, num = (v) => Number.isFinite(v);
    if (!obj(H) || o.mode !== 'colony' || !ownKey(DIFFICULTY, H.lv) || !['fixed', 'endless'].includes(H.goal) || !['p', 'of', 'n', 'at', 'cleared', 'kills', 'maw'].every((k) => num(H[k]))) bad();
    if (!Array.isArray(H.q) || H.q.length > Math.max(...Object.keys(HORDE.levels).map(hordeQueueMost)) || !H.q.every((e) => obj(e) && ownKey(BOTS, e.t) && BOTS[e.t].wild && Number.isInteger(e.n) && Number.isInteger(e.l) && e.l >= 0)) bad();
    if (!Array.isArray(H.open) || !H.open.every(Number.isInteger)) bad();
    if (H.over != null && !(obj(H.over) && Object.keys(H.over).every((t) => ownKey(BOTS, t) && BOTS[t].wild && Number.isInteger(H.over[t]) && H.over[t] > 0))) bad();
    if (!Array.isArray(H.lanes) || !H.lanes.every((l) => Array.isArray(l) && l.every((w) => Array.isArray(w) && w.length === 3 && Number.isInteger(w[0]) && Number.isInteger(w[1]) && w[0] >= 0 && w[1] >= 0 && w[0] < o.W && w[1] < o.H && num(w[2])))) bad();
    for (const k of ['warned', 'sides', 'rr', 'mx', 'my', 'lost', 'pair', 'lostP', 'falls', 'lan']) if (H[k] != null && !num(H[k])) bad();
    if (H.mul != null && !(num(H.mul) && H.mul >= 0.5 && H.mul <= 3)) bad();
    if (H.ps != null && !(Array.isArray(H.ps) && H.ps.length >= 1 && H.ps.length <= 4 && H.ps.every((p) => Number.isInteger(p) && p >= 0 && p < o.players.length))) bad();
    if (H.laneP != null && !(Array.isArray(H.laneP) && H.laneP.length === H.lanes.length && H.laneP.every((p) => Number.isInteger(p) && p >= 0 && p < o.players.length))) bad();
    if (H.won != null && !['maw', 'waves'].includes(H.won)) bad();
    if (H.was != null && !(ownKey(HORDE.levels, H.was) && ownKey(HORDE.levels, H.lv) && Number.isInteger(H.wasN))) bad(); // (the level it started at: hordeRelevel)
  }
  // A co-op scenario (S.scen: see js/scenarios.js): a known one, its level, plain numbers and its goals met.
  if (o.scen != null) {
    const C = o.scen, num = (v) => Number.isFinite(v);
    if (!obj(C) || typeof SCENARIOS === 'undefined' || !ownKey(SCENARIOS, C.id) || !Number.isInteger(C.d) || C.d < 0 || C.d > 9) bad();
    for (const k of ['hunger', 'sent', 'up', 'foeLost0', 'warned', 'probeT', 'probes', 'guns0', 'upT', 'jamT', 'foeLost1']) if (C[k] != null && !num(C[k])) bad();
    if (!obj(C.got) || !Object.keys(C.got).every((k) => /^[a-z0-9]{1,12}$/.test(k) && C.got[k] === 1)) bad();
    if (C.result != null && !['won', 'lost'].includes(C.result)) bad();
    if (C.res != null && !(obj(C.res) && Object.keys(C.res).every((k) => ownKey(BOTS, k) && BOTS[k].army && Number.isInteger(C.res[k]) && C.res[k] >= 0 && C.res[k] <= 99))) bad();
    if (C.resT != null && !(obj(C.resT) && Object.values(C.resT).every(num))) bad();
    // (Argos landing: each base's hunger and warnings, goods landed by sender, the cargo hops in flight and each seat's last)
    const pair = (v) => Array.isArray(v) && v.length === 2 && v.every((x) => num(x) && x >= 0);
    if ((C.hung != null && !pair(C.hung)) || (C.warn != null && !pair(C.warn))) bad();
    if (C.tx != null && !(Array.isArray(C.tx) && C.tx.length === 2 && C.tx.every((T) => obj(T) && Object.keys(T).every((g) => GOODS.includes(g) && Number.isInteger(T[g]) && T[g] >= 0)))) bad();
    if (C.ship != null && !(Array.isArray(C.ship) && C.ship.length <= 64 && C.ship.every((x) => obj(x) && [0, 1].includes(x.p) && [0, 1].includes(x.q) && GOODS.includes(x.g) && Number.isInteger(x.n) && x.n > 0 && x.n <= 99 && num(x.at)))) bad();
    if (C.shipT != null && !(obj(C.shipT) && Object.keys(C.shipT).every((k) => ['0', '1'].includes(k)) && Object.values(C.shipT).every(num))) bad();
    // (Pathfinder salvage: the hull's tile, and its dig sites with the work left on each)
    const tile = (v) => obj(v) && Number.isInteger(v.x) && Number.isInteger(v.y) && v.x >= 0 && v.y >= 0 && v.x < o.W && v.y < o.H;
    if (C.hull != null && !tile(C.hull)) bad();
    if (C.dig != null && !(Array.isArray(C.dig) && C.dig.length <= 8 && C.dig.every((d) => tile(d) && num(d.w) && d.w >= 0 && d.w <= 9999 && (d.stop == null || [0, 1].includes(d.stop))))) bad();
    if (C.why != null && !['starved', 'fell', 'time', 'capture', 'maw', 'uplinks', 'contact'].includes(C.why)) bad();
  }
  // Orbital platforms (S.orb: see orbInit): decks, bridges (each strip on the map, its state) and control boxes (tile, holder).
  if (o.orb != null) {
    const O = o.orb, int = Number.isInteger, inM = (x, y) => int(x) && int(y) && x >= 0 && y >= 0 && x < o.W && y < o.H;
    if (!obj(O) || !Array.isArray(O.plats) || !Array.isArray(O.br) || !Array.isArray(O.bx) || O.plats.length > 16 || O.br.length > 32 || O.bx.length > 64) bad();
    if (!O.plats.every((P) => obj(P) && inM(P.x0, P.y0) && inM(P.x1, P.y1) && ['home', 'mid', 'deck'].includes(P.kind) && int(P.tw) && P.tw >= 0 && P.tw < O.plats.length)) bad();
    if (!O.br.every((B) => obj(B) && inM(B.x0, B.y0) && inM(B.x1, B.y1) && B.x0 <= B.x1 && B.y0 <= B.y1 && (B.ax === 'v' || B.ax === 'h') && int(B.a) && int(B.b) && B.a >= 0 && B.b >= 0 && B.a < O.plats.length && B.b < O.plats.length
      && (B.up === 0 || B.up === 1) && [0, 1, 2, 3].includes(B.mv) && Number.isFinite(B.t0) && Number.isFinite(B.cd) && (B.by == null || (int(B.by) && B.by >= -1 && B.by < o.players.length)))) bad();
    if (!O.bx.every((b) => obj(b) && inM(b.x, b.y) && int(b.br) && b.br >= 0 && b.br < O.br.length && (b.end === 0 || b.end === 1) && int(b.owner) && b.owner >= -1 && b.owner < o.players.length)) bad();
  }
  if (o.difficulty != null && !ownKey(DIFFICULTY, o.difficulty)) bad();
  // Signals on the track (Paths → Signals: tile, its owner) and how often they or the stations changed (railBlocks).
  // What traffic costs (S.tdel: [tile part, ms, ...] for the parts that aren't 0; P.trf: four whole numbers; see trafficCost).
  if (o.tdel != null && !(Array.isArray(o.tdel) && o.tdel.length % 2 === 0 && o.tdel.length <= o.W * o.H * 8 && o.tdel.every((v, k) => Number.isInteger(v) && v >= 0 && (k % 2 ? v < 2 ** 32 : v < o.W * o.H * 4)))) bad();
  if (o.tdelSum != null && !Number.isInteger(o.tdelSum)) bad();
  if (Array.isArray(o.players) && o.players.some((P) => P && ((P.trf != null && !(Array.isArray(P.trf) && P.trf.length === 4 && P.trf.every((v) => Number.isInteger(v) && v >= 0))) || (P.tAdv != null && !Number.isFinite(P.tAdv))))) bad();
  if (Array.isArray(o.players) && o.players.some((P) => P && P.cmdAcc != null && !Number.isFinite(P.cmdAcc))) bad(); // (commanders' shares: cmdTurn)
  if (o.sig != null && !(obj(o.sig) && Object.keys(o.sig).every((k) => /^\d+$/.test(k) && +k < o.W * o.H && Number.isInteger(o.sig[k]) && o.sig[k] >= 0 && o.sig[k] < o.players.length))) bad();
  for (const k of ['sigVer', 'railHits']) if (o[k] != null && !(Number.isInteger(o[k]) && o[k] >= 0)) bad();
  if (o.diffLow != null && !ownKey(DIFFICULTY, o.diffLow)) bad(); // (the easiest level the rivals were at: ORDERS.rivalDifficulty)
  for (const k in TYPED_FIELDS) if (o[k] != null && (!Array.isArray(o[k]) || o[k].length !== o.W * o.H)) bad();
  // (as many colonies as there are colours, and the Murmur's own slot after them: see murmurStart)
  if (!Array.isArray(o.players) || !o.players.length || o.players.length > PLAYER_COLORS.length + (o.wildSlot ? 1 : 0) || !Array.isArray(o.buildings) || !Array.isArray(o.bots)) bad();
  if (o.wildOwner != null && !(Number.isInteger(o.wildOwner) && o.wildOwner >= 0 && o.wildOwner < o.players.length)) bad();
  // The land Atmosphere Engines changed (tile: stage 1 to 4) and the calm of fallen ones fading (ATMOS).
  if (o.green != null && !(obj(o.green) && Object.keys(o.green).every((k) => /^\d+$/.test(k) && +k < o.W * o.H && [1, 2, 3, 4].includes(o.green[k])))) bad();
  if (o.aeFade != null && !(Array.isArray(o.aeFade) && o.aeFade.length < 64 && o.aeFade.every((f) => obj(f) && ['x', 'y', 'r', 'st', 't0'].every((k) => Number.isFinite(f[k])) && (f.p == null || (Number.isInteger(f.p) && f.p >= -1 && f.p < o.players.length))))) bad();
  // The drought under a Storm Front (tile: whole seconds a foe's crop there has been under it, short of STORM.drought).
  if (o.drought != null && !(obj(o.drought) && Object.keys(o.drought).every((k) => /^\d+$/.test(k) && +k < o.W * o.H && Number.isInteger(o.drought[k]) && o.drought[k] > 0 && o.drought[k] < STORM.drought))) bad();
  // The ground Graders changed (tile: 1 dry before they first changed it, 2 water: tfDry0), hashed for a network game (hashState).
  if (o.painted != null && !(Number.isInteger(o.painted) && o.painted >= 0)) bad(); // (tiles the Boosts menu's Terrain painter changed: paintTerrain)
  if (o.tfTiles != null && !(obj(o.tfTiles) && Object.keys(o.tfTiles).every((k) => /^\d+$/.test(k) && +k < o.W * o.H && (o.tfTiles[k] === 1 || o.tfTiles[k] === 2)))) bad();
  if (o.mur != null) {
    const M = o.mur;
    if (!obj(M) || (M.nests != null && !(Array.isArray(M.nests) && M.nests.length < 255 && M.nests.every(Number.isInteger)))) bad();
    if (M.shut != null && !(Array.isArray(M.shut) && M.shut.every((e) => obj(e) && Number.isInteger(e.x) && Number.isInteger(e.y) && Number.isFinite(e.until)))) bad();
    // Their craft (Active: see murmurPlan): plans of numbers, memories of [x, y, weight], their dead, the dark they made.
    const nums = (e, ks) => obj(e) && ks.every((k) => e[k] == null || Number.isFinite(e[k]));
    if (M.plans != null && !(Array.isArray(M.plans) && M.plans.length < 64 && M.plans.every((pl) => obj(pl) &&
      nums(pl, Object.keys(pl).filter((k) => k !== 'cut' && k !== 'feintGuard')) &&
      (pl.feintGuard == null || (Array.isArray(pl.feintGuard) && pl.feintGuard.length <= 10000 && pl.feintGuard.every((id) => Number.isSafeInteger(id) && id > 0))) &&
      Array.isArray(pl.cut) && pl.cut.every((c) => Array.isArray(c) && c.length <= 5 && c.every(Number.isFinite))))) bad();
    if (M.mem != null && !(obj(M.mem) && Object.keys(M.mem).every((k) => (k === 'kill' || k === 'fed') && Array.isArray(M.mem[k]) && M.mem[k].length < 64 && M.mem[k].every((e) => Array.isArray(e) && e.length === 3 && e.every(Number.isFinite))))) bad();
    if (M.dead != null && !(Array.isArray(M.dead) && M.dead.length <= 64 && M.dead.every((d) => nums(d, ['id', 'x', 'y', 't', 'by']) && ownKey(BOTS, d.type)))) bad();
    if (M.dark != null && !(Array.isArray(M.dark) && M.dark.length < 256 && M.dark.every((d) => nums(d, ['x', 'y', 'r', 'until'])))) bad();
    // The Harrow (HARROW): when it comes (roll 0 not yet, 1 not this game, 2 on night `night`; done; the mound's came)
    // and the marks it leaves (its craters, the slams' broken ground, its dead): numbers on the map.
    if (M.hw != null && !(obj(M.hw) && [0, 1, 2].includes(M.hw.roll) && Number.isInteger(M.hw.night) && M.hw.night >= 0 && [0, 1].includes(M.hw.done) && [0, 1].includes(M.hw.mound))) bad();
    for (const k of ['craters', 'cracks', 'husks', 'lans']) if (M[k] != null && !(Array.isArray(M[k]) && M[k].length <= 16 && M[k].every((c) => obj(c) && ['x', 'y', 't'].every((q) => Number.isFinite(c[q])) && c.x >= -1 && c.y >= -1 && c.x <= o.W && c.y <= o.H && (c.a == null || Number.isFinite(c.a)) && (c.h == null || Number.isFinite(c.h))))) bad();
    if (M.huntAt != null && !Number.isFinite(M.huntAt)) bad(); // (the hunt: murmurHunt)
    if (M.huntSeq != null && !(Number.isInteger(M.huntSeq) && M.huntSeq >= 0)) bad();
    if (M.huntFrom != null && !(Number.isInteger(M.huntFrom) && M.huntFrom >= 0)) bad(); // (a mission's: the hunt sooner)
    if (M.seal != null && !(Array.isArray(M.seal) && M.seal.length <= 64 && M.seal.every((d) => obj(d) && ['x', 'y', 'r', 'n'].every((k) => Number.isFinite(d[k]))))) bad(); // (a Sundering Ray's sealed ground)
  }
  // Hollowgate (S.caves, with the S.cave layer): where the colonies, the entrances and the Murmur's nest sites are, plain numbers on the map.
  if (o.caves != null) {
    const C = o.caves, pt = (q, ks) => obj(q) && ks.every((k) => Number.isFinite(q[k])) && q.x >= 0 && q.y >= 0 && q.x < o.W && q.y < o.H;
    if (!obj(C) || !Array.isArray(C.seats) || C.seats.length > 4 || !C.seats.every((q) => pt(q, ['x', 'y']) && typeof q.inside === 'boolean')) bad();
    if (!Array.isArray(C.entrances) || C.entrances.length > 6 || !C.entrances.every((q) => pt(q, ['x', 'y', 'hw']))) bad();
    if (!Array.isArray(C.nests) || C.nests.length > 64 || !C.nests.every((q) => pt(q, ['x', 'y']))) bad();
    if (C.nestsOut != null && (!Array.isArray(C.nestsOut) || C.nestsOut.length > 64 || !C.nestsOut.every((q) => pt(q, ['x', 'y'])))) bad(); // (the surface's: a save from before them has none)
    if (o.cave == null) bad();
  }
  // Space (S.space: spaceSetup): the drifting asteroids' lanes and rocks, the derelict modules, plain numbers on the map.
  if (o.space != null) spaceCheckSave(o, bad);
  if (o.grave != null) graveCheckSave(o, bad); // (The Graveyard: its hulks and the Arbiter)
  if (o.vf != null) vfCheckSave(o, bad); // (The Void Fleet: its stations and rocks)
  if (o.forest != null || (SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).forest) forestCheckSave(o, bad); // (The Giant Forest: its trees)
  if (o.geode != null || (SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).geode) geodeCheckSave(o, bad); // (The Geode: its crystals)
  if (o.cald != null || (SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).caldera) caldCheckSave(o, bad); // (Emerald Caldera: its tubes and surges)
  if (o.stilt != null || (SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).stilts) stiltCheckSave(o, bad); // (Stormhold: its decks and weather)
  if (o.brock != null || (SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).rock) brockCheckSave(o, bad); // (Blackrock: its caves)
  if (o.salt != null || (SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).salt) saltCheckSave(o, bad); // (The Salt Mirror: its crust and trails)
  if (o.fog != null) fogCheckSave(o, bad); // (Fog of war)
  staffCheckSave(o, bad); // (the Missile, Air and Sea commanders)
  if (o.ocean != null) oceanCheckSave(o, bad); // (The Gray Sound: its bridges, vents and hiding kelp)
  // A Contingency battle's landmark (js/landmarks.js): its tiles and its state.
  if (o.landmarks != null) { if (typeof lmCheckSave === 'function') lmCheckSave(o, bad); else bad(); }
  // Passenger Town (townSetup): its rectangle, its blocks' spans, signs and plazas, and its buildings.
  if (o.town != null) {
    const T = o.town, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, span = (a, n) => Array.isArray(a) && a.length <= 64 && a.every((q) => Array.isArray(q) && q.length === 2 && int(q[0], 0, n) && int(q[1], 0, n));
    if (!obj(T) || T.v !== 1 || !int(T.x0, 0, o.W - 1) || !int(T.x1, 0, o.W - 1) || !int(T.y0, 0, o.H - 1) || !int(T.y1, 0, o.H - 1) || (T.ver != null && !int(T.ver, 0, 1e6))) bad();
    if ((T.rad != null && !(Number.isFinite(T.rad) && T.rad >= 0 && T.rad <= Math.max(o.W, o.H))) || (T.lobe != null && !(Number.isFinite(T.lobe) && T.lobe >= 0 && T.lobe <= Math.max(o.W, o.H))) || (T.av != null && !(Array.isArray(T.av) && T.av.length <= o.W * o.H && T.av.every((t) => int(t, 0, o.W * o.H - 1))))) bad(); // (a round town's radius; the avenues' tiles: saves from before them have neither)
    if (!span(T.xs, o.W) || !span(T.ys, o.H) || !Array.isArray(T.signs) || T.signs.length > 8 || !T.signs.every((q) => Array.isArray(q) && q.length === 2 && int(q[0], 0, o.W - 1) && int(q[1], 0, o.H - 1))) bad();
    if (!Array.isArray(T.plazas) || T.plazas.length > 512 || !T.plazas.every((q) => Array.isArray(q) && q.length === 5 && q.every((v) => int(v, 0, Math.max(o.W, o.H))))) bad();
    if (!Array.isArray(T.r) || T.r.length > 8192) bad();
    for (const r of T.r) {
      if (!obj(r) || !ownKey(TOWN_KINDS, r.k) || !Number.isSafeInteger(r.id) || !int(r.x, 0, o.W - 1) || !int(r.y, 0, o.H - 1) || !int(r.w, 1, 16) || !int(r.h, 1, 16) || r.x + r.w > o.W || r.y + r.h > o.H) bad();
      if (!int(r.v, 0, 1e6) || !int(r.hgt, 0, 100) || !obj(r.g) || !['cement', 'alloy', 'chip'].every((g) => int(r.g[g] || 0, 0, 9999)) || Object.keys(r.g).some((g) => !['cement', 'alloy', 'chip'].includes(g))) bad();
      if (!int(r.n0, 0, 99999) || !int(r.cache, 0, TOWN.caches.length) || !(Number.isFinite(r.sen) && r.sen >= 0) || !(Number.isFinite(r.scd || 0) && (r.scd || 0) >= 0) || !int(r.by, 0, 255) || ![0, 1].includes(r.gone)) bad();
    }
  }
  // The Walking Factory (walkerSetup): its loop and yard, where it is, its holder and claim, and the Warbots it built.
  if (o.walker != null) {
    const w = o.walker, fin = (v) => Number.isFinite(v), pl = (v) => Number.isInteger(v) && v >= -1 && v < o.players.length, M = Math.max(o.W, o.H);
    if (!obj(w) || w.v !== 1 || !['cx', 'cy', 'R', 'Y', 'hr', 'x', 'y', 'h', 'od', 'a', 'tx', 'ty', 'prog', 't'].every((k) => fin(w[k]))) bad();
    if (w.R <= 0 || w.R > M || w.Y < 0 || w.Y > M || w.x < -1 || w.y < -1 || w.x > o.W + 1 || w.y > o.H + 1 || w.prog < 0 || w.prog > 1) bad();
    if (![0, 1, 2].includes(w.ph) || ![1, -1].includes(w.dir) || ![0, 1].includes(w.hot) || !pl(w.owner) || !pl(w.cap)) bad();
    if (!Array.isArray(w.home) || w.home.length > 8 || !w.home.every((q) => Array.isArray(q) && q.length === 2 && Number.isInteger(q[0]) && Number.isInteger(q[1]))) bad();
    if (!Array.isArray(w.kids) || w.kids.length > 64 || !w.kids.every((id) => Number.isSafeInteger(id) && id > 0)) bad();
  }
  // The Spine (spineShape): where its bore, neck, mouths and flank crossings are, as tiles.
  if (o.spine != null) {
    const N = o.W * o.H, tiles = (a) => Array.isArray(a) && a.length <= N && a.every((t) => Number.isInteger(t) && t >= 0 && t < N);
    if (!obj(o.spine) || !tiles(o.spine.bore) || !tiles(o.spine.neck) || !tiles(o.spine.flank) || !Array.isArray(o.spine.mouths) || o.spine.mouths.length > 3 || !o.spine.mouths.every(tiles)) bad();
  }
  // High Relay's peak (S.summit: generateMap's `summit`): its Uplink's tile on the map, its sizes plain numbers, a road (its ramp tiles) for each colony.
  if (o.summit != null) {
    const P = o.summit, N = o.W * o.H;
    if (!obj(P) || !['x', 'y', 'r', 'rm', 'rd', 'top'].every((k) => Number.isFinite(P[k])) || !Number.isInteger(P.x) || !Number.isInteger(P.y) || P.x < 0 || P.y < 0 || P.x >= o.W || P.y >= o.H) bad();
    if (!Array.isArray(P.roads) || P.roads.length > 4 || !P.roads.every((r) => Array.isArray(r) && r.length <= 8 && r.every((t) => Number.isInteger(t) && t >= 0 && t < N))) bad();
    if (o.peakFeed != null && !(obj(o.peakFeed) && Number.isInteger(o.peakFeed.by) && o.peakFeed.by >= -1 && o.peakFeed.by < 16 && Number.isFinite(o.peakFeed.t))) bad();
  }
  // The Dam (damShape): each dam's state, its tiles, lake, flood (with when the front reaches each tile) and river.
  if (o.dam != null) {
    const D = o.dam, N = o.W * o.H, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    const tl = (a) => Array.isArray(a) && a.length <= N && a.every((t) => int(t, 0, N - 1));
    if (!obj(D) || D.v !== 1 || !Array.isArray(D.d) || D.d.length > 4 || (D.ver != null && !int(D.ver, 0, 1e6))) bad();
    for (const d of D.d) {
      if (!obj(d) || !int(d.k, 0, o.players.length - 1) || !(Number.isFinite(d.hp) && d.hp >= 0 && d.hp <= DAM.hp) || !int(d.by, 0, 255) || !int(d.mend, 0, 255)) bad();
      if (!Number.isFinite(d.hitT) || !int(d.hitBy, -1, o.players.length - 1) || !Number.isFinite(d.broke) || !int(d.brokeBy, -1, o.players.length - 1)) bad();
      if (![d.x0, d.x1].every((v) => int(v, 0, o.W - 1)) || ![d.y0, d.y1].every((v) => int(v, 0, o.H - 1))) bad();
      if (!['tiles', 'gap', 'lake', 'stream', 'flood', 'chan', 'wet'].every((k) => tl(d[k])) || !Array.isArray(d.fd) || d.fd.length !== d.flood.length || !d.fd.every((v) => int(v, 0, 1e7))) bad();
      if (!int(d.fi, 0, d.flood.length) || !int(d.ri, 0, d.wet.length) || !int(d.li, 0, d.lake.length) || (d.warn != null && !int(d.warn, 0, 255))) bad();
    }
  }
  // A Contingency battle (js/contingency-battle.js): the run and battle, the seats' sides, the clock, the colours, and
  // each seat's cards for the battle (CONT_CARDS keys that act in battle) with the ones already played.
  if (o.contingency != null) {
    const C = o.contingency, n = o.players.length, ints = (a, lo, hi, max = n) => Array.isArray(a) && a.length <= max && a.every((v) => Number.isInteger(v) && v >= lo && v <= hi);
    if (!obj(C) || !Number.isSafeInteger(C.run) || !Number.isSafeInteger(C.battle) || !ints(C.sides, 0, 3) || !Number.isFinite(C.cap) || !Number.isFinite(C.hold) || !/^[0-3]{4}$/.test(String(C.look))) bad();
    if (!Number.isInteger(C.def) || C.def < -1 || C.def >= n || !Number.isInteger(C.at) || !['assault', 'claim', 'murmur', 'surge', 'hollow'].includes(C.kind)) bad();
    if (C.mega0 != null && !ownKey(BDEFS, C.mega0)) bad();
    if (C.surge != null && !(Number.isInteger(C.surge) && C.surge >= -1 && C.surge < n)) bad();
    if (C.hands != null && !(Array.isArray(C.hands) && C.hands.length <= n && C.hands.every((h) => Array.isArray(h) && h.length <= 8 && h.every((k) => ['drop', 'ringfall', 'flare', 'crew'].includes(k))))) bad();
    if (C.used != null && !(Array.isArray(C.used) && C.used.length <= n && C.used.every((u, p) => ints(u, 0, 7, 8) && C.hands && C.hands[p] && u.every((i) => i < C.hands[p].length)))) bad();
    if (C.pre != null && !ints(C.pre, -1, 5)) bad();
    if (C.torch != null && !ints(C.torch, 0, 7)) bad();
    if ((C.cs != null && !ints(C.cs, 0, 3)) || (C.convoy != null && !ints(C.convoy, 0, 2))) bad(); // (the factions: each seat's callsign, sealed orders, relay convoy)
    if (C.ord != null && !(Array.isArray(C.ord) && C.ord.length <= n && C.ord.every((a) => Array.isArray(a) && a.length <= 3 && a.every((k) => typeof k === 'string' && /^[a-z]{2,12}$/.test(k))))) bad();
    if (C.twin != null && ![0, 1].includes(C.twin)) bad();
    if (C.sp != null && !(Array.isArray(C.sp) && C.sp.length <= n && C.sp.every((a) => ints(a, 0, 1e6, 4) && a.length === 4))) bad(); // (the special units: js/contingency-units.js)
    if (C.calls != null && !(Array.isArray(C.calls) && C.calls.length <= 99 && C.calls.every((c) => Array.isArray(c) && c.length === 5 && c.every(Number.isFinite) && Number.isInteger(c[0]) && c[0] >= 0 && c[0] < n && c[2] >= 0 && c[2] < o.W && c[3] >= 0 && c[3] < o.H && Number.isInteger(c[4]) && c[4] > 0 && c[4] <= 128))) bad();
    if (C.waves != null && !(ints(C.waves, 0, 128) && Number.isInteger(C.waveN) && C.waveN >= 0 && C.waveN <= 4)) bad();
  }
  const owner = (p) => p === -1 || (Number.isInteger(p) && !!o.players[p]);
  // What the danger maps and the Murmur's gun cover were last worked out from (updateDanger, murmurGunMap): numbers.
  if (o.dng != null && !(obj(o.dng) && Number.isInteger(o.dng.ep) && (o.dng.n == null || Number.isInteger(o.dng.n)) &&
    Array.isArray(o.dng.g) && o.dng.g.length <= 1e5 && o.dng.g.every((g) => Array.isArray(g) && g.length === 6 && Number.isSafeInteger(g[0]) && owner(g[1]) && ownKey(BDEFS, g[2]) && [3, 4, 5].every((k) => Number.isFinite(g[k]))) &&
    Array.isArray(o.dng.f) && o.dng.f.length <= 1e5 && o.dng.f.every((f) => Array.isArray(f) && (f.length === 4 || f.length === 5) && owner(f[0]) && [1, 2, 3, 4].slice(0, f.length - 1).every((k) => Number.isFinite(f[k]))))) bad();
  if (o.mgn != null && !(obj(o.mgn) && Number.isInteger(o.mgn.ep) && Array.isArray(o.mgn.l) && o.mgn.l.length <= 1e5 && o.mgn.l.every((g) => Array.isArray(g) && g.length === 3 && g.every(Number.isFinite)))) bad();
  // (research under way: a known upgrade and its progress; the rival's next look at it, aiResearch)
  for (const P of o.players) if (!obj(P) || !obj(P.stats) || (P.research && !(obj(P.research) && ownKey(TECHS, P.research.key) && (P.research.t == null || (Number.isFinite(P.research.t) && P.research.t >= 0)))) || (P.labT != null && !Number.isFinite(P.labT)) || (P.labNeed != null && !(obj(P.labNeed) && ownKey(TECHS, P.labNeed.k) && Number.isFinite(P.labNeed.t))) ||
    (P.refitT != null && !Number.isFinite(P.refitT)) || (P.logiT != null && !Number.isFinite(P.logiT)) || (P.refitNeed != null && !(obj(P.refitNeed) && ownKey(REFITS, P.refitNeed.k) && Number.isFinite(P.refitNeed.t)))) bad();
  // (the Refit Works: tiers done for each kind, and the refit under way: REFITS)
  for (const P of o.players) if ((P.refits != null && !(obj(P.refits) && Object.keys(P.refits).every((k) => ownKey(REFITS, k) && Number.isInteger(P.refits[k]) && P.refits[k] >= 0 && P.refits[k] <= REFITS[k].mk.length))) ||
    (P.refit != null && !(obj(P.refit) && ownKey(REFITS, P.refit.key) && ((obj(P.refits) && P.refits[P.refit.key]) || 0) < REFITS[P.refit.key].mk.length && Number.isFinite(P.refit.t) && P.refit.t >= 0))) bad();
  // The Workforce settings (wfOrder): an order of row names, and rows' minimum and cap (whole numbers) and pin. A row this
  // version doesn't know is let through (wfNormOrder leaves it out) as long as it's a plain name.
  for (const P of o.players) if ((P.uf != null && P.uf !== 1) || (P.ufc != null && P.ufc !== 1) || (P.ufLost != null && !(Number.isInteger(P.ufLost) && P.ufLost >= 0)) || (P.ufN != null && !Number.isInteger(P.ufN)) || (P.ufMsgAt != null && !Number.isFinite(P.ufMsgAt))) bad(); // (Work under fire: ORDERS.ufAll, ufCrates, ufDown)
  for (const P of o.players) if (P.wf != null) {
    const W = P.wf, name = (k) => typeof k === 'string' && /^[a-z]{1,16}$/.test(k), n = (v) => v == null || (Number.isInteger(v) && v >= 0 && v <= WF_MAX);
    if (!obj(W) || (W.order != null && !(Array.isArray(W.order) && W.order.length <= 64 && W.order.every(name)))) bad();
    if (W.rows != null && !(obj(W.rows) && Object.keys(W.rows).length <= 64 && Object.keys(W.rows).every((k) => name(k) && obj(W.rows[k]) && n(W.rows[k].min) && n(W.rows[k].cap) && [undefined, 1].includes(W.rows[k].pin)))) bad();
  }
  // A fallen ally (FALLEN): down since t, taken by `by`; the standing teammate it helps command (P.help).
  for (const P of o.players) if ((P.down != null && !(obj(P.down) && Number.isFinite(P.down.t) && owner(P.down.by))) || (P.help != null && !(owner(P.help) && P.help >= 0))) bad();
  const deal = (f) => { if (!obj(f) || !ownKey(GOOD, f.give) || !ownKey(GOOD, f.get)) bad(); };
  for (const P of o.players) if (P.trade != null) {
    if (!obj(P.trade) || (P.trade.sat != null && !obj(P.trade.sat)) || (P.trade.offers != null && !Array.isArray(P.trade.offers))) bad();
    (P.trade.offers || []).forEach(deal); // (a save from before trade routes: its contracts)
    for (const g in P.trade.sat || {}) if (!ownKey(GOOD, g)) bad();
  }
  // The market board everyone shares (S.market: see TERMINAL) and who holds each Trade Post (S.posts: TRADE_POST).
  if (o.market != null) {
    const M = o.market, fin = Number.isFinite;
    if (!obj(M) || !obj(M.sat) || !obj(M.dem) || !Array.isArray(M.log) || M.log.length > TERMINAL.log) bad();
    for (const g in M.sat) if (!ownKey(TRADE_VALUE, g) || !fin(M.sat[g]) || M.sat[g] < TERMINAL.satMin - 1e-9 || M.sat[g] > 1) bad();
    for (const g in M.dem) if (!ownKey(TRADE_VALUE, g) || !fin(M.dem[g]) || M.dem[g] < 1 || M.dem[g] > TERMINAL.buyMax + 1e-9) bad();
    if (!M.log.every((e) => obj(e) && fin(e.t) && owner(e.p) && e.p >= 0 && ownKey(TRADE_VALUE, e.give) && ownKey(TRADE_VALUE, e.get) && Number.isInteger(e.n) && e.n >= 0 && Number.isInteger(e.pay) && e.pay >= 0)) bad();
  }
  if (o.mn != null || o.ls != null || (o.mur && o.mur.z != null)) { if (typeof skiesCheckSave !== 'function') bad(); skiesCheckSave(o, bad); } // (Moving night and Local storms: js/skies.js)
  // (An Outpost site by a relay mast across the water, and the Ferry with its Workers: ttyPostTick.)
  if (o.buildings.some((b) => b.fw !== undefined && !(Number.isInteger(b.fw) && b.fw >= 1 && b.fw <= 6)) || o.bots.some((u) => u.landing && u.landing.crew !== undefined && !(Number.isInteger(u.landing.crew) && u.landing.crew > 0))) bad();
  if (o.terr != null) { if (typeof ttyCheckSave !== 'function') bad(); ttyCheckSave(o, bad, high); } // (Territories: js/territories.js; the surface alone is shared out, not the caves under it)
  if (o.posts != null) {
    if (!Array.isArray(o.posts) || o.posts.length > 64) bad();
    for (const q of o.posts) if (!obj(q) || !Number.isInteger(q.x) || !Number.isInteger(q.y) || q.x < 0 || q.y < 0 || q.x >= o.W || q.y >= o.H ||
      (q.hold != null && !owner(q.hold)) || (q.by != null && !owner(q.by)) || (q.cap != null && !(Number.isFinite(q.cap) && q.cap >= 0 && q.cap <= MEGA.cap)) || (q.t != null && !Number.isFinite(q.t))) bad();
  }
  // Co-op: the people running a shared colony (S.crew, by lockstep player: their name and colony), and the site
  // badges (b.by) that point at them.
  if (o.crew != null && !(Array.isArray(o.crew) && o.crew.length <= 8 && o.crew.every((c) => c === null || (obj(c) && typeof c.n === 'string' && c.n.length <= 16 && owner(c.c) && c.c >= 0)))) bad();
  const tileOk = (t) => Number.isInteger(t) && t >= 0 && t < o.W * o.H;
  // a Maglev line's pylon layout (every spot of a bent line and its bends) and its bends' tiles
  const layoutOk = (l) => Array.isArray(l) && l.length <= Math.ceil(MAGLEV.maxBent / MAGLEV.spacing) + MAGLEV.bends + 1 && l.every((t) => t === -1 || tileOk(t));
  const bendsOk = (l) => Array.isArray(l) && l.length <= MAGLEV.bends && l.every((q) => Array.isArray(q) && q.length === 2 && Number.isInteger(q[0]) && Number.isInteger(q[1]) && q[0] >= 0 && q[0] < o.W && q[1] >= 0 && q[1] < o.H);
  for (const b of o.buildings) {
    if (b.by != null && !(Number.isInteger(b.by) && o.crew && o.crew[b.by])) bad();
    if ((b.was != null && !(owner(b.was) && b.was >= 0)) || (b.hRet != null && !Number.isFinite(b.hRet)) || (b.hBy != null && !owner(b.hBy))) bad(); // (a fallen colony's: FALLEN)
    if (!obj(b) || !ownKey(BDEFS, b.type) || !owner(b.owner) || !Number.isInteger(b.x) || !Number.isInteger(b.y) || b.x < 0 || b.y < 0 || b.x >= o.W || b.y >= o.H) bad();
    for (const c of ['stock', 'inc']) if (b[c] != null) { if (!obj(b[c])) bad(); for (const g in b[c]) if (!ownKey(GOOD, g)) bad(); }
    if (b.route != null) deal(b.route); // a Trade Terminal's route
    // an Earthworks site's job (TERRA): raise or lower to a level, fill or dig
    if (b.tf != null && !(b.type === 'earthwork' && obj(b.tf) && ['up', 'down', 'fill', 'dig', 'soil', 'clear', 'bank', 'trench', 'teeth', 'ewfix', 'cave', 'plug', 'uncave', 'unramp', 'unroad'].includes(b.tf.k) && Number.isInteger(b.tf.to) && b.tf.to >= 0 && b.tf.to <= TERRA.high && Number.isInteger(b.tf.n) && b.tf.n >= 1 && b.tf.n <= TERRA.high)) bad();
    if (b.type === 'earthwork' && b.tf == null) bad();
    if (b.keepStaff != null && b.keepStaff !== 1) bad(); // (Keep staffed: ORDERS.keepStaff)
    if ((b.cy != null && !(b.cy === 1 && CONTAINER.on.includes(b.type))) || (b.cyAt != null && !Number.isFinite(b.cyAt)) || (b.cyN != null && !Number.isSafeInteger(b.cyN))) bad(); // (a yard: CONTAINER; its boxes handled)
    if ((b.uf != null && b.uf !== 1) || (b.aiUf != null && b.aiUf !== 1)) bad(); // (Work under fire: ORDERS.uf, aiUnderFire)
    if (b.keepWk != null && !(Number.isInteger(b.keepWk) && b.keepWk >= 0 && b.keepWk <= crewMost(b))) bad(); // (a Depot's Keep N Workers here: ORDERS.keepWk)
    if (b.deploy != null && !Number.isSafeInteger(b.deploy)) bad(); // (a Rail Station or Ramp a Track Layer is putting up: sim.js doDeploy, layRampUp)
    if (b.keepHl != null && !(Number.isInteger(b.keepHl) && b.keepHl >= 0 && b.keepHl <= HAUL_BASE.most && haulHome(b))) bad(); // (Haulers based here: ORDERS.keepHl)
    for (const k of ['keepTk', 'keepTn']) if (b[k] != null && !(Number.isInteger(b[k]) && b[k] >= 0 && b[k] <= HAUL_BASE.vans && haulHome(b))) bad(); // (Freight Trucks, Tankers based here)
    if (b.aiCrew != null && b.aiCrew !== 1) bad(); // (a rival's own number there: aiDepotCrew)
    // a store's caps (Hold at most: ORDERS.cap, one of CAP_STEPS a good) and a line's traffic (LINE: whole numbers)
    if (b.aiHot != null && b.aiHot !== 1) bad(); // (a rival's own High priority: a fort under attack, aiLogistics, or a Smelter short of what lies ready)
    if (b.forGrove != null && b.forGrove !== true) bad(); // (a rival's Bio Farm resting while a Grove Planter has its Agribot)
    if (b.cap != null && !(obj(b.cap) && Object.keys(b.cap).every((g) => ownKey(GOOD, g) && CAP_STEPS.includes(b.cap[g])))) bad();
    const ints = (a) => Array.isArray(a) && a.length === LINE.mins && a.every((v) => Number.isInteger(v) && v >= 0);
    if (b.ln != null && !(obj(b.ln) && Number.isInteger(b.ln.m) && Number.isInteger(b.ln.t0) && ints(b.ln.g) && ints(b.ln.w) && ints(b.ln.q) && (b.ln.x == null || ints(b.ln.x)))) bad();
    if (b.xd != null && !(Number.isInteger(b.xd) && b.xd >= 2 && b.xd <= 5)) bad(); // (a Ramp planned for an Express lane: its direction)
    if (b.lane != null && (!Array.isArray(b.lane) || !b.lane.every((t) => Number.isInteger(t) && t >= 0 && t < o.W * o.H))) bad();
    // a Maglev Terminal's suspended lines (the lost end's tile, whether it held the pylons, its id and their layout)
    const missOk = (m) => obj(m) && Number.isInteger(m.x) && Number.isInteger(m.y) && m.x >= 0 && m.x < o.W && m.y >= 0 && m.y < o.H && typeof m.near === 'boolean' &&
      (m.key == null || (Number.isSafeInteger(m.key) && m.key > 0)) && (m.layout == null || layoutOk(m.layout)) && (m.bends == null || bendsOk(m.bends));
    if (b.magMissing != null && (b.type !== 'magterm' || !missOk(b.magMissing))) bad();
    if (b.magMissMore != null && (b.type !== 'magterm' || !Array.isArray(b.magMissMore) || b.magMissMore.length >= MAGLEV.hub || !b.magMissMore.every(missOk))) bad();
    // a hub's other lines (Terminal ids), a line site's key end, and the next line a hub's site carries on to
    if (b.magMore != null && (b.type !== 'magterm' || !Array.isArray(b.magMore) || b.magMore.length >= MAGLEV.hub || !b.magMore.every((id) => Number.isSafeInteger(id) && id > 0))) bad();
    if (b.magKey != null && !(Number.isSafeInteger(b.magKey) && b.magKey > 0)) bad();
    for (const k of ['magEditSite', 'magFar']) if (b[k] != null && !(Number.isSafeInteger(b[k]) && b[k] >= 0)) bad(); // (a bends edit: the key Terminal's site, the site's far end)
    if (b.magEdit != null && !(b.type === 'magpylon' && (b.magEdit === 1 || b.magEdit === true))) bad();
    if (b.magNext != null && !(b.type === 'magterm' && Array.isArray(b.magNext) && b.magNext.length === 2 && Number.isInteger(b.magNext[0]) && Number.isInteger(b.magNext[1]) && b.magNext[0] >= 0 && b.magNext[0] < o.W && b.magNext[1] >= 0 && b.magNext[1] < o.H)) bad();
    if (b.magLayout != null && !layoutOk(b.magLayout)) bad();
    if (b.magBends != null && !(BDEFS[b.type] && (BDEFS[b.type].magterm || BDEFS[b.type].pylon) && bendsOk(b.magBends))) bad(); // (a line's bends: on its key Terminal, or its site)
    // a defence aimed at an enemy (ORDERS.focus): the enemy's id, and when it slipped out of reach
    if (b.focus != null && !(canFocus(BDEFS[b.type]) && Number.isSafeInteger(b.focus) && b.focus > 0)) bad();
    if (b.focusOut != null && !(b.focus != null && Number.isFinite(b.focusOut))) bad();
    if (b.gl != null || b.sunk != null || BDEFS[b.type].glass) seaCheckB(o, b, bad); // (a dome's glass, a flooded factory: js/ocean.js)
    // a Mass Driver's aim and goods list (see setMdAim, setMdSend): an id, and up to MASSDRIVER.goods goods with their reserves
    if (b.mdTo != null && !(Number.isSafeInteger(b.mdTo) && b.mdTo >= 0)) bad();
    if (b.mdAxis != null && b.mdAxis !== 'ew' && b.mdAxis !== 'ns') bad();
    if ((b.mnTo != null && !(Number.isInteger(b.mnTo) && b.mnTo >= -1 && b.mnTo < o.players.length)) || (b.mnHold != null && !(Number.isInteger(b.mnHold) && b.mnHold >= -1 && b.mnHold < o.players.length)) || (b.mnAcc != null && !(obj(b.mnAcc) && Object.keys(b.mnAcc).every((g) => ownKey(GOOD, g) && Number.isFinite(b.mnAcc[g]))))) bad(); // (a Mandate Array's target and hold: MANDATE)
    if (b.mdSend != null && !(obj(b.mdSend) && Object.keys(b.mdSend).length <= MASSDRIVER.goods && Object.keys(b.mdSend).every((g) => ownKey(GOOD, g) && Number.isFinite(b.mdSend[g])))) bad();
    for (const k of ['mdFire', 'mdCd', 'mdLast', 'mdShot', 'mdSent', 'mdGot', 'mdCaught']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    // and its plan (mdPlan): the end it charged for, the last it fired to, whether it's the far end, what it ships to each partner
    for (const k of ['mdAt', 'mdNext']) if (b[k] != null && !(Number.isSafeInteger(b[k]) && b[k] >= 0)) bad();
    if (b.mdFar != null && b.mdFar !== 0 && b.mdFar !== 1) bad();
    // a Catcher kit to throw (its tile), a Catcher kit assembling itself, the land a Port or a kit's Catcher claims
    // (Terraforming stage 4: a Sluice's flood, a Sap Head's sap, a Sap Exit's head; tiles on the map, times as numbers)
    if (b.fl != null && !(b.type === 'sluice' && obj(b.fl) && Array.isArray(b.fl.ts) && b.fl.ts.length <= 400 && b.fl.ts.every(tileOk) && Array.isArray(b.fl.d) && b.fl.d.length === b.fl.ts.length && b.fl.d.every((v) => Number.isInteger(v) && v > 0 && v < 1e5) &&
      Array.isArray(b.fl.st) && b.fl.st.length === b.fl.ts.length && b.fl.st.every((v) => Number.isInteger(v) && v >= 0 && v <= 5) && ['t0', 'top', 'n', 'rs'].every((k) => Number.isFinite(b.fl[k])))) bad();
    if (b.sap != null && !(b.type === 'saphead' && obj(b.sap) && Array.isArray(b.sap.route) && b.sap.route.length <= SAP.most && b.sap.route.every(tileOk) && Number.isInteger(b.sap.dug) && b.sap.dug >= 0 && b.sap.dug <= b.sap.route.length &&
      Number.isFinite(b.sap.acc) && Number.isSafeInteger(b.sap.exit) && (b.sap.heard == null || obj(b.sap.heard)))) bad();
    if (b.mdKit != null && !(b.type === 'mdriver' && Array.isArray(b.mdKit) && b.mdKit.length === 2 && Number.isInteger(b.mdKit[0]) && Number.isInteger(b.mdKit[1]) && b.mdKit[0] >= 0 && b.mdKit[1] >= 0 && b.mdKit[0] < o.W && b.mdKit[1] < o.H)) bad();
    if (b.kitT != null && !(b.type === 'catcher' && b.kitT === 1)) bad();
    if (b.claim != null && !(Number.isInteger(b.claim) && b.claim >= 0 && b.claim <= 8)) bad();
    if (b.mdAuto != null && !(obj(b.mdAuto) && Object.keys(b.mdAuto).length <= 64 && Object.keys(b.mdAuto).every((k) => /^[0-9]+$/.test(k) && obj(b.mdAuto[k]) && Object.keys(b.mdAuto[k]).every((g) => ownKey(GOOD, g) && Number.isFinite(b.mdAuto[k][g]))))) bad();
    // on the move (startMove): the site going up, the building it moves; a site's own build time (a megastructure's slow move: MEGA_MOVE, a Viaduct's, a Maglev line's)
    for (const k of ['moving', 'moveFrom']) if (b[k] != null && !(Number.isSafeInteger(b[k]) && b[k] >= 0)) bad();
    if (b.sw != null && !(Number.isFinite(b.sw) && b.sw >= 0)) bad(); // (its half of a swap: startSwap)
    if (b.buildTime != null && !(Number.isFinite(b.buildTime) && b.buildTime >= 0)) bad();
    // a megastructure's state (the Lance: its aim, charge and power; the Shield Dome: its strength): plain numbers and words
    if (b.lAim != null && !(Array.isArray(b.lAim) && b.lAim.length === 2 && Number.isInteger(b.lAim[0]) && Number.isInteger(b.lAim[1]) && b.lAim[0] >= 0 && b.lAim[1] >= 0 && b.lAim[0] < o.W && b.lAim[1] < o.H)) bad();
    if (b.lSrc != null && !['', 'gen', 'reactor'].includes(b.lSrc)) bad();
    for (const k of ['lOn', 'lCharge', 'lReload', 'lReactor', 'lShot', 'lTime', 'dStr', 'dHit', 'dDown', 'dCry', 'dUp']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    // the Sundering Ray (see updateSunder): its aim and blow, wind-up, power and reload, the night it lured; a Quake's crack, a struck nest's quiet night
    if (b.sAim != null && !(Array.isArray(b.sAim) && b.sAim.length === 2 && Number.isInteger(b.sAim[0]) && Number.isInteger(b.sAim[1]) && b.sAim[0] >= 0 && b.sAim[1] >= 0 && b.sAim[0] < o.W && b.sAim[1] < o.H)) bad();
    if (b.sSrc != null && !['', 'gen', 'reactor'].includes(b.sSrc)) bad();
    if (b.sMode != null && !['', 'deep', 'quake'].includes(b.sMode)) bad();
    for (const k of ['sOn', 'sCharge', 'sReload', 'sReactor', 'sShot', 'sTime', 'sLure', 'sQuiet', 'crack']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    // the Orbital Lift (see updateLift): its fall line, the Carrier's reserve, the climber and the goods it sends up
    // the Great Uplink (see updateGup): transmitting, its clock, who began it, jammed by whom, the last alert, power
    if (b.gSrc != null && !['', 'gen', 'reactor'].includes(b.gSrc)) bad();
    for (const k of ['gOn', 'gT', 'gBy', 'gJam', 'gWarn', 'gPow', 'gBest', 'gU']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    // (the Deep Core: its depth, stage, fractions, power and calls; a fallen one's shaft: its colony and its capping)
    for (const k of ['dcT', 'dcStage', 'dcFuel', 'dcGen', 'dcGenT', 'dcCall', 'dcCallN', 'dcWarn', 'dcHeldN', 'capper', 'capT', 'capPaid']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    if (b.dcStage != null && ![0, 1, 2, 3].includes(b.dcStage)) bad();
    if (b.dcSrc != null && !['', 'gen', 'reactor'].includes(b.dcSrc)) bad();
    if (b.dcAcc != null && !(obj(b.dcAcc) && Object.keys(b.dcAcc).every((g) => ['ore', 'crystal', 'uranium'].includes(g) && Number.isFinite(b.dcAcc[g])))) bad();
    if (b.shaft != null && !owner(b.shaft)) bad();
    // (the Atmosphere Engine: its powered time, stage, the spread of its change, its power and Fuel, its calls)
    for (const k of ['aeT', 'aeStage', 'aeP', 'aeFuel', 'aeU', 'aeGenT', 'aeCall', 'aeCallN', 'aeWarn', 'aeWith', 'aeSeed', 'aeUr']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    if (b.aeStage != null && ![0, 1, 2, 3, 4].includes(b.aeStage)) bad();
    if (b.aeSrc != null && !['', 'gen', 'reactor'].includes(b.aeSrc)) bad();
    if (b.aeGens != null && !(Array.isArray(b.aeGens) && b.aeGens.length <= 4 && b.aeGens.every(Number.isInteger))) bad();
    // (its Storm Front: the tile it's centred on, on the map, set only from Rain; when it was set; the lightning's count)
    if (b.aeStorm != null && !(Array.isArray(b.aeStorm) && b.aeStorm.length === 2 && b.aeStorm.every(Number.isInteger) && b.aeStorm[0] >= 0 && b.aeStorm[1] >= 0 && b.aeStorm[0] < o.W && b.aeStorm[1] < o.H && BDEFS[b.type].atmos && (b.aeStage || 0) >= 2)) bad();
    for (const k of ['aeStormT', 'aeBolt']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    if (b.aeBolt != null && !(b.aeBolt >= 0 && b.aeBolt <= STORM.boltEvery)) bad();
    // (Terraforming stage 5: a Reservoir's basin, its fill and power; a Leveller's hill, its cut and power)
    if (b.rv != null && !(BDEFS[b.type].rsv && obj(b.rv) && Number.isInteger(b.rv.lv) && b.rv.lv >= 0 && b.rv.lv <= TERRA.high && [0, 1, 2, 3].includes(b.rv.st) &&
      Array.isArray(b.rv.ts) && b.rv.ts.length >= 1 && b.rv.ts.length <= RSV.max && b.rv.ts.every(tileOk))) bad();
    for (const k of ['rsvT', 'rsvFuel', 'rsvS', 'lvAcc', 'lvFuel']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    for (const k of ['rsvGens', 'lvGens']) if (b[k] != null && !(Array.isArray(b[k]) && b[k].length <= RSV.gens && b[k].every(Number.isSafeInteger))) bad();
    if (b.lvAim != null && !(BDEFS[b.type].lvl && tileOk(b.lvAim))) bad();
    if (b.lvTs != null && !(BDEFS[b.type].lvl && Array.isArray(b.lvTs) && b.lvTs.length <= 4 * (LVL.reach * 2 + 3) ** 2 && b.lvTs.every(tileOk))) bad();
    if (b.lvN != null && !(Number.isInteger(b.lvN) && b.lvN >= 0 && b.lvN <= LVL.batch)) bad();
    if (b.lvDone != null && b.lvDone !== 0 && b.lvDone !== 1) bad();
    // (its ridge: the line it was given, the tiles it raises and the level each goes to, the Stone taken for the next level)
    if (b.rgLine != null && !(BDEFS[b.type].lvl && Array.isArray(b.rgLine) && b.rgLine.length >= 2 && b.rgLine.length <= LVL.ridgeMost && b.rgLine.every(tileOk))) bad();
    if (b.rgTs != null && !(BDEFS[b.type].lvl && Array.isArray(b.rgTs) && Array.isArray(b.rgTo) && b.rgTs.length === b.rgTo.length && b.rgTs.length <= LVL.ridgeMost * (2 * LVL.ridgeSide + 1) ** 2 &&
      b.rgTs.every(tileOk) && b.rgTo.every((v) => Number.isInteger(v) && v >= 0 && v <= TERRA.top))) bad();
    if (b.rgTo != null && b.rgTs == null) bad();
    for (const k of ['rgPaid', 'rgWait', 'rgDone']) if (b[k] != null && b[k] !== 0 && b[k] !== 1) bad();
    if (b.rvNo != null && typeof b.rvNo !== 'string') bad();
    if (b.aeBoltN != null && !(Number.isInteger(b.aeBoltN) && b.aeBoltN >= 0)) bad();
    if (b.lfDir != null && !(Number.isInteger(b.lfDir) && b.lfDir >= 0 && b.lfDir < 8)) bad();
    if (b.lfMove != null && ![0, 1, 2].includes(b.lfMove)) bad();
    if (b.lfLoad != null && b.lfLoad !== '' && !ownKey(LIFT.drops, b.lfLoad)) bad();
    for (const k of ['lfRes', 'lfBoost', 'lfCd', 'lfT', 'lfMul', 'lfPaid', 'lfUps', 'lfDrops', 'lfWarn', 'lfFeed', 'lfWait']) if (b[k] != null && !Number.isFinite(b[k])) bad();
    if (b.lfSend != null && !(obj(b.lfSend) && Object.keys(b.lfSend).length <= LIFT.goods && Object.keys(b.lfSend).every((g) => LIFT_GOODS.includes(g) && Number.isFinite(b.lfSend[g])))) bad();
    // a Murmur tunnel exit (its nest's id) and a Harrow's crater that stays one (b.crater)
    if (b.crater != null && !(b.crater === 1 && b.type === 'burrow')) bad();
    if (b.type === 'burrow' && b.nest != null && !(Number.isSafeInteger(b.nest) && b.nest > 0)) bad();
    // a Murmur nest's alarm (nestAlarm): until when, the shooter's id, when its colony was told
    if (b.alT != null && !(Number.isFinite(b.alT) && isNestB(b))) bad();
    if (b.alId != null && !(Number.isSafeInteger(b.alId) && b.alId >= 0)) bad();
    if (b.alMsg != null && !Number.isFinite(b.alMsg)) bad();
    // the Deep's mound nearer death (DEEP_SURGES): its step, when its next burst comes, its last stand made (DEEP_LAST)
    if (b.deepSurgeTier != null && !(Number.isInteger(b.deepSurgeTier) && b.deepSurgeTier >= 0 && b.deepSurgeTier <= DEEP_SURGES.length && (b.type === 'mound' || b.type === 'maw'))) bad();
    if (b.deepSurgeAt != null && !Number.isFinite(b.deepSurgeAt)) bad();
    if (b.deepLast != null && !(b.deepLast === 1 && b.type === 'mound')) bad();
    // a Murmur nest's tunnel branches (see murmurGrow): each its head and goal tiles and the tiles it has left to dig
    if (b.br != null && !(Array.isArray(b.br) && b.br.every((e) => obj(e) && [e.h, e.g].every((t) => Number.isInteger(t) && t >= -1 && t < o.W * o.H) && Number.isFinite(e.k)))) bad();
  }
  for (const u of o.bots) if (!obj(u) || !ownKey(BOTS, u.type) || !owner(u.owner) || !Number.isFinite(u.x) || !Number.isFinite(u.y) || (u.carry != null && !ownKey(GOOD, u.carry)) || (u.drag && !ownKey(BOTS, u.drag)) ||
    (u.pose != null && !['walk', 'feed', 'spit', 'dig', 'under', 'up', 'slam', 'hurt', 'fly', 'down'].includes(u.pose)) || (u.charge != null && !Number.isFinite(u.charge))) bad();
  for (const u of o.bots) {
    // (a warbot's Shift-queued orders: up to ORDER_QUEUE.max steps, each a move to a tile or a building or robot by id: queueTick)
    if (u.oq != null && !(Array.isArray(u.oq) && u.oq.length >= 1 && u.oq.length <= ORDER_QUEUE.max && u.oq.every((st) => Array.isArray(st) &&
      (st[0] === 'm' ? st.length === 3 && Number.isInteger(st[1]) && Number.isInteger(st[2]) && st[1] >= 0 && st[2] >= 0 && st[1] < o.W && st[2] < o.H
        : ['a', 'h', 'g', 'r'].includes(st[0]) && st.length === 2 && Number.isSafeInteger(st[1]) && st[1] > 0)))) bad();
    if (u.task?.arterialTiles != null && (!Number.isSafeInteger(u.task.arterialTiles) || u.task.arterialTiles < 0)) bad();
    if (u.idleSince != null && (!Number.isFinite(u.idleSince) || u.idleSince < 0)) bad();
    if ((u.lowT != null && !Number.isFinite(u.lowT)) || (u.lowAt != null && !Number.isFinite(u.lowAt)) || (u.task?.job != null && !Number.isSafeInteger(u.task.job))) bad(); // (a carrier too low for a job that waits: carrierWaits)
    if ((u.fillN != null && !(Number.isSafeInteger(u.fillN) && u.fillN > 0)) || (u.fillT != null && !Number.isFinite(u.fillT))) bad(); // (enemies on its way to fill up: fillBarred)
    if (u.base != null && !(Number.isSafeInteger(u.base) && u.base >= 0)) bad(); // (based at a Depot: crewDepots)
    // A Grader under your orders (GRADER_HAND): its spot (a tile on the map), its site (an id), driving to its spot.
    if ((u.gPost != null || u.gJob != null) && !BOTS[u.type].grader) bad();
    if (u.gPost != null && !(obj(u.gPost) && Number.isInteger(u.gPost.i) && Number.isInteger(u.gPost.j) && u.gPost.i >= 0 && u.gPost.j >= 0 && u.gPost.i < o.W && u.gPost.j < o.H)) bad();
    if (u.gJob != null && !(Number.isSafeInteger(u.gJob) && u.gJob > 0)) bad();
    if (u.task?.type === 'stand' && !(Number.isInteger(u.task.i) && Number.isInteger(u.task.j) && u.task.i >= 0 && u.task.j >= 0 && u.task.i < o.W && u.task.j < o.H && (u.task.target == null || (Number.isSafeInteger(u.task.target) && u.task.target > 0)))) bad(); // (Hold: orderStand)
    // A Destroyer (sim.js "Warships"): its magazine, and its order's tiles and ids.
    if (BOTS[u.type].destroyer && u.dryT != null && !Number.isFinite(u.dryT)) bad();
    if (BOTS[u.type].destroyer && u.mag != null && !(Number.isFinite(u.mag) && u.mag >= 0 && u.mag <= DESTROYER.mag)) bad(); // (a Line Ship's u.mag is its own: CAPITAL)
    if (BOTS[u.type].destroyer && u.task) {
      const T = u.task, tile = (i, j) => Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < o.W && j < o.H, id = (v) => v == null || (Number.isSafeInteger(v) && v >= 0);
      if (!['nmove', 'nhold', 'nattack', 'escort', 'patrol', 'nhome'].includes(T.type) && !(T.type === 'nlegs' && o.stilt)) bad(); // (nlegs: Stormhold)
      if ((T.type === 'nmove' || T.type === 'nhold' || T.type === 'patrol') && !tile(T.i, T.j)) bad();
      if (T.type === 'patrol' && !(tile(T.k, T.l) && [0, 1].includes(T.leg))) bad();
      if (!id(T.target) || !id(T.foe) || !id(T.port) || (T.at != null && !Number.isFinite(T.at)) || (T.re != null && !(T.re && typeof T.re === 'object' && !Array.isArray(T.re) && (['nmove', 'nhold', 'nattack', 'escort', 'patrol'].includes(T.re.type) || (T.re.type === 'nlegs' && !!o.stilt))))) bad();
    }
    if (u.task?.type === 'gpark' && !(Number.isInteger(u.task.i) && Number.isInteger(u.task.j) && u.task.i >= 0 && u.task.j >= 0 && u.task.i < o.W && u.task.j < o.H)) bad();
    if (u.stunT != null && !Number.isFinite(u.stunT)) bad();
    // (js/contingency-units.js: a special unit's clocks, a robot knocked over by a jet)
    const at = (x, y) => x >= 0 && x < o.W && y >= 0 && y < o.H;
    if (u.sp != null && !(obj(u.sp) && Object.values(u.sp).every(Number.isFinite) && ['x', 'y', 'no', 'at', 'gun', 'gun2', 'pour', 'tile'].every((k) => ownKey(u.sp, k)) && at(u.sp.x, u.sp.y))) bad();
    if (u.toss != null && !(Array.isArray(u.toss) && u.toss.length === 5 && u.toss.every(Number.isFinite) && at(u.toss[0], u.toss[1]) && at(u.toss[2], u.toss[3]) && u.toss[4] <= o.time)) bad();
    if (u.ammoCr != null && !(Number.isInteger(u.ammoCr) && u.ammoCr >= 0 && u.ammoCr < botAmmoShots(u.type))) bad(); // (the spare shots of a part-used Ammo: reloadAmmo)
    if (u.deepGuard != null && u.deepGuard !== true) bad(); // (one of the Deep's own defenders: DEEP_SURGES)
    // A creature fighting an armed robot (its id, until when) or falling back from one (how often tonight): murmurThreat.
    if (u.task?.thr != null && !(Number.isSafeInteger(u.task.thr) && u.task.thr >= 0)) bad();
    if (u.task?.av != null && !(Number.isInteger(u.task.av) && u.task.av >= 0 && u.task.av <= 99)) bad();
    if (u.task?.back != null && !(Number.isFinite(u.task.back) && u.task.back >= 0 && u.task.back <= 1e4)) bad(); // (walkPick; past 100 for a Grader far from its Fuel Station, in games saved up to Dec 23 2026: graderDispatch)
    for (const k of ['thrT', 'scat', 'sx', 'sy']) if (u.task?.[k] != null && !Number.isFinite(u.task[k])) bad(); // (stunned by a Sundering Ray's Quake)
    if (u.task?.waitT != null && !(Number.isFinite(u.task.waitT) && (u.task.via == null || Number.isSafeInteger(u.task.via)))) bad(); // (a Worker waiting at a site for goods)
    // The Harrow: its task (its colony, what it's after, its phase, its route as tiles) and the Scuttlers on its back.
    if (u.riders != null && !(Number.isInteger(u.riders) && u.riders >= 0 && u.riders <= HARROW.riders)) bad();
    if (u.task?.type === 'harrow') {
      const t = u.task;
      if (u.type !== 'harrow' || !Number.isInteger(t.p) || !o.players[t.p] || !['up', 'go', 'slam'].includes(t.ph) || !['born', 'slamAt'].every((k) => Number.isFinite(t[k]))) bad();
      for (const k of ['tb', 're', 'pi', 'hit', 'miss', 'rest']) if (t[k] != null && !Number.isFinite(t[k])) bad();
      if (t.dp != null && !(t.dp === 1 && o.uc && o.uc.open)) bad();
      if (t.path != null && !(Array.isArray(t.path) && t.path.length <= o.terrain.length && t.path.every((q) => Number.isInteger(q) && q >= 0 && q < o.terrain.length))) bad();
    } else if (u.type === 'harrow' && u.task != null) bad();
    // A Lantern (LANTERN): its colony, the building it's after, its phase and the ones it has drained; how high it is.
    if (u.type === 'lantern' ? !(obj(u.task) && u.task.type === 'lantern' && o.players[u.task.p] && ['go', 'down', 'feed', 'up'].includes(u.task.ph) && Number.isSafeInteger(u.task.b) && Number.isFinite(u.task.t) && Array.isArray(u.task.done) && u.task.done.length < 5000 && u.task.done.every(Number.isSafeInteger) && Number.isFinite(u.alt) && u.alt >= 0 && u.alt <= 1) : u.task?.type === 'lantern') bad();
    if (u.recycleTo != null && !(Number.isSafeInteger(u.recycleTo) && u.recycleTo >= 0)) bad();
    // A train's rail signals (sim.js: trainAhead, trainGiveWay): sections claimed ahead and the tiles its wagons stand
    // on (tiles), the train it waits for and how long, a collision's stop, and standing aside for another train.
    const tiles = (a, n) => Array.isArray(a) && a.length <= n && a.every((t) => Number.isInteger(t) && t >= 0 && t < o.W * o.H);
    if (u.resv != null && !tiles(u.resv, 400)) bad();
    if (u.rtail != null && !tiles(u.rtail, 8)) bad();
    if (u.rwait != null && !(Number.isSafeInteger(u.rwait) && u.rwait >= 0)) bad();
    for (const k of ['rwaitT', 'rstop', 'qT']) if (u[k] != null && !Number.isFinite(u[k])) bad();
    if (u.rev != null && !(obj(u.rev) && BOTS[u.type].rail && Number.isSafeInteger(u.rev.from) && Number.isInteger(u.rev.goal) && Number.isFinite(u.rev.t0) &&
      Number.isSafeInteger(u.rev.st) && tiles(u.rev.back, 80))) bad();
    if (u.task?.type === 'strip' && (!Number.isSafeInteger(u.task.r) || !(Number.isInteger(u.task.tile) && u.task.tile >= 0 && u.task.tile < o.W * o.H) || !Number.isFinite(u.task.w) || !Number.isInteger(u.task.n) ||
      !obj(u.task.load) || Object.keys(u.task.load).some((g) => !['cement', 'alloy', 'chip'].includes(g) || !Number.isInteger(u.task.load[g])))) bad(); // (Passenger Town: stripping a building)
    // A creature out after what shot at its nest (murmurAvenge): the shooter, the nest, a guard's flag, the Wall in the
    // way, and a pack's raid to go back to.
    if (u.task?.type === 'avenge' && (!BOTS[u.type].wild || !(Number.isSafeInteger(u.task.target) && u.task.target >= 0) || !(Number.isSafeInteger(u.task.n) && u.task.n > 0) ||
      (u.task.g != null && u.task.g !== 1) || (u.task.wall != null && !(Number.isSafeInteger(u.task.wall) && u.task.wall >= 0)) ||
      ['x', 'y'].some((k) => u.task[k] != null && !Number.isInteger(u.task[k])) || (u.task.until != null && !Number.isFinite(u.task.until)))) bad();
    if (u.task?.type === 'clear' && (!BOTS[u.type].build || !(Number.isInteger(u.task.tile) && u.task.tile >= 0 && u.task.tile < o.W * o.H) || !['go', 'work'].includes(u.task.phase) || !Number.isFinite(u.task.prog))) bad(); // (Paths → Clear: clearing a tile)
    if (u.task?.type === 'dammend' && (!(o.dam && Number.isInteger(u.task.d) && o.dam.d && o.dam.d[u.task.d]) || !(Number.isInteger(u.task.tile) && u.task.tile >= 0 && u.task.tile < o.W * o.H) || !['go', 'mend'].includes(u.task.phase))) bad(); // (The Dam: shoring one up)
    if (u.task?.type === 'ewshoot' && (!BOTS[u.type].army || !(Number.isInteger(u.task.tile) && u.task.tile >= 0 && u.task.tile < o.W * o.H) ||
      !(Number.isInteger(u.task.go) && u.task.go >= -1 && u.task.go < o.W * o.H) || !(Number.isFinite(u.task.acc) && u.task.acc >= 0 && u.task.acc < 1) ||
      (u.task.miss != null && !(Number.isInteger(u.task.miss) && u.task.miss >= 0)))) bad(); // (stage 4: shooting an earthwork tile)
    if (u.task?.type === 'recycle' && (!(Number.isSafeInteger(u.task.bld) && u.task.bld > 0) ||
      (u.task.t != null && (!Number.isFinite(u.task.t) || u.task.t < 0)))) bad();
  }
  if (o.settings != null) {
    const st = o.settings;
    if (st.size === PLANETARY_SIZE) {
      const max = SIZE_PRESETS[PLANETARY_SIZE];
      if (st.players > 2 || o.W * high > max.w * max.h) bad();
    }
    if (st.upgrades != null && !UPGRADE_LEVELS.includes(st.upgrades)) bad();
    if (st.biome2 != null && !secondBiomeAllowed(st.biome2, st.biome, st.size, st.shape)) bad();
    if (st.biomeBoundary != null && (!st.biome2 || !Number.isFinite(st.biomeBoundary) || Math.abs(st.biomeBoundary) > 1)) bad();
    if (!obj(st) || (st.biome != null && !ownKey(BIOMES, st.biome)) || (st.shape != null && !(Number.isInteger(st.shape) && st.shape >= 0 && st.shape < SHAPE_PRESETS.length))) bad();
    if (st.murmur != null && !murmurLevelOk(st.murmur)) bad();
    if (st.scars != null && !scarsOk(st.scars)) bad();
    if (st.mega != null && typeof st.mega !== 'boolean') bad();
    if (st.upWin != null && typeof st.upWin !== 'boolean') bad();
    if (st.supply != null && typeof st.supply !== 'boolean') bad();
  }
  baseMoveCheckSave(o, bad, o.H); // (a Command Base on the move: BASE_MOVE in js/sim.js)
  advCheckSave(o, bad); // (Titanium: its switch, and what js/titanium.js, js/plate.js and js/parts.js keep)
  if (o.farWork !== undefined && o.farWork !== 1 && o.farWork !== 2) bad(); // (farWorks; a save from before has none)
  if (o.region != null || o.world != null) worldCheckSave(o, bad); // (Ithaca I: js/worldmap.js)
  if (o.mission) {
    const M = o.mission;
    if (!obj(M) || ![0, 1, 2, 3, 4].includes(M.diff) || (!M.lv5 && M.diff > 2)) bad();
    for (const k of ['greenWant', 'greenPct', 'greenRun', 'hullX', 'hullY', 'stormCalm', 'calmRun', 'harrowAt', 'lanternAt']) if (M[k] != null && !Number.isFinite(M[k])) bad(); // (the Atmosphere Engine's missions)
    if (M.id === 'arterial' && (![M.arterialDepot, M.arterialRuns].every((n) => Number.isSafeInteger(n) && n >= 0) || M.arterialDepot === 0)) bad();
    if (typeof MISSIONS !== 'undefined' && !(MISSIONS.some((m) => m.id === M.id) || (Number.isInteger(M.k) && MISSIONS[M.k]))) bad();
  }
  // The Hollow's places (S.hollow) and its tremors (S.tremor): plain numbers, every place on the map.
  if (o.hollow != null) {
    const H0 = o.hollow, at = (p) => obj(p) && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x < o.W && p.y < o.H;
    if (!obj(H0) || !at(H0.deep)) bad();
    for (const k of ['breaches', 'masses', 'nests']) if (!Array.isArray(H0[k]) || !H0[k].every(at)) bad();
    if (!H0.breaches.every((b) => Number.isFinite(b.r))) bad();
    if (!Array.isArray(H0.pillars) || !H0.pillars.every((t) => Number.isInteger(t) && t >= 0 && t < o.W * o.H)) bad();
    if (H0.chambers != null && !(Array.isArray(H0.chambers) && H0.chambers.every(at))) bad(); // (older saves have none: drawn without them)
  }
  if (o.tremor != null && !(obj(o.tremor) && Number.isFinite(o.tremor.next) && (o.tremor.rock == null || Array.isArray(o.tremor.rock)))) bad();
  // Aircraft wrecks (S.wrecks, see crashLand): numbers, a plain word for the aircraft, the tiles under it on the map.
  if (o.wrecks != null && !(Array.isArray(o.wrecks) && o.wrecks.length <= 4 * WRECK_MAX && o.wrecks.every((w) => obj(w) && Number.isInteger(w.id) &&
    ['x', 'y', 'a', 't'].every((k) => Number.isFinite(w[k])) && typeof w.type === 'string' && /^[a-z][a-z0-9]{0,23}$/i.test(w.type) && owner(w.owner) &&
    Array.isArray(w.tiles) && w.tiles.length > 0 && w.tiles.length <= 16 && w.tiles.every(tileOk)))) bad();
  // Terraforming stage 3's seams (S.seams, see t3SeamsMake): numbered in order, on the map, Ore or Crystal, a few tiles each.
  // Terraforming stage 5: a lake made (S.rsvLake), and the greening meter (S.gm: counts, kinds, its last hour's share).
  if (o.rsvLake != null && o.rsvLake !== 1) bad();
  if (o.gm != null && !(obj(o.gm) && Number.isInteger(o.gm.of) && o.gm.of >= 0 && o.gm.of <= o.W * o.H && ['n', 'k', 'h'].every((k) => Array.isArray(o.gm[k]) && o.gm[k].length <= 64 && o.gm[k].every(Number.isFinite)))) bad();
  if (o.seamR != null && !(Number.isInteger(o.seamR) && o.seamR > high && o.seamR <= o.H)) bad();
  if (o.seams != null && !(Array.isArray(o.seams) && o.seams.length <= o.W * o.H && o.seams.every((e, k) => obj(e) && e.id === k + 1 &&
    Number.isInteger(e.x) && Number.isInteger(e.y) && e.x >= 0 && e.y >= 0 && e.x < o.W && e.y < o.H && (e.g === 'ore' || e.g === 'crystal') &&
    Array.isArray(e.t) && e.t.length >= 1 && e.t.length <= 16 && e.t.every(tileOk) && Number.isInteger(e.m) && e.m > 0 && e.m <= 1000 &&
    Number.isInteger(e.n) && e.n >= 0 && e.n <= e.m && Number.isInteger(e.f) && e.f >= 0 && e.f < 1 << 8))) bad();
  // War scars: craters and ash as tile and value pairs, scrap piles and bones (numbers on the map).
  for (const k of SPARSE_LAYERS) if (o[k] != null && !(Array.isArray(o[k]) && o[k].length % 2 === 0 && o[k].length <= 2 * o.W * o.H &&
    o[k].every((v, n) => (n % 2 ? Number.isInteger(v) && v > 0 && v < 256 : tileOk(v))))) bad();
  const onMap = (e) => obj(e) && Number.isFinite(e.x) && Number.isFinite(e.y) && e.x >= 0 && e.y >= 0 && e.x < o.W && e.y < o.H;
  if (o.scrap != null && !(Array.isArray(o.scrap) && o.scrap.length <= 2 * SCARS.scrapMax && o.scrap.every((s) => onMap(s) && Number.isSafeInteger(s.id) &&
    ['n', 'k', 'c', 'a'].every((k) => Number.isFinite(s[k])) && (s.o == null || owner(s.o)) && (s.w == null || Number.isSafeInteger(s.w))))) bad();
  if (o.bones != null && !(Array.isArray(o.bones) && o.bones.length <= 2 * SCARS.bonesMax && o.bones.every((b) => onMap(b) && Number.isFinite(b.k) && Number.isFinite(b.a)))) bad();
  // The Lance of Corvane's cuts across the map (S.cuts, see lanceFire): numbers on the map.
  if (o.cuts != null && !(Array.isArray(o.cuts) && o.cuts.length <= 4 * LANCE.cutsMax && o.cuts.every((c) => obj(c) && ['x0', 'y0', 'x1', 'y1', 't'].every((k) => Number.isFinite(c[k])) && owner(c.o) && (c.w == null || (Number.isFinite(c.w) && c.w > 0 && c.w <= 8)) &&
    [c.x0, c.x1].every((x) => x >= -1 && x <= o.W + 1) && [c.y0, c.y1].every((y) => y >= -1 && y <= o.H + 1)))) bad();
  // The Sundering Ray's ripples and their marks (S.sunders, see sunderFire): numbers on the map, a blow's kind, owners.
  if (o.sunders != null && !(Array.isArray(o.sunders) && o.sunders.length <= 4 * SUNDER.keep && o.sunders.every((w) => obj(w) && ['id', 'x0', 'y0', 'x1', 'y1', 't', 'at', 'f', 'b'].every((k) => Number.isFinite(w[k])) &&
    (w.m === 'deep' || w.m === 'quake') && owner(w.o) && (w.done === 0 || w.done === 1) && [w.x0, w.x1].every((x) => x >= -1 && x <= o.W + 1) && [w.y0, w.y1].every((y) => y >= -1 && y <= o.H + 1)))) bad();
  if (o.clr != null && Array.isArray(o.clr) && !o.clr.every((v, n) => n % 2 === 0 || (Array.isArray(o.players) && v <= o.players.length))) bad(); // (ground marked to clear: an owner + 1)
  for (const k of ['crkN', 'sunderSeq', 'clrN']) if (o[k] != null && !(Number.isSafeInteger(o[k]) && o[k] >= 0)) bad();
  // Orbital Lift cables coming down (S.liftFalls, see liftFall): numbers, a direction, owners, the anchor on the map.
  if (o.liftFalls != null && !(Array.isArray(o.liftFalls) && o.liftFalls.length <= 64 && o.liftFalls.every((f) => obj(f) && ['id', 't', 'k', 'sp', 'n', 'ax', 'ay'].every((k) => Number.isFinite(f[k])) &&
    Number.isInteger(f.d) && f.d >= 0 && f.d < 8 && owner(f.o) && Number.isFinite(f.by) && f.ax >= 0 && f.ay >= 0 && f.ax < o.W && f.ay < o.H && f.n >= 0 && f.n <= o.W + o.H))) bad();
  // Radiation zones and reactor ruins (S.rads, S.ruins: see radAdd, reactorDown): numbers, owners, places on the map.
  if (o.rads != null && !(Array.isArray(o.rads) && o.rads.length <= 4 * RAD.max && o.rads.every((z) => onMap(z) && ['id', 'r', 'cr', 't0', 'life'].every((k) => Number.isFinite(z[k])) &&
    z.r > 0 && z.r <= 32 && z.life > 0 && (z.k === 0 || z.k === 1) && owner(z.o)))) bad();
  if (o.ruins != null && !(Array.isArray(o.ruins) && o.ruins.length <= 4 * RAD.ruins && o.ruins.every((r) => onMap(r) && Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isFinite(r.id) && Number.isFinite(r.t) && owner(r.o)))) bad();
  // Buildings' ruins (S.bruin, see bruinAdd): a building type, a tile on the map, numbers, an owner.
  if (o.bruin != null && !(Array.isArray(o.bruin) && o.bruin.length <= 4 * BRUIN.max && o.bruin.every((r) => onMap(r) && Number.isInteger(r.x) && Number.isInteger(r.y) && ownKey(BDEFS, r.ty) &&
    Number.isFinite(r.id) && Number.isFinite(r.t) && Number.isFinite(r.sp) && (r.ax === 0 || r.ax === 1) && owner(r.o)))) bad();
  // Mass Driver canisters in flight (S.cans, see mdLaunch): numbers, owners, goods, places on the map.
  if (o.cans != null && !(Array.isArray(o.cans) && o.cans.length <= 4096 && o.cans.every((m) => obj(m) && owner(m.owner) && obj(m.goods) &&
    Object.keys(m.goods).every((g) => ownKey(GOOD, g) && Number.isFinite(m.goods[g])) && ['id', 'from', 'to', 't', 'dur', 'hp'].every((k) => Number.isFinite(m[k])) && m.dur > 0 && (m.kit == null || m.kit === 1) &&
    [m.x0, m.x1].every((x) => Number.isFinite(x) && x >= 0 && x <= o.W) && [m.y0, m.y1].every((y) => Number.isFinite(y) && y >= 0 && y <= o.H)))) bad();
  // The Ring drizzle (S.drizzle, see updateDrizzle): its clock, its deposits and the pieces in the sky, numbers and tiles.
  if (o.drizzle != null) {
    const D = o.drizzle, rk = (r) => r === R_ORE || r === R_CRYSTAL || r === R_URANIUM, tile2 = (t) => t === -1 || tileOk(t);
    if (!obj(D) || !Number.isFinite(D.next) || !Number.isInteger(D.n) || !Array.isArray(D.spots) || D.spots.length > 64 ||
      !D.spots.every((z) => obj(z) && tileOk(z.t) && tile2(z.u) && rk(z.r) && Number.isFinite(z.at)) ||
      (D.fall != null && !(obj(D.fall) && Number.isFinite(D.fall.at) && rk(D.fall.r) && Number.isInteger(D.fall.amt) && D.fall.amt > 0 && D.fall.amt < 256 &&
        Array.isArray(D.fall.tiles) && D.fall.tiles.length <= 8 && D.fall.tiles.every((pr) => Array.isArray(pr) && pr.length === 2 && pr.every(tile2))))) bad();
  }
  // The Bloom tide (S.bt, see tideTick): its clock and its patches, numbers and tiles on the map.
  if (o.bt != null) {
    const B = o.bt, int = Number.isInteger;
    if (!obj(B) || !Number.isFinite(B.next) || !int(B.n) || B.n < 0 || ![0, 1].includes(B.warned) || !int(B.id) || B.id < 1 || !int(B.v) || !Array.isArray(B.ps) || B.ps.length > 64) bad();
    for (const P of B.ps) if (!obj(P) || !int(P.id) || !int(P.o) || P.o < 0 || P.o >= o.players.length || !int(P.x) || !int(P.y) || P.x < 0 || P.y < 0 || P.x >= o.W || P.y >= o.H ||
      !int(P.r) || P.r < 0 || P.r > (BLOOM_TIDE.most - 1) / 2 || !Number.isFinite(P.t0) || ![0, 1].includes(P.cut) || !Array.isArray(P.tiles) || P.tiles.length > BLOOM_TIDE.most * BLOOM_TIDE.most || !P.tiles.every(tileOk)) bad();
  }
  // Flood season (S.fs, see fsTick): its clock, the flood under way and its tiles on the map, the farms' spell after.
  if (o.fs != null) {
    const F = o.fs;
    if (!obj(F) || !['next', 't0', 't1', 'boost'].every((k) => Number.isFinite(F[k])) || !Number.isInteger(F.n) || !Number.isInteger(F.v) || ![0, 1].includes(F.on) || !Array.isArray(F.tiles) ||
      F.tiles.length > o.W * o.H || !F.tiles.every(tileOk) || (F.gap != null && !(Array.isArray(F.gap) && F.gap.length === 2 && F.gap.every(Number.isFinite)))) bad();
  }
  // The Hard Crossing's seasons (S.sn, see updateSeason): winter or not, the next change, how many there have been, the warning and the closing given.
  if (o.sn != null) {
    const F = o.sn;
    if (!obj(F) || !Number.isFinite(F.next) || !Number.isInteger(F.n) || F.n < 0 || ![F.w, F.warned, F.cl].every((v) => v === 0 || v === 1) || !o.tidal) bad();
  }
  // The Ring eclipse (S.ecl, see eclTick): its clock, the dark under way and the packs it brought up.
  if (o.ecl != null) {
    const E = o.ecl;
    if (!obj(E) || !['next', 't0', 't1'].every((k) => Number.isFinite(E[k])) || !Number.isInteger(E.n) || ![0, 1].includes(E.dark) || !Array.isArray(E.pack) || E.pack.length > 64 ||
      !E.pack.every(Number.isSafeInteger) || (E.gap != null && !(Array.isArray(E.gap) && E.gap.length === 2 && E.gap.every(Number.isFinite)))) bad();
  }
  // The Carrier drop (S.cd, see cdTick): its clock, and the pod on its way or down, on the map.
  if (o.cd != null) {
    const C = o.cd, P = obj(C) ? C.pod : null;
    if (!obj(C) || !Number.isFinite(C.next) || !Number.isInteger(C.n) || (C.gap != null && !(Array.isArray(C.gap) && C.gap.length === 2 && C.gap.every(Number.isFinite))) ||
      (P != null && !(obj(P) && Number.isInteger(P.x) && Number.isInteger(P.y) && P.x >= 0 && P.y >= 0 && P.x < o.W && P.y < o.H && Number.isFinite(P.at) && Number.isInteger(P.n) && (P.down === 0 || P.down === 1)))) bad();
  }
  if (o.event) {
    const E = o.event;
    if (!obj(E) || !ownKey(EVENTS, E.type) || (E.offers != null && !obj(E.offers))) bad();
    for (const p in E.offers || {}) deal(E.offers[p]);
  }
  // Army Groups (sim.js): each its badge, name, home, size, standing order and flag; a unit's group, a flag's group.
  if (o.agroups != null) {
    const id = (v) => Number.isSafeInteger(v) && v >= 0, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    const pt = (q) => Array.isArray(q) && q.length === 2 && int(q[0], 0, o.W - 1) && int(q[1], 0, o.H - 1);
    if (!Array.isArray(o.agroups) || o.agroups.length > AGROUP.max * o.players.length) bad();
    for (const g of o.agroups) {
      if (!obj(g) || !id(g.id) || !owner(g.owner) || g.owner < 0 || !int(g.n, 1, AGROUP.max) || typeof g.name !== 'string' || g.name.length > AGROUP.nameMax || /[<>";\u0000-\u001f]/.test(g.name)) bad(); // (not agCleanName again: one given on an older version, that lets other letters in, must not lock its game)
      if (!int(g.size, 1, AGROUP.maxSize) || ![0, 1].includes(g.paused) || !id(g.flag) || (g.pendT != null && !Number.isFinite(g.pendT))) bad();
      const h = g.home;
      if (!obj(h) || (h.b != null ? !id(h.b) : !(int(h.x, 0, o.W - 1) && int(h.y, 0, o.H - 1)))) bad();
      const d = g.ord;
      if (!obj(d) || !ownKey(AG_ORDERS, d.k) || !Array.isArray(d.pts) || (d.k !== 'cmd' && d.pts.length > AG_ORDERS[d.k].pts[1]) || !d.pts.every(pt) || !int(d.at || 0, 0, 4) ||
        (d.t != null && !Number.isFinite(d.t)) || (d.done != null && ![0, 1].includes(d.done)) || (d.r != null && !AGROUP.radii.includes(d.r)) || (d.g != null && !id(d.g))) bad();
      // (stage 2: a raid's state; the group's behaviours; when it was last hit)
      if ((d.rep != null && ![0, 1].includes(d.rep)) || (d.tk != null && !['b', 'u', 'road'].includes(d.tk)) || (d.tg != null && !id(d.tg)) ||
        [d.n0, d.n, d.hits].some((v) => v != null && !int(v, 0, 1e6)) || (d.why != null && !ownKey(AG_RAID_WHY, d.why)) ||
        (d.sx != null && !(int(d.sx, 0, o.W - 1) && int(d.sy, 0, o.H - 1))) || (d.lookT != null && !Number.isFinite(d.lookT))) bad();
      // (a commander: sim.js "Commanders")
      if (d.k === 'cmd') {
        const n = (v, lo, hi) => v == null || (Number.isFinite(v) && v >= lo && v <= hi), P2 = (q) => q == null || pt(q), G1 = ownKey(CMD_GOALS, d.goal) ? CMD_GOALS[d.goal].pts : [9, 0];
        if (d.pts.length < G1[0] || d.pts.length > G1[1] || !id(d.tb) || !id(d.sub ?? 0) || !id(d.tg ?? 0) || !int(d.st, 0, 2) || !int(d.sh, 0, 100) || !CMD_GOALS[d.goal].phs.includes(d.ph) || !ownKey(CMD_SAYS, d.say)) bad();
        if (!P2(d.m) || !P2(d.a) || !P2(d.th) || (d.way != null && !(Array.isArray(d.way) && d.way.length && d.way.length <= 48 && d.way.every(pt))) || (d.wi != null && !int(d.wi, 0, (d.way ? d.way.length : 48) - 1)) || (d.ph === 'go' && !d.way)) bad();
        if ((d.bad != null && !(Array.isArray(d.bad) && d.bad.length <= 6 && d.bad.every((q) => Array.isArray(q) && q.length === 3 && pt(q.slice(0, 2)) && Number.isFinite(q[2])))) || (d.told != null && !(obj(d.told) && Object.values(d.told).every(Number.isFinite)))) bad();
        if (['acc', 'q', 'lt', 'mT', 'fx', 'fy', 'fn', 'fm', 'sa', 'sb', 'n', 'n0', 'p0', 'more', 'rd', 'pd', 'wT', 'wr', 'wyT', 'laT'].some((k) => !n(d[k], -1e9, 1e9)) || (d.hot != null && d.hot !== 1) || (d.d8 != null && !int(d.d8, 0, 7)) || (d.fd != null && d.fd !== 'l' && !Number.isFinite(d.fd))) bad();
        if ((d.dr != null && !(d.goal === 'push' && Array.isArray(d.dr) && d.dr.length && d.dr.length <= CMD.drawn.most && d.dr.every(pt))) || (d.dw != null && !(d.dr != null && int(d.dw, 1, 2))) || !n(d.dT, -1e9, 1e9)) bad(); // (Push: the path drawn for it)
        // (Harass: the colony it raids and its packs; a request open, and what it has been told to leave be)
        const tile = (v) => v == null || int(v, -1, o.W * o.H - 1), ids = (v, most) => Array.isArray(v) && v.length <= most && v.every(id);
        if (d.goal === 'terr' && !cmdTerrOk(d, o, id)) bad(); // (js/territories.js)
        if (d.goal === 'adv' ? !cmdLineOk(d, o) || !cmdAdvOk(d, o, id) : d.goal !== 'line' && d.goal !== 'front' ? ['lk', 'ln', 'fit', 'rr', 'mb'].some((k) => d[k] != null) : !cmdLineOk(d, o)) bad();
        if (d.goal !== 'adv' && ['dn', 'to', 'ra', 'lanes', 'lw', 'tm', 'as'].some((k) => d[k] != null)) bad(); // (its ways are Push to a line's alone) // (a line held: the ground it was fitted to, whose stretch is whose)
        if (d.goal === 'harass' && (!int(d.co, -1, o.players.length - 1) || (d.pk != null && !(Array.isArray(d.pk) && d.pk.length <= AGROUP.maxSize)))) bad();
        if ((d.fb != null && !(d.fb === 1 && d.goal === 'line')) || (d.gd != null && !(d.goal === 'line' && ids(d.gd, 400))) || (d.gs != null && d.goal !== 'terr' && ![0, 1].includes(d.gs)) || (d.goal === 'escort' ? !Array.isArray(d.rt) || d.rt.length > CMD.escort.most || !d.rt.every(pt) || !n(d.rT, -1e9, 1e9) : d.rt != null)) bad(); // (Fall back to a line: its rear guard; Escort: the route)
        if (['hu', 'bl', 'ro'].some((k) => d[k] != null && !int(d[k], 0, 1e9)) || !n(d.lv, -1e9, 1e9) || !n(d.lo, -1e9, 1e9) || !n(d.ev, -1e9, 1e9) || !tile(d.wk)) bad();
        for (const q of d.pk || []) if (!obj(q) || !ids(q.us, 400) || !['go', 'hit', 'home'].includes(q.ph) || !pt(q.a) || !Array.isArray(q.way) || !q.way.length || q.way.length > 48 || !q.way.every(pt) || !int(q.wi, 0, q.way.length - 1) || !id(q.tg) || !tile(q.wk) || q.wk == null || !int(q.n, 0, 400) || !int(q.d8, 0, 7) ||
          ![q.t, q.t0, q.sb].every(Number.isFinite) || !n(q.lt, -1e9, 1e9) || !n(q.ck, -1e9, 1e9)) bad();
        const Q = d.rq, X = d.ax, KQ = ['more', 'gun', 'line', 'few', 'ammo', 'mend'];
        if (Q != null && (!obj(Q) || !id(Q.id) || !KQ.includes(Q.k) || ![Q.n, Q.a, Q.b].every((v) => int(v, 0, 1e4)) || !Number.isFinite(Q.t) || X == null)) bad();
        if (X != null && (!obj(X) || !(X.k === '' || KQ.includes(X.k)) || ![X.s, X.l, X.z].every(Number.isFinite) || !obj(X.q) || !Object.keys(X.q).every((k) => KQ.includes(k) && Number.isFinite(X.q[k])))) bad();
      }
      if (g.sz0 != null && !int(g.sz0, 1, AGROUP.maxSize)) bad();
      const B = g.beh;
      if (B != null && (!obj(B) || !AGROUP.rets.includes(B.ret) || ![0, 1].includes(B.rel) || !AGROUP.stances.includes(B.st))) bad();
      if (g.hitT != null && !Number.isFinite(g.hitT)) bad();
      if (g.dl != null && !(Array.isArray(g.dl) && g.dl.length === 2 && int(g.dl[0], 1, 1e6) && Number.isFinite(g.dl[1]))) bad();
      if (g.reinf != null && g.reinf !== 1) bad();
      if ((g.walk != null && g.walk !== 1) || (g.rideT != null && !Number.isFinite(g.rideT))) bad(); // (Troop Carriers: its "Ride carriers" off, when it next looks)
    }
  }
  // Troop Carriers' rides (sim.js "Troop Carriers"): each its carriers, robots, tiles and phase.
  if (o.rides != null) {
    const id = (v) => Number.isSafeInteger(v) && v >= 0, til = (x, y) => Number.isInteger(x) && Number.isInteger(y) && ((x >= 0 && y >= 0 && x < o.W && y < o.H) || (x === -1 && y === -1));
    if (!Array.isArray(o.rides) || o.rides.length > 64 * o.players.length) bad();
    for (const R of o.rides) {
      if (!obj(R) || !id(R.id) || !owner(R.owner) || R.owner < 0 || !id(R.g) || !id(R.b) || !Array.isArray(R.cs) || R.cs.length > 16 || !R.cs.every(id) || !Array.isArray(R.us) || R.us.length > 1e4 || !R.us.every(id)) bad(); // (each robot once; a ride called again and again held them many times over up to Dec 23 2026: orderBoardCarrier)
      if (!til(R.px, R.py) || !til(R.dx, R.dy) || !til(R.tx, R.ty) || !['meet', 'go', 'man'].includes(R.ph) || !['t', 't0', 'est'].every((k) => Number.isFinite(R[k])) || (R.tl != null && !Number.isFinite(R.tl))) bad();
      if ((R.man != null && R.man !== 1) || (R.home != null && (R.home !== 1 || R.man !== 1)) || (R.why != null && !['meet', 'here', 'ahead', 'way'].includes(R.why))) bad();
    }
  }
  // Train cars (sim.js "Train cars"): a train's cars and the one on order, a rider's ride, the rides.
  if (o.trides != null) {
    const id = (v) => Number.isSafeInteger(v) && v >= 0;
    if (!Array.isArray(o.trides) || o.trides.length > 64 * o.players.length) bad();
    for (const R of o.trides) {
      if (!obj(R) || !id(R.id) || !owner(R.owner) || R.owner < 0 || !id(R.g) || !id(R.tr) || !id(R.a) || !id(R.b) || !Array.isArray(R.us) || R.us.length > 64 || !R.us.every(id)) bad();
      if (!Number.isInteger(R.tx) || !Number.isInteger(R.ty) || R.tx < 0 || R.ty < 0 || R.tx >= o.W || R.ty >= o.H || !['meet', 'go'].includes(R.ph) || !['t0', 'est'].every((k) => Number.isFinite(R[k])) || (R.tl != null && !Number.isFinite(R.tl))) bad();
      if (R.why != null && !['meet', 'here', 'ahead', 'way'].includes(R.why)) bad();
      if (R.hl != null && R.hl !== 1) bad(); // (along on a freight run)
    }
  }
  for (const u of o.bots) {
    if (u.cars != null && !(obj(u.cars) && Object.keys(u.cars).every((k) => CAR_KINDS.includes(k) && u.cars[k] === 1))) bad();
    if (u.carOrder != null && !(obj(u.carOrder) && CAR_KINDS.includes(u.carOrder.k) && Number.isFinite(u.carOrder.t))) bad();
    // (the Track Layer's hopper, its Lay track switched off, its job: sim.js "Track Layer")
    if (u.hop != null && !(obj(u.hop) && Object.keys(u.hop).every((g) => (g === 'cement' || g === 'alloy' || g === 'fiber') && Number.isFinite(u.hop[g]) && u.hop[g] >= 0 && u.hop[g] <= 99))) bad();
    if (u.layOff != null && u.layOff !== 1) bad();
    if (u.task && u.task.type === 'lay') { const t = u.task; if (!['go', 'lay', 'load', 'wait', 'home', 'build', 'ramp'].includes(t.ph) || !Number.isSafeInteger(t.home) || ['at', 'to'].some((k) => t[k] != null && !(Number.isInteger(t[k]) && t[k] >= -1 && t[k] < o.W * o.H)) || (t.t != null && !Number.isFinite(t.t)) || (t.why != null && typeof t.why !== 'string') || (t.site != null && !Number.isSafeInteger(t.site))) bad(); }
    if ((u.trr != null && !Number.isSafeInteger(u.trr)) || (u.task && u.task.type === 'pass' && !Number.isSafeInteger(u.task.ride))) bad();
    // (an assault run and its riders: sim.js "Assault run")
    if (u.asr != null && !Number.isSafeInteger(u.asr)) bad();
    if (u.task && u.task.type === 'assault') { const t = u.task; if (!['gather', 'run', 'drop', 'hold', 'back'].includes(t.ph) || !Number.isInteger(t.x) || !Number.isInteger(t.y) || t.x < 0 || t.y < 0 || t.x >= o.W || t.y >= o.H || !Number.isSafeInteger(t.home) || !Array.isArray(t.us) || t.us.length > 64 || !t.us.every(Number.isSafeInteger) || ['at', 'dt', 'quiet', 'n0', 'cut', 'tg'].some((k) => t[k] != null && !Number.isFinite(t[k]))) bad(); }
    // (the Streamliner, and an upgrade being taken off: TRAIN_STREAM, TRAIN_STRIP)
    if ((u.stream != null && u.stream !== 1) || (u.streamOrder != null && !(obj(u.streamOrder) && Number.isFinite(u.streamOrder.t)))) bad();
    if (u.strip != null && !(obj(u.strip) && TRAIN_UP_KS.includes(u.strip.k) && Number.isFinite(u.strip.t))) bad();
    if (u.armorOrder != null && !(obj(u.armorOrder) && Number.isFinite(u.armorOrder.t))) bad();
    // (an upgrade on order still owed goods: sim.js trainUpPay)
    if ((u.long != null && u.long !== 1) || (u.longOrder != null && !(obj(u.longOrder) && Number.isFinite(u.longOrder.t)))) bad(); // (the Long Train: TRAIN_LONG)
    for (const o of [u.armorOrder, u.carOrder, u.streamOrder, u.longOrder]) if (o && o.owe != null && !(obj(o.owe) && Object.keys(o.owe).every((g) => GOODS.includes(g) && Number.isFinite(o.owe[g]) && o.owe[g] > 0 && o.owe[g] < 1e6))) bad();
  }
  for (const u of o.bots) if ((u.bx != null && !(Number.isInteger(u.bx) && u.bx >= 0 && u.bx <= 16)) || (u.task && ((u.task.hT != null && !Number.isFinite(u.task.hT)) || (u.task.hAt != null && u.task.hAt !== 'src' && u.task.hAt !== 'dst')))) bad(); // (containers: CONTAINER)
  for (const u of o.bots) if ((u.trip != null && !Number.isSafeInteger(u.trip)) || (u.tcr != null && !Number.isSafeInteger(u.tcr)) || (u.task && u.task.type === 'carry' && !(BOTS[u.type].drain ? u.task.ride == null && u.task.keep == null : Number.isSafeInteger(u.task.ride) && (u.task.keep == null || obj(u.task.keep))))) bad(); // (a full Leech on its way home has a task of that name too, with no ride: murmurCarry. Refused from Dec 1 2026 to Dec 23, and the save with it)
  for (const u of o.bots) if ((u.xp != null && !(Number.isFinite(u.xp) && u.xp >= 0)) || (u.vet != null && !(Number.isInteger(u.vet) && u.vet >= 0 && u.vet < VET.names.length))) bad(); // (veterans: VET)
  for (const u of o.bots) if (u.task && ((u.task.cx != null && !(Number.isFinite(u.task.cx) && Number.isFinite(u.task.cy) && u.task.cx >= 0 && u.task.cy >= 0 && u.task.cx <= o.W && u.task.cy <= o.H)) || (u.task.go != null && ![1, 2, 3].includes(u.task.go) && u.task.type === 'hold') || (u.task.jn != null && u.task.jn !== 1))) bad(); // (its place under a commander)
  for (const u of o.bots) if ((u.grp != null && !Number.isSafeInteger(u.grp)) || (u.grpOut != null && !Number.isSafeInteger(u.grpOut)) || (u.grpNew != null && u.grpNew !== 1) || (u.grpGo != null && u.grpGo !== 1)) bad();
  for (const u of o.bots) if (u.hjFrom != null && !(Number.isInteger(u.hjFrom) && u.hjFrom >= 0 && u.hjFrom < o.players.length)) bad(); // (handed over by a Mandate Array's hold)
  // A computer ally's supply runs by truck (S.allyRuns: ai.js) and the vehicles on them (u.allyRun, task 'ally').
  for (const u of o.bots) if ((u.allyRun != null && !Number.isSafeInteger(u.allyRun)) || (u.task && u.task.type === 'ally' && !(Number.isSafeInteger(u.task.run) && ['toSrc', 'toDst'].includes(u.task.phase)))) bad();
  if (o.allyRuns != null && !(Array.isArray(o.allyRuns) && o.allyRuns.every((R) => obj(R) && ownKey(GOOD, R.g) && owner(R.from) && owner(R.to) &&
    ['id', 'n', 'left', 'got', 'lost', 'src', 'dst', 'fail'].every((k) => Number.isSafeInteger(R[k])) && Number.isFinite(R.t0) && Number.isFinite(R.at) &&
    Array.isArray(R.vs) && R.vs.every((v) => Array.isArray(v) && v.length === 4 && v.every(Number.isSafeInteger))))) bad();
  // An Airship's Mast drop (sim.js mastDropStep): its spot on the map, the Mast it'll be linked to, when, and its mooring once it has set out.
  for (const u of o.bots) {
    const D = u.mastDrop;
    if (D != null && !(BOTS[u.type].airship && obj(D) && Number.isInteger(D.x) && Number.isInteger(D.y) && D.x >= 0 && D.y >= 0 && D.x < o.W && D.y < o.H && Number.isSafeInteger(D.link) && Number.isFinite(D.since) &&
      ['px', 'py', 'pf'].every((k) => D[k] == null || Number.isFinite(D[k])) && (D.px == null) === (D.py == null))) bad();
    if (u.flight && u.flight.drop != null && !((u.flight.drop === 0 || u.flight.drop === 1) && (!u.flight.drop || (D && D.px != null)))) bad();
  }
  // The Tunneler's tunnels (TUNNEL: S.tunnels, S.tunN, S.drills; the robots inside them and the Tunneler at the face,
  // the portals' tunnels): routes of tiles on the map, plain numbers, ids.
  {
    const tile = (t) => Number.isInteger(t) && t >= 0 && t < o.W * o.H, id = (v) => Number.isSafeInteger(v) && v >= 0;
    if (o.tunN != null && !id(o.tunN)) bad();
    if (o.tunnels != null && !(Array.isArray(o.tunnels) && o.tunnels.length <= 4096 && o.tunnels.every((T) => obj(T) && id(T.id) && (owner(T.o) || (T.o === -1 && T.nat === 1)) &&
      Array.isArray(T.p) && T.p.length >= (T.nat === 1 || T.st === 1 ? 2 : 3) && T.p.length <= TUNNEL.most && T.p.every(tile) && Number.isInteger(T.d) && T.d >= 1 && T.d <= T.p.length &&
      Number.isFinite(T.acc) && [0, 1].includes(T.fu) && id(T.a) && id(T.b) && [0, 1].includes(T.op) && Number.isInteger(T.rd) && T.rd >= 0 && T.rd <= T.p.length &&
      (T.plug == null || (T.plug === 1 && T.nat === 1 && !T.deep)) && Number.isInteger(T.rl) && T.rl >= 0 && T.rl <= T.p.length && (T.lay == null || T.lay === 'road' || T.lay === 'rail') && (T.lw == null || id(T.lw)) && id(T.u) && (T.sp == null || id(T.sp)) &&
      (T.cv == null || (Array.isArray(T.cv) && T.cv.length <= 64 && T.cv.every((c) => Array.isArray(c) && c.length === 2 && c.every(Number.isInteger) && c[0] >= 1 && c[0] <= c[1] && c[1] < T.p.length))) &&
      obj(T.h) && Object.keys(T.h).every((k) => /^\d+$/.test(k) && Number.isFinite(T.h[k]))))) bad();
    for (const k of ['fallN', 'fallV']) if (o[k] != null && !id(o[k])) bad();
    if (o.falls != null && !(Array.isArray(o.falls) && o.falls.length <= 512 && o.falls.every((F) => obj(F) && id(F.id) && Array.isArray(F.c) && F.c.length <= 128 && F.c.every((c) => Array.isArray(c) && c.length === 4 && tile(c[0]) && c.every((v) => Number.isInteger(v) && v >= 0))))) bad();
    if (o.drills != null && !(Array.isArray(o.drills) && o.drills.length <= 1024 && o.drills.every((d) => obj(d) && ['x', 'y', 't'].every((k) => Number.isFinite(d[k])) && owner(d.p) && (d.l == null || (id(d.tn) && Array.isArray(d.l) && d.l.length <= TUNNEL.most && d.l.every(tile)))))) bad();
    for (const u of o.bots) if (['tnI', 'tnF', 'tnR'].some((k) => u[k] != null && !id(u[k])) || ['tnS', 'tnT', 'fuelWait'].some((k) => u[k] != null && !Number.isFinite(u[k])) || (u.tnK != null && u.tnK !== 0 && u.tnK !== 1) || (u.bStat != null && typeof u.bStat !== 'string') ||
      (u.task && u.task.br !== undefined && !(u.task.type === 'bore' && Number.isFinite(u.task.br))) ||
      (u.task && u.task.type === 'bore' && !((u.task.r == null || (Array.isArray(u.task.r) && u.task.r.length <= TUNNEL.most && u.task.r.every(tile))) && (u.task.tn == null || id(u.task.tn)) && (u.task.e == null || u.task.e === 0 || u.task.e === 1) && ['up', 'at', 'pd', 'to'].every((k) => (k === 'to' ? u.task[k] == null || tile(u.task[k]) : u.task[k] == null || (u.task[k] === 1 && (o.tunnels || []).some((T) => T.id === u.task.tn)))) && (u.task.wide == null || u.task.wide === 1) && (u.task.w == null || Number.isFinite(u.task.w)) && [0, 1, 2].includes(u.task.ph))) ||
      (u.task && u.task.type === 'tunlay' && !(id(u.task.tn) && id(u.task.at) && Number.isFinite(u.task.prog)))) bad();
    for (const b of o.buildings) if ((b.tun != null && !(b.type === 'portal' && id(b.tun))) || (b.end != null && b.end !== 0 && b.end !== 1)) bad();
  }
  if (o.rallies != null && !(Array.isArray(o.rallies) && o.rallies.every((r) => obj(r) && (r.grp == null || Number.isSafeInteger(r.grp)) && (r.rad == null || AGROUP.radii.includes(r.rad)) && (r.safe == null || typeof r.safe === 'boolean')))) bad();
  // No markup anywhere (the map layers are numbers, whatever they hold). A name with markup in it is refused (the game's
  // own names never have any); in text (a message, a status, a player's name) <, > and " are swapped for look-alikes
  // that can't make markup, so a crafted file can't run script while a line of the game's own with a stray " in it
  // still loads, here and in a multiplayer catch-up.
  const MARK = /[<>"]/, unmark = (t) => t.replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”');
  const text = (v) => {
    if (!v || typeof v !== 'object') return;
    for (const k in v) {
      if (MARK.test(k)) bad();
      if (typeof v[k] === 'string') { if (MARK.test(v[k])) v[k] = unmark(v[k]); } else text(v[k]);
    }
  };
  for (const k in o) {
    if (MARK.test(k)) bad();
    if (TYPED_FIELDS[k]) continue;
    if (typeof o[k] === 'string') { if (MARK.test(o[k])) o[k] = unmark(o[k]); } else text(o[k]);
  }
}

/**
 * A save from before the Howitzer (type 'rocket') was taken out of the game: its robots and shells go, nothing
 * refunded, as do haulers' Ammo runs to them and Foundry orders for them.
 */
function dropOldGuns(o) {
  if (!o || !Array.isArray(o.bots)) return;
  o.bots = o.bots.filter((u) => !(u && u.type === 'rocket'));
  for (const u of o.bots) {
    if (!(u && u.task && u.task.type === 'arty')) continue;
    const src = Array.isArray(o.buildings) && o.buildings.find((b) => b && b.id === u.task.src);
    if (u.task.phase === 'toSrc' && src && src.res && src.res.ammo > 0) src.res.ammo = Math.max(0, src.res.ammo - (u.task.n || 1));
    if (u.carry === 'ammo') { u.carry = null; u.carryN = 0; }
    u.task = null;
  }
  if (Array.isArray(o.missiles)) o.missiles = o.missiles.filter((m) => !(m && m.rocket));
  for (const b of Array.isArray(o.buildings) ? o.buildings : []) if (b && b.orders && 'rocket' in b.orders) delete b.orders.rocket;
  if (o.ban) delete o.ban.rocket;
  for (const P of Array.isArray(o.players) ? o.players : []) if (P) { delete P.shelledBy; delete P.truckHunt; if (P.madeBots) delete P.madeBots.rocket; }
}

function deserializeGame(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json; // (or a save already read: js/menuscenes.js)
  dropOldGuns(o);
  checkSave(o);
  const rows = o.ug ? o.ug.rows : o.H; // (every row of the grid: the caves' under the surface's, mapRows)
  const exact = o.exact >= SAVE_EXACT; // (a save made as the game stood: nothing it holds is worked out again, see SAVE_EXACT)
  o.difficulty = o.difficulty || 'normal';
  // A mission saved when missions had three levels (Easy, Normal, Hard): now Settler, Colonist, Commander.
  if (o.mission && !o.mission.lv5) { o.mission.diff = [0, 2, 3][o.mission.diff]; o.mission.lv5 = 1; }
  // A mission saved before it taught the Refit Works (Standing Orders: its `refit` flag) has it on loading, for its new goals.
  if (o.mission && !o.mission.refit && typeof missionDef === 'function' && (missionDef(o.mission) || {}).refit) o.mission.refit = true;
  // Saves from before resources were lowered a notch: the setting that matches the map they were made with.
  if (o.settings && !o.settings.resV) { o.settings.rich = resLevelUp(o.settings.rich); o.settings.resV = RES_V; }
  // Saves from before elevation existed load as flat maps.
  if (!o.elev) { o.elev = new Array(o.W * rows).fill(0); o.ramp = new Array(o.W * rows).fill(0); }
  // Saves from before fertile soil and oil existed get them from the map's generator, on tiles
  // that are still free.
  if (!o.fert) {
    let m = null;
    try { m = generateMap(o.seed, o.W, o.H, o.settings); } catch (e) { m = null; }
    o.fert = new Array(o.W * rows).fill(0);
    if (m && m.fert.length === o.fert.length) {
      const taken = new Set(o.buildings.map((b) => b.y * o.W + b.x));
      for (let t = 0; t < o.fert.length; t++) {
        if (o.terrain[t] !== T_GROUND || o.ramp[t] || taken.has(t)) continue;
        if (m.fert[t] && !o.res[t]) o.fert[t] = 1;
        if (m.res[t] === R_OIL && !o.res[t] && !(o.road && o.road[t])) { o.res[t] = R_OIL; o.amt[t] = m.amt[t]; }
      }
    }
  }
  // Saves from before road surfaces: every path is a road. Saves with three surfaces (gravel,
  // concrete, asphalt): gravel and concrete both become roads.
  if (!o.pave) o.pave = o.road.map((v) => (v ? 1 : 0));
  else if (!o.oneRoad) o.pave = o.pave.map((v) => (v >= 3 ? 2 : v ? 1 : 0));
  o.oneRoad = true;
  // Saves from before road wear: fresh asphalt, nothing marked, and Roadworks keep paving every road.
  if (!o.wear) o.wear = new Array(o.W * rows).fill(0);
  if (!o.decor) o.decor = new Array(o.W * rows).fill(0); // saves from before biomes: no plants
  if (!o.rail) o.rail = new Array(o.W * rows).fill(0); // saves from before railways
  // Saves from before plans could wait for goods: everything planned was paid for.
  if (!o.owe) o.owe = new Array(o.W * rows).fill(0);
  if (!o.railPlan) o.railPlan = new Array(o.W * rows).fill(0);
  if (!o.pipe) o.pipe = new Array(o.W * rows).fill(0); // saves from before pipelines
  if (!o.pipePlan) o.pipePlan = new Array(o.W * rows).fill(0);
  const oldWays = !o.wown; // saves from before roads had an owner of their own: see wayOwnersFromLand
  if (oldWays) o.wown = new Array(o.W * rows).fill(-1);
  o.pipeVer = (o.pipeVer || 0) + 1;
  o.planQ = o.planQ || [];
  o.junPlan = o.junPlan || {};
  if (!o.paveMark) { o.paveMark = new Array(o.W * rows).fill(0); for (const b of o.buildings) if (b.type === 'roadworks' && !b.pmode) b.pmode = 'all'; }
  if (!o.xdir) o.xdir = new Array(o.W * rows).fill(0); // saves from before Express lanes: no lane planned
  o.lights = o.lights || {};
  o.sig = o.sig || {}; // (saves from before rail Signals: none; the track gets its automatic signals, railBlocks)
  o.over = o.over || {};
  o.scorch = o.scorch || {};
  o.burnt = o.burnt && typeof o.burnt === 'object' && !Array.isArray(o.burnt) ? o.burnt : {}; // farmland burned for good (saves from before napalm: none)
  o.green = o.green && typeof o.green === 'object' && !Array.isArray(o.green) ? o.green : {}; // the land an Atmosphere Engine changed (saves from before it: none)
  o.aeFade = Array.isArray(o.aeFade) ? o.aeFade : [];
  o.drought = o.drought && typeof o.drought === 'object' && !Array.isArray(o.drought) ? o.drought : {}; // (crops under a Storm Front: saves from before it, none)
  o.fires = Array.isArray(o.fires) ? o.fires : [];
  o.wrecks = o.wrecks || []; // (saves from before aircraft wrecks stayed: none)
  for (const k of SPARSE_LAYERS) o[k] = Array.isArray(o[k]) ? sparseIn(o[k], o.W * rows) : null; // (War scars: made below for a save from before)
  if (o.clr) { let n = 0; for (let t = 0; t < o.clr.length; t++) if (o.clr[t]) n++; o.clrN = n; } // (ground marked to clear: counted afresh)
  o.roadVer = (o.roadVer || 0) + 1;
  // (The robots looked at their routes with the roads as they are: routeVer. They'd all look again on the first step
  // after a load, and one that then went another way played on differently from the game saved, Dec 22 2026.)
  for (const u of o.bots) if (u && u.rv >= 0) u.rv += 16777216;
  // Saves from before roads were paved by workers have no planned roads.
  if (!o.plan) o.plan = new Array(o.W * rows).fill(0);
  o.planVer = (o.planVer || 0) + 1;
  o.paveRes = o.paveRes || {}; // (kept as saved: a loaded game must play on exactly as it was)
  if (Array.isArray(o.tdel)) { const D = new Uint32Array(o.W * rows * 4); for (let k = 0; k + 1 < o.tdel.length; k += 2) D[o.tdel[k]] = o.tdel[k + 1]; o.tdel = D; } else o.tdel = null; // (what traffic costs: sparse; a save from before has none, made at 0)
  if (!o.heat || o.heat.length !== o.W * rows) o.heat = new Array(o.W * rows).fill(0); // (saves from before the traffic map was kept)
  for (const k in TYPED_FIELDS) o[k] = MAP_LAYERS.includes(k) && !o[k] ? null : TYPED_FIELDS[k].from(o[k]); // (a map's optional layers are null when it has none)
  o.hist = o.hist || newHistory();
  for (const P of o.players) { P.made = P.made || {}; P.madeBots = P.madeBots || {}; P.stats.outposts = P.stats.outposts || 0; P.stats.startBots = P.stats.startBots ?? 18; }
  // Each computer player keeps its own doctrine (saved as `style`); one the game doesn't know (a damaged file) plays as a Steward.
  for (const P of o.players) if (P.style !== undefined && !isDoctrine(P.style)) P.style = 'balanced';
  // A rival's railway (aiRail): its stations, its line's tiles (and where its loops are, Signals still to put up); a damaged one is forgotten.
  const tileList = (a) => Array.isArray(a) && a.length <= o.W * rows && a.every((t) => Number.isInteger(t) && t >= 0 && t < o.W * rows);
  for (const P of o.players) if (P.rail != null && !(P.rail && typeof P.rail === 'object' && Number.isSafeInteger(P.rail.a) && Number.isSafeInteger(P.rail.b) && tileList(P.rail.line) && (P.rail.sigs == null || tileList(P.rail.sigs)) && (P.rail.at == null || (Array.isArray(P.rail.at) && P.rail.at.every(Number.isFinite))))) P.rail = null;
  for (const P of o.players) if (P.overrun != null && !(Array.isArray(P.overrun) && P.overrun.every(Number.isSafeInteger))) delete P.overrun; // (a rival's forts under a bigger enemy band, aiWalkIn: a damaged one is forgotten)
  for (const P of o.players) if (P.muster != null && !(typeof P.muster === 'object' && Number.isFinite(P.muster.seen))) P.muster = null; // (its army called to one flag, aiMuster: a damaged one is over)
  for (const P of o.players) if (P.bands != null && !(typeof P.bands === 'object' && !Array.isArray(P.bands) && Object.values(P.bands).every((B) => B && typeof B === 'object' && [B.d, B.t, B.seen].every(Number.isFinite)))) delete P.bands; // (and the bands it watches come nearer: looked at afresh)
  for (const P of o.players) if (P.railWait != null && !Number.isFinite(P.railWait)) P.railWait = 0;
  // (and what it saves up for one on Long haul, aiRail: a damaged one is dropped)
  for (const P of o.players) if (P.railSave != null && !(P.railSave && typeof P.railSave === 'object' && Number.isFinite(P.railSave.t0) && Number.isFinite(P.railSave.at) && P.railSave.need && typeof P.railSave.need === 'object' && Object.values(P.railSave.need).every(Number.isFinite))) P.railSave = null;
  for (const P of o.players) if (P.roadCrew !== undefined && !ROAD_CREWS.includes(P.roadCrew)) delete P.roadCrew; // (older saves: ROAD_CREW)
  // A save from before the narrator (no S.lore): what it would already have said, so a game loaded an hour in doesn't
  // announce its "first" road or Uplink, or the first nightfall, all over again. (Text only: see loreDue.)
  if (!o.lore || typeof o.lore !== 'object') {
    const L = (o.lore = {}), t = o.time || 0, said = new Set();
    for (let k = 0; k < o.W * rows; k++) if (o.road[k] && o.wown && o.wown[k] >= 0) said.add(o.wown[k]);
    for (const p of said) L[`n.road.${p}`] = t;
    for (const u of o.uplinks || []) if (u.owner >= 0) L[`n.uplink.${u.owner}`] = t;
    if (t > 500) for (const P of o.players) L[`n.night.${P.id}`] = t; // (the first nightfall comes at about 8½ minutes)
  }
  o.fx = []; o.decals = []; o.msgs = []; o.dirtyTiles = [];
  o.rallies = o.rallies || [];
  { const U = new Set(o.bots.map((u) => u.id)); for (const r of o.rallies) if (r && r.first && U.has(r.first)) r.first = 0; } // (a flag's first target is a building: a robot's id there, in a damaged save, stopped the game at every step)
  o.loot = o.loot || [];
  o.missiles = o.missiles || [];
  o.cans = o.cans || []; // (saves from before the Mass Driver: no canisters in flight)
  o.cuts = o.cuts || []; // (saves from before the Lance of Corvane: no cuts; their settings have no Megastructures: off, see megaOn)
  o.liftFalls = o.liftFalls || []; // (saves from before the Orbital Lift: no cable coming down)
  o.sunders = o.sunders || []; // (saves from before the Sundering Ray: no ripples)
  o.rads = o.rads || []; o.ruins = o.ruins || []; // (saves from before radiation: no zones, no ruins)
  o.bAt = new Int32Array(o.W * rows);
  o.byId = new Map();
  // The rest works on S. A save that fails part-way leaves the game that was running as it was.
  const prev = S;
  S = o;
  if (typeof caldRules === 'function') caldRules(); // (Emerald Caldera: a Thermal Plant's Fuel)
  try {
    for (const b of S.buildings) {
      if (b.dead) continue; // (died this step, not yet swept out: kept in its place, but not on the map)
      S.byId.set(b.id, b);
      if (!rampBreakSite(b)) S.bAt[tIdx(b.x, b.y)] = b.id; // (a Break Ramp site stands off the building layer: rampBreakJob)
      if (BDEFS[b.type].foot) footClaim(b); // (a megastructure: every tile of its square)
      if (BDEFS[b.type].long) { b.mdAxis = b.mdAxis === 'ns' ? 'ns' : 'ew'; const [i2, j2] = longTile(b.x, b.y, b.mdAxis); if (inMap(i2, j2)) S.bAt[tIdx(i2, j2)] = b.id; } // (a save from before the Mass Driver's two tiles: laid east)
      if (!exact && b.type === 'foundry' && !S.players[b.owner].ai) b.mode = 'off'; // older saves: build on order only
    }
    // A save from before the Mass Driver rules of Nov 28 2026: a Driver aimed at an Outpost or Keep stands down, and a
    // Catcher only catches (no shot back, no goods list).
    if (!exact) for (const b of S.buildings) {
      if (b.dead) continue;
      if (BDEFS[b.type].mdriver && b.mdTo) { const c = S.byId.get(b.mdTo); if (c && !(BDEFS[c.type].mdriver || BDEFS[c.type].catcher)) { b.mdTo = 0; b.mdFire = 0; } }
      if (BDEFS[b.type].catcher) { b.mdFire = 0; b.mdAt = 0; delete b.mdSend; delete b.mdAuto; }
    }
    for (const u of S.bots) {
      delete u.covIds; // (rebuilt each step: see shieldCovers)
      if (u.dead) continue;
      S.byId.set(u.id, u);
      if (u.type === 'warbot') u.ammo = u.ammo === undefined ? botMag('warbot', u.owner) : Math.min(u.ammo, botMag('warbot', u.owner)); // older saves carried more (a Mk III holds more: REFITS)
      if (BOTS[u.type] && (BOTS[u.type].flank || BOTS[u.type].railgun) && u.ammo === undefined) u.ammo = botMag(u.type, u.owner);
      u.carryN = u.carry ? u.carryN || 1 : 0;
    }
    baseMoveLoaded(); // (BASE_MOVE in js/sim.js)
    if (typeof sentryRefit === 'function') S.players.forEach((P, p) => sentryRefit(p)); // (Sentry Optics from a save, with the Refit Works on: Defences Mk II)
    // Power Tools from a save before Dec 10 2026: its old 1.15 in P.mult becomes TOOLS_MUL (P.tools marks it as done).
    for (const P of S.players) if (P.tech && P.tech.tools && !P.tools) { P.mult *= TOOLS_MUL / 1.15; P.tools = TOOLS_MUL; }
    computeZones();
    if (oldWays) wayOwnersFromLand();
    tradeFromContracts(); // (a save from before trade routes)
    marketFromColonies(); // (a save from before the shared market board: each colony's eased prices go onto it)
    if (!S.posts) { placePosts(S.seed); for (const p of S.posts) if (S.decor) S.decor[tIdx(p.x, p.y)] = 0; } // saves from before Trade Posts
    if (!exact) clearPadGround(); // (a save from before the Trade Posts' pads were kept clear of deposits: moved just off it)
    if (spaceMap() && S.mode === 'versus' && !S.mission && !S.space) spaceSetup(S.seed); // (a space map saved before its asteroids and derelicts)
    const terrWas = S.territoryVer;
    // An older save's land as it's worked out now (every building holds a little round it); a save made as the game
    // stood keeps the land it holds (worked out afresh it can differ: a tie keeps whoever held the tile, and land not
    // yet worked out again after a change would be early), only counted as new for what's drawn.
    if (exact) S.territoryVer++; else computeTerritory();
    // (The load's own count of the land is not a change of land: the AI's "no spot found" notes, which hold only while the land is as it was, keep holding, as in a game that wasn't saved.)
    for (const P of S.players) if (P.noSpot) for (const k in P.noSpot) if (P.noSpot[k] && P.noSpot[k].ver === terrWas) P.noSpot[k].ver = S.territoryVer;
    if (S.uc && S.uc.open && !S.uc.ti) ucTitan(); // (a save whose Underway was open before it had Titanium)
    if (S.uc && S.uc.open && !S.uc.or) ucEnrich(); // (... or before it had Ore)
    scarSetup(); // (a save from before War scars: Full from here on, its land unscarred)
  } catch (e) { S = prev; throw e; }
  return S;
}

/**
 * A save from before trade routes: each colony's contract under way (if it would make a route) becomes the route of its
 * Trade Terminals, and the rest of the contracts go.
 */
function tradeFromContracts() {
  for (const P of S.players) {
    const T = P.trade;
    if (!T || !T.offers) continue;
    const o = T.pick >= 0 ? T.offers[T.pick] : null;
    for (const b of S.buildings) if (!b.dead && b.owner === P.id && BDEFS[b.type].terminal && !b.route && o && tradePairOk(o.give, o.get)) b.route = { give: o.give, get: o.get };
    P.trade = { sat: T.sat || {}, sold: T.sold || 0 };
  }
}

/** An older save's roads and track: each is owned by whoever holds its land, a bridge out past the border by the land it runs from. */
function wayOwnersFromLand() {
  const N = S.W * mapRows(), q = [];
  for (let t = 0; t < N; t++) if ((S.road[t] || S.rail[t]) && S.owner[t] >= 0) { S.wown[t] = S.owner[t]; q.push(t); }
  for (let h = 0; h < q.length; h++) {
    const t = q[h], i = t % S.W;
    for (const u of [i > 0 ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W]) {
      if (u < 0 || u >= N || S.wown[u] >= 0 || !(S.road[u] || S.rail[u])) continue;
      S.wown[u] = S.wown[t]; q.push(u);
    }
  }
}

function saveGame(json) {
  if (!S || S.winner >= 0 || S.players[0].ai) return false;
  if (typeof RP !== 'undefined' && RP.on) return false; // (a replay is never the player's save: js/replay.js)
  if (typeof MP !== 'undefined' && MP.on) return false; // (a multiplayer game lives on everyone's devices: it isn't saved for Continue)
  try { localStorage.setItem(SAVE_KEY, json || serializeGame()); } catch (e) { return false; }
  if (typeof noteAutoSaved === 'function') noteAutoSaved(); // (the Saved games list's line for it: js/qol.js, interface only)
  return true;
}

function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
}

function loadGame() {
  try {
    const json = localStorage.getItem(SAVE_KEY);
    if (!json) return null;
    return deserializeGame(json);
  } catch (e) { return null; }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage unavailable */ }
}

/* ------------------------------------------------------------------ railways */

/** The track tiles right beside tile (i, j): where a train stops for a Rail Station there. */
function railPlatforms(i, j) {
  const out = [];
  if (!S.rail) return out;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    const t = tIdx(i + di, j + dj);
    if (S.rail[t]) out.push(t);
  }
  return out;
}

/**
 * Can two neighbouring track tiles join? On one level, or one level up or down over a Ramp (a
 * natural slope or one built in Paths), like a road; rail bridges join any level.
 */
function railStep(a, b) {
  if (S.bt && S.bt.ps.length && (tideAt(a) || tideAt(b))) return false; // (track under the Bloom tide is closed: BLOOM_TIDE)
  if (S.fs && S.fs.on && (fsAt(a) || fsAt(b))) return false; // (and by the water in Flood season's flood: FLOOD)
  const ra = S.rail[a], rb = S.rail[b];
  if (ra && rb) return railLevel(a, b) && !railBeside(a, b);
  return !!(ra ? railThru(b) : rb && railThru(a)) && railLevel(a, b); // (into a Rail Station the track runs through: railThru)
}
/** Could track on neighbouring tiles a and b join by their levels? One level, a Ramp's step, or a bridge or tunnel. */
function railLevel(a, b) { return S.terrain[a] !== T_GROUND || S.terrain[b] !== T_GROUND || canStep(a, b); }

/*
 * Track through a Rail Station (as a road runs through an Outpost): a built Rail Station (not a Trade Terminal) with
 * track joining it on two or more of its four sides has the track run on across its own tile, joining them. Trains
 * route across it like any tile of track (a section of its own between its platforms, railBlocks), and one bound for
 * the station stops on a platform beside it as ever. No track is laid on the station's tile itself (S.rail stays 0
 * there: nothing to pay for, take up or save): it follows from the track and the station, so older saves join too.
 * Kept until the track changes (railVer: a station built or gone bumps it, stationRail).
 */
const _thru = { of: null, ver: -1, set: null };
function railThruSet() {
  if (_thru.of === S && _thru.ver === (S.railVer || 0) && _thru.set) return _thru.set;
  const set = new Set(), W = S.W;
  if (S.rail) for (const b of S.buildings) {
    if (!b.dead && b.built && b.type === 'portal' && S.tunnels) { // (a tunnel's portal with track laid through it, and track up to it: TUNNEL)
      const t = b.y * W + b.x;
      if (tunRailLink(t) >= 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => inMap(b.x + di, b.y + dj) && S.rail[tIdx(b.x + di, b.y + dj)] && railLevel(t, tIdx(b.x + di, b.y + dj)))) set.add(t);
      continue;
    }
    if (b.dead || !b.built || !BDEFS[b.type].station || BDEFS[b.type].terminal) continue;
    const t = b.y * W + b.x;
    let n = 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(b.x + di, b.y + dj)) continue;
      const u = tIdx(b.x + di, b.y + dj);
      if (S.rail[u] && railLevel(t, u)) n++;
    }
    if (n >= 2) set.add(t);
  }
  Object.assign(_thru, { of: S, ver: S.railVer || 0, set });
  return set;
}
/** Is tile t a Rail Station the track runs through (see railThruSet)? */
function railThru(t) { return S.bAt[t] > 0 && !!S.rail && railThruSet().has(t); }
/** Is tile t track for a train: laid track, or a Rail Station the track runs through? */
function railOn(t) { return !!(S.rail && (S.rail[t] || railThru(t))); }
/** A Rail Station was built or is gone: the track beside it may now run through it (or no longer): routes and sections change. */
function stationRail(b) {
  S.railVer = (S.railVer || 0) + 1;
  for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(b.x + di, b.y + dj)) markDirty(b.x + di, b.y + dj);
}

/** Is there track on tile (i, j)? (Off the map: no.) */
function railAt(i, j) { return i >= 0 && j >= 0 && i < S.W && j < mapRows() && !!S.rail[j * S.W + i]; }
/**
 * Double track and passing loops (laid by dragging track beside track): two track tiles side by side don't join when
 * each runs straight on across the way between them (track on both its other sides) and neither line carries straight
 * on across it beyond them. So a line dragged beside a line runs on its own, and joins it only at its two ends: a
 * passing loop, or double track. A line crossing a double track still crosses both (it carries on beyond them), and a
 * branch leaving a line still joins it. (A pure rule of the track's layout: nothing to save, and old saves follow it.)
 * `at`: another idea of where the track is (a sketch not yet laid: sketchRails, drawing only).
 */
function railBeside(a, b, at = railAt) {
  const W = S.W, ai = a % W, aj = (a / W) | 0, bi = b % W, bj = (b / W) | 0, di = bi - ai, dj = bj - aj;
  if (Math.abs(di) + Math.abs(dj) !== 1) return false;
  const pi = dj, pj = di; // across the way between them: the two sides of each tile
  const thru = (i, j) => at(i + pi, j + pj) && at(i - pi, j - pj);
  if (!thru(ai, aj) || !thru(bi, bj)) return false;
  // (Straight on beyond either, on a tile that isn't itself one of a pair of parallel lines: a crossing line.)
  if (at(ai - di, aj - dj) && !thru(ai - di, aj - dj)) return false;
  if (at(bi + di, bj + dj) && !thru(bi + di, bj + dj)) return false;
  return true;
}

/** Track tiles a train can go to from track tile a: its neighbours, and the far end of a Viaduct with track on both ends. */
function railNbrs(a) {
  const W = S.W, N = W * mapRows(), ai = a % W, out = [];
  for (const b of [ai > 0 ? a - 1 : -1, ai < W - 1 ? a + 1 : -1, a - W, a + W]) if (b >= 0 && b < N && railStep(a, b)) out.push(b);
  if (S.bAt[a]) { const v = viaLink(a); if (v >= 0 && S.rail[v]) out.push(v); if (S.tunnels) { const r = tunRailLink(a); if (r >= 0 && (railThru(r) || (S.rail[r] && railThru(a)))) out.push(r); } } // (and through a tunnel with track laid inside: TUNNEL)
  else if (S.ug && S.rail && S.rail[a]) { const r = tunRailLink(a); if (r >= 0 && (S.rail[r] || railThru(r))) out.push(r); } // (down a natural opening with track at both ends: natRail)
  return out;
}

/**
 * Where a train is drawn (drawing only: the simulation runs it from tile centre to tile centre, see moveAlong): its
 * point `ahead` tiles further along its way (behind, if negative) on the line through the middles of the edges it
 * crosses. Through a curve tile it cuts across from edge to edge instead of turning sharp corners at the tile's centre,
 * so a curve is one smooth swing and a staircase of curves (track laid on a diagonal) is a straight diagonal run, not a
 * zig-zag that swings it from side to side. On straight track it is the track's centre line. { x, y }.
 */
function railGlide(u, ahead) {
  const W = S.W, P = u.path, cs = [];
  const c = (t) => ({ x: (t % W) + 0.5, y: ((t / W) | 0) + 0.5 });
  const unit = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 1.001 && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 0.999;
  // The tile centres around it: two behind (the way it came), then the way ahead.
  let back = [];
  if (P && u.pi > 0) back = P.slice(Math.max(0, u.pi - 2), u.pi);
  else if (P && u.rtail && u.rtail.length && P[0] === tIdx(Math.floor(u.x), Math.floor(u.y))) back = u.rtail.slice(0, 2).reverse(); // (a new route from the tile it is pulling into)
  for (const t of back) cs.push(c(t));
  const fw = P ? P.slice(u.pi, u.pi + 3) : [];
  for (const t of fw) cs.push(c(t));
  // Where along that line (from cs[0]) it is now: on the segment into the first tile ahead.
  const k0 = cs.length - fw.length - 1;
  if (k0 < 0 || !fw.length) return { x: u.x, y: u.y }; // (nothing to go by: where it stands)
  const len = [];
  for (let k = 0; k + 1 < cs.length; k++) len.push(Math.sqrt(dist2(cs[k].x, cs[k].y, cs[k + 1].x, cs[k + 1].y)));
  let d = Math.sqrt(dist2(cs[k0].x, cs[k0].y, u.x, u.y)) + ahead;
  for (let k = 0; k < k0; k++) d += len[k];
  let k = 0;
  while (k < len.length - 1 && d > len[k]) { d -= len[k]; k++; }
  while (k > 0 && d < 0) { k--; d += len[k]; }
  const a = cs[k], b = cs[k + 1], L = len[k] || 1, f = d / L;
  const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  // Near a tile centre with a tile either side of it one step away: along the line from edge middle to edge middle.
  if (f < 0.5 && k > 0 && f >= 0 && unit(cs[k - 1], a) && unit(a, b)) {
    const m0 = mid(cs[k - 1], a), m1 = mid(a, b), g = 0.5 + f;
    return { x: m0.x + (m1.x - m0.x) * g, y: m0.y + (m1.y - m0.y) * g };
  }
  if (f >= 0.5 && f <= 1 && k + 2 < cs.length && unit(a, b) && unit(b, cs[k + 2])) {
    const m0 = mid(a, b), m1 = mid(b, cs[k + 2]), g = f - 0.5;
    return { x: m0.x + (m1.x - m0.x) * g, y: m0.y + (m1.y - m0.y) * g };
  }
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; // (straight on, a Viaduct's span, or past the ends)
}

const _rail = { of: null, ver: -1, comp: null };
/** Connected stretches of track (cached until track changes): comp[t] for every track tile, -1 elsewhere. */
function railNet() {
  const N = S.W * mapRows(), W = S.W;
  if (_rail.of === S && _rail.ver === (S.railVer || 0) && _rail.comp && _rail.comp.length === N) return _rail;
  const comp = new Int32Array(N).fill(-1);
  let next = 0;
  const q = [];
  for (let t = 0; t < N; t++) {
    if (!railOn(t) || comp[t] >= 0) continue;
    comp[t] = next; q.length = 0; q.push(t);
    while (q.length) {
      const a = q.pop();
      for (const b of railNbrs(a)) if (comp[b] < 0) { comp[b] = next; q.push(b); }
    }
    next++;
  }
  Object.assign(_rail, { of: S, ver: S.railVer || 0, comp });
  return _rail;
}

/** The stretches of track a building's platforms (or a train inside it) touch. */
function railComps(b) {
  const c = railNet().comp, out = [];
  for (const t of railPlatforms(b.x, b.y)) if (out.indexOf(c[t]) < 0) out.push(c[t]);
  return out;
}

/** Are Rail Stations a and b on the same track? */
function railLinked(a, b) {
  if (!S.rail || !BDEFS[a.type].station || !BDEFS[b.type].station || a === b) return false;
  const ca = railComps(a), cb = railComps(b);
  for (const c of ca) if (cb.indexOf(c) >= 0) return true;
  return false;
}

/*
 * Rail sections (blocks): one train to a section. The track is cut into sections at its junctions (a tile where three or
 * more ways meet is a section of its own, as is each such tile's neighbour along a junction cluster), at Rail Stations'
 * platforms (each platform tile its own section) and at Signals the player puts on the track (S.sig: a section starts at
 * the Signal's tile). Between junctions, a stretch of track (a segment, seg) is a single line: trains on it all go the
 * same way (railTick, trainClaim), so two never meet head-on there. Kept until track, Signals or stations change.
 *   blk[t]: the section of track tile t (-1: no track); seg[t]: its segment; pos[t]: its place along the segment
 *   (0 at one end); junc[t]: 1 on a junction tile; plat[t]: 1 on a platform; segLen[s]: tiles in segment s.
 */
const _rblk = { of: null, key: '', blk: null, seg: null, pos: null, junc: null, plat: null, segLen: [], tiles: [] };
function railBlocks() {
  const W = S.W, N = W * mapRows(), key = (S.railVer || 0) + ':' + (S.sigVer || 0);
  if (_rblk.of === S && _rblk.key === key && _rblk.blk && _rblk.blk.length === N) return _rblk;
  const blk = new Int32Array(N).fill(-1), seg = new Int32Array(N).fill(-1), pos = new Int32Array(N), junc = new Uint8Array(N), plat = new Uint8Array(N);
  const tiles = [], segLen = [], nb = new Map();
  for (let t = 0; t < N; t++) if (railOn(t)) tiles.push(t);
  for (const t of tiles) { const n = railNbrs(t); nb.set(t, n); if (n.length >= 3) junc[t] = 1; }
  for (const b of S.buildings) if (!b.dead && BDEFS[b.type].station) for (const t of railPlatforms(b.x, b.y)) plat[t] = 1;
  let nBlk = 0, nSeg = 0;
  for (const t of tiles) {
    if (seg[t] >= 0) continue;
    if (junc[t]) { seg[t] = nSeg; segLen[nSeg++] = 1; blk[t] = nBlk++; continue; }
    // The segment: the run of non-junction tiles through t, walked from one end (a ring: from its lowest tile).
    const own = (a) => nb.get(a).filter((c) => !junc[c]);
    const run = [t], seen = new Set([t]);
    for (let k = 0; k < run.length; k++) for (const c of own(run[k])) if (!seen.has(c)) { seen.add(c); run.push(c); }
    let start = run.find((a) => own(a).filter((c) => seen.has(c)).length < 2);
    if (start === undefined) start = Math.min(...run);
    const order = [start], done = new Set([start]);
    for (;;) {
      const a = order[order.length - 1], nx = own(a).filter((c) => seen.has(c) && !done.has(c)).sort((x, y) => x - y)[0];
      if (nx === undefined) break;
      order.push(nx); done.add(nx);
    }
    for (const a of run) if (!done.has(a)) order.push(a); // (a branch off the walk: a stray tile of a broken layout)
    let prevPlat = false;
    order.forEach((a, k) => {
      seg[a] = nSeg; pos[a] = k;
      const cut = k > 0 && (plat[a] || prevPlat || (S.sig && S.sig[a] !== undefined));
      if (k === 0 || cut) nBlk++;
      blk[a] = nBlk - 1;
      prevPlat = !!plat[a];
    });
    segLen[nSeg++] = order.length;
  }
  Object.assign(_rblk, { of: S, key, blk, seg, pos, junc, plat, segLen, tiles, nBlk, nSeg });
  return _rblk;
}

/** Could `owner` lay track on tile t? '' if so, otherwise why not. */
function railBlocked(owner, t, resOk, extra) {
  const i = t % S.W, j = (t / S.W) | 0;
  if (!inMap(i, j)) return 'Outside the map.';
  if (deepSea(t)) return 'Track can\'t cross the deep sea. Cross it by ship or by air.'; // (Long Haul: Seas)
  if (S.uc && ucHard(t)) return 'This rock is too hard for a tunnel.'; // (the great cavern's walls, its pillars, the mound: js/deep.js)
  if (S.forest) { const why = woodKeepWhy(t); if (why) return why; }
  if (S.geode) { const why = gemKeepWhy(t); if (why) return why; }
  if (S.salt) { const why = saltKeepWhy(t); if (why) return why; }
  if (S.cald) { const why = caldKeepWhy(t, true); if (why) return why; }
  if (S.ocean) { const why = seaKeepWhy(t) || (seaWall(t) ? 'No track under a dome or through its wall.' : ''); if (why) return why; } // (The Gray Sound: nor on a natural bridge, a vent, hiding kelp or a cave's rock)
  const via = S.bAt[t] ? getE(S.bAt[t]) : null;
  const viaOk = via && via.type === 'viaduct' && via.owner === owner;
  if (S.owner[t] >= 0 && S.owner[t] !== owner && !viaOk) return 'A rival holds that ground. Track can only run on your land or on land no one holds.';
  if (S.owner[t] < 0 && !viaOk) {
    const ours = (u) => (S.rail[u] && wayOwner(u) === owner) || wayPlanBy('railPlan', u, owner);
    const far = S.uc && ucRow(j) && extra ? (u) => ours(u) || extra(u) : ours; // (in the great cavern nearly all is no-one's: a sketched bridge carries on, and lands on the far side, as a road's: ucLanding)
    if (S.terrain[t] === T_ROCK) { if (!tunnelHead(owner, i, j, (u) => ours(u) || (extra && extra(u)))) return 'A tunnel has to start from your land, your track or open ground your bots reach.'; } // (rail tunnels on no-one's land, as a road's: see canRoad)
    else if (crossTile(t)) { if (!bridgeable(t) || !bridgeHead(owner, i, j, far)) return 'Track can only bridge out from your land or your own track.'; }
    else if (!reachZone(owner, t) && !(S.uc && ucAt(t) && [t - 1, t + 1, t - S.W, t + S.W].some(far))) return 'Your bots can\'t reach there yet.';
  }
  if (S.bAt[t] && !pylonAt(t) && !(via && via.type === 'viaduct') && !(via && BDEFS[via.type].gate && via.owner === owner)) return 'There is a building here.'; // track runs through your own Gates
  if (S.res[t] === R_TITANIUM) return TI_KEEP;
  if (S.res[t] && S.res[t] !== R_OIL && !(resOk && railClearable(owner, t))) return 'Clear the resources here first.'; // (an oil seep stays underground, under the track; a player's drag clears them: railClearable)
  if (S.tidal && S.tidal[t] && !riverOpen(t)) return flatWhy();
  if (scorched(t)) return 'This ground is still scorched.';
  if (runwayAt(t)) return 'That\'s an Airfield\'s runway.';
  if (postAt(t)) return 'A Trade Post stands here.';
  if (S.terr && ttyMastAt(t)) return 'A relay mast stands here.';
  return '';
}

/**
 * Can `owner`'s planned track go over the resource on tile t, Workers clearing it first (as Paths → Clear does), the
 * track going down once it's gone? Not a Bio Farm's crop, a Seed Mast's bed nor Titanium (clearWhy). Players' drags only: the
 * rival plans its track round resources.
 */
function railClearable(owner, t) {
  return !!S.res[t] && S.res[t] !== R_OIL && S.res[t] !== R_CROP && S.res[t] !== R_TITANIUM && !(S.sbed && S.sbed[t]);
}

/** Lay (on) or take up (off) the track on tile t. */
function setRail(t, on, owner) {
  if (!!S.rail[t] === !!on) return;
  S.rail[t] = on ? 1 : 0;
  if (on) S.wown[t] = owner ?? (S.wown[t] >= 0 && S.road[t] ? S.wown[t] : S.owner[t]);
  else if (!S.road[t]) S.wown[t] = -1;
  if (on) clearDecor(t);
  S.railVer = (S.railVer || 0) + 1;
  const i = t % S.W, j = (t / S.W) | 0;
  // (Two tiles round it: whether track lies beside track changes how its neighbours join, railBeside.)
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (inMap(i + di, j + dj)) markDirty(i + di, j + dj);
  if (!on && S.sig && S.sig[t] !== undefined) { delete S.sig[t]; S.sigVer = (S.sigVer || 0) + 1; } // (a Signal on it goes with it)
  dirtySpan(t);
}

/**
 * A ship's route over open water (8-way, never cutting a corner of land; bridges pass overhead) from where
 * it is (afloat, or tied up at a Port: from its docks) to a dock of the building at (x, y), the water beside
 * shore tile (x, y), or water tile (x, y). Null if there is none. A ship tied up starts out at its dock.
 */
function seaRoute(u, x, y, arrivalComps) {
  const W = S.W, H = mapRows(), N = W * H, comp = seaNet().comp;
  let starts = [];
  if (u.inside) { const b = getE(u.inside); if (b) starts = portDocks(b.x, b.y); }
  else { const t = tIdx(Math.floor(u.x), Math.floor(u.y)); if (S.terrain[t] === T_WATER) starts = [t]; }
  if (!starts.length || !inMap(x, y)) return null;
  const g = tIdx(x, y);
  let goals;
  if (S.bAt[g]) goals = portDocks(x, y);
  else if (S.terrain[g] === T_WATER) goals = [g];
  else goals = portDocks(x, y);
  goals = goals.filter((t) => (!arrivalComps || arrivalComps.includes(comp[t])) && starts.some((s) => comp[s] === comp[t]));
  if (!goals.length) return null;
  const isGoal = new Set(goals), gx = x, gy = y;
  // (Costs in doubles: kept as floats, a cost that rounded up looked "beaten" by itself again and again,
  // and a long voyage's search never ended. A tile is settled the first time it comes off the heap.)
  const cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-2), settled = new Uint8Array(N), heap = new MinHeap();
  for (const s0 of starts) { cost[s0] = 0; from[s0] = -1; heap.push(s0, dhypot((s0 % W) - gx, ((s0 / W) | 0) - gy) * 0.9); }
  let hit = -1;
  while (heap.size) {
    const a = heap.pop();
    if (settled[a]) continue; // a stale entry: this tile was reached more cheaply since
    settled[a] = 1;
    if (isGoal.has(a)) { hit = a; break; }
    const ai = a % W, aj = (a / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const i = ai + di, j = aj + dj;
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const b = j * W + i;
      if (S.terrain[b] !== T_WATER || settled[b]) continue;
      if (di && dj && (S.terrain[aj * W + i] !== T_WATER || S.terrain[j * W + ai] !== T_WATER)) continue;
      const c = cost[a] + (di && dj ? 1.414 : 1);
      if (c < cost[b]) { cost[b] = c; from[b] = a; heap.push(b, c + dhypot(i - gx, j - gy) * 0.9); }
    }
  }
  if (hit < 0) return null;
  const path = [];
  for (let t = hit; t >= 0; t = from[t]) path.push(t);
  path.reverse();
  if (!u.inside && path[0] === tIdx(Math.floor(u.x), Math.floor(u.y))) path.shift();
  return path;
}

/**
 * A train's route along the track from where it is (on the track, or inside a station: from its
 * platforms) to the platform of the building at (x, y) (or to track tile (x, y)). Avoids enemy guns.
 * Pass a null danger map to check whether the track would connect with the guns out of the way.
 */
function railRoute(u, x, y, arrivalComps, danger = dangerMap(u.owner)) {
  const W = S.W, N = W * mapRows(), net = railNet().comp;
  let starts = [];
  if (u.inside) { const b = getE(u.inside); if (b) starts = railPlatforms(b.x, b.y); }
  else { const t = tIdx(Math.floor(u.x), Math.floor(u.y)); if (railOn(t)) starts = [t]; }
  if (u.inside && danger) starts = starts.filter((t) => !(danger[t] & 1));
  if (!starts.length) return null;
  const g = tIdx(x, y), goals = (S.bAt[g] ? railPlatforms(x, y) : S.rail[g] ? [g] : [])
    .filter((t) => (!arrivalComps || arrivalComps.includes(net[t])) && !(danger?.[t] & 1));
  if (!goals.length) return null;
  const isGoal = new Set(goals), from = new Int32Array(N).fill(-2), cost = new Float64Array(N).fill(Infinity), done = new Uint8Array(N), heap = new MinHeap();
  // Only a locomotive already in the danger area may cross a few covered tiles to get out.
  const escape = danger && (danger[starts[0]] & 1) ? new Uint8Array(N) : null;
  // Trains keep to the right-hand track of a double line (RAIL_SIG.keepRight), and go round a train standing still
  // (RAIL_SIG.busy a tile under it) by a loop when that isn't much further.
  const busy = new Set();
  for (const v of S.bots) { // (from the trains themselves, not this step's sections: the same on a game just loaded)
    if (v === u || v.dead || v.inside || !BOTS[v.type].rail || (v.vel || 0) > 0.05) continue;
    busy.add(tIdx(Math.floor(v.x), Math.floor(v.y)));
    for (const t of v.rtail || []) busy.add(t);
  }
  for (const s of starts) { from[s] = -1; cost[s] = 0; heap.push(s, 0); }
  let hit = -1;
  while (heap.size) {
    const a = heap.pop();
    if (done[a]) continue;
    done[a] = 1;
    if (isGoal.has(a)) { hit = a; break; }
    const ai = a % W, aj = (a / W) | 0;
    for (const b of railNbrs(a)) {
      if (done[b] || net[b] !== net[a]) continue;
      const out = danger?.[b] & 1;
      if (out && (!escape || !(danger[a] & 1) || escape[a] >= SAFE_POCKET)) continue;
      const di = (b % W) - ai, dj = ((b / W) | 0) - aj;
      let c = cost[a] + 1 + (busy.has(b) ? RAIL_SIG.busy : 0);
      if (S.tunnels && Math.abs(di) + Math.abs(dj) > 1) { const T = tunRailPair(a, b); if (T) c += tunLen(T) - 1; } // (through a tunnel: by its length, TUNNEL)
      if (Math.abs(di) + Math.abs(dj) === 1 && railAt((b % W) - dj, ((b / W) | 0) + di) && railBeside(b, b - dj + di * W)) c += RAIL_SIG.keepRight; // (the other line is on its right: it's on the left-hand track)
      if (c < cost[b]) { cost[b] = c; from[b] = a; if (out) escape[b] = escape[a] + 1; heap.push(b, c); }
    }
  }
  if (hit < 0) return null;
  const path = [];
  for (let t = hit; t >= 0; t = from[t]) path.push(t);
  path.reverse();
  // A train inside a station starts by rolling onto its platform; one already on the track skips its own tile.
  if (!u.inside && path[0] === tIdx(Math.floor(u.x), Math.floor(u.y))) path.shift();
  return path;
}

/* ------------------------------------------------------------------ Passenger Town (the city map) */

/*
 * Passenger Town (SHAPE_PRESETS city; LORE.md: the empty town, in Greenreach): the Pathfinder's town for the first
 * colonists, built and never lived in, fills the middle of the map between the bases. A grid of streets runs between
 * blocks of empty buildings (S.town.r, the ruins: rock under their art, so they block the way and nothing is built on
 * them); some street segments are closed by an arcade built over them, so the streets are a maze. Its avenues are old
 * Accord roads (S.road, of TOWN.avenue's surface, owned by no one: a colony's land takes them as its own), worn but
 * still roads, so Haulers can use them once a colony's roads join them.
 *   Two colonies: a band across the map, one avenue down its middle from base to base; laid on the south half and
 *     turned 180° onto the north, tile for tile.
 *   Four (a square map, townQuad): a square town, a colony in front of the middle of each side, a little to its left;
 *     an avenue in front of each runs right across the town (a # of avenues), the town square in the middle with the
 *     civic tower; laid on one quarter and turned 90° at a time onto the others, tile for tile.
 *   Three (a round planet): a round town, the grid clipped to a circle, an avenue from each colony's side to the middle
 *     (one straight down the middle street, the others across the grid at 120°). As fair as a square grid allows: the
 *     buildings, sentries, caches and arcades of the first third matched on the others by where they fall when turned.
 *
 * S.town: { v: 1, x0, y0, x1, y1 (its rectangle, inclusive), rad, lobe (a round town: its radius about the map's
 * middle in front of each colony and how much further it reaches between them, in tiles, townEdge; unset: none), xs, ys (the blocks' spans along each axis, [a, b)), signs: [[x, y]] (the WELCOME TO ITHACA
 * signs: scenery), plazas: [[x, y, w, h, lot]], av: [tile] (the avenues' tiles), r: [ruin] } with a ruin
 * { id, x, y, w, h, k (TOWN_KINDS key), v (its look's seed), hgt (tenths of a tile, as drawn), g: { cement, alloy, chip }
 * (salvage left), n0 (salvage it began with), cache (0, or 1 to 3: TOWN.caches), sen (its sentry's armour, 0: none),
 * scd (the sentry's next shot), by (bit p set: colony p has ordered it stripped), gone (1: stripped, its lot open) }.
 * The rules are in sim.js (townTick, townRun, townDoStrip); the look in js/city.js.
 */

/** Sizes of blocks lo..hi tiles, with 2-tile streets between, filling T tiles exactly (or as near under it as fits). */
function townPart(T, lo, hi, rng) {
  for (let t = T; t >= lo; t--) {
    let nb = 1;
    while (nb * hi + 2 * (nb - 1) < t) nb++;
    while ((nb + 1) * lo + 2 * nb <= t && (t - 2 * (nb - 1)) / nb > (lo + hi) / 2 + 0.5) nb++;
    if (nb * lo + 2 * (nb - 1) > t) continue;
    const s = new Array(nb).fill(lo);
    let left = t - 2 * (nb - 1) - nb * lo;
    while (left > 0) { const k = Math.floor(rng() * nb); if (s[k] < hi) { s[k]++; left--; } }
    return s;
  }
  return [lo];
}

/**
 * Passenger Town for four on a W × W map: `s` half the town's side, `off` how far each colony's avenue (and its base)
 * lies left of the middle of its side (generateMap puts the base there: its starter fields stay in its own quarter).
 */
function townQuad(W) {
  const hw = W / 2, s = Math.min(hw - 13, Math.max(13, Math.round(W * TOWN.ring.four)));
  return { s, off: Math.min(s - 6, Math.max(6, Math.round(s * 0.55))) };
}

/**
 * A round town's edge (three colonies), in tiles from the middle of the map at angle a (y down): its radius `rad` in
 * front of each colony (a at 90°, and 120° either way), reaching `lobe` further out between them.
 */
function townEdge(rad, lobe, a) { return rad + (lobe || 0) * (1 - dcos(3 * (a - Math.PI / 2))) / 2; }
/** Is tile (i, j) in Passenger Town (its rectangle, and a round town's outline)? */
function townIn(i, j) {
  const T = S && S.town;
  if (!T || i < T.x0 || i > T.x1 || j < T.y0 || j > T.y1) return false;
  if (!T.rad) return true;
  const dx = i - (S.W - 1) / 2, dy = j - (S.H - 1) / 2, r = townEdge(T.rad, T.lobe, datan2(dy, dx));
  return dx * dx + dy * dy <= r * r;
}

/**
 * Lay Passenger Town on a new game's map (newGame, before the Command Bases land): `bases` the landing spots. Clears
 * the town's ground (no water, crags or deposits), lays the blocks and their ruins, the avenues as roads, closes street
 * segments with arcades while every street stays reachable and the bases stay joined, and lays it all on the other
 * sides by the map's symmetry.
 */
function townSetup(seed, bases) {
  const W = S.W, H = S.H, N = W * H, rng = makeRng((seed ^ 0x7a0c17) >>> 0);
  const np = bases.length, quad = np === 4, round = np === 3, hw = W / 2, mid = H / 2;
  const ccx = (W - 1) / 2, ccy = (H - 1) / 2, SEC = (2 * Math.PI) / 3;
  const { blockX, blockY } = TOWN;
  // The map's turn: a rect (or a tile) onto the next side (two: the half turn; four: a quarter turn, as generateMap's
  // r4); every twin of a rect, its own first (three: only itself, matched by place below).
  const nTw = quad ? 4 : round ? 1 : 2;
  const turnR = quad ? (r) => ({ ...r, x: W - r.y - r.h, y: r.x, w: r.h, h: r.w }) : (r) => ({ ...r, x: W - r.x - r.w, y: H - r.y - r.h });
  const turnT = quad ? (t) => { const i = t % W, j = (t / W) | 0; return i * W + (W - 1 - j); } : (t) => N - 1 - t;
  const twinsOf = (r) => { const out = [r]; for (let k = 1; k < nTw; k++) out.push(turnR(out[k - 1])); return out; };
  const twinsT = (t) => { const out = [t]; for (let k = 1; k < nTw; k++) out.push(turnT(out[k - 1])); return out; };
  // (the first side's share, by a rect's middle: two, the south half and the west of the middle row; four, the
  // south-west quarter, as the turns divide it; three, all of it)
  const canon = (r) => { const dx = r.x + r.w / 2 - hw, dy = r.y + r.h / 2 - mid; return round || (quad ? dx < 0 && dy >= 0 : dy > 0 || (dy === 0 && dx < 0)); };
  // Three: which third a spot is in (as generateMap's sector), and a spot turned k thirds round.
  const sector = (x, y) => { let a = datan2(y - ccy, x - ccx) - Math.PI / 6; a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return Math.floor(a / SEC) % 3; };
  const rot = (x, y, k) => { const a = k * SEC, c = dcos(a), sn = dsin(a), dx = x - ccx, dy = y - ccy; return [ccx + dx * c - dy * sn, ccy + dx * sn + dy * c]; };
  const mirror = (sp) => sp.slice().reverse().map(([a, b]) => [W - b, W - a]);
  // The blocks' spans along each axis, the town's rectangle, and (three) its radius.
  let xs, ys, rad = 0, lobe = 0, cwx = 2;
  if (quad) {
    const { s, off } = townQuad(W), bx = bases[0].x; // (bx: the base's column, the right half of its avenue)
    const outer = townPart(s - off - 2, blockX[0], blockX[1], rng), q = Math.max(2, Math.round(off * 0.4)), Li = off - q - 2;
    const inner = Li >= blockX[0] ? townPart(Li, blockX[0], blockX[1], rng) : [Li];
    inner[inner.length - 1] += Li - inner.reduce((a, b) => a + b, 0) - 2 * (inner.length - 1); // (any slack: the block by the square)
    const west = [];
    let p = bx - 1 - outer.reduce((a, b) => a + b, 0) - 2 * (outer.length - 1);
    for (const w of outer) { west.push([p, p + w]); p += w + 2; } // (then the avenue, bx - 1 and bx)
    p = bx + 1;
    for (const w of inner) { west.push([p, p + w]); p += w + 2; }
    xs = [...west, [p, W - p], ...mirror(west)]; // (the middle block, the town square, 2q wide across the middle)
    ys = xs;
  } else if (round) {
    const Rb = (H - 13) / 2; // (from the middle to a base)
    rad = Math.min(Rb - TOWN.clear - 1, Math.max(6, Math.round(Rb * TOWN.ring.three)));
    lobe = Math.max(0, Math.min(W / 2 - 4.5, rad * (1 + TOWN.ring.lobe)) - rad);
    const half = townPart(Math.floor(rad + lobe) - 1, blockX[0], blockX[1], rng), south = [];
    let p = hw + 1;
    for (const w of half) { south.push([p, p + w]); p += w + 2; }
    xs = [...mirror(south), ...south];
    ys = xs;
  } else {
    // Along x: blocks from the west edge to a street down the middle (2 wide, or 3 on an odd width), mirrored east.
    cwx = W % 2 ? 3 : 2;
    const Tx = (W - cwx) / 2, sx = townPart(Tx, blockX[0], blockX[1], rng);
    xs = [];
    let p = Tx - sx.reduce((a, b) => a + b, 0) - 2 * (sx.length - 1); // (any slack: on the west edge)
    for (const s of sx) { xs.push([p, p + s]); p += s + 2; }
    for (let k = xs.length - 1; k >= 0; k--) xs.push([W - xs[k][1], W - xs[k][0]]);
    // Along y: a street across the middle, then blocks out toward each base, kept TOWN.clear tiles short of it.
    const by = Math.max(...bases.map((b) => b.y));
    const Ty = Math.max(blockY[0], Math.min(Math.round(H * TOWN.band), by - TOWN.clear - (mid + 1) + 1));
    const sy = townPart(Ty, blockY[0], blockY[1], rng), ysB = [];
    p = mid + 1;
    for (const s of sy) { ysB.push([p, p + s]); p += s + 2; }
    ys = [...ysB.slice().reverse().map(([a, b]) => [H - b, H - a]), ...ysB];
  }
  const x0 = round ? Math.max(0, Math.floor(ccx - rad - lobe)) : quad ? xs[0][0] : 0, x1 = round ? Math.min(W - 1, Math.ceil(ccx + rad + lobe)) : quad ? xs[xs.length - 1][1] - 1 : W - 1;
  const y0 = round ? x0 : ys[0][0], y1 = round ? x1 : ys[ys.length - 1][1] - 1;
  const T = (S.town = { v: 1, x0, y0, x1, y1, xs, ys, signs: [], plazas: [], av: [], r: [] });
  if (round) { T.rad = rad; T.lobe = lobe; }
  const inTown = (i, j) => i >= x0 && i <= x1 && j >= y0 && j <= y1 && (!rad || dist2(i, j, ccx, ccy) <= townEdge(rad, lobe, datan2(j - ccy, i - ccx)) ** 2);
  const rectIn = (r) => inTown(r.x, r.y) && inTown(r.x + r.w - 1, r.y) && inTown(r.x, r.y + r.h - 1) && inTown(r.x + r.w - 1, r.y + r.h - 1);
  // The town's ground: open, level, bare; and a row round it open and level, its deposits kept (the starter fields in
  // front of a base can reach it: on Medium for three, a colony's only Crystal or Ore near home).
  const e0 = S.elev ? S.elev[tIdx(W >> 1, H >> 1)] : 0;
  for (let j = Math.max(0, y0 - 1); j <= Math.min(H - 1, y1 + 1); j++) for (let i = Math.max(0, x0 - 1); i <= Math.min(W - 1, x1 + 1); i++) {
    if (rad && dist2(i, j, ccx, ccy) > (townEdge(rad, lobe, datan2(j - ccy, i - ccx)) + 1.5) ** 2) continue;
    const t = j * W + i;
    if (S.terrain[t] !== T_GROUND || inTown(i, j)) { S.res[t] = 0; S.amt[t] = 0; if (S.fert) S.fert[t] = 0; if (S.grow) S.grow[t] = 0; }
    S.terrain[t] = T_GROUND; if (S.ramp) S.ramp[t] = 0;
    if (S.elev) S.elev[t] = e0;
  }
  // The avenues: two colonies, the middle street from end to end; four, the street in front of each base right across
  // the town (bx - 1 and bx, turned onto the others); three, from the middle out to each colony's side (one straight
  // down the middle street, the others turned 120°: tiles within a tile of the line, so two wide).
  const av = new Uint8Array(N);
  if (quad) {
    const bx = bases[0].x;
    for (let j = y0; j <= y1; j++) for (let i = bx - 1; i <= bx; i++) for (const t of twinsT(j * W + i)) av[t] = 1;
  } else if (round) {
    for (let k = 0; k < 3; k++) {
      const [ex, ey] = rot(ccx, ccy + 1, k), dx = ex - ccx, dy = ey - ccy;
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const a = (i - ccx) * dx + (j - ccy) * dy, q = Math.abs((i - ccx) * dy - (j - ccy) * dx);
        if (a >= -0.5 && q < 0.999 && inTown(i, j)) av[j * W + i] = 1;
      }
    }
  } else {
    const c0 = (W - cwx) / 2;
    for (let j = y0; j <= y1; j++) for (let i = c0; i < c0 + cwx; i++) av[j * W + i] = 1;
  }
  const onAv = (r) => { for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) if (av[j * W + i]) return true; return false; };
  const add = (x, y, w, h, k, extra) => {
    const D = TOWN_KINDS[k], hgt = Math.round((D.h[0] + rng() * (D.h[1] - D.h[0])) * 10), area = w * h;
    const g = D.fixed ? { ...D.fixed } : { cement: Math.max(1, Math.round(area * TOWN.perTile.cement * D.mult)), alloy: Math.round(area * TOWN.perTile.alloy * D.mult), chip: Math.round(area * TOWN.perTile.chip * D.mult) + (D.chips || 0) };
    const r = { id: 0, x, y, w, h, k, v: Math.floor(rng() * 1e6), hgt, g, n0: 0, cache: 0, sen: 0, scd: 0, by: 0, gone: 0, ...extra };
    r.n0 = r.g.cement + r.g.alloy + r.g.chip;
    T.r.push(r);
    return r;
  };
  const leaf = (area) => (area <= 4 ? 'house' : area <= 8 ? (rng() < 0.5 ? 'house' : 'shop') : rng() < 0.45 ? 'tower' : 'flats');
  const split = (x, y, w, h, depth) => {
    const area = w * h;
    if (depth > 0 && (area <= 6 || (area <= 15 && rng() < 0.35))) { add(x, y, w, h, leaf(area)); return; }
    const vert = w > h || (w === h && rng() < 0.5);
    const L = vert ? w : h;
    if (L < 4) { add(x, y, w, h, area <= 4 ? 'house' : 'flats'); return; }
    const c = 2 + Math.floor(rng() * (L - 3));
    if (vert) { split(x, y, c, h, depth + 1); split(x + c, y, w - c, h, depth + 1); } else { split(x, y, w, c, depth + 1); split(x, y + c, w, h - c, depth + 1); }
  };
  // The blocks of the first side's share, nearest the middle first: the civic hall, the civic tower (four: one, in the
  // town square), a school; then parking lots, a plaza, and the rest split into buildings.
  const cen = (r) => [r.x + r.w / 2, r.y + r.h / 2];
  const blocks = [];
  for (const [ya, yb] of ys) for (const [xa, xb] of xs) {
    const b = { x: xa, y: ya, w: xb - xa, h: yb - ya };
    if (quad && xa < hw && xb > hw && ya < mid && yb > mid) { b.square = 1; blocks.push(b); continue; } // (four: the town square)
    if (canon(b) && (!round || [[b.x, b.y], [b.x + b.w - 1, b.y], [b.x, b.y + b.h - 1], [b.x + b.w - 1, b.y + b.h - 1]].some(([i, j]) => inTown(i, j)))) blocks.push(b);
  }
  const dc = (b) => dist2(b.x + b.w / 2, b.y + b.h / 2, ccx, ccy);
  blocks.sort((a, b) => dc(a) - dc(b) || a.y - b.y || a.x - b.x);
  const own = new Set(); // (ruins and plazas that are their own twins: four's town square and its tower)
  let roles;
  if (round) { // three: the first third's blocks get their roles, and each other block the role of the one it turns onto
    const whole = (b) => rectIn(b) && !onAv(b);
    roles = new Map();
    const by3 = [0, 1, 2].map((k) => blocks.filter((b) => sector(...cen(b).map((v) => v - 0.5)) === k));
    const near = (k, b, ok) => { const [x, y] = rot(...cen(b).map((v) => v - 0.5), k); let best = null, bd = Infinity; for (const q of by3[k]) { if (roles.has(q) || !ok(q)) continue; const d = dist2(q.x + q.w / 2 - 0.5, q.y + q.h / 2 - 0.5, x, y); if (d < bd) { bd = d; best = q; } } return best; };
    let n = 0, school = false;
    for (const b of by3[0]) {
      let role = 'split';
      if (whole(b)) {
        const roll = rng();
        if (n === 0) role = 'hall'; else if (n === 1) role = 'spire'; else if (!school && n >= 3 && b.w * b.h >= 12) { role = 'school'; school = true; } else if (roll < TOWN.lots) role = 'lot'; else if (roll < TOWN.lots + TOWN.plaza) role = 'plaza';
        n++;
      }
      roles.set(b, role);
      if (role === 'split') continue;
      for (const k of [1, 2]) { const q = near(k, b, whole); if (q) roles.set(q, role); }
    }
    for (const k of [1, 2]) for (const b of by3[k]) if (!roles.has(b)) roles.set(b, 'split');
  }
  let school = false, n = 0;
  for (const b of blocks) {
    if (b.square) { // four: the town square, the civic tower in its middle (its own twin, as the square is)
      T.plazas.push([b.x, b.y, b.w, b.h, 0]); own.add(T.plazas[T.plazas.length - 1]);
      own.add(add(hw - 1, mid - 1, 2, 2, 'spire'));
      continue;
    }
    const role = round ? roles.get(b) : null;
    if (round ? role === 'hall' : n === 0) add(b.x, b.y, b.w, b.h, 'hall', { sen: TOWN.sentry.hp });
    else if (round ? role === 'spire' : n === 1 && !quad) { // the civic tower on the block's corner nearest the middle, shops round it
      const tx = b.x + b.w / 2 < ccx ? b.x + b.w - 2 : b.x, ty = b.y;
      add(tx, ty, 2, 2, 'spire');
      if (b.h > 2) split(b.x, b.y + 2, b.w, b.h - 2, 1);
      if (b.w > 2) split(tx === b.x ? b.x + 2 : b.x, b.y, b.w - 2, 2, 1);
    } else if (round ? role === 'school' : !school && n >= 3 && b.w * b.h >= 12) { school = true; add(b.x, b.y, b.w, b.h, 'school'); }
    else {
      const roll = round ? 1 : rng();
      if (round ? role === 'lot' : roll < TOWN.lots) { // a parking lot: open asphalt with a few car hulks
        T.plazas.push([b.x, b.y, b.w, b.h, 1]);
        const nc = 2 + Math.floor(rng() * 2);
        for (let k = 0; k < nc; k++) {
          const x = b.x + 1 + Math.floor(rng() * Math.max(1, b.w - 2)), y = b.y + Math.floor(rng() * b.h);
          if (!T.r.some((r) => r.x === x && r.y === y)) add(x, y, 1, 1, 'car');
        }
      } else if (round ? role === 'plaza' : roll < TOWN.lots + TOWN.plaza) T.plazas.push([b.x, b.y, b.w, b.h, 0]);
      else split(b.x, b.y, b.w, b.h, 0);
    }
    n++;
  }
  if (round) {
    // Three: nothing outside the circle; buildings an avenue runs through give way to it (what's left of their lot
    // built up again in smaller ones).
    const keep = [];
    for (const r of T.r.slice()) {
      if (!rectIn(r)) continue;
      if (!onAv(r)) { keep.push(r); continue; }
      const used = new Uint8Array(r.w * r.h), free = (a, c) => !used[c * r.w + a] && !av[(r.y + c) * W + r.x + a];
      for (let c = 0; c < r.h; c++) for (let a = 0; a < r.w; a++) {
        if (!free(a, c)) continue;
        let w = 1, h = 1;
        while (a + w < r.w && free(a + w, c)) w++;
        while (c + h < r.h) { let ok = true; for (let q = a; q < a + w; q++) if (!free(q, c + h)) { ok = false; break; } if (!ok) break; h++; }
        for (let cc = c; cc < c + h; cc++) for (let q = a; q < a + w; q++) used[cc * r.w + q] = 1;
        if (w * h >= 2) keep.push(add(r.x + a, r.y + c, w, h, leaf(w * h)));
      }
    }
    T.r = keep.filter((r) => rectIn(r) && !onAv(r));
  }
  // A few caches, and old Accord sentries still at their posts (the civic hall's, and TOWN.sentry.per - 1 more).
  // (Three: the first third's, each matched by the building of the same kind of size its spot turns onto.)
  const pool = (k, f) => T.r.filter((r) => !own.has(r) && f(r) && (!round || sector(r.x + r.w / 2 - 0.5, r.y + r.h / 2 - 0.5) === k));
  const match = (r, k, f) => { const [x, y] = rot(r.x + r.w / 2 - 0.5, r.y + r.h / 2 - 0.5, k); let best = null, bd = Infinity; for (const q of pool(k, f)) { const d = dist2(q.x + q.w / 2 - 0.5, q.y + q.h / 2 - 0.5, x, y); if (d < bd) { bd = d; best = q; } } return best; };
  const bigF = (r) => (r.k === 'tower' || r.k === 'flats') && !r.sen, big = pool(0, bigF);
  for (let k = 1; k < TOWN.sentry.per && big.length; k++) {
    const r = big.splice(Math.floor(rng() * big.length), 1)[0];
    r.sen = TOWN.sentry.hp;
    if (round) for (const q of [1, 2]) { const m = match(r, q, bigF); if (m) m.sen = TOWN.sentry.hp; }
  }
  const cacheF = (r) => TOWN_KINDS[r.k].cache && !r.cache;
  for (const r of pool(0, () => true)) {
    if (!TOWN_KINDS[r.k].cache || rng() >= TOWN.cacheShare) continue;
    r.cache = 1 + Math.floor(rng() * TOWN.caches.length);
    if (round) for (const q of [1, 2]) { const m = match(r, q, cacheF); if (m) m.cache = r.cache; }
  }
  if (round) { // three: the same number of sentries in every third, and the same salvage (each third's buildings scaled to the mean)
    const sec = (r) => sector(r.x + r.w / 2 - 0.5, r.y + r.h / 2 - 0.5), by3 = [0, 1, 2].map((k) => T.r.filter((r) => sec(r) === k));
    for (const rs of by3) {
      const on = rs.filter((r) => r.sen > 0).sort((a, b) => (a.k === 'hall' ? 0 : 1) - (b.k === 'hall' ? 0 : 1) || b.n0 - a.n0 || a.y - b.y || a.x - b.x);
      for (const r of on.slice(TOWN.sentry.per)) r.sen = 0;
      const off = rs.filter((r) => !r.sen && r.k !== 'car').sort((a, b) => (['hall', 'tower', 'flats', 'school'].includes(a.k) ? 0 : 1) - (['hall', 'tower', 'flats', 'school'].includes(b.k) ? 0 : 1) || b.n0 - a.n0 || a.y - b.y || a.x - b.x);
      for (let k = on.length; k < TOWN.sentry.per && off.length; k++) off.shift().sen = TOWN.sentry.hp;
    }
    const sum = by3.map((rs) => rs.reduce((a, r) => a + r.n0, 0)), mean = (sum[0] + sum[1] + sum[2]) / 3;
    by3.forEach((rs, k) => {
      const f = sum[k] ? mean / sum[k] : 1;
      for (const r of rs) {
        if (r.k === 'car') continue;
        for (const g of ['cement', 'alloy', 'chip']) r.g[g] = Math.round(r.g[g] * f);
        r.g.cement = Math.max(1, r.g.cement);
        r.n0 = r.g.cement + r.g.alloy + r.g.chip;
      }
      // (what rounding left over: a unit of Cement more or less in the biggest buildings, till it comes out even)
      const big = rs.filter((r) => r.k !== 'car').sort((a, b) => b.n0 - a.n0 || a.y - b.y || a.x - b.x);
      let left = Math.round(mean) - rs.reduce((a, r) => a + r.n0, 0);
      for (let n = 0; left !== 0 && big.length && n < 1000; n++) { const r = big[n % big.length], d = left > 0 ? 1 : -1; if (r.g.cement + d < 1) continue; r.g.cement += d; r.n0 += d; left -= d; }
    });
  }
  // The street segments: a column street beside a block row, or a row street under a block column (none on an avenue,
  // nor, three, past the circle). Each with its twins; arcades close some, while every street tile stays reachable
  // and the bases joined.
  const segs = [];
  for (let k = 0; k + 1 < xs.length; k++) for (const [ya, yb] of ys) segs.push({ x: xs[k][1], y: ya, w: xs[k + 1][0] - xs[k][1], h: yb - ya });
  for (let k = 0; k + 1 < ys.length; k++) for (const [xa, xb] of xs) segs.push({ x: xa, y: ys[k][1], w: xb - xa, h: ys[k + 1][0] - ys[k][1] });
  const open = segs.filter((sg) => !onAv(sg) && rectIn(sg));
  const first = open.filter((sg) => (round ? sector(sg.x + sg.w / 2 - 0.5, sg.y + sg.h / 2 - 0.5) === 0 : canon(sg)));
  for (let k = first.length - 1; k > 0; k--) { const m = Math.floor(rng() * (k + 1)); [first[k], first[m]] = [first[m], first[k]]; }
  // the town's ruins in the terrain, with their twins
  const south = T.r.filter((r) => !own.has(r));
  for (const r of south) T.r.push(...twinsOf({ ...r, g: { ...r.g } }).slice(1));
  const solid = (r, v) => { for (const q of twinsOf(r)) for (let j = q.y; j < q.y + q.h; j++) for (let i = q.x; i < q.x + q.w; i++) S.terrain[j * W + i] = v; };
  for (const r of T.r) for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) S.terrain[j * W + i] = T_ROCK;
  const streets = [];
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (inTown(i, j) && S.terrain[j * W + i] === T_GROUND) streets.push(j * W + i);
  const seen = new Uint8Array(N);
  const joined = () => {
    seen.fill(0);
    const s0 = tIdx(bases[0].x, bases[0].y), q = [s0];
    seen[s0] = 1;
    for (let h = 0; h < q.length; h++) {
      const a = q[h], i = a % W;
      for (const b of [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W]) if (b >= 0 && b < N && !seen[b] && S.terrain[b] === T_GROUND) { seen[b] = 1; q.push(b); }
    }
    return bases.every((b) => seen[tIdx(b.x, b.y)]) && streets.every((t) => seen[t] || S.terrain[t] !== T_GROUND);
  };
  if (!joined()) { // (the map round the town cut a base off: no arcades, and a lane opened from each base into the town)
    const lane = (t) => { if (S.terrain[t] !== T_GROUND) { S.terrain[t] = T_GROUND; S.res[t] = 0; } };
    if (round) for (const b of bases) { let x = b.x, y = b.y; for (let k = 0; k < 400 && !inTown(Math.round(x), Math.round(y)); k++) { lane(tIdx(Math.round(x), Math.round(y))); const d = dist(x, y, ccx, ccy) || 1; x += (ccx - x) / d * 0.5; y += (ccy - y) / d * 0.5; } }
    else for (let j = y1 + 1; j <= bases[0].y; j++) for (const t of twinsT(j * W + bases[0].x)) lane(t);
  }
  const closed = [];
  for (const sg of first) {
    if (rng() >= TOWN.close) continue;
    const set = [sg];
    if (round) for (const k of [1, 2]) {
      const [x, y] = rot(sg.x + sg.w / 2 - 0.5, sg.y + sg.h / 2 - 0.5, k);
      let best = null, bd = Infinity;
      for (const q of open) { if (closed.includes(q) || set.includes(q) || sector(q.x + q.w / 2 - 0.5, q.y + q.h / 2 - 0.5) !== k) continue; const d = dist2(q.x + q.w / 2 - 0.5, q.y + q.h / 2 - 0.5, x, y); if (d < bd) { bd = d; best = q; } }
      if (best) set.push(best);
    }
    if (round && set.length < 3) continue; // (three: only one that every third can match)
    for (const q of set) solid(q, T_ROCK);
    if (joined()) closed.push(...set); else for (const q of set) solid(q, T_GROUND);
  }
  for (const r of closed) { const a = add(r.x, r.y, r.w, r.h, 'arcade'); T.r.push(...twinsOf({ ...a, g: { ...a.g } }).slice(1)); }
  // The rest of the street tiles are bare old paving; ids for every ruin, in order of place.
  T.r.sort((a, b) => (a.y * W + a.x) - (b.y * W + b.x));
  for (const r of T.r) r.id = S.nextId++;
  for (const p of T.plazas.slice()) if (!own.has(p)) for (const q of twinsOf({ x: p[0], y: p[1], w: p[2], h: p[3] }).slice(1)) T.plazas.push([q.x, q.y, q.w, q.h, p[4]]);
  // The avenues: old Accord roads, worn, no one's till a colony's land takes them.
  for (let t = 0; t < N; t++) {
    if (!av[t] || S.terrain[t] !== T_GROUND) continue;
    S.road[t] = 1; S.pave[t] = TOWN.avenue; S.wown[t] = -1; S.res[t] = 0;
    T.av.push(t);
  }
  S.roadVer = (S.roadVer || 0) + 1;
  // WELCOME TO ITHACA, at the mouth of each colony's avenue, facing it.
  if (round) {
    const sx = hw + 1, sy = Math.min(H - 1, Math.ceil(ccy + rad) + 1);
    for (let k = 0; k < 3; k++) { const [x, y] = rot(sx, sy, k); T.signs.push([clamp(Math.round(x), 0, W - 1), clamp(Math.round(y), 0, H - 1)]); }
  } else if (quad) {
    for (const t of twinsT(Math.min(H - 1, y1 + 1) * W + bases[0].x + 1)) T.signs.push([t % W, (t / W) | 0]);
  } else {
    const sx0 = (W >> 1) + (cwx === 3 ? 2 : 1);
    T.signs.push([sx0, Math.min(H - 1, y1 + 1)], [W - 1 - sx0, Math.max(0, y0 - 1)]);
  }
  return T;
}

/* ------------------------------------------------------------------ The Walking Factory */

/*
 * The Walking Factory (SHAPE_PRESETS walker): an old Accord mobile factory, a huge dormant machine in the cradle at the
 * middle of the map. Armed robots aboard claim it (walkerClaim in sim.js); claimed, it wakes, walks out along a spur to
 * its loop on the side of the colony that claimed it, and goes round the loop for good, turning toward each new holder;
 * while held it builds Warbots for its holder (walkerBuild). Its yard, the loop and everything inside it (WALKER.yard
 * tiles either side of it), is open, bare, level ground nothing can be built on; a lane is opened from each base to it.
 * Laid on the map's own symmetry (two: the half turn; four: the quarter turn; three: as near as a grid allows), from the
 * middle of the map, so every colony is as far from its cradle and its loop.
 *
 * S.walker: { v: 1, cx, cy (the middle of the map, in map units), R (the loop's radius), Y (the yard's reach either side
 * of it), hr, home: [[x, y]] (the landing spots: the yard stops `hr` tiles short of them, 8 or as near as the loop
 * leaves on a small map), x, y (its middle), h (its
 * heading), od (tiles walked: its stride), ph (0: dormant in the cradle; 1: walking out the spur to its loop; 2: on the
 * loop), a (its place on the loop, radians; on the spur, where it will join it), dir (+1 or -1 round the loop), tx, ty
 * (the spur's end), owner (its holder, -1: no one), cap (whose claim is building while no one holds it, -1), prog (0 to
 * 1: the holder's hold, or cap's claim), t (seconds to its next Warbot), hot (1: contested), kids (ids of the Warbots it
 * built) }. The rules are in sim.js (walkerTick); the look in js/walker.js.
 */
function walkerSetup(bases) {
  const W = S.W, H = S.H, cx = W / 2, cy = H / 2;
  const d0 = Math.min(...bases.map((b) => dist(b.x + 0.5, b.y + 0.5, cx, cy))), Y = WALKER.yard;
  const R = Math.max(WALKER.min, Math.min(Math.round(d0 * WALKER.ring), Math.floor(d0 - WALKER.gap - Y), Math.floor(Math.min(cx, cy) - Y - 2)));
  S.walker = { v: 1, cx, cy, R, Y, hr: Math.min(8, d0 - R - WALKER.deck - 0.6), home: bases.map((b) => [b.x, b.y]), x: cx, y: cy, h: Math.PI / 2, od: 0, ph: 0, a: 0, dir: 1, tx: cx, ty: cy, owner: -1, cap: -1, prog: 0, t: WALKER.every, hot: 0, kids: [] };
  const e0 = S.elev ? S.elev[tIdx(W >> 1, H >> 1)] : 0, L2 = WALKER.lane * WALKER.lane;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = j * W + i, x = i + 0.5, y = j + 0.5;
    if (walkerYard(i, j)) {
      S.terrain[t] = T_GROUND; S.res[t] = 0; S.amt[t] = 0;
      if (S.fert) S.fert[t] = 0;
      if (S.grow) S.grow[t] = 0;
      if (S.ramp) S.ramp[t] = 0;
      if (S.elev) S.elev[t] = e0;
      continue;
    }
    // A lane from each base out to the yard: any crag or water on the way opened up (the base's own ground left be).
    if (S.terrain[t] === T_GROUND) continue;
    for (const b of bases) {
      const ax = b.x + 0.5, ay = b.y + 0.5, vx = cx - ax, vy = cy - ay, ux = x - ax, uy = y - ay, vv = vx * vx + vy * vy, dot = ux * vx + uy * vy;
      if (dot <= 0 || dot >= vv || ux * ux + uy * uy <= S.walker.hr * S.walker.hr) continue;
      const cr = ux * vy - uy * vx;
      if ((cr * cr) / vv > L2) continue;
      S.terrain[t] = T_GROUND; S.res[t] = 0; S.amt[t] = 0;
      if (S.elev) S.elev[t] = e0;
      break;
    }
  }
}

/** Is tile (i, j) on the Walking Factory's yard (its loop and all inside, short of the bases' own ground)? */
function walkerYard(i, j) {
  const w = S && S.walker;
  if (!w) return false;
  const x = i + 0.5, y = j + 0.5, r = w.R + w.Y;
  if (dist2(x, y, w.cx, w.cy) > r * r) return false;
  for (const [bx, by] of w.home) if (dist2(i, j, bx, by) <= w.hr * w.hr) return false;
  return true;
}

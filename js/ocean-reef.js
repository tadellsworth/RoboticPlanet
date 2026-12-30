'use strict';
/*
 * The Sunlit Reef: the third ocean map (SHAPE_PRESETS ocean and reef; IDEAS.md, "The Sunlit Reef"). Bright, shallow water.
 * This file holds the map (reefMap, called by oceanMap in js/ocean.js) and what is its own:
 *   wall     the coral reefs (S.ocean.reef.wall, a list of tiles): rock to every robot at any tide.
 *   gaps     the ways through the reef round each base (S.ocean.reef.gaps: { x, y, r, dx, dy }, (dx, dy) the way in).
 *   hide     the seagrass meadows (S.ocean.hide): as The Gray Sound's hiding kelp.
 * One half of the map is the other turned half a turn.
 *
 * And its rules, part of the simulation (S.reef). The tide (reefTide) goes by the game's clock alone. At low tide the reefs
 * are walls to submarines and torpedoes too; at high tide both go over them. A submarine over a reef when the water is
 * down is stuck there till the next high tide. Torpedoes, Torches and explosions break coral, which grows back. Every
 * hook in the shared files asks S.reef first, so no other map runs any of it. How it looks: js/ocean-reef-ui.js.
 */
const REEF = {
  ver: 1,
  seed: 0x4eef5,
  w: 72, h: 48,         // the plan below is drawn on this many tiles (Medium), and stretched to the map's size
  base: [10, 23],
  // The reefs: [points along the middle, half the width at each].
  reefs: [
    [[[15.5, -3], [18.6, 6], [21.4, 12.6]], [2.3, 2.4, 1.9]],
    [[[22.6, 20.6], [22.6, 27], [20.4, 33.2]], [1.8, 2, 1.8]],
    [[[16.8, 40.2], [14.6, 45], [13, 51]], [1.7, 2.3, 2.4]],
    [[[27.5, 6], [31, 4.2]], [1.3, 1.3]], [[[28.4, 40], [31.4, 42.4]], [1.4, 1.4]], [[[40, 8.6], [41.5, 9.6]], [1, 1]],
  ],
  ring: { x: 36, y: 24, rx: 8.2, ry: 7.6, from: -124, to: 4, w: 1.6 }, // the coral ring in the middle (degrees; the other half is its twin)
  gaps: [[22, 16.6, 4.2], [18.6, 36.7, 4]],
  hide: [[3.4, 31.6, 2.1], [16, 18.4, 1.5], [28.6, 20.4, 1.8], [34, 13, 1.7], [8, 45, 1.8], [24.8, 43.6, 1.6]],
  home: [['ore', -5, -6, 1.6, 0.9, 5], ['crystal', 5, -6, 1.6, 0.9, 5], ['stalk', -7, -1, 2, 0.85, 9], ['stone', 7, 0, 1.6, 0.9, 7],
    ['stalk', -5, 5, 1.4, 0.8, 4], ['stone', 3, 6, 1.2, 0.8, 4], ['soil', 0, -7.5, 1.8, 0.85, 7]],
  fields: [['ore', 9, 11.5, 1.6, 6], ['crystal', 7, 37.5, 1.5, 5], ['ore', 33.2, 24.4, 1.8, 7], ['crystal', 36.4, 27.2, 1.6, 5], ['ore', 27.4, 33.5, 1.5, 5],
    ['crystal', 26.6, 12.4, 1.4, 5], ['oil', 12.6, 5, 1.3, 4], ['oil', 36, 20.6, 1.2, 3], ['oil', 14, 34.5, 1.2, 3], ['stalk', 4.5, 7, 2, 8], ['stalk', 30.5, 36.8, 1.8, 7],
    ['stone', 34, 8.6, 1.5, 5], ['stone', 12, 41, 1.5, 5], ['soil', 13, 30.5, 1.8, 7], ['stalk', 24, 3, 1.7, 6]],
  // The tide, in seconds: the water is up for the first time at `first`, and stays up `high`; it is down for `low`; `turn` to rise or
  // to fall; the warning comes `warn` before it starts to fall (and as long before it starts to rise).
  first: 420, high: 140, low: 210, turn: 20, warn: 30,
  flow: 0.8,            // tiles a second: the current through the gaps while the water rises (in) or falls (out)
  // Coral: `need` torpedoes break a tile; a Torch does `torch` of one a second; `grow` seconds till it is back. An explosion counts for one within `near` tiles.
  need: 4, torch: 0.5, grow: 480, near: 0.9,
  off: 3, reach: 5,     // a Pike breaking coral hangs `off` tiles out, and fires from `reach` at most
  spare: 3,             // a submarine starts over a reef only when it will be across this many seconds before the water is down
};

/** The Sunlit Reef (oceanMap): what generateMap returns. */
function reefMap(seed, W, H, cfg) {
  const F = REEF, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const terrain = new Uint8Array(N).fill(T_GROUND), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1), cave = new Uint8Array(N);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const kx = W / F.w, ky = H / F.h, k0 = Math.min(kx, ky, 1.2), rng = makeRng((seed ^ F.seed) >>> 0), sH = seed * 7 + 11, X = (x) => x * kx - 0.5, Y = (y) => y * ky - 0.5;
  const both = (t, fn) => { fn(t); fn(mir(t)); };
  const bx = Math.round(X(F.base[0])), by = Math.round(Y(F.base[1])), kept = new Uint8Array(N);

  // 1) The reefs: thick lines with a ragged edge, open at the gaps.
  const G = F.ring, ring = [], lines = F.reefs.slice();
  for (let q = 0; q <= 12; q++) { const a = (G.from + (G.to - G.from) * q / 12) * Math.PI / 180; ring.push([G.x + G.rx * dcos(a), G.y + G.ry * dsin(a)]); }
  lines.push([ring, ring.map(() => G.w)]);
  const L = lines.map(([p, w]) => [p.map(([x, y]) => [X(x), Y(y)]), w.map((v) => v * k0)]);
  const gaps = F.gaps.map(([x, y, r]) => ({ x: X(x) + 0.5, y: Y(y) + 0.5, r: r * k0, dx: -1, dy: 0 }));
  const coral = (i, j) => {
    if (gaps.some((g) => dist2(i + 0.5, j + 0.5, g.x, g.y) < sq(1.9 * k0))) return false;
    const rag = (fbm(i / 2.4, j / 2.4, sH, 2) - 0.5) * 1.5;
    for (const [p, w] of L) for (let q = 0; q + 1 < p.length; q++) {
      const [ax, ay] = p[q], [cx, cy] = p[q + 1], dx = cx - ax, dy = cy - ay, s = clamp(((i - ax) * dx + (j - ay) * dy) / (dx * dx + dy * dy), 0, 1);
      if (Math.sqrt(dist2(i, j, ax + dx * s, ay + dy * s)) <= w[q] + (w[q + 1] - w[q]) * s + rag) return true;
    }
    return false;
  };
  const wall = [];
  for (let t = 0; t < N; t++) { const i = t % W, j = (t / W) | 0; if (dist2(i, j, bx, by) < 81 || dist2(i, j, W - 1 - bx, H - 1 - by) < 81) continue; if (coral(i, j) || coral(W - 1 - i, H - 1 - j)) terrain[t] = T_ROCK; }
  { // (a pocket no robot can walk to is filled in, and a scrap of one or two tiles cleared)
    const part = (from, ok) => { const seen = new Set([from]), q = [from]; for (let h = 0; h < q.length; h++) { const i = q[h] % W, j = (q[h] / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = id(i + a, j + b); if (inside(i + a, j + b) && !seen.has(u) && ok(u)) { seen.add(u); q.push(u); } } } return seen; };
    const open = part(id(bx, by), (t) => terrain[t] === T_GROUND);
    for (let t = 0; t < N; t++) if (terrain[t] === T_GROUND && !open.has(t)) terrain[t] = T_ROCK;
    const done = new Uint8Array(N);
    for (let t = 0; t < N; t++) if (terrain[t] === T_ROCK && !done[t]) { const P = part(t, (u) => terrain[u] === T_ROCK); for (const u of P) { done[u] = 1; if (P.size < 3) terrain[u] = T_GROUND; } }
    for (let t = 0; t < N; t++) if (terrain[t] === T_ROCK) wall.push(t);
  }

  // 2) The seagrass.
  const hide = [];
  for (const [x, y, r0] of F.hide) {
    const cx = X(x), cy = Y(y), r = r0 * k0, one = [];
    for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if (inside(i, j) && dist2(i, j, cx, cy) <= r * r && terrain[id(i, j)] === T_GROUND && !kept[id(i, j)]) one.push(id(i, j));
    for (const t of one) both(t, (q) => { kept[q] = 1; });
    hide.push(one, one.map(mir).reverse());
  }

  // 3) The deposits, each with its twin; none right beside the coral, whose heads lean over it.
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  const byReef = (t) => { for (let q = 0; q < 9; q++) { const i = t % W + (q % 3) - 1, j = ((t / W) | 0) + ((q / 3) | 0) - 1; if (inside(i, j) && terrain[id(i, j)] === T_ROCK) return true; } return false; };
  const free = (t) => terrain[t] === T_GROUND && !res[t] && !fert[t] && !kept[t] && !byReef(t);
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
  for (const [kind, dx, dy, r, fill, least] of F.home) field(kind, bx + dx, by + dy, r, fill, least);
  for (const [kind, x, y, r, least] of F.fields) field(kind, X(x), Y(y), r, kind === 'oil' ? 0.95 : 0.85, least);
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) if (res[t]) {
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    amt[t] = clamp(Math.round(RES[res[t]].amount * RPR.amount * (RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1) * OCEAN.rich), 1, 255);
  }
  return {
    terrain, res, amt, grow, elev, ramp, fert, cave, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    ocean: { v: OCEAN.ver, br: [], vents: [], hide, reef: { v: F.ver, wall, gaps: [...gaps, ...gaps.map((g) => ({ x: W - g.x, y: H - g.y, r: g.r, dx: -g.dx, dy: -g.dy }))] } },
  };
}

/* ------------------------------------------------------------------ the tide */

/**
 * What changes (S.reef; S.ocean.reef never does). `off`: seconds the tide's clock runs ahead of the game's (a mission sets
 * it). `ph`: the phase at the last tick, `wn`: whether its warning was given. `dug`: broken tiles, and when each grows back.
 * `n`: how often the reefs have changed. `hurt`: torpedoes a standing tile has taken.
 */
function reefStart() { S.reef = { v: REEF.ver, off: 0, ph: 'low', wn: 0, n: 0, dug: {}, hurt: {} }; }

/** The tide at game time `at` (now): { ph: 'low' | 'rise' | 'high' | 'fall', left: seconds till that ends, lvl: how high the water is, 0 to 1, warn: it starts to turn soon }. */
function reefTide(at = S.time) {
  const F = REEF, round = 2 * F.turn + F.high + F.low, up = at + S.reef.off - (F.first - F.turn), u = up < 0 ? up : up % round;
  if (u < 0) return { ph: 'low', left: -u, lvl: 0, warn: -u <= F.warn };
  if (u < F.turn) return { ph: 'rise', left: F.turn - u, lvl: u / F.turn, warn: false };
  if (u < F.turn + F.high) return { ph: 'high', left: F.turn + F.high - u, lvl: 1, warn: F.turn + F.high - u <= F.warn };
  if (u < 2 * F.turn + F.high) return { ph: 'fall', left: 2 * F.turn + F.high - u, lvl: (2 * F.turn + F.high - u) / F.turn, warn: false };
  return { ph: 'low', left: round - u, lvl: 0, warn: round - u <= F.warn };
}
/** Are the reefs under water: do submarines and torpedoes go over them? */
function reefOver() { const p = reefTide().ph; return p === 'high' || p === 'fall'; }
/** Seconds till the reefs are walls again (0: they are). */
function reefTime() { const T = reefTide(); return T.ph === 'high' ? T.left + REEF.turn : T.ph === 'fall' ? T.left : 0; }

const REEFP = { of: null, wall: null }; // which tiles had coral at the start, by tile, worked out once a game
/** Does coral stand on tile t? */
function reefWallAt(t) {
  if (REEFP.of !== S.ocean) { const w = new Uint8Array(S.W * S.H); for (const q of S.ocean.reef.wall) w[q] = 1; REEFP.of = S.ocean; REEFP.wall = w; }
  return REEFP.wall[t] === 1 && S.terrain[t] === T_ROCK;
}
/** Is (x, y) over standing coral? */
function reefAt(x, y) { const i = Math.floor(x), j = Math.floor(y); return inMap(i, j) && reefWallAt(tIdx(i, j)); }
/** Is submarine u stuck on a reef: over coral, off the ground, with the water down? */
function reefStuck(u) { return !!S.reef && !!u.sf && BOTS[u.type].sub && (u.alt || 0) > 0 && u.sf.ph !== 'ground' && reefAt(u.x, u.y) && !reefOver(); }
/** Does no coral stand in the way from (x0, y0) to (x1, y1), for something `half` tiles wide to each side? */
function reefFree(x0, y0, x1, y1, half = 0) {
  const dx = x1 - x0, dy = y1 - y0, d = dhypot(dx, dy), n = Math.ceil(d / 0.25), px = d > 0.01 ? (-dy / d) * half : 0, py = d > 0.01 ? (dx / d) * half : 0;
  for (let k = 0; k <= n; k++) {
    const x = x0 + (dx * k) / (n || 1), y = y0 + (dy * k) / (n || 1);
    if (reefAt(x + px, y + py) || (half && reefAt(x - px, y - py))) return false;
  }
  return true;
}
/** Does a torpedo get from (x0, y0) to (x1, y1) at this tide? */
function reefClear(x0, y0, x1, y1) { return reefOver() || reefFree(x0, y0, x1, y1); }

/* ------------------------------------------------------------------ submarines round, over and on the reefs */

const REEF_HULL = 0.38; // half the width a submarine needs
/** The way for a submarine from (x, y) to (tx, ty) round the coral: spots to go by, the last where it ends (the open water nearest (tx, ty)). Null when there is none. */
function reefPath(x, y, tx, ty) {
  const W = S.W, N = W * S.H, a = tIdx(clamp(Math.floor(x), 0, W - 1), clamp(Math.floor(y), 0, S.H - 1)), on = reefWallAt(a), G = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), heap = [], done = new Uint8Array(N);
  const less = (p, q) => p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
  const push = (e) => { let k = heap.push(e) - 1; while (k > 0) { const m = (k - 1) >> 1; if (!less(heap[k], heap[m])) break; [heap[k], heap[m]] = [heap[m], heap[k]]; k = m; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let k = 0; ;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && less(heap[c], heap[m])) m = c; if (m === k) break; [heap[k], heap[m]] = [heap[m], heap[k]]; k = m; } } return top; };
  // Every tile it can get to, by how far; then back from the one nearest where it is going. (From on a reef: off it by the shortest way.)
  const h = (t) => dist(t % W + 0.5, ((t / W) | 0) + 0.5, tx, ty);
  G[a] = 0; push([h(a), a]);
  let best = a, bh = on ? Infinity : h(a);
  while (heap.length) {
    const t = pop()[1];
    if (done[t]) continue;
    done[t] = 1;
    const i = t % W, j = (t / W) | 0;
    if (!reefWallAt(t)) { const d = h(t); if (d < bh - 1e-9) { bh = d; best = t; } if (d < 0.75) break; }
    for (let q = 0; q < 8; q++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][q], dy = [0, 0, 1, -1, 1, -1, 1, -1][q];
      if (!inMap(i + dx, j + dy)) continue;
      const b = t + dx + dy * W, w = reefWallAt(b);
      if (done[b] || (w && !(on && reefWallAt(t))) || (q > 3 && !on && (reefWallAt(t + dx) || reefWallAt(t + dy * W)))) continue;
      const g = G[t] + (q > 3 ? 1.4142 : 1) * (w ? 12 : 1);
      if (g < G[b] - 1e-9) { G[b] = g; from[b] = t; push([g + h(b), b]); }
    }
  }
  if (bh === Infinity) return null;
  const P = []; for (let t = best; t >= 0 && t !== a; t = from[t]) P.push([(t % W) + 0.5, ((t / W) | 0) + 0.5]);
  P.reverse();
  if (!reefAt(tx, ty) && bh < 0.75) { if (P.length) P[P.length - 1] = [tx, ty]; else P.push([tx, ty]); }
  return P;
}
/** The open water nearest (x, y), as a spot. */
function reefOff(x, y) { const P = reefPath(x, y, x, y); return P && P.length ? { x: P[P.length - 1][0], y: P[P.length - 1][1] } : { x, y }; }

/** Submarine u is stuck (craftFly asks first): it settles on the coral, burns nothing and waits for the water. True if so. */
function reefHeld(u, dt) {
  if (!reefStuck(u)) return false;
  if (!u.rs) {
    u.rs = 1;
    postMsg(u.owner, `Your ${BOTS[u.type].name} is stuck on a reef until high tide. Any robot can shoot it.`, Math.floor(u.x), Math.floor(u.y), 'bad');
    if (isMe(u.owner)) sfx('alert');
    sfx('reefstuck', u.x, u.y);
  }
  u.vel = 0; u.quiet = 0; u.sf.ph = 'up'; // (up again once the water is back)
  u.alt = Math.max(0.2, (u.alt || 0) - dt / SPACE.climb);
  return true;
}
/**
 * Submarine u under way to (tx, ty) (craftFly, 'go'): with coral on its line that it can't cross in time, it goes round.
 * True when that is all it does this tick; false to sail straight.
 */
function reefSail(u, tx, ty, dt) {
  const F = u.sf, v = craftSpeed(u), left = reefTime(), here = reefAt(u.x, u.y);
  if (F.ph !== 'go') { delete u.rw; return false; }
  if (reefFree(u.x, u.y, tx, ty, REEF_HULL)) {
    if (left > 0 || dist2(u.x, u.y, tx, ty) < 0.36) { delete u.rw; return false; }
    return reefRow(u, [[tx, ty]], v, dt, here, left); // (low tide: straight along the line, without the swing a turn takes)
  }
  if (left > 0) { // (the water is up: over it, if it is across the last of it in time and doesn't stop on it with the water about to go)
    const d = dist(u.x, u.y, tx, ty); let last = 0;
    for (let s = 0; s <= d; s += 0.5) if (reefAt(u.x + ((tx - u.x) * s) / d, u.y + ((ty - u.y) * s) / d)) last = s;
    if (reefAt(tx, ty) || last / Math.max(0.3, v) + 1.5 + REEF.spare < left) { delete u.rw; return false; }
  }
  let R = u.rw;
  if (!R || dist2(R.tx, R.ty, tx, ty) > 0.25 || R.n !== S.reef.n) R = u.rw = { tx, ty, n: S.reef.n, p: reefPath(u.x, u.y, tx, ty) || [] };
  while (R.p.length > 1 && (dist2(u.x, u.y, R.p[0][0], R.p[0][1]) < 0.09 || reefFree(u.x, u.y, R.p[1][0], R.p[1][1], REEF_HULL))) R.p.shift();
  return reefRow(u, R.p, v, dt, here, left);
}
/** ...submarine u goes on along the spots P, the next one first. */
function reefRow(u, P, v, dt, here, left) {
  const q = P[0], bt = BOTS[u.type];
  if (!q) { u.vel = 0; return true; }
  const dx = q[0] - u.x, dy = q[1] - u.y, d = dhypot(dx, dy);
  if (d < 0.1) { u.vel = 0; if (P.length > 1) P.shift(); return true; } // (as near as it gets: it waits for the water)
  const err = wrapAngle(datan2(dy, dx) - (u.face || 0));
  u.face = wrapAngle((u.face || 0) + clamp(err, -SPACE.turn * dt, SPACE.turn * dt));
  const stop = Math.sqrt(2 * bt.brake * (d + (P.length > 1 ? 0.35 : 0)));
  u.vel = Math.abs(err) < 0.35 ? Math.min(v, stop, (u.vel || 0) + bt.accel * dt) : Math.max(0, (u.vel || 0) - bt.brake * dt);
  const step = Math.min(d, u.vel * dt), x = u.x + (dx / d) * step, y = u.y + (dy / d) * step;
  if (step > 0 && (here || left > 0 || !reefAt(x, y))) { u.x = x; u.y = y; u.moved = 1; u.odo = ((u.odo || 0) + step) % 1000; }
  return true;
}
/** Where Pike u fires from at `goal` (a: torpAim's answer) on its order T: an angle off it with open water under the Pike and, at low tide, nothing between. Looked for again when the tide has turned. */
function reefStation(u, goal, T, a) {
  const ph = reefOver() ? 1 : 0, key = ph + S.reef.n * 2;
  if (T.rk === key && T.a !== undefined) return;
  const a0 = T.a !== undefined ? T.a : wrapAngle(datan2(u.y - a.cy, u.x - a.cx) + ((u.id % 5) - 2) * 0.13), keep = SUB.pike.hold + a.r;
  T.rk = key; T.a = a0;
  for (let k = 0; k < 24; k++) {
    const b = wrapAngle(a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12)), x = a.cx + dcos(b) * keep, y = a.cy + dsin(b) * keep;
    if (x < 1 || y < 1 || x > S.W - 1 || y > S.H - 1 || reefAt(x, y) || (!ph && !reefFree(x, y, a.cx + dcos(b) * a.r, a.cy + dsin(b) * a.r))) continue;
    T.a = b; return;
  }
}
/** The warning before the water goes: every submarine waiting over a reef leaves it. (One ordered onto it after that stays.) */
function reefLeave() {
  const n = S.players.map(() => 0);
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].sub || !u.sf || (u.alt || 0) < 0.3) continue;
    const T = u.task, on = T && T.type === 'hold' ? reefAt(T.x, T.y) : reefAt(u.x, u.y) && (u.quiet || u.sf.ph === 'hold');
    if (!on) continue;
    if (S.players[u.owner].ai && S.difficulty === 'normal' && hash2(u.id, S.tick, S.seed ^ 0x4eef) < REEF_FORGETS) continue; // (a rival at Normal sometimes forgets)
    const to = T && T.type === 'hold' ? reefOff(T.x, T.y) : reefOff(u.x, u.y);
    u.quiet = 0; n[u.owner]++;
    if (T && T.type === 'hold') { T.x = to.x; T.y = to.y; } else if (BOTS[u.type].gunship) u.task = { type: 'hold', x: to.x, y: to.y }; else { u.sf.tx = to.x; u.sf.ty = to.y; }
    if (u.sf.ph === 'hold') u.sf.ph = 'go';
  }
  return n;
}
const REEF_FORGETS = 0.35;

/** Each tick (simStep): the tide's warnings, the current through the gaps, and coral growing back. */
function reefTick(dt) {
  const R = S.reef, T = reefTide();
  if (T.ph !== R.ph) {
    R.ph = T.ph; R.wn = 0;
    if (T.ph === 'high') { reefSay('High tide: submarines and torpedoes can go over the reefs.'); for (const u of S.bots) if (u.rs) delete u.rs; } else if (T.ph === 'low') reefSay('Low tide: the reefs block submarines and torpedoes.');
    if (T.ph === 'rise' || T.ph === 'fall') sfx('tideturn', S.W / 2, S.H / 2);
  }
  if (T.warn && !R.wn) {
    R.wn = 1;
    const n = T.ph === 'high' ? reefLeave() : null;
    for (const P of S.players) if (!P.absent && !P.out) postMsg(P.id, n ? `The tide falls in ${REEF.warn} seconds.${n[P.id] ? ` Your submarines are leaving the reefs. Order one back to make it stay.` : ''}` : `The tide rises in ${REEF.warn} seconds.`, undefined, undefined, 'warn');
  }
  if (T.ph === 'rise' || T.ph === 'fall') { // (the current: in through each gap as it rises, out as it falls)
    const k = (T.ph === 'rise' ? 1 : -1) * REEF.flow * dt;
    for (const u of S.bots) {
      if (u.dead || !BOTS[u.type].sub || !u.sf || (u.alt || 0) <= 0.3 || reefStuck(u)) continue;
      const g = S.ocean.reef.gaps.find((q) => dist2(u.x, u.y, q.x, q.y) < q.r * q.r);
      if (!g) continue;
      const x = clamp(u.x + g.dx * k, 0.5, S.W - 0.5), y = clamp(u.y + g.dy * k, 0.5, S.H - 0.5);
      if (!reefAt(x, y)) { u.x = x; u.y = y; u.moved = 1; }
    }
  }
  if (S.tick % 30 === 7) {
    let any = false;
    for (const k in R.dug) {
      const t = +k, x = t % S.W, y = (t / S.W) | 0;
      if (S.time < R.dug[k] || S.bAt[t] || S.bots.some((u) => !u.dead && !u.inside && Math.abs(u.x - x - 0.5) < 0.95 && Math.abs(u.y - y - 0.5) < 0.95)) continue; // (not onto anyone)
      delete R.dug[k]; S.terrain[t] = T_ROCK; any = true;
      markDirty(x, y);
    }
    if (any) { R.n++; terrainChanged(); }
  }
}
/** A word about the tide to every player. */
function reefSay(s) { for (const P of S.players) if (!P.absent && !P.out) postMsg(P.id, s, undefined, undefined, 'info'); }

/* ------------------------------------------------------------------ breaking coral */

/** An explosion at (x, y) of reach r: the nearest tile of coral takes a torpedo's worth. */
function reefBlast(x, y, r) {
  const i = Math.floor(x), j = Math.floor(y);
  let best = -1, bd = sq(REEF.near + Math.min(r || 0, 0.5));
  for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) {
    if (!inMap(a, b) || !reefWallAt(tIdx(a, b))) continue;
    const d = dist2(a + 0.5, b + 0.5, x, y);
    if (d < bd) { bd = d; best = tIdx(a, b); }
  }
  if (best >= 0) reefHurt(best, 1);
}
/** Coral tile t takes `n` torpedoes' worth, and breaks at REEF.need. */
function reefHurt(t, n) {
  const R = S.reef, h = (R.hurt[t] || 0) + n;
  if (h < REEF.need - 1e-6) { R.hurt[t] = h; return; }
  delete R.hurt[t]; R.n++;
  R.dug[t] = S.time + REEF.grow;
  S.terrain[t] = T_GROUND;
  terrainChanged();
  const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
  markDirty(t % S.W, (t / S.W) | 0);
  addFx('reefbreak', x, y, { life: 1.1, seed: t % 97 });
  sfx('reefbreak', x, y);
}
/** The coral to break for a way through at tile t, the tiles nearest (x, y) first: the shorter of the two straight lines across it. */
function reefLine(t, x, y) {
  let best = null;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const L = [t]; let ends = 0;
    for (const s of [-1, 1]) { let i = (t % S.W) + dx * s, j = ((t / S.W) | 0) + dy * s; for (; inMap(i, j) && reefWallAt(tIdx(i, j)); i += dx * s, j += dy * s) L.push(tIdx(i, j)); if (inMap(i, j)) ends++; }
    if (!best || ends > best.ends || (ends === best.ends && L.length < best.L.length)) best = { L, ends };
  }
  const d = (q) => dist2((q % S.W) + 0.5, ((q / S.W) | 0) + 0.5, x, y), L = best.L.sort((a, b) => a - b);
  return d(L[0]) <= d(L[L.length - 1]) ? L : L.reverse(); // (from its near end to its far one)
}
/** Break the Reef: player p's Pikes and Torches among `ids` open a way through the coral at tile (i, j). { n, why } */
function reefShot(p, ids, i, j) {
  if (!S.reef || !inMap(i, j) || !reefWallAt(tIdx(i, j))) return { n: 0, why: 'There is no coral there.' };
  const t = tIdx(i, j);
  let n = 0;
  for (const id of new Set(ids)) { const e = getE(id); if (e && !e.dead && e.owner === p && e.type === 'pike') { e.task = { type: 'reef', line: reefLine(t, e.x, e.y) }; e.quiet = 0; n++; } }
  for (const u of orderable(p, ids).filter((v) => BOTS[v.type].flame)) {
    const at = u.inside ? getE(u.inside) : null, x = at ? at.x + 0.5 : u.x, y = at ? at.y + 0.5 : u.y;
    readyForOrder(u);
    u.task = { type: 'tideburn', reef: 1, line: reefLine(t, x, y) };
    n++;
  }
  return { n, why: n ? '' : 'Only Pikes and Torches can break coral.' };
}
/** Pike u on its order T to break coral (pikeTick): where it goes. False when the way is open. */
function reefPike(u, T) {
  while (T.line.length && !reefWallAt(T.line[0])) { T.line.shift(); T.at = -1; }
  if (!T.line.length) return false;
  const t = T.line[0], x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
  if (T.at !== t) { // (out from the coral on the side it works from, in open water with nothing between)
    T.at = t;
    let bx = u.x, by = u.y, bs = Infinity;
    for (let k = 0; k < 24; k++) for (const r of [REEF.off, REEF.off + 1.2, REEF.off - 1]) {
      const a = (k * Math.PI) / 12, sx = x + dcos(a) * r, sy = y + dsin(a) * r, ex = x + dcos(a) * 0.8, ey = y + dsin(a) * 0.8;
      if (sx < 1 || sy < 1 || sx > S.W - 1 || sy > S.H - 1 || reefAt(sx, sy) || !reefFree(sx, sy, ex, ey)) continue;
      const s = dist(sx, sy, u.x, u.y) + Math.abs(r - REEF.off) * 0.5 + seaGuns(u.owner, sx, sy) * 6;
      if (s < bs) { bs = s; bx = sx; by = sy; }
    }
    T.x = bx; T.y = by;
  }
  const F = u.sf, o = ((u.id % 3) - 1) * 0.5, dx = T.x - x, dy = T.y - y, d = Math.max(0.1, dhypot(dx, dy)), gx = T.x - (dy / d) * o, gy = T.y + (dx / d) * o, ok = !reefAt(gx, gy), hx = ok ? gx : T.x, hy = ok ? gy : T.y;
  if (dist2(u.x, u.y, hx, hy) > 0.36) { F.tx = hx; F.ty = hy; if (F.ph === 'hold') F.ph = 'go'; }
  F.land = false; F.pad = 0;
  if (F.ph === 'down') F.ph = 'up';
  return true;
}
/** ...and it fires, once it is there. */
function reefPikeFire(u, T, dt) {
  const t = T.line[0], x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
  if (u.sf.ph !== 'hold' || dist2(u.x, u.y, x, y) > REEF.reach * REEF.reach) return;
  const off = wrapAngle(datan2(y - u.y, x - u.x) - (u.face || 0));
  u.face = wrapAngle((u.face || 0) + clamp(off, -SPACE.turn * dt, SPACE.turn * dt));
  if (u.cd > 0 || Math.abs(off) > 0.3) return;
  u.cd = SUB.pike.reload; u.torp--;
  const x0 = u.x + dcos(u.face) * 0.7, y0 = u.y + dsin(u.face) * 0.7;
  seaState().tp.push({ k: 5, o: u.owner, from: u.id, tgt: t, t: 0, dur: Math.max(0.15, dist(x0, y0, x, y) / SUB.pike.run), x0, y0, x1: x, y1: y });
  sfx('torpfire', x0, y0);
}
/** A torpedo fired at coral on purpose gets there (torpHit). */
function reefTorp(m) {
  addFx('torphit', m.x1, m.y1, { life: 0.9, seed: (m.x1 * 7.1 + m.y1 * 3.3) % 1 }); sfx('torphit', m.x1, m.y1);
  if (reefWallAt(m.tgt)) reefHurt(m.tgt, 1); else reefBlast(m.x1, m.y1, 0);
}
/** A Torch breaking coral (doTideBurn, task.reef): up to the next tile of its line, through it, and on till the way is open. Out of fire, it refills and comes back. */
function reefCutWork(u, t, dt) {
  while (t.line.length && !reefWallAt(t.line[0])) { t.line.shift(); t.on = 0; u.path = null; }
  if (!t.line.length) { u.task = null; u.path = null; tideBurnDone(u); return; }
  const w = t.line[0], x = (w % S.W) + 0.5, y = ((w / S.W) | 0) + 0.5, R2 = TORCH.scorchReach * TORCH.scorchReach;
  if (!((u.gel ?? botTank(u.type, u.owner).cap) > 0.05)) { u.resume = t; u.task = null; t.on = 0; const f = fuelPoint(u); if (f) u.task = { type: 'refill', bld: f.id }; else u.resume = null; return; }
  if (!t.on || dist2(u.x, u.y, x, y) > R2) {
    t.on = 0;
    if (dist2(u.x, u.y, x, y) > R2) {
      const to = iceBeside(w, u);
      if (to < 0 || travel(u, to % S.W, (to / S.W) | 0, dt) === null) { u.task = null; u.path = null; tideBurnDone(u); }
      return;
    }
    t.on = 1; u.path = null; u.vel = 0; u.cd = 0;
  }
  u.path = null; u.vel = 0;
  u.gel = Math.max(0, (u.gel ?? botTank(u.type, u.owner).cap) - dt);
  if (u.cd <= 0) {
    u.cd = TORCH.tick;
    const d = dist(u.x, u.y, x, y), ang = d > 0.05 ? datan2(y - u.y, x - u.x) : u.face || 0, ca = dcos(ang), sa = dsin(ang);
    u.face = ang; u.flameT = S.time;
    addFx('flame', u.x + ca * 0.42, u.y + sa * 0.42, { a: ang, len: Math.max(0.5, d + 0.2), life: 0.34, seed: S.tick + u.id * 7, owner: u.owner });
    if (S.time - (u.flSnd || 0) > 0.55) { u.flSnd = S.time; sfx('flame', u.x, u.y); }
  }
  reefHurt(w, REEF.torch * dt);
}

/* ------------------------------------------------------------------ words, the check of a multiplayer game, and of a save */

/** Why nothing is built or laid on tile t for the coral's sake ('' if it can be): seaKeepWhy asks. */
function reefKeepWhy(t) {
  if (reefWallAt(t)) return 'A coral reef: break it with torpedoes or Torches.';
  const g = S.reef.dug[t];
  return g === undefined ? '' : `Broken coral: it grows back in ${Math.max(1, Math.ceil((g - S.time) / 60))} min. Nothing can be built here.`;
}
/** Why building `type` is not on this map though it is on other ocean maps ('' if it is): seaOff asks. */
function reefNo(type) {
  const d = BDEFS[type];
  return type === 'viaduct' ? 'No Viaducts here: there is no trench to cross.' : d.thermal || type === 'thermal' ? 'No hot vents on this map.' : '';
}
// The ocean maps' words that are about The Gray Sound's trenches, bridges, caves, kelp and squid, as they are here.
const REEF_WORDS = [
  ['No road crosses a trench, or the rock around a sea cave: take it over a natural bridge, or build a Viaduct.', 'No road goes through a reef: use a gap, or break the coral with torpedoes or Torches.'],
  ['No way to build a road there from your network: a trench or a rival\'s land is in the way. A natural bridge or a Viaduct crosses a trench.', 'No way to build a road there from your network: a reef or a rival\'s land is in the way.'],
  ['. No road crosses a trench on its own: take it over a natural bridge, or build a <b>Viaduct</b>.', '. No road goes through a reef: use a gap.'],
  ['Nothing to bridge on The Gray Sound: a Viaduct crosses a trench.', 'Nothing to bridge on The Sunlit Reef.'], ['No pipe crosses a trench.', 'No pipe goes through a reef.'],
  ['No track crosses a trench on its own: lay it over a Viaduct.', 'No track goes through a reef.'],
  ['Lay a road to it over a natural bridge or a Viaduct, or supply it by sub.', 'Lay a road to it through a gap in the reef, or supply it by sub.'],
  [' It crosses a trench over a Viaduct (never a natural bridge).', ''], [', and over the natural bridges', ''],
  [', Pikes first, and at a giant squid that has one of yours.', ', Pikes first. At low tide it can\'t shoot through a reef.'], ['open floor or a trench and they hold there', 'open floor and they hold there'],
  ['a trench or rock', 'a reef'], ['over trenches, Walls and rock', 'over Walls, and over the reefs at high tide'], ['over the trenches', 'over the reefs at high tide'], ['Roads, railway, pipes and Viaducts', 'Roads, railway and pipes'],
  ['needs air: build it under a dome or in a sea cave', 'needs air: build it under a dome'], ['part of it would be under a dome or in its wall, in a sea cave, or on a bridge, a vent or hiding kelp', 'part of it would be under a dome or in its wall, or on coral or seagrass'],
  ['the floor of the Gray Sound', 'the floor of the Sunlit Reef'], ['The Gray Sound', 'The Sunlit Reef'],
  ['in the hiding kelp', 'in the seagrass'], ['hidden in the kelp', 'hidden in the seagrass'], ['in hiding kelp', 'in seagrass'], ['to hiding kelp', 'to seagrass'], ['Hiding kelp', 'Seagrass'], ['hiding kelp', 'seagrass'],
];
function reefWords(s) { if (typeof s === 'string') for (const [a, b] of REEF_WORDS) if (s.includes(a)) s = s.split(a).join(b); return s; }

/** The reefs, for hashState (seaHash). */
function reefHash(int, num) {
  const R = S.reef;
  int(-109); num(R.off);
  for (const k in R.dug) { int(+k); num(R.dug[k]); }
  for (const k in R.hurt) { int(+k); num(R.hurt[k]); }
  for (const u of S.bots) if (!u.dead && u.task && u.task.line && (u.task.type === 'reef' || u.task.reef)) { int(u.id); int(u.task.line.length); int(u.task.line[0] ?? -1); }
}
/** A save's reefs (oceanCheckSave). */
function reefCheckSave(o, bad) {
  const O = o.ocean.reef, R = o.reef, N = o.W * o.H, on = !!(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).reef;
  if (!on) { if (O != null || R != null) bad(); return; }
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z, num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z;
  const tiles = (l) => Array.isArray(l) && l.length <= N && l.every((t) => int(t, 0, N - 1)), map = (m, z) => m && typeof m === 'object' && !Array.isArray(m) && Object.entries(m).every(([t, v]) => /^\d+$/.test(t) && +t < N && num(v, 0, z));
  if (!O || O.v !== REEF.ver || !tiles(O.wall) || !Array.isArray(O.gaps) || O.gaps.length > 16 || !O.gaps.every((g) => g && num(g.x, 0, o.W) && num(g.y, 0, o.H) && num(g.r, 0, 20) && num(g.dx, -1, 1) && num(g.dy, -1, 1))) bad();
  if (!R || typeof R !== 'object' || R.v !== REEF.ver || !num(R.off, -1e6, 1e6) || !['low', 'rise', 'high', 'fall'].includes(R.ph) || !(R.wn === 0 || R.wn === 1) || !int(R.n, 0, 1e9) || !map(R.dug, 1e9) || !map(R.hurt, 99)) bad();
  for (const u of o.bots || []) {
    for (const T of u ? [u.task, u.resume] : []) if (T && (T.type === 'reef' || (T.type === 'tideburn' && T.reef)) && !tiles(T.line)) bad();
    if (u && u.rw && !(num(u.rw.tx, -9, 1e4) && num(u.rw.ty, -9, 1e4) && Array.isArray(u.rw.p) && u.rw.p.length <= N && u.rw.p.every((q) => Array.isArray(q) && num(q[0], 0, 1e4) && num(q[1], 0, 1e4)))) bad();
  }
}

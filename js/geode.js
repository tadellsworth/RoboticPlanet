'use strict';
/*
 * The Geode (SHAPE_PRESETS geode; IDEAS.md): the inside of a hollow crystal, for two. Daylight comes in through cracks in
 * its roof and big crystals pass it on. This file holds the map (geodeMap, called by generateMap) and what is its own, part
 * of the simulation (S.geode). Every hook in the shared files asks S.geode first, so no other map runs any of it. How it
 * looks: js/geode-ui.js.
 *
 * - Crystals (gems: [x, y, the way it points at the start, kind]): 'src' under a crack in the roof (light starts there),
 *   'wall' in the rock (it passes light on and never turns), 'turn' (robots turn it, shots and blasts break it), 'heart' (the
 *   one in the middle: slow to turn, never breaks). a: the way each points now, in eighths of a turn: 0 right, 2 down,
 *   4 left, 6 up; -1 at the roof (only the Heart).
 * - Light (gemLight): what reaches a crystal leaves it the way it points. Only rock, crystals and heaps stop it. A tile in
 *   the light of one crack is lit: buildings there work GEODE.speed times as fast and batteries charge. Where the light of
 *   two cracks meets, everything burns.
 * - Heaps (burst) block robots and light till they blow up. They and the crystals set each other off.
 *
 * One half of the map is the other turned half a turn.
 */
const GEODE = {
  ver: 1, seed: 0x6e0de,
  base: [17, 61], half: [21.5, 33.4], // on a map of 48 by 72 (a bigger one is stretched): a Command Base; the hollow's half width and height
  ridges: [[[2, 52], [8.8, 52.6]], [[13.2, 52.6], [19.4, 51.8]], [[28.6, 52.2], [34.4, 52.9]], [[7.4, 40.4], [8.6, 40.7]], [[12.4, 41.3], [14.2, 41.5]], [[19, 44.2], [19.6, 46.6]], [[29.4, 44.4], [28.6, 46.6]], [[33.8, 41.3], [35.5, 41.0]], [[39.6, 40.4], [41.0, 40.0]]], // walls of crystal
  gems: [[24.5, 55.5, 0, 'turn'], [37.5, 49.5, 4, 'turn'], [10.5, 49.5, 6, 'turn'], [43.5, 55.5, 5, 'wall'], [5.5, 55.5, 0, 'src'], [3.5, 35.5, 0, 'src']],
  burst: [[11, 52.6], [10.5, 41], [16.6, 41.9], [32.2, 41.6], [27, 52], [20.8, 47.8]],
  fields: [['ore', 24, 61.5, 6], ['soil', 30.5, 60.6, 8], ['crystal', 9.8, 59.6, 7], ['stalk', 19, 66, 8], ['stone', 35, 58.5, 5], ['crystal', 33, 64.5, 7], ['oil', 39.6, 59, 3],
    ['ore', 29.6, 39.6, 8], ['crystal', 7, 45, 8], ['crystal', 40.6, 45.4, 8], ['stone', 32.4, 46.6, 5], ['stalk', 15.5, 46.2, 6], ['crystal', 24, 43.6, 4], ['soil', 34.4, 37.8, 5], ['oil', 6.6, 38.6, 3]],
  rich: { ore: 0.6, crystal: 1.8, other: 1.2 }, // the deposits, times the usual
  foot: { turn: 1.05, wall: 1.05, src: 1.05, heart: 2.3, heap: 0.95 }, wall: 0.95, // tiles: how far from its middle each is rock
  // The rules. A beam reaches `wide` tiles to each side, the Heart's `broad`. In one: work goes `speed` times as fast, batteries gain `charge` a second.
  // In two: `burn` damage a second, and `dear` times as far to go for a robot planning its way.
  wide: 1.05, broad: 1.8, speed: 1.5, charge: 8, burn: 3, dear: 12,
  turn: 8, heart: 40, // seconds a robot takes to turn a crystal, and the Heart
  // Blowing up: what a heap and a crystal take, what a blast does within `reach` tiles, how soon it sets off the next, how
  // long a crystal takes to grow back, and the Crystal each leaves. Robots shoot from `far` tiles, out of the blast.
  heaphp: 40, gemhp: 150, hurt: 30, reach: 3, fuse: 0.35, grow: 240, crystal: 20, far: [3.4, 4.6], blast: 34,
};
/** The eight ways a crystal points: a step of one tile. (Written out, so every device has the same numbers.) */
const GEM_WAY = [[1, 0], [0.7071067811865476, 0.7071067811865476], [0, 1], [-0.7071067811865476, 0.7071067811865476], [-1, 0], [-0.7071067811865476, -0.7071067811865476], [0, -1], [0.7071067811865476, -0.7071067811865476]];

/* ------------------------------------------------------------------ the map */

/** The Geode: what generateMap returns. */
function geodeMap(seed, W, H, cfg) {
  const O = GEODE, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], kx = W / 48, ky = H / 72, more = Math.sqrt(kx * ky);
  const terrain = new Uint8Array(N).fill(T_ROCK), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const mir = (t) => N - 1 - t, rng = makeRng((seed ^ O.seed) >>> 0), both = (t, fn) => { fn(t); fn(mir(t)); }, gap = (x, y, u, v) => Math.sqrt(dist2(x, y, u, v));
  const mid = (v, k) => Math.floor(v * k) + 0.5, two = (v) => Math.round(v * 100) / 100; // (the crystals stand on the middle of a tile, whatever the size: the light runs along the rows)

  // 1) The hollow, its crystal walls, and what stands in it.
  const ridges = O.ridges.map((r) => r.map(([x, y]) => [two(x * kx), two(y * ky)])).flatMap((r) => [r, r.map(([x, y]) => [two(W - x), two(H - y)])]);
  const burst = O.burst.map(([x, y]) => [two(x * kx), two(y * ky)]); burst.push(...burst.map(([x, y]) => [two(W - x), two(H - y)]));
  const gems = O.gems.map(([x, y, a, k]) => [mid(x, kx), mid(y, ky), a, k]); gems.push(...gems.map(([x, y, a, k]) => [W - x, H - y, (a + 4) % 8, k]), [W / 2, H / 2, -1, 'heart']);
  for (let t = 0; t < N / 2; t++) {
    const x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5;
    if (gemEdge(seed, W, H, x, y) > 0 && !ridges.some((r) => gemSeg(x, y, r[0][0], r[0][1], r[1][0], r[1][1]) < O.wall)) both(t, (q) => { terrain[q] = T_GROUND; });
  }
  const stands = gemFeet(gems, burst, W, H), bx = Math.round(gems[0][0] - O.gems[0][0] + O.base[0]), by = Math.round(gems[0][1] - O.gems[0][1] + O.base[1]); // (as far from its first beam on any size)
  for (let t = 0; t < N; t++) if (stands[t]) terrain[t] = T_ROCK;
  // (Pockets no robot could ever walk to, even with the heaps gone, are rock.)
  const seen = new Uint8Array(N), q = [by * W + bx];
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) for (const d of [1, -1, W, -W]) { const t = q[h] + d; if (!seen[t] && (terrain[t] === T_GROUND || stands[t] > 100)) { seen[t] = 1; q.push(t); } }
  for (let t = 0; t < N; t++) if (terrain[t] === T_GROUND && !seen[t]) terrain[t] = T_ROCK;

  // 2) The deposits, each with its twin.
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  for (const [kind, u, v, n] of O.fields) {
    const x = u * kx, y = v * ky, near = [];
    for (let j = Math.floor(y - 5); j <= y + 5; j++) for (let i = Math.floor(x - 5); i <= x + 5; i++) {
      const t = j * W + i;
      if (i > 1 && j > 1 && i < W - 2 && j < H - 2 && terrain[t] === T_GROUND && !res[t] && !fert[t]) near.push([gap(i + 0.5, j + 0.5, x, y) + rng() * 0.9, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of near.slice(0, Math.round(n * more))) both(t, (q) => {
      if (kind === 'soil') { fert[q] = 1; return; }
      res[q] = TYPE[kind];
      amt[q] = clamp(Math.round(RES[res[q]].amount * RPR.amount * (O.rich[kind] || O.rich.other)), 1, 255);
    });
  }
  return { terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }], spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null, geode: { gems, burst, ridges } };
}
/** How far inside the hollow (x, y) is: 0 at its edge, 1 in the middle, below 0 in the rock. */
function gemEdge(seed, W, H, x, y) {
  const O = GEODE, s = seed * 7 + 3, p = (v) => { const a = Math.abs(v); return a * a * Math.sqrt(a); };
  const wob = (fbm(x / 5.5, y / 5.5, s, 3) + fbm((W - x) / 5.5, (H - y) / 5.5, s, 3) - 1) * 0.17;
  return 1 + wob - p((x - W / 2) / (O.half[0] * W / 48)) - p((y - H / 2) / (O.half[1] * H / 72));
}
/** How far (x, y) is from the line from (ax, ay) to (bx, by). */
function gemSeg(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, k = l > 0 ? clamp(((x - ax) * dx + (y - ay) * dy) / l, 0, 1) : 0;
  return Math.sqrt(dist2(x, y, ax + dx * k, ay + dy * k));
}
/** What stands on each tile: 0 nothing, 1 and up crystal k (+ 1), 101 and up heap h (+ 101). Whether or not it stands now. */
function gemFeet(gems, burst, W, H) {
  const out = new Uint8Array(W * H);
  const put = (x, y, r, v) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (i >= 0 && j >= 0 && i < W && j < H && dist2(i + 0.5, j + 0.5, x, y) < r * r) out[j * W + i] = v; };
  burst.forEach(([x, y], h) => put(x, y, GEODE.foot.heap, 101 + h));
  gems.forEach(([x, y, , kind], k) => put(x, y, GEODE.foot[kind], k + 1));
  return out;
}

/** A new game on it (layGame): S.geode, from what geodeMap made. */
function geodeStart(m) {
  const n = m.gems.length, h = m.burst.length, all = (l, v) => new Array(l).fill(v);
  S.geode = {
    v: GEODE.ver, gems: m.gems, burst: m.burst, ridges: m.ridges, n: 0,
    a: m.gems.map((g) => g[2]), hp: all(n, GEODE.gemhp), gone: all(n, 0), // (gone: when it blew up, 0 while it stands)
    hhp: all(h, GEODE.heaphp), open: all(h, 0), // (the heaps; open: blown up)
    due: [], // what is about to blow up: [what, when, whose doing]
    blown: 0,
  };
}

/* ------------------------------------------------------------------ where the light goes */

const _gem = { of: null, n: -1, rv: -1, foot: null, beams: null, on: null, num: null };
/** Worked out from S.geode, again whenever a crystal, a heap or the ground changes: what stands on each tile (foot: gemFeet), the beams, which cracks' light is on each tile (on: a bit each), and from how many (num). */
function gem() {
  const G = S.geode, D = _gem, rv = S.railVer | 0;
  if (D.of !== G) { D.of = G; D.n = -1; D.foot = gemFeet(G.gems, G.burst, S.W, S.H); }
  if (D.n === G.n && D.rv === rv) return D;
  D.n = G.n; D.rv = rv; D.beams = gemLight(); D.on = gemSpread(D.beams);
  D.num = D.on.map(gemCount);
  return D;
}
/** How many cracks' light `on` stands for. */
function gemCount(on) { let n = 0; for (let v = on; v; v &= v - 1) n++; return n; }
/** Does crystal k stand? */
function gemStands(k) { return !S.geode.gone[k]; }
/**
 * The beams: [{ x, y, x1, y1, a, on, from, to }], one for each crystal that light reaches and that points somewhere; `on`
 * the cracks it comes from, a bit each; `to` the crystal it ends at, or -1. With k and a given: as it would be with crystal
 * k pointing the way a.
 */
function gemLight(k = -1, a = 0) {
  const G = S.geode, W = S.W, foot = (_gem.of === G ? _gem : gem()).foot, n = G.gems.length, way = (i) => (i === k ? a : G.a[i]), mask = new Array(n).fill(0), to = new Array(n).fill(-1), end = new Array(n).fill(null);
  let bit = 1;
  G.gems.forEach(([x, y, , kind], i) => {
    if (kind === 'src') { mask[i] = bit; bit <<= 1; }
    if (G.gone[i] || way(i) < 0) return;
    const [c, s] = GEM_WAY[way(i)];
    let d = kind === 'heart' ? 2.6 : 1.3;
    for (; d < 200; d += 0.1) {
      const X = Math.floor(x + c * d - s * 0.001), Y = Math.floor(y + s * d + c * 0.001); // (a hair to one side: a line between two rows of tiles takes the same side seen from either base)
      if (!inMap(X, Y)) break;
      const t = Y * W + X, f = foot[t];
      if (f === i + 1) continue;
      if (f > 100 ? G.open[f - 101] : f && G.gone[f - 1]) continue; // (blown up)
      if (f && f < 101) { to[i] = f - 1; break; }
      if (S.terrain[t] === T_ROCK) break;
    }
    end[i] = [x + c * d, y + s * d];
  });
  for (let go = true; go;) {
    go = false;
    for (let i = 0; i < n; i++) {
      const j = to[i];
      if (!mask[i] || j < 0 || G.gems[j][3] === 'src' || (mask[j] | mask[i]) === mask[j]) continue;
      mask[j] |= mask[i]; go = true;
    }
  }
  const out = [];
  G.gems.forEach(([x, y], i) => {
    if (!mask[i] || !end[i]) return;
    const j = to[i], at = j >= 0 && G.gems[j][3] !== 'heart' ? G.gems[j] : end[i];
    out.push({ x, y, x1: at[0], y1: at[1], a: way(i), on: mask[i], from: i, to: j });
  });
  return out;
}
/** Which cracks' light is on each tile, from those beams. */
function gemSpread(beams) {
  const W = S.W, H = S.H, out = new Uint8Array(W * H);
  for (const b of beams) {
    const R = S.geode.gems[b.from][3] === 'heart' ? GEODE.broad : GEODE.wide, r2 = R * R;
    const x0 = Math.max(0, Math.floor(Math.min(b.x, b.x1) - R)), x1 = Math.min(W - 1, Math.floor(Math.max(b.x, b.x1) + R)), y0 = Math.max(0, Math.floor(Math.min(b.y, b.y1) - R)), y1 = Math.min(H - 1, Math.floor(Math.max(b.y, b.y1) + R));
    const dx = b.x1 - b.x, dy = b.y1 - b.y, l = dx * dx + dy * dy;
    if (l < 0.01) continue;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const k = clamp(((i + 0.5 - b.x) * dx + (j + 0.5 - b.y) * dy) / l, 0, 1);
      if (dist2(i + 0.5, j + 0.5, b.x + dx * k, b.y + dy * k) <= r2) out[j * W + i] |= b.on;
    }
  }
  return out;
}
/** How many cracks' light is on tile t: 0 none, 1 it helps, 2 or more it burns. */
function gemAt(t) { return gem().num[t]; }
/** The same for building b: the most on any of its tiles. */
function gemOn(b) {
  const num = gem().num, F = BDEFS[b.type].foot || 1;
  if (F === 1) return num[tIdx(b.x, b.y)];
  let most = 0;
  for (let j = b.y - F; j <= b.y + F; j++) for (let i = b.x - F; i <= b.x + F; i++) if (inMap(i, j) && S.bAt[tIdx(i, j)] === b.id) most = Math.max(most, num[tIdx(i, j)]);
  return most;
}
/** How many times as fast building b works for the light on it. */
function gemSpeed(b) { return gemOn(b) === 1 ? GEODE.speed : 1; }
/** How many times as fast what grows on tile t grows. */
function gemGrows(t) { return gemAt(t) === 1 ? GEODE.speed : 1; }
/** How many times as dear crossing tile t is (tileCost): 0 if it isn't. */
function gemCost(t) { return gemAt(t) > 1 ? GEODE.dear : 0; }

/* ------------------------------------------------------------------ what the light does */

/** Can the light touch robot u? */
function gemBare(u) { return !(u.dead || u.inside || u.under || u.dropping || u.ferryWait); }
/** A few times a second (dt: since the last): batteries charge in one light, and everything burns in two. */
function gemLightTick(dt) {
  const D = gem(), lost = new Map(), hit = new Map(), note = (m, p, x, y, what) => { if (p >= 0 && !m.has(p)) m.set(p, [x, y, what]); };
  for (const u of S.bots.slice()) {
    if (!gemBare(u)) continue;
    const n = D.num[tIdx(Math.floor(u.x), Math.floor(u.y))];
    if (n === 1) { if (u.bat !== undefined && u.bat < 100 && !BOTS[u.type].truck && !BOTS[u.type].rail) u.bat = Math.min(100, u.bat + GEODE.charge * dt); }
    else if (n > 1) { note(hit, u.owner, u.x, u.y); damageBot(u, GEODE.burn * dt, undefined, undefined, true); }
  }
  for (const b of S.buildings.slice()) {
    if (b.dead || b.owner < 0 || b.type === 'lander' || gemOn(b) < 2) continue;
    b.armor -= GEODE.burn * dt; b.lastHit = S.time;
    note(hit, b.owner, b.x, b.y);
    if (b.armor > 0) continue;
    if (b.built && BDEFS[b.type].mil) { b.armor = 1; continue; } // (as in a fuel blast: a fort holds out at 1)
    note(lost, b.owner, b.x, b.y, BDEFS[b.type].name);
    destroyBuilding(b, true);
  }
  for (const [p, [x, y, name]] of lost) postMsg(p, `Two beams of light burned down your ${name}.`, Math.floor(x), Math.floor(y), 'lost');
  for (const [p, [x, y]] of hit) {
    const P = S.players[p];
    if (!P || S.time - (P.gemHotT ?? -99) < 20) continue;
    P.gemHotT = S.time;
    postMsg(p, 'Two beams of light meet here and burn what is yours. Move your robots out, or turn a crystal.', Math.floor(x), Math.floor(y), 'bad');
    if (isMe(p)) sfx('alert');
  }
}

/** Robots standing in burning light step out of it; Workers, Haulers and the like wait beside it if crossing would cost them half their health or more. (An army you gave orders keeps to them.) */
function gemClear() {
  const num = gem().num;
  for (const u of S.bots) {
    if (!gemBare(u) || u.owner < 0 || BOTS[u.type].rail || (u.task && u.task.type === 'flee')) continue;
    const at = tIdx(Math.floor(u.x), Math.floor(u.y)), ai = !!S.players[u.owner].ai, army = isArmy(u);
    if (num[at] > 1) {
      if (u.moved || (army && u.task && !ai)) continue; // (on its way across, or it has its orders)
      const to = gemOut(u);
      if (to < 0) continue;
      const was = army ? u.task : null;
      if (!army) cancelTask(u);
      u.path = null; u.fight = 0;
      u.task = { type: 'flee', gem: 1, from: at, to, until: S.time + 10, ...(was ? { was } : {}) };
      continue;
    }
    if (army || !u.path) continue;
    let takes = 0, first = -1; // (what crossing it would do: a robot is slow off the roads)
    for (let k = u.pi; k < u.path.length && k < u.pi + 9; k++) if (num[u.path[k]] > 1) { takes += GEODE.burn / (BOTS[u.type].speed * (S.road[u.path[k]] ? PAVE[S.pave[u.path[k]] || 1].speed : BOTS[u.type].offSlow || OFFROAD_SLOW)); if (first < 0) first = k - u.pi; }
    if (!takes || first > 1 || takes < u.hp * 0.5) continue;
    cancelTask(u);
    u.path = null;
    u.task = { type: 'flee', gem: 1, from: tIdx(Math.floor(u.x), Math.floor(u.y)), to: at, until: S.time + 10 };
  }
}
/** The nearest tile robot u can walk to out of burning light, or -1. */
function gemOut(u) {
  const num = gem().num, s = tIdx(Math.floor(u.x), Math.floor(u.y)), seen = new Set([s]), q = [s];
  for (let h = 0; h < q.length && h < 400; h++) {
    const a = q[h], i = a % S.W, j = (a / S.W) | 0;
    if (a !== s && !S.bAt[a] && num[a] < 2) return a;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(i + dx, j + dy)) continue;
      const b = tIdx(i + dx, j + dy);
      if (seen.has(b) || !walkable(b) || S.bAt[b] || !canStep(a, b)) continue;
      seen.add(b); q.push(b);
    }
  }
  return -1;
}
/** Robot u on its way out of burning light, or waiting beside it (doFlee): then back to what it was at. */
function gemWalk(u, t, dt) {
  u.busy = 0;
  const at = tIdx(Math.floor(u.x), Math.floor(u.y));
  // (Not back to a flag that burns.)
  const flag = t.was && t.was.type === 'hold' && rallyById(t.was.rally);
  if (flag && S.time >= t.until && inMap(Math.floor(flag.x), Math.floor(flag.y)) && gemAt(tIdx(Math.floor(flag.x), Math.floor(flag.y))) > 1) t.until = S.time + 5;
  if (S.time >= t.until || (gemAt(at) < 2 && at !== t.from && !t.was)) { u.path = null; u.vel = 0; u.task = t.was && (t.was.type !== 'hold' || !t.was.rally || rallyById(t.was.rally)) ? t.was : null; return; }
  if (at === t.to || gemAt(at) < 2) { u.path = null; u.vel = 0; u.moved = 0; return; }
  if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) { u.path = null; u.task = t.was || null; }
}

/* ------------------------------------------------------------------ blowing up */

/** Can `c` (a crystal k, or a heap h + 100) be blown up, and does it stand? */
function gemBreaks(c) {
  const G = S.geode;
  return c >= 100 ? G.open[c - 100] === 0 : !!G.gems[c] && G.gems[c][3] === 'turn' && !G.gone[c];
}
/** Where `c` is: [x, y, how wide it stands]. */
function gemPlace(c) { const G = S.geode, p = c >= 100 ? G.burst[c - 100] : G.gems[c]; return [p[0], p[1], c >= 100 ? GEODE.foot.heap : GEODE.foot[p[3]]]; }
/** Everything that can blow up and stands. */
function gemList() { const G = S.geode, out = []; G.gems.forEach((_, k) => { if (gemBreaks(k)) out.push(k); }); G.burst.forEach((_, h) => { if (gemBreaks(h + 100)) out.push(h + 100); }); return out; }
/** `c` takes `dmg` from player `by` (-1: no one): at 0 it goes up. */
function gemHurt(c, dmg, by) {
  const G = S.geode, l = c >= 100 ? G.hhp : G.hp, k = c >= 100 ? c - 100 : c;
  if (!gemBreaks(c)) return;
  l[k] -= dmg;
  if (l[k] <= 0) gemFuse(c, 0, by);
}
/** `c` blows up in `wait` seconds. */
function gemFuse(c, wait, by) { const G = S.geode; if (gemBreaks(c) && !G.due.some((q) => q[0] === c)) G.due.push([c, S.time + wait, by]); }
/** An explosion of reach r at (x, y), player `by`'s: it wears what stands beside it (scarBlast). */
function gemBlast(x, y, r, by) { for (const c of gemList()) { const [u, v, w] = gemPlace(c); if (dist2(u, v, x, y) <= sq(r + w)) gemHurt(c, Math.max(3, r * GEODE.blast), by ?? -1); } }
/** The tiles `c` stands on. */
function gemTiles(c) {
  const f = gem().foot, v = c + 1, [x, y] = gemPlace(c), out = [];
  for (let j = Math.floor(y) - 3; j <= y + 3; j++) for (let i = Math.floor(x) - 3; i <= x + 3; i++) if (inMap(i, j) && f[tIdx(i, j)] === v) out.push(tIdx(i, j));
  return out;
}
/** `c` blows up: it is gone, what is near is hurt, and the next heaps and crystals go. */
function gemBlow(c, by) {
  const G = S.geode, [x, y] = gemPlace(c), tiles = gemTiles(c), R = GEODE.reach, lost = S.players.map(() => ({ bots: 0, blds: [] }));
  if (c >= 100) { G.open[c - 100] = 1; G.hhp[c - 100] = 0; } else { G.gone[c] = Math.max(S.time, 0.01); G.hp[c] = GEODE.gemhp; }
  G.blown++;
  for (const t of tiles) S.terrain[t] = T_GROUND;
  gemChanged(tiles);
  addFx('gemblow', x, y, { life: 1.4, c, seed: (S.tick + c * 7) % 997 });
  sfx('gemblow', x, y);
  scarBlast(x, y, 1.1, { ice: false });
  for (const u of S.bots.slice()) {
    if (!gemBare(u) || dist2(u.x, u.y, x, y) > R * R) continue;
    damageBot(u, GEODE.hurt, undefined, undefined, true);
    if (u.dead && lost[u.owner]) lost[u.owner].bots++;
  }
  for (const b of S.buildings.slice()) {
    if (b.dead || b.owner < 0 || b.type === 'lander') continue;
    const m = bCentre(b);
    if (dist2(m.x, m.y, x, y) > R * R) continue;
    b.armor -= GEODE.hurt; b.lastHit = S.time;
    if (b.armor > 0) continue;
    if (b.built && BDEFS[b.type].mil) { b.armor = 1; continue; }
    lost[b.owner].blds.push(BDEFS[b.type].name);
    destroyBuilding(b, true);
  }
  addLoot(Math.floor(x), Math.floor(y), { crystal: GEODE.crystal });
  for (const d of gemList()) { const [u, v, w] = gemPlace(d); if (dist2(u, v, x, y) <= sq(R + w)) gemFuse(d, GEODE.fuse, by); }
  let took = 0;
  for (let p = 0; p < lost.length; p++) {
    const o = lost[p], what = [...(o.bots ? [`${o.bots} robot${o.bots === 1 ? '' : 's'}`] : []), ...o.blds.map((n) => `your ${n}`)];
    if (what.length) postMsg(p, `Exploding crystal destroyed ${what.join(', ')}.`, Math.floor(x), Math.floor(y), 'lost');
    if (by >= 0 && foes(by, p)) took += o.bots + o.blds.length;
  }
  if (by >= 0 && S.players[by]) { const s = S.players[by].stats; s.gemBlown = (s.gemBlown || 0) + 1; if (took) postMsg(by, `The crystal you blew up destroyed ${took} of theirs.`, Math.floor(x), Math.floor(y), 'good'); }
}
/** Crystal k has grown back, pointing the way it did. */
function gemGrow(k) {
  const G = S.geode, tiles = gemTiles(k), wall = new Set(tiles);
  G.gone[k] = 0; G.hp[k] = GEODE.gemhp;
  for (const t of tiles) S.terrain[t] = T_ROCK;
  if (S.loot) S.loot = S.loot.filter((l) => !wall.has(tIdx(l.x, l.y))); // (it grew over what was left there)
  gemChanged(tiles, wall);
  addFx('gemgrow', G.gems[k][0], G.gems[k][1], { life: 1.2, k });
  sfx('gemgrow', G.gems[k][0], G.gems[k][1]);
}
/** Ground changed on `tiles` (`wall`: those that are rock now): the light, the ways and the map are worked out again, and no robot is left inside a crystal. */
function gemChanged(tiles, wall) {
  S.geode.n++;
  for (const t of tiles) { if (S.decor) S.decor[t] = 0; markDirty(t % S.W, (t / S.W) | 0); }
  terrainChanged();
  if (!wall) return;
  for (const u of S.bots) {
    if (u.dead || u.inside || u.dropping || u.under) continue;
    const at = tIdx(Math.floor(u.x), Math.floor(u.y));
    if (wall.has(at)) { const to = nearestTile(at, (v) => walkable(v) && !S.bAt[v]); if (to >= 0) moveOff(u, to, 0); else dropPath(u); } else if (u.path && u.path.slice(u.pi).some((v) => wall.has(v))) dropPath(u);
  }
}
/** Why nothing is built or laid on tile t, for a crystal's sake ('' if it can be). */
function gemKeepWhy(t) {
  const f = gem().foot[t], G = S.geode;
  if (!f || (f > 100 && G.open[f - 101])) return '';
  return f > 100 ? 'A heap of crystal is in the way: blow it up first.' : G.gone[f - 1] ? 'A crystal is growing back here.' : 'A big crystal stands here.';
}
/** Why no building goes on tile t ('' if one can): that, or two beams meet there. */
function gemPlaceWhy(t) { return gemKeepWhy(t) || (gemAt(t) > 1 ? 'Two beams of light meet here: anything you build would burn.' : ''); }

/* ------------------------------------------------------------------ orders */

/** Can robot u turn a crystal? */
function gemHands(u) { return u.type === 'worker' || u.type === 'warbot'; }
/** Can robot u shoot at a crystal from out of the blast? */
function gemGun(u) { const B = BOTS[u.type]; return isArmy(u) && botArmed(u) && !(B.shield || B.flame || B.air || B.sea || B.rail || B.magpod); }
/** Why crystal k can't be turned the way a ('' if it can). */
function gemTurnWhy(k, a) {
  const G = S.geode, g = G.gems[k];
  if (!g) return 'There is no big crystal there.';
  if (g[3] === 'src' || g[3] === 'wall') return 'That crystal is set in the rock: it can\'t be turned.';
  if (G.gone[k]) return 'That crystal is growing back.';
  if (!Number.isInteger(a) || a > 7 || a < (g[3] === 'heart' ? -1 : 0)) return 'A crystal points one of eight ways.';
  return a === G.a[k] ? 'It points that way now.' : '';
}
/** The colony whose Command Base is nearest crystal k, or -1. */
function gemHome(k) {
  const g = S.geode.gems[k]; let best = -1, bd = Infinity;
  for (const P of S.players) { const L = getE(P.lander), d = L && !L.dead ? dist2(L.x + 0.5, L.y + 0.5, g[0], g[1]) : Infinity; if (d < bd - 0.5) { bd = d; best = P.id; } else if (d < bd + 0.5) best = -1; }
  return best;
}
/** Where robot u is, or comes out: [x, y]. */
function gemFrom(u) { const at = u.inside ? getE(u.inside) : null; return at ? [at.x + 0.5, at.y + 0.5] : [u.x, u.y]; }
/** The order Turn Crystal: one of player p's Workers or Warbots among `ids` (the nearest) turns crystal k to point the way `a`; with no ids, the nearest free Worker. { n, why } */
function gemTurnOrder(p, ids, k, a) {
  let why = gemTurnWhy(k, a);
  if (why) return { n: 0, why };
  const pick = ids.length > 0, us = pick ? ids.map(getE).filter((u) => u && !u.dead && u.owner === p && BOTS[u.type] && gemHands(u)) : S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'worker' && (!u.task || u.task.type === 'home') && !mustRecharge(u));
  if (!us.length) return { n: 0, why: pick ? 'Only Workers and Warbots can turn a crystal.' : 'No Worker is free now.' };
  let best = null, bd = Infinity, to = -1;
  for (const u of us) {
    const [x, y] = gemFrom(u), d = dist2(x, y, S.geode.gems[k][0], S.geode.gems[k][1]);
    if (d >= bd) continue;
    const t = gemStand(k, x, y);
    if (t >= 0) { bd = d; best = u; to = t; }
  }
  if (!best) { why = 'There is no way to that crystal.'; return { n: 0, why }; }
  if (best.task && best.task.type === 'tideburn' && best.task.gem === 'turn' && best.task.k === k) { best.task.a = a; best.task.prog = 0; return { n: 1, why: '' }; } // (at it already: it starts again)
  if (isArmy(best)) readyForOrder(best); else { if (best.inside) exitBuilding(best); cancelTask(best); best.path = null; }
  best.task = { type: 'tideburn', gem: 'turn', k, a, to, prog: 0 };
  return { n: 1, why: '' };
}
/** The order to blow up `c` (crystal k, or heap h + 100): player p's robots with guns and Mortar Pits among `ids` shoot it from out of the blast. { n, why } */
function gemShootOrder(p, ids, c) {
  if (!Number.isInteger(c) || c < 0 || (c >= 100 ? !S.geode.burst[c - 100] : !S.geode.gems[c])) return { n: 0, why: 'There is no crystal there.' };
  if (!gemBreaks(c)) return { n: 0, why: c < 100 && S.geode.gems[c][3] === 'heart' ? 'Nothing breaks the Heart.' : c < 100 && S.geode.gems[c][3] !== 'turn' ? 'That crystal is set in the rock: it can\'t be broken.' : 'It has blown up already.' };
  const us = orderable(p, ids.filter((id) => ownU(p, id))).filter(gemGun), pits = [...new Set(ids)].map(getE).filter((b) => b && !b.dead && b.owner === p && b.ent === 'b' && BDEFS[b.type].mortar);
  if (!us.length && !pits.length) return { n: 0, why: 'Only robots with guns and Ammo, and Mortar Pits, can shoot it.' };
  let n = 0, why = '';
  for (const b of pits) { const w = gemPitWhy(b, c); if (w) { why = w; continue; } clearFocus(b); b.iceT = c; n++; }
  for (const u of us) {
    const [x, y] = gemFrom(u), to = gemSpot(c, x, y);
    if (to < 0) continue;
    readyForOrder(u); u.task = { type: 'tideburn', gem: 'shoot', c, to }; n++;
  }
  return n ? { n, why: '' } : { n, why: why || 'There is no way to get within range of it.' };
}
/** Why Mortar Pit b can't shoot `c` ('' if it can). */
function gemPitWhy(b, c) {
  const def = BDEFS[b.type], [x, y] = gemPlace(c), d = dist(b.x + 0.5, b.y + 0.5, x, y), R = def.range + auraRange(b);
  return !b.built ? 'The Mortar Pit isn\'t built yet.' : d > R ? `Out of range: the Mortar Pit reaches ${Math.round(R * 10) / 10} tiles.` : d < def.minRange ? `Too close: a Mortar Pit can't hit anything within ${def.minRange} tiles.` : '';
}
/** Mortar Pit b, told to shoot a crystal (b.iceT): it fires at that and nothing else till it blows up. True if that is what it does (updateMortar). */
function gemMortar(b, def) {
  const c = b.iceT;
  if (b.focus || !gemBreaks(c) || gemPitWhy(b, c)) { delete b.iceT; return false; }
  const m = def.mortar, cx = b.x + 0.5, cy = b.y + 0.5, [x, y] = gemPlace(c);
  if (!(b.shells > 0)) {
    if (!((b.stock.ammo || 0) > 0)) { b.status = 'No Ammo for shells: haulers bring it from storage'; b.cd = 1; return true; }
    bump(b.stock, 'ammo', -1); usedGood(b.owner, 'ammo', 1); b.shells = m.shells;
  }
  b.shells--; b.cd = m.reload * auraRate(b); b.aim = datan2(y - cy, x - cx); b.flash = S.time; b.working = true; b.status = 'Shooting a crystal';
  S.missiles.push({ owner: b.owner, from: b.id, shell: true, t: 0, dur: m.flight, x0: cx, y0: cy, x1: x, y1: y });
  addFx('muzzle', cx + dcos(b.aim) * 0.2, cy + dsin(b.aim) * 0.2 - 0.35, { a: -Math.PI / 2, color: '#ffd27a', life: 0.12, big: true });
  sfx('thump', cx, cy);
  return true;
}
/** The open tile beside crystal k nearest a robot at (x, y) that it can walk to, or -1 (out of burning light, if it can). */
function gemStand(k, x, y) { const [u, v, w] = gemPlace(k); return gemFind(u, v, w * 0.9, w + 1.3, x, y); }
/** Where a robot at (x, y) shoots `c` from: the nearest open tile it can walk to, out of the blast and in range; or -1. */
function gemSpot(c, x, y) { const [u, v] = gemPlace(c); return gemFind(u, v, GEODE.far[0], GEODE.far[1], x, y); }
/** The open tile between r0 and r1 tiles from (u, v) nearest (x, y) in reach of there, or -1. */
function gemFind(u, v, r0, r1, x, y) {
  const z = S.zone[tIdx(Math.floor(x), Math.floor(y))], num = gem().num; let best = -1, bd = Infinity;
  for (let j = Math.floor(v - r1); j <= v + r1; j++) for (let i = Math.floor(u - r1); i <= u + r1; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j), r = dist2(i + 0.5, j + 0.5, u, v);
    if (r < r0 * r0 || r > r1 * r1 || !walkable(t) || S.bAt[t] || S.zone[t] !== z) continue;
    const d = dist2(i + 0.5, j + 0.5, x, y) + (num[t] > 1 ? 60 : 0);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
/** A robot turning a crystal or shooting at one (doTideBurn, task.gem): it walks up and goes on till it is done. */
function gemWork(u, t, dt) {
  const G = S.geode, over = () => { u.task = null; u.path = null; if (isArmy(u)) tideBurnDone(u); }, c = t.gem === 'turn' ? t.k : t.c;
  if (t.gem === 'turn' ? gemTurnWhy(c, t.a) : !gemBreaks(c)) { over(); return; }
  const [x, y] = gemPlace(c);
  if (t.to < 0 || !walkable(t.to) || S.bAt[t.to]) { t.to = t.gem === 'turn' ? gemStand(c, u.x, u.y) : gemSpot(c, u.x, u.y); u.path = null; if (t.to < 0) { over(); return; } }
  const tx = (t.to % S.W) + 0.5, ty = ((t.to / S.W) | 0) + 0.5, off = dist2(u.x, u.y, tx, ty);
  if (t.gem === 'shoot') {
    if (!gemGun(u)) { over(); return; }
    const d = dist2(u.x, u.y, x, y);
    if (off > 0.45 && (d > sq(GEODE.far[1]) || d < sq(GEODE.far[0]))) { if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) over(); return; }
    u.path = null; u.vel = 0; u.face = datan2(y - u.y, x - u.x);
    if (u.cd > 0 || !(botTank(u.type, u.owner) ? botArmed(u) : useAmmo(u))) return;
    u.cd = gunCd(u, 1.0); u.fought = 1;
    shotFx(u.x, u.y, x + (hash2(u.id, S.tick, 3) - 0.5) * 0.8, y + (hash2(u.id, S.tick, 5) - 0.5) * 0.8, { color: PLAYER_COLORS[u.owner], structure: true });
    sfx('hit', u.x, u.y);
    gemHurt(c, WARBOT_HIT.building * gunBld(u) * ((u.bat ?? 100) < BATTERY.critical ? 0.5 : 1), u.owner);
    return;
  }
  if (!t.on) {
    if (off > 0.45) { if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) over(); return; }
    t.on = 1;
    gemWarn(c, u.owner);
  } else if (off > 1.2) { t.on = 0; t.prog = 0; return; } // (pushed off)
  u.path = null; u.vel = 0; u.busy = 1; u.face = datan2(y - u.y, x - u.x);
  t.prog += dt;
  if (t.prog < (G.gems[c][3] === 'heart' ? GEODE.heart : GEODE.turn) - 1e-6) return;
  over();
  gemTurned(c, t.a, u.owner);
}
/** Player `by`'s robot has begun to turn crystal k: a word to whoever that concerns. */
function gemWarn(k, by) {
  const g = S.geode.gems[k], heart = g[3] === 'heart', home = gemHome(k);
  for (const P of S.players) {
    if (heart ? false : P.id !== home || !foes(P.id, by)) continue;
    const foe = foes(P.id, by);
    postMsg(P.id, heart ? (foe ? `An enemy is turning the Heart: ${GEODE.heart} seconds. Stop them, or its light burns what they point it at.` : P.id === by ? `Your robot is turning the Heart: ${GEODE.heart} seconds.` : `Your ally is turning the Heart: ${GEODE.heart} seconds.`) : `An enemy is turning your crystal: ${GEODE.turn} seconds. Stop them, or your light goes somewhere else.`, Math.floor(g[0]), Math.floor(g[1]), foe ? 'bad' : 'info');
    if (foe && isMe(P.id)) sfx('alert');
  }
}
/** Crystal k points the way a from now on, player `by`'s doing. */
function gemTurned(k, a, by) {
  const G = S.geode, g = G.gems[k], was = G.a[k], heart = g[3] === 'heart';
  G.a[k] = a; G.n++;
  addFx('gemturn', g[0], g[1], { life: 1, k, was });
  sfx('gemturn', g[0], g[1]);
  const s = S.players[by] && S.players[by].stats;
  if (s) s.gemTurns = (s.gemTurns || 0) + 1;
  const home = gemHome(k);
  for (const P of S.players) if (heart ? P.id !== by : P.id === home && foes(P.id, by)) postMsg(P.id, heart ? 'The Heart has been turned.' : 'An enemy turned your crystal. Send a Worker to turn it back.', Math.floor(g[0]), Math.floor(g[1]), foes(P.id, by) ? 'bad' : 'info');
}

/* ------------------------------------------------------------------ what is out under a closed roof; the setup */

/** Why building `type` is out on this map ('' if it isn't): there is rock overhead (spaceOff). */
function gemOff(type) {
  const d = BDEFS[type];
  if (d.airfield || d.mast) return 'Nothing flies in the Geode: it has a closed roof.';
  if (d.flak) return 'No Flak Gun in the Geode: nothing flies here.';
  if (type === 'munitions' || d.missile || d.nukeSilo || d.nuke) return 'No missiles in the Geode: it has a closed roof.';
  if (d.lance || d.sunder || d.mdriver || d.catcher || d.lift || d.gup || d.atmos || d.rsv || d.lvl) return `No ${d.name} in the Geode: it has a closed roof.`;
  if (d.terminal) return 'No Trade Posts in the Geode: the Pathfinder never went inside.';
  if (d.port || d.coast) return 'There is no water here for ships.';
  return '';
}
/** The setup of a game on it: nothing that comes from the sky, and nothing under the ground. */
function geodeOpts(o) { return { ...o, events: false, movingNight: false, localStorms: false, murmur: 'off', wildlife: false, nuke: false, upWin: false, caves: false, victory: o.victory === 'domination' ? 'domination' : 'capture', mods: Array.isArray(o.mods) ? o.mods.filter((k) => k !== 'dust') : o.mods }; }

/* ------------------------------------------------------------------ each tick; the check of a multiplayer game, and of a save */

/** Each tick (simStep). */
function geodeTick() {
  const G = S.geode;
  if (G.due.length) { const now = G.due.filter((q) => S.time >= q[1]); if (now.length) { G.due = G.due.filter((q) => S.time < q[1]); for (const [c, , by] of now) if (gemBreaks(c)) gemBlow(c, by); } }
  for (let k = 0; k < G.gone.length; k++) if (G.gone[k] && S.time >= G.gone[k] + GEODE.grow) gemGrow(k);
  if (S.tick % 10 === 4) gemLightTick(10 * SIM_STEP);
  if (S.tick % 5 === 2) gemClear();
}
/** The Geode, for hashState. */
function geodeHash(int, num) {
  const G = S.geode;
  int(-109); int(G.n); int(G.blown);
  for (let k = 0; k < G.a.length; k++) { int(G.a[k]); num(G.hp[k]); num(G.gone[k]); }
  for (let h = 0; h < G.open.length; h++) { int(G.open[h]); num(G.hhp[h]); }
  for (const [c, t, by] of G.due) { int(c); num(t); int(by); }
  for (const b of S.buildings) if (!b.dead && b.iceT !== undefined) { int(b.id); int(b.iceT); }
  gemAiHash(int, num);
}
/** A save's Geode (deserializeGame): it is whole, and only on its own map. */
function geodeCheckSave(o, bad) {
  const G = o.geode, on = !!(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).geode, N = o.W * o.H;
  if (!on) { if (G != null) bad(); return; }
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z, num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z, at = (p) => num(p[0], 0, o.W) && num(p[1], 0, o.H);
  if (!G || typeof G !== 'object' || G.v !== GEODE.ver || !Array.isArray(G.gems) || G.gems.length > 99 || !Array.isArray(G.burst) || G.burst.length > 99 || !Array.isArray(G.ridges) || G.ridges.length > 99) bad();
  const n = G.gems.length, h = G.burst.length, all = (l, k, f) => Array.isArray(l) && l.length === k && l.every(f);
  if (!G.gems.every((g) => Array.isArray(g) && g.length === 4 && at(g) && int(g[2], -1, 7) && ['src', 'wall', 'turn', 'heart'].includes(g[3])) || G.gems.filter((g) => g[3] === 'src').length > 8) bad();
  if (!G.burst.every((p) => Array.isArray(p) && p.length === 2 && at(p)) || !G.ridges.every((r) => Array.isArray(r) && r.length === 2 && r.every((p) => Array.isArray(p) && p.length === 2 && at(p)))) bad();
  if (!all(G.a, n, (v) => int(v, -1, 7)) || !all(G.hp, n, (v) => num(v, -1e4, GEODE.gemhp)) || !all(G.gone, n, (v) => num(v, 0, 1e9)) || !all(G.hhp, h, (v) => num(v, -1e4, GEODE.heaphp)) || !all(G.open, h, (v) => int(v, 0, 1))) bad();
  const what = (c) => int(c, 0, n - 1) || int(c, 100, 99 + h);
  if (!int(G.n, 0, 1e7) || !int(G.blown, 0, 1e6) || !Array.isArray(G.due) || G.due.length > 200 || !G.due.every((q) => Array.isArray(q) && q.length === 3 && what(q[0]) && num(q[1], 0, 1e9) && int(q[2], -1, o.players.length - 1))) bad();
  for (const b of o.buildings || []) if (b && b.iceT !== undefined && !what(b.iceT)) bad();
  for (const u of o.bots || []) for (const T of u ? [u.task, u.resume, u.task && u.task.was] : []) {
    if (!T || T.gem === undefined) continue;
    if (T.type === 'flee' ? !int(T.from, 0, N - 1) || !int(T.to, 0, N - 1) || !num(T.until, 0, 1e9) : T.type !== 'tideburn' || !int(T.to, -1, N - 1) || (T.gem === 'turn' ? !int(T.k, 0, n - 1) || !int(T.a, -1, 7) || !num(T.prog, 0, 999) : T.gem !== 'shoot' || !what(T.c))) bad();
  }
  gemAiCheckSave(o, bad);
}

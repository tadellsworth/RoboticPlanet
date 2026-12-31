'use strict';
/*
 * The Salt Mirror (SHAPE_PRESETS salt; IDEAS.md): a salt flat under an inch of water, for two. This file holds the map
 * (saltMap, called by generateMap) and what is its own, part of the simulation (S.salt). Every hook in the shared files asks
 * S.salt first, so no other map runs any of it. Rivals: js/salt-ai.js. How it looks: js/salt-ui.js.
 *
 * - Ground (firm, a number a tile): 0 the crust, 1 firm ground (the islands, the ridge up each side), 2 deep brine, which no
 *   robot crosses. The crust beside firm ground, under a road, a track or a building never breaks (saltThin).
 * - The shimmer: a robot more than SALT.sight tiles from everything of its enemies' is hidden from them (u.kh 1, as in the
 *   kelp of The Gray Sound: seaUnseen, leafMiss). Buildings, trains and aircraft never are.
 * - Trails (tr: [tile, the tile it went on to, whose, x0, y0, x1, y1 (in 32nds of a tile), when, how much]): every robot leaves
 *   one on the salt, everyone sees them, and they fade over SALT.fades seconds.
 * - The crust (w: a tile's load, [how much, when, 1 once cracked]): each robot that steps on a tile adds its weight, a blast or
 *   a shot adds to it too, and it goes down by SALT.heal a second. At SALT.crack it cracks: routes go around it. At SALT.hold it
 *   breaks: what stands on it is stuck for SALT.stuck seconds (u.saltT), and the hole (hole: tile, when it closes) shuts the way.
 *
 * One half of the map is the other turned half a turn.
 */
const SALT = {
  ver: 1, seed: 0x5a17,
  base: [18, 61], // (all places on a map of 48 by 72; a bigger one is stretched) a Command Base
  land: [[17, 60.5, 11.5, 7.6], [25, 62.5, 8, 6.2], [9.5, 62.5, 4.5, 3.8], [15, 45.5, 3.7, 2.7], [17.4, 44, 2.2, 1.6], [31, 50, 3.4, 2.4], [29.2, 51.4, 2, 1.7]], mid: [24, 36, 5.6, 3.9], // firm ground: x, y, half its width, half its height; and the island in the middle
  ridge: [[9, 57], [5.4, 50], [6.8, 41], [5.2, 32], [8, 22.5], [13.5, 15.8], [20, 11.5]], broad: 1.35, // the long firm way up the side
  eyes: [[23, 50.4, 2.1, 1.3], [24.6, 51.2, 1.1, 0.9], [11.4, 37.4, 1.5, 2.2], [34, 42.4, 2.4, 1.5], [35.8, 43.4, 1.2, 1.1]], // deep brine
  rock: [[8.5, 65.5, 1.5], [29.5, 64.5, 1.4], [20, 34, 1.1], [13, 44.4, 0.8], [33, 51.2, 0.9], [26, 68, 1.2]],
  fields: [['ore', 24.5, 61.5, 6], ['soil', 11.5, 60.5, 9], ['crystal', 13, 55.8, 6], ['stalk', 18, 66.6, 8], ['stone', 27, 57.6, 5], ['ore', 15.6, 45.6, 6], ['stone', 17.6, 46.6, 3], ['crystal', 30.6, 49.6, 7], ['ore', 22.4, 37, 7], ['crystal', 24, 39, 3], ['oil', 36.4, 45.2, 3]], // what, where, how many tiles
  sight: 8, // tiles: a robot farther than this from everything of an enemy's is hidden from it
  fades: 180, // s a trail lasts
  hold: 20, crack: 10, heal: 0.1, // what one spot carries, when it cracks, and what it recovers a second
  stuck: 10, climb: 1.4, closes: 240, // s a robot is stuck in a hole (the last of them climbing out), and till the hole closes
  weight: { worker: 1, hauler: 1, agribot: 1, paver: 1, skirmisher: 1, warbot: 2, torch: 2, arccaster: 2, railgunner: 3, rainmaker: 3, landbeacon: 3, truck: 3, tanker: 3, grader: 3, carrier: 4, quartermaster: 4, crucible: 4, bulwark: 5, roadtrain: 5, crawler: 6, tunneler: 6, juggernaut: 8, earthshaker: 8 },
  blast: 11, big: 1, // what a blast adds to the tiles in it, and from what reach (tiles) on it breaks those at its heart at once
  shot: 1, far: [1.7, 4.2], // what a shot at it adds, and from how far off robots shoot
  wide: 0.12, asks: 5, // Spread Out: how much dearer a spot gets for each unit of weight already due to cross it; how many robots look for their way in one tick
};

/* ------------------------------------------------------------------ the map */

/** How far inside the patch of ground l (x, y) is, in tiles (below 0: outside), with a ragged edge. */
function saltGap(x, y, l, seed) {
  const u = (x - l[0]) / l[2], v = (y - l[1]) / l[3], r = Math.sqrt(u * u + v * v), c = r > 1e-6 ? u / r : 1, s = r > 1e-6 ? v / r : 0;
  return (1 - r + (fbm(c * 1.6 + l[0], s * 1.6 + l[1], seed, 3) - 0.5) * 0.5) * Math.min(l[2], l[3]);
}
/** How far inside firm ground (x, y) is, on a map of 48 by 72 (below 0: out on the salt). */
function saltFirm(x, y, seed) {
  const O = SALT, half = (u, v) => {
    let b = -99, d = 99;
    for (const l of O.land) b = Math.max(b, saltGap(u, v, l, seed));
    for (let k = 1; k < O.ridge.length; k++) d = Math.min(d, gemSeg(u, v, O.ridge[k - 1][0], O.ridge[k - 1][1], O.ridge[k][0], O.ridge[k][1]));
    return Math.max(b, O.broad + (fbm(u / 2.2, v / 2.2, seed + 9, 2) - 0.5) * 1.1 - d);
  };
  return Math.max((saltGap(x, y, O.mid, seed) + saltGap(48 - x, 72 - y, O.mid, seed)) / 2, half(x, y), half(48 - x, 72 - y));
}
/** The same for deep brine. */
function saltEye(x, y, seed) { let b = -99; for (const l of SALT.eyes) b = Math.max(b, saltGap(x, y, l, seed), saltGap(48 - x, 72 - y, l, seed)); return b; }
function saltMap(seed, W, H, cfg) {
  const O = SALT, N = W * H, kx = W / 48, ky = H / 72, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], more = (kx + ky) / 2;
  const terrain = new Uint8Array(N).fill(T_GROUND), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1), firm = new Array(N).fill(0);
  const rng = makeRng((seed ^ O.seed) >>> 0), both = (t, fn) => { fn(t); fn(N - 1 - t); }, bx = Math.floor(O.base[0] * kx), by = Math.floor(O.base[1] * ky), gap = (x, y, u, v) => Math.sqrt(dist2(x, y, u, v));
  // 1) Firm ground and deep brine, worked out for one half and turned for the other.
  for (let t = 0; t < N / 2; t++) {
    const x = ((t % W) + 0.5) / kx, y = (((t / W) | 0) + 0.5) / ky, k = saltFirm(x, y, seed) > 0 ? 1 : saltEye(x, y, seed) > 0.05 ? 2 : 0;
    both(t, (q) => { firm[q] = k; if (k === 2) terrain[q] = T_CHASM; });
  }
  for (const [x, y, r] of O.rock) for (let t = 0; t < N; t++) if (gap(((t % W) + 0.5) / kx, (((t / W) | 0) + 0.5) / ky, x, y) < r && firm[t] === 1) both(t, (q) => { terrain[q] = T_ROCK; });
  // (Not where the Command Base stands, whatever the seed's edges do.)
  for (let j = by - 2; j <= by + 2; j++) for (let i = bx - 2; i <= bx + 2; i++) both(j * W + i, (q) => { firm[q] = 1; terrain[q] = T_GROUND; });
  // 2) The deposits, each with its twin: all on firm ground but the Oil.
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  const byEye = (t) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (firm[t + j * W + i] === 2) return true; return false; }; // (beside the deep brine, an oil puddle would be cut off along its edge)
  for (const [kind, u, v, n] of O.fields) {
    const x = u * kx, y = v * ky, near = [];
    for (let j = Math.floor(y - 6); j <= y + 6; j++) for (let i = Math.floor(x - 6); i <= x + 6; i++) {
      if (i < 1 || j < 1 || i > W - 2 || j > H - 2) continue;
      const t = j * W + i, d = gap(i + 0.5, j + 0.5, x, y);
      if (d < 5 * more && terrain[t] === T_GROUND && !res[t] && !fert[t] && (kind === 'oil' ? firm[t] === 0 && !byEye(t) : firm[t] === 1) && gap(i, j, bx, by) >= 3.4 && t !== N - 1 - t) near.push([d + rng() * 0.9, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of near.slice(0, Math.round(n * more))) if (!res[t] && !fert[t]) both(t, (q) => {
      if (kind === 'soil') { fert[q] = 1; return; }
      res[q] = TYPE[kind]; amt[q] = clamp(Math.round(RES[res[q]].amount * RPR.amount), 1, 255);
    });
  }
  return { terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }], spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null, salt: { firm } };
}
/** A new game on it (layGame): S.salt, from what saltMap made. */
function saltStart(m) { S.salt = { v: SALT.ver, firm: m.firm, n: 0, w: {}, hole: {}, tr: [], hunts: [], broke: 0 }; }

/* ------------------------------------------------------------------ the crust */

const _salt = { of: null, thick: null, slow: null, at: null, use: null, tick: -1, asked: 0 };
/** Worked out from S.salt, again for a new game or a load: which salt is thick for lying beside firm ground, which tiles are cracked, and each trail by where it goes (at: its number in S.salt.tr). */
function salt() {
  const G = S.salt, D = _salt;
  if (D.of === G) return D;
  const W = S.W, N = G.firm.length;
  D.of = G; D.tick = -1; D.thick = new Uint8Array(N); D.slow = new Uint8Array(N);
  for (let t = 0; t < N; t++) if (G.firm[t] === 0) for (let q = 0; q < 9; q++) { const i = (t % W) + (q % 3) - 1, j = ((t / W) | 0) + ((q / 3) | 0) - 1; if (inMap(i, j) && G.firm[tIdx(i, j)] === 1) D.thick[t] = 1; }
  for (const t in G.w) if (G.w[t][2]) D.slow[t] = 1;
  saltIndex();
  return D;
}
/** The trails by where they go: a key for a tile, the tile after it and whose it is. */
function saltKey(s, to, p) { return (s * 65536 + to) * 8 + p; }
function saltIndex() { const m = _salt.at = new Map(); S.salt.tr.forEach((q, k) => m.set(saltKey(q[0], q[1], q[2]), k)); }

/** Is tile t open salt, where robots leave a trail: no road, track or building on it? */
function saltOpen(t) { return S.salt.firm[t] === 0 && S.terrain[t] === T_GROUND && !S.road[t] && !S.bAt[t] && !(S.rail && S.rail[t]); }
/** Can the salt on tile t break? Not beside firm ground, on a deposit, or where something is built or the ground was raised. */
function saltThin(t) { return saltOpen(t) && !salt().thick[t] && !S.res[t] && !S.elev[t] && !(S.ewK && S.ewK[t]); }
/** What tile t carries now. */
function saltLoad(t) { const q = S.salt.w[t]; return q ? Math.max(0, q[0] - SALT.heal * (S.time - q[1])) : 0; }
/** Is tile t cracked? */
function saltCracked(t) { return salt().slow[t] === 1; }
/** How many times as dear crossing tile t is (tileCost): 0 if it isn't. More so for an army spreading out (saltWide), by what is due to cross it. */
function saltCost(t) { const D = _salt.of === S.salt ? _salt : salt(); return S.road[t] ? 0 : D.slow[t] ? 6 : D.use && D.use[t] ? 1 + D.use[t] * SALT.wide : 0; }
/** What robot u weighs. */
function saltWeight(u) { return SALT.weight[u.type] || 2; }
/** Tile t gets `v` more to carry: it cracks, or breaks. */
function saltAdd(t, v) {
  if (!saltThin(t)) return;
  const G = S.salt, now = saltLoad(t) + v, was = G.w[t] && G.w[t][2] ? 1 : 0, c = was || now >= SALT.crack ? 1 : 0;
  if (now >= SALT.hold - 1e-6) { saltBreak([t]); return; }
  G.w[t] = [Math.round(now * 1000) / 1000, S.time, c];
  if (!c || was) return;
  salt().slow[t] = 1; G.n++;
  addFx('saltcrack', (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, { life: 0.6, seed: t % 97 });
  sfx('saltcrack', (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5);
}
/** The crust on `tiles` breaks: a hole each, and what stands on it is stuck. */
function saltBreak(tiles) {
  const G = S.salt, D = salt(), go = new Set(tiles.filter(saltThin)), hurt = new Map();
  if (!go.size) return 0;
  for (const t of go) {
    const i = t % S.W, j = (t / S.W) | 0;
    delete G.w[t]; D.slow[t] = 0;
    if (S.plan[t]) cancelPlan(t);
    if (S.railPlan && S.railPlan[t]) dropWayPlans('railPlan', t);
    if (S.pipe && (S.pipe[t] || S.pipePlan[t])) { setPipe(t, 0); dropWayPlans('pipePlan', t); }
    if (S.clr && S.clr[t]) setClr(t, -1);
    if (S.decor) S.decor[t] = 0;
    S.terrain[t] = T_CHASM; G.hole[t] = S.time + SALT.closes; G.broke++;
    markDirty(i, j);
    addFx('saltbreak', i + 0.5, j + 0.5, { life: 1.2, seed: t % 97 });
    sfx('saltbreak', i + 0.5, j + 0.5);
  }
  G.tr = G.tr.filter((q) => !go.has(q[0])); saltIndex(); G.n++;
  terrainChanged();
  for (const u of S.bots) {
    if (u.dead || !saltWalks(u)) continue;
    const at = tIdx(Math.floor(u.x), Math.floor(u.y));
    if (go.has(at)) {
      dropPath(u); u.fight = 0; u.moved = 0; u.saltT = S.time + SALT.stuck; delete u.saltTo; delete u.sAt;
      if (u.owner >= 0) { const h = hurt.get(u.owner) || [0, at]; h[0]++; hurt.set(u.owner, h); }
    } else if (u.path && !u.saltT && u.path.slice(u.pi).some((v) => go.has(v))) {
      const g = u.path[u.path.length - 1];
      if (isArmy(u)) u.path = null; else if (!goTo(u, g % S.W, (g / S.W) | 0)) dropPath(u);
    }
  }
  for (const [p, [n, t]] of hurt) {
    const P = S.players[p];
    if (!P) continue;
    P.stats.saltStuck = (P.stats.saltStuck || 0) + n;
    if (S.time - (P.saltMsgT ?? -99) < 8) continue;
    P.saltMsgT = S.time;
    postMsg(p, `The salt broke: ${n === 1 ? 'a robot is' : `${n} robots are`} stuck for ${SALT.stuck} seconds.`, t % S.W, (t / S.W) | 0, 'bad');
  }
  return go.size;
}
/** Where robot u climbs out of a hole: the nearest open tile that can carry it and all others climbing out onto it; or -1. */
function saltOut(u) {
  const due = {}, from = tIdx(Math.floor(u.x), Math.floor(u.y)), open = (t) => walkable(t) && !S.bAt[t], room = (t) => open(t) && (!saltThin(t) || saltLoad(t) + (due[t] || 0) + saltWeight(u) < SALT.crack);
  for (const v of S.bots) if (!v.dead && v !== u && v.saltTo !== undefined) due[v.saltTo] = (due[v.saltTo] || 0) + saltWeight(v);
  const to = nearestTile(from, room);
  return to >= 0 && dist2(to % S.W, (to / S.W) | 0, from % S.W, (from / S.W) | 0) <= 16 ? to : nearestTile(from, open);
}
/** Robot u is stuck in a hole (simStep: nothing else moves it, and it does nothing): it climbs out at the end. */
function saltStuck(u) {
  const left = u.saltT - S.time, W = S.W;
  u.vel = 0; u.moved = 0; u.drive = 0; u.cd = Math.max(u.cd || 0, 0.3);
  if (left > SALT.climb) return;
  if (u.saltTo === undefined || !walkable(u.saltTo) || S.bAt[u.saltTo]) {
    delete u.saltTo;
    const to = saltOut(u);
    if (to < 0) { u.saltT = S.time + SALT.climb + 1; return; }
    u.saltTo = to; u.sX = u.x; u.sY = u.y;
  }
  const x = (u.saltTo % W) + 0.5, y = ((u.saltTo / W) | 0) + 0.5, k = clamp(1 - left / SALT.climb, 0, 1);
  u.x = u.sX + (x - u.sX) * k; u.y = u.sY + (y - u.sY) * k; u.moved = 1;
  if (Math.abs(x - u.sX) + Math.abs(y - u.sY) > 0.01) u.face = datan2(y - u.sY, x - u.sX);
  if (left > 0) return;
  u.x = x; u.y = y; u.path = null; u.moved = 0;
  delete u.saltT; delete u.saltTo; delete u.sX; delete u.sY; delete u.sAt;
  if (isArmy(u)) saltSpread(u); // (it goes on apart from the others, or they break the next spot too)
}
/** A blast of reach r at (x, y) wears the crust (scarBlast): SALT.blast on what is in it, and a big one breaks its heart at once. */
function saltBlast(x, y, r) {
  const R = Math.ceil(r + 0.5), i0 = Math.floor(x), j0 = Math.floor(y), go = [];
  for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j), d2 = dist2(i + 0.5, j + 0.5, x, y);
    if ((i !== i0 || j !== j0) && d2 > r * r) continue;
    if (r >= SALT.big && d2 <= sq(r * 0.7)) go.push(t); else saltAdd(t, SALT.blast);
  }
  if (go.length) saltBreak(go);
}
/** Why nothing is built or laid on tile t ('' if it can be). */
function saltKeepWhy(t) {
  const G = S.salt;
  if (G.hole[t] !== undefined) { const s = Math.max(1, Math.ceil(G.hole[t] - S.time)); return `The salt is broken here. The hole closes in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.`; }
  return G.firm[t] === 2 ? 'This is deep brine: nothing can be built here.' : '';
}

/* ------------------------------------------------------------------ who is where: trails, weight, the shimmer */

/** Does robot u walk or drive on the ground (and so weighs on the salt, leaves a trail, and can be hidden)? */
function saltWalks(u) { const B = BOTS[u.type]; return !u.inside && !u.dropping && !u.under && !(u.ride >= 0) && !B.air && !B.craft && !B.sea && !B.rail && !B.magpod; }
/** Every tick: a robot that has come onto another tile weighs on it, and leaves a trail on the one it left. */
function saltWalkTick() {
  const G = S.salt;
  for (const u of S.bots) {
    if (u.dead || u.saltT) continue;
    if (!saltWalks(u)) { if (u.sAt !== undefined) { delete u.sAt; delete u.sX; delete u.sY; } continue; }
    const t = tIdx(Math.floor(u.x), Math.floor(u.y)), s = u.sAt;
    if (s === t) continue;
    if (s !== undefined && u.owner >= 0 && saltOpen(s) && Math.abs((s % S.W) - (t % S.W)) <= 1 && Math.abs(((s / S.W) | 0) - ((t / S.W) | 0)) <= 1) {
      const D = salt(), key = saltKey(s, t, u.owner), k = D.at.get(key), v = saltWeight(u), at = [u.sX, u.sY, u.x, u.y].map((q) => Math.round(q * 32));
      if (k === undefined) { D.at.set(key, G.tr.length); G.tr.push([s, t, u.owner, ...at, S.time, v]); } else { const q = G.tr[k]; q[8] = Math.min(60, Math.round((q[8] * Math.max(0, 1 - (S.time - q[7]) / SALT.fades) + v) * 100) / 100); q[7] = S.time; for (let n = 0; n < 4; n++) q[3 + n] = at[n]; }
    }
    u.sAt = t; u.sX = u.x; u.sY = u.y;
    if (s !== undefined && G.firm[t] === 0) saltAdd(t, saltWeight(u));
  }
}
/** Five ticks out of five a robot new on the ground, else one in five: who is hidden from its enemies (u.kh; u.khT is there for the rules it shares with the kelp and the trees). */
function saltHideTick() {
  const all = S.tick % 5 === 0, R2 = SALT.sight * SALT.sight, eyes = new Map();
  const seen = (p) => {
    if (eyes.has(p)) return eyes.get(p);
    const l = [], had = new Set(), add = (x, y) => { const k = Math.round(y * 2) * 4096 + Math.round(x * 2); if (!had.has(k)) { had.add(k); l.push(x, y); } };
    for (const b of S.buildings) if (!b.dead && b.owner >= 0 && foes(b.owner, p)) add(b.x + 0.5, b.y + 0.5);
    for (const v of S.bots) if (!v.dead && !v.inside && !v.under && v.owner >= 0 && foes(v.owner, p)) add(v.x, v.y);
    eyes.set(p, l); return l;
  };
  for (const u of S.bots) {
    if (u.dead) continue;
    if (u.owner < 0 || BOTS[u.type].wild || !saltWalks(u)) { if (u.khT !== undefined) { delete u.kh; delete u.khT; } continue; }
    if (!all && u.kh !== undefined) continue;
    const l = seen(u.owner); let near = 0;
    for (let k = 0; k < l.length; k += 2) if (dist2(l[k], l[k + 1], u.x, u.y) <= R2) { near = 1; break; }
    u.kh = near ? 0 : 1; u.khT = 0;
  }
}
/** Every second: what the crust carries goes down, cracks close, and old trails go. */
function saltRest() {
  const G = S.salt, D = salt();
  for (const t in G.w) {
    const v = saltLoad(+t), q = G.w[t];
    if (v <= 0 || !saltThin(+t)) { delete G.w[t]; if (D.slow[t]) { D.slow[t] = 0; G.n++; } } else if (q[2] && v < SALT.crack - 2) { q[2] = 0; D.slow[t] = 0; G.n++; }
  }
  const n = G.tr.length;
  G.tr = G.tr.filter((q) => S.time - q[7] < SALT.fades);
  if (G.tr.length !== n) saltIndex();
}
/** The holes whose time is up close. */
function saltClose() {
  const G = S.salt, go = [];
  for (const t in G.hole) if (S.time >= G.hole[t]) { delete G.hole[t]; S.terrain[t] = T_GROUND; markDirty(t % S.W, (t / S.W) | 0); go.push(+t); }
  if (go.length) { G.n++; terrainChanged(); }
}

/* ------------------------------------------------------------------ orders */

/** Can robot u shoot at the crust (as at a crystal of The Geode: a gun that reaches past the hole)? */
function saltGun(u) { return gemGun(u); }
/** Why the crust on tile t can't be broken ('' if it can). */
function saltBreakWhy(t) {
  const G = S.salt;
  if (!(t >= 0 && t < G.firm.length)) return 'That is outside the map.';
  if (G.hole[t] !== undefined) return 'The salt is broken there already.';
  if (G.firm[t] === 2) return 'That is deep brine: there is no crust on it.';
  if (G.firm[t] === 1) return 'That is firm ground: it never breaks.';
  if (S.road[t] || S.bAt[t] || (S.rail && S.rail[t])) return 'The salt under a road or a building never breaks.';
  return saltThin(t) ? '' : salt().thick[t] ? 'The salt right beside firm ground never breaks.' : 'The salt there never breaks.';
}
/** The order Break the Crust: player p's robots with guns and Mortar Pits among `ids` shoot at tile t till it breaks. { n, why } */
function saltBreakOrder(p, ids, t) {
  const no = saltBreakWhy(t);
  if (no) return { n: 0, why: no };
  const us = orderable(p, ids.filter((id) => ownU(p, id))).filter(saltGun), pits = [...new Set(ids)].map(getE).filter((b) => b && !b.dead && b.owner === p && b.ent === 'b' && BDEFS[b.type].mortar);
  if (!us.length && !pits.length) return { n: 0, why: 'Only robots with guns and Ammo, and Mortar Pits, can break it.' };
  let n = 0, why = '';
  for (const b of pits) { const w = saltPitWhy(b, t); if (w) { why = w; continue; } clearFocus(b); b.iceT = t; n++; }
  for (const u of us) { const at = u.inside ? getE(u.inside) : null, to = saltSpot(t, at ? at.x + 0.5 : u.x, at ? at.y + 0.5 : u.y); if (to < 0) continue; const was = [u.task, u.resume].find((T) => T && T.type === 'hold') || null; readyForOrder(u); u.task = { type: 'tideburn', salt: t, to }; u.resume = was; n++; } // (back to their flag after)
  return n ? { n, why: '' } : { n, why: why || 'There is no way to get within range of it.' };
}
/** Why Mortar Pit b can't shoot at tile t ('' if it can). */
function saltPitWhy(b, t) {
  const def = BDEFS[b.type], d = dist(b.x + 0.5, b.y + 0.5, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5), R = def.range + auraRange(b);
  return !b.built ? 'The Mortar Pit isn\'t built yet.' : d > R ? `Out of range: the Mortar Pit reaches ${Math.round(R * 10) / 10} tiles.` : d < def.minRange ? `Too close: a Mortar Pit can't hit anything within ${def.minRange} tiles.` : '';
}
/** Where a robot at (x, y) shoots at tile t from: the nearest open tile it can walk to in range; or -1. */
function saltSpot(t, x, y) {
  const u = (t % S.W) + 0.5, v = ((t / S.W) | 0) + 0.5, z = S.zone[tIdx(Math.floor(x), Math.floor(y))], [r0, r1] = SALT.far; let best = -1, bd = Infinity;
  for (let j = Math.floor(v - r1); j <= v + r1; j++) for (let i = Math.floor(u - r1); i <= u + r1; i++) {
    if (!inMap(i, j)) continue;
    const q = tIdx(i, j), r = dist2(i + 0.5, j + 0.5, u, v);
    if (r < r0 * r0 || r > r1 * r1 || !walkable(q) || S.bAt[q] || S.zone[q] !== z) continue;
    const d = dist2(i + 0.5, j + 0.5, x, y);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}
/** Mortar Pit b, told to break the crust (b.iceT): it fires at that and nothing else till it breaks. True if that is what it does (updateMortar). */
function saltMortar(b, def) {
  const t = b.iceT;
  if (b.focus || saltBreakWhy(t) || saltPitWhy(b, t)) { delete b.iceT; return false; }
  const m = def.mortar, cx = b.x + 0.5, cy = b.y + 0.5, x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
  if (!(b.shells > 0)) {
    if (!((b.stock.ammo || 0) > 0)) { b.status = 'No Ammo for shells: haulers bring it from storage'; b.cd = 1; return true; }
    bump(b.stock, 'ammo', -1); usedGood(b.owner, 'ammo', 1); b.shells = m.shells;
  }
  b.shells--; b.cd = m.reload * auraRate(b); b.aim = datan2(y - cy, x - cx); b.flash = S.time; b.working = true; b.status = 'Breaking the crust';
  S.missiles.push({ owner: b.owner, from: b.id, shell: true, t: 0, dur: m.flight, x0: cx, y0: cy, x1: x, y1: y });
  addFx('muzzle', cx + dcos(b.aim) * 0.2, cy + dsin(b.aim) * 0.2 - 0.35, { a: -Math.PI / 2, color: '#ffd27a', life: 0.12, big: true });
  sfx('thump', cx, cy);
  return true;
}
/** A robot shooting at the crust (doTideBurn, task.salt): it walks up and goes on till it breaks. (Or a rival's Worker only leaving a trail, task.lure: saltAiFool.) */
function saltWork(u, t, dt) {
  const over = () => { u.task = null; u.path = null; tideBurnDone(u); }, x = (t.salt % S.W) + 0.5, y = ((t.salt / S.W) | 0) + 0.5;
  if (t.lure) { if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) !== false) over(); return; }
  if (saltBreakWhy(t.salt) || !saltGun(u)) { over(); return; }
  if (!walkable(t.to) || S.bAt[t.to]) { t.to = saltSpot(t.salt, u.x, u.y); u.path = null; if (t.to < 0) { over(); return; } }
  const d = dist2(u.x, u.y, x, y);
  if (dist2(u.x, u.y, (t.to % S.W) + 0.5, ((t.to / S.W) | 0) + 0.5) > 0.45 && (d > sq(SALT.far[1]) || d < sq(SALT.far[0]))) { if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) over(); return; }
  u.path = null; u.vel = 0; u.face = datan2(y - u.y, x - u.x);
  if (u.cd > 0 || !(botTank(u.type, u.owner) ? botArmed(u) : useAmmo(u))) return;
  u.cd = gunCd(u, 1.0); u.fought = 1;
  shotFx(u.x, u.y, x + (hash2(u.id, S.tick, 3) - 0.5) * 0.6, y + (hash2(u.id, S.tick, 5) - 0.5) * 0.6, { color: PLAYER_COLORS[u.owner], structure: true });
  sfx('hit', u.x, u.y);
  saltAdd(t.salt, SALT.shot * ((u.bat ?? 100) < BATTERY.critical ? 0.5 : 1));
}

/** The order Spread Out: player p's army robots among `ids` go to (i, j) side by side, each on a way of its own (saltWide). { n, why } */
function saltSpreadOrder(p, ids, i, j) {
  if (!inMap(i, j) || !walkable(tIdx(i, j))) return { n: 0, why: 'They can\'t stand there.' };
  if (!orderable(p, ids).length) return { n: 0, why: 'Pick your army robots first.' };
  const n = orderMove(p, ids, i, j);
  if (!n) return { n: 0, why: 'There is no way there, or they have no Ammo.' };
  for (const u of S.bots) { const r = ids.includes(u.id) && !u.dead && u.owner === p && u.task && u.task.type === 'hold' ? rallyById(u.task.rally) : null; if (r && Math.floor(r.x) === i && Math.floor(r.y) === j) saltSpread(u); }
  const s = S.players[p].stats; s.saltSpread = (s.saltSpread || 0) + 1;
  return { n, why: '' };
}
/** What robot u is at, as a number: it spreads out till that changes. */
function saltErrand(u) { const t = u.task; return (t && (t.rally || t.bld || t.target)) || 0; }
/** Robot u spreads out on what it is at (u.wide). */
function saltSpread(u) { const k = saltErrand(u); if (k) { u.wide = k; u.path = null; } }
/** Does robot u, spreading out, wait a tick to look for its way (travel)? Each search looks around most of the map: an army's all at once held the game up. */
function saltWait(u, goal) {
  if (u.wide !== saltErrand(u) || u.fight || (u.failGoal === goal && S.time < u.failUntil)) return false;
  if (_salt.tick !== S.tick) { _salt.tick = S.tick; _salt.asked = 0; }
  return ++_salt.asked > SALT.asks;
}
/** The way robot u takes to (x, y) when its army spreads out (goTo): around what is due to cross each spot already, by the ways of the others spreading out. */
function saltWide(u, x, y) {
  if (u.wide !== saltErrand(u)) { delete u.wide; return null; }
  if (u.fight) return null;
  const G = S.salt, D = salt(), use = D.use = new Float32Array(G.firm.length), st = tIdx(Math.floor(u.x), Math.floor(u.y));
  for (const t in G.w) use[t] = saltLoad(+t);
  for (const v of S.bots) if (v.wide && v !== u && !v.dead && v.owner === u.owner && v.path) for (let k = v.pi; k < v.path.length; k++) { const t = v.path[k]; if (saltThin(t)) use[t] += saltWeight(v); }
  const p = findPath(st % S.W, (st / S.W) | 0, x, y, undefined, routeOpts(u));
  D.use = null;
  return p;
}

/** The trail of an enemy of player p's nearest (x, y), within r tiles: its number in S.salt.tr, or -1. */
function saltTrailAt(p, x, y, r = 1.3) {
  let best = -1, bd = r * r;
  S.salt.tr.forEach((q, k) => { if (!foes(q[2], p) || !saltOpen(q[0])) return; const d = dist2((q[3] + q[5]) / 64, (q[4] + q[6]) / 64, x, y); if (d < bd) { bd = d; best = k; } });
  return best;
}
/** Where trail q of S.salt.tr goes on, made no earlier than it was (since: a few seconds' leave for robots side by side), or null. */
function saltNext(q, since, not) {
  const W = S.W, D = salt(); let best = null;
  for (let c = 0; c < 9; c++) {
    if (c === 4) continue;
    const i = (q[1] % W) + (c % 3) - 1, j = ((q[1] / W) | 0) + ((c / 3) | 0) - 1;
    if (!inMap(i, j)) continue;
    const k = D.at.get(saltKey(q[1], tIdx(i, j), q[2])), n = k === undefined ? null : S.salt.tr[k];
    if (n && n[7] >= since - 3 && !not.includes(n[1]) && (!best || n[7] > best[7])) best = n;
  }
  return best;
}
/** The order Follow Trail: player p's army robots among `ids` go to the enemy's trail that starts on tile (i, j) and along it till they find what made it. { n, why } */
function saltFollowOrder(p, ids, i, j) {
  let k = -1;
  if (inMap(i, j)) S.salt.tr.forEach((q, n) => { if (q[0] === tIdx(i, j) && foes(q[2], p) && saltOpen(q[0]) && (k < 0 || q[7] > S.salt.tr[k][7])) k = n; });
  if (k < 0) return { n: 0, why: 'There is no enemy trail there.' };
  if (!orderable(p, ids).length) return { n: 0, why: 'Pick your army robots first.' };
  const q = S.salt.tr[k], n = orderMove(p, ids, q[0] % S.W, (q[0] / S.W) | 0);
  if (!n) return { n: 0, why: 'There is no way there, or they have no Ammo.' };
  const r = S.rallies.find((v) => v.owner === p && !v.grp && !v.follow && Math.floor(v.x) === q[0] % S.W && Math.floor(v.y) === ((q[0] / S.W) | 0));
  if (!r) return { n, why: '' };
  for (const u of rallyMembers(r.id)) u.march = 0; // (they fight what they meet)
  S.salt.hunts = S.salt.hunts.filter((h) => h.r !== r.id);
  S.salt.hunts.push({ r: r.id, p, q: q.slice(0, 3), t: q[7], had: [q[0]] });
  const s = S.players[p].stats; s.saltFollow = (s.saltFollow || 0) + 1;
  return { n, why: '' };
}
/** The groups following a trail: their flag goes on along it as they come up to it, and onto the robot that made it once they see one. */
function saltHunt() {
  const G = S.salt, W = S.W;
  G.hunts = G.hunts.filter((h) => {
    const r = rallyById(h.r), us = r ? rallyMembers(h.r).filter((u) => !u.saltT) : [], P = S.players[h.p];
    if (!r || r.follow || !P) return false;
    if (!us.length) return rallyMembers(h.r).length > 0;
    let foe = null, bd = Infinity;
    for (const v of S.bots) {
      if (v.dead || v.inside || v.owner !== h.q[2] || v.kh === 1 || !saltWalks(v)) continue;
      for (const u of us) { const d = dist2(u.x, u.y, v.x, v.y); if (d <= SALT.sight * SALT.sight && d < bd) { bd = d; foe = v; } }
    }
    if (foe) {
      r.follow = foe.id; r.x = Math.floor(foe.x) + 0.5; r.y = Math.floor(foe.y) + 0.5;
      P.stats.saltFound = (P.stats.saltFound || 0) + 1;
      if (!P.ai) postMsg(h.p, `Your robots followed the trail to a ${BOTS[foe.type].name}. They attack it.`, Math.floor(foe.x), Math.floor(foe.y), 'good');
      return false;
    }
    if (!us.some((u) => dist2(u.x, u.y, r.x, r.y) <= 6.25)) return true;
    let q = [h.q[0], h.q[1], h.q[2]], t = h.t, to = -1;
    for (let n = 0; n < 3; n++) {
      if (walkable(q[1]) && !S.bAt[q[1]]) to = q[1];
      const next = saltNext(q, t, h.had);
      if (!next) { if (to === tIdx(Math.floor(r.x), Math.floor(r.y))) to = -1; break; }
      q = next.slice(0, 3); t = Math.max(t, next[7]); h.had.push(q[0]);
    }
    h.had = h.had.slice(-40); h.q = q; h.t = t;
    if (to >= 0) { r.x = (to % W) + 0.5; r.y = ((to / W) | 0) + 0.5; return true; }
    if (!P.ai) postMsg(h.p, G.firm[q[1]] === 0 && !S.road[q[1]] ? 'The trail ends here. Your robots hold this spot.' : 'The trail ends here, at firm ground or a road. Your robots hold this spot.', Math.floor(r.x), Math.floor(r.y), 'info');
    return false;
  });
}

/* ------------------------------------------------------------------ each tick; the check of a multiplayer game, and of a save */

/** Each tick (simStep). */
function saltTick() {
  const G = S.salt;
  saltWalkTick();
  saltHideTick();
  if (S.tick % 30 === 5) { saltRest(); saltClose(); }
  if (S.tick % 10 === 7 && G.hunts.length) saltHunt();
}
/** The Salt Mirror, for hashState. */
function saltHash(int, num) {
  const G = S.salt;
  int(-113); int(G.n); int(G.broke); int(G.tr.length);
  for (const t in G.w) { int(+t); num(G.w[t][0]); num(G.w[t][1]); }
  for (const t in G.hole) { int(+t); num(G.hole[t]); }
  for (const q of G.tr) { int(q[0]); int(q[1]); num(q[7]); }
  for (const h of G.hunts) { int(h.r); int(h.q[1]); num(h.t); }
  for (const u of S.bots) if (!u.dead) { if (u.kh) int(u.id); if (u.saltT) num(u.saltT); if (u.wide) { int(u.id); int(u.wide); } }
  for (const b of S.buildings) if (!b.dead && b.iceT !== undefined) { int(b.id); int(b.iceT); }
  saltAiHash(int, num); // (what the rivals are at: js/salt-ai.js)
}
/** A save's Salt Mirror (deserializeGame): it is whole, and only on its own map. */
function saltCheckSave(o, bad) {
  const G = o.salt, on = !!(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).salt, N = o.W * o.H;
  if (!on) { if (G != null) bad(); return; }
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z, num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z, tile = (t) => int(+t, 0, N - 1), obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), who = (p) => int(p, 0, o.players.length - 1);
  if (!obj(G) || G.v !== SALT.ver || !Array.isArray(G.firm) || G.firm.length !== N || !G.firm.every((v) => int(v, 0, 2)) || !int(G.n, 0, 1e9) || !int(G.broke, 0, 1e7) || !obj(G.w) || !obj(G.hole)) bad();
  for (const t in G.w) if (!tile(t) || !Array.isArray(G.w[t]) || G.w[t].length !== 3 || !num(G.w[t][0], 0, SALT.hold) || !num(G.w[t][1], 0, 1e9) || !int(G.w[t][2], 0, 1)) bad();
  for (const t in G.hole) if (!tile(t) || !num(G.hole[t], 0, 1e9)) bad();
  if (!Array.isArray(G.tr) || G.tr.length > N * 16 || !G.tr.every((q) => Array.isArray(q) && q.length === 9 && tile(q[0]) && tile(q[1]) && who(q[2]) && q.slice(3, 7).every((v) => int(v, 0, 32 * 400)) && num(q[7], 0, 1e9) && num(q[8], 0, 60))) bad();
  if (!Array.isArray(G.hunts) || G.hunts.length > 500 || !G.hunts.every((h) => obj(h) && int(h.r, 0, 1e9) && who(h.p) && Array.isArray(h.q) && h.q.length === 3 && tile(h.q[0]) && tile(h.q[1]) && who(h.q[2]) && num(h.t, 0, 1e9) && Array.isArray(h.had) && h.had.length <= 60 && h.had.every(tile))) bad();
  saltAiCheckSave(o, bad);
  for (const b of o.buildings || []) if (b && b.iceT !== undefined && !tile(b.iceT)) bad();
  for (const u of o.bots || []) {
    if (!u) continue;
    if (u.saltT !== undefined && !num(u.saltT, 0, 1e9)) bad();
    if (u.saltTo !== undefined && (!tile(u.saltTo) || !num(u.sX, 0, o.W) || !num(u.sY, 0, o.H))) bad();
    if (u.sAt !== undefined && (!tile(u.sAt) || !num(u.sX, 0, o.W) || !num(u.sY, 0, o.H))) bad();
    if (u.wide !== undefined && !int(u.wide, 1, 1e9)) bad();
    for (const T of [u.task, u.resume]) if (T && T.salt !== undefined && (T.type !== 'tideburn' || !tile(T.salt) || !tile(T.to) || (T.lure !== undefined && T.lure !== 1))) bad();
  }
}

'use strict';
/*
 * Stormhold (SHAPE_PRESETS stilts; IDEAS.md): open ocean with no land, for two to four. This file holds the map (stiltMap,
 * called by generateMap) and what is its own, part of the simulation (S.stilt). Every hook in the shared files asks S.stilt
 * first, so no other map runs any of it. Rivals: js/stormhold-ai.js. How it looks: js/stormhold-ui.js.
 *
 * - Sections: the map is a grid of cells of 4 by 4 tiles. k (a number a cell): 0 the sea, 1 a low deck, 2 a raised deck, 3 a
 *   home platform, 4 an abandoned platform. A deck's tiles are ground, the rest are water; it is all one level to the rest of
 *   the game (the ramps are built in). o is who built it, leg what its legs have left, hit when they were last hit.
 * - The seabed (bed: a tile, [what, how much]): deposits lie under water, marked by buoys. A deck built over them brings them
 *   up (S.res, S.amt); one that falls takes what is left back down.
 * - A job on a deck (building one, raising it, a sea wall, mending its legs) is a site of type 'deck' on one tile beside it,
 *   b.dk: [cell, what (JOB)], paid for from storage and built by a Worker standing next to it (stiltStand).
 * - Waves (wv): each comes from one side of the map with a warning, rolls across it, and washes over low decks. A sea wall
 *   (wl: a bit a side) keeps its own deck and the next STILT.lee behind it dry.
 * - Legs: a deck whose legs are shot away tips for STILT.tip seconds (tilt: cell, when it falls, whose shot), then falls with
 *   all that is on it. Home and abandoned platforms never do.
 * - Lightning strikes the tallest building about, or a Lightning Rod near it, except in a calm (calm).
 */
const STILT = {
  ver: 1, seed: 0x570a, cell: 4,
  small: { cw: 18, ch: 12, home: [1, 5], old: [[8, 5], [7, 1]], mid: [['ore', 7, 7], ['crystal', 6, 3]] }, // for two (cells): the first colony's home, abandoned platforms and rich fields of the middle (each with its twins)
  big: { cw: 22, ch: 18, home: [1, 14], old: [[10, 8], [10, 14], [3, 8]], mid: [['ore', 9, 10], ['crystal', 8, 12], ['oil', 7, 9]] }, // for three or four
  fields: [['ore', 3, 1, 9], ['crystal', 1, -1, 9], ['stone', 1, 3, 7], ['oil', 3, -1, 3], ['ore', 5, 2, 10], ['crystal', 5, 0, 8], ['stone', 3, 3, 7], ['oil', 4, -3, 4]], // by each home: what, how many cells from its corner, how many tiles
  rich: 1.6, // how much more the fields of the middle hold
  stock: { fiber: 74, cement: 76, alloy: 32, stone: 12 }, // what a colony lands with here, on top of START_STOCK
  low: { cost: { cement: 12, alloy: 2 }, time: 20, legs: 40 }, high: { cost: { cement: 20, alloy: 6 }, time: 35, legs: 80 },
  wall: { cost: { cement: 3 }, time: 8 }, mend: { cost: { cement: 2 }, time: 6, after: 8 }, // (after: s without a hit till Workers mend legs by themselves)
  lee: 2, // decks behind a sea wall's own that it keeps dry
  wave: { first: 300, gap: [210, 300], warn: 40, speed: 7, push: 4, hurt: 1 / 3, bld: 3, ship: 6 }, // s, s, s, tiles a s, tiles, share of its health, armor, health
  bolt: { first: 90, gap: [35, 55], reach: 8, off: 20, rod: 8, near: 4, boost: 4 / 3, surge: 40 },
  calm: { first: 420, gap: 420, warn: 20, lasts: 90 }, air: 0.5, // (air: how fast aircraft fly in the storm)
  tip: 10, // s a deck tips before it falls
  legs: { ship: 4, sub: 8, shell: 5, bomb: 20, range: 7 }, // what a hit takes off a deck's legs: a Destroyer's shell, a torpedo, a Mortar Pit's shell, a bomb; how far off a ship can shoot at them
  salvage: { alloy: 18, chip: 10 }, // on each abandoned platform
};
const STILT_JOB = { LOW: 1, HIGH: 2, MEND: 3, WALL: 4 }; // (a sea wall: WALL + its side)
const STILT_SIDE = [[0, -1], [1, 0], [0, 1], [-1, 0]], STILT_FROM = ['north', 'east', 'south', 'west']; // (a side's number)

/* ------------------------------------------------------------------ the map */

function stiltDims(st) { const L = st.players > 2 ? STILT.big : STILT.small; return { W: L.cw * STILT.cell, H: L.ch * STILT.cell }; }
function stiltMap(seed, W, H, cfg) {
  const O = STILT, C = O.cell, four = cfg.players > 2, L = four ? O.big : O.small, { cw, ch } = L, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const terrain = new Uint8Array(N).fill(T_WATER), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const k = new Array(cw * ch).fill(0), bed = {}, old = [], bases = [], rng = makeRng((seed ^ O.seed) >>> 0);
  // The map's turns, for a tile (i, j) of a w by h grid: half a turn for two; for four, each corner is a mirror of the first (south-west, south-east, north-east, north-west).
  const turns = four ? [(i, j) => [i, j], (i, j, w) => [w - 1 - i, j], (i, j, w, h) => [w - 1 - i, h - 1 - j], (i, j, w, h) => [i, h - 1 - j]] : [(i, j) => [i, j], (i, j, w, h) => [w - 1 - i, h - 1 - j]];
  const plate = (a, b, n, kind) => { for (const f of turns) for (let y = b; y < b + n; y++) for (let x = a; x < a + n; x++) { const [i, j] = f(x, y, cw, ch); k[j * cw + i] = kind; } };
  plate(L.home[0], L.home[1], 3, 3);
  for (const [a, b] of L.old) {
    plate(a, b, 2, 4);
    for (const f of turns) { const p = f(a, b, cw, ch), q = f(a + 1, b + 1, cw, ch), c = Math.min(p[1], q[1]) * cw + Math.min(p[0], q[0]); if (!old.includes(c)) old.push(c); }
  }
  for (let t = 0; t < N; t++) if (k[Math.floor(((t / W) | 0) / C) * cw + Math.floor((t % W) / C)]) terrain[t] = T_GROUND;
  for (const f of turns) { const [x, y] = f(L.home[0] * C + 5, L.home[1] * C + 6, W, H); bases.push({ x, y }); }
  // The seabed: each field in one cell, its tiles nearest the middle first.
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stone: R_BOULDER, oil: R_OIL };
  const field = (kind, a, b, n, more) => {
    const near = [];
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) near.push([dist2(x, y, 1.5, 1.5) + rng() * 2.2, a * C + x, b * C + y]);
    near.sort((p, q) => p[0] - q[0] || p[2] - q[2] || p[1] - q[1]);
    for (const [, x, y] of near.slice(0, n)) for (const f of turns) { const [i, j] = f(x, y, W, H); bed[j * W + i] = [TYPE[kind], clamp(Math.round(RES[TYPE[kind]].amount * RPR.amount * more), 1, 255)]; }
  };
  for (const [kind, a, b, n] of O.fields) field(kind, L.home[0] + a, L.home[1] + b, n, 1);
  for (const [kind, a, b] of L.mid) field(kind, a, b, kind === 'oil' ? 4 : 10, O.rich);
  old.sort((a, b) => a - b);
  return { terrain, res, amt, grow, elev, ramp, fert, bases: bases.slice(0, four ? cfg.players : 2), spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null, stilt: { cw, ch, k, bed, old } };
}
/** A new game on it (layGame): S.stilt, from what stiltMap made. */
function stiltStart(m) {
  const { cw, ch, k, bed, old } = m, n = cw * ch;
  S.stilt = { v: STILT.ver, cw, ch, k, o: new Array(n).fill(-1), leg: new Array(n).fill(0), hit: new Array(n).fill(-99), wl: new Array(n).fill(0), bed, old, tilt: [], n: 0, fell: 0,
    wv: { n: 0, at: STILT.wave.first, dir: 0, said: 0, done: 0 }, bolt: { n: 0, at: STILT.bolt.first }, calm: { n: 0, at: STILT.calm.first, said: 0 } };
  S.stilt.wv.dir = stiltRoll(4);
}
/** Once the colonies are down (layGame): whose each home is, their stock, and the salvage. */
function stiltHomes() {
  const G = S.stilt;
  for (const P of S.players) {
    const L = P.absent ? null : getE(P.lander);
    if (!L) continue;
    const c = stiltCell(tIdx(L.x, L.y));
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) G.o[c + b * G.cw + a] = P.id;
    for (const g in STILT.stock) L.stock[g] = (L.stock[g] || 0) + STILT.stock[g];
  }
  for (const c of G.old) { const [i, j] = stiltAt(c); addLoot(i + 4, j + 4, { ...STILT.salvage }, true); }
}
/** The setup of a game on it: no other weather, nothing under the ground, and Capture or Domination. */
function stiltOpts(o) { return { ...o, events: false, movingNight: false, localStorms: false, murmur: 'off', wildlife: false, caves: false, nuke: false, mega: false, upWin: false, greenWin: false, advanced: false, victory: o.victory === 'domination' ? 'domination' : 'capture',
  mods: Array.isArray(o.mods) ? o.mods.filter((k) => k !== 'dust') : o.mods }; }

/* ------------------------------------------------------------------ cells */

/** A number from 0 to n - 1, the next one of this game's (the same on every device). */
function stiltRoll(n) { const G = S.stilt; G.n++; return Math.min(n - 1, Math.floor(hash2(G.n, 41, (S.seed ^ STILT.seed) >>> 0) * n)); }
function stiltCell(t) { return Math.floor(((t / S.W) | 0) / STILT.cell) * S.stilt.cw + Math.floor((t % S.W) / STILT.cell); }
/** The cell at (x, y), a point of the map. */
function stiltOf(x, y) { return stiltCell(tIdx(clamp(Math.floor(x), 0, S.W - 1), clamp(Math.floor(y), 0, S.H - 1))); }
/** Cell c's first tile, [i, j]. */
function stiltAt(c) { return [(c % S.stilt.cw) * STILT.cell, Math.floor(c / S.stilt.cw) * STILT.cell]; }
/** Its middle, a point. */
function stiltMid(c) { const [i, j] = stiltAt(c); return [i + STILT.cell / 2, j + STILT.cell / 2]; }
function stiltTiles(c) { const [i, j] = stiltAt(c), out = []; for (let b = 0; b < STILT.cell; b++) for (let a = 0; a < STILT.cell; a++) out.push(tIdx(i + a, j + b)); return out; }
/** The cell on side d of cell c, or -1. */
function stiltNext(c, d) { const G = S.stilt, x = (c % G.cw) + STILT_SIDE[d][0], y = Math.floor(c / G.cw) + STILT_SIDE[d][1]; return x < 0 || y < 0 || x >= G.cw || y >= G.ch ? -1 : y * G.cw + x; }
/** Whose the deck on cell c is (-1 no one's): a deck's its builder's; an abandoned platform's whoever holds the ground in the middle of it. */
function stiltOwn(c) { const G = S.stilt, [i, j] = stiltAt(c); return G.k[c] === 0 ? -1 : G.k[c] < 3 ? G.o[c] : S.owner[tIdx(i + 2, j + 2)]; }
/** What the legs of the deck on cell c can take when whole (0: it has none that can be shot away). */
function stiltLegs(c) { const k = S.stilt.k[c]; return k === 1 ? STILT.low.legs : k === 2 ? STILT.high.legs : 0; }
/** The deck on cell c is tipping: [cell, when it falls, whose shot], or null. */
function stiltTilt(c) { return S.stilt.tilt.find((q) => q[0] === c) || null; }
/** The job under way on cell c, `what` or any, or null. */
function stiltJob(c, what) { return S.buildings.find((b) => !b.dead && b.dk && b.dk[0] === c && (what === undefined || b.dk[1] === what)) || null; }
/** The computed land (computeTerritory): a deck is its builder's, whoever's buildings are near; once an enemy has taken a building on it, theirs. */
function stiltLand() {
  const G = S.stilt;
  for (let c = 0; c < G.k.length; c++) {
    if (G.k[c] !== 1 && G.k[c] !== 2) continue;
    const T = stiltTiles(c);
    let o = G.o[c];
    for (const t of T) { const b = S.bAt[t] ? getE(S.bAt[t]) : null; if (b && !b.dead && b.built && b.owner >= 0 && b.owner !== o && (o < 0 || foes(b.owner, o))) { o = b.owner; break; } }
    if (o >= 0 && S.players[o].out) o = -1;
    G.o[c] = o;
    if (o >= 0) for (const t of T) S.owner[t] = o;
  }
}
/** Can player p build off cell c: a deck its robots walk to from its bases, not a rival's; an abandoned one only while its robots alone hold it? */
function stiltFrom(p, c) {
  const G = S.stilt;
  if (c < 0 || !G.k[c] || stiltTilt(c)) return false;
  const o = stiltOwn(c);
  if (o >= 0 && foes(o, p)) return false;
  const zones = buildZones(p);
  if (!stiltTiles(c).some((t) => zones.has(S.zone[t]) && walkable(t))) return false;
  return G.k[c] !== 4 || o === p || stiltHeld(c) === p;
}
/** Whose robots alone stand on the abandoned platform cell c is part of (allies count for each other), or -1. */
function stiltHeld(c) {
  const G = S.stilt, x = c % G.cw, y = Math.floor(c / G.cw), r = G.old.find((q) => x - (q % G.cw) >= 0 && x - (q % G.cw) < 2 && y - Math.floor(q / G.cw) >= 0 && y - Math.floor(q / G.cw) < 2);
  if (r === undefined) return -1;
  const [i, j] = stiltAt(r);
  let who = -1;
  for (const u of S.bots) {
    if (u.dead || u.owner < 0 || BOTS[u.type].sea || aloft(u) || u.x < i || u.y < j || u.x >= i + 8 || u.y >= j + 8) continue;
    if (who >= 0 && foes(who, u.owner)) return -1;
    if (who < 0) who = u.owner;
  }
  return who;
}

/* ------------------------------------------------------------------ building decks, sea walls, and mending legs */

function stiltCost(job) { return job === STILT_JOB.LOW ? STILT.low.cost : job === STILT_JOB.HIGH ? STILT.high.cost : job === STILT_JOB.MEND ? STILT.mend.cost : STILT.wall.cost; }
/** What it costs player p to do `job` on cell c (raising a low deck: the difference). */
function stiltPrice(c, job) {
  if (job !== STILT_JOB.HIGH || S.stilt.k[c] !== 1) return { ...stiltCost(job) };
  const out = {};
  for (const g in STILT.high.cost) { const n = STILT.high.cost[g] - (STILT.low.cost[g] || 0); if (n > 0) out[g] = n; }
  return out;
}
/** Why player p can't do `job` on cell c ('' if it can). */
function stiltWhy(p, c, job) {
  const G = S.stilt, k = G.k[c], J = STILT_JOB;
  if (!Number.isInteger(c) || c < 0 || c >= G.k.length) return 'Outside the map.';
  const o = stiltOwn(c);
  if (job === J.LOW || job === J.HIGH) {
    if (k >= 3) return 'There is a platform here already.';
    if (k === job) return job === J.LOW ? 'There is a low deck here already.' : 'There is a raised deck here already.';
    if (k === 2) return 'A raised deck can\'t be lowered.';
    if (k && o !== p) return 'That deck isn\'t yours.';
    if (stiltTilt(c)) return 'This deck is falling. Repair its legs first.';
    if (stiltJob(c)) return stiltJob(c).owner === p ? 'Your Workers are already building here.' : 'A rival is building here.';
    if (!k) {
      if (!STILT_SIDE.some((_, d) => stiltFrom(p, stiltNext(c, d)))) return STILT_SIDE.some((_, d) => { const q = stiltNext(c, d); return q >= 0 && G.k[q] === 4; }) ? 'Your robots have to hold the abandoned platform first.' : 'A deck has to touch one of yours.';
    }
  } else if (job === J.MEND) {
    if (!stiltLegs(c) || o !== p) return 'That deck isn\'t yours.';
    if (G.leg[c] >= stiltLegs(c)) return 'Its legs are whole.';
    if (stiltJob(c, J.MEND)) return 'Your Workers are already repairing it.';
  } else {
    const d = job - J.WALL;
    if (!STILT_SIDE[d] || !k) return 'A sea wall goes on the side of a deck.';
    if (k !== 1) return 'Only low decks need a sea wall.';
    if (o !== p) return 'That deck isn\'t yours.';
    if (G.wl[c] & (1 << d)) return 'There is a sea wall here already.';
    const q = stiltNext(c, d);
    if (q >= 0 && G.k[q]) return 'A sea wall goes on a side that faces open water.';
    if (stiltJob(c)) return 'Your Workers are already building here.';
  }
  return stiltSite(p, c, job) < 0 ? 'Your Workers can\'t reach it.' : '';
}
/** Can a Worker of player p stand on tile t? */
function stiltFoot(p, t) { return walkable(t) && S.terrain[t] === T_GROUND && !S.bAt[t] && buildZones(p).has(S.zone[t]) && !(S.owner[t] >= 0 && foes(S.owner[t], p)); }
/** The tile a job on cell c is built on (its site): on the water beside a deck, else open deck; or -1. */
function stiltSite(p, c, job) {
  const fresh = !S.stilt.k[c], own = stiltTiles(c), L = getE(S.players[p].lander), cand = [];
  const beside = (t) => tfSides(t).some((u) => stiltFoot(p, u) && (fresh ? stiltCell(u) !== c && stiltFrom(p, stiltCell(u)) : stiltCell(u) === c));
  if (fresh) cand.push(...own);
  else for (let d = 0; d < 4; d++) {
    if (job >= STILT_JOB.WALL && job - STILT_JOB.WALL !== d) continue;
    for (const t of own) { const i = (t % S.W) + STILT_SIDE[d][0], j = ((t / S.W) | 0) + STILT_SIDE[d][1]; if (inMap(i, j) && stiltCell(tIdx(i, j)) !== c && S.terrain[tIdx(i, j)] === T_WATER) cand.push(tIdx(i, j)); }
  }
  const near = (list) => {
    let best = -1, bd = Infinity;
    for (const t of list) { if (S.bAt[t] || S.road[t] || S.plan[t] || (S.rail && S.rail[t]) || !beside(t)) continue; const d = L ? dist2(t % S.W, (t / S.W) | 0, L.x, L.y) : 0; if (d < bd) { bd = d; best = t; } }
    return best;
  };
  const at = near(cand);
  return at >= 0 || fresh || job >= STILT_JOB.WALL ? at : near(own.filter((t) => !S.res[t]));
}
/** The tile {x, y} the Worker of site b stands on: next to it, on a deck (siteWorkAt). The site itself if there is none now. */
function stiltStand(b) {
  const t = tIdx(b.x, b.y);
  for (const u of tfSides(t)) if (stiltFoot(b.owner, u)) return { x: u % S.W, y: (u / S.W) | 0 };
  return b;
}
/** Player p does `job` on cell c: '' or why not. */
function stiltBuild(p, c, job) {
  const why = stiltWhy(p, c, job);
  if (why) return why;
  if (!sitesLeft(p)) return OPEN_WHY;
  const t = stiltSite(p, c, job), b = addBuilding(p, 'deck', t % S.W, (t / S.W) | 0, false), T = job === STILT_JOB.LOW ? STILT.low : job === STILT_JOB.HIGH ? STILT.high : job === STILT_JOB.MEND ? STILT.mend : STILT.wall;
  b.dk = [c, job]; b.cost = stiltPrice(c, job); b.buildTime = T.time; b.fromStore = true;
  if (job === STILT_JOB.MEND) b.prio = 'high';
  queuePlan('b', b.id, p); settlePlans();
  markDirty(b.x, b.y);
  return '';
}
/** What site b is building, for a player. */
function stiltJobName(b) { const j = b.dk[1], J = STILT_JOB; return j === J.LOW ? 'Low Deck' : j === J.HIGH ? (S.stilt.k[b.dk[0]] === 1 ? 'Raising a Deck' : 'Raised Deck') : j === J.MEND ? 'Leg Repair' : 'Sea Wall'; }
/** A job is done (completeBuilding): the site goes, and the deck is there. */
function stiltBuilt(b) {
  const G = S.stilt, [c, job] = b.dk, p = b.owner, J = STILT_JOB, P = S.players[p], [x, y] = stiltMid(c);
  releaseBotsFrom(b, false);
  b.dead = true; b.gone = 1; // (finished, not lost: see noteGone)
  S.byId.delete(b.id); S.bAt[tIdx(b.x, b.y)] = 0; markDirty(b.x, b.y);
  if (isMe(p)) sfx('complete');
  if (job === J.MEND) {
    const q = stiltTilt(c);
    if (!stiltLegs(c)) return;
    G.leg[c] = q ? stiltLegs(c) / 2 : stiltLegs(c);
    if (q) { G.tilt.splice(G.tilt.indexOf(q), 1); P.stats.stiltSaved = (P.stats.stiltSaved || 0) + 1; postMsg(p, 'The deck is steady again.', x | 0, y | 0, 'good'); }
    return;
  }
  if (job >= J.WALL) { if (G.k[c] === 1) { G.wl[c] |= 1 << (job - J.WALL); P.stats.stiltWall = (P.stats.stiltWall || 0) + 1; stiltDirty(c); } return; }
  if (G.k[c] > job || G.k[c] >= 3) return;
  P.stats[job === J.LOW ? 'deckLow' : 'deckHigh'] = (P.stats[job === J.LOW ? 'deckLow' : 'deckHigh'] || 0) + 1;
  stiltSet(c, job, p);
  postMsg(p, job === J.LOW ? 'Low deck complete.' : 'Raised deck complete.', x | 0, y | 0, 'good');
}
function stiltDirty(c) { const [i, j] = stiltAt(c); for (let b = -1; b <= STILT.cell; b++) for (let a = -1; a <= STILT.cell; a++) if (inMap(i + a, j + b)) markDirty(i + a, j + b); }
/** Cell c becomes a deck of kind k (1 low, 2 raised), player p's. */
function stiltSet(c, k, p) {
  const G = S.stilt, fresh = !G.k[c];
  G.k[c] = k; G.o[c] = p; G.leg[c] = k === 1 ? STILT.low.legs : STILT.high.legs; G.hit[c] = -99;
  if (k === 2) G.wl[c] = 0;
  // A sea wall that faces it comes down, its Cement back in storage.
  for (let d = 0; d < 4; d++) { const q = stiltNext(c, d), m = 1 << ((d + 2) % 4); if (q >= 0 && G.wl[q] & m) { G.wl[q] &= ~m; const s = nearestStoreTo(p, ...stiltMid(q)); if (s) bump(s.stock, 'cement', STILT.wall.cost.cement); stiltDirty(q); } }
  if (fresh) {
    const tiles = stiltTiles(c);
    for (const t of tiles) {
      S.terrain[t] = T_GROUND; S.fert[t] = 0; if (S.decor) S.decor[t] = 0;
      const q = G.bed[t];
      if (q) { S.res[t] = q[0]; S.amt[t] = q[1]; if (S.grow) S.grow[t] = 1; delete G.bed[t]; }
    }
    terrainChanged();
    for (const u of S.bots) { // (ships in the way sail clear)
      if (u.dead || u.inside || !BOTS[u.type].sea) continue;
      const at = tIdx(Math.floor(u.x), Math.floor(u.y));
      if (tiles.includes(at)) { const to = nearestTile(at, (v) => S.terrain[v] === T_WATER); if (to >= 0) moveOff(u, to, 0); }
      else if (u.path && u.path.slice(u.pi).some((v) => tiles.includes(v))) dropPath(u);
    }
  }
  stiltDirty(c);
}

/* ------------------------------------------------------------------ what goes where */

/** Why building `type` can't be built on this map at all ('' if it can): spaceOff. */
function stiltOff(type) {
  const d = BDEFS[type];
  if (d.earthwork || d.t2 || d.wpump || d.sluice || d.saphead || d.sapexit || d.portal || d.seamdrill || d.seedmast || d.rsv || d.lvl || d.ramp || d.deepcore) return `No ${d.name} on this map: there is no land.`;
  if (d.terminal) return 'No Trade Posts on this map.';
  if (d.sea && type !== 'subpen' && type !== 'torpturret') return `No ${d.name} on this map.`;
  return '';
}
/** Why `type` can't go on tile t ('' if it can): canPlace. */
function stiltPlaceWhy(type, t) {
  const G = S.stilt, c = stiltCell(t);
  if (type === 'deck') return 'Pick Low Deck or Raised Deck on the Decks tab.';
  if (S.terrain[t] === T_WATER) return 'Open water: build a deck here first.';
  if (stiltTilt(c)) return 'This deck is falling. Repair its legs first.';
  if (BDEFS[type].port && G.k[c] !== 1) return 'A Port goes on a low deck, beside open water.';
  if (type === 'subpen' && G.k[c] !== 1) return 'A Sub Pen goes on a low deck.';
  return '';
}
/** Can a Ferry land robots on tile t: a low deck (landingBlocked)? */
function stiltBeach(t) { return S.stilt.k[stiltCell(t)] === 1; }

/* ------------------------------------------------------------------ waves */

/** Does the next wave (or one from side d) leave cell c dry: a raised deck or platform, or behind a sea wall? */
function stiltDry(c, d) {
  const G = S.stilt;
  if (d === undefined) d = G.wv.dir;
  if (G.k[c] > 1) return true;
  if (!G.k[c]) return false;
  for (let n = 0, q = c; n <= STILT.lee && q >= 0 && G.k[q]; n++, q = stiltNext(q, d)) if (G.wl[q] & (1 << d)) return true;
  return false;
}
/** Is robot u out where the next wave hits it: on a low deck that isn't dry, or on a bridge? */
function stiltWet(u) {
  if (u.dead || u.inside || u.owner < 0 || u.dropping || u.trr || u.tcr || BOTS[u.type].sea || BOTS[u.type].rail || BOTS[u.type].air || BOTS[u.type].craft) return false;
  return !stiltDry(stiltOf(u.x, u.y));
}
/** Is a wave on its way (announced), or rolling? */
function stiltWaveOn() { const w = S.stilt.wv; return !!w.said; }
/** How far across the map the wave has come, in cells from the side it comes from (below 0: not here yet). */
function stiltFront() { const w = S.stilt.wv; return ((S.time - w.at) * STILT.wave.speed) / STILT.cell; }
function stiltAll(text, kind, x, y) { for (const P of S.players) if (!P.absent && !P.out) { const L = getE(P.lander); postMsg(P.id, text, x ?? (L ? L.x : S.W >> 1), y ?? (L ? L.y : S.H >> 1), kind); } }
function stiltWaveTick() {
  const G = S.stilt, w = G.wv, V = STILT.wave, span = w.dir % 2 ? G.cw : G.ch;
  if (!w.said) {
    // (None in a calm, nor while one is called: it waits.)
    if (stiltCalm() || (G.calm.said && w.at < G.calm.at + STILT.calm.lasts + V.warn && w.at > G.calm.at - 5)) w.at = Math.max(w.at, G.calm.at + STILT.calm.lasts + V.warn);
    if (S.time < w.at - V.warn) return;
    w.said = 1; w.n++;
    stiltAll(`A giant wave comes from the ${STILT_FROM[w.dir]} in ${V.warn} seconds. Move robots off low decks, or press Take Cover.`, 'bad');
    for (const P of S.players) if (isMe(P.id)) sfx('alert');
    return;
  }
  const f = Math.floor(stiltFront());
  while (w.done <= f && w.done < span) stiltWash(w.done++);
  if (w.done < span) return;
  Object.assign(w, { said: 0, done: 0, at: S.time + V.gap[0] + stiltRoll(V.gap[1] - V.gap[0] + 1), dir: stiltRoll(4) });
}
/** The wave reaches line n of cells from the side it comes from. */
function stiltWash(n) {
  const G = S.stilt, w = G.wv, V = STILT.wave, d = w.dir, [dx, dy] = STILT_SIDE[(d + 2) % 4], lost = {}, swept = {};
  const line = (c) => { const x = c % G.cw, y = Math.floor(c / G.cw); return d === 0 ? y : d === 1 ? G.cw - 1 - x : d === 2 ? G.ch - 1 - y : x; };
  const here = [];
  for (const u of S.bots) { if (u.dead || u.inside || u.wvN === w.n || line(stiltOf(u.x, u.y)) !== n) continue; if (stiltWet(u) || (BOTS[u.type].sea && !u.under)) here.push(u); }
  // (Those farthest along first, so no one is in another's way.)
  here.sort((a, b) => (b.x - a.x) * dx + (b.y - a.y) * dy || a.id - b.id);
  for (const u of here) {
    u.wvN = w.n;
    if (BOTS[u.type].sea) { damageBot(u, V.ship, undefined, undefined, true); continue; }
    let i = Math.floor(u.x), j = Math.floor(u.y), over = S.terrain[tIdx(i, j)] === T_WATER;
    for (let s = 0; s < V.push && !over; s++) {
      const a = i + dx, b = j + dy;
      if (!inMap(a, b)) { over = true; break; }
      const t = tIdx(a, b), k = G.k[stiltCell(t)];
      if (k > 1 || S.bAt[t]) break; // (against a raised deck's side, or a building)
      if (!k) { over = !(G.wl[stiltOf(i, j)] & (1 << ((d + 2) % 4))); break; } // (a sea wall on the far side stops it)
      i = a; j = b;
    }
    const p = u.owner;
    swept[p] = (swept[p] || 0) + 1;
    addFx('splash', u.x, u.y, { r: 0.6, life: 1.2, seed: (u.id * 0.37) % 1 });
    if (over) { lost[p] = lost[p] || [0, i, j]; lost[p][0]++; killBot(u, true); continue; }
    u.x = i + 0.5; u.y = j + 0.5;
    if (isArmy(u)) { u.path = null; u.vel = 0; } else dropPath(u);
    damageBot(u, u.maxHp * V.hurt, undefined, undefined, true);
  }
  for (const b of S.buildings.slice()) {
    if (b.dead || b.owner < 0 || line(stiltOf(b.x, b.y)) !== n || G.k[stiltOf(b.x, b.y)] !== 1 || stiltDry(stiltOf(b.x, b.y), d)) continue;
    b.armor -= V.bld; b.lastHit = S.time;
    if (captureOnly(b)) b.armor = Math.max(1, b.armor);
    else if (b.armor <= 0) { postMsg(b.owner, `The wave destroyed your ${BDEFS[b.type].name}.`, b.x, b.y, 'lost'); destroyBuilding(b, true); }
  }
  for (const p in swept) { const P = S.players[p]; if (P) { P.stats.waveHit = (P.stats.waveHit || 0) + swept[p]; if (lost[p]) { P.stats.waveLost = (P.stats.waveLost || 0) + lost[p][0]; postMsg(+p, `The wave washed ${lost[p][0] === 1 ? 'a robot' : `${lost[p][0]} robots`} into the sea.`, lost[p][1], lost[p][2], 'lost'); } } }
  for (let c = 0; c < G.k.length; c++) if (line(c) === n && G.k[c] === 1) { const [x, y] = stiltMid(c); addFx('splash', x, y, { r: 1.4, life: 1.6, seed: (c * 0.31) % 1 }); if (c % 3 === 0) sfx('splash', x, y); }
}
/** Take Cover: player p's robots out on wet decks go to the nearest dry one. { n, why }. */
function stiltCover(p) {
  const w = S.stilt.wv;
  if (!w.said) return { n: 0, why: 'No wave is coming.' };
  const groups = new Map(), full = {}, wet = S.bots.filter((u) => u.owner === p && stiltWet(u));
  const r = Math.min(3, Math.ceil((Math.sqrt(wet.filter(isArmy).length) + 1) / 2)); // (an army stands spread out round the spot it's sent to: dry all round)
  const deep = (t) => { const i = t % S.W, j = (t / S.W) | 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (!inMap(i + a, j + b) || !stiltDry(stiltCell(tIdx(i + a, j + b)))) return false; return true; };
  let n = 0, out = 0;
  for (const u of wet) {
    out++;
    const z = S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))];
    const at = tIdx(Math.floor(u.x), Math.floor(u.y)), ok = (t) => S.terrain[t] === T_GROUND && walkable(t) && !S.bAt[t] && S.zone[t] === z && stiltDry(stiltCell(t)) && (full[t] || 0) < 3;
    let to = isArmy(u) ? nearestTile(at, (t) => ok(t) && deep(t)) : -1;
    if (to < 0) to = nearestTile(at, ok);
    if (to < 0) continue;
    if (isArmy(u)) { const c = stiltCell(to), g = groups.get(c) || [to, []]; g[1].push(u.id); groups.set(c, g); n++; continue; }
    full[to] = (full[to] || 0) + 1;
    if (u.task && u.task.type === 'cover') { n++; continue; }
    cancelTask(u); u.task = null; u.path = null;
    if (goTo(u, to % S.W, (to / S.W) | 0)) { u.task = { type: 'cover' }; u.shyUntil = Math.max(u.shyUntil || 0, stiltPast(stiltOf(u.x, u.y))); n++; }
  }
  for (const [to, ids] of groups.values()) orderMove(p, ids, to % S.W, (to / S.W) | 0, {});
  if (n && S.players[p].stats) S.players[p].stats.waveCover = (S.players[p].stats.waveCover || 0) + 1;
  return { n, why: n ? '' : out ? 'There is no dry deck they can walk to.' : 'All your robots are safe.' };
}
/** When the wave will have passed cell c. */
function stiltPast(c) { const G = S.stilt, w = G.wv, x = c % G.cw, y = Math.floor(c / G.cw), n = w.dir === 0 ? y : w.dir === 1 ? G.cw - 1 - x : w.dir === 2 ? G.ch - 1 - y : x; return w.at + ((n + 2) * STILT.cell) / STILT.wave.speed; }

/* ------------------------------------------------------------------ legs */

/** Why player p can't shoot at the legs of the deck on cell c ('' if it can). */
function stiltLegWhy(p, c) {
  const G = S.stilt;
  if (!Number.isInteger(c) || c < 0 || c >= G.k.length || !G.k[c]) return 'There is no deck here.';
  if (!stiltLegs(c)) return 'Home and abandoned platforms never fall.';
  const o = stiltOwn(c);
  if (o >= 0 && !foes(o, p)) return 'That deck is on your side.';
  return stiltTilt(c) ? 'This deck is already falling.' : '';
}
/** The legs of the deck on cell c take `dmg` from player `by`. */
function stiltHurt(c, dmg, by) {
  const G = S.stilt, full = stiltLegs(c);
  if (!full || stiltTilt(c)) return false;
  const o = stiltOwn(c), [x, y] = stiltMid(c), P = o >= 0 ? S.players[o] : null;
  G.leg[c] = Math.max(0, G.leg[c] - dmg); G.hit[c] = S.time;
  if (P && by >= 0) (P.hitBy = P.hitBy || {})[by] = S.time;
  if (G.leg[c] <= 0) {
    G.tilt.push([c, S.time + STILT.tip, by]);
    if (P) { postMsg(o, `A deck is falling in ${STILT.tip} seconds. Move everything off it, or have a Worker repair its legs.`, x | 0, y | 0, 'bad'); if (isMe(o)) sfx('alert'); }
    if (by >= 0) postMsg(by, 'An enemy deck is falling.', x | 0, y | 0, 'good');
    sfx('decktip', x, y);
    if (P && !stiltJob(c, STILT_JOB.MEND)) stiltBuild(o, c, STILT_JOB.MEND);
  } else if (P && S.time - (P.legMsgT ?? -99) > 15) { P.legMsgT = S.time; postMsg(o, 'The legs of one of your decks are under fire.', x | 0, y | 0, 'bad'); }
  return true;
}
/** The deck on cell c falls into the sea, with all that is on it. */
function stiltFall(c, by) {
  const G = S.stilt, o = stiltOwn(c), [x, y] = stiltMid(c), tiles = new Set(stiltTiles(c)), P = o >= 0 ? S.players[o] : null;
  let bots = 0, blds = 0;
  for (const b of S.buildings.slice()) {
    if (b.dead) continue;
    if (b.dk && b.dk[0] === c) { destroyBuilding(b, true, true); continue; }
    if (![...tiles].some((t) => S.bAt[t] === b.id)) continue;
    if (b.owner === o && b.built) blds++;
    destroyBuilding(b, true);
  }
  for (const u of S.bots.slice()) {
    if (u.dead || u.inside || BOTS[u.type].sea || aloft(u) || (BOTS[u.type].air && u.flight) || !tiles.has(tIdx(Math.floor(u.x), Math.floor(u.y)))) continue;
    if (u.owner === o) bots++;
    killBot(u, true);
  }
  for (const t of tiles) {
    if (S.road[t]) removeRoad(o, t % S.W, (t / S.W) | 0, false);
    if (S.plan[t]) cancelPlan(t);
    if (S.rail && S.rail[t]) wreckRail(t, o, 'A deck fell with your railway');
    if (S.railPlan && S.railPlan[t]) dropWayPlans('railPlan', t);
    if (S.pipe && (S.pipe[t] || S.pipePlan[t])) { setPipe(t, 0); dropWayPlans('pipePlan', t); }
    if (S.clr && S.clr[t]) setClr(t, -1);
    if (S.res[t] === R_ORE || S.res[t] === R_CRYSTAL || S.res[t] === R_BOULDER || S.res[t] === R_OIL) G.bed[t] = [S.res[t], S.amt[t]];
    S.res[t] = R_NONE; S.amt[t] = 0; S.resRes[t] = 0; S.terrain[t] = T_WATER;
    if (S.decor) S.decor[t] = 0;
  }
  if (S.loot) S.loot = S.loot.filter((l) => !tiles.has(tIdx(l.x, l.y)));
  const kind = G.k[c];
  G.k[c] = 0; G.o[c] = -1; G.leg[c] = 0; G.wl[c] = 0; G.fell++;
  G.tilt = G.tilt.filter((q) => q[0] !== c);
  stiltDirty(c);
  terrainChanged();
  for (const u of S.bots) if (!u.dead && u.path && !BOTS[u.type].sea && !BOTS[u.type].air && u.path.slice(u.pi).some((t) => tiles.has(t))) {
    const g = u.path[u.path.length - 1];
    if (isArmy(u)) u.path = null; else if (!goTo(u, g % S.W, (g / S.W) | 0)) dropPath(u);
  }
  addFx('deckfall', x, y, { life: 3, seed: c % 97, kind });
  sfx('deckfall', x, y);
  if (P) { P.stats.deckLost = (P.stats.deckLost || 0) + 1; postMsg(o, `A deck fell into the sea${blds || bots ? ` with ${[blds ? `${blds} building${blds > 1 ? 's' : ''}` : '', bots ? `${bots} robot${bots > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ')}` : ''}.`, x | 0, y | 0, 'lost'); }
  if (by >= 0 && S.players[by] && by !== o) { const st = S.players[by].stats; st.deckCut = (st.deckCut || 0) + 1; postMsg(by, `The enemy deck fell into the sea${blds ? ` with ${blds} building${blds > 1 ? 's' : ''}` : ''}.`, x | 0, y | 0, 'good'); }
}
/** The guns that shoot at legs: Destroyers (sent there, task 'nlegs'), Mortar Pits in range (b.iceT, a tile). { n, why }. */
function stiltLegsOrder(p, ids, c) {
  const no = stiltLegWhy(p, c);
  if (no) return { n: 0, why: no };
  let n = 0, why = '';
  for (const id of new Set(ids)) {
    const e = getE(id);
    if (!e || e.dead || e.owner !== p) continue;
    if (e.ent === 'b') { if (!BDEFS[e.type].mortar) continue; const [x, y] = stiltMid(c), t = tIdx(x | 0, y | 0), w = saltPitWhy(e, t); if (w) { why = w; continue; } clearFocus(e); e.iceT = t; n++; continue; }
    if (e.type === 'pike') { e.quiet = 0; e.task = { type: 'nlegs', c }; n++; continue; }
    if (!isWarship(e)) continue;
    e.task = { type: 'nlegs', c }; e.navT = undefined; e.path = null;
    if (e.inside) { const b = getE(e.inside); if (b) { e.x = b.x + 0.5; e.y = b.y + 0.5; } }
    n++;
  }
  return n ? { n, why: '' } : { n, why: why || 'Only Destroyers, Pikes and Mortar Pits can shoot at a deck\'s legs.' };
}
/** Destroyer u at its order to cut the legs under cell t.c (updateDestroyer): it sails into range and fires till the deck tips. */
function stiltShip(u, t, dt) {
  if (stiltLegWhy(u.owner, t.c)) { u.task = { type: 'nhold', i: Math.floor(u.x), j: Math.floor(u.y) }; return; }
  const [x, y] = stiltMid(t.c), R = STILT.legs.range, d = dist(u.x, u.y, x, y), D = DESTROYER;
  if (d > R) {
    if (S.tick % 10 === u.id % 10 || !u.path) { const s = navalSpot(u, x, y, R - 0.6); if (s < 0) { if (!u.path) { u.task = { type: 'nhold', i: Math.floor(u.x), j: Math.floor(u.y) }; postMsg(u.owner, 'The Destroyer can\'t get within reach of that deck.', x | 0, y | 0, 'warn'); } } else navalGo(u, s); }
    return;
  }
  navalStop(u);
  const want = datan2(y - u.y, x - u.x), diff = wrapAngle(want - (u.aim ?? u.face ?? 0));
  u.aim = wrapAngle((u.aim ?? u.face ?? 0) + clamp(diff, -D.gun.turn * dt, D.gun.turn * dt));
  if (u.cd > 0 || Math.abs(diff) > 0.25 || dMag(u) <= 0) return;
  u.mag = dMag(u) - 1; u.cd = D.gun.reload; u.shotAt = S.time;
  S.missiles.push({ owner: u.owner, nshell: 1, from: u.id, tgt: 0, legs: t.c, t: 0, dur: D.gun.flight + d * 0.02, x0: u.x + dcos(u.aim) * 0.35, y0: u.y + dsin(u.aim) * 0.35, x1: x, y1: y });
  addFx('muzzle', u.x + dcos(u.aim) * 0.35, u.y + dsin(u.aim) * 0.35, { a: want, color: '#ffe2a8', life: 0.14 });
  sfx('shot', u.x, u.y);
}
/** Why torpedoes can do nothing to e ('' if they can): they hit ships, submarines, and the legs of the deck a building stands on. */
function stiltTorpWhy(e) {
  if (e.ent !== 'b') return BOTS[e.type].sea || subUp(e) ? '' : 'Torpedoes only hit ships and the legs of decks.';
  return stiltLegs(stiltOf(e.x, e.y)) ? '' : 'Home and abandoned platforms never fall. Torpedoes can\'t hurt what is on them.';
}
/** A torpedo gets there (torpHit). */
function stiltTorp(m, e) {
  addFx('torphit', m.x1, m.y1, { life: 0.9, seed: (m.x1 * 7.1 + m.y1 * 3.3) % 1 });
  sfx('torphit', m.x1, m.y1);
  if (m.k === 5) { stiltHurt(stiltOf(m.x1, m.y1), STILT.legs.sub, m.o); return; }
  if (!e || e.dead || e.owner < 0 || !foes(e.owner, m.o) || e.inside || stiltTorpWhy(e)) return;
  if (e.ent === 'b') stiltHurt(stiltOf(e.x, e.y), STILT.legs.sub, m.o);
  else if (BOTS[e.type].sub) craftHit(e, m.k === 2 ? SUB.turret.dmg : SUB.pike.sub, m.o, m.x0, m.y0);
  else damageBot(e, SUB.pike.sub, undefined, undefined, true);
}
/** Pike u at its order to cut the legs under cell T.c (pikeTick): where it hangs. False once there is nothing to do. */
function stiltPike(u, T) {
  if (stiltLegWhy(u.owner, T.c)) return false;
  const [x, y] = stiltMid(T.c), F = u.sf;
  if (T.a === undefined) T.a = wrapAngle(datan2(u.y - y, u.x - x) + ((u.id % 5) - 2) * 0.13);
  const tx = clamp(x + dcos(T.a) * SUB.pike.hold, 0.5, S.W - 0.5), ty = clamp(y + dsin(T.a) * SUB.pike.hold, 0.5, S.H - 0.5);
  if (dist2(u.x, u.y, tx, ty) > 0.36) { F.tx = tx; F.ty = ty; if (F.ph === 'hold') F.ph = 'go'; }
  F.land = false; F.pad = 0;
  if (F.ph === 'down') F.ph = 'up';
  return true;
}
/** ...and it fires, once it is there and its nose is round. */
function stiltPikeFire(u, T, dt) {
  const [x, y] = stiltMid(T.c);
  if (u.sf.ph !== 'hold' || dist2(u.x, u.y, x, y) > sq(SUB.pike.range + 1)) return;
  const off = wrapAngle(datan2(y - u.y, x - u.x) - (u.face || 0));
  u.face = wrapAngle((u.face || 0) + clamp(off, -SPACE.turn * dt, SPACE.turn * dt));
  if (u.cd > 0 || Math.abs(off) > 0.3) return;
  u.cd = SUB.pike.reload; u.torp--;
  const x0 = u.x + dcos(u.face) * 0.7, y0 = u.y + dsin(u.face) * 0.7;
  seaState().tp.push({ k: 5, o: u.owner, from: u.id, tgt: 0, t: 0, dur: Math.max(0.15, dist(x0, y0, x, y) / SUB.pike.run), x0, y0, x1: x, y1: y });
  sfx('torpfire', x0, y0);
}
/** A message about a submarine, which the shared code calls a spacecraft (postMsg). */
function stiltWords(s) { return typeof s === 'string' && /Gunship|Launch Pad|spacecraft|its pad|The pad/.test(s) ? seaWords(s) : s; }
/** A shell aimed at legs lands (navalImpact, shellImpact). */
function stiltShell(m) {
  addFx('splash', m.x1, m.y1, { r: 0.7, life: 1.2, seed: (m.x1 * 7.1 + m.y1 * 3.3) % 1 });
  blastFx(m.x1, m.y1, 0.5, { small: true }); sfx('shellhit', m.x1, m.y1);
  stiltHurt(m.legs, m.nshell ? STILT.legs.ship : STILT.legs.shell, m.owner);
}
/** A bomb lands at (x, y) (bombImpact): it hurts the legs of a foe's deck under it. */
function stiltBomb(x, y, by) { const c = stiltOf(x, y), o = stiltOwn(c); if (stiltLegs(c) && !(o >= 0 && !foes(o, by))) stiltHurt(c, STILT.legs.bomb, by); }
/** Mortar Pit b, told to shoot a deck's legs (b.iceT): true if that is what it does (updateMortar). */
function stiltMortar(b, def) {
  const t = b.iceT, c = stiltCell(t);
  if (b.focus || stiltLegWhy(b.owner, c) || saltPitWhy(b, t)) { delete b.iceT; return false; }
  const m = def.mortar, cx = b.x + 0.5, cy = b.y + 0.5, [x, y] = stiltMid(c);
  if (!(b.shells > 0)) {
    if (!((b.stock.ammo || 0) > 0)) { b.status = 'No Ammo for shells: haulers bring it from storage'; b.cd = 1; return true; }
    bump(b.stock, 'ammo', -1); usedGood(b.owner, 'ammo', 1); b.shells = m.shells;
  }
  b.shells--; b.cd = m.reload * auraRate(b); b.aim = datan2(y - cy, x - cx); b.flash = S.time; b.working = true; b.status = 'Shooting at a deck\'s legs';
  S.missiles.push({ owner: b.owner, from: b.id, shell: true, legs: c, t: 0, dur: m.flight, x0: cx, y0: cy, x1: x, y1: y });
  addFx('muzzle', cx + dcos(b.aim) * 0.2, cy + dsin(b.aim) * 0.2 - 0.35, { a: -Math.PI / 2, color: '#ffd27a', life: 0.12, big: true });
  sfx('thump', cx, cy);
  return true;
}
/** Every second: decks whose time is up fall, and legs left alone are mended. */
function stiltLegTick() {
  const G = S.stilt;
  for (const q of G.tilt.slice()) if (S.time >= q[1]) stiltFall(q[0], q[2]);
  if (S.tick % 30 !== 13) return;
  for (let c = 0; c < G.k.length; c++) {
    if (!stiltLegs(c) || G.leg[c] >= stiltLegs(c) || stiltTilt(c) || S.time - G.hit[c] < STILT.mend.after) continue;
    const o = stiltOwn(c);
    if (o >= 0 && !S.players[o].out && !stiltJob(c)) stiltBuild(o, c, STILT_JOB.MEND);
  }
}

/* ------------------------------------------------------------------ lightning, and calm spells */

/** How tall a building stands, for the lightning. */
const STILT_TALL = { rod: 20, reactor: 6, refinery: 5, smelter: 5, foundry: 5, lander: 4, keep: 4, armory: 4, fab: 4, platemill: 4, machineshop: 4, munitions: 4, lab: 4, port: 4, kiln: 3, tarworks: 3, barracks: 3, generator: 3, outpost: 3, mast: 6 };
function stiltTall(b) { const d = BDEFS[b.type]; return d.mega ? 8 : STILT_TALL[b.type] || (d.barrier || d.glass ? 0 : 1); }
/** Is it calm now? */
function stiltCalm() { const c = S.stilt.calm; return S.time >= c.at && S.time < c.at + STILT.calm.lasts; }
/** How fast aircraft fly now. */
function stiltAir() { return stiltCalm() ? 1 : STILT.air; }
function stiltSkyTick() {
  const G = S.stilt, B = STILT.bolt, K = STILT.calm, q = G.calm;
  if (!q.said && S.time >= q.at - K.warn) { q.said = 1; stiltAll(`The storm stops in ${K.warn} seconds, for ${K.lasts} seconds. Aircraft fly at full speed then.`, 'info'); }
  if (S.time >= q.at + K.lasts) { q.at = S.time + K.gap; q.said = 0; q.n++; stiltAll('The storm is back.', 'info'); }
  if (S.time < G.bolt.at) return;
  G.bolt.at = S.time + B.gap[0] + stiltRoll(B.gap[1] - B.gap[0] + 1);
  if (!stiltCalm()) stiltStrike();
}
/** Lightning strikes: near one building picked at random, the tallest one about, or a Lightning Rod that covers it. */
function stiltStrike() {
  const G = S.stilt, B = STILT.bolt, all = S.buildings.filter((b) => !b.dead && b.built && b.owner >= 0 && stiltTall(b) > 0);
  if (!all.length) return null;
  const a = all[stiltRoll(all.length)], tall = (l) => l.sort((p, q) => stiltTall(q) - stiltTall(p) || dist2(p.x, p.y, a.x, a.y) - dist2(q.x, q.y, a.x, a.y) || p.id - q.id)[0];
  const hit = tall(all.filter((b) => dist2(b.x, b.y, a.x, a.y) <= B.reach * B.reach)), rod = all.filter((b) => b.type === 'rod' && dist2(b.x, b.y, hit.x, hit.y) <= B.rod * B.rod).sort((p, q) => dist2(p.x, p.y, hit.x, hit.y) - dist2(q.x, q.y, hit.x, hit.y) || p.id - q.id)[0];
  const b = rod || hit;
  G.bolt.n++; G.bolt.b = b.id; G.bolt.t = S.time;
  addFx('skybolt', b.x + 0.5, b.y + 0.5, { life: 0.7, seed: G.bolt.n % 97 });
  sfx('skybolt', b.x, b.y);
  const P = S.players[b.owner];
  if (rod) { b.rodT = S.time + B.surge; if (P) P.stats.rodHit = (P.stats.rodHit || 0) + 1; return b; }
  b.zapT = S.time + B.off;
  if (P) { P.stats.zapHit = (P.stats.zapHit || 0) + 1; if (S.time - (P.zapMsgT ?? -999) > 60) { P.zapMsgT = S.time; postMsg(b.owner, `Lightning struck your ${BDEFS[b.type].name}: it is off for ${B.off} seconds. A Lightning Rod within ${B.rod} tiles takes the strikes instead.`, b.x, b.y, 'bad'); } }
  return b;
}
/** Building b was struck and is off (updateBuilding): true, and it says so. */
function stiltIdle(b) { if (!(b.zapT > S.time)) return false; b.working = false; b.status = `Struck by lightning: back on in ${Math.ceil(b.zapT - S.time)} s`; return true; }
/** How fast building b works: factories near a Lightning Rod that was just struck are quicker. */
function stiltSpeed(b) {
  if (!BDEFS[b.type].make) return 1;
  const B = STILT.bolt;
  for (const r of stiltRods()) if (r.rodT > S.time && dist2(r.x, r.y, b.x, b.y) <= B.near * B.near) return B.boost;
  return 1;
}
const _stilt = { of: null, tick: -1, rods: [] };
function stiltRods() { if (_stilt.of !== S.stilt || _stilt.tick !== S.tick) { _stilt.of = S.stilt; _stilt.tick = S.tick; _stilt.rods = S.buildings.filter((b) => !b.dead && b.built && b.type === 'rod'); } return _stilt.rods; }

/* ------------------------------------------------------------------ each tick; the check of a multiplayer game, and of a save */

function stiltTick(dt) {
  torpTick(dt);
  stiltWaveTick();
  stiltLegTick();
  if (S.tick % 5 === 2) stiltSkyTick();
}
/** Stormhold, for hashState. */
function stiltHash(int, num) {
  const G = S.stilt, w = G.wv;
  int(-117); int(G.n); int(G.fell); int(w.n); int(w.dir); int(w.said); int(w.done); num(w.at); int(G.bolt.n); num(G.bolt.at); num(G.calm.at);
  for (let c = 0; c < G.k.length; c++) if (G.k[c]) { int(c * 8 + G.k[c]); int(G.o[c]); num(G.leg[c]); int(G.wl[c]); }
  for (const q of G.tilt) { int(q[0]); num(q[1]); int(q[2]); }
  let n = 0, a = 0; for (const t in G.bed) { n++; a += G.bed[t][1]; } int(n); int(a);
  stiltAiHash(int, num);
  for (const b of S.buildings) if (!b.dead) { if (b.dk) { int(b.id); int(b.dk[0]); int(b.dk[1]); } if (b.iceT !== undefined) { int(b.id); int(b.iceT); } if (b.zapT) num(b.zapT); if (b.rodT) num(b.rodT); }
}
/** A save's Stormhold (deserializeGame): it is whole, and only on its own map. */
function stiltCheckSave(o, bad) {
  const G = o.stilt, on = !!(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).stilts;
  stiltAiCheckSave(o, bad);
  if (!on) { if (G != null) bad(); return; }
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z, num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z, obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), N = o.W * o.H, T = 1e9;
  if (!obj(G) || G.v !== STILT.ver || !int(G.cw, 1, 99) || !int(G.ch, 1, 99) || G.cw * STILT.cell !== o.W || G.ch * STILT.cell !== o.H) { bad(); return; }
  const n = G.cw * G.ch, cell = (c) => int(c, 0, n - 1), who = (p) => int(p, -1, o.players.length - 1), list = (l, f) => Array.isArray(l) && l.length === n && l.every(f);
  if (!list(G.k, (v) => int(v, 0, 4)) || !list(G.o, who) || !list(G.leg, (v) => num(v, 0, STILT.high.legs)) || !list(G.hit, (v) => num(v, -99, T)) || !list(G.wl, (v) => int(v, 0, 15))) bad();
  if (!int(G.n, 0, T) || !int(G.fell, 0, T) || !Array.isArray(G.old) || G.old.length > 9 || !G.old.every(cell) || !obj(G.bed)) bad();
  for (const t in G.bed) if (!int(+t, 0, N - 1) || !Array.isArray(G.bed[t]) || G.bed[t].length !== 2 || !RES[G.bed[t][0]] || !int(G.bed[t][1], 0, 255)) bad();
  if (!Array.isArray(G.tilt) || G.tilt.length > n || !G.tilt.every((q) => Array.isArray(q) && q.length === 3 && cell(q[0]) && num(q[1], 0, T) && who(q[2]))) bad();
  const w = G.wv, b = G.bolt, q = G.calm;
  if (!obj(w) || !int(w.n, 0, T) || !num(w.at, 0, T) || !int(w.dir, 0, 3) || !int(w.said, 0, 1) || !int(w.done, 0, 99) || !obj(b) || !int(b.n, 0, T) || !num(b.at, 0, T) || !obj(q) || !num(q.at, 0, T) || !int(q.said, 0, 1) || !int(q.n, 0, T)) bad();
  for (const e of o.buildings || []) {
    if (!e) continue;
    if ((e.type === 'deck') !== (e.dk !== undefined) || (e.dk !== undefined && (!Array.isArray(e.dk) || e.dk.length !== 2 || !cell(e.dk[0]) || !int(e.dk[1], 1, 7)))) bad();
    if (e.iceT !== undefined && !int(e.iceT, 0, N - 1)) bad();
    for (const v of [e.zapT, e.rodT]) if (v !== undefined && !num(v, 0, T)) bad();
  }
  const L = o.sea == null ? [] : o.sea.tp;
  if (!Array.isArray(L) || L.length > 2000 || !L.every((m) => m && [1, 2, 5].includes(m.k) && int(m.o, 0, o.players.length - 1) && Number.isSafeInteger(m.tgt) && Number.isSafeInteger(m.from) && num(m.t, 0, 60) && num(m.dur, 0.01, 600) && num(m.x0, -9, 999) && num(m.y0, -9, 999) && num(m.x1, 0, o.W - 0.001) && num(m.y1, 0, o.H - 0.001))) bad();
  for (const u of o.bots || []) if (u && ((u.torp != null && !int(u.torp, 0, SUB.pike.tubes)) || (u.quiet != null && !num(u.quiet, 0, T)) || (u.ldT != null && !num(u.ldT, 0, 60)) || (u.rl != null && u.rl !== 0 && u.rl !== 1))) bad();
  for (const u of o.bots || []) if (u && ((u.wvN !== undefined && !int(u.wvN, 0, T)) || (u.task && u.task.type === 'nlegs' && !cell(u.task.c)) || (u.task && u.task.re && u.task.re.type === 'nlegs' && !cell(u.task.re.c)))) bad();
}

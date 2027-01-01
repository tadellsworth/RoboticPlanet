'use strict';
/*
 * Territories (a Victory: VICTORY.territories in defs.js). The planet is split into named territories, each with one of
 * the Pathfinder's old relay masts near its middle. Army robots standing by a mast take the territory; hold TERR.share of
 * them for TERR.hold seconds and the planet is yours. Everything about it is in this file: the numbers (TERR), the layout
 * (ttyPlace), the rules (ttyTick, ttyClock), how a computer colony plays it (ttyAi), its save check and fingerprint, and
 * what the player sees of it (the map, the minimap, the card at the top, a mast's panel, the messages).
 *
 * State: S.terr (only in a game with this Victory; every other game has none, and nothing here runs) = {
 *   m     the masts: { id (1..), n (its name: TERR_NAMES), x, y (its tile), o (the colony holding it, -1 no one), by (who
 *         is taking it, -1 no one), c (seconds of that done), t (when it last changed hands), w (contested now: 1),
 *         h (the colony whose home it is, -1 none) }
 *   map   whose land each tile is, run by run: [how many tiles, which mast (index), ...], row by row (ttyMap unpacks it)
 *   clk   each side's winning clock (seconds; by team number: teamOf)
 *   lead  the side whose clock is running, -1 none; wn  the last warning given of it
 *   pay   seconds since the last bonus; on  1 once the clocks can run (TERR.online)
 *   sup   Supply lines (SUP, below; not in games from before them)
 *   post  1: whoever holds a mast may build an Outpost by it (ttyPost). A game from before that rule (a save, a replay) has none and plays as it did
 * }
 * P.tty (a computer colony's bands: ttyAi).
 */

/**
 * The numbers.
 *   share    of the territories a side must hold for its clock to run (to the nearest whole one, always more than half: ttyNeed), hold  for how long (s)
 *   back     below it, the clock runs back at this many seconds a second (slowly: the time held adds up over breaks, so a game goes to an end)
 *   online   no clock runs before this (s): time to land, build and take the first ones
 *   take     seconds army robots stand by a mast to take it, with no enemy's there; reach  tiles from the mast that count
 *   pay      each territory held sends these goods to its colony's Command Base every so many seconds
 *   count    how many territories, by map size (SIZE_PRESETS), for two colonies; three and four round it to whole sets
 *   min      with fewer than this many masts fitted, the game is won by Capture instead
 *   isle     the smallest island (tiles) that gets a mast
 *   clear    tiles round a mast that stay free of buildings
 *   warn     seconds left at which everyone is warned of a clock about to win
 *   post     tiles from a mast its holder may put an Outpost (ttyPost); crew  the Workers a Ferry takes over to build one across the water
 */
const TERR = { share: 0.6, hold: 600, back: 0.25, online: 600, take: 60, reach: 4, pay: { every: 120, goods: { alloy: 1 }, say: '1 Alloy' },
  count: [8, 10, 10, 12, 16, 20], min: 6, clear: 1, isle: 60, home: 8, homeMin: 5, homeMax: 12, apart: 8, warn: [240, 120, 60, 20], post: 6, crew: 2 };

/** The territories' names: what the Pathfinder's survey marked the ground for (LORE.md: prepared land, for passengers who never came). */
const TERR_NAMES = ['First Stake', 'Long Acre', 'Orchard Tract', 'School Field', 'Lamp Street', 'Quiet Common', 'Far Marker', 'Harvest Row', 'Market Field', 'Garden Nine', 'Ring View',
  'Benchmark Hill', 'Meadow Tract', 'Station Ground', 'Wren Landing', 'Arrival Field', 'Low Terrace', 'Survey Line', 'Old Grade', 'Level Ground', 'Nursery Plot', 'Library Lot',
  'Welcome Field', 'Boundary Stone', 'Spare Ground', 'Night Beacon', 'Corner Post', 'Picnic Ground', 'Tram End', 'Dry Harbor', 'Upper Allotment', 'Cold Ledger'];

/* ------------------------------------------------------------------ the layout */

/** Why a map type has no territories ('' if it has): the maps in space (rocks and decks), and the caves the Pathfinder never mapped. */
function noTerrWhy(shape) {
  const SH = SHAPE_PRESETS[shape || 0] || {};
  if (SH.hollow || SH.caves || SH.rock) return `No territories on ${SH.name}.`;
  if (SH.asteroids || SH.orbital || SH.graveyard || SH.vfleet) return `No territories on ${SH.name}.`;
  if (SH.ocean) return `No territories on ${SH.name}.`;
  if (SH.geode) return `No territories in ${SH.name}.`;
  if (SH.salt || SH.stilts || SH.caldera) return `No territories on ${SH.name}.`;
  return '';
}

/** The tiles that stand in for tile t, one for each colony, by the map's symmetry (uplinkOrbit; Long haul 1 vs 2 has none: end for end), or null. */
function ttyTwins(t) {
  if (vs12Map(S.settings)) return [t, S.W * S.H - 1 - t];
  return uplinkOrbit(t);
}

/**
 * How far each tile is from the nearest of tiles `from`, and which one that is ({ d, who }): ten a step, more across what
 * splits the land (a cliff, water, a canyon, rock), so the borders between territories follow cliffs, shores and crags.
 */
function ttySpread(from) {
  const W = S.W, H = S.H, N = W * H, d = new Int32Array(N).fill(1e9), who = new Int16Array(N).fill(-1), q = [];
  const put = (c, t) => { (q[c] || (q[c] = [])).push(t); };
  from.forEach((t, k) => { d[t] = 0; who[t] = k; put(0, t); });
  for (let c = 0; c < q.length; c++) {
    const l = q[c];
    if (!l) continue;
    for (let h = 0; h < l.length; h++) {
      const a = l[h];
      if (d[a] !== c) continue;
      const i = a % W, j = (a / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, y = j + dj;
        if ((!di && !dj) || x < 0 || y < 0 || x >= W || y >= H) continue;
        const b = y * W + x, g = S.terrain[b];
        let k = g === T_WATER ? (S.ford && S.ford[b] ? 15 : 35) : g === T_CHASM ? 45 : g === T_ROCK ? 40 : S.lava && S.lava[b] ? 60 : 10;
        if (S.elev[a] !== S.elev[b] && !S.ramp[a] && !S.ramp[b]) k += 35;
        if (di && dj) k = Math.round(k * 1.4);
        if (c + k < d[b]) { d[b] = c + k; who[b] = who[a]; put(c + k, b); }
      }
    }
    q[c] = null;
  }
  return { d, who };
}

/**
 * Lay the territories out (newGame): the masts, by the map's symmetry so every colony has the same, and the tiles that
 * belong to each. A mast by each Command Base first (its home territory, held from the start), then a set at a time where
 * the land is furthest from any mast yet; then each set moves toward the middle of its land, three times over. On a map
 * meant to be walked they all stand on ground every colony walks to; on islands at least six in ten stand on a home
 * island. A crowded map gets a second try with less room round each (`tight`). S.terr, or nothing (and the game is won by Capture) with no room for TERR.min of them.
 */
function ttyPlace(seed, tight) {
  if (S.region) return worldTerritories(seed); // (Ithaca I: the atlas's own, js/worldmap.js)
  const W = S.W, H = S.H, N = W * H, SH = SHAPE_PRESETS[S.settings.shape || 0] || {}, np = nColonies();
  const seats = S.players.filter((P) => !P.absent && !isWild(P.id)), Ls = seats.map((P) => getE(P.lander));
  if (Ls.some((L) => !L) || Ls.length < 2) return null;
  const walks = Ls.map((L) => walkFrom(L, true)), one = Ls.every((L) => walks[0][tIdx(L.x, L.y)]);
  const free = (u) => S.terrain[u] === T_GROUND && !S.res[u] && !S.bAt[u] && !S.road[u] && !S.ramp[u] && !(S.rail && S.rail[u]) && !(S.tidal && S.tidal[u]) && !(S.lava && S.lava[u]);
  // Every tile a mast could stand on: 0 no, 1 on the walked ground, 2 off it (another island).
  const ok = new Uint8Array(N);
  for (let j = 3; j < H - 3; j++) for (let i = 3; i < W - 3; i++) {
    const t = tIdx(i, j);
    if (!free(t) || S.uplinks && S.uplinks.some((u) => dist2(u.x, u.y, i, j) < 25)) continue;
    let room = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const u = tIdx(i + di, j + dj); if (S.terrain[u] === T_GROUND && !S.ramp[u] && !S.bAt[u] && S.elev[u] === S.elev[t] && !(S.lava && S.lava[u]) && !(S.tidal && S.tidal[u])) room++; }
    if (room < (tight ? 9 : 15) || (SH.sky && S.elev[t] < 3) || (S.walker && walkerYard(i, j)) || (S.fault && S.fault[t])) continue;
    if ((S.posts || []).some((p) => Math.max(Math.abs(p.x - i), Math.abs(p.y - j)) <= 4) || orbTile(t)) continue;
    if ((S.landmarks && typeof lmWhy === 'function' && lmWhy(t)) || (S.town && townRuinAt(t)) || (S.dam && typeof damAt === 'function' && damAt(t))) continue;
    if (Ls.some((L) => dist2(L.x, L.y, i, j) < TERR.homeMin * TERR.homeMin)) continue;
    const w = walks.some((m) => m[t]);
    if (one && !w) continue;
    ok[t] = w ? 1 : 2;
  }
  // (Off the walked ground: islands of TERR.isle tiles or more, when there are any: not a mast on every rock.)
  if (!one) {
    const big = new Uint8Array(N), seen = new Uint8Array(N);
    for (let t = 0; t < N; t++) {
      if (ok[t] !== 2 || seen[t]) continue;
      const m = walkFrom({ x: t % W, y: (t / W) | 0 }, true);
      let n = 0;
      for (let u = 0; u < N; u++) n += m[u];
      for (let u = 0; u < N; u++) if (m[u]) { seen[u] = 1; if (n >= TERR.isle) big[u] = 1; }
    }
    if (big.includes(1)) for (let t = 0; t < N; t++) if (ok[t] === 2 && !big[t]) ok[t] = 0;
  }
  const sets = [], X = (t) => t % W, Y = (t) => (t / W) | 0, near = (a, b) => dist(X(a), Y(a), X(b), Y(b)), h = (t) => hash2(X(t), Y(t), (seed ^ 0x7e44) >>> 0);
  const apart = (set, but, r) => set.every((a, k) => set.every((b, l) => l <= k || near(a, b) >= r) && sets.every((s, n) => n === but || s.every((b) => near(a, b) >= r)));
  /** The set with tile t in it, if every one of it can stand (each within a tile or two of its place, where the map's turn is rounded). */
  const setOf = (t) => {
    const o = ttyTwins(t);
    if (!o) return null;
    const out = [];
    for (const u of o) {
      let b = -1, bd = 99;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = X(u) + di, y = Y(u) + dj, v = tIdx(x, y), e = di * di + dj * dj;
        if (inMap(x, y) && ok[v] === ok[t] && e < bd && !out.includes(v)) { bd = e; b = v; }
      }
      if (b < 0) return null;
      out.push(b);
    }
    return out;
  };
  // 1) Home: a mast some TERR.home tiles from each Command Base, out toward the middle rather than behind it.
  const homeAt = (L, w, twin) => {
    let best = null, bs = -Infinity;
    for (let j = L.y - TERR.homeMax; j <= L.y + TERR.homeMax; j++) for (let i = L.x - TERR.homeMax; i <= L.x + TERR.homeMax; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j), d = dist(i, j, L.x, L.y);
      if (ok[t] !== 1 || d > TERR.homeMax || !w[t]) continue;
      const s = -Math.abs(d - TERR.home) - dist(i, j, (W - 1) / 2, (H - 1) / 2) * 0.12 + h(t) * 0.5;
      if (s <= bs) continue;
      const o = twin ? setOf(t) : [t];
      if (o && o.every((a, k) => o.every((b, l) => l <= k || near(a, b) >= TERR.apart))) { bs = s; best = o; }
    }
    return best;
  };
  const fort = fortMap(S.settings), even = !fort && !vs12Map(S.settings) && (ttyTwins(tIdx(Ls[0].x, Ls[0].y)) || []).length >= Ls.length; // (three on a map of four quarters: the free quarter's home ground gets a mast too, no one's)
  let homes = even ? homeAt(Ls[0], walks[0], true) : null;
  if (pairMap(S.settings) && Ls.length === 4) { // (2 vs 2 on The Narrows and The Vale: the south's two, each with its twin across)
    const a = homeAt(Ls[0], walks[0], true), b = homeAt(Ls[1], walks[1], true);
    if (a && b && a.every((u) => b.every((v) => near(u, v) >= TERR.apart))) homes = [a[0], b[0], a[1], b[1]];
  }
  if (!homes) { homes = Ls.map((L, k) => (homeAt(L, walks[k], false) || [-1])[0]); if (homes.includes(-1)) return tight ? null : ttyPlace(seed, true); }
  sets.push(homes);
  // 2) The rest, a set at a time, where the land is furthest from any mast yet.
  const size = (ttyTwins(tIdx(Ls[0].x, Ls[0].y)) || [0, 0]).length, want = Math.max(TERR.count[S.settings.size] || 10, np * 3);
  const count = () => sets.reduce((n, s) => n + s.length, 0);
  let off = 0;
  while (count() + size / 2 <= want) {
    const D = ttySpread(sets.flat()).d, room = off + size <= want * 0.4 + 0.5;
    let best = null, bs = 40;
    const cand = [];
    for (let t = 0; t < N; t++) if (ok[t] && (ok[t] === 1 || room) && D[t] > 60) cand.push([D[t] + h(t) * 8, t]);
    cand.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [s, t] of cand) { if (s <= bs) break; const o = setOf(t); if (o && apart(o, -1, TERR.apart)) { best = o; break; } }
    if (!best) break;
    if (ok[best[0]] === 2) off += best.length;
    sets.push(best);
  }
  // 3) Each set but the homes, toward the middle of its land.
  for (let round = 0; round < 3; round++) {
    const { who } = ttySpread(sets.flat()), sx = [], sy = [], sn = [];
    for (let t = 0; t < N; t++) { const k = who[t]; if (k < 0 || S.terrain[t] !== T_GROUND) continue; sx[k] = (sx[k] || 0) + X(t); sy[k] = (sy[k] || 0) + Y(t); sn[k] = (sn[k] || 0) + 1; }
    let k = sets[0].length;
    for (let s = 1; s < sets.length; s++) {
      const cx = sx[k] / sn[k], cy = sy[k] / sn[k], on = ok[sets[s][0]];
      let best = null, bd = dist(X(sets[s][0]), Y(sets[s][0]), cx, cy);
      for (let j = Math.floor(cy) - 7; j <= cy + 7; j++) for (let i = Math.floor(cx) - 7; i <= cx + 7; i++) {
        if (!inMap(i, j) || ok[tIdx(i, j)] !== on) continue;
        const d = dist(i, j, cx, cy);
        if (d >= bd - 0.01) continue;
        const o = setOf(tIdx(i, j));
        if (o && who[tIdx(i, j)] === k && apart(o, s, TERR.apart)) { bd = d; best = o; }
      }
      k += sets[s].length;
      if (best) sets[s] = best;
    }
  }
  const all = sets.flat();
  if (all.length < TERR.min || (!tight && all.length < want * 0.6)) return tight ? null : ttyPlace(seed, true);
  const { who } = ttySpread(all), names = TERR_NAMES.map((_, k) => k), rng = makeRng((seed ^ 0x3c19a5) >>> 0), map = [];
  for (let k = names.length - 1; k > 0; k--) { const r = Math.floor(rng() * (k + 1)), v = names[k]; names[k] = names[r]; names[r] = v; }
  for (let t = 0; t < N; t++) { const k = map.length; if (k && map[k - 1] === who[t]) map[k - 2]++; else map.push(1, who[t]); }
  S.terr = { m: all.map((t, k) => ({ id: k + 1, n: names[k % names.length], x: X(t), y: Y(t), o: -1, by: -1, c: 0, t: 0, h: -1 })), map, clk: S.players.map(() => 0), lead: -1, wn: 999, pay: 0, post: 1 };
  seats.forEach((P, k) => { const m = S.terr.m[ttyNearest(Ls[k].x, Ls[k].y, homes.length)]; m.o = P.id; m.h = P.id; });
  for (const m of S.terr.m) for (const t of ttyTwins(tIdx(m.x, m.y)) || [tIdx(m.x, m.y)]) { S.res[t] = R_NONE; S.amt[t] = 0; S.fert[t] = 0; }
  return S.terr;
}
/** The index of the mast nearest (x, y), among the first n. */
function ttyNearest(x, y, n) {
  let b = 0, bd = Infinity;
  S.terr.m.forEach((m, k) => { const d = dist2(m.x, m.y, x, y); if (k < n && d < bd) { bd = d; b = k; } });
  return b;
}

let TTY_MAP = { of: null, a: null };
/** Whose land each tile is: the index of its mast in S.terr.m, tile by tile (unpacked once: S.terr.map). */
function ttyMap() {
  const T = S.terr;
  if (TTY_MAP.of === T.map && TTY_MAP.a.length === S.W * S.H) return TTY_MAP.a;
  const a = new Uint8Array(S.W * S.H);
  for (let k = 0, t = 0; k < T.map.length; k += 2) { a.fill(T.map[k + 1], t, t + T.map[k]); t += T.map[k]; }
  TTY_MAP = { of: T.map, a };
  return a;
}
/** The territory tile t is in (its mast), or null in a game without them. */
function ttyOf(t) { return S.terr && t >= 0 && t < S.W * S.H ? S.terr.m[ttyMap()[t]] || null : null; }
/** The relay mast on tile t, or null. */
function ttyMastAt(t) { if (S.terr) for (const m of S.terr.m) if (m.y * S.W + m.x === t) return m; return null; }
/** Is tile (i, j) on the clear ground round a mast (TERR.clear)? */
function ttyClear(i, j) { if (S.terr) for (const m of S.terr.m) if (Math.abs(m.x - i) <= TERR.clear && Math.abs(m.y - j) <= TERR.clear) return true; return false; }
/** A territory's name (TERR_NAMES; from 100 on, the atlas's: Ithaca I). `mid`: in the middle of a sentence ('the Delta'). */
function ttyName(m, mid) { const n = m.n >= 100 ? (CONT_TERR[m.n - 100] || [])[1] : TERR_NAMES[m.n]; return !n ? 'Survey ground' : mid ? n : n.charAt(0).toUpperCase() + n.slice(1); }

/* ------------------------------------------------------------------ the rules */

/** How many territories a side must hold for its clock to run: 6 of 10, 5 of 9, 7 of 12. (Rounded up, 9 and 12 took two in three, and games of three and four sides ran on for an hour.) */
function ttyNeed() { return Math.round(S.terr.m.length * TERR.share); }
/** How many territories each side holds (by team number: teamOf; allies count together). */
function ttyHeld() { const n = S.players.map(() => 0); for (const m of S.terr.m) if (m.o >= 0) n[teamOf(m.o)]++; return n; }
/** Is robot u within reach of mast m? */
function ttyReach(m, u) { return dist2(u.x, u.y, m.x + 0.5, m.y + 0.5) <= TERR.reach * TERR.reach; }

/**
 * Twice a second: the masts' clocks (dt s). Armed robots of a side that doesn't hold a mast, by it with no enemy's there,
 * fill it; an enemy's there too stops it; no one (or only the holder's side) runs it back. A colony that is out leaves
 * its territories to an ally still standing, or to no one. Then the bonus.
 */
function ttyTick(dt) {
  const T = S.terr, at = T.m.map(() => -1);
  for (const u of S.bots) {
    if (u.dead || u.inside || !(u.owner >= 0) || !isArmy(u) || isWild(u.owner) || BOTS[u.type].wild || aloft(u) || !botArmed(u)) continue;
    for (let k = 0; k < T.m.length; k++) {
      const m = T.m[k];
      if (Math.abs(u.x - m.x - 0.5) > TERR.reach || !ttyReach(m, u)) continue;
      if (at[k] === -1) at[k] = u.owner; else if (at[k] >= 0 && at[k] !== u.owner && foes(at[k], u.owner)) at[k] = -2;
      break;
    }
  }
  T.m.forEach((m, k) => {
    const by = at[k];
    if (m.o >= 0 && S.players[m.o].out) { const Q = S.players.find((q) => !q.out && !q.absent && !isWild(q.id) && allies(q.id, m.o)); m.o = Q ? Q.id : -1; }
    if (m.by >= 0 && S.players[m.by].out) { m.by = -1; m.c = 0; }
    m.w = by === -2 ? 1 : 0;
    if (by === -2) return;
    if (by < 0 || by === m.o || (m.o >= 0 && !foes(by, m.o))) { if (m.c > 0) m.c = Math.max(0, m.c - dt); if (!m.c) m.by = -1; return; }
    if (m.by < 0 || (m.by !== by && foes(m.by, by))) { m.by = by; m.c = 0; if (m.o >= 0) ttyAlarm(m, by); }
    m.c += dt;
    if (m.c >= TERR.take) ttyTaken(m, by);
  });
  T.pay += dt;
  if (T.pay >= TERR.pay.every) {
    T.pay = 0;
    for (const m of T.m) {
      if (m.s >= SUP.warn) continue; // (out of supply)
      const L = m.o >= 0 ? getE(S.players[m.o].lander) : null;
      if (L && !L.dead && L.stock && L.owner === m.o) for (const g in TERR.pay.goods) { bump(L.stock, g, TERR.pay.goods[g]); madeGood(m.o, g, TERR.pay.goods[g]); }
    }
  }
}

/** Mast m is being taken from its holder by colony `by`: the holder (and its allies) hear of it, once every 45 s for each mast. */
function ttyAlarm(m, by) {
  if (m.al !== undefined && S.time - m.al < 45) return;
  m.al = S.time;
  for (const P of S.players) if (P.id === m.o || allies(P.id, m.o)) {
    postMsg(P.id, `${ttyName(m)} is being taken by ${playerName(by, true)}: get a warbot beside its mast within ${TERR.take} seconds to stop it.`, m.x, m.y, 'bad');
    if (isMe(P.id)) sfx('alert');
  }
}

/** Colony `by` has taken mast m. */
function ttyTaken(m, by) {
  const old = m.o, P = S.players[by], held = ttyHeld(), side = teamOf(by);
  const cut = S.terr.sup && old >= 0 ? supLoss(supGraph(teamOf(old)), m.id - 1).map((i) => S.terr.m[i]) : []; // (Supply lines: what the holder's side loses the way to)
  for (const q of cut) q.sa = S.time;
  if (S.terr.sup) supNew(m);
  m.o = by; m.by = -1; m.c = 0; m.t = S.time; m.w = 0;
  P.stats.terr = (P.stats.terr || 0) + 1;
  addFx('ring', m.x + 0.5, m.y + 0.5, { color: PLAYER_COLORS[by], r: 2.6 });
  sfx('capture', m.x + 0.5, m.y + 0.5);
  const now = held[side] + (old >= 0 && teamOf(old) === side ? 0 : 1), of = `${now} of ${S.terr.m.length} (${ttyNeed()} to win)`;
  for (const Q of S.players) {
    if (Q.id === by || allies(Q.id, by)) postMsg(Q.id, `${Q.id === by ? 'You' : playerName(by)} took ${ttyName(m)}${old >= 0 ? ` from ${playerName(old, true)}` : ''}: ${Q.id === by && !S.teams ? 'you hold' : 'your side holds'} ${of}.${cut.length ? ` ${cut.length} of theirs ${cut.length > 1 ? 'go' : 'goes'} out of supply in ${SUP.warn} seconds.` : ''}`, m.x, m.y, 'good');
    else if (Q.id === old || (old >= 0 && allies(Q.id, old))) { postMsg(Q.id, `${playerName(by)} took ${ttyName(m)} from ${playerName(old, true)}. Send army robots to its mast to take it back.${cut.length ? ` ${supNames(cut)} ${cut.length > 1 ? 'go' : 'goes'} out of supply in ${SUP.warn} seconds.` : ''}`, m.x, m.y, 'lost'); if (isMe(Q.id)) sfx('alert'); }
  }
}

/* ------------------------------------------------------------------ an Outpost at a held mast */
/*
 * The owner, Dec 23 2026: "yes let us build an outpost at a held mast". Whoever holds a mast (its side, in Teams) may put an Outpost
 * within TERR.post tiles of it, in that territory, on no-one's ground or its own, however far it is from its land and roads
 * (landRule, canPlace); not with an enemy's army robot by the mast. The mast then stands inside the Outpost's ring. Cost, build time and all the rest are any Outpost's, but
 * it needs no road to go up: its goods come straight out of storage, as a Wall's do (fromStore), and Workers walk out to it. Where none
 * can walk, a Ferry tied up at a Port takes TERR.crew over by itself (ttyPostTick). The same for people and computer colonies. Losing
 * the mast later takes nothing down.
 */

/** Does an enemy's army robot (one that could take it: ttyTick) stand by mast m, for player p? */
function ttyFoeAt(p, m) { return S.bots.some((u) => !u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && isArmy(u) && !isWild(u.owner) && !BOTS[u.type].wild && ttyReach(m, u) && !aloft(u) && botArmed(u)); }
/** The mast that lets player p put an Outpost on tile t, whoever's ground it is (landRule sees to that), or null. `calm`: enemies by it or not. */
function ttyPost(p, t, calm) {
  const m = S.terr && S.terr.post ? ttyOf(t) : null;
  return m && m.o >= 0 && !foes(m.o, p) && dist2(t % S.W, (t / S.W) | 0, m.x, m.y) <= TERR.post * TERR.post && (calm || !ttyFoeAt(p, m)) ? m : null;
}
/** The best tile by mast m for player p's Outpost: near it, on the side toward home, clear of deposits, good soil and enemy guns if there is such a place. -1: none. */
function ttyPostSpot(p, m) {
  const L = getE(S.players[p].lander), R = TERR.post, c = [];
  for (let j = m.y - R; j <= m.y + R; j++) for (let i = m.x - R; i <= m.x + R; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || S.ramp[t] || (S.owner[t] >= 0 && S.owner[t] !== p) || !ttyPost(p, t, true)) continue;
    c.push([Math.abs(dist(i, j, m.x, m.y) - 3) + (L ? dist(i, j, L.x, L.y) * 0.15 : 0) + (S.fert[t] ? 3 : 0) + (gunCovers(p, t) ? 50 : 0), t]);
  }
  c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, t] of c) if (canPlace(p, 'outpost', t % S.W, (t / S.W) | 0).ok) return t;
  return -1;
}
/** Does player p's Outpost (or its site) stand by mast m already? It, or null. */
function ttyPostOf(p, m) { return S.buildings.find((b) => !b.dead && b.owner === p && b.type === 'outpost' && dist2(b.x, b.y, m.x, m.y) <= TERR.post * TERR.post && ttyOf(tIdx(b.x, b.y)) === m) || null; }
/** Is tile t across the water for player p's Workers: none of them stands on that ground, nor can walk there from home? */
function ttyOversea(p, t) { const z = S.zone[t]; return homeZone(p) !== z && !S.bots.some((u) => !u.dead && u.owner === p && u.type === 'worker' && !u.inside && S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === z); }

/** Is b a site by a mast across the water, that Workers come to by Ferry? (Two of a rival's own rules leave such a site to ttySettle: the one that calls off what is too far to walk to, aiFarSweep, and the one for sites that stand idle, aiHotSites.) */
function ttyByFerry(b) {
  if (b.type !== 'outpost' || !b.fromStore || !S.terr || !S.terr.post) return false;
  const Z = seaZones();
  return Z[tIdx(b.x, b.y)] !== seaHome(b.owner, Z);
}

/** Why nobody is at work on Outpost site b yet (b.fw: ttyPostTick), for its status. */
const TTY_POST_SAY = ['', 'Waiting for a Ferry to bring its Workers over: build one at a Port of yours', 'Waiting for a free Ferry to bring its Workers over', 'No shore by it that a Ferry of yours can reach: bring Workers another way',
  'Waiting: no Ferry sets out while the mast isn\'t yours or enemies stand by it', 'Waiting for a free Worker at a Port with a Ferry', 'A Ferry is bringing its Workers over'];
/**
 * Once a second: Outpost sites by a mast whose goods are in and that no Worker can walk to. A Ferry tied up at a Port of its colony takes
 * TERR.crew idle Workers over (doLanding): a spare one before the one on a ferry line. Each site is looked at every 5 s.
 */
function ttyPostTick() {
  const now = Math.floor(S.time);
  for (const b of S.buildings) {
    if (b.dead || b.built || b.type !== 'outpost' || !b.fromStore || now % 5 !== b.id % 5) continue;
    const p = b.owner, t = tIdx(b.x, b.y);
    delete b.fw;
    if (b.builder || !navalMap() || Object.keys(stillOwed(b)).length || !(b.walkFar || ttyOversea(p, t))) continue;
    const F = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].ferry);
    if (F.some((u) => u.landing && u.landing.crew === b.id)) { b.fw = 6; continue; }
    if (!F.length) { b.fw = 1; continue; }
    if (!ttyPost(p, t)) { b.fw = 4; continue; }
    const at = (u) => getE(u.inside), line = (u) => { const h = getE(u.home), o = h && h.ferryTo ? getE(h.ferryTo) : null; return !!o && lineFerry(h, o) === u; };
    const free = F.filter((u) => u.inside && !u.landing && !u.path && !u.manual && !ferryAboard(u).length && at(u) && at(u).built && BDEFS[at(u).type].port)
      .map((u) => ({ u, d: (line(u) ? 1000 : 0) + dist(at(u).x, at(u).y, b.x, b.y) })).sort((x, y) => x.d - y.d || x.u.id - y.u.id);
    if (!free.length) { b.fw = 2; continue; }
    b.fw = 3;
    for (const { u } of free.slice(0, 3)) {
      const s = ttyShore(p, u, t);
      if (s < 0) continue;
      if (orderCrew(p, u, b, s % S.W, (s / S.W) | 0)) { b.fw = 6; break; }
      b.fw = 5;
    }
  }
}
/** The shore nearest tile t that Ferry f can sail to and Workers can walk to t from, off enemy ground and out of its guns' reach, or -1. */
function ttyShore(p, f, t) {
  const W = S.W, Z = walkZones(), z = Z[t], x = t % W, y = (t / W) | 0, c = [], R = 45;
  for (let j = Math.max(1, y - R); j <= Math.min(S.H - 2, y + R); j++) for (let i = Math.max(1, x - R); i <= Math.min(W - 2, x + R); i++) {
    const u = j * W + i;
    if (Z[u] !== z || S.terrain[u] !== T_GROUND || S.bAt[u] || (S.terrain[u - 1] !== T_WATER && S.terrain[u + 1] !== T_WATER && S.terrain[u - W] !== T_WATER && S.terrain[u + W] !== T_WATER)) continue;
    if ((S.owner[u] >= 0 && foes(S.owner[u], p)) || hotFor(p, u)) continue;
    c.push([dist2(i, j, x, y), u]);
  }
  c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, u] of c.slice(0, 60)) if (!landingBlocked(p, f, u % W, (u / W) | 0)) return u;
  return -1;
}
/** Ferry f takes up to TERR.crew idle Workers who can get to its Port over to shore (i, j), to build site b (doLanding, landing.crew). How many are coming. */
function orderCrew(p, f, b, i, j) {
  const port = getE(f.inside), zone = S.zone[tIdx(port.x, port.y)];
  const l = S.bots.filter((v) => !v.dead && v.owner === p && v.type === 'worker' && !v.carry && !v.ferryWait && (!v.task || v.task.type === 'home') && S.zone[tIdx(Math.floor(v.x), Math.floor(v.y))] === zone && (v.bat ?? 100) > BATTERY.low * 2)
    .sort((a, c) => dist2(a.x, a.y, port.x, port.y) - dist2(c.x, c.y, port.x, port.y) || a.id - c.id).slice(0, TERR.crew);
  // (A computer colony keeps its Workers home while it has few, or while a site that comes first (sitePrio) still wants one of those free.)
  if (S.players[p].ai) {
    const own = S.bots.filter((v) => !v.dead && v.owner === p && v.type === 'worker'), idle = own.filter((v) => !v.task || v.task.type === 'home').length;
    if (own.length < AI_FEW || (idle < l.length + 1 && S.buildings.some((s) => !s.dead && !s.built && s.owner === p && s.sitePrio && !s.builder && !s.fw))) return 0;
  }
  if (!l.length) return 0;
  for (const v of l) { cancelTask(v); exitBuilding(v); v.path = null; v.task = { type: 'board', port: port.id, ferry: f.id }; }
  f.landing = { x: i, y: j, phase: 'gather', since: S.time, n: l.length, crew: b.id };
  ferryChanged();
  return l.length;
}

/** What to call side s (a team number): 'You', 'Your team', a colony's name, or 'COBALT and RUBICON'. */
function ttySide(s) {
  const l = S.players.filter((P) => !P.absent && !P.out && !isWild(P.id) && teamOf(P.id) === s);
  if (s === teamOf(ME) && !S.watch) return l.length > 1 ? 'Your team' : 'You';
  return l.map((P) => callsignOf(P.id)).join(' and ') || 'No one';
}
function callsignOf(p) { return S.players[p] && S.players[p].name ? S.players[p].name : callsign(p); }

/**
 * Once a second: the winning clocks. A side holding ttyNeed() territories runs its own up; every other side's runs back
 * (TERR.back). At TERR.hold it wins. A word when a clock starts or stops, and as it nears its end (TERR.warn).
 */
function ttyClock() {
  const T = S.terr;
  if (T.sup) supTick();
  if (T.post) ttyPostTick();
  const held = ttyCounts(), need = ttyNeed();
  if (S.time < TERR.online) return;
  if (!T.on) { T.on = 1; postMsg(ME, `The winning clock is open. Whoever holds ${need} of the ${T.m.length} territories starts it.`, undefined, undefined, 'info'); }
  let lead = -1;
  held.forEach((n, s) => { if (n >= need) lead = s; });
  T.clk = T.clk.map((v, s) => (s === lead ? v + 1 : Math.max(0, v - TERR.back)));
  if (lead === 0 && T.clk[0] >= TERR.hold && S.mission && typeof terrWait === 'function' && terrWait()) T.clk[0] = TERR.hold - 1; // (a mission with a goal still open)
  const mine = lead >= 0 && lead === teamOf(ME) && !S.watch, left = lead >= 0 ? TERR.hold - T.clk[lead] : 0;
  if (lead !== T.lead) {
    const was = T.lead, w = lead >= 0 ? lead : was, m = lead >= 0 ? ttyWeak(lead) : null;
    T.lead = lead; T.wn = lead >= 0 ? left : 999;
    if (lead >= 0) {
      if (mine) postMsg(ME, `You hold ${held[lead]} of the ${T.m.length} territories: hold ${need} for ${fmtSecs(left)} more to win.`, undefined, undefined, 'good');
      else { postMsg(ME, `${ttySide(lead)} ${S.teams ? 'hold' : 'holds'} ${held[lead]} of the ${T.m.length} territories and wins in ${fmtSecs(left)}! Take one back to stop the clock.`, m ? m.x : undefined, m ? m.y : undefined, 'bad'); sfx('alert'); }
    } else postMsg(ME, w === teamOf(ME) && !S.watch ? `${T.sup ? `Fewer than ${need} of your territories count` : `You hold fewer than ${need} territories`}: your winning clock is counting back.` : `${ttySide(w)} no longer ${S.teams ? 'hold' : 'holds'} ${need} territories${T.sup ? ' that count' : ''}: the winning clock is counting back.`, undefined, undefined, w === teamOf(ME) && !S.watch ? 'warn' : 'good');
  }
  if (lead < 0) return;
  if (left <= 0) {
    const l = S.players.filter((P) => !P.absent && !P.out && !isWild(P.id) && teamOf(P.id) === lead);
    S.winner = l.length ? l[0].id : lead; S.endHow = 'territories';
    return;
  }
  for (const w of TERR.warn) {
    if (left > w || T.wn <= w) continue;
    T.wn = w;
    const m = ttyWeak(lead);
    postMsg(ME, mine ? `${fmtSecs(w)} more to win. Hold your territories.` : `${ttySide(lead)} ${S.teams ? 'win' : 'wins'} in ${fmtSecs(w)}: take a territory back now!`, mine || !m ? undefined : m.x, mine || !m ? undefined : m.y, mine ? 'good' : 'bad');
    if (!mine) sfx('alert');
    break;
  }
}

/** The territory of side s nearest this device's Command Base (what its warnings' Go shows), or null. */
function ttyWeak(s) {
  const L = S.players[ME] && getE(S.players[ME].lander);
  let b = null, bd = Infinity;
  for (const m of S.terr.m) if (m.o >= 0 && teamOf(m.o) === s) { const d = L ? dist2(L.x, L.y, m.x, m.y) : m.id; if (d < bd) { bd = d; b = m; } }
  return b;
}

/* ------------------------------------------------------------------ supply lines */
/*
 * Supply lines (part of Territories since Dec 23 2026, a switch before that; S.terr.sup; in a game without it nothing here runs). A territory is
 * supplied while an unbroken chain of its side's territories leads from it to a Command Base of that side: over land (a
 * border a robot can cross on foot, as the ground is now: supLand; or a Ropeway, Viaduct or Tunnel of its own across it), by
 * a sea lane between two of its Ports (supLanes), by an Airship line, or through its caves (supCaves). The territory a Command Base stands in passes
 * supply on whoever holds it: one loss at home doesn't put everything out. With the chain broken it is out of supply
 * SUP.warn s later: it pays nothing and its side's army robots there fire at SUP.slow of their speed; at SUP.count s it
 * no longer counts toward winning. Linked again, all of it is back at once. No robot loses health for it.
 * An enemy Destroyer within SUP.lane tiles of a sea lane for SUP.sit s, with none of the lane's side within SUP.guard
 * tiles of it, blocks the lane until it leaves, is sunk or is met, or a sea storm is over it (Local storms: js/skies.js).
 *
 * State: S.terr.sup = { b: the lanes with an enemy Destroyer in them [[Port id, Port id, seconds, its id], ...] }, and on each
 * mast s (seconds since its chain broke, 0 supplied), up (the mast its supply comes through: its id, -1 the Command Base's
 * own territory, 0 never linked) and uk (how: 1 land, 2 sea, 3 air, 4 through caves), wy (why it broke: supWhy), sa (last word of it).
 */
const SUP = { warn: 30, count: 150, slow: 0.5, sit: 8, lane: 2.5, guard: 4, again: 45 };

let SUP_EDGE = { of: null, l: null }, SUP_ROUTE = { of: null, sea: null, m: null };
/** Where two territories meet: [one's mast (index), the other's, tile, tile across, tile, tile across, ...] for each pair that does. */
function supEdges() {
  if (SUP_EDGE.of === S.terr.map) return SUP_EDGE.l;
  const W = S.W, N = W * S.H, a = ttyMap(), by = new Map(), n = S.terr.m.length;
  const put = (t, u) => { const p = Math.min(a[t], a[u]), q = Math.max(a[t], a[u]), k = p * n + q; if (p === q) return; let g = by.get(k); if (!g) by.set(k, g = [p, q]); if (a[t] === p) g.push(t, u); else g.push(u, t); };
  for (let t = 0; t < N; t++) { if (t % W < W - 1) put(t, t + 1); if (t + W < N) put(t, t + W); }
  SUP_EDGE = { of: S.terr.map, l: [...by.values()] };
  return SUP_EDGE.l;
}
/** Which territories share a border a robot can cross on foot now (roads, bridges, ramps and tunnels as they stand), from ground it can walk to each mast on: n x n. */
function supLand() {
  const M = S.terr.m, n = M.length, L = new Uint8Array(n * n), z = S.zone, at = M.map((m) => z[tIdx(m.x, m.y)]);
  for (const g of supEdges()) for (let k = 2; k < g.length; k += 2) {
    const a = g[k], b = g[k + 1];
    if (z[a] !== at[g[0]] || z[b] !== at[g[1]] || !walkable(a) || !walkable(b) || !canStep(a, b)) continue;
    L[g[0] * n + g[1]] = L[g[1] * n + g[0]] = 1;
    break;
  }
  return L;
}
/**
 * The way ships sail between Ports a and b (the tiles, dock to dock), or null. Kept from when the game first asks (not when the screen does: see dangerMap in js/sim.js) till
 * the water changes (a tide, a frozen river, earthworks: terrainChanged): kept for good, a device that came back into the game found the way as it was now, the others had it as it had been.
 */
function supRoute(a, b) {
  const sea = seaNet().comp;
  if (SUP_ROUTE.of !== S || SUP_ROUTE.sea !== sea) SUP_ROUTE = { of: S, sea, m: new Map() };
  const k = tIdx(a.x, a.y) * S.W * S.H + tIdx(b.x, b.y);
  let r = SUP_ROUTE.m.get(k);
  if (r === undefined) { r = seaLinked(a, b) ? seaRoute({ inside: a.id }, b.x, b.y) || null : null; if (DANGER.on) SUP_ROUTE.m.set(k, r); }
  return r;
}
/** Side s's sea lanes: { i, j (the territories: mast indexes), a, b (its Ports), r (the tiles) } for each two Ports of its own in two of `own`. */
function supLanes(s, own) {
  if (!navalOk()) return [];
  const map = ttyMap(), P = S.buildings.filter((b) => !b.dead && b.built && b.owner >= 0 && BDEFS[b.type].port && teamOf(b.owner) === s && own[map[tIdx(b.x, b.y)]]), out = [];
  for (let k = 0; k < P.length; k++) for (let l = k + 1; l < P.length; l++) {
    const i = map[tIdx(P[k].x, P[k].y)], j = map[tIdx(P[l].x, P[l].y)], r = i === j ? null : supRoute(P[k], P[l]);
    if (r && r.length) out.push({ i, j, a: P[k], b: P[l], r });
  }
  return out;
}
/** The sides still in it (team numbers). */
function supSides() { const l = []; for (const P of S.players) if (!P.out && !P.absent && !isWild(P.id) && !l.includes(teamOf(P.id))) l.push(teamOf(P.id)); return l; }
/** The Destroyer in lane l of side s: an enemy's by it with none of the side's beside it, or null. (Local storms: one in a sea storm holds no lane, so a blockade lifts while it blows.) */
function supShip(s, l, ships) {
  for (const u of ships) {
    if (teamOf(u.owner) === s || !foes(u.owner, l.a.owner)) continue;
    if (S.ls && stormAt(tIdx(Math.floor(u.x), Math.floor(u.y))) === 'sea') continue;
    if (!l.r.some((t) => dist2((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, u.x, u.y) <= SUP.lane * SUP.lane)) continue;
    if (!ships.some((v) => teamOf(v.owner) === s && dist2(v.x, v.y, u.x, u.y) <= SUP.guard * SUP.guard)) return u;
  }
  return null;
}
/** Is lane l blocked (S.terr.sup.b)? Its entry there, or null. */
function supCut(l) { const e = S.terr.sup.b.find((q) => q[0] === l.a.id && q[1] === l.b.id); return e && e[2] >= SUP.sit ? e : null; }

/** Is tunnel T, into a cave, a way of the side's (mine(p): is colony p of it): its own and open, or a natural opening it holds the ground at the lower end of or has its own road or track through? */
function supCaveWay(T, mine) {
  if (!tunOpen(T)) return false;
  if (T.wk) return mine(T.o);
  if (!T.nat) return mine(tunEnd(T, 0).owner) && mine(tunEnd(T, 1).owner);
  const a = T.p[0], b = T.p[T.p.length - 1];
  return mine(S.owner[b]) || mine(natRail(T)) || !!(S.road[a] && S.road[b] && mine(wayOwner(a)) && mine(wayOwner(b)));
}
/**
 * Through the caves (UG, js/caves.js): the ways of a side down into them and up again. mine(p): is colony p of the side? Every open tunnel of
 * its own with an end in a cave is one; a natural opening is one only while the side holds the ground at its lower end, or has road or track of
 * its own through it (it is anyone's to walk through). Ways into the same cave are joined across its floor. put(i, j, cost, way) for each two
 * territories (indexes) a way comes up in: cost from mast to mast by the length of the way, `way` its tiles (each tunnel's two ends, in order).
 */
function supCaves(mine, put) {
  if (!S.ug || !S.tunnels) return;
  const W = S.W, M = S.terr.m, map = ttyMap(), E = []; // (the ends: { t, o: its tunnel's other end (index), c: the cave it is in (0: up on the surface), l: the tunnel's length })
  for (const T of S.tunnels) {
    if (!tunCave(T) || T.sh || !supCaveWay(T, mine)) continue;
    const a = T.p[0], b = T.p[T.p.length - 1], l = tunLen(T), n = E.length, ca = ugCaveAt(a), cb = ugCaveAt(b);
    const at = (t, c, k) => (c ? c.id : t >= W * S.H ? 1000 + n + k : 0); // (an end in a dug tunnel's side: a place of its own)
    E.push({ t: a, o: n + 1, c: at(a, ca, 0), l }, { t: b, o: n, c: at(b, cb, 1), l });
  }
  const n = E.length, D = (x, y, t) => dist(x, y, t % W, (t / W) | 0);
  for (let s = 0; s < n; s++) {
    if (E[s].c) continue;
    // (the nearest way from this end to every other: through tunnels, and over the floor from one to the next)
    const d = new Float64Array(n).fill(Infinity), up = new Int16Array(n).fill(-1), done = new Uint8Array(n);
    d[s] = 0;
    for (;;) {
      let k = -1;
      for (let j = 0; j < n; j++) if (!done[j] && d[j] < Infinity && (k < 0 || d[j] < d[k])) k = j;
      if (k < 0) break;
      done[k] = 1;
      const e = E[k], go = (j, c) => { if (!done[j] && d[k] + c < d[j]) { d[j] = d[k] + c; up[j] = k; } };
      go(e.o, e.l);
      if (e.c) for (let j = 0; j < n; j++) if (j !== k && E[j].c === e.c) go(j, D(e.t % W, (e.t / W) | 0, E[j].t));
    }
    const i = map[E[s].t];
    for (let e = s + 1; e < n; e++) {
      const j = E[e].c || !(d[e] < Infinity) ? i : map[E[e].t];
      if (j === i) continue;
      const way = [];
      for (let k = e; k >= 0; k = up[k]) way.unshift(E[k].t);
      put(i, j, D(M[i].x, M[i].y, E[s].t) + d[e] + D(M[j].x, M[j].y, E[e].t), way);
    }
  }
}
/** Where side s's way through the caves between territories i and j (indexes) is cut: the end of one of its tunnels into a cave that is sealed or whose bore has caved in, or the foot of a natural opening it no longer holds, nearest the two; or null. */
function supCaveCut(s, i, j) {
  const W = S.W, M = S.terr.m;
  let best = null, bd = Infinity;
  for (const T of S.tunnels || []) {
    if (!tunCave(T) || T.sh || !T.op || (T.nat ? supCaveWay(T, (p) => p >= 0 && teamOf(p) === s) : teamOf(T.o) !== s || tunOpen(T))) continue;
    for (const k of T.nat ? [1] : [0, 1]) {
      const t = k ? T.p[T.p.length - 1] : T.p[0], x = t % W, y = (t / W) | 0;
      if (!T.nat && (T.wk ? wkEnd(T, k) : tunEnd(T, k)) && !(T.cv && T.cv.length)) continue;
      const d = Math.min(ugD(x, y, M[i].x, M[i].y), ugD(x, y, M[j].x, M[j].y));
      if (d < bd) { bd = d; best = [x, y]; }
    }
  }
  return best;
}

/**
 * Side s's supply as things stand (worked out afresh): { s, n, own (1: it passes supply), src (its Command Bases' territories), w (what a step
 * between two costs: tiles, or Infinity), k (how: 1 land, 2 sea, 3 air, 4 through caves), lanes, ug (the ways through caves used: { i, j, way }), d (how far each is from a Command Base, Infinity: not
 * linked), up (the one it comes through: index, -1 none) }. `L` the land borders, if at hand.
 */
function supGraph(s, L) {
  const M = S.terr.m, n = M.length, own = new Uint8Array(n), src = [], w = new Float64Array(n * n).fill(Infinity), k = new Uint8Array(n * n), map = ttyMap(), G = { s, n, own, src, w, k, lanes: null, ug: [] };
  const mine = (p) => p >= 0 && teamOf(p) === s;
  M.forEach((m, i) => { own[i] = mine(m.o) ? 1 : 0; });
  for (const P of S.players) { if (P.out || P.absent || isWild(P.id) || !mine(P.id)) continue; const B = getE(P.lander); if (B && !B.dead && B.owner === P.id) { const i = map[tIdx(B.x, B.y)]; if (!src.includes(i)) src.push(i); } }
  for (const i of src) own[i] = 1;
  const D = (i, j) => dist(M[i].x, M[i].y, M[j].x, M[j].y), put = (i, j, how, c) => { if (i !== j && c < w[i * n + j]) { w[i * n + j] = w[j * n + i] = c; k[i * n + j] = k[j * n + i] = how; } };
  L = L || supLand();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (L[i * n + j]) put(i, j, 1, D(i, j));
  const over = (t, u) => { if (u >= 0 && map[t] !== map[u]) put(map[t], map[u], 1, D(map[t], map[u]) + 2); };
  for (const b of S.buildings) if (!b.dead && b.built && b.link && mine(b.owner)) { const t = tIdx(b.x, b.y); over(t, b.type === 'viaduct' ? viaLink(t) : b.type === 'ropeway' ? ropeLink(t) : -1); }
  if (S.tunnels) for (const T of S.tunnels) { if (tunCave(T)) continue; const e = tunEnd(T, 0); if (e && mine(e.owner)) over(T.p[0], tunLink(T.p[0])); } // (not one into a cave: the caves lie in no territory; supCaves)
  if (S.ug) supCaves(mine, (i, j, c, way) => { if (c < w[i * n + j]) { put(i, j, 4, c); G.ug = G.ug.filter((q) => !((q.i === i && q.j === j) || (q.i === j && q.j === i))); G.ug.push({ i, j, way }); } });
  for (const [id, u] of airLines()) { const b = getE(id); if (b && mine(b.owner)) { const t = tIdx(b.x, b.y); put(map[t], map[u], 3, D(map[t], map[u]) * 1.5 + 15); } }
  G.lanes = supLanes(s, own);
  for (const l of G.lanes) if (!supCut(l)) put(l.i, l.j, 2, D(l.i, l.j) * 1.5 + 10);
  return supSolve(G);
}
/** The shortest chains of G from its Command Bases (index `but` lost, unless a Command Base stands in it; index `and` taken): sets d and up. */
function supSolve(G, but = -1, and = -1) {
  const { n, w, own, src } = G, d = new Float64Array(n).fill(Infinity), up = new Int16Array(n).fill(-1), done = new Uint8Array(n);
  for (const i of src) d[i] = 0;
  for (;;) {
    let i = -1;
    for (let j = 0; j < n; j++) if (!done[j] && d[j] < Infinity && (i < 0 || d[j] < d[i])) i = j;
    if (i < 0) break;
    done[i] = 1;
    for (let j = 0; j < n; j++) if (!done[j] && (j === but ? src.includes(j) : own[j] || j === and) && d[i] + w[i * n + j] < d[j]) { d[j] = d[i] + w[i * n + j]; up[j] = i; }
  }
  if (but >= 0 || and >= 0) return { d, up };
  G.d = d; G.up = up;
  return G;
}
/** The territories (indexes) of G's side that would be out of supply without territory i: linked now, and only through it. */
function supLoss(G, i) {
  const r = supSolve(G, i), M = S.terr.m, out = [];
  for (let j = 0; j < G.n; j++) if (j !== i && M[j].o >= 0 && teamOf(M[j].o) === G.s && G.d[j] < Infinity && !(r.d[j] < Infinity)) out.push(j);
  return out;
}
/** What territory i would do for G's side: on, would it be supplied; back, how many of the side's it would link again. */
function supGain(G, i) {
  const r = supSolve(G, -1, i), M = S.terr.m;
  let back = 0;
  for (let j = 0; j < G.n; j++) if (j !== i && M[j].o >= 0 && teamOf(M[j].o) === G.s && !(G.d[j] < Infinity) && r.d[j] < Infinity) back++;
  return { on: r.d[i] < Infinity, back };
}

/** Is Supply lines on in this game? */
function supOn() { return !!(S.terr && S.terr.sup); }
/** Mast m's supply: 0 supplied, 1 its chain broken (the warning), 2 out of supply, 3 and no longer counting toward winning. */
function supState(m) { return !(m.s > 0) ? 0 : m.s < SUP.warn ? 1 : m.s < SUP.count ? 2 : 3; }
/** How many territories count for each side (by team number): those it holds, less those out of supply too long. */
function ttyCounts() {
  if (!S.terr.sup) return ttyHeld();
  const n = S.players.map(() => 0);
  for (const m of S.terr.m) if (m.o >= 0 && supState(m) < 3) n[teamOf(m.o)]++;
  return n;
}
/** How fast army robot u's weapons come ready: SUP.slow on ground of its side's that is out of supply. */
function supRate(u) {
  if (!S.terr.sup || u.inside) return 1;
  const m = ttyOf(tIdx(Math.floor(u.x), Math.floor(u.y)));
  return m && m.s >= SUP.warn && m.o >= 0 && teamOf(m.o) === teamOf(u.owner) ? SUP.slow : 1;
}

/**
 * Why mast m's chain is broken: back along the way its supply came, the first thing missing. [what, the mast there (id), the colony that did it
 * (-1), x, y (where to look)]: 1 a territory lost, 2 its sea lane blocked, 3 a Port at an end of it gone, 4 the Airship
 * line stopped, 5 the crossing gone (a bridge, a tunnel), 6 never linked, 7 the Command Base gone, 8 the way through the caves cut.
 */
function supWhy(m, G) {
  const M = S.terr.m, n = G.n;
  for (let c = m, g = 0; g <= n; g++) {
    if (!c.up) break;
    if (c.up < 0) return [7, c.id, -1, c.x, c.y];
    const q = M[c.up - 1], i = c.id - 1, j = q.id - 1;
    if (!G.own[j]) return [1, q.id, q.o, q.x, q.y];
    if (!(G.w[i * n + j] < Infinity)) {
      if (c.uk === 4) { const at = supCaveCut(G.s, i, j) || [q.x, q.y]; return [8, q.id, -1, at[0], at[1]]; }
      if (c.uk !== 2) return [c.uk === 3 ? 4 : 5, q.id, -1, q.x, q.y];
      for (const l of G.lanes) if ((l.i === i && l.j === j) || (l.i === j && l.j === i)) { const e = supCut(l), u = e && getE(e[3]); if (u) return [2, q.id, u.owner, Math.floor(u.x), Math.floor(u.y)]; }
      return [3, q.id, -1, q.x, q.y];
    }
    c = q;
  }
  return [6, m.id, -1, m.x, m.y];
}
/** Why, in words: 'Quiet Common was lost'. */
function supBecause(w) {
  const q = ttyName(S.terr.m[w[1] - 1]);
  return w[0] === 1 ? `${q} was lost` : w[0] === 2 ? `an enemy Destroyer blocks the sea lane to ${q}` : w[0] === 3 ? `the sea lane to ${q} lost a Port` : w[0] === 4 ? `the Airship line to ${q} stopped`
    : w[0] === 5 ? `the crossing to ${q} is gone` : w[0] === 7 ? 'the Command Base there is gone' : w[0] === 8 ? `the way through the caves to ${q} is cut` : 'no supply line reaches a Command Base';
}
/** Territories by name: 'Long Acre', 'Long Acre and Ring View', 'Long Acre, Ring View and 3 more'. */
function supNames(l) { const n = l.map(ttyName); return n.length < 2 ? n[0] || '' : n.length < 4 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : `${n.slice(0, 2).join(', ')} and ${n.length - 2} more`; }

/** Once a second: the blocked lanes, each side's chains, and what they put out of supply or back in it; one message for each change, however many territories it is. */
function supTick() {
  const T = S.terr, M = T.m, L = supLand(), ships = navalOk() ? S.bots.filter((u) => !u.dead && !u.inside && u.owner >= 0 && isWarship(u)) : [], was = T.sup.b, now = [];
  for (const m of M) if (m.o < 0 && (m.s || m.up)) supNew(m);
  const sides = supSides(), held = new Map(sides.map((s) => [s, ships.length ? supLanesOf(s) : []]));
  for (const s of sides) for (const l of held.get(s)) {
    const u = supShip(s, l, ships);
    if (!u) continue;
    const e = was.find((q) => q[0] === l.a.id && q[1] === l.b.id);
    now.push([l.a.id, l.b.id, e ? Math.min(e[2] + 1, 9999) : 1, u.id]);
  }
  T.sup.b = now;
  for (const s of sides) {
    const G = supGraph(s, L), warn = [], out = [], stop = [], back = [];
    for (const m of M) {
      if (m.o < 0 || teamOf(m.o) !== s) continue;
      const i = m.id - 1;
      if (G.d[i] < Infinity) {
        if (m.s >= SUP.warn) back.push(m);
        m.s = 0; m.up = G.up[i] < 0 ? -1 : G.up[i] + 1; m.uk = G.up[i] < 0 ? 0 : G.k[i * G.n + G.up[i]];
        delete m.wy;
        continue;
      }
      m.wy = supWhy(m, G);
      if (!m.s && !(S.time - (m.sa ?? -999) < SUP.again)) warn.push(m);
      m.s = Math.min((m.s || 0) + 1, 99999);
      if (m.s === SUP.warn) out.push(m); else if (m.s === SUP.count) stop.push(m);
    }
    for (const m of warn) m.sa = S.time;
    const them = (l) => (l.length > 1 ? 'they' : 'it');
    for (const P of S.players) {
      if (P.absent || isWild(P.id)) continue;
      if (teamOf(P.id) === s) {
        const base = S.teams ? 'your side\'s Command Bases' : 'your Command Base';
        if (warn.length) { const w = warn[0].wy; postMsg(P.id, `${w[0] === 6 ? `${supNames(warn)} ${warn.length > 1 ? 'have' : 'has'} no supply line to ${base}: ${them(warn)} ${warn.length > 1 ? 'go' : 'goes'}` : `${cap1(supBecause(w))}: ${supNames(warn)} ${warn.length > 1 ? 'go' : 'goes'}`} out of supply in ${SUP.warn} seconds.`, w[3], w[4], 'bad'); if (isMe(P.id)) sfx('alert'); }
        if (out.length) postMsg(P.id, `Out of supply: ${supNames(out)} (${supBecause(out[0].wy)}). No pay, your warbots there reload at half speed, and in ${fmtSecs(SUP.count - SUP.warn)} ${them(out)} no longer ${out.length > 1 ? 'count' : 'counts'} toward winning.`, out[0].wy[3], out[0].wy[4], 'bad');
        if (stop.length) postMsg(P.id, `${supNames(stop)} no longer ${stop.length > 1 ? 'count' : 'counts'} toward winning: still out of supply (${supBecause(stop[0].wy)}).`, stop[0].wy[3], stop[0].wy[4], 'bad');
        if (back.length) postMsg(P.id, `Back in supply: ${supNames(back)}. ${back.length > 1 ? 'They pay and count' : 'It pays and counts'} again.`, back[0].x, back[0].y, 'good');
      } else { const l = out.filter((m) => m.wy[2] >= 0 && teamOf(m.wy[2]) === teamOf(P.id)); if (l.length) postMsg(P.id, `You put ${l.length} of ${playerName(l[0].o, true)}'s territories out of supply: ${supNames(l)}.`, l[0].x, l[0].y, 'good'); }
    }
  }
}
function cap1(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
/** Side s's sea lanes as they are now (its territories, and its Command Bases'). */
function supLanesOf(s) {
  const own = S.terr.m.map((m) => (m.o >= 0 && teamOf(m.o) === s ? 1 : 0));
  for (const P of S.players) { if (P.out || P.absent || isWild(P.id) || teamOf(P.id) !== s) continue; const B = getE(P.lander); if (B && !B.dead && B.owner === P.id) own[ttyMap()[tIdx(B.x, B.y)]] = 1; }
  return supLanes(s, own);
}
/** Mast m changed hands: its supply starts afresh. */
function supNew(m) { m.s = 0; m.up = 0; m.uk = 0; delete m.wy; delete m.sa; }

/** A save's S.terr (checkSave): plain numbers, the masts on the map, every tile of the surface (`rows` high) some mast's. */
function ttyCheckSave(o, bad, rows) {
  const T = o.terr, obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), int = Number.isInteger, fin = Number.isFinite, who = (v) => int(v) && v >= -1 && v < o.players.length;
  if (!obj(T) || !Array.isArray(T.m) || !T.m.length || T.m.length > 64 || !Array.isArray(T.map) || !Array.isArray(T.clk) || T.clk.length !== o.players.length) bad();
  if (!T.m.every((m, k) => obj(m) && m.id === k + 1 && int(m.n) && m.n >= 0 && m.n < 256 && int(m.x) && int(m.y) && m.x >= 0 && m.y >= 0 && m.x < o.W && m.y < rows && who(m.o) && who(m.by) && who(m.h) && fin(m.c) && m.c >= 0 && m.c <= TERR.take && fin(m.t) && (m.al === undefined || fin(m.al)))) bad();
  if (T.map.length % 2 || T.map.length > 2 * o.W * rows || !T.map.every((v, k) => int(v) && (k % 2 ? v >= 0 && v < T.m.length : v > 0))) bad();
  if (T.sup != null) {
    const id = (v) => int(v) && v > 0;
    if (!obj(T.sup) || !Array.isArray(T.sup.b) || T.sup.b.length > 4096 || !T.sup.b.every((e) => Array.isArray(e) && e.length === 4 && id(e[0]) && id(e[1]) && int(e[2]) && e[2] >= 0 && id(e[3]))) bad();
    if (!T.m.every((m) => (m.s === undefined || (int(m.s) && m.s >= 0)) && (m.up === undefined || (int(m.up) && m.up >= -1 && m.up <= T.m.length)) && (m.uk === undefined || (int(m.uk) && m.uk >= 0 && m.uk <= 4)) && (m.sa === undefined || fin(m.sa)) &&
      (m.wy === undefined || (Array.isArray(m.wy) && m.wy.length === 5 && m.wy.every(int) && m.wy[1] >= 1 && m.wy[1] <= T.m.length && m.wy[2] >= -1 && m.wy[2] < o.players.length)))) bad();
  } else if (T.m.some((m) => m.s !== undefined)) bad();
  let n = 0;
  for (let k = 0; k < T.map.length; k += 2) n += T.map[k];
  if (T.post !== undefined && T.post !== 1) bad();
  if (n !== o.W * rows || !T.clk.every((v) => fin(v) && v >= 0) || !who(T.lead) || !fin(T.wn) || !fin(T.pay)) bad();
  for (const P of o.players) if (P.tty != null && !(obj(P.tty) && Array.isArray(P.tty.b) && P.tty.b.length <= 64 && P.tty.b.every((b) => obj(b) && int(b.m) && b.m >= 1 && b.m <= T.m.length && int(b.rid) && fin(b.t)))) bad();
}
/** The fingerprint's share (hashState): int and num are its own. */
function ttyHash(int, num) {
  const T = S.terr;
  int(-7101); int(T.lead); num(T.pay);
  for (const m of T.m) { int(m.o); int(m.by); num(m.c); }
  for (const v of T.clk) num(v);
  if (!T.sup) return;
  int(-7102);
  for (const m of T.m) { int(m.s || 0); int(m.up || 0); int(m.uk || 0); num(m.sa ?? -1); for (const v of m.wy || []) int(v); }
  for (const e of T.sup.b) for (const v of e) int(v);
}

/* ------------------------------------------------------------------ how a computer colony plays it */

/** Territories: the foe everyone goes for before their own rival: a colony of the side whose winning clock runs, or -1. */
function ttyRival(p) {
  const s = S.terr.lead;
  if (s < 0 || s === teamOf(p)) return -1;
  const L = getE(S.players[p].lander);
  let b = -1, bd = Infinity;
  for (const Q of S.players) {
    if (Q.out || Q.absent || isWild(Q.id) || teamOf(Q.id) !== s || !foes(Q.id, p)) continue;
    const E = getE(Q.lander), d = L && E ? dist2(L.x, L.y, E.x, E.y) : Q.id;
    if (d < bd) { bd = d; b = Q.id; }
  }
  return b;
}

/*
 * A computer colony's bands (P.tty = { b: [{ m (the mast's id), rid (its rally flag), t (sent), q (quiet since), k ('take',
 * 'hit', 'guard' or 'sea') }], at (next look), no: { mast id: not again before }, hit (its last strike), sea (its last
 * landing), sail: { m, t }, st (its last Outpost for a territory), sk: { mast id: no Outpost before }, g (gathering until) }). They fight as any flag's warbots do, and it plays fair: what it sends comes out of its
 * garrisons, and it goes by what stands round a mast now. Every TTY_AI.every s, most pressing first:
 * All of it within its reach (ttyZones): the ground it has built up and one territory past it. Most pressing first:
 *   1. an enemy side's winning clock runs: a real assault on the territory of its nearest our own front, everything it can spare
 *      once under `rush` s are left; without the army it masses one;
 *   2. one of its own is being taken, or an enemy stands by it: enough to drive them off, or nobody;
 *   3. free ones (no one's), nearest first: `scouts` warbots, that stand there while its Outpost goes up (ttySettle), then on to the next;
 *   4. the enemy's next door, with nothing free left: one strike at a time by a force that can keep it (`force` at least), gathered first
 *      (`gather` s: g) if it's spread out; one that changed hands under `swap` s ago only with `sure` times that;
 *   5. its own nearest the enemy: a small guard each, no more than `guard` of its army in all.
 * Across water: a landing on a mast's shore once it has a Ferry (ttySail), and its bridges head for one (aiCrossTarget).
 */
const TTY_AI = { every: 4, from: { easy: 210, medium: 150, normal: 110, hard: 80, warlord: 60, sovereign: 60 }, bands: { easy: 1, medium: 2, normal: 2, hard: 3, warlord: 3, sovereign: 4 }, scouts: 2, near: 7,
  rush: 240, guard: 0.3, strike: 80, give: 240, rest: 150, sea: 90, quiet: 5, link: 10, port: 90,
  force: 5, swap: 240, soon: 90, sure: 2, gather: 90, settle: 40, from2: 150, stay: 150, skip: 180, kit: 300 };

/**
 * A computer colony grows outward (the owner, Dec 22 2026: "build and capture the zones naturally as they expand, maybe 1 zone past
 * their built-up regions", no runners across the map to grab one and grab it back). Built up: a territory with a finished
 * Outpost, Keep, Port or Command Base of its own in it, or two other buildings (not walls, bridges or bunkers, nor the Barracks and
 * Repair Stations that move with its front: ttyBuilt). Its reach: those, and the ones
 * they share a border with that robots can cross. Holding a mast alone doesn't stretch it; building there does (ttySettle).
 * { b (built up), r (within reach), h (how many borders from its built-up ground, 99 none by land) }, by mast index.
 */
function ttyZones(p, L) {
  const n = S.terr.m.length, c = ttyBuilt(p), h = new Uint8Array(n).fill(99), q = [];
  for (let i = 0; i < n; i++) if (c[i] >= 2) { h[i] = 0; q.push(i); }
  for (let k = 0; k < q.length; k++) for (let j = 0; j < n; j++) if (L[q[k] * n + j] && h[j] === 99) { h[j] = h[q[k]] + 1; q.push(j); }
  return { b: h.map((v) => (v === 0 ? 1 : 0)), r: h.map((v) => (v <= 1 ? 1 : 0)), h };
}
/**
 * What colony p has built in each territory, by mast index: 2 and up is built up (ttyZones). A Barracks and a Repair Station don't
 * count, or the pair a rival moves up behind its front (aiMoveUp, js/ai.js) would stretch its reach by a territory each time; and
 * it puts those only in a territory built up without them (aiFront, aiSearchSpot).
 */
function ttyBuilt(p) {
  const map = ttyMap(), c = new Uint16Array(S.terr.m.length);
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner !== p) continue;
    const d = BDEFS[b.type];
    if (d.ramp || d.earthwork || b.link || b.type === 'wall' || b.type === 'gate' || b.type === 'magpylon' || b.type === 'bunker' || b.type === 'barracks' || b.type === 'repair') continue;
    c[map[tIdx(b.x, b.y)]] += b.type === 'lander' || b.type === 'outpost' || b.type === 'keep' || d.port ? 2 : 1;
  }
  return c;
}
/**
 * The next territory built up: one it holds without a building there first, else the nearest free one in reach. An Outpost by
 * its mast, on the side toward home, where its Workers can walk and no enemy gun reaches; what it builds next follows on that
 * land. A place where none can go (or whose Outpost keeps falling) is passed over for TTY_AI.skip s.
 * By a mast it holds it may build however far that is from its land (ttyPost): so one it has landed at gets an Outpost too, its Workers brought
 * by Ferry, one such site at a time beside the one at home, once it has a Ferry, and given up (its goods back) after TTY_AI.kit s with nobody there.
 */
function ttySettle(p, lander, A, Z, foe) {
  if (S.time < TTY_AI.from2 || S.time - (A.st ?? -999) < TTY_AI.settle) return;
  const post = S.terr.post, zone = post ? seaZones() : S.zone, home = post && S.region ? seaHome(p, zone) : S.zone[tIdx(lander.x, lander.y)], over = (t) => !!post && zone[t] !== home;
  let sea = false; // (a site across the water already)
  if (post) for (const b of S.buildings.slice()) {
    if (b.dead || b.built || b.owner !== p || b.type !== 'outpost' || !b.fromStore || !over(tIdx(b.x, b.y))) continue;
    if (S.time - b.born > TTY_AI.kit && !b.builder && b.fw !== 6) undoSite(b); else sea = true;
  }
  const busy = S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'outpost' && !b.built && !(b.fromStore && over(tIdx(b.x, b.y)))); // (one going up at home: it holds up the next there, not one over the water)
  if ((busy && !post) || aiSiteCount(p) > (S.players[p].siteCap || aiLevel(p).maxSites) || !aiAffordable(p, 'outpost')) return;
  const T = S.terr, map = ttyMap(), sk = A.sk || (A.sk = {}), hz = S.zone[tIdx(lander.x, lander.y)];
  const boat = !!post && S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].ferry);
  const has = post ? S.buildings.filter((b) => !b.dead && !b.built && b.owner === p && b.type === 'outpost').map((b) => map[tIdx(b.x, b.y)]) : []; // (one going up there already, for whatever need: aiDryUp, aiNukeFort)
  const l = T.m.filter((m) => { const k = m.id - 1; return !Z.b[k] && !has.includes(k) && (over(tIdx(m.x, m.y)) ? !sea && (Z.r[k] || (m.o === p && boat)) : Z.r[k] && !busy) && (m.o === p || m.o < 0) && foe[k] < 2 && S.time >= (sk[m.id] || 0); })
    .sort((a, b) => (a.o === p ? 0 : 1) - (b.o === p ? 0 : 1) || dist2(a.x, a.y, lander.x, lander.y) - dist2(b.x, b.y, lander.x, lander.y) || a.id - b.id);
  if (!l.length) return;
  A.st = S.time;
  const m = l[0], z = S.zone[tIdx(m.x, m.y)], c = [];
  sk[m.id] = S.time + TTY_AI.skip;
  for (let j = Math.max(1, m.y - 14); j <= Math.min(S.H - 2, m.y + 14); j++) for (let i = Math.max(1, m.x - 14); i <= Math.min(S.W - 2, m.x + 14); i++) {
    const t = tIdx(i, j);
    if (map[t] !== m.id - 1 || S.zone[t] !== z || S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || S.ramp[t] || S.fert[t] || (S.owner[t] !== p && !(S.owner[t] < 0 && (inReach(p, t) || (post && ttyPost(p, t)))))) continue;
    const d = dist(i, j, m.x, m.y);
    if (d >= 2) c.push([Math.abs(d - 3) + dist(i, j, lander.x, lander.y) * 0.15, t]);
  }
  c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (let k = 0, asked = 0; k < c.length && asked < 40; k++) {
    const t = c[k][1], i = t % S.W, j = (t / S.W) | 0;
    if (gunCovers(p, t) || dangerAt(p, i, j) || rivalLandNear(p, i, j, 3)) continue;
    asked++;
    if (!canPlace(p, 'outpost', i, j, true).ok || wouldBlock(t) || (z === hz && !over(t) && diffAtLeast('hard') && aiOverreach(p, i, j, AI_WALK.site, false))) continue;
    const r = placeSite(p, 'outpost', i, j);
    if (r.ok) { S.players[p].lastExpand = S.time; if (r.building && m.o === p) r.building.prio = 'high'; }
    return;
  }
}

/** Where a band of p's stands at mast m: open ground within reach of it, out of enemy guns' reach if there is any, the side toward (x, y). -1: none. */
function ttySpot(p, m, x, y) {
  const R = TERR.reach - 1, z = S.zone[tIdx(m.x, m.y)];
  let b = -1, bs = Infinity;
  for (let j = Math.ceil(m.y - R); j <= m.y + R; j++) for (let i = Math.ceil(m.x - R); i <= m.x + R; i++) {
    if (!inMap(i, j) || dist2(i, j, m.x, m.y) > R * R) continue;
    const t = tIdx(i, j);
    if (!walkable(t) || S.bAt[t] || S.zone[t] !== z || t === tIdx(m.x, m.y)) continue;
    const s = dist(i, j, m.x, m.y) + dist(i, j, x, y) * 0.3 + (gunCovers(p, t) ? 100 : 0);
    if (s < bs) { bs = s; b = t; }
  }
  return b;
}

function ttyAi(p, lander) {
  const P = S.players[p], T = S.terr, D = S.difficulty;
  if (!warOn()) return;
  const A = P.tty || (P.tty = { b: [], at: 0, no: {}, hit: -999, sea: -999 });
  if (S.time < A.at) return;
  A.at = S.time + TTY_AI.every;
  if (S.time < (TTY_AI.from[D] || 100)) return;
  const side = teamOf(p), held = ttyCounts(), need = ttyNeed(), N2 = TTY_AI.near * TTY_AI.near, at = (id) => A.b.find((b) => b.m === id);
  // What stands by each mast now, and the army.
  const foe = T.m.map(() => 0), own = T.m.map(() => 0);
  let army = 0;
  for (const u of S.bots) {
    if (u.dead || !(u.owner >= 0) || !isArmy(u)) continue;
    if (u.owner === p) army++;
    if (u.inside || isWild(u.owner) || !botArmed(u)) continue;
    for (let k = 0; k < T.m.length; k++) if (dist2(u.x, u.y, T.m[k].x + 0.5, T.m[k].y + 0.5) <= N2) { if (foes(u.owner, p)) foe[k]++; else own[k]++; break; }
  }
  // Supply lines: what a territory is worth for them, all of it to be seen on the map. cuts: how many of its holder's (its own side's, if ours) go
  // out of supply without it; gain: would it be supplied, and how many of ours it links again.
  const L = supLand(), G = T.sup ? supGraph(side, L) : null, Z = ttyZones(p, L), near = (m) => !!Z.r[m.id - 1], GS = new Map([[side, G]]), CM = new Map(), GM = new Map();
  const cuts = (m) => { if (!G || m.o < 0) return 0; if (!CM.has(m.id)) { const s = teamOf(m.o); if (!GS.has(s)) GS.set(s, supGraph(s, L)); CM.set(m.id, supLoss(GS.get(s), m.id - 1).length); } return CM.get(m.id); };
  const gain = (m) => { if (!G) return { on: true, back: 0 }; if (!GM.has(m.id)) GM.set(m.id, supGain(G, m.id - 1)); return GM.get(m.id); };
  const ours = (m) => m.o >= 0 && !foes(m.o, p), urgent = T.lead >= 0 && T.lead !== side, left = urgent ? TERR.hold - T.clk[T.lead] : 999;
  const send = (m, n, k, storm) => {
    const s = ttySpot(p, m, lander.x, lander.y);
    if (s < 0) return 0;
    const b = at(m.id), r0 = b && rallyById(b.rid), x = r0 ? Math.floor(r0.x) : s % S.W, y = r0 ? Math.floor(r0.y) : (s / S.W) | 0;
    const r = sendToRally(p, x, y, n, storm ? 'all' : true, k !== 'hit', k === 'hit');
    if (!r.sent) return 0;
    if (k === 'hit' && G) A.lk = [(A.lk ? A.lk[0] : 0) + 1, (A.lk ? A.lk[1] : 0) + (cuts(m) ? 1 : 0)]; // (how many strikes, and how many of them at a link: the tools read it)
    if (b) { b.t = S.time; b.q = 0; b.rid = r.rally.id; if (k === 'hit') b.k = k; } else A.b.push({ m: m.id, rid: r.rally.id, t: S.time, q: 0, k });
    return r.sent;
  };
  const spare = (m, storm) => { const s = ttySpot(p, m, lander.x, lander.y); return s < 0 ? { n: 0, shields: 0 } : aiSpare(p, { x: s % S.W, y: (s / S.W) | 0 }, storm ? 'storm' : 'flag'); };
  const move = (b, m) => { // (a band goes on to mast m)
    const r = rallyById(b.rid), s = ttySpot(p, m, r.x, r.y);
    if (s < 0) return false;
    r.x = (s % S.W) + 0.5; r.y = ((s / S.W) | 0) + 0.5; b.m = m.id; b.t = S.time; b.q = 0; b.k = 'take';
    for (const u of rallyMembers(r.id)) u.march = 0;
    return true;
  };
  // An enemy's mast is no prize for runners: it takes a real force, and after it changed hands a real wait or a far stronger one, so no two
  // colonies pass the same one to and fro.
  const force = (m, sh) => Math.max(TTY_AI.force, Math.ceil((foe[m.id - 1] + guns(m, sh)) * 1.5) + 2), fresh = (m) => S.time - (m.t || -999), settled = (m, n) => fresh(m) >= TTY_AI.swap || (fresh(m) >= TTY_AI.soon && n >= force(m, 0) * TTY_AI.sure);
  const guns = (m, sh) => (m.o >= 0 && foes(m.o, p) ? Math.ceil(aiFire(aiGuards(m.o, m.x, m.y, 2, null), sh) - 1e-9) : 0);
  // The bands out: on to the next free one, kept as a guard, or home.
  const exposed = T.m.filter((m) => m.o === p && near(m)).map((m) => ({ m, d: Math.min(...T.m.filter((q) => q.o >= 0 && !ours(q)).map((q) => dist(q.x, q.y, m.x, m.y)), 99) - Math.min(4, cuts(m)) * TTY_AI.link })).sort((a, b) => a.d - b.d || a.m.id - b.m.id); // (its links before its dead ends)
  const per = T.lead === side ? 3 : 2, posts = new Set(urgent || S.time < (A.g || 0) ? [] : exposed.slice(0, Math.floor((army * TTY_AI.guard) / per)).map((e) => e.m.id));
  for (const b of A.b.slice()) {
    const m = T.m[b.m - 1], r = rallyById(b.rid), us = r ? rallyMembers(r.id) : [], drop = () => { A.b.splice(A.b.indexOf(b), 1); };
    if (!us.length) { if (S.time - b.t > 15) { if (!ours(m)) A.no[m.id] = S.time + (b.k === 'hit' ? TTY_AI.rest / 2 : 40); drop(); } continue; } // (beaten off, or called home)
    const k = b.m - 1;
    if (!ours(m)) {
      // (Outnumbered two to one on the way to a free one, or too long at it: called home.)
      // (Or it is an enemy's by now, and scouts or a guard come too late to take it back with less than a force for it: they leave it.)
      const late = (b.k === 'take' || b.k === 'guard') && m.o >= 0 && us.length < force(m, 0) * (fresh(m) < TTY_AI.swap ? TTY_AI.sure : 1);
      if (late || (b.k === 'take' && foe[k] > us.length * 2) || S.time - b.t > TTY_AI.give) { recallRally(r.id); A.no[m.id] = S.time + TTY_AI.rest; drop(); }
      continue;
    }
    if (foe[k] || m.by >= 0) { b.q = 0; continue; }
    if (!b.q) b.q = S.time;
    if (S.time - b.q < TTY_AI.quiet) continue;
    const z = S.zone[tIdx(Math.floor(r.x), Math.floor(r.y))];
    const next = T.m.filter((q) => !ours(q) && near(q) && S.zone[tIdx(q.x, q.y)] === z && !at(q.id) && S.time >= (A.no[q.id] || 0) && (q.o < 0 ? foe[q.id - 1] < us.length : b.k === 'hit' && us.length >= force(q, 0) && settled(q, us.length) && held[side] < need) && (gain(q).on || cuts(q)))
      .sort((a, c) => (gain(c).back ? 1 : 0) - (gain(a).back ? 1 : 0) || dist2(a.x, a.y, r.x, r.y) - dist2(c.x, c.y, r.x, r.y))[0];
    if (next && move(b, next)) continue;
    if (b.k !== 'hit' && !Z.b[b.m - 1] && near(m) && S.time - b.q < TTY_AI.stay) continue; // (it stays while its Outpost goes up)
    if (posts.has(m.id) || b.k === 'sea') { b.k = b.k === 'sea' ? 'sea' : 'guard'; us.slice(per + (b.k === 'sea' ? 1 : 0)).forEach(callBack); continue; }
    recallRally(r.id); drop();
  }
  if (S.winner < 0) ttySettle(p, lander, A, Z, foe);
  if ((P.starved || P.breakout) && !(urgent && P.starved === -2)) return; // (shut in and starved: breaking out comes first)
  const out = (k) => A.b.filter((b) => b.k === k).length, hz = S.zone[tIdx(lander.x, lander.y)];
  const far = (m) => dist(m.x, m.y, lander.x, lander.y);
  const cost = (m) => far(m) + foe[m.id - 1] * 5 + guns(m, 0) * 6 + (S.zone[tIdx(m.x, m.y)] === hz ? 0 : 60) -
    (G ? Math.min(4, (m.o >= 0 && foes(m.o, p) ? cuts(m) : 0) + gain(m).back * 2) * TTY_AI.link - (gain(m).on || cuts(m) || (urgent && teamOf(m.o) === T.lead) ? 0 : 40) : 0);
  // 1) An enemy side about to win: a real assault on the territory of its that lies nearest our own front (of those as near, the one that puts the
  // most out of supply), not runners to a far mast nobody guards.
  if (urgent) {
    const storm = left < TTY_AI.rush, T1 = T.m.filter((m) => m.o >= 0 && teamOf(m.o) === T.lead), h = (m) => Z.h[m.id - 1], front = Math.min(...T1.map(h));
    const l = T1.filter((m) => h(m) <= Math.max(1, front) && (storm || S.time >= (A.no[m.id] || 0))).sort((a, b) => cost(a) - cost(b) || a.id - b.id);
    for (const m of l.slice(0, 3)) {
      const b = at(m.id), r = b && rallyById(b.rid), on = r ? rallyMembers(r.id).length : 0, sp = spare(m, storm), want = Math.max(TTY_AI.force + 1, Math.ceil((foe[m.id - 1] + guns(m, sp.shields)) * 1.3) + 3) * (!storm && fresh(m) < TTY_AI.swap ? TTY_AI.sure : 1); // (one that just changed hands: twice that, till the last minutes)
      if (on >= want) return; // (on its way)
      if (sp.n + on < want && !(storm && sp.n + on >= TTY_AI.force)) continue;
      if (send(m, Math.min(sp.n, want - on + 4), 'hit', storm)) { A.hit = S.time; return; }
    }
    const m = l[0] || T1[0];
    if (m) { const want = Math.max(8, Math.ceil((foe[m.id - 1] + guns(m, 0)) * 1.3) + 5); if (!(P.massFor && S.time <= P.massFor.until && P.massFor.need >= want)) P.massFor = { need: want, until: S.time + 60, march: true }; }
  }
  // 2) Its own (or its team's), with an enemy at it.
  for (const m of G ? T.m.slice().sort((a, b) => cuts(b) - cuts(a) || a.id - b.id) : T.m) {
    const k = m.id - 1;
    if (!ours(m) || !near(m) || !(foe[k] || (m.by >= 0 && foes(m.by, p))) || (m.o !== p && S.players[m.o].ai)) continue;
    const want = Math.max(3, Math.ceil(foe[k] * 1.4) + 1), sp = spare(m); // (enough to hold it, or it is left)
    if (own[k] >= want || sp.n + own[k] < Math.min(want, foe[k] + 1) || S.time < (A.no[m.id] || 0)) continue;
    if (send(m, want - own[k], 'guard')) { A.no[m.id] = S.time + 15; return; }
  }
  // 3) The free ones.
  if (out('take') < (TTY_AI.bands[D] || 2)) {
    const m = T.m.filter((q) => q.o < 0 && near(q) && !at(q.id) && foe[q.id - 1] < 2 && S.time >= (A.no[q.id] || 0) && S.zone[tIdx(q.x, q.y)] === hz && gain(q).on).sort((a, b) => far(a) - gain(a).back * 20 - far(b) + gain(b).back * 20 || a.id - b.id)[0];
    if (m && spare(m).n >= TTY_AI.scouts && send(m, TTY_AI.scouts, 'take')) return;
  }
  // 4) The enemy's next door, once nothing free is left in reach: short of the share that wins (or where it has built itself), the cheapest, with a force that can keep it.
  const lvl = aiLevel(p);
  if (S.time > lvl.grace && S.time - A.hit > TTY_AI.strike && !out('hit') && !T.m.some((q) => q.o < 0 && near(q) && S.zone[tIdx(q.x, q.y)] === hz && S.time >= (A.no[q.id] || 0))) {
    const l = T.m.filter((m) => m.o >= 0 && foes(m.o, p) && near(m) && (held[side] < need || Z.b[m.id - 1]) && !at(m.id) && S.time >= (A.no[m.id] || 0)).sort((a, b) => cost(a) - cost(b) || a.id - b.id);
    const lot = S.time < (A.g || 0) && S.time > A.g - TTY_AI.gather / 2; // (gathered long enough: its forts' last ones too)
    let ask = Infinity;
    for (const m of l.slice(0, 5)) {
      const sp = spare(m, lot), want = force(m, sp.shields) * (fresh(m) < TTY_AI.swap ? TTY_AI.sure : 1);
      if (sp.n >= want && settled(m, sp.n) && send(m, Math.min(want + 2, sp.n), 'hit', lot)) { A.hit = S.time; A.g = 0; return; }
      if (fresh(m) >= TTY_AI.swap) ask = Math.min(ask, want + 2);
    }
    // (The army for the easiest of them, but spread out: it gathers it, the guards at quiet masts home and its forts' keepers with them, then goes with the lot.)
    if (ask <= army * 0.75 && S.time - (A.g || -999) > TTY_AI.gather * 2) A.g = S.time + TTY_AI.gather;
    if (ask < Infinity && S.time < (A.g || 0) && !(P.massFor && S.time <= P.massFor.until && P.massFor.need >= ask)) P.massFor = { need: ask, until: S.time + 20, march: true };
  }
  // 5) A guard at its own nearest the enemy.
  for (const e of exposed) {
    if (!posts.has(e.m.id) || own[e.m.id - 1] >= per || S.time < (A.no[e.m.id] || 0) || army < 6) continue;
    if (spare(e.m).n < per + 1) break;
    A.no[e.m.id] = S.time + 30;
    if (send(e.m, per - own[e.m.id - 1], 'guard')) return;
  }
  ttySail(p, lander, A, hz, foe, cost, Z);
}

/** Across water: a Ferry tied up at a Port of p's lands a band by a mast it can't walk to, free or an enemy's, and the band goes on to stand by it. */
function ttySail(p, lander, A, hz, foe, cost, Z) {
  if (!navalMap()) return;
  const P = S.players[p], T = S.terr;
  const zone = seaZones(), home = S.region ? seaHome(p, zone) : hz; // (Ithaca I: what it can't walk to, whatever Viaduct or ferry line joins the shores)
  if (ttyPort(p, A, zone, home, foe, Z)) return;
  // (A band ashore from the last one: it goes to the mast.)
  if (A.sail) {
    const m = T.m[A.sail.m - 1], z = zone[tIdx(m.x, m.y)], r = S.rallies.find((q) => q.owner === p && q.landing >= A.sail.t && zone[tIdx(Math.floor(q.x), Math.floor(q.y))] === z && !A.b.some((b) => b.rid === q.id));
    if (r) {
      const s = ttySpot(p, m, r.x, r.y);
      if (s >= 0) { r.x = (s % S.W) + 0.5; r.y = ((s / S.W) | 0) + 0.5; for (const u of rallyMembers(r.id)) u.march = 0; A.b.push({ m: m.id, rid: r.id, t: S.time, q: 0, k: 'sea' }); }
      A.sail = null;
    } else if (S.time - A.sail.t > 240) { A.no[m.id] = S.time + TTY_AI.rest; A.sail = null; }
    return;
  }
  if (S.time - A.sea < TTY_AI.sea) return;
  const f = S.bots.find((u) => !u.dead && u.owner === p && BOTS[u.type].ferry && u.inside && !u.landing && !u.path && BDEFS[(getE(u.inside) || lander).type].port);
  if (!f) return;
  const port = getE(f.inside), avail = rallyAvailable(p, port.x, port.y, true);
  if (avail < 3) return;
  A.sea = S.time;
  const urgent = T.lead >= 0 && T.lead !== teamOf(p), over = (m) => zone[tIdx(m.x, m.y)] !== home;
  // (One shore at a time: not while one it holds over there has no Port or building yet; and the nearest first, or one next to what it has built up there.)
  if (!urgent && T.m.some((m) => m.o === p && over(m) && !Z.b[m.id - 1])) return;
  const D = (m) => dist(m.x, m.y, port.x, port.y), first = Math.min(...T.m.filter((m) => over(m) && !(m.o >= 0 && !foes(m.o, p))).map(D), 1e9);
  const l = T.m.filter((m) => over(m) && (Z.r[m.id - 1] || D(m) <= first + 6) && (m.o < 0 || S.time - (m.t || -999) >= TTY_AI.swap) && (m.o < 0 || (foes(m.o, p) && (urgent || ttyCounts()[teamOf(p)] < ttyNeed()))) && !A.b.some((b) => b.m === m.id) && S.time >= (A.no[m.id] || 0) && foe[m.id - 1] + 2 <= Math.min(avail, FERRY_SEATS))
    .sort((a, b) => (a.o >= 0 ? 25 : 0) + cost(a) - (b.o >= 0 ? 25 : 0) - cost(b) || a.id - b.id);
  for (const m of l.slice(0, 2)) {
    const z = zone[tIdx(m.x, m.y)];
    let b = null, bd = Infinity;
    for (let j = Math.max(1, m.y - 16); j <= Math.min(S.H - 2, m.y + 16); j++) for (let i = Math.max(1, m.x - 16); i <= Math.min(S.W - 2, m.x + 16); i++) {
      const t = tIdx(i, j), d = dist2(i, j, m.x, m.y) + (gunCovers(p, t) ? 400 : 0);
      if (d >= bd || zone[t] !== z || S.terrain[t] !== T_GROUND || S.bAt[t] || landingBlocked(p, f, i, j)) continue;
      bd = d; b = { i, j };
    }
    if (!b) continue;
    if (!orderLanding(p, f, b.i, b.j, Math.min(FERRY_SEATS, avail, Math.max(m.o >= 0 ? TTY_AI.force : 3, foe[m.id - 1] * 2 + 2 + (m.o >= 0 ? 2 : 0))))) { A.sail = { m: m.id, t: S.time }; return; }
  }
}
/**
 * Supply lines: a territory it holds across the water with no line home gets a Port (a Ferry founds it: orderFoundPort), so
 * a sea lane supplies it: the shore of that territory nearest its mast, clear of enemy guns. True if one is on its way.
 */
function ttyPort(p, A, zone, home, foe, Z) {
  const F = S.bots.filter((u) => !u.dead && u.owner === p && u.landing && u.landing.found);
  // (One waiting at home for its kit: the Port goes High and the Bot Foundry rests till it is in, as for the island Ports of Long Haul: Seas
  // (aiSeas, which sees to its own); still short after AI_SEAS.kitWait s, it's called off.)
  if (!seasOn()) for (const u of F) {
    const at = u.landing.loaded ? null : getE(u.inside);
    if (!at || at.dead) continue;
    if (S.time - u.landing.since < AI_SEAS.kitWait) { S.players[p].seaKit = S.time; at.prio = 'high'; continue; }
    for (const v of S.bots) if (!v.dead && v.task && v.task.type === 'board' && v.task.ferry === u.id) v.task = null;
    for (const v of ferryAboard(u)) { v.ferryWait = null; v.inside = 0; v.task = null; }
    u.aboard = []; u.landing = null; ferryChanged();
  }
  if (S.time - (A.port ?? -999) < TTY_AI.port || F.length) return false;
  const T = S.terr, map = ttyMap(), l = T.m.filter((m) => m.o === p && (m.s > 0 || !Z.b[m.id - 1]) && !foe[m.id - 1] && !(m.by >= 0) && zone[tIdx(m.x, m.y)] !== home);
  if (!l.length || (playerGoods(p).cement || 0) < PORT_FOUND.cost.cement) return false;
  const f = S.bots.find((u) => { const b = !u.dead && u.owner === p && BOTS[u.type].ferry && u.inside && !u.landing && !u.path && !u.manual && getE(u.inside); return !!b && BDEFS[b.type].port && !(T.m[map[tIdx(b.x, b.y)]].s > 0); });
  if (!f) {
    // (No Ferry at all: one from its Port at home.)
    const y = S.buildings.find((b) => !b.dead && b.built && b.owner === p && b.type === 'port' && !(T.m[map[tIdx(b.x, b.y)]].s > 0));
    if (y && !botBanned(p, 'ferry') && !S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].ferry) && !(y.yard && y.yard.ferry)) { orderAtYard(y, 'ferry', 1); A.port = S.time; }
    return false;
  }
  A.port = S.time;
  for (const m of l) {
    if (S.buildings.some((b) => !b.dead && b.owner === p && BDEFS[b.type].port && map[tIdx(b.x, b.y)] === m.id - 1)) continue; // (it has one: its lane is blocked, or it goes up)
    let b = null, bd = Infinity;
    for (let j = Math.max(1, m.y - 20); j <= Math.min(S.H - 2, m.y + 20); j++) for (let i = Math.max(1, m.x - 20); i <= Math.min(S.W - 2, m.x + 20); i++) {
      const t = tIdx(i, j), d = dist2(i, j, m.x, m.y);
      if (d >= bd || map[t] !== m.id - 1 || S.terrain[t] !== T_GROUND || S.bAt[t] || gunCovers(p, t) || foundPortBlocked(p, f, i, j)) continue;
      bd = d; b = { i, j };
    }
    if (b && !orderFoundPort(p, f, b.i, b.j)) return true;
  }
  return false;
}
/**
 * Supply lines at sea (aiNavy), with the Destroyers it has free. First a blocked lane of its own that something hangs on: at the
 * ship in it, if it brings as many as are there. Then one ship in the enemy lane that puts most of theirs out of supply, off
 * the reach of their Coastal Batteries; it stays while that lane matters. Returns the ships it has spoken for.
 */
function supNavy(p, free, foeDs, covered) {
  const out = new Set(), T = S.terr, A = S.players[p].tty;
  if (!T || !T.sup || !A || !free.length) return out;
  const L = supLand(), side = teamOf(p), comp = seaNet().comp, G = supGraph(side, L);
  for (const e of T.sup.b) {
    const l = G.lanes.find((q) => q.a.id === e[0] && q.b.id === e[1]), v = l && getE(e[3]);
    if (!v || v.dead || v.inside || (e[2] >= SUP.sit && !T.m.some((m) => m.s > 0 && m.o >= 0 && teamOf(m.o) === side))) continue;
    const us = free.filter((u) => !out.has(u.id) && shipComps(u).includes(comp[tIdx(Math.floor(v.x), Math.floor(v.y))])), them = foeDs.filter((q) => dist2(q.x, q.y, v.x, v.y) <= 100).length;
    if (!us.length || us.length < them || covered(v.x, v.y, BDEFS.coastal.range + 1)) continue;
    for (const u of us) { if (!(u.task && u.task.type === 'nattack' && u.task.target === v.id)) { orderNavy(p, [u.id], 'attack', v.id); u.navAt = S.time; } out.add(u.id); }
    return out;
  }
  const u = free.find((q) => q.id === A.blk) || free.find((q) => q.hp >= q.maxHp * 0.7 && !out.has(q.id));
  let best = null, bs = 0;
  for (const s of supSides()) {
    if (s === side || !u) continue;
    const E = supGraph(s, L);
    if (!E.lanes.length || !foes(E.lanes[0].a.owner, p)) continue;
    for (const l of E.lanes) {
      const c = shipComps(u);
      if (!c.includes(comp[l.r[0]])) continue;
      // (what hangs on this lane, with every lane one ship there would block)
      const t = supSpot(l, foeDs, covered, u);
      if (t < 0) continue;
      const w = E.w.slice(), k = E.w;
      for (const q of E.lanes) if (q.r.some((a) => dist2(a % S.W, (a / S.W) | 0, t % S.W, (t / S.W) | 0) <= SUP.lane * SUP.lane) && E.k[q.i * E.n + q.j] === 2) w[q.i * E.n + q.j] = w[q.j * E.n + q.i] = Infinity;
      E.w = w;
      const r = supSolve(E, E.n, -1); // (no territory lost: only the lanes)
      E.w = k;
      let n = 0;
      T.m.forEach((m, i) => { if (m.o >= 0 && teamOf(m.o) === s && (E.d[i] < Infinity || m.wy && m.wy[0] === 2) && !(r.d[i] < Infinity)) n++; });
      const v = n * 10 + (T.lead === s ? 5 : 0) - dist(t % S.W, (t / S.W) | 0, u.x, u.y) * 0.05;
      if (n && v > bs) { bs = v; best = t; }
    }
  }
  A.blk = best === null ? 0 : u.id;
  if (best !== null) {
    out.add(u.id);
    const k = u.task;
    if (!(k && (k.type === 'nhold' || k.type === 'nmove') && dist2(k.i, k.j, best % S.W, (best / S.W) | 0) <= 2)) orderNavy(p, [u.id], 'move', 0, best % S.W, (best / S.W) | 0);
  }
  return out;
}
/** Where in lane l a ship would sit: the open water of it furthest from its Ports, no enemy Destroyer or Battery by it; -1 none. (`u` near its place already: it stays.) */
function supSpot(l, foeDs, covered, u) {
  let b = -1, bs = -Infinity;
  for (let h = 0; h < l.r.length; h++) {
    const t = l.r[h], x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5, s = Math.min(h, l.r.length - 1 - h);
    if (s <= bs || covered(x, y, BDEFS.coastal.range + 1.5) || foeDs.some((v) => dist2(v.x, v.y, x, y) <= (DESTROYER.gun.range + 1) ** 2)) continue;
    bs = s; b = t;
  }
  return b;
}
/** Is rally r one of a computer colony's bands for the masts (aiNaval leaves its landed ones to it)? */
function ttyBand(p, rid) { const A = S.players[p].tty; return !!(A && A.b.some((b) => b.rid === rid)); }
/** The nearest mast player p can't walk to, not its side's, to bridge toward (aiCrossTarget), or null. */
function ttyCross(p, home, L) {
  let b = null, bd = Infinity;
  for (const m of S.terr.m) {
    const z = S.zone[tIdx(m.x, m.y)];
    if ((m.o >= 0 && !(m.s > 0 && !foes(m.o, p)) && (!foes(m.o, p) || ttyCounts()[teamOf(p)] >= ttyNeed())) || z === home || z < 0) continue; // (Supply lines: one of its own with no line home too)
    const d = dist2(m.x, m.y, L.x, L.y);
    if (d < bd) { bd = d; b = m; }
  }
  return b;
}
/** What an Outpost at (i, j) is worth for the masts: near one, its garrison is close by to take it and guard it. */
function ttyFort(p, i, j) {
  let s = 0;
  for (const m of S.terr.m) { const d = dist(i, j, m.x, m.y); if (d <= 8) s = Math.max(s, (m.o === p ? 5 : m.o < 0 ? 8 : 6) - d * 0.4); }
  return s;
}

/* ------------------------------------------------------------------ a commander's goal: Take and keep territory */
/*
 * (Commanders: js/sim.js.) g.ord.goal 'terr': pts the masts picked, the one it is on now first; gs its guards ([mast id,
 * robot ids...] each). It is Push (cmdPush: gather, go, strike, back, keep) from mast to mast, the robots left behind as
 * guards aside. It stands by a mast until its territory is ours, leaves guards (TERR_CMD.guard at most, fewer with few
 * robots: TERR_CMD.core stay together), and goes for the next: one of its own under attack that it can save, then the
 * one that costs least (how far, what stands there). Waiting TERR_CMD.wait s for robots before one, it tries another.
 */
const TERR_CMD = { beyond: 40, guard: 2, core: 4, wait: 60, far: 7 };

/** The masts commander order o is to take. */
function cmdTerrMasts(o) { return S.terr ? o.pts.map((p) => ttyMastAt(tIdx(p[0], p[1]))).filter(Boolean) : []; }
/** Is m held by commander group g's side? */
function cmdTerrOurs(g, m) { return m.o >= 0 && !foes(m.o, g.owner); }

/** The mast commander g goes for next (the one it is on, `cur`, if nothing else wants doing), of those its robots can walk to. */
function cmdTerrNext(g, us, cur, but) {
  const at = cmdMiddle(us), mine = cmdStrength(us), K = CMD.style[g.ord.st], G = S.terr.sup ? supGraph(teamOf(g.owner)) : null, L = supLand(), n = S.terr.m.length;
  // (Outward from home: of those left to take, one next to a territory our side holds comes before one beyond it.)
  const next = (m) => S.terr.m.some((q) => q.o >= 0 && !foes(q.o, g.owner) && L[(q.id - 1) * n + m.id - 1]);
  let b = cur, bs = Infinity;
  for (const m of cmdTerrMasts(g.ord)) {
    if (m === but || S.zone[tIdx(m.x, m.y)] !== at.z) continue;
    const f = cmdFoesAt(g.owner, m.x + 0.5, m.y + 0.5, TERR_CMD.far), ours = cmdTerrOurs(g, m), d = dist(at.x, at.y, m.x, m.y);
    if (ours && !f.n && !(m.by >= 0 && foes(m.by, g.owner))) continue;
    let gp = 0; for (const e of cmdGunsAt(g.owner, m.x + 0.5, m.y + 0.5)) gp += cmdGunPow(e);
    const s = d + (f.p + gp) * 4 + ((f.p + gp) * K.odds > mine ? 60 : 0) - (ours ? 40 : 0) + (ours || next(m) ? 0 : TERR_CMD.beyond) - (G ? cmdTerrLink(G, m) : 0);
    if (s < bs) { bs = s; b = m; }
  }
  return b;
}

/** (Supply lines) What mast m is worth to commander side G beyond the ground itself, in tiles of walking: ours, what hangs on it; to take, what it links again, what of theirs it puts out, less if it can't be supplied. */
function cmdTerrLink(G, m) {
  const n = m.o >= 0 ? Math.min(3, supLoss(teamOf(m.o) === G.s ? G : supGraph(teamOf(m.o)), m.id - 1).length) : 0;
  if (m.o >= 0 && teamOf(m.o) === G.s) return n * 8;
  const q = supGain(G, m.id - 1);
  return n * 8 + Math.min(3, q.back) * 12 - (q.on || n ? 0 : 30);
}

/** Take and keep: where the flag goes (cmdThink). */
function cmdTerr(g, r, live) {
  const o = g.ord, all = cmdTerrMasts(o);
  if (!all.length) { cmdSay(o, 'gone'); return [r.x, r.y]; }
  // The guards: those still about, at masts still ours; the rest go back to the others.
  const byId = new Map(live.map((u) => [u.id, u])), guards = new Set();
  o.gs = (o.gs || []).filter((q) => {
    const m = S.terr.m[q[0] - 1], keep = all.includes(m) && cmdTerrOurs(g, m);
    if (keep) { const ids = q.slice(1).filter((id) => byId.has(id)); q.length = 1; q.push(...ids); for (const id of ids) guards.add(byId.get(id)); return ids.length > 0; }
    for (const id of q.slice(1)) { const u = byId.get(id); if (u && u.task) { delete u.task.cx; delete u.task.cy; } }
    return false;
  });
  let us = live.filter((u) => !guards.has(u));
  if (!us.length && guards.size) { for (const u of guards) if (u.task) { delete u.task.cx; delete u.task.cy; } o.gs = []; guards.clear(); us = live; } // (only guards left: they are the army again)
  const cur = ttyMastAt(tIdx(o.pts[0][0], o.pts[0][1])) || all[0], calm = !cmdFoesAt(g.owner, cur.x + 0.5, cur.y + 0.5, TERR_CMD.far).n;
  const go = (m) => { const p = [m.x, m.y]; o.pts = [p].concat(o.pts.filter((q) => q[0] !== p[0] || q[1] !== p[1])); o.ph = ''; delete o.done; delete o.sub; delete o.way; o.wi = 0; delete o.tg; o.fd = undefined; };
  const held = all.filter((m) => cmdTerrOurs(g, m)).length;
  if (!o.ph) { const m = cmdTerrNext(g, us, cur, null); if (m !== cur) go(m); }
  else if (cmdTerrOurs(g, cur) && calm) {
    // It is ours: guards for it, and on to the next.
    const here = us.filter((u) => u.task && u.task.type === 'hold' && !BOTS[u.type].shield && ttyReach(cur, u)).sort((a, b) => cmdPow(a) - cmdPow(b) || a.id - b.id), q = o.gs.find((e) => e[0] === cur.id);
    const room = Math.max(0, live.length - TERR_CMD.core), even = Math.min(TERR_CMD.guard, Math.floor(room / all.length)); // (Supply lines: with robots short of a guard for all, one at least where others hang on it)
    const per = !even && S.terr.sup && room > guards.size && supLoss(supGraph(teamOf(g.owner)), cur.id - 1).length ? 1 : even, m = cmdTerrNext(g, us, cur, cur);
    if (all.length > 1 && per > (q ? q.length - 1 : 0) && here.length && (m !== cur || held === all.length)) {
      const e = q || [cur.id], add = here.slice(0, Math.min(per - (e.length - 1), us.length - 1));
      if (!q && add.length) o.gs.push(e);
      for (const u of add) { e.push(u.id); guards.add(u); delete u.task.go; delete u.task.cx; delete u.task.cy; }
      us = us.filter((u) => !guards.has(u));
    }
    if (m !== cur && us.length) { const back = cmdTerrOurs(g, m); go(m); cmdTell(g, 'terr', `${ttyName(cur)} is ours: ${back ? 'back to guard' : 'on to'} ${ttyName(m)}.`, m.x, m.y, 'good'); }
  } else if (o.ph === 'gather' && S.time - o.t > TERR_CMD.wait && ['more', 'gun', 'noway'].includes(o.say)) { const m = cmdTerrNext(g, us, cur, cur); if (m !== cur) go(m); else o.t = S.time; }
  // The guards' places: a step or two from the mast, toward the enemy's side of it; mending and reloading one at a time.
  for (const q of o.gs) {
    const m = S.terr.m[q[0] - 1], L = getE(S.players[g.owner].lander), a = L ? datan2(m.y - L.y, m.x - L.x) : 0;
    q.slice(1).forEach((id, k) => {
      const u = byId.get(id);
      if (!u || !u.task || u.task.type !== 'hold' || u.task.rally !== r.id) return;
      if (u.task.cx !== undefined && dist2(u.task.cx, u.task.cy, m.x + 0.5, m.y + 0.5) <= 9) return;
      const s = cmdTile(g.owner, m.x + 0.5 + dcos(a + (k ? 0.9 : -0.9)) * 1.6, m.y + 0.5 + dsin(a + (k ? 0.9 : -0.9)) * 1.6, S.zone[tIdx(m.x, m.y)], false, 2);
      if (s) { u.task.cx = s[0] + 0.5; u.task.cy = s[1] + 0.5; delete u.task.go; }
    });
    const l = q.slice(1).map((id) => byId.get(id)).filter(Boolean);
    if (!cmdFoesAt(g.owner, m.x, m.y, TERR_CMD.far).n) cmdCare(g, r, l, 1, CMD.style[o.st].mend, 0.5);
  }
  if (!us.length) { cmdSay(o, 'terr', held, all.length); return [r.x, r.y]; }
  const F = cmdPush(g, r, us), now = ttyMastAt(tIdx(o.pts[0][0], o.pts[0][1])) || cur;
  if (o.ph === 'keep' && o.say === 'keep') {
    if (cmdTerrOurs(g, now)) cmdSay(o, 'terr', held, all.length);
    else cmdSay(o, 'taking', TERR.take - (now.by >= 0 && !foes(now.by, g.owner) ? now.c : 0), now.id);
  }
  return F;
}
CMD_GOALS.terr = { name: 'Take and keep territory', pts: [1, 24], phs: ['', 'gather', 'go', 'strike', 'back', 'keep'], think: (g, r, us) => cmdTerr(g, r, us),
  check: (g, pts) => (!S.terr ? 'There are no territories in this game.' : !pts.length || pts.some((p) => !ttyOf(tIdx(p[0], p[1]))) ? 'Pick a territory.' : ''),
  set: (g) => { const o = g.ord, l = [...new Set(o.pts.map((p) => ttyOf(tIdx(p[0], p[1]))))]; o.pts = l.map((m) => [m.x, m.y]); o.tb = 0; o.gs = []; } };
CMD_SAYS.terr = (o) => (o.sa >= o.sb ? `Holding ${o.sb === 1 ? 'the territory' : `all ${o.sb} territories`}` : `Holding ${o.sa} of ${o.sb} territories`);
CMD_SAYS.taking = (o) => { const m = S.terr && S.terr.m[o.sb - 1]; return `Taking ${m ? ttyName(m) : 'the territory'}: ${fmtSecs(o.sa)} left`; };
/** A saved commander order with this goal (checkSave): every point a mast, the guards by id. */
function cmdTerrOk(d, o, id) {
  return !!o.terr && Array.isArray(o.terr.m) && d.pts.every((p) => o.terr.m.some((m) => m && m.x === p[0] && m.y === p[1])) &&
    (d.gs == null || (Array.isArray(d.gs) && d.gs.length <= 64 && d.gs.every((q) => Array.isArray(q) && q.length && q.length <= 99 && q.every(id) && q[0] >= 1 && q[0] <= o.terr.m.length)));
}

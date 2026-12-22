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
 */
const TERR = { share: 0.6, hold: 480, back: 0.25, online: 600, take: 60, reach: 4, pay: { every: 120, goods: { alloy: 1 }, say: '1 Alloy' },
  count: [8, 10, 10, 12, 16, 20], min: 6, clear: 1, isle: 60, home: 8, homeMin: 5, homeMax: 12, apart: 8, warn: [240, 120, 60, 20] };

/** The territories' names: what the Pathfinder's survey marked the ground for (LORE.md: prepared land, for passengers who never came). */
const TERR_NAMES = ['First Stake', 'Long Acre', 'Orchard Tract', 'School Field', 'Lamp Street', 'Quiet Common', 'Far Marker', 'Harvest Row', 'Market Field', 'Garden Nine', 'Ring View',
  'Benchmark Hill', 'Meadow Tract', 'Station Ground', 'Wren Landing', 'Arrival Field', 'Low Terrace', 'Survey Line', 'Old Grade', 'Level Ground', 'Nursery Plot', 'Library Lot',
  'Welcome Field', 'Boundary Stone', 'Spare Ground', 'Night Beacon', 'Corner Post', 'Picnic Ground', 'Tram End', 'Dry Harbor', 'Upper Allotment', 'Cold Ledger'];

/* ------------------------------------------------------------------ the layout */

/** Why a map type has no territories ('' if it has): the maps in space (rocks and decks), and the caves the Pathfinder never mapped. */
function noTerrWhy(shape) {
  const SH = SHAPE_PRESETS[shape || 0] || {};
  if (SH.hollow || SH.caves) return `No territories on ${SH.name}: the Pathfinder never mapped the caves.`;
  if (SH.asteroids || SH.orbital || SH.graveyard || SH.vfleet) return `No territories on ${SH.name}: it is not surveyed ground.`;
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
  S.terr = { m: all.map((t, k) => ({ id: k + 1, n: names[k % names.length], x: X(t), y: Y(t), o: -1, by: -1, c: 0, t: 0, h: -1 })), map, clk: S.players.map(() => 0), lead: -1, wn: 999, pay: 0 };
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
function ttyName(m) { return TERR_NAMES[m.n] || 'Survey ground'; }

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
  m.o = by; m.by = -1; m.c = 0; m.t = S.time; m.w = 0;
  P.stats.terr = (P.stats.terr || 0) + 1;
  addFx('ring', m.x + 0.5, m.y + 0.5, { color: PLAYER_COLORS[by], r: 2.6 });
  sfx('capture', m.x + 0.5, m.y + 0.5);
  const now = held[side] + (old >= 0 && teamOf(old) === side ? 0 : 1), of = `${now} of ${S.terr.m.length} (${ttyNeed()} to win)`;
  for (const Q of S.players) {
    if (Q.id === by || allies(Q.id, by)) postMsg(Q.id, `${Q.id === by ? 'You' : playerName(by)} took ${ttyName(m)}${old >= 0 ? ` from ${playerName(old, true)}` : ''}: ${Q.id === by && !S.teams ? 'you hold' : 'your side holds'} ${of}.`, m.x, m.y, 'good');
    else if (Q.id === old || (old >= 0 && allies(Q.id, old))) { postMsg(Q.id, `${playerName(by)} took ${ttyName(m)} from ${playerName(old, true)}. Send army robots to its mast to take it back.`, m.x, m.y, 'lost'); if (isMe(Q.id)) sfx('alert'); }
  }
}

/** What to call side s (a team number): 'You', 'Your team', a colony's name, or 'COBALT and VERMILION'. */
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
  const T = S.terr, held = ttyHeld(), need = ttyNeed();
  if (S.time < TERR.online) return;
  if (!T.on) { T.on = 1; postMsg(ME, `The relay masts are answering: from now on, whoever holds ${need} of the ${T.m.length} territories runs the winning clock.`, undefined, undefined, 'info'); }
  let lead = -1;
  held.forEach((n, s) => { if (n >= need) lead = s; });
  T.clk = T.clk.map((v, s) => (s === lead ? v + 1 : Math.max(0, v - TERR.back)));
  if (lead === 0 && T.clk[0] >= TERR.hold && S.mission && typeof terrWait === 'function' && terrWait()) T.clk[0] = TERR.hold - 1; // (a mission with a goal still open)
  const mine = lead >= 0 && lead === teamOf(ME) && !S.watch, left = lead >= 0 ? TERR.hold - T.clk[lead] : 0;
  if (lead !== T.lead) {
    const was = T.lead, w = lead >= 0 ? lead : was, m = lead >= 0 ? ttyWeak(lead) : null;
    T.lead = lead; T.wn = lead >= 0 ? left : 999;
    if (lead >= 0) {
      if (mine) postMsg(ME, `You hold ${held[lead]} of the ${T.m.length} territories: hold ${need} for ${fmtSecs(left)} more and the planet is yours.`, undefined, undefined, 'good');
      else { postMsg(ME, `${ttySide(lead)} ${S.teams ? 'hold' : 'holds'} ${held[lead]} of the ${T.m.length} territories and wins in ${fmtSecs(left)}! Take one back to stop the clock.`, m ? m.x : undefined, m ? m.y : undefined, 'bad'); sfx('alert'); }
    } else postMsg(ME, w === teamOf(ME) && !S.watch ? `You hold fewer than ${need} territories: your winning clock is running back.` : `${ttySide(w)} no longer ${S.teams ? 'hold' : 'holds'} ${need} territories: the winning clock is running back.`, undefined, undefined, w === teamOf(ME) && !S.watch ? 'warn' : 'good');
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
    postMsg(ME, mine ? `${fmtSecs(w)} more and the planet is yours: hold your territories.` : `${ttySide(lead)} ${S.teams ? 'win' : 'wins'} in ${fmtSecs(w)}: take a territory back now!`, mine || !m ? undefined : m.x, mine || !m ? undefined : m.y, mine ? 'good' : 'bad');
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

/** A save's S.terr (checkSave): plain numbers, the masts on the map, every tile some mast's. */
function ttyCheckSave(o, bad) {
  const T = o.terr, obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), int = Number.isInteger, fin = Number.isFinite, who = (v) => int(v) && v >= -1 && v < o.players.length;
  if (!obj(T) || !Array.isArray(T.m) || !T.m.length || T.m.length > 64 || !Array.isArray(T.map) || !Array.isArray(T.clk) || T.clk.length !== o.players.length) bad();
  if (!T.m.every((m, k) => obj(m) && m.id === k + 1 && int(m.n) && m.n >= 0 && m.n < 256 && int(m.x) && int(m.y) && m.x >= 0 && m.y >= 0 && m.x < o.W && m.y < o.H && who(m.o) && who(m.by) && who(m.h) && fin(m.c) && m.c >= 0 && m.c <= TERR.take && fin(m.t) && (m.al === undefined || fin(m.al)))) bad();
  if (T.map.length % 2 || T.map.length > 2 * o.W * o.H || !T.map.every((v, k) => int(v) && (k % 2 ? v >= 0 && v < T.m.length : v > 0))) bad();
  let n = 0;
  for (let k = 0; k < T.map.length; k += 2) n += T.map[k];
  if (n !== o.W * o.H || !T.clk.every((v) => fin(v) && v >= 0) || !who(T.lead) || !fin(T.wn) || !fin(T.pay)) bad();
  for (const P of o.players) if (P.tty != null && !(obj(P.tty) && Array.isArray(P.tty.b) && P.tty.b.length <= 64 && P.tty.b.every((b) => obj(b) && int(b.m) && b.m >= 1 && b.m <= T.m.length && int(b.rid) && fin(b.t)))) bad();
}
/** The fingerprint's share (hashState): int and num are its own. */
function ttyHash(int, num) {
  const T = S.terr;
  int(-7101); int(T.lead); num(T.pay);
  for (const m of T.m) { int(m.o); int(m.by); num(m.c); }
  for (const v of T.clk) num(v);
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
 * landing), sail: { m, t } }). They fight as any flag's warbots do, and it plays fair: what it sends comes out of its
 * garrisons, and it goes by what stands round a mast now. Every TTY_AI.every s, most pressing first:
 *   1. an enemy side's winning clock runs: a band big enough for the weakest of its territories in reach, everything it can
 *      spare once under `rush` s are left, and it masses for one it hasn't the army for;
 *   2. one of its own is being taken, or an enemy stands by it: enough to drive them off;
 *   3. free ones (no one's), nearest first: `scouts` warbots, that go on to the next free one near by when it is theirs;
 *   4. the enemy's, the cheapest first (how far, what stands there), one strike at a time: any it can beat while short of
 *      the share that wins, and those nobody guards once it has it;
 *   5. its own nearest the enemy: a small guard each, no more than `guard` of its army in all.
 * Across water: a landing on a mast's shore once it has a Ferry (ttySail), and its bridges head for one (aiCrossTarget).
 */
const TTY_AI = { every: 4, from: { easy: 210, medium: 150, normal: 110, hard: 80, warlord: 60, sovereign: 60 }, bands: { easy: 1, medium: 2, normal: 2, hard: 3, warlord: 3, sovereign: 4 }, scouts: 2, near: 7,
  rush: 240, guard: 0.3, strike: 50, give: 240, rest: 150, sea: 90, quiet: 5 };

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
  const side = teamOf(p), held = ttyHeld(), need = ttyNeed(), N2 = TTY_AI.near * TTY_AI.near, at = (id) => A.b.find((b) => b.m === id);
  // What stands by each mast now, and the army.
  const foe = T.m.map(() => 0), own = T.m.map(() => 0);
  let army = 0;
  for (const u of S.bots) {
    if (u.dead || !(u.owner >= 0) || !isArmy(u)) continue;
    if (u.owner === p) army++;
    if (u.inside || isWild(u.owner) || !botArmed(u)) continue;
    for (let k = 0; k < T.m.length; k++) if (dist2(u.x, u.y, T.m[k].x + 0.5, T.m[k].y + 0.5) <= N2) { if (foes(u.owner, p)) foe[k]++; else own[k]++; break; }
  }
  const ours = (m) => m.o >= 0 && !foes(m.o, p), urgent = T.lead >= 0 && T.lead !== side, left = urgent ? TERR.hold - T.clk[T.lead] : 999;
  const send = (m, n, k, storm) => {
    const s = ttySpot(p, m, lander.x, lander.y);
    if (s < 0) return 0;
    const b = at(m.id), r0 = b && rallyById(b.rid), x = r0 ? Math.floor(r0.x) : s % S.W, y = r0 ? Math.floor(r0.y) : (s / S.W) | 0;
    const r = sendToRally(p, x, y, n, storm ? 'all' : true, k !== 'hit', k === 'hit');
    if (!r.sent) return 0;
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
  // The bands out: on to the next free one, kept as a guard, or home.
  const exposed = T.m.filter((m) => m.o === p).map((m) => ({ m, d: Math.min(...T.m.filter((q) => q.o >= 0 && !ours(q)).map((q) => dist(q.x, q.y, m.x, m.y)), 99) })).sort((a, b) => a.d - b.d || a.m.id - b.m.id);
  const per = T.lead === side ? 3 : 2, posts = new Set(exposed.slice(0, Math.floor((army * TTY_AI.guard) / per)).map((e) => e.m.id));
  for (const b of A.b.slice()) {
    const m = T.m[b.m - 1], r = rallyById(b.rid), us = r ? rallyMembers(r.id) : [], drop = () => { A.b.splice(A.b.indexOf(b), 1); };
    if (!us.length) { if (S.time - b.t > 15) { if (!ours(m)) A.no[m.id] = S.time + (b.k === 'hit' ? TTY_AI.rest / 2 : 40); drop(); } continue; } // (beaten off, or called home)
    const k = b.m - 1;
    if (!ours(m)) {
      // (Outnumbered two to one on the way to a free one, or too long at it: called home.)
      if ((b.k === 'take' && foe[k] > us.length * 2) || S.time - b.t > TTY_AI.give) { recallRally(r.id); A.no[m.id] = S.time + TTY_AI.rest; drop(); }
      continue;
    }
    if (foe[k] || m.by >= 0) { b.q = 0; continue; }
    if (!b.q) b.q = S.time;
    if (S.time - b.q < TTY_AI.quiet) continue;
    const z = S.zone[tIdx(Math.floor(r.x), Math.floor(r.y))];
    const next = T.m.filter((q) => !ours(q) && S.zone[tIdx(q.x, q.y)] === z && !at(q.id) && S.time >= (A.no[q.id] || 0) && (q.o < 0 ? foe[q.id - 1] < us.length : us.length >= 3 && us.length >= foe[q.id - 1] * 1.5 + 2 && held[side] < need))
      .sort((a, c) => dist2(a.x, a.y, r.x, r.y) - dist2(c.x, c.y, r.x, r.y))[0];
    if (next && move(b, next)) continue;
    if (posts.has(m.id) || b.k === 'sea') { b.k = b.k === 'sea' ? 'sea' : 'guard'; us.slice(per + (b.k === 'sea' ? 1 : 0)).forEach(callBack); continue; }
    recallRally(r.id); drop();
  }
  if (P.starved || P.breakout) return; // (shut in and starved: breaking out comes first)
  const out = (k) => A.b.filter((b) => b.k === k).length, hz = S.zone[tIdx(lander.x, lander.y)];
  const far = (m) => dist(m.x, m.y, lander.x, lander.y), guns = (m, sh) => (m.o >= 0 && foes(m.o, p) ? Math.ceil(aiFire(aiGuards(m.o, m.x, m.y, 2, null), sh) - 1e-9) : 0);
  const cost = (m) => far(m) + foe[m.id - 1] * 5 + guns(m, 0) * 6 + (S.zone[tIdx(m.x, m.y)] === hz ? 0 : 60);
  // 1) An enemy side about to win: break its clock.
  if (urgent) {
    const storm = left < TTY_AI.rush, l = T.m.filter((m) => m.o >= 0 && teamOf(m.o) === T.lead && (storm || S.time >= (A.no[m.id] || 0))).sort((a, b) => cost(a) - cost(b) || a.id - b.id);
    for (const m of l.slice(0, 3)) {
      const b = at(m.id), r = b && rallyById(b.rid), on = r ? rallyMembers(r.id).length : 0, sp = spare(m, storm), want = Math.max(4, Math.ceil((foe[m.id - 1] + guns(m, sp.shields)) * 1.3) + 2);
      if (on >= want) return; // (on its way)
      if (sp.n + on < want && !(storm && sp.n >= 4)) continue;
      if (send(m, Math.min(sp.n, want - on + 3), 'hit', storm)) { A.hit = S.time; return; }
    }
    const m = l[0];
    if (m) { const want = Math.max(6, Math.ceil((foe[m.id - 1] + guns(m, 0)) * 1.3) + 4); if (!(P.massFor && S.time <= P.massFor.until && P.massFor.need >= want)) P.massFor = { need: want, until: S.time + 60, march: true }; }
  }
  // 2) Its own (or its team's), with an enemy at it.
  for (const m of T.m) {
    const k = m.id - 1;
    if (!ours(m) || !(foe[k] || (m.by >= 0 && foes(m.by, p))) || (m.o !== p && S.players[m.o].ai)) continue;
    const want = Math.ceil(foe[k] * 1.4) + 1, sp = spare(m);
    if (own[k] >= want || sp.n + own[k] < Math.min(want, foe[k] + 1) || S.time < (A.no[m.id] || 0)) continue;
    if (send(m, want - own[k], 'guard')) { A.no[m.id] = S.time + 15; return; }
  }
  // 3) The free ones.
  if (out('take') < (TTY_AI.bands[D] || 2)) {
    const m = T.m.filter((q) => q.o < 0 && !at(q.id) && foe[q.id - 1] < 2 && S.time >= (A.no[q.id] || 0) && S.zone[tIdx(q.x, q.y)] === hz).sort((a, b) => far(a) - far(b) || a.id - b.id)[0];
    if (m && spare(m).n >= TTY_AI.scouts && send(m, TTY_AI.scouts, 'take')) return;
  }
  // 4) The enemy's: short of the share that wins, the cheapest; with enough, only one that nobody guards.
  const lvl = aiLevel(p);
  if (S.time > lvl.grace && S.time - A.hit > TTY_AI.strike && !out('hit')) {
    const l = T.m.filter((m) => m.o >= 0 && foes(m.o, p) && !at(m.id) && S.time >= (A.no[m.id] || 0) && (held[side] < need || (!foe[m.id - 1] && !guns(m, 0)))).sort((a, b) => cost(a) - cost(b) || a.id - b.id);
    for (const m of l.slice(0, 2)) {
      const sp = spare(m), want = Math.max(lvl.threshold > 4 ? 4 : 3, Math.ceil((foe[m.id - 1] + guns(m, sp.shields)) * 1.5) + 2);
      if (sp.n >= want + 1 && send(m, Math.min(want + 2, sp.n - 1), 'hit')) { A.hit = S.time; return; }
    }
  }
  // 5) A guard at its own nearest the enemy.
  for (const e of exposed) {
    if (!posts.has(e.m.id) || own[e.m.id - 1] >= per || S.time < (A.no[e.m.id] || 0) || army < 6) continue;
    if (spare(e.m).n < per + 1) break;
    A.no[e.m.id] = S.time + 30;
    if (send(e.m, per - own[e.m.id - 1], 'guard')) return;
  }
  ttySail(p, lander, A, hz, foe, cost);
}

/** Across water: a Ferry tied up at a Port of p's lands a band by a mast it can't walk to, free or an enemy's, and the band goes on to stand by it. */
function ttySail(p, lander, A, hz, foe, cost) {
  if (!navalMap()) return;
  const P = S.players[p], T = S.terr;
  // (A band ashore from the last one: it goes to the mast.)
  if (A.sail) {
    const m = T.m[A.sail.m - 1], z = S.zone[tIdx(m.x, m.y)], r = S.rallies.find((q) => q.owner === p && q.landing >= A.sail.t && S.zone[tIdx(Math.floor(q.x), Math.floor(q.y))] === z && !A.b.some((b) => b.rid === q.id));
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
  const urgent = T.lead >= 0 && T.lead !== teamOf(p);
  const l = T.m.filter((m) => S.zone[tIdx(m.x, m.y)] !== hz && (m.o < 0 || (foes(m.o, p) && (urgent || ttyHeld()[teamOf(p)] < ttyNeed()))) && !A.b.some((b) => b.m === m.id) && S.time >= (A.no[m.id] || 0) && foe[m.id - 1] + 2 <= Math.min(avail, FERRY_SEATS))
    .sort((a, b) => (a.o >= 0 ? 25 : 0) + cost(a) - (b.o >= 0 ? 25 : 0) - cost(b) || a.id - b.id);
  for (const m of l.slice(0, 2)) {
    const z = S.zone[tIdx(m.x, m.y)];
    let b = null, bd = Infinity;
    for (let j = Math.max(1, m.y - 16); j <= Math.min(S.H - 2, m.y + 16); j++) for (let i = Math.max(1, m.x - 16); i <= Math.min(S.W - 2, m.x + 16); i++) {
      const t = tIdx(i, j), d = dist2(i, j, m.x, m.y) + (gunCovers(p, t) ? 400 : 0);
      if (d >= bd || S.zone[t] !== z || S.terrain[t] !== T_GROUND || S.bAt[t] || landingBlocked(p, f, i, j)) continue;
      bd = d; b = { i, j };
    }
    if (!b) continue;
    if (!orderLanding(p, f, b.i, b.j, Math.min(FERRY_SEATS, avail, Math.max(3, foe[m.id - 1] * 2 + 2 + (m.o >= 0 ? 2 : 0))))) { A.sail = { m: m.id, t: S.time }; return; }
  }
}
/** Is rally r one of a computer colony's bands for the masts (aiNaval leaves its landed ones to it)? */
function ttyBand(p, rid) { const A = S.players[p].tty; return !!(A && A.b.some((b) => b.rid === rid)); }
/** The nearest mast player p can't walk to, not its side's, to bridge toward (aiCrossTarget), or null. */
function ttyCross(p, home, L) {
  let b = null, bd = Infinity;
  for (const m of S.terr.m) {
    const z = S.zone[tIdx(m.x, m.y)];
    if ((m.o >= 0 && (!foes(m.o, p) || ttyHeld()[teamOf(p)] >= ttyNeed())) || z === home || z < 0) continue;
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
const TERR_CMD = { guard: 2, core: 4, wait: 60, far: 7 };

/** The masts commander order o is to take. */
function cmdTerrMasts(o) { return S.terr ? o.pts.map((p) => ttyMastAt(tIdx(p[0], p[1]))).filter(Boolean) : []; }
/** Is m held by commander group g's side? */
function cmdTerrOurs(g, m) { return m.o >= 0 && !foes(m.o, g.owner); }

/** The mast commander g goes for next (the one it is on, `cur`, if nothing else wants doing), of those its robots can walk to. */
function cmdTerrNext(g, us, cur, but) {
  const at = cmdMiddle(us), mine = cmdStrength(us), K = CMD.style[g.ord.st];
  let b = cur, bs = Infinity;
  for (const m of cmdTerrMasts(g.ord)) {
    if (m === but || S.zone[tIdx(m.x, m.y)] !== at.z) continue;
    const f = cmdFoesAt(g.owner, m.x + 0.5, m.y + 0.5, TERR_CMD.far), ours = cmdTerrOurs(g, m), d = dist(at.x, at.y, m.x, m.y);
    if (ours && !f.n && !(m.by >= 0 && foes(m.by, g.owner))) continue;
    let gp = 0; for (const e of cmdGunsAt(g.owner, m.x + 0.5, m.y + 0.5)) gp += cmdGunPow(e);
    const s = d + (f.p + gp) * 4 + ((f.p + gp) * K.odds > mine ? 60 : 0) - (ours ? 40 : 0);
    if (s < bs) { bs = s; b = m; }
  }
  return b;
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
  const go = (m) => { const p = [m.x, m.y]; o.pts = [p].concat(o.pts.filter((q) => q[0] !== p[0] || q[1] !== p[1])); o.ph = ''; delete o.done; delete o.sub; delete o.way; delete o.tg; o.fd = undefined; };
  const held = all.filter((m) => cmdTerrOurs(g, m)).length;
  if (!o.ph) { const m = cmdTerrNext(g, us, cur, null); if (m !== cur) go(m); }
  else if (cmdTerrOurs(g, cur) && calm) {
    // It is ours: guards for it, and on to the next.
    const here = us.filter((u) => u.task && u.task.type === 'hold' && !BOTS[u.type].shield && ttyReach(cur, u)).sort((a, b) => cmdPow(a) - cmdPow(b) || a.id - b.id), q = o.gs.find((e) => e[0] === cur.id);
    const per = Math.min(TERR_CMD.guard, Math.floor(Math.max(0, live.length - TERR_CMD.core) / all.length)), m = cmdTerrNext(g, us, cur, cur);
    if (all.length > 1 && per > (q ? q.length - 1 : 0) && here.length && (m !== cur || held === all.length)) {
      const e = q || [cur.id], add = here.slice(0, Math.min(per - (e.length - 1), us.length - 1));
      if (!q && add.length) o.gs.push(e);
      for (const u of add) { e.push(u.id); guards.add(u); delete u.task.go; delete u.task.cx; delete u.task.cy; }
      us = us.filter((u) => !guards.has(u));
    }
    if (m !== cur && us.length) { go(m); cmdTell(g, 'terr', `${ttyName(cur)} is ours: on to ${ttyName(m)}.`, m.x, m.y, 'good'); }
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
  check: (g, pts) => (!S.terr ? 'There are no territories in this game.' : !pts.length ? 'Pick a territory.' : ''),
  set: (g) => { const o = g.ord, l = [...new Set(o.pts.map((p) => ttyOf(tIdx(p[0], p[1]))))]; o.pts = l.map((m) => [m.x, m.y]); o.tb = 0; o.gs = []; } };
CMD_SAYS.terr = (o) => (o.sa >= o.sb ? `Holding ${o.sb === 1 ? 'the territory' : `all ${o.sb} territories`}` : `Holding ${o.sa} of ${o.sb} territories`);
CMD_SAYS.taking = (o) => { const m = S.terr && S.terr.m[o.sb - 1]; return `Taking ${m ? ttyName(m) : 'the territory'}: ${fmtSecs(o.sa)} left`; };
/** A saved commander order with this goal (checkSave): every point a mast, the guards by id. */
function cmdTerrOk(d, o, id) {
  return !!o.terr && Array.isArray(o.terr.m) && d.pts.every((p) => o.terr.m.some((m) => m && m.x === p[0] && m.y === p[1])) &&
    (d.gs == null || (Array.isArray(d.gs) && d.gs.length <= 64 && d.gs.every((q) => Array.isArray(q) && q.length && q.length <= 99 && q.every(id) && q[0] >= 1 && q[0] <= o.terr.m.length)));
}

'use strict';
/*
 * Titanium: the land's part of the Titanium switch (advOn in js/world.js; a game setting, off unless it was turned on).
 * Where it lies (tiPlace, once, as the map is made), how it is kept from being paved over, and its words. Numbers:
 * TITANIUM and RES[R_TITANIUM] in js/defs.js. Part of the simulation: the seeded random numbers only.
 *
 * What the game calls (from js/world.js and js/ui.js; each only with the switch on, but for tiCheckSave):
 *   tiPlace(seed)            in newGame, last of all (after nests, masts, posts, plants, caves), so that nothing else moves for them
 *   tiStep(dt)               each step, before the robots are given work (advStep)
 *   tiHash(int, num, str)    its state in the game's fingerprint. (Tiles and stocks are counted there already.)
 *   tiCheckSave(o, bad)      its fields in a save: bad() refuses it. Asked of every save, the switch on or off.
 *   tiText(t)                a deposit's panel (openResourceSheet): what it is and what digs it
 *   tiRest, tiWait, tiShut   when an Ore Mine leaves it in the ground, and what it says then (digPick, stallWhy, updateDepleted)
 *   tiPanel(b, mine)         rows for a building's panel, the Ore Mine's say ([html], advPanel)
 *   tiVersion()              its part of the game's version (gameVersion, js/net.js)
 */

/* ------------------------------------------------------------------ where it lies */

/**
 * How far each tile is from tile t0, ten a step (fourteen a slanting one), 1e9 where there is no way. `how`: 0 on foot
 * over dry ground (no tidal flat, no river that freezes, no drawbridge: the home ground), 1 on foot (tidal flats as at
 * low tide), 2 over anything at a price (water, a chasm, crags, a cliff), for homes no walk joins.
 */
function tiField(t0, how) {
  const W = S.W, H = S.H, d = new Int32Array(W * H).fill(1e9), q = [], fl = S.tidal, frost = frostMap(S.settings);
  const put = (c, t) => { (q[c] || (q[c] = [])).push(t); };
  const foot = (a, u) => {
    if (how === 0 && orbTile(u)) return false;
    if (fl && (fl[a] || fl[u])) return how === 1 && (frost ? walkable(u) && canStep(a, u) : walkable(u) || !!fl[u]);
    return walkable(u) && canStep(a, u);
  };
  const price = (a, u) => {
    const g = S.terrain[u];
    let k = g === T_WATER ? (S.ford && S.ford[u] ? 15 : 35) : g === T_CHASM ? 45 : g === T_ROCK ? 40 : S.lava && S.lava[u] ? 60 : 10;
    if (S.elev[a] !== S.elev[u] && !S.ramp[a] && !S.ramp[u]) k += 35;
    return k;
  };
  d[t0] = 0; put(0, t0);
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
        const b = y * W + x, slant = di !== 0 && dj !== 0;
        if (d[b] <= c + 10) continue;
        let k;
        if (how === 2) { k = price(a, b); if (slant) k = Math.round(k * 1.4); }
        else if (!slant) { if (!foot(a, b)) continue; k = 10; }
        else { const u = j * W + x, v = y * W + i; if (!foot(a, u) || !foot(u, b) || !foot(a, v) || !foot(v, b)) continue; k = 14; }
        if (c + k < d[b]) { d[b] = c + k; put(c + k, b); }
      }
    }
    q[c] = null;
  }
  return d;
}

/**
 * The ground: `site` (a building could stand on the tile), `ok` (how many of the eight tiles round it are open and level, if
 * Titanium could lie there; 0 if not) and `ore` (tiles to the nearest Ore, 9 for more).
 */
function tiLand() {
  const W = S.W, H = S.H, N = W * H, site = new Uint8Array(N), ok = new Uint8Array(N), ore = new Uint8Array(N).fill(TITANIUM.ore);
  const near = (list, i, j, r) => { for (const p of list) if (Math.abs(p.x - i) <= r && Math.abs(p.y - j) <= r) return true; return false; };
  const nests = S.buildings.filter((b) => !b.dead && isNestB(b)), halls = S.buildings.filter((b) => !b.dead && b.type === 'lander');
  if (S.hollow) nests.push(...S.hollow.nests); else if (S.caves) nests.push(...S.caves.nests, ...(S.caves.nestsOut || []));
  const posts = S.posts || [], ups = [...(S.uplinks || []), ...(S.terr ? S.terr.m : [])], mods = S.space && S.space.mods ? S.space.mods : [];
  const mouths = (S.tunnels || []).filter((T) => T.nat).flatMap((T) => T.p).filter((t) => t < N).map((t) => ({ x: t % W, y: (t / W) | 0 })); // (the ways down to the caves)
  const river = new Uint8Array(N); // (The Dam: the bed its flood runs down)
  if (S.dam) for (const d of S.dam.d) for (const t of d.chan || []) river[t] = 1;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const t = j * W + i;
    if (S.terrain[t] !== T_GROUND || S.res[t] || S.bAt[t] || S.road[t] || S.plan[t] || S.ramp[t] || S.rail[t] || S.railPlan[t]) continue;
    if ((S.lava && S.lava[t]) || (S.fault && S.fault[t]) || (S.tidal && S.tidal[t]) || (S.ford && S.ford[t]) || river[t]) continue;
    if (near(posts, i, j, 2) || near(ups, i, j, 1) || near(mouths, i, j, 0) || near(nests, i, j, WILD.clear) || near(halls, i, j, 1) || orbTile(t) || orbBoxTile(t)) continue;
    if ((S.landmarks && typeof lmWhy === 'function' && lmWhy(t)) || (S.town && townRuinAt(t)) || (S.dam && damAt(t)) || (S.walker && walkerYard(i, j))) continue;
    if ((S.space && spaceModAt(t)) || (S.grave && graveCoreAt(t)) || (S.ocean && seaKeepWhy(t)) || (S.forest && woodKeepWhy(t)) || (S.geode && gemKeepWhy(t)) || (S.cald && caldKeepWhy(t)) || evBuildWhy(t)) continue;
    site[t] = 1;
  }
  const P = S.summit, breaches = S.hollow ? S.hollow.breaches : [];
  const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  for (let j = 3; j < H - 3; j++) for (let i = 3; i < W - 3; i++) {
    const t = j * W + i;
    if (S.cald && caldNear(i, j, 1)) continue; // (Emerald Caldera: clear of the lava's way, and of the Titanium it leaves)
    if (!site[t] || S.fert[t] || near(posts, i, j, 3) || near(ups, i, j, 2) || near(mouths, i, j, 2) || near(mods, i, j, 3) || near(nests, i, j, 4)) continue;
    if (P && dist2(i, j, P.x, P.y) <= (P.rd + 1) * (P.rd + 1)) continue; // (High Relay: the peak and its roads)
    if (breaches.some((b) => dist2(i, j, b.x, b.y) <= (b.r + 1) * (b.r + 1)) || (S.grave && ring.some(([a, b]) => graveCoreAt(t + b * W + a)))) continue;
    // (Round it: how much is open and level, and in how many stretches: two, and it would shut a pass to roads.)
    let n = 0, turns = 0, was = -1, first = -1;
    for (const [di, dj] of ring) {
      const u = t + dj * W + di;
      const o = S.terrain[u] === T_GROUND && S.elev[u] === S.elev[t] && !S.ramp[u] && !S.bAt[u] && !(S.lava && S.lava[u]) && !(S.tidal && S.tidal[u]) && !(S.town && townRuinAt(u)) && !orbTile(u) && !orbBoxTile(u) ? 1 : 0;
      if (was >= 0 && o !== was) turns++;
      if (first < 0) first = o;
      was = o; n += o;
    }
    if (was !== first) turns++;
    ok[t] = n >= 3 && turns <= 2 ? n : 0;
  }
  const R = TITANIUM.ore;
  for (let t = 0; t < N; t++) if (S.res[t] === R_ORE) {
    const i = t % W, j = (t / W) | 0;
    for (let y = Math.max(0, j - R); y <= Math.min(H - 1, j + R); y++) for (let x = Math.max(0, i - R); x <= Math.min(W - 1, i + R); x++) { const u = y * W + x, r = Math.floor(dhypot(x - i, y - j)); if (r < ore[u]) ore[u] = r; }
  }
  return { site, ok, ore };
}

/** The colonies ({ p, t: where its Command Base stands }); alone on a planet (Colony), the empty landing sites count too (p: -1), so the map is the same as with rivals. */
function tiSeats() {
  const W = S.W, out = [];
  for (const P of S.players) { const L = !P.absent && !isWild(P.id) ? getE(P.lander) : null; if (L) out.push({ p: P.id, t: tIdx(L.x, L.y) }); }
  if (out.length !== 1) return out;
  const X = out[0].t % W, Y = (out[0].t / W) | 0;
  if (S.caves) { for (const s of S.caves.seats) if (s.x !== X || s.y !== Y) out.push({ p: -1, t: tIdx(s.x, s.y) }); }
  else if (S.region) for (const t of worldSeats()) { if (dist2(t % W, (t / W) | 0, X, Y) > 9) out.push({ p: -1, t }); } // (Ithaca I: its other landing site)
  else if (fortMap(S.settings)) out.push({ p: -1, t: tIdx(W >> 1, S.H - 7) }); // (the hill's: the site at its foot)
  else for (const u of uplinkOrbit(out[0].t) || []) if (u !== out[0].t) out.push({ p: -1, t: u });
  return out;
}
/** Are seats a and b on two sides (allies are on one)? */
function tiFoes(a, b) { return a !== b && (a.p < 0 || b.p < 0 || foes(a.p, b.p)); }

/** The same place on every other side, as the map was made (t first; null: one of them is off the map). */
function tiTwins(t) {
  if (vs12Map(S.settings)) return [t];
  if (S.caves) return S.settings.players === 4 ? [t, ((t / S.W) | 0) * S.W + S.W - 1 - (t % S.W)] : [t]; // (Hollowgate: left and right are alike, the caves and the surface aren't)
  return uplinkOrbit(t);
}

/** A tile that will do for twin u (a turned map is rounded: a tile or two off), or -1. */
function tiNear(G, u, ore) {
  const W = S.W, i = u % W, j = (u / W) | 0;
  let b = -1, bs = 9;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const x = i + di, y = j + dj;
    if (!inMap(x, y)) continue;
    const v = y * W + x, s = di * di + dj * dj + (8 - G.ok[v]) * 0.3 + (TITANIUM.ore - G.ore[v]) * 0.3;
    if (G.ok[v] && G.ore[v] >= ore && s < bs) { b = v; bs = s; }
  }
  return b;
}

/** Can `n` Mines stand within reach of tile t (where robots walk to it), with a side open each? */
function tiRoom(G, t, n) {
  const W = S.W, i = t % W, j = (t / W) | 0, R = TITANIUM.mine, z = S.zone[t];
  let k = 0;
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    const x = i + di, y = j + dj;
    if ((!di && !dj) || di * di + dj * dj > R * R || !inMap(x, y)) continue;
    const u = y * W + x;
    if (!G.site[u] || S.zone[u] !== z) continue;
    let o = 0;
    for (const v of [u - 1, u + 1, u - W, u + W]) if (S.terrain[v] === T_GROUND && !S.bAt[v] && canStep(u, v)) o++;
    if (o >= 2 && ++k >= n) return true;
  }
  return false;
}

/**
 * Each colony's own spot. Colonies the map makes alike (tiTwins) get twins of one spot; the others (The Redoubt's hill,
 * Hollowgate's two halves, Long haul 1 vs 2, the two valleys) spots with walks as like as the map has.
 * `how`: '' that way; for a map with no room for it, 'lone' (every colony's by the walks alone) or 'over' (across the
 * water: nearest ground, for all of them). `ore`: how near Ore one may lie. `taken`: tiles to keep away from. Null: no room.
 */
function tiOwn(G, how, ore, taken) {
  const over = how === 'over';
  const W = S.W, H = S.H, N = W * H, SH = SHAPE_PRESETS[S.settings.shape || 0], K = TITANIUM.own, seats = G.seats, dst = (a, b) => dist(a % W, (a / W) | 0, b % W, (b / W) | 0);
  const least = SH.hollow ? 120 : 90, aim = Math.max(110, least, over ? 0 : G.joined ? Math.round(G.way * K.share) : (K.walk[S.settings.size] || 20) * 10);
  const F = (q) => (over ? q.walk : q.home), left = seats.slice(), groups = [];
  while (left.length) {
    const q = left[0], hill = fortMap(S.settings) && q === seats[0], tw = hill || how === 'lone' ? (t) => [t] : tiTwins, o = tw(q.t) || [q.t];
    const g = { seats: left.filter((r) => r === q || (tw === tiTwins && !(fortMap(S.settings) && r === seats[0]) && o.some((u) => dst(u, r.t) <= 3))), tw };
    groups.push(g);
    for (const r of g.seats) left.splice(left.indexOf(r), 1);
  }
  const good = (q, t) => { // may it be q's?
    const d = F(q)[t];
    if (!(d >= least && d < 1e9) || !tiRoom(G, t, 3)) return false;
    if (S.caves && (S.cave[t] === 1) !== (S.cave[q.t] === 1)) return false;
    return seats.every((r) => r === q || (tiFoes(q, r) ? d <= r.walk[t] * (1 - K.near) : d <= r.walk[t]));
  };
  const foeWalk = (q, t) => Math.min(...seats.map((r) => (tiFoes(q, r) ? r.walk[t] : 1e9)));
  for (const g of groups) {
    const q = g.seats[0], d = F(q), c = [];
    for (let t = 0; t < N; t++) {
      if (!G.ok[t] || G.ore[t] < ore || !(d[t] >= least && d[t] < 1e9) || d[t] > aim * 1.15 + 20) continue;
      let s = -Math.abs(d[t] - aim) / 10 * (d[t] > aim ? 1.4 : 1) - (TITANIUM.ore - G.ore[t]) * 1.2 - (8 - G.ok[t]) * 0.8 + hash2(t % W, (t / W) | 0, G.salt) * 3;
      if (over) s -= d[t] / 10;
      else s -= Math.max(0, d[t] + foeWalk(q, t) - q.way * 1.3) / 10 * 0.5; // (out toward the rival rather than behind the base)
      if (SH.grandCanyon && S.elev[t] !== S.elev[q.t]) s -= 12; // (up on the rim)
      if (SH.crater && S.elev[t] < S.elev[q.t]) s -= 12; // (outside the crater)
      c.push([s, t]);
    }
    c.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    g.sets = [];
    const most = groups.length > 1 ? 60 : 12;
    for (const [s, t] of c) {
      if (g.sets.length >= most) break;
      if ((groups.length > 1 && g.sets.some((x) => dst(x.set[0], t) < 2)) || !good(q, t)) continue;
      const o = g.tw(t), set = [t];
      if (!o) continue;
      const u = o.map((v, k) => (k ? tiNear(G, v, ore) : t));
      let bad = taken.some((v) => dst(v, t) < TITANIUM.mid.apart);
      for (const r of g.seats.slice(1)) { // (each its own twin: the nearest; the free quarter's is left out)
        let b = -1;
        for (const v of u) if (v >= 0 && F(r)[v] < 1e9 && (b < 0 || F(r)[v] < F(r)[b])) b = v;
        if (b < 0 || set.includes(b) || !good(r, b) || taken.some((v) => dst(v, b) < TITANIUM.mid.apart) || Math.abs(F(r)[b] - d[t]) > Math.max(25, d[t] * 0.06)) { bad = true; break; }
        set.push(b);
      }
      if (bad || set.some((a, k) => set.some((b, l) => l < k && dst(a, b) < TITANIUM.mid.apart))) continue;
      const ws = set.map((v, k) => F(g.seats[k])[v]);
      g.sets.push({ set, s: s - (Math.max(...ws) - Math.min(...ws)) / 10 * 2, d: ws.reduce((a, b) => a + b, 0) / ws.length, f: set.reduce((a, v, k) => a + foeWalk(g.seats[k], v), 0) / set.length });
    }
    if (!g.sets.length) return null;
    g.sets.sort((a, b) => b.s - a.s || a.set[0] - b.set[0]);
  }
  // (More than one kind of home: the choice whose walks are the most alike.)
  let best = null;
  for (const a of groups[0].sets) {
    const pick = [a];
    let s = a.s;
    for (const g of groups.slice(1)) {
      let b = null, bs = -Infinity;
      for (const x of g.sets) {
        if (pick.some((y) => y.set.some((t) => x.set.some((u) => dst(t, u) < TITANIUM.mid.apart)))) continue;
        const v = x.s - Math.abs(x.d - a.d) / 10 * 3 - Math.abs(x.f - a.f) / 10 * 0.6; if (v > bs) { bs = v; b = x; }
      }
      if (!b) { s = -Infinity; break; }
      pick.push(b); s += bs;
    }
    if (s > -Infinity && (!best || s > best.s)) best = { s, pick };
  }
  if (!best) return null;
  const out = [];
  groups.forEach((g, k) => g.seats.forEach((q, l) => out.push({ p: q.p, own: 1, q, ts: [best.pick[k].set[l]] })));
  return out;
}

/**
 * How uneven the two nearest walks to a middle spot may be, and how near Ore it may lie: the rules (TITANIUM), then a step
 * at a time what a map without room for them has: Ore nearer, or one spot for each team ('pair', two against two), or one alone in
 * the middle ('one': as far from every colony), or (a belt of crags, a sea) one on either side of the middle; the last of all only where no walk joins the homes.
 */
const TI_MID_TRIES = [[TITANIUM.mid.even, TITANIUM.oreTight], [0.2, TITANIUM.oreTight], [TITANIUM.mid.even, 3], [0.35, TITANIUM.oreTight], [0.35, 3], [0.35, 1], [TITANIUM.mid.even, 3, 'one'], [0.35, 3, 'pair'], [0.6, TITANIUM.oreTight], [1, 3], [1, 1], [9, 3], [9, 1]];

/**
 * The middle spots, a set at a time: one for each side (The Redoubt: one for each colony at the foot of the hill), two
 * tiles each, where the two nearest of different sides have as far to walk. By the map's own symmetry where that gives a
 * set; else (Hollowgate, Long haul 1 vs 2, three on a map of four quarters, one below the hill) spots whose leans cancel out.
 */
function tiMid(G, spots) {
  const W = S.W, H = S.H, N = W * H, SH = SHAPE_PRESETS[S.settings.shape || 0], K = TITANIUM.mid, seats = G.seats, fort = fortMap(S.settings);
  const want = K.sets[S.settings.size] || 0, X = (t) => t % W, Y = (t) => (t / W) | 0, dst = (a, b) => dist(X(a), Y(a), X(b), Y(b));
  const n = fort ? Math.max(2, seats.length - 1) : seats.length, cen = tIdx(W >> 1, H >> 1), sets = [];
  if (!want || seats.length < 2) return sets;
  const side = (q) => (S.teams && q.p >= 0 ? S.teams[q.p] : seats.indexOf(q));
  const lean = (t) => { // the nearest colony, and the nearest of another side
    let a = null, b = null;
    for (const q of seats) if (!a || q.walk[t] < a.walk[t]) a = q;
    for (const q of seats) if (tiFoes(a, q) && (!b || q.walk[t] < b.walk[t])) b = q;
    return b && b.walk[t] < 1e9 ? { a, b, da: a.walk[t], db: b.walk[t] } : null;
  };
  // Two tiles side by side near (t, p) that will do.
  const pairAt = (t, p, ore) => {
    let best = null, bs = 12;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const x = X(t) + di, y = Y(t) + dj;
      if (!inMap(x, y) || !G.ok[y * W + x] || G.ore[y * W + x] < ore) continue;
      const v = y * W + x;
      for (const u of [v + 1, v - 1, v + W, v - W]) {
        if (!G.ok[u] || G.ore[u] < ore || S.elev[u] !== S.elev[v] || S.zone[u] !== S.zone[v]) continue;
        const s = di * di + dj * dj + dist2(X(u), Y(u), X(p), Y(p)) + (16 - G.ok[u] - G.ok[v]) * 0.2 + (TITANIUM.ore * 2 - G.ore[u] - G.ore[v]) * 0.3;
        if (s < bs) { bs = s; best = [v, u]; }
      }
    }
    return best;
  };
  const half = (t) => [t, N - 1 - t], solo = (t) => [t], len = (tiTwins(seats[seats.length - 1].t) || [0, 0]).length;
  const alike = !fort || seats.length > 2 ? tiTwins : solo, ways = [];
  if (len <= n && n % len === 0) ways.push([alike, alike === solo ? n : n / len]);
  if (!SH.v12 && !S.caves && !fort && n % 2 === 0 && len > 2) ways.push([half, n / 2]);
  if (len > 1 && alike !== solo) ways.push([solo, n]);
  if (!ways.length) ways.push([solo, n]);
  const pair = S.teams && !SH.v12 && !S.caves ? [[half, 1]] : []; // (two against two and no room for four, however uneven: one for each team)
  for (let k = 0; k < want; k++) {
    const taken = [...spots, ...sets.flat()].flatMap((s) => s.ts);
    let got = null;
    for (const [even, ore, one] of TI_MID_TRIES) {
      if (even > 1 && G.joined) continue;
      const c0 = [];
      for (let t = 0; t < N; t++) {
        if (!G.ok[t] || G.ore[t] < ore) continue;
        const L = lean(t);
        if (!L || L.db - L.da > L.da * even || (!G.joined && seats.some((q) => q.home[t] < 1e9))) continue; // (across the water: never on a home island)
        if (taken.some((u) => dst(u, t) < K.apart)) continue;
        const off = taken.length ? Math.min(...taken.map((u) => dst(u, t))) : 99;
        let s = -(L.db - L.da) / 10 * (even > 0.2 ? 1 : 0.3) - Math.max(0, L.da + L.db - L.a.walk[L.b.t]) / 10 * (k ? 0.06 : 0.25) - (TITANIUM.ore - G.ore[t]) * 1.2 - (8 - G.ok[t]) * 0.8 + Math.min(off, 20) * 0.4 + hash2(X(t), Y(t), (G.salt + k + 1) >>> 0) * 3;
        if ((SH.crater || SH.wheel || SH.mesas || SH.grandCanyon) && S.elev[t] !== S.elev[cen]) s -= 15; // (the crater's floor, the hub, the basin, the canyon's floor)
        if (SH.sky && S.elev[t] < 3) continue; // (a mesa's top)
        c0.push([s, t]);
      }
      c0.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      for (const [tw, m] of one === 'one' ? [...pair, [solo, 1]] : one ? pair : ways) {
        // The units: a spot with its twins, the best of each neighbourhood first.
        const units = [], most = m === 1 ? 8 : m === 2 ? 80 : m === 3 ? 60 : 26;
        for (const [s, t] of c0) {
          if (units.length >= most) break;
          if (m > 1 && units.some((u) => u.at.some((v) => dst(v, t) < (m > 2 ? 4 : 3)))) continue;
          for (const p of [t + 1, t + W]) {
            if (!G.ok[p] || G.ore[p] < ore || S.elev[p] !== S.elev[t] || S.zone[p] !== S.zone[t]) continue;
            const o = tw(t), op = tw(p);
            if (!o || !op) continue;
            const ts = o.map((u, l) => (l ? pairAt(u, op[l], ore) : [t, p]));
            if (ts.some((x) => !x)) continue;
            const Ls = ts.map((x) => lean(x[0]));
            if (Ls.some((L) => !L || L.db - L.da > L.da * even) || !ts.every((x) => tiRoom(G, x[0], 3) && tiRoom(G, x[1], 3))) continue;
            if (ts.some((x) => x.some((v) => taken.some((u) => dst(u, v) < K.apart)))) continue;
            if (one && tw === solo && seats.some((q) => q.walk[t] > Ls[0].da * (1 + even) && !(S.teams && allies(q.p, Ls[0].a.p)))) continue;
            if (ts.some((x, a) => ts.some((y, b) => b < a && x.some((v) => y.some((w) => dst(v, w) < K.apart))))) continue;
            let gap = 24;
            for (let a = 0; a < ts.length; a++) for (let b = 0; b < a; b++) gap = Math.min(gap, dst(ts[a][0], ts[b][0]));
            units.push({ at: ts.map((x) => x[0]), ts, Ls, s: s + gap * 0.4 });
            break;
          }
        }
        if (units.length < m) continue;
        // The best m of them that together favour nobody.
        let best = null;
        const pick = [], go = (from) => {
          if (pick.length === m) {
            const adv = {}, sum = seats.map(() => 0);
            let s = 0, gap = 24;
            for (const u of pick) {
              s += u.s / m;
              u.Ls.forEach((L, l) => { const v = (L.db - L.da) / 10, a = side(L.a), b = side(L.b); adv[a] = (adv[a] || 0) + v; adv[b] = (adv[b] || 0) - v; seats.forEach((q, z) => { sum[z] += Math.min(q.walk[u.at[l]], 1e6) / 10; }); });
            }
            for (let a = 0; a < m; a++) for (let b = 0; b < a; b++) for (const v of pick[a].at) for (const w of pick[b].at) gap = Math.min(gap, dst(v, w));
            if (gap < K.apart) return;
            s += gap * 0.4 - Math.max(0, ...Object.keys(adv).map((x) => Math.abs(adv[x])));
            if (tw === solo && n > 2 && !S.teams) s -= (Math.max(...sum) - Math.min(...sum)) * 0.4;
            if (!best || s > best.s) best = { s, ts: pick.flatMap((u) => u.ts), even, ore };
            return;
          }
          for (let i = from; i < units.length; i++) {
            if (pick.length && pick.some((u) => u.at.some((v) => units[i].at.some((w) => dst(v, w) < K.apart)))) continue;
            pick.push(units[i]); go(i + 1); pick.pop();
          }
        };
        go(0);
        if (best) { got = best; break; }
      }
      if (got) break;
    }
    if (!got) break;
    sets.push(got.ts.map((ts) => ({ p: -1, own: 0, set: k + 1, even: got.even, ore: got.ore, ts })));
  }
  return sets;
}

/**
 * Ithaca I, the whole planet (js/worldmap.js): nothing there is alike, so no spot has a twin, and every pair of landing
 * sites and every seed has its spots looked for afresh, by the walks. Each colony's own is on its own land, well nearer
 * to it than to its rival, by the walk and as the crow flies (a rival tells whose it is by that: aiTiSpot), the two chosen
 * together for walks as even as can be. Then TITANIUM.world.spots more, two tiles each, for the taking: where one land
 * joins the homes, `between` of them half way; the others on a continent that is home to neither, by the sea ways there
 * (worldTravel), and together they lean to neither. Returns the spots, as tiPlace.
 */
function tiWorld(G) {
  const A = worldLayout(), W = S.W, N = W * S.H, K = TITANIUM.world, X = (t) => t % W, Y = (t) => (t / W) | 0, dst = (a, b) => dist(X(a), Y(a), X(b), Y(b));
  // (The same spots whichever of the two is player 0: the seats in the order of the map.)
  const seats = G.seats.slice().sort((a, b) => a.t - b.t), [P, Q] = seats, ice = (t) => A.list[A.terr[t]].ice, h = (t, k) => hash2(X(t), Y(t), (G.salt + k) >>> 0);
  if (seats.length !== 2) return [];
  // (Clear of a landmark, its open ground and all: Passenger Town's streets, a wreck's hatch.)
  const marks = new Uint8Array(N);
  for (const L of S.landmarks || []) for (const u of [...L.area, ...L.water, ...L.rock]) for (let j = Math.max(0, Y(u) - 2); j <= Math.min(S.H - 1, Y(u) + 2); j++) for (let i = Math.max(0, X(u) - 2); i <= Math.min(W - 1, X(u) + 2); i++) marks[j * W + i] = 1;
  const will = (t, ore) => G.ok[t] && G.ore[t] >= ore && !marks[t] && !ice(t) && A.land[t] && X(t) > 4 && Y(t) > 4 && X(t) < W - 5 && Y(t) < S.H - 5;
  const plain = (t) => -(TITANIUM.ore - G.ore[t]) * 1.2 - (8 - G.ok[t]) * 0.8;
  for (const q of seats) q.sea = worldTravel(A, q.t);

  // 1) Each colony's own. (On one land and close by, a little nearer home: half the way to the other and a bit.)
  const way = G.way = G.joined ? P.walk[Q.t] : 1e9, aim = clamp(way * K.share, K.least * 10 + 20, K.walk * 10);
  const owns = (q, f, ore) => {
    const c = [];
    for (let t = 0; t < N; t++) {
      const d = q.home[t];
      if (!(d >= K.least * 10 && d <= aim * 1.4) || !will(t, ore) || (ore > 1 && dst(t, q.t) < K.far) || d > f.walk[t] * (1 - TITANIUM.own.near) || dst(t, q.t) > dst(t, f.t) * (1 - TITANIUM.own.near)) continue;
      c.push([-Math.abs(d - aim) / 10 * (d > aim ? 1.4 : 1) - Math.max(0, d * K.clear - f.walk[t]) / 10 * 0.5 + plain(t) + h(t, 1) * 5, t]);
    }
    c.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    // (The best of each neighbourhood, and enough of them that the two walks find their match.)
    const l = [];
    for (const [s, t] of c) { if (l.length >= 90) break; if (l.some((x) => dst(x.t, t) < 2) || !tiRoom(G, t, 3)) continue; l.push({ s, t, d: q.home[t], f: Math.min(f.walk[t], 1e6) }); }
    return l;
  };
  let own = null;
  for (const [ore, even] of [[TITANIUM.oreTight, K.even[0]], [TITANIUM.oreTight, K.even[1]], [3, K.even[1]], [1, 9]]) {
    const a = owns(P, Q, ore), b = owns(Q, P, ore);
    let bs = -Infinity;
    for (const x of a) for (const y of b) {
      const off = Math.abs(x.d - y.d), s = x.s + y.s - off / 10 * 2 - Math.abs(x.f - y.f) / 10 * (G.joined ? 0.4 : 0);
      if (s > bs && off <= Math.min(x.d, y.d) * even && dst(x.t, y.t) >= K.apart) { bs = s; own = [x, y]; }
    }
    if (own) break;
  }
  if (!own) return [];
  const out = seats.map((q, k) => ({ p: q.p, own: 1, q, ts: [own[k].t] })), taken = own.map((x) => x.t);

  // 2) The ones for the taking: two tiles side by side. Nobody's by the straight line either: for each colony further off than its own, or no
  // nearer than to the other. Else a rival takes it for its own (aiTiSpot), over the sea too, once a road, a ferry or a bridge joins the two.
  const nobodys = (t) => seats.every((q, k) => dst(t, q.t) > dst(own[k].t, q.t) + 1 || dst(t, q.t) > dst(t, seats[1 - k].t) * 0.87);
  const twos = (ore, most, rate) => {
    const c = [], l = [];
    for (let t = 0; t < N; t++) { if (!will(t, ore) || taken.some((u) => dst(u, t) < TITANIUM.mid.apart * 1.5)) continue; const r = rate(t); if (r) c.push([r.s + plain(t) + h(t, 2) * 5, t, r.lean]); }
    c.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [s, t, lean] of c) {
      if (l.length >= most) break;
      if (l.some((x) => dst(x.t, t) < 4)) continue;
      const p = [t + 1, t + W, t - 1, t - W].find((u) => will(u, ore) && S.elev[u] === S.elev[t] && S.zone[u] === S.zone[t] && nobodys(u));
      if (p !== undefined && tiRoom(G, t, 3) && tiRoom(G, p, 3)) l.push({ s, t, ts: [t, p], lean });
    }
    return l;
  };
  const spots = [], put = (x) => { spots.push(x); taken.push(x.t); };
  if (G.joined) for (const [ore, even, round] of [[TITANIUM.oreTight, K.ground, 1.5], [3, K.ground, 1.5], [3, K.ground * 2, 1.8], [3, K.ground * 2, 2.4]]) {
    const far = Math.max(own[0].d, own[1].d) + K.home * 10, l = twos(ore, 40, (t) => {
      const a = P.walk[t], b = Q.walk[t], lo = Math.min(a, b);
      if (!(a + b < way * round) || lo < far || Math.abs(a - b) > lo * even || !nobodys(t)) return null;
      return { s: -Math.abs(a - b) / 10 - (a + b - way) / 10 * 0.25, lean: 0 };
    });
    for (const x of l) if (spots.length < K.between && !spots.some((y) => dst(x.t, y.t) < K.apart)) put(x);
    if (spots.length) break;
  }
  // (Over the sea: a land that is neither's, or one of them would only have to walk; and ground a landing gets anywhere from, not a ledge shut in by crags: worldWalk.)
  const cont = (t) => A.list[A.terr[t]].cont, open = worldWalk(), want = K.spots - spots.length;
  for (const [ore, lean] of [[TITANIUM.oreTight, K.lean], [3, K.lean], [3, K.lean * 2]]) {
    const l = twos(ore, 48, (t) => {
      if (!open[t] || cont(t) === cont(P.t) || cont(t) === cont(Q.t) || (P.walk[t] < 1e9 && Q.walk[t] < 1e9) || !nobodys(t)) return null;
      const a = P.sea[t], b = Q.sea[t];
      return Math.abs(a - b) > Math.min(a, b) * lean ? null : { s: -(a + b) * 0.12 - Math.abs(a - b) * 0.15, lean: b - a };
    });
    let best = null;
    const pick = [], go = (from) => {
      if (pick.length === want) {
        const s = pick.reduce((v, x) => v + x.s, 0) - Math.abs(pick.reduce((v, x) => v + x.lean, 0)) * 1.2;
        if (!best || s > best.s) best = { s, l: pick.slice() };
        return;
      }
      for (let i = from; i < l.length; i++) if (!pick.some((x) => dst(x.t, l[i].t) < K.apart)) { pick.push(l[i]); go(i + 1); pick.pop(); }
    };
    go(0);
    if (best) { best.l.forEach(put); break; }
  }
  return [...out, ...spots.map((x) => ({ p: -1, own: 0, set: 1, lean: x.lean, ts: x.ts }))];
}

/**
 * Puts the Titanium on a new map: each side's own spot, and the middle ones (TITANIUM). It only fills open tiles, and
 * draws on none of the map's random numbers, so everything else is where it would be without it. (Ithaca I: tiWorld.)
 * Returns the spots ({ p, own, set, ts: tiles }), for the tests; nothing keeps them (tiSpots finds them on the map).
 */
function tiPlace(seed) {
  const G = tiLand();
  G.salt = (seed ^ 0x71a22) >>> 0;
  G.seats = tiSeats();
  if (!G.seats.length) return [];
  for (const q of G.seats) { q.home = tiField(q.t, 0); q.walk = tiField(q.t, 1); }
  G.joined = G.seats.every((q) => G.seats[0].walk[q.t] < 1e9);
  if (S.region) return tiLay(G, tiWorld(G)); // (Ithaca I: by the walks and the sea ways alone)
  if (!G.joined) for (const q of G.seats) q.walk = tiField(q.t, 2);
  for (const q of G.seats) q.way = Math.min(...G.seats.map((r) => (tiFoes(q, r) ? q.walk[r.t] : 1e9)));
  G.way = Math.min(...G.seats.map((q) => q.way));
  // (The middle ones first, having the least room; then a home's own clear of them, or, with no room for that, the other way round.)
  const owns = (taken) => { for (const how of ['', 'lone', 'over']) for (const ore of [TITANIUM.oreTight, 3, 1]) { const o = tiOwn(G, how, ore, taken); if (o) return o; } return null; };
  let mid = tiMid(G, []), own = owns(mid.flat().flatMap((s) => s.ts));
  if (!own && (own = owns([]))) mid = tiMid(G, own);
  return tiLay(G, [...(own || []), ...mid.flat()]);
}
/** ...their tiles, once it is settled where. */
function tiLay(G, all) {
  for (const s of all) for (const t of s.ts) { S.res[t] = R_TITANIUM; S.amt[t] = s.own ? TITANIUM.own.amount : TITANIUM.mid.amount; S.grow[t] = 1; if (S.decor) S.decor[t] = 0; }
  all.way = G.way; all.joined = G.joined; all.G = G;
  return all;
}

/** The Titanium on the map now, a spot at a time: { ts: its tiles, x, y: its middle, n: what's left }. Worked out from the map, for the rivals and the screen. */
function tiSpots() {
  const out = [], W = S.W, N = S.brock ? S.res.length : W * S.H; // (Blackrock: it lies in the caves; the Underway's is left out)
  for (let t = 0; t < N; t++) {
    if (S.res[t] !== R_TITANIUM || !(S.amt[t] > 0) || (S.brock && ucRow((t / W) | 0))) continue;
    const i = t % W, j = (t / W) | 0, s = out.find((o) => o.ts.some((u) => Math.abs((u % W) - i) <= 1 && Math.abs(((u / W) | 0) - j) <= 1));
    if (s) { s.ts.push(t); s.n += S.amt[t]; } else out.push({ ts: [t], n: S.amt[t] });
  }
  for (const s of out) { s.x = s.ts.reduce((a, t) => a + (t % W), 0) / s.ts.length + 0.5; s.y = s.ts.reduce((a, t) => a + ((t / W) | 0), 0) / s.ts.length + 0.5; }
  return out;
}

/** The spot (tiSpots) nearest building L for robots on foot; where no walk leads to any, the nearest in a straight line. For the screen: it only reads. */
function tiNearest(L) {
  const F = tiField(tIdx(L.x, L.y), 1), far = (s) => { const w = Math.min(...s.ts.map((t) => F[t])); return w < 1e9 ? w : 1e9 + dist(s.x, s.y, L.x + 0.5, L.y + 0.5); };
  let best = null, d = Infinity;
  for (const s of tiSpots()) { if (S.cald && S.cald.flow[s.ts[0]]) continue; const w = far(s); if (w < d) { d = w; best = s; } }
  return best;
}

/** The step the two factories open (ADV.at) in a free-play game: every person's colony is told, for nothing else would say so. */
function tiStep(dt) {
  if (S.tick !== Math.round(ADV.at / SIM_STEP) || S.mission) return;
  for (const P of S.players) {
    if (P.ai || P.out || isWild(P.id)) continue;
    postMsg(P.id, `The ${BDEFS.platemill.name} and the ${BDEFS.machineshop.name} can be built now (Build, Make): Plate for your warbots, Machine Parts for your mines and factories. Both take Titanium.`, undefined, undefined, 'info');
  }
}

/**
 * This file's code and the switch's numbers, as text: part of the game's version (gameVersion, js/net.js), as every device
 * puts the Titanium on its own map. All of its functions, by name, so that none can be left out.
 */
function tiVersion() {
  const all = Object.getOwnPropertyNames(globalThis).filter((n) => /^ti[A-Z]/.test(n) && typeof globalThis[n] === 'function').sort();
  return all.map((n) => String(globalThis[n])).join('|') + JSON.stringify([ADV, TITANIUM, PLATE, PARTS]);
}

/* ------------------------------------------------------------------ keeping it, digging it */

/** Why no road, track, pylon, clearing or earthworks go on a Titanium tile (canRoad, railBlocked, clearWhy, tfWhere). */
const TI_KEEP = 'Nothing can be built over Titanium, and it can\'t be cleared.';
/** Why no building goes on one (canPlace). */
const TI_BUILD = `You can't build on Titanium. An Ore Mine within ${TITANIUM.mine} tiles digs it.`;

/** What an Ore Mine is, first thing on its panel: its description in js/defs.js, and this metal. */
const TI_MINE = 'A worker digs Ore from nearby veins, two at a time. With Titanium in reach it digs that first.';

/** Has Mine b's colony plenty of Titanium in store (TITANIUM.rest)? Its Mines leave it in the ground till there is less. */
function tiRest(b) { return tickTotal(b.owner, 'titanium') >= TITANIUM.rest; }

/**
 * Ore Mine b found nothing to dig just now (digPick): with Titanium in its reach, says why it waits (b.status) and returns
 * true; false with none, for the usual words.
 */
function tiWait(b) {
  const r = BDEFS[b.type].radius, r2 = r * r + 0.3, zone = S.zone[tIdx(b.x, b.y)];
  if (!gatherTypes(b.type).includes(R_TITANIUM)) return false;
  let n = 0, taken = 0, foe = 0;
  for (let j = Math.max(0, b.y - r); j <= Math.min(mapRows() - 1, b.y + r); j++) for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
    const t = j * S.W + i;
    if (S.res[t] !== R_TITANIUM || !S.amt[t] || S.zone[t] !== zone || dist2(i, j, b.x, b.y) > r2) continue;
    n++;
    if (S.owner[t] >= 0 && S.owner[t] !== b.owner) foe++; else if (S.resRes[t]) taken++;
  }
  if (!n) return false;
  const rest = tiRest(b);
  b.rest = rest ? 1 : 0; // (stallWhy: its Worker is spared for other work)
  b.status = rest ? `Resting: you have ${Math.floor(tickTotal(b.owner, 'titanium'))} Titanium (it digs more below ${TITANIUM.rest})`
    : taken ? 'Another Mine is digging this Titanium.'
    : foe ? 'This Titanium is inside a rival\'s border: your Ore Mines can\'t dig there.'
    : `This Titanium is in range of enemy guns: ${noHand(b) ? 'its machines wait' : 'its worker waits'}.`;
  noteStall(b, true);
  return true;
}

/**
 * Ore Mine b's Worker was sent off as if it had run dry (updateDepleted), but Titanium still lies in its reach where
 * nothing of b's colony digs: where, in words ('' if none does). It isn't lost: once that border or gun is gone, b digs on.
 */
function tiShut(b) {
  if (b.type !== 'mine' || !advOn()) return '';
  const T = tiReach(b.x, b.y);
  return !T.ts.length ? '' : T.ts.every((t) => S.owner[t] >= 0 && S.owner[t] !== b.owner) ? 'inside a rival\'s border' : 'in range of enemy guns';
}

/** (The deposits are in S.res and S.amt, which hashState counts: here only whose turn it is, tiTurns.) */
function tiHash(int, num, str) {
  for (const b of S.buildings) if (b.tiGot !== undefined) { int(-154); int(b.id); num(b.tiGot); }
}

/** (Of the deposits a save keeps nothing else: world.js checks S.res and S.amt as for every one.) */
function tiCheckSave(o, bad) {
  for (const b of o.buildings || []) if (b && b.tiGot != null && !(typeof b.tiGot === 'number' && b.tiGot >= 0 && b.tiGot <= 1e9)) bad();
}

/**
 * What factory b counts as having had of its colony's Titanium: b.tiGot, all that was ever sent to it, but never more than
 * TITANIUM.owe behind the one that had most, so one just built or long at its stock limit doesn't take all there is for long.
 */
function tiHad(b) {
  let top = 0;
  for (const c of S.buildings) if (c.tiGot > top && !c.dead && c.owner === b.owner) top = c.tiGot;
  return Math.max(b.tiGot || 0, top - TITANIUM.owe);
}

/** n Titanium sets out for factory b (assignHaul). */
function tiSent(b, n) { b.tiGot = tiHad(b) + n; }

/**
 * The factories that work Titanium take turns for it (dispatch, sim.js: `reqs`, sorted): of those with the same priority the
 * one that has had least asks first, so a Plate Mill and a Machine Shop get as much each while there isn't enough for both.
 * (By the common rule, the fewest goods on the way and then the older building, a Mill built first took four loads of a
 * Mine's five; and by whose load was longest ago two of three, for a Shop asks for nothing in the two minutes of its round.)
 * Only these requests change places, among themselves: every other good goes in the order it had.
 */
function tiTurns(reqs) {
  const at = [];
  reqs.forEach((r, k) => { if (r.g === 'titanium' && !r.keep && BDEFS[r.b.type].inp) at.push(k); });
  if (at.length < 2) return;
  const had = new Map(at.map((k) => [reqs[k].b, tiHad(reqs[k].b)]));
  const rs = at.map((k) => reqs[k]).sort((a, c) => a.pri - c.pri || had.get(a.b) - had.get(c.b) || a.b.born - c.b.born || a.b.id - c.b.id);
  at.forEach((k, i) => { reqs[k] = rs[i]; });
}

/* ------------------------------------------------------------------ what the screen says of it (reads only) */

/** The colours of the bits a drill throws out of Titanium (render.js, as ORE_BITS). */
const TI_BITS = ['216,226,238', '150,166,186', '246,250,255'];

/** The Titanium tiles an Ore Mine at (i, j) can dig, and how much is in them: { ts, n }. */
function tiReach(i, j) {
  const r = BDEFS.mine.radius, r2 = r * r + 0.3, zone = S.zone[tIdx(i, j)], ts = [];
  let n = 0;
  for (let y = Math.max(0, j - r); y <= Math.min(mapRows() - 1, j + r); y++) for (let x = Math.max(0, i - r); x <= Math.min(S.W - 1, i + r); x++) {
    const t = y * S.W + x;
    if (S.res[t] === R_TITANIUM && S.amt[t] && S.zone[t] === zone && dist2(x, y, i, j) <= r2) { ts.push(t); n += S.amt[t]; }
  }
  return { ts, n };
}
/** Has Ore Mine b (or a site of one, or one to be placed: x, y, stock) any of good g to give, Ore or Titanium: some waiting in it, or a tile of it in reach? */
function tiGives(b, g) {
  if ((b.stock[g] || 0) >= 1) return true;
  const r = BDEFS.mine.radius, r2 = r * r + 0.3, zone = S.zone[tIdx(b.x, b.y)];
  for (let y = Math.max(0, b.y - r); y <= Math.min(mapRows() - 1, b.y + r); y++) for (let x = Math.max(0, b.x - r); x <= Math.min(S.W - 1, b.x + r); x++) {
    const t = y * S.W + x;
    if (S.res[t] && S.amt[t] && S.zone[t] === zone && RES[S.res[t]] && RES[S.res[t]].good === g && dist2(x, y, b.x, b.y) <= r2) return true;
  }
  return false;
}
/** A standing Ore Mine or site other than `not` with one of tiles ts in its reach (whose is asked by the caller), or null. */
function tiOther(ts, not) {
  return S.buildings.find((b) => !b.dead && b.type === 'mine' && b !== not && ts.some((t) => dist2(t % S.W, (t / S.W) | 0, b.x, b.y) <= BDEFS.mine.radius ** 2 + 0.3 && S.zone[t] === S.zone[tIdx(b.x, b.y)])) || null;
}

/** What placing an Ore Mine at (i, j) adds to its hint: the Titanium it would reach, and whether a Mine digs that already. */
function tiPlaceText(i, j) {
  const T = tiReach(i, j);
  if (!T.ts.length) return '';
  const o = tiOther(T.ts, null);
  return ` <span class="ok"><b>${T.n} Titanium</b> in reach: it digs that first.</span>` + (T.ts.length === 1 && o && o.owner === ME ? ' <span class="err">Another Mine of yours reaches it: only one can dig a deposit at a time.</span>' : '');
}

/** What the panel of the Titanium deposit at tile t says. */
function tiText(t) {
  const o = tiOther([t], null), foe = S.owner[t] >= 0 && S.owner[t] !== ME;
  return `<b>${S.amt[t]} Titanium</b> left here. ` +
    (o && o.owner === ME && o.built ? '<span class="ok">Your Ore Mine reaches it.</span> ' : foe ? '<span class="err">It is inside a rival\'s border: your Ore Mines can\'t dig it until that border is gone.</span> ' : `An Ore Mine within ${TITANIUM.mine} tiles digs it, before any Ore. `) +
    'A Plate Mill turns it into Plate for your warbots, a Machine Shop turns it into Machine Parts for your buildings. There are only a few deposits on the planet, and they never refill. No road, track or earthworks can go over it.';
}

/** An Ore Mine's rows on its panel ([html]): the Titanium in reach, and what waits for a Hauler. */
function tiPanel(b, mine) {
  if (b.type !== 'mine') return [];
  const T = tiReach(b.x, b.y), st = b.stock.titanium || 0, out = [];
  if (T.ts.length) out.push(`<div class="kv"><span>Titanium in reach</span><span>${T.n} in ${T.ts.length} deposit${T.ts.length > 1 ? 's' : ''}</span></div>`);
  if (mine && (T.ts.length || st)) out.push(`<div class="kv"><span>Titanium waiting for pickup</span><span>${goodTag('titanium', `${st}/${BDEFS.mine.out.titanium}`)}</span></div>`);
  if (mine && T.ts.length) out.push(`<p class="hint">It digs Titanium before Ore, and leaves it in the ground while you have ${TITANIUM.rest} or more.</p>`);
  return out;
}

'use strict';
/*
 * Terrafall — the mission campaign, which is also the tutorial: it starts with the very basics and, chapter by
 * chapter, teaches every part of the game. Missions are on hand-picked planets, each with its own goals, starting
 * conditions and hand-placed features, and five of the difficulty levels rivals have (Settler, Pioneer, Colonist,
 * Commander, Warlord; not Sovereign: DIFFICULTY in js/defs.js; bigger goals, less in the Command Base, a clock, tougher rivals). Every mission is open from the start; finishing one ticks it off at that difficulty, and
 * the Missions list marks the first one not yet finished as Next up.
 *
 * The campaign is in eight chapters, played in this order: First Steps (one idea at a time: a building and its road,
 * Stone and Cement, batteries, the first Alloy), Growing the Colony (bots, farmed Fuel, regrowing groves, Outposts),
 * Roads and Traffic, Industry and Trade, Sea and Sky (ports, bridges over canyons, airships and earthworks; all in Colony games, so the economy is learned in peace), Into the Void
 * (spacecraft out on the Orbital platforms: the Launch Pad, a Shuttle run, a Dropship landing past a raised drawbridge, a derelict module; salvage in
 * the Graveyard), then First Contact (the Murmur's nests, their cavern lair the Hollow, their craft and other forms, a rival to practise on, a border
 * war, a chokepoint to hold) and War (with The Void Fleet's fleet action and siege in space after Siege Breakers), including the Uplinks race in
 * King of the Hill and the Territories in Survey Lines before Final Descent. From the second mission on, setup puts down the colony the earlier
 * missions taught (`kit`), so each one is spent on its new idea.
 *
 * A mission: { id (progress is saved by it: keep it when a mission is reworked), name, chapter (the list's heading:
 * a chapter's missions sit together, in order), brief (two sentences at most), intro: [up to 5 lines for the briefing
 * card], mode, seed, size, rough, rich, biome, shape, players, style (the rival's doctrine, a PERSONALITIES key, or 'random'),
 * victory (a way to win other than capture, a VICTORY key: 'uplinks' places the Uplinks, 'territories' the relay masts), rival: [Settler, Colonist,
 * Commander] (its level), rivalBonus (extra of every good in its Command Base), passive: [Settler, Colonist, Commander] (a rival that
 * never attacks), limit (minutes per difficulty, 0 none: Pioneer has Settler's, Warlord Commander's), nuke/war/lab/refit/events/mega/advanced (switch on what missions otherwise
 * leave out: a Nuclear race, warbots and defences in Colony, the Research Lab, the Refit Works, planet events, Megastructures, Titanium's two buildings: its layout puts the Titanium there), pressOn (the rival's
 * trade convoys keep to schedule, out of a besieged base and past raiders: convoysPress), caves (caves under the map: js/caves.js), under(S) (its setup down in them, after setup: the caves are made last), murmur ('quiet' or
 * 'active': the Murmur, with their nests, tunnels and nights; the older wildlife: true is Active), layout(m, W) (edits the generated map), setup(S, diff) (after the landing; S.mission already exists), goals
 * (1 to 4, met in any order, shown one at a time as the next goal), tick(S, M) (once a second, before the goals are counted) }.
 * A goal: { kind, n (one number or [Settler, Colonist, Commander]), hint (how to do it, shown while it's the next goal: the
 * real button names in <b> and keys in <kbd>), ui (CSS selector of the button(s) to light up meanwhile; when none is
 * on screen the button that opens them lights up, and for a panel button a ring pulses on the building to tap: `at`,
 * a building type, or the one the hint names), focus(S) (a specific target or { e, ui } for a goal with stages), text (its own objective text, "{n}" for the number, or [one, many] to
 * pick by the number), hold (it must still hold at the end: a goal once met otherwise stays met), wait (for a `built`
 * goal: the hint while its site goes up, else a stock one says to wait, or to Lay road to a site with none), now(S) (another
 * hint for the stage the goal is at, or '' for its own) }.
 * Goal kinds the game counts by itself:
 *   built     have `n` finished buildings of `type`
 *   made      produce `n` of `good` over the mission (not starting stock or goods a setup adds)
 *   bots      build `n` new bots (any type, or `type`) at the Foundry or a yard (not the ones you start with)
 *   own       have `n` bots of `type` at once
 *   paths     have `n` road tiles of surface `tier` or better (1 road, 2 asphalt)
 *   oneway    have `n` one-way road tiles
 *   lights    have `n` traffic lights up
 *   land      claim `n` percent of the land
 *   outposts  capture `n` rival Outposts (or other garrisons)
 *   capture   capture the rival Command Base (the capture lock below keeps it for last)
 * Any other kind is a name for a goal that counts itself with `count(P, S)` (P is player 0) and has its own `text`:
 * placed, linked, moved, bridges, ramps, research, line, trades, nests, looted, survive, nukes and so on.
 *
 * Helpers: for layout, mapTiles, placeField, placeFertile and mirrored (both sides alike in Versus); for setup,
 * preBuild (one finished building, road-joined if asked) and kit(S, types, workers) (the colony so far: KIT6 is
 * gathering, Cement, a Fuel Station, Alloy, Chips and the Bot Foundry, KIT7 adds a Bio Farm, KIT8 a Grove Planter); for
 * counts, ownTiles.
 * The capture lock (captureLocked): while any other goal is open, the last rival's Command Base can't be taken, so a
 * mission is never lost by winning too soon.
 */

const CAMPAIGN_KEY = 'botfall.campaign';
/*
 * The levels: a mission's `diff` is an index into MISSION_DIFFS, DIFF_ORDER up to Warlord (no Sovereign missions) (0 Settler, 1 Pioneer, 2 Colonist, 3 Commander,
 * 4 Warlord). Missions were tuned on three levels, and their per-level values ([a, b, c]: goal sizes, rival
 * levels, clocks, setup numbers) stay written that way: a is Settler, b Colonist, c Commander (the old Easy, Normal
 * and Hard), Pioneer falls between a and b, and Warlord goes half a step past c (one rival level up, a goal half
 * again as much bigger). A five-long array gives each level its own value. mPick reads either.
 */
const MISSION_DIFFS = DIFF_ORDER.slice(0, DIFF_ORDER.indexOf('warlord') + 1); // (up to Warlord: no Sovereign missions)
const MISSION_DIFF_NAMES = MISSION_DIFFS.map((k) => DIFFICULTY[k].label);
const MISSION_DIFF_DEFAULT = 2; // Colonist (the old Normal)
/** Where the old three levels (Easy, Normal, Hard) went: progress and saves from before carry over. */
const MISSION_OLD_DIFF = [0, 2, 3];

function mPick(v, d) {
  if (!Array.isArray(v)) return v;
  if (v.length !== 3) return v[Math.min(d, v.length - 1)];
  const [a, b, c] = v;
  if (d === 0 || d === 2 || d === 3) return v[d === 0 ? 0 : d - 1];
  if (typeof a === 'number') {
    const int = Number.isInteger(a) && Number.isInteger(b) && Number.isInteger(c), floor = Math.min(a, b, c) >= 0 ? 0 : -Infinity;
    if (d === 1) return int ? a + Math.trunc((b - a) / 2) : (a + b) / 2;
    return Math.max(floor, int ? c + Math.ceil((c - b) / 2) : c + (c - b) / 2);
  }
  if (typeof a === 'string' && DIFFICULTY[a]) {
    const i = (k) => MISSION_DIFFS.indexOf(k);
    return d === 1 ? MISSION_DIFFS[Math.floor((i(a) + i(b)) / 2)] : MISSION_DIFFS[Math.min(MISSION_DIFFS.length - 1, i(c) + 1)];
  }
  return d === 1 ? a : c; // (a switch, passive: Pioneer as Settler, Warlord as Commander)
}

/** A mission's time limit at level d, in minutes (0 none): Pioneer keeps Settler's, Warlord Commander's. */
function mLimit(def, d) { const L = def.limit || []; return (L.length === 5 ? L[d] : L[[0, 0, 1, 2, 2][d]]) || 0; }

/* --- hand-placed features: helpers that edit a freshly generated map (generateMap's output) --- */

function mapTiles(m, W, cx, cy, r, fn) {
  const H = m.terrain.length / W;
  for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) {
    for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
      if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || dist2(i, j, cx, cy) > r * r) continue;
      const t = j * W + i;
      // Keep landing zones clear.
      if (m.bases.some((b) => dist2(i, j, b.x, b.y) < 12)) continue;
      fn(t, i, j);
    }
  }
}

/** Scatter a resource field on open ground (fill = share of tiles that get a node). */
function placeField(m, W, cx, cy, r, type, fill, seed) {
  mapTiles(m, W, cx, cy, r, (t, i, j) => {
    if (m.terrain[t] !== T_GROUND || m.ramp[t] || hash2(i, j, seed || 77) > fill) return;
    m.res[t] = type; m.amt[t] = RES[type].amount; m.grow[t] = 1; m.fert[t] = 0;
  });
}

function placeFertile(m, W, cx, cy, r) {
  mapTiles(m, W, cx, cy, r, (t) => { if (m.terrain[t] === T_GROUND && !m.ramp[t] && !m.res[t]) m.fert[t] = 1; });
}

/**
 * For a mission's setup: a finished `type` for `owner` on the nearest open spot to (x, y) it may stand on (within
 * `reach` tiles), joined to the owner's roads by finished road when `road` is set. Returns the building, or null.
 */
/**
 * Made Ready's land (Terraforming stage 5): east of the Command Base a dry basin closed in by a ridge a level up, a 3 by 3
 * shelf on the ridge's west side for the Reservoir and a ramp up to it; north of the base a two-level mesa with room for
 * the Leveller south of it (its yard cleared). What lay there is cleared; the ground is put back to the base's level first.
 */
function madeReadyLand(S, L) {
  const e0 = S.elev[tIdx(L.x, L.y)], BX = L.x + 11.5, BY = L.y - 2.5, MX = L.x - 4, MY = L.y - 11;
  for (let j = Math.max(1, L.y - 18); j <= Math.min(S.H - 2, L.y + 6); j++) for (let i = Math.max(1, L.x - 12); i <= Math.min(S.W - 2, L.x + 19); i++) {
    const t = tIdx(i, j), d = dhypot(i + 0.5 - BX, j + 0.5 - BY), m = Math.max(Math.abs(i + 0.5 - MX) / 3.5, Math.abs(j + 0.5 - MY) / 2.5);
    const shelf = i >= L.x + 4 && i <= L.x + 6 && j >= L.y - 5 && j <= L.y - 3, yard = i >= L.x - 6 && i <= L.x - 2 && j >= L.y - 7 && j <= L.y - 4;
    if (d >= 7 && m >= 1.35 && !shelf && !yard) continue;
    if (S.bAt[t]) continue;
    S.terrain[t] = T_GROUND; S.res[t] = R_NONE; S.amt[t] = 0; S.road[t] = 0; S.ramp[t] = 0; S.fert[t] = 0; if (S.decor) S.decor[t] = 0; if (S.ford) S.ford[t] = 0;
    S.elev[t] = e0;
    if ((d >= 4.4 && d < 6.6) || shelf) S.elev[t] = e0 + 1;
    if (m < 1) S.elev[t] = e0 + (m < 0.55 ? 2 : 1);
  }
  const up = tIdx(L.x + 3, L.y - 5); // (a ramp up onto the shelf from the base's side, by the Reservoir's door)
  if (!S.bAt[up]) { S.terrain[up] = T_GROUND; S.res[up] = R_NONE; S.elev[up] = e0 + 1; S.ramp[up] = 1; }
  for (const r of [tIdx(Math.floor(BX), Math.floor(BY) - 6), tIdx(L.x + 5, L.y - 1)]) if (S.elev[r] === e0 + 1 && !S.bAt[r]) S.ramp[r] = 1; // (and up onto the ridge from the north and the south-west, so the shelf is not its only way up)
  terrainChanged();
}

/**
 * What Lies Under's setup: the cave nearest the Command Base L as Hollow Ground left it. A tunnel of yours down into it, paved; road from its
 * portals to the base and to a Depot and a Fuel Station down there; and a shaft someone sank from its floor, all but the last minute and a half of the dig to
 * the great cavern (js/deep.js), whose hum is loud already. Returns the Depot.
 */
function deepFoothold(S, L) {
  const W = S.W, near = (t) => { const f = ugFold(t); return dist2(f % W, (f / W) | 0, L.x, L.y); };
  const C = S.ug.c.filter((c) => !c.nat).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0], ends = ugTiles(C).filter((t) => !tunEndWhy(t)).sort((a, b) => near(a) - near(b)), e = ends[0], f = ugFold(e), home = S.zone[tIdx(L.x + 1, L.y + 2)];
  // The entrance: open ground of the base's own, a short way from there.
  let s = -1, bd = Infinity;
  for (let t = 0; t < W * S.H; t++) { if (S.zone[t] !== home || tunEndWhy(t)) continue; const d = dist2(t % W, (t / W) | 0, f % W, (f / W) | 0); if (d >= 16 && d + near(t) < bd) { bd = d + near(t); s = t; } }
  const p = [s]; let x = s % W, y = (s / W) | 0;
  while (x !== f % W || y !== ((f / W) | 0)) { x += Math.sign((f % W) - x); y += Math.sign(((f / W) | 0) - y); p.push(tIdx(x, y)); }
  p[p.length - 1] = e;
  S.tunnels = S.tunnels || []; S.tunN = (S.tunN || 0) + 1;
  const T = { id: S.tunN, o: 0, p, d: p.length, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: p.length - 2, rl: 0, cv: null, u: 0, sp: 0, h: {} }, a = addBuilding(0, 'portal', s % W, (s / W) | 0, true), b = addBuilding(0, 'portal', e % W, (e / W) | 0, true);
  a.tun = b.tun = T.id; a.end = 0; b.end = 1; T.a = a.id; T.b = b.id;
  S.tunnels.push(T); C.op = 1; C.kn[0] = 3;
  computeTerritory(); tunChanged();
  for (const t of roadRouteTo(0, a) || []) setRoad(t % W, (t / W) | 0, true, 0);
  const D = preBuild(0, 'depot', e % W, ((e / W) | 0) + 3, { road: true, reach: 6, stock: { cement: 40, alloy: 16, crystal: 24, fuel: 14, stone: 10 } });
  if (D) preBuild(0, 'charger', D.x + 2, D.y, { road: true, reach: 6, stock: { fuel: 8 } }); // (so the Workers down there needn't go home to charge)
  computeTerritory(); computeZones();
  // The shaft, away from the road and the Depot.
  const q = ucMake(), at = ends.filter((t) => ucDigOk(t) && !S.road[t] && dist2(t % W, (t / W) | 0, e % W, (e / W) | 0) >= 9), D0 = D || b;
  at.sort((u, v) => dist2(u % W, (u / W) | 0, D0.x, D0.y) - dist2(v % W, (v / W) | 0, D0.x, D0.y));
  const w = UC.digSecs - 90;
  q.digs.push({ id: 1, o: 0, u: 0, f: at[0] ?? ends[ends.length - 1], w, pd: w / UC.digStep, st: 'stop', why: 'Stopped' });
  q.stir = q.least = 94; // (loud from the start, and it stays so: four drills wake them in three minutes or so, however long the building took)
  return D0;
}

/** Blackrock's mission: a goal pointing at your robot of this type and a button of its panel. */
function brockGoalBot(type, ui) { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === type); return u ? { e: u, ui } : null; }
/** The straight way from cave A to cave B for colony o's tunnel, near its ends' middles: the route orderBore takes. */
function brockWay(o, A, B, wide, zone) {
  const W = S.W, k = S.ug.k, ok = (t) => !tunEndWhy(t) && (!wide || [1, W, W + 1].every((d) => !tunEndWhy(t + d)));
  const gap = (l, x, y) => l.filter(ok).sort((a, b) => dist2(a % W, (a / W) | 0, x, y) - dist2(b % W, (b / W) | 0, x, y) || a - b)[0];
  const s = gap(ugTiles(A).filter((t) => zone === undefined || S.zone[t] === zone), B.x, B.y + k), e = gap(ugTiles(B), s % W, (s / W) | 0), p = [s]; let x = s % W, y = (s / W) | 0;
  const ex = e % W, ey = (e / W) | 0;
  while (x !== ex || y !== ey) { if (x !== ex && (Math.abs(ex - x) >= Math.abs(ey - y) || y === ey)) x += Math.sign(ex - x); else y += Math.sign(ey - y); p.push(tIdx(x, y)); }
  return p.map((t, n) => (n && n < p.length - 1 ? ugFold(t) : t));
}
/** A tunnel of colony o from cave A to cave B, already dug. */
function brockReady(o, A, B, wide) {
  const L = getE(S.players[o].lander), u = addBot(o, 'tunneler', L.x + 3.5, L.y + 3.5), p = brockWay(o, A, B, wide, homeZone(o));
  S.tunN = (S.tunN || 0) + 1;
  const T = { id: S.tunN, o, p, d: p.length, acc: 0, fu: 0, a: 0, b: 0, op: 0, rd: 0, rl: 0, cv: null, u: u.id, sp: 0, h: {}, wk: 1, kn: 0, hit: [] }; if (wide) T.wide = 1;
  S.tunnels = (S.tunnels || []).concat([T]); u.task = null;
  wkDone(u, T); removeBot(u); T.u = 0; B.kn[o] = 3; B.op = 1; S.players[o].stats.tunnels = 0;
  computeZones(); tunChanged(); computeTerritory();
  return T;
}

/** The enemy's dig: from a cave near the player's cavern that isn't theirs yet, all but the last tiles of the way there done. The tunnel's id, or -1. */
function brockFoeDig(S, L) {
  const k = S.ug.k, H = S.ug.c[S.brock.homes[0] - 1], F = S.mission.fort, f = getE(F), C = S.ug.c.filter((c) => !S.brock.homes.includes(c.id) && ugKnows(0, c) < 3 && !(f && ugCaveAt(tIdx(f.x, f.y)) === c)).sort((a, b) => dist2(a.x, a.y + k, L.x, L.y) - dist2(b.x, b.y + k, L.x, L.y))[0];
  if (!C) return -1;
  const p = brockWay(1, C, H, 0), at = p.length - 6, x = p[0] % S.W, y = (p[0] / S.W) | 0; if (at < 1) return -1;
  S.tunN = (S.tunN || 0) + 1; C.kn[1] = 3; C.op = 1;
  const u = addBot(1, 'tunneler', x + 0.5, y + 0.5), T = { id: S.tunN, o: 1, p, d: at, acc: 0, fu: 0, a: 0, b: 0, op: 0, rd: 0, rl: 0, cv: null, u: u.id, sp: 0, h: {}, wk: 1, kn: 0, hit: [C.id] };
  S.tunnels = (S.tunnels || []).concat([T]); wkSync(); computeZones(); tunChanged();
  const t = wkFloor(T, at - 1); u.x = (t % S.W) + 0.5; u.y = ((t / S.W) | 0) + 0.5; u.bat = 100; u.task = { type: 'bore', tn: T.id, e: 0, ph: 0 };
  const B = getE(S.players[1].lander); if (B) B.stock.fuel = (B.stock.fuel || 0) + 80; // (a rival keeps the first of it for its chargers)
  return T.id;
}

function preBuild(owner, type, x, y, opts) {
  const o = opts || {}, reach = o.reach || 12;
  for (let r = 0; r <= reach; r++) {
    for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) {
      if (Math.max(Math.abs(i - x), Math.abs(j - y)) !== r || !inMap(i, j) || !canPlace(owner, type, i, j).ok) continue;
      const b = addBuilding(owner, type, i, j, true);
      if (o.stock) for (const g in o.stock) b.stock[g] = (b.stock[g] || 0) + o.stock[g];
      if (o.road) { const route = roadRouteTo(owner, b) || []; for (const t of route) setRoad(t % S.W, (t / S.W) | 0, true, owner); }
      return b;
    }
  }
  return null;
}

// Arterial's two prepared strips, with a parallel ordinary service road.
function arterialRoute(base) {
  return { x: base.x + 5, north: base.y - 20, south: base.y - 5 };
}

function arterialPairs(P, S, surfaced) {
  const { x, north, south } = arterialRoute(getE(P.lander));
  let pairs = 0;
  for (let y = north; y <= south; y++) {
    const out = tIdx(x, y), back = tIdx(x - 1, y);
    const lane = (t, dir) => S.road[t] === dir && wayOwner(t) === P.id &&
      (S.pave[t] === 3 || (!surfaced && S.paveMark[t] === 2));
    if (lane(out, 5) && lane(back, 3)) pairs++;
  }
  return pairs;
}

/**
 * Siege Breakers: the Warden's outer works, there from the start whatever it goes on to build itself (since the rival
 * AI got thriftier, the Easy Warden built two turrets and no Wall, its army was gone by minute 8, and "Take out 3 Walls
 * or turrets" was left with nothing to take out). A line of Wall across the way in from the player's side, 7 tiles
 * out from its Command Base and 7 long, with guns behind it: two Pulse Turrets, and a Minigun Nest from Colonist up.
 */
function siegeWorks(S, diff) {
  const R = getE(S.players[1].lander), L = getE(S.players[0].lander);
  const dx = L.x - R.x, dy = L.y - R.y, d = Math.sqrt(dx * dx + dy * dy) || 1, fx = dx / d, fy = dy / d, px = -fy, py = fx;
  const cx = R.x + fx * 7, cy = R.y + fy * 7;
  for (let k = -3; k <= 3; k++) {
    const i = Math.round(cx + px * k), j = Math.round(cy + py * k);
    if (inMap(i, j) && canPlace(1, 'wall', i, j).ok) addBuilding(1, 'wall', i, j, true);
  }
  const gun = (type, side, stock) => preBuild(1, type, Math.round(cx - fx * 2.5 + px * side), Math.round(cy - fy * 2.5 + py * side), { reach: 3, stock });
  gun('turret', -2, { crystal: 20 });
  gun('turret', 2, { crystal: 20 });
  if (diff >= 2) gun('minigun', 0, { ammo: 12 });
  computeTerritory();
}

/**
 * Mooring Lines: a foothold on the nearest mesa with Crystal, 14 to 30 tiles from the Command Base L across the canyon
 * (another area, with room round it): a Drop Outpost as a Cargo Plane drops one (supplied by air, holding the Cement and
 * Alloy for a Mooring Mast, Fuel for its chargers), with two Workers who build there by hand.
 */
function mooringFoothold(S, L) {
  const home = S.zone[tIdx(L.x, L.y)];
  let best = null, bd = Infinity;
  for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) {
    const t = tIdx(i, j), d = dist(i, j, L.x, L.y), z = S.zone[t];
    if (z === home || z < 0 || S.terrain[t] !== T_GROUND || S.res[t] || S.bAt[t] || S.ramp[t] || d < 14 || d > 30 || d >= bd) continue;
    let cr = 0, room = 0;
    for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) {
      if (!inMap(i + di, j + dj)) continue;
      const u = tIdx(i + di, j + dj);
      if (S.zone[u] !== z) continue;
      if (S.res[u] === R_CRYSTAL) cr++;
      if (Math.abs(di) <= 3 && Math.abs(dj) <= 3 && S.terrain[u] === T_GROUND && !S.res[u]) room++;
    }
    if (cr >= 3 && room >= 25) { bd = d; best = t; }
  }
  if (best === null) return null;
  const b = addBuilding(0, 'dropost', best % S.W, (best / S.W) | 0, true);
  b.airSupply = true; b.keep = { fuel: 3 }; b.deployedAt = S.time;
  b.stock.cement = 10; b.stock.alloy = 6; b.stock.fuel = 6;
  computeTerritory(); computeZones();
  for (let k = 0; k < 2; k++) { const w = addBot(0, 'worker', b.x, b.y); enterBuilding(w, b); }
  S.players[0].stats.startBots = S.players[0].stats.bots;
  return b;
}

/**
 * Into the Void's setup (Orbital platforms): the deck on the home deck's west, cut off (both its drawbridges stuck up for
 * good), with a Drop Outpost of yours on it that asks for Cement and Fiber and has Supply by air on (a Shuttle's first run),
 * the drifting asteroids, and one derelict Solar Array adrift off the cut-off deck's far end, out of that Outpost's land
 * (an Outpost built by the Workers a Dropship lands there takes it). S.mission.farT: a tile of the cut-off deck.
 */
function voidFoothold(S, L) {
  const O = S.orb;
  if (!O) return;
  const home = O.plats.findIndex((D) => L.x >= D.x0 && L.x <= D.x1 && L.y >= D.y0 && L.y <= D.y1);
  // the deck joined to home by a bridge, west of home's middle
  let far = -1;
  for (const B of O.br) { const o = B.a === home ? B.b : B.b === home ? B.a : -1; if (o >= 0 && O.plats[o].kind === 'deck' && (far < 0 || O.plats[o].x0 < O.plats[far].x0)) far = o; }
  if (far < 0) return;
  const D = O.plats[far], cx = Math.floor((D.x0 + D.x1) / 2);
  // its Outpost, at the deck's middle, before the bridges go up (while Workers could still walk there)
  let ot = -1;
  for (let r = 0; r <= 4 && ot < 0; r++) for (let j = D.y0 + 2; j <= D.y1 - 2 && ot < 0; j++) for (let i = D.x0 + 1; i <= D.x1 - 1; i++) { const t = tIdx(i, j); if (Math.abs(j - (Math.floor((D.y0 + D.y1) / 2) + 2)) === r && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && !orbTile(t)) { ot = t; break; } }
  const b = ot >= 0 ? addBuilding(0, 'dropost', ot % S.W, (ot / S.W) | 0, true) : null; // (a Drop Outpost: storage, so its supply orders stand)
  if (b) { b.airSupply = true; b.keep = { cement: 6, fiber: 4 }; b.deployedAt = S.time; computeTerritory(); }
  for (let k = 0; k < O.br.length; k++) {
    const B = O.br[k];
    if (B.a !== far && B.b !== far) continue;
    orbFlip(k, true); B.mv = 0; B.cd = 1e9; // (stuck: no order moves it)
  }
  computeZones();
  S.mission.farT = tIdx(cx, Math.floor((D.y0 + D.y1) / 2));
  spaceSetup(S.seed);
  // the Solar Array: open space off the cut-off deck's north end, out of its Outpost's land, the nearest such to the deck
  let best = null, bd = Infinity;
  for (let j = 1; j < S.H - 2; j++) for (let i = 1; i < S.W - 2; i++) {
    const sq4 = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].map(([a, c]) => tIdx(a, c));
    if (!sq4.every((t) => voidTile(t) && !orbTile(t) && S.owner[t] < 0)) continue;
    let shore = false;
    for (let c = j - 2; c <= j + 3 && !shore; c++) for (let a = i - 2; a <= i + 3; a++) if (inMap(a, c) && S.terrain[tIdx(a, c)] === T_GROUND && S.zone[tIdx(a, c)] === S.zone[S.mission.farT]) { shore = true; break; }
    if (!shore || j > D.y0 || S.owner[modShore(i, j)] >= 0) continue; // (off the deck's north end, out of its Outpost's land)
    const d = dist(i + 1, j + 1, cx, D.y0);
    if (d < bd) { bd = d; best = { i, j }; }
  }
  S.space.mods = best ? [{ id: 1, k: 'solar', x: best.i, y: best.j, st: modShore(best.i, best.j), owner: -1, jam: 0, done: 0, tw: 1 }] : [];
}

/**
 * The Gray Sound: a Pressure Dome of `owner`'s, up, on open floor by its Command Base (the spot with the most free tiles
 * under it; `front`: on the side toward the other colony), with the factories `types` finished under it and joined to its
 * roads. Returns the dome (its Airlock), or null.
 */
function seaWorks(S, owner, types, front) {
  const L = getE(S.players[owner].lander), had = L.stock.stone, to = owner ? 1 : -1; // (player 0's base is at the bottom of the map)
  L.stock.stone = BDEFS.pdome.cost.stone; // (canPlace asks for the Stone: this one is free)
  let best = null, bs = -Infinity;
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) {
    const d = dist(i, j, L.x, L.y);
    if (d > 13 || !canPlace(owner, 'pdome', i, j).ok) continue;
    let open = 0;
    seaDisc(tIdx(i, j), OCEAN.dome.pdome.r, (t) => { if (!S.bAt[t] && !S.res[t] && !S.road[t] && !S.fert[t]) open++; });
    const s = open - d + (front ? (j - L.y) * to : 0);
    if (s > bs) { bs = s; best = [i, j]; }
  }
  L.stock.stone = had;
  if (!best) return null;
  const D = addBuilding(owner, 'pdome', best[0], best[1], true);
  seaUp(D);
  computeTerritory();
  for (const type of types) preBuild(owner, type, D.x + (D.x < L.x ? 1 : -1), D.y, { road: true, reach: 3 });
  computeTerritory();
  return D;
}
/** For the ocean missions' goals: player 0's factories that need air, finished and not flooded, under a Pressure Dome's whole glass or in a sea cave. */
function seaMade(S) { return S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && !b.sunk && SEA_DRY.has(b.type) && (S.cave[tIdx(b.x, b.y)] === 1 || (seaOver(b) || b).type === 'pdome')).length; }
/** ...and its Drop Outposts past the trench in front of its base. */
function seaPosts(S) { return S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'dropost' && b.y < OCEAN.trench.v * (S.H - 1)); }
/** ...and a robot of player 0's of this type, or null: one in its pen first. */
function seaSub(S, type) { const L = S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === type); return L.find((u) => u.inside) || L[0] || null; }
/** ...and the button that opens submarine u in its pen's list, with those of its own panel after it. */
function seaOpen(u, ui) { return { e: u, ui: `button[data-bot="${u.id}"], ${ui}` }; }
/** Factory sites of player 0's going up, enough for goal g with those done, or null. */
function seaRising(S, g) { const L = S.buildings.filter((b) => !b.dead && b.owner === 0 && !b.built && SEA_DRY.has(b.type) && !siteNeedsRoad(b)); return L.length && seaMade(S) + L.length >= goalNeed(g, S.mission.diff) ? L : null; }
/** Player 0's Pikes against the rival's weakest whole dome: { P: the Pikes, D: that dome, ok: have they torpedoes enough for its glass between them? } */
function seaVolley(S) {
  const P = S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'pike'), D = S.buildings.reduce((a, b) => (!b.dead && b.owner === 1 && b.gl && b.gl.up && (!a || b.gl.hp < a.gl.hp) ? b : a), null);
  return { P, D, ok: !!D && P.reduce((n, u) => n + (u.torp || 0), 0) * SUB.pike.dome >= D.gl.hp };
}

/** The Giant Forest: the tree by Command Base L that joins the trees next to the base to the rest of the wood ({ gap }), and where a fire that comes its way starts, two trees further on ({ lit }). */
function woodGapTree(S, L) {
  const T = S.forest.trees, far = (k) => dist(T[k][0], T[k][1], L.x + 0.5, L.y + 0.5), by = (k) => T.map((_, q) => q).filter((q) => q !== k && woodTouch(k, q));
  const part = (from, no) => { const on = [from]; for (const a of on) for (const b of by(a)) if (b !== no && !on.includes(b)) on.push(b); return on; };
  let best = null, bv = -Infinity;
  T.forEach((_, k) => {
    if (far(k) < 9 || far(k) > 15) return;
    for (const q of by(k)) {
      const P = part(q, k), home = by(k).filter((h) => !P.includes(h)), lit = by(q).find((h) => h !== k && P.includes(h) && !by(k).includes(h));
      if (P.length < 6 || lit === undefined || !home.length || Math.min(...P.map(far)) < 12) continue;
      const v = home.length * 4 - far(k) + Math.min(...P.map(far)) * 0.5;
      if (v > bv) { bv = v; best = { gap: k, lit }; }
    }
  });
  return best || { gap: 0, lit: 1 };
}
/** The Giant Forest: a spot in the open for a Turret of the colony at Command Base E, and a tree that comes down on it: { t, k }, or null. */
function woodTurretSpot(S, E) {
  const T = S.forest.trees, mid = S.H / 2; let best = null, bv = -Infinity;
  T.forEach(([x, y], k) => {
    if (y > mid - 4 || dist(x, y, E.x, E.y) < 10) return;
    for (let a = 0; a < 64; a += 2) {
      const t = woodLine(k, (a * Math.PI) / 32)[7];
      if (t === undefined || woodCov(t) || S.res[t] || S.road[t] || S.bAt[t] || !walkable(t) || !canPlace(1, 'turret', t % S.W, (t / S.W) | 0, true).ok) continue;
      const d = dist(t % S.W, (t / S.W) | 0, E.x, E.y), v = -Math.abs(d - 9.5) - (dist(x, y, E.x, E.y) < d + 3 ? 20 : 0); // (out in front of the base, the tree further out)
      if (v > bv) { bv = v; best = { t, k }; }
    }
  });
  return best;
}

/** The Geode: player 0's buildings in one beam that work faster for it. */
function litWorks(S) { return S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && gemWorks(b.type) && gemOn(b) === 1).length; }
/** The Geode: where a goal points once a robot that can do it is selected and `act` ('turn', 'shoot') is being picked: the marked crystal or heap; or null. */
function gemMarked(S, act) { const A = UI.spaceAct, c = S.mission.gemMark; if (!A || A.kind !== 'gem' || A.act !== act || A.k !== undefined || !(c >= 0)) return null; const [x, y] = gemPlace(c); return { e: { x: x - 0.5, y: y - 0.5 }, ui: '' }; }

/** Emerald Caldera: player 0's Warbots in the crater; its mines and taps that reach what a surge has left; and tile t as a place a goal points at. */
function caldThrough(S) { return S.bots.filter((u) => !u.dead && !u.inside && u.owner === 0 && u.type === 'warbot' && dist2(u.x, u.y, S.W / 2, S.H / 2) <= sq(CALD.crater * S.W / 2)).length; }
function caldMines(S) {
  const G = S.cald, near = (b) => { const r = BDEFS[b.type].radius, want = b.type === 'mine' ? R_ORE : R_CRYSTAL; for (let t = 0; t < G.flow.length; t++) if (G.flow[t] && S.res[t] === want && dist2(t % S.W, (t / S.W) | 0, b.x, b.y) <= r * r) return true; return false; };
  return S.mission.safe ? S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && (b.type === 'mine' || b.type === 'tap') && near(b)).length : 0;
}
function caldSpot(S, t) { return t === undefined ? null : { e: { x: t % S.W, y: (t / S.W) | 0 }, ui: '' }; }
/** The Salt Mirror: player 0's Warbots on the marked island once they have been told to spread out; and is there a road from that island over the salt to other firm ground (1, or 0)? */
function saltHere(S) { return S.players[0].stats.saltSpread ? S.bots.filter((u) => u.owner === 0 && !u.dead && !u.inside && u.type === 'warbot' && S.mission.isle.includes(tIdx(Math.floor(u.x), Math.floor(u.y)))).length : 0; }
function saltPaved(S) {
  const isle = S.mission.isle, q = isle.filter((t) => S.road[t]), seen = new Set(q);
  for (let h = 0; h < q.length; h++) { const i = q[h] % S.W, j = (q[h] / S.W) | 0; if (S.salt.firm[q[h]] === 1 && !isle.includes(q[h])) return 1; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + a, j + b)) { const t = tIdx(i + a, j + b); if (S.road[t] && !seen.has(t)) { seen.add(t); q.push(t); } } }
  return 0;
}
/** The Salt Mirror: where a goal points once `act` ('follow', 'spread', 'break') is being picked: the marked tile; or null. */
function saltMarked(S, act) { const A = UI.spaceAct, q = S.mission.saltMark; return A && A.kind === 'salt' && A.act === act && q ? { e: { x: q[0] % S.W, y: (q[0] / S.W) | 0 }, ui: '' } : null; }

/** Stormhold: where a goal points once `act` ('low', 'legs') is being picked: the marked deck; or null. */
function stormMarked(S, act) { const A = UI.spaceAct, q = S.mission.deckMark; if (!A || A.kind !== 'storm' || A.act !== act || !q) return null; const [i, j] = stiltAt(q[0]); return { e: { x: i + 1.5, y: j + 1.5 }, ui: '' }; }

/** Under the Ice: the plate nearest (x, y) with nothing but open floor under it, no dome and no building (`th`: only one this thick). */
function icePlateBy(S, x, y, th) {
  let best = 0, bd = Infinity;
  for (let k = 1; k < S.ice.st.length; k++) {
    const T = iceTiles(k), c = T.length ? iceMid(k) : null;
    if (T.length < 14 || (th && S.ice.th[k] !== th) || S.ice.st[k] || T.some((t) => S.bAt[t] || S.cave[t] || iceWallAt(t) || seaGlass(t) || !walkable(t))) continue;
    const d = dist2(c.x, c.y, x, y);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** The same feature at (x, y) and at its mirror image, so both sides stay fair in Versus. */
function mirrored(W, H, x, y, fn) { fn(x, y); fn(W - 1 - x, H - 1 - y); }

/**
 * The colony the first chapters have taught (kit's usual lists): gathering, Cement, a Fuel Station, Alloy, Chips, bots;
 * KIT7 adds a Bio Farm, KIT8 a Grove Planter too. (Without one the Harvester's groves, some 30 to 45 Fiber, are gone
 * in 5 to 8 minutes into the Smelter, and a slow player is down to the Command Base's salvage: so from Pipe Dreams on.)
 */
const KIT6 = ['harvester', 'quarry', 'kiln', 'charger', 'mine', 'tap', 'smelter', 'fab', 'foundry'];
const KIT7 = [...KIT6, 'farm'];
const KIT8 = [...KIT7, 'grower'];

/**
 * An old road nobody owns, `n` tiles in a line on level open ground just outside lander L's land, where robots can walk to
 * it (for Clear road): the nearest place there is. A line runs along a row or a column with open ground on one side.
 */
function oldRoad(S, L, n) {
  let best = null, bd = Infinity;
  const z = S.zone[tIdx(L.x, L.y + 2)], ok = (i, j) => { const t = inMap(i, j) ? tIdx(i, j) : -1; return t >= 0 && S.terrain[t] === T_GROUND && S.owner[t] < 0 && !S.bAt[t] && !S.res[t] && !S.ramp[t] && !S.road[t] && S.zone[t] === z && walkable(t); };
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) for (const [di, dj] of [[1, 0], [0, 1]]) {
    const d = (i + di * n / 2 - L.x) ** 2 + (j + dj * n / 2 - L.y) ** 2;
    if (d >= bd) continue;
    let fine = true;
    for (let k = 0; k < n && fine; k++) fine = ok(i + di * k, j + dj * k) && ok(i + di * k + dj, j + dj * k + di) && S.elev[tIdx(i + di * k, j + dj * k)] === S.elev[tIdx(i, j)];
    if (fine) { bd = d; best = [i, j, di, dj]; }
  }
  if (best) for (let k = 0; k < n; k++) setRoad(best[0] + best[2] * k, best[1] + best[3] * k, true, -1);
}

/**
 * For a mission's setup: the colony the player has built so far. Each building of `types`, finished, where the rival
 * AI would put it (aiFindSpot), joined to the roads (a Fuel Station with 4 Fuel in it); a type with no spot is
 * skipped. Then an Agribot for each Bio Farm and Grove Planter beyond the one the colony lands with, and `workers`
 * more Workers, in the Command Base (they count as the colony's start, not as bots made). Returns the buildings it put
 * down, by type.
 */
function kit(S, types, workers) {
  const P = S.players[0], L = getE(P.lander), out = {};
  for (const type of types) {
    const s = aiFindSpot(0, type, L);
    if (!s) continue;
    const b = preBuild(0, type, s.x, s.y, { road: true, reach: 3, stock: type === 'charger' ? { fuel: 4 } : null });
    if (b) out[type] = b;
    computeTerritory();
  }
  const crews = Object.keys(out).filter((t) => BDEFS[t].crew === 'agribot').length;
  for (let k = S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'agribot').length; k < crews; k++) enterBuilding(addBot(0, 'agribot', L.x, L.y), L);
  for (let k = 0; k < (workers || 0); k++) enterBuilding(addBot(0, 'worker', L.x, L.y), L);
  P.stats.startBots = P.stats.bots;
  return out;
}

/**
 * For goals: how many tiles pass test(t) and are player 0's. A tile with road or track on it counts when that way is
 * player 0's (wayOwner); one with neither (pipe, say) counts on the test alone, so a pipe test says whose it is
 * itself (S.pipe[t] === 1 is player 0's pipe).
 */
function ownTiles(test) {
  let n = 0;
  for (let t = 0, N = S.W * S.H; t < N; t++) if (test(t) && (S.road[t] || S.rail[t] ? wayOwner(t) === 0 : true)) n++;
  return n;
}

/**
 * For goals: player P's Ports a Ferry founded (they claim land) on another island, which no dry land joins to its
 * Command Base.
 */
function overseasPorts(P, S) {
  const L = getE(P.lander), ports = S.buildings.filter((b) => !b.dead && b.owner === P.id && b.built && b.type === 'port' && b.claim > 0);
  if (!ports.length || !L) return [];
  const N = S.W * S.H, land = new Uint8Array(N), q = [tIdx(L.x, L.y)];
  land[q[0]] = 1;
  while (q.length) {
    const a = q.pop(), i = a % S.W;
    for (const b of [i > 0 ? a - 1 : -1, i < S.W - 1 ? a + 1 : -1, a - S.W, a + S.W]) if (b >= 0 && b < N && !land[b] && S.terrain[b] !== T_WATER) { land[b] = 1; q.push(b); }
  }
  return ports.filter((b) => !land[tIdx(b.x, b.y)]);
}

/* --- the campaign --- */

// (Every mission is on Rich resources: the amount it was made and balanced with, before resources were lowered a notch.)
/*
 * The Atmosphere Engine's missions (Rain, Seed Vault, Under the Bloom, Landing Zone): the player's Engine, and how many
 * of their Bio Farms stand on the land it changed (Rain or more).
 */
function aeOwn(S) { return S.buildings.find((b) => !b.dead && b.owner === 0 && BDEFS[b.type].atmos) || null; }
function aeFarms(S) { return S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'farm' && S.green && S.green[tIdx(b.x, b.y)] >= 2).length; }
/** Some of Command Base L's stock for the Engine and its two Generators (and their Fuel). */
function aeKit(L, fiber) { L.stock.cement += 60; L.stock.alloy += 48; L.stock.chip += 26; L.stock.crystal += 32; L.stock.fiber = (L.stock.fiber || 0) + (fiber ?? 22); L.stock.fuel += 24; }
/** Open level ground a robot can stand on, nearest (x, y) and at least 12 tiles from Command Base L: { x, y }. */
function aeOpenNear(S, x, y, L) {
  let best = { x, y }, bd = Infinity;
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) {
    const t = tIdx(i, j), d = dist2(i, j, x, y);
    if (d >= bd || S.terrain[t] !== T_GROUND || S.res[t] || S.bAt[t] || S.road[t] || S.ramp[t] || dist2(i, j, L.x, L.y) < 144 || !walkable(t)) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => walkable(tIdx(i + a, j + b)) && !S.res[tIdx(i + a, j + b)])) continue;
    bd = d; best = { x: i, y: j };
  }
  return best;
}
const AE_BUILT = { kind: 'built', type: 'atmos', n: 1,
  hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Mega</b> (<kbd>5</kbd>) → <b>Atmosphere Engine</b> (<kbd>N</kbd>). Then <b>Lay road</b> to it.',
  ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='atmos'], #sh-layroad" };
/**
 * Overcast: rival E's Atmosphere Engine, built, at stage `st`, on its land as near its Command Base as there is room and
 * far enough from the player's Command Base L for its storm to reach L; its two Generators beside it, full of Fuel.
 */
function ocEngine(S, E, L, st) {
  const p = E.owner, far = ATMOS.r[st - 1] + STORM.r + 2;
  // (open level ground for its 4 x 4 and a tile round it, its stone and groves cleared: the Steward made room for it)
  const room = (i, j) => { for (let b = -1; b <= 4; b++) for (let a = -1; a <= 4; a++) { if (!inMap(i + a, j + b)) return false; const t = tIdx(i + a, j + b); if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.ramp[t] || S.road[t] || (S.owner[t] >= 0 && S.owner[t] !== p) || ((a >= 0 && a < 4 && b >= 0 && b < 4) && S.res[t] && S.res[t] !== R_BOULDER && S.res[t] !== R_STALK)) return false; } return true; };
  let sp = null, bd = Infinity;
  for (let j = 1; j < S.H - 5; j++) for (let i = 1; i < S.W - 5; i++) {
    const d = dist(i + 2, j + 2, E.x + 0.5, E.y + 0.5);
    if (d < 5 || d >= bd || dist(i + 2, j + 2, L.x + 0.5, L.y + 0.5) < far || !room(i, j)) continue;
    bd = d; sp = [i, j];
  }
  if (!sp) return null;
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const t = tIdx(sp[0] + a, sp[1] + b); S.res[t] = R_NONE; S.amt[t] = 0; markDirty(sp[0] + a, sp[1] + b); }
  const b = addBuilding(p, 'atmos', sp[0], sp[1], true);
  b.aeT = ATMOS.stages[st - 1] + 1; b.aeStage = st; b.aeP = ATMOS.r[st - 1];
  computeTerritory();
  for (let n = 0; n < ATMOS.gens; n++) {
    let g = null, gd = Infinity;
    for (let j = b.y - 6; j <= b.y + 9; j++) for (let i = b.x - 6; i <= b.x + 9; i++) {
      if (!inMap(i, j) || footDist(b, i + 0.5, j + 0.5) > ATMOS.reach || !canPlace(p, 'generator', i, j).ok) continue;
      const d = dist2(i, j, E.x, E.y);
      if (d < gd) { gd = d; g = [i, j]; }
    }
    if (g) { const G = addBuilding(p, 'generator', g[0], g[1], true); G.stock.fuel = BDEFS.generator.fuelCap; }
  }
  b.aeSrc = 'gen';
  return b;
}
const aeStageGoal = (n, text, hint, ui = '#btn-speed') => ({ kind: 'atmosStage', n, text, at: 'atmos', count: (P) => P.stats.atmosStage || 0, hint, ui });

const MISSIONS = [
  // Chapter 1, First Steps. One idea at a time: your first building and road, Stone and Cement, batteries, and the first Alloy.
  {
    id: 'touchdown', name: 'Touchdown', chapter: 'First Steps',
    brief: 'Your first landing. Place a Harvester by the stalk groves, join it to your roads and watch the Fiber come in. Press / for keyboard shortcuts.',
    intro: [
      'Drag to look around (with a mouse: right-drag or W A S D); pinch or scroll to zoom.',
      'A new building starts as a site: Haulers bring its materials from the Command Base, then a Worker builds it.',
      'Haulers only drive on roads, so every building needs a road to storage. Tap anything for its panel; its <b>?</b> explains it.',
      'Your goals are at the top of the screen; the glowing button is the one to press next. Space pauses, H finds your base, and Follow on a robot\'s panel (F) keeps the camera on it.',
      'The Fuel Station by your base keeps the robots charged. The Recharge mission explains it.',
    ],
    mode: 'colony', seed: 1101, size: 0, rough: 0, rich: 3, biome: 'jungle', shape: 0, limit: [0, 0, 8],
    layout(m, W) {
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 10, (t) => { if (m.res[t] === R_STALK) { m.res[t] = 0; m.amt[t] = 0; } });
      placeField(m, W, b.x - 9, b.y - 4, 2.2, R_STALK, 0.8, 7);
    },
    setup(S) { kit(S, ['charger']); },
    goals: [
      { kind: 'placed', type: 'harvester', n: 1, text: 'Place a Harvester by the groves',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'harvester').length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Harvester</b> (<kbd>H</kbd>). Tap a highlighted spot by the teal groves (left of base): <b>Build here</b>.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='harvester'], #banner-ok" },
      { kind: 'linked', type: 'harvester', n: 1, text: 'Join the Harvester to your roads',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'harvester' && b.unlinked === false).length,
        hint: 'Haulers only drive on roads. Tap the Harvester → <b>Lay road</b> (<kbd>R</kbd>): Workers pave it for you.',
        ui: '#sh-layroad', at: 'harvester' },
      { kind: 'made', good: 'fiber', n: [6, 8, 10],
        hint: 'A Hauler brings the materials, a Worker builds it, then Fiber comes in: tap the <b>Fiber</b> counter at the top.',
        ui: "#goods .res-chip[data-g='fiber']" },
      // (Camera only, so it counts from the interface, not the game: FOLLOW in js/ui.js, met for this game once followed.)
      { kind: 'follow', n: 1, text: 'Follow a Hauler with the camera',
        count: (P, S) => (typeof FOLLOW !== 'undefined' && FOLLOW.done === S ? 1 : 0),
        hint: 'Tap a Hauler on the road → <b>Follow</b> (<kbd>F</kbd>) on its panel: the camera follows it. Pan or <kbd>Esc</kbd> stops it.',
        focus: (S) => { const h = S.bots.find((u) => !u.dead && u.owner === 0 && u.type === 'hauler' && !u.inside); return h ? { e: h, ui: '#sh-follow' } : null; },
        ui: '#sh-follow' },
    ],
  },
  {
    id: 'groundwork', name: 'Groundwork', chapter: 'First Steps',
    brief: 'Draw your first road in Paths, out to the pale boulders past your border. Then quarry their Stone and make Cement from it.',
    intro: [
      'Nearly every building and every road needs Cement, which is made from Stone.',
      'The boulders are past your border. This time, draw the road first, in Paths (R), then build at its end.',
      'Planned roads are paid for as goods come in. In Paths, tap a road to remove it, or drag along a planned one to cancel it.',
      'Up to 3 Workers lay a road at once, so the rest stay free to build. <b>Road crew</b>, in Paths, changes the number.',
      'Resources where you want to build? <b>Paths → Clear ground</b> (<kbd>Shift</kbd>+<kbd>C</kbd>) has Workers clear them away. This destroys the resource, so gather it first if you can.',
      'When the boulders run out, a Quarry takes Stone from crags and cliffs or digs it from the ground. It never runs out.',
      'The 1× chip at the top (or ]) speeds time up; [ slows it. The game saves itself: Continue picks up where you left off.',
      'On a computer each good on the top bar shows its change a minute; an amber ring means the buildings that make it are full and waiting for Haulers.',
      'To keep a game aside, pause → <b>Slots</b> saves it in one of five save slots (the main menu’s <b>Saved games</b> lists them).',
    ],
    mode: 'colony', seed: 1202, size: 0, rough: 0, rich: 3, biome: 'savanna', shape: 0, limit: [0, 0, 10],
    layout(m, W) {
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 12, (t) => { if (m.res[t] === R_BOULDER) { m.res[t] = 0; m.amt[t] = 0; } });
      placeField(m, W, b.x + 11, b.y - 8, 2.2, R_BOULDER, 0.75, 11);
    },
    setup(S) { kit(S, ['harvester', 'charger']); },
    goals: [
      // (Road first: with no building out there yet, there's no Lay road to do it for you. A planned tile counts.)
      { kind: 'roadto', text: 'Draw a road to the boulders',
        count: (P, S) => {
          for (let t = 0, N = S.W * S.H; t < N; t++) {
            if (!(S.road[t] ? wayOwner(t) === 0 : planBy(t, 0))) continue;
            const i = t % S.W, j = (t / S.W) | 0;
            for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (inMap(i + di, j + dj) && S.res[tIdx(i + di, j + dj)] === R_BOULDER) return 1;
          }
          return 0;
        },
        hint: '<b>Paths</b> (<kbd>R</kbd>): zoom out to see the pale boulders up and right, drag a road out to them, tap <b>Build</b>.',
        ui: "#btn-road, #banner-seg [data-v='road'], #banner-ok" },
      { kind: 'placed', type: 'quarry', n: 1, text: 'Place a Quarry by the boulders',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'quarry').length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Quarry</b> (<kbd>Q</kbd>), by the boulders, touching your new road.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='quarry'], #banner-ok" },
      { kind: 'built', type: 'kiln', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Cement Works</b> (<kbd>C</kbd>), touching the Quarry and a road: a conveyor feeds it.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='kiln']" },
      { kind: 'made', good: 'cement', n: [8, 10, 14],
        hint: 'Each Stone makes 2 Cement; a road costs 1 Cement for 5 tiles. The <b>1×</b> chip (<kbd>]</kbd>) speeds time up.',
        ui: "#goods .res-chip[data-g='cement'], #btn-speed" },
    ],
  },
  {
    id: 'recharge', name: 'Recharge', chapter: 'First Steps',
    brief: 'Robots run on batteries. Build a Fuel Station to charge them, then dig Ore and tap Crystal.',
    intro: [
      'Robots run on batteries, and the Command Base can\'t charge them.',
      'Low robots look for a Fuel Station; drained ones work at half speed.',
      'A job goes to the Worker with the shortest walk that can get there and back to a Fuel Station on its charge: put one near the work.',
      'Fuel is a liquid: your Tanker carries it to the Fuel Station, not the Haulers.',
      'Then find Ore (orange veins) and Crystal (violet clusters). Later buildings and robots need them.',
      'The robot counter (U) shows what every robot is doing; Show workers marks them on the map.',
    ],
    mode: 'colony', seed: 1303, size: 0, rough: 1, rich: 3, biome: 'polar', shape: 0, limit: [0, 0, 12],
    setup(S) { kit(S, ['harvester', 'quarry', 'kiln']); getE(S.players[0].lander).stock.fuel += 20; },
    goals: [
      { kind: 'built', type: 'charger', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Fuel Station</b> (<kbd>F</kbd>), touching a road near the work.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='charger']" },
      { kind: 'built', type: 'mine', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Ore Mine</b> (<kbd>R</kbd>) by the orange ore veins above your base, joined to your roads.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='mine']" },
      { kind: 'built', type: 'tap', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Crystal Tap</b> (<kbd>C</kbd>) by the violet crystals above your base, with a road.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='tap']" },
      { kind: 'made', good: 'ore', n: [8, 10, 14],
        hint: 'Tap the <b>Ore</b> counter for the <b>Economy</b> panel (<kbd>Y</kbd>): on hand, made, used. Mine idle? Tap it → <b>Call a worker</b>.',
        ui: "#goods .res-chip[data-g='ore'], #sh-callw" },
    ],
  },
  {
    id: 'hotmetal', name: 'Hot Metal', chapter: 'First Steps',
    brief: 'Move a Cement Works that landed in the wrong place, then smelt your first Alloy beside an Ore Mine.',
    intro: [
      'Alloy is the metal for machines: a Smelter melts Ore with Fiber.',
      'Buildings side by side pass goods by conveyor, with no Hauler, and work a tenth faster while fed.',
      'While you place a building, green arrows show the conveyor links it would make.',
      'Most finished buildings can be moved for free: the old one keeps working until the new one stands.',
      'Tap a good up top (Y) for the <b>Economy</b> panel: its chain, who makes and uses it, and what holds it up.',
      'Statistics (I) is its History tab: what you make and how busy your buildings are. Pause (P) on a building\'s panel stops it.',
    ],
    mode: 'colony', seed: 1404, size: 0, rough: 1, rich: 3, biome: 'volcanic', shape: 0, limit: [0, 0, 12],
    // (An ore field on the base's level, so the Ore Mine and a Smelter beside it work at a fair pace.)
    layout(m, W) { const b = m.bases[0]; placeField(m, W, b.x - 5, b.y - 6, 1.7, R_ORE, 0.85, 3); },
    setup(S) {
      const k = kit(S, ['harvester', 'quarry', 'charger', 'mine', 'tap']), L = getE(S.players[0].lander), q = k.quarry;
      // The Cement Works that landed in the wrong place: across the Command Base from the Quarry.
      if (q) preBuild(0, 'kiln', 2 * L.x - q.x, 2 * L.y - q.y, { road: true, reach: 4 });
      L.stock.fuel += 20;
    },
    goals: [
      { kind: 'moved', n: 1, text: 'Move the Cement Works beside the Quarry', at: 'kiln',
        count: (P, S) => ((P.stats.moved || 0) > 0 && S.buildings.some((b) => !b.dead && b.owner === 0 && b.built && b.type === 'kiln' && touching(b).some((c) => c.type === 'quarry')) ? 1 : 0),
        hint: 'Tap the Cement Works → <b>Move</b> (<kbd>M</kbd>), then a free spot touching the Quarry (or a building there, to swap).',
        ui: '#sh-move' },
      // (Plan while paused: S.mission.planned is counted by act() in js/ui.js, a site or road placed while planning.)
      { kind: 'planned', n: 1, text: 'Place a building while paused',
        count: (P, S) => (S.mission.planned ? 1 : 0),
        hint: 'Pause menu → <b>Plan while paused</b> (<kbd>Shift</kbd>+<kbd>Space</kbd>), place the Smelter, then <b>Resume</b>.',
        ui: '#p-plan' },
      { kind: 'beside', n: 1, text: 'Build a Smelter beside the Ore Mine',
        count: (P, S) => {
          const fed = new Set();
          for (const m of S.buildings) if (!m.dead && m.owner === 0 && m.type === 'mine') for (const l of feedTargets(m)) if (l.c.type === 'smelter') fed.add(l.c.id);
          return fed.size;
        },
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Smelter</b> (<kbd>M</kbd>), touching the Ore Mine and a road.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='smelter']" },
      // (The Economy panel is display only: S.mission.ecSeen is set when it shows Whole economy or Alloy, js/economy.js.)
      { kind: 'economy', n: 1, text: 'See where Alloy comes from in the Economy panel',
        count: (P, S) => (S.mission.ecSeen ? 1 : 0),
        hint: 'Tap <b>Alloy</b> up top (<kbd>Y</kbd>): its chain shows Ore and Fiber flowing in. <b>Whole economy</b> shows it all.',
        ui: "#goods .res-chip[data-g='alloy'], #ec-tabs [data-t='flow']" },
      { kind: 'made', good: 'alloy', n: [8, 12, 16],
        hint: '2 Ore and 2 Fiber make 3 Alloy. Tap the Smelter: its panel says <b>Fed by conveyor</b>, from the Ore Mine.',
        ui: "#goods .res-chip[data-g='alloy']" },
    ],
  },

  // Chapter 2, Growing the Colony. Bots that build bots, Fuel from farms, groves that regrow, and Outposts that push the border out.
  {
    id: 'assembly', name: 'Assembly Line', chapter: 'Growing the Colony',
    brief: 'Make Chips, build a Bot Foundry and order your first new robots.',
    intro: [
      'The <b>Bot Foundry</b> builds robots from Alloy and Chips, one round of parts at a time.',
      'A <b>Chip Fab</b> makes Chips from Crystal and Alloy.',
      'The Foundry builds only what you order. Two Workers are kept free for building while sites wait (one, if your ladder puts Building sites lower).',
      'Workers go first where the colony is short: if the Fab waits for Crystal, the Crystal Tap gets a worker before the Foundry. One stuck in a building that can\'t work goes to help elsewhere.',
      'The <b>Workforce</b> panel (tap Workers up top) shows what each Worker does and what waits for one; its ladder says who gets Workers first.',
      'On a computer, <kbd>Shift</kbd>+<kbd>F</kbd> opens its <b>Order bots</b> list from anywhere.',
      'At most 6 building sites at once; a colony holds up to 150 robots.',
    ],
    mode: 'colony', seed: 2203, size: 0, rough: 2, rich: 3, biome: 'desert', limit: [0, 0, 15],
    setup(S) {
      kit(S, ['harvester', 'quarry', 'kiln', 'charger', 'mine', 'tap', 'smelter'], 3);
      getE(S.players[0].lander).stock.fuel += 20;
    },
    goals: [
      { kind: 'built', type: 'fab', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Chip Fab</b> (<kbd>F</kbd>), touching the Smelter and a road: a conveyor feeds it Alloy.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='fab']" },
      { kind: 'built', type: 'foundry', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Bot Foundry</b> (<kbd>B</kbd>). In a hurry? Tap its site → Priority: <b>High</b>.',
        wait: 'Your Bot Foundry is being built. In a hurry? Tap its site → Priority: <b>High</b>: it gets its materials and builder first.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='foundry'], #sh-prio [data-v='high']" },
      { kind: 'bots', n: [3, 4, 6],
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Workers <b>+1</b>, Haulers <b>+1</b>. The arrows set what it builds first.',
        ui: "#sh-orders .order-row[data-k='worker'] [data-d='1'], #sh-orders .order-row[data-k='hauler'] [data-d='1']" },
      { kind: 'workforce', n: 1, text: 'Put Crystal Taps on top of the Workforce ladder',
        count: (P) => (P.wf && Array.isArray(P.wf.order) && wfNormOrder(P.wf.order)[0] === 'crystal' ? 1 : 0),
        hint: 'Tap <b>Workers</b> up top (<kbd>Shift</kbd>+<kbd>K</kbd>) → ladder: <b>Crystal Taps</b> ▲ to the top, or drag it.',
        ui: "#pop .pn-w, #wf-ladder [data-k='crystal'] [data-mv='-1']" },
      // (A preset of your own is kept on the device, not in the game: S.mission.wfSaved is set by wfMineSave, js/workforce.js.)
      { kind: 'wfsave', n: 1, text: 'Save your ladder as a preset of your own',
        count: (P, S) => (S.mission.wfSaved ? 1 : 0),
        hint: 'Workforce (<kbd>Shift</kbd>+<kbd>K</kbd>) → Your presets → <b>Save</b> under Custom 1. <b>Load</b> brings it back.',
        ui: "#pop .pn-w, #wf-mine [data-slot='0'] [data-mine='save']" },
      { kind: 'stocked', n: [15, 15, 20], text: 'Have {n} Chips in store', count: () => goodTotal(0, 'chip'), at: 'fab',
        hint: 'The Fab stops at 10 Chips: its <b>stock limit</b>. Tap the Chip Fab → Stock limit <b>+</b> to raise it.',
        ui: '#sh-lim-plus' },
    ],
  },
  {
    id: 'greenfuel', name: 'Green Fuel', chapter: 'Growing the Colony',
    brief: 'The landing used up your Fuel and the Fuel Station is running out. Grow Fuel with Agribots, and plant groves that regrow.',
    intro: [
      'Fuel Stations burn <b>Fuel</b>, and this landing left you almost none.',
      'An <b>Agribot</b> runs a Bio Farm: it grows Fuel crops on dark fertile soil.',
      'A <b>Grove Planter</b>\'s Agribot plants stalk groves that regrow, so Fiber never runs out.',
      'A Bio Farm or a Grove Planter runs only with its own Agribot, and you landed with one.',
    ],
    mode: 'colony', seed: 3307, size: 1, rough: 1, rich: 3, biome: 'jungle', limit: [0, 0, 20],
    layout(m, W) { const b = m.bases[0]; placeFertile(m, W, b.x + 7, b.y - 3, 2.2); placeFertile(m, W, b.x - 8, b.y - 5, 1.8); },
    setup(S, diff) {
      const k = kit(S, KIT6, 4);
      getE(S.players[0].lander).stock.fuel = mPick([6, 3, 0], diff);
      if (k.charger) k.charger.stock.fuel = 0;
    },
    goals: [
      { kind: 'built', type: 'farm', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Bio Farm</b> (<kbd>F</kbd>), by dark fertile soil. Your Agribot runs it.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='farm']" },
      { kind: 'bots', type: 'agribot', n: 1,
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Agribots <b>+1</b>. The Grove Planter needs an Agribot of its own.',
        ui: "#sh-orders .order-row[data-k='agribot'] [data-d='1']" },
      { kind: 'built', type: 'grower', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Grove Planter</b> (<kbd>G</kbd>), beside your Harvester: its Agribot plants groves that regrow.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='grower']" },
      { kind: 'made', good: 'fuel', n: [15, 20, 30],
        hint: 'Crops ripen in 45 s. More Fuel? A second <b>Bio Farm</b>, with its own Agribot. Only <b>Tankers</b> carry Fuel.',
        ui: "#goods .res-chip[data-g='fuel'], #build-tabs [data-g='gather'], .bcard[data-t='farm']" },
    ],
  },
  {
    id: 'frontier', name: 'Frontier', chapter: 'Growing the Colony',
    brief: 'The ore by your base is used up. Dismantle the spent mine, extend your border with Outposts and mine the richer ore past it.',
    intro: [
      'Your land is the tinted ground. You can also build up to 10 tiles past your roads and buildings.',
      'An <b>Outpost</b> claims all land within 7 tiles of it; other buildings claim a little.',
      'Deposits past your border are richer. Tap one to see what it holds.',
      'A spent building says so on its panel. <b>Dismantle</b> gives back all its materials in crates.',
      'In Colony free play, claiming more of the land earns milestones. <b>M</b> shows or hides the minimap.',
      'Looking for a resource? <b>FIND</b> on the minimap (<kbd>Shift</kbd>+<kbd>X</kbd>) lights up every deposit of one kind, with how much is left.',
      'The 1–4 pips under the minimap keep <b>camera spots</b>: tap one to save this view, tap it later to go back to it (keys: <kbd>Shift</kbd>+<kbd>F1</kbd>–<kbd>F4</kbd>, then <kbd>F1</kbd>–<kbd>F4</kbd>).',
    ],
    mode: 'colony', seed: 7101, size: 0, rough: 1, rich: 3, biome: 'savanna', limit: [0, 0, 20],
    // The ore round the landing is gone (and the two last veins behind the base): only the richer veins out past the
    // border are left.
    layout(m, W) {
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 13, (t, i, j) => { if (m.res[t] === R_ORE && (dist2(i, j, b.x, b.y) <= 121 || j > b.y)) { m.res[t] = 0; m.amt[t] = 0; } });
    },
    setup(S) {
      kit(S, ['harvester', 'quarry', 'kiln', 'charger', 'farm']);
      // The spent Ore Mine, where the starter ore was (addBuilding skips canPlace's ore-in-reach rule).
      const L = getE(S.players[0].lander);
      for (let r = 0, done = false; r <= 2 && !done; r++) {
        for (let j = L.y - 5 - r; j <= L.y - 5 + r && !done; j++) for (let i = L.x - 4 - r; i <= L.x - 4 + r && !done; i++) {
          if (Math.max(Math.abs(i - (L.x - 4)), Math.abs(j - (L.y - 5))) !== r || !inMap(i, j)) continue;
          const t = tIdx(i, j);
          if (S.terrain[t] !== T_GROUND || S.res[t] || S.bAt[t] || S.road[t] || S.ramp[t] || S.fert[t]) continue;
          const mine = addBuilding(0, 'mine', i, j, true);
          for (const u of roadRouteTo(0, mine) || []) setRoad(u % S.W, (u / S.W) | 0, true, 0);
          S.mission.spent = mine.id;
          done = true;
        }
      }
      computeTerritory();
    },
    goals: [
      { kind: 'dismantled', n: 1, text: 'Dismantle the spent Ore Mine', at: 'mine',
        // (Gone by Dismantle; or moved out to fresh ore, which clears it too and must not leave the goal stuck.)
        count: (P, S) => { const m = getE(S.mission.spent); return (!m || m.dead) && (P.stats.dismantled || P.stats.moved) ? 1 : 0; },
        hint: 'Tap the idle Ore Mine (nothing left in reach) → <b>Dismantle</b>, twice. Haulers collect the crates.',
        ui: '#sh-demolish' },
      // (Display only, so it counts from the interface, not the game: RHL.found in js/reshl.js, met for this game once Ore is lit.)
      { kind: 'findres', n: 1, text: 'Find the far ore: highlight Ore on the map',
        count: (P, S) => (typeof RHL !== 'undefined' && RHL.found && RHL.found.s === S && RHL.found.k.has('ore') ? 1 : 0),
        hint: '<b>FIND</b> on the minimap → <b>Ore</b> (<kbd>Shift</kbd>+<kbd>X</kbd>). Click an edge arrow to go there; <kbd>Esc</kbd> off.',
        ui: '#mm-res, #rhl-pick [data-k=\'ore\']' },
      { kind: 'built', type: 'outpost', n: [1, 2, 3],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Outpost</b> (<kbd>O</kbd>), out past your border toward the far ore. <b>Lay road</b> to it.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='outpost']" },
      { kind: 'land', n: [20, 32, 38],
        hint: 'Put Outposts out past your border, well apart, for the most land. The <b>% land</b> chip at the top counts it.',
        ui: '#clock' },
      { kind: 'made', good: 'ore', n: [20, 30, 40],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Ore Mine</b> (<kbd>R</kbd>), by the rich veins past the old border. <b>Lay road</b>.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='mine'], #goods .res-chip[data-g='ore']" },
    ],
  },

  // The Atmosphere Engine's teaching mission (the megastructure sheet's "Rain", Nov 2026): a dry Rust plateau. The Engine
  // on two Generators calms the air, and at stage 2 it rains: the barren ground round it turns fertile for Bio Farms.
  {
    id: 'rain', name: 'Rain', chapter: 'Growing the Colony',
    brief: 'This dry plateau has no farmland. The Pathfinder left plans for an Atmosphere Engine. Build it: its rain makes the ground fertile.',
    intro: [
      'The <b>Atmosphere Engine</b> (Build, Mega, <kbd>N</kbd>) slowly changes the weather and the land around it.',
      'It needs <b>2 Generators</b> with Fuel within 4 tiles: it takes a Fuel a minute from each. A Tanker brings it.',
      'Stage 1, Calm, at once: no dust storm within 8 tiles. After 6 minutes of power, stage 2, Rain: 12 tiles.',
      'In the Rain the barren ground turns fertile: a <b>Bio Farm</b> works anywhere in it. The ground changes for every player, whoever owns the land.',
      'Without power it stops advancing, but the land it changed stays. The later stages, Green and Garden, take 10 and 12 more minutes.',
    ],
    mode: 'colony', seed: 5311, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, mega: true, limit: [0, 0, 30],
    layout(m, W) { for (let t = 0; t < m.fert.length; t++) m.fert[t] = 0; }, // (no farmland anywhere: only the Engine's)
    setup(S) {
      kit(S, KIT6, 4);
      const L = getE(S.players[0].lander);
      aeKit(L); L.stock.cement += 30; L.stock.alloy += 10; // (and for the Bio Farms)
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L);
    },
    goals: [
      AE_BUILT,
      { kind: 'atmosPower', n: 1, text: 'Power the Engine with 2 Generators', at: 'atmos',
        count: (P, S) => { const e = aeOwn(S); return e && e.built && e.aeSrc ? 1 : 0; },
        hint: '<b>Build</b> → <b>Make</b> (<kbd>2</kbd>) → <b>Generator</b> (<kbd>G</kbd>), two, within 4 tiles of the Engine.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='generator']" },
      aeStageGoal(2, 'Reach stage 2 of the Engine, Rain', 'Keep its Generators fed (a Tanker brings Fuel): 6 minutes of power. Speed up: <b>1×</b> (<kbd>]</kbd>).'),
      { kind: 'atmosFarms', n: [3, 4, 4], text: 'Plant {n} Bio Farms on the new soil', at: 'atmos', count: (P, S) => aeFarms(S),
        hint: '<b>Build</b> → <b>Gather</b> (<kbd>1</kbd>) → <b>Bio Farm</b> (<kbd>F</kbd>) on the dark wet ground around the Engine.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='farm']" },
    ],
  },

  // Chapter 3, Roads and Traffic. Keep the Haulers moving: Depots, Route to, one-way lanes, lights, bridges, tunnels, Ramps and asphalt.
  {
    id: 'rushhour', name: 'Rush Hour', chapter: 'Roads and Traffic',
    brief: 'A Depot full of Stone landed far out, and your roads are jammed. Join it to your roads, add Haulers, then fix the traffic.',
    intro: [
      'A <b>Depot</b> is extra storage: Haulers drop goods at the nearest store they can reach.',
      'In Paths, <b>Route to</b> (Z) plans the cheapest road to wherever you tap.',
      'Haulers keep their distance, slow for oncoming traffic and give way at junctions.',
      'The <b>Traffic map</b> (T) colors roads by the time traffic costs and tags the worst spots: "−N s/min".',
      'One-way lanes, traffic lights and overpasses reduce jams. Robots can\'t turn on an overpass: its two roads only cross.',
    ],
    mode: 'colony', seed: 4409, size: 1, rough: 0, rich: 3, biome: 'autumn', shape: 0, limit: [0, 0, 20],
    setup(S) {
      // (The colony so far, with Green Fuel's Bio Farm and Grove Planter: without them a slow player runs out of Fuel
      // (bots at half speed) and Fiber (the kit's Harvester has ~36 in reach) before the mission is done.)
      kit(S, [...KIT6, 'grower'], 4);
      const L = getE(S.players[0].lander), P = S.players[0];
      // A Bio Farm on the fertile flats to the south-west (kit() would put it north, on the way to the far Depot).
      preBuild(0, 'farm', L.x - 14, L.y + 3, { road: true, reach: 4 });
      computeTerritory();
      enterBuilding(addBot(0, 'agribot', L.x, L.y), L); // (its crew: the one you land with runs the Grove Planter)
      P.stats.startBots = P.stats.bots;
      L.stock.cement += 6;
      // The far Depot, with no road: as far out as a Depot may stand (11 tiles), north, east or west.
      for (let r = 11, done = false; r >= 8 && !done; r--) for (const [dx, dy] of [[0, -r], [r, 0], [-r, 0]]) {
        if (!canPlace(0, 'depot', L.x + dx, L.y + dy).ok) continue;
        const d = addBuilding(0, 'depot', L.x + dx, L.y + dy, true);
        d.stock.stone = 30;
        S.mission.depot = d.id;
        done = true;
        break;
      }
      computeTerritory();
    },
    goals: [
      { kind: 'linked', n: 1, text: 'Join the far Depot to your roads',
        count: (P, S) => { const d = getE(S.mission.depot); return d && !d.dead && d.owner === 0 && d.unlinked === false ? 1 : 0; },
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Route to</b> (<kbd>Z</kbd>), tap the Depot: the cheapest road is planned. Tap <b>Build</b>.',
        ui: '#btn-road, #banner-route, #banner-ok' },
      { kind: 'bots', type: 'hauler', n: [2, 3, 4], at: 'foundry',
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Haulers <b>+1</b>. More Haulers, busier roads.',
        ui: "#sh-orders .order-row[data-k='hauler'] [data-d='1']" },
      { kind: 'oneway', n: [8, 12, 16],
        hint: '<b>Paths</b> → <b>Arrows</b> (<kbd>O</kbd>): drag along a road to point it one way. Lay a second road back. <b>Traffic map</b> (<kbd>T</kbd>) shows jams.',
        ui: "#btn-road, #banner-seg [data-v='arrows'], #banner-traffic" },
      { kind: 'junctions', n: [2, 2, 3], text: 'Put lights on {n} junctions',
        count: (P, S) => Object.values(S.lights).filter((l) => l.owner === 0).length + Object.values(S.over).filter((o) => o.owner === 0).length,
        hint: '<b>Traffic map</b> (<kbd>T</kbd>): click a red −N s/min tag → <b>Add light</b>. Or <b>Junctions</b> (<kbd>L</kbd>).',
        ui: "#btn-road, #banner-traffic, #banner-seg [data-v='lights']" },
    ],
  },
  {
    id: 'crossings', name: 'Crossings', chapter: 'Roads and Traffic',
    brief: 'A pond, a crag and a ledge block your way to new resources. Build a bridge, a tunnel and a Ramp to get past them.',
    intro: [
      'Lighter ground is higher. Robots can\'t climb a cliff; where it is one level high, you can build a <b>Ramp</b>.',
      'Drag a road over water (or a chasm) and it is a <b>bridge</b>; into rock, a <b>tunnel</b>. Both cost more.',
      'Route to (Z) plans the cheapest way, Ramps and bridges included, but only to ground your bots can reach.',
      'Other planets: tides on Tidal flats, fords on River delta, rivers that freeze on The Hard Crossing, arches over the Rift, lava on Volcano.',
    ],
    mode: 'colony', seed: 5303, size: 1, rough: 2, rich: 3, biome: 'alien', shape: 0, limit: [0, 0, 20],
    layout(m, W) {
      const b = m.bases[0], lv = m.elev[b.y * W + b.x];
      // A pond to the north, its south shore along your border (so a drag north from any of your roads bridges it).
      for (let j = b.y - 11; j <= b.y - 8; j++) for (let i = b.x - 2; i <= b.x + 2; i++) {
        const t = j * W + i;
        m.terrain[t] = T_WATER; m.res[t] = 0; m.amt[t] = 0; m.fert[t] = 0; m.ramp[t] = 0; m.elev[t] = lv;
      }
      placeField(m, W, b.x, b.y - 15, 1.8, R_CRYSTAL, 0.8, 21);
      // A crag to the west, inside the border.
      for (let j = b.y - 4; j <= b.y + 1; j++) for (const i of [b.x - 7, b.x - 6]) {
        const t = j * W + i;
        m.terrain[t] = T_ROCK; m.res[t] = 0; m.amt[t] = 0; m.fert[t] = 0; m.ramp[t] = 0; m.elev[t] = lv;
      }
      // A ledge to the east, one level up, with no way up.
      mapTiles(m, W, b.x + 10, b.y - 4, 4, (t, i, j) => {
        m.terrain[t] = T_GROUND; m.ramp[t] = 0; m.res[t] = 0; m.amt[t] = 0; m.fert[t] = 0;
        m.elev[t] = dist2(i, j, b.x + 10, b.y - 4) <= 6.25 ? lv + 1 : lv;
      });
      placeField(m, W, b.x + 10, b.y - 4, 1.6, R_BOULDER, 0.9, 23);
    },
    setup(S) {
      // (The colony so far, with Green Fuel's Bio Farm and Grove Planter: without them a slow player runs out of Fuel
      // (bots at half speed) and Fiber (the kit's Harvester has ~36 in reach) before the mission is done.)
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), P = S.players[0];
      P.stats.startBots = P.stats.bots;
      L.stock.cement += 10; L.stock.alloy += 6;
      S.mission.ledge = { x: L.x + 10, y: L.y - 4 }; // (the layout's ledge: its top is 2.5 tiles across)
    },
    goals: [
      // (The pond is 4 rows deep, so 4 bridge tiles is the whole crossing, at every difficulty. Planned tiles count, as
      // in Groundwork: workers take a minute to build it, and meanwhile the hint mustn't ask for another.)
      { kind: 'bridges', n: 4, text: 'Bridge the pond',
        count: (P, S) => ownTiles((t) => (S.road[t] || planBy(t, 0)) && (S.terrain[t] === T_WATER || S.terrain[t] === T_CHASM)),
        hint: '<b>Paths</b> → <b>Bridges</b> (<kbd>G</kbd>): drag a road from your base north, right across the pond.',
        ui: "#btn-road, #banner-seg [data-v='bridge']" },
      { kind: 'tunnels', n: 2, text: 'Bore 2 tunnel tiles',
        count: (P, S) => ownTiles((t) => (S.road[t] || planBy(t, 0)) && S.terrain[t] === T_ROCK),
        hint: '<b>Bridges</b> (<kbd>G</kbd>) tunnels too: drag a road west straight through the dark crag in your land.',
        ui: "#btn-road, #banner-seg [data-v='bridge']" },
      // (A Ramp on or beside the ledge's top: one elsewhere on the map doesn't lead up to the Quarry spot.)
      { kind: 'ramps', n: 1, text: 'Build a Ramp up the ledge',
        count: (P, S) => {
          const L = getE(P.lander), lv = S.elev[tIdx(L.x, L.y)], c = S.mission.ledge;
          const top = (i, j) => inMap(i, j) && S.elev[tIdx(i, j)] === lv + 1 && dist2(i, j, c.x, c.y) <= 6.25;
          return ownTiles((t) => { const i = t % S.W, j = (t / S.W) | 0; return !!S.ramp[t] && (top(i, j) || top(i + 1, j) || top(i - 1, j) || top(i, j + 1) || top(i, j - 1)); });
        },
        hint: '<b>Paths</b> → <b>Ramps</b> (<kbd>V</kbd>): tap a lit spot at the foot or top of the low ledge to the east.',
        ui: "#btn-road, #banner-seg [data-v='ramp']" },
      { kind: 'highQuarry', n: 1, text: 'Build a Quarry up on the ledge',
        count: (P, S) => {
          const L = getE(P.lander), lv = S.elev[tIdx(L.x, L.y)], c = S.mission.ledge;
          return S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'quarry' && S.elev[tIdx(b.x, b.y)] > lv && dist2(b.x, b.y, c.x, c.y) <= 9).length;
        },
        hint: 'Up the Ramp: <b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Quarry</b> (<kbd>Q</kbd>) by the boulders on top, and <b>Lay road</b>.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='quarry']" },
    ],
  },
  {
    id: 'blacktop', name: 'Blacktop', chapter: 'Roads and Traffic',
    brief: 'Pump oil, make Asphalt and send out Pavers. Pavers lay roads twice as fast as Workers, and robots drive faster on asphalt.',
    intro: [
      'Road doubles a robot\'s speed; <b>asphalt</b> is faster still, most of all for trucks.',
      'An Oil Pump on a seep pumps Crude, a liquid: Tankers carry it. Building a road over a seep does not remove the oil.',
      'An Asphalt Plant makes Asphalt from Crude and Cement; a Roadworks\' two <b>Pavers</b> lay it, 4 tiles per Asphalt.',
      'Pavers lay your planned roads first, twice as fast as Workers, and leave the Workers free to build.',
      'Busy asphalt wears out: the Pavers resurface the roads they look after.',
    ],
    mode: 'colony', seed: 5501, size: 1, rough: 2, rich: 3, biome: 'desert', shape: 0, limit: [0, 0, 20],
    layout(m, W) { const b = m.bases[0]; placeField(m, W, b.x + 5, b.y - 5, 1.2, R_OIL, 0.95, 9); },
    setup(S) {
      // (The colony so far, with Green Fuel's Bio Farm and Grove Planter: without them a slow player runs out of Fuel
      // (bots at half speed) and Fiber (the kit's Harvester has ~36 in reach) before the mission is done.)
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), P = S.players[0];
      P.stats.startBots = P.stats.bots;
      L.stock.cement += 10;
    },
    goals: [
      { kind: 'built', type: 'pump', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Oil Pump</b> (<kbd>P</kbd>), right on the dark oil seep by your base, and <b>Lay road</b>.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='pump']" },
      { kind: 'built', type: 'tarworks', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Asphalt Plant</b> (<kbd>T</kbd>), touching the Oil Pump (Crude flows straight in) and a road.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='tarworks']" },
      // (No #btn-build in ui, so with nothing open the coach lights Build and the Move tab and rings the Bot Foundry: both halves.)
      { kind: 'roadworks', n: 1, text: 'Build a Roadworks and two Pavers', at: 'foundry',
        count: (P, S) => Math.min(S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'roadworks').length, Math.floor(S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'paver').length / 2)),
        hint: '<b>Build</b> → <b>Move</b> (<kbd>3</kbd>) → <b>Roadworks</b> (<kbd>O</kbd>) by a road. Then tap the Bot Foundry → <b>Pavers +1</b>, twice.',
        ui: "#build-tabs [data-g='move'], .bcard[data-t='roadworks'], #sh-orders .order-row[data-k='paver'] [data-d='1']" },
      // (Pavers lay new road too: a road planned now goes to them before the Workers, who are kept to the Road crew.)
      { kind: 'paverRoad', n: [6, 10, 14], text: 'Lay {n} tiles of new road with your Pavers',
        count: (P) => P.paverLaid || 0,
        hint: '<b>Paths</b> (<kbd>R</kbd>): drag a new road, tap <b>Build</b>. Pavers lay it fast; <b>Road crew</b> caps Workers on it.',
        ui: "#btn-road, #banner-seg [data-v='road'], #road-crew, #banner-ok" },
      { kind: 'paths', tier: 2, n: [8, 14, 20],
        hint: '<b>Paths</b> → <b>Pave</b> (<kbd>E</kbd>): drag along busy roads to mark them. Or Roadworks → <b>Every joined road</b>.',
        ui: "#btn-road, #banner-seg [data-v='pave'], #sh-pmode [data-v='all']" },
    ],
  },

  {
    id: 'arterial', name: 'Arterial', chapter: 'Roads and Traffic',
    brief: 'Build an Express road to the far survey depot, then send it Cement by Freight Truck.',
    intro: [
      'Zoom out to see both concrete strips and the survey depot. Drag north along the <b>eastern strip</b> with Express to mark both lanes.',
      'Join both ends to the service road on the east. Close the gap beside each short road stub with <b>Roads</b> to make the ramps.',
      'A stocked <b>Roadworks</b> and its Paver are ready at the south end. Haulers and Workers keep out of the lanes and use the service path along each lane\'s edge, so you no longer need the old service road.',
      'Freight Trucks reach 4½ times off-road speed on Express.',
    ],
    mode: 'colony', seed: 5521, size: 1, rough: 0, rich: 3, biome: 'desert', shape: 0, limit: [0, 0, 14],
    layout(m, W) {
      const base = m.bases[0], { x, north, south } = arterialRoute(base);
      for (let y = north - 1; y <= south + 2; y++) for (let i = base.x; i <= x + 4; i++) {
        const t = y * W + i;
        m.terrain[t] = T_GROUND; m.elev[t] = 0; m.ramp[t] = 0;
        m.res[t] = 0; m.amt[t] = 0; m.grow[t] = 0; m.fert[t] = 0;
      }
    },
    setup(S) {
      const L = getE(S.players[0].lander), { x, north, south } = arterialRoute(L);
      const road = (i, j) => { if (!S.bAt[tIdx(i, j)]) setRoad(i, j, true, 0); };
      for (let y = north; y <= south + 2; y++) road(x + 3, y);
      road(x + 2, north); road(x + 2, south);
      for (let y = north - 1; y <= south + 1; y++) { road(x, y); road(x - 1, y); }
      for (let i = L.x; i <= x + 3; i++) road(i, south + 2);
      for (let y = south + 3; y < L.y; y++) road(L.x, y);
      const depot = addBuilding(0, 'depot', x + 4, north, true);
      S.mission.arterialDepot = depot.id;
      S.mission.arterialRuns = 0;
      const works = addBuilding(0, 'roadworks', x + 4, south + 2, true);
      works.stock.asphalt = 40; works.stock.alloy = 12;
      addBot(0, 'paver', works.x, works.y);
      addBot(0, 'truck', L.x, L.y);
      L.stock.cement += 60;
      L.stock.fuel += 16;
      computeTerritory();
    },
    goals: [
      { kind: 'arterialPair', n: 16, text: 'Plan the Express pair along both prepared strips',
        count: (P, S) => arterialPairs(P, S, false),
        hint: '<b>Paths</b> → <b>Express</b> (<kbd>Shift</kbd>+<kbd>E</kbd>). Drag north along the east strip, then <b>Build</b>.',
        ui: "#banner-seg [data-v='express'], #banner-ok" },
      { kind: 'arterialRamps', n: 2, text: 'Link both ends to the service road',
        count: (P, S) => {
          const { x, north, south } = arterialRoute(getE(P.lander));
          return [north, south].filter((y) => {
            const t = tIdx(x + 1, y);
            return S.road[t] && S.pave[t] !== 3 && wayOwner(t) === 0 && S.road[t + 1] && S.road[t - 1];
          }).length;
        },
        hint: '<b>Paths</b> → <b>Roads</b> (<kbd>R</kbd>). Fill the gaps by the two side stubs, then <b>Build</b>.',
        ui: "#banner-seg [data-v='road'], #banner-ok" },
      { kind: 'arterialSurface', n: 16, text: 'Surface the full Express pair', at: 'roadworks',
        count: (P, S) => arterialPairs(P, S, true),
        hint: 'Tap the stocked Roadworks → <b>Marked roads</b>. Its Paver lays the Express surface.',
        ui: "#sh-pmode [data-v='marked']" },
      { kind: 'arterialRuns', n: [2, 3, 4], text: 'Complete {n} Express Freight Truck deliveries to the Depot', at: 'depot',
        count: (P, S) => S.mission.arterialRuns || 0,
        hint: 'Tap the far Depot → <b>Supply orders</b>. Press Cement <b>+5</b> until the order reaches 35.',
        ui: "#sh-keep .keep-cell[data-g='cement'] [data-d='5']" },
    ],
  },

  // Chapter 4, Industry and Trade. Pipelines and power, research, far Depots and trucks, railways, Road Trains, trade and planet events.
  {
    id: 'pipeline', name: 'Pipe Dreams', chapter: 'Industry and Trade',
    brief: 'Refine Crude into Fuel, pipe it where it is needed, speed your factories up with a Generator and store Fuel in a Fuel Tank.',
    intro: [
      'A <b>Refinery</b> turns Crude into Fuel, one for one. A full one explodes if it is destroyed.',
      '<b>Pipes</b> carry Crude and Fuel with no Tanker at all, for 0.3 Cement a tile. Storage on one pipe shares its Fuel.',
      'A <b>Generator</b> burns Fuel so factories within 4 tiles work a third faster. <b>Turn off</b> (P) saves Fuel.',
      'A <b>Fuel Tank</b> holds 120 Crude and Fuel. Touching a Refinery, it feeds it Crude and takes in its Fuel.',
      'A Refinery stops once you have 30 Fuel, its stock limit: raise it with + on its panel.',
    ],
    mode: 'colony', seed: 6101, size: 1, rough: 1, rich: 3, biome: 'swamp', shape: 0, limit: [0, 0, 20],
    layout(m, W) { const b = m.bases[0]; placeField(m, W, b.x - 7, b.y - 7, 1.4, R_OIL, 0.95, 31); },
    setup(S) {
      kit(S, [...KIT6, 'grower'], 4); // (Green Fuel's Grove Planter: its groves keep the Smelter in Fiber)
      const L = getE(S.players[0].lander);
      preBuild(0, 'pump', L.x - 7, L.y - 7, { road: true, reach: 3 });
      L.stock.cement += 10;
    },
    goals: [
      { kind: 'built', type: 'refinery', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Refinery</b> (<kbd>R</kbd>), by your base but not right beside it.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='refinery']" },
      { kind: 'crudePipe', n: 1, text: 'Pipe Crude to the Refinery', at: 'pump',
        count: (P, S) => {
          // Oil Pumps on the same pipeline as a finished Refinery.
          const net = pipeNet(), refs = new Set();
          for (const r of S.buildings) if (!r.dead && r.owner === 0 && r.built && r.type === 'refinery') for (const c of buildingPipes(r, net)) refs.add(c);
          return S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'pump' && buildingPipes(b, net).some((c) => refs.has(c))).length;
        },
        hint: 'Tap the Oil Pump → <b>Lay a pipeline</b>, or lay your own: <b>Paths</b> → <b>Pipes</b> (<kbd>K</kbd>).',
        ui: '#sh-pipe' },
      { kind: 'fuelPipe', n: 1, text: 'Pipe Fuel to a Generator', at: 'generator',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'generator' && b.fuelByPipe).length,
        hint: '<b>Build</b> → <b>Make</b> → <b>Generator</b> (<kbd>G</kbd>) among your factories, then tap it → <b>Pipe Fuel to it</b>.',
        // (No #btn-build here: it is always on screen, so it would always be what lights up and the Generator would
        // never get its ring. The coach lights Build by itself while the Make tab and card aren't showing.)
        ui: "#build-tabs [data-g='make'], .bcard[data-t='generator'], #sh-pipefuel" },
      // An oil bloc: a Fuel Tank touching the Refinery (a feed link each way), with Fuel in it.
      { kind: 'oilBloc', n: [10, 15, 20], text: 'Store Fuel in a Fuel Tank', at: 'refinery',
        count: (P, S) => Math.max(0, ...S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'fueltank' && feedTargets(b).some((l) => l.c.type === 'refinery')).map((b) => b.stock.fuel || 0)),
        hint: '<b>Build</b> → <b>Gather</b> → <b>Fuel Tank</b> (<kbd>T</kbd>) touching the Refinery. Refinery stopped? Stock limit <b>+</b>.',
        ui: "#build-tabs [data-g='gather'], .bcard[data-t='fueltank'], #sh-lim-plus" },
    ],
  },
  {
    id: 'research', name: 'Breakthrough', chapter: 'Industry and Trade',
    brief: 'Build a Research Lab and research upgrades that help the whole colony.',
    intro: [
      'A <b>Research Lab</b> works on one upgrade at a time for the whole colony (Colony games only).',
      'An upgrade\'s cost leaves storage when it starts; Cancel gives it all back.',
      'Upgrades: bigger loads, longer-lasting batteries, faster paving, sharper turrets, faster motors and more.',
    ],
    mode: 'colony', seed: 1515, size: 0, rough: 1, rich: 3, biome: 'alien', shape: 0, lab: true, limit: [0, 0, 20],
    setup(S) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander);
      L.stock.crystal += 10;
      L.stock.chip += 4;
    },
    goals: [
      { kind: 'built', type: 'lab', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Research Lab</b> (<kbd>L</kbd>). A Worker inside does the research.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='lab']" },
      { kind: 'research', tech: 'cargo', n: 1, text: 'Research Cargo Racks', at: 'lab',
        count: (P) => (P.tech && P.tech.cargo ? 1 : 0),
        hint: 'Tap the Lab → <b>Research</b> beside Cargo Racks: Haulers carry 3, trucks and trains more.',
        ui: "#sh-research button[data-k^='cargo']" },
      { kind: 'research', tech: 'cells', n: 1, text: 'Research Long-life Cells', at: 'lab',
        count: (P) => (P.tech && P.tech.cells ? 1 : 0),
        hint: 'Then <b>Research</b> Long-life Cells: batteries last longer. Short of Chips? Keep the Chip Fab busy.',
        // (Only the Lab's button: the Chips counter is always on screen, so with it here the coach lit that and never
        // rang the Lab.)
        ui: "#sh-research button[data-k^='cells']" },
      { kind: 'upgrades', n: [3, 3, 4], text: 'Finish {n} upgrades', at: 'lab',
        count: (P) => Object.keys(P.tech || {}).length,
        hint: 'Pick any you like at the Lab → <b>Research</b>. Two Labs (<kbd>L</kbd>) research twice as fast.',
        // (The Lab's Research buttons only: with Build in the list the coach always lit Build and never rang the Lab.)
        ui: '#sh-research .tech-foot button' },
    ],
  },
  {
    id: 'longhaul', name: 'Long Haul', chapter: 'Industry and Trade',
    brief: 'Rich ore lies far up a long valley. Set up a forward Depot, keep it stocked and send Freight Trucks.',
    intro: [
      'A long, narrow planet: the rich ore is a long drive up the valley.',
      'Haulers take runs under 12 tiles; <b>Freight Trucks</b> carry 8 goods on the long ones.',
      'Trucks burn Fuel and fill up at any store. A far store sends its spare goods back to your base.',
      '<b>Supply orders</b> keep a Depot stocked from your base, for building far out.',
      '<b>High</b> priority gets a building its goods first, and brings a far factory Haulers as well as trucks; <b>Hold at most</b> caps a good in one store.',
      '<b>Keep N Workers here</b> bases Workers at a far Depot: they build and work around it, not from your base.',
    ],
    mode: 'colony', seed: 9401, size: 1, rough: 1, rich: 3, biome: 'autumn', shape: 1, limit: [0, 0, 30],
    layout(m, W) {
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 18, (t) => { if (m.res[t] === R_ORE) { m.res[t] = 0; m.amt[t] = 0; } });
      placeField(m, W, b.x, b.y - 22, 2.4, R_ORE, 0.75, 41);
    },
    setup(S) {
      kit(S, KIT8.filter((t) => t !== 'mine'), 4); // (no Ore near home: the Mine goes up the valley)
      const L = getE(S.players[0].lander);
      L.stock.cement += 10;
      L.stock.fuel += 10;
    },
    goals: [
      { kind: 'farDepot', n: 1, text: 'Build a Depot 12+ tiles out',
        count: (P, S) => { const L = getE(P.lander); return S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'depot' && Math.abs(b.x - L.x) + Math.abs(b.y - L.y) >= TRUCK_MIN_DIST).length; },
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Route to</b> (<kbd>Z</kbd>) up the valley, then <b>Build</b> → <b>Move</b> (<kbd>3</kbd>) → <b>Depot</b> (<kbd>E</kbd>) by the ore.',
        ui: "#btn-road, #banner-route, #btn-build, #build-tabs [data-g='move'], .bcard[data-t='depot']" },
      { kind: 'supplyOrder', n: 1, text: 'Set a supply order at a Depot', at: 'depot',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.keep && BDEFS[b.type].store && !BDEFS[b.type].terminal && Object.values(b.keep).some((v) => v > 0)).length,
        hint: 'Tap the Depot → Supply orders: <b>+5</b> on Cement. Trucks keep it stocked from your base.',
        ui: "#sh-keep .keep-cell[data-g='cement'] [data-d='5']" },
      // (The logistics batch of Nov 28 2026: priority is delivery order, and a store's cap.)
      { kind: 'depotHigh', n: 1, text: 'Put the Depot on High priority', at: 'depot',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'depot' && b.prio === 'high').length,
        hint: 'Tap the Depot → Priority: <b>High</b>. Its goods come first, by Hauler, truck, train or plane.',
        ui: "#sh-prio [data-v='high']" },
      { kind: 'stockCap', n: 1, text: 'Cap a good at a Depot', at: 'depot',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.cap && Object.keys(b.cap).length).length,
        hint: 'Tap the Depot → <b>Hold at most</b>: <b>−</b> on Stone. Past the cap, goods go on to other storage.',
        ui: "#sh-cap .keep-cell[data-g='stone'] [data-d='-1']" },
      // (Dec 1 2026: Workers based at a far Depot, crewDepots. Counted once they're based, on their way out too.)
      { kind: 'depotCrew', n: 2, text: 'Base {n} Workers at the far Depot', at: 'depot',
        count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && u.base && baseOf(u)).length,
        hint: 'Tap the Depot → <b>Workers based here</b>: <b>+</b> twice. They stay there and build up the valley.',
        ui: '#sh-wk-plus' },
      // (Dec 18 2026: the Command Base keeps a home crew the same way: crewHome, haulHome.)
      { kind: 'homeCrew', n: 1, text: 'Keep a home crew at the Command Base', at: 'lander',
        count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && u.base === P.lander && baseOf(u)).length,
        hint: 'Tap the Command Base → <b>Workers based here</b>: <b>+</b>. This many Workers stay near your base.',
        ui: '#sh-wk-plus' },
      { kind: 'bots', type: 'truck', n: [2, 2, 3], at: 'foundry',
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Freight Trucks <b>+1</b>. They take the runs of 12+ tiles.',
        ui: "#sh-orders .order-row[data-k='truck'] [data-d='1']" },
      { kind: 'made', good: 'ore', n: [30, 40, 60], at: 'depot',
        hint: '<b>Build</b> → <b>Gather</b> → <b>Ore Mines</b> (<kbd>R</kbd>) by the Depot. Its <b>Storage</b> (Fill first, Empty out) picks where goods go.',
        // (Not the Ore counter: always on screen, it was all that ever lit up. Now: Build → Gather → Ore Mine, and a ring
        // on the Depot for its Storage setting.)
        ui: "#build-tabs [data-g='gather'], .bcard[data-t='mine'], #sh-smode" },
    ],
  },
  {
    id: 'railway', name: 'Iron Road', chapter: 'Industry and Trade',
    brief: 'Lay track north to a far Crystal field, run a Freight Train between two stations, give both a container yard, couple on a Troop Car and a Tank Car, lay track with a Track Layer and deploy a station at its end, hose a far Oil Pump\'s Crude into a station, base a Worker and a Hauler at the far one, refit a train as a Streamliner, run them all from the Trains panel and send an armored train on an assault run.',
    intro: [
      '<b>Freight Trains</b> carry 56 goods a trip on their own track: no traffic jams.',
      'Put a <b>Rail Station</b> at each end and lay track between them. Track on two sides of a station runs on through it.',
      'Buildings touching a station load and unload by conveyor; a far station stocks itself.',
      'Track bridges water, tunnels rock and Ramps low cliffs. In war, a train can be armored.',
      '<b>One train to a section:</b> lay a <b>passing loop</b> beside the line so trains can pass. Where a road crosses, a <b>level crossing</b> stops traffic for trains.',
      'Loading takes a moment. A <b>container yard</b> on a station packs loads in boxes of 8 and cranes them on and off, so trains leave the station sooner.',
      'A train can take a <b>Troop Car</b> (24 seats: Workers and warbots going far ride it, warbots you call home or right-click far off too) and a <b>Tank Car</b> (Crude or Fuel), each in place of a goods wagon. With one, a station hoses in the Crude of an Oil Pump up to 2 tiles off.',
      'Put the home station close by your Command Base and each far station touching what it serves: trucks and Tankers leave a far station\'s goods for the train.',
      'A <b>Streamliner</b> runs twice as fast on half the wagons: with a Troop Car, the quick way to move warbots. Any upgrade can be removed again, half its cost back.',
      'The <b>Trains</b> panel (<kbd>Shift</kbd>+<kbd>U</kbd>) lists every train, where it is and its upgrades, and refits several at once.',
      'An <b>armored</b> train with a Troop Car makes <b>assault runs</b>: the warbots you select board, it drives straight to a drop on the track, past guns, and lets them out there.',
    ],
    mode: 'colony', seed: 9601, size: 2, rough: 1, rich: 3, biome: 'lunar', shape: 0, limit: [0, 0, 30],
    layout(m, W) {
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 23, (t) => { if (m.res[t] === R_CRYSTAL) { m.res[t] = 0; m.amt[t] = 0; } });
      placeField(m, W, b.x - 3, b.y - 24, 2.4, R_CRYSTAL, 0.8, 51);
      placeField(m, W, b.x + 2, b.y - 25, 0.9, R_OIL, 0.95, 52); // (a seep by the Crystal: its pump's Crude goes home by hose and Tank Car)
    },
    setup(S) {
      // (No Crystal near home: it comes by train. A Grove Planter keeps the Fiber coming: the groves here are few.)
      kit(S, KIT7.filter((t) => t !== 'tap').concat('grower'), 4);
      const L = getE(S.players[0].lander), P = S.players[0];
      // (Four warbots, and the goods for armor, for the assault run: ASSAULT.)
      for (let k = 0; k < 4; k++) { const u = addBot(0, 'warbot', L.x + 0.5 + (k % 2 ? 2 : -2), L.y + 2.5 + (k >> 1)); if (u) u.bat = 100; }
      L.stock.alloy += 12; L.stock.chip = (L.stock.chip || 0) + 7; L.stock.crystal = (L.stock.crystal || 0) + 3; // (and a Troop Car again, if it came off)
      P.stats.startBots = P.stats.bots;
      L.stock.cement += 34; // (8 Cement and 6 Alloy of it for two container yards; 11 Alloy, 4 Chips and 4 Cement for the two train cars; 2 Cement and 2 Alloy for an Oil Pump; 6 Alloy and 6 Chips for a Streamliner)
      L.stock.alloy += 35;
      L.stock.chip = (L.stock.chip || 0) + 10;
    },
    goals: [
      { kind: 'built', type: 'station', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Rail Station</b> (<kbd>N</kbd>), on the north side of your base: the Crystal lies north.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='station']" },
      { kind: 'rail', n: [16, 18, 20], text: 'Lay {n} tiles of track',
        count: (P, S) => ownTiles((t) => S.rail[t]),
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Rail</b> (<kbd>N</kbd>) → <b>Route to</b> (<kbd>Z</kbd>): tap by the far Crystal, then <b>Build</b>.',
        ui: "#btn-road, #banner-seg [data-v='rail'], #banner-route, #banner-ok" },
      { kind: 'line', n: 1, text: 'Run a train between 2 stations', at: 'station',
        count: (P, S) => {
          // A Freight Train built, and two finished Rail Stations on the same track at least a truck run (12 tiles across
          // and down) apart: two stations side by side at home with a scrap of track between them don't make a line.
          const sts = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'station');
          const far = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) >= TRUCK_MIN_DIST;
          return (P.madeBots && P.madeBots.freight) && sts.some((a) => sts.some((b) => far(a, b) && railLinked(a, b))) ? 1 : 0;
        },
        hint: 'A far <b>Rail Station</b> too (its site: <b>Lay road</b>); join them: <b>Lay track to…</b> (<kbd>T</kbd>). Rail yard: Freight Trains <b>+1</b>.',
        // (No #btn-build: always on screen, it would always be what lit up and no station would get its ring. The coach
        // lights Build by itself, and rings the first station, the home one, whose Rail yard builds the train.)
        ui: "#build-tabs [data-g='move'], .bcard[data-t='station'], #sh-layroad, #sh-trackto, #sh-yard .order-row[data-k='freight'] [data-d='1']" },
      // (Containers, phase 1, Dec 3 2026: a yard at each end of the line, then boxes craned there. CONTAINER.)
      { kind: 'yards', n: 2, text: 'Add a container yard to {n} Rail Stations', at: 'station',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'station' && b.cy).length,
        hint: 'Tap a Rail Station → <b>Add container yard</b> (<kbd>Y</kbd>): 4 Cement, 3 Alloy. Do both ends of the line.',
        ui: '#sh-cyard' },
      { kind: 'boxes', n: [14, 21, 28], text: 'Crane {n} boxes at your yards', at: 'station',
        count: (P, S) => S.buildings.reduce((n, b) => n + (!b.dead && b.owner === 0 && b.cy ? b.cyN || 0 : 0), 0),
        hint: 'Trains run the line: each load leaves a yard in boxes of 8. Tap a train for its <b>Boxes aboard</b>.',
        ui: '#sh-cy-status' },
      // (Train cars, Dec 4 2026: a Troop Car and a Tank Car, coupled on at a station. TRAIN_CARS.)
      { kind: 'cars', n: 2, text: 'Couple a Troop Car and a Tank Car to your trains', at: 'station',
        count: (P, S) => ['troop', 'tank'].filter((k) => S.bots.some((u) => !u.dead && u.owner === 0 && BOTS[u.type].rail && u.cars && u.cars[k])).length,
        hint: 'Tap a train → <b>Fit a Troop Car</b> (<kbd>P</kbd>), <b>Fit a Tank Car</b> (<kbd>K</kbd>). Short of goods? Paid as they come in.',
        ui: '#sh-ttroop, #sh-ttank' },
      // (The hose, Dec 6 2026: on a line a Tank Car serves, a station takes the Crude of a pump up to 2 tiles off. STATION_PIPE.)
      { kind: 'hose', n: 1, text: 'Hose an Oil Pump\'s Crude into a Rail Station', at: 'station',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && b.built && b.type === 'pump' && pipeStation(b)) ? 1 : 0),
        hint: '<b>Build</b> → <b>Gather</b> (<kbd>1</kbd>) → <b>Oil Pump</b> (<kbd>P</kbd>) on the seep by the Crystal, 2 tiles or less from the far station.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='pump']" },
      // (Dec 7 2026, the owner's ask: a Rail Station keeps one Worker based there, as a Depot does: crewDepots, crewMost.)
      { kind: 'depotCrew', n: 1, text: 'Base a Worker at the far Rail Station', at: 'station',
        count: (P, S) => (S.bots.some((u) => !u.dead && u.owner === 0 && u.base && baseOf(u) && baseOf(u).type === 'station') ? 1 : 0),
        hint: 'Tap the far Rail Station → <b>Workers based here</b>: <b>+</b>. It stays there and does the building work around it.',
        ui: '#sh-wk-plus' },
      // (Dec 9 2026, the owner's ask: Haulers based at a Rail Station or Depot carry round it: crewDepots, HAUL_BASE.)
      { kind: 'depotCrew', n: 1, text: 'Base a Hauler at the far Rail Station', at: 'station',
        count: (P, S) => (S.bots.some((u) => !u.dead && u.owner === 0 && u.type === 'hauler' && u.base && baseOf(u) && baseOf(u).type === 'station') ? 1 : 0),
        hint: 'Tap the far Rail Station → <b>Haulers based here</b>: <b>+</b>. It stays there and carries the goods within 12 tiles.',
        ui: '#sh-hl-plus' },
      // (Dec 9 2026, the owner's ask: Freight Trucks based at a station too, riding out by Troop Car: HAUL_BASE.vans.)
      { kind: 'depotCrew', n: 1, text: 'Base a Freight Truck at the far Rail Station', at: 'station',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && b.type === 'station' && b.keepTk > 0) ? 1 : 0),
        hint: 'Tap the far Rail Station → <b>Freight Trucks based here</b>: <b>+</b>. It takes the long runs within 20 tiles.',
        ui: '#sh-tk-plus' },
      // (Dec 9 2026, the owner's design: the Track Layer lays the track planned on from its line from what it carries. TRAIN_CARS.layer.)
      { kind: 'cars', n: 4, text: 'Lay {n} tiles of track with a Track Layer', at: 'station',
        count: (P) => P.stats.laid || 0,
        hint: 'Tap a train → <b>Fit a Track Layer</b> (<kbd>J</kbd>). Plan track on from the line\'s end (<b>Paths</b> → <b>Rail</b>), then <b>Lay track</b> (<kbd>G</kbd>).',
        ui: "#sh-tlayer, #sh-tlay, #btn-road, #banner-seg [data-v='rail']" },
      { kind: 'cars', n: 1, text: 'Deploy a Rail Station with a Track Layer', at: 'station',
        count: (P) => P.stats.deployed || 0,
        hint: 'Tap the Track Layer train → <b>Deploy station</b> (<kbd>H</kbd>), then click the end of the track it laid.',
        ui: '#sh-tdeploy' },
      // (The Streamliner, Dec 5 2026: twice as fast, two wagons, one car at most; a car or refit can be removed again. TRAIN_STREAM.)
      { kind: 'cars', n: 1, text: 'Refit a train as a Streamliner', at: 'station',
        count: (P, S) => (S.bots.some((u) => !u.dead && u.owner === 0 && BOTS[u.type].rail && u.stream) ? 1 : 0),
        hint: 'Tap a train → <b>Refit as Streamliner</b> (<kbd>L</kbd>). It keeps one car: with two, <b>Remove the Tank Car</b> first.',
        ui: '#sh-tstream, #sh-toff-tank' },
      // (The Long Train, Dec 9 2026: twice the wagons and everything they carry, dear; not with the Streamliner. TRAIN_LONG.)
      { kind: 'cars', n: 1, text: 'Order a Long Train refit', at: 'station',
        count: (P, S) => (S.bots.some((u) => !u.dead && u.owner === 0 && BOTS[u.type].rail && (u.long || u.longOrder)) ? 1 : 0),
        hint: 'Tap a train that isn\'t a Streamliner → <b>Refit as Long Train</b> (<kbd>N</kbd>): twice the wagons and cars.',
        ui: '#sh-tlong' },
      // (The Trains panel, Dec 6 2026: every train in one list, one order for several at once. ORDERS.trains, P.stats.trainsAll.)
      { kind: 'cars', n: 1, text: 'Give your trains an order from the Trains panel', at: 'station',
        count: (P) => (P.stats.trainsAll ? 1 : 0),
        hint: '<kbd>⇧U</kbd> opens <b>Trains</b>: <b>Select all</b> (<kbd>V</kbd>), then an order, say <b>Remove</b> → <b>Troop Car</b>.',
        ui: '#tr-all, #tr-b-strip-troop' },
      // (The assault run, Dec 7 2026: an armored train with a Troop Car takes the selected warbots to a drop on the track. ASSAULT.)
      { kind: 'cars', n: 1, text: 'Send an armored train on an assault run', at: 'station',
        count: (P) => (P.stats.assaults ? 1 : 0),
        hint: 'A train needs armor (<kbd>R</kbd>) and a Troop Car (<kbd>P</kbd>). Select warbots, tap it → <b>Assault run</b> (<kbd>Q</kbd>), click track.',
        ui: '#sh-tarmor, #sh-tassault' },
      { kind: 'rail', n: [5, 6, 7], text: 'Lay a passing loop of {n} tiles', at: 'station',
        // (Track beside track runs as a second line, joined at its ends: railBeside. One train to a section, so a loop
        // is where trains going opposite ways pass.)
        count: (P, S) => ownTiles((t) => S.rail[t] && [1, -1, S.W, -S.W].some((d) => { const u = t + d; return u >= 0 && u < S.W * S.H && Math.abs((u % S.W) - (t % S.W)) <= 1 && S.rail[u] && railBeside(t, u); })) / 2,
        hint: '<b>Paths</b> → <b>Rail</b> (<kbd>N</kbd>): drag track beside your line, <b>Build</b>. Trains pass there. <b>Signals</b> (<kbd>⇧N</kbd>) shows sections.',
        ui: "#btn-road, #banner-seg [data-v='rail'], #banner-seg [data-v='signal'], #banner-ok" },
      // (Dec 7 2026, the owner's ask: track runs through a Rail Station with track on two sides of it, railThru.)
      { kind: 'rail', n: 1, text: 'Run your track through a Rail Station', at: 'station',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && b.built && b.type === 'station' && railThru(tIdx(b.x, b.y))) ? 1 : 0),
        hint: '<b>Paths</b> → <b>Rail</b> (<kbd>N</kbd>): drag track on across a station, <b>Build</b>. Trains run through it.',
        ui: "#btn-road, #banner-seg [data-v='rail'], #banner-ok" },
      { kind: 'rail', n: 1, text: 'Make a level crossing', at: 'station',
        count: (P, S) => ownTiles((t) => S.rail[t] && S.road[t]),
        hint: '<b>Paths</b> → <b>Roads</b> (<kbd>R</kbd>): drag a road across your track, <b>Build</b>. Robots stop there while a train passes.',
        ui: "#btn-road, #banner-seg [data-v='road'], #banner-ok" },
      { kind: 'made', good: 'crystal', n: [30, 40, 60],
        hint: 'A <b>Crystal Tap</b> (<kbd>C</kbd>) touching the far station loads the train by conveyor. More Taps, faster.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='tap']" },
    ],
  },
  {
    id: 'maglev', name: 'Phase 2', chapter: 'Industry and Trade',
    brief: 'The Crystal is far to the north, across the river. Build a Maglev line between two Terminals with power at both ends, then add a second line to make a hub.',
    intro: [
      'A <b>Maglev Terminal</b> is storage with a dock on its roof. A line runs straight between two, on pylons, over anything.',
      'Plan it in <b>Paths → Maglev</b>: tap a finished Terminal, then the far end. A Worker builds it out from the near end.',
      '<b>Maglev Pods</b> (ordered at a Terminal) carry 16 goods a trip at three times a Freight Train\'s speed, both ways.',
      'Each Terminal needs a <b>Generator</b> with Fuel within 4 tiles (or a Thermal Plant within 3), or the pods move at walking pace. A destroyed pylon cuts the line.',
      'The far Terminal stocks what the buildings around it need, and sends their spare goods back to your base.',
      'A Terminal joins up to three lines: a <b>hub</b>. Pods carry goods on through it without stopping.',
      'A line can bend at a pylon: tap a spot on the way, then <b>Bend here</b>. Pods slow down at sharp bends. <b>Edit bends</b> on a Terminal\'s panel moves them later (with a mouse, drag a bend\'s diamond).',
    ],
    mode: 'colony', seed: 7302, size: 2, rough: 1, rich: 3, biome: 'savanna', shape: 0, limit: [0, 0, 30],
    layout(m, W) {
      // (As Iron Road: no Crystal near home; a field of it 22 tiles north, with a river between.)
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 23, (t) => { if (m.res[t] === R_CRYSTAL) { m.res[t] = 0; m.amt[t] = 0; } });
      mapTiles(m, W, b.x, b.y, 40, (t, i, j) => { if (Math.abs(j - (b.y - 12)) <= 1 && Math.abs(i - b.x) <= 14 && m.terrain[t] === T_GROUND && !m.ramp[t]) { m.terrain[t] = T_WATER; m.res[t] = 0; m.amt[t] = 0; m.fert[t] = 0; m.elev[t] = 0; } });
      placeField(m, W, b.x + 2, b.y - 21, 2.6, R_CRYSTAL, 0.8, 53);
    },
    setup(S) {
      kit(S, KIT8.filter((t) => t !== 'tap'), 4);
      const L = getE(S.players[0].lander), P = S.players[0];
      P.stats.startBots = P.stats.bots;
      // (No Crystal near home, so no Chips of its own until the line runs: enough for the Terminals, the line and its pods.)
      L.stock.cement += 66; L.stock.alloy += 54; L.stock.chip += 38; L.stock.fuel += 16; // (and a second line on from a hub)
      for (let k = 0; k < 2; k++) enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the Generators' Fuel: the far one's comes by pod)
      P.stats.startBots = P.stats.bots;
    },
    goals: [
      { kind: 'built', type: 'magterm', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Maglev Terminal</b> (<kbd>G</kbd>), on the north side of your base, by a road.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='magterm']" },
      { kind: 'magLine', n: 1, text: 'Run a Maglev line across the river', at: 'magterm',
        count: () => magLines(0).length,
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Maglev</b> (<kbd>⇧M</kbd>): tap the Terminal, then a clear spot by the Crystal across the river; <b>Build</b>.',
        ui: "#btn-road, #banner-seg [data-v='maglev'], #banner-ok, #sh-magline" },
      { kind: 'magRun', n: 1, text: 'Run a pod on the line, with power at both ends', at: 'magterm',
        count: () => (magLines(0).some(([a, b]) => linePods(a).length > 0 && magPowered(a) && magPowered(b)) ? 1 : 0),
        hint: 'Tap a <b>Terminal</b> → <b>Pod bay</b>: Maglev Pods <b>+1</b>; a <b>Generator</b> (<kbd>B</kbd> <kbd>2</kbd> <kbd>G</kbd>) within 4 tiles of each end.',
        ui: "#sh-yard .order-row[data-k='magpod'] [data-d='1'], #btn-build, #build-tabs [data-g='make'], .bcard[data-t='generator']" },
      { kind: 'magFreight', n: [16, 24, 32], text: 'Move {n} goods by pod', at: 'magterm',
        count: (P, S) => S.buildings.reduce((n, b) => n + (!b.dead && b.owner === 0 && b.type === 'magterm' ? b.magGot || 0 : 0), 0),
        hint: 'A <b>Crystal Tap</b> (<kbd>C</kbd>) touching the far Terminal: pods bring its building materials and carry its Crystal back.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='tap']" },
      { kind: 'magHub', n: 1, text: 'Make a hub: add a second line to a Terminal', at: 'magterm',
        count: () => (S.buildings.some((b) => !b.dead && b.owner === 0 && b.type === 'magterm' && magPartners(b).length >= 2) ? 1 : 0),
        hint: 'Tap the far Terminal → <b>Add a line from here (hub)</b>, or <b>Paths</b> (<kbd>R</kbd>) → <b>Maglev</b> (<kbd>⇧M</kbd>).',
        ui: "#sh-magline, #btn-road, #banner-seg [data-v='maglev'], #banner-ok" },
    ],
  },
  {
    id: 'driver', name: 'The Schedule', chapter: 'Industry and Trade',
    brief: 'A survey camp stands far to the north, at the end of a long road. Build a Mass Driver at your base and another at the camp, pair them, and use them to supply the camp.',
    intro: [
      'Two <b>Mass Drivers</b> 12 to 50 tiles apart, aimed at each other, are one line: canisters of goods fly both ways, over any terrain.',
      'On a Driver\'s panel, <b>Aim</b>, then tap the other Driver: the two are paired. A Driver is in one line at most. Supply is automatic: the far end stocks what the buildings around it need and sends its spare goods back.',
      'Each Driver fires only with a <b>Generator</b> (with Fuel) within 4 tiles, and every shot draws half a Fuel from it (a Thermal Plant within 3 needs none). A canister of 16 goods flies every 10 seconds from each end over land (every 8 across water or a chasm).',
      'A <b>Catcher</b> is the cheaper end: it only catches. Aim a Driver at it for supply one way; it needs no power, and nothing comes back. A <b>Goods list</b> sends just what you pick. Enemy Flak can burst a canister.',
      'With no buildings out there yet, a Driver can launch a <b>Catcher kit</b> to open ground. It builds itself into a Catcher.',
    ],
    mode: 'colony', seed: 7321, size: 2, rough: 1, rich: 3, biome: 'savanna', shape: 0, limit: [0, 0, 30],
    setup(S) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), P = S.players[0];
      // The survey camp: an Outpost about 24 tiles north, its road home the long way.
      let camp = null;
      for (let r = 0; r <= 6 && !camp; r++) for (let j = L.y - 24 - r; j <= L.y - 24 + r && !camp; j++) for (let i = L.x + 3 - r; i <= L.x + 3 + r && !camp; i++) {
        const t = inMap(i, j) ? tIdx(i, j) : -1;
        if (t >= 0 && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.ramp[t] && S.zone[t] === S.zone[tIdx(L.x, L.y)]) camp = addBuilding(0, 'outpost', i, j, true);
      }
      computeTerritory();
      if (camp) { const route = roadRouteTo(0, camp) || []; for (const t of route) setRoad(t % S.W, (t / S.W) | 0, true, 0); computeTerritory(); }
      // The camp's survey samples, crated beside it: Haulers take them to the nearest storage (the camp's Mass Driver, once it stands).
      let crate = null;
      if (camp) for (let r = 2; r <= 4 && !crate; r++) for (let j = camp.y - r; j <= camp.y + r && !crate; j++) for (let i = camp.x - r; i <= camp.x + r && !crate; i++) {
        const t = inMap(i, j) ? tIdx(i, j) : -1;
        if (t >= 0 && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && !S.ramp[t] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inMap(i + a, j + b) && S.road[tIdx(i + a, j + b)])) crate = [i, j];
      }
      if (crate) addLoot(crate[0], crate[1], { crystal: 24 }, true); // (by the road, where a Hauler can reach them)
      L.stock.cement += 120; L.stock.alloy += 30; L.stock.chip += 16; L.stock.fuel += 40; // (Cement to spare for the camp, and Fuel for both ends' Generators: what goes over the reserve flies)
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the Generator's Fuel)
      P.stats.startBots = P.stats.bots;
    },
    goals: [
      { kind: 'built', type: 'mdriver', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Mass Driver</b> (<kbd>V</kbd>) by a road at home; <kbd>R</kbd> turns it.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='mdriver']" },
      { kind: 'built', type: 'mdriver', n: 2, text: 'Build a second Mass Driver at the survey camp',
        hint: '<b>Build</b> → <b>Move</b> → <b>Mass Driver</b> (<kbd>V</kbd>) right by the survey camp\'s crates, far to the north.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='mdriver']" },
      { kind: 'mdAim', n: 1, text: 'Pair the two Mass Drivers', at: 'mdriver',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && BDEFS[b.type].mdriver && mdLinks(b).some((o) => BDEFS[o.type].mdriver)) ? 1 : 0),
        hint: 'Tap the home <b>Mass Driver</b> → <b>Aim</b>, then tap the camp\'s Driver: each is aimed at the other.',
        ui: '#sh-mdaim' },
      { kind: 'mdPower', n: 1, text: 'Power both Drivers: a Generator by each', at: 'mdriver',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && BDEFS[b.type].mdriver && magPowered(b) && mdLinks(b).some((o) => BDEFS[o.type].mdriver && magPowered(o))) ? 1 : 0),
        hint: 'A <b>Generator</b> (<kbd>B</kbd> <kbd>2</kbd> <kbd>G</kbd>) within 4 tiles of each Driver: half a Fuel a shot.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='generator']" },
      { kind: 'mdFreight', n: [16, 24, 32], text: 'Send {n} goods to the camp by Driver', at: 'mdriver',
        count: (P, S) => S.buildings.reduce((n, b) => n + (!b.dead && b.owner === 0 && BDEFS[b.type].mdriver && b.mdFar ? b.mdGot || 0 : 0), 0),
        hint: 'Auto ships what the camp needs. For more: home Driver → <b>Goods list</b> → <b>Cement</b>.',
        ui: "#sh-mdmode [data-v='list'], #sh-mdadd [data-g='cement']" },
      { kind: 'mdBack', n: [8, 16, 24], text: 'Send {n} goods to your base by Driver', at: 'mdriver',
        count: (P, S) => S.buildings.reduce((n, b) => n + (!b.dead && b.owner === 0 && BDEFS[b.type].mdriver && !b.mdFar ? b.mdGot || 0 : 0), 0),
        hint: 'Haulers load the camp\'s survey Crystal into its Driver, which sends the spare back. Keep both powered.',
        ui: '#sh-md' },
      { kind: 'built', type: 'catcher', n: 1, text: 'Build a Catcher: an end that only catches',
        hint: '<b>Build</b> → <b>Move</b> → <b>Catcher</b> (<kbd>C</kbd>): cheaper and needs no power, but it can\'t send goods back.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='catcher']" },
      { kind: 'mdKit', n: 1, text: 'Launch a Catcher kit to open ground', at: 'mdriver',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && BDEFS[b.type].catcher && b.claim > 0) ? 1 : 0),
        hint: 'Mass Driver → <b>Launch a Catcher kit</b>, then open ground 12 to 50 tiles off: it builds itself.',
        ui: '#sh-mdkit' },
    ],
  },
  {
    id: 'trade', name: 'Trade Winds', chapter: 'Industry and Trade',
    brief: 'Dock a Trade Terminal at the neutral Trade Post and run a trade route by Road Train. Planet events are on.',
    intro: [
      'The gold pad on the minimap is the neutral <b>Trade Post</b>. A Trade Terminal there runs a repeating trade route.',
      'Pick a good to send and one to bring back: a <b>Road Train</b> convoy runs it every 2 minutes.',
      'Raw goods sell for less than made goods. All colonies share one <b>market board</b>: selling a good lowers its price.',
      'With a rival on the map, only the colony holding the Post can trade (see the Convoy mission). A Post farther from your base pays better.',
      'A route can buy <b>Fuel</b>, at a markup: a <b>Tanker</b> carries it to your base.',
      '<b>Planet events</b> are on: dust storms, Ringfall, solar flares, sometimes the <i>Wren</i>, a trader ship, and at midday a <b>Ring eclipse</b>.',
    ],
    // (Seed 1445: Ringfall (a meteor shower) from 2:30 to 3:20 and a solar flare over by 6:33, missions having the shorter
    // gap between events (MISSION_EVENT_GAP). Events are seeded, and on the designed 1415 the second one, the trader ship,
    // only left at 12:25, so a player who had made the trades by 6 minutes waited 6 more.)
    mode: 'colony', seed: 1445, size: 1, rough: 1, rich: 3, biome: 'savanna', shape: 0, events: true, limit: [0, 0, 30],
    setup(S) {
      kit(S, KIT8, 4); // (with the Grove Planter, as from Pipe Dreams on: without it the Fiber ran out 6 or 7 minutes in)
      const L = getE(S.players[0].lander);
      L.stock.stone += 40;
      L.stock.cement += 20;
      L.stock.alloy += 6;
      S.nextEvent = 150; // (the first planet event two and a half minutes in)
      eclStart(600, [900, 1200]); // (the Ring eclipse: the first midday from 10 minutes, at 14:30, ECLIPSE)
    },
    goals: [
      { kind: 'bots', type: 'roadtrain', n: 1, at: 'foundry',
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Road Trains <b>+1</b>. It carries 30 goods of mixed kinds.',
        ui: "#sh-orders .order-row[data-k='roadtrain'] [data-d='1']" },
      { kind: 'built', type: 'terminal', n: 1,
        hint: 'Tap a gold Trade Post → <b>Dock a Trade Terminal here</b>. Then tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        // (No #btn-build: always on screen, it would always be what lit up and the Terminal site would get no ring.)
        ui: "#sh-dock, #sh-layroad, #build-tabs [data-g='move'], .bcard[data-t='terminal']" },
      { kind: 'trades', n: [1, 2, 3], text: ['Make a trade run at the Terminal', 'Make {n} trade runs at the Terminal'], at: 'terminal',
        count: (P) => (P.trade && P.trade.sold) || 0,
        hint: 'Tap the Terminal → a <b>Send</b> good, a <b>Bring back</b> one → <b>Start route</b> (<kbd>G</kbd>). A run every 2 min.',
        ui: '#sh-tgive, #sh-tget, #sh-tgo' },
      { kind: 'events', n: 2, text: 'Get through 2 planet events',
        count: (P, S) => (S.evN || 0) - (S.event ? 1 : 0) + (S.ecl ? S.ecl.n - (S.ecl.t1 > 0 ? 1 : 0) : 0), // (a Ring eclipse ridden out counts: ECLIPSE)
        hint: 'Ringfall craters roads, flares drain batteries, an eclipse stops crops. Waiting? Speed up: <b>1×</b> (<kbd>]</kbd>).',
        ui: '#event-card, #ev-trade, #btn-speed' },
    ],
  },

  // The Deep Core (the megastructure sheet's mission idea, Nov 2026): an old planet whose veins are nearly dug out. The
  // Core goes deeper while it has power and never runs dry, and every depth is heard below: a bigger raid the night
  // after stage 2 (Quiet, so a first taste of the Murmur, with four warbots for it).
  {
    id: 'dryground', name: 'Dry Ground', chapter: 'Industry and Trade',
    brief: 'The ore at this old landing site is nearly used up. Build a Deep Core: it brings up Ore and Crystal without end, but it attracts Murmur raids.',
    intro: [
      'The <b>Deep Core</b> (Build, Mega, <kbd>E</kbd>) needs a <b>Generator</b> with Fuel within 4 tiles: it takes a Fuel a minute.',
      'It goes deeper while it has power. Stage 1: 6 Ore a minute. After 6 minutes, stage 2: 8 Ore and 3 Crystal.',
      'Its hoppers hold 30 of each; lay a road to it and Haulers carry them off. It never runs out.',
      'The <b>Murmur</b> live underground and raid at night. The deeper stages of the Core attract bigger raids.',
      'The night after stage 2, a bigger raid attacks it. You have 4 <b>warbots</b>: place them by it at dusk.',
    ],
    mode: 'colony', seed: 4417, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, mega: true, war: true, murmur: 'quiet', limit: [0, 0, 40],
    setup(S) {
      kit(S, KIT8, 4);
      const P = S.players[0], L = getE(P.lander);
      // The veins are nearly gone: a dig or two left in each.
      for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_ORE && S.amt[t] > 2) S.amt[t] = 2;
      L.stock.cement += 70; L.stock.alloy += 45; L.stock.chip += 22; L.stock.crystal += 12; L.stock.fuel += 20; // (the Core's and its Generator's)
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the Generator's Fuel)
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      L.stock.ammo = (L.stock.ammo || 0) + 30;
      P.stats.startBots = P.stats.bots;
    },
    goals: [
      { kind: 'built', type: 'deepcore', n: 1,
        hint: '<b>Generator</b> (<kbd>B</kbd> <kbd>2</kbd> <kbd>G</kbd>), then <b>Mega</b> (<kbd>5</kbd>) → <b>Deep Core</b> (<kbd>E</kbd>) within 4 tiles.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='deepcore'], .bcard[data-t='generator']" },
      { kind: 'deepStage', n: 2, text: 'Reach stage 2 of the Deep Core', at: 'deepcore',
        count: (P) => P.stats.deepStage || 0,
        hint: 'Keep its Generator fed (a Tanker brings Fuel): 6 minutes of power. Waiting? Speed up: <b>1×</b> (<kbd>]</kbd>).',
        ui: '#btn-speed' },
      { kind: 'deepCrystal', n: [12, 20, 30], text: 'Bring up {n} Crystal from the Deep Core', at: 'deepcore',
        count: (P) => P.stats.deepCrystal || 0,
        hint: 'Tap the Core → <b>Lay road</b> (<kbd>R</kbd>) to storage: Haulers empty its hoppers, so they never fill up.',
        ui: '#sh-layroad, #btn-speed' },
      { kind: 'deepHeld', n: 1, text: 'Keep the Deep Core standing through the Murmur\'s night raid', at: 'deepcore',
        count: (P) => P.stats.deepHeld || 0,
        hint: 'At dusk, <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by the Core, and a <b>Pulse Turret</b> (<kbd>B</kbd> <kbd>4</kbd> <kbd>T</kbd>).',
        ui: "#btn-attack, #ar-hold, .bcard[data-t='turret']" },
    ],
  },

  // Chapter 5, Sea and Sky. Ports and ships between islands, Viaducts and Ropeways between mesas, a Crawler and an airlift.
  {
    id: 'harbour', name: 'Harbor', chapter: 'Sea and Sky',
    brief: 'Your island is small. Build a Port and ships, and found a second Port on another island.',
    intro: [
      'A bridge over the open sea costs more the farther it is from the shore.',
      'A <b>Port</b> on the shore is storage, and its shipyard builds ships. Ships burn Fuel.',
      'A <b>Ferry</b> carries robots and trucks between your Ports, and can found a Port on an empty shore.',
      '<b>Container Ships</b> keep far Ports stocked; Tanker Ships carry Crude and Fuel.',
      '<b>Keep N Workers here</b> on a far Port bases Workers there, to build on that island.',
      'In Versus, a Ferry also lands warbots on an enemy beach. A rival that is well ahead lands several loads out of range of your guns: attack them before the group grows.',
    ],
    mode: 'colony', seed: 9101, size: 0, rough: 1, rich: 3, biome: 'jungle', shape: 3, limit: [0, 0, 25],
    setup(S) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander);
      L.stock.alloy += 8; L.stock.chip += 4; L.stock.cement += 10;
    },
    goals: [
      { kind: 'built', type: 'port', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Port</b> (<kbd>P</kbd>) on your shore. Then tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='port'], #sh-layroad" },
      { kind: 'bots', type: 'ferry', n: 1, at: 'port',
        hint: 'Tap the Port → <b>Shipyard</b>: Ferries <b>+1</b>. Haulers bring it the Alloy and Chips.',
        ui: "#sh-yard .order-row[data-k='ferry'] [data-d='1']" },
      { kind: 'foundedPort', n: 1, text: 'Found a Port on another island', at: 'port',
        count: (P, S) => overseasPorts(P, S).length,
        hint: 'Tap the Port → <b>Found a Port on another shore</b> (<kbd>P</kbd>), then tap a beach across the sea.',
        ui: '#sh-found' },
      // (Goods a Container Ship landed at the new Port. A ship sails with 8 or more, out of what the home Port holds, so
      // that Port wants a supply order first (Alloy: the new Port lands with Cement). Ordered at the new Port first, the
      // Haulers riding the Ferry line take it. The ring goes to each step in turn.)
      { kind: 'shipped', n: 8, text: 'Ship {n} goods to the new Port',
        count: (P, S) => overseasPorts(P, S).reduce((n, b) => n + (b.shipIn || 0), 0),
        at: 'port',
        focus: (S) => {
          const P = S.players[0], far = overseasPorts(P, S)[0], kept = (b) => (b && b.keep && b.keep.alloy) || 0;
          const home = S.buildings.find((b) => !b.dead && b.owner === 0 && b.built && b.type === 'port' && b !== far);
          const more = { ui: "#sh-keep .keep-cell[data-g='alloy'] [data-d='5']" };
          if (!home) return null;
          if (!(P.madeBots && P.madeBots.cargoship) && !S.bots.some((u) => !u.dead && u.owner === 0 && u.type === 'cargoship')) return { e: home, ui: "#sh-yard .order-row[data-k='cargoship'] [data-d='1']" };
          if (kept(home) < 10 || !far || (home.stock.alloy || 0) < 8) return { e: home, ...more };
          return { e: far, ...more };
        },
        hint: 'First Port → <b>Shipyard</b>: Container Ships <b>+1</b>. <b>Supply orders</b>: Alloy <b>+5</b> twice, then at the new Port after 8 Alloy.',
        ui: "#sh-yard .order-row[data-k='cargoship'] [data-d='1'], #sh-keep .keep-cell[data-g='alloy'] [data-d='5']" },
      // (Dec 4 2026: Workers based at the new Port, as at a far Depot (crewDepots): they build out on the island.)
      { kind: 'depotCrew', n: 2, text: 'Base {n} Workers at the new Port',
        count: (P, S) => { const far = overseasPorts(P, S).map((b) => b.id); return S.bots.filter((u) => !u.dead && u.owner === 0 && u.base && baseOf(u) && far.includes(u.base)).length; },
        at: 'port', focus: (S) => { const far = overseasPorts(S.players[0], S)[0]; return far ? { e: far, ui: '#sh-wk-plus' } : null; },
        hint: 'Tap the new Port → <b>Workers based here</b>: <b>+</b> twice. They ride the Ferry over and build on the island.',
        ui: '#sh-wk-plus' },
    ],
  },
  {
    id: 'skyline', name: 'Sky Bridges', chapter: 'Sea and Sky',
    brief: 'Your mesa is high above a canyon. Cross it with a Viaduct and a Ropeway to reach the Crystal on the other side.',
    intro: [
      'Your mesa has no Crystal: it lies on the mesas to the north and the west.',
      'These mesas stand far above the canyon floor: much too high for a Ramp.',
      'A <b>Viaduct</b> spans clifftop to clifftop, up to 12 tiles, paid as goods come in. Anything can cross it.',
      'A <b>Ropeway</b> crosses anything, up to 14 tiles, even down to the canyon floor. Trucks can\'t ride it.',
      'On a Rift, a road dragged over the chasm becomes a sky bridge.',
    ],
    mode: 'colony', seed: 9501, size: 1, rough: 2, rich: 3, biome: 'desert', shape: 6, limit: [0, 0, 20],
    layout(m, W) {
      // The Crystal has to come from another mesa: none on yours (any level of it).
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 14, (t) => { if (m.res[t] === R_CRYSTAL && m.elev[t] >= 3) { m.res[t] = 0; m.amt[t] = 0; } });
    },
    setup(S) {
      // (Two Harvesters: the desert mesa's Smelter burns more Fiber than one cuts, and the Crystal Taps need some.)
      kit(S, [...KIT8, 'harvester'], 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 30; L.stock.alloy += 10;
    },
    goals: [
      { kind: 'viaduct', n: 1, text: 'Span the canyon with a Viaduct',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'viaduct' && b.far).length,
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Viaducts</b> (<kbd>Shift</kbd>+<kbd>V</kbd>): tap your mesa\'s north rim, then the clifftop across.',
        ui: "#btn-road, #banner-seg [data-v='viaduct']" },
      { kind: 'ropeway', n: 1, text: 'Run a Ropeway to another mesa',
        count: (P, S) => S.buildings.filter((b) => {
          // (Its far end is up, where bots couldn't walk to from the near end: another mesa, or the canyon floor. Not a
          // hop over a step of your own mesa, which a natural slope already joins.)
          const a = b.far && !b.dead && b.owner === 0 && b.type === 'ropeway' && getE(b.link);
          if (!a) return false;
          const N = S.W * S.H, end = tIdx(b.x, b.y), seen = new Uint8Array(N), q = [tIdx(a.x, a.y)];
          seen[q[0]] = 1;
          while (q.length) {
            const u = q.pop(), i = u % S.W;
            if (u === end) return false;
            for (const v of [i > 0 ? u - 1 : -1, i < S.W - 1 ? u + 1 : -1, u - S.W, u + S.W]) if (v >= 0 && v < N && !seen[v] && canStep(u, v)) { seen[v] = 1; q.push(v); }
          }
          return true;
        }).length,
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Ropeways</b> (<kbd>Shift</kbd>+<kbd>Y</kbd>): a station by your roads, then a far end on another mesa.',
        ui: "#btn-road, #banner-seg [data-v='ropeway'], #sh-layroad" },
      { kind: 'made', good: 'crystal', n: [20, 30, 40],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Crystal Tap</b> (<kbd>C</kbd>) by the Crystal across the canyon. Then tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='tap'], #sh-layroad" },
    ],
  },
  {
    id: 'airlift', name: 'Airlift', chapter: 'Sea and Sky',
    brief: 'Your colony sits on a plateau ringed by cliffs. Drive a Crawler off it, then use an Airfield to supply places no road reaches.',
    intro: [
      'A <b>Crawler</b> is a base on tracks: where it stops it unfolds into a Depot, Fuel Station and Outpost.',
      'An <b>Airfield</b>\'s Cargo Plane flies over anything and drops its load by parachute.',
      'It drops a Drop Outpost on open ground nobody else holds, or two Workers on any open ground.',
      'Places no road reaches, switched to <b>Supply by air</b>, get what they are short of, 8 goods a flight.',
      'In Versus, planes also drop warbots, and Vulcan Bombers fly from the Airfield.',
    ],
    mode: 'colony', seed: 1818, size: 1, rough: 2, rich: 3, biome: 'polar', shape: 5, limit: [0, 0, 20],
    setup(S) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 20; L.stock.alloy += 14; L.stock.chip += 12;
    },
    goals: [
      { kind: 'crawlerOut', n: 1, text: 'Deploy a Crawler off the plateau',
        // (The ring: on the Bot Foundry to order it, then on the Crawler itself once it rolls out.)
        at: 'foundry',
        focus: (S) => {
          const crawler = S.bots.find((u) => !u.dead && u.owner === 0 && BOTS[u.type].crawler);
          return crawler ? { e: crawler, ui: '#sh-crawl, #sh-deploy' } : null;
        },
        count: (P, S) => {
          // (Deployed off the level top the Command Base stands on: down a slope, past the cliffs.)
          const L = getE(P.lander), cs = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'crawlerbase');
          if (!cs.length || !L) return 0;
          const N = S.W * S.H, lv = S.elev[tIdx(L.x, L.y)], top = new Uint8Array(N), q = [tIdx(L.x, L.y)];
          top[q[0]] = 1;
          while (q.length) {
            const a = q.pop(), i = a % S.W;
            for (const b of [i > 0 ? a - 1 : -1, i < S.W - 1 ? a + 1 : -1, a - S.W, a + S.W]) if (b >= 0 && b < N && !top[b] && S.elev[b] === lv && !S.ramp[b]) { top[b] = 1; q.push(b); }
          }
          return cs.filter((b) => !top[tIdx(b.x, b.y)]).length;
        },
        hint: 'Bot Foundry → <b>Order bots</b>: Crawlers <b>+1</b>. Crawler → <b>Drive somewhere</b> (<kbd>G</kbd>) off the plateau, then <b>Deploy here</b> (<kbd>E</kbd>).',
        ui: "#sh-orders .order-row[data-k='crawler'] [data-d='1'], #sh-crawl, #sh-deploy" },
      { kind: 'built', type: 'airfield', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Airfield</b> (<kbd>I</kbd>), with 5 flat tiles for its runway. Then tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='airfield'], #sh-layroad" },
      { kind: 'built', type: 'dropost', n: 1, text: 'Drop an Outpost by parachute', at: 'airfield',
        hint: 'Tap the Airfield → <b>Hangar</b>: Cargo Planes <b>+1</b>. Then <b>Drop Outpost</b>, and tap open ground.',
        ui: "#sh-yard .order-row[data-k='cargoplane'] [data-d='1'], #sh-air [data-k='outpost']" },
      { kind: 'airSupplied', n: 1, text: 'Supply a building by air', at: 'crawlerbase',
        // (Once its crates have landed, `airIn`: a plane loads up for it, `airAt`, about a minute before. Only a place
        // switched to Supply by air gets crates, so a road reaching it afterwards, which switches that off, doesn't undo
        // this. A site in the Drop Outpost's land, supplied by air, counts too.)
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type !== 'dropost' && b.airIn !== undefined).length,
        // (Off the plateau no road reaches the Crawler unless you lay one, so its supply orders come by plane only, once
        // one is based. With a road from home to it On does nothing, as Haulers supply it, and its panel says so: pack it
        // up and drive it on past the roads, hence "out past your roads".)
        hint: 'Tap deployed Crawler beyond roads → <b>Supply by air</b>: <b>On</b>. <b>Supply orders</b>: Cement <b>+5</b> for an air drop.',
        ui: "#sh-airsup [data-v='1'], #sh-keep .keep-cell[data-g='cement'] [data-d='5']" },
    ],
  },

  {
    id: 'mooring', name: 'Mooring Lines', chapter: 'Sea and Sky',
    brief: 'Your mesa has no Crystal, and a Drop Outpost holds the mesa across the canyon. Join them with an Airship line.',
    intro: [
      'A <b>Mooring Mast</b> is a one-tile store with a loading bay. Link two and an Airship line runs between them.',
      'An <b>Airship</b>, built in an Airfield\'s hangar, flies its line over anything, both ways, 24 goods a trip.',
      'The far Mast stocks what the buildings around it need, and sends their spare goods back to your base.',
      'Workers, Haulers and Warbots ride it too, and it carries a little Fuel. It burns Fuel and fills up at either Mast.',
      'An Airship can also <b>deploy a Mast</b> where you tap, like a Cargo Plane drops an Outpost: linked at once to a free Mast.',
      'It is unarmed: in Versus, keep its line clear of enemy Flak Guns.',
    ],
    mode: 'colony', seed: 4141, size: 1, rough: 2, rich: 3, biome: 'autumn', shape: 6, limit: [0, 0, 25],
    layout(m, W) {
      // (As Sky Bridges: the Crystal has to come from another mesa.)
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 14, (t) => { if (m.res[t] === R_CRYSTAL && m.elev[t] >= 3) { m.res[t] = 0; m.amt[t] = 0; } });
    },
    setup(S) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 36; L.stock.alloy += 16; L.stock.chip += 4; L.stock.fuel += 10; // (two Masts more: a third at home, and the one an Airship deploys)
      // Airlift's Airfield, built, its hangar stocked for an Airship; a Drop Outpost on the nearest mesa with Crystal (as a
      // Cargo Plane drops one), with two Workers and the goods for a Mast.
      preBuild(0, 'airfield', L.x, L.y, { road: true, stock: { alloy: 9, chip: 9, fuel: 12 } });
      mooringFoothold(S, L);
    },
    goals: [
      { kind: 'built', type: 'mast', n: 2, text: 'Raise two Mooring Masts',
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Mooring Mast</b> (<kbd>T</kbd>): one at home, one by the outpost.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='mast'], #sh-layroad" },
      { kind: 'mastLine', n: 1, text: 'Link them into an Airship line', at: 'mast',
        count: () => mastLines(0).length,
        hint: 'Tap a Mooring Mast → <b>Link to another Mast</b> (<kbd>L</kbd>), then tap the other Mast.',
        ui: '#sh-mlink' },
      { kind: 'bots', type: 'airship', n: 1, at: 'airfield',
        hint: 'Tap the Airfield → <b>Hangar</b>: Airships <b>+1</b>. With one line, it flies to it by itself.',
        ui: "#sh-yard .order-row[data-k='airship'] [data-d='1']" },
      { kind: 'airFreight', n: [16, 24, 40], text: 'Fly {n} goods along the line', at: 'mast',
        count: (P, S) => S.buildings.reduce((n, b) => n + (!b.dead && b.owner === 0 && b.type === 'mast' ? b.shipGot || 0 : 0), 0),
        hint: 'Build a <b>Crystal Tap</b> by the far Mast. The Airship brings its materials and carries its Crystal back.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='tap']" },
      { kind: 'mastCrew', n: 1, text: 'Base a Worker at the far Mast', at: 'mast',
        count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'worker' && u.base && S.buildings.some((b) => b.id === u.base && b.type === 'mast' && farStation(b))).length,
        hint: 'Tap the far Mast → <b>Workers based here</b>: <b>+</b>. It stays there, and travels by Airship.',
        ui: '#sh-wk-plus' },
      { kind: 'mastDrop', n: 1, text: 'Deploy a Mast by Airship', at: 'mast',
        count: (P) => P.stats.mastDrops || 0,
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'airship'); return u ? { e: u, ui: '#sh-smast' } : null; },
        hint: 'A 3rd Mast at home; tap the Airship → <b>Deploy a Mooring Mast</b> (<kbd>T</kbd>), tap your land.',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='mast'], #sh-smast" },
    ],
  },

  {
    id: 'earthworks', name: 'Cut and Fill', chapter: 'Sea and Sky',
    brief: 'The ground the Pathfinder surveyed has moved in seventy-one years. Order a Grader, level the land and fill the shallows out to the island.',
    intro: [
      '<b>Build → Terraform</b> (<kbd>6</kbd>) plans earthworks: Raise, Lower, Flatten, Fill shallows, Dig channel, Break Ramp and Clear road.',
      'A <b>Grader</b>, ordered at the Bot Foundry, does the work (and builds Ramps, if one is free nearby); Workers never do Terraform jobs.',
      'Dug earth comes out as Stone crates for the Haulers. Raised and filled ground takes Stone.',
      'Fill shallows turns water beside land into land, up to 6 tiles out from the shore: drag out from the shore for a land bridge.',
      'Dig channel does the reverse: use it for a moat in front of your walls, or a canal that lets ships sail inland.',
      '<b>Break Ramp</b> (<kbd>Y</kbd>) removes a Ramp, yours or an enemy\'s, so robots can no longer climb the cliff there. Use it to stop an enemy army. A new Ramp (Paths → Ramps) opens the way again.',
      '<b>Clear road</b> (<kbd>J</kbd>) removes an enemy\'s road or track, or an old one nobody owns, on any land: do it first where one is in the way of your earthworks.',
      'Planned tiles show a dashed outline and the job\'s mark; an orange dash and a Stone pip mean it waits for Stone, a gray bar fills as the Grader works.',
      'Graders pick their own jobs, but you can also give one orders: <kbd>Shift</kbd>+<kbd>J</kbd> finds it, even resting in a building. Right-click ground and it waits there; right-click a site and it works that one. <b>Back to automatic</b> on its panel.',
    ],
    mode: 'colony', seed: 23, size: 1, rough: 2, rich: 3, biome: 'desert', shape: 11, limit: [0, 0, 25],
    setup(S) {
      kit(S, KIT6, 4);
      const L = getE(S.players[0].lander);
      L.stock.stone += 60; L.stock.alloy += 6; L.stock.chip += 6; L.stock.fuel += 10;
      oldRoad(S, L, 4); // (to clear: no colony's)
    },
    goals: [
      { kind: 'bots', type: 'grader', n: 1, at: 'foundry',
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Graders <b>+1</b>. A Grader takes a while to build.',
        ui: "#sh-orders .order-row[data-k='grader'] [data-d='1']" },
      { kind: 'levelled', n: [3, 4, 6], text: 'Level {n} tiles of ground',
        count: (P) => (P.stats.tfup || 0) + (P.stats.tfdown || 0),
        hint: '<b>Build</b> → <b>Terraform</b> (<kbd>6</kbd>) → <b>Flatten</b> (<kbd>F</kbd>): drag over uneven ground, then <b>Terraform</b>.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='flatten'], #tf-seg [data-tf='flatten'], #banner-ok" },
      { kind: 'filled', n: [3, 4, 6], text: 'Fill {n} tiles of shallows',
        count: (P) => P.stats.tffill || 0,
        hint: '<b>Terraform</b> → <b>Fill shallows</b> (<kbd>H</kbd>): drag out from the shore, then <b>Terraform</b>.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='fill'], #tf-seg [data-tf='fill'], #banner-ok" },
      { kind: 'dug', n: 2, text: 'Dig {n} tiles of channel',
        count: (P) => P.stats.tfdig || 0,
        hint: '<b>Terraform</b> → <b>Dig channel</b> (<kbd>C</kbd>): drag in from the water\'s edge, then <b>Terraform</b>.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='dig'], #tf-seg [data-tf='dig'], #banner-ok" },
      { kind: 'unramp', n: 1, text: 'Break a Ramp',
        count: (P) => P.stats.tfunramp || 0,
        hint: '<b>Terraform</b> → <b>Break Ramp</b> (<kbd>Y</kbd>): tap a Ramp (a slope up a cliff), then <b>Terraform</b>.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='unramp'], #tf-seg [data-tf='unramp'], #banner-ok" },
      { kind: 'unroad', n: [2, 3, 4], text: 'Clear {n} tiles of old road',
        count: (P) => P.stats.tfunroad || 0,
        hint: '<b>Terraform</b> → <b>Clear road</b> (<kbd>J</kbd>): drag along the old road, then <b>Terraform</b>.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='unroad'], #tf-seg [data-tf='unroad'], #banner-ok" },
      { kind: 'graderHand', n: 1, text: 'Send a Grader by hand',
        count: (P) => P.stats.grHand || 0,
        hint: '<kbd>Shift</kbd>+<kbd>J</kbd> selects a Grader, even one resting; then right-click ground or a Terraform site.',
        ui: '#sh-gnext, #sh-gsel' },
    ],
  },

  // Terraforming, stage 2: soil, groves and water (SOIL, GROVE, IRR, SHIFT), after the Grader's earthworks.
  {
    id: 'greening', name: 'Topsoil', chapter: 'Sea and Sky',
    brief: 'The Pathfinder sowed this shore from its seed vaults; the Rust took it back. Make soil, plant a grove and water a field on the dry ground.',
    intro: [
      '<b>Build → Terraform</b> (<kbd>6</kbd>) also has three buildings that improve the land slowly.',
      'A <b>Composter</b> (<kbd>M</kbd>) turns a Fiber and a Stone a batch into humus: the ground in its ring goes from barren to improving to rich. Rich soil is farmland, and crops on it grow faster and give twice the Fuel.',
      'A <b>Tree Nursery</b> (<kbd>N</kbd>) has an Agribot plant groves, leaving lanes. They grow from saplings to young trees to a mature grove that gives Fiber, and enemy robots move slowly through them.',
      'A <b>Water Pump</b> (<kbd>P</kbd>) goes beside water. Its water runs along the pipe joined to it and along canals a Grader digs; wet ground turns green, and Bio Farms can plant on it, even in a desert.',
      'Soil, water and groves together slowly change the biome: the Rust becomes the Long Grass, then Greenreach.',
      'The Grader has two new jobs: <b>Spread soil</b> (<kbd>O</kbd>) and <b>Reclaim</b> (<kbd>E</kbd>), which clears craters and burned ground: rich soil napalm or a Torch burned is farmland again.',
    ],
    mode: 'colony', seed: 31, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 11, limit: [0, 0, 30],
    setup(S) {
      kit(S, KIT7, 4);
      const L = getE(S.players[0].lander);
      L.stock.fiber += 40; L.stock.stone += 40; L.stock.cement += 20; L.stock.alloy += 8; L.stock.chip += 4; L.stock.fuel += 10;
      enterBuilding(addBot(0, 'agribot', L.x, L.y), L); // (one for the Tree Nursery: the colony's own works its Bio Farm)
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'built', type: 'composter', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Terraform</b> (<kbd>6</kbd>) → <b>Composter</b> (<kbd>M</kbd>), beside open ground.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='composter']" },
      { kind: 'richSoil', n: [4, 6, 9], text: 'Enrich {n} tiles to rich soil', at: 'composter',
        count: (P, S) => { let n = 0; if (S.soil) for (let t = 0; t < S.soil.length; t++) if (S.soil[t] >= SOIL.rich && S.owner[t] === 0) n++; return n; },
        hint: 'Haulers feed the Composter a Fiber and a Stone a batch: tap it to watch its ring turn rich.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='composter']" },
      { kind: 'groves', n: [2, 3, 4], text: 'Grow {n} groves to young trees', at: 'nursery',
        count: (P, S) => { let n = 0; if (S.grove) for (let t = 0; t < S.grove.length; t++) if (S.grove[t] >= GROVE.young && S.grvO[t] === 1) n++; return n; },
        hint: '<b>Terraform</b> (<kbd>6</kbd>) → <b>Tree Nursery</b> (<kbd>N</kbd>): its Agribot plants groves around it.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='nursery']" },
      { kind: 'wetCrops', n: [2, 3, 4], text: 'Grow {n} crops on watered dry ground', at: 'wpump',
        count: (P, S) => { let n = 0; if (S.wet) for (let t = 0; t < S.wet.length; t++) if (S.wet[t] && S.res[t] === R_CROP && !S.fert[t] && S.owner[t] === 0) n++; return n; },
        hint: '<b>Water Pump</b> (<kbd>P</kbd>) by the lake, pipe out from it (Paths → Pipe), a Bio Farm by the wet ground.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='wpump'], .bcard[data-t='farm']" },
    ],
  },

  // Terraforming, stage 3: resources from the ground (SEAM, SEED, THERMAL), on the Cinderlands, where the lakes are lava.
  {
    id: 'deepground', name: 'Deep Ground', chapter: 'Sea and Sky',
    brief: 'The survey filed the readings under these lava lakes as instrument error. Drill for the seams below, grow Crystal of your own, and build a Thermal Plant for power.',
    intro: [
      'The last three buildings on <b>Build → Terraform</b> (<kbd>6</kbd>) take resources from the ground itself. All three are slow: they add to your Mines and Taps but can\'t replace them.',
      'A <b>Seam Drill</b> (<kbd>I</kbd>) surveys for hidden Ore and Crystal seams as soon as it is built, farther while it has power, and drills the nearest one. A seam shows as glowing cracks inside a dashed outline. The pips on its marker show how much is left.',
      'A <b>Seed Mast</b> (<kbd>G</kbd>) prepares a ring of beds, seeds each with a Crystal, and charges them to grow. Ripe Crystal is gathered by a <b>Crystal Tap</b>: build one beside the Mast. Anyone\'s Tap nearby can gather it too, so defend your beds. Without power the beds stop growing.',
      'Both need power: a <b>Generator</b> with Fuel within 4 tiles, or a <b>Thermal Plant</b> (<kbd>T</kbd>), which burns no Fuel but must be right beside lava or hot water. It can also power a Maglev Terminal or a Mass Driver, but not a megastructure.',
    ],
    mode: 'colony', seed: 71, size: 1, rough: 1, rich: 3, biome: 'volcanic', shape: 11, limit: [0, 0, 30],
    setup(S) {
      kit(S, KIT7, 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 40; L.stock.alloy += 20; L.stock.chip += 8; L.stock.crystal += 16; L.stock.fuel += 16; L.stock.fiber += 20;
      preBuild(0, 'generator', L.x + 4, L.y + 2, { road: true, stock: { fuel: BDEFS.generator.fuelCap } });
      computeTerritory();
    },
    goals: [
      { kind: 'built', type: 'seamdrill', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Terraform</b> (<kbd>6</kbd>) → <b>Seam Drill</b> (<kbd>I</kbd>), near the Generator.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='seamdrill']" },
      { kind: 'seams', n: [1, 1, 2], text: 'Find a hidden seam and drill {n} from it', at: 'seamdrill',
        count: (P) => ((P.stats.seams || 0) ? (P.stats.seamOre || 0) + (P.stats.seamCrystal || 0) : 0),
        hint: 'Keep the Generator fueled: with power the Seam Drill surveys farther and drills the seam it finds.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='seamdrill']" },
      { kind: 'bedRipe', n: [2, 3, 4], text: 'Grow {n} beds of Crystal', at: 'seedmast',
        count: (P) => P.stats.bedRipe || 0,
        hint: '<b>Terraform</b> → <b>Seed Mast</b> (<kbd>G</kbd>) by the Generator, a <b>Crystal Tap</b> beside it.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='seedmast'], #build-tabs [data-g='gather'], .bcard[data-t='tap']" },
      { kind: 'thermal', n: 1, text: 'Power a building with a Thermal Plant', at: 'thermal',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'thermal' && b.working).length,
        hint: '<b>Terraform</b> → <b>Thermal Plant</b> (<kbd>T</kbd>) beside a lava lake, a factory within 3 tiles.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='thermal']" },
    ],
  },

  // Terraforming, stage 5: the big projects and greening (RSV, LVL, GREEN): a dry basin to fill and a mesa to cut by the base.
  {
    id: 'madeready', name: 'Made Ready', chapter: 'Sea and Sky',
    brief: 'Reservoir, settlement plan phase 3: a town of forty thousand needs water, and a mesa stands where the town was drawn. Fill the basin, cut the mesa, and make the land ready.',
    intro: [
      'The last two projects are megastructures, on <b>Build → Mega</b> (<kbd>5</kbd>): one of each per colony, built slowly, in stages.',
      'A <b>Reservoir</b> (<kbd>V</kbd>) goes on the rim of a dry basin. It fills the basin with water over 8 minutes of power, in three stages: puddling, half, full. The banks turn wet, then rich, and you can build a Port on the new shore.',
      'A <b>Leveler</b> (<kbd>G</kbd>) cuts a hill down to its own level, one level off a tile every 6 seconds. Every step can take a Ramp, and the Stone goes into its hopper for the Haulers. It can also raise a <b>ridge</b> along a line you drag, using Stone from storage. Enemies must go around it.',
      'Both burn a Generator\'s Fuel: the Reservoir needs two in reach, the Leveler one.',
      'The ring in the top bar shows <b>land made ready</b>: soil, groves, water, and changed or leveled ground. <kbd>Shift</kbd>+<kbd>G</kbd> opens the Greening panel; in free play, 60% wins the game.',
    ],
    mode: 'colony', seed: 37, size: 1, rough: 0, rich: 3, biome: 'desert', shape: 0, mega: true, limit: [0, 0, 40],
    setup(S) {
      kit(S, KIT7, 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 140; L.stock.alloy += 90; L.stock.chip += 34; L.stock.crystal += 20; L.stock.fuel += 30; L.stock.fiber += 30; L.stock.stone += 30;
      madeReadyLand(S, L);
      for (const [dx, dy] of [[2, -3], [3, -8], [-1, -4]]) preBuild(0, 'generator', L.x + dx, L.y + dy, { road: true, stock: { fuel: BDEFS.generator.fuelCap } });
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the Generators' Fuel)
      computeTerritory();
    },
    goals: [
      { kind: 'built', type: 'reservoir', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Mega</b> (<kbd>5</kbd>) → <b>Reservoir</b> (<kbd>V</kbd>) on the ridge by the dry basin.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='reservoir']" },
      { kind: 'lake', n: 3, text: 'Fill the basin: puddling, half, full', at: 'reservoir',
        count: (P, S) => Math.max(0, ...S.buildings.filter((b) => !b.dead && b.owner === 0 && b.rv).map((b) => b.rv.st)),
        hint: 'Keep 2 Generators with Fuel by the Reservoir: tap it to watch the basin\'s three lamps.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='reservoir']" },
      { kind: 'cut', n: [8, 12, 16], text: 'Cut {n} levels off the mesa', at: 'leveller',
        count: (P) => P.stats.levelled || 0,
        hint: '<b>Mega</b> → <b>Leveler</b> (<kbd>G</kbd>) by the mesa; tap it → <b>Level a hill</b> (<kbd>F</kbd>), tap the mesa.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='leveller'], #sh-level" },
      { kind: 'ridge', n: [4, 6, 8], text: 'Raise {n} levels of ridge', at: 'leveller',
        count: (P) => P.stats.ridged || 0,
        hint: 'Tap the Leveler → <b>Raise a ridge</b> (<kbd>H</kbd>), drag a line in its reach, <b>Raise it</b>. Stone: from storage.',
        ui: "#sh-ridge, #banner-ok" },
      // (MEGA_MOVE: a megastructure moves slowly, shut down meanwhile; starting one is enough here, Cancel move undoes it)
      { kind: 'megamove', n: 1, text: 'Pack up the Leveler to move it', at: 'leveller',
        count: (P) => (P.stats.megaPacks || 0) > 0 ? 1 : 0,
        hint: 'Tap the Leveler → <b>Move</b> (<kbd>M</kbd>), a lit spot. Free but slow, and it shuts down meanwhile. <b>Cancel move</b> undoes it.',
        ui: '#sh-move' },
      { kind: 'ready', n: [8, 10, 12], text: 'Make {n}% of the land ready', at: 'composter',
        count: () => Math.floor(greenShare(0) * 100),
        hint: 'Composters, Nurseries (<b>Terraform</b>, <kbd>6</kbd>), the banks, cut ground: the ring, <kbd>Shift</kbd>+<kbd>G</kbd>.',
        ui: "#clock .gm-chip, #btn-build, #build-tabs [data-g='terra'], .bcard[data-t='composter']" },
    ],
  },

  // The Gray Sound (js/ocean.js), in peace: a Pressure Dome and what needs one, a Sub Pen, a Cargo Sub over the trench. (No squid: it asks warOn, off in a mission in peace.)
  {
    id: 'underglass', name: 'Under Glass', chapter: 'Sea and Sky',
    brief: 'The Gray Sound is the floor of the southern sea, and it is always dark. Raise a dome, put factories under it, and send a submarine over the trench.',
    intro: [
      'Your Command Base has its own glass <b>dome</b>, and your first factories are under it.',
      '<b>Factories need air</b>: Cement Works, Smelters, Chip Fabs, the Bot Foundry and the rest work under whole glass or in a sea cave. Mines, Quarries, Crystal Taps, Harvesters and Bio Farms work in the open.',
      'A <b>Pressure Dome</b> puts up more glass, for 16 Stone from storage. It needs open floor all around it, clear of bridges, cave mouths and hiding kelp, with its middle 10 tiles or more from your Command Base.',
      'A trench lies in front of your base. Two natural bridges cross it, and a <b>submarine</b> goes straight over. A <b>Sub Pen</b> builds submarines and holds two.',
      'A <b>Cargo Sub</b> sets down a Drop Outpost on open floor nobody holds, then brings it what you order: <b>Supply by sub</b>. It burns Fuel: Tankers bring the pen its Fuel.',
    ],
    mode: 'colony', seed: 5531, size: 1, rough: 1, rich: 3, biome: 'seafloor', shape: SHAPE_PRESETS.findIndex((s) => s.ocean), limit: [0, 0, 30],
    setup(S) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander);
      L.stock.stone += 20; L.stock.cement += 30; L.stock.alloy += 24; L.stock.chip += 12; L.stock.fuel += 16; L.stock.fiber += 10;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the pen's Fuel)
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'built', type: 'pdome', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Pressure Dome</b> (<kbd>P</kbd>), 16 Stone, on open floor beside your base.',
        wait: 'A Worker is raising your <b>Pressure Dome</b>. <b>1×</b> (<kbd>]</kbd>) speeds time up.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='pdome']" },
      { kind: 'underGlass', n: [1, 2, 2], text: ['Build a factory under it, or in a sea cave', 'Build {n} factories under it, or in a sea cave'], at: 'pdome',
        count: (P, S) => seaMade(S),
        focus(S) { const b = S.buildings.find((e) => !e.dead && e.owner === 0 && !e.built && SEA_DRY.has(e.type) && siteNeedsRoad(e)), up = b ? null : seaRising(S, this); return b ? { e: b, ui: '#sh-layroad' } : up ? { e: up[0], ui: '' } : null; },
        now(S) { return seaRising(S, this) ? 'It\'s being built: Haulers bring the materials, then Workers build it. Tap it to see how; <b>1×</b> (<kbd>]</kbd>) speeds time up.' : ''; },
        hint: '<b>Make</b> (<kbd>2</kbd>) → <b>Smelter</b> (<kbd>M</kbd>) or <b>Chip Fab</b> (<kbd>F</kbd>), inside the new glass. Tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='smelter'], .bcard[data-t='fab'], #sh-layroad" },
      { kind: 'built', type: 'subpen', n: 1,
        hint: '<b>Move</b> (<kbd>3</kbd>) → <b>Sub Pen</b> (<kbd>L</kbd>) on 2 by 2 open floor, outside the glass. Tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='subpen'], #sh-layroad" },
      { kind: 'subPost', n: 1, text: 'Set down a Drop Outpost past the trench', at: 'subpen',
        count: (P, S) => seaPosts(S).length,
        focus: (S) => { const u = seaSub(S, 'cargosub'); return !u ? null : UI.spaceAct && R.spaceAt ? { e: u, ui: '#banner-ok' } : seaOpen(u, '#sh-sp-post'); }, // (a spot picked: its Land button)
        hint: '<b>Sub Pen</b> → <b>Yard</b>: Cargo Subs <b>+1</b>. <b>Open</b> it → <b>Set down a Drop Outpost</b>: tap past the trench twice.',
        ui: "#sh-yard .order-row[data-k='cargosub'] [data-d='1'], #sh-sp-post" },
      { kind: 'subRun', n: [5, 5, 5, 10, 10], text: 'Stock that Outpost with {n} Cement', at: 'dropost',
        count: (P, S) => Math.max(0, ...seaPosts(S).map((b) => b.stock.cement || 0)),
        focus: (S) => { const b = seaPosts(S)[0]; return b ? { e: b, ui: b.airSupply ? "#sh-keep .keep-cell[data-g='cement'] [data-d='5']" : "#sh-airsup [data-v='1'], #sh-keep .keep-cell[data-g='cement'] [data-d='5']" } : null; },
        hint: 'Drop Outpost, past the trench → <b>Supply orders</b>: Cement <b>+5</b>. With <b>Supply by sub</b> <b>On</b>, a Cargo Sub brings it.',
        now(S) { return goalNeed(this, S.mission.diff) > 5 ? this.hint.replace('+5</b>', '+5</b> twice') : ''; },
        ui: "#sh-keep .keep-cell[data-g='cement'] [data-d='5'], #sh-airsup [data-v='1']" },
    ],
  },

  // Chapter 6, Into the Void (space expansion, phase 1): one mission out on the Orbital platforms. The Launch Pad, a Shuttle run to a
  // deck no bridge reaches, a Dropship landing past a raised drawbridge, and a derelict module taken (voidFoothold).
  {
    id: 'spacefall', name: 'Into the Void', chapter: 'Into the Void',
    brief: 'The station\'s west deck is cut off: both its drawbridges are stuck in the raised position. Fly to it, and take the derelict Solar Array beside it.',
    intro: [
      'No aircraft in space. A <b>Launch Pad</b> (2 by 2) builds spacecraft and is their base. They need no runway, fly over empty space and land on any flat, free ground.',
      'A <b>Shuttle</b> does a Cargo Plane\'s work in space. It keeps the places you switch to <b>Supply by air</b> stocked, landing beside them, and it can tow a drifting asteroid to your base.',
      'A <b>Dropship</b> lands up to six robots anywhere flat and free: across a raised drawbridge, or onto a rock no bridge reaches. While Workers or warbots you landed are there, you can build there (Workers do the building).',
      'Derelict Accord modules float beside the decks. A module is yours while your land covers it. A <b>Solar Array</b> powers the buildings near it.',
      'Your craft burn Fuel and fill up on their pad: Tankers bring the pad its Fuel.',
    ],
    mode: 'colony', seed: 7701, size: 1, rough: 1, rich: 3, biome: 'lunar', shape: 30, limit: [0, 0, 30],
    setup(S) {
      kit(S, KIT6, 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 30; L.stock.alloy += 24; L.stock.chip += 20; L.stock.fuel += 20; L.stock.fiber += 10;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the pad's Fuel)
      voidFoothold(S, L);
    },
    goals: [
      { kind: 'built', type: 'launchpad', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Move</b> (<kbd>3</kbd>) → <b>Launch Pad</b> (<kbd>L</kbd>) on 2 by 2 flat tiles. Then tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='move'], .bcard[data-t='launchpad'], #sh-layroad" },
      { kind: 'shuttleRun', n: 1, text: 'Fly supplies to the cut-off Drop Outpost', at: 'launchpad',
        // (A Shuttle's load handed over, as a Cargo Plane's crates landing: airIn. The far Outpost's Supply by air is on.)
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.airIn !== undefined).length,
        hint: '<b>Launch Pad</b> → <b>Yard</b>: Shuttles <b>+1</b>. It flies the Drop Outpost its orders (<b>Supply by air</b>: <b>On</b>).',
        ui: "#sh-yard .order-row[data-k='shuttle'] [data-d='1'], #sh-airsup [data-v='1']" },
      { kind: 'squad', n: [2, 3, 4], text: ['Land a Worker on the cut-off deck', 'Land {n} Workers on the cut-off deck'], at: 'launchpad',
        count: (P, S) => { const z = S.zone[S.mission.farT]; return S.bots.filter((u) => !u.dead && u.owner === 0 && !u.inside && !BOTS[u.type].craft && u.type === 'worker' && S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === z).length; },
        focus: (S) => { const d = S.bots.find((u) => !u.dead && u.owner === 0 && u.type === 'dropship'); return d ? { e: d, ui: '#sh-sp-sq-k' } : null; },
        hint: '<b>Launch Pad</b> → <b>Yard</b>: Dropships <b>+1</b>. Dropship → <b>Land Workers</b>, then tap past the raised bridge twice.',
        ui: "#sh-yard .order-row[data-k='dropship'] [data-d='1'], #sh-sp-sq-k, #banner-ok" },
      { kind: 'derelict', n: 1, text: 'Take the derelict Solar Array',
        count: (P, S) => (S.space ? S.space.mods.filter((m) => modHolder(m) === 0).length : 0),
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Outpost</b> (<kbd>O</kbd>) on the cut-off deck by the Solar Array: its land covers it.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='outpost']" },
    ],
  },

  // Chapter 6, Into the Void (space expansion, phase 2): The Graveyard, a wreck field of dead Accord ships. Salvage towed in by
  // Shuttle, a Drop Outpost landed by Shuttle on the Arbiter's hulk, the Arbiter taken and its salvage sent home.
  {
    id: 'graveyard', name: 'The Graveyard', chapter: 'Into the Void',
    brief: 'Your colony landed on the hulk of a dead Accord ship. Past your starter fields there is little Ore or Crystal. Tow in salvage for Alloy and Chips, and take the Arbiter.',
    intro: [
      'The Graveyard is a field of dead ships from the first fights after the Accord fell. Your Launch Pad is already built.',
      'Salvage drifts through space. A <b>Shuttle</b> tows it to its pad, where it is broken down for <b>Alloy and Chips</b>.',
      'A Shuttle can also land a <b>Drop Outpost</b> on a hulk no bridge reaches. It unfolds and claims the land around it.',
      'The <b>Arbiter</b>, the relay ship in the middle, is yours while your land covers its relay. Held, it sends you salvage.',
      'Debris lanes also move through space. They damage craft that fly through them, so fly around them.',
      'Three of your warbots were set down on a hulk nearby with no way back on foot. Your <b>Dropship</b> can fetch them.',
    ],
    mode: 'colony', seed: 7711, size: 1, rough: 1, rich: 3, biome: 'lunar', shape: SHAPE_PRESETS.findIndex((s) => s.graveyard), limit: [0, 0, 30],
    setup(S) {
      const out = kit(S, [...KIT6, 'launchpad'], 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 20; L.stock.alloy += 12; L.stock.chip += 8; L.stock.fuel += 20;
      if (out.launchpad) out.launchpad.stock.fuel = 8;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the pad's Fuel)
      spaceSetup(S.seed); // (the salvage, the debris lanes and the derelicts: a Versus game's, laid out here)
      // A Dropship on the pad, and three warbots stranded on the nearest wreck no walk reaches (the last goal: fetch them home).
      if (out.launchpad) { const d = addBot(0, 'dropship', out.launchpad.x, out.launchpad.y); d.bat = 100; parkCraft(d, out.launchpad); }
      const hz = S.zone[tIdx(L.x, L.y)], wr = S.grave.hulks.filter((h) => h.kind === 'bridge' || h.kind === 'far')
        .map((h) => ({ h, i: Math.floor((h.x0 + h.x1) / 2), j: Math.floor((h.y0 + h.y1) / 2) }))
        .filter((w) => S.zone[tIdx(w.i, w.j)] >= 0 && S.zone[tIdx(w.i, w.j)] !== hz)
        .sort((a, b) => dist2(a.i, a.j, L.x, L.y) - dist2(b.i, b.j, L.x, L.y))[0];
      if (wr) for (let k = 0, n = 0; k < 25 && n < 3; k++) {
        const i = wr.i + (k % 5) - 2, j = wr.j + Math.floor(k / 5) - 2, t = tIdx(i, j);
        if (inMap(i, j) && S.zone[t] === S.zone[tIdx(wr.i, wr.j)] && walkable(t) && !S.bAt[t]) { addBot(0, 'warbot', i, j); n++; }
      }
    },
    goals: [
      { kind: 'salvage', n: [2, 3, 4], text: ['Tow in a piece of salvage', 'Tow in {n} pieces of salvage'], at: 'launchpad',
        count: (P) => P.stats.towed || 0,
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'shuttle'); return u ? { e: u, ui: '#sh-sp-tow' } : null; },
        hint: '<b>Launch Pad</b> → <b>Yard</b>: Shuttles <b>+1</b>. Shuttle → <b>Tow salvage</b>, then tap drifting salvage.',
        ui: "#sh-yard .order-row[data-k='shuttle'] [data-d='1'], #sh-sp-tow" },
      { kind: 'shuttlePost', n: 1, text: 'Land a Drop Outpost on the Arbiter\'s hulk', at: 'launchpad',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'dropost' && S.grave && graveHulkKind(b.x, b.y) === 'arb').length,
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'shuttle'); return u ? { e: u, ui: '#sh-sp-post' } : null; },
        hint: 'Shuttle → <b>Land a Drop Outpost</b>, then tap the Arbiter\'s deck by its relay twice (or <b>Land</b>).',
        ui: '#sh-sp-post, #banner-ok' },
      { kind: 'arbiter', n: 1, text: 'Take the Arbiter', hold: true,
        count: () => (arbHolder() === 0 ? 1 : 0),
        hint: 'Your land must cover its relay: an Outpost by it (<b>Build</b> <kbd>B</kbd> → <b>Defend</b> <kbd>4</kbd> → <b>Outpost</b>).',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='outpost']" },
      { kind: 'arbHauls', n: [1, 2, 3], text: ['Receive the Arbiter\'s salvage', 'Receive the Arbiter\'s salvage {n} times'],
        count: (P) => P.stats.arbHauls || 0,
        hint: 'Hold it: every 30 s it sends you Alloy and Chips. The Arbiter is the diamond on the minimap.',
        ui: '#minimap' },
      { kind: 'fetched', n: 3, text: 'Bring the stranded warbots back', at: 'launchpad',
        count: (P) => P.stats.fetched || 0,
        focus: (S) => { const d = S.bots.find((u) => !u.dead && u.owner === 0 && u.type === 'dropship'); return d ? { e: d, ui: '#sh-sp-fetch' } : null; },
        hint: 'Box the 3 warbots on the hulk, <b>Shift-click</b> your <b>Launch Pad</b> (adds its Dropship), then right-click the pad.',
        ui: '#sh-sp-fetch, #banner-ok' },
    ],
  },

  // Chapter 7, First Contact. The Murmur's nests (type 'nest'), a rival to practise on, a border war and a chokepoint to hold.
  {
    id: 'bughunt', name: 'The Murmur', chapter: 'First Contact', // (id kept: saved progress goes by it)
    brief: 'The Murmur live in nests under the swamp and raid your colony at night. Build defenses, survive the night and clear the nests.',
    intro: [
      'The <b>Murmur</b> stay in their nests by day. At nightfall, 8 minutes in, their packs come out to raid.',
      'They tunnel toward your power and come up through <b>tunnel exits</b>: collapse those with warbots.',
      'You have 4 <b>warbots</b> and 30 Ammo; an Ammo Plant (Make, <kbd>I</kbd>) makes more. Turrets fire Crystal.',
      'Defend also has Minigun Nests (<kbd>G</kbd>), which use Ammo. Tap a damaged building → <b>Repair</b> (<kbd>E</kbd>).',
      'Workers and Haulers keep clear of danger by themselves. <kbd>J</kbd> jumps to the latest alert (again: the one before).',
      'Haulers turn back from a road where the Murmur attack, and wait longer each time. The building then says <b>Haulers turning back</b>: send warbots to clear the road.',
    ],
    // (Quiet: their nights teach the tunnels and exits without swamping a first fight with them. The packs come only at
    // night, as in every game: the day is for a turret, warbots and the exit already open; the first night brings a
    // pack and new exits to collapse, and the nests can be struck by day or night.)
    mode: 'colony', seed: 6107, size: 1, rough: 1, rich: 3, biome: 'swamp', war: true, wildlife: true, murmur: 'quiet', limit: [0, 0, 20],
    setup(S) {
      kit(S, KIT8, 4);
      const P = S.players[0], L = getE(P.lander);
      // Colony games start with no warbots: four, waiting in the Command Base.
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      P.stats.startBots = P.stats.bots;
      L.stock.ammo = 30; L.stock.crystal += 6; L.stock.alloy += 6; L.stock.chip += 4;
      // The tunnels dug the night before: the nest nearest the colony has dug toward it, and an exit is open out there
      // (night falls at 8 minutes: collapse it before then).
      const near = S.buildings.filter((b) => b.type === 'nest').sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
      if (near) murmurPredig(near, 22, true);
    },
    goals: [
      { kind: 'built', type: 'turret', n: [1, 1, 2],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>) by the colony, before nightfall. Then <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='turret'], #sh-layroad" },
      { kind: 'bots', type: 'warbot', n: [2, 3, 4], at: 'foundry',
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Warbots <b>+1</b>. They wait in the Command Base and reload there.',
        ui: "#sh-orders .order-row[data-k='warbot'] [data-d='1']" },
      // The tunnels of the Murmur: an exit (a violet ring on the minimap) opened along them overnight, and more open at
      // nightfall (so the goal sees the player through the first night). Collapsed, one stays shut.
      { kind: 'exits', n: 2, text: 'Collapse {n} tunnel exits', count: (P) => P.stats.collapsed || 0,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Attack</b>, then tap a tunnel exit (a violet ring on the minimap). More open at nightfall.',
        ui: '#btn-attack, #ar-attack' },
      { kind: 'nests', n: [1, 1, 2], text: ['Clear a Murmur nest', 'Clear {n} Murmur nests'], count: (P) => P.stats.captured || 0,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Attack</b>, then tap a nest. It drops its goods, and its tunnels disappear.',
        ui: '#btn-attack, #ar-attack' },
      // Collect crates under fire (ORDERS.ufCrates: braveCrates in sim.js): the Murmur's drops fetched mid-fight.
      { kind: 'ufcrates', n: 1, text: 'Turn on Collect crates under fire', count: (P) => P.stats.ufc || 0,
        hint: '<b>Workforce</b> (<kbd>Shift</kbd>+<kbd>K</kbd>) → <b>Collect crates under fire</b>: drops are collected during fights.',
        ui: '#pop .pn-w, #wf-ufc, #rl-ufc' },
    ],
  },
  // Terraforming, stage 4: military earthworks (EW, SLUICE, CAVE) and the Tunneler (TUNNEL), on the Rust by its lake, the Murmur quiet.
  {
    id: 'groundwar', name: 'Ground War', chapter: 'First Contact',
    brief: 'Use earthworks in war. Build an Earth Bank, breach another, cave in a Murmur tunnel, open a Sluice and bore a tunnel of your own.',
    intro: [
      'The Grader has four more jobs on <b>Build → Terraform</b> (<kbd>6</kbd>), dragged in a line like Walls and cheaper than them. They affect every robot, yours included.',
      'An <b>Earth Bank</b> (<kbd>K</kbd>) stops vehicles and heavy robots (Bulwarks, trucks, Graders); other robots climb over slowly, and yours behind it take less fire. A <b>Fire Trench</b> (<kbd>X</kbd>) slows anyone crossing; yours in it take half the fire. <b>Dragon\'s Teeth</b> (<kbd>Z</kbd>) stop the heavy ones and let small robots through.',
      'Shells and bombs damage them until they are breached. Warbots can do it too: select them and right-click (or tap) the earthwork. To breach your own, hold <kbd>Ctrl</kbd> as you right-click it, or on a touch screen tap <b>Breach</b> on the selection bar first. Drag the same tool over a damaged one to repair it. <b>Cave in</b> (<kbd>V</kbd>) collapses a Murmur tunnel for good, and the exits it cuts off from their nest.',
      'A <b>Sluice</b> (<kbd>U</kbd>) on a lake shore floods the low ground beyond it when you open it. Your <b>Tunneler</b> bores a tunnel along a route you click out (<b>Bore</b>, <kbd>B</kbd>): under hills, water and enemy land, 20 s a tile, a Fuel a tile. When it breaks through, your robots go through out of sight (click the Tunneler and right-click to drive it through too); <b>Lay road</b> on a portal lets Haulers through. <kbd>U</kbd> shows the <b>Underground view</b>.',
    ],
    mode: 'colony', seed: 31, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 11, war: true, wildlife: true, murmur: 'quiet', limit: [0, 0, 30],
    setup(S) {
      kit(S, KIT8, 4);
      const P = S.players[0], L = getE(P.lander);
      L.stock.stone += 60; L.stock.cement += 40; L.stock.alloy += 20; L.stock.chip += 6;
      for (let k = 0; k < 2; k++) addBot(0, 'grader', L.x + k, L.y + 2);
      addBot(0, 'tunneler', L.x - 1.5, L.y + 2.5); L.stock.fuel = (L.stock.fuel || 0) + 20; // (the Tunneler's goal: TUNNEL)
      P.stats.startBots = P.stats.bots;
      // the nest nearest the colony has dug toward it overnight: a tunnel to cave in
      const near = S.buildings.filter((b) => b.type === 'nest').sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
      if (near) murmurPredig(near, 22, false);
      // an old bank from before the Silence, no one's, slumped and worn, a few tiles out from the base: for the warbots
      for (let k = 0; k < 3; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      L.stock.ammo = (L.stock.ammo || 0) + 30;
      const open = (t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.road[t] && !S.bAt[t] && !S.plan[t] && tfLevel(t) !== null;
      for (let d = 5; d <= 12; d++) {
        const row = [-1, 0, 1].map((o) => (inMap(L.x + d, L.y + o) ? tIdx(L.x + d, L.y + o) : -1));
        if (!row.every((t) => t >= 0 && open(t) && S.elev[t] === S.elev[row[1]])) continue;
        for (const n of ['ewK', 'ewO', 'ewH']) t4Layer(n);
        for (const t of row) { S.ewK[t] = 1; S.ewO[t] = 0; S.ewH[t] = 12; }
        S.ewVer = (S.ewVer || 0) + 1;
        break;
      }
    },
    goals: [
      { kind: 'ewbank', n: [5, 6, 8], text: 'Build an Earth Bank {n} tiles long', count: (P) => P.stats.ewbank || 0,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Terraform</b> (<kbd>6</kbd>) → <b>Earth Bank</b> (<kbd>K</kbd>): drag a line, then <b>Terraform</b> in the banner. A Grader builds it.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='bank'], #banner-ok" },
      { kind: 'ewBreached', n: 1, text: 'Breach an earthwork with your warbots', count: (P) => P.stats.ewBreached || 0,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Select all warbots</b> (<kbd>F</kbd>), then right-click (or tap) the old Earth Bank east of your base.',
        ui: '#btn-attack, #ar-select' },
      { kind: 'caveIn', n: 1, text: 'Cave in a Murmur tunnel', count: (P) => P.stats.caveIn || 0,
        hint: '<b>Terraform</b> (<kbd>6</kbd>) → <b>Cave in</b> (<kbd>V</kbd>), then tap a Murmur tunnel: the raised ridge with violet veins, toward the nest.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='cave'], #banner-ok" },
      { kind: 'sluiceOpen', n: 1, text: 'Open a Sluice', at: 'sluice', count: (P) => P.stats.sluiceOpen || 0,
        hint: '<b>Terraform</b> → <b>Sluice</b> (<kbd>U</kbd>) on the lake shore (<kbd>R</kbd> turns it), then tap it → <b>Open the Sluice</b> (<kbd>O</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='sluice'], #sh-sluice" },
      { kind: 'tunnels', n: 1, text: 'Bore a tunnel and break through', count: (P) => (P.stats.tunnels || 0) + (P.stats.sapOpen || 0), // (an older save's sap counts too)
        hint: 'Tap your <b>Tunneler</b> → <b>Bore</b> (<kbd>B</kbd>): click the entrance, each bend, the exit; <kbd>Enter</kbd>.',
        ui: '#sh-bore, #banner-ok, #mm-under' },
      { kind: 'tunRoad', n: 1, text: 'Lay road through your tunnel', count: (P) => P.stats.tunRoads || 0,
        hint: 'Tap a <b>portal</b> of your tunnel → <b>Lay road</b>: a Worker lays it, 3 s a tile.',
        ui: '#sh-tlroad' },
    ],
  },
  // Caves under the map (js/caves.js): find one, break in, and work in it.
  {
    id: 'hollowground', name: 'Hollow Ground', chapter: 'First Contact',
    brief: 'There is a cave under your colony, with rich Ore and Crystal. Find it with your Tunneler, bore down into it and start mining.',
    intro: [
      'Under most planets lie <b>caves</b>, whose Ore and Crystal deposits hold about four times as much as those on the surface. Nearly all are sealed and don\'t show on the surface.',
      'The Tunneler\'s <b>Survey</b> (<kbd>V</kbd>) finds hollow ground within 15 tiles, as a rough patch. A <b>Bore</b> (<kbd>B</kbd>) that ends in the patch breaks in: when it is close, the cave\'s true outline shows.',
      '<b>SURFACE | CAVES</b> by the minimap (<kbd>U</kbd>) turns the view between the ground and what lies under it, over the same spot.',
      'Down there you build, pave and mine as on the surface, but there are no crops and no aircraft. Your tunnel is a passage you lay road or track in. Haulers bring the goods up through it. <b>Link by rail</b> uses trains instead: it plans the tunnel, track and stations for you.',
      'A Bore can be <b>Extra large</b> (<kbd>X</kbd>): two tiles wide, for road and track side by side, and big enough for an Ironback. A Harrow fits through it too.',
      '<b>Any player</b> can use your way in. You are alone on this planet; on others, guard your portals.',
    ],
    mode: 'colony', seed: 30, size: 1, rough: 1, rich: 1, biome: 'desert', caves: true, limit: [0, 0, 45],
    setup(S) {
      kit(S, KIT8, 5);
      const L = getE(S.players[0].lander);
      L.stock.cement += 50; L.stock.alloy += 16; L.stock.fuel = (L.stock.fuel || 0) + 40;
      addBot(0, 'tunneler', L.x - 1.5, L.y + 2.5);
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'caveFound', n: 1, text: 'Find a cave with a Survey', count: () => (S.ug ? S.ug.c.filter((c) => ugKnows(0, c) > 0).length : 0),
        hint: 'Tap your <b>Tunneler</b> → <b>Survey</b> (<kbd>V</kbd>). Solid rock? <b>Right-click</b> to drive it on, and survey again.',
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'tunneler'); return u ? { e: u, ui: '#sh-survey' } : null; }, ui: '#sh-survey' },
      { kind: 'caveOpen', n: 1, text: 'Bore a tunnel into the cave', count: () => (S.ug ? S.ug.c.filter((c) => c.op && ugKnows(0, c) >= 3).length : 0),
        hint: '<b>Tunneler</b> → <b>Bore</b> (<kbd>B</kbd>): click open ground by the rough patch, then the patch\'s middle; <kbd>Enter</kbd>.',
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'tunneler'); return u ? { e: u, ui: '#sh-bore, #banner-ok' } : null; }, ui: '#sh-bore, #banner-ok' },
      { kind: 'caveRoad', n: 1, text: 'Lay road down through the tunnel', at: 'portal', count: (P) => P.stats.tunRoads || 0,
        hint: 'Click a <b>portal</b> of the tunnel, or its floor (<kbd>U</kbd>) → <b>Lay road</b>. Workers lay it.',
        ui: '#sh-tlroad' },
      { kind: 'caveMine', n: 1, text: 'Build an Ore Mine down in the cave', count: () => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'mine' && ugRow(b.y)).length,
        hint: '<kbd>U</kbd> looks below. <b>Build</b> (<kbd>B</kbd>) → <b>Ore Mine</b> beside the Ore, then <b>Lay road</b> to the portal.',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: "#btn-build, .bcard[data-t='mine'], #sh-layroad, #banner-ok" },
      { kind: 'caveLink', n: 1, text: 'Link the cave to your base by rail', count: (P) => P.stats.hubs || 0,
        hint: '<kbd>U</kbd>, click the cave\'s name → <b>Link by rail</b> (<kbd>L</kbd>): the plan shows. <b>Link</b> (<kbd>Enter</kbd>) has it all built.',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: '#sh-linkrail, #banner-ok' },
    ],
  },
  // The Moveable Command Base (BASE_MOVE in js/sim.js), down a natural opening. A set-up on the surface here doesn't use up the move (baseMoveUsed).
  {
    id: 'onthemove', name: 'On the Move', chapter: 'First Contact',
    brief: 'Pack up your Command Base, drive it down into a cave and start a new colony there.',
    intro: [
      'A Command Base normally stays where it landed. With <b>Moveable Command Base</b> on (Custom Game → <b>Advanced</b>), you can move yours <b>once a game</b>. Here it is on.',
      'It packs up onto a huge, slow truck with all its goods, that you drive with a right-click. Then you place the base like a new building. Its land and the buildings only it covered are given up as it leaves.',
      'On other planets, guard the truck: <b>if it is destroyed, you lose</b>. In a cave, rivals will come for you through its ways in. A Grader can close them: <b>Cave in</b> (<kbd>V</kbd>) on the entrance fills it with rock, and digs it out again. You are alone here.',
      'Caves have no Fiber and no oil. A <b>Grove Lamp</b> grows stalks for Fiber down there. A <b>Farm Lamp</b> makes farm ground, where <b>Bio Farms</b> grow Fuel.',
    ],
    mode: 'colony', seed: 2, size: 1, rough: 1, rich: 1, biome: 'desert', caves: true, moveBase: true, limit: [0, 0, 30],
    setup(S) {
      const L = getE(S.players[0].lander);
      L.stock.cement += 60; L.stock.alloy += 30; L.stock.chip = (L.stock.chip || 0) + 8; L.stock.fiber = (L.stock.fiber || 0) + 10; L.stock.fuel = (L.stock.fuel || 0) + 20;
      addBot(0, 'grader', L.x + 1, L.y + 2); S.players[0].stats.startBots = S.players[0].stats.bots; // (to close the cave with)
      const T = S.ug && S.tunnels.find((q) => q.nat); if (T) ugLearn(0, ugOfTunnel(T)); // (the cave is seen from the start)
    },
    goals: [
      { kind: 'baseSent', n: 1, text: 'Pack up your Command Base', count: (P) => (P.moved ? 1 : 0),
        hint: 'Click the <b>Command Base</b> → <b>Move the Command Base</b> (<kbd>M</kbd>), and click it again.',
        focus: (S) => ({ e: getE(S.players[0].lander), ui: '#sh-mbase' }), ui: '#sh-mbase' },
      { kind: 'baseCave', n: 1, text: 'Set it up in the cave', count: (P) => { const L = getE(P.lander); return L && !L.away && L.built && ugRow(L.y) ? 1 : 0; },
        now: () => (baseMoving(0) ? 'Your Command Base is on its way.' : ''),
        hint: 'Click the <b>truck</b> → <b>Place the Command Base</b> (<kbd>G</kbd>), <kbd>U</kbd>, and click the cave\'s floor.',
        focus: () => { const m = baseMoving(0); return m && m.k === 'drive' && !ugRow(m.y) ? { e: getE(m.u), ui: '#sh-bgo' } : null; }, ui: '#sh-bgo, #sh-mbase' },
      { kind: 'baseMine', n: 1, text: 'Build an Ore Mine beside it in the cave', count: () => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'mine' && ugRow(b.y)).length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Ore Mine</b> beside the Ore, then <b>Lay road</b> to your Command Base.',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: "#btn-build, .bcard[data-t='mine'], #sh-layroad, #banner-ok" },
      { kind: 'lampSoil', n: 1, text: 'Build a Farm Lamp in the cave', count: () => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'farmlamp').length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Terraform</b> (<kbd>6</kbd>) → <b>Farm Lamp</b> (<kbd>B</kbd>), on open floor by a road.',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='farmlamp'], #banner-ok" },
      { kind: 'lampFarm', n: 1, text: 'Build a Bio Farm in its light', count: () => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'farm' && ugRow(b.y)).length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Bio Farm</b> (<kbd>F</kbd>), inside the lamp\'s ring.',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='farm'], #banner-ok" },
      { kind: 'wayShut', n: 1, text: 'Fill the cave\'s entrance with rock', count: (P) => P.stats.wayShut || 0,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Terraform</b> (<kbd>6</kbd>) → <b>Cave in</b> (<kbd>V</kbd>), then click the entrance.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='cave'], #banner-ok" },
    ],
  },
  // The great cavern under the caves (js/deep.js): heard, dug down to, mined, and what comes of it. The planet and the cave are Hollow Ground's.
  {
    id: 'liesunder', name: 'What Lies Under', chapter: 'First Contact',
    brief: 'A low hum comes up through the floor of the cave you opened. Finish the old shaft there, mine the richest Crystal on the planet, and prepare for the Murmur attack that drilling causes.',
    intro: [
      'Far under the caves is one more cave, the biggest. A <b>Survey</b> made down in a cave finds it, and the Tunneler\'s <b>Dig down</b> reaches it: 12 minutes from the start. This shaft is nearly finished.',
      'A tile of Crystal or Ore there holds 240, more than ten times as much as on the surface. The way down can\'t be shut again; <b>road</b> over both its ends lets Haulers through. The minimap fills in as your robots see the ground.',
      'The more drills work, the louder the hum. <b>Two</b> drills never cause an attack. At its loudest the hum <b>stops</b> and the ground shakes. One minute later the Murmur come up at the mound, and the one root still lit shows the way they take.',
      'They attack drills and guns until they break. Press <b>Repair</b> on the card and they start again by themselves. <b>Stop drills</b> makes the hum go down.',
      'Turrets by the drills and warbots beside them hold this attack. In other games they are bigger, and a <b>Harrow</b> comes up last. It is too big for the tunnels, so it stays there until you kill it.',
    ],
    mode: 'colony', seed: 30, size: 1, rough: 1, rich: 1, biome: 'desert', caves: true, war: true, murmur: 'quiet', limit: [0, 0, 45],
    setup(S) {
      kit(S, KIT8, 5);
      const L = getE(S.players[0].lander);
      L.stock.cement += 80; L.stock.alloy += 40; L.stock.crystal = (L.stock.crystal || 0) + 30; L.stock.fuel = (L.stock.fuel || 0) + 40;
    },
    under(S) {
      const D = deepFoothold(S, getE(S.players[0].lander)), by = (type, n) => { const l = ugTiles(ugCaveAt(tIdx(D.x, D.y))).filter((t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]).sort((a, b) => dist2(a % S.W, (a / S.W) | 0, D.x, D.y) - dist2(b % S.W, (b / S.W) | 0, D.x, D.y)); for (let k = 0; k < n; k++) addBot(0, type, l[k % 12] % S.W, (l[k % 12] / S.W) | 0); };
      by('tunneler', 1); by('worker', 7); by('hauler', 3); by('warbot', 6);
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'deepHeard', n: 1, text: 'Survey for the source of the hum', count: () => (S.uc && S.uc.heard[0] ? 1 : 0),
        hint: 'Tap your <b>Tunneler</b>, down in the cave (<kbd>U</kbd> looks there) → <b>Survey</b> (<kbd>V</kbd>).',
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'tunneler'); return u ? { e: u, ui: '#sh-survey' } : null; }, ui: '#sh-survey' },
      { kind: 'deepWay', n: 1, text: 'Dig down', count: (P) => P.stats.deepWays || 0,
        hint: 'Tap your <b>Tunneler</b> → <b>Dig on</b>: a minute and a half to go. It uses 6 Fuel and 3 Cement.',
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'tunneler'); return u ? { e: u, ui: '[data-ucdig]' } : null; }, ui: '[data-ucdig]' },
      { kind: 'deepTaps', n: 4, text: 'Have {n} Crystal Taps at work down there', count: () => (S.uc && S.uc.open ? ucDrills(0).filter((b) => b.type === 'tap' && ucWorks(b)).length : 0),
        hint: '<kbd>U</kbd> looks below. The card leads you: an <b>Outpost</b>, <b>Crystal Taps</b> at the Crystal, <b>Lay road</b> on each.',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: "#btn-build, .bcard[data-t='outpost'], .bcard[data-t='tap'], #sh-layroad, #banner-ok" },
      { kind: 'deepGun', n: 2, text: 'Build {n} Pulse Turrets by them', count: () => (S.uc && S.uc.open ? ucHeld(0).filter((b) => b.built && b.type === 'turret').length : 0),
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Pulse Turret</b>, on the side of the mound. Send your warbots down too: <b>Army</b> (<kbd>Q</kbd>).',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: "#btn-build, .bcard[data-t='turret'], #sh-layroad, #banner-ok" },
      { kind: 'deepWoken', n: 1, text: 'Survive a Murmur attack down there', count: () => (S.uc && S.uc.open ? S.uc.wakes - (S.uc.ph === 'hush' || S.uc.ph === 'wake' ? 1 : 0) : 0),
        hint: 'Four working drills bring an attack in minutes. When the hum stops, have your guns and warbots by the drills.',
        focus: () => (typeof ugOn === 'function' && !ugOn() ? { e: null, ui: '#mm-under' } : null), ui: '#btn-attack' },
    ],
  },
  // The Hollow (the Murmur's cavern lair: its own map). No raids yet: the Murmur's night system will bring them.
  {
    id: 'hollow', name: 'Into the Hollow', chapter: 'First Contact',
    brief: 'Your colony has landed in the Hollow, the cavern where the Murmur live, under a breach in its roof. Cut Fiber from the Bloom, reach the floating Crystal and repair what the tremors damage.',
    intro: [
      'You landed under a <b>breach</b> in the roof. Breaches are the only places with daylight, and the only places where ringfall lands.',
      'No crops or groves on this map. A <b>Harvester</b> cuts Fiber from the violet <b>Bloom veins</b>, which grow back.',
      'The richest Crystal is on floating masses over the chasm. Reach one with a <b>Ropeway</b> (Paths) or a bridge.',
      'Sometimes the roof shakes, and rock falls where dust trickles down. Tap a building it hit → <b>Repair</b>.',
      'No aircraft on this map. Fuel comes from oil seeps (an Oil Pump and a Refinery). Cutting veins attracts the Murmur.',
    ],
    mode: 'colony', seed: 3307, size: 1, rough: 2, rich: 3, biome: 'hollow', shape: SHAPE_PRESETS.findIndex((p) => p.hollow), limit: [0, 0, 20],
    layout(m, W) {
      // No Crystal in the home cavern (nor its own tap): it has to come from the floating mass over the chasm.
      const b = m.bases[0];
      mapTiles(m, W, b.x, b.y, 20, (t) => { if (m.res[t] === R_CRYSTAL && m.elev[t] < 3) { m.res[t] = 0; m.amt[t] = 0; } });
    },
    setup(S) {
      // The colony so far, but a Harvester: that's the first thing to build here. A Depot by the base, where the roof
      // gives way first: the rock comes down on it a couple of minutes in (S.tremor.aim).
      kit(S, KIT6.filter((t) => t !== 'harvester' && t !== 'tap'), 4);
      const L = getE(S.players[0].lander);
      L.stock.cement += 30; L.stock.alloy += 12; L.stock.fiber += 10;
      const d = preBuild(0, 'depot', L.x + 4, L.y - 2, { road: true, reach: 6 });
      if (d) { S.tremor.next = 150; S.tremor.n = 1; S.tremor.aim = { x: d.x, y: d.y }; }
    },
    goals: [
      { kind: 'made', good: 'fiber', n: [20, 30, 40],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Harvester</b> (<kbd>H</kbd>) by the violet Bloom veins. Then <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='harvester'], #sh-layroad" },
      { kind: 'ropeway', n: 1, text: 'Run a Ropeway to the floating Crystal',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'ropeway' && b.far && S.elev[tIdx(b.x, b.y)] >= 3).length,
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Ropeways</b> (<kbd>Shift</kbd>+<kbd>Y</kbd>): a station by your roads, then its far end on the mass.',
        ui: "#btn-road, #banner-seg [data-v='ropeway'], #sh-layroad" },
      { kind: 'made', good: 'crystal', n: [15, 25, 35],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Crystal Tap</b> (<kbd>C</kbd>) on the floating mass. Then <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='tap'], #sh-layroad" },
      { kind: 'rockfix', n: 1, text: 'Repair what the falling rock hit', at: 'depot',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.rocked && b.armor >= BDEFS[b.type].armor - 0.01).length,
        hint: 'When rock falls on your Depot (dust trickles down first), tap it → <b>Repair</b> (<kbd>E</kbd>).',
        ui: '#sh-fixbtn' },
    ],
  },
  // What Comes Up: the Murmur on Active, with their craft (the watcher, the power cut first) and their other forms
  // (the Leech, the Spitter and the Sapper all on the first night, as S.mur.formsFrom and formsAll bring them).
  {
    id: 'forms', name: 'What Comes Up', chapter: 'First Contact',
    brief: 'On the Active setting the Murmur plan their raids, and new types come with the packs. Learn the warning signs, guard your power and destroy them.',
    intro: [
      'At dusk one of them stands at the edge of your land. It marks <b>the way the main pack plans to come</b>.',
      'The main pack waits while a smaller group attacks your power. A <b>Leech</b> shut off a Fuel Station last night. Tap the station, then <b>Repair</b> (<kbd>E</kbd>).',
      'A <b>Spitter</b> disables your guns from a few tiles away. A <b>Sapper</b> tunnels under your defenses and comes up inside.',
      'A Sapper can\'t be hit underground. Attack it as it comes up.',
      'Your warbots wait in the Command Base: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) sends them.',
      'A pack that meets armed robots attacks them if it is big and retreats if it is small. From the second night, small teams <b>hunt</b> whatever you leave unguarded. They come up through the <b>tunnel exits near you</b>.',
    ],
    mode: 'colony', seed: 7, size: 0, rough: 1, rich: 3, biome: 'desert', war: true, murmur: 'active', limit: [0, 0, 25], bold: true,
    setup(S) {
      kit(S, KIT8, 4);
      const P = S.players[0], L = getE(P.lander);
      for (let k = 0; k < 6; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      P.stats.startBots = P.stats.bots;
      L.stock.ammo = 30; L.stock.crystal += 12; L.stock.alloy += 8; L.stock.chip += 4; L.stock.cement += 20;
      // A second Fuel Station out along the roads, the power they go for: a Leech got to it last night, and it's dark
      // (dented: Repair brings the power back). And all their forms from the first night.
      const fs = preBuild(0, 'charger', L.x + 6, L.y + 4, { road: true, reach: 6, stock: { fuel: 4 } });
      if (fs) murmurCut({ id: 0, p: 0, cut: [], cutMsg: 1 }, [1, fs.id, fs.x, fs.y]);
      S.mur.formsFrom = 1; S.mur.formsAll = 1;
      S.mur.huntFrom = 2; // (the hunt at the weak points from the second night, as on a long game's fourth: murmurHunt)
    },
    goals: [
      { kind: 'powerback', n: 1, text: 'Restore the power', count: (P) => P.stats.powerBack || 0, at: 'charger',
        hint: 'The dark Fuel Station out along your roads: tap it → <b>Repair</b> (<kbd>E</kbd>). Its power comes back.',
        ui: '#sh-fixbtn' },
      { kind: 'guarded', n: [1, 1, 2], text: ['Put a Pulse Turret by a Fuel Station', 'Put Pulse Turrets by {n} Fuel Stations'], at: 'charger',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && BDEFS[b.type].charger && S.buildings.some((g) => !g.dead && g.built && g.owner === 0 && g.type === 'turret' && dist2(g.x, g.y, b.x, b.y) <= 9)).length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>) beside a Fuel Station: they cut the power first.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='turret'], #sh-layroad" },
      { kind: 'watched', n: [2, 3, 4], text: 'Place warbots where the watcher stood', count: (P) => P.stats.watchMet || 0,
        hint: 'At dusk, tap the watcher\'s alert: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) there before nightfall.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'forms', n: 3, text: 'Kill a Leech, a Spitter and a Sapper', count: (P, S) => ['leech', 'spitter', 'sapper'].filter((k) => S.mur && S.mur.slain && S.mur.slain[k]).length,
        hint: 'Turrets and warbots kill them: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) where a Sapper comes up.',
        ui: '#btn-attack, #ar-hold' },
      // The hunt (MURMUR.bold): its teams come up only through the exits near the colony, so shutting them shuts it out.
      { kind: 'exits', n: [1, 1, 2], text: ['Collapse a tunnel exit near your land', 'Collapse {n} tunnel exits near your land'], count: (P) => P.stats.collapsed || 0,
        hint: 'Hunting teams come up through exits near you: <b>Army</b> (<kbd>Q</kbd>) → <b>Attack</b>, then tap one (a violet ring).',
        ui: '#btn-attack, #ar-attack' },
    ],
  },
  // The Atmosphere Engine's campaign sketches (the megastructure sheet, Nov 2026), built as missions. Seed Vault: a desert
  // under a dust storm that never ends, the Pathfinder's hull half-buried in the middle with its seed stock; the Engine's
  // calm is the only place to work. Light Murmur on Quiet.
  {
    id: 'seedvault', name: 'Seed Vault', chapter: 'First Contact',
    brief: '"Pathfinder seed vault, bay 4. Contents viable. Sowing schedule: overdue." Fetch the seed stock and plant it inside the Atmosphere Engine\'s circle.',
    intro: [
      'The dust storm here <b>never ends</b>. Robots move slowly and Missiles can\'t launch, except inside an Atmosphere Engine\'s circle.',
      'The <b>Pathfinder\'s hull</b> lies half-buried out in the dunes. Its seed vault\'s crates hold the Fiber the Engine needs.',
      'Warbots on <b>Hold ground</b> by the hull carry the crates to your base. The Murmur are on Quiet: small packs raid at night.',
      'The Engine (Mega, <kbd>N</kbd>) needs 2 Generators. At stage 2, Rain, the ground around it turns fertile.',
      'Then build Bio Farms inside its circle to plant the seed. The night after each new stage, Sappers come up under the Engine.',
    ],
    mode: 'colony', seed: 8821, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, mega: true, war: true, events: true, murmur: 'quiet', limit: [0, 0, 40],
    layout(m, W) { for (let t = 0; t < m.fert.length; t++) m.fert[t] = 0; },
    setup(S, diff) {
      kit(S, KIT8, 4);
      const P = S.players[0], L = getE(P.lander);
      aeKit(L, 0); L.stock.fiber = 0; L.stock.cement += 30;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L);
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      L.stock.ammo = (L.stock.ammo || 0) + 30;
      P.stats.startBots = P.stats.bots;
      // The storm that never ends (the Endless dust storm), from a minute in.
      S.settings.mods = ['dust']; S.events = true; S.event = null; S.nextEvent = 30;
      // The hull: in the middle of the map (or as near as there is open ground), its crates of seed stock beside it.
      const h = aeOpenNear(S, S.W >> 1, S.H >> 1, L);
      S.mission.hullX = h.x; S.mission.hullY = h.y;
      for (const [dx, dy] of [[1, 0], [-1, 1], [0, -1], [2, 1]]) { const i = h.x + dx, j = h.y + dy; if (inMap(i, j) && walkable(tIdx(i, j))) addLoot(i, j, { fiber: mPick([8, 7, 6], diff) }, true); }
    },
    goals: [
      { kind: 'looted', n: 3, text: 'Bring back {n} crates of seed stock from the hull', count: (P) => P.stats.looted || 0,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by the hull: warbots carry its crates to your base.',
        ui: '#btn-attack, #ar-hold' },
      AE_BUILT,
      aeStageGoal(2, 'Reach stage 2 of the Engine, Rain', 'Two <b>Generators</b> (<kbd>B</kbd> <kbd>2</kbd> <kbd>G</kbd>) by it, fed: 6 minutes of power. Speed up: <b>1×</b>.',
        "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='generator'], #btn-speed"),
      { kind: 'atmosFarms', n: [4, 5, 6], text: 'Build {n} Bio Farms inside the circle', at: 'atmos', count: (P, S) => aeFarms(S),
        hint: '<b>Build</b> → <b>Gather</b> (<kbd>1</kbd>) → <b>Bio Farm</b> (<kbd>F</kbd>) on the wet ground around the Engine.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='farm']" },
    ],
  },
  // Under the Bloom: a clearing in the Bloom with the Murmur on Active, every raid aimed at the Engine, Sappers from Rain.
  // Green it, push the Bloom back, and keep it standing to the Garden.
  {
    id: 'underbloom', name: 'Under the Bloom', chapter: 'First Contact',
    brief: '"Survey corridor 2: burned clear, T−31. Overgrown again." Green the clearing, push the Bloom back and hold.',
    intro: [
      'You are in a clearing in the <b>Bloom</b>, where the Murmur are strongest. They are on Active, and every night they attack the Engine first.',
      'The night after each new stage, <b>Sappers</b> come up under the Engine. Attack them as they come up.',
      'At stage 2, Rain, the Bloom stops spreading in its circle. At stage 3, Green, it shrinks by a tile a minute.',
      'At stage 4, the <b>Garden</b> (20 tiles), the Bloom is gone, and no tunnel exit can open in it.',
      'Ring the Engine with <b>Pulse Turrets</b> and keep warbots by it at dusk.',
      'The <b>Bloom tide</b> grows violet patches by your buildings every few minutes. Torches burn them, and Harvesters cut them for Fiber.',
    ],
    mode: 'colony', seed: 3307, size: 1, rough: 1, rich: 3, biome: 'alien', shape: 0, mega: true, war: true, murmur: 'active', limit: [0, 0, 50],
    setup(S) {
      kit(S, [...KIT8, 'armory'], 4);
      const P = S.players[0], L = getE(P.lander);
      aeKit(L); L.stock.cement += 40; L.stock.crystal += 12; L.stock.alloy += 10;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L);
      for (let k = 0; k < 6; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      L.stock.ammo = (L.stock.ammo || 0) + 40;
      P.stats.startBots = P.stats.bots;
      tideStart(240); // (the Bloom tide, from four minutes in: BLOOM_TIDE)
    },
    goals: [
      AE_BUILT,
      { kind: 'tideClear', n: 1, text: 'Clear a patch of the Bloom tide', count: (P) => P.stats.tidePatches || 0,
        hint: 'Select Torches and right-click the violet patch, or a <b>Harvester</b> (<kbd>B</kbd> <kbd>1</kbd> <kbd>H</kbd>) beside it cuts it.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='harvester']" },
      aeStageGoal(3, 'Reach stage 3 of the Engine, Green', 'Keep both Generators fed: 16 minutes of power. Ring it with <b>Pulse Turrets</b> (<kbd>B</kbd> <kbd>4</kbd> <kbd>T</kbd>).',
        "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='turret']"),
      { kind: 'bloomBack', n: [4, 6, 8], text: 'Push the Bloom back {n} tiles', at: 'atmos', count: (P) => P.stats.atmosWither || 0,
        hint: 'At Green the Bloom shrinks by a tile a minute. Keep the power on: tap the Engine to see its stage.',
        ui: '#btn-speed' },
      { kind: 'atmosGarden', n: 1, text: 'Reach the Garden with the Engine standing', at: 'atmos', hold: true,
        count: (P, S) => { const e = aeOwn(S); return e && e.built && e.aeStage >= 4 ? 1 : 0; },
        hint: 'At dusk, <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by the Engine: Sappers come up beside it.',
        ui: '#btn-attack, #ar-hold' },
    ],
  },
  {
    id: 'livefire', name: 'Live Fire', chapter: 'First Contact',
    brief: 'Your first rival never attacks, and its two Outposts are empty. Learn to command warbots, then capture its Command Base.',
    intro: [
      '<b>Versus</b>: you play against another colony. Capture its Command Base to win.',
      'This rival only defends itself. Red is theirs, blue is yours. Each Ammo reloads a warbot\'s 5 shots.',
      'Army (<kbd>Q</kbd>) → Attack, then tap an enemy building or robot. Or tap a building → Send warbots (Q).',
      'With a mouse: drag a box around warbots and right-click; Ctrl+1-9 saves a group. <kbd>C</kbd> calls them back to base; <b>Idle</b> (<kbd>,</kbd>) finds warbots with nothing to do.',
      'A colony holds 90 robots, and you landed with Workers to spare: <b>recycle</b> them at the Bot Foundry for Alloy.',
      'To capture a Command Base, shoot its armor down to nothing, then keep armed warbots by it for 15 s with none of theirs near, until the ring fills. Its guards keep firing from the hatches.',
    ],
    mode: 'versus', seed: 20103, size: 0, rough: 1, rich: 3, biome: 'lunar', players: 2, style: 'balanced',
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 25],
    setup(S, diff) {
      const W = S.W, H = S.H, L = getE(S.players[0].lander), R = getE(S.players[1].lander);
      // More guards in the rival's Command Base (it starts with 4): taking it needs a real army.
      for (let k = 0; k < mPick([2, 4, 6], diff); k++) enterBuilding(addBot(1, 'warbot', R.x, R.y), R);
      S.players[1].stats.startBots = S.players[1].stats.bots;
      // Two empty rival Outposts toward the middle, to practise on.
      preBuild(1, 'outpost', Math.floor(W / 2) - 5, Math.floor(H / 2) - 4, { reach: 8 });
      preBuild(1, 'outpost', Math.floor(W / 2) + 5, Math.floor(H / 2) - 5, { reach: 8 });
      computeTerritory();
      // The colony so far, and an Ammo Plant; and more Workers than it has work for (spare ones to recycle).
      kit(S, KIT8, 10);
      preBuild(0, 'armory', L.x - 3, L.y - 3, { road: true });
      computeTerritory();
    },
    goals: [
      { kind: 'recycled', n: [3, 4, 5], text: 'Recycle {n} spare Workers',
        count: (P) => (P.recycledBots && P.recycledBots.worker) || 0,
        hint: 'Tap the robot count at the top (<kbd>U</kbd>) → <b>Recycle spare Workers</b>. They walk to the Bot Foundry.',
        ui: '#pop-recycle' },
      { kind: 'bots', type: 'warbot', n: [3, 4, 6], at: 'foundry',
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Warbots <b>+1</b>. The Ammo Plant keeps them loaded.',
        ui: "#sh-orders .order-row[data-k='warbot'] [data-d='1']" },
      { kind: 'outposts', n: [1, 1, 2],
        hint: '<b>Army</b> (<kbd>Q</kbd>) → group size <b>4</b> → <b>Attack</b> (<kbd>Q</kbd>) → tap a red Outpost. With no armor left, it\'s yours.',
        ui: '#btn-attack, #ar-n4, #ar-attack' },
      { kind: 'capture',
        hint: 'Tap their base to count its guards. <b>Army</b> (<kbd>Q</kbd>) → <b>All</b> (<kbd>4</kbd>) → <b>Attack</b> (<kbd>Q</kbd>). Armor gone, hold it 15 s.',
        ui: '#btn-attack, #ar-nall, #ar-attack' },
    ],
  },
  // Passenger Town (the city map, SHAPE_PRESETS city): stripping its buildings for salvage, the ways that opens,
  // cover beside them, and an old Accord sentry cleared with warbots.
  {
    id: 'ruins', name: 'Passenger Town', chapter: 'First Contact',
    brief: 'The Pathfinder\'s town for the first colonists stands empty between you and a rival. Strip it for salvage, and open a way through.',
    intro: [
      'The empty town stands between the two colonies. Its buildings block the way, and its streets are a maze.',
      'Tap a building → <b>Strip for salvage</b> (<kbd>S</kbd>). Your free Workers take it apart for Cement, Alloy and Chips.',
      'They set the salvage down beside it in crates: Haulers with a road to them, or idle Workers, carry them to storage.',
      'The town\'s avenue is still an old road: join your roads to it and your Haulers can drive into the town.',
      'A stripped building leaves open ground that you and the rival can both cross. Robots beside a building take a quarter less damage.',
      'Some buildings still have a working Accord sentry. It shoots anything that comes near: destroy it with warbots.',
    ],
    mode: 'versus', seed: 7310, size: 0, rough: 1, rich: 3, biome: 'jungle', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((p) => p.city),
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 25],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with an Ammo Plant)
      const L = getE(S.players[0].lander);
      for (let k = 0; k < mPick([4, 3, 2], diff); k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'ruins', n: [2, 3, 4], text: ['Strip a building of the town', 'Strip {n} buildings of the town'], count: (P) => P.stats.ruins || 0,
        hint: 'Tap a building in the town → <b>Strip for salvage</b> (<kbd>S</kbd>). Your free Workers go and take it apart.',
        ui: '#sh-strip' },
      { kind: 'avenue', text: 'Join a road to the town\'s old avenue',
        count: (P, S) => { // (a road or planned road of yours, not the avenue's own, beside an avenue tile that's still road)
          const av = new Set((S.town && S.town.av) || []);
          for (const t of av) {
            if (!S.road[t]) continue;
            const i = t % S.W;
            for (const u of [i > 0 ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W]) if (u >= 0 && u < S.W * S.H && !av.has(u) && (S.road[u] ? wayOwner(u) === 0 : planBy(u, 0))) return 1;
          }
          return 0;
        },
        hint: '<b>Paths</b> (<kbd>R</kbd>): drag a road from yours to the avenue running into the town, tap <b>Build</b>.',
        ui: "#btn-road, #banner-seg [data-v='road'], #banner-ok" },
      { kind: 'salvage', n: [20, 30, 45], text: 'Strip {n} units of salvage', count: (P) => P.stats.stripped || 0,
        hint: 'Order more buildings stripped (<kbd>S</kbd> on a building\'s panel). Bigger ones take longer and give more.',
        ui: '#sh-strip' },
      { kind: 'sentry', n: 1, text: 'Destroy an old Accord sentry', count: (P) => P.stats.sentries || 0,
        hint: 'Drag a box around warbots (or <b>Army</b> → <b>Select all</b>), then tap the guarded building.',
        ui: '#btn-attack, #ar-select' },
    ],
  },
  // The Dam (SHAPE_PRESETS dam): a dam over your valley to guard and shore up, and the rival's to wreck with warbots.
  {
    id: 'dam', name: 'The Dam', chapter: 'First Contact',
    brief: 'The Pathfinder\'s reservoirs stand on the high ground between you and a rival, one over each valley. Reinforce yours, and break theirs.',
    intro: [
      'High ground runs down the middle of this map. On it, in front of each colony, an old dam holds back a lake.',
      'Your dam holds the lake above your valley. It is already damaged: tap it and <b>Reinforce the dam</b> (<kbd>U</kbd>).',
      'Your free Workers repair it, but only while nothing is shooting at it.',
      'The rival\'s dam is above their valley, across the high ground. Tap it and <b>Demolish the dam</b> (<kbd>D</kbd>).',
      'Then send warbots to it: every armed one within 3 tiles of its face damages it. The ramps beside each dam lead up.',
      'When a dam bursts, its lake floods the valley below. Robots are swept away, buildings are damaged, roads are washed out, and a river stays behind.',
      'It is <b>Flood season</b>: sometimes the water rises over the low ground by the lakes and rivers for 90 seconds. Robots there move slowly, and roads and fords close.',
    ],
    mode: 'versus', seed: 7, size: 0, rough: 1, rich: 3, biome: 'jungle', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((p) => p.dam),
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 25],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with an Ammo Plant)
      const L = getE(S.players[0].lander);
      for (let k = 0; k < mPick([8, 7, 6], diff); k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
      S.dam.d[0].hp = Math.round(DAM.hp * 0.6); // (struck already: the first goal is to shore it up)
      fsStart(240, [480, 600]); // (Flood season: the first at four minutes, then every eight to ten, FLOOD)
    },
    goals: [
      { kind: 'dammend', text: 'Reinforce your dam to full strength', count: (P, S) => (S.dam && S.dam.d[0].broke < 0 && S.dam.d[0].hp >= DAM.hp ? 1 : 0),
        hint: 'Tap your dam (the concrete wall above your valley) → <b>Reinforce the dam</b> (<kbd>U</kbd>). Free Workers repair it.',
        ui: '#sh-dammend' },
      { kind: 'dams', text: 'Burst the rival\'s dam', count: (P) => P.stats.dams || 0,
        hint: 'Tap their dam → <b>Demolish the dam</b> (<kbd>D</kbd>). Then select warbots and tap the dam to send them.',
        ui: '#sh-damwreck, #btn-attack, #ar-select' },
      { kind: 'flood', text: 'Get through a Flood season', count: (P, S) => (S.fs ? S.fs.n - (S.fs.t0 > 0 ? 1 : 0) : 0),
        hint: 'When the water rises, keep robots off the low ground and fords. Waiting? Speed up: <b>1×</b> (<kbd>]</kbd>).',
        ui: '#btn-speed' },
    ],
  },
  {
    id: 'border', name: 'Border Dispute', chapter: 'First Contact',
    brief: 'A rival shares this plateau, and the rich fields lie between you. Take their Outposts, carry off loot, win a Carrier drop and hold the land.',
    intro: [
      'This rival builds, spreads out and fights back.',
      'Warbots capture forts they shoot down (Outposts, Keeps) and destroy the rest, bringing back the goods inside.',
      'Buildings their border takes are <b>cut off</b> and slowly fall apart unless you win the land back.',
      'Warbots recharge in your forts but lose charge on enemy land.',
      'In free play, holding most of the land for 3 minutes wins a Domination game.',
      'A <b>Carrier drop</b> lands between you and the rival: the amber marker on the map and the minimap. The first robot on the pod takes its Alloy, Chips and Ammo.',
    ],
    mode: 'versus', seed: 6603, size: 0, rough: 1, rich: 3, biome: 'autumn', players: 2, style: 'balanced',
    rival: ['easy', 'easy', 'easy', 'normal', 'normal'], passive: [true, false, false], limit: [0, 0, 25],
    // (Five-long since the balance audit of Nov 22 2026, the owner's call: Warlord keeps Commander's Normal rival. With
    // mPick's Hard one the AI on your side, playing the hints' steps, lost at all three work speeds, its Command Base
    // falling at 3½ to 13 minutes; with the Normal rival it won all three, at 7 to 13 minutes.)
    layout(m, W) {
      const H = m.terrain.length / W;
      mirrored(W, H, Math.floor(W / 2) - 5, Math.floor(H / 2) + 2, (x, y) => placeField(m, W, x, y, 1.8, R_ORE, 0.75, 3));
      mirrored(W, H, Math.floor(W / 2) + 6, Math.floor(H / 2) + 3, (x, y) => placeField(m, W, x, y, 1.6, R_CRYSTAL, 0.75, 4));
    },
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with Live Fire's Ammo Plant)
      const W = S.W, H = S.H, P1 = S.players[1];
      // Two rival Outposts on the rival's side of the contested fields, each with a few warbots on guard.
      for (const [x, y] of [[Math.floor(W / 2) - 5, Math.floor(H / 2) + 2], [Math.floor(W / 2) + 6, Math.floor(H / 2) + 3]]) {
        const o = preBuild(1, 'outpost', W - 1 - x, H - 1 - y, { reach: 4 });
        if (o) for (let k = 0; k < mPick([2, 3, 4], diff); k++) enterBuilding(addBot(1, 'warbot', o.x, o.y), o);
      }
      P1.stats.startBots = P1.stats.bots;
      computeTerritory();
      cdStart(240, [300, 360]); // (the Carrier drop, the first four minutes in and then every five or six: CARRIER_DROP)
    },
    goals: [
      { kind: 'outposts', n: [1, 2, 2],
        hint: 'Tap a red Outpost to count its guards. Then <b>Army</b> (<kbd>Q</kbd>) → <b>All</b> (<kbd>4</kbd>) → <b>Attack</b> (<kbd>Q</kbd>) → tap it.',
        ui: '#btn-attack, #ar-nall, #ar-attack' },
      { kind: 'looted', n: [3, 5, 6], text: 'Bring back {n} crates of loot', count: (P) => P.stats.looted || 0,
        hint: '<b>Army</b> → <b>Attack</b> a rival Mine or factory with goods inside: your warbots bring them back in crates.',
        ui: '#btn-attack, #ar-attack' },
      { kind: 'land', n: [34, 40, 42],
        hint: 'Build Outposts (<kbd>B</kbd> <kbd>4</kbd> <kbd>O</kbd>) on the rich middle fields. A captured Outpost brings its land too.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='outpost']" },
      { kind: 'carrier', n: 1, text: 'Win a Carrier drop', count: (P) => P.stats.carriers || 0,
        hint: 'At the amber marker: <b>Army</b> (<kbd>Q</kbd>) → <b>Select all warbots</b> (<kbd>F</kbd>), then right-click the pod.',
        ui: '#btn-attack, #ar-select' },
    ],
  },
  {
    id: 'holdline', name: 'Hold the Line', chapter: 'First Contact',
    brief: 'A Herald (a rusher) will attack early. Wall off the two raised roads, cover the pass with guns and hold out.',
    intro: [
      'This rival is a <b>Herald</b> (a rusher): it attacks early. The other types are Wardens, Salvagers, Architects and Stewards.',
      'Most attacks come through the wide pass between the mountains, on either side of the hill: cover it with guns. A raised road runs around each mountain: wall it off. Messages from your <b>Scouts</b> say when it masses or marches (Go shows where).',
      '<b>Terrain routes</b> (Shift+R, or <b>ROUTES</b> on the minimap) shows the cliffs and Ramps. Click a spot beyond the mountains: it draws the way on foot from your base, or says there is none.',
      'Walls stop everyone, your robots too: where a wall line crosses a road, a Gate goes in.',
      'Stalks or boulders where a wall should go? <b>Paths → Clear ground</b> (<kbd>Shift</kbd>+<kbd>C</kbd>): drag over them and free Workers clear the ground. The resource is lost.',
      'An Outpost can Hold inside or Go out and fight. Tap a turret → <b>Aim</b> to pick its target. Mortar Pits, Disruptors and the Keep are in Defend too.',
      'Workers keep clear of enemies. Under attack, tap a site → <b>Work under fire</b> (<kbd>U</kbd>) and they build it anyway (and may be lost); <b>Workforce</b> (<kbd>Shift</kbd>+<kbd>K</kbd>) sets it for everything.',
      'Its warbots come behind a <b>Bulwark</b>, a shield robot that covers six: gunfire from in front can\'t reach them, so put guns on both sides of the pass.',
    ],
    mode: 'versus', seed: 2121, size: 1, rough: 2, rich: 3, biome: 'polar', shape: 2, players: 2, style: 'rusher',
    rival: ['medium', 'medium', 'normal'], limit: [0, 0, 0],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with Live Fire's Ammo Plant)
      const L = getE(S.players[0].lander), P1 = S.players[1], R = getE(P1.lander);
      // An Outpost in the forecourt before the neck, joined to the roads: guns on its land cover both lanes past the hill.
      preBuild(0, 'outpost', 23, 36, { road: true, reach: 2 });
      computeTerritory();
      L.stock.cement += 20; L.stock.alloy += 8; L.stock.crystal += 6;
      // Four more warbots at home (8 in all): enough to man a Bunker and still face the Herald.
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
      // The Herald starts with more warbots, and holds its first assault until you've had time to dig in (not before
      // 7 / 5½ / 4 minutes; played headless against a colony that follows the hints, its first assault hit at about
      // 8½ / 7½ / 4½ minutes, and 1 to 2½ minutes later on Easy and Normal before mission rivals had the rival's opening).
      for (let k = 0; k < mPick([2, 4, 6], diff); k++) enterBuilding(addBot(1, 'warbot', R.x, R.y), R);
      P1.stats.startBots = P1.stats.bots;
      P1.nextAttack = mPick([420, 330, 240], diff);
      // ...with a Bulwark at its head, and its assault comes whatever your guns (P.bold): this mission is about holding it.
      for (let k = 0; k < mPick([1, 1, 2], diff); k++) enterBuilding(addBot(1, 'bulwark', R.x, R.y), R);
      P1.bold = true;
    },
    goals: [
      { kind: 'built', type: 'turret', n: [1, 2, 2],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>) by your Outpost, facing the pass. Then tap its site → <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='turret'], #sh-layroad" },
      // (A Gate counts: it's what a wall line gets where it crosses a road. Each raised road is 3 tiles across.)
      { kind: 'walls', n: [4, 6, 8], text: 'Build {n} Walls',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && (b.type === 'wall' || b.type === 'gate')).length,
        hint: '<b>Walls</b> (<kbd>X</kbd>): a row across each raised road, above its ramp, then <b>Build</b>. <kbd>Shift</kbd>+<kbd>R</kbd>, click: can bots walk there?',
        ui: "#btn-road, #banner-seg [data-v='wall'], #build-walls, #banner-ok, #mm-routes" },
      { kind: 'mannedBunker', n: 1, text: 'Man a Bunker with 2 warbots', at: 'bunker',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type === 'bunker' && b.garrison.length >= 2).length,
        hint: '<b>Build</b> → <b>Defend</b> → <b>Bunker</b> (<kbd>U</kbd>) behind a wall; tap its site → <b>Lay road</b>. Once built, tap it → <b>Station here</b> (<kbd>V</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='bunker'], #sh-layroad, #sh-st-send" },
      // Focus fire (ORDERS.focus): a defence locked onto the enemy you pick (the warbots behind a Bulwark, say, from the side).
      { kind: 'aimed', n: 1, text: 'Aim a turret at an enemy', at: 'turret', count: (P) => P.stats.aimed || 0,
        hint: 'When they come, tap a Pulse Turret → <b>Aim</b> (<kbd>T</kbd>), then tap an enemy in range. Or right-click it.',
        ui: '#sh-focus' },
      // Work under fire (ORDERS.uf / ufAll: braveB in sim.js): Workers build and mend at the front though enemies are about.
      { kind: 'underfire', n: 1, text: 'Set a site or building to Work under fire', count: (P) => P.stats.uf || 0,
        hint: 'Tap a site or damaged building → <b>Work under fire</b> (<kbd>U</kbd>): Workers build and repair it under attack.',
        ui: '#sh-uf, #pop .pn-w, #wf-uf' },
      { kind: 'survive', n: [10, 12, 15], text: 'Hold out for {n} minutes', count: (P, S) => (S.winner === 0 ? 99 : Math.floor(S.time / 60)),
        hint: 'Order more Warbots, add <b>Minigun Nests</b> (<kbd>G</kbd>), and tap a damaged building → <b>Repair</b> (<kbd>E</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='minigun']" },
      // War scars: the scrap of the robots that fell at the walls, salvaged by idle Haulers from a road beside it (met at
      // once with War scars Off, where nothing is left to salvage).
      { kind: 'salvaged', n: [1, 2, 2], text: 'Salvage {n} Alloy from the scrap', count: (P) => (scarLevel() ? P.stats.salvaged || 0 : 99),
        hint: 'Idle Haulers salvage scrap up to 6 tiles off a road: <b>Paths</b> (<kbd>R</kbd>), run one out toward the wrecks.',
        ui: '#btn-road' },
    ],
  },

  // Something Keeps Time (the design sheet's mission for the Sundering Ray): the Murmur's tunnels already under the
  // base, the Ray built, powered and fired over the nest that dug them, and the night it brings held.
  {
    id: 'keepstime', name: 'Something Keeps Time', chapter: 'First Contact',
    brief: 'Murmur tunnels are spreading under your base and already reach the Smelter. Build the Sundering Ray, strike the tunnels, and survive the raid the next night.',
    intro: [
      'The <b>Sundering Ray</b> (Mega tab) sends a shock through the ground to a spot you pick.',
      'It needs <b>2 Generators</b> with Fuel within 4 tiles. It winds up for 60 seconds, and every colony is warned.',
      '<b>Strike the Deep</b> caves in every tunnel in a 16-tile circle, seals the exits there for 2 nights and damages the nests.',
      'A <b>Quake</b> is for use against a colony: it damages buildings, roads and Walls in a 5-tile circle, and collapses tunnels and caves under it. A Shield Dome doesn\'t stop it.',
      'Every strike attracts the Murmur. The next night, nearby nests attack the Ray first, in bigger packs.',
    ],
    mode: 'colony', seed: 4417, size: 1, rough: 1, rich: 3, biome: 'swamp', war: true, mega: true, murmur: 'active', limit: [0, 0, 30],
    setup(S) {
      kit(S, [...KIT8, 'armory'], 5);
      const P = S.players[0], L = getE(P.lander);
      for (let k = 0; k < 6; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      P.stats.startBots = P.stats.bots;
      L.stock.ammo = 40; L.stock.cement += 70; L.stock.alloy += 46; L.stock.chip += 18; L.stock.crystal += 14; L.stock.fuel += 24;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the Generators' Fuel)
      // The nest nearest the colony has dug toward it for nights: its tunnels under the base, an exit open out there.
      const near = S.buildings.filter((b) => b.type === 'nest').sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
      if (near) { for (let k = 0; k < 3; k++) murmurPredig(near, 30, k === 2); S.mission.markNest = near.id; }
    },
    goals: [
      { kind: 'built', type: 'sunder', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Mega</b> (<kbd>5</kbd>) → <b>Sundering Ray</b> (<kbd>Y</kbd>) near your base. Then <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='sunder'], #sh-layroad" },
      { kind: 'rayPower', n: 1, text: 'Power the Ray with 2 Generators', at: 'sunder',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && BDEFS[b.type].sunder && megaGens(b, SUNDER.reach).length >= SUNDER.gens).length,
        hint: '<b>Make</b> (<kbd>B</kbd> <kbd>2</kbd>) → <b>Generator</b> (<kbd>G</kbd>), two within 4 tiles of the Ray. A Tanker brings Fuel.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='generator']" },
      { kind: 'deepStruck', n: 1, text: 'Strike the Deep over the marked nest', at: 'sunder',
        count: (P, S) => { const N = getE(S.mission && S.mission.markNest); return N && !N.dead && N.sQuiet ? 1 : N && N.dead ? 1 : 0; },
        focus: (S) => getE(S.mission && S.mission.markNest) || null,
        hint: 'Tap the Ray → <b>Strike the Deep</b> (<kbd>F</kbd>), tap the ringed nest, then <b>Strike</b>. Do it by day.',
        ui: '#sh-sdeep' },
      { kind: 'rayDawn', n: 1, text: 'Keep the Ray standing until dawn', at: 'sunder',
        count: (P, S) => S.buildings.some((b) => !b.dead && b.built && b.owner === 0 && BDEFS[b.type].sunder && b.sLure && murmurNights(S.time) >= b.sLure && !murmurNight(S.time)) ? 1 : 0,
        hint: 'The Murmur attack the Ray tonight: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by it, and a <b>Pulse Turret</b>.',
        ui: '#btn-attack, #ar-hold' },
    ],
  },
  // The Harrow: the biggest of the Murmur comes up out of the ground and walks at the colony; an army gathered in its
  // way, spread out, with the heavy weapons that hurt it, brings it down before it reaches the Generators.
  {
    id: 'harrowhunt', name: 'The Harrow', chapter: 'First Contact',
    brief: 'Ground radar: one return, very large, rising. Gather your army in its path, destroy it, and keep both Generators standing.',
    intro: [
      'The <b>Harrow</b> is the biggest of the Murmur, bigger than your Command Base. It walks straight toward your Generators.',
      'Small arms (warbots, Bulwarks, turrets) do a quarter of their damage to it. <b>Railgunners</b> and <b>Torches</b> do it all.',
      'Every few seconds it <b>slams</b> the ground. Robots within 3 tiles are stunned, and Walls and roads there are destroyed. Spread out.',
      'Scuttlers ride on its back and drop off when it slams, and a pack comes with it. Fight it in the open, in front of your walls.',
    ],
    mode: 'colony', seed: 5531, size: 1, rough: 1, rich: 3, biome: 'desert', war: true, murmur: 'active', limit: [0, 0, 25],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 5);
      const P = S.players[0], L = getE(P.lander);
      // (the Generators on the far side of the base from the nest it comes out of)
      const nest = harrowNest(L.x + 0.5, L.y + 0.5), a = nest ? datan2(L.y - nest.y, L.x - nest.x) : 0;
      for (const g of ['generator', 'generator']) preBuild(0, g, Math.round(L.x + dcos(a) * 5), Math.round(L.y + dsin(a) * 5), { road: true, stock: { fuel: 6 } });
      const army = { warbot: mPick([14, 12, 10], diff), bulwark: 3, railgunner: mPick([8, 7, 6], diff), torch: 2 };
      for (const type in army) for (let k = 0; k < army[type]; k++) { enterBuilding(addBot(0, type, L.x, L.y), L); }
      P.stats.startBots = P.stats.bots;
      L.stock.ammo = 60; L.stock.crystal += 20; L.stock.fuel += 20;
      // It comes up out of the nest nearest the colony, a few minutes in (sooner the harder).
      S.mission.harrowAt = mPick([240, 180, 150], diff);
    },
    goals: [
      { kind: 'harrowFlag', n: 12, text: 'Gather {n} robots on a Hold ground flag',
        count: (P, S) => Math.max(0, ...S.rallies.filter((r) => r.owner === 0).map((r) => rallyMembers(r.id).length)),
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) on open ground out past your base.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'harrowDown', n: 1, text: 'Destroy the Harrow',
        count: (P, S) => (S.mur && S.mur.slain && S.mur.slain.harrow) || 0,
        focus: (S) => S.bots.find((u) => !u.dead && u.type === 'harrow') || null,
        hint: 'Move the flag into its path. Spread out; <b>Railgunners</b> and <b>Torches</b> hit it hardest.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'gensStand', n: 2, text: 'Keep both Generators standing until it\'s destroyed', hold: true,
        count: (P, S) => (S.mur && S.mur.slain && S.mur.slain.harrow ? S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'generator').length : 0),
        hint: 'It attacks your power first. Keep the fight away from the <b>Generators</b>.',
        ui: '#btn-attack' },
    ],
  },
  // The Lantern: Horde's one flier, met alone. Flak Guns by the power before it comes, then bring it down.
  {
    id: 'lantern', name: 'The Lantern', chapter: 'First Contact',
    brief: 'Air radar: one return, no engine. It is heading for your power. Build Flak Guns by your Generators and Fuel Station, and shoot it down.',
    intro: [
      'The <b>Lantern</b> is the one Murmur that flies. Walls and cliffs don\'t stop it. In other games it comes only in <b>Horde</b>, on Commander and Warlord waves.',
      'It flies to a Generator or Fuel Station, drains it for 20 seconds, then moves on to the next. With no power left it attacks your Command Base.',
      'Only <b>Flak Guns</b> can hit it in the air. Pulse Turrets, Minigun Nests and Mortar Pits can\'t hit it at all.',
      'While it drains it hangs low, and warbots beside it can shoot it too.',
      'Three Flak Guns together kill it in about 10 seconds. One takes about 30.',
    ],
    mode: 'colony', seed: 5531, size: 1, rough: 1, rich: 3, biome: 'desert', war: true, murmur: 'quiet', limit: [0, 0, 25],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 5);
      const P = S.players[0], L = getE(P.lander);
      for (const g of [-5, 5]) preBuild(0, 'generator', L.x + g, L.y + 1, { road: true, stock: { fuel: 6 } });
      L.stock.ammo = 40; L.stock.cement += 20; L.stock.alloy += 20; L.stock.fuel += 10;
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      P.stats.startBots = P.stats.bots;
      S.mission.lanternAt = mPick([420, 330, 270], diff); // (when it comes)
    },
    goals: [
      { kind: 'lanternFlak', n: 2, text: 'Build {n} Flak Guns by your Generators and Fuel Station',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'flak' && S.buildings.some((e) => !e.dead && e.owner === 0 && (e.type === 'generator' || e.type === 'charger') && dist2(e.x, e.y, b.x, b.y) <= 25)).length,
        hint: '<b>Defend</b> → <b>Flak Gun</b> (<kbd>F</kbd>), within 5 tiles of the power. Haulers bring its Ammo.',
        ui: '#build-tabs [data-g=\'defend\'], .bcard[data-t=\'flak\']' },
      { kind: 'lanternDown', n: 1, text: 'Destroy the Lantern',
        count: (P, S) => (S.mur && S.mur.slain && S.mur.slain.lantern) || 0,
        focus: (S) => S.bots.find((u) => !u.dead && u.type === 'lantern') || null,
        hint: 'While it drains a building, send warbots there too: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>).',
        ui: '#btn-attack, #ar-hold' },
    ],
  },
  // Chapter 8, War. Ammo and repairs, siege robots and missiles, the nuclear race and a final assault.
  {
    id: 'supply', name: 'Supply Lines', chapter: 'War',
    brief: 'Warbots can\'t fight without Ammo. Keep them supplied, repair the damaged ones and capture the rival base.',
    intro: [
      'An <b>Ammo Plant</b> makes Ammo from Alloy and Cement (5 shots each; a reload fills a warbot up). Haulers stock your Outposts.',
      'Your <b>Command Base</b> holds no Ammo of its own unless you ask: its guards reload from what is there, and get it first if they run low. <b>Keep Ammo here</b> on its panel holds some for them.',
      'A <b>Repair Station</b> repairs damaged robots with Alloy, three at a time.',
      'A <b>Barracks</b> (Defend tab) holds 25 warbots: no guns, no land, cheap. Near the front it can be the <b>rally point</b>, where new warbots gather. As your front advances, <b>Move</b> it up (<kbd>M</kbd>, free) rather than build another.',
      'An Outpost\'s <b>Supply orders</b> stock it with Ammo before the fight.',
      '<b>Select garrison</b> (<kbd>S</kbd>) on a garrison\'s panel selects every warbot stationed there, inside and out: then give them orders. <kbd>Shift</kbd>+right-click queues orders one after another; <kbd>Shift</kbd>+<kbd>H</kbd> (<b>Hold</b>) keeps them where they are.',
      '<b>Army</b> → <b>Hold ground</b> sets a flag. Warbots at it destroy enemy roads nearby, and attack a building beside it.',
      'Warbots that fight in the open earn <b>experience</b> (gun slots earn none) and rank up: <b>Veteran</b>, <b>Elite</b>, <b>Ace</b> (gold chevrons by the health bar). Each rank has more health and fires faster, so bring damaged veterans back for repairs.',
      'Their base can only be captured once your other goals are met.',
    ],
    mode: 'versus', seed: 7707, size: 1, rough: 2, rich: 3, biome: 'jungle', shape: 0, style: 'balanced',
    rival: ['easy', 'medium', 'normal'], limit: [0, 0, 40],
    setup(S) {
      kit(S, KIT8, 4); // (the colony so far: with the Bio Farm for Fuel, as in First Contact)
      // An Outpost out towards the rival, joined by road (the rally point's first home).
      const L = getE(S.players[0].lander), s = aiFindSpot(0, 'outpost', L);
      if (s) preBuild(0, 'outpost', s.x, s.y, { road: true });
      computeTerritory();
      // The warbots landed with their magazines low.
      for (const u of S.bots) if (u.type === 'warbot' && u.owner === 0) u.ammo = 4;
    },
    goals: [
      { kind: 'made', good: 'ammo', n: [15, 25, 35],
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Ammo Plant</b> (<kbd>I</kbd>). It stops at 24 Ammo: tap it → Stock limit <b>+</b>.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='armory'], #goods .res-chip[data-g='ammo']" },
      { kind: 'built', type: 'repair', n: 1,
        hint: '<b>Build</b> → <b>Defend</b> (<kbd>4</kbd>) → <b>Repair Station</b> (<kbd>R</kbd>): damaged robots go to it by themselves.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='repair']" },
      { kind: 'built', type: 'barracks', n: 1,
        hint: '<b>Build</b> → <b>Defend</b> (<kbd>4</kbd>) → <b>Barracks</b> (<kbd>C</kbd>) near the Outpost: room for 25 warbots. No guns, no land.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='barracks']" },
      { kind: 'rallyPoint', n: 1, text: 'Set a rally point for new warbots', at: 'barracks',
        count: (P) => (P.rallyPost && rallyPostOf(0) ? 1 : 0),
        hint: 'Tap your Barracks (or Outpost) → <b>Make this the rally point for new warbots</b>: the army gathers there.',
        ui: '#sh-rallypost' },
      // (Select garrison, Dec 7 2026: every warbot stationed at a garrison picked from its panel, then ordered out.)
      { kind: 'garSent', n: 1, text: 'Select a garrison and send it out', at: 'barracks',
        count: (P) => (P.stats.garSent ? 1 : 0),
        hint: 'Tap your Barracks or Outpost → <b>Select garrison</b> (<kbd>S</kbd>), then right-click open ground to send it there.',
        ui: '#sh-selgar' },
      // (Shift-queued orders, Dec 7 2026: "attack this then this then go here": orderQueue in sim.js.)
      { kind: 'queued', n: 1, text: 'Queue orders for warbots with Shift',
        count: (P) => (P.stats.queued ? 1 : 0),
        hint: 'Select warbots, hold <kbd>Shift</kbd>, right-click a rival building, then open ground: they do them in turn.',
        ui: '#sel-status' },
      // (Hold, Dec 11 2026: selected warbots stay where they stand and fire at what comes in reach: orderStand in sim.js.)
      { kind: 'held', n: 1, text: 'Make warbots hold their ground',
        count: (P) => (P.stats.held ? 1 : 0),
        hint: 'Select warbots out on the map, then <kbd>Shift</kbd>+<kbd>H</kbd> (<b>Hold</b>): they stay put and fire at what comes near.',
        ui: '#sel-hold' },
      { kind: 'garrisonOrder', n: 1, text: 'Stock an Outpost with Ammo', at: 'outpost',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && garrisonKeep(b) && b.keep && b.keep.ammo > 0).length,
        hint: 'Tap your Outpost → <b>Supply orders</b>: <b>+4</b> on Ammo. Haulers stock it before the fight.',
        ui: "#sh-keep .keep-cell[data-g='ammo'] [data-d='4']" },
      { kind: 'landerAmmo', n: 1, text: 'Hold Ammo at your Command Base for its guards', at: 'lander',
        count: (P, S) => { const L = getE(P.lander); return L && landerAmmoKeep(L) > 0 ? 1 : 0; },
        hint: 'Tap your Command Base → <b>Keep Ammo here</b>: <b>+5</b>. Haulers bring it, and nothing else takes it.',
        ui: "#sh-ammokeep [data-d='5']" },
      // (Veterans, Dec 17 2026: army robots rank up by fighting, VET in defs.js.)
      { kind: 'veteran', n: 1, text: 'Get a warbot to the rank of Veteran',
        count: (P) => P.stats.vets1 || 0,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Attack</b> the rival\'s robots: one that deals enough damage makes <b>Veteran</b> (a gold chevron).',
        ui: '#btn-attack, #ar-attack' },
      { kind: 'recallSel', n: 1, text: 'Call back just one warbot from the field',
        count: (P) => P.stats.recalledSel || 0,
        hint: 'Click a damaged warbot in the field (or box a few), then <b>C</b>: only those go back to base.',
        ui: '#sh-recall' },
      { kind: 'capture',
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by their roads to raid. To take their base: <b>All</b> (<kbd>4</kbd>) → <b>Hold ground</b> right beside it.',
        ui: '#btn-attack, #ar-nall, #ar-hold' },
    ],
  },
  // Fog of war (FOG in js/sim.js): scout, find what the rival has, take its base.
  {
    id: 'darkmap', name: 'Into the Dark', chapter: 'War',
    brief: 'You see only the ground around your own robots and buildings. Scout the map, find the rival\'s buildings and capture its base.',
    intro: [
      '<b>Fog of war</b> is on. Ground you have never seen is black. Ground you have seen but don\'t see now is dim.',
      'Enemy robots show only while something of yours sees them. An enemy building stays on your map once you have found it.',
      'Robots see 9 tiles, buildings 8, your Command Base 14. Every gun sees farther than it shoots.',
      'Everyone knows where the Command Bases are: they show on the small map. The rival can\'t see through the dark either.',
      'For your own games it is a switch: Custom Game → <b>Advanced</b> → <b>Murmur, night and storms</b>.',
    ],
    mode: 'versus', seed: 20103, size: 0, rough: 1, rich: 3, biome: 'desert', players: 2, style: 'balanced', fog: true,
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 25],
    setup(S) {
      const L = getE(S.players[0].lander), R = getE(S.players[1].lander), W = S.W, H = S.H;
      preBuild(1, 'outpost', Math.floor(W / 2) - 5, Math.floor((H / 2 + R.y) / 2), { reach: 8 });
      preBuild(1, 'outpost', Math.floor(W / 2) + 5, Math.floor((H / 2 + R.y) / 2), { reach: 8 });
      kit(S, KIT8, 6);
      preBuild(0, 'armory', L.x - 3, L.y - 3, { road: true });
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      L.stock.ammo = (L.stock.ammo || 0) + 20;
      S.players[0].stats.startBots = S.players[0].stats.bots;
      computeTerritory();
    },
    goals: [
      { kind: 'scouted', n: [55, 65, 75], text: 'See {n}% of the map',
        count: () => fogShare(0),
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>2</b> (<kbd>1</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>), then click in the dark: two warbots go.',
        ui: '#btn-attack, #ar-n2, #ar-hold' },
      { kind: 'foundBlds', n: [2, 3, 4], text: 'Find {n} of the rival\'s buildings',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 1 && b.type !== 'lander' && fogKnows(0, b)).length,
        hint: 'Send a warbot toward the red square on the small map. What it finds stays on your map.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'capture',
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>All</b> (<kbd>4</kbd>) → <b>Attack</b> (<kbd>Q</kbd>) → their Command Base. Armor gone, hold it 15 s.',
        ui: '#btn-attack, #ar-nall, #ar-attack' },
    ],
  },
  // Army Groups (sim.js): a standing army with its own order, kept up to strength by the Bot Foundry.
  {
    id: 'standing', name: 'Standing Orders', chapter: 'War',
    brief: 'Give your warbots standing orders so they fight without you. The Bot Foundry replaces losses, and the Refit Works upgrades them.',
    intro: [
      'An <b>army</b> is a group of robots with a number, a color and one job. Up to 6, on cards at the top right.',
      'Select warbots, then <b>New army</b> at the top right. <b>Add</b> on a card puts the robots you have selected in that army.',
      'Click a card to select its army, again to go there. <kbd>F</kbd> steps through them; <kbd>F</kbd> then <kbd>1</kbd>–<kbd>6</kbd> goes straight to one.',
      'A <b>commander</b> runs an army for you: <b>Assign a commander</b> on its card, pick a goal, then click on the map.',
      '<b>Defend a front</b> holds your border; <b>Push to a line</b> moves the army up to a line you draw. <b>Goal</b> on the card changes it.',
      '<b>Push at a target</b> takes one building or spot: click it, or hold and drag from the army to draw the way. The map says about how many robots to send. <b>Harass</b> raids a colony in small packs.',
      'Short of robots, a commander asks: <b>Send</b> or <b>Ignore</b>, on its message and under its card.',
      'Give a few of its robots (up to half) an order of your own: they leave the army and the rest carry on. <b>Bring back</b> on its card returns them.',
      'Orders without a commander are in the army\'s panel: right-click or hold its card.',
      'Orders: <b>Hold</b>, <b>Defend area</b>, <b>Patrol</b>, <b>Attack</b>, <b>Follow</b>, <b>Raid</b>. Your own order pauses it: <b>Resume</b> on its card.',
      '<b>Raid</b> attacks the enemy\'s economy in an area (roads and track too). It avoids their guns, and pulls back when losses are high.',
      '<b>Behaviors</b> in the panel: when they pull out for repairs, how they reload, how far they chase.',
      'New warbots fill armies under their target size, in batches; the rest are in no army, on the last lines of the column. <kbd>Tab</kbd>: the command view.',
      'Each commander\'s order is drawn on the map in its army\'s color: a line with teeth where it holds, a broad arrow where it is going. <kbd>Shift</kbd>+<kbd>Q</kbd> hides and shows them.',
      'A <b>Refit Works</b> (Defend tab) refits one kind of robot at a time, Mk II and up: every one you have, and every one built after.',
    ],
    // (refit: the Refit Works, which missions otherwise leave out: refitOn. Free play has it only with Upgrades on Full.)
    mode: 'versus', seed: 7713, size: 1, rough: 1, rich: 3, biome: 'savanna', shape: 0, style: 'balanced', refit: true,
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 0],
    setup(S) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with Supply Lines' Ammo Plant)
      const L = getE(S.players[0].lander);
      L.stock.alloy += 12; L.stock.chip += 12; // (for a few more warbots)
      // and the Refit Works and the Warbots' Mk II (BDEFS.works.cost, REFIT_COST[0]), with a little over
      L.stock.cement += 10; L.stock.alloy += 14; L.stock.chip += 8; L.stock.crystal = (L.stock.crystal || 0) + 6;
      computeTerritory();
    },
    goals: [
      { kind: 'agroup', n: 1, text: 'Make an army',
        count: (P, S) => (S.agroups || []).filter((g) => g.owner === 0).length,
        hint: 'Press <kbd>F</kbd> to select your warbots, then <b>New army</b> at the top right.',
        ui: '#agcards [data-a="selnew"], #agcards [data-a="lnew"], #sel-agroup, #ag-new-sel, #ar-agnew' },
      { kind: 'agcmd', n: 1, text: 'Give a commander a front to defend',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && cmdOn(g) && (g.ord.goal === 'front' || g.ord.goal === 'line')) ? 1 : 0),
        hint: '<b>Assign a commander</b> on its card → <b>Defend a front</b>, click the border you want kept, then <b>Done</b>.',
        ui: '#agcards [data-a="cmd"], #cmd-front, #banner-ok' },
      { kind: 'agadv', n: 1, text: 'Have a commander push to a line',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && cmdOn(g) && g.ord.goal === 'adv') ? 1 : 0),
        hint: '<b>Goal</b> on a commander\'s card → <b>Push to a line</b>, click 2 to 5 points across the ground ahead, then <b>Done</b>.',
        ui: '#agcards [data-a="cmd"], #cmd-adv, #banner-ok' },
      { kind: 'agharass', n: 1, text: 'Set a commander to harass the rival',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && cmdOn(g) && g.ord.goal === 'harass') ? 1 : 0),
        hint: '<b>Goal</b> on a commander\'s card → <b>Harass</b>, then any building of the rival\'s. If it asks for robots, press <b>Send</b>.',
        ui: '#agcards [data-a="cmd"], #cmd-harass, #agcards [data-ask="send"]' },
      { kind: 'agfall', n: 1, text: 'Have a commander fall back to a line',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && cmdOn(g) && g.ord.fb) ? 1 : 0),
        hint: '<b>Goal</b> on a commander\'s card → <b>Fall back to a line</b>, click 2 to 5 points behind the army, then <b>Done</b>.',
        ui: '#agcards [data-a="cmd"], #cmd-fall, #banner-ok' },
      { kind: 'agescort', n: 1, text: 'Have a commander guard a road',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && cmdOn(g) && g.ord.goal === 'escort') ? 1 : 0),
        hint: '<b>Goal</b> on a commander\'s card → <b>Escort</b>, click one of your roads, then <b>Done</b>.',
        ui: '#agcards [data-a="cmd"], #cmd-escort, #banner-ok' },
      { kind: 'agarea', n: 1, text: 'Have a commander defend an area',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && cmdOn(g) && g.ord.goal === 'area') ? 1 : 0),
        hint: '<b>Goal</b> on a commander\'s card → <b>Defend an area</b>. Click the middle, then the edge. Or drag around it.',
        ui: '#agcards [data-a="cmd"], #cmd-area' },
      { kind: 'agpatrol', n: 1, text: 'Put an army on Patrol',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && g.ord.k === 'patrol') ? 1 : 0),
        hint: 'Right-click or hold its card → <b>Patrol</b> (<kbd>P</kbd>), tap 2 or 3 points, then <b>Done</b>. (Its commander goes: you run it now.)',
        ui: '#agcards .agcard, #ag-order-patrol, #banner-ok' },
      { kind: 'agraid', n: 1, text: 'Send an army on a Raid',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && g.ord.k === 'raid') ? 1 : 0),
        hint: 'In its panel <b>Raid</b> (<kbd>R</kbd>), then tap the rival\'s ground: its Haulers, mines, Depots, roads and track.',
        ui: '#agcards .agcard, #ag-order-raid' },
      { kind: 'agbeh', n: 1, text: 'Set an army\'s behavior',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && g.beh && ['ret', 'rel', 'st'].some((k) => g.beh[k] !== AGROUP.beh[k])) ? 1 : 0),
        hint: 'In its panel set <b>Retreat when weak</b> to <b>50%</b>, or a <b>Stance</b>: Aggressive or Hold fire.',
        ui: '#ag-ret-50, #ag-st-agg, #ag-st-hold' },
      { kind: 'frontsent', n: 1, text: 'Send all your robots at one place',
        count: (P) => P.stats.frontSent || 0,
        hint: 'Look at warbots of yours out in the field, press <kbd>;</kbd> to select all of them there, then right-click a spot.',
        ui: '#agcards [data-a="lsel"]' },
      { kind: 'agrally', n: 1, text: 'Make an army the rally point for new robots',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && g.reinf) ? 1 : 0),
        hint: 'Click <b>Rally</b> on an army\'s card. New warbots join it and go to where it is.',
        ui: '#agcards [data-a="newb"], #ag-reinf-1' },
      { kind: 'agjoin', n: [2, 2, 3], text: ['A new warbot joins an army', '{n} new warbots join an army'], at: 'foundry',
        count: (P) => P.stats.agJoined || 0,
        hint: 'Turn on <b>Rally</b> on an army\'s card, then Bot Foundry → <b>Order bots</b>: Warbots <b>+1</b>.',
        ui: "#sh-orders .order-row[data-k='warbot'] [data-d='1']" },
      // (The Refit Works, Upgrades phase 5: its one mission goal. The Works' list makes the Refit buttons: refitListHTML.)
      { kind: 'built', type: 'works', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Refit Works</b> (<kbd>E</kbd>): a Worker runs it.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='works']" },
      { kind: 'refitted', n: 1, text: 'Refit your Warbots to Mk II', at: 'works',
        count: (P) => (P.refits && P.refits.warbot) || 0,
        hint: 'Tap the Refit Works → <b>Refit</b> by <b>Warbots → Mk II</b>: a Worker fits it in 75 s, for every Warbot.',
        ui: "#sh-refit button[data-refit='warbot']" },
    ],
  },
  // Troop Carriers (sim.js "Troop Carriers", the owner's design of Dec 1 2026): a Barracks' vehicle bay, and an Army
  // Group that rides them on a long march, on its own, and is let out short of the danger.
  {
    id: 'motorpool', name: 'Motor Pool', chapter: 'War',
    brief: 'The front is far away, and walking there is slow. Order Troop Carriers at your Barracks so your army can ride.',
    intro: [
      'A <b>Barracks</b> has a <b>vehicle bay</b>: tap it and order <b>Troop Carriers</b> there, three at most. Haulers bring the parts.',
      'A carrier seats 8 army robots and runs about twice their pace on a road.',
      'You don\'t drive them: give an <b>army</b> a far order and, when riding is clearly quicker, free carriers drive out for it.',
      'They drive it as near as is safe, let it out before they reach enemy guns and warbots, and go back. It walks the rest.',
      'By hand too: select warbots, right-click a carrier out on the map, then right-click (its panel open) where to take them.',
      'Workers ride too: off to a far job they take one if it\'s quicker (after the train), or load them by hand.',
      'A group\'s panel has <b>Ride carriers</b>: Off, and it always walks.',
    ],
    mode: 'versus', seed: 7714, size: 1, rough: 1, rich: 3, biome: 'savanna', shape: 1, style: 'balanced',
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 0],
    setup(S) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with Supply Lines' Ammo Plant)
      const L = getE(S.players[0].lander), E = getE(S.players[1].lander);
      L.stock.alloy += 12; L.stock.chip += 12; L.stock.fuel += 10;
      // A Barracks by the base, and a road out from it two thirds of the way up the valley (the long march).
      const s = aiFindSpot(0, 'barracks', L), bar = s ? preBuild(0, 'barracks', s.x, s.y, { road: true, reach: 3 }) : null;
      const from = bar || L, d = dist(from.x, from.y, E.x, E.y), far = Math.round(d * 0.66);
      const to = agSpot(Math.round(from.x + ((E.x - from.x) * far) / d), Math.round(from.y + ((E.y - from.y) * far) / d));
      const way = to ? findPath(from.x, from.y, to[0], to[1], undefined, {}) : null;
      for (const t of way || []) if (!S.bAt[t] && S.terrain[t] === T_GROUND && !S.res[t]) { S.road[t] = 1; S.pave[t] = 1; S.wown[t] = 0; markDirty(t % S.W, (t / S.W) | 0); }
      S.roadVer = (S.roadVer || 0) + 1;
      // An army waiting at home: warbots and a few Bulwarks (the slow ones set the walking pace).
      for (let k = 0; k < 12; k++) enterBuilding(addBot(0, k % 4 === 3 ? 'bulwark' : 'warbot', L.x, L.y), L);
      computeTerritory();
    },
    goals: [
      { kind: 'carrier', n: 1, text: 'Order a Troop Carrier', at: 'barracks',
        count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'carrier').length,
        hint: 'Tap your <b>Barracks</b> → <b>Vehicle bay</b>: Troop Carriers <b>+1</b>. Haulers bring 3 Alloy and 3 Chips.',
        ui: "#sh-yard .yard-row[data-k='carrier'] [data-d='1']" },
      { kind: 'agroup', n: 1, text: 'Make an army',
        count: (P, S) => (S.agroups || []).filter((g) => g.owner === 0).length,
        hint: 'Select warbots, then <b>New army</b> above the cards at the top right.',
        ui: '#agcards [data-a="selnew"], #agcards [data-a="lnew"], #sel-agroup, #ag-new-sel, #ar-agnew' },
      { kind: 'rode', n: 8, text: '8 robots ride a Troop Carrier',
        count: (P) => P.stats.rode || 0,
        hint: 'Right-click its card → <b>Attack</b> (<kbd>Q</kbd>), tap the road\'s far end, <b>Done</b>. Carriers come for it.',
        ui: '#agcards .agcard, #ag-order-attack, #banner-ok' },
      { kind: 'tcHand', n: 1, text: 'Drive a Troop Carrier by hand',
        count: (P) => P.stats.tcHand || 0,
        hint: 'Tap a carrier → <b>Fill with warbots</b> (<kbd>Q</kbd>), then <b>Drive somewhere</b> (<kbd>G</kbd>) and tap a spot.',
        ui: '#sh-tcarmy, #sh-tcgo' },
      { kind: 'tcWk', n: 1, text: 'Give a Worker a ride',
        count: (P) => P.stats.tcWk || 0,
        hint: `Tap a carrier → <b>Take Workers aboard</b> (Workers within ${TROOP.reach} tiles of it), then <b>Drive somewhere</b>.`,
        ui: '#sh-tcwk' },
    ],
  },
  // Titanium, Plate and Machine Parts (js/titanium.js, js/plate.js, js/parts.js). The two deposits lie a third of the way to the
  // rival, under one of its Outposts.
  {
    id: 'titanium', name: 'Titanium', chapter: 'War',
    brief: 'The survey kept a little Titanium back for the arks. A rival Outpost stands on it. Take the spot, put Plate on your warbots and run factories without Workers.',
    intro: [
      '<b>Titanium</b> is rare: broad slabs of pale silver, in a few rich spots far from any Command Base (on the minimap, a silver dot in a dark ring). It is never for sale.',
      'An <b>Ore Mine</b> within 4 tiles digs it, slowly, one Mine to a deposit. On enemy land the Mine stops, so hold the spot.',
      'A <b>Plate Mill</b> makes <b>Plate</b> from Alloy and Titanium: armor that takes the first 6 damage a warbot gets, then is gone.',
      'Warbots resting out in the open within 25 tiles of your Command Base, a Depot or a Barracks go and put Plate on by themselves. Those waiting in the Command Base put it on as you send them out; guards inside a fort wear none.',
      'A <b>Machine Shop</b> makes <b>Machine Parts</b> from Chips and Titanium. A mine or factory with them runs with no Worker.',
      'There is never enough Titanium for everything. <b>High</b> priority on the Mill or the Shop says which gets it first.',
      'In free play all this is a switch in Custom Game, <b>Titanium</b>, off unless you turn it on; the two buildings open at 12:00 there.',
      'Titanium also builds the <b>Ironback</b>, a siege tank that climbs cliffs: the next mission.',
    ],
    mode: 'versus', seed: 7718, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, style: 'balanced', advanced: true,
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 0],
    layout(m, W) {
      const b = m.bases[0], x = b.x + 11, y = b.y - 13;
      // (No Ore within reach of a Mine at the Titanium: TITANIUM.ore, as tiPlace keeps it.)
      mapTiles(m, W, x, y, TITANIUM.ore, (t) => { if (m.res[t] === R_ORE) { m.res[t] = 0; m.amt[t] = 0; } });
      for (const [i, j] of [[x, y], [x + 1, y + 1]]) { const t = j * W + i; m.res[t] = R_TITANIUM; m.amt[t] = TITANIUM.mid.amount; m.grow[t] = 1; m.fert[t] = 0; }
    },
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 5); // (the colony so far, with Supply Lines' Ammo Plant)
      const L = getE(S.players[0].lander);
      // The Plate Mill, the Machine Shop and two Mines, with a road out to them.
      L.stock.cement += 34; L.stock.alloy += 24; L.stock.chip += 12;
      for (let k = 0; k < 8; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
      // The rival's Outpost, 3 tiles past the Titanium, with a few guards (out there it couldn't place one itself: preBuild asks).
      const at = agSpot(L.x + 12, L.y - 16), o = at && addBuilding(1, 'outpost', at[0], at[1], true);
      if (o) for (let k = 0; k < mPick([2, 3, 4], diff); k++) enterBuilding(addBot(1, 'warbot', o.x, o.y), o);
      S.players[1].stats.startBots = S.players[1].stats.bots;
      computeTerritory();
    },
    goals: [
      { kind: 'tiland', n: 1, text: 'Take the Titanium',
        count: (P, S) => { for (let t = 0, N = S.W * S.H; t < N; t++) if (S.res[t] === R_TITANIUM && S.owner[t] === 0) return 1; return 0; },
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>All</b> (<kbd>4</kbd>) → <b>Attack</b> (<kbd>Q</kbd>), then the red Outpost by the silver slabs. Its land comes with it.',
        ui: '#btn-attack, #ar-nall, #ar-attack' },
      { kind: 'made', good: 'titanium', n: [6, 8, 10], text: 'Dig {n} Titanium',
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Ore Mine</b> (<kbd>R</kbd>) within 4 tiles of it, one for each deposit. <b>Lay road</b>.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='mine'], #sh-layroad" },
      { kind: 'built', type: 'platemill', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Plate Mill</b> (<kbd>P</kbd>), by your road. A Worker runs it.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='platemill']" },
      { kind: 'plated', n: 6, text: 'Put Plate on {n} robots', at: 'platemill',
        count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && u.pl > 0).length,
        hint: 'Rest them in the open by your Command Base: <b>Army</b> (<kbd>Q</kbd>) → <b>All</b> → <b>Hold ground</b> (<kbd>G</kbd>). A chest plate shows who has it.',
        ui: '#btn-attack, #ar-nall, #ar-hold' },
      { kind: 'built', type: 'machineshop', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Machine Shop</b> (<kbd>E</kbd>), by your road. A Worker runs it.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='machineshop']" },
      { kind: 'selfrun', n: 3, text: 'Run {n} buildings with no Worker', at: 'machineshop',
        count: (P, S) => (typeof selfRun === 'function' ? S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && selfRun(b)).length : 0),
        hint: 'Six Machine Parts are enough for two: the Shop\'s panel lists them. On <b>High</b> it gets Titanium first.',
        ui: "#sh-prio [data-v='high']" },
    ],
  },
  // The Ironback (js/juggernaut.js): build one, climb a mesa that has no Ramp, take the Outpost on it.
  {
    id: 'juggernaut', name: 'Ironback', chapter: 'War',
    brief: 'A rival Outpost stands on a mesa with no Ramp. Your warbots can\'t get up there. Build a siege tank that can.',
    intro: [
      'The <b>Ironback</b> is a six-legged siege tank, worth about nine warbots. A <b>Bot Foundry</b> builds it from 8 Alloy, 8 Chips and 16 <b>Titanium</b>.',
      'It <b>climbs cliffs</b>, one level at a time, in about 10 seconds. While it climbs it can\'t fire and takes half as much damage again.',
      'Its heavy gun reaches 5 tiles and hits buildings hardest. Its light guns cover its front and sides, not its back.',
      'It is slow. Two to a colony, and each fills 4 places under the robot limit. It uses Ammo but never recharges.',
      '<b>Railgunners</b>, Missiles, Mortar Pits and Torches up close are the answers to one.',
      'In free play it needs <b>Titanium</b> on (Custom Game), and opens at 12:00.',
    ],
    mode: 'versus', seed: 7718, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, style: 'balanced', advanced: true,
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 0],
    layout(m, W) {
      const b = m.bases[0], lv = m.elev[b.y * W + b.x], x = b.x + 12, y = b.y - 16;
      // The mesa: one level up, cliffs all around it.
      mapTiles(m, W, x, y, 8, (t, i, j) => {
        m.terrain[t] = T_GROUND; m.ramp[t] = 0; m.res[t] = 0; m.amt[t] = 0; m.fert[t] = 0;
        m.elev[t] = dist2(i, j, x, y) <= 33 ? lv + 1 : lv;
      });
    },
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 5);
      const L = getE(S.players[0].lander), J = JUGG.ti * BOTS.juggernaut.parts;
      L.stock.alloy += 14; L.stock.chip += 12; L.stock.titanium = (L.stock.titanium || 0) + J * 3; // (enough for two more if it is lost)
      L.stock.ammo = (L.stock.ammo || 0) + 6;
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
      const x = L.x + 12, y = L.y - 16, o = addBuilding(1, 'outpost', x, y, true);
      for (let k = 0; k < mPick([3, 4, 5], diff); k++) enterBuilding(addBot(1, 'warbot', o.x, o.y), o);
      S.players[1].stats.startBots = S.players[1].stats.bots;
      S.mission.mesa = { x, y, r: 5.7 };
      computeTerritory();
    },
    goals: [
      { kind: 'jugg', n: 1, text: 'Build an Ironback', at: 'foundry',
        count: (P) => (P.madeBots && P.madeBots.juggernaut) || 0,
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Ironback <b>+1</b>. The Titanium is in your Command Base.',
        ui: "#sh-orders .order-row[data-k='juggernaut'] [data-d='1']" },
      { kind: 'climb', n: 1, text: 'Climb the mesa with it',
        count: (P, S) => { const m = S.mission.mesa; return m && S.bots.some((u) => !u.dead && u.owner === 0 && u.type === 'juggernaut' && dist2(u.x, u.y, m.x + 0.5, m.y + 0.5) <= m.r * m.r && S.elev[tIdx(Math.floor(u.x), Math.floor(u.y))] === S.elev[tIdx(m.x, m.y)]) ? 1 : 0; },
        hint: 'Click the Ironback, then <b>right-click</b> the top of the mesa, northeast of your base. It finds its own way up.' },
      { kind: 'mesa', n: 1, text: 'Take the Outpost on the mesa',
        count: (P, S) => { const m = S.mission.mesa; return m && !S.buildings.some((b) => !b.dead && b.owner === 1 && b.type === 'outpost' && b.x === m.x && b.y === m.y) ? 1 : 0; },
        hint: 'Click the Ironback, then <b>right-click</b> the red Outpost. Lost it? Build another: you have Titanium for three.' },
    ],
  },
  // The Earthshaker (the end of js/deep.js): a core fetched, a Core Works, and the machine through a Wall to an Outpost.
  {
    id: 'earthshaker', name: 'Earthshaker', chapter: 'War',
    brief: 'A truck bringing a Harrow\'s core home was destroyed on the way. Fetch the core, build a machine around it, and send it through the rival\'s Wall.',
    intro: [
      'A <b>Harrow</b> killed in <b>the Underway</b> leaves its <b>core</b> where it falls. Only a <b>Freight Truck</b> can carry it. This one lies northwest of your base.',
      'If the truck is destroyed the core drops there. On Commander and above, rivals come for it. So send guards along.',
      'A <b>Core Works</b> (Defend tab) turns the core, 40 Alloy and 20 Chips into an <b>Earthshaker</b> in four minutes.',
      'It <b>slams the ground</b> by itself when enemies are close: every enemy robot within 3 tiles is hurt and can\'t move for 3 seconds. It walks straight through Walls.',
      '<b>Railgunners</b>, Torches, Mortar Pits and Missiles hurt it badly. Small arms do about a third of their damage.',
      'One to a colony. It fills 6 places under the robot limit and fits only through tunnels two tiles wide.',
    ],
    mode: 'versus', seed: 7718, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, style: 'balanced', caves: true,
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 0],
    setup(S, diff) {
      const L = getE(S.players[0].lander), q = SHAKER.parts, e0 = S.elev[tIdx(L.x, L.y)];
      for (const [x, y, r] of [[L.x - 9, L.y - 9, 3], [L.x + 12, L.y - 16, 8]]) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) { // (level ground for the core and for the Outpost)
        const t = inMap(i, j) ? tIdx(i, j) : -1; if (t < 0 || S.bAt[t] || dist2(i, j, x, y) > r * r) continue;
        S.terrain[t] = T_GROUND; S.res[t] = R_NONE; S.amt[t] = 0; S.ramp[t] = 0; S.fert[t] = 0; S.elev[t] = e0; if (S.ford) S.ford[t] = 0;
      }
      terrainChanged();
      kit(S, [...KIT8, 'armory'], 6);
      L.stock.alloy += q.alloy + 14; L.stock.chip += q.chip + 6; L.stock.cement += 24; L.stock.ammo = (L.stock.ammo || 0) + 6;
      const T = addBot(0, 'truck', L.x + 1, L.y + 2); T.bat = 100;
      for (let k = 0; k < 4; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
      const x = L.x + 12, y = L.y - 16, o = addBuilding(1, 'outpost', x, y, true);
      for (let k = 0; k < mPick([4, 6, 8], diff); k++) enterBuilding(addBot(1, 'warbot', o.x, o.y), o);
      for (let k = -4; k <= 4; k++) if (canPlace(1, 'wall', x + k, y + 4, true).ok) addBuilding(1, 'wall', x + k, y + 4, true);
      S.players[1].stats.startBots = S.players[1].stats.bots;
      S.mission.post = { x, y };
      computeTerritory();
    },
    under(S) { const L = getE(S.players[0].lander); ucMake(); coreFall(L.x - 8.5, L.y - 8.5); },
    goals: [
      { kind: 'coreworks', n: 1, text: 'Build a Core Works', at: 'coreworks',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && b.type === 'coreworks' && b.built) || P.stats.shakers ? 1 : 0),
        hint: '<b>Build</b> (<kbd>B</kbd>) → Defend (<kbd>4</kbd>) → <b>Core Works</b> (<kbd>J</kbd>). It is 2 by 2 tiles and needs a road.' },
      { kind: 'core', n: 1, text: 'Bring the core to it',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && b.core) || P.stats.shakers ? 1 : 0),
        hint: 'Click the violet core, northwest of your base → <b>Send a Freight Truck</b>.', ui: '[data-corego]' },
      { kind: 'shaker', n: 1, text: 'Build the Earthshaker', at: 'coreworks', count: (P) => P.stats.shakers || 0,
        hint: 'Haulers bring its 40 Alloy and 20 Chips by themselves. Then it takes four minutes.' },
      { kind: 'wallpost', n: 1, text: 'Take the Outpost behind the Wall',
        count: (P, S) => { const m = S.mission.post; return m && !S.buildings.some((b) => !b.dead && b.owner === 1 && b.type === 'outpost' && b.x === m.x && b.y === m.y) ? 1 : 0; },
        hint: 'Click the Earthshaker, then <b>right-click</b> the red Outpost, northeast of your base.' },
    ],
  },
  {
    id: 'convoy', name: 'Convoy', chapter: 'War',
    brief: 'A Salvager holds the Trade Post and raids every road it can reach. Wreck its convoys, take the Post, and keep your own route running.',
    intro: [
      'Your <b>Trade Terminal</b> is docked at the Trade Post. Only the colony holding the Post trades, and the Salvager holds it.',
      'Armed warbots by its pad for 40 seconds, with none of theirs there, take it. Then set your route: a convoy every 2 minutes.',
      'Convoys can be raided anywhere now, even at the Post. <b>Escort</b> sends two warbots along with each convoy.',
      'The rival runs convoys too, dashed on the minimap. Warbots on a flag by their route, outside its land, attack them.',
      'A destroyed convoy drops its cargo in crates. Your warbots bring them back.',
      'Their Command Base can\'t be taken here: raid the road. Their convoys keep to schedule and never turn back.',
    ],
    mode: 'versus', seed: 7711, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, style: 'raider',
    // (Hard's clock: with the old kit (KIT7) the AI on your side, playing the hints' steps, won at 8:53 to 12:24, so 13
    // minutes left little to spare; five runs of a route every 2 minutes can't be done much before 9. With the Grove
    // Planter it's a harder war: see IDEAS, Convoy.)
    rival: ['easy', 'easy', 'medium', 'medium', 'medium'], limit: [0, 0, 0, 15, 18],
    // (Hard, now Commander: a Medium rival against the 13-minute clock; see IDEAS, Convoy. Warlord has its own values
    // since the balance audit of Nov 22 2026: by mPick it had a Normal rival, Commander's 13 minutes and 7 crates, and
    // the AI on your side with the hints' steps won none of three runs, mostly never wrecking a convoy; with the Medium
    // rival and 16 minutes it won 4 of 5, at 10:43 to 13:28. The goals stay half a step past Commander's.)
    // (The Salvager's convoys press on, convoysPress: out of a besieged Command Base, and past warbots in their way even
    // unescorted. Without it, besieging the rival before wrecking a convoy left the goal with nothing to wreck, and the
    // Easy rival's unescorted convoys turned back from every band on their lane.)
    pressOn: true,
    setup(S) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with Supply Lines' Ammo Plant)
      const L = getE(S.players[0].lander), E = getE(S.players[1].lander);
      L.stock.stone += 60; L.stock.cement += 40; L.stock.alloy += 6;
      // Each side's Terminal docked at the Trade Post, a road out to it and a Road Train to serve it; the rival holds the
      // Post at the start, so its convoys run and there's something to raid, and the player has it to take.
      for (const [p, B] of [[0, L], [1, E]]) {
        const post = S.posts.slice().sort((a, c) => dist2(a.x, a.y, B.x, B.y) - dist2(c.x, c.y, B.x, B.y))[0];
        preBuild(p, 'terminal', post.x, post.y, { reach: 2, road: true });
        enterBuilding(addBot(p, 'roadtrain', B.x, B.y), B);
      }
      for (const post of S.posts) post.hold = 1;
      computeTerritory();
      E.stock.cement += 60;
    },
    goals: [
      { kind: 'convoys', n: 1, text: 'Destroy a rival trade convoy',
        count: (P, S) => S.players.reduce((n, Q) => n + (Q.id !== 0 && Q.stats.convoysLost ? Q.stats.convoysLost : 0), 0),
        // (First, so its hint shows from the start; it says to start the route first, which the runs need.)
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) on the road from their base to the Post.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'post', n: 1, text: 'Capture the Trade Post',
        count: (P) => P.stats.posts || 0,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) right by the Trade Post: 40 s with none of theirs near.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'trades', n: [2, 3, 4], text: ['Make a trade run', 'Make {n} trade runs'], at: 'terminal',
        count: (P) => (P.trade && P.trade.sold) || 0,
        hint: 'Tap the Terminal → a <b>Send</b> good, a <b>Bring back</b> one → <b>Start route</b> (<kbd>G</kbd>).',
        ui: '#sh-tgive, #sh-tget, #sh-tgo' },
      { kind: 'escort', n: 1, text: 'Turn on Escort at the Terminal', at: 'terminal',
        count: (P, S) => (S.buildings.some((b) => !b.dead && b.owner === 0 && BDEFS[b.type].terminal && b.escort) ? 1 : 0),
        hint: 'Tap the Terminal → <b>Escort</b> (<kbd>O</kbd>): two warbots from the nearest garrison ride with each convoy.',
        ui: '#sh-escort' },
      { kind: 'looted', n: [3, 5, 6], text: 'Bring back {n} crates of loot',
        count: (P) => P.stats.looted || 0,
        hint: 'Warbots near crates carry them to a garrison. <b>Hold ground</b> (<kbd>G</kbd>) by the crates to fetch them.',
        ui: '#btn-attack, #ar-hold' },
    ],
  },
  // Sea Lanes (the naval war, Dec 2026: the Destroyer and the Coastal Battery; sim.js "Warships"). Islands against a
  // Salvager (a raider) who lands warbots on your beaches and, from 9 minutes, sends Destroyers of its own (aiNavy).
  {
    id: 'sealanes', name: 'Sea Lanes', chapter: 'War',
    brief: 'A Salvager on another island lands warbots on your beaches. Build warships, protect your ships and defend your shore.',
    intro: [
      'A <b>Destroyer</b> is a warship from your Port\'s shipyard. Its main gun shells ships, robots and buildings within 7 tiles.',
      'Its <b>laser</b> shoots down enemy Missiles and burns aircraft that come near it: keep one by a convoy or a landing.',
      'Select it like warbots and <b>right-click</b>: water to sail there, an enemy to attack it, one of your ships to <b>escort</b> it.',
      'A <b>Coastal Battery</b> on your shore outranges a Destroyer and beats one alone. It takes two or three to break one.',
      'Destroyers rearm with Ammo at a Port, and go there by themselves when damaged, low on Fuel or out of shells.',
    ],
    mode: 'versus', seed: 4471, size: 1, rough: 1, rich: 3, biome: 'jungle', shape: 3, style: 'raider',
    rival: ['easy', 'easy', 'medium', 'medium', 'medium'], limit: [0, 0, 0, 30, 30],
    setup(S) {
      kit(S, [...KIT8, 'armory'], 4);
      const L = getE(S.players[0].lander), E = getE(S.players[1].lander);
      L.stock.alloy += 20; L.stock.chip += 10; L.stock.fuel += 20; L.stock.cement += 30; L.stock.ammo = (L.stock.ammo || 0) + 20;
      // A Port on each home shore (the rival's lands its warbots from it), and a Container Ship of yours to escort.
      const port = preBuild(0, 'port', L.x, L.y, { reach: 30, road: true, stock: { fuel: 4, ammo: 4 } });
      if (port) enterBuilding(addBot(0, 'cargoship', port.x, port.y), port);
      preBuild(1, 'port', E.x, E.y, { reach: 30, road: true, stock: { fuel: 4 } });
      computeTerritory();
    },
    goals: [
      { kind: 'bots', type: 'destroyer', n: 1, at: 'port',
        hint: 'Tap the Port → <b>Shipyard</b>: Destroyers <b>+1</b>. It takes Alloy, Chips and Fuel.',
        ui: "#sh-yard .order-row[data-k='destroyer'] [data-d='1']" },
      { kind: 'navyEscort', n: 1, text: 'Have a Destroyer escort one of your ships', count: (P) => P.stats.navy_escort || 0,
        hint: 'Click the Destroyer (or its panel\'s <b>Select it</b>), then <b>right-click</b> your Container Ship.',
        ui: '#sh-dsel' },
      { kind: 'navyPatrol', n: 1, text: 'Send a Destroyer on patrol', count: (P) => P.stats.navy_patrol || 0,
        hint: 'Tap the Destroyer → <b>Patrol</b> (<kbd>P</kbd>), then tap open water: it sails back and forth.',
        ui: '#sh-dpatrol' },
      { kind: 'built', type: 'coastal', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Coastal Battery</b> (<kbd>H</kbd>) on your shore.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='coastal']" },
      { kind: 'staffs', n: 1, text: 'Give your ships a Sea commander',
        count: (P) => (P.staff && P.staff.s.on && P.staff.s.goal !== 'guard' ? 1 : 0),
        hint: 'Click <b>Sea commander</b> at the right, then <b>Hunt enemy ships</b> or <b>Escort</b>. It leads all your warships.',
        ui: '#agcards [data-k="s"], #st-g-hunt, #st-g-escort' },
      { kind: 'navyKill', n: [1, 1, 1, 2, 2], text: ['Sink a ship or wreck a building from the sea', 'Sink ships or wreck buildings from the sea: {n}'],
        count: (P) => (P.stats.sunk || 0) + (P.stats.navKill || 0),
        hint: 'Select the Destroyer and <b>right-click</b> an enemy ship, or their Port.',
        ui: '#sh-dsel' },
    ],
  },
  {
    id: 'siege', name: 'Siege Breakers', chapter: 'War',
    brief: 'A Warden (a turtle) hides behind Walls, turrets and a Bulwark picket. Break the shields, burn through with Torches and send in missiles.',
    intro: [
      'This rival is a <b>Warden</b> (a turtle): it builds Walls, turrets and Keeps first, then attacks in big pushes.',
      '<b>Torches</b> burn through Walls and can <b>Scorch the earth</b>. Send them with a <b>Bulwark</b> and they can fire from behind its shield if the Wall is in reach.',
      'A <b>Missile Silo</b> reaches 22 tiles: build it toward them. Missiles destroy most buildings, but a Keep must be captured.',
      'Tap a rival building in range → <b>Fire missile</b> (<kbd>F</kbd>) works too.',
      'Its picket stands behind <b>Bulwark</b> shields: <b>Arc Casters</b> wear them down, <b>Skirmishers</b> run around them, <b>Railgunners</b> shoot through them. You don\'t have to take their base in this mission.',
    ],
    mode: 'versus', seed: 2323, size: 1, rough: 1, rich: 3, biome: 'volcanic', shape: 0, style: 'turtle',
    rival: ['easy', 'medium', 'normal'], limit: [0, 0, 45],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with Supply Lines' Ammo Plant; the Bio Farm grows the Fuel that Torches and Missiles burn)
      const L = getE(S.players[0].lander);
      L.stock.alloy += 10; L.stock.chip += 4; L.stock.fuel += 10;
      siegeWorks(S, diff);
      // A picket out in front of its Wall: Bulwarks with warbots behind them, holding a flag (shields to break).
      const R = getE(S.players[1].lander), dx = L.x - R.x, dy = L.y - R.y, d = dhypot(dx, dy) || 1;
      // (14 tiles out, clear of its guns)
      const at = (k) => [Math.round(R.x + (dx / d) * k), Math.round(R.y + (dy / d) * k)];
      const [fx, fy] = at(14);
      const flag = { id: S.nextId++, owner: 1, x: fx + 0.5, y: fy + 0.5 };
      S.rallies.push(flag);
      const pick = [...Array(mPick([1, 2, 2], diff)).fill('bulwark'), ...Array(mPick([2, 3, 4], diff)).fill('warbot')];
      pick.forEach((t, k) => { const u = addBot(1, t, fx - 1 + (k % 3), fy - 1 + Math.floor(k / 3)); u.task = { type: 'hold', rally: flag.id, slot: k }; });
      S.players[1].stats.startBots = S.players[1].stats.bots;
      // (No march or push of its own for the first quarter hour on Normal and Hard: since the doctrine retune of Nov 2026 a
      // Warden pushes once its army outgrows yours, and at ten minutes its push broke the siege before a shield went down.)
      if (diff > 0) S.players[1].nextAttack = 900;
    },
    goals: [
      { kind: 'army', n: [2, 3, 3], text: 'Build Torches and a Bulwark', at: 'foundry',
        // (Torches: one on Settler and Pioneer, two from Colonist up; and a Bulwark.)
        count: (P, S) => Math.min((P.madeBots && P.madeBots.torch) || 0, mPick([1, 2, 2], S.mission.diff)) + Math.min((P.madeBots && P.madeBots.bulwark) || 0, 1),
        hint: 'Tap the Bot Foundry → <b>Order bots</b>: Torches <b>+1</b>, Bulwarks <b>+1</b>. Torches burn Fuel: keep some.',
        ui: "#sh-orders .order-row[data-k='torch'] [data-d='1'], #sh-orders .order-row[data-k='bulwark'] [data-d='1']" },
      // The answers to a Bulwark: an Arc Caster's lightning wears its shield down three times as fast, a Skirmisher runs
      // round it, a Railgunner's slug goes through. (Shields its picket loses to anything count: S.players[1].stats.shieldsDown.)
      { kind: 'shields', n: [1, 2, 3], text: 'Break {n} Bulwark shields', at: 'foundry',
        count: (P, S) => (S.players[1].stats.shieldsDown || 0),
        hint: 'Arc Casters and Torches break shields: Foundry <b>+1</b> each, then <b>Army</b> (<kbd>Q</kbd>) → <b>Attack</b> the picket.',
        ui: "#sh-orders .order-row[data-k='arccaster'] [data-d='1'], #sh-orders .order-row[data-k='skirmisher'] [data-d='1'], #btn-attack, #ar-attack" },
      { kind: 'scorch', n: [2, 3, 4], text: 'Scorch {n} patches of their farmland',
        count: (P) => P.stats.scorchedFoe || 0, // (fertile soil a rival farms, or on its land, burned for good: see scorchSoil)
        hint: 'Tap a Torch (or <b>Army</b> → <b>Select all warbots</b>) → <b>Scorch the earth</b> (<kbd>X</kbd>): their farmland.',
        ui: '#sh-scorch, #sel-scorch, #btn-attack, #ar-select' },
      { kind: 'missiles', n: [2, 2, 3], text: 'Fire {n} missiles', at: 'silo',
        count: (P) => (P.used && P.used.warhead) || 0,
        hint: '<b>Make</b> (<kbd>2</kbd>) → <b>Missile Factory</b> (<kbd>N</kbd>), <b>Defend</b> (<kbd>4</kbd>) → <b>Missile Silo</b> (<kbd>I</kbd>) toward them. Silo → <b>Aim missile</b> (<kbd>F</kbd>).',
        ui: ".bcard[data-t='munitions'], .bcard[data-t='silo'], #sh-aim" },
      { kind: 'staffm', n: 1, text: 'Turn on the Missile commander',
        count: (P) => (P.staff && P.staff.m.on && P.staff.m.aims & STAFF_BIT.guns ? 1 : 0),
        hint: 'Click <b>Missile commander</b> at the right, turn it on and tick <b>Turrets and guns</b>. It fires for you.',
        ui: '#agcards [data-k="m"], #st-on, #st-a-guns' },
      { kind: 'forts', n: [3, 4, 6], text: 'Take out {n} Walls or turrets',
        // (Their Walls, Gates, guns and Keeps taken out by any means, counted as they fall: `forts`, see fortTaken. Your
        // robots shooting, burning or capturing one count, and so does a missile, bomb or nuke that wrecks
        // one: "take out" reads as any means. The goals before this one see that the Torches and Bulwark get built and used.)
        count: (P) => P.stats.forts || 0,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Attack</b> (<kbd>Q</kbd>): tap a Wall or turret. Lead with Bulwark and Torches. Missiles and bombs count.',
        ui: '#btn-attack, #ar-attack' },
    ],
  },
  // The Void Fleet (space expansion, phase 3: SHAPE_PRESETS vfleet), in War after Siege Breakers: a fleet action and a siege
  // in space. A Flagship (a Carrier's tender) and its deck, Line Ships, Gunships in its wing, shields, the Flagship's main
  // battery, a siege of the rival's Point-Defence from beyond its reach, and the Flagship victory, against a rival that only
  // defends itself.
  {
    id: 'voidfleet', name: 'The Void Fleet', chapter: 'War',
    brief: 'Out past the Ring your Carrier has sent down its tender, your Flagship. Build a fleet, break the rival station\'s guns, and bring its Flagship down.',
    intro: [
      '<b>Versus</b>: a rival colony holds the station at the far end. It only defends itself. Red is theirs, blue is yours.',
      'Your <b>Flagship</b> waits off your station. Tap it: its <b>Deck</b> builds Line Ships and Gunships from your stores. Its main battery fires back at enemy ships.',
      'A <b>Line Ship</b> fires broadsides out to 7 tiles, 8 at a building: farther than a Point-Defense Turret reaches. Gunships fly as the Flagship\'s <b>wing</b>.',
      'Capital ships carry a blue <b>shield</b>: it takes every hit first, and recharges once nothing has hit it for 6 seconds.',
      'Destroy the rival Flagship to win. Protect your own: if it is destroyed, the game is over. Alone it can\'t outfight a fleet, so keep escorts by it.',
    ],
    mode: 'versus', seed: 5521, size: 0, rough: 1, rich: 3, biome: 'lunar', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.vfleet),
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 30],
    setup(S, diff) {
      const out = kit(S, [...KIT6, 'launchpad'], 4);
      const L = getE(S.players[0].lander);
      L.stock.alloy += mPick([40, 32, 26], diff); L.stock.chip += mPick([24, 18, 14], diff); L.stock.fuel += 20; L.stock.cement += 10;
      if (out.launchpad) out.launchpad.stock.fuel = 8;
      spaceSetup(S.seed); vfSetup(); // (the drifting rocks, the derelicts and both Flagships: a Versus game's, laid out here)
      // A Point-Defence Turret on the rival's station, on the side toward you (the siege goal), stocked.
      const st = S.vf.st[1], F1 = flagshipOf(1);
      let best = null, bd = Infinity;
      for (let j = st.y0; j <= st.y1; j++) for (let i = st.x0; i <= st.x1; i++) {
        const t = tIdx(i, j);
        if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || S.road[t] || S.owner[t] !== 1) continue;
        const d = Math.abs(i + 0.5 - (F1 ? F1.x : S.W / 2)) + Math.abs(j - (st.y1 - 2));
        if (d < bd) { bd = d; best = [i, j]; }
      }
      if (best) { const pd = addBuilding(1, 'pdturret', best[0], best[1], true); pd.stock.ammo = 4; S.mission.vfPd = pd.id; }
    },
    goals: [
      { kind: 'lineship', text: 'Build a Line Ship on your Flagship\'s deck', count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'line').length,
        focus: (S) => { const u = flagshipOf(0); return u ? { e: u, ui: "[data-fy='line'][data-d='1']" } : null; },
        hint: 'Tap your Flagship → <b>Deck</b>: Line Ships <b>+1</b>. Each round of parts comes up from your stores.',
        ui: "[data-fy='line'][data-d='1']" },
      { kind: 'wing', n: 2, text: 'Fly {n} Gunships in its wing', count: (P, S) => { const F = flagshipOf(0); return F ? wingCraft(F).length : 0; },
        focus: (S) => { const u = flagshipOf(0); return u ? { e: u, ui: "[data-fy='gunship'][data-d='1']" } : null; },
        hint: '<b>Deck</b>: Gunships <b>+1</b>, or a Launch Pad\'s. One not in it: <b>Join the Flagship\'s wing</b>.',
        ui: "[data-fy='gunship'][data-d='1'], #sh-sp-wing" },
      { kind: 'siege', text: 'Destroy the rival station\'s Point-Defense Turret', count: (P, S) => { const b = S.mission.vfPd ? getE(S.mission.vfPd) : null; return S.mission.vfPd && (!b || b.dead) ? 1 : 0; },
        focus: (S) => { const b = S.mission.vfPd ? getE(S.mission.vfPd) : null; return b && !b.dead ? { e: b, ui: '#cap-atk' } : null; },
        hint: 'Line Ship → <b>Attack: tap a target</b>, the turret: it shells it from beyond its reach.',
        ui: '#cap-atk' },
      { kind: 'flagkill', text: 'Destroy the rival Flagship', count: (P, S) => (S.winner === 0 && S.endHow === 'flagship' ? 1 : 0),
        hint: 'Its shield recharges after 6 s without a hit, and its battery fires back: send every Line Ship at once.',
        ui: '#cap-atk' },
    ],
  },
  // The Gray Sound (js/ocean.js) at war, after The Void Fleet: a broken dome raised and its factories mended, warbots hidden
  // in the kelp, Pikes against a dome, and a Command Base under glass, against a rival that only defends itself. (No goal is
  // the squid's: it comes by chance.)
  {
    id: 'greysound', name: 'The Gray Sound', chapter: 'War',
    brief: 'A rival colony holds the far shelf of the Gray Sound, and your outer dome is broken and flooded. Raise its glass, then break theirs.',
    intro: [
      '<b>Versus</b>: this rival only defends itself, but its army grows: order warbots from the start. Red is theirs, blue is yours. Whole glass keeps enemy robots out and stops every shot, in or out.',
      'Your <b>Pressure Dome</b> is broken, and the Ammo Plant and Smelter under it are flooded. Raise the glass for 8 Stone, then your Workers repair the factories for free.',
      'Robots that stand still in <b>hiding kelp</b>, the dark patches, can\'t be seen or aimed at. They hold their fire until an enemy is right beside them.',
      'A <b>Pike</b> is an attack submarine: six torpedoes, 12 off a dome\'s glass each. Eight warbots or three Torches can shoot through a Command Base\'s glass too, if nobody stops them.',
      'A <b>giant squid</b> may rise under a submarine. Turn the submarine\'s <b>Engines off</b> and the squid leaves. If it has grabbed one, torpedoes from nearby Pikes or Torpedo Turrets drive it off.',
    ],
    mode: 'versus', seed: 5541, size: 1, rough: 1, rich: 3, biome: 'seafloor', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.ocean),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 45], // (no level that builds Pikes, AI_SEA.pikes: those raid, passive or not)
    setup(S, diff) {
      kit(S, [...KIT8, 'subpen'], 4);
      const L = getE(S.players[0].lander), pen = S.buildings.find((b) => b.owner === 0 && b.type === 'subpen');
      L.stock.stone += 20; L.stock.cement += 20; L.stock.alloy += mPick([44, 36, 30], diff); L.stock.chip += mPick([36, 30, 26], diff); L.stock.fuel += 20; L.stock.ammo = (L.stock.ammo || 0) + 30;
      if (pen) pen.stock.fuel = SPACE.padFuel;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the pen's Fuel)
      for (let k = 0; k < mPick([8, 6, 4], diff); k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
      // Your outer dome, broken before you took over, with what stood under it flooded. And theirs, whole, on the side toward you.
      const D = seaWorks(S, 0, ['armory', 'smelter']);
      if (D) { D.gl.hp = 0; D.gl.up = 0; seaFloodAll(D); }
      seaWorks(S, 1, ['smelter', 'kiln'], true);
    },
    goals: [
      { kind: 'raise', n: 1, text: 'Raise your broken dome', at: 'pdome',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'pdome' && b.gl && b.gl.up).length,
        hint: 'Tap the <b>Airlock</b> in the middle of your broken dome → <b>Raise the dome</b>: 8 Stone, then a Worker\'s 15 s.',
        ui: '#sh-searaise' },
      { kind: 'mended', n: 2, text: 'Get {n} factories under it working again', at: 'pdome',
        count: (P, S) => seaMade(S),
        hint: 'Tap the Airlock → <b>Repair factories</b>, once the glass is up. It\'s free: 10 s of a Worker each.',
        ui: '#sh-seadry, #sh-seafix' },
      { kind: 'hide', n: [2, 3, 4], text: 'Hide {n} warbots in the kelp',
        count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u) && seaHid(u)).length,
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>): tap the middle of the dark kelp north-east of your base. Tap again to send more.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'glass', n: 1, text: 'Break the glass of a rival dome', at: 'subpen',
        count: (P, S) => S.buildings.filter((b) => !b.dead && b.owner === 1 && b.gl && !b.gl.up).length,
        // (The Pikes' torpedoes against the glass: one alone can't break it whole. Those on their way: the dome they go for.)
        focus: (S) => { const { P, D, ok } = seaVolley(S), u = ok && P.find((v) => !v.task && v.torp > 0); return u ? seaOpen(u, '#sh-sp-gun') : ok ? { e: D, ui: '#sh-sp-gun' } : P.length > 1 ? { e: P[0], ui: `button[data-bot="${P[0].id}"]` } : null; },
        now: (S) => { const { P, ok } = seaVolley(S); return P.length > 1 && !ok ? 'Your Pikes are loading: six torpedoes each. Send them together once they have them, or 20 warbots at the dome.' : ''; },
        hint: '<b>Sub Pen</b> → <b>Yard</b>: Pikes <b>+1</b> twice. <b>Open</b> each → <b>Attack: tap a target</b>, a rival dome. Or send 20 warbots.',
        ui: "#sh-yard .order-row[data-k='pike'] [data-d='1'], #sh-sp-gun" },
      { kind: 'capture',
        // (Select all, not All → Attack: that one takes warbots from your garrisons alone, and leaves the ones in the kelp.)
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Select all warbots</b> (<kbd>F</kbd>), right-click the Command Base. Bring 20 or more, and the Pikes.',
        ui: '#btn-attack, #ar-select' },
    ],
  },
  // Under the Ice (js/ocean-ice.js): warbots under a plate about to fall, a way cut through an ice wall, and the ice brought
  // down on two Mortar Pits, against a rival that only defends itself. (setup: S.mission.ice, that plate; S.mission.pits, those pits.)
  {
    id: 'underice', name: 'Under the Ice', chapter: 'War',
    brief: 'A rival colony holds the other side of a frozen sea. Cut through the ice wall, bring the ice down on its Mortar Pits, then take its base.',
    intro: [
      'The sea here has a <b>ceiling of ice</b>. Explosions crack it. When it cracks through, it falls 5 seconds later on everything under it. A ring marks where.',
      'Robots with nothing to do walk out from under it. The ones you gave orders stay: <b>your warbots north of the base stand under ice that is about to fall</b>.',
      '<b>Ice walls</b> block robots. Torches cut through them, explosions break them, and submarines go over them.',
      '<b>Shoot the Ice</b>: a Pike\'s six torpedoes bring down the ice over most of the map. Over a base it takes two Pikes.',
      'The hole lets in <b>daylight</b> until it freezes over: kelp and Bio Farms grow twice as fast in it.',
    ],
    mode: 'versus', seed: 5551, size: 1, rough: 1, rich: 3, biome: 'seafloor', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.ice),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 45],
    setup(S, diff) {
      kit(S, [...KIT8, 'subpen'], 4);
      const L = getE(S.players[0].lander), pen = S.buildings.find((b) => b.owner === 0 && b.type === 'subpen');
      L.stock.stone += 20; L.stock.cement += 20; L.stock.alloy += mPick([44, 36, 30], diff); L.stock.chip += mPick([36, 30, 26], diff); L.stock.fuel += 20; L.stock.ammo = (L.stock.ammo || 0) + 30;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the pen's Fuel)
      for (let k = 0; k < mPick([10, 8, 6], diff); k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      if (pen) { // a Pike in it, loaded
        pen.stock.fuel = SPACE.padFuel; pen.stock.ammo = 12;
        const u = addBot(0, 'pike', pen.x + 1, pen.y + 1);
        u.home = u.inside = pen.id; u.bat = 100; u.torp = SUB.pike.tubes;
      }
      // Warbots on a flag north of the base, with the ice over them about to fall; two Torches by them, clear of it.
      const k = icePlateBy(S, L.x + 3, L.y - 8), c = iceMid(k), i = Math.floor(c.x), j = Math.floor(c.y);
      const r = { id: S.nextId++, owner: 0, x: i + 0.5, y: j + 0.5 };
      S.rallies.push(r);
      for (let n = 0; n < mPick([3, 4, 5], diff); n++) { const u = addBot(0, 'warbot', i + 0.2 + 0.3 * (n % 3), j + 0.3 + 0.35 * ((n / 3) | 0)); u.ammo = botMag('warbot', 0); u.task = { type: 'hold', rally: r.id, slot: n }; }
      S.ice.st[k] = 1; S.ice.t[k] = S.time + mPick([120, 90, 60], diff); S.mission.ice = k;
      for (let n = 0; n < 2; n++) enterBuilding(addBot(0, 'torch', L.x, L.y), L);
      // The rival's two Mortar Pits, by the gap in its ice wall, under one plate.
      const R = getE(S.players[1].lander), q = icePlateBy(S, R.x - 9, R.y + 9, 2), at = iceTiles(q).filter((t) => !S.bAt[t] && !S.res[t] && !S.road[t] && walkable(t));
      S.mission.pits = at.length < 6 ? [] : [at[(at.length / 3) | 0], at[((2 * at.length) / 3) | 0]].map((t) => { const b = addBuilding(1, 'mortar', t % S.W, (t / S.W) | 0, true); b.stock.ammo = 4; return b.id; });
      computeTerritory();
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'clearout', n: 1, text: 'Move your warbots out from under the ice',
        count: (P, S) => (S.ice.st[S.mission.ice] !== 1 || !S.bots.some((u) => u.owner === 0 && isArmy(u) && iceUnder(u, S.mission.ice)) ? 1 : 0),
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && isArmy(v) && iceUnder(v, S.mission.ice)); return u ? { e: u, ui: '' } : null; },
        hint: 'Drag a box around the warbots inside the orange ring, then <b>right-click</b> outside it.',
        ui: '#btn-attack' },
      { kind: 'cutice', n: 2, text: 'Cut a way through the ice wall',
        count: (P, S) => S.ice.dug.filter((t) => t >= S.W * (S.H >> 1)).length, // (your half of the map)
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && BOTS[v.type].flame); return u && !UI.sel.length ? u.inside ? { e: u, ui: `button[data-bot="${u.id}"], #btn-attack` } : { e: u, ui: '' } : null; },
        now(S) { return S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.type === 'tideburn' && u.task.ice) ? 'Your Torches are cutting it: 4 seconds a tile. <b>1×</b> (<kbd>]</kbd>) speeds time up.' : ''; },
        hint: 'Select your 2 <b>Torches</b>, then <b>right-click</b> the ice wall north of your base.',
        ui: '#btn-attack' },
      { kind: 'dropice', n: 2, text: 'Bring the ice down on {n} Mortar Pits', at: 'subpen',
        count: (P, S) => (S.mission.pits || []).filter((id) => { const b = getE(id); return !b || b.dead; }).length + (2 - (S.mission.pits || []).length),
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'pike' && (v.torp || 0) > 0 && !v.task); return u && !(UI.spaceAct && UI.spaceAct.kind === 'ice') ? seaOpen(u, '#sh-ice') : null; },
        now(S) { const us = S.bots.filter((v) => !v.dead && v.owner === 0 && v.type === 'pike'); return us.some((v) => v.task && v.task.type === 'ice') ? 'Your Pike is on its way: six torpedoes bring that ice down.' : us.length && us.every((v) => !(v.torp > 0) || v.sf) ? 'Your Pike is going back to its Sub Pen to load six more torpedoes.' : ''; },
        hint: 'Open your <b>Pike</b> in its Sub Pen → <b>Shoot the Ice</b> (<kbd>I</kbd>), then tap the Mortar Pits by the rival\'s ice wall.',
        ui: "#sh-ice, #sh-yard .order-row[data-k='pike'] [data-d='1']" },
      { kind: 'capture',
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Select all warbots</b> (<kbd>F</kbd>), right-click the Command Base. Bring 20 or more, and the Pike.',
        ui: '#btn-attack, #ar-select' },
    ],
  },
  // The Sunlit Reef (js/ocean-reef.js): a Pike stuck on the coral till the tide is in, a way broken through the reef, and a
  // rival Depot behind its reef, against a rival that only defends itself. (setup: S.mission.depot, that Depot.)
  {
    id: 'sunlitreef', name: 'The Sunlit Reef', chapter: 'War',
    brief: 'A rival colony holds the other side of a coral reef. Free your stuck Pike, break a way through the coral, raid at high tide, then take the rival\'s base.',
    intro: [
      'A <b>coral reef</b> with two gaps surrounds each base. Robots can\'t cross it. They use the gaps.',
      'The <b>tide clock</b> on the left counts down to each change. At <b>low tide</b> the reefs block submarines and torpedoes too. At <b>high tide</b> both go over them.',
      'A submarine over a reef when the water drops is <b>stuck</b> until the next high tide, and any robot can shoot it. <b>One of your Pikes is stuck now.</b>',
      '<b>Torches and torpedoes break coral.</b> It grows back after 8 minutes.',
      'Your enemies cross at high tide too. Keep <b>Torpedo Turrets</b> at your gaps and around your dome.',
    ],
    mode: 'versus', seed: 5561, size: 1, rough: 1, rich: 3, biome: 'seafloor', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.reef),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 45],
    setup(S, diff) {
      kit(S, [...KIT8, 'subpen'], 4);
      const L = getE(S.players[0].lander), R = getE(S.players[1].lander), pen = S.buildings.find((b) => b.owner === 0 && b.type === 'subpen'), at = (t) => [t % S.W, (t / S.W) | 0];
      L.stock.stone += 20; L.stock.cement += 20; L.stock.alloy += mPick([44, 36, 30], diff); L.stock.chip += mPick([36, 30, 26], diff); L.stock.fuel += 20; L.stock.ammo = (L.stock.ammo || 0) + 30;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the pen's Fuel)
      for (let k = 0; k < mPick([10, 8, 6], diff); k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      for (let k = 0; k < 2; k++) enterBuilding(addBot(0, 'torch', L.x, L.y), L);
      const pike = () => { const u = addBot(0, 'pike', L.x, L.y); u.bat = 100; u.torp = SUB.pike.tubes; if (pen) u.home = pen.id; return u; };
      if (pen) { pen.stock.fuel = SPACE.padFuel; pen.stock.ammo = 12; pike().inside = pen.id; }
      // The other Pike, caught on the reef before the base; the water is back soon.
      S.reef.off = REEF.first - REEF.turn - mPick([70, 60, 50], diff);
      const c = S.ocean.reef.wall.filter((t) => [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => reefWallAt(tIdx(t % S.W + a, ((t / S.W) | 0) + b))))), [i, j] = at(c.reduce((a, b) => (dist2(...at(b), L.x, L.y) < dist2(...at(a), L.x, L.y) ? b : a)));
      const u = pike(); Object.assign(u, { inside: 0, x: i + 0.5, y: j + 0.5, alt: 1, vel: 0, sf: { ph: 'hold', tx: i + 0.5, ty: j + 0.5 }, task: { type: 'hold', x: i + 0.5, y: j + 0.5 } });
      // The rival's Depot, close behind its reef and far from both gaps.
      let best = -1, bs = Infinity;
      for (let t = 0; t < S.W * S.H; t++) {
        const [x, y] = at(t); if (dist2(x, y, R.x, R.y) > 196 || !canPlace(1, 'depot', x, y, true).ok || S.ocean.reef.gaps.some((g) => dist2(x, y, g.x, g.y) < 64)) continue;
        const d = Math.min(...S.ocean.reef.wall.map((w) => dist2(x, y, ...at(w)))); if (d >= 5 && d < bs) { bs = d; best = t; }
      }
      const b = best >= 0 ? addBuilding(1, 'depot', ...at(best), true) : null; S.mission.depot = b ? b.id : 0; if (b) b.stock.cement = 10;
      computeTerritory();
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'unstick', n: 1, text: 'Get your stuck Pike off the reef',
        count: (P, S) => (S.bots.some((u) => !u.dead && u.owner === 0 && u.type === 'pike' && !u.inside && reefAt(u.x, u.y)) ? 0 : 1),
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'pike' && !v.inside && reefAt(v.x, v.y)); return u ? { e: u, ui: '#storm-card' } : null; },
        now: (S) => (reefOver() ? '' : `The tide is low. It is high in ${Math.ceil(reefTide().left + (reefTide().ph === 'low' ? REEF.turn : 0))} seconds. <b>1×</b> (<kbd>]</kbd>) speeds time up.`),
        hint: 'At <b>high tide</b>, select the Pike on the reef and <b>right-click</b> your Sub Pen.',
        ui: '#storm-card' },
      { kind: 'cutreef', n: 3, text: 'Break {n} tiles of coral',
        count: (P, S) => Object.keys(S.reef.dug).length,
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && BOTS[v.type].flame); return u && !UI.sel.length ? u.inside ? { e: u, ui: `button[data-bot="${u.id}"], #btn-attack` } : { e: u, ui: '' } : null; },
        now: (S) => (S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.type === 'tideburn' && u.task.reef) ? 'Your Torches are breaking it: 8 seconds a tile, 4 with both. <b>1×</b> (<kbd>]</kbd>) speeds time up.' : ''),
        hint: 'Select your 2 <b>Torches</b>, then <b>right-click</b> the reef in front of your base.',
        ui: '#btn-attack' },
      { kind: 'reefraid', n: 1, text: 'Destroy the rival Depot behind its reef', at: 'subpen',
        count: (P, S) => { const b = getE(S.mission.depot); return !b || b.dead ? 1 : 0; },
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'pike' && (v.torp || 0) > 0 && !(v.task && v.task.type === 'attack')), b = getE(S.mission.depot); return !b ? null : u && !document.getElementById('sh-sp-gun') ? seaOpen(u, '#sh-sp-gun') : { e: b, ui: '#sh-sp-gun' }; },
        now(S) { const us = S.bots.filter((v) => !v.dead && v.owner === 0 && v.type === 'pike'); return us.some((v) => v.task && v.task.type === 'attack') ? reefOver() ? 'Your Pike is on its way, straight over the reefs.' : 'Your Pike is on its way. At low tide it goes by a gap.' : us.length && us.every((v) => !(v.torp > 0)) ? 'Your Pikes are going back to the Sub Pen to load torpedoes.' : ''; },
        hint: 'Open a <b>Pike</b> → <b>Attack: tap a target</b>, the Depot. At high tide it goes straight over the reefs.',
        ui: "#sh-sp-gun, #sh-yard .order-row[data-k='pike'] [data-d='1']" },
      { kind: 'capture',
        hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Select all warbots</b> (<kbd>F</kbd>), right-click the Command Base. Bring 20 or more, and the Pikes.',
        ui: '#btn-attack, #ar-select' },
    ],
  },
  // The Giant Forest (js/forest.js): warbots under a tree, a fire that stops at the gap one felled tree leaves, a trunk
  // across the ravine and one on a Turret. (setup: S.mission.gap, that tree, and S.mission.lit, where the fire starts once
  // it is down: tick; S.mission.turret, and S.mission.fell, a tree that reaches it.)
  {
    id: 'giantforest', name: 'The Giant Forest', chapter: 'War',
    brief: 'A rival colony holds the far side of a ravine, under giant trees. Hide your warbots, stop a forest fire, bridge the ravine, and drop a tree on a Turret.',
    intro: [
      '<b>The treetops hide what is under them.</b> Nothing there can be seen or shot from more than 5 tiles away, and planes and Mortar Pits can\'t aim there.',
      '<b>Mushrooms</b> light up where a robot moves, and both sides see it. Robots that stand still leave them dark.',
      '<b>Torches cut trees down.</b> You choose which way a tree falls. The trunk crushes what it lands on, blocks the way, or bridges the ravine.',
      '<b>Fire</b> spreads from a burning tree to every tree that touches it. A gap stops it.',
      'Two Torches cut a tree in half the time.',
    ],
    mode: 'versus', seed: 9, size: 1, rough: 1, rich: 3, biome: 'jungle', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.forest),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 45],
    setup(S, diff) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), E = getE(S.players[1].lander), M = S.mission;
      L.stock.stone += 20; L.stock.cement += 20; L.stock.alloy += mPick([40, 32, 26], diff); L.stock.chip += mPick([32, 26, 20], diff); L.stock.fuel += 24; L.stock.ammo = (L.stock.ammo || 0) + 30;
      for (let n = 0; n < mPick([3, 2, 2], diff); n++) { const u = addBot(0, 'torch', L.x, L.y); u.gel = botTank('torch', 0).cap; enterBuilding(u, L); }
      // Warbots on a flag out in the open, by the base.
      const f = nearestTile(tIdx(L.x + 4, L.y - 3), (t) => walkable(t) && !woodCov(t) && !S.road[t] && !S.bAt[t]), r = { id: S.nextId++, owner: 0, x: (f % S.W) + 0.5, y: ((f / S.W) | 0) + 0.5 };
      S.rallies.push(r);
      for (let n = 0; n < mPick([6, 5, 4], diff); n++) { const u = addBot(0, 'warbot', (f % S.W) + 0.2 + 0.3 * (n % 3), ((f / S.W) | 0) + 0.3 + 0.35 * ((n / 3) | 0)); u.ammo = botMag('warbot', 0); u.task = { type: 'hold', rally: r.id, slot: n }; }
      Object.assign(M, woodGapTree(S, L)); // (gap, lit)
      // The rival's Turret, in the open, where a tree comes down on it.
      const o = woodTurretSpot(S, E);
      M.turret = 0; M.fell = -1;
      if (o) { const b = addBuilding(1, 'turret', o.t % S.W, (o.t / S.W) | 0, true); b.stock.ammo = 6; M.turret = b.id; M.fell = o.k; }
      computeTerritory();
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    /** The marked tree is down: a fire starts two trees further on. It is over (fire 2) once it has burned beside the gap too long to jump it. */
    tick(S, M) {
      const F = S.forest;
      if (!M.fire && (F.st[M.gap] === 2 || F.bare[M.gap])) { M.fire = 1; woodLight(M.lit, 1); postMsg(0, 'A rival Torch set the forest on fire.', F.trees[M.lit][0], F.trees[M.lit][1], 'bad'); }
      if (M.fire === 1 && !F.trees.some((_, k) => F.fire[k] > 0 && S.time - F.fire[k] < FOREST.spread + 2)) M.fire = 2;
    },
    goals: [
      { kind: 'hide', n: [3, 4, 4], text: 'Hide {n} warbots under the trees',
        count: (P, S) => S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u) && u.kh === 1).length,
        focus: (S) => { const u = S.bots.find((v) => !v.dead && v.owner === 0 && isArmy(v) && !BOTS[v.type].flame && !v.inside && v.khT === undefined); return u && !UI.sel.length ? { e: u, ui: '' } : null; },
        hint: 'Drag a box around your warbots, then <b>right-click</b> under a giant tree.',
        ui: '#btn-attack' },
      { kind: 'firebreak', n: 1, text: 'Cut down the marked tree to stop a fire',
        count: (P, S) => (S.mission.fire === 2 ? 1 : 0),
        focus: (S) => { const T = S.forest.trees[S.mission.gap]; return S.forest.st[S.mission.gap] === 0 && woodTorches(UI.sel).length ? { e: { x: T[0] - 0.5, y: T[1] - 0.5 }, ui: '' } : null; },
        now(S) { const F = S.forest, k = S.mission.gap; return S.mission.fire ? 'Watch the fire: it goes from tree to tree, and stops at the gap you cut.' : F.st[k] === 1 ? 'The tree is coming down: keep clear of the marked strip.' : S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.type === 'tideburn' && u.task.k === k) ? 'Your Torches are cutting it. <b>1×</b> (<kbd>]</kbd>) speeds time up.' : ''; },
        hint: 'Select your <b>Torches</b> → <b>Cut Tree</b>, click the marked tree north of your base, then click the way it falls.',
        ui: '#btn-attack, #sel-cut' },
      { kind: 'treebridge', n: 1, text: 'Drop a tree across the ravine',
        count: (P, S) => P.stats.treeBridges || 0,
        hint: 'Select your <b>Torches</b> → <b>Cut Tree</b>, click a tree at the edge of the ravine, then click the far side.',
        ui: '#btn-attack, #sel-cut' },
      { kind: 'treeturret', n: 1, text: 'Drop a tree on the rival\'s Turret',
        count: (P, S) => { const b = getE(S.mission.turret); return !b || b.dead ? 1 : 0; },
        focus: (S) => { const T = S.forest.trees[S.mission.fell]; return T && S.forest.st[S.mission.fell] === 0 && woodTorches(UI.sel).length ? { e: { x: T[0] - 0.5, y: T[1] - 0.5 }, ui: '' } : null; },
        now(S) { return S.mission.fell >= 0 && S.forest.st[S.mission.fell] === 2 ? 'That tree is down, and the Turret stands: pick another tree in reach of it (10 tiles), or attack it with warbots.' : ''; },
        hint: 'Send your <b>Torches</b> over your bridge → <b>Cut Tree</b>, click the marked tree by the Turret, then click the Turret.',
        ui: '#btn-attack, #sel-cut' },
    ],
  },
  // The Geode (js/geode.js): factories in the light, a crystal turned, an orange heap blown up, and a line of Warbots burned
  // with the Heart, against a rival that only defends itself. (setup: S.mission.lit, the buildings in the light that work faster for
  // it at the start; line, the rival's Warbots; gemMark, the crystal or heap the map marks: js/geode-orders-ui.js.)
  {
    id: 'geode', name: 'The Geode', chapter: 'War',
    brief: 'A rival colony shares the inside of a hollow crystal with you. Build in the light, turn a crystal, blow up an orange heap, then burn a line of rival Warbots with the Heart.',
    intro: [
      '<b>Beams of light</b>: a building in one works 1.5 times as fast, and robots in it recharge.',
      '<b>Two beams in one place burn</b> everything there, yours too: 3 damage a second.',
      'A <b>Worker</b> or a <b>Warbot</b> turns a big crystal, and the light goes where it points. That takes 8 seconds.',
      '<b>Orange heaps</b> blow up when shot: 30 damage within 3 tiles. They leave a gap that robots and light can pass.',
      '<b>The Heart</b> is the biggest crystal, in the middle. Two beams reach it, so whatever it points at burns. Turning it takes 40 seconds.',
    ],
    mode: 'versus', seed: 5, size: 1, rough: 1, rich: 3, biome: 'geode', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.geode),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 40],
    setup(S, diff) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), M = S.mission, heart = S.geode.gems.length - 1;
      L.stock.stone += 20; L.stock.cement += 20; L.stock.alloy += mPick([44, 34, 28], diff); L.stock.chip += mPick([36, 28, 22], diff); L.stock.fuel += 24; L.stock.ammo = (L.stock.ammo || 0) + 30;
      // Warbots on a flag in front of the base.
      const f = nearestTile(tIdx(L.x + 1, L.y - 4), (t) => walkable(t) && !S.road[t] && !S.bAt[t] && !S.res[t]), r = { id: S.nextId++, owner: 0, x: (f % S.W) + 0.5, y: ((f / S.W) | 0) + 0.5 };
      S.rallies.push(r);
      for (let n = 0; n < mPick([7, 6, 5], diff); n++) { const u = addBot(0, 'warbot', (f % S.W) + 0.2 + 0.3 * (n % 3), ((f / S.W) | 0) + 0.3 + 0.35 * ((n / 3) | 0)); u.ammo = botMag('warbot', 0); u.task = { type: 'hold', rally: r.id, slot: n }; }
      // The rival's line of Warbots, where the light goes when the Heart points up the map.
      const on = gemSpread(gemLight(heart, 6)), x = S.geode.gems[heart][0]; M.line = [];
      for (let n = 0, j = Math.floor(S.geode.gems[heart][1]) - 9; n < mPick([4, 5, 6], diff) && j > 4; j--) {
        let at = -1;
        for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (gemCount(on[t]) > 1 && Math.abs(i + 0.5 - x) <= 1.1 && walkable(t) && !S.res[t] && !S.bAt[t] && (at < 0 || Math.abs(i + 0.5 - x) < Math.abs((at % S.W) + 0.5 - x))) at = t; }
        if (at < 0) continue;
        const u = addBot(1, 'warbot', (at % S.W) + 0.5, j + 0.5); u.ammo = botMag('warbot', 1); u.task = { type: 'stand', i: at % S.W, j }; M.line.push([u.id, at]); n++;
      }
      computeTerritory();
      M.lit = litWorks(S); M.gemMark = -1;
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    /** The line stands where it was told to, in burning light too; and what the map marks next. */
    tick(S, M) {
      const s = S.players[0].stats, G = S.geode, up = M.line.filter(([id]) => { const u = getE(id); return u && !u.dead; });
      for (const [id, t] of up) { const u = getE(id); if (!u.inside && (!u.task || u.task.type !== 'stand')) { u.path = null; u.task = { type: 'stand', i: t % S.W, j: (t / S.W) | 0 }; } }
      const own = G.gems.findIndex((g, k) => g[3] === 'turn' && gemHome(k) === 0 && G.a[k] === 6), heap = G.burst.findIndex((q, h) => !G.open[h] && own >= 0 && Math.abs(q[0] - G.gems[own][0]) < 1 && q[1] < G.gems[own][1]);
      M.gemMark = !s.gemTurns ? own : !s.gemBlown ? (heap >= 0 ? heap + 100 : 101) : up.length ? G.gems.length - 1 : -1;
    },
    goals: [
      { kind: 'litworks', n: [2, 2, 3], text: 'Build {n} factories, mines or farms in a beam of light',
        count: (P, S) => Math.max(0, litWorks(S) - S.mission.lit),
        now(S) { return S.buildings.some((b) => !b.dead && b.owner === 0 && !b.built && gemWorks(b.type) && gemOn(b) === 1) ? 'It is being built in the light. <b>1×</b> (<kbd>]</kbd>) speeds time up.' : ''; },
        hint: '<b>Build</b> (<kbd>B</kbd>): put a <b>Smelter</b>, a <b>Cement Works</b> or a <b>Bio Farm</b> in the beam north of your base.',
        ui: '#btn-build' },
      { kind: 'turngem', n: 1, text: 'Turn the marked crystal',
        count: (P) => P.stats.gemTurns || 0,
        focus: (S) => gemMarked(S, 'turn'),
        now(S) { return S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.gem === 'turn') ? 'Your robot is turning it. When it is done, the light goes the new way.' : ''; },
        hint: 'Select a <b>Warbot</b> → <b>Turn Crystal</b>, click the marked crystal, then an arrow.',
        ui: '#btn-attack, #sel-turn' },
      { kind: 'blowheap', n: 1, text: 'Blow up an orange heap',
        count: (P) => P.stats.gemBlown || 0,
        focus: (S) => gemMarked(S, 'shoot'),
        now(S) { return S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.gem === 'shoot') ? 'Your Warbots shoot it from outside its blast.' : ''; },
        hint: 'Select your <b>Warbots</b> → <b>Shoot Crystal</b>, then click the marked heap.',
        ui: '#btn-attack, #sel-shoot' },
      { kind: 'burnline', n: [4, 5, 6], text: 'Burn {n} rival Warbots with the Heart',
        count: (P, S) => S.mission.line.filter(([id]) => { const u = getE(id); return !u || u.dead; }).length,
        focus: (S) => gemMarked(S, 'turn'),
        now(S) { const k = S.geode.gems.length - 1; return S.geode.a[k] === 6 ? 'The Heart burns them: a Warbot lasts 4 seconds.' : S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.gem === 'turn' && u.task.k === k && u.task.on) ? 'Your robot is turning the Heart: 40 seconds. Keep it alive.' : ''; },
        hint: 'Select your <b>Warbots</b> → <b>Turn Crystal</b>, click <b>the Heart</b>, then the arrow that points up.',
        ui: '#btn-attack, #sel-turn' },
    ],
  },
  // The Salt Mirror (js/salt.js): a trail followed, the salt crossed spread out, a road over it, and the crust broken under a
  // rival column, against a rival that only defends itself. (setup: S.mission.foe, the raiders at the end of the trail; trail, the
  // tiles it runs over, kept fresh till it is followed; isle, the marked island's tiles; line, the column: [robot, tile, stuck
  // once]; saltMark, the tile the map marks and its name: js/salt-orders-ui.js.)
  {
    id: 'salt', name: 'The Salt Mirror', chapter: 'War',
    brief: 'A rival colony shares a salt flat with you. Follow a trail to its raiders, cross the salt without breaking it, build a road over it, then break the salt under a rival column.',
    intro: [
      '<b>Robots more than 8 tiles away are hidden</b>: from you, and from your rival. Flamingos fly up when any robot comes within 5 tiles, even a hidden one.',
      '<b>Every robot leaves a trail</b> on the salt for 3 minutes. <b>Follow Trail</b> sends Warbots along a rival\'s.',
      '<b>One spot holds 20 weight.</b> A Warbot adds 2 as it crosses, and 1 wears off every 10 seconds. At 20 the salt breaks, and robots on it are stuck for 10 seconds.',
      '<b>Spread Out</b> sends each robot a different way. The salt under a <b>road</b> or a building never breaks.',
      '<b>Break the Crust</b>: robots with guns shoot a spot until it breaks. The hole closes after 4 minutes.',
    ],
    mode: 'versus', seed: 11, size: 1, rough: 1, rich: 3, biome: 'salt', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.salt),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 40],
    setup(S, diff) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), M = S.mission, G = S.salt, W = S.W, X = (t) => (t % W) + 0.5, Y = (t) => ((t / W) | 0) + 0.5;
      const dry = (x, y) => nearestTile(tIdx(x, y), (t) => G.firm[t] === 1 && walkable(t) && !S.road[t] && !S.bAt[t] && !S.res[t]);
      L.stock.stone += 40; L.stock.cement += 40; L.stock.alloy += mPick([30, 24, 18], diff); L.stock.fuel += 24; L.stock.ammo = (L.stock.ammo || 0) + 40;
      // Warbots on a flag in front of the base.
      const f = dry(L.x + 1, L.y - 5), r = { id: S.nextId++, owner: 0, x: X(f), y: Y(f) };
      S.rallies.push(r);
      for (let n = 0; n < 12; n++) { const u = addBot(0, 'warbot', X(f) - 0.4 + 0.27 * (n % 4), Y(f) - 0.3 + 0.3 * ((n / 4) | 0)); u.ammo = botMag('warbot', 0); u.task = { type: 'hold', rally: r.id, slot: n }; }
      // The raiders on the island to the right, and the trail they left on the salt between it and the base.
      const camp = dry(31, 50); M.foe = [];
      for (let n = 0; n < mPick([1, 2, 3], diff); n++) { const u = addBot(1, 'warbot', X(camp) - 0.3 + 0.3 * n, Y(camp)); u.ammo = botMag('warbot', 1); u.task = { type: 'stand', i: camp % W, j: (camp / W) | 0 }; M.foe.push([u.id, camp]); }
      const out = (x, y) => nearestTile(tIdx(x, y), (t) => saltThin(t) && walkable(t)), way = [out(19, 51)]; M.trail = [];
      for (const to of [out(21, 46), out(27, 46), camp]) { const a = way[way.length - 1]; way.push(...(findPath(a % W, (a / W) | 0, to % W, (to / W) | 0) || []).filter((t, k) => k || t !== a)); }
      for (let k = 0; k + 1 < way.length; k++) if (saltOpen(way[k]) && way[k] !== way[k + 1]) { M.trail.push(way[k]); G.tr.push([way[k], way[k + 1], 1, X(way[k]) * 32, Y(way[k]) * 32, X(way[k + 1]) * 32, Y(way[k + 1]) * 32, 0, 6]); }
      saltIndex();
      // The island in front of the base, and the column on the salt past it.
      const mid = dry(15, 45), seen = new Set([mid]), go = [mid];
      for (let h = 0; h < go.length; h++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = (go[h] % W) + a, j = ((go[h] / W) | 0) + b, t = tIdx(i, j); if (inMap(i, j) && !seen.has(t) && G.firm[t] === 1) { seen.add(t); go.push(t); } }
      M.isle = go; M.mid = mid;
      const at = tIdx(15, 34); M.line = []; // (open salt, clear of the firm ground on both sides)
      for (let n = 0; n < mPick([3, 4, 5], diff); n++) { const u = addBot(1, 'warbot', X(at) - 0.25 + 0.25 * (n % 3), Y(at) - 0.15 + 0.3 * ((n / 3) | 0)); u.ammo = botMag('warbot', 1); u.task = { type: 'stand', i: at % W, j: (at / W) | 0 }; M.line.push([u.id, at, 0, at]); }
      computeTerritory();
      M.saltMark = null;
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    /** The raiders and the column stand where they were told to, the trail stays fresh till it has been followed, and what the map marks next. */
    tick(S, M) {
      const s = S.players[0].stats, up = (q) => { const u = getE(q[0]); return u && !u.dead ? u : null; };
      for (const q of M.line) { const u = getE(q[0]); if (!u || u.dead || u.saltT) q[2] = 1; else { const t = tIdx(Math.floor(u.x), Math.floor(u.y)); q[3] = saltOpen(t) ? t : q[1]; } }
      for (const q of [...M.foe, ...M.line]) { const u = up(q); if (u && !q[2] && !u.inside && (!u.task || u.task.type !== 'stand')) { u.path = null; u.task = { type: 'stand', i: q[1] % S.W, j: (q[1] / S.W) | 0 }; } }
      const found = s.saltFound || !M.foe.some(up);
      if (!found && S.tick % 60 === 0) for (const q of S.salt.tr) if (q[2] === 1 && M.trail.includes(q[0])) q[7] = Math.floor(S.time);
      if (saltHere(S) >= 8) M.here = 1;
      const road = saltPaved(S), left = M.line.find((q) => !q[2]);
      M.saltMark = !found ? [M.trail[0], 'Rival trail'] : !M.here ? [M.mid, 'Marked island'] : !road ? [M.mid, 'Build a road to here'] : left ? [left[3], 'Rival column'] : null;
    },
    goals: [
      { kind: 'salttrail', n: 1, text: 'Follow the rival trail to its raiders',
        count: (P, S) => (P.stats.saltFound || !S.mission.foe.some(([id]) => { const u = getE(id); return u && !u.dead; }) ? 1 : 0),
        focus: (S) => saltMarked(S, 'follow'),
        now(S) { return S.salt.hunts.some((h) => h.p === 0) ? 'Your Warbots are on the trail. They attack when they are within 8 tiles of the raiders.' : ''; },
        hint: 'Select your <b>Warbots</b> → <b>Follow Trail</b>, then click the marked trail.',
        ui: '#btn-attack, #sel-trail' },
      { kind: 'saltspread', n: 8, text: 'Spread out and bring {n} Warbots to the marked island',
        count: (P, S) => saltHere(S),
        focus: (S) => saltMarked(S, 'spread'),
        now(S) { return S.bots.some((u) => u.owner === 0 && !u.dead && u.saltT) ? 'The salt broke. Robots on it are stuck for 10 seconds, then climb out.' : ''; },
        hint: 'Select your <b>Warbots</b> → <b>Spread Out</b>, then click the marked island.',
        ui: '#btn-attack, #sel-spread' },
      { kind: 'saltroad', n: 1, text: 'Build a road over the salt to the marked island',
        count: (P, S) => saltPaved(S),
        hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Road</b>: drag from your base to the marked island. The salt under a road never breaks.',
        ui: '#btn-road' },
      { kind: 'saltline', n: [3, 4, 5], text: 'Break the salt under {n} Warbots of the rival column',
        count: (P, S) => S.mission.line.filter((q) => q[2]).length,
        focus: (S) => saltMarked(S, 'break'),
        now(S) { return S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.type === 'tideburn' && u.task.salt !== undefined) ? 'They shoot the salt. It breaks at 20 weight.' : ''; },
        hint: 'Select your <b>Warbots</b> → <b>Break the Crust</b>, then click the marked spot under the rival column.',
        ui: '#btn-attack, #sel-crust' },
    ],
  },
  // Emerald Caldera (js/caldera.js): through a lava tube, out of it before a surge, a mine on what the lava left, and a Thermal
  // Plant on the rim, against a rival that only defends itself. (setup: S.mission.arm, the lava arm nearest the base; in, a tile of
  // the crater at its inner end; n0, surges before the one it waits for; safe, 1 once that one is over.)
  {
    id: 'caldera', name: 'Emerald Caldera', chapter: 'War',
    brief: 'A volcano stands between you and your rival. Cross it through a lava tube, get out before the lava comes, mine what the lava leaves, then make Fuel from the steam on the rim.',
    intro: [
      '<b>Two lava tubes</b> run under the mountain and meet in the crater. They are the fastest way across.',
      '<b>Lava pours out of one tube</b> every 4 to 6 minutes. You get 30 seconds of warning. It destroys every robot and road in its way.',
      '<b>Workers and trucks leave by themselves.</b> Warbots on the move don\'t, so send them out.',
      '<b>When it cools</b> it leaves Ore and Crystal on the black rock, until the next surge in that tube.',
      '<b>A Thermal Plant on a steam vent</b> of the crater\'s rim makes Fuel. The rim is misty: enemies see nothing there from more than 4 tiles away.',
    ],
    mode: 'versus', seed: 11, size: 1, rough: 1, rich: 3, biome: 'emerald', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.caldera),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 40],
    setup(S, diff) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), M = S.mission, G = S.cald, W = S.W, X = (t) => (t % W) + 0.5, Y = (t) => ((t / W) | 0) + 0.5, far = (a) => { const m = caldMouth(a); return dist2(m.x, m.y, L.x, L.y); };
      L.stock.stone += 40; L.stock.cement += 50; L.stock.alloy += mPick([36, 30, 24], diff); L.stock.chip = (L.stock.chip || 0) + 4; L.stock.fiber += 20; L.stock.fuel += 24; L.stock.ammo = (L.stock.ammo || 0) + 40;
      M.arm = [0, 1, 2, 3].reduce((a, b) => (far(b) < far(a) ? b : a)); M.in = cald().arm[M.arm].find((t) => walkable(t) && !S.res[t]); M.n0 = 0; M.safe = 0;
      G.tube = M.arm % 2; G.at = 1e6; // (its first surge comes once the Warbots have been in the crater: tick)
      const f = nearestTile(tIdx(L.x + 1, L.y - 5), (t) => walkable(t) && !S.road[t] && !S.bAt[t] && !S.res[t]), r = { id: S.nextId++, owner: 0, x: X(f), y: Y(f) };
      S.rallies.push(r);
      for (let n = 0; n < 8; n++) { const u = addBot(0, 'warbot', X(f) - 0.4 + 0.27 * (n % 4), Y(f) - 0.3 + 0.3 * ((n / 4) | 0)); u.ammo = botMag('warbot', 0); u.task = { type: 'hold', rally: r.id, slot: n }; }
      computeTerritory();
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    /** The first surge waits for the Warbots; it is over once that tube has cooled. */
    tick(S, M) {
      const G = S.cald; if (caldThrough(S) >= 4) M.here = 1;
      if (M.here && G.at === 1e6) G.at = S.time + CALD.warn + 20;
      if (M.here && G.n > M.n0 && G.ph === 'calm') M.safe = 1;
    },
    goals: [
      { kind: 'caldtube', n: 4, text: 'Bring {n} Warbots through the lava tube to the crater',
        count: (P, S) => (S.mission.here ? 4 : caldThrough(S)),
        focus: (S) => caldSpot(S, S.mission.in),
        hint: 'Select your <b>Warbots</b> and right-click the marked spot in the crater.',
        ui: '#btn-attack' },
      { kind: 'caldwait', n: 1, text: 'Keep your robots out of the tube until the lava has cooled',
        count: (P, S) => S.mission.safe,
        now(S) { const G = S.cald; return !S.mission.here ? '' : G.ph === 'calm' ? 'The ground will rumble soon. Get your Warbots out of the crater and the tube.' : G.ph === 'warn' ? 'Lava comes when the card at the top reaches 0:00.' : 'Lava is running. Wait for it to cool.'; },
        hint: 'Select your <b>Warbots</b> and right-click your base. The card <b>Lava surge coming</b> shows the time left.',
        ui: '#btn-attack, #storm-card' },
      { kind: 'caldmine', n: 1, text: 'Build an Ore Mine or a Crystal Tap that reaches the new deposits',
        count: (P, S) => caldMines(S),
        focus: (S) => { const a = S.mission.arm, G = S.cald; return caldSpot(S, cald().arm[a].find((t) => S.res[t] === R_ORE && caldAlong(t) > G.mouth + 4)); },
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> → <b>Ore Mine</b>, beside the black rock. Build an <b>Outpost</b> first to own the land.',
        ui: "#btn-build, #build-tabs [data-g='gather'], .bcard[data-t='mine'], #build-tabs [data-g='defend'], .bcard[data-t='outpost']" },
      { kind: 'caldfuel', n: [2, 3, 4], text: 'Make {n} Fuel on the rim with a Thermal Plant',
        count: (P) => P.stats.steamFuel || 0,
        focus: (S) => { const L = getE(S.players[0].lander); return L ? caldSpot(S, S.cald.vents.reduce((a, b) => (dist2(b % S.W, (b / S.W) | 0, L.x, L.y) < dist2(a % S.W, (a / S.W) | 0, L.x, L.y) ? b : a))) : null; },
        hint: '<b>Outpost</b> on the rim, then <b>Terraform</b> (<kbd>6</kbd>) → <b>Thermal Plant</b> (<kbd>T</kbd>) on a steam vent.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-t='thermal'], #build-tabs [data-g='defend'], .bcard[data-t='outpost']" },
    ],
  },
  // Stormhold (js/stormhold.js): a deck over a seabed field, a Lightning Rod, a giant wave with every robot dry, and a rival
  // deck cut down by Destroyers, against a rival that only defends itself. (setup: S.mission.ore, the marked field's cell; wet,
  // the low deck the Warbots stand on; foe, the rival decks to cut; wave, the wave it waits for: [its number, robots hit before];
  // dry, waves with no robot hit; deckMark, what the map marks next: js/stormhold-orders-ui.js.)
  {
    id: 'stormhold', name: 'Stormhold', chapter: 'War',
    brief: 'There is no land here. Build decks on the sea, put up a Lightning Rod, get your robots out of a giant wave, then drop a rival deck into the sea.',
    intro: [
      '<b>You build your own ground</b>, in decks of 4 by 4 tiles. Each has to touch one of yours. Buoys mark the Ore, Crystal, Stone and Oil under the water: a deck over them brings them up.',
      '<b>Low decks</b> are cheap, but giant waves wash over them: robots are swept off and buildings damaged. <b>Raised decks</b>, home platforms and abandoned platforms stay dry.',
      '<b>Lightning</b> stops the building it strikes for 20 seconds. A <b>Lightning Rod</b> takes every strike within 8 tiles.',
      '<b>Take Cover</b>, on the wave\'s card, sends your robots to dry decks.',
      '<b>Destroyers, Pikes and Mortar Pits</b> can shoot the legs out from under a deck. It falls 10 seconds later, with everything on it.',
    ],
    mode: 'versus', seed: 11, size: 1, rough: 1, rich: 3, biome: 'storm', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((s) => s.stilts),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 40],
    setup(S, diff) {
      const G = S.stilt, L = getE(S.players[0].lander), M = S.mission, at = (x, y) => (STILT.small.home[1] + y) * G.cw + STILT.small.home[0] + x, X = (t) => (t % S.W) + 0.5, Y = (t) => ((t / S.W) | 0) + 0.5;
      M.ore = at(3, 1); M.wet = at(1, 3); M.foe = [at(6, 3), at(7, 3), at(6, 4)].slice(0, mPick([1, 1, 2], diff)); M.dry = 0; M.wave = null;
      stiltSet(M.wet, STILT_JOB.LOW, 0); for (const c of M.foe) stiltSet(c, STILT_JOB.LOW, 1);
      computeTerritory();
      kit(S, ['charger', 'kiln', 'smelter', 'fab'], 4);
      L.stock.cement += 60; L.stock.alloy += mPick([40, 34, 26], diff); L.stock.chip += 6; L.stock.fuel += 30; L.stock.ammo = (L.stock.ammo || 0) + 40;
      // Warbots on the low deck, where the wave will come over.
      const w = nearestTile(tIdx(...stiltMid(M.wet)), (t) => stiltCell(t) === M.wet && walkable(t) && !S.road[t] && !S.bAt[t]), r = { id: S.nextId++, owner: 0, x: X(w), y: Y(w) };
      S.rallies.push(r);
      for (let n = 0; n < 6; n++) { const u = addBot(0, 'warbot', X(w) - 0.3 + 0.3 * (n % 3), Y(w) - 0.2 + 0.4 * ((n / 3) | 0)); u.ammo = botMag('warbot', 0); u.task = { type: 'hold', rally: r.id, slot: n }; }
      // Two Destroyers off the platform, and the rival's guards on its decks.
      for (let n = 0; n < 2; n++) { const [x, y] = stiltMid(at(4, 3)), u = addBot(0, 'destroyer', x - 1 + 2 * n, y); u.task = { type: 'nhold', i: Math.floor(u.x), j: Math.floor(u.y) }; }
      for (const c of M.foe) for (let n = 0; n < 2; n++) { const [x, y] = stiltMid(c), u = addBot(1, 'warbot', x - 0.5 + n, y); u.ammo = botMag('warbot', 1); u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y) }; }
      G.wv.at = 1e6; // (its first wave comes once the deck and the rod are up: tick)
      computeTerritory();
      M.deckMark = [M.ore, 'Build a Low Deck here'];
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    /** The wave, once the player is ready for it (another one if robots were hit), and what the map marks next. */
    tick(S, M) {
      const G = S.stilt, w = G.wv, s = S.players[0].stats, deck = G.k[M.ore] > 0, rod = S.buildings.some((b) => !b.dead && b.owner === 0 && b.type === 'rod' && b.built), left = M.foe.find((c) => G.k[c]);
      if (deck && rod && !M.dry && !M.wave) { w.at = S.time + STILT.wave.warn + 5; w.dir = 1; M.wave = [w.n + 1, s.waveHit || 0]; }
      if (M.wave && w.n === M.wave[0] && !w.said) { if ((s.waveHit || 0) === M.wave[1]) M.dry = 1; M.wave = null; }
      if (!M.dry && !M.wave && !w.said) w.at = 1e6;
      M.deckMark = !deck ? [M.ore, 'Build a Low Deck here'] : rod && M.dry && left !== undefined ? [left, 'Shoot these legs'] : null;
    },
    goals: [
      { kind: 'stormdeck', n: 1, text: 'Build a Low Deck over the marked Ore',
        count: (P, S) => (S.stilt.k[S.mission.ore] ? 1 : 0),
        focus: (S) => stormMarked(S, 'low'),
        now(S) { return stiltJob(S.mission.ore) ? 'Your Workers are building the deck.' : ''; },
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Decks</b> (<kbd>6</kbd>) → <b>Low Deck</b> (<kbd>L</kbd>), then click the marked spot.',
        ui: "#btn-build, #build-tabs [data-g='decks'], .bcard[data-deck='low']" },
      { kind: 'built', type: 'rod', n: 1,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Lightning Rod</b> (<kbd>L</kbd>) by your Smelter, then <b>Lay road</b> (<kbd>R</kbd>).',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='rod'], #sh-layroad" },
      { kind: 'stormdry', n: 1, text: 'Let a giant wave pass with none of your robots hit',
        count: (P, S) => S.mission.dry,
        now(S) { return S.stilt.wv.said ? 'The wave is coming from the east. Your Warbots stand on a low deck.' : S.mission.wave ? 'A giant wave comes soon.' : 'The wave comes once the deck and the Lightning Rod are built.'; },
        hint: 'When the card <b>Giant wave</b> shows, press <b>Take Cover</b>. If a robot is hit, another wave comes.',
        ui: '#storm-cover' },
      { kind: 'stormcut', n: [1, 1, 2], text: ['Drop a rival deck into the sea', 'Drop {n} rival decks into the sea'],
        count: (P) => P.stats.deckCut || 0,
        focus: (S) => stormMarked(S, 'legs'),
        now(S) { return S.stilt.tilt.some((q) => q[2] === 0) ? 'The deck is falling.' : S.bots.some((u) => u.owner === 0 && !u.dead && u.task && u.task.type === 'nlegs') ? 'Your Destroyers are shooting at its legs.' : ''; },
        hint: 'Select your <b>Destroyers</b> → <b>Shoot Legs</b>, then click the marked rival deck.',
        ui: '#sel-legs' },
    ],
  },
  // Blackrock (js/blackrock.js): a Survey, a Work Light, a dig into a cave, an enemy dig caved in with a Grader, a Seismic Charge, and an enemy fort blown up with a Warhead Hauler.
  // (S.mission.foe: the cave the enemy digs from; fort: its Outpost, in a cave an extra large tunnel already leads to.)
  {
    id: 'blackrock', name: 'Blackrock', chapter: 'War',
    brief: 'You are sealed in a cavern under the ground. Find a cave, dig to it, collapse the enemy\'s tunnel, then destroy their fort with a Warhead Hauler.',
    intro: [
      'Blackrock has <b>no surface</b>. Your cavern is sealed, and other caves are hidden in the rock around it. They hold Ore, Crystal, Stone and oil.',
      'A <b>Survey</b> finds caves within 25 tiles. A <b>Bore</b> digs to one: 12 seconds and 1 Fuel a tile. An <b>Extra large</b> tunnel takes 19 seconds and 2 Fuel a tile.',
      '<b>It is dark down here.</b> You see only what your robots and buildings light. A <b>Work Light</b> keeps the ground within 7 tiles lit.',
      '<b>Your enemies dig too.</b> An orange line shows a dig you can hear. A Grader\'s <b>Cave in</b> collapses a tunnel that reaches you, with everyone in it.',
      'A <b>Seismic Charge</b> stops a dig before it reaches you. When an enemy digs within <b>7 tiles</b> of it, the last 8 tiles of their tunnel collapse. Each charge works once.',
      'No missile flies down here. A <b>Warhead Hauler</b> carries the bomb. It destroys everything within <b>4 tiles</b>, and the roof comes down. It also goes off when it is destroyed, so keep it away from your own base.',
      'A Warhead Hauler only fits through an <b>extra large</b> tunnel. One already leads to the enemy\'s fort.',
    ],
    mode: 'versus', seed: 11, size: 1, rough: 1, rich: 3, biome: 'blackrock', players: 2, style: 'balanced', nuke: true, shape: SHAPE_PRESETS.findIndex((s) => s.rock),
    rival: ['easy', 'easy', 'easy', 'medium', 'medium'], passive: [true, true, true], limit: [0, 0, 45],
    setup(S, diff) {
      kit(S, KIT8, 5);
      const L = getE(S.players[0].lander), M = S.mission, k = S.ug.k, near = S.ug.c.filter((c) => !S.brock.homes.includes(c.id)).sort((a, b) => dist2(a.x, a.y + k, L.x, L.y) - dist2(b.x, b.y + k, L.x, L.y));
      Object.assign(L.stock, { fuel: (L.stock.fuel || 0) + 90, cement: (L.stock.cement || 0) + 40, alloy: (L.stock.alloy || 0) + mPick([30, 24, 16], diff), ammo: (L.stock.ammo || 0) + 30 });
      addBot(0, 'grader', L.x - 1.5, L.y + 2.5);
      for (let n = 0; n < mPick([8, 6, 4], diff); n++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      // The fort, and the way to it.
      const F = near[1], t = ugTiles(F).filter((q) => !tunEndWhy(q)).sort((a, b) => dist2(a % S.W, ((a / S.W) | 0) - k, F.x, F.y) - dist2(b % S.W, ((b / S.W) | 0) - k, F.x, F.y))[0];
      brockReady(0, S.ug.c[S.brock.homes[0] - 1], F, 1);
      const b = addBuilding(1, 'outpost', t % S.W, (t / S.W) | 0, true); M.fort = b.id; M.dug = 0; M.truck = 0;
      const by = ugTiles(F).filter((q) => S.terrain[q] === T_GROUND && !S.bAt[q] && !S.res[q] && dist2(q % S.W, (q / S.W) | 0, b.x, b.y) < 7).sort((a, c) => a - c);
      for (let n = 0; n < mPick([4, 6, 8], diff) && by.length; n++) { const q = by[n % by.length], u = addBot(1, 'warbot', q % S.W, (q / S.W) | 0); u.ammo = botMag('warbot', 1); u.task = { type: 'stand', i: q % S.W, j: (q / S.W) | 0 }; }
      computeTerritory();
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    /** The enemy's dig toward your cavern, once you have a cave (another if it is stopped), then your Warhead Hauler (another if the fort still stands). */
    tick(S, M) {
      const s = S.players[0].stats, L = getE(S.players[0].lander), T = M.dug > 0 ? tunById(M.dug) : null;
      if (!(s.tunCaved > 0)) {
        const u = T && T.u ? getE(T.u) : null;
        if ((s.tunnels || 0) > 0 && !(T && (T.op || (u && !u.dead))) && S.time > (M.again || 0)) { M.again = S.time + 20; M.dug = brockFoeDig(S, L); }
      } else if (getE(M.fort) && !btruckOf(0) && S.time > (M.next || 0)) {
        M.next = S.time + 20;
        const t = ugTiles(S.ug.c[S.brock.homes[0] - 1]).filter((q) => walkable(q) && !S.bAt[q] && !S.res[q] && !S.road[q] && S.zone[q] === homeZone(0) && dist2(q % S.W, (q / S.W) | 0, L.x, L.y) > 9).sort((a, b) => dist2(a % S.W, (a / S.W) | 0, L.x, L.y) - dist2(b % S.W, (b / S.W) | 0, L.x, L.y) || a - b)[0];
        const u = addBot(0, 'bombtruck', t % S.W, (t / S.W) | 0); u.bat = 100;
        postMsg(0, 'Your Warhead Hauler is here. Right-click to drive it. Press Detonate to set it off.', u.x | 0, u.y | 0, 'good');
      }
    },
    goals: [
      { kind: 'brockFind', n: 1, text: 'Find the caves near you with a Survey', count: (P) => P.stats.surveys || 0,
        hint: 'Select your <b>Tunneler</b> → <b>Survey</b> (<kbd>V</kbd>). It takes 15 seconds.',
        focus: () => brockGoalBot('tunneler', '#sh-survey'), ui: '#sh-survey' },
      { kind: 'brockLight', n: 1, text: 'Light your cavern with a Work Light', count: (P, S) => S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'worklight').length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Work Light</b> (<kbd>Q</kbd>). Place it on the dark floor by the cavern\'s wall.', ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='worklight'], #banner-ok" },
      { kind: 'brockDig', n: 1, text: 'Dig a tunnel to a new cave', count: (P) => P.stats.tunnels || 0,
        now: (S) => (S.bots.some((u) => !u.dead && u.owner === 0 && u.tnF) ? 'Your Tunneler is digging. <b>1×</b> (<kbd>]</kbd>) speeds time up.' : ''),
        hint: '<b>Tunneler</b> → <b>Bore</b> (<kbd>B</kbd>): click the floor by your cavern\'s wall, then the middle of the rough patch; <kbd>Enter</kbd>.',
        focus: () => brockGoalBot('tunneler', '#sh-bore, #banner-ok'), ui: '#sh-bore, #banner-ok' },
      { kind: 'brockShut', n: 1, text: 'Collapse the enemy\'s tunnel with a Grader', count: (P) => P.stats.tunCaved || 0,
        now: (S) => { const T = S.mission.dug > 0 ? tunById(S.mission.dug) : null; return !(S.players[0].stats.tunnels > 0) ? 'The enemy starts digging once you have a second cave.' : T && !T.op ? 'The enemy is digging toward your cavern. The orange line shows where.' : ''; },
        focus: (S) => { const T = S.mission.dug > 0 ? tunById(S.mission.dug) : null, t = T && T.op ? wkFloor(T, T.p.length - 2) : -1; return t >= 0 ? { e: { x: t % S.W, y: (t / S.W) | 0 }, ui: '#banner-ok' } : null; },
        hint: 'Once it breaks through: <b>Build</b> (<kbd>B</kbd>) → <b>Terraform</b> (<kbd>6</kbd>) → <b>Cave in</b> (<kbd>V</kbd>), then click the tunnel.',
        ui: "#btn-build, #build-tabs [data-g='terra'], .bcard[data-tf='cave'], #banner-ok" },
      { kind: 'brockMine', n: 1, text: 'Build a Seismic Charge by your cavern\'s wall', count: (P, S) => (P.stats.mines || 0) + S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'seismic').length,
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Seismic Charge</b> (<kbd>V</kbd>). Place it on the floor by the wall. The red ring is its reach.', ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='seismic'], #banner-ok" },
      { kind: 'brockBomb', n: 1, text: 'Destroy the enemy\'s fort with a Warhead Hauler', count: (P, S) => (getE(S.mission.fort) ? 0 : 1),
        now: (S) => (S.players[0].stats.tunCaved > 0 ? '' : 'You get a Warhead Hauler once the enemy\'s tunnel has collapsed.'),
        hint: '<b>Warhead Hauler</b>: <b>right-click</b> beside the enemy\'s Outpost, then press <b>Detonate</b> twice.',
        focus: () => brockGoalBot('bombtruck', '#sh-boom'), ui: '#sh-boom' },
    ],
  },
  {
    id: 'chain', name: 'Chain Reaction', chapter: 'War',
    brief: 'There is green Uranium near your base. Enrich it, build a Nuclear Silo and launch a nuclear missile.',
    intro: [
      'A <b>Nuclear race</b>: an Ore Mine beside green Uranium digs it first.',
      'A <b>Nuclear Reactor</b> enriches 2 Uranium into 1; a Nuclear Silo needs 6 for a missile.',
      'A nuclear missile destroys almost everything around where it lands. A direct hit destroys an enemy Command Base.',
      'Its fallout stays for minutes, marked by a ring on the ground. Inside it robots lose health, buildings work slower and nothing can be built. A Reactor destroyed by a rival leaves radiation too.',
      'If a nuclear missile is coming at you, press <b>Evacuate</b> (<kbd>V</kbd>) on the warning card. Destroy the Silo before the missile leaves it (20 seconds) and the launch is canceled.',
      'This mission ends with your launch. In free play, Custom Game → Advanced switches the race on or off.',
    ],
    mode: 'versus', seed: 9101, size: 0, rough: 1, rich: 3, biome: 'lunar', shape: 0, style: 'balanced', nuke: true,
    rival: ['easy', 'easy', 'normal'], passive: [true, true, false], limit: [0, 0, 20],
    layout(m, W) {
      const H = m.terrain.length / W, b = m.bases[0];
      mirrored(W, H, b.x + 6, b.y - 9, (x, y) => placeField(m, W, x, y, 1.6, R_URANIUM, 0.8, 11));
    },
    setup(S) {
      // (The colony's Ore Mine goes on Ore: the one by the Uranium is the player's to build.)
      S.mission.nuke = false;
      kit(S, KIT8, 4); // (with the Bio Farm: Fuel for the Fuel Station and a Generator)
      S.mission.nuke = true;
      const L = getE(S.players[0].lander);
      L.stock.alloy += 10; L.stock.chip += 6;
    },
    goals: [
      { kind: 'built', type: 'reactor', n: 1,
        hint: 'An <b>Ore Mine</b> (<kbd>B</kbd> <kbd>1</kbd> <kbd>R</kbd>) by the green Uranium, then <b>Make</b> (<kbd>2</kbd>) → <b>Nuclear Reactor</b> (<kbd>Y</kbd>).',
        ui: "#btn-build, .bcard[data-t='mine'], .bcard[data-t='reactor']" },
      { kind: 'made', good: 'fissile', n: 6,
        hint: 'The Reactor turns 2 Uranium into 1. A <b>Generator</b> (<b>Make</b> → <kbd>G</kbd>) beside it speeds it up.',
        ui: "#goods .res-chip[data-g='uranium'], #goods .res-chip[data-g='fissile']" },
      { kind: 'built', type: 'nukesilo', n: 1,
        hint: '<b>Build</b> → <b>Defend</b> (<kbd>4</kbd>) → <b>Nuclear Silo</b> (<kbd>N</kbd>). Then it builds the missile.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='nukesilo']" },
      { kind: 'nukes', n: 1, text: 'Launch a nuclear missile', at: 'nukesilo',
        count: (P) => P.stats.nukes || 0,
        hint: 'Tap the Silo → <b>Aim nuclear missile</b> (<kbd>F</kbd>), tap a rival target, then <b>Launch</b>.',
        ui: '#sh-aim' },
    ],
  },
  {
    id: 'lance', name: 'Aimed the Other Way', chapter: 'War',
    brief: 'The archive\'s last pages hold an orbital defense, a city, a lift to the Carrier and a dish aimed home. Build them, then destroy a row of rival depots with the Lance of Corvane.',
    intro: [
      'A <b>Shield Dome</b> protects your base from Missiles, bombs, shells, one Lance shot, and a nuclear missile (which destroys the Dome). Turn it off to save Crystal, but it takes 30 seconds to come back up.',
      'It burns a Crystal every 20 seconds and needs a <b>Generator</b> with Fuel within 4 tiles.',
      'The <b>Lance of Corvane</b> fires a beam across the whole map. It needs 2 Generators with Fuel by its pit.',
      'It charges for 90 seconds, and every colony is warned. It hits everything on the line, yours too.',
      'Your buildings within 8 tiles of <b>Arrival City</b> work 20% faster.',
      'The <b>Orbital Lift</b> calls robots or goods down from your Carrier, and sends your surplus up to restock it.',
      'The <b>Great Uplink</b> needs 3 Generators to transmit. In free play, 8 minutes of transmission wins; enemy warbots near it jam it.',
      'The <b>Mandate Array</b> takes control of a rival\'s army for as long as you pay the upkeep.',
      'Their supply depots stand in a row. In free play, Custom Game → Advanced switches Megastructures and the Great Uplink win.',
    ],
    mode: 'versus', seed: 6607, size: 1, rough: 0, rich: 3, biome: 'savanna', shape: 0, style: 'tycoon', mega: true, upWin: true,
    rival: ['easy', 'easy', 'normal'], passive: [true, true, false], limit: [0, 0, 35],
    setup(S) {
      kit(S, KIT8, 4);
      const L = getE(S.players[0].lander), E = getE(S.players[1].lander), P = S.players[0];
      L.stock.cement += 300; L.stock.alloy += 160; L.stock.chip += 85; L.stock.crystal += 75; L.stock.fuel += 44; L.stock.fiber = (L.stock.fiber || 0) + 30; // (with Arrival City's, and the Orbital Lift's and a load of Cement to send up)
      L.stock.cement += 60; L.stock.alloy += 48; L.stock.chip += 30; L.stock.crystal += 24; L.stock.fuel += 12; // (the Great Uplink's, and its three Generators')
      L.stock.cement += 66; L.stock.alloy += 54; L.stock.chip += 50; L.stock.crystal += 50; // (the Mandate Array's, its two Generators' and a lock's upkeep)
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L); // (the Generators' Fuel)
      // Their depots, strung out in a row from their base toward ours: one line of fire from by our base takes most of them.
      const dx = L.x - E.x, dy = L.y - E.y, d = dhypot(dx, dy) || 1;
      for (let k = 0; k < 7; k++) preBuild(1, 'depot', Math.round(E.x + dx / d * (3 + k * 2.2)), Math.round(E.y + dy / d * (3 + k * 2.2)), { reach: 1 });
      computeTerritory();
      // Room for Arrival City: an Outpost by the nearest open ground big enough for it (4 by 4 with a tile clear round it).
      const open = (i, j) => { for (let b = j - 1; b <= j + 4; b++) for (let a = i - 1; a <= i + 4; a++) { if (!inMap(a, b)) return false; const t = tIdx(a, b); if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || S.road[t] || S.ramp[t] || S.elev[t] !== S.elev[tIdx(i, j)]) return false; } return true; };
      let sq = null, sd = Infinity;
      for (let j = L.y - 16; j <= L.y + 16; j++) for (let i = L.x - 16; i <= L.x + 16; i++) { const dd = dist(i + 2, j + 2, L.x + 0.5, L.y + 0.5); if (dd >= 6 && dd < sd && open(i, j)) { sd = dd; sq = [i, j]; } }
      if (sq && !canPlace(0, 'city', sq[0], sq[1]).ok) {
        const ring = [];
        for (let j = sq[1] - 3; j <= sq[1] + 6; j++) for (let i = sq[0] - 3; i <= sq[0] + 6; i++) if (inMap(i, j) && (i < sq[0] - 1 || i > sq[0] + 4 || j < sq[1] - 1 || j > sq[1] + 4)) ring.push([dist(i, j, L.x, L.y), i, j]);
        ring.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
        for (const [, i, j] of ring) if (canPlace(0, 'outpost', i, j).ok) { const o = addBuilding(0, 'outpost', i, j, true); for (const t of roadRouteTo(0, o) || []) setRoad(t % S.W, (t / S.W) | 0, true, 0); computeTerritory(); break; }
      }
      P.stats.startBots = P.stats.bots;
    },
    goals: [
      { kind: 'built', type: 'dome', n: 1,
        hint: '<b>Generator</b> (<kbd>B</kbd> <kbd>2</kbd> <kbd>G</kbd>) by your base, then <b>Mega</b> (<kbd>5</kbd>) → <b>Shield Dome</b> (<kbd>H</kbd>) beside it.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='dome'], .bcard[data-t='generator']" },
      { kind: 'built', type: 'city', n: 1,
        hint: '<b>Mega</b> (<kbd>B</kbd> <kbd>5</kbd>) → <b>Arrival City</b> (<kbd>C</kbd>) by your factories: within 8 tiles they work 20% faster.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='city']" },
      { kind: 'cityDrive', n: 3, text: 'Have {n} buildings working faster by Arrival City', at: 'city',
        count: (P, S) => cityDriven(S, 0),
        hint: 'Tap Arrival City to see its reach, then <b>Smelter</b> (<kbd>B</kbd> <kbd>2</kbd> <kbd>M</kbd>) or more inside it.',
        ui: "#btn-build, #build-tabs [data-g='make'], .bcard[data-t='smelter'], .bcard[data-t='fab']" },
      { kind: 'built', type: 'lift', n: 1,
        hint: '<b>Mega</b> (<kbd>B</kbd> <kbd>5</kbd>) → <b>Orbital Lift</b> (<kbd>O</kbd>); <kbd>R</kbd> turns its fall line. A Generator by it.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='lift'], .bcard[data-t='generator']" },
      { kind: 'liftDrop', n: 1, text: 'Call a climber down from the Carrier', at: 'lift',
        count: (P) => P.stats.liftDrops || 0,
        hint: 'Tap the Lift → <b>Call down</b> a load (<kbd>Z</kbd> <kbd>X</kbd> <kbd>C</kbd> <kbd>V</kbd>). It lands in 45 seconds.',
        ui: '#sh-lf-security, #sh-lf-crew, #sh-lf-alloy, #sh-lf-chips' },
      { kind: 'liftUp', n: 1, text: 'Send a load of goods up to the Carrier', at: 'lift',
        count: (P) => P.stats.liftUps || 0,
        hint: 'On the Lift\'s panel, <b>Restock the Carrier</b>: tick <b>Cement</b>. At 30 goods the climber goes up.',
        ui: "#sh-lfadd [data-g='cement'], #sh-lflist" },
      { kind: 'built', type: 'gup', n: 1,
        hint: '<b>Mega</b> (<kbd>B</kbd> <kbd>5</kbd>) → <b>Great Uplink</b> (<kbd>U</kbd>), then 3 <b>Generators</b> by it.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='gup'], .bcard[data-t='generator']" },
      { kind: 'gupTx', n: 1, text: 'Begin a transmission from the Great Uplink', at: 'gup',
        count: (P) => P.stats.gupTx || 0,
        hint: 'Tap the Great Uplink → <b>Begin transmission</b> (<kbd>T</kbd>). It needs 3 Generators with Fuel.',
        ui: '#sh-gup-begin' },
      { kind: 'built', type: 'mandate', n: 1,
        hint: '<b>Mega</b> (<kbd>B</kbd> <kbd>5</kbd>) → <b>Mandate Array</b> (<kbd>M</kbd>), with 2 <b>Generators</b> within 4 tiles of it.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='mandate'], .bcard[data-t='generator']" },
      { kind: 'mdLock', n: 1, text: 'Lock the Mandate Array onto the rival\'s command channel', at: 'mandate',
        count: (P) => P.stats.mdLock || 0,
        hint: 'Tap the Mandate Array → <b>Take</b> the rival. It burns Crystal and Chips; an enemy warbot by it jams it.',
        ui: '#sh-mnd-to button' },
      { kind: 'built', type: 'lance', n: 1,
        hint: '<b>Mega</b> (<kbd>B</kbd> <kbd>5</kbd>) → <b>Lance of Corvane</b> (<kbd>L</kbd>), with 2 <b>Generators</b> within 4 tiles of its pit.',
        ui: "#btn-build, #build-tabs [data-g='mega'], .bcard[data-t='lance'], .bcard[data-t='generator']" },
      { kind: 'lanceFired', n: 1, text: 'Fire the Lance of Corvane', at: 'lance',
        count: (P) => P.stats.lance || 0,
        hint: 'Tap the Lance → <b>Aim the Lance</b> (<kbd>F</kbd>), tap a spot past their depots, then <b>Charge</b>.',
        ui: '#sh-aim' },
      { kind: 'lanceLine', n: [2, 3, 4], text: ['Destroy {n} rival building with one shot', 'Destroy {n} rival buildings with one shot'], at: 'lance',
        count: (P) => P.stats.lanceBest || 0,
        hint: '<b>Aim the Lance</b> (<kbd>F</kbd>) through their depots: red-ringed ones are destroyed, dashed only scorched. 4 min reload.',
        ui: '#sh-aim' },
    ],
  },
  // Landing Zone: a valley where the Pathfinder's garden has gone to dust. The Herald, its clock frozen at T-1 day, sees
  // the greening as overgrowth on its landing zone and sends Torches to burn it; the Murmur come up at night (Quiet).
  {
    id: 'landingzone', name: 'Landing Zone', chapter: 'War',
    brief: '"Arrival in one day. Clearing the landing zone." Turn the valley green and hold it while the Herald tries to burn it.',
    intro: [
      'Build the <b>Atmosphere Engine</b> and bring it to stage 4, the <b>Garden</b>.',
      'The rival is a <b>Herald</b>. It attacks early, and it burns the land your Engine turns green.',
      'Its <b>Torches</b> set the green land on fire, and burned soil stays barren. While the Engine has power, its rain puts the fires out.',
      'So they attack its <b>Generators</b> first: guard them. Enemy robots move slowly in the mud inside its circle. The Murmur raid at night.',
      'Green enough of the valley\'s land (the goal says how much), then hold it for 5 minutes.',
    ],
    mode: 'versus', seed: 6011, size: 0, rough: 1, rich: 3, biome: 'savanna', shape: 0, players: 2, style: 'rusher', mega: true, murmur: 'quiet',
    rival: ['easy', 'easy', 'medium'], limit: [0, 0, 70],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4);
      const P = S.players[0], L = getE(P.lander), P1 = S.players[1], E = getE(P1.lander);
      aeKit(L); L.stock.cement += 40; L.stock.alloy += 20; L.stock.chip += 10;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L);
      for (let k = 0; k < 6; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      L.stock.ammo = (L.stock.ammo || 0) + 40;
      P.stats.startBots = P.stats.bots;
      // The Herald's Torches, for the burning.
      for (let k = 0; k < mPick([2, 3, 4], diff); k++) enterBuilding(addBot(1, 'torch', E.x, E.y), E);
      P1.stats.startBots = P1.stats.bots;
      S.mission.greenWant = mPick([25, 32, 40], diff);
      // (room for the Engine on its land: the stone and groves round the Command Base cleared, their worth in the base)
      for (let j = L.y - 10; j <= L.y + 10; j++) for (let i = L.x - 10; i <= L.x + 10; i++) { if (!inMap(i, j)) continue; const t = tIdx(i, j); if ((S.res[t] === R_BOULDER || S.res[t] === R_STALK) && !S.bAt[t]) { S.res[t] = R_NONE; S.amt[t] = 0; markDirty(i, j); } }
      L.stock.stone = (L.stock.stone || 0) + 30; L.stock.fiber += 10;
    },
    goals: [
      AE_BUILT,
      aeStageGoal(4, 'Reach stage 4 of the Engine, the Garden', 'Keep both Generators fed: 28 minutes of power. At night, <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by it.',
        '#btn-attack, #ar-hold'),
      { kind: 'greened', n: [25, 32, 40], text: 'Green {n}% of the valley\'s land', at: 'atmos', count: (P, S) => S.mission.greenPct || 0,
        hint: 'Stage 3 and 4 ground counts. Guard its Generators: <b>Pulse Turrets</b> (<kbd>B</kbd> <kbd>4</kbd> <kbd>T</kbd>) by them.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='turret']" },
      { kind: 'greenHeld', n: 5, text: 'Keep it green for {n} minutes', count: (P, S) => Math.floor((S.mission.greenRun || 0) / 60),
        hint: 'Torches cut its power to stop the rain: <b>Army</b> (<kbd>Q</kbd>) → <b>Attack</b> (<kbd>Q</kbd>) any that come.',
        ui: '#btn-attack, #ar-attack' },
    ],
  },
  // Overcast: the Steward next door built its Atmosphere Engine first and has turned the weather on you (the Engine's
  // Storm Front, Nov 2026). Its storm sits over your Command Base from the start: break it (destroy their Engine, or build
  // your own: any Engine's circle is calm sky), hold the sky, and learn the Storm Front by sending one back.
  {
    id: 'overcast', name: 'Overcast', chapter: 'War',
    brief: '"Weather management, sector 4. Proceeding per schedule." The Steward has turned its Engine\'s rain on your colony. Break the storm.',
    intro: [
      'Your neighbor, a <b>Steward</b>, built its Atmosphere Engine first. Its <b>Storm Front</b> is over your Command Base.',
      'Under it your robots and building work are slower, and your guns have less range. At stage 3, Green, crops wither. At stage 4, the Garden, lightning strikes.',
      'To break it, destroy their Engine or build your own (Build, Mega, <kbd>N</kbd>). No storm can enter an Engine\'s circle.',
      'When warbots knock it out, it shuts down. Hold it with armed warbots for 40 seconds and it is yours, and you can bring it back online.',
      'At stage 2, Rain, your Engine can send a storm of its own. It can\'t enter their circle, but it can cover the ground they cross.',
    ],
    mode: 'versus', seed: 4419, size: 1, rough: 1, rich: 3, biome: 'desert', shape: 0, players: 2, style: 'balanced', mega: true,
    rival: ['easy', 'medium', 'normal'], limit: [0, 0, 50],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4);
      const P = S.players[0], L = getE(P.lander), P1 = S.players[1], E = getE(P1.lander);
      aeKit(L); L.stock.cement += 40; L.stock.alloy += 20; L.stock.chip += 10;
      enterBuilding(addBot(0, 'tanker', L.x, L.y), L);
      for (let k = 0; k < 8; k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      L.stock.ammo = (L.stock.ammo || 0) + 40;
      P.stats.startBots = P.stats.bots;
      // The Steward's Engine on the far side of its Command Base, at Rain (Green from Colonist), its two Generators fed,
      // and its storm over your Command Base.
      const st = mPick([2, 3, 3], diff), eng = ocEngine(S, E, L, st);
      if (eng) { eng.aeStorm = [L.x, L.y]; eng.aeStormT = 0; }
      bump(E.stock, 'fuel', 30); enterBuilding(addBot(1, 'tanker', E.x, E.y), E); // (Fuel for its Generators)
      S.mission.stormCalm = 1;
      P1.stats.startBots = P1.stats.bots;
    },
    goals: [
      { kind: 'stormBroken', n: 1, text: 'Break the storm over your colony', count: (P, S) => (stormBrokenFor(0) ? 1 : 0),
        hint: 'Attack their Engine: <b>Army</b> (<kbd>Q</kbd>). Or build your own, <kbd>B</kbd> <kbd>5</kbd> <kbd>N</kbd>: no storm enters its circle.',
        ui: "#btn-attack, #btn-build, #build-tabs [data-g='mega'], .bcard[data-t='atmos']" },
      { kind: 'megaSeized', n: 1, text: 'Seize their Atmosphere Engine', count: (P) => P.stats.megaSeized || 0,
        hint: 'Knock it out, then hold it 40 s: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) right beside it.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'skyHeld', n: [3, 4, 5], text: 'Keep storms off your Command Base for {n} minutes', count: (P, S) => Math.floor((S.mission.calmRun || 0) / 60),
        hint: 'Keep their Engine down, or yours standing: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by it.',
        ui: '#btn-attack, #ar-hold' },
      { kind: 'stormSent', n: 1, text: 'Send a Storm Front of your own', at: 'atmos', count: (P) => P.stats.storms || 0,
        hint: 'At stage 2, Rain: tap your Engine → <b>Storm Front</b> (<kbd>F</kbd>), then a spot outside their calm circle.',
        ui: '#sh-storm' },
    ],
  },
  {
    id: 'hill', name: 'King of the Hill', chapter: 'War',
    brief: 'Three vanguards, three Uplinks: whoever holds them speaks for Ithaca I. Hold two of the three for longer than both rivals.',
    intro: [
      'This is an <b>Uplinks</b> game: you win by holding Uplinks, the relay dishes the Pathfinder left here.',
      'An Uplink is yours while it stands in your land: put an Outpost or a Keep beside it. Tap the Uplinks card at the top to look at each.',
      'They come online 8 minutes in. Then hold 2 of the 3, more than either rival, and your clock runs: 5 minutes in all wins.',
      'Armed warbots right beside an Uplink jam it: it counts for no one. Theirs can jam yours; yours can jam theirs.',
      'You play against two rivals, each with a random doctrine.',
    ],
    mode: 'versus', seed: 30117, size: 2, rough: 1, rich: 3, biome: 'desert', shape: 17, players: 3, style: 'random',
    victory: 'uplinks', rival: ['easy', 'medium', 'normal'], limit: [0, 0, 35], // (Hard ones on Hard: a scripted player won none of five; Normal, one in three)
    setup(S) { kit(S, [...KIT8, 'armory'], 4); }, // (the colony so far, with the Ammo Plant)
    goals: [
      { kind: 'uplink', n: 1, text: 'Hold an Uplink', count: (P, S) => uplinksHeld(S),
        hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Outpost</b> (<kbd>O</kbd>) toward the nearest Uplink, and <b>Lay road</b>: its land takes it.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='outpost'], #sh-layroad, #win-card" },
      { kind: 'uplinks', n: 2, text: 'Hold 2 Uplinks at once', count: (P, S) => uplinksHeld(S),
        hint: '<b>Outpost</b> (<kbd>B</kbd> <kbd>4</kbd> <kbd>O</kbd>) by the second Uplink. <b>Bunker</b> (<kbd>U</kbd>) by each one you hold to stop jamming.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='outpost'], .bcard[data-t='bunker']" },
      { kind: 'race', n: 1, text: 'Win the Uplinks race', count: (P, S) => (S.winner === 0 && S.endHow === 'uplinks' ? 1 : 0),
        hint: 'Hold 2 of 3 for 5 min total. Check the card. <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by a rival Uplink to jam it.',
        ui: '#btn-attack, #ar-hold, #win-card' },
    ],
  },
  // (Territories, js/territories.js: the relay masts, a commander on Take and keep territory, the winning clock.)
  {
    id: 'masts', name: 'Survey Lines', chapter: 'War',
    brief: 'Ten territories on the old survey map, a relay mast in each. Hold six of them long enough and the planet is yours.',
    intro: [
      'The Pathfinder divided this ground into <b>territories</b>, each with a <b>relay mast</b> near its middle. One is yours from the start, one your rival\'s.',
      'Army robots within 4 tiles of a mast for <b>60 seconds</b>, with no enemy there, take its territory. It stays yours when they leave.',
      'Every territory you hold brings 1 Alloy every 2 minutes. At a mast you hold you can put up an <b>Outpost</b>, however far out, with no road.',
      'From 10 minutes in, whoever holds <b>6 of the 10</b> runs the winning clock: 10 minutes of it wins. With fewer, it runs slowly back.',
      '<b>Supply lines:</b> each must join your Command Base through your others. <b>Out of supply</b>, a territory stops paying, then counting.',
      'The rival holds three in a row: <b>Station Ground</b> links the far one to its base. Take the link and the far one goes out of supply.',
      'Many places to hold at once: give an army to a <b>commander</b> and tell it which territories to take and keep.',
      'Night comes from the east here, and storms strike one place at a time: the line under the clock and the card at the top say when.',
    ],
    movingNight: true, localStorms: true,
    mode: 'versus', seed: 5, size: 2, rough: 1, rich: 3, biome: 'desert', shape: 0, players: 2, style: 'balanced',
    victory: 'territories', supply: true, rival: ['easy', 'medium', 'normal'], limit: [0, 0, 45],
    setup(S) { kit(S, [...KIT8, 'armory'], 4); for (const m of S.terr.m) if (m.id === 9 || m.id === 10) m.o = 1; }, // (the colony so far, with the Ammo Plant; the rival's chain: Lamp Street, Station Ground, Wren Landing)
    goals: [
      { kind: 'terrs', n: [3, 3, 4], text: 'Hold {n} territories', count: (P, S) => terrsHeld(S),
        hint: 'Make <b>Warbots</b>. Click a relay mast (or the <b>Territories</b> card, for the next one) → <b>Take it</b>.',
        ui: '#win-card, #sh-terr-send' },
      { kind: 'terrpost', n: 1, text: 'Build an Outpost at a mast you took', count: (P, S) => terrPosts(S),
        hint: 'Click a mast you took → <b>Build an Outpost here</b>. Its goods come from storage, no road: Workers walk out to it.',
        ui: '#win-card, #sh-terr-post' },
      { kind: 'cmdterr', n: 1, text: 'Give a commander territories to take',
        count: (P, S) => ((S.agroups || []).some((g) => g.owner === 0 && cmdOn(g) && g.ord.goal === 'terr') ? 1 : 0),
        hint: '<b>Assign a commander</b> on an army\'s card → <b>Take and keep territory</b>, click territories, then <b>Done</b>.',
        ui: '#agcards [data-a="cmd"], #cmd-terr, #banner-ok' },
      { kind: 'terrcut', n: 1, text: 'Put an enemy territory out of supply', count: (P, S) => (terrsCut(S) ? 1 : 0),
        hint: 'Click <b>Station Ground</b>\'s mast: taking it puts Wren Landing out of supply. Hold it 30 s.',
        ui: '#win-card, #sh-terr-send' },
      { kind: 'mnight', n: 1, text: 'Hold through a night at your Command Base',
        count: (P, S) => { const L = getE(P.lander); return L && !L.dead && localT(L.x + 0.5, L.y + 0.5) >= NIGHT_TO ? 1 : 0; },
        hint: '<b>Night in</b>, under the clock, counts down. Guns reach a tile less in the dark, except by a working building.',
        ui: '#clock' },
      { kind: 'terrwin', n: 1, text: 'Win by territories', count: (P, S) => (S.winner === 0 && S.endHow === 'territories' ? 1 : 0),
        hint: 'Hold 6 of the 10 for 10 min. <kbd>Tab</kbd> shows who holds each one. Take one of theirs to stop their clock.',
        ui: '#win-card, #sh-terr-send, #cmd-new-terr' },
    ],
  },
  {
    id: 'descent', name: 'Final Descent', chapter: 'War',
    brief: 'Deep canyons and an experienced rival. Use everything you have learned, and build Vulcan Bombers.',
    intro: [
      'This is the last mission. The map has high canyon rims with a river far below, and the rival is experienced.',
      'A <b>Keep</b> houses 25 warbots (6 fire from it) and toughens Walls near it. <b>Vulcan Bombers</b> fly from an Airfield.',
      'If their bombers come, a siren sounds. <b>Flak Guns</b> shoot down aircraft near the buildings they protect.',
      'Then free play: Domination, Uplinks, Territories, free-for-alls of 3-4 colonies, 2 vs 2 teams and Multiplayer. <b>Contingency</b> is a war for the whole globe, alone or with friends, where each side has a unit of its own.',
      'Custom Game picks the map, size and biome; Advanced has terrain, resources and the rest. Beaten rivals may surrender.',
    ],
    mode: 'versus', seed: 8803, size: 1, rough: 2, rich: 3, biome: 'polar', shape: SHAPE_PRESETS.findIndex((p) => p.grandCanyon), style: 'balanced', // (Canyon maze until it was removed)
    rival: ['easy', 'normal', 'normal'], rivalBonus: [0, 0, 4], limit: [0, 0, 60],
    setup(S) { kit(S, [...KIT8, 'armory'], 4); }, // (the colony so far, with Supply Lines' Ammo Plant: warbots and bombers run on Ammo)
    goals: [
      { kind: 'built', type: 'keep', n: 1,
        hint: '<b>Build</b> → <b>Defend</b> (<kbd>4</kbd>) → <b>Keep</b> (<kbd>K</kbd>): 6 warbots fire from it, and Walls near it get tougher.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='keep']" },
      { kind: 'built', type: 'flak', n: [1, 2, 2],
        hint: '<b>Defend</b> → <b>Flak Gun</b> (<kbd>F</kbd>), by what their bombers would hit. It shoots only aircraft.',
        ui: "#btn-build, #build-tabs [data-g='defend'], .bcard[data-t='flak']" },
      { kind: 'bots', type: 'bomber', n: 1, at: 'airfield',
        hint: '<b>Move</b> (<kbd>3</kbd>) → <b>Airfield</b> (<kbd>I</kbd>). Tap it → <b>Hangar</b>: Vulcan Bombers <b>+1</b>, then <b>Pipe Fuel to it</b>.',
        ui: ".bcard[data-t='airfield'], #sh-yard .order-row[data-k='bomber'] [data-d='1'], #sh-pipefuel" },
      { kind: 'staffa', n: 1, text: 'Turn on the Air commander',
        count: (P) => (P.staff && P.staff.a.on ? 1 : 0),
        hint: 'Click <b>Air commander</b> at the right, turn it on and tick what to bomb. It stays away from Flak Guns.',
        ui: '#agcards [data-k="a"], #st-on, #st-a-make' },
      { kind: 'stafft', n: 1, text: 'Send the Theater commander at their base',
        count: (P) => (P.staff && P.staff.t && P.staff.t.co >= 0 ? 1 : 0),
        hint: 'Click <b>Theater commander</b> at the right → <b>Pick an enemy base</b>, then click their base. Armies you send later join.',
        ui: '#agcards [data-k="t"], #st-pick' },
      { kind: 'capture',
        hint: 'Tap their base → <b>Drop bomb</b> (<kbd>Z</kbd>) to weaken it. <b>Army</b> (<kbd>Q</kbd>) → <b>All</b> (<kbd>4</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) right beside it.',
        ui: '#sh-bomb, #btn-attack, #ar-nall, #ar-hold' },
    ],
  },
];

/**
 * Missions that are built but not shown yet: nothing lists, counts or starts them till they join MISSIONS (showHeld, for
 * the tests and a look at one: before the Missions list opens). To show one for good, move it into MISSIONS behind `after`,
 * and add its id to tools/mission-data-test.js, its name to the README's and the guide's lists.
 */
const MISSIONS_HELD = [
  // The Walking Factory (SHAPE_PRESETS walker): boarding the old Accord machine, claiming it, holding it while it walks
  // its loop and builds Warbots, and taking it back from a rival.
  // Held since its map was taken out of the game (Dec 27 2026: `removed` in SHAPE_PRESETS): it can't be started till the map is back.
  {
    id: 'walker', after: 'ruins', name: 'The Walking Factory', chapter: 'First Contact',
    brief: 'An old Accord mobile factory stands shut down between you and a rival. Board it, claim it, and hold it while it walks and builds Warbots for you.',
    intro: [
      'The machine in the middle of the map is the Walking Factory. It stays shut down until someone claims it.',
      'Armed robots on its deck (inside its ring) count as aboard. With no enemy aboard, they claim it. One robot takes 15 seconds; more are faster.',
      'Tap it → <b>Send warbots aboard</b> (<kbd>E</kbd>), or select warbots and tap its deck. Robots sent aboard walk with it.',
      'Once claimed, it starts up, walks a loop around the middle of the map, and builds you a Warbot every 50 seconds.',
      'Enemy robots aboard stop it from building, then take your claim away. Keep guards on its deck.',
    ],
    mode: 'versus', seed: 5150, size: 0, rough: 1, rich: 3, biome: 'savanna', players: 2, style: 'balanced', shape: SHAPE_PRESETS.findIndex((p) => p.walker),
    rival: ['easy', 'easy', 'medium'], passive: [true, true, true], limit: [0, 0, 25],
    setup(S, diff) {
      kit(S, [...KIT8, 'armory'], 4); // (the colony so far, with an Ammo Plant)
      const L = getE(S.players[0].lander);
      for (let k = 0; k < mPick([4, 3, 2], diff); k++) enterBuilding(addBot(0, 'warbot', L.x, L.y), L);
      S.players[0].stats.startBots = S.players[0].stats.bots;
    },
    goals: [
      { kind: 'board', text: 'Send warbots aboard the Walking Factory', count: (P, S) => (S.walker && S.bots.some((u) => u.owner === 0 && walkerAboard(u)) ? 1 : 0),
        hint: 'Tap the Walking Factory in the middle of the map → <b>Send warbots aboard</b> (<kbd>E</kbd>).',
        ui: '#sh-board' },
      { kind: 'claim', text: 'Claim the Walking Factory', count: (P) => P.stats.walkerClaims || 0,
        hint: 'Keep armed robots on its deck, with no enemy aboard, until the ring around it fills in your color.',
        ui: '#sh-board' },
      { kind: 'walkerbots', n: [2, 3, 4], text: ['Let it build you a Warbot', 'Let it build you {n} Warbots'], count: (P) => P.stats.walkerBots || 0,
        hint: 'Hold it: keep guards on its deck (tap it → <b>Send warbots aboard</b>, <kbd>E</kbd>). Its line stops while enemies are aboard.',
        ui: '#sh-board' },
    ],
  },
];

/** Puts held mission `id` in its place among MISSIONS, for this page only: its index there, or -1. */
function showHeld(id) {
  const has = MISSIONS.findIndex((m) => m.id === id), def = MISSIONS_HELD.find((m) => m.id === id);
  if (has >= 0 || !def) return has;
  const at = MISSIONS.findIndex((m) => m.id === def.after) + 1;
  MISSIONS.splice(at, 0, def);
  return at;
}

/** For the Territories goals: how many player 0 holds. */
/** (Survey Lines) Is an enemy territory out of supply, or none left to put out of it (its home only)? */
function terrsCut(S) { return !!S.terr && (S.terr.m.some((m) => m.o > 0 && m.s >= SUP.warn) || !S.terr.m.some((m) => m.o > 0 && m.h < 0)); }
/** Outposts of yours at masts you took (not the one at home). A game saved before that rule has it done. */
function terrPosts(S) { return !S.terr ? 0 : !S.terr.post ? 1 : S.buildings.filter((b) => !b.dead && b.built && b.owner === 0 && b.type === 'outpost' && S.terr.m.some((m) => m.o === 0 && m.h < 0 && dist2(b.x, b.y, m.x, m.y) <= TERR.post * TERR.post)).length; }
function terrsHeld(S) { return S.terr ? S.terr.m.filter((m) => m.o === 0).length : 0; }
/** For the Uplinks goals: how many Uplinks player 0 holds right now (its land covers them, and none is jammed). */
function uplinksHeld(S) { return (S.uplinks || []).filter((u) => u.owner === 0 && !u.jam).length; }

function goalNeed(g, diff) { return mPick(g.n, diff) || 1; }

/** A building's name for `n` of them: "a Quarry", "2 Quarries", "2 Cement Works". */
function bldCount(type, n) {
  const name = BDEFS[type].name;
  if (n <= 1) return aOrAn(name);
  return `${n} ${/s$/.test(name) ? name : /[^aeiou]y$/.test(name) ? name.slice(0, -1) + 'ies' : name + 's'}`;
}

/**
 * A goal's objective text for `need` (shared by the mission screen and the game). A goal can give its own `text`
 * ("{n}" stands for the number), which every custom goal (one with a `count` function) does; [one, many] picks by
 * the number ("Clear a Murmur nest" / "Clear {n} Murmur nests").
 */
function goalLabel(g, need) {
  if (g.text) return String(Array.isArray(g.text) ? g.text[need > 1 ? 1 : 0] : g.text).replace(/\{n\}/g, need);
  switch (g.kind) {
    case 'built': return `Build ${bldCount(g.type, need)}`;
    case 'made': return `Make ${need} ${GOOD[g.good].name}${need !== 1 && (g.good === 'chip' || g.good === 'warhead') ? 's' : ''}`; // (Chips and Missiles count one by one)
    case 'bots': return g.type && need === 1 ? `Build ${aOrAn(BOTS[g.type].name)}` : `Build ${need} new ${g.type ? BOTS[g.type].plural : 'bots'}`;
    case 'own': return `Have ${need} ${BOTS[g.type].plural}`;
    case 'paths': return `${['', 'Lay', 'Surface'][g.tier]} ${need} ${['', 'road', 'asphalt road'][g.tier]} tiles`;
    case 'oneway': return `Make ${need} road tiles one-way`;
    case 'lights': return need > 1 ? `Put up ${need} traffic lights` : 'Put up a traffic light';
    case 'land': return `Claim ${need}% of the land`;
    case 'outposts': return need > 1 ? `Capture ${need} rival Outposts` : 'Capture a rival Outpost';
    case 'capture': return 'Capture the rival Command Base';
  }
  return '';
}

/** How far player 0 has got with goal g (see goalState); a custom goal counts with its own `count(P, S)`. */
function goalHave(g) {
  const P = S.players[0];
  if (g.count) return g.count(P, S) || 0;
  let have = 0;
  switch (g.kind) {
    case 'built': for (const b of S.buildings) if (!b.dead && b.owner === 0 && b.built && b.type === g.type) have++; break;
    case 'made': have = (P.made && P.made[g.good]) || 0; break;
    case 'bots': for (const k in P.madeBots || {}) if (!g.type || k === g.type) have += P.madeBots[k]; break;
    case 'own': for (const u of S.bots) if (!u.dead && u.owner === 0 && u.type === g.type) have++; break;
    case 'paths': for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === 0 && (S.pave[t] || 1) >= g.tier) have++; break;
    case 'oneway': for (let t = 0; t < S.W * S.H; t++) if (S.road[t] >= 2 && wayOwner(t) === 0) have++; break;
    case 'lights': for (const k in S.lights) if (S.lights[k].owner === 0) have++; break;
    case 'land': have = Math.floor(landShare(0) * 100); break;
    case 'outposts': have = P.stats.outposts || 0; break;
    case 'capture': have = S.winner === 0 ? 1 : 0; break;
  }
  return have;
}

/**
 * For the tutorial pointers: the sites of a `built` goal's type still going up when, once finished, they meet it (else
 * none). Meanwhile the goal waits for them, and the pointers say so instead of asking for another.
 */
function goalSites(g, diff) {
  // (Only for a building from the Build menu, its card in the goal's `ui`: not one that comes some other way, by air say.)
  if (g.kind !== 'built' || g.count || !new RegExp(`\\.bcard\\[data-t=['"]?${g.type}\\b`).test(g.ui || '')) return [];
  const sites = S.buildings.filter((b) => !b.dead && b.owner === 0 && !b.built && b.type === g.type);
  return sites.length && goalHave(g) + sites.length >= goalNeed(g, diff) ? sites : [];
}

/** A site with no road to storage and none being paved to it: its Lay road is still to do (see goalSites). */
function siteNeedsRoad(b) {
  if (b.unlinked !== true) return false;
  const r = roadRouteTo(0, b);
  return !(r && !r.length && r.pending);
}

/** Where a goal stands: { have, need, done, text }. (Counts of what stands now, like buildings, can drop again; the made and captured counts only grow.) */
function goalState(g, diff) {
  const need = goalNeed(g, diff), have = goalHave(g);
  return { have: Math.min(have, need), need, done: have >= need, text: goalLabel(g, need) };
}

/** The mission a game is playing (by its id, so a saved game finds it even if the campaign's order changes). */
function missionDef(M) { return (M && (MISSIONS.find((m) => m.id === M.id) || MISSIONS_HELD.find((m) => m.id === M.id) || MISSIONS[M.k])) || null; }

/**
 * Every goal of the running mission, where it stands. A goal once met stays met (M.got), so one that can come
 * undone (a flag recalled, a building lost) still counts, unless the goal says `hold` (it must hold at the end).
 * (The Goal card's asking notes one too, between the once-a-second checks: a mission is one device's game and is never
 * recorded, so nothing can part from it. A co-op scenario's goals are only noted by the game: scenGoals.)
 */
function missionStates(M) {
  const def = missionDef(M);
  if (!def) return [];
  M.got = M.got || [];
  return def.goals.map((g, i) => {
    const st = goalState(g, M.diff);
    if (st.done && !g.hold) M.got[i] = 1;
    else if (M.got[i] && !g.hold) { st.done = true; st.have = st.need; }
    return st;
  });
}

/**
 * The capture lock: taking the last rival's Command Base ends the game, which loses the mission if goals are still
 * open. So while any goal other than capturing it is unfinished, that base holds at 1 armor against player 0 (see
 * hitBuilding), and its panel says to finish the other goals first. Does rival base b, hit by player `by`, hold?
 */
function captureLocked(b, by) {
  const M = S.mission, def = missionDef(M);
  if (!def || M.result || by !== 0 || b.owner === 0 || b.type !== 'lander' || !S.players[b.owner] || S.players[b.owner].lander !== b.id) return false;
  // (With another rival still in, taking this one doesn't end the game: no lock.)
  if (S.players.some((P) => P.id !== 0 && P.id !== b.owner && !P.absent && !P.out && foes(P.id, 0))) return false;
  const states = missionStates(M);
  return def.goals.some((g, i) => g.kind !== 'capture' && !states[i].done);
}

/** (As the capture lock:) the player's winning clock of a Territories mission stops a second short while a goal other than winning by it is open. */
function terrWait() {
  const M = S.mission, def = missionDef(M);
  if (!def || M.result) return false;
  const st = missionStates(M);
  return def.goals.some((g, i) => g.kind !== 'terrwin' && !st[i].done);
}

/** Runs once a second while a mission is in play: success, or failure when the clock runs out. */
function checkMission() {
  const M = S.mission;
  if (!M || M.result) return;
  const def = missionDef(M);
  if (def && def.tick) def.tick(S, M);
  const states = missionStates(M);
  if (states.every((s) => s.done)) { M.result = 'won'; S.winner = 0; return; }
  if (M.limit && S.time >= M.limit) { M.result = 'lost'; M.why = 'time'; S.winner = 1; }
}

/** Settle the result when the game ends some other way (a Command Base captured). */
function finishMission() {
  const M = S.mission;
  if (!M || M.result) return;
  if (S.winner === 0 && missionStates(M).every((s) => s.done)) M.result = 'won';
  else { M.result = 'lost'; M.why = (S.endHow === 'uplinks' || S.endHow === 'territories') && S.winner > 0 ? S.endHow : S.winner === 1 || S.players[0].out ? 'lander' : 'goals'; }
}

/** newGame options for mission k at level diff (an index into DIFF_ORDER: 0 Settler to 4 Warlord). */
function missionOptions(k, diff) {
  const def = MISSIONS[k];
  return {
    seed: def.seed, mode: def.mode, size: def.size, rough: def.rough, rich: def.rich, biome: def.biome,
    difficulty: def.rival ? mPick(def.rival, diff) : 'normal',
    // (A map shape, more players, the rival's doctrine and a Nuclear race, for the missions that teach them.)
    movingNight: !!def.movingNight, localStorms: !!def.localStorms, // (js/skies.js)
    ...(def.fog ? { fog: true } : {}), // (Fog of war: FOG in js/sim.js)
    shape: def.shape || 0, players: def.players, style: def.style, nuke: !!def.nuke, events: !!def.events, drizzle: !!def.drizzle, mega: !!def.mega, upWin: !!def.upWin,
    layout: def.layout, caves: !!def.caves, under: def.under, // (caves under the map: js/caves.js; `under`: what a mission sets up in them)
    setup(S) {
      // Settler starts with more in the Command Base, Commander and Warlord with less.
      const L = getE(S.players[0].lander);
      const k2 = [1.5, 1.25, 1, 0.75, 0.6][diff];
      for (const g in L.stock) L.stock[g] = Math.round(L.stock[g] * k2);
      if (def.rivalBonus && !S.players[1].absent) {
        const R2 = getE(S.players[1].lander);
        for (const g in R2.stock) R2.stock[g] += mPick(def.rivalBonus, diff);
      }
      // What this mission switches on that missions otherwise leave out (see nukeOn, warOn, labOn, refitOn, updateEvents).
      S.mission = { k, id: def.id, diff, lv5: 1, limit: mLimit(def, diff) * 60, nuke: !!def.nuke, war: !!def.war, lab: !!def.lab, refit: !!def.refit, events: !!def.events, drizzle: !!def.drizzle, mega: !!def.mega, pressOn: !!def.pressOn, bold: !!def.bold };
      if (def.moveBase) S.settings.moveBase = true; // (the Moveable Command Base: baseMoveOn)
      if (def.advanced) S.mission.advanced = true; // (Titanium: advOn; written only when on, so the other missions' saves read as before)
      // The Murmur, only where the mission asks (its murmur: 'quiet' or 'active'; the older wildlife flag is Active). None on the moon.
      if (def.murmur || def.wildlife) murmurStart(def.murmur || 'active');
      // (A way to win other than capture: newGame sets one only outside missions. The Uplinks go where free play puts them.)
      if (def.victory && S.mode === 'versus') { S.victory = def.victory; if (def.victory === 'uplinks') placeUplinks(S.seed); if (def.victory === 'territories' && (typeof ttyPlace !== 'function' || !ttyPlace(S.seed))) delete S.victory; if (def.supply && S.terr) { S.settings.supply = true; S.terr.sup = { b: [] }; } }
      // (A rival that never attacks, at the levels the mission says: passive [Settler, Colonist, Commander].)
      if (def.passive && mPick(def.passive, diff)) for (const P of S.players) if (P.id !== 0) P.passive = true;
      if (def.setup) def.setup(S, diff);
    },
  };
}

/* --- campaign progress --- */

/** The campaign: which missions are finished at which difficulty. Every mission is open. */
function loadCampaign() {
  try {
    const c = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || '{}');
    const done = c.done && typeof c.done === 'object' ? c.done : {};
    // (Progress from the three old levels: Easy, Normal and Hard ticks move to Settler, Colonist and Commander.)
    if (c.lv !== 5) {
      for (const id in done) {
        const old = Array.isArray(done[id]) ? done[id] : [], now = [false, false, false, false, false];
        old.forEach((v, d) => { if (v && MISSION_OLD_DIFF[d] != null) now[MISSION_OLD_DIFF[d]] = true; });
        done[id] = now;
      }
      saveCampaign({ lv: 5, unlocked: MISSIONS.length - 1, done });
    }
    return { lv: 5, unlocked: MISSIONS.length - 1, done };
  } catch (e) { return { lv: 5, unlocked: MISSIONS.length - 1, done: {} }; }
}

function saveCampaign(c) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(c)); } catch (e) { /* storage unavailable */ }
}

/** Record a finished mission; returns the campaign progress. */
function completeMission(k, diff) {
  const c = loadCampaign();
  const id = MISSIONS[k].id;
  c.done[id] = c.done[id] || [false, false, false, false, false];
  c.done[id][diff] = true;
  saveCampaign(c);
  return c;
}


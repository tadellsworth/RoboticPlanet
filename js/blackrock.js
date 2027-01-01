'use strict';
/*
 * Blackrock (SHAPE_PRESETS rock; IDEAS.md): a war under the ground, for two to four. There is no surface. This file holds the
 * map and what is its own. Every hook in the shared files asks S.brock first, so no other map runs any of it.
 *
 * - The grid is that of any game with caves (js/caves.js): the surface's rows, solid rock here from edge to edge and never
 *   shown, then the caves' rows below them. So surveys, tunnels, hidden caves, Quakes and the Underway work as they do there.
 * - Each colony starts in a sealed home cavern with a Tunneler and a Grove Lamp. Smaller caves lie hidden in the rock round it.
 * - The plan is fixed; the seed shapes each cave and deals out what the ones at a like distance hold. Every colony has the same
 *   caves at the same distances: half a turn for two, quarter turns for three or four (with three, one home is empty).
 *
 * - Mushroom groves (R_STALK on S.brock.grove): cut for Fiber, and they grow back where they stood. They glow (js/blackrock-ui.js).
 * - Underground rivers cross some caves from wall to wall: Water for a Water Pump, and robots need a bridge to the far bank.
 * - With the Murmur on, about one cave in five has a nest, never one of the first caves round a home.
 *
 * S.brock: { v, homes: the cave ids of the home caverns in player order (the spare one last), mid: the middle cave's id,  grove: the groves' tiles, ear: what each Listening Post hears
 * march, { b: the post, p: whose, a: which way (0..7, east first, on round through south), n: tiles off, t: when, m: when its owner was last told } }
 *
 * - Listening Post: hears a dig (tunHear) and unseen enemies on the move within BROCK.hear tiles.
 * - Darkness (S.brock.dk): Fog of war kept tile by tile, whose light stops at rock (brockLook). Work Lights keep ground lit; Mortar Pits fire only at what their side sees.
 * - Seismic Charge: a mine in a cave's floor. An enemy dig that comes near collapses, with its Tunneler (brockMines).
 * - Blast Door: a Gate for a dug tunnel. Breaching charge: a Tunneler blows open the last BROCK.charge.tiles of its dig at once.
 */
const BROCK = {
  ver: 1, seed: 0xb10c,
  // The plan for the first colony (the bottom of the map; bottom left for four): [x, y, radius]. home; near: a first dig away; far: the rest; mid: the middle.
  small: { W: 60, H: 84, home: [47, 65, 8.6], near: [[29, 73, 4.4], [49, 47, 4.2], [33, 54, 4.0]], far: [[13, 70, 4.4], [49, 23, 3.6], [19, 55, 3.9], [7, 49, 3.2]], mid: [30, 42, 5.2] },
  big: { W: 96, H: 96, home: [17, 78, 8.6], near: [[11, 57, 4.4], [39, 84, 4.4], [31, 60, 4.1], [20, 62, 2.7]], far: [[43, 66, 4.0], [20, 49, 3.9], [37, 54, 3.2], [33, 74, 2.8]], mid: [48, 48, 5.2] },
  // What they hold, dealt by the seed within each ring (tiles). Uranium (Nuclear race) lies in the middle cave alone, Titanium (if on) in one far cave for each colony; the rest of both in the Underway (`metal`).
  hold: { home: { ore: 14, crystal: 12, stone: 8 }, mid: { ore: 16, crystal: 14, uranium: 4 },
    near: [{ ore: 12, oil: 3 }, { ore: 10, crystal: 11 }, { crystal: 12, grove: 9 }, { ore: 8, stone: 6 }],
    far: [{ crystal: 10, titanium: 1 }, { ore: 12 }, { grove: 9, stone: 5 }, { ore: 9, crystal: 6 }] },
  river: { off: 1.7, half: 1.02, bank: 5 }, // (in the first of the far caves: how far off its middle it runs, half its width, the least floor on its far side)
  nests: { small: [1, 1], big: [2, 0], off: 26 }, // off: tiles from any home, at least; how many sets of far caves have a nest, and whether the middle one does
  // What a tile of the two rare metals holds here, in the caves and down in the Underway, and its groups of Titanium there, two tiles each, one by each way in (the owner, Jan 1 2027: Uranium really rare, Titanium a little less so).
  metal: { uranium: 6, titanium: 30, deepUranium: 8, titan: { most: 4, amount: 21, near: 12, apart: 11 } },
  rich: 2.5, wall: 3, edge: 3, // how much more a tile holds than on the surface; tiles of rock kept between caves, and at the map's edge
  stock: { fiber: 124, fuel: 40, stone: 12, cement: 26, alloy: 12 }, // what a colony lands with here, on top of START_STOCK
  dig: 12, reach: 25, down: 300, downFrom: 20, // seconds to dig a tile; tiles a Survey reaches; seconds down to the Underway, from a cave this near the middle
  hear: 18, tell: 60, // tiles a Listening Post hears; seconds between its messages about marching
  charge: { tiles: 3, fuse: 3, cost: { ammo: 4 } }, // the breaching charge
  mine: { falls: 8 }, // a Seismic Charge: how many of a dig's last tiles fall in (how near one has to come: BDEFS.seismic.trig)
  // The dark: how many tiles of it each thing lights (a Work Light: BDEFS.worklight.light). A gun lights `gun` more than it shoots, but a Mortar Pit no more than a building.
  dark: { bot: 4, tunneler: 5, gun: 1, bld: 4, mil: 6, base: 7, lamp: 5, grove: 2 },
  lamp: [-6, 1], tunneler: [3, 0], // where they start, from the Command Base
};

/** The colors of a colony's Work Lights (S.players[p].lamp; the first unless it picks another): [name, as a color on the page, the light on the ground]. */
const LAMP_COLORS = {
  warm: ['Warm white', '#ffdcae', [1, 0.82, 0.58]], orange: ['Mining orange', '#ff8a2c', [1, 0.52, 0.18]], amber: ['Amber', '#ffc02e', [1, 0.74, 0.24]],
  cold: ['Cold white', '#cfe6ff', [0.76, 0.89, 1]], red: ['Warning red', '#ff2a1c', [1, 0.2, 0.14]], green: ['Toxic green', '#7dff6a', [0.46, 1, 0.38]],
};

/** Its size: one for two colonies, one for more. */
function brockDims(st) { const L = st.players > 2 ? BROCK.big : BROCK.small; return { W: L.W, H: L.H }; }
/** The surface (generateMap): solid rock. The colonies' places are in the caves' rows, which brockStart adds. */
function brockMap(seed, W, H, cfg) {
  const N = W * H, L = cfg.players > 2 ? BROCK.big : BROCK.small, at = brockTurns(L.home[0], L.home[1], W, H, cfg.players > 2);
  return { terrain: new Uint8Array(N).fill(T_ROCK), res: new Uint8Array(N), amt: new Uint8Array(N), grow: new Float32Array(N).fill(1), elev: new Uint8Array(N), ramp: new Uint8Array(N), fert: new Uint8Array(N),
    bases: at.map(([x, y]) => ({ x, y: y + H + UG.gap })).slice(0, cfg.players), spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null, brock: { four: cfg.players > 2 } };
}
/** Spot (x, y) of the plan with its twins, in player order. */
function brockTurns(x, y, W, H, four) {
  if (!four) return [[x, y], [W - 1 - x, H - 1 - y]];
  const out = [[x, y]];
  for (let r = 1, a = x, b = y; r < 4; r++) { [a, b] = [W - 1 - b, a]; out.push([a, b]); }
  return out;
}
/** A new game on it (layGame, before the colonies land): the caves' rows, every cave, and what is in it. */
function brockStart(m) {
  const O = BROCK, W = S.W, H = S.H, N = W * H, k = H + UG.gap, rows = k + H, L = m.four ? O.big : O.small, rng = makeRng((S.seed ^ O.seed) >>> 0);
  const turns = (x, y) => brockTurns(x, y, W, H, m.four), deep = (x, y) => (y + k) * W + x, KIND = { grove: R_STALK, ore: R_ORE, crystal: R_CRYSTAL, stone: R_BOULDER, oil: R_OIL, uranium: R_URANIUM, titanium: R_TITANIUM };
  ugGrow(N, W * rows);
  S.cave = new Uint8Array(W * rows).fill(2, N);
  S.ug = { rows, k, c: [] };
  S.brock = { v: O.ver, homes: [], mid: 0, dk: 1 };
  const deal = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  S.brock.grove = [];
  const plan = [{ at: L.home, hold: O.hold.home, home: 1 }, { at: L.mid, hold: O.hold.mid, mid: 1 }, ...deal(O.hold.near.slice(0, L.near.length)).map((hold, i) => ({ at: L.near[i], hold })), ...deal(O.hold.far.slice(0, L.far.length)).map((hold, i) => ({ at: L.far[i], hold, far: 1, river: i === 0 ? 1 : 0 }))];
  const inPlan = (x, y) => x >= O.edge && y >= O.edge && x < W - O.edge && y < H - O.edge;
  // Room for every home and the middle first, then the caves round them: rock stays between any two.
  plan.forEach((q, g) => {
    let [cx, cy, r] = q.at, mids = q.mid ? [[cx, cy]] : turns(cx, cy);
    const clear = (x, y) => {
      if (!inPlan(x, y)) return false;
      const at = turns(x, y);
      if (!q.mid && at.some(([c, d], n) => at.some(([a, b], j) => j < n && Math.abs(c - a) <= O.wall && Math.abs(d - b) <= O.wall))) return false;
      for (let dj = -O.wall; dj <= O.wall; dj++) for (let di = -O.wall; di <= O.wall; di++) if (inPlan(x + di, y + dj) && S.cave[deep(x + di, y + dj)] === 1) return false;
      return true;
    };
    let blob = null;
    const least = Math.round(Math.PI * r * r * 0.8);
    for (let n = 0; n < 16 && (!blob || blob.length < least); n++) { const b = ugBlob(cx, cy, r, rng, clear); if (!blob || b.length > blob.length) blob = b; }
    // (hemmed in by the caves before it: a little to one side, where there is the most room)
    if (blob.length < least && !q.home && !q.mid) {
      const [x0, y0] = q.at;
      for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const s = ugBlob(x0 + a, y0 + b, r, rng, clear); if (s.length > blob.length) { blob = s; cx = x0 + a; cy = y0 + b; } }
      mids = turns(cx, cy);
    }
    if (q.home) { // (all of the ground its first buildings stand on)
      const has = new Set(blob.map(([x, y]) => y * W + x)), R = Math.floor(r - 1.6);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R && !has.has((cy + j) * W + cx + i)) blob.push([cx + i, cy + j]);
    }
    const floor = new Set(blob.map(([x, y]) => y * W + x));
    if (q.mid) for (const [x, y] of blob) for (const [a, b] of turns(x, y)) floor.add(b * W + a); // (the middle one is its own twin)
    const own = [...floor].sort((a, b) => a - b), round = (t) => { let n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && floor.has(t + dj * W + di)) n++; return n; };
    const wet = q.river ? brockRiver(own, cx, cy, rng) : new Set();
    const twins = (t) => (q.mid ? turns(t % W, (t / W) | 0).map(([a, b]) => b * W + a) : [t]), res = new Map(), keep = q.home ? 4.6 : 1.5;
    for (const kind of ['oil', 'uranium', 'titanium', 'grove', 'ore', 'crystal', 'stone']) { // (the rare ones first: a small cave can run out of room)
      const n = q.hold[kind] || 0;
      if (!n || (kind === 'uranium' && !S.settings.nuke) || (kind === 'titanium' && !advOn())) continue;
      const free = (t) => !res.has(t) && !wet.has(t) && dist2(t % W, (t / W) | 0, cx, cy) >= keep * keep, wall = own.filter((t) => free(t) && round(t) < 7 && round(t) > 2);
      if (!wall.length) continue;
      // (a home's fields: each on a side of its own, clear of the lamp's)
      const a = q.home ? brockSide(wall, cx, cy, kind) : wall[Math.floor(rng() * wall.length)], ax = a % W, ay = (a / W) | 0;
      const near = own.filter(free).map((t) => [dist2(t % W, (t / W) | 0, ax, ay) + rng() * 2, t]).sort((p, s) => p[0] - s[0] || p[1] - s[1]);
      let laid = 0;
      for (const [, t] of near) { if (laid >= n) break; if (res.has(t)) continue; for (const u of twins(t)) if (!res.has(u)) { res.set(u, KIND[kind]); laid++; } }
    }
    const amount = (g2) => O.metal[RES[g2].key] || clamp(Math.round(RES[g2].amount * (RESOURCE_PRESETS[S.settings.rich] || RESOURCE_PRESETS[DEFAULT_RICH]).amount * (q.home ? 1.4 : O.rich) * (g2 === R_CRYSTAL && modOn('crystal') ? MODS.crystal.keep : 1)), 1, 255);
    mids.forEach(([x, y], n) => {
      const c = { id: S.ug.c.length + 1, x, y, r: 0, n: own.length, g: g + 1, op: q.home ? 1 : 0, nat: 0, kn: S.players.map((P) => (q.home && n === P.id ? 3 : 0)) };
      const turn = (t) => (q.mid ? [t % W, (t / W) | 0] : turns(t % W, (t / W) | 0)[n]);
      for (const t of own) { const [a, b] = turn(t), u = deep(a, b); S.terrain[u] = wet.has(t) ? T_WATER : T_GROUND; S.cave[u] = 1; c.r = Math.max(c.r, Math.ceil(Math.sqrt(dist2(a, b, x, y)))); }
      for (const [t, kind] of res) { const [a, b] = turn(t), u = deep(a, b); S.res[u] = kind; S.amt[u] = kind === R_STALK ? RES[R_STALK].amount : amount(kind); if (kind === R_STALK) S.brock.grove.push(u); }
      if (q.far) c.far = g; // (for its nests, below)
      S.ug.c.push(c);
      if (q.home) S.brock.homes.push(c.id); else if (q.mid) S.brock.mid = c.id;
    });
  });
}
/** The river across a cave's floor `own` (middle cx, cy): the tiles under water, wall to wall, with floor on both sides. */
function brockRiver(own, cx, cy, rng) {
  const O = BROCK.river, W = S.W; let best = new Set();
  for (let n = 0; n < 24; n++) {
    const a = rng() * 2 * Math.PI, nx = dcos(a), ny = dsin(a), d = (t) => ((t % W) - cx) * nx + (((t / W) | 0) - cy) * ny - O.off;
    const wet = new Set(own.filter((t) => Math.abs(d(t)) <= O.half)), past = own.filter((t) => d(t) > O.half).length;
    if (wet.size > 6 && past >= O.bank) return wet;
    if (past >= 3 && wet.size > best.size) best = wet;
  }
  return best;
}
/** Is tile t part of a mushroom grove? (Cut down, it grows back there: harvestStep's end, js/sim.js.) */
function brockGrove(t) { return S.brock.grove.includes(t); }
/** The Murmur's nests (with it on): in whole sets of the far caves, so that every colony has them at the same distances, and on a small map in the middle. */
function brockNests() {
  if (!S.wildlife || !S.mur) return;
  const G = S.brock, W = S.W, H = ugTop(), four = G.homes.length > 2, [sets, mid] = BROCK.nests[four ? 'big' : 'small'], rng = makeRng((S.seed ^ BROCK.seed ^ 0x51) >>> 0);
  const roomy = (u) => S.terrain[u] === T_GROUND && !S.res[u] && !S.bAt[u] && [u - 1, u + 1, u - W, u + W].every((v) => S.terrain[v] === T_GROUND && !S.res[v]);
  const by = new Map(); for (const c of S.ug.c) if (c.far && G.homes.every((h) => dist2(c.x, c.y, S.ug.c[h - 1].x, S.ug.c[h - 1].y) >= sq(BROCK.nests.off))) { if (!by.has(c.far)) by.set(c.far, []); by.get(c.far).push(c); }
  const order = [...by.values()].map((l) => [rng(), l]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), nest = (u) => {
    const b = addBuilding(wildOwner(), 'nest', u % W, (u / W) | 0, true);
    b.level = 1;
    for (const g in WILD.loot) b.stock[g] = WILD.loot[g];
    for (let q = 0; q < WILD.guards + 1; q++) spawnCritter(b, 'scuttler');
    murmurAdopt(b);
  };
  let left = sets;
  for (const l of order) {
    if (!left) break;
    const spots = ugTiles(l[0]).filter(roomy); if (!spots.length) continue;
    const f = ugFold(spots[Math.floor(rng() * spots.length)]);
    for (const [x, y] of brockTurns(f % W, (f / W) | 0, W, H, four)) nest(tIdx(x, y + S.ug.k));
    left--;
  }
  if (mid) { const c = S.ug.c[G.mid - 1], spots = ugTiles(c).filter(roomy).sort((a, b) => dist2(a % W, ((a / W) | 0) - S.ug.k, (W - 1) / 2, (H - 1) / 2) - dist2(b % W, ((b / W) | 0) - S.ug.k, (W - 1) / 2, (H - 1) / 2) || a - b); if (spots.length) nest(spots[0]); }
}
/** Of a home's wall tiles, the one its field of `kind` starts from: up left, up right, down right (the lamp has the left). */
function brockSide(wall, cx, cy, kind) {
  const [dx, dy] = { ore: [-0.5, -0.9], crystal: [0.8, -0.6], stone: [0.6, 0.8] }[kind] || [0, 1];
  let best = wall[0], bs = -Infinity;
  for (const t of wall) { const s = (t % S.W - cx) * dx + (((t / S.W) | 0) - cy) * dy; if (s > bs) { bs = s; best = t; } }
  return best;
}
/** Once the colonies are down (layGame): their stock, the Tunneler and the Grove Lamp, turned as each home is. */
function brockHomes() {
  const O = BROCK, four = S.brock.homes.length > 2, spin = (p, [x, y]) => { if (!four) return p ? [-x, -y] : [x, y]; let a = x, b = y; for (let r = 0; r < p; r++) [a, b] = [-b, a]; return [a, b]; };
  for (const P of S.players) {
    const L = P.absent ? null : getE(P.lander);
    if (!L) continue;
    for (const g in O.stock) L.stock[g] = (L.stock[g] || 0) + O.stock[g];
    const [a, b] = spin(P.id, O.lamp), [c, d] = spin(P.id, O.tunneler);
    addBuilding(P.id, 'grovelamp', L.x + a, L.y + b, true);
    addBot(P.id, 'tunneler', L.x + c, L.y + d);
  }
}
/** The last of a new game (layGame): any layer made since is grown to the whole grid. */
function brockLast() { ugGrow(S.W * ugTop(), S.W * S.ug.rows); for (const c of S.ug.c) while (c.kn.length < S.players.length) c.kn.push(0); computeZones(); brockNests(); for (const c of S.ug.c) delete c.far; // (kn: the Murmur is a player too, and joined since)
  computeTerritory(); }
/** Is cave c over the Underway: the middle one, or one next to it? */
function brockOver(c) { return !!c && Math.sqrt(dist2(c.x, c.y, (S.W - 1) / 2, (ugTop() - 1) / 2)) <= BROCK.downFrom; }
/** The setup of a game on it: no weather and nothing from the sky. */
function brockOpts(o) {
  return { ...o, fog: true, events: false, movingNight: false, localStorms: false, caves: false, upWin: false, greenWin: false, moveBase: false, supply: false, victory: o.victory === 'domination' ? 'domination' : 'capture',
    mods: Array.isArray(o.mods) ? o.mods.filter((k) => k !== 'dust') : o.mods };
}
/** Why building `type` can't be built on it at all ('' if it can): spaceOff asks. */
function brockOff(type) {
  const d = BDEFS[type];
  if (!d) return '';
  if (d.airfield || d.mast) return 'No aircraft on this map: it is underground.';
  if (d.flak) return 'No Flak Gun on this map: there are no aircraft.';
  if (type === 'munitions' || d.missile) return 'No Missiles on this map: it is underground.';
  if (d.lance || d.mdriver || d.catcher || d.lift || d.gup || d.atmos || d.rsv || d.lvl || d.coreworks) return `No ${d.name} on this map: it needs the surface.`;
  if (d.terminal) return 'No Trade Posts on this map.';
  if (d.port || d.coast) return 'There is no water here for ships.';
  return '';
}

/* ------------------------------------------------------------------ the dark */

/** Is this a game with the dark? (Those begun before Jan 1 2027 have none.) */
function brockDark() { return !!(S && S.brock && S.brock.dk && S.fog); }
/** How many tiles robot or building e lights. */
function brockSight(e) {
  const D = BROCK.dark, b = BDEFS[e.type], g = (d) => (d.range && !d.minRange ? d.range + D.gun : 0);
  if (b) return !e.built ? 0 : b.light || (e.type === 'lander' ? D.base : Math.max(b.lamp ? D.lamp : b.mil ? D.mil : D.bld, g(b)));
  const u = BOTS[e.type];
  return Math.max(u.tunneler ? D.tunneler : D.bot, g(u));
}
const _brockRays = new Map();
/** The lines from a tile to every tile up to r off, kept for each r: [di, dj, the tiles on the way as di, dj, ...], stepped as ugRock steps them. */
function brockRays(r) {
  let L = _brockRays.get(r);
  if (!L) {
    _brockRays.set(r, L = []); const m = Math.ceil(r), r2 = (r + 0.3) * (r + 0.3);
    for (let b = -m; b <= m; b++) for (let a = -m; a <= m; a++) {
      if (a * a + b * b > r2) continue;
      const l = [], n = Math.ceil(Math.sqrt(a * a + b * b) * 4);
      for (let k = 1; k < n; k++) { const i = Math.floor(0.5 + (a * k) / n), q = Math.floor(0.5 + (b * k) / n); if ((i || q) && (i !== a || q !== b)) l.push(i, q); }
      L.push([a, b, l]);
    }
  }
  return L;
}
/** Every tile lit from (x, y) up to r tiles away: f(tile). Rock stops it, as it stops a shot (ugRock); the face of the rock is lit. */
function brockShine(x, y, r, f) {
  const W = S.W, i = Math.floor(x), j = Math.floor(y), C = S.cave, G = S.terrain, top = S.H, low = mapRows();
  for (const [a, b, l] of brockRays(r)) {
    if (i + a < 0 || i + a >= W || j + b < top || j + b >= low) continue;
    let run = 0, ok = true;
    for (let k = 0; k < l.length; k += 2) { const t = (j + l[k + 1]) * W + i + l[k]; if (C[t] === 2 || G[t] === T_ROCK) { if (++run > 1) { ok = false; break; } } else run = 0; }
    if (ok) f((j + b) * W + i + a);
  }
}
/** What player p (with their allies) has lit now, for fogLook: f(tile, 1). The Glowcaps they have found light the ground round them. */
function brockLook(p, f) {
  const done = new Set(), g = (t) => f(t, 1), eye = (x, y, r) => { const k = (Math.floor(y) * S.W + Math.floor(x)) * 64 + Math.round(r * 2); if (r && ugRow(y) && !done.has(k)) { done.add(k); brockShine(x, y, r, g); } };
  for (const b of S.buildings) if (!b.dead && b.owner >= 0 && !isWild(b.owner) && !foes(b.owner, p)) { const c = bCentre(b); eye(c.x, c.y, brockSight(b)); }
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && !isWild(u.owner) && !foes(u.owner, p)) eye(u.x, u.y, brockSight(u));
  for (const t of S.brock.grove) if (S.res[t] === R_STALK && fogSeen(p, t)) eye(t % S.W, (t / S.W) | 0, BROCK.dark.grove);
}

/* ------------------------------------------------------------------ listening, breaching, closing a tunnel */

const BROCK_WAYS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
/** Can colony p see tile t of the caves: in a cave it knows, or a tunnel it knows of? */
function brockSees(p, t) { const c = ugCaveAt(t); return c ? ugKnows(p, c) >= 3 : wkAt(t).some((T) => wkKnows(p, T)); }
/** Once a second: an enemy Tunneler digging within reach of a Seismic Charge sets off the nearest one. One charge for one dig. */
function brockMines() {
  const M = S.buildings.filter((b) => !b.dead && b.built && b.type === 'seismic' && b.owner >= 0), r = BDEFS.seismic.trig;
  if (!M.length) return;
  for (const u of S.bots.slice()) {
    if (u.dead || !u.tnF || !u.task || u.task.type !== 'bore') continue;
    const T = tunById(u.tnF);
    if (!T || !T.wk) continue;
    let best = null, bd = r * r + 0.01;
    for (const b of M) { const d = dist2(u.x, u.y, b.x + 0.5, b.y + 0.5); if (!b.dead && d < bd && foes(b.owner, u.owner)) { bd = d; best = b; } }
    if (best) brockMineBlow(best, u, T);
  }
}
/** Seismic Charge b goes off under Tunneler u's dig, tunnel T: its last BROCK.mine.falls tiles are rock again, and who is in them is lost. The charge is used up. */
function brockMineBlow(b, u, T) {
  const p = b.owner, e = u.task.e || 0, f = wkFace(T, e), len = CAVE.len, P = S.players[p];
  addFx('mineshock', b.x + 0.5, b.y + 0.5, { life: 1.5, r: BDEFS.seismic.trig }); addFx('boom', b.x + 0.5, b.y + 0.5, { r: 1 }); sfx('boom', b.x + 0.5, b.y + 0.5);
  destroyBuilding(b, false, true);
  if (P && P.stats) P.stats.mines = (P.stats.mines || 0) + 1;
  postMsg(p, 'Your Seismic Charge went off and destroyed an enemy Tunneler. It is used up. Build another one to stay protected.', b.x, b.y, 'good');
  CAVE.len = BROCK.mine.falls;
  try { tunCaveIn(T, clamp(e ? f + 1 : f - 1, 1, Math.max(1, wkTop(T))), p, 'a Seismic Charge'); } finally { CAVE.len = len; }
  if (!u.dead) killFrom(p, u); // (it had only begun: still on its own cave's floor)
}
/** Once a second: each Listening Post hears the nearest unseen enemy on the move within reach. */
function brockTick() {
  brockMines();
  const G = S.brock, posts = S.buildings.filter((b) => !b.dead && b.built && b.type === 'earpost' && b.owner >= 0), old = G.ear || [], r2 = BROCK.hear * BROCK.hear;
  if (!posts.length) { if (G.ear) delete G.ear; return; }
  const out = [], foe = S.bots.filter((u) => !u.dead && !u.inside && !u.tnF && u.moved && ugRow(u.y) && !ucRow(u.y));
  for (const b of posts) {
    const e = old.find((q) => q.b === b.id && q.p === b.owner) || { b: b.id, p: b.owner, a: 0, n: 0, t: -1e9, m: -1e9 };
    let best = null, bd = r2 + 0.01;
    for (const u of foe) { const d = dist2(u.x, u.y, b.x + 0.5, b.y + 0.5); if (d < bd && foes(b.owner, u.owner) && !brockSees(b.owner, botTile(u))) { bd = d; best = u; } }
    if (best) {
      e.a = ((Math.round((datan2(best.y - b.y - 0.5, best.x - b.x - 0.5) * 4) / Math.PI) % 8) + 8) % 8; e.n = Math.max(1, Math.round(Math.sqrt(bd))); e.t = S.time;
      const P = S.players[b.owner];
      if (P && !P.absent && S.time - Math.max(...old.filter((q) => q.p === e.p).map((q) => q.m), e.m) >= BROCK.tell) { e.m = S.time; if (!P.ai) postMsg(b.owner, `Your Listening Post hears enemies marching, ${e.n} tiles to the ${BROCK_WAYS[e.a]}.`, b.x, b.y, 'warn'); }
    }
    out.push(e);
  }
  G.ear = out;
}
/** Where the rock ahead of tunnel T's face ends: the step that is open floor already (or its last), and how many tiles of rock are left up to it. */
function brockAhead(T) {
  let k = T.d, n = 0;
  for (; k < T.p.length; k++) { if (S.terrain[wkFloor(T, k)] === T_ROCK) n++; else if (n) return { k, n }; } // (its first steps can lie on the floor it starts from)
  return { k: T.p.length - 1, n };
}
/** Why Tunneler u of colony p can't use its breaching charge now ('' if it can). */
function brockBreachWhy(p, u) {
  const C = BROCK.charge, T = u && u.tnF ? tunById(u.tnF) : null, left = T ? brockAhead(T).n : 0;
  if (!S.brock) return 'Breaching charges are for Blackrock only.';
  if (!T || T.op || (T.cv && T.cv.length) || !u.task || u.task.type !== 'bore') return 'The Tunneler has to be digging a tunnel.';
  if (u.task.br !== undefined) return 'The charge is already set.';
  if (left > C.tiles) return `Too far: ${left} tiles are left. It blows open the last ${C.tiles}.`;
  if (!canPay(p, C.cost)) return `A breaching charge takes ${costText(C.cost)}.`;
  return '';
}
/** Tunneler u sets its charge ('' or why not). */
function brockBreach(p, u) {
  const why = brockBreachWhy(p, u);
  if (why) return why;
  for (const g in BROCK.charge.cost) takeGood(p, g, BROCK.charge.cost[g]);
  u.task.br = BROCK.charge.fuse;
  return '';
}
/** Its charge burns down (wkStep), and what is left of tunnel T opens at once. */
function brockBlow(u, T, dt) {
  const t = u.task; t.br -= dt; u.working = 1; u.path = null; u.vel = 0; u.bStat = `Breaching charge: ${Math.max(0, Math.ceil(t.br))} s`;
  if (t.br > 0) return;
  delete t.br;
  const last = brockAhead(T).k, end = wkFloor(T, last);
  if (last < T.p.length - 1 && !tunEndWhy(end)) { T.p.length = last + 1; T.p[last] = end; } // (a cave's floor, met sooner than planned)
  for (let k = T.d; k <= last; k++) { const f = wkFloor(T, k); addFx('boom', (f % S.W) + (T.wide ? 1 : 0.5), ((f / S.W) | 0) + (T.wide ? 1 : 0.5), { r: T.wide ? 1.8 : 1.2 }); }
  T.d = last + 1; T.acc = 0; T.fu = 0;
  tunHear(T, ugFold(T.p[last]));
  if (T.d < T.p.length) { wkBroke(T, wkSync().dug); wkThrough(T); }
  if (T.d >= T.p.length) wkDone(u, T);
}
/** A Blast Door just placed in an extra large tunnel gets its other half on the tile beside it. */
function brockDoorPair(p, b) {
  const W = S.W, t = tIdx(b.x, b.y);
  for (const T of wkAt(t)) {
    if (!T.wide) continue;
    for (let k = 1; k < Math.min(T.d, T.p.length); k++) {
      const f = wkFloor(T, k), a = wkFloor(T, k - 1), i = (t % W) - (f % W), j = ((t / W) | 0) - ((f / W) | 0);
      if (i < 0 || i > 1 || j < 0 || j > 1) continue;
      const across = Math.abs((f % W) - (a % W)) >= Math.abs(((f / W) | 0) - ((a / W) | 0)), q = across ? (j ? t - W : t + W) : i ? t - 1 : t + 1;
      if (!S.bAt[q]) { const r = placeSite(p, 'blastdoor', q % W, (q / W) | 0); if (r.ok) r.building.placedAt = S.time; }
      return;
    }
  }
}

/* ------------------------------------------------------------------ the check of a multiplayer game, and of a save */

function brockHash(int, num) { const G = S.brock; int(G.v); int(G.mid); for (const c of G.homes) int(c); for (const t of G.grove) int(t); for (const e of G.ear || []) { int(e.b); int(e.a); int(e.n); } btruckHash(int, num); }
function brockCheckSave(o, bad) {
  const G = o.brock, n = o.ug && Array.isArray(o.ug.c) ? o.ug.c.length : 0, id = (v) => Number.isInteger(v) && v >= 1 && v <= n;
  if (!(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).rock || !G || typeof G !== 'object' || G.v !== BROCK.ver || !id(G.mid) || !Array.isArray(G.homes) || G.homes.length !== (o.W === BROCK.big.W ? 4 : 2) || !G.homes.every(id) ||
    !Array.isArray(G.grove) || G.grove.length > 400 || !G.grove.every((t) => Number.isInteger(t) && t >= o.W * o.ug.k && t < o.W * o.ug.rows) ||
    (G.ear !== undefined && !(Array.isArray(G.ear) && G.ear.length <= 200 && G.ear.every((e) => e && Number.isInteger(e.b) && Number.isInteger(e.p) && e.p >= 0 && e.p < 8 && Number.isInteger(e.a) && e.a >= 0 && e.a < 8 && Number.isInteger(e.n) && Number.isFinite(e.t) && Number.isFinite(e.m))))) bad();
  if ((G.dk !== undefined && G.dk !== 1) || o.players.some((P) => P && P.lamp !== undefined && !Object.prototype.hasOwnProperty.call(LAMP_COLORS, P.lamp))) bad();
  btruckCheckSave(o, bad);
}

'use strict';
/*
 * The Gray Sound: war on the ocean floor (SHAPE_PRESETS ocean; the owner's idea and rules, Dec 23 2026, in IDEAS.md
 * "War on the ocean floor"). Two colonies on the sea bed, always in the dark: a shelf at each end, a trench across the
 * planet in front of each, and the Middle Ground between the two trenches. One half of the map is the other turned half
 * a turn. This file holds the map (oceanMap), what a game keeps of it (S.ocean) and the readers the rest of the game
 * asks. It is loaded after defs.js and before world.js; the other files ask `S.ocean` first, so no other map runs any
 * of it.
 *
 * The ground:
 *   trench   T_CHASM, void as on The Ring (voidTile): no road, tunnel or land claim, but a Viaduct spans it.
 *   bridge   natural stone, two over each trench (S.ocean.br: a wide one and a narrow one, a list of tiles each). Ground
 *            with a road on it from the start, no one's. It can't be broken, taken up, built on or planned on
 *            (orbTile, which has the same rules for Orbital platforms' drawbridges, answers for them).
 *   cave     S.cave, as on Hollowgate but without S.caves: 1 the floor, 2 the rock round it, which nothing cuts.
 *   vent     a hot vent (S.ocean.vents, a tile each): nothing is built on it, and a Thermal Plant beside it runs.
 *   hide     hiding kelp (S.ocean.hide, a list of tiles for each patch): it can't be cut, so nothing is built in it.
 * S.ocean never changes in a game, and is not in the hash; what changes is kept beside it.
 *
 * The domes (OCEAN.dome): a Command Base comes down with one, and a Pressure Dome (BDEFS.pdome: the Airlock in its
 * middle) puts one up elsewhere. The glass is its building's: b.gl = { hp, up, fix, hit } (its strength, whether it
 * stands, repair work paid for and still to do, when it was last hit). A tile is under it within its radius of the
 * building's (seaDome: the ring; seaGlass: the ring while the glass is whole). Whole glass lets its owner's robots
 * through and no one else's, and stops every shot in or out: what's aimed at anything under it hits the glass
 * (hitBuilding asks). Broken, it floods the factories under it (SEA_DRY; b.sunk): they stop, lose half their armor and
 * let their Worker go. It is raised again for Stone, and then the factories are mended, all by Workers through the
 * ordinary repairs (b.fixLeft).
 */
const OCEAN = {
  ver: 1,
  seed: 0x0cea4,        // the map's own random stream (seed ^ this)
  base: 0.14,           // a Command Base stands this share of the height from its end, in the middle of the width
  kit: 5.5,             // no deposit within this many tiles of a Command Base (its dome's floor and wall)
  wobble: 2,            // how ragged the trench's edges are, in tiles
  // The trench (the bottom one; the top one is its twin): its middle `v` of the way down, `hw` of the height either side
  // but never more than `most` tiles, and wider at both ends of the map (`end` of the height, at most `endMost` tiles).
  trench: { v: 0.668, hw: 0.044, most: 3.5, end: 0.028, endMost: 2 },
  // The bridges over it: `u` of the way across, `w` tiles wide.
  bridges: [{ u: 0.27, w: 5 }, { u: 0.8, w: 3 }],
  // The sea caves: the big one in the middle (`grow`: with the width, 48 tiles being its own size), and one by each base.
  // `mouths`: [dx, dy, tiles wide], cut through the rock (`rock` tiles thick) that way.
  rock: 1.7,
  caves: [
    { u: 0.5, v: 0.5, rx: 5.2, ry: 2.8, grow: 48, mouths: [[0, 1, 3], [0, -1, 3]] },
    { u: 0.825, v: 0.915, rx: 2.5, ry: 1.9, mouths: [[0, -1, 2]] },
  ],
  vents: [[0.375, 0.565]],
  hide: [[0.66, 0.755, 1.9], [0.205, 0.485, 2]],
  // The domes. `lander`, `pdome`: how far the glass stands from the building's tile (`r`) and its strength (`hp`). `raise`:
  // what it costs to put broken glass up again, and seconds of a Worker's work. `mend`: strength mended for each Cement;
  // `pace`: strength a second. `dry`: seconds to mend a flooded factory. `wall`: how far past the last covered tile
  // the dome's wall stands (only roads and pipes run through it); `lap`: how much of that two domes side by side may share;
  // `clear`: how far past it the floor has to be open, with no bridge, sea cave or hiding kelp.
  dome: { lander: { r: 4, hp: 160 }, pdome: { r: 3.2, hp: 120 }, raise: { cost: { stone: 8 }, secs: 15 }, mend: 10, pace: 4, dry: 10, wall: 1.5, lap: 0.4, clear: 1 },
  // A current down each side of the map, `w` tiles wide: up the left edge, down the right, `run` tiles a second (js/ocean-squid.js).
  current: { w: 3, run: 1.5 },
  arc: 2.6,             // an Arc Caster's bolt jumps this far (tiles) from robot to robot through sea water (ARC.jump on land)
  // The deposits. `home`: tiles off a Command Base [good, dx, dy, radius, how full, at least this many]; `fields`: [good, u, v, radius, at least].
  home: [['ore', -5, -5, 1.6, 0.9, 5], ['crystal', 5, -5, 1.6, 0.9, 5], ['stalk', -7, -1, 2.2, 0.85, 9], ['stone', 7, 0, 1.8, 0.9, 7],
    ['stalk', -5, 5, 1.4, 0.8, 4], ['stone', 3, 6, 1.2, 0.8, 4], ['soil', 0, -7, 1.8, 0.85, 7]],
  fields: [['ore', 0.66, 0.815, 1.7, 5], ['crystal', 0.31, 0.8, 1.6, 5], ['oil', 0.12, 0.86, 1.3, 4], ['oil', 0.52, 0.765, 1.2, 3],
    ['stalk', 0.15, 0.94, 2.2, 9], ['stone', 0.66, 0.955, 1.6, 5], ['ore', 0.62, 0.585, 1.8, 6], ['crystal', 0.44, 0.6, 1.5, 5],
    ['ore', 0.13, 0.575, 1.7, 5], ['crystal', 0.9, 0.565, 1.5, 4], ['oil', 0.885, 0.51, 1.2, 3], ['stone', 0.7, 0.565, 1.5, 4],
    ['soil', 0.88, 0.8, 2, 8], ['stalk', 0.91, 0.755, 1.8, 6]],
  rich: 1.25,           // every deposit holds this much more than on other maps (there are fewer of them)
  // Bigger maps than Large (`from` tiles): one more pair of fields for every `per` tiles past it, in turn of these kinds, at
  // least `gap` tiles from any other.
  more: { from: 60 * 92, per: 420, gap: 6, kinds: [['ore', 1.8, 6], ['stalk', 2, 8], ['stone', 1.7, 6], ['crystal', 1.6, 5], ['oil', 1.3, 4], ['ore', 1.8, 6], ['soil', 2, 8]] },
};

/* ------------------------------------------------------------------ the map */

/** The Gray Sound (generateMap): what generateMap returns, with `cave` and `ocean`. */
function oceanMap(seed, W, H, cfg) {
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).ice) return iceMap(seed, W, H, cfg); // (Under the Ice: js/ocean-ice.js)
  if ((SHAPE_PRESETS[cfg.shape || 0] || {}).reef) return reefMap(seed, W, H, cfg); // (The Sunlit Reef: js/ocean-reef.js)
  const O = OCEAN, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const terrain = new Uint8Array(N).fill(T_GROUND), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1), cave = new Uint8Array(N);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const X = (u) => u * (W - 1), Y = (v) => v * (H - 1), rng = makeRng((seed ^ O.seed) >>> 0), sH = seed * 7 + 11;
  const both = (t, fn) => { fn(t); fn(mir(t)); }; // (every tile is laid with its twin, so the two halves are the same)
  const bx = Math.round(X(0.5)), by = H - 1 - Math.round(H * O.base);
  const kept = new Uint8Array(N); // 1: a bridge, a vent or hiding kelp (no deposit there)

  // 1) The trenches.
  {
    const T = O.trench, half = Math.min(H * T.hw, T.most), more = Math.min(H * T.end, T.endMost);
    const cut = (i, j) => {
      const u = i / (W - 1), e = Math.min(1, clamp((0.15 - u) / 0.05, 0, 1) + clamp((u - 0.89) / 0.05, 0, 1));
      const w = (fbm(i / 5.5, j / 5.5, sH, 2) - 0.5) * O.wobble;
      return Math.abs(j - Y(T.v) - w * 0.8) <= half + more * e;
    };
    for (let j = Math.floor(H / 2); j < H; j++) for (let i = 0; i < W; i++) if (cut(i, j) || cut(W - 1 - i, H - 1 - j)) both(id(i, j), (t) => { terrain[t] = T_CHASM; });
  }

  // 2) The bridges: the trench's tiles in each strip, ground again.
  const br = [];
  for (const b of O.bridges) {
    const x0 = Math.round(X(b.u)) - Math.floor((b.w - 1) / 2), one = [];
    for (let j = Math.floor(H / 2); j < H; j++) for (let k = 0; k < b.w; k++) if (terrain[id(x0 + k, j)] === T_CHASM) one.push(id(x0 + k, j));
    for (const t of one) both(t, (u) => { terrain[u] = T_GROUND; kept[u] = 1; });
    br.push(one, one.map(mir).reverse());
  }

  // 3) The sea caves: a floor, the rock round it, and the mouths through the rock.
  for (const c of O.caves) {
    const k = c.grow ? W / c.grow : 1, cx = X(c.u), cy = Y(c.v), rx = c.rx * k, ry = c.ry * k, m = O.rock;
    for (let j = Math.floor(cy - ry - 4); j <= Math.ceil(cy + ry + 4); j++) for (let i = Math.floor(cx - rx - 4); i <= Math.ceil(cx + rx + 4); i++) {
      if (!inside(i, j)) continue;
      const t = id(i, j);
      if (terrain[t] === T_CHASM || kept[t]) continue;
      const sq2 = (a, b) => ((i - cx) / a) * ((i - cx) / a) + ((j - cy) / b) * ((j - cy) / b);
      if (sq2(rx, ry) <= 1) both(t, (u) => { terrain[u] = T_GROUND; cave[u] = 1; });
      else if (sq2(rx + m, ry + m) <= 1 && cave[t] !== 1) both(t, (u) => { terrain[u] = T_ROCK; cave[u] = 2; });
    }
    for (const [dx, dy, w] of c.mouths) for (let s = 0; s <= Math.max(rx, ry) + 3; s += 0.4) for (let q = -(w - 1) / 2; q <= (w - 1) / 2 + 0.01; q += 0.5) {
      const i = Math.round(cx + dx * s - dy * q), j = Math.round(cy + dy * s + dx * q);
      if (inside(i, j) && cave[id(i, j)] === 2) both(id(i, j), (u) => { terrain[u] = T_GROUND; cave[u] = 1; });
    }
  }

  // 4) The hot vents and the hiding kelp, on open ground.
  const vents = [], hide = [];
  for (const [u, v] of O.vents) both(id(Math.round(X(u)), Math.round(Y(v))), (t) => { if (terrain[t] === T_GROUND && !kept[t]) { kept[t] = 1; vents.push(t); } });
  for (const [u, v, r] of O.hide) {
    const cx = X(u), cy = Y(v), one = [];
    for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) {
      if (inside(i, j) && dist2(i, j, cx, cy) <= r * r && terrain[id(i, j)] === T_GROUND && !kept[id(i, j)] && !cave[id(i, j)]) one.push(id(i, j));
    }
    for (const t of one) both(t, (q) => { kept[q] = 1; });
    hide.push(one, one.map(mir).reverse());
  }

  // 5) The deposits, each with its twin. Never in a cave, beside a trench or on what was laid above.
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  const rim = (t) => { const i = t % W; return (i > 0 && terrain[t - 1] === T_CHASM) || (i < W - 1 && terrain[t + 1] === T_CHASM) || (t >= W && terrain[t - W] === T_CHASM) || (t + W < N && terrain[t + W] === T_CHASM); };
  const free = (t) => terrain[t] === T_GROUND && !res[t] && !fert[t] && !kept[t] && !cave[t], laid = [];
  const field = (kind, x, y, r, fill, least) => {
    const R = Math.max(r, 4.5), near = [];
    for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
      if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
      const t = id(i, j), d = dist2(i, j, x, y);
      if (d > R * R || !free(t) || rim(t) || dist2(i, j, bx, by) <= O.kit * O.kit || dist2(i, j, W - 1 - bx, H - 1 - by) <= O.kit * O.kit) continue;
      near.push([d, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let have = 0;
    const put = (t) => { both(t, (u) => { if (kind === 'soil') fert[u] = 1; else res[u] = TYPE[kind]; }); have++; };
    for (const [d, t] of near) if (d <= r * r && rng() < fill * (1 - 0.45 * d / (r * r + 0.01)) && free(t)) put(t);
    for (const [, t] of near) { if (have >= least) break; if (free(t)) put(t); }
    laid.push([x, y], [W - 1 - x, H - 1 - y]);
  };
  for (const [kind, dx, dy, r, fill, least] of O.home) field(kind, bx + dx, by + dy, r, fill, least);
  for (const [kind, u, v, r, least] of O.fields) field(kind, X(u), Y(v), r, kind === 'oil' ? 0.95 : 0.85, least);
  { // (bigger maps: more of them, spread over the open floor)
    const M = O.more, n = Math.max(0, Math.floor((N - M.from) / M.per));
    for (let k = 0; k < n; k++) for (let tries = 0; tries < 60; tries++) {
      const i = 2 + Math.floor(rng() * (W - 4)), j = 2 + Math.floor(rng() * (H - 4)), gap = tries < 40 ? M.gap : M.gap * 0.7;
      if (!free(id(i, j)) || rim(id(i, j)) || dist2(i, j, bx, by) < 144 || dist2(i, j, W - 1 - bx, H - 1 - by) < 144 || dist2(i, j, (W - 1) / 2, (H - 1) / 2) < 16 || laid.some(([x, y]) => dist2(x, y, i, j) < gap * gap)) continue;
      const [kind, r, least] = M.kinds[k % M.kinds.length];
      field(kind, i, j, r, 0.85, least);
      break;
    }
  }
  // (richer toward the middle, as everywhere: FRONTIER_RICH)
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) if (res[t]) {
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    const more = RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1;
    amt[t] = clamp(Math.round(RES[res[t]].amount * RPR.amount * more * O.rich), 1, 255);
  }
  return {
    terrain, res, amt, grow, elev, ramp, fert, cave, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    ocean: { v: O.ver, br, vents, hide },
  };
}

/* ------------------------------------------------------------------ a new game, and a save */

/**
 * What a new game on The Gray Sound may ask for: no planetary events, moving night or storms (nothing of the sky gets down
 * there but the Ring's small pieces), no Murmur logged there, no missiles or megastructures, nothing under the sea bed, no Titanium, and Capture or Domination.
 */
function oceanOpts(o) {
  return { ...o, events: false, movingNight: false, localStorms: false, murmur: 'off', wildlife: false, nuke: false, mega: false, upWin: false, greenWin: false, caves: false, advanced: false,
    victory: o.victory === 'domination' ? 'domination' : 'capture', mods: Array.isArray(o.mods) ? o.mods.filter((k) => k !== 'dust') : o.mods };
}

/** The map's own things of a new game (newGame): the caves, S.ocean, and the roads the bridges carry. */
function oceanStart(m) {
  S.cave = m.cave;
  S.ocean = m.ocean;
  S.sea = { tp: [] }; // (what changes: js/ocean-subs.js)
  if (S.ocean.ice) iceStart(); // (Under the Ice: js/ocean-ice.js)
  if (S.ocean.reef) reefStart(); // (The Sunlit Reef: js/ocean-reef.js)
  for (const L of S.ocean.br) for (const t of L) setRoad(t % S.W, (t / S.W) | 0, true, -1);
}

/** A save's S.ocean (checkSave): lists of tiles on its map. */
function oceanCheckSave(o, bad) {
  const O = o.ocean, N = o.W * o.H, tiles = (l, most) => Array.isArray(l) && l.length <= most && l.every((t) => Number.isInteger(t) && t >= 0 && t < N);
  if (!O || typeof O !== 'object' || Array.isArray(O) || O.v !== OCEAN.ver || !(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).ocean) bad();
  if (!Array.isArray(O.br) || O.br.length > 16 || !O.br.every((l) => tiles(l, 4096))) bad();
  if (!Array.isArray(O.hide) || O.hide.length > 16 || !O.hide.every((l) => tiles(l, 4096))) bad();
  if (!tiles(O.vents, 64) || o.cave == null) bad();
  for (const b of o.buildings || []) if (b && !b.dead && b.gl == null && (b.type === 'lander' || (b.type === 'pdome' && b.built))) bad();
  subCheckSave(o, bad); // (the submarines: js/ocean-subs.js)
  if (O.ice != null || o.ice != null || SHAPE_PRESETS[o.settings.shape].ice) iceCheckSave(o, bad); // (Under the Ice: js/ocean-ice.js)
  if (O.reef != null || o.reef != null || SHAPE_PRESETS[o.settings.shape].reef) reefCheckSave(o, bad); // (The Sunlit Reef: js/ocean-reef.js)
}

/* ------------------------------------------------------------------ what is on a tile */

const SEA_BRIDGE = 1, SEA_VENT = 2, SEA_HIDE = 3;
const SEA = { of: null, at: null }; // the lookup made from S.ocean (S.ocean stands still, so once for each game)
/** What of the sea floor's own is on tile t: SEA_BRIDGE, SEA_VENT, SEA_HIDE, or 0. (Only where S.ocean is.) */
function seaAt(t) {
  if (SEA.of !== S.ocean) {
    const a = new Uint8Array(S.W * S.H), O = S.ocean;
    for (const l of O.hide) for (const u of l) a[u] = SEA_HIDE;
    for (const u of O.vents) a[u] = SEA_VENT;
    for (const l of O.br) for (const u of l) a[u] = SEA_BRIDGE;
    SEA.of = O; SEA.at = a;
  }
  return SEA.at[t];
}
/** Is tile t on one of the natural bridges? */
function seaBridge(t) { return seaAt(t) === SEA_BRIDGE; }
/** Is tile t a hot vent (a Thermal Plant beside it runs: thermalHotTile)? */
function seaVent(t) { return seaAt(t) === SEA_VENT; }

/** Why nothing is built, and no road, track or pipe laid, on tile t ('' if it can be): a bridge, a vent, hiding kelp, the rock round a cave. */
function seaKeepWhy(t) {
  if (S.cave[t] === 2) return 'You can\'t cut the rock around a sea cave.';
  const k = seaAt(t), ice = S.ice ? iceKeepWhy(t) : S.reef ? reefKeepWhy(t) : '';
  if (ice) return ice;
  return k === SEA_BRIDGE ? 'You can\'t build on a natural bridge.'
    : k === SEA_VENT ? 'A hot vent: build a Thermal Plant right beside it.'
    : k === SEA_HIDE ? 'You can\'t build in hiding kelp, and it can\'t be cut.' : '';
}

/* ------------------------------------------------------------------ what works down there */

/** Why building `type` is not on the ocean floor at all ('' if it is): spaceOff asks, so the build menu leaves it out. */
function seaOff(type) {
  const d = BDEFS[type];
  if (d && d.stilts) return `The ${d.name} can only be built on Stormhold.`;
  if (d.airfield || d.mast) return 'No aircraft under the sea.';
  if (d.flak) return 'No Flak Gun under the sea: there are no aircraft.';
  if (type === 'munitions' || d.missile || d.nukeSilo || d.nuke) return 'No Missiles under the sea.';
  if (d.port || d.coast) return 'No ships under the sea.';
  if (d.mega) return 'No megastructures under the sea.';
  if (d.ropeway || d.magterm || d.pylon || d.mdriver || d.catcher) return `The ${d.name} doesn't work under the sea.`;
  if (d.terminal) return 'No Trade Posts under the sea.';
  if (d.space) return `The ${d.name} can only be built on the space maps.`;
  if (d.saphead || d.sapexit || d.portal) return 'No tunnels under the sea bed.';
  if (d.t2 || d.lamp || d.seamdrill || d.seedmast || d.sluice || d.earthwork) return 'No terraforming under the sea.';
  if (S && S.reef && reefNo(type)) return reefNo(type);
  if (type === 'viaduct' && S && S.ice) return 'No Viaducts under the ice: there is no trench to cross.';
  return '';
}
/** Is robot type `kind` not on the ocean floor (spaceBotOff asks)? */
function seaBotOff(kind) { const d = BOTS[kind]; return !!(d.air || d.sea || (d.craft && !d.sub) || d.grader || d.tunneler || d.magpod); }

/** Is tile t in the way into a sea cave: its floor between the rock on both sides, straight in from the open sea? */
function seaMouth(t) {
  const at = (i, j) => (inMap(i, j) ? S.cave[tIdx(i, j)] : 0), x = t % S.W, y = (t / S.W) | 0;
  if (at(x, y) !== 1) return false;
  let a = x, e = x;
  while (at(a - 1, y) === 1) a--;
  while (at(e + 1, y) === 1) e++;
  for (const d of [-1, 1]) for (let j = y + d; j !== y + d * 4; j += d) { // (up to three rows out, each as wide as this one or wider)
    let fl = 0, sea = 0;
    for (let i = a; i <= e; i++) { if (at(i, j) === 1) fl++; else if (!at(i, j)) sea++; }
    if (sea > e - a) return true;
    if (fl <= e - a) break;
  }
  return false;
}
/** Why a `type` can't stand on tile t of the ocean floor ('' if it can): worldBan asks. */
function seaSpotWhy(type, t) {
  const d = BDEFS[type];
  if (S.cave[t] === 1) {
    if (type === 'grower' || d.farm) return 'Nothing can grow in a sea cave: there is no light.';
    if (!d.barrier && seaMouth(t)) return 'This is the way into a sea cave. Only roads, a Wall or a Gate can be built here.';
    if (d.pad) return 'Submarines can\'t get into a sea cave. Build it in open water.';
    if (d.war && (d.gun || d.range || d.mortar || d.minigun || d.disrupt) && !d.barrier) return 'No guns in a sea cave: they can\'t fire from under the rock. Close the way in with a Wall or a Gate.';
  }
  return '';
}

/* ------------------------------------------------------------------ domes */

/** What needs air: it stands under whole glass or on the floor of a sea cave, and stops when it floods. */
const SEA_DRY = new Set(['kiln', 'smelter', 'fab', 'foundry', 'armory', 'tarworks', 'refinery', 'lab', 'works', 'generator']);
/** What never stands under a dome: the glass would stop a gun's shots, Walls, track and Viaducts would run through it, and no submarine would get in. */
function seaNoGlass(type) { const d = BDEFS[type]; return DEFENCE_TYPES.has(type) || !!d.station || !!d.viaduct || !!d.pad; }

/** The ring of a building's glass (OCEAN.dome), or null for a building without. */
function seaRing(b) { return b.type === 'lander' ? OCEAN.dome.lander : BDEFS[b.type].glass ? OCEAN.dome.pdome : null; }
/** Each tile under a ring of radius r about tile t (inside the map), given to fn. */
function seaDisc(t, r, fn) {
  const x = t % S.W, y = (t / S.W) | 0, R = Math.floor(r);
  for (let j = y - R; j <= y + R; j++) for (let i = x - R; i <= x + R; i++) if (dist2(i, j, x, y) <= r * r && inMap(i, j)) fn(j * S.W + i);
}
const SEAD = { of: null, n: -1, at: null, wall: null }; // the rings and the walls round them, by tile: the id of the building whose it is (0: none). Made again when anything was added (S.nextId).
function seaRings() {
  const N = S.W * S.H;
  if (!SEAD.at || SEAD.at.length !== N) { SEAD.at = new Int32Array(N); SEAD.wall = new Int32Array(N); } else { SEAD.at.fill(0); SEAD.wall.fill(0); }
  for (const b of S.buildings) {
    const R = b.dead ? null : seaRing(b), t = R && tIdx(b.x, b.y);
    if (R) { seaDisc(t, R.r + OCEAN.dome.wall, (u) => { SEAD.wall[u] = b.id; }); seaDisc(t, R.r, (u) => { SEAD.at[u] = b.id; }); }
  }
  SEAD.of = S; SEAD.n = S.nextId;
}
/** The dome whose ring covers tile t (its building: a Command Base, a Pressure Dome or its site), whole or not, or null. */
function seaDome(t) {
  if (SEAD.of !== S || SEAD.n !== S.nextId) seaRings();
  const b = SEAD.at[t] ? getE(SEAD.at[t]) : null;
  return b && !b.dead ? b : null;
}
/** The dome whose floor or wall is on tile t, or null. (Two may share a tile of wall: with one of them gone, it is the other's.) */
function seaWall(t) {
  if (SEAD.of !== S || SEAD.n !== S.nextId) seaRings();
  let b = SEAD.wall[t] ? getE(SEAD.wall[t]) : null;
  if (SEAD.wall[t] && (!b || b.dead)) { seaRings(); b = SEAD.wall[t] ? getE(SEAD.wall[t]) : null; }
  return b;
}
/** The dome whose whole glass stands over tile t, or null. */
function seaGlass(t) { const b = seaDome(t); return b && b.gl && b.gl.up ? b : null; }
/** The same, over building b. */
function seaOver(b) { return seaGlass(tIdx(b.x, b.y)); }
/** The whole glass robot u stands under, or null. (Its own side's: no one else gets in. A submarine under way is over it, not under it.) */
function seaIn(u) { if (subUp(u)) return null; const i = Math.floor(u.x), j = Math.floor(u.y); return inMap(i, j) ? seaGlass(tIdx(i, j)) : null; }
/** Can no one shoot at robot u where it is (it stands under whole glass, or is hidden in the kelp: js/ocean-hide.js)? Every gun and robot that picks a target asks. */
function seaMiss(u) { return u.kh === 1 || !!seaIn(u); }
/** ...and why, in words. */
function seaMissWhy(u) { return seaIn(u) ? 'Whole glass protects it. Break the dome first.' : 'It\'s hidden in the kelp. Only a robot right beside it can see it.'; }
/** Does whole glass stand between two spots: one of them is under it and the other isn't? No shot gets through. */
function seaApart(x0, y0, x1, y1) {
  const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return inMap(i, j) ? seaGlass(tIdx(i, j)) : null; };
  return at(x0, y0) !== at(x1, y1);
}
/** Is robot u under whole glass with (x, y) outside it? It can't shoot out: sent at something there, it walks out first. (In from outside it can: the glass takes the shots, seaTakes.) */
function seaPent(u, x, y) { const d = seaIn(u); return !!d && d !== seaGlass(tIdx(Math.floor(x), Math.floor(y))); }
/** Does tile t lie under whole glass that is no friend of player p's? Nothing there can be fetched, torn up or worked. */
function seaFoes(p, t) { const d = seaGlass(t); return !!d && foes(d.owner, p); }
/** Does whole glass stop player p's robots from stepping from tile `from` onto tile `to`? The dome in the way, or null. */
function seaShut(p, from, to) { const d = seaGlass(to); return d && foes(d.owner, p) && seaGlass(from) !== d ? d : null; }

/** The glass goes up over building b, whole: a new game's Command Bases, a finished Pressure Dome, one raised again. */
function seaUp(b) {
  if (!b.gl && b.type !== 'lander' && seaFlooded(b).length) postMsg(b.owner, 'The new dome is up over your flooded factories. Press Repair factories: Workers do it for free.', b.x, b.y, 'good');
  b.gl = { hp: seaRing(b).hp, up: 1, fix: 0, hit: -99 };
  if (S.time > 1) sfx('domeup', b.x + 0.5, b.y + 0.5); // (not the ones a game starts with)
  S.roadVer++; // (a road under it carries no foe's robots from now on: roadLikeFor)
  if (DANGER.on) updateDanger(); // (no gun reaches in from now on: in its maps at once, so that a game saved now loads with the same)
}

/** Whole glass d takes `dmg` from player `by` (-1: no one's), as a building does (hitBuilding). At 0 it breaks. */
function seaHurt(d, dmg, by) {
  const G = d.gl, enemy = by >= 0 && foes(by, d.owner);
  if (DMGBY && DMGBY.owner >= 0) dmg *= armyMul(DMGBY.owner);
  if (XPBY && foes(d.owner, XPBY.owner)) vetGain(XPBY, Math.min(dmg, G.hp) * VET.bld);
  G.hp -= dmg; G.hit = S.time; d.lastHit = S.time;
  if (enemy) {
    const P = S.players[d.owner], R = P.raided || (P.raided = {});
    if (!(P.hitBy && P.hitBy[by])) logEvent({ t: S.time, k: 'hit', p: d.owner, q: by, b: d.type });
    (P.hitBy = P.hitBy || {})[by] = S.time;
    R.x = d.x + 0.5; R.y = d.y + 0.5; R.t = S.time;
  }
  if (G.hp <= 0) { seaBreak(d, by); return; }
  sfx(G.hp <= seaRing(d).hp / 2 && G.hp + dmg > seaRing(d).hp / 2 ? 'glasscrack' : 'glasshit', d.x + 0.5, d.y + 0.5); // (it cracks at half its strength: domeLook)
  if (S.time - (d.lastAlert || -99) > 12) {
    d.lastAlert = S.time;
    postMsg(d.owner, `${enemy && S.players[by] ? playerName(by) : 'Something'} is breaking the glass of ${seaCalled(d)}! Repair it with Cement before it breaks.`, d.x, d.y, 'bad');
    if (isMe(d.owner)) sfx('alert');
  }
}
/** What a message calls dome d, to its owner ("your Command Base's dome"). */
function seaCalled(d) { return d.type === 'lander' ? 'your Command Base\'s dome' : 'your Pressure Dome'; }

/** Dome d's glass breaks (by player `by`, -1: no one): the sea comes in on every factory under it. */
function seaBreak(d, by) {
  const G = d.gl;
  d.fixLeft = Math.max(0, (d.fixLeft || 0) - (G.fix || 0));
  G.hp = 0; G.up = 0; G.fix = 0;
  S.roadVer++;
  const n = seaFloodAll(d);
  addFx('seabreak', d.x + 0.5, d.y + 0.5, { life: 1.4, r: seaRing(d).r, seed: d.id });
  sfx('seabreak', d.x + 0.5, d.y + 0.5);
  if (DANGER.on) updateDanger(); // (guns reach in again)
  const lost = n ? ` ${n === 1 ? 'One factory' : `${n} factories`} under it flooded.` : '';
  postMsg(d.owner, `The glass of ${seaCalled(d)} is broken!${lost} Drive the enemy off, then raise it again for ${costText(OCEAN.dome.raise.cost)}.`, d.x, d.y, 'lost');
  if (by >= 0 && S.players[by] && foes(by, d.owner)) postMsg(by, `You broke the glass of ${playerName(d.owner, true)}'s ${d.type === 'lander' ? 'Command Base dome' : 'Pressure Dome'}.${lost}`, d.x, d.y, 'good');
}
/** The sea comes in under d's ring: every finished factory there floods. How many did. */
function seaFloodAll(d) {
  let n = 0;
  for (const b of S.buildings) {
    if (b.dead || !b.built || !SEA_DRY.has(b.type) || S.cave[tIdx(b.x, b.y)] === 1 || seaDome(tIdx(b.x, b.y)) !== d) continue;
    if (b.sunk) b.fixLeft = 0; else { seaFlood(b); n++; } // (one flooded already waits for the glass again)
  }
  return n;
}
/** Factory b floods: it stops as if paused (b.sunk 1, or 2 if it was paused already), loses half its armor, and lets its Worker go. Its goods stay. */
function seaFlood(b) {
  if (b.moving) cancelMove(b); // (a move under way is off: it stays, and floods)
  const half = Math.min(armorMax(b) / 2, Math.max(0, b.armor - 1));
  b.sunk = b.paused ? 2 : 1; b.sunkA = half + (b.fixLeft || 0); // (repairs already paid for come with the mending)
  b.armor -= half; b.fixLeft = 0;
  if (BDEFS[b.type].staff) unstaff(b);
  b.paused = true; b.working = false;
}
/** Flooded factory b is mended: it has its armor back and runs as it did. */
function seaDry(b) {
  b.armor = Math.min(armorMax(b), b.armor + (b.sunkA || 0));
  b.paused = b.sunk === 2;
  delete b.sunk; delete b.sunkA; b.fixLeft = 0;
}
/** A flooded factory's status line. */
function seaFlSay(b) {
  if (!seaOver(b)) { const d = seaDome(tIdx(b.x, b.y)); return !d ? 'Flooded: build a Pressure Dome over it, then repair it' : d.built ? 'Flooded: raise the dome over it again, then repair it' : 'Flooded: it can be repaired once the new dome over it is up'; }
  const w = b.fixLeft > 0 ? getE(b.fixer) : null;
  return !(b.fixLeft > 0) ? 'Flooded: repair it (free) and it works again' : w && w.task && w.task.phase === 'work' ? 'Flooded: a Worker is repairing it' : 'Flooded: waiting for a Worker to repair it';
}
/** updateBuilding asks for each finished building: a flooded factory does nothing, and an Airlock only says how its glass is. Is that all b does? */
function seaIdle(b) {
  if (b.sunk) { b.status = seaFlSay(b); return true; }
  if (!BDEFS[b.type].glass) return false;
  b.status = seaGlassSay(b);
  return true;
}
/** How dome b's glass is, in a line. */
function seaGlassSay(b) {
  const G = b.gl, w = seaPend(b) > 0 ? getE(b.fixer) : null, at = w && w.task && w.task.phase === 'work';
  if (G.up) return `Glass: ${Math.ceil(G.hp)} of ${seaRing(b).hp}` + (seaPend(b) > 0 ? (at ? ', a Worker is repairing it' : ', waiting for a Worker to repair it') : '');
  if (seaPend(b) > 0) return seaFoeIn(b) ? 'The glass is broken: enemy robots or buildings are in the way' : at ? 'A Worker is raising the glass again' : 'Waiting for a Worker to raise the glass again';
  return `The glass is broken: raise it again for ${costText(OCEAN.dome.raise.cost)}`;
}
/** Building b is going (destroyBuilding: dismantled, or destroyed): with whole glass, the sea comes in. */
function seaGone(b) {
  if (!b.gl || !b.gl.up) return;
  b.gl.up = 0; b.gl.hp = 0;
  S.roadVer++;
  const n = seaFloodAll(b);
  addFx('seabreak', b.x + 0.5, b.y + 0.5, { life: 1.4, r: seaRing(b).r, seed: b.id });
  sfx('seabreak', b.x + 0.5, b.y + 0.5);
  if (n) postMsg(b.owner, `The dome is gone: ${n === 1 ? 'one factory' : `${n} factories`} under it flooded. Build a Pressure Dome over ${n === 1 ? 'it' : 'them'} to repair ${n === 1 ? 'it' : 'them'}.`, b.x, b.y, 'warn');
  if (DANGER.on) updateDanger();
}

/** Is an enemy's robot (indoors or out) or building inside dome d's ring? Then the glass can't go up. */
function seaFoeIn(d) {
  const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return inMap(i, j) && seaDome(tIdx(i, j)) === d; };
  return S.bots.some((u) => !u.dead && !subUp(u) && foes(u.owner, d.owner) && at(u.x, u.y)) || S.buildings.some((b) => !b.dead && foes(b.owner, d.owner) && at(b.x, b.y));
}
/** Why nothing can be done at construction site b for now ('' if it can): siteReady, doBuild and its status ask. */
function seaHold(b) {
  if (BDEFS[b.type].glass) return seaFoeIn(b) ? 'Waiting: enemy robots or buildings are where its glass goes' : '';
  if (SEA_DRY.has(b.type) && S.cave[tIdx(b.x, b.y)] !== 1 && !seaOver(b)) return 'Waiting: it needs a whole dome over it';
  return '';
}

/** The part of building b's repairs still to do that is its glass (b.fixLeft counts both). */
function seaPend(b) { return b.gl ? Math.min(b.gl.fix || 0, b.fixLeft || 0) : 0; }
/** The Cement to mend b's whole glass now, beyond any mending already paid for (0: it's as good as new). */
function seaMendCost(b) {
  if (!b.gl || !b.gl.up) return 0;
  const miss = seaRing(b).hp - b.gl.hp - seaPend(b) * (OCEAN.dome.pace / FIX_RATE);
  return miss <= 0.5 ? 0 : Math.max(1, Math.ceil(miss / OCEAN.dome.mend));
}
/** Pay for work on dome b's glass, for a Worker to do: mend it while it stands (`raise` false), or put broken glass up again. '' or why not. */
function seaGlassWork(owner, b, raise) {
  if (!S.ocean || !b || b.dead || !b.built || b.owner !== owner || !b.gl) return 'That is not a dome of yours.';
  const O = OCEAN.dome, G = b.gl;
  if (raise) {
    if (G.up) return 'Its glass is up.';
    if (seaPend(b) > 0) return 'A Worker is raising it already.';
    if (seaFoeIn(b)) return 'Enemy robots or buildings stand inside its ring: clear them out first.';
    if (!canPay(owner, O.raise.cost)) return `Raising it takes ${costText(O.raise.cost)}.`;
    for (const g in O.raise.cost) takeGood(owner, g, O.raise.cost[g]);
    b.fixLeft = (b.fixLeft || 0) + O.raise.secs * FIX_RATE; G.fix = O.raise.secs * FIX_RATE;
    return '';
  }
  if (!G.up) return 'Its glass is broken: raise it again.';
  const n = seaMendCost(b);
  if (!n) return seaPend(b) > 0 ? 'A Worker is already repairing it.' : 'Its glass is whole.';
  if (!canPay(owner, { cement: n })) return `Repairing it takes ${n} Cement.`;
  takeGood(owner, 'cement', n);
  const was = seaPend(b), want = (seaRing(b).hp - G.hp) * (FIX_RATE / O.pace);
  b.fixLeft = (b.fixLeft || 0) - was + want; G.fix = want;
  return '';
}
/** Send a Worker to mend flooded factory b, free, under whole glass. '' or why not. (requestRepair asks, for its Repair button too.) */
function seaMend(owner, b) {
  if (!b || b.dead || b.owner !== owner || !b.sunk) return 'It isn\'t flooded.';
  if (!seaOver(b)) return seaDome(tIdx(b.x, b.y)) ? 'It is flooded: the dome over it has to be up first.' : 'It is flooded: build a Pressure Dome over it first.';
  if (b.fixLeft > 0) return 'A Worker is on it already.';
  b.fixLeft = OCEAN.dome.dry * FIX_RATE;
  return '';
}
/** The flooded factories of its owner under dome d. */
function seaFlooded(d) { return S.buildings.filter((b) => !b.dead && b.sunk && b.owner === d.owner && seaDome(tIdx(b.x, b.y)) === d); }
/** Mend every flooded factory under dome b: how many Workers are now wanted, or why not. */
function seaMendAll(owner, b) {
  if (!S.ocean || !b || b.owner !== owner || !b.gl) return 'That is not a dome of yours.';
  if (!b.gl.up) return 'Raise the dome first.';
  let n = 0;
  for (const f of seaFlooded(b)) if (!seaMend(owner, f)) n++;
  return n || 'Nothing under it needs repairs.';
}

/** Worker u works dt seconds at building b (doFix): a flooded factory, or a dome's glass. */
function seaFix(u, b, dt) {
  const G = b.gl, O = OCEAN.dome, rate = FIX_RATE * dt * S.players[u.owner].mult * batFactor(u);
  u.busy = 1;
  if (b.sunk) {
    if (!seaOver(b)) { b.fixLeft = 0; cancelTask(u); return; } // (the glass went again)
    b.fixLeft -= rate;
    if (b.fixLeft > 0.01) return;
    seaDry(b);
  } else {
    if (!G.up && seaFoeIn(b)) return; // (it waits: no glass goes up over an enemy)
    const got = Math.min(G.fix, rate);
    G.fix -= got; b.fixLeft -= got;
    if (G.up) G.hp = Math.min(seaRing(b).hp, G.hp + got * (O.pace / FIX_RATE));
    if (G.fix > 0.01) return;
    b.fixLeft = Math.max(0, b.fixLeft - G.fix); G.fix = 0;
    if (!G.up) {
      seaUp(b);
      const n = seaFlooded(b).length;
      postMsg(b.owner, `The glass of ${seaCalled(b)} is up again.${n ? ` ${n === 1 ? 'One factory' : `${n} factories`} under it can be repaired now for free: press Repair factories.` : ''}`, b.x, b.y, 'good');
      if (isMe(b.owner)) sfx('complete');
    }
    if (b.fixLeft > 0.01) return; // (its armor next: doFix)
    b.fixLeft = 0;
  }
  cancelTask(u);
  u.idleT = 0;
  if (isMe(b.owner)) addFx('ring', b.x + 0.5, b.y + 0.5, { color: '#7ee08a' });
}

/** Armed army robot u stands at the glass between it and tile t (moveAlong): it shoots it, as a Wall in its way (breachHit). */
function seaGlassShot(u, t) {
  const d = seaGlass(t), x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5, bt = BOTS[u.type], power = (u.bat ?? 100) < BATTERY.critical ? 0.5 : 1;
  u.breach = d.id; u.vel = 0;
  u.face = datan2(y - u.y, x - u.x);
  if (bt.flame) { if (u.cd <= 0 && botArmed(u)) torchFire(u, x, y, power, d); return; }
  if (bt.arc) { if (u.cd <= 0 && botArmed(u)) arcFire(u, null, power, d); return; }
  if (bt.railgun) { if (u.rc || u.cd <= 0) railAct(u, null, power, d); return; }
  if (u.cd > 0 || !useAmmo(u)) return;
  u.cd = gunCd(u, 1.0);
  u.fought = 1;
  shotFx(u.x, u.y, x + (hash2(u.id, S.tick, 3) - 0.5) * 0.5, y + (hash2(u.id, S.tick, 5) - 0.5) * 0.5, { color: PLAYER_COLORS[u.owner], structure: true });
  if (isMe(u.owner) || isMe(d.owner)) sfx('hit', u.x, u.y);
  hitBuilding(d, power * WARBOT_HIT.building * gunBld(u), u.owner, u);
}
/** A fuel blast of reach r at (x, y) does `dmg` at its middle: what it does to whole glass near it (fuelBlast, after everything else). */
function seaBlast(x, y, r, dmg) {
  const at = seaIn({ x, y });
  for (const b of S.buildings.slice()) {
    if (b.dead || !b.gl || !b.gl.up || b === at) continue;
    const d = Math.max(0, Math.sqrt(dist2(b.x + 0.5, b.y + 0.5, x, y)) - seaRing(b).r);
    if (d <= r) seaHurt(b, dmg * (1 - (0.5 * d) / r), -1);
  }
}
/**
 * What the whole glass along route p (tiles, from tile `st`) is worth to squad `us` that has to shoot through it, in the
 * armor of a Wall (squadBreach): a warbot's shot takes twice as much off glass as off a Wall. [[dome, armor], ...]
 */
function seaBreachNeed(us, st, p) {
  const out = [];
  let was = st;
  for (const t of p) { const d = seaShut(us[0].owner, was, t); if (d) out.push([d, d.gl.hp]); was = t; }
  if (!out.length) return out;
  let shots = 0, does = 0;
  for (const u of us) { const n = breachShots(u), bt = BOTS[u.type]; shots += n; does += n * (bt.flame || bt.arc || bt.railgun ? 1 : WARBOT_HIT.building / WARBOT_HIT.wall); }
  return does && does < Infinity ? out.map(([d, hp]) => [d, (hp * shots) / does]) : out; // (a Bulwark's blasters never run dry)
}

/** Whole glass takes the hit on building b, `dmg` by player `by`, when b stands under it. True if it did. (hitBuilding, shellBuilding.) */
function seaTakes(b, dmg, by) { const d = seaOver(b); if (d) seaHurt(d, dmg, by); return !!d; }

/** Ten times a second (simStep): a robot that shouldn't be under an enemy's whole glass is put out of it. */
function seaTick() {
  for (const u of S.bots) {
    if (u.dead || u.inside) continue;
    const d = seaIn(u);
    if (!d || !foes(u.owner, d.owner)) continue;
    const to = nearestTile(tIdx(Math.floor(u.x), Math.floor(u.y)), (t) => walkable(t) && !S.bAt[t] && seaDome(t) !== d);
    if (to >= 0) { u.x = (to % S.W) + 0.5; u.y = ((to / S.W) | 0) + 0.5; u.path = null; }
  }
}

/** Why player `owner` can't put a `type` on tile t for the domes' sake ('' if it can): canPlace asks. */
function seaPlaceWhy(owner, type, t) {
  const def = BDEFS[type], R = seaDome(t);
  if (def.glass) return seaRingWhy(owner, t);
  if (R && foes(R.owner, owner)) return 'That is under a rival\'s dome.';
  if (!R && seaWall(t)) return SEA_WALL;
  if (SEA_DRY.has(type)) {
    if (S.cave[t] === 1 || seaGlass(t)) return '';
    return !R ? `The ${def.name} needs air: build it under a dome or in a sea cave.` : R.built ? 'The dome here is broken: raise it again first.' : 'Its dome has to be up first.';
  }
  return R && seaNoGlass(type) ? `No ${def.name} under a dome: ${def.barrier || def.station || def.viaduct ? 'it would run through the glass' : def.pad ? 'no submarine gets through the glass' : 'the glass stops its shots'}. Build it outside.` : '';
}
const SEA_WALL = 'The dome\'s wall stands here: build a tile or two farther out, or inside it.';
/** Why a Pressure Dome can't stand with its Airlock on tile t: it needs open floor for its ring and the wall round it, clear of other domes and of what can't be under glass. */
function seaRingWhy(owner, t) {
  const O = OCEAN.dome, r = O.pdome.r, x = t % S.W, y = (t / S.W) | 0, R = Math.floor(r + O.wall);
  if (x < R || y < R || x >= S.W - R || y >= S.H - R) return 'The dome would stand over the edge of the map.';
  for (const b of S.buildings) {
    const D = b.dead ? null : seaRing(b), far = D && D.r + r + 2 * O.wall - O.lap;
    if (D && dist2(b.x, b.y, x, y) < far * far) return `Too close to another dome: keep ${Math.ceil(far)} tiles between their middles.`;
  }
  let why = '';
  seaDisc(t, r + O.wall, (u) => {
    if (why) return;
    const b = S.bAt[u] ? getE(S.bAt[u]) : null, k = seaAt(u), d = dist2(u % S.W, (u / S.W) | 0, x, y), wall = d > r * r;
    if (d <= (r + O.clear) ** 2) {
      if (k === SEA_BRIDGE) why = 'Too close to a natural bridge: a dome keeps one tile clear of it.';
      else if (k === SEA_HIDE) why = 'Too close to hiding kelp: a dome keeps one tile clear of it.';
      else if (S.cave[u] === 1) why = 'Too close to a sea cave: a dome keeps one tile clear of its mouth.';
      else if (S.terrain[u] !== T_GROUND) why = 'A dome needs open floor all around it, 4 tiles out.';
    }
    if (why) return;
    if (S.owner[u] >= 0 && foes(S.owner[u], owner)) why = 'The dome would reach into a rival\'s land.';
    else if ((S.rail && S.rail[u]) || (S.railPlan && S.railPlan[u])) why = 'A dome can\'t stand over track.';
    else if (b && foes(b.owner, owner)) why = 'A rival\'s building stands where it goes.';
    else if (b && wall) why = `Your ${BDEFS[b.type].name} stands where its wall goes.`;
    else if (b && seaNoGlass(b.type)) why = `Your ${BDEFS[b.type].name} would be under its glass. It has to stand outside a dome.`;
  });
  return why;
}
/** A save's glass and floods (checkSave). */
function seaCheckB(o, b, bad) {
  const num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z;
  if (!o.ocean) bad();
  if (b.gl != null) {
    const G = b.gl, R = b.type === 'lander' || (BDEFS[b.type].glass && b.built) ? seaRing(b) : null;
    if (!R || typeof G !== 'object' || !num(G.hp, 0, R.hp) || !(G.up === 0 || G.up === 1) || (G.up ? !(G.hp > 0) : G.hp !== 0) || !num(G.fix, 0, 1e4) || !num(G.hit, -99, 1e9)) bad();
  }
  if (b.sunk != null && (!SEA_DRY.has(b.type) || !(b.sunk === 1 || b.sunk === 2) || !num(b.sunkA, 0, 1e4) || (b.paused !== true && !b.dead))) bad(); // (one just wrecked is no longer paused: captureBuilding)
}

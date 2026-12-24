'use strict';
/*
 * The Grey Sound: war on the ocean floor (SHAPE_PRESETS ocean; the owner's idea and rules, Dec 23 2026, in IDEAS.md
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
 */
const OCEAN = {
  ver: 1,
  seed: 0x0cea4,        // the map's own random stream (seed ^ this)
  base: 0.14,           // a Command Base stands this share of the height from its end, in the middle of the width
  kit: 5.05,            // no deposit within this many tiles of a Command Base (its dome's floor: the glass stands 4 out)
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
  // A current down each side of the map, `w` tiles wide: up the left edge, down the right.
  current: { w: 3 },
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

/** The Grey Sound (generateMap): what generateMap returns, with `cave` and `ocean`. */
function oceanMap(seed, W, H, cfg) {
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
 * What a new game on The Grey Sound may ask for: no planetary events, moving night or storms (nothing of the sky gets down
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
  for (const L of S.ocean.br) for (const t of L) setRoad(t % S.W, (t / S.W) | 0, true, -1);
}

/** A save's S.ocean (checkSave): lists of tiles on its map. */
function oceanCheckSave(o, bad) {
  const O = o.ocean, N = o.W * o.H, tiles = (l, most) => Array.isArray(l) && l.length <= most && l.every((t) => Number.isInteger(t) && t >= 0 && t < N);
  if (!O || typeof O !== 'object' || Array.isArray(O) || O.v !== OCEAN.ver || !(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).ocean) bad();
  if (!Array.isArray(O.br) || O.br.length > 16 || !O.br.every((l) => tiles(l, 4096))) bad();
  if (!Array.isArray(O.hide) || O.hide.length > 16 || !O.hide.every((l) => tiles(l, 4096))) bad();
  if (!tiles(O.vents, 64) || o.cave == null) bad();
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
  if (S.cave[t] === 2) return 'The rock round a sea cave: nothing cuts it.';
  const k = seaAt(t);
  return k === SEA_BRIDGE ? 'A natural bridge: it carries its road and nothing else.'
    : k === SEA_VENT ? 'A hot vent: build a Thermal Plant right beside it.'
    : k === SEA_HIDE ? 'Hiding kelp: it can\'t be cut, so nothing is built in it.' : '';
}

/* ------------------------------------------------------------------ what works down there */

/** Why building `type` is not on the ocean floor at all ('' if it is): spaceOff asks, so the build menu leaves it out. */
function seaOff(type) {
  const d = BDEFS[type];
  if (d.airfield || d.mast) return 'Nothing flies under the sea.';
  if (d.flak) return 'No Flak Gun under the sea: nothing flies here.';
  if (type === 'munitions' || d.missile || d.nukeSilo || d.nuke) return 'No missiles under the sea.';
  if (d.port || d.coast) return 'Ships stay up on the surface.';
  if (d.mega) return 'No megastructures under the sea.';
  if (d.ropeway || d.magterm || d.pylon || d.mdriver || d.catcher) return `The ${d.name} doesn't work under the sea.`;
  if (d.terminal) return 'No Trade Posts under the sea: the Pathfinder never mapped the sea floor.';
  if (d.space) return `The ${d.name} is for space: The Ring and Orbital platforms.`;
  if (d.saphead || d.sapexit || d.portal) return 'Nothing digs under the sea bed.';
  if (d.t2 || d.seamdrill || d.seedmast || d.sluice || d.earthwork) return 'No terraforming under the sea.';
  return '';
}
/** Is robot type `kind` not on the ocean floor (spaceBotOff asks)? */
function seaBotOff(kind) { const d = BOTS[kind]; return !!(d.air || d.sea || d.craft || d.grader || d.tunneler || d.magpod); }

/** Why a `type` can't stand on tile t of the ocean floor ('' if it can): worldBan asks. */
function seaSpotWhy(type, t) {
  const d = BDEFS[type];
  if (S.cave[t] === 1) {
    if (type === 'grower' || d.farm) return 'Nothing grows in a sea cave: no light reaches the floor.';
    if (d.war && (d.gun || d.range || d.mortar || d.minigun || d.disrupt) && !d.barrier) return 'No guns in a sea cave: there is no line of fire from under the rock. A Wall or a Gate can shut its mouth.';
  }
  return '';
}

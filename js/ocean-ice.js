'use strict';
/*
 * Under the Ice: the second ocean map (SHAPE_PRESETS ocean and ice; IDEAS.md, "Next map: Under the Ice"). A dark sea
 * beneath a frozen ceiling. This file holds the map (iceMap, called by oceanMap in js/ocean.js) and what is its own:
 *   lead     the open crack across the ceiling (S.ocean.ice.lead, a list of tiles): daylight, and no ice to fall.
 *   wall     heaps of old ice on the sea bed (S.ocean.ice.wall): rock to every robot, until a blast opens them.
 *   plate    the ceiling in plates: which one is over each tile (S.ocean.ice.plate), 0 where there is none (the lead).
 *   thick    how much a plate takes: 1 thin (along the lead), 2 ordinary, 3 thick (over a Command Base).
 * One half of the map is the other turned half a turn, as on The Gray Sound.
 *
 * And its rules, part of the simulation (S.ice, below): blasts crack the plate over them, a cracked-through plate comes
 * down ICE.warn seconds later on everything under it, and leaves a hole that lets daylight in till it freezes over.
 * Shoot the Ice (iceShot) has Pikes and Mortar Pits do it on purpose; blasts and Torches open the ice walls. Every hook
 * in the shared files asks S.ice first, so no other map runs any of it. How it looks: js/ocean-ice-ui.js.
 */
const ICE = {
  ver: 1,
  seed: 0x1cece,
  base: [0.28, 0.865],  // a Command Base stands here (the rival's: the same, turned half a turn)
  // The lead: a winding crack from side to side, `slope` tiles down for each tile across, `w` tiles wide and `pool` more in the middle.
  lead: { slope: 0.42, w: 4.4, pool: 3.2, reach: 9, bend: 2.2 },
  // The ice wall before each base: `off` tiles from the lead's middle toward the base, `w` thick, with gaps [across 0..1, tiles wide].
  wall: { off: 16.5, w: 2.6, bend: 2.4, gaps: [[0.2, 5], [0.72, 3]] },
  // Loose heaps on the way: [u, v, half length, half width, turned].
  heaps: [[0.56, 0.665, 3.4, 1.1, 0.5], [0.93, 0.745, 2.4, 1.2, 1.2], [0.05, 0.585, 2.2, 1.1, 0.3]],
  caves: [
    { u: 0.86, v: 0.93, rx: 2.5, ry: 1.9, mouths: [[-1, 0, 2]] },
    { u: 0.8, v: 0.735, rx: 3.3, ry: 2.1, mouths: [[0, -1, 3], [-1, 0, 2]] },
  ],
  vents: [[0.36, 0.605]],
  hide: [[0.51, 0.785, 1.9], [0.12, 0.485, 2]],
  plate: 5.2, least: 9, // about this many tiles from the middle of one plate to the next; and none smaller than `least` tiles
  thick: 11,            // tiles round a Command Base under thick ice
  thin: 5.5,            // tiles from the lead's middle under thin ice
  // The rules. `need`: the blasts that bring a plate down, by how thick it is (0, thin, ordinary, thick). `aimed`: what one shot
  // at the ice on purpose counts for. `mend`: seconds without a blast till a crack closes, and from one to the next. `warn`:
  // seconds from cracked through to the fall. `hurt`: damage to a robot, a submarine or a building under it, `glass` to a
  // dome's glass (in full from a third of the plate over it, less for less). `lie`: seconds the broken plate lies there, at `slow`
  // times the speed to cross. `hole`: seconds till the hole freezes over, with thin ice. `grow`: how much faster things grow in daylight.
  need: [0, 6, 12, 24], aimed: 2, mend: 20, warn: 5, hurt: 14, glass: 80, lie: 90, slow: 0.5, hole: 240, grow: 2,
  // The ice walls: a blast clears the nearest tile of one within `near` tiles of its edge; a Torch cuts a tile in `cut` seconds.
  // A Pike shoots the ice from `off` tiles beyond the plate it brings down, `reach` tiles away at most.
  near: 0.9, cut: 4, off: 0.8, reach: 7,
  home: [['ore', -5, -6, 1.6, 0.9, 5], ['crystal', 5, -6, 1.6, 0.9, 5], ['stalk', -7, -1, 2, 0.85, 9], ['stone', 7, 0, 1.8, 0.9, 7],
    ['stalk', -5, 5, 1.4, 0.8, 4], ['stone', 3, 6, 1.2, 0.8, 4], ['soil', 0, -7.5, 1.8, 0.85, 7]],
  fields: [['ore', 0.5, 0.535, 2, 7], ['crystal', 0.26, 0.455, 1.7, 6], ['crystal', 0.64, 0.585, 1.4, 4], ['ore', 0.66, 0.9, 1.7, 5], ['oil', 0.52, 0.93, 1.3, 4],
    ['oil', 0.22, 0.6, 1.2, 3], ['crystal', 0.6, 0.83, 1.6, 5], ['stone', 0.485, 0.612, 1.6, 5], ['stalk', 0.9, 0.655, 1.8, 7], ['stalk', 0.92, 0.835, 2, 8],
    ['ore', 0.1, 0.545, 1.6, 5], ['soil', 0.7, 0.62, 1.8, 7], ['stalk', 0.35, 0.525, 1.6, 6]],
};

/** Under the Ice (oceanMap): what generateMap returns. */
function iceMap(seed, W, H, cfg) {
  const I = ICE, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const terrain = new Uint8Array(N).fill(T_GROUND), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N);
  const ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1), cave = new Uint8Array(N);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const X = (u) => u * (W - 1), Y = (v) => v * (H - 1), rng = makeRng((seed ^ I.seed) >>> 0), sH = seed * 7 + 11, k0 = W / 48;
  const both = (t, fn) => { fn(t); fn(mir(t)); };
  const bx = Math.round(X(I.base[0])), by = Math.round(Y(I.base[1])), kept = new Uint8Array(N), cx0 = (W - 1) / 2, cy0 = (H - 1) / 2;
  const mid = (i) => { const q = (i - cx0) / cx0; return cy0 + (i - cx0) * I.lead.slope + dsin(q * 5.2) * I.lead.bend * k0; }; // (odd about the middle, so it is its own twin)

  // 1) The lead: which tiles have open water over them.
  const lead = [], off = (i, j) => (j - mid(i)) * 0.92; // (tiles from its middle, across it)
  for (let t = 0; t < N; t++) {
    const m = Math.min(t, mir(t)), i = m % W, j = (m / W) | 0, d = dist(i, j, cx0, cy0);
    const w = I.lead.w / 2 + I.lead.pool * clamp(1 - d / (I.lead.reach * k0), 0, 1) + (fbm(i / 3.4, j / 3.4, sH, 2) - 0.5) * 2.2;
    if (Math.abs(off(i, j)) <= w) lead.push(t);
  }

  // 2) The ice on the sea bed: a wall before each base, and loose heaps.
  const wall = [], ice = new Uint8Array(N), heap = (t) => { if (!ice[t] && terrain[t] === T_GROUND && !kept[t]) { ice[t] = 1; terrain[t] = T_ROCK; } };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const d = off(i, j) - I.wall.off * k0 - dsin(i / (W - 1) * 7.5 + 0.6) * I.wall.bend, w = I.wall.w / 2 + (fbm(i / 2.6, j / 2.6, sH + 5, 2) - 0.5) * 1.6;
    if (Math.abs(d) > w || I.wall.gaps.some(([u, g]) => Math.abs(i - X(u)) <= g / 2)) continue;
    both(id(i, j), heap);
  }
  for (const [u, v, a, b, turn] of I.heaps) for (let j = Math.floor(Y(v) - a - 2); j <= Y(v) + a + 2; j++) for (let i = Math.floor(X(u) - a - 2); i <= X(u) + a + 2; i++) {
    if (!inside(i, j)) continue;
    const dx = i - X(u), dy = j - Y(v), p = dx * dcos(turn) + dy * dsin(turn), q = -dx * dsin(turn) + dy * dcos(turn), e = 0.8 + 0.5 * fbm(i / 2, j / 2, sH + 9, 2);
    if ((p * p) / (a * a) + (q * q) / (b * b) <= e) both(id(i, j), heap);
  }

  // 3) The sea caves, as on The Gray Sound: a floor, the rock round it, and the mouths through it.
  for (const c of I.caves) {
    const cx = X(c.u), cy = Y(c.v), rx = c.rx, ry = c.ry, m = OCEAN.rock;
    for (let j = Math.floor(cy - ry - 4); j <= Math.ceil(cy + ry + 4); j++) for (let i = Math.floor(cx - rx - 4); i <= Math.ceil(cx + rx + 4); i++) {
      if (!inside(i, j)) continue;
      const t = id(i, j), sq2 = (a, b) => ((i - cx) / a) * ((i - cx) / a) + ((j - cy) / b) * ((j - cy) / b);
      if (sq2(rx, ry) <= 1) both(t, (u) => { terrain[u] = T_GROUND; cave[u] = 1; ice[u] = 0; });
      else if (sq2(rx + m, ry + m) <= 1 && cave[t] !== 1) both(t, (u) => { terrain[u] = T_ROCK; cave[u] = 2; ice[u] = 0; });
    }
    for (const [dx, dy, w] of c.mouths) for (let s = 0; s <= Math.max(rx, ry) + 3; s += 0.4) for (let q = -(w - 1) / 2; q <= (w - 1) / 2 + 0.01; q += 0.5) {
      const i = Math.round(cx + dx * s - dy * q), j = Math.round(cy + dy * s + dx * q);
      if (inside(i, j) && cave[id(i, j)] === 2) both(id(i, j), (u) => { terrain[u] = T_GROUND; cave[u] = 1; });
    }
  }
  for (let t = 0; t < N; t++) if (ice[t]) wall.push(t);

  // 4) The hot vents and the hiding kelp.
  const vents = [], hide = [];
  for (const [u, v] of I.vents) both(id(Math.round(X(u)), Math.round(Y(v))), (t) => { if (terrain[t] === T_GROUND && !kept[t]) { kept[t] = 1; vents.push(t); } });
  for (const [u, v, r] of I.hide) {
    const cx = X(u), cy = Y(v), one = [];
    for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if (inside(i, j) && dist2(i, j, cx, cy) <= r * r && terrain[id(i, j)] === T_GROUND && !kept[id(i, j)] && !cave[id(i, j)]) one.push(id(i, j));
    for (const t of one) both(t, (q) => { kept[q] = 1; });
    hide.push(one, one.map(mir).reverse());
  }

  // 5) The deposits, each with its twin.
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  const byIce = (t) => { for (let q = 0; q < 9; q++) { const i = t % W + (q % 3) - 1, j = ((t / W) | 0) + ((q / 3) | 0) - 1; if (inside(i, j) && ice[id(i, j)]) return true; } return false; };
  const free = (t) => terrain[t] === T_GROUND && !res[t] && !fert[t] && !kept[t] && !cave[t] && !byIce(t); // (nothing right beside the ice, whose heaps lean over it)
  const field = (kind, x, y, r, fill, least) => {
    const R = Math.max(r, 4.5), near = []; let have = 0;
    for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
      if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
      const t = id(i, j), d = dist2(i, j, x, y);
      if (d <= R * R && free(t) && dist2(i, j, bx, by) > OCEAN.kit * OCEAN.kit && dist2(i, j, W - 1 - bx, H - 1 - by) > OCEAN.kit * OCEAN.kit) near.push([d, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const put = (t) => { both(t, (u) => { if (kind === 'soil') fert[u] = 1; else res[u] = TYPE[kind]; }); have++; };
    for (const [d, t] of near) if (d <= r * r && rng() < fill * (1 - 0.45 * d / (r * r + 0.01)) && free(t)) put(t);
    for (const [, t] of near) { if (have >= least) break; if (free(t)) put(t); }
  };
  for (const [kind, dx, dy, r, fill, least] of I.home) field(kind, bx + dx, by + dy, r, fill, least);
  for (const [kind, u, v, r, least] of I.fields) field(kind, X(u), Y(v), r, kind === 'oil' ? 0.95 : 0.85, least);
  const reach = Math.max(1, dist(bx, by, W - 1 - bx, H - 1 - by) / 2 - RICH_FROM);
  for (let t = 0; t < N; t++) if (res[t]) {
    const i = t % W, j = (t / W) | 0, d = Math.min(dist(i, j, bx, by), dist(i, j, W - 1 - bx, H - 1 - by));
    amt[t] = clamp(Math.round(RES[res[t]].amount * RPR.amount * (RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((d - RICH_FROM) / reach, 0, 1) : 1) * OCEAN.rich), 1, 255);
  }

  // 6) The ceiling: plates round points on a loose grid, a twin for each; what the lead leaves of one that is under `least` tiles joins the plate beside it.
  const open = new Uint8Array(N), at = [], who = new Uint16Array(N), of = new Int32Array(N).fill(-1), P = []; for (const t of lead) open[t] = 1;
  for (let y = I.plate / 2; y < H / 2 + I.plate; y += I.plate * 0.9) { const odd = Math.round(y / I.plate) & 1; for (let x = (odd ? 0 : I.plate / 2); x < W + I.plate / 2; x += I.plate) at.push([x + (rng() - 0.5) * 3, y + (rng() - 0.5) * 2.6]); }
  const n = at.length, all = [...at, ...at.map(([x, y]) => [W - 1 - x, H - 1 - y])];
  for (let t = 0; t <= (N - 1) >> 1; t++) { let best = -1, bd = 1e9; const i = t % W, j = (t / W) | 0; for (let k = 0; k < all.length; k++) { const d = dist2(i, j, all[k][0], all[k][1]); if (d < bd) { bd = d; best = k; } } who[t] = best; who[mir(t)] = (best + n) % (2 * n); }
  const beside = (t) => { const i = t % W; return [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W].filter((u) => u >= 0 && u < N && !open[u]); };
  for (let t = 0; t < N; t++) if (!open[t] && of[t] < 0) { const q = [t]; of[t] = P.length; for (let h = 0; h < q.length; h++) for (const u of beside(q[h])) if (of[u] < 0 && who[u] === who[t]) { of[u] = P.length; q.push(u); } P.push(q); }
  const join = (k, m) => { for (const t of P[k]) { of[t] = m; if (m < 0) { open[t] = 1; lead.push(t); } else P[m].push(t); } P[k] = []; };
  for (;;) {
    let k = -1; for (let q = 0; q < P.length; q++) if (P[q].length && P[q].length < I.least && (k < 0 || P[q].length < P[k].length)) k = q;
    if (k < 0) break;
    const side = new Map(), tw = of[mir(P[k][0])]; for (const t of P[k]) for (const u of beside(t)) if (of[u] !== k) side.set(of[u], (side.get(of[u]) || 0) + 1);
    let m = -1; for (const [q, c] of side) if (m < 0 || c > side.get(m)) m = q;
    const mt = m < 0 ? -1 : of[mir(P[m][0])];
    join(k, m); if (tw !== k && tw !== m) join(tw, mt); // (the same for its twin; two halves of one in the middle make one plate)
  }
  const plate = new Array(N).fill(0), thick = [0], num = new Map();
  for (let t = 0; t < N; t++) if (!open[t]) {
    let k = num.get(of[t]);
    if (!k) {
      num.set(of[t], (k = num.size + 1));
      const L = P[of[t]], tw = num.get(of[mir(L[0])]); let x = 0, y = 0; for (const u of L) { x += u % W; y += (u / W) | 0; } x /= L.length; y /= L.length;
      thick[k] = tw && tw !== k ? thick[tw] : Math.min(dist(x, y, bx, by), dist(x, y, W - 1 - bx, H - 1 - by)) <= I.thick ? 3 : Math.abs(off(x, y)) <= I.thin + 1.5 ? 1 : 2;
    }
    plate[t] = k;
  }
  lead.sort((a, b) => a - b);
  return {
    terrain, res, amt, grow, elev, ramp, fert, cave, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }],
    spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null,
    ocean: { v: OCEAN.ver, br: [], vents, hide, ice: { v: I.ver, lead, wall, plate, thick } },
  };
}

/* ------------------------------------------------------------------ the ceiling and the walls in play */

/**
 * What changes (S.ice; S.ocean.ice never does). For each plate k (0 is none): `cr` the blasts it has taken, `th` how thick
 * it is now, `st` 0 whole, 1 about to fall, 2 a hole; `t` when that changes next (the next crack closes, it falls, it
 * freezes over); `by` who hit it last (-1 no one); `melt` till when what fell lies there. `dug`: the tiles of ice wall
 * opened, in order; `cut`: seconds of a Torch's work on a tile still standing. `falls`: how many plates came down.
 */
function iceStart() {
  const th = S.ocean.ice.thick, z = (v) => th.map(() => v);
  S.ice = { v: ICE.ver, cr: z(0), th: th.slice(), st: z(0), t: z(0), by: z(-1), melt: z(0), dug: [], cut: {}, falls: 0 };
}

const ICEP = { of: null, tiles: null, wall: null }; // what is worked out from S.ocean.ice once a game: each plate's tiles, and which tiles had a wall
function icePlates() {
  if (ICEP.of !== S.ocean) {
    const O = S.ocean.ice, L = O.thick.map(() => []), w = new Uint8Array(S.W * S.H);
    for (let t = 0; t < O.plate.length; t++) if (O.plate[t]) L[O.plate[t]].push(t);
    for (const t of O.wall) w[t] = 1;
    ICEP.of = S.ocean; ICEP.tiles = L; ICEP.wall = w;
  }
  return ICEP;
}
/** The tiles under plate k. */
function iceTiles(k) { return icePlates().tiles[k]; }
/** Does an ice wall stand on tile t? */
function iceWallAt(t) { return icePlates().wall[t] === 1 && S.terrain[t] === T_ROCK; }
/** Does daylight reach tile t: under the lead, or a hole? (Never in a sea cave.) */
function iceDay(t) { const k = S.ocean.ice.plate[t]; return (k === 0 || S.ice.st[k] === 2) && !S.cave[t]; }
/** Does broken ice lie on tile t? */
function iceSlab(t) { const k = S.ocean.ice.plate[t]; return k > 0 && S.ice.melt[k] > S.time && !S.cave[t] && !seaDome(t); }
/** How fast robot u goes for the broken ice under it. */
function iceSlow(u) {
  const bt = BOTS[u.type];
  if (bt.air || bt.sea || bt.rail || bt.craft || u.inside || aloft(u)) return 1;
  const i = Math.floor(u.x), j = Math.floor(u.y);
  return inMap(i, j) && iceSlab(tIdx(i, j)) ? ICE.slow : 1;
}
/** What tile t costs to cross for the ice (tileCost), as many times open ground: broken ice, or a spot it is about to fall on; 0 for neither. */
function iceCost(t) { return iceDue(t) && !S.cave[t] ? 40 : iceSlab(t) ? 1 / ICE.slow : 0; }
/** Is the ice over tile t about to fall? */
function iceDue(t) { return S.ice.st[S.ocean.ice.plate[t]] === 1; }
// The ocean maps' words that are about The Gray Sound's trenches, bridges and squid, as they are under the ice.
const ICE_WORDS = [
  ['No road crosses a trench, or the rock around a sea cave: take it over a natural bridge, or build a Viaduct.', 'No road goes through an ice wall or rock: go around, or open the ice wall with Torches or explosions.'],
  ['No way to build a road there from your network: a trench or a rival\'s land is in the way. A natural bridge or a Viaduct crosses a trench.', 'No way to build a road there from your network: an ice wall, rock or a rival\'s land is in the way.'],
  ['. No road crosses a trench on its own: take it over a natural bridge, or build a <b>Viaduct</b>.', '. No road goes through an ice wall: open it with Torches or explosions.'],
  ['Nothing to bridge on The Gray Sound: a Viaduct crosses a trench.', 'Nothing to bridge under the ice.'], ['No pipe crosses a trench.', 'No pipe goes through an ice wall.'],
  ['No track crosses a trench on its own: lay it over a Viaduct.', 'No track goes through an ice wall.'],
  ['Lay a road to it over a natural bridge or a Viaduct, or supply it by sub.', 'Lay a road to it around the ice walls or through one you open, or supply it by sub.'],
  [' It crosses a trench over a Viaduct (never a natural bridge).', ''], [', and over the natural bridges', ''],
  [', Pikes first, and at a giant squid that has one of yours.', ', Pikes first.'], ['open floor or a trench and they hold there', 'open floor and they hold there'],
  ['a trench or rock', 'an ice wall or rock'], ['over trenches, Walls and rock', 'over ice walls, Walls and rock'], ['over the trenches', 'over the ice walls'], ['Roads, railway, pipes and Viaducts', 'Roads, railway and pipes'],
  ['the floor of the Gray Sound', 'the sea floor under the ice'], ['on The Gray Sound', 'under the ice'], ['The Gray Sound', 'Under the Ice'],
];
/** An ocean map's text as it is on this one: under the ice, without the trenches, the natural bridges and the squid. */
function iceWords(s) { if (S && S.reef) return reefWords(s); if (S && S.ice && typeof s === 'string') for (const [a, b] of ICE_WORDS) if (s.includes(a)) s = s.split(a).join(b); return s; }

/** Why nothing is laid or built on tile t for the ice's sake ('' if it can be): seaKeepWhy asks. */
function iceKeepWhy(t) {
  if (iceWallAt(t)) return 'An ice wall: open it with explosions or Torches.';
  return iceSlab(t) ? `Broken ice lies here: it melts in ${Math.ceil(S.ice.melt[S.ocean.ice.plate[t]] - S.time)} seconds.` : '';
}

/** An explosion of reach r at (x, y), player `by`'s (-1: no one's): it cracks the ice over it and opens an ice wall beside it. */
function iceBlast(x, y, r, by) {
  const i = Math.floor(x), j = Math.floor(y);
  if (!inMap(i, j)) return;
  const t = tIdx(i, j);
  if (S.cave[t] === 1 || seaGlass(t)) return; // (rock or glass over it)
  iceCrack(t, 1, by ?? -1);
  let best = -1, bd = sq(ICE.near + Math.min(r || 0, 0.5));
  for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) {
    if (!inMap(a, b) || !iceWallAt(tIdx(a, b))) continue;
    const d = dist2(a + 0.5, b + 0.5, x, y);
    if (d < bd) { bd = d; best = tIdx(a, b); }
  }
  if (best >= 0) iceOpen(best);
}
/** The plate over tile t takes `n` blasts, from player `by`. */
function iceCrack(t, n, by) {
  const I = S.ice, k = S.ocean.ice.plate[t];
  if (!k || I.st[k]) return;
  I.cr[k] += n; I.t[k] = S.time + ICE.mend;
  if (by >= 0) I.by[k] = by;
  if (I.cr[k] < ICE.need[I.th[k]]) { sfx('icecrack', (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); return; }
  I.cr[k] = ICE.need[I.th[k]]; I.st[k] = 1; I.t[k] = S.time + ICE.warn;
  const L = iceTiles(k), c = iceMid(k);
  sfx('icewarn', c.x, c.y);
  for (const P of S.players) { // (a word to everyone with something under it)
    const at = S.bots.find((u) => u.owner === P.id && iceUnder(u, k)) || S.buildings.find((b) => b.owner === P.id && !b.dead && L.some((q) => S.bAt[q] === b.id || (b.gl && b.gl.up && seaGlass(q) === b)));
    if (!at) continue;
    postMsg(P.id, `The ice is about to fall here: ${ICE.warn} seconds.`, Math.floor(c.x), Math.floor(c.y), 'bad');
    if (isMe(P.id)) sfx('alert');
  }
  iceClear();
}
/** The middle of plate k. */
function iceMid(k) { const L = iceTiles(k); let x = 0, y = 0; for (const t of L) { x += (t % S.W) + 0.5; y += ((t / S.W) | 0) + 0.5; } return { x: x / L.length, y: y / L.length }; }
/** Is robot u where plate k lands: out in the open sea under it (a submarine above the floor too)? */
function iceUnder(u, k) {
  if (u.dead || u.inside || u.under || u.dropping || BOTS[u.type].air) return false;
  const i = Math.floor(u.x), j = Math.floor(u.y);
  if (!inMap(i, j)) return false;
  const t = tIdx(i, j);
  return S.ocean.ice.plate[t] === k && (subUp(u) || (S.cave[t] !== 1 && !seaGlass(t)));
}

/** Tile t of an ice wall is open: floor from now on, for everyone. */
function iceOpen(t) {
  S.terrain[t] = T_GROUND; S.ice.dug.push(t); delete S.ice.cut[t];
  terrainChanged();
  const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
  markDirty(t % S.W, (t / S.W) | 0);
  addFx('icebreak', x, y, { life: 1.1, seed: t % 97 });
  sfx('icebreak', x, y);
}
/** The tiles of ice wall to open for a way through at tile t, the ones nearest (x, y) first: the shorter of the two straight lines across it. */
function iceLine(t, x, y) {
  let best = null;
  for (const [dx, dy] of [[0, 1], [1, 0]]) {
    const L = [t];
    for (const s of [-1, 1]) for (let i = (t % S.W) + dx * s, j = ((t / S.W) | 0) + dy * s; inMap(i, j) && iceWallAt(tIdx(i, j)); i += dx * s, j += dy * s) L.push(tIdx(i, j));
    if (!best || L.length < best.length) best = L;
  }
  const d = (q) => dist2((q % S.W) + 0.5, ((q / S.W) | 0) + 0.5, x, y);
  return best.sort((a, b) => d(a) - d(b) || a - b);
}
/** The ice wall nearest tile t, itself first, no further than `r` tiles, or -1. */
function iceWallNear(t, r) {
  let best = -1, bd = r * r + 0.01;
  const x = t % S.W, y = (t / S.W) | 0, R = Math.ceil(r);
  for (let j = y - R; j <= y + R; j++) for (let i = x - R; i <= x + R; i++) { if (!inMap(i, j) || !iceWallAt(tIdx(i, j))) continue; const d = dist2(i, j, x, y); if (d < bd) { bd = d; best = tIdx(i, j); } }
  return best;
}

/** Each tick (simStep): cracks close, plates come down, holes freeze over. */
function iceTick() {
  const I = S.ice;
  if (S.tick % 5 === 2 && I.st.includes(1)) iceClear();
  for (let k = 1; k < I.st.length; k++) {
    if (!(I.t[k] > 0) || S.time < I.t[k]) continue;
    if (I.st[k] === 1) iceFall(k);
    else if (I.st[k] === 2) { I.st[k] = 0; I.th[k] = 1; I.cr[k] = 0; I.t[k] = 0; I.by[k] = -1; }
    else { I.cr[k] = Math.max(0, I.cr[k] - 1); I.t[k] = I.cr[k] > 0 ? S.time + ICE.mend : 0; }
  }
}

/** Plate k comes down. */
function iceFall(k) {
  const I = S.ice, L = iceTiles(k), by = I.by[k], c = iceMid(k), on = new Set(L), lost = S.players.map(() => ({ hit: 0, bots: 0, blds: [] }));
  I.st[k] = 2; I.cr[k] = 0; I.t[k] = S.time + ICE.hole; I.melt[k] = S.time + ICE.lie; I.falls++;
  addFx('icefall', c.x, c.y, { life: 1.6, k });
  sfx('icefall', c.x, c.y);
  const foe = (o) => by >= 0 && o >= 0 && foes(by, o);
  // The domes under it first: whole glass takes it for everything beneath.
  const domes = new Map(), safe = new Set();
  for (const t of L) { const d = seaGlass(t); if (d) { domes.set(d, (domes.get(d) || 0) + 1); safe.add(t); } }
  const bots = S.bots.filter((u) => iceUnder(u, k)), blds = S.buildings.filter((b) => !b.dead && b.owner >= 0 && !BDEFS[b.type].wild && !BDEFS[b.type].burrow && L.some((t) => S.bAt[t] === b.id && !safe.has(t) && S.cave[t] !== 1));
  for (const [d, n] of domes) { seaHurt(d, ICE.glass * Math.min(1, (3 * n) / L.length), foe(d.owner) ? by : -1); d.torpHit = S.time; } // (a rival's army stays where it is, as for torpedoes)
  for (const u of bots) {
    const o = lost[u.owner];
    if (BOTS[u.type].sub) craftHit(u, ICE.hurt, foe(u.owner) ? by : -1); else damageBot(u, ICE.hurt, undefined, undefined, true);
    if (o) { o.hit++; if (u.dead) o.bots++; }
  }
  for (const b of blds) {
    if (b.dead) continue;
    b.armor -= ICE.hurt; b.lastHit = S.time; b.torpHit = S.time;
    if (b.armor > 0) continue;
    if (b.built && (BDEFS[b.type].mil || b.type === 'lander')) { b.armor = 1; continue; } // (as in a fuel blast)
    lost[b.owner].blds.push(BDEFS[b.type].name);
    destroyBuilding(b, true);
  }
  let took = 0;
  for (let p = 0; p < lost.length; p++) {
    const o = lost[p], what = [...(o.bots ? [`${o.bots} robot${o.bots === 1 ? '' : 's'}`] : []), ...o.blds.map((n) => `your ${n}`)];
    if (what.length) postMsg(p, `Falling ice destroyed ${what.join(', ')}.`, Math.floor(c.x), Math.floor(c.y), 'lost');
    if (foe(p)) took += o.bots + o.blds.length;
  }
  if (by >= 0 && S.players[by]) { const s = S.players[by].stats; s.iceFalls = (s.iceFalls || 0) + 1; if (took) postMsg(by, `The ice you brought down destroyed ${took} of theirs.`, Math.floor(c.x), Math.floor(c.y), 'good'); }
}

/** Robots get out from under ice about to fall: those with nothing to do, Workers and Haulers, and a rival's whatever they are at. */
function iceClear() {
  for (const u of S.bots) {
    if (u.dead || u.inside || u.owner < 0 || BOTS[u.type].rail || BOTS[u.type].craft || u.ferryWait || (u.task && u.task.type === 'flee')) continue;
    const k = iceOver(u);
    if (!k || S.ice.st[k] !== 1 || !iceUnder(u, k)) continue;
    const ai = !!S.players[u.owner].ai, army = isArmy(u);
    if (army && u.task && !ai) continue; // (it has its orders)
    if (!army && iceThrough(u, k)) continue;
    const to = iceOut(u);
    if (to < 0) continue;
    const was = army ? u.task : null;
    if (!army) cancelTask(u);
    u.path = null; u.fight = 0;
    u.task = { type: 'flee', ice: k, to, ...(was ? { was } : {}) };
  }
}
/** Is robot u, on its way, out from under plate k before it comes down? */
function iceThrough(u, k) {
  if (!u.path || !(u.vel > 0.3)) return false;
  for (let n = u.pi || 0, d = 1; n < u.path.length && d < 9; n++, d++) if (!iceDue(u.path[n])) return d / u.vel < S.ice.t[k] - S.time;
  return false;
}
/** The plate over robot u (0: none). */
function iceOver(u) { const i = Math.floor(u.x), j = Math.floor(u.y); return inMap(i, j) ? S.ocean.ice.plate[tIdx(i, j)] : 0; }
/** The nearest tile robot u can walk to with no ice about to fall on it, or -1. */
function iceOut(u) {
  const s = tIdx(Math.floor(u.x), Math.floor(u.y)), seen = new Set([s]), q = [s];
  for (let h = 0; h < q.length && h < 400; h++) {
    const a = q[h], i = a % S.W, j = (a / S.W) | 0;
    if (a !== s && !iceDue(a) && !S.bAt[a]) return a;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(i + dx, j + dy)) continue;
      const b = tIdx(i + dx, j + dy);
      if (seen.has(b) || !walkable(b) || S.bAt[b] || !canStep(a, b) || seaShut(u.owner, a, b)) continue;
      seen.add(b); q.push(b);
    }
  }
  return -1;
}
/** Robot u on its way out from under the ice (doFlee): it waits outside till it has come down, then goes back to what it was at. */
function iceWalk(u, t, dt) {
  u.busy = 0;
  if (S.ice.st[t.ice] !== 1) { u.path = null; u.vel = 0; u.task = t.was && (t.was.type !== 'hold' || !t.was.rally || rallyById(t.was.rally)) ? t.was : null; return; }
  if (!iceDue(tIdx(Math.floor(u.x), Math.floor(u.y)))) { u.path = null; u.vel = 0; u.moved = 0; return; }
  if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) { u.path = null; u.task = t.was || null; }
}

/* ------------------------------------------------------------------ shooting it on purpose */

/** Why there is nothing to shoot at over tile t ('' if there is): an ice wall there, or ice over it. */
function iceShotWhy(t) {
  if (iceWallAt(t)) return '';
  if (S.cave[t]) return 'That is inside a sea cave, under rock. Pick a spot in open water.';
  const k = S.ocean.ice.plate[t];
  return !k ? 'There is no ice over that spot.' : S.ice.st[k] === 2 ? 'The ice there has already fallen.' : S.ice.st[k] === 1 ? 'The ice there is about to fall.' : '';
}
/** Why Mortar Pit b can't reach tile t ('' if it can). */
function iceMortarWhy(b, t) {
  const def = BDEFS[b.type], d = dist(b.x, b.y, t % S.W, (t / S.W) | 0), R = def.range + auraRange(b);
  return !b.built ? 'The Mortar Pit isn\'t built yet.' : d > R ? `Out of range: the Mortar Pit reaches ${Math.round(R * 10) / 10} tiles.` : d < def.minRange ? `Too close: a Mortar Pit can't hit anything within ${def.minRange} tiles.` : '';
}
/** Player p's Pikes and Mortar Pits among `ids` shoot the ice over tile (i, j), or the ice wall on it. { n, why } */
function iceShot(p, ids, i, j) {
  if (!S.ice || !inMap(i, j)) return { n: 0, why: 'There is no ice there.' };
  const t = tIdx(i, j);
  let why = iceShotWhy(t), n = 0;
  if (why) return { n, why };
  for (const id of new Set(ids)) {
    const e = getE(id);
    if (!e || e.dead || e.owner !== p) continue;
    if (e.ent === 'b' && e.type === 'mortar') { const w = iceMortarWhy(e, t); if (w) { why = why || w; continue; } clearFocus(e); e.iceT = t; n++; }
    else if (e.type === 'pike') { e.task = { type: 'ice', t }; e.quiet = 0; n++; }
  }
  return { n, why: n ? '' : why || 'Only Pikes and Mortar Pits can shoot the ice.' };
}
/** What a shot at tile t goes for: { t: a tile, wall: 1 for an ice wall }, or null when it is done. (`o`, where it was first aimed: a wall's way through is opened tile by tile.) */
function iceMark(T, x, y) {
  const t = T.t;
  if (T.line) { while (T.line.length && !iceWallAt(T.line[0])) T.line.shift(); return T.line.length ? { t: T.line[0], wall: 1 } : null; }
  if (iceWallAt(t)) { T.line = iceLine(t, x, y); return { t: T.line[0], wall: 1 }; }
  const k = S.ocean.ice.plate[t];
  return k && !S.ice.st[k] ? { t, wall: 0 } : null;
}
/** For submarines of p's from (hx, hy): the tile of plate k to shoot at and the spot (x, y) to do it from that the fewest enemy Torpedo Turrets reach, the nearest of those ((sx, sy): the way it faces). */
function iceHang(p, k, hx, hy) {
  let best = null;
  for (const t of iceTiles(k)) {
    if (S.cave[t]) continue;
    const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
    for (let a = 0; a < 16; a++) {
      const sx = dcos(a * Math.PI / 8), sy = dsin(a * Math.PI / 8), r = ICE.reach - 0.5, ax = x + sx * r, ay = y + sy * r;
      if (ax < 1 || ay < 1 || ax > S.W - 1 || ay > S.H - 1 || S.ocean.ice.plate[tIdx(Math.floor(ax), Math.floor(ay))] === k) continue;
      const n = seaGuns(p, ax, ay), d = dist2(ax, ay, hx, hy);
      if (!best || n < best.n || (n === best.n && d < best.d)) best = { t, x: ax, y: ay, n, d, sx, sy };
    }
  }
  return best;
}
/** Pike u on its order T to shoot the ice (pikeTick): where it goes and whether it fires. False when there is nothing left to shoot. */
function icePike(u, T) {
  const M = iceMark(T, u.x, u.y);
  if (!M) return false;
  const x = (M.t % S.W) + 0.5, y = ((M.t / S.W) | 0) + 0.5, k = M.wall ? -1 : S.ocean.ice.plate[M.t];
  if (T.a === undefined) T.a = wrapAngle(datan2(u.y - y, u.x - x) + ((u.id % 5) - 2) * 0.13);
  if (T.at !== M.t) { // (it hangs off outside what will come down, on the side it comes from)
    let d = SUB.pike.hold;
    while (d < ICE.reach - ICE.off) { const i = Math.floor(x + dcos(T.a) * d), j = Math.floor(y + dsin(T.a) * d); if (!inMap(i, j) || S.ocean.ice.plate[tIdx(i, j)] !== k) break; d += 0.25; }
    d += k > 0 ? ICE.off : 0;
    T.at = M.t; T.x = clamp(x + dcos(T.a) * d, 0.5, S.W - 0.5); T.y = clamp(y + dsin(T.a) * d, 0.5, S.H - 0.5);
    if (k > 0 && seaGuns(u.owner, T.x, T.y)) { const H = iceHang(u.owner, k, u.x, u.y); if (H) { const da = ((u.id % 3) - 1) * 0.6; T.t = T.at = M.t = H.t; T.x = clamp(H.x - H.sy * da, 0.5, S.W - 0.5); T.y = clamp(H.y + H.sx * da, 0.5, S.H - 0.5); } } // (out of the Torpedo Turrets' reach, where it can be)
  }
  const F = u.sf;
  if (dist2(u.x, u.y, T.x, T.y) > 0.36) { F.tx = T.x; F.ty = T.y; if (F.ph === 'hold') F.ph = 'go'; }
  F.land = false; F.pad = 0;
  if (F.ph === 'down') F.ph = 'up';
  T.m = M.t; T.w = M.wall;
  return true;
}
/** ...and it fires, once it is there and its nose is round. */
function icePikeFire(u, T, dt) {
  const x = (T.m % S.W) + 0.5, y = ((T.m / S.W) | 0) + 0.5;
  if (u.sf.ph !== 'hold' || dist2(u.x, u.y, x, y) > ICE.reach * ICE.reach) return;
  const off = wrapAngle(datan2(y - u.y, x - u.x) - (u.face || 0));
  u.face = wrapAngle((u.face || 0) + clamp(off, -SPACE.turn * dt, SPACE.turn * dt));
  if (u.cd > 0 || Math.abs(off) > 0.3) return;
  u.cd = SUB.pike.reload; u.torp--;
  const x0 = u.x + dcos(u.face) * 0.7, y0 = u.y + dsin(u.face) * 0.7;
  seaState().tp.push({ k: T.w ? 4 : 3, o: u.owner, from: u.id, tgt: 0, t: 0, dur: Math.max(0.15, dist(x0, y0, x, y) / SUB.pike.run), x0, y0, x1: x, y1: y });
  sfx('torpfire', x0, y0);
}
/** A torpedo fired at the ice gets there (torpHit): k 3 the ceiling over it, 4 an ice wall. */
function iceTorp(m) {
  if (m.k === 4) { addFx('torphit', m.x1, m.y1, { life: 0.9, seed: (m.x1 * 7.1 + m.y1 * 3.3) % 1 }); sfx('torphit', m.x1, m.y1); iceBlast(m.x1, m.y1, 0, m.o); return; }
  addFx('icehit', m.x1, m.y1, { life: 1.3, seed: S.tick % 97 }); sfx('icehit', m.x1, m.y1);
  iceCrack(tIdx(Math.floor(m.x1), Math.floor(m.y1)), ICE.aimed, m.o);
}
/** Mortar Pit b, told to shoot the ice (b.iceT): it fires at that and nothing else till it is done. True if that is what it does (updateMortar). */
function iceMortar(b, def) {
  if (b.focus) { delete b.iceT; delete b.iceL; return false; } // (aimed at an enemy since)
  const m = def.mortar, T = b.iceL || (b.iceL = { t: b.iceT }), M = T.t === b.iceT ? iceMark(T, b.x + 0.5, b.y + 0.5) : iceMark((b.iceL = { t: b.iceT }), b.x + 0.5, b.y + 0.5);
  if (!M || iceMortarWhy(b, M.t)) { delete b.iceT; delete b.iceL; return false; }
  if (!(b.shells > 0)) {
    if (!((b.stock.ammo || 0) > 0)) { b.status = 'No Ammo for shells: haulers bring it from storage'; b.cd = 1; return true; }
    bump(b.stock, 'ammo', -1); usedGood(b.owner, 'ammo', 1); b.shells = m.shells;
  }
  const cx = b.x + 0.5, cy = b.y + 0.5, x = (M.t % S.W) + 0.5, y = ((M.t / S.W) | 0) + 0.5;
  b.shells--; b.cd = m.reload * auraRate(b); b.aim = datan2(y - cy, x - cx); b.flash = S.time; b.working = true; b.status = M.wall ? 'Shelling the ice wall' : 'Shooting the ice';
  S.missiles.push({ owner: b.owner, from: b.id, shell: true, ice: M.wall ? 2 : 1, t: 0, dur: m.flight, x0: cx, y0: cy, x1: x, y1: y });
  addFx('muzzle', cx + dcos(b.aim) * 0.2, cy + dsin(b.aim) * 0.2 - 0.35, { a: -Math.PI / 2, color: '#ffd27a', life: 0.12, big: true });
  sfx('thump', cx, cy);
  return true;
}
/** ...and its shell gets there (shellImpact). */
function iceShell(m) {
  if (m.ice === 2) { addFx('torphit', m.x1, m.y1, { life: 0.9, seed: (m.x1 * 7.1 + m.y1 * 3.3) % 1 }); sfx('shellhit', m.x1, m.y1); iceBlast(m.x1, m.y1, 0, m.owner); return; }
  addFx('icehit', m.x1, m.y1, { life: 1.3, seed: S.tick % 97 }); sfx('icehit', m.x1, m.y1);
  iceCrack(tIdx(Math.floor(m.x1), Math.floor(m.y1)), ICE.aimed, m.owner);
}

/** Player `owner`'s Torches among `ids` cut a way through the ice wall at tile (i, j). { n, why } */
function iceCutOrder(owner, ids, i, j) {
  const t = S.ice && inMap(i, j) ? tIdx(i, j) : -1;
  if (t < 0 || !iceWallAt(t)) return { n: 0, why: 'No ice wall there.' };
  const torches = orderable(owner, ids).filter((u) => BOTS[u.type].flame);
  if (!torches.length) return { n: 0, why: 'Only Torches cut the ice.' };
  let n = 0;
  for (const u of torches) {
    const at = u.inside ? getE(u.inside) : null, x = at ? at.x + 0.5 : u.x, y = at ? at.y + 0.5 : u.y;
    readyForOrder(u);
    u.task = { type: 'tideburn', ice: 1, line: iceLine(t, x, y) };
    n++;
  }
  return { n, why: '' };
}
/** A Torch cutting an ice wall (doTideBurn, task.ice): it walks up to the next tile of its line, burns through it, and goes on till the way is open. Out of fire, it refills and comes back. */
function iceCutWork(u, t, dt) {
  while (t.line.length && !iceWallAt(t.line[0])) { t.line.shift(); t.on = 0; u.path = null; }
  if (!t.line.length) { u.task = null; u.path = null; tideBurnDone(u); return; }
  const w = t.line[0], i = w % S.W, j = (w / S.W) | 0, x = i + 0.5, y = j + 0.5, R2 = TORCH.scorchReach * TORCH.scorchReach;
  if (!((u.gel ?? botTank(u.type, u.owner).cap) > 0.05)) { u.resume = t; u.task = null; t.on = 0; const f = fuelPoint(u); if (f) u.task = { type: 'refill', bld: f.id }; else u.resume = null; return; }
  if (!t.on || dist2(u.x, u.y, x, y) > R2) {
    t.on = 0;
    if (dist2(u.x, u.y, x, y) > R2) {
      const to = iceBeside(w, u);
      if (to < 0 || travel(u, to % S.W, (to / S.W) | 0, dt) === null) { u.task = null; u.path = null; tideBurnDone(u); return; }
      return;
    }
    t.on = 1; u.path = null; u.vel = 0; u.cd = 0;
  }
  u.path = null; u.vel = 0;
  u.gel = Math.max(0, (u.gel ?? botTank(u.type, u.owner).cap) - dt);
  S.ice.cut[w] = (S.ice.cut[w] || 0) + dt;
  if (u.cd <= 0) {
    u.cd = TORCH.tick;
    const d = dist(u.x, u.y, x, y), ang = d > 0.05 ? datan2(y - u.y, x - u.x) : u.face || 0, ca = dcos(ang), sa = dsin(ang);
    u.face = ang; u.flameT = S.time;
    addFx('flame', u.x + ca * 0.42, u.y + sa * 0.42, { a: ang, len: Math.max(0.5, d + 0.2), life: 0.34, seed: S.tick + u.id * 7, owner: u.owner });
    if (S.time - (u.flSnd || 0) > 0.55) { u.flSnd = S.time; sfx('flame', u.x, u.y); }
  }
  if (S.ice.cut[w] >= ICE.cut) iceOpen(w);
}
/** The open tile beside wall tile w (straight or slantwise) nearest robot u, or -1. */
function iceBeside(w, u) {
  let best = -1, bd = Infinity;
  const x = w % S.W, y = (w / S.W) | 0, z = S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))];
  for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) {
    if (!inMap(i, j) || (i !== x && j !== y)) continue;
    const t = tIdx(i, j);
    if (!walkable(t) || S.bAt[t] || S.zone[t] !== z) continue;
    const d = dist2(i + 0.5, j + 0.5, u.x, u.y);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

/* ------------------------------------------------------------------ the check of a multiplayer game, and of a save */

/** The ice, for hashState (seaHash). */
function iceHash(int, num) {
  const I = S.ice;
  int(-107); int(I.falls); int(I.dug.length); for (const t of I.dug) int(t);
  for (let k = 1; k < I.st.length; k++) if (I.st[k] || I.cr[k] || I.melt[k] || I.th[k] !== S.ocean.ice.thick[k]) { int(k); int(I.st[k]); num(I.cr[k]); int(I.th[k]); num(I.t[k]); int(I.by[k]); num(I.melt[k]); }
  for (const t in I.cut) { int(+t); num(I.cut[t]); }
  for (const u of S.bots) if (!u.dead && u.task && (u.task.type === 'ice' || (u.task.ice && u.task.type === 'flee'))) { int(u.id); int(u.task.t ?? u.task.ice); }
  for (const b of S.buildings) if (!b.dead && b.iceT !== undefined) { int(b.id); int(b.iceT); }
}
/** A save's ice (oceanCheckSave). */
function iceCheckSave(o, bad) {
  const O = o.ocean.ice, I = o.ice, N = o.W * o.H, on = !!(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).ice;
  if (!on) { if (O != null || I != null) bad(); return; }
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z, num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z;
  const tiles = (l) => Array.isArray(l) && l.length <= N && l.every((t) => int(t, 0, N - 1));
  if (!O || O.v !== ICE.ver || !tiles(O.lead) || !tiles(O.wall) || !Array.isArray(O.thick) || O.thick.length > 4096 || !O.thick.every((v) => int(v, 0, 3))) bad();
  const n = O.thick.length;
  if (!Array.isArray(O.plate) || O.plate.length !== N || !O.plate.every((k) => int(k, 0, n - 1))) bad();
  const all = (l, f) => Array.isArray(l) && l.length === n && l.every(f);
  if (!I || typeof I !== 'object' || I.v !== ICE.ver || !all(I.cr, (v) => num(v, 0, 99)) || !all(I.th, (v) => int(v, 0, 3)) || !all(I.st, (v) => int(v, 0, 2)) || !all(I.t, (v) => num(v, 0, 1e9)) || !all(I.by, (v) => int(v, -1, o.players.length - 1)) || !all(I.melt, (v) => num(v, 0, 1e9))) bad();
  if (!tiles(I.dug) || !int(I.falls, 0, 1e6) || !I.cut || typeof I.cut !== 'object' || Array.isArray(I.cut) || !Object.entries(I.cut).every(([t, v]) => /^\d+$/.test(t) && +t < N && num(v, 0, 99))) bad();
  const line = (l) => l === undefined || tiles(l);
  for (const u of o.bots || []) for (const T of u ? [u.task, u.resume, u.task && u.task.was] : []) if (T && ((T.type === 'ice' && (!int(T.t, 0, N - 1) || !line(T.line))) || (T.type === 'tideburn' && T.ice && !tiles(T.line)) || (T.type === 'flee' && T.ice !== undefined && (!int(T.ice, 1, n - 1) || !int(T.to, 0, N - 1))))) bad();
  for (const b of o.buildings || []) if (b && b.iceT !== undefined && (!int(b.iceT, 0, N - 1) || (b.iceL && !line(b.iceL.line)))) bad();
}

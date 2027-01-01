/**
 * Emerald Caldera (SHAPE_PRESETS caldera; the owner's idea, Dec 31 2026): a green volcanic island in open sea for two to
 * four colonies, one on each corner's coast. The mountain in the middle can't be climbed or built on. Two lava tubes run
 * under it from coast to coast through the open crater, the short way across for everyone. A trail from each coast climbs
 * to the crater's rim, where Thermal Plants make Fuel on steam vents in thick mist. Every few minutes lava pours
 * out of one tube, both ways, over the beach and into the sea: what is in its way burns, and as it cools it leaves Ore,
 * Crystal and rarer things on the black rock until the next surge.
 *
 *   caldMap(seed, W, H, cfg)  the map (generateMap)
 *   S.cald                    { v, kind: what each tile is (CALD_K), flow: 0, or 1 + arm * 1024 + its place along the arm,
 *                             mouth: that place at the tube's mouth, len: at the end, falls: waterfalls [x, y], vents: the rim's steam vents,
 *                             ph: 'calm' 'warn' 'flow' 'hold' 'cool', tube: 0 (west to east) or 1 (north to south), the next or
 *                             the one under way, at: when the lava comes, or when the phase ends, f: how far the lava has come,
 *                             c: how far it has cooled, n: surges so far, dep: what it leaves [tile, resource, amount] }
 *   caldTick()                the surges (simStep)
 *   caldKeepWhy(t)            why nothing can be built on tile t (canPlace and the rest)
 *   caldCost(t)               a tube about to flood is dear to walk (tileCost)
 *   caldMist(t)               is tile t in the rim's mist? Who is hidden there: caldMistTick, leafMiss (js/forest.js)
 *   caldHash, caldCheckSave   its part of the lockstep check, and of a save
 *
 * Its look is in js/caldera-ui.js.
 */
const CALD = {
  ver: 1, seed: 0x51c4a3,
  // Everything below in half map widths from the middle (r) and degrees from the way to a corner (a).
  land: 0.775, square: 0.095, mount: 0.47, crater: 0.2, rim: 0.295, lake: 0.078, base: 0.685,
  tube: 0.052, bend: 0.055, fan: 0.095, tip: 0.86, // (the tubes' half width, how far they wind, the delta's half width and its end out in the sea)
  brook: { a: 23, r0: 0.45, r1: 0.92, w: 0.8, fords: [0.56, 0.7] },
  ledge: { x: -0.2, w: 0.1 }, // (high ground by each tube's mouth, one ramp up from the coast; the trail to the rim starts there)
  fuel: { every: 10, holds: 10 }, // (a Thermal Plant on a vent: one Fuel every so many seconds, and how much it holds)
  vents: [-24, 0, 24], sight: 4, show: 4, // (the rim's: degrees; how near a foe has to be to see something in the mist, and how long a shot gives it away)
  // The fields of each quarter: [what, a, r, tiles on a Large map for two, how rich]
  // (few at home and next to nothing further along the coast: the lava tubes are where the goods are)
  fields: [
    ['ore', -13, 0.55, 6, 1], ['crystal', 11, 0.545, 5, 1], ['stalk', -20, 0.8, 10, 1], ['stalk', 14, 0.84, 7, 1], ['stone', 3, 0.5, 6, 1], ['stone', -30, 0.68, 3, 1],
    ['soil', -8, 0.83, 13, 1], ['soil', 33, 0.62, 8, 1], ['oil', 17, 0.68, 2, 1], ['oil', -34, 0.6, 2, 1.4], ['ore', 34, 0.74, 2, 1], ['crystal', -36, 0.76, 2, 1],
    ['ore', -22, 0.14, 4, 1.2], ['crystal', 20, 0.14, 4, 1.2], ['uranium', 0, 0.165, 1, 1],
  ],
  first: 240, gap: [240, 360], warn: 30, speed: 3, hold: 25, cools: 4, // (seconds; tiles a second)
  // What a surge leaves on the open part of each arm: the share of its tiles, and how much is in each.
  leaves: { ore: [0.17, 1.6], crystal: [0.14, 1.6], titanium: [0.035, 0.35], uranium: [0.02, 1.5] },
  loot: { ore: 5, crystal: 5 }, piles: 2, // (and crates in the tube)
};
const CALD_K = { sea: 0, green: 1, sand: 2, flow: 3, crater: 4, rock: 5, lake: 6, rim: 7 };
const CALD_WAYS = ['west to east', 'north to south'], CALD_SIDES = ['east', 'south', 'west', 'north'];

/* ------------------------------------------------------------------ the map */

/** How big it is (mapDims): a square, with room for the sea all round; more of it for three or four. */
function caldDims(st) { const z = SIZE_PRESETS[shapeSize(st.shape, mapSizeForPlayers(st.size, st.players))], a = 2 * Math.round(Math.sqrt(z.w * z.h * (st.players >= 3 ? 2.1 : 1.65)) / 2); return { W: a, H: a }; }

/** How far (x, y) is from nothing. (Not Math.hypot, which may differ from browser to browser.) */
function caldDist(x, y) { return Math.sqrt(x * x + y * y); }
/** Where arm 0 (due east) runs at r half widths from the middle: how far off its line. */
function caldBend(r) { const k = clamp((r - CALD.crater) / (CALD.mount - CALD.crater), 0, 1), o = clamp((r - CALD.mount) / (CALD.tip - CALD.mount), 0, 1); return CALD.bend * (dsin(k * 2 * Math.PI) - 0.8 * dsin(o * Math.PI)); }

function caldMap(seed, W, H, cfg) {
  const O = CALD, N = W * H, h = W / 2, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], K = CALD_K, np = cfg.players || 2;
  const terrain = new Uint8Array(N).fill(T_WATER), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const kind = new Array(N).fill(0), flow = new Array(N).fill(0), lava = new Uint8Array(N), ford = new Uint8Array(N), sd = (seed ^ O.seed) >>> 0, rng = makeRng(sd), s1 = sd % 9973;
  const X = (t) => ((t % W) + 0.5 - h) / h, Y = (t) => (((t / W) | 0) + 0.5 - h) / h, id = (x, y) => clamp(Math.floor(y * h + h), 0, H - 1) * W + clamp(Math.floor(x * h + h), 0, W - 1);
  const turn = (t) => (t % W) * W + (W - 1 - ((t / W) | 0)), all = (t, fn) => { for (let k = 0, u = t; k < 4; k++, u = turn(u)) fn(u, k); };
  // (Noise that is the same in every quarter: the four turns' mean, so no quarter is better than another.)
  const nz = (t, size, o) => { let v = 0; all(t, (u) => { v += fbm((u % W) / size, ((u / W) | 0) / size, s1 + o, 2); }); return (v / 4 - 0.5) * 2; };
  const polar = (a, r) => { const q = ((135 + a) * Math.PI) / 180; return [dcos(q) * r, dsin(q) * r]; }; // (the south-west corner's: a turns toward the west coast)
  // 1) Sea, coast, mountain, crater and its lava lake.
  for (let t = 0; t < N; t++) {
    const x = X(t), y = Y(t), r = Math.sqrt(x * x + y * y), ax = Math.abs(x), ay = Math.abs(y), sq = r ? r * (1 - O.square * ((2 * ax * ay) / (r * r)) * ((2 * ax * ay) / (r * r))) : 0;
    const shore = O.land + 0.1 * nz(t, 9, 11) + 0.07 * nz(t, 4.5, 13) - sq, ridge = O.mount + 0.075 * nz(t, 3.4, 23) + 0.03 * nz(t, 8, 29);
    if (shore <= 0) continue;
    terrain[t] = T_GROUND;
    kind[t] = shore < 0.085 + 0.05 * nz(t, 5, 31) ? K.sand : K.green;
    if (r < O.lake + 0.012 * nz(t, 2.5, 37)) { kind[t] = K.lake; terrain[t] = T_WATER; lava[t] = 1; } else if (r < O.crater + 0.03 * nz(t, 3, 41)) kind[t] = K.crater;
    else if (r < O.rim + 0.012 * nz(t, 3, 43)) { kind[t] = K.rim; elev[t] = 2; }
    else if (r < ridge) { kind[t] = K.rock; terrain[t] = T_ROCK; }
  }
  // 2) The four arms of the two tubes: the way the lava comes, from inside the crater's wall to a delta in the sea.
  const way = []; let along = 0;
  for (let r = O.crater - 0.01, px = null, py = 0; r <= O.tip; r += 0.25 / h) { const y = caldBend(r); if (px !== null) along += caldDist(r - px, y - py) * h; way.push([r, y, along]); px = r; py = y; }
  const mouth = Math.round(way.find((w) => w[0] >= O.mount + 0.03)[2]), len = Math.ceil(along) + 1;
  for (let t = 0; t < N; t++) {
    const x = X(t), y = Y(t);
    if (x < O.crater - 0.05 || Math.abs(y) > 0.3) continue;
    let bd = 9, at = null;
    for (const w of way) { const d = caldDist(x - w[0], y - w[1]); if (d < bd) { bd = d; at = w; } }
    const o = clamp((at[0] - 0.62) / (O.tip - 0.05 - 0.62), 0, 1), wide = Math.max(O.tube, 1.9 / h) + (O.fan - O.tube) * o * o + (at[0] > O.mount + 0.03 ? 0.022 * nz(t, 2.2, 47) : 0);
    if (bd > wide) continue;
    all(t, (u, k) => { flow[u] = 1 + k * 1024 + Math.min(len, Math.round(at[2])); kind[u] = K.flow; terrain[u] = T_GROUND; elev[u] = 0; lava[u] = 0; });
  }
  // (One tile of rock or beach by the arm is left as it is; a lone rock tile out on the plain is cleared.)
  for (const t of kind.map((k, t) => (k === K.rock && [1, -1, W, -W].filter((d) => kind[t + d] === K.rock).length < 2 ? t : -1))) if (t >= 0) { kind[t] = K.green; terrain[t] = T_GROUND; }
  // (A few crags out on the plain, clear of the bases.)
  { const [x, y] = polar(0, O.base); for (let t = 0; t < N; t++) if (kind[t] === K.green && nz(t, 2.7, 59) > 0.33) { let far = true; all(t, (u) => { if (caldDist(X(u) - x, Y(u) - y) < 7.5 / h) far = false; }); if (far) { kind[t] = K.rock; terrain[t] = T_ROCK; } } }
  // 3) A brook in each quarter, from a waterfall at the mountain's foot to the sea, with two fords.
  const falls = [], B = O.brook;
  {
    const wob = rng() * 6, pts = [];
    let head = null;
    for (let r = B.r0; r < B.r1; r += 0.3 / h) { const [x, y] = polar(B.a + 5 * dsin(r * 13 + wob) + 2, r); if (terrain[id(x, y)] === T_ROCK) { head = null; pts.length = 0; continue; } if (!head) head = [x, y]; pts.push([x, y, r]); }
    for (const [x, y, r] of pts) {
      const rad = Math.max(B.w, r - (head ? caldDist(head[0], head[1]) : 0) < 2.2 / h ? 1.5 : 0) / h, wade = B.fords.some((f) => Math.abs(r - f) < 1.35 / h);
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const u = id(x + i / h, y + j / h);
        if (caldDist(X(u) - x, Y(u) - y) > rad || flow[u] || terrain[u] === T_ROCK) continue;
        all(u, (q) => { if (terrain[q] !== T_WATER) { terrain[q] = T_WATER; kind[q] = K.sea; } if (wade && caldDist(X(u) - x, Y(u) - y) <= rad) ford[q] = 1; });
      }
    }
    for (let t = 0; t < N; t++) if (ford[t] && terrain[t] !== T_WATER) ford[t] = 0;
    if (head) all(id(head[0], head[1]), (u) => falls.push([u % W, (u / W) | 0]));
  }
  // 4) The trail up to the rim, two tiles wide, and the ledge it starts from by each mouth, with one ramp up from the coast.
  {
    const c0 = Math.floor(O.ledge.x * h + h), cols = [c0, c0 + 1];
    let j = Math.floor(h);
    while (j < H - 2 && !cols.every((i) => kind[j * W + i] === K.rim && kind[(j + 1) * W + i] !== K.rim)) j++;
    if (j >= H - 2) for (j = H - 3; j > h && !cols.some((i) => kind[j * W + i] === K.rim);) j--;
    for (const i of cols) for (let q = Math.floor(h); q <= j; q++) if (kind[q * W + i] === K.rock) all(q * W + i, (u) => { kind[u] = K.rim; terrain[u] = T_GROUND; elev[u] = 2; });
    for (const i of cols) if (kind[j * W + i] !== K.rim) all(j * W + i, (u) => { kind[u] = K.rim; terrain[u] = T_GROUND; elev[u] = 2; });
    let e = j + 1;
    for (; e < H - 4 && (e < j + 4 || cols.some((i) => kind[e * W + i] === K.rock)); e++) for (const i of cols) all(e * W + i, (u) => { kind[u] = K.rim; terrain[u] = T_GROUND; elev[u] = 1; });
    for (const i of cols) all((j + 1) * W + i, (u) => { ramp[u] = 1; });
    const hill = new Set(), cx = c0 + 1, cy = e + 1.2;
    for (let t = 0; t < N; t++) if (terrain[t] === T_GROUND && kind[t] === K.green && !elev[t] && caldDist((t % W) + 0.5 - cx, ((t / W) | 0) + 0.5 - cy) < O.ledge.w * h + 0.7 * nz(t, 3, 53)) hill.add(t);
    for (const i of cols) for (const q of [e, e + 1, e + 2]) if (kind[q * W + i] === K.green && terrain[q * W + i] === T_GROUND) hill.add(q * W + i);
    for (const t of hill) all(t, (u) => { elev[u] = 1; });
    const up = [], [bx, by] = polar(0, O.base);
    for (const t of hill) for (const d of [1, -1, W, -W]) {
      const a = t + d, b = a + d, g = Math.abs(d) === 1 ? W : 1;
      if (hill.has(t + g) && [a, b, a + g, b + g].every((u) => terrain[u] === T_GROUND && !elev[u] && !flow[u] && kind[u] === K.green)) up.push([caldDist(X(a) - bx, Y(a) - by), a, a + g]);
    }
    up.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (up.length) for (const a of up[0].slice(1)) all(a, (u) => { ramp[u] = 1; });
  }
  // (The rim's steam vents.)
  const vents = [];
  for (const a of O.vents) {
    const [x, y] = polar(a, (O.crater + O.rim) / 2 + 0.005);
    let best = -1, bd = 1e9;
    for (let t = 0; t < N; t++) if (kind[t] === K.rim && elev[t] === 2 && !vents.includes(t) && [1, -1, W, -W].every((d) => !ramp[t + d])) { const d = caldDist(X(t) - x, Y(t) - y); if (d < bd) { bd = d; best = t; } }
    if (best >= 0) all(best, (u) => vents.push(u));
  }
  // 5) The bases, their ground level and clear, and the fields.
  const [bx, by] = polar(0, O.base), home = id(bx, by), hx = home % W, hy = (home / W) | 0;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i * i + j * j <= 13) all((hy + j) * W + hx + i, (u) => { terrain[u] = T_GROUND; elev[u] = 0; ramp[u] = 0; ford[u] = 0; if (kind[u] !== K.sand) kind[u] = K.green; });
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL, uranium: R_URANIUM }, more = (W * W) / (74 * 74), ugly = (t) => { for (const d of [1, -1, W, -W]) if (ramp[t + d]) return true; return false; };
  for (const [what, a, r, n0, rich] of O.fields) {
    if (what === 'uranium' && !cfg.nuke) continue;
    const [x, y] = polar(a, r), near = [], thin = what === 'soil' || what === 'oil' || what === 'uranium' ? 1 : Math.min(1.35, RPR.density / 0.78), n = Math.max(1, Math.round(n0 * Math.pow(more, what === 'ore' || what === 'crystal' ? 0.4 : 0.75) * thin)); // (Resources: the fields themselves, not only what is in them)
    for (let t = 0; t < N; t++) {
      const d = caldDist(X(t) - x, Y(t) - y) * h;
      if (d > 9 + 2 * more || terrain[t] !== T_GROUND || res[t] || fert[t] || ramp[t] || flow[t] || ugly(t) || caldDist((t % W) - hx, ((t / W) | 0) - hy) < 4.4 || (what === 'soil' && kind[t] !== K.green) || kind[t] === K.rim || (r < O.crater) !== (kind[t] === K.crater)) continue;
      near.push([d + rng() * 1.1, t]);
    }
    near.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (const [, t] of near.slice(0, n)) all(t, (u) => {
      if (what === 'soil') { fert[u] = 1; return; }
      res[u] = TYPE[what]; amt[u] = clamp(Math.round(RES[res[u]].amount * (what === 'uranium' ? 1 : RPR.amount) * rich), 1, 255);
    });
  }
  // The corners in the players' order: south-west, north-west, north-east, south-east; two land across from each other, three leave the north-west free.
  const c4 = []; all(home, (u) => c4.push({ x: u % W, y: (u / W) | 0 }));
  const bases = np === 4 ? c4 : np === 3 ? [c4[0], c4[2], c4[3]] : [c4[0], c4[2]];
  return { terrain, res, amt, grow, elev, ramp, fert, bases, spare: np === 3 ? c4[1] : null, choke: null, lava, ford, tidal: null, fault: null, volcano: null, cald: { kind, flow, mouth, len, falls, vents } };
}
/** A new game on it (layGame): S.cald, from what caldMap made, with the last surges' deposits lying there. */
function caldStart(m) {
  S.cald = { v: CALD.ver, kind: m.kind, flow: m.flow, mouth: m.mouth, len: m.len, falls: m.falls, vents: m.vents, ph: 'calm', tube: hash2(S.seed % 9973, 5, 61) < 0.5 ? 0 : 1, at: CALD.first, f: 0, c: 0, n: 0, dep: [] };
  for (const [t, r, a] of caldLeaves(0, 0)) for (const q of [t, (t % S.W) * S.W + S.W - 1 - ((t / S.W) | 0)]) { S.res[q] = r; S.amt[q] = a; S.grow[q] = 1; } // (the same at all four ends, a quarter turn apart)
  for (let t = 0; t < m.flow.length; t++) if (m.flow[t] || m.kind[t] === CALD_K.crater || m.kind[t] === CALD_K.rim) S.decor && (S.decor[t] = 0);
}

/* ------------------------------------------------------------------ what a tile is */

const _cald = { of: null, arm: null };
/** The tiles of each arm by how far along they lie: worked out from S.cald, again for a new game or a load. */
function cald() {
  const G = S.cald, D = _cald;
  if (D.of === G) return D;
  D.of = G; D.arm = [[], [], [], []];
  for (let t = 0; t < G.flow.length; t++) if (G.flow[t]) D.arm[caldArm(t)].push(t);
  for (const l of D.arm) l.sort((a, b) => caldAlong(a) - caldAlong(b) || a - b);
  return D;
}
/** Which arm lava tile t is of (0 east, 1 south, 2 west, 3 north), and its place along it. */
function caldArm(t) { return ((S.cald.flow[t] - 1) / 1024) | 0; }
function caldAlong(t) { return (S.cald.flow[t] - 1) % 1024; }
/** Is tile t inside a tube, under the mountain? */
function caldTubed(t) { return !!S.cald.flow[t] && caldAlong(t) < S.cald.mouth; }
/** Is tile t under flowing lava? */
function caldHot(t) { return !!S.cald.flow[t] && S.terrain[t] === T_CHASM; }
/** Is lava on its way to tile t, or on it? (Not any more once it has cooled there.) */
function caldDue(t) { const G = S.cald; return G.ph !== 'calm' && !!G.flow[t] && caldArm(t) % 2 === G.tube && caldAlong(t) >= G.c; }
/** How many times as dear crossing tile t is for that (tileCost): 0 if it isn't. */
function caldCost(t) { return S.cald.ph !== 'calm' && caldDue(t) ? 30 : 0; }
/** Why nothing stands on tile t ('' if it can); `way`: a road, track or pipe (these can cross the lava's path, and burn). */
function caldKeepWhy(t, way) {
  const G = S.cald, k = G.kind[t];
  if (k === CALD_K.rock) return 'The mountain is too steep to build on or dig through. Use the lava tubes.';
  if (k === CALD_K.lake) return 'This is the lava lake.';
  if (caldHot(t)) return 'Lava is flowing here.';
  return G.flow[t] && !way ? 'Lava flows here every few minutes, so nothing can be built. Roads can cross it, but they burn.' : '';
}
/** Is the lava's way within r tiles (a square) of tile (i, j)? */
function caldNear(i, j, r) { for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) if (inMap(a, b) && S.cald.flow[tIdx(a, b)]) return true; return false; }
/** The middle of arm a's mouth. */
function caldMouth(a) {
  const l = cald().arm[a].filter((t) => Math.abs(caldAlong(t) - S.cald.mouth) <= 1);
  let x = 0, y = 0;
  for (const t of l) { x += (t % S.W) + 0.5; y += ((t / S.W) | 0) + 0.5; }
  return { x: x / Math.max(1, l.length), y: y / Math.max(1, l.length) };
}

/** Why building `type` can't stand on tile t for the vents ('' if it can). */
function caldGeoWhy(type, t) {
  if (type === 'thermal') return caldVent(t) ? '' : 'Here a Thermal Plant goes on a steam vent, on the crater\'s rim.';
  return caldVent(t) ? 'There is a steam vent here. Only a Thermal Plant can stand on it.' : '';
}
/**
 * On this map a Thermal Plant also makes Fuel (CALD.fuel), so here, and only here, it has an output for Tankers and
 * pipelines to collect. (newGame, and a game loaded. Not listed with its numbers, so gameVersion stays the same on every map.)
 */
function caldRules() {
  delete BDEFS.thermal.out;
  if (S.cald) Object.defineProperty(BDEFS.thermal, 'out', { value: { fuel: CALD.fuel.holds }, enumerable: false, configurable: true, writable: true });
}
/** Thermal Plant b's steam, once a second (updateGenerator): the words for it. */
function caldSteamFuel(b) {
  const F = CALD.fuel;
  if ((b.stock.fuel || 0) >= F.holds) return 'Fuel store full: waiting for a Tanker';
  b.working = true; b.timer = (b.timer || 0) + modFuelRate();
  if (b.timer >= F.every) { b.timer = 0; const n = boonYield(b.owner, 'fuel', 1); bump(b.stock, 'fuel', n); madeGood(b.owner, 'fuel', n); const s = S.players[b.owner].stats; s.steamFuel = (s.steamFuel || 0) + n; }
  return 'Making Fuel from steam';
}
/** Is tile t a steam vent on the rim? A Thermal Plant stands on one. */
function caldVent(t) { return S.cald.vents.includes(t); }

/* ------------------------------------------------------------------ the mist on the rim */

/** Is tile t in the mist: the rim and the trail up to it? */
function caldMist(t) { return S.cald.kind[t] === CALD_K.rim; }
/** Does a foe of player p's stand, or have a building, within CALD.sight tiles of (x, y)? */
function caldSeen(p, x, y) {
  const r2 = CALD.sight * CALD.sight;
  for (const v of S.bots) if (!v.dead && !v.inside && !v.dropping && !v.under && v.owner >= 0 && foes(v.owner, p) && !(BOTS[v.type].air && v.flight) && dist2(v.x, v.y, x, y) <= r2) return true;
  for (const b of S.buildings) if (!b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && dist2(b.x + 0.5, b.y + 0.5, x, y) <= r2) return true;
  return false;
}
/** Every tick: a robot or building in the mist has khT, the time until which it shows (it fired), and kh, 1 while its enemies can't see it (as under the trees of The Giant Forest). */
function caldMistTick() {
  const each = (e, on, x, y, fired) => {
    if (!on) { if (e.khT !== undefined) { delete e.kh; delete e.khT; } return; }
    const first = e.khT === undefined;
    if (first) e.khT = 0;
    if (fired) e.khT = S.time + CALD.show;
    if (first || fired || S.tick % 5 === e.id % 5) e.kh = e.khT > S.time || caldSeen(e.owner, x, y) ? 0 : 1;
  };
  for (const u of S.bots) { const B = BOTS[u.type]; each(u, !u.dead && !u.inside && !u.dropping && !u.under && u.owner >= 0 && !B.wild && !(B.air && (u.flight || B.airship)) && inMap(Math.floor(u.x), Math.floor(u.y)) && caldMist(tIdx(Math.floor(u.x), Math.floor(u.y))), u.x, u.y, u.fought && isArmy(u)); }
  for (const b of S.buildings) if (!b.dead) each(b, b.owner >= 0 && caldMist(tIdx(b.x, b.y)), b.x + 0.5, b.y + 0.5, S.time - (b.flash ?? -99) < 0.2);
}

/* ------------------------------------------------------------------ the surges */

/** What surge number n leaves outside the mouths of tube `k`: [tile, resource, amount], the same at both ends. */
function caldLeaves(k, n) {
  const G = S.cald, N = G.flow.length, rng = makeRng((S.seed ^ (0x9e37 * (n + 7)) ^ (k * 0x5bd1)) >>> 0), pr = RESOURCE_PRESETS[(S.settings && S.settings.rich) ?? DEFAULT_RICH] || RESOURCE_PRESETS[DEFAULT_RICH];
  const open = cald().arm[k].filter((t) => caldAlong(t) >= G.mouth + 1), taken = new Set(), out = [];
  for (const [what, r] of [['ore', R_ORE], ['crystal', R_CRYSTAL], ['uranium', R_URANIUM], ['titanium', R_TITANIUM]]) {
    if ((r === R_TITANIUM && !advOn()) || (r === R_URANIUM && !nukeOn())) continue;
    const [share, rich] = CALD.leaves[what];
    let left = Math.max(r === R_ORE || r === R_CRYSTAL ? 5 : 1, Math.round(open.length * share));
    while (left > 0) {
      const free = open.filter((t) => !taken.has(t));
      if (!free.length) break;
      const c = free[Math.floor(rng() * free.length)], near = free.map((t) => [dist2(t % S.W, (t / S.W) | 0, c % S.W, (c / S.W) | 0) + rng() * 1.5, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, Math.min(left, 3 + Math.floor(rng() * 4)));
      for (const [, t] of near) { taken.add(t); const a = clamp(Math.round(RES[r].amount * (r === R_ORE || r === R_CRYSTAL ? pr.amount : 1) * rich), 1, 255); out.push([t, r, a], [N - 1 - t, r, a]); }
      left -= near.length;
    }
  }
  return out;
}
/** A word to every colony, at the mouth nearest its Command Base. */
function caldTell(text, kind) {
  const G = S.cald, m = [caldMouth(G.tube), caldMouth(G.tube + 2)];
  for (let p = 0; p < S.players.length; p++) {
    if (isWild(p) || S.players[p].out) continue;
    const L = getE(S.players[p].lander), a = L && dist2(L.x, L.y, m[1].x, m[1].y) < dist2(L.x, L.y, m[0].x, m[0].y) ? m[1] : m[0];
    postMsg(p, text, Math.floor(a.x), Math.floor(a.y), kind);
  }
}
/** The surges (simStep). */
function caldTick() {
  const G = S.cald, O = CALD;
  caldMistTick();
  if (G.ph === 'calm') {
    if (S.time < G.at - O.warn) return;
    G.ph = 'warn'; G.f = 0; G.c = 0;
    for (const a of [G.tube, G.tube + 2]) { const m = caldMouth(a); sfx('caldwarn', m.x, m.y); }
    caldTell(`Lava surge in ${O.warn} seconds: the tube from ${CALD_WAYS[G.tube]}. Get your robots out.`, 'bad');
  }
  if (G.ph === 'warn') {
    if (S.tick % 15 === 6) caldClear();
    if (S.time < G.at) return;
    G.ph = 'flow'; G.n++;
    for (const a of [G.tube, G.tube + 2]) { const m = caldMouth(a); sfx('caldsurge', m.x, m.y); }
    if (S.loot) S.loot = S.loot.filter((l) => !caldDue(tIdx(l.x, l.y)));
  }
  if (S.tick % 15 === 6) caldClear();
  if (G.ph === 'flow') {
    if (S.tick % 30 !== 14) return;
    G.f = Math.min(G.len, G.f + O.speed);
    caldPour();
    if (G.f >= G.len) { G.ph = 'hold'; G.at = S.time + O.hold; }
  } else if (G.ph === 'hold') {
    if (S.time < G.at) return;
    G.ph = 'cool'; G.dep = caldLeaves(G.tube, G.n + 1);
  } else if (G.ph === 'cool') {
    if (S.tick % 30 !== 14) return;
    G.c = Math.min(G.len + 1, G.c + O.cools);
    caldCool();
    if (G.c <= G.len) return;
    G.ph = 'calm'; G.dep = [];
    G.at = S.time + Math.round(O.gap[0] + hash2(G.n, S.seed % 9973, 67) * (O.gap[1] - O.gap[0]));
    caldTell(`The lava has cooled. It left new deposits at both ends of the tube from ${CALD_WAYS[G.tube]}.`, 'info');
    G.tube = 1 - G.tube;
  }
}
/** Ground that has changed: the map's areas again, and the ways over it. */
function caldChanged(set) {
  for (const t of set) markDirty(t % S.W, (t / S.W) | 0);
  terrainChanged();
  for (const u of S.bots) {
    if (u.dead || u.inside || !u.path || BOTS[u.type].air || BOTS[u.type].sea || !u.path.slice(u.pi || 0).some((t) => S.terrain[t] === T_CHASM && S.cald.flow[t])) continue;
    dropPath(u);
  }
}
/** The lava has come as far as G.f: everything in its way burns. */
function caldPour() {
  const G = S.cald, now = new Set();
  for (const a of [G.tube, G.tube + 2]) for (const t of cald().arm[a]) if (caldAlong(t) < G.f && S.terrain[t] !== T_CHASM) now.add(t);
  if (now.size) {
    let road = 0;
    for (const t of now) {
      const i = t % S.W, j = (t / S.W) | 0;
      if (S.road[t]) { setRoad(i, j, false); road = 1; }
      if (S.rail && S.rail[t]) { S.rail[t] = 0; S.railVer = (S.railVer || 0) + 1; }
      if (S.pipe && S.pipe[t]) setPipe(t, 0);
      if (S.plan[t]) cancelPlan(t);
      if (S.railPlan && S.railPlan[t]) dropWayPlans('railPlan', t);
      if (S.pipePlan && S.pipePlan[t]) dropWayPlans('pipePlan', t);
      if (S.clr && S.clr[t]) setClr(t, -1);
      S.res[t] = R_NONE; S.amt[t] = 0; if (S.decor) S.decor[t] = 0;
      S.terrain[t] = T_CHASM;
    }
    if (road) S.roadVer = (S.roadVer || 0) + 1;
  }
  const lost = new Map();
  for (const u of S.bots.slice()) {
    if (u.dead || u.inside || u.dropping || BOTS[u.type].air || BOTS[u.type].sea || aloft(u) || !inMap(Math.floor(u.x), Math.floor(u.y))) continue;
    const t = tIdx(Math.floor(u.x), Math.floor(u.y));
    if (!caldHot(t)) continue;
    addFx('explosion', u.x, u.y, { r: 0.7, life: 0.6 });
    const l = lost.get(u.owner) || [0, t]; l[0]++; lost.set(u.owner, l);
    killBot(u);
  }
  for (const [p, [n, t]] of lost) if (p >= 0 && !isWild(p) && S.players[p]) { S.players[p].stats.caldLost = (S.players[p].stats.caldLost || 0) + n; postMsg(p, `The lava destroyed ${n === 1 ? 'a robot' : `${n} robots`} of yours.`, t % S.W, (t / S.W) | 0, 'lost'); }
  if (now.size) caldChanged(now);
}
/** The lava has cooled as far as G.c: ground again, with what it leaves. */
function caldCool() {
  const G = S.cald, now = new Set();
  for (const a of [G.tube, G.tube + 2]) for (const t of cald().arm[a]) if (caldAlong(t) < G.c && S.terrain[t] === T_CHASM) { S.terrain[t] = T_GROUND; now.add(t); }
  if (!now.size) return;
  for (const [t, r, a] of G.dep) if (now.has(t)) { S.res[t] = r; S.amt[t] = a; S.grow[t] = 1; }
  for (let q = 1; q <= CALD.piles; q++) for (const a of [G.tube, G.tube + 2]) {
    const l = cald().arm[a].filter((t) => caldAlong(t) === Math.round((G.mouth * q) / (CALD.piles + 1))), t = l[l.length >> 1];
    if (t !== undefined && now.has(t)) addLoot(t % S.W, (t / S.W) | 0, advOn() ? { ...CALD.loot, titanium: 2 } : { ...CALD.loot }, true);
  }
  caldChanged(now);
}

/* ------------------------------------------------------------------ getting out of the way */

/** Robots with nothing to do, Workers and Haulers, and a rival's whatever they are at, get out of the lava's way, or stop before it. A person's Warbots under orders keep to them. */
function caldClear() {
  for (const u of S.bots) {
    if (u.dead || u.inside || u.owner < 0 || BOTS[u.type].rail || BOTS[u.type].air || BOTS[u.type].sea || u.dropping || u.under || u.ferryWait || (u.task && u.task.type === 'flee')) continue;
    const at = tIdx(Math.floor(u.x), Math.floor(u.y)), here = caldDue(at), ahead = here || !u.path ? undefined : u.path.slice(u.pi, u.pi + 4).find(caldDue);
    if (!here && ahead === undefined) continue;
    const army = isArmy(u);
    if (army && u.task && !S.players[u.owner].ai) continue;
    const to = here ? caldOut(at) : at;
    if (to < 0) continue;
    const was = army ? u.task : null;
    if (!army) cancelTask(u);
    u.path = null; u.fight = 0;
    u.task = { type: 'flee', cald: 1, from: here ? at : ahead, to, ...(was ? { was } : {}) };
  }
}
/** The nearest tile by foot from tile s out of the lava's way, or -1. */
function caldOut(s) {
  const seen = new Set([s]), q = [s];
  for (let h = 0; h < q.length && h < 900; h++) {
    const a = q[h], i = a % S.W, j = (a / S.W) | 0;
    if (a !== s && !S.bAt[a] && !caldDue(a)) return a;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(i + dx, j + dy)) continue;
      const b = tIdx(i + dx, j + dy);
      if (seen.has(b) || !walkable(b) || S.bAt[b] || !canStep(a, b)) continue;
      seen.add(b); q.push(b);
    }
  }
  return -1;
}
/** Robot u on its way out (doFlee): it waits beside the lava's path till it has cooled, then goes back to what it was at. */
function caldWalk(u, t, dt) {
  u.busy = 0;
  if (!caldDue(t.from)) { u.path = null; u.vel = 0; u.task = t.was && (t.was.type !== 'hold' || !t.was.rally || rallyById(t.was.rally)) ? t.was : null; return; }
  if (!caldDue(tIdx(Math.floor(u.x), Math.floor(u.y)))) { u.path = null; u.vel = 0; u.moved = 0; return; }
  if (caldDue(t.to)) { const to = caldOut(tIdx(Math.floor(u.x), Math.floor(u.y))); if (to >= 0) { t.to = to; u.path = null; } }
  if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) { u.path = null; u.task = t.was || null; }
}

/* ------------------------------------------------------------------ lockstep and saves */

function caldHash(int, num) {
  const G = S.cald;
  int(G.tube); int(G.n); int(['calm', 'warn', 'flow', 'hold', 'cool'].indexOf(G.ph)); num(G.at); num(G.f); num(G.c); int(G.dep.length);
  for (const [t, r, a] of G.dep) { int(t); int(r); int(a); }
  for (const e of S.bots) if (!e.dead && e.khT !== undefined) { int(e.id); int(e.kh); num(e.khT); }
  for (const e of S.buildings) if (!e.dead && e.khT !== undefined) { int(e.id); int(e.kh); num(e.khT); }
}
function caldCheckSave(o, bad) {
  const G = o.cald, N = o.W * o.H, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
  if (!G || !(SHAPE_PRESETS[o.settings.shape || 0] || {}).caldera || G.v !== CALD.ver) bad();
  if (!Array.isArray(G.kind) || G.kind.length !== N || !G.kind.every((k) => int(k, 0, 7)) || !Array.isArray(G.flow) || G.flow.length !== N || !G.flow.every((k) => int(k, 0, 4096))) bad();
  if (!int(G.mouth, 1, 1000) || !int(G.len, G.mouth, 1022) || !['calm', 'warn', 'flow', 'hold', 'cool'].includes(G.ph) || !int(G.tube, 0, 1) || !num(G.at, 0, 1e9) || !num(G.f, 0, 1023) || !num(G.c, 0, 1023) || !int(G.n, 0, 1e6)) bad();
  if (!Array.isArray(G.falls) || G.falls.length > 8 || !G.falls.every((q) => Array.isArray(q) && int(q[0], 0, o.W - 1) && int(q[1], 0, o.H - 1))) bad();
  if (!Array.isArray(G.vents) || G.vents.length > 40 || !G.vents.every((t) => int(t, 0, N - 1))) bad();
  if (!Array.isArray(G.dep) || G.dep.length > N || !G.dep.every((q) => Array.isArray(q) && int(q[0], 0, N - 1) && int(q[1], 1, 9) && int(q[2], 1, 255))) bad();
  for (const e of [...(o.bots || []), ...(o.buildings || [])]) if (e && (e.kh !== undefined || e.khT !== undefined) && (!Number.isFinite(e.khT) || (e.kh !== 0 && e.kh !== 1))) bad();
  for (const u of o.bots || []) for (const T of u ? [u.task, u.resume, u.task && u.task.was] : []) if (T && T.type === 'flee' && T.cald !== undefined && (!int(T.from, 0, N - 1) || !int(T.to, 0, N - 1))) bad();
}

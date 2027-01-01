'use strict';
/*
 * The natural ground of every land biome and map (looks only; behind window.NEWLAND, read when a map is baked: off, all is
 * painted as before). The pictures are art/biomes/<biome>/land-*.webp (renderer/terrain/land_look.py).
 *
 * - The rules know square tiles. What is drawn is an outline laid through them: every edge of a level, of water and of rock is
 *   the tiles softened over LAND.reach and cut at a half, worn uneven by noise of the place itself, and never further than
 *   LAND.core from a tile's sides, so each tile's middle always shows what it is (landField).
 * - The ground is a height field: from it come the shade cliffs and rock throw to the lower right, the dark at their feet, the
 *   light on their upper left, and what lies under shallow water, all in one small picture per block (landRelief), enlarged.
 * - Cliff faces are long strips of broken rock hung from the outline, with rubble along their foot (landFaces). Rock is a crag
 *   standing up from the ground, with a face of its own.
 * - landPaint paints any rectangle of tiles straight into a bake (the whole map, a sharp chunk, a few changed tiles). All it
 *   does depends on the place alone, so pieces painted apart fit together. Nothing here runs each frame but the shores' foam.
 */
const LAND = {
  pic: ['ground', 'drifts', 'rock', 'cliff', 'bits'],
  Q: 16, D: 2,   // samples a tile (the relief's); the outlines use every D-th
  inn: 0.12,     // how far to either side of an edge it's looked what lies there
  reach: 0.8, reachRock: 0.6, core: 0.26, coreHard: 0.03, thin: 0.12, stair: 0.56, // (thin: of what is one tile wide; stair: how wide a corner is rounded in an edge that goes down tile by tile, slantwise, so that it has room to wander: it would run as straight as a ruler)
  wander: 0.40, sway: [0.40, 0.46], // how far a long edge wanders, slowly; and how far all its unevenness may carry it (of levels and shores, of rock): short of LAND.core
  step: 0.42,    // how high a level stands, for the shade (tiles)
  crag: 0.5,     // how high rock stands over its ground (tiles)
  beds: [2, 3, 4, 7, 9], // what lies in a bed of its own (landBeds)
  half: 5,       // how far along an edge it's looked which way it faces (eighths of a tile, each way)
  facet: 0.4, turn: [1, 0, -1, -1], // a stretch of cliff narrower than this looks the way its neighbors do (tiles: landFacing); and which way the rock of each facing is taken along its edge (landSlice)
  slab: 6, slabIn: 0.6, // how large the slabs are that keep a massif's rock from repeating, tiles, and how far in their edge may run (landRock)
  pond: 6,       // water of so many tiles or fewer is a pond, and one a tile wide all along a pool (landPonds)
  /* a ford's stepping stones and the gravel round them under the water, per look (landFordPic) */
  ford: {
    desert: [[168, 120, 84], [98, 116, 104]], jungle: [[142, 143, 124], [102, 114, 86]], polar: [[204, 215, 226], [104, 132, 154]], autumn: [[146, 134, 114], [84, 98, 92]],
    savanna: [[184, 140, 98], [104, 104, 80]], swamp: [[134, 134, 106], [90, 94, 70]], volcanic: [[104, 97, 94], [50, 45, 43]], lunar: [[142, 144, 148], [116, 130, 146]],
    alien: [[128, 111, 155], [118, 62, 118]], springs: [[204, 182, 140], [126, 170, 148]], tropical: [[216, 207, 184], [122, 176, 168]], hollow: [[104, 97, 125], [52, 53, 76]],
  },
  dry: [[92, 57, 36], [146, 88, 47], [190, 141, 76], [212, 189, 139]], // a dried bath of Steamwells, from its middle to its edge (landDry)
  piece: 8, draftPx: 16, // tiles a side of the pieces the whole-map picture is painted in, and a draft's pixels a tile (landWhole)
  budget: 30,    // how long a map's first painting may work on outlines, ms; the rest follows over the next frames (landWhole)
  frame: 4,      // and how long the work that waits may take in one frame, ms (landLater: a changed tile's takes less)
  draft: { Q: 4, D: 1, half: 2, inn: 0.2 }, // how coarsely a draft is worked out
  full: new Set(), hold: 16, now: 0, idle: 0, // megapixels of pictures kept for all the looks together (one look close up: about six); more while more are in view
  quiet: 4000,  // a changed block's outlines are worked out again once nothing has changed in it for so many ms (landDue),
  pile: 9,       // or once so many changed pieces lie over it
  keep: 420,     // blocks of 8 x 8 tiles whose outlines and light are kept (about 80 KB each)
  up: 3, side: 2, down: 1, // tiles looked at round what is painted (a tall face hangs two tiles down)
  face: 96, rim: 12 / 96, rows: { tall: [0, 224], low: [224, 84], foot: [308, 52] }, footLine: 0.36, // the strips: CLIFF_ROWS in land_look.py
  amps: { rag: 0.42, chip: 0.42, rugged: 0.55 }, // (how uneven the edges are on a map of more than one look: one line, whoever's side it's seen from)
  adrift: { rag: 0.3, chip: 0.27, rugged: 0.55 }, // (rock adrift in space, seen against the sky: long worn edges, no frills)
  surf: [0.05, 0.10, 0.17, 0.25, 0.33, 0.42], // the foam's strength, from where a wave is spent to where it breaks (landFoam)
  foam: [[240, 248, 244], [214, 230, 240], 1, 1.35], // the foam's colour by day and by night, and how strong it is then (before the night's own dimming); a look's own: foam
  meet: [null, [0.10, 0.16, 0.22], [0.40, 0.20, 0.30]], // where two regions meet (landMeet), for rock and for ground: how far the noise carries it, broad and fine, and how soft its edge is
  moon: [0.12, 0.13, 0.17, 0.26, 0, 0.06], // how strongly the moonlight picks out a shore, rock, a level's edge and a ramp's bare earth, how much more of it lies on each higher level, and how much on a dry tidal flat (landMoon; a dark biome's look has a `moon` of its own)
  grains: 64,    // and how fine that edge is in a sharp picture, points a tile (landGrains)
  lip: [0.16, 0.9, 0.10, 0.38], // the bare rock along a rim that shows no face: how wide (tiles), how dark the ground just below it, how much light lies on it, and on its edge toward the light
  slope: 0.50,   // how much light or shade a ramp's slope has for the way it faces
  feel: [[0, 0], [0.35, 0], [-0.35, 0], [0.6, 0], [0, 0.24], [0, -0.24]], // where a ledge looks for a ramp: out from its edge and along it
  way: 0.5, worn: [0.87, 0.93], // a ramp: how far its trodden way runs out past its tile, and how strong its earth and its wheel tracks are over the ground (in a look's way: [earth, tracks, 1 where its earth is paler than the ground, -1 where it is darker])
  look: {
    desert: { flat: [[152, 106, 72], [200, 150, 106], [86, 55, 36]], drift: 0.85, dark: '62,30,14', step: [0, 0.27, 0.12, 0.085, 0.05, 0.04, 0.035], lift: 0.18, pale: 'rgba(255,236,208,0.09)', deep: [0.34, 0.32], shade: [38, 16, 8], shadeA: 0.52, sun: [255, 226, 184], sunA: 0.34,
      wet: [74, 44, 26], wetA: 0.62, shoal: [150, 128, 96], shoalA: 0.62, abyss: [6, 34, 46], abyssA: 0.24, rag: 0.42, chip: 0.42, rugged: 0.55, bits: 1, rim: '255,226,186', way: [[248, 207, 163], [165, 127, 81], 1], vary: [[232, 192, 142, 0.13], [122, 50, 28, 0.13]],
      bed: { 2: [[236, 218, 188], 0.58, '#e2d2b6', 0.55], 3: [[36, 24, 20], 0.40, '#2a2220', 0.62, 0.10], 4: [[70, 42, 48], 0.46, '#57434f', 0.42] } },
    jungle: { flat: [[114, 94, 64], [158, 136, 98], [56, 45, 30]], drift: 0.7, dark: '16,30,10', step: [0, 0.25, 0.12, 0.085, 0.05, 0.04, 0.035], lift: 0.19, pale: 'rgba(238,255,206,0.07)', deep: [0.34, 0.32], shade: [10, 18, 10], shadeA: 0.50, sun: [240, 250, 190], sunA: 0.26,
      wet: [44, 40, 22], wetA: 0.60, shoal: [104, 122, 88], shoalA: 0.52, abyss: [6, 26, 34], abyssA: 0.24, rag: 0.45, chip: 0.36, rugged: 0.5, bits: 1, rim: '226,236,186', way: [[188, 158, 116], [138, 108, 65], 1], vary: [[164, 142, 66, 0.30], [10, 46, 28, 0.26]],
      bed: { 2: [[124, 112, 82], 0.62, '#a2a398', 0.5], 3: [[46, 30, 18], 0.80, '#3a2c22', 0.40], 4: [[62, 50, 50], 0.68, '#5a505a', 0.38], 7: [[26, 30, 12], 0.74, '#47502a', 0.50, 0.10] } },
  },
};
const _landArt = {}, _landMore = [];
/** One more kind of picture (js/land-ready.js, at the top): art/biomes/<biome>/land-<file>.webp, in ART as <kind>-nl-<biome>, for the biomes `of`, or all. */
function landMore(kind, file, of = null) { _landMore.push({ kind, file, of }); }
/** Send for biome b's natural-ground pictures (they come in like the rest of the ground's art: the map is baked again once they're there). */
function landArt(b) {
  if (!_landArt[b]) { _landArt[b] = 1; for (const k of LAND.pic) landFetch(`${k}-nl-${b}`, `biomes/${b}/land-${{ rock: 'crag', drifts: 'drift' }[k] || k}.webp`); for (const m of _landMore) if (!m.of || m.of.includes(b)) landFetch(`${m.kind}-nl-${b}`, `biomes/${b}/land-${m.file}.webp`); landCaneArt(); }
  return LAND.pic.every((k) => landGot(`${k}-nl-${b}`)); // (in, or lost: js/land-ready.js)
}
/** The picture `kind` (LAND.pic) of the look in hand; till it has come in, the small one that stands in for it (landStandIn, js/land-ready.js). */
function landImg(kind) {
  const a = ART[`${kind}-nl-${R.land.b}`]; if (a) return a.img;
  return landBlank();
}
/** At every bake (bakeMap): sets R.land where this map wears the natural ground, or null. */
function landStart() {
  const old = R.land; R.land = null;
  if (typeof window === 'undefined' || !window.NEWLAND || !S) return;
  if (S.ocean || S.geode || S.salt || S.stilt || R.grave) return; // (The Gray Sound, The Geode and The Salt Mirror have a natural floor of their own; The Graveyard is all plating and wreckage)
  // The looks on this map, each with its region (biomeRegion): most have one; one with a second biome two; Ithaca I ten, the nearest the landing site first.
  const regs = R.world ? R.world.order.map((k) => R.world.reg[k]) : R.secondRegion ? [R.primaryRegion, R.secondRegion] : [R.primaryRegion];
  if (regs.some((g) => !LAND.look[g.biome])) return;
  const looks = regs.map((reg) => ({ b: reg.biome, L: LAND.look[reg.biome], reg, in: !landFar(reg.biome) && landArt(reg.biome) })); // (each is sent for, in that order; on Ithaca I the far ones later: js/land-ready.js)
  if (!LANDR.small && !looks.some((l) => l.in)) return; // (nothing at all to paint with)
  for (const l of looks) landStandIn(l.b);
  const N = S.W * S.H, names = looks.map((l) => l.b).join();
  const G = R.land = { of: S, b: looks[0].b, L: looks[0].L, reg: looks[0].reg, looks, at: null, ot: null, mx: null, skin: null, cls: null, all: looks.map((l, n) => n), names, W: S.W, H: S.H, sig: new Uint8Array(N), void: !!R.void, deck: !!R.orbital, blocks: new Map(), edge: new Map(), edges: 0, over: new Map(), redo: new Set(), due: new Map(), shores: new Map(), stale: new Set(), later: new Set(), bare: new Set(), dim: new Set(), fine: false, show: 0, draft: null, warm: null, jobs: [], cells: new Map(), rest: [], making: null, making2: null, wl: null, plants: new Float32Array(N * 3).fill(-1), top: 6 - (R.levelOffset || 0), any: 0, turn: new Set(), sea: null, tops: null };
  if (LAND.pics) for (const [b, M] of LAND.pics) if (M.half || !looks.some((l) => l.b === b)) landPicsDrop(b); // (the last map's; and what was made while this look's own pictures were on their way)
  if (looks.length > 1) landRegions(G);
  G.pond = landPonds();
  for (let t = 0; t < N; t++) { if (S.elev[t] > G.top) G.top = S.elev[t]; G.any |= 1 << landOpen(t); } // (any: which kinds of open ground there are)
  G.wl = landWaterLevels();
  let same = old && old.of === S && old.names === names && old.top === G.top && old.sig.length === N;
  for (let t = 0; t < N; t++) { const v = G.sig[t] = landSig(t); if (same && old.sig[t] !== v) same = false; }
  if (G.at) { G.cls = new Uint8Array(N); for (let t = 0; t < N; t++) G.cls[t] = landClass(t); }
  if (same) { G.blocks = old.blocks; for (const id of old.redo) { G.blocks.delete(id); old.shores.delete(id); } G.edge = old.edge; G.edges = old.edges; G.shores = old.shores; G.stale = old.stale; G.skin = old.skin; } // (the same land baked again, for its pictures' sake: its outlines stand)
  else if (G.at) landSkins(G);
}
/** Paint with look n of the map's (G.b, G.L, G.reg: the look now in hand). */
function landUse(n) { const G = R.land, l = G.looks[n]; G.b = l.b; G.L = l.L; G.reg = l.reg; }
/** The look tile t's own ground shows, now in hand. */
function landUseAt(t) { if (R.land.skin) landUse(R.land.skin[t]); }

/* ------------------------------------------------------------------ more than one look on a map */

/**
 * Which looks each tile wears, by their place in G.looks: at (its region's own, as the rules and the lights have it: renderBiomeAt),
 * ot, the other's across the nearest border, and mx, how much of that there is in it (0 .. 0.5): biomeMixAt's on a map with a second
 * biome, R.world's on Ithaca I. (Hollowgate: the caves wear the Hollow's look, and nothing is mixed.)
 */
function landRegions(G) {
  const N = G.W * G.H, at = G.at = new Uint8Array(N), ot = G.ot = new Uint8Array(N), mx = G.mx = new Float32Array(N), L = R.world;
  if (L) { const of = new Uint8Array(32); L.order.forEach((k, n) => { of[k] = n; }); for (let t = 0; t < N; t++) { at[t] = of[L.loc[t]]; if (L.mix[t]) { ot[t] = of[L.oth[t]]; mx[t] = Math.min(0.5, L.mix[t]); } } } else for (let t = 0; t < N; t++) { const m = R.biomeMix[t]; at[t] = m >= 0.5 ? 1 : 0; ot[t] = 1 - at[t]; mx[t] = Math.min(m, 1 - m); }
}
/** Each tile's skin: the look most of its ground shows (landMeet), for what lies on it (stones, a ramp, a deposit's bed). */
function landSkins(G) { G.skin = G.at.slice(); if (!S.caves) for (let t = 0; t < G.skin.length; t++) if (G.mx[t]) landSkin(G, t); }
function landSkin(G, t) { const P = landMeet(t % G.W + 0.5, ((t / G.W) | 0) + 0.5, G.cls[t]); let b = G.at[t]; for (const n of G.all) if (P[n] > P[b]) b = n; G.skin[t] = b; }
/** What tile t is, as far as looks go: 1 rock, 2 ground, 3 and more the kinds that lie open. Each keeps to the looks of its own kind: a crag of one look stands clean on another's ground, a sea's water ends at the shore. */
function landClass(t) { const o = landOpen(t); return o ? 3 + o : landKind(t) === 1 ? 1 : 2; }
const _landP = new Float32Array(32);
/**
 * How much of each look (of those in C) shows at point (X, Y), which is of class c (landClass): in one array for all (by their place in
 * G.looks), made again by the next call; they come to 1. Where two regions meet the ground changes over in patches and tongues, worn at
 * their edges, further in the wider the border is; rock likewise, from crag to crag; water fades from one to the other.
 */
function landMeet(X, Y, c, C = R.land.all) {
  const G = R.land, P = _landP, W = G.W, u = X - 0.5, v = Y - 0.5, a = Math.floor(u), b = Math.floor(v), fx = u - a, fy = v - b, cave = S.caves; let all = 0, n0 = -1, more = 0;
  for (const n of C) P[n] = 0;
  for (let z = 0; z < 4; z++) {
    const t = clamp(b + (z >> 1), 0, G.H - 1) * W + clamp(a + (z & 1), 0, W - 1), k = G.cls[t], n = G.at[t], m = G.mx[t], f = (z & 1 ? fx : 1 - fx) * (z & 2 ? fy : 1 - fy) * ((cave ? (k === 1) === (c === 1) : k === c) ? 1 : 0.0001);
    P[n] += f * (1 - m); if (m) { P[G.ot[t]] += f * m; more = 1; } all += f; if (n0 < 0) n0 = n; else if (n0 !== n) more = 1;
  }
  if (!more || !all) { for (const n of C) P[n] = 0; P[n0] = 1; return P; }
  const NS = landNoise(), nn = NS.n, q = (s, x, y) => NS.A[(((Math.floor((Y * 0.8 - X * 0.6) * s) + y) % nn + nn) % nn) * nn + ((Math.floor((X * 0.8 + Y * 0.6) * s) + x) % nn + nn) % nn]; // (askew, so that no edge runs along the tiles)
  if (cave) { const s = P[1] / all, k = s <= 0.01 ? 0 : s >= 0.99 ? 1 : smoothstep01(clamp((s + 0.88 * NS.A[(((Y * LAND.Q | 0) % nn + nn) % nn) * nn + ((X * LAND.Q | 0) % nn + nn) % nn] * s * (1 - s) - 0.5) / 0.3 + 0.5, 0, 1)); P[0] = 1 - k; P[1] = k; return P; } // (Hollowgate: its caves begin at a line)
  let sum = 0;
  if (c < 3) {
    const [big, fine, soft] = LAND.meet[c]; let top = -9, nx = -9;
    for (const n of C) { const w = P[n] / all; if (w <= 0) { P[n] = -9; continue; } const s = P[n] = w + Math.min(1, w * 5) * (big * q(2.6, 97 * n, 53 * n) + fine * q(9, 31 * n, 71 * n)); if (s > top) { nx = top; top = s; } else if (s > nx) nx = s; }
    for (const n of C) { const s = P[n]; sum += P[n] = s <= -9 ? 0 : smoothstep01(clamp((s - (s === top ? nx : top)) / soft * 0.5 + 0.5, 0, 1)); }
  } else for (const n of C) { if (c === 3 + O_WATER && G.looks[n].b === 'volcanic') P[n] = 0; sum += P[n]; } // (the Cinderlands have no water of their own: theirs is lava)
  if (sum > 0) for (const n of C) P[n] /= sum; else P[n0] = 1;
  return P;
}

/** How high the water round each tile stands, evened out over 5 x 5 tiles: the shade of a shore falls on it without a step where the map's own levels change under it. */
function landWaterLevels(o = new Float32Array(S.W * S.H), i0 = 0, j0 = 0, i1 = S.W - 1, j1 = S.H - 1) {
  const W = S.W, H = S.H;
  for (let j = Math.max(0, j0); j <= Math.min(H - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) { let n = 0, v = 0; for (let b = Math.max(0, j - 2); b <= Math.min(H - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(W - 1, i + 2); a++) { const k = landOpen(b * W + a); if (k && k !== O_CHASM) { const u = b * W + a; v += R.land.pond[u] ? landPondLevel(u) : S.elev[u]; n++; } } o[j * W + i] = n ? v / n : 0; }
  return o;
}

/* ------------------------------------------------------------------ what the tiles are */

const O_WATER = 1, O_LAVA = 2, O_CHASM = 3, O_FLAT = 4;
/**
 * What lies open round the land at tile t: 0 it's land, 1 water, 2 lava, 3 a chasm, 4 what comes and goes (a tidal flat, The Hard
 * Crossing's river: its outline is the same wet or dry, frozen or not, so the tide and the seasons change its paint alone).
 */
function landOpen(t) {
  if (S.forest) return 0; // (The Giant Forest: its ravine is a picture of its own, laid over the ground, as its trunks are: js/forest-ui.js)
  const k = S.terrain[t]; if (S.tidal && S.tidal[t]) return O_FLAT;
  if (R.void && landDeck(t)) return R.orbital ? 0 : O_CHASM;
  return k === T_WATER ? ((S.lava && S.lava[t]) || (R.land && R.land.at ? R.land.looks[R.land.at[t]].b : R.primaryRegion.biome) === 'volcanic' ? O_LAVA : O_WATER) : k === T_CHASM ? (S.cald ? 0 : O_CHASM) : 0;
}
/**
 * Is tile t a station's deck, or the space round one (the space maps: Orbital platforms, all of it; The Void Fleet's home stations)? Plating stands
 * square and is painted as it always was (landDecks). To the outlines Orbital's is level ground, its crags standing on it; a Void Fleet station, which touches no rock, isn't there.
 */
function landDeck(t) { return !!(R.orbital || (R.vf && vfStationAt(t % S.W, (t / S.W) | 0))); }
/** What a tile is to the outline: 0 water, 1 rock, 2 + its level on open ground, 20 + what it is where it's lava, a chasm or a flat; 32 more where the ground was built level (a building, a ramp) or the rock is bored through (a tunnel of road or rail: its mouth stands at the side of its tile, so the rock must too). */
function landKind(t) { const o = landOpen(t); return o ? (o === O_WATER ? 0 : 20 + o) : R.orbital ? (S.terrain[t] === T_ROCK ? 1 : 2) : S.terrain[t] === T_ROCK && !pillarAt(t) && !S.forest ? 1 : 2 + S.elev[t]; } // (pillarAt: what stands on the ground as a thing of its own, the Hollow's pillars, a landmark, a dam's wall; and the Giant Forest's trunks)
function landHard(t) { return S.ramp[t] || S.bAt[t] || (S.terrain[t] === T_ROCK && (S.road[t] || (S.rail && S.rail[t]))); }
function landSig(t) { const o = landOpen(t); return landKind(t) | (landHard(t) ? 32 : 0) | (o && o !== O_CHASM ? S.elev[t] << 6 & 192 : 0); }
/** Is tile t open ground (land, not rock, whatever the tide)? */
function landFirm(t) { return S.terrain[t] === T_GROUND && !(S.tidal && S.tidal[t]); }
/** A rock tile's level is the ground's round it (so it makes no cliff of its own), and never above its own. */
function landLevel(t) {
  if (S.terrain[t] !== T_ROCK) return S.elev[t];
  const i = t % S.W; let m = -1;
  for (const u of [i ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W]) if (u >= 0 && u < S.terrain.length && landFirm(u)) m = Math.max(m, S.elev[u]);
  return m < 0 ? S.elev[t] : Math.min(m, S.elev[t]);
}

/* ------------------------------------------------------------------ noise, joined up every 32 tiles, made once */

function landNoise() {
  if (LAND.noise) return LAND.noise;
  if (LAND.Q < 16) { const o = LAND.held.noise, k = 16 / LAND.Q, n = o.n / k, thin = (T) => { const a = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = T[y * k * o.n + x * k]; return a; }; return (LAND.noise = { n, A: thin(o.A), B: thin(o.B), S: thin(o.S), V: thin(o.V) }); } // (a draft's: every fourth point)
  const Q = LAND.Q, P = 32, n = P * Q, A = new Float32Array(n * n), B = new Float32Array(n * n);
  const vn = (f, seed) => { // (value noise on f points a tile, joined up)
    const m = P * f, g = new Float32Array(m * m), ix = new Int32Array(n), fx = new Float32Array(n), o = new Float32Array(n * n);
    for (let k = 0; k < m * m; k++) g[k] = hash2(k % m, (k / m) | 0, seed) - 0.5;
    for (let k = 0; k < n; k++) { const v = (k / Q) * f; ix[k] = Math.floor(v); fx[k] = smoothstep01(v - ix[k]); }
    for (let y = 0; y < n; y++) { const a = ix[y] * m, b = ((ix[y] + 1) % m) * m, v = fx[y]; for (let x = 0; x < n; x++) { const c = ix[x], d = (c + 1) % m, u = fx[x], p = g[a + c] + (g[a + d] - g[a + c]) * u, q = g[b + c] + (g[b + d] - g[b + c]) * u; o[y * n + x] = p + (q - p) * v; } }
    return o;
  };
  // A: a worn, wandering edge (shores, soil). B: stone breaks in blocks, so it steps from block to block.
  const a = vn(1, 7101), b = vn(3, 7102), c = vn(6, 7103), g = 2, m = P * g;
  for (let k = 0; k < n * n; k++) A[k] = 1.1 * a[k] + 0.8 * b[k] + 0.4 * c[k];
  const pt = new Float32Array(m * m * 2), v = new Float32Array(m * m);
  for (let k = 0; k < m * m; k++) { pt[k * 2] = 0.1 + 0.8 * hash2(k, 1, 7111); pt[k * 2 + 1] = 0.1 + 0.8 * hash2(k, 2, 7111); v[k] = hash2(k, 3, 7111) - 0.5; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / Q) * g, w = (y / Q) * g, ci = Math.floor(u), cj = Math.floor(w); let d0 = 9, val = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = ((cj + q + m) % m) * m + (ci + p + m) % m, dx = ci + p + pt[k * 2] - u, dy = cj + q + pt[k * 2 + 1] - w, d = dx * dx + dy * dy; if (d < d0) { d0 = d; val = v[k]; } }
    B[y * n + x] = 1.2 * val;
  }
  // (the blocks' corners worn: two soft passes, joined up)
  const C = new Float32Array(n * n), rr = 2; for (let q = 0; q < 2; q++) { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let z = -rr; z <= rr; z++) v += B[y * n + (x + z + n) % n]; C[y * n + x] = v / (2 * rr + 1); } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let z = -rr; z <= rr; z++) v += C[((y + z + n) % n) * n + x]; B[y * n + x] = v / (2 * rr + 1); } }
  for (let k = 0; k < n * n; k++) B[k] = 1.1 * B[k] + 0.6 * a[k] + 0.12 * c[k];
  // S: how a long edge wanders, over two tiles, four and eight, about -1 .. 1. V: how uneven it is there, about 0.1 .. 1.5 (some stretches are worn smooth, some broken: no regular wave).
  const S1 = vn(0.25, 7121), S2 = vn(0.5, 7122), S3 = vn(1, 7124), V1 = vn(0.5, 7123), S = new Float32Array(n * n), V = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) { S[k] = 1.3 * S1[k] + 1.8 * S2[k] + 1.2 * S3[k]; V[k] = clamp(0.8 + 2 * V1[k], 0.12, 1.5); }
  return (LAND.noise = { n, A, B, S, V });
}
/** How much of the ground round a point `r` tiles wide lies up to u r from it (a soft triangle, not a box). */
function landCdf(u) { return u <= -1 ? 0 : u >= 1 ? 1 : u < 0 ? (1 + u) * (1 + u) / 2 : 1 - (1 - u) * (1 - u) / 2; }
/** The weights of the tile before, a tile and the one after, at each of its Q steps; and (from Q * 3 on) how fast each changes there, a tile. */
function landWeights(r) {
  const Q = LAND.Q, w = new Float32Array(Q * 6), tri = (u) => Math.max(0, 1 - Math.abs(u)) / r;
  for (let k = 0; k < Q; k++) for (let a = -1; a <= 1; a++) { w[k * 3 + a + 1] = landCdf((a + 1 - k / Q) / r) - landCdf((a - k / Q) / r); w[(Q + k) * 3 + a + 1] = tri((a - k / Q) / r) - tri((a + 1 - k / Q) / r); }
  // (w.bend: for each point of a tile, how freely the edge moves outward round the corner nearest to it)
  w.bend = new Float32Array(Q * Q); for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) { const u = Math.min(x, Q - x) / Q, v = Math.min(y, Q - y) / Q; w.bend[y * Q + x] = 1 - 0.85 * smoothstep01(clamp(1 - 2 * Math.sqrt(u * u + v * v), 0, 1)); }
  return w;
}

/* ------------------------------------------------------------------ ponds */

/**
 * Water of LAND.pond tiles or fewer, with nothing but land round it. Its water stands level with the ground most of its sides lie against: higher ground
 * stands back from it, and lower ground ends short of it, so no cliff runs across one. (A tile that only touches it at a corner has no say: one lower
 * there sank the whole pond a level.) One that is wider than a tile somewhere has a lake's outline, shore and foam; one that is a tile wide all along
 * came out of that as a pill of glass, pale all over, so it is a pool with an outline of its own (landPondCut), and a bank and a depth on its own small
 * scale (landRelief, js/land-water.js). Here for each tile 1 + the level its pond's water stands on, and LAND_BROAD more where it is no pool; or 0:
 * for the whole map, or in place for the tiles i0..i1 x j0..j1 alone.
 */
const LAND_BROAD = 32;
function landPonds(o = new Uint8Array(S.W * S.H), i0 = 0, j0 = 0, i1 = S.W - 1, j1 = S.H - 1) {
  const W = S.W;
  for (let j = Math.max(0, j0); j <= Math.min(S.H - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) {
    const t = j * W + i, L = S.terrain[t] === T_WATER ? landPondTiles(t) : null; o[t] = 0; if (!L) continue;
    const by = [], on = (u) => L.includes(u); let e = -1; for (const u of L) for (const v of [u - 1, u + 1, u - W, u + W]) if (S.terrain[v] === T_GROUND) by[S.elev[v]] = (by[S.elev[v]] || 0) + 1;
    by.forEach((n, l) => { if (e < 0 || n > by[e]) e = l; }); // (as many of each: the lower)
    o[t] = 1 + (e < 0 ? S.elev[t] : e) + (L.some((u) => (on(u - 1) || on(u + 1)) && (on(u - W) || on(u + W))) ? LAND_BROAD : 0);
  }
  return o;
}
/** The level pond tile t's water stands on, and whether it lies in a pool, a pond with an outline of its own (landPonds). */
function landPondLevel(t) { return (R.land.pond[t] & LAND_BROAD - 1) - 1; }
function landPool(t) { const v = R.land.pond[t]; return v > 0 && v < LAND_BROAD; }
/** The tiles of the water tile t belongs to, corners counted; null where it is more than a pond, runs off the map or meets something else that lies open. */
function landPondTiles(t) {
  const L = [t], W = S.W; if (landOpen(t) !== O_WATER) return null;
  for (let k = 0; k < L.length; k++) {
    const i = L[k] % W, j = (L[k] / W) | 0; if (!i || !j || i === W - 1 || j === S.H - 1) return null;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = L[k] + b * W + a, v = landOpen(u); if (!v || L.includes(u)) continue; if (v !== O_WATER || L.length >= LAND.pond) return null; L.push(u); }
  }
  return L.sort((a, b) => a - b);
}
/**
 * The pool tile t lies in: { on: its tiles, e: the level its water stands on, discs: a basin for each of its tiles, [x, y, half as wide, half as high], ways: what joins them, across a corner too (nobody
 * gets through there), [x, y, x, y, half as wide], hard: tiles it keeps out of, x0 .. y1 }. Each side of a basin reaches out as far as chance has it, less toward a building, higher ground or
 * a drop, so no two are alike and none is round or square. (Under a cliff to its north, whose face hangs over it, it lies further south.)
 */
function landPond(t) {
  const L = landPondTiles(t) || [t], W = S.W, on = new Set(L), P = { on, e: landPondLevel(t), discs: [], ways: [], hard: [], x0: 1e9, y0: 1e9, x1: 0, y1: 0 }, h = (u, k) => hash2(u % W, (u / W) | 0, 7300 + k), mid = new Map();
  for (const u of L) {
    const i = u % W, j = (u / W) | 0, land = (v) => !on.has(v) && S.terrain[v] === T_GROUND, up = (v) => land(v) && S.elev[v] > P.e, far = (v, k) => (on.has(v) ? 0.5 : landHard(v) ? 0.41 : up(v) ? 0.45 : land(v) && S.elev[v] < P.e ? 0.34 : 0.40 + 0.27 * h(u, k)), l = far(u - 1, 1), r = far(u + 1, 2), n = up(u - W) ? 0.34 : far(u - W, 3), s = up(u - W) && !landHard(u + W) ? 0.62 : far(u + W, 4), x = i + 0.5 + (r - l) / 2, y = j + 0.5 + (s - n) / 2;
    P.discs.push([x, y, (l + r) / 2, (n + s) / 2]); mid.set(u, [x, y]);
    { const free = [[-1, -1], [1, -1], [1, 1], [-1, 1]].filter(([a, b]) => [u + a, u + b * W, u + a + b * W].every((v) => !on.has(v) && !landHard(v) && !up(v) && !(land(v) && S.elev[v] < P.e))); if (free.length) { const [a, b] = free[h(u, 6) * free.length | 0]; P.discs.push([i + 0.5 + a * (0.30 + 0.14 * h(u, 7)), j + 0.5 + b * (0.24 + 0.16 * h(u, 8)), 0.27, 0.22]); } } // (a bay to one side: a basin alone would be round)
    P.x0 = Math.min(P.x0, i); P.y0 = Math.min(P.y0, j); P.x1 = Math.max(P.x1, i + 1); P.y1 = Math.max(P.y1, j + 1);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = u + b * W + a; if (!on.has(v) && landHard(v) && !P.hard.some((q) => q[0] === i + a && q[1] === j + b)) P.hard.push([i + a, j + b]); }
  }
  for (const u of L) for (const v of [u + 1, u + W, u + W + 1, u + W - 1]) if (on.has(v)) P.ways.push([...mid.get(u), ...mid.get(v), (v === u + 1 || v === u + W ? 0.36 : 0.30) + 0.10 * h(u, 5)]);
  return P;
}
/**
 * A pond of 2 x 2 or 2 x 3 tiles would come out as a rounded box: where its water swells out over the bank ([x, y, 1]) and where a point of land runs into it ([x, y, -1]), at
 * corners and in its long sides, as chance has it, and only by ground as high as its water that nothing is built on. A pond of another shape gets one of each in every
 * straight side of three tiles or more, and swells out at one corner, or it would be a hat or a stair, its two halves alike. Null where there is nothing to break up.
 */
function landPondBays(t) {
  const L = landPondTiles(t), W = S.W; if (!L || L.length < 4) return null; const i0 = Math.min(...L.map((u) => u % W)), i1 = Math.max(...L.map((u) => u % W)) + 1, j0 = (L[0] / W) | 0, j1 = ((L[L.length - 1] / W) | 0) + 1; const box = (i1 - i0) * (j1 - j0) === L.length;
  const e = landPondLevel(t), free = (i, j) => { const u = j * W + i; return S.terrain[u] === T_GROUND && S.elev[u] === e && !landHard(u); }, at = []; // (at: [where, which way out, where the bank ran])
  const h = (p, k) => hash2(p[0] * 7 | 0, p[1] * 7 | 0, k), bay = (p, out) => { const o = out ? -0.42 : 0.30; return [p[0] + p[2] * o, p[1] + p[3] * o, out ? 1 : -1, (out ? 0.64 : 0.50) + 0.14 * h(p, 7313), (out ? 0.60 : 0.46) + 0.14 * h(p, 7314)]; };
  if (!box) {
    const on = new Set(L), bays = [], C = [];
    for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (const u of L) { // (a straight side: tiles in a row, u its first, with free ground along all of it)
      const step = a ? W : 1, side = (v) => on.has(v) && !on.has(v + b * W + a); if (!side(u) || side(u - step)) continue;
      let n = 1; while (side(u + n * step)) n++; const x = u % W, y = (u / W) | 0; let ok = n > 2; for (let k = 0; k < n && ok; k++) ok = free(x + a + (a ? 0 : k), y + b + (a ? k : 0)); if (!ok) continue;
      const turn = hash2(u % W, y, 7315) < 0.5; for (const k of [0, 1]) { const d = n * (k ? 0.76 : 0.24) + 0.3 * (hash2(x + k, y + 3 * a + b, 7316) - 0.5); bays.push(bay([a ? x + 0.5 + a / 2 : x + d, a ? y + d : y + 0.5 + b / 2, a, b], !k === turn)); }
    }
    if (!bays.length) return null;
    for (const u of L) for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = u % W, y = (u / W) | 0; if (free(x + a, y) && free(x, y + b) && free(x + a, y + b)) C.push([x + 0.5 + a / 2, y + 0.5 + b / 2, a, b]); }
    C.sort((p, q) => h(p, 7312) - h(q, 7312) || p[0] - q[0] || p[1] - q[1]); if (C.length) bays.push(bay(C[0], true));
    return { on, e, x0: i0, y0: j0, x1: i1, y1: j1, bays };
  }
  for (const [i, a] of [[i0, -1], [i1 - 1, 1]]) for (const [j, b] of [[j0, -1], [j1 - 1, 1]]) if (free(i + a, j) && free(i, j + b) && free(i + a, j + b)) at.push([i + 0.5 + a / 2, j + 0.5 + b / 2, a, b]);
  if (j1 - j0 === 3) for (const [i, a] of [[i0, -1], [i1 - 1, 1]]) if ([0, 1, 2].every((k) => free(i + a, j0 + k))) at.push([i + 0.5 + a / 2, j0 + 1.5 + 0.7 * (hash2(i, j0, 7311) - 0.5), a, 0]);
  if (i1 - i0 === 3) for (const [j, b] of [[j0, -1], [j1 - 1, 1]]) if ([0, 1, 2].every((k) => free(i0 + k, j + b))) at.push([i0 + 1.5 + 0.7 * (hash2(i0, j, 7311) - 0.5), j + 0.5 + b / 2, 0, b]);
  at.sort((p, q) => h(p, 7312) - h(q, 7312) || p[0] - q[0] || p[1] - q[1]);
  return { on: new Set(L), e, x0: i0, y0: j0, x1: i1, y1: j1, bays: at.slice(0, at.length > 3 ? 4 : 2).map((p, k) => bay(p, !(k % 2))) };
}
/** Those bays and points, in the land's field and in those of the levels the pond lies in. */
function landPondBay(A, P) {
  const Q = LAND.Q, { n, m, F, i0, j0 } = A, NS = landNoise(), nn = NS.n;
  for (const [cx, cy, way, rx, ry] of P.bays) for (let y = Math.max(0, Math.floor((cy - 1.3 - j0) * Q)); y <= Math.min(m - 1, (cy + 1.3 - j0) * Q); y++) for (let x = Math.max(0, Math.floor((cx - 1.3 - i0) * Q)); x <= Math.min(n - 1, (cx + 1.3 - i0) * Q); x++) {
    const X = i0 + x / Q, Y = j0 + y / Q, q = y * n + x, d = 1.25 * ((Math.hypot((X - cx) / rx, (Y - cy) / ry) - 1) * Math.min(rx, ry) + 0.12 * NS.A[(((Y * 16 | 0) % nn + nn) % nn) * nn + ((X * 16 | 0) % nn + nn) % nn]); if (d > 0.6) continue;
    for (const mk of A.masks) { if (!mk.any || mk.rock || mk.open || (mk.id && (mk.e > P.e || way > 0))) continue; const f = F.f[mk.id], a = way > 0 ? f[q] : 1 - f[q], b = 0.5 + d, z = Math.max(0, 0.3 - Math.abs(a - b)) / 0.3, v = clamp(Math.min(a, b) - z * z * 0.075, 0, 1); f[q] = way > 0 ? v : 1 - v; }
  }
}
/** Tile (i, j) changed: G.pond put right round it, and the box [i0, j0, i1, j1] of the tiles whose pond looks different now (i1 < i0: none). */
function landPondMoved(i, j) {
  const o = R.land.pond, W = S.W, n = LAND.pond, i0 = Math.max(0, i - n), j0 = Math.max(0, j - n), i1 = Math.min(W - 1, i + n), j1 = Math.min(S.H - 1, j + n), B = [1e9, 1e9, -1, -1], was = [];
  const add = (u) => { const a = u % W, b = (u / W) | 0; B[0] = Math.min(B[0], a); B[1] = Math.min(B[1], b); B[2] = Math.max(B[2], a); B[3] = Math.max(B[3], b); };
  for (let b = j0; b <= j1; b++) for (let a = i0; a <= i1; a++) was.push(o[b * W + a]);
  landPonds(o, i0, j0, i1, j1);
  for (let b = j0, k = 0; b <= j1; b++) for (let a = i0; a <= i1; a++, k++) { const u = b * W + a; if (o[u] !== was[k]) add(u); else if (o[u] && Math.abs(a - i) < 2 && Math.abs(b - j) < 2) for (const v of landPondTiles(u)) add(v); }
  return B;
}
/**
 * The ponds in and round what landField looks at, cut out of the land in field 0; higher ground beside one stands back from it, and a drop beside one ends short of it (the levels' fields). In A.pd how far each point lies from the nearest pond's edge
 * (tiles, less than 0 in its water, 9 far off): the light, the bank and the depth are laid by it.
 */
function landPondCut(A) {
  const Q = LAND.Q, { n, m, F, i0, j0 } = A, f = F.f[0], NS = landNoise(), nn = NS.n, NA = NS.A, at = (x, y) => NA[(((y | 0) % nn + nn) % nn) * nn + ((x | 0) % nn + nn) % nn];
  const D = A.pd = F.pd && F.pd.length >= F.N ? F.pd : (F.pd = new Float32Array(F.N)); D.fill(9, 0, n * m);
  for (const P of A.ponds) for (let y = Math.max(0, (P.y0 - 1 - j0) * Q); y <= Math.min(m - 1, (P.y1 + 1 - j0) * Q); y++) for (let x = Math.max(0, (P.x0 - 1 - i0) * Q); x <= Math.min(n - 1, (P.x1 + 1 - i0) * Q); x++) {
    const X = i0 + x / Q, Y = j0 + y / Q, q = y * n + x; let d = 9;
    const add = (v, k) => { const z = Math.max(0, k - Math.abs(d - v)) / k; d = Math.min(d, v) - z * z * k / 4; }; // (they run into each other softly)
    for (const [cx, cy, rx, ry] of P.discs) add((Math.hypot((X - cx) / rx, (Y - cy) / ry) - 1) * Math.min(rx, ry), 0.22);
    for (const [ax, ay, bx, by, r] of P.ways) { const u = bx - ax, v = by - ay, z = clamp(((X - ax) * u + (Y - ay) * v) / (u * u + v * v), 0, 1); add(Math.hypot(X - ax - u * z, Y - ay - v * z) - r, 0.22); }
    if (d < 0.7) d += 0.24 * at((X * 0.75 + Y * 0.25) * 16 + 77, (Y * 0.75 - X * 0.25) * 16 + 41) + 0.08 * at(X * 16, Y * 16) + 0.09 * at(X * 41 + 19, Y * 41 + 53); // (bays and points, and a ragged edge)
    for (const [i, j] of P.hard) { const u = Math.max(i - X, X - i - 1, 0), v = Math.max(j - Y, Y - j - 1, 0); d = Math.max(d, 0.05 - Math.sqrt(u * u + v * v)); }
    if (d < D[q]) D[q] = d; const s = clamp(0.5 + 1.25 * d, 0, 1), z = clamp(0.36 + 1.25 * d, 0, 1); if (s < f[q]) f[q] = s;
    if (z < 1) for (const mk of A.masks) if (mk.e && mk.any) { const g = F.f[mk.id]; if (mk.e > P.e) { if (g[q] > z) g[q] = z; } else if (g[q] < 1 - z) g[q] = 1 - z; } // (and the ground it lies in goes all the way round it)
  }
}

/* ------------------------------------------------------------------ the outlines */

/**
 * One mask (M: 1 or 0 for each tile, one tile more each way; a half where a ramp climbs over that edge, so it bends into the ramp and out again)
 * made into the field its edge is cut from, in f: the tiles softened, worn uneven and held to their middles. The edge is moved in and out along
 * itself, so it never breaks up into islands and holes: far and slowly (LAND.wander), so that no edge runs straight for long, and in small,
 * rougher here and smoother there: by water worn (A), by dry land and chasms in blocks (B), rock always so. (Hd: what's built stands square.)
 */
function landSoft(f, M, rock, A, amps) {
  const Q = LAND.Q, { i0, j0, w, h, n, mw, O, Hd } = A, NS = landNoise(), nn = NS.n, mask = nn - 1, ww = rock ? LAND.w2 || (LAND.w2 = landWeights(LAND.reachRock)) : LAND.w1 || (LAND.w1 = landWeights(LAND.reach));
  const lim = rock ? LAND.sway[1] : LAND.sway[0], slow = LAND.wander, fine = rock ? 0.22 : 0.08, near = A.near || (A.near = O.map((o) => (o && o !== O_CHASM ? 1 : 0))), NA = NS.A, NB = NS.B, NV = NS.V, NW = NS.S, turn = 1.3 / lim;
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
    const tj = Math.min(j, h - 1), ti = Math.min(i, w - 1); if (tj !== j && ti !== i && !(j === h && i === w)) continue;
    const q = (tj + 1) * mw + ti + 1, own = M[q], xe = i === w ? 1 : Q, ye = j === h ? 1 : Q, half = own === 0.5;
    const s8 = M[q - mw - 1] + M[q - mw] + M[q - mw + 1] + M[q - 1] + own + M[q + 1] + M[q + mw - 1] + M[q + mw] + M[q + mw + 1];
    const X0 = i * Q, Y0 = j * Q;
    if (s8 === 0 || s8 === 9) { for (let y = 0; y < ye; y++) { const o = (Y0 + y) * n + X0; f.fill(own, o, o + xe); } continue; }
    // (by water the edge is worn smooth, by dry land it breaks in blocks: wet, 1 where any lies round it, and how much of each it is changes over smoothly)
    let wet = 0; if (!rock) for (const u of [q, q - 1, q + 1, q - mw, q + mw, q - mw - 1, q - mw + 1, q + mw - 1, q + mw + 1]) if (near[u]) wet = 1;
    const ampB = rock ? 1.3 * amps.rugged : amps.chip, ampA = amps.rag, bx = (i0 + i) * Q, by = (j0 + j) * Q;
    // How near the closest tile of the other kind is: beyond LAND.core from it (LAND.coreHard where one of the two is a building) a point is what its tile is. (Rock stands close along a ramp's side: no ditch between the two.)
    const o9 = (u) => (u >= 0 && u < M.length && M[u] !== own ? (Hd[q] === 1 || Hd[u] === 1 ? LAND.coreHard : rock && own && A.Rp[u] ? 0.06 : LAND.core) : -9), n9 = o9(q - mw), e9 = o9(q + 1), s9 = o9(q + mw), w9 = o9(q - 1), tv = n9 > 0 && s9 > 0 ? LAND.thin : 1, th = e9 > 0 && w9 > 0 ? LAND.thin : 1, sn = Math.min(n9, tv), ss = Math.min(s9, tv), se = Math.min(e9, th), sw = Math.min(w9, th), dne = sn < 0 && se < 0 ? o9(q - mw + 1) : -9, dse = ss < 0 && se < 0 ? o9(q + mw + 1) : -9, dsw = ss < 0 && sw < 0 ? o9(q + mw - 1) : -9, dnw = sn < 0 && sw < 0 ? o9(q - mw - 1) : -9;
    const hard = Hd[q] === 1 || Hd[q - 1] === 1 || Hd[q + 1] === 1 || Hd[q - mw] === 1 || Hd[q + mw] === 1, same = (u) => M[u] === own, stair = !rock && !hard && ((((sn > 0 && se > 0) || (ss > 0 && sw > 0)) && same(q - mw - 1) && same(q + mw + 1)) || (((sn > 0 && sw > 0) || (ss > 0 && se > 0)) && same(q - mw + 1) && same(q + mw - 1))), rd = Hd[q] === 1 ? 0.08 : stair ? LAND.stair : 0.34, edge = j === h || i === w; // (the last row and column belong to the next tile over: worked out as that tile's first)
    // Rock that touches rock at a corner alone is joined there by a low neck (nobody gets through between them).
    let neck = 0; if (rock) for (const [z, a, b, c] of [[1, -1, -mw, -mw - 1], [2, 1, -mw, 1 - mw], [4, -1, mw, mw - 1], [8, 1, mw, mw + 1]]) { const at = (u) => (q + u >= 0 && q + u < M.length ? M[q + u] : own); if (own ? !at(a) && !at(b) && at(c) : at(a) && at(b) && !at(c)) neck |= z; }
    const even = rock ? 0.4 : wet ? 0.26 : 0, rest = rock ? 0.6 : wet ? 0.52 : 0.9, loose = hard ? 0 : 0.13, rough = own === 1 && !rock && !Hd[q] && s8 <= 4 ? 0.10 : 0; // (what is a tile or two wide has nothing but its own rounding: it is chipped too)
    const bend = (sn > 0 || ss > 0) && (sw > 0 || se > 0), slant = dne > 0 || dse > 0 || dsw > 0 || dnw > 0; // (whether it has an outer corner; whether a tile of the other kind lies across a corner)
    const at = (z) => (z >= 0 && z < M.length ? M[z] : own), of = (z) => (z >= 0 && z < near.length ? near[z] : 0);
    // What is pushed out round an outer corner, or in at an inner one, would meet the square limits of the tiles there: it is held back near the corner,
    // so corners are worn round. (1: an outer corner, -1: an inner one; not the ends of what is a tile wide, which would come to a point)
    const nook = (d, v) => {
      const z = own + at(q + d) + at(q + v) + at(q + d + v); if (z !== 1 && z !== 3) return 0;
      const k = z === 1 ? 1 : 0, a = own === k || at(q + v) === k ? 0 : 1, b = own === k || at(q + d) === k ? 0 : 1, t = q + a * d + b * v, D = a ? -d : d, V = b ? -v : v;
      if (!rock && at(t + D - V) === k && at(t - D + V) === k && !(Hd[q] || Hd[q + d] || Hd[q + v] || Hd[q + d + v])) return 0; // (one of many, in an edge that goes down tile by tile: held back at each it couldn't wander at all)
      return at(t + (a ? d : -d)) === k && at(t + (b ? v : -v)) === k ? 2 * k - 1 : 0;
    };
    const cnw = nook(-1, -mw), cne = nook(1, -mw), csw = nook(-1, mw), cse = nook(1, mw), nooks = cnw || cne || csw || cse, hw = Q / 2, BW = ww.bend;
    let a0, a1, a2, b0, b1, b2, c0, c1, c2, u0 = 0, u1 = 0, u2 = 0, v0 = 0, v1 = 0, v2 = 0, x0 = 0, x1 = 0, x2 = 0;
    for (let y = 0; y < ye; y++) {
      const wy = (edge && j === h ? Q : y), yk = wy === Q ? 0 : wy, sh = wy === Q ? mw : 0;
      const A = ww[yk * 3], B = ww[yk * 3 + 1], C = ww[yk * 3 + 2], dA = ww[(Q + yk) * 3], dB = ww[(Q + yk) * 3 + 1], dC = ww[(Q + yk) * 3 + 2], sx = i === w ? 1 : 0, p = q + sh + sx;
      if (y === 0 || wy === Q || sx) { a0 = at(p - mw - 1); a1 = at(p - mw); a2 = at(p - mw + 1); b0 = at(p - 1); b1 = at(p); b2 = at(p + 1); c0 = at(p + mw - 1); c1 = at(p + mw); c2 = at(p + mw + 1); if (wet) { u0 = of(p - mw - 1); u1 = of(p - mw); u2 = of(p - mw + 1); v0 = of(p - 1); v1 = of(p); v2 = of(p + 1); x0 = of(p + mw - 1); x1 = of(p + mw); x2 = of(p + mw + 1); } }
      const r0 = A * a0 + B * b0 + C * c0, r1 = A * a1 + B * b1 + C * c1, r2 = A * a2 + B * b2 + C * c2, d0 = dA * a0 + dB * b0 + dC * c0, d1 = dA * a1 + dB * b1 + dC * c1, d2 = dA * a2 + dB * b2 + dC * c2;
      let t0 = 0, t1 = 0, t2 = 0; if (wet) { t0 = A * u0 + B * v0 + C * x0; t1 = A * u1 + B * v1 + C * x1; t2 = A * u2 + B * v2 + C * x2; }
      const o = (Y0 + y) * n + X0, ny = (((by + y) % nn) + nn) % nn * nn;
      const bn = ((bx % nn) + nn) % nn; // (a tile never runs over the noise's edge: it is whole tiles wide)
      for (let x = 0; x < xe; x++) {
        const w0 = ww[x * 3], w1 = ww[x * 3 + 1], w2 = ww[x * 3 + 2]; let s = w0 * r0 + w1 * r1 + w2 * r2;
        const way = 14 * (s * (1 - s) - 0.045); // (nearer to the tiles' middles nothing can carry the edge there)
        if (way > 0) {
          // (the noise is read where this point comes to on the edge itself, straight across: what it does to the edge it does all the way)
          const k = (Q + x) * 3, gx = ww[k] * r0 + ww[k + 1] * r1 + ww[k + 2] * r2, gy = w0 * d0 + w1 * d1 + w2 * d2; let g = (s - 0.5) / (gx * gx + gy * gy + 0.08); const ax = Math.abs(gx), ay = Math.abs(gy), far = 2.2 * Math.abs(g) * (ax > ay ? ax : ay); g *= far > 1 ? Q / far : Q;
          const z = ((by + y - g * gy + 65536.5) & mask) * nn + ((bx + x - g * gx + 65536.5) & mask), z0 = ny + bn + x, a = NA[z], uneven = NV[z0];
          let v = ampB * NB[z]; if (wet) { const near = 3 * (w0 * t0 + w1 * t1 + w2 * t2); v = near >= 1 ? ampA * a : v + (ampA * a - v) * near; }
          v = turn * (v * (even + rest * uneven) + slow * NW[z0]); if (v > 2.8) v = 2.8; else if (v < -2.8) v = -2.8; let by1 = lim * v * (1 - 0.135 * v * v) + fine * a; if (nooks && by1 * (wy < hw ? (sx || x >= hw ? cne : cnw) : sx || x >= hw ? cse : csw) > 0) by1 *= BW[yk * Q + x]; s += way < 1 ? by1 * way : by1; // (what would carry it too far turns back: held at its furthest it would run straight again)
        }
        if (half) { f[o + x] = s; continue; }
        const fx = x / Q, fy = y / Q, gx = 1 - fx, gy = 1 - fy, u = Math.min(fx - sw, gx - se), v = Math.min(fy - sn, gy - ss);
        // (an outer corner is round, not square; nearly square where it is built on)
        let c = bend && u < rd && v < rd ? rd - Math.sqrt((rd - u) * (rd - u) + (rd - v) * (rd - v)) : u < v ? u : v; if (slant) c = Math.min(c, Math.max(gx, fy) - dne, Math.max(gx, gy) - dse, Math.max(fx, gy) - dsw, Math.max(fx, fy) - dnw);
        if (own) { const z = 0.5 + (rough ? c - rough * clamp(0.45 + 0.8 * NS.B[ny + bn + x], 0, 1) : c) * 1.3; if (s < z + 0.12) { const y1 = z + loose * NS.A[ny + bn + x]; if (s < y1) s = y1; } } else { const z = 0.5 - c * 1.3; if (s > z - 0.12) { const y1 = z + loose * NS.A[ny + bn + x]; if (s > y1) s = y1; } } // (loose: held there, it still doesn't run straight)
        if (neck) { const nk = (a, b) => (own && a + b < 1 ? Math.abs(a - b) * 0.707 : Math.sqrt(a * a + b * b)), d = Math.min(neck & 1 ? nk(fx, fy) : 9, neck & 2 ? nk(gx, fy) : 9, neck & 4 ? nk(fx, gy) : 9, neck & 8 ? nk(gx, gy) : 9), z = 0.5 + (0.21 + 0.05 * NS.B[ny + bn + x] - d) * 1.6; if (s < z) s = z; }
        f[o + x] = s;
      }
    }
  }
}
/**
 * The land from tile (i0, j0) to (i1, j1) (not included), sampled Q a tile: which level, water, rock, lava .. each point is, and
 * the field each edge is cut from. Kept in one set of arrays, made again by the next call.
 */
function* landField(i0, j0, i1, j1) {
  const G = R.land, W = G.W, H = G.H, Q = LAND.Q, w = i1 - i0, h = j1 - j0, n = w * Q + 1, m = h * Q + 1, N = n * m;
  const mw = w + 2, K = new Uint8Array(mw * (h + 2)), Lv = new Uint8Array(mw * (h + 2)), Hd = new Uint8Array(mw * (h + 2)), O = new Uint8Array(mw * (h + 2)), Rp = new Uint8Array(mw * (h + 2)), Rs = new Uint8Array(mw * (h + 2)), Pd = new Uint8Array(mw * (h + 2)), beside = [], ponds = [], tarns = []; // (Rp: a ramp's upper level; Rs: that of the ramp a tile of rock stands beside, whose ledge runs on in under the rock; Pd: a pool, which counts as ground here and is cut out of it after: landPondCut)
  let lo = 99, hi = 0, dry = 0, rock = 0, sea = 99, open = 0; // (open: which kinds, as bits)
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const t = clamp(j0 + j, 0, H - 1) * W + clamp(i0 + i, 0, W - 1), q = (j + 1) * mw + i + 1, o = O[q] = landOpen(t), k = o ? 0 : landKind(t);
    if (o === O_WATER && landPool(t)) { Pd[q] = 1; if (!ponds.some((P) => P.on.has(t))) ponds.push(landPond(t)); }
    else if (o === O_WATER && G.pond[t] && !tarns.some((P) => P.on.has(t))) { const P = landPondBays(t); if (P) tarns.push(P); }
    K[q] = k > 1 ? 2 : k; Hd[q] = S.ramp[t] ? 2 : landHard(t) ? 1 : 0; if (S.ramp[t] && !o && k > 1) { const d = slopeDir(t % W, (t / W) | 0); if (d) { const p = d[0] ? mw : 1; Rp[q] = landFoot(t % W, (t / W) | 0, d) + 1; beside.push(q - p, Rp[q], q + p, Rp[q]); } }
    if (!o) { const e = Lv[q] = landLevel(t); if (e < lo) lo = e; if (e > hi) hi = e; dry = 1; } else { const e = Lv[q] = G.pond[t] ? landPondLevel(t) : S.elev[t]; if (e < sea && o !== O_CHASM) sea = e; open |= 1 << o; }
    if (k === 1) rock = 1;
  }
  for (let q = 0; q < beside.length; q += 2) if (K[beside[q]] === 1) Rs[beside[q]] = beside[q + 1];
  if (!dry) { lo = hi = 0; } else if (sea < lo) lo = sea; // (land above its lake has a cliff over the water, whether or not there is lower ground near)
  const F = LAND.F && LAND.F.N >= N ? LAND.F : (LAND.F = { N, f: Array.from({ length: 8 + O_FLAT + 1 }, () => new Float32Array(N)), lv: new Int8Array(N), k: new Uint8Array(N), h: new Float32Array(N), c: new Float32Array(N), b: new Float32Array(N), d: new Float32Array(N), e: new Float32Array(N), nx: new Int32Array(N), out: null });
  // the masks: 0 land (or open), 1 .. each level above the lowest, 7 rock; where more than one kind of open ground lies side by side, 8 + each kind
  const masks = [], wet = open ? 1 : 0;
  if (wet) masks.push({ id: 0, is: (q) => K[q] !== 0 || Pd[q] });
  for (let e = lo + 1; e <= Math.min(hi, lo + 6); e++) masks.push({ id: e - lo, e, is: (q) => (K[q] !== 0 || Pd[q]) && (Rp[q] ? (Rp[q] === e ? 0.5 : Rp[q] > e) : Lv[q] >= e || (Rs[q] === e && 0.5)) });
  if (rock) masks.push({ id: 7, rock: 1, is: (q) => K[q] === 1 });
  if (open & (open - 1)) {
    // (under the land each kind runs on as what lies open beside it)
    const U = new Uint8Array(O.length); for (let q = 0; q < O.length; q++) { if (O[q]) { U[q] = O[q]; continue; } const c = [0, 0, 0, 0, 0], x = q % mw; let b = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const p = q + v * mw + u; if (x + u < 0 || x + u >= mw || p < 0 || p >= O.length || !O[p]) continue; c[O[p]] += u && v ? 1 : 2; if (c[O[p]] > c[b]) b = O[p]; } U[q] = b; }
    for (let o = O_WATER; o <= O_FLAT; o++) if (open & 1 << o) masks.push({ id: 8 + o, open: o, is: (q) => U[q] === o });
  }
  const M = new Float32Array(mw * (h + 2)), A = { i0, j0, w, h, n, m, F, masks, lo, hi, wet, open, dry, rock, K, Lv, O, Hd, Rp, mw, ponds, pd: null };
  for (const mk of masks) {
    const f = F.f[mk.id]; let any = 0, all = 1;
    for (let q = 0; q < M.length; q++) { const v = M[q] = +mk.is(q); if (v) any = 1; if (v !== 1) all = 0; }
    mk.any = any; mk.all = all;
    if (!any || all) { f.fill(any, 0, N); continue; }
    yield; landSoft(f, M, mk.rock, A, G.void ? LAND.adrift : G.looks.length > 1 && !S.caves ? LAND.amps : G.looks[0].L);
  }
  for (const P of tarns) landPondBay(A, P);
  if (ponds.length) { landPondCut(A); masks[0].any = 1; masks[0].all = 0; }
  const pd = A.pd;
  // each point: what it is (0 water, 1 rock, 2 ground, 1 + the other open kinds), and its level (what lies open: its tile's own)
  const lv = F.lv, k = F.k; lv.fill(lo, 0, N); k.fill(2, 0, N);
  for (const mk of masks) if (mk.e) { const f = F.f[mk.id]; if (mk.all) lv.fill(mk.e, 0, N); else if (mk.any) for (let q = 0; q < N; q++) if (f[q] > 0.5) lv[q] = mk.e; }
  if (wet) {
    const f = F.f[0], many = open & (open - 1), only = many ? 0 : Math.log2(open);
    for (let q = 0; q < N; q++) if (f[q] <= 0.5) {
      if (pd && pd[q] < 0.01) { k[q] = 0; continue; }
      let o = only; if (many) { o = 0; for (let c = O_WATER; c <= O_FLAT; c++) if (open & 1 << c && (!o || F.f[8 + c][q] > 0.5)) o = c; } // (as landUnder lays them: the first under all, each of the others along its own outline. By which of them is strongest a flat's light ended in steps, beside its sand)
      k[q] = o === O_WATER ? 0 : 1 + o; if (o === O_CHASM) { lv[q] = lo; continue; }
      let x = Math.min(w - 1, ((q % n) / Q) | 0), y = Math.min(h - 1, (q / n / Q) | 0), t = (y + 1) * mw + x + 1;
      if (K[t] !== 0) { // (it reaches a little over the land's tile: as high as the open tile it comes from, or a cliff's face stops short over it)
        const u = (q % n) / Q - x - 0.5, v = ((q / n) | 0) / Q - y - 0.5, a = u < 0 ? -1 : 1, b = v < 0 ? -mw : mw, c = Math.abs(u) > Math.abs(v); t = K[t + (c ? a : b)] === 0 ? t + (c ? a : b) : K[t + (c ? b : a)] === 0 ? t + (c ? b : a) : K[t + a + b] === 0 ? t + a + b : t;
      }
      lv[q] = Lv[t];
    }
  }
  if (rock) { const f = F.f[7]; for (let q = 0; q < N; q++) if (f[q] > 0.5) k[q] = 1; }
  return A;
}

/**
 * A field cut at a half: { path, lines }, in tiles. The lines run with the inside on their left (so along a southern rim
 * they go from left to right); the path is closed round the edges of what was looked at. box ([i0, j0, i1, j1]): no more than
 * these tiles of it, closed exactly on their sides, so that pieces side by side meet.
 */
function landCut(A, id, box) {
  const D = LAND.D, Q = LAND.Q, d = D / Q, N = A.n, i0 = box ? box[0] : A.i0, j0 = box ? box[1] : A.j0, from = (j0 - A.j0) * Q * N + (i0 - A.i0) * Q, f = A.F.f[id], n = box ? (box[2] - i0) * Q + 1 : N, m = box ? (box[3] - j0) * Q + 1 : A.m, w = ((n - 1) / D) + 1, h = ((m - 1) / D) + 1;
  const V = LAND.V && LAND.V.length >= (w + 2) * (h + 2) ? LAND.V : (LAND.V = new Float32Array((w + 2) * (h + 2))), ww = w + 2, hh = h + 2;
  V.fill(0, 0, ww * hh);
  for (let y = 0; y < h; y++) for (let x = 0, o = from + y * D * N, q = (y + 1) * ww + 1; x < w; x++, o += D, q++) V[q] = f[o];
  const nx = LAND.nx && LAND.nx.length >= ww * hh * 2 ? LAND.nx : (LAND.nx = new Int32Array(ww * hh * 2)); nx.fill(-1, 0, ww * hh * 2);
  const starts = [];
  for (let y = 0; y < hh - 1; y++) for (let x = 0; x < ww - 1; x++) {
    const k = y * ww + x, c = (V[k] > 0.5 ? 1 : 0) | (V[k + 1] > 0.5 ? 2 : 0) | (V[k + ww + 1] > 0.5 ? 4 : 0) | (V[k + ww] > 0.5 ? 8 : 0);
    if (!c || c === 15) continue;
    const T = k * 2, B = (k + ww) * 2, Lf = k * 2 + 1, Rt = (k + 1) * 2 + 1, go = (a, b) => { nx[a] = b; starts.push(a); };
    switch (c) { case 1: go(Lf, T); break; case 2: go(T, Rt); break; case 3: go(Lf, Rt); break; case 4: go(Rt, B); break; case 5: go(Lf, T); go(Rt, B); break; case 6: go(T, B); break; case 7: go(Lf, B); break;
      case 8: go(B, Lf); break; case 9: go(B, T); break; case 10: go(T, Rt); go(B, Lf); break; case 11: go(B, Rt); break; case 12: go(Rt, Lf); break; case 13: go(Rt, T); break; case 14: go(T, Lf); }
  }
  const at = (e, P) => { const k = e >> 1, x = k % ww, y = (k / ww) | 0, a = V[k], b = e & 1 ? V[k + ww] : V[k + 1], z = e & 1 ? y : x, u = box && !z ? 1 : box && z === (e & 1 ? hh : ww) - 2 ? 0 : (0.5 - a) / (b - a); P.push(i0 + (x - 1 + (e & 1 ? 0 : u)) * d, j0 + (y - 1 + (e & 1 ? u : 0)) * d); };
  const lines = [], path = new Path2D();
  for (const s of starts) {
    if (nx[s] < 0) continue;
    const P = []; let e = s;
    while (nx[e] >= 0) { at(e, P); const q = nx[e]; nx[e] = -1; e = q; }
    if (P.length < 6) continue;
    path.moveTo(P[0], P[1]);
    for (let q = 2, lx = P[0], ly = P[1]; q < P.length; q += 2) { // (a point nearly on the line between the last kept and the next adds nothing)
      const x = P[q], y = P[q + 1]; if (q + 3 < P.length) { const ux = P[q + 2] - lx, uy = P[q + 3] - ly; if (Math.abs((x - lx) * uy - (y - ly) * ux) < 0.006 * Math.hypot(ux, uy) && Math.hypot(ux, uy) < 0.6) continue; }
      path.lineTo(x, y); lx = x; ly = y;
    }
    path.closePath();
    P.push(P[0], P[1]); lines.push(P);
  }
  return { path, lines };
}

/* ------------------------------------------------------------------ the pictures, in the sizes they're painted at */

function landCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/** Kept pictures of the look in hand, made when they're first wanted. Each look has a set of its own; on a map of many looks the sets used longest ago go once there are more than LAND.hold megapixels in all (landPicsFit). */
function landPic(id, make) {
  const G = R.land, all = LAND.pics || (LAND.pics = new Map()); let M = all.get(G.b); if (!M) { all.set(G.b, M = new Map()); M.px = 0; }
  M.at = LAND.now; let c = M.get(id); if (!c) { M.set(id, c = make()); if (c && c.getContext && !c.kept) M.px += c.width * c.height; if (!landFull(G.b)) M.half = true; } return c; // (half: made while small pictures stood in for some of its own)
}
/** Are all of biome b's own pictures of the land in? */
function landFull(b) { const F = LAND.full; return F.has(b) || LAND.pic.every((k) => landIn(`${k}-nl-${b}`)) && ['fertile', 'water'].every((k) => !LANDR.sent.has(`${k}-nl-${b}`) || landIn(`${k}-nl-${b}`)) && !!F.add(b); } // (sent: a look may have none of those two)
/** How many pictures are made for biome `b`: none where they were let go a moment ago (its own came in) and the step at hand has nothing to make. */
function landMade(b) { const M = LAND.pics && LAND.pics.get(b); return M ? M.size : 0; }
function landPicsDrop(b) { const M = LAND.pics.get(b); if (!M) return; for (const c of M.values()) if (c && c.getContext && !c.kept) c.width = 0; LAND.pics.delete(b); } // (kept: a small picture as it stands in ART)
function landPicsFit() {
  LAND.now++; if (!LAND.pics || LAND.pics.size < 2) return; let px = 0; for (const M of LAND.pics.values()) px += M.px;
  while (px > LAND.hold * 1e6) { let old = null; for (const [b, M] of LAND.pics) if (!old || M.at < LAND.pics.get(old).at) old = b; if (LAND.pics.get(old).at >= LAND.now - 16) return; px -= LAND.pics.get(old).px; landPicsDrop(old); }
}
/** The start is done (Ithaca I has ten looks): the pictures of the looks nowhere near the view are let go, till they're wanted. */
function landPicsNear() {
  const G = R.land, on = new Set([G.looks[0].b]), x = R.cam.x | 0, y = R.cam.y | 0; if (!G.at || !LAND.pics) return;
  for (let j = Math.max(0, y - 20); j < Math.min(G.H, y + 20); j++) for (let i = Math.max(0, x - 32); i < Math.min(G.W, x + 32); i++) on.add(G.looks[G.at[j * G.W + i]].b);
  for (const b of [...LAND.pics.keys()]) if (!on.has(b)) landPicsDrop(b);
}
/** The pixels a tile the pictures come in: 32, 64 or 128. */
function landPx(k) { return k <= 1.01 ? 32 : k <= 2.01 ? 64 : 128; }
/** The ground with its drifts laid in, over 16 x 16 tiles. */
function landGround(px) {
  return landPic('ground' + px, () => {
    const G = R.land, n = 16 * px, c = landCanvas(n, n), g = c.getContext('2d'), im = landImg('ground'), dr = landImg('drifts'); g.imageSmoothingQuality = 'high';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.drawImage(im, x * 4 * px, y * 4 * px, 4 * px, 4 * px);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = G.L.drift; g.drawImage(dr, 0, 0, n, n);
    g.globalAlpha = 1; const v = Math.round(255 * G.L.lift); g.globalCompositeOperation = 'color-dodge'; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = G.L.pale; g.fillRect(0, 0, n, n);
    return c;
  });
}
function landScaled(kind, w, h) { return landPic(kind + w, () => { const im = landImg(kind); if (im.width === w) return im; const c = landCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return c; }); }
/** The cliff strips at `px` a tile (96 at most), in the shade of the way they face: 0 toward the light .. 3 away from it. */
function landCliff(px, lit) {
  px = Math.min(px, LAND.face);
  return landPic(`cliff${px}|${lit}`, () => {
    const im = landImg('cliff'), k = px / LAND.face, c = landCanvas(im.width * k, Math.ceil(im.height * k)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, im.width * k, im.height * k);
    const a = [0, 0.13, 0.30, 0.44][lit]; if (a) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(${R.land.L.shade.join()},${a})`; g.fillRect(0, 0, c.width, LAND.rows.foot[0] * k); }
    if (!lit) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(${R.land.L.sun.join()},0.10)`; g.fillRect(0, 0, c.width, LAND.rows.foot[0] * k); }
    c.k = px; return c;
  });
}
/** Picture c, `per` tiles a side and joined up, over tiles i0..i1 x j0..j1. */
function landTiles(ctx, c, per, i0, j0, i1, j1) {
  const n = c.width / per;
  for (let y = Math.floor(j0 / per) * per; y < j1; y += per) for (let x = Math.floor(i0 / per) * per; x < i1; x += per) {
    const a = Math.max(i0, x), b = Math.max(j0, y), w = Math.min(i1, x + per) - a, h = Math.min(j1, y + per) - b;
    ctx.drawImage(c, (a - x) * n, (b - y) * n, w * n, h * n, a, b, w, h);
  }
}
/**
 * The rock over tiles i0..i1 x j0..j1. Its picture comes round again every 8 tiles, which a broad massif seen from far out would show as a grid: so slabs
 * of the same rock from elsewhere in it lie over it, each in a place of its own (by the place alone, so every piece of the work has the same).
 */
function landRock(ctx, px, i0, j0, i1, j1) {
  landTiles(ctx, landScaled('rock', 8 * px, 8 * px), 8, i0, j0, i1, j1); const D = LAND.slab, P = D * 0.68, h = D / 2;
  for (let b = Math.floor((j0 - h) / P) - 1; b * P < j1 + h; b++) for (let a = Math.floor((i0 - h) / P) - 1; a * P < i1 + h; a++) {
    const x = Math.round((a + hash2(a, b, 6351)) * P * 32) / 32 - h, y = Math.round((b + hash2(a, b, 6352)) * P * 32) / 32 - h, u = Math.max(i0, x), v = Math.max(j0, y), w = Math.min(i1, x + D) - u, z = Math.min(j1, y + D) - v; if (w <= 0 || z <= 0) continue;
    ctx.drawImage(landSlab(px, Math.floor(hash2(a, b, 6353) * 3)), (u - x) * px, (v - y) * px, w * px, z * px, u, v, w, z);
  }
}
/** Where slab k of the rock begins in its picture, and how much darker it is. The second and third are turned over, along the light's own way, so it still falls right. */
const LAND_SLABS = [[3.25, 5.5, 0], [1.5, 6.25, 0.08], [6.75, 2.5, 0]];
function landSlabRock(px, k) {
  const n = LAND.slab * px, c = landCanvas(n, n), g = c.getContext('2d', { willReadFrequently: px === 32 }), im = landScaled('rock', 8 * px, 8 * px), m = 8 * px, [ox, oy, tone] = LAND_SLABS[k];
  if (k) g.setTransform(0, 1, 1, 0, 0, 0); for (let y = -oy; y < LAND.slab; y += 8) for (let x = -ox; x < LAND.slab; x += 8) g.drawImage(im, x * px, y * px, m, m); g.setTransform(1, 0, 0, 1, 0, 0);
  if (tone) { g.fillStyle = `rgba(0,0,0,${tone})`; g.fillRect(0, 0, n, n); } return c;
}
/** One of three slabs of the rock, LAND.slab tiles across: a piece from elsewhere in it, that ends along its own cracks, so that its stones lie whole on the rock below. */
function landSlab(px, k) { return landPic(`slab${px}|${k}`, () => { const c = landSlabRock(px, k), g = c.getContext('2d'), P = landSlabRim(k); g.globalCompositeOperation = 'destination-in'; g.setTransform(px, 0, 0, px, 0, 0); g.fill(P); return c; }); }
/** Slab k's outline, in tiles: the darkest way round it, between LAND.slabIn of its half and its very edge (found at 32 pixels a tile for every size, so it's the same in all). */
function landSlabRim(k) {
  return landPic('slabRim' + k, () => {
    const n = LAND.slab * 32, h = n / 2, A = 384, L = 48, lo = LAND.slabIn * h, st = (h - 3 - lo) / (L - 1), N = landNoise(), cost = new Float32Array(A * L), P = new Path2D(); let d = null;
    try { d = landSlabRock(32, k).getContext('2d').getImageData(0, 0, n, n).data; } catch (e) { d = null; } // (where a picture can't be read, a page opened from a file: any way round)
    for (let a = 0; a < A; a++) for (let l = 0; l < L; l++) { const r = lo + l * st, x = h + Math.cos(a / A * Math.PI * 2) * r | 0, y = h + Math.sin(a / A * Math.PI * 2) * r | 0, q = (y * n + x) * 4; cost[a * L + l] = d ? d[q] + d[q + 1] + d[q + 2] : 300 + 300 * N.A[(y >> 1) * N.n + (x >> 1)]; }
    // (one lap and a half, so that where it began tells no more; then the lap's two ends are brought together)
    const T = A + (A >> 1), from = new Int8Array(T * L); let was = new Float32Array(L), now = new Float32Array(L);
    for (let t = 0; t < T; t++) { for (let l = 0; l < L; l++) { let m = 1e9, o = 0; for (let z = -3; z <= 3; z++) { const q = l + z; if (q < 0 || q >= L) continue; const v = was[q] + 9 * Math.abs(z); if (v < m) { m = v; o = z; } } now[l] = m + cost[(t % A) * L + l]; from[t * L + l] = o; } [was, now] = [now, was]; }
    let l = 0; for (let q = 1; q < L; q++) if (was[q] < was[l]) l = q; const W = new Float32Array(T); for (let t = T - 1; t >= 0; t--) { W[t] = l; l += from[t * L + l]; }
    const gap = W[T - 1] - W[T - 1 - A]; for (let a = 0; a < A; a++) { const t = T - A + a, r = (lo + (W[t] - (a > A - 24 ? gap * (a - A + 24) / 24 : 0)) * st) / 32, w = (t % A) / A * Math.PI * 2, x = LAND.slab / 2 + Math.cos(w) * r, y = LAND.slab / 2 + Math.sin(w) * r; if (a) P.lineTo(x, y); else P.moveTo(x, y); }
    P.closePath(); return P;
  });
}

/* ------------------------------------------------------------------ painting */

/** Paint tiles i0..i1 x j0..j1 into a bake, before the tiles themselves are drawn (paintTile then leaves the ground alone: ctx.landDone). */
function landBake(ctx, i0, j0, i1, j1) {
  const G = R.land; ctx.landDone = true; landPicsFit();
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(i1, G.W - 1); j1 = Math.min(j1, G.H - 1);
  if (G.draft) { // (a draft: painted small, and enlarged; what is finished of it goes on top: landPiece)
    const w = i1 + 1 - i0, h = j1 + 1 - j0, u = LAND.draftPx, g = landSheet(2, w * u, h * u); g.hdScale = u / TP; g.setTransform(u / TP, 0, 0, u / TP, -i0 * u, -j0 * u);
    landPaint(g, G.draft, i0, j0, i1 + 1, j1 + 1); if (G.void) ctx.clearRect(i0 * TP, j0 * TP, w * TP, h * TP); ctx.imageSmoothingEnabled = true; ctx.drawImage(g.canvas, 0, 0, w * u, h * u, i0 * TP, j0 * TP, w * TP, h * TP);
    for (let j = j0; j <= j1; j += 8) for (let i = i0; i <= i1; i += 8) { const B = G.blocks.get((j >> 3) * 4096 + (i >> 3)); if (B) landPaint(ctx, B, i, j, Math.min(i1, i | 7) + 1, Math.min(j1, j | 7) + 1); } return;
  }
  for (let j = j0; j <= j1; j = (j | 7) + 1) for (let i = i0; i <= i1; i = (i | 7) + 1) for (const [B, a, b, c, d] of landParts(i >> 3, j >> 3, i, j, Math.min(i1, i | 7) + 1, Math.min(j1, j | 7) + 1)) landPaint(ctx, B, a, b, c, d);
}
/** What tiles i0..i1 x j0..j1 (i1, j1 not included), all in block (a, b), are painted from, one over the other: the block, and over it the pieces of it that changed since it was worked out (landChanged), the newest last. */
function landParts(a, b, i0, j0, i1, j1) {
  const L = [], O = R.land.over.get(b * 4096 + a); let all = 0;
  if (O) for (let k = O.length - 1; k >= 0 && !all; k--) { const p = O[k], x0 = Math.max(i0, p.i0), y0 = Math.max(j0, p.j0), x1 = Math.min(i1, p.i1), y1 = Math.min(j1, p.j1); if (x0 >= x1 || y0 >= y1) continue; L.unshift([p.B, x0, y0, x1, y1]); if (x0 === i0 && y0 === j0 && x1 === i1 && y1 === j1) all = 1; }
  if (!all) L.unshift([landBlock(a, b), i0, j0, i1, j1]); return L;
}
/** What tile (i, j) is painted from, or null where that isn't worked out yet. */
function landHere(i, j) {
  const G = R.land, id = (j >> 3) * 4096 + (i >> 3), O = G.over.get(id); if (O) for (let k = O.length - 1; k >= 0; k--) { const p = O[k]; if (i >= p.i0 && i < p.i1 && j >= p.j0 && j < p.j1) return p.B; }
  return G.blocks.get(id) || null;
}
/**
 * The whole map: outlines and light take a few ms for every 8 x 8 tiles, too long for a big map at one go. So the bake works out no more than
 * what is nearest the view, for LAND.budget ms, and paints nothing but the map's colours (landWash): the land itself follows over the next
 * frames, the nearest first (landLater), LAND.piece tiles at a time (landPiece). Where whoever plays is looking at a piece that isn't worked out yet
 * (landShown) it is drafted: the same shapes and light, a quarter as fine; its blocks take their finished form after. A sharp chunk is never painted
 * from a draft. G.fine: no drafts, a piece's blocks are worked out first (nobody sees them: behind the start's cover, js/land-ready.js, or close up).
 */
function landWhole(ms = LAND.budget) {
  const G = R.land, t0 = performance.now(), L = [], n = LAND.piece; G.later.clear(); G.bare.clear();
  for (let b = 0; b * 8 < G.H; b++) for (let a = 0; a * 8 < G.W; a++) L.push([a, b, landAway(a, b)]);
  L.sort((p, q) => p[2] - q[2]);
  for (const [a, b] of L) { const id = b * 4096 + a; if (!G.blocks.has(id)) { if (performance.now() - t0 < ms) landBlock(a, b); else G.later.add(id); } }
  for (let b = 0; b * n < G.H; b++) for (let a = 0; a * n < G.W; a++) G.bare.add(b * 4096 + a);
  landWash();
}
/** The whole map in its mere colours, one point a tile, each region's own: what is seen of a piece in the moment before it's painted. */
function landWash() {
  const G = R.land, W = G.W, H = G.H, c = landCanvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, avg = (a, or) => (a && avgColor(a)) || or, lava = avg(ART['water-nl-volcanic'], [120, 48, 20]);
  const C = G.looks.map((l) => { const up = (v) => Math.min(255, v / (1 - l.L.lift)), T = l.reg.tex, mm = l.reg.mm, dark = l.L.dark.split(',').map(Number), at = [G.b, G.L, G.reg]; [G.b, G.L, G.reg] = [l.b, l.L, l.reg]; const step = []; for (let e = 0; e <= 8; e++) step.push(landDark(e)); [G.b, G.L, G.reg] = at; return { ground: avg(T.ground, mm.ground).map(up), rock: avg(T.rock, mm.rock), water: avg(T.water, mm.water), flat: l.L.flat[0], dark, step }; });
  for (let t = 0, o = 0; t < W * H; t++, o += 4) {
    const k = C[G.at ? G.at[t] : 0], q = landOpen(t), v = q === O_WATER ? k.water : q === O_LAVA ? lava : q === O_CHASM ? [16, 12, 12] : q ? k.flat : S.terrain[t] === T_ROCK ? k.rock : k.ground, e = q ? 0 : k.step[Math.min(8, S.elev[t])] || 0;
    if (G.void && !landKind(t)) continue; for (let n = 0; n < 3; n++) d[o + n] = v[n] * (1 - e) + k.dark[n] * e; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); const m = R.mapCtx; m.imageSmoothingEnabled = !G.void; m.drawImage(c, 0, 0, W * TP, H * TP); c.width = 0; // (in space with its tiles' own sides: nothing smeared over the void)
}
/** Paint piece `id` of the whole-map picture: its ground, and all that is baked on it. */
function landPiece(id) {
  const G = R.land, n = LAND.piece, i = id % 4096 * n, j = (id >> 12) * n, i1 = Math.min(G.W, i + n), j1 = Math.min(G.H, j + n); let all = 1; G.bare.delete(id);
  for (let b = j >> 3; b * 8 < j1 && all; b++) for (let a = i >> 3; a * 8 < i1; a++) if (!G.blocks.has(b * 4096 + a)) { all = 0; break; }
  if (!all) G.draft = landDraft(i, j, i1, j1); try { landOn(R.mapCtx, [i, j, i1, j1]); } finally { if (G.draft) { if (n === 8) landEdge(id, G.draft); landFree(G.draft); } G.draft = null; }
  if (all) for (let b = j >> 3; b * 8 < j1; b++) for (let a = i >> 3; a * 8 < i1; a++) { G.later.delete(b * 4096 + a); G.dim.add(b * 4096 + a); } // (finished, but for its light at night)
}
/** One step towards the finished blocks of piece `id`; true once they're all there. */
function landFine(id) {
  const G = R.land, n = LAND.piece / 8, a0 = id % 4096 * n, b0 = (id >> 12) * n;
  for (let b = b0; b < b0 + n && b * 8 < G.H; b++) for (let a = a0; a < a0 + n && a * 8 < G.W; a++) if (!G.blocks.has(b * 4096 + a)) { landMaking(b * 4096 + a); return false; }
  return true;
}
/** Tiles x0..x1 x y0..y1 (in tiles, and parts of them) of the whole-map picture are being shown: what isn't painted yet of it comes first, drafted (landLater). */
function landShown(x0, y0, x1, y1) {
  const G = R.land, n = LAND.piece; if (!G || !G.bare.size || G.of !== S) return;
  for (let b = Math.max(0, Math.floor(y0 / n)); b * n < Math.min(G.H, y1); b++) for (let a = Math.max(0, Math.floor(x0 / n)); a * n < Math.min(G.W, x1); a++) if (G.bare.has(b * 4096 + a)) { G.show = performance.now(); return; }
}
/** The piece in view, the nearest its middle, that shows mere colors still, or -1. */
function landMere() {
  const G = R.land; if (!G.bare.size) return -1; const v = landInView(LAND.piece), n = LAND.piece / 8; let best = -1, far = 1e9;
  for (let b = v[1]; b <= v[3]; b++) for (let a = v[0]; a <= v[2]; a++) if (G.bare.has(b * 4096 + a)) { const d = landAway(a * n, b * n); if (d < far) { far = d; best = b * 4096 + a; } } return best;
}
/** Tiles i0..i1 x j0..j1 worked out a quarter as fine as a block is (landMake, with LAND.draft's settings). */
function landDraft(i0, j0, i1, j1) {
  landNoise(); const H = LAND.held = {}, K = LAND.kit || (LAND.kit = { ...LAND.draft, noise: null, w1: null, w2: null, F: null, V: null, nx: null });
  for (const k in K) { H[k] = LAND[k]; LAND[k] = K[k]; }
  try { return landMake(i0, j0, i1, j1); } finally { for (const k in K) { K[k] = LAND[k]; LAND[k] = H[k]; } }
}
/** How far block (a, b) is from the middle of the view (before there is one: of the map), squared. */
function landAway(a, b) { const v = R.cam && R.cam.z > 0, x = v ? R.cam.x : R.land.W / 2, y = v ? R.cam.y : R.land.H / 2; return (a * 8 + 4 - x) ** 2 + (b * 8 + 4 - y) ** 2; }
/** Tiles i0..i1 x j0..j1 as they are, square, for the night's glow in the first moment (landGlow). */
function landRough(i0, j0, i1, j1) {
  const G = R.land, B = { one: -2, dry: false, open: [], water: new Path2D(), land: null, bare: null, looks: null, rough: true }, kinds = [], looks = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const t = j * G.W + i, o = landOpen(t); if (G.at) (looks[G.at[t]] = looks[G.at[t]] || new Path2D()).rect(i, j, 1, 1);
    if (o) { B.water.rect(i, j, 1, 1); (kinds[o] = kinds[o] || new Path2D()).rect(i, j, 1, 1); continue; }
    B.dry = true;
  }
  kinds.forEach((clip, o) => B.open.push({ o, clip }));
  B.looks = []; if (G.at) looks.forEach((clip, n) => B.looks.push({ n, clip })); else B.looks.push({ n: 0 });
  return B;
}

/* ------------------------------------------------------------------ the work that waits, a little of it each frame */

/**
 * Each frame: what waits, for LAND.frame ms or so, in steps of a few ms (landStep). What a player can see comes first: tiles that changed, on the
 * sharp chunks in view; what the tide or a season turned. Then the same on the whole-map picture, the night's glow and the chunks out of view;
 * the blocks that changed, whole again; and after a map's start the blocks that were only drafted.
 */
function landLater(busy) { // (busy: other tiles were painted in this frame: the changes a player can see, no more, unless much waits)
  const G = R.land; if (G.of !== S || !R.mapCtx || busy && !G.jobs.length && G.rest.length < 24) return;
  const t0 = performance.now(), n = G.jobs.length + G.rest.length, gap = Math.min(150, t0 - (G.time || t0)), shown = t0 - G.show < 300, seen = !hdLevel(R.cam.z) && G.later.size; G.time = t0;
  const ms = n > 150 ? 2 * LAND.frame : n > 24 ? LAND.frame : seen ? Math.max(10, gap * 0.4) : G.rest.length || landDue() >= 0 ? 1 : LAND.frame - 1.5; // (a change is spread thin; if much waits, or only the start's finish does, a little more a frame; seen: drafts are on the screen, zoomed out)
  const till = () => (!G.fine ? Math.max(24, gap * 0.4) : G.jobs.length ? Math.max(ms, gap * 0.15) : ms); // (not G.fine: mere colors are in view, after a jump across a map not finished yet: a good part of the frame, till they are gone; jobs: what a player sees of a change is spread less thin, or a blast's crater came in pieces)
  let more = true; do { G.fine = !(shown && landMere() >= 0); more = landStep(); } while (more && performance.now() - t0 < till());
  if (!busy && G.at && !more && !G.bare.size && !G.later.size) landAheadPics();
  if (!more && LAND.pics && LAND.pics.size > 1 && ++LAND.idle > 120) { LAND.idle = 0; let px = 0; for (const M of LAND.pics.values()) px += M.px; if (px > LAND.hold * 1e6) landPicsNear(); } // (a look round the planet close up leaves a lot behind)
}
/**
 * The nearest block to be worked out again now, or -1. The changed piece lies over it and shows as it should (landOver), and tiles are changed one
 * after another (a mine, a road): so it's done once, when nothing has changed in it for LAND.quiet ms, or when many pieces lie over it.
 */
function landDue() {
  const G = R.land; if (!G.redo.size) return -1; const t = performance.now(); let best = -1, far = 1e9;
  for (const id of G.redo) { if (G.due.get(id) > t && (G.over.get(id) || []).length < LAND.pile) continue; const d = landAway(id % 4096, id >> 12); if (d < far) { far = d; best = id; } } return best;
}
/** All of it at once (for a picture of the map, or a check). */
function landSettle() { const G = R.land; if (G && G.of === S && R.mapCtx) { G.due.clear(); while (landStep()); } }
/** One step of the work that waits; false when there is none. */
function landStep() {
  const G = R.land, near = (Q, k = 1) => { let best = -1, far = 1e9; for (const id of Q) { const d = landAway(id % 4096 * k, (id >> 12) * k); if (d < far) { far = d; best = id; } } return best; }, next = (Q, k) => { const id = near(Q, k); Q.delete(id); return id; };
  const last = (id) => { if (landWarm(id)) return true; if (!G.blocks.has(id)) { landMaking(id); return true; } const i = id % 4096 * 8, j = (id >> 12) * 8; G.later.delete(id); landOn(R.mapCtx, [i, j, Math.min(G.W, i + 8), Math.min(G.H, j + 8)]); G.dim.add(id); return true; }; // (a drafted block takes its finished form)
  if (G.jobs.length) {
    const J = G.jobs[0];
    if (J.make) { const B = landAhead('making2', J, J.make); if (!B) return true; landOver(J.make, B); J.make = null; if (!J.paint) { G.jobs.shift(); return true; } }
    const ch = landSharp(J.paint, true).find((c) => !J.done.has(c)); // (made at once with the map's when no sharp chunk is in view)
    if (ch) { landOn(ch.ctx, J.paint, ch); J.done.add(ch); return true; }
    G.jobs.shift(); if (J.id !== undefined) { // (landMany's: one asked for before, and not begun, takes this one in)
      G.cells.delete(J.id); const o = G.rest.find((q) => q.id === J.id && !q.map); if (o) { const p = o.paint, P = J.paint; for (const k of [0, 1]) p[k] = Math.min(p[k], P[k]); for (const k of [2, 3]) p[k] = Math.max(p[k], P[k]); o.done = new Set([...o.done].filter((c) => J.done.has(c))); return true; }
    }
    if (landSharp(null, true).length) G.rest.push(J); else { landOn(R.mapCtx, J.paint); J.map = 1; G.rest.push(J); } return true;
  }
  if (G.turn.size) {
    if (G.sea !== null) { G.sea = null; G.shores.clear(); }
    const id = next(G.turn), i = id % 4096 * 8, j = (id >> 12) * 8, P = [i, j, Math.min(G.W, i + 8), Math.min(G.H, j + 8)], on = landSharp(P, true); for (const ch of on) landOn(ch.ctx, P, ch); if (!on.length) landOn(R.mapCtx, P); G.rest.push({ paint: P, done: new Set(on), map: on.length ? 0 : 1, glow: 0 }); return true;
  }
  if (G.stale.size) { const id = G.stale.values().next().value; G.stale.delete(id); G.shores.delete(id); if (id % 4096 * 8 < G.W && (id >> 12) * 8 < G.H && G.blocks.has(id)) landShore(id % 4096, id >> 12); return true; }
  if (G.rest.length) {
    const J = G.rest[0], P = J.paint; MM.dirty = true;
    if (!J.map) { J.map = 1; landOn(R.mapCtx, P); return true; }
    if (!J.glow) { J.glow = 1; if (R.glowMap) glowTiles(P[0], P[1], P[2] - 1, P[3] - 1); return true; }
    if (J.glow === 1) { J.glow = 2; if (typeof duskSilTiles === 'function') duskSilTiles(P[0], P[1], P[2] - 1, P[3] - 1); return true; }
    const ch = landSharp(P).find((c) => !J.done.has(c)); if (ch) { landOn(ch.ctx, P, ch); J.done.add(ch); return true; }
    G.rest.shift(); return true;
  }
  if (G.bare.size && G.fine && G.later.size) { const id = near(G.later); if (!G.bare.has(id)) return last(id); } // (no mere colors in view: the drafts there come before what is bare further off)
  if (G.bare.size) { let id = G.fine ? -1 : landMere(); if (id < 0) id = near(G.bare, LAND.piece / 8); if (!landWarm(id) && (!G.fine || landFine(id))) landPiece(id); return true; }
  if (G.making) { landMaking(G.making.id); return true; }
  if (G.redo.size) { const id = landDue(); if (id >= 0) { landMaking(id); return true; } }
  if (G.dim.size) { const id = next(G.dim), i = id % 4096 * 8, j = (id >> 12) * 8; if (R.glowMap) glowTiles(i, j, Math.min(G.W, i + 8) - 1, Math.min(G.H, j + 8) - 1); if (!G.dim.size && !G.later.size) landPicsNear(); return true; }
  if (G.later.size) return last(near(G.later));
  return false;
}
/** Tile (i, j) changed, though not the land's shape: it is painted at once where a player sees it, and everywhere else over the next frames. False where this isn't the land in hand (repaintTile). */
function landTouch(i, j) {
  const G = R.land; if (G.of !== S || !R.mapCtx) return false;
  if (G.rest.length > 60 || landEdgy(i, j)) { landMany([tIdx(i, j)]); return true; }
  const P = [Math.max(0, i - 1), Math.max(0, j - 1), Math.min(G.W, i + 2), Math.min(G.H, j + 2)], on = landSharp(P, true); for (const ch of on) redrawAround(ch.ctx, i, j); const map = !landSharp(null, true).length; if (map) redrawAround(R.mapCtx, i, j);
  const J = G.rest[G.rest.length - 1]; if (J && J.at === S.tick && J.map === (map ? 1 : 0) && !J.glow && Math.abs(J.paint[0] - P[0]) < 3 && Math.abs(J.paint[1] - P[1]) < 3 && G.rest.length > 1) { const p = J.paint; for (const k of [0, 1]) p[k] = Math.min(p[k], P[k]); for (const k of [2, 3]) p[k] = Math.max(p[k], P[k]); for (const c of J.done) if (!on.includes(c)) J.done.delete(c); if ((p[2] - p[0]) * (p[3] - p[1]) <= 40) return true; }
  G.rest.push({ paint: P, done: new Set(on), map: map ? 1 : 0, glow: 0, at: S.tick }); return true;
}
/** Does tile (i, j)'s change show more than a tile away: ground a game changed (landPatches), by rock, water or a ramp? */
function landEdgy(i, j) { if (!(S.shift || S.soil || S.wet || S.green || S.burnt)) return false; for (let b = Math.max(0, j - 1); b <= Math.min(R.land.H - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(R.land.W - 1, i + 1); a++) { const t = tIdx(a, b); if (S.terrain[t] !== T_GROUND || S.ramp[t]) return true; } return false; }
/** Many tiles changed at once, though not the land's shape (an Engine's rain spreading, a battle's scars): painted over the next frames, 4 x 4 tiles at a time, those in view first; what's asked for twice while it waits is painted once. */
function landMany(tiles) {
  const G = R.land, C = G.cells, n = S.shift || S.soil || S.wet || S.green || S.burnt ? 2 : 1;
  for (const t of tiles) {
    const i = t % G.W, j = (t / G.W) | 0, id = (j >> 2) * 4096 + (i >> 2), P = [Math.max(0, i - n), Math.max(0, j - n), Math.min(G.W, i + n + 1), Math.min(G.H, j + n + 1)]; if (j >= G.H) { repaintTile(t); continue; } let J = C.get(id); // (below ground: painted at once)
    if (!J) { C.set(id, J = { id, paint: P, done: new Set(), map: 0, glow: 0 }); G.jobs.push(J); continue; }
    const p = J.paint; if (P[0] >= p[0] && P[1] >= p[1] && P[2] <= p[2] && P[3] <= p[3] && !J.done.size) continue; for (const k of [0, 1]) p[k] = Math.min(p[k], P[k]); for (const k of [2, 3]) p[k] = Math.max(p[k], P[k]); J.done.clear();
  }
}
/** The sharp chunks that show any of tiles P ([i0, j0, i1, j1], i1 and j1 not included; null: any at all): all there are, or those in view alone; with them those being made to take their places (landRenew, js/land-ready.js). */
function landSharp(P, view) { const L = []; if (R.hd && (!view || hdLevel(R.cam.z))) for (const ch of R.hd.chunks.values()) if (ch.c.width && ch.j0 < R.land.H && (!view || ch.used === R.hd.frame) && (!P || (P[2] > ch.i0 && P[0] < ch.i0 + HD_CHUNK && P[3] > ch.j0 && P[1] < ch.j0 + HD_CHUNK))) L.push(ch); if (LANDR.job && P && (!view || L.length)) for (const ch of LANDR.job.made.values()) if (P[2] > ch.i0 && P[0] < ch.i0 + HD_CHUNK && P[3] > ch.j0 && P[1] < ch.j0 + HD_CHUNK) L.push(ch); return L; }
/** Paint tiles P again as they stand, on one bake (a sharp chunk's: no more than it shows). */
function landOn(ctx, P, ch) {
  const G = R.land, [i0, j0, i1, j1] = ch ? [Math.max(P[0], ch.i0), Math.max(P[1], ch.j0), Math.min(P[2], ch.i0 + HD_CHUNK), Math.min(P[3], ch.j0 + HD_CHUNK)] : P, m = R.mapCtx;
  if (ctx === m && G.bare.size) { // (what isn't painted yet will be, whole, as it is then)
    const n = LAND.piece; let some = 0; for (let b = Math.floor(j0 / n); b * n < j1 && !some; b++) for (let a = Math.floor(i0 / n); a * n < i1; a++) if (!G.bare.has(b * 4096 + a)) { some = 1; break; }
    if (!some) return;
  }
  R.mapCtx = ctx; try { redrawRegion(i0, j0, i1 - 1, j1 - 1, true); } finally { R.mapCtx = m; }
}
/** One step (landSteps) of what job `key` needs worked out, tiles r, in its own set of arrays (slot: G's making, blocks; making2, changed pieces); the finished thing when it's done, else null. */
function landAhead(slot, key, r) {
  const G = R.land; let M = G[slot]; if (!M || M.id !== key) M = G[slot] = { id: key, it: landSteps(...r) };
  const f = LAND.F; LAND.F = LAND[slot]; let v; try { v = M.it.next(); } finally { LAND[slot] = LAND.F; LAND.F = f; }
  if (!v.done) return null; G[slot] = null; return v.value;
}
/** Seen close up: the large pictures of the looks in view, and of one the view is nearing, are made one at a time before they're wanted. True when it made one. */
function landAheadPics() {
  const G = R.land, z = R.cam.z, px = hdLevel(z), W = G.ahead || (G.ahead = { at: '', px: 0, had: new Map() }); if (!px) return false;
  const key = `${R.cam.x >> 2},${R.cam.y >> 2},${px}`;
  if (W.at !== key) {
    W.at = key; if (W.px !== px) { W.px = px; W.had.clear(); }
    const on = new Set(), rx = R.w / z / 2 + 10, ry = R.h / z / 2 + 8, i1 = Math.min(G.W - 1, R.cam.x + rx), j1 = Math.min(G.H - 1, R.cam.y + ry);
    for (let j = Math.max(0, R.cam.y - ry) | 0; j <= j1; j += 2) for (let i = Math.max(0, R.cam.x - rx) | 0; i <= i1; i += 2) on.add(G.at ? G.at[j * G.W + i] : 0);
    for (const l of W.had.keys()) if (!on.has(l)) W.had.delete(l);
    for (const l of on) if (!W.had.has(l)) W.had.set(l, 0);
  }
  for (const [l, n] of W.had) {
    if (n > 31) continue;
    const at = [G.b, G.L, G.reg]; landUse(l); let k = n, made = false;
    while (k < 32 && !made) { const had = landMade(G.b); if (k === 0) landGround(px); else if (k === 1) landScaled('rock', 8 * px, 8 * px); else if (k < 6) { landCliff(px, k - 2); if (k < 5) landSlab(px, k - 2); } else if (k === 6) landScaled('bits', px * 5, px * 2.5); else landBedAhead(k - 7, px); k++; made = landMade(G.b) > had; }
    [G.b, G.L, G.reg] = at; W.had.set(l, k); if (made) return true;
  }
  return false;
}
/** Before piece `id` is painted (landPiece): one of the pictures its looks are painted with, a few ms each (all of Ithaca I's together take a second). False when they're all there. */
function landWarm(id) {
  const G = R.land, W = G.warm || (G.warm = G.looks.map(() => 0)), n = LAND.piece, on = new Set(); if (W.every((k) => k > 32)) return false; // (W: how many each look has)
  for (let j = (id >> 12) * n; j < Math.min(G.H, (id >> 12) * n + n); j++) for (let i = id % 4096 * n; i < Math.min(G.W, id % 4096 * n + n); i++) if (G.at) { const t = j * G.W + i; on.add(G.at[t]); if (G.mx[t]) on.add(G.ot[t]); } else on.add(0);
  for (const l of on) while (W[l] < 33) {
    const k = W[l]++, at = [G.b, G.L, G.reg]; landUse(l); const had = landMade(G.b);
    if (k === 0) landGround(32); else if (k === 1) landScaled('rock', 256, 256); else if (k < 6) { landCliff(32, k - 2); if (k < 5) landSlab(32, k - 2); } else if (k === 6) landScaled('bits', 160, 80); else if (k === 7) { if (G.any & 1 << O_WATER) landWater(32); } else landBedAhead(k - 8, 32);
    [G.b, G.L, G.reg] = at; if (landMade(G.looks[l].b) > had) return true;
  }
  return false;
}
/** One step towards block `id` (or whichever is begun: that is finished first). True once `id` is there. */
function landMaking(id) {
  const G = R.land, k = G.making ? G.making.id : id, a = k % 4096, b = k >> 12, B = landAhead('making', k, [a * 8, b * 8, Math.min(G.W, a * 8 + 8), Math.min(G.H, b * 8 + 8)]);
  if (B) landKeep(k, B); return !!B && k === id;
}
/** Is chunk (a, b)'s ground worked out? If not it is worked on till `till` (performance.now): the chunk waits, and what there is of it is shown meanwhile. */
function landReady(a, b, till) { const G = R.land, id = b * 4096 + a; if (!G || G.of !== S || a * 8 >= G.W || b * 8 >= G.H) return true; while (!G.blocks.has(id)) { if (performance.now() > till) return false; landMaking(id); } return true; }
/** Block `id` is worked out, as the land is now: B. */
function landKeep(id, B) {
  const G = R.land, was = G.blocks.get(id); if (was) { landFree(was); G.blocks.delete(id); }
  if (G.blocks.size >= LAND.keep) for (const [k, o] of G.blocks) if (!G.over.has(k) && !G.redo.has(k)) { landEdge(k, o); landFree(o); G.blocks.delete(k); break; }
  G.blocks.set(id, B); if (G.redo.delete(id)) { G.due.delete(id); G.over.delete(id); G.caves = G.firm = null; if (G.shores.has(id)) G.stale.add(id); if (G.any & 1 << O_LAVA && (B.flow || was && was.flow) && !(was && was.flowed === B.flowed)) R.lavaRndVer = (R.lavaRndVer || 0) + 1; } // (the living lava takes its shape again: js/fx.js)
}
/** Block `id`'s outline (landFirmPath's), kept without the block: from the draft that is painted till it's worked out, and once it is let go. */
function landEdge(id, B) { const G = R.land; G.edge.set(id, { firm: B.firm, dry: B.dry }); G.edges++; }
function landFree(o) { for (const c of [o.gloom, o.fray, ...o.looks.flatMap((l) => [l.light, l.mask, ...(l.tide || [])]), ...(o.ramps || []).flatMap((r) => r.dark)]) if (c) c.width = 0; }
/** Lay the changed piece B of tiles r over the blocks it lies in, till they're worked out again. */
function landOver(r, B) {
  const G = R.land, p = { i0: r[0], j0: r[1], i1: r[2], j1: r[3], B };
  for (let b = r[1] >> 3; b * 8 < r[3]; b++) for (let a = r[0] >> 3; a * 8 < r[2]; a++) { const id = b * 4096 + a, O = (G.over.get(id) || []).filter((o) => o.i0 < p.i0 || o.j0 < p.j0 || o.i1 > p.i1 || o.j1 > p.j1); if (!G.blocks.has(id)) continue; O.push(p); G.over.set(id, O); }
}
/** One tile's ground, where it isn't painted yet (in place of paintGround). Its fertile soil is always in it. */
function landTile(ctx, i, j) { if (!ctx.landDone && !ctx.over) { landBake(ctx, i, j, i, j); ctx.landDone = false; } return !R.void || !landDeck(tIdx(i, j)); }
/** What block (a, b) of 8 x 8 tiles is painted from: worked out once and kept (it changes only with the land: landChanged). */
function landBlock(a, b) {
  const G = R.land, id = b * 4096 + a; let B = G.blocks.get(id);
  if (!B) { if (G.making && G.making.id === id) G.making = null; landKeep(id, B = landMake(a * 8, b * 8, Math.min(G.W, a * 8 + 8), Math.min(G.H, b * 8 + 8))); }
  return B;
}
/**
 * The outlines, light and cliffs of tiles i0..i1 x j0..j1 (i1, j1 not included), whatever size they're painted at:
 * one     the kind all of it is (landKind), as far as anything reaches; else -2
 * looks   the looks its tiles wear: each { n: which, light: the light's picture, mask: where it shows (all but the first) }
 * open    what lies open in it: each { o: which kind, clip: its outline among the other kinds, or null }; water: all that isn't land
 * land, crag, levels, bare, shore    the outlines: of the land, of rock, of each level, of all but rock; the shorelines
 * faces, lit, dim    its cliffs (landFaces); flow: how far into the lava each point lies (landFlow)
 */
function landMake(i0, j0, i1, j1) { const it = landSteps(i0, j0, i1, j1); let v; do v = it.next(); while (!v.done); return v.value; }
/** (landMake, in steps of a few milliseconds each: what waits is worked out one step after another over the next frames, landLater.) */
function* landSteps(i0, j0, i1, j1) {
  const G = R.land, seen = [], rough = LAND.Q < 16, q0 = 1 / LAND.Q;
  let one = -1, e0 = 99, e1 = 0;
  for (let j = Math.max(0, j0 - 4); j < Math.min(G.H, j1 + 2); j++) for (let i = Math.max(0, i0 - 4); i < Math.min(G.W, i1 + 2); i++) { const t = j * G.W + i, v = landKind(t), e = S.elev[t]; if (one === -1) one = v; else if (v !== one) one = -2; if (e < e0) e0 = e; if (e > e1) e1 = e; if (G.at) { const q = i >= i0 - 1 && i <= i1 && j >= j0 - 1 && j <= j1 ? 2 : 1; seen[G.at[t]] |= q; if (G.mx[t]) seen[G.ot[t]] |= q; } }
  const looks = [], all = []; if (G.at) seen.forEach((v, n) => { all.push(n); if (v & 2) looks.push({ n }); }); else looks.push({ n: 0 }); // (all: those further round it too, whose cliffs may hang into it)
  const o1 = one === 0 ? O_WATER : one >= 20 ? one - 20 : 0;
  const plain = (looks) => ({ one, looks, x: i0, y: j0, q: q0, draft: rough, open: o1 ? [{ o: o1, clip: null }] : [], dry: one >= 2 && one < 20, rock: one === 1, hi: one > 1 && one < 20 ? one - 2 : 0, flow: o1 === O_LAVA ? 1 : null, flowed: o1 === O_LAVA ? 1 : 0 }), cross = o1 === O_LAVA && landFordBox(i0, j0, i1, j1); if (one >= 0 && looks.length < 2 && !cross) return plain(looks); // (all of a kind as far as anything reaches)
  // (a drop of three levels or more hangs further down and throws a longer shade; a chasm's sides go down the furthest)
  let far = e1 - e0 >= 2 ? 1 : 0; if (!far && G.any & 1 << O_CHASM) for (let j = Math.max(0, j0 - 2); j < Math.min(G.H, j1 + 1) && !far; j++) for (let i = Math.max(0, i0 - 1); i < Math.min(G.W, i1 + 1); i++) if (S.terrain[j * G.W + i] === T_CHASM) { far = 1; break; }
  const A = yield* landField(i0 - LAND.side - 2 * far, j0 - LAND.up - far, i1 + LAND.down + far, j1 + LAND.down + far), cuts = {}; yield;
  for (const mk of A.masks) if (mk.any && !mk.all) cuts[mk.id] = landCut(A, mk.id);
  yield;
  const but = (c) => { const P = new Path2D(); P.rect(A.i0 - 1, A.j0 - 1, A.w + 2, A.h + 2); if (c) P.addPath(c.path); return P; }; // (all but what lies inside: filled 'evenodd')
  const B = { one, looks, x: i0, y: j0, q: q0, draft: rough, open: [], dry: A.dry, rock: A.rock, hi: A.hi, levels: [], water: cuts[0] ? but(cuts[0]) : null, land: cuts[0] ? cuts[0].path : null, bare: cuts[7] ? but(cuts[7]) : null, shore: cuts[0] ? cuts[0].lines : null, coast: null, pools: null, crag: cuts[7] ? cuts[7].path : null, flat: null, flow: null };
  for (let o = O_WATER; o <= O_FLAT; o++) if (A.open & 1 << o) B.open.push({ o, clip: cuts[8 + o] ? cuts[8 + o].path : null });
  if (A.ponds.length && cuts[0]) { B.coast = new Path2D(); B.pools = new Path2D(); for (const l of cuts[0].lines) { const P = A.pd[clamp(Math.round((l[1] - A.j0) * LAND.Q), 0, A.m - 1) * A.n + clamp(Math.round((l[0] - A.i0) * LAND.Q), 0, A.n - 1)] < 0.2 ? B.pools : B.coast; for (let k = 0; k < l.length; k += 2) if (k) P.lineTo(l[k], l[k + 1]); else P.moveTo(l[0], l[1]); } } // (its shores without its ponds, and those alone: landMoon)
  if (cuts[8 + O_FLAT]) B.flat = cuts[8 + O_FLAT].lines;
  if (A.dry) for (const mk of A.masks) if (mk.e && !mk.all) B.levels.push({ e: mk.e, P: but(cuts[mk.id]), C: cuts[mk.id] ? cuts[mk.id].path : null });
  if (cuts[0]) B.firm = landCut(A, 0, [i0, j0, i1, j1]).path; // (the land in these tiles alone, closed at their sides: landFirmPath)
  if (looks.length > 1) { if (rough) landVeils(B, i0, j0, i1, j1); else landMasks(B, A, i0, j0, i1, j1); if (one >= 0 && B.looks.length < 2 && !cross) return plain(B.looks); }
  if (landRamps(A).size) { const G = R.land, at = [G.b, G.L, G.reg]; B.ways = [...A.ramps.values()].filter((r) => r.i >= i0 - 1 && r.i <= i1 && r.j >= j0 - 1 && r.j <= j1).map((r) => [r.i, r.j, r.e, r.d]); B.ramps = [...A.ramps.values()].filter((r) => r.i >= i0 && r.i < i1 && r.j >= j0 && r.j < j1); for (const r of B.ramps) r.dark = B.looks.map((l) => { landUse(l.n); return landClimb(r); }); [G.b, G.L, G.reg] = at; }
  yield; yield* landRelief(B, A, i0, j0, i1, j1);
  yield; yield* landFaces(B, A, cuts, i0, j0, i1, j1, all);
  if (A.open & 1 << O_LAVA && !rough) landFlow(B, A, i0, j0, i1, j1);
  return B;
}
/** A draft's masks (landMasks): a point a tile, enlarged. */
function landVeils(B, i0, j0, i1, j1) {
  const G = R.land, w = i1 - i0 + 3, h = j1 - j0 + 3, C = B.looks.map((l) => l.n), F = C.map(() => new Float32Array(w * h)), sum = new Float32Array(w * h);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) { const i = clamp(i0 + x - 1, 0, G.W - 1), j = clamp(j0 + y - 1, 0, G.H - 1), P = landMeet(i + 0.5, j + 0.5, G.cls[j * G.W + i], C); for (let z = 0; z < C.length; z++) F[z][o] = P[C[z]]; }
  B.looks.forEach((l, z) => {
    const c = landCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data; let x0 = 99, y0 = 99, x1 = -1, y1 = -1;
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) { const f = F[z][o], s = sum[o] += f; d[o * 4 + 3] = s > 0 ? 255 * smoothstep01(f / s) : 0; if (f > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    l.box = [i0 + x0 - 2, j0 + y0 - 2, i0 + x1 + 1, j0 + y1 + 1]; // (a tile more: enlarged, it runs over)
    if (z) { g.putImageData(im, 0, 0); l.mask = c; l.q = 1; } // (sample x stands in the middle of tile i0 + x - 1)
  });
}
/** Where each look shows in block B (landMeet), as a small picture's alpha for all but the first: how much of it is to be laid over those before it. A look that turns out not to show is left out. */
function landMasks(B, A, i0, j0, i1, j1) {
  const G = R.land, Q = LAND.Q, D = 2, w = (i1 - i0) * Q / D + 3, h = (j1 - j0) * Q / D + 3, k = A.F.k, C = B.looks.map((l) => l.n), N = w * h, F = C.map(() => new Float32Array(N)), top = C.map(() => 0);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) { // (sample x stands at i0 + (x - 1) * D / Q)
    const X = i0 + (x - 1) * D / Q, Y = j0 + (y - 1) * D / Q, v = k[clamp((Y - A.j0) * Q, 0, A.m - 1) * A.n + clamp((X - A.i0) * Q, 0, A.n - 1)], P = landMeet(X, Y, v === 1 || v === 2 ? v : 3 + (v ? v - 1 : O_WATER), C);
    for (let z = 0; z < C.length; z++) { const s = F[z][o] = P[C[z]]; if (s > top[z]) top[z] = s; }
  }
  const on = C.map((n, z) => z).filter((z) => top[z] > 0.02), V = A.F.f[8], sum = F[on[0]]; B.looks = on.map((z) => B.looks[z]);
  // (twice as fine as it was worked out, and broken up by the grain of the ground: leaves on the snow, sand among the grass, not a haze. Rock and water as they are)
  const [soft, grit] = landGrain(), W = (i1 - i0) * Q + 3, H = (j1 - j0) * Q + 3;
  on.forEach((z, a) => {
    if (!a) return; const l = B.looks[a], f = F[z], c = l.mask = landCanvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, on2 = new Float32Array(N), M = l.at = new Uint8Array(W * H), K = l.soil = new Uint8Array(W * H); // (at, soil: the same by number, and where it's ground: landGrains)
    for (let q = 0; q < N; q++) { const s = sum[q] += f[q]; on2[q] = s > 0 ? f[q] / s : 0; }
    for (let y = 0, o = 3; y < H; y++) { const gy = (y + 1) / D, r = Math.min(h - 2, gy | 0), fy = gy - r, Y = j0 * Q + y - 1; for (let x = 0; x < W; x++, o += 4) { // (sample x stands at i0 + (x - 1) / Q; the coarse one u at i0 + (u - 1) * D / Q)
      const gx = (x + 1) / D, u = Math.min(w - 2, gx | 0), fx = gx - u, p = r * w + u, z2 = y * W + x; let s = (on2[p] * (1 - fx) + on2[p + 1] * fx) * (1 - fy) + (on2[p + w] * (1 - fx) + on2[p + w + 1] * fx) * fy;
      if (s > 0.004 && s < 0.996 && !S.caves && k[clamp((j0 - A.j0) * Q + y - 1, 0, A.m - 1) * A.n + clamp((i0 - A.i0) * Q + x - 1, 0, A.n - 1)] === 2) { K[z2] = 1; const X = i0 * Q + x - 1, v = 0.62 * grit[(Y * 5 & 255) * 256 + (X * 5 & 255)] + 0.5 * soft[((Y * 7 + X) & 255) * 256 + ((X * 7 - Y) & 255)]; s = smoothstep01(clamp((s + 0.62 * v * Math.min(1, 6 * s * (1 - s)) - 0.5) / 0.42 + 0.5, 0, 1)); }
      M[z2] = d[o] = 255 * s + 0.5;
    } }
    g.putImageData(im, 0, 0);
    if (S.caves) { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) V[(j0 - A.j0) * Q * A.n + (y - 1) * D * A.n + (i0 - A.i0) * Q + (x - 1) * D] = f[y * w + x]; l.path = landCut(A, 8, [i0, j0, i1, j1]).path; } // (the same edge as a line, for the caves' light: landCaves)
  });
}
/**
 * Where look l of block B shows on tiles x0..x1 x y0..y1, for a sharp picture: four times as fine as its mask, which close up would be seen for
 * the blurry squares it is made of. The mask is read a little to one side and the other, by the finest grain, and cut sharper: crumbs of one
 * ground on the other. It has a border of one sample round it. (Made as it's painted, a border's blocks alone, and not kept.)
 */
function landGrains(B, l, x0, y0, x1, y1) {
  const Q = LAND.Q, F = LAND.grains, k = F / Q, W = (x1 - x0) * F + 2, H = (y1 - y0) * F + 2, n = l.mask.width, m = l.mask.height, A = l.at, K = l.soil, [, N] = landGrain(), g = landSheet(2, W, H), im = g.createImageData(W, H), d = im.data;
  const c0 = Math.floor((x0 - B.x) * Q) - 1, r0 = Math.floor((y0 - B.y) * Q) - 1, at = (r, c) => A[(r < 0 ? 0 : r >= m ? m - 1 : r) * n + (c < 0 ? 0 : c >= n ? n - 1 : c)];
  for (let r = r0; r * k < (y1 - B.y) * F + 1; r++) for (let c = c0; c * k < (x1 - B.x) * F + 1; c++) { // (one cell of the mask at a time, k x k points of the finer one: those of sample (c + 1, r + 1), which stands in their middle)
    const s0 = at(r + 1, c + 1); let same = true; for (let b = -1; b <= 3 && same; b++) for (let a = -1; a <= 3; a++) if (at(r + b, c + a) !== s0) { same = false; break; }
    if (same && !s0) continue;
    const X0 = (B.x * Q + c) * k, Y0 = (B.y * Q + r) * k, soil = K[clamp(r + 1, 0, m - 1) * n + clamp(c + 1, 0, n - 1)];
    for (let y = 0; y < k; y++) { const py = Y0 + y - y0 * F + 1; if (py < 0 || py >= H) continue; for (let x = 0; x < k; x++) {
      const px = X0 + x - x0 * F + 1; if (px < 0 || px >= W) continue; const o = (py * W + px) * 4 + 3; if (same) { d[o] = s0; continue; }
      const X = X0 + x, Y = Y0 + y, e = soil ? 1 : 0, u = c + 1 + (x + 0.5) / k + e * 1.1 * N[(Y & 255) * 256 + (X & 255)], v = r + 1 + (y + 0.5) / k + e * 1.1 * N[(X + 71 & 255) * 256 + (Y + 137 & 255)], a = Math.floor(u), b = Math.floor(v), fx = u - a, fy = v - b;
      let s = (at(b, a) * (1 - fx) + at(b, a + 1) * fx) * (1 - fy) + (at(b + 1, a) * (1 - fx) + at(b + 1, a + 1) * fx) * fy;
      if (e) s = 255 * smoothstep01(clamp((s / 255 - 0.5 + 0.16 * N[(Y * 3 + 19 & 255) * 256 + (X * 3 + 83 & 255)]) / 0.34 + 0.5, 0, 1));
      d[o] = s + 0.5;
    } }
  }
  g.putImageData(im, 0, 0); return g.canvas;
}
/** The station decks among tiles i0..i1 x j0..j1 and the hull under them, as they're painted without this look (js/orbital.js). */
function landDecks(ctx, i0, j0, i1, j1) {
  if (!R.orbital && !(R.vf && S.vf.st.some((r) => r.x1 >= i0 && r.x0 < i1 && r.y1 + 2 >= j0 && r.y0 < j1))) return;
  ctx.save(); ctx.scale(1 / TP, 1 / TP);
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const t = tIdx(i, j); if (S.terrain[t] === T_CHASM) { if (R.orbital || vfStationAt(i, j - 1) || vfStationAt(i, j - 2)) orbVoidPaint(ctx, i, j, i * TP, j * TP); } else if (landDeck(t)) orbDeckPaint(ctx, i, j, i * TP, j * TP, t); }
  spRubble(ctx, i0, j0, i1, j1);
  ctx.restore();
}
/** Rock adrift in space (The Ring, The Void Fleet): what lies past its rim is cleared to the sky behind, and its underside goes down into the dark below it, thinning out to nothing. */
function landAdrift(ctx, B, i0, j0, i1, j1, px) {
  const w = i1 - i0, h = j1 - j0, k = ctx.hdScale || 1, u = TP * k;
  ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fill(B.water, 'evenodd'); ctx.restore();
  if (SPACE_NEW.keel) { // (its shoulders: broken rock in the sun along its upper left; the lower right turns from the light, softly: that shade is drawn small and laid on large)
    const on = (g, a, W, H, x, y, X, Y) => { ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = a; ctx.imageSmoothingEnabled = true; ctx.drawImage(g.canvas, 0, 0, W, H, x, y, X, Y); ctx.restore(); };
    const s = 6, g0 = landSheet(1, (w + 4) * s, (h + 4) * s); g0.fillStyle = `rgba(${R.land.L.shade.join()},0.17)`; for (const v of [0.12, 0.26, 0.42, 0.6]) { g0.setTransform(s, 0, 0, s, (2 - i0 - v) * s, (2 - j0 - v * 0.94) * s); g0.fill(B.water, 'evenodd'); } on(g0, 1, (w + 4) * s, (h + 4) * s, i0 - 2, j0 - 2, w + 4, h + 4);
    for (const [a, v] of [[0.6, 0.25], [0.85, 0.13]]) {
      const g = landSheet(1, w * u, h * u); g.setTransform(u, 0, 0, u, (v - i0) * u, (v * 0.9 - j0) * u); g.fill(B.water, 'evenodd'); g.setTransform(u, 0, 0, u, -i0 * u, -j0 * u); g.globalCompositeOperation = 'source-in'; landTiles(g, landScaled('rock', 8 * px, 8 * px), 8, i0, j0, i1, j1);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(${R.land.L.sun.join()},0.42)`; g.fillRect(i0, j0, w, h); on(g, a, w * u, h * u, i0, j0, w, h);
    }
  }
  if (B.faces && B.gloom && B.faces.some((p) => p.pd)) {
    const g = landSheet(1, w * u, h * u), c = g.canvas, q = B.q; g.setTransform(u, 0, 0, u, -i0 * u, -j0 * u);
    for (const p of B.faces) if (p.pd) landSlice(g, p, 0, p.row, LAND.rim, p.H, p.lit, p.n, px, i0, j0, i1, j1);
    g.imageSmoothingEnabled = true; const over = (op, m) => { g.globalCompositeOperation = op; g.drawImage(m, 0.5, 0.5, m.width - 1, m.height - 1, B.x - q, B.y - q, (m.width - 1) * q, (m.height - 1) * q); };
    over('source-atop', B.gloom); over('destination-out', B.fray);
    ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.drawImage(c, 0, 0, w * u, h * u, i0, j0, w, h); ctx.restore();
  }
  landDecks(ctx, i0, j0, i1, j1);
}
const _landAt = [0, 0, 1];
/** Paint tiles i0..i1 x j0..j1 (i1, j1 not included), all within block B: everything under the roads, deposits and plants. */
function landPaint(ctx, B, i0, j0, i1, j1) {
  const G = R.land, k = ctx.hdScale || 1, px = landPx(k), w = i1 - i0, h = j1 - j0;
  const each = (m, f) => { for (let j = Math.max(0, j0 - m); j < Math.min(G.H, j1 + m); j++) for (let i = Math.max(0, i0 - m); i < Math.min(G.W, i1 + m); i++) { const t = tIdx(i, j); if (S.ramp[t] && S.terrain[t] === T_GROUND) { landUseAt(t); f(ctx, i, j, px); } } };
  ctx.save(); ctx.scale(TP, TP);
  ctx.beginPath(); ctx.rect(i0, j0, w, h); ctx.clip();
  if (G.void) { ctx.clearRect(i0, j0, w, h); if (G.deck || B.one === 20 + O_CHASM) landDecks(ctx, i0, j0, i1, j1); if (B.one === 20 + O_CHASM) { ctx.restore(); return; } }
  // Each look's ground in turn, all but the first on a sheet of its own, laid down where it shows.
  for (const l of B.looks) {
    const b = l.box, x0 = b ? Math.max(i0, b[0]) : i0, y0 = b ? Math.max(j0, b[1]) : j0, x1 = b ? Math.min(i1, b[2]) : i1, y1 = b ? Math.min(j1, b[3]) : j1; if (x0 >= x1 || y0 >= y1) continue; // (box: the tiles it shows on)
    landUse(l.n);
    if (l === B.looks[0]) { if (b) { ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); } landUnder(ctx, B, l, x0, y0, x1, y1, px); if (b) ctx.restore(); continue; }
    const u = TP * k, W = (x1 - x0) * u, H = (y1 - y0) * u, g = landSheet(0, W, H), c = g.canvas;
    g.hdScale = k; g.setTransform(u, 0, 0, u, -x0 * u, -y0 * u);
    g.save(); g.beginPath(); if (l.clip) g.clip(l.clip); landUnder(g, B, l, x0, y0, x1, y1, px); g.restore();
    if (l.at && px >= LAND.grains && !S.caves) { const F = LAND.grains, m = landGrains(B, l, x0, y0, x1, y1), w1 = (x1 - x0) * F + 2, h1 = (y1 - y0) * F + 2; g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.drawImage(m, 0, 0, w1, h1, x0 - 1 / F, y0 - 1 / F, w1 / F, h1 / F); }
    else if (l.mask) { const q = l.q || B.q, o = l.q ? 0.5 : 0, m = l.mask; g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.drawImage(m, 0.5, 0.5, m.width - 1, m.height - 1, B.x - q + o, B.y - q + o, (m.width - 1) * q, (m.height - 1) * q); }
    ctx.drawImage(c, 0, 0, W, H, x0, y0, x1 - x0, y1 - y0);
  }
  if (G.void && !G.deck && B.water) landAdrift(ctx, B, i0, j0, i1, j1, px);
  each(B.rough ? 0 : 1, landRamp);
  if (B.faces) landHang(ctx, B, px, i0, j0, i1, j1);
  if (B.dry && B.one !== 1 && !B.draft) landBits(ctx, i0, j0, i1, j1, px);
  if (S.hollow) landDecor(ctx, B, i0, j0, i1, j1, false);
  landUse(0);
  ctx.restore();
}
/** An empty sheet to paint on, at least w x h pixels (which: two may be in hand at once). One of each size is kept: a sheet much larger than what's painted costs time. */
function landSheet(which, w, h) {
  const n = 2 ** Math.ceil(Math.log2(Math.max(64, w, h))), all = LAND.sheets || (LAND.sheets = new Map()), id = which * 65536 + n; let g = all.get(id); if (!g) all.set(id, g = landCanvas(n, n).getContext('2d'));
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, Math.ceil(w) + 1, Math.ceil(h) + 1); return g;
}
/** What lies under the ramps and the cliffs in look l (now in hand): the ground with its levels and soil, what lies open, the crags, and the light on it all. */
function landUnder(ctx, B, l, i0, j0, i1, j1, px) {
  const G = R.land, L = G.L, w = i1 - i0, h = j1 - j0;
  if (B.dry && B.one !== 1 && !G.deck) {
    landTiles(ctx, landGround(px), 16, i0, j0, i1, j1);
    if (!B.draft) landVary(ctx, i0, j0, i1, j1);
    if (S.shift || S.tform) landShifts(ctx, i0, j0, i1, j1, px);
    landBeds(ctx, B, i0, j0, i1, j1, px);
    // Each level under the top one is a step darker (so a level always has the same colour, whatever is beside it).
    if (landDark(B.hi)) { ctx.fillStyle = `rgba(${L.dark},${landDark(B.hi)})`; ctx.fillRect(i0, j0, w, h); }
    if (B.levels) {
      for (const v of B.levels) {
        const on = B.ramps ? B.ramps.filter((r) => r.e + 1 === v.e && r.i >= i0 && r.i < i1 && r.j >= j0 && r.j < j1) : []; ctx.fillStyle = `rgba(${L.dark},${landDim(v.e)})`;
        if (!on.length) { ctx.fill(v.P, 'evenodd'); continue; } // (a ramp goes over from one level to the next: landClimb)
        const but = new Path2D(); but.rect(i0 - 1, j0 - 1, w + 2, h + 2); for (const r of on) but.rect(r.i, r.j, 1, 1);
        ctx.save(); ctx.clip(but, 'evenodd'); ctx.fill(v.P, 'evenodd'); ctx.restore();
        ctx.imageSmoothingEnabled = true; for (const r of on) { const c = r.dark[B.looks.indexOf(l)]; ctx.drawImage(c, 0.5, 0.5, c.width - 1, c.height - 1, r.i, r.j, 1, 1); }
      }
    }
    if (S.fert && !landSoil(ctx, B, i0, j0, i1, j1, px)) { const own = R.biome; R.biome = G.b; ctx.save(); ctx.scale(1 / TP, 1 / TP); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (S.terrain[tIdx(i, j)] !== T_ROCK && fertNear(i, j) && !(G.void && landDeck(tIdx(i, j)))) paintFertile(ctx, i, j, i * TP, j * TP, tIdx(i, j), null, 0); ctx.restore(); R.biome = own; }
    if (R.meadow) landMeadow(ctx, B, i0, j0, i1, j1, px);
    if (S.green || S.soil || S.wet || S.rsvBank || S.burnt) landGrown(ctx, i0, j0, i1, j1, px);
    if (landScarred()) landScars(ctx, i0, j0, i1, j1, px);
  }
  if (!G.void) for (const v of B.open) {
    ctx.save(); if (B.water) ctx.clip(B.water, 'evenodd'); if (v.clip && v !== B.open[0]) ctx.clip(v.clip); // (the first runs on under the rest)
    if (v.o === O_WATER) {
      landTiles(ctx, landWater(px), 4, i0, j0, i1, j1);
      if (S.ford) landFords(ctx, i0, j0, i1, j1, px);
      if (B.one === 0 && !l.light) { ctx.fillStyle = `rgba(${L.abyss.join()},${L.abyssA})`; ctx.fillRect(i0, j0, w, h); } // (elsewhere it's in the light's picture)
    } else if (v.o === O_LAVA) { landLava(ctx, B, i0, j0, i1, j1, px); if (S.ford && !B.draft) landFords(ctx, i0, j0, i1, j1, px); }
    else if (v.o === O_CHASM) landTiles(ctx, landDeep(px), 8, i0, j0, i1, j1);
    else landFlat(ctx, B, i0, j0, i1, j1, px);
    ctx.restore();
  }
  if (B.rock) { ctx.save(); if (B.crag) ctx.clip(B.crag); landRock(ctx, px, i0, j0, i1, j1); ctx.restore(); }
  if (l.light) {
    const q = B.q, c = l.light; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; if (l.tide) { const e = l.tide[landUp(i0, j0, i1, j1) > 0 ? 1 : 0]; ctx.drawImage(e, 0.5, 0.5, e.width - 1, e.height - 1, B.x - q, B.y - q, (e.width - 1) * q, (e.height - 1) * q); } if (G.deck) ctx.globalCompositeOperation = 'source-atop'; // (a crag's shade falls on its deck, not on the sky)
    ctx.drawImage(c, 0.5, 0.5, c.width - 1, c.height - 1, B.x - q, B.y - q, (c.width - 1) * q, (c.height - 1) * q); // (sample x stands at tile B.x + (x - 1) / Q)
    ctx.globalCompositeOperation = 'source-over';
  }
  if (B.dry && B.one !== 1 && !G.deck) landSeeps(ctx, i0, j0, i1, j1); // (over the light: dust and a slope's pale side would turn the oil grey)
}
/** Does the scarred ground of a war lie in the land's own picture (js/land-scar.js), so that light, cliffs and ramps come on top of it? */
function landScarred() { return !!(S.crater && S.ash && R.land && !R.land.deck && R.biome !== 'seafloor'); }
/** The scars of tiles i0..i1 x j0..j1 (landScarGround, js/land-scar.js), as far as the drawn ground goes, not the tiles: the ash runs on to a shore's and a crag's outline, a crater is whole. */
function landScars(ctx, i0, j0, i1, j1, px) {
  const G = R.land, L = [], C = [], spots = []; let any = 0;
  for (let j = Math.max(0, j0 - 3); j < Math.min(G.H, j1 + 3) && !any; j++) for (let i = Math.max(0, i0 - 3); i < Math.min(G.W, i1 + 3); i++) if (S.ash[j * G.W + i] || S.crater[j * G.W + i]) { any = 1; break; }
  if (!any) return;
  for (let j = Math.max(0, j0 - 2); j < Math.min(G.H, j1 + 2); j++) for (let i = Math.max(0, i0 - 2); i < Math.min(G.W, i1 + 2); i++) if (S.crater[tIdx(i, j)] >> 4) C.push(tIdx(i, j)); // (the largest throws its earth a tile and a half)
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const t = tIdx(i, j); if (!scarPainted(t)) continue; L.push([i, j, t]); if (S.crater[t] & 15 && !S.ramp[t]) spots.push([i, j, t]); }
  ctx.save(); ctx.beginPath(); ctx.rect(i0, j0, i1 - i0, j1 - j0); ctx.clip(); landScarGround(ctx, i0, j0, i1, j1, px); ctx.scale(1 / TP, 1 / TP); const hole = landScarArt('scar-hole'), bowl = landScarArt('scar-crater');
  for (const [i, j, t] of spots) scarHoles(ctx, i, j, i * TP, j * TP, S.crater[t] & 15, hole);
  for (const t of C) { const c = scarCrater(t); scarBigCrater(ctx, c.x * TP, c.y * TP, c.r * TP, t, bowl); }
  if (typeof warHeal === 'function') for (const [i, j, t] of L) { const h = warHeal(t); if (h) paintScarHeal(ctx, i, j, i * TP, j * TP, t, h); }
  ctx.restore();
}
/* ---- ground a game changes: a biome shift, soil, wet ground, an Atmosphere Engine's green, burnt fields */

/**
 * Patches grown over tiles i0..i1 x j0..j1, never in squares: of(t) says how much of it tile t has (0 .. 1), and it's blended between the tiles'
 * middles with an edge that wanders (fertMask, with E: how far, how fine and how soft). Rock, water and ramps count as what lies beside them, so a
 * patch runs right up to their drawn edges. draw(g, i, j, t) paints one tile of it, TP a side from 0, 0.
 */
function landPatches(ctx, i0, j0, i1, j1, px, E, of, draw) {
  const G = R.land, W = G.W, F = LAND.near || (LAND.near = new Float32Array(9)), open = (t) => S.terrain[t] === T_GROUND && !S.ramp[t]; let g = null;
  const at = (i, j) => {
    i = clamp(i, 0, W - 1); j = clamp(j, 0, G.H - 1); const t = j * W + i; if (open(t)) return of(t); let v = 0;
    for (let b = Math.max(0, j - 1); b <= Math.min(G.H - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(W - 1, i + 1); a++) if (open(b * W + a)) v = Math.max(v, of(b * W + a)); return v;
  };
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const t = j * W + i; if (G.void && landDeck(t)) continue; let n = 0, full = 0;
    for (let b = -1, k = 0; b <= 1; b++) for (let a = -1; a <= 1; a++, k++) { const v = F[k] = at(i + a, j + b); if (v > 0) n++; if (v >= 1) full++; }
    if (!n) continue;
    if (full === 9) { ctx.save(); ctx.translate(i, j); ctx.scale(1 / TP, 1 / TP); ctx.beginPath(); ctx.rect(0, 0, TP, TP); ctx.clip(); draw(ctx, i, j, t); ctx.restore(); continue; }
    const m = fertMask(i, j, F, E); if (!m) continue;
    if (!g || g.canvas.width !== px) { g = LAND.patch || (LAND.patch = landCanvas(px, px).getContext('2d')); if (g.canvas.width !== px) g.canvas.width = g.canvas.height = px; }
    g.setTransform(px / TP, 0, 0, px / TP, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, TP, TP); draw(g, i, j, t);
    g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.drawImage(m, 0.5, 0.5, E.m - 1, E.m - 1, 0, 0, TP, TP);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(g.canvas, 0, 0, px, px, i, j, 1, 1);
  }
}
const LAND_PATCH = { shift: { m: 24, cut: 0.5, wob: 0.8, fade: 0.1, freq: 1.7 }, soil: { m: 24, cut: 0.5, wob: 0.6, fade: 0.42, freq: 1.5 }, wet: { m: 24, cut: 0.44, wob: 0.6, fade: 0.24, freq: 1.6 }, green: { m: 24, cut: 0.47, wob: 0.6, fade: 0.16, freq: 1.8 }, burnt: { m: 24, cut: 0.46, wob: 0.5, fade: 0.1, freq: 2.2 } };
/** One tile of biome b's own ground, at strength a, for landPatches; `tint` ('r,g,b') stands in for it till its pictures are in. */
function landOther(b, px, a, tint) {
  const G = R.land, l = G.looks.find((o) => o.b === b), in1 = LAND.look[b] && landArt(b), at = [G.b, G.L, G.reg]; let c = null;
  if (in1) { G.b = b; G.L = LAND.look[b]; G.reg = l ? l.reg : t2Region(b); try { c = landGround(px); } finally { [G.b, G.L, G.reg] = at; } }
  return (g, i, j) => { if (c) { g.globalAlpha = a; g.imageSmoothingEnabled = true; g.drawImage(c, (i % 16) * px, (j % 16) * px, px, px, 0, 0, TP, TP); g.globalAlpha = 1; } else { g.fillStyle = `rgba(${tint},${0.7 * a})`; g.fillRect(0, 0, TP, TP); } };
}
/** Where the land is turning into another biome's (S.shift, S.tform): its ground comes through in spots that grow together, under the levels' own shade. */
function landShifts(ctx, i0, j0, i1, j1, px) {
  const G = R.land, W = G.W;
  for (let k = 0; k < 2; k++) {
    const to = new Set(), lv = (t) => (S.shift ? S.shift[t] : 0) + (S.tform ? S.tform[t] / SHIFT.full : 0) - k, name = (t) => (SHIFT.chain[t2BaseBiome(t)] || [])[k];
    for (let j = Math.max(0, j0 - 2); j < Math.min(G.H, j1 + 2); j++) for (let i = Math.max(0, i0 - 2); i < Math.min(W, i1 + 2); i++) if (lv(j * W + i) > 0) to.add(name(j * W + i));
    for (const b of to) if (b) landPatches(ctx, i0, j0, i1, j1, px, LAND_PATCH.shift, (t) => (name(t) === b ? clamp(lv(t), 0, 1) : 0), landOther(b, px, 1, biomeMM(b).join()));
  }
}
function biomeMM(b) { return t2Region(b).mm.ground; }
/** A tile of a field burnt for good: black earth, what's left of its furrows, drifts and flecks of ash, a cinder here and there. */
function landChar(g, i, j) {
  const h = (k) => hash2(i * 5 + k, j * 7 - k, 6281); g.fillStyle = 'rgba(19,15,13,0.80)'; g.fillRect(0, 0, TP, TP);
  for (let k = 0; k < 4; k++) { const y = 4 + k * 8, d = (q) => 1.1 * Math.sin((i + q) * 1.9 + k * 2.1 + j) + 0.6 * Math.sin((i + q) * 4.3 + k); g.beginPath(); g.moveTo(0, y + d(0)); g.quadraticCurveTo(TP / 2, y + 2 * d(0.5) - (d(0) + d(1)) / 2, TP, y + d(1)); g.lineWidth = 1.8; g.strokeStyle = 'rgba(0,0,0,0.30)'; g.stroke(); g.lineWidth = 0.7; g.translate(0, -1.4); g.strokeStyle = 'rgba(150,140,128,0.10)'; g.stroke(); g.translate(0, 1.4); }
  for (let k = 0; k < 16; k++) { const r = k < 3 ? 2.5 + 3 * h(k) : 0.5 + 0.8 * h(k), x = r + h(k + 20) * (TP - 2 * r), y = r + h(k + 40) * (TP - 2 * r); g.fillStyle = k < 3 ? 'rgba(150,142,132,0.09)' : k < 14 ? `rgba(172,164,152,${0.16 + 0.22 * h(k + 60)})` : 'rgba(140,60,26,0.45)'; g.beginPath(); g.ellipse(x, y, r, r * 0.62, h(k + 80) * 3, 0, 7); g.fill(); }
}
/** Soil growing darker, wet ground greening, an Atmosphere Engine's rain and green, and fields burnt for good. */
function landGrown(ctx, i0, j0, i1, j1, px) {
  const go = (E, of, draw) => landPatches(ctx, i0, j0, i1, j1, px, E, of, draw), fill = (c) => (g) => { g.fillStyle = c; g.fillRect(0, 0, TP, TP); };
  const has = (f) => { for (let j = Math.max(0, j0 - 2); j < Math.min(S.H, j1 + 2); j++) for (let i = Math.max(0, i0 - 2); i < Math.min(S.W, i1 + 2); i++) if (f(j * S.W + i)) return true; return false; };
  const soil = (t) => (S.soil && S.soil[t] && !S.fert[t] ? 0.34 + 0.66 * Math.min(1, S.soil[t] / SOIL.rich) : 0), wet = (t) => ((S.wet && S.wet[t]) || (S.rsvBank && S.rsvBank[t]) ? 1 : 0);
  if (S.soil && has(soil)) go(LAND_PATCH.soil, soil, landSoilFill(px, 0.72, `rgba(${T2_COL.humus.join()},0.5)`));
  if ((S.wet || S.rsvBank) && has(wet)) { go({ ...LAND_PATCH.wet, cut: 0.34 }, wet, fill('rgba(26,34,18,0.20)')); go(LAND_PATCH.wet, wet, landOther('jungle', px, 0.5, T2_COL.wet.join())); }
  if (S.green) for (let n = 1; n <= 4; n++) { const f = (t) => (S.green[t] >= n ? 1 : 0); if (!has(f)) break; go(LAND_PATCH.green, f, n === 1 ? fill('rgba(40,46,38,0.12)') : n === 2 ? fill('rgba(52,42,26,0.28)') : landOther('jungle', px, n === 3 ? 0.62 : 0.8, '98,152,60')); }
  if (S.burnt) { const f = (t) => (S.burnt[t] && !(S.fert && S.fert[t]) ? 1 : 0); if (has(f)) go(LAND_PATCH.burnt, f, landSoilBurnt(px)); }
}
/** The land's own large changes, drier here and richer there, over ten tiles and more and never the same twice on a map (the look's vary: two colours, each with how strong it gets; none: nothing). */
function landVary(ctx, i0, j0, i1, j1) {
  const V = R.land.L.vary; if (!V) return;
  const w = (i1 - i0) * 2 + 3, h = (j1 - j0) * 2 + 3, c = landPic('vary' + w + 'x' + h, () => landCanvas(w, h)), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, [A, B] = V;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { // (sample x stands at i0 + (x - 1) / 2)
    const X = i0 + (x - 1) / 2, Y = j0 + (y - 1) / 2, v = fbm(X / 11, Y / 9, 6151, 3) - 0.5 + 0.25 * (fbm(X / 2.6, Y / 2.6, 6152, 2) - 0.5), k = v > 0 ? A : B, a = smoothstep01(clamp((Math.abs(v) - 0.03) / 0.16, 0, 1)) * k[3];
    d[o] = k[0]; d[o + 1] = k[1]; d[o + 2] = k[2]; d[o + 3] = 255 * a + 0.5;
  }
  g.putImageData(im, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  ctx.drawImage(c, 0.5, 0.5, w - 1, h - 1, i0 - 0.5, j0 - 0.5, (w - 1) / 2, (h - 1) / 2);
}
/** The crag over a railway's bore through tile (i, j) (nb: the sides it runs out by), in place of the whole tile's rock. */
function landLid(ctx, i, j, nb) {
  landUseAt(tIdx(i, j)); const px = landPx(ctx.hdScale || 1), a = 5 / 32, b = 27 / 32, at = (x, y, u, v) => landRock(ctx, px, i + x, j + y, i + u, j + v);
  ctx.save(); ctx.scale(TP, TP); at(a, a, b, b);
  if (nb[0]) at(a, 0, b, a); if (nb[1]) at(b, a, 1, b); if (nb[2]) at(a, b, b, 1); if (nb[3]) at(0, a, a, b);
  ctx.restore();
}
/**
 * The roof of a road's tunnel through tile (i, j) (nb: the sides it runs out by; out: those where it comes to the open): the lid of slabs lies open to
 * the sky, sunk between the crags, so that it reads as the way through from far out; along its sides the crag's broken rock has come down over it,
 * unevenly (by the place, so it goes on from tile to tile), with its shade beside it, and a stone lies on it here and there. Where a tunnel ends
 * before open ground with no road there yet, its mouth shows too.
 */
function landRoof(ctx, i, j, nb, out) {
  landUseAt(tIdx(i, j)); const L = R.land.L, px = landPx(ctx.hdScale || 1), a = 0.2, b = 0.8, N = landNoise(), nn = N.n, E = [];
  const arm = nb.indexOf(true), end = (arm + 2) & 3, ei = i + ROAD_SIDES[end][0], ej = j + ROAD_SIDES[end][1];
  if (arm >= 0 && nb.lastIndexOf(true) === arm && inMap(ei, ej) && terrAt(ei, ej) !== T_ROCK && landFirm(tIdx(ei, ej)) && canStep(tIdx(i, j), tIdx(ei, ej))) {
    const m = ART['tunnel-road-portal-' + SIDE_NAMES[end]]; if (m) { ctx.drawImage(artMip(m, TP * (ctx.hdScale || 1) * (R.drawScale || 1)), i * TP, j * TP, TP, TP); nb = nb.slice(); out = out.slice(); nb[end] = out[end] = true; }
  }
  const at = (T, x, y) => T[((Math.floor(y * LAND.Q) % nn + nn) % nn) * nn + (Math.floor(x * LAND.Q) % nn + nn) % nn];
  for (let k = 0; k < 4; k++) { // (its sides as lines: k, how far along they start and end; those of an arm run on past the tile, and stop at a mouth)
    const v = k & 1, lo = v ? 0 : 3, hi = v ? 2 : 1; if (nb[lo]) E.push([k, out[lo] ? 0.46 : -0.15, nb[k] ? a : 0.5]); if (nb[hi]) E.push([k, nb[k] ? b : 0.5, out[hi] ? 0.54 : 1.15]); if (!nb[k]) E.push([k, nb[lo] ? 0.5 : a, nb[hi] ? 0.5 : b]);
  }
  const line = ([k, u0, u1], P, back) => { // (w: how far the rock reaches in over the lid there: in blocks, with a corner to each)
    const v = k & 1, side = k === 0 || k === 3 ? a : b, s = side === a ? 1 : -1, n = Math.max(1, Math.round((u1 - u0) * 26)), pt = (u, w) => [i + (v ? side + w : u), j + (v ? u : side + w)];
    for (let q = 0; q <= n; q++) { const u = u0 + (u1 - u0) * q / n, X = i + (v ? side : u), Y = j + (v ? u : side), w = s * clamp(0.02 + 0.05 * at(N.A, X * 1.3, Y * 1.3) + 0.075 * at(N.B, X * 3.1 + 5, Y * 3.1), -0.035, 0.1), p = pt(u, w); if (q) P.lineTo(p[0], p[1]); else P.moveTo(p[0], p[1]); }
    if (back) { const o = -s * 0.07; P.lineTo(...pt(u1, o)); P.lineTo(...pt(u0, o)); P.closePath(); }
  };
  ctx.save(); ctx.scale(TP, TP); ctx.beginPath(); ctx.rect(i, j, 1, 1); ctx.clip(); ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  const near = new Path2D(), far = new Path2D(), rock = new Path2D(); for (const e of E) { line(e, e[0] === 0 || e[0] === 3 ? near : far); line(e, rock, true); }
  for (const [w, q] of [[0.36, 0.16], [0.2, 0.24], [0.09, 0.4]]) { ctx.lineWidth = w; ctx.strokeStyle = `rgba(${L.shade.join()},${q})`; ctx.stroke(near); ctx.lineWidth = w * 0.7; ctx.stroke(far); } // (deeper under the sides toward the light)
  ctx.save(); ctx.clip(rock); landRock(ctx, px, i, j, i + 1, j + 1); ctx.restore();
  const bits = landImg('bits'), Z = bits.width / 8; for (let q = 0; q < 4; q++) { const h = (z) => hash2(i * 5 + q + 41 * z, j * 7 - q, 6341), z = 0.16 + 0.16 * h(1), s = h(2) < 0.5 ? -1 : 1, e = 0.5 + s * (0.16 + 0.1 * h(3)), u = h(6), v = nb[0] || nb[2]; if (h(4) < 0.5) ctx.drawImage(bits, Math.floor(h(5) * 8) * Z, (q ? 2 : 1) * Z, Z, Z, i + (v ? e : u) - z / 2, j + (v ? u : e) - z / 2, z, z); }
  ctx.restore();
}
/** The lakes' own picture, at the size it's painted. */
function landTex() { return R.land.reg.tex || {}; }
function landWater(px) { const im = (landTex().water || ART.water).img; return landPic('water' + px, () => { if (im.width === 4 * px) return im; const c = landCanvas(4 * px, 4 * px), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, 4 * px, 4 * px); return c; }); }

/** The lava's own picture, 4 x 4 tiles, at the size it's painted. */
function landLavaPic(px) { const a = landTex().lava || ART.lava; return landPic('lava' + px, () => { if (a && a.img.width === 4 * px) return a.img; const c = landCanvas(4 * px, 4 * px), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (a) g.drawImage(a.img, 0, 0, 4 * px, 4 * px); else { g.fillStyle = '#5a1606'; g.fillRect(0, 0, 4 * px, 4 * px); } return c; }); }
/** Lava: molten out in the lake (its flow, landFlow), and along its banks a shelf of its own crust, black, broken, lit from below where it ends. */
function landLava(ctx, B, i0, j0, i1, j1, px) {
  landTiles(ctx, landLavaPic(px), 4, i0, j0, i1, j1);
  if (!B.crust) return;
  ctx.save(); ctx.clip(B.crust.out, 'evenodd');
  landTiles(ctx, landCrust(px), 8, i0, j0, i1, j1);
  ctx.lineJoin = 'round';
  for (const [w, c] of [[0.46, 'rgba(255,64,8,0.05)'], [0.36, 'rgba(255,64,8,0.06)'], [0.26, 'rgba(255,72,12,0.07)'], [0.17, 'rgba(255,84,18,0.09)'], [0.09, 'rgba(255,110,34,0.13)']]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(B.crust.rim); }
  ctx.restore();
  ctx.save(); ctx.clip(B.crust.path); landChill(ctx, B.crust.rim); ctx.restore();
}
/** Along its edge the lava cools: darker, skinned over. (In the bake, and each frame over the moving lava: drawLavaFlow, js/fx.js.) */
function landChill(ctx, rim) { ctx.lineJoin = 'round'; for (let k = 9; k > 0; k--) { ctx.lineWidth = 0.045 * k; ctx.strokeStyle = `rgba(${26 + k * 1.6 | 0},9,5,${0.17 - 0.012 * k})`; ctx.stroke(rim); } }
/** The crust: the Cinderlands' own rock where its picture is in, or this biome's, burnt black, with a little of the heat showing through. */
function landCrust(px) {
  return landPic('crust' + px, () => { const c = landCanvas(8 * px, 8 * px), g = c.getContext('2d'); g.drawImage(landScaled('rock', 8 * px, 8 * px), 0, 0); g.globalCompositeOperation = 'saturation'; g.fillStyle = '#777'; g.fillRect(0, 0, 8 * px, 8 * px); g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(20,14,13,0.58)'; g.fillRect(0, 0, 8 * px, 8 * px); return c; });
}
/** How deep the dark is: the rock of a chasm's sides and floor, sinking into the shade's own colour; drawn at half its size, being far down. */
function landDeep(px) {
  return landPic('deep' + px, () => { const s = R.land.L.shade, c = landCanvas(8 * px, 8 * px), g = c.getContext('2d'); if (R.void) g.drawImage(landScaled('rock', 8 * px, 8 * px), 0, 0); else { g.imageSmoothingQuality = 'high'; for (let q = 0; q < 4; q++) g.drawImage(landScaled('rock', 8 * px, 8 * px), (q & 1) * 4 * px, (q >> 1) * 4 * px, 4 * px, 4 * px); } g.fillStyle = `rgba(${s.map((v) => Math.round(v * 0.45)).join()},${R.void ? 0.62 : 0.42})`; g.fillRect(0, 0, 8 * px, 8 * px); return c; });
}
/** Are the flats in and round these tiles under water (1), bare or frozen (-1), or are there none (0)? */
function landUp(i0, j0, i1, j1) { for (let j = Math.max(0, j0 - 1); j < Math.min(R.land.H, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(R.land.W, i1 + 1); i++) { const t = tIdx(i, j); if (S.tidal[t]) return S.terrain[t] === T_WATER ? 1 : -1; } return 0; } // (all of them turn at once)
/** What comes and goes with the tide or the seasons: a flat bare or under the shallows; the river's ice or its water. */
function landFlat(ctx, B, i0, j0, i1, j1, px) {
  const wet = landUp(i0, j0, i1, j1), ice = frostMap(S.settings);
  if (wet > 0) landTiles(ctx, landWater(px), 4, i0, j0, i1, j1);
  if (ice) { if (wet < 0) landTiles(ctx, landIce(px), 4, i0, j0, i1, j1); return; }
  ctx.globalAlpha = wet > 0 ? 0.36 : 1; landTiles(ctx, landSand(px), 8, i0, j0, i1, j1); ctx.globalAlpha = 1;
}
function landIce(px) { const a = ART.ice; return landPic('ice' + px, () => { const n = 4 * px, c = landCanvas(n, n), g = c.getContext('2d'); g.fillStyle = '#9db7c8'; g.fillRect(0, 0, n, n); g.imageSmoothingQuality = 'high'; if (a) g.drawImage(a.img, 0, 0, n, n); return c; }); }
/**
 * A flat's wet sand or mud, 8 x 8 tiles: the biome's own earth (its look's flat: [damp, drying out, wet through]; without one, made of
 * its wet earth and its light), ribbed by the tide in some places and smooth in others, with pools left in its hollows.
 */
function landSand(px) {
  return landPic('sand' + px, () => {
    if (px < 128) { const s = landSand(128), n = 8 * px, c = landCanvas(n, n), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, n, n); return c; }
    const G = R.land, L = G.L, n = 8 * px, c = landCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(landGround(px), 0, 0);
    const im = g.getImageData(0, 0, n, n), d = im.data, [soft, grit] = landGrain(), mix = (a, b, f) => a.map((v, k) => v + (b[k] - v) * f), F = L.flat || [mix(L.wet, L.sun, 0.22), mix(L.wet, L.sun, 0.46), mix(L.wet, L.shade, 0.25)], [D0, D1, D2] = F, sky = mix(L.shoal, L.sun, 0.35);
    const at = (a, x, y) => { const u = Math.floor(x), v = Math.floor(y), fx = x - u, fy = y - v, p = (v & 255) * 256, q = ((v + 1) & 255) * 256, r = (u + 1) & 255, l = u & 255; return (a[p + l] * (1 - fx) + a[p + r] * fx) * (1 - fy) + (a[q + l] * (1 - fx) + a[q + r] * fx) * fy; };
    let mean = 0; for (let o = 0; o < d.length; o += 64) mean += d[o] + d[o + 1] + d[o + 2]; mean = Math.max(30, mean / (d.length / 64));
    for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
      const X = x / px, Y = y / px, s = at(soft, X * 32, Y * 32), s2 = at(soft, Y * 64 + 40, X * 64 + 90), s3 = at(soft, X * 32 + 130, Y * 32 + 60), gr = at(grit, X * 128, Y * 128);
      // (ribs: small waves the water left, bent by the ground's own lumps and broken up, on some of it; all joined up over 8 tiles)
      const ph = Y * 7 + X * 2 + 1.5 * s + 0.75 * s2 + 0.10 * gr, rib = Math.sin(6.2832 * ph), where = clamp((s3 + 0.25) * 1.6, 0, 1) * clamp(0.75 + 0.9 * s2, 0, 1);
      const deep = s * 0.8 + s2 * 0.45 + 0.03 * gr, pool = smoothstep01(clamp((deep - 0.46) / 0.10, 0, 1)), damp = smoothstep01(clamp((deep - 0.02) / 0.44, 0, 1)), dry = clamp(0.55 - 0.8 * s - 0.4 * s3, 0, 1);
      const own = (d[o] + d[o + 1] + d[o + 2]) / mean, k = (0.90 + 0.10 * own) * (1 + 0.085 * rib * where * (1 - pool) + 0.055 * gr * (1 - pool));
      for (let z = 0; z < 3; z++) { let v = D0[z] + (D1[z] - D0[z]) * dry; v += (D2[z] - v) * 0.6 * damp; v *= k; if (pool > 0) v += (D2[z] * 0.72 + sky[z] * 0.28 - v) * 0.85 * pool; const lip = pool * (1 - pool) * 4; if (lip > 0) v += (D1[z] - v) * 0.22 * lip; d[o + z] = clamp(v, 0, 255); }
    }
    g.putImageData(im, 0, 0); return c;
  });
}

/** How much darker level e is than the one above it, and all told than the top. */
function landDim(e) { const L = R.land.L, l = e + (R.levelOffset || 0); return (R.skyFloor && l > 0 && l <= 2 ? L.deep[2 - l] : L.step[Math.min(6, l)]) || 0; }
function landDark(e) { let a = 1; for (let l = e + 1; l <= R.land.top; l++) a *= 1 - landDim(l); return 1 - a; }
/**
 * The ramps among tiles I.. x J.. (w x h) of field A, by their tile: { i, j, d (which way it climbs), e (the level at its foot), l, r (which of its
 * sides, walking up, lie open; the others run on into the ramp beside it, or into rock), h: how far up it each sample lies, 0 .. 1 }. Along its
 * open sides it is as high as the ledge it is laid against is drawn there, and slumps to its own slope over a quarter of a tile.
 */
function landRamps(A) {
  const { n, i0: I, j0: J, w, h, Rp } = A, Q = LAND.Q, { lv, k } = A.F, all = A.ramps = new Map(), N = landNoise(), mask = N.n - 1;
  for (let j = Math.max(0, J); j < Math.min(S.H, J + h); j++) for (let i = Math.max(0, I); i < Math.min(S.W, I + w); i++) {
    const up = Rp[(j - J + 1) * A.mw + i - I + 1]; if (!up) continue; const d = slopeDir(i, j), e = up - 1, l = landRampSide(i + d[1], j - d[0], d, e), r = landRampSide(i - d[1], j + d[0], d, e), H = new Float32Array((Q + 1) * (Q + 1));
    for (let y = 0, o = 0; y <= Q; y++) for (let x = 0; x <= Q; x++, o++) {
      const X = x / Q - 0.5, Y = y / Q - 0.5, u = 0.5 - X * d[1] + Y * d[0], t = 0.5 + X * d[0] + Y * d[1], q = ((j - J) * Q + y) * n + (i - I) * Q + x; // (u: across, from the left; t: up)
      const near = Math.min(l === 1 ? u : 9, r === 1 ? 1 - u : 9), at = near > 1 ? 1 : smoothstep01(clamp((near + 0.09 * N.A[((j * Q + y) & mask) * N.n + ((i * Q + x) & mask)] * Math.min(1, 6 * near)) / 0.26, 0, 1)), bin = lv[q] > e ? 1 : 0;
      H[o] = bin + (0.4 * t + 0.6 * smoothstep01(t) - bin) * at;
    }
    all.set(j * S.W + i, { i, j, d, e, l, r, h: H });
  }
  return all;
}
/** What lies along the side of a ramp toward tile (a, b): 1 it's open, 0 the next ramp goes up beside it the same way (or the map ends), 2 rock. */
function landRampSide(a, b, d, e) {
  if (!inMap(a, b)) return 0; const t = tIdx(a, b); if (S.terrain[t] === T_ROCK) return 2; if (S.terrain[t] !== T_GROUND || !S.ramp[t]) return 1;
  const q = slopeDir(a, b); return q && q[0] === d[0] && q[1] === d[1] && landFoot(a, b, q) === e ? 0 : 1;
}
/** How deep in ramp r point (x, y) lies, from its nearest open side (tiles; 9: it has none). */
function landRampIn(r, x, y) { const u = 0.5 - (x - r.i - 0.5) * r.d[1] + (y - r.j - 0.5) * r.d[0]; return Math.min(r.l === 1 ? u : 9, r.r === 1 ? 1 - u : 9); }
/** The levels' shade on ramp r in the look in hand: it goes over from one level's to the next's as the ramp climbs. (Laid exactly on its tile; the level's own is left out there.) */
function landClimb(r) {
  const n = LAND.Q + 1, c = landCanvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data, rgb = R.land.L.dark.split(',').map(Number), a = 255 * landDim(r.e + 1);
  for (let k = 0, o = 0; k < n * n; k++, o += 4) { d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = a * (1 - r.h[k]) + 0.5; }
  g.putImageData(im, 0, 0); return c;
}
/** The level at the foot of ramp (i, j), which climbs toward d. */
function landFoot(i, j, d) { const e = S.elev[tIdx(i, j)], up = groundElev(i + d[0], j + d[1]); return up !== null && up > e ? e : e - 1; }
/** A ford's gravel and stepping stones, n pixels a side, in the stone of the look in hand (LAND.ford): of the one picture only its light and dark are taken, and which of it is stone. */
function landFordPic(n) {
  return landPic('ford' + n, () => {
    const c = landCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true }), T = LAND.ford[R.land.b] || LAND.ford.jungle; g.imageSmoothingQuality = 'high'; g.drawImage(ART.ford.img, 0, 0, n, n);
    let im; try { im = g.getImageData(0, 0, n, n); } catch (e) { return c; } // (as it is, where a picture can't be read: a page opened from a file)
    const d = im.data; for (let o = 0; o < d.length; o += 4) { const l = 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2], s = clamp((d[o] - d[o + 1] + 6) / 14, 0, 1); for (let k = 0; k < 3; k++) d[o + k] = T[0][k] * l / 146 * s + T[1][k] * l / 112 * (1 - s); }
    g.putImageData(im, 0, 0); return c;
  });
}
/** Where fords lie among tiles x0..x1 x y0..y1 and those beside them: [x0, y0, x1, y1], a tile more each way; null: none. */
function landFordBox(x0, y0, x1, y1) {
  let a0 = 1e9, b0 = 1e9, a1 = -1, b1 = -1; if (!S.ford) return null;
  for (let j = Math.max(0, y0 - 1); j <= Math.min(S.H - 1, y1); j++) for (let i = Math.max(0, x0 - 1); i <= Math.min(S.W - 1, x1); i++) if (S.ford[tIdx(i, j)]) { if (i < a0) a0 = i; if (i > a1) a1 = i; if (j < b0) b0 = j; if (j > b1) b1 = j; }
  return a1 < 0 ? null : [Math.max(x0, a0 - 1), Math.max(y0, b0 - 1), Math.min(x1, a1 + 2), Math.min(y1, b1 + 2)];
}
/** How much of a ford lies at any point (X, Y) of the tiles in box: 1 in its middle, 0 away from it. Each tile's say reaches over its neighbours and wanders, so a ford's sides run on in one bent line; it reaches in under the shore beside it. */
function landFordOn([x0, y0, x1, y1]) {
  const mw = x1 - x0 + 5, mh = y1 - y0 + 5, N = landNoise().A, nn = LAND.noise.n, is = (i, j) => inMap(i, j) && S.ford[tIdx(i, j)], at = (x, y) => N[((Math.floor(y * LAND.Q) % nn + nn) % nn) * nn + (Math.floor(x * LAND.Q) % nn + nn) % nn];
  const on = new Uint8Array(mw * mh); for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) { const x = x0 + i - 2, y = y0 + j - 2; let v = is(x, y) ? 1 : 0; if (!v && inMap(x, y) ? S.terrain[tIdx(x, y)] !== T_WATER : 0) for (let b = -1; b <= 1 && !v; b++) for (let a = -1; a <= 1; a++) if (is(x + a, y + b)) { v = 1; break; } if (!v && !inMap(x, y) && is(clamp(x, 0, S.W - 1), clamp(y, 0, S.H - 1))) v = 1; on[j * mw + i] = v; }
  return (X, Y) => {
    const x = X - x0 + 2 + 0.42 * at(X * 0.8 + 7.7, Y * 0.8 + 2.9), y = Y - y0 + 2 + 0.42 * at(X * 0.8 + 21.3, Y * 0.8 + 12.1), i = Math.floor(x), j = Math.floor(y), p = x - i, r = y - j; if (i < 0 || j < 0 || i >= mw || j >= mh) return 0;
    const A = 0.5 * (1 - p) * (1 - p), B = 0.5 + p * (1 - p), C = 0.5 * p * p, row = (k) => (k < 0 || k >= mh ? 0 : A * (on[k * mw + i - 1] || 0) + B * (on[k * mw + i] || 0) + C * (on[k * mw + i + 1] || 0));
    return 0.5 * (1 - r) * (1 - r) * row(j - 1) + (0.5 + r * (1 - r)) * row(j) + 0.5 * r * r * row(j + 1);
  };
}
/** The fords in the water of tiles x0..x1 x y0..y1: their gravel and stepping stones run up to the shore as it's drawn, and thin out unevenly along sides that bend into the deeper water. (Over lava: slabs on the crust that has closed there, landFlow.) */
function landFords(ctx, x0, y0, x1, y1, px) {
  const box = ART.ford && landFordBox(x0, y0, x1, y1); if (!box) return; [x0, y0, x1, y1] = box; if (x0 >= x1 || y0 >= y1) return; // (no further than they are)
  const u = Math.min(px, 64), v0 = (ctx.hdScale || 1) * TP < 24 ? 16 : u, w = x1 - x0, h = y1 - y0, q = 12, g = landSheet(3, w * v0, h * v0), c = g.canvas, m = landCanvas(w * q + 2, h * q + 2), f = m.getContext('2d'), im = f.createImageData(m.width, m.height), grit = landGrain()[1], on = landFordOn(box);
  for (let b = 0, o = 3; b < m.height; b++) for (let a = 0; a < m.width; a++, o += 4) {
    const X = x0 + (a - 0.5) / q, Y = y0 + (b - 0.5) / q, v = on(X, Y); im.data[o] = 255 * smoothstep01(clamp((v - 0.40) / 0.22 + 0.45 * grit[((Math.floor(Y * 24) & 255) << 8) + (Math.floor(X * 24) & 255)] * (v < 0.7 ? 1 : 0), 0, 1));
  }
  f.putImageData(im, 0, 0);
  g.setTransform(v0, 0, 0, v0, -x0 * v0, -y0 * v0); const P = g.createPattern(landFordPic(4 * u), 'repeat'); P.setTransform(new DOMMatrix().rotate(24).scale(1 / u)); g.fillStyle = P; g.fillRect(x0, y0, w, h); // (askew: its stones lie in rows)
  g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.drawImage(m, 1, 1, w * q, h * q, x0, y0, w, h);
  ctx.drawImage(c, 0, 0, w * v0, h * v0, x0, y0, w, h);
}
/**
 * The ground a deposit comes out of: bare, stained and strewn with its own rubble, reaching a little past its tile, so a field is
 * one outcrop in the land and its colour shows from far out (LAND.look's bed: R_BOULDER 2, R_ORE 3, R_CRYSTAL 4, R_URANIUM 7,
 * R_TITANIUM 9). It keeps to its own level: where the land steps beside it, it ends at the edge as that is drawn.
 */
function landBeds(ctx, B, i0, j0, i1, j1, px) {
  const G = R.land;
  for (let j = Math.max(0, j0 - 1); j < Math.min(G.H, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(G.W, i1 + 1); i++) {
    const t = j * G.W + i, k = S.res[t]; if (!k || !landBedOf(k) || S.road[t] || (S.rail && S.rail[t]) || S.terrain[t] !== T_GROUND || (G.void && landDeck(t))) continue;
    const c = landBed(k, Math.floor(hash2(i, j, 6260) * 5), px), [dx, dy] = landShift(k, i, j);
    let cut = 0; if (B.levels) for (let b = Math.max(0, j - 1); b <= Math.min(G.H - 1, j + 1) && !cut; b++) for (let a = Math.max(0, i - 1); a <= Math.min(G.W - 1, i + 1); a++) { const u = b * G.W + a; if (S.terrain[u] === T_GROUND && S.elev[u] !== S.elev[t]) { cut = 1; break; } }
    if (cut) { const lo = B.levels.find((l) => l.e === S.elev[t]), hi = B.levels.find((l) => l.e === S.elev[t] + 1); ctx.save(); if (lo && lo.C) ctx.clip(lo.C); if (hi) ctx.clip(hi.P, 'evenodd'); }
    ctx.drawImage(c, i + 0.5 + dx - 0.95, j + 0.54 + dy - 0.95, 1.9, 1.9);
    if (cut) ctx.restore();
  }
}
/** What bed deposit k has in this biome: the look's own, or one made of its shade and its wet earth (a look may leave it out). */
function landBedOf(k) {
  const L = R.land.L; if (L.bed && L.bed[k]) return L.bed[k]; if (!LAND.beds.includes(k)) return null;
  const w = L.wet, s = L.shade, m = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f)), hex = (c) => '#' + c.map((v) => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('');
  if (!L.bed) L.bed = {};
  return (L.bed[k] = k === 2 ? [m(w, [214, 208, 196], 0.62), 0.5, hex(m(w, [206, 202, 192], 0.7)), 0.5] : k === 3 ? [m(s, [40, 28, 24], 0.6), 0.55, hex(m(s, [48, 38, 34], 0.6)), 0.5] : k === 7 ? [m(s, [58, 66, 24], 0.55), 0.58, hex(m(s, [92, 104, 44], 0.6)), 0.5, 0.06] : k === 9 ? [m(s, [48, 51, 60], 0.6), 0.60, hex(m(s, [104, 109, 120], 0.65)), 0.5, 0.06] : [m(w, [84, 62, 96], 0.4), 0.55, hex(m(w, [92, 78, 100], 0.5)), 0.4]);
}
/** The n-th of all the beds a map's look is painted with (five of each kind that lies on it), made ahead of its painting. */
function landBedAhead(n, px) { const k = LAND.beds[Math.floor(n / 5)], G = R.land, on = G.kinds || (G.kinds = new Set(S.res)); if (on.has(k) && landBedOf(k)) landBed(k, n % 5, px); }
/** One such bed, 1.9 tiles a side, the v-th of five; from farther out some are darker and wider (bed's fifth number: the Rust's Ore is nearly the colour of its ground). */
function landBed(k, v, px) {
  return landPic(`bed${k}|${v}|${px}`, () => {
    const G = R.land, [rgb, a0, dust, da, more] = landBedOf(k), far = (more || 0) * (px <= 32 ? 1 : px <= 64 ? 0.45 : 0), a = a0 + far, n = Math.round(1.9 * px), c = landCanvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data, N = landNoise().A, nn = LAND.noise.n;
    for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
      const u = (x + 0.5) / px - 0.95, w = (y + 0.5) / px - 0.95, at = (q, f) => N[((((w + 3 + q) * LAND.Q * f | 0) + 131 * v) % nn) * nn + (((u + 3 - q) * LAND.Q * f | 0) + 77 * v + 53 * k) % nn];
      const r = Math.hypot(u, w * 1.12), m = smoothstep01(clamp((0.70 + 0.6 * far + 0.26 * at(0, 1) + 0.10 * at(1, 3) - r) / 0.44, 0, 1)), e = 0.86 + 0.34 * at(2, 4);
      d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255 * clamp(a * m * e, 0, 1) * smoothstep01(clamp((0.94 - Math.max(Math.abs(u), Math.abs(w))) / 0.12, 0, 1));
    }
    g.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high';
    // its rubble, in its own rock's colour: thick by the deposit, thin farther out
    const im1 = landImg('bits'), D = LAND.dust || (LAND.dust = {}); if (D.k !== k || D.of !== im1 || D.rgb !== dust) { D.k = k; D.of = im1; D.rgb = dust; const q = D.c || (D.c = landCanvas(1, 1)); q.width = im1.width; q.height = im1.height; const f = q.getContext('2d'); f.drawImage(im1, 0, 0); f.globalCompositeOperation = 'source-atop'; f.globalAlpha = da; f.fillStyle = dust; f.fillRect(0, 0, q.width, q.height); } // (the last one tinted is kept)
    const tint = D.c, Z = tint.width / 8;
    for (let q = 0; q < 26; q++) {
      const h = (z) => hash2(q * 7 + v, k * 31 + z, 6270), th = (q + h(1)) * 2.4, rr = 0.26 + 0.50 * h(2) ** 1.3, row = q < 3 ? 0 : q % 3 ? 2 : 1, s = (row ? 0.20 + 0.30 * h(3) ** 1.6 : 0.16 + 0.16 * h(3)) * (1.2 - 0.6 * rr);
      g.drawImage(tint, Math.floor(h(4) * 8) * Z, row * Z, Z, Z, (0.95 + Math.cos(th) * rr - s / 2) * px, (0.95 + Math.sin(th) * rr * 0.86 - s / 2) * px, s * px, s * px);
    }
    return c;
  });
}
const _landShift = [0, 0], _landStill = [0, 0];
/** How far a deposit of kind k lies from the middle of tile (i, j), in tiles: a little, so a field isn't a grid. The same by day and for its light at night. */
function landShift(k, i, j) {
  if (!R.land || R.land.of !== S || !landBedOf(k) || i == null) return _landStill;
  _landShift[0] = (hash2(i, j, 6281) - 0.5) * 0.15; _landShift[1] = (hash2(j, i, 6282) - 0.5) * 0.13; return _landShift;
}
/**
 * The way up a ramp: the ground itself, worn into a slope (its lie, its shade and its light are the land's own: landRamps, landRelief). Bare
 * earth trodden through what grows or lies there, ragged at its sides, run out thin over the ground at its head and foot; two uneven
 * wheel tracks that come and go; loose stones along its crumbling sides. Ramps side by side facing the same way are one wide ramp.
 */
function landRamp(ctx, i, j, px, moon) {
  const d = slopeDir(i, j); if (!d) return;
  const t = tIdx(i, j), small = (ctx.hdScale || 1) * TP < 20, e = landFoot(i, j, d), k = d[1] < 0 ? 0 : d[0] > 0 ? 1 : d[1] > 0 ? 2 : 3;
  const c = landRampPic(k, landRampSide(i + d[1], j - d[0], d, e), landRampSide(i - d[1], j + d[0], d, e), clamp(e, 0, R.land.top), small ? 0 : Math.floor(hash2(i, j, 6301) * 4), small && !moon ? 16 : px, S.road[t] || (S.rail && S.rail[t]) ? 1 : 0, moon), m = LAND.way; // (small: a draft's)
  ctx.drawImage(c, i - m, j - m, 1 + 2 * m, 1 + 2 * m);
}
/** Fine noise, 256 x 256 and joined up, about -1 .. 1: [soft lumps, grit]. */
function landGrain() {
  if (LAND.grain) return LAND.grain;
  const n = 256, make = (steps, seed) => { const o = new Float32Array(n * n); for (const [w, a] of steps) { const m = n / w, g = new Float32Array(m * m); for (let k = 0; k < m * m; k++) g[k] = hash2(k % m, (k / m) | 0, seed + w) * 2 - 1;
    for (let y = 0; y < n; y++) { const b = y / w, r = Math.floor(b), v = smoothstep01(b - r), A = r * m, B = ((r + 1) % m) * m; for (let x = 0; x < n; x++) { const c = x / w, q = Math.floor(c), u = smoothstep01(c - q), z = (q + 1) % m; o[y * n + x] += a * ((g[A + q] * (1 - u) + g[A + z] * u) * (1 - v) + (g[B + q] * (1 - u) + g[B + z] * u) * v); } } } return o; };
  return (LAND.grain = [make([[64, 0.5], [32, 0.5], [16, 0.35]], 6311), make([[8, 0.5], [4, 0.45], [2, 0.4], [1, 0.25]], 6312)]);
}
/** How light each point of the ground is beside the whole of it, over a ramp's picture at `per` pixels a tile. */
function landStuff(per) {
  return landPic('stuff' + per, () => {
    const im = landImg('ground'), w = 1 + 2 * LAND.way, n = Math.round(w * per), q = im.width / 4, c = landCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true }), o = new Float32Array(n * n).fill(1); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0.3 * q, 0.4 * q, w * q, w * q, 0, 0, n, n);
    let d; try { d = g.getImageData(0, 0, n, n).data; } catch (e) { return o; } // (plain, where a picture can't be read: a page opened from a file)
    let sum = 0; for (let k = 0; k < n * n; k++) sum += o[k] = d[k * 4] + d[k * 4 + 1] + d[k * 4 + 2]; sum = Math.max(1, sum / (n * n)); for (let k = 0; k < n * n; k++) o[k] /= sum; return o;
  });
}
/**
 * How such a ramp lies, whatever region it's in: over its picture's points how much bare earth there is (A), how much of that is track (U), and how
 * the light falls on it (E). The slow part of the picture: kept for every map, and made ahead in the menus (landIdle, js/land-ready.js).
 */
function landRampLie(k, l, r, v, per, road) {
  const lies = LAND.lies || (LAND.lies = new Map()), id = `${k}|${+l}|${+r}|${v}|${per}|${+road}`; let o = lies.get(id); if (o) return o;
  const m0 = LAND.way, n = Math.round((1 + 2 * m0) * per), F = 128 / per, N = n * n, H = new Float32Array(N), A = new Float32Array(N), U = new Float32Array(N), E = new Float32Array(N), [soft, grit] = landGrain();
  const ox = 37 * v + 61 * k + 11 * l, oy = 83 * v + 29 * k + 17 * r, no = (a, x, y) => a[((y + oy) & 255) * 256 + ((x + ox) & 255)], P = Array.from({ length: 13 }, (_, z) => (hash2(v * 7 + z, k * 3 + l * 2 + r, 6321) - 0.5) * 2), at = [0.32 + 0.05 * P[1], 0.70 + 0.05 * P[2]], one = P[11] > 0 ? 1 : 0, force = [one ? 1 : 0.62 + 0.25 * P[12], one ? 0.62 + 0.25 * P[12] : 1]; // (at, force: where its two tracks run, and one is worn deeper)
  for (let y = 0, q = 0; y < n; y++) for (let x = 0; x < n; x++, q++) {
    const X = (x + 0.5) / per - m0 - 0.5, Y = (y + 0.5) / per - m0 - 0.5; // (from the tile's middle)
    const u = 0.5 + (k === 0 ? X : k === 1 ? Y : k === 2 ? -X : -Y), w = 0.5 + (k === 0 ? -Y : k === 1 ? X : k === 2 ? Y : -X); // (u: to the right, w: up)
    if ((!l && u < 0) || (!r && u > 1)) continue; // (the next ramp's, or rock)
    const s0 = no(soft, x * F, y * F), g0 = no(grit, x * F, y * F), s1 = no(soft, y * F * 2 + 91, x * F * 2 + 17), a = u * 128, b = w * 128;
    // The trodden earth: ragged, wider at the foot, thin at both ends. (By the next ramp its edge is even, so that the two join.)
    const open = u < 0.5 ? l : r, side = Math.abs(u - 0.5), calm = open ? 1 : smoothstep01(clamp((0.5 - side) / 0.22, 0, 1)), z = (0.20 * s0 + 0.13 * s1 + 0.07 * g0) * calm;
    const c = open ? side / (0.48 + 0.06 * (1 - w) + 0.05 * P[u < 0.5 ? 3 : 4]) : 0, f = Math.abs(w - 0.5) / (0.82 + 0.16 * no(soft, a * 0.7 + 23, w > 0.5 ? 31 : 171) * calm), far = (c * c * Math.sqrt(c) + f * f * Math.sqrt(f)) ** 0.4;
    const earth = smoothstep01(clamp((1 - far + z) / 0.36, 0, 1));
    // The tracks: each wanders, widens and fades on its own.
    let lane = 0, lip = 0; if (!road) for (let q = 0; q < 2; q++) {
      const wob = 0.045 * Math.sin(w * (2.6 + P[5 + q]) + 3 * P[7 + q]) + 0.030 * no(soft, b * 0.5 + 40 * q, 13 + 60 * q), wide = 0.066 + 0.024 * no(soft, b * 0.8 + 90 + 50 * q, 77), t = Math.abs(u - at[q] - wob) / wide; if (t > 5) continue; // (nothing of it so far out)
      const on = clamp(0.74 + 0.7 * no(soft, b + 31 + 70 * q, 140 + 30 * q) + 0.3 * s1, 0.08, 1) * force[q] * smoothstep01(clamp((1.52 + 0.12 * P[9 + q] - Math.abs(w - 0.5) * 1.62) / 0.6, 0, 1));
      lane = Math.max(lane, Math.exp(-t * t * t * t) * on * (0.88 + 0.22 * g0)); lip = Math.max(lip, Math.exp(-((t - 1.75) ** 2) * 2.2) * on);
    }
    // (washed and slumped across the climb, never in bars)
    H[q] = -0.034 * lane + 0.012 * lip + 0.030 * no(soft, a * 0.45 + 60, b * 1.5) * calm + 0.012 * s0 + 0.008 * g0;
    U[q] = lane; A[q] = Math.max(earth * clamp(0.92 + 0.22 * s1, 0, 1), 0.9 * lane);
  }
  for (let y = 0, q = 0; y < n; y++) for (let x = 0; x < n; x++, q++) if (A[q] > 0) {
    const xl = x ? q - 1 : q, xr = x < n - 1 ? q + 1 : q, yt = y ? q - n : q, yb = y < n - 1 ? q + n : q, gx = (H[xr] - H[xl]) * per / 2, gy = (H[yb] - H[yt]) * per / 2; E[q] = Math.max(0, (0.5 * gx + 0.5 * gy + 0.707) / Math.sqrt(1 + gx * gx + gy * gy)) / 0.707;
  }
  if (lies.size > (per > 64 ? 90 : 180)) lies.delete(lies.keys().next().value); const thin = (a, z) => { const b = new Uint8Array(N); for (let q = 0; q < N; q++) b[q] = a[q] * z + 0.5; return b; };
  lies.set(id, o = { A: thin(A, 255), U: thin(U, 200), E: thin(E, 160) }); return o; // (a byte each: a map has some thirty of them)
}
/**
 * A ramp's picture (landRamp), its tile in the middle and LAND.way more each way: k which way it climbs (north, east, south, west), l and r whether
 * its left and right lie open as seen walking up, e the level at its foot, v one of four; road: one runs up it, so no wheel tracks. moon: what
 * the moonlight picks out of it, in place of its colours.
 */
function landRampPic(k, l, r, e, v, px, road, moon) {
  return landPic(`ramp${k}${l}${r}|${moon ? 'm' : e}|${v}|${px}|${road}`, () => {
    const per = px >= 128 ? 128 : px >= 32 ? 64 : 32, m0 = LAND.way; if (px === 32) { // (worked up a little when it's small, so that it's still seen from far out)
      const s = landRampPic(k, l, r, e, v, 64, road, moon), n = Math.round((1 + 2 * m0) * px), c = landCanvas(n, n), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, n, n); return c;
    }
    const L = R.land.L, n = Math.round((1 + 2 * m0) * per), T = landStuff(per), { A, U, E } = landRampLie(k, l, r, v, per, road);
    const c = landCanvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), o = im.data, [W0, W1] = L.way, M = [176, 190, 216].map((q, z) => q * 0.32 + (W0[z] * 140) / Math.max(...W0)); // (M: moonlight on this biome's own earth)
    for (let y = 0, q = 0, p = 0; y < n; y++) for (let x = 0; x < n; x++, q++, p += 4) {
      const al = A[q] / 255; if (!al) continue; const lane = U[q] / 200, lit = E[q] / 160;
      if (moon) { // (it catches on what stands up and misses the ruts; more of it where the earth is darker than the land around it)
        const X = (x + 0.5) / per - m0, Y = (y + 0.5) / per - m0, u = k === 0 ? X : k === 1 ? Y : k === 2 ? 1 - X : 1 - Y, w = k === 0 ? 1 - Y : k === 1 ? X : k === 2 ? Y : 1 - X; // (u: to the right, w: up)
        const fade = smoothstep01(clamp(1 - Math.abs(w - 0.5), 0, 1)) * ((u < 0.5 ? l : r) ? smoothstep01(clamp((0.62 - Math.abs(u - 0.5)) / 0.34, 0, 1)) : 1); // (it thins out toward its foot and its head, where another ramp's takes over: laid over each other the two come to one, no brighter; and toward a side that lies open)
        o[p] = M[0]; o[p + 1] = M[1]; o[p + 2] = M[2]; o[p + 3] = (L.way[2] < 0 ? 170 : 125) * fade * smoothstep01(clamp((al - 0.26 + 0.5 * (T[q] - 1)) / 0.6, 0, 1)) * (1 - 0.4 * lane) * clamp(0.8 + 0.6 * (lit - 1) + 0.6 * (T[q] - 1), 0.12, 1); continue;
      }
      const f = (0.45 + 0.55 * T[q]) * (0.46 + 0.54 * Math.min(1.6, lit));
      for (let z = 0; z < 3; z++) o[p + z] = clamp((W0[z] + (W1[z] - W0[z]) * lane) * f, 0, 255); o[p + 3] = 255 * al * (LAND.worn[0] + (LAND.worn[1] - LAND.worn[0]) * lane);
    }
    g.putImageData(im, 0, 0); if (moon) return c;
    // Loose stones: a few big ones by the foot, gravel along the sides that lie open.
    const bits = landImg('bits'), Z = bits.width / 8; g.imageSmoothingQuality = 'high';
    for (let q = 0; q < 22; q++) {
      const h = (z) => hash2(q * 5 + v, k * 31 + z + l * 7 + r * 13, 6331), s = q & 1; if (!(s ? r : l) && q > 3) continue; const row = q < 3 ? 0 : q % 3 ? 2 : 1, size = row === 0 ? 0.20 + 0.10 * h(1) : 0.16 + 0.22 * h(1) ** 1.5;
      const edge = q % 5 ? -0.05 + 0.17 * h(2) : 0.1 + 0.3 * h(2), u = (s ? 1 - edge : edge), w = q < 3 ? 0.30 * h(3) - 0.06 : -0.12 + 1.15 * h(3), X = k === 0 ? u : k === 1 ? w : k === 2 ? 1 - u : 1 - w, Y = k === 0 ? 1 - w : k === 1 ? u : k === 2 ? w : 1 - u;
      g.drawImage(bits, Math.floor(h(4) * 8) * Z, row * Z, Z, Z, (X + m0 - size / 2) * per, (Y + m0 - size / 2) * per, size * per, size * per);
    }
    // It climbs from one level's shade to the next.
    const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][k], gr = g.createLinearGradient(n / 2 - per / 2 * d[0], n / 2 - per / 2 * d[1], n / 2 + per / 2 * d[0], n / 2 + per / 2 * d[1]);
    gr.addColorStop(0, `rgba(${L.dark},${landDark(e)})`); gr.addColorStop(1, `rgba(${L.dark},${landDark(e + 1)})`); g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return c;
  });
}

/** One of the passes that blur a field: a box 2r + 1 samples wide, along rows (across) or columns. (Those go a row at a time, a sum for each column: walked down one by one they cost twice as much.) */
function landBox(a, o, n, m, r, across) {
  const k = 1 / (2 * r + 1);
  if (across) for (let c = 0; c < m; c++) {
    const p = c * n, z = p + n - 1, first = a[p], last = a[z]; let sum = first * (r + 1), q = p;
    for (let x = 1; x <= r; x++) sum += a[Math.min(z, p + x)];
    if (n < 2 * r + 2) { for (; q <= z; q++) { o[q] = sum * k; sum += a[Math.min(z, q + r + 1)] - a[Math.max(p, q - r)]; } continue; }
    for (; q < p + r; q++) { o[q] = sum * k; sum += a[q + r + 1] - first; }
    for (; q < z - r; q++) { o[q] = sum * k; sum += a[q + r + 1] - a[q - r]; }
    for (; q <= z; q++) { o[q] = sum * k; sum += last - a[q - r]; }
  } else {
    const T = LAND.sums && LAND.sums.length >= n ? LAND.sums : (LAND.sums = new Float64Array(n));
    for (let x = 0; x < n; x++) T[x] = a[x] * (r + 1);
    for (let y = 1; y <= r; y++) for (let x = 0, q = Math.min(m - 1, y) * n; x < n; x++, q++) T[x] += a[q];
    for (let y = 0; y < m; y++) for (let x = 0, q = y * n, u = Math.min(m - 1, y + r + 1) * n, v = Math.max(0, y - r) * n; x < n; x++) { o[q + x] = T[x] * k; T[x] += a[u + x] - a[v + x]; }
  }
}

/**
 * How high the ground lies that the rock on each tile stands on, for its light (G.tops): along a rock's rim the level it borders on (landLevel), and
 * within it what comes in from the rims, evened out. The map's own levels go on in steps under a great mass of rock, where nobody sees them: with
 * those a band of light ran across it, a tile in from its rim. Worked out once; rock dug away takes nothing from what is left.
 */
function landTops() {
  const G = R.land; if (G.tops) return G.tops;
  const W = G.W, H = G.H, N = W * H, T = G.tops = new Float32Array(N).fill(-1), rock = (t) => S.terrain[t] === T_ROCK; let Q = [];
  for (let t = 0; t < N; t++) if (rock(t)) { const i = t % W; if ((i && landFirm(t - 1)) || (i < W - 1 && landFirm(t + 1)) || (t >= W && landFirm(t - W)) || (t < N - W && landFirm(t + W))) { T[t] = landLevel(t); Q.push(t); } }
  const near = (t, f) => { const i = t % W; if (i && rock(t - 1)) f(t - 1); if (i < W - 1 && rock(t + 1)) f(t + 1); if (t >= W && rock(t - W)) f(t - W); if (t < N - W && rock(t + W)) f(t + W); }, all = [];
  while (Q.length) { const next = new Set(); for (const t of Q) near(t, (u) => { if (T[u] < 0) next.add(u); }); const V = []; for (const t of next) { let v = 0, n = 0; near(t, (u) => { if (T[u] >= 0) { v += T[u]; n++; } }); V.push(v / n); } Q = [...next]; Q.forEach((t, k) => { T[t] = V[k]; all.push(t); }); }
  const M = all.length, U = new Int32Array(M * 4), C = new Uint8Array(M); for (let q = 0; q < M; q++) near(all[q], (u) => { U[q * 4 + C[q]++] = u; });
  for (let k = 0; k < 64; k++) for (let z = 0; z < M; z++) { const q = k & 1 ? M - 1 - z : z, n = C[q]; let v = 0; for (let c = 0; c < n; c++) v += T[U[q * 4 + c]]; T[all[q]] = v / n; } // (a plain slope from rim to rim: any fold left in it would show as a line)
  for (let t = 0; t < N; t++) if (T[t] < 0 && rock(t)) T[t] = S.elev[t]; // (no open ground anywhere round it)
  return T;
}
/** (landTops) for each sample of field A that is rock, between the middles of the tiles of rock round it, in its Z: as high as that and its crag. */
function landTopsIn(A, Z, k, rk, st) {
  const { n, m, i0: I, j0: J } = A, Q = LAND.Q, G = R.land, T = landTops(), at = (i, j) => { i = clamp(i, 0, G.W - 1); j = clamp(j, 0, G.H - 1); const t = j * G.W + i; return S.terrain[t] === T_ROCK ? T[t] >= 0 ? T[t] : landLevel(t) : -1; };
  let a = -1e9, b = -1e9, v0 = 0, v1 = 0, v2 = 0, v3 = 0;
  for (let y = 0, q = 0; y < m; y++) { const v = J + y / Q - 0.5, j = Math.floor(v), fy = v - j; a = -1e9; for (let x = 0; x < n; x++, q++) {
    if (k[q] !== 1) continue; const u = I + x / Q - 0.5, i = Math.floor(u), fx = u - i; if (i !== a || j !== b) { a = i; b = j; v0 = at(i, j); v1 = at(i + 1, j); v2 = at(i, j + 1); v3 = at(i + 1, j + 1); }
    let s = 0, w = 0, f = (1 - fx) * (1 - fy); if (v0 >= 0) { s += v0 * f; w += f; } f = fx * (1 - fy); if (v1 >= 0) { s += v1 * f; w += f; } f = (1 - fx) * fy; if (v2 >= 0) { s += v2 * f; w += f; } f = fx * fy; if (v3 >= 0) { s += v3 * f; w += f; }
    if (w > 0.001) Z[q] = (s / w - A.lo) * st + LAND.crag * clamp((rk[q] - 0.5) * 3.2, 0.55, 1);
  } }
}

/**
 * The light on the land's shape, as one small see-through picture: cliffs and crags throw their shade to the lower right,
 * darken the ground at their feet and catch the light along their upper left; water shows its bed by the shore, and wets it.
 */
function* landRelief(B0, A, i0, j0, i1, j1) {
  const { n, m, F, i0: I, j0: J, w, h } = A, Q = LAND.Q, N = n * m, { lv, k, h: Z, c: C, b: B, d: D, e: E } = F, st = LAND.step, NS = landNoise(), R1 = (r) => Math.max(1, Math.round(r * Q / 16)), e2 = R1(2), lean2 = 2 / (16 / Q) / e2; // (R1: so many sixteenths of a tile, in samples)
  const rk = F.f[7], OFF = [0.1, 0, 0, 0.05, 0.9, 0.04]; // (how far below its shore each kind lies: water, -, -, lava, a chasm, a flat)
  for (let q = 0; q < N; q++) Z[q] = (lv[q] - A.lo) * st + (k[q] === 1 ? LAND.crag * clamp((rk[q] - 0.5) * 3.2, 0.55, 1) : k[q] === 4 ? -OFF[4] : 0);
  if (A.rock && !R.land.deck) landTopsIn(A, Z, k, rk, st);
  if (A.open & ~(1 << O_CHASM)) { const G = R.land, wl = (i, j) => G.wl[clamp(j, 0, G.H - 1) * G.W + clamp(i, 0, G.W - 1)];
    for (let y = 0, q = 0; y < m; y++) for (let x = 0; x < n; x++, q++) { if (k[q] === 1 || k[q] === 2 || k[q] === 4) continue; const u = I + x / Q - 0.5, v = J + y / Q - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; Z[q] = ((wl(i, j) * (1 - a) + wl(i + 1, j) * a) * (1 - b) + (wl(i, j + 1) * (1 - a) + wl(i + 1, j + 1) * a) * b - A.lo) * st - OFF[k[q]]; } }
  // (a ramp climbs; it is never a step. rp: where one is, 0 at its head and foot .. 1)
  let rp = null; for (const r of A.ramps.values()) {
    if (!rp) { rp = F.rp && F.rp.length >= N ? F.rp : (F.rp = new Float32Array(N)); rp.fill(0, 0, N); }
    for (let y = 0, o = 0; y <= Q; y++) for (let x = 0, q = ((r.j - J) * Q + y) * n + (r.i - I) * Q; x <= Q; x++, q++, o++) { if (k[q] !== 2) continue; Z[q] = (r.e - A.lo + r.h[o]) * st; const u = Math.min(1, 2 * (r.d[0] ? Math.min(x, Q - x) : Math.min(y, Q - y)) / Q); rp[q] = smoothstep01(Math.min(1, 1.6 * u)); }
  }
  // the shade: carried along from the upper left, sinking as it goes, and spreading a little
  const fall = 0.95 / Q;
  const src = (q) => (k[q] === 0 || k[q] === 3 || k[q] === 4 ? -9 : Z[q]); // (water, lava and the deep throw none)
  for (let x = 0; x < n; x++) C[x] = src(x);
  for (let y = 1, q = n; y < m; y++) { C[q] = src(q); q++; for (let x = 1; x < n; x++, q++) { const c = 0.42 * C[q - 1] + 0.58 * C[q - 1 - n] - fall * 0.9, z = src(q); C[q] = c > z ? c : z; } }
  yield; landBox(Z, D, n, m, R1(5), true); landBox(D, B, n, m, R1(5), false); landBox(B, D, n, m, R1(4), true); landBox(D, B, n, m, R1(4), false); // (the land's shape, softened: what lies low among high ground, and which way it leans)
  // (wf: 1 deep in the land .. 0 far out over what lies open. A flat counts as land here: the water shoals toward it, and it's damp by the water)
  let wf = null; const many = A.open & (A.open - 1), kind = (o) => (many ? F.f[8 + o] : null), fl = A.wet && A.open & 1 << O_FLAT && !frostMap(S.settings) ? kind(O_FLAT) || 1 : null; // (fl: where the flats are)
  if (A.wet) { const f = F.f[0]; for (let q = 0; q < N; q++) { let v = f[q]; if (fl) { const u = fl === 1 ? 1 : fl[q]; if (u > v) v = u; } D[q] = v > 1 ? 1 : v < 0 ? 0 : v; } landBox(D, E, n, m, R1(6), true); landBox(E, D, n, m, R1(6), false); wf = D; }
  yield; // into colours: only what is painted, and a sample more each way
  const x0 = (i0 - I) * Q - 1, y0 = (j0 - J) * Q - 1, W = (i1 - i0) * Q + 3, H = (j1 - j0) * Q + 3, nn = NS.n, T = NS.A;
  const nx = new Int32Array(W), row = new Int32Array(W); for (let x = 0; x < W; x++) { nx[x] = (((I * Q + x0 + x) % nn) + nn) % nn; row[x] = clamp(x0 + x, 2, n - 3); }
  const hot = A.open & 1 << O_LAVA ? kind(O_LAVA) || 1 : null, deep = A.open & 1 << O_CHASM ? kind(O_CHASM) || 1 : null, has = (f, q) => f && (f === 1 || f[q] > 0.5); // (which kind a bank lies by)
  if (deep) { // how the dark gathers in a chasm: laid over its sides once they're hung (landHang). Its far side, whose face is seen, stays in the light the longest
    const c = B0.gloom = landCanvas(W, H), pen = c.getContext('2d'), im = pen.createImageData(W, H), px = im.data, im2 = R.void ? pen.createImageData(W, H) : null, { shade: [sr, sg, sb], sun: [tr, tg, tb] } = R.land.looks[0].L, a1 = Math.round(0.36 * Q) * n, a2 = Math.round(0.72 * Q) * n, a3 = im2 ? Math.round(1.05 * Q) * n : 0; // (im2, a3: adrift in space its underside goes on down, and ends in broken rock against the sky)
    const pit = im2 ? null : landPit(I, J, x0, y0, W, H, w, h);
    for (let y = 0, o = 0; y < H; y++) { const Y = clamp(y0 + y, 2, m - 3) * n, ny = ((((J * Q + y0 + y) % nn) + nn) % nn) * nn; for (let x = 0; x < W; x++, o += 4) {
      const q = Y + row[x]; if (k[q] !== 4) continue;
      const v = Math.max(D[q], q >= a1 ? 0.94 * D[q - a1] : 0, q >= a2 ? 0.80 * D[q - a2] : 0, a3 && q >= a3 ? 0.68 * D[q - a3] : 0), d = clamp(1.04 - 1.75 * v + 0.10 * T[ny + nx[x]], 0, 1);
      const u = smoothstep01(d), f = pit ? pit.lit[o >> 2] * u : 0, g = (0.16 + (pit ? pit.dark[o >> 2] : 0.82) * u) * (1 - f), t = f + g; // (f: the light on a ledge, over the dark, g)
      px[o] = (tr * f + sr * 0.22 * g) / t; px[o + 1] = (tg * f + sg * 0.22 * g) / t; px[o + 2] = (tb * f + sb * 0.26 * g) / t; px[o + 3] = 255 * t; if (im2) im2.data[o + 3] = 255 * smoothstep01(clamp((d + 0.40 * NS.B[ny + nx[x]] - 0.62) / 0.26, 0, 1));
    } }
    pen.putImageData(im, 0, 0); if (im2) { B0.fray = landCanvas(W, H); B0.fray.getContext('2d').putImageData(im2, 0, 0); }
  }
  const pd = A.pd, river = S.tidal && frostMap(S.settings), mass = B0.looks.some((l) => R.land.looks[l.n].L.mass) && A.rock ? landMass(I, J, w, h) : null; // (mass: how far into a great mass of rock each tile lies)
  for (const look of B0.looks) {
  const L = R.land.looks[look.n].L, c = landCanvas(W, H), pen = c.getContext('2d'), im = pen.createImageData(W, H), px = im.data;
  const tide = fl && !B0.draft ? [pen.createImageData(W, H), pen.createImageData(W, H)] : null; look.tide = null; // (the rim of a flat has two pictures of its own, laid by the tide: damp sand while it's bare, shallows while it's under)
  const [sr, sg, sb] = L.shade, [lr, lg, lb] = L.sun, [hr, hg, hb] = L.shoal, [ar, ag, ab] = L.abyss, [wr, wg, wb] = L.wet;
  let r = 0, g = 0, b = 0, a = 0;
  const lay = (R1, G1, B1, A1) => { const k2 = a * (1 - A1), o = A1 + k2; r = (R1 * A1 + r * k2) / o; g = (G1 * A1 + g * k2) / o; b = (B1 * A1 + b * k2) / o; a = o; };
  for (let y = 0, o = 0; y < H; y++) {
    if (y && y % 66 === 0) yield; const Y = clamp(y0 + y, 2, m - 3) * n, ny = ((((J * Q + y0 + y) % nn) + nn) % nn) * nn;
    for (let x = 0; x < W; x++, o += 4) {
      const q = Y + row[x], z = Z[q], K = k[q] === 5 && river ? 0 : k[q], low = B[q] - z, over = C[q] - z, v = wf ? wf[q] : 1; // (v: 1 deep in the land, 0 far out in the water)
      let tilt = rp && rp[q] && K === 2 ? rp[q] * LAND.slope * clamp((0.8 * (Z[q + e2] - Z[q - e2]) + Z[q + e2 * n] - Z[q - e2 * n]) * Q / (2 * e2 * st), -1.7, 1.7) : 0; if (over <= 0 && low < 0.004 && low > -0.004 && v > 0.999 && !tilt) continue; // (flat ground)
      const nz = T[ny + nx[x]]; // (about -1 .. 1)
      r = g = b = a = 0;
      if (K === 4) { // (a chasm's sides: the one that looks up at the light, and the one that doesn't)
        const lean = ((wf[q + e2] - wf[q - e2]) * 0.8 + wf[q + e2 * n] - wf[q - e2 * n]) * lean2;
        if (lean > 0) lay(lr, lg, lb, Math.min(0.30, lean * 2.2 * (0.7 + 0.6 * nz))); else if (lean < 0) lay(sr, sg, sb, Math.min(0.4, -lean * 2.4));
        px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a * 255 + 0.5; continue;
      }
      if (mass && K === 1 && L.mass) { // (the rock of the caverns goes up into the dark)
        const u = clamp((q % n) / Q - 0.5, 0, w - 1.001), e = clamp(((q / n) | 0) / Q - 0.5, 0, h - 1.001), i = Math.floor(u), j = Math.floor(e), fx = u - i, fy = e - j, p = j * w + i, d = (mass[p] * (1 - fx) + mass[p + 1] * fx) * (1 - fy) + (mass[p + w] * (1 - fx) + mass[p + w + 1] * fx) * fy;
        const t = smoothstep01(clamp((d - 0.60 + 0.06 * nz) / 0.40, 0, 1)); if (t > 0) lay(sr * 0.5, sg * 0.5, sb * 0.6, L.mass * t);
      }
      if (wf) {
        if (pd && pd[q] < 0.5 && (K === 0 ? pd[q] < 0.01 : K === 2)) { // (a pool: its shallows, its depth and its damp bank on its own scale, its bank's shade on the side of the light, and light on the far one. Its edge is left as sharp as it is cut)
          const p = pd[q], lean = clamp(((pd[q + e2] - pd[q - e2]) * 0.8 + pd[q + e2 * n] - pd[q - e2 * n]) * Q / (3.6 * e2), -1, 1);
          if (K === 0) { const s = clamp(1 + p / (0.26 + 0.10 * nz), 0, 1), g2 = clamp(1 + p / 0.13, 0, 1), deeper = clamp((-p - 0.08) / 0.26 + nz * 0.12, 0, 1); if (deeper > 0) lay(ar, ag, ab, L.abyssA * deeper); if (s > 0) lay(hr, hg, hb, L.shoalA * s * s); if (lean < 0) lay(sr, sg, sb, Math.min(0.5, -lean * 0.6 * g2)); }
          else { const s = clamp(1 - p / (0.34 + 0.10 * nz), 0, 1); if (s > 0) lay(wr, wg, wb, L.wetA * s * s); if (lean > 0 && p > 0.04 && p < 0.2) lay(lr, lg, lb, 0.25 * lean * (1 - Math.abs(p - 0.12) / 0.08)); }
        } else if (K === 0 || (K === 5 && tide)) {
          const d = clamp(1 - 2 * v + nz * 0.10, 0, 1), s = 1 - d; let on = K === 5 ? 1 : 0; // (on: how much of this sample is flat. Along its outline some of it is: all or nothing would end in steps)
          if (tide && fl !== 1) { const u = fl[q] - 0.5; if (u < 0.2 && u > -0.2) on = clamp(0.5 + u / Math.max(0.02, Math.hypot(fl[q + 1] - fl[q - 1], fl[q + n] - fl[q - n]) * 0.75), 0, 1); }
          if (on < 1) { if (s > 0) lay(hr, hg, hb, L.shoalA * s * s * s * (1 - on)); if (d > 0.55) lay(ar, ag, ab, L.abyssA * Math.min(1, (d - 0.55) * 2.2) * (1 - on)); }
          if (on) { const u = clamp(2 - 2 * v + nz * 0.16, 0, 1), [E1, E2] = [tide[0].data, tide[1].data]; E1[o] = wr; E1[o + 1] = wg; E1[o + 2] = wb; E1[o + 3] = 255 * L.wetA * u * u * on + 0.5; E2[o] = hr; E2[o + 1] = hg; E2[o + 2] = hb; E2[o + 3] = 255 * L.shoalA * u * u * u * on + 0.5; }
        } else if ((K === 2 || K === 5) && v < 1) { const s = clamp(2 - 2 * v + nz * 0.16, 0, 1); if (s > 0) { if (K === 2 && has(hot, q)) lay(20, 13, 11, 0.74 * s * (0.4 + 0.6 * s)); else if (K === 2 && has(deep, q)) lay(sr, sg, sb, 0.16 * s * s); else lay(wr, wg, wb, L.wetA * s * s); } }
      }
      if (tilt) { tilt *= tilt > 0 === L.way[2] > 0 ? 1.3 : 0.35; if (tilt > 0) lay(lr, lg, lb, Math.min(0.5, tilt * L.sunA)); else lay(sr, sg, sb, Math.min(0.5, -tilt * L.shadeA)); } // (a ramp's slope, toward the light or away from it: more where that adds to its worn earth, or the two would cancel out)
      const s = clamp(over * 6, 0, 1), dark = (L.shadeA * s + (low > 0 && K && K !== 3 ? Math.min(0.42, low * 1.15) * (1 - 0.6 * s) : 0)) * (K === 3 ? 0.4 : 1);
      if (dark > 0) lay(sr, sg, sb, Math.min(0.72, dark) * (K === 1 ? 0.45 : 1));
      if (low < 0 && K && K !== 3) {
        const lean = ((B[q + e2] - B[q - e2]) * 0.8 + B[q + e2 * n] - B[q - e2 * n]) * lean2, up = Math.min(1, -low * 9); // (more than 0: the land rises away from the light's side, so this side is lit)
        if (lean > 0) { const A1 = Math.min(K === 1 ? 0.17 : L.sunA * 0.72, lean * (K === 1 ? 1.7 : 1.5) * up * (0.75 + 0.5 * nz)); if (A1 > 0) lay(lr, lg, lb, A1); }
        else if (lean < 0) lay(sr, sg, sb, Math.min(K === 1 ? 0.42 : 0.11, -lean * (K === 1 ? 4.2 : 0.7) * up));
      }
      px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a * 255 + 0.5;
    }
  }
  pen.putImageData(im, 0, 0);
  look.light = c; if (tide) look.tide = tide.map((im) => { const c = landCanvas(W, H); c.getContext('2d').putImageData(im, 0, 0); return c; });
  }
}

/**
 * How dark each sample of a chasm's floor lies (W x H of them from x0, y0): it goes down in worn, broken ledges from its walls to its middle, each with
 * a side that catches a little of the light and one that doesn't, and is darker the deeper it lies. (By the place alone, so it goes on from piece to piece.)
 */
function landPit(I, J, x0, y0, W, H, w, h) {
  const Q = LAND.Q, NS = landNoise(), nn = NS.n, P = new Float32Array(w * h), T = new Float32Array(W * H), dark = new Float32Array(W * H), lit = new Float32Array(W * H), at = (N, x, y) => N[((y % nn + nn) % nn) * nn + (x % nn + nn) % nn];
  for (let j = 0, q = 0; j < h; j++) for (let i = 0; i < w; i++, q++) { let v = 0, n = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const r = 10 - a * a - b * b; if (r <= 0) continue; const x = clamp(I + i + a, 0, S.W - 1), y = clamp(J + j + b, 0, S.H - 1); n += r; if (S.terrain[y * S.W + x] === T_CHASM) v += r; } P[q] = v / n; }
  for (let y = 0, q = 0; y < H; y++) { const e = clamp((y0 + y) / Q - 0.5, 0, h - 1.001), j = Math.floor(e), fy = e - j, Y = J * Q + y0 + y; for (let x = 0; x < W; x++, q++) {
    const u = clamp((x0 + x) / Q - 0.5, 0, w - 1.001), i = Math.floor(u), fx = u - i, p = j * w + i, X = I * Q + x0 + x;
    const v = ((P[p] * (1 - fx) + P[p + 1] * fx) * (1 - fy) + (P[p + w] * (1 - fx) + P[p + w + 1] * fx) * fy - 0.35) * 4.4 + 0.85 * at(NS.S, X, Y) + 0.62 * at(NS.B, X, Y) + 0.14 * at(NS.A, X, Y), s = Math.floor(v); // (v: how far down, in ledges)
    T[q] = s + smoothstep01(clamp((v - s - 0.66) / 0.34, 0, 1));
  } }
  for (let y = 0, q = 0; y < H; y++) for (let x = 0; x < W; x++, q++) {
    const l = x ? T[q - 1] : T[q], r = x < W - 1 ? T[q + 1] : T[q], a = y ? T[q - W] : T[q], b = y < H - 1 ? T[q + W] : T[q], lean = ((l - r) * 0.8 + a - b) * Q / 16; // (more than 0: the ground rises away from the light's side)
    const e = clamp(T[q] / 4, 0, 1); dark[q] = clamp(0.24 + 0.5 * e - (lean > 0 ? Math.min(0.2, lean * 0.4) : Math.max(-0.28, lean * 0.6)), 0.1, 0.82);
    if (lean > 0) lit[q] = Math.min(1, lean * 1.4) * (0.15 - 0.08 * e) * clamp(0.5 + 1.6 * at(NS.B, I * Q + x0 + x + 40, J * Q + y0 + y), 0, 1.3); // (broken: here a stretch of it, there none)
  }
  return { dark, lit };
}
/** How much of the 5 x 5 tiles round each of tiles I.., J.. (w x h) is rock (past the map's edge all is). */
function landMass(I, J, w, h) {
  const o = new Float32Array(w * h), W = w + 4, H = h + 4, a = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = I + i - 2, y = J + j - 2; a[j * W + i] = !inMap(x, y) || landKind(tIdx(x, y)) === 1 ? 1 : 0; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let v = 0; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) v += a[(j + y) * W + i + x]; o[j * w + i] = v / 25; }
  return o;
}

/** Where cliff faces hang, the crags' own faces among them, and the worn, lit line of the rims that show none. */
function* landFaces(B0, A, cuts, i0, j0, i1, j1, looks) {
  const { n, m, F, i0: I, j0: J, w, h } = A, Q = LAND.Q, { lv, k } = F, X1 = I + w, Y1 = J + h;
  const at = (x, y) => clamp(Math.round((y - J) * Q), 0, m - 1) * n + clamp(Math.round((x - I) * Q), 0, n - 1);
  const tile = (x, y) => tIdx(clamp(Math.floor(x), 0, S.W - 1), clamp(Math.floor(y), 0, S.H - 1));
  const list = [], G = R.land, NS = landNoise(), nn = NS.n, D = LAND.half, IN = LAND.inn, many = looks.length > 1, n0 = looks.length ? looks[0] : 0; // (lit, dim: the rims' lines, a pair for each look)
  const lits = [], dims = [], lips = [], brims = []; for (const n of many ? looks : [n0]) { lits[n] = new Path2D(); dims[n] = new Path2D(); lips[n] = { edge: new Path2D(), rock: new Path2D(), lit: new Path2D(), any: false }; brims[n] = [0, 1, 2].map(() => new Path2D()); } // (brims: a shore's, faint to bright)
  let n2 = 0, a2 = 0; const skin = (x, y, k) => { if (!many) return n0; const P = landMeet(x, y, k === 1 ? 1 : 2, looks); let a = -1, b = -1; for (const n of looks) if (a < 0 || P[n] > P[a]) { b = a; a = n; } else if (b < 0 || P[n] > P[b]) b = n; n2 = b; a2 = P[b] > 0.04 ? P[b] : 0; return a; }; // (the look its rock has there, and how much shows of the next: n2, a2)
  const noise = (T, x, y) => T[((((y * Q) | 0) % nn + nn) % nn) * nn + (((x * Q) | 0) % nn + nn) % nn];
  for (const mk of A.masks) {
    if (!cuts[mk.id] || mk.open) continue; yield; // (where two kinds of open ground meet is no edge of the land: that border runs on under it)
    for (const P of cuts[mk.id].lines) {
      const e = P.length / 2 - 1; // (closed: point e is point 0)
      const knoll = !mk.rock && mk.id && e < 5.2 * Q / LAND.D ? 0.62 : 1; // (a ledge a tile across is a knoll: a face as tall as a cliff's made a barrel of it)
      const runs = [], rims = []; let run = null, cut = 1; // (cut: a run stops short here, against nothing: its end thins out. Against a crag, a ramp or the next face it stays whole)
      const end = (c = 1) => { if (run) { run.end = c; runs.push(run); } run = null; cut = c; };
      for (let q = 0; q < e; q++) {
        const ax = P[q * 2], ay = P[q * 2 + 1], bx = P[q * 2 + 2], by = P[q * 2 + 3], x = (ax + bx) / 2, y = (ay + by) / 2;
        if ((ax < I + 0.01 && bx < I + 0.01) || (ax > X1 - 0.01 && bx > X1 - 0.01) || (ay < J + 0.01 && by < J + 0.01) || (ay > Y1 - 0.01 && by > Y1 - 0.01)) { end(); continue; }
        // Which way the edge looks is taken over a tile or so: a small notch in a side is no face.
        const u = (q - D + e * 8) % e, v = (q + D + 1) % e, gx = P[v * 2] - P[u * 2], gy = P[v * 2 + 1] - P[u * 2 + 1], gl = Math.hypot(gx, gy) || 1, ox = -gy / gl, oy = gx / gl;
        const inn = at(x - ox * IN, y - oy * IN), out = at(x + ox * IN, y + oy * IN);
        const ln = skin(x - ox * 0.12, y - oy * 0.12, k[inn]), an = a2, bn = n2, lit = lits[ln], dim = dims[ln], line = (p) => { p.moveTo(ax, ay); p.lineTo(bx, by); };
        const pit = k[out] === 4; // (a chasm's rim)
        // The rim of a drop that shows no face (it falls away to the north or the west): bare broken rock along it, wider here and narrower there, that thins out where a face begins.
        const lip = (tall) => {
          const side = (p) => { const u = (p - D + e * 8) % e, v = (p + D) % e, X = P[p * 2], Y = P[p * 2 + 1], dx = P[v * 2] - P[u * 2], dy = P[v * 2 + 1] - P[u * 2 + 1], g = Math.hypot(dx, dy) || 1, w = LAND.lip[0] * tall * clamp(1 + 1.1 * noise(NS.B, X, Y) + 0.7 * noise(NS.A, Y, X), 0.45, 1.7) * smoothstep01(clamp((0.62 - dx / g) / 0.4, 0, 1)); return [X, Y, X + dy / g * w, Y - dx / g * w]; };
          const sun = ox * 0.7 + oy < 0.1; if (sun && noise(NS.B, x, y) + noise(NS.A, y, x) * 0.6 > 0) line(lit);
          rims.push({ ln, ax, ay, bx, by, sun, deep: oy < 0.4, a: side(q), b: side((q + 1) % e) });
        };
        if (mk.id === 0 && !(pit && k[inn] !== 1 && oy > 0.22)) { end(); if (k[inn] === 2) { if (pit && !G.void) lip(1.25); else if (pit) { if (noise(NS.B, x, y) > -0.35) line(ox * 0.7 + oy < 0 ? lit : dim); } else if (k[out] === 3) line(dim); else { const v = noise(NS.A, x, y); if (k[out] === 5) { if (v > 0.25) line(lit); } else if (v > -0.22) line(brims[ln][v > 0.16 ? 2 : v > -0.04 ? 1 : 0]); } } continue; } // (along water it swells and dies away: a line as bright all along would be an outline)
        const full = smoothstep01(clamp((oy - 0.24) / 0.62, 0, 1)); // (a face thins out where its edge turns away)
        let H = 0, top = 0, row = 'low', foot = 1, pd = 0; // (pd: it goes down into a chasm)
        if (mk.id === 0) { // (a chasm's far side: its face, down into the dark or to the near rim)
          H = G.void ? clamp(1.12 + 0.6 * noise(NS.A, x * 0.55, 3.1) + 0.4 * noise(NS.B, x, 7.3), 0.6, 1.5) : 1.75; row = 'tall'; foot = 0; pd = 1; const y0 = Math.max(ay, by); // (adrift in space: an underside as ragged as the rock itself)
          for (let z = 0.12; z < H; z += 1 / Q) if (k[at(x, y0 + z)] !== 4) { H = Math.max(0.1, z - 0.02); break; }
          H *= full; if (noise(NS.A, x, y) > -0.2) line(lit);
        } else if (mk.rock) {
          if (lv[out] > lv[inn]) { end(); continue; } // (it leans on higher ground)
          H = top = LAND.crag; foot = (k[out] !== 2 && k[out] !== 5) || lv[out] < lv[inn] ? 0 : 1;
          // (a crag that stands at a ledge's edge or over a shore goes down to the foot of it in one face)
          for (let z = 0.06; z < 0.46; z += 1 / Q) { const c = at(x, y + z); if (k[c] === 1) break; if (k[c] === 4) { H = top + z + 1.2; row = 'tall'; foot = 0; pd = 1; for (let u = z + 0.1; u < H - top; u += 1 / Q) if (k[at(x, y + u)] !== 4) { H = top + u - 0.02; break; } break; } if (lv[c] < lv[inn]) { H = Math.min(1.5, top + z - 0.06 + Math.min(0.62, (14 / TP) * (lv[inn] - lv[c]))); { const u = k[at(x, y + H - top + 0.06)]; foot = u === 0 || u === 3 ? 0 : 1; } if (H > 0.8) row = 'tall'; break; } }
          H *= full; top *= full;
        } else {
          const low = lv[out], d = mk.e - low;
          if (lv[inn] > mk.e || d <= 0 || k[out] === 1 || pit || (k[inn] !== 1 && k[inn] !== 2)) { end(k[out] === 1 ? 0 : 1); continue; } // (a higher level's edge at the same place has it)
          if (oy > 0.2 && A.rock) { let c = 0; for (let z = 0; z < 0.28 && !c; z += 1 / Q) { const o = at(x, y - z); if (k[o] === 1) c = o; else if (lv[o] < mk.e && z > 0.1) break; } if (c) { const f = F.f[7], dy = f[Math.max(0, c - 2 * n)] - f[Math.min(n * m - 1, c + 2 * n)], dx = f[Math.max(0, c - 2)] - f[Math.min(n * m - 1, c + 2)]; if (dy > 0.8 * Math.hypot(dx, dy) && dy > 0.02) { end(0); continue; } } } // (the crag's own face comes down over it, where it has one: not round its corner)
          let into = -1; if (A.ramps.size) for (const [z, w] of LAND.feel) { const r = A.ramps.get(tile(x + z * ox - w * oy, y + z * oy + w * ox)); if (r && r.e + 1 === mk.e) { const v = landRampIn(r, x, y); if (w && v > 0) continue; into = v + 0.05 * noise(NS.A, y, x); break; } } // (a ramp joins them: the ledge sinks toward its side)
          if (into > 0.17) { end(0); continue; }
          if (into < 0.13) { if (k[inn] === 2 && k[out] !== 0 && k[out] !== 3) { if (oy < 0.62) lip(d > 1 ? 1.25 : 1); } else if (oy < 0.3 && noise(NS.B, x, y) + noise(NS.A, y, x) * 0.6 > -0.05) line(ox * 0.7 + oy < 0 ? lit : dim); } // (a crag's rock has its own edge, and so has a shore)
          H = (d >= 3 ? Math.min(2, 1 + (10 * d + 8 - TP) / TP) : Math.min(0.62, (14 / TP) * d)) * full * knoll * (into > -0.22 ? 1 - smoothstep01((into + 0.22) / 0.39) : 1); row = d >= 3 ? 'tall' : 'low';
          if (H > 0.05) {
            const y0 = Math.max(ay, by); // (never down over ground as high as its top, nor over rock)
            for (let z = 0.12; z < H; z += 1 / Q) { const c = at(x, y0 + z); if (k[c] === 1 || (k[c] === 2 && lv[c] > low)) { H = Math.max(0.1, z - 0.02); break; } }
            { const u = k[at(x, y0 + H + 0.06)]; if (u === 0 || u === 3) foot = 0; }
          }
        }
        if (H < 0.05 || bx <= ax) { if (bx <= ax && run && by !== ay) continue; end(H < 0.05 ? 0 : 1); continue; }
        // (the foot runs straighter than the rim: rock falls forward out of the hollows)
        const yy = D > 3 ? (P[((q - 3 + e * 8) % e) * 2 + 1] + P[((q + 4) % e) * 2 + 1] + P[((q - 6 + e * 8) % e) * 2 + 1] + P[((q + 7) % e) * 2 + 1]) / 4 : (P[((q - 2 + e * 8) % e) * 2 + 1] + P[((q + 3) % e) * 2 + 1]) / 2;
        if (!run) { run = []; run.len = 0; run.cut = cut; }
        run.len += bx - ax;
        run.push({ ax, ay: ay - top, bx, by: by - top, top, H: Math.max(H * 0.7, H + clamp((yy - y) * 0.7, -0.12, 0.12)), lit: ox < -0.35 ? 0 : ox < 0.3 ? 1 : ox < 0.7 ? 2 : 3, row, foot, pd, n: ln, n2: bn, a2: an });
      }
      end();
      landRims(rims, lips);
      landRuns(runs, mk.rock, list, dims, i0, j0, i1, j1);
    }
  }
  // (from the back to the front, each a slice of the strip, sheared to its piece of the edge)
  list.sort((p, q) => p.ay + p.by - q.ay - q.by);
  B0.faces = list; B0.lit = lits; B0.dim = dims; B0.lips = lips; B0.brim = brims;
}
/** The bare rock along one closed edge (landFaces: lip), stretch by stretch: none for a scrap beside a face, which would be a square patch, and the dark below a stretch is one line, in the look at its middle. */
function landRims(rims, lips) {
  const n = rims.length, on = (a, b) => a.bx === b.ax && a.by === b.ay; if (!n) return;
  let k = 0; if (on(rims[n - 1], rims[0])) { while (k < n - 1 && on(rims[k], rims[k + 1])) k++; k = (k + 1) % n; } // (an edge may begin in the middle of a stretch)
  for (let q = 0; q < n;) {
    const run = [rims[(k + q) % n]]; let len = 0; while (++q < n && on(run[run.length - 1], rims[(k + q) % n])) run.push(rims[(k + q) % n]);
    for (const s of run) len += Math.hypot(s.bx - s.ax, s.by - s.ay); if (len < 0.55) continue;
    const d = lips[run[run.length >> 1].ln]; let pen = null; d.any = true;
    for (const s of run) {
      const L = lips[s.ln], { a, b } = s; L.any = true;
      if (s.deep) { if (!pen || !on(pen, s)) d.edge.moveTo(s.ax, s.ay); d.edge.lineTo(s.bx, s.by); pen = s; }
      for (const p of s.sun ? [L.rock, L.lit] : [L.rock]) { p.moveTo(a[0], a[1]); p.lineTo(a[2], a[3]); p.lineTo(b[2], b[3]); p.lineTo(b[0], b[1]); p.closePath(); }
    }
  }
}
/**
 * Which way each piece of a run of faces looks (lit: 0 toward the light .. 3 away from it): the middle one of all that lies within LAND.facet of it. A
 * narrower stretch that looks another way than both its neighbors is no face of its own: cut from another place in the strip and in another shade, it
 * would be an upright bar in the rock. A corner that turns step by step stays as it is.
 */
function landFacing(run) {
  const W = LAND.facet, lits = run.map((p) => p.lit); if (lits.every((l) => l === lits[0])) return;
  for (let k = 0; k < run.length; k++) {
    const x = (run[k].ax + run[k].bx) / 2, sum = [0, 0, 0, 0]; let all = 0;
    const add = (q) => { const o = run[q], w = o && Math.min(o.bx, x + W) - Math.max(o.ax, x - W); if (!(w > 0)) return false; sum[lits[q]] += w; all += w; return true; };
    for (let q = k; add(q); q--); for (let q = k + 1; add(q); q++);
    let l = 0; for (let z = sum[0]; l < 3 && z < all / 2; z += sum[l]) l++;
    if (all) run[k].lit = l;
  }
}
/** The faces along one edge, run by run, tidied into `list`: no scraps, no sudden steps in how far they hang down, and ends that thin out. */
function landRuns(runs, rock, list, dims, i0, j0, i1, j1) {
  const n = runs.length, by = (a, b) => { const p = a[a.length - 1], o = b[0]; return Math.hypot(o.ax - p.bx, o.ay + o.top - p.by - p.top) < 0.45; };
  const next = runs.map((r, q) => n > 1 && by(r, runs[(q + 1) % n]));
  for (let q = 0; q < n; q++) {
    const run = runs[q]; let len = run.len, a = q, b = q;
    for (let z = 1; z < n && next[(a - 1 + n) % n]; z++) { a = (a - 1 + n) % n; if (a === q) break; len += runs[a].len; }
    for (let z = 1; z < n && next[b]; z++) { b = (b + 1) % n; if (b === q) break; len += runs[b].len; }
    if (len <= (rock ? 0.3 : 0.7)) { if (!rock) for (const p of run) { const dim = dims[p.n]; dim.moveTo(p.ax, p.ay + p.top); dim.lineTo(p.bx, p.by + p.top); } continue; } // (a scrap of cliff reads as nothing: the edge's own line will do)
    const c0 = run.cut && !next[(q - 1 + n) % n], c1 = run.end && !next[q];
    landFacing(run);
    const drop = (p, o) => { p.H = Math.min(p.H, o.H + 0.02 + Math.max(0.8, 1.5 * p.H) * (p.bx - p.ax)); }; // (how far it hangs down changes by a slope, not a step)
    for (let k = 1; k < run.length; k++) drop(run[k], run[k - 1]);
    for (let k = run.length - 2; k >= 0; k--) drop(run[k], run[k + 1]);
    for (let z = 0, k = 0; k < run.length; k++) { const p = run[k], w = p.bx - p.ax, x = z + w / 2, d = Math.min(c0 ? x : 9, c1 ? run.len - x : 9); z += w; if (d < 0.4) { const m = 0.25 + 0.75 * smoothstep01(d / 0.4), o = p.top * (1 - m); p.H *= m; p.ay += o; p.by += o; } }
    const hang = run.map((p, k) => (k && Math.abs(run[k - 1].H - p.H) < 0.4 ? (run[k - 1].H + p.H) / 2 : p.H)); // (how far it hangs down between one piece and the next)
    for (let k = 0; k < run.length; k++) {
      const h0 = hang[k], p = run[k], o = run[k + 1]; // (two short pieces alike are one)
      if (o && o.row === p.row && o.lit === p.lit && o.foot === p.foot && o.pd === p.pd && o.n === p.n && !o.a2 && !p.a2 && Math.abs(o.H - p.H) < 0.07 && Math.abs((p.by - p.ay) * (o.bx - o.ax) - (o.by - o.ay) * (p.bx - p.ax)) < 0.004) { p.bx = o.bx; p.by = o.by; p.H = (p.H + o.H) / 2; k++; }
      if (p.bx > i0 - 0.1 && p.ax < i1 + 0.1 && Math.min(p.ay, p.by) - 0.2 < j1 && Math.max(p.ay, p.by) + p.H + 0.6 > j0) {
        // (where its foot climbs or falls fast it is hung in narrower slices, or the foot goes in stairs)
        const h1 = k + 1 < run.length && Math.abs(run[k + 1].H - p.H) < 0.4 ? hang[k + 1] : p.H, m = Math.min(4, Math.ceil(Math.abs(h1 - h0) / 0.05)); if (m < 2) { list.push(p); continue; }
        for (let z = 0; z < m; z++) list.push({ ...p, ax: p.ax + (p.bx - p.ax) * z / m, ay: p.ay + (p.by - p.ay) * z / m, bx: p.ax + (p.bx - p.ax) * (z + 1) / m, by: p.ay + (p.by - p.ay) * (z + 1) / m, H: h0 + (h1 - h0) * (z + 0.5) / m });
      }
    }
  }
}
/** One piece p of a cliff: a slice of strip `row` in look n, `top` tiles of it over the edge and H down from it, sheared to its piece of the edge. */
function landSlice(ctx, p, dy, row, top, H, shade, n, px, i0, j0, i1, j1) {
  const dx = p.bx - p.ax; if (dx < 0.003 || p.bx < i0 || p.ax > i1 || Math.min(p.ay, p.by) - 0.2 > j1 || Math.max(p.ay, p.by) + p.H + 0.6 < j0) return;
  if (R.land.at) landUse(n);
  // (where the edge runs on a diagonal the rock is taken along the edge, not straight across the map: else it smears)
  const c = landCliff(px, shade), u = c.k, turn = LAND.turn[p.lit], [ry, rh] = LAND.rows[row], sw = c.width, sx = (((p.ax + turn * p.ay) * u) % sw + sw) % sw, sl = Math.max(0.35 * dx, dx + turn * (p.by - p.ay)), hh = Math.min(H + top, rh / LAND.face);
  ctx.save(); ctx.transform(1, clamp((p.by - p.ay) / dx, -6, 6), 0, 1, p.ax, p.ay + dy - top);
  ctx.drawImage(c, sx, ry * u / LAND.face, Math.min(sw - sx, sl * u + 0.6), hh * u, 0, 0, dx + 0.6 / u, hh); ctx.restore();
}
/** The bare rock along the rims in look n (landFaces: lip), at the size they're painted: a dark line below them on the low side, the biome's own rock, and the light along those that face it. */
function landLip(ctx, l, n, px) {
  if (!l.any) return; if (R.land.at) landUse(n); const L = R.land.L, [, dark, tone, light] = LAND.lip, c = landScaled('rock', 8 * px, 8 * px), p = landPic('lip' + px, () => ctx.createPattern(c, 'repeat')); ctx.lineCap = ctx.lineJoin = 'round';
  for (const [w, a] of px < 64 ? [[0.30, 0.3], [0.17, 0.45], [0.08, 0.6]] : [[0.34, 0.10], [0.28, 0.14], [0.22, 0.20], [0.16, 0.26], [0.11, 0.35], [0.06, 0.44]]) { // (close up in finer steps: no line shows in it)
    ctx.lineWidth = w; ctx.strokeStyle = `rgba(${L.shade.join()},${dark * a})`; ctx.stroke(l.edge); }
  const m = new DOMMatrix(); m.scaleSelf(4 / c.width, 4 / c.width); p.setTransform(m); ctx.fillStyle = p; ctx.fill(l.rock); // (its rock half as large as the crags': it is seen in a hand's breadth)
  ctx.fillStyle = `rgba(${L.sun.join()},${tone})`; ctx.fill(l.rock);
  ctx.fillStyle = `rgba(${L.rim},${light})`; ctx.fill(l.lit); ctx.lineCap = 'round';
}
/** Where an oil seep runs down over a rim, it lies on the bare rock there as well, which just shows through it: without this a pale strip would run across the oil. */
function landOiled(ctx, B, i0, j0, i1, j1) {
  if (!SEEP.list.some((sp) => sp.ox < i1 && sp.ox + sp.W > i0 && sp.oy < j1 && sp.oy + sp.H > j0)) return;
  B.lips.forEach((l, n) => { if (!l.any) return; if (R.land.at) landUse(n); ctx.save(); ctx.clip(l.rock); ctx.globalAlpha = 0.86; landSeeps(ctx, i0, j0, i1, j1); ctx.restore(); });
}
/** Hang block B's cliffs: the rims' lines, the faces and the rubble at their feet. */
function landHang(ctx, B, px, i0, j0, i1, j1) {
  const list = B.faces, G = R.land;
  ctx.lineCap = 'round';
  B.lips.forEach((l, n) => landLip(ctx, l, n, px));
  B.lit.forEach((lit, n) => { const L = G.looks[n].L; ctx.lineWidth = 0.055; ctx.strokeStyle = `rgba(${L.shade.join()},0.42)`; ctx.stroke(B.dim[n]); ctx.lineWidth = 0.032; ctx.strokeStyle = `rgba(${L.rim},0.42)`; ctx.stroke(lit); B.brim[n].forEach((P, k) => { ctx.lineWidth = 0.022 + 0.004 * k; ctx.strokeStyle = `rgba(${L.rim},${0.12 + 0.13 * k})`; ctx.stroke(P); }); });
  if (!G.void) landOiled(ctx, B, i0, j0, i1, j1);
  const draw = (p, dy, row, top, H, shade) => { slice(p, dy, row, top, H, shade, p.n); if (p.a2) { ctx.globalAlpha = p.a2; slice(p, dy, row, top, H, shade, p.n2); ctx.globalAlpha = 1; } }; // (where two regions meet, the other's rock over it)
  const slice = (p, dy, row, top, H, shade, n) => landSlice(ctx, p, dy, row, top, H, shade, n, px, i0, j0, i1, j1);
  if (B.gloom && !G.void) { // (what goes down into a chasm, and the dark over it: before the rest)
    for (const p of list) if (p.pd) draw(p, 0, p.row, LAND.rim, p.H, p.lit);
    const q = B.q, c = B.gloom; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(c, 0.5, 0.5, c.width - 1, c.height - 1, B.x - q, B.y - q, (c.width - 1) * q, (c.height - 1) * q);
  }
  for (const p of list) if (!p.pd) draw(p, 0, p.row, LAND.rim, p.H, p.lit); else if (p.top) draw(p, 0, 'low', LAND.rim, p.top, p.lit); // (a crag over a chasm: what of it stands above the rim)
  const fh = LAND.rows.foot[1] / LAND.face;
  for (const p of list) if (p.foot) draw(p, p.H, 'foot', fh * LAND.footLine, fh * (1 - LAND.footLine), 1);
}

/**
 * Where the lava runs molten, inside its crust (landLava): B.crust, for the bake { path, out: all but it }; B.flow, the same within
 * the block alone, for the living lava that moves in it (landMolten). No molten lava under a cliff's hanging face.
 */
function landFlow(B0, A, i0, j0, i1, j1) {
  const { n, m, F, i0: I, j0: J } = A, Q = LAND.Q, N = n * m, f = F.f[8], f0 = F.f[0], many = A.open & (A.open - 1), fl = many ? F.f[8 + O_LAVA] : null, NS = landNoise(), nn = NS.n;
  for (let y = 0, q = 0; y < m; y++) { const ny = ((((J * Q + y) % nn) + nn) % nn) * nn; for (let x = 0; x < n; x++, q++) {
    let g = 1 - f0[q]; if (fl && fl[q] < g) g = fl[q]; if (g < 0.5) { f[q] = 0; continue; }
    const z = ny + (((I * Q + x) % nn) + nn) % nn; f[q] = g - 0.17 - 0.20 * NS.B[z] - 0.07 * NS.A[z] - 0.05 * (hash2(((x + I * Q) >> 1) % 512, ((y + J * Q) >> 1) % 512, 7301) - 0.5);
  } }
  const box = landFordBox(A.i0, A.j0, A.i0 + A.w, A.j0 + A.h); // (at a ford the crust has closed over it: a dark way across, which bears a robot)
  if (box) { const on = landFordOn(box); for (let y = Math.max(0, (box[1] - J) * Q); y <= Math.min(m - 1, (box[3] - J) * Q); y++) for (let x = Math.max(0, (box[0] - I) * Q); x <= Math.min(n - 1, (box[2] - I) * Q); x++) { const q = y * n + x; if (f[q] > 0) f[q] -= 1.5 * clamp(on(I + x / Q, J + y / Q) - 0.12, 0, 1); } }
  for (const p of B0.faces) { // (under the faces, and a little crust at their feet)
    const x0 = Math.max(0, Math.floor((p.ax - I) * Q)), x1 = Math.min(n - 1, Math.ceil((p.bx - I) * Q));
    for (let x = x0; x <= x1; x++) { const u = clamp((x / Q + I - p.ax) / (p.bx - p.ax), 0, 1), t = p.ay + (p.by - p.ay) * u, y0 = Math.max(0, Math.floor((t - J) * Q)), y1 = Math.min(m - 1, Math.ceil((t + p.H + 0.10 - J) * Q)); for (let y = y0; y <= y1; y++) f[y * n + x] = Math.min(f[y * n + x], 0.3); }
  }
  const made = (box) => { // (a molten spot too small to be anything is left crusted over; rim: the lava's own edge, without the sides of what was looked at)
    let mark = 7; const path = new Path2D(), rim = new Path2D(), [a, b, c, d] = box || [A.i0, A.j0, A.i0 + A.w, A.j0 + A.h];
    for (const P of landCut(A, 8, box).lines) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, pen = 0; for (let k = 0; k < P.length; k += 2) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); y0 = Math.min(y0, P[k + 1]); y1 = Math.max(y1, P[k + 1]); }
      if (Math.max(x1 - x0, y1 - y0) < 0.45 && x0 > a && y0 > b && x1 < c && y1 < d) continue;
      for (const v of P) mark = (mark * 31 + Math.round(v * 512)) | 0; path.moveTo(P[0], P[1]); for (let k = 2; k < P.length; k += 2) path.lineTo(P[k], P[k + 1]); path.closePath();
      const side = (k) => P[k] <= a || P[k] >= c || P[k + 1] <= b || P[k + 1] >= d; for (let k = 0; k + 3 < P.length; k += 2) { if (side(k) && side(k + 2)) { pen = 0; continue; } if (!pen) rim.moveTo(P[k], P[k + 1]); rim.lineTo(P[k + 2], P[k + 3]); pen = 1; }
    }
    return { path, rim, mark };
  };
  const c = made(null), out = new Path2D(), w = made([i0, j0, i1, j1]); out.rect(A.i0 - 1, A.j0 - 1, A.w + 2, A.h + 2); out.addPath(c.path);
  B0.crust = { path: c.path, rim: c.rim, out }; B0.flow = w.path; B0.rim = w.rim; B0.flowed = w.mark; // (flowed: its shape as a number, to see whether it has changed: landKeep)
}
/**
 * The living lava's shape in one chunk of its own (js/fx.js, lavaLife: LAVA_CHUNK tiles a side), from the outlines of the blocks in it:
 * ch.parts, for each body of lava what it fills, and ch.clip, what is its (where two bodies meet, or a bridge crosses: landSeam).
 * Made when it's first seen; a block whose outlines aren't worked out yet stands in with plain tiles.
 */
function landMolten(L, ch) {
  const G = R.land; if (ch.full || !G || G.of !== S) return;
  const W = G.W, N8 = LAVA_CHUNK / 8, of = []; let ready = 0;
  for (let b = 0; b < N8; b++) for (let a = 0; a < N8; a++) {
    const x = ch.c * N8 + a, y = ch.r * N8 + b; if (x * 8 >= G.W || y * 8 >= G.H) { ready++; continue; }
    const id = y * 4096 + x; let B = G.blocks.get(id); if (!B && !G.later.has(id) && L.madeAt !== R.time) { L.madeAt = R.time; B = landBlock(x, y); }
    if (B) ready++; of.push([x * 8, y * 8, B]);
  }
  if (ch.ready === ready) return;
  ch.ready = ready; ch.full = ready === N8 * N8; ch.parts = new Map(); ch.clip = null; ch.rim = new Path2D();
  const P = new Path2D(), own = new Set(); let cut = 0;
  const x0 = ch.c * LAVA_CHUNK, y0 = ch.r * LAVA_CHUNK, x1 = Math.min(G.W, x0 + LAVA_CHUNK), y1 = Math.min(G.H, y0 + LAVA_CHUNK), span = (t) => S.road[t] || (S.rail && S.rail[t]);
  for (const [i, j, B] of of) {
    if (B && B.flow === 1) P.rect(i, j, 8, 8); else if (B) { if (B.flow) { P.addPath(B.flow); ch.rim.addPath(B.rim); } } else for (let b = j; b < Math.min(G.H, j + 8); b++) for (let a = i; a < Math.min(G.W, i + 8); a++) if (L.body[b * W + a] >= 0) P.rect(a, b, 1, 1);
  }
  const whose = (i, j) => { const t = j * W + i; if (L.body[t] >= 0) return L.body[t]; for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (inMap(i + a, j + b) && L.body[t + b * W + a] >= 0) return L.body[t + b * W + a]; return -1; };
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const t = j * W + i, g = whose(i, j); if (g >= 0) own.add(g); if (L.body[t] >= 0 && span(t)) cut = 1; }
  if (own.size > 1 || cut) { ch.clip = new Map(); for (const g of own) ch.clip.set(g, new Path2D()); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const g = whose(i, j); if (g >= 0 && !(S.terrain[j * W + i] === T_WATER && span(j * W + i))) landSeam(ch.clip.get(g), i, j, g, whose); } }
  for (const g of own) ch.parts.set(g, P);
}
/** Tile (i, j) of body g into its clip (landMolten): a side where another body begins runs along a line that wanders, the same one for both. */
function landSeam(P, i, j, g, whose) {
  const other = (a, b) => { if (!inMap(a, b)) return false; const o = whose(a, b); return o >= 0 && o !== g; };
  const s = [other(i, j - 1), other(i + 1, j), other(i, j + 1), other(i - 1, j)];
  const far = (a, b) => { let v = -1; for (const [x, y] of [[a - 1, b - 1], [a, b - 1], [a - 1, b], [a, b]]) { const o = inMap(x, y) ? whose(x, y) : -1; if (o < 0) continue; if (v < 0) v = o; else if (o !== v) return true; } return false; };
  const at = (a, b) => (far(a, b) ? [a + 0.66 * (hash2(a, b, 1471) - 0.5), b + 0.66 * (hash2(a, b, 1473) - 0.5)] : [a, b]);
  if (!s[0] && !s[1] && !s[2] && !s[3] && !far(i, j) && !far(i + 1, j) && !far(i, j + 1) && !far(i + 1, j + 1)) { P.rect(i, j, 1, 1); return; }
  const c = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], N = 7; P.moveTo(...c[0]);
  for (let k = 0; k < 4; k++) {
    const flip = k > 1, a = c[flip ? (k + 1) & 3 : k], b = c[flip ? k : k + 1], L = [], key = k & 1 ? 1481 : 1483, u = k === 1 ? i + 1 : i, v = k === 2 ? j + 1 : j; // (each side from its own west or north end, so that both tiles draw the same)
    if (s[k]) for (let n = 1; n < N; n++) { const q = n / N, w = 0.2 * (hash2(u * 8 + n, v * 8, key) - 0.5) * Math.min(1, 4 * q * (1 - q) + 0.3), dx = b[0] - a[0], dy = b[1] - a[1]; L.push([a[0] + dx * q - dy * w, a[1] + dy * q + dx * w]); }
    if (flip) { L.reverse(); L.push(a); } else L.push(b); for (const p of L) P.lineTo(...p);
  }
  P.closePath();
}
/** The Hollow's big pieces over tiles i0..i1 x j0..j1, or their glow (hollowDecor, js/render.js): a hanging Crystal mass wherever the floor isn't (its own platform and the chasm round it), a chamber's floor on open ground alone. */
function landDecor(ctx, B, i0, j0, i1, j1, glow) {
  const D = hollowDecor(); if (!D) return;
  for (const d of D) {
    if (d.x + d.r < i0 || d.x - d.r > i1 || d.y + d.r < j0 || d.y - d.r > j1) continue;
    const art = ART[d.kind + (glow ? '-glow' : '') + '-hollow']; if (!art) continue;
    ctx.save(); ctx.beginPath(); ctx.rect(i0, j0, i1 - i0, j1 - j0); ctx.clip();
    if (d.kind === 'floater') {
      const top = (B.levels || []).find((l) => l.e === 3); if (B.land) { const P = new Path2D(); P.rect(i0 - 9, j0 - 9, 26, 26); P.addPath(B.land); if (top && top.C) P.addPath(top.C); ctx.clip(P, 'evenodd'); } else if (B.dry && !(S.elev[tIdx(i0, j0)] >= 3)) { ctx.restore(); continue; }
    } else { if (B.one === 1 || !B.dry) { ctx.restore(); continue; } if (B.land) ctx.clip(B.land); if (B.bare) ctx.clip(B.bare, 'evenodd'); }
    ctx.scale(1 / TP, 1 / TP); drawArt(ctx, art, d.x * TP, d.y * TP, TP);
    if (glow && d.kind === 'chamber' && ART['chamber-hollow']) { ctx.globalAlpha = 0.22; drawArt(ctx, ART['chamber-hollow'], d.x * TP, d.y * TP, TP); } // (its rows catch a little of the Bloom's light)
    ctx.restore();
  }
}
/** The faint light along the edges the Bloom lights in the Hollow, on block B's own outlines: a black lake's shore, a chasm's lip, the foot of the rock. */
function landLips(ctx, B, i0, j0, i1, j1) {
  if (B.rough) return; ctx.save(); ctx.beginPath(); ctx.rect(i0, j0, i1 - i0, j1 - j0); ctx.clip(); ctx.lineJoin = 'round';
  const soft = (path, rgb, a, w) => { for (const f of [1, 0.62, 0.3]) { ctx.lineWidth = 2 * w * f; ctx.strokeStyle = `rgba(${rgb},${a / 3})`; ctx.stroke(path); } };
  if (B.land) for (const v of B.open) {
    ctx.save(); if (v.o === O_CHASM) { ctx.clip(B.land); if (B.bare) ctx.clip(B.bare, 'evenodd'); } else ctx.clip(B.water, 'evenodd');
    if (v.clip) { const P = new Path2D(); P.addPath(v.clip); ctx.clip(P); } // (its own shores alone)
    soft(B.land, v.o === O_CHASM ? '150,100,240' : '140,110,240', v.o === O_CHASM ? 0.42 : 0.5, v.o === O_CHASM ? 0.16 : 0.2); ctx.restore();
  }
  if (B.crag && B.one !== 1) { ctx.save(); if (B.land) ctx.clip(B.land); ctx.clip(B.bare, 'evenodd'); ctx.translate(0, LAND.crag); soft(B.crag, '120,80,200', 0.24, 0.22); ctx.restore(); }
  ctx.restore();
}
/** What the moonlight picks out after dark, so that the lie of the land can still be read: the edge of each level, the outline of rock, a shore, and the worn lanes up a ramp. */
function landMoon(ctx, B, i0, j0, i1, j1) {
  if (B.rough || !B.dry || B.one === 1) return; const M = LAND.look[R.biome] && LAND.look[R.biome].moon || LAND.moon; ctx.save(); ctx.beginPath(); ctx.rect(i0, j0, i1 - i0, j1 - j0); ctx.clip(); ctx.lineJoin = 'round';
  const line = (path, a, w) => { ctx.lineWidth = w * 2.4; ctx.strokeStyle = `rgba(140,164,208,${a * 0.4})`; ctx.stroke(path); ctx.lineWidth = w; ctx.strokeStyle = `rgba(150,172,212,${a})`; ctx.stroke(path); };
  const top = (path, a) => { ctx.save(); ctx.clip(path); ctx.translate(0.035, 0.045); line(path, a, 0.07); ctx.restore(); }; // (from the north-west, as the sun is: along the edges that face it, on the high side)
  if (B.land && !S.hollow) { const w = B.open.find((v) => v.o === O_WATER); if (w) { ctx.save(); if (w.clip) ctx.clip(w.clip); line(B.coast || B.land, M[0], 0.07); if (B.pools) line(B.pools, Math.min(1, M[0] * 2.4), 0.06); ctx.restore(); } }
  if (B.land && !S.hollow && !R.void) { const c = B.open.find((v) => v.o === O_CHASM); if (c) { ctx.save(); if (c.clip) ctx.clip(c.clip); top(B.land, M[2]); ctx.restore(); } } // (a chasm's near rim)
  // (a tidal flat while it is dry: often the only way across, so it lies paler than the marsh and the water beside it)
  const fl = B.open.find((v) => v.o === O_FLAT); if (fl && !frostMap(S.settings)) { const P = new Path2D(); let n = 0; for (let j = Math.max(0, j0 - 1); j < Math.min(S.H, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(S.W, i1 + 1); i++) { const t = tIdx(i, j); if (S.tidal && S.tidal[t] && S.terrain[t] !== T_WATER) { P.rect(i - 0.5, j - 0.5, 2, 2); n++; } }
    if (n) { ctx.save(); ctx.clip(P); if (fl.clip) ctx.clip(fl.clip); if (B.land) { const L = new Path2D(); L.rect(i0 - 9, j0 - 9, i1 - i0 + 18, j1 - j0 + 18); L.addPath(B.land); ctx.clip(L, 'evenodd'); } ctx.fillStyle = `rgba(150,172,212,${M[5]})`; ctx.fillRect(i0, j0, i1 - i0, j1 - j0); ctx.restore(); } }
  if (B.land) ctx.clip(B.land);
  if (B.crag) top(B.crag, M[1]);
  if (B.bare) ctx.clip(B.bare, 'evenodd');
  if (M[4]) { ctx.fillStyle = `rgba(150,172,212,${M[4]})`; for (let e = 1; e <= B.hi; e++) { const l = B.levels && B.levels.find((v) => v.e === e); if (!l) ctx.fillRect(i0, j0, i1 - i0, j1 - j0); else if (l.C) ctx.fill(l.C); } } // (the open high ground lies in more of it than the hollows; never rock: a piece of nothing but rock has none, and its neighbour's would end at the piece's straight side)
  for (const l of B.levels || []) if (l.C) {
    const on = B.ways ? B.ways.filter((r) => r[2] + 1 === l.e || r[2] === l.e) : []; if (on.length) { const P = new Path2D(); P.rect(i0 - 2, j0 - 2, i1 - i0 + 4, j1 - j0 + 4); for (const [i, j, , d] of on) { const a = d[0] ? 0.4 : 0, b = d[1] ? 0.4 : 0; P.rect(i - a, j - b, 1 + 2 * a, 1 + 2 * b); } ctx.save(); ctx.clip(P, 'evenodd'); }
    top(l.C, M[2]); if (on.length) ctx.restore(); // (a ramp breaks the ledge's line, round its head and foot too)
  }
  ctx.globalAlpha = M[3]; for (const [i, j] of B.ways || []) { const t = tIdx(i, j); if (i >= i0 - 1 && i <= i1 && j >= j0 - 1 && j <= j1 && !S.road[t] && !(S.rail && S.rail[t])) landRamp(ctx, i, j, 32, 1); } // (ways: those just outside too, whose worn earth runs over into it) ctx.globalAlpha = 1;
  ctx.restore();
}
/** The night glow of tiles i0..i1 x j0..j1's ground and water (glowTiles, js/render.js), each inside its own outline. */
function landGlow(ctx, i0, j0, i1, j1) {
  const G = R.land; ctx.save(); ctx.scale(TP, TP);
  for (let b = j0 >> 3; b <= j1 >> 3; b++) for (let a = i0 >> 3; a <= i1 >> 3; a++) {
    const x0 = Math.max(i0, a * 8), y0 = Math.max(j0, b * 8), x1 = Math.min(i1 + 1, a * 8 + 8), y1 = Math.min(j1 + 1, b * 8 + 8);
    const id = b * 4096 + a; if (G.later.has(id) && !G.blocks.has(id)) landShine(ctx, landRough(x0, y0, x1, y1), x0, y0, x1, y1);
    else landParts(a, b, x0, y0, x1, y1).forEach(([B, ...r], k, all) => { ctx.save(); for (const o of all.slice(k + 1)) { const P = new Path2D(); P.rect(x0, y0, x1 - x0, y1 - y0); P.rect(o[1], o[2], o[3] - o[1], o[4] - o[2]); ctx.clip(P, 'evenodd'); } landShine(ctx, B, ...r); ctx.restore(); }); // (light adds up: each piece keeps to its own place)
  }
  ctx.restore();
}
/** (landGlow, inside: tiles x0..x1 x y0..y1 from B.) */
function landShine(ctx, B, x0, y0, x1, y1) {
  const G = R.land;
    const one = (g, l) => {
      const look = G.looks[l.n].b, lay = (key, path, not, skip) => {
        const nl = lakeGlowArt(key), im = nl || ART[key]; if (!im) return; const N = LAND.glowPat || (LAND.glowPat = new Map()); let p = N.get(im.img); if (!p) N.set(im.img, p = g.createPattern(im.img, 'repeat'));
        const P = new Path2D(); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (!skip(tIdx(i, j))) P.rect(i, j, 1, 1);
        g.save(); g.clip(P); if (l.clip) g.clip(l.clip); if (path) g.clip(path, not ? 'evenodd' : 'nonzero'); if (!not && B.bare) g.clip(B.bare, 'evenodd');
        const n = (nl ? 16 : 4) / im.img.width, m = new DOMMatrix(); m.scaleSelf(n, n); p.setTransform(m); g.fillStyle = p; g.fillRect(x0, y0, x1 - x0, y1 - y0); if (nl) lakeGlowVary(g); g.restore(); };
      if (B.dry && B.one !== 1) lay('ground-glow-' + look, B.land, false, (t) => S.road[t] || S.bAt[t]);
      if (B.open.some((v) => v.o === O_WATER || v.o === O_LAVA) && !(look === 'volcanic' && lavaLive())) lay('water-glow-' + look, B.water, true, (t) => S.road[t] || (lavaLive() && lavaSurface(t)) || (S.terrain[t] !== T_WATER && landOpen(t)));
    };
    if (B.looks.length < 2 || !B.looks[1].mask) for (const l of B.looks) one(ctx, l);
    else if (B.looks.some((l) => ART['ground-glow-' + G.looks[l.n].b] || ART['water-glow-' + G.looks[l.n].b])) { // (where two regions meet, each as far as its ground shows)
      const k = GLOW_PX, w = (x1 - x0) * k, h = (y1 - y0) * k, q = B.q, C = LAND.glowC || (LAND.glowC = [0, 0].map(() => landCanvas(8 * k, 8 * k).getContext('2d', { willReadFrequently: true })));
      for (const g of C) { g.globalCompositeOperation = 'source-over'; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 8 * k, 8 * k); g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); }
      const cut = (g, m, op) => { g.globalCompositeOperation = op; g.drawImage(m, 0.5, 0.5, m.width - 1, m.height - 1, B.x - q, B.y - q, (m.width - 1) * q, (m.height - 1) * q); g.globalCompositeOperation = 'source-over'; };
      for (const l of B.looks) { if (!l.mask) { one(C[0], l); continue; } cut(C[0], l.mask, 'destination-out'); C[1].clearRect(x0, y0, x1 - x0, y1 - y0); one(C[1], l); cut(C[1], l.mask, 'destination-in'); C[0].globalCompositeOperation = 'lighter'; C[0].drawImage(C[1].canvas, 0, 0, w, h, x0, y0, x1 - x0, y1 - y0); C[0].globalCompositeOperation = 'source-over'; }
      ctx.drawImage(C[0].canvas, 0, 0, w, h, x0, y0, x1 - x0, y1 - y0);
    }
    if (S.hollow) { landDecor(ctx, B, x0, y0, x1, y1, true); landLips(ctx, B, x0, y0, x1, y1); }
    landMoon(ctx, B, x0, y0, x1, y1);
}

/** Small stones, gravel and tufts, by the place alone: more of them at the foot of rock and cliffs and in a few stony fields. */
function landBits(ctx, i0, j0, i1, j1, px) {
  const G = R.land, W = G.W, of = () => landScaled('bits', px >= 128 ? 640 : px * 5, px >= 128 ? 320 : px * 2.5); let sheet = G.at ? null : of(); const Z = (px >= 128 ? 640 : px * 5) / 8;
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const t = j * W + i;
    if (S.terrain[t] !== T_GROUND || S.road[t] || S.res[t] || S.ramp[t] || S.bAt[t] || (S.rail && S.rail[t]) || (S.fert && S.fert[t]) || (S.tidal && S.tidal[t]) || (G.void && landDeck(t))) continue;
    if (G.at) { landUseAt(t); sheet = of(); }
    const e = S.elev[t], up = j ? t - W : t, rise = S.terrain[up] === T_GROUND ? S.elev[up] - e : 0, rk = (q) => (S.terrain[q] === T_ROCK ? 1 : 0);
    if (rise >= 3 || (j > 1 && S.terrain[t - 2 * W] === T_GROUND && S.elev[t - 2 * W] - e >= 3)) continue; // (a tall face lies over it)
    const near = (i ? rk(t - 1) + (S.terrain[t - 1] === T_GROUND && S.elev[t - 1] > e ? 1 : 0) : 0) + (i < W - 1 ? rk(t + 1) : 0) + (j ? rk(up) + (rise > 0 ? 1 : 0) : 0) + (j < G.H - 1 ? rk(t + W) * 0.4 : 0);
    const wet = (i && !S.terrain[t - 1] === T_WATER) ? 1 : 0, field = clamp((fbm(i / 6, j / 6, 6121, 3) - 0.53) * 5, 0, 1), dy = rise > 0 ? 0.42 * Math.min(1.45, rise) : 0;
    const put = (n, p, row, big, small) => {
      for (let q = 0; q < n; q++) {
        if (hash2(i * 5 + q, j * 7 - q, 6200 + row) > p) continue;
        const s = small + (big - small) * hash2(j - q, i + 3 * q, 6210 + row) ** 2.2, c = Math.floor(hash2(i - q, j + 11 * q, 6220 + row) * 8), a = 0.16 * s;
        const x = i + a + (1 - 2 * a - s * 0.6) * hash2(i, j + q, 6230 + row) - s * 0.2, y = j + dy + a + Math.max(0.05, 1 - dy - 2 * a - s * 0.6) * hash2(i + q, j, 6240 + row) - s * 0.2;
        ctx.drawImage(sheet, c * Z, row * Z, Z, Z, x, y, s, s);
      }
    };
    const clear = !(S.decor && S.decor[t]);
    if (clear) { put(1, 0.05 + 0.22 * field + 0.05 * near, 3, 0.7, 0.42); put(1, 0.012 + 0.05 * field + 0.17 * near, 0, 0.92, 0.42); }
    put(2, 0.03 + 0.16 * field + 0.24 * near, 1, 0.72, 0.34); put(2, 0.06 + 0.26 * field + 0.26 * near, 2, 0.8, 0.45);
  }
}

/* ------------------------------------------------------------------ changes */

/**
 * Tiles changed (flushTiles). Where the shape of the land did (rock dug away, a building beside a cliff), what the outline reaches round them is worked
 * out again and painted; where a plant stands elsewhere now, what is round it is painted: over the next frames, what is in view first
 * (landStep). Returns the tiles that are taken care of so; the rest are painted at once, as ever.
 */
function landChanged(tiles) {
  if (R.land.of !== S) return null;
  const G = R.land, W = G.W, H = G.H, P = G.plants, done = new Set(), at = [0, 0, 0], A = [], F = []; // (A: what is worked out again; F: what is painted)
  if (S.tidal) landTurn(tiles);
  for (const t of tiles) {
    if (t >= G.sig.length || done.has(t)) continue; const i = t % W, j = (t / W) | 0; let moved = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { // (the plants round it may stand elsewhere now)
      const u = t + b * W + a; if (u < 0 || u >= G.sig.length) continue;
      const x = P[u * 3], y = P[u * 3 + 1], z = P[u * 3 + 2]; P[u * 3 + 2] = -1;
      if (z >= 0 && S.decor && S.decor[u]) { landPlant(u % W, (u / W) | 0, at); if (P[u * 3] !== x || P[u * 3 + 1] !== y || P[u * 3 + 2] !== z) moved = 1; }
    }
    const s = landSig(t), was = G.sig[t]; let edge = 0;
    if (s !== was) {
      if (G.at) { G.cls[t] = landClass(t); if (!S.caves) for (let b = Math.max(0, j - 1); b <= Math.min(H - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(W - 1, i + 1); a++) { const u = b * W + a; if (G.flora) G.flora[u] = 255; if (G.mx[u]) landSkin(G, u); } } // (what shows on the tiles round it goes by what it is, too)
      G.sig[t] = s; edge = (s ^ was) & 223; // (only its being built on changed: that matters by an edge alone)
      if (!edge) for (let b = j - 1; b <= j + 1 && !edge; b++) for (let a = i - 1; a <= i + 1; a++) if (inMap(a, b) && landKind(tIdx(a, b)) !== landKind(t)) { edge = 1; break; }
    }
    if (!edge) { if (moved) { done.add(t); F.push([i - 2, j - 2, i + 3, j + 3]); } continue; }
    const p = landPondMoved(i, j), x0 = Math.min(i, p[0]), y0 = Math.min(j, p[1]), x1 = Math.max(i, p[2]), y1 = Math.max(j, p[3]); // (a pond changes as a whole)
    const off = (v) => (v & 31) === 0 || (v & 31) >= 20, wet = off(s) !== off(was) || p[0] <= p[2], due = wet ? 0 : performance.now() + LAND.quiet; if (wet) landWaterLevels(G.wl, x0 - 2, y0 - 2, x1 + 2, y1 + 2); // (wet: what lies open has another shape, which the shorelines, the frost and the living lava take from the block: at once)
    for (let b = Math.max(0, y0 - 3) >> 3; b <= Math.min(H - 1, y1 + 5) >> 3; b++) for (let a = Math.max(0, x0 - 3) >> 3; a <= Math.min(W - 1, x1 + 5) >> 3; a++) { const id = b * 4096 + a; if (G.making && G.making.id === id) G.making = null; if (G.blocks.has(id)) { G.redo.add(id); G.due.set(id, G.due.get(id) === 0 ? 0 : due); } if (G.edge.delete(id)) G.edges++; } // (as far as a tile's shape reaches: landMake's margins)
    for (const J of G.jobs) if (J.make && G.making2 && G.making2.id === J && x1 >= J.make[0] - 4 && x0 < J.make[2] + 4 && y1 >= J.make[1] - 5 && y0 < J.make[3] + 4) G.making2 = null; // (begun with the land as it was: from the start again)
    // (on level ground a tile's shape reaches one tile round it, and two down; where the land steps, a tall face and its shade reach a tile further)
    let far = 0; for (let b = j - 2; b <= j + 2 && !far; b++) for (let a = i - 2; a <= i + 2; a++) if (inMap(a, b)) { const u = tIdx(a, b); if (S.elev[u] !== S.elev[t] || S.terrain[u] === T_CHASM) { far = 1; break; } }
    const r = [x0 - 1 - far, y0 - 1 - far, x1 + 2 + far, y1 + 3 + far]; done.add(t); A.push(r); F.push(moved ? [r[0] - 1, r[1] - 1, r[2] + 1, r[3]] : r.slice());
  }
  const join = (L) => { for (const r of L) { r[0] = Math.max(0, r[0]); r[1] = Math.max(0, r[1]); r[2] = Math.min(W, r[2]); r[3] = Math.min(H, r[3]); } for (let k = 0; k < L.length; k++) for (let q = k + 1; q < L.length; q++) { const a = L[k], b = L[q]; if (b[0] <= a[2] && b[2] >= a[0] && b[1] <= a[3] && b[3] >= a[1]) { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); L.splice(q, 1); q = k; } } return L; };
  // (a large piece goes a block at a time)
  const split = (r) => { if ((r[2] - r[0]) * (r[3] - r[1]) <= 64) return [r]; const L = []; for (let j = r[1]; j < r[3]; j = (j | 7) + 1) for (let i = r[0]; i < r[2]; i = (i | 7) + 1) L.push([i, j, Math.min(r[2], (i | 7) + 1), Math.min(r[3], (j | 7) + 1)]); return L; };
  for (const r of join(A)) for (const q of split(r)) G.jobs.push({ make: q, paint: null, done: new Set() });
  for (const r of join(F)) for (const q of split(r)) G.jobs.push({ make: null, paint: q, done: new Set() });
  return done;
}

/**
 * Tiles that only turned from wet to dry, or to ice and back (the tide, the seasons): the outlines stand, so the blocks they lie in are
 * painted again, a few a frame, the nearest the view first (landLater); they're taken off the list of changed tiles.
 */
function landTurn(tiles) {
  const G = R.land; let n = 0;
  for (let k = 0; k < tiles.length; k++) { const t = tiles[k]; if (t < G.sig.length && S.tidal[t] && landSig(t) === G.sig[t] && !S.road[t] && !(S.rail && S.rail[t]) && !S.bAt[t]) { const i = t % G.W, j = (t / G.W) | 0; for (const [a, b] of [[i, j], [i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) if (inMap(a, b)) { G.turn.add((b >> 3) * 4096 + (a >> 3)); G.sea = 1; } } else tiles[n++] = t; } // (sea: the shorelines moved too)
  tiles.length = n;
}
/** The land (all but what lies open) in and round tiles i0..i1 x j0..j1 along its drawn outline, for what's laid over it on the screen (the frost: js/nature.js); where a block isn't made yet by its draft's (landEdge), and by tiles where there is none either: there the ground shows square tiles too. Kept till the view or the land changes. */
function landFirmPath(i0, j0, i1, j1) {
  const G = R.land, a0 = i0 >> 3, b0 = j0 >> 3, a1 = Math.min(G.W - 1, i1) >> 3, b1 = Math.min(G.H - 1, j1) >> 3; let n = 0;
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (G.blocks.has(b * 4096 + a)) n++;
  const key = a0 + ',' + b0 + ',' + a1 + ',' + b1 + ',' + n + ',' + G.edges; if (G.firm && G.firm.key === key) return G.firm.P;
  const P = new Path2D();
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
    const B = G.blocks.get(b * 4096 + a) || G.edge.get(b * 4096 + a), x1 = Math.min(G.W, a * 8 + 8), y1 = Math.min(G.H, b * 8 + 8);
    if (B && B.firm) P.addPath(B.firm); else if (B ? B.dry : 0) P.rect(a * 8, y1, x1 - a * 8, b * 8 - y1); // (squares run round the way the outlines do: laid over each other they add up, ringClipLand in js/ring.js)
    else if (!B) for (let j = b * 8; j < y1; j++) for (let i = a * 8, r = -1; i <= x1; i++) { const on = i < x1 && !landOpen(j * G.W + i); if (on && r < 0) r = i; else if (!on && r >= 0) { P.rect(r, j + 1, i - r, -1); r = -1; } }
  }
  G.firm = { key, P }; return P;
}
/** (window.NEWLAND, for js/planetev.js's seasonRepaint) All the flats again. */
function landTurnAll() { const L = []; for (let t = 0; t < R.land.sig.length; t++) if (S.tidal[t]) L.push(t); landTurn(L); for (const t of L) repaintTile(t); }

/* ------------------------------------------------------------------ caves */

/** Hollowgate: where the caves lie (the map's second look) as it's drawn, { cave, surface: all but it, filled evenodd }, for the light (caveClip, js/render.js). */
function landCaves() {
  const G = R.land; if (G.caves && !G.caves.wait.some((id) => !G.later.has(id))) return G.caves;
  const cave = new Path2D(), surface = new Path2D(), wait = [];
  for (let b = 0; b * 8 < G.H; b++) for (let a = 0; a * 8 < G.W; a++) {
    const x1 = Math.min(G.W, a * 8 + 8), y1 = Math.min(G.H, b * 8 + 8), id = b * 4096 + a; let n = 0, m = 0; for (let j = b * 8; j < y1; j++) for (let i = a * 8; i < x1; i++) { m++; if (G.at[j * G.W + i]) n++; }
    if (!n && !G.blocks.has(id)) continue; let rim = 0; if (n === m) for (let k = -1; k <= 8 && !rim; k++) for (const [i, j] of [[a * 8 + k, b * 8 - 1], [a * 8 + k, y1], [a * 8 - 1, b * 8 + k], [x1, b * 8 + k]]) if (i >= 0 && j >= 0 && i < G.W && j < G.H && !G.at[j * G.W + i]) rim = 1; // (all cave, and all round it: a square; beside the surface its edge wanders like any)
    if (n === m && !rim) { cave.rect(a * 8, b * 8, x1 - a * 8, y1 - b * 8); continue; }
    if (G.later.has(id)) { wait.push(id); for (let j = b * 8; j < y1; j++) for (let i = a * 8; i < x1; i++) if (G.at[j * G.W + i]) cave.rect(i, j, 1, 1); continue; }
    const l = n || G.blocks.has(id) ? landBlock(a, b).looks.find((v) => v.n && v.path) : null; if (l) cave.addPath(l.path);
  }
  surface.rect(-500, -500, G.W + 1000, G.H + 1000); surface.addPath(cave); // (the land beyond the map, js/nature.js, lies under the sky too: it was bright day out there all night)
  return (G.caves = { cave, surface, wait });
}
/** The outline of a cave under the map (loops of points, each with its way into the rock: ugTrace, js/caves-ui.js) as rock breaks: finer and uneven, a tenth of a tile or so each way. */
function landBroken(loops) {
  const NS = landNoise(), nn = NS.n, Q = LAND.Q, at = (T, x, y) => T[(((y * Q | 0) % nn + nn) % nn) * nn + ((x * Q | 0) % nn + nn) % nn];
  return loops.map((l) => {
    const n = l.length, o = [], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] + b[2], a[3] + b[3]];
    for (let k = 0; k < n; k++) { const a = mid(l[(k + n - 1) % n], l[k]), b = l[k], c = mid(b, l[(k + 1) % n]); for (const t of [0, 0.25, 0.5, 0.75]) {
      const u = 1 - t, x = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], y = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]; let nx = u * a[2] / 2 + t * c[2] / 2 + 0.5 * b[2], ny = u * a[3] / 2 + t * c[3] / 2 + 0.5 * b[3]; const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
      const d = clamp(0.15 * at(NS.B, x, y) + 0.05 * at(NS.A, y, x) + 0.05 * (hash2(Math.round(x * 16), Math.round(y * 16), 7401) - 0.5), -0.10, 0.17); o.push([x + nx * d, y + ny * d, nx, ny]);
    } }
    return o;
  });
}
function landLine(loops) { const P = new Path2D(); for (const l of loops) { l.forEach((p, k) => (k ? P.lineTo(p[0], p[1]) : P.moveTo(p[0], p[1]))); P.closePath(); } return P; }
/** The rock face of a cave's wall, h tiles tall, standing on its outline (landBroken's) where the wall is seen: broken stone in the cave's own colours, and rubble at its foot. Over tiles i0..i1 x j0..j1. */
function landWall(ctx, loops, h, i0, j0, i1, j1) {
  const px = landPx(ctx.hdScale || 1); landUse(0);
  ctx.save(); ctx.globalCompositeOperation = 'luminosity';
  for (const foot of [0, 1]) for (const l of loops) for (let k = 0, n = l.length; k < n; k++) {
    let a = l[k], b = l[(k + 1) % n]; const ny = (a[3] + b[3]) / 2, nx = (a[2] + b[2]) / 2; if (ny > -0.18) continue; if (a[0] > b[0]) { const c = a; a = b; b = c; }
    const dx = b[0] - a[0]; if (dx < 0.004 || b[0] < i0 || a[0] > i1 || Math.min(a[1], b[1]) - h - 0.3 > j1 || Math.max(a[1], b[1]) + 0.5 < j0) continue;
    const c = landCliff(px, nx > 0.35 ? 0 : nx > -0.3 ? 1 : nx > -0.7 ? 2 : 3), u = c.k, turn = nx > 0.35 ? 1 : nx > -0.3 ? 0 : -1, [ry, rh] = LAND.rows[foot ? 'foot' : 'low'], sw = c.width, sx = (((a[0] + turn * a[1]) * u) % sw + sw) % sw, sl = Math.max(0.35 * dx, dx + turn * (b[1] - a[1])), hh = rh / LAND.face, up = foot ? hh * LAND.footLine : h + 0.03;
    ctx.save(); ctx.globalAlpha = (foot ? 0.6 : 0.85) * smoothstep01(clamp((-ny - 0.18) / 0.25, 0, 1)); ctx.transform(1, clamp((b[1] - a[1]) / dx, -6, 6), 0, 1, a[0], a[1] - up);
    ctx.drawImage(c, sx, (foot ? ry : ry + LAND.rim * LAND.face * 0.6) * u / LAND.face, Math.min(sw - sx, sl * u + 0.6), (foot ? rh : Math.min(rh - 8, (h + 0.04) * LAND.face)) * u / LAND.face, 0, 0, dx + 0.6 / u, foot ? hh : h + 0.04); ctx.restore();
  }
  ctx.restore();
}

/**
 * The pillars of a cave (ugTrace's loops round one tile of rock, or two): each a crag of its own standing on the floor, one a tile: { x, y: the middle of its
 * tile, foot: its outline on the floor (as landBroken's points), k: which crag }. Painted once each, when first seen (landPillarPic).
 */
function landPillars(loops) {
  const o = [];
  for (const l of loops) {
    const n = l.length, cx = l.reduce((s, p) => s + p[4], 0) / n, cy = l.reduce((s, p) => s + p[5], 0) / n, wide = Math.max(...l.map((p) => Math.abs(p[4] - cx))) > 0.7 ? 0.5 : 0, high = Math.max(...l.map((p) => Math.abs(p[5] - cy))) > 0.7 ? 0.5 : 0;
    for (const d of n > 8 ? [-1, 1] : [0]) {
      const x = cx + d * wide, y = cy + d * high, foot = [], k = Math.floor(x) * 4096 + Math.floor(y); for (let a = 0; a < 24; a++) { const c = Math.cos(a / 12 * Math.PI), e = Math.sin(a / 12 * Math.PI), r = 0.40 + 0.08 * hash2(a >> 1, k, 7411); foot.push([x + c * r, y + 0.08 + e * r * 0.9, -c, -e]); }
      o.push({ x, y, foot, k });
    }
  }
  return o;
}
const LAND_PILLAR = { px: 128, x: 0.80, up: 1.30, down: 0.70 }; // (pixels a tile; how far its picture reaches from the middle of its tile, in tiles)
/** The picture of pillar p in a cave of look L: a block of the cave's own rock with broken faces and two lower ones at its foot; in a geode a stand of black columns. Its height is worked out for each point and seen as all heights are, so many tiles up. */
function landPillarPic(p, L) {
  const art = ugArt(L, 'rock'); if (p.pic && p.of === art) return p.pic;
  const Q = LAND_PILLAR, u = Q.px, w = Math.round(2 * Q.x * u), h = Math.round((Q.up + Q.down) * u), c = landCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), D = im.data, h2 = (a, b) => hash2(a, p.k, 7420 + b), [soft, grit] = landGrain(), so = (h2(0, 1) * 256) | 0;
  // its height over the floor at (x, y), in tiles, from the middle of its tile
  const parts = []; let H;
  if (L.bands === 2) { // (columns: each a six-sided prism cut off flat, the middle ones the tallest)
    for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) { const x = (q + (r & 1) * 0.5) * 0.205, y = r * 0.178 + 0.06, d = Math.hypot(x, y * 1.05); if (d < 0.40) parts.push([x, y, clamp(0.88 - 1.35 * d - 0.30 * h2(r * 7 + q, 2), 0.10, 0.85), h2(r * 7 + q, 3) - 0.5, h2(r * 7 + q, 4) - 0.5]); }
    H = (x, y) => { let b = 0; for (const s of parts) { const a = Math.abs(x - s[0]), e = Math.abs(y - s[1]); if (Math.max(a, a * 0.5 + e * 0.866) < 0.1026) b = s[2] + 0.35 * ((x - s[0]) * s[3] + (y - s[1]) * s[4]); } return b; };
  } else {
    for (const [x0, y0, r, t] of [[0.02, 0.03, 0.42, 0.56 + 0.12 * h2(0, 5)], [-0.25 - 0.05 * h2(1, 5), 0.24, 0.20, 0.20 + 0.12 * h2(2, 5)], [0.24 + 0.06 * h2(3, 5), 0.25, 0.17, 0.14 + 0.10 * h2(4, 5)]]) {
      const F = [], n = 7, z = parts.length * 20; for (let k = 0; k < n; k++) { const a = (k + 0.7 * (h2(z + k, 6) - 0.5)) / n * Math.PI * 2, s = 3.0 + 3.0 * h2(z + k, 7); F.push([-Math.cos(a) * s, -Math.sin(a) * s, r * (0.80 + 0.32 * h2(z + k, 8)) * s]); }
      F.push([1.1 * (h2(z, 9) - 0.6), 1.1 * (h2(z, 10) - 0.3), t], [0.9 * (h2(z, 11) - 0.2), 0.9 * (h2(z, 12) - 0.6), t + 0.05]); parts.push([x0, y0, F]);
    }
    H = (x, y) => { let b = 0; for (const [x0, y0, F] of parts) { let m = 9; for (const f of F) { const v = f[0] * (x - x0) + f[1] * (y - y0) + f[2]; if (v < m) m = v; } if (m > b) b = m; } return b; };
  }
  const tex = landPillarSkin(L, art), [lo, hi] = L.face, rough = L.bands === 2 ? 0.010 : 0.030, top = Math.round(Q.up * u);
  for (let i = 0; i < w; i++) {
    const x = (i + 0.5) / u - Q.x; let last = -1, prev = 0; // (from the back to the front: what stands nearer hides what is behind it)
    for (let j = -Math.round(0.6 * u); j < Math.round(0.62 * u); j++) {
      const y = j / u, G = (a, b) => soft[(((b + so) & 255) << 8) | ((a + so) & 255)] * rough + grit[(((b * 2 + so) & 255) << 8) | ((a * 2) & 255)] * rough * 0.35, z0 = H(x, y), off = z0 <= 0.012; if (off && last < 0) continue; // (off: past its foot; what stood just behind comes down to the floor here)
      const z = off ? 0 : z0 + G(i, j), e = 1.5 / u, dx = (H(x + e, y) - H(x - e, y)) / (2 * e) + (G(i + 1, j) - G(i - 1, j)) * u / 2, dy = (H(x, y + e) - H(x, y - e)) / (2 * e) + (G(i, j + 1) - G(i, j - 1)) * u / 2, m = 1 / Math.hypot(dx, dy, 1);
      const lit = Math.max(0, (0.50 * dx + 0.52 * dy + 0.69) * m), front = Math.max(0, -dy * m), sh = 0.30 + 0.92 * lit + 0.46 * front + 0.26 * dx * m * front, foot = 0.55 + 0.45 * smoothstep01(clamp(z / 0.28, 0, 1));
      const y1 = Math.round(top + j - z * u), y0 = last < 0 ? y1 : Math.min(last + (prev > y1 ? 0 : 1), y1); prev = y1;
      for (let q = Math.max(0, Math.min(y0, y1)); q <= Math.min(h - 1, y1); q++) { // (the face between this point and the one behind it)
        const up = (top + j - q) / u, v = clamp(sh * foot, 0, 1.4), k = (q * w + i) * 4;
        if (tex) { const m = (((Math.round((p.y + (front > 0.5 ? up : y)) * 128) & 511) << 9) | (Math.round((p.x + x) * 128) & 511)) * 4; for (let n = 0; n < 3; n++) D[k + n] = Math.min(255, tex.d[m + n] * v * tex.gain + 5 * v); } // (its faces show the rock's own cracks and beds, standing up)
        else for (let n = 0; n < 3; n++) D[k + n] = Math.min(255, lo[n] + (hi[n] - lo[n]) * v); D[k + 3] = 255;
      }
      last = off ? -1 : y1; if (off) prev = 0;
    }
  }
  g.putImageData(im, 0, 0); p.of = art; return (p.pic = c);
}
/** The pixels of a cave's rock, its four by four tiles at 128 a tile, and how much lighter a pillar of it is than they are (black stone the most: it would not be seen on its own dark floor). */
function landPillarSkin(L, art) {
  if (!art) return null; const M = LAND.skins || (LAND.skins = new Map()); if (M.has(art)) return M.get(art);
  const c = landCanvas(512, 512), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(art.img, 0, 0, 512, 512); const d = g.getImageData(0, 0, 512, 512).data; c.width = 0;
  let sum = 0; for (let k = 0; k < d.length; k += 64) sum += d[k] + d[k + 1] + d[k + 2]; const o = { d, gain: clamp(105 / Math.max(1, sum / (d.length / 64) / 3), 1, 2.6) }; M.set(art, o); return o;
}
/** Those of them that show on tiles i0..i1 x j0..j1 (not with i1, j1), each with its shade on the floor to the lower right. */
function landPillarsDraw(ctx, list, L, i0, j0, i1, j1) {
  const Q = LAND_PILLAR;
  for (const p of list) {
    if (p.x + 1.2 < i0 || p.x - 1.2 > i1 || p.y + 1.2 < j0 || p.y - Q.up > j1) continue;
    const foot = landLine([p.foot]); ctx.save(); ctx.scale(TP, TP); ctx.lineJoin = 'round'; ctx.fillStyle = 'rgba(3,4,8,0.13)'; ctx.strokeStyle = 'rgba(3,4,8,0.10)';
    for (let k = 6; k > 0; k--) { ctx.save(); ctx.translate(0.04 * k, 0.03 * k); ctx.lineWidth = 0.06 * k; ctx.stroke(foot); ctx.fill(foot); ctx.restore(); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(landPillarPic(p, L), p.x - Q.x, p.y - Q.up, 2 * Q.x, Q.up + Q.down); ctx.restore();
  }
}

/* ------------------------------------------------------------------ plants and foam */

/**
 * Steamwells' baths have run dry: they lie on ground anyone may cross or build on, and its real pools, which block both, must be the only blue
 * there. A bath's picture (or a vent's) with its water turned to what is left when a hot pool falls dry, made once: cream sinter at the edge,
 * then sulfur, then rust, darkest and still damp in the middle, and cracked. Any other plant is given back as it is.
 */
function landDry(art) {
  if (!art || !/^plant-springs-\d$/.test(art.key || '')) return art; if (art.dry) return art.dry;
  const w = art.img.width, h = art.img.height, c = landCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(art.img, 0, 0);
  let im; try { im = g.getImageData(0, 0, w, h); } catch (e) { return (art.dry = art); } // (as it is, where a picture can't be read: a page opened from a file)
  const d = im.data, [soft, grit] = landGrain(), T = LAND.dry, m = 256 / w, cell = 9, pt = (u, v, k) => ((k ? v : u) + 0.15 + 0.7 * hash2(u, v, 6431 + k)) * cell;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, r = d[o], wet = clamp((Math.max(d[o + 1], d[o + 2]) - r * 1.04) / 26, 0, 1); if (!d[o + 3] || !wet) continue;
    const X = (x * m) | 0, Y = (y * m) | 0, q = (Y & 255) * 256 + (X & 255), at = clamp((d[o + 1] - 96) / 110 + 0.16 * soft[q * 3 & 65535] + 0.10 * grit[q], 0, 1) * (T.length - 1), a = Math.min(T.length - 2, at | 0), f = at - a;
    // (the cracks: where two of the mud's plates are equally near)
    const cx = Math.floor(X / cell), cy = Math.floor(Y / cell); let n1 = 1e9, n2 = 1e9, plate = 0; for (let v = cy - 1; v <= cy + 1; v++) for (let u = cx - 1; u <= cx + 1; u++) { const e = Math.hypot(X - pt(u, v, 0), Y - pt(u, v, 1)); if (e < n1) { n2 = n1; n1 = e; plate = hash2(u, v, 6433); } else if (e < n2) n2 = e; }
    const k = (1 + 0.10 * grit[q]) * (1 - 0.34 * clamp(1.3 - (n2 - n1), 0, 1)) * (1 + 0.10 * (plate - 0.5));
    for (let b = 0; b < 3; b++) d[o + b] += ((T[a][b] + (T[a + 1][b] - T[a][b]) * f) * k - d[o + b]) * wet;
  }
  g.putImageData(im, 0, 0);
  return (art.dry = Object.assign({}, art, { img: c, key: art.key + '-dry', mips: null, todv: null, graded: null, seen: undefined })); // (its own name: the re-lit pictures under the old one still have the water in them)
}

/**
 * How far plant (i, j) stands from the middle of its tile, and its size, into out: [dx, dy, size]. It never leans over a road,
 * a building, a deposit or an edge; under a cliff three levels tall, whose face hangs over the whole tile, it isn't seen (size 0).
 */
function landPlant(i, j, out) {
  const t = tIdx(i, j), W = S.W, P = R.land.plants;
  if (P[t * 3 + 2] < 0) {
    const bad = (a, b) => { if (!inMap(a, b)) return true; const u = tIdx(a, b); return S.terrain[u] !== T_GROUND || S.elev[u] !== S.elev[t] || S.road[u] || S.res[u] || S.bAt[u] || (S.rail && S.rail[u]) || S.ramp[u]; };
    let dx = (hash2(i, j, 7202) - 0.5) * 0.66, dy = (hash2(j, i, 7203) - 0.5) * 0.66;
    if (Math.abs(dx) > 0.1 && bad(i + Math.sign(dx), j)) dx *= -0.5;
    if (Math.abs(dy) > 0.1 && bad(i, j + Math.sign(dy))) dy *= -0.5;
    // (beside water it stands back from the edge, so the shore's foam isn't drawn across it)
    const wet = (a, b) => inMap(a, b) && landOpen(tIdx(a, b)) > 0, l = wet(i - 1, j), r = wet(i + 1, j), n = wet(i, j - 1), s = wet(i, j + 1);
    if (l) dx = Math.max(dx, 0.18); if (r) dx = Math.min(dx, -0.18); if (n) dy = Math.max(dy, 0.18); if (s) dy = Math.min(dy, -0.18);
    const under = j > 0 && S.terrain[t - W] === T_GROUND && S.elev[t - W] - S.elev[t] >= 3;
    P[t * 3] = dx; P[t * 3 + 1] = dy; P[t * 3 + 2] = under ? 0 : (0.78 + 0.42 * hash2(i, j, 7201)) * (l || r || n || s ? 0.84 : 1);
  }
  out[0] = P[t * 3]; out[1] = P[t * 3 + 1]; out[2] = P[t * 3 + 2];
  return out;
}

/** What grows or lies on the ground of a biome but doesn't stand up from it, by the number of its picture: Steamwells' hot pools and the crust round them, the Rust's lichen. At dusk it throws no long shadow (duskSilBake, js/sunset.js). */
const LAND_LOW = { springs: [1, 2, 3, 4, 5, 6], desert: [1] };

/** The region whose plants grow on tile (i, j) where two meet: that of the ground as it's drawn (landMeet), with a few strays; null on a map of one look. */
function landFlora(i, j) {
  const G = R.land, t = tIdx(i, j); if (!G || !G.at || S.caves || t >= G.sig.length) return null;
  if (!G.flora) G.flora = new Uint8Array(G.sig.length).fill(255);
  let n = G.flora[t]; if (n === 255) { n = G.at[t]; if (G.mx[t]) { const P = landMeet(i + 0.5, j + 0.5, G.cls[t]); let r = hash2(i, j, 7204) < 0.08 ? hash2(j, i, 7205) : 0.5; for (const k of G.all) { if (P[k] > 0 && (r -= P[k]) <= 0) { n = k; break; } } if (hash2(i, j, 7206) < 0.07) n = G.ot[t]; } G.flora[t] = n; }
  return G.looks[n].reg;
}
/** The shoreline of block (a, b) of 8 x 8 tiles, as lines a player sees foam along: [x, y, ox, oy, a, ...] (ox, oy: the way out over the water; a: how much of it there is, less toward an end). */
function landShore(a, b) {
  const G = R.land, id = b * 4096 + a; let P = G.shores.get(id);
  if (P) return P; if (G.later.has(id) && !G.blocks.has(id)) return []; // (not worked out yet: no foam till then)
  P = []; const i0 = a * 8, j0 = b * 8, i1 = Math.min(G.W, i0 + 8), j1 = Math.min(G.H, j0 + 8);
  let wet = 0, dry = 0; for (let j = Math.max(0, j0 - 1); j <= Math.min(G.H - 1, j1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(G.W - 1, i1); i++) if (S.terrain[j * G.W + i] === T_WATER) wet = 1; else dry = 1;
  const B = wet && dry ? landBlock(a, b) : null, sea = (t) => S.terrain[t] === T_WATER && landOpen(t) !== O_LAVA; // (foam where water that is water now meets what is dry now: the shore, or a bare flat's edge)
  if (B) {
    const D = 0.09, side = [0, 0]; // (how closely the foam's points lie along it, in tiles)
    for (const l of [...(B.shore || []), ...(B.flat || [])]) {
      const m = l.length / 2, len = new Float32Array(m); for (let k = 1; k < m; k++) len[k] = len[k - 1] + Math.hypot(l[k * 2] - l[k * 2 - 2], l[k * 2 + 1] - l[k * 2 - 1]);
      const all = len[m - 1], n = Math.round(all / D); if (n < 4) continue; const X = new Float32Array(n), Y = new Float32Array(n); // (points as far apart all round it: the line is closed)
      for (let k = 0, e = 1; k < n; k++) { const at = k * all / n; while (e < m - 1 && len[e] < at) e++; const f = (at - len[e - 1]) / (len[e] - len[e - 1] || 1); X[k] = l[e * 2 - 2] + (l[e * 2] - l[e * 2 - 2]) * f; Y[k] = l[e * 2 - 1] + (l[e * 2 + 1] - l[e * 2 - 1]) * f; }
      // The way out over the water, evened out over a third of a tile each way, so the foam rounds a corner as the shore does and its line neither breaks nor crosses itself.
      const out = (k) => { let dx = 0, dy = 0; for (let h = 1; h <= 4; h++) { const a = (k + h) % n, b = (k - h + n) % n; dx += X[a] - X[b]; dy += Y[a] - Y[b]; } const w = Math.hypot(dx, dy) || 1; side[0] = -dy / w; side[1] = dx / w; };
      // Which points have foam, a third of a tile past the block's own edge too; it dies away toward where it ends, and a scrap of it is left out.
      const E = 5, on = new Uint8Array(n), near = (x, y, e) => x >= i0 - e && x < i1 + e && y >= j0 - e && y < j1 + e;
      for (let k = 0; k < n; k++) {
        const x = X[k], y = Y[k]; if (!near(x, y, E * D + 0.1)) { on[k] = 2; continue; } // (2: another block's to say)
        out(k); const ox = side[0], oy = side[1];
        const t = tIdx(clamp(Math.floor(x + ox * 0.4), 0, G.W - 1), clamp(Math.floor(y + oy * 0.4), 0, G.H - 1)), u = tIdx(clamp(Math.floor(x - ox * 0.3), 0, G.W - 1), clamp(Math.floor(y - oy * 0.3), 0, G.H - 1));
        on[k] = landPool(t) || !sea(t) || sea(u) || S.road[t] || (S.ford && S.ford[t]) || (oy > 0.3 && S.elev[u] - S.elev[t] >= 1) ? 0 : 1; // (a bridge, a ford; under a cliff its face is in the way; a pool has no waves)
      }
      let q = null;
      for (let k = 0; k <= n; k++) {
        const c = k % n, x = X[c], y = Y[c]; if (on[c] !== 1 || !near(x, y, D)) { q = null; continue; } // (a point past the block's edge, so the lines of two blocks meet)
        let a = 1, b = 1; while (a <= E && on[(c + a) % n]) a++; while (b <= E && on[(c - b + n) % n]) b++; if (a + b < E) { q = null; continue; }
        // (in a narrow inlet the ways out meet: there it keeps closer to the shore)
        out((c + 3) % n); const ax = side[0], ay = side[1]; out((c - 3 + n) % n); const bx = side[0], by = side[1]; out(c); const ox = side[0], oy = side[1], turn = ((ax - bx) * oy - (ay - by) * ox) / (6 * D), r = turn < -2 ? clamp(-2 / turn, 0.3, 1) : 1;
        if (!q) P.push(q = []);
        q.push(x, y, ox * r, oy * r, Math.min(a, b, E) / E);
      }
    }
  }
  G.shores.set(id, P); return P;
}
/** Foam along the natural shores, each frame: thin broken lines that run up the beach and slide back, in the colours of the look they lie by. */
function landFoam(ctx, ox, oy, z, i0, i1, j0, j1, T, night) {
  const G = R.land, sets = [], NS = landNoise(), nn = NS.n, Q = LAND.Q, step = 5 * (z < 22 ? 3 : z < 48 ? 2 : 1); // (far out fewer points along it do)
  for (let b = j0 >> 3; b <= j1 >> 3; b++) for (let a = i0 >> 3; a <= i1 >> 3; a++) for (const q of landShore(a, b)) {
    if (!q.length) continue; const l = G.at && !S.caves ? G.at[clamp(q[1] | 0, 0, G.H - 1) * G.W + clamp(q[0] | 0, 0, G.W - 1)] : 0, by = sets[l] || (sets[l] = LAND.surf.map(() => new Path2D()));
    let last = -1;
    for (let k = 0; k < q.length; k = k + step < q.length || k === q.length - 5 ? k + step : q.length - 5) {
      const x = q[k], y = q[k + 1], ph = T * 0.22 + x * 0.19 + y * 0.27, f = Math.sin((ph - Math.floor(ph)) * Math.PI), v = NS.A[(((y * Q | 0) % nn + nn) % nn) * nn + ((x * Q | 0) % nn + nn) % nn];
      const s = (f * 0.75 + 0.5 * v) * q[k + 4] * (R.spate ? 1 - lakeSpateAt(x - q[k + 2] * 0.3, y - q[k + 3] * 0.3) : 1), c = Math.min(LAND.surf.length - 1, Math.floor((s - 0.04) * 8)), o = 0.03 + 0.15 * (1 - f), X = ox + (x + q[k + 2] * o) * z, Y = oy + (y + q[k + 3] * o) * z;
      if (last >= 0) by[last].lineTo(X, Y);
      if (c !== last && c >= 0) by[c].moveTo(X, Y);
      last = c;
    }
  }
  if (!sets.length) return;
  ctx.save(); ctx.lineJoin = 'round'; // (its ends plain: where one strength goes over into the next, round ones would lie over each other as beads)
  sets.forEach((by, l) => {
    const [cd, cn, ad, an] = G.looks[l].L.foam || LAND.foam, c = cd.map((v, k) => Math.round(v + (cn[k] - v) * night)).join(), dim = ad + (an - ad) * night;
    by.forEach((P, k) => { const a = Math.min(0.85, LAND.surf[k] * dim); if (z < 40) { ctx.strokeStyle = `rgba(${c},${a * 0.8})`; ctx.lineWidth = Math.max(1.3, z * 0.06); ctx.stroke(P); return; } /* (far out one line does for its two) */ ctx.strokeStyle = `rgba(${c},${a * 0.4})`; ctx.lineWidth = Math.max(1.5, z * 0.11); ctx.stroke(P); ctx.strokeStyle = `rgba(${c},${a})`; ctx.lineWidth = Math.max(0.8, z * 0.032); ctx.stroke(P); });
  });
  ctx.restore();
}

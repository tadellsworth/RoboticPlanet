'use strict';
/*
 * Terrafall — canvas renderer. Terrain, paths and resources are baked into an offscreen image
 * (only changed tiles are redrawn); buildings, bots and effects are drawn every frame.
 *
 * Placeholder art is drawn with canvas shapes. Any piece listed in art/art-manifest.js is
 * drawn from the image file instead (see ART below).
 */

const TP = 32; // baked map pixels per tile
const NO_DASH = [];
/** The device's "reduce motion" setting (null where it can't be asked). */
const LESS_MOTION = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

const R = {
  canvas: null, ctx: null, dpr: 1, w: 0, h: 0,
  cam: { x: 20, y: 48, z: 34 },
  map: null, mapCtx: null,
  terr: null, terrCtx: null, terrVer: -1, borders: [],
  overlay: null,          // { type, valid: Uint8Array, ver }
  ghost: null,            // { type, x, y, ok }
  selected: 0,            // building id
  selTile: -1,            // tile index of a selected resource
  hover: -1,              // tile under the mouse pointer
  routePreview: null,     // tiles a building's "Lay road" button would pave
  goodsMap: false,        // Paths' Goods flow map on (Shift+T)
  gf: null,               // its counts (see sampleGoodsFlow): display only, never in S
  keys: new Set(),        // arrow / WASD keys held down (desktop panning)
  mode: 'normal',
  time: 0,
  // What the map leaves out: clean 1 (Watch mode, js/watch.js) the marks drawn for this device's own colony only
  // (badges, low-fuel bars, group tags, rally flags), 2 (photo mode, js/photo.js) those and every other mark too
  // (health bars, paused and cut-off signs); terrOff, the land's tint and its borders (photo mode's Borders).
  clean: 0, terrOff: false,
};

// Ground colour pairs per elevation level, from canyon floor (0) up to the high mesas (4).
const LEVEL_GROUND = [
  ['#7a462d', '#93593a'],
  ['#ad6f47', '#c99a66'],
  ['#c88d5a', '#e0b07a'],
  ['#d7a46e', '#ecc28c'],
  ['#e3b781', '#f5d3a0'],
];

let THEME = {
  ground1: '#ad6f47', ground2: '#c99a66',
  cliffTop: '#62402c', cliffBottom: '#3a2418', slope: '#d9b98a',
  water: '#1c4b5d', waterEdge: '#2e7684', foam: '#9fd9d0',
  rock: '#5d4134', rockTop: '#73513f', rockHi: '#94694f', rockShadow: '#36241d',
  road: '#8d8478', roadEdge: '#4f473f',
  hull: '#262a33', hullHi: '#3a404c', icon: '#eef2f6',
};

/* ------------------------------------------------------------------ biomes */

/**
 * How each biome looks. Ground, water and rock use the biome's own art (ground-jungle and so on)
 * when it exists, otherwise the Red desert textures recoloured with `tex` (dark, mid, light).
 */
const BIOME_LOOK = {
  desert: {
    level: [['#7a462d', '#93593a'], ['#ad6f47', '#c99a66'], ['#c88d5a', '#e0b07a'], ['#d7a46e', '#ecc28c'], ['#e3b781', '#f5d3a0']],
    theme: {},
    hi: '255,236,205', lo: 'rgba(45,22,10,0.26)',
    grain: ['rgba(62,32,14,0.2)', 'rgba(255,238,212,0.18)', 'rgba(238,214,180,0.55)', 'rgba(40,20,8,0.3)'],
    mm: { ground: [169, 113, 74], water: [28, 75, 93], rock: [74, 51, 41], ramp: [235, 205, 150] },
  },
  // The Forest (key 'jungle'): a medium forest-green floor of grass, moss and needle litter, clear
  // blue-green lakes, mossy grey stone. Its art is already the right colour, so nothing is adjusted.
  jungle: {
    level: [['#3a5426', '#46632c'], ['#4a6a2e', '#587a36'], ['#557832', '#64883c'], ['#5f833a', '#6f9444'], ['#6a8e42', '#7a9e4c']],
    theme: { cliffTop: '#3e4a36', cliffBottom: '#1f261b', slope: '#7f9a52', water: '#1f4650', waterEdge: '#3d6e6a',
      rock: '#2f3630', rockTop: '#3f4840', rockHi: '#5c6a58', rockShadow: '#181d18' },
    tex: { ground: ['#2f4a20', '#557a32', '#8eae52'], water: ['#163640', '#2c5e64', '#6a9ea4'], rock: ['#15190f', '#33402c', '#6b7d5d'] },
    hi: '230,255,200', lo: 'rgba(10,26,8,0.18)',
    grain: ['rgba(24,40,12,0.24)', 'rgba(210,240,160,0.14)', 'rgba(120,90,50,0.5)', 'rgba(12,22,8,0.3)'],
    mm: { ground: [83, 110, 48], water: [40, 78, 87], rock: [47, 54, 48], ramp: [127, 154, 82] },
    // Spruce, firs, leafy tree and birches spread a little past their tile, so stands of them close
    // into canopy; the log and the ferns stay inside theirs.
    plantScale: [1.36, 1.36, 1.36, 1.36, 1.12, 1.12],
  },
  // The six newer biomes (their art is already the right colour: nothing is adjusted).
  autumn: {
    level: [['#4c3c1e', '#584522'], ['#5f4b25', '#6a5429'], ['#6e572b', '#79602f'], ['#7b6130', '#856a33'], ['#886c36', '#94763b']],
    theme: { cliffTop: '#55504d', cliffBottom: '#2a2a2c', slope: '#8d6f37', water: '#1c3f4c', waterEdge: '#3a6670',
      rock: '#4f5149', rockTop: '#62655c', rockHi: '#868a7c', rockShadow: '#272825' },
    hi: '255,226,170', lo: 'rgba(32,16,4,0.2)',
    grain: ['rgba(48,24,8,0.24)', 'rgba(255,205,130,0.16)', 'rgba(150,100,50,0.5)', 'rgba(28,14,4,0.3)'],
    mm: { ground: [116, 91, 45], water: [38, 71, 83], rock: [79, 81, 73], ramp: [141, 111, 55] },
    plantScale: [1.36, 1.36, 1.36, 1.36, 1.12, 1.12],
  },
  savanna: {
    level: [['#715d3a', '#826b42'], ['#8c7448', '#9d8250'], ['#a28653', '#b3945c'], ['#b5965d', '#c5a365'], ['#c8a668', '#d8b470']],
    theme: { cliffTop: '#734e38', cliffBottom: '#3b271d', slope: '#d0ac6b', water: '#4a4c2e', waterEdge: '#7a7050',
      rock: '#80573f', rockTop: '#a06d4f', rockHi: '#c8906a', rockShadow: '#402b20' },
    hi: '255,242,205', lo: 'rgba(70,36,12,0.18)',
    grain: ['rgba(96,64,28,0.2)', 'rgba(255,244,210,0.2)', 'rgba(168,112,80,0.55)', 'rgba(60,34,16,0.3)'],
    mm: { ground: [171, 141, 88], water: [81, 82, 55], rock: [128, 87, 63], ramp: [208, 172, 107] },
    plantScale: [1.36, 1.24, 1.12, 1.0, 1.0, 1.12],
  },
  swamp: {
    level: [['#373e24', '#40492a'], ['#434c2c', '#4c5632'], ['#4c5632', '#556038'], ['#535f37', '#5d693d'], ['#5b673c', '#647242']],
    theme: { cliffTop: '#4a5228', cliffBottom: '#1f1b11', slope: '#6e7a48', water: '#333c2a', waterEdge: '#4e5a3a',
      rock: '#272d1f', rockTop: '#353d29', rockHi: '#545a42', rockShadow: '#121510' },
    hi: '225,240,190', lo: 'rgba(14,18,6,0.22)',
    grain: ['rgba(30,34,16,0.26)', 'rgba(200,220,150,0.12)', 'rgba(110,96,64,0.5)', 'rgba(14,16,8,0.32)'],
    mm: { ground: [76, 86, 50], water: [51, 60, 42], rock: [39, 45, 31], ramp: [110, 122, 72] },
    plantScale: [1.4, 1.12, 1.15, 1.3, 1.05, 1.1],
  },
  volcanic: {
    level: [['#363230', '#423d3a'], ['#423d3a', '#4f4945'], ['#4c4642', '#5a534e'], ['#57504b', '#665f59'], ['#625b55', '#736b64']],
    theme: { cliffTop: '#5c5652', cliffBottom: '#221a18', slope: '#7c766f', water: '#8a3a14', waterEdge: '#2a1a14',
      rock: '#2c2929', rockTop: '#3c3838', rockHi: '#6c6868', rockShadow: '#0e0c0c' },
    hi: '235,226,216', lo: 'rgba(22,10,8,0.24)',
    grain: ['rgba(22,18,16,0.3)', 'rgba(176,170,162,0.2)', 'rgba(118,110,102,0.6)', 'rgba(10,8,7,0.35)'],
    mm: { ground: [83, 77, 73], water: [137, 68, 28], rock: [46, 43, 43], ramp: [124, 118, 111] },
    plantScale: [1.24, 1.1, 1.1, 1, 1.04, 1.04],
  },
  lunar: {
    level: [['#606166', '#6b6d72'], ['#6b6d72', '#77797e'], ['#75777c', '#818388'], ['#7f8186', '#8c8e93'], ['#898b90', '#97999e']],
    theme: { cliffTop: '#76787d', cliffBottom: '#25262a', slope: '#9c9ea3', water: '#566675', waterEdge: '#a2b4c4',
      rock: '#3e4045', rockTop: '#56585d', rockHi: '#8c8e93', rockShadow: '#121316' },
    hi: '244,247,255', lo: 'rgba(8,10,16,0.24)',
    grain: ['rgba(40,42,48,0.22)', 'rgba(222,226,234,0.2)', 'rgba(150,152,158,0.6)', 'rgba(8,9,12,0.42)'],
    mm: { ground: [120, 122, 127], water: [88, 104, 119], rock: [64, 66, 70], ramp: [156, 158, 163] },
  },
  alien: {
    level: [['#46355e', '#523e6f'], ['#554073', '#614982'], ['#614982', '#6c5292'], ['#6a518f', '#76599f'], ['#74589c', '#8061ac']],
    theme: { cliffTop: '#4e4462', cliffBottom: '#211c2c', slope: '#8a72b0', water: '#852f70', waterEdge: '#a8468a',
      rock: '#26253a', rockTop: '#34334e', rockHi: '#5a5680', rockShadow: '#121220' },
    hi: '235,215,255', lo: 'rgba(20,10,40,0.22)',
    grain: ['rgba(30,20,55,0.24)', 'rgba(235,200,255,0.14)', 'rgba(196,140,210,0.5)', 'rgba(20,12,36,0.3)'],
    mm: { ground: [97, 73, 130], water: [133, 47, 112], rock: [38, 37, 58], ramp: [138, 114, 176] },
    plantScale: [1.32, 1.12, 1.12, 1.15, 1.1, 1.1],
  },
  springs: {
    level: [['#746855', '#897c61'], ['#93846b', '#a7997b'], ['#a99475', '#bdab88'], ['#c2ae90', '#d1c29d'], ['#d2c29f', '#e3d5ae']],
    theme: { cliffTop: '#ad9972', cliffBottom: '#645244', slope: '#c3aa7c', water: '#258c88', waterEdge: '#80bf9f',
      rock: '#6d6255', rockTop: '#8e806a', rockHi: '#b8a784', rockShadow: '#43362d' },
    tex: { ground: ['#71624c', '#ac9873', '#ddd1aa'], water: ['#0d545d', '#288b87', '#8ae1bb'], rock: ['#453b31', '#766957', '#b3a17f'] },
    hi: '255,244,213', lo: 'rgba(49,36,29,0.26)',
    grain: ['rgba(96,68,41,0.2)', 'rgba(248,230,180,0.2)', 'rgba(197,157,78,0.54)', 'rgba(65,52,42,0.3)'],
    mm: { ground: [178, 158, 123], water: [40, 140, 135], rock: [109, 98, 85], ramp: [195, 170, 124] },
    plantScale: [1.31, 1.22, 1.38, 0.95, 1.02, 1.07],
  },
  tropical: {
    level: [['#a08b69', '#bcaa82'], ['#c3ad83', '#d7c39b'], ['#caaf81', '#dcc89e'], ['#d3c098', '#e7d5ac'], ['#e4d0ad', '#f0dfbf']],
    theme: { cliffTop: '#a28e71', cliffBottom: '#5d5445', slope: '#cbb585', water: '#1a8896', waterEdge: '#82d5bc',
      rock: '#716d5f', rockTop: '#a59d81', rockHi: '#cac2a0', rockShadow: '#4d4740' },
    tex: { ground: ['#8f805c', '#cbb586', '#eddcaa'], water: ['#08677d', '#27aaa3', '#83d5b6'], rock: ['#4f4b3e', '#827c65', '#bcb28d'] },
    hi: '255,247,209', lo: 'rgba(60,55,33,0.22)',
    grain: ['rgba(96,68,41,0.2)', 'rgba(248,230,180,0.2)', 'rgba(197,157,78,0.54)', 'rgba(65,52,42,0.3)'],
    mm: { ground: [193, 178, 139], water: [33, 133, 151], rock: [121, 119, 101], ramp: [203, 181, 133] },
    plantScale: [1.42, 1.4, 1.26, 1.08, 1.03, 1.1],
  },
  // The Hollow (always night): grey-violet silt and stone under the Bloom's moss; black lakes; black rock walls.
  hollow: {
    level: [['#3a3644', '#433e4e'], ['#46404f', '#4f485a'], ['#524a5c', '#5b5266'], ['#5c5466', '#655c70'], ['#665d70', '#70667a']],
    theme: { cliffTop: '#3a3544', cliffBottom: '#14111a', slope: '#6a5e7c', water: '#0c0d16', waterEdge: '#3a3058',
      rock: '#1c1a22', rockTop: '#28252f', rockHi: '#4a4458', rockShadow: '#0a090e' },
    hi: '220,210,240', lo: 'rgba(10,6,20,0.25)',
    grain: ['rgba(20,14,30,0.24)', 'rgba(220,200,255,0.12)', 'rgba(170,140,210,0.4)', 'rgba(12,8,20,0.3)'],
    mm: { ground: [70, 64, 84], water: [14, 15, 26], rock: [28, 26, 34], ramp: [106, 94, 124] },
    tex: { ground: ['#2a2632', '#4e4858', '#7a7286'], water: ['#05060a', '#10121e', '#2a2840'], rock: ['#0e0d12', '#22202a', '#46424e'] },
  },
  polar: {
    level: [['#9fb0c2', '#aebfd0'], ['#c3d0dd', '#d3dee9'], ['#d6e0ea', '#e4ecf3'], ['#e2eaf2', '#eef3f8'], ['#ecf2f7', '#f8fbfd']],
    theme: { cliffTop: '#7d8b99', cliffBottom: '#4c5866', slope: '#e3eaf1', water: '#132a3f', waterEdge: '#2c5878',
      rock: '#5a6470', rockTop: '#727d8a', rockHi: '#a3aebb', rockShadow: '#323a44' },
    tex: { ground: ['#9fb2c6', '#d6e1ec', '#fbfdff'], water: ['#0a1a2a', '#1d4566', '#7fa9c8'], rock: ['#3b434d', '#6c7682', '#c3ccd6'] },
    hi: '255,255,255', lo: 'rgba(30,50,80,0.22)',
    grain: ['rgba(70,95,125,0.16)', 'rgba(255,255,255,0.45)', 'rgba(120,130,140,0.6)', 'rgba(40,60,90,0.25)'],
    mm: { ground: [214, 225, 236], water: [22, 52, 78], rock: [96, 106, 118], ramp: [227, 234, 241] },
  },
};
const THEME_DESERT = {};
const MM_DESERT = {};

/** The textures, palette and overview colours for one region of a mixed planet. */
function biomeRegion(key) {
  const biome = artBiome(key), look = BIOME_LOOK[biome] || BIOME_LOOK.desert;
  ensureBiomeArt(biome);
  const tex = { lava: ART.lava || null, cliff: biome === 'desert' ? ART.cliff || null : ART['cliff-' + biome] || null };
  const mm = { ...MM_DESERT, ...look.mm };
  for (const k of ['ground', 'water', 'rock']) {
    tex[k] = biomeTexture(biome, k);
    const rgb = tex[k] && avgColor(tex[k]);
    if (rgb) mm[k] = rgb;
  }
  return { biome, look, tex, mm, theme: { ...THEME_DESERT, ...look.theme } };
}

/** Which region draws terrain effects on this tile. */
function renderBiomeAt(t) {
  return R.biomeMix?.[t] >= 0.5 ? R.secondRegion.biome : (R.primaryRegion || R).biome; // (R.biome is the tile's own while a tile is painted: drawTile)
}

function mixBiomeRGB(a, b, weight) {
  if (weight <= 0) return a;
  if (weight >= 1) return b;
  return a.map((value, channel) => value + (b[channel] - value) * weight);
}

/** Switch the palette, textures and minimap colours to the current game's biome (at every bake). */
function applyBiome() {
  if (typeof wildOn === 'function' && wildOn()) ensureMurmurArt();
  if (S && ((S.landmarks && S.landmarks.length) || S.town) && typeof ensureLandmarkArt === 'function') ensureLandmarkArt(); // (js/landmarks.js; Passenger Town's welcome signs too)
  if (S && spaceMap() && typeof ensureSpaceArt === 'function') ensureSpaceArt(); // (js/space.js: the space maps only)
  if (!THEME_DESERT.cliffTop) { Object.assign(THEME_DESERT, THEME); Object.assign(MM_DESERT, { ground: MM_COLORS.ground, water: MM_COLORS.water, rock: MM_COLORS.rock, ramp: MM_COLORS.ramp }); }
  const primary = R.primaryRegion = biomeRegion(biome());
  // (Hollowgate: the caves are a second region of their own, the Hollow's, over S.cave's tiles; no other second biome there.)
  const second = R.secondRegion = S.cave ? biomeRegion('hollow') : S.settings?.biome2 ? biomeRegion(S.settings.biome2) : null;
  THEME = primary.theme;
  R.biome = primary.biome;
  R.look = primary.look;
  R.tex = primary.tex;
  Object.assign(MM_COLORS, primary.mm);
  R.lavaGlow = null;
  R.biomeMix = second ? new Float32Array(S.W * S.H) : null;
  if (second) for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    R.biomeMix[tIdx(i, j)] = S.cave ? (S.cave[tIdx(i, j)] ? 1 : 0) : biomeMixAt(i, j, S.W, S.H, S.seed, S.settings.biomeBoundary);
  }
}

/** The average colour of an art image, [r, g, b] (or null if it can't be read). */
function avgColor(art) {
  if (art.avg !== undefined) return art.avg;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(art.img, 0, 0, 8, 8);
    const d = x.getImageData(0, 0, 8, 8).data;
    let r = 0, g = 0, bl = 0;
    for (let k = 0; k < 64; k++) { r += d[k * 4]; g += d[k * 4 + 1]; bl += d[k * 4 + 2]; }
    art.avg = [Math.round(r / 64), Math.round(g / 64), Math.round(bl / 64)];
  } catch (e) { art.avg = null; }
  return art.avg;
}

/** The biome's own texture, or the desert one recoloured to suit (made once and kept). */
function biomeTexture(b, kind) {
  if (b === 'desert') return ART[kind] || null;
  const own = ART[kind + '-' + b], adj = BIOME_LOOK[b].adjust && BIOME_LOOK[b].adjust[kind];
  if (own && !adj) return own;
  const src = own || ART[kind], stops = !own && BIOME_LOOK[b].tex && BIOME_LOOK[b].tex[kind];
  if (!src || !(stops || adj)) return null;
  R.texCache = R.texCache || {};
  const key = b + ':' + kind;
  if (R.texCache[key] && R.texCache[key].from === src.img) return R.texCache[key];
  if (own) return (R.texCache[key] = adjustArt(own, adj));
  const img = src.img, w = img.width, h = img.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  let d;
  try { d = x.getImageData(0, 0, w, h); } catch (e) { return null; }
  const px = d.data, n = w * h, L = new Float32Array(n);
  let lo = 255, hi = 0;
  for (let k = 0; k < n; k++) { const l = 0.3 * px[k * 4] + 0.59 * px[k * 4 + 1] + 0.11 * px[k * 4 + 2]; L[k] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
  const rgb = stops.map((s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)]);
  for (let k = 0; k < n; k++) {
    const f = hi > lo ? (L[k] - lo) / (hi - lo) : 0.5, a = f < 0.5 ? rgb[0] : rgb[1], b2 = f < 0.5 ? rgb[1] : rgb[2], g = f < 0.5 ? f * 2 : f * 2 - 1;
    px[k * 4] = a[0] + (b2[0] - a[0]) * g; px[k * 4 + 1] = a[1] + (b2[1] - a[1]) * g; px[k * 4 + 2] = a[2] + (b2[2] - a[2]) * g;
  }
  x.putImageData(d, 0, 0);
  return (R.texCache[key] = { img: c, scale: 0, anchor: '', from: img });
}

/** A copy of an art image with each colour channel scaled and lifted: { mul: [r, g, b], add: [r, g, b] }. */
function adjustArt(art, adj) {
  const img = art.img, w = img.width, h = img.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  try {
    const d = x.getImageData(0, 0, w, h), px = d.data;
    for (let k = 0; k < px.length; k += 4) for (let ch = 0; ch < 3; ch++) px[k + ch] = px[k + ch] * adj.mul[ch] + adj.add[ch];
    x.putImageData(d, 0, 0);
  } catch (e) { return art; }
  return { img: c, scale: art.scale || 0, anchor: art.anchor || '', from: img };
}

/* ------------------------------------------------------------------ custom art */

const ART = {};
let artLoaded = 0, artTotal = 0, artFailed = 0, artBakedLeft = 0;

/** How many art images are still on their way. */
function artPending() { return artTotal - artLoaded - artFailed; }
/** How much of the art the map is baked from (bakedArt) is still on its way: it's asked for first, and the map is baked when it's in. */
function bakedArtPending() { return artBakedLeft; }

/**
 * Art the baked map is drawn from (ground, water, rock, cliffs, lava and canyons and their night glow, plants,
 * resources, the pieces of bridges and track): only these arriving call for the map to be baked again.
 */
function bakedArt(key) {
  if (typeof spaceArtKey === 'function' && spaceArtKey(key)) return false; // (the drifting rocks are drawn each frame, not baked: js/space.js)
  return /^((ground|water|rock|cliff|chasm|lava)(-|$)|plant-|bridge-|skybridge-|railbridge-|rail-|scar-)/.test(key) || Object.values(RES).some((r) => r.key === key);
}

/*
 * Every biome's art but the Desert's (ground, water, rock, cliff, plants, glow and canyon art) loads only when it's
 * wanted: that biome is being played, or shown on the new-game screen (ensureBiomeArt). In a single-file
 * copy of the game each of these biomes' art is a bundle beside the page (biome-<b>.js), which keeps the page under
 * its 16 MB (the Forest's and the Polar Caps' joined the newer biomes there, Nov 2026: about 1 MB of the page).
 */
const LAZY_BIOMES = ['jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'springs', 'tropical', 'hollow'];
function lazyBiomeOf(key) {
  for (const b of LAZY_BIOMES) if (key.endsWith('-' + b) || key.startsWith('plant-' + b + '-')) return b;
  return null;
}
const _biomeArt = {};
function ensureBiomeArt(b) {
  if (!LAZY_BIOMES.includes(b) || _biomeArt[b] || typeof ART_MANIFEST !== 'object') return;
  _biomeArt[b] = 'loading';
  const keys = Object.keys(ART_MANIFEST).filter((k) => lazyBiomeOf(k) === b);
  const entryOf = (k) => (typeof ART_MANIFEST[k] === 'string' ? { src: ART_MANIFEST[k] } : ART_MANIFEST[k]);
  if (typeof window !== 'undefined' && window.BIOME_BUNDLE) {
    const go = () => { const d = window.BIOME_DATA && window.BIOME_DATA[b]; if (d) for (const k of keys) if (d[k]) loadArtKey(k, { ...entryOf(k), src: d[k] }); };
    if (window.BIOME_DATA && window.BIOME_DATA[b]) { go(); return; }
    const s = document.createElement('script');
    s.src = `biome-${b}.js`;
    s.onload = go;
    s.onerror = () => { _biomeArt[b] = 'failed'; }; // no bundle: the biome's palette stands in
    document.head.appendChild(s);
    return;
  }
  for (const k of keys) loadArtKey(k, entryOf(k));
}

/*
 * The Murmur's art (every creature's frames and their glow, and the Spitter's volley and its hit) loads only in a game
 * with the Murmur (ensureMurmurArt, from applyBiome), and their re-lit sets for the time of day with it (MURMUR_TOD_KEYS:
 * see todMurmurIn). In a single-file copy it's a bundle beside the page (murmur.js: the day art and each time's set).
 */
const MURMUR_ART = /^(scuttler|brute|leech|spitter|sapper|harrow)-|^fx-spit/;
const _murmurArt = { state: '' };
function murmurArtKey(key) { return MURMUR_ART.test(key); }
function ensureMurmurArt() {
  if (_murmurArt.state || typeof ART_MANIFEST !== 'object') return;
  _murmurArt.state = 'loading';
  const keys = Object.keys(ART_MANIFEST).filter(murmurArtKey);
  const entryOf = (k) => (typeof ART_MANIFEST[k] === 'string' ? { src: ART_MANIFEST[k] } : ART_MANIFEST[k]);
  const done = () => { _murmurArt.state = 'in'; if (typeof todMurmurIn === 'function') todMurmurIn(); };
  if (typeof window !== 'undefined' && window.MURMUR_BUNDLE) {
    const go = () => { const d = window.MURMUR_DATA && window.MURMUR_DATA.day; if (d) for (const k of keys) if (d[k]) loadArtKey(k, { ...entryOf(k), src: d[k] }); done(); };
    if (window.MURMUR_DATA) { go(); return; }
    const sc = document.createElement('script');
    sc.src = 'murmur.js';
    sc.onload = go;
    sc.onerror = () => { _murmurArt.state = 'failed'; }; // no bundle: the creatures are drawn in code
    document.head.appendChild(sc);
    return;
  }
  for (const k of keys) loadArtKey(k, entryOf(k));
  done();
}

function loadArt(onChange) {
  if (typeof ART_MANIFEST !== 'object') return;
  R.artChange = onChange;
  const entryOf = (key) => (typeof ART_MANIFEST[key] === 'string' ? { src: ART_MANIFEST[key] } : ART_MANIFEST[key]);
  // (What the map is baked from goes first, so the map can be baked once, early, while the rest is still coming.)
  const keys = Object.keys(ART_MANIFEST).sort((a, b) => bakedArt(b) - bakedArt(a)).filter((key) => !lazyBiomeOf(key) && !murmurArtKey(key) && !(typeof lmArtKey === 'function' && lmArtKey(key)) && !(typeof spaceArtKey === 'function' && spaceArtKey(key))); // (see ensureBiomeArt, ensureMurmurArt, ensureLandmarkArt and ensureSpaceArt)
  if (typeof window !== 'undefined' && window.ART_BUNDLE) {
    // The single-file game: the art is in bundles beside the page (art-<group>.js, made by tools/build-single.js), loaded
    // now; each key loads as its bundle arrives. A bundle that's missing (the page copied without its folder) leaves its
    // art drawn in code, as a missing file would.
    const left = new Set(keys);
    for (const g of window.ART_BUNDLE) {
      const go = () => { const d = window.ART_DATA && window.ART_DATA[g]; if (!d) return; for (const key of keys) if (left.has(key) && d[key]) { left.delete(key); loadArtKey(key, { ...entryOf(key), src: d[key] }); } delete window.ART_DATA[g]; };
      if (window.ART_DATA && window.ART_DATA[g]) { go(); continue; }
      const s = document.createElement('script');
      s.src = `art-${g}.js`;
      s.onload = go;
      s.onerror = () => console.warn('Terrafall: no art bundle', g);
      document.head.appendChild(s);
    }
    return;
  }
  for (const key of keys) loadArtKey(key, entryOf(key));
}

/** Load an image, then ok(img). A download that fails is tried once more a moment later; then fail(), if given. */
function loadImg(src, ok, fail) {
  const img = new Image();
  let again = !/^data:/.test(src);
  img.onload = () => ok(img);
  img.onerror = () => {
    if (again) { again = false; setTimeout(() => { img.src = src; }, 2000); }
    else if (fail) fail();
  };
  img.src = src;
}

function loadArtKey(key, entry) {
  const onChange = R.artChange, baked = bakedArt(key);
  artTotal++;
  if (baked) artBakedLeft++;
  {
    loadImg(/^(data:|https?:)/.test(entry.src) ? entry.src : 'art/' + entry.src, (img) => {
      ART[key] = { img, scale: entry.scale || 0, anchor: entry.anchor || '', shadow: !!entry.shadow, key, frames: entry.frames || 0, cols: entry.cols || 0, slice: !!entry.slice };
      artLoaded++;
      if (baked) artBakedLeft--;
      // The third and fourth teams (green, purple) get the rival's red art recoloured, made the first
      // time it's asked for.
      if (key.includes('@1')) {
        for (const team of [2, 3]) {
          const k2 = key.replace('@1', '@' + team);
          if (!Object.prototype.hasOwnProperty.call(ART, k2)) artTeamLater(key, team);
        }
      }
      if (key.startsWith('icon-')) applyGoodIcons();
      if (onChange) onChange(key);
    }, () => { artFailed++; if (baked) artBakedLeft--; console.warn('Terrafall: could not load art for', key, entry.src); });
  }
}

/** The green or purple team's version of red art `key` (ART[key with @team]): recoloured the first time it's asked for. */
function artTeamLater(key, team) {
  const k2 = key.replace('@1', '@' + team);
  Object.defineProperty(ART, k2, {
    configurable: true, enumerable: false,
    get() { const v = recolorArt(ART[key], ART[key.replace('@1', '@0')], team); if (v && v !== ART[key]) v.key = k2; Object.defineProperty(ART, k2, { value: v, writable: true, configurable: true, enumerable: false }); return v; },
  });
}

/** Goods icons in the HUD and menus are CSS shapes; custom 'icon-<good>' art replaces them. */
function applyGoodIcons() {
  let css = '';
  for (const g of GOODS) {
    const a = ART['icon-' + g];
    if (a) css += `.gi.${g}{background:url("${a.img.src}") center/contain no-repeat!important;clip-path:none!important;border-radius:0!important;outline:none!important;box-shadow:none!important;width:16px!important;height:16px!important}`;
  }
  let el = document.getElementById('good-icon-art');
  if (!el) { el = document.createElement('style'); el.id = 'good-icon-art'; document.head.appendChild(el); }
  el.textContent = css;
}

/**
 * The green (team 2) or purple (team 3) team's art, made from the first two teams' versions: wherever
 * the red (@1) and cyan (@0) versions differ (the team lights, stripes and glow), the cyan pixel is
 * turned green or purple; everything else is left as it is. Without a cyan version, strongly red
 * pixels are turned green or purple.
 */
function recolorArt(red, cyan, team = 2) {
  const purple = team === 3;
  if (!red) return null;
  const img = red.img, w = img.width, h = img.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  try {
    const d = x.getImageData(0, 0, w, h), px = d.data;
    let cy = null;
    if (cyan && cyan.img.width === w && cyan.img.height === h) {
      const c2 = document.createElement('canvas');
      c2.width = w; c2.height = h;
      const x2 = c2.getContext('2d');
      x2.drawImage(cyan.img, 0, 0);
      cy = x2.getImageData(0, 0, w, h).data;
    }
    for (let k = 0; k < px.length; k += 4) {
      if (px[k + 3] < 8) continue;
      let r = px[k], g = px[k + 1], b = px[k + 2], f;
      if (cy) {
        const diff = Math.abs(r - cy[k]) + Math.abs(g - cy[k + 1]) + Math.abs(b - cy[k + 2]);
        if (diff < 40) continue;
        // Start from the cyan pixel: cyan-blue light becomes green light of the same brightness.
        r = cy[k]; g = cy[k + 1]; b = cy[k + 2];
        f = Math.min(1, (diff - 40) / 80);
        const v = Math.max(r, g, b), lo = Math.min(r, g, b);
        // (Green: full green, a little red and blue. Purple: full blue, more red than green.)
        const ng = purple ? lo + (v - lo) * 0.26 : v, nr = lo + (v - lo) * (purple ? 0.62 : 0.38), nb = purple ? v : lo + (v - lo) * 0.3;
        px[k] = px[k] + (nr - px[k]) * f; px[k + 1] = px[k + 1] + (ng - px[k + 1]) * f; px[k + 2] = px[k + 2] + (nb - px[k + 2]) * f;
        px[k + 3] = px[k + 3] + (cy[k + 3] - px[k + 3]) * f;
      } else {
        if (r < 80 || r < g * 1.55 || r < b * 1.1) continue;
        const mn = Math.min(g, b), sat = (r - mn) / r;
        if (sat < 0.35) continue;
        f = Math.min(1, (sat - 0.35) / 0.25);
        const ng = purple ? mn + (r - mn) * 0.22 : r * 0.92, nr = mn + (r - mn) * (purple ? 0.62 : 0.32), nb = purple ? r * 0.97 : mn + (r - mn) * 0.38;
        px[k] = r + (nr - r) * f; px[k + 1] = g + (ng - g) * f; px[k + 2] = b + (nb - b) * f;
      }
    }
    x.putImageData(d, 0, 0);
  } catch (e) { return red; }
  return { img: c, scale: red.scale, anchor: red.anchor, shadow: red.shadow };
}

function artFor(key, owner) {
  return ART[key + '@' + artTeam(owner)] || ART[key] || null;
}

/** Draw part of a seamless texture so one image spans 4×4 tiles (less visible repetition). */
function drawTexture(ctx, art, i, j, x, y) {
  const span = 4, img = art.img;
  const sw = img.width / span, sh = img.height / span;
  ctx.drawImage(img, (i % span) * sw, (j % span) * sh, sw, sh, x, y, TP, TP);
}

/**
 * The turret head image facing closest to `aim` (radians, 0 = right, clockwise on screen), from the
 * art keys turret-head-0 … turret-head-7 (or -15 for 16 directions), team versions first. Null if
 * there are none.
 */
function turretHead(owner, aim, type) {
  const key = (type || 'turret') + '-head-';
  const n = artFor(key + '15', owner) ? 16 : artFor(key + '7', owner) ? 8 : 0;
  if (!n) return null;
  const k = ((Math.round(aim / ((Math.PI * 2) / n)) % n) + n) % n;
  return artFor(key + k, owner);
}

/**
 * Draw an art image centred on (cx, cy) at sizePx × its scale. Art with anchor 'bottom' (buildings
 * drawn in a 3/4 view, rising above their tile) is lined up so the image's bottom edge sits on the
 * bottom edge of the tile instead; an anchor [ax, ay] puts that point of the image (fractions of
 * its size) on (cx, cy).
 */
function drawArt(ctx, art, cx, cy, sizePx, angle) {
  // Morning, evening or night: the re-lit version of the art, fading into the next time's. Whichever of the two
  // is nearer is drawn whole and the other faded over it (the old one whole for the first half of the change,
  // the new one for the second), so the see-through parts of a sprite, its soft shadow above all, keep their
  // weight right through. (The old one whole all the way made the two shadows add up as the new one faded in,
  // then snap back to one when the change ended.)
  if (art && !R.inMap) artSeen(art);
  if (TOD.active && !R.inMap && art) {
    const st = TOD.state, A = todVariant(art, st.a), B = st.f > 0.002 && st.b !== st.a ? todVariant(art, st.b) : A;
    if (B === A) { drawArtRaw(ctx, A, cx, cy, sizePx, angle); return; }
    const late = st.f >= 0.5, over = late ? 1 - st.f : st.f, ga = ctx.globalAlpha;
    drawArtRaw(ctx, late ? B : A, cx, cy, sizePx, angle);
    if (over > 0.002) { ctx.globalAlpha = ga * over; drawArtRaw(ctx, late ? A : B, cx, cy, sizePx, angle); ctx.globalAlpha = ga; }
    return;
  }
  drawArtRaw(ctx, art, cx, cy, sizePx, angle);
}

/** Note that `art` is being drawn now: what has been on screen lately gets its next time-of-day version ready ahead (todWarm). */
function artSeen(art) {
  if (art.seen === undefined) (R.artSeen || (R.artSeen = [])).push(art);
  art.seen = R.time;
}

/**
 * Draw art that goes over the already-graded ground (bridge piers, towers and cables, Viaduct decks,
 * level-crossing barriers) in the current light: draw(entry) gets the time's re-lit version of `art`
 * (or a graded copy), and again the next time's at its share while the light changes.
 */
function withTod(ctx, art, draw) {
  if (art && !R.inMap) artSeen(art);
  if (!TOD.active || R.inMap || !art) { draw(art); return; }
  const st = TOD.state, A = todVariant(art, st.a), B = st.f > 0.002 && st.b !== st.a ? todVariant(art, st.b) : A;
  if (B === A) { draw(A); return; }
  const late = st.f >= 0.5, over = late ? 1 - st.f : st.f, ga = ctx.globalAlpha; // (as in drawArt)
  draw(late ? B : A);
  if (over > 0.002) { ctx.globalAlpha = ga * over; draw(late ? A : B); ctx.globalAlpha = ga; }
}

function drawArtRaw(ctx, art, cx, cy, sizePx, angle) {
  if (!art) return; // (an image that failed to load: nothing, rather than a frame that throws)
  const s = sizePx * (art.scale || 1);
  const img = artMip(art, s * (R.drawScale || 1));
  if (Array.isArray(art.anchor) && !angle) {
    ctx.drawImage(img, cx - art.anchor[0] * s, cy - art.anchor[1] * s, s, s);
    return;
  }
  if (art.anchor === 'bottom' && !angle) cy += (sizePx - s) / 2;
  if (angle) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
    ctx.drawImage(img, -s / 2, -s / 2, s, s);
    ctx.restore();
  } else ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
}

/**
 * Where image `img` is solid, coarsely, for telling what a sprite covers on screen (picking a tall building by its
 * upper floors, Passenger Town's fade): { W, H, a } (a cell of `a` is 1 where the picture is mostly opaque, the
 * picture cut into W × H cells, at most 256 a side), worked out once an image. Null when the pixels can't be read (a
 * page opened from a file): then the whole picture counts. Looks only.
 */
const _artMasks = new WeakMap();
function artMask(img) {
  if (!img || !img.width) return null;
  let m = _artMasks.get(img);
  if (m !== undefined) return m;
  m = null;
  try {
    const k = Math.max(1, Math.ceil(Math.max(img.width, img.height) / 256)), W = Math.ceil(img.width / k), H = Math.ceil(img.height / k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    m = { W, H, a };
  } catch (e) { m = null; }
  _artMasks.set(img, m);
  return m;
}
/** Is picture `img`, drawn over (x0, y0)-(x1, y1), solid at (x, y)? (All in one unit; the whole box when unreadable.) */
function artSolidAt(img, x0, y0, x1, y1, x, y) {
  if (x < x0 || x >= x1 || y < y0 || y >= y1) return false;
  const m = artMask(img);
  if (!m) return true;
  return m.a[Math.min(m.H - 1, ((y - y0) / (y1 - y0) * m.H) | 0) * m.W + Math.min(m.W - 1, ((x - x0) / (x1 - x0) * m.W) | 0)] === 1;
}

/**
 * The copy of an art image to draw at `px` device pixels wide. Big images shrunk a long way in one
 * step come out jagged and shimmer as they move, so each image keeps a chain of half-size copies
 * (made once, smoothly) and draws from the smallest one that is still at least as big as needed.
 */
function artMip(art, px) {
  const img = art.img;
  if (px >= img.width * 0.75 || img.width < 64) return img;
  if (!art.mips) {
    art.mips = [];
    let src = img, w = img.width, h = img.height;
    while (w >= 48) {
      w = Math.round(w / 2); h = Math.round(h / 2);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const cx = c.getContext('2d');
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(src, 0, 0, w, h);
      art.mips.push(c);
      src = c;
    }
  }
  let best = img;
  for (const m of art.mips) { if (m.width >= px) best = m; else break; }
  return best;
}

/* ------------------------------------------------------------------ setup */

function initRender(canvas) {
  R.canvas = canvas;
  R.ctx = canvas.getContext('2d');
  resizeRender();
  window.addEventListener('resize', resizeRender);
  window.addEventListener('orientationchange', () => setTimeout(resizeRender, 250));
  window.addEventListener('pageshow', resizeRender);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeRender);
  // (the graphics chip reset: every picture kept on it is made again, see gpuReset)
  canvas.addEventListener('contextlost', () => { R.gpuLost = true; });
  canvas.addEventListener('contextrestored', () => { clearTimeout(R.gpuTimer); R.gpuTimer = setTimeout(gpuReset, GPU_RESET_WAIT); });
}

/*
 * The graphics chip reset (Dec 6 2026: the owner's game went dark in the middle of a game, the ground and nearly every
 * building and robot gone, only the marks, lights and interface left). When the browser's graphics process starts again
 * (a driver hiccup, the computer waking, another app wanting the chip's memory), every canvas kept on the chip is wiped.
 * The screen is drawn afresh each frame and comes straight back, but what was drawn once and kept (the baked ground and
 * its sharp chunks, the art's smaller and team-coloured copies, its time-of-day versions, the land beyond the map, the
 * cane clumps, the glows and the rest) stayed empty for the rest of the game. The browser says when it happens
 * (contextlost, then contextrestored, on each canvas): a moment after the screen's own is back, every kept picture is
 * let go, so each is made again as it's next drawn, and the map is baked again. Looks only: the game itself never
 * reads any of it. (A browser that never wipes its canvases never says so, and nothing here runs.)
 */
const GPU_RESET_WAIT = 250; // ms after the screen's canvas is back (the others come back with it)
function gpuReset() {
  R.gpuLost = false;
  R.gpuResets = (R.gpuResets || 0) + 1;
  const zap = (o, ...keys) => { if (o) for (const k of keys) o[k] = null; };
  const empty = (o) => { if (o) for (const k of Object.keys(o)) delete o[k]; };
  // The art: each picture's smaller copies, slices, darkened and graded versions; the green and purple teams' are
  // recoloured again when next asked for (artTeamLater). The pictures themselves are images, which keep.
  if (typeof ART === 'object') {
    for (const k of Object.getOwnPropertyNames(ART)) {
      const d = Object.getOwnPropertyDescriptor(ART, k), a = d && d.value;
      if (!a) continue;
      const tm = /@([23])(?![0-9])/.exec(k);
      if (tm && a.img && a.img.getContext && ART[k.replace(tm[0], '@1')]) { delete ART[k]; artTeamLater(k.replace(tm[0], '@1'), +tm[1]); continue; }
      a.mips = null; a.slices = null; delete a.todv; delete a.graded; delete a.dark; delete a.caveLit;
    }
  }
  // Kept on R by render.js, fx.js, ambient.js, warfx.js, weather.js and the rest.
  zap(R, 'texCache', 'glows', 'fxPools', 'fxBlobs', 'fxPuff', 'fxPuffD', 'lavaGlow', 'lavaCurrent', 'lavaArt', 'lavaVent', 'steamPuff', 'icbm',
    'ambPuff', 'ambSmudge', 'wxClouds', 'wxTex', 'wfxFlame', 'wfxSmoke', 'wfxSoot', 'scarCv', 'scarLater', 'tunL', 'tunMM', 'breachBuf', 'crashBodies');
  if (R.radfx) R.radfx.ruin = {};
  if (R.amb) { for (const e of R.amb.ruins || []) e.spr = null; for (const e of (R.amb.wrecks && R.amb.wrecks.values()) || []) if (e) e.spr = null; R.amb.px = 0; R.amb.buf = null; }
  empty(WORK_TOOLS); empty(GOODS_CRATES); CITY_LED.clear(); _megaNightLayers = new WeakMap();
  if (typeof MM === 'object') { zap(MM, 'tiles', 'base', 'baseCtx'); MM.dirty = true; }
  // The time of day's (js/daynight.js), the sunset's (js/sunset.js) and the land beyond the map's (js/nature.js).
  if (typeof TOD === 'object') { zap(TOD, 'street', 'glowDisc', 'cityBuf'); TOD.poolTint = {}; }
  if (typeof DUSK === 'object') { zap(DUSK, 'dots', 'cast', 'castC', 'water'); DUSK.gc = {}; DUSK.shafts = {}; if (typeof duskSilReset === 'function') duskSilReset(); }
  if (typeof duskHazeCv !== 'undefined') duskHazeCv = null;
  if (typeof NAT === 'object') zap(NAT, 'off', 'veg', 'water', 'frost', 'puffs', 'warp', 'buf', 'buf2');
  // The rest, file by file.
  if (typeof REED === 'object') REED.cache.clear();
  if (typeof SEEP === 'object') SEEP.sprite = null;
  if (typeof RT === 'object') { RT.layer = null; RT.layerKey = ''; }
  if (typeof _tv !== 'undefined') { _tv.clear(); _tg.c = null; _tg.ver = -1; for (const e of _ta.img.values()) if (e) e.mips = null; }
  if (typeof _wa !== 'undefined') { _wa.tint.clear(); for (const e of _wa.img.values()) if (e) e.mips = null; }
  if (typeof _tfSoil !== 'undefined') { empty(_tfSoil); empty(_tfHeap); empty(_tfStake); empty(_graderArt); }
  if (typeof RSP === 'object') { RSP.spr = {}; RSP.fit.clear(); zap(RSP, 'rocks', 'far', 'tiles'); }
  if (typeof ORBV === 'object') { zap(ORBV, 'tex', 'stars', 'dk'); ORBV.tint = {}; ORBV.dkVer = -2; }
  if (typeof UI === 'object' && UI.icons) UI.icons = {}; // (the build menu's pictures, drawn from the art)
  // The map, baked again on new canvases (the old ones may not be back yet).
  zap(R, 'map', 'mapCtx', 'glowMap', 'terr', 'terrCtx');
  if (S) { try { bakeMap(); } catch (e) { console.error('Terrafall: the map could not be baked again.', e); } }
  R.dirty = true;
}

// Drawing resolution. Retina screens draw at up to 2x, but never more than R.budget pixels (about a
// 4K screen's worth): a 5K iMac at 2x would be 15 million pixels a frame, four times the work, and
// drop to a few frames a second. If frames still come slowly, watchFrameRate lowers the budget (and
// raises it again when there's room).
const RENDER_BUDGET = 8.3e6;

/*
 * Graphics (a device setting, in the pause menu and Custom Game's Rules; kept in localStorage, never in the game): how
 * much drawing the device is asked for. Auto is the game as it always was. For each step: dpr, the most device pixels
 * drawn to a CSS pixel; budget, the most pixels a frame (and how high watchFrameRate steps back up); fps, a cap on frames
 * a second (0: as many as the screen shows; see frame in main.js); fx and wx, how many sparks, embers, smoke puffs and
 * weather specks next to Auto's (js/fx.js, js/weather.js); hd, the device pixels a tile beyond which the ground is drawn
 * from the 64 and from the 128 px-a-tile chunks (hdLevel); hdMem, the chunk memory kept, next to Auto's; night, 0 the
 * simpler night lights, 1 as ever, 2 the richest (js/daynight.js); quick, watchFrameRate steps down sooner, and further
 * when frames are very slow.
 */
const GFX_STEPS = ['saver', 'auto', 'high', 'ultra'];
const GFX_LEVELS = {
  saver: { dpr: 1, budget: RENDER_BUDGET, fps: 30, fx: 0.5, wx: 0.5, hd: [TP * 1.2, 64 * 1.25], hdMem: 1, night: 0, quick: false },
  auto: { dpr: 2, budget: RENDER_BUDGET, fps: 0, fx: 1, wx: 1, hd: [TP * 1.2, 64 * 1.25], hdMem: 1, night: 1, quick: false },
  high: { dpr: 2, budget: 21e6, fps: 0, fx: 1.5, wx: 1, hd: [TP, 64], hdMem: 2, night: 1, quick: true }, // (a 6K screen at 2×)
  ultra: { dpr: Infinity, budget: 36e6, fps: 0, fx: 2, wx: 2, hd: [TP, 64], hdMem: 2, night: 2, quick: true }, // (the screen's own: up to 8K at 2×)
};
const GFX_KEY = 'terrafall.graphics';
R.gfx = 'auto';
try { const v = localStorage.getItem(GFX_KEY); if (GFX_STEPS.includes(v)) R.gfx = v; } catch (e) { /* storage unavailable */ }
/** The Graphics step now ('saver', 'auto', 'high' or 'ultra'), and its settings. */
function gfxStep() { return R.gfx; }
function gfx() { return GFX_LEVELS[R.gfx] || GFX_LEVELS.auto; }
/** Change the Graphics step, at once: the resolution starts again from the step's own, and the sharp ground is made again. */
function setGfxStep(v) {
  R.gfx = GFX_STEPS.includes(v) ? v : 'auto';
  try { localStorage.setItem(GFX_KEY, R.gfx); } catch (e) { /* storage unavailable */ }
  R.budget = 0; R.fw = null;
  if (R.glowMap && S && lavaMap()) bakeGlow(); // (living lava's glow moves with it, Saver's is baked: drawLavaLife)
  const most = Math.round(SMOKE_MAX * gfx().fx);
  if (SMOKE.puffs.length > most) SMOKE.puffs.splice(0, SMOKE.puffs.length - most);
  hdReset();
  if (R.canvas) resizeRender();
  R.dirty = true;
}

function resizeRender() {
  // Installed web apps on iPhone sometimes report a viewport shorter than the screen; take the
  // largest of the measurements so the map always reaches the bottom edge.
  const vv = window.visualViewport, q = gfx();
  R.w = Math.max(window.innerWidth, document.documentElement.clientWidth);
  R.h = Math.max(window.innerHeight, document.documentElement.clientHeight, vv ? Math.round(vv.height) : 0);
  const fit = Math.sqrt((R.budget || q.budget) / Math.max(1, R.w * R.h));
  R.dpr = Math.min(q.dpr, window.devicePixelRatio || 1, Math.max(1, fit));
  R.canvas.width = Math.round(R.w * R.dpr);
  R.canvas.height = Math.round(R.h * R.dpr);
  R.canvas.style.width = R.w + 'px';
  R.canvas.style.height = R.h + 'px';
  if (S) clampCam();
  layoutMinimap(); // (it's drawn at the same resolution: sized again whenever that changes)
}

/**
 * Called every frame with the milliseconds since the last one. If the game runs below about 45 frames a
 * second for a couple of seconds while drawing at more than 1x, and drawing is what's slow, draw at a lower
 * resolution (never below 1x; the buttons and text stay sharp, they aren't on the canvas); when frames come
 * easily again, go back up a step at a time.
 *
 * What's slow: render adds up how long each frame spent drawing (fw.draw) and doing everything before it,
 * the simulation mostly (fw.other). Frames that come at a steady beat with little of it spent working are
 * being held there by the screen or a power-saving mode (an iPhone in Low Power Mode draws 30 a second), and
 * a game at 3× speed is slow in its simulation: a smaller picture helps neither, so those are left alone.
 * A step back up that has to be undone straight away waits twice as long before it's tried again.
 * High and Ultra (gfx().quick) start higher, so they come down sooner and from further: once most frames of a second
 * and a half have been slow (not one long one) rather than after 120 frames, two steps at once when frames come under
 * 25 a second, and frames of up to a second count (a picture too big to draw four times a second is the very thing to
 * fix: past 250 ms Auto takes a frame for a hitch and starts counting again).
 */
function watchFrameRate(ms) {
  const fw = R.fw || (R.fw = { n: 0, sum: 0, sq: 0, draw: 0, other: 0, t0: 0, good: 0, wait: 5, upAt: -9, late: 0 });
  const q = gfx();
  if (ms > (q.quick ? 1000 : 250) || document.hidden) { fw.n = fw.sum = fw.sq = fw.draw = fw.other = fw.t0 = fw.late = 0; return; }
  fw.t0 = performance.now();
  fw.n++; fw.sum += ms; fw.sq += ms * ms;
  if (ms > 22) fw.late++;
  const most = !q.quick || fw.late > fw.n / 2, slow = q.quick && most && fw.sum > 1500;
  if (fw.n < 120 && !slow) return;
  const avg = fw.sum / fw.n, dev = Math.sqrt(Math.max(0, fw.sq / fw.n - avg * avg)), draw = fw.draw / fw.n, other = fw.other / fw.n;
  fw.n = fw.sum = fw.sq = fw.draw = fw.other = fw.late = 0;
  fw.win = (fw.win || 0) + 1;
  const held = dev < 1.5 && draw + other < avg * 0.5; // a steady beat the game isn't filling
  const simBound = other > avg * 0.5 && draw < avg * 0.25;
  if (avg > 22 && most && !held && !simBound) {
    fw.good = 0;
    if (R.dpr > 1.05) {
      if (fw.win - fw.upAt <= 3) fw.wait = Math.min(80, fw.wait * 2); // (the last step up was too much)
      R.budget = Math.max(R.w * R.h, R.w * R.h * R.dpr * R.dpr * (q.quick && avg > 40 ? 0.36 : 0.6));
      resizeRender();
    }
  } else if (R.budget && (avg < 19 || held) && draw * 1.7 < 11) {
    // Room to spare: after `wait` such stretches in a row (ten seconds' worth at first), a step back up.
    if (++fw.good < fw.wait) return;
    fw.good = 0; fw.upAt = fw.win;
    R.budget = R.budget / 0.6;
    if (R.budget >= q.budget || Math.sqrt(R.budget / Math.max(1, R.w * R.h)) >= Math.min(q.dpr, window.devicePixelRatio || 1)) R.budget = 0;
    resizeRender();
  } else fw.good = 0;
}

function minZoom() { return Math.max(8, Math.min(R.w / (S.W + 2), R.h / (S.H + 2))); }
function maxZoom() { return 80; }

function clampCam() {
  const c = R.cam;
  c.z = clamp(c.z, minZoom(), maxZoom());
  const hw = R.w / 2 / c.z, hh = R.h / 2 / c.z;
  // The map may scroll a little past its edges so the edge tiles can be brought out from under
  // the top bar, the banner and the side panel.
  const wide = isWide();
  const padX = Math.max(1, Math.min(R.w * 0.3, 440) / c.z), padT = Math.max(1.5, (R.h * (wide ? 0.12 : 0.22)) / c.z);
  // (R.lift: the share of the screen a bottom panel covers, so the last rows can be brought out above it.)
  const padB = Math.max(2.5, (R.h * (wide ? 0.08 : Math.max(0.4, (R.lift || 0) + 0.14))) / c.z);
  c.x = S.W / 2 <= hw ? S.W / 2 : clamp(c.x, hw - padX, S.W - hw + padX);
  c.y = S.H / 2 <= hh ? S.H / 2 : clamp(c.y, hh - padT, S.H - hh + padB);
}

/** Desktop / widescreen layout (matches the CSS media query). */
function isWide() { return R.w >= 1000 && R.h >= 520; }

/** Jump the camera to (x, y). A jump is the player's (a key, the minimap, a message's Go): it ends a Follow (js/ui.js). */
function centerOn(x, y) { if (typeof followStop === 'function') followStop(); R.cam.x = x; R.cam.y = y; clampCam(); }
/** A point of the flat frame being drawn (css px) on the map: what the drawing code culls by. */
function viewToWorld(sx, sy) { return { x: (sx - R.w / 2) / R.cam.z + R.cam.x, y: (sy - R.h / 2) / R.cam.z + R.cam.y }; }
// (Screen points go through the planet view's tilt, zoomed far out: js/nature.js. Clicks, picking and sounds use these.)
function screenToWorld(sx, sy) { if (typeof natureUnwarp === 'function') ({ x: sx, y: sy } = natureUnwarp(sx, sy)); return viewToWorld(sx, sy); }
function worldToScreen(wx, wy) { const x = (wx - R.cam.x) * R.cam.z + R.w / 2, y = (wy - R.cam.y) * R.cam.z + R.h / 2; return typeof natureWarpPt === 'function' ? natureWarpPt(x, y) : { x, y }; }

/* ------------------------------------------------------------------ baked map */

function bakeMap() {
  // A completely flat map uses the mid-level colours.
  let maxElev = 0;
  for (let t = 0; t < S.W * S.H; t++) if (S.elev[t] > maxElev) maxElev = S.elev[t];
  R.levelOffset = maxElev === 0 ? 1 : 0;
  R.skyFloor = !!(S.settings && SHAPE_PRESETS[S.settings.shape || 0] && SHAPE_PRESETS[S.settings.shape || 0].sky);
  R.void = ringShape(); // (The Ring: the void tiles are left clear over the space behind: js/ring.js)
  R.orbital = orbitalShape(); // (Orbital platforms: station decks over the high atmosphere: js/orbital.js)
  R.grave = graveShape(); // (The Graveyard: the hulks of dead ships over The Ring's backdrop: js/grave.js)
  R.vf = voidShape(); // (The Void Fleet: home stations' decks as Orbital's, rocks as The Ring's, over The Ring's backdrop: js/fleet.js)
  RSP.land = null;
  applyBiome();
  R.lavaRnd = lavaAnywhere() ? new Uint8Array(S.W * S.H) : null; // (each tile's rounded corners at lava as baked: lavaCorners)
  R.lavaRndBaked = false;
  // The same canvases are used again (sizing one empties it): a new one for every bake left the last whole-map
  // image, tens of megabytes of it, waiting to be collected, and a phone has only so much canvas memory.
  if (!R.map) R.map = document.createElement('canvas');
  // Keep the whole-map canvas within 4096 pixels on each side. Close views still use HD chunks.
  const px = R.mapPx = Math.min(TP, Math.floor(4096 / Math.max(S.W, S.H)));
  R.map.width = S.W * px;
  R.map.height = S.H * px;
  R.mapCtx = R.map.getContext('2d');
  const scale = px / TP;
  R.mapCtx.setTransform(scale, 0, 0, scale, 0, 0);
  R.mapCtx.hdScale = scale;
  hdReset();
  seepIndexBuild(); // (the oil seeps' puddles, drawn with the ground: js/seep.js)
  R.reedAt = null;
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) drawTile(i, j);
  R.lavaRndBaked = true;
  drawStalks(R.mapCtx, 0, 0, S.W - 1, S.H - 1); // (Fiber's clumps of cane, standing up over the tile above: js/reedcane.js)
  drawPlants(R.mapCtx, 0, 0, S.W - 1, S.H - 1);
  bakeGlow();
  if (typeof duskSilReset === 'function') duskSilReset(); // (the plants' sunset silhouettes are made again for the new map)
  if (!R.terr) R.terr = document.createElement('canvas');
  R.terr.width = S.W; R.terr.height = S.H;
  R.terrCtx = R.terr.getContext('2d');
  R.terrVer = -1;
  S.dirtyTiles.length = 0;
  MM.dirty = true;
}

function flushDirtyTiles() {
  // A scarred tile's ground blends into the tiles round it (paintScarGround), so they're painted again too: not with it
  // (a big blast would hold up the frame), but a few a frame after (scarLater), so a seam shows for a moment at most.
  if (R.scarLater && R.scarLater.of !== S) R.scarLater = null;
  R.scarKeep = new Map();
  try { flushTiles(); } finally { R.scarKeep = null; }
}

/** (flushDirtyTiles, inside: the deferred scar tiles first, then the changed tiles.) */
function flushTiles() {
  if (R.scarLater && R.scarLater.q.size) {
    const t0 = performance.now(), L = R.scarLater.q;
    for (const t of L) { L.delete(t); repaintTile(t); if (performance.now() - t0 > 2) break; }
  }
  if (!S.dirtyTiles.length) return;
  MM.dirty = true;
  const seen = new Set();
  for (const t of S.dirtyTiles) {
    if (seen.has(t)) continue;
    seen.add(t);
    repaintTile(t);
  }
  if (S.crater && S.ash) {
    for (const t of seen) {
      const i = t % S.W, j = (t / S.W) | 0;
      if (!(S.ash[t] || S.crater[t] || scarBlight(i, j) || scarSpill(i, j))) continue;
      R.scarLater = R.scarLater || { of: S, q: new Set() };
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { const u = inMap(a, b) ? tIdx(a, b) : -1; if (u >= 0 && !seen.has(u)) R.scarLater.q.add(u); }
    }
  }
  S.dirtyTiles.length = 0;
}

/** Paint tile t again everywhere it's baked: the map, its glow and sunset silhouettes, and the sharp chunks. */
function repaintTile(t) {
  const i = t % S.W, j = (t / S.W) | 0;
  redrawAround(R.mapCtx, i, j);
  if (R.glowMap) glowTiles(i - 1, j - 1, i + 1, j + 1);
  if (typeof duskSilTiles === 'function') duskSilTiles(i - 1, j - 1, i + 1, j + 1); // (the plants' sunset silhouettes)
  if (R.hd) for (const ch of R.hd.chunks.values()) if (i >= ch.i0 - 1 && i <= ch.i0 + HD_CHUNK && j >= ch.j0 - 1 && j <= ch.j0 + HD_CHUNK) redrawAround(ch.ctx, i, j);
}

/**
 * Repaint a changed tile. Plants are drawn after all the ground (a tree's crown may lean over its
 * neighbours), so the tile and the 8 round it are repainted, then every plant that can reach them is
 * drawn again, clipped to those 9 tiles: no crown is cut off, and a cleared plant leaves nothing behind.
 */
function redrawAround(ctx, i, j) {
  const canyon = SHAPE_PRESETS[S.settings?.shape || 0].grandCanyon;
  if (!canyon && !(R.look?.plantScale || R.secondRegion?.look.plantScale) && !reedNear(i, j)) { drawTile(i, j, ctx); drawPlants(ctx, i, j, i, j); return; } // no scenery spills onto the next tile (a Stalk's canes do: reedNear)
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (inMap(a, b)) drawTile(a, b, ctx);
  ctx.save();
  ctx.beginPath();
  ctx.rect((i - 1) * TP, (j - 1) * TP, 3 * TP, 3 * TP);
  ctx.clip();
  drawStalks(ctx, i - 2, j - 2, i + 2, j + 2);
  drawPlants(ctx, i - 2, j - 2, i + 2, j + 2);
  ctx.restore();
}

/**
 * Repaint the tiles i0..i1 × j0..j1 (and one round them) in the ground bakes: the whole-map bake, the night glow map
 * and any sharp chunk they touch, the plants over them drawn again (a seep's puddle made again as it is pumped: seepFrame).
 */
function redrawRegion(i0, j0, i1, j1) {
  if (!R.mapCtx) return;
  i0 = Math.max(0, i0 - 1); j0 = Math.max(0, j0 - 1); i1 = Math.min(S.W - 1, i1 + 1); j1 = Math.min(S.H - 1, j1 + 1);
  const ctxs = [R.mapCtx];
  if (R.hd) for (const ch of R.hd.chunks.values()) if (i1 >= ch.i0 - 1 && i0 <= ch.i0 + HD_CHUNK && j1 >= ch.j0 - 1 && j0 <= ch.j0 + HD_CHUNK) ctxs.push(ch.ctx);
  for (const ctx of ctxs) {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) drawTile(i, j, ctx);
    ctx.save();
    ctx.beginPath(); ctx.rect(i0 * TP, j0 * TP, (i1 - i0 + 1) * TP, (j1 - j0 + 1) * TP); ctx.clip();
    drawStalks(ctx, i0 - 1, j0 - 1, i1 + 1, j1 + 1);
    drawPlants(ctx, i0 - 1, j0 - 1, i1 + 1, j1 + 1);
    ctx.restore();
  }
  if (R.glowMap) glowTiles(i0, j0, i1, j1);
  if (typeof duskSilTiles === 'function') duskSilTiles(i0, j0, i1, j1);
  MM.dirty = true;
}

/*
 * Night glow: biomes whose ground, water or plants glow after dark (the alien bloom's veins and plants,
 * the ashlands' embers) have glow art (ground-glow-<b>, water-glow-<b>, plant-<b>-<k>-glow) baked into a
 * map of its own, GLOW_PX a tile, which is added on at night (drawBiomeGlow).
 */
const GLOW_PX = 16;
function bakeGlow() {
  const old = R.glowMap && R.glowMap.c;
  R.glowMap = null;
  const biomes = R.secondRegion ? [R.biome, R.secondRegion.biome] : [R.biome];
  let any = !!(biomes.some((b) => ART['ground-glow-' + b] || ART['water-glow-' + b]) || S.hollow || typeof drawStalks === 'function' || SEEP.list.length); // (the Hollow: its Bloom veins glow; Stalks' rings and the oil seeps' gleam everywhere)
  for (let k = 1; k <= PLANT_KINDS && !any; k++) if (biomes.some((b) => ART[`plant-${b}-${k}-glow`])) any = true;
  if (!any) { if (old) old.width = old.height = 0; return; }
  const c = old || document.createElement('canvas'); // (used again, as bakeMap's are)
  c.width = S.W * GLOW_PX; c.height = S.H * GLOW_PX;
  // (read back where each tile is drawn again, for which tiles have any glow: kept off the graphics chip, as it is
  // drawn only when the ground changes, and drawn from as a whole)
  const ctx = c.getContext('2d', { willReadFrequently: true }), k = GLOW_PX / TP;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.hdScale = k;
  R.glowMap = { c, ctx, occ: new Uint8Array(S.W * S.H) };
  glowTiles(0, 0, S.W - 1, S.H - 1);
}

/** Redraw the night glow of tiles i0..i1 × j0..j1 (ground, water, and any plant's glow reaching them). */
function glowTiles(i0, j0, i1, j1) {
  const G = R.glowMap;
  if (!G) return;
  const ctx = G.ctx;
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(S.W - 1, i1); j1 = Math.min(S.H - 1, j1);
  ctx.clearRect(i0 * TP, j0 * TP, (i1 - i0 + 1) * TP, (j1 - j0 + 1) * TP);
  R.inMap = true;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const t = tIdx(i, j), b = renderBiomeAt(t);
    const gArt = ART['ground-glow-' + b], wArt = ART['water-glow-' + b];
    if (S.terrain[t] === T_GROUND && gArt && !S.road[t] && !S.bAt[t]) drawTexture(ctx, gArt, i, j, i * TP, j * TP);
    else if (S.terrain[t] === T_WATER && wArt && !S.road[t] && !(lavaLive() && lavaSurface(t))) drawTexture(ctx, wArt, i, j, i * TP, j * TP); // (living lava carries its own glow, moving with it: drawLavaLife)
    drawSeepTile(ctx, i, j, i * TP, j * TP, t, true); // (an oil seep's puddle: its rim and sheen as a faint gleam)
    if (S.res[t] && S.res[t] !== R_STALK && !S.road[t] && !(S.rail && S.rail[t])) resourceGlow(ctx, S.res[t], S.amt[t], S.grow[t], i, j); // (the Bloom's veins; Stalks' rings below)
    if (S.rail && S.rail[t]) railGlowTile(ctx, i, j, t); // (electrified track's halo: drawRailPower)
    if (S.ewK && typeof t4Glow === 'function') t4Glow(ctx, i, j, t); // (an earthwork's lamps and cat's-eyes: js/terraform4.js)
    if ((S.seams || S.sbed) && typeof t3Glow === 'function') t3Glow(ctx, i, j, t); // (a found seam's cracks and a Crystal Seedbed's pins and tips: js/terraform3.js)
    if (S.hollow) hollowTileGlow(ctx, i, j, t);
    // (rounded shores: each corner glows as what it now shows)
    for (const { fill, dx, dy } of shoreRounds(i, j)) {
      ctx.save(); shoreCornerPath(ctx, i * TP, j * TP, dx, dy); ctx.clip();
      ctx.clearRect(i * TP, j * TP, TP, TP);
      const art = fill === 'land' ? gArt : wArt;
      if (art) drawTexture(ctx, art, i, j, i * TP, j * TP);
      ctx.restore();
    }
    // (rounded lava shores, the same: a lava tile's corner glows as the ground or water there, a bank's as the lava)
    const lm = R.lavaRnd ? lavaRounds(i, j) : 0;
    for (let k = 0; lm && k < 4; k++) {
      if (!(lm & (1 << k))) continue;
      const [dx, dy] = LAVA_CORNERS[k], b2 = renderBiomeAt(tIdx(i + dx, j + dy));
      ctx.save(); ctx.beginPath(); lavaCornerShape(ctx, i * TP, j * TP, TP, dx, dy); ctx.clip();
      ctx.clearRect(i * TP, j * TP, TP, TP);
      const art = !lavaSurface(t) ? (lavaLive() ? null : ART['water-glow-' + b2]) : lm & (16 << k) ? ART['water-glow-' + b2] : gArt;
      if (art) drawTexture(ctx, art, i, j, i * TP, j * TP);
      ctx.restore();
    }
  }
  R.inMap = false;
  ctx.save();
  ctx.beginPath(); ctx.rect(i0 * TP, j0 * TP, (i1 - i0 + 1) * TP, (j1 - j0 + 1) * TP); ctx.clip();
  drawStalks(ctx, i0 - 1, j0 - 1, i1 + 1, j1 + 1, true); // (their rings' halo, reaching over the tiles round them: js/reedcane.js)
  drawPlants(ctx, i0 - 1, j0 - 1, i1 + 1, j1 + 1, true);
  ctx.restore();
  glowOcc(G, i0, j0, i1, j1);
}

/**
 * Which of tiles i0..i1 × j0..j1 have any glow in the night glow map (G.occ, 1 for those), read back from it: the glow
 * is laid over the screen only where there is some (drawBiomeGlow). Where it can't be read (a page opened from a
 * file), every tile counts.
 */
function glowOcc(G, i0, j0, i1, j1) {
  if (!G.occ) return;
  const P = GLOW_PX, w = (i1 - i0 + 1) * P;
  for (let b0 = j0; b0 <= j1; b0 += 8) { // (eight rows of tiles at a time: a whole big map at once is tens of megabytes)
    const b1 = Math.min(j1, b0 + 7);
    let d;
    try { d = G.ctx.getImageData(i0 * P, b0 * P, w, (b1 - b0 + 1) * P).data; } catch (e) { G.occ = null; return; }
    for (let j = b0; j <= b1; j++) for (let i = i0; i <= i1; i++) {
      let on = 0;
      for (let y = (j - b0) * P, y1 = y + P; y < y1 && !on; y++) for (let x = (i - i0) * P, o = (y * w + x) * 4 + 3, x1 = x + P; x < x1; x++, o += 4) if (d[o]) { on = 1; break; }
      G.occ[j * S.W + i] = on;
    }
  }
}

/**
 * A resource's light in the night glow map, from its art's glow image where it has one (drawn just as drawResource draws
 * the resource): a Bloom vein (or, without art, a violet glow). (A Stalk's rings are drawn with the clumps, drawStalks in
 * js/reedcane.js, and an oil seep's gleam with its puddle, drawSeepTile.)
 */
function resourceGlow(ctx, type, amt, grow, i, j) {
  const cx = i * TP + TP / 2, cy = j * TP + TP / 2;
  if (type === R_VEIN) {
    if (ART['vein-glow-hollow']) drawArt(ctx, ART['vein-glow-hollow'], cx, cy, TP * (0.5 + 0.5 * grow));
    else veinGlow(ctx, i, j, grow);
  }
}

/** A Bloom vein's glow in the night glow map (dimmer while it grows back): violet light along it. */
function veinGlow(ctx, i, j, grow) {
  const x = i * TP + TP / 2, y = j * TP + TP / 2, g = ctx.createRadialGradient(x, y, 1, x, y, TP * 0.6);
  g.addColorStop(0, `rgba(205,130,255,${0.55 * (0.3 + 0.7 * grow)})`); g.addColorStop(1, 'rgba(160,80,240,0)');
  ctx.fillStyle = g;
  ctx.fillRect(i * TP - TP * 0.1, j * TP - TP * 0.1, TP * 1.2, TP * 1.2);
}

/**
 * Lay a soft layer over ctx only where there is something in it. draw() lays all of it over ctx, as ever; M marks (1)
 * its blocks with anything in them (bw × bh, row by row); rect(i0, j0, i1, j1) is where blocks i0..i1-1 × j0..j1-1 fall
 * on screen, as [x0, y0, x1, y1] in ctx's units. Each row's runs of marked blocks (a run carried on down while the rows
 * below have the same one) get a rectangle, and the layer is drawn once in each, clipped to it in whole pixels (a plain
 * cut: inside, the picture is exactly the one drawn whole). The marks must reach past everything in the layer by more
 * than its smoothing does, so that outside them it is clear. Without the graphics chip a layer stretched over the
 * screen costs for every pixel it covers, and most of these (the city's haze, the cloud shadows, the night glow, the
 * long shadows) are mostly empty. Over `all` of the blocks marked, or more than `most` rectangles: all of it at once.
 * Looks only.
 */
function blitMarked(ctx, draw, M, bw, bh, rect, all = 0.6, most = 160) {
  let n = 0;
  for (let i = 0; i < M.length; i++) n += M[i];
  if (!n) return;
  if (n > all * M.length) { draw(); return; }
  // the runs of marked blocks along each row, as [i0, j0, i1, j1] (blocks, i1 and j1 past it), a run lengthened down
  // where the row below has the same one
  const boxes = [];
  let prev = new Map(), cur = new Map();
  for (let j = 0; j < bh; j++) {
    cur.clear();
    for (let i = 0; i < bw; i++) {
      if (!M[j * bw + i]) continue;
      let e = i + 1;
      while (e < bw && M[j * bw + e]) e++;
      const up = prev.get(i);
      if (up && up[2] === e) { up[3] = j + 1; cur.set(i, up); } else { const b = [i, j, e, j + 1]; boxes.push(b); cur.set(i, b); }
      i = e;
    }
    [prev, cur] = [cur, prev];
  }
  const T = ctx.getTransform ? ctx.getTransform() : null;
  if (boxes.length > most || !T || T.b || T.c) { draw(); return; }
  for (const b of boxes) {
    const r = rect(b[0], b[1], b[2], b[3]);
    const x0 = Math.round(T.a * r[0] + T.e), x1 = Math.round(T.a * r[2] + T.e), y0 = Math.round(T.d * r[1] + T.f), y1 = Math.round(T.d * r[3] + T.f); // (rounded alike, so rectangles side by side meet without a gap or an overlap)
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    ctx.setTransform(T);
    draw();
    ctx.restore();
  }
}

/**
 * Mark in M (bw × bh blocks of B px each) the blocks that the rectangle (x0, y0)-(x1, y1) reaches, `pad` px more round
 * it (all in the layer's px). For blitMarked.
 */
function markBlocks(M, bw, bh, B, x0, y0, x1, y1, pad) {
  const i0 = Math.max(0, Math.floor((x0 - pad) / B)), i1 = Math.min(bw - 1, Math.floor((x1 + pad) / B));
  const j0 = Math.max(0, Math.floor((y0 - pad) / B)), j1 = Math.min(bh - 1, Math.floor((y1 + pad) / B));
  for (let j = j0; j <= j1; j++) if (i1 >= i0) M.fill(1, j * bw + i0, j * bw + i1 + 1);
}

/** Add the biome's night glow over the ground (after it's graded for the time of day), stronger the darker it is. */
function drawBiomeGlow(ctx, ox, oy, z) {
  if (!R.glowMap) return;
  const n = Math.max(fxNight(), typeof duskWake === 'function' ? duskWake() : 0); // (the Bloom's glow wakes as the light fades: js/sunset.js)
  if (n < 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = n * (0.8 + 0.2 * Math.sin(S.time * 0.9));
  ctx.imageSmoothingEnabled = true;
  const G = R.glowMap, draw = () => ctx.drawImage(G.c, ox, oy, S.W * z, S.H * z);
  // Only the parts of the map in view with any glow in them (G.occ, the tiles with any; most of the map has none but
  // on the Bloom and the ash): blocks of tiles about 48 px across on screen.
  const occ = G.occ, bt = Math.max(2, Math.ceil(48 / z));
  const ti0 = clamp(Math.floor(-ox / z) - 1, 0, S.W), tj0 = clamp(Math.floor(-oy / z) - 1, 0, S.H);
  const ti1 = clamp(Math.ceil((R.w - ox) / z) + 1, 0, S.W), tj1 = clamp(Math.ceil((R.h - oy) / z) + 1, 0, S.H);
  if (!occ || ti1 <= ti0 || tj1 <= tj0) { if (!occ) draw(); ctx.restore(); return; }
  const bw = Math.ceil((ti1 - ti0) / bt), bh = Math.ceil((tj1 - tj0) / bt);
  const M = G.M && G.M.length === bw * bh ? G.M.fill(0) : (G.M = new Uint8Array(bw * bh));
  // (a tile with glow marks its block, and the next one where it is at the block's edge: the smoothing reaches a pixel
  // of the glow map past it, an eighth of a tile at most)
  for (let j = tj0; j < tj1; j++) for (let i = ti0; i < ti1; i++) if (occ[j * S.W + i]) markBlocks(M, bw, bh, bt, i - ti0, j - tj0, i - ti0 + 1, j - tj0 + 1, 2 / GLOW_PX);
  blitMarked(ctx, draw, M, bw, bh, (i0, j0, i1, j1) => [ox + (ti0 + i0 * bt) * z, oy + (tj0 + j0 * bt) * z, ox + (ti0 + i1 * bt) * z, oy + (tj0 + j1 * bt) * z], 0.3); // (scattered over more than that, the pieces cost as much as the whole)
  ctx.restore();
}

/** The decorative plants of tiles i0..i1 × j0..j1, drawn over the ground already baked there. */
function drawPlants(ctx, i0, j0, i1, j1, glow) {
  if (!S.decor || ctx.noPlants) return; // (a sharp chunk whose plants are drawn live: natureGround)
  const prev = R.drawScale;
  R.drawScale = ctx.hdScale || 1;
  R.inMap = true;
  try {
    for (let j = Math.max(0, j0); j <= Math.min(S.H - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(S.W - 1, i1); i++) {
      const t = tIdx(i, j);
      if (!S.decor[t] || S.terrain[t] !== T_GROUND || S.road[t] || S.res[t] || S.plan[t] || S.bAt[t]) continue;
      if (S.ash && scarStump(t)) { if (!glow) drawStump(ctx, S.decor[t], i, j, i * TP, j * TP); } // (burned or shelled to a charred stump: War scars)
      else drawPlant(ctx, S.decor[t], i, j, i * TP, j * TP, glow);
    }
  } finally { R.inMap = false; R.drawScale = prev; }
}

/* ------------------------------------------------------------------ sharp map (HD chunks) */

// The whole map is baked once at TP pixels a tile, which is cheap to draw zoomed out. Zoomed in, the
// part on screen is baked again in chunks at 64 or 128 pixels a tile, so resources, roads, cliffs and
// plants stay sharp instead of being stretched. Chunks are made a few at a time, nearest the middle
// of the screen first, and the least recently seen are dropped to keep memory in check.
const HD_CHUNK = 8;      // tiles along each side of a chunk
const HD_SPARE = 10e6;   // pixels of off-screen chunks kept for when you pan back (and never more than four screens' worth)
const HD_TOTAL = 18e6;   // pixels of chunks in all: the off-screen ones give way to keep under it (what's on screen is always there)
const HD_BAKE_MS = 6;    // baking time allowed per frame

function hdReset() {
  if (R.hd) for (const ch of R.hd.chunks.values()) ch.c.width = 0;
  R.hd = { chunks: new Map(), px: 0, frame: 0 };
}

/**
 * Pixels a tile for the sharp map at this zoom (0: the whole-map bake is sharp enough). Auto (and Saver) stretch each a
 * little before the next takes over; High and Ultra take the sharper one as soon as the last would be stretched at all
 * (gfx().hd). (128 is the ground art's own: one 512 px texture spans 4 tiles.)
 */
function hdLevel(z) {
  const px = z * R.dpr, hd = gfx().hd;
  return px <= hd[0] ? 0 : px <= hd[1] ? 64 : 128;
}

function hdBake(level, cx, cy) {
  const n = HD_CHUNK * level, k = level / TP;
  const c = document.createElement('canvas');
  c.width = n; c.height = n;
  const ctx = c.getContext('2d');
  ctx.hdScale = k;
  ctx.noPlants = typeof natureLivePlants === 'function' && natureLivePlants(); // (drawn live, swaying: js/nature.js)
  ctx.setTransform(k, 0, 0, k, -cx * n, -cy * n);
  const i0 = cx * HD_CHUNK, j0 = cy * HD_CHUNK;
  // One tile of margin, so plants and resources leaning over the chunk's edge aren't cut off.
  for (let j = j0 - 1; j <= j0 + HD_CHUNK; j++) for (let i = i0 - 1; i <= i0 + HD_CHUNK; i++) if (inMap(i, j)) drawTile(i, j, ctx);
  drawStalks(ctx, i0 - 1, j0 - 1, i0 + HD_CHUNK, j0 + HD_CHUNK);
  drawPlants(ctx, i0 - 1, j0 - 1, i0 + HD_CHUNK, j0 + HD_CHUNK);
  return { c, ctx, level, i0, j0, used: 0 };
}

/** Draw the baked ground: the whole-map bake, with sharp chunks over it when zoomed in. */
/**
 * Beyond the map's edges: the planet's ground carries on, darkened, so a screen wider (or taller) than
 * the map is filled to its edges, an ultrawide monitor included. Nothing out there can be reached.
 */
function drawOffMap(ctx, ox, oy, z) {
  const mw = S.W * z, mh = S.H * z;
  if (ox <= 0 && oy <= 0 && ox + mw >= R.w && oy + mh >= R.h) return; // the map covers the screen
  if (typeof natureOffMap === 'function' && natureOffMap(ctx, ox, oy, z)) return; // (the land carrying on, faded into haze: js/nature.js)
  const tex = R.tex && R.tex.ground;
  if (tex && tex.img && tex.img.width) {
    if (!R.offPat || R.offPat.img !== tex.img) R.offPat = { img: tex.img, pat: ctx.createPattern(tex.img, 'repeat') };
    const pat = R.offPat.pat, s = (4 * z) / tex.img.width; // one texture covers 4×4 tiles, as on the map
    if (pat && pat.setTransform) pat.setTransform(new DOMMatrix([s, 0, 0, s, ox, oy]));
    ctx.fillStyle = pat || '#3a2a20';
  } else ctx.fillStyle = (R.look && R.look.ground) || '#5a3b28';
  const L = Math.max(0, ox), T = Math.max(0, oy), Rr = Math.min(R.w, ox + mw), B = Math.min(R.h, oy + mh);
  const outside = new Path2D();
  outside.rect(0, 0, R.w, R.h);
  outside.rect(L, B, Rr - L, T - B); // the map's own rectangle, wound the other way: left as a hole
  ctx.fill(outside, 'nonzero');
  ctx.fillStyle = 'rgba(14,10,14,0.62)';
  ctx.fill(outside, 'nonzero');
  // A soft shadow along the map's edge marks where the planet you can use ends.
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = Math.max(2, z * 0.12);
  ctx.strokeRect(ox - ctx.lineWidth / 2, oy - ctx.lineWidth / 2, mw + ctx.lineWidth, mh + ctx.lineWidth);
  ctx.restore();
}

function drawMapLayer(ctx, ox, oy, z) {
  ctx.imageSmoothingEnabled = true;
  const level = hdLevel(z);
  if (!level) { ctx.drawImage(R.map, ox, oy, S.W * z, S.H * z); return; }
  if (!R.hd) hdReset();
  const hd = R.hd, C = HD_CHUNK, d = R.dpr;
  hd.frame++;
  const v0 = viewToWorld(0, 0), v1 = viewToWorld(R.w, R.h);
  const nx = Math.ceil(S.W / C), ny = Math.ceil(S.H / C);
  const cx0 = Math.floor(v0.x / C), cx1 = Math.floor(v1.x / C), cy0 = Math.floor(v0.y / C), cy1 = Math.floor(v1.y / C);
  const key = (lv, cx, cy) => (lv * 4096 + cy) * 4096 + cx;
  // Snap to whole device pixels so neighbouring chunks meet without a seam.
  const edge = (v) => Math.round(v * d) / d;
  const draw = (ch) => {
    const x0 = edge(ox + ch.i0 * z), y0 = edge(oy + ch.j0 * z), x1 = edge(ox + (ch.i0 + C) * z), y1 = edge(oy + (ch.j0 + C) * z);
    ctx.drawImage(ch.c, x0, y0, x1 - x0, y1 - y0);
  };
  const todo = [], ring = [];
  for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
    if (cx < 0 || cy < 0 || cx >= nx || cy >= ny) continue;
    const onScreen = cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1;
    const ch = hd.chunks.get(key(level, cx, cy));
    if (ch) { if (onScreen) { ch.used = hd.frame; draw(ch); } else ch.used = hd.frame - 1; continue; }
    if (!onScreen) { ring.push([cx, cy]); continue; }
    // Not made yet: show the other sharpness level meanwhile, if there is one, or else that part of the
    // whole-map bake. (The whole-map bake isn't drawn under chunks: they cover it.)
    const alt = hd.chunks.get(key(level === 64 ? 128 : 64, cx, cy));
    if (alt) { alt.used = hd.frame; draw(alt); }
    todo.push([cx, cy, !alt]);
  }
  const mx = R.cam.x / C - 0.5, my = R.cam.y / C - 0.5;
  const near = (a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my);
  todo.sort(near); ring.sort(near);
  const t0 = performance.now(), size = (C * level) ** 2;
  for (const [cx, cy, bare] of todo) {
    if (performance.now() - t0 > HD_BAKE_MS) {
      if (!bare) continue;
      const i0 = cx * C, j0 = cy * C, w = Math.min(C, S.W - i0), h = Math.min(C, S.H - j0);
      const x0 = edge(ox + i0 * z), y0 = edge(oy + j0 * z);
      const px = R.mapPx;
      ctx.drawImage(R.map, i0 * px, j0 * px, w * px, h * px, x0, y0, edge(ox + (i0 + w) * z) - x0, edge(oy + (j0 + h) * z) - y0);
      continue;
    }
    const ch = hdBake(level, cx, cy);
    ch.used = hd.frame;
    hd.chunks.set(key(level, cx, cy), ch);
    hd.px += size;
    draw(ch);
  }
  // How much may be kept off screen: HD_SPARE, four screens' worth, or what's left under HD_TOTAL, whichever is least (each times the
  // Graphics step's hdMem).
  let on = 0, spare = 0;
  for (const ch of hd.chunks.values()) { if (ch.used === hd.frame) on += ch.c.width * ch.c.height; else spare += ch.c.width * ch.c.height; }
  const mem = gfx().hdMem, allow = Math.max(0, Math.min(HD_SPARE * mem, 4 * R.canvas.width * R.canvas.height, HD_TOTAL * mem - on));
  // Spare time: get the chunks just off screen ready for panning.
  for (const [cx, cy] of ring) {
    if (performance.now() - t0 > HD_BAKE_MS || spare + size > allow) break;
    const ch = hdBake(level, cx, cy);
    ch.used = hd.frame - 1;
    hd.chunks.set(key(level, cx, cy), ch);
    hd.px += size; spare += size;
  }
  // Drop the least recently seen off-screen chunks beyond the allowance (those just off screen go last).
  if (spare > allow) {
    const old = [...hd.chunks.entries()].filter(([, ch]) => ch.used !== hd.frame).sort((a, b) => a[1].used - b[1].used);
    for (const [k, ch] of old) {
      if (spare <= allow) break;
      const px = ch.c.width * ch.c.height;
      spare -= px; hd.px -= px;
      ch.c.width = 0;
      hd.chunks.delete(k);
    }
  }
}

function terrAt(i, j) { return inMap(i, j) ? S.terrain[tIdx(i, j)] : T_ROCK; }

function levelColor(e, n) {
  const lv = (R.look && R.look.level) || LEVEL_GROUND;
  const pal = lv[clamp(e + (R.levelOffset || 0), 0, lv.length - 1)];
  return mixColor(pal[0], pal[1], clamp(n * 1.4 - 0.2, 0, 1));
}

/** Draw tile (i, j) of the baked map into ctx (the whole-map canvas, or a sharp chunk). */
function drawTile(i, j, ctx = R.mapCtx) {
  if (ctx === R.mapCtx && typeof natOffTouch === 'function') natOffTouch(i, j); // (the land beyond the map mirrors it: js/nature.js)
  const prev = R.drawScale;
  R.drawScale = ctx.hdScale || 1;
  R.inMap = true; // the baked map is day art: it's graded as a whole when drawn (see todGradeGround)
  const primary = R.primaryRegion, second = R.secondRegion;
  const mix = R.biomeMix?.[tIdx(i, j)] || 0;
  const local = mix >= 0.5 ? second : primary, other = mix >= 0.5 ? primary : second;
  if (local !== primary) {
    R.biome = local.biome; R.look = local.look; R.tex = local.tex; THEME = local.theme;
  }
  try {
    paintTile(ctx, i, j, other, Math.min(mix, 1 - mix));
    if (S.scrap) paintScrapTile(ctx, i, j);
  } finally {
    if (local !== primary) {
      R.biome = primary.biome; R.look = primary.look; R.tex = primary.tex; THEME = primary.theme;
    }
    R.inMap = false; R.drawScale = prev;
  }
}

function blendTexture(ctx, art, weight, i, j, x, y) {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * weight;
  drawTexture(ctx, art, i, j, x, y);
  ctx.globalAlpha = alpha;
}

function paintTile(ctx, i, j, other, blend) {
  const x = i * TP, y = j * TP, t = tIdx(i, j);
  const terr = pillarAt(t) ? T_GROUND : S.terrain[t]; // (a pillar of the Hollow stands on the cavern floor: see drawPillar)
  if (terr === T_CHASM && R.void) { drawVoidTile(ctx, i, j, x, y); return; }
  const n = fbm(i / 6, j / 6, 991, 3);
  ctx.fillStyle = levelColor(S.elev[t], n);
  ctx.fillRect(x, y, TP, TP);
  const tex = R.tex || {}, look = R.look || BIOME_LOOK.desert;
  if (R.grave && (terr === T_GROUND || terr === T_ROCK)) { graveDeckPaint(ctx, i, j, x, y, t); } // (The Graveyard: a hulk's plating, its torn edges and wreckage: js/grave.js)
  else if ((R.orbital || (R.vf && vfStationAt(i, j))) && (terr === T_GROUND || terr === T_ROCK)) { orbDeckPaint(ctx, i, j, x, y, t); } // (Orbital platforms, and The Void Fleet's home stations: a deck's plating and railing over the ground)
  else if (tex.ground) {
    drawTexture(ctx, tex.ground, i, j, x, y);
    if (blend && terr === T_GROUND && other.tex.ground) blendTexture(ctx, other.tex.ground, blend, i, j, x, y);
    // Keep elevation readable on top of the texture: higher ground is lighter, canyons darker.
    const d = S.elev[t] + (R.levelOffset || 0) - 1;
    if (d > 0) { ctx.fillStyle = `rgba(${look.hi},${Math.min(0.34, 0.1 * d)})`; ctx.fillRect(x, y, TP, TP); }
    else if (d < 0) { ctx.fillStyle = look.lo; ctx.fillRect(x, y, TP, TP); }
  } else {
    for (let k = 0; k < 5; k++) {
      const h = hash2(i * 7 + k, j * 3 - k, 41);
      const px = x + hash2(i, j * 5 + k, 11) * (TP - 3), py = y + hash2(i * 3 + k, j, 13) * (TP - 3);
      ctx.fillStyle = h < 0.5 ? 'rgba(70,35,15,0.16)' : 'rgba(255,235,200,0.13)';
      ctx.fillRect(px, py, h < 0.25 ? 3 : 2, 2);
    }
  }

  if (terr === T_WATER && ((S.lava && S.lava[t]) || R.biome === 'volcanic')) {
    drawLava(ctx, i, j, x, y);
  } else if (terr === T_WATER) {
    if (tex.water) {
      drawTexture(ctx, tex.water, i, j, x, y);
      if (blend && other.biome !== 'volcanic' && other.tex.water) blendTexture(ctx, other.tex.water, blend, i, j, x, y);
      if (plainShore(t)) {
        if (R.biome === 'springs') drawMineralBanks(ctx, i, j, x, y);
        if (R.biome === 'tropical') drawReefShallows(ctx, i, j, x, y);
      }
      ctx.fillStyle = 'rgba(159,217,208,0.5)';
      if (terrAt(i, j - 1) !== T_WATER) ctx.fillRect(x, y, TP, 2);
      if (terrAt(i - 1, j) !== T_WATER) ctx.fillRect(x, y, 2, TP);
      ctx.fillStyle = 'rgba(10,30,40,0.35)';
      if (terrAt(i, j + 1) !== T_WATER) ctx.fillRect(x, y + TP - 2, TP, 2);
      if (terrAt(i + 1, j) !== T_WATER) ctx.fillRect(x + TP - 2, y, 2, TP);
    } else {
      ctx.fillStyle = THEME.water;
      ctx.fillRect(x, y, TP, TP);
      ctx.fillStyle = THEME.waterEdge;
      const e = 6;
      if (terrAt(i, j - 1) !== T_WATER) ctx.fillRect(x, y, TP, e);
      if (terrAt(i, j + 1) !== T_WATER) ctx.fillRect(x, y + TP - e, TP, e);
      if (terrAt(i - 1, j) !== T_WATER) ctx.fillRect(x, y, e, TP);
      if (terrAt(i + 1, j) !== T_WATER) ctx.fillRect(x + TP - e, y, e, TP);
      ctx.fillStyle = 'rgba(159,217,208,0.55)';
      if (terrAt(i, j - 1) !== T_WATER) ctx.fillRect(x, y, TP, 2);
      if (terrAt(i - 1, j) !== T_WATER) ctx.fillRect(x, y, 2, TP);
      ctx.strokeStyle = 'rgba(159,217,208,0.25)';
      ctx.lineWidth = 1.5;
      const rx = x + 8 + hash2(i, j, 3) * 12, ry = y + 10 + hash2(i, j, 4) * 12;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.quadraticCurveTo(rx + 4, ry - 3, rx + 8, ry); ctx.stroke();
    }
  } else if (terr === T_CHASM) {
    drawChasm(ctx, i, j, x, y);
  } else if (terr === T_ROCK && !R.grave) { // (The Graveyard's crags are piles of wreckage: graveDeckPaint)
    if (tex.rock) {
      drawTexture(ctx, tex.rock, i, j, x, y);
      if (blend && other.tex.rock) blendTexture(ctx, other.tex.rock, blend, i, j, x, y);
      ctx.fillStyle = 'rgba(255,225,190,0.22)';
      if (terrAt(i, j - 1) !== T_ROCK) ctx.fillRect(x, y, TP, 2);
      if (terrAt(i - 1, j) !== T_ROCK) ctx.fillRect(x, y, 2, TP);
      ctx.fillStyle = 'rgba(15,8,4,0.45)';
      if (terrAt(i, j + 1) !== T_ROCK) ctx.fillRect(x, y + TP - 4, TP, 4);
      if (terrAt(i + 1, j) !== T_ROCK) ctx.fillRect(x + TP - 3, y, 3, TP);
    } else {
      const up = terrAt(i, j - 1) === T_ROCK, dn = terrAt(i, j + 1) === T_ROCK;
      const lf = terrAt(i - 1, j) === T_ROCK, rt = terrAt(i + 1, j) === T_ROCK;
      const l = lf ? 0 : 3, r = rt ? 0 : 3, tp = up ? 0 : 3, b = dn ? 0 : 7;
      ctx.fillStyle = THEME.rockShadow;
      ctx.fillRect(x + l, y + tp + 3, TP - l - r, TP - tp - (dn ? 0 : 2) - 3);
      ctx.fillStyle = THEME.rock;
      ctx.fillRect(x + l, y + tp, TP - l - r, TP - tp - b);
      ctx.fillStyle = THEME.rockTop;
      ctx.fillRect(x + l + (lf ? 0 : 2), y + tp + (up ? 0 : 2), TP - l - r - (lf ? 0 : 2) - (rt ? 0 : 2), TP - tp - b - (up ? 0 : 2) - (dn ? 0 : 3));
      ctx.fillStyle = THEME.rockHi;
      if (!up) ctx.fillRect(x + l + 2, y + tp, TP - l - r - 4, 2);
      if (!lf) ctx.fillRect(x + l, y + tp + 2, 2, TP - tp - b - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      const cx = x + 6 + hash2(i, j, 21) * 18, cy = y + 6 + hash2(i, j, 22) * 14;
      ctx.fillRect(cx, cy, 6, 2);
    }
    if (S.hollow || R.biome === 'hollow') hollowRockDark(ctx, i, j, x, y); // (R.biome is the tile's own look: the caves of Hollowgate too)
  }

  // Fine grain stands in for detail the ground texture lacks (none needed with 512 px art).
  if (terr === T_GROUND && !S.road[t] && !R.orbital && !(tex.ground && tex.ground.img.width >= 256)) drawGrain(ctx, i, j, x, y);
  // Sky islands: the canyon floor lies far below the mesas, in their shade.
  if (terr !== T_WATER && S.elev[t] <= 1 && R.skyFloor) { ctx.fillStyle = S.elev[t] ? 'rgba(20,10,6,0.2)' : 'rgba(20,10,6,0.32)'; ctx.fillRect(x, y, TP, TP); }
  if (terr === T_GROUND) drawElevation(ctx, i, j, x, y, t, n);
  else if (terr === T_WATER) drawCliffFace(ctx, i, j, x, y, t, true);
  if (S.hollow || R.biome === 'hollow') { if (terr === T_GROUND) hollowWall(ctx, i, j, x, y); if (S.hollow) hollowDecorTile(ctx, i, j, x, y, t, false); }
  shoreCorners(ctx, i, j, x, y);
  if (lavaAnywhere()) lavaCorners(ctx, i, j, x, y);
  if (S.ford && S.ford[t] && terr === T_WATER) drawFord(ctx, i, j, x, y);
  if (S.tidal && S.tidal[t]) drawFlat(ctx, i, j, x, y, terr === T_WATER);
  if (S.fault && S.fault[t] && terr !== T_CHASM) drawFaultScar(ctx, i, j, x, y);
  const aeG = terr === T_GROUND && S.green ? S.green[t] || 0 : 0; // (an Atmosphere Engine's land: drawGreen)
  if (terr === T_GROUND && S.fert && S.fert[t] && !S.ramp[t] && aeG < 2) drawFertile(ctx, i, j, x, y);
  else if (terr === T_GROUND && S.burnt && S.burnt[t] && !S.ramp[t]) drawBurnt(ctx, i, j, x, y);
  if (aeG && !S.ramp[t]) drawGreen(ctx, i, j, x, y, t, aeG);
  if (terr === T_GROUND && !S.burnt?.[t] && SHAPE_PRESETS[S.settings?.shape || 0].grandCanyon && canyonMeadow(t)) {
    const green = (S.fert[t] ? 0.46 : 0.24) * (0.75 + fbm(i / 3, j / 3, S.seed % 100000, 2) * 0.5);
    ctx.fillStyle = `rgba(101,153,57,${green})`;
    ctx.fillRect(x, y, TP, TP);
  }
  if (terr === T_GROUND && (S.soil || S.wet || S.tform || S.shift || S.rsvBank) && !S.ramp[t] && typeof t2PaintTile === 'function') t2PaintTile(ctx, i, j, x, y, t); // (soil, water, the biome shift: js/terraform2.js)
  if ((S.seams || S.sbed) && typeof t3PaintTile === 'function' && t3PaintTile(ctx, i, j, x, y, t)) return; // (a found seam's cracks, a Crystal Seedbed and its grown Crystal: js/terraform3.js)
  if (terr === T_GROUND && S.crater && (S.ash[t] || S.crater[t] || scarSpill(i, j) || scarBlight(i, j) >= 2) && !S.ramp[t] && !pillarAt(t)) paintScars(ctx, i, j, x, y, t); // (War scars: craters, scorch and ash)
  if ((S.ewK || S.caveIn) && typeof t4PaintTile === 'function') t4PaintTile(ctx, i, j, x, y, t); // (an earthwork, a caved-in tunnel's groove: js/terraform4.js)
  if (S.road[t] && !(R.orbital && orbTile(t))) { if (terr === T_GROUND) drawRoad(ctx, i, j, x, y); else drawCrossing(ctx, i, j, x, y, t); } // (a bridge's own plating is its road)
  if (S.rail && S.rail[t]) {
    if (!S.road[t] && bridgeable(t)) drawBridge(ctx, i, j, x, y, t, true);
    else if (!S.road[t] && terr === T_ROCK) drawRailTunnel(ctx, i, j, x, y, t);
    drawRail(ctx, i, j, x, y, t);
    if (!S.road[t] && terr === T_ROCK) drawRailTunnel(ctx, i, j, x, y, t, true);
  } else if (S.bAt[t] && typeof railThru === 'function' && railThru(t)) drawRail(ctx, i, j, x, y, t); // (the track through a Rail Station, under it: stationThru draws where it goes in)
  // The oil seeps' puddles (js/seep.js): a seep is one puddle of crude across its tiles, reaching a little onto the open
  // ground beside them; the puddle is the whole of an oil tile's look (no resource art on it).
  drawSeepTile(ctx, i, j, x, y, t, false);
  if (S.res[t]) {
    // An oil seep under a road or track stays underground: it shows through faintly, a stain on the surface.
    const under = S.road[t] || (S.rail && S.rail[t]);
    if (S.res[t] === R_OIL) {
      if (under) {
        ctx.fillStyle = 'rgba(20,14,10,0.3)';
        ctx.beginPath(); ctx.ellipse(x + TP / 2, y + TP / 2, TP * 0.38, TP * 0.3, 0.3, 0, Math.PI * 2); ctx.fill();
      }
      return; // (no glint on a rich seep: the puddle's sheen is its shine)
    }
    if (S.res[t] === R_STALK) return; // (a clump of cane stands up over the tiles round it: drawn after their ground, drawStalks)
    if (under) { ctx.save(); ctx.globalAlpha = 0.4; }
    drawResource(ctx, S.res[t], S.amt[t], S.grow[t], x + TP / 2, y + TP / 2, TP, i, j);
    if (under) ctx.restore();
    else if (richRes(t)) drawGlint(ctx, x, y, i, j);
  }
}

/**
 * A decorative plant on open ground: the biome's art (plant-<biome>-1 …) if there is any, otherwise
 * a simple drawn stand-in. Each tile's plant sits a little off-centre at its own size. The biome's
 * `plantScale` (one per variety) lets big plants, the Forest's trees, spread a little past their tile.
 */
function drawPlant(ctx, v, i, j, x, y, glow) {
  const mix = R.biomeMix?.[tIdx(i, j)] || 0;
  const local0 = secondBiomePlant(i, j, S.seed, mix) ? R.secondRegion : R.primaryRegion;
  // (Ground the biome shift moved on grows its new biome's scenery: js/terraform2.js)
  const sb = S.shift && S.shift[tIdx(i, j)] && typeof t2ArtBiome === 'function' ? t2ArtBiome(tIdx(i, j)) : null;
  const local = sb ? { biome: sb, look: BIOME_LOOK[sb] || BIOME_LOOK.desert } : local0;
  const b = local?.biome || R.biome || 'desert', sd = 911;
  let n = 0;
  while (ART[`plant-${b}-${n + 1}`]) n++;
  if (glow && !n) return;
  if (n) {
    // The art is centred with its shadow baked in: a small nudge and size change per tile (plants
    // are drawn after all the ground, so one that leans over a neighbour isn't cut off).
    const k = ((v - 1) % n) + 1, ps = local?.look.plantScale?.[k - 1] || 1;
    const ax = x + TP / 2 + (hash2(i, j, sd) - 0.5) * TP * 0.1, ay = y + TP / 2 + (hash2(j, i, sd + 1) - 0.5) * TP * 0.1;
    const art = ART[`plant-${b}-${k}${glow ? '-glow' : ''}`]; // (glow: just the parts of it that glow at night, if any)
    if (art) drawArt(ctx, art, ax, ay, TP * ps * (0.84 + hash2(i, j, sd + 2) * 0.14));
    return;
  }
  const cx = x + TP / 2 + (hash2(i, j, sd) - 0.5) * TP * 0.22, cy = y + TP / 2 + (hash2(j, i, sd + 1) - 0.5) * TP * 0.22;
  const sc = 0.78 + hash2(i, j, sd + 2) * 0.3;
  const u = (TP / 32) * sc, h = (k) => hash2(i * 7 + k, j * 11 - k, sd + 3);
  const P = (fill, f) => { ctx.fillStyle = fill; ctx.beginPath(); f(); ctx.fill(); };
  const E = (ex, ey, rx, ry, rot) => ctx.ellipse(ex, ey, rx, ry, rot || 0, 0, Math.PI * 2);
  const shadow = (r, a) => P(`rgba(0,0,0,${a || 0.2})`, () => E(cx + 1.8 * u, cy + 2 * u, r * u, r * 0.6 * u));
  const leaf = (ang, len, wid, fill) => P(fill, () => E(cx + Math.cos(ang) * len * 0.5 * u, cy + Math.sin(ang) * len * 0.5 * u, len * 0.5 * u, wid * u, ang));
  const line = (col, w, pts) => { ctx.strokeStyle = col; ctx.lineWidth = w * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx + pts[0] * u, cy + pts[1] * u); for (let k = 2; k < pts.length; k += 2) ctx.lineTo(cx + pts[k] * u, cy + pts[k + 1] * u); ctx.stroke(); };
  const rot = h(0) * Math.PI * 2;
  if (b === 'jungle') {
    if (v === 1) { // fern
      shadow(9);
      for (let k = 0; k < 7; k++) { const a = rot + k * 0.9; leaf(a, 11, 2.2, '#2c5426'); line('rgba(150,190,110,0.5)', 0.5, [0, 0, Math.cos(a) * 10, Math.sin(a) * 10]); }
    } else if (v === 2) { // giant leaves
      shadow(9);
      for (let k = 0; k < 5; k++) { const a = rot + k * 1.25; leaf(a, 12, 4, k % 2 ? '#56692e' : '#4b5f28'); line('rgba(120,30,40,0.55)', 0.6, [0, 0, Math.cos(a) * 11, Math.sin(a) * 11]); }
    } else if (v === 3) { // flowering shrub
      shadow(8);
      for (let k = 0; k < 6; k++) P(k % 2 ? '#2f5a2b' : '#3c6b33', () => E(cx + (h(k) - 0.5) * 9 * u, cy + (h(k + 6) - 0.5) * 8 * u, 4.4 * u, 3.8 * u));
      for (let k = 0; k < 5; k++) P(k % 2 ? '#e0559a' : '#f29a3a', () => E(cx + (h(k + 20) - 0.5) * 10 * u, cy + (h(k + 30) - 0.5) * 8 * u, 1.3 * u, 1.3 * u));
    } else if (v === 4) { // small tree canopy
      shadow(11, 0.28);
      P('#244a24', () => E(cx, cy, 10 * u, 9 * u));
      for (let k = 0; k < 5; k++) P('#356b32', () => E(cx + (h(k) - 0.6) * 8 * u, cy + (h(k + 5) - 0.6) * 7 * u, 4.5 * u, 4 * u));
      P('rgba(150,200,110,0.35)', () => E(cx - 3 * u, cy - 3 * u, 3.5 * u, 2.6 * u));
    } else if (v === 5) { // moss mat with spore heads
      P('rgba(0,0,0,0.12)', () => E(cx + 1 * u, cy + 1.2 * u, 9 * u, 6 * u));
      for (let k = 0; k < 4; k++) P('#45622a', () => E(cx + (h(k) - 0.5) * 8 * u, cy + (h(k + 4) - 0.5) * 5 * u, 5 * u, 3.4 * u));
      for (let k = 0; k < 7; k++) P('#b5c94a', () => E(cx + (h(k + 10) - 0.5) * 12 * u, cy + (h(k + 17) - 0.5) * 7 * u, 0.8 * u, 0.8 * u));
    } else { // vines with pitcher pods
      shadow(8);
      line('#3c5a26', 1.3, [-9, 3, -4, -2, 1, 2, 6, -3, 9, 1]);
      line('#34502a', 1.1, [-7, -5, -2, 0, 4, 5]);
      for (let k = 0; k < 2; k++) { const px = (k ? 5 : -3) * u, py = (k ? -1 : 3) * u; P('#8a6b3a', () => E(cx + px, cy + py, 2.4 * u, 3.2 * u)); P('#2a1c10', () => E(cx + px, cy + py - 1.6 * u, 1.5 * u, 0.9 * u)); }
    }
  } else if (b === 'polar') {
    if (v === 1) { // frost-rimed shrub
      shadow(7);
      for (let k = 0; k < 7; k++) { const a = rot + k * 0.9, l = 6 + h(k) * 4; line('#5f7184', 1.1, [0, 0, Math.cos(a) * l, Math.sin(a) * l]); P('#eef6ff', () => E(cx + Math.cos(a) * l * u, cy + Math.sin(a) * l * u, 1.1 * u, 1.1 * u)); }
    } else if (v === 2) { // snow drift with grass
      P('rgba(60,85,120,0.25)', () => E(cx + 1.5 * u, cy + 2 * u, 8 * u, 4.5 * u));
      P('#f6f9fc', () => E(cx, cy, 8 * u, 4.5 * u));
      for (let k = 0; k < 5; k++) line('#a08a5e', 0.7, [(h(k) - 0.5) * 9, 1, (h(k) - 0.5) * 9 + (h(k + 5) - 0.5) * 3, -5 - h(k + 9) * 3]);
    } else if (v === 3) { // conifer seen from above
      shadow(9, 0.26);
      for (let k = 0; k < 8; k++) { const a = rot + k * Math.PI / 4; P('#1f3b2b', () => { ctx.moveTo(cx + Math.cos(a - 0.35) * 3 * u, cy + Math.sin(a - 0.35) * 3 * u); ctx.lineTo(cx + Math.cos(a) * 9 * u, cy + Math.sin(a) * 9 * u); ctx.lineTo(cx + Math.cos(a + 0.35) * 3 * u, cy + Math.sin(a + 0.35) * 3 * u); }); }
      P('#2c5039', () => E(cx, cy, 3.5 * u, 3.5 * u));
      for (let k = 0; k < 6; k++) P('rgba(245,250,255,0.85)', () => E(cx + (h(k) - 0.5) * 12 * u, cy + (h(k + 6) - 0.5) * 12 * u, 1.2 * u, 0.9 * u));
    } else if (v === 4) { // lichen-covered stone
      shadow(7, 0.25);
      P('#868d96', () => E(cx, cy, 6.5 * u, 5 * u));
      P('#a4abb4', () => E(cx - 1.5 * u, cy - 1.5 * u, 4 * u, 2.8 * u));
      for (let k = 0; k < 4; k++) P(k % 2 ? '#b9a3c9' : '#c27a4a', () => E(cx + (h(k) - 0.5) * 8 * u, cy + (h(k + 4) - 0.5) * 6 * u, 1.4 * u, 1.1 * u));
      P('rgba(250,252,255,0.9)', () => E(cx - 1 * u, cy - 3.6 * u, 3.4 * u, 1.2 * u));
    } else if (v === 5) { // frozen reeds
      shadow(6, 0.16);
      for (let k = 0; k < 6; k++) { const bx = (h(k) - 0.5) * 8, l = 6 + h(k + 6) * 4; line('#8d9a82', 0.9, [bx, 3, bx + (h(k + 12) - 0.5) * 3, 3 - l]); line('rgba(240,248,255,0.9)', 0.6, [bx, 1, bx + (h(k + 12) - 0.5) * 2, 1 - l * 0.5]); }
    } else { // frost flower
      P('rgba(60,90,130,0.18)', () => E(cx + 1 * u, cy + 1.5 * u, 6 * u, 4 * u));
      for (let k = 0; k < 6; k++) leaf(rot + k * Math.PI / 3, 8, 2, '#cfe6f6');
      P('#ffffff', () => E(cx, cy, 2 * u, 2 * u));
    }
  } else {
    if (v === 1) { // lichen crust
      for (let k = 0; k < 5; k++) P(k % 2 ? 'rgba(150,62,38,0.6)' : 'rgba(190,110,58,0.5)', () => E(cx + (h(k) - 0.5) * 10 * u, cy + (h(k + 5) - 0.5) * 7 * u, (2.5 + h(k + 9) * 2.5) * u, (1.8 + h(k + 13) * 1.6) * u, h(k) * 3));
    } else if (v === 2) { // spiny succulent rosette
      shadow(7);
      for (let k = 0; k < 8; k++) { const a = rot + k * Math.PI / 4; P(k % 2 ? '#6b2f2a' : '#7a3a2c', () => { ctx.moveTo(cx + Math.cos(a - 0.5) * 1.5 * u, cy + Math.sin(a - 0.5) * 1.5 * u); ctx.lineTo(cx + Math.cos(a) * 7.5 * u, cy + Math.sin(a) * 7.5 * u); ctx.lineTo(cx + Math.cos(a + 0.5) * 1.5 * u, cy + Math.sin(a + 0.5) * 1.5 * u); }); }
      P('#7a7340', () => E(cx, cy, 2.4 * u, 2.4 * u));
    } else if (v === 3) { // dry scrub
      shadow(7, 0.16);
      for (let k = 0; k < 9; k++) { const a = rot + k * 0.7, l = 5 + h(k) * 4; line('#b9a383', 0.7, [0, 0, Math.cos(a) * l * 0.6 + (h(k + 9) - 0.5) * 2, Math.sin(a) * l * 0.6, Math.cos(a) * l, Math.sin(a) * l]); }
    } else if (v === 4) { // creeper with seed pods
      line('#6a4a30', 1, [-8, 2, -3, -1, 2, 2, 8, -2]);
      for (let k = 0; k < 3; k++) { const px = (-6 + k * 6) * u, py = (k % 2 ? 1.5 : -1) * u; P('rgba(0,0,0,0.2)', () => E(cx + px + 0.8 * u, cy + py + 1 * u, 2 * u, 1.3 * u)); P('#3b2a22', () => E(cx + px, cy + py, 2 * u, 1.4 * u)); }
    } else if (v === 5) { // dry coral fan
      shadow(7, 0.16);
      for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.38, l = 6 + h(k) * 3; line('#9a4a38', 1.2, [0, 4, Math.cos(a) * l * 0.5, 4 + Math.sin(a) * l * 0.5, Math.cos(a) * l, 4 + Math.sin(a) * l]); }
    } else { // grass tufts
      for (let g = 0; g < 2; g++) {
        const gx = (g ? 4 : -4) + (h(g) - 0.5) * 3, gy = (g ? -2 : 2);
        P('rgba(0,0,0,0.15)', () => E(cx + (gx + 1) * u, cy + (gy + 1) * u, 3.5 * u, 1.6 * u));
        for (let k = 0; k < 6; k++) line('#c9a86a', 0.6, [gx, gy, gx + (k - 2.5) * 1.1, gy - 4 - h(k + g * 6) * 3]);
      }
    }
  }
}

/* ------------------------------------------------------------------ special terrain (map types) */

/** Lava (Volcano maps, and every lake on the volcanic biome): the lava art, with a dark crust where it meets land. */
function drawLava(ctx, i, j, x, y) {
  const tex = R.tex && R.tex.lava;
  if (tex) drawTexture(ctx, tex, i, j, x, y);
  else {
    ctx.fillStyle = '#5a1606'; ctx.fillRect(x, y, TP, TP);
    for (let k = 0; k < 4; k++) {
      const cx = x + hash2(i * 5 + k, j, 61) * TP, cy = y + hash2(i, j * 5 + k, 62) * TP, r = TP * (0.18 + hash2(i + k, j - k, 63) * 0.22);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,214,90,0.95)'); g.addColorStop(0.5, 'rgba(255,110,24,0.7)'); g.addColorStop(1, 'rgba(255,60,10,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, TP, TP);
    }
  }
  // the dark crust at its banks, rounded with its corners (lavaRounds; the corners themselves: lavaCorners)
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
  ctx.beginPath(); lavaRimShape(ctx, i, j, x, y, TP, LAVA_RIM_PX, lavaRounds(i, j), 0, true);
  ctx.fillStyle = LAVA_RIM; ctx.fill();
  ctx.restore();
}

/** A ford: shallow water over a gravel bar, with stepping stones (bots wade it; trucks need a bridge). */
function drawFord(ctx, i, j, x, y) {
  ctx.fillStyle = 'rgba(196,186,150,0.42)';
  ctx.fillRect(x, y, TP, TP);
  for (let k = 0; k < 5; k++) {
    const px = x + (0.15 + hash2(i * 3 + k, j, 71) * 0.7) * TP, py = y + (0.15 + hash2(i, j * 3 + k, 72) * 0.7) * TP, r = TP * (0.05 + hash2(i + k, j, 73) * 0.05);
    ctx.fillStyle = 'rgba(40,36,30,0.35)';
    ctx.beginPath(); ctx.ellipse(px + 1, py + 1.5, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(176,170,152,0.95)';
    ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(235,245,240,0.35)';
  ctx.lineWidth = 1.2;
  for (let k = 0; k < 2; k++) {
    const ry = y + (0.3 + k * 0.4) * TP, rx = x + hash2(i, j + k, 74) * TP * 0.4;
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.quadraticCurveTo(rx + TP * 0.15, ry - 3, rx + TP * 0.3, ry); ctx.stroke();
  }
}

/** A tidal flat: wet, rippled sand at low tide; pale shallows at high tide. */
function drawFlat(ctx, i, j, x, y, flooded) {
  if (flooded) { ctx.fillStyle = 'rgba(190,232,222,0.2)'; ctx.fillRect(x, y, TP, TP); return; }
  ctx.fillStyle = 'rgba(170,150,108,0.82)';
  ctx.fillRect(x, y, TP, TP);
  ctx.strokeStyle = 'rgba(110,92,62,0.45)';
  ctx.lineWidth = 1.3;
  for (let k = 0; k < 4; k++) {
    const ry = y + (k + 0.5 + (hash2(i, j + k, 81) - 0.5) * 0.4) * (TP / 4);
    ctx.beginPath(); ctx.moveTo(x, ry);
    for (let s = 1; s <= 4; s++) ctx.quadraticCurveTo(x + (s - 0.5) * TP / 4, ry + (s % 2 ? -2 : 2), x + s * TP / 4, ry);
    ctx.stroke();
  }
  if (hash2(i, j, 82) < 0.35) {
    ctx.fillStyle = 'rgba(150,200,205,0.45)';
    ctx.beginPath(); ctx.ellipse(x + TP * (0.3 + hash2(i, j, 83) * 0.4), y + TP * (0.3 + hash2(j, i, 84) * 0.4), TP * 0.16, TP * 0.09, 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

/** The fault before it opens: a faint, jagged scar of hairline cracks. */
function drawFaultScar(ctx, i, j, x, y) {
  ctx.fillStyle = 'rgba(30,20,14,0.14)';
  ctx.fillRect(x, y, TP, TP);
  ctx.strokeStyle = 'rgba(22,14,10,0.6)';
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 2; k++) {
    let px = x, py = y + (0.25 + hash2(i, j * 2 + k, 91) * 0.5) * TP;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let s = 1; s <= 4; s++) { px = x + s * TP / 4; py = clamp(py + (hash2(i * 4 + s, j + k, 92) - 0.5) * TP * 0.4, y + 2, y + TP - 2); ctx.lineTo(px, py); }
    ctx.stroke();
  }
}

/** Fine grain on open ground (tiny grit and pebbles), crisp on the sharp map when zoomed in. */
function drawGrain(ctx, i, j, x, y) {
  const gr = (R.look || BIOME_LOOK.desert).grain;
  for (let k = 0; k < 10; k++) {
    const h = hash2(i * 11 + k, j * 17 - k, 57);
    const px = x + 1 + hash2(i * 5 + k, j * 3, 61) * (TP - 2), py = y + 1 + hash2(i * 3, j * 5 + k, 67) * (TP - 2);
    const r = 0.3 + h * 0.55;
    if (h > 0.9) { // a pebble, lit from the top-left
      ctx.fillStyle = gr[3];
      ctx.beginPath(); ctx.arc(px + 0.35, py + 0.35, r + 0.25, 0, 6.283); ctx.fill();
      ctx.fillStyle = gr[2];
    } else ctx.fillStyle = h < 0.5 ? gr[0] : gr[1];
    ctx.beginPath(); ctx.arc(px, py, r, 0, 6.283); ctx.fill();
  }
}

/** A rich deposit sparkles: two little four-pointed stars. */
function drawGlint(ctx, x, y, i, j) {
  ctx.fillStyle = 'rgba(255,250,215,0.95)';
  for (let k = 0; k < 2; k++) {
    const cx = x + 6 + hash2(i, j, 70 + k) * (TP - 12), cy = y + 5 + hash2(j, i, 80 + k) * (TP - 14), r = k ? 2.5 : 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.3, cy - r * 0.3); ctx.lineTo(cx + r, cy); ctx.lineTo(cx + r * 0.3, cy + r * 0.3);
    ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.3, cy + r * 0.3); ctx.lineTo(cx - r, cy); ctx.lineTo(cx - r * 0.3, cy - r * 0.3);
    ctx.closePath(); ctx.fill();
  }
}

/** Level of a neighbouring ground tile, or null for off-map / water / rock. */
function groundElev(i, j) {
  if (!inMap(i, j)) return null;
  const u = tIdx(i, j);
  return S.terrain[u] === T_GROUND ? S.elev[u] : null;
}

/** The rock face of a higher tile to the north, seen in front of this tile. */
/**
 * Rounded shores: ponds and lakes would otherwise be squares of water. A corner of a water tile with land
 * on both sides (and beyond) is filled with that ground in a quarter circle; a corner of plain ground with
 * water on both sides (and beyond) with water; a lit rim follows the curve. (Not fords or tidal flats; lava has its own: lavaRounds.)
 */
const SHORE_R = 0.42;
/** The rounded corners of tile (i, j) (see shoreCorners): [{ fill: 'land' | 'water', dx, dy }]. */
function shoreRounds(i, j) {
  const t = tIdx(i, j), terr = S.terrain[t], out = [];
  if ((terr !== T_WATER && terr !== T_GROUND) || !(R.tex && R.tex.water) || R.biome === 'volcanic') return out;
  const plainWater = (a, b) => terrAt(a, b) === T_WATER && !lavaSurface(tIdx(a, b)) && !(S.ford && S.ford[tIdx(a, b)]) && !(S.tidal && S.tidal[tIdx(a, b)]) && !S.road[tIdx(a, b)];
  if (terr === T_WATER && !plainWater(i, j)) return out;
  if (terr === T_GROUND && (S.road[t] || S.bAt[t] || S.res[t] || S.ramp[t] || (S.rail && S.rail[t]) || (S.fert && S.fert[t]) || (S.burnt && S.burnt[t]) || (S.tidal && S.tidal[t]))) return out;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (terr === T_WATER && terrAt(i + dx, j) === T_GROUND && terrAt(i, j + dy) === T_GROUND && terrAt(i + dx, j + dy) === T_GROUND) out.push({ fill: 'land', dx, dy });
    else if (terr === T_GROUND && plainWater(i + dx, j) && plainWater(i, j + dy) && plainWater(i + dx, j + dy)) out.push({ fill: 'water', dx, dy });
  }
  return out;
}
/** The path of a rounded corner of the tile at (x, y) (its corner square outside the quarter circle), and the arc's centre and angles. */
function shoreCornerPath(ctx, x, y, dx, dy) {
  const rr = TP * SHORE_R, px = x + (dx < 0 ? 0 : TP), py = y + (dy < 0 ? 0 : TP), cx = x + (dx < 0 ? rr : TP - rr), cy = y + (dy < 0 ? rr : TP - rr);
  const a1 = dy < 0 ? -Math.PI / 2 : Math.PI / 2, a2 = dx < 0 ? Math.PI : 0, ccw = dx * dy > 0;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(cx, py); ctx.arc(cx, cy, rr, a1, a2, ccw); ctx.closePath();
  return { cx, cy, rr, a1, a2, ccw };
}
function shoreCorners(ctx, i, j, x, y) {
  const tex = R.tex || {};
  for (const { fill, dx, dy } of shoreRounds(i, j)) {
    ctx.save();
    const { cx, cy, rr, a1, a2, ccw } = shoreCornerPath(ctx, x, y, dx, dy);
    ctx.clip();
    if (fill === 'land') groundPatch(ctx, i, j, x, y, Math.max(S.elev[tIdx(i + dx, j)], S.elev[tIdx(i, j + dy)]));
    else {
      drawTexture(ctx, tex.water, i, j, x, y);
      if (R.biome === 'tropical') {
        const g = ctx.createRadialGradient(cx, cy, rr, cx, cy, rr * 1.62);
        g.addColorStop(0, 'rgba(215,220,169,0.72)');
        g.addColorStop(0.67, 'rgba(127,219,181,0.47)');
        g.addColorStop(1, 'rgba(65,199,181,0.20)');
        ctx.fillStyle = g; ctx.fillRect(x, y, TP, TP);
      }
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, rr, a1, a2, ccw);
    if (R.biome === 'springs' && fill === 'land') strokeMineralBank(ctx, mineralBankShade(i, j));
    ctx.strokeStyle = dy < 0 ? 'rgba(159,217,208,0.5)' : 'rgba(10,30,40,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  }
}
function plainShore(t) {
  return !(S.lava?.[t] || S.ford?.[t] || S.tidal?.[t]);
}

/*
 * Rounded lava shores (the owner's ask of Nov 28 2026; ART_GUIDE Batch 46): lava meets its banks as water does
 * (shoreRounds), the same quarter circles, so a lake of lava is no longer a stack of squares. A corner of a lava tile
 * with ground on both sides and beyond is filled with that ground (or with water, where lava meets water all round it);
 * a corner of plain ground or water with lava on both sides and beyond is filled with lava. The dark crust at the banks
 * follows the curve. One shape for everything drawn of the lava: the baked tiles (drawLava, lavaCorners), the living
 * lava's fills and rims, its glow and the steam at its edges (js/fx.js), and the night glow map (glowTiles). Not where a
 * cliff falls into the lava (its face stays square, as baked), nor on bridges, nor ground with anything on it.
 */
const LAVA_CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
/** Is there lava on this map at all (any region)? */
function lavaAnywhere() {
  return !!(S && (S.lava || (R.primaryRegion || R).biome === 'volcanic' || R.secondRegion?.biome === 'volcanic'));
}
function lavaAt(i, j) { return inMap(i, j) && lavaSurface(tIdx(i, j)); }
function plainWaterAt(i, j) {
  if (!inMap(i, j)) return false;
  const u = tIdx(i, j);
  return S.terrain[u] === T_WATER && !lavaSurface(u) && !S.ford?.[u] && !S.tidal?.[u] && !S.road[u];
}
/**
 * The rounded corners of tile (i, j) where it meets lava, as bits: bit k (LAVA_CORNERS[k]) a rounded corner; on a lava
 * tile it's filled with ground, or with water when bit k + 4 is set too; on any other tile it's filled with lava.
 */
function lavaRounds(i, j) {
  if (!inMap(i, j) || !lavaAnywhere()) return 0;
  const t = tIdx(i, j);
  let m = 0;
  if (lavaSurface(t)) {
    if (S.road[t] || S.rail?.[t] || S.ford?.[t]) return 0;
    const face = lavaInset(i, j, t) > 0; // (a cliff falls into it: the top stays square, under the face)
    for (let k = 0; k < 4; k++) {
      const [dx, dy] = LAVA_CORNERS[k];
      if (dy < 0 && face) continue;
      if (terrAt(i + dx, j) === T_GROUND && terrAt(i, j + dy) === T_GROUND && terrAt(i + dx, j + dy) === T_GROUND) m |= 1 << k;
      else if (plainWaterAt(i + dx, j) && plainWaterAt(i, j + dy) && plainWaterAt(i + dx, j + dy)) m |= 17 << k;
    }
    return m;
  }
  const terr = S.terrain[t];
  if (terr === T_GROUND) { if (S.road[t] || S.bAt[t] || S.res[t] || S.ramp[t] || S.rail?.[t] || S.fert?.[t] || S.burnt?.[t] || S.tidal?.[t]) return 0; }
  else if (!plainWaterAt(i, j)) return 0;
  for (let k = 0; k < 4; k++) {
    const [dx, dy] = LAVA_CORNERS[k];
    if (!lavaAt(i + dx, j) || !lavaAt(i, j + dy) || !lavaAt(i + dx, j + dy)) continue;
    if (dy > 0 && lavaInset(i, j + 1, tIdx(i, j + 1)) > 0) continue; // (this tile's cliff falls into the lava below)
    m |= 1 << k;
  }
  return m;
}
/** The arc of corner (dx, dy) of a tile: its centre (r in from the corner) and the angles to where it meets the two sides. */
function lavaArc(x, y, s, dx, dy) {
  const r = s * SHORE_R;
  return { r, cx: x + (dx < 0 ? r : s - r), cy: y + (dy < 0 ? r : s - r), a1: dy < 0 ? -Math.PI / 2 : Math.PI / 2, a2: dx < 0 ? Math.PI : 0, ccw: dx * dy > 0 };
}
/** Add a lava tile's shape to path p (a Path2D or a context): the tile (below a cliff's face, `inset` of it), its rounded corners cut away. */
function lavaTileShape(p, x, y, s, m, inset) {
  const top = y + (inset || 0) * s, r = s * SHORE_R;
  // clockwise from the top-left: each corner either a point or a quarter circle (from the side it comes along)
  const cs = [[0, x, top, x + r, top + r, Math.PI], [1, x + s, top, x + s - r, top + r, -Math.PI / 2], [3, x + s, y + s, x + s - r, y + s - r, 0], [2, x, y + s, x + r, y + s - r, Math.PI / 2]];
  if (m & 1) p.moveTo(x, top + r); else p.moveTo(x, top);
  for (const [k, vx, vy, cx, cy, a] of cs) {
    if (m & (1 << k)) p.arc(cx, cy, r, a, a + Math.PI / 2);
    else p.lineTo(vx, vy);
  }
  p.closePath();
}
/** Add corner (dx, dy) of a tile, the part outside its quarter circle, to path p. */
function lavaCornerShape(p, x, y, s, dx, dy) {
  const { r, cx, cy, a1, a2, ccw } = lavaArc(x, y, s, dx, dy);
  p.moveTo(x + (dx < 0 ? 0 : s), y + (dy < 0 ? 0 : s)); p.lineTo(cx, cy + (dy < 0 ? -r : r));
  p.arc(cx, cy, r, a1, a2, ccw); p.closePath();
}
/** Add a band from radius r0 to r1 round corner (dx, dy)'s arc to path p. */
function lavaBand(p, cx, cy, r0, r1, dx, dy) {
  const a1 = dy < 0 ? -Math.PI / 2 : Math.PI / 2, a2 = dx < 0 ? Math.PI : 0, ccw = dx * dy > 0;
  p.moveTo(cx + r1 * Math.cos(a1), cy + r1 * Math.sin(a1));
  p.arc(cx, cy, r1, a1, a2, ccw); p.arc(cx, cy, r0, a2, a1, !ccw); p.closePath();
}
/**
 * Add the dark crust at a lava tile's banks to path p (the tile at x, y, size s, the crust w wide): along each side
 * with no lava beyond (short of a rounded corner at either end, this tile's or the bank's) and round its own rounded
 * corners. With `bankBands`, also the bands round the banks' lava-filled corners that reach into this tile (the baked
 * tile, clipped to itself; the living lava draws those with the bank). `rnd`: the corners of a tile (lavaRounds, or as baked).
 */
function lavaRimShape(p, i, j, x, y, s, w, m, inset, bankBands, rnd = lavaRounds) {
  const r = s * SHORE_R, top = y + (inset || 0) * s;
  // the sides: [neighbour dx, dy, the two corners at its ends (this tile's corner bits)]
  for (const [nx, ny, k0, k1] of [[0, -1, 0, 1], [1, 0, 1, 3], [0, 1, 2, 3], [-1, 0, 0, 2]]) {
    if (lavaAt(i + nx, j + ny)) continue;
    if (ny < 0 && inset > 0) continue;
    const nm = rnd(i + nx, j + ny);
    // the bank's corner at the same point: its bit is this corner's mirrored across the side
    const mirror = (k) => ny ? k ^ 2 : k ^ 1;
    const cut0 = (m & (1 << k0)) || (nm & (1 << mirror(k0))) ? r : 0, cut1 = (m & (1 << k1)) || (nm & (1 << mirror(k1))) ? r : 0;
    if (ny) { const yy = ny < 0 ? top : y + s - w; p.rect(x + cut0, yy, s - cut0 - cut1, w); }
    else p.rect(nx < 0 ? x : x + s - w, top + cut0, w, y + s - cut1 - top - cut0); // (under a cliff's face no corner is rounded at the top)
    if (bankBands) for (const k of [k0, k1]) {
      const mk = mirror(k);
      if (!(nm & (1 << mk))) continue;
      const [dx, dy] = LAVA_CORNERS[mk], bx = x + nx * s, by = y + ny * s, { cx, cy } = lavaArc(bx, by, s, dx, dy);
      lavaBand(p, cx, cy, r, r + w, dx, dy);
    }
  }
  for (let k = 0; k < 4; k++) {
    if (!(m & (1 << k))) continue;
    const [dx, dy] = LAVA_CORNERS[k], { cx, cy } = lavaArc(x, y, s, dx, dy);
    lavaBand(p, cx, cy, r - w, r, dx, dy);
  }
}
const LAVA_RIM = 'rgba(28,12,8,0.75)', LAVA_RIM_PX = 3;
/** The region (textures, look) a tile is drawn with. */
function regionAt(t) { return R.biomeMix?.[t] >= 0.5 ? R.secondRegion : R.primaryRegion; }
/** Tile (i, j)'s rounded corners at lava (lavaRounds), baked: ground or water in a lava tile's corners, lava in a bank's. */
function lavaCorners(ctx, i, j, x, y) {
  const t = tIdx(i, j), m = lavaRounds(i, j);
  if (R.lavaRnd && R.lavaRnd.length === S.W * S.H && R.lavaRnd[t] !== m) {
    R.lavaRnd[t] = m; R.lavaRndVer = (R.lavaRndVer || 0) + 1; // (the living lava is shaped again: js/fx.js)
    if (R.lavaRndBaked) { // (changed in play: the tiles beside it bake their crust to match, a few a frame: flushTiles)
      R.scarLater = R.scarLater?.of === S ? R.scarLater : { of: S, q: new Set() };
      for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (inMap(i + a, j + b)) R.scarLater.q.add(tIdx(i + a, j + b));
    }
  }
  if (!m) return;
  const lava = lavaSurface(t), w = LAVA_RIM_PX;
  for (let k = 0; k < 4; k++) {
    if (!(m & (1 << k))) continue;
    const [dx, dy] = LAVA_CORNERS[k];
    ctx.save();
    ctx.beginPath(); lavaCornerShape(ctx, x, y, TP, dx, dy); ctx.clip();
    if (!lava) {
      const tex = (R.tex && R.tex.lava) || ART.lava;
      if (tex) drawTexture(ctx, tex, i, j, x, y); else { ctx.fillStyle = '#5a1606'; ctx.fillRect(x, y, TP, TP); }
    } else if (m & (16 << k)) {
      const wt = (regionAt(tIdx(i + dx, j + dy)) || R).tex?.water;
      if (wt) drawTexture(ctx, wt, i, j, x, y); else { ctx.fillStyle = THEME.water; ctx.fillRect(x, y, TP, TP); }
    } else groundPatch(ctx, i, j, x, y, Math.max(S.elev[tIdx(i + dx, j)], S.elev[tIdx(i, j + dy)]));
    ctx.restore();
    if (!lava) { // the crust round the lava filling this corner (the rest of the band is baked with the lava beside it)
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
      const { cx, cy, r } = lavaArc(x, y, TP, dx, dy);
      ctx.beginPath(); lavaBand(ctx, cx, cy, r, r + w, dx, dy);
      ctx.fillStyle = LAVA_RIM; ctx.fill();
      ctx.restore();
    }
  }
}

/** Pale coral sand under the first few feet of water. */
function drawReefShallows(ctx, i, j, x, y) {
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    if (terrAt(i + dx, j + dy) !== T_GROUND) continue;
    const depth = TP * (0.58 + fbm(i / 4, j / 4, 851, 2) * 0.28);
    const sx = x + (0.5 + dx * 0.5) * TP, sy = y + (0.5 + dy * 0.5) * TP;
    const g = ctx.createLinearGradient(sx, sy, sx - dx * depth, sy - dy * depth);
    g.addColorStop(0, 'rgba(220,220,167,0.78)');
    g.addColorStop(0.17, 'rgba(161,215,180,0.65)');
    g.addColorStop(0.52, 'rgba(60,201,184,0.37)');
    g.addColorStop(1, 'rgba(65,199,181,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, TP, TP);
  }
}

/** Mineral bands on the wet side of the bank. Leave space for the rounded corners. */
function drawMineralBanks(ctx, i, j, x, y) {
  const edges = [[0, -1, 0, 0, 1, 0], [1, 0, 1, 0, 1, 1], [0, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 1]]
    .filter(([dx, dy]) => terrAt(i + dx, j + dy) === T_GROUND);
  if (!edges.length) return;
  const corners = shoreRounds(i, j), shade = mineralBankShade(i, j);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
  for (const [dx, dy, x0, y0, x1, y1] of edges) {
    const gap = (cx, cy) => corners.some((c) => c.dx === cx * 2 - 1 && c.dy === cy * 2 - 1) ? SHORE_R : 0;
    const left = gap(x0, y0), right = gap(x1, y1);
    const ax = x + (x0 + (x1 - x0) * left) * TP, ay = y + (y0 + (y1 - y0) * left) * TP;
    const bx = x + (x1 - (x1 - x0) * right) * TP, by = y + (y1 - (y1 - y0) * right) * TP;
    const bow = TP * (0.03 + 0.07 * hash2(i, j, 843 + dx + 2 * dy));
    ctx.beginPath(); ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2 - dx * bow, (ay + by) / 2 - dy * bow, bx, by);
    strokeMineralBank(ctx, shade);
  }
  ctx.restore();
}

function mineralBankShade(i, j) { return fbm(i / 3, j / 3, 816, 2); }

function strokeMineralBank(ctx, shade) {
  ctx.strokeStyle = `rgba(157,197,128,${0.24 + 0.23 * shade})`; ctx.lineWidth = TP * (0.22 + 0.08 * shade); ctx.stroke();
  ctx.strokeStyle = `rgba(198,${Math.round(105 + 49 * shade)},61,${0.38 + 0.22 * shade})`; ctx.lineWidth = TP * (0.15 + 0.05 * shade); ctx.stroke();
  ctx.strokeStyle = 'rgba(236,220,175,0.69)'; ctx.lineWidth = TP * 0.062; ctx.stroke();
}

/** Plain ground at elevation e over tile (i, j) (clipped by the caller): its level's colour, the texture and the level's tint. */
function groundPatch(ctx, i, j, x, y, e) {
  const tex = R.tex || {}, look = R.look || BIOME_LOOK.desert;
  ctx.fillStyle = levelColor(e, fbm(i / 6, j / 6, 991, 3));
  ctx.fillRect(x, y, TP, TP);
  if (!tex.ground) return;
  drawTexture(ctx, tex.ground, i, j, x, y);
  const d = e + (R.levelOffset || 0) - 1;
  if (d > 0) { ctx.fillStyle = `rgba(${look.hi},${Math.min(0.34, 0.1 * d)})`; ctx.fillRect(x, y, TP, TP); }
  else if (d < 0) { ctx.fillStyle = look.lo; ctx.fillRect(x, y, TP, TP); }
}

function drawCliffFace(ctx, i, j, x, y, t, waterOnly) {
  let en = groundElev(i, j - 1);
  // A sheer drop of three levels or more (Sky islands) is too tall for one tile: its face carries on
  // down the tile below as well.
  const e2 = groundElev(i, j - 2);
  if ((en === null || en <= S.elev[t]) && en === S.elev[t] && e2 !== null && e2 - S.elev[t] >= 3 && !S.ramp[t]) {
    const d = e2 - S.elev[t], h2 = Math.min(TP, 10 * d + 8 - TP);
    if (h2 > 0) tallFace(ctx, i, j, x, y, h2, d, true);
    return;
  }
  if (en === null || en <= S.elev[t]) return;
  if (!waterOnly && canStep(t, tIdx(i, j - 1))) return; // a ramp joins them; the slope is drawn instead
  if (en - S.elev[t] >= 3) { tallFace(ctx, i, j, x, y, TP, en - S.elev[t], groundElev(i, j + 1) !== S.elev[t]); return; }
  const h = Math.min(TP * 0.62, 14 * (en - S.elev[t]));
  const cliffArt = R.tex ? R.tex.cliff : ART.cliff;
  if (cliffArt) {
    const img = cliffArt.img, sw = img.width / 4;
    ctx.drawImage(img, (i % 4) * sw, 0, sw, img.height, x, y, TP, h);
  } else {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, THEME.cliffTop);
    g.addColorStop(1, THEME.cliffBottom);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, TP, h);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let k = 3; k < h - 1; k += 4) ctx.fillRect(x, y + k, TP, 1);
    ctx.fillStyle = 'rgba(255,220,180,0.12)';
    for (let k = 0; k < 3; k++) ctx.fillRect(x + 4 + hash2(i, j, 50 + k) * (TP - 8), y + 1, 1.5, h - 2);
  }
  const sh = ctx.createLinearGradient(0, y + h, 0, y + h + 7);
  sh.addColorStop(0, 'rgba(20,10,5,0.4)'); sh.addColorStop(1, 'rgba(20,10,5,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(x, y + h, TP, 7);
}

/**
 * Part of a tall cliff face (a drop of `d` levels): banded rock strata, cracks and a few ledges,
 * darkening with depth, over the top `h` pixels of the tile. `foot`: this is where the face meets
 * the ground, so it ends in a band of shadow (otherwise it carries on into the tile below).
 */
function tallFace(ctx, i, j, x, y, h, d, foot) {
  const lower = foot && h < TP; // the second tile of a face
  // The art: the canyon wall (its rim at the top) under the rim; below that, the wall's lower half
  // carrying on, darkening into a shadow at the foot.
  const wall = canyonArt('chasm-wall');
  if (wall) {
    const img = artMip(wall, TP * (ctx.hdScale || 1) * (R.drawScale || 1));
    if (!lower) ctx.drawImage(img, x, y, TP, h);
    else ctx.drawImage(img, 0, img.height * 0.45, img.width, img.height * 0.55, x, y, TP, h);
    if (foot) {
      const sh = ctx.createLinearGradient(0, y + h * 0.4, 0, y + h);
      sh.addColorStop(0, 'rgba(15,8,4,0)'); sh.addColorStop(1, 'rgba(15,8,4,0.6)');
      ctx.fillStyle = sh; ctx.fillRect(x, y + h * 0.4, TP, h * 0.6);
    }
    return;
  }
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, lower ? THEME.cliffBottom || '#4a2e1e' : THEME.cliffTop || '#8a5c3e');
  g.addColorStop(1, mixColor(THEME.cliffBottom || '#4a2e1e', '#1a0f0a', lower ? 0.6 : 0.25));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TP, h);
  // Strata: alternating bands, the same height all along the cliff so they line up tile to tile.
  for (let k = 0; k * 5 < h; k++) {
    const yy = y + k * 5 + (lower ? 2 : 0);
    if (yy > y + h - 1) break;
    ctx.fillStyle = (k + j) % 3 === 0 ? 'rgba(255,215,170,0.1)' : (k + j) % 3 === 1 ? 'rgba(0,0,0,0.16)' : 'rgba(120,60,30,0.12)';
    ctx.fillRect(x, yy, TP, 2);
  }
  // Vertical cracks and a ledge or two.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let n = 0; n < 3; n++) ctx.fillRect(x + 3 + hash2(i, j, 90 + n) * (TP - 6), y + hash2(j, i, 95 + n) * h * 0.4, 1.3, h * (0.35 + 0.4 * hash2(i, n, 99)));
  if (hash2(i, j, 101) < 0.4) { ctx.fillStyle = 'rgba(255,225,190,0.16)'; ctx.fillRect(x + hash2(i, j, 102) * 18, y + h * (0.3 + 0.4 * hash2(i, j, 103)), 8 + hash2(i, j, 104) * 8, 1.5); }
  // Where the face meets the ground: a deep shadow at its foot.
  if (foot && h <= TP) {
    const sh = ctx.createLinearGradient(0, y + h - 6, 0, y + h);
    sh.addColorStop(0, 'rgba(15,8,4,0)'); sh.addColorStop(1, 'rgba(15,8,4,0.45)');
    ctx.fillStyle = sh; ctx.fillRect(x, y + h - 6, TP, 6);
  }
}

/**
 * A deep, steep canyon between the islands: near-black depths with a faint haze of dust far below,
 * sheer rock walls dropping from every island edge (tallest under the southern rims, the faces you
 * look into), with bands of strata, and a dark lip along the other edges.
 */
/** A canyon art image for this planet's biome (the desert's when there's no biome version). */
function canyonArt(key) {
  const b = R.biome || artBiome(biome());
  return (b !== 'desert' && ART[key + '-' + b]) || ART[key] || null;
}

/**
 * A tile of space on The Ring: left clear (the starfield shows through), but for the rock under an asteroid's southern rim:
 * the canyon wall's art (Argos's) for the first tile below it and the wall carrying on in the second, each fading out into
 * the dark, so the asteroid ends in a rocky underside and nothing is drawn below it.
 */
function drawVoidTile(ctx, i, j, x, y) {
  ctx.clearRect(x, y, TP, TP);
  if (R.orbital) { orbVoidPaint(ctx, i, j, x, y); return; } // (Orbital platforms: a deck's hull, not rock)
  if (R.grave) { graveVoidPaint(ctx, i, j, x, y); return; } // (The Graveyard: a wreck's flank and snapped ribs: js/grave.js)
  if (R.vf && (vfStationAt(i, j - 1) || vfStationAt(i, j - 2))) { orbVoidPaint(ctx, i, j, x, y); return; } // (The Void Fleet: under a home station, its hull, not rock)
  const one = terrAt(i, j - 1) === T_GROUND, two = !one && terrAt(i, j - 1) === T_CHASM && terrAt(i, j - 2) === T_GROUND;
  if (!one && !two) return;
  if (two && hash2(i, j, 771) < 0.4) return; // (a ragged bottom: not every column of the rock goes down a second tile)
  const art = canyonArt(one ? 'chasm-wall' : 'chasm-wall-2') || canyonArt('chasm-wall');
  if (art) drawTileArt(ctx, art, x, y, 0);
  else {
    const g = ctx.createLinearGradient(0, y, 0, y + TP);
    g.addColorStop(0, THEME.cliffTop || '#8a5c3e'); g.addColorStop(1, THEME.cliffBottom || '#4a2e1e');
    ctx.fillStyle = g; ctx.fillRect(x, y, TP, TP);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const f = ctx.createLinearGradient(0, y, 0, y + TP);
  f.addColorStop(0, `rgba(0,0,0,${one ? 0.05 : 0.6})`); f.addColorStop(1, `rgba(0,0,0,${one ? 0.6 : 1})`);
  ctx.fillStyle = f; ctx.fillRect(x, y, TP, TP);
  // (the face is narrower than the rim: its sides taper in toward the point of the rock)
  const sx = (one ? 0.1 : 0.32) * TP;
  ctx.fillStyle = 'rgba(0,0,0,0.9)';
  if (terrAt(i - 1, j) === T_CHASM && terrAt(i - 1, j - 1) !== T_GROUND) ctx.fillRect(x, y, sx, TP);
  if (terrAt(i + 1, j) === T_CHASM && terrAt(i + 1, j - 1) !== T_GROUND) ctx.fillRect(x + TP - sx, y, sx, TP);
  ctx.restore();
}

function drawChasm(ctx, i, j, x, y) {
  // The art: a wall below an island's rim, the wall carrying on below that, or the depths.
  const ca = canyonArt('chasm');
  if (ca) {
    const key = terrAt(i, j - 1) === T_GROUND ? 'chasm-wall' : terrAt(i, j - 2) === T_GROUND && terrAt(i, j - 1) === T_CHASM ? 'chasm-wall-2' : 'chasm';
    drawTileArt(ctx, canyonArt(key) || ca, x, y, 0);
    return;
  }
  const k = fbm(i / 6, j / 6, 4242, 2);
  const g = ctx.createLinearGradient(0, y, 0, y + TP);
  g.addColorStop(0, `rgb(${22 + 10 * k},${16 + 7 * k},${14 + 6 * k})`);
  g.addColorStop(1, `rgb(${12 + 6 * k},${9 + 4 * k},${9 + 4 * k})`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TP, TP);
  // Faint motes of dust drifting in the depths.
  for (let n = 0; n < 3; n++) {
    if (hash2(i * 5 + n, j * 3, 717) > 0.35) continue;
    ctx.fillStyle = `rgba(190,150,110,${0.06 + 0.08 * hash2(i, j + n, 718)})`;
    ctx.fillRect(x + hash2(i + n, j, 719) * TP, y + hash2(i, j + n, 720) * TP, 1.5, 1);
  }
  // The canyon wall under an island's southern rim: a sheer face of banded rock falling away into the dark.
  if (terrAt(i, j - 1) === T_GROUND) {
    const h = TP;
    const rg = ctx.createLinearGradient(0, y, 0, y + h);
    rg.addColorStop(0, THEME.cliffTop || '#8a5c3e'); rg.addColorStop(0.5, THEME.cliffBottom || '#4a2e1e'); rg.addColorStop(1, 'rgba(14,10,9,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x, y, TP, h);
    for (let b = 0; b < 4; b++) {
      ctx.fillStyle = b % 2 ? 'rgba(0,0,0,0.18)' : 'rgba(255,215,170,0.08)';
      ctx.fillRect(x, y + 3 + b * 6 + hash2(i, b, 61) * 2, TP, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let n = 0; n < 3; n++) ctx.fillRect(x + 3 + hash2(i, j, 70 + n) * (TP - 6), y + 2, 1.5, h * (0.4 + 0.4 * hash2(j, i, 80 + n)));
  }
  // The rim on the other sides: a dark lip with a sliver of lit edge.
  const rim = (dx, dy, fx, fy, fw, fh) => { if (terrAt(i + dx, j + dy) !== T_GROUND) return; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(fx, fy, fw, fh); };
  rim(-1, 0, x, y, 5, TP);
  rim(1, 0, x + TP - 5, y, 5, TP);
  rim(0, 1, x, y + TP - 4, TP, 4);
}

/** Crumbled rims on the clifftop's edges over a sheer drop (3+ levels, or a canyon) to the north, west or east. */
function drawRimLips(ctx, i, j, x, y, e) {
  if (!canyonArt('chasm-lip-n')) return;
  const drop = (di, dj) => {
    if (!inMap(i + di, j + dj)) return false;
    const u = tIdx(i + di, j + dj);
    return S.terrain[u] === T_CHASM || (S.terrain[u] === T_GROUND && e - S.elev[u] >= 3);
  };
  const lipW = canyonArt('chasm-lip-w'), lipE = canyonArt('chasm-lip-e'); // (each may be missing by itself: an image can fail to load)
  if (drop(0, -1)) drawTileArt(ctx, canyonArt('chasm-lip-n'), x, y, 0);
  if (lipW && drop(-1, 0)) drawTileArt(ctx, lipW, x, y, 0);
  if (lipE && drop(1, 0)) drawTileArt(ctx, lipE, x, y, 0);
}

/** Cliff edges, shadows and slopes that show which level a ground tile is on. */
function drawElevation(ctx, i, j, x, y, t, n) {
  const e = S.elev[t];
  if (e >= 3 || S.terrain[t] === T_GROUND) drawRimLips(ctx, i, j, x, y, e);
  const N = groundElev(i, j - 1), Sv = groundElev(i, j + 1), Wv = groundElev(i - 1, j), E = groundElev(i + 1, j);
  const linked = (di, dj) => canStep(t, tIdx(i + di, j + dj));
  if (S.ramp[t]) { drawSlope(ctx, i, j, x, y, t, n); return; }
  drawCliffFace(ctx, i, j, x, y, t, false);
  // Higher ground to the west casts a shadow (light comes from the top-left).
  if (Wv !== null && Wv > e && !linked(-1, 0)) {
    const deep = Wv - e >= 3, w = deep ? 16 : 8;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, `rgba(25,12,5,${deep ? 0.55 : 0.38})`); g.addColorStop(1, 'rgba(25,12,5,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, TP);
  }
  if (E !== null && E > e && !linked(1, 0)) {
    if (E - e >= 3) { const g = ctx.createLinearGradient(x + TP, 0, x + TP - 9, 0); g.addColorStop(0, 'rgba(25,12,5,0.45)'); g.addColorStop(1, 'rgba(25,12,5,0)'); ctx.fillStyle = g; ctx.fillRect(x + TP - 9, y, 9, TP); }
    else { ctx.fillStyle = 'rgba(25,12,5,0.28)'; ctx.fillRect(x + TP - 3, y, 3, TP); }
  }
  // This tile is the top of a cliff: draw its lit rim and dark drop edges.
  if (N !== null && N < e && !linked(0, -1)) { ctx.fillStyle = 'rgba(255,236,200,0.45)'; ctx.fillRect(x, y, TP, 2); }
  if (Sv !== null && Sv < e && !linked(0, 1)) { ctx.fillStyle = 'rgba(255,236,200,0.3)'; ctx.fillRect(x, y + TP - 2, TP, 2); }
  if (Wv !== null && Wv < e && !linked(-1, 0)) { ctx.fillStyle = 'rgba(255,236,200,0.35)'; ctx.fillRect(x, y, 2, TP); }
  if (E !== null && E < e && !linked(1, 0)) { ctx.fillStyle = 'rgba(45,22,10,0.55)'; ctx.fillRect(x + TP - 3, y, 3, TP); }
}

/** A ramp: the ground rises toward the higher neighbour, with steps across it. */
function drawSlope(ctx, i, j, x, y, t, n) {
  const e = S.elev[t];
  let dir = null;
  for (const [di, dj] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const v = groundElev(i + di, j + dj);
    if (v !== null && v !== e && canStep(t, tIdx(i + di, j + dj))) {
      dir = v > e ? [di, dj] : [-di, -dj]; // always point uphill
      if (v > e) break;
    }
  }
  if (!dir) return;
  if (ART.slope) {
    // Custom slope art is drawn with uphill at the top of the image.
    ctx.save();
    ctx.translate(x + TP / 2, y + TP / 2);
    ctx.rotate(Math.atan2(dir[1], dir[0]) + Math.PI / 2);
    ctx.drawImage(ART.slope.img, -TP / 2, -TP / 2, TP, TP);
    ctx.restore();
    return;
  }
  const lowE = Math.min(e, ...[[0, -1], [0, 1], [-1, 0], [1, 0]].map(([di, dj]) => groundElev(i + di, j + dj) ?? e));
  const highE = e + (groundElev(i + dir[0], j + dir[1]) > e ? 1 : 0);
  const fromLow = levelColor(Math.max(lowE, highE - 1), n), toHigh = levelColor(highE, n);
  const cx = x + TP / 2, cy = y + TP / 2;
  const g = ctx.createLinearGradient(cx - dir[0] * TP / 2, cy - dir[1] * TP / 2, cx + dir[0] * TP / 2, cy + dir[1] * TP / 2);
  g.addColorStop(0, mixColor(fromLow, '#000000', 0.12));
  g.addColorStop(1, toHigh);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TP, TP);
  // Steps across the slope and darker side walls along it.
  ctx.fillStyle = 'rgba(40,20,8,0.28)';
  for (let k = 1; k <= 4; k++) {
    const f = k / 5;
    if (dir[0] === 0) ctx.fillRect(x + 4, y + (dir[1] < 0 ? TP * (1 - f) : TP * f) - 1, TP - 8, 2);
    else ctx.fillRect(x + (dir[0] < 0 ? TP * (1 - f) : TP * f) - 1, y + 4, 2, TP - 8);
  }
  ctx.fillStyle = 'rgba(40,20,8,0.4)';
  if (dir[0] === 0) { ctx.fillRect(x, y, 3, TP); ctx.fillRect(x + TP - 3, y, 3, TP); }
  else { ctx.fillRect(x, y, TP, 3); ctx.fillRect(x, y + TP - 3, TP, 3); }
}

/**
 * Road surfaces: concrete (pale slabs), asphalt (near-black) and the Express lane (darker and bluer, the width of a tile).
 * `kerb`, `hi`: the kerb's stone and its lit top-left edge; `tone`: the surface's light and dark speckle.
 */
const ROAD_LOOK = [null,
  { edge: '#6a6e74', fill: '#b6bac0', w: 12, kerb: '#8d9096', hi: 'rgba(238,236,228,0.55)', joint: 'rgba(70,72,78,0.45)', tyre: 'rgba(60,58,56,0.07)', speck: ['rgba(255,252,244,0.22)', 'rgba(60,62,66,0.18)'] },
  { edge: '#15171b', fill: '#30333a', w: 12, kerb: '#4c4f55', hi: 'rgba(170,170,165,0.32)', joint: 'rgba(0,0,0,0)', tyre: 'rgba(8,8,10,0.16)', speck: ['rgba(210,205,195,0.16)', 'rgba(0,0,0,0.22)'], line: 'rgba(222,196,120,0.62)' },
  { edge: '#111317', fill: '#24272e', w: 28 }];
/** The Express lane's colours (the design sheet's A, renderer/preview/highway_tiles.py): shoulder, median, barrier, lines, cat's-eyes. */
const XL = { shoulder: '#2f333a', median: '#3a3e44', barrier: '#9ca2a9', barrierSide: '#60666e', amber: 'rgba(255,209,102,0.85)', white: 'rgba(236,238,232,0.85)', red: '#ff463c', cat: '#fafaf0', hazY: '#e8b228', hazK: '#1c1c20' };

/**
 * The outline of a road tile `ww` wide (TP units, offset dx, dy): a square middle, an arm to each joined side (nb: N E S
 * W), rounded where it ends or turns (the outer corner of a bend, a dead end) and a small fillet in each inner corner
 * between two arms, so bends and junctions sweep instead of meeting square. Added to the current path.
 */
function roadShape(ctx, x, y, nb, ww, dx, dy) {
  const c = TP / 2, h = ww / 2, cx = x + c + dx, cy = y + c + dy, n = nb[0] + nb[1] + nb[2] + nb[3];
  const straight = n === 2 && ((nb[0] && nb[2]) || (nb[1] && nb[3]));
  if (!straight) { ctx.moveTo(cx + h, cy); ctx.arc(cx, cy, h, 0, Math.PI * 2); }
  else ctx.rect(cx - h, cy - h, ww, ww);
  if (nb[0]) ctx.rect(cx - h, y + dy, ww, c);
  if (nb[1]) ctx.rect(cx, cy - h, c, ww);
  if (nb[2]) ctx.rect(cx - h, cy, ww, c);
  if (nb[3]) ctx.rect(x + dx, cy - h, c, ww);
  // fillets: in the corner between arm k and arm k+1 (N-E, E-S, S-W, W-N), radius r
  const r = Math.min(4, c - h - 0.5);
  if (r <= 0.5) return;
  for (let k = 0; k < 4; k++) {
    if (!nb[k] || !nb[(k + 1) % 4]) continue;
    const sx = k === 0 || k === 1 ? 1 : -1, sy = k === 1 || k === 2 ? 1 : -1; // the corner's quadrant
    const px = cx + sx * h, py = cy + sy * h; // the inner corner
    ctx.moveTo(px, py); ctx.lineTo(px + sx * r, py); ctx.quadraticCurveTo(px, py, px, py + sy * r); ctx.closePath();
  }
}

function drawRoad(ctx, i, j, x, y) {
  const c = TP / 2;
  const t = tIdx(i, j);
  const tier = S.pave[t] || 1, look = ROAD_LOOK[tier], w = look.w;
  if (tier === 3) { drawExpress(ctx, i, j, x, y, t); return; }
  const nb = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([di, dj]) => inMap(i + di, j + dj) && roadLike(tIdx(i + di, j + dj)) && canStep(t, tIdx(i + di, j + dj)));
  const fillShape = (ww, dx, dy, style) => { ctx.fillStyle = style; ctx.beginPath(); roadShape(ctx, x, y, nb, ww, dx, dy); ctx.fill('nonzero'); };
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip(); // (each tile keeps to its own square, so the shifted layers meet their neighbours' cleanly)
  // The verge: ground packed and dusted dark by the traffic, soft, a little wider than the road.
  fillShape(w + 10, 0, 0, 'rgba(48,34,22,0.07)');
  fillShape(w + 7, 0.4, 0.5, 'rgba(40,28,18,0.10)');
  // The kerb: its shadow down-right, its lit edge up-left (the light comes from the top left), then the stone.
  fillShape(w + 4, 0.7, 0.9, 'rgba(12,9,6,0.38)');
  fillShape(w + 4, -0.45, -0.45, look.hi);
  fillShape(w + 4, 0, 0, look.kerb);
  fillShape(w + 1.6, 0, 0, look.edge);
  fillShape(w, 0, 0, look.fill);
  // Everything on the surface is kept on it.
  ctx.save();
  ctx.beginPath(); roadShape(ctx, x, y, nb, w, 0, 0); ctx.clip();
  const n = nb[0] + nb[1] + nb[2] + nb[3], straight = n === 2 && ((nb[0] && nb[2]) || (nb[1] && nb[3])), ends = n === 1;
  const h = (k) => hash2(i * 31 + k, j * 17 - k, 7701);
  // Concrete: each slab a slightly different shade (laid at different times). (Asphalt is one even surface.)
  if (tier === 1) { ctx.fillStyle = `rgba(${h(1) > 0.5 ? '255,250,240' : '70,70,72'},${(Math.abs(h(1) - 0.5) * 0.12).toFixed(3)})`; ctx.fillRect(x, y, TP, TP); }
  // Tyre polish: two darker bands along each arm where the wheels run (in each lane on a two-way road).
  ctx.fillStyle = look.tyre;
  for (let k = 0; k < 4; k++) {
    if (!nb[k]) continue;
    for (const o of [-w * 0.3, -w * 0.12, w * 0.12, w * 0.3]) {
      const bw = 1.4;
      if (k === 0) ctx.fillRect(x + c + o - bw / 2, y, bw, c); else if (k === 2) ctx.fillRect(x + c + o - bw / 2, y + c, bw, c);
      else if (k === 1) ctx.fillRect(x + c, y + c + o - bw / 2, c, bw); else ctx.fillRect(x, y + c + o - bw / 2, c, bw);
    }
  }
  // Aggregate: fine light and dark grains, more of them on asphalt.
  const nG = tier === 1 ? 10 : 16;
  for (let k = 0; k < nG; k++) {
    ctx.fillStyle = look.speck[k & 1];
    const s = 0.45 + h(60 + k) * 0.6;
    ctx.fillRect(x + h(20 + k) * TP, y + h(40 + k) * TP, s, s);
  }
  if (tier === 1) {
    // Concrete: the slabs' joints, across each arm at the tile's edge, and a faint joint down the middle.
    ctx.fillStyle = look.joint;
    for (let k = 0; k < 4; k++) {
      if (!nb[k]) continue;
      if (k === 0) ctx.fillRect(x + c - w / 2, y, w, 0.6); else if (k === 2) ctx.fillRect(x + c - w / 2, y + TP - 0.6, w, 0.6);
      else if (k === 1) ctx.fillRect(x + TP - 0.6, y + c - w / 2, 0.6, w); else ctx.fillRect(x, y + c - w / 2, 0.6, w);
    }
    ctx.fillStyle = 'rgba(70,72,78,0.22)';
    for (let k = 0; k < 4; k++) {
      if (!nb[k]) continue;
      if (k === 0) ctx.fillRect(x + c - 0.25, y, 0.5, c - w / 2); else if (k === 2) ctx.fillRect(x + c - 0.25, y + c + w / 2, 0.5, c - w / 2);
      else if (k === 1) ctx.fillRect(x + c + w / 2, y + c - 0.25, c - w / 2, 0.5); else ctx.fillRect(x, y + c - 0.25, c - w / 2, 0.5);
    }
    // a hairline crack or a stain now and then
    if (h(3) > 0.72) {
      ctx.strokeStyle = 'rgba(70,72,78,0.35)'; ctx.lineWidth = 0.45;
      let px = x + c + (h(4) - 0.5) * w * 0.8, py = y + c + (h(5) - 0.5) * w * 0.8;
      ctx.beginPath(); ctx.moveTo(px, py); for (let s = 0; s < 3; s++) { px += (h(6 + s) - 0.5) * 6; py += (h(9 + s) - 0.5) * 6; ctx.lineTo(px, py); } ctx.stroke();
    }
    if (h(12) > 0.8) { ctx.fillStyle = 'rgba(90,80,64,0.13)'; ctx.beginPath(); ctx.ellipse(x + c + (h(13) - 0.5) * w * 0.6, y + c + (h(14) - 0.5) * w * 0.6, 2.4, 1.6, h(15) * 3, 0, Math.PI * 2); ctx.fill(); }
  } else {
    // Asphalt: oil drip down the middle of each lane, and on a two-way road a broken centre line (none in a junction).
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 0; k < 4; k++) {
      if (!nb[k]) continue;
      for (const o of [-w * 0.21, w * 0.21]) {
        if (k === 0) ctx.fillRect(x + c + o - 0.8, y, 1.6, c); else if (k === 2) ctx.fillRect(x + c + o - 0.8, y + c, 1.6, c);
        else if (k === 1) ctx.fillRect(x + c, y + c + o - 0.8, c, 1.6); else ctx.fillRect(x, y + c + o - 0.8, c, 1.6);
      }
    }
    if (S.road[t] === 1 && (straight || ends)) {
      ctx.fillStyle = look.line;
      // dashes 8 long, 8 apart, at the same places on every tile so a straight run lines up
      for (let k = 0; k < 4; k++) {
        if (!nb[k]) continue;
        if (k === 0) ctx.fillRect(x + c - 0.4, y + 4, 0.8, 8); else if (k === 2) ctx.fillRect(x + c - 0.4, y + 20, 0.8, 8);
        else if (k === 1) ctx.fillRect(x + 20, y + c - 0.4, 8, 0.8); else ctx.fillRect(x + 4, y + c - 0.4, 8, 0.8);
      }
    }
    const band = S.wear ? (S.wear[t] / 250) | 0 : 0;
    if (band) { ctx.restore(); drawWear(ctx, i, j, x, y, w, nb, band); ctx.save(); }
  }
  ctx.restore();
  ctx.restore();
  drawRoadArrow(ctx, t, x, y);
}

/**
 * An Express lane tile (surface tier 3, always one-way): a motorway lane the width of the tile in the road's own
 * style, after the design sheet's A. Along its direction: the dark surface, a hard shoulder with a white edge line and
 * red cat's-eyes on the outside, a broken white lane line with white cat's-eyes down the middle, and where a lane
 * running the other way lies beside it (laneMate) the median half between them: an amber edge line, hard standing and
 * the concrete barrier along the shared edge (the street lamps stand on it: streetLamps). An ordinary road touching a
 * side is a ramp: a road-width connector over a hazard-striped apron on the shoulder; a lane ending on an ordinary road
 * narrows onto it; an Express neighbour across the lane's direction (not its mate) is a bend. Wear and the one-way
 * arrow are the road's own.
 */
function drawExpress(ctx, i, j, x, y, t) {
  const c = TP / 2, LW = ROAD_LOOK[3].w, RW = ROAD_LOOK[1].w, look = ROAD_LOOK[3];
  const r = S.road[t], d = r >= 2 ? r : 2, ew = d === 2 || d === 4, mate = laneMate(t);
  const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W
  const nbT = SIDES.map(([di, dj]) => (inMap(i + di, j + dj) ? tIdx(i + di, j + dj) : -1));
  const nb = nbT.map((u) => u >= 0 && roadLike(u) && canStep(t, u));
  const lane = nbT.map((u) => u >= 0 && isExpress(u));
  const axis = (k) => (ew ? k === 1 || k === 3 : k === 0 || k === 2); // a side along the lane's direction
  // The shapes: a square of lane width, arms to each neighbour (lane width to a lane or round a bend, road width to an
  // ordinary road: a ramp at the side, an end along the axis), none across the median.
  const arm = (k, ww, ox, oy) => {
    if (k === 0) ctx.fillRect(x + c - ww / 2 + ox, y + oy, ww, c); else if (k === 1) ctx.fillRect(x + c + ox, y + c - ww / 2 + oy, c, ww);
    else if (k === 2) ctx.fillRect(x + c - ww / 2 + ox, y + c + oy, ww, c); else ctx.fillRect(x + ox, y + c - ww / 2 + oy, c, ww);
  };
  const shape = (grow) => {
    const ww = LW + grow;
    ctx.fillRect(x + c - ww / 2, y + c - ww / 2, ww, ww);
    for (let k = 0; k < 4; k++) {
      if (!nb[k] || k === mate) continue;
      if (lane[k]) arm(k, ww, 0, 0);
      else if (axis(k)) { arm(k, RW + grow, 0, 0); ctx.beginPath(); const s0 = ww / 2, s1 = (RW + grow) / 2, cx = x + c, cy = y + c, L = c * 0.55; // the end: a wedge from lane to road width
        if (k === 1) { ctx.moveTo(cx, cy - s0); ctx.lineTo(cx + L, cy - s1); ctx.lineTo(cx + L, cy + s1); ctx.lineTo(cx, cy + s0); } else if (k === 3) { ctx.moveTo(cx, cy - s0); ctx.lineTo(cx - L, cy - s1); ctx.lineTo(cx - L, cy + s1); ctx.lineTo(cx, cy + s0); }
        else if (k === 2) { ctx.moveTo(cx - s0, cy); ctx.lineTo(cx - s1, cy + L); ctx.lineTo(cx + s1, cy + L); ctx.lineTo(cx + s0, cy); } else { ctx.moveTo(cx - s0, cy); ctx.lineTo(cx - s1, cy - L); ctx.lineTo(cx + s1, cy - L); ctx.lineTo(cx + s0, cy); }
        ctx.closePath(); ctx.fill(); }
      else arm(k, RW + grow, 0, 0); // a ramp: the ordinary road joins over the shoulder
    }
  };
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip(); // (kept to its own square: see drawRoad)
  // (the verge packed dark, the kerb's shadow down-right and its lit edge up-left, as an ordinary road's)
  const shifted = (dx, dy, grow, style) => { ctx.save(); ctx.translate(dx, dy); ctx.fillStyle = style; shape(grow); ctx.restore(); };
  shifted(0, 0, 9, 'rgba(48,34,22,0.08)');
  shifted(0.7, 0.9, 4, 'rgba(12,9,6,0.38)');
  shifted(-0.45, -0.45, 4, 'rgba(160,165,170,0.3)');
  ctx.fillStyle = look.edge; shape(4);
  ctx.fillStyle = look.fill; shape(0);
  // Markings along the axis, kept on the surface.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + c - LW / 2, y + c - LW / 2, LW, LW);
  for (let k = 0; k < 4; k++) if (nb[k] && k !== mate && (lane[k] || !axis(k))) { const ww = lane[k] ? LW : RW; if (k === 0) ctx.rect(x + c - ww / 2, y, ww, c); else if (k === 1) ctx.rect(x + c, y + c - ww / 2, c, ww); else if (k === 2) ctx.rect(x + c - ww / 2, y + c, ww, c); else ctx.rect(x, y + c - ww / 2, c, ww); }
  ctx.clip();
  // Across the lane (perpendicular to its direction): the median side is `lo` (N or W) or `hi` (S or E), or neither.
  const lo = mate === 0 || mate === 3, hi = mate === 2 || mate === 1;
  const band = (p0, p1, col) => { ctx.fillStyle = col; if (ew) ctx.fillRect(x, y + p0, TP, p1 - p0); else ctx.fillRect(x + p0, y, p1 - p0, TP); }; // a strip across the whole tile at offsets p0..p1 across the lane
  const e0 = c - LW / 2, e1 = c + LW / 2; // the surface's edges across the lane (2 and 30)
  // Shoulders (and the median's hard standing) along the edges.
  if (lo) { band(e0, e0 + 3.5, XL.median); band(e0, e0 + 1.6, XL.barrier); band(e0 + 1.6, e0 + 2.2, XL.barrierSide); } else band(e0, e0 + 3, XL.shoulder);
  if (hi) { band(e1 - 3.5, e1, XL.median); band(e1 - 1.6, e1, XL.barrier); band(e1 - 2.2, e1 - 1.6, XL.barrierSide); } else band(e1 - 3, e1, XL.shoulder);
  // Edge lines: amber by the median, white by a shoulder; the lane line dashed down the middle of the carriageway.
  const in0 = e0 + (lo ? 4.5 : 3.5), in1 = e1 - (hi ? 4.5 : 3.5), mid = (in0 + in1) / 2;
  band(in0 - 0.6, in0 + 0.6, lo ? XL.amber : XL.white);
  band(in1 - 0.6, in1 + 0.6, hi ? XL.amber : XL.white);
  ctx.fillStyle = XL.white;
  for (let k = 0; k < 4; k++) { const a0 = k * TP / 4 + 1.5, len = TP / 4 - 3.5; if (ew) ctx.fillRect(x + a0, y + mid - 0.5, len, 1); else ctx.fillRect(x + mid - 0.5, y + a0, 1, len); }
  // Cat's-eyes at a quarter and three quarters along: white on the lane line, amber by the median, red on the shoulder side.
  const eye = (along, across, col) => { ctx.fillStyle = col; if (ew) ctx.fillRect(x + along - 0.7, y + across - 0.7, 1.4, 1.4); else ctx.fillRect(x + across - 0.7, y + along - 0.7, 1.4, 1.4); };
  for (const a of [TP * 0.25, TP * 0.75]) { eye(a, mid, XL.cat); eye(a, in0 - 1.4, lo ? XL.amber : XL.red); eye(a, in1 + 1.4, hi ? XL.amber : XL.red); }
  // Tyre polish: the wheel tracks of both lanes a shade darker, and a little oil down the middle of each.
  for (const f of [0.22, 0.38, 0.62, 0.78]) { const p = in0 + (in1 - in0) * f; band(p - 0.8, p + 0.8, 'rgba(0,0,0,0.12)'); }
  for (const f of [0.3, 0.7]) { const p = in0 + (in1 - in0) * f; band(p - 1, p + 1, 'rgba(0,0,0,0.07)'); }
  // Ramps: a hazard-striped apron across the shoulder on the side the road joins from.
  for (let k = 0; k < 4 && !S.over[t]; k++) { // (under an overpass nothing joins: no apron)
    if (!nb[k] || lane[k] || axis(k) || k === mate) continue;
    const p0 = k === 0 || k === 3 ? e0 : e1 - 3, p1 = p0 + 3;
    for (let a = 0; a < TP; a += 3) { ctx.fillStyle = ((a / 3) | 0) % 2 ? XL.hazK : XL.hazY; if (ew) ctx.fillRect(x + a, y + p0, 3, p1 - p0); else ctx.fillRect(x + p0, y + a, p1 - p0, 3); }
  }
  ctx.restore();
  // A faint aggregate speckle, then wear and the one-way arrow as any road has them.
  for (let k = 0; k < 18; k++) { ctx.fillStyle = k & 1 ? 'rgba(0,0,0,0.2)' : 'rgba(220,220,225,0.12)'; const sz = 0.45 + hash2(k, i + j, 33) * 0.5; ctx.fillRect(x + 3 + hash2(i, j, 30 + k) * (TP - 6), y + 3 + hash2(j, i, 40 + k) * (TP - 6), sz, sz); }
  const wb = S.wear ? (S.wear[t] / 250) | 0 : 0;
  if (wb) drawWear(ctx, i, j, x, y, LW - 6, nb, wb);
  ctx.restore();
  drawRoadArrow(ctx, t, x, y);
}

/**
 * Sign gantries over Express pairs (render-only, the design sheet's "Destinations left blank"): one every GANTRY_GAP
 * tiles along a straight stretch, the same tiles always, spanning both carriageways, carried by the lane whose
 * partner lies south or east of it. Not over an overpass or a building, and not where either lane bends or ends.
 */
const GANTRY_GAP = 14;
function expressGantries(v0, v1) {
  const out = [];
  if (!S.pave || z0Gantry()) return out;
  const i0 = Math.max(1, Math.floor(v0.x) - 2), i1 = Math.min(S.W - 2, Math.ceil(v1.x) + 2);
  const j0 = Math.max(1, Math.floor(v0.y) - 3), j1 = Math.min(S.H - 2, Math.ceil(v1.y) + 2);
  const lane = (i, j, r) => inMap(i, j) && isExpress(tIdx(i, j)) && S.road[tIdx(i, j)] === r && !S.over[tIdx(i, j)] && !S.bAt[tIdx(i, j)];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const t = tIdx(i, j);
    if (!isExpress(t)) continue;
    const r = S.road[t], ew = r === 2 || r === 4, m = laneMate(t);
    if (ew ? m !== 2 : m !== 1) continue;
    if ((ew ? i : j) % GANTRY_GAP !== GANTRY_GAP >> 1) continue;
    const pi = ew ? i : i + 1, pj = ew ? j + 1 : j, pr = S.road[tIdx(pi, pj)];
    const ok = ew ? lane(i - 1, j, r) && lane(i, j, r) && lane(i + 1, j, r) && lane(pi - 1, pj, pr) && lane(pi, pj, pr) && lane(pi + 1, pj, pr)
      : lane(i, j - 1, r) && lane(i, j, r) && lane(i, j + 1, r) && lane(pi, pj - 1, pr) && lane(pi, pj, pr) && lane(pi, pj + 1, pr);
    if (!ok) continue;
    // (each board faces the traffic coming at it: on the side of the beam that lane's traffic comes from)
    const side = (rr) => -(ROAD_DIRS[rr][ew ? 0 : 1]);
    out.push({ ent: 'gantry', ew, i, j, x: ew ? i + 0.5 : i + 1, y: ew ? j + 2.02 : j + 0.56, sides: [side(r), side(pr)] });
  }
  return out;
}
function z0Gantry() { return R.cam.z < 10; } // (too far out to see one)

/** The fixture above one lane can go dark independently of the other. */
function gantryLamp(e, lane) {
  return TOD.active && !murmurDarkAt(e.i + (e.ew ? 0 : lane), e.j + (e.ew ? lane : 0)) ? TOD.state.lights : 0;
}

/** A sign gantry: two galvanised steel posts on concrete footings on the verges, a box-truss beam across both
 * carriageways (two chords and the lattice between them), and a blank green board over each lane on its catwalk, with
 * two lamp hoods along its top; its shadow falls across the road down-sun; at night the lamps light the boards. */
function drawGantry(ctx, e, ox, oy, z) {
  // Seen from nearly straight above: the beam lifted a little (lift) with its shadow on the road below.
  const lift = z * 0.22, steel = '#b4bac0', steelHi = '#e2e6e9', steelDk = '#5b6168', green = '#1d6a3d', greenDk = '#134a2a', rim = '#e9efe9';
  // Along u (0..1 across both lanes) and v (thickness across the beam), mapped to the screen for either direction.
  const P = e.ew ? (u, v) => [ox + (e.i + 0.5 + v) * z, oy + (e.j - 0.04 + u * 2.08) * z - lift]
    : (u, v) => [ox + (e.i - 0.04 + u * 2.08) * z, oy + (e.j + 0.5 + v) * z - lift];
  const rect = (u0, u1, v0, v1, col, dx, dy) => { const [a, b] = P(u0, v0), [c, d] = P(u1, v1); ctx.fillStyle = col; ctx.fillRect(Math.min(a, c) + (dx || 0), Math.min(b, d) + (dy || 0), Math.abs(c - a), Math.abs(d - b)); };
  const line = (u0, v0, u1, v1, dx, dy) => { const [a, b] = P(u0, v0), [c, d] = P(u1, v1); ctx.moveTo(a + (dx || 0), b + (dy || 0)); ctx.lineTo(c + (dx || 0), d + (dy || 0)); };
  const sh = TOD.active && TOD.state && TOD.state.shadow ? TOD.state.shadow : { dx: 0.05, dy: 0.07, alpha: 0.42 };
  const sdx = (0.35 + sh.dx * 3) * lift, sdy = lift * 1.05 + sh.dy * lift, sa = Math.min(0.42, (sh.alpha || 0.4)) * 0.8;
  const N = 14; // lattice bays
  ctx.save();
  // the shadow: the chords, the lattice's broken shade, the boards
  ctx.fillStyle = `rgba(0,0,0,${sa * 0.55})`;
  rect(0, 1, -0.06, 0.06, ctx.fillStyle, sdx, sdy);
  ctx.strokeStyle = `rgba(0,0,0,${sa * 0.6})`; ctx.lineWidth = Math.max(1, z * 0.012);
  ctx.beginPath(); for (let k = 0; k < N; k++) line(k / N, -0.06, (k + 1) / N, 0.06, sdx, sdy); ctx.stroke();
  [0.25, 0.75].forEach((c, k) => { const sg = e.sides ? e.sides[k] : 1; rect(c - 0.2, c + 0.2, 0.06 * sg, 0.34 * sg, `rgba(0,0,0,${sa})`, sdx, sdy); });
  // footings and posts (square columns, lit on their top-left faces)
  for (const u of [0, 1]) {
    rect(u - 0.035, u + 0.035, -0.09, 0.09, '#8d8a84', 0, lift); // the concrete footing on the verge
    rect(u - 0.02, u + 0.02, -0.06, 0.06, steelDk, 0, lift * 0.55);
    rect(u - 0.028, u + 0.028, -0.075, 0.075, steelDk);
    rect(u - 0.028, u + 0.012, -0.075, 0.06, steel);
    rect(u - 0.028, u - 0.012, -0.075, 0.075, steelHi);
  }
  // the box truss: two chords, the lattice between, a cross tie at each bay
  rect(0, 1, -0.065, 0.065, 'rgba(40,44,50,0.35)');
  ctx.strokeStyle = steelDk; ctx.lineWidth = Math.max(1, z * 0.016); ctx.lineCap = 'round';
  ctx.beginPath(); for (let k = 0; k < N; k++) { line(k / N, -0.055, (k + 0.5) / N, 0.055); line((k + 0.5) / N, 0.055, (k + 1) / N, -0.055); } ctx.stroke();
  ctx.strokeStyle = steel; ctx.lineWidth = Math.max(0.7, z * 0.009);
  ctx.beginPath(); for (let k = 0; k < N; k++) { line(k / N, -0.055, (k + 0.5) / N, 0.055); line((k + 0.5) / N, 0.055, (k + 1) / N, -0.055); } ctx.stroke();
  ctx.strokeStyle = steelDk; ctx.lineWidth = Math.max(0.8, z * 0.012);
  ctx.beginPath(); for (let k = 0; k <= N; k++) line(k / N, -0.06, k / N, 0.06); ctx.stroke();
  for (const v of [-0.075, 0.045]) { rect(0, 1, v, v + 0.03, steelDk); rect(0, 1, v, v + 0.018, steel); rect(0, 1, v, v + 0.007, steelHi); }
  [0.25, 0.75].forEach((c, k) => { // the boards, each on its lane's oncoming side of the beam
    const sg = e.sides ? e.sides[k] : 1, V = (a) => a * sg;
    rect(c - 0.205, c + 0.205, V(0.055), V(0.085), '#6f767d'); // the catwalk grating along the beam
    ctx.fillStyle = 'rgba(30,34,38,0.6)'; ctx.beginPath(); for (let q = 0; q < 10; q++) line(c - 0.2 + q * 0.04, V(0.058), c - 0.2 + q * 0.04, V(0.082)); ctx.strokeStyle = 'rgba(30,34,38,0.6)'; ctx.lineWidth = Math.max(0.5, z * 0.006); ctx.stroke();
    rect(c - 0.2, c + 0.2, V(0.085), V(0.345), rim);
    const [a, b] = P(c - 0.19, V(0.095)), [cc, d] = P(c + 0.19, V(0.335));
    const gr = ctx.createLinearGradient(a, b, cc, d); gr.addColorStop(0, '#24804a'); gr.addColorStop(0.55, green); gr.addColorStop(1, greenDk);
    rect(c - 0.19, c + 0.19, V(0.095), V(0.335), gr);
    rect(c - 0.19, c + 0.19, V(0.095), V(0.11), 'rgba(0,0,0,0.25)'); // the catwalk's shade on the board's top
    for (const q of [-0.1, 0.1]) { rect(c + q - 0.025, c + q + 0.025, V(0.082), V(0.11), '#3d4248'); rect(c + q - 0.02, c + q + 0.012, V(0.085), V(0.1), '#8a9198'); } // lamp hoods
    const on = gantryLamp(e, k);
    if (on > 0.02) {
      ctx.globalAlpha = on * 0.55; rect(c - 0.19, c + 0.19, V(0.11), V(0.335), 'rgba(255,246,214,0.55)');
      ctx.globalAlpha = on; for (const q of [-0.1, 0.1]) rect(c + q - 0.018, c + q + 0.01, V(0.1), V(0.112), '#fff6d8');
      ctx.globalAlpha = 1;
    }
  });
  ctx.restore();
}

/** A small arrow glyph pointing along angle a (for sketched and planned Express lanes). */
function drawArrowGlyph(ctx, cx, cy, s, a, color) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, 0); ctx.lineTo(-s * 0.1, -s * 0.4); ctx.lineTo(-s * 0.1, -s * 0.15); ctx.lineTo(-s * 0.5, -s * 0.15);
  ctx.lineTo(-s * 0.5, s * 0.15); ctx.lineTo(-s * 0.1, s * 0.15); ctx.lineTo(-s * 0.1, s * 0.4); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Roads marked for asphalt (amber) or as Express lanes (blue-white), and worn surfaces due for resurfacing (red outline). */
function drawPaveMarks(ctx, ox, oy, z, inView) {
  const pulse = 0.75 + 0.25 * Math.sin(R.time * 3);
  ctx.lineWidth = Math.max(1.5, z * 0.05);
  for (let t = 0; t < S.W * S.H; t++) {
    if (!(S.road[t] ? wayOwner(t) === ME : planBy(t, ME))) continue;
    const worn = S.road[t] && S.pave[t] >= 2 && S.wear[t] >= REPAVE_AT;
    if (!S.paveMark[t] && !worn) continue;
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z;
    if (S.paveMark[t]) {
      const done = S.pave[t] >= paveWant(t), xp = S.paveMark[t] === 2;
      ctx.fillStyle = xp ? (done ? 'rgba(150,210,255,0.14)' : 'rgba(150,210,255,0.3)') : done ? 'rgba(255,196,70,0.16)' : 'rgba(255,196,70,0.34)';
      ctx.fillRect(x + z * 0.08, y + z * 0.08, z * 0.84, z * 0.84);
      ctx.strokeStyle = xp ? `rgba(150,210,255,${0.7 * pulse})` : `rgba(255,196,70,${0.7 * pulse})`;
      ctx.strokeRect(x + z * 0.08, y + z * 0.08, z * 0.84, z * 0.84);
    }
    if (worn) {
      ctx.strokeStyle = `rgba(255,80,60,${0.9 * pulse})`;
      ctx.strokeRect(x + z * 0.18, y + z * 0.18, z * 0.64, z * 0.64);
    }
  }
}

/** Worn asphalt: it fades grey, cracks, and finally breaks into potholes. */
function drawWear(ctx, i, j, x, y, w, nb, band) {
  const c = TP / 2, h = (k) => hash2(i * 7 + k, j * 13 - k, 90);
  // Keep the marks on the road: inside the centre square and the arms that join neighbours.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + c - w / 2, y + c - w / 2, w, w);
  if (nb[0]) ctx.rect(x + c - w / 2, y, w, c);
  if (nb[1]) ctx.rect(x + c, y + c - w / 2, c, w);
  if (nb[2]) ctx.rect(x + c - w / 2, y + c, w, c);
  if (nb[3]) ctx.rect(x, y + c - w / 2, c, w);
  ctx.clip();
  ctx.fillStyle = `rgba(170,165,155,${0.07 * band})`;
  ctx.fillRect(x, y, TP, TP);
  ctx.strokeStyle = 'rgba(8,8,10,0.75)';
  ctx.lineWidth = 0.7;
  ctx.lineCap = 'round';
  for (let k = 0; k < band + 1; k++) {
    let px = x + c + (h(k) - 0.5) * w, py = y + c + (h(k + 9) - 0.5) * w;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let s = 0; s < 3; s++) { px += (h(k * 5 + s) - 0.5) * 9; py += (h(k * 5 + s + 20) - 0.5) * 9; ctx.lineTo(px, py); }
    ctx.stroke();
  }
  if (band >= 3) {
    for (let k = 0; k < 2; k++) {
      const px = x + c + (h(40 + k) - 0.5) * w * 0.7, py = y + c + (h(50 + k) - 0.5) * w * 0.7, r = 1.4 + h(60 + k) * 1.4;
      ctx.fillStyle = 'rgba(150,140,125,0.55)';
      ctx.beginPath(); ctx.ellipse(px + 0.4, py + 0.5, r + 0.6, (r + 0.6) * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0b0b0d';
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/** One-way paths carry an arrow showing which way traffic flows: painted on the surface like a road marking (on an
 * Express lane, every other tile, as a motorway's are spaced out). */
function drawRoadArrow(ctx, t, x, y) {
  const c = TP / 2, r = S.road[t];
  if (r >= 2) {
    const a = Math.atan2(ROAD_DIRS[r][1], ROAD_DIRS[r][0]);
    if (ART.oneway) { drawArt(ctx, ART.oneway, x + c, y + c, TP * 0.6, a); return; }
    const xp = S.pave[t] === 3;
    if (xp && ((t % S.W) + ((t / S.W) | 0)) % 2) return;
    const concrete = (S.pave[t] || 1) === 1, L = xp ? 1.25 : 1;
    ctx.save();
    ctx.translate(x + c, y + c);
    ctx.rotate(a);
    ctx.scale(L, L);
    const shape = () => { ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(1.5, -3.6); ctx.lineTo(1.5, -1.1); ctx.lineTo(-7, -1.1); ctx.lineTo(-7, 1.1); ctx.lineTo(1.5, 1.1); ctx.lineTo(1.5, 3.6); ctx.closePath(); };
    shape(); ctx.lineJoin = 'round';
    ctx.strokeStyle = concrete ? 'rgba(40,42,48,0.55)' : 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke(); // (a dark edge, so it reads on pale concrete)
    ctx.fillStyle = concrete ? 'rgba(250,246,232,0.95)' : 'rgba(238,236,226,0.82)'; ctx.fill();
    // worn paint: a few flecks where the tyres have scuffed it
    ctx.fillStyle = concrete ? 'rgba(160,162,166,0.5)' : 'rgba(40,42,46,0.45)';
    for (let k = 0; k < 3; k++) ctx.fillRect(-6 + hash2(t, k, 7711) * 11, -0.8 + hash2(k, t, 7712) * 1.4, 0.6, 0.5);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ bridges */

const ARM_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W

/** Is tile t a bridge: a road or railway out over water or a canyon? */
function onBridge(t) { return bridgeable(t) && (S.road[t] > 0 || (!!S.rail && S.rail[t] > 0)); }

/** Which sides (N E S W) bridge tile t carries on to: more bridge, or a landing on the shore. */
function bridgeArms(i, j, t) {
  return ARM_DIRS.map(([di, dj]) => {
    if (!inMap(i + di, j + dj)) return false;
    const u = tIdx(i + di, j + dj);
    return (S.road[t] > 0 && S.road[u] > 0 && canStep(t, u)) || (!!S.rail && railStep(t, u));
  });
}

/**
 * The level a bridge's deck runs at. A bridge holds one height all the way across: that of the
 * highest clifftop it lands on (where the other end lands lower, its last stretch ramps down to
 * it). Worked out once per span and kept until roads or rail change.
 */
function deckLevel(t) {
  const ver = (S.roadVer || 0) + '/' + (S.railVer || 0);
  if (!R.deck || R.deck.ver !== ver || R.deck.of !== S) R.deck = { ver, of: S, at: new Map() };
  const hit = R.deck.at.get(t);
  if (hit !== undefined) return hit;
  const W = S.W, q = [t], seen = new Set(q);
  let top = -1, rim = 0;
  for (let h = 0; h < q.length && h < 600; h++) {
    const a = q[h], i = a % W, j = (a / W) | 0, arms = bridgeArms(i, j, a);
    ARM_DIRS.forEach(([di, dj], k) => {
      if (!inMap(i + di, j + dj)) return;
      const u = tIdx(i + di, j + dj);
      if (S.terrain[u] === T_GROUND) { rim = Math.max(rim, S.elev[u]); if (arms[k]) top = Math.max(top, S.elev[u]); }
      else if (arms[k] && onBridge(u) && !seen.has(u)) { seen.add(u); q.push(u); }
    });
  }
  const lv = top >= 0 ? top : rim;
  for (const a of q) R.deck.at.set(a, lv);
  return lv;
}

/**
 * The bridge art piece for tile (i, j) with these arms: 'ew' or 'ns' along a straight run, 'end-<side>'
 * where it meets land on that side, 'ramp-<side>' where that land is lower than the deck. Null at a
 * corner or junction.
 */
function bridgePiece(i, j, arms, lv) {
  const ew = arms[1] || arms[3], ns = arms[0] || arms[2];
  if (ew && ns) return null;
  const sides = ew ? [[3, -1, 0, 'w'], [1, 1, 0, 'e']] : [[0, 0, -1, 'n'], [2, 0, 1, 's']];
  const land = sides.filter(([k, di, dj]) => arms[k] && inMap(i + di, j + dj) && S.terrain[tIdx(i + di, j + dj)] === T_GROUND);
  if (land.length === 1) {
    const [, di, dj, side] = land[0];
    return (S.elev[tIdx(i + di, j + dj)] < lv ? 'ramp-' : 'end-') + side;
  }
  return ew || !ns ? 'ew' : 'ns';
}

/**
 * A bridge tile, lit like the cliffs (from the top-left): a level deck at clifftop height with
 * railings on both edges, the deck slab and its girders showing along the south side, and the
 * bridge's shadow far below on a canyon floor (or close by on water). A rail bridge carries
 * ballast for the track. Where the deck meets a lower clifftop it ramps down onto it. Piers,
 * towers and cables reach out past the tile, so drawBridgeRigging draws those every frame.
 */
function drawBridge(ctx, i, j, x, y, t, rail) {
  const c = TP / 2, deep = S.terrain[t] === T_CHASM, arms = bridgeArms(i, j, t);
  if (!arms.some(Boolean)) arms[1] = arms[3] = true; // a lone stub lies east-west
  const hw = rail ? 10 : 9, asphalt = !rail && S.pave[t] === 2, lv = deckLevel(t);
  const rects = (w, ox, oy) => {
    const out = [[x + c - w + ox, y + c - w + oy, 2 * w, 2 * w]];
    if (arms[0]) out.push([x + c - w + ox, y + oy, 2 * w, c]);
    if (arms[1]) out.push([x + c + ox, y + c - w + oy, c, 2 * w]);
    if (arms[2]) out.push([x + c - w + ox, y + c + oy, 2 * w, c]);
    if (arms[3]) out.push([x + ox, y + c - w + oy, c, 2 * w]);
    return out;
  };
  const fill = (style, list) => { ctx.fillStyle = style; for (const r of list) ctx.fillRect(r[0], r[1], r[2], r[3]); };
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
  // Shadow: soft and far off to the south-east on a canyon floor, close by on water.
  if (deep) { fill('rgba(0,0,0,0.22)', rects(hw + 3, 8, 16)); fill('rgba(0,0,0,0.22)', rects(hw, 8, 16)); }
  else fill('rgba(0,18,28,0.4)', rects(hw + 1, 2, 5));
  // The bridge art, for straight runs and their ends (corners and junctions are drawn).
  const piece = bridgePiece(i, j, arms, lv), bart = piece && ART[(rail ? 'railbridge-' : deep ? 'skybridge-' : 'bridge-') + piece];
  if (bart) { ctx.drawImage(artMip(bart, TP * (ctx.hdScale || 1) * (R.drawScale || 1)), x, y, TP, TP); ctx.restore(); return; }
  // The south face, where the deck's south edge is open: slab edge, then the girders.
  const y0 = y + c + hw, spans = [];
  if (!arms[2]) spans.push([arms[3] ? x : x + c - hw, arms[1] ? x + TP : x + c + hw]);
  else { if (arms[3]) spans.push([x, x + c - hw]); if (arms[1]) spans.push([x + c + hw, x + TP]); }
  for (const [a, b] of spans) {
    ctx.fillStyle = rail ? '#6f655c' : '#8f969d'; ctx.fillRect(a, y0, b - a, 3);              // slab edge
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(a, y0, b - a, 1);
    const gh = deep ? y + TP - (y0 + 3) : 3;
    ctx.fillStyle = '#272c32'; ctx.fillRect(a, y0 + 3, b - a, gh);                          // girders
    if (deep) {
      // A Warren truss: chords top and bottom, diagonals between.
      ctx.strokeStyle = '#6a737d'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a, y0 + 3.5); ctx.lineTo(b, y0 + 3.5);
      ctx.moveTo(a, y + TP - 0.5); ctx.lineTo(b, y + TP - 0.5);
      for (let px = Math.ceil((a - x) / 4) * 4 + x; px < b; px += 4) {
        const up = ((px - x) / 4) % 2 === 0;
        ctx.moveTo(px, up ? y0 + 3.5 : y + TP - 0.5); ctx.lineTo(Math.min(b, px + 4), up ? y + TP - 0.5 : y0 + 3.5);
      }
      ctx.stroke();
    }
  }
  // Girders under the deck show along its sides (more on the shaded east side), then the deck.
  fill('#2a2f35', rects(hw + 1.5, 0.8, 0));
  // A north-south deck shows its truss down the shaded east side and a lit edge on the west.
  if (arms[0] || arms[2]) {
    const a = arms[0] ? y : y + c - hw, b = arms[2] ? y + TP : y + c + hw, ex = x + c + hw;
    ctx.fillStyle = '#23272c'; ctx.fillRect(ex, a, deep ? 5 : 3, b - a);
    if (deep) {
      ctx.strokeStyle = '#5f6872'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ex + 4.5, a); ctx.lineTo(ex + 4.5, b);
      for (let py = Math.ceil((a - y) / 4) * 4 + y; py < b; py += 4) { const up = ((py - y) / 4) % 2 === 0; ctx.moveTo(up ? ex : ex + 4.5, py); ctx.lineTo(up ? ex + 4.5 : ex, Math.min(b, py + 4)); }
      ctx.stroke();
    }
    ctx.fillStyle = '#8f969d'; ctx.fillRect(x + c - hw - 1.5, a, 1.5, b - a);
  }
  fill(rail ? '#5b5047' : asphalt ? '#34373e' : '#a3a9ae', rects(hw, 0, 0));
  if (rail) {
    // Ballast: gravel for the sleepers to sit in.
    for (let k = 0; k < 14; k++) {
      const gx = x + hash2(i * 9 + k, j, 301) * TP, gy = y + hash2(i, j * 9 + k, 302) * TP;
      ctx.fillStyle = k % 2 ? 'rgba(0,0,0,0.25)' : 'rgba(255,235,210,0.14)';
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  } else {
    // Deck plates with seams, and expansion joints where one span meets the next.
    ctx.fillStyle = asphalt ? 'rgba(255,255,255,0.07)' : 'rgba(40,46,52,0.3)';
    const along = arms[1] || arms[3];
    for (let k = 4; k < TP; k += 8) { if (along) ctx.fillRect(x + k, y + c - hw, 1, 2 * hw); else ctx.fillRect(x + c - hw, y + k, 2 * hw, 1); }
    ctx.fillStyle = 'rgba(20,22,26,0.55)';
    if (arms[1]) ctx.fillRect(x + TP - 1, y + c - hw, 1, 2 * hw);
    if (arms[2]) ctx.fillRect(x + c - hw, y + TP - 1, 2 * hw, 1);
    if (asphalt) {
      ctx.fillStyle = 'rgba(240,210,110,0.55)';
      if (arms[1] || arms[3]) for (let k = 2; k < TP; k += 8) if ((arms[3] || k >= c) && (arms[1] || k <= c)) ctx.fillRect(x + k, y + c - 0.5, 4, 1);
      if (arms[0] || arms[2]) for (let k = 2; k < TP; k += 8) if ((arms[0] || k >= c) && (arms[2] || k <= c)) ctx.fillRect(x + c - 0.5, y + k, 1, 4);
    }
  }
  // Lit north and west edges of the deck.
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  for (const r of rects(hw, 0, 0)) { if (r[2] > r[3] || r[2] === r[3]) ctx.fillRect(r[0], r[1], r[2], 1); if (r[3] >= r[2]) ctx.fillRect(r[0], r[1], 1, r[3]); }
  // A lower clifftop: the deck's last stretch ramps down onto it.
  ARM_DIRS.forEach(([di, dj], k) => {
    if (!arms[k] || !inMap(i + di, j + dj)) return;
    const u = tIdx(i + di, j + dj);
    if (S.terrain[u] !== T_GROUND || S.elev[u] >= lv) return;
    const ex = x + c + di * c, ey = y + c + dj * c;
    const g = ctx.createLinearGradient(x + c, y + c, ex, ey);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.18 + 0.1 * Math.min(3, lv - S.elev[u])})`);
    ctx.fillStyle = g;
    if (di) ctx.fillRect(Math.min(x + c, ex), y + c - hw, c, 2 * hw); else ctx.fillRect(x + c - hw, Math.min(y + c, ey), 2 * hw, c);
    ctx.fillStyle = 'rgba(255,240,210,0.28)'; // grooves across the ramp
    for (let s = 4; s < c; s += 4) { if (di) ctx.fillRect(x + c + di * s, y + c - hw + 1, 1, 2 * hw - 2); else ctx.fillRect(x + c - hw + 1, y + c + dj * s, 2 * hw - 2, 1); }
  });
  // Railings along the open edges: posts with a rail on top, standing up off the deck.
  const segs = [];
  const H = (y1, a, b) => segs.push([0, y1, a, b]), V = (x1, a, b) => segs.push([1, x1, a, b]);
  if (arms[0]) { V(x + c - hw, y, y + c - hw); V(x + c + hw, y, y + c - hw); }
  if (arms[2]) { V(x + c - hw, y + c + hw, y + TP); V(x + c + hw, y + c + hw, y + TP); }
  if (arms[1]) { H(y + c - hw, x + c + hw, x + TP); H(y + c + hw, x + c + hw, x + TP); }
  if (arms[3]) { H(y + c - hw, x, x + c - hw); H(y + c + hw, x, x + c - hw); }
  if (!arms[0]) H(y + c - hw, x + c - hw, x + c + hw);
  if (!arms[2]) H(y + c + hw, x + c - hw, x + c + hw);
  if (!arms[3]) V(x + c - hw, y + c - hw, y + c + hw);
  if (!arms[1]) V(x + c + hw, y + c - hw, y + c + hw);
  const railC = rail ? '#c4c0b8' : '#dfe3e8', lift = 2.5;
  for (const [vert, p, a, b] of segs) {
    if (b - a < 0.5) continue;
    if (!vert) {
      const yy = p + (p < y + c ? 1 : -1);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(a, yy + 0.5, b - a, 1);          // its shadow on the deck
      ctx.fillStyle = '#7d858e';
      for (let px = Math.ceil((a - x) / 4) * 4 + x; px <= b; px += 4) ctx.fillRect(px - 0.5, yy - lift, 1, lift + 0.5); // posts
      ctx.fillStyle = railC; ctx.fillRect(a, yy - lift - 0.5, b - a, 1.3);               // top rail
    } else {
      const xx = p + (p < x + c ? 1 : -1.5);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(xx + 1, a + 1, 1, b - a);
      ctx.fillStyle = '#7d858e';
      for (let py = Math.ceil((a - y) / 4) * 4 + y; py <= b; py += 4) ctx.fillRect(xx - 0.5, py - lift, 1.5, lift + 0.5);
      ctx.fillStyle = railC; ctx.fillRect(xx, a - lift, 1.3, b - a);
    }
  }
  ctx.restore();
}

/**
 * A Viaduct's deck from abutment a to abutment b (tile coords), drawn level at the higher end's
 * height: its shadow far down on the ground below, concrete piers standing on that ground every
 * other tile, the deck slab and girders (the south face of an east-west deck, the shaded east side
 * of a north-south one), the road (or ballast and rails, with track on both ends), railings, and a
 * ramp down at a lower end. frac < 1: still going up, built out that far from a.
 */
function drawViaductDeck(ctx, ox, oy, z, a, b, frac, building) {
  if (ART['skybridge-ew']) { drawViaductDeckArt(ctx, ox, oy, z, a, b, frac, building); return; }
  const u = z / TP, W = S.W;
  const ta = tIdx(a.x, a.y), tb = tIdx(b.x, b.y);
  const ew = a.y === b.y, n = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  const di = Math.sign(b.x - a.x), dj = Math.sign(b.y - a.y);
  const top = Math.max(S.elev[ta], S.elev[tb]);
  let floor = top;
  for (let k = 1; k < n; k++) { const t = tIdx(a.x + di * k, a.y + dj * k); floor = Math.min(floor, S.terrain[t] === T_GROUND ? S.elev[t] : 0); }
  const drop = Math.max(1, top - floor), h = clamp(drop * 0.3, 0.3, 1.5) * z; // how high the deck stands, on screen
  const rail = !!(S.rail && S.rail[ta] && S.rail[tb]);
  const hw = (rail ? 10 : 9) * u;
  // The deck as a screen rectangle from the middle of one abutment to (frac of the way to) the other.
  const ax = ox + (a.x + 0.5) * z, ay = oy + (a.y + 0.5) * z;
  const len = n * z * frac, ex = ax + di * len, ey = ay + dj * len;
  const x0 = Math.min(ax, ex) - (ew ? 0 : hw), x1 = Math.max(ax, ex) + (ew ? 0 : hw);
  const y0 = Math.min(ay, ey) - (ew ? hw : 0), y1 = Math.max(ay, ey) + (ew ? hw : 0);
  if (x1 < -z * 2 || y1 < -z * 2 || x0 > R.w + z * 2 || y0 > R.h + z * 3) return;
  // Shadow, down on the ground below: further off the higher the deck.
  ctx.fillStyle = 'rgba(15,8,4,0.26)';
  ctx.fillRect(x0 + h * 0.35, y0 + h * 0.6, x1 - x0, y1 - y0);
  // Piers: tapered concrete columns down to a footing on the ground, every other tile.
  for (let k = 1; k < n; k++) {
    if (n > 3 && k % 2 === 0 && k !== n - 1) continue;
    if (k > n * frac) break;
    const px = ax + di * k * z, py = ay + dj * k * z;
    const footY = py + (ew ? hw : 0) + h;
    const wTop = (ew ? 7 : 5) * u, wBot = wTop * 1.35;
    const g = ctx.createLinearGradient(px - wBot, 0, px + wBot, 0);
    g.addColorStop(0, '#d5cfc4'); g.addColorStop(0.45, '#b3ada3'); g.addColorStop(1, '#6f6a62');
    ctx.fillStyle = 'rgba(15,8,4,0.3)';
    ctx.beginPath(); ctx.ellipse(px + wBot * 0.4, footY + 1.5 * u, wBot * 1.3, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px - wTop, py + (ew ? hw : 0)); ctx.lineTo(px + wTop, py + (ew ? hw : 0));
    ctx.lineTo(px + wBot, footY); ctx.lineTo(px - wBot, footY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let s = 1; s < 4; s++) ctx.fillRect(px - wTop - (wBot - wTop) * s / 4, py + (ew ? hw : 0) + (footY - py - (ew ? hw : 0)) * s / 4, 2 * (wTop + (wBot - wTop) * s / 4), 1);
  }
  // Girders: the south face of an east-west deck (slab edge, then a truss); the shaded east side
  // of a north-south one.
  if (ew) {
    ctx.fillStyle = rail ? '#6f655c' : '#8f969d'; ctx.fillRect(x0, y1, x1 - x0, 3 * u);
    ctx.fillStyle = '#272c32'; ctx.fillRect(x0, y1 + 3 * u, x1 - x0, 6 * u);
    ctx.strokeStyle = '#6a737d'; ctx.lineWidth = Math.max(1, u);
    ctx.beginPath();
    for (let x = x0, up = true; x < x1; x += 5 * u, up = !up) { ctx.moveTo(x, up ? y1 + 3.5 * u : y1 + 8.5 * u); ctx.lineTo(Math.min(x1, x + 5 * u), up ? y1 + 8.5 * u : y1 + 3.5 * u); }
    ctx.stroke();
  } else {
    ctx.fillStyle = '#23272c'; ctx.fillRect(x1, y0, 5 * u, y1 - y0);
    ctx.fillStyle = '#8f969d'; ctx.fillRect(x0 - 1.5 * u, y0, 1.5 * u, y1 - y0);
  }
  // The deck: road, or ballast with the track on it.
  ctx.fillStyle = rail ? '#5b5047' : '#a3a9ae';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  if (ew) ctx.fillRect(x0, y0, x1 - x0, 1); else ctx.fillRect(x0, y0, 1, y1 - y0);
  ctx.fillStyle = 'rgba(20,22,26,0.4)'; // expansion joints at each tile
  for (let k = 1; k < n * frac; k++) { const jx = ax + di * k * z - di * z / 2, jy = ay + dj * k * z - dj * z / 2; if (ew) ctx.fillRect(jx, y0, 1, y1 - y0); else ctx.fillRect(x0, jy, x1 - x0, 1); }
  if (rail) {
    ctx.fillStyle = '#33271e';
    for (let s = 0; s < len; s += 8 * u) { const sx = ax + di * s, sy = ay + dj * s; if (ew) ctx.fillRect(sx - 2 * u, ay - 9 * u, 4 * u, 18 * u); else ctx.fillRect(ax - 9 * u, sy - 2 * u, 18 * u, 4 * u); }
    ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = Math.max(1, 2 * u);
    ctx.beginPath();
    for (const off of [-5.5, 5.5]) { if (ew) { ctx.moveTo(ax, ay + off * u); ctx.lineTo(ex, ay + off * u); } else { ctx.moveTo(ax + off * u, ay); ctx.lineTo(ax + off * u, ey); } }
    ctx.stroke();
  }
  // A lower end: the last half-tile ramps down onto it.
  for (const [p, q] of [[a, b], [b, a]]) {
    const d = top - S.elev[tIdx(p.x, p.y)];
    if (d <= 0 || (p === b && frac < 1)) continue;
    const sx = ox + (p.x + 0.5) * z, sy = oy + (p.y + 0.5) * z, qx = Math.sign(q.x - p.x), qy = Math.sign(q.y - p.y);
    const g = ctx.createLinearGradient(sx + qx * z, sy + qy * z, sx, sy);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.15 + 0.1 * d})`);
    ctx.fillStyle = g;
    if (ew) ctx.fillRect(Math.min(sx, sx + qx * z), y0, z, y1 - y0); else ctx.fillRect(x0, Math.min(sy, sy + qy * z), x1 - x0, z);
  }
  // Railings: posts and a top rail along both edges.
  for (const side of [-1, 1]) {
    const rx = ew ? null : (side < 0 ? x0 + 1 * u : x1 - 2.3 * u), ry = ew ? (side < 0 ? y0 + 1 * u : y1 - 1 * u) : null;
    ctx.fillStyle = '#7d858e';
    for (let s = 0; s <= len; s += 4 * u) { const sx = ax + di * s, sy = ay + dj * s; if (ew) ctx.fillRect(sx - 0.5 * u, ry - 2.5 * u, 1 * u, 3 * u); else ctx.fillRect(rx, sy - 2.5 * u, 1.3 * u, 3 * u); }
    ctx.fillStyle = rail ? '#c4c0b8' : '#dfe3e8';
    if (ew) ctx.fillRect(x0, ry - 3 * u, x1 - x0, 1.3 * u); else ctx.fillRect(rx, y0 - 2.5 * u, 1.3 * u, y1 - y0);
  }
  // Still going up: the rest of the span marked out.
  if (building && frac < 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, 1.5 * u);
    ctx.setLineDash([5 * u, 4 * u]);
    const bx = ox + (b.x + 0.5) * z, by = oy + (b.y + 0.5) * z;
    if (ew) ctx.strokeRect(Math.min(ex, bx), ay - hw, Math.abs(bx - ex), 2 * hw); else ctx.strokeRect(ax - hw, Math.min(ey, by), 2 * hw, Math.abs(by - ey));
    ctx.setLineDash([]);
  }
}

/**
 * A Viaduct's deck from the Sky bridge art (or the rail bridge's, with track on both ends): its
 * shadow down below, piers on the ground every other tile (stretched to the drop), the deck tiles
 * (an abutment piece at each end, or a ramp where that end is lower), the track if any, and on spans
 * of four tiles or more, suspension towers by each end with cables between them.
 */
function drawViaductDeckArt(ctx, ox, oy, z, a, b, frac, building) {
  const ta = tIdx(a.x, a.y), tb = tIdx(b.x, b.y), ew = a.y === b.y;
  const n = Math.abs(b.x - a.x) + Math.abs(b.y - a.y), di = Math.sign(b.x - a.x), dj = Math.sign(b.y - a.y);
  const top = Math.max(S.elev[ta], S.elev[tb]);
  let floor = top;
  for (let k = 1; k < n; k++) { const t = tIdx(a.x + di * k, a.y + dj * k); floor = Math.min(floor, S.terrain[t] === T_GROUND ? S.elev[t] : 0); }
  const h = clamp(Math.max(1, top - floor) * 0.3, 0.3, 1.5) * z;
  const rail = !!(S.rail && S.rail[ta] && S.rail[tb]), style = rail ? 'railbridge-' : 'skybridge-';
  const built = Math.min(n - 1, Math.max(0, Math.ceil(n * frac - 0.5)));
  const X = (k) => ox + (a.x + di * k) * z, Y = (k) => oy + (a.y + dj * k) * z;
  const x0 = Math.min(X(1), X(n - 1)), y0 = Math.min(Y(1), Y(n - 1));
  if (x0 > R.w + 2 * z || y0 > R.h + 3 * z || Math.max(X(1), X(n - 1)) < -2 * z || Math.max(Y(1), Y(n - 1)) < -3 * z) return;
  const sideA = ew ? (di > 0 ? 'w' : 'e') : (dj > 0 ? 'n' : 's'), sideB = ew ? (di > 0 ? 'e' : 'w') : (dj > 0 ? 's' : 'n');
  const piece = (k) => {
    if (n - 1 > 1 && k === 1) return (S.elev[ta] < top ? 'ramp-' : 'end-') + sideA;
    if (n - 1 > 1 && k === n - 1) return (S.elev[tb] < top ? 'ramp-' : 'end-') + sideB;
    return ew ? 'ew' : 'ns';
  };
  // Shadow, down on the ground below.
  ctx.fillStyle = 'rgba(15,8,4,0.26)';
  for (let k = 1; k <= built; k++) ctx.fillRect(X(k) + h * 0.35 + (ew ? 0 : z * 0.22), Y(k) + h * 0.6 + (ew ? z * 0.22 : 0), ew ? z : z * 0.56, ew ? z * 0.56 : z);
  // Piers under an east–west deck, stretched down to the ground.
  const pier = ART[style + 'pier'];
  if (ew && pier) {
    withTod(ctx, pier, (v) => {
      const img = artMip(v, z * (R.drawScale || 1));
      for (let k = 1; k <= built; k++) {
        if (n > 3 && k % 2 === 0 && k !== n - 1) continue;
        ctx.drawImage(img, 0, img.height * 0.25, img.width, img.height * 0.75, X(k), Y(k) + z, z, Math.min(1.6 * z, h + 0.35 * z));
      }
    });
  }
  for (let k = 1; k <= built; k++) {
    const art = ART[style + piece(k)] || ART[style + (ew ? 'ew' : 'ns')];
    if (art) withTod(ctx, art, (v) => ctx.drawImage(artMip(v, z * (R.drawScale || 1)), X(k), Y(k), z, z));
    if (rail && ART['rail-straight']) {
      ctx.save(); ctx.translate(X(k) + z / 2, Y(k) + z / 2); if (!ew) ctx.rotate(Math.PI / 2);
      withTod(ctx, ART['rail-straight'], (v) => ctx.drawImage(artMip(v, z * (R.drawScale || 1)), -z / 2, -z / 2, z, z));
      drawTrackPower(ctx, -z / 2, -z / 2, z, null, -1); // (the guideway and the catenary's shadow: electrified track)
      ctx.restore();
    }
  }
  // The deck's power rail lit like the track's (drawRailPower): its core, the owner's halo at dusk and night, current.
  if (rail && built > 0) {
    const on = TOD.active ? TOD.state.lights || 0 : 0, col = railPowerColor(wayOwner(ta));
    const sx = X(1) + z / 2, sy = Y(1) + z / 2, ex = X(built) + z / 2 + (ew ? di * z / 2 : 0), ey = Y(built) + z / 2 + (ew ? 0 : dj * z / 2);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx - (ew ? di * z / 2 : 0), sy - (ew ? 0 : dj * z / 2)); ctx.lineTo(ex, ey);
    if (on > 0.02 && gfx().night) { ctx.strokeStyle = col; ctx.globalAlpha = on * 0.14; ctx.lineWidth = z * 0.42; ctx.stroke(); ctx.globalAlpha = on * 0.3; ctx.lineWidth = z * 0.16; ctx.stroke(); }
    ctx.strokeStyle = '#c8f6ff'; ctx.globalAlpha = 0.1 + 0.8 * on; ctx.lineWidth = Math.max(1.2, z * 0.045); ctx.stroke();
    ctx.restore();
  }
  // Suspension towers by each end, cables between them, on spans of four deck tiles or more.
  if (built === n - 1 && n - 1 >= 4 && !rail && ART['skybridge-tower']) {
    const t1 = { x: X(2) + z / 2, y: Y(2) + z / 2, di: ew ? -1 : 0, dj: ew ? 0 : -1, L: n - 3, landed: true };
    const t2 = { x: X(n - 2) + z / 2, y: Y(n - 2) + z / 2, di: ew ? 1 : 0, dj: ew ? 0 : 1, L: n - 3, landed: true };
    if (!ew || di > 0) drawTowerArt(ctx, [t1, t2].sort((p, q) => p.y - q.y), z);
    else drawTowerArt(ctx, [{ ...t2, di: -1 }, { ...t1, di: 1 }], z);
  }
  // Still going up: the rest of the span marked out.
  if (building && built < n - 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, z * 0.05);
    ctx.setLineDash([z * 0.15, z * 0.12]);
    const k0 = built + 1, xa = Math.min(X(k0), X(n - 1)), ya = Math.min(Y(k0), Y(n - 1));
    if (ew) ctx.strokeRect(xa, Y(1) + z * 0.22, Math.abs(X(n - 1) - X(k0)) + z, z * 0.56); else ctx.strokeRect(X(1) + z * 0.22, ya, z * 0.56, Math.abs(Y(n - 1) - Y(k0)) + z);
    ctx.setLineDash([]);
  }
}

/** Every Viaduct's deck: each built pair once, and those still going up as far as they've got. */
function drawViaducts(ctx, ox, oy, z) {
  for (const b of S.buildings) {
    if (b.dead || b.type !== 'viaduct' || b.far) continue;
    if (b.link) { const o = getE(b.link); if (o && !o.dead) drawViaductDeck(ctx, ox, oy, z, b, o, 1, false); continue; }
    if (b.viaTo >= 0) drawViaductDeck(ctx, ox, oy, z, b, { x: b.viaTo % S.W, y: (b.viaTo / S.W) | 0 }, b.built ? 1 : Math.max(0.04, b.progress), !b.built);
  }
}

/**
 * Pipelines: a steel pipe along the tile centres, joined to the pipe and buildings beside it, raised
 * on posts where it crosses a road or track. Crude (brown) and Fuel (pink) pulse along a line that moved
 * some in the last couple of seconds. In Paths (Pipes), Oil Pumps are ringed: green when piped to a Refinery,
 * orange when not; and what burns Fuel is ringed pink when it's piped to some. Drawn every frame over the
 * map, under buildings and bots.
 */
const PIPE_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function pipeSegments(has, inView, ox, oy, z, endsToo) {
  const segs = [], posts = [], caps = [];
  for (let t = 0; t < S.W * S.H; t++) {
    const own = has(t);
    if (!own) continue;
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const cx = ox + (i + 0.5) * z, cy = oy + (j + 0.5) * z;
    let links = 0;
    for (const [di, dj] of PIPE_DIRS) {
      if (!inMap(i + di, j + dj)) continue;
      const u = tIdx(i + di, j + dj);
      if (has(u) === own) { if (di > 0 || dj > 0) segs.push([cx, cy, cx + di * z, cy + dj * z, t]); links++; continue; }
      const b = endsToo && S.bAt[u] && getE(S.bAt[u]);
      if (b && b.owner === own - 1 && pipeEnd(b)) { segs.push([cx, cy, cx + di * z * 0.55, cy + dj * z * 0.55, t]); links++; }
    }
    if (links !== 2 || ((i + j) % 4 === 0)) caps.push([cx, cy, own]);
    if (!links) segs.push([cx - z * 0.22, cy, cx + z * 0.22, cy, t]);
    if (S.road[t] || (S.rail && S.rail[t]) || bridgeable(t)) posts.push([cx, cy]); // raised over roads, track and water
  }
  return { segs, posts, caps };
}

function strokeSegs(ctx, segs, filter) {
  ctx.beginPath();
  for (const g of segs) { if (filter && !filter(g)) continue; ctx.moveTo(g[0], g[1]); ctx.lineTo(g[2], g[3]); }
  ctx.stroke();
}

/**
 * Which pipe tile art goes on tile t (see renderer/b/pipe.js) and how far it's turned (quarter turns,
 * clockwise): it joins the pipe of the same owner beside it and the buildings it feeds. Pipe over a road,
 * track or water is the raised piece.
 */
const PIPE_SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N, E, S, W
function pipePiece(t, has) {
  const own = has(t), i = t % S.W, j = (t / S.W) | 0, on = [];
  for (let d = 0; d < 4; d++) {
    const [di, dj] = PIPE_SIDES[d];
    if (!inMap(i + di, j + dj)) { on.push(false); continue; }
    const u = tIdx(i + di, j + dj), b = S.bAt[u] && getE(S.bAt[u]);
    on.push(has(u) === own || !!(b && b.owner === own - 1 && pipeEnd(b)));
  }
  const n = on.filter(Boolean).length;
  if (n === 4) return { key: 'pipe-cross', q: 0 };
  if (n === 3) return { key: 'pipe-tee', q: on.indexOf(false) };
  if (n === 2) {
    if (on[1] && on[3]) return { key: S.road[t] || (S.rail && S.rail[t]) || bridgeable(t) ? 'pipe-raised' : 'pipe-straight', q: 0 };
    if (on[0] && on[2]) return { key: S.road[t] || (S.rail && S.rail[t]) || bridgeable(t) ? 'pipe-raised' : 'pipe-straight', q: 1 };
    // the art's elbow joins W and S; turned q quarters it joins (3 + q) % 4 and (2 + q) % 4
    for (let q = 0; q < 4; q++) if (on[(3 + q) % 4] && on[(2 + q) % 4]) return { key: 'pipe-corner', q };
  }
  if (n === 1) return { key: 'pipe-end', q: (on.indexOf(true) + 1) % 4 }; // the art's end comes in from the W
  return { key: 'pipe-end', q: 0 };
}

function drawPipes(ctx, ox, oy, z, inView) {
  if (!S.pipe) return;
  const net = pipeNet();
  if (net.n && ART['pipe-straight']) {
    // The rendered tiles (renderer/b/pipe.js), then Crude pulsing along lines that are flowing.
    const has = (t) => S.pipe[t];
    for (let t = 0; t < S.W * S.H; t++) {
      if (!S.pipe[t]) continue;
      const i = t % S.W, j = (t / S.W) | 0;
      if (!inView(i, j, 1)) continue;
      const pc = pipePiece(t, has), art = ART[pc.key] || ART['pipe-straight'];
      const img = artMip(art, z * (R.drawScale || 1));
      ctx.save(); ctx.translate(ox + (i + 0.5) * z, oy + (j + 0.5) * z); if (pc.q) ctx.rotate((pc.q * Math.PI) / 2);
      ctx.drawImage(img, -z / 2, -z / 2, z, z);
      ctx.restore();
    }
    const { segs } = pipeSegments(has, inView, ox, oy, z, true);
    pipePulses(ctx, net, segs, z);
  } else if (net.n) {
    const { segs, posts, caps } = pipeSegments((t) => S.pipe[t], inView, ox, oy, z, true);
    ctx.save();
    ctx.lineCap = 'round';
    // Posts under raised pipe (over a road or track), and its shadow on the road.
    ctx.fillStyle = 'rgba(15,10,6,0.28)';
    for (const [x, y] of posts) ctx.fillRect(x - z * 0.3, y + z * 0.1, z * 0.6, z * 0.07);
    ctx.fillStyle = '#3a3f46';
    for (const [x, y] of posts) { ctx.fillRect(x - z * 0.3, y - z * 0.02, z * 0.06, z * 0.13); ctx.fillRect(x + z * 0.24, y - z * 0.02, z * 0.06, z * 0.13); }
    ctx.strokeStyle = '#262a30'; ctx.lineWidth = Math.max(2.5, z * 0.2);
    strokeSegs(ctx, segs);
    ctx.strokeStyle = '#9aa2ab'; ctx.lineWidth = Math.max(1.5, z * 0.13);
    strokeSegs(ctx, segs);
    ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = Math.max(0.8, z * 0.035);
    ctx.save(); ctx.translate(-z * 0.015, -z * 0.03); strokeSegs(ctx, segs); ctx.restore();
    // Crude and Fuel on the move.
    pipePulses(ctx, net, segs, z);
    // Flanges at joints and bends, banded in the owner's colour.
    for (const [x, y, own] of caps) {
      ctx.fillStyle = '#262a30'; ctx.fillRect(x - z * 0.11, y - z * 0.11, z * 0.22, z * 0.22);
      ctx.fillStyle = PLAYER_COLORS[own - 1] || '#9aa2ab'; ctx.fillRect(x - z * 0.075, y - z * 0.075, z * 0.15, z * 0.15);
    }
    ctx.restore();
  }
}

/** In Paths (Pipes): which Oil Pumps reach a Refinery by pipe (green) or don't yet (orange), and the Refineries (blue). */
/** Crude (and Fuel, offset half a dash so both show on a line carrying both) pulsing along lines that moved some lately. */
function pipePulses(ctx, net, segs, z) {
  const now = S.time;
  for (const [flow, color, off] of [[net.flow, GOOD.crude.color, 0], [net.fflow || [], GOOD.fuel.color, z * 0.2]]) {
    const flowing = (g) => now - (flow[net.comp[g[4]]] ?? -99) < 2;
    if (!segs.some(flowing)) continue;
    // each pulse a slug of the good seen through the pipe's sight-glass: a soft halo, its colour, a bright core
    ctx.save(); ctx.lineCap = 'round';
    ctx.setLineDash([z * 0.1, z * 0.3]); ctx.lineDashOffset = -R.time * z * 0.9 + off;
    ctx.globalAlpha = 0.35; ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, z * 0.11); strokeSegs(ctx, segs, flowing);
    ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1, z * 0.055); strokeSegs(ctx, segs, flowing);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.6, z * 0.018); strokeSegs(ctx, segs, flowing);
    ctx.restore();
  }
}

function drawPipeRings(ctx, ox, oy, z, inView) {
  if (R.mode === 'road' && typeof UI !== 'undefined' && UI.roadMode === 'pipe') {
    const joined = refineryPipes(ME), fueled = fuelPipes(ME);
    ctx.lineWidth = Math.max(2, z * 0.07);
    for (const b of S.buildings) {
      if (b.dead || b.owner !== ME || !inView(b.x, b.y, 1)) continue;
      const def = BDEFS[b.type];
      if (fuelUser(def) && buildingPipes(b).some((c) => fueled.has(c))) {
        ctx.strokeStyle = GOOD.fuel.color; ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(ox + (b.x + 0.5) * z, oy + (b.y + 0.5) * z, z * 0.62, 0, Math.PI * 2); ctx.stroke();
        continue;
      }
      if (!def.pump && !def.explodes) continue;
      const ok = def.explodes || buildingPipes(b).some((c) => joined.has(c));
      ctx.strokeStyle = def.explodes ? 'rgba(140,215,255,0.9)' : ok ? 'rgba(125,255,160,0.95)' : 'rgba(255,170,90,0.95)';
      ctx.setLineDash(ok ? [] : [z * 0.12, z * 0.08]);
      ctx.beginPath(); ctx.arc(ox + (b.x + 0.5) * z, oy + (b.y + 0.5) * z, z * 0.62, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}

/** A signal lamp: a lit disc (green or red) with a glow at dusk and night; `on` false draws it dark. */
function signalLamp(ctx, x, y, r, color, on) {
  ctx.fillStyle = on ? color : 'rgba(60,62,70,0.9)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  const night = TOD.active ? TOD.state.lights : 0;
  if (!on || night < 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.55 * night;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

const RP_CHUNK = 16, RP_PHASES = 24;
/**
 * The track's paths for one 16×16 chunk of the map, in tile units: the guideway's strip and its lit edges (by owner, -1
 * for none), the pieces the strip's flowing light runs along, and the catenary (its contact wire, the droppers, the
 * masts, their arms and caps, the insulators the wire hangs from). Kept until the track, roads or stations change, and looked at again every few seconds besides
 * (railPowerSig: who owns what, the Murmur's dark). None in a tunnel or where the Murmur put the lights out.
 */
function railPowerChunk(ci, cj) {
  const W = S.W, H = S.H;
  const power = new Map(), edges = new Map(), pulse = [];
  const wire = new Path2D(), drop = new Path2D(), arm = new Path2D(), post = new Path2D(), cap = new Path2D(), ins = new Path2D();
  const add = (m, o, segs, i, j) => { if (!m.has(o)) m.set(o, new Path2D()); railSegsPath(m.get(o), segs, i, j, 1); };
  let n = 0;
  for (let j = cj * RP_CHUNK; j < Math.min(H, (cj + 1) * RP_CHUNK); j++) for (let i = ci * RP_CHUNK; i < Math.min(W, (ci + 1) * RP_CHUNK); i++) {
    const t = j * W + i;
    if (!S.rail[t] || (S.terrain[t] === T_ROCK && !S.road[t]) || murmurDarkAt(i, j)) continue; // (in a tunnel, under the rock; or where the Murmur put the lights out)
    const pc = railPiece(t), o = wayOwner(t), segs = railCentre(t, pc, false), over = railCentre(t, pc, true);
    add(power, o, segs, i, j);
    add(edges, o, segs.map((s) => railShift(s, -0.29)).concat(segs.map((s) => railShift(s, 0.29))), i, j);
    for (const sg of segs) pulse.push(sg, i, j);
    railSegsPath(wire, over, i, j, 1);
    for (const s of over) for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const [px, py] = railSegAt(s, f), [tx, ty] = railSegDir(s, f);
      drop.moveTo(i + px - ty * 0.04, j + py + tx * 0.04); drop.lineTo(i + px + ty * 0.04, j + py - tx * 0.04);
    }
    for (const m of railMasts(t, pc)) {
      arm.moveTo(i + m.px, j + m.py); arm.lineTo(i + (m.qx === null ? m.ax : m.qx), j + (m.qy === null ? m.ay : m.qy));
      for (const [fx, fy] of m.qx === null ? [[m.px, m.py]] : [[m.px, m.py], [m.qx, m.qy]]) {
        post.rect(i + fx - 0.06, j + fy - 0.06, 0.12, 0.12);
        cap.rect(i + fx - 0.06, j + fy - 0.06, 0.08, 0.08);
      }
      ins.rect(i + m.ax - 0.03, j + m.ay - 0.03, 0.06, 0.06);
    }
    n++;
  }
  return { power, edges, pulse, pulses: [], wire, drop, arm, post, cap, ins, n, at: R.time };
}

/**
 * A track tile's night glow, baked into the night glow map (bakeGlow, glowTiles; laid on at dusk and night by
 * drawBiomeGlow, so it costs nothing a frame): the guideway's strip and its two edges lit in the owner's colour, a
 * pale core, a warm lamp on each of the catenary's masts, and under a Rail Station's platform the feed, a pool of light.
 * In a tunnel (under the rock) only a dim dashed strip, its vent lamps and portal headers (railTunnelGlow); none where
 * the Murmur put the lights out. Kept within the tile, as each tile's glow is drawn again by itself.
 */
function railGlowTile(ctx, i, j, t) {
  if (murmurDarkAt(i, j)) return;
  if (S.terrain[t] === T_ROCK && !S.road[t]) { railTunnelGlow(ctx, i, j, t); return; } // (a tunnel's dim strip, vent lamps and portals)
  const pc = railPiece(t), col = railPowerColor(wayOwner(t)), x = i * TP, y = j * TP, segs = railBand(t, pc);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
  const stroke = (sg, c, a, w) => { ctx.beginPath(); railSegsPath(ctx, sg, x, y, TP); ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.lineWidth = TP * w; ctx.stroke(); };
  stroke(segs, col, 0.1, 0.66); stroke(segs, col, 0.22, 0.12); stroke(segs, '#eaffff', 0.4, 0.04);
  stroke(segs.map((s) => railShift(s, -0.29)).concat(segs.map((s) => railShift(s, 0.29))), col, 0.35, 0.06);
  for (const m of railMasts(t, pc)) for (const [fx, fy] of m.qx === null ? [[m.px, m.py]] : [[m.px, m.py], [m.qx, m.qy]]) {
    ctx.globalAlpha = 0.5; ctx.drawImage(lightPool('#ffd8a0'), x + (fx - 0.25) * TP, y + (fy - 0.25) * TP, TP * 0.5, TP * 0.5);
  }
  if (typeof railBlocks === 'function' && railBlocks().plat[t]) { ctx.globalAlpha = 0.55; ctx.drawImage(lightPool(col), x, y, TP, TP); }
  ctx.restore();
}

/**
 * What, besides the track itself, a chunk's power and its night glow depend on (who owns each track tile, the Murmur's
 * dark, the stations' platforms), as a number.
 */
function railPowerSig(ci, cj) {
  const B = typeof railBlocks === 'function' ? railBlocks() : null;
  let h = 0;
  for (let j = cj * RP_CHUNK; j < Math.min(S.H, (cj + 1) * RP_CHUNK); j++) for (let i = ci * RP_CHUNK; i < Math.min(S.W, (ci + 1) * RP_CHUNK); i++) {
    const t = j * S.W + i;
    if (S.rail[t]) h = (h * 31 + (wayOwner(t) + 2) * 4 + (murmurDarkAt(i, j) ? 1 : 0) + (B && B.plat[t] ? 2 : 0)) | 0;
  }
  return h;
}

/** The colour of the halo round track owned by o (the owner's; a cold electric blue for none). */
function railPowerColor(o) { return (o >= 0 && PLAYER_COLORS[o]) || '#7fe3ff'; }

/**
 * Track torn up by raiders (wreckRail: a player's railCut count goes up as track goes): those tiles, kept a while, so
 * the power rail's live ends beside them arc (drawRailPower). Looks only: worked out from the state, nothing saved.
 */
function railCutWatch() {
  const ver = S.railVer || 0, cuts = S.players.reduce((n, P) => n + ((P.stats && P.stats.railCut) || 0), 0);
  let C = R.rcut;
  if (!C || C.of !== S || C.snap.length !== S.rail.length) { C = R.rcut = { of: S, ver, cuts, snap: S.rail.slice(), list: [] }; return C; }
  if (C.ver !== ver) {
    if (cuts > C.cuts) for (let t = 0; t < S.rail.length; t++) if (C.snap[t] && !S.rail[t]) C.list.push({ t, at: R.time });
    C.snap.set(S.rail); C.ver = ver; C.cuts = cuts;
    if (C.list.length > 40) C.list.splice(0, C.list.length - 40);
  }
  C.cuts = cuts;
  if (C.list.length && R.time - C.list[0].at > 40) C.list = C.list.filter((c) => R.time - c.at <= 40);
  return C;
}

/** A small jagged spark of electricity from (x, y), `len` long, drawn with the current stroke (seeded by k). */
function railArc(ctx, x, y, len, k) {
  ctx.beginPath(); ctx.moveTo(x, y);
  let px = x, py = y, a = hash2(k, 3, 71) * Math.PI * 2;
  for (let s = 0; s < 3; s++) { a += (hash2(k, s, 73) - 0.5) * 2.2; px += Math.cos(a) * len / 3; py += Math.sin(a) * len / 3; ctx.lineTo(px, py); }
  ctx.stroke();
}

/** The trains in view (rail robots, not inside, near the view), each with how hard it is running (0..1). */
function railTrainsInView(v0, v1) {
  const out = [];
  for (const u of S.bots) {
    if (u.dead || u.inside || !BOTS[u.type] || !BOTS[u.type].rail) continue;
    if (u.x < v0.x - 3 || u.x > v1.x + 3 || u.y < v0.y - 3 || u.y > v1.y + 3) continue;
    const sp = clamp(Math.abs(u.vel || 0) / (BOTS[u.type].speed || 1), 0, 1);
    out.push([u, u.moved ? 0.35 + 0.65 * sp : 0]);
  }
  return out;
}

/**
 * The track's light, every frame, over the graded ground (the track in view only, chunk by chunk; the glow itself is
 * baked in the night glow map, railGlowTile, and the strip by day with the ground). Zoomed in: light flowing along the
 * strip, and at dusk and night (TOD.state.lights) the strip brighter and its edges crisp. Each train rides on a
 * glow in its owner's colour, the strip brightening ahead of it with chevrons of light running the way it goes, more as
 * it runs, and at night the light of its pantograph's arcing on the ground; the live ends of track torn up by raiders
 * arc for a while.
 */
function drawRailPower(ctx, ox, oy, z, v0, v1) {
  if (!S.rail) return;
  const on = TOD.active ? TOD.state.lights || 0 : 0, W = S.W, H = S.H;
  const ver = (S.railVer || 0) + '/' + (S.roadVer || 0) + '/' + S.buildings.length + '/' + (S.sigVer || 0);
  let C = R.rpow;
  if (!C || C.of !== S || C.ver !== ver) C = R.rpow = { of: S, ver, ch: new Map(), sig: C && C.of === S ? C.sig : new Map() };
  const ci0 = Math.max(0, Math.floor((v0.x - 1) / RP_CHUNK)), ci1 = Math.min(Math.ceil(W / RP_CHUNK) - 1, Math.floor((v1.x + 1) / RP_CHUNK));
  const cj0 = Math.max(0, Math.floor((v0.y - 1) / RP_CHUNK)), cj1 = Math.min(Math.ceil(H / RP_CHUNK) - 1, Math.floor((v1.y + 1) / RP_CHUNK));
  const list = [];
  let made = 0;
  for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
    const k = cj * 4096 + ci;
    let ch = C.ch.get(k);
    if (ch && R.time - ch.at > 4 && made < 4) { made++; if (railPowerSig(ci, cj) !== C.sig.get(k)) ch = null; else ch.at = R.time; } // (owners and the Murmur's dark looked at again now and then)
    if (!ch) {
      ch = railPowerChunk(ci, cj); C.ch.set(k, ch);
      // (and the ground there painted again where any of it changed, for the strip baked in the owner's colour and the
      // night glow: the track itself repaints its own tiles)
      const sg = railPowerSig(ci, cj), was = C.sig.get(k);
      if (was !== undefined && was !== sg) redrawRegion(ci * RP_CHUNK, cj * RP_CHUNK, (ci + 1) * RP_CHUNK - 1, (cj + 1) * RP_CHUNK - 1);
      C.sig.set(k, sg);
    }
    if (ch.n) list.push(ch);
  }
  R.rpowList = list; // (the catenary, drawn over the trains: drawCatenary)
  const cut = railCutWatch();
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(z, z);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const px = 1 / z, close = z >= 14, fine = z >= 28; // (one screen pixel, in tiles; close enough for the flowing light; for the fine lines)
  if (on > 0.02 && fine) {
    for (const ch of list) for (const [o, P] of ch.power) { ctx.strokeStyle = railPowerColor(o); ctx.globalAlpha = 0.3 + 0.4 * on; ctx.lineWidth = Math.max(px * 1.6, 0.05); ctx.stroke(P); }
    for (const ch of list) for (const [o, P] of ch.edges) { ctx.strokeStyle = railPowerColor(o); ctx.globalAlpha = on * 0.6; ctx.lineWidth = Math.max(px, 0.018); ctx.stroke(P); }
  }
  if (fine) {
    // Light flowing in the strip: a short dash a tile (RP_PHASES steps of a cycle, each step's dashes one path, made once
    // per chunk: far cheaper than a dashed line).
    const ph = Math.floor(((R.time * 0.6) % 1) * RP_PHASES);
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.18 + 0.6 * on; ctx.lineWidth = 0.045;
    for (const ch of list) {
      let P = ch.pulses[ph];
      if (!P) {
        P = ch.pulses[ph] = new Path2D();
        for (let k = 0; k < ch.pulse.length; k += 3) {
          const s = ch.pulse[k], f0 = ph / RP_PHASES, f1 = Math.min(1, f0 + 0.16), [a, b] = railSegAt(s, f0), [c, d] = railSegAt(s, (f0 + f1) / 2), [e, f] = railSegAt(s, f1);
          P.moveTo(ch.pulse[k + 1] + a, ch.pulse[k + 2] + b); P.lineTo(ch.pulse[k + 1] + c, ch.pulse[k + 2] + d); P.lineTo(ch.pulse[k + 1] + e, ch.pulse[k + 2] + f);
        }
      }
      ctx.stroke(P);
    }
  }
  // Trains ride on light: a glow under the body, the strip brightening ahead, chevrons running the way it goes; at night
  // the pantograph's arcing lights the ground under it.
  for (const [u, run] of railTrainsInView(v0, v1)) {
    const col = railPowerColor(u.owner), pool = lightPool(col);
    ctx.globalAlpha = 0.14 + 0.4 * on;
    for (const d of [0.1, -0.7, -1.4, -2.1]) { const p = railGlide(u, d); ctx.drawImage(pool, p.x - 0.6, p.y - 0.6, 1.2, 1.2); }
    if (on > 0.02 && run) {
      const p = railGlide(u, -0.25);
      ctx.globalAlpha = on * 0.4 * (0.6 + 0.4 * hash2(u.id, Math.floor(R.time * 20), 5)); ctx.drawImage(lightPool('#cfe8ff'), p.x - 0.9, p.y - 0.9, 1.8, 1.8);
    }
    const lit = 0.3 + 0.7 * run, A = 2.4;
    ctx.lineWidth = Math.max(px * 1.5, 0.07); ctx.strokeStyle = col;
    let q = railGlide(u, 0.3);
    for (let d = 0.55; d <= A + 0.01; d += 0.25) {
      const p = railGlide(u, d);
      ctx.globalAlpha = lit * (1 - d / A) * (0.55 + 0.45 * on);
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      q = p;
    }
    if (!close) continue;
    const step = 0.45, off = (R.time * (0.6 + 2.2 * run)) % step;
    ctx.lineWidth = Math.max(px, 0.03); ctx.strokeStyle = '#ffffff';
    for (let d = 0.45 + off; d < A; d += step) {
      const p = railGlide(u, d), nx = railGlide(u, d + 0.06), L = Math.hypot(nx.x - p.x, nx.y - p.y) || 1, tx = (nx.x - p.x) / L, ty = (nx.y - p.y) / L;
      ctx.beginPath();
      ctx.moveTo(p.x - tx * 0.07 - ty * 0.09, p.y - ty * 0.07 + tx * 0.09); ctx.lineTo(p.x + tx * 0.05, p.y + ty * 0.05); ctx.lineTo(p.x - tx * 0.07 + ty * 0.09, p.y - ty * 0.07 - tx * 0.09);
      ctx.globalAlpha = lit * (1 - (d - 0.45) / (A - 0.45)) * (0.5 + 0.5 * on);
      ctx.stroke();
    }
  }
  // Torn-up track: the live ends beside the gap arc, less as time goes on.
  for (const c of cut.list) {
    const ci = c.t % W, cj = (c.t / W) | 0, age = R.time - c.at, f = 1 - age / 40;
    if (f <= 0 || ci < v0.x - 2 || ci > v1.x + 2 || cj < v0.y - 2 || cj > v1.y + 2) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!railAt(ci + di, cj + dj)) continue;
      const x = ci + 0.5 + di * 0.5, y = cj + 0.5 + dj * 0.5, fr = Math.floor(R.time * 12);
      if (hash2(c.t * 4 + di + 2 * dj, fr, 53) > 0.35 + 0.5 * f) continue;
      ctx.globalAlpha = f * (0.25 + 0.45 * on); ctx.drawImage(lightPool('#7fe3ff'), x - 0.5, y - 0.5, 1, 1);
      ctx.strokeStyle = '#e8fbff'; ctx.globalAlpha = f * 0.9; ctx.lineWidth = Math.max(px, 0.03);
      railArc(ctx, x, y, 0.22, c.t * 17 + fr + di * 3 + dj);
      railArc(ctx, x, y, 0.15, c.t * 19 + fr * 3 + di - dj);
    }
  }
  ctx.restore();
}

/**
 * The catenary, every frame, over the buildings and robots (it hangs above the trains), for the track in view
 * (drawRailPower's chunks): the gantries and masts with their arms, the contact wire and its droppers; at dusk and night
 * the wire glowing thin and bright (the masts' lamps are in the night glow map); over a train the wire lit along it and blue-white arcs at its
 * pantograph while it runs. Far out the wire alone as a fine line, and none at all at the farthest.
 */
function drawCatenary(ctx, ox, oy, z, v0, v1) {
  const list = R.rpowList;
  if (!list || !list.length || z < 8) return;
  const on = TOD.active ? TOD.state.lights || 0 : 0, px = 1 / z, close = z >= 12, fine = z >= 28, lit = on > 0.5; // (fine: the droppers, insulators and highlights, none of them seen against the lit wire at night)
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(z, z);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (!close) {
    ctx.strokeStyle = '#2b2722'; ctx.globalAlpha = 0.55 * (1 - on); ctx.lineWidth = px; if (on < 0.9) for (const ch of list) ctx.stroke(ch.wire);
  } else {
    ctx.strokeStyle = '#3d454d'; ctx.lineWidth = 0.07; for (const ch of list) ctx.stroke(ch.arm);
    if (fine && !lit) {
      ctx.strokeStyle = '#a2adb5'; ctx.lineWidth = 0.022; for (const ch of list) ctx.stroke(ch.arm);
      ctx.strokeStyle = '#25221e'; ctx.lineWidth = Math.max(px, 0.009); for (const ch of list) ctx.stroke(ch.drop);
    }
    if (!lit) { ctx.strokeStyle = '#2a2520'; ctx.lineWidth = Math.max(px * 1.4, 0.036); for (const ch of list) ctx.stroke(ch.wire); }
    if (fine && !lit) { ctx.strokeStyle = '#d0a468'; ctx.lineWidth = Math.max(px * 0.7, 0.013); for (const ch of list) ctx.stroke(ch.wire); }
    ctx.fillStyle = '#353b41'; for (const ch of list) ctx.fill(ch.post);
    if (fine) {
      ctx.fillStyle = '#9aa5ad'; for (const ch of list) ctx.fill(ch.cap);
      ctx.fillStyle = '#e9eef2'; for (const ch of list) ctx.fill(ch.ins);
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  if (on > 0.02 && close) { // (farther out the glow map's strip carries the line)
    ctx.strokeStyle = '#e6f6ff'; ctx.globalAlpha = on * 0.9; ctx.lineWidth = Math.max(px * 1.1, 0.018);
    for (const ch of list) ctx.stroke(ch.wire);
  }
  const fr = Math.floor(R.time * 18);
  for (const [u, run] of railTrainsInView(v0, v1)) {
    ctx.strokeStyle = '#dff2ff'; ctx.lineWidth = Math.max(px, 0.022); ctx.globalAlpha = 0.25 + 0.5 * on;
    ctx.beginPath();
    for (let d = -2.3; d <= 0.61; d += 0.3) { const p = railGlide(u, d); if (d === -2.3) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
    ctx.stroke();
    if (!run) continue;
    const p = railGlide(u, -0.25), fl = hash2(u.id, fr, 41);
    ctx.globalAlpha = (0.35 + 0.55 * on) * (0.55 + 0.45 * fl); ctx.drawImage(lightPool('#bfe0ff'), p.x - 0.4, p.y - 0.4, 0.8, 0.8);
    if (fl > 0.75 - 0.4 * run) {
      ctx.lineWidth = Math.max(px, 0.02);
      for (let s = 0; s < 3; s++) { ctx.strokeStyle = s ? '#9fd8ff' : '#ffffff'; ctx.globalAlpha = 0.7 + 0.3 * on; railArc(ctx, p.x, p.y, 0.14 + 0.14 * hash2(s, fr, 43), u.id * 131 + fr * 7 + s); }
    }
  }
  ctx.restore();
}

/**
 * Rail signals (code-drawn, like traffic lights): a post with a red and a green lamp where a section of track begins
 * (sim.js, railBlocks): on the track tile before each junction, facing it; on each Rail Station's platform; and on
 * every Signal the player put up (a white band on its post). The lamp is red while a train holds the section
 * beyond (railState: on it, or claimed by one coming), green otherwise; lit at dusk and night.
 */
function drawRailSignals(ctx, ox, oy, z, inView) {
  if (!S.rail || typeof railBlocks !== 'function') return;
  const B = railBlocks(), W = S.W;
  if (!R.sigs || R.sigs.key !== B.key || R.sigs.of !== S) {
    const list = [];
    for (const t of B.tiles) {
      if (B.junc[t]) continue;
      const own = S.sig && S.sig[t] !== undefined;
      for (const n of railNbrs(t)) {
        if (!B.junc[n] || (Math.abs(n - t) !== 1 && Math.abs(n - t) !== W)) continue;
        list.push({ t, n, k: 0 }); // (facing the junction it guards)
      }
      if (B.plat[t] || own) {
        const nb = railNbrs(t).filter((n) => Math.abs(n - t) === 1 || Math.abs(n - t) === W);
        list.push({ t, n: nb.length ? nb[0] : t + 1, k: own ? 2 : 1 });
      }
    }
    R.sigs = { key: B.key, of: S, list };
  }
  const st = typeof RS !== 'undefined' && RS.of === S ? RS : null;
  for (const g of R.sigs.list) {
    const i = g.t % W, j = (g.t / W) | 0;
    if (!inView(i, j, 1)) continue;
    const di = (g.n % W) - i, dj = ((g.n / W) | 0) - j, beyond = g.k ? B.blk[g.t] : B.blk[g.n];
    const red = !!(st && st.occ.has(beyond));
    // On the right-hand side of the track, at the edge it faces (the side a driver keeps to: keepRight).
    const cx = ox + (i + 0.5 + di * 0.32 - dj * 0.36) * z, cy = oy + (j + 0.5 + dj * 0.32 + di * 0.36) * z;
    const r = Math.max(1.4, z * 0.055);
    ctx.fillStyle = 'rgba(30,32,38,0.85)';
    ctx.fillRect(cx - r * 0.35, cy - r * 0.2, r * 0.7, r * 3.2); // (the post)
    if (g.k === 2) { ctx.fillStyle = '#f2f2ea'; ctx.fillRect(cx - r * 0.45, cy + r * 1.6, r * 0.9, r * 0.6); }
    ctx.fillStyle = 'rgba(20,22,28,0.95)';
    roundRect(ctx, cx - r * 1.3, cy - r * 3.4, r * 2.6, r * 4.4, r * 0.9); ctx.fill(); // (the head)
    signalLamp(ctx, cx, cy - r * 2.3, r * 0.85, '#ff4b4b', red);
    signalLamp(ctx, cx, cy - r * 0.1, r * 0.85, '#3dff8a', !red);
    // Fed from the catenary: a feeder from the head to the contact wire over the track (an insulator where it meets it),
    // and a small power light in the owner's colour at the post's foot.
    const hy = cy - r * 3.4, wx = dj ? ox + (i + 0.5) * z : cx, wy = dj ? hy : oy + (j + 0.5) * z;
    ctx.strokeStyle = 'rgba(20,22,28,0.8)'; ctx.lineWidth = Math.max(1, r * 0.22);
    ctx.beginPath(); ctx.moveTo(cx, hy); ctx.lineTo(wx, wy); ctx.stroke();
    ctx.fillStyle = '#e9eef2'; ctx.fillRect(wx - r * 0.3, wy - r * 0.3, r * 0.6, r * 0.6);
    signalLamp(ctx, cx, cy + r * 2.9, r * 0.4, railPowerColor(wayOwner(g.t)), true);
  }
}

/**
 * Level crossings (the art's): barriers down and red lamps flashing while a train is near, up
 * otherwise; a green lamp lit while the road may cross (a traffic light for the road: railRed).
 * Drawn every frame over the map.
 */
function drawCrossingGates(ctx, ox, oy, z, inView) {
  if (!ART['rail-barrier-up']) return;
  const ver = (S.roadVer || 0) + '/' + (S.railVer || 0);
  if (!R.xings || R.xings.ver !== ver || R.xings.of !== S) {
    const list = [];
    for (let t = 0; t < S.W * S.H; t++) if (S.rail[t] && S.road[t] && (!S.bAt[t] || pylonAt(t))) { const pc = railPiece(t); if (pc.key === 'rail-level-crossing') list.push([t, pc.q]); else if (pc.key === 'rail-curve') list.push([t, (pc.q & 1) ^ 1, 1]); } // (a curve: a road over track on a diagonal)
    R.xings = { ver, of: S, list };
  }
  for (const [t, q, curve] of R.xings.list) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 2)) continue;
    const near = trainNear(t), x = ox + i * z, y = oy + j * z;
    if (!curve) { // (on a curve tile of track laid on a diagonal, the lamps only: on the corners clear of the track)
      const art = (near && ART['rail-barrier-down']) || ART['rail-barrier-up'];
      ctx.save(); ctx.translate(x + z / 2, y + z / 2); ctx.rotate((q * Math.PI) / 2);
      withTod(ctx, art, (v) => ctx.drawImage(artMip(v, z * (R.drawScale || 1)), -z / 2, -z / 2, z, z));
      if (near && Math.sin(R.time * 9) > 0 && ART['rail-lights-on']) ctx.drawImage(artMip(ART['rail-lights-on'], z * (R.drawScale || 1)), -z / 2, -z / 2, z, z);
      ctx.restore();
    }
    // The road's light, on two corners: green to cross, red (flashing with the art's lamps) while a train comes.
    const r = Math.max(1.4, z * 0.05);
    for (const [a, b] of q ? [[0.1, 0.1], [0.9, 0.9]] : [[0.9, 0.1], [0.1, 0.9]]) {
      const lx = x + a * z, ly = y + b * z;
      ctx.fillStyle = 'rgba(20,22,28,0.9)';
      ctx.beginPath(); ctx.arc(lx, ly, r * 1.5, 0, Math.PI * 2); ctx.fill();
      signalLamp(ctx, lx, ly, r, near ? '#ff4b4b' : '#3dff8a', !near || Math.sin(R.time * 9) > -0.6);
    }
  }
}

/**
 * Suspension towers and cables from the art. A tower is one tile wide and two tall, standing on its
 * deck tile's bottom edge. On an east–west span, a cable is stretched from tower to tower on each
 * side: the north one (from 8% down the towers to the deck's north edge, 22% down its tile) behind
 * the towers, the south one (37% down to the 78% line) in front.
 */
function drawTowerArt(ctx, towers, z) {
  const tower = ART['skybridge-tower'], cable = ART['skybridge-cable'], lamp = ART['skybridge-tower-lamp'];
  // East–west spans: one cable pair per span, from its west tower.
  const spans = towers.filter((tw) => tw.landed && tw.dj === 0 && tw.di < 0);
  const cab = (tw, north) => {
    if (!cable) return;
    const x0 = tw.x, x1 = tw.x + (tw.L - 1) * z, top = tw.y - z / 2;
    const y0 = north ? top - 0.84 * z : top - 0.26 * z, h = north ? 1.06 * z : 1.04 * z;
    withTod(ctx, cable, (v) => ctx.drawImage(artMip(v, (x1 - x0) * (R.drawScale || 1)), x0, y0, x1 - x0, h));
  };
  for (const tw of spans) cab(tw, true);
  if (tower) for (const tw of towers) {
    const x = tw.x - z / 2, y = tw.y + z / 2 - 2 * z;
    withTod(ctx, tower, (v) => ctx.drawImage(artMip(v, z * (R.drawScale || 1)), x, y, z, 2 * z));
    if (lamp && Math.sin(R.time * 2.4 + tw.x * 0.01) > -0.2) ctx.drawImage(artMip(lamp, z * (R.drawScale || 1)), x, y, z, 2 * z);
  }
  for (const tw of spans) cab(tw, false);
}

/** Every bridge tile on the map (kept until roads or rail change). */
function bridgeList() {
  const ver = (S.roadVer || 0) + '/' + (S.railVer || 0);
  if (R.bridges && R.bridges.ver === ver && R.bridges.of === S) return R.bridges.list;
  const list = [];
  for (let t = 0; t < S.W * S.H; t++) if (onBridge(t)) list.push(t);
  R.bridges = { ver, of: S, list };
  return list;
}

/**
 * The tall parts of bridges, drawn each frame over the map but under bots and buildings: piers
 * dropping from the deck deep into the canyon (or a short way into the water), and, on canyon
 * spans of three tiles or more, a tower at each end hung with suspension cables and hangers that
 * meet at mid-span. The deck stays level: heights here are drawn straight up the screen.
 */
function drawBridgeRigging(ctx, ox, oy, z, inView) {
  const list = bridgeList();
  if (!list.length) return;
  const W = S.W, u = z / TP;
  const towers = [];
  for (const t of list) {
    const i = t % W, j = (t / W) | 0;
    if (!inView(i, j, 6)) continue;
    const arms = bridgeArms(i, j, t), deep = S.terrain[t] === T_CHASM, hw = (S.road[t] ? 9 : 10) * u;
    const x = ox + i * z, y = oy + j * z, cx = x + z / 2;
    const below = inMap(i, j + 1) ? tIdx(i, j + 1) : -1;
    const ew = arms[1] || arms[3] || !arms.some(Boolean);
    // Piers below a deck whose south side is open (every other tile along a straight run).
    if (ew && !arms[2] && below >= 0 && bridgeable(below) && !onBridge(below) && (i % 2 === 0 || !(arms[1] && arms[3]))) {
      // The art's pier: one tile wide, two tall, its top on the deck tile's centre line (the top
      // quarter hides behind the deck, so only what hangs below the tile is drawn).
      const part = ART[(S.road[t] ? (deep ? 'skybridge' : 'bridge') : 'railbridge') + '-pier'];
      if (part) {
        withTod(ctx, part, (v) => { const img = artMip(v, z * (R.drawScale || 1)); ctx.drawImage(img, 0, img.height * 0.25, img.width, img.height * 0.75, x, y + z, z, z * 1.5); });
      } else if (deep) {
        const len = z * 1.15;
        for (const s of [-1, 1]) {
          const px = cx + s * 5 * u - 2 * u;
          const g = ctx.createLinearGradient(0, y + z, 0, y + z + len);
          g.addColorStop(0, '#6c747d'); g.addColorStop(0.55, 'rgba(48,46,46,0.75)'); g.addColorStop(1, 'rgba(14,10,9,0)');
          ctx.fillStyle = g; ctx.fillRect(px, y + z, 4 * u, len);
          ctx.fillStyle = 'rgba(255,240,215,0.18)'; ctx.fillRect(px, y + z, 1 * u, len * 0.6); // lit west side
        }
        // Cross-bracing between the two columns.
        ctx.strokeStyle = 'rgba(110,118,128,0.8)'; ctx.lineWidth = Math.max(1, u);
        ctx.beginPath();
        for (const k of [0, 1]) {
          const a = y + z + (2 + k * 9) * u, b = a + 8 * u;
          ctx.moveTo(cx - 3 * u, a); ctx.lineTo(cx + 3 * u, b); ctx.moveTo(cx + 3 * u, a); ctx.lineTo(cx - 3 * u, b);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = '#5c646d'; ctx.fillRect(cx - 4 * u, y + z, 8 * u, 6 * u);
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(cx - 4 * u, y + z, 2 * u, 6 * u);
        ctx.strokeStyle = 'rgba(220,240,240,0.35)'; ctx.lineWidth = Math.max(1, u);
        ctx.beginPath(); ctx.ellipse(cx, y + z + 6 * u, 7 * u, 2 * u, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (!deep) continue;
    // Towers: at a canyon span's landing ends, where the span runs straight on for 3+ tiles.
    ARM_DIRS.forEach(([di, dj], k) => {
      if (!arms[k] || !inMap(i + di, j + dj) || S.terrain[tIdx(i + di, j + dj)] !== T_GROUND) return;
      let L = 1, ci = i, cj = j, landed = false;
      while (L < 40) {
        const ni = ci - di, nj = cj - dj;
        if (!inMap(ni, nj)) break;
        const nt = tIdx(ni, nj);
        if (!bridgeArms(ci, cj, tIdx(ci, cj))[ARM_DIRS.findIndex(([a, b]) => a === -di && b === -dj)]) break;
        if (S.terrain[nt] === T_GROUND) { landed = true; break; }
        if (!onBridge(nt)) break;
        ci = ni; cj = nj; L++;
      }
      if (L < 3) return;
      towers.push({ x: cx, y: y + z / 2, di, dj, L, landed, hw });
    });
  }
  // Back towers first (the north and west ones), so nearer ones stand in front.
  towers.sort((a, b) => a.y - b.y);
  if (ART['skybridge-tower']) { drawTowerArt(ctx, towers, z); return; }
  for (const tw of towers) {
    const ax = -tw.di, ay = -tw.dj;            // along the span, out from the landing
    const pxv = -ay, pyv = ax;                 // across it
    const bx = tw.x - ax * (z / 2 - 5 * u), by = tw.y - ay * (z / 2 - 5 * u);
    const Ht = z * 0.75, hMin = z * 0.1, D = tw.L * z / 2 - 5 * u;
    const sides = [-1, 1].map((s) => ({ x: bx + pxv * s * (tw.hw + 1.5 * u), y: by + pyv * s * (tw.hw + 1.5 * u) })).sort((a, b) => a.y - b.y);
    // Cables and hangers to mid-span (the far tower draws the other half).
    if (tw.landed) {
      for (const p of sides) {
        const at = (s) => ({ x: p.x + ax * D * s, y: p.y + ay * D * s, h: hMin + (Ht - hMin) * (1 - s) * (1 - s) });
        ctx.strokeStyle = 'rgba(205,212,220,0.55)'; ctx.lineWidth = Math.max(0.75, 0.6 * u);
        ctx.beginPath();
        for (let s = 0.12; s < 1; s += 0.5 / tw.L) { const q = at(s); ctx.moveTo(q.x, q.y - q.h); ctx.lineTo(q.x, q.y); }
        ctx.stroke();
        ctx.strokeStyle = '#d9dee4'; ctx.lineWidth = Math.max(1, 1.3 * u);
        ctx.beginPath();
        for (let k = 0; k <= 16; k++) { const q = at(k / 16); if (k) ctx.lineTo(q.x, q.y - q.h); else ctx.moveTo(q.x, q.y - q.h); }
        ctx.stroke();
      }
    }
    // The two legs, then the portal beams across their tops.
    for (const p of sides) {
      const g = ctx.createLinearGradient(p.x - 2 * u, 0, p.x + 2 * u, 0);
      g.addColorStop(0, '#c9ced4'); g.addColorStop(1, '#5d656e');
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(p.x - 1.5 * u, p.y - 1 * u, 5 * u, 3 * u);
      ctx.fillStyle = g; ctx.fillRect(p.x - 2 * u, p.y - Ht, 4 * u, Ht);
      ctx.fillStyle = '#e9edf1'; ctx.fillRect(p.x - 2.5 * u, p.y - Ht - 1.5 * u, 5 * u, 2 * u);
    }
    ctx.strokeStyle = '#9aa2ab'; ctx.lineWidth = Math.max(1.5, 2.2 * u);
    ctx.beginPath();
    for (const f of [1, 0.62]) { ctx.moveTo(sides[0].x, sides[0].y - Ht * f); ctx.lineTo(sides[1].x, sides[1].y - Ht * f); }
    ctx.stroke();
    // A red warning lamp on each tower top, blinking slowly.
    if (Math.sin(R.time * 2.4 + tw.x * 0.01) > -0.2) {
      ctx.fillStyle = 'rgba(255,70,60,0.9)';
      for (const p of sides) { ctx.beginPath(); ctx.arc(p.x, p.y - Ht - 2 * u, 1.3 * u + 0.5, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

/**
 * A bridge (road over water or a canyon: drawn by drawBridge) or a tunnel (road through rock:
 * a dark bore with lamps, and a concrete portal where it comes out of the crags).
 */
function drawCrossing(ctx, i, j, x, y, t) {
  const c = TP / 2;
  if (S.terrain[t] !== T_ROCK) { drawBridge(ctx, i, j, x, y, t, false); drawRoadArrow(ctx, t, x, y); return; }
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const nb = sides.map(([di, dj]) => inMap(i + di, j + dj) && S.road[tIdx(i + di, j + dj)] > 0 && canStep(t, tIdx(i + di, j + dj)));
  const shape = (w, ox, oy) => {
    ctx.fillRect(x + c - w / 2 + ox, y + c - w / 2 + oy, w, w);
    if (nb[0]) ctx.fillRect(x + c - w / 2 + ox, y + oy, w, c);
    if (nb[1]) ctx.fillRect(x + c + ox, y + c - w / 2 + oy, c, w);
    if (nb[2]) ctx.fillRect(x + c - w / 2 + ox, y + c + oy, w, c);
    if (nb[3]) ctx.fillRect(x + ox, y + c - w / 2 + oy, c, w);
  };
  const asphalt = S.pave[t] === 2;
  {
    ctx.fillStyle = 'rgba(8,5,3,0.78)'; shape(18, 0, 0);                // the bore
    ctx.fillStyle = asphalt ? '#26282d' : '#4b4e54'; shape(10, 0, 0);   // roadway
    ctx.fillStyle = 'rgba(255,214,120,0.85)';                           // lamps
    ctx.fillRect(x + c - 1, y + c - 1, 2, 2);
    // Portals where the tunnel meets open ground.
    ctx.fillStyle = '#b8b0a3';
    sides.forEach(([di, dj], k) => {
      if (!nb[k] || terrAt(i + di, j + dj) === T_ROCK) return;
      if (dj) ctx.fillRect(x + c - 11, y + (dj < 0 ? 0 : TP - 4), 22, 4);
      else ctx.fillRect(x + (di < 0 ? 0 : TP - 4), y + c - 11, 4, 22);
    });
  }
  drawRoadArrow(ctx, t, x, y);
}

/**
 * A rail tunnel through rock: a dark bore along the track, then (`over`, drawn on top of the track) the
 * shade of the roof over it and a concrete portal where it comes out into the open.
 */
function drawRailTunnel(ctx, i, j, x, y, t, over) {
  const c = TP / 2, sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const nb = sides.map(([di, dj]) => inMap(i + di, j + dj) && railStep(t, tIdx(i + di, j + dj)));
  if (!nb.some(Boolean)) { nb[1] = nb[3] = true; }
  const shape = (w) => {
    ctx.fillRect(x + c - w / 2, y + c - w / 2, w, w);
    if (nb[0]) ctx.fillRect(x + c - w / 2, y, w, c);
    if (nb[1]) ctx.fillRect(x + c, y + c - w / 2, c, w);
    if (nb[2]) ctx.fillRect(x + c - w / 2, y + c, w, c);
    if (nb[3]) ctx.fillRect(x, y + c - w / 2, c, w);
  };
  if (!over) { ctx.fillStyle = 'rgba(8,5,3,0.8)'; shape(20); ctx.fillStyle = '#3d342c'; shape(13); return; } // bore, ballast
  // The crag over the track (its texture, mostly opaque), so the line runs under the rock.
  const rock = R.tex && R.tex.rock;
  if (rock) { ctx.globalAlpha = 0.82; drawTexture(ctx, rock, i, j, x, y); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(10,7,5,0.25)'; shape(TP); }
  else { ctx.fillStyle = 'rgba(10,7,5,0.55)'; shape(TP); }
  // The route read through the rock, a touch: a faint darker band over the bore, a pale cut line along each side, and
  // every fifth tile a concrete vent-shaft cap (their lamps and the dim strip along the route at night: railTunnelGlow).
  const segs = railBand(t, railPiece(t));
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
  ctx.lineCap = 'butt';
  ctx.beginPath(); railSegsPath(ctx, segs, x, y, TP); ctx.strokeStyle = 'rgba(12,8,5,0.16)'; ctx.lineWidth = TP * 0.5; ctx.stroke();
  ctx.beginPath(); railSegsPath(ctx, segs.map((s) => railShift(s, -0.25)).concat(segs.map((s) => railShift(s, 0.25))), x, y, TP);
  ctx.strokeStyle = 'rgba(236,222,198,0.16)'; ctx.lineWidth = 1; ctx.stroke();
  const vent = railVent(i, j, t, nb);
  if (vent) {
    const vx = x + vent[0] * TP, vy = y + vent[1] * TP;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(vx - 3.5, vy - 3, 9, 9);   // its shadow
    ctx.fillStyle = '#b5ad9f'; ctx.fillRect(vx - 4.5, vy - 4.5, 9, 9);          // the concrete cap
    ctx.fillStyle = '#d8d1c4'; ctx.fillRect(vx - 4.5, vy - 4.5, 9, 1.5);        // its lit top edge
    ctx.fillStyle = '#3e3933'; ctx.fillRect(vx - 2.5, vy - 2.5, 5, 5);          // the grille
    ctx.fillStyle = 'rgba(200,192,178,0.7)'; ctx.fillRect(vx - 2.5, vy - 1, 5, 0.8); ctx.fillRect(vx - 2.5, vy + 1, 5, 0.8);
  }
  ctx.restore();
  sides.forEach(([di, dj], k) => {
    if (!nb[k] || terrAt(i + di, j + dj) === T_ROCK) return;
    // A concrete portal across the mouth, with a dark arch line under it.
    ctx.fillStyle = '#c4bcae';
    if (dj) ctx.fillRect(x + 1, y + (dj < 0 ? 0 : TP - 5), TP - 2, 5);
    else ctx.fillRect(x + (di < 0 ? 0 : TP - 5), y + 1, 5, TP - 2);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    if (dj) ctx.fillRect(x + 3, y + (dj < 0 ? 5 : TP - 7), TP - 6, 2);
    else ctx.fillRect(x + (di < 0 ? 5 : TP - 7), y + 3, 2, TP - 6);
  });
}

/**
 * Where a rail tunnel tile's vent-shaft cap stands (in tiles within it), or null: every fifth tile along the bore (a
 * straight run or a staircase steps one tile in i or j at a time, so (i + j) % 5 picks one in five), never at a portal.
 * `nb`: which of its four sides the track runs on to (railStep), as drawRailTunnel works it out.
 */
function railVent(i, j, t, nb) {
  if ((i + j) % 5) return null;
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let k = 0; k < 4; k++) if (nb[k] && terrAt(i + sides[k][0], j + sides[k][1]) !== T_ROCK) return null;
  const segs = railBand(t, railPiece(t));
  return segs.length ? railSegAt(segs[0], segs.length > 1 ? 1 : 0.5) : [0.5, 0.5];
}

/**
 * A rail tunnel tile's night glow (in the night glow map, railGlowTile): a dim dashed strip in the owner's colour along
 * the route with a soft halo, about a third of the open track's light; a small warm lamp on each vent-shaft cap; and over
 * each portal's mouth a lit header strip.
 */
function railTunnelGlow(ctx, i, j, t) {
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const nb = sides.map(([di, dj]) => inMap(i + di, j + dj) && railStep(t, tIdx(i + di, j + dj)));
  if (!nb.some(Boolean)) { nb[1] = nb[3] = true; }
  const col = railPowerColor(wayOwner(t)), x = i * TP, y = j * TP, segs = railBand(t, railPiece(t));
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
  const stroke = (c, a, w) => { ctx.beginPath(); railSegsPath(ctx, segs, x, y, TP); ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.lineWidth = TP * w; ctx.stroke(); };
  stroke(col, 0.05, 0.4);
  ctx.setLineDash([TP * 0.22, TP * 0.28]); ctx.lineDashOffset = TP * 0.36; // (two dashes a tile, each a quarter in from an edge)
  stroke(col, 0.22, 0.09); stroke('#eaffff', 0.12, 0.03);
  ctx.setLineDash([]);
  const vent = railVent(i, j, t, nb);
  if (vent) {
    ctx.globalAlpha = 0.5; ctx.drawImage(lightPool('#ffc878'), x + (vent[0] - 0.3) * TP, y + (vent[1] - 0.3) * TP, TP * 0.6, TP * 0.6);
    ctx.globalAlpha = 0.6; ctx.fillStyle = '#ffd08a'; ctx.fillRect(x + vent[0] * TP - 1.5, y + vent[1] * TP - 1.5, 3, 3);
  }
  sides.forEach(([di, dj], k) => {
    if (!nb[k] || terrAt(i + di, j + dj) === T_ROCK) return;
    ctx.globalAlpha = 0.7; ctx.fillStyle = '#ffd08a';
    if (dj) ctx.fillRect(x + 4, y + (dj < 0 ? 1 : TP - 3), TP - 8, 2);
    else ctx.fillRect(x + (di < 0 ? 1 : TP - 3), y + 4, 2, TP - 8);
    ctx.globalAlpha = 0.45; ctx.drawImage(lightPool('#ffc878'), x + (di * 0.5 + 0.2) * TP, y + (dj * 0.5 + 0.2) * TP, TP * 0.6, TP * 0.6);
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ resources */

/** Fertile soil: dark tilled earth with furrows, where a Bio Farm can plant energy crops. */
function drawFertile(ctx, i, j, x, y) {
  if (ART.fertile) { drawTexture(ctx, ART.fertile, i, j, x, y); return; }
  const fert = (di, dj) => inMap(i + di, j + dj) && S.fert[tIdx(i + di, j + dj)];
  const l = fert(-1, 0) ? 0 : 2, r = fert(1, 0) ? 0 : 2, tp = fert(0, -1) ? 0 : 2, b = fert(0, 1) ? 0 : 2;
  ctx.fillStyle = 'rgba(52,40,22,0.62)';
  ctx.fillRect(x + l, y + tp, TP - l - r, TP - tp - b);
  ctx.fillStyle = 'rgba(96,120,44,0.28)';
  ctx.fillRect(x + l, y + tp, TP - l - r, TP - tp - b);
  // Furrows run east-west across the whole patch.
  for (let k = 0; k < 4; k++) {
    const yy = y + 4 + k * 8;
    ctx.fillStyle = 'rgba(20,14,6,0.45)';
    ctx.fillRect(x + l, yy, TP - l - r, 2);
    ctx.fillStyle = 'rgba(160,180,90,0.22)';
    ctx.fillRect(x + l, yy - 1.5, TP - l - r, 1);
  }
}

/**
 * The land an Atmosphere Engine changed (S.green: the stage that reached it; see atmosPaint), drawn in code: Calm, the dust
 * settled (a little cleaner and darker); Rain, damp dark earth with the first sprouts; Green, grass; Garden, deep grass
 * with flowers and, here and there, a young tree. Soft-edged where it meets unchanged ground, mottled so the circle
 * doesn't read as tiles.
 */
function drawGreen(ctx, i, j, x, y, t, lv) {
  const G = (di, dj) => (inMap(i + di, j + dj) ? S.green[tIdx(i + di, j + dj)] || 0 : 0);
  const n = 0.75 + fbm(i / 3.5, j / 3.5, (S.seed % 100000) + 77, 2) * 0.5, h = (k) => hash2(i * 7 + k, j * 13 - k, 9101);
  const edge = [G(-1, 0), G(1, 0), G(0, -1), G(0, 1)].filter((v) => v < Math.min(lv, 3)).length;
  const k = edge ? 0.7 : 1;
  if (lv === 1) { ctx.fillStyle = `rgba(40,46,38,${0.1 * n * k})`; ctx.fillRect(x, y, TP, TP); return; }
  // Rain: damp, darker earth; the first sprouts
  ctx.fillStyle = `rgba(52,42,26,${0.32 * n * k})`; ctx.fillRect(x, y, TP, TP);
  if (lv === 2) {
    ctx.fillStyle = `rgba(110,170,70,${0.55 * k})`;
    for (let q = 0; q < 5; q++) if (h(q) < 0.6) ctx.fillRect(x + 2 + h(q + 10) * (TP - 4), y + 2 + h(q + 20) * (TP - 4), 2, 2);
    return;
  }
  // Green and Garden: grass, mottled, with blades
  ctx.fillStyle = lv >= 4 ? `rgba(74,140,52,${0.66 * n * k})` : `rgba(98,152,60,${0.5 * n * k})`;
  ctx.fillRect(x, y, TP, TP);
  ctx.fillStyle = lv >= 4 ? 'rgba(40,92,30,0.5)' : 'rgba(60,110,40,0.42)';
  for (let q = 0; q < 9; q++) { const bx = x + 1 + h(q + 30) * (TP - 3), by = y + 2 + h(q + 40) * (TP - 5); ctx.fillRect(bx, by, 1.5, 3); }
  if (lv < 4) return;
  // the Garden: flowers, and now and then a young tree (its shade, its crown)
  const fl = ['#f4e46a', '#ffffff', '#e48ab0', '#a8c8ff'];
  for (let q = 0; q < 4; q++) if (h(q + 50) < 0.55) { ctx.fillStyle = fl[Math.floor(h(q + 60) * 4)]; ctx.fillRect(x + 2 + h(q + 70) * (TP - 5), y + 2 + h(q + 80) * (TP - 5), 2, 2); }
  if (h(99) < 0.09 && !S.road[t] && !S.res[t] && !S.bAt[t]) {
    const tx = x + 8 + h(91) * 16, ty = y + 10 + h(92) * 12, r = 6 + h(93) * 4;
    ctx.fillStyle = 'rgba(10,30,8,0.35)'; ctx.beginPath(); ctx.ellipse(tx + 3, ty + r * 0.6, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a3d22'; ctx.fillRect(tx - 1, ty - 2, 2, r * 0.8);
    ctx.fillStyle = '#2f6e2a'; ctx.beginPath(); ctx.arc(tx, ty - r * 0.6, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,190,80,0.55)'; ctx.beginPath(); ctx.arc(tx - r * 0.3, ty - r * 0.9, r * 0.5, 0, Math.PI * 2); ctx.fill();
  }
}

/**
 * Burned soil (fertile soil scorched for good by napalm or a Torch: see scorchSoil): charred black earth, the old
 * furrows burnt darker, flecked with grey ash and a few rust-brown cinders. Drawn in code (no art).
 */
function drawBurnt(ctx, i, j, x, y) {
  const burnt = (di, dj) => inMap(i + di, j + dj) && S.burnt[tIdx(i + di, j + dj)];
  const l = burnt(-1, 0) ? 0 : 2, r = burnt(1, 0) ? 0 : 2, tp = burnt(0, -1) ? 0 : 2, b = burnt(0, 1) ? 0 : 2;
  // A soft dark halo where the burn meets unburnt ground, then the char itself.
  ctx.fillStyle = 'rgba(14,10,8,0.35)';
  ctx.fillRect(x + l - (l ? 1 : 0), y + tp - (tp ? 1 : 0), TP - l - r + (l ? 1 : 0) + (r ? 1 : 0), TP - tp - b + (tp ? 1 : 0) + (b ? 1 : 0));
  ctx.fillStyle = 'rgba(20,15,12,0.86)';
  ctx.fillRect(x + l, y + tp, TP - l - r, TP - tp - b);
  // The furrows, burnt deeper (with a faint ashy lip).
  for (let k = 0; k < 4; k++) {
    const yy = y + 4 + k * 8;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x + l, yy, TP - l - r, 2);
    ctx.fillStyle = 'rgba(150,140,128,0.12)';
    ctx.fillRect(x + l, yy - 1.5, TP - l - r, 1);
  }
  // Drifts of pale ash, then flecks of it and a few cinders.
  for (let k = 0; k < 2; k++) {
    const ax = x + 4 + hash2(i, j, 30 + k) * (TP - 14), ay = y + 4 + hash2(i, j, 34 + k) * (TP - 12);
    ctx.fillStyle = 'rgba(150,142,132,0.13)';
    ctx.fillRect(ax, ay, 8, 5); ctx.fillRect(ax + 2, ay - 1, 4, 7);
  }
  for (let k = 0; k < 10; k++) {
    const ax = x + 2 + hash2(i, j, 40 + k) * (TP - 6), ay = y + 2 + hash2(i, j, 60 + k) * (TP - 5), w = 2 + Math.floor(hash2(i, j, 80 + k) * 3);
    ctx.fillStyle = k < 8 ? `rgba(170,162,150,${0.25 + 0.22 * hash2(i, j, 100 + k)})` : 'rgba(130,56,24,0.5)';
    ctx.fillRect(ax, ay, w, k < 8 ? 1 + (k % 2) : 2);
  }
}

/** Working loops played slower than 8 frames a second: the Tree Nursery's pivot boom sweeps round in 4 s. */
const WORK_FPS = { nursery: 4, seedmast: 4 }; // (the Seed Mast's rings light in turn, a little slower)

function drawResource(ctx, type, amt, grow, cx, cy, s, i, j) {
  // A Stalk is a clump of Lantern Cane drawn in code for its stage (js/reedcane.js; on the map drawStalks draws them, after
  // the ground round them). Here, as an icon (drawDepletedRes), its foot is set a little low so the clump sits in the middle.
  if (type === R_STALK && typeof reedArt === 'function') { drawArt(ctx, reedArt(0, reedState(grow, amt), 'art'), cx, cy + s * 0.28, s); return; }
  const art = ART[RES[type].key] || (type === R_VEIN ? ART['vein-hollow'] : null); // (the Bloom veins' art comes with the Hollow's)
  if (art) {
    const lv = type === R_CROP && (S.soil || S.shift) && inMap(i, j) ? soilLv(tIdx(i, j)) : 0; // (richer soil: a bigger, riper crop, SOIL)
    const sc = (type === R_STALK || type === R_VEIN ? 0.5 + 0.5 * grow : type === R_CROP ? 0.35 + 0.65 * grow : 0.6 + 0.4 * Math.min(1, amt / RES[type].amount)) * (1 + 0.12 * lv);
    ctx.globalAlpha = (type === R_STALK || type === R_CROP || type === R_VEIN) && grow < 1 ? 0.85 : 1;
    drawArt(ctx, art, cx, cy, s * sc);
    ctx.globalAlpha = 1;
    return;
  }
  const u = s / 32;
  const h = (k) => hash2(i * 13 + k, j * 7 - k, 5);
  if (type === R_STALK) {
    const spots = [[-6, 4], [5, 6], [0, -3]];
    const n = Math.min(spots.length, Math.max(1, amt)); // (a rich field holds more than three: three stalks drawn)
    const g = 0.45 + 0.55 * grow;
    for (let k = 0; k < n; k++) {
      const bx = cx + (spots[k][0] + (h(k) - 0.5) * 4) * u, by = cy + (spots[k][1] + (h(k + 5) - 0.5) * 3) * u;
      const hgt = (12 + h(k + 9) * 5) * g * u;
      ctx.fillStyle = 'rgba(30,20,10,0.22)';
      ctx.beginPath(); ctx.ellipse(bx + 2 * u, by + 1 * u, 4.5 * g * u, 2.2 * g * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1b6a58';
      ctx.lineWidth = 2.6 * u * g;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + 3 * u, by - hgt * 0.5, bx + (h(k + 2) - 0.5) * 4 * u, by - hgt); ctx.stroke();
      const tx = bx + (h(k + 2) - 0.5) * 4 * u, ty = by - hgt;
      ctx.fillStyle = grow < 1 ? '#5fae8e' : '#2fcf9d';
      ctx.beginPath(); ctx.ellipse(tx, ty, 5.5 * g * u, 4 * g * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = grow < 1 ? '#9ad3bc' : '#a6ffe0';
      ctx.beginPath(); ctx.ellipse(tx - 1.5 * u, ty - 1.2 * u, 2.2 * g * u, 1.5 * g * u, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === R_BOULDER) {
    const n = Math.min(3, Math.ceil((amt * 3) / RES[R_BOULDER].amount));
    const spots = [[-5, 3, 7], [6, -3, 6], [3, 7, 5]];
    for (let k = 0; k < n; k++) {
      const [ox, oy, r0] = spots[k];
      const bx = cx + ox * u, by = cy + oy * u, r = (r0 + h(k) * 2) * u;
      ctx.fillStyle = 'rgba(30,20,10,0.25)';
      ctx.beginPath(); ctx.ellipse(bx + 2 * u, by + 2.5 * u, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#857e75';
      ctx.beginPath(); ctx.ellipse(bx, by, r, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b3ada3';
      ctx.beginPath(); ctx.ellipse(bx - r * 0.25, by - r * 0.25, r * 0.6, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === R_ORE) {
    const n = Math.min(3, Math.ceil(amt / 6));
    const spots = [[0, 1, 8], [-7, -5, 5], [7, -4, 5]];
    for (let k = 0; k < n; k++) {
      const [ox, oy, r0] = spots[k];
      const bx = cx + ox * u, by = cy + oy * u, r = r0 * u;
      ctx.fillStyle = 'rgba(30,20,10,0.25)';
      ctx.beginPath(); ctx.ellipse(bx + 2 * u, by + 2 * u, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3f312c';
      ctx.beginPath();
      ctx.moveTo(bx - r, by + r * 0.3); ctx.lineTo(bx - r * 0.5, by - r * 0.8); ctx.lineTo(bx + r * 0.6, by - r * 0.7);
      ctx.lineTo(bx + r, by + r * 0.2); ctx.lineTo(bx + r * 0.2, by + r * 0.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff8a3d';
      for (let f = 0; f < 3; f++) ctx.fillRect(bx + (h(k * 3 + f) - 0.5) * r * 1.2, by + (h(k * 3 + f + 7) - 0.6) * r, 2.4 * u, 2.4 * u);
      ctx.fillStyle = '#ffd08a';
      ctx.fillRect(bx - r * 0.2, by - r * 0.3, 1.6 * u, 1.6 * u);
    }
  } else if (type === R_VEIN) {
    // Bloom veins (the Hollow): violet root-veins breaking through a heaved ridge of earth, lit at their tips. Cut
    // down, they grow back thin and dim.
    const g = 0.35 + 0.65 * grow, a0 = h(3) * Math.PI;
    ctx.fillStyle = 'rgba(30,14,40,0.3)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 2 * u, 12 * u, 5.5 * u, a0 * 0.3 - 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const a = a0 + k * 2.1 + (h(k) - 0.5) * 0.8, len = (8 + h(k + 3) * 6) * u * g;
      const x0 = cx + (h(k + 6) - 0.5) * 5 * u, y0 = cy + (h(k + 9) - 0.5) * 4 * u;
      const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len * 0.7, mx = (x0 + x1) / 2 + (h(k + 12) - 0.5) * 6 * u, my = (y0 + y1) / 2 + (h(k + 15) - 0.5) * 5 * u;
      ctx.strokeStyle = '#3d1a5c'; ctx.lineWidth = 3.4 * u * g;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
      ctx.strokeStyle = grow < 1 ? '#7d5f9a' : '#b46cf0'; ctx.lineWidth = 1.5 * u * g;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
      ctx.fillStyle = grow < 1 ? 'rgba(190,160,230,0.55)' : '#f1dcff';
      ctx.beginPath(); ctx.arc(x1, y1, 1.5 * u * g, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineCap = 'butt';
  } else if (type === R_CROP) {
    // Rows of leafy stems topped with glowing pink energy pods once ripe.
    const g = 0.3 + 0.7 * grow, ripe = grow >= 1;
    for (let k = 0; k < 4; k++) {
      const bx = cx + (-9 + k * 6 + (h(k) - 0.5) * 2) * u, by = cy + (k % 2 ? 7 : 3) * u;
      const hgt = (10 + h(k + 4) * 4) * g * u;
      ctx.strokeStyle = ripe ? '#3f8a3a' : '#5c9a42';
      ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + (h(k + 2) - 0.5) * 2 * u, by - hgt); ctx.stroke();
      ctx.fillStyle = '#6fb24c';
      ctx.beginPath(); ctx.ellipse(bx - 2.5 * u * g, by - hgt * 0.45, 3 * g * u, 1.4 * g * u, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bx + 2.5 * u * g, by - hgt * 0.6, 3 * g * u, 1.4 * g * u, 0.5, 0, Math.PI * 2); ctx.fill();
      if (grow > 0.5) {
        const px = bx + (h(k + 2) - 0.5) * 2 * u, py = by - hgt;
        ctx.fillStyle = ripe ? '#ff5c8a' : '#c88aa0';
        ctx.beginPath(); ctx.arc(px, py, (ripe ? 2.8 : 1.8) * u, 0, Math.PI * 2); ctx.fill();
        if (ripe) { ctx.fillStyle = '#ffd1e0'; ctx.beginPath(); ctx.arc(px - 0.8 * u, py - 0.8 * u, 1 * u, 0, Math.PI * 2); ctx.fill(); }
      }
    }
  } else if (type === R_URANIUM) {
    // A dark rock studded with glowing green uranium crystals, on a faint green glow.
    const g = ctx.createRadialGradient(cx, cy, 2 * u, cx, cy, 14 * u);
    g.addColorStop(0, 'rgba(157,255,58,0.45)'); g.addColorStop(1, 'rgba(157,255,58,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 14 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2a26';
    ctx.beginPath(); ctx.ellipse(cx, cy + 2 * u, 9 * u, 6.5 * u, 0, 0, Math.PI * 2); ctx.fill();
    const n = Math.max(1, Math.min(5, amt + 1));
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k - (n - 1) / 2) * 0.55, len = (7 + h(k) * 4) * u;
      const bx = cx + Math.cos(a + Math.PI / 2) * 3 * u * (k - (n - 1) / 2) * 0.6, by = cy + 2 * u;
      ctx.fillStyle = k % 2 ? '#7be22b' : '#b8ff6a';
      ctx.beginPath();
      ctx.moveTo(bx - 2 * u, by); ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len); ctx.lineTo(bx + 2 * u, by); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,255,200,0.8)';
    ctx.beginPath(); ctx.arc(cx - 1 * u, cy - 4 * u, 1.2 * u, 0, Math.PI * 2); ctx.fill();
  } else if (type === R_OIL) {
    // A dark glossy pool with an oily rainbow sheen; it shrinks as it is pumped dry.
    const f = 0.55 + 0.45 * Math.min(1, amt / RES[R_OIL].amount);
    const rx = 12 * f * u, ry = 8.5 * f * u, ox = (h(1) - 0.5) * 3 * u, oy = (h(2) - 0.5) * 3 * u;
    ctx.fillStyle = 'rgba(30,20,10,0.3)';
    ctx.beginPath(); ctx.ellipse(cx + ox + 1.5 * u, cy + oy + 2 * u, rx, ry, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#16120f';
    ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, rx, ry, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.4 * u;
    for (const [col, k] of [['rgba(255,92,138,0.55)', 0.7], ['rgba(56,212,255,0.45)', 0.55], ['rgba(200,240,90,0.35)', 0.4]]) {
      ctx.strokeStyle = col;
      ctx.beginPath(); ctx.ellipse(cx + ox - 2 * u, cy + oy - 1.5 * u, rx * k, ry * k, 0.3, Math.PI * 0.9, Math.PI * 1.9); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(cx + ox - rx * 0.4, cy + oy - ry * 0.35, 2 * u, 1 * u, 0.3, 0, Math.PI * 2); ctx.fill();
  } else if (type === R_CRYSTAL) {
    const n = Math.min(3, Math.ceil(amt / 4));
    const spots = [[0, 4, 13, 0], [-7, 6, 9, -0.35], [7, 7, 8, 0.4]];
    for (let k = 0; k < n; k++) {
      const [ox, oy, hgt, ang] = spots[k];
      const bx = cx + ox * u, by = cy + oy * u, w = 4 * u, ht = hgt * u;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(30,20,10,0.22)';
      ctx.beginPath(); ctx.ellipse(1 * u, 1 * u, w * 1.4, w * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8758f0';
      ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w, -ht * 0.7); ctx.lineTo(0, -ht); ctx.lineTo(w, -ht * 0.7); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c9b0ff';
      ctx.beginPath(); ctx.moveTo(-w, -ht * 0.7); ctx.lineTo(0, -ht); ctx.lineTo(0, 0); ctx.lineTo(-w, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

/* ------------------------------------------------------------------ buildings */

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hullBase(ctx, cx, cy, s, color, shape) {
  const w = s * 0.82, h = s * 0.78;
  ctx.fillStyle = 'rgba(20,10,5,0.32)';
  if (shape === 'round') { ctx.beginPath(); ctx.ellipse(cx + s * 0.06, cy + s * 0.1, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill(); }
  else { roundRect(ctx, cx - w / 2 + s * 0.06, cy - h / 2 + s * 0.1, w, h, s * 0.14); ctx.fill(); }
  ctx.fillStyle = THEME.hull;
  if (shape === 'round') { ctx.beginPath(); ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill(); }
  else { roundRect(ctx, cx - w / 2, cy - h / 2, w, h, s * 0.14); ctx.fill(); }
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.stroke();
  ctx.fillStyle = THEME.hullHi;
  if (shape !== 'round') { roundRect(ctx, cx - w / 2 + s * 0.08, cy - h / 2 + s * 0.07, w - s * 0.16, s * 0.12, s * 0.05); ctx.fill(); }
}

/**
 * How far a Silo's missile has risen into view: 0 while it isn't ready, climbing to 1 over
 * SILO_RISE seconds once it is (instantly for a Silo that was ready when first drawn).
 */
const SILO_RISE = 0.8;
function siloRise(b, ready) {
  if (!R.siloSeen || R.siloOf !== S) { R.siloSeen = new Map(); R.siloOf = S; } // (ids start again with each game)
  const m = R.siloSeen;
  if (!ready) { m.set(b.id, -1); return 0; }
  let t0 = m.get(b.id);
  if (t0 === undefined) { m.set(b.id, -Infinity); return 1; }
  if (t0 === -1) { t0 = R.time; m.set(b.id, t0); }
  return Math.min(1, (R.time - t0) / SILO_RISE);
}

/** Draw one building at screen centre (cx, cy), tile size s px. `b` may be a stub for menu icons. */
function drawBuilding(ctx, type, cx, cy, s, owner, b) {
  const color = PLAYER_COLORS[owner];
  const t = R.time;
  const working = b && b.working;
  if (b && !b.built) {
    if (type === 'earthwork') { drawEarthwork(ctx, cx, cy, s, owner, b); return; } // (a Terraform job: js/terraform.js)
    if (type === 'sunder') { drawSunderSite(ctx, cx, cy, s, owner, b); return; }
    if ((type === 'reservoir' || type === 'leveller') && typeof t5DrawSite === 'function' && t5DrawSite(ctx, type, cx, cy, s, owner, b)) return; // (stage 5: js/terraform5.js)
    if (BDEFS[type] && BDEFS[type].foot) { drawMegaSite(ctx, type, cx, cy, s, owner, b); return; }
    drawSite(ctx, type, cx, cy, s, owner, b); return;
  }
  if (type === 'magpylon' && b && b.id) return;
  if ((type === 'sluice' || type === 'saphead' || type === 'sapexit') && typeof t4DrawBuilding === 'function' && t4DrawBuilding(ctx, type, cx, cy, s, owner, b)) return; // (stage 4: js/terraform4.js)
  if ((type === 'reservoir' || type === 'leveller') && typeof t5DrawBuilding === 'function' && t5DrawBuilding(ctx, type, cx, cy, s, owner, b)) return; // (stage 5: the Reservoir, the Leveller: js/terraform5.js)
  if (type === 'city') { drawCity(ctx, cx, cy, s, owner, b); return; }
  if (type === 'lift') { drawLift(ctx, cx, cy, s, owner, b); return; }
  if (type === 'gup') { drawGup(ctx, cx, cy, s, owner, b); return; }
  if (type === 'sunder') { drawSunder(ctx, cx, cy, s, owner, b); return; }
  if (type === 'deepcore') { drawDeep(ctx, cx, cy, s, owner, b); return; }
  if (type === 'atmos') { drawAtmos(ctx, cx, cy, s, owner, b); return; }
  if ((type === 'lance' || type === 'dome') && !artFor(type, owner)) { drawMegaPlain(ctx, type, cx, cy, s, owner, b); if (type === 'lance' && b) drawLanceCharge(ctx, b, cx, cy, s); return; } // (a Maglev pylon standing is drawn with its line, under the guideway: drawMaglevs)
  if ((type === 'launchpad' || type === 'pdturret') && typeof spaceDrawBuilding === 'function' && spaceDrawBuilding(ctx, type, cx, cy, s, owner, b)) return; // (space: js/space.js)
  // A deployed Crawler is drawn as the vehicle (turned the way it parked, unfolding), not as a building image.
  let art = type === 'crawlerbase' ? null : artFor(type, owner), full = null, fade = 1;
  // A Silo shows its missile only once it's ready to fire (a Nuclear Silo: once it's armed); the
  // missile fades in as it's raised.
  if (art && b && b.built && type === 'silo') {
    const empty = artFor(type + '-empty', owner);
    const k = siloRise(b, siloReady(b));
    if (empty && k < 1) { full = k > 0 ? art : null; fade = k; art = empty; }
  }
  // A Nuclear Silo: its open shaft (nukesilo-empty), with the missile drawn in code standing in it (drawSiloIcbm), raised
  // as it's armed, and kept in it through a strike's countdown until liftoff.
  let icbm = null;
  if (art && type === 'nukesilo' && artFor('nukesilo-empty', owner)) {
    art = artFor('nukesilo-empty', owner);
    const m = b && b.id && b.built ? siloNuke(b) : null;
    icbm = { m, up: m ? 1 : b && b.id ? (b.built ? siloRise(b, !!b.armed) : 0) : 1 };
  }
  // A Mass Driver's ramp points along its two tiles toward the end it is aimed at (mdriver-<dir>: e, w, n, s); a Catcher's arms swing in as a
  // canister lands (catcher-closed).
  if (art && b && b.built && type === 'mdriver') art = artFor('mdriver-' + mdDir(b), owner) || art;
  if (art && b && b.built && type === 'catcher' && mdArmsIn(b)) art = artFor('catcher-closed', owner) || art;
  // A Viaduct's abutment: the tile facing its span (viaduct-abut-e: the span leaves eastward).
  if (type === 'viaduct' && ART['viaduct-abut-e']) {
    const [ax, ay] = viaductDir(b);
    art = ART['viaduct-abut-' + (ax > 0 ? 'e' : ax < 0 ? 'w' : ay > 0 ? 's' : 'n')] || art;
  }
  // A building whose loop moves a part away from where its image shows it (the Oil Pump's beam) is drawn
  // without that part ('<type>-base') while the loop plays.
  if (art && b && b.built && working && artFor(type + '-base', owner) && ART[type + '-work-0']) art = artFor(type + '-base', owner);
  if (art) {
    if (!ART[type + '@' + artTeam(owner)] && type !== 'ramp') {
      // Shared art: a thin team-coloured bar along the front edge shows whose building it is.
      const w = s * 0.56, h = Math.max(2.5, s * 0.07), y = cy + s * 0.43;
      ctx.fillStyle = 'rgba(10,10,14,0.7)';
      ctx.fillRect(cx - w / 2 - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = color;
      ctx.fillRect(cx - w / 2, y, w, h);
    }
    // Flat (top-down) turret art is drawn barrel-right and rotated to aim. 3/4-view turret art
    // (anchored at the bottom) is a fixed base plus a head image for each direction (see turretHead).
    if (b && BDEFS[type].mega) drawMegaArt(ctx, art, cx, cy, s, b); else drawArt(ctx, art, cx, cy, s * (type === 'lander' && !art.scale ? 1.6 : 1), type === 'turret' && b && !art.anchor ? b.aim : 0);
    if (b && BDEFS[type].mega) megaNight(ctx, art, cx, cy, s, owner, b); // (the Lance's and the Dome's lights at night)
    // A working loop (<type>-work-0…7, only the parts that move), played at 8 frames a second while it works.
    if (b && b.built && working && ART[type + '-work-0']) drawArt(ctx, ART[`${type}-work-${Math.floor(t * (WORK_FPS[type] || 8)) % 8}`] || ART[type + '-work-0'], cx, cy, s);
    if (full) { ctx.globalAlpha = fade; drawArt(ctx, full, cx, cy, s); ctx.globalAlpha = 1; }
    if (icbm && icbm.up > 0) drawSiloIcbm(ctx, b, cx, cy, s, icbm.up, icbm.m);
    if (icbm && icbm.m && !R.inMap) drawNukeSiloAlarm(ctx, b, cx, cy, s, icbm.m);
    if (type === 'viaduct' && b) viaductJoins(ctx, b, cx, cy, s);
    if (type === 'station' && b) stationThru(ctx, b, cx, cy, s);
    // The Lance of Corvane: its gun on the turntable turns to its aim (lance-head-0…15), and its rings light as it charges.
    if (type === 'lance') {
      const aim = b && b.aim !== undefined ? b.aim : -Math.PI / 4, head = turretHead(owner, aim, 'lance');
      // The art comes in 16 ways; the gun is turned the rest of the way (up to 11°) about its turntable, so it points
      // along the shot exactly and swings round smoothly (the owner, Nov 21 2026).
      const tw = lanceTwist(b, aim, cx, cy, s);
      if (tw) { ctx.save(); ctx.translate(tw.x, tw.y); ctx.rotate(tw.d); ctx.translate(-tw.x, -tw.y); }
      if (head) drawMegaArt(ctx, head, cx, cy, s, b);
      if (b && b.id) lanceTipLight(ctx, b, cx, cy, s);
      if (b && b.id) drawLanceCharge(ctx, b, cx, cy, s);
      if (tw) ctx.restore();
    }
    if (type === 'turret' && art.anchor) {
      const head = turretHead(owner, b ? b.aim : Math.PI / 4);
      if (head) { drawArt(ctx, head, cx, cy, s); if (shorted(b)) drawHeadDark(ctx, head, cx, cy, s); }
    }
    // The new defences' art: the Mortar Pit's tube turns like a turret head (mortar-head-0…7, or 0…15),
    // and optional overlays light up as they fire: bunker-fire (muzzle flashes at the slit) and
    // disruptor-pulse (the coils and orb glowing), faded out over a moment.
    if (type === 'mortar') {
      const head = turretHead(owner, b && b.aim !== undefined ? b.aim : -Math.PI / 4, 'mortar');
      if (head) { drawArt(ctx, head, cx, cy, s); if (shorted(b)) drawHeadDark(ctx, head, cx, cy, s); }
    }
    // The Keep: its roof cannon turns like a turret head (keep-head-0…15), and now and then an arc crackles
    // along the razor wire round its walls (keep-spark-0…5: a 0.4 s burst every 2 to 5 seconds).
    if (type === 'keep') {
      const head = turretHead(owner, b && b.aim !== undefined ? b.aim : -Math.PI / 4, 'keep');
      if (head) { drawArt(ctx, head, cx, cy, s); if (shorted(b)) drawHeadDark(ctx, head, cx, cy, s); }
      if (b && b.built) {
        const period = 2 + 3 * hash2(b.x, b.y, 91), ph = (R.time + period * hash2(b.y, b.x, 37)) % period;
        const sp = ph < 0.4 && ART['keep-spark-' + Math.floor(ph / 0.4 * 6)];
        if (sp) drawArt(ctx, sp, cx, cy, s);
      }
    }
    // A Flak Gun's twin barrels turn to follow the plane it's shooting at (flak-head-0…15); a Minigun Nest's
    // rotary gun follows what it's hosing (minigun-head-0…15).
    if (type === 'flak' || type === 'minigun') {
      const head = turretHead(owner, b && b.aim !== undefined ? b.aim : -Math.PI / 4, type);
      if (head) { drawArt(ctx, head, cx, cy, s); if (shorted(b)) drawHeadDark(ctx, head, cx, cy, s); }
    }
    const fx = type === 'bunker' ? ['bunker-fire', 0.1] : type === 'disruptor' ? ['disruptor-pulse', 0.4] : type === 'mortar' ? ['mortar-flash', 0.15] : null;
    if (fx && b && b.flash && S.time - b.flash < fx[1]) {
      const over = artFor(fx[0], owner), t = S.time - b.flash;
      // The Disruptor's coils blaze up over 0.1 s and die away over 0.3 s; muzzle flashes just fade.
      const a = type === 'disruptor' ? (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.3) : 1 - t / fx[1];
      if (over) { ctx.globalAlpha = Math.max(0, a); drawArt(ctx, over, cx, cy, s); ctx.globalAlpha = 1; }
    }
    if (type === 'silo' && b && b.stock) drawSiloStatus(ctx, b, cx, cy, s, color);
    if (shorted(b)) drawShortArcs(ctx, b, cx, cy, s); // (the Spitter's shards: the charge crawling over it)
    return;
  }
  const u = s / 32;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (type === 'wall' || type === 'gate') { (ART['wall-post@0'] ? drawBarrierArt : drawBarrier)(ctx, type, cx, cy, s, owner, b); return; }
  switch (type) {
    case 'lander': {
      const r = s * 0.78;
      ctx.fillStyle = 'rgba(20,10,5,0.32)';
      ctx.beginPath(); ctx.ellipse(cx + 3 * u, cy + 5 * u, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = THEME.hull; ctx.lineWidth = 3 * u;
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5); ctx.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02); ctx.stroke();
        ctx.fillStyle = THEME.hullHi;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02, 3.5 * u, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = THEME.hull;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + Math.PI / 8;
        ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 2.5 * u; ctx.stroke();
      ctx.fillStyle = THEME.hullHi;
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2); ctx.fill();
      const grd = ctx.createRadialGradient(cx - r * 0.12, cy - r * 0.15, r * 0.05, cx, cy, r * 0.4);
      grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.35, color); grd.addColorStop(1, mixColor(color, '#000000', 0.45));
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.38, 0, Math.PI * 2); ctx.fill();
      const ba = t * 2.2;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(cx + Math.cos(ba) * r * 0.62, cy + Math.sin(ba) * r * 0.62, 2.2 * u, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'harvester': {
      hullBase(ctx, cx, cy, s, color);
      ctx.save(); ctx.translate(cx, cy + 2 * u); ctx.rotate(working ? t * 6 : 0);
      ctx.fillStyle = '#3fd8a6';
      ctx.beginPath();
      for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, rr = k % 2 ? 7.5 * u : 9.5 * u; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = THEME.hull; ctx.beginPath(); ctx.arc(0, 0, 3 * u, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'quarry': {
      hullBase(ctx, cx, cy, s, color);
      ctx.fillStyle = '#c9c1b4';
      ctx.fillRect(cx - 9 * u, cy + 1 * u, 8 * u, 7 * u);
      ctx.fillRect(cx + 1 * u, cy + 1 * u, 8 * u, 7 * u);
      ctx.fillStyle = '#e8e2d8';
      ctx.fillRect(cx - 4 * u, cy - 7 * u, 8 * u, 7 * u);
      break;
    }
    case 'mine': {
      hullBase(ctx, cx, cy, s, color);
      ctx.fillStyle = '#1a1c22';
      ctx.beginPath(); ctx.arc(cx, cy + 3 * u, 8 * u, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(cx, cy - 1 * u); ctx.rotate(working ? Math.sin(t * 10) * 0.25 : 0);
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath(); ctx.moveTo(-3 * u, -8 * u); ctx.lineTo(3 * u, -8 * u); ctx.lineTo(0, 4 * u); ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    }
    case 'tap': {
      hullBase(ctx, cx, cy, s, color);
      ctx.fillStyle = '#b98cff';
      ctx.beginPath(); ctx.moveTo(cx, cy - 10 * u); ctx.lineTo(cx + 6 * u, cy - 2 * u); ctx.lineTo(cx, cy + 9 * u); ctx.lineTo(cx - 6 * u, cy - 2 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e4d6ff';
      ctx.beginPath(); ctx.moveTo(cx, cy - 10 * u); ctx.lineTo(cx - 6 * u, cy - 2 * u); ctx.lineTo(cx, cy - 1 * u); ctx.closePath(); ctx.fill();
      break;
    }
    case 'grower': {
      hullBase(ctx, cx, cy, s, color);
      ctx.strokeStyle = '#3fd8a6'; ctx.lineWidth = 2.5 * u;
      ctx.beginPath(); ctx.moveTo(cx, cy + 8 * u); ctx.lineTo(cx, cy - 4 * u); ctx.stroke();
      ctx.fillStyle = '#3fd8a6';
      ctx.beginPath(); ctx.ellipse(cx - 5 * u, cy - 3 * u, 5 * u, 2.6 * u, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 5 * u, cy - 6 * u, 5 * u, 2.6 * u, 0.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'smelter': {
      hullBase(ctx, cx, cy, s, color);
      ctx.fillStyle = '#3a404c';
      ctx.fillRect(cx + 3 * u, cy - 13 * u, 6 * u, 10 * u);
      ctx.fillStyle = working ? '#ffb347' : '#7a4a2a';
      ctx.beginPath(); ctx.arc(cx - 2 * u, cy + 3 * u, 6 * u, Math.PI, 0); ctx.lineTo(cx + 4 * u, cy + 7 * u); ctx.lineTo(cx - 8 * u, cy + 7 * u); ctx.closePath(); ctx.fill();
      if (working) {
        ctx.fillStyle = 'rgba(220,220,220,0.35)';
        const k = (t * 0.8) % 1;
        ctx.beginPath(); ctx.arc(cx + 6 * u + k * 3 * u, cy - 14 * u - k * 10 * u, (2 + k * 4) * u, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'fab': {
      hullBase(ctx, cx, cy, s, color);
      ctx.fillStyle = '#c8f05a';
      ctx.fillRect(cx - 6 * u, cy - 5 * u, 12 * u, 12 * u);
      ctx.strokeStyle = '#c8f05a'; ctx.lineWidth = 1.5 * u;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + k * 4 * u, cy - 5 * u); ctx.lineTo(cx + k * 4 * u, cy - 9 * u);
        ctx.moveTo(cx + k * 4 * u, cy + 7 * u); ctx.lineTo(cx + k * 4 * u, cy + 11 * u);
        ctx.moveTo(cx - 6 * u, cy + 1 * u + k * 4 * u); ctx.lineTo(cx - 10 * u, cy + 1 * u + k * 4 * u);
        ctx.moveTo(cx + 6 * u, cy + 1 * u + k * 4 * u); ctx.lineTo(cx + 10 * u, cy + 1 * u + k * 4 * u);
        ctx.stroke();
      }
      ctx.fillStyle = working && Math.sin(t * 8) > 0 ? '#ffffff' : THEME.hull;
      ctx.fillRect(cx - 2 * u, cy - 1 * u, 4 * u, 4 * u);
      break;
    }
    case 'foundry': {
      hullBase(ctx, cx, cy, s, color);
      ctx.save(); ctx.translate(cx, cy + 1 * u); ctx.rotate(working ? t * 1.5 : 0);
      ctx.fillStyle = '#8ec3e6';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        ctx.lineTo(Math.cos(a - 0.22) * 10 * u, Math.sin(a - 0.22) * 10 * u);
        ctx.lineTo(Math.cos(a + 0.22) * 10 * u, Math.sin(a + 0.22) * 10 * u);
        ctx.lineTo(Math.cos(a + 0.5) * 7 * u, Math.sin(a + 0.5) * 7 * u);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = THEME.hull; ctx.beginPath(); ctx.arc(0, 0, 3.5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'nest': { drawNest(ctx, cx, cy, s, b); break; }
    case 'burrow': { if (b && b.maw && typeof fxGround === 'function') fxGround(ctx, cx, cy, s * 1.6, '#b07aff', 0.22 + 0.12 * Math.sin(R.time * 1.3 + b.id)); drawBurrow(ctx, cx, cy, b && b.maw ? s * 2.8 : b && b.side ? s * 1.6 : s, b); break; } // (Horde: the Maw's mouths are huge, its side tunnels big)
    case 'mound': { drawMound(ctx, cx, cy, s, b); break; }
    case 'maw': { drawMaw(ctx, cx, cy, s, b); break; }
    case 'station': {
      // A platform with a canopy beside the track, crates stacked under it and the team colour on the roof.
      hullBase(ctx, cx, cy, s, color);
      ctx.fillStyle = '#9aa1ab';
      ctx.fillRect(cx - 12 * u, cy - 3 * u, 24 * u, 12 * u);
      ctx.fillStyle = '#c99a66';
      for (const [bx, by] of [[-9, 0], [-4, 0], [-9, 4]]) ctx.fillRect(cx + bx * u, cy + by * u, 4 * u, 3.5 * u);
      ctx.fillStyle = '#3c4148';
      ctx.fillRect(cx - 13 * u, cy - 11 * u, 26 * u, 7 * u);
      ctx.fillStyle = color;
      ctx.fillRect(cx - 13 * u, cy - 11 * u, 26 * u, 2 * u);
      ctx.strokeStyle = '#3c4148'; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.moveTo(cx - 11 * u, cy - 4 * u); ctx.lineTo(cx - 11 * u, cy + 9 * u); ctx.moveTo(cx + 11 * u, cy - 4 * u); ctx.lineTo(cx + 11 * u, cy + 9 * u); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(cx + 3 * u, cy + 2 * u, 7 * u, 2 * u);
      if (b) stationThru(ctx, b, cx, cy, s);
      break;
    }
    case 'crawlerbase': { drawCrawler(ctx, b && b.face !== undefined ? b.face : -Math.PI / 2, cx, cy, s, owner, true, 0, working, b); break; }
    case 'viaduct': {
      // An abutment: a concrete block keyed into the clifftop, the deck starting out of it toward
      // the far end, bollards where the railings end and a team-coloured lamp.
      const [ax, ay] = viaductDir(b);
      const px = -ay, py = ax, hw = 9 * u;
      ctx.fillStyle = 'rgba(20,10,5,0.3)';
      ctx.fillRect(cx - 12 * u + 2 * u, cy - 12 * u + 3 * u, 24 * u, 24 * u);
      ctx.fillStyle = '#7f7a72'; ctx.fillRect(cx - 12 * u, cy + 6 * u, 24 * u, 6 * u);   // the block's face
      ctx.fillStyle = '#b8b2a7'; ctx.fillRect(cx - 12 * u, cy - 12 * u, 24 * u, 18 * u); // its top
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(cx - 12 * u, cy - 12 * u, 24 * u, 1.5 * u);
      // The deck from the middle of the block out to the span.
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(ay, ax));
      ctx.fillStyle = '#2a2f35'; ctx.fillRect(0, -hw - 1.5 * u, 16 * u, 2 * hw + 3 * u);
      ctx.fillStyle = '#a3a9ae'; ctx.fillRect(-4 * u, -hw, 20 * u, 2 * hw);
      ctx.fillStyle = '#dfe3e8'; ctx.fillRect(0, -hw, 16 * u, 1.3 * u); ctx.fillRect(0, hw - 1.3 * u, 16 * u, 1.3 * u);
      ctx.restore();
      ctx.fillStyle = '#e8e4dc';
      for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + px * sgn * (hw + 1 * u) - ax * 3 * u, cy + py * sgn * (hw + 1 * u) - ay * 3 * u, 2.2 * u, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx - ax * 7 * u - px * 7 * u, cy - ay * 7 * u - py * 7 * u, 2 * u, 0, Math.PI * 2); ctx.fill();
      if (b) viaductJoins(ctx, b, cx, cy, s);
      break;
    }
    case 'ropeway': {
      // A lattice pylon on a concrete footing, with the bull wheel the cable runs round on top.
      ctx.fillStyle = 'rgba(20,10,5,0.32)';
      ctx.beginPath(); ctx.ellipse(cx + 3 * u, cy + 10 * u, 12 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8d939c';
      roundRect(ctx, cx - 11 * u, cy + 3 * u, 22 * u, 9 * u, 2 * u); ctx.fill();
      ctx.fillStyle = '#6a7079';
      ctx.fillRect(cx - 11 * u, cy + 9 * u, 22 * u, 3 * u);
      ctx.strokeStyle = '#3c4148'; ctx.lineWidth = 2.2 * u;
      ctx.beginPath();
      ctx.moveTo(cx - 8 * u, cy + 6 * u); ctx.lineTo(cx - 2 * u, cy - ROPE_TOP * 32 * u);
      ctx.moveTo(cx + 8 * u, cy + 6 * u); ctx.lineTo(cx + 2 * u, cy - ROPE_TOP * 32 * u);
      for (let k = 0; k < 3; k++) { const y0 = cy + 4 * u - k * 7 * u, y1 = y0 - 7 * u, w0 = 7 - k * 1.8, w1 = w0 - 1.8; ctx.moveTo(cx - w0 * u, y0); ctx.lineTo(cx + w1 * u, y1); ctx.moveTo(cx + w0 * u, y0); ctx.lineTo(cx - w1 * u, y1); }
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillRect(cx - 7 * u, cy + 4 * u, 14 * u, 2 * u);
      ctx.strokeStyle = '#d8dde4'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.arc(cx, cy - ROPE_TOP * 32 * u, 4 * u, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(cx, cy - ROPE_TOP * 32 * u, 1.6 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'lab': {
      // A research dome on a plinth, with a dish and a glowing band (brighter while it works).
      ctx.fillStyle = 'rgba(20,10,5,0.32)';
      ctx.beginPath(); ctx.ellipse(cx + 2 * u, cy + 9 * u, 15 * u, 8 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4b525e';
      roundRect(ctx, cx - 14 * u, cy - 2 * u, 28 * u, 14 * u, 3 * u); ctx.fill();
      ctx.fillStyle = '#6a7381';
      roundRect(ctx, cx - 14 * u, cy - 4 * u, 28 * u, 10 * u, 3 * u); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, 1.6 * u);
      ctx.beginPath(); ctx.moveTo(cx - 12 * u, cy + 7 * u); ctx.lineTo(cx + 12 * u, cy + 7 * u); ctx.stroke();
      const dg = ctx.createRadialGradient(cx - 4 * u, cy - 12 * u, 2 * u, cx, cy - 6 * u, 13 * u);
      dg.addColorStop(0, '#f4f7fb'); dg.addColorStop(1, '#8e9aab');
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.ellipse(cx, cy - 2 * u, 11 * u, 4 * u, 0, 0, Math.PI); ctx.lineTo(cx - 11 * u, cy - 2 * u);
      ctx.ellipse(cx, cy - 2 * u, 11 * u, 13 * u, 0, Math.PI, Math.PI * 2); ctx.fill();
      const glow = working ? 0.65 + 0.35 * Math.sin(t * 5) : 0.35;
      ctx.strokeStyle = color; ctx.globalAlpha = glow; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.ellipse(cx, cy - 6 * u, 10.4 * u, 3.2 * u, 0, 0, Math.PI); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#d8dde4'; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.moveTo(cx + 5 * u, cy - 13 * u); ctx.lineTo(cx + 9 * u, cy - 19 * u); ctx.stroke();
      ctx.fillStyle = '#d8dde4';
      ctx.beginPath(); ctx.ellipse(cx + 10 * u, cy - 20 * u, 4 * u, 2 * u, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = working && Math.floor(t * 3) % 2 ? '#fff6b0' : color;
      ctx.beginPath(); ctx.arc(cx - 6 * u, cy - 14 * u, 1.6 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'depot': {
      hullBase(ctx, cx, cy, s, color);
      ctx.fillStyle = '#c99a66';
      ctx.fillRect(cx - 9 * u, cy - 6 * u, 18 * u, 14 * u);
      ctx.strokeStyle = '#8a5e35'; ctx.lineWidth = 2 * u;
      ctx.strokeRect(cx - 9 * u, cy - 6 * u, 18 * u, 14 * u);
      ctx.beginPath(); ctx.moveTo(cx - 9 * u, cy - 6 * u); ctx.lineTo(cx + 9 * u, cy + 8 * u); ctx.moveTo(cx + 9 * u, cy - 6 * u); ctx.lineTo(cx - 9 * u, cy + 8 * u); ctx.stroke();
      break;
    }
    case 'outpost': {
      hullBase(ctx, cx, cy, s, color, 'round');
      ctx.fillStyle = THEME.hullHi;
      ctx.beginPath(); ctx.arc(cx, cy, 8 * u, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8dde4'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(cx - 1 * u, cy + 4 * u); ctx.lineTo(cx - 1 * u, cy - 15 * u); ctx.stroke();
      const wave = Math.sin(t * 4) * 1.5 * u;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(cx - 1 * u, cy - 15 * u); ctx.lineTo(cx + 11 * u, cy - 12 * u + wave); ctx.lineTo(cx - 1 * u, cy - 8 * u); ctx.closePath(); ctx.fill();
      if (b && b.garrison) {
        const n = Math.min(10, b.garrison.length);
        for (let k = 0; k < n; k++) {
          const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
          ctx.fillStyle = color;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 12 * u, cy + Math.sin(a) * 11 * u, 1.8 * u, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case 'charger': {
      hullBase(ctx, cx, cy, s, color);
      // A battery cell with a lightning bolt; pulses while charging.
      const glow = b && b.charging ? 0.6 + 0.4 * Math.sin(t * 6) : 0.5;
      ctx.fillStyle = '#1a1d24';
      ctx.fillRect(cx - 6 * u, cy - 8 * u, 12 * u, 17 * u);
      ctx.fillRect(cx - 2.5 * u, cy - 10.5 * u, 5 * u, 3 * u);
      ctx.fillStyle = `rgba(126,224,138,${glow})`;
      ctx.fillRect(cx - 4.5 * u, cy - 6.5 * u, 9 * u, 14 * u);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(cx + 1.5 * u, cy - 6 * u); ctx.lineTo(cx - 3 * u, cy + 1.5 * u); ctx.lineTo(cx, cy + 1.5 * u);
      ctx.lineTo(cx - 1.5 * u, cy + 7 * u); ctx.lineTo(cx + 3.5 * u, cy - 1 * u); ctx.lineTo(cx + 0.5 * u, cy - 1 * u); ctx.closePath(); ctx.fill();
      break;
    }
    case 'generator': {
      hullBase(ctx, cx, cy, s, color);
      // An engine block with two exhaust stacks and a coil that glows and hums while it powers its neighbours.
      ctx.fillStyle = '#1a1d24';
      roundRect(ctx, cx - 10 * u, cy - 5 * u, 20 * u, 13 * u, 2 * u); ctx.fill();
      ctx.fillStyle = '#5d646e';
      roundRect(ctx, cx - 9 * u, cy - 4 * u, 18 * u, 11 * u, 1.5 * u); ctx.fill();
      ctx.fillStyle = '#3a3f46';
      for (const k of [-6, -3, 0]) ctx.fillRect(cx + k * u, cy - 3 * u, 1.6 * u, 9 * u);
      const glow = working ? 0.55 + 0.45 * Math.sin(t * 9) : 0.18;
      ctx.fillStyle = `rgba(255,214,102,${glow})`;
      ctx.beginPath(); ctx.arc(cx + 5 * u, cy + 1.5 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a1d24'; ctx.lineWidth = Math.max(1, u);
      ctx.beginPath(); ctx.arc(cx + 5 * u, cy + 1.5 * u, 3.4 * u, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#8a8f99';
      ctx.fillRect(cx - 8 * u, cy - 13 * u, 2.5 * u, 9 * u);
      ctx.fillRect(cx - 3.5 * u, cy - 11 * u, 2.5 * u, 7 * u);
      if (working) {
        ctx.fillStyle = 'rgba(70,66,62,0.55)';
        for (const [x0, h0] of [[-6.75, 13], [-2.25, 11]]) {
          const k = (t * 0.8 + x0 * 0.1) % 1;
          ctx.globalAlpha = 0.6 * (1 - k);
          ctx.beginPath(); ctx.arc(cx + x0 * u + k * 2 * u, cy - (h0 + k * 8) * u, (1.5 + k * 3) * u, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'repair': {
      hullBase(ctx, cx, cy, s, color);
      // A repair bay: a lit service pad with a crossed wrench and spanner; sparks while working.
      ctx.fillStyle = '#1a1d24';
      ctx.beginPath(); ctx.arc(cx, cy, 9 * u, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = working ? '#ffd166' : '#c9ced8'; ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 5 * u, cy + 5 * u); ctx.lineTo(cx + 5 * u, cy - 5 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 5 * u, cy + 5 * u); ctx.lineTo(cx - 5 * u, cy - 5 * u); ctx.stroke();
      ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.arc(cx + 5.5 * u, cy - 5.5 * u, 2.4 * u, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx - 5.5 * u, cy - 5.5 * u, 2.4 * u, 0, Math.PI * 2); ctx.stroke();
      if (working && Math.sin(t * 13) > 0.3) { ctx.fillStyle = '#ffe9a8'; ctx.fillRect(cx + 2 * u, cy - 2 * u, 1.6 * u, 1.6 * u); }
      ctx.lineCap = 'butt';
      break;
    }
    case 'farm': {
      hullBase(ctx, cx, cy, s, color);
      // Seed hoppers over a green bed of sprouts, with a pink Fuel tank.
      ctx.fillStyle = '#3a2c1a';
      ctx.fillRect(cx - 10 * u, cy - 3 * u, 20 * u, 11 * u);
      ctx.fillStyle = '#6fb24c';
      for (let k = 0; k < 5; k++) {
        const sx = cx - 8 * u + k * 4 * u, sw = working ? Math.sin(t * 3 + k) * 0.6 * u : 0;
        ctx.beginPath(); ctx.moveTo(sx, cy + 6 * u); ctx.lineTo(sx - 1.5 * u + sw, cy - 1 * u); ctx.lineTo(sx + 1.5 * u + sw, cy - 1 * u); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ff5c8a';
      ctx.beginPath(); ctx.arc(cx + 6 * u, cy - 7 * u, 3.5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d8dde4';
      ctx.fillRect(cx - 9 * u, cy - 10 * u, 9 * u, 5 * u);
      break;
    }
    case 'pump': {
      hullBase(ctx, cx, cy, s, color, 'round');
      // A pumpjack: a beam that nods up and down on an A-frame while it pumps.
      const nod = working ? Math.sin(t * 3) * 0.35 : 0.15;
      ctx.strokeStyle = '#8a8f99'; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(cx - 5 * u, cy + 8 * u); ctx.lineTo(cx, cy - 4 * u); ctx.lineTo(cx + 5 * u, cy + 8 * u); ctx.stroke();
      ctx.save(); ctx.translate(cx, cy - 4 * u); ctx.rotate(nod);
      ctx.fillStyle = '#ffcf4a';
      ctx.fillRect(-11 * u, -1.8 * u, 22 * u, 3.6 * u);
      ctx.fillStyle = '#d8dde4';
      ctx.beginPath(); ctx.moveTo(-11 * u, -4 * u); ctx.lineTo(-14 * u, 0); ctx.lineTo(-11 * u, 4 * u); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#16120f';
      ctx.beginPath(); ctx.arc(cx - 10 * u, cy + 8 * u, 2.5 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'refinery': {
      hullBase(ctx, cx, cy, s, color);
      // Two storage tanks joined by a pipe, and a flare stack that burns while refining.
      for (const [ox, r0, c] of [[-5, 6, '#b08a6e'], [6, 4.5, '#ff5c8a']]) {
        ctx.fillStyle = '#1a1d24';
        ctx.beginPath(); ctx.arc(cx + ox * u, cy + 2 * u, (r0 + 1.2) * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(cx + ox * u, cy + 2 * u, r0 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(cx + (ox - r0 * 0.3) * u, cy + (2 - r0 * 0.3) * u, r0 * 0.35 * u, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#8a8f99';
      ctx.fillRect(cx + 7 * u, cy - 12 * u, 2.5 * u, 9 * u);
      if (working) {
        const fl = 3 + Math.sin(t * 14) * 1;
        ctx.fillStyle = '#ffcf4a';
        ctx.beginPath(); ctx.ellipse(cx + 8.2 * u, cy - 13 * u - fl * 0.5 * u, 1.6 * u, fl * u, 0, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'kiln': {
      hullBase(ctx, cx, cy, s, color);
      // A rotary kiln drum and a chimney that puffs while it works.
      ctx.save(); ctx.translate(cx - 2 * u, cy + 2 * u); ctx.rotate(-0.35);
      ctx.fillStyle = '#8f969f'; roundRect(ctx, -10 * u, -4 * u, 20 * u, 8 * u, 3 * u); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let k = -1; k <= 1; k++) ctx.fillRect((k * 6 - 0.8) * u, -4 * u, 1.6 * u, 8 * u);
      ctx.restore();
      ctx.fillStyle = '#5d636b'; ctx.fillRect(cx + 6 * u, cy - 12 * u, 4 * u, 9 * u);
      if (working) {
        const f = (t * 0.8) % 1;
        ctx.fillStyle = `rgba(220,225,232,${0.6 * (1 - f)})`;
        ctx.beginPath(); ctx.arc(cx + 8 * u + f * 4 * u, cy - 13 * u - f * 6 * u, (2 + f * 2.5) * u, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'tarworks': {
      hullBase(ctx, cx, cy, s, color);
      // A black tar tank over a burner, and a hopper of stone.
      ctx.fillStyle = '#1a1c21';
      ctx.beginPath(); ctx.arc(cx - 3 * u, cy + 1 * u, 7.5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); ctx.arc(cx - 3 * u, cy + 1 * u, 7.5 * u, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = working ? `rgba(255,${140 + Math.sin(t * 9) * 30},60,0.9)` : 'rgba(255,140,60,0.35)';
      ctx.fillRect(cx - 7 * u, cy + 9 * u, 8 * u, 2 * u);
      ctx.fillStyle = '#c9c1b4';
      ctx.beginPath(); ctx.moveTo(cx + 6 * u, cy - 9 * u); ctx.lineTo(cx + 12 * u, cy - 9 * u); ctx.lineTo(cx + 10 * u, cy - 2 * u); ctx.lineTo(cx + 8 * u, cy - 2 * u); ctx.closePath(); ctx.fill();
      break;
    }
    case 'roadworks': {
      hullBase(ctx, cx, cy, s, color);
      // A road roller: a striped drum and a small cab.
      ctx.fillStyle = '#ffcf4a'; roundRect(ctx, cx - 11 * u, cy - 1 * u, 13 * u, 9 * u, 3 * u); ctx.fill();
      ctx.save(); roundRect(ctx, cx - 11 * u, cy - 1 * u, 13 * u, 9 * u, 3 * u); ctx.clip();
      ctx.fillStyle = '#1a1c21';
      for (let k = -2; k < 4; k++) { ctx.beginPath(); ctx.moveTo(cx + (k * 5 - 11) * u, cy + 8 * u); ctx.lineTo(cx + (k * 5 - 8) * u, cy + 8 * u); ctx.lineTo(cx + (k * 5 - 3) * u, cy - 1 * u); ctx.lineTo(cx + (k * 5 - 6) * u, cy - 1 * u); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = '#d8dde4'; ctx.fillRect(cx + 3 * u, cy - 8 * u, 7 * u, 8 * u);
      ctx.fillStyle = '#33363d'; ctx.fillRect(cx + 4.5 * u, cy - 6.5 * u, 4 * u, 3 * u);
      break;
    }
    case 'armory': {
      hullBase(ctx, cx, cy, s, color);
      // Three brass rounds standing on a tray.
      ctx.fillStyle = '#2a2e38'; ctx.fillRect(cx - 10 * u, cy + 6 * u, 20 * u, 3 * u);
      for (const ox of [-6, 0, 6]) {
        ctx.fillStyle = '#e8c39e';
        ctx.fillRect(cx + (ox - 2.2) * u, cy - 3 * u, 4.4 * u, 9 * u);
        ctx.fillStyle = '#b8875a';
        ctx.beginPath(); ctx.moveTo(cx + (ox - 2.2) * u, cy - 3 * u); ctx.lineTo(cx + ox * u, cy - 9 * u); ctx.lineTo(cx + (ox + 2.2) * u, cy - 3 * u); ctx.closePath(); ctx.fill();
      }
      if (working) { ctx.fillStyle = 'rgba(232,195,158,0.5)'; ctx.fillRect(cx - 10 * u, cy + 10 * u, 20 * u * ((t * 0.5) % 1), 1.5 * u); }
      break;
    }
    case 'munitions': {
      hullBase(ctx, cx, cy, s, color);
      // Two missiles on an assembly rack.
      for (const ox of [-5, 5]) {
        ctx.fillStyle = '#ffcf4a';
        ctx.beginPath(); ctx.moveTo(cx + ox * u, cy - 9 * u); ctx.lineTo(cx + (ox + 3.5) * u, cy - 3 * u); ctx.lineTo(cx + (ox + 3.5) * u, cy + 7 * u);
        ctx.lineTo(cx + (ox - 3.5) * u, cy + 7 * u); ctx.lineTo(cx + (ox - 3.5) * u, cy - 3 * u); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2a2e38';
        ctx.fillRect(cx + (ox - 3.5) * u, cy + 1 * u, 7 * u, 2 * u);
      }
      if (working) { ctx.fillStyle = 'rgba(255,207,74,0.5)'; ctx.fillRect(cx - 10 * u, cy + 9 * u, 20 * u * ((t * 0.5) % 1), 2 * u); }
      break;
    }
    case 'silo': {
      hullBase(ctx, cx, cy, s, color, 'round');
      // A blast hatch; a missile tip shows when loaded.
      ctx.fillStyle = '#1a1d24';
      ctx.beginPath(); ctx.arc(cx, cy, 8.5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffcf4a'; ctx.lineWidth = 1.5 * u; ctx.setLineDash([3 * u, 2.5 * u]);
      ctx.beginPath(); ctx.arc(cx, cy, 8.5 * u, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      if (!b || (b.stock && siloReady(b))) {
        ctx.fillStyle = '#d8dde4';
        ctx.beginPath(); ctx.arc(cx, cy, 4.5 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(cx, cy, 2 * u, 0, Math.PI * 2); ctx.fill();
      }
      if (b && b.reload > 0) {
        ctx.strokeStyle = color; ctx.lineWidth = 2 * u;
        ctx.beginPath(); ctx.arc(cx, cy, 11 * u, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - b.reload / BDEFS.silo.missile.reload)); ctx.stroke();
      }
      break;
    }
    case 'ramp': {
      // A stepped slope rising to the north.
      ctx.fillStyle = 'rgba(20,10,5,0.3)';
      ctx.fillRect(cx - 10 * u, cy - 9 * u, 22 * u, 22 * u);
      const g = ctx.createLinearGradient(0, cy + 11 * u, 0, cy - 11 * u);
      g.addColorStop(0, '#a86b44'); g.addColorStop(1, '#e4b67f');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 11 * u, cy - 11 * u, 22 * u, 22 * u);
      ctx.fillStyle = 'rgba(40,20,8,0.45)';
      for (let k = 0; k < 4; k++) ctx.fillRect(cx - 8 * u, cy + (7 - k * 5) * u, 16 * u, 2 * u);
      ctx.fillStyle = THEME.cliffBottom;
      ctx.fillRect(cx - 11 * u, cy - 11 * u, 3 * u, 22 * u);
      ctx.fillRect(cx + 8 * u, cy - 11 * u, 3 * u, 22 * u);
      ctx.strokeStyle = color; ctx.lineWidth = 2 * u;
      ctx.strokeRect(cx - 11 * u, cy - 11 * u, 22 * u, 22 * u);
      break;
    }
    // Bunker, Disruptor Tower and Mortar Pit: drawn in a three-quarter view (top and front faces) so
    // they sit with the 3D building art until their own art is made.
    case 'bunker': {
      const w = s * 0.84, top = s * 0.42, face = s * 0.24, x0 = cx - w / 2, y0 = cy - s * 0.3;
      ctx.fillStyle = 'rgba(20,10,5,0.32)';
      roundRect(ctx, x0 + s * 0.05, y0 + s * 0.12, w, top + face, s * 0.14); ctx.fill();
      ctx.fillStyle = '#5f646b'; roundRect(ctx, x0, y0 + top * 0.55, w, top * 0.45 + face, s * 0.12); ctx.fill(); // front face
      ctx.fillStyle = '#9ca2a8'; roundRect(ctx, x0, y0, w, top, s * 0.14); ctx.fill(); // roof
      ctx.fillStyle = '#b6bbc0'; roundRect(ctx, x0 + s * 0.06, y0 + s * 0.04, w - s * 0.12, top * 0.3, s * 0.06); ctx.fill();
      // The firing slit, flashing when its warbots shoot.
      const slitY = y0 + top + face * 0.32, hot = b && b.flash && S.time - b.flash < 0.12;
      ctx.fillStyle = hot ? '#fff3b0' : '#16181d';
      roundRect(ctx, cx - w * 0.36, slitY, w * 0.72, face * 0.3, s * 0.03); ctx.fill();
      ctx.fillStyle = color; ctx.fillRect(x0 + s * 0.06, y0 + top * 0.82, w - s * 0.12, Math.max(2, s * 0.05)); // team stripe
      const n = b && b.garrison ? b.garrison.length : 0;
      for (let k = 0; k < 2; k++) {
        ctx.fillStyle = k < n ? color : 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.arc(cx + (k ? 0.12 : -0.12) * s, y0 + top * 0.42, s * 0.05, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'disruptor': {
      const by = cy + s * 0.18, glow = b && b.flash ? Math.max(0, 1 - (S.time - b.flash) / 0.6) : 0;
      ctx.fillStyle = 'rgba(20,10,5,0.32)';
      ctx.beginPath(); ctx.ellipse(cx + s * 0.05, by + s * 0.08, s * 0.36, s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a4f58'; roundRect(ctx, cx - s * 0.32, by - s * 0.08, s * 0.64, s * 0.2, s * 0.06); ctx.fill(); // plinth
      ctx.fillStyle = '#7a808a'; ctx.beginPath(); ctx.ellipse(cx, by - s * 0.08, s * 0.32, s * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color; ctx.fillRect(cx - s * 0.28, by + s * 0.04, s * 0.56, Math.max(2, s * 0.045));
      ctx.fillStyle = '#c7ccd2'; ctx.fillRect(cx - s * 0.045, cy - s * 0.38, s * 0.09, s * 0.5); // mast
      for (let k = 0; k < 3; k++) { // coils
        const yy = cy - s * (0.26 - k * 0.12);
        ctx.strokeStyle = glow > 0 ? `rgba(160,225,255,${0.6 + 0.4 * glow})` : '#6fa7c4'; ctx.lineWidth = Math.max(1.5, s * 0.05);
        ctx.beginPath(); ctx.ellipse(cx, yy, s * (0.17 - k * 0.025), s * 0.05, 0, 0, Math.PI * 2); ctx.stroke();
      }
      const orb = ctx.createRadialGradient(cx, cy - s * 0.42, 0, cx, cy - s * 0.42, s * (0.12 + 0.1 * glow));
      orb.addColorStop(0, '#ffffff'); orb.addColorStop(0.45, '#8fd8ff'); orb.addColorStop(1, 'rgba(143,216,255,0)');
      ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(cx, cy - s * 0.42, s * (0.12 + 0.1 * glow), 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'mortar': {
      const py = cy + s * 0.08, rx = s * 0.4, ry = s * 0.26;
      ctx.fillStyle = 'rgba(20,10,5,0.3)';
      ctx.beginPath(); ctx.ellipse(cx + s * 0.04, py + s * 0.06, rx + s * 0.04, ry + s * 0.04, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2f26'; ctx.beginPath(); ctx.ellipse(cx, py, rx * 0.8, ry * 0.75, 0, 0, Math.PI * 2); ctx.fill(); // the pit
      for (let k = 0; k < 12; k++) { // sandbags round the rim
        const a = (k / 12) * Math.PI * 2, bx = cx + Math.cos(a) * rx * 0.9, byy = py + Math.sin(a) * ry * 0.9;
        ctx.fillStyle = k % 2 ? '#b9a27a' : '#a68f68';
        ctx.beginPath(); ctx.ellipse(bx, byy, s * 0.085, s * 0.055, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(cx, py + ry * 0.9, s * 0.085, s * 0.055, 0, 0, Math.PI * 2); ctx.fill();
      // The tube: tilted up and turned toward its last target.
      const a = b && b.aim !== undefined ? b.aim : -Math.PI / 4, len = s * 0.34;
      const tx = cx + Math.cos(a) * len * 0.55, ty = py + Math.sin(a) * len * 0.35 - len * 0.75;
      ctx.strokeStyle = '#2a2d33'; ctx.lineWidth = s * 0.13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.strokeStyle = '#5c616a'; ctx.lineWidth = s * 0.07;
      ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.fillStyle = '#1b1d22'; ctx.beginPath(); ctx.arc(tx, ty, s * 0.05, 0, Math.PI * 2); ctx.fill();
      if (b && b.flash && S.time - b.flash < 0.15) { ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(tx, ty, s * 0.1, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'turret': {
      hullBase(ctx, cx, cy, s, color, 'round');
      const a = b ? b.aim : -Math.PI / 2;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      ctx.fillStyle = '#d8dde4';
      ctx.fillRect(0, -2.5 * u, 14 * u, 5 * u);
      ctx.fillStyle = color;
      ctx.fillRect(11 * u, -2.5 * u, 3 * u, 5 * u);
      ctx.restore();
      ctx.fillStyle = THEME.hullHi;
      ctx.beginPath(); ctx.arc(cx, cy, 6.5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(cx, cy, 2.5 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'minigun': {
      // (until its 3D art loads) a square nest with a cluster of six short barrels on a turning mount
      hullBase(ctx, cx, cy, s, color, 'square');
      const a = b && b.aim !== undefined ? b.aim : -Math.PI / 4;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      ctx.fillStyle = '#2b2f33';
      ctx.fillRect(-4 * u, -4.5 * u, 9 * u, 9 * u);
      ctx.fillStyle = '#9aa1a8';
      for (const dy of [-2.6, -0.9, 0.9, 2.6]) ctx.fillRect(4 * u, (dy - 0.6) * u, 9 * u, 1.2 * u);
      ctx.fillStyle = color;
      ctx.fillRect(-4 * u, -4.5 * u, 2 * u, 9 * u);
      ctx.restore();
      break;
    }
  }
}

/** Is the barrier (Wall or Gate) at tile (x, y) its owner's? */
function barrierAt(x, y, owner) {
  if (!inMap(x, y)) return null;
  const id = S.bAt[tIdx(x, y)], n = id ? getE(id) : null;
  return n && !n.dead && n.owner === owner && BDEFS[n.type].barrier ? n : null;
}

/**
 * The way a Gate's road runs through it: 'v' (north-south, so the gate stands in an east-west wall) or
 * 'h'. From the roads beside it, else the wall it stands in.
 */
function gateLane(g) {
  const road = (di, dj) => inMap(g.x + di, g.y + dj) && roadLike(tIdx(g.x + di, g.y + dj));
  const rv = (road(0, -1) ? 1 : 0) + (road(0, 1) ? 1 : 0), rh = (road(-1, 0) ? 1 : 0) + (road(1, 0) ? 1 : 0);
  if (rv !== rh) return rv > rh ? 'v' : 'h';
  if (barrierAt(g.x + 1, g.y, g.owner) || barrierAt(g.x - 1, g.y, g.owner)) return 'v';
  if (barrierAt(g.x, g.y + 1, g.owner) || barrierAt(g.x, g.y - 1, g.owner)) return 'h';
  return 'v';
}

/** Is a friendly bot passing through Gate g (its barrier lifts)? */
function gateOpen(g) {
  for (const v of S.bots) if (!v.dead && !v.inside && v.owner === g.owner && Math.abs(v.x - (g.x + 0.5)) < 0.9 && Math.abs(v.y - (g.y + 0.5)) < 0.9) return true;
  return false;
}

/** Which way a Viaduct's span leaves its abutment b: [dx, dy] (east when it isn't known yet). */
/**
 * Roads joining a Viaduct's abutment from the sides or behind (any of the three sides the span doesn't leave
 * from): the road's surface carries on across the abutment's curb onto its deck, so it reads as one road and not
 * a road that stops at a concrete block. Drawn over the abutment, in the joining road's own surface.
 */
function viaductJoins(ctx, b, cx, cy, s) {
  const [ax, ay] = viaductDir(b), t = tIdx(b.x, b.y), k = s / TP, joins = [];
  for (const [di, dj] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    if (di === ax && dj === ay) continue; // (the span's own side)
    const i = b.x + di, j = b.y + dj;
    if (!inMap(i, j)) continue;
    const n = tIdx(i, j);
    if (!roadLike(n) || !canStep(t, n)) continue;
    joins.push([di, dj, ROAD_LOOK[S.pave[n] || 1] || ROAD_LOOK[1]]);
  }
  if (!joins.length) return;
  // The arms from the abutment's edges in to its middle, where the deck is, and a junction there (as a road tile
  // draws one): the edges first, then the surfaces over them, so arms meeting in the middle read as one crossing.
  const best = joins.reduce((a, j) => (j[2].w >= a.w ? j[2] : a), joins[0][2]);
  for (const layer of ['edge', 'fill']) {
    for (const [di, dj, look] of joins) {
      const ww = look.w * k + (layer === 'edge' ? 4 * k : 0);
      ctx.fillStyle = look[layer];
      if (di) ctx.fillRect(di > 0 ? cx : cx - s / 2, cy - ww / 2, s / 2, ww);
      else ctx.fillRect(cx - ww / 2, dj > 0 ? cy : cy - s / 2, ww, s / 2);
    }
    const ww = best.w * k + (layer === 'edge' ? 4 * k : 0);
    ctx.fillStyle = best[layer];
    ctx.fillRect(cx - ww / 2, cy - ww / 2, ww, ww);
  }
}

/**
 * Track through a Rail Station (railThru, world.js): drawn over the station's image, the track coming in from each side
 * it joins, a short way into the building, to a dark doorway in its wall where the line runs on under the shed (the
 * whole track is drawn on the ground beneath it too). Graded for the time of day like the ground; at night the
 * doorways glow with the shed's lamps. So a glance shows which stations the line runs through.
 */
const THRU_IN = 0.24; // (how far the track shows into the station's tile, in tiles, before its doorway)
function stationThru(ctx, b, cx, cy, s) {
  if (!b.built || typeof railThru !== 'function') return;
  const t = tIdx(b.x, b.y);
  if (!railThru(t)) return;
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([di, dj]) => inMap(b.x + di, b.y + dj) && railStep(t, tIdx(b.x + di, b.y + dj)));
  if (!sides.length) return;
  const night = typeof TOD !== 'undefined' && TOD.active && TOD.state ? TOD.state : null, lit = night ? night.lights || 0 : 0;
  // A colour as the time of day lights it (the ground's grade, todGrade's out = in × mul + add).
  const tone = (r, g, bl, a = 1) => {
    const m = night ? night.mul : [1, 1, 1], ad = night ? night.add : [0, 0, 0], c = (v, k) => Math.round(Math.max(0, Math.min(255, v * m[k] + ad[k] * 255)));
    return `rgba(${c(r, 0)},${c(g, 1)},${c(bl, 2)},${a})`;
  };
  for (const [di, dj] of sides) {
    // In the station's frame: along = into the station from its edge on this side, across = sideways.
    const ex = cx + di * s / 2, ey = cy + dj * s / 2, ax = -di, ay = -dj, px = -dj, py = di;
    const at = (f, o) => [ex + ax * f * s + px * o * s, ey + ay * f * s + py * o * s];
    const band = (o, wide, f0, f1, col) => {
      const [x0, y0] = at(f0, o - wide / 2), [x1, y1] = at(f1, o + wide / 2);
      ctx.fillStyle = col; ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    };
    band(0, 0.44, 0, THRU_IN, tone(38, 44, 52, 0.72)); // (the bed)
    for (let k = 0; k < 3; k++) band(0, 0.5, 0.03 + k * 0.075, 0.06 + k * 0.075, tone(24, 28, 33, 0.9)); // (sleepers)
    for (const o of [-0.18, 0.18]) { band(o, 0.07, 0, THRU_IN, tone(11, 13, 16, 0.95)); band(o, 0.035, 0, THRU_IN, tone(185, 196, 204)); } // (the rails)
    // The doorway: a dark mouth across the track where it goes in, under a lintel; lit from inside at night.
    band(0, 0.5, THRU_IN, THRU_IN + 0.05, 'rgba(8,10,14,0.85)');
    if (lit > 0.05) band(0, 0.36, THRU_IN + 0.01, THRU_IN + 0.04, `rgba(255,207,122,${(0.8 * lit).toFixed(3)})`);
    band(0, 0.56, THRU_IN - 0.02, THRU_IN, tone(90, 96, 106));
  }
}

function viaductDir(b) {
  const far = b && b.link ? getE(b.link) : null;
  const to = far ? far.y * S.W + far.x : b && b.viaTo >= 0 ? b.viaTo : -1;
  if (!b || to < 0 || b.x === undefined) return [1, 0];
  const tx = to % S.W, ty = (to / S.W) | 0;
  return [Math.sign(tx - b.x), Math.sign(ty - b.y)];
}

/**
 * A Pulse Turret's searchlight at dusk and night: a cone of white light along the ground ahead of its gun
 * (b.aim, so it sweeps as the turret scans and swings onto whatever it fires at), brightest where it
 * lands. From the gun head's height on the 3D art, near the middle of the tile otherwise.
 */
function drawSearchlight(ctx, b, ox, oy, z) {
  const k = TOD.state.lights;
  if (!(k > 0.01)) return;
  const a = b.aim ?? Math.PI / 4, art = artFor(b.type, b.owner);
  const lift = art && art.anchor ? 0.18 : 0; // the head stands a little above the pad on the 3D art
  const cx = ox + (b.x + 0.5) * z, cy = oy + (b.y + 0.5 - lift) * z, len = z * 4.4, half = 0.3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = k * 0.9;
  ctx.translate(cx, cy);
  ctx.rotate(a);
  const g = ctx.createLinearGradient(z * 0.3, 0, len, 0);
  g.addColorStop(0, 'rgba(255,250,228,0.34)');
  g.addColorStop(0.55, 'rgba(255,246,214,0.16)');
  g.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(z * 0.3, -z * 0.06);
  ctx.lineTo(len * Math.cos(half), -len * Math.sin(half));
  ctx.quadraticCurveTo(len * 1.08, 0, len * Math.cos(half), len * Math.sin(half));
  ctx.lineTo(z * 0.3, z * 0.06);
  ctx.closePath();
  ctx.fill();
  // The bright spot where the beam meets the ground.
  const sx = len * 0.72, r = z * 0.9, spot = ctx.createRadialGradient(sx, 0, 0, sx, 0, r);
  spot.addColorStop(0, 'rgba(255,252,236,0.32)');
  spot.addColorStop(1, 'rgba(255,248,224,0)');
  ctx.fillStyle = spot;
  ctx.beginPath(); ctx.ellipse(sx, 0, r, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/**
 * Walls and Gates from the 3D set (renderer/walls; keys in WALL_PIECES). A Wall tile is layered on one
 * canvas: an arm toward each joined neighbour (north, west, east), then a post, or on every other tile of a
 * straight run a hub, then the south arm. A Wall joins a Gate only along the Gate's own wall line. A Gate
 * is one image across its wall, its steel blast door slid open while one of its owner's bots goes through. Every
 * now and then arcs crackle along the razor wire on top (six frames of light, the same by day and night).
 */
function drawBarrierArt(ctx, type, cx, cy, s, owner, b) {
  const has = b && b.x !== undefined, piece = (k) => artFor(k, owner);
  const layers = [];
  if (type === 'gate') {
    const lane = has ? gateLane(b) : 'v';
    layers.push(`gate-${lane === 'v' ? 'ew' : 'ns'}-${has && gateOpen(b) ? 'open' : 'closed'}`);
  } else {
    const joins = (di, dj) => {
      if (!has) return dj === 0; // the build menu's icon: a stretch of wall
      const n = barrierAt(b.x + di, b.y + dj, owner);
      return !!n && (n.type !== 'gate' || (gateLane(n) === 'v') === (dj === 0));
    };
    let N = joins(0, -1), E = joins(1, 0), Sd = joins(0, 1), W = joins(-1, 0), alone = false;
    if (has && !N && !E && !Sd && !W) {
      // A Wall on its own fills its tile as a full section rather than a lone post: across whatever
      // it stands between (cliffs, water, rock or buildings on two sides), east-west otherwise.
      const shut = (di, dj) => { const i = b.x + di, j = b.y + dj; if (!inMap(i, j)) return 1; const t = tIdx(i, j); return S.bAt[t] || !walkable(t) || !canStep(tIdx(b.x, b.y), t) ? 1 : 0; };
      if (shut(0, -1) + shut(0, 1) > shut(-1, 0) + shut(1, 0)) { N = Sd = true; } else { E = W = true; }
      alone = true;
    }
    if (N) layers.push('wall-n');
    if (W) layers.push('wall-w');
    if (E) layers.push('wall-e');
    const ew = E && W && !N && !Sd, ns = N && Sd && !E && !W;
    layers.push((ew || ns) && has && (alone || (b.x + b.y) % 2 === 1) ? (ew ? 'wall-hub-ew' : 'wall-hub-ns') : 'wall-post');
    if (Sd) layers.push('wall-s');
  }
  // Sparks: a 0.4 s burst every 3 to 7 seconds, each tile on its own beat.
  let spark = -1;
  if (has && b.built) {
    const period = 3 + 4 * hash2(b.x, b.y, 91), ph = (R.time + period * hash2(b.y, b.x, 37)) % period;
    if (ph < 0.4) spark = Math.floor(ph / 0.4 * 6);
  }
  // A lone Wall: its section gets a pillar at each end (the far one drawn first, the near one last).
  const ends = type !== 'gate' && has && layers.includes('wall-hub-ew') && !barrierAt(b.x - 1, b.y, owner) && !barrierAt(b.x + 1, b.y, owner) && !barrierAt(b.x, b.y - 1, owner) && !barrierAt(b.x, b.y + 1, owner) ? [[-0.38, 0], [0.38, 0]]
    : type !== 'gate' && has && layers.includes('wall-hub-ns') && !barrierAt(b.x - 1, b.y, owner) && !barrierAt(b.x + 1, b.y, owner) && !barrierAt(b.x, b.y - 1, owner) && !barrierAt(b.x, b.y + 1, owner) ? [[0, -0.38], [0, 0.38]] : null;
  const post = ends && piece('wall-post');
  if (post) { const [dx, dy] = ends[0]; drawArt(ctx, post, cx + dx * s, cy + dy * s, s); }
  for (const k of layers) {
    const art = piece(k);
    if (!art) continue;
    drawArt(ctx, art, cx, cy, s);
    const sp = spark >= 0 && ART[`${k}@${artTeam(owner)}-spark-f${spark}`];
    if (sp) drawArt(ctx, sp, cx, cy, s);
  }
  if (post) { const [dx, dy] = ends[1]; drawArt(ctx, post, cx + dx * s, cy + dy * s, s); }
}

/**
 * Walls and Gates: raised Cement blocks that join up with the Walls and Gates beside them (same
 * owner), with a team-coloured stripe along the top. A Gate is a gap in the wall with the road
 * running through it and a barrier arm that lifts while one of its owner's bots goes through.
 */
function drawBarrier(ctx, type, cx, cy, s, owner, b) {
  const color = PLAYER_COLORS[owner];
  const has = b && b.x !== undefined;
  const link = (di, dj) => {
    if (!has || !inMap(b.x + di, b.y + dj)) return false;
    const n = S.bAt[tIdx(b.x + di, b.y + dj)] ? getE(S.bAt[tIdx(b.x + di, b.y + dj)]) : null;
    return !!n && n.owner === owner && !!BDEFS[n.type].barrier;
  };
  const roadAt = (di, dj) => has && inMap(b.x + di, b.y + dj) && roadLike(tIdx(b.x + di, b.y + dj));
  // [north, east, south, west]
  let c = [link(0, -1), link(1, 0), link(0, 1), link(-1, 0)];
  if (!has) c = [false, true, false, true]; // menu icon: a stretch of wall
  const half = s / 2, a = s * 0.3, h = s * 0.2, x0 = cx - half, y0 = cy - half;
  const rects = [];
  let lane = null; // a Gate's passage: 'v' (road runs north-south) or 'h'
  if (type === 'gate') {
    const rv = (roadAt(0, -1) ? 1 : 0) + (roadAt(0, 1) ? 1 : 0), rh = (roadAt(-1, 0) ? 1 : 0) + (roadAt(1, 0) ? 1 : 0);
    lane = rv > rh ? 'v' : rh > rv ? 'h' : (c[1] || c[3]) ? 'v' : (c[0] || c[2]) ? 'h' : 'v';
    // Road surface through the gap.
    const rw = s * 0.44;
    ctx.fillStyle = todColor('#5d636b');
    if (lane === 'v') ctx.fillRect(cx - rw / 2 - 2, y0, rw + 4, s); else ctx.fillRect(x0, cy - rw / 2 - 2, s, rw + 4);
    ctx.fillStyle = todColor('#b9bec5');
    if (lane === 'v') ctx.fillRect(cx - rw / 2, y0, rw, s); else ctx.fillRect(x0, cy - rw / 2, s, rw);
    // Two pillars either side of the road, reaching out to the wall on each side.
    const p = s * 0.24;
    if (lane === 'v') { rects.push([x0, cy - a, p, a * 2], [x0 + s - p, cy - a, p, a * 2]); }
    else { rects.push([cx - a, y0, a * 2, p], [cx - a, y0 + s - p, a * 2, p]); }
  } else {
    rects.push([cx - a, cy - a, a * 2, a * 2]);
    if (c[0]) rects.push([cx - a, y0, a * 2, half]);
    if (c[2]) rects.push([cx - a, cy, a * 2, half]);
    if (c[3]) rects.push([x0, cy - a, half, a * 2]);
    if (c[1]) rects.push([cx, cy - a, half, a * 2]);
  }
  // Shadow, the front face (the block's base, seen below the raised top) and the top.
  ctx.fillStyle = 'rgba(10,8,6,0.3)';
  for (const r of rects) ctx.fillRect(r[0] + s * 0.06, r[1] + s * 0.05, r[2], r[3]);
  ctx.fillStyle = todColor('#6e7177');
  for (const r of rects) ctx.fillRect(r[0], r[1], r[2], r[3]);
  ctx.fillStyle = todColor('#4f5257');
  for (const r of rects) ctx.fillRect(r[0], r[1] + r[3] - Math.min(h * 0.45, r[3] * 0.4), r[2], Math.min(h * 0.45, r[3] * 0.4));
  ctx.fillStyle = todColor('#c3c6cb');
  for (const r of rects) ctx.fillRect(r[0], r[1] - h, r[2], r[3]);
  // Block joints and a light top edge.
  ctx.strokeStyle = 'rgba(80,84,92,0.55)';
  ctx.lineWidth = Math.max(1, s * 0.025);
  ctx.beginPath();
  for (const r of rects) {
    if (r[2] >= r[3]) for (let k = 1; k < 3; k++) { const x = r[0] + (r[2] * k) / 3; ctx.moveTo(x, r[1] - h); ctx.lineTo(x, r[1] - h + r[3]); }
    else for (let k = 1; k < 3; k++) { const y = r[1] - h + (r[3] * k) / 3; ctx.moveTo(r[0], y); ctx.lineTo(r[0] + r[2], y); }
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (const r of rects) ctx.fillRect(r[0], r[1] - h, r[2], Math.max(1, s * 0.03));
  // The owner's stripe along the top.
  const st = Math.max(1.5, s * 0.07);
  ctx.fillStyle = color;
  if (type === 'gate') {
    for (const r of rects) {
      if (lane === 'v') ctx.fillRect(r[0], cy - h - st / 2, r[2], st);
      else ctx.fillRect(cx - st / 2, r[1] - h, st, r[3]);
    }
    // Gate posts: taller, darker blocks either side of the road, each with a light in the owner's colour.
    const pw = s * 0.24, ph = h * 0.9, posts = lane === 'v'
      ? [[x0, cy - a * 1.05, pw, a * 2.1], [x0 + s - pw, cy - a * 1.05, pw, a * 2.1]]
      : [[cx - a * 1.05, y0, a * 2.1, pw], [cx - a * 1.05, y0 + s - pw, a * 2.1, pw]];
    for (const r of posts) {
      ctx.fillStyle = todColor('#3d4045');
      ctx.fillRect(r[0], r[1] - h, r[2], r[3] + h);
      ctx.fillStyle = todColor('#8e939b');
      ctx.fillRect(r[0], r[1] - h - ph, r[2], r[3]);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(r[0], r[1] - h - ph, r[2], Math.max(1, s * 0.03));
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(r[0] + r[2] / 2, r[1] + r[3] / 2 - h - ph, Math.max(1.5, s * 0.06), 0, Math.PI * 2); ctx.fill();
    }
    // The barrier arm: across the road, or lifted while a friendly bot passes.
    let open = false;
    if (has) for (const v of S.bots) if (!v.dead && !v.inside && v.owner === owner && Math.abs(v.x - (b.x + 0.5)) < 0.9 && Math.abs(v.y - (b.y + 0.5)) < 0.9) { open = true; break; }
    const len = s - pw * 2, bh = Math.max(2, s * 0.09);
    ctx.save();
    if (lane === 'v') { ctx.translate(x0 + pw, cy - h * 1.2); if (open) ctx.rotate(-1.2); }
    else { ctx.translate(cx, y0 + pw - h * 1.2); ctx.rotate(Math.PI / 2); if (open) ctx.rotate(-1.2); }
    ctx.fillStyle = todColor('#f2f2f2');
    ctx.fillRect(0, -bh / 2, len, bh);
    ctx.fillStyle = color;
    for (let k = 0; k < 4; k++) if (k % 2 === 0) ctx.fillRect((len * k) / 4, -bh / 2, len / 4, bh);
    ctx.restore();
  } else {
    ctx.fillRect(cx - st / 2, cy - h - st / 2, st, st);
    if (c[0]) ctx.fillRect(cx - st / 2, y0 - h, st, half);
    if (c[2]) ctx.fillRect(cx - st / 2, cy - h, st, half);
    if (c[3]) ctx.fillRect(x0, cy - h - st / 2, half, st);
    if (c[1]) ctx.fillRect(cx, cy - h - st / 2, half, st);
  }
  // Cracks once it has taken a beating.
  if (b && b.built && b.armor < BDEFS[type].armor * 0.6) {
    ctx.strokeStyle = 'rgba(30,30,34,0.75)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    const r = rects[0];
    ctx.moveTo(r[0] + r[2] * 0.2, r[1] - h + r[3] * 0.15); ctx.lineTo(r[0] + r[2] * 0.45, r[1] - h + r[3] * 0.5); ctx.lineTo(r[0] + r[2] * 0.35, r[1] - h + r[3] * 0.85);
    if (b.armor < BDEFS[type].armor * 0.3) { ctx.moveTo(r[0] + r[2] * 0.8, r[1] - h + r[3] * 0.2); ctx.lineTo(r[0] + r[2] * 0.6, r[1] - h + r[3] * 0.55); }
    ctx.stroke();
  }
}

/** A megastructure going up: its square marked out, the finished thing rising out of it as it's built, the site's crates at its door. */
function drawMegaSite(ctx, type, cx, cy, s, owner, b) {
  const F = BDEFS[type].foot, w = F * s, color = PLAYER_COLORS[owner];
  ctx.fillStyle = 'rgba(40,25,15,0.22)'; ctx.fillRect(cx - w / 2, cy - w / 2, w, w);
  ctx.setLineDash([s * 0.16, s * 0.1]); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.strokeRect(cx - w / 2 + 2, cy - w / 2 + 2, w - 4, w - 4); ctx.setLineDash([]);
  const stub = { built: true, garrison: [], stock: {}, aim: -Math.PI / 4, x: b.x, y: b.y };
  ctx.save(); ctx.globalAlpha = 0.22; drawBuilding(ctx, type, cx, cy, s, owner, stub); ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w * 1.5, cy + w * 0.5 - w * 1.4 * b.progress, w * 3, w * 3); ctx.clip();
  ctx.globalAlpha = 0.9; drawBuilding(ctx, type, cx, cy, s, owner, stub);
  ctx.restore();
  const art = artFor('site', owner);
  if (art) drawArt(ctx, art, cx - w / 2 + s * 0.5, cy - w / 2 + s * 0.5, s);
  const bw = w * 0.8;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(cx - bw / 2, cy + w * 0.46, bw, Math.max(3, s * 0.1));
  ctx.fillStyle = color; ctx.fillRect(cx - bw / 2, cy + w * 0.46, bw * b.progress, Math.max(3, s * 0.1));
}

function drawSite(ctx, type, cx, cy, s, owner, b) {
  const color = PLAYER_COLORS[owner];
  const art = artFor('site', owner);
  if (art) drawArt(ctx, art, cx, cy, s);
  else {
    const w = s * 0.8;
    ctx.fillStyle = 'rgba(40,25,15,0.25)';
    roundRect(ctx, cx - w / 2, cy - w / 2, w, w, s * 0.1); ctx.fill();
    ctx.setLineDash([s * 0.1, s * 0.07]);
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, s * 0.05);
    roundRect(ctx, cx - w / 2, cy - w / 2, w, w, s * 0.1); ctx.stroke();
    ctx.setLineDash([]);
    // Ghost of the finished building, revealed as construction progresses.
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - s, cy + s * 0.45 - s * 0.9 * b.progress, s * 2, s * 2); ctx.clip();
    ctx.globalAlpha = 0.85;
    drawBuilding(ctx, type, cx, cy, s, owner, { built: true, garrison: [], stock: {}, aim: -Math.PI / 2, x: b.x, y: b.y, mdAxis: b.mdAxis });
    ctx.restore();
    ctx.globalAlpha = 1;
    // delivered materials
    let k = 0;
    for (const g in b.stock) {
      for (let n = 0; n < b.stock[g] && k < 8; n++, k++) {
        ctx.fillStyle = GOOD[g].color;
        ctx.fillRect(cx - w / 2 + 2 + (k % 4) * s * 0.11, cy + w / 2 - s * 0.12 - Math.floor(k / 4) * s * 0.1, s * 0.08, s * 0.08);
      }
    }
  }
  // progress bar
  const bw = s * 0.8;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(cx - bw / 2, cy + s * 0.48, bw, Math.max(3, s * 0.09));
  ctx.fillStyle = color;
  ctx.fillRect(cx - bw / 2, cy + s * 0.48, bw * b.progress, Math.max(3, s * 0.09));
}

/* ------------------------------------------------------------------ bots */

/**
 * Railway track on the baked map: sleepers and two rails toward every joined neighbour (a level
 * crossing over a road keeps the road showing between the rails).
 */
/** Draw art image `art` over tile (x, y), turned `quarter` quarter-turns clockwise. */
function drawTileArt(ctx, art, x, y, quarter) {
  if (!art) return; // (an image that failed to load: each canyon lip, say, can be missing by itself)
  const img = artMip(art, TP * (ctx.hdScale || 1) * (R.drawScale || 1));
  if (!quarter) { ctx.drawImage(img, x, y, TP, TP); return; }
  ctx.save(); ctx.translate(x + TP / 2, y + TP / 2); ctx.rotate((quarter * Math.PI) / 2);
  ctx.drawImage(img, -TP / 2, -TP / 2, TP, TP);
  ctx.restore();
}

/**
 * Which track piece tile t needs, and how far to turn it (quarter turns clockwise), from the art's
 * pieces: straight (west–east), curve (west–south), tee (west–east and south), cross, end (track from
 * the west), and a level crossing (track west–east over a road running north–south). Null for no track.
 */
function railPiece(t) {
  const i = t % S.W, j = (t / S.W) | 0;
  const has = (di, dj) => {
    if (!inMap(i + di, j + dj)) return false;
    const u = tIdx(i + di, j + dj);
    return railStep(t, u) || (S.bAt[t] > 0 && viaLink(t) >= 0 && Math.sign((viaLink(t) % S.W) - i) === di && Math.sign(((viaLink(t) / S.W) | 0) - j) === dj);
  };
  const N = has(0, -1), E = has(1, 0), So = has(0, 1), Wd = has(-1, 0), n = N + E + So + Wd;
  if (S.road[t] && n <= 2 && !((N || So) && (E || Wd))) return { key: 'rail-level-crossing', q: N || So ? 1 : 0 };
  if (n === 0) return { key: 'rail-straight', q: 0 };
  if (n === 1) return { key: 'rail-end', q: Wd ? 0 : N ? 1 : E ? 2 : 3 };
  if (n === 2) {
    if (E && Wd) return { key: 'rail-straight', q: 0 };
    if (N && So) return { key: 'rail-straight', q: 1 };
    return { key: 'rail-curve', q: Wd && So ? 0 : N && Wd ? 1 : E && N ? 2 : 3 };
  }
  if (n === 3) return { key: 'rail-tee', q: !N ? 0 : !E ? 1 : !So ? 2 : 3 };
  return { key: 'rail-cross', q: 0 };
}

function drawRail(ctx, i, j, x, y, t) {
  const pc = ART['rail-straight'] ? railPiece(t) : null;
  if (pc && ART[pc.key]) { if (!railStair(t, pc)) drawTileArt(ctx, ART[pc.key], x, y, pc.q); drawTrackPower(ctx, x, y, TP, pc, t); return; } // (a staircase's curve: its own straight bed, drawTrackPower)
  const dirs = [];
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    if (railStep(t, tIdx(i + di, j + dj))) dirs.push([di, dj]);
  }
  if (!dirs.length) dirs.push([1, 0], [-1, 0]);
  const c = TP / 2, road = S.road[t];
  for (const [di, dj] of dirs) {
    // Sleepers across the half-tile toward this neighbour.
    ctx.fillStyle = road ? 'rgba(70,74,82,0.85)' : bridgeable(t) ? '#33271e' : '#5e4a3a';
    for (let k = 0; k < 3; k++) {
      const f = (k + 0.5) / 3 * 0.5;
      const sx = x + c + di * TP * f, sy = y + c + dj * TP * f;
      if (di) ctx.fillRect(sx - 2, y + c - 9, 4, 18); else ctx.fillRect(x + c - 9, sy - 2, 18, 4);
    }
  }
  for (const [di, dj] of dirs) {
    for (const off of [-5.5, 5.5]) {
      ctx.strokeStyle = 'rgba(20,20,24,0.55)'; ctx.lineWidth = 3;
      ctx.beginPath();
      if (di) { ctx.moveTo(x + c, y + c + off + 1); ctx.lineTo(x + c + di * c, y + c + off + 1); } else { ctx.moveTo(x + c + off + 1, y + c); ctx.lineTo(x + c + off + 1, y + c + dj * c); }
      ctx.stroke();
      ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (di) { ctx.moveTo(x + c, y + c + off); ctx.lineTo(x + c + di * c, y + c + off); } else { ctx.moveTo(x + c + off, y + c); ctx.lineTo(x + c + off, y + c + dj * c); }
      ctx.stroke();
    }
  }
  drawTrackPower(ctx, x, y, TP, railPiece(t), t);
}

/*
 * Electrified track (the owner, Dec 2026: trains run off the track's power, so the track should look it; of three looks
 * tried, the owner chose overhead catenary over a lit guideway). Baked with the ground (drawTrackPower): a sleek dark
 * guideway in place of the sleepers, with polished running rails and an inset light strip in the owner's colour, and
 * the soft shadows of the catenary overhead (its contact wire and the gantries and masts holding it) with each mast's
 * concrete footing. In the night glow map (railGlowTile): the strip and the guideway's edges lit in the owner's colour,
 * a warm lamp on each mast, the feed under each Rail Station's platform. Every frame, for the track in view only:
 * on the ground (drawRailPower) light flowing in the strip, the strip brightening ahead of each train with chevrons
 * running the way it goes, the train riding on a glow, arcing at track torn up by raiders; over the trains
 * (drawCatenary) the gantries, masts and wire, the wire glowing thin and bright at night and arcing at a running
 * train's pantograph.
 */

/**
 * The power rail's centre line on a track piece ({ key, q } from railPiece), as segments in tile units (0..1 across the
 * tile, turned with the piece): ['l', x0, y0, x1, y1] and ['a', cx, cy, r, a0, a1]. `rails`: the two running rails
 * instead (0.18 either side of the middle, as the art has them). `stair`: a curve in a staircase (railStair) has its power
 * rail straight across from edge to edge, so track laid on a diagonal carries one straight diagonal power line.
 */
function railPowerSegs(pc, rails, stair) {
  const key = pc ? pc.key : 'rail-straight', q = pc ? pc.q : 0, out = [];
  if (stair && key === 'rail-curve' && !rails) out.push(['l', 0, 0.5, 0.5, 1]); // (a staircase's curve: straight across, edge to edge, as the trains run it: railGlide)
  const offs = out.length ? [] : rails ? [-0.18, 0.18] : [0];
  const line = (x0, y0, x1, y1, o, horiz) => out.push(horiz ? ['l', x0, y0 + o, x1, y1 + o] : ['l', x0 + o, y0, x1 + o, y1]);
  for (const o of offs) {
    if (key === 'rail-curve' || key === 'rail-tee') out.push(['a', 0, 1, 0.5 - o, -Math.PI / 2, 0]);
    if (key === 'rail-curve') continue;
    if (key === 'rail-end') { line(0, 0.5, rails ? 0.86 : 0.64, 0.5, o, true); continue; }
    if (key === 'rail-level-crossing' && !rails) { line(0, 0.5, 0.17, 0.5, o, true); line(0.83, 0.5, 1, 0.5, o, true); continue; }
    line(0, 0.5, 1, 0.5, o, true);
    if (key === 'rail-cross') line(0.5, 0, 0.5, 1, o, false);
  }
  if (!q) return out;
  // Turned q quarter turns clockwise about the tile's middle: (x, y) → (1 − y, x).
  const turn = (x, y) => { for (let k = 0; k < q; k++) [x, y] = [1 - y, x]; return [x, y]; };
  return out.map((s) => {
    if (s[0] === 'l') { const [a, b] = turn(s[1], s[2]), [c, d] = turn(s[3], s[4]); return ['l', a, b, c, d]; }
    const [cx, cy] = turn(s[1], s[2]);
    return ['a', cx, cy, s[3], s[4] + (q * Math.PI) / 2, s[5] + (q * Math.PI) / 2];
  });
}

/** Is track tile t (piece pc) a curve in a staircase of curves (track laid on a diagonal): a curve beside a curve it joins? */
function railStair(t, pc) {
  if (!pc || pc.key !== 'rail-curve') return false;
  for (const u of railNbrs(t)) if (Math.abs(u - t) === 1 || Math.abs(u - t) === S.W) { const p = railPiece(u); if (p && p.key === 'rail-curve') return true; }
  return false;
}

/** Add segments (railPowerSegs) to a path or context, the tile's corner at (x, y), `u` pixels to a tile. */
function railSegsPath(P, segs, x, y, u) {
  for (const s of segs) {
    if (s[0] === 'l') { P.moveTo(x + s[1] * u, y + s[2] * u); P.lineTo(x + s[3] * u, y + s[4] * u); }
    else { P.moveTo(x + (s[1] + Math.cos(s[4]) * s[3]) * u, y + (s[2] + Math.sin(s[4]) * s[3]) * u); P.arc(x + s[1] * u, y + s[2] * u, s[3] * u, s[4], s[5]); }
  }
}

/** A point `f` (0..1) along a segment, in tile units. */
function railSegAt(s, f) {
  if (s[0] === 'l') return [s[1] + (s[3] - s[1]) * f, s[2] + (s[4] - s[2]) * f];
  const a = s[4] + (s[5] - s[4]) * f;
  return [s[1] + Math.cos(a) * s[3], s[2] + Math.sin(a) * s[3]];
}

const RAIL_SHADOW = [0.13, 0.21]; // (where the catenary's shadow falls, in tiles: light from the top-left)

/** A segment moved sideways by o tiles (a line along its normal, an arc by its radius). */
function railShift(s, o) {
  if (s[0] === 'a') return ['a', s[1], s[2], s[3] + o, s[4], s[5]];
  const dx = s[3] - s[1], dy = s[4] - s[2], L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * o, ny = (dx / L) * o;
  return ['l', s[1] + nx, s[2] + ny, s[3] + nx, s[4] + ny];
}

/**
 * A track tile's centre line for a band drawn clipped to the tile (the guideway, its glow): on a staircase's curve the
 * diagonal runs on half a tile past each edge, so the band's square ends never leave a notch where two tiles meet.
 */
function railBand(t, pc) {
  const segs = railCentre(t, pc, false);
  if (!(t >= 0 && railStair(t, pc))) return segs;
  return segs.map((s) => { const dx = (s[3] - s[1]), dy = (s[4] - s[2]); return ['l', s[1] - dx, s[2] - dy, s[3] + dx, s[4] + dy]; });
}

/** The unit direction of a segment at f (0..1). */
function railSegDir(s, f) {
  if (s[0] === 'l') { const dx = s[3] - s[1], dy = s[4] - s[2], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; }
  const a = s[4] + (s[5] - s[4]) * f, sg = Math.sign(s[5] - s[4]) || 1;
  return [-Math.sin(a) * sg, Math.cos(a) * sg];
}

/**
 * A track tile's centre line (railPowerSegs; t -1 on a Viaduct's deck). `through`: a level crossing as a plain straight
 * (the contact wire runs on over the road; the guideway stops at it).
 */
function railCentre(t, pc, through) {
  if (through && pc && pc.key === 'rail-level-crossing') pc = { key: 'rail-straight', q: pc.q };
  return railPowerSegs(pc, false, t >= 0 && railStair(t, pc));
}

/**
 * The catenary's masts on a track tile, in tile units: [{ px, py (a mast), qx, qy (the far mast of a portal gantry over
 * a straight, or null for a single mast and arm), ax, ay (where the wire hangs from it) }]. A gantry over every third
 * tile of a straight, a mast on the outside of a lone curve and on every third tile of a diagonal, one at a buffer;
 * none on junctions.
 */
function railMasts(t, pc) {
  if (t < 0 || !pc || pc.key === 'rail-tee' || pc.key === 'rail-cross') return [];
  const i = t % S.W, j = (t / S.W) | 0, key = pc.key, stair = railStair(t, pc);
  const straight = key === 'rail-straight' || key === 'rail-level-crossing';
  if (straight && ((pc.q & 1) ? j : i) % 3) return [];
  if (stair && (i + j) % 3) return [];
  const s = railCentre(t, pc, true)[0];
  const [mx, my] = railSegAt(s, 0.5);
  let nx, ny, d;
  if (straight || key === 'rail-end') {
    const [tx, ty] = railSegDir(s, 0.5); nx = -ty; ny = tx;
    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny; } // (on the north or west side)
    d = 0.42;
  } else { nx = 0.5 - mx; ny = 0.5 - my; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L; d = 0.3; } // (a curve: on its outside)
  return [{ px: mx + nx * d, py: my + ny * d, qx: straight ? mx - nx * d : null, qy: straight ? my - ny * d : null, ax: mx, ay: my }];
}

/**
 * A track tile's power as baked with the ground (and on a Viaduct's deck, t -1), over the rail art and kept within the
 * tile: the guideway (its shadow, dark body, bevelled edges, panel joints), the polished running rails, the recessed
 * strip in the owner's colour (repainted when the owner changes: drawRailPower), a chrome end block with a light where
 * it stops (a buffer, a level crossing's road); then the catenary's shadows and each mast's footing.
 */
function drawTrackPower(ctx, x, y, u, pc, t) {
  const k = u / TP, segs = railBand(t, pc);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, u, u); ctx.clip();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  const path = (o, dx = 0, dy = 0) => { ctx.beginPath(); railSegsPath(ctx, o ? segs.map((s) => railShift(s, o)) : segs, x + dx, y + dy, u); };
  if (t >= 0 && railStair(t, pc)) { // (a curve in a staircase, track on a diagonal: a straight gravel bed edge to edge in place of the curve's art)
    path(0); ctx.strokeStyle = '#5d5b55'; ctx.lineWidth = 0.7 * u; ctx.stroke();
    ctx.strokeStyle = '#7a7870'; ctx.lineWidth = 0.62 * u; ctx.stroke();
  }
  path(0, 1.2 * k, 1.8 * k); ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 0.7 * u; ctx.stroke();
  path(0); ctx.strokeStyle = '#191d22'; ctx.lineWidth = 0.66 * u; ctx.stroke();
  ctx.strokeStyle = '#272e36'; ctx.lineWidth = 0.58 * u; ctx.stroke();
  ctx.strokeStyle = 'rgba(150,170,186,0.4)'; ctx.lineWidth = 0.6 * k;
  for (const o of [-0.29, 0.29]) { path(o); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(6,8,10,0.75)'; ctx.lineWidth = 0.7 * k;
  ctx.beginPath();
  const jf = t >= 0 && railStair(t, pc) ? [1 / 3 + 0.25 / 3, 1 / 3 + 0.75 / 3] : [0.25, 0.75]; // (on a staircase, along the tile's own third of the run)
  for (const s of segs) for (const f of jf) {
    const [px, py] = railSegAt(s, f), [tx, ty] = railSegDir(s, f);
    ctx.moveTo(x + (px - ty * 0.28) * u, y + (py + tx * 0.28) * u); ctx.lineTo(x + (px + ty * 0.28) * u, y + (py - tx * 0.28) * u);
  }
  ctx.stroke();
  for (const o of [-0.18, 0.18]) {
    path(o); ctx.strokeStyle = '#0b0d10'; ctx.lineWidth = 2.4 * k; ctx.stroke();
    ctx.strokeStyle = '#b9c4cc'; ctx.lineWidth = 1.1 * k; ctx.stroke();
  }
  path(0); ctx.strokeStyle = '#080a0d'; ctx.lineWidth = 0.13 * u; ctx.stroke();
  ctx.strokeStyle = '#1d3a46'; ctx.lineWidth = 0.06 * u; ctx.stroke();
  ctx.strokeStyle = railPowerColor(t >= 0 ? wayOwner(t) : -1); ctx.globalAlpha = 0.6; ctx.lineWidth = 0.04 * u; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.globalAlpha = 1; ctx.lineWidth = 0.012 * u; ctx.stroke();
  for (const s of segs) for (const f of [0, 1]) {
    const [px, py] = railSegAt(s, f);
    if (px < 0.01 || px > 0.99 || py < 0.01 || py > 0.99) continue; // (a free end: a buffer, a level crossing's road)
    const [tx, ty] = railSegDir(s, f);
    ctx.strokeStyle = '#3d4650'; ctx.lineWidth = 2.2 * k;
    ctx.beginPath(); ctx.moveTo(x + (px - ty * 0.31) * u, y + (py + tx * 0.31) * u); ctx.lineTo(x + (px + ty * 0.31) * u, y + (py - tx * 0.31) * u); ctx.stroke();
    ctx.fillStyle = '#9fefff'; ctx.fillRect(x + px * u - 1.2 * k, y + py * u - 1.2 * k, 2.4 * k, 2.4 * k);
  }
  // The catenary's shadows (the wire's, the masts' and their arms'), and the masts' concrete footings.
  const [sx, sy] = RAIL_SHADOW;
  ctx.beginPath(); railSegsPath(ctx, railCentre(t, pc, true), x + sx * u, y + sy * u, u);
  ctx.strokeStyle = 'rgba(8,10,14,0.2)'; ctx.lineWidth = 2.2 * k; ctx.stroke();
  ctx.strokeStyle = 'rgba(8,10,14,0.34)'; ctx.lineWidth = 0.8 * k; ctx.stroke();
  for (const m of railMasts(t, pc)) {
    const feet = m.qx === null ? [[m.px, m.py]] : [[m.px, m.py], [m.qx, m.qy]];
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(8,10,14,0.28)'; ctx.lineWidth = 2.8 * k;
    ctx.beginPath();
    for (const [fx, fy] of feet) { ctx.moveTo(x + fx * u, y + fy * u); ctx.lineTo(x + (fx + sx) * u, y + (fy + sy) * u); }
    ctx.moveTo(x + (m.px + sx) * u, y + (m.py + sy) * u); ctx.lineTo(x + ((m.qx === null ? m.ax : m.qx) + sx) * u, y + ((m.qy === null ? m.ay : m.qy) + sy) * u);
    ctx.stroke();
    ctx.lineCap = 'butt';
    for (const [fx, fy] of feet) {
      ctx.fillStyle = '#6f6c64'; ctx.fillRect(x + fx * u - 2.8 * k, y + fy * u - 2.8 * k, 5.6 * k, 5.6 * k);
      ctx.fillStyle = '#aaa69a'; ctx.fillRect(x + fx * u - 2.8 * k, y + fy * u - 2.8 * k, 4.8 * k, 4.8 * k);
    }
  }
  ctx.restore();
}

/**
 * A Freight Train: a locomotive and four wagons, each wagon following the track the locomotive took
 * (the same trail as a Road Train's trailers). The load is spread over the wagons.
 * The locomotive is drawn at `g` (railGlide: smoothly through curves and along diagonal track, not from tile centre
 * to tile centre as it runs), its wagons along where that point has been, and every car (the locomotive too) turned
 * along the line between points a quarter tile before and behind it, so none swings from side to side.
 * Returns the locomotive's heading.
 */
function drawFreightTrain(ctx, u, sx, sy, s, g) {
  const color = PLAYER_COLORS[u.owner];
  g = g || { x: u.x, y: u.y };
  sx += (g.x - u.x) * s; sy += (g.y - u.y) * s;
  u = Object.assign(Object.create(u), { x: g.x, y: g.y }); // (drawn from that point: u.x, u.y below are g)
  const NW = trainWagonsN(u), tr = trailOf(u, NW > 4 ? 24 : 12); // (a Long Train: eight wagons, TRAIN_LONG)
  if (dist2(tr[0].x, tr[0].y, u.x, u.y) > 0.0025) tr.unshift({ x: u.x, y: u.y });
  let len = 0;
  for (let k = 1; k < tr.length; k++) { len += Math.sqrt(dist2(tr[k - 1].x, tr[k - 1].y, tr[k].x, tr[k].y)); if (len > NW * 0.7 + 0.8) { tr.length = k + 1; break; } }
  const at = (d) => {
    if (d < 0) return railGlide(Object.getPrototypeOf(u), -d); // (ahead of the locomotive: along its way)
    let acc = 0;
    for (let k = 1; k < tr.length; k++) {
      const a = tr[k - 1], b = tr[k], l = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
      if (acc + l >= d && l > 0) { const f = (d - acc) / l; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
      acc += l;
    }
    const e = tr[tr.length - 1];
    return { x: e.x, y: e.y };
  };
  const heading = Math.atan2(at(-0.25).y - at(0.25).y, at(-0.25).x - at(0.25).x);
  u.face = heading; // (the locomotive's art, lights and brakes turned with it)
  if (u.stream) { drawStreamliner(ctx, u, sx, sy, s, at); return heading; } // (TRAIN_STREAM: its art, ART_GUIDE Batch 50)
  const n = u.carry ? u.carryN || 1 : 0;
  // The art: each car is 8 of its frame's 10 units coupler to coupler (0.62 tiles), so cars sit 0.62
  // tiles apart along the track, each turned to its own bit of the curve. Flat cars and hoppers alternate.
  const loco = ART['freight-loco@' + u.owner + '-f0'];
  if (loco && artFor('freight-wagon-hopper', u.owner) && artFor('freight-wagon-flat', u.owner)) { // (all three, or it's drawn in code below)
    const size = s * 0.775, dv = dryCargo(u), n = cargoCount(dv), bxs = boxGoodsOf(u), gw = trainGoodsWagons(u), per = bxs ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / gw.length) : 0;
    const cars = [];
    for (let k = 0; k <= NW; k++) {
      const d = k * 0.62, p = at(d), f = at(d - 0.25), b = at(d + 0.25);
      cars.push({ k, x: sx + (p.x - u.x) * s, y: sy + (p.y - u.y) * s, ang: Math.atan2(f.y - b.y, f.x - b.x) });
    }
    for (const c of cars) drawBotShadow(ctx, { face: c.ang }, c.x, c.y, size * 0.42, size * 0.2);
    for (let k = NW; k >= 1; k--) {
      const c = cars[k], kind = trainCarAt(u, k);
      if (kind) { drawTrainCar(ctx, u, kind, c, s); continue; } // (a Troop Car or Tank Car: TRAIN_CARS, its art: drawTrainCarArt)
      const hopper = k % 2 === 0, art = artFor(hopper ? 'freight-wagon-hopper' : 'freight-wagon-flat', u.owner), gi = gw.indexOf(k);
      drawArt(ctx, art, c.x, c.y, size, c.ang);
      if (bxs) { drawBoxes(ctx, bxs.slice(gi * per, (gi + 1) * per), c.x, c.y, c.ang, (40 - 128) / 256 * size, 176 / 256 * size, 94 / 256 * size, s, per); continue; } // (boxes, CONTAINER: two to a wagon)
      const load = Math.max(0, Math.min(14, n - gi * 14));
      // Load: the flat car's deck (x 40–216, y 81–175) or the hopper's opening (x 45–211, y 82–174).
      if (load > 0) drawTruckCargo(ctx, { carry: cargoAt(dv, gi * 14, 14) || dv.carry, carryN: Math.ceil((load / 14) * 8), face: c.ang }, c.x, c.y, ((hopper ? 45 : 40) - 128) / 256 * size, (hopper ? 166 : 176) / 256 * size, (hopper ? 92 : 94) / 256 * size, s);
    }
    const fr = ART['freight-loco@' + u.owner + '-f' + (Math.floor((u.odo || 0) / FRAME_STEP) % 4)] || loco;
    drawArt(ctx, fr, sx, sy, size, u.face || 0);
    if (ART['freight-loco-lights']) drawArt(ctx, ART['freight-loco-lights'], sx, sy, size, u.face || 0);
    drawHeadlights(ctx, 'freight-loco', sx, sy, size * (fr.scale || 1), u.face || 0);
    if (u.drive < 0 && ART['freight-loco-brake']) drawArt(ctx, ART['freight-loco-brake'], sx, sy, size, u.face || 0);
    if (u.drive > 0 && ART['freight-loco-exhaust']) { ctx.globalAlpha = clamp(1 - (u.vel || 0) / (u.vtop || 1), 0.3, 1); drawArt(ctx, ART['freight-loco-exhaust'], sx, sy, size, u.face || 0); ctx.globalAlpha = 1; }
    if (u.armored) drawTrainArmor(ctx, u, cars, s);
    return heading;
  }
  const car = (d, loco, load) => {
    const p = at(d), f = at(d - 0.25), b = at(d + 0.25);
    const ang = Math.atan2(f.y - b.y, f.x - b.x);
    const x = sx + (p.x - u.x) * s, y = sy + (p.y - u.y) * s, Lc = s * 0.62, Wc = s * 0.32;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(20,10,5,0.3)';
    ctx.beginPath(); ctx.ellipse(s * 0.03, s * 0.05, Lc * 0.55, Wc * 0.6, ang, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(ang);
    ctx.fillStyle = '#2b2f36';
    roundRect(ctx, -Lc / 2, -Wc / 2, Lc, Wc, s * 0.04); ctx.fill();
    if (loco) {
      ctx.fillStyle = '#5a616b'; roundRect(ctx, -Lc / 2 + s * 0.03, -Wc / 2 + s * 0.03, Lc * 0.62, Wc - s * 0.06, s * 0.03); ctx.fill();
      ctx.fillStyle = color; roundRect(ctx, Lc * 0.12, -Wc / 2, Lc * 0.38, Wc, s * 0.05); ctx.fill();
      ctx.fillStyle = '#16212b'; ctx.fillRect(Lc * 0.36, -Wc * 0.34, Lc * 0.08, Wc * 0.68);
      ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(Lc / 2, 0, s * 0.03, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#5a616b'; ctx.fillRect(-Lc / 2 + s * 0.03, -Wc / 2 + s * 0.03, Lc - s * 0.06, Wc - s * 0.06);
      ctx.fillStyle = color; ctx.fillRect(-Lc / 2 + s * 0.03, -Wc / 2 + s * 0.02, Lc - s * 0.06, s * 0.02);
    }
    ctx.restore();
    if (load > 0) drawTruckCargo(ctx, { carry: u.carry, carryN: load, face: ang }, x, y, -Lc / 2 + s * 0.05, Lc - s * 0.1, Wc - s * 0.08, s);
    return { x, y, ang };
  };
  // Wagons back to front, then the locomotive on top. (Boxes, CONTAINER: two to a wagon, drawn over each.)
  const bxs = boxGoodsOf(u), gw = trainGoodsWagons(u), per = bxs ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / gw.length) : 0, nd = u.cars ? cargoCount(dryCargo(u)) : n;
  for (let k = NW; k >= 1; k--) {
    const kind = trainCarAt(u, k);
    if (kind) { const d = k * 0.68, p = at(d), f = at(d - 0.25), b = at(d + 0.25); drawTrainCar(ctx, u, kind, { x: sx + (p.x - u.x) * s, y: sy + (p.y - u.y) * s, ang: Math.atan2(f.y - b.y, f.x - b.x) }, s); continue; }
    const gi = gw.indexOf(k), c = car(k * 0.68, false, bxs ? 0 : Math.max(0, Math.min(8, Math.ceil((nd - gi * 14) * 0.6))));
    if (bxs) drawBoxes(ctx, bxs.slice(gi * per, (gi + 1) * per), c.x, c.y, c.ang, -s * 0.26, s * 0.52, s * 0.26, s, per);
  }
  car(0, true, 0);
  if (u.armored) {
    const cs = [];
    for (let k = 0; k <= NW; k++) { const d = k * 0.68, p = at(d), f = at(d - 0.25), b = at(d + 0.25); cs.push({ x: sx + (p.x - u.x) * s, y: sy + (p.y - u.y) * s, ang: Math.atan2(f.y - b.y, f.x - b.x) }); }
    drawTrainArmor(ctx, u, cs, s);
  }
  return heading;
}

/** The wagons behind train u's locomotive: 4, 2 on a Streamliner, 8 on a Long Train (TRAIN_LONG). */
function trainWagonsN(u) { return u.stream ? 2 : u.long ? 4 * TRAIN_LONG.mul : 4; }
/** Which car (TRAIN_CARS) stands in for wagon k (1 behind the locomotive .. 4 last) of train u: the Troop Car first, the Track Layer next (first on a Streamliner without one), the Tank Car last; '' for a goods wagon. On a Long Train each car is coupled double (wagons 1–2 for 1, and so on). */
function trainCarAt(u, k) { if (u.long && !u.stream) k = Math.ceil(k / TRAIN_LONG.mul); return u.cars ? (k === 1 && u.cars.troop ? 'troop' : k === (u.stream ? 2 : 4) && u.cars.tank ? 'tank' : u.cars.layer && k === (u.stream ? 1 : 2) ? 'layer' : '') : ''; }
/** The goods wagons of train u (1..4, or 1..2 on a Streamliner; its cars left out). */
function trainGoodsWagons(u) { const out = []; for (let k = 1; k <= trainWagonsN(u); k++) if (!trainCarAt(u, k)) out.push(k); return out; }
/**
 * A Streamliner (TRAIN_STREAM): its art (drawStreamlinerArt), or while that isn't in, drawn in code: a low locomotive
 * with a long tapered nose and a light bar across it, and its two wagons, smooth-sided with a window band, in the
 * player's colour.
 * `at(d)`: the point d tiles back along the track it took.
 */
function drawStreamliner(ctx, u, sx, sy, s, at) {
  if (drawStreamlinerArt(ctx, u, sx, sy, s, at)) return; // (its art: ART_GUIDE Batch 50, the owner's pick "Needle")
  const color = PLAYER_COLORS[u.owner], gap = 0.64, bxs = boxGoodsOf(u), gw = trainGoodsWagons(u), per = bxs && gw.length ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / gw.length) : 0, nd = cargoCount(dryCargo(u));
  const place = (d) => { const p = at(d), f = at(d - 0.25), b = at(d + 0.25); return { x: sx + (p.x - u.x) * s, y: sy + (p.y - u.y) * s, ang: Math.atan2(f.y - b.y, f.x - b.x) }; };
  const shell = (c, loco) => {
    const L = s * (loco ? 0.7 : 0.6), W = s * 0.28;
    ctx.save(); ctx.translate(c.x, c.y);
    ctx.fillStyle = 'rgba(20,10,5,0.3)'; ctx.beginPath(); ctx.ellipse(s * 0.03, s * 0.05, L * 0.55, W * 0.6, c.ang, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(c.ang);
    ctx.beginPath();
    if (loco) { // (the nose tapers to a point at the front)
      ctx.moveTo(-L / 2, -W / 2); ctx.lineTo(L * 0.12, -W / 2); ctx.quadraticCurveTo(L * 0.42, -W * 0.42, L / 2, 0); ctx.quadraticCurveTo(L * 0.42, W * 0.42, L * 0.12, W / 2); ctx.lineTo(-L / 2, W / 2); ctx.closePath();
    } else roundRect(ctx, -L / 2, -W / 2, L, W, W * 0.45);
    ctx.fillStyle = '#d9dee5'; ctx.fill();
    ctx.lineWidth = Math.max(1, s * 0.018); ctx.strokeStyle = '#3a4049'; ctx.stroke();
    ctx.fillStyle = color; ctx.fillRect(-L / 2 + s * 0.02, -s * 0.025, (loco ? L * 0.62 : L - s * 0.04), s * 0.05); // (the colour stripe down its side)
    if (loco) {
      ctx.fillStyle = '#1b2733'; ctx.beginPath(); ctx.moveTo(L * 0.14, -W * 0.36); ctx.quadraticCurveTo(L * 0.36, -W * 0.22, L * 0.38, 0); ctx.quadraticCurveTo(L * 0.36, W * 0.22, L * 0.14, W * 0.36); ctx.closePath(); ctx.fill(); // (the cab glass)
      ctx.strokeStyle = u.drive < 0 ? '#ff6a5a' : '#eaffff'; ctx.lineWidth = Math.max(1.2, s * 0.03); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(L * 0.44, -W * 0.2); ctx.quadraticCurveTo(L * 0.5, 0, L * 0.44, W * 0.2); ctx.stroke(); // (the light bar across the nose)
      ctx.lineCap = 'butt';
    } else { ctx.fillStyle = '#26303b'; ctx.fillRect(-L / 2 + W * 0.4, -W * 0.36, L - W * 0.8, W * 0.16); ctx.fillRect(-L / 2 + W * 0.4, W * 0.2, L - W * 0.8, W * 0.16); } // (window bands)
    ctx.restore();
  };
  for (let k = 2; k >= 1; k--) {
    const c = place(k * gap), kind = trainCarAt(u, k);
    if (kind) { drawTrainCar(ctx, u, kind, c, s); continue; }
    shell(c, false);
    const gi = gw.indexOf(k);
    if (bxs) drawBoxes(ctx, bxs.slice(gi * per, (gi + 1) * per), c.x, c.y, c.ang, -s * 0.24, s * 0.48, s * 0.22, s, per);
    else { const load = Math.max(0, Math.min(8, Math.ceil((nd - gi * 14) * 0.6))); if (load > 0) drawTruckCargo(ctx, { carry: dryCargo(u).carry || u.carry, carryN: load, face: c.ang }, c.x, c.y, -s * 0.22, s * 0.44, s * 0.16, s); }
  }
  shell(place(0), true);
}
/**
 * A Streamliner from its art (ART_GUIDE Batch 50, the owner's pick "Needle"): the locomotive and its two cars 0.62 tiles
 * apart along the track (in the Freight Train's frames: coupler to coupler 8 of 10 units; the nose reaches on past the
 * front coupler), each turned to its own bit of the curve; a goods car's load in its well (x 50–206, y 93–163 of 256),
 * boxes two to a car; a Troop Car or Tank Car in its own art (drawTrainCarArt). Its headlights at dusk and night, its
 * brake lights. False while the art isn't in (drawn in code then).
 */
function drawStreamlinerArt(ctx, u, sx, sy, s, at) {
  const loco = artFor('stream-loco', u.owner), wagon = artFor('stream-wagon', u.owner);
  if (!loco || !wagon) return false;
  const size = s * 0.775, dv = dryCargo(u), n = cargoCount(dv), bxs = boxGoodsOf(u), gw = trainGoodsWagons(u), per = bxs && gw.length ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / gw.length) : 0;
  const cars = [];
  for (let k = 0; k <= 2; k++) { const d = k * 0.62, p = at(d), f = at(d - 0.25), b = at(d + 0.25); cars.push({ k, x: sx + (p.x - u.x) * s, y: sy + (p.y - u.y) * s, ang: Math.atan2(f.y - b.y, f.x - b.x) }); }
  for (const c of cars) drawBotShadow(ctx, { face: c.ang }, c.x, c.y, size * 0.42, size * 0.2);
  const x0 = (50 - 128) / 256 * size, len = 156 / 256 * size, wd = 70 / 256 * size;
  for (let k = 2; k >= 1; k--) {
    const c = cars[k], kind = trainCarAt(u, k);
    if (kind) { drawTrainCar(ctx, u, kind, c, s); continue; }
    const gi = gw.indexOf(k);
    drawArt(ctx, wagon, c.x, c.y, size, c.ang);
    if (bxs) { drawBoxes(ctx, bxs.slice(gi * per, (gi + 1) * per), c.x, c.y, c.ang, x0, len, wd, s, per); continue; }
    const load = Math.max(0, Math.min(14, n - gi * 14));
    if (load > 0) drawTruckCargo(ctx, { carry: cargoAt(dv, gi * 14, 14) || dv.carry, carryN: Math.ceil((load / 14) * 8), face: c.ang }, c.x, c.y, x0, len, wd, s);
  }
  const ang = u.face || 0;
  drawArt(ctx, loco, sx, sy, size, ang);
  drawHeadlights(ctx, 'stream-loco', sx, sy, size * (loco.scale || 1), ang);
  if (u.drive < 0 && ART['stream-loco-brake']) drawArt(ctx, ART['stream-loco-brake'], sx, sy, size, ang);
  return true;
}
/** Train u's load without its Tank Car's Crude or Fuel (what its goods wagons carry). */
function dryCargo(u) {
  if (!u.cars || !u.cars.tank || !trainLiquid(u)) return u;
  const v = { type: u.type, owner: u.owner, carry: null, carryN: 0, mix: null };
  for (const [g, m] of cargoList(u)) { if (isLiquid(g)) continue; if (!v.carry) { v.carry = g; v.carryN = m; } else (v.mix = v.mix || {})[g] = m; }
  return v;
}
/**
 * The troop windows in a Troop Car's art, in its frame's units (10 across, facing +x): window i (0..5, back to front)
 * runs from x0 + i (+ 0.3 past the middle door) for 0.72, its middle at |z| (+z the right of the way it faces, down the
 * screen facing east); the freight coach's sit on its chamfered shoulders, the Streamliner's on its curved roof. Window
 * i on side +z is lit as rider 2i + 1 boards, on -z as rider 2i (renderer/b/freight.js and streamliner.js, part=troop).
 */
const TROOP_WINDOWS = { freight: { x0: -3.0, z: 1.48 }, stream: { x0: -3.0, z: 1.225 } };
/**
 * A Troop Car or Tank Car from its art (ART_GUIDE Batch 49: the Freight Train's in its gunmetal style, a Streamliner's
 * in its own): the car, then for a Troop Car its windows lit one per two riders (the lit glass from `<set>-car-troop-
 * lights`, clipped window by window), for a Tank Car a gauge along its top in its load's colour, as long as it is full.
 * False when the art isn't in (drawn in code then).
 */
function drawTrainCarArt(ctx, u, kind, c, s) {
  const set = u.stream ? 'stream' : 'freight', art = artFor(set + '-car-' + kind, u.owner);
  if (!art) return false;
  const size = s * 0.775, k = size / 10; // (the frame: 10 units across, drawn 0.775 tiles wide)
  drawArt(ctx, art, c.x, c.y, size, c.ang);
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(c.ang);
  if (kind === 'troop') {
    const lit = Math.min(12, Math.ceil((ferryAboard(u).length / trainSeats(u)) * 12)), glass = ART[set + '-car-troop-lights'], w = TROOP_WINDOWS[set];
    if (lit > 0 && glass) {
      ctx.beginPath();
      for (let n = 0; n < lit; n++) {
        const i = n >> 1, side = n % 2 ? 1 : -1, x = w.x0 + i + (i >= 3 ? 0.3 : 0);
        ctx.rect((x - 0.14) * k, (side * w.z - 0.32) * k, 1.0 * k, 0.64 * k);
      }
      ctx.clip();
      drawArt(ctx, glass, 0, 0, size, 0);
    }
  } else {
    const liq = trainLiquid(u), full = liq ? Math.min(1, liq[1] / trainTank(u)) : 0;
    if (full > 0) {
      ctx.fillStyle = 'rgba(18,20,24,0.75)'; ctx.fillRect(-2.4 * k, -0.68 * k, 4.8 * k, 0.16 * k);
      ctx.fillStyle = GOOD[liq[0]].color || '#c9a040'; ctx.fillRect(-2.36 * k, -0.65 * k, 4.72 * full * k, 0.1 * k);
    }
  }
  ctx.restore();
  return true;
}
/**
 * A Troop Car or Tank Car (TRAIN_CARS) at car c ({ x, y, ang }) of train u: its art (drawTrainCarArt), or while that
 * isn't in, drawn in code. The Troop Car: a coach in dark olive with a team band down its roof and a row of windows down each side, one
 * lit amber for every few riders aboard. The Tank Car: a silver tank on a flat frame, two hoops, a dome with its hatch on
 * top, an orange hazard band, and a gauge stripe along it in its load's colour, as long as it is full.
 */
function drawTrainCar(ctx, u, kind, c, s) {
  if (drawTrainCarArt(ctx, u, kind, c, s)) return;
  const color = PLAYER_COLORS[u.owner], L = s * 0.6, W = s * 0.3;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.fillStyle = 'rgba(20,10,5,0.3)';
  ctx.beginPath(); ctx.ellipse(s * 0.03, s * 0.05, L * 0.55, W * 0.6, c.ang, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(c.ang);
  ctx.fillStyle = '#22262c'; roundRect(ctx, -L / 2, -W / 2, L, W, s * 0.03); ctx.fill(); // (the frame)
  if (kind === 'layer') {
    // The Track Layer (TRAIN_CARS.layer; no art yet, ART_GUIDE Batch 51): a flat car stacked with sleepers (as many as its
    // hopper's Cement) and two lengths of rail, and a hazard-yellow gantry over its front with a team lamp, swinging as it lays.
    const H = trainHopper(u), n = Math.ceil(Math.min(1, ((u.hop && u.hop.cement) || 0) / H.cement) * 6), lay = u.task && u.task.type === 'lay' && u.task.ph === 'lay';
    ctx.fillStyle = '#3a3f46'; roundRect(ctx, -L / 2 + s * 0.015, -W / 2 + s * 0.012, L - s * 0.03, W - s * 0.024, s * 0.02); ctx.fill();
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i < n ? '#8a6a45' : 'rgba(0,0,0,0.25)'; ctx.fillRect(-L * 0.42 + i * L * 0.1, -W * 0.36, L * 0.07, W * 0.72); } // (sleepers)
    if ((u.hop && u.hop.alloy) > 0) { ctx.fillStyle = '#b9c2cb'; for (const e of [-0.2, 0.2]) ctx.fillRect(-L * 0.44, e * W - s * 0.008, L * 0.6, s * 0.016); } // (rails)
    const sw = lay ? Math.sin(S.time * 4) * 0.25 : 0;
    ctx.save(); ctx.translate(L * 0.3, 0); ctx.rotate(sw);
    ctx.fillStyle = '#e0b52c'; ctx.fillRect(-s * 0.025, -W * 0.48, s * 0.05, W * 0.96); // (the gantry)
    ctx.fillStyle = '#26292e'; ctx.fillRect(s * 0.02, -W * 0.12, s * 0.07, W * 0.24); // (its arm)
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, s * 0.03, 0, Math.PI * 2); ctx.fill(); // (its team lamp)
    ctx.restore();
  } else if (kind === 'troop') {
    const n = ferryAboard(u).length, lit = Math.ceil((n / trainSeats(u)) * 12);
    ctx.fillStyle = '#4a5240'; roundRect(ctx, -L / 2 + s * 0.015, -W / 2 + s * 0.012, L - s * 0.03, W - s * 0.024, s * 0.05); ctx.fill();
    ctx.fillStyle = '#5d6750'; roundRect(ctx, -L / 2 + s * 0.04, -W * 0.3, L - s * 0.08, W * 0.6, s * 0.04); ctx.fill(); // (the roof)
    ctx.fillStyle = color; ctx.fillRect(-L / 2 + s * 0.05, -W * 0.07, L - s * 0.1, W * 0.14); // (its team band)
    for (const sg of [-1, 1]) for (let i = 0; i < 6; i++) {
      const on = i * 2 + (sg > 0 ? 1 : 0) < lit;
      ctx.fillStyle = on ? '#ffc861' : '#1a2128';
      ctx.fillRect(-L / 2 + s * 0.06 + i * (L - s * 0.12) / 6, sg * W * 0.36 - s * 0.012, (L - s * 0.12) / 6 - s * 0.018, s * 0.024);
    }
    ctx.fillStyle = '#2d3229'; for (const e of [-1, 1]) ctx.fillRect(e * (L / 2 - s * 0.03) - s * 0.012, -W * 0.3, s * 0.024, W * 0.6); // (the end doors)
  } else {
    const liq = trainLiquid(u), full = liq ? Math.min(1, liq[1] / trainTank(u)) : 0;
    const g = ctx.createLinearGradient(0, -W / 2, 0, W / 2);
    g.addColorStop(0, '#6f777f'); g.addColorStop(0.35, '#d8dde2'); g.addColorStop(0.6, '#a9b0b7'); g.addColorStop(1, '#4b5259');
    ctx.fillStyle = g; roundRect(ctx, -L / 2 + s * 0.01, -W * 0.44, L - s * 0.02, W * 0.88, W * 0.42); ctx.fill(); // (the tank, rounded ends)
    ctx.fillStyle = 'rgba(30,34,40,0.55)'; for (const e of [-0.25, 0.25]) ctx.fillRect(e * L - s * 0.008, -W * 0.44, s * 0.016, W * 0.88); // (its hoops)
    ctx.fillStyle = '#e2792b'; ctx.fillRect(-L * 0.42, W * 0.2, L * 0.84, W * 0.08); // (the hazard band)
    if (full > 0) { ctx.fillStyle = GOOD[liq[0]].color || '#c9a040'; ctx.fillRect(-L * 0.42, -W * 0.28, L * 0.84 * full, W * 0.08); } // (the gauge: its load's colour, as full as it is)
    ctx.fillStyle = '#8d959c'; ctx.beginPath(); ctx.arc(0, 0, W * 0.2, 0, Math.PI * 2); ctx.fill(); // (the dome)
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, s * 0.016); ctx.stroke();
    ctx.fillStyle = '#3a4047'; ctx.beginPath(); ctx.arc(0, 0, W * 0.09, 0, Math.PI * 2); ctx.fill(); // (its hatch)
  }
  ctx.restore();
}

/**
 * An armored Freight Train (TRAIN_ARMOR) over its art: dark riveted plates along both sides of every car, a pulse
 * cannon on the back of the locomotive and a twin flak gun on the last wagon, each turned to what it last shot at
 * (or along the train), the cannon's emitter flaring as it fires and the flak barrels flashing.
 */
function drawTrainArmor(ctx, u, cars, s) {
  const color = PLAYER_COLORS[u.owner];
  for (const c of cars) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.ang);
    const L = s * 0.58, W = s * 0.32, th = s * 0.06;
    for (const sg of [-1, 1]) {
      const y0 = sg < 0 ? -W / 2 - th * 0.35 : W / 2 - th * 0.65;
      ctx.fillStyle = 'rgba(40,46,54,0.97)'; roundRect(ctx, -L / 2, y0, L, th, th * 0.35); ctx.fill();
      ctx.fillStyle = 'rgba(120,132,145,0.55)'; ctx.fillRect(-L / 2 + th * 0.3, sg < 0 ? y0 : y0 + th * 0.72, L - th * 0.6, th * 0.28); // (the lit edge)
    }
    ctx.fillStyle = 'rgba(190,200,210,0.95)';
    for (let r = 0; r < 4; r++) for (const sg of [-1, 1]) { ctx.beginPath(); ctx.arc(-L / 2 + (L * (r + 0.5)) / 4, sg * (W / 2 - th * 0.15), Math.max(0.7, s * 0.009), 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  const gun = (c, back, aim, shotAt, flak) => {
    const x = c.x - Math.cos(c.ang) * back, y = c.y - Math.sin(c.ang) * back - s * 0.06;
    const a = shotAt && S.time - shotAt < 2.5 ? aim : c.ang;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(10,12,16,0.4)'; ctx.beginPath(); ctx.ellipse(s * 0.025, s * 0.07, s * 0.14, s * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#262b32'; ctx.beginPath(); ctx.arc(0, 0, s * 0.135, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, s * 0.028); ctx.stroke();
    ctx.rotate(a);
    if (flak) {
      ctx.fillStyle = '#56606b'; roundRect(ctx, -s * 0.09, -s * 0.08, s * 0.17, s * 0.16, s * 0.03); ctx.fill();
      ctx.fillStyle = '#15191e';
      for (const o of [-0.042, 0.042]) roundRect(ctx, s * 0.03, s * o - s * 0.017, s * 0.23, s * 0.034, s * 0.012), ctx.fill();
      if (shotAt && S.time - shotAt < 0.12) {
        ctx.fillStyle = 'rgba(255,225,160,0.95)';
        for (const o of [-0.042, 0.042]) { ctx.beginPath(); ctx.arc(s * 0.28, s * o, s * 0.05, 0, Math.PI * 2); ctx.fill(); }
      }
    } else {
      ctx.fillStyle = '#56606b'; ctx.beginPath(); ctx.arc(0, 0, s * 0.085, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#15191e'; roundRect(ctx, 0, -s * 0.026, s * 0.22, s * 0.052, s * 0.015); ctx.fill();
      const glow = shotAt ? clamp(1 - (S.time - shotAt) / 0.45, 0, 1) : 0;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.6 + 0.4 * glow;
      ctx.beginPath(); ctx.arc(s * 0.22, 0, s * (0.034 + 0.04 * glow), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(s * 0.22, 0, s * 0.014, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };
  gun(cars[0], s * 0.15, u.paim, u.pshot, false);
  gun(cars[cars.length - 1], 0, u.faim, u.fshot, true);
  // On an assault run (ASSAULT): a red pennant over the cab and a red lamp at the front, blinking.
  if (u.task && u.task.type === 'assault') {
    const c = cars[0], ca = Math.cos(c.ang), sa = Math.sin(c.ang);
    const px = c.x - ca * s * 0.02, py = c.y - sa * s * 0.02 - s * 0.12;
    ctx.strokeStyle = '#20252b'; ctx.lineWidth = Math.max(1, s * 0.018);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - s * 0.26); ctx.stroke();
    const wave = Math.sin(S.time * 7 + u.id) * s * 0.025, back = ca >= 0 ? -1 : 1;
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath(); ctx.moveTo(px, py - s * 0.26); ctx.lineTo(px + back * s * 0.2, py - s * 0.21 + wave); ctx.lineTo(px, py - s * 0.15); ctx.closePath(); ctx.fill();
    const lx = c.x + ca * s * 0.27, ly = c.y + sa * s * 0.27 - s * 0.05, on = Math.floor(S.time * 2.5 + u.id) % 2 === 0;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, s * (on ? 0.22 : 0.1));
    g.addColorStop(0, on ? 'rgba(255,70,60,0.95)' : 'rgba(150,30,30,0.9)'); g.addColorStop(1, 'rgba(255,40,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, s * (on ? 0.22 : 0.1), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = on ? '#ffd0c8' : '#a03030'; ctx.beginPath(); ctx.arc(lx, ly, Math.max(1, s * 0.03), 0, Math.PI * 2); ctx.fill();
  }
}

/**
 * The Crawler's art (straight down, facing right; the frame is 20 units, the Crawler 18, so 1.67
 * tiles for its 1.5): eight tread frames by distance driven, with the sensor dish spinning on its
 * pivot (180, 256 of 512) and the headlights and dust on top; for two seconds after it stops it plays
 * its unfolding (deploy frames d0–d9, the dish easing back to straight ahead; d8 on have the raised
 * dish built in), and the same backwards when it packs up; deployed, the standing base.
 */
const CRAWLER_UNFOLD = 2;
function drawCrawlerArt(ctx, face, x, y, s, owner, deployed, odo, e) {
  const size = s * 1.67;
  let d = -1;
  if (deployed) {
    const k = e && e.deployedAt !== undefined ? (S.time - e.deployedAt) / CRAWLER_UNFOLD : 1;
    d = k >= 1 ? 9 : clamp(Math.floor(k * 10), 0, 9);
  } else if (e && e.packedAt !== undefined && S.time - e.packedAt < CRAWLER_UNFOLD) {
    d = clamp(9 - Math.floor(((S.time - e.packedAt) / CRAWLER_UNFOLD) * 10), 0, 9);
  }
  ctx.fillStyle = 'rgba(20,10,5,0.3)';
  ctx.beginPath(); ctx.ellipse(x + s * 0.08, y + s * 0.12, size * 0.47, size * 0.33, face, 0, Math.PI * 2); ctx.fill();
  const moving = !deployed && d < 0 && e && e.moved;
  if (moving && ART['crawler-dust']) { ctx.globalAlpha = 0.75; drawArt(ctx, ART['crawler-dust'], x, y, size, face); ctx.globalAlpha = 1; }
  const art = d === 9 && deployed ? artFor('crawlerbase', owner)
    : d >= 0 ? ART['crawler-deploy@' + owner + '-d' + d]
    : ART['crawler@' + owner + '-f' + (Math.floor((odo || 0) / (FRAME_STEP * 0.5)) % 8)];
  if (art) drawArt(ctx, art, x, y, size, face);
  if (art && !deployed) drawHeadlights(ctx, 'crawler', x, y, size * (art.scale || 1), face);
  if (d < 8 && ART['crawler-dish']) {
    const spin = d >= 0 ? 0 : R.time * 0.9;
    const img = artMip(ART['crawler-dish'], size * (R.drawScale || 1));
    ctx.save(); ctx.translate(x, y); ctx.rotate(face); ctx.translate((180 / 512 - 0.5) * size, 0); ctx.rotate(spin);
    ctx.drawImage(img, (-180 / 512) * size, (-256 / 512) * size, size, size);
    ctx.restore();
  }
  if (!deployed && d < 0 && ART['crawler-lights']) drawArt(ctx, ART['crawler-lights'], x, y, size, face);
}

/**
 * A Crawler: a colossal tracked hull with a cab at the front, a cargo deck and a mast. On the move
 * its treads roll (odo); deployed it stands on four outrigger legs with charging pads lit on its deck.
 */
function drawCrawler(ctx, face, x, y, s, owner, deployed, odo, working, e) {
  if (ART['crawler@' + owner + '-f0']) { drawCrawlerArt(ctx, face, x, y, s, owner, deployed, odo, e); return; }
  const color = PLAYER_COLORS[owner], L = s * 1.5, W = s * 0.95;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(20,10,5,0.32)';
  ctx.beginPath(); ctx.ellipse(s * 0.06, s * 0.1, L * 0.56, W * 0.6, face, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(face);
  if (deployed) {
    // Outrigger legs braced out at the corners.
    ctx.strokeStyle = '#3c4148'; ctx.lineWidth = s * 0.07; ctx.lineCap = 'round';
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.beginPath(); ctx.moveTo(sx * L * 0.38, sy * W * 0.4); ctx.lineTo(sx * L * 0.55, sy * W * 0.66); ctx.stroke(); }
    ctx.fillStyle = '#8d939c';
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.beginPath(); ctx.arc(sx * L * 0.55, sy * W * 0.66, s * 0.07, 0, Math.PI * 2); ctx.fill(); }
  }
  // Tracks with tread bars that roll as it drives.
  ctx.fillStyle = '#16181c';
  roundRect(ctx, -L / 2, -W / 2, L, W * 0.24, s * 0.06); ctx.fill();
  roundRect(ctx, -L / 2, W / 2 - W * 0.24, L, W * 0.24, s * 0.06); ctx.fill();
  ctx.strokeStyle = '#3a3e45'; ctx.lineWidth = Math.max(1, s * 0.02);
  const step = L / 12, off = (-(odo * s * 0.8) % step + step) % step;
  ctx.beginPath();
  for (let k = -1; k < 13; k++) { const tx = -L / 2 + off + k * step; if (tx < -L / 2 || tx > L / 2) continue; ctx.moveTo(tx, -W / 2); ctx.lineTo(tx, -W / 2 + W * 0.24); ctx.moveTo(tx, W / 2 - W * 0.24); ctx.lineTo(tx, W / 2); }
  ctx.stroke();
  // Hull and deck.
  ctx.fillStyle = '#4b525e';
  roundRect(ctx, -L * 0.46, -W * 0.36, L * 0.92, W * 0.72, s * 0.08); ctx.fill();
  ctx.fillStyle = '#6a7381';
  roundRect(ctx, -L * 0.42, -W * 0.3, L * 0.6, W * 0.6, s * 0.05); ctx.fill();
  // Cargo bays (or, deployed, charging pads).
  for (let k = 0; k < 4; k++) {
    const bx = -L * 0.39 + (k % 2) * L * 0.29, by = -W * 0.26 + Math.floor(k / 2) * W * 0.28;
    ctx.fillStyle = deployed ? (working ? '#7ee08a' : '#3f6b4a') : '#3a4048';
    roundRect(ctx, bx, by, L * 0.25, W * 0.22, s * 0.03); ctx.fill();
  }
  // Cab at the front, with the team colour and a windscreen.
  ctx.fillStyle = color;
  roundRect(ctx, L * 0.2, -W * 0.3, L * 0.24, W * 0.6, s * 0.06); ctx.fill();
  ctx.fillStyle = '#16212b';
  ctx.fillRect(L * 0.35, -W * 0.22, L * 0.06, W * 0.44);
  // Mast with a dish (raised when deployed).
  ctx.strokeStyle = '#d8dde4'; ctx.lineWidth = Math.max(1.2, s * 0.03);
  ctx.beginPath(); ctx.moveTo(L * 0.08, 0); ctx.lineTo(L * 0.08, deployed ? -W * 0.55 : -W * 0.25); ctx.stroke();
  ctx.fillStyle = '#d8dde4';
  ctx.beginPath(); ctx.ellipse(L * 0.08, deployed ? -W * 0.6 : -W * 0.28, s * 0.12, s * 0.06, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(L * 0.08, deployed ? -W * 0.6 : -W * 0.28, s * 0.03, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/**
 * Ropeways: a sagging cable between each pair of stations' wheels (high above everything), gondolas
 * carrying the bots riding it, and a dashed line to the far end while the near station is still a
 * construction site (red while the far end is blocked).
 */
const ROPE_TOP = 0.82; // how high (in tiles) the cable leaves the pylon
/** How high above its tile centre the cable leaves a station: the art's bull wheel (0.10 down an image anchored at 0.615, 1.47 tiles tall), or the drawn pylon's top. */
function ropeTop() { return ART['ropeway@0'] ? (0.615 - 0.1) * 1.47 : ROPE_TOP; }
function ropeCurve(ax, ay, bx, by, z) {
  const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
  const top = ropeTop();
  return { x0: ax, y0: ay - top * z, x1: bx, y1: by - top * z, cx: (ax + bx) / 2, cy: (ay + by) / 2 - top * z + len * 0.08 };
}
function drawRopeways(ctx, ox, oy, z) {
  for (const b of S.buildings) {
    if (b.dead || b.type !== 'ropeway') continue;
    const ax = ox + (b.x + 0.5) * z, ay = oy + (b.y + 0.5) * z;
    if (b.link) {
      const o = getE(b.link);
      if (!o || b.id > o.id) continue; // each cable once
      const c = ropeCurve(ax, ay, ox + (o.x + 0.5) * z, oy + (o.y + 0.5) * z, z);
      ctx.strokeStyle = 'rgba(20,22,26,0.85)'; ctx.lineWidth = Math.max(1.5, z * 0.045);
      for (const off of [-0.06, 0.06]) { ctx.beginPath(); ctx.moveTo(c.x0, c.y0 + off * z); ctx.quadraticCurveTo(c.cx, c.cy + off * z, c.x1, c.y1 + off * z); ctx.stroke(); }
    } else if (b.ropeTo >= 0) {
      const t = b.ropeTo, bx = ox + ((t % S.W) + 0.5) * z, by = oy + (((t / S.W) | 0) + 0.5) * z;
      ctx.strokeStyle = b.built ? 'rgba(255,107,107,0.85)' : 'rgba(255,255,255,0.6)';
      ctx.lineWidth = Math.max(1.5, z * 0.04);
      ctx.setLineDash([z * 0.18, z * 0.12]);
      const c = ropeCurve(ax, ay, bx, by, z);
      ctx.beginPath(); ctx.moveTo(c.x0, c.y0); ctx.quadraticCurveTo(c.cx, c.cy, c.x1, c.y1); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.45;
      drawBuilding(ctx, 'ropeway', bx, by, z, b.owner, { built: true, garrison: [], stock: {} });
      ctx.globalAlpha = 1;
    }
  }
  // Gondolas: each riding bot in a cabin hanging from the cable.
  for (const u of S.bots) {
    if (u.dead || !(u.ride >= 0) || !u.path) continue;
    const to = u.ride, from = u.pi > 0 ? u.path[u.pi - 1] : ropeLink(to);
    if (from < 0) continue;
    const ax = (from % S.W) + 0.5, ay = ((from / S.W) | 0) + 0.5, bx = (to % S.W) + 0.5, by = ((to / S.W) | 0) + 0.5;
    const L2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay) || 1;
    const f = clamp(((u.x - ax) * (bx - ax) + (u.y - ay) * (by - ay)) / L2, 0, 1);
    const c = ropeCurve(ox + ax * z, oy + ay * z, ox + bx * z, oy + by * z, z);
    const px = (1 - f) * (1 - f) * c.x0 + 2 * (1 - f) * f * c.cx + f * f * c.x1, py = (1 - f) * (1 - f) * c.y0 + 2 * (1 - f) * f * c.cy + f * f * c.y1;
    const gart = artFor('gondola', u.owner);
    if (gart) {
      // The gondola art hangs by its grip clamp, at (0.5, 0.08) of the image, from the cable.
      const sz = z * 0.8, img = artMip(gart, sz * (R.drawScale || 1));
      ctx.drawImage(img, px - sz * 0.5, py - sz * 0.08, sz, sz);
      if (u.carry) { ctx.fillStyle = '#1b1e25'; ctx.fillRect(px - sz * 0.09, py + sz * 0.36, sz * 0.18, sz * 0.12); ctx.fillStyle = GOOD[u.carry].color; ctx.fillRect(px - sz * 0.075, py + sz * 0.37, sz * 0.15, sz * 0.1); }
      continue;
    }
    const w = z * 0.34, h = z * 0.28, top = py + z * 0.14;
    ctx.strokeStyle = '#2a2e35'; ctx.lineWidth = Math.max(1, z * 0.03);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, top); ctx.stroke();
    ctx.fillStyle = PLAYER_COLORS[u.owner];
    roundRect(ctx, px - w / 2, top, w, h, z * 0.05); ctx.fill();
    ctx.fillStyle = '#16212b';
    ctx.fillRect(px - w * 0.36, top + h * 0.18, w * 0.72, h * 0.34);
    if (u.carry) { ctx.fillStyle = GOOD[u.carry].color; ctx.fillRect(px - w * 0.2, top + h * 0.6, w * 0.4, h * 0.28); }
  }
}

/**
 * A creature nest: a purple creep spreading round a mound with burrow holes and glowing eggs (more
 * of them as it grows).
 */
function drawNest(ctx, cx, cy, s, b) {
  const lv = (b && b.level) || 1, t = R.time;
  const art = ART['nest-' + Math.min(3, lv)];
  if (art) {
    // Infested ground round it, and a slow red danger ring, so a nest stands out from the rocks at a glance.
    const r = s * (1.25 + 0.15 * lv), pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + (b ? b.id : 0));
    const g = ctx.createRadialGradient(cx, cy + s * 0.08, s * 0.2, cx, cy + s * 0.08, r);
    g.addColorStop(0, 'rgba(120,20,40,0.42)'); g.addColorStop(0.7, 'rgba(90,18,60,0.2)'); g.addColorStop(1, 'rgba(90,18,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.08, r, r * 0.78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,70,90,${0.25 + 0.35 * pulse})`; ctx.lineWidth = Math.max(1.5, s * 0.045);
    ctx.setLineDash([s * 0.18, s * 0.12]);
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.08, r * (0.92 + 0.05 * pulse), r * 0.72 * (0.92 + 0.05 * pulse), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    drawArt(ctx, art, cx, cy, s * (1.2 + 0.1 * lv));
    return;
  }
  const cg = ctx.createRadialGradient(cx, cy + s * 0.1, s * 0.1, cx, cy + s * 0.1, s * 1.05);
  cg.addColorStop(0, 'rgba(92,40,110,0.55)'); cg.addColorStop(1, 'rgba(92,40,110,0)');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.1, s * 1.05, s * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(20,8,20,0.35)';
  ctx.beginPath(); ctx.ellipse(cx + s * 0.05, cy + s * 0.22, s * 0.5, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  const mg = ctx.createRadialGradient(cx - s * 0.12, cy - s * 0.15, s * 0.05, cx, cy, s * 0.5);
  mg.addColorStop(0, '#8c5a7e'); mg.addColorStop(1, '#3d2238');
  ctx.fillStyle = mg;
  ctx.beginPath();
  for (let k = 0; k <= 16; k++) {
    const a = (k / 16) * Math.PI * 2, r = s * (0.42 + 0.05 * Math.sin(a * 3 + 1.3));
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.72 + s * 0.02;
    if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.fill();
  // nest holes.
  ctx.fillStyle = '#12060f';
  for (const [hx, hy, hr] of [[-0.16, -0.06, 0.09], [0.15, 0.04, 0.08], [-0.02, 0.16, 0.07]]) { ctx.beginPath(); ctx.ellipse(cx + hx * s, cy + hy * s, hr * s, hr * s * 0.6, 0, 0, Math.PI * 2); ctx.fill(); }
  // Eggs, one more pair per level, pulsing.
  for (let k = 0; k < 2 * lv; k++) {
    const a = k * 2.4 + 0.5, r = s * (0.18 + 0.05 * (k % 3));
    const ex = cx + Math.cos(a) * r, ey = cy - s * 0.12 + Math.sin(a) * r * 0.5;
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 3 + k);
    ctx.fillStyle = '#c7ff8a';
    ctx.beginPath(); ctx.ellipse(ex, ey, s * 0.05, s * 0.065, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------------ the Murmur's tunnels and exits */

/*
 * The Murmur's tunnels (S.tun, see murmurTick): raised ridges of heaved earth with violet root-veins breaking through
 * them, as moles leave (LORE.md's art brief: the Bloom follows the ridges). Drawn as smooth curves, not tile by tile
 * (renderer/tunnels/ridges.js is the reference): each run of a network between its forks and ends is one curve through
 * its tiles, every tile's point nudged off its middle by its own amount, so the ridges wander as a mole's do and taper
 * out where it is still digging. The earth is the ground's own colour heaved up (the colour the minimap takes from the
 * texture): lit on the side toward the light, shaded on the far side, clods along both flanks and a crack down the
 * crest where the veins break through. Subtle by day; at night the veins glow and pulses of light run along them back
 * to the nest. Zoomed in, drawn live at the screen's resolution (tunnelsLive); zoomed out and for the minimap, from
 * two baked layers, TUN_PX a tile (ridges, drawn with the ground and graded with it; veins, added on in light). When the network changes (S.mur.ver) only the blocks of the map round the tiles that
 * changed are drawn again (TUN_BLOCK tiles a side).
 */
const TUN_PX = 24, TUN_BLOCK = 8;

/** The baked tunnel layers, brought up to date when the network has changed (at most once a second). */
function tunnelLayers() {
  if (!S || !S.tun || !S.mur) return null;
  let T = R.tunL;
  if (!T || T.of !== S || T.c.width !== S.W * TUN_PX || T.c.height !== S.H * TUN_PX) {
    const c = T && T.c || document.createElement('canvas'), g = T && T.g || document.createElement('canvas');
    c.width = g.width = S.W * TUN_PX; c.height = g.height = S.H * TUN_PX;
    T = R.tunL = { of: S, c, g, ver: -1, at: -9, dist: null, n: 0, was: null, col: '' };
  }
  if (T.ver !== S.mur.ver && (R.time - T.at > 1 || T.ver < 0)) bakeTunnels(T);
  return T;
}

/** A tunnel tile's point on its ridge (in tiles): its middle, nudged by its own amount so the curve wanders. */
function tunnelPoint(t) {
  const i = t % S.W, j = (t / S.W) | 0;
  return [i + 0.5 + (hash2(i, j, 4111) - 0.5) * 0.26, j + 0.5 + (hash2(j, i, 4127) - 0.5) * 0.26];
}

/**
 * The networks as runs of tiles: every stretch between two forks or ends (a tile with other than two neighbours in its
 * own network), and any loop. Each run: { tiles, pts (a smooth curve through them, sampled), x0, y0, x1, y1 (its box),
 * tail0, tail1 (whether each end is a dead end, where it tapers) }.
 */
function tunnelRuns() {
  const W = S.W, H = S.H, N = W * H, tun = S.tun, runs = [], seen = new Set();
  const nbs = (t) => {
    const i = t % W, k = tun[t], out = [];
    if (t >= W && tun[t - W] === k) out.push(t - W);
    if (i < W - 1 && tun[t + 1] === k) out.push(t + 1);
    if (t + W < N && tun[t + W] === k) out.push(t + W);
    if (i > 0 && tun[t - 1] === k) out.push(t - 1);
    return out;
  };
  const deg = new Uint8Array(N);
  for (let t = 0; t < N; t++) if (tun[t]) deg[t] = nbs(t).length;
  const edge = (a, b) => (a < b ? a * N + b : b * N + a);
  const walk = (a, b) => {
    const tiles = [a];
    let prev = a, cur = b;
    seen.add(edge(a, b));
    for (;;) {
      tiles.push(cur);
      if (deg[cur] !== 2) break;
      const next = nbs(cur).find((u) => u !== prev);
      if (next === undefined || seen.has(edge(cur, next))) break;
      seen.add(edge(cur, next));
      prev = cur; cur = next;
      if (cur === a) { tiles.push(cur); break; }
    }
    runs.push(tunnelRun(tiles, deg[tiles[0]] === 1, deg[tiles[tiles.length - 1]] === 1));
  };
  for (let t = 0; t < N; t++) if (tun[t] && deg[t] !== 2) {
    if (!deg[t]) { runs.push(tunnelRun([t], true, true)); continue; }
    for (const u of nbs(t)) if (!seen.has(edge(t, u))) walk(t, u);
  }
  for (let t = 0; t < N; t++) if (tun[t] && deg[t] === 2) for (const u of nbs(t)) if (!seen.has(edge(t, u))) walk(t, u); // (loops)
  return runs;
}

/**
 * A run's curve: Catmull-Rom through its tiles' points, eight samples a tile, with the length along it. The points are
 * smoothed first (each pulled toward its neighbours, twice; the ends stay put so runs still meet at their forks): a
 * run of tiles goes in steps along the grid, and a ridge should sweep across them, not zig-zag.
 */
function tunnelRun(tiles, tail0, tail1) {
  let P = tiles.map(tunnelPoint);
  for (let pass = 0; pass < 2 && P.length > 2; pass++) P = P.map((q, k) => (k === 0 || k === P.length - 1 ? q : [(P[k - 1][0] + 2 * q[0] + P[k + 1][0]) / 4, (P[k - 1][1] + 2 * q[1] + P[k + 1][1]) / 4]));
  const pts = [];
  if (P.length === 1) pts.push([P[0][0] - 0.2, P[0][1] + 0.05], [P[0][0] + 0.2, P[0][1] - 0.05]);
  for (let k = 0; k < P.length - 1; k++) {
    const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)];
    for (let n = 0; n < 8; n++) {
      const u = n / 8, u2 = u * u, u3 = u2 * u, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  if (P.length > 1) pts.push(P[P.length - 1].slice());
  let L = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  pts[0].s = 0;
  for (let k = 0; k < pts.length; k++) {
    if (k) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); pts[k].s = L; }
    x0 = Math.min(x0, pts[k][0]); y0 = Math.min(y0, pts[k][1]); x1 = Math.max(x1, pts[k][0]); y1 = Math.max(y1, pts[k][1]);
  }
  return { tiles, pts, L, x0, y0, x1, y1, tail0, tail1, h: hash2(tiles[0], tiles.length, 4133) };
}

/** Bring the baked layers up to date: every block round a tile that has joined or left a network is drawn again. */
function bakeTunnels(T) {
  const W = S.W, H = S.H, N = W * H, p = TUN_PX, cx = T.c.getContext('2d'), gx = T.g.getContext('2d');
  T.ver = S.mur.ver; T.at = R.time;
  const dist = T.dist && T.dist.length === N ? T.dist : (T.dist = new Uint16Array(N));
  dist.fill(65535);
  // How far along the network each tile is from its nest (a walk out from every nest's tile), for the pulses.
  const q = [];
  for (const id of S.mur.nests) { const b = getE(id); if (b && !b.dead) { const t = tIdx(b.x, b.y); if (S.tun[t]) { dist[t] = 0; q.push(t); } } }
  for (let h = 0; h < q.length; h++) {
    const t = q[h], i = t % W;
    for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && S.tun[u] && dist[u] === 65535) { dist[u] = dist[t] + 1; q.push(u); }
  }
  T.n = 0;
  for (let t = 0; t < N; t++) if (S.tun[t]) T.n++;
  // Which blocks need drawing: all of them the first time (or when the ground's colour has come in), otherwise those
  // within two tiles of a tile that changed.
  const G = MM_COLORS.ground || [140, 100, 70], col = G.join(',');
  const BW = Math.ceil(W / TUN_BLOCK), BH = Math.ceil(H / TUN_BLOCK), dirty = new Uint8Array(BW * BH);
  if (!T.was || T.was.length !== N || T.col !== col) dirty.fill(1);
  else for (let t = 0; t < N; t++) {
    if ((S.tun[t] ? 1 : 0) === T.was[t]) continue;
    const i = t % W, j = (t / W) | 0;
    for (let b = Math.max(0, Math.floor((j - 2) / TUN_BLOCK)); b <= Math.min(BH - 1, Math.floor((j + 2) / TUN_BLOCK)); b++)
      for (let a = Math.max(0, Math.floor((i - 2) / TUN_BLOCK)); a <= Math.min(BW - 1, Math.floor((i + 2) / TUN_BLOCK)); a++) dirty[b * BW + a] = 1;
  }
  T.col = col;
  T.was = T.was && T.was.length === N ? T.was : new Uint8Array(N);
  for (let t = 0; t < N; t++) T.was[t] = S.tun[t] ? 1 : 0;
  if (!dirty.some((d) => d)) return;
  const runs = tunnelRuns(), look = tunnelLook(G);
  T.runs = runs; T.look = look; // (kept for drawing them live, zoomed in: tunnelsLive)
  for (let b = 0; b < BH; b++) for (let a = 0; a < BW; a++) {
    if (!dirty[b * BW + a]) continue;
    const i0 = a * TUN_BLOCK, j0 = b * TUN_BLOCK, i1 = Math.min(W, i0 + TUN_BLOCK), j1 = Math.min(H, j0 + TUN_BLOCK);
    for (const g of [cx, gx]) { g.save(); g.clearRect(i0 * p, j0 * p, (i1 - i0) * p, (j1 - j0) * p); g.beginPath(); g.rect(i0 * p, j0 * p, (i1 - i0) * p, (j1 - j0) * p); g.clip(); }
    const near = runs.filter((r) => r.x1 > i0 - 1 && r.x0 < i1 + 1 && r.y1 > j0 - 1 && r.y0 < j1 + 1);
    paintRidges(cx, near, p, look);
    paintRidgeVeins(gx, near, p);
    // (under a road or track, or off the open ground, a tunnel runs out of sight)
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const t = j * W + i;
      if (S.road[t] || (S.rail && S.rail[t]) || S.terrain[t] !== T_GROUND || pillarAt(t)) { cx.clearRect(i * p, j * p, p, p); gx.clearRect(i * p, j * p, p, p); }
    }
    cx.restore(); gx.restore();
  }
}

/** The ridge's colours from the ground's own: heaved soil a little darker and warmer, its lit side, its shade. */
function tunnelLook(G) {
  const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const soil = mix(G, [86, 64, 50], 0.2), lit = mix(G, [255, 246, 230], 0.2), shade = mix(G, [20, 14, 20], 0.5);
  return { soil: rgb(soil), flank: rgb(mix(soil, shade, 0.35)), lit: rgb(lit, 0.4), shade, shadow: rgb(shade, 0.16), crack: rgb(mix(shade, [0, 0, 0], 0.4), 0.75), clod: rgb(shade, 0.55), clodLit: rgb(mix(soil, lit, 0.4)),
    spoil: rgb(mix(G, [214, 196, 170], 0.3), 0.22), damp: rgb(mix(G, [40, 26, 20], 0.5), 0.12), mid: rgb(mix(soil, lit, 0.5), 0.35), crest: rgb(mix(lit, [255, 250, 240], 0.5), 0.4),
    deep: rgb(mix(soil, shade, 0.55), 0.55), fissure: rgb(mix(shade, [0, 0, 0], 0.3), 0.38), lip: rgb(mix(soil, lit, 0.7), 0.4) };
}

/** A run's width along it (tiles): full, tapering to nothing over its last tile at a dead end, where it's still digging. */
function ridgeWidth(r, s) {
  let w = 0.32 * (0.92 + 0.08 * Math.sin(s * 9 + r.h * 20));
  if (r.tail1) w *= Math.pow(Math.max(0, Math.min(1, (r.L - s) / 0.9)), 0.6);
  if (r.tail0) w *= Math.pow(Math.max(0, Math.min(1, s / 0.9)), 0.6);
  return w;
}

/**
 * Where a run shows: the stretches of its curve (sample indices [k0, k1]) over open ground, broken where a road, track,
 * a cliff or rock, or one of the Hollow's pillars lies over it (the tunnel runs out of sight under those).
 */
function runPieces(r) {
  const P = r.pts, out = [];
  let k0 = -1;
  const shows = (q) => {
    const i = Math.floor(q[0]), j = Math.floor(q[1]);
    if (i < 0 || j < 0 || i >= S.W || j >= S.H) return false;
    const t = j * S.W + i;
    return !(S.road[t] || (S.rail && S.rail[t]) || S.terrain[t] !== T_GROUND || pillarAt(t));
  };
  for (let k = 0; k < P.length; k++) {
    if (shows(P[k])) { if (k0 < 0) k0 = k; }
    else if (k0 >= 0) { if (k - 1 > k0) out.push([k0, k - 1]); k0 = -1; }
  }
  if (k0 >= 0 && P.length - 1 > k0) out.push([k0, P.length - 1]);
  return out;
}

/** The unit normal to a run's curve at sample k. */
function runNormal(P, k) {
  const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  return [-dy / l, dx / l];
}

/**
 * Add to the current path the outline of a stretch of run r (samples k0..k1): `wk` times its width, offset by
 * (dx, dy) tiles, `off(s)` across it (tiles; the crest's wander), round at an end that is a fork or a break (a dead
 * end tapers to nothing). Filled, the outlines of many runs make one shape: no beads where pieces overlap.
 */
function addRunOutline(g, r, p, wk, dx, dy, k0, k1, wfn, off) {
  const P = r.pts, L = [], Rt = [];
  for (let k = k0; k <= k1; k++) {
    const [nx, ny] = runNormal(P, k), w = (wfn ? wfn(r, P[k].s) : ridgeWidth(r, P[k].s)) * wk * 0.5, o = off ? off(r, P[k].s) : 0;
    const cx = P[k][0] + dx + nx * o, cy = P[k][1] + dy + ny * o;
    L.push([(cx + nx * w) * p, (cy + ny * w) * p]); Rt.push([(cx - nx * w) * p, (cy - ny * w) * p]);
  }
  if (L.length < 2) return;
  g.moveTo(L[0][0], L[0][1]);
  for (let k = 1; k < L.length; k++) g.lineTo(L[k][0], L[k][1]);
  for (let k = Rt.length - 1; k >= 0; k--) g.lineTo(Rt[k][0], Rt[k][1]);
  g.closePath();
  // Round ends where the width hasn't tapered away (forks, and where a road cuts across).
  for (const k of [k0, k1]) {
    const w = (wfn ? wfn(r, P[k].s) : ridgeWidth(r, P[k].s)) * wk * 0.5;
    if (w * p < 0.4) continue;
    const [nx, ny] = runNormal(P, k), o = off ? off(r, P[k].s) : 0, x = (P[k][0] + dx + nx * o) * p, y = (P[k][1] + dy + ny * o) * p;
    g.moveTo(x + w * p, y); g.arc(x, y, w * p, 0, Math.PI * 2);
  }
}

/** Fill one layer: every stretch of every run's outline as one shape. */
function fillRuns(g, runs, p, wk, dx, dy, style, wfn, off) {
  g.fillStyle = style;
  g.beginPath();
  for (const r of runs) for (const [k0, k1] of r.pieces || runPieces(r)) addRunOutline(g, r, p, wk, dx, dy, k0, k1, wfn, off);
  g.fill('nonzero');
}

/** The crest's wander across the ridge (tiles): slow, so it reads as a crack along the top, not a scribble. */
function crestOff(r, s) { return 0.022 * Math.sin(s * 3.1 + r.h * 7) + 0.008 * Math.sin(s * 7.3 + r.h * 3); }

/** The crest line of a run between lengths s0 and s1 (the crack the veins break through). */
function crestPath(g, r, p, s0, s1) {
  const P = r.pts;
  g.beginPath();
  let on = false;
  for (let k = 0; k < P.length; k++) {
    if (P[k].s < s0 || P[k].s > s1) { on = false; continue; }
    const [nx, ny] = runNormal(P, k), o = crestOff(r, P[k].s), x = (P[k][0] + nx * o) * p, y = (P[k][1] + ny * o) * p;
    if (on) g.lineTo(x, y); else { g.moveTo(x, y); on = true; }
  }
}

/** Whether length s along run r is in one of its showing stretches. */
function runShowsAt(r, s) {
  for (const [k0, k1] of r.pieces || runPieces(r)) if (s >= r.pts[k0].s && s <= r.pts[k1].s) return true;
  return false;
}

/** The ridges: the soft shadow they cast, the heaved earth (its shaded and lit sides), clods, the crack, the dark veins. */
function paintRidges(g, runs, p, L) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of runs) r.pieces = runPieces(r);
  // The spoil: loose earth pushed up and spilled either side of the heave, paler and drier than the ground, damp at its foot.
  if (L.spoil) { fillRuns(g, runs, p, 2.1, 0, 0.01, L.spoil); fillRuns(g, runs, p, 1.45, 0.02, 0.03, L.damp); }
  fillRuns(g, runs, p, 1.3, 0.05, 0.065, L.shadow);
  fillRuns(g, runs, p, 1.02, 0.03, 0.04, L.shadow);
  fillRuns(g, runs, p, 0.95, 0.012, 0.015, L.flank);
  if (L.deep) fillRuns(g, runs, p, 0.9, 0.022, 0.026, L.deep); // (the shaded flank, down-right)
  fillRuns(g, runs, p, 0.8, -0.01, -0.012, L.soil);
  // its rounded back, lit toward the top left: ever narrower, paler bands toward the crest
  if (L.mid) fillRuns(g, runs, p, 0.62, -0.025, -0.03, L.mid);
  fillRuns(g, runs, p, 0.42, -0.04, -0.045, L.lit);
  if (L.crest) fillRuns(g, runs, p, 0.16, -0.05, -0.055, L.crest);
  // Fissures across the back where the crust split as it heaved: short dark cracks off the crest, a pale lip beside each.
  if (L.fissure) {
    g.lineWidth = Math.max(0.6, p * 0.012);
    for (const [st, ox, oy] of [[L.lip, -0.012, -0.012], [L.fissure, 0, 0]]) {
      g.strokeStyle = st; g.beginPath();
      for (const r of runs) {
        const P = r.pts;
        for (let k = 1; k < P.length - 1; k++) {
          const hh = hash2(r.tiles[0] + k * 13, 3, 4161);
          if (hh < 0.66 || k % 2) continue;
          const w = ridgeWidth(r, P[k].s);
          if (w < 0.12 || !runShowsAt(r, P[k].s)) continue;
          const [nx, ny] = runNormal(P, k), sd = hh > 0.83 ? 1 : -1, len = w * (0.22 + 0.22 * hash2(k, r.tiles[0], 4163)), tw = (hash2(r.tiles[0], k, 4167) - 0.5) * 0.9;
          const tx = -ny, ty = nx, x0 = P[k][0] + ox + nx * sd * w * 0.06, y0 = P[k][1] + oy + ny * sd * w * 0.06;
          g.moveTo(x0 * p, y0 * p);
          g.lineTo((x0 + (nx * sd + tx * tw) * len * 0.5) * p, (y0 + (ny * sd + ty * tw) * len * 0.5) * p);
          g.lineTo((x0 + (nx * sd - tx * tw * 0.4) * len) * p, (y0 + (ny * sd - ty * tw * 0.4) * len) * p);
        }
      }
      g.stroke();
    }
  }
  // clods of the broken crust along both flanks
  for (const r of runs) {
    const P = r.pts;
    for (let k = 0; k < P.length; k += 2) {
      const w = ridgeWidth(r, P[k].s);
      if (w < 0.05 || !runShowsAt(r, P[k].s)) continue;
      const [nx, ny] = runNormal(P, k);
      for (const sd of [-1, 1]) {
        const h = hash2(r.tiles[0] + k * 7, sd + 2, 4151);
        if (h < 0.6) continue;
        const off = sd * w * (0.48 + 0.3 * h), x = (P[k][0] + nx * off) * p, y = (P[k][1] + ny * off) * p, rr = Math.max(0.6, (0.014 + 0.02 * h) * p);
        g.fillStyle = L.clod; g.beginPath(); g.ellipse(x + rr * 0.35, y + rr * 0.4, rr, rr * 0.8, h * 3, 0, Math.PI * 2); g.fill();
        g.fillStyle = L.clodLit; g.beginPath(); g.ellipse(x, y, rr * 0.85, rr * 0.7, h * 3, 0, Math.PI * 2); g.fill();
      }
    }
  }
  // The crack down the crest, and the dark root-veins showing in it here and there.
  g.strokeStyle = L.crack; g.lineWidth = Math.max(0.7, p * 0.024);
  for (const r of runs) for (const [k0, k1] of r.pieces) { crestPath(g, r, p, Math.max(r.pts[k0].s, 0.05), Math.min(r.pts[k1].s, r.L - 0.25)); g.stroke(); }
  g.strokeStyle = 'rgba(96,52,130,0.75)'; g.lineWidth = Math.max(0.7, p * 0.02);
  for (const r of runs) for (let s = 0.1 + r.h * 0.3; s < r.L - 0.3; s += 0.45 + 0.4 * hash2(r.tiles[0], Math.round(s * 10), 4157)) {
    if (!runShowsAt(r, s)) continue;
    crestPath(g, r, p, s, s + 0.2 + 0.5 * hash2(Math.round(s * 10), r.tiles[0], 4159)); g.stroke();
  }
}

/** A vein's width (tiles) along a run: `w`, narrowing with the ridge where it tapers out. */
const veinW = (w) => (r, s) => w * Math.min(1, ridgeWidth(r, s) / 0.26);

/** The veins' own light along each crest (a soft haze, a glow, a bright thread): added faintly by day and glowing at night. */
function paintRidgeVeins(g, runs, p) {
  for (const r of runs) if (!r.pieces) r.pieces = runPieces(r);
  fillRuns(g, runs, p, 1, 0, 0, 'rgba(140,60,255,0.10)', veinW(0.3), crestOff);
  fillRuns(g, runs, p, 1, 0, 0, 'rgba(150,70,255,0.16)', veinW(0.17), crestOff);
  fillRuns(g, runs, p, 1, 0, 0, 'rgba(165,90,255,0.32)', veinW(0.085), crestOff);
  fillRuns(g, runs, p, 1, 0, 0, 'rgba(205,160,255,0.9)', veinW(0.028), crestOff);
}

/**
 * The runs in view, when the ridges are drawn live (zoomed in past what the baked layers hold sharply, TUN_PX a tile:
 * drawn as curves at the screen's own resolution), else null (zoomed out: the baked layers, scaled down, are sharp).
 */
function tunnelsLive(T, ox, oy, z) {
  if (!T.runs || z * (R.dpr || 1) < TUN_PX * 1.25) return null;
  const x0 = -ox / z - 1, x1 = (R.w - ox) / z + 1, y0 = -oy / z - 1, y1 = (R.h - oy) / z + 1;
  return T.runs.filter((r) => r.x1 > x0 && r.x0 < x1 && r.y1 > y0 && r.y0 < y1);
}

/** The tunnels' ridges (with the ground: graded with it at dusk and night), and the faint veins by day; collapsed exits' scars. */
function drawTunnels(ctx, ox, oy, z) {
  const T = tunnelLayers();
  if (!T || !T.n) return;
  ctx.save();
  const near = tunnelsLive(T, ox, oy, z);
  if (near) {
    ctx.translate(ox, oy);
    paintRidges(ctx, near, z, T.look);
    ctx.globalAlpha = 0.15; // (by day the veins only show through the earth)
    paintRidgeVeins(ctx, near, z);
  } else {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(T.c, ox, oy, S.W * z, S.H * z);
    ctx.globalAlpha = 0.15;
    ctx.drawImage(T.g, ox, oy, S.W * z, S.H * z);
  }
  ctx.restore();
  for (const s of S.mur.shut || []) if (s.until > S.time) drawExitScar(ctx, ox + (s.x + 0.5) * z, oy + (s.y + 0.5) * z, z, (s.until - S.time) / MURMUR.shut);
  // Their dead (Active), where they fell, until one of them drags it off or it sinks into the ground.
  for (const d of S.mur.dead || []) {
    const age = S.time - d.t, a = clamp((MURMUR.craft.bodyLast - age) / 3, 0, 1);
    if (a > 0) drawMurmurBody(ctx, ox + d.x * z, oy + d.y * z, z, d.type, a, hash2(d.id, 3, 7) * Math.PI * 2);
  }
  drawHarrowMarks(ctx, ox, oy, z);
}

/**
 * The Harrow's marks on the ground (S.mur.craters, cracks, husks: see harrowState): the cave-in crater where it came up
 * (fading over its last minute), the slam's broken ground (its cracks lit, fading in 20 s; drawn `HARROW_CRACKS` tiles
 * across whatever the Harrow's size, as the slam's reach is), and where one fell, its body lying on its side (the dead
 * art) once it has come down (HARROW_DEATH.thud: before that drawHarrowDying draws it standing among the bots), its core
 * charging and bursting (HARROW_DEATH.burst), then dark, sinking in its last 10 s. The crater and cracks' light is
 * added at dusk and night.
 */
const HARROW_CRACKS = 6;
function drawHarrowMarks(ctx, ox, oy, z) {
  const M = S.mur;
  if (!M || !M.hw) return;
  const W = z * MURMUR_LOOK.harrow.size, n = fxNight(), ga = ctx.globalAlpha;
  const mark = (key, x, y, a, rot, glow, size, day) => {
    const art = ART[key];
    if (!art || a <= 0) return;
    ctx.globalAlpha = ga * a; drawArt(ctx, art, ox + x * z, oy + y * z, size || W, rot);
    const g = ART[key + '-glow'];
    if (g && glow > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, ga * a * glow * ((day || 0.25) + (1 - (day || 0.25)) * n)); drawArtRaw(ctx, g, ox + x * z, oy + y * z, size || W, rot); ctx.restore(); }
    ctx.globalAlpha = ga;
  };
  for (const c of M.craters || []) { const age = S.time - c.t; mark('harrow-crater', c.x + 0.5, c.y + 0.5, clamp((HARROW.crater - age) / 60, 0, 1) * clamp(age / 1.5, 0, 1), hash2(c.x, c.y, 5) * 6.28, clamp(1 - age / 240, 0.2, 1)); }
  for (const c of M.cracks || []) { const age = S.time - c.t; mark('harrow-cracks', c.x, c.y, clamp((20 - age) / 6, 0, 1), hash2(Math.round(c.x * 7), Math.round(c.y * 7), 3) * 6.28, clamp(1 - age / 12, 0, 1) * 1.4, z * HARROW_CRACKS); }
  for (const c of M.husks || []) {
    const age = S.time - c.t, D = HARROW_DEATH;
    if (age < D.thud) continue;
    const p = harrowHuskAt(c, age), glow = harrowCoreGlow(c, age);
    mark('harrow-fall-f0', p.x, p.y, clamp((HARROW.husk - age) / 10, 0, 1) * clamp((age - D.thud) / 0.12, 0, 1), p.rot, glow, 0, 0.6);
  }
}

/*
 * The Harrow's death, all looks (the game keeps only where and when it fell, S.mur.husks: { x, y, a, t }), timed from
 * that moment: it staggers, its core light stuttering, cracks of light racing out across its plates (die-f0); its
 * spires shatter, shards of crystal flung out all round (`shatter`); it topples onto its side (die-f1) and comes down
 * with a thud that shakes the ground and throws up a ring of dust (`thud`: the dead art from here, on the ground); the
 * light gathers in its core, which bursts in a violet flash and a shockwave (`burst`) and goes dark (`dark`). The
 * husk lies HARROW.husk s, as before. Its sound (sfx 'harrowdown', js/audio.js) is timed the same.
 */
const HARROW_DEATH = { shatter: 0.9, thud: 1.9, burst: 2.8, dark: 3.4, roll: 0.28 };
/** Where its body is at that age: rolling a little to its side as it topples (tiles across from where it fell), turned a little. */
function harrowHuskAt(c, age) {
  const D = HARROW_DEATH, a = c.a || 0, t = clamp((age - D.shatter) / (D.thud - D.shatter), 0, 1), e = t * t, side = hash2(Math.round(c.x * 10), Math.round(c.y * 10), 17) < 0.5 ? -1 : 1;
  return { x: c.x - Math.sin(a) * side * D.roll * e, y: c.y + Math.cos(a) * side * D.roll * e, rot: a + side * 0.1 * e, side };
}
/** How bright its core shows through the dead art (as mark's glow): gathering after it lands, flaring as it bursts, then dark. */
function harrowCoreGlow(c, age) {
  const D = HARROW_DEATH;
  if (age < D.burst) { const g = clamp((age - D.thud) / (D.burst - D.thud), 0, 1); return 0.5 + 1.6 * g * g + 0.3 * Math.sin(age * 30) * g; }
  return age < D.dark ? 2.6 * (1 - (age - D.burst) / (D.dark - D.burst)) ** 2 : 0;
}

/** The dying Harrows standing (before they come down), for the frame's list of what's drawn among the bots. */
function harrowDyingItems(items, inView) {
  const M = S.mur;
  if (!M || !M.husks) return;
  for (const c of M.husks) { const age = S.time - c.t; if (age >= 0 && age < HARROW_DEATH.thud + 0.12 && inView(c.x, c.y, 4)) items.push({ ent: 'harrowdie', x: c.x, y: c.y, h: c }); }
}

/** One of them, staggering and toppling (see HARROW_DEATH): its shadow, its frame, and its light stuttering and racing out over its plates. */
function drawHarrowDying(ctx, c, ox, oy, z) {
  const D = HARROW_DEATH, age = S.time - c.t, L = MURMUR_LOOK.harrow, W = z * L.size, seed = Math.round(c.x * 13) + Math.round(c.y * 7) * 131;
  const p = harrowHuskAt(c, age), ga = ctx.globalAlpha, out = clamp((D.thud + 0.12 - age) / 0.12, 0, 1);
  // staggering: reeling, swaying side to side, slowing as it goes
  const st = clamp(1 - age / D.thud, 0, 1), sway = Math.sin(age * 8.5) * 0.06 * st, back = Math.sin(clamp(age / D.shatter, 0, 1) * Math.PI) * 0.14;
  const rot = p.rot + sway, x = ox + (p.x - Math.cos(c.a || 0) * back) * z, y = oy + (p.y - Math.sin(c.a || 0) * back) * z;
  const k = 1 - 0.04 * clamp((age - D.shatter) / (D.thud - D.shatter), 0, 1);
  ctx.save(); // (its shadow, as it stands; going as it comes down)
  ctx.translate(x + z * 0.03, y + z * 0.08); ctx.rotate(rot);
  ctx.fillStyle = `rgba(20,8,20,${0.3 * out})`; ctx.beginPath(); ctx.ellipse(0, 0, z * L.sh[0], z * L.sh[1], 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // the frames: staggering, then (crossfading over a fifth of a second) toppling
  const f = clamp((age - D.shatter + 0.08) / 0.2, 0, 1), A = ART['harrow-die-f0'] || ART['harrow-hurt-f0'], B = ART['harrow-die-f1'] || ART['harrow-fall-f0'];
  ctx.globalAlpha = ga * out;
  if (f < 1 && A) drawArt(ctx, A, x, y, W * k, rot);
  if (f > 0 && B) { ctx.globalAlpha = ga * out * f; drawArt(ctx, B, x, y, W * k, rot); }
  // its light: stuttering (a hash of the moment, so it's the same each time it's drawn), cracks of light racing out from
  // the core over the plates as it staggers (the glow drawn clipped to a growing disc), dimming as it topples
  const ga2 = ART['harrow-die-f0-glow'], gb = ART['harrow-die-f1-glow'], n = fxNight();
  const stut = hash2(Math.floor(age * 24), seed, 5) > 0.4 ? 1 : 0.2, lit = (0.55 + 0.45 * n) * out;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (ga2 && f < 1) {
    ctx.globalAlpha = Math.min(1, ga * lit * (1 - f) * stut * 0.7); drawArtRaw(ctx, ga2, x, y, W * k, rot);
    const race = clamp((age - 0.12) / 0.6, 0, 1);
    if (race > 0) {
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, W * 0.55 * race, 0, Math.PI * 2); ctx.clip();
      ctx.globalAlpha = Math.min(1, ga * lit * (1 - f) * (1.2 - 0.4 * race) * (0.6 + 0.4 * stut)); drawArtRaw(ctx, ga2, x, y, W * k, rot);
      ctx.restore();
    }
  }
  if (gb && f > 0) { ctx.globalAlpha = Math.min(1, ga * lit * f * stut * clamp(1.1 - (age - D.shatter) / (D.thud - D.shatter), 0.35, 1)); drawArtRaw(ctx, gb, x, y, W * k, rot); }
  ctx.restore();
  ctx.globalAlpha = ga;
}

/**
 * Over everything: its death's effects (HARROW_DEATH). The spires' shards flung out, tumbling, falling and lying a
 * moment where they land; a flash where they broke; the ring of dust as it comes down; the core's violet flash and
 * its shockwave. All from the clock and a hash of where it fell: nothing kept.
 */
function drawHarrowDeathFx(ctx, ox, oy, z) {
  const M = S.mur;
  if (!M || !M.husks || !M.husks.length) return;
  const D = HARROW_DEATH, n = fxNight();
  for (const c of M.husks) {
    const age = S.time - c.t;
    if (age < D.shatter - 0.05 || age > 5) continue;
    const seed = Math.round(c.x * 13) + Math.round(c.y * 7) * 131, a0 = c.a || 0, ca = Math.cos(a0), sa = Math.sin(a0);
    const at = (lx, ly) => [ox + (c.x + lx * ca - ly * sa) * z, oy + (c.y + lx * sa + ly * ca) * z];
    ctx.save();
    // the shards: out from along its spine, up and out, tumbling; down, a moment on the ground, gone
    const ts = age - D.shatter;
    if (ts > 0 && ts < 3.2) {
      for (let i = 0, N = fxCount(28); i < N; i++) {
        const h = (q) => hash2(seed, i, q), lx = -1.2 + 1.9 * h(1), ly = (h(2) - 0.5) * 0.35, t = ts - h(3) * 0.12;
        if (t <= 0) continue;
        const dir = Math.atan2(ly + (h(4) - 0.5) * 0.9 * (h(5) < 0.5 ? -1 : 1), (h(6) - 0.5) * 0.7) + a0, sp = 1.6 + 3.2 * h(7), vz = 2.5 + 4 * h(8), g = 13;
        const tl = (2 * vz) / g, tf = Math.min(t, tl), d = sp * tf * (1 - 0.15 * tf), hgt = Math.max(0, vz * tf - 0.5 * g * tf * tf);
        const [bx, by] = at(lx, ly), x = bx + Math.cos(dir) * d * z, y = by + Math.sin(dir) * d * z - hgt * z * 0.45;
        const fade = t < tl ? 1 : clamp(1 - (t - tl) / 1.4, 0, 1);
        if (fade <= 0) continue;
        const len = z * (0.12 + 0.22 * h(9)), spin = t < tl ? h(10) * 6.28 + t * (6 + 10 * h(11)) : h(10) * 6.28 + tl * (6 + 10 * h(11));
        ctx.save(); ctx.translate(x, y); ctx.rotate(spin);
        if (t >= tl) { ctx.fillStyle = `rgba(20,8,20,${0.25 * fade})`; ctx.beginPath(); ctx.ellipse(len * 0.1, len * 0.12, len * 0.5, len * 0.16, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = fade;
        ctx.fillStyle = fxDim(h(12) < 0.5 ? '#c9b4f2' : '#a98ae0'); ctx.strokeStyle = 'rgba(60,30,90,0.6)'; ctx.lineWidth = Math.max(0.6, z * 0.012);
        ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(-len * 0.1, -len * 0.14); ctx.lineTo(len * 0.5, 0); ctx.lineTo(-len * 0.05, len * 0.13); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(245,235,255,0.75)'; ctx.beginPath(); ctx.moveTo(-len * 0.3, -len * 0.02); ctx.lineTo(len * 0.35, 0); ctx.lineTo(-len * 0.1, -len * 0.09); ctx.closePath(); ctx.fill();
        // (their light, in flight: a spark of the core's violet, at night the more)
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade * (t < tl ? 0.55 : 0.2 * (1 - (t - tl) / 1.4)) * (0.5 + 0.5 * n);
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, len * 0.9); gr.addColorStop(0, 'rgba(210,170,255,0.9)'); gr.addColorStop(1, 'rgba(150,80,255,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, len * 0.9, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // where they broke: a flash along the spine
      if (ts < 0.35) {
        ctx.globalCompositeOperation = 'lighter';
        for (const lx of [-1.0, -0.4, 0.2]) {
          const [x, y] = at(lx, 0), r = z * (0.6 + 1.4 * ts), al = (1 - ts / 0.35) * 0.8;
          const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(240,225,255,${al})`); gr.addColorStop(0.4, `rgba(180,120,255,${al * 0.6})`); gr.addColorStop(1, 'rgba(150,80,255,0)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    // the thud: a ring of dust rolling out from under it, and a darker ring of the ground jumping
    const td = age - D.thud, p = harrowHuskAt(c, Math.max(age, D.thud));
    if (td > 0 && td < 1.8) {
      const e = 1 - (1 - td / 1.8) ** 3, R0 = z * (1.3 + 2.6 * e), cx = ox + p.x * z, cy = oy + p.y * z;
      if (td < 0.5) { ctx.strokeStyle = `rgba(60,40,28,${0.35 * (1 - td / 0.5)})`; ctx.lineWidth = z * 0.12 * (1 - td / 0.5) + 1; ctx.beginPath(); ctx.ellipse(cx, cy, z * (1.2 + 3.2 * td / 0.5), z * (0.9 + 2.8 * td / 0.5), p.rot, 0, Math.PI * 2); ctx.stroke(); }
      for (let i = 0, N = fxCount(22); i < N; i++) {
        const h = (q) => hash2(seed, i, 40 + q), ang = (i / N) * Math.PI * 2 + h(1) * 0.3, r = R0 * (0.85 + 0.3 * h(2)) * (Math.abs(Math.cos(ang - p.rot)) * 0.25 + 0.85);
        const px = cx + Math.cos(ang) * r, py = cy + Math.sin(ang) * r * 0.9 - td * z * 0.25 * h(3), pr = z * (0.35 + 0.5 * h(4)) * (0.6 + 0.8 * e);
        const al = 0.6 * (1 - td / 1.8) * (td < 0.08 ? td / 0.08 : 1);
        const gr = ctx.createRadialGradient(px, py, 0, px, py, pr);
        gr.addColorStop(0, fxMix('#9c8466', '#0d1018', n * 0.72, al)); gr.addColorStop(1, fxMix('#9c8466', '#0d1018', n * 0.72, 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
      }
    }
    // the core bursting: a violet flash, a shockwave racing out
    const tb = age - D.burst;
    if (tb > -0.4 && tb < 1.1) {
      const cx = ox + p.x * z, cy = oy + p.y * z;
      ctx.globalCompositeOperation = 'lighter';
      const fl = tb < 0 ? 0.25 * (1 + tb / 0.4) : tb < 0.08 ? 1 : Math.max(0, 1 - (tb - 0.08) / 0.55), r = z * (tb < 0 ? 1.2 : 1.6 + 2.4 * Math.min(1, tb / 0.3));
      if (fl > 0) {
        const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(255,248,255,${fl})`); gr.addColorStop(0.25, `rgba(200,140,255,${0.8 * fl})`); gr.addColorStop(1, 'rgba(120,50,255,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      if (tb > 0) {
        const q = Math.min(1, tb / 0.75), rr = z * (0.8 + 5.4 * (1 - (1 - q) ** 2)), al = (1 - q) ** 1.5;
        ctx.strokeStyle = `rgba(199,125,255,${0.85 * al})`; ctx.lineWidth = Math.max(1.5, z * 0.28 * (1 - q)); ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = `rgba(245,235,255,${0.9 * al})`; ctx.lineWidth = Math.max(1, z * 0.07 * (1 - q)); ctx.beginPath(); ctx.arc(cx, cy, rr * 0.97, 0, Math.PI * 2); ctx.stroke();
        // (motes of its light, rising off it and going out)
        for (let i = 0, N = fxCount(16); i < N; i++) {
          const h = (q2) => hash2(seed, i, 70 + q2), t = tb - h(1) * 0.2;
          if (t <= 0 || t > 1.1) continue;
          const ang = h(2) * 6.28, d = z * (0.3 + 2.2 * h(3)) * Math.min(1, t * 2), mx = cx + Math.cos(ang) * d, my = cy + Math.sin(ang) * d * 0.8 - t * z * (0.8 + h(4));
          ctx.fillStyle = `rgba(215,180,255,${0.8 * (1 - t / 1.1)})`; ctx.beginPath(); ctx.arc(mx, my, Math.max(1, z * 0.05), 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

/** One of the Murmur dead: a dark heap, limbs drawn in, the Crystal under its skin gone dull (a, how much is left of it). */
function drawMurmurBody(ctx, x, y, s, type, a, rot) {
  const k = type === 'brute' ? 1.7 : 1;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.globalAlpha *= a;
  ctx.fillStyle = 'rgba(10,4,12,0.35)';
  ctx.beginPath(); ctx.ellipse(s * 0.02, s * 0.05, s * 0.17 * k, s * 0.09 * k, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = type === 'brute' ? '#2a1a12' : '#1e0f22'; ctx.lineWidth = Math.max(1, s * 0.025 * k); ctx.lineCap = 'round';
  ctx.beginPath();
  for (const sy of [-1, 1]) { ctx.moveTo(-s * 0.04 * k, sy * s * 0.05 * k); ctx.lineTo(-s * 0.1 * k, sy * s * 0.1 * k); ctx.moveTo(s * 0.05 * k, sy * s * 0.05 * k); ctx.lineTo(s * 0.02 * k, sy * s * 0.11 * k); }
  ctx.stroke();
  ctx.fillStyle = type === 'brute' ? '#3a2519' : '#2b1631';
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.13 * k, s * 0.075 * k, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(140,100,190,0.55)'; // (dull crystal along its back)
  for (let n = 0; n < 3; n++) { ctx.beginPath(); ctx.arc((n - 1) * s * 0.045 * k, -s * 0.02 * k, s * 0.012 * k, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

/**
 * At night (after the ground is graded): the veins glow, and pulses of light run along them back to the nest (each
 * tile in view lit as a band, by how far it is from its nest along the network, moves past it), on the ridge's curve.
 */
function drawTunnelGlow(ctx, ox, oy, z, v0, v1) {
  const n = fxNight(), T = n > 0.02 ? tunnelLayers() : null;
  if (!T || !T.n) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = n * (0.6 + 0.15 * Math.sin(R.time * 1.3));
  const near = tunnelsLive(T, ox, oy, z);
  if (near) {
    // Zoomed in: the veins drawn live, and the pulses flowing smoothly along each curve (its length counted from the
    // nest end, between how far along the network its two ends are).
    ctx.translate(ox, oy);
    paintRidgeVeins(ctx, near, z);
    ctx.globalAlpha = 1;
    let drawn = 0;
    for (const r of near) {
      const t0 = r.tiles[0], t1 = r.tiles[r.tiles.length - 1], d0 = T.dist[t0], d1 = T.dist[t1];
      if (d0 === 65535 || d1 === 65535) continue;
      for (let k = 0; k < r.pts.length && drawn < 900; k += 2) {
        const q = r.pts[k];
        if (!runShowsAt(r, q.s)) continue;
        const d = d0 + (d1 - d0) * (r.L > 0 ? q.s / r.L : 0), ph = (((d * 0.5 + R.time * 1.4) % 4) + 4) % 4, k2 = ph < 1 ? 1 - ph : 0;
        if (k2 <= 0.05) continue;
        drawn++;
        const [nx, ny] = runNormal(r.pts, k), o = crestOff(r, q.s);
        fxGlow(ctx, (q[0] + nx * o) * z, (q[1] + ny * o) * z, z * 0.3 * Math.min(1, ridgeWidth(r, q.s) / 0.26 + 0.2), '#c08cff', n * k2 * 0.5);
      }
    }
    ctx.restore();
    return;
  }
  ctx.drawImage(T.g, ox, oy, S.W * z, S.H * z);
  const i0 = Math.max(0, Math.floor(v0.x) - 1), i1 = Math.min(S.W - 1, Math.ceil(v1.x) + 1), j0 = Math.max(0, Math.floor(v0.y) - 1), j1 = Math.min(S.H - 1, Math.ceil(v1.y) + 1);
  let drawn = z < 8 ? 300 : 0; // (zoomed right out, the glowing veins alone: the pulses would be specks)
  for (let j = j0; j <= j1 && drawn < 300; j++) for (let i = i0; i <= i1; i++) {
    const t = j * S.W + i, d = T.dist[t];
    if (!S.tun[t] || d === 65535 || S.road[t]) continue;
    const ph = (((d * 0.5 + R.time * 1.4) % 4) + 4) % 4, k = ph < 1 ? 1 - ph : 0; // (bands every 8 tiles, flowing toward the nest)
    if (k <= 0.05) continue;
    drawn++;
    const [px, py] = tunnelPoint(t);
    fxGlow(ctx, ox + px * z, oy + py * z, z * 0.4, '#c08cff', n * k * 0.75);
  }
  ctx.restore();
}

/**
 * The Deep's mound (the Hollow): a nest half again as big, ringed by crystal spires, with the Deep's tendril star
 * (wider than a Hauler, LORE.md) rising out of its top and stirring.
 */
function drawMound(ctx, cx, cy, s, b) {
  const t = R.time, S2 = s * 1.6, tier = deepSurgeTier(b);
  const pulse = 0.5 + 0.5 * Math.sin(t * (2.2 + 0.55 * tier) + (b ? b.id : 0));
  if (tier) fxGround(ctx, cx, cy, s * (1.8 + 0.3 * tier), '#cf75ff', (0.12 + 0.07 * tier) * pulse);
  // The art (renderer/b/murmur_moles.js, the Burrow's level 4: a night render, drawn as it is since it's always night in
  // the Hollow): drawn at the nests' size (see drawNest), with their danger ring.
  const art = ART['deep-mound-hollow'];
  if (art) {
    const r = s * (2.4 + 0.12 * tier);
    ctx.save();
    ctx.strokeStyle = `rgba(255,70,90,${0.25 + (0.35 + 0.08 * tier) * pulse})`; ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.setLineDash([s * 0.24, s * 0.16]);
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.1, r * (0.92 + 0.05 * pulse), r * 0.72 * (0.92 + 0.05 * pulse), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    drawArt(ctx, art, cx, cy, s * 1.5);
    return;
  }
  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < 7; k++) { // the crystal spires round it
    const a = (k / 7) * Math.PI * 2 + 0.4, x = cx + Math.cos(a) * S2 * 0.62, y = cy + Math.sin(a) * S2 * 0.44, hgt = S2 * (0.28 + 0.12 * ((k * 37) % 5) / 5);
    ctx.fillStyle = 'rgba(20,8,24,0.35)'; ctx.beginPath(); ctx.ellipse(x + s * 0.05, y + s * 0.04, s * 0.1, s * 0.05, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9b0ff'; ctx.beginPath(); ctx.moveTo(x - s * 0.07, y); ctx.lineTo(x, y - hgt); ctx.lineTo(x + s * 0.07, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8758f0'; ctx.beginPath(); ctx.moveTo(x, y - hgt); ctx.lineTo(x + s * 0.07, y); ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  drawNest(ctx, cx, cy, S2, b);
  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < 5; k++) { // the tendril star, never seen whole
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2 + Math.sin(t * 0.6 + k) * 0.15, len = s * (0.55 + 0.12 * Math.sin(t * 0.9 + k * 1.7));
    const x1 = cx + Math.cos(a) * len, y1 = cy - s * 0.35 + Math.sin(a) * len * 0.55;
    ctx.strokeStyle = '#2a1030'; ctx.lineWidth = s * 0.11;
    ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.35); ctx.quadraticCurveTo((cx + x1) / 2 + Math.sin(t + k) * s * 0.08, (cy - s * 0.35 + y1) / 2 - s * 0.15, x1, y1); ctx.stroke();
    ctx.strokeStyle = `rgba(199,125,255,${0.55 + 0.3 * Math.sin(t * 1.4 + k)})`; ctx.lineWidth = s * 0.03;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Horde's Maw (BDEFS maw): a great Murmur mound at the far end of Long haul. Infested ground far round it, a ring of
 * crystal spires, the biggest nest art there is, a red danger ring, and a violet pulse that quickens as it cracks
 * (deepSurgeTier) and while a wave is coming out of it.
 */
function drawMaw(ctx, cx, cy, s, b) {
  const t = R.time, tier = deepSurgeTier(b), out = S && S.horde && S.horde.q && S.horde.q.length ? 1 : 0;
  const pulse = 0.5 + 0.5 * Math.sin(t * (1.6 + 0.5 * tier + out) + (b ? b.id : 0)), r = s * 3.4;
  const g = ctx.createRadialGradient(cx, cy + s * 0.2, s * 0.4, cx, cy + s * 0.2, r);
  g.addColorStop(0, 'rgba(70,14,60,0.6)'); g.addColorStop(0.6, 'rgba(80,20,70,0.28)'); g.addColorStop(1, 'rgba(80,20,70,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.2, r, r * 0.78, 0, 0, Math.PI * 2); ctx.fill();
  if (typeof fxGround === 'function') fxGround(ctx, cx, cy, s * (2.6 + 0.3 * tier), '#cf75ff', (0.12 + 0.06 * tier + 0.1 * out) * pulse);
  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < 9; k++) { // the crystal spires round it
    const a = (k / 9) * Math.PI * 2 + 0.3, x = cx + Math.cos(a) * s * 2.1, y = cy + Math.sin(a) * s * 1.55, hgt = s * (0.55 + 0.25 * ((k * 37) % 5) / 5);
    ctx.fillStyle = 'rgba(20,8,24,0.35)'; ctx.beginPath(); ctx.ellipse(x + s * 0.08, y + s * 0.05, s * 0.16, s * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9b0ff'; ctx.beginPath(); ctx.moveTo(x - s * 0.12, y); ctx.lineTo(x, y - hgt); ctx.lineTo(x + s * 0.12, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8758f0'; ctx.beginPath(); ctx.moveTo(x, y - hgt); ctx.lineTo(x + s * 0.12, y); ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = `rgba(255,70,90,${0.3 + 0.4 * pulse})`; ctx.lineWidth = Math.max(2, s * 0.08);
  ctx.setLineDash([s * 0.3, s * 0.2]);
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.15, r * 0.82, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  const art = ART['nest-3'];
  if (art) drawArt(ctx, art, cx, cy - s * 0.2, s * 3.1);
  else drawNest(ctx, cx, cy, s * 2.6, b);
  if (typeof fxGlow === 'function') fxGlow(ctx, cx, cy - s * 0.4, s * (0.9 + 0.3 * pulse), '#b07aff', 0.25 + 0.3 * pulse + 0.2 * out);
}

/**
 * A tunnel exit (screen centre cx, cy; s px a tile; b the exit): a mound of churned earth round a dark hole, root-veins
 * spilling out of it (glowing at night), and while the Murmur are up, a slow violet breath of light from below.
 */
function drawBurrow(ctx, cx, cy, s, b) {
  const t = R.time, n = typeof fxNight === 'function' ? fxNight() : 0, h = b ? hash2(b.id, 3, 7) : 0.5;
  const art = ART['tunnel-exit'];
  if (art) { // (renderer/b/hollow.js c=exit: one for every biome, the soil thrown up from below; re-lit for the time of day)
    drawArt(ctx, art, cx, cy, s);
    const up = S && S.mur && S.mur.night ? 1 : 0, br = 0.5 + 0.5 * Math.sin(t * 1.7 + h * 6);
    if (typeof fxGlow === 'function') fxGlow(ctx, cx, cy - s * 0.02, s * (0.22 + 0.1 * br), '#b07aff', (0.06 + 0.25 * n + 0.25 * up) * (0.6 + 0.4 * br));
    return;
  }
  ctx.save();
  // The heaved mound, its shadow first.
  ctx.fillStyle = 'rgba(16,8,14,0.4)';
  ctx.beginPath(); ctx.ellipse(cx + s * 0.04, cy + s * 0.16, s * 0.48, s * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(cx - s * 0.1, cy - s * 0.12, s * 0.05, cx, cy, s * 0.5);
  g.addColorStop(0, '#8a6a55'); g.addColorStop(0.6, '#5a3f33'); g.addColorStop(1, '#3a2724');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let k = 0; k <= 18; k++) {
    const a = (k / 18) * Math.PI * 2, r = s * (0.42 + 0.06 * Math.sin(a * 4 + h * 9));
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.66 + s * 0.03;
    if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.fill();
  // Clods on the rim.
  ctx.fillStyle = '#6b4d3e';
  for (let k = 0; k < 6; k++) { const a = h * 6 + k * 1.05, r = s * 0.36; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.62, s * 0.05, 0, Math.PI * 2); ctx.fill(); }
  // The hole.
  ctx.fillStyle = '#0d060c';
  ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.2, s * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  // Root-veins spilling over the rim.
  ctx.strokeStyle = `rgba(184,130,255,${0.45 + 0.5 * n})`; ctx.lineWidth = Math.max(1, s * 0.035); ctx.lineCap = 'round';
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = h * 5 + k * 1.6, r0 = s * 0.18, r1 = s * (0.44 + 0.08 * Math.sin(k + h));
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.6);
    ctx.quadraticCurveTo(cx + Math.cos(a + 0.4) * r1 * 0.7, cy + Math.sin(a + 0.4) * r1 * 0.45, cx + Math.cos(a + 0.2) * r1, cy + Math.sin(a + 0.2) * r1 * 0.62);
  }
  ctx.stroke();
  ctx.restore();
  // A violet breath from the hole: faint by day, stronger at night, strongest while they're up.
  const up = S && S.mur && S.mur.night ? 1 : 0, br = 0.5 + 0.5 * Math.sin(t * 1.7 + h * 6);
  if (typeof fxGlow === 'function') fxGlow(ctx, cx, cy, s * (0.35 + 0.15 * br), '#b07aff', (0.12 + 0.35 * n + 0.25 * up) * (0.6 + 0.4 * br));
}

/** Where an exit was collapsed (frac: how much of its time shut is left, 1 to 0): a caved-in pit of loose earth, fading as it settles. */
function drawExitScar(ctx, x, y, s, frac) {
  const art = ART['tunnel-exit-collapsed'];
  if (art) { // (caved in: fading as it settles; drawn with the ground, so graded with it)
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * (0.45 + 0.55 * Math.max(0, Math.min(1, frac)));
    drawArtRaw(ctx, art, x, y, s);
    ctx.globalAlpha = ga;
    return;
  }
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.45 * Math.max(0, Math.min(1, frac));
  ctx.fillStyle = 'rgba(40,26,22,0.8)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.04, s * 0.34, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,92,72,0.7)'; ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  for (let k = 0; k < 5; k++) { const a = k * 1.25 + 0.3; ctx.moveTo(x + Math.cos(a) * s * 0.08, y + Math.sin(a) * s * 0.05); ctx.lineTo(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.18); }
  ctx.stroke();
  ctx.restore();
}

/** The tunnels on the minimap: a layer of their own, a pixel a tile, made again when the network changes. */
function minimapTunnels() {
  if (!S || !S.tun || !S.mur) return null;
  let M = R.tunMM;
  if (!M || M.of !== S || M.c.width !== S.W || M.c.height !== S.H) { const c = (M && M.c) || document.createElement('canvas'); c.width = S.W; c.height = S.H; M = R.tunMM = { of: S, c, ver: -1 }; }
  if (M.ver !== S.mur.ver) {
    M.ver = S.mur.ver;
    const g = M.c.getContext('2d'), img = g.createImageData(S.W, S.H);
    for (let t = 0; t < S.tun.length; t++) if (S.tun[t]) { const k = t * 4; img.data[k] = 168; img.data[k + 1] = 112; img.data[k + 2] = 255; img.data[k + 3] = 200; }
    g.putImageData(img, 0, 0);
  }
  return M.c;
}

/** A creature (see WILD): a Scuttler is small and quick, a Brute big and armoured; legs scurry as it moves. */
/*
 * The Murmur (renderer/b/murmur_moles.js; art in the Murmur's own bundle, see ensureMurmurArt). Each is drawn true to the
 * others' size but the Brute, shrunk to fit the map: the frame's width in tiles. Its shadow: half-length and half-width
 * (tiles, turned with it). walk: walking frames a second.
 */
const MURMUR_LOOK = {
  scuttler: { size: 0.62, sh: [0.17, 0.1], walk: 10 },
  spitter: { size: 0.73, sh: [0.2, 0.13], walk: 9 },
  leech: { size: 0.81, sh: [0.24, 0.16], walk: 6 },
  sapper: { size: 0.9, sh: [0.3, 0.12], walk: 7 },
  brute: { size: 0.82, sh: [0.29, 0.17], walk: 6 },
  // The Harrow (renderer/b/murmur_behemoth.js, frame 18 world units): drawn 4.8 tiles across, its body about 3.6 by 2.4;
  // eight walking frames (`frames`, half a step each); its light pool `light` tiles across (not size x 2.4: it would
  // cover a base), its hp bar `bar` tiles wide; it turns `turn` radians a second (the rest snap round at 11).
  harrow: { size: 4.8, sh: [1.68, 1.0], walk: 6, frames: 8, light: 7.5, bar: 2, turn: 1.8 },
};
/**
 * The Harrow's own takes on the actions (its frames: harrow-<key>-f<n>): rearing then slamming, flinching, coming up out
 * of its crater. (Its bite, its breathing and the slam's crouch and blow are timed in drawHarrowBody; its death in
 * drawHarrowDying.)
 */
const HARROW_POSES = {
  slam: { key: 'slam', n: 2, times: [HARROW.rear, 0.6] },
  hurt: { key: 'hurt', n: 1, dt: 1 },
  up: { key: 'up', n: 3, dt: HARROW.up / 3, once: true },
};
/**
 * Their actions (u.pose, timed by u.poseT): art <type>-<key>-f<n>, n frames, each dt seconds (or each its own: times),
 * looping (or once: held on the last). Feeding: the star pulsing, the sac swelling with each draw. Spitting: wind-up,
 * the spit, recoil, recovering. Digging in: soil flying from each hand in turn. Under: the heave rising and splitting
 * as it goes. Up: the ground bursting, hands and star through, head and shoulders, climbing out.
 */
const MURMUR_POSES = {
  feed: { key: 'feed', n: 4, dt: 0.18 },
  spit: { key: 'spit', n: 4, times: [0.42, 0.14, 0.2, 0.24] },
  dig: { key: 'dig', n: 4, dt: 0.13 },
  under: { key: 'under', n: 4, dt: 0.22 },
  up: { key: 'up', n: 5, dt: 0.17, once: true },
};

/** Which of its frames a creature shows now: { key, k (the frame), pose (its MURMUR_POSES entry, if acting) }. */
function murmurFrame(u) {
  const P = u.pose && ((u.type === 'harrow' && HARROW_POSES[u.pose]) || MURMUR_POSES[u.pose]);
  if (P) {
    const t = typeof u.poseT === 'number' ? u.poseT : R.time + (u.id || 0) * 0.37;
    let k = 0;
    if (P.times) {
      let r = t % P.times.reduce((a, b) => a + b, 0);
      while (k < P.n - 1 && r >= P.times[k]) r -= P.times[k++];
    } else k = P.once ? Math.min(P.n - 1, Math.floor(t / P.dt)) : Math.floor(t / P.dt) % P.n;
    const key = `${u.type}-${P.key}-f${k}`;
    if (ART[key]) return { key, k, pose: P };
  }
  const L = MURMUR_LOOK[u.type] || MURMUR_LOOK.scuttler, moving = (u.moved || u.fought) && !P;
  const k = moving ? Math.floor(R.time * L.walk + (u.id || 0)) % (L.frames || 4) : 0;
  return { key: `${u.type}-f${k}`, k, pose: null };
}

/** How full of charge it is (0..1: what its crystal's glow follows); a creature from before charge was kept: well fed. */
function murmurCharge(u) { return typeof u.charge === 'number' && u.charge === u.charge ? clamp(u.charge, 0, 1) : 0.75; }

/**
 * The light of its crystal (and the Leech's sac), over the sprite: its glow image added, as bright as it is charged,
 * stronger as the light goes, pulsing slowly as it breathes (faster while a Leech drinks; the Spitter's pouches flaring
 * as it winds up and dimming as they empty; the heave's chips of crystal glinting).
 */
function murmurGlow(ctx, u, fr, x, y, w, face) {
  const g = ART[fr.key + '-glow'];
  if (!g) return;
  const id = u.id || 0, ch = murmurCharge(u);
  let pulse = 0.8 + 0.2 * Math.sin(R.time * 2.4 + id * 1.7);
  if (u.pose === 'feed') pulse = 0.85 + 0.3 * Math.max(0, Math.sin(R.time * 8 + id));
  else if (u.pose === 'spit' && fr.pose) pulse = [1.25, 1.35, 0.55, 0.8][fr.k] || 1;
  else if (u.type === 'harrow' && u.pose === 'slam' && fr.pose) pulse = fr.k ? 1.5 : 1.15; // (the Harrow slamming: its core flares)
  else if (u.type === 'harrow' && u.pose === 'hurt') pulse = 0.5 + 0.5 * Math.abs(Math.sin(R.time * 18)); // (flinching: its light stutters)
  else if (u.type === 'harrow' && fr.bite) pulse = 1.1 + 0.4 * fr.bite; // (biting: the throat flares)
  else if (u.type === 'harrow') pulse = 0.72 + 0.4 * harrowBreath(id); // (the core's slow heartbeat, through the seams)
  else if (u.pose === 'under') pulse = 0.45 + 0.75 * Math.pow(Math.max(0, Math.sin(R.time * 2.7 + id * 2.3)), 8) + 0.2 * Math.max(0, Math.sin(R.time * 4.1 + id));
  const a = (0.22 + 0.78 * fxNight()) * (0.12 + 0.88 * Math.pow(ch, 0.9)) * pulse;
  if (a < 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= Math.min(1, a);
  drawArtRaw(ctx, g, x, y, w, face);
  ctx.restore();
}

/**
 * Can the colony on this device see a Sapper under the ground here? Within SIGHT_R tiles of any of its buildings, its
 * bots or its streetlamps (its allies' too). Watching a game with no colony of your own, everything shows. Kept a
 * moment per creature.
 */
const SIGHT_R = 6;
function colonySees(x, y) {
  if (!(ME >= 0) || !S.players[ME]) return true;
  const r2 = SIGHT_R * SIGHT_R, ours = (o) => o >= 0 && (o === ME || !foes(ME, o)) && !isWild(o);
  for (const b of S.buildings) if (!b.dead && ours(b.owner) && (b.x + 0.5 - x) ** 2 + (b.y + 0.5 - y) ** 2 < r2) return true;
  for (const b of S.bots) if (!b.dead && ours(b.owner) && (b.x - x) ** 2 + (b.y - y) ** 2 < r2) return true;
  if (S.road) {
    const i0 = Math.max(0, Math.floor(x - SIGHT_R)), i1 = Math.min(S.W - 1, Math.ceil(x + SIGHT_R)), j0 = Math.max(0, Math.floor(y - SIGHT_R)), j1 = Math.min(S.H - 1, Math.ceil(y + SIGHT_R));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = j * S.W + i; // (a lamp: every third tile of road on open ground, as streetLamps has them)
      if ((i + 2 * j) % 3 || !S.road[t] || S.terrain[t] !== T_GROUND || S.bAt[t] || (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 >= r2) continue;
      if (ours(wayOwner(t))) return true;
    }
  }
  return false;
}
function murmurInSight(u) {
  const c = R.sight || (R.sight = new Map()), e = c.get(u.id);
  if (e && e.of === S && R.time - e.t < 0.5 && Math.abs(e.x - u.x) < 0.3 && Math.abs(e.y - u.y) < 0.3) return e.v;
  if (c.size > 300) c.clear();
  const v = colonySees(u.x, u.y);
  c.set(u.id, { of: S, t: R.time, x: u.x, y: u.y, v });
  return v;
}

/** Where a creature faces: as it goes, or while it spits, at what it's spitting at (u.fx: { x, y } or [x, y]); the Harrow swinging round slowly (rface). */
function murmurFace(u) {
  const t = u.pose === 'spit' && u.fx, tx = t && (Array.isArray(t) ? t[0] : t.x), ty = t && (Array.isArray(t) ? t[1] : t.y);
  if (u.type === 'harrow' && typeof u.rface === 'number') return u.rface;
  return t && tx === +tx && ty === +ty && (tx !== u.x || ty !== u.y) ? Math.atan2(ty - u.y, tx - u.x) : u.face || 0;
}

/** The Harrow's breath (0..1): a slow heave, the core's light swelling with it. */
function harrowBreath(id) { const p = (R.time * 0.55 + (id || 0) * 0.31) % 1; return Math.pow(Math.sin(p * Math.PI), 2); }

/**
 * How the Harrow's body moves on its frame (all looks: the game only keeps its pose and its clock): { k (scale), dx, dy
 * (tiles, along and across it), rot }. Standing, it breathes; walking, its weight dips with each footfall; biting (just
 * after a blow: u.cd, set to HARROW.every by one), it lunges and draws back; the slam crouches before it rears, rises
 * toward you as it rears, and squashes into the ground as it lands.
 */
function harrowMotion(u, fr) {
  const o = { k: 1, dx: 0, dy: 0, rot: 0 }, id = u.id || 0;
  if (u.pose === 'slam') {
    const t = u.poseT || 0, H = HARROW;
    if (t < 0.28) { const c = Math.sin((t / 0.28) * Math.PI); o.k = 1 - 0.035 * c; o.dx = -0.12 * c; } // (the crouch: gathering itself)
    else if (t < H.rear) { const r = (t - 0.28) / (H.rear - 0.28), e = 1 - (1 - r) * (1 - r); o.k = 1 + 0.07 * e; o.dx = -0.06 * e; o.rot = Math.sin(t * 11) * 0.012 * e; } // (up, toward you, trembling at the top)
    else { const r = Math.min(1, (t - H.rear) / 0.18); o.k = 1.07 - 0.1 * r + 0.03 * Math.min(1, (t - H.rear) / 0.5); o.dx = 0.1 * r; } // (down: the weight of it into the ground)
    return o;
  }
  if (fr.bite) { const b = fr.bite; o.dx = 0.22 * Math.sin(b * Math.PI); o.k = 1 + 0.015 * Math.sin(b * Math.PI); return o; }
  if (fr.pose) return o;
  if (u.moved || u.fought) { const ph = (R.time * MURMUR_LOOK.harrow.walk + id) * Math.PI / 2 + Math.PI / 2; o.k = 1 - 0.008 * (0.5 + 0.5 * Math.cos(ph)); o.dy = 0.025 * Math.sin(ph / 2); return o; } // (in step with its frames: murmurFrame)
  o.k = 1 + 0.012 * harrowBreath(id); // (standing: breathing)
  return o;
}

function drawCritter(ctx, u, x, y, s) {
  const L = MURMUR_LOOK[u.type] || MURMUR_LOOK.scuttler, face = murmurFace(u), under = u.pose === 'under';
  if (under && !murmurInSight(u)) return; // (a Sapper under the ground shows only where the colony can see)
  const fr = murmurFrame(u);
  if (u.type === 'harrow' && !fr.pose && !u.moved && u.cd > HARROW.every - 0.5 && u.cd <= HARROW.every && ART['harrow-bite-f0']) { fr.bite = (HARROW.every - u.cd) / 0.5; fr.key = 'harrow-bite-f0'; } // (just struck: the bite)
  const art = ART[fr.key], HM = u.type === 'harrow' ? harrowMotion(u, fr) : null, w = s * L.size * (HM ? HM.k : 1);
  if (HM) { const c = Math.cos(face), sn = Math.sin(face); x += (HM.dx * c - HM.dy * sn) * s; y += (HM.dx * sn + HM.dy * c) * s; }
  // Dragging one of its dead (Active): the body behind it, and a scuff in the dirt where it's been dragged.
  if (u.drag && BOTS[u.drag]) {
    const k = L.sh[0] / 0.17, bx = x - Math.cos(face) * s * 0.3 * k, by = y - Math.sin(face) * s * 0.3 * k;
    ctx.save(); ctx.strokeStyle = 'rgba(30,18,24,0.35)'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - Math.cos(face) * s * 0.35, by - Math.sin(face) * s * 0.35); ctx.stroke(); ctx.restore();
    drawMurmurBody(ctx, bx, by, s, u.drag, 1, face + (u.moved ? Math.sin(R.time * 9 + u.id) * 0.15 : 0));
  }
  if (!under && !(u.pose === 'up' && fr.pose)) { // (its shadow; nothing of it stands on the ground while it's under or coming up)
    ctx.save();
    ctx.translate(x + s * 0.03, y + s * 0.08); ctx.rotate(face);
    ctx.fillStyle = 'rgba(20,8,20,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 0, s * L.sh[0], s * L.sh[1], 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (art) {
    drawArt(ctx, art, x, y, w, face + (HM ? HM.rot : 0));
    murmurGlow(ctx, u, fr, x, y, w, face + (HM ? HM.rot : 0));
    if (u.riders > 0 && u.pose !== 'up') drawHarrowRiders(ctx, u, x, y, s * (HM ? HM.k : 1), face);
  } else if (under) {
    // (no art yet: a mound of heaved earth)
    ctx.save(); ctx.translate(x, y); ctx.rotate(face);
    ctx.fillStyle = todColor('#6a5240'); ctx.beginPath(); ctx.ellipse(0, 0, s * 0.22, s * 0.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = todColor('#2e2218'); ctx.lineWidth = Math.max(1, s * 0.02);
    ctx.beginPath(); ctx.moveTo(-s * 0.12, -s * 0.05); ctx.lineTo(s * 0.02, s * 0.02); ctx.lineTo(s * 0.12, -s * 0.06); ctx.stroke();
    ctx.restore();
  } else {
    // (no art: drawn in code, a body with legs stepping, the Brute bigger)
    const brute = u.type === 'brute', k = L.sh[0] / 0.17;
    const step = u.moved || u.fought ? Math.sin(R.time * (brute ? 12 : 22) + u.id) : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(face);
    ctx.strokeStyle = brute ? '#3b2418' : '#2a1430'; ctx.lineWidth = Math.max(1, s * 0.03 * k); ctx.lineCap = 'round';
    ctx.beginPath();
    for (let n = 0; n < 3; n++) {
      const lx = (n - 1) * s * 0.07 * k, sw = (n % 2 ? step : -step) * s * 0.035 * k;
      ctx.moveTo(lx, 0); ctx.lineTo(lx + sw, -s * 0.14 * k);
      ctx.moveTo(lx, 0); ctx.lineTo(lx - sw, s * 0.14 * k);
    }
    ctx.stroke();
    ctx.fillStyle = brute ? '#6b4430' : '#55306a';
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.14 * k, s * 0.09 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = brute ? '#8d5d41' : '#7a4a92';
    ctx.beginPath(); ctx.ellipse(-s * 0.02 * k, 0, s * 0.08 * k, s * 0.05 * k, 0, 0, Math.PI * 2); ctx.fill();
    if (brute) {
      ctx.fillStyle = '#c9b18f';
      for (const sy of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-s * 0.05, sy * s * 0.12); ctx.lineTo(0, sy * s * 0.2); ctx.lineTo(s * 0.05, sy * s * 0.12); ctx.fill(); }
    }
    ctx.fillStyle = brute ? '#ffb347' : '#ff5fd2';
    ctx.beginPath(); ctx.arc(s * 0.12 * k, -s * 0.03 * k, s * 0.022 * k, 0, Math.PI * 2); ctx.arc(s * 0.12 * k, s * 0.03 * k, s * 0.022 * k, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  { const bw = L.bar ? s * L.bar : s * 0.34 * L.sh[0] / 0.17; hpBar(ctx, u.id, u.hp / u.maxHp, x - bw / 2, y - s * (L.bar ? L.size * 0.32 : Math.max(0.24, L.sh[0] * 1.3)), bw, Math.max(2, s * (L.bar ? 0.08 : 0.05))); }
}

/** The Scuttlers riding in the Harrow's spine crack (u.riders), curled among the crystal, a twitch now and then. */
function drawHarrowRiders(ctx, u, x, y, s, face) {
  const art = ART['scuttler-f0'];
  if (!art) return;
  const spots = [[-0.16, 0.14], [0.28, -0.11], [-0.6, -0.1], [0.68, 0.1], [-0.96, 0.12], [1.0, -0.08]]; // (along its spine: 4.8 tiles across)
  for (let k = 0; k < Math.min(u.riders, spots.length); k++) {
    const [a, b] = spots[k], c = Math.cos(face), sn = Math.sin(face), tw = Math.sin(R.time * 3 + k * 1.9 + u.id) > 0.92 ? 0.25 : 0;
    drawArt(ctx, art, x + (a * c - b * sn) * s, y + (a * sn + b * c) * s, s * 0.45, face + (k % 2 ? 0.6 : -0.6) + tw);
  }
}

/** The fresh ridge each Sapper under the ground leaves behind it (its last few tiles, kept here as it goes: once it's through, the game's tunnels take over). */
function sapperTrails() {
  const T = R.sapTrails || (R.sapTrails = new Map()), live = new Set();
  for (const u of S.bots) {
    if (u.dead || u.pose !== 'under') continue;
    live.add(u.id);
    let tr = T.get(u.id);
    if (!tr || tr.of !== S) T.set(u.id, (tr = { of: S, pts: [[u.x, u.y]] }));
    const last = tr.pts[tr.pts.length - 1];
    if (Math.hypot(u.x - last[0], u.y - last[1]) > 0.12) { tr.pts.push([u.x, u.y]); if (tr.pts.length > 90) tr.pts.shift(); }
  }
  for (const id of [...T.keys()]) if (!live.has(id)) T.delete(id);
  return T;
}

/**
 * Those ridges, where the colony can see them: the heaved earth (with the ground, before it's graded), or at night
 * (glow) the veins' light along them. The head of each, where it's still digging, tapers under the heave.
 */
function drawFreshRidges(ctx, ox, oy, z, glow) {
  const T = glow ? R.sapTrails : S.bots && sapperTrails(), n = glow ? fxNight() : 1;
  if (!T || !T.size || n < 0.02) return;
  const look = glow ? null : tunnelLook(MM_COLORS.ground || [140, 100, 70]);
  ctx.save();
  ctx.translate(ox, oy);
  if (glow) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = n * 0.85; }
  for (const [id, tr] of T) {
    const u = getE(id);
    if (!u || u.dead || tr.pts.length < 3 || !murmurInSight(u)) continue;
    const pts = tr.pts.map((q) => [q[0], q[1]]);
    let len = 0;
    pts[0].s = 0;
    for (let k = 1; k < pts.length; k++) { len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); pts[k].s = len; }
    const run = { tiles: [id], pts, L: len, tail0: true, tail1: true, h: hash2(id, 3, 4133) };
    if (glow) paintRidgeVeins(ctx, [run], z); else paintRidges(ctx, [run], z, look);
  }
  ctx.restore();
}

/** The Spitter's volley in flight (addFx 'spit', from x, y to tx, ty over its life): its shards, and their light at dusk and night. */
function drawSpitFx(ctx, f, ox, oy, z, k) {
  const tx = f.tx !== undefined ? f.tx : f.x + 1, ty = f.ty !== undefined ? f.ty : f.y, a = Math.atan2(ty - f.y, tx - f.x);
  const q = Math.min(1, k * 1.05), x = ox + (f.x + (tx - f.x) * q) * z, y = oy + (f.y + (ty - f.y) * q) * z;
  const art = ART['fx-spit'], w = z * 0.6;
  if (art) drawArtRaw(ctx, art, x, y, w, a);
  else { ctx.fillStyle = '#d8c4ff'; for (let n = 0; n < 4; n++) { ctx.beginPath(); ctx.arc(x - Math.cos(a) * n * z * 0.05, y - Math.sin(a) * n * z * 0.05, z * (0.04 - n * 0.008), 0, Math.PI * 2); ctx.fill(); } }
  const night = fxNight(), g = ART['fx-spit-glow'];
  if (g && night > 0.02) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = night * (0.8 + 0.2 * Math.sin(R.time * 40)); drawArtRaw(ctx, g, x, y, w, a); ctx.restore(); }
  if (TOD.active && typeof drawLightPool === 'function') { ctx.globalAlpha = 0.55; drawLightPool(ctx, x, y, z * 0.7, WILD_COLOR); ctx.globalAlpha = 1; }
}

/** Where the volley strikes (addFx 'spitHit'): the flash, splinters flying back, charge crawling over the struck face, grit embers dying. */
function drawSpitHitFx(ctx, f, ox, oy, z, k) {
  const x = ox + f.x * z, y = oy + f.y * z, art = ART['fx-spit-hit'];
  // (the art's shards came from the left: turned to come the way the volley did, found once among the volleys in flight)
  const dirs = R.spitDirs || (R.spitDirs = new WeakMap());
  let a = dirs.get(f);
  if (a === undefined) {
    a = 0;
    let best = 1;
    for (const v of S.fx) if (v.type === 'spit' && v.tx !== undefined) { const d = Math.hypot(v.tx - f.x, v.ty - f.y); if (d < best) { best = d; a = Math.atan2(v.ty - v.y, v.tx - v.x); } }
    dirs.set(f, a);
  }
  if (art && art.frames) drawSheetFrame(ctx, art, Math.floor(k * art.frames), x, y, z * 1.0, 0, a);
  else { fxGlow(ctx, x, y, z * 0.5, '#c8a8ff', 1 - k); }
  if (TOD.active && typeof drawLightPool === 'function' && k < 0.5) { ctx.globalAlpha = 1 - k / 0.5; drawLightPool(ctx, x, y, z * 1.1, WILD_COLOR); ctx.globalAlpha = 1; }
}

/**
 * A building the Spitter's shards have shorted (b.shortT, until then): its gun dark, and the charge crawling over it in
 * short violet-white arcs that jump about.
 */
// (shorted(b), whether a Spitter has shorted building b out: in js/sim.js.)
function drawShortArcs(ctx, b, cx, cy, s) {
  const left = b.shortT - S.time, k = Math.min(1, left / 0.4), seed = Math.floor(R.time * 14) + (b.id || 0) * 13;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let n = 0; n < 4; n++) {
    const h1 = hash2(seed, n, 5101), h2 = hash2(n, seed, 5113), h3 = hash2(seed + n, 7, 5119);
    const a1 = h1 * Math.PI * 2, a2 = a1 + (0.8 + h2 * 1.6) * (h3 < 0.5 ? 1 : -1), r1 = s * (0.18 + 0.2 * h2), r2 = s * (0.12 + 0.24 * h3), up = s * 0.28;
    const x1 = cx + Math.cos(a1) * r1, y1 = cy - up + Math.sin(a1) * r1 * 0.7, x2 = cx + Math.cos(a2) * r2, y2 = cy - up + Math.sin(a2) * r2 * 0.7;
    for (const [lw, col] of [[s * 0.06, 'rgba(150,90,255,0.3)'], [s * 0.022, 'rgba(240,228,255,0.95)']]) {
      ctx.strokeStyle = col; ctx.globalAlpha = k; ctx.lineWidth = Math.max(1, lw);
      ctx.beginPath(); boltPath(ctx, x1, y1, x2, y2, s * 0.06, seed + n, 6); ctx.stroke();
    }
  }
  ctx.restore();
  fxGlow(ctx, cx, cy - s * 0.28, s * 0.5, '#b48cff', 0.35 * k * (0.7 + 0.3 * hash2(seed, 1, 5123)));
}
/** A gun's head drawn dark while it's shorted (its image's shape filled near-black over it). */
function drawHeadDark(ctx, head, cx, cy, s) {
  if (!head || !head.img) return;
  let m = head.dark;
  if (!m) {
    const img = head.img, c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgba(8,6,14,0.62)'; x.fillRect(0, 0, c.width, c.height);
    m = head.dark = { img: c, scale: head.scale, anchor: head.anchor, key: head.key + '-dark' };
  }
  drawArtRaw(ctx, m, cx, cy, s);
}

/**
 * A ship on the water (top-down art facing right, 20 world units across, drawn two tiles wide): a soft
 * shadow on the water, and under way a wake (foam churned up at the stern, two spreading arms) and a
 * bow wave. Tied up at a Port it's drawn at its dock (see the items in render).
 */
const SHIP_SHAPE = { cargoship: [0.43, 0.1], tankship: [0.43, 0.1], ferry: [0.31, 0.12] }; // half-length, half-beam (fractions of the art size)
function drawShip(ctx, u, sx, sy, s) {
  const size = s * 2, f = u.face || 0, [hl, hb] = SHIP_SHAPE[u.type] || [0.4, 0.1];
  const L = size * hl, B = size * hb, v = u.docked ? 0 : Math.min(1, (u.vel || 0) / Math.max(0.01, BOTS[u.type].speed * 0.6));
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(f);
  if (v > 0.05) {
    // The wake: two arms spreading back from the stern, and churned foam right behind it.
    const run = s * (0.9 + 0.8 * v), spread = 0.36;
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(235,248,255,${(0.32 - k * 0.09) * v})`;
      ctx.lineWidth = Math.max(1, s * (0.06 - k * 0.015));
      ctx.beginPath();
      ctx.moveTo(-L * 0.85, -B * 0.9); ctx.lineTo(-L - run * (1 + k * 0.3), -B - run * spread * (1 + k * 0.3));
      ctx.moveTo(-L * 0.85, B * 0.9); ctx.lineTo(-L - run * (1 + k * 0.3), B + run * spread * (1 + k * 0.3));
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(-L, 0, -L - run * 0.8, 0);
    g.addColorStop(0, `rgba(240,250,255,${0.45 * v})`); g.addColorStop(1, 'rgba(240,250,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-L * 0.95, -B * 0.85); ctx.lineTo(-L - run * 0.8, -B * 0.4); ctx.lineTo(-L - run * 0.8, B * 0.4); ctx.lineTo(-L * 0.95, B * 0.85); ctx.closePath(); ctx.fill();
    // The bow wave.
    ctx.strokeStyle = `rgba(240,250,255,${0.4 * v})`; ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath(); ctx.moveTo(L * 1.02, 0); ctx.quadraticCurveTo(L * 0.8, -B * 1.4, L * 0.45, -B * 1.6); ctx.moveTo(L * 1.02, 0); ctx.quadraticCurveTo(L * 0.8, B * 1.4, L * 0.45, B * 1.6); ctx.stroke();
  }
  // Its shadow on the water.
  ctx.fillStyle = 'rgba(4,14,24,0.3)';
  ctx.beginPath(); ctx.ellipse(s * 0.05, s * 0.07, L * 1.02, B * 1.15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const art = artFor(u.type, u.owner);
  if (art) drawArt(ctx, art, sx, sy, size, f);
  else {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(f);
    ctx.fillStyle = '#3c4248';
    ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L * 0.7, -B); ctx.lineTo(-L, -B); ctx.lineTo(-L, B); ctx.lineTo(L * 0.7, B); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PLAYER_COLORS[u.owner];
    ctx.fillRect(-L * 0.95, -B * 0.6, L * 0.3, B * 1.2);
    ctx.restore();
  }
  // Port and starboard markers are attached to the hull, including while docked.
  const night = TOD.active ? TOD.state.lights : 0;
  if (night > 0.02) {
    const c = Math.cos(f), si = Math.sin(f);
    for (const side of [-1, 1]) {
      fxGlow(ctx, sx + c * L * 0.5 - si * B * side, sy + si * L * 0.5 + c * B * side,
        s * 0.13, side < 0 ? '#ff6960' : '#68f5c0', night * 0.65);
    }
  }
  hpBar(ctx, u.id, u.hp / u.maxHp, sx - s * 0.3, sy - s * 0.42, s * 0.6, Math.max(2, s * 0.05));
}

/** Short headlamps fitted to the three specialists' front corners. */
function drawSpecialistHeadlights(ctx, u, x, y, size) {
  const night = TOD.active ? TOD.state.headlights : 0;
  if (night <= 0.02) return;
  const a = u.face || 0, c = Math.cos(a), s = Math.sin(a);
  const front = (u.type === 'railgunner' ? 0.16 : 0.29) * size;
  const halfWidth = (u.type === 'skirmisher' ? 0.11 : 0.16) * size;
  for (const side of [-halfWidth, halfWidth]) {
    const px = x + c * front - s * side, py = y + s * front + c * side;
    fxGlow(ctx, px, py, size * 0.16, '#f0f5ff', night * 0.85);
  }
}

/**
 * A health bar (js/polish.js has the setting): frac of full, drawn at (x, y), w by h pixels. Shown while damaged (with
 * Health bars on, the default) and, faintly when full, for what's selected; green, then amber, then red as it falls.
 * Nothing in photo mode (R.clean 2).
 */
function hpBar(ctx, id, frac, x, y, w, h) {
  if (R.clean >= 2 || !(frac >= 0)) return;
  const sel = typeof UI !== 'undefined' && ((UI.selSet && UI.selSet.has(id)) || R.selected === id || UI.selBot === id);
  const hurt = frac < 0.999;
  if (!(hurt && (R.hpBars || sel)) && !sel) return;
  const ga = ctx.globalAlpha;
  if (!hurt) ctx.globalAlpha = ga * 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = frac > 0.6 ? '#7bea6b' : frac > 0.3 ? '#ffd166' : '#ff5a5a';
  ctx.fillRect(x, y, w * Math.min(1, frac), h);
  ctx.globalAlpha = ga;
}

function drawBot(ctx, u, sx, sy, s) {
  if (BOTS[u.type].craft) return; // (spacecraft: drawn over everything, as aircraft are, spaceDrawAir in js/space.js)
  if (BOTS[u.type].wild) { drawCritter(ctx, u, sx, sy, s); return; }
  if (BOTS[u.type].sea) { drawShip(ctx, u, sx, sy, s); return; }
  if (BOTS[u.type].air) { drawPlane(ctx, u, sx, sy, s, 0); return; }
  if (BOTS[u.type].rail) {
    const g = railGlide(u, 0), ang = drawFreightTrain(ctx, u, sx, sy, s, g);
    if (u.trade) { const f = u.face; u.face = ang; drawTradeFlag(ctx, u, sx + (g.x - u.x) * s, sy + (g.y - u.y) * s, s); u.face = f; }
    return;
  }
  if (BOTS[u.type].train) { drawRoadTrain(ctx, u, sx, sy, s); if (u.trade) drawTradeFlag(ctx, u, sx, sy, s); return; }
  if (BOTS[u.type].crawler) { drawCrawler(ctx, u.face || 0, sx, sy, s, u.owner, false, u.odo || 0, false, u); return; }
  if (BOTS[u.type].grader) { drawGrader(ctx, u, sx, sy, s); botBars(ctx, u, sx, sy, s); return; }
  if (BOTS[u.type].troop) { drawCarrier(ctx, u, sx, sy, u.parked ? s * 0.62 : s); if (!u.parked) botBars(ctx, u, sx, sy, s); return; } // (a Troop Carrier: its art, drawCarrier)
  const color = PLAYER_COLORS[u.owner];
  // A Rocket Truck with its rack raised (deploying or firing) shows its launcher up and legs out.
  const own = (BOTS[u.type].siege && (u.deployT > ROCKET.deploy * 0.4 || u.salvo) && artFor('rocket-up', u.owner)) || driveFrame(u) || artFor(u.type, u.owner); // (dug in: spades down, barrel up)
  // Specialists use their own art when it exists, otherwise the worker's with a badge.
  const tanker = u.type === 'tanker', truck = u.type === 'truck' || tanker;
  const art = own || (!isArmy(u) && !truck ? artFor('worker', u.owner) : null);
  const acting = u.task && (u.task.type === 'build' || u.task.type === 'pave' || u.task.type === 'clear' || (u.task.type === 'staff' && u.task.phase === 'work' && u.task.node >= 0 && (S.road[u.task.node] || harvestKind(u))));
  const bob = u.busy && !acting ? Math.sin(R.time * 18 + u.id) * s * 0.03 : 0;
  if (truck) {
    if (tanker && !own) drawTanker(ctx, u, sx, sy, s, color);
    else drawTruck(ctx, u, sx, sy, s, color, own);
    if (u.trade) drawTradeFlag(ctx, u, sx, sy, s);
  } else if (art) {
    const size = s * (u.type === 'bulwark' ? 0.68 : isArmy(u) ? 0.6 : BOTS[u.type].siege ? 0.72 : 0.5);
    if (art.shadow) drawBotShadow(ctx, u, sx, sy, size * 0.42, size * 0.3);
    drawArt(ctx, art, sx, sy + bob, size, u.face);
    if (art === own) drawDriveOverlays(ctx, u, sx, sy + bob, size);
    // (a Bulwark's shield and a Torch's pilot flame light their way at night instead of headlights)
    // Sheltered by a Bulwark you have selected (one of the BULWARK.coverMax it covers: shieldCovers): a faint violet ring.
    if (u.owner === ME && !R.clean && UI.sel.length && UI.sel.length <= 40 && UI.sel.some((id) => { const w = getE(id); return w && w !== u && w.covIds && w.covIds.has(u.id); })) {
      ctx.save(); ctx.strokeStyle = '#c89bff'; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(1, s * 0.03); ctx.setLineDash([s * 0.06, s * 0.05]);
      ctx.beginPath(); ctx.ellipse(sx, sy + bob + s * 0.05, size * 0.5, size * 0.36, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (BOTS[u.type].shield) drawShieldArc(ctx, u, sx, sy + bob, s);
    else if (BOTS[u.type].flame) drawTorchPilot(ctx, u, sx, sy + bob, s, size);
    else {
      // The newer units use lamps placed on their own silhouettes.
      const lamps = BOTS[u.type].flank || BOTS[u.type].arc || BOTS[u.type].railgun;
      if (lamps) {
        drawSpecialistHeadlights(ctx, u, sx, sy + bob, size);
        drawArmyLights(ctx, u, sx, sy + bob, s, size);
      } else drawHeadlights(ctx, art === own && TOD_VEHICLES.includes(u.type) ? u.type : 'worker', sx, sy + bob, size * (art.scale || 1), u.face);
    }
  } else if (!isArmy(u)) {
    const r = s * 0.16;
    ctx.fillStyle = 'rgba(20,10,5,0.3)';
    ctx.beginPath(); ctx.ellipse(sx + r * 0.3, sy + r * 0.6, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ece6da';
    ctx.beginPath(); ctx.arc(sx, sy + bob, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, r * 0.35);
    ctx.beginPath(); ctx.arc(sx, sy + bob, r * 0.82, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#1b1e25';
    ctx.beginPath(); ctx.arc(sx + Math.cos(u.face) * r * 0.45, sy + bob + Math.sin(u.face) * r * 0.45, r * 0.32, 0, Math.PI * 2); ctx.fill();
  } else {
    const r = s * 0.22;
    ctx.fillStyle = 'rgba(20,10,5,0.3)';
    ctx.beginPath(); ctx.ellipse(sx + r * 0.3, sy + r * 0.6, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(u.face);
    ctx.fillStyle = '#1b1e25';
    ctx.beginPath(); ctx.moveTo(r * 1.15, 0); ctx.lineTo(-r * 0.75, r * 0.95); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r * 0.75, -r * 0.95); ctx.closePath(); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(r * 0.9, 0); ctx.lineTo(-r * 0.55, r * 0.72); ctx.lineTo(-r * 0.25, 0); ctx.lineTo(-r * 0.55, -r * 0.72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(r * 0.3, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (!own && u.type !== 'worker' && !isArmy(u) && !truck) drawBotBadge(ctx, u.type, sx + s * 0.16, sy + s * 0.14 + bob, s);
  // A Hauler with its own art carries its load on the flatbed (x 29–165, y 87–169 of the 256 image).
  const bed = u.type === 'hauler' && own;
  if (bed && u.carry) drawTruckCargo(ctx, u, sx, sy + bob, -0.387 * s * 0.5, 0.531 * s * 0.5, 0.32 * s * 0.5, s, 2, 1);
  if (u.carry && !truck && !bed) {
    // The load on its back: small steel-framed crates, each with its good's colour on the lid.
    const c = s * 0.1, n = (u.carryN || 1) - (HAUL.hide.has(u.id) ? 1 : 0), img = goodsCrate(u.carry);
    for (let k = n - 1; k >= 0; k--) {
      const ox = k * c * 1.2, oy = -k * c * 0.9;
      ctx.drawImage(img, sx - c * 1.25 + ox, sy - s * 0.3 - c * 1.25 + bob + oy, c * 2.5, c * 2.5);
    }
  }
  if (u.owner === ME && !R.clean && BOTS[u.type].flame && (u.gel ?? TORCH.tank) < TORCH.tank * 0.3) {
    // Low on fuel: a short orange bar under the Torch.
    const w = s * 0.26, h = Math.max(2.5, s * 0.07), x = sx - w / 2, y = sy + s * 0.26;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#ff8a2a';
    ctx.fillRect(x, y, (w * Math.max(0, u.gel ?? 0)) / TORCH.tank, h);
  }
  const gun = u.type === 'warbot' || BOTS[u.type].flank || BOTS[u.type].railgun, mag = botMag(u.type);
  if (u.owner === ME && !R.clean && ((gun && (u.ammo ?? mag) < mag * 0.3) || (BOTS[u.type].arc && (u.gel ?? ARC.cells) < ARC.cells * 0.3))) {
    // Low on ammo: a short brass bar under the bot (empty = grey outline only). An Arc Caster's bolts: a blue one.
    const w = s * 0.26, h = Math.max(2.5, s * 0.07), x = sx - w / 2, y = sy + s * 0.26;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = gun ? '#e8c39e' : '#8fd8ff';
    ctx.fillRect(x, y, gun ? (w * (u.ammo || 0)) / mag : (w * Math.max(0, u.gel || 0)) / ARC.cells, h);
  }
  botBars(ctx, u, sx, sy, s);
}

/** A robot's battery bar (low: orange; flat: flashing red) and health bar. */
function botBars(ctx, u, sx, sy, s) {
  if (S.grove && typeof t2SlowTell === 'function') t2SlowTell(ctx, u, sx, sy, s); // (slowed in a foe's grove: leaves swirl round it, js/terraform2.js)
  if (u.owner === ME && !R.clean && (u.bat ?? 100) < BATTERY.low) {
    // Low battery: an orange bar; emergency mode: a flashing red one.
    const crit = u.bat < BATTERY.critical;
    if (!crit || Math.sin(R.time * 10) > -0.3) {
      const w = s * 0.26, h = Math.max(3, s * 0.09), x = sx + s * 0.16, y = sy - s * 0.3;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x - 1, y - 1, w + 3, h + 2);
      ctx.fillStyle = crit ? '#ff4d4d' : '#ffb347';
      ctx.fillRect(x, y, Math.max(1.5, (w * u.bat) / 100), h);
    }
  }
  hpBar(ctx, u.id, u.hp / u.maxHp, sx - s * 0.2, sy - s * 0.36, s * 0.4, 3);
}

/* Driving animation: frames step every FRAME_STEP tiles driven. */
const FRAME_STEP = 1 / 12;

/** The driving frame bot u shows now ('<type>@<team>-f0' …), or null if it has no frames. */
function driveFrame(u) {
  const base = u.type + '@' + artTeam(u.owner) + '-f';
  if (!ART[base + '0']) return null;
  let n = 1;
  while (ART[base + n]) n++;
  return ART[base + (Math.floor((u.odo || 0) / FRAME_STEP) % n)];
}

/** Brake lights while it slows or waits, a puff of dust while it speeds up (fading towards full speed). */
function drawDriveOverlays(ctx, u, x, y, size) {
  if (u.drive < 0 && ART[u.type + '-brake']) {
    if (BOTS[u.type].truck) drawTruckBrakes(ctx, ART[u.type + '-brake'], x, y, size, u.face);
    else drawArt(ctx, ART[u.type + '-brake'], x, y, size, u.face);
  } else if (u.drive > 0 && ART[u.type + '-boost']) {
    ctx.globalAlpha = clamp(1 - (u.vel || 0) / (u.vtop || 1), 0.2, 1);
    drawArt(ctx, ART[u.type + '-boost'], x, y, size, u.face);
    ctx.globalAlpha = 1;
  }
}

/** Keep road brake lamps legible without lighting up a whole queue. */
function drawTruckBrakes(ctx, art, x, y, size, face) {
  ctx.save();
  ctx.globalAlpha *= 0.55;
  drawArt(ctx, art, x, y, size, face);
  ctx.restore();
}

/** A soft shadow under a bot, cast down-right whichever way the bot faces (for art without one). */
function drawBotShadow(ctx, u, x, y, along, across) {
  // It leans and softens with the light (see todShadow): left in the morning, right in the evening, faint at night.
  const sh = todShadow();
  ctx.fillStyle = `rgba(${typeof duskShadowRgb === 'function' ? duskShadowRgb() : '20,10,5'},${(sh.alpha / sh.grow).toFixed(3)})`; // (violet in the sunset's long light)
  ctx.beginPath();
  ctx.ellipse(x + along * sh.kx, y + along * sh.ky, along * sh.grow, across * sh.grow, u.face, 0, Math.PI * 2);
  ctx.fill();
}

/*
 * Work animations. A builder circles its construction site welding, with sparks flying off the
 * frame; a worker paving a road tile spreads fresh concrete across it as it goes (bridge decks and
 * tunnel linings too); a Paver drives across the tile laying hot asphalt that steams behind it.
 */
function workPose(u) {
  const t = u.task;
  if (!t) { HARV_SPOTS.delete(u.id); return null; }
  if (t.type === 'staff') { const h = harvestPose(u, t); if (h) return h; } // (gathering: see harvestPose)
  // Clearing ground (Paths → Clear): it works the resource as a gatherer would (scythe, drill, hammer, beam) and takes nothing.
  if (t.type === 'clear') return harvestPose(u, { clear: true, phase: t.phase === 'go' ? 'toNode' : 'work', node: t.tile, timer: CLEAR.time - (t.prog || 0) });
  if (!u.busy) return null;
  if (t.type === 'build' && t.phase === 'work') {
    const a = R.time * 0.7 + u.id * 1.7, r = 0.33;
    return { kind: 'weld', dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.8, face: a + Math.PI };
  }
  if (t.type === 'fix' && t.phase === 'work') {
    // Mending a building: it works one spot a while, then moves round to the next.
    const q = R.time / 2.4 + u.id * 0.37, k = Math.floor(q), f = q - k, ang = (n) => (hash2(n, u.id, 7741) * 2 - 1) * Math.PI;
    const a = ang(k) + wrapAngle(ang(k + 1) - ang(k)) * smoothstep01(clamp((f - 0.78) / 0.22, 0, 1)), r = 0.34;
    return { kind: 'repair', dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.8, face: a + Math.PI, on: f < 0.74 };
  }
  if (t.type === 'pave' && t.phase !== 'go') {
    const c = CROSS[S.terrain[t.tile]], time = c ? c.time : roadClears(t.tile) ? PAVE_CLEAR_TIME : PAVE_TIME;
    return { kind: c ? 'deck' : 'concrete', tile: t.tile, prog: clamp(t.prog / time, 0, 1), dx: 0, dy: 0 };
  }
  if (t.type === 'staff' && t.phase === 'work' && t.node >= 0 && S.road[t.node]) {
    const b = getE(t.bld);
    if (b && BDEFS[b.type].roadworks) {
      const prog = clamp(1 - t.timer / 2.5, 0, 1), along = (prog - 0.5) * 0.7;
      return { kind: 'asphalt', tile: t.node, prog, dx: Math.cos(u.face) * along, dy: Math.sin(u.face) * along };
    }
  }
  return null;
}

/** The road surface spreading across the tile being paved, from the side the bot came in. */
function drawWorkUnder(ctx, u, pose, ox, oy, z) {
  if (pose.kind === 'harvest') { drawHarvestUnder(ctx, u, pose, ox, oy, z); return; }
  if (pose.tile === undefined) return;
  const i = pose.tile % S.W, j = (pose.tile / S.W) | 0, x = ox + i * z, y = oy + j * z;
  const horiz = Math.abs(Math.cos(u.face)) >= Math.abs(Math.sin(u.face));
  const back = horiz ? (Math.cos(u.face) >= 0 ? 0 : 1) : (Math.sin(u.face) >= 0 ? 0 : 1); // fill starts at the edge behind it
  const p = pose.prog, w = z * 0.62, inset = (z - w) / 2;
  const fill = pose.kind === 'asphalt' ? '#25282d' : pose.kind === 'deck' ? '#8a929a' : '#a9afb6'; // (fresh: darker than it dries)
  ctx.fillStyle = fill;
  if (horiz) {
    const len = z * p, x0 = back === 0 ? x : x + z - len;
    ctx.fillRect(x0, y + inset, len, w);
  } else {
    const len = z * p, y0 = back === 0 ? y : y + z - len;
    ctx.fillRect(x + inset, y0, w, len);
  }
  {
    // Its wet sheen, brightest near the edge being spread, and the screed's fine ridges along it.
    const at = z * p, e = Math.max(1, z * 0.04), sw = Math.min(at, z * 0.3), wet = pose.kind === 'asphalt' ? '255,255,255' : '235,242,250';
    const g0 = horiz ? (back === 0 ? x + at - sw : x + z - at) : (back === 0 ? y + at - sw : y + z - at);
    const gr = horiz ? ctx.createLinearGradient(back === 0 ? g0 : g0 + sw, 0, back === 0 ? g0 + sw : g0, 0) : ctx.createLinearGradient(0, back === 0 ? g0 : g0 + sw, 0, back === 0 ? g0 + sw : g0);
    gr.addColorStop(0, `rgba(${wet},0)`); gr.addColorStop(1, `rgba(${wet},${pose.kind === 'asphalt' ? 0.14 : 0.3})`);
    ctx.fillStyle = gr;
    if (horiz) ctx.fillRect(g0, y + inset, sw, w); else ctx.fillRect(x + inset, g0, w, sw);
    ctx.fillStyle = pose.kind === 'asphalt' ? 'rgba(0,0,0,0.25)' : 'rgba(90,96,104,0.28)';
    for (let k = 1; k < 6; k++) { const o = inset + (w * k) / 6; if (horiz) ctx.fillRect(back === 0 ? x : x + z - at, y + o, at, Math.max(0.5, z * 0.008)); else ctx.fillRect(x + o, back === 0 ? y : y + z - at, Math.max(0.5, z * 0.008), at); }
    { // the wet edge itself: a bright lip of concrete pushed ahead of the screed; on asphalt, a hot glowing seam of fresh mix
      const hot = pose.kind === 'asphalt';
      if (hot) { ctx.fillStyle = `rgba(255,${140 + 30 * Math.sin(R.time * 7 + u.id)},60,0.45)`; const e2 = e * 2.2; if (horiz) ctx.fillRect(back === 0 ? x + at - e2 : x + z - at, y + inset, e2, w); else ctx.fillRect(x + inset, back === 0 ? y + at - e2 : y + z - at, w, e2); }
      ctx.fillStyle = hot ? 'rgba(20,20,22,0.9)' : 'rgba(255,255,255,0.6)';
      if (horiz) ctx.fillRect(back === 0 ? x + at - e : x + z - at, y + inset, e, w); else ctx.fillRect(x + inset, back === 0 ? y + at - e : y + z - at, w, e);
    }
    if (z >= 14) { // the screed bar on its arm (the Paver's heated screed on asphalt), drawn across the road at the wet edge, shaking as it levels
      const jig = Math.sin(R.time * 31 + u.id) * z * 0.008, ex = horiz ? (back === 0 ? x + at : x + z - at) + jig : x + z / 2, ey = horiz ? y + z / 2 : (back === 0 ? y + at : y + z - at) + jig;
      const bx = ox + u.x * z, by = oy + u.y * z;
      drawToolArm(ctx, bx, by, ex, ey, z, 0.3);
      drawWorkTool(ctx, 'screed', ex, ey, horiz ? (back === 0 ? 0 : Math.PI) : (back === 0 ? Math.PI / 2 : -Math.PI / 2), z * 0.6);
    }
  }
}

/** Sparks off a weld, dust off fresh concrete, steam off hot asphalt. */
function drawWorkOver(ctx, u, pose, sx, sy, z) {
  if (pose.kind === 'walk') return;
  if (pose.kind === 'harvest') { drawHarvest(ctx, u, pose, sx, sy, z); return; }
  const T = R.time, seed = u.id * 7.31;
  if (pose.kind === 'weld' || pose.kind === 'repair') {
    // The arm reaches in to the frame (building) or the damaged panel (mending), the torch or wrench on its end.
    const rep = pose.kind === 'repair', on = !rep || pose.on, fc = pose.face;
    const shx = sx + Math.cos(fc) * z * 0.08, shy = sy + Math.sin(fc) * z * 0.08;
    const reach = rep ? 0.3 + (on ? 0.02 * Math.sin(T * 6 + seed) : -0.06) : 0.3 + 0.03 * Math.sin(T * 1.7 + seed);
    const fx = sx + Math.cos(fc) * z * reach + Math.cos(fc + 1.57) * z * 0.04 * Math.sin(T * 2.3 + seed), fy = sy + Math.sin(fc) * z * reach + Math.sin(fc + 1.57) * z * 0.04 * Math.sin(T * 2.3 + seed);
    if (z >= 14) drawToolArm(ctx, shx, shy, fx - Math.cos(fc) * z * 0.06, fy - Math.sin(fc) * z * 0.06, z, rep ? -0.5 : 0.5);
    drawWorkTool(ctx, rep ? 'wrench' : 'torch', fx - Math.cos(fc) * z * 0.06, fy - Math.sin(fc) * z * 0.06, fc, z * 0.15);
    if (!on) return;
    const flick = 0.6 + 0.4 * Math.sin(T * 40 + seed) * Math.sin(T * 23 + seed * 2);
    if (rep) {
      // Mending: the wrench's socket spins, and grinding throws a fan of orange sparks off the panel, now and then a puff.
      harvGlow(ctx, fx, fy, z * 0.14, [255, 170, 80], 0.45 * flick);
      harvBits(9, 3.2, u.id, 61, (k, ph, born) => {
        const ang = fc + Math.PI + (hash2(k, born, u.id) - 0.5) * 1.6, d = ph * z * (0.22 + 0.2 * hash2(born, k, 3)), d0 = Math.max(0, d - z * 0.08);
        workSpark(ctx, fx + Math.cos(ang) * d0, fy + Math.sin(ang) * d0 + ph * ph * z * 0.12, fx + Math.cos(ang) * d, fy + Math.sin(ang) * d + ph * ph * z * 0.2, ph, z, true);
      });
      const pf = (T * 0.8 + seed) % 1;
      harvPuff(ctx, fx - Math.cos(fc) * z * 0.05, fy - pf * z * 0.25, z * (0.05 + pf * 0.1), '200,200,200', 0.25 * (1 - pf));
      return;
    }
    // Welding: the arc, hot blue-white with a violet fringe; the molten bead glowing orange behind it; sparks spraying,
    // arcing down and bouncing off the ground; a wisp of fume rising.
    harvGlow(ctx, fx, fy, z * 0.3, [120, 170, 255], 0.35 * flick);
    harvGlow(ctx, fx, fy, z * 0.12, [235, 248, 255], 0.95 * flick);
    harvGlow(ctx, fx - Math.cos(fc + 1.57) * z * 0.05, fy - Math.sin(fc + 1.57) * z * 0.05, z * 0.07, [255, 150, 60], 0.7);
    ctx.lineCap = 'round';
    harvBits(12, 2.6, u.id, 63, (k, ph, born) => {
      const ang = fc + Math.PI + (hash2(k, born, u.id) - 0.5) * 2.4, sp = 0.35 + 0.35 * hash2(born, k, 5), fall = z * 0.42;
      const p0 = Math.max(0, ph - 0.07), at = (q) => [fx + Math.cos(ang) * q * sp * z, fy + Math.sin(ang) * q * sp * z + q * q * fall];
      let [x0, y0] = at(p0), [x1, y1] = at(ph);
      const ground = fy + z * 0.22; // (they hit the ground and skip on, flatter)
      if (y1 > ground) { y1 = ground - (y1 - ground) * 0.25; if (y0 > ground) y0 = ground - (y0 - ground) * 0.25; }
      workSpark(ctx, x0, y0, x1, y1, ph, z, ph > 0.35);
    });
    const pf = (T * 0.6 + seed) % 1;
    harvPuff(ctx, fx + Math.sin(pf * 5) * z * 0.04, fy - pf * z * 0.35, z * (0.04 + pf * 0.12), '210,215,225', 0.22 * (1 - pf));
  } else if (pose.kind === 'asphalt') {
    // Heat coming off the hot asphalt behind the Paver: soft puffs of steam curling up and drifting; now and then a
    // fleck of hot mix spits off the screed, glowing as it falls.
    const bx = sx - Math.cos(u.face) * z * 0.3, by = sy - Math.sin(u.face) * z * 0.3;
    ctx.lineCap = 'round';
    harvBits(6, 1.8, u.id, 67, (k, ph, born) => {
      const ang = u.face + Math.PI + (hash2(k, born, u.id) - 0.5) * 2.2, d = ph * z * (0.12 + 0.12 * hash2(born, k, 4)), d0 = Math.max(0, d - z * 0.05);
      workSpark(ctx, bx + Math.cos(ang) * d0, by + Math.sin(ang) * d0 + ph * ph * z * 0.08, bx + Math.cos(ang) * d, by + Math.sin(ang) * d + ph * ph * z * 0.14, ph, z, true);
    });
    for (let k = 0; k < 5; k++) {
      const ph = (T * 0.8 + k / 5 + hash2(k, u.id, 5)) % 1;
      harvPuff(ctx, bx + Math.sin(ph * 6 + k) * z * 0.08 + (k - 2) * z * 0.08 + ph * z * 0.1, by - ph * z * 0.6, z * (0.07 + ph * 0.16), '236,236,232', 0.32 * (1 - ph) * Math.min(1, ph * 6));
    }
  } else {
    // Spreading concrete: dust kicking up off the screed (drawn with the wet concrete, under the robot: drawWorkUnder).
    for (let k = 0; k < 3; k++) {
      const ph = (T * 1.4 + k / 3 + hash2(k, u.id, 9)) % 1;
      harvPuff(ctx, sx + (hash2(k, u.id, 2) - 0.5) * z * 0.5, sy + z * 0.15 - ph * z * 0.3, z * (0.06 + ph * 0.1), '215,205,190', 0.35 * (1 - ph));
    }
  }
}

/*
 * Gathering. A robot working a resource stops at its near edge, facing it, and works it with its arm the way that
 * resource needs: it scythes Reedcane in sweeps (Bloom veins too, which shed glowing motes as they're cut), drills
 * Ore a few holes at a time (Uranium's cuttings glow green), breaks boulders and rock faces with a hammer, and
 * scores Crystal with a cutting beam; an Agribot picks ripe crops one plant at a time, or plants a row of
 * seedlings. All of it is drawn only, from R.time and the task's own timer: none of it is in S.
 */
const HARV_STAND = 0.36;      // how far short of a resource's middle a gatherer stands (tiles)
const HARV_SPOTS = new Map(); // (drawing only) bot id → { node, ax, ay: the way it faces; cx, cy: the node's middle; sx, sy: where it stands }

/** What a robot at its node is doing there, or null: 'cut', 'vein', 'drill', 'drillU', 'break', 'face', 'laser', 'pick', 'plant' or 'sow'. */
function harvestKind(u) {
  const t = u.task;
  if (!t || t.type !== 'staff' || t.phase !== 'work' || u.inside || !(t.node >= 0) || S.road[t.node]) return null;
  const b = getE(t.bld);
  if (!b) return null;
  const def = BDEFS[b.type];
  if (t.face) return 'face';
  if (def.farm) return t.act === 'harvest' ? 'pick' : 'plant';
  if (def.plant) return 'sow';
  if (!def.gather) return null;
  const r = S.res[t.node];
  return r === R_STALK ? 'cut' : r === R_VEIN ? 'vein' : r === R_ORE ? 'drill' : r === R_URANIUM ? 'drillU' : r === R_CRYSTAL ? 'laser' : r === R_BOULDER ? 'break' : null;
}

/** How a Worker clearing resource r off the ground works it (as harvestKind; an oil seep is capped with the hammer). */
function clearKind(r) {
  return r === R_STALK ? 'cut' : r === R_VEIN ? 'vein' : r === R_ORE ? 'drill' : r === R_URANIUM ? 'drillU' : r === R_CRYSTAL ? 'laser' : r ? 'break' : null;
}

/** How long that job takes, as js/sim.js times it (the staff task going from 'toNode' to 'work'). */
function harvestTime(b, t) {
  const def = BDEFS[b.type];
  return t.face ? def.bedrock.face : def.gather ? RES[t.gtype || def.gather].harvest * (def.dig || 1) : def.farm ? (t.act === 'harvest' ? RES[R_CROP].harvest : 2) : 3;
}

/** Which way the cliff is from a Quarry's rock-face spot, as a step [di, dj], or null. */
function harvestFaceDir(node) {
  const i = node % S.W, j = (node / S.W) | 0;
  let best = null, bs = 0;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(i + di, j + dj)) continue;
    const n = tIdx(i + di, j + dj), wall = S.terrain[n] === T_GROUND && S.elev[n] !== S.elev[node] && !canStep(node, n);
    const sc = S.terrain[n] === T_ROCK ? 3 : wall && S.elev[n] > S.elev[node] ? 2 : wall ? 1 : 0;
    if (sc > bs) { bs = sc; best = [di, dj]; }
  }
  return best;
}

/**
 * A gatherer's pose: walking up, it's drawn stopping at the near edge (the sim walks it on to the middle); at work,
 * it stands there facing in and moves as its job needs; walking off, it's drawn easing back onto its path.
 */
function harvestPose(u, t) {
  const rec = HARV_SPOTS.get(u.id);
  if (t.phase === 'toNode' && t.node >= 0 && !S.road[t.node] && !t.face) {
    const cx = (t.node % S.W) + 0.5, cy = ((t.node / S.W) | 0) + 0.5, dx = cx - u.x, dy = cy - u.y, d = Math.hypot(dx, dy);
    let r = rec;
    if (!r || r.node !== t.node) { r = { node: t.node, ax: Math.cos(u.face || 0), ay: Math.sin(u.face || 0), cx, cy }; HARV_SPOTS.set(u.id, r); }
    if (d > 0.12) { r.ax = dx / d; r.ay = dy / d; }
    if (d >= HARV_STAND) return d >= HARV_STAND + 0.5 ? null : { kind: 'walk', dx: 0, dy: 0, jit: (d - HARV_STAND) / 0.5 };
    return { kind: 'walk', dx: -r.ax * (HARV_STAND - d), dy: -r.ay * (HARV_STAND - d), jit: 0 };
  }
  const hk = t.phase === 'work' ? (t.clear ? clearKind(S.res[t.node]) : harvestKind(u)) : null;
  if (hk) {
    const T = t.clear ? CLEAR.time : harvestTime(getE(t.bld), t), prog = clamp(1 - t.timer / T, 0, 1);
    const cx = (t.node % S.W) + 0.5, cy = ((t.node / S.W) | 0) + 0.5;
    let r = rec && rec.node === t.node ? rec : null;
    if (!r) { r = { node: t.node, ax: Math.cos(u.face || 0), ay: Math.sin(u.face || 0) }; HARV_SPOTS.set(u.id, r); }
    r.cx = cx; r.cy = cy;
    if (hk === 'face') {
      // A rock face: it creeps on up to the cliff at the edge of its tile.
      const fd = harvestFaceDir(t.node);
      if (fd) { r.ax = fd[0]; r.ay = fd[1]; }
      const e = smoothstep01(clamp((T - t.timer) / 0.5, 0, 1)) * 0.14;
      r.sx = cx + r.ax * e; r.sy = cy + r.ay * e;
    } else { r.sx = cx - r.ax * HARV_STAND; r.sy = cy - r.ay * HARV_STAND; }
    const a = harvestAnim(hk, u, prog, T), px = -r.ay, py = r.ax;
    return {
      kind: 'harvest', hk, prog, T, a, ax: r.ax, ay: r.ay, stx: r.sx, sty: r.sy, jit: 0,
      face: Math.atan2(r.ay, r.ax) + a.yaw,
      dx: r.sx - u.x + r.ax * a.lunge + px * a.shake, dy: r.sy - u.y + r.ay * a.lunge + py * a.shake,
    };
  }
  if (t.phase === 'back' && rec && rec.sx !== undefined) {
    const k = clamp(Math.hypot(u.x - rec.cx, u.y - rec.cy) / 0.6, 0, 1);
    if (k >= 1) { HARV_SPOTS.delete(u.id); return null; }
    return { kind: 'walk', dx: (rec.sx - u.x) * (1 - k), dy: (rec.sy - u.y) * (1 - k), jit: k };
  }
  if (t.phase !== 'toNode' && t.phase !== 'work') HARV_SPOTS.delete(u.id);
  return null;
}

/**
 * The moves of each job, from the clock: lunge (forward, tiles), yaw (turn, radians) and shake (sideways, tiles)
 * for the body; fwd and lat (tiles from where it stands, along and across its facing) for the tool's head.
 */
function harvestAnim(hk, u, prog, T) {
  const tm = R.time, TAU = Math.PI * 2, off = hash2(u.id, 7, 3);
  const a = { lunge: 0, yaw: 0, shake: 0, fwd: 0.3, lat: 0, off };
  if (hk === 'cut' || hk === 'vein') {
    // Scything: the arm swings its blade in an arc across the stand, and the body turns with it.
    a.w = TAU * (hk === 'vein' ? 0.9 : 1.25);
    a.ang = a.w * tm + off * TAU;
    const th = 0.6 * Math.sin(a.ang + 0.5);
    a.fwd = 0.08 + 0.3 * Math.cos(th); a.lat = 0.3 * Math.sin(th);
    a.yaw = (hk === 'vein' ? 0.14 : 0.18) * Math.sin(a.ang);
    a.lunge = 0.03;
  } else if (hk === 'drill' || hk === 'drillU') {
    // Drilling: the arm reaches out, the bit bores in (the robot shaking with it), pulls out, and moves along.
    a.P = 2.4;
    const q = tm / a.P + off * 7, c = Math.floor(q), f = q - c;
    const spot = (n) => (hash2(n, u.id, 11) - 0.5) * 0.26;
    const reach = f < 0.12 ? smoothstep01(f / 0.12) : f > 0.88 ? smoothstep01((1 - f) / 0.12) : 1;
    a.on = f > 0.14 && f < 0.86;
    a.lat = lerp(spot(c - 1), spot(c), smoothstep01(clamp(f / 0.15, 0, 1)));
    a.fwd = 0.2 + 0.18 * reach;
    a.yaw = a.lat * 0.8;
    a.lunge = 0.02 + (a.on ? 0.012 : 0);
    a.shake = a.on ? Math.sin(tm * 95) * 0.006 + Math.sin(tm * 61) * 0.004 : 0;
  } else if (hk === 'break' || hk === 'face') {
    // Breaking: it rears back, swings the hammer in, and the blow throws chips and dust; then the next spot.
    a.P = hk === 'face' ? 1.0 : 0.85;
    const S0 = 0.62, q = tm / a.P + off * 7, f = q - Math.floor(q);
    const spot = (n) => (hash2(n, u.id, 13) - 0.5) * 0.22;
    const since = (f - S0 + 1) % 1, last = Math.floor(q - S0);
    a.lunge = f < 0.55 ? -0.05 * smoothstep01(f / 0.55) : f < S0 ? -0.05 + 0.11 * (f - 0.55) / (S0 - 0.55) : 0.06 * (1 - smoothstep01((f - S0) / (1 - S0)));
    a.lat = lerp(spot(last), spot(last + 1), smoothstep01(clamp((since - 0.05) / 0.5, 0, 1)));
    a.hitLat = spot(last); a.age = since * a.P; a.blow = last;
    a.reachHit = 0.3 + 0.06 * 1.5;
    a.fwd = 0.3 + a.lunge * 1.5;
    a.yaw = a.lat * 0.7;
    a.shake = a.age < 0.12 ? Math.sin(a.age * 130) * 0.012 * (1 - a.age / 0.12) : 0;
  } else if (hk === 'laser') {
    // Scoring Crystal: the beam traces slowly across the cluster, and stops a moment as each piece comes away.
    a.lat = 0.17 * Math.sin(TAU * 0.42 * tm + off * TAU);
    a.fwd = 0.38;
    a.yaw = Math.atan2(a.lat, 0.38) * 0.5;
    a.lunge = 0.01;
    const q = tm / 1.75 + off * 5;
    a.f = q - Math.floor(q); a.cyc = Math.floor(q); a.on = a.f < 0.9;
  } else if (hk === 'pick') {
    // Picking: it turns to a plant, reaches in, snips, and lifts the pod back to its hopper; then the next one.
    a.P = 0.9;
    const q = tm / a.P + off * 7, c = Math.floor(q), f = q - c;
    const side = (n) => (n % 2 ? 1 : -1) * (0.1 + 0.08 * hash2(n, u.id, 17));
    const reach = f < 0.35 ? smoothstep01(f / 0.35) : f < 0.5 ? 1 : 1 - smoothstep01((f - 0.5) / 0.5);
    a.f = f; a.cyc = c; a.reach = reach; a.snip = f >= 0.35 && f < 0.5;
    a.side = side(c); a.sidePrev = side(c - 1);
    a.lat = a.side * reach;
    a.fwd = 0.16 + 0.2 * reach;
    a.yaw = lerp(a.sidePrev, a.side, smoothstep01(clamp(f / 0.3, 0, 1))) * 1.1;
    a.lunge = 0.035 * reach;
  } else {
    // Planting ('plant' crops, 'sow' Reedcane): three seedlings in a row, one poke each.
    const k = Math.min(2, Math.floor(prog * 3)), q = prog * 3 - k, spot = (n) => (n - 1) * 0.15;
    const reach = q < 0.35 ? smoothstep01(q / 0.35) : q < 0.6 ? 1 : 1 - smoothstep01((q - 0.6) / 0.4);
    a.k = k; a.q = q; a.reach = reach;
    a.lat = spot(k) * (0.3 + 0.7 * reach);
    a.fwd = 0.16 + 0.2 * reach;
    a.yaw = lerp(k ? spot(k - 1) : 0, spot(k), smoothstep01(clamp(q / 0.3, 0, 1))) * 0.9;
    a.lunge = q > 0.38 && q < 0.6 ? 0.03 * Math.sin((Math.PI * (q - 0.38)) / 0.22) : 0;
    a.puff = q >= 0.45 ? ((q - 0.45) * T) / 3 : -1; // seconds since this seed went in
  }
  return a;
}

/** A soft glow (added light), radius r, colour c [r, g, b], strength al. */
function harvGlow(ctx, x, y, r, c, al) {
  if (!(al > 0.01) || !(r > 0.5)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${Math.min(1, al)})`);
  g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  const op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = op;
}

/** A soft puff of dust or smoke (rgb a string 'r,g,b'), thickest in the middle. */
function harvPuff(ctx, x, y, r, rgb, al) {
  if (!(al > 0.01) || !(r > 0.5)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${al})`); g.addColorStop(0.55, `rgba(${rgb},${al * 0.55})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

/** A four-pointed glint, radius r. */
function harvStar(ctx, x, y, r, al) {
  if (r < 0.6 || al <= 0.02) return;
  ctx.fillStyle = `rgba(235,252,255,${Math.min(1, al)})`;
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.18, y); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x, y + r * 0.18); ctx.lineTo(x + r, y); ctx.lineTo(x, y - r * 0.18); ctx.closePath(); ctx.fill();
}

/** A stream of n bits, `rate` a second each: fn(k, ph, born) with ph going 0 → 1 over a bit's life (born numbers it). */
function harvBits(n, rate, id, salt, fn) {
  for (let k = 0; k < n; k++) {
    const x = R.time * rate + k / n + hash2(k, id, salt), born = Math.floor(x);
    fn(k, x - born, born);
  }
}

/*
 * The work tools, drawn once in code into small sprites (WORK_TOOLS, 64 px, seen from straight above, pointing +x, lit
 * from the top left as the rendered robots are): the scythe blade, the drill head and its bit, the hammer head, the
 * gripper's palm, the welding torch, the repair wrench. Drawn at about a tenth of a tile on the end of the arm.
 */
const WORK_TOOLS = {};
function workTool(kind) {
  if (WORK_TOOLS[kind]) return WORK_TOOLS[kind];
  const n = 64, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  g.translate(n / 2, n / 2);
  const steel = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#eef2f5'); gr.addColorStop(0.45, '#a9b2bc'); gr.addColorStop(1, '#4d545c'); return gr; };
  const dark = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#5a616a'); gr.addColorStop(1, '#1f2328'); return gr; };
  const outline = (w) => { g.lineWidth = w || 1.6; g.strokeStyle = 'rgba(10,12,14,0.85)'; g.stroke(); };
  g.lineJoin = 'round'; g.lineCap = 'round';
  const rr = (x, y, w, h, r) => { if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  if (kind === 'blade') {
    // a curved blade on a short hub: bright edge on the outside of the curve
    g.beginPath(); g.arc(-6, 0, 22, -1.25, 1.25); g.arc(-12, 0, 17, 1.05, -1.05, true); g.closePath();
    g.fillStyle = steel(-10, -22, 10, 22); g.fill(); outline(1.4);
    g.beginPath(); g.arc(-6, 0, 21, -1.15, 1.15); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.6; g.stroke();
    g.beginPath(); g.arc(-14, 0, 7, 0, Math.PI * 2); g.fillStyle = dark(-20, -6, -8, 6); g.fill(); outline(1.2);
    g.beginPath(); g.arc(-14, 0, 2.4, 0, Math.PI * 2); g.fillStyle = '#d9a72c'; g.fill();
  } else if (kind === 'drill') {
    // the motor housing, then the fluted bit reaching out of it
    g.beginPath(); rr(-24, -11, 26, 22, 5); g.fillStyle = dark(-24, -11, 2, 11); g.fill(); outline();
    g.fillStyle = '#e8b228'; g.fillRect(-20, -11, 4, 22); g.fillStyle = 'rgba(0,0,0,0.5)'; for (let k = 0; k < 3; k++) g.fillRect(-12 + k * 4, -8, 2, 16);
    g.beginPath(); g.moveTo(2, -6); g.lineTo(26, -1.5); g.lineTo(28, 0); g.lineTo(26, 1.5); g.lineTo(2, 6); g.closePath();
    g.fillStyle = steel(2, -6, 2, 6); g.fill(); outline(1.2);
    g.strokeStyle = 'rgba(40,44,50,0.8)'; g.lineWidth = 1.2; for (let k = 0; k < 5; k++) { const x = 5 + k * 4.4; g.beginPath(); g.moveTo(x, -5 + k * 0.8); g.lineTo(x + 3, 5 - k * 0.8); g.stroke(); }
  } else if (kind === 'hammer') {
    // a heavy head square to the haft, its striking face bright
    g.fillStyle = dark(-24, -3, -24, 3); g.fillRect(-26, -3, 22, 6);
    g.beginPath(); rr(-6, -16, 20, 32, 3); g.fillStyle = dark(-6, -16, 14, 16); g.fill(); outline();
    g.fillStyle = steel(10, -16, 16, 16); g.fillRect(9, -15, 6, 30);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-4, -14, 12, 3);
    g.fillStyle = '#e8b228'; g.fillRect(-2, -16, 3, 32); g.fillStyle = '#1c1c20'; for (let k = -16; k < 16; k += 6) g.fillRect(-2, k, 3, 3);
  } else if (kind === 'gripper') {
    // the palm (the fingers are drawn live, opening and closing)
    g.beginPath(); rr(-14, -10, 18, 20, 5); g.fillStyle = dark(-14, -10, 4, 10); g.fill(); outline();
    g.beginPath(); g.arc(-5, 0, 4.5, 0, Math.PI * 2); g.fillStyle = steel(-9, -4, -1, 4); g.fill();
    g.fillStyle = '#6fbf3e'; g.fillRect(-13, -2, 3, 4);
  } else if (kind === 'torch') {
    // the welding torch: a body, a swan-neck and a copper nozzle
    g.beginPath(); rr(-24, -6, 18, 12, 4); g.fillStyle = dark(-24, -6, -6, 6); g.fill(); outline();
    g.fillStyle = '#ff9a3c'; g.fillRect(-20, -6, 3, 12);
    g.beginPath(); g.moveTo(-6, -3); g.quadraticCurveTo(8, -5, 14, 0); g.quadraticCurveTo(8, 5, -6, 3); g.closePath(); g.fillStyle = steel(-6, -4, -6, 4); g.fill(); outline(1.2);
    g.beginPath(); g.moveTo(12, -4.5); g.lineTo(22, -3); g.lineTo(22, 3); g.lineTo(12, 4.5); g.closePath();
    const cu = g.createLinearGradient(0, -4, 0, 4); cu.addColorStop(0, '#f2c08a'); cu.addColorStop(0.5, '#c27a3f'); cu.addColorStop(1, '#6b3a18'); g.fillStyle = cu; g.fill(); outline(1.2);
  } else if (kind === 'wrench') {
    // a powered wrench: a socket head on a short body, team-neutral, with an amber band
    g.beginPath(); rr(-24, -6, 22, 12, 4); g.fillStyle = dark(-24, -6, -2, 6); g.fill(); outline();
    g.fillStyle = '#e8b228'; g.fillRect(-16, -6, 4, 12);
    g.beginPath(); g.arc(8, 0, 10, 0, Math.PI * 2); g.fillStyle = steel(-2, -10, 18, 10); g.fill(); outline();
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.lineTo(8 + Math.cos(a) * 5, Math.sin(a) * 5); } g.closePath(); g.fillStyle = '#23272c'; g.fill();
  } else if (kind === 'screed') {
    // a screed bar: a long flat blade the width of the road, on a short arm
    g.beginPath(); rr(-4, -28, 10, 56, 3); g.fillStyle = steel(-4, -28, 6, 28); g.fill(); outline(1.2);
    g.fillStyle = 'rgba(160,165,170,0.9)'; g.fillRect(4, -27, 2, 54);
    g.fillStyle = dark(-16, -4, -4, 4); g.fillRect(-18, -4, 14, 8);
  }
  return (WORK_TOOLS[kind] = c);
}

/** Tool sprite `kind` at (x, y), turned to angle a, `size` pixels across (its 64 px canvas). */
function drawWorkTool(ctx, kind, x, y, a, size) {
  const img = workTool(kind);
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

/** A spark (a short hot streak from where it was to where it is, so it reads as moving fast), cooling as it goes. */
function workSpark(ctx, x0, y0, x1, y1, ph, z, warm) {
  const hot = 1 - ph;
  ctx.strokeStyle = warm ? `rgba(255,${170 + Math.round(80 * hot)},${60 + Math.round(120 * hot)},${hot})` : `rgba(${220 + Math.round(35 * hot)},${235 + Math.round(20 * hot)},255,${hot})`;
  ctx.lineWidth = Math.max(0.8, z * 0.014 * (0.6 + hot * 0.6));
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

/** The arm from the robot (x0, y0) out to its tool (x1, y1), bent at the elbow (screen pixels): a heavy upper arm with
 * its hydraulic ram alongside, a lighter forearm, bolted joints, its soft shadow on the ground under it. */
function drawToolArm(ctx, x0, y0, x1, y1, z, bend) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
  const mx = (x0 + x1) / 2 - (dy / len) * len * 0.22 * bend, my = (y0 + y1) / 2 + (dx / len) * len * 0.22 * bend;
  const seg = (ax, ay, bx, by, o) => { ctx.beginPath(); ctx.moveTo(ax + o, ay + o * 1.3); ctx.lineTo(bx + o, by + o * 1.3); ctx.stroke(); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // the shadow
  ctx.strokeStyle = 'rgba(10,8,5,0.26)'; ctx.lineWidth = Math.max(2, z * 0.05);
  seg(x0, y0, mx, my, z * 0.035); seg(mx, my, x1, y1, z * 0.035);
  // upper arm: dark casing, a lit edge
  ctx.strokeStyle = '#1d2126'; ctx.lineWidth = Math.max(2, z * 0.052); seg(x0, y0, mx, my, 0);
  ctx.strokeStyle = '#4a515a'; ctx.lineWidth = Math.max(1.2, z * 0.034); seg(x0, y0, mx, my, 0);
  ctx.strokeStyle = 'rgba(220,228,236,0.55)'; ctx.lineWidth = Math.max(0.6, z * 0.01); seg(x0, y0, mx, my, -z * 0.008);
  // the ram: a bright rod beside the upper arm
  const ux = (mx - x0), uy = (my - y0), ul = Math.hypot(ux, uy) || 1, nx = -uy / ul, ny = ux / ul, ro = z * 0.028 * (bend >= 0 ? 1 : -1);
  ctx.strokeStyle = '#2a2e34'; ctx.lineWidth = Math.max(1, z * 0.018); seg(x0 + nx * ro + ux * 0.15, y0 + ny * ro + uy * 0.15, x0 + nx * ro + ux * 0.6, y0 + ny * ro + uy * 0.6, 0);
  ctx.strokeStyle = '#d8dee4'; ctx.lineWidth = Math.max(0.6, z * 0.008); seg(x0 + nx * ro + ux * 0.55, y0 + ny * ro + uy * 0.55, x0 + nx * ro + ux * 0.85, y0 + ny * ro + uy * 0.85, 0);
  // forearm
  ctx.strokeStyle = '#1d2126'; ctx.lineWidth = Math.max(1.6, z * 0.038); seg(mx, my, x1, y1, 0);
  ctx.strokeStyle = '#8e98a3'; ctx.lineWidth = Math.max(0.9, z * 0.022); seg(mx, my, x1, y1, 0);
  ctx.strokeStyle = 'rgba(240,244,248,0.6)'; ctx.lineWidth = Math.max(0.5, z * 0.007); seg(mx, my, x1, y1, -z * 0.006);
  // joints: the shoulder and the elbow, bolted, the elbow banded amber
  for (const [x, y, r, col] of [[x0, y0, z * 0.034, '#30353b'], [mx, my, z * 0.03, '#d9a72c']]) {
    ctx.fillStyle = '#121418'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, r * 1.15), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, Math.max(0.5, r * 0.35), 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}

const REED_BITS = ['200,184,106', '143,174,74', '226,212,154'];
const ORE_BITS = ['160,82,45', '96,74,58', '201,162,122'];
const STONE_BITS = ['141,138,132', '110,107,102', '179,174,165'];
const LEAF_BITS = ['111,174,60', '155,207,90', '86,140,48'];

/** The seedlings a planting robot has put in so far (and the soil it turned), under the robot. */
function drawHarvestUnder(ctx, u, pose, ox, oy, z) {
  if (pose.hk !== 'plant' && pose.hk !== 'sow') return;
  const a = pose.a, ax = pose.ax, ay = pose.ay, px = -ay, py = ax;
  for (let n = 0; n <= a.k; n++) {
    const grow = n < a.k ? 1 : clamp((a.q - 0.5) / 0.25, 0, 1);
    if (n === a.k && a.q < 0.45) continue;
    const x = ox + (pose.stx + ax * 0.36 + px * (n - 1) * 0.15) * z, y = oy + (pose.sty + ay * 0.36 + py * (n - 1) * 0.15) * z;
    ctx.fillStyle = 'rgba(70,46,28,0.55)';
    ctx.beginPath(); ctx.ellipse(x, y + z * 0.01, z * 0.045, z * 0.03, 0, 0, Math.PI * 2); ctx.fill();
    if (grow <= 0) continue;
    const h = z * 0.06 * grow;
    ctx.strokeStyle = '#6fbf3e'; ctx.lineWidth = Math.max(1, z * 0.014); ctx.lineCap = 'round';
    if (pose.hk === 'sow') {
      // Reedcane: a tuft of thin blades, arching out from one root, paler at the tips.
      ctx.fillStyle = '#4f8f34';
      ctx.beginPath(); ctx.ellipse(x, y, h * 0.22, h * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      for (const [ang, len] of [[-0.62, 0.85], [-0.22, 1.2], [0.15, 1.05], [0.55, 0.9]]) {
        const tx = x + Math.sin(ang) * h * len, ty = y - Math.cos(ang) * h * len;
        ctx.strokeStyle = '#6fbf3e';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.sin(ang) * h * 0.2, y - h * len * 0.7, tx, ty); ctx.stroke();
        ctx.fillStyle = '#b7e07a'; ctx.fillRect(tx - 0.6, ty - 0.6, 1.2, 1.2);
      }
    } else {
      // An energy crop: a stem and two leaves.
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 0.7); ctx.stroke();
      ctx.fillStyle = '#7ccf48';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + s * h * 0.38, y - h * 0.75, h * 0.38, h * 0.18, s * -0.5, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.lineCap = 'butt';
  }
}

/** The tool, its arm and what flies off the work, over the robot (sx, sy: the robot as drawn, screen pixels). */
function drawHarvest(ctx, u, pose, sx, sy, z) {
  const a = pose.a, hk = pose.hk, ax = pose.ax, ay = pose.ay, px = -ay, py = ax, tm = R.time, TAU = Math.PI * 2;
  const glow = 0.75 + 0.5 * (todNow().lights || 0), fine = z >= 14;
  // Where it stands (without the lunge and shake) and a point on the work from there.
  const bx = sx - (ax * a.lunge + px * a.shake) * z, by = sy - (ay * a.lunge + py * a.shake) * z;
  const at = (fwd, lat) => [bx + (ax * fwd + px * lat) * z, by + (ay * fwd + py * lat) * z];
  const [hx, hy] = at(a.fwd, a.lat);
  const shx = sx + Math.cos(pose.face) * z * 0.1, shy = sy + Math.sin(pose.face) * z * 0.1;
  const back = Math.atan2(-ay, -ax);
  ctx.save();
  if (hk === 'cut' || hk === 'vein') {
    const vein = hk === 'vein', headAt = (ang) => { const th = 0.6 * Math.sin(ang + 0.5); return at(0.08 + 0.3 * Math.cos(th), 0.3 * Math.sin(th)); };
    if (vein) harvGlow(ctx, hx, hy, z * 0.2, [190, 130, 255], 0.35 * glow * (0.75 + 0.25 * Math.sin(tm * 7)));
    if (fine) drawToolArm(ctx, shx, shy, hx, hy, z, 0.6);
    // The blade's sweep: a fading trail along the arc it just cut.
    ctx.lineCap = 'round';
    for (let k = 1; k <= 6; k++) {
      const p0 = headAt(a.ang - a.w * 0.025 * (k - 1)), p1 = headAt(a.ang - a.w * 0.025 * k);
      ctx.strokeStyle = vein ? `rgba(205,150,255,${0.55 * (1 - k / 7) * glow})` : `rgba(255,255,255,${0.42 * (1 - k / 7)})`;
      ctx.lineWidth = Math.max(1, z * 0.03 * (1 - k / 8));
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    }
    const dir = Math.atan2(hy - shy, hx - shx);
    drawWorkTool(ctx, 'blade', hx, hy, dir, z * 0.17);
    if (vein) harvGlow(ctx, hx + Math.cos(dir) * z * 0.04, hy + Math.sin(dir) * z * 0.04, z * 0.06, [215, 170, 255], 0.5 * glow);
    ctx.lineCap = 'butt';
    // What it cuts: flecks of cane thrown off the way the blade was going, or the vein's glowing motes rising.
    harvBits(vein ? 8 : 7, vein ? 0.9 : 1.6, u.id, vein ? 23 : 21, (k, ph, born) => {
      const angB = a.ang - (a.w * ph) / (vein ? 0.9 : 1.6), [x0, y0] = headAt(angB), h1 = hash2(k, born, u.id), h2 = hash2(born, k, 5);
      if (vein) {
        const x = x0 + Math.sin(ph * 5 + k) * z * 0.06 + (h1 - 0.5) * z * 0.2 * ph, y = y0 - ph * z * 0.45;
        harvGlow(ctx, x, y, z * (0.1 - 0.05 * ph), k % 2 ? [110, 240, 225] : [200, 140, 255], 0.85 * (1 - ph) * glow);
        ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - ph)})`;
        ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
        return;
      }
      const side = Math.cos(angB + 0.5) >= 0 ? 1 : -1, sp = 0.22 + 0.3 * h1;
      const x = x0 + (px * side * sp - ax * 0.15 * h2) * ph * z, y = y0 + (py * side * sp - ay * 0.15 * h2) * ph * z - Math.sin(Math.PI * ph) * z * 0.06;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ph * 6 * side + born);
      ctx.fillStyle = `rgba(${REED_BITS[(k + born) % 3]},${1 - ph * ph})`;
      ctx.fillRect(-z * 0.035, -z * 0.008, z * 0.07, Math.max(1, z * 0.016));
      ctx.restore();
    });
  } else if (hk === 'drill' || hk === 'drillU') {
    const U = hk === 'drillU';
    if (a.on) {
      if (U) harvGlow(ctx, hx, hy, z * 0.22, [110, 255, 90], 0.4 * glow * (0.8 + 0.2 * Math.sin(tm * 9)));
      else harvPuff(ctx, hx, hy, z * (0.16 + 0.02 * Math.sin(tm * 5)), '140,108,84', 0.32);
    }
    if (fine) drawToolArm(ctx, shx, shy, hx, hy, z, -0.5);
    // The drill head, its bit boring in (a blur of light flickering along the flutes while it turns).
    const dA = Math.atan2(hy - shy, hx - shx), dsz = z * 0.17;
    drawWorkTool(ctx, 'drill', hx - Math.cos(dA) * dsz * 0.12, hy - Math.sin(dA) * dsz * 0.12, dA, dsz);
    if (a.on) {
      const bx0 = hx + Math.cos(dA) * dsz * 0.05, by0 = hy + Math.sin(dA) * dsz * 0.05, bl = dsz * 0.36;
      for (let k = 0; k < 3; k++) {
        const f = ((tm * 9 + k / 3) % 1), px2 = bx0 + Math.cos(dA) * bl * f, py2 = by0 + Math.sin(dA) * bl * f, w2 = dsz * 0.07 * (1 - f * 0.7);
        ctx.strokeStyle = U ? `rgba(200,255,190,${0.8 * (1 - f)})` : `rgba(255,255,255,${0.75 * (1 - f)})`; ctx.lineWidth = Math.max(0.6, z * 0.008);
        ctx.beginPath(); ctx.moveTo(px2 - Math.sin(dA) * w2, py2 + Math.cos(dA) * w2); ctx.lineTo(px2 + Math.sin(dA) * w2, py2 - Math.cos(dA) * w2); ctx.stroke();
      }
    }
    // Cuttings sprayed out of the hole (glowing green ones from Uranium), and sparks off the bit.
    harvBits(9, 2.4, u.id, 31, (k, ph, born) => {
      const qb = (tm - ph / 2.4) / a.P + a.off * 7, fb = qb - Math.floor(qb);
      if (!(fb > 0.16 && fb < 0.84)) return;
      const [x0, y0] = at(0.38, (hash2(Math.floor(qb), u.id, 11) - 0.5) * 0.26);
      const ang = hash2(k, born, u.id) * TAU, d = (0.12 + 0.2 * hash2(born, k, u.id)) * ph;
      const x = x0 + Math.cos(ang) * d * z, y = y0 + Math.sin(ang) * d * z + ph * ph * z * 0.1, sz = Math.max(1.2, z * 0.028 * (1 - ph * 0.4));
      if (U) { harvGlow(ctx, x, y, z * 0.06, [120, 255, 100], 0.9 * (1 - ph) * glow); ctx.fillStyle = `rgba(200,255,180,${1 - ph})`; }
      else ctx.fillStyle = `rgba(${ORE_BITS[(k + born) % 3]},${1 - ph * ph})`;
      ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    });
    if (a.on) harvBits(4, 4, u.id, 37, (k, ph, born) => {
      if (hash2(born, k, 9) > 0.5) return;
      const ang = hash2(k, born, 3) * TAU, d = ph * z * 0.24, d0 = Math.max(0, d - z * 0.07);
      workSpark(ctx, hx + Math.cos(ang) * d0, hy + Math.sin(ang) * d0 + ph * ph * z * 0.05, hx + Math.cos(ang) * d, hy + Math.sin(ang) * d + ph * ph * z * 0.08, ph, z, true);
    });
  } else if (hk === 'break' || hk === 'face') {
    const F = hk === 'face', [ix, iy] = at(a.reachHit + 0.03, a.hitLat), age = a.age;
    // The dust of the last blow, billowing out and settling.
    for (let k = 0; k < 3; k++) {
      const r = z * (0.08 + age * (F ? 0.24 : 0.2) + k * 0.02), al = (F ? 0.55 : 0.5) * (1 - age / a.P);
      harvPuff(ctx, ix + (k - 1) * px * z * 0.08 - ax * age * z * 0.12, iy + (k - 1) * py * z * 0.08 - ay * age * z * 0.12 - age * z * 0.06, r, F ? '205,192,172' : '210,201,186', al);
    }
    if (fine) drawToolArm(ctx, shx, shy, hx, hy, z, 0.45);
    // The hammer's head, square to the arm, its striking face bright.
    drawWorkTool(ctx, 'hammer', hx, hy, Math.atan2(hy - shy, hx - shx), z * 0.17);
    // The blow: a flash, and chips of stone flung back off the rock, hopping and tumbling.
    if (age < 0.09) {
      harvGlow(ctx, ix, iy, z * 0.2 * (1 - age / 0.09), [255, 240, 205], 0.9);
      harvStar(ctx, ix, iy, z * 0.13 * (1 - age / 0.09), 0.9);
    }
    if (age < 0.7) for (let k = 0; k < (F ? 7 : 6); k++) {
      const h1 = hash2(k, a.blow, u.id), h2 = hash2(a.blow, k, u.id + 3), ph = age / 0.7;
      const ang = back + (h1 - 0.5) * 3.4, d = (0.12 + 0.3 * h2) * (1 - (1 - ph) * (1 - ph));
      const x = ix + Math.cos(ang) * d * z, y = iy + Math.sin(ang) * d * z - Math.sin(Math.PI * ph) * z * (0.05 + 0.08 * h1);
      const sz = z * (0.025 + 0.03 * h2);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ph * 8 * (h1 - 0.5) + k);
      ctx.fillStyle = `rgba(${STONE_BITS[(k + a.blow) % 3]},${ph < 0.7 ? 1 : (1 - ph) / 0.3})`;
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz * 0.8);
      ctx.restore();
    }
  } else if (hk === 'laser') {
    const [qx, qy] = [hx, hy], ex = sx + Math.cos(pose.face) * z * 0.18, ey = sy + Math.sin(pose.face) * z * 0.18;
    // The score it has cut across the cluster so far, brighter as it goes deeper.
    const [l0x, l0y] = at(a.fwd, -0.17), [l1x, l1y] = at(a.fwd, 0.17);
    ctx.strokeStyle = `rgba(170,245,255,${0.15 + 0.35 * pose.prog})`; ctx.lineWidth = Math.max(1, z * 0.012);
    ctx.beginPath(); ctx.moveTo(l0x, l0y); ctx.lineTo(l1x, l1y); ctx.stroke();
    if (a.on) {
      const fl = 0.85 + 0.15 * Math.sin(tm * 53), op = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const [w, c, al] of [[0.07, '60,200,255', 0.22 * glow], [0.03, '140,235,255', 0.6], [0.01, '255,255,255', 0.95]]) {
        ctx.strokeStyle = `rgba(${c},${al * fl})`; ctx.lineWidth = Math.max(w === 0.01 ? 1 : 1.5, z * w);
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(qx, qy); ctx.stroke();
      }
      ctx.globalCompositeOperation = op; ctx.lineCap = 'butt';
      harvGlow(ctx, qx, qy, z * 0.15, [160, 240, 255], 0.85 * fl * glow);
      harvGlow(ctx, ex, ey, z * 0.08, [120, 220, 255], 0.6 * glow);
    }
    drawWorkTool(ctx, 'torch', ex - Math.cos(Math.atan2(qy - ey, qx - ex)) * z * 0.05, ey - Math.sin(Math.atan2(qy - ey, qx - ex)) * z * 0.05, Math.atan2(qy - ey, qx - ex), z * 0.13);
    ctx.fillStyle = a.on ? '#bff6ff' : '#4f8fa0'; ctx.beginPath(); ctx.arc(ex, ey, Math.max(0.8, z * 0.014), 0, TAU); ctx.fill();
    // Glints twinkling over the cluster; a piece coming away as each pass ends; slivers off the beam's spot.
    harvBits(4, 0.7, u.id, 41, (k, ph, born) => {
      const [x, y] = at(0.38 + (hash2(k, born, u.id) - 0.5) * 0.36, (hash2(born, k, u.id) - 0.5) * 0.46);
      harvStar(ctx, x, y, z * 0.075 * Math.sin(Math.PI * ph), 0.85);
    });
    if (!a.on) harvStar(ctx, qx, qy, z * 0.16 * Math.sin((Math.PI * (a.f - 0.9)) / 0.1), 1);
    if (a.on) harvBits(5, 1.8, u.id, 43, (k, ph, born) => {
      const tb = tm - ph / 1.8, [x0, y0] = at(0.38, 0.17 * Math.sin(TAU * 0.42 * tb + a.off * TAU));
      const ang = back + (hash2(k, born, u.id) - 0.5) * 3.6, d = 0.22 * ph;
      const x = x0 + Math.cos(ang) * d * z, y = y0 + Math.sin(ang) * d * z - Math.sin(Math.PI * ph) * z * 0.05, r = Math.max(1, z * 0.022);
      ctx.fillStyle = `rgba(200,250,255,${1 - ph})`;
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.7, y + r * 0.6); ctx.lineTo(x - r * 0.7, y + r * 0.6); ctx.closePath(); ctx.fill();
    });
  } else {
    // Agribots: an arm with a two-fingered gripper, open as it reaches and closing on the stem (or the seed).
    const pick = hk === 'pick';
    if (fine) drawToolArm(ctx, shx, shy, hx, hy, z, 0.5);
    const dirA = Math.atan2(hy - shy, hx - shx), open = pick ? (a.snip || a.f >= 0.5 ? 0.12 : 0.5) : a.q < 0.5 ? 0.14 : 0.45;
    drawWorkTool(ctx, 'gripper', hx, hy, dirA, z * 0.12);
    ctx.lineCap = 'round';
    for (const [col, lw] of [['#16191d', 0.026], ['#c9d0d7', 0.014]]) {
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, z * lw);
      for (const s of [-1, 1]) { const ex2 = hx + Math.cos(dirA + s * open) * z * 0.05, ey2 = hy + Math.sin(dirA + s * open) * z * 0.05; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex2, ey2); ctx.lineTo(ex2 + Math.cos(dirA - s * open * 0.6) * z * 0.03, ey2 + Math.sin(dirA - s * open * 0.6) * z * 0.03); ctx.stroke(); }
    }
    ctx.lineCap = 'butt';
    if (pick) {
      // The pod it snipped, carried back along the arm to the hopper.
      if (a.f >= 0.5 && a.f < 0.85) {
        const [x0, y0] = at(0.36, a.side), k = smoothstep01((a.f - 0.5) / 0.35), x = lerp(x0, sx, k), y = lerp(y0, sy, k);
        ctx.fillStyle = '#ee5a86'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, z * 0.035), 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,225,235,0.85)'; ctx.beginPath(); ctx.arc(x - z * 0.01, y - z * 0.01, Math.max(0.6, z * 0.012), 0, TAU); ctx.fill();
      }
      // Leaves fluttering down from the last two plants picked.
      for (const [n, side, age] of [[a.cyc, a.side, (a.f - 0.35) * a.P], [a.cyc - 1, a.sidePrev, (a.f + 0.65) * a.P]]) {
        if (age < 0 || age > 1.1) continue;
        const [x0, y0] = at(0.36, side), ph = age / 1.1;
        for (let k = 0; k < 3; k++) {
          const h1 = hash2(k, n, u.id), ang = back + (h1 - 0.5) * 4, d = (0.08 + 0.12 * hash2(n, k, u.id)) * (1 - (1 - ph) * (1 - ph));
          const x = x0 + Math.cos(ang) * d * z + Math.sin(ph * 9 + k) * z * 0.025, y = y0 + Math.sin(ang) * d * z - Math.sin(Math.PI * ph) * z * 0.07 + ph * z * 0.04;
          ctx.fillStyle = `rgba(${LEAF_BITS[(k + n) % 3]},${1 - ph * ph})`;
          ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, z * 0.03), Math.max(0.6, z * 0.014), Math.sin(ph * 7 + k) * 1.2 + h1 * 3, 0, TAU); ctx.fill();
        }
      }
    } else if (a.puff >= 0 && a.puff < 0.6) {
      // The soil turned up where the seed went in.
      const [x0, y0] = at(0.36, (a.k - 1) * 0.15), ph = a.puff / 0.6;
      harvPuff(ctx, x0, y0 - ph * z * 0.03, z * (0.05 + ph * 0.1), '128,98,66', 0.45 * (1 - ph));
      for (let k = 0; k < 5; k++) {
        const h1 = hash2(k, a.k, u.id + 11), ang = h1 * TAU, d = 0.09 * (1 - (1 - ph) * (1 - ph));
        const x = x0 + Math.cos(ang) * d * z, y = y0 + Math.sin(ang) * d * z - Math.sin(Math.PI * ph) * z * 0.05, sz = Math.max(1, z * 0.022);
        ctx.fillStyle = `rgba(${k % 2 ? '107,74,47' : '138,100,64'},${1 - ph})`;
        ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      }
    }
  }
  ctx.restore();
}

/** A Freight Truck seen from above: a team-coloured cab and a flatbed with its load of crates (over its art, if any). */
function drawTruck(ctx, u, sx, sy, s, color, art) {
  const L = s * 0.62, Wd = s * 0.3;
  if (art) {
    // The art's flatbed (inside the side rails) runs from 10% to 64% of the image's width.
    const size = s * 0.9;
    if (art.shadow) drawBotShadow(ctx, u, sx, sy, size * 0.44, size * 0.17);
    drawArt(ctx, art, sx, sy, size, u.face);
    drawDriveOverlays(ctx, u, sx, sy, size);
    const bxs = u.type === 'truck' ? boxGoodsOf(u) : null; // (a box from a yard: CONTAINER)
    if (bxs) drawBoxes(ctx, bxs, sx, sy, u.face, -size * 0.392, size * 0.54, size * 0.24, s, 1);
    else if (u.type !== 'tanker') drawTruckCargo(ctx, u, sx, sy, -size * 0.392, size * 0.54, size * 0.24, s); // (a Tanker's load is in its tank)
    drawHeadlights(ctx, u.type === 'tanker' ? 'tanker' : 'truck', sx, sy, size * (art.scale || 1), u.face);
    return;
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(20,10,5,0.3)';
  ctx.beginPath(); ctx.ellipse(s * 0.04, s * 0.06, L * 0.55, Wd * 0.62, u.face, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(u.face);
  // Wheels, chassis, flatbed.
  ctx.fillStyle = '#121418';
  for (const x of [-L * 0.36, -L * 0.12, L * 0.3]) { ctx.fillRect(x - s * 0.04, -Wd * 0.58, s * 0.08, Wd * 0.16); ctx.fillRect(x - s * 0.04, Wd * 0.42, s * 0.08, Wd * 0.16); }
  ctx.fillStyle = '#2b2f36';
  roundRect(ctx, -L / 2, -Wd / 2, L, Wd, s * 0.03); ctx.fill();
  ctx.fillStyle = '#5a616b';
  ctx.fillRect(-L / 2 + s * 0.02, -Wd / 2 + s * 0.025, L * 0.66, Wd - s * 0.05);
  // Cab at the front, with a windscreen.
  ctx.fillStyle = color;
  roundRect(ctx, L * 0.2, -Wd / 2, L * 0.3, Wd, s * 0.04); ctx.fill();
  ctx.fillStyle = '#16212b';
  ctx.fillRect(L * 0.38, -Wd * 0.36, L * 0.08, Wd * 0.72);
  // Brake lights while it slows or waits; a puff of dust from the rear wheels as it pulls away.
  if (u.drive < 0) {
    ctx.fillStyle = '#ff3b3b';
    ctx.fillRect(-L / 2 - s * 0.012, -Wd * 0.45, s * 0.025, s * 0.04);
    ctx.fillRect(-L / 2 - s * 0.012, Wd * 0.45 - s * 0.04, s * 0.025, s * 0.04);
  } else if (u.drive > 0 && (u.vel || 0) < (u.vtop || 1) * 0.8) {
    ctx.fillStyle = 'rgba(214,170,120,0.45)';
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(-L * 0.62, k * Wd * 0.4, s * 0.05, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
  const bxs = u.type === 'truck' ? boxGoodsOf(u) : null;
  if (bxs) drawBoxes(ctx, bxs, sx, sy, u.face, -L / 2 + s * 0.025, L * 0.62, Wd - s * 0.06, s, 1);
  else drawTruckCargo(ctx, u, sx, sy, -L / 2 + s * 0.025, L * 0.62, Wd - s * 0.06, s);
}

/**
 * A Troop Carrier's rider lamps on its art: where each lamp sits on the shut cover (fractions of the sprite from its
 * middle, facing east: the marks lamp0..lamp7 of renderer/b/carrier.js), two rows of four either side of the team band,
 * filled from the tailgate forward, a pair at a time.
 */
const CARRIER_LAMPS = [[-0.3086, -0.0527], [-0.3086, 0.0527], [-0.1914, -0.0527], [-0.1914, 0.0527], [-0.0742, -0.0527], [-0.0742, 0.0527], [0.043, -0.0527], [0.043, 0.0527]];

/** The Troop Carrier's driving frame now: the cover shut with riders aboard ('carrier@<team>-f0..3'), rolled up empty ('carrier-open@…'). */
function carrierFrame(u, n) {
  const base = (n ? 'carrier' : 'carrier-open') + '@' + artTeam(u.owner) + '-f';
  const a0 = ART[base + '0'];
  if (!a0) return null;
  return ART[base + (Math.floor((u.odo || 0) / FRAME_STEP) % 4)] || a0;
}

/** One lit amber lamp on the cover per rider (the art's lamps are unlit), with a soft halo that grows towards night. */
function drawCarrierLamps(ctx, u, sx, sy, size, n) {
  const lights = TOD.active ? TOD.state.lights || 0 : 0, r = Math.max(0.8, size * 0.012), halo = size * (0.022 + 0.026 * lights);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(u.face || 0);
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < Math.min(8, n); k++) {
    const x = CARRIER_LAMPS[k][0] * size, y = CARRIER_LAMPS[k][1] * size;
    const g = ctx.createRadialGradient(x, y, 0, x, y, halo);
    g.addColorStop(0, `rgba(255,170,70,${0.4 + 0.35 * lights})`); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.fillRect(x - halo, y - halo, halo * 2, halo * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffd88a';
  for (let k = 0; k < Math.min(8, n); k++) { ctx.beginPath(); ctx.arc(CARRIER_LAMPS[k][0] * size, CARRIER_LAMPS[k][1] * size, r, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

/**
 * A Troop Carrier (BOTS.carrier): its rendered art (ART_GUIDE, The Troop Carrier: the owner's pick B "Drover", the
 * Freight Truck's Lancer cab on a troop body, a dark olive canvas cover on hoops with a team band down its roof), facing
 * east before it turns. With riders aboard the cover is shut and a lamp is lit on it for each rider (drawCarrierLamps);
 * empty, the cover is rolled up and the two benches of four show. Brake lights as it slows, dust as it pulls away,
 * headlights at dusk and night. `u.parked`: one of its Barracks' bay, drawn smaller (the caller scales s). Until the
 * art has loaded (or if it fails) it is drawn in code, below: the same parts in flat shapes.
 */
function drawCarrier(ctx, u, sx, sy, s) {
  const nAboard = u.aboard ? u.aboard.length : 0, art = carrierFrame(u, nAboard);
  if (art) {
    const size = s * 0.9;
    if (art.shadow) drawBotShadow(ctx, u, sx, sy, size * 0.44, size * 0.18);
    drawArt(ctx, art, sx, sy, size, u.face || 0);
    if (!u.parked) drawDriveOverlays(ctx, u, sx, sy, size);
    if (nAboard) drawCarrierLamps(ctx, u, sx, sy, size, nAboard);
    if (!u.parked) drawHeadlights(ctx, 'carrier', sx, sy, size * (art.scale || 1), u.face || 0);
    return;
  }
  drawCarrierCode(ctx, u, sx, sy, s);
}

/** The Troop Carrier drawn in code (while its art loads): six wheels, a gunmetal hull, the cab, the bay shut or open. */
function drawCarrierCode(ctx, u, sx, sy, s) {
  const L = s * 0.7, Wd = s * 0.33, color = PLAYER_COLORS[u.owner], n = u.aboard ? u.aboard.length : 0;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(20,10,5,0.32)';
  ctx.beginPath(); ctx.ellipse(s * 0.04, s * 0.06, L * 0.56, Wd * 0.66, u.face || 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(u.face || 0);
  // Six big wheels, three a side.
  ctx.fillStyle = '#101216';
  for (const x of [-L * 0.34, -L * 0.08, L * 0.3]) for (const k of [-1, 1]) { roundRect(ctx, x - s * 0.06, k > 0 ? Wd * 0.36 : -Wd * 0.6, s * 0.12, Wd * 0.24, s * 0.02); ctx.fill(); }
  // The hull: gunmetal, a lighter top, a dark skirt line.
  ctx.fillStyle = '#2e333a';
  roundRect(ctx, -L / 2, -Wd / 2, L, Wd, s * 0.05); ctx.fill();
  ctx.fillStyle = '#4a515b';
  roundRect(ctx, -L / 2 + s * 0.015, -Wd / 2 + s * 0.015, L - s * 0.03, Wd - s * 0.03, s * 0.04); ctx.fill();
  // The troop bay: shut and lit with riders aboard, open with its seats showing when empty.
  const bx = -L / 2 + s * 0.03, bw = L * 0.62, bh = Wd - s * 0.07, by = -bh / 2;
  if (n) {
    ctx.fillStyle = '#58606b';
    roundRect(ctx, bx, by, bw, bh, s * 0.03); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(0.6, s * 0.008);
    for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(bx + (bw * k) / 4, by + s * 0.01); ctx.lineTo(bx + (bw * k) / 4, by + bh - s * 0.01); ctx.stroke(); }
    ctx.fillStyle = color; ctx.fillRect(bx + bw * 0.08, -s * 0.012, bw * 0.84, s * 0.024); // (its colour along the roof)
    ctx.fillStyle = '#ffd36a';
    for (let k = 0; k < Math.min(8, n); k++) { const c = k % 4, r = (k / 4) | 0; ctx.fillRect(bx + bw * (0.12 + c * 0.22), r ? bh * 0.18 : -bh * 0.3, s * 0.022, s * 0.022); }
  } else {
    ctx.fillStyle = '#1a1d22';
    roundRect(ctx, bx, by, bw, bh, s * 0.03); ctx.fill();
    ctx.fillStyle = '#3c434c';
    for (let k = 0; k < 4; k++) for (const r of [-1, 1]) ctx.fillRect(bx + bw * (0.08 + k * 0.23), r < 0 ? by + s * 0.012 : by + bh - s * 0.012 - bh * 0.22, bw * 0.16, bh * 0.22);
    ctx.fillStyle = color; ctx.globalAlpha *= 0.8; ctx.fillRect(bx - s * 0.005, by, s * 0.018, bh); ctx.globalAlpha /= 0.8; // (the tailgate's stripe)
  }
  // The cab: armoured, a slanted windscreen, the team's colour across its roof.
  const cx0 = L * 0.15, cw = L * 0.33;
  ctx.fillStyle = '#3d444d';
  roundRect(ctx, cx0, -Wd / 2 + s * 0.02, cw, Wd - s * 0.04, s * 0.04); ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(cx0 + cw * 0.1, -Wd * 0.3, cw * 0.4, Wd * 0.6);
  ctx.fillStyle = '#15202a';
  ctx.beginPath(); ctx.moveTo(cx0 + cw * 0.62, -Wd * 0.36); ctx.lineTo(cx0 + cw * 0.9, -Wd * 0.3); ctx.lineTo(cx0 + cw * 0.9, Wd * 0.3); ctx.lineTo(cx0 + cw * 0.62, Wd * 0.36); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(160,200,230,0.35)'; ctx.fillRect(cx0 + cw * 0.66, -Wd * 0.28, cw * 0.06, Wd * 0.25); // (a glint)
  // Bumper and lamps.
  ctx.fillStyle = '#20242a'; ctx.fillRect(L / 2 - s * 0.02, -Wd * 0.4, s * 0.03, Wd * 0.8);
  ctx.fillStyle = '#e8edf2'; for (const k of [-1, 1]) ctx.fillRect(L / 2 - s * 0.012, k * Wd * 0.3 - s * 0.015, s * 0.02, s * 0.03);
  if (u.drive < 0 && !u.parked) {
    ctx.fillStyle = '#ff3b3b';
    for (const k of [-1, 1]) ctx.fillRect(-L / 2 - s * 0.012, k * Wd * 0.4 - s * 0.02, s * 0.025, s * 0.04);
  } else if (u.drive > 0 && (u.vel || 0) < (u.vtop || 1) * 0.8) {
    ctx.fillStyle = 'rgba(214,170,120,0.45)';
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(-L * 0.6, k * Wd * 0.4, s * 0.05, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
  if (!u.parked) drawHeadlights(ctx, 'truck', sx, sy, s * 0.9, u.face || 0);
}

/*
 * Smoke (cosmetic, kept in world tiles and game time, so it freezes while paused). Trucks, Tankers and
 * Road Trains puff diesel exhaust from their stacks (EXHAUST_POINTS): smaller, spaced-out puffs with a separate on-screen cap. When pulling away, they puff more often. Working buildings smoke and steam from
 * their chimneys and vents (BUILDING_EMITTERS), a puff every 0.4 s. A puff stays where it was let out (a
 * moving truck leaves a trail), drifting a little downwind; chimney smoke rises. Flame, sparks and dust
 * points wait for their own effect sheets.
 */
const SMOKE = { puffs: [], exhaust: [], next: new Map(), of: null };
const SMOKE_MAX = 700, EXHAUST_MAX = 48, SMOKE_WIND = [0.1, -0.03];
const SMOKE_SHEET = { smoke: 'smoke-exhaust', black: 'smoke-exhaust-heavy', steam: 'smoke-exhaust' };

function smokeReady(key, every) {
  if (SMOKE.of !== S) { SMOKE.of = S; SMOKE.puffs = []; SMOKE.exhaust = []; SMOKE.next.clear(); }
  const now = S.time, n = SMOKE.next.get(key);
  every /= gfx().fx; // (Graphics: half as often on Saver, more often on High and Ultra)
  if (n !== undefined && now < n && n - now <= every * 2) return false;
  SMOKE.next.set(key, now + every * (0.85 + Math.random() * 0.3));
  return true;
}

function addPuff(x, y, sheet, size, life, rise, steam, exhaust = false) {
  if (!ART[sheet]) return;
  const puffs = exhaust ? SMOKE.exhaust : SMOKE.puffs;
  puffs.push({ x, y, t0: S.time, sheet, sz: size * (0.85 + Math.random() * 0.3), life, rise, steam });
  const most = exhaust ? EXHAUST_MAX : Math.round(SMOKE_MAX * gfx().fx);
  if (puffs.length > most) puffs.splice(0, puffs.length - most);
}

/** Exhaust from a truck drawn at (x, y) tiles facing `face`. */
function vehicleSmoke(u, x, y, face) {
  const P = typeof EXHAUST_POINTS !== 'undefined' && EXHAUST_POINTS[BOTS[u.type].train ? 'roadtrain' : u.type];
  if (!P || u.inside || !driveFrame(u)) return;
  const v = u.vel || 0, heavy = !!u.path && u.drive > 0 && v < (u.vtop || 1) * 0.8;
  if (!smokeReady(u.id, heavy ? 0.3 : v > 0.05 ? 0.65 : 1.05)) return;
  const k = 0.9 / P.canvas, c = Math.cos(face), s = Math.sin(face);
  for (const [px, py] of P.tips) {
    const ax = (px - P.canvas / 2) * k, ay = (py - P.canvas / 2) * k;
    addPuff(x + c * ax - s * ay, y + s * ax + c * ay, heavy ? 'smoke-exhaust-heavy' : 'smoke-exhaust', 0.24, 0.72, 0, false, true);
  }
}

/** Smoke and steam from a working building's chimneys and vents (its art's pixels, through its anchor and scale). */
function buildingSmoke(b) {
  if (!b.built || !b.working || typeof BUILDING_EMITTERS === 'undefined') return;
  const E = BUILDING_EMITTERS[b.type === 'lander' ? 'lander@' + Math.min(1, b.owner) : b.type], art = E && artFor(b.type, b.owner);
  if (!art || !Array.isArray(art.anchor)) return;
  const sc = art.scale || 1;
  for (let k = 0; k < E.length; k++) {
    const e = E[k], sheet = SMOKE_SHEET[e.kind];
    if (!sheet || !smokeReady('b' + b.id + '.' + k, 0.4)) continue;
    const size = 0.4 * sc * e.size;
    addPuff(b.x + 0.5 + (e.px[0] / 512 - art.anchor[0]) * sc, b.y + 0.5 + (e.px[1] / 512 - art.anchor[1]) * sc, sheet, size, e.kind === 'steam' ? 1.1 : 1.5, e.kind === 'steam' ? 0.3 : 0.28, e.kind === 'steam');
  }
}

function drawSmoke(ctx, ox, oy, z, inView) {
  if (SMOKE.of !== S) return;
  drawSmokePuffs(ctx, ox, oy, z, inView, SMOKE.puffs, 1);
  drawSmokePuffs(ctx, ox, oy, z, inView, SMOKE.exhaust, 0.54);
}

function drawSmokePuffs(ctx, ox, oy, z, inView, puffs, opacity) {
  if (!puffs.length) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  const now = S.time, tod = TOD.active ? TOD.state.a : 'day';
  let keep = 0;
  for (const p of puffs) {
    const age = now - p.t0;
    if (age >= p.life || age < 0) continue;
    puffs[keep++] = p;
    const x = p.x + SMOKE_WIND[0] * age, y = p.y + SMOKE_WIND[1] * age - p.rise * age;
    if (!inView(Math.floor(x), Math.floor(y), 1)) continue;
    const art = ART[p.sheet], A = tod === 'day' || p.steam ? art : todVariant(art, tod);
    if (p.steam) { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.85; }
    drawSheetFrame(ctx, { img: A.img, frames: art.frames, cols: art.cols }, Math.floor((age / p.life) * art.frames), ox + x * z, oy + y * z, p.sz * z);
    if (p.steam) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  }
  puffs.length = keep;
  ctx.restore();
}

/**
 * A Tanker, until it has art of its own: the Freight Truck with a steel tank on its bed (a cap in the
 * colour of what it carries when it has a load on board).
 */
function drawTanker(ctx, u, sx, sy, s, color) {
  const proxy = { ...u, type: 'truck', carry: null, carryN: 0 };
  const art = driveFrame(proxy) || artFor('truck', u.owner);
  drawTruck(ctx, proxy, sx, sy, s, color, art);
  const size = s * 0.9;
  const x0 = art ? -size * 0.392 : -s * 0.285, len = art ? size * 0.54 : s * 0.385, wid = art ? size * 0.24 : s * 0.24;
  const r = wid * 0.5;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(u.face || 0);
  const gr = ctx.createLinearGradient(0, -r, 0, r);
  gr.addColorStop(0, '#f1f3f6'); gr.addColorStop(0.45, '#b9c0c9'); gr.addColorStop(1, '#5d646e');
  ctx.fillStyle = gr;
  roundRect(ctx, x0, -r, len, wid, r * 0.9); ctx.fill();
  ctx.strokeStyle = 'rgba(30,34,40,0.55)'; ctx.lineWidth = Math.max(0.6, s * 0.008);
  for (const f of [0.33, 0.66]) { ctx.beginPath(); ctx.moveTo(x0 + len * f, -r * 0.92); ctx.lineTo(x0 + len * f, r * 0.92); ctx.stroke(); }
  // A stripe in the team colour, and the filler cap: the load's colour when it's carrying one.
  ctx.fillStyle = color;
  ctx.fillRect(x0 + len * 0.06, -r * 0.12, len * 0.88, r * 0.24);
  ctx.fillStyle = '#2a2e35';
  ctx.beginPath(); ctx.arc(x0 + len * 0.5, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = u.carry && GOOD[u.carry] ? GOOD[u.carry].color : '#7c838c';
  ctx.beginPath(); ctx.arc(x0 + len * 0.5, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/**
 * The trail of where a train's (or Road Train's) front has lately been, newest first, which its wagons follow:
 * kept by the renderer per bot, for this game only. It's only added to while the train is being drawn, so one
 * that comes back into view (or a new bot with an old one's id) starts again with `n` points straight out
 * behind it, rather than having its wagons point at wherever it was last seen.
 */
function trailOf(u, n) {
  if (!R.trails || R.trailsOf !== S) { R.trails = new Map(); R.trailsOf = S; }
  let tr = R.trails.get(u.id);
  if (!tr || dist2(tr[0].x, tr[0].y, u.x, u.y) > 1) {
    if (!tr && R.trails.size > 60) for (const id of [...R.trails.keys()]) { const e = getE(id); if (!e || e.dead) R.trails.delete(id); } // (those of trains long gone)
    tr = [{ x: u.x, y: u.y }];
    for (let k = 1; k <= n; k++) tr.push({ x: u.x - Math.cos(u.face || 0) * k * 0.3, y: u.y - Math.sin(u.face || 0) * k * 0.3 });
    R.trails.set(u.id, tr);
  }
  return tr;
}

/**
 * A Road Train: the Freight Truck's tractor unit with two trailers behind it, each trailer following
 * the road the cab took (a trail of the cab's recent positions, kept by the renderer). The load is
 * spread over the cab's bed and both trailers.
 */
function drawRoadTrain(ctx, u, sx, sy, s) {
  const color = PLAYER_COLORS[u.owner];
  const tr = trailOf(u, 6);
  if (dist2(tr[0].x, tr[0].y, u.x, u.y) > 0.0025) tr.unshift({ x: u.x, y: u.y });
  // Keep about 2.5 tiles of trail.
  let len = 0;
  for (let k = 1; k < tr.length; k++) { len += Math.sqrt(dist2(tr[k - 1].x, tr[k - 1].y, tr[k].x, tr[k].y)); if (len > 2.6) { tr.length = k + 1; break; } }
  // The point `d` tiles back along the trail.
  const at = (d) => {
    let acc = 0;
    for (let k = 1; k < tr.length; k++) {
      const a = tr[k - 1], b = tr[k], l = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
      if (acc + l >= d && l > 0) { const f = (d - acc) / l; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
      acc += l;
    }
    const e = tr[tr.length - 1];
    return { x: e.x, y: e.y };
  };
  const n = cargoCount(u), cab = Math.min(8, n), rest = n - cab, t1 = Math.min(11, rest), t2 = rest - t1;
  // The art: the tractor, then two flatbeds, each trailer's kingpin on the fifth wheel of the one in
  // front (5.3 of the frame's 10 units apart: 0.477 tiles at the Freight Truck's size), drawn in that
  // order so each trailer's nose rides over the coupling. All the load is on the trailers.
  const tractor = driveFrame(u), trailerArt = artFor('roadtrain-trailer', u.owner);
  if (tractor && trailerArt) {
    const size = s * 0.9, gap = 0.477, l1 = Math.min(15, n), l2 = n - l1;
    const cars = [{ x: sx, y: sy, ang: u.face || 0 }];
    for (const d of [gap, gap * 2]) {
      const p = at(d), f = at(d - 0.2), b = at(d + 0.2);
      cars.push({ x: sx + (p.x - u.x) * s, y: sy + (p.y - u.y) * s, ang: Math.atan2(f.y - b.y, f.x - b.x) });
    }
    for (const c of cars) drawBotShadow(ctx, { face: c.ang }, c.x, c.y, size * 0.4, size * 0.16);
    drawArt(ctx, tractor, sx, sy, size, u.face);
    drawHeadlights(ctx, 'roadtrain', sx, sy, size * (tractor.scale || 1), u.face);
    const bxs = boxGoodsOf(u), per = bxs ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / 2) : 0; // (boxes: half on each trailer, CONTAINER)
    [l1, l2].forEach((load, k) => {
      const c = cars[k + 1];
      drawArt(ctx, trailerArt, c.x, c.y, size, c.ang);
      // The bed inside the rails: x 53–184, y 92–164 of the 256 frame.
      if (bxs) { drawBoxes(ctx, bxs.slice(k * per, k * per + per), c.x, c.y, c.ang, (-75 / 256) * size, (131 / 256) * size, (72 / 256) * size, s, per); return; }
      if (load > 0) drawTruckCargo(ctx, { carry: cargoAt(u, k * 15, 15) || u.carry, carryN: Math.ceil((load / 15) * 8), face: c.ang }, c.x, c.y, (-75 / 256) * size, (131 / 256) * size, (72 / 256) * size, s);
    });
    // Brake lights on the last trailer (the tractor's own are hidden under the first).
    const last = cars[2];
    if (u.drive < 0 && ART['roadtrain-brake']) drawTruckBrakes(ctx, ART['roadtrain-brake'], last.x + Math.cos(last.ang) * (35.8 / 256) * size, last.y + Math.sin(last.ang) * (35.8 / 256) * size, size, last.ang);
    return;
  }
  const bxs = boxGoodsOf(u), per = bxs ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / 2) : 0;
  for (const [d, load, k] of [[1.22, t2, 1], [0.66, t1, 0]]) {
    const p = at(d), f = at(d - 0.22), b = at(d + 0.22);
    const ang = Math.atan2(f.y - b.y, f.x - b.x);
    const x = sx + (p.x - u.x) * s, y = sy + (p.y - u.y) * s, Lt = s * 0.5, Wt = s * 0.27;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(20,10,5,0.3)';
    ctx.beginPath(); ctx.ellipse(s * 0.03, s * 0.05, Lt * 0.55, Wt * 0.62, ang, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(ang);
    ctx.fillStyle = '#121418';
    for (const wx of [-Lt * 0.32, -Lt * 0.12]) { ctx.fillRect(wx - s * 0.035, -Wt * 0.58, s * 0.07, Wt * 0.16); ctx.fillRect(wx - s * 0.035, Wt * 0.42, s * 0.07, Wt * 0.16); }
    ctx.fillStyle = '#2b2f36';
    roundRect(ctx, -Lt / 2, -Wt / 2, Lt, Wt, s * 0.025); ctx.fill();
    ctx.fillStyle = '#5a616b';
    ctx.fillRect(-Lt / 2 + s * 0.02, -Wt / 2 + s * 0.02, Lt - s * 0.04, Wt - s * 0.04);
    ctx.fillStyle = color;
    ctx.fillRect(-Lt / 2 + s * 0.02, -Wt / 2 + s * 0.01, Lt - s * 0.04, s * 0.018);
    ctx.fillRect(-Lt / 2 + s * 0.02, Wt / 2 - s * 0.028, Lt - s * 0.04, s * 0.018);
    // The hitch to the vehicle in front.
    ctx.fillStyle = '#121418';
    ctx.fillRect(Lt / 2, -s * 0.012, s * 0.07, s * 0.024);
    if (u.drive < 0) { ctx.fillStyle = '#ff3b3b'; ctx.fillRect(-Lt / 2 - s * 0.01, -Wt * 0.45, s * 0.02, s * 0.035); ctx.fillRect(-Lt / 2 - s * 0.01, Wt * 0.45 - s * 0.035, s * 0.02, s * 0.035); }
    ctx.restore();
    if (bxs) drawBoxes(ctx, bxs.slice(k * per, k * per + per), x, y, ang, -Lt / 2 + s * 0.03, Lt - s * 0.06, Wt - s * 0.07, s, per);
    else if (load > 0) drawTruckCargo(ctx, { carry: u.carry, carryN: Math.ceil((load / 11) * 8), face: ang }, x, y, -Lt / 2 + s * 0.03, Lt - s * 0.06, Wt - s * 0.07, s);
  }
  // The cab: the Freight Truck's art (or its drawing), carrying the first crates (boxed, all on the trailers).
  const proxy = { ...u, type: 'truck', carryN: bxs ? 0 : cab, carry: cab && !bxs ? u.carry : null, bx: 0, mix: null };
  drawTruck(ctx, proxy, sx, sy, s, color, driveFrame(proxy) || artFor('truck', u.owner));
}

/** A load of crates on a flatbed starting `x0` behind the centre: `cols` × `rows` of them (truck 4 × 2, hauler 2 × 1). */
function drawTruckCargo(ctx, u, sx, sy, x0, len, wid, s, cols, rows) {
  const n = u.carry ? u.carryN || 1 : 0;
  if (!n) return;
  cols = cols || 4; rows = rows || 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(u.face);
  const cw = len / cols, ch = wid / rows, m = Math.max(0.5, s * 0.006);
  for (let k = 0; k < Math.min(n, cols * rows); k++) {
    const x = x0 + Math.floor(k / rows) * cw, y = -wid / 2 + (k % rows) * ch;
    ctx.fillStyle = '#1b1e25'; ctx.fillRect(x + m, y + m, cw - 2 * m, ch - 2 * m);
    ctx.fillStyle = GOOD[u.carry].color; ctx.fillRect(x + 2 * m, y + 2 * m, cw - 4 * m, ch - 4 * m);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ containers (CONTAINER): boxes and yards */

/** A colour drawn in code in the light now (todColor, js/daynight.js). */
function yTod(hex) { return typeof todColor === 'function' ? todColor(hex) : hex; }
/**
 * The same, graded only part way (`k` of it): boxes on vehicles, whose art is re-lit for the time of day rather than
 * darkened, so their load stays readable at night (the crates beside them aren't graded at all).
 */
function yTodSoft(hex, k) {
  const c = yTod(hex);
  if (c === hex || !/^rgb\(/.test(c)) return c;
  const v = c.slice(4, -1).split(',').map(Number), h = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${v.map((x, i) => Math.round(x * k + h[i] * (1 - k))).join(',')})`;
}

/** A good's box colours, cached: the good's colour toned down a little (painted steel), its shaded side and its ribs. */
function boxCols(g) {
  R.boxCols = R.boxCols || {};
  let c = R.boxCols[g];
  if (!c) {
    const base = mixColor(GOOD[g] ? GOOD[g].color : '#9aa0a8', '#6d6a64', 0.28);
    c = R.boxCols[g] = { body: base, side: mixColor(base, '#101216', 0.42), rib: mixColor(base, '#101216', 0.22), top: mixColor(base, '#ffffff', 0.16) };
  }
  return c;
}

/** The good in each box vehicle u has aboard (CONTAINER: whole boxes of one good, the last of each a part box), or null when its load is loose. */
function boxGoodsOf(u) {
  const k = typeof boxesAboard === 'function' ? boxesAboard(u) : 0;
  if (!k) return null;
  const out = [];
  for (const [g, n] of cargoList(u)) if (!isLiquid(g)) for (let i = boxesFor(n); i > 0; i--) out.push(g); // (a Tank Car's liquid is never boxed)
  out.length = Math.min(out.length, k);
  return out.length ? out : null;
}

/**
 * Boxes on a deck seen from above: `goods` (one a box) in a row of `slots` along the deck from `x0` (behind the centre,
 * along `ang`), `len` long and `wid` across. Each a steel box in its good's colour, ribbed across, doors at its back
 * end; plain blocks when small on screen.
 */
function drawBoxes(ctx, goods, sx, sy, ang, x0, len, wid, s, slots) {
  if (!goods || !goods.length) return;
  slots = Math.max(slots || goods.length, goods.length);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ang);
  const gap = Math.max(0.6, len * 0.03), bl = (len - gap * (slots - 1)) / slots, w = wid * 0.92, y = -w / 2, fine = s >= 22;
  for (let k = 0; k < goods.length; k++) {
    const c = boxCols(goods[k]), x = x0 + (slots - 1 - k) * (bl + gap); // (the first box at the front)
    ctx.fillStyle = yTodSoft('#15171c', 0.5); ctx.fillRect(x - 0.5, y - 0.5, bl + 1, w + 1);
    ctx.fillStyle = yTodSoft(c.body, 0.5); ctx.fillRect(x, y, bl, w);
    if (!fine) continue;
    ctx.fillStyle = yTodSoft(c.top, 0.5); ctx.fillRect(x, y, bl, w * 0.22); // (the roof's lit edge)
    ctx.fillStyle = yTodSoft(c.side, 0.5); ctx.fillRect(x, y + w * 0.82, bl, w * 0.18);
    ctx.fillStyle = yTodSoft(c.rib, 0.5);
    const n = Math.max(3, Math.round(bl / Math.max(2, s * 0.045)));
    for (let r = 1; r < n; r++) ctx.fillRect(x + (bl * r) / n - 0.4, y + w * 0.1, 0.8, w * 0.8);
    ctx.fillStyle = yTodSoft(c.side, 0.5); ctx.fillRect(x, y, Math.max(1, bl * 0.06), w); // (its doors, at the back)
  }
  ctx.restore();
}

/** Per frame: the yards a vehicle is handling boxes at now (building id → { load: loading or not, g: a good aboard }). */
function yardWork() {
  if (R.yw && R.ywAt === R.time && R.ywOf === S) return R.yw;
  const m = new Map();
  for (const u of S.bots) {
    const t = u.task;
    if (u.dead || !t || t.hT === undefined || !u.bx) continue;
    const id = t.hAt === 'src' ? t.src : t.dst, b = getE(id);
    if (b && yardOn(b)) m.set(id, { load: t.hAt === 'src', g: u.carry, n: u.bx, t: t.hT });
  }
  R.yw = m; R.ywAt = R.time; R.ywOf = S;
  return m;
}

/** What a yard's stack shows (cached a second): up to 8 boxes, as many as the store is full, in its goods' colours. */
function yardStack(b) {
  R.ystk = R.ystk && R.ystkOf === S ? R.ystk : new Map(); R.ystkOf = S;
  let v = R.ystk.get(b.id);
  if (v && R.time - v.at < 1) return v.g;
  const list = [];
  let tot = 0;
  for (const g in b.stock) if (b.stock[g] >= 1 && GOOD[g] && !isLiquid(g)) { list.push([g, b.stock[g]]); tot += b.stock[g]; }
  list.sort((a, c) => c[1] - a[1] || (a[0] < c[0] ? -1 : 1));
  const n = Math.min(8, Math.ceil(tot / (b.type === 'lander' ? 60 : 30))), g = [];
  for (let k = 0; k < n; k++) {
    // (each good its share of the boxes, the commonest first)
    let acc = 0;
    const want = ((k + 0.5) / n) * tot;
    for (const [gg, m] of list) { acc += m; if (acc >= want) { g.push(gg); break; } }
  }
  R.ystk.set(b.id, { at: R.time, g });
  return g;
}

/**
 * A container yard on a Depot, Rail Station or Command Base (CONTAINER; drawn in code until it has art: ART_GUIDE.md,
 * "Container yards"): a concrete pad at the front left of the building with a stack of boxes in its goods' colours
 * (more the fuller the store), and a yellow gantry crane over it whose boom reaches over the building, where vehicles
 * load. While one is handling boxes there the trolley runs out along the boom and back with a box under it, quick lifts
 * (out to the vehicle when loading, back to the stack when unloading); otherwise it waits over the stack. At night the
 * crane's lamps are lit. Still going up (its build time): the crane stands faded, without its boom's load.
 */
function drawYard(ctx, b, cx, cy, s) {
  const k = b.type === 'lander' ? 1.45 : 1, u = s * k, up = S.time >= (b.cyAt || 0);
  const X = (f) => cx + f * u, Y = (f) => cy + f * u, lw = Math.max(1, u * 0.025);
  const g0 = ctx.globalAlpha;
  // The pad and its stack: two rows of two, two high at most (back row first).
  ctx.globalAlpha = g0 * 0.82; ctx.fillStyle = yTod('#46484a');
  ctx.fillRect(X(-0.5), Y(0.2), 0.47 * u, 0.29 * u);
  ctx.globalAlpha = g0 * 0.7; ctx.fillStyle = yTod('#e8ce46'); // (the pad's painted edge)
  ctx.fillRect(X(-0.5), Y(0.47), 0.47 * u, Math.max(1, u * 0.02));
  ctx.globalAlpha = g0;
  const stack = yardStack(b), BL = 0.19, BD = 0.085, BH = 0.075;
  const box = (g, x, yb, tier) => { // (x: left edge, yb: its foot on the ground, in tiles of u)
    const c = boxCols(g), top = yb - BD - BH * (tier + 1);
    ctx.fillStyle = yTod('#15171c'); ctx.fillRect(X(x) - 0.5, Y(top) - 0.5, BL * u + 1, (BD + BH) * u + 1);
    ctx.fillStyle = yTod(c.top); ctx.fillRect(X(x), Y(top), BL * u, BD * u); // (its roof)
    ctx.fillStyle = yTod(c.body); ctx.fillRect(X(x), Y(top + BD), BL * u, BH * u); // (its side, facing us)
    if (u >= 26) { ctx.fillStyle = yTod(c.rib); for (let r = 1; r < 5; r++) ctx.fillRect(X(x + (BL * r) / 5) - 0.4, Y(top + BD) + 1, 0.8, BH * u - 2); }
  };
  const spots = [[-0.47, 0.34, 0], [-0.26, 0.34, 0], [-0.47, 0.465, 0], [-0.26, 0.465, 0], [-0.47, 0.34, 1], [-0.26, 0.34, 1], [-0.47, 0.465, 1], [-0.26, 0.465, 1]];
  const order = [0, 1, 4, 5, 2, 3, 6, 7]; // (back row first, so the front row hides its feet; tiers on top)
  for (const i of order) if (i < stack.length) box(stack[i], ...spots[i]);
  if (!up) ctx.globalAlpha = g0 * 0.45;
  // The gantry: legs either side of the stack, a beam across, and its boom on out over the building.
  const ground = 0.49, beam = 0.02, legs = [-0.5, -0.04], boomTo = 0.34, yel = '#e8b52a', yelD = '#8c6410';
  ctx.fillStyle = yTod(yelD);
  for (const x of legs) ctx.fillRect(X(x), Y(beam - 0.12), lw * 1.6, (ground - beam + 0.12) * u * 0.62); // (the back legs, short: further off)
  ctx.fillStyle = yTod(yel);
  for (const x of legs) ctx.fillRect(X(x) - lw * 0.4, Y(beam), lw * 2.2, (ground - beam) * u);
  ctx.fillStyle = yTod('#2a2c31'); for (const x of legs) ctx.fillRect(X(x) - lw, Y(ground) - lw, lw * 4, lw * 1.6); // (its wheel trucks)
  ctx.fillStyle = yTod(yelD); ctx.fillRect(X(-0.52), Y(beam - 0.12), (boomTo + 0.52) * u, lw * 1.8); // (the back girder)
  ctx.fillStyle = yTod(yel); ctx.fillRect(X(-0.52), Y(beam) - lw * 1.2, (boomTo + 0.52) * u, lw * 2.6); // (the front girder)
  if (u >= 26) { ctx.strokeStyle = yTod(yelD); ctx.lineWidth = Math.max(0.6, lw * 0.5); ctx.beginPath(); for (let x = -0.5; x < boomTo - 0.05; x += 0.08) { ctx.moveTo(X(x), Y(beam) + lw * 1.3); ctx.lineTo(X(x + 0.04), Y(beam - 0.12) + lw); ctx.lineTo(X(x + 0.08), Y(beam) + lw * 1.3); } ctx.stroke(); }
  ctx.fillStyle = yTod('#3a3d44'); ctx.fillRect(X(-0.5), Y(beam - 0.16), 0.1 * u, 0.06 * u); // (the cab and winch house)
  // The trolley: over the stack, or running out to the vehicle and back with a box.
  const w = up ? yardWork().get(b.id) : null, home = -0.26, out = boomTo - 0.08;
  let tx = home, drop = 0.06, carry = null;
  if (w) {
    const p = ((R.time + b.id * 0.37) * 1.25) % 1, ease = (f) => f * f * (3 - 2 * f);
    // (0–0.15 hoist at the start, 0.15–0.5 travel, 0.5–0.65 lower and let go, 0.65–1 back empty)
    const from = w.load ? home : out, to = w.load ? out : home;
    if (p < 0.15) { tx = from; drop = 0.06 + 0.12 * (1 - p / 0.15); carry = w.g; }
    else if (p < 0.5) { tx = from + (to - from) * ease((p - 0.15) / 0.35); drop = 0.06; carry = w.g; }
    else if (p < 0.65) { tx = to; drop = 0.06 + 0.12 * ((p - 0.5) / 0.15); carry = p < 0.6 ? w.g : null; }
    else { tx = to + (from - to) * ease((p - 0.65) / 0.35); drop = 0.06; }
  }
  ctx.fillStyle = yTod('#20232a'); ctx.fillRect(X(tx - 0.045), Y(beam - 0.035), 0.09 * u, 0.06 * u);
  ctx.strokeStyle = yTod('#1a1c20'); ctx.lineWidth = Math.max(0.6, lw * 0.4);
  ctx.beginPath(); ctx.moveTo(X(tx - 0.03), Y(beam + 0.02)); ctx.lineTo(X(tx - 0.03), Y(beam + drop)); ctx.moveTo(X(tx + 0.03), Y(beam + 0.02)); ctx.lineTo(X(tx + 0.03), Y(beam + drop)); ctx.stroke();
  if (carry) { const c = boxCols(carry); ctx.fillStyle = yTod('#15171c'); ctx.fillRect(X(tx - BL / 2) - 0.5, Y(beam + drop) - 0.5, BL * u + 1, (BD + BH) * u + 1); ctx.fillStyle = yTod(c.top); ctx.fillRect(X(tx - BL / 2), Y(beam + drop), BL * u, BD * u); ctx.fillStyle = yTod(c.body); ctx.fillRect(X(tx - BL / 2), Y(beam + drop + BD), BL * u, BH * u); }
  ctx.fillStyle = yTod('#3a3d44'); ctx.fillRect(X(tx - 0.06), Y(beam + drop) - lw * 0.6, 0.12 * u, lw * 1.2); // (the spreader)
  ctx.globalAlpha = g0;
  // Night: the lamps on the girder's ends and under the trolley.
  const night = TOD.active && TOD.state ? TOD.state.lights || 0 : 0;
  if (night > 0.02 && up && typeof fxGlow === 'function') {
    fxGlow(ctx, X(-0.5), Y(beam - 0.02), u * 0.1, '#ffc46b', night * 0.9);
    fxGlow(ctx, X(boomTo), Y(beam - 0.02), u * 0.1, '#ffc46b', night * 0.9);
    fxGlow(ctx, X(tx), Y(beam + 0.04), u * 0.09, '#fff1cf', night * 0.8);
    if (typeof fxGround === 'function') fxGround(ctx, X(-0.2), Y(0.36), u * 0.42, '#ffe2b0', night * 0.55);
  }
}

/** A small marker telling specialist bots apart when they share the worker's art. */
function drawBotBadge(ctx, type, x, y, s) {
  const r = Math.max(2.5, s * 0.075);
  ctx.fillStyle = '#14161d';
  ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, Math.PI * 2); ctx.fill();
  if (type === 'hauler') {
    ctx.fillStyle = '#f0a030';
    ctx.fillRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
  } else if (type === 'agribot') {
    ctx.fillStyle = '#6fd36a';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, -0.7, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#ffcf4a';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#14161d'; ctx.lineWidth = Math.max(1, r * 0.45);
    ctx.beginPath(); ctx.moveTo(x - r * 0.7, y + r * 0.7); ctx.lineTo(x + r * 0.7, y - r * 0.7); ctx.stroke();
  }
}

/* ------------------------------------------------------------------ territory */

function updateTerritoryLayer() {
  if (R.terrVer === S.territoryVer) return;
  R.terrVer = S.territoryVer;
  const img = R.terrCtx.createImageData(S.W, S.H);
  const cols = PLAYER_COLORS.map((c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
  for (let t = 0; t < S.W * S.H; t++) {
    const o = S.owner[t];
    if (o < 0) continue;
    img.data[t * 4] = cols[o][0]; img.data[t * 4 + 1] = cols[o][1]; img.data[t * 4 + 2] = cols[o][2];
    img.data[t * 4 + 3] = 34;
  }
  R.terrCtx.putImageData(img, 0, 0);
  const segs = [];
  for (let j = 0; j < S.H; j++) {
    for (let i = 0; i < S.W; i++) {
      const o = S.owner[j * S.W + i];
      if (o < 0) continue;
      // (On The Ring no border runs along an asteroid's rim: the space beside it is no one's, and the edge is plain to see.)
      const sp = R.void ? (u) => S.terrain[u] === T_CHASM : () => false, t0 = j * S.W + i;
      if (i + 1 >= S.W || (S.owner[t0 + 1] !== o && !sp(t0 + 1))) segs.push([o, i + 1, j, i + 1, j + 1]);
      if (i === 0 || (S.owner[t0 - 1] !== o && !sp(t0 - 1))) segs.push([o, i, j, i, j + 1]);
      if (j + 1 >= S.H || (S.owner[t0 + S.W] !== o && !sp(t0 + S.W))) segs.push([o, i, j + 1, i + 1, j + 1]);
      if (j === 0 || (S.owner[t0 - S.W] !== o && !sp(t0 - S.W))) segs.push([o, i, j, i + 1, j]);
    }
  }
  R.borders = segs;
}

/* ------------------------------------------------------------------ placement overlay */

function refreshOverlay(type) {
  const valid = new Uint8Array(S.W * S.H);
  // A Viaduct's near end is picked: light up the far ends it could reach instead.
  if (type === 'viaduct' && typeof UI !== 'undefined' && UI.ropeA) {
    const A = UI.ropeA;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = VIA_MIN; k <= VIA_MAX; k++) {
      const i = A.i + di * k, j = A.j + dj * k;
      if (inMap(i, j) && !viaductBlocked(ME, A.i, A.j, i, j)) valid[j * S.W + i] = 1;
    }
    R.overlay = { type, valid, at: R.time };
    return;
  }
  // The Maglev tool: your finished Terminals with a line to spare (a hub joins MAGLEV.hub) or a lost end to rebuild (the near end to tap first).
  if (type === 'maglev') {
    for (const b of S.buildings) if (!b.dead && b.owner === ME && BDEFS[b.type].magterm && b.built && (magSlots(b) < MAGLEV.hub || b.magMissing) && !magPending(b) && !b.magFrom) valid[tIdx(b.x, b.y)] = 1;
    R.overlay = { type, valid, at: R.time };
    return;
  }
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    const t = j * S.W + i;
    if ((S.owner[t] === ME || (S.owner[t] < 0 && inReach(ME, t))) && canPlace(ME, type, i, j, false, BDEFS[type] && BDEFS[type].long && typeof UI !== 'undefined' ? UI.mdAxis : undefined).ok) valid[t] = 1; // (cheap test first: most of the map is out of reach)
  }
  R.overlay = { type, valid, at: R.time };
}

/* ------------------------------------------------------------------ main draw */

/** Night pools fade when their source is lost, disabled or in a Murmur blackout. */
function buildingNightOn(b) {
  if (b.ent !== 'b' || !b.built || b.dead || murmurCutOn(b) || shorted(b) || murmurDarkAt(b.x, b.y)) return false;
  const def = BDEFS[b.type];
  if (def.mega && megaOut(b)) return false; // (a megastructure knocked out or offline: dark, but for its amber lamp)
  return !def.viaduct && !def.pylon && !def.ramp;
}
/** A structure's own lamps (Arrival City's, a Lift's, a Great Uplink's) are out: the Murmur cut its power, it's shorted, it stands in a blackout, or (a megastructure) it's knocked out or offline. */
function nightDark(b) { return !!b && (murmurCutOn(b) || shorted(b) || murmurDarkAt(b.x, b.y) || megaOut(b)); }
/** A megastructure knocked out or seized and not online yet (MEGA: megaDark in sim.js), for its looks. */
function megaOut(b) { return typeof megaDark === 'function' && megaDark(b); }

function drawCityGlow(ctx, ox, oy, z, items) {
  const night = gfx().night;
  if (!TOD.active || !(TOD.state.pools > 0.01) || !night) return;
  // The haze is soft, so it's built at an eighth of the screen's size (a quarter on Ultra) and laid over it in one draw (cheap).
  const k = night > 1 ? 1 / 4 : 1 / 8, w = Math.max(1, Math.ceil(R.w * k)), h = Math.max(1, Math.ceil(R.h * k));
  let buf = TOD.cityBuf;
  if (!buf) buf = TOD.cityBuf = document.createElement('canvas');
  if (buf.width !== w || buf.height !== h) { buf.width = w; buf.height = h; }
  const c = buf.getContext('2d');
  c.clearRect(0, 0, w, h);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = 0.085 * TOD.state.pools;
  // (and the blocks of it the glows reach, 4 px of it each: it's laid over the screen only there, blitMarked)
  const B = 4, bw = Math.ceil(w / B), bh = Math.ceil(h / B);
  const M = TOD.cityM && TOD.cityM.length === bw * bh ? TOD.cityM.fill(0) : (TOD.cityM = new Uint8Array(bw * bh));
  let any = false;
  const disc = (img, x, y, r) => {
    if (x + r < 0 || y + r < 0 || x - r > w || y - r > h) return;
    c.drawImage(img, x - r, y - r, r * 2, r * 2);
    markBlocks(M, bw, bh, B, x - r, y - r, x + r, y + r, 2);
    any = true;
  };
  for (const e of items) {
    if (!buildingNightOn(e) || BDEFS[e.type].wild || BDEFS[e.type].barrier) continue;
    const col = PLAYER_COLORS[e.owner];
    if (!col) continue;
    if (e.type === 'city') { // (Arrival City: the warmest light on the map, a soft glow round it seen from far off; dark while it's down)
      const on = !e.cDown && !e.cDry ? cityLightLevel(1) : 0;
      if (on > 0.01) { const m = bCentre(e), ga = c.globalAlpha; c.globalAlpha = ga * 2.2 * on; disc(glowDisc('#ffcf8a'), (ox + m.x * z) * k, (oy + m.y * z) * k, z * 8 * k); c.globalAlpha = ga; }
      continue;
    }
    const center = bCentre(e);
    disc(glowDisc(col), (ox + center.x * z) * k, (oy + center.y * z) * k, z * (e.type === 'lander' ? 4.2 : 3.0) * k);
  }
  if (!any) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  blitMarked(ctx, () => ctx.drawImage(buf, 0, 0, w / k, h / k), M, bw, bh, (i0, j0, i1, j1) => [i0 * B / k, j0 * B / k, i1 * B / k, j1 * B / k]);
  ctx.restore();
}

function render(dtReal) {
  R.time += dtReal;
  R.dt = dtReal;
  if (typeof cursorTick === 'function') cursorTick(R.canvas); // (the mouse cursor follows what's under it: js/cursor.js)
  const ctx = R.ctx, z = R.cam.z, began = performance.now(), fw = R.fw && R.fw.t0 ? R.fw : null;
  if (fw) { fw.other += began - fw.t0; fw.t0 = 0; } // (what the frame did before drawing, and below how long drawing took: see watchFrameRate)
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  // Nothing one frame's drawing left set carries into the next (a dash offset, round line ends, a text baseline).
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0; ctx.textBaseline = 'alphabetic';
  R.drawScale = R.dpr;
  ctx.fillStyle = '#120f14';
  ctx.fillRect(0, 0, R.w, R.h);
  if (!S || !R.map) return;
  seepFrame(); // (a pumped seep's puddle made again as its amount crosses a step: js/seep.js)
  flushDirtyTiles();
  updateTerritoryLayer();
  todFrame();

  let ox = R.w / 2 - R.cam.x * z, oy = R.h / 2 - R.cam.y * z;
  // Big blasts near the middle of the screen shake it for a moment (a nuclear blast hardest; see fxShake).
  // (Not when the device is set to reduce motion.)
  if (!(LESS_MOTION && LESS_MOTION.matches)) { const a = fxShake(ox, oy, z); if (a > 0.2) { ox += (Math.random() - 0.5) * a; oy += (Math.random() - 0.5) * a; } }
  const v0 = viewToWorld(0, 0), v1 = viewToWorld(R.w, R.h);
  const inView = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;

  if (R.orbital) { orbitalFrame(); orbitalSky(ctx, ox, oy, z); } else if (R.void) ringSpace(ctx, ox, oy, z); else drawOffMap(ctx, ox, oy, z); // (The Ring: space behind the asteroids; Orbital platforms: the high atmosphere)
  drawMapLayer(ctx, ox, oy, z);
  drawLavaFlow(ctx, ox, oy, z, v0, v1); // (living lava: the art moving, each body its own way, and the fumaroles on its banks: js/fx.js)
  if (typeof natureGround === 'function') natureGround(ctx, ox, oy, z, v0, v1); // (swaying plants, wind in the grass, wet ground, frost: js/nature.js)
  if (!R.terrOff) ctx.drawImage(R.terr, ox, oy, S.W * z, S.H * z);
  drawPipes(ctx, ox, oy, z, inView); // (graded with the ground at dusk and night)
  if (S.tun) drawTunnels(ctx, ox, oy, z); // the Murmur's tunnels (graded with the ground too)
  if (S.wildlife) drawFreshRidges(ctx, ox, oy, z, false); // (and a Sapper's fresh ridge, where the colony can see it)
  if (S.landmarks && S.landmarks.length && typeof lmGround === 'function') lmGround(ctx, ox, oy, z, inView); // (Glass Lake's ice, Silent Crater, Passenger Town's lawns, lit with the ground: js/landmarks.js)
  if (S.town && typeof townGround === 'function') townGround(ctx, ox, oy, z); // (the city map's streets and lots: js/city.js)
  if (S.walker && typeof walkerGround === 'function') walkerGround(ctx, ox, oy, z); // (the Walking Factory's yard and track: js/walker.js)
  if (S.dam && typeof damGround === 'function') damGround(ctx, ox, oy, z, v0, v1); // (The Dam: the flood, the lakebed: js/dam.js)
  if (S.fld && typeof t4Overlay === 'function') t4Overlay(ctx, ox, oy, z, v0, v1); // (a Sluice's flood, graded with the ground: js/terraform4.js)
  if (S.orb && typeof orbitalBridges === 'function') orbitalBridges(ctx, ox, oy, z, v0, v1); // (Orbital platforms: the drawbridges' leaves and lamps)
  if (R.void) { ctx.save(); ringClipLand(ctx, ox, oy, z); } // (The Ring: the day's light is on the asteroids only)
  if (typeof tfGround === 'function') tfGround(ctx, ox, oy, z, inView); // (the ground of Earthworks being dug and filled, fresh soil, track marks: js/terraform.js)
  if ((S.grove || S.wet) && typeof t2Ground === 'function') t2Ground(ctx, ox, oy, z, v0, v1); // (groves, sprinklers and their spray, graded with the ground: js/terraform2.js)
  if (S.caves && typeof mouthsFloor === 'function') mouthsFloor(ctx, ox, oy, z); // (Hollowgate: the cave mouths' scree and shadows, graded with the ground: js/mouths.js)
  if (S.cave) caveGrade(ctx, ox, oy, z); else todGradeGround(ctx, typeof natSkyFlat === 'function' && TOD.active ? natSkyFlat(ox, oy, z) : null); // (with the night sky's light folded in, js/nature.js) morning, evening and night light on the ground and its territory tint (buildings and bots have their own re-lit art)
  if (S.cave) { ctx.save(); caveClip(ctx, ox, oy, z, false); } // (Hollowgate: the sky's light, sunset and weather stay out of the caves)
  if (typeof duskGround === 'function') duskGround(ctx, ox, oy, z, v0, v1); // (sunset and sunrise over the ground: js/sunset.js)
  if (S.cave) ctx.restore();
  drawBreachLight(ctx, ox, oy, z); // (the Hollow: daylight down the breach shafts, on the ground graded for the night)
  drawLavaGlow(ctx, ox, oy, z, v0, v1);
  drawLavaLife(ctx, ox, oy, z, v0, v1); // (living lava: its molten glow, cracks, currents and bubbles, carried with its flow)
  drawBiomeGlow(ctx, ox, oy, z);
  if (typeof t4Marks === 'function' && (S.tremors || S.ewK || R.mode === 'terra' || S.buildings.some((b) => b.sap))) t4Marks(ctx, ox, oy, z, v0, v1); // (your saps' routes, the tremors you feel, the earthworks your warbots are shooting: js/terraform4.js)
  if (typeof t5Marks === 'function') t5Marks(ctx, ox, oy, z, v0, v1); // (stage 5: a Leveller's hill and the dust at its cut: js/terraform5.js)
  if ((S.seams || S.sbed) && typeof t3Marks === 'function') t3Marks(ctx, ox, oy, z, v0, v1); // (the found seams' survey marks and a drill's line to its seam: js/terraform3.js)
  drawReedLights(ctx, ox, oy, z, v0, v1); // (zoomed in, each Stalk's rings lit: js/reedcane.js)
  drawSeepShimmer(ctx, ox, oy, z, v0, v1); // (the slow shimmer in the oil seeps' sheen)
  if (S.tun) drawTunnelGlow(ctx, ox, oy, z, v0, v1);
  if (S.wildlife) drawFreshRidges(ctx, ox, oy, z, true);
  if (S.cave) { ctx.save(); caveClip(ctx, ox, oy, z, false); }
  if (typeof natureLight === 'function') natureLight(ctx, ox, oy, z, v0, v1); // (the Ring's light and the aurora, light on the water, wet roads at night: js/nature.js)
  if (S.cave) ctx.restore();
  drawWaterRipples(ctx, ox, oy, z, v0, v1);
  drawSeaLife(ctx, ox, oy, z, v0, v1);
  drawRoadGlow(ctx, ox, oy, z, v0, v1);
  drawRailPower(ctx, ox, oy, z, v0, v1); // (the track's power: its live rail, current, halo at night, trains' sparks)
  drawStreetLights(ctx, ox, oy, z, v0, v1);
  if (R.void) ctx.restore();
  if (S.caves && typeof mouthsUnder === 'function') mouthsUnder(ctx, ox, oy, z); // (the cave mouths' throats, the light through them and their cheeks of rock)

  // Territory borders
  ctx.lineWidth = Math.max(1.5, z * 0.07);
  ctx.setLineDash([z * 0.28, z * 0.18]);
  for (let p = 0; p < S.players.length && !R.terrOff; p++) {
    ctx.strokeStyle = PLAYER_COLORS[p];
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (const sg of R.borders) {
      if (sg[0] !== p) continue;
      ctx.moveTo(ox + sg[1] * z, oy + sg[2] * z);
      ctx.lineTo(ox + sg[3] * z, oy + sg[4] * z);
    }
    ctx.stroke();
    // At dusk and night the border glows: a soft, wider line of light under the dashes.
    if (TOD.active && TOD.state.lights > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.setLineDash([]);
      ctx.globalAlpha = 0.22 * TOD.state.lights; ctx.lineWidth = Math.max(3, z * 0.22); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  drawBridgeRigging(ctx, ox, oy, z, inView);
  drawViaducts(ctx, ox, oy, z);
  drawMaglevShadows(ctx, ox, oy, z); // (the Maglev guideways' shadows, on the ground)
  drawCrossingGates(ctx, ox, oy, z, inView);
  drawRailSignals(ctx, ox, oy, z, inView);
  drawPipeRings(ctx, ox, oy, z, inView);

  // Placement overlay
  if (R.mode === 'place' && R.overlay) {
    if (R.time - R.overlay.at > 1.5) refreshOverlay(R.overlay.type);
    ctx.fillStyle = 'rgba(160,255,190,0.22)';
    for (let t = 0; t < S.W * S.H; t++) {
      if (!R.overlay.valid[t]) continue;
      const i = t % S.W, j = (t / S.W) | 0;
      if (!inView(i, j, 1)) continue;
      ctx.fillRect(ox + i * z + z * 0.12, oy + j * z + z * 0.12, z * 0.76, z * 0.76);
    }
  }
  if (R.mode === 'road') {
    const lightsMode = typeof UI !== 'undefined' && UI.roadMode === 'lights';
    const rampMode = typeof UI !== 'undefined' && UI.roadMode === 'ramp';
    const paveMode = typeof UI !== 'undefined' && UI.roadMode === 'pave';
    // Paths → Signals: each section of track tinted a colour of its own (one train to a section: railBlocks).
    if (typeof UI !== 'undefined' && UI.roadMode === 'signal' && S.rail && typeof railBlocks === 'function') {
      const B = railBlocks();
      for (const t of B.tiles) {
        const i = t % S.W, j = (t / S.W) | 0;
        if (!inView(i, j, 1)) continue;
        const b = B.blk[t], hue = (b * 137.5) % 360;
        ctx.fillStyle = B.junc[t] ? 'rgba(255,255,255,0.28)' : `hsla(${hue.toFixed(0)},85%,60%,0.32)`;
        ctx.fillRect(ox + i * z + z * 0.08, oy + j * z + z * 0.08, z * 0.84, z * 0.84);
      }
    }
    if (rampMode) {
      // Where a Ramp can go: the foot or top of a one-level cliff (refreshed every couple of seconds).
      if (!R.overlay || R.overlay.type !== 'ramp' || R.time - R.overlay.at > 2) refreshOverlay('ramp');
      ctx.fillStyle = 'rgba(160,255,190,0.22)';
      ctx.strokeStyle = 'rgba(160,255,190,0.7)';
      ctx.lineWidth = 1.5;
      for (let t = 0; t < S.W * S.H; t++) {
        if (!R.overlay.valid[t]) continue;
        const i = t % S.W, j = (t / S.W) | 0;
        if (!inView(i, j, 1)) continue;
        ctx.fillRect(ox + i * z + z * 0.12, oy + j * z + z * 0.12, z * 0.76, z * 0.76);
        ctx.strokeRect(ox + i * z + z * 0.12, oy + j * z + z * 0.12, z * 0.76, z * 0.76);
      }
    } else if (R.overlay && R.overlay.type === 'ramp') R.overlay = null;
    ctx.lineWidth = 1;
    const net = roadNet();
    // Where a road could go. canRoad looks through the buildings, so asking it of every tile in view every frame
    // cost more than drawing the rest of the frame: the answers are kept, a thirtieth of them asked again each
    // frame (none is ever more than half a second old), and the outlines of each colour are stroked together.
    let C = R.roadable;
    if (!C || C.of !== S || C.ok.length !== S.W * S.H) C = R.roadable = { of: S, ok: new Uint8Array(S.W * S.H), n: 0, at: 0 };
    if (R.time - C.at > 1) C.ok.fill(0);
    C.at = R.time; C.n = (C.n + 1) % 30;
    const outline = [[], [], []];
    for (let t = 0; t < S.W * S.H; t++) {
      const i = t % S.W, j = (t / S.W) | 0;
      if (!inView(i, j, 1)) continue;
      if (lightsMode) {
        // Junctions that can take a light.
        if (!net.junc[t] || wayOwner(t) !== ME || S.lights[t]) continue;
        ctx.strokeStyle = 'rgba(125,255,160,0.9)';
        ctx.lineWidth = 2;
        ctx.setLineDash([z * 0.12, z * 0.08]);
        ctx.strokeRect(ox + i * z + 2, oy + j * z + 2, z - 4, z - 4);
        ctx.setLineDash([]);
        continue;
      }
      if (paveMode || S.road[t]) continue;
      if (!C.ok[t] || t % 30 === C.n) C.ok[t] = canRoad(ME, i, j) ? 2 : 1;
      if (C.ok[t] !== 2) continue;
      // (A road dragged over water becomes a bridge, and through rock a tunnel.)
      outline[crossTile(t) ? 0 : roadClears(t) ? 1 : 2].push(i, j);
    }
    for (let k = 0; k < 3; k++) {
      if (!outline[k].length) continue;
      ctx.strokeStyle = k === 0 ? 'rgba(140,215,255,0.5)' : k === 1 ? 'rgba(255,170,90,0.28)' : 'rgba(255,240,200,0.18)';
      ctx.beginPath();
      for (let n = 0; n < outline[k].length; n += 2) ctx.rect(ox + outline[k][n] * z + 1.5, oy + outline[k][n + 1] * z + 1.5, z - 3, z - 3);
      ctx.stroke();
    }
  }
  drawScorch(ctx, ox, oy, z);
  if (typeof drawRadGround === 'function') drawRadGround(ctx, ox, oy, z, v0, v1); // (radiation zones: dead grass, the haze, the edge: js/radfx.js)
  drawDecals(ctx, ox, oy, z, inView);
  drawCuts(ctx, ox, oy, z); // (the Lance of Corvane's trenches, glowing as they cool)
  drawSunderGround(ctx, ox, oy, z, v0, v1); // (the Sundering Ray: its ripples, cracks, cracked roads and the Quake's ring)
  drawLiftLines(ctx, ox, oy, z); // (the Orbital Lifts' shadows along their fall lines, and fresh cable sparking)
  drawScarPuddles(ctx, ox, oy, z, v0, v1); // (rain in the battlefield's craters: War scars)
  if (typeof drawRemains === 'function') drawRemains(ctx, ox, oy, z, inView); // (what fights leave behind, overgrowing: js/ambient.js)
  if (typeof drawWarGround === 'function') drawWarGround(ctx, ox, oy, z, v0, v1); // (shockwaves and fires creeping over scorched grass: js/warfx.js)
  drawCalmGround(ctx, ox, oy, z, inView);
  if (typeof faunaGround === 'function') faunaGround(ctx, ox, oy, z, v0, v1); // the wildlife on the ground and in the trees (looks only: js/wildlife.js)
  drawPlans(ctx, ox, oy, z, inView);
  if (typeof UI !== 'undefined') {
    const selB = getE(R.selected);
    if ((R.mode === 'road' && (UI.roadMode === 'pave' || UI.roadMode === 'express')) || (selB && selB.type === 'roadworks' && selB.owner === ME) || UI.sheetKind === 'road') drawPaveMarks(ctx, ox, oy, z, inView);
  }
  if (R.mode === 'road') { drawDraft(ctx, ox, oy, z, inView); drawRouteGhost(ctx, ox, oy, z); }
  else if (typeof UI !== 'undefined' && UI.planKept) drawDraft(ctx, ox, oy, z, inView); // (a Paths plan, kept while a Viaduct or Ropeway is placed)
  if (R.mode === 'terra' && typeof tfDrawPlan === 'function') tfDrawPlan(ctx, ox, oy, z, inView); // (a Terraform plan: js/terraform.js)
  drawLights(ctx, ox, oy, z, inView);
  drawOverpassShadows(ctx, ox, oy, z, inView);
  if (R.traffic && R.mode === 'road') drawTraffic(ctx, ox, oy, z, inView);
  if (R.railMap && R.mode === 'road') drawRailNet(ctx, ox, oy, z, inView);
  if (typeof UI !== 'undefined' && UI.inGame) sampleGoodsFlow(); // (always, so the map has the last minute when it's turned on)
  if (R.goodsMap && R.mode === 'road') drawGoodsFlow(ctx, ox, oy, z, v0, v1);
  if (typeof ecMapOn === 'function' && ecMapOn()) ecDrawFlow(ctx, ox, oy, z, v0, v1); // (the Economy panel open: the goods on the move, js/economy.js)
  if (typeof RT !== 'undefined' && RT.on) routesGround(ctx, ox, oy, z); // (Terrain routes, Shift+R: the walkable ground, cliffs, ramps and gates, js/routes.js)
  if (R.routePreview) {
    // The road a building's "Lay road" button would pave.
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(1.5, z * 0.06);
    ctx.setLineDash([z * 0.14, z * 0.1]);
    ctx.lineDashOffset = -R.time * z * 0.4;
    for (const t of R.routePreview) {
      const i = t % S.W, j = (t / S.W) | 0;
      ctx.fillStyle = roadClears(t) ? 'rgba(255,140,80,0.25)' : 'rgba(255,209,102,0.18)';
      ctx.fillRect(ox + i * z + z * 0.1, oy + j * z + z * 0.1, z * 0.8, z * 0.8);
      ctx.strokeRect(ox + i * z + z * 0.1, oy + j * z + z * 0.1, z * 0.8, z * 0.8);
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }

  drawRunways(ctx, ox, oy, z, inView);
  // Selection rings drawn under buildings
  const sel = getE(R.selected);
  if (R.mode === 'aim') drawAim(ctx, ox, oy, z);
  else if (R.mode === 'land') drawLandingPick(ctx, ox, oy, z);
  else if (R.mode === 'airdrop') drawAirdropPick(ctx, ox, oy, z);
  else if (R.mode === 'strike' && UI.strikeKind === 'napalm') drawNapalmPick(ctx, ox, oy, z);
  else if (R.mode === 'scorch') drawScorchPick(ctx, ox, oy, z);
  else if (sel) drawRanges(ctx, sel.type, sel.x, sel.y, ox, oy, z, sel.owner);
  if (R.ghost) drawRanges(ctx, R.ghost.type, R.ghost.x, R.ghost.y, ox, oy, z, 0);
  if (typeof drawReach === 'function' && R.clean < 2) drawReach(ctx, ox, oy, z); // (a defence or armed robot hovered, the army picked: js/polish.js)

  // Buildings and bots, sorted by y so lower things overlap upper ones.
  const items = [];
  for (const b of S.buildings) if (!b.dead && inView(b.x, b.y, BDEFS[b.type].foot ? 5 : 2)) items.push(b);
  for (const u of S.bots) if (!u.dead && !u.inside && !(u.ride >= 0) && !u.dropping && !u.sapT && !(BOTS[u.type].air && u.flight) && !BOTS[u.type].magpod && inView(u.x, u.y, 1)) items.push(u); // (Maglev pods ride their guideway: drawMaglevs)
  // Planes parked at an Airfield: one waits at the head of the runway, lined up to roll; the rest are in the
  // hangar (a tag on the Airfield says how many). Nothing parks off the runway, on ground other things use.
  const hangarTags = [];
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type].airfield || !b.built || !inView(b.x, b.y, 3)) continue;
    let lead = null, n = 0;
    for (const pl of S.bots) {
      if (pl.dead || pl.inside !== b.id || !BOTS[pl.type].air || BOTS[pl.type].airship) continue; // (an Airship waiting for a line is in no hangar spot)
      n++;
      if (!lead || pl.id < lead.id) lead = pl;
    }
    if (!lead) continue;
    const E = runwayEnds(b), f = Math.atan2(E.dy, E.dx);
    items.push({ ...lead, ent: 'u', parked: true, x: E.x0, y: E.y0, face: f, rface: f, path: null, vel: 0 });
    if (n > 1) hangarTags.push({ b, n: n - 1 });
  }
  // Troop Carriers parked in a Barracks' bay: side by side across its front, nose out, drawn small.
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type].barracks || !b.built || !inView(b.x, b.y, 2)) continue;
    let k = 0;
    for (const c of S.bots) if (!c.dead && c.inside === b.id && BOTS[c.type].troop && k < TROOP.bay) { items.push({ ...c, ent: 'u', parked: true, x: b.x + 0.25 + 0.25 * k++, y: b.y + 0.78, face: Math.PI / 2, rface: Math.PI / 2, path: null, vel: 0, drive: 0 }); }
  }
  // A ship tied up at a Port is drawn at its dock, along the shore (one a Port).
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type].port || !b.built || !inView(b.x, b.y, 3)) continue;
    const sh = S.bots.find((u) => !u.dead && u.inside === b.id && BOTS[u.type].sea);
    const dock = sh && portDocks(b.x, b.y)[0];
    if (dock === undefined || dock === null || !sh) continue;
    const dx = (dock % S.W) - b.x, dy = ((dock / S.W) | 0) - b.y;
    { const face = Math.atan2(dx, -dy); items.push({ ...sh, ent: 'u', docked: true, x: b.x + 0.5 + dx * 1.05, y: b.y + 0.5 + dy * 1.05, face, rface: face, path: null, vel: 0 }); }
  }
  if (artFor('streetlamp-road', 0)) for (const l of streetLamps(v0, v1)) items.push(l); // posts stand among buildings and bots
  for (const g of expressGantries(v0, v1)) items.push(g); // (sign gantries over Express pairs)
  if (S.posts) for (const p of S.posts) if (inView(p.x, p.y, 2)) items.push({ ent: 'post', x: p.x, y: p.y + 0.5, post: p });
  if (S.uplinks) for (const u of S.uplinks) if (!u.arb && inView(u.x, u.y, 3)) items.push({ ent: 'uplink', x: u.x, y: u.y + 0.5, up: u }); // (The Graveyard's Uplink is the Arbiter: drawn as it, below)
  if (S.grave) { const C = S.grave.core; if (inView((C.x0 + C.x1 + 1) / 2, (C.y0 + C.y1 + 1) / 2, 5)) items.push({ ent: 'arb', x: (C.x0 + C.x1 + 1) / 2, y: C.y1 + 0.5 }); } // (The Graveyard: the Arbiter's relay)
  if (S.orb) for (const b of S.orb.bx) if (inView(b.x, b.y, 3)) items.push({ ent: 'obox', x: b.x, y: b.y + 0.5, bx: b }); // (Orbital platforms: a bridge's control box)
  if (S.hollow) for (const t of S.hollow.pillars) { const i = t % S.W, j = (t / S.W) | 0; if (inView(i, j, 3)) items.push({ ent: 'pillar', x: i, y: j + 0.5 }); }
  if (typeof radRuinItems === 'function') radRuinItems(items, inView); // (breached Reactors' ruins: js/radfx.js)
  if (S.landmarks && S.landmarks.length && typeof lmItems === 'function') lmItems(items, inView); // (a Contingency battle's landmark: js/landmarks.js)
  if (S.town && typeof townItems === 'function') townItems(items, inView); // (the city map's buildings: js/city.js)
  if (S.walker && typeof walkerItems === 'function') walkerItems(items, inView); // (the Walking Factory's stacks and crane: js/walker.js)
  if (S.dam && typeof damItems === 'function') damItems(items, inView); // (The Dam's walls: js/dam.js)
  if (S.mur && S.mur.husks) harrowDyingItems(items, inView); // (a Harrow dying, still on its feet: drawHarrowDying)
  // Overpass decks stand among the bots: the east-west road is up on the deck, so a bot driving along it is drawn on
  // top, and one driving north or south under it (in the deck's tile) goes below.
  let under = null;
  if (anyOverpass()) {
    under = new Map();
    for (const k in S.over) { const t = +k, i = t % S.W, j = (t / S.W) | 0; if (inView(i, j, 2)) items.push({ ent: 'deck', t, x: i + 0.5, y: j + 0.45 }); }
    for (const e of items) {
      if (e.ent !== 'u' || BOTS[e.type].air) continue;
      const i = Math.floor(e.x), j = Math.floor(e.y);
      if (inMap(i, j) && S.over[tIdx(i, j)] && Math.abs(dsin(e.face || 0)) > Math.abs(dcos(e.face || 0)) && e.y > j + 0.4) under.set(e, j + 0.4);
    }
  }
  const sortY = (a) => (a.ent === 'b' ? a.y + (BDEFS[a.type].foot ? BDEFS[a.type].foot - 0.5 : 0.5) : under && under.has(a) ? under.get(a) : a.y); // (a megastructure: by its square's bottom row)
  items.sort((a, b) => sortY(a) - sortY(b));
  // At dusk and night, every finished building's lights spill onto the ground round its pad.
  // Walls glow a little along their live rail, Gates more; Pulse Turrets sweep searchlights.
  if (TOD.active && TOD.state.pools > 0.01) {
    drawCityGlow(ctx, ox, oy, z, items);
    // (All of it light added to the ground, so the pools go down together: one change of blending for the lot.)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= TOD.state.pools;
    const pool = (x, y, zz, color) => { const img = lightPool(color), s = zz * 2.2; if (img) ctx.drawImage(img, x - s / 2, y - s / 2, s, s); };
    for (const e of items) {
      if (e.ent === 'post') { pool(ox + (e.post.x + 0.5) * z, oy + (e.post.y + 0.5) * z, z * 1.4, '#ffd27a'); continue; }
      if (e.ent === 'uplink') { pool(ox + (e.up.x + 0.5) * z, oy + (e.up.y + 0.5) * z, z * 1.5, e.up.owner >= 0 ? PLAYER_COLORS[e.up.owner] : '#dfefff'); continue; }
      if (e.ent === 'arb') { const C = S.grave.core, h = arbHolder(); pool(ox + ((C.x0 + C.x1 + 1) / 2) * z, oy + ((C.y0 + C.y1 + 1) / 2) * z, z * 3, h >= 0 ? PLAYER_COLORS[h] : '#ffc860'); continue; }
      if (e.ent === 'obox') { pool(ox + (e.bx.x + 0.5) * z, oy + (e.bx.y + 0.5) * z, z * 1.1, e.bx.owner >= 0 ? PLAYER_COLORS[e.bx.owner] : '#dfefff'); continue; }
      if (e.ent === 'harrowdie') { const g0 = ctx.globalAlpha, age = S.time - e.h.t; ctx.globalAlpha = g0 * (hash2(Math.floor(age * 24), Math.round(e.x * 13), 5) > 0.4 ? 0.9 : 0.25) * clamp(1.2 - age / HARROW_DEATH.thud, 0.3, 1); pool(ox + e.x * z, oy + e.y * z, z * MURMUR_LOOK.harrow.light, '#a46cff'); ctx.globalAlpha = g0; continue; } // (its light stuttering as it dies)
      if (e.ent === 'gantry') {
        for (const lane of [0, 1]) {
          const on = gantryLamp(e, lane);
          if (on <= 0.02) continue;
          const x = e.i + 0.5 + (e.ew ? 0 : lane), y = e.j + 0.5 + (e.ew ? lane : 0);
          const startAlpha = ctx.globalAlpha;
          ctx.globalAlpha = startAlpha * on * 0.28;
          pool(ox + x * z, oy + y * z, z * 0.55, '#fff0c5');
          ctx.globalAlpha = startAlpha;
        }
        continue;
      }
      if (!buildingNightOn(e)) continue;
      const def = BDEFS[e.type], pc = bCentre(e);
      const size = def.foot ? def.foot * 1.05 : def.long ? 1.55 : e.type === 'lander' ? 1.7 : e.type === 'wall' ? 0.45 : e.type === 'gate' ? 0.8 : 1.2;
      // (a Leech drinking from it: its lights dim; so do a colony's while its Lance charges, flickering)
      let dim = S.wildlife ? drunkLight(pc.x, pc.y) : 1;
      if (e.owner >= 0 && lanceDim(e.owner) && e.type !== 'lance') dim *= 0.3 + 0.12 * Math.sin(R.time * 23 + e.id) + 0.08 * Math.sin(R.time * 7.3 + e.id * 3);
      if (dim < 1) ctx.globalAlpha *= dim;
      if (e.type === 'lift') { const c4 = [[0.2, 0.2], [2.8, 0.2], [0.2, 2.8], [2.8, 2.8]]; const ga0 = ctx.globalAlpha; ctx.globalAlpha = ga0 * 0.55; for (const [a, c] of c4) pool(ox + (e.x + a) * z, oy + (e.y + c) * z, z * 1.1, '#f4f8ff'); pool(ox + pc.x * z, oy + pc.y * z, z * 1.8, PLAYER_COLORS[e.owner] || '#ffd9a0'); ctx.globalAlpha = ga0; if (dim < 1) ctx.globalAlpha /= dim; continue; } // (the Orbital Lift: white floodlights at its pad's corners, its owner's glow under the cable)
      if (e.type === 'atmos' && e.built) { const ga0 = ctx.globalAlpha, M = ATMOS_MARKS; ctx.globalAlpha = ga0 * 0.55; pool(ox + pc.x * z, oy + (pc.y + 0.6) * z, z * 2.8, '#f4f8ff'); if (e.working || (e.aeStage || 0) >= 2) { ctx.globalAlpha = ga0 * 0.5; pool(ox + (pc.x + M.throat[0]) * z, oy + (pc.y + M.throat[1] + 0.8) * z, z * 2.4, '#8fe8ff'); } ctx.globalAlpha = ga0; if (dim < 1) ctx.globalAlpha /= dim; continue; } // (the Atmosphere Engine: its floods, and the plume's cyan from its throat)
      if (e.type === 'deepcore' && e.built) { const ga0 = ctx.globalAlpha, M = DEEP_MARKS, gk = deepGlow(e.dcStage || 1); ctx.globalAlpha = ga0 * 0.5; pool(ox + pc.x * z, oy + (pc.y - 0.3) * z, z * 2.2, '#f4f8ff'); if (gk > 0) { ctx.globalAlpha = ga0 * gk; pool(ox + (pc.x + M.shaft[0]) * z, oy + (pc.y + M.shaft[1]) * z, z * 1.8, '#a46cff'); } ctx.globalAlpha = ga0; if (dim < 1) ctx.globalAlpha /= dim; continue; } // (the Deep Core: its floods, and the violet of its shaft as deep as it is)
      if (e.type === 'city') { if (!e.cDown && !e.cDry) { const k = cityLightLevel(0); if (k > 0.01) { ctx.globalAlpha *= k; pool(ox + pc.x * z, oy + pc.y * z, z * 5.4, '#ffd9a0'); ctx.globalAlpha /= k; } } if (dim < 1) ctx.globalAlpha /= dim; continue; } // (Arrival City: its own warm light, as its lamps come on; dark while it's down)
      pool(ox + pc.x * z, oy + pc.y * z, z * size, BDEFS[e.type].wild ? '#a46cff' : (e.type === 'lance' && e.lOn) || (e.type === 'sunder' && e.sOn) ? '#ff8a3a' : e.type === 'dome' && e.dUp ? '#7cc4ff' : PLAYER_COLORS[e.owner] || '#ffd9a0');
      if (dim < 1) ctx.globalAlpha /= dim;
    }
    drawMurmurLights(ctx, ox, oy, z, items); // (the Murmur's own, violet, as bright as they're charged)
    if (S.landmarks && S.landmarks.length && typeof lmLights === 'function') lmLights(pool, ox, oy, z, inView); // (the landmarks' own: js/landmarks.js)
    if (S.town && typeof townLights === 'function') townLights(pool, ox, oy, z, inView); // (the city map's: js/city.js)
    if (S.walker && typeof walkerLights === 'function') walkerLights(pool, ox, oy, z); // (the Walking Factory's lamps: js/walker.js)
    if (gfx().night > 1) drawUnitLights(ctx, ox, oy, z, items.filter((e) => e.ent === 'u' && !BOTS[e.type].sea)); // (Graphics on Ultra: robots carry lights too)
    ctx.restore();
    for (const e of items) if ((e.type === 'turret' || e.type === 'minigun') && buildingNightOn(e) && !e.paused) drawSearchlight(ctx, e, ox, oy, z);
  }
  if (typeof duskCastShadows === 'function') duskCastShadows(ctx, ox, oy, z, items); // (the low sun's long shadows: js/sunset.js)
  if (S.walker && typeof walkerBody === 'function') walkerBody(ctx, ox, oy, z); // (the Walking Factory's legs and deck, under the robots aboard: js/walker.js)
  for (const e of items) {
    if (e.ent === 'lamp') { drawStreetLamp(ctx, e, ox, oy, z); continue; }
    if (e.ent === 'gantry') { drawGantry(ctx, e, ox, oy, z); continue; }
    if (e.ent === 'pillar') { drawPillar(ctx, ox + (e.x + 0.5) * z, oy + e.y * z, z, e.x, e.y); continue; }
    if (e.ent === 'harrowdie') { drawHarrowDying(ctx, e.h, ox, oy, z); continue; }
    if (e.ent === 'lm') { lmDraw(ctx, e, ox, oy, z); continue; }
    if (e.ent === 'town') { townDraw(ctx, e, ox, oy, z); continue; }
    if (e.ent === 'walker') { walkerDraw(ctx, e, ox, oy, z); continue; }
    if (e.ent === 'dam') { damDraw(ctx, e, ox, oy, z); continue; }
    if (e.ent === 'ruin') { drawRadRuin(ctx, e, ox, oy, z); continue; }
    if (e.ent === 'deck') { drawOverpassDeck(ctx, ox, oy, z, e.t); continue; }
    if (e.ent === 'post') { drawTradePost(ctx, ox + (e.post.x + 0.5) * z, oy + (e.post.y + 0.5) * z, z, e.post); continue; }
    if (e.ent === 'uplink') { drawUplink(ctx, ox + (e.up.x + 0.5) * z, oy + (e.up.y + 0.5) * z, z, e.up); continue; }
    if (e.ent === 'arb') { const C = S.grave.core; drawArb(ctx, ox + ((C.x0 + C.x1 + 1) / 2) * z, oy + ((C.y0 + C.y1 + 1) / 2) * z, z); continue; }
    if (e.ent === 'obox') { drawOrbBox(ctx, ox + (e.bx.x + 0.5) * z, oy + (e.bx.y + 0.5) * z, z, e.bx); continue; }
    if (e.ent === 'b') {
      const c0 = BDEFS[e.type].long || BDEFS[e.type].foot ? bCentre(e) : null; // (a Mass Driver: drawn over the middle of its two tiles; a megastructure, of its square)
      const cx = ox + (c0 ? c0.x : e.x + 0.5) * z, cy = oy + (c0 ? c0.y : e.y + 0.5) * z;
      drawBuilding(ctx, e.type, cx, cy, z, e.owner, e);
      if (e.cy && e.built) drawYard(ctx, e, cx, cy, z); // (a container yard: CONTAINER)
      if (e.built && BDEFS[e.type].mdriver) drawMassDriverLamps(ctx, e, cx, cy, z); // (a Catcher never fires: its arms swinging in are its art, catcher-closed)
      if (buildingNightOn(e)) drawStructureMarkers(ctx, e, cx, cy, z);
      if (e.built && (e.mDown || e.mOff) && BDEFS[e.type].mega && R.clean < 2) drawMegaDark(ctx, e, cx, cy, z); // (knocked out: its seize ring; offline: a dark veil)
      if (e.type === 'lander' && R.clean < 2 && fallenBaseOf(e) >= 0) drawFallenBase(ctx, e, cx, cy, z); // (a fallen ally's: its retake ring, FALLEN)
      buildingSmoke(e);
      const def = BDEFS[e.type];
      if (e.built) { const w = z * 0.8 * (def.foot || 1); hpBar(ctx, e.id, e.armor < def.armor - 0.05 ? e.armor / def.armor : 1, cx - w / 2, cy - z * 0.62 * (def.foot || 1), w, Math.max(3, z * 0.08)); }
      const mine = e.owner === ME && !R.clean;
      if (mine) drawBadge(ctx, e, cx - z * 0.32, cy - z * 0.32, z);
      if (mine && (e.uf || (e.underFire && S.players[ME].uf))) drawUfMark(ctx, cx + z * 0.32, cy - z * 0.32, z); // (Work under fire: braveB)
      if (mine && S.players[ME].rallyPost === e.id) drawRallyMark(ctx, cx + z * 0.34, cy - z * 0.5, z);
      if (mine && e.unlinked) drawNoRoad(ctx, cx + z * 0.32, cy + z * 0.3, z);
      if (mine && (e.depleted || (e.type === 'pump' && pumpDry(e)))) drawDryOil(ctx, cx, cy - z * 0.55, z, e);
      if (e.cut && R.clean < 2) drawCutOff(ctx, cx, cy, z);
      if (e.paused && R.clean < 2) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.beginPath(); ctx.arc(cx + z * 0.3, cy - z * 0.3, z * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(cx + z * 0.25, cy - z * 0.38, z * 0.035, z * 0.16);
        ctx.fillRect(cx + z * 0.32, cy - z * 0.38, z * 0.035, z * 0.16);
      }
    } else {
      // Bots swing round to a new heading instead of snapping to it (long trucks turn slower).
      const turn = (BOTS[e.type].sea ? 2.5 : BOTS[e.type].air ? 3 : BOTS[e.type].truck ? 5 : BOTS[e.type].behemoth ? MURMUR_LOOK.harrow.turn : 11) * Math.min(0.1, R.dt || 0) * ((typeof UI !== 'undefined' && UI.speed) || 1);
      const want = e.face || 0, onRail = !!BOTS[e.type].rail;
      // (A train turns with its track instead: drawFreightTrain, railGlide.)
      e.rface = e.rface === undefined || onRail ? want : e.rface + clamp(wrapAngle(want - e.rface), -turn, turn);
      // Off-road bots spread out a little; on roads they drive in lanes (keep right on two-way roads). A train keeps to
      // the middle of its track, level crossings too.
      let jx = onRail ? 0 : (hash2(e.id, 1, 9) - 0.5) * 0.25, jy = onRail ? 0 : (hash2(e.id, 2, 9) - 0.5) * 0.25;
      const rt = onRail ? 0 : S.road[tIdx(Math.floor(e.x), Math.floor(e.y))];
      if (rt && e.path) {
        const lane = rt === 1 ? LANE_OFFSET : 0;
        jx = -Math.sin(e.rface) * lane; jy = Math.cos(e.rface) * lane;
      }
      // Working bots act out their job (building, paving, gathering): a pose, plus effects under and over them.
      const pose = workPose(e);
      if (pose) {
        if (pose.jit !== undefined) { jx *= pose.jit; jy *= pose.jit; } // (a gatherer stands just where it works)
        jx += pose.dx; jy += pose.dy;
        drawWorkUnder(ctx, e, pose, ox, oy, z);
      }
      if (e.owner === ME && !R.clean && S.groups && z >= 18) { const g = groupOf(e.id); if (g) drawGroupTag(ctx, ox + (e.x + jx) * z + z * 0.28, oy + (e.y + jy) * z - z * 0.34, z, g); }
      // (its Army Group's badge, on the other side: its number in the group's colour)
      if (e.owner === ME && !R.clean && e.grp && z >= 18) { const ag = agById(e.grp); if (ag) drawGroupTag(ctx, ox + (e.x + jx) * z - z * 0.28, oy + (e.y + jy) * z - z * 0.34, z, ag.n, AGROUP.colors[ag.n - 1]); }
      // Your Howitzers, zoomed out: a marker over each, so they don't get lost among the trucks.
      if (e.owner === ME && !R.clean && BOTS[e.type].siege && z < 30) drawUnitMarker(ctx, ox + (e.x + jx) * z, oy + (e.y + jy) * z - Math.max(10, z * 0.5), Math.max(5, z * 0.22), PLAYER_COLORS[ME]);
      if (typeof UI !== 'undefined' && UI.selSet && UI.selSet.has(e.id)) {
        // Selected (desktop): a green ring on the ground under it.
        ctx.strokeStyle = 'rgba(125,255,160,0.95)';
        ctx.lineWidth = Math.max(1.5, z * 0.045);
        ctx.beginPath(); ctx.ellipse(ox + (e.x + jx) * z, oy + (e.y + jy) * z + z * 0.06, z * 0.3, z * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
      }
      const face = e.face;
      e.face = pose && pose.face !== undefined ? pose.face : e.rface; // draw with the smoothed heading
      // Being taken apart at a Bot Foundry: it fades as the parts come off.
      const ga = ctx.globalAlpha, apart = recyclingNow(e) ? clamp(e.task.t / recycleTime(e.type), 0, 1) : 0;
      if (apart) ctx.globalAlpha = ga * (1 - 0.8 * apart);
      drawBot(ctx, e, ox + (e.x + jx) * z, oy + (e.y + jy) * z, z);
      if (e.type === 'worker' && z >= 10) drawHaulMove(ctx, e, ox + (e.x + jx) * z, oy + (e.y + jy) * z, z); // (an arm loading or unloading its crate)
      if (BOTS[e.type].truck) vehicleSmoke(e, e.x + jx, e.y + jy, e.face || 0);
      if (e.loot) drawCrate(ctx, ox + (e.x + jx) * z, oy + (e.y + jy) * z - z * 0.22, z * 0.2, e.loot);
      ctx.globalAlpha = ga;
      e.face = face;
      if (pose) drawWorkOver(ctx, e, pose, ox + (e.x + jx) * z, oy + (e.y + jy) * z, z);
    }
  }

  drawCatenary(ctx, ox, oy, z, v0, v1); // (the track's overhead line: gantries, masts and the contact wire, over the trains)
  drawMaglevs(ctx, ox, oy, z, inView); // Maglev lines: pylons, guideways and pods, over the buildings and robots below them
  drawBreachShafts(ctx, ox, oy, z); // (the Hollow: the shafts of daylight, over everything standing in them)
  if (S.caves && typeof mouthsOver === 'function') mouthsOver(ctx, ox, oy, z); // (the cave mouths' roof edges, over the robots passing under them)
  drawFeeds(ctx, ox, oy, z, inView);
  drawSmoke(ctx, ox, oy, z, inView);
  drawLavaVents(ctx, ox, oy, z, v0, v1);
  if (R.biome === 'springs' || R.secondRegion?.biome === 'springs') drawSpringSteam(ctx, ox, oy, z, v0, v1);
  if (typeof faunaAir === 'function') faunaAir(ctx, ox, oy, z); // birds in flight, and the night's glows (js/wildlife.js)
  drawDomes(ctx, ox, oy, z, inView); // (Shield Domes over their bases)
  drawLanceBeams(ctx, ox, oy, z); // (the Lance's beam across the map)
  drawLiftCables(ctx, ox, oy, z); // (the Orbital Lifts' cables rising up the screen, and a cable coming down)
  drawGupSignals(ctx, ox, oy, z); // (the Great Uplinks: rim lights at night; transmitting, the dish's glow and its beam)
  drawAtmosPlumes(ctx, ox, oy, z); // (the Atmosphere Engines: their plumes, lit at night, and the rain round them)
  drawAtmosStorms(ctx, ox, oy, z); // (their Storm Fronts: a dark cloud turning over the spot, rain under it, everyone sees it)
  drawSunderAir(ctx, ox, oy, z); // (the Sundering Ray: dust along its ripple, cracked buildings, stunned robots)
  drawAirLayer(ctx, ox, oy, z, inView);
  if (typeof drawAmbientSky === 'function') drawAmbientSky(ctx, ox, oy, z); // (cloud shadows by day, the Command Bases' beacons by night: js/ambient.js)
  if (typeof duskSky === 'function') duskSky(ctx, ox, oy, z); // (the sunset's grade, glare, shafts, the Ring and the motes over everything standing: js/sunset.js)
  if (z >= 14 && R.clean < 2) for (const t of hangarTags) drawHangarTag(ctx, ox + (t.b.x + 0.5) * z, oy + (t.b.y + 0.08) * z, z, t.n);

  // Placing a Viaduct: the deck from the near end to the far end picked so far.
  if (typeof UI !== 'undefined' && UI.ropeA && R.ropeEnd && UI.placeType === 'viaduct') {
    const A = UI.ropeA, E = R.ropeEnd;
    ctx.globalAlpha = E.ok ? 0.8 : 0.45;
    drawViaductDeck(ctx, ox, oy, z, { x: A.i, y: A.j }, { x: E.i, y: E.j }, 1, false);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = E.ok ? '#9dffb8' : '#ff6b6b'; ctx.lineWidth = 2;
    ctx.strokeRect(ox + E.i * z + 1, oy + E.j * z + 1, z - 2, z - 2);
  } else
  // Placing a Ropeway: the cable from the near station to the far end picked so far. (Not a Maglev line: drawMaglevs.)
  if (typeof UI !== 'undefined' && UI.ropeA && R.ropeEnd && UI.placeType !== 'maglev') {
    const A = UI.ropeA, E = R.ropeEnd, ax = ox + (A.i + 0.5) * z, ay = oy + (A.j + 0.5) * z, bx = ox + (E.i + 0.5) * z, by = oy + (E.j + 0.5) * z;
    const c = ropeCurve(ax, ay, bx, by, z);
    ctx.strokeStyle = E.ok ? '#9dffb8' : '#ff6b6b'; ctx.lineWidth = Math.max(2, z * 0.05);
    ctx.setLineDash([z * 0.18, z * 0.12]);
    ctx.beginPath(); ctx.moveTo(c.x0, c.y0); ctx.quadraticCurveTo(c.cx, c.cy, c.x1, c.y1); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.75;
    drawBuilding(ctx, 'ropeway', bx, by, z, 0, { built: true, garrison: [], stock: {} });
    ctx.globalAlpha = 1;
    ctx.strokeRect(ox + E.i * z + 1, oy + E.j * z + 1, z - 2, z - 2);
  }
  if (R.ghost && R.ghost.type === 'airfield' && inMap(R.ghost.x, R.ghost.y)) {
    const rwy = runwayDir(ME, R.ghost.x, R.ghost.y);
    if (rwy) { ctx.globalAlpha = 0.7; drawRunway(ctx, ox, oy, z, R.ghost.x, R.ghost.y, rwy, true); ctx.globalAlpha = 1; }
  }
  if (R.ghost) {
    const L = BDEFS[R.ghost.type] && BDEFS[R.ghost.type].long, ns = L && typeof UI !== 'undefined' && UI.mdAxis === 'ns', F = (BDEFS[R.ghost.type] && BDEFS[R.ghost.type].foot) || 0;
    const gw = F || (L && !ns ? 2 : 1), gh = F || (ns ? 2 : 1); // (a Mass Driver: two tiles; a megastructure: its square)
    ctx.globalAlpha = 0.75;
    drawBuilding(ctx, R.ghost.type, ox + (R.ghost.x + gw / 2) * z, oy + (R.ghost.y + gh / 2) * z, z, 0, { built: true, garrison: [], stock: {}, aim: -Math.PI / 2, mdAxis: ns ? 'ns' : 'ew' });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = R.ghost.ok ? '#9dffb8' : '#ff6b6b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ox + R.ghost.x * z + 1, oy + R.ghost.y * z + 1, gw * z - 2, gh * z - 2);
  }
  if (typeof drawBlueprint === 'function') drawBlueprint(ctx, ox, oy, z); // (blueprints being picked or placed: js/blueprint.js)
  if (sel && BDEFS[sel.type] && BDEFS[sel.type].burner) drawBoosted(ctx, sel.type, sel.x, sel.y, sel.owner, ox, oy, z);
  if (sel && BDEFS[sel.type] && BDEFS[sel.type].keep) drawKeepAura(ctx, sel.x, sel.y, sel.owner, ox, oy, z);
  if (R.ghost && BDEFS[R.ghost.type] && BDEFS[R.ghost.type].keep && inMap(R.ghost.x, R.ghost.y)) drawKeepAura(ctx, R.ghost.x, R.ghost.y, 0, ox, oy, z);
  if (R.ghost && BDEFS[R.ghost.type] && BDEFS[R.ghost.type].burner) drawBoosted(ctx, R.ghost.type, R.ghost.x, R.ghost.y, 0, ox, oy, z);
  if (R.ghost && inMap(R.ghost.x, R.ghost.y)) for (const l of feedPreview(ME, R.ghost.type, R.ghost.x, R.ghost.y)) drawFeedLink(ctx, ox, oy, z, l.a[0], l.a[1], l.b[0], l.b[1], l.goods, null, true);
  if (sel) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([z * 0.15, z * 0.1]);
    ctx.lineDashOffset = -R.time * z * 0.5;
    const F = BDEFS[sel.type] && BDEFS[sel.type].foot;
    const r = sel.type === 'lander' ? z * 0.95 : F ? z * F * 0.78 : BDEFS[sel.type] && BDEFS[sel.type].long ? z * 1.1 : z * 0.6, sc = BDEFS[sel.type] && (BDEFS[sel.type].long || F) ? bCentre(sel) : { x: sel.x + 0.5, y: sel.y + 0.5 };
    ctx.beginPath(); ctx.arc(ox + sc.x * z, oy + sc.y * z, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  const sb = typeof UI !== 'undefined' && UI.selBot ? getE(UI.selBot) : null;
  if (sb && !sb.inside) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox + sb.x * z, oy + (sb.y - (BOTS[sb.type].magpod ? MAGLEV.head : 0)) * z, z * 0.32, 0, Math.PI * 2); ctx.stroke(); // (a Maglev pod rides at deck height)
  }
  // Mouse hover: outline the tile under the pointer while laying roads or placing lights.
  if (R.hover >= 0 && R.mode === 'road') {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + (R.hover % S.W) * z + 1, oy + ((R.hover / S.W) | 0) * z + 1, z - 2, z - 2);
  }
  if (R.selTile >= 0) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + (R.selTile % S.W) * z + 1, oy + ((R.selTile / S.W) | 0) * z + 1, z - 2, z - 2);
  }

  drawRopeways(ctx, ox, oy, z);
  if (S.mission && S.mission.hullX != null) drawPathfinderHull(ctx, ox, oy, z); // (Seed Vault: the Pathfinder's hull, half-buried)
  drawLoot(ctx, ox, oy, z, inView);
  drawRallies(ctx, ox, oy, z);
  drawAgPlans(ctx, ox, oy, z); // (Army Groups' routes and areas)
  drawOrderQueues(ctx, ox, oy, z); // (the selected warbots' Shift-queued orders)
  drawMissiles(ctx, ox, oy, z);
  drawLavaBombs(ctx, ox, oy, z);
  if (R.workerView || (typeof wfMapOn === 'function' && wfMapOn())) drawWorkerView(ctx, ox, oy, z); // (and while the Workforce panel is open: js/workforce.js)
  if (typeof ecMapOn === 'function' && ecMapOn()) ecDrawStates(ctx, ox, oy, z); // (the Economy panel open: each building's state, js/economy.js)
  if (typeof ecDrawJoin === 'function') ecDrawJoin(ctx, ox, oy, z); // (Join the roads: the gap between two road networks, js/economy.js)
  if (typeof RT !== 'undefined' && RT.on) routesOver(ctx, ox, oy, z); // (Terrain routes: the approach routes and their back doors, js/routes.js)
  drawPulseCharges(ctx, ox, oy, z, inView);
  drawEffects(ctx, ox, oy, z);
  if (S.mur && S.mur.husks) drawHarrowDeathFx(ctx, ox, oy, z); // (a Harrow's death: its shards, the dust of its fall, its core bursting)
  if (typeof drawGoodsPops === 'function' && !R.clean) drawGoodsPops(ctx, ox, oy, z); // (+N where goods are made or stored: js/polish.js)
  if (typeof drawWarAir === 'function') drawWarAir(ctx, ox, oy, z, v0, v1); // (smoke columns, ash and embers, firelight, a big blast's flash: js/warfx.js)
  if (typeof drawRadAir === 'function') drawRadAir(ctx, ox, oy, z, v0, v1); // (radiation: motes, robots sickening, a hot ruin's smoke and light column, the Geiger crackle: js/radfx.js)
  if (S.cave) { ctx.save(); caveClip(ctx, ox, oy, z, false); } // (the sky's weather and planet events show on the surface only)
  if (S.event) drawEvent(ctx, ox, oy, z);
  drawWeather(ctx, ox, oy, z); // sandstorms, rain, snow (looks only; js/weather.js)
  if (S.cave) ctx.restore();
  drawTremors(ctx, ox, oy, z); // (the Hollow: dust from the roof, and where rock is about to fall)
  if (S.allyShips && S.allyShips.length && typeof drawAllyShips === 'function') drawAllyShips(ctx, ox, oy, z); // (goods on a supply run from a computer ally: js/ally.js)
  if ((S.crew || (typeof COOP !== 'undefined' && COOP.pings.length)) && typeof drawCoop === 'function') drawCoop(ctx, ox, oy, z); // (co-op: badges, pings, the partner's cursor: js/coop.js)
  if (typeof natureView === 'function') natureView(ctx, ox, oy, z); // (zoomed far out: the camera's tilt and the depth haze: js/nature.js)
  if (S.town && typeof townHaze === 'function') { townHaze(ctx, ox, oy, z); townLabel(ctx, ox, oy, z); } // (the city map's haze and name: js/city.js)
  if (S.walker && typeof walkerMarks === 'function') walkerMarks(ctx, ox, oy, z); // (the Walking Factory's ring, claim and name: js/walker.js)
  if (S.landmarks && S.landmarks.length && typeof lmLabels === 'function') lmLabels(ctx, ox, oy, z, inView); // (the landmarks' names: js/landmarks.js)
  drawCommandView(ctx, ox, oy, z); // (Army Groups' banners, zoomed far out or with Tab)
  if (R.box) {
    // The selection box being dragged (desktop).
    const b = R.box, x = Math.min(b.x0, b.x1), y = Math.min(b.y0, b.y1), w = Math.abs(b.x1 - b.x0), h = Math.abs(b.y1 - b.y0);
    ctx.fillStyle = 'rgba(125,255,160,0.1)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(125,255,160,0.9)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }
  if (typeof UI !== 'undefined' && UI.inGame) renderMinimap();
  if (fw) fw.draw += performance.now() - began;
}

/* ------------------------------------------------------------------ Hollowgate */

/**
 * Clip ctx (as at the start of a frame's drawing: device-pixel transform) to the surface (`inside` false) or to the caves (true) of
 * Hollowgate, S.cave's tiles; the wall between them (S.cave 2) draws as the caves' rock. The path is kept for the game.
 */
function caveClip(ctx, ox, oy, z, inside) {
  if (RSP.caveFor !== S.cave || !RSP.cave) {
    RSP.caveFor = S.cave;
    const p = new Path2D(), W = S.W, H = S.H;
    for (let j = 0; j < H; j++) {
      let i0 = -1;
      for (let i = 0; i <= W; i++) {
        const on = i < W && S.cave[j * W + i] > 0;
        if (on && i0 < 0) i0 = i;
        else if (!on && i0 >= 0) { p.rect(i0, j, i - i0, 1); i0 = -1; }
      }
    }
    const q = new Path2D(); q.rect(0, 0, W, H); q.addPath(p);
    RSP.cave = p; RSP.surface = q;
  }
  ctx.translate(ox, oy); ctx.scale(z, z);
  if (inside) ctx.clip(RSP.cave); else ctx.clip(RSP.surface, 'evenodd');
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
}

/** The light in the caves: always the same dim, cool half-light, whatever the time of day on the surface. */
const CAVE_LIGHT = { mul: [0.46, 0.46, 0.6], add: [0.008, 0.01, 0.026] };
/** Grade the ground: the surface for the time of day, the caves in their own dim light (they hold no daylight). */
function caveGrade(ctx, ox, oy, z) {
  ctx.save(); caveClip(ctx, ox, oy, z, false); todGradeGround(ctx); ctx.restore();
  ctx.save(); caveClip(ctx, ox, oy, z, true); todGrade(ctx, 0, 0, R.w, R.h, CAVE_LIGHT.mul, CAVE_LIGHT.add, null); ctx.restore();
}

/* ------------------------------------------------------------------ the Hollow */

/** Is tile t one of the Hollow's stone pillars (rock, drawn as a column on the cavern floor)? */
function pillarAt(t) {
  if (S && S.landmarks && S.landmarks.length && typeof lmSolidAt === 'function' && lmSolidAt(t)) return true; // (a landmark's solid ground, under its art: js/landmarks.js)
  if (S && S.town && typeof townRuinAt === 'function' && townRuinAt(t)) return true; // (Passenger Town's buildings stand on the street: js/city.js)
  if (S && S.dam && typeof damAt === 'function' && damAt(t)) return true; // (a dam's wall, drawn by js/dam.js)
  if (!S || !S.hollow) return false;
  if (R.pillarOf !== S.hollow) { R.pillarOf = S.hollow; R.pillarSet = new Set(S.hollow.pillars); }
  return R.pillarSet.has(t);
}

/** The Hollow's rock is the cave wall rising into the dark: the deeper into a mass of it, the darker. */
function hollowRockDark(ctx, i, j, x, y) {
  const rk = (a, b) => terrAt(a, b) === T_ROCK && !(inMap(a, b) && pillarAt(tIdx(a, b)));
  let k = 0;
  for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (rk(i + a, j + b)) k++;
  if (k < 4) return;
  let d = 0;
  for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, -2], [2, 0], [0, 2], [-2, 0]]) if (rk(i + a, j + b)) d++;
  ctx.fillStyle = `rgba(4,3,8,${0.3 + 0.04 * d})`;
  ctx.fillRect(x, y, TP, TP);
}

/** Where the cave wall meets the floor (a floor tile under a rock tile): the wall's face, wet stone rising into the dark (wall-hollow). */
function hollowWall(ctx, i, j, x, y) {
  const art = ART['wall-hollow'];
  if (!art || terrAt(i, j - 1) !== T_ROCK || (inMap(i, j - 1) && pillarAt(tIdx(i, j - 1)))) return;
  const img = art.img, sw = img.width / 4;
  ctx.drawImage(img, (i % 4) * sw, 0, sw, img.height, x, y, TP, TP * 0.7);
}

/** The Hollow's big pieces of art laid on the ground: a floating Crystal mass's (over its platform and the chasm round it) and each side chamber's floor. */
function hollowDecor() {
  if (!S || !S.hollow) return null;
  if (R.decorOf !== S.hollow) {
    R.decorOf = S.hollow;
    R.decor = S.hollow.masses.map((m) => ({ kind: 'floater', x: m.x + 0.5, y: m.y + 0.5, r: 5 }))
      .concat((S.hollow.chambers || []).map((c) => ({ kind: 'chamber', x: c.x + 0.5, y: c.y + 0.5, r: 2.4 })));
  }
  return R.decor;
}

/**
 * Tile (i, j)'s share of the Hollow's big pieces (or of their night glow), drawn with the tile and clipped to it, so
 * a tile baked again redraws just its own part: a Crystal mass only over its platform and the chasm (anything nearer
 * than the chasm hides what hangs below it), a chamber's floor only on open ground.
 */
function hollowDecorTile(ctx, i, j, x, y, t, glow) {
  const D = hollowDecor();
  if (!D) return;
  for (const d of D) {
    if (Math.abs(i + 0.5 - d.x) > d.r + 0.5 || Math.abs(j + 0.5 - d.y) > d.r + 0.5) continue;
    const terr = S.terrain[t];
    if (d.kind === 'floater' ? !(terr === T_CHASM || (terr === T_GROUND && S.elev[t] >= 3)) : terr !== T_GROUND || pillarAt(t)) continue;
    const art = ART[d.kind + (glow ? '-glow' : '') + '-hollow'];
    if (!art) continue;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
    drawArt(ctx, art, d.x * TP, d.y * TP, TP);
    // (a chamber's rows catch a little of the Bloom's light creeping in, so they show in the dark)
    if (glow && d.kind === 'chamber' && ART['chamber-hollow']) { ctx.globalAlpha = 0.22; drawArt(ctx, ART['chamber-hollow'], d.x * TP, d.y * TP, TP); }
    ctx.restore();
  }
}

/**
 * Tile (i, j)'s light in the Hollow's night glow map: its share of the big pieces' glow, and a faint light along the
 * edges the Bloom lights: a black lake's shore (on the water), a chasm's lip and the foot of a cave wall (on the floor).
 */
function hollowTileGlow(ctx, i, j, t) {
  const x = i * TP, y = j * TP, terr = S.terrain[t];
  hollowDecorTile(ctx, i, j, x, y, t, true);
  const band = (di, dj, rgb, a, w) => {
    const W = TP * w, g = di ? ctx.createLinearGradient(di > 0 ? x + TP : x, 0, di > 0 ? x + TP - W : x + W, 0) : ctx.createLinearGradient(0, dj > 0 ? y + TP : y, 0, dj > 0 ? y + TP - W : y + W);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(di > 0 ? x + TP - W : x, dj > 0 ? y + TP - W : y, di ? W : TP, dj ? W : TP);
  };
  for (const [di, dj] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const u = terrAt(i + di, j + dj);
    if (terr === T_WATER && u === T_GROUND) band(di, dj, '140,110,240', 0.45, 0.22);
    else if (terr === T_GROUND && !pillarAt(t)) {
      if (u === T_CHASM) band(di, dj, '150,100,240', 0.35, 0.18);
      else if (u === T_ROCK && dj === -1) band(di, dj, '120,80,200', 0.22, 0.25);
    }
  }
}

/**
 * Daylight on the cavern floor under each breach (S.hollow.breaches), the only daylight in the Hollow. Over the ground
 * once it's graded for the night: under the pool (its art, breach-light-hollow, a soft ragged mask) the ground shows as
 * it is by day, warmed, and a little pale gold is added on top.
 */
function drawBreachLight(ctx, ox, oy, z) {
  if (!S.hollow) return;
  const mask = ART['breach-light-hollow'];
  if (mask) for (const b of S.hollow.breaches) {
    const x = ox + (b.x + 0.5) * z, y = oy + (b.y + 0.5) * z, r = (b.r + 0.8) * z;
    if (x + r < 0 || x - r > R.w || y + r < 0 || y - r > R.h) continue;
    const d = R.dpr, n = Math.ceil(2 * r * d), c = R.breachBuf || (R.breachBuf = document.createElement('canvas'));
    if (c.width < n || c.height < n) { c.width = c.height = n; }
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height);
    g.setTransform(d, 0, 0, d, -(x - r) * d, -(y - r) * d);
    drawDayGround(g, ox, oy, z, x - r, y - r, x + r, y + r);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ffe2b4'; g.fillRect(0, 0, n, n); // (warmed: late-afternoon daylight down the shaft)
    g.globalCompositeOperation = 'destination-in'; g.drawImage(mask.img, 0, 0, n, n);
    ctx.drawImage(c, 0, 0, n, n, x - r, y - r, 2 * r, 2 * r);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of S.hollow.breaches) {
    const x = ox + (b.x + 0.5) * z, y = oy + (b.y + 0.5) * z, r = (b.r + 0.8) * z;
    if (x + r < 0 || x - r > R.w || y + r < 0 || y - r > R.h) continue;
    const g = ctx.createRadialGradient(x, y, r * 0.05, x, y, r), k = mask ? 0.4 : 1;
    g.addColorStop(0, `rgba(255,224,150,${0.55 * k})`); g.addColorStop(0.5, `rgba(255,210,128,${0.32 * k})`); g.addColorStop(0.8, `rgba(255,196,110,${0.1 * k})`); g.addColorStop(1, 'rgba(255,190,100,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.88, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/**
 * The ground as it is baked (day art, before the night grade) over the screen rectangle x0..x1, y0..y1: the whole-map
 * bake, then any sharp chunks already made there (drawMapLayer's, none made here), then the tunnels' ridges.
 */
function drawDayGround(g, ox, oy, z, x0, y0, x1, y1) {
  g.imageSmoothingEnabled = true;
  g.drawImage(R.map, ox, oy, S.W * z, S.H * z);
  const level = hdLevel(z), C = HD_CHUNK;
  if (level && R.hd) {
    for (let cy = Math.floor((y0 - oy) / z / C); cy <= Math.floor((y1 - oy) / z / C); cy++) for (let cx = Math.floor((x0 - ox) / z / C); cx <= Math.floor((x1 - ox) / z / C); cx++) {
      const ch = R.hd.chunks.get((level * 4096 + cy) * 4096 + cx);
      if (ch) g.drawImage(ch.c, ox + ch.i0 * z, oy + ch.j0 * z, C * z, C * z);
    }
  }
  if (R.tunL && R.tunL.of === S && R.tunL.n) g.drawImage(R.tunL.c, ox, oy, S.W * z, S.H * z);
}

/**
 * The breach shafts: columns of pale gold daylight falling through the cavern roof, seen from above (rising toward the
 * top of the screen and fading into the dark), with dust motes drifting down through them.
 */
function drawBreachShafts(ctx, ox, oy, z) {
  if (!S.hollow) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of S.hollow.breaches) {
    const x = ox + (b.x + 0.5) * z, y = oy + (b.y + 0.5) * z, r = b.r * z, top = y - r * 2.8;
    if (x + r < 0 || x - r > R.w || y + r < 0 || top > R.h) continue;
    const sway = Math.sin(R.time * 0.25 + b.x) * r * 0.04, beam = ART['breach-beam-hollow'];
    if (beam) { // (the art: the column with its rays and dust, its foot on the pool, added over everything)
      const w = (b.r + 0.6) * 2 * z, h = w * 2, ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * 0.75;
      ctx.drawImage(beam.img, x - w / 2 + sway, y - 0.86 * h, w, h);
      ctx.globalAlpha = ga;
    } else {
    const g = ctx.createLinearGradient(0, top, 0, y + r * 0.5);
    g.addColorStop(0, 'rgba(255,222,150,0)'); g.addColorStop(0.55, 'rgba(255,222,150,0.07)'); g.addColorStop(0.9, 'rgba(255,230,170,0.16)'); g.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.95, y); ctx.lineTo(x - r * 0.7 + sway, top); ctx.lineTo(x + r * 0.7 + sway, top); ctx.lineTo(x + r * 0.95, y);
    ctx.ellipse(x, y, r * 0.95, r * 0.5, 0, 0, Math.PI);
    ctx.closePath(); ctx.fill();
    // A brighter core down the middle.
    const c = ctx.createLinearGradient(0, top, 0, y);
    c.addColorStop(0, 'rgba(255,240,200,0)'); c.addColorStop(1, 'rgba(255,240,200,0.12)');
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(x - r * 0.35, y); ctx.lineTo(x - r * 0.25 + sway, top); ctx.lineTo(x + r * 0.25 + sway, top); ctx.lineTo(x + r * 0.35, y); ctx.closePath(); ctx.fill();
    }
    // Dust motes drifting down through the light.
    const m = Math.max(1, z * 0.05);
    for (let k = 0; k < 18; k++) {
      const h1 = hash2(b.x * 7 + k, b.y, 31), h2 = hash2(k, b.x + b.y * 3, 37), f = (R.time * (0.04 + 0.08 * h2) + h1) % 1;
      const mx = x + (h2 - 0.5) * r * (1.8 - 0.4 * f) + Math.sin(R.time * 0.7 + k) * r * 0.05 + sway * (1 - f), my = top + f * (y - top);
      ctx.fillStyle = `rgba(255,238,196,${0.55 * Math.sin(f * Math.PI)})`;
      ctx.fillRect(mx, my, m, m);
    }
  }
  ctx.restore();
}

/** One of the Hollow's stone pillars: a tall, smooth column worn in a spiral, standing on its tile (cx, cy: its foot). */
function drawPillar(ctx, cx, cy, z, i, j) {
  // The art (renderer/b/hollow.js c=pillar: night renders, drawn as they are), two kinds, rising into the dark.
  const art = ART['pillar-' + (hash2(i, j, 403) < 0.5 ? 1 : 2) + '-hollow'];
  if (art) { drawArt(ctx, art, cx, cy + z * 0.05, z); return; }
  const r = z * 0.34, hgt = z * (1.45 + 0.25 * hash2(i, j, 401)), base = cy + z * 0.3, top = base - hgt;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx + z * 0.12, base + z * 0.05, r * 1.25, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
  g.addColorStop(0, todColor('#2e2836')); g.addColorStop(0.35, todColor('#7a6f86')); g.addColorStop(0.6, todColor('#544a5e')); g.addColorStop(1, todColor('#1e1a24'));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(cx - r, top); ctx.lineTo(cx - r, base); ctx.ellipse(cx, base, r, r * 0.36, 0, Math.PI, 0, true); ctx.lineTo(cx + r, top); ctx.closePath(); ctx.fill();
  // The spiral, worn into it: grooves winding round the column.
  ctx.strokeStyle = 'rgba(12,8,18,0.5)'; ctx.lineWidth = Math.max(1, z * 0.035);
  const turn = hash2(i, j, 402) < 0.5 ? 1 : -1;
  for (let k = 0; k < 5; k++) {
    const y = top + ((k + 0.6) * hgt) / 5.4;
    ctx.beginPath(); ctx.moveTo(cx - r, y + turn * z * 0.13); ctx.quadraticCurveTo(cx, y + turn * z * 0.02, cx + r, y - turn * z * 0.13); ctx.stroke();
  }
  ctx.fillStyle = todColor('#8a7f96');
  ctx.beginPath(); ctx.ellipse(cx, top, r, r * 0.36, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = todColor('#5b5166');
  ctx.beginPath(); ctx.ellipse(cx, top + r * 0.04, r * 0.7, r * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/**
 * Planetary events on screen: a dust storm's haze and blowing grit, a solar flare's glare, meteors
 * streaking down onto their marked spots, and the trader ship hovering over each Command Base.
 */
function drawEvent(ctx, ox, oy, z) {
  const E = S.event, now = S.time;
  // How far in the event is (0..1 over its first and last 4 seconds), for fading in and out.
  const fade = clamp(Math.min((now - E.t0) / 4, (E.t1 - now) / 4), 0, 1);
  if (E.type === 'dust' && fade > 0) {
    ctx.fillStyle = `rgba(176,128,72,${0.34 * fade})`;
    ctx.fillRect(0, 0, R.w, R.h);
    // Thicker at the edges of the view: you can't see far.
    const v = ctx.createRadialGradient(R.w / 2, R.h / 2, Math.min(R.w, R.h) * 0.25, R.w / 2, R.h / 2, Math.max(R.w, R.h) * 0.75);
    v.addColorStop(0, 'rgba(150,104,56,0)'); v.addColorStop(1, `rgba(150,104,56,${0.45 * fade})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, R.w, R.h);
    ctx.strokeStyle = `rgba(240,206,150,${0.6 * fade})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let n = 0; n < 90; n++) {
      const h1 = hash2(n, 7, 31), h2 = hash2(n, 13, 77), sp = 260 + h2 * 300;
      const x = ((h1 * (R.w + 200) + R.time * sp) % (R.w + 200)) - 100, y = ((h2 * R.h + R.time * sp * 0.18) % R.h);
      ctx.moveTo(x, y); ctx.lineTo(x - 14 - h1 * 18, y - 3);
    }
    ctx.stroke();
  } else if (E.type === 'flare' && fade > 0) {
    const g = ctx.createLinearGradient(R.w, 0, R.w * 0.3, R.h * 0.8);
    const pulse = 0.85 + 0.15 * Math.sin(R.time * 2.4);
    g.addColorStop(0, `rgba(255,240,190,${0.55 * fade * pulse})`);
    g.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, R.w, R.h);
    ctx.fillStyle = `rgba(255,214,120,${0.1 * fade * pulse})`;
    ctx.fillRect(0, 0, R.w, R.h);
    ctx.restore();
  } else if (E.type === 'meteor' && E.hits && ringShape()) drawSpaceRingfall(ctx, ox, oy, z, E, now);
  else if (E.type === 'meteor' && E.hits) {
    for (const h of E.hits) {
      const dt = h.at - now;
      if (h.done || dt > 3) continue;
      const x = ox + (h.x + 0.5) * z, y = oy + (h.y + 0.5) * z;
      // The spot it will hit: a pulsing red ring.
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(R.time * 12);
      ctx.strokeStyle = '#ff5a3d'; ctx.lineWidth = 2;
      ctx.setLineDash([z * 0.15, z * 0.1]);
      ctx.beginPath(); ctx.arc(x, y, z * (0.6 + dt * 0.2), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      if (dt > 1.3) continue;
      // The meteor itself, falling in from high up.
      const k = dt / 1.3, hx = x + E.dir * k * z * 6, hy = y - k * z * 10;
      const g = ctx.createLinearGradient(hx, hy, hx + E.dir * z * 2.4, hy - z * 4);
      g.addColorStop(0, 'rgba(255,230,160,0.95)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.strokeStyle = g; ctx.lineWidth = Math.max(3, z * 0.22); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + E.dir * z * 2.4, hy - z * 4); ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(hx, hy, Math.max(2.5, z * 0.16), 0, Math.PI * 2); ctx.fill();
    }
  } else if (E.type === 'trader' && E.started && E.offers) {
    for (const p in E.offers) {
      const L = getE(S.players[p].lander);
      if (!L || L.dead) continue;
      const o = E.offers[p], bob = Math.sin(R.time * 2 + +p) * z * 0.12;
      const x = ox + (L.x + 0.5) * z, y = oy + (L.y + 0.5) * z - z * 2.4 + bob, w = z * 1.3;
      if (o.done && now < E.t1) {
        // The tractor beam that lowered the goods.
        ctx.fillStyle = 'rgba(127,227,255,0.18)';
        ctx.beginPath(); ctx.moveTo(x - w * 0.3, y + z * 0.2); ctx.lineTo(x + w * 0.3, y + z * 0.2); ctx.lineTo(x + w * 0.6, y + z * 2.3); ctx.lineTo(x - w * 0.6, y + z * 2.3); ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x, oy + (L.y + 0.5) * z + z * 0.2, w * 0.45, z * 0.15, 0, 0, Math.PI * 2); ctx.fill();
      if (ART['trader-ship']) { drawArt(ctx, ART['trader-ship'], x, y, w * 1.25); continue; }
      ctx.fillStyle = '#9fb3c4';
      ctx.beginPath(); ctx.ellipse(x, y, w * 0.5, z * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7fe3ff';
      ctx.beginPath(); ctx.ellipse(x, y - z * 0.12, w * 0.22, z * 0.2, 0, Math.PI, Math.PI * 2); ctx.fill();
      for (let n = 0; n < 4; n++) {
        ctx.fillStyle = (Math.floor(R.time * 4) + n) % 4 === 0 ? '#fff6b0' : '#ffb547';
        ctx.beginPath(); ctx.arc(x + (n - 1.5) * w * 0.22, y + z * 0.06, Math.max(1.5, z * 0.05), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

/**
 * Ringfall in open space (The Ring, Orbital platforms; see spaceRingfall): each piece streaks in from far out over the
 * backdrop, low and long, white-hot with nothing to slow it, onto its marked spot. Others miss: they cross the void beside
 * the rocks or decks and burn up before they reach anything (drawn only, from the event's number: nothing lands).
 */
function drawSpaceRingfall(ctx, ox, oy, z, E, now) {
  const IN = 2.4; // (seconds a piece shows on its way in)
  const streak = (hx, hy, dx, dy, len, a, head, burn) => {
    const tx = hx - dx * len, ty = hy - dy * len, g = ctx.createLinearGradient(hx, hy, tx, ty);
    g.addColorStop(0, burn ? `rgba(255,190,120,${0.9 * a})` : `rgba(240,248,255,${a})`); g.addColorStop(0.35, `rgba(170,205,255,${0.45 * a})`); g.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, z * 0.14); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.lineCap = 'butt';
    if (head > 0) fxGlow(ctx, hx, hy, z * head, burn ? '#ffb070' : '#dff0ff', 0.9 * a);
  };
  ctx.save();
  for (const h of E.hits) {
    const dt = h.at - now;
    if (h.done || dt > 3) continue;
    const x = ox + (h.x + 0.5) * z, y = oy + (h.y + 0.5) * z;
    ctx.globalAlpha = 0.5 + 0.4 * Math.sin(R.time * 12);
    ctx.strokeStyle = '#ff5a3d'; ctx.lineWidth = 2;
    ctx.setLineDash([z * 0.15, z * 0.1]);
    ctx.beginPath(); ctx.arc(x, y, z * (0.6 + dt * 0.2), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    if (dt > IN) continue;
    // (from far off to the side and above: a long flat run in over the backdrop)
    const k = dt / IN, dx = E.dir * 0.82, dy = -0.57, far = k * z * 22;
    streak(x + dx * far, y + dy * far, -dx, -dy, z * (3 + 4 * (1 - k)), Math.min(1, (1 - k) * 3), 0.45 + 0.25 * (1 - k), false);
  }
  // The misses: a few pieces a second crossing the void, burning out before they reach anything.
  const t = now - E.t0, span = E.t1 - E.t0;
  if (t > 0 && t < span) {
    const W = S.W, H = S.H;
    for (let q = 0; q < 40; q++) {
      const t0 = hash2(E.n || 1, q, 91) * (span - 2), life = 1.2 + hash2(q, E.n || 1, 13) * 0.8, u = (t - t0) / life;
      if (u < 0 || u > 1) continue;
      const i = Math.floor(hash2(q, 7, (E.n || 1) * 3) * W), j = Math.floor(hash2(q, 11, (E.n || 1) * 5) * H);
      if (S.terrain[j * W + i] !== T_CHASM) continue; // (only where it falls clear of every rock and deck)
      const ex = ox + (i + 0.5) * z, ey = oy + (j + 0.5) * z, dx = E.dir * 0.82, dy = -0.57, far = (1 - u) * z * 14;
      streak(ex - dx * (z * 2) + dx * far, ey - dy * (z * 2) + dy * far, -dx, -dy, z * (2 + 3 * (1 - u)), Math.min(1, (1 - u) * 1.5) * Math.min(1, u * 5), u > 0.75 ? 0.3 * (1 - u) * 4 : 0.2, u > 0.6);
    }
  }
  ctx.restore();
}

/** Is resource r one whose loss the Clear tool warns about in red (Ore, Crystal, an oil seep, Uranium)? */
function clearPrecious(r) { return r === R_ORE || r === R_CRYSTAL || r === R_OIL || r === R_URANIUM; }

/**
 * Ground marked to clear (Paths → Clear), waiting for a Worker: a dashed outline with a small cross in the corner (amber
 * for yours, red over Ore, Crystal, oil or Uranium; a rival's faint), and a bar filling up while a Worker clears it.
 */
function drawClearMarks(ctx, ox, oy, z, inView) {
  if (!S.clr || !(S.clrN > 0)) return;
  let working = null;
  for (const t of clrTiles()) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const p = S.clr[t] - 1, mine = p === ME, red = mine && clearPrecious(S.res[t]);
    if (!mine && !(typeof allies === 'function' && allies(ME, p))) continue;
    const x = ox + i * z, y = oy + j * z, m = z * 0.1;
    ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.setLineDash([z * 0.12, z * 0.09]);
    ctx.strokeStyle = !mine ? 'rgba(255,190,90,0.4)' : red ? 'rgba(255,90,100,0.95)' : 'rgba(255,190,90,0.95)';
    ctx.strokeRect(x + m, y + m, z - 2 * m, z - 2 * m);
    ctx.setLineDash([]);
    const c = z * 0.18, cx = x + z - m - c * 0.9, cy = y + m + c * 0.9;
    ctx.beginPath(); ctx.moveTo(cx - c / 2, cy - c / 2); ctx.lineTo(cx + c / 2, cy + c / 2); ctx.moveTo(cx + c / 2, cy - c / 2); ctx.lineTo(cx - c / 2, cy + c / 2); ctx.stroke();
    if (!working) { working = new Map(); for (const u of S.bots) if (!u.dead && u.task && u.task.type === 'clear' && u.task.phase === 'work') working.set(u.task.tile, u.task.prog); }
    const pr = working.get(t);
    if (pr !== undefined) {
      ctx.fillStyle = red ? 'rgba(255,110,110,0.95)' : 'rgba(255,200,110,0.95)';
      ctx.fillRect(x + m, y + z - m - z * 0.1, (z - 2 * m) * clamp(pr / CLEAR.time, 0, 1), z * 0.1);
    }
  }
}

/**
 * Planned roads waiting for workers: a faint road with a dashed outline (amber for yours), and a
 * bar filling up while a worker paves it. Tiles still waiting for their goods have a sparser
 * orange outline; planned track waiting to go down, pale sleepers with a dashed outline.
 */
function drawPlans(ctx, ox, oy, z, inView) {
  drawClearMarks(ctx, ox, oy, z, inView);
  // (Yours last, over a rival's plan of the same tile: both may plan one, PLAN_X.)
  for (let n = 0; n < S.players.length; n++) {
    const L = S.players.length, p = !(ME >= 0 && ME < L) ? n : n === L - 1 ? ME : n >= ME ? n + 1 : n;
    const list = planAll(p);
    if (!list.length) continue;
    ctx.lineWidth = Math.max(1, z * 0.04);
    for (const t of list) {
      const i = t % S.W, j = (t / S.W) | 0;
      if (!inView(i, j, 1)) continue;
      const x = ox + i * z, y = oy + j * z, m = z * 0.16, owed = planOwed(t, p);
      ctx.setLineDash(owed ? [z * 0.06, z * 0.12] : [z * 0.12, z * 0.09]);
      ctx.fillStyle = p === ME ? (owed ? 'rgba(255,170,90,0.16)' : 'rgba(200,206,214,0.32)') : 'rgba(200,206,214,0.16)';
      ctx.fillRect(x + m, y + m, z - 2 * m, z - 2 * m);
      ctx.strokeStyle = p === ME ? (owed ? 'rgba(255,140,60,0.95)' : 'rgba(255,209,102,0.9)') : 'rgba(255,120,120,0.5)';
      ctx.strokeRect(x + m, y + m, z - 2 * m, z - 2 * m);
      if (S.xdir && S.xdir[t] && S.plan[t] === p + 1) drawArrowGlyph(ctx, x + z / 2, y + z / 2, z * 0.5, Math.atan2(ROAD_DIRS[S.xdir[t]][1], ROAD_DIRS[S.xdir[t]][0]), p === ME ? 'rgba(150,210,255,0.9)' : 'rgba(255,120,120,0.5)'); // (a planned Express lane)
      const by = getE(S.paveRes[t]);
      if (by && by.task && by.task.type === 'pave' && by.task.tile === t && by.task.phase === 'work') {
        const f = Math.min(1, by.task.prog / (roadClears(t) ? PAVE_CLEAR_TIME : PAVE_TIME));
        ctx.fillStyle = 'rgba(169,180,194,0.9)';
        ctx.fillRect(x + m, y + z - m - z * 0.12, (z - 2 * m) * f, z * 0.12);
      }
    }
    ctx.setLineDash([]);
  }
  // Planned pipe waiting for its goods: a dashed ghost of the pipe.
  if (S.planQ && S.planQ.some((it) => it[0] === 'p')) {
    const { segs } = pipeSegments((t) => (S.pipePlan[t] && !S.pipe[t] ? S.pipePlan[t] : 0), inView, ox, oy, z, true);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([z * 0.14, z * 0.1]);
    ctx.strokeStyle = 'rgba(255,170,90,0.9)'; ctx.lineWidth = Math.max(1.5, z * 0.11);
    strokeSegs(ctx, segs);
    ctx.restore();
  }
  // Planned track waiting to go down (for its goods, or for a Ramp to be finished under it).
  if (S.planQ && S.planQ.length) {
    ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.setLineDash([z * 0.1, z * 0.08]);
    for (const [kind, t, o] of S.planQ) {
      if (kind !== 't' || S.railPlan[t] !== o + 1 || S.rail[t]) continue;
      const i = t % S.W, j = (t / S.W) | 0;
      if (!inView(i, j, 1)) continue;
      const x = ox + i * z, y = oy + j * z;
      ctx.fillStyle = o === ME ? 'rgba(255,214,140,0.22)' : 'rgba(255,214,140,0.1)';
      ctx.fillRect(x + z * 0.12, y + z * 0.12, z * 0.76, z * 0.76);
      ctx.strokeStyle = o === ME ? 'rgba(255,170,90,0.95)' : 'rgba(255,120,120,0.5)';
      ctx.strokeRect(x + z * 0.12, y + z * 0.12, z * 0.76, z * 0.76);
      // Ghost track along the way the line runs: two rails over three sleepers.
      const rl = (u) => u >= 0 && u < S.W * S.H && (S.rail[u] || S.railPlan[u]);
      const horiz = rl(t - 1) || rl(t + 1) || !(rl(t - S.W) || rl(t + S.W));
      ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = o === ME ? 'rgba(255,214,140,0.85)' : 'rgba(255,214,140,0.4)';
      ctx.lineWidth = Math.max(1, z * 0.05);
      ctx.beginPath();
      for (const k of [0.3, 0.5, 0.7]) { if (horiz) { ctx.moveTo(x + z * k, y + z * 0.26); ctx.lineTo(x + z * k, y + z * 0.74); } else { ctx.moveTo(x + z * 0.26, y + z * k); ctx.lineTo(x + z * 0.74, y + z * k); } }
      ctx.stroke();
      ctx.lineWidth = Math.max(1, z * 0.035);
      ctx.beginPath();
      for (const k of [0.38, 0.62]) { if (horiz) { ctx.moveTo(x + z * 0.16, y + z * k); ctx.lineTo(x + z * 0.84, y + z * k); } else { ctx.moveTo(x + z * k, y + z * 0.16); ctx.lineTo(x + z * k, y + z * 0.84); } }
      ctx.stroke();
      // Its power rail, dead until laid: a dashed cold line down the middle.
      // Its guideway's edges and contact wire, dead until laid: dashed cold lines, and where a gantry will stand.
      ctx.setLineDash([z * 0.08, z * 0.07]); ctx.strokeStyle = o === ME ? 'rgba(150,225,255,0.8)' : 'rgba(150,225,255,0.35)';
      for (const e of [-0.29, 0.29]) { ctx.beginPath(); if (horiz) { ctx.moveTo(x + z * 0.16, y + z * (0.5 + e)); ctx.lineTo(x + z * 0.84, y + z * (0.5 + e)); } else { ctx.moveTo(x + z * (0.5 + e), y + z * 0.16); ctx.lineTo(x + z * (0.5 + e), y + z * 0.84); } ctx.stroke(); }
      ctx.strokeStyle = o === ME ? 'rgba(240,214,160,0.85)' : 'rgba(240,214,160,0.4)';
      ctx.beginPath(); if (horiz) { ctx.moveTo(x + z * 0.16, y + z * 0.5); ctx.lineTo(x + z * 0.84, y + z * 0.5); } else { ctx.moveTo(x + z * 0.5, y + z * 0.16); ctx.lineTo(x + z * 0.5, y + z * 0.84); }
      ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);
  }
}

/**
 * Traffic lights: a stop line on each road leading into the junction, green for the direction
 * that may go, red for the other (both red while the junction clears), and a small signal post.
 */
function drawLights(ctx, ox, oy, z, inView) {
  // A light or overpass planned but still waiting for its goods: a dashed orange outline with a
  // small signal (a light) or an arch (an overpass).
  if (S.junPlan) for (const k in S.junPlan) {
    const t = +k, P = S.junPlan[k], i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z, mine = P.owner === ME;
    ctx.save();
    ctx.lineWidth = Math.max(1.5, z * 0.05);
    ctx.setLineDash([z * 0.08, z * 0.08]);
    ctx.strokeStyle = mine ? 'rgba(255,150,60,0.95)' : 'rgba(255,120,120,0.5)';
    ctx.strokeRect(x + z * 0.06, y + z * 0.06, z * 0.88, z * 0.88);
    ctx.setLineDash([]);
    ctx.fillStyle = mine ? 'rgba(255,170,90,0.85)' : 'rgba(255,170,90,0.4)';
    if (P.kind === 'over') {
      ctx.beginPath(); ctx.arc(x + z * 0.5, y + z * 0.72, z * 0.26, Math.PI, 0); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1.5, z * 0.07); ctx.stroke();
    } else {
      ctx.fillRect(x + z * 0.42, y + z * 0.26, z * 0.16, z * 0.42);
      ctx.fillStyle = 'rgba(30,30,36,0.8)';
      for (const k2 of [0.33, 0.47, 0.61]) { ctx.beginPath(); ctx.arc(x + z * 0.5, y + z * k2, z * 0.04, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }
  for (const k in S.lights) {
    const t = +k, L = S.lights[k], i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z;
    const w = Math.max(2, z * 0.09), len = z * 0.42;
    for (const [di, dj, axis] of [[1, 0, 0], [-1, 0, 0], [0, 1, 1], [0, -1, 1]]) {
      if (!inMap(i + di, j + dj) || !S.road[tIdx(i + di, j + dj)]) continue;
      const go = !(L.clr > 0) && L.ph === axis;
      ctx.fillStyle = go ? '#3dff8a' : L.clr > 0 && L.ph === axis ? '#ffc23d' : '#ff4b4b';
      // A bar across the entry, just inside the junction tile.
      if (axis === 0) ctx.fillRect(x + (di > 0 ? z - w - z * 0.04 : z * 0.04), y + (z - len) / 2, w, len);
      else ctx.fillRect(x + (z - len) / 2, y + (dj > 0 ? z - w - z * 0.04 : z * 0.04), len, w);
    }
    // Signal head on the corner: two lamps showing the east-west and north-south state.
    const px = x + z * 0.86, py = y + z * 0.14, r = Math.max(2, z * 0.07);
    ctx.fillStyle = 'rgba(20,22,28,0.9)';
    roundRect(ctx, px - r * 1.5, py - r * 2.6, r * 3, r * 5.2, r);
    ctx.fill();
    for (const [axis, dy] of [[0, -1.2], [1, 1.2]]) {
      const go = !(L.clr > 0) && L.ph === axis;
      ctx.fillStyle = go ? '#3dff8a' : '#ff4b4b';
      ctx.beginPath(); ctx.arc(px, py + dy * r, r * 0.8, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/**
 * Route to, with a mouse: the way a route would take to the pointer, as a dashed line through the
 * tiles (cyan for road, amber for track) ending in a ring; a red cross where there's no way. Each
 * Ramp it would plan shows as the plan's Ramp does (a yellow tile with chevrons), each bridge or tunnel
 * tile as a blue one, and the ring says how many Ramps: a way up a cliff never looks like a way off one.
 */
function drawRouteGhost(ctx, ox, oy, z) {
  const g = typeof UI !== 'undefined' && UI.routeGhost;
  if (!g) return;
  const W = S.W, cx = (t) => ox + ((t % W) + 0.5) * z, cy = (t) => oy + (((t / W) | 0) + 0.5) * z;
  ctx.save();
  if (!g.tiles) {
    const x = cx(g.to), y = cy(g.to), r = z * 0.28;
    ctx.strokeStyle = '#ff5a6e'; ctx.lineWidth = Math.max(2, z * 0.08);
    ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
    ctx.restore();
    return;
  }
  const col = g.rail ? '#ffd68c' : '#7ae8ff';
  ctx.lineWidth = Math.max(1.5, z * 0.05);
  for (const t of g.cross || []) {
    const x = ox + (t % W) * z, y = oy + ((t / W) | 0) * z;
    ctx.fillStyle = 'rgba(110,170,255,0.3)'; ctx.fillRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8);
    ctx.strokeStyle = '#7fb2ff'; ctx.strokeRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8);
  }
  for (const t of g.ramps || []) {
    const x = ox + (t % W) * z, y = oy + ((t / W) | 0) * z;
    ctx.fillStyle = 'rgba(255,209,102,0.4)'; ctx.fillRect(x + z * 0.08, y + z * 0.08, z * 0.84, z * 0.84);
    ctx.strokeStyle = '#ffd166'; ctx.strokeRect(x + z * 0.08, y + z * 0.08, z * 0.84, z * 0.84);
    ctx.beginPath();
    for (const k of [0.38, 0.6]) { ctx.moveTo(x + z * 0.28, y + z * (k + 0.12)); ctx.lineTo(x + z * 0.5, y + z * k); ctx.lineTo(x + z * 0.72, y + z * (k + 0.12)); }
    ctx.stroke();
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    g.tiles.forEach((t, k) => {
      const prev = k ? g.tiles[k - 1] : -1, jump = prev >= 0 && Math.abs((prev % W) - (t % W)) + Math.abs(((prev / W) | 0) - ((t / W) | 0)) !== 1;
      if (!k || jump) ctx.moveTo(cx(t), cy(t)); else ctx.lineTo(cx(t), cy(t));
    });
  };
  ctx.setLineDash([z * 0.28, z * 0.2]); ctx.lineDashOffset = -R.time * z * 0.8;
  ctx.strokeStyle = 'rgba(10,14,20,0.55)'; ctx.lineWidth = Math.max(3, z * 0.16); path(); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, z * 0.09); path(); ctx.stroke();
  ctx.setLineDash([]);
  const e = g.tiles[g.tiles.length - 1];
  ctx.beginPath(); ctx.arc(cx(e), cy(e), z * 0.32, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, z * 0.07); ctx.stroke();
  const nr = (g.ramps || []).length;
  if (nr) {
    const txt = `+${nr} Ramp${nr === 1 ? '' : 's'}`;
    ctx.font = `700 ${Math.round(Math.max(10, z * 0.22))}px Inter, system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const tx = cx(e) + z * 0.42, ty = cy(e) - z * 0.36, tw = ctx.measureText(txt).width, th = Math.max(10, z * 0.22);
    ctx.fillStyle = 'rgba(10,14,20,0.75)'; ctx.fillRect(tx - 4, ty - th * 0.7, tw + 8, th * 1.4);
    ctx.fillStyle = '#ffd166'; ctx.fillText(txt, tx, ty);
  }
  ctx.restore();
}

/**
 * A road plan not yet built (Paths): sketched tiles in bright cyan (blue for bridges and tunnels),
 * and roads marked to take up with a red cross.
 */
function drawDraft(ctx, ox, oy, z, inView) {
  const d = typeof UI !== 'undefined' && UI.draft;
  if (!d || (!d.add.length && !d.del.size && !d.ramps.size && !(d.walls && d.walls.size) && !(d.rail && d.rail.size) && !(d.railDel && d.railDel.size) && !(d.pipe && d.pipe.size) && !(d.pipeDel && d.pipeDel.size) && !(d.express && d.express.size) && !(d.clear && d.clear.size) && !(d.clearDel && d.clearDel.size))) return;
  // Ground sketched to clear (Paths → Clear): a dashed amber square with a cross; red where it destroys Ore, Crystal, oil
  // or Uranium (clearPrecious). Marks to call off: a green ring (the ground is left as it is).
  if (d.clear && d.clear.size) {
    ctx.lineWidth = Math.max(1.5, z * 0.05);
    for (const t of d.clear) {
      const i = t % S.W, j = (t / S.W) | 0;
      if (!inView(i, j, 1)) continue;
      const x = ox + i * z, y = oy + j * z, red = clearPrecious(S.res[t]);
      ctx.fillStyle = red ? 'rgba(255,70,80,0.34)' : 'rgba(255,190,90,0.26)';
      ctx.fillRect(x + z * 0.06, y + z * 0.06, z * 0.88, z * 0.88);
      ctx.strokeStyle = red ? '#ff5a6e' : '#ffbe5a';
      ctx.setLineDash([z * 0.1, z * 0.07]);
      ctx.strokeRect(x + z * 0.06, y + z * 0.06, z * 0.88, z * 0.88);
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x + z * 0.3, y + z * 0.3); ctx.lineTo(x + z * 0.7, y + z * 0.7); ctx.moveTo(x + z * 0.7, y + z * 0.3); ctx.lineTo(x + z * 0.3, y + z * 0.7); ctx.stroke();
    }
  }
  if (d.clearDel) for (const t of d.clearDel) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    ctx.strokeStyle = '#7dffa0'; ctx.lineWidth = Math.max(1.5, z * 0.06);
    ctx.beginPath(); ctx.arc(ox + (i + 0.5) * z, oy + (j + 0.5) * z, z * 0.36, 0, Math.PI * 2); ctx.stroke();
  }
  // Sketched Express lanes: an arrow the way each lane runs (a road upgraded in place gets a blue-white outline too).
  if (d.express && d.express.size) {
    ctx.lineWidth = Math.max(1.5, z * 0.05);
    for (const [t, v] of d.express) {
      const i = t % S.W, j = (t / S.W) | 0;
      if (!inView(i, j, 1)) continue;
      const x = ox + i * z, y = oy + j * z;
      if (S.road[t]) { ctx.fillStyle = 'rgba(150,210,255,0.22)'; ctx.fillRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8); ctx.strokeStyle = '#96d2ff'; ctx.strokeRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8); }
      drawArrowGlyph(ctx, x + z / 2, y + z / 2, z * 0.55, Math.atan2(ROAD_DIRS[v][1], ROAD_DIRS[v][0]), 'rgba(235,245,255,0.95)');
    }
  }
  // Sketched pipe: a pale pipe joined to the pipe it meets; pipe marked to take up: a red cross.
  if (d.pipe && d.pipe.size) {
    const { segs } = pipeSegments((t) => (d.pipe.has(t) || S.pipe[t] === 1 ? 1 : 0), inView, ox, oy, z, true);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(30,24,16,0.6)'; ctx.lineWidth = Math.max(2.5, z * 0.2);
    strokeSegs(ctx, segs, (g) => d.pipe.has(g[4]));
    ctx.strokeStyle = '#ffd68c'; ctx.lineWidth = Math.max(1.5, z * 0.12);
    strokeSegs(ctx, segs, (g) => d.pipe.has(g[4]));
    ctx.restore();
  }
  if (d.pipeDel) for (const t of d.pipeDel) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z;
    ctx.strokeStyle = '#ff5a6e'; ctx.lineWidth = Math.max(2, z * 0.08);
    ctx.beginPath(); ctx.moveTo(x + z * 0.25, y + z * 0.25); ctx.lineTo(x + z * 0.75, y + z * 0.75); ctx.moveTo(x + z * 0.75, y + z * 0.25); ctx.lineTo(x + z * 0.25, y + z * 0.75); ctx.stroke();
  }
  // Planned track: pale sleepers; track marked to take up: a red cross.
  if (d.rail) for (const t of d.rail) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1) || S.rail[t]) continue;
    const x = ox + i * z, y = oy + j * z;
    ctx.fillStyle = 'rgba(255,214,140,0.35)';
    ctx.fillRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8);
    ctx.strokeStyle = '#ffd68c'; ctx.lineWidth = Math.max(1.5, z * 0.05);
    ctx.strokeRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8);
    ctx.beginPath(); ctx.moveTo(x + z * 0.3, y + z * 0.5); ctx.lineTo(x + z * 0.7, y + z * 0.5); ctx.moveTo(x + z * 0.5, y + z * 0.3); ctx.lineTo(x + z * 0.5, y + z * 0.7); ctx.stroke();
  }
  if (d.railDel) for (const t of d.railDel) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z;
    ctx.strokeStyle = '#ff5a6e'; ctx.lineWidth = Math.max(2, z * 0.08);
    ctx.beginPath(); ctx.moveTo(x + z * 0.25, y + z * 0.25); ctx.lineTo(x + z * 0.75, y + z * 0.75); ctx.moveTo(x + z * 0.75, y + z * 0.25); ctx.lineTo(x + z * 0.25, y + z * 0.75); ctx.stroke();
  }
  // Planned Walls (grey blocks) and Gates (a gap with a striped bar).
  if (d.walls) for (const [t, kind] of d.walls) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z;
    ctx.fillStyle = 'rgba(200,204,210,0.6)';
    ctx.strokeStyle = '#e6e8ec';
    ctx.lineWidth = Math.max(1.5, z * 0.05);
    if (kind === 'gate') {
      ctx.fillRect(x + z * 0.06, y + z * 0.06, z * 0.24, z * 0.88); ctx.fillRect(x + z * 0.7, y + z * 0.06, z * 0.24, z * 0.88);
      ctx.strokeRect(x + z * 0.06, y + z * 0.06, z * 0.88, z * 0.88);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x + z * 0.3, y + z * 0.45, z * 0.4, z * 0.1);
    } else {
      ctx.fillRect(x + z * 0.06, y + z * 0.06, z * 0.88, z * 0.88);
      ctx.strokeRect(x + z * 0.06, y + z * 0.06, z * 0.88, z * 0.88);
    }
  }
  // Planned Ramps: a yellow tile with chevrons pointing up the slope.
  for (const t of d.ramps) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z;
    ctx.fillStyle = 'rgba(255,209,102,0.45)';
    ctx.fillRect(x + z * 0.08, y + z * 0.08, z * 0.84, z * 0.84);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = Math.max(1.5, z * 0.05);
    ctx.strokeRect(x + z * 0.08, y + z * 0.08, z * 0.84, z * 0.84);
    ctx.beginPath();
    for (const k of [0.38, 0.6]) { ctx.moveTo(x + z * 0.28, y + z * (k + 0.12)); ctx.lineTo(x + z * 0.5, y + z * k); ctx.lineTo(x + z * 0.72, y + z * (k + 0.12)); }
    ctx.stroke();
  }
  const pulse = 0.75 + 0.25 * Math.sin(R.time * 4);
  ctx.lineWidth = Math.max(1.5, z * 0.05);
  for (const t of d.add) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1) || S.road[t] || planBy(t, ME)) continue; // (over a rival's plan it shows as yours: PLAN_X)
    const x = ox + i * z, y = oy + j * z, cross = crossTile(t);
    ctx.fillStyle = cross ? `rgba(110,170,255,${0.45 * pulse})` : `rgba(120,230,255,${0.4 * pulse})`;
    ctx.fillRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8);
    ctx.strokeStyle = cross ? '#7fb2ff' : '#7ae8ff';
    ctx.strokeRect(x + z * 0.1, y + z * 0.1, z * 0.8, z * 0.8);
  }
  ctx.strokeStyle = '#ff5a6e';
  ctx.lineWidth = Math.max(2, z * 0.08);
  for (const t of d.del) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const x = ox + i * z, y = oy + j * z;
    ctx.beginPath();
    ctx.moveTo(x + z * 0.25, y + z * 0.25); ctx.lineTo(x + z * 0.75, y + z * 0.75);
    ctx.moveTo(x + z * 0.75, y + z * 0.25); ctx.lineTo(x + z * 0.25, y + z * 0.75);
    ctx.stroke();
  }
}

/** The traffic map: each road tile tinted green (quiet) to red (packed), with pulsing rings on jams. */
function drawTraffic(ctx, ox, oy, z, inView) {
  if (!HEAT.flow || HEAT.of !== S) return;
  const pulse = 0.5 + 0.5 * Math.sin(R.time * 6);
  for (let t = 0; t < S.W * S.H; t++) {
    if (!S.road[t]) continue;
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const v = clamp(HEAT.flow[t] / TRAFFIC_BUSY, 0, 1);
    const col = v < 0.5 ? mixColor('#3ddc84', '#ffd23d', v * 2) : mixColor('#ffd23d', '#ff4b4b', (v - 0.5) * 2);
    ctx.globalAlpha = 0.35 + 0.5 * v;
    ctx.fillStyle = col;
    ctx.fillRect(ox + i * z + z * 0.22, oy + j * z + z * 0.22, z * 0.56, z * 0.56);
    ctx.globalAlpha = 1;
    if (HEAT.jam[t] > TRAFFIC_JAM) {
      ctx.strokeStyle = `rgba(255,75,75,${0.5 + 0.5 * pulse})`;
      ctx.lineWidth = Math.max(2, z * 0.07);
      ctx.beginPath(); ctx.arc(ox + i * z + z / 2, oy + j * z + z / 2, z * (0.42 + 0.08 * pulse), 0, Math.PI * 2); ctx.stroke();
    }
  }
}

/*
 * The Rail network map (Paths: Rail network, Shift+L): your track coloured by network (stretches joined end to end,
 * railNet: the same pieces trains run on), each of your Rail Stations ringed in the colour of the track at its
 * platforms, so two stations in one colour are joined and a break shows where the colour changes. A station with no
 * track at its platform is ringed red and dashed. Others' track is greyed. Looks only.
 */
const RAILNET_COLORS = ['#ffd23d', '#38d4ff', '#ff7ad9', '#7dff6b', '#ff9a3d', '#b48cff', '#3dffd9', '#ff6b6b', '#e8e8e8'];
let _railNetKey = null;
function railNetInfo() {
  const net = railNet(), comp = net.comp, key = (S.railVer || 0) + ':' + S.buildings.length + ':' + ME;
  if (_railNetKey && _railNetKey.of === S && _railNetKey.key === key && _railNetKey.at > (R.time || 0) - 1) return _railNetKey;
  const stations = [], byComp = new Map(), mine = new Set();
  for (let t = 0; t < comp.length; t++) if (comp[t] >= 0 && wayOwner(t) === ME) mine.add(comp[t]);
  for (const b of S.buildings) {
    if (b.dead || b.owner !== ME || !b.built || !BDEFS[b.type].station || BDEFS[b.type].terminal) continue;
    const cs = railComps(b).filter((c) => c >= 0);
    stations.push({ b, comps: cs });
    for (const c of cs) { mine.add(c); if (!byComp.has(c)) byComp.set(c, []); byComp.get(c).push(b); }
  }
  // colours: networks with stations first, the most stations first, then by their first station (steady from frame to frame)
  const nets = [...mine].map((c) => ({ comp: c, stations: byComp.get(c) || [] }));
  nets.sort((a, c) => c.stations.length - a.stations.length || ((a.stations[0] && a.stations[0].id) || 1e9) - ((c.stations[0] && c.stations[0].id) || 1e9) || a.comp - c.comp);
  const color = new Map();
  nets.forEach((n, k) => { n.color = RAILNET_COLORS[k % RAILNET_COLORS.length]; color.set(n.comp, n.color); });
  _railNetKey = { of: S, key, at: R.time || 0, stations, nets, color };
  return _railNetKey;
}
function drawRailNet(ctx, ox, oy, z, inView) {
  if (!S.rail) return;
  const I = railNetInfo(), comp = railNet().comp, pulse = 0.5 + 0.5 * Math.sin((R.time || 0) * 4);
  for (let t = 0; t < comp.length; t++) {
    if (comp[t] < 0) continue;
    const i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 1)) continue;
    const c = I.color.get(comp[t]);
    ctx.globalAlpha = c ? 0.62 : 0.25;
    ctx.fillStyle = c || '#777';
    ctx.fillRect(ox + i * z + z * 0.18, oy + j * z + z * 0.18, z * 0.64, z * 0.64);
  }
  ctx.globalAlpha = 1;
  for (const s of I.stations) {
    const b = s.b;
    if (!inView(b.x, b.y, 2)) continue;
    const cx = ox + (b.x + 0.5) * z, cy = oy + (b.y + 0.5) * z;
    ctx.lineWidth = Math.max(2.5, z * 0.1);
    if (!s.comps.length) {
      ctx.setLineDash([z * 0.18, z * 0.12]);
      ctx.strokeStyle = `rgba(255,75,75,${0.6 + 0.4 * pulse})`;
      ctx.beginPath(); ctx.arc(cx, cy, z * 0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }
    s.comps.forEach((c, k) => {
      ctx.strokeStyle = I.color.get(c) || '#fff';
      ctx.beginPath(); ctx.arc(cx, cy, z * (0.72 + 0.16 * k), 0, Math.PI * 2); ctx.stroke();
    });
  }
}

/*
 * The goods flow map (Paths: Goods flow, Shift+T): what your robots have carried along each road and track tile over
 * about the last minute. Display only, kept in R.gf and never in S: no rule reads it, it isn't saved, and devices
 * needn't agree on it. Every few frames each robot of yours with a load, moving on a road or track, adds the goods
 * aboard times the distance it went since the last look to its tile's count for that good; the counts fade with a
 * time constant of GFLOW_FADE seconds of game time, so a tile's total is about how many goods passed over it in the
 * last minute. Drawn as a line along the road: the wider, the more goods; its colour the good most of them were.
 */
const GFLOW_FADE = 60;
const GFLOW_STEPS = [2, 5, 12, 25]; // goods a minute: past each the line is a step wider (five widths)
const GFLOW_MIN = 0.5; // (less than this over a tile isn't drawn)

function sampleGoodsFlow() {
  if (!S || !S.road || !S.bots) return;
  const N = S.W * S.H, G = GOODS.length;
  let F = R.gf;
  if (!F || F.of !== S || F.n !== N) {
    const gi = {};
    GOODS.forEach((g, k) => { gi[g] = k; });
    F = R.gf = { of: S, n: N, acc: new Float32Array(N * G), tot: new Float32Array(N), main: new Uint8Array(N), byGood: new Float32Array(G), gi,
      t: S.time, at: 0, fadeT: S.time, fadeAt: 0, round: 0, pos: new Map(), segs: Array.from({ length: G * 5 }, () => []) };
  }
  const dt = S.time - F.t;
  if (dt < 0) { F.t = F.fadeT = S.time; F.pos.clear(); return; } // (the game was put back: a multiplayer resync)
  if (dt === 0 || (R.time - F.at < 0.05 && dt < 0.5)) return; // (every few frames; nothing to do while paused)
  F.at = R.time; F.t = S.time; F.round++;
  const W = S.W, H = S.H, acc = F.acc, tot = F.tot, gi = F.gi, rail = S.rail;
  for (const u of S.bots) {
    if (u.dead || u.owner !== ME || u.inside || !(u.carry || u.mix)) continue;
    const p = F.pos.get(u.id);
    if (!p) { F.pos.set(u.id, [u.x, u.y, F.round]); continue; }
    const dx = u.x - p[0], dy = u.y - p[1], d = Math.sqrt(dx * dx + dy * dy);
    p[0] = u.x; p[1] = u.y; p[2] = F.round;
    if (d < 1e-4 || d > 4) continue; // standing, or a jump (off a Ropeway or a Ferry, out of a building)
    const i = Math.floor(u.x), j = Math.floor(u.y), t = j * W + i;
    if (i < 0 || j < 0 || i >= W || j >= H || !(S.road[t] || (rail && rail[t]))) continue;
    if (u.carry && u.carryN > 0 && gi[u.carry] !== undefined) { const v = u.carryN * d; acc[t * G + gi[u.carry]] += v; tot[t] += v; }
    if (u.mix) for (const g in u.mix) if (u.mix[g] > 0 && gi[g] !== undefined) { const v = u.mix[g] * d; acc[t * G + gi[g]] += v; tot[t] += v; }
  }
  if (R.time - F.fadeAt >= 0.5) fadeGoodsFlow(F);
}

/** Twice a second: the counts fade, and each tile's total and main good are worked out again (what's drawn). */
function fadeGoodsFlow(F) {
  const G = GOODS.length, acc = F.acc, tot = F.tot, main = F.main, by = F.byGood, k = Math.exp(-(S.time - F.fadeT) / GFLOW_FADE);
  F.fadeAt = R.time; F.fadeT = S.time;
  by.fill(0);
  for (let t = 0; t < F.n; t++) {
    if (!tot[t]) continue;
    let sum = 0, best = 0, bi = 0;
    for (let g = 0, a = t * G; g < G; g++, a++) {
      if (!acc[a]) continue;
      const v = acc[a] * k;
      acc[a] = v < 0.01 ? 0 : v;
      sum += acc[a]; by[g] += acc[a];
      if (acc[a] > best) { best = acc[a]; bi = g; }
    }
    if (sum < 0.05) { for (let g = 0, a = t * G; g < G; g++, a++) acc[a] = 0; sum = 0; }
    tot[t] = sum; main[t] = bi;
  }
  for (const [id, p] of F.pos) if (F.round - p[2] > 20) F.pos.delete(id); // (robots that put their load down, or are gone)
}

/** The good a factory of yours stands idle for (it's waiting for it: "Waiting for Ore"), or null. */
function flowStarved(b) {
  const def = BDEFS[b.type];
  if (b.dead || !b.built || b.paused || b.working || !def.inp || !b.status || b.status.lastIndexOf('Waiting for ', 0) !== 0) return null;
  for (const g in def.inp) if ((b.stock[g] || 0) < def.inp[g]) return g;
  return null;
}

/**
 * Draw the goods flow map over the tiles in view: each tile's line runs from its middle to each neighbour that
 * carries goods too, in five widths (GFLOW_STEPS), on a dark edge (red where bots stand in a jam). A dashed ring in a
 * good's colour marks a factory of yours waiting for that good.
 */
function drawGoodsFlow(ctx, ox, oy, z, v0, v1) {
  const F = R.gf;
  if (!F || F.of !== S) return;
  const W = S.W, H = S.H, tot = F.tot, main = F.main, rail = S.rail, G = GOODS.length, segs = F.segs;
  const i0 = Math.max(0, Math.floor(v0.x) - 1), i1 = Math.min(W - 1, Math.ceil(v1.x) + 1), j0 = Math.max(0, Math.floor(v0.y) - 1), j1 = Math.min(H - 1, Math.ceil(v1.y) + 1);
  const jam = HEAT.of === S && HEAT.jam ? HEAT.jam : null, jams = [];
  const used = [], h = z / 2, on = (t) => tot[t] >= GFLOW_MIN && (S.road[t] || (rail && rail[t]));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const t = j * W + i;
    if (!on(t)) continue;
    const v = tot[t], b = v < GFLOW_STEPS[0] ? 0 : v < GFLOW_STEPS[1] ? 1 : v < GFLOW_STEPS[2] ? 2 : v < GFLOW_STEPS[3] ? 3 : 4;
    const key = main[t] * 5 + b, L = segs[key];
    if (!L.length) used.push(key);
    const cx = ox + i * z + h, cy = oy + j * z + h, n0 = L.length;
    if (i + 1 < W && on(t + 1)) L.push(cx, cy, cx + h, cy);
    if (i > 0 && on(t - 1)) L.push(cx, cy, cx - h, cy);
    if (j + 1 < H && on(t + W)) L.push(cx, cy, cx, cy + h);
    if (j > 0 && on(t - W)) L.push(cx, cy, cx, cy - h);
    if (L.length === n0) L.push(cx - 0.5, cy, cx + 0.5, cy); // (on its own: a dot)
    if (jam && jam[t] > TRAFFIC_JAM) for (let k = n0; k < L.length; k += 4) jams.push(L[k], L[k + 1], L[k + 2], L[k + 3], b);
  }
  const width = (b) => Math.min(z * 0.6, Math.max([2, 3, 4.5, 6, 8][b], z * [0.08, 0.13, 0.19, 0.26, 0.34][b]));
  const path = (L, k0, step) => { ctx.beginPath(); for (let k = k0; k < L.length; k += step) { ctx.moveTo(L[k], L[k + 1]); ctx.lineTo(L[k + 2], L[k + 3]); } };
  ctx.save();
  ctx.lineCap = 'round';
  // A dark edge under every line (red under a jam), so it reads on any ground.
  ctx.strokeStyle = 'rgba(12,14,20,0.7)';
  for (const key of used) { ctx.lineWidth = width(key % 5) + 3; path(segs[key], 0, 4); ctx.stroke(); }
  if (jams.length) {
    ctx.strokeStyle = `rgba(255,75,75,${0.65 + 0.3 * Math.sin(R.time * 6)})`;
    for (let k = 0; k < jams.length; k += 5) { ctx.lineWidth = width(jams[k + 4]) + 6; ctx.beginPath(); ctx.moveTo(jams[k], jams[k + 1]); ctx.lineTo(jams[k + 2], jams[k + 3]); ctx.stroke(); }
  }
  for (const key of used) {
    ctx.strokeStyle = GOOD[GOODS[(key / 5) | 0]].color;
    ctx.lineWidth = width(key % 5);
    path(segs[key], 0, 4);
    ctx.stroke();
    segs[key].length = 0;
  }
  // Factories of yours standing idle for a good: a dashed ring in its colour.
  ctx.lineWidth = Math.max(2, z * 0.07);
  ctx.setLineDash([Math.max(3, z * 0.16), Math.max(2, z * 0.1)]);
  ctx.lineDashOffset = -R.time * z * 0.3;
  for (const b of S.buildings) {
    if (b.owner !== ME || b.x < i0 || b.x > i1 || b.y < j0 || b.y > j1) continue;
    const g = flowStarved(b);
    if (!g) continue;
    ctx.strokeStyle = GOOD[g].color;
    ctx.beginPath(); ctx.arc(ox + b.x * z + h, oy + b.y * z + h, z * 0.62, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/*
 * Overpasses: the east-west road rises onto a short deck over the crossing (ramps reaching into the
 * tiles either side), casting a shadow on the north-south road running under it. The shadow is drawn
 * with the roads; the deck among the buildings and bots (see render), over the traffic going under it.
 */
function drawOverpassShadows(ctx, ox, oy, z, inView) {
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  for (const k in S.over) {
    const t = +k, i = t % S.W, j = (t / S.W) | 0;
    if (!inView(i, j, 2)) continue;
    const w = z * 0.46;
    ctx.fillRect(ox + i * z - z * 0.12, oy + j * z + (z - w) / 2 + z * 0.17, z * 1.24, w);
  }
}

function drawOverpassDeck(ctx, ox, oy, z, t) {
  const i = t % S.W, j = (t / S.W) | 0, x = ox + i * z, y = oy + j * z;
  const w = z * 0.46, y0 = y + (z - w) / 2, e = Math.max(1, z * 0.04);
  // Approach ramps either side (not toward another overpass in a row: the deck runs on), then the raised deck.
  for (const [rx, rw, di] of [[x - z * 0.55, z * 0.45, -1], [x + z * 1.1, z * 0.45, 1]]) {
    if (inMap(i + di, j) && S.over[tIdx(i + di, j)]) continue;
    ctx.fillStyle = '#9aa1a9'; ctx.fillRect(rx, y0 + e, rw, w - 2 * e);
    ctx.fillStyle = '#4a5058'; ctx.fillRect(rx, y0, rw, e); ctx.fillRect(rx, y0 + w - e, rw, e);
  }
  ctx.fillStyle = '#3c4249';
  ctx.fillRect(x - z * 0.12, y0 - e, z * 1.24, w + 2 * e);
  ctx.fillStyle = '#c9ced5';
  ctx.fillRect(x - z * 0.1, y0 + e, z * 1.2, w - 2 * e);
  // Railings and a centre line.
  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(x - z * 0.1, y0 + e, z * 1.2, e);
  ctx.fillRect(x - z * 0.1, y0 + w - 2 * e, z * 1.2, e);
  ctx.fillStyle = 'rgba(255,209,102,0.85)';
  for (let k2 = 0; k2 < 3; k2++) ctx.fillRect(x + z * (0.05 + k2 * 0.36), y + z / 2 - e / 2, z * 0.18, e);
}

/** On Missile Silo art: a pip for each Missile loaded and a ring while it reloads. */
function drawSiloStatus(ctx, b, cx, cy, s, color) {
  const cap = BDEFS.silo.ammoCap, n = b.stock.warhead || 0;
  const r = Math.max(2.5, s * 0.055), gap = r * 2.8;
  const x0 = cx - s * 0.36, y0 = cy + s * 0.34;
  ctx.fillStyle = 'rgba(14,15,20,0.8)';
  roundRect(ctx, x0 - r * 1.6, y0 - r * 1.6, gap * (cap - 1) + r * 3.2, r * 3.2, r * 1.2);
  ctx.fill();
  for (let k = 0; k < cap; k++) {
    ctx.fillStyle = k < n ? '#ffcf4a' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(x0 + k * gap, y0, r, 0, Math.PI * 2); ctx.fill();
  }
  if (b.reload > 0) {
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.05, s * 0.3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - b.reload / BDEFS.silo.missile.reload));
    ctx.stroke();
  }
}

/** A red badge on a building with no road to storage: a road with a slash through it. */
function drawNoRoad(ctx, x, y, z) {
  const r = Math.max(6, z * 0.17);
  const pulse = 0.75 + 0.25 * Math.sin(R.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#e0475c';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = Math.max(1.2, r * 0.16);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.35, y - r * 0.6); ctx.lineTo(x - r * 0.35, y + r * 0.6);
  ctx.moveTo(x + r * 0.35, y - r * 0.6); ctx.lineTo(x + r * 0.35, y + r * 0.6);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, r * 0.22);
  ctx.beginPath(); ctx.moveTo(x - r * 0.62, y + r * 0.62); ctx.lineTo(x + r * 0.62, y - r * 0.62); ctx.stroke();
  ctx.globalAlpha = 1;
}

/**
 * A resource building with nothing left to work: its resource, struck through, pulsing over it
 * (dismantle me). An Oil Pump shows an empty oil drop; a gatherer its boulder, ore, crystal or
 * grove; a Bio Farm a crop.
 */
/** A building cut off on a rival's ground (see cutOff): a pulsing red wash and a broken-link badge. */
function drawCutOff(ctx, cx, cy, z) {
  const p = 0.5 + 0.5 * Math.sin(R.time * 4);
  ctx.fillStyle = `rgba(255,50,60,${0.1 + 0.12 * p})`;
  ctx.fillRect(cx - z * 0.48, cy - z * 0.48, z * 0.96, z * 0.96);
  const x = cx - z * 0.3, y = cy + z * 0.28, r = Math.max(7, z * 0.17);
  ctx.fillStyle = 'rgba(20,10,12,0.85)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = Math.max(1.5, r * 0.18);
  ctx.stroke();
  // two link halves pulled apart
  ctx.lineWidth = Math.max(1.4, r * 0.16);
  ctx.beginPath(); ctx.ellipse(x - r * 0.35, y + r * 0.12, r * 0.32, r * 0.2, -0.6, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x + r * 0.35, y - r * 0.12, r * 0.32, r * 0.2, -0.6, 0, Math.PI * 2); ctx.stroke();
}

/**
 * A neutral Trade Post (S.posts): a landing pad a little bigger than its tile, concrete with a hazard ring,
 * a gold exchange emblem in the middle, four amber beacons blinking in turn, and its name when zoomed in.
 */
function drawTradePost(ctx, cx, cy, z, post) {
  const r = z * 0.66, t = R.time;
  // The 3D Trade Post (an octagonal deck with the traders' gold-ringed spire), on a soft shadow; the drawn pad
  // below is the fallback without art.
  if (ART.tradepost) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(cx + z * 0.06, cy + z * 0.14, z * 0.74, z * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    drawArt(ctx, ART.tradepost, cx, cy, z);
    tradePostLabel(ctx, cx, cy, z, z * 0.82, post);
    ctx.restore();
    return;
  }
  ctx.save();
  // shadow, then the octagonal pad
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(cx + z * 0.06, cy + z * 0.1, r * 1.02, r * 0.96, 0, 0, Math.PI * 2); ctx.fill();
  const oct = (rad) => { ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + (k * Math.PI) / 4; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } ctx.closePath(); };
  oct(r); ctx.fillStyle = '#5d6166'; ctx.fill();
  oct(r * 0.9); ctx.fillStyle = '#8d9196'; ctx.fill();
  // hazard ring
  ctx.lineWidth = Math.max(1.5, z * 0.07);
  ctx.setLineDash([z * 0.11, z * 0.09]);
  ctx.strokeStyle = '#e8b93a'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  ctx.lineDashOffset = z * 0.11; ctx.strokeStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
  // the gold exchange emblem: a disc with two arrows chasing round it
  ctx.fillStyle = '#d9a73a'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = Math.max(1, z * 0.03); ctx.stroke();
  ctx.strokeStyle = '#3a2a10'; ctx.fillStyle = '#3a2a10'; ctx.lineWidth = Math.max(1.4, z * 0.05);
  for (const s of [0, Math.PI]) {
    const a0 = s + 0.35, a1 = s + Math.PI - 0.35, rr = r * 0.26;
    ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a1); ctx.stroke();
    const hx = cx + Math.cos(a1) * rr, hy = cy + Math.sin(a1) * rr, tx = -Math.sin(a1), ty = Math.cos(a1), hs = z * 0.08;
    ctx.beginPath(); ctx.moveTo(hx + tx * hs, hy + ty * hs); ctx.lineTo(hx - ty * hs * 0.8, hy + tx * hs * 0.8); ctx.lineTo(hx + ty * hs * 0.8, hy - tx * hs * 0.8); ctx.closePath(); ctx.fill();
  }
  // four beacons blinking in turn
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2, on = Math.floor(t * 2) % 4 === k;
    const bx = cx + Math.cos(a) * r * 0.86, by = cy + Math.sin(a) * r * 0.86;
    if (on) { ctx.fillStyle = 'rgba(255,190,80,0.35)'; ctx.beginPath(); ctx.arc(bx, by, z * 0.12, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = on ? '#ffd27a' : '#8a6a30'; ctx.beginPath(); ctx.arc(bx, by, Math.max(1.5, z * 0.045), 0, Math.PI * 2); ctx.fill();
  }
  tradePostLabel(ctx, cx, cy, z, r, post);
  ctx.restore();
}

/**
 * A Trade Post's ground (TRADE_POST.calm tiles round its pad), where nothing shoots: a faint gold dashed border, its
 * corners marked, so it's clear where the fighting over trade stops.
 */
function drawCalmGround(ctx, ox, oy, z, inView) {
  if (!S.posts || !S.posts.length) return;
  const R0 = TRADE_POST.calm;
  ctx.save();
  for (const p of S.posts) {
    if (!inView(p.x, p.y, R0 + 1)) continue;
    const x0 = ox + (p.x - R0) * z, y0 = oy + (p.y - R0) * z, w = (2 * R0 + 1) * z;
    ctx.fillStyle = 'rgba(255,207,74,0.05)';
    ctx.fillRect(x0, y0, w, w);
    ctx.strokeStyle = 'rgba(255,207,74,0.45)'; ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.setLineDash([z * 0.22, z * 0.16]);
    ctx.strokeRect(x0 + 1, y0 + 1, w - 2, w - 2);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,207,74,0.85)'; ctx.lineWidth = Math.max(1.5, z * 0.07);
    const c = z * 0.5;
    for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + w, 1, -1], [x0 + w, y0 + w, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(x + dx * c, y + dy * 2); ctx.lineTo(x + dx * 2, y + dy * 2); ctx.lineTo(x + dx * 2, y + dy * c); ctx.stroke();
    }
  }
  ctx.restore();
}

/** A trade convoy's pennant (see convoyOf): a small gold flag on a mast above vehicle (sx, sy), flying back from its heading. */
function drawTradeFlag(ctx, u, sx, sy, s) {
  const h = s * 0.62, f = u.face || 0, wave = Math.sin(R.time * 6 + u.id) * s * 0.025;
  const bx = sx - Math.cos(f) * s * 0.18, by = sy - Math.sin(f) * s * 0.18;
  ctx.save();
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - h); ctx.stroke();
  const back = Math.cos(f) > 0 ? -1 : 1; // (it streams away from the way it's going)
  ctx.fillStyle = '#ffcf4a'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = Math.max(0.8, s * 0.015);
  ctx.beginPath(); ctx.moveTo(bx, by - h); ctx.lineTo(bx + back * s * 0.3, by - h + s * 0.08 + wave); ctx.lineTo(bx, by - h + s * 0.17); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PLAYER_COLORS[u.owner] || '#ffffff';
  ctx.beginPath(); ctx.arc(bx + back * s * 0.1, by - h + s * 0.085, Math.max(1, s * 0.03), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** "TRADE POST" under a Trade Post, when zoomed in far enough to read it. */
/**
 * A neutral Uplink (the Uplinks victory): the relay mast (renderer/b/uplink.js), its signal ring and beacon lit
 * in the colour of whoever holds it (pale white while no one does), flickering red while enemy warbots jam it,
 * and zoomed in, a label saying whose it is. (The marks: the ring at 0.45 of the image, 0.135 across; the beacon
 * at 0.532, 0.226; the image is 1.9 tiles, anchored at 0.615.)
 */
function drawUplink(ctx, cx, cy, z, u) {
  const t = R.time, col = u.owner >= 0 ? PLAYER_COLORS[u.owner] : '#dfefff', s = z * 1.9;
  const jam = u.jam && Math.floor(t * 5) % 2 === 0;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(cx + z * 0.06, cy + z * 0.14, z * 0.72, z * 0.58, 0, 0, Math.PI * 2); ctx.fill();
  if (ART.uplink) drawArt(ctx, ART.uplink, cx, cy, z);
  else {
    // (without the art: a hexagonal pad, a mast and a ring)
    ctx.fillStyle = '#5f6367'; ctx.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * z * 0.7, cy + Math.sin(a) * z * 0.6); }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9ced4'; ctx.lineWidth = Math.max(1.5, z * 0.05);
    ctx.beginPath(); ctx.moveTo(cx - z * 0.22, cy + z * 0.1); ctx.lineTo(cx, cy - z * 0.75); ctx.lineTo(cx + z * 0.22, cy + z * 0.1); ctx.stroke();
  }
  const rx = cx, ry = cy + (0.4505 - 0.615) * s, bx = cx + (0.532 - 0.5) * s, by = cy + (0.226 - 0.615) * s;
  // (not online yet: the lights burn low and steady)
  const glow = jam ? '#ff4030' : col, pulse = S.time < UPLINK.online ? 0.55 : 0.75 + 0.25 * Math.sin(t * 3 + u.id);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = glow; ctx.globalAlpha = (u.owner >= 0 || jam ? 0.95 : 0.45) * pulse;
  ctx.lineWidth = Math.max(2, s * 0.02);
  ctx.shadowColor = glow; ctx.shadowBlur = Math.max(6, s * 0.05);
  ctx.beginPath(); ctx.ellipse(rx, ry, s * 0.125, s * 0.06, 0, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(bx, by, 0, bx, by, s * 0.06);
  g.addColorStop(0, glow); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.shadowBlur = 0; ctx.fillStyle = g; ctx.globalAlpha = u.owner >= 0 || jam ? pulse : 0.5;
  ctx.beginPath(); ctx.arc(bx, by, s * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  if (z >= 30) {
    const label = u.jam ? 'UPLINK · JAMMED' : u.owner >= 0 ? `UPLINK · ${playerName(u.owner).toUpperCase()}` : 'UPLINK';
    ctx.font = `600 ${Math.round(Math.max(9, z * 0.16))}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(label, cx, cy + z * 0.82);
    ctx.fillStyle = u.jam ? '#ffb0a8' : u.owner >= 0 ? col : '#e8f2ff'; ctx.fillText(label, cx, cy + z * 0.82);
  }
  ctx.restore();
}

function tradePostLabel(ctx, cx, cy, z, r, p) {
  if (z < 30) return;
  ctx.font = `600 ${Math.round(Math.max(9, z * 0.16))}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const named = p && S.landmarks && typeof lmPostName === 'function' ? lmPostName(p) : null, label = named ? named.name.toUpperCase() : 'TRADE POST'; // (one the atlas names: js/landmarks.js)
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(label, cx, cy + r + z * 0.04);
  ctx.fillStyle = '#ffe2a0'; ctx.fillText(label, cx, cy + r + z * 0.04);
}

function drawDryOil(ctx, x, y, z, b) {
  const def = b ? BDEFS[b.type] : null;
  const res = def && (gatherRes(b.type) || (def.farm ? R_CROP : 0));
  if (res) { drawDepletedRes(ctx, x, y, z, res); return; }
  const r = Math.max(8, z * 0.24), bob = Math.sin(R.time * 3) * r * 0.08;
  y += bob;
  ctx.globalAlpha = 0.8 + 0.2 * Math.sin(R.time * 4);
  ctx.fillStyle = 'rgba(20,16,14,0.85)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffb547';
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.stroke();
  // The drop, drawn hollow: no oil left.
  const d = r * 0.55;
  ctx.beginPath();
  ctx.moveTo(x, y - d);
  ctx.bezierCurveTo(x + d * 0.2, y - d * 0.55, x + d * 0.75, y - d * 0.05, x + d * 0.75, y + d * 0.35);
  ctx.arc(x, y + d * 0.35, d * 0.75, 0, Math.PI);
  ctx.bezierCurveTo(x - d * 0.75, y - d * 0.05, x - d * 0.2, y - d * 0.55, x, y - d);
  ctx.strokeStyle = '#e8d8c0';
  ctx.lineWidth = Math.max(1.2, r * 0.13);
  ctx.stroke();
  ctx.strokeStyle = '#ff5a5a';
  ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.beginPath(); ctx.moveTo(x - r * 0.62, y + r * 0.62); ctx.lineTo(x + r * 0.62, y - r * 0.62); ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawDepletedRes(ctx, x, y, z, res) {
  const r = Math.max(8, z * 0.24), bob = Math.sin(R.time * 3) * r * 0.08;
  y += bob;
  ctx.globalAlpha = 0.8 + 0.2 * Math.sin(R.time * 4);
  ctx.fillStyle = 'rgba(20,16,14,0.85)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffb547';
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.stroke();
  // The resource itself, small and faded: there's none of it left.
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, Math.PI * 2); ctx.clip();
  ctx.globalAlpha *= 0.75;
  const art = ART[RES[res].key];
  if (art) drawArt(ctx, art, x, y + r * 0.05, r * 2.2);
  else drawResource(ctx, res, RES[res].amount, 1, x, y, r * 2, 0, 0);
  ctx.restore();
  ctx.globalAlpha = 0.8 + 0.2 * Math.sin(R.time * 4);
  ctx.strokeStyle = '#ff5a5a';
  ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.beginPath(); ctx.moveTo(x - r * 0.62, y + r * 0.62); ctx.lineTo(x + r * 0.62, y - r * 0.62); ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Small corner badge showing a player-set priority or storage mode. */
/**
 * The workers view (Your robots → Show workers on the map): every Worker of yours ringed in the colour of
 * what it's doing (WORKER_VIEW), with a faint line to where it's going; those inside buildings are counted
 * on the building.
 */
function drawWorkerView(ctx, ox, oy, z) {
  const inside = new Map(), pulse = 0.5 + 0.5 * Math.sin(R.time * 4);
  // (The Workforce panel open: its colours, a stuck Worker magenta-red, and a line to every job, a tile's too: wfMapMark.)
  const wf = typeof wfMapOn === 'function' && wfMapOn();
  ctx.save();
  ctx.lineCap = 'round';
  for (const u of S.bots) {
    if (u.dead || u.owner !== ME || u.type !== 'worker') continue;
    if (u.inside) { inside.set(u.inside, (inside.get(u.inside) || 0) + 1); continue; }
    const m = wf ? wfMapMark(u) : null, act = wf ? (m.free ? 'free' : '') : workerViewKind(u), col = wf ? m.color : WORKER_VIEW[act][0], x = ox + u.x * z, y = oy + u.y * z;
    const t = u.task, g = !wf && t && (getE(t.bld) || getE(t.site));
    const goal = wf ? m.to : g && !g.dead ? { x: g.x + 0.5, y: g.y + 0.5 } : null;
    if (goal) {
      ctx.strokeStyle = col; ctx.globalAlpha = wf ? 0.6 : 0.45; ctx.lineWidth = Math.max(1, z * (wf ? 0.05 : 0.04)); ctx.setLineDash([z * 0.15, z * 0.12]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ox + goal.x * z, oy + goal.y * z); ctx.stroke();
      ctx.setLineDash([]);
    }
    const r = z * (act === 'free' ? 0.42 + 0.08 * pulse : 0.36);
    ctx.globalAlpha = 0.95; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = Math.max(3, z * 0.1);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, z * 0.06);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.font = `700 ${Math.max(10, z * 0.3)}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [id, n] of inside) {
    const b = getE(id);
    if (!b || b.dead) continue;
    const x = ox + (b.x + 0.85) * z, y = oy + (b.y + 0.1) * z, r = Math.max(8, z * 0.22);
    ctx.globalAlpha = 0.95; ctx.fillStyle = 'rgba(14,15,20,0.88)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5dd88a'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#e8eef6'; ctx.fillText(String(n), x, y + 0.5);
  }
  ctx.restore();
  if (wf) wfDrawWants(ctx, ox, oy, z);
}

/** A control group's number, by each robot in it. */
function drawGroupTag(ctx, x, y, z, g, color) {
  const r = Math.max(6, z * 0.13);
  ctx.save();
  ctx.fillStyle = color || 'rgba(14,15,20,0.85)'; ctx.strokeStyle = color ? 'rgba(14,15,20,0.85)' : 'rgba(125,255,160,0.8)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - r, y - r, r * 2, r * 2, r * 0.4) : ctx.rect(x - r, y - r, r * 2, r * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color ? '#14161d' : '#e8eef6'; ctx.font = `700 ${Math.round(r * 1.4)}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(g), x, y + 0.5);
  ctx.restore();
}

/** The rally point for new warbots: a little flag in your colour flying over the Outpost or Keep. */
function drawRallyMark(ctx, x, y, z) {
  const h = Math.max(12, z * 0.5), w = h * 0.55, wave = Math.sin(R.time * 4) * h * 0.04;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(10,12,16,0.85)'; ctx.lineWidth = Math.max(2.5, z * 0.07);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = Math.max(1.2, z * 0.035);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.fillStyle = PLAYER_COLORS[ME]; ctx.strokeStyle = 'rgba(10,12,16,0.85)'; ctx.lineWidth = Math.max(1, z * 0.03);
  ctx.beginPath(); ctx.moveTo(x, y - h); ctx.quadraticCurveTo(x + w * 0.5, y - h + wave - h * 0.05, x + w, y - h * 0.8 + wave);
  ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.62 - wave, x, y - h * 0.58); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Work under fire (b.uf): a small hard hat on an orange-ringed disc, at the building's top right. */
function drawUfMark(ctx, x, y, z) {
  const r = Math.max(5, z * 0.15);
  ctx.save();
  ctx.fillStyle = 'rgba(14,15,20,0.85)'; ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = Math.max(1.2, r * 0.22);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffc457';
  ctx.beginPath(); ctx.arc(x, y + r * 0.2, r * 0.5, Math.PI, 0); ctx.closePath(); ctx.fill(); // (the dome)
  ctx.fillRect(x - r * 0.68, y + r * 0.2, r * 1.36, r * 0.18); // (the brim)
  ctx.restore();
}

function drawBadge(ctx, b, x, y, z) {
  let kind = null;
  if (b.prio === 'high') kind = 'up';
  else if (b.prio === 'low') kind = 'down';
  else if (b.gprio === 'high') kind = 'up';
  else if (b.gprio === 'low') kind = 'down';
  else if (b.smode === 'fill') kind = 'in';
  else if (b.smode === 'empty') kind = 'out';
  else if (b.reject) kind = 'filter';
  if (!kind) return;
  const r = Math.max(5, z * 0.15);
  ctx.fillStyle = 'rgba(14,15,20,0.85)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kind === 'up' ? '#ffc457' : kind === 'down' ? '#9ba4b4' : kind === 'out' ? '#ff8a3d' : '#38d4ff';
  ctx.lineWidth = Math.max(1.5, r * 0.28);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const k = r * 0.5;
  ctx.beginPath();
  if (kind === 'up') { ctx.moveTo(x - k, y + k * 0.4); ctx.lineTo(x, y - k * 0.6); ctx.lineTo(x + k, y + k * 0.4); }
  else if (kind === 'down') { ctx.moveTo(x - k, y - k * 0.4); ctx.lineTo(x, y + k * 0.6); ctx.lineTo(x + k, y - k * 0.4); }
  else if (kind === 'in') { ctx.moveTo(x, y - k); ctx.lineTo(x, y + k * 0.7); ctx.moveTo(x - k * 0.7, y); ctx.lineTo(x, y + k * 0.7); ctx.lineTo(x + k * 0.7, y); }
  else if (kind === 'out') { ctx.moveTo(x, y + k); ctx.lineTo(x, y - k * 0.7); ctx.moveTo(x - k * 0.7, y); ctx.lineTo(x, y - k * 0.7); ctx.lineTo(x + k * 0.7, y); }
  else { ctx.moveTo(x - k, y - k * 0.6); ctx.lineTo(x + k, y - k * 0.6); ctx.lineTo(x + k * 0.2, y + k * 0.1); ctx.lineTo(x + k * 0.2, y + k * 0.8); ctx.lineTo(x - k * 0.2, y + k * 0.6); ctx.lineTo(x - k * 0.2, y + k * 0.1); ctx.closePath(); }
  ctx.stroke();
}

function drawRanges(ctx, type, x, y, ox, oy, z, owner) {
  const def = BDEFS[type];
  if (def.t2 && typeof t2Ranges === 'function') { t2Ranges(ctx, type, x, y, ox, oy, z, owner); return; } // (stage 2's reach rings: js/terraform2.js)
  if ((def.rsv || def.lvl) && typeof t5Ranges === 'function') { t5Ranges(ctx, type, x, y, ox, oy, z, owner); return; } // (stage 5: the basin a Reservoir fills, a Leveller's reach: js/terraform5.js)
  if (def.t3 && typeof t3Ranges === 'function' && t3Ranges(ctx, type, x, y, ox, oy, z, owner)) return; // (stage 3's: a Seam Drill's survey, a Seed Mast's beds, a Thermal Plant's hot ground; js/terraform3.js)
  if (def.lift) { // (the Orbital Lift: the Generators' reach round its pad, and its fall line: the site's, or the one being placed)
    const c = bCentre({ type, x, y }), cx = ox + c.x * z, cy = oy + c.y * z, b = getE(S.bAt[tIdx(x, y)]);
    ctx.strokeStyle = 'rgba(255,205,110,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, (LIFT.reach + 1.5) * z, 0, Math.PI * 2); ctx.stroke();
    const placed = b && !b.dead && BDEFS[b.type].lift && b.x === x && b.y === y;
    const d = placed ? b.lfDir || 0 : typeof UI !== 'undefined' ? liftDirOf(UI.liftDir) : 0;
    drawLiftLine(ctx, ox, oy, z, x, y, d, placed || !R.ghost || !!R.ghost.ok);
    return;
  }
  if (def.city) { // (Arrival City: its bonus's reach round its middle, and the land it holds)
    const c = bCentre({ type, x, y }), cx = ox + c.x * z, cy = oy + c.y * z;
    ctx.fillStyle = 'rgba(255,214,140,0.08)'; ctx.strokeStyle = 'rgba(255,214,140,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([z * 0.4, z * 0.25]);
    ctx.beginPath(); ctx.arc(cx, cy, CITY.reach * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = PLAYER_COLORS[owner || 0] || '#fff'; ctx.lineWidth = 1.5; ctx.globalAlpha *= 0.7;
    ctx.beginPath(); ctx.arc(cx, cy, (CITY.land + 0.5) * z, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha /= 0.7;
    return;
  }
  if (def.atmos) { // (the Atmosphere Engine: its four stages' circles round its middle, and its Generators' reach)
    const c = bCentre({ type, x, y }), cx = ox + c.x * z, cy = oy + c.y * z, b = getE(S.bAt[tIdx(x, y)]), st = b && BDEFS[b.type].atmos ? b.aeStage || 0 : 0;
    ctx.lineWidth = 1.5; ctx.setLineDash([z * 0.4, z * 0.25]);
    for (let k = 0; k < 4; k++) { ctx.strokeStyle = ['rgba(200,225,240,0.75)', 'rgba(127,214,255,0.8)', 'rgba(143,224,138,0.8)', 'rgba(63,191,90,0.85)'][k]; ctx.globalAlpha *= k < st ? 1 : 0.5; ctx.beginPath(); ctx.arc(cx, cy, ATMOS.r[k] * z, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha /= k < st ? 1 : 0.5; }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,205,110,0.7)'; ctx.beginPath(); ctx.arc(cx, cy, (ATMOS.reach + def.foot / 2) * z, 0, Math.PI * 2); ctx.stroke();
    return;
  }
  if (def.sunder) { // (its power's reach round the square, and a Quake's reach, faint)
    const c = bCentre({ type, x, y }), cx = ox + c.x * z, cy = oy + c.y * z;
    ctx.strokeStyle = 'rgba(255,205,110,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, (SUNDER.reach + def.foot / 2) * z, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,150,90,0.35)'; ctx.setLineDash([z * 0.5, z * 0.4]); ctx.beginPath(); ctx.arc(cx, cy, SUNDER.range * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    return;
  }
  if (def.dome || def.lance) {
    const c = bCentre({ type, x, y }), cx = ox + c.x * z, cy = oy + c.y * z;
    if (def.dome) { ctx.fillStyle = 'rgba(120,200,255,0.07)'; ctx.strokeStyle = 'rgba(150,215,255,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([z * 0.4, z * 0.25]); ctx.beginPath(); ctx.arc(cx, cy, DOME.radius * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); }
    // the power it needs: its reach round the square, where Generators (or the Lance's Reactor) count
    const r = (def.dome ? DOME.reach : LANCE.reach) + (def.foot / 2);
    ctx.strokeStyle = 'rgba(255,205,110,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r * z, 0, Math.PI * 2); ctx.stroke();
    const b = getE(S.bAt[tIdx(x, y)]);
    if (def.lance && b && b.lAim && b.lOn && (owner === ME || !foes(owner, ME))) drawLanceLine(ctx, ox, oy, z, b, b.lAim[0], b.lAim[1], false);
    return;
  }
  const r = def.gather || def.plant ? def.radius + 0.5 : def.burner ? def.burner.radius + 0.5 : def.range ? turretRange({ type, owner: owner || 0 }) : def.missile ? def.missile.range : def.mil ? def.terr : 0;
  if (def.minRange) { // a Mortar Pit's blind zone
    ctx.strokeStyle = 'rgba(255,140,140,0.5)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ox + (x + 0.5) * z, oy + (y + 0.5) * z, def.minRange * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  if (!r) return;
  const cx = ox + (x + 0.5) * z, cy = oy + (y + 0.5) * z;
  const hostile = def.range || def.missile;
  ctx.fillStyle = hostile ? 'rgba(255,90,90,0.08)' : def.burner ? 'rgba(255,196,80,0.1)' : 'rgba(255,255,255,0.09)';
  ctx.strokeStyle = hostile ? 'rgba(255,140,140,0.7)' : def.burner ? 'rgba(255,205,110,0.85)' : 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (def.gather) {
    // Highlight the nodes this building can reach.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    const rad = def.radius, r2 = rad * rad + 0.3;
    for (let j = Math.max(0, y - rad); j <= Math.min(S.H - 1, y + rad); j++) {
      for (let i = Math.max(0, x - rad); i <= Math.min(S.W - 1, x + rad); i++) {
        if (S.res[j * S.W + i] === gatherRes(type) && dist2(i, j, x, y) <= r2) {
          ctx.beginPath(); ctx.arc(ox + (i + 0.5) * z, oy + (j + 0.5) * z, z * 0.42, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
  }
}

/**
 * A Generator selected (or being placed): amber corner brackets and a spark on every building it powers
 * (its owner's factories, Refineries, Oil Pumps and Bot Foundries within reach), drawn over the buildings.
 */
/**
 * A Keep's aura (KEEP.aura tiles round tile (x, y)): a dashed team-coloured ring, and a small shield badge on each
 * Wall, Gate and defence of its owner's it covers.
 */
function drawKeepAura(ctx, x, y, owner, ox, oy, z) {
  const col = PLAYER_COLORS[owner || 0], r2 = KEEP.aura * KEEP.aura;
  ctx.save();
  ctx.strokeStyle = col; ctx.globalAlpha = 0.8; ctx.lineWidth = Math.max(2, z * 0.05); ctx.setLineDash([z * 0.3, z * 0.18]);
  ctx.beginPath(); ctx.arc(ox + (x + 0.5) * z, oy + (y + 0.5) * z, KEEP.aura * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  for (const c of S.buildings) {
    if (c.dead || c.owner !== (owner || 0) || (c.x === x && c.y === y) || dist2(c.x, c.y, x, y) > r2) continue;
    const d = BDEFS[c.type];
    if (!d.barrier && !['turret', 'minigun', 'bunker', 'mortar', 'flak', 'disruptor'].includes(c.type)) continue;
    const bx = ox + (c.x + 0.78) * z, by = oy + (c.y + 0.2) * z, r = Math.max(5, z * 0.14);
    ctx.fillStyle = 'rgba(10,12,16,0.75)'; ctx.beginPath(); ctx.arc(bx, by, r * 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); // a shield
    ctx.moveTo(bx, by - r); ctx.lineTo(bx + r * 0.8, by - r * 0.6); ctx.lineTo(bx + r * 0.65, by + r * 0.35); ctx.lineTo(bx, by + r); ctx.lineTo(bx - r * 0.65, by + r * 0.35); ctx.lineTo(bx - r * 0.8, by - r * 0.6); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawBoosted(ctx, type, x, y, owner, ox, oy, z) {
  const def = BDEFS[type];
  if (!def || !def.burner) return;
  const r2 = def.burner.radius * def.burner.radius, k = z * 0.26, pulse = 0.8 + 0.2 * Math.sin((R.time || 0) * 4);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const c of S.buildings) {
    if (c.dead || c.owner !== (owner || 0) || !(BDEFS[c.type].work || BDEFS[c.type].t3pow) || dist2(c.x, c.y, x, y) > r2 || (c.x === x && c.y === y)) continue;
    const x0 = ox + c.x * z - z * 0.06, y0 = oy + c.y * z - z * 0.06, x1 = x0 + z * 1.12, y1 = y0 + z * 1.12;
    const corners = () => {
      ctx.beginPath();
      ctx.moveTo(x0, y0 + k); ctx.lineTo(x0, y0); ctx.lineTo(x0 + k, y0);
      ctx.moveTo(x1 - k, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + k);
      ctx.moveTo(x1, y1 - k); ctx.lineTo(x1, y1); ctx.lineTo(x1 - k, y1);
      ctx.moveTo(x0 + k, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - k);
      ctx.stroke();
    };
    ctx.strokeStyle = 'rgba(20,14,4,0.55)'; ctx.lineWidth = Math.max(4, z * 0.12); corners();
    ctx.strokeStyle = `rgba(255,205,110,${pulse})`; ctx.lineWidth = Math.max(2, z * 0.065); corners();
    // A lightning-bolt badge on the top-left corner: this one is powered.
    const bx = x0 + z * 0.02, by = y0 + z * 0.02, br = Math.max(6, z * 0.15);
    ctx.fillStyle = 'rgba(28,20,6,0.85)';
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,205,110,${pulse})`; ctx.lineWidth = Math.max(1, z * 0.025); ctx.stroke();
    const u = br * 0.75;
    ctx.fillStyle = '#ffd36e';
    ctx.beginPath();
    ctx.moveTo(bx + u * 0.25, by - u); ctx.lineTo(bx - u * 0.55, by + u * 0.15); ctx.lineTo(bx - u * 0.02, by + u * 0.15);
    ctx.lineTo(bx - u * 0.3, by + u); ctx.lineTo(bx + u * 0.55, by - u * 0.2); ctx.lineTo(bx + u * 0.05, by - u * 0.2); ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Picking a beach for a landing: the spot under the pointer, and the one picked (with an anchor-like marker). */
function drawLandingPick(ctx, ox, oy, z) {
  const f = getE(typeof UI !== 'undefined' ? UI.landFerry : 0);
  if (!f) return;
  for (const [spot, picked] of [[R.aimHover, false], [R.landAt, true]]) {
    if (!spot) continue;
    const ok = !landingBlocked(ME, f, spot.i, spot.j), x = ox + spot.i * z, y = oy + spot.j * z;
    ctx.strokeStyle = !ok ? 'rgba(255,107,107,0.9)' : picked ? '#9dffb8' : 'rgba(157,255,184,0.6)';
    ctx.lineWidth = picked ? Math.max(2.5, z * 0.08) : 2;
    ctx.setLineDash(picked ? [] : [z * 0.15, z * 0.1]);
    ctx.strokeRect(x + 2, y + 2, z - 4, z - 4);
    ctx.setLineDash([]);
    if (picked && ok) {
      ctx.fillStyle = 'rgba(157,255,184,0.18)'; ctx.fillRect(x + 2, y + 2, z - 4, z - 4);
      ctx.fillStyle = '#9dffb8';
      ctx.beginPath(); ctx.moveTo(x + z * 0.5, y + z * 0.2); ctx.lineTo(x + z * 0.68, y + z * 0.5); ctx.lineTo(x + z * 0.5, y + z * 0.42); ctx.lineTo(x + z * 0.32, y + z * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillRect(x + z * 0.47, y + z * 0.42, z * 0.06, z * 0.38);
    }
  }
}

/**
 * Aiming a Missile Silo: its range ring on the ground (everything outside it dimmed), and a target
 * marker with the blast radius where you tapped (or where the mouse points).
 */
function drawAim(ctx, ox, oy, z) {
  const silo = getE(typeof UI !== 'undefined' ? UI.aimSilo : 0);
  if (!silo) return;
  if (BDEFS[silo.type].lance) { const sp = R.aim || R.aimHover; if (sp && !lanceAimBlocked(silo, sp.i, sp.j)) drawLanceLine(ctx, ox, oy, z, silo, sp.i, sp.j, true); return; }
  if (BDEFS[silo.type].sunder) { drawSunderAim(ctx, ox, oy, z, silo); return; }
  if (BDEFS[silo.type].atmos) { drawStormAim(ctx, ox, oy, z, silo); return; }
  if (BDEFS[silo.type].lvl) { drawRanges(ctx, silo.type, silo.x, silo.y, ox, oy, z, silo.owner); return; } // (a Leveller's aim: its reach and the hill under the pointer or tapped, t5Ranges in js/terraform5.js; not a missile's reticle)
  const nuke = !!BDEFS[silo.type].nukeSilo;
  const md = nuke ? { range: NUKE.range, splash: NUKE.radius } : BDEFS.silo.missile;
  const cx = ox + (silo.x + 0.5) * z, cy = oy + (silo.y + 0.5) * z, rr = md.range * z;
  ctx.save();
  ctx.fillStyle = 'rgba(8,8,12,0.45)';
  ctx.beginPath(); ctx.rect(0, 0, R.w, R.h); ctx.arc(cx, cy, rr, 0, Math.PI * 2, true); ctx.fill('evenodd');
  ctx.restore();
  ctx.fillStyle = 'rgba(255,90,90,0.07)';
  ctx.strokeStyle = 'rgba(255,120,120,0.95)';
  ctx.lineWidth = Math.max(2, z * 0.08);
  ctx.setLineDash([z * 0.5, z * 0.3]);
  ctx.lineDashOffset = -R.time * z;
  ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
  const spot = R.aim || R.aimHover;
  if (!spot) return;
  const t = nuke ? null : missileTargetAt(silo.owner, spot.i, spot.j);
  const tx = (t ? t.x : spot.i) + 0.5, ty = (t ? t.y : spot.j) + 0.5;
  const ok = dist(silo.x, silo.y, tx - 0.5, ty - 0.5) <= md.range;
  const px = ox + tx * z, py = oy + ty * z;
  const col = !ok ? 'rgba(200,200,200,0.8)' : R.aim ? '#ff4b4b' : 'rgba(255,140,120,0.85)';
  // Flight path, blast radius and crosshair.
  ctx.strokeStyle = ok ? 'rgba(255,207,74,0.7)' : 'rgba(200,200,200,0.4)';
  ctx.lineWidth = Math.max(1.5, z * 0.05);
  ctx.setLineDash([z * 0.2, z * 0.2]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo((cx + px) / 2, Math.min(cy, py) - 3 * z, px, py); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = ok ? 'rgba(255,75,75,0.18)' : 'rgba(200,200,200,0.12)';
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(2, z * 0.07);
  ctx.beginPath(); ctx.arc(px, py, md.splash * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const k = Math.max(6, z * 0.6);
  ctx.beginPath();
  ctx.moveTo(px - k, py); ctx.lineTo(px - k * 0.35, py); ctx.moveTo(px + k * 0.35, py); ctx.lineTo(px + k, py);
  ctx.moveTo(px, py - k); ctx.lineTo(px, py - k * 0.35); ctx.moveTo(px, py + k * 0.35); ctx.lineTo(px, py + k);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(px, py, k * 0.7, 0, Math.PI * 2); ctx.stroke();
}

/** Your rally flags, with how many warbots hold each one. */
/** A supply crate (side s px) marked with the colour of the good in it. */
/** A small crate of good g (made once per good, 40 px): a steel frame, a dark body, the good's colour on its lid, lit
 * from the top left with a soft shadow down-right. */
const GOODS_CRATES = {};
function goodsCrate(g) {
  if (GOODS_CRATES[g]) return GOODS_CRATES[g];
  const n = 40, c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d'), col = (GOOD[g] && GOOD[g].color) || '#c0c6cc';
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(10, 11, 26, 26); // shadow
  x.fillStyle = '#16191e'; x.fillRect(6, 6, 28, 28);
  const fr = x.createLinearGradient(6, 6, 34, 34); fr.addColorStop(0, '#c7ced5'); fr.addColorStop(1, '#4a5058');
  x.fillStyle = fr; x.fillRect(7, 7, 26, 26);
  x.fillStyle = col; x.fillRect(10, 10, 20, 20);
  const sh = x.createLinearGradient(10, 10, 30, 30); sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  x.fillStyle = sh; x.fillRect(10, 10, 20, 20);
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(19, 10, 2, 20); // the lid's seam
  x.fillStyle = '#e8ecef'; for (const [a, b] of [[8, 8], [30, 8], [8, 30], [30, 30]]) x.fillRect(a, b, 2, 2); // corner bolts
  return (GOODS_CRATES[g] = c);
}

/**
 * Loading and unloading (drawing only): when a robot's load changes, its arm lifts the crate from in front of it onto
 * its back (or sets it down in front), over HAUL.dur seconds. Watched from the robots' `carry` alone; nothing is kept
 * in S.
 */
const HAUL = { seen: new Map(), moves: new Map(), hide: new Set(), dur: 0.65, of: null };
function drawHaulMove(ctx, u, sx, sy, z) {
  if (HAUL.of !== S) { HAUL.of = S; HAUL.seen.clear(); HAUL.moves.clear(); HAUL.hide.clear(); }
  const was = HAUL.seen.get(u.id), now = u.carry || null;
  HAUL.seen.set(u.id, now);
  if (was !== undefined && was !== now && (now || was)) HAUL.moves.set(u.id, { t0: R.time, good: now || was, up: !!now });
  const m = HAUL.moves.get(u.id);
  HAUL.hide.delete(u.id);
  if (!m) return;
  const f = (R.time - m.t0) / HAUL.dur;
  if (f >= 1 || f < 0) { HAUL.moves.delete(u.id); return; }
  if (m.up) HAUL.hide.add(u.id); // (its top crate is the one on the move)
  const fc = u.face || 0, s = z, ax = sx + Math.cos(fc) * s * 0.42, ay = sy + Math.sin(fc) * s * 0.42 + s * 0.04, bx = sx, by = sy - s * 0.3;
  const k = smoothstep01(m.up ? f : 1 - f), x = ax + (bx - ax) * k, y = ay + (by - ay) * k - Math.sin(Math.PI * k) * s * 0.22;
  if (z >= 14) drawToolArm(ctx, sx + Math.cos(fc) * s * 0.06, sy + Math.sin(fc) * s * 0.06, x, y + s * 0.04, z, 0.6);
  const c = s * 0.1 * (1 + 0.15 * Math.sin(Math.PI * k));
  ctx.save(); if (!m.up && f > 0.8) ctx.globalAlpha *= (1 - f) / 0.2;
  ctx.drawImage(goodsCrate(m.good), x - c * 1.25, y - c * 1.25, c * 2.5, c * 2.5);
  ctx.restore();
  drawWorkTool(ctx, 'gripper', x - Math.cos(fc) * c * 0.2, y + c * 0.9, fc - Math.PI / 2, z * 0.1);
}

function drawCrate(ctx, cx, cy, s, g) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(cx - s / 2 + s * 0.12, cy - s / 2 + s * 0.12, s, s);
  ctx.fillStyle = '#9a6b3c';
  ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
  ctx.strokeStyle = '#5b3c1e';
  ctx.lineWidth = Math.max(1, s * 0.1);
  ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
  ctx.beginPath(); ctx.moveTo(cx - s / 2, cy - s / 2); ctx.lineTo(cx + s / 2, cy + s / 2); ctx.stroke();
  ctx.fillStyle = (GOOD[g] && GOOD[g].color) || '#fff';
  ctx.beginPath(); ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2); ctx.fill();
}

/**
 * The Pathfinder's hull (a mission landmark, Seed Vault): a long white lander hull lying half-buried in the dunes, its
 * Accord stripe faded, a vault hatch open in its side, drift sand banked against it. Drawn in code.
 */
function drawPathfinderHull(ctx, ox, oy, z) {
  const x = ox + (S.mission.hullX + 0.5) * z, y = oy + (S.mission.hullY + 0.5) * z, w = z * 2.6, h = z * 0.95;
  ctx.save();
  ctx.fillStyle = 'rgba(30,20,10,0.3)'; ctx.beginPath(); ctx.ellipse(x + z * 0.2, y + z * 0.35, w * 1.05, h * 0.75, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, y); ctx.rotate(-0.25);
  const g = ctx.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, '#f2f0ea'); g.addColorStop(0.55, '#c9c5bb'); g.addColorStop(1, '#8f897d');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, Math.PI, 0); ctx.lineTo(w, h * 0.15); ctx.lineTo(-w, h * 0.15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(90,110,150,0.55)'; ctx.fillRect(-w * 0.75, -h * 0.42, w * 1.4, h * 0.12); // (the faded Accord stripe)
  ctx.fillStyle = '#2a2622'; ctx.fillRect(-w * 0.12, -h * 0.25, w * 0.26, h * 0.35); // (the vault hatch, open)
  ctx.fillStyle = 'rgba(214,186,140,0.9)'; ctx.beginPath(); ctx.ellipse(-w * 0.55, h * 0.15, w * 0.6, h * 0.35, 0.1, Math.PI, 0); ctx.fill(); ctx.beginPath(); ctx.ellipse(w * 0.7, h * 0.18, w * 0.45, h * 0.3, -0.1, Math.PI, 0); ctx.fill();
  ctx.restore();
}

/** Loot piles: a few crates (more for a bigger pile) with a count, fading in their last half minute. */
function drawLoot(ctx, ox, oy, z, inView) {
  if (!S.loot || !S.loot.length) return;
  for (const l of S.loot) {
    if (!inView(l.x, l.y, 1)) continue;
    const n = lootLeft(l);
    if (n <= 0) continue;
    const kinds = Object.keys(l.goods).filter((g) => l.goods[g] > 0);
    const cx = ox + (l.x + 0.5) * z, cy = oy + (l.y + 0.5) * z, s = z * 0.26;
    ctx.globalAlpha = clamp((l.until - S.time) / 30, 0.35, 1);
    const spots = [[-0.18, 0.1], [0.16, 0.12], [0, -0.1], [-0.2, -0.16], [0.2, -0.14]];
    for (let k = 0; k < Math.min(spots.length, 1 + Math.floor(n / 4)); k++) drawCrate(ctx, cx + spots[k][0] * z, cy + spots[k][1] * z, s, kinds[k % kinds.length]);
    ctx.globalAlpha = 1;
    if (z >= 14) {
      ctx.font = `700 ${Math.max(9, z * 0.24)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(String(n), cx, cy - z * 0.3);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(String(n), cx, cy - z * 0.3);
    }
  }
}

function drawRallies(ctx, ox, oy, z) {
  for (const r of S.rallies) {
    if (r.owner !== ME || R.clean) continue;
    const x = ox + r.x * z, y = oy + r.y * z;
    const n = rallyMembers(r.id).length;
    const ag = r.grp ? agById(r.grp) : null;
    if (ag) { drawAgFlag(ctx, x, y, z, ag, n); continue; } // (an Army Group's flag: see drawAgFlag)
    const art = ART.rally;
    if (art) drawArt(ctx, art, x, y - z * 0.3, z * 0.9);
    else {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = Math.max(2, z * 0.08);
      ctx.beginPath(); ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + 1, y - z * 0.75 + 1); ctx.stroke();
      ctx.strokeStyle = '#eef2f6'; ctx.lineWidth = Math.max(1.5, z * 0.06);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - z * 0.75); ctx.stroke();
      const wave = Math.sin(R.time * 5) * z * 0.04;
      ctx.fillStyle = PLAYER_COLORS[ME];
      ctx.beginPath(); ctx.moveTo(x, y - z * 0.75); ctx.lineTo(x + z * 0.45, y - z * 0.62 + wave); ctx.lineTo(x, y - z * 0.48); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(x + 2, y + 2, z * 0.18, z * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = `800 ${Math.max(10, z * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.fillStyle = '#ffffff';
    ctx.strokeText(String(n), x + z * 0.12, y - z * 0.05);
    ctx.fillText(String(n), x + z * 0.12, y - z * 0.05);
  }
}

/**
 * The selected warbots' Shift-queued orders (u.oq: queueTick in sim.js), as other strategy games show a waypoint
 * queue: a line from each robot to the step under way, then on from step to step (drawn once for robots sharing a
 * queue), and a marker at each: red for an attack or hunt, green for a move, white for a garrison or Repair Station.
 */
const OQ_COLORS = { a: '#ff5a6e', h: '#ff5a6e', m: '#7dffa0', g: '#eef2f6', r: '#eef2f6' };
function oqPoint(st) {
  if (st[0] === 'm') return [st[1] + 0.5, st[2] + 0.5];
  const e = getE(st[1]);
  if (!e || e.dead) return null;
  if (BOTS[e.type]) return [e.x, e.y];
  const F = (BDEFS[e.type] && BDEFS[e.type].foot) || 1;
  return [e.x + F / 2, e.y + F / 2];
}
function drawOrderQueues(ctx, ox, oy, z) {
  if (typeof UI === 'undefined' || R.clean || !UI.sel || !UI.sel.length) return;
  const chains = new Map();
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([z * 0.22, z * 0.16]);
  ctx.lineWidth = Math.max(1.2, z * 0.05);
  let n = 0;
  for (const id of UI.sel) {
    const u = getE(id);
    if (!u || u.dead || u.owner !== ME || !u.oq || !u.oq.length) continue;
    const p0 = oqPoint(u.oq[0]);
    if (!p0) continue;
    if (!u.inside && n++ < 80) { // (a line from the robot to the step under way)
      ctx.strokeStyle = OQ_COLORS[u.oq[0][0]] + '99';
      ctx.beginPath(); ctx.moveTo(ox + u.x * z, oy + u.y * z); ctx.lineTo(ox + p0[0] * z, oy + p0[1] * z); ctx.stroke();
    }
    const key = u.oq.map((st) => st.join(',')).join(';');
    if (!chains.has(key)) chains.set(key, u.oq);
  }
  for (const q of chains.values()) {
    let prev = null;
    for (let k = 0; k < q.length; k++) {
      const p = oqPoint(q[k]);
      if (!p) continue;
      const x = ox + p[0] * z, y = oy + p[1] * z, c = OQ_COLORS[q[k][0]];
      if (prev) { ctx.strokeStyle = c + 'cc'; ctx.setLineDash([z * 0.22, z * 0.16]); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(x, y); ctx.stroke(); }
      ctx.setLineDash([]);
      const rr = Math.max(4, z * 0.22);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(x, y, rr + 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(1.5, z * 0.06);
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
      if (q[k][0] === 'a' || q[k][0] === 'h') { // (a cross: something to destroy)
        ctx.beginPath(); ctx.moveTo(x - rr * 0.6, y - rr * 0.6); ctx.lineTo(x + rr * 0.6, y + rr * 0.6); ctx.moveTo(x + rr * 0.6, y - rr * 0.6); ctx.lineTo(x - rr * 0.6, y + rr * 0.6); ctx.stroke();
      } else { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, rr * 0.35, 0, Math.PI * 2); ctx.fill(); }
      ctx.lineWidth = Math.max(1.2, z * 0.05);
      prev = [x, y];
    }
  }
  ctx.restore();
}

/** An Army Group's flag: a pennant in its colour with its badge number, and how many hold it. */
function drawAgFlag(ctx, x, y, z, g, n) {
  const c = AGROUP.colors[g.n - 1], h = z * 0.8, wave = Math.sin(R.time * 5 + g.n) * z * 0.04;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 2, y + 2, z * 0.2, z * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = Math.max(2.5, z * 0.08);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.strokeStyle = '#eef2f6'; ctx.lineWidth = Math.max(1.5, z * 0.05);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.fillStyle = c; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + z * 0.52, y - h + z * 0.05 + wave); ctx.lineTo(x + z * 0.5, y - h + z * 0.33 + wave); ctx.lineTo(x, y - h + z * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#14161d'; ctx.font = `800 ${Math.max(9, z * 0.24)}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(g.n), x + z * 0.24, y - h + z * 0.17 + wave * 0.5);
  if (n) {
    ctx.font = `800 ${Math.max(10, z * 0.28)}px system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.fillStyle = '#ffffff';
    ctx.strokeText(String(n), x + z * 0.12, y - z * 0.05); ctx.fillText(String(n), x + z * 0.12, y - z * 0.05);
  }
  ctx.restore();
}

/**
 * Army Groups' plans on the map: the group whose panel is open, the one being given points (with those picked so far)
 * and any whose units are all selected: a Patrol's loop, an Attack's waypoints from the flag on, a Defend area's circle,
 * a Follow's line to the group it follows. Dashed, in the group's colour, the points numbered.
 */
function drawAgPlans(ctx, ox, oy, z) {
  if (typeof UI === 'undefined' || R.clean || !S.agroups || !S.agroups.length) return;
  const show = new Map();
  if (UI.sheetKind === 'agroup') show.set(UI.sheetFor, null);
  if (UI.agPick && UI.agPick.k !== 'home') show.set(UI.agPick.g, UI.agPick);
  if (UI.sel && UI.sel.length) for (const g of agList(ME)) { const ids = agMembers(g).map((u) => u.id); if (ids.length && ids.every((id) => UI.selSet && UI.selSet.has(id))) show.set(g.id, show.get(g.id) || null); }
  if (cmdViewOn()) for (const g of agList(ME)) if (!show.has(g.id)) show.set(g.id, null); // (the command view: every group's)
  for (const [id, pick] of show) {
    const g = agById(id); if (!g || g.owner !== ME) continue;
    const r = rallyById(g.flag), c = AGROUP.colors[g.n - 1];
    const k = pick ? pick.k : g.ord.k, pts = pick ? pick.pts : g.ord.pts;
    const P = (p) => [ox + (p[0] + 0.5) * z, oy + (p[1] + 0.5) * z];
    ctx.save();
    ctx.lineWidth = Math.max(2, z * 0.07); ctx.setLineDash([z * 0.3, z * 0.2]); ctx.strokeStyle = c; ctx.fillStyle = c;
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 3;
    if (k === 'defend' || k === 'raid') {
      const at = pick ? null : g.ord.pts.length ? P(g.ord.pts[0]) : r ? [ox + r.x * z, oy + r.y * z] : null;
      const rad = pick ? pick.r : g.ord.r || AGROUP.rad;
      if (at) { ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.arc(at[0], at[1], rad * z, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(at[0], at[1], rad * z, 0, Math.PI * 2); ctx.stroke(); }
      // (a Raid: crosshairs on its target, while it's going for one)
      if (at && k === 'raid' && !pick && r && (g.ord.at | 0) === 0 && g.ord.tk) {
        const tx = ox + r.x * z, ty = oy + r.y * z, q = Math.max(8, z * 0.45);
        ctx.setLineDash([]); ctx.lineWidth = Math.max(2, z * 0.06);
        ctx.beginPath(); ctx.arc(tx, ty, q, 0, Math.PI * 2);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(tx + a * q * 0.5, ty + b * q * 0.5); ctx.lineTo(tx + a * q * 1.5, ty + b * q * 1.5); }
        ctx.stroke();
      }
    } else if (k === 'patrol' || k === 'attack') {
      const ps = pts.map(P);
      const from = !pick && k === 'attack' && r ? (g.ord.done ? [] : [[ox + r.x * z, oy + r.y * z]]) : [];
      const line = k === 'attack' && !pick ? from.concat(ps.slice(g.ord.at | 0)) : ps;
      if (line.length > 1) {
        ctx.beginPath(); ctx.moveTo(line[0][0], line[0][1]);
        for (const q of line.slice(1)) ctx.lineTo(q[0], q[1]);
        if (k === 'patrol' && line.length > 2) ctx.closePath();
        else if (k === 'patrol' && line.length === 2) ctx.lineTo(line[0][0], line[0][1]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ps.forEach((q, i) => {
        const cur = !pick && i === (g.ord.at | 0);
        ctx.fillStyle = 'rgba(14,15,20,0.85)'; ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(7, z * 0.2), 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = cur ? 3 : 1.5; ctx.strokeStyle = c; ctx.stroke();
        ctx.shadowBlur = 0; ctx.fillStyle = c; ctx.font = `800 ${Math.max(9, z * 0.22)}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(k === 'attack' && i === ps.length - 1 ? '⚑' : String(i + 1), q[0], q[1] + 0.5);
      });
    } else if (k === 'follow' && r) {
      const G = agById(g.ord.g), R2 = G && rallyById(G.flag);
      if (R2) { ctx.beginPath(); ctx.moveTo(ox + r.x * z, oy + r.y * z); ctx.lineTo(ox + R2.x * z, oy + R2.y * z); ctx.stroke(); }
    }
    ctx.restore();
  }
}

/*
 * The command view (Army Groups, stage 2): zoomed out to CMDV.z or less, or switched on (Tab, or the minimap's Command
 * button: UI.cmdView), each of your groups shows as a banner over its units (or its flag, with none out): badge,
 * count, a health bar and its order in a word, with a line to its flag when that's away from them, and every group's
 * order drawn (drawAgPlans). Drawn on the map's canvas each frame from one pass over the robots; where each banner went
 * is kept (UI.cmdIcons) for the pointer: tap one for its panel, drag it onto the map for an Attack there (cmdGrab).
 */
const CMDV = { z: 13, w: 104, h: 46, pad: 6 };
const CMDV_WORD = { hold: 'Hold', defend: 'Defend', patrol: 'Patrol', attack: 'Attack', follow: 'Follow', raid: 'Raid' };
function cmdViewOn() {
  return typeof UI !== 'undefined' && !!UI.inGame && !R.clean && !UI.watch && !!S && !!S.agroups && S.agroups.length > 0 && (!!UI.cmdView || R.cam.z <= CMDV.z) && agList(ME).length > 0;
}
function drawCommandView(ctx, ox, oy, z) {
  if (typeof UI === 'undefined') return;
  UI.cmdIcons = [];
  if (!cmdViewOn()) return;
  const gs = agList(ME), at = new Map();
  for (const g of gs) at.set(g.id, { x: 0, y: 0, k: 0, n: 0, hp: 0, max: 0 });
  for (const u of S.bots) {
    if (u.dead || !u.grp || u.owner !== ME) continue;
    const a = at.get(u.grp); if (!a) continue;
    a.n++; a.hp += u.hp; a.max += u.maxHp;
    if (!u.inside) { a.x += u.x; a.y += u.y; a.k++; }
  }
  const W = CMDV.w, H = CMDV.h, placed = [];
  ctx.save();
  for (const g of gs) {
    const a = at.get(g.id), r = rallyById(g.flag), c = AGROUP.colors[(g.n - 1) % AGROUP.colors.length];
    const wx = a.k ? a.x / a.k : r ? r.x : 0, wy = a.k ? a.y / a.k : r ? r.y : 0;
    const px = ox + wx * z, py = oy + wy * z;
    // (its flag away from its units: a line there, an arrowhead at the end)
    if (r && a.k && dist2(wx, wy, r.x, r.y) > 2.25) {
      const fx = ox + r.x * z, fy = oy + r.y * z, an = Math.atan2(fy - py, fx - px), q = 9;
      ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 2.5; ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(fx - Math.cos(an) * q * 0.6, fy - Math.sin(an) * q * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx - Math.cos(an - 0.45) * q, fy - Math.sin(an - 0.45) * q); ctx.lineTo(fx - Math.cos(an + 0.45) * q, fy - Math.sin(an + 0.45) * q); ctx.closePath(); ctx.fill();
    }
    // The banner: over the spot, nudged clear of the ones already placed.
    let x = Math.round(clamp(px - W / 2, 4, R.w - W - 4)), y = Math.round(clamp(py - H - 12, 4, R.h - H - 4));
    for (let k = 0; k < 8 && placed.some((p) => x < p.x + W + 4 && x + W + 4 > p.x && y < p.y + H + 4 && y + H + 4 > p.y); k++) y = Math.min(R.h - H - 4, y + H + 6);
    placed.push({ x, y });
    const drag = UI.cmdDrag && UI.cmdDrag.n === g.n;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x + 2, y + 3, W, H);
    ctx.fillStyle = drag ? 'rgba(10,28,40,0.97)' : 'rgba(6,12,19,0.92)'; ctx.fillRect(x, y, W, H);
    ctx.strokeStyle = drag ? c : 'rgba(56,212,255,0.32)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
    ctx.fillStyle = c; ctx.fillRect(x, y, 3, H);
    // (a stalk down to the units)
    ctx.strokeStyle = 'rgba(56,212,255,0.5)'; ctx.beginPath(); ctx.moveTo(clamp(px, x + 8, x + W - 8), y + H); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.fill();
    // Badge: a diamond in the group's colour with its number.
    const bx = x + 20, by = y + 17;
    ctx.beginPath(); ctx.moveTo(bx, by - 11); ctx.lineTo(bx + 11, by); ctx.lineTo(bx, by + 11); ctx.lineTo(bx - 11, by); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0a0f15'; ctx.font = "700 13px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(g.n), bx, by + 0.5);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e6f5fb'; ctx.font = "700 13px ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
    ctx.fillText(`${a.n}/${g.size}`, x + 37, y + 11);
    ctx.fillStyle = g.paused ? '#ffcf4a' : '#9dbccb'; ctx.font = "600 11px 'Chakra Petch', system-ui, sans-serif";
    const word = g.paused ? 'Paused' : g.ord.k === 'raid' && (g.ord.at | 0) === 1 ? 'Pull out' : CMDV_WORD[g.ord.k] || '';
    ctx.fillText(word.toUpperCase(), x + 37, y + 26);
    // Health: a segmented bar.
    const hp = a.max ? a.hp / a.max : 0, seg = 8, sw = (W - 14) / seg;
    for (let k = 0; k < seg; k++) {
      ctx.fillStyle = (k + 0.5) / seg <= hp ? (hp >= 0.66 ? '#7dffa0' : hp >= 0.33 ? '#ffcf4a' : '#ff6b6b') : 'rgba(157,188,203,0.18)';
      ctx.fillRect(x + 7 + k * sw, y + H - 8, sw - 2, 4);
    }
    UI.cmdIcons.push({ n: g.n, x, y, w: W, h: H });
  }
  // Dragging a banner: a line to where it would attack.
  const d = UI.cmdDrag;
  if (d && d.moved) {
    const g = agByN(d.n), ic = UI.cmdIcons.find((q) => q.n === d.n);
    if (g && ic) {
      const c = AGROUP.colors[(g.n - 1) % AGROUP.colors.length];
      ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.setLineDash([10, 6]);
      ctx.beginPath(); ctx.moveTo(ic.x + ic.w / 2, ic.y + ic.h / 2); ctx.lineTo(d.x, d.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(d.x, d.y, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "700 12px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.fillStyle = '#fff';
      ctx.strokeText('ATTACK HERE', d.x, d.y - 22); ctx.fillText('ATTACK HERE', d.x, d.y - 22);
    }
  }
  ctx.restore();
}

/** Missiles fly in an arc: a shadow on the ground and the missile above it. */
function drawMissiles(ctx, ox, oy, z) {
  drawTrails(ctx, ox, oy, z); // smoke trails and exhaust (js/fx.js)
  drawNukeAfter(ctx, ox, oy, z); // (a nuclear strike's smoke column, lingering after the blast)
  for (const m of S.missiles) {
    if (m.nuke) { drawNukeFlight(ctx, m, ox, oy, z); continue; }
    if (m.bomb) {
      // A bomb: dropped from the bomber's height, falling onto its target, its shadow growing under it.
      const k = Math.min(1, m.t / m.dur), gx = ox + lerp(m.x0, m.x1, k) * z, gy = oy + lerp(m.y0, m.y1, k) * z, h = (1 - k * k) * 1.25 * z;
      ctx.fillStyle = `rgba(0,0,0,${0.15 + 0.25 * k})`; ctx.beginPath(); ctx.ellipse(gx, gy, z * (0.06 + 0.06 * k), z * (0.03 + 0.03 * k), 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(gx + h * 0.7, gy - h); ctx.rotate(Math.atan2(m.y1 - m.y0, m.x1 - m.x0));
      ctx.fillStyle = m.napalm ? '#5a4632' : '#2b2f33'; ctx.beginPath(); ctx.ellipse(0, 0, z * 0.16, z * (m.napalm ? 0.07 : 0.055), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = m.napalm ? '#ff9a3c' : PLAYER_COLORS[m.owner]; ctx.fillRect(-z * 0.03, -z * 0.055, z * 0.04, z * 0.11);
      ctx.fillStyle = '#4a5056'; ctx.fillRect(-z * 0.2, -z * 0.07, z * 0.05, z * 0.14);
      ctx.restore();
      continue;
    }
    if (m.rocket) {
      // A Howitzer's shell: a high arc, a dark shell with a glowing base (its tracer), and its shadow on the ground.
      const k = Math.min(1, m.t / m.dur), k2 = Math.min(1, (m.t + 0.04) / m.dur), hk = (q) => Math.sin(q * Math.PI) * ROCKET.arc;
      const gx = ox + lerp(m.x0, m.x1, k) * z, gy = oy + lerp(m.y0, m.y1, k) * z;
      const ang = Math.atan2((lerp(m.y0, m.y1, k2) - hk(k2)) - (lerp(m.y0, m.y1, k) - hk(k)), lerp(m.x0, m.x1, k2) - lerp(m.x0, m.x1, k));
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(gx, gy, z * 0.1, z * 0.04, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(gx, gy - hk(k) * z); ctx.rotate(ang);
      ctx.fillStyle = '#2a2d31'; ctx.beginPath(); ctx.ellipse(0, 0, z * 0.13, z * 0.055, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b08a4a'; ctx.fillRect(-z * 0.02, -z * 0.055, z * 0.035, z * 0.11);
      ctx.restore();
      continue;
    }
    if (m.shell) {
      // A mortar shell: a dark ball high on its arc, and its shadow on the ground.
      const k = Math.min(1, m.t / m.dur), gx = ox + lerp(m.x0, m.x1, k) * z, gy = oy + lerp(m.y0, m.y1, k) * z;
      const hgt = Math.sin(k * Math.PI) * 2.2 * z;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(gx, gy, z * 0.12, z * 0.05, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#23262c';
      ctx.beginPath(); ctx.arc(gx, gy - hgt, z * 0.1, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    const k = Math.min(1, m.t / m.dur), k2 = Math.min(1, (m.t + 0.05) / m.dur);
    const gx = ox + lerp(m.x0, m.x1, k) * z, gy = oy + lerp(m.y0, m.y1, k) * z;
    const hgt = Math.sin(k * Math.PI) * 2.5 * z;
    const ang = Math.atan2((lerp(m.y0, m.y1, k2) - Math.sin(k2 * Math.PI) * 2.5) - (lerp(m.y0, m.y1, k) - Math.sin(k * Math.PI) * 2.5),
      lerp(m.x0, m.x1, k2) - lerp(m.x0, m.x1, k));
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(gx, gy, z * 0.2, z * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    // Target marker so the defender sees where it will land.
    if (m.owner !== ME || k > 0.5) {
      ctx.strokeStyle = `rgba(255,90,90,${0.5 + 0.5 * Math.sin(R.time * 12)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ox + m.x1 * z, oy + m.y1 * z, z * 0.7, 0, Math.PI * 2); ctx.stroke();
    }
    const art = ART.missile;
    if (art) { drawArt(ctx, art, gx, gy - hgt, z * 0.7, ang); continue; }
    ctx.save(); ctx.translate(gx, gy - hgt); ctx.rotate(ang);
    ctx.fillStyle = '#ffcf4a';
    ctx.beginPath(); ctx.ellipse(-z * 0.32, 0, z * 0.16 + Math.random() * z * 0.05, z * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8dde4';
    ctx.fillRect(-z * 0.22, -z * 0.06, z * 0.36, z * 0.12);
    ctx.fillStyle = PLAYER_COLORS[m.owner];
    ctx.beginPath(); ctx.moveTo(z * 0.14, -z * 0.06); ctx.lineTo(z * 0.26, 0); ctx.lineTo(z * 0.14, z * 0.06); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

/*
 * The nuclear missile (the owner's redesign, Nov 26 2026): a long, slender ICBM drawn in code (icbmArt, a cached
 * sprite graded for the time of day like any art), in the Garrison look the owner chose from the design sheet: a
 * matte olive-drab body in three stages with darker separation bands, a rounded ogive nose in matte black behind a
 * yellow live-warhead band, white stencils (a serial block, a data plate, a small trefoil), dust on its underside,
 * four small fins at the base; a lighter rim along its lit side and a soft dark halo keep it readable on any ground. Its strike (drawNukeFlight), on the game's clock: the missile waits in its Silo while the warning lights
 * flash and steam vents, until NUKE_LAUNCH seconds before impact; then it climbs straight up on a long plume, off the
 * top of the screen, leaving a smoke column; in its last NUKE_FALL seconds it drops out of the sky onto the target,
 * glowing with re-entry. Only the look: the game still has it land NUKE.flight seconds after it was fired.
 */
const ICBM = { len: 1.85, dia: 0.155 };  // tiles: its length, and its body's width
const NUKE_FALL = 2;                      // (looks only) seconds it takes to come down onto the target
const ICBM_OUT = 0.24;                    // how much of it shows out of its Silo's open hatch while it waits (of its length)
/** Where the Nuclear Silo's shaft opens, from its square's middle (tiles), and its mouth's half-width and half-height. */
const NSILO_HOLE = { x: -0.042, y: -0.093, rx: 0.148, ry: 0.107 };

/** A soft white puff of steam (cached sprite). */
function steamPuff() {
  if (R.steamPuff) return R.steamPuff;
  const n = 64, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(244,246,248,0.85)'); gr.addColorStop(0.5, 'rgba(236,239,242,0.45)'); gr.addColorStop(1, 'rgba(230,234,238,0)');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  return (R.steamPuff = c);
}

/** The missile's sprite (nose to the right, in the middle of a square), made once: the Garrison look. */
function icbmArt() {
  if (R.icbm) return R.icbm;
  const N = 768, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), L = N * 0.94, D = L * ICBM.dia / ICBM.len, x0 = (N - L) / 2, cy = N / 2;
  const X = (f) => x0 + f * L;
  // its radius along its length (f: 0 at the nozzle, 1 at the tip): three stages, each a little narrower, then the ogive
  const rad = (f) => {
    if (f < 0.03) return D * (0.36 + 0.1 * f / 0.03);         // the nozzle bell
    if (f < 0.49) return D * 0.5;                            // first stage
    if (f < 0.505) return D * (0.5 - 0.03 * (f - 0.49) / 0.015);
    if (f < 0.715) return D * 0.47;                          // second stage
    if (f < 0.73) return D * (0.47 - 0.035 * (f - 0.715) / 0.015);
    if (f < 0.86) return D * 0.435;                          // third stage and the warhead bus
    // the nose: a rounded ogive (about 1.9 calibres), blunt at the tip as a re-entry shroud is
    const u = (1 - f) / 0.14;
    return D * 0.435 * Math.pow(Math.max(0, 2 * u - u * u), 0.6);
  };
  const body = (ctx) => {
    ctx.beginPath();
    const n = 220;
    for (let k = 0; k <= n; k++) { const f = k / n; ctx[k ? 'lineTo' : 'moveTo'](X(f), cy - rad(f)); }
    for (let k = n; k >= 0; k--) { const f = k / n; ctx.lineTo(X(f), cy + rad(f)); }
    ctx.closePath();
  };
  // the fins: two seen edge-on above and below, a third face-on (in front)
  const finPath = (sgn) => {
    g.beginPath();
    g.moveTo(X(0.035), cy + sgn * D * 0.48); g.lineTo(X(0.035), cy + sgn * D * 0.98); g.lineTo(X(0.075), cy + sgn * D * 0.98);
    g.lineTo(X(0.135), cy + sgn * D * 0.48); g.closePath();
  };
  const fin = (sgn) => {
    finPath(sgn);
    const gr = g.createLinearGradient(0, cy + sgn * D * 0.5, 0, cy + sgn * D);
    gr.addColorStop(0, sgn < 0 ? '#4b5338' : '#2f3424'); gr.addColorStop(1, sgn < 0 ? '#5d6646' : '#25291c');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(20,20,24,0.6)'; g.lineWidth = 1.2; g.stroke();
  };
  // a soft dark halo round the whole silhouette (about a screen pixel at normal zoom), so the olive body keeps its
  // edge on rust, desert and green ground alike
  g.save(); g.filter = 'blur(4px)'; g.fillStyle = g.strokeStyle = 'rgba(14,13,9,0.42)'; g.lineWidth = 9; g.lineJoin = 'round';
  body(g); g.fill(); g.stroke(); finPath(-1); g.fill(); g.stroke(); finPath(1); g.fill(); g.stroke();
  g.restore();
  fin(-1); fin(1);
  // the body in its flat colours: matte olive drab, darker separation bands, the dark nozzle and a matte black
  // re-entry body on the nose
  g.save(); body(g); g.clip();
  g.fillStyle = '#5b6444'; g.fillRect(0, 0, N, N);
  const band = (f0, f1, col) => { g.fillStyle = col; g.fillRect(X(f0), 0, X(f1) - X(f0), N); };
  band(0, 0.03, '#26282a');                 // nozzle
  band(0.03, 0.045, '#3c4232');             // aft skirt ring
  band(0.475, 0.51, '#363c2b');             // first separation band
  band(0.70, 0.735, '#363c2b');             // second
  band(0.86, 0.868, '#3a4030');             // the shroud joint
  band(0.9, 1.01, '#1f2120');               // the black re-entry body
  band(0.83, 0.845, '#d8b326');             // a yellow band: the warhead is live
  // white stencils: a serial block, a data plate and a small trefoil
  const ink = 'rgba(232,230,218,0.8)';
  g.fillStyle = ink;
  for (let k = 0; k < 6; k++) g.fillRect(X(0.2) + k * D * 0.13, cy - D * 0.06, D * 0.09, D * 0.12);
  g.fillRect(X(0.585), cy - D * 0.05, D * 0.55, D * 0.1); g.fillRect(X(0.585), cy + D * 0.1, D * 0.3, D * 0.07);
  const tx = X(0.355), r0 = D * 0.2;
  g.fillStyle = 'rgba(232,230,218,0.85)';
  for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 3; g.beginPath(); g.moveTo(tx, cy); g.arc(tx, cy, r0, a - Math.PI / 6, a + Math.PI / 6); g.closePath(); g.fill(); }
  g.beginPath(); g.arc(tx, cy, r0 * 0.24, 0, Math.PI * 2); g.fillStyle = '#5b6444'; g.fill();
  g.beginPath(); g.arc(tx, cy, r0 * 0.15, 0, Math.PI * 2); g.fillStyle = 'rgba(232,230,218,0.85)'; g.fill();
  // panel seams and rivet lines
  g.strokeStyle = 'rgba(30,34,22,0.45)'; g.lineWidth = 1.3;
  for (const f of [0.1, 0.22, 0.34, 0.6, 0.66, 0.775, 0.895]) { g.beginPath(); g.moveTo(X(f), 0); g.lineTo(X(f), N); g.stroke(); }
  g.fillStyle = 'rgba(30,34,22,0.5)';
  for (const f of [0.475, 0.51, 0.70, 0.735]) for (let k = -3; k <= 3; k++) { g.beginPath(); g.arc(X(f), cy + k * D * 0.12, 1.3, 0, Math.PI * 2); g.fill(); }
  // dust and scuffs on the lower side
  let gr = g.createLinearGradient(0, cy, 0, cy + D * 0.5);
  gr.addColorStop(0, 'rgba(150,120,80,0)'); gr.addColorStop(1, 'rgba(150,120,80,0.35)');
  g.fillStyle = gr; g.fillRect(0, cy, N, D);
  // shading round the body: lit from above, falling off to a dark underside; a faint sheen (it's matte) and a rim of
  // reflected light below
  g.globalCompositeOperation = 'multiply';
  gr = g.createLinearGradient(0, cy - D * 0.5, 0, cy + D * 0.5);
  gr.addColorStop(0, '#8a8884'); gr.addColorStop(0.18, '#ffffff'); gr.addColorStop(0.4, '#e4e2dd'); gr.addColorStop(0.72, '#9a9894'); gr.addColorStop(0.92, '#4e4d4b'); gr.addColorStop(1, '#666563');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'screen';
  gr = g.createLinearGradient(0, cy - D * 0.5, 0, cy + D * 0.5);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.3, 'rgba(255,255,255,0)'); gr.addColorStop(0.9, 'rgba(150,170,200,0)'); gr.addColorStop(1, 'rgba(150,170,200,0.18)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  // a slightly lighter rim along the lit side, following the profile, so its outline reads at normal zoom
  g.globalCompositeOperation = 'source-over';
  g.beginPath();
  for (let k = 0; k <= 220; k++) { const f = 0.035 + 0.915 * k / 220; g[k ? 'lineTo' : 'moveTo'](X(f), cy - rad(f) + D * 0.11); }
  g.strokeStyle = 'rgba(196,206,150,0.3)'; g.lineWidth = D * 0.09; g.lineJoin = 'round'; g.stroke();
  // grime toward the base (exhaust soot)
  gr = g.createLinearGradient(X(0.03), 0, X(0.2), 0);
  gr.addColorStop(0, 'rgba(40,34,30,0.55)'); gr.addColorStop(1, 'rgba(40,34,30,0)');
  g.fillStyle = gr; g.fillRect(X(0.03), 0, X(0.2) - X(0.03), N);
  g.restore();
  // the third fin, face-on, in front of the body
  g.beginPath();
  g.moveTo(X(0.035), cy - D * 0.07); g.lineTo(X(0.075), cy - D * 0.07); g.lineTo(X(0.135), cy - D * 0.02); g.lineTo(X(0.135), cy + D * 0.02);
  g.lineTo(X(0.075), cy + D * 0.07); g.lineTo(X(0.035), cy + D * 0.07); g.closePath();
  g.fillStyle = '#3c4430'; g.fill(); g.strokeStyle = 'rgba(15,15,18,0.7)'; g.lineWidth = 1.2; g.stroke();
  // a fine dark outline over the halo's inner edge
  g.save(); body(g); g.strokeStyle = 'rgba(25,25,30,0.55)'; g.lineWidth = 1.6; g.stroke(); g.restore();
  return (R.icbm = { img: c, scale: 1, key: 'icbm' });
}

/**
 * Draw the missile with its nozzle at (x, y) px, pointing along angle `ang`, `len` px long (lit from the upper left
 * whichever way it points). With `glow` (0..1), its nose glows with re-entry heat.
 */
function drawIcbm(ctx, x, y, ang, len, glow) {
  const art = icbmArt(), size = len / 0.94, cxp = x + Math.cos(ang) * len / 2, cyp = y + Math.sin(ang) * len / 2;
  const flip = Math.cos(ang) < -0.05 || (Math.abs(Math.cos(ang)) <= 0.05 && Math.sin(ang) > 0); // (keep its lit side up and to the left)
  ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(ang); if (flip) ctx.scale(1, -1);
  drawArt(ctx, art, 0, 0, size);
  // at night it's floodlit (by its Silo, then by its own fire): some of its day colours back over the dark
  const lit = 0.45 * fxNight();
  if (lit > 0.01) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * lit; drawArtRaw(ctx, art, 0, 0, size); ctx.globalAlpha = ga; }
  ctx.restore();
  if (glow > 0.01) {
    const nx = x + Math.cos(ang) * len * 0.97, ny = y + Math.sin(ang) * len * 0.97;
    fxGlow(ctx, nx, ny, len * 0.22, '#ff9a3c', glow);
    fxGlow(ctx, nx, ny, len * 0.08, '#fff2d0', glow);
  }
}

/** Its exhaust: a white-hot core in a long orange flame from the nozzle at (x, y) px, streaming along angle `ang`. */
function drawIcbmFlame(ctx, x, y, ang, len, w, k) {
  if (k <= 0.01) return;
  const fl = 0.85 + 0.15 * Math.sin(R.time * 53) * Math.sin(R.time * 31 + 1);
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalCompositeOperation = 'lighter';
  for (const [L, W, c0, c1] of [[len * fl, w * 1.5, 'rgba(255,120,40,0.55)', 'rgba(255,80,20,0)'], [len * 0.62 * fl, w * 0.95, 'rgba(255,200,110,0.85)', 'rgba(255,150,60,0)'], [len * 0.3 * fl, w * 0.55, 'rgba(255,255,240,1)', 'rgba(255,230,180,0)']]) {
    const gr = ctx.createLinearGradient(0, 0, L, 0);
    gr.addColorStop(0, c0); gr.addColorStop(1, c1);
    ctx.globalAlpha = k; ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(0, -W * 0.42); ctx.quadraticCurveTo(L * 0.35, -W * 0.55, L, 0); ctx.quadraticCurveTo(L * 0.35, W * 0.55, 0, W * 0.42); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  fxGlow(ctx, x, y, w * 3.2, '#ffb45a', 0.9 * k);
}

/** How high (tiles) the missile has climbed `t` seconds after liftoff: off quickly, faster and faster. */
function icbmClimb(t) { return t <= 0 ? 0 : 0.8 * t + 5 * t * t; }
/** The inverse: how long after liftoff it was `h` tiles up. */
function icbmClimbT(h) { return (-0.8 + Math.sqrt(0.64 + 20 * h)) / 10; }

/** The strike's moments for missile m: seconds since liftoff (negative while it waits), and the fall's progress (0..1, -1 before). */
function nukePhase(m) {
  const lead = Math.min(NUKE_LAUNCH, m.dur * 0.5), left = m.dur - m.t;
  return { lift: (m.t - (m.dur - lead)), left, fall: left <= NUKE_FALL ? 1 - left / NUKE_FALL : -1 };
}

/** The nuclear missile in Silo b now (or null): its strike, while the missile hasn't left. */
function siloNuke(b) {
  for (const m of S.missiles) if (m.nuke && m.from === b.id && nukePhase(m).lift < 0) return m;
  return null;
}

/**
 * The missile standing in Nuclear Silo b's shaft (at cx, cy, tile size s): raised `up` (0: sunk, its nose below the
 * rim; 1: ready, its nose out of the hatch), cut off at the mouth. During a strike, `m`: the warning lights flash and
 * steam vents from the pad (drawNukeSiloAlarm), and it shakes as its engine lights.
 */
function drawSiloIcbm(ctx, b, cx, cy, s, up, m) {
  const H = NSILO_HOLE, hx = cx + H.x * s, hy = cy + H.y * s, rx = H.rx * s, ry = H.ry * s, len = ICBM.len * s;
  const ph = m ? nukePhase(m) : null, ign = ph ? clamp((ph.lift + 1.6) / 1.6, 0, 1) : 0;
  const shake = ign > 0 ? Math.sin(R.time * 70) * s * 0.008 * ign : 0;
  const out = len * ICBM_OUT * (0.15 + 0.85 * up);     // how much shows above the mouth
  const base = hy + (len - out);
  ctx.save();
  ctx.beginPath(); ctx.rect(hx - s * 2, hy - len * 2, s * 4, len * 2); ctx.ellipse(hx, hy, rx * 0.98, ry * 0.98, 0, 0, Math.PI * 2); ctx.clip();
  drawIcbm(ctx, hx + shake, base, -Math.PI / 2, len, 0);
  // down the shaft it falls into shadow (lit from below as its engine lights)
  const w = ICBM.dia * s * 0.62, gr = ctx.createLinearGradient(0, hy - ry * 0.5, 0, hy + ry);
  gr.addColorStop(0, 'rgba(6,7,9,0)'); gr.addColorStop(1, 'rgba(6,7,9,0.9)');
  ctx.fillStyle = gr; ctx.fillRect(hx - w, hy - ry * 0.5, w * 2, ry * 1.6);
  ctx.restore();
  if (ign > 0) {
    // its engine lighting at the bottom of the shaft: the mouth glows, then smoke and flame boil out
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(hx, hy, 0, hx, hy, rx * 1.4);
    gl.addColorStop(0, `rgba(255,210,140,${0.75 * ign})`); gl.addColorStop(0.6, `rgba(255,120,40,${0.35 * ign})`); gl.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(hx, hy, rx * 1.4, ry * 1.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    fxGround(ctx, hx, hy, s * 2.4, '#ffa050', 0.8 * ign);
  }
}

/** A strike's alarm at Nuclear Silo b (cx, cy, tile size s): beacons turning, the mouth's rim flashing red, steam venting. */
function drawNukeSiloAlarm(ctx, b, cx, cy, s, m) {
  const H = NSILO_HOLE, hx = cx + H.x * s, hy = cy + H.y * s, rx = H.rx * s, ry = H.ry * s, ph = nukePhase(m);
  const near = clamp(1 - (-ph.lift) / 8, 0, 1);       // the last seconds before liftoff: more steam, faster flashing
  const flash = 0.5 + 0.5 * Math.sin(R.time * (7 + 5 * near)), on = flash > 0.35 ? 1 : 0.25, night = fxNight();
  // steam venting from the pad's vents (the shaft's cooling), and out of the mouth as the engine lights
  if (R.clean < 2) {
    const puff = steamPuff(), vents = [[-0.33, -0.02], [0.25, -0.05], [-0.18, 0.13], [0.12, 0.15]];
    vents.forEach(([vx, vy], k) => {
      for (let n = 0; n < 4; n++) {
        const q = (R.time * (0.55 + 0.35 * near) + n / 4 + k * 0.29) % 1, r = s * (0.1 + q * (0.28 + 0.2 * near));
        const x = hx + vx * s + (vx > 0 ? 1 : -1) * q * s * 0.22 + Math.sin(q * 6 + k) * s * 0.03, y = hy + vy * s - q * s * (0.55 + 0.4 * near);
        ctx.globalAlpha = (0.6 + 0.3 * near) * (1 - q) * Math.min(1, q * 6) * (1 - 0.35 * night);
        ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
      }
    });
    if (ph.lift > -1.6) for (let n = 0; n < 6; n++) {
      const q = (R.time * 1.4 + n / 6) % 1, r = s * (0.15 + q * 0.5), a = n * 2.1;
      ctx.globalAlpha = 0.7 * (1 - q) * clamp((ph.lift + 1.6) / 1.2, 0, 1);
      ctx.drawImage(puff, hx + Math.cos(a) * q * s * 0.6 - r, hy + Math.sin(a) * q * s * 0.25 - q * s * 0.3 - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // the mouth's rim flashing red
  ctx.strokeStyle = `rgba(255,40,30,${0.85 * on})`; ctx.lineWidth = Math.max(1.5, s * 0.035);
  ctx.beginPath(); ctx.ellipse(hx, hy, rx * 1.18, ry * 1.18, 0, 0, Math.PI * 2); ctx.stroke();
  // four beacons round the pad, turning (a sweep of red light each), and red light washing the ground
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, bx = hx + Math.cos(a) * rx * 2.1, by = hy + Math.sin(a) * ry * 2.1, sw = R.time * 6 + k * 1.7;
    const facing = 0.5 + 0.5 * Math.cos(sw), rr = s * (0.12 + 0.1 * facing);
    ctx.globalAlpha = 0.5 + 0.5 * facing; ctx.drawImage(glowDisc('#ff3a2a'), bx - rr, by - rr, rr * 2, rr * 2);
    ctx.globalAlpha = 0.9; ctx.drawImage(glowDisc('#ffd0c0'), bx - rr * 0.25, by - rr * 0.25, rr * 0.5, rr * 0.5);
    const bl = s * 0.9, bw = 0.35;
    const gr = ctx.createRadialGradient(bx, by, 0, bx, by, bl);
    gr.addColorStop(0, `rgba(255,50,30,${0.35 * facing})`); gr.addColorStop(1, 'rgba(255,50,30,0)');
    ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(bx, by); ctx.arc(bx, by, bl, sw - bw, sw + bw); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  fxGround(ctx, hx, hy, s * 1.6, '#ff3a2a', 0.5 * on);
}

/**
 * A nuclear missile's strike (see ICBM): for everyone a pulsing red ring over the whole blast area with the seconds to
 * impact; the missile waiting in its Silo (drawn with the Silo: drawSiloIcbm), climbing away, then falling.
 */
function drawNukeFlight(ctx, m, ox, oy, z) {
  const tx = ox + m.x1 * z, ty = oy + m.y1 * z, rr = NUKE.radius * z, pulse = 0.5 + 0.5 * Math.sin(R.time * 8);
  ctx.fillStyle = `rgba(255,40,40,${0.08 + 0.1 * pulse})`;
  ctx.strokeStyle = `rgba(255,70,70,${0.6 + 0.4 * pulse})`;
  ctx.lineWidth = Math.max(2, z * 0.1);
  ctx.setLineDash([z * 0.4, z * 0.25]);
  ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  const secs = Math.max(0, Math.ceil(m.dur - m.t));
  ctx.font = `800 ${Math.max(16, z * 0.9)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText('☢ ' + secs, tx, ty);
  ctx.fillStyle = '#ffd23d'; ctx.fillText('☢ ' + secs, tx, ty);
  const ph = nukePhase(m);
  nukeSounds(m, ph);
  if (ph.lift >= 0) drawNukeClimb(ctx, m, ph.lift, 0, ox, oy, z);
  if (ph.fall >= 0) drawNukeFall(ctx, m, ph.fall, ox, oy, z);
}

/** The launch roar as it lifts off (heard far off, as a blast), once, if this screen saw it waiting. */
function nukeSounds(m, ph) {
  if (typeof sfx !== 'function') return;
  const seen = R.nukeSeen || (R.nukeSeen = new WeakMap()), was = seen.get(m);
  seen.set(m, ph.lift);
  if (was !== undefined && was < 0 && ph.lift >= 0 && ph.lift < 1) sfx('nukelaunch', m.x0, m.y0);
}

/**
 * The climb, `t` seconds after liftoff (`late` seconds after impact, when only its smoke is left): the missile on its
 * plume going straight up off the screen, the smoke column it leaves and the cloud boiling out round the Silo.
 */
function drawNukeClimb(ctx, m, t, late, ox, oy, z) {
  const H = NSILO_HOLE, hx = ox + (m.x0 + H.x) * z, hy = oy + (m.y0 + H.y) * z, len = ICBM.len * z;
  const night = fxNight(), age0 = t + late, puff = steamPuff(), puffD = fxPuff(false);
  const fade = late > 0 ? clamp(1 - late / 9, 0, 1) : 1;
  if (fade <= 0) return;
  // the cloud boiling out round the Silo at liftoff, spreading and settling
  if (R.clean < 2) for (let n = 0; n < 12; n++) {
    const a = n / 12 * Math.PI * 2 + hash2(n, 3, 71), sp = clamp(age0 / 2.5, 0, 1), d = z * (0.3 + 1.7 * Math.sqrt(sp)) * (0.7 + 0.5 * hash2(n, 5, 13));
    const r = z * (0.45 + 0.8 * sp), x = hx + Math.cos(a) * d + age0 * z * 0.06, y = hy + Math.sin(a) * d * 0.45 - z * 0.2;
    ctx.globalAlpha = 0.55 * fade * clamp(1 - (age0 - 2) / 12, 0, 1) * (1 - 0.3 * night);
    ctx.drawImage(n % 3 ? puff : puffD, x - r, y - r, r * 2, r * 2);
  }
  // the smoke column: puffs left at every third of a tile of the climb, swelling and drifting downwind as they age
  const top = Math.min(80, (hy + len * 2) / z + 4), step = 0.32 / Math.max(0.5, gfx().fx);
  const hNow = icbmClimb(t);
  if (R.clean < 2) for (let h = 0; h < Math.min(hNow, top); h += step) {
    const te = icbmClimbT(h), age = t - te + late;
    if (age < 0) continue;
    const w = clamp(age / 14, 0, 1), r = z * (0.16 + 0.55 * Math.sqrt(age * 0.7)) * (1 + h * 0.012);
    const x = hx + age * z * (0.1 + 0.02 * h) + Math.sin(h * 0.9 + age * 0.6) * z * 0.12 * Math.min(1, age), y = hy - len * 0.05 - h * z - age * z * 0.05;
    ctx.globalAlpha = 0.5 * (1 - w) * fade * Math.min(1, age * 4 + 0.4) * (1 - 0.35 * night);
    ctx.drawImage(h < 1.2 || (h * 7 | 0) % 3 === 0 ? puffD : puff, x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  if (late > 0) return;
  // the missile on its plume (cut off at the Silo's mouth while it clears it)
  const y0 = hy + len * (1 - ICBM_OUT) - hNow * z, power = clamp(t / 0.25, 0.4, 1);
  if (y0 + len * 2.5 < 0) return; // (off the top of the screen)
  const flen = len * (0.55 + 0.9 * clamp(t / 1.2, 0, 1)), fw = ICBM.dia * z * 1.3;
  // (while its nozzle is still down the shaft, it and its flame are cut off at the mouth: the flame bursts out of it)
  const inShaft = y0 + flen * 0.3 > hy;
  if (inShaft) { ctx.save(); ctx.beginPath(); ctx.rect(hx - z * 3, hy - len * 4, z * 6, len * 4); ctx.ellipse(hx, hy, H.rx * z * 0.98, H.ry * z * 0.98, 0, 0, Math.PI * 2); ctx.clip(); }
  drawIcbmFlame(ctx, hx, y0, Math.PI / 2, flen, fw, power);
  drawIcbm(ctx, hx, y0, -Math.PI / 2, len, 0);
  if (inShaft) ctx.restore();
  if (y0 > hy - len * 0.2) fxGlow(ctx, hx, hy, z * 0.9, '#ffd08a', 0.9); // (fire in the mouth)
  // its light on the ground round the Silo, fading as it climbs away
  fxGround(ctx, hx, hy, z * 4, '#ffb45a', 1.2 / (1 + hNow * 0.25));
}

/** The fall, f (0..1) of the way down: out of the sky, steeply, from the Silo's side, glowing with re-entry heat. */
function drawNukeFall(ctx, m, f, ox, oy, z) {
  const tx = ox + m.x1 * z, ty = oy + m.y1 * z, len = ICBM.len * z;
  const dx = m.x1 - m.x0, dy = m.y1 - m.y0, dl = Math.hypot(dx, dy) || 1, ux = dx / dl;
  const h0 = Math.max(14, ty / z + ICBM.len * 2 + 3), h = h0 * (1 - f); // (starts above the top of the screen)
  const slope = 0.28, ang = Math.atan2(1, ux * slope);                     // nose down, leaning in from the Silo's side
  const nx = tx - ux * slope * h * z, ny = ty - h * z;                     // where its nose is
  const bx = nx - Math.cos(ang) * len, by = ny - Math.sin(ang) * len;      // and its nozzle
  // its shadow on the ground, closing in
  ctx.fillStyle = `rgba(0,0,0,${0.12 + 0.3 * f})`;
  ctx.beginPath(); ctx.ellipse(tx - ux * slope * h * z * 0.5, ty, z * (0.2 + 0.5 * f), z * (0.08 + 0.2 * f), 0, 0, Math.PI * 2); ctx.fill();
  // the re-entry streak behind it, white-hot to orange to nothing
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const sl = z * 7, ex = bx - Math.cos(ang) * sl, ey = by - Math.sin(ang) * sl;
  let gr = ctx.createLinearGradient(ex, ey, nx, ny);
  gr.addColorStop(0, 'rgba(255,120,40,0)'); gr.addColorStop(0.6, 'rgba(255,150,70,0.45)'); gr.addColorStop(1, 'rgba(255,240,210,0.9)');
  ctx.strokeStyle = gr; ctx.lineWidth = ICBM.dia * z * 2.2;
  ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(nx, ny); ctx.stroke();
  ctx.lineWidth = ICBM.dia * z * 0.8; ctx.strokeStyle = gr; ctx.stroke();
  ctx.restore();
  drawIcbm(ctx, bx, by, ang, len, 0.9);
  // a plasma sheath round its nose
  fxGlow(ctx, nx, ny, z * (0.6 + 0.3 * Math.sin(R.time * 40)), '#ffcf8a', 0.9);
  fxGround(ctx, tx, ty, z * (2 + 4 * f), '#ffb45a', 0.4 + 0.6 * f);
}

/** A strike's smoke column lingering after the blast (drawn with the missiles: drawMissiles keeps them a while). */
function drawNukeAfter(ctx, ox, oy, z) {
  if (R.nukeAfterS !== S) { R.nukeAfterS = S; R.nukeLive = new Set(); R.nukeGone = []; }
  const live = new Set(S.missiles.filter((m) => m.nuke));
  for (const m of R.nukeLive) if (!live.has(m)) R.nukeGone.push({ m, end: S.time });
  R.nukeLive = live;
  R.nukeGone = R.nukeGone.filter((g) => S.time - g.end < 9 && S.time >= g.end);
  for (const g of R.nukeGone) drawNukeClimb(ctx, g.m, nukePhase({ t: g.m.dur, dur: g.m.dur }).lift, S.time - g.end, ox, oy, z);
}

/** Ground scorched by a nuclear blast: the crater art (or a dark burn) fading as the ground recovers. */
function drawScorch(ctx, ox, oy, z) {
  if (!S.blasts || !S.blasts.length) return;
  for (const b of S.blasts) {
    const left = b.until - S.time;
    if (left <= 0) continue;
    ctx.globalAlpha = clamp(left / 60, 0, 1);
    const art = ART['nuke-scorch'], w = (NUKE.radius * 2 / 0.82) * z, x = ox + b.x * z, y = oy + b.y * z;
    if (art) ctx.drawImage(artMip(art, w * R.dpr), x - w * 0.5, y - w * 0.52, w, w);
    else {
      const g = ctx.createRadialGradient(x, y, 0, x, y, NUKE.radius * z);
      g.addColorStop(0, 'rgba(10,6,4,0.85)'); g.addColorStop(0.7, 'rgba(30,20,12,0.6)'); g.addColorStop(1, 'rgba(30,20,12,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, NUKE.radius * z, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/*
 * Effect art (ART_GUIDE Batch 15). Each effect can be drawn from a sprite sheet: an image of `frames`
 * equal frames in `cols` columns (one row if `cols` is left out), played once over the effect's life.
 * Directional ones (muzzle flash, tracer, arc) are drawn pointing right and turned to face their way.
 * Until a sheet is installed the effect is drawn in code below. Ground marks (decals) use a sheet's
 * frames as variants, one picked per mark.
 */
const FX_ART = {
  // (muzzle flashes, tracers and fireballs are drawn in code, in js/fx.js: lit, and lighting the ground at night)
  dust: 'fx-impact', spark: 'fx-spark', puff: 'fx-smoke', smoke: 'fx-smoke',
  debris: 'fx-debris', arc: 'fx-arc', dustcloud: 'fx-dustcloud',
};
const DECAL_ART = { pock: 'decal-pock', burn: 'decal-burn', scorch: 'decal-scorch', rubble: 'decal-rubble' };

/** Draw frame `fr` of sprite sheet `art` centred on (x, y), `w` px wide (and `h` tall, else square), turned by `a`. */
function drawSheetFrame(ctx, art, fr, x, y, w, h, a) {
  const n = Math.max(1, art.frames || 1), cols = art.cols || n, rows = Math.ceil(n / cols);
  const fw = art.img.width / cols, fh = art.img.height / rows, i = Math.min(n - 1, Math.max(0, fr));
  h = h || w * (fh / fw);
  if (art.slice) {
    // A sheet marked `slice` (the battle effects): each frame cut out once into its own small canvas, halved while it's
    // drawn small, so a frame never samples the whole big sheet (slow on some devices, many times a frame in a fight).
    const c = sheetSlice(art, i, fw, fh, cols, Math.max(w, h) * (R.drawScale || 1));
    if (a) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(c, -w / 2, -h / 2, w, h); ctx.restore(); }
    else ctx.drawImage(c, x - w / 2, y - h / 2, w, h);
    return;
  }
  if (a) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(art.img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, -w / 2, -h / 2, w, h); ctx.restore(); }
  else ctx.drawImage(art.img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, x - w / 2, y - h / 2, w, h);
}

/** Frame i of sheet `art` as its own canvas, at full size or halved (once or twice) when drawn px wide or less (cached). */
function sheetSlice(art, i, fw, fh, cols, px) {
  const S0 = art.slices || (art.slices = []);
  const lv = px < fw / 3 && fw >= 128 ? 2 : px < fw * 0.6 && fw >= 64 ? 1 : 0, k = i * 3 + lv;
  if (S0[k]) return S0[k];
  const c = document.createElement('canvas'), d = 1 << lv;
  c.width = Math.max(1, Math.round(fw / d)); c.height = Math.max(1, Math.round(fh / d));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(art.img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, 0, 0, c.width, c.height);
  return (S0[k] = c);
}

/** Bullet pockmarks, burns, scorch marks and rubble on the ground, fading out at the end of their life. */
function drawDecals(ctx, ox, oy, z, inView) {
  if (!S.decals || !S.decals.length) return;
  for (const d of S.decals) {
    const age = S.time - d.t0;
    if (age >= d.life || !inView(Math.floor(d.x), Math.floor(d.y), 1)) continue;
    const x = ox + d.x * z, y = oy + d.y * z, r = d.r * z;
    ctx.globalAlpha = Math.min(1, (d.life - age) / Math.min(10, d.life * 0.4));
    const art = ART[DECAL_ART[d.kind]];
    if (art) { drawSheetFrame(ctx, art, d.s % Math.max(1, art.frames || 1), x, y, r * 2.2, 0, 0); ctx.globalAlpha = 1; continue; }
    if (d.kind === 'pock' || d.kind === 'burn') {
      ctx.fillStyle = d.kind === 'burn' ? 'rgba(25,18,14,0.55)' : 'rgba(30,22,16,0.7)';
      for (let n = 0; n < 4; n++) {
        const a = (d.s + n * 97) * 0.37, rr = r * (0.2 + ((d.s >> n) % 5) * 0.15);
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7, Math.max(1, r * (d.kind === 'burn' ? 0.45 : 0.22)), 0, Math.PI * 2); ctx.fill();
      }
    } else if (d.kind === 'scorch') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(14,9,6,0.75)'); g.addColorStop(0.65, 'rgba(30,20,12,0.45)'); g.addColorStop(1, 'rgba(30,20,12,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let n = 0; n <= 10; n++) { const a = (n / 10) * Math.PI * 2, w = 0.75 + ((d.s * (n + 3)) % 7) / 20; ctx.lineTo(x + Math.cos(a) * r * w, y + Math.sin(a) * r * w * 0.75); }
      ctx.fill();
    } else if (d.kind === 'rubble') {
      // A low heap of broken concrete and twisted steel.
      ctx.fillStyle = 'rgba(40,32,26,0.45)';
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.05, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      for (let n = 0; n < 9; n++) {
        const a = (d.s + n * 61) * 0.71, rr = r * (0.15 + ((d.s + n * 13) % 9) / 11), cs = r * (0.16 + ((d.s + n) % 4) * 0.05);
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.55;
        ctx.fillStyle = n % 3 === 0 ? '#5d5e60' : n % 3 === 1 ? '#8a847a' : '#6b5646';
        ctx.save(); ctx.translate(px, py); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-cs, -cs * 0.4); ctx.lineTo(cs * 0.6, -cs * 0.7); ctx.lineTo(cs, cs * 0.3); ctx.lineTo(-cs * 0.4, cs * 0.6); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(40,40,44,0.8)'; ctx.lineWidth = Math.max(1, z * 0.025);
      for (let n = 0; n < 3; n++) { const a = (d.s + n * 41) * 0.9; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.2, y - r * 0.1); ctx.lineTo(x + Math.cos(a) * r * 0.7, y - r * (0.25 + n * 0.08)); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }
}

/** A soft round glow, white at the core and `color` round it, cached per colour (drawn with 'lighter'). */
function glowSprite(color) {
  R.glows = R.glows || {};
  if (R.glows[color]) return R.glows[color];
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.16, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.32, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  // Fade the colour out toward the edge (a gradient stop can't take an alpha onto a named colour).
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.45, 'rgba(0,0,0,0.55)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, n, n);
  return (R.glows[color] = c);
}

/** A jagged electric bolt from (x1, y1) to (x2, y2), `amp` px of jitter, re-formed with each `seed`. */
function boltPath(ctx, x1, y1, x2, y2, amp, seed, segs) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  const n = segs || Math.max(4, Math.min(18, Math.round(len / 9)));
  ctx.moveTo(x1, y1);
  for (let s = 1; s < n; s++) {
    const f = s / n, off = (hash2(seed, s * 7, 3) - 0.5) * 2 * amp * Math.sin(f * Math.PI);
    ctx.lineTo(x1 + dx * f + nx * off, y1 + dy * f + ny * off);
  }
  ctx.lineTo(x2, y2);
}

/**
 * Pulse Turrets charging up: energy gathers at the muzzle as b.chg fills (see updateTurret), sparks
 * streaming in, a glow swelling in the team colour and little arcs crackling round it.
 */
function drawPulseCharges(ctx, ox, oy, z, inView) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of S.buildings) {
    if (b.type !== 'turret' || b.dead || !b.built || !inView(b.x, b.y, 2)) continue;
    const fired = S.time - (b.shotAt ?? -9) < 0.12, pre = b.tgt && (b.cd || 0) < 1.0;
    if (!(b.chg > 0.01) && !fired && !pre) continue;
    const lv = Math.min(1, (b.chg || 0) / PULSE_CHARGE), m = pulseMuzzle(b, b.aim), x = ox + m.x * z, y = oy + m.y * z;
    // The 3D turret's own charge-up (turret-charge-K, on its head's canvas): the coils and barrel tips
    // lighting violet as the shot builds (frames 0-6), then the discharge flash (frame 7).
    const base = artFor('turret', b.owner), k = ((Math.round(b.aim / (Math.PI / 8)) % 16) + 16) % 16, sheet = ART['turret-charge-' + k];
    if (sheet && base && base.anchor && ART['turret-head-0@0']) {
      const w = z * 1.4;
      ctx.globalAlpha = 1;
      if (b.chg > 0.01 || fired) drawSheetFrame(ctx, sheet, fired ? 7 : Math.min(6, Math.floor(lv * 7)), ox + (b.x + 0.5) * z, oy + (b.y + 0.5) * z + (0.5 - 0.615) * w, w, w, 0);
      drawPulseChargeGlow(ctx, b, x, y, z, lv, fired);
      continue;
    }
    drawPulseChargeGlow(ctx, b, x, y, z, lv, fired);
    if (!(b.chg > 0.01)) continue;
    // Violet, like the laser art, when it's installed; otherwise the team colour.
    const color = ART['fx-pulse-laser'] ? '#aa5cff' : PLAYER_COLORS[b.owner], flick = 0.85 + 0.15 * Math.sin(R.time * 60 + b.id);
    // Sparks drawn in toward the muzzle.
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, z * 0.025);
    for (let n = 0; n < 7; n++) {
      const ph = (R.time * 2.6 + n / 7) % 1, a = (b.id * 1.7 + n * 2.39) + Math.floor(R.time * 2.6 + n / 7) * 1.3;
      const r0 = z * (0.55 - 0.45 * ph), r1 = r0 + z * 0.08;
      ctx.globalAlpha = lv * ph;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.lineTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.stroke();
    }
    // The swelling glow, and a white-hot core.
    const g = glowSprite(color), s = z * (0.35 + 0.75 * lv) * flick;
    ctx.globalAlpha = 0.35 + 0.65 * lv;
    ctx.drawImage(g, x - s / 2, y - s / 2, s, s);
    // Arcs crackling round it once it's well charged.
    if (lv > 0.35) {
      const seed = Math.floor(R.time * 24) + b.id * 13;
      ctx.strokeStyle = '#e6f7ff'; ctx.lineWidth = Math.max(1, z * 0.02); ctx.globalAlpha = lv;
      ctx.beginPath();
      for (let n = 0; n < 3; n++) {
        const a = hash2(seed, n, 1) * Math.PI * 2, r = z * (0.18 + 0.22 * hash2(seed, n, 2));
        boltPath(ctx, x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, z * 0.05, seed + n, 4);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawEffects(ctx, ox, oy, z) {
  for (const f of S.fx) {
    if (f.t < 0) continue; // a delayed effect (a building's second blast) not started yet
    if (f.type === 'laser' || f.type === 'pdtracer') continue; // (space: over everything, spaceDrawAir)
    if (f.type === 'flak' || f.type === 'crateland' || f.type === 'quake' || f.type === 'sunderhit' || f.type === 'domehit' || f.type === 'domefall') continue; // (a Shield Dome's: see drawDomes) // see drawAirLayer (a quake only shakes the screen: see fxShake)
    const k = f.t / f.life;
    const x = ox + f.x * z, y = oy + f.y * z;
    // A fuel blast (renderer/fx/fuelblast.py): ground zero is 2/3 down its frame; the fireball spans about
    // 0.55 of the frame, so the frame is drawn 3.6 blast radii wide.
    if (f.type === 'fuelblast') {
      const art = ART['fx-fuel-blast'];
      if (!art) continue;
      const w = z * (f.r || 1) * 3.6;
      ctx.globalAlpha = 1;
      drawSheetFrame(ctx, art, Math.floor(k * art.frames), x, y - w / 6, w, 0, 0);
      if (TOD.active && typeof drawLightPool === 'function' && k < 0.6) { ctx.globalAlpha = 1 - k / 0.6; drawLightPool(ctx, x, y, w * 0.6, '#ff8a2a'); ctx.globalAlpha = 1; }
      continue;
    }
    if (f.type === 'spit') { drawSpitFx(ctx, f, ox, oy, z, k); continue; } // the Spitter's volley
    if (f.type === 'spitHit') { drawSpitHitFx(ctx, f, ox, oy, z, k); continue; }
    // Effect art, if a sprite sheet for this effect is installed.
    const sheet = FX_ART[f.type] && ART[FX_ART[f.type]];
    // Pulse-laser glows and coloured sparks (scuffles, creatures) stay drawn in code, in their own colour.
    if (sheet && sheet.frames && !f.pulse && (f.type !== 'spark' || f.hit)) {
      const fr = Math.floor(k * sheet.frames);
      // (smoke and dust don't glow: thinner in the dark, so the night's lights show through; a fuel fire's smoke thicker)
      ctx.globalAlpha = f.type === 'smoke' || f.type === 'puff' || f.type === 'dust' || f.type === 'dustcloud' ? Math.min(1, (1 - 0.4 * fxNight()) * (f.dark ? 1.25 : 1)) * (f.type === 'smoke' ? Math.min(1, k / 0.18) : 1) // (a blast's smoke rises out of the fireball: it comes in as the fire dies)
        : f.type === 'debris' ? clamp((k - 0.3) * 4, 0, 1) : 1; // (the chunks come out of the fireball, not in front of it)
      if (f.type === 'tracer' || f.type === 'arc') {
        const x2 = ox + f.x2 * z, y2 = oy + f.y2 * z, len = Math.hypot(x2 - x, y2 - y), a = Math.atan2(y2 - y, x2 - x);
        drawSheetFrame(ctx, sheet, fr, (x + x2) / 2, (y + y2) / 2, len, z * 0.5, a);
      } else if (f.type === 'muzzle') {
        // The flash's base (the barrel's end) is the left edge of the frame, so it bursts out forward.
        const w = z * (f.big ? 0.9 : 0.55), a = f.a || 0;
        drawSheetFrame(ctx, sheet, fr, x + Math.cos(a) * w * 0.5, y + Math.sin(a) * w * 0.5, w, 0, a);
      }
      else drawSheetFrame(ctx, sheet, fr, x, y - (f.type === 'boom' || f.type === 'smoke' || f.type === 'dustcloud' ? (f.r || 0.6) * z * 0.4 : 0), z * (f.r || 0.4) * (f.type === 'boom' ? 3 : f.type === 'dust' ? 1.6 : 2.4), 0, 0);
      continue;
    }
    switch (f.type) {
      case 'flash': {
        // the white flash of a blast, and the light it throws for a moment
        fxGlow(ctx, x, y, (f.r || 1) * z * 1.3, '#ffe6b0', 1 - k);
        fxGround(ctx, x, y, (f.r || 1) * z * 3.5, '#ffd9a0', 1.2 * (1 - k));
        break;
      }
      case 'muzzle': drawMuzzleFx(ctx, f, x, y, z, k); break;
      case 'tracer': drawTracerFx(ctx, f, x, y, ox + f.x2 * z, oy + f.y2 * z, z, k); break;
      case 'fire': drawFireFx(ctx, f, x, y, z, k); break;
      case 'flame': drawFlameFx(ctx, f, x, y, z, k); break;
      case 'chain': drawChainFx(ctx, f, ox, oy, z, k); break;
      case 'railshot': drawRailFx(ctx, f, x, y, ox + f.x2 * z, oy + f.y2 * z, z, k); break;
      case 'railhit': drawRailHitFx(ctx, f, x, y, z, k); break;
      case 'railglint': drawRailGlintFx(ctx, f, x, y, z, k); break;
      case 'dash': drawDashFx(ctx, f, x, y, z, k); break;
      case 'shieldhit': drawShieldHitFx(ctx, f, x, y, z, k, ox + f.cx * z, oy + f.cy * z); break;
      case 'shieldbreak': drawShieldBreakFx(ctx, f, x, y, z, k); break;
      case 'heat': drawHeatFx(ctx, f, x, y, z, k); break;
      case 'nukeglow': drawNukeGlowFx(ctx, f, x, y, z, k); break;
      case 'dust': {
        // Rounds peppering the ground: a little kick of dirt and grit (shaded at night: it doesn't glow).
        ctx.fillStyle = fxDim('#b8936a');
        for (let n = 0; n < 4; n++) {
          const a = -Math.PI / 2 + (n - 1.5) * 0.55 + ((f.seed || 0) % 3) * 0.1, d = k * z * (0.18 + n * 0.04);
          ctx.globalAlpha = 0.75 * (1 - k);
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 1.3 + k * k * z * 0.12, Math.max(1, z * (0.035 + n * 0.008) * (1 - k * 0.5)), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 0.35 * (1 - k); ctx.fillStyle = fxDim('#c9a77d');
        ctx.beginPath(); ctx.arc(x, y - k * z * 0.1, z * (0.06 + k * 0.12), 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'puff': {
        // A wisp of gun smoke drifting up and spreading (soft, and dimmer in the dark).
        const s = z * (f.r || 0.15) * (1 + k * 1.5) * 2.2;
        ctx.globalAlpha = 0.5 * (1 - k) * (1 - 0.55 * fxNight());
        ctx.drawImage(fxPuff(false), x + k * z * 0.08 - s / 2, y - k * z * 0.35 - s / 2, s, s);
        break;
      }
      case 'debris': {
        // Chunks thrown out in arcs, tumbling, falling back to the ground.
        const n = f.n || 6, rr = (f.r || 0.8) * z;
        ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
        for (let i = 0; i < n; i++) {
          const a = ((f.seed || 0) * 0.13 + i * (Math.PI * 2 / n) + (i % 2) * 0.3), sp = 0.6 + ((i * 7 + (f.seed || 0)) % 5) / 8;
          const px = x + Math.cos(a) * rr * sp * k, py = y + Math.sin(a) * rr * sp * k * 0.6 - Math.sin(k * Math.PI) * rr * 0.7 * sp;
          const cs = Math.max(1.5, z * (0.05 + (i % 3) * 0.02));
          ctx.fillStyle = fxDim(i % 3 === 0 ? '#3b3d42' : i % 3 === 1 ? '#7a6d5e' : '#a8562e');
          ctx.save(); ctx.translate(px, py); ctx.rotate(k * 9 + i);
          ctx.fillRect(-cs / 2, -cs / 2, cs, cs * 0.7);
          ctx.restore();
        }
        break;
      }
      case 'arc': {
        // An electric arc: a jagged bolt that re-forms every few frames.
        const x2 = ox + f.x2 * z, y2 = oy + f.y2 * z, segs = 7, jag = z * 0.18, sd = (f.seed || 0) + Math.floor(f.t * 30);
        const pts = [];
        for (let i = 0; i <= segs; i++) {
          const t = i / segs, off = i === 0 || i === segs ? 0 : (hash2(sd, i, 5) - 0.5) * 2 * jag;
          const nx = -(y2 - y), ny = x2 - x, nl = Math.hypot(nx, ny) || 1;
          pts.push([x + (x2 - x) * t + (nx / nl) * off, y + (y2 - y) * t + (ny / nl) * off]);
        }
        ctx.globalAlpha = 0.5 * (1 - k); ctx.strokeStyle = f.color || '#8fd8ff'; ctx.lineWidth = Math.max(3, z * 0.12); ctx.lineJoin = 'round';
        ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke();
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#f2fbff'; ctx.lineWidth = Math.max(1, z * 0.035); ctx.stroke();
        break;
      }
      case 'dustcloud': {
        // Dust billowing out from a building coming down.
        const rr = (f.r || 1) * z;
        for (let n = 0; n < 7; n++) {
          const a = n * 0.9 + (f.seed || 0) * 0.17, d = rr * (0.35 + 0.65 * Math.min(1, k * 1.6)) * (0.6 + (n % 3) * 0.2);
          ctx.globalAlpha = 0.5 * (1 - k) * (n % 2 ? 0.8 : 1);
          ctx.fillStyle = fxDim(n % 2 ? '#a48a6c' : '#8f7a62');
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.45 - k * rr * 0.25, rr * (0.28 + k * 0.35), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'collapse': {
        // The building sinking into the ground as it breaks up: shaking, leaning over, then gone.
        const s = f.s || 1, ground = y + z * 0.5 * s, ease = k * k, lean = (f.lean || 1) * 0.16 * ease;
        const shake = Math.sin(f.t * 55) * z * 0.035 * (1 - k);
        ctx.save();
        ctx.beginPath(); ctx.rect(x - z * 3, y - z * 4, z * 6, ground - (y - z * 4)); ctx.clip();
        ctx.globalAlpha = k > 0.75 ? Math.max(0, (1 - k) / 0.25) : 1;
        ctx.translate(x + shake, ground); ctx.rotate(lean); ctx.translate(-x, -ground + ease * z * 1.1 * s);
        drawBuilding(ctx, f.btype, x, y, z, f.owner, { built: true, garrison: [], stock: {}, aim: f.aim !== undefined ? f.aim : -Math.PI / 4 });
        ctx.restore();
        break;
      }
      case 'nuke': {
        // The detonation: 24 frames from a 6×4 sheet at 12 fps, ground zero at [0.5, 0.7] of each
        // frame, drawn so the shockwave (0.31 of the frame) reaches the blast radius.
        const art = ART['nuke-blast'], fr = Math.floor(f.t * 12);
        if (art && fr < 24) {
          const fw = art.img.width / 6, fh = art.img.height / 4, w = (f.r / 0.31) * z;
          ctx.globalAlpha = 1;
          ctx.drawImage(art.img, (fr % 6) * fw, Math.floor(fr / 6) * fh, fw, fh, x - w * 0.5, y - w * 0.7, w, w);
        } else if (!art) {
          ctx.globalAlpha = Math.max(0, 1 - k);
          ctx.fillStyle = '#fff6d8';
          ctx.beginPath(); ctx.arc(x, y, f.r * z * Math.min(1, k * 3), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'boom': drawBoomFx(ctx, f, x, y, z, k); break;
      case 'smoke': {
        const puff = fxPuff(true); // soft dark smoke (a fuel fire's blacker still)
        for (let n = 0; n < 3; n++) {
          const kk = (k + n * 0.3) % 1, s = z * (0.15 + kk * 0.3) * 2.4;
          ctx.globalAlpha = (f.dark ? 0.85 : 0.6) * (1 - kk) * (1 - 0.3 * fxNight());
          ctx.drawImage(puff, x + (n - 1) * z * 0.15 - s / 2, y - kk * z * 0.9 - s / 2, s, s);
        }
        break;
      }
      case 'pulsebeam': {
        const x2 = ox + f.x2 * z, y2 = oy + f.y2 * z, w = Math.pow(1 - k, 1.4), seed = f.seed + Math.floor(f.t * 30) * 17;
        const laser = ART['fx-pulse-laser'];
        if (laser) {
          // The art: twin violet beams, one from each barrel (0.09 tiles apart), 0.13 tiles thick,
          // stretched to the target; frames held 0.05, 0.1, 0.1, 0.05, 0.05 and 0.05 of its 0.4 s.
          const at = (k * 0.4), ends = [0.05, 0.15, 0.25, 0.3, 0.35, 0.4], fr = Math.max(0, ends.findIndex((e) => at < e));
          const dx = x2 - x, dy = y2 - y, len = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx), px = (-dy / len) * z * 0.045, py = (dx / len) * z * 0.045;
          drawPulseHalo(ctx, x, y, x2, y2, z, w, '#aa5cff');
          ctx.globalAlpha = 1;
          for (const s of [-1, 1]) drawSheetFrame(ctx, laser, fr < 0 ? 5 : fr, (x + x2) / 2 + px * s, (y + y2) / 2 + py * s, len, z * 0.13, a);
          // At night the blast lights up the ground at the muzzle.
          if (TOD.active && typeof drawLightPool === 'function') { ctx.globalAlpha = 1 - k; drawLightPool(ctx, x, y, z * 0.8, '#aa5cff'); ctx.globalAlpha = 1; }
          break;
        }
        // Drawn in code: a thick beam with a white-hot core in a team-colour glow, wrapped in
        // crackling arcs, thinning out as it fades.
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.strokeStyle = f.color;
        ctx.globalAlpha = 0.28 * w; ctx.lineWidth = z * 0.5 * w + 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.globalAlpha = 0.85 * w; ctx.lineWidth = z * 0.2 * w + 1;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = w; ctx.lineWidth = z * 0.07 * (0.4 + 0.6 * w) + 1;
        ctx.stroke();
        // Arcs twisting round the beam, re-formed every frame or two.
        for (let n = 0; n < 3; n++) {
          ctx.strokeStyle = n === 1 ? f.color : '#dff6ff'; ctx.globalAlpha = (n === 1 ? 0.9 : 0.75) * Math.min(1, w * 1.4);
          ctx.lineWidth = Math.max(1, z * 0.03);
          ctx.beginPath(); boltPath(ctx, x, y, x2, y2, z * (0.16 + n * 0.05) * (0.5 + w), seed + n * 101); ctx.stroke();
        }
        // The flare at the muzzle.
        const g = glowSprite(f.color), s = z * (0.6 + 0.5 * w);
        ctx.globalAlpha = w; ctx.drawImage(g, x - s / 2, y - s / 2, s, s);
        ctx.restore();
        break;
      }
      case 'pulsehit': {
        const hit = ART['fx-pulse-hit'];
        if (hit) {
          // The art: a violet burst over the beam's 0.4 s, 0.65 tiles across (and light on the ground at night).
          ctx.globalAlpha = 1;
          drawSheetFrame(ctx, hit, Math.min(5, Math.floor(k * 6)), x, y, z * 0.65, 0, 0);
          if (TOD.active && typeof drawLightPool === 'function') { ctx.globalAlpha = 1 - k; drawLightPool(ctx, x, y, z, '#aa5cff'); ctx.globalAlpha = 1; }
          break;
        }
        // Where the blast lands: a flash, a shock ring and sparks thrown out.
        const g = glowSprite(f.color), s = z * (0.7 + 0.6 * k);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - k) * 0.95; ctx.drawImage(g, x - s / 2, y - s / 2, s, s);
        ctx.strokeStyle = f.color; ctx.lineWidth = Math.max(1, z * 0.05 * (1 - k));
        ctx.globalAlpha = 1 - k;
        ctx.beginPath(); ctx.ellipse(x, y, z * 0.65 * k + 2, z * 0.5 * k + 2, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#e6f7ff'; ctx.lineWidth = Math.max(1, z * 0.025);
        ctx.beginPath();
        for (let n = 0; n < 5; n++) {
          const a = hash2(f.seed, n, 5) * Math.PI * 2, r0 = z * 0.12, r1 = z * (0.3 + 0.4 * k) * (0.6 + hash2(f.seed, n, 6) * 0.6);
          boltPath(ctx, x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1, z * 0.04, f.seed + n * 7 + Math.floor(f.t * 30), 3);
        }
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'laser': {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = f.color; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ox + f.x2 * z, oy + f.y2 * z); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }
      case 'spark': {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = f.color || '#fff'; ctx.lineWidth = 2;
        const r = z * 0.12 * (0.5 + k);
        ctx.beginPath();
        for (let n = 0; n < 4; n++) {
          const a = n * Math.PI / 2 + 0.4;
          ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3);
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.stroke();
        break;
      }
      case 'drizzle': {
        // The Ring drizzle (updateDrizzle): a lone piece of the Ring streaking down (brighter on airless Argos), then a
        // small puff of dust and a glow where it lands. It does no harm: no scorch, no crater.
        const land = f.land || 1.4, hot = f.r === R_CRYSTAL ? '#bfe9ff' : f.r === R_URANIUM ? '#d8ff9a' : '#ffd9a0';
        if (f.t < land) {
          const q = 1 - f.t / land, dir = f.dir || 1, hx = x + dir * q * z * 5, hy = y - q * z * 9, tail = f.bright ? 3.2 : 2.2;
          const g = ctx.createLinearGradient(hx, hy, hx + dir * z * tail * 0.6, hy - z * tail);
          g.addColorStop(0, f.bright ? 'rgba(255,255,240,1)' : 'rgba(255,236,190,0.85)'); g.addColorStop(1, 'rgba(255,160,80,0)');
          ctx.globalAlpha = Math.min(1, (1 - q) * 4);
          ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, z * (f.bright ? 0.16 : 0.11)); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + dir * z * tail * 0.6, hy - z * tail); ctx.stroke();
          ctx.lineCap = 'butt';
          fxGlow(ctx, hx, hy, z * (f.bright ? 0.5 : 0.32), hot, 0.9);
          break;
        }
        const k2 = (f.t - land) / Math.max(0.1, f.life - land);
        fxGlow(ctx, x, y, z * (0.5 + 0.4 * k2), hot, 0.7 * (1 - k2));
        fxGround(ctx, x, y, z * 1.6, hot, 0.8 * (1 - k2));
        ctx.fillStyle = fxDim('#a8957c');
        for (let n = 0; n < 5; n++) {
          const a = n * 1.25 + f.x, d = z * (0.15 + 0.45 * Math.min(1, k2 * 1.8));
          ctx.globalAlpha = 0.45 * (1 - k2);
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5 - k2 * z * 0.2, z * (0.12 + k2 * 0.18), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'spacedust': {
        // Ringfall in open space (The Ring, Orbital platforms): no air for smoke, so the strike flings a sharp ring of grey
        // dust and grit straight out, which settles back as it fades.
        const n = 14, rr = z * (f.r || 1) * (0.35 + 1.25 * Math.sqrt(k));
        ctx.fillStyle = fxDim('#b9b4ad');
        for (let q = 0; q < n; q++) {
          const a = (q / n) * Math.PI * 2 + hash2(q, Math.floor(f.x * 5), 41) * 0.4, d = rr * (0.8 + 0.3 * hash2(q, Math.floor(f.y * 5), 17));
          ctx.globalAlpha = 0.7 * (1 - k);
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, Math.max(1, z * 0.07 * (1 - k * 0.5)), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 0.28 * (1 - k); ctx.strokeStyle = fxDim('#d8d2c8'); ctx.lineWidth = Math.max(1, z * 0.1);
        ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case 'crater': {
        // A meteor's scorch mark, glowing embers fading out.
        ctx.globalAlpha = 0.55 * (1 - k);
        ctx.fillStyle = '#2a211c';
        ctx.beginPath(); ctx.ellipse(x, y, z * 0.75, z * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.8 * Math.max(0, 1 - k * 2);
        ctx.fillStyle = '#ff7a2e';
        for (let n = 0; n < 5; n++) { const a = n * 1.26 + f.x; ctx.beginPath(); ctx.arc(x + Math.cos(a) * z * 0.35, y + Math.sin(a) * z * 0.25, z * 0.05, 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      case 'stormbolt': {
        // Lightning out of a Storm Front (stormBolt): a jagged bolt from high up to the building, flickering twice, a
        // white-blue flash where it lands, and the afterglow fading.
        const on = f.t < 0.08 || (f.t > 0.16 && f.t < 0.24) ? 1 : f.t < 0.3 ? 0.35 : 0;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        fxGlow(ctx, x, y, z * (1.6 + k), '#bcd4ff', 0.75 * (1 - k));
        if (on > 0) {
          const sx = x + (hash2(f.seed | 0, 1, 77) - 0.5) * z * 3, sy = y - z * 9;
          ctx.globalAlpha = on;
          ctx.strokeStyle = 'rgba(170,200,255,0.55)'; ctx.lineWidth = Math.max(3, z * 0.22);
          ctx.beginPath(); boltPath(ctx, sx, sy, x, y, z * 0.5, (f.seed | 0) * 13 + 5, 9); ctx.stroke();
          ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = Math.max(1.2, z * 0.07);
          ctx.beginPath(); boltPath(ctx, sx, sy, x, y, z * 0.5, (f.seed | 0) * 13 + 5, 9); ctx.stroke();
          ctx.beginPath(); boltPath(ctx, x + (sx - x) * 0.5, y + (sy - y) * 0.5, x + z * 1.2, y - z * 2.5, z * 0.3, (f.seed | 0) * 13 + 9, 4); ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'ring': {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = f.color || '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, z * (f.r || 1) * (0.3 + k), 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case 'float': {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color || '#fff';
        ctx.font = `700 ${Math.max(11, z * 0.38)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3;
        ctx.strokeText(f.text, x, y - k * z * 0.8);
        ctx.fillText(f.text, x, y - k * z * 0.8);
        break;
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Render a building to a data URL for the build menu. */
function buildingIcon(type, size, owner) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  // Custom art is fitted to the icon whole, whatever its scale or anchor on the map.
  const art = artFor(type, owner || 0);
  if (art) {
    ctx.drawImage(artMip(art, size * 0.92), size * 0.04, size * 0.04, size * 0.92, size * 0.92);
    const head = type === 'turret' && art.anchor ? turretHead(owner || 0, Math.PI / 4) : null;
    if (head) ctx.drawImage(artMip(head, size * 0.92), size * 0.04, size * 0.04, size * 0.92, size * 0.92);
    return c.toDataURL();
  }
  drawBuilding(ctx, type, size / 2, size / 2 + (type === 'lander' ? 0 : size * 0.02), type === 'lander' ? size * 0.55 : size * 0.86, owner || 0,
    { built: true, garrison: [], stock: {}, aim: -Math.PI / 4 });
  return c.toDataURL();
}

/* ------------------------------------------------------------------ minimap */

const MM = { canvas: null, ctx: null, base: null, baseCtx: null, dirty: true, ver: -1, builtAt: -9, w: 0, h: 0, on: true };

/** Warbots on the minimap: a pale tint of each player's colour (cyan, red, green, purple: every rival its own). */
const MM_WARBOT = ['#bff2ff', '#ffc2ca', '#c6f4cc', '#e4cbff'];

const MM_VOID = [7, 10, 20]; // (space, on The Ring)
const MM_COLORS = {
  ground: [169, 113, 74], water: [28, 75, 93], rock: [74, 51, 41], ramp: [235, 205, 150], chasm: [18, 12, 10],
  [R_STALK]: [47, 174, 134], [R_BOULDER]: [160, 154, 145], [R_ORE]: [235, 120, 50], [R_CRYSTAL]: [150, 105, 245],
  [R_CROP]: [255, 92, 138], [R_OIL]: [22, 18, 15], [R_URANIUM]: [157, 255, 58], [R_VEIN]: [176, 96, 236], fertile: [92, 98, 40], burnt: [38, 32, 29],
};

function initMinimap(canvas) {
  MM.canvas = canvas;
  MM.ctx = canvas.getContext('2d');
}

/** Size the minimap for the current screen and map. Returns its CSS width. */
function layoutMinimap() {
  if (!S || !MM.canvas) return 0;
  MM.w = R.w > R.h && R.h < 520 ? 84 : R.w >= 700 ? 156 : 100; // (a phone on its side is short, not wide: it had the big one, two thirds of its height)
  MM.h = Math.round((MM.w * S.H) / S.W);
  MM.canvas.style.width = MM.w + 'px';
  MM.canvas.style.height = MM.h + 'px';
  MM.canvas.width = Math.round(MM.w * R.dpr);
  MM.canvas.height = Math.round(MM.h * R.dpr);
  MM.dirty = true;
  return MM.w;
}

function rebuildMinimapBase() {
  if (!MM.tiles || MM.tiles.width !== S.W || MM.tiles.height !== S.H) {
    MM.tiles = document.createElement('canvas');
    MM.tiles.width = S.W; MM.tiles.height = S.H;
    MM.baseCtx = MM.tiles.getContext('2d');
  }
  const img = MM.baseCtx.createImageData(S.W, S.H);
  const team = PLAYER_COLORS.map((c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
  for (let t = 0; t < S.W * S.H; t++) {
    const terr = S.terrain[t];
    let c = terr === T_WATER ? MM_COLORS.water : terr === T_CHASM ? (R.void ? MM_VOID : MM_COLORS.chasm) : terr === T_ROCK ? MM_COLORS.rock : S.res[t] === R_OIL ? MM_COLORS[R_OIL] : S.ramp[t] ? MM_COLORS.ramp
      : S.fert && S.fert[t] ? MM_COLORS.fertile : (S.burnt && S.burnt[t]) || (S.ash && S.ash[t] > SCARS.light) ? MM_COLORS.burnt : S.crater && S.crater[t] >= 3 ? [70, 56, 40] : MM_COLORS.ground;
    const blend = R.biomeMix?.[t] || 0;
    if (blend) {
      const key = c === MM_COLORS.ground ? 'ground' : c === MM_COLORS.water ? 'water' : c === MM_COLORS.rock ? 'rock' : null;
      if (key) c = mixBiomeRGB(c, R.secondRegion.mm[key], blend);
    }
    if (terr === T_GROUND && (S.grove || S.wet || S.shift || S.rsvBank) && typeof t2MiniColor === 'function') c = t2MiniColor(t, c); // (groves, irrigated and shifted land: js/terraform2.js)
    if (terr === T_GROUND && (S.ewK || S.fld || S.caveIn) && typeof t4MiniColor === 'function') c = t4MiniColor(t, c); // (earthworks, a flood, a groove: js/terraform4.js)
    if (terr === T_GROUND && (S.seams || S.sbed) && typeof t3MiniColor === 'function') c = t3MiniColor(t, c); // (found seams and Crystal Seedbeds: js/terraform3.js)
    if (R.greenMap && typeof t5MiniGreen === 'function') c = t5MiniGreen(t, c); // (the Green layer: land made ready, the rest dimmed; js/terraform5.js)
    // Lava glows orange, fords show as gravel shallows, tidal flats as sand (or shallows), the fault as a dark scar.
    if (terr === T_WATER && ((S.lava && S.lava[t]) || renderBiomeAt(t) === 'volcanic')) c = [236, 104, 34];
    else if (terr === T_WATER && S.ford && S.ford[t]) c = [150, 160, 140];
    else if (S.tidal && S.tidal[t]) c = terr === T_WATER ? [Math.min(255, c[0] + 40), Math.min(255, c[1] + 50), Math.min(255, c[2] + 45)] : [184, 164, 120];
    else if (S.fault && S.fault[t] && terr === T_GROUND && !S.res[t]) c = [c[0] * 0.62, c[1] * 0.6, c[2] * 0.58];
    if (terr === T_GROUND && !S.res[t] && !S.ramp[t] && !(S.tidal && S.tidal[t])) {
      // Higher ground is lighter.
      const f = 0.8 + 0.09 * (S.elev[t] + (R.levelOffset || 0));
      c = [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];
    }
    const o = S.owner[t];
    const k = o >= 0 && terr === T_GROUND ? 0.22 : 0; // (its border is drawn as a line: minimapDetail)
    const i = t * 4;
    img.data[i] = c[0] + (k ? (team[o][0] - c[0]) * k : 0);
    img.data[i + 1] = c[1] + (k ? (team[o][1] - c[1]) * k : 0);
    img.data[i + 2] = c[2] + (k ? (team[o][2] - c[2]) * k : 0);
    img.data[i + 3] = 255;
  }
  MM.baseCtx.putImageData(img, 0, 0);
  minimapDetail(team);
  MM.dirty = false;
  MM.roadVer = S.roadVer;
  MM.ver = S.territoryVer;
  MM.builtAt = R.time;
}

/**
 * The minimap's picture at a few pixels a tile (MM.base): the tile colours smoothed, the land's relief (higher ground
 * lit along its top-left edges and casting a little shade down-right), a pale line of surf along every shore, the
 * roads as fine light lines, each colony's border as a crisp line in its colour, and the resources as small dots in
 * their colours (instead of whole tiles), so it reads as a map rather than a mosaic.
 */
function minimapDetail(team) {
  const W = S.W, H = S.H, K = clamp(Math.ceil(((MM.w || 156) * (R.dpr || 1)) / W), 2, 5);
  if (!MM.base || MM.base.width !== W * K || MM.base.height !== H * K) { MM.base = document.createElement('canvas'); MM.base.width = W * K; MM.base.height = H * K; }
  const g = MM.base.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.clearRect(0, 0, W * K, H * K);
  g.drawImage(MM.tiles, 0, 0, W * K, H * K);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = 0.45;
  g.drawImage(MM.tiles, 0, 0, W * K, H * K); // (crisp over the smooth, at half strength: soft but not blurred)
  g.globalAlpha = 1;
  const el = (i, j) => (inMap(i, j) && S.terrain[tIdx(i, j)] !== T_WATER && S.terrain[tIdx(i, j)] !== T_CHASM ? S.elev[tIdx(i, j)] + (S.terrain[tIdx(i, j)] === T_ROCK ? 1.5 : 0) : -1);
  const lit = 'rgba(255,240,215,0.28)', shade = 'rgba(20,10,4,0.32)', surf = 'rgba(205,235,240,0.55)';
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = j * W + i, e = el(i, j), x = i * K, y = j * K;
    if (e >= 0) {
      if (el(i, j - 1) >= 0 && e > el(i, j - 1)) { g.fillStyle = lit; g.fillRect(x, y, K, Math.max(1, K * 0.3)); }
      if (el(i - 1, j) >= 0 && e > el(i - 1, j)) { g.fillStyle = lit; g.fillRect(x, y, Math.max(1, K * 0.3), K); }
      if (e > el(i, j + 1) && el(i, j + 1) >= 0) { g.fillStyle = shade; g.fillRect(x, y + K, K, Math.max(1, K * 0.45)); }
      if (e > el(i + 1, j) && el(i + 1, j) >= 0) { g.fillStyle = shade; g.fillRect(x + K, y, Math.max(1, K * 0.45), K); }
    } else if (S.terrain[t] === T_WATER) {
      g.fillStyle = surf;
      for (const [di, dj] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        if (!inMap(i + di, j + dj) || S.terrain[tIdx(i + di, j + dj)] === T_WATER) continue;
        const w = Math.max(1, K * 0.25);
        if (dj < 0) g.fillRect(x, y, K, w); else if (dj > 0) g.fillRect(x, y + K - w, K, w); else if (di < 0) g.fillRect(x, y, w, K); else g.fillRect(x + K - w, y, w, K);
      }
    }
  }
  // roads: a fine light line from each tile's middle to its road neighbours
  g.strokeStyle = 'rgba(232,230,220,0.5)'; g.lineWidth = Math.max(1, K * 0.3); g.lineCap = 'round';
  g.beginPath();
  for (let t = 0; t < W * H; t++) {
    if (!S.road[t]) continue;
    const i = t % W, j = (t / W) | 0, cx = (i + 0.5) * K, cy = (j + 0.5) * K;
    g.moveTo(cx, cy); g.lineTo(cx + 0.01, cy);
    if (i + 1 < W && S.road[t + 1]) { g.moveTo(cx, cy); g.lineTo(cx + K, cy); }
    if (j + 1 < H && S.road[t + W]) { g.moveTo(cx, cy); g.lineTo(cx, cy + K); }
  }
  g.stroke();
  // borders: each colony's edge, a crisp line just inside its land
  const bw = Math.max(1, K * 0.4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = j * W + i, o = S.owner[t];
    if (o < 0 || !team[o]) continue;
    g.fillStyle = `rgb(${team[o][0]},${team[o][1]},${team[o][2]})`;
    const x = i * K, y = j * K;
    if (j === 0 || S.owner[t - W] !== o) g.fillRect(x, y, K, bw);
    if (j === H - 1 || S.owner[t + W] !== o) g.fillRect(x, y + K - bw, K, bw);
    if (i === 0 || S.owner[t - 1] !== o) g.fillRect(x, y, bw, K);
    if (i === W - 1 || S.owner[t + 1] !== o) g.fillRect(x + K - bw, y, bw, K);
  }
  // resources: a dot each, in its colour with a dark rim
  for (let t = 0; t < W * H; t++) {
    const r = S.res[t];
    if (!r || r === R_OIL || !MM_COLORS[r]) continue;
    const c = MM_COLORS[r], i = t % W, j = (t / W) | 0, rad = Math.max(0.8, K * 0.32);
    g.fillStyle = 'rgba(10,10,12,0.55)'; g.beginPath(); g.arc((i + 0.5) * K + 0.3, (j + 0.5) * K + 0.4, rad + 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.beginPath(); g.arc((i + 0.5) * K, (j + 0.5) * K, rad, 0, Math.PI * 2); g.fill();
  }
}

/** The tag on an Airfield with planes in its hangar: a plane and how many (centre x, top y). */
function drawHangarTag(ctx, x, y, z, n) {
  const h = Math.max(13, z * 0.24), w = h * 2.1, x0 = x - w / 2, y0 = y - h * 0.6;
  ctx.save();
  ctx.fillStyle = 'rgba(10,18,28,0.82)'; ctx.strokeStyle = 'rgba(127,227,255,0.65)'; ctx.lineWidth = 1;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x0, y0, w, h, h / 2); else ctx.rect(x0, y0, w, h);
  ctx.fill(); ctx.stroke();
  // a little plane, nose up
  const px = x0 + h * 0.62, py = y0 + h / 2, s = h * 0.36;
  ctx.fillStyle = '#bff2ff';
  ctx.beginPath();
  ctx.moveTo(px, py - s); ctx.lineTo(px + s * 0.18, py - s * 0.35); ctx.lineTo(px + s, py + s * 0.15); ctx.lineTo(px + s * 0.18, py + s * 0.05);
  ctx.lineTo(px + s * 0.12, py + s * 0.7); ctx.lineTo(px + s * 0.45, py + s); ctx.lineTo(px - s * 0.45, py + s); ctx.lineTo(px - s * 0.12, py + s * 0.7);
  ctx.lineTo(px - s * 0.18, py + s * 0.05); ctx.lineTo(px - s, py + s * 0.15); ctx.lineTo(px - s * 0.18, py - s * 0.35);
  ctx.closePath(); ctx.fill();
  ctx.font = `700 ${Math.round(h * 0.72)}px system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2f6ff';
  ctx.fillText('×' + n, x0 + h * 1.12, py + 0.5);
  ctx.restore();
}

/** A small marker pointing down at a unit (centre x, y; size r): a coloured triangle with a dark rim. */
function drawUnitMarker(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = 'rgba(8,16,26,0.9)'; ctx.lineWidth = Math.max(1.2, r * 0.22);
  ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.7); ctx.lineTo(x + r, y - r * 0.7); ctx.lineTo(x, y + r * 0.6); ctx.closePath();
  ctx.stroke(); ctx.fill();
  ctx.restore();
}

function renderMinimap() {
  if (!MM.on || !S || !MM.ctx || !MM.w) return;
  if ((MM.dirty || MM.ver !== S.territoryVer || MM.roadVer !== S.roadVer) && R.time - MM.builtAt > 0.4) rebuildMinimapBase();
  if (!MM.base) rebuildMinimapBase();
  const ctx = MM.ctx, sx = MM.w / S.W, sy = MM.h / S.H, k = MM.canvas.width / MM.w;
  ctx.setTransform(k, 0, 0, k, 0, 0); // (from the canvas itself, whatever the drawing resolution is now)
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(MM.base, 0, 0, MM.w, MM.h);
  ctx.imageSmoothingEnabled = false;
  // The Murmur's tunnels, violet threads (brighter at night).
  const mmT = S.tun ? minimapTunnels() : null;
  if (mmT) { ctx.globalAlpha = 0.45 + 0.4 * fxNight(); ctx.drawImage(mmT, 0, 0, MM.w, MM.h); ctx.globalAlpha = 1; }
  for (const b of S.buildings) {
    if (b.dead || b.type === 'burrow') continue;
    const big = b.type === 'lander' ? 2.2 : 1.3;
    const w = Math.max(2.5, sx * big), h = Math.max(2.5, sy * big);
    const x = (b.x + 0.5) * sx - w / 2, y = (b.y + 0.5) * sy - h / 2;
    ctx.fillStyle = 'rgba(8,12,18,0.75)'; ctx.fillRect(x - 0.6, y - 0.6, w + 1.2, h + 1.2);
    ctx.fillStyle = b.built ? (BDEFS[b.type].wild ? WILD_COLOR : PLAYER_COLORS[b.owner]) : 'rgba(255,255,255,0.7)';
    ctx.fillRect(x, y, w, h);
    if (b.built) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y, w, Math.max(0.6, h * 0.3)); }
    if (b.type === 'lander') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1); }
  }
  if (typeof drawRadMinimap === 'function') drawRadMinimap(ctx, sx, sy); // (radiation zones and breached Reactors: js/radfx.js)
  // Trade routes: each Terminal's lane (the way its convoys drive), dashed in its owner's colour (a rival's fainter:
  // a raider's map), and the convoys on them, gold dots (flashing red when one was hit just now).
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type].terminal || !b.route || !b.lane || b.lane.length < 2) continue;
    const mine = b.owner === ME;
    ctx.strokeStyle = PLAYER_COLORS[b.owner] || '#ffffff'; ctx.globalAlpha = mine ? 0.9 : 0.55; ctx.lineWidth = mine ? 1.6 : 1.1;
    ctx.setLineDash([3, 2.5]);
    ctx.beginPath();
    b.lane.forEach((t, k) => { const x = ((t % S.W) + 0.5) * sx, y = (((t / S.W) | 0) + 0.5) * sy; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  for (const u of S.bots) {
    if (u.dead || u.inside || !u.trade) continue;
    const b = getE(u.trade), hit = b && b.convoyHit !== undefined && S.time - b.convoyHit < 6 && (R.time * 4) % 2 < 1;
    ctx.fillStyle = hit ? '#ff5a6e' : '#ffcf4a'; ctx.strokeStyle = '#0b1420'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(u.x * sx, u.y * sy, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // An Orbital Lift's fall line: its owner's colour, faint; flashing red while the cable is weak or coming down.
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].lift) continue;
    const weak = b.armor < BDEFS.lift.armor * LIFT.weak, [dx, dy] = LIFT_DIRS[b.lfDir || 0], n = liftLineTiles(b.x, b.y, b.lfDir || 0).length + 1.5;
    ctx.strokeStyle = weak && (R.time * 3) % 2 < 1 ? '#ff4a4a' : PLAYER_COLORS[b.owner] || '#fff'; ctx.globalAlpha = weak ? 0.95 : 0.4; ctx.lineWidth = weak ? 2 : 1;
    ctx.beginPath(); ctx.moveTo((b.x + 1.5 + dx * 1.5) * sx, (b.y + 1.5 + dy * 1.5) * sy); ctx.lineTo((b.x + 1.5 + dx * n) * sx, (b.y + 1.5 + dy * n) * sy); ctx.stroke(); ctx.globalAlpha = 1;
  }
  for (const f of S.liftFalls || []) {
    const [dx, dy] = LIFT_DIRS[f.d], n = f.n + 1.5;
    ctx.strokeStyle = (R.time * 4) % 2 < 1 ? '#ff4a4a' : '#ffd0a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo((f.ax + 1.5 + dx * 1.5) * sx, (f.ay + 1.5 + dy * 1.5) * sy); ctx.lineTo((f.ax + 1.5 + dx * n) * sx, (f.ay + 1.5 + dy * n) * sy); ctx.stroke();
  }
  // A Great Uplink transmitting: rings pulsing out from it in its owner's colour (red while jammed or without power).
  for (const b of S.buildings) {
    if (b.dead || !b.built || !b.gOn || !BDEFS[b.type].gup) continue;
    const c = bCentre(b), x = c.x * sx, y = c.y * sy, ph = gupPhase(), bad = b.gJam || !b.gPow;
    ctx.strokeStyle = bad && (R.time * 4) % 2 < 1 ? '#ff4030' : PLAYER_COLORS[b.owner] || '#fff'; ctx.lineWidth = 1.6;
    for (const k of [0, 0.5]) { const f = (ph + k) % 1; ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.arc(x, y, 3 + f * 12, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  // Murmur tunnel exits: violet rings round a dark hole.
  for (const b of S.buildings) {
    if (b.dead || b.type !== 'burrow') continue;
    const x = (b.x + 0.5) * sx, y = (b.y + 0.5) * sy, r = Math.max(2.4, sx * 1.1);
    ctx.fillStyle = '#1a0d1c'; ctx.strokeStyle = WILD_COLOR; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // A Harrow: a big violet ring pulsing round it, so it's seen coming from anywhere on the map.
  for (const u of S.bots) {
    if (u.dead || u.type !== 'harrow') continue;
    const x = u.x * sx, y = u.y * sy, f = (R.time * 1.4) % 1;
    ctx.fillStyle = WILD_COLOR; ctx.beginPath(); ctx.arc(x, y, Math.max(3.2, sx * 1.45), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8d0ff'; ctx.lineWidth = 2; ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.arc(x, y, Math.max(4, sx * 1.6) + f * 10, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (S.caves && typeof mouthsMinimap === 'function') mouthsMinimap(ctx, sx, sy); // (Hollowgate: the ways through the wall)
  // The Hollow's breaches: soft pools of pale gold, the only daylight down there.
  if (S.hollow) for (const b of S.hollow.breaches) {
    ctx.fillStyle = 'rgba(255,214,140,0.4)';
    ctx.beginPath(); ctx.arc((b.x + 0.5) * sx, (b.y + 0.5) * sy, Math.max(2.5, b.r * sx), 0, Math.PI * 2); ctx.fill();
  }
  // The Ring drizzle's new deposits (updateDrizzle): a quiet pulsing ring for a few seconds where each came down.
  if (S.drizzle) for (const d of S.drizzle.spots) {
    const age = S.time - d.at;
    if (age < 0 || age > 12) continue;
    const f = (R.time * 1.2) % 1, x = ((d.t % S.W) + 0.5) * sx, y = (((d.t / S.W) | 0) + 0.5) * sy;
    ctx.strokeStyle = d.r === R_CRYSTAL ? '#9fe4ff' : d.r === R_URANIUM ? '#c6ff7a' : '#ffc27a'; ctx.lineWidth = 1.2;
    ctx.globalAlpha = (1 - f) * (1 - age / 12);
    ctx.beginPath(); ctx.arc(x, y, 2 + f * 6, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Trade Posts: gold diamonds.
  if (S.posts) for (const p of S.posts) {
    const x = (p.x + 0.5) * sx, y = (p.y + 0.5) * sy, r = Math.max(3, sx * 1.4);
    ctx.fillStyle = '#ffcf4a'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  for (const u of S.bots) {
    if (u.dead || u.inside || !isArmy(u)) continue;
    ctx.fillStyle = MM_WARBOT[u.owner] || MM_WARBOT[1];
    ctx.fillRect(u.x * sx - 1, u.y * sy - 1, 2, 2);
  }
  if (S.grave) graveMinimap(ctx, sx, sy); // (The Graveyard: the Arbiter, js/grave.js)
  if (S.space && typeof fleetMinimap === 'function') fleetMinimap(ctx, sx, sy); // (capital ships: js/fleet.js)
  // Uplinks: a ringed dot each, in the holder's colour (white while no one holds it; flashing while jammed).
  if (S.uplinks) for (const u of S.uplinks) {
    if (u.arb) continue; // (The Graveyard's: the Arbiter, above)
    const x = (u.x + 0.5) * sx, y = (u.y + 0.5) * sy, r = Math.max(3.5, sx * 2);
    const c = u.jam && (R.time * 4) % 2 < 1 ? '#ff4030' : u.owner >= 0 ? PLAYER_COLORS[u.owner] : '#f2f6fa';
    ctx.fillStyle = c; ctx.strokeStyle = '#0b1420'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r + 2.2, 0, Math.PI * 2); ctx.stroke();
  }
  // Orbital platforms: a small square at each control box in its holder's colour (white while no one holds it), and a lit stripe along each raised bridge.
  if (S.orb) {
    for (const B of S.orb.br) if (B.up) { ctx.fillStyle = 'rgba(255,90,70,0.8)'; ctx.fillRect(B.x0 * sx, B.y0 * sy, (B.x1 - B.x0 + 1) * sx, (B.y1 - B.y0 + 1) * sy); }
    for (const b of S.orb.bx) {
      const x = (b.x + 0.5) * sx, y = (b.y + 0.5) * sy, r = Math.max(2.5, sx * 1.2);
      ctx.fillStyle = b.owner >= 0 ? PLAYER_COLORS[b.owner] : '#f2f6fa'; ctx.strokeStyle = '#0b1420'; ctx.lineWidth = 1;
      ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    }
  }
  // Howitzers: a triangle each (yours in your colour), so they're easy to find.
  for (const u of S.bots) {
    if (u.dead || u.inside || !BOTS[u.type].siege || u.owner < 0) continue;
    const x = u.x * sx, y = u.y * sy, r = Math.max(3, sx * 1.6);
    ctx.fillStyle = PLAYER_COLORS[u.owner] || '#ffffff'; ctx.strokeStyle = '#0b1420'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.9, y + r * 0.7); ctx.lineTo(x - r * 0.9, y + r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (R.workerView) for (const u of S.bots) { // the workers view: your Workers, in the colour of what they're doing
    if (u.dead || u.inside || u.owner !== ME || u.type !== 'worker') continue;
    ctx.fillStyle = WORKER_VIEW[workerViewKind(u)][0];
    ctx.fillRect(u.x * sx - 1.5, u.y * sy - 1.5, 3, 3);
  }
  for (const b of S.buildings) {
    if (b.dead || S.time - b.lastHit > 2) continue;
    ctx.strokeStyle = (R.time * 4) % 2 < 1 ? '#ffffff' : '#ff5a6e';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc((b.x + 0.5) * sx, (b.y + 0.5) * sy, 4, 0, Math.PI * 2); ctx.stroke();
  }
  for (const r of S.rallies) {
    if (r.owner !== ME) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x * sx - 0.5, r.y * sy - 5, 1.5, 5);
    const ag = r.grp ? agById(r.grp) : null; // (an Army Group's flag: in its colour)
    ctx.fillStyle = ag ? AGROUP.colors[ag.n - 1] : PLAYER_COLORS[ME];
    ctx.fillRect(r.x * sx + 1, r.y * sy - 5, 3, 2.5);
  }
  for (const m of S.missiles) {
    let k = Math.min(1, m.t / m.dur);
    if (m.nuke) { // (a nuclear missile: blinking red at its Silo until liftoff, then on its way)
      const ph = nukePhase(m), lead = ph.left + ph.lift;
      if (ph.lift < 0) { if (Math.sin(R.time * 10) > -0.3) { ctx.fillStyle = '#ff3a2a'; ctx.fillRect(m.x0 * sx - 2, m.y0 * sy - 2, 4, 4); } continue; }
      k = clamp(ph.lift / Math.max(0.1, lead), 0, 1);
    }
    ctx.fillStyle = '#ffcf4a';
    ctx.fillRect(lerp(m.x0, m.x1, k) * sx - 1.5, lerp(m.y0, m.y1, k) * sy - 1.5, 3, 3);
  }
  if ((S.crew || (typeof COOP !== 'undefined' && COOP.pings.length)) && typeof drawCoopMini === 'function') drawCoopMini(ctx, sx, sy); // (co-op: pings and the partner's cursor)
  const a = viewToWorld(0, 0), c = viewToWorld(R.w, R.h);
  const vx = clamp(a.x, 0, S.W) * sx, vy = clamp(a.y, 0, S.H) * sy, vw = (clamp(c.x, 0, S.W) - clamp(a.x, 0, S.W)) * sx, vh = (clamp(c.y, 0, S.H) - clamp(a.y, 0, S.H)) * sy;
  // the view: a soft dark edge so it shows on pale ground, a thin white frame, brighter corners
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2.6; ctx.strokeRect(vx, vy, vw, vh);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1; ctx.strokeRect(vx, vy, vw, vh);
  const cl = Math.min(6, vw / 3, vh / 3);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath();
  for (const [px, py, dx, dy] of [[vx, vy, 1, 1], [vx + vw, vy, -1, 1], [vx, vy + vh, 1, -1], [vx + vw, vy + vh, -1, -1]]) { ctx.moveTo(px + dx * cl, py); ctx.lineTo(px, py); ctx.lineTo(px, py + dy * cl); }
  ctx.stroke();
}


/* ------------------------------------------------------------------ aircraft */

/** A Cargo Plane's outline, facing +x (in tiles, for one 2.4 tiles long): fuselage, high swept wing, T-tail. */
function planeOutline(ctx, L) {
  const W = L * 0.98; // wingspan about the length, like the real thing
  ctx.beginPath();
  // fuselage
  ctx.moveTo(L * 0.5, 0);
  ctx.quadraticCurveTo(L * 0.47, -L * 0.055, L * 0.38, -L * 0.07);
  ctx.lineTo(-L * 0.3, -L * 0.07); ctx.lineTo(-L * 0.47, -L * 0.03); ctx.lineTo(-L * 0.47, L * 0.03); ctx.lineTo(-L * 0.3, L * 0.07);
  ctx.lineTo(L * 0.38, L * 0.07); ctx.quadraticCurveTo(L * 0.47, L * 0.055, L * 0.5, 0);
  ctx.closePath();
  // wing, swept back
  ctx.moveTo(L * 0.12, -L * 0.06); ctx.lineTo(-L * 0.06, -W / 2); ctx.lineTo(-L * 0.15, -W / 2); ctx.lineTo(-L * 0.12, -L * 0.06); ctx.closePath();
  ctx.moveTo(L * 0.12, L * 0.06); ctx.lineTo(-L * 0.06, W / 2); ctx.lineTo(-L * 0.15, W / 2); ctx.lineTo(-L * 0.12, L * 0.06); ctx.closePath();
  // T-tail's stabiliser
  ctx.moveTo(-L * 0.36, -L * 0.02); ctx.lineTo(-L * 0.47, -L * 0.2); ctx.lineTo(-L * 0.53, -L * 0.2); ctx.lineTo(-L * 0.5, -L * 0.02); ctx.closePath();
  ctx.moveTo(-L * 0.36, L * 0.02); ctx.lineTo(-L * 0.47, L * 0.2); ctx.lineTo(-L * 0.53, L * 0.2); ctx.lineTo(-L * 0.5, L * 0.02); ctx.closePath();
}

/**
 * A Cargo Plane at (sx, sy): on the ground (alt 0) or up to cruising height (alt 1), when it looks a little
 * bigger and its shadow falls further off down the sun. Engine trails stream behind it in the air.
 */
function drawPlane(ctx, u, sx, sy, s, alt) {
  if (BOTS[u.type].airship) { drawAirship(ctx, u, sx, sy, s, alt); return; } // (from {type, owner, face, rface, hp, maxHp, parked} alone, too: a falling wreck)
  const bomber = !!BOTS[u.type].bomber;
  const f = u.rface ?? u.face ?? 0, L = s * (1.6 + 0.85 * alt) * (bomber ? 0.72 : 1), off = s * (0.07 + 1.1 * alt);
  ctx.save();
  ctx.translate(sx + off * 0.7, sy + off);
  ctx.rotate(f);
  ctx.fillStyle = `rgba(4,10,16,${0.34 - 0.14 * alt})`;
  planeOutline(ctx, L * (1 - 0.06 * alt));
  ctx.fill();
  ctx.restore();
  if (alt > 0.15) {
    // Engine trails: four faint streaks from the engines under the wing.
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(f);
    const run = L * (0.5 + 0.6 * alt);
    for (const k of bomber ? [-0.045, 0.045] : [-0.3, -0.17, 0.17, 0.3]) {
      const g = ctx.createLinearGradient(-L * 0.05, 0, -L * 0.05 - run, 0);
      g.addColorStop(0, `rgba(240,246,255,${0.32 * alt})`); g.addColorStop(1, 'rgba(240,246,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, s * 0.05);
      const x0 = bomber ? -L * 0.47 : -L * 0.05 + Math.abs(k) * L * 0.18;
      ctx.beginPath(); ctx.moveTo(x0, k * L); ctx.lineTo(x0 - run, k * L * 1.02); ctx.stroke();
    }
    ctx.restore();
  }
  const art = artFor(u.type, u.owner);
  if (art) drawArt(ctx, art, sx, sy, L, f);
  else {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(f);
    ctx.fillStyle = '#6d757c'; planeOutline(ctx, L); ctx.fill();
    ctx.fillStyle = PLAYER_COLORS[u.owner];
    ctx.fillRect(-L * 0.5, -L * 0.03, L * 0.1, L * 0.06);
    ctx.fillStyle = '#3d444a';
    for (const k of [-0.3, -0.17, 0.17, 0.3]) ctx.fillRect(-L * 0.02 + Math.abs(k) * L * 0.18, k * L - L * 0.018, L * 0.09, L * 0.036);
    ctx.restore();
  }
  const bh = Math.max(2, s * 0.05);
  if (!u.parked) hpBar(ctx, u.id, u.hp / u.maxHp, sx - s * 0.3, sy - s * 0.6, s * 0.6, bh);
  // Its fuel gauge (yours only), below it (the health bar is above): the tank, in the Fuel colour, going orange
  // when it runs low.
  if (u.owner === ME && !R.clean && u.bat !== undefined) { // (not a wreck: it has no tank)
    const w = s * 0.6, y = sy + s * 0.62, f = clamp(u.bat, 0, 100) / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - w / 2 - 1, y - 1, w + 2, bh + 2);
    ctx.fillStyle = f < 0.25 ? '#ff8a3c' : GOOD.fuel.color; ctx.fillRect(sx - w / 2, y, w * f, bh);
  }
}

/*
 * The Airship (art: airship@T, renderer/b/airship.js v=c, the armoured blimp; straight down, facing right, 30 world
 * units across: AIRSHIP_ART.frame tiles). Drawn frame × (0.94 + 0.1 alt) tiles across, so it grows a touch as it climbs
 * off a Mast and shrinks as it comes down (like the Cargo Plane at takeoff). Moored (alt 0) it hangs at the Mast's
 * mooring cup (the sim puts it there: AIRSHIP.lift, shipMooring), its shadow close below; as it climbs its shadow
 * falls further down-sun. Its
 * four lift fans (the marks fan0-3, as fractions of the frame from its middle, `fanR` their blades) spin in code over
 * the art, and at night a soft pool of team light lies on the ground under it.
 */
const AIRSHIP_ART = { frame: 3, fans: [[0.1722, -0.24], [0.1722, 0.24], [-0.1811, -0.24], [-0.1811, 0.24]], fanR: 0.05 };

/** Airship u at (sx, sy) on screen (the ground under it), tile size s, height alt (0 moored at a Mast, 1 cruising). */
function drawAirship(ctx, u, sx, sy, s, alt) {
  const f = u.rface ?? u.face ?? 0, F = s * AIRSHIP_ART.frame * (0.94 + 0.1 * alt), x = sx, y = sy;
  const ext = F * (0.39 * Math.abs(Math.sin(f)) + 0.3 * Math.abs(Math.cos(f))); // (how far its hull and fans reach up and down the screen)
  const off = s * (0.8 + 0.25 * alt), shx = x + off * 0.7, shy = y + off; // its shadow, down-sun (as a plane's)
  if (TOD.active && TOD.state.pools > 0.05 && typeof drawLightPool === 'function' && !u.parked) drawLightPool(ctx, shx, shy, s * 1.35, PLAYER_COLORS[u.owner] || '#ffffff');
  const sh = ART['airship-shadow'];
  ctx.save();
  ctx.globalAlpha *= (0.34 - 0.06 * alt) * (TOD.active ? 1 - 0.45 * (TOD.state.pools || 0) : 1); // (as a plane's: 0.3 by day, fainter at night)
  if (sh) drawArtRaw(ctx, sh, shx, shy, F, f);
  else { ctx.fillStyle = 'rgba(4,10,16,0.3)'; ctx.translate(shx, shy); ctx.rotate(f); ctx.beginPath(); ctx.ellipse(0, 0, F * 0.38, F * 0.17, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  const art = artFor('airship', u.owner);
  if (art) drawArt(ctx, art, x, y, F, f);
  else {
    ctx.save(); ctx.translate(x, y); ctx.rotate(f);
    ctx.fillStyle = '#4f565e'; ctx.beginPath(); ctx.ellipse(0, 0, F * 0.37, F * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PLAYER_COLORS[u.owner] || '#ffffff'; ctx.lineWidth = Math.max(1, F * 0.012); ctx.stroke();
    ctx.fillStyle = '#3a4046';
    for (const [fx, fy] of AIRSHIP_ART.fans) { ctx.beginPath(); ctx.arc(fx * F, fy * F, F * 0.062, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  drawAirshipFans(ctx, u, x, y, F, f, alt);
  const bh = Math.max(2, s * 0.05);
  if (!u.parked) hpBar(ctx, u.id, u.hp / u.maxHp, x - s * 0.45, y - ext - bh - 2, s * 0.9, bh);
  // Its fuel gauge (yours only), below it, as a plane's.
  if (u.owner === ME && !R.clean && u.bat !== undefined && !u.parked) {
    const w = s * 0.9, gy = y + ext + 2, k = clamp(u.bat, 0, 100) / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2 - 1, gy - 1, w + 2, bh + 2);
    ctx.fillStyle = k < 0.25 ? '#ff8a3c' : GOOD.fuel.color; ctx.fillRect(x - w / 2, gy, w * k, bh);
  }
}

/** The Airship's four lift fans turning: a dark blur over each fan's still blades in the art, and blades sweeping round. */
function drawAirshipFans(ctx, u, x, y, F, f, alt) {
  const r = F * AIRSHIP_ART.fanR;
  if (r < 2.5) return; // (too small to see turn)
  const spin = (R.time || 0) * (9 + 7 * alt) + (u.id || 0) * 0.7, dark = TOD.active ? 1 - 0.65 * (TOD.state.pools || 0) : 1;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(f);
  AIRSHIP_ART.fans.forEach(([fx, fy], k) => {
    const a = (k % 2 ? -1 : 1) * spin + k * 1.3;
    ctx.save();
    ctx.translate(fx * F, fy * F);
    ctx.fillStyle = 'rgba(16,19,22,0.62)';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.97, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(a);
    for (let b = 0; b < 3; b++) {
      ctx.rotate((Math.PI * 2) / 3);
      // the blade's motion blur, a fading sweep behind it, then the blade itself
      const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 0.95);
      g.addColorStop(0, `rgba(150,160,170,${0.05 * dark})`); g.addColorStop(1, `rgba(150,160,170,${0.32 * dark})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.95, -0.9, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(${Math.round(120 * dark)},${Math.round(130 * dark)},${Math.round(140 * dark)},0.85)`;
      ctx.beginPath(); ctx.moveTo(r * 0.2, -r * 0.05); ctx.lineTo(r * 0.92, -r * 0.12); ctx.lineTo(r * 0.92, r * 0.05); ctx.lineTo(r * 0.2, r * 0.07); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#2b3136';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

/** A Mooring Mast selected: its Airship line, dashed in its owner's colour to the other Mast; linking: to the pointer. */
function drawMastLine(ctx, b, ox, oy, z) {
  const o = mastPartner(b), col = PLAYER_COLORS[b.owner] || '#ffffff', head = AIRSHIP.lift;
  const line = (x0, y0, x1, y1, ok) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(8,12,18,0.55)'; ctx.lineWidth = Math.max(4, z * 0.12); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = ok ? col : '#ff6b6b'; ctx.lineWidth = Math.max(2, z * 0.06); ctx.setLineDash([z * 0.35, z * 0.22]);
    ctx.lineDashOffset = -((R.time || 0) * z * 0.8) % (z * 0.57);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.restore();
  };
  const cup = (m) => [ox + (m.x + 0.5) * z, oy + (m.y + 0.5 - head) * z];
  if (R.mode === 'mastlink' && typeof UI !== 'undefined' && UI.linkMast === b.id) {
    // every Mast it could link to ringed, and a line to the one under the pointer
    for (const m of S.buildings) {
      if (m === b || m.dead || m.owner !== b.owner || !BDEFS[m.type].mast) continue;
      const ok = !mastLineWhy(b.owner, b, m), [cx, cy] = cup(m);
      ctx.strokeStyle = ok ? col : 'rgba(255,107,107,0.7)'; ctx.lineWidth = Math.max(2, z * 0.05);
      ctx.beginPath(); ctx.arc(cx, cy + head * z, z * 0.62, 0, Math.PI * 2); ctx.stroke();
    }
    const h = R.aimHover;
    if (h) { const m = S.bAt[tIdx(h.i, h.j)] ? getE(S.bAt[tIdx(h.i, h.j)]) : null, [x0, y0] = cup(b); const ok = !!m && BDEFS[m.type].mast && !mastLineWhy(b.owner, b, m); const [x1, y1] = ok ? cup(m) : [ox + (h.i + 0.5) * z, oy + (h.j + 0.5) * z]; line(x0, y0, x1, y1, ok); }
    return;
  }
  if (!o) return;
  const [x0, y0] = cup(b), [x1, y1] = cup(o);
  line(x0, y0, x1, y1, true);
}


/* ------------------------------------------------------------------ Maglev lines */

/*
 * A Maglev line is drawn the way the design sheet proposed (renderer/preview/maglev_mock.py): a straight band of the
 * guideway tile (magdeck@T, one tile running east, repeated) from one Terminal's dock to the other's, MAGLEV.head tiles
 * up the screen, its shadow on the ground down-sun (MAG_SHADOW of its height), a pylon sprite on every spot with its
 * head under the band (squashed shorter on ground higher than the line's ends, stretched taller in a dip: MAG_LEVEL a
 * level, as the Viaduct's piers), the pods turned along the line at deck height with their shadows on the ground, and a
 * cut line as two bands with a gap and the fallen pylon (magpylon-cut@T) in it. At night the power rails glow in the
 * team colour, dimmed on a line without power. Shadows go down before the buildings (drawMaglevShadows); pylons, bands
 * and pods go over them (drawMaglevs), under the air. Nothing of it is baked: lines come and go.
 */
const MAG_SHADOW = [0.6, 0.55], MAG_LEVEL = 0.3, MAG_END = 0.44; // (the band ends this far short of a dock: the platform's rim)

/** The dock of Terminal b on screen, [x, y] (its tile centre, MAGLEV.head up). */
function magDock(b, ox, oy, z) { return [ox + (b.x + 0.5) * z, oy + (b.y + 0.5 - MAGLEV.head) * z]; }

/** The spans of the line A–B (A the near end) in tiles from A: [[d0, d1]], split at every cut. */
function magSpans(A, B) {
  const L = magPathLen(magPathOf(A, B)), cuts = magCut(A, B).map((c) => c.d).sort((p, q) => p - q), out = [];
  let d0 = MAG_END;
  for (const d of cuts) { out.push([d0, d - MAGLEV.spacing * 0.55]); d0 = d + MAGLEV.spacing * 0.55; }
  out.push([d0, L - MAG_END]);
  return out.filter(([a, b]) => b - a > 0.2);
}

/**
 * The straight pieces of path pts (tile coordinates) from d0 to d1 tiles along it: [[x0, y0, x1, y1]], each piece
 * running on a little past a bend (`ext` tiles) so the band's corners meet.
 */
function magPieces(pts, d0, d1, ext = 0.14) {
  const out = [];
  let base = 0;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k], L = dist(ax, ay, bx, by);
    const a = Math.max(d0, base), b = Math.min(d1, base + L);
    if (b - a > 0.01) {
      const ux = (bx - ax) / (L || 1), uy = (by - ay) / (L || 1);
      const s0 = a - base - (k > 1 && a <= base + 1e-6 ? ext : 0), s1 = b - base + (k < pts.length - 1 && b >= base + L - 1e-6 ? ext : 0);
      out.push([ax + ux * s0, ay + uy * s0, ax + ux * s1, ay + uy * s1]);
    }
    base += L;
  }
  return out;
}

/** The guideway tile repeated along a straight band on screen from (x0, y0) to (x1, y1), tile size z, for team `owner` (art, or a plain band). */
function magBand(ctx, owner, x0, y0, x1, y1, z, shadow) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy);
  if (L < 1) return;
  const ang = Math.atan2(dy, dx), art = artFor('magdeck', owner);
  ctx.save();
  ctx.translate(x0, y0); ctx.rotate(ang);
  if (shadow || !art) {
    ctx.fillStyle = shadow ? 'rgba(4,10,16,1)' : '#cbc6bb';
    ctx.fillRect(0, -z * 0.17, L, z * 0.34);
    if (!shadow) { ctx.fillStyle = PLAYER_COLORS[owner] || '#fff'; ctx.fillRect(0, -z * 0.17, L, Math.max(1, z * 0.03)); ctx.fillRect(0, z * 0.14, L, Math.max(1, z * 0.03)); }
    ctx.restore();
    return;
  }
  ctx.beginPath(); ctx.rect(0, -z / 2, L, z); ctx.clip();
  withTod(ctx, art, (v) => { const img = artMip(v, z * (R.drawScale || 1)); for (let x = 0; x < L; x += z) ctx.drawImage(img, x, -z / 2, z + 0.5, z); });
  ctx.restore();
}

/** At night: the power rails' glow along a span, in the team colour (dim on a line without power). */
function magGlow(ctx, owner, x0, y0, x1, y1, z, k) {
  if (!TOD.active || TOD.state.lights < 0.01 || k <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = PLAYER_COLORS[owner] || '#ffffff'; ctx.lineCap = 'round';
  ctx.globalAlpha *= 0.16 * TOD.state.lights * k; ctx.lineWidth = Math.max(2, z * 0.5);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.globalAlpha *= 1.6; ctx.lineWidth = Math.max(1, z * 0.22);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.restore();
}

/**
 * Every line on the map (built, suspended with an end lost, and going up as far as it's got): { A, B, fx, fy, spans, L,
 * owner, building, suspended } (A the key end; a lost end is its old tile).
 */
function magLinesToDraw() {
  const out = [];
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type].magterm) continue;
    for (const o of magPartners(b)) if (magKey(b, o) === b) {
      const pts = magPathOf(b, o), es = magEditSiteOf(b, o);
      out.push({ A: b, B: o, pts, fx: o.x + 0.5, fy: o.y + 0.5, L: magPathLen(pts), spans: magSpans(b, o), owner: b.owner, building: false,
        edit: es ? { pts: magPathOf({ x: b.x, y: b.y, magBends: es.magBends }, o), site: es } : null }); // (its bends being changed: the new path, dashed)
    }
    for (const m of magMiss(b)) {
      // The lost end's old tile for the spans; the pylons carry the key end's id (the lost Terminal's, if it was the key).
      const end = { x: m.x, y: m.y, id: 0 };
      const A = m.near ? { x: m.x, y: m.y, id: m.key ?? b.id, owner: b.owner, magLayout: m.layout || b.magLayout, magBends: m.bends || (m.key == null ? b.magBends : null) } : b, B = m.near ? { x: b.x, y: b.y, id: 0 } : end;
      const pts = magPathOf(A, B);
      out.push({ A, B, pts, fx: B.x + 0.5, fy: B.y + 0.5, L: magPathLen(pts), spans: magSpans(A, B), owner: b.owner, suspended: true, survivor: b, missing: end });
    }
    const s = magPending(b);
    if (s && !magRebuildSite(b, s)) {
      const kp = magSitePath(s, b), pts = s.magKey && s.magKey !== b.id ? kp.reverse() : kp, [fx, fy] = magSiteFar(s), L = magPathLen(pts), got = Math.min(L - MAG_END, Math.max(0, s.progress * L));
      out.push({ A: b, B: null, pts, fx, fy, L, spans: got > MAG_END + 0.2 ? [[MAG_END, got]] : [], owner: b.owner, building: true, site: s });
    }
  }
  return out;
}

/** The band shadows, on the ground before the buildings go down (the line's height, down-sun). */
function drawMaglevShadows(ctx, ox, oy, z) {
  const lines = magLinesToDraw();
  if (!lines.length && !(typeof UI !== 'undefined' && UI.placeType === 'maglev' && UI.ropeA && R.ropeEnd)) return;
  const H = MAGLEV.head, sx = MAG_SHADOW[0] * H * z, sy = MAG_SHADOW[1] * H * z;
  ctx.save();
  ctx.globalAlpha *= 0.26 * (TOD.active ? 1 - 0.55 * (TOD.state.pools || 0) : 1);
  for (const ln of lines) for (const [d0, d1] of ln.spans) for (const [x0, y0, x1, y1] of magPieces(ln.pts, d0, d1)) magBand(ctx, ln.owner, ox + x0 * z + sx, oy + y0 * z + sy, ox + x1 * z + sx, oy + y1 * z + sy, z, true);
  ctx.restore();
}

/** Shift the footing to the shoulder of a road or track, leaving the lane visible and open. */
function magPylonOffset(i, j) {
  const way = (x, y) => {
    if (!inMap(x, y)) return false;
    const t = tIdx(x, y);
    return !!(S.road[t] || S.plan[t] || S.rail[t] || S.railPlan[t]);
  };
  if (!way(i, j)) return [0, 0];
  const h = Number(way(i - 1, j)) + Number(way(i + 1, j));
  const v = Number(way(i, j - 1)) + Number(way(i, j + 1));
  return h >= v ? [0, 0.36] : [0.36, 0];
}

/** Pylon b (a building) at its foot (cx, cy): squashed or stretched so its head sits under the band (MAG_LEVEL a level of ground). */
function drawMagPylon(ctx, b, cx, cy, z, cut) {
  const [dx, dy] = magPylonOffset(b.x, b.y);
  cx += dx * z; cy += dy * z;
  const art = artFor(cut ? 'magpylon-cut' : 'magpylon', b.owner);
  let hs = 1;
  const pts = !cut && b.line && b.k ? magPylonPath(b) : null;
  if (pts) {
    // squashed or stretched so its head sits under the band (the ends' ground level along the line)
    const sp = magSpotsPath(pts).find((q) => q.k === b.k), L = magPathLen(pts) || 1, d = sp ? sp.d : b.k * MAGLEV.spacing, f = clamp(d / L, 0, 1);
    const [lx, ly, ux, uy] = magPathAt(pts, d), first = pts[0], last = pts[pts.length - 1];
    const el = (q) => S.elev[tIdx(Math.floor(q[0]), Math.floor(q[1]))];
    const ref = el(first) * (1 - f) + el(last) * f, e = (S.terrain[tIdx(b.x, b.y)] === T_GROUND ? S.elev[tIdx(b.x, b.y)] : 0) - ref;
    hs = clamp((MAGLEV.deck - MAG_LEVEL * e) / MAGLEV.deck, 0.3, 2.6);
    if (dx || dy) { drawMagPortal(ctx, cx - dx * z, cy - dy * z, z, lx - b.x - 0.5, ly - b.y - 0.5, ux, uy, dx, dy); return; } // (over a road or track: a portal over the way)
    // the arm from the head to the band (a pylon shifted to a shoulder, or standing at a road's side)
    const tx = cx + (lx - b.x - 0.5 - dx) * z;
    const ty = cy + (ly - b.y - 0.5 - dy - MAGLEV.head) * z;
    ctx.save();
    ctx.strokeStyle = '#858a87'; ctx.lineWidth = Math.max(1, z * 0.09);
    ctx.beginPath(); ctx.moveTo(cx, cy - MAGLEV.deck * hs * z); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.restore();
  }
  if (!art) {
    ctx.fillStyle = '#cbc6bb'; ctx.fillRect(cx - z * 0.05, cy - MAGLEV.deck * hs * z, z * 0.1, MAGLEV.deck * hs * z);
    ctx.fillStyle = '#3f4449'; ctx.fillRect(cx - z * 0.2, cy - MAGLEV.deck * hs * z, z * 0.4, z * 0.06);
    return;
  }
  const s = z * (art.scale || 1.4), W = s, Hh = s * hs, an = Array.isArray(art.anchor) ? art.anchor : [0.5, 0.6145];
  withTod(ctx, art, (v) => ctx.drawImage(artMip(v, s * (R.drawScale || 1)), cx - an[0] * W, cy - an[1] * Hh, W, Hh));
}

/**
 * A pylon over a road or track (its tile centre at (cx, cy) on screen): a portal frame, two legs on the kerb (dx, dy:
 * magPylonOffset) either side of the guideway and a crossbeam under the deck with hazard stripes, so the road reads as
 * open under it.
 */
function drawMagPortal(ctx, cx, cy, z, ox, oy, ux, uy, dx, dy) {
  const px = cx + ox * z, py = cy + oy * z; // (the line's ground point, (ox, oy) tiles from the tile centre; (ux, uy) its way)
  const w = Math.max(1.5, z * 0.085), half = 0.34, up = (MAGLEV.head - 0.1) * z; // (the beam just under the deck)
  const feet = [-1, 1].map((sg) => [px - uy * half * sg * z + dx * z, py + ux * half * sg * z + dy * z]);
  const tops = feet.map(([x, y]) => [x, y - up]);
  ctx.save();
  ctx.fillStyle = 'rgba(4,10,16,0.22)'; // (the legs' shadows on the road)
  for (const [x, y] of feet) { ctx.beginPath(); ctx.ellipse(x + z * 0.06, y + z * 0.02, w * 1.1, w * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
  for (const [x, y] of feet) { // the legs, from the kerb up to the beam
    ctx.fillStyle = '#3f4449'; ctx.fillRect(x - w / 2 - 1, y - up, w + 2, up);
    ctx.fillStyle = '#cbc6bb'; ctx.fillRect(x - w / 2, y - up, w, up);
  }
  // the crossbeam from one leg's top to the other's, with hazard stripes
  const [[x0, y0], [x1, y1]] = tops, len = Math.hypot(x1 - x0, y1 - y0) + w, bh = Math.max(2, z * 0.075);
  ctx.translate(x0, y0); ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  ctx.fillStyle = '#3f4449'; ctx.fillRect(-w / 2 - 1, -bh / 2 - 1, len + 2, bh + 2);
  ctx.beginPath(); ctx.rect(-w / 2, -bh / 2, len, bh); ctx.clip();
  ctx.fillStyle = '#f2c230'; ctx.fillRect(-w / 2, -bh / 2, len, bh);
  ctx.fillStyle = '#2b2d2f';
  for (let x = -w / 2; x < len; x += bh * 2) { ctx.beginPath(); ctx.moveTo(x, bh / 2); ctx.lineTo(x + bh, -bh / 2); ctx.lineTo(x + bh * 1.6, -bh / 2); ctx.lineTo(x + bh * 0.6, bh / 2); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}

/** A pod at ground point (gx, gy) on screen, drawn at deck height, turned to `ang`; loaded or empty; its shadow down-sun. */
function drawMagPod(ctx, owner, gx, gy, z, ang, loaded, alpha) {
  const H = MAGLEV.head, F = z * MAGLEV.podFrame;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha *= alpha;
  // the shadow on the ground
  ctx.save();
  ctx.globalAlpha *= 0.3 * (TOD.active ? 1 - 0.55 * (TOD.state.pools || 0) : 1);
  ctx.translate(gx + MAG_SHADOW[0] * H * z, gy + MAG_SHADOW[1] * H * z); ctx.rotate(ang);
  ctx.fillStyle = 'rgba(4,10,16,1)';
  ctx.beginPath(); ctx.ellipse(0, 0, F * 0.37, F * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const art = artFor(loaded ? 'magpod' : 'magpod-empty', owner) || artFor('magpod', owner);
  if (art) drawArt(ctx, art, gx, gy - H * z, F, ang);
  else {
    ctx.translate(gx, gy - H * z); ctx.rotate(ang);
    ctx.fillStyle = '#d0cbc1'; roundRect(ctx, -F * 0.38, -F * 0.14, F * 0.76, F * 0.28, F * 0.1); ctx.fill();
    ctx.fillStyle = PLAYER_COLORS[owner] || '#fff'; ctx.fillRect(-F * 0.3, -F * 0.14, F * 0.6, Math.max(1, F * 0.03)); ctx.fillRect(-F * 0.3, F * 0.11, F * 0.6, Math.max(1, F * 0.03));
    if (loaded) { ctx.fillStyle = '#8a5a2a'; ctx.fillRect(-F * 0.12, -F * 0.07, F * 0.24, F * 0.14); }
  }
  ctx.restore();
}

/**
 * The lines over the buildings: pylons (and fallen ones), the bands with their night glow, the pods running and
 * docked, a repair pod on its way out, and the band of a line going up; while a line is being placed, its preview
 * (the band to the far end picked, every pylon spot ringed, the first bad one red).
 */
function drawMaglevs(ctx, ox, oy, z, inView) {
  const lines = magLinesToDraw();
  const preview = typeof UI !== 'undefined' && UI.placeType === 'maglev' && UI.ropeA && R.ropeEnd ? R.ropeEnd : null;
  const anyPylon = S.buildings.some((b) => !b.dead && BDEFS[b.type].pylon);
  if (!lines.length && !preview && !anyPylon) return;
  // pylons standing (built), y-sorted so lower ones overlap upper ones
  const pyl = S.buildings.filter((b) => !b.dead && b.built && BDEFS[b.type].pylon && inView(b.x, b.y, 2)).sort((a, b) => a.y - b.y);
  for (const b of pyl) drawMagPylon(ctx, b, ox + (b.x + 0.5) * z, oy + (b.y + 0.5) * z, z, false);
  const docked = new Map(); // (each Terminal's docked pod, drawn once, turned along its first line)
  for (const ln of lines) {
    const H = MAGLEV.head * z, P = ln.pts, n = P.length;
    const ang = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]), angB = Math.atan2(P[n - 2][1] - P[n - 1][1], P[n - 2][0] - P[n - 1][0]);
    let x0v = Infinity, y0v = Infinity, x1v = -Infinity, y1v = -Infinity;
    for (const [x, y] of P) { x0v = Math.min(x0v, x); y0v = Math.min(y0v, y); x1v = Math.max(x1v, x); y1v = Math.max(y1v, y); }
    if (!inView((x0v + x1v) / 2, (y0v + y1v) / 2, Math.max(x1v - x0v, y1v - y0v) / 2 + 2)) continue;
    // a fallen pylon in every cut
    if (ln.B) for (const c of magCut(ln.A, ln.B)) drawMagPylon(ctx, { owner: ln.owner, x: c.i, y: c.j, k: c.k, line: 0 }, ox + (c.i + 0.5) * z, oy + (c.j + 0.5) * z, z, true);
    const powered = !ln.suspended && ln.B ? magPairPowered(ln.A, ln.B) : false;
    for (const [d0, d1] of ln.spans) for (const [px0, py0, px1, py1] of magPieces(P, d0, d1)) {
      const x0 = ox + px0 * z, y0 = oy + py0 * z - H, x1 = ox + px1 * z, y1 = oy + py1 * z - H;
      magBand(ctx, ln.owner, x0, y0, x1, y1, z, false);
      if (ln.B && !ln.suspended && !murmurDarkAt(ln.A.x, ln.A.y)) magGlow(ctx, ln.owner, x0, y0, x1, y1, z, powered ? 1 : 0.3);
      if (ln.suspended) {
        // out of service: a dashed amber line down the deck
        ctx.save();
        ctx.strokeStyle = 'rgba(242,174,99,0.85)'; ctx.lineWidth = Math.max(1.5, z * 0.06); ctx.setLineDash([z * 0.22, z * 0.16]);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.restore();
      }
    }
    if (ln.edit) {
      // a bends edit going up: the new path marked out at deck height, dashed, its bends ringed, and how far it's got
      ctx.save();
      ctx.strokeStyle = 'rgba(127,211,255,0.85)'; ctx.lineWidth = Math.max(1.5, z * 0.07); ctx.setLineDash([z * 0.2, z * 0.14]);
      ctx.beginPath(); for (const [px0, py0, px1, py1] of magPieces(ln.edit.pts, MAG_END, magPathLen(ln.edit.pts) - MAG_END, 0)) { ctx.moveTo(ox + px0 * z, oy + py0 * z - H); ctx.lineTo(ox + px1 * z, oy + py1 * z - H); } ctx.stroke();
      ctx.setLineDash([]);
      for (const [bx, by] of ln.edit.pts.slice(1, -1)) { const x = ox + bx * z, y = oy + by * z - H, r = z * 0.22; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.stroke(); }
      ctx.restore();
      const es = ln.edit.site;
      magLabel(ctx, ox + (es.x + 0.5) * z, oy + (es.y - 0.4) * z, `new bends ${Math.round(es.progress * 100)}%${es.progress >= 0.9 ? ' (pods held)' : ''}`, MAG_SPOT.road, z);
    }
    if (ln.building) {
      // the rest of the line marked out, dashed, to the far end
      const got = ln.spans.length ? ln.spans[0][1] : MAG_END;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, z * 0.05); ctx.setLineDash([z * 0.15, z * 0.12]);
      ctx.beginPath(); for (const [px0, py0, px1, py1] of magPieces(P, got, ln.L - MAG_END, 0)) { ctx.moveTo(ox + px0 * z, oy + py0 * z - H); ctx.lineTo(ox + px1 * z, oy + py1 * z - H); } ctx.stroke();
      ctx.restore();
      continue;
    }
    for (const T of ln.suspended ? [ln.survivor] : [ln.A, ln.B]) if (!docked.has(T.id)) docked.set(T.id, [T, T === ln.A ? ang : angB]);
    if (ln.suspended) {
      // the lost Terminal: its outline where it stood, dashed and pulsing, until one is built there again
      const mx = ox + (ln.missing.x + 0.5) * z, my = oy + (ln.missing.y + 0.5) * z, pulse = 0.65 + 0.35 * Math.sin(R.time * 3);
      const site = S.bAt[tIdx(ln.missing.x, ln.missing.y)];
      ctx.save();
      if (!site) { ctx.globalAlpha *= 0.28; drawBuilding(ctx, 'magterm', mx, my, z, ln.owner, { built: true, garrison: [], stock: {} }); }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha *= pulse;
      ctx.strokeStyle = '#f2ae63'; ctx.lineWidth = Math.max(2, z * 0.07); ctx.setLineDash([z * 0.15, z * 0.1]);
      ctx.beginPath(); ctx.arc(mx, my, z * 0.5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      continue;
    }
    const F = ln.A.magFix;
    if (F && F.u && F.since > 0) {
      // the repair pod rides out along the guideway from the end nearer the break
      const E = magFixEnd(ln.A), f = clamp((S.time - F.since) / (MAGLEV.repair * 0.3), 0, 1), d = magSpotD(ln.A, ln.B, F.k);
      const at = E === ln.A ? d * f : ln.L - (ln.L - d) * f, [rx, ry, rux, ruy] = magPathAt(P, at);
      drawMagPod(ctx, ln.owner, ox + rx * z, oy + ry * z, z, Math.atan2(ruy, rux), false);
    }
  }
  // pods: running (at their place along their line, turned along it), and one docked at each Terminal
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].magpod || !u.magTo || !inView(u.x, u.y, 2)) continue;
    const ang = u.face ?? 0; // (along its stretch of the line: movePod)
    drawMagPod(ctx, u.owner, ox + u.x * z, oy + u.y * z, z, ang, !!(u.cargo && sumValues(u.cargo) > 0));
  }
  for (const [T, ang] of docked.values()) {
    const u = S.bots.find((v) => !v.dead && v.inside === T.id && BOTS[v.type].magpod);
    if (u) drawMagPod(ctx, u.owner, ox + (T.x + 0.5) * z, oy + (T.y + 0.5) * z, z, ang, !!(u.cargo && sumValues(u.cargo) > 0));
  }
  if (preview) drawMaglevPreview(ctx, ox, oy, z, preview);
}

/** A small label on the map: `text` in a dark box above (x, y), in `color`. */
function magLabel(ctx, x, y, text, color, z) {
  const fs = Math.round(clamp(z * 0.3, 11, 15));
  ctx.save();
  ctx.font = `600 ${fs}px system-ui, sans-serif`;
  const w = Math.min(ctx.measureText(text).width, fs * 26) + fs, h = fs * 1.6;
  ctx.fillStyle = 'rgba(12,16,22,0.82)';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h / 2, fs * 26);
  ctx.restore();
}

/**
 * The preview while a line is placed, from the near Terminal picked to the far end under the pointer or tapped (or,
 * routed via a hub, through it): the band (red past the first blocked spot), every pylon spot ringed in its colour
 * (MAG_SPOT: a pylon, one over a road, one shifted a tile with a tick back to its spot, a gap spanned, blocked with a
 * cross), the reason by the first blocked one, and the Terminals that go up.
 */
const MAG_SPOT = { ok: '#9dffb8', road: '#7fd3ff', moved: '#ffd36b', skip: 'rgba(255,255,255,0.6)', bad: '#ff6b6b' };
function drawMaglevPreview(ctx, ox, oy, z, E) {
  const A = getE(UI.ropeA.id);
  if (!A || A.dead) return;
  const H = MAGLEV.head * z;
  const c = (i, j) => [i + 0.5, j + 0.5], bends = E.bends || [];
  const paths = E.via ? [[c(A.x, A.y), c(E.via.i, E.via.j)], [c(E.via.i, E.via.j), c(E.i, E.j)]] : [[c(A.x, A.y), ...bends.map(([i, j]) => c(i, j)), c(E.i, E.j)]];
  const firstBad = (E.spots || []).filter((s) => s.kind === 'bad').sort((p, q) => (p.dA ?? p.d) - (q.dA ?? q.d))[0];
  for (const pts of paths) {
    const L = magPathLen(pts) || 1;
    // the band, up to the first blocked spot (red and dashed beyond it)
    const stop = !E.ok && firstBad && !E.via ? clamp((firstBad.dA ?? firstBad.d) - 0.8, MAG_END, L - MAG_END) : !E.ok && !E.via ? MAG_END : L - MAG_END;
    ctx.save();
    ctx.globalAlpha *= E.ok ? 0.75 : 0.5;
    if (stop > MAG_END + 0.2) for (const [x0, y0, x1, y1] of magPieces(pts, MAG_END, stop)) magBand(ctx, ME, ox + x0 * z, oy + y0 * z - H, ox + x1 * z, oy + y1 * z - H, z, false);
    ctx.restore();
    if (!E.ok) { ctx.save(); ctx.strokeStyle = 'rgba(255,107,107,0.85)'; ctx.lineWidth = Math.max(2, z * 0.08); ctx.setLineDash([z * 0.3, z * 0.2]); ctx.beginPath(); for (const [x0, y0, x1, y1] of magPieces(pts, stop, L, 0)) { ctx.moveTo(ox + x0 * z, oy + y0 * z - H); ctx.lineTo(ox + x1 * z, oy + y1 * z - H); } ctx.stroke(); ctx.restore(); }
  }
  // the bends: a diamond at deck height over each (bigger: the one picked to move, editing a line's bends)
  for (const [k, [i, j]] of bends.entries()) {
    const x = ox + (i + 0.5) * z, y = oy + (j + 0.5) * z - H, r = z * (UI.magEdit && UI.magEdit.sel === k ? 0.36 : 0.22);
    ctx.save(); ctx.strokeStyle = E.ok ? MAG_SPOT.ok : MAG_SPOT.moved; ctx.lineWidth = Math.max(1.5, z * 0.07);
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.stroke(); ctx.restore();
  }
  ctx.lineWidth = Math.max(1.5, z * 0.06);
  for (const sp of E.spots || []) {
    const cx = ox + (sp.i + 0.5) * z, cy = oy + (sp.j + 0.5) * z, kind = sp.kind === 'ok' ? (sp.moved != null ? 'moved' : sp.road ? 'road' : 'ok') : sp.kind;
    ctx.save();
    ctx.strokeStyle = MAG_SPOT[kind];
    ctx.lineWidth = Math.max(1.5, z * (sp === firstBad ? 0.1 : 0.06));
    if (kind === 'skip') ctx.setLineDash([z * 0.12, z * 0.1]);
    ctx.beginPath(); ctx.arc(cx, cy, z * 0.38, 0, Math.PI * 2); ctx.stroke();
    if (kind === 'bad') { const r = z * 0.2; ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r); ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r); ctx.stroke(); }
    if (kind === 'moved') { const mi = sp.moved % S.W, mj = (sp.moved / S.W) | 0; ctx.setLineDash([z * 0.08, z * 0.08]); ctx.beginPath(); ctx.moveTo(ox + (mi + 0.5) * z, oy + (mj + 0.5) * z); ctx.lineTo(cx, cy); ctx.stroke(); }
    if (sp.kind === 'ok') { ctx.globalAlpha *= 0.55; drawMagPylon(ctx, { owner: ME, x: sp.i, y: sp.j, k: sp.k, line: 0 }, cx, cy, z, false); }
    ctx.restore();
  }
  if (firstBad && !E.ok) magLabel(ctx, ox + (firstBad.i + 0.5) * z, oy + (firstBad.j - 0.2) * z, firstBad.why, MAG_SPOT.bad, z);
  // the Terminals that go up: the far one (and the hub)
  const ends = E.via ? [[E.via.i, E.via.j], [E.i, E.j]] : [[E.i, E.j]];
  for (const [i, j] of ends) {
    const fx = i + 0.5, fy = j + 0.5, far = S.bAt[tIdx(i, j)] ? getE(S.bAt[tIdx(i, j)]) : null;
    if (!far) { ctx.save(); ctx.globalAlpha = 0.6; drawBuilding(ctx, 'magterm', ox + fx * z, oy + fy * z, z, ME, { built: true, garrison: [], stock: {} }); ctx.restore(); }
    ctx.save(); ctx.strokeStyle = E.ok ? '#9dffb8' : '#ff6b6b'; ctx.lineWidth = 2;
    ctx.strokeRect(ox + i * z + 1, oy + j * z + 1, z - 2, z - 2); ctx.restore();
  }
  if (E.via) magLabel(ctx, ox + (E.via.i + 0.5) * z, oy + (E.via.j - 0.3) * z, 'hub', MAG_SPOT.ok, z);
  else if (!E.ok && !firstBad && E.why) magLabel(ctx, ox + (E.i + 0.5) * z, oy + (E.j - 0.2) * z, E.why.replace(/<[^>]+>/g, ''), MAG_SPOT.bad, z);
}

/** A parachute canopy at (x, y) (its bottom edge), size s, with its lines down to (x, ly). */
function drawCanopy(ctx, x, y, s, ly, color) {
  ctx.strokeStyle = 'rgba(30,30,30,0.55)'; ctx.lineWidth = Math.max(0.6, s * 0.05);
  ctx.beginPath();
  for (const k of [-0.9, -0.35, 0.35, 0.9]) { ctx.moveTo(x + k * s, y); ctx.lineTo(x, ly); }
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.62, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.ellipse(x - s * 0.25, y - s * 0.12, s * 0.42, s * 0.3, -0.3, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(0.6, s * 0.04);
  ctx.beginPath(); for (const k of [-0.5, 0, 0.5]) { ctx.moveTo(x + k * s * 0.9, y); ctx.lineTo(x + k * s * 0.45, y - s * 0.6); } ctx.stroke();
}

/**
 * A flak burst up in the sky: a white-hot flash with fragments flying out, then a ragged puff of black smoke
 * that swells, drifts a little downwind and fades (f.seed shapes it).
 */
function drawFlakBurst(ctx, f, x, y, z) {
  const t = f.t, k = t / f.life, sd = Math.floor((f.seed || 0) * 997);
  const drift = t * 0.12 * z;
  // the smoke: dark lobes round a centre, swelling fast then slowly
  const grow = 1 - Math.pow(1 - Math.min(1, t / 0.5), 3);
  const r0 = z * (0.13 + 0.27 * grow + 0.1 * k);
  const a = Math.max(0, (1 - k) * (k < 0.06 ? k / 0.06 : 1));
  for (let n = 0; n < 6; n++) {
    const ang = hash2(sd, n, 1) * Math.PI * 2, off = n ? z * (0.08 + 0.1 * hash2(sd, n, 2)) * (0.6 + grow) : 0, rr = r0 * (n ? 0.55 + 0.35 * hash2(sd, n, 3) : 0.85);
    const bx = x + Math.cos(ang) * off + drift, by = y + Math.sin(ang) * off - t * 0.04 * z;
    const g = ctx.createRadialGradient(bx - rr * 0.25, by - rr * 0.3, rr * 0.1, bx, by, rr);
    g.addColorStop(0, `rgba(70,66,62,${0.9 * a})`); g.addColorStop(0.6, `rgba(28,26,25,${0.85 * a})`); g.addColorStop(1, 'rgba(20,18,18,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, rr, 0, Math.PI * 2); ctx.fill();
  }
  // for the first half-second the cloud glows orange from inside, and embers fall out of it
  if (t < 0.6) {
    const q = t / 0.6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r0 * 1.1);
    g.addColorStop(0, `rgba(255,150,50,${0.55 * (1 - q)})`); g.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r0 * 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,200,110,${0.9 * (1 - q)})`;
    for (let n = 0; n < 7; n++) {
      const ang = hash2(sd, n, 8) * Math.PI * 2, rr = z * (0.12 + 0.5 * q) * (0.5 + 0.5 * hash2(sd, n, 9));
      const ex = x + Math.cos(ang) * rr, ey = y + Math.sin(ang) * rr + q * q * z * 0.25;
      ctx.fillRect(ex - 1, ey - 1, Math.max(1.5, z * 0.035), Math.max(1.5, z * 0.035));
    }
    ctx.restore();
  }
  if (t < 0.32) {
    // the burst: fire in the heart of the cloud, a flash, and fragments streaking out
    const q = t / 0.32;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fr = z * (0.12 + 0.3 * Math.sqrt(q));
    const g = ctx.createRadialGradient(x, y, 0, x, y, fr * 1.6);
    g.addColorStop(0, `rgba(255,250,230,${1 - q})`); g.addColorStop(0.35, `rgba(255,170,60,${0.9 * (1 - q)})`); g.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, fr * 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,210,140,${0.9 * (1 - q)})`; ctx.lineWidth = Math.max(1, z * 0.025);
    ctx.beginPath();
    for (let n = 0; n < 9; n++) {
      const ang = hash2(sd, n, 5) * Math.PI * 2, r1 = z * (0.15 + 0.55 * q) * (0.6 + 0.5 * hash2(sd, n, 6));
      ctx.moveTo(x + Math.cos(ang) * r1 * 0.6, y + Math.sin(ang) * r1 * 0.6); ctx.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1);
    }
    ctx.stroke();
    ctx.restore();
    if (TOD.active && TOD.state.pools > 0.05 && typeof drawLightPool === 'function') { ctx.globalAlpha = (1 - q) * 0.8; drawLightPool(ctx, x, y, z * 1.6, '#ffb060'); ctx.globalAlpha = 1; }
  }
}

/*
 * An aircraft shot down, falling (S.drops kind 'wreck': AIR_CRASH, crashPath), from where it was hit to where it
 * crashes (crashLand). It goes on along a descending turn, shrinking as it drops and its shadow closing in on it,
 * rolling and wallowing (the Airship sinks nose down, its envelope sagging and spreading), its hull charring as it burns:
 * flames stream back off it, catching in more places as it falls, and pieces break away, each tumbling down on its
 * own trailing smoke. Its thick black smoke trail lingers and drifts on the wind, and stays a while after the crash.
 * Two passes: drawCrashUnder, first in the air layer (its fire's light on the ground, its shadow and every trail), then
 * drawWreck (the wreck, drawn by drawPlane, so whatever aircraft it was; its flames and the pieces).
 */
const CRASH_LOOK = {
  // fire: where flames burst out of the hull (x along it, forward; y across it; fractions of its length), in the order
  // they catch; pieces: how many break away on the way down; trail: how long a puff of its smoke lasts (s)
  cargoplane: { fire: [[0.02, 0.31], [-0.15, 0.04], [0.0, -0.19], [0.3, 0.02]], pieces: 3, trail: 7 },
  bomber: { fire: [[-0.43, 0.05], [-0.43, -0.05], [-0.16, 0.26], [0.12, 0]], pieces: 3, trail: 7 },
  airship: { fire: [[-0.15, 0.08], [0.12, -0.1], [-0.3, -0.05], [0.25, 0.04], [0, 0.16], [-0.05, -0.15]], pieces: 4, trail: 9 },
  plane: { fire: [[0.02, 0.3], [-0.15, 0.04], [0, -0.19]], pieces: 3, trail: 7 },
};
function crashLook(type) { return Object.prototype.hasOwnProperty.call(CRASH_LOOK, type) ? CRASH_LOOK[type] : CRASH_LOOK.plane; }

/** Falling wreck d's way down, sampled (crashPath at 48 even steps of its fall, kept for it), at fraction s: { x, y, a }. */
function crashAt(d, s) {
  const M = R.crashPaths || (R.crashPaths = new WeakMap());
  let P = M.get(d);
  if (!P) { P = []; for (let k = 0; k <= 48; k++) P.push(crashPath(d, k / 48)); M.set(d, P); }
  const f = clamp(s, 0, 1) * 48, k = Math.min(47, Math.floor(f)), q = f - k, A = P[k], B = P[k + 1];
  return { x: A.x + (B.x - A.x) * q, y: A.y + (B.y - A.y) * q, a: A.a + (B.a - A.a) * q };
}

/**
 * Falling wreck d at game time `now`: s (how far through its fall, 0..1), where it is and its heading (x, y, a), its
 * height (alt, 0..1: a plane loses it slowly at first, then dives; the Airship settles, steadily, heavily), grow (how
 * much bigger its height makes it, as drawPlane draws a plane in the air, drawAirship an Airship) and its tumble, as the scale along it (kx: a
 * nose going down) and across it (ky: rolling over); bend: the Airship's back breaking as its envelope gives way.
 */
function crashNow(d, now) {
  const C = airCrash(d.type), dur = d.dur || AIR_DROP_FALL, s = clamp((now - d.t0) / dur, 0, 1), p = crashAt(d, s), tt = now - d.t0, sd = d.id % 13, alt0 = d.alt || 1;
  let alt, kx, ky, wob, bend = 0;
  if (C.heavy) {
    alt = alt0 * (1 - s * (0.7 + 0.3 * s));
    kx = 1 - 0.3 * s; ky = 1 + 0.07 * s + 0.02 * Math.sin(tt * 1.3 + sd); wob = 0.04 * Math.sin(tt * 0.9 + sd);
    bend = 0.13 * clamp((s - 0.35) / 0.65, 0, 1) * (d.spin || 1);
  } else {
    alt = alt0 * (1 - s * s * (0.55 + 0.45 * s));
    const roll = (d.spin || 1) * (0.45 + 0.75 * s) + 0.3 * Math.sin(tt * 2.4 + sd);
    kx = 1 - 0.14 * s; ky = 0.6 + 0.4 * Math.abs(Math.cos(roll)); wob = 0.06 * Math.sin(tt * 3.1 + sd);
  }
  return { s, x: p.x, y: p.y, a: p.a + wob, alt, grow: C.heavy ? 1 + 0.106 * alt : (1.6 + 0.85 * alt) / 1.6, kx, ky, bend, C, tt, dur };
}

/**
 * The falling wreck's body this frame, charred, in a canvas of its own (drawPlane draws it there, at its height's size
 * but with no shadow of its height or engine trails: its engines are dead), and its silhouette for the shadow:
 * { c, sil, side (css px) }. Made once a frame.
 */
function crashBody(d, st, z) {
  const M = R.crashBodies || (R.crashBodies = new WeakMap());
  let B = M.get(d);
  if (B && B.at === R.time && B.z === z) return B;
  const dpr = R.dpr || 1, look = crashLook(d.type), Lh = st.C.len * z * st.grow;
  const side = Math.ceil(Math.max(Lh * 2.2, z * 1.6 * st.grow * 1.6)), n = Math.min(1800, Math.ceil(side * dpr));
  if (!B) { B = { c: document.createElement('canvas'), sil: document.createElement('canvas') }; M.set(d, B); }
  for (const c of [B.c, B.sil]) { if (c.width !== n) c.width = c.height = n; c.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); c.getContext('2d').clearRect(0, 0, n, n); }
  const g = B.c.getContext('2d'), k = n / side;
  g.setTransform(k, 0, 0, k, 0, 0);
  // (the Airship: its own sprite, as drawAirship draws it but without its shadow far below or its fans turning: they've
  // stopped, and its shadow is drawn closing in, with the rest)
  const ship = BOTS[d.type] && BOTS[d.type].airship && typeof AIRSHIP_ART !== 'undefined' ? artFor(d.type, d.owner) : null;
  if (ship) drawArt(g, ship, side / 2, side / 2, z * AIRSHIP_ART.frame * (0.94 + 0.1 * st.alt), st.a);
  else if (BOTS[d.type]) drawPlane(g, { type: d.type, owner: d.owner, face: st.a, rface: st.a, hp: 1, maxHp: 1, parked: true }, side / 2, side / 2, z * st.grow, 0);
  else { g.translate(side / 2, side / 2); g.rotate(st.a); g.fillStyle = '#4a4f55'; planeOutline(g, Lh / 0.97); g.fill(); g.setTransform(k, 0, 0, k, 0, 0); }
  // Charring: the whole of it darkening as it burns, soot black round each place that has caught.
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(30,20,14,${0.32 + 0.45 * st.s})`;
  g.fillRect(0, 0, side, side);
  const ca = Math.cos(st.a), sa = Math.sin(st.a);
  look.fire.forEach(([fx, fy], j) => {
    const on = clamp((st.s - j * 0.16) / 0.25, 0, 1);
    if (!on) return;
    const px = side / 2 + (ca * fx - sa * fy) * Lh, py = side / 2 + (sa * fx + ca * fy) * Lh, r = Lh * (0.12 + 0.12 * on);
    const gr = g.createRadialGradient(px, py, 0, px, py, r);
    gr.addColorStop(0, `rgba(8,6,5,${0.85 * on})`); gr.addColorStop(1, 'rgba(8,6,5,0)');
    g.fillStyle = gr; g.fillRect(px - r, py - r, 2 * r, 2 * r);
  });
  g.globalCompositeOperation = 'source-over';
  const h = B.sil.getContext('2d');
  h.drawImage(B.c, 0, 0);
  h.globalCompositeOperation = 'source-in'; h.fillStyle = '#04080c'; h.fillRect(0, 0, n, n); h.globalCompositeOperation = 'source-over';
  B.side = side; B.at = R.time; B.z = z;
  return B;
}

/**
 * Draw image `img` (`side` css px square) centred on (x, y), turned to heading a and squeezed kx along it, ky across it;
 * `bend`: its back breaking (the Airship's envelope buckling), the front half turned one way and the back the other.
 */
function crashBlit(ctx, img, side, x, y, a, kx, ky, bend) {
  for (const h of bend ? [1, -1] : [0]) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    if (h) { ctx.beginPath(); ctx.rect(h > 0 ? 0 : -side, -side, side, 2 * side); ctx.clip(); ctx.rotate(h * bend); }
    ctx.scale(kx, ky); ctx.rotate(-a);
    ctx.drawImage(img, -side / 2, -side / 2, side, side);
    ctx.restore();
  }
}

/** Which way the wind blows smoke now (+1 east, -1 west): as the clouds and the remains' drifts go (js/ambient.js). */
function crashWind() { return typeof ambWind === 'function' && typeof WEATHER !== 'undefined' ? (ambWind(Math.floor(S.time / WEATHER.slot)).x > 0 ? 1 : -1) : 1; }

/**
 * Under everything in the air: for each falling wreck, the light of its fire on the ground (at dusk and night) and its
 * shadow (the size of the wreck at ground level, closing in on it as it comes down); then every crash's smoke trail,
 * a falling wreck's and, for a while after, a crashed one's.
 */
function drawCrashUnder(ctx, ox, oy, z, inView) {
  if (R.crashS !== S) { R.crashS = S; R.crashLive = new Set(); R.crashGone = []; }
  const now = S.time, live = new Set();
  for (const d of S.drops || []) if (d.kind === 'wreck') live.add(d);
  for (const d of R.crashLive) if (!live.has(d)) R.crashGone.push({ d, end: d.t0 + (d.dur || AIR_DROP_FALL) });
  R.crashLive = live;
  if (!live.size && !R.crashGone.length) return;
  R.crashGone = R.crashGone.filter((g) => now - g.end < crashLook(g.d.type).trail);
  for (const d of live) {
    const st = crashNow(d, now);
    if (!inView(st.x, st.y, 3 + st.C.len)) continue;
    const sx = ox + st.x * z, sy = oy + st.y * z, B = crashBody(d, st, z);
    fxGround(ctx, sx, sy, z * (1.4 + 0.8 * st.s) * st.grow, '#ff8a2a', 0.35 + 0.45 * st.s);
    const off = z * (0.07 + 1.1 * st.alt);
    ctx.globalAlpha = 0.34 - 0.14 * st.alt;
    crashBlit(ctx, B.sil, B.side / st.grow, sx + off * 0.7, sy + off, st.a, st.kx, st.ky, st.bend);
    ctx.globalAlpha = 1;
  }
  const wind = crashWind();
  for (const g of R.crashGone) crashTrail(ctx, g.d, ox, oy, z, inView, wind);
  for (const d of live) crashTrail(ctx, d, ox, oy, z, inView, wind);
}

/**
 * One crash's smoke trail: thick black puffs left behind it every tenth of a second of its fall (more as it burns more),
 * each swelling, rising, drifting downwind, greying and thinning out over CRASH_LOOK `trail` seconds.
 */
function crashTrail(ctx, d, ox, oy, z, inView, wind) {
  const C = airCrash(d.type), look = crashLook(d.type), dur = d.dur || AIR_DROP_FALL, life = look.trail, now = S.time;
  const step = 0.1 / Math.max(0.5, gfx().fx), until = Math.min(now, d.t0 + dur), puff = fxPuff(true), grey = fxPuff(false), dim = 1 - 0.4 * fxNight();
  for (let k = Math.max(0, Math.ceil((now - life - d.t0) / step)); d.t0 + k * step <= until; k++) {
    const te = d.t0 + k * step, age = now - te, se = (te - d.t0) / dur, p = crashAt(d, se);
    const gx = p.x + wind * (C.heavy ? 0.32 : 0.24) * age + (hash2(d.id, k, 71) - 0.5) * 0.12, gy = p.y - (C.heavy ? 0.3 : 0.11) * age + (hash2(d.id, k, 73) - 0.5) * 0.12;
    if (!inView(gx, gy, 2)) continue;
    const a = age / life, r = z * (0.2 + 0.75 * Math.sqrt(a)) * (C.heavy ? 1.4 : 1) * (0.75 + 0.5 * se), al = (0.55 + 0.35 * se) * Math.pow(1 - a, 1.2) * Math.min(1, age * 4 + 0.3) * dim;
    // black at first, greying as it spreads
    ctx.globalAlpha = al * (1 - 0.55 * a);
    ctx.drawImage(puff, ox + gx * z - r, oy + gy * z - r, 2 * r, 2 * r);
    if (a > 0.2) { ctx.globalAlpha = al * 0.45 * a; ctx.drawImage(grey, ox + gx * z - r, oy + gy * z - r, 2 * r, 2 * r); }
  }
  ctx.globalAlpha = 1;
}

/** A falling wreck: its body (crashBody), the flames streaming back off it, and the pieces breaking away. */
function drawWreck(ctx, d, ox, oy, z, inView) {
  const st = crashNow(d, S.time);
  if (!inView(st.x, st.y, 3 + st.C.len)) return;
  const sx = ox + st.x * z, sy = oy + st.y * z, B = crashBody(d, st, z), look = crashLook(d.type), spots = crashSpots(d, st, sx, sy, z, look);
  crashSmoke(ctx, spots, st);
  crashBlit(ctx, B.c, B.side, sx, sy, st.a, st.kx, st.ky, st.bend);
  crashFlames(ctx, d, spots, st);
  crashPieces(ctx, d, st, ox, oy, z, look);
}

/** Where a falling wreck is burning now (CRASH_LOOK fire, catching one after another as it falls), on screen: { j, px, py, heat, r, flick }. */
function crashSpots(d, st, sx, sy, z, look) {
  const Lh = st.C.len * z * st.grow, ca = Math.cos(st.a), sa = Math.sin(st.a), t = R.time, out = [];
  look.fire.forEach(([fx, fy], j) => {
    const on = clamp((st.s - j * 0.16) / 0.1, 0, 1);
    if (!on) return;
    const lx = fx * Lh * st.kx, ly = fy * Lh * st.ky, heat = on * (0.6 + 0.4 * st.s);
    out.push({ j, px: sx + ca * lx - sa * ly, py: sy + sa * lx + ca * ly, heat, r: z * (0.1 + 0.1 * heat) * st.grow * (st.C.heavy ? 1.35 : 1), flick: 0.8 + 0.2 * Math.sin(t * 23 + j * 3.1) * Math.sin(t * 9.7 + d.id) });
  });
  return out;
}

/** The black smoke rolling back off each burning place into the trail (under the wreck itself). */
function crashSmoke(ctx, spots, st) {
  const back = st.a + Math.PI, t = R.time, puff = fxPuff(true);
  for (const { j, px, py, heat, r } of spots) for (let i = 0; i < 4; i++) {
    const ph = (t * 1.5 + i / 4 + j * 0.37) % 1, rr = r * (0.9 + 1.6 * ph), dd = r * (0.5 + 3.2 * ph);
    ctx.globalAlpha = 0.55 * heat * (1 - ph);
    ctx.drawImage(puff, px + Math.cos(back) * dd - rr, py + Math.sin(back) * dd - rr, 2 * rr, 2 * rr);
  }
  ctx.globalAlpha = 1;
}

/**
 * The fire on a falling wreck: from each place that has caught, ragged tongues of flame licking back off it in the wind
 * of its fall (a plane's swept back, the slow Airship's rising more), flickering, growing as it falls.
 */
function crashFlames(ctx, d, spots, st) {
  const k = st.C.heavy ? 0.3 : 1 - 0.5 * st.s, back = Math.atan2(Math.sin(st.a + Math.PI) * k - (1 - k), Math.cos(st.a + Math.PI) * k), t = R.time;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const { j, px, py, heat, r, flick } of spots) {
    fxGlow(ctx, px, py, r * 2.6 * flick, '#ff6a1c', 0.38 * heat);
    for (let i = 0; i < 6; i++) {
      const h1 = hash2(d.id, j * 6 + i, 81), h2 = hash2(d.id, j * 6 + i, 83), lick = 0.7 + 0.3 * Math.sin(t * (9 + i * 2.7) + h2 * 9);
      const len = r * (0.9 + 1.2 * h1) * lick, w = r * (0.4 + 0.35 * h2);
      const an = back + (h2 - 0.5) * 1.5 + 0.25 * Math.sin(t * 6 + i * 1.3), ex = px + Math.cos(an) * len, ey = py + Math.sin(an) * len;
      const nx = -Math.sin(an) * w, ny = Math.cos(an) * w, bend = Math.sin(t * 7 + i) * 0.4;
      const gr = ctx.createLinearGradient(px, py, ex, ey);
      gr.addColorStop(0, `rgba(255,200,100,${0.55 * heat})`); gr.addColorStop(0.45, `rgba(255,100,25,${0.5 * heat})`); gr.addColorStop(1, 'rgba(190,40,10,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(px + nx, py + ny);
      ctx.quadraticCurveTo(px + (ex - px) * 0.5 + nx * (1.1 + bend), py + (ey - py) * 0.5 + ny * (1.1 + bend), ex, ey);
      ctx.quadraticCurveTo(px + (ex - px) * 0.5 - nx * (1.1 - bend), py + (ey - py) * 0.5 - ny * (1.1 - bend), px - nx, py - ny);
      ctx.closePath(); ctx.fill();
    }
    fxGlow(ctx, px, py, r * 0.7 * flick, '#ffd890', 0.45 * heat);
  }
  ctx.restore();
}

/**
 * Pieces breaking away from a falling wreck (CRASH_LOOK pieces, spread over its fall): each bursts off a burning place
 * with a flash, falls behind and out to the side, tumbling, its own shadow closing in and a wisp of smoke after it, and
 * is gone in a puff of dust where it lands.
 */
function crashPieces(ctx, d, st, ox, oy, z, look) {
  const now = S.time, C = st.C, n = look.pieces;
  for (let k = 0; k < n; k++) {
    const h = (j) => hash2(d.id, k, 900 + j);
    const sb = 0.14 + (k * 0.66) / n + h(1) * 0.08, tb = d.t0 + sb * st.dur, age = now - tb, fallT = 1.2 + 0.6 * h(2);
    if (age < 0 || age > fallT + 0.6) continue;
    const b = crashNow(d, tb), spot = look.fire[k % look.fire.length], Lh = C.len * b.grow;
    const ca = Math.cos(b.a), sa = Math.sin(b.a), side = h(3) < 0.5 ? -1 : 1, q = Math.min(1, age / fallT);
    const gx = b.x + (ca * spot[0] - sa * spot[1]) * Lh - ca * age * 0.55 - sa * side * age * 0.35, gy = b.y + (sa * spot[0] + ca * spot[1]) * Lh - sa * age * 0.55 + ca * side * age * 0.35;
    const x = ox + gx * z, y = oy + gy * z, alt = b.alt * (1 - q * q);
    if (age >= fallT) { // landed: a puff of dust, then it's gone
      const k2 = (age - fallT) / 0.6;
      ctx.globalAlpha = 0.5 * (1 - k2);
      const r = z * (0.12 + 0.25 * k2);
      ctx.drawImage(fxPuff(false), x - r, y - r * 0.7, 2 * r, 1.4 * r);
      ctx.globalAlpha = 1;
      continue;
    }
    const sz = z * (0.06 + 0.06 * h(4)) * (C.heavy ? 1.5 : 1) * (1 + 0.53 * alt), off = z * 1.1 * alt;
    ctx.fillStyle = 'rgba(4,8,12,0.25)';
    ctx.beginPath(); ctx.ellipse(x + off * 0.7, y + off, sz, sz * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    for (let j = 1; j <= 4; j++) { // its smoke, after it
      const ta = age - j * 0.1;
      if (ta < 0) break;
      const r = z * (0.05 + 0.04 * j), px = x + (ca * 0.55 + sa * side * 0.35) * (age - ta) * z, py = y + (sa * 0.55 - ca * side * 0.35) * (age - ta) * z;
      ctx.globalAlpha = 0.4 * (1 - j / 5);
      ctx.drawImage(fxPuff(true), px - r, py - r, 2 * r, 2 * r);
    }
    ctx.globalAlpha = 1;
    const rot = h(5) * 6.3 + age * (5 + 5 * h(6)) * side, c = Math.cos(rot), s2 = Math.sin(rot);
    ctx.fillStyle = '#2a2622';
    ctx.beginPath();
    [[-1, -0.5], [0.8, -0.8], [1, 0.4], [-0.6, 0.7]].forEach(([u, v], i) => { const px = x + (u * c - v * s2) * sz, py = y + (u * s2 + v * c) * sz; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.closePath(); ctx.fill();
    if (age < 1) fxGlow(ctx, x, y, sz * 2.2, '#ff8a2a', 0.7 * (1 - age));
    if (age < 0.25) fxGlow(ctx, x, y, z * 0.4 * Lh * (1 - age / 0.25), '#ffd27a', 0.9 * (1 - age / 0.25)); // (the burst as it breaks away)
  }
}

/*
 * Air-drop art (renderer/b/airdrop.js, seen from a little above, 6.4 world units across the frame): chute-fall@T
 * (a crate under its canopy; the crate's foot sits CHUTE_FOOT of the frame below its centre), chute@T (a canopy),
 * crate-drop@T (a landed crate) and chute-flat@T (a spent parachute lying flat).
 */
const CHUTE_FOOT = 0.4;

/** One supply crate coming down under its parachute: foot at (x, y) on screen, `h` px up, swaying. */
function drawFallingCrate(ctx, owner, x, y, h, z, sway, p) {
  const art = artFor('chute-fall', owner), S2 = z * 1.15;
  ctx.fillStyle = `rgba(0,0,0,${0.1 + 0.25 * p})`;
  ctx.beginPath(); ctx.ellipse(x + h * 0.25, y + h * 0.35, z * (0.12 + 0.1 * p), z * (0.07 + 0.05 * p), 0, 0, Math.PI * 2); ctx.fill();
  if (art) {
    // The whole rig swings from the canopy: rotate about the canopy, the crate's foot lands on (x, y - h).
    const cx = x + Math.sin(sway) * S2 * CHUTE_FOOT, cy = y - h - Math.cos(sway) * S2 * CHUTE_FOOT;
    drawArt(ctx, art, cx, cy, S2, sway);
    return;
  }
  drawCanopy(ctx, x + Math.sin(sway) * z * 0.3, y - h - z * 0.5, z * 0.3, y - h - z * 0.1, PLAYER_COLORS[owner]);
  drawCrate(ctx, x, y - h - z * 0.05, z * 0.24, 'cement');
}

/** A canopy (art, or drawn) for a robot or a Drop Outpost coming down: its skirt at (x, y), lines to (x, ly). */
function drawChute(ctx, owner, x, y, s, ly, color) {
  const art = artFor('chute', owner);
  if (!art) { drawCanopy(ctx, x, y, s, ly, color); return; }
  ctx.strokeStyle = 'rgba(40,40,40,0.55)'; ctx.lineWidth = Math.max(0.6, s * 0.05);
  ctx.beginPath(); for (const k of [-0.85, -0.3, 0.3, 0.85]) { ctx.moveTo(x + k * s, y); ctx.lineTo(x, ly); } ctx.stroke();
  drawArt(ctx, art, x, y - s * 0.2, s * 3.3, 0);
}

/**
 * Supply crates down beside a building (a 'crateland' effect): a puff of dust as each hits the ground, its parachute
 * collapsing out flat beside it, then, after a moment, the crate taken in (they fade).
 */
function drawCrateLanding(ctx, f, ox, oy, z) {
  const fade = f.t > f.life - 0.9 ? Math.max(0, (f.life - f.t) / 0.9) : 1, crate = artFor('crate-drop', f.owner), flat = artFor('chute-flat', f.owner);
  for (const c of f.crates) {
    const t = f.t - c.lag * 0.4;
    if (t < 0) continue;
    const x = ox + (f.x + c.dx) * z, y = oy + (f.y + c.dy) * z;
    // the dust kicked up
    if (t < 0.7) {
      const q = t / 0.7;
      for (let n = 0; n < 5; n++) {
        const a = (n / 5) * Math.PI * 2 + c.dx * 3, r = z * (0.08 + 0.3 * q);
        ctx.fillStyle = `rgba(196,170,130,${0.45 * (1 - q)})`;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.5, z * (0.07 + 0.07 * q), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = fade;
    // the parachute settling out flat downwind of it (it grows out from the crate as it collapses)
    const k = Math.min(1, t / 0.6);
    if (flat) drawArt(ctx, flat, x + z * (0.15 + 0.28 * k), y - z * 0.02, z * (0.45 + 0.55 * k), 0);
    else { ctx.fillStyle = PLAYER_COLORS[f.owner]; ctx.beginPath(); ctx.ellipse(x + z * 0.35 * k, y, z * 0.3 * k, z * 0.1, 0, 0, Math.PI * 2); ctx.fill(); }
    if (crate) drawArt(ctx, crate, x, y - z * 0.06, z * 1.1, 0);
    else drawCrate(ctx, x, y - z * 0.08, z * 0.24, 'cement');
    ctx.globalAlpha = 1;
  }
}

/** '#rrggbb' as [r, g, b]. */
function ambRGB(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); }
/** A pale light with share `k` of colour `hex` in it, as 'r,g,b'. */
function ambTint(hex, k) {
  const c = ambRGB(hex || '#dfe9ff'), p = [222, 233, 255];
  return p.map((v, i) => Math.round(v + (c[i] - v) * k)).join(',');
}

/**
 * From evening until dawn, the Command Bases' beacons: each standing, finished one (whoever holds it) shines a short, pale beam
 * straight up from the top of its mast into the sky, its owner's colour faintly in it, with a soft halo at its foot,
 * light on its pad and a slow pulse that every beacon on the planet keeps in time. Your own base hums as its beacon
 * comes on, if it's in view. In the Hollow the beam goes up its breach (a base under rock would light only the roof).
 */
function drawBeacons(ctx, ox, oy, z) {
  if (!S || !S.buildings) return;
  const A = ambState(), k = ambLight(AMB.beam), on = k > 0.45;
  const pulse = 0.86 + 0.14 * Math.sin((R.time * Math.PI * 2) / AMB.pulse), wx = S.hollow ? 0 : ambWeather();
  let drew = false;
  for (const b of S.buildings) {
    if (b.type !== 'lander' || !buildingNightOn(b)) continue;
    const was = A.beacons.get(b.id);
    A.beacons.set(b.id, on);
    if (on && was === false && isMe(b.owner) && R.time - A.humAt > 8 && typeof mapVoice === 'function' && typeof sfxReady === 'function' && sfxReady()) {
      const D = mapVoice(b.x + 0.5, b.y + 0.5, 1);
      if (D) { A.humAt = R.time; sfx('beacon', D); }
    }
    if (k < 0.01) continue;
    // The top of the mast (the art's light, at 0.537, 0.098 of the image), else a little over the middle.
    const art = ART['lander@' + Math.min(1, b.owner)], sc = art && art.scale, an = art && art.anchor;
    const fx = ox + (b.x + 0.5) * z + (Array.isArray(an) && sc ? (0.537 - an[0]) * sc * z : 0);
    const fy = oy + (b.y + 0.5) * z + (Array.isArray(an) && sc ? (0.098 - an[1]) * sc * z : -0.9 * z);
    const under = !S.hollow || breachAt(b.x + 0.5, b.y + 0.5, 1.5);
    const L = under ? Math.min(z * 4, R.h * 0.16) * (1 - 0.35 * wx) : z * 1.4;
    if (fx < -z * 3 || fx > R.w + z * 3 || fy - L > R.h || fy > R.h + z * 4) continue;
    if (!drew) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drew = true; }
    ambBeam(ctx, fx, fy, L, z, PLAYER_COLORS[b.owner] || '#dfe9ff', k * pulse * 0.8, wx, !under, b.id);
  }
  if (drew) ctx.restore();
}

/** One beam (adding light): its foot at (x, y), `L` px tall, strength `a`; `wx` the weather (it scatters the light); `roof`: under rock. */
function ambBeam(ctx, x, y, L, z, hex, a, wx, roof, id) {
  const beam = ambTint(hex, 0.22), halo = ambTint(hex, 0.45), top = y - L;
  // The light on the pad round the base.
  const pr = Math.max(14, z * 1.9), pg = ctx.createRadialGradient(x, y + z, 0, x, y + z, pr);
  pg.addColorStop(0, `rgba(${halo},${0.18 * a})`); pg.addColorStop(1, `rgba(${halo},0)`);
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.ellipse(x, y + z, pr, pr * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  // Three columns one inside another (soft edges, brightest down the middle), each widening a little as it climbs and
  // fading into the sky: a wide faint haze (wider and stronger in weather, which scatters the light), the glow, the core.
  const col = (w0, w1, a0, a1, mid, white) => {
    const g = ctx.createLinearGradient(0, y, 0, top);
    g.addColorStop(0, white ? `rgba(248,250,255,${a0})` : `rgba(${beam},${a0})`); g.addColorStop(mid, `rgba(${beam},${a1})`); g.addColorStop(1, `rgba(${beam},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x - w0 / 2, y); ctx.lineTo(x - w1 / 2, top); ctx.lineTo(x + w1 / 2, top); ctx.lineTo(x + w0 / 2, y); ctx.closePath(); ctx.fill();
  };
  const hw = Math.max(26, z * 1.5) * (1 + wx);
  col(hw, hw * 2.2, (0.07 + 0.08 * wx) * a, 0.025 * a, 0.45);
  const gw = Math.max(11, z * 0.55);
  col(gw, gw * 1.9, 0.22 * a, 0.09 * a, 0.35);
  const cw = Math.max(2, z * 0.09);
  col(cw, cw * 1.6, 0.9 * a, 0.4 * a, 0.2, true);
  // The halo at its foot.
  const hr = Math.max(11, z * 0.7) * (1 + 0.5 * wx), hg = ctx.createRadialGradient(x, y, 0, x, y, hr);
  hg.addColorStop(0, `rgba(255,255,255,${0.8 * a})`); hg.addColorStop(0.25, `rgba(${halo},${0.45 * a})`); hg.addColorStop(1, `rgba(${halo},0)`);
  ctx.fillStyle = hg;
  ctx.fillRect(x - hr, y - hr, hr * 2, hr * 2);
  if (roof) { // under the Hollow's rock: a pale splash where it meets the roof
    const rg = ctx.createRadialGradient(x, top, 0, x, top, z * 0.9);
    rg.addColorStop(0, `rgba(${beam},${0.3 * a})`); rg.addColorStop(1, `rgba(${beam},0)`);
    ctx.fillStyle = rg; ctx.fillRect(x - z * 0.9, top - z * 0.9, z * 1.8, z * 1.8);
    return;
  }
  // Up close, motes drifting slowly up through the light.
  if (z < 22) return;
  const m = Math.max(1, z * 0.04);
  for (let n = 0; n < 10; n++) {
    const h1 = hash2(id, n, 751), h2 = hash2(n, id, 752), f = (R.time * (0.02 + 0.03 * h2) + h1) % 1;
    ctx.fillStyle = `rgba(${beam},${0.5 * a * Math.sin(f * Math.PI)})`;
    ctx.fillRect(x + (h2 - 0.5) * gw * (0.6 + 0.4 * f), y - f * L * 0.6, m, m);
  }
}

/** Cargo Planes in the air, parachutes and wrecks coming down, flak bursting: drawn over everything on the ground. */
function drawAirLayer(ctx, ox, oy, z, inView) {
  for (const f of S.fx) if (f.type === 'crateland' && f.t >= 0 && inView(f.x, f.y, 2)) drawCrateLanding(ctx, f, ox, oy, z);
  drawCrashUnder(ctx, ox, oy, z, inView); // (aircraft shot down: their fires' light on the ground, their shadows and smoke trails)
  for (const d of S.drops || []) {
    if (d.kind === 'wreck') { drawWreck(ctx, d, ox, oy, z, inView); continue; }
    if (d.kind === 'supply') {
      if (!inView(d.i, d.j, 4)) continue;
      for (const c of d.crates || [{ dx: 0, dy: 0.62, lag: 0 }]) {
        const p = clamp((S.time - d.t0 - c.lag) / AIR_DROP_FALL, 0, 1);
        if (S.time - d.t0 - c.lag < 0) continue;
        const tx = d.i + 0.5 + c.dx, ty = d.j + 0.5 + c.dy, x = d.x + (tx - d.x) * p, y = d.y + (ty - d.y) * p;
        const h = (1 - p) * (1 - p * 0.3) * 1.5 * z, sway = Math.sin((S.time - d.t0) * 2.6 + c.lag * 5) * 0.16 * (1 - p * 0.7);
        if (p < 1) drawFallingCrate(ctx, d.owner, ox + x * z, oy + y * z, h, z, sway, p);
      }
      continue;
    }
    const p = clamp((S.time - d.t0) / AIR_DROP_FALL, 0, 1), tx = d.i + 0.5, ty = d.j + 0.5;
    const x = d.x + (tx - d.x) * p, y = d.y + (ty - d.y) * p, h = (1 - p) * (1 - p * 0.3) * 1.5;
    if (!inView(x, y, 3)) continue;
    const sx = ox + x * z, sy = oy + y * z, py = sy - h * z;
    ctx.fillStyle = `rgba(0,0,0,${0.12 + 0.22 * p})`;
    ctx.beginPath(); ctx.ellipse(sx + h * z * 0.25, sy + h * z * 0.35, z * (0.22 + 0.16 * p), z * (0.12 + 0.08 * p), 0, 0, Math.PI * 2); ctx.fill();
    if (d.kind === 'outpost') {
      // The outpost, packed, under a big cluster of canopies.
      for (const k of [-1, 0, 1]) drawChute(ctx, d.owner, sx + k * z * 0.42, py - z * (0.85 + (k ? 0 : 0.12)), z * 0.3, py - z * 0.18, k ? '#e9e4d8' : PLAYER_COLORS[d.owner]);
      ctx.globalAlpha = 0.95;
      drawBuilding(ctx, 'dropost', sx, py, z * 0.75, d.owner, { built: true, garrison: [], stock: {}, packed: true });
      ctx.globalAlpha = 1;
    } else {
      const bots = (d.bots || []).map(getE).filter((v) => v && !v.dead);
      bots.forEach((v, k) => {
        const bx = sx + (bots.length > 1 ? (k ? 0.28 : -0.28) : 0) * z;
        drawChute(ctx, d.owner, bx, py - z * 0.62, z * 0.27, py - z * 0.2, k ? '#e9e4d8' : PLAYER_COLORS[d.owner]);
        drawBot(ctx, { ...v, face: Math.PI / 2, rface: Math.PI / 2, path: null, vel: 0 }, bx, py, z);
      });
    }
  }
  drawMassDrivers(ctx, ox, oy, z, inView); // (Mass Drivers charging and firing, their canisters in flight, a Driver being aimed)
  drawFlakSearchlights(ctx, ox, oy, z, inView, 'beams'); // at night: the flak guns' searchlights sweeping the sky
  // A Mooring Mast selected (or being linked), or an Airship: its line, from mooring cup to mooring cup.
  {
    const ui = typeof UI !== 'undefined' ? UI : {}, sb = getE(R.mode === 'mastlink' ? ui.linkMast : R.selected), su = ui.selBot ? getE(ui.selBot) : null;
    const m = sb && !sb.dead && BDEFS[sb.type] && BDEFS[sb.type].mast ? sb : su && !su.dead && BOTS[su.type] && BOTS[su.type].airship && shipLine(su) ? shipLine(su)[0] : null;
    if (m) drawMastLine(ctx, m, ox, oy, z);
  }
  for (const u of S.bots) {
    // (in flight, or an Airship moored at its Mooring Mast, nose at the cup: it hangs over the buildings round it)
    if (u.dead || !BOTS[u.type].air || !(u.flight || (BOTS[u.type].airship && u.inside && BDEFS[(getE(u.inside) || {}).type || 'depot'].mast)) || !inView(u.x, u.y, 4)) continue;
    const want = u.face || 0, turn = 3 * Math.min(0.1, R.dt || 0) * ((typeof UI !== 'undefined' && UI.speed) || 1);
    u.rface = u.rface === undefined ? want : u.rface + clamp(wrapAngle(want - u.rface), -turn, turn);
    drawPlane(ctx, u, ox + u.x * z, oy + u.y * z, z, planeAlt(u));
  }
  if (S.space && typeof spaceDrawAir === 'function') spaceDrawAir(ctx, ox, oy, z, inView); // (space: drifting rocks, derelicts, spacecraft, lasers and tracers: js/space.js)
  drawFlakSearchlights(ctx, ox, oy, z, inView, 'lit');
  drawFlakTracers(ctx, ox, oy, z, inView);
  for (const f of S.fx) if (f.type === 'flak' && f.t >= 0 && inView(f.x, f.y, 2)) { drawFlakBurst(ctx, f, ox + f.x * z, oy + f.y * z, z); if (f.t < 0.4) fxGround(ctx, ox + f.x * z, oy + f.y * z + z, z * 1.6, '#ff9a3c', 0.6 * (1 - f.t / 0.4)); }
  drawFocusAim(ctx, ox, oy, z, inView); // (your defences' aims: a reticle on each enemy they're locked onto)
}

/**
 * Aimed defences (ORDERS.focus): a reticle on every enemy one of yours is locked onto (faint while it's out of reach),
 * and from the defence selected (or being aimed) a dashed line to it. While one is being aimed (the Aim button): its
 * reach, and a ring round every enemy it can take, the one under the pointer brighter.
 */
function drawFocusAim(ctx, ox, oy, z, inView) {
  if (typeof UI === 'undefined' || typeof ME === 'undefined' || !UI.inGame) return;
  const aiming = R.mode === 'focusaim' ? getE(UI.focusB) : null, selB = aiming || getE(R.selected);
  const sel = selB && !selB.dead && selB.owner === ME && BDEFS[selB.type] && canFocus(BDEFS[selB.type]) ? selB : null;
  const at = (t) => (BDEFS[t.type] ? bCentre(t) : t), RED = '#ff5a6e';
  ctx.save();
  if (aiming && sel) {
    const c = bCentre(sel), R2 = focusReach(sel), cx = ox + c.x * z, cy = oy + c.y * z;
    ctx.fillStyle = 'rgba(255,90,110,0.06)';
    ctx.beginPath(); ctx.arc(cx, cy, R2.max * z, 0, Math.PI * 2); if (R2.min) ctx.arc(cx, cy, R2.min * z, 0, Math.PI * 2, true); ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,110,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([z * 0.4, z * 0.3]);
    for (const r of R2.min ? [R2.min, R2.max] : [R2.max]) { ctx.beginPath(); ctx.arc(cx, cy, r * z, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]);
    const h = R.aimHover, pick = h ? focusFoeAt(sel, h.i, h.j) : null;
    const cand = S.bots.filter((u) => !u.dead && !u.inside && u.owner >= 0 && foes(u.owner, ME));
    if (BDEFS[sel.type].mortar) cand.push(...S.buildings.filter((e) => !e.dead && e.owner >= 0 && foes(e.owner, ME)));
    for (const t of cand) {
      const p = at(t);
      if (!inView(p.x, p.y, 1) || focusWhy(sel, t)) continue;
      ctx.strokeStyle = t === pick ? '#ffffff' : RED; ctx.lineWidth = Math.max(1.5, z * (t === pick ? 0.06 : 0.035));
      ctx.beginPath(); ctx.arc(ox + p.x * z, oy + p.y * z, z * (BDEFS[t.type] ? 0.75 : 0.42), 0, Math.PI * 2); ctx.stroke();
    }
  }
  const seen = new Set();
  for (const b of S.buildings) {
    if (b.dead || !b.focus || b.owner !== ME) continue;
    const t = getE(b.focus);
    if (!t || t.dead) continue;
    const p = at(t), lost = b.focusOut !== undefined, tx = ox + p.x * z, ty = oy + p.y * z;
    if (b === sel) {
      const c = bCentre(b);
      ctx.strokeStyle = lost ? 'rgba(255,90,110,0.35)' : 'rgba(255,90,110,0.8)'; ctx.lineWidth = Math.max(1.5, z * 0.045);
      ctx.setLineDash([z * 0.25, z * 0.18]); ctx.lineDashOffset = -R.time * z * 0.8;
      ctx.beginPath(); ctx.moveTo(ox + c.x * z, oy + (c.y - 0.35) * z); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    if (seen.has(t.id) || !inView(p.x, p.y, 2)) continue;
    seen.add(t.id);
    // the reticle: a ring, four ticks turning slowly, a dot in the middle
    const r = z * (BDEFS[t.type] ? 0.8 : 0.5), a0 = R.time * 1.2;
    ctx.globalAlpha = lost ? 0.4 : 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = Math.max(3, z * 0.09);
    ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = RED; ctx.lineWidth = Math.max(1.5, z * 0.05);
    ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 4; k++) { const a = a0 + (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); ctx.moveTo(tx + c * r * 0.55, ty + s * r * 0.55); ctx.lineTo(tx + c * r * 1.3, ty + s * r * 1.3); }
    ctx.stroke();
    ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(tx, ty, Math.max(1.5, z * 0.05), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ the Mass Driver */

/*
 * The Mass Driver's art (renderer/b/massdriver.js, look A "Coil Ramp", two tiles long) points four ways; MD_ART holds, for
 * each, where its breech (b), muzzle (m) and eleven coils (c) are, in tiles from the middle of its two tiles on screen (the renders' marks, by
 * tools/install_massdriver.py), and where the Catcher's cradle is. Everything drawn here is render-only: the coils
 * lighting in sequence as it charges with arcs of light crackling along the rail, the muzzle flash, a faint guidance
 * beam toward the Catcher while a canister flies, the canister with its short glowing streak, and the aiming preview.
 */
const MD_ART = {
  e: { b: [-0.754, -0.084], m: [1.005, -0.442], c: [[-0.664, -0.102], [-0.516, -0.132], [-0.366, -0.163], [-0.214, -0.194], [-0.059, -0.225], [0.097, -0.257], [0.256, -0.289], [0.416, -0.322], [0.579, -0.355], [0.745, -0.389], [0.912, -0.423]] },
  w: { b: [0.754, -0.084], m: [-1.005, -0.442], c: [[0.664, -0.102], [0.516, -0.132], [0.366, -0.163], [0.214, -0.194], [0.059, -0.225], [-0.097, -0.257], [-0.256, -0.289], [-0.416, -0.322], [-0.579, -0.355], [-0.745, -0.389], [-0.912, -0.423]] },
  n: { b: [0.0, 0.593], m: [0.0, -1.205], c: [[0.0, 0.49], [0.0, 0.321], [0.0, 0.154], [0.0, -0.012], [0.0, -0.175], [0.0, -0.337], [0.0, -0.497], [0.0, -0.655], [0.0, -0.812], [0.0, -0.968], [0.0, -1.121]] },
  s: { b: [0.0, -0.686], m: [0.0, 0.45], c: [[0.0, -0.635], [0.0, -0.55], [0.0, -0.461], [0.0, -0.37], [0.0, -0.274], [0.0, -0.176], [0.0, -0.073], [0.0, 0.034], [0.0, 0.145], [0.0, 0.261], [0.0, 0.382]] },
  cradle: [0, -0.069],
  lift: 0.5, // (a canister's arc drawn this much of its height up the screen)
};

/**
 * Which way Mass Driver b's ramp points: along its two tiles (b.mdAxis), toward the end nearer the end it is aimed at (a Catcher, or the Driver it is paired with), so an
 * east-west Driver fires east or west and a north-south one north or south (east, or north, with none yet).
 */
function mdDir(b) {
  const ns = b && b.mdAxis === 'ns', c = b && b.mdTo ? getE(b.mdTo) : null;
  if (!c || b.x === undefined) return (b && b.mdFace) || (ns ? 'n' : 'e');
  const o = bCentre(b);
  const t = BDEFS[c.type] && BDEFS[c.type].long ? bCentre(c) : { x: c.x + 0.5, y: c.y + 0.5 }; // (a Driver at the other end: the middle of its two tiles)
  b.mdFace = ns ? (t.y >= o.y ? 's' : 'n') : (t.x >= o.x ? 'e' : 'w'); // (it keeps pointing that way if its far end goes)
  return b.mdFace;
}

/** Are Catcher c's arms swung in: a canister about to land or just landed? */
function mdArmsIn(c) {
  if (S.time - (c.mdCaught ?? -99) < 1.4) return true;
  for (const m of S.cans || []) if (m.to === c.id && m.dur - m.t < 0.45) return true;
  return false;
}

/** A jagged line of light from (x0, y0) to (x1, y1) on screen: `w` wide, `n` kinks, `j` how far they wander. */
function mdBolt(ctx, x0, y0, x1, y1, w, n, j, col) {
  ctx.beginPath(); ctx.moveTo(x0, y0);
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, px = -dy / L, py = dx / L;
  for (let k = 1; k < n; k++) { const t = k / n, o = (Math.random() - 0.5) * 2 * j * Math.sin(Math.PI * t); ctx.lineTo(x0 + dx * t + px * o, y0 + dy * t + py * o); }
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = col; ctx.lineWidth = w * 3; ctx.globalAlpha = 0.25; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w; ctx.globalAlpha = 0.9; ctx.stroke();
  ctx.globalAlpha = 1;
}

/** A soft round glow at (x, y), radius r, in colour col (additive). */
function mdGlow(ctx, x, y, r, col, a) {
  if (r <= 0 || a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(235,247,255,${a})`); g.addColorStop(0.18, col.replace('A', a * 0.7)); g.addColorStop(0.55, col.replace('A', a * 0.22)); g.addColorStop(1, col.replace('A', 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/**
 * Where a canister leaves or lands at end e, from its tile's centre (in tiles, on screen): a Driver's muzzle (its canisters
 * come back down the rail), a Catcher's cradle, a fort's roof.
 */
function mdPort(e, mid) {
  if (!e || e.dead || !BDEFS[e.type]) return MD_ART.cradle;
  if (BDEFS[e.type].mdriver) { const A = MD_ART[mdDir(e)], c = bCentre(e); return mid ? A.m : [A.m[0] + c.x - e.x - 0.5, A.m[1] + c.y - e.y - 0.5]; } // (from the middle of its two tiles, `mid`, as a canister it throws starts)
  return BDEFS[e.type].catcher ? MD_ART.cradle : [0, -0.35];
}

/** Where canister m is on screen: { x, y, gx, gy (the ground under it) }. */
function canScreen(m, ox, oy, z, t) {
  const k = clamp(t / m.dur, 0, 1), c0 = mdPort(getE(m.from), true), c1 = mdPort(getE(m.to));
  const gx = m.x0 + (m.x1 - m.x0) * k, gy = m.y0 + (m.y1 - m.y0) * k, alt = canAlt(m, k) * MD_ART.lift;
  return { x: ox + (gx + c0[0] * (1 - k) + c1[0] * k) * z, y: oy + (gy + c0[1] * (1 - k) + c1[1] * k - alt) * z, gx: ox + gx * z, gy: oy + gy * z, k };
}

/* ------------------------------------------------------------------ megastructures: the Lance of Corvane, the Shield Dome */

/*
 * The megastructures' effects, all drawn in code over their art (renderer/b/lance.js, renderer/b/dome.js): the Lance's
 * charge rings lighting up its barrel one by one as it charges (LANCE_ART: where each of its eight rings and its muzzle
 * are, for each of its 16 ways, in tiles from the middle of its square on screen, as tools/install_lance.py printed
 * them), the beam crossing the map (a white-hot core in an orange-red glow, the whole map lit for a moment at night),
 * the cut it leaves (S.cuts: a scorched trench for good, glowing red and cooling, steam where it crossed water), and the
 * Shield Dome (a faint blue lattice of hexagon panels over the base, shimmering, flashing where something hits it,
 * breaking up as it drops). LANCE_BEAM_UP: how far above the ground the beam runs, in tiles up the screen.
 */
const LANCE_BEAM_UP = 0.57, DOME_K = 0.62;
/** For each of the Lance's 16 ways (0 east, then clockwise): its rings `r`, muzzle `m` and breech `b` (tools/install_lance.py). */
const LANCE_ART = [
  { r: [[0.601, -0.372], [0.807, -0.394], [1.013, -0.416], [1.22, -0.438], [1.429, -0.46], [1.637, -0.482], [1.848, -0.504], [2.059, -0.526]], m: [2.499, -0.573], b: [-0.555, -0.249] },
  { r: [[0.56, -0.178], [0.754, -0.133], [0.95, -0.087], [1.148, -0.042], [1.347, 0.005], [1.55, 0.052], [1.754, 0.1], [1.96, 0.148]], m: [2.396, 0.249], b: [-0.509, -0.427] },
  { r: [[0.432, -0.011], [0.583, 0.093], [0.736, 0.199], [0.892, 0.306], [1.05, 0.415], [1.211, 0.525], [1.374, 0.638], [1.541, 0.753]], m: [1.894, 0.996], b: [-0.386, -0.575] },
  { r: [[0.235, 0.102], [0.317, 0.247], [0.402, 0.394], [0.488, 0.544], [0.576, 0.697], [0.665, 0.853], [0.756, 1.013], [0.849, 1.175]], m: [1.048, 1.523], b: [-0.208, -0.672] },
  { r: [[0.0, 0.142], [0.0, 0.301], [0.0, 0.463], [0.0, 0.629], [0.0, 0.798], [0.0, 0.971], [0.0, 1.147], [0.0, 1.328]], m: [0.0, 1.713], b: [0.0, -0.706] },
  { r: [[-0.235, 0.102], [-0.317, 0.247], [-0.402, 0.394], [-0.488, 0.544], [-0.576, 0.697], [-0.665, 0.853], [-0.756, 1.013], [-0.849, 1.175]], m: [-1.048, 1.523], b: [0.208, -0.672] },
  { r: [[-0.432, -0.011], [-0.583, 0.093], [-0.736, 0.199], [-0.892, 0.306], [-1.05, 0.415], [-1.211, 0.525], [-1.374, 0.638], [-1.541, 0.753]], m: [-1.894, 0.996], b: [0.386, -0.575] },
  { r: [[-0.56, -0.178], [-0.754, -0.133], [-0.95, -0.087], [-1.148, -0.042], [-1.347, 0.005], [-1.55, 0.052], [-1.754, 0.1], [-1.96, 0.148]], m: [-2.396, 0.249], b: [0.509, -0.427] },
  { r: [[-0.601, -0.372], [-0.807, -0.394], [-1.013, -0.416], [-1.22, -0.438], [-1.429, -0.46], [-1.637, -0.482], [-1.848, -0.504], [-2.059, -0.526]], m: [-2.499, -0.573], b: [0.555, -0.249] },
  { r: [[-0.551, -0.563], [-0.737, -0.649], [-0.922, -0.734], [-1.108, -0.82], [-1.293, -0.906], [-1.478, -0.991], [-1.662, -1.077], [-1.847, -1.162]], m: [-2.228, -1.338], b: [0.517, -0.07] },
  { r: [[-0.418, -0.722], [-0.558, -0.86], [-0.697, -0.997], [-0.836, -1.134], [-0.973, -1.27], [-1.109, -1.405], [-1.245, -1.539], [-1.38, -1.672]], m: [-1.656, -1.945], b: [0.398, 0.085] },
  { r: [[-0.225, -0.827], [-0.3, -0.999], [-0.374, -1.17], [-0.448, -1.339], [-0.521, -1.507], [-0.593, -1.672], [-0.664, -1.837], [-0.735, -1.999]], m: [-0.879, -2.332], b: [0.217, 0.19] },
  { r: [[0.0, -0.864], [0.0, -1.048], [0.0, -1.23], [0.0, -1.41], [0.0, -1.588], [0.0, -1.765], [0.0, -1.939], [0.0, -2.112]], m: [0.0, -2.465], b: [0.0, 0.227] },
  { r: [[0.225, -0.827], [0.3, -0.999], [0.374, -1.17], [0.448, -1.339], [0.521, -1.507], [0.593, -1.672], [0.664, -1.837], [0.735, -1.999]], m: [0.879, -2.332], b: [-0.217, 0.19] },
  { r: [[0.418, -0.722], [0.558, -0.86], [0.697, -0.997], [0.836, -1.134], [0.973, -1.27], [1.109, -1.405], [1.245, -1.539], [1.38, -1.672]], m: [1.656, -1.945], b: [-0.398, 0.085] },
  { r: [[0.551, -0.563], [0.737, -0.649], [0.922, -0.734], [1.108, -0.82], [1.293, -0.906], [1.478, -0.991], [1.662, -1.077], [1.847, -1.162]], m: [2.228, -1.338], b: [-0.517, -0.07] },
]; // (the dome's height drawn up the screen: DOME_K of its reach)

/**
 * How far Lance b's gun is turned past the nearest of its 16 drawn ways (radians, up to half a step), and the turntable
 * it turns about (screen px): the point on the barrel's line behind its first ring, from lanceMarks. Null: no need.
 */
function lanceTwist(b, aim, cx, cy, s) {
  if (!b) return null;
  const step = (Math.PI * 2) / 16, d = aim - Math.round(aim / step) * step;
  if (Math.abs(d) < 0.003) return null;
  const M = lanceMarks(b), r0 = M.r[0], r7 = M.r[7], L = Math.hypot(r7[0] - r0[0], r7[1] - r0[1]) || 1;
  const ux = (r7[0] - r0[0]) / L, uy = (r7[1] - r0[1]) / L;
  return { d, x: cx + (r0[0] - ux * 0.6) * s, y: cy + (r0[1] - uy * 0.6) * s };
}

/** Where Lance b's head points (way k of 16) and its marks then (from LANCE_ART, or worked out if the art isn't in). */
function lanceMarks(b) {
  const n = 16, k = ((Math.round((b.aim || 0) / ((Math.PI * 2) / n)) % n) + n) % n;
  if (typeof LANCE_ART !== 'undefined' && LANCE_ART[k]) return LANCE_ART[k];
  const a = (k * Math.PI * 2) / n, c = Math.cos(a), s = Math.sin(a), r = [];
  for (let i = 0; i < 8; i++) { const d = 0.6 + i * 0.22; r.push([c * d, s * d - 0.55 - i * 0.04]); }
  return { r, m: [c * 2.4, s * 2.4 - 0.85], b: [-c * 0.5, -s * 0.5 - 0.4] };
}

/**
 * A Lance cooling after its shot: the barrel glows a dull red along its length (strongest at the muzzle), and smoke
 * curls up off it, thick at first and thinning as it cools. Drawn from the frame's clock: looks only.
 */
function lanceCoolFx(ctx, b, cx, cy, s, cool) {
  const M = lanceMarks(b), t = R.time, still = typeof natStill === 'function' && natStill();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(255,${70 + 60 * (1 - cool)},30,${0.5 * cool})`; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.14;
  ctx.beginPath(); ctx.moveTo(cx + M.r[0][0] * s, cy + M.r[0][1] * s); ctx.lineTo(cx + M.m[0] * s, cy + M.m[1] * s); ctx.stroke();
  ctx.globalAlpha = 0.6 * cool; const mr = s * 0.35;
  ctx.drawImage(glowDisc('#ff5a1e'), cx + M.m[0] * s - mr, cy + M.m[1] * s - mr, mr * 2, mr * 2);
  ctx.restore();
  // smoke: a few soft grey puffs rising and drifting off the barrel, fewer as it cools (none on Saver)
  if (typeof gfxStep === 'function' && gfxStep() === 'saver') return;
  const n = Math.ceil(6 * cool);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const f = still ? (i + 0.5) / n : ((t * 0.35 + i / n) % 1), along = 0.35 + 0.6 * ((i * 0.37) % 1);
    const bx = cx + (M.r[0][0] + (M.m[0] - M.r[0][0]) * along) * s, by = cy + (M.r[0][1] + (M.m[1] - M.r[0][1]) * along) * s;
    const x = bx + Math.sin(f * 5 + i) * s * 0.15 + f * s * 0.3, y = by - f * s * 1.6, r = s * (0.12 + 0.35 * f);
    ctx.globalAlpha = Math.min(0.55, 0.65 * Math.sqrt(cool)) * (1 - f);
    ctx.fillStyle = '#4a4644';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Lance b's charge as it shows: rings lit one by one with the charge, white-hot at full; cooling after a shot. */
function drawLanceCharge(ctx, b, cx, cy, s) {
  const since = b.lShot ? S.time - b.lShot : 99;
  // Cooling: red-hot right after the shot, fading slowly back to normal over the whole reload (the owner, Nov 21 2026).
  const rl = b.lReload > 0 && b.lShot ? b.lReload / (b.lSrc === 'reactor' ? LANCE.reactorReload : LANCE.reload) : 0;
  const k = b.lOn ? Math.min(1, (b.lCharge || 0) / lanceTime(b)) : 0, cool = Math.max(since < 8 ? 1 - since / 8 : 0, Math.min(1, rl) ** 1.5 * 0.9);
  if (!k && !cool) return;
  if (cool > 0.03 && !b.lOn) lanceCoolFx(ctx, b, cx, cy, s, cool);
  const M = lanceMarks(b), t = R.time, full = b.lOn && k >= 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // the barrel warming along its length: a faint heat line from the breech end to as far as the charge has climbed
  const top = b.lOn ? Math.min(7, Math.floor(k * 8)) : 7, heat = b.lOn ? 0.15 + 0.35 * k : cool * 0.4;
  ctx.strokeStyle = full ? `rgba(255,236,210,${0.35 + 0.1 * Math.sin(t * 18)})` : `rgba(255,120,50,${heat})`; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.09;
  ctx.beginPath(); ctx.moveTo(cx + M.r[0][0] * s, cy + M.r[0][1] * s); ctx.lineTo(cx + M.r[top][0] * s, cy + M.r[top][1] * s); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const lit = b.lOn ? clamp(k * 8 - i, 0, 1) : cool * (0.4 + 0.6 * (i / 7));
    if (lit <= 0.01) continue;
    const lead = b.lOn && k < 1 && lit < 1;
    const pulse = lead ? 0.55 + 0.45 * Math.sin(t * 9 + i) : full ? 0.85 + 0.15 * Math.sin(t * 14 + i * 0.7) : 1;
    const x = cx + M.r[i][0] * s, y = cy + M.r[i][1] * s, r = s * (0.07 + 0.04 * lit) * (full ? 1.2 : 1);
    const col = full ? '#fff2d8' : b.lOn ? (i / 7 > 0.6 ? '#ffd27a' : '#ff9a4a') : '#ff4a1a';
    ctx.globalAlpha = Math.min(1, lit * pulse);
    ctx.drawImage(glowDisc(col), x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2); // (the ring itself, bright)
    ctx.globalAlpha = Math.min(1, lit * pulse) * 0.3;
    ctx.drawImage(glowDisc(col), x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4); // (its halo)
  }
  // the lens at the muzzle, gathering light as the charge nears full
  const lens = b.lOn ? k * k : cool * 0.6;
  if (lens > 0.02) {
    const x = cx + M.m[0] * s, y = cy + M.m[1] * s, r = s * (0.1 + 0.22 * lens) * (1 + 0.08 * Math.sin(t * 20));
    ctx.globalAlpha = Math.min(1, lens);
    ctx.drawImage(glowDisc(b.lOn && k >= 1 ? '#e8fbff' : '#ffb070'), x - r * 2, y - r * 2, r * 4, r * 4);
  }
  ctx.restore();
}

/** The cuts the Lance has made (S.cuts), on the ground: a scorched trench, glowing and cooling, then fading away over LANCE.fade s; steam over water. */
function lanceRuns(c) {
  R.cutRuns = R.cutRuns && R.cutRunsOf === S ? R.cutRuns : new Map();
  R.cutRunsOf = S;
  const key = `${c.x0},${c.y0},${c.x1},${c.y1},${c.t}`;
  let v = R.cutRuns.get(key);
  if (v) return v;
  const len = Math.hypot(c.x1 - c.x0, c.y1 - c.y0) || 1, ux = (c.x1 - c.x0) / len, uy = (c.y1 - c.y0) / len, runs = [], wet = [];
  let run = null;
  for (let d = 1.7; d <= len; d += 0.25) {
    const x = c.x0 + ux * d, y = c.y0 + uy * d, i = Math.floor(x), j = Math.floor(y);
    const ground = inMap(i, j) && (S.terrain[tIdx(i, j)] === T_GROUND || S.terrain[tIdx(i, j)] === T_ROCK); // (it cuts through rock too: water boils, a chasm swallows it)
    if (ground) { if (!run) runs.push((run = [x, y, x, y])); run[2] = x; run[3] = y; } else run = null;
    if (inMap(i, j) && S.terrain[tIdx(i, j)] === T_WATER && (wet.length === 0 || d - wet[wet.length - 1][2] >= 0.9)) wet.push([x, y, d]);
  }
  v = { runs, wet, ux, uy, len };
  R.cutRuns.set(key, v);
  return v;
}
function drawCuts(ctx, ox, oy, z) {
  if (!S.cuts || !S.cuts.length) return;
  ctx.save();
  ctx.lineCap = 'butt';
  for (const c of S.cuts) {
    const L = lanceRuns(c), age = S.time - c.t;
    if (age < 0) continue;
    // the scorched trench fades away over LANCE.fade s once it has cooled (the owner's call: a cut for good hid the
    // ground it crossed), eased so it lingers at first; looks only
    const fadeK = age <= LANCE.glow ? 1 : Math.max(0, 1 - (age - LANCE.glow) / LANCE.fade), keep = fadeK * fadeK * (3 - 2 * fadeK);
    if (keep <= 0 && (!L.wet.length || age > 40)) continue;
    ctx.globalAlpha = keep;
    const grow = Math.min(1, age / 0.25); // (the cut runs out along the beam as it fires)
    const reach = L.len * grow;
    const seg = (fn) => { for (const r of L.runs) { const d0 = (r[0] - c.x0) * L.ux + (r[1] - c.y0) * L.uy; if (d0 > reach) continue; const d1 = Math.min(reach, (r[2] - c.x0) * L.ux + (r[3] - c.y0) * L.uy); fn(ox + r[0] * z, oy + r[1] * z, ox + (c.x0 + L.ux * d1) * z, oy + (c.y0 + L.uy * d1) * z); } };
    // the scorched edge either side (a cut from an older save, c.w unset, had none), the scorched band as wide as the
    // core, the charred furrow, and the furrow's lips
    const cw = c.w || 0.8, k = cw / 0.8;
    if (c.w) {
      ctx.strokeStyle = 'rgba(40,30,20,0.2)'; ctx.lineWidth = z * (cw + 2 * LANCE.edge);
      ctx.beginPath(); seg((a, b, x, y) => { ctx.moveTo(a, b); ctx.lineTo(x, y); }); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(28,20,14,0.42)'; ctx.lineWidth = z * (cw + 0.45);
    ctx.beginPath(); seg((a, b, x, y) => { ctx.moveTo(a, b); ctx.lineTo(x, y); }); ctx.stroke();
    ctx.strokeStyle = 'rgba(14,10,8,0.7)'; ctx.lineWidth = z * 0.62 * Math.sqrt(k);
    ctx.beginPath(); seg((a, b, x, y) => { ctx.moveTo(a, b); ctx.lineTo(x, y); }); ctx.stroke();
    ctx.strokeStyle = 'rgba(5,4,3,0.85)'; ctx.lineWidth = z * 0.26 * Math.sqrt(k);
    ctx.beginPath(); seg((a, b, x, y) => { ctx.moveTo(a, b); ctx.lineTo(x, y); }); ctx.stroke();
    if (z >= 10) {
      // glassy fused flecks along the furrow and clods thrown out of it
      const nx = -L.uy, ny = L.ux;
      ctx.fillStyle = 'rgba(70,60,52,0.55)';
      for (let d = 2; d < reach; d += 0.55) {
        const h = hash2(Math.floor(d * 7), Math.floor(c.t), 611), side = h < 0.5 ? -1 : 1, off = (0.38 + 0.25 * hash2(Math.floor(d * 5), 3, 613)) * k * side;
        const x = c.x0 + L.ux * d + nx * off, y = c.y0 + L.uy * d + ny * off, i = Math.floor(x), j = Math.floor(y);
        if (!inMap(i, j) || S.terrain[tIdx(i, j)] === T_WATER) continue;
        ctx.fillRect(ox + x * z - z * 0.05, oy + y * z - z * 0.04, z * (0.08 + 0.08 * h), z * 0.07);
      }
    }
    ctx.globalAlpha = 1;
    // the glow: white-hot, then orange, then a dull red, cooling over LANCE.glow seconds
    const heat = 1 - age / LANCE.glow;
    if (heat > 0) {
      const fl = 0.85 + 0.15 * Math.sin(R.time * 11 + c.t);
      ctx.globalCompositeOperation = 'lighter';
      const col = heat > 0.85 ? [255, 236, 190] : heat > 0.55 ? [255, 150, 60] : [220, 50, 20];
      ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${Math.min(1, heat * 1.3) * 0.35 * fl})`; ctx.lineWidth = z * (0.5 + 0.7 * heat) * k;
      ctx.beginPath(); seg((a, b, x, y) => { ctx.moveTo(a, b); ctx.lineTo(x, y); }); ctx.stroke();
      ctx.strokeStyle = `rgba(${col[0]},${Math.min(255, col[1] + 40)},${col[2] + 30},${Math.min(1, heat * 1.5) * 0.8 * fl})`; ctx.lineWidth = z * (0.12 + 0.12 * heat) * Math.sqrt(k);
      ctx.beginPath(); seg((a, b, x, y) => { ctx.moveTo(a, b); ctx.lineTo(x, y); }); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    // steam boiling off the water it crossed
    const steam = 1 - age / 40;
    if (steam > 0 && L.wet.length) {
      for (let n = 0; n < Math.min(80, L.wet.length); n++) {
        const [x, y] = L.wet[n];
        for (let q = 0; q < 3; q++) {
          const ph = (R.time * (0.35 + 0.1 * q) + hash2(n, q, 97)) % 1, sx = ox + (x + (hash2(n, q, 98) - 0.5) * 0.8) * z, sy = oy + y * z - ph * z * 1.6;
          const r = z * (0.25 + 0.55 * ph);
          ctx.globalAlpha = steam * 0.32 * (1 - ph);
          ctx.drawImage(glowDisc('#f2f4f6'), sx - r, sy - r, r * 2, r * 2);
        }
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

/** The beam itself, for LANCE.beam seconds after a shot: from the muzzle across the map; at night it lights everything. */
function drawLanceBeams(ctx, ox, oy, z) {
  if (!S.cuts || !S.cuts.length) return;
  for (const c of S.cuts) {
    const age = S.time - c.t;
    if (age < 0 || age > LANCE.beam) continue;
    const A = S.buildings.find((b) => !b.dead && BDEFS[b.type].lance && b.owner === c.o && Math.abs(bCentre(b).x - c.x0) < 0.02 && Math.abs(bCentre(b).y - c.y0) < 0.02);
    const fade = age < 0.12 ? age / 0.12 : age > LANCE.beam - 0.8 ? (LANCE.beam - age) / 0.8 : 1;
    const len = Math.hypot(c.x1 - c.x0, c.y1 - c.y0) || 1, ux = (c.x1 - c.x0) / len, uy = (c.y1 - c.y0) / len;
    const M = A ? lanceMarks(A) : null;
    const mx = M ? ox + c.x0 * z + M.m[0] * z : ox + (c.x0 + ux * 2.4) * z, my = M ? oy + c.y0 * z + M.m[1] * z : oy + (c.y0 + uy * 2.4) * z - LANCE_BEAM_UP * z;
    const reach = Math.min(1, age / 0.25);
    const ex = ox + (c.x0 + (c.x1 - c.x0) * reach) * z, ey = oy + (c.y0 + (c.y1 - c.y0) * reach) * z - LANCE_BEAM_UP * z;
    const w = (1 + 0.12 * Math.sin(R.time * 40) + 0.08 * Math.sin(R.time * 67)) * (0.6 + 0.4 * (c.w || 0.8) / 0.8); // (as wide as its core)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const [wd, col, al] of [[1.9, '255,70,30', 0.18], [1.0, '255,120,50', 0.35], [0.5, '255,200,140', 0.7], [0.2, '255,255,245', 1]]) {
      ctx.strokeStyle = `rgba(${col},${al * fade})`; ctx.lineWidth = z * wd * w;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
    }
    // the light it throws on the ground under it, and the muzzle's flare
    ctx.strokeStyle = `rgba(255,120,60,${0.2 * fade})`; ctx.lineWidth = z * (c.w ? c.w + 2 * LANCE.edge : 3);
    ctx.beginPath(); ctx.moveTo(mx, my + LANCE_BEAM_UP * z); ctx.lineTo(ex, ey + LANCE_BEAM_UP * z); ctx.stroke();
    const fr = z * (1.4 + (age < 0.3 ? 2.5 * (1 - age / 0.3) : 0)) * w;
    ctx.globalAlpha = fade; ctx.drawImage(glowDisc('#fff1d0'), mx - fr, my - fr, fr * 2, fr * 2);
    // sparks and flares where it bites, flickering along its length
    for (let n = 0; n < 26; n++) {
      const d = (hash2(n, Math.floor(R.time * 24), 701) * len * reach), px = ox + (c.x0 + ux * d) * z, py = oy + (c.y0 + uy * d) * z - LANCE_BEAM_UP * z;
      const r = z * (0.3 + 0.5 * hash2(n, 5, 703));
      ctx.globalAlpha = fade * 0.6; ctx.drawImage(glowDisc('#ffd8a0'), px - r, py - r, r * 2, r * 2);
    }
    if (c.d) { const r = z * 3 * w; ctx.globalAlpha = fade; ctx.drawImage(glowDisc('#bfe6ff'), ex - r, ey - r, r * 2, r * 2); } // (stopped on a Shield Dome)
    ctx.restore();
    // at night the whole map is lit for a moment, a warm white flash fading out
    const night = TOD.active && TOD.state ? TOD.state.lights : 0, flash = age < 1.6 ? (age < 0.08 ? age / 0.08 : Math.pow(1 - (age - 0.08) / 1.52, 2)) : 0;
    if (flash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,214,170,${(0.04 + 0.3 * night) * flash})`;
      ctx.fillRect(0, 0, R.w, R.h);
      ctx.restore();
    }
  }
}

/** The hexagon cells of a dome (in tiles from its middle, on the ground under it): made once. */
function domeCells() {
  if (R.domeCells) return R.domeCells;
  const out = [], s = 0.85, R0 = DOME.radius, h = s * Math.sqrt(3);
  for (let row = -Math.ceil(R0 / h) - 1; row <= Math.ceil(R0 / h) + 1; row++) {
    for (let col = -Math.ceil(R0 / (1.5 * s)) - 1; col <= Math.ceil(R0 / (1.5 * s)) + 1; col++) {
      const u = col * 1.5 * s, v = row * h + (col & 1 ? h / 2 : 0);
      if (u * u + v * v > (R0 - 0.25) * (R0 - 0.25)) continue;
      const pts = [];
      for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; pts.push([u + Math.cos(a) * s * 0.96, v + Math.sin(a) * s * 0.96]); }
      out.push({ u, v, pts, n: hash2(Math.round(u * 10), Math.round(v * 10), 811) });
    }
  }
  return (R.domeCells = out);
}

/** A point on dome d's surface over (u, v) tiles from its middle, on screen. */
function domeAt(cx, cy, z, u, v) {
  const R0 = DOME.radius, r2 = Math.max(0, R0 * R0 - u * u - v * v);
  return [cx + u * z, cy + (v - Math.sqrt(r2) * DOME_K) * z];
}

/** Every Shield Dome that's up (or falling): its faint blue lattice, shimmering, its panels flashing where it's hit. */
function drawDomes(ctx, ox, oy, z, inView) {
  R.domeVis = R.domeVis && R.domeVisOf === S ? R.domeVis : new Map();
  R.domeVisOf = S;
  const hits = S.fx.filter((f) => (f.type === 'domehit' || f.type === 'domefall') && f.t >= 0);
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].dome) continue;
    const c = bCentre(b);
    if (!inView(Math.floor(c.x), Math.floor(c.y), DOME.radius + 2)) continue;
    const fall = hits.find((f) => f.type === 'domefall' && f.dome === b.id);
    let vis = R.domeVis.get(b.id) ?? (b.dUp ? 1 : 0);
    vis += ((b.dUp ? 1 : 0) - vis) * Math.min(1, (R.dt || 0.016) * 2.5);
    R.domeVis.set(b.id, vis);
    if (fall) vis = Math.max(vis, 1 - fall.t / fall.life);
    if (vis < 0.02) continue;
    const cx = ox + c.x * z, cy = oy + c.y * z, Rp = DOME.radius * z, t = R.time, weak = (b.dStr ?? DOME.max) < 30 && b.dUp;
    let a = vis * (weak ? 0.6 + 0.4 * Math.abs(Math.sin(t * 13)) : 1);
    if (fall) a *= 0.5 + 0.5 * (hash2(Math.floor(t * 30), b.id, 5) > 0.4 ? 1 : 0);
    const col = (b.owner === ME || !foes(b.owner, ME)) ? '120,200,255' : '150,195,255';
    ctx.save();
    // the shell: the ground circle's front half and the dome's outline over it, faintly filled, brighter at the rim
    const top = Rp * Math.sqrt(1 + DOME_K * DOME_K);
    ctx.beginPath(); ctx.ellipse(cx, cy, Rp, top, 0, Math.PI, Math.PI * 2); ctx.ellipse(cx, cy, Rp, Rp, 0, 0, Math.PI); ctx.closePath();
    const g = ctx.createRadialGradient(cx, cy - Rp * 0.45, Rp * 0.1, cx, cy - Rp * 0.25, Rp * 1.3);
    g.addColorStop(0, `rgba(${col},${0.03 * a})`); g.addColorStop(0.7, `rgba(${col},${0.08 * a})`); g.addColorStop(1, `rgba(${col},${0.24 * a})`);
    ctx.fillStyle = g; ctx.fill();
    // a soft fresnel band inside the rim, then the rim itself, crisp
    ctx.save(); ctx.clip();
    ctx.strokeStyle = `rgba(${col},${0.16 * a})`; ctx.lineWidth = Math.max(2, z * 0.9); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = `rgba(200,236,255,${0.55 * a})`; ctx.lineWidth = Math.max(1, z * 0.07); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    // the sheen: a soft highlight high on the side toward the light (upper left), and a thin crescent along that edge
    { const hx = cx - Rp * 0.38, hy = cy - top * 0.55, hr = Rp * 0.42;
      const sh = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr); sh.addColorStop(0, `rgba(235,248,255,${0.13 * a})`); sh.addColorStop(1, 'rgba(235,248,255,0)');
      ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(hx, hy, hr, hr * 0.8, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(235,248,255,${0.22 * a})`; ctx.lineWidth = Math.max(1, z * 0.12);
      ctx.beginPath(); ctx.ellipse(cx, cy, Rp * 0.94, top * 0.94, 0, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke(); }
    // the lattice: hexagon panels on its surface, a shimmer drifting over it
    if (z >= 5) {
      const cells = domeCells(), buckets = [[], [], [], []];
      for (const cl of cells) {
        const sh = Math.pow(Math.max(0, Math.cos((cl.u * 0.8 + cl.v * 0.5) * 0.45 - t * 1.4)), 6);
        const k = Math.min(3, Math.floor(sh * 3 + cl.n * 0.9));
        if (fall && cl.n < fall.t / fall.life) continue; // (breaking up as it drops)
        buckets[k].push(cl);
      }
      for (let k = 0; k < 4; k++) {
        if (!buckets[k].length) continue;
        ctx.strokeStyle = `rgba(${col},${(0.07 + 0.08 * k) * a})`; ctx.lineWidth = Math.max(0.6, z * 0.035);
        ctx.beginPath();
        for (const cl of buckets[k]) {
          const p0 = domeAt(cx, cy, z, cl.pts[0][0], cl.pts[0][1]);
          ctx.moveTo(p0[0], p0[1]);
          for (let q = 1; q < 6; q++) { const p = domeAt(cx, cy, z, cl.pts[q][0], cl.pts[q][1]); ctx.lineTo(p[0], p[1]); }
          ctx.closePath();
        }
        ctx.stroke();
      }
      // panels lighting where it's hit: a flash and a ring spreading over the lattice
      for (const f of hits) {
        if (f.type !== 'domehit' || f.dome !== b.id) continue;
        const k = f.t / f.life, hu0 = f.x - c.x, hv0 = f.y - c.y, d0 = Math.hypot(hu0, hv0), sc = d0 > DOME.radius - 0.6 ? (DOME.radius - 0.6) / d0 : 1, hu = hu0 * sc, hv = hv0 * sc;
        const reach = (f.big ? 4 : 2.2) * (0.4 + k);
        for (const cl of cells) {
          const d = Math.hypot(cl.u - hu, cl.v - hv);
          if (d > reach) continue;
          const ring = Math.max(0, 1 - Math.abs(d - reach * 0.8) / 0.9), core = Math.max(0, 1 - d / (reach * 0.5));
          const al = (1 - k) * Math.max(ring * 0.6, core * 0.9);
          if (al < 0.03) continue;
          ctx.fillStyle = `rgba(150,215,255,${al * 0.5})`;
          ctx.beginPath();
          const p0 = domeAt(cx, cy, z, cl.pts[0][0], cl.pts[0][1]); ctx.moveTo(p0[0], p0[1]);
          for (let q = 1; q < 6; q++) { const p = domeAt(cx, cy, z, cl.pts[q][0], cl.pts[q][1]); ctx.lineTo(p[0], p[1]); }
          ctx.closePath(); ctx.fill();
        }
        const p = domeAt(cx, cy, z, hu, hv), r = z * (f.big ? 1.8 : 1.1) * (1 - k * 0.5);
        ctx.globalAlpha = 1 - k; ctx.drawImage(glowDisc('#cdeeff'), p[0] - r, p[1] - r, r * 2, r * 2); ctx.globalAlpha = 1;
      }
    }
    // a soft blue light on the ground under it at night
    if (TOD.active && TOD.state && TOD.state.pools > 0.05) { ctx.globalAlpha = 0.25 * a * TOD.state.pools; const r = Rp * 1.1; ctx.drawImage(glowDisc('#6cbcff'), cx - r, cy - r * 0.7, r * 2, r * 1.4); }
    ctx.restore();
  }
}

/** The way the selected Lance (yours) is aimed while it charges: a dashed red line across the map. */
function drawLanceLine(ctx, ox, oy, z, b, i, j, bright) {
  const L = lanceLine(b, i + 0.5, j + 0.5);
  ctx.save();
  const x0 = ox + L.x0 * z, y0 = oy + L.y0 * z, x1 = ox + L.x1 * z, y1 = oy + L.y1 * z;
  // the danger zone: the scorched edge (a faint band, LANCE.edge either side), the core it burns (a stronger red band as
  // wide as LANCE.width) with its rims, a dark edge for contrast, the dashed line on top
  ctx.lineCap = 'butt';
  const nx = -L.uy, ny = L.ux, he = LANCE.width / 2 + LANCE.edge;
  ctx.strokeStyle = bright ? 'rgba(255,140,40,0.13)' : 'rgba(255,140,40,0.06)'; ctx.lineWidth = Math.max(6, z * 2 * he);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = bright ? 'rgba(255,50,30,0.24)' : 'rgba(255,60,40,0.12)'; ctx.lineWidth = Math.max(4, z * LANCE.width);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  if (z >= 6) {
    ctx.lineWidth = Math.max(1, z * 0.05);
    for (const [h, col] of [[LANCE.width / 2, bright ? 'rgba(255,70,50,0.7)' : 'rgba(255,80,60,0.35)'], [he, bright ? 'rgba(255,170,70,0.45)' : 'rgba(255,170,70,0.2)']]) {
      ctx.strokeStyle = col;
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x0 + nx * h * sd * z, y0 + ny * h * sd * z); ctx.lineTo(x1 + nx * h * sd * z, y1 + ny * h * sd * z); ctx.stroke(); }
    }
  }
  ctx.strokeStyle = 'rgba(30,8,4,0.55)'; ctx.lineWidth = Math.max(4, z * (bright ? 0.2 : 0.12)) + 2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = bright ? 'rgba(255,80,60,1)' : 'rgba(255,100,80,0.75)';
  ctx.lineWidth = Math.max(3, z * (bright ? 0.2 : 0.12));
  ctx.setLineDash([Math.max(10, z * 0.6), Math.max(6, z * 0.3)]); ctx.lineDashOffset = -R.time * Math.max(20, z * 2);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.setLineDash([]);
  if (bright) {
    // what it would hit: every building in its core ringed red (yours amber); those only in its edge, dashed
    const tg = lanceTargets(b, L);
    for (const [n, e] of tg.core.concat(tg.edge).entries()) {
      const p = bCentre(e), F = BDEFS[e.type].foot || 1, edge = n >= tg.core.length;
      ctx.strokeStyle = e.owner === b.owner || allies(e.owner, b.owner) ? '#ffcf4a' : edge ? '#ff9a4b' : '#ff4b4b';
      ctx.lineWidth = Math.max(edge ? 1.5 : 2.5, z * (edge ? 0.06 : 0.1));
      ctx.setLineDash(edge ? [Math.max(4, z * 0.2), Math.max(3, z * 0.12)] : []);
      ctx.strokeRect(ox + (p.x - F / 2) * z + 2, oy + (p.y - F / 2) * z + 2, F * z - 4, F * z - 4);
    }
    ctx.setLineDash([]);
    if (L.dome) { const c = bCentre(L.dome); ctx.strokeStyle = '#9fd8ff'; ctx.beginPath(); ctx.arc(ox + c.x * z, oy + c.y * z, DOME.radius * z, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.restore();
}

/**
 * Arrival City (the owner's look A, Four Blocks round a Square): its art (city@T), or knocked down by fighting
 * (city-down@T: windows dark and broken, panels cracked, the C of WELCOME fallen), and at dusk its lights coming on
 * on a timer (cityLights): the lamps first, then the windows floor by floor, WELCOME HOME and the clock last, the LED
 * strips round its roofs in its owner's colour. Down, what still burns (WEL OME HOME, the clock) flickers.
 * A stub (the build menu, a site's ghost) is drawn whole.
 */
function drawCity(ctx, cx, cy, s, owner, b) {
  const down = !!(b && b.built && b.cDown);
  const art = (down && artFor('city-down', owner)) || artFor('city', owner);
  if (!art) { drawMegaPlain(ctx, 'city', cx, cy, s, owner, b); return; }
  drawArt(ctx, art, cx, cy, s);
  if (b && b.id && b.built && !b.cDry && !nightDark(b)) cityLights(ctx, cx, cy, s, owner, down, b.id);
}
/**
 * How far each of Arrival City's four tiers of lights is on (0..1) at the light now (TOD.state.lights): the street lamps
 * first as dusk falls, then the windows floor by floor, the top floors, the letters and the clock last, all on together by night.
 */
function cityLightLevel(k) { const on = TOD.active ? TOD.state.lights || 0 : 0; return Math.max(0, Math.min(1, (on - 0.08 - k * 0.16) / 0.16)); }
function cityLights(ctx, cx, cy, s, owner, down, id) {
  if (!TOD.active || R.inMap) return;
  const ga = ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (down) { // (the wreck: the letters still lit but one, and the clock, on a failing circuit; steady on Graphics Saver)
    const a = cityLightLevel(3), art = ART['city-lit-down'];
    if (a > 0.01 && art) {
      const t = R.time * 7 + id * 1.7, f = gfx().fx < 1 ? 0.8 : Math.sin(t) * Math.sin(t * 0.37 + 1) > 0.55 ? 0.15 : 0.75 + 0.25 * Math.sin(t * 3.1);
      ctx.globalAlpha = ga * a * f; drawArtRaw(ctx, art, cx, cy, s);
    }
    ctx.restore(); return;
  }
  for (let k = 0; k < 4; k++) {
    const a = cityLightLevel(k), art = ART['city-lit-' + k];
    if (a <= 0.01 || !art) continue;
    ctx.globalAlpha = ga * a;
    drawArtRaw(ctx, art, cx, cy, s);
  }
  // the LED strips round the roofs, in the owner colony's colour (a capture changes it), with the street lamps
  const a = cityLightLevel(0), led = ART['city-led'];
  if (a > 0.01 && led && led.img) {
    const img = cityLedTint(led, PLAYER_COLORS[owner] || '#ffffff', s * (led.scale || 1) * (R.drawScale || 1));
    if (img) { const sz = s * (led.scale || 1); ctx.globalAlpha = ga * a; ctx.drawImage(img, cx - led.anchor[0] * sz, cy - led.anchor[1] * sz, sz, sz); }
  }
  ctx.restore();
}
/** Arrival City's LED light (white) tinted in a colony's colour, made once per colour and size step and kept. */
const CITY_LED = new Map();
function cityLedTint(art, col, px) {
  const src = artMip(art, px);
  if (!src || !src.width) return null;
  const key = col + '|' + src.width;
  let c = CITY_LED.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); // (its colour, its light's shape)
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; g.drawImage(src, 0, 0); // (a whiter core)
  if (CITY_LED.size > 24) CITY_LED.clear();
  CITY_LED.set(key, c);
  return c;
}

/*
 * The megastructures at night (the owner, Nov 25 2026: they stood dark by a lit base). Their re-lit night art has its
 * lamps, but dim beside the rest of the base, so over it, as the light goes, in code:
 * - a light layer made once per sprite and colony colour (megaNightLayer) and laid on additively in one draw: the deck
 *   floodlit warm-white from its middle, its lamps and windows glowing (the night art's bright parts, picked out by
 *   multiplying it by itself, with a soft bloom round them), and an LED strip in the owner's colour round the pad's edge;
 * - beacons on its tall parts (MEGA_LAMPS): red warning lights blinking slowly (the Lift's huts, the Ray's stacks and
 *   bore tower, the Deep Core's headframe, the Engine's rim, the Uplink's small dishes, the Lance's muzzle:
 *   lanceTipLight), white floods on its lamp heads, a lamp in the owner's colour on the Dome's emitter and the Lift's anchor.
 * Their own lights (the Lift's cable, the Uplink's rim, the Deep Core's shaft, the Engine's plume, the Lance's charge,
 * the Dome's shimmer, Arrival City's windows) are drawn as before. Dark while it's knocked out or offline (its amber
 * lamp blinks: drawMegaDark), its power cut by the Murmur, shorted or blacked out (nightDark); a site is drawn as a site.
 */
/** Each megastructure's pad (its edge in its sprite, as fractions of the image: left, right top, bottom; the top
 *  edge a little narrower, foreshortened) and its lamps ([u, v, kind]: r red warning, w white flood, o owner colour). */
const MEGA_LAMPS = {
  lift: { pad: [0.2, 0.78, 0.325, 0.195, 0.805, 0.82], lamps: [[0.5, 0.43, 'r'], [0.27, 0.4, 'r'], [0.73, 0.4, 'r'], [0.24, 0.26, 'w'], [0.755, 0.26, 'w'], [0.21, 0.71, 'w'], [0.785, 0.71, 'w'], [0.5, 0.5, 'o']] },
  lance: { pad: [0.22, 0.775, 0.325, 0.2, 0.8, 0.82], lamps: [[0.25, 0.31, 'r'], [0.75, 0.31, 'r'], [0.33, 0.34, 'w'], [0.665, 0.34, 'w']] },
  dome: { pad: [0.195, 0.8, 0.34, 0.155, 0.84, 0.885], lamps: [[0.5, 0.33, 'o'], [0.23, 0.31, 'r'], [0.8, 0.81, 'r'], [0.735, 0.37, 'w']] },
  sunder: { pad: [0.22, 0.78, 0.325, 0.2, 0.8, 0.82], lamps: [[0.27, 0.175, 'r'], [0.73, 0.175, 'r'], [0.5, 0.19, 'r'], [0.25, 0.31, 'w'], [0.75, 0.31, 'w']] },
  gup: { pad: [0.22, 0.775, 0.365, 0.195, 0.8, 0.865], lamps: [[0.29, 0.37, 'r'], [0.71, 0.37, 'r'], [0.25, 0.74, 'r'], [0.37, 0.69, 'w'], [0.63, 0.69, 'w']] },
  deepcore: { pad: [0.22, 0.775, 0.365, 0.195, 0.8, 0.865], lamps: [[0.445, 0.275, 'r'], [0.35, 0.285, 'r'], [0.545, 0.285, 'r'], [0.34, 0.34, 'w'], [0.545, 0.34, 'w']] },
  atmos: { pad: [0.195, 0.8, 0.42, 0.19, 0.81, 0.925], lamps: [[0.35, 0.35, 'r'], [0.69, 0.35, 'r'], [0.52, 0.215, 'r'], [0.23, 0.38, 'w'], [0.76, 0.38, 'w']] },
  // (Terraforming stage 5: framed as the Deep Core; tools/install_t5.py prints the marks)
  reservoir: { pad: [0.22, 0.775, 0.365, 0.195, 0.8, 0.865], lamps: [[0.363, 0.248, 'r'], [0.555, 0.222, 'r'], [0.752, 0.248, 'r'], [0.235, 0.32, 'w'], [0.765, 0.32, 'w'], [0.47, 0.6, 'o']] },
  leveller: { pad: [0.22, 0.775, 0.365, 0.195, 0.8, 0.865], lamps: [[0.643, 0.385, 'r'], [0.235, 0.32, 'w'], [0.765, 0.32, 'w'], [0.785, 0.61, 'w'], [0.57, 0.75, 'o']] },
};
// (the Leveller with its boom slewed round, leveller-h1..3: its beacon turns with the house; tools/install_t5_slew.py prints it)
for (const [h, bx, by] of [[1, 0.606, 0.431], [2, 0.549, 0.386], [3, 0.586, 0.354]]) MEGA_LAMPS[`leveller-h${h}`] = { pad: MEGA_LAMPS.leveller.pad, lamps: [[bx, by, 'r'], ...MEGA_LAMPS.leveller.lamps.slice(1)] };
let _megaNightLayers = new WeakMap(); // (let: gpuReset lets it all go)
/**
 * Megastructure sprite `night` (its re-lit image) lit at night for colony colour `col` (see MEGA_LAMPS): one canvas the
 * size of the sprite, made once and kept with the image (a new night image, a new layer). `day` is its day art (the
 * floodlit deck). Only drawing and blending: it works on a page opened from a file too.
 */
function megaNightLayer(type, day, night, col) {
  let per = _megaNightLayers.get(night);
  if (!per) _megaNightLayers.set(night, (per = new Map()));
  let c = per.get(col);
  if (c) return c;
  const n = 512, L = MEGA_LAMPS[type], mk = (w) => { const k = document.createElement('canvas'); k.width = k.height = w; return k; };
  c = mk(n);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  // the lamps and windows: the night art multiplied by itself (x^4, so only its bright parts are left), then bloomed
  const e = mk(n), eg = e.getContext('2d');
  eg.drawImage(night, 0, 0, n, n);
  eg.globalCompositeOperation = 'multiply';
  for (let k = 0; k < 3; k++) eg.drawImage(night, 0, 0, n, n);
  eg.globalCompositeOperation = 'destination-in'; eg.drawImage(night, 0, 0, n, n);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.9; g.drawImage(e, 0, 0);
  for (const [w, a] of [[96, 1], [32, 0.9]]) { const sm = mk(w), sg = sm.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(e, 0, 0, w, w); g.globalAlpha = a; g.drawImage(sm, 0, 0, n, n); }
  // the deck floodlit from its middle: the day art, warm, fading out toward the pad's edge
  const [l, r, t, bl, br, bt] = L.pad, mx = (l + r) / 2 * n, my = (t + bt) / 2 * n, rad = (r - l) * n * 0.62;
  const f = mk(n), fg = f.getContext('2d');
  fg.drawImage(day.img || day, 0, 0, n, n);
  fg.globalCompositeOperation = 'multiply'; fg.fillStyle = '#ffd9a8'; fg.fillRect(0, 0, n, n);
  const gr = fg.createRadialGradient(mx, my, 0, mx, my, rad);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  fg.globalCompositeOperation = 'destination-in'; fg.fillStyle = gr; fg.fillRect(0, 0, n, n);
  g.globalAlpha = 0.34; g.drawImage(f, 0, 0);
  // an LED strip in the owner's colour round the pad's edge, with a soft glow
  g.beginPath(); g.moveTo(l * n, t * n); g.lineTo(r * n, t * n); g.lineTo(br * n, bt * n); g.lineTo(bl * n, bt * n); g.closePath();
  g.strokeStyle = col; g.lineJoin = 'round';
  g.globalAlpha = 0.18; g.lineWidth = 12; g.stroke();
  g.globalAlpha = 0.85; g.lineWidth = 2.5; g.stroke();
  if (per.size > 4) per.clear();
  per.set(col, c);
  return c;
}
/**
 * Draw megastructure b's sprite `art`: as any building's (drawArt), but knocked out or offline its lamps are out, so out
 * of the day its graded copy (todGraded: the day art in the light now, no lamps lit) stands in for its re-lit art.
 */
function drawMegaArt(ctx, art, cx, cy, s, b) {
  if (!art || !TOD.active || R.inMap || !b || !b.built || !megaOut(b)) { drawArt(ctx, art, cx, cy, s); return; }
  artSeen(art);
  const st = TOD.state, g = (n) => (n === 'day' ? art : todGraded(art, n)), A = g(st.a), B = st.f > 0.002 && st.b !== st.a ? g(st.b) : A;
  if (B === A) { drawArtRaw(ctx, A, cx, cy, s); return; }
  const late = st.f >= 0.5, over = late ? 1 - st.f : st.f, ga = ctx.globalAlpha; // (crossfaded as in drawArt)
  drawArtRaw(ctx, late ? B : A, cx, cy, s);
  if (over > 0.002) { ctx.globalAlpha = ga * over; drawArtRaw(ctx, late ? A : B, cx, cy, s); ctx.globalAlpha = ga; }
}
/** Megastructure b's lights at night over its sprite `art` (drawn at cx, cy, tile size s): see MEGA_LAMPS (under `lampKey`, if it has its own: a Leveller's slewed boom). */
function megaNight(ctx, art, cx, cy, s, owner, b, lampKey) {
  if (!TOD.active || R.inMap || !b || !b.id || !b.built || !art || !Array.isArray(art.anchor)) return;
  const L = MEGA_LAMPS[lampKey || b.type] || MEGA_LAMPS[b.type], on = Math.min(1, TOD.state.lights || 0);
  if (!L || on < 0.01 || nightDark(b)) return;
  const st = TOD.state, name = st.a === 'night' || st.b === 'night' ? 'night' : st.a !== 'day' ? st.a : st.b;
  const v = todVariant(art, name), col = PLAYER_COLORS[owner] || '#ffd9a0';
  const S2 = s * (art.scale || 1), x0 = cx - art.anchor[0] * S2, y0 = cy - art.anchor[1] * S2;
  // (a Leech drinking from it dims it; so does its colony's Lance charging, flickering, as the rest of its lights)
  const pc = bCentre(b);
  let dim = S.wildlife ? drunkLight(pc.x, pc.y) : 1;
  if (b.owner >= 0 && b.type !== 'lance' && lanceDim(b.owner)) dim *= 0.3 + 0.12 * Math.sin(R.time * 23 + b.id) + 0.08 * Math.sin(R.time * 7.3 + b.id * 3);
  const ga = ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (v && v.img && v.img.width) { ctx.globalAlpha = ga * on * dim; ctx.drawImage(megaNightLayer(b.type, art, v.img, col), x0, y0, S2, S2); }
  for (const [u, w, k] of L.lamps) {
    const x = x0 + u * S2, y = y0 + w * S2;
    let a = 1, c = '#f4f8ff', rr = s * 0.16;
    if (k === 'r') { const ph = (R.time * 0.6 + hash2(b.id, Math.round(u * 100), 17)) % 1; a = ph < 0.4 ? Math.sin(ph / 0.4 * Math.PI) : 0.08; c = '#ff3a2a'; rr = s * 0.2; }
    else if (k === 'o') { a = 0.8 + 0.2 * Math.sin(R.time * 1.6 + b.id); c = col; rr = s * 0.26; }
    if (a < 0.02) continue;
    ctx.globalAlpha = ga * on * dim * a;
    ctx.drawImage(glowDisc(c), x - rr, y - rr, rr * 2, rr * 2);
    ctx.globalAlpha = ga * on * dim * a * 0.9; const hr = rr * 0.3;
    ctx.drawImage(glowDisc(k === 'r' ? '#ffd0c0' : '#ffffff'), x - hr, y - hr, hr * 2, hr * 2); // (its hot core)
  }
  ctx.restore();
}
/** The Lance's red warning light at its muzzle, blinking at night (out while it charges: its lens takes over). */
function lanceTipLight(ctx, b, cx, cy, s) {
  if (!TOD.active || R.inMap || !b.built || b.lOn || nightDark(b)) return;
  const on = Math.min(1, TOD.state.lights || 0), ph = (R.time * 0.6 + hash2(b.id, 3, 17)) % 1, a = ph < 0.4 ? Math.sin(ph / 0.4 * Math.PI) : 0.08;
  if (on * a < 0.02) return;
  const M = lanceMarks(b), x = cx + M.m[0] * s, y = cy + M.m[1] * s, rr = s * 0.2, ga = ctx.globalAlpha;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * on * a;
  ctx.drawImage(glowDisc('#ff3a2a'), x - rr, y - rr, rr * 2, rr * 2);
  ctx.drawImage(glowDisc('#ffd0c0'), x - rr * 0.3, y - rr * 0.3, rr * 0.6, rr * 0.6);
  ctx.restore();
}

/**
 * A megastructure knocked out or offline (MEGA): a dark veil over its square (not Arrival City's, whose art goes dark
 * itself), and while it's knocked out the ring its seizers must stand in (MEGA.reach tiles round its walls, dashed),
 * filling in the colour of whoever is seizing it (b.mCap of MEGA.cap s by b.mBy), with their flag.
 */
function drawMegaDark(ctx, b, cx, cy, z) {
  const def = BDEFS[b.type], f = def.foot || 1;
  ctx.save();
  if (!def.city) {
    ctx.globalAlpha = b.mDown ? 0.42 : 0.26; ctx.fillStyle = '#05070c';
    ctx.beginPath(); ctx.ellipse(cx, cy, z * f * 0.5, z * f * 0.46, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (b.mDown) {
    const r = z * (f * 0.5 + MEGA.reach * 0.85);
    ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.setLineDash([z * 0.3, z * 0.22]);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (b.mCap > 0 && b.mBy >= 0) {
      const k = Math.min(1, b.mCap / MEGA.cap), col = PLAYER_COLORS[b.mBy] || '#fff';
      ctx.lineWidth = Math.max(3, z * 0.14); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
      ctx.fillStyle = col; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(R.time * 6);
      ctx.beginPath(); ctx.moveTo(cx, cy - r - z * 0.9); ctx.lineTo(cx + z * 0.5, cy - r - z * 0.7); ctx.lineTo(cx, cy - r - z * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - z * 0.03, cy - r - z * 0.9, z * 0.06, z * 0.9);
    }
  }
  if (b.mDown || b.mOff) {
    // (knocked out or offline: a slow amber blink, its power lamp waiting; its night lights stay out: megaNight)
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(R.time * 2.2);
    if (TOD.active && TOD.state.lights > 0.05) { const r = z * 0.32, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * 0.6 * TOD.state.lights; ctx.drawImage(glowDisc('#ffb347'), cx - r, cy - z * f * 0.32 - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = ga; }
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(cx, cy - z * f * 0.32, Math.max(2, z * 0.09), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Whose fallen Command Base (FALLEN) building b is, the colony down (-1 if it isn't one). */
function fallenBaseOf(b) {
  if (!S.teams) return -1;
  const p = S.horde ? b.owner : b.was;
  return p !== undefined && p >= 0 && typeof isDown === 'function' && isDown(p) && S.players[p].lander === b.id ? p : -1;
}

/**
 * A fallen ally's Command Base (FALLEN): in Horde, a ruin (a dark veil, smoke-grey cracks) with the ring its partner's
 * warbots must hold (FALLEN.retake.r tiles, dashed), filling in their colour (b.hRet of secs, b.hBy) with their flag; in
 * Teams, held by the captor, a slow pulsing ring in the fallen colony's colour, so its team sees what to take back.
 */
function drawFallenBase(ctx, b, cx, cy, z) {
  const p = fallenBaseOf(b), col = PLAYER_COLORS[p] || '#fff';
  ctx.save();
  if (S.horde) {
    const K = FALLEN.retake, r = z * (0.5 + K.r * 0.85);
    ctx.globalAlpha = 0.45; ctx.fillStyle = '#05070c';
    ctx.beginPath(); ctx.ellipse(cx, cy, z * 0.55, z * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.strokeStyle = '#2a2230'; ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.beginPath(); ctx.moveTo(cx - z * 0.3, cy - z * 0.1); ctx.lineTo(cx - z * 0.05, cy + z * 0.05); ctx.lineTo(cx + z * 0.25, cy - z * 0.2);
    ctx.moveTo(cx - z * 0.05, cy + z * 0.05); ctx.lineTo(cx + z * 0.05, cy + z * 0.3); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.setLineDash([z * 0.3, z * 0.22]);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (b.hRet > 0 && b.hBy >= 0) {
      const k = Math.min(1, b.hRet / K.secs), hc = PLAYER_COLORS[b.hBy] || '#fff';
      ctx.lineWidth = Math.max(3, z * 0.14); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = hc; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
      ctx.fillStyle = hc; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(R.time * 6);
      ctx.beginPath(); ctx.moveTo(cx, cy - r - z * 0.9); ctx.lineTo(cx + z * 0.5, cy - r - z * 0.7); ctx.lineTo(cx, cy - r - z * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - z * 0.03, cy - r - z * 0.9, z * 0.06, z * 0.9);
    }
  } else {
    const r = z * (1.1 + 0.12 * Math.sin(R.time * 2.5));
    ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(2, z * 0.09); ctx.setLineDash([z * 0.25, z * 0.18]);
    ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/*
 * The Orbital Lift (the owner's look A, the Beacon Cable): its pad (lift@T, battle-damaged below LIFT.weak: lift-down@T),
 * and in code the cable: a bright line rising up the screen from the anchor and fading out inside a soft column of light
 * tinted its owner's colour, red warning lights stepping up it, climber pods riding it (the higher, the smaller; amber
 * windows at night), and the real climber coming down or going up. Its shadow lies along the ground the way it would fall
 * (drawLiftLines), flashing red while it's weak for whoever has land or robots on it. A cable coming down (S.liftFalls)
 * sways and creaks, then lands from the anchor out; its wreckage is baked into the ground (drawCableWreck), sparking a
 * minute after it falls.
 */
function drawLift(ctx, cx, cy, s, owner, b) {
  const weak = !!(b && b.built && b.armor < BDEFS.lift.armor * LIFT.weak);
  const art = (weak && artFor('lift-down', owner)) || artFor('lift', owner);
  if (art) { drawMegaArt(ctx, art, cx, cy, s, b); megaNight(ctx, art, cx, cy, s, owner, b); return; }
  drawMegaPlain(ctx, 'lift', cx, cy, s, owner, b);
}

/*
 * The Atmosphere Engine (the owner's look A, the Rain Tower): its pad, its cooling-tower shell, the intake fans round its
 * foot and its lit waist band (atmos@T, every time of day), drawn whole; the plume, its night light and the rain are drawn
 * in code over everything standing (drawAtmosPlumes): the plume is the whole idea, you can see from anywhere that this
 * thing makes weather.
 */
/** Where the Engine's parts are on screen, in tiles from its square's middle (tools/install_atmos.py prints them). */
const ATMOS_MARKS = { rimL: [-1.016, -2.005], rimR: [1.294, -2.005], throat: [0.137, -2.087], band: [0.135, -0.607], bandL: [-0.882, -1.47], bandR: [1.144, -1.47], throatW: 1.0 };
function drawAtmos(ctx, cx, cy, s, owner, b) {
  const art = artFor('atmos', owner);
  if (!art) { drawMegaPlain(ctx, 'atmos', cx, cy, s, owner, b); return; }
  drawMegaArt(ctx, art, cx, cy, s, b);
  megaNight(ctx, art, cx, cy, s, owner, b);
}
/** Every Atmosphere Engine's plume on the screen, drifting downwind; at night lit pale cyan from the throat, its waist band and rim lights; rain round it from stage 2. */
function drawAtmosPlumes(ctx, ox, oy, z) {
  const night = TOD.active ? Math.min(1, TOD.state.lights || 0) : 0, mul = TOD.active && TOD.state.mul ? TOD.state.mul : [1, 1, 1], M = ATMOS_MARKS;
  for (const b of S.buildings) {
    if (b.dead || b.type !== 'atmos' || !b.built) continue;
    const c = bCentre(b), X = ox + c.x * z, Y = oy + c.y * z;
    if (X < -z * 14 || X > R.w + z * 14 || Y < -z * 4 || Y - z * 16 > R.h + z * 4) continue;
    const tx = X + M.throat[0] * z, ty = Y + M.throat[1] * z, on = b.working ? 1 : 0.35, st = b.aeStage || 1, dark = nightDark(b);
    ctx.save();
    // The plume: puffs rising out of the throat, swelling and drifting east as they go, thinner when it stops.
    const N = gfx().fx < 1 ? 7 : 12, H = z * (6 + 2 * on), lit = dark ? 0 : night * 0.75, cy = [150, 215, 235], tint = (v, k) => Math.round(clamp(v * mul[k] * (1 - lit) + cy[k] * (0.55 + 0.45 * v / 255) * lit, 0, 255)); // (at night lit pale cyan from the throat)
    for (let q = N - 1; q >= 0; q--) {
      const p = ((R.time * (0.05 + 0.03 * on) + q / N + b.id * 0.137) % 1), w = Math.pow(p, 1.4);
      const px = tx + w * z * 3.2 + Math.sin(R.time * 0.6 + q * 1.7) * z * 0.12 * p, py = ty - p * H;
      const r = z * M.throatW * (0.75 + 1.9 * p) * (0.75 + 0.25 * on), a = Math.pow(1 - p, 1.3) * (p < 0.08 ? p / 0.08 : 1) * (0.42 + 0.25 * on);
      const g = ctx.createRadialGradient(px - r * 0.25, py - r * 0.3, r * 0.1, px, py, r);
      g.addColorStop(0, `rgba(${tint(250, 0)},${tint(251, 1)},${tint(253, 2)},${a})`); g.addColorStop(0.65, `rgba(${tint(228, 0)},${tint(232, 1)},${tint(238, 2)},${a * 0.75})`); g.addColorStop(1, `rgba(${tint(215, 0)},${tint(220, 1)},${tint(228, 2)},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    if (night > 0.05 && !dark) {
      // lit from inside the throat: pale cyan, strongest at its foot
      const k = night * (0.35 + 0.65 * on), gr = z * 2.6, g = ctx.createRadialGradient(tx, ty - z * 0.6, 0, tx, ty - z * 0.8, gr);
      g.addColorStop(0, `rgba(170,240,255,${0.55 * k})`); g.addColorStop(0.5, `rgba(90,200,240,${0.22 * k})`); g.addColorStop(1, 'rgba(60,160,220,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(tx + z * 0.4, ty - z * 1.2, gr, gr * 1.3, 0, 0, Math.PI * 2); ctx.fill();
      // the waist band's glow: the front of the ring round its waist
      const bcx = X + (M.bandL[0] + M.bandR[0]) / 2 * z, bcy = Y + M.bandL[1] * z, brx = (M.bandR[0] - M.bandL[0]) / 2 * z, bry = (M.band[1] - M.bandL[1]) * z;
      ctx.strokeStyle = `rgba(120,220,255,${0.35 * night})`; ctx.lineWidth = Math.max(2, z * 0.22);
      ctx.beginPath(); ctx.ellipse(bcx, bcy, brx, bry, 0, 0.08, Math.PI - 0.08); ctx.stroke();
      // red lights on the rim, blinking together
      if (Math.floor(R.time * 1.2 + b.id) % 2 === 0) for (const m of ['rimL', 'rimR']) {
        const x = X + M[m][0] * z, y = Y + M[m][1] * z, r = Math.max(2, z * 0.16), gg = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5);
        gg.addColorStop(0, `rgba(255,90,60,${0.9 * night})`); gg.addColorStop(1, 'rgba(255,40,20,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r * 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // Rain round it at night, from stage 2: soft drizzle falling in its circle near the tower.
    if (st >= 2 && night > 0.3 && gfx().fx >= 1) {
      const RR = Math.min(ATMOS.r[st - 1], 7) * z, n = 50;
      ctx.strokeStyle = `rgba(190,215,235,${0.28 * night})`; ctx.lineWidth = Math.max(1, z * 0.025);
      ctx.beginPath();
      for (let q = 0; q < n; q++) {
        const a = hash2(b.id, q, 3) * Math.PI * 2, d = Math.sqrt(hash2(b.id, q, 4)) * RR, f = (R.time * 0.9 + hash2(b.id, q, 5)) % 1;
        const x = X + Math.cos(a) * d, y = Y + Math.sin(a) * d * 0.8 - (1 - f) * z * 1.2;
        ctx.moveTo(x, y); ctx.lineTo(x - z * 0.05, y + z * 0.3);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

/*
 * The Deep Core (the owner's look A, the Headframe): its pad and winding tower (deepcore@T), and over it the two winding
 * wheels (deepcore-work-0…7, through 60 degrees: six spokes), turning while it works and standing where they stopped
 * when it doesn't. In code: the violet glow rising out of the shaft once it reaches the buried ringfall (stage 2),
 * brighter and pulsing at stage 3, faint by day and strong at night (you can see from across the map how deep it is, and
 * so can the Murmur); the gauge's three lamps, lit one per stage; the floodlit wheels at night. A stub (the build menu,
 * a site's ghost) is drawn whole, its wheels still and its shaft dark.
 */
/** Where the Deep Core's parts are on screen, in tiles from its square's middle (tools/install_deepcore.py prints them). */
const DEEP_MARKS = { shaft: [-0.235, -0.24], wheelL: [-0.524, -1.501], wheelR: [-0.011, -1.501], beacon: [-0.264, -1.627], g1: [0.775, 0.72], g2: [0.779, 0.683], g3: [0.782, 0.644] };
const DEEP_WHEEL = new Map(); // (each Core's wheel frame where it stopped: looks only)
function drawDeep(ctx, cx, cy, s, owner, b) {
  const art = artFor('deepcore', owner);
  if (!art) { drawMegaPlain(ctx, 'deepcore', cx, cy, s, owner, b); return; }
  drawMegaArt(ctx, art, cx, cy, s, b);
  megaNight(ctx, art, cx, cy, s, owner, b);
  const live = !!(b && b.id && b.built);
  let f = 0;
  if (live) {
    if (DEEP_WHEEL.size > 64) DEEP_WHEEL.clear();
    f = b.working ? Math.floor(R.time * 8) % 8 : DEEP_WHEEL.get(b.id) || 0;
    DEEP_WHEEL.set(b.id, f);
  }
  const w = ART['deepcore-work-' + f];
  if (w) drawMegaArt(ctx, w, cx, cy, s, b); // (knocked out or offline: its wheels unlit too, as the rest of it)
  if (live) deepLights(ctx, b, cx, cy, s);
}
/** How strongly the Deep Core's shaft glows at stage st now (0 at bedrock): faint by day, full at night. */
function deepGlow(st) {
  if (st < 2) return 0;
  const night = TOD.active ? Math.min(1, TOD.state.lights || 0) : 0;
  return (st >= 3 ? 1 : 0.55) * (0.3 + 0.7 * night);
}
function deepLights(ctx, b, cx, cy, s) {
  if (R.inMap) return;
  const st = b.dcStage || 1, M = DEEP_MARKS, P = (k) => [cx + M[k][0] * s, cy + M[k][1] * s];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // the shaft: a violet pool in its mouth and a column of light rising out of it, pulsing slowly (faster at stage 3)
  const k = deepGlow(st) * (gfx().fx < 1 ? 1 : 0.85 + 0.15 * Math.sin(R.time * (st >= 3 ? 2.2 : 1.1) + b.id));
  if (k > 0.01) {
    const [x, y] = P('shaft'), r = s * (st >= 3 ? 0.42 : 0.32);
    let g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(214,170,255,${0.9 * k})`); g.addColorStop(0.35, `rgba(160,96,255,${0.55 * k})`); g.addColorStop(1, 'rgba(110,50,220,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    const h = s * (st >= 3 ? 2.2 : 1.5), cw = s * (st >= 3 ? 0.2 : 0.14);
    g = ctx.createLinearGradient(x, y, x, y - h);
    g.addColorStop(0, `rgba(176,120,255,${0.5 * k})`); g.addColorStop(0.5, `rgba(140,80,255,${0.18 * k})`); g.addColorStop(1, 'rgba(120,60,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - cw, y); ctx.lineTo(x - cw * 0.5, y - h); ctx.lineTo(x + cw * 0.5, y - h); ctx.lineTo(x + cw, y); ctx.closePath(); ctx.fill();
  }
  // the gauge: a lamp lit for each stage reached (the next one blinking while it works toward it)
  for (let n = 1; n <= 3; n++) {
    const [x, y] = P('g' + n), on = n <= st ? 1 : n === st + 1 && b.working ? (Math.sin(R.time * 5) > 0.6 ? 0.35 : 0) : 0;
    if (!on) continue;
    const r = Math.max(1, s * 0.03), g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g.addColorStop(0, `rgba(230,200,255,${on})`); g.addColorStop(0.3, `rgba(170,110,255,${0.8 * on})`); g.addColorStop(1, 'rgba(140,80,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  // the floodlit wheels at night (dark while the Murmur cut it, or in a blackout)
  const lit = TOD.active ? Math.max(0, Math.min(1, ((TOD.state.lights || 0) - 0.2) / 0.5)) : 0;
  if (lit > 0.01 && !nightDark(b)) for (const m of ['wheelL', 'wheelR']) {
    const [x, y] = P(m), r = s * 0.75, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(240,244,255,${0.22 * lit})`); g.addColorStop(1, 'rgba(240,244,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/*
 * The Great Uplink (the owner's look A, the Dish Array): its pad (gup@T, battle-damaged below 30%: gup-down@T), and in
 * code (drawGupSignals) its signal: red lights blinking round the dish's rim at night; while it transmits, a glow in its
 * owner's colour swelling in the bowl with each pulse (GUP.pulse s), a pale beam rising straight up the screen from the
 * feed horn with a bright band climbing it each pulse, and a ring spreading over the ground (the ping every colony sees,
 * the minimap's too: renderMinimap). Jammed, the beam and the glow flicker and break up, tinged red; without power they
 * die down to a slow red blink.
 */
/** Where the dish's parts are on screen, in tiles from its square's middle (tools/install_gup.py prints them). */
const GUP_MARKS = { feed: [0, -0.664], dish: [0, -0.458], rim: [0, -1.268], rimL: [-0.989, -0.66], rimR: [0.989, -0.66], rimS: [0, 0.016] };
function drawGup(ctx, cx, cy, s, owner, b) {
  const weak = !!(b && b.built && b.armor < BDEFS.gup.armor * 0.3);
  const art = (weak && artFor('gup-down', owner)) || artFor('gup', owner);
  if (art) { drawMegaArt(ctx, art, cx, cy, s, b); megaNight(ctx, art, cx, cy, s, owner, b); return; }
  drawMegaPlain(ctx, 'gup', cx, cy, s, owner, b);
}

/** Where mark k (GUP_MARKS) of Great Uplink b is on the screen. */
function gupAt(b, k, ox, oy, z) { const c = bCentre(b), m = GUP_MARKS[k]; return { x: ox + (c.x + m[0]) * z, y: oy + (c.y + m[1]) * z }; }

/** How far into its pulse a transmission is (0..1), on the game's clock, as the sound has it (see js/audio.js). */
function gupPhase() { return ((S.time % GUP.pulse) + GUP.pulse) % GUP.pulse / GUP.pulse; }

/** Every Great Uplink's signal on the screen (see drawGup). */
function drawGupSignals(ctx, ox, oy, z) {
  const night = TOD.active ? TOD.state.lights || 0 : 0;
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].gup) continue;
    const c = bCentre(b), X = ox + c.x * z, Y = oy + c.y * z;
    if (X < -z * 8 || X > R.w + z * 8 || Y < -z * 4 || Y - z * 20 > R.h + z * 4) continue;
    const col = PLAYER_COLORS[b.owner] || '#ffffff', weak = b.armor < BDEFS.gup.armor * 0.3;
    ctx.save();
    // Red lights round the rim, blinking in turn (bright by night; out with its power cut, shorted or blacked out).
    if (night > 0.15 && !weak && !nightDark(b)) {
      ctx.globalCompositeOperation = 'lighter';
      const pts = ['rim', 'rimR', 'rimS', 'rimL'];
      for (let k = 0; k < 4; k++) {
        if ((Math.floor(R.time * 1.4) + k) % 2) continue;
        const p = gupAt(b, pts[k], ox, oy, z);
        ctx.fillStyle = `rgba(255,60,40,${0.5 * night})`; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, z * 0.18), 0, Math.PI * 2); ctx.fill();
      }
    }
    if (b.gOn) {
      const ph = gupPhase(), env = Math.pow(1 - ph, 3), feed = gupAt(b, 'feed', ox, oy, z), dish = gupAt(b, 'dish', ox, oy, z);
      const jam = !!b.gJam, dead = !jam && !b.gPow;
      // (jammed: an uneven flicker, stepped a dozen times a second; no power: a slow red blink)
      const fl = jam ? (hash2(b.id, Math.floor(R.time * 12), 641) < 0.45 ? 0.15 : 0.6 + 0.4 * hash2(b.id, Math.floor(R.time * 12), 643)) : dead ? 0.25 * ((R.time % 1.6) < 0.4 ? 1 : 0) : 1;
      const tint = jam || dead ? '#ff4030' : col;
      ctx.globalCompositeOperation = 'lighter';
      // The bowl's glow, swelling with each pulse.
      const gr = z * 1.7, gg = ctx.createRadialGradient(dish.x, dish.y, 0, dish.x, dish.y, gr);
      gg.addColorStop(0, hexA(tint, (0.25 + 0.45 * env) * fl)); gg.addColorStop(0.6, hexA(tint, (0.1 + 0.2 * env) * fl)); gg.addColorStop(1, hexA(tint, 0));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(dish.x, dish.y, gr, gr * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      if (!dead) {
        // The beam: a pale column rising up the screen from the feed horn, a bright band climbing it each pulse.
        const H = Math.max(z * 10, Math.min(z * 18, (R.h || 900) * 0.7)), w0 = z * 0.38;
        const g = ctx.createLinearGradient(0, feed.y, 0, feed.y - H);
        g.addColorStop(0, hexA(tint, (0.35 + 0.25 * night) * fl)); g.addColorStop(0.6, hexA(tint, (0.12 + 0.1 * night) * fl)); g.addColorStop(1, hexA(tint, 0));
        ctx.fillStyle = g;
        const jx = jam ? (hash2(b.id, Math.floor(R.time * 12), 647) - 0.5) * z * 0.3 : 0;
        ctx.beginPath(); ctx.moveTo(feed.x - w0, feed.y); ctx.lineTo(feed.x - w0 * 0.4 + jx, feed.y - H); ctx.lineTo(feed.x + w0 * 0.4 + jx, feed.y - H); ctx.lineTo(feed.x + w0, feed.y); ctx.closePath(); ctx.fill();
        const gc = ctx.createLinearGradient(0, feed.y, 0, feed.y - H);
        gc.addColorStop(0, `rgba(255,255,255,${0.8 * fl})`); gc.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = gc; ctx.lineWidth = Math.max(1.2, z * 0.06);
        ctx.beginPath(); ctx.moveTo(feed.x, feed.y); ctx.lineTo(feed.x + jx, feed.y - H); ctx.stroke();
        // the pulse climbing it (jammed: broken into pieces)
        for (let q = 0; q < (jam ? 3 : 1); q++) {
          const h = jam ? hash2(b.id + q, Math.floor(R.time * 8), 653) : ph, y = feed.y - H * h, a = (jam ? 0.6 : 0.9) * (1 - h) * fl;
          const bg = ctx.createRadialGradient(feed.x, y, 0, feed.x, y, z * 0.9);
          bg.addColorStop(0, `rgba(255,255,255,${a})`); bg.addColorStop(0.4, hexA(tint, a * 0.6)); bg.addColorStop(1, hexA(tint, 0));
          ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(feed.x, y, z * 0.9, z * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        }
        // The ping: a ring spreading over the ground from the dish with each pulse.
        if (!jam) {
          const r = z * (1.6 + ph * 6);
          ctx.strokeStyle = hexA(col, 0.55 * (1 - ph)); ctx.lineWidth = Math.max(1.5, z * 0.1);
          ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.8, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
}

/** How tall a Lift's cable is drawn (px up the screen from its collar), at zoom z. */
function liftBeamH(z) { return Math.max(z * 9, Math.min(z * 16, (R.h || 900) * 0.6)); }
/** Where Lift b's cable's foot is on the screen (LIFT_MARKS.foot: tools/install_lift.py prints it). */
const LIFT_MARKS = { foot: [0, -0.642], dock: [0, -0.266] };
function liftFoot(b, ox, oy, z) { const c = bCentre(b); return { x: ox + (c.x + LIFT_MARKS.foot[0]) * z, y: oy + (c.y + LIFT_MARKS.foot[1]) * z }; }

/** Every Lift's cable on the screen, over the buildings and robots (see drawLift), and the cables coming down. */
function drawLiftCables(ctx, ox, oy, z) {
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].lift) continue;
    const f = liftFoot(b, ox, oy, z), H = liftBeamH(z);
    if (f.x < -z * 2 || f.x > R.w + z * 2 || f.y < -z || f.y - H > R.h + z) continue;
    const weak = b.armor < BDEFS.lift.armor * LIFT.weak;
    drawLiftBeam(ctx, f.x, f.y, H, z, b.owner, weak ? 0.12 + 0.1 * Math.sin(R.time * 1.7) : 0, b);
  }
  for (const f of S.liftFalls || []) drawLiftFalling(ctx, ox, oy, z, f);
}

/**
 * A Lift's cable from (x, y) up H px: its column of light and core line, the warning lights and climbers. `sway` bends it
 * (a weak or falling cable: the fraction of a tile its top swings). `b`: the Lift (its climber); null for a falling one.
 */
function drawLiftBeam(ctx, x, y, H, z, owner, sway, b) {
  const night = TOD.active && !nightDark(b) ? TOD.state.lights || 0 : 0, col = PLAYER_COLORS[owner] || '#ffffff';
  const top = (h) => x + Math.sin(R.time * 1.3) * sway * z * 3 * h * h; // (the cable's x at height fraction h)
  const out = !!b && megaOut(b); // (knocked out or offline: the cable stands unlit, its warning lights out)
  ctx.save();
  if (out) ctx.globalAlpha *= 0.3;
  // The soft column of light round it: its owner's colour, brighter at night, fading out up the screen.
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, y, 0, y - H);
  g.addColorStop(0, hexA(col, 0.22 + 0.25 * night)); g.addColorStop(0.5, hexA(col, 0.08 + 0.12 * night)); g.addColorStop(1, hexA(col, 0));
  ctx.fillStyle = g;
  const w0 = z * 0.42;
  ctx.beginPath(); ctx.moveTo(x - w0, y); ctx.lineTo(top(1) - w0 * 0.35, y - H); ctx.lineTo(top(1) + w0 * 0.35, y - H); ctx.lineTo(x + w0, y); ctx.closePath(); ctx.fill();
  // The cable: a bright core, white, going faint as it goes up.
  const gc = ctx.createLinearGradient(0, y, 0, y - H);
  gc.addColorStop(0, `rgba(255,255,255,${0.85 + 0.15 * night})`); gc.addColorStop(0.7, `rgba(235,245,255,${0.35 + 0.3 * night})`); gc.addColorStop(1, 'rgba(235,245,255,0)');
  ctx.strokeStyle = gc; ctx.lineWidth = Math.max(1.5, z * 0.07); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  for (let k = 1; k <= 8; k++) ctx.lineTo(top(k / 8), y - H * k / 8);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  // Red warning lights stepping up it, blinking in turn (bright by night).
  for (let k = 1; k <= (out ? 0 : 6); k++) {
    const h = k / 7, on = (Math.floor(R.time * 1.5) + k) % 3 === 0 ? 1 : 0.35;
    const a = (0.35 + 0.65 * night) * on * (1 - h * 0.6), r = Math.max(1.4, z * 0.07 * (1 - h * 0.5));
    ctx.fillStyle = `rgba(255,60,50,${a})`; ctx.beginPath(); ctx.arc(top(h), y - H * h, r, 0, Math.PI * 2); ctx.fill();
    if (night > 0.2 && on > 0.5) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,70,50,${0.25 * night})`; ctx.beginPath(); ctx.arc(top(h), y - H * h, r * 3, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  }
  // Climber pods riding it (the higher, the smaller): two going about their business, and the climber with a drop or a load.
  if (b) {
    for (let k = 0; k < 2; k++) { const h = 0.25 + ((R.time * 0.018 + k * 0.5 + (b.id % 7) * 0.13) % 1) * 0.7; drawLiftPod(ctx, top(h), y - H * h, z * 0.3 * (1 - h * 0.75), night, 0.55 * (1 - h)); }
    if (b.lfMove && b.lfPaid) {
      const f = Math.min(1, (b.lfT || 0) / LIFT.climb), h = b.lfMove === 1 ? 1 - f : f;
      drawLiftPod(ctx, top(h), y - H * h * 0.95, z * 0.55 * (1 - h * 0.8), night, 1, b.lfMove === 1 ? col : null);
    } else if (b.lfMove) drawLiftPod(ctx, top(b.lfMove === 1 ? 0.95 : 0), y - H * (b.lfMove === 1 ? 0.9 : 0), z * 0.5 * (b.lfMove === 1 ? 0.25 : 1), night, 0.8);
  }
  ctx.restore();
}

/** A climber pod at (x, y), s px tall: a capsule with a band of windows (amber at night), `tint` its owner's stripe when it carries a drop. */
function drawLiftPod(ctx, x, y, s, night, a, tint) {
  if (s < 1.2 || a <= 0.02) return;
  ctx.globalAlpha *= a;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(ctx, x - s * 0.42 + 1, y - s * 0.5 + 1, s * 0.84, s, s * 0.22); ctx.fill();
  ctx.fillStyle = '#d9dde2'; roundRect(ctx, x - s * 0.42, y - s * 0.5, s * 0.84, s, s * 0.22); ctx.fill();
  ctx.fillStyle = '#7d858e'; ctx.fillRect(x - s * 0.42, y + s * 0.18, s * 0.84, s * 0.12);
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(x - s * 0.42, y - s * 0.38, s * 0.84, s * 0.08); }
  ctx.fillStyle = night > 0.2 ? `rgba(255,190,90,${0.6 + 0.4 * night})` : '#3c4a58';
  ctx.fillRect(x - s * 0.3, y - s * 0.22, s * 0.6, s * 0.22);
  if (night > 0.3) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,180,80,${0.3 * night})`; ctx.beginPath(); ctx.arc(x, y - s * 0.1, s * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  ctx.globalAlpha /= a;
}

/** A colour from '#rrggbb' at alpha a. */
function hexA(hex, a) { const n = parseInt(String(hex).slice(1, 7), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

/** The screen points of the fall line of a Lift with its corner at (i, j), falling d: its start (beside the pad) and its end. */
function liftLineEnds(i, j, d, ox, oy, z) {
  const L = liftLineTiles(i, j, d), [dx, dy] = LIFT_DIRS[liftDirOf(d)], cx = i + 1.5, cy = j + 1.5, n = L.length + 1.5;
  const k0 = 1.5;
  return { x0: ox + (cx + dx * k0) * z, y0: oy + (cy + dy * k0) * z, x1: ox + (cx + dx * n) * z, y1: oy + (cy + dy * n) * z, tiles: L };
}

/**
 * Every Lift's shadow on the ground, along its fall line (a site's too); flashing red while it's weak for whoever has land
 * or robots on it; a falling cable's line flashing red while it creaks; and the sparks on a cable just fallen.
 */
function drawLiftLines(ctx, ox, oy, z) {
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type].lift) continue;
    const weak = b.built && b.armor < BDEFS.lift.armor * LIFT.weak;
    const E = liftLineEnds(b.x, b.y, b.lfDir || 0, ox, oy, z);
    const mine = weak && (b.owner === ME || E.tiles.some((t) => t >= 0 && S.owner[t] === ME) || S.bots.some((u) => !u.dead && u.owner === ME && E.tiles.includes(tIdx(Math.floor(u.x), Math.floor(u.y)))));
    drawLiftShadow(ctx, E, z, b.built ? 0.2 : 0.12, mine ? 0.45 + 0.4 * Math.sin(R.time * 7) : 0);
  }
  for (const f of S.liftFalls || []) {
    if (f.t >= LIFT.creak) continue;
    const E = liftLineEnds(f.ax, f.ay, f.d, ox, oy, z);
    drawLiftShadow(ctx, E, z, 0.2, 0.5 + 0.45 * Math.sin(R.time * 10));
  }
  // A cable just fallen: sparks scattered along it for a minute (the Murmur's violet glimmer where they feed on it by night).
  const night = TOD.active ? TOD.state.lights || 0 : 0;
  for (const s of S.scrap || []) {
    if (!s.cb) continue;
    const age = S.time - (s.ft || 0), x = ox + s.x * z, y = oy + s.y * z;
    if (x < -z || y < -z || x > R.w + z || y > R.h + z) continue;
    if (age < LIFT.sparks) {
      const k = 1 - age / LIFT.sparks;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let q = 0; q < 2; q++) {
        const h = hash2(s.id, Math.floor(R.time * 6) + q * 13, 557);
        if (h > 0.55 * k + 0.2) continue;
        const px = x + (hash2(s.id, q, Math.floor(R.time * 6)) - 0.5) * z * 0.8, py = y + (hash2(q, s.id, Math.floor(R.time * 6)) - 0.5) * z * 0.5;
        ctx.fillStyle = `rgba(255,${190 + 60 * h | 0},120,${0.6 * k + 0.3 * night})`; ctx.beginPath(); ctx.arc(px, py, Math.max(1.2, z * 0.05), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (night > 0.3 && S.wildlife && hash2(s.id, Math.floor(R.time * 0.5), 559) < 0.12) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(164,108,255,${0.35 * night})`;
      ctx.beginPath(); ctx.arc(x, y, z * 0.28, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
}

/** A fall line's shadow on the ground (E: liftLineEnds): dark, soft, `a` strong; `red` > 0 flashing red over it. */
function drawLiftShadow(ctx, E, z, a, red) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(10,12,18,${a})`; ctx.lineWidth = z * 0.34;
  ctx.beginPath(); ctx.moveTo(E.x0, E.y0); ctx.lineTo(E.x1, E.y1); ctx.stroke();
  ctx.strokeStyle = `rgba(10,12,18,${a * 1.4})`; ctx.lineWidth = Math.max(1, z * 0.08);
  ctx.beginPath(); ctx.moveTo(E.x0, E.y0); ctx.lineTo(E.x1, E.y1); ctx.stroke();
  if (red > 0) {
    ctx.strokeStyle = `rgba(255,60,60,${Math.max(0, red)})`; ctx.lineWidth = z * 0.28; ctx.setLineDash([z * 0.5, z * 0.3]); ctx.lineDashOffset = -R.time * z * 2;
    ctx.beginPath(); ctx.moveTo(E.x0, E.y0); ctx.lineTo(E.x1, E.y1); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}

/** A Lift's fall line picked out (selected, or the ghost while placing: `ok` green, else red): the line, its tiles and its end. */
function drawLiftLine(ctx, ox, oy, z, i, j, d, ok) {
  const E = liftLineEnds(i, j, d, ox, oy, z), col = ok ? '157,255,184' : '255,107,107';
  ctx.save();
  ctx.fillStyle = `rgba(${col},0.10)`;
  for (const t of E.tiles) if (t >= 0) ctx.fillRect(ox + (t % S.W) * z + 1, oy + ((t / S.W) | 0) * z + 1, z - 2, z - 2);
  ctx.strokeStyle = `rgba(${col},0.85)`; ctx.lineWidth = 2; ctx.setLineDash([z * 0.35, z * 0.2]); ctx.lineDashOffset = -R.time * z * 0.8;
  ctx.beginPath(); ctx.moveTo(E.x0, E.y0); ctx.lineTo(E.x1, E.y1); ctx.stroke(); ctx.setLineDash([]);
  // its end: a small cross where the cable's top would land
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(E.x1 - z * 0.25, E.y1 - z * 0.25); ctx.lineTo(E.x1 + z * 0.25, E.y1 + z * 0.25); ctx.moveTo(E.x1 + z * 0.25, E.y1 - z * 0.25); ctx.lineTo(E.x1 - z * 0.25, E.y1 + z * 0.25); ctx.stroke();
  ctx.restore();
}

/**
 * A Lift's cable coming down (fall f): while it creaks (LIFT.creak s) the cable stands over the gone anchor, swaying
 * harder and harder; then it comes down from the anchor out: the part still falling hangs from where it has landed up to
 * its top, which drops as the line fills, dust where it strikes.
 */
function drawLiftFalling(ctx, ox, oy, z, f) {
  const cx = ox + (f.ax + 1.5) * z, cy = oy + (f.ay + 1.5 + LIFT_MARKS.foot[1]) * z, H = liftBeamH(z);
  if (f.t < LIFT.creak) { drawLiftBeam(ctx, cx, cy, H, z, f.o, 0.15 + 0.35 * (f.t / LIFT.creak), null); return; }
  const [dx, dy] = LIFT_DIRS[f.d], n = f.n + 1.5, done = Math.min(1, (f.t - LIFT.creak) * f.sp / f.n);
  const fx = ox + (f.ax + 1.5 + dx * (1.5 + (n - 1.5) * done)) * z, fy = oy + (f.ay + 1.5 + dy * (1.5 + (n - 1.5) * done)) * z;
  // (the part still in the air: from where it strikes, bowed up and over toward where its top will land, lower and
  // shorter as it comes down; its shadow on the ground under it)
  const rest = (n - 1.5) * (1 - done), h = Math.min(H * 0.35, rest * z * 0.4), tx = fx + dx * rest * z * 0.5, ty = fy + dy * rest * z * 0.5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(10,12,18,0.25)'; ctx.lineWidth = Math.max(3, z * 0.22);
  ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke();
  for (const [col, w] of [['rgba(30,34,40,0.9)', Math.max(3, z * 0.16)], ['rgba(232,238,245,0.95)', Math.max(1.5, z * 0.07)]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + (tx - fx) * 0.25, fy + (ty - fy) * 0.25 - h * 0.9, tx, ty - h); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(255,220,160,0.5)'; ctx.beginPath(); ctx.arc(fx, fy, z * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/**
 * A tile of fallen cable (scrap s, s.cb; baked into the ground, clipped to the tile it's painted in): the braided cable
 * lying along its line through the tile and on into the next, its climber track's plates torn off beside it.
 */
function drawCableWreck(ctx, s) {
  const [dx, dy] = LIFT_DIRS[liftDirOf(s.d)], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, x = s.x * TP, y = s.y * TP, L = TP * 0.85;
  const h = (k) => hash2(s.id % 4096, k, 913), cut = s.cut && s.n < 1;
  ctx.save();
  if (cut) ctx.globalAlpha = 0.45;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(20,14,10,0.45)'; ctx.lineWidth = TP * 0.36;
  ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L); ctx.lineTo(x + ux * L, y + uy * L); ctx.stroke();
  ctx.strokeStyle = '#2b2f35'; ctx.lineWidth = TP * 0.17;
  ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L + TP * 0.02); ctx.lineTo(x + ux * L, y + uy * L + TP * 0.02); ctx.stroke();
  ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = TP * 0.05;
  ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L - TP * 0.03); ctx.lineTo(x + ux * L, y + uy * L - TP * 0.03); ctx.stroke();
  // the braid: short bright strokes across it
  ctx.strokeStyle = 'rgba(200,210,220,0.55)'; ctx.lineWidth = Math.max(1, TP * 0.02);
  for (let k = -4; k <= 4; k++) { const px = x + ux * k * TP * 0.2, py = y + uy * k * TP * 0.2; ctx.beginPath(); ctx.moveTo(px - uy * TP * 0.07 - ux * TP * 0.04, py + ux * TP * 0.07 - uy * TP * 0.04); ctx.lineTo(px + uy * TP * 0.07 + ux * TP * 0.04, py - ux * TP * 0.07 + uy * TP * 0.04); ctx.stroke(); }
  // a torn plate of the climber track off to one side
  if (h(1) < 0.6) {
    const side = h(2) < 0.5 ? -1 : 1, px = x - uy * side * TP * 0.28 + ux * (h(3) - 0.5) * TP * 0.4, py = y + ux * side * TP * 0.28 + uy * (h(3) - 0.5) * TP * 0.4;
    ctx.save(); ctx.translate(px, py); ctx.rotate(h(4) * Math.PI);
    ctx.fillStyle = '#4b5057'; ctx.fillRect(-TP * 0.1, -TP * 0.05, TP * 0.2, TP * 0.1);
    ctx.fillStyle = PLAYER_COLORS[s.o] || '#9aa2ab'; ctx.fillRect(-TP * 0.1, -TP * 0.05, TP * 0.2, TP * 0.025);
    ctx.restore();
  }
  ctx.restore();
}

/** A Lance or a Shield Dome before its art has loaded (or with none): a plain pit and barrel, a plain emitter. */
function drawMegaPlain(ctx, type, cx, cy, s, owner, b) {
  const F = BDEFS[type].foot, w = F * s * 0.92, color = PLAYER_COLORS[owner];
  ctx.fillStyle = 'rgba(20,14,10,0.3)'; roundRect(ctx, cx - w / 2 + s * 0.08, cy - w / 2 + s * 0.12, w, w, s * 0.2); ctx.fill();
  ctx.fillStyle = THEME.hull; roundRect(ctx, cx - w / 2, cy - w / 2, w, w, s * 0.2); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.stroke();
  if (type === 'city') { // (four blocks round a square, the clock in the middle)
    const h = w / 2, t = w * 0.13;
    ctx.fillStyle = THEME.hullHi;
    for (const [x, y, ww, hh] of [[-h, -h, w, t * 1.2], [-h, -h + t * 1.6, t, w - t * 3.4], [h - t, -h + t * 1.6, t, w - t * 3.4], [-h, h - t, w, t]]) { ctx.fillRect(cx + x, cy + y - s * 0.15, ww, hh); }
    ctx.fillStyle = '#ffd58a'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'gup') { // (a big white dish, tilted to the sky)
    ctx.fillStyle = '#eef0f2'; ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.35, s * 1.2, s * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, s * 0.06); ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.35, s * 1.0, s * 0.74, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#41464c'; ctx.beginPath(); ctx.arc(cx, cy - s * 0.35, s * 0.15, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'atmos') { // (a cooling-tower shell, wider at the foot, its throat dark)
    ctx.fillStyle = '#cfcac0'; ctx.beginPath(); ctx.moveTo(cx - s * 1.3, cy + s * 0.9); ctx.quadraticCurveTo(cx - s * 0.7, cy - s * 0.6, cx - s * 0.95, cy - s * 2.0); ctx.lineTo(cx + s * 0.95, cy - s * 2.0); ctx.quadraticCurveTo(cx + s * 0.7, cy - s * 0.6, cx + s * 1.3, cy + s * 0.9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a3f46'; ctx.beginPath(); ctx.ellipse(cx, cy - s * 2.0, s * 0.95, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3aa8d8'; ctx.lineWidth = Math.max(1.5, s * 0.08); ctx.beginPath(); ctx.moveTo(cx - s * 0.72, cy - s * 0.7); ctx.lineTo(cx + s * 0.72, cy - s * 0.7); ctx.stroke();
  } else if (type === 'deepcore') { // (a red winding tower over a dark shaft, two wheels at its top)
    ctx.fillStyle = '#16121c'; ctx.fillRect(cx - s * 0.35, cy - s * 0.25, s * 0.7, s * 0.5);
    ctx.strokeStyle = '#a8342a'; ctx.lineWidth = Math.max(1.5, s * 0.1);
    ctx.beginPath(); ctx.moveTo(cx - s * 0.5, cy + s * 0.2); ctx.lineTo(cx - s * 0.3, cy - s * 1.6); ctx.lineTo(cx + s * 0.3, cy - s * 1.6); ctx.lineTo(cx + s * 0.5, cy + s * 0.2); ctx.stroke();
    for (const dx of [-0.32, 0.32]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy - s * 1.7, s * 0.28, 0, Math.PI * 2); ctx.stroke(); }
  } else if (type === 'lift') { // (an eight-sided collar where the cable is clamped)
    ctx.fillStyle = THEME.hullHi; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2; ctx.lineTo(cx + Math.cos(a) * s * 0.7, cy + Math.sin(a) * s * 0.7); } ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8eef5'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'lance') {
    ctx.fillStyle = THEME.hullHi; ctx.beginPath(); ctx.arc(cx, cy, s * 0.95, 0, Math.PI * 2); ctx.fill();
    const a = b ? b.aim || 0 : 0;
    ctx.strokeStyle = '#3c4146'; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.32;
    ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * s * 0.4, cy - Math.sin(a) * s * 0.4); ctx.lineTo(cx + Math.cos(a) * s * 2.3, cy + Math.sin(a) * s * 2.3 - s * 0.6); ctx.stroke();
  } else {
    ctx.fillStyle = '#4fb4f0'; ctx.beginPath(); ctx.arc(cx, cy - s * 0.3, s * 0.35, 0, Math.PI * 2); ctx.fill();
  }
}

function drawMassDriverLamps(ctx, b, cx, cy, z) {
  const A = MD_ART[mdDir(b)], P = (q) => [cx + q[0] * z, cy + q[1] * z];
  const dark = TOD.active ? TOD.state.lights : 0, BLUE = 'rgba(191,227,255,A)';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const charging = b.mdFire && b.mdFire > S.time, since = S.time - (b.mdShot ?? -99);
  if (charging) {
    // the coils fire in sequence, breech to muzzle, faster and brighter as the charge builds; arcs crackle between them
    const p = clamp(1 - (b.mdFire - S.time) / MASSDRIVER.charge, 0, 1), NC = A.c.length, lit = Math.min(NC, Math.floor(p * (NC + 2))), run = (R.time * (6 + 16 * p)) % NC;
    for (let k = 0; k < NC; k++) {
      const [x, y] = P(A.c[k]), on = k < lit ? 0.45 + 0.4 * p : 0, chase = Math.max(0, 1 - Math.abs(run - k) * 0.8) * (0.4 + 0.6 * p);
      mdGlow(ctx, x, y, z * (0.11 + 0.07 * p), BLUE, Math.min(0.75, 0.6 * (on + chase)));
    }
    const [bx, by] = P(A.b), [tx, ty] = P(A.c[Math.max(0, lit - 1)]);
    if (lit > 0) for (let n = 0; n < 1 + Math.floor(p * 2); n++) mdBolt(ctx, bx, by - z * 0.04, tx, ty - z * 0.04, Math.max(1, z * 0.01), 6 + lit, z * 0.07, 'rgba(120,195,255,1)');
    for (let k = 1; k < lit; k++) if (Math.random() < 0.5) { const [x0, y0] = P(A.c[k - 1]), [x1, y1] = P(A.c[k]); mdBolt(ctx, x0, y0 - z * 0.09, x1, y1 - z * 0.09, Math.max(1, z * 0.008), 3, z * 0.06, 'rgba(120,195,255,1)'); }
    // a ray of light along the whole rail, breech to muzzle, gathering as it charges
    const [mx, my] = P(A.m), g = ctx.createLinearGradient(bx, by, mx, my);
    g.addColorStop(0, `rgba(150,210,255,${0.35 * p})`); g.addColorStop(1, `rgba(150,210,255,${0.12 * p})`);
    ctx.strokeStyle = g; ctx.lineWidth = Math.max(1.5, z * 0.035 * p); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(mx, my); ctx.stroke();
  }
  if (since < 0.5) {
    // the shot: every coil blazes and dies away, a flash at the muzzle, a ray up the rail
    const f = 1 - since / 0.5, [mx, my] = P(A.m), [bx, by] = P(A.b);
    for (let k = 0; k < A.c.length; k++) { const [x, y] = P(A.c[k]); mdGlow(ctx, x, y, z * 0.18, BLUE, f * 0.6); }
    mdGlow(ctx, mx, my, z * (0.35 + 0.5 * (1 - f)), BLUE, f * 0.85);
    ctx.strokeStyle = `rgba(200,232,255,${0.6 * f})`; ctx.lineWidth = Math.max(1.5, z * 0.05 * f);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(mx, my); ctx.stroke();
  } else if (S.time - (b.mdCaught ?? -99) < 0.6) {
    // a canister from the Driver it is paired with: caught at the muzzle, the coils braking it down the rail
    const f = 1 - (S.time - b.mdCaught) / 0.6, [mx, my] = P(A.m);
    mdGlow(ctx, mx, my, z * 0.4, BLUE, f * 0.7);
    for (let k = A.c.length - 1; k >= 0; k -= 2) { const [x, y] = P(A.c[k]); mdGlow(ctx, x, y, z * 0.12, BLUE, f * 0.4 * (k / A.c.length)); }
  } else if (!charging && dark > 0.3 && buildingNightOn(b)) {
    // after dark the coils glow faintly between shots
    for (let k = 0; k < A.c.length; k += 2) { const [x, y] = P(A.c[k]); mdGlow(ctx, x, y, z * 0.12, BLUE, 0.18 * dark); }
  }
  ctx.restore();
}

function drawStructureMarkers(ctx, b, x, y, s) {
  const night = TOD.active ? TOD.state.lights : 0;
  if (night <= 0.02) return;
  let points, color, intensity = 0.55;
  switch (b.type) {
    case 'mdriver': points = [MD_ART[mdDir(b)].b]; color = '#8ecfff'; break;
    case 'catcher':
      points = [[-0.25, MD_ART.cradle[1]], [0.25, MD_ART.cradle[1]]];
      color = '#7adfff'; intensity = mdArmsIn(b) ? 0.95 : 0.60; break;
    case 'lance': points = [[-0.60, 0.72], [0.60, 0.72]]; color = b.lOn ? '#ffd39c' : '#ffc17a'; break;
    case 'sunder': points = [[-1.24, -0.32], [1.24, -0.32]]; color = b.sOn ? '#ffc070' : '#ffb347'; break;
    case 'dome':
      points = [[-0.37, 0.18], [0.37, 0.18]]; color = b.dUp ? '#8ee6ff' : '#d5a27a'; break;
    default: return;
  }
  for (const [dx, dy] of points) fxGlow(ctx, x + dx * s, y + dy * s, s * 0.13, color, night * intensity);
}

function drawMassDrivers(ctx, ox, oy, z, inView) {
  const ui = typeof UI !== 'undefined' ? UI : {}, BLUE = 'rgba(191,227,255,A)';
  ctx.save();
  // the aiming preview: the Driver's reach (12 to 50 tiles), its Catchers and other Drivers ringed, an arc to the one under the pointer
  const aimB = R.mode === 'mdaim' ? getE(ui.mdAim) : null, selB = getE(R.selected);
  const showLine = (b) => b && !b.dead && BDEFS[b.type] && BDEFS[b.type].mdriver;
  if (showLine(aimB)) {
    const b = aimB, bc = bCentre(b), cx = ox + bc.x * z, cy = oy + bc.y * z, col = PLAYER_COLORS[b.owner] || '#fff';
    ctx.fillStyle = 'rgba(191,227,255,0.07)';
    ctx.beginPath(); ctx.arc(cx, cy, MASSDRIVER.max * z, 0, Math.PI * 2); ctx.arc(cx, cy, MASSDRIVER.min * z, 0, Math.PI * 2, true); ctx.fill();
    ctx.strokeStyle = 'rgba(191,227,255,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([z * 0.4, z * 0.3]);
    for (const r of [MASSDRIVER.min, MASSDRIVER.max]) { ctx.beginPath(); ctx.arc(cx, cy, r * z, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]);
    for (const c of S.buildings) {
      if (c.dead || c === b || c.owner !== b.owner || !mdEnd(c)) continue;
      const ok = !mdAimWhy(b.owner, b, c);
      ctx.strokeStyle = ok ? col : 'rgba(255,107,107,0.7)'; ctx.lineWidth = Math.max(2, z * 0.05);
      ctx.beginPath(); ctx.arc(ox + (c.x + 0.5) * z, oy + (c.y + 0.5) * z, z * 0.7, 0, Math.PI * 2); ctx.stroke();
    }
    const h = R.aimHover;
    if (h) {
      const c = getE(S.bAt[tIdx(h.i, h.j)]), ok = ui.mdKit ? !mdKitWhy(b.owner, b, h.i, h.j) : !!c && mdEnd(c) && !mdAimWhy(b.owner, b, c); // (a Catcher kit: open ground)
      mdArc(ctx, b, h.i + 0.5, h.j + 0.5, ox, oy, z, ok ? col : '#ff6b6b');
    }
  } else if (showLine(selB) && mdTarget(selB)) { const c = mdTarget(selB), t = BDEFS[c.type].long ? bCentre(c) : { x: c.x + 0.5, y: c.y + 0.5 }; mdArc(ctx, selB, t.x, t.y, ox, oy, z, PLAYER_COLORS[selB.owner] || '#fff'); }
  ctx.globalCompositeOperation = 'lighter';
  // canisters in flight: the guidance beam from the muzzle toward the Catcher, the canister and its glowing streak
  for (const m of S.cans || []) {
    const from = getE(m.from), to = getE(m.to), p = canScreen(m, ox, oy, z, m.t);
    if (!inView(m.x0 + (m.x1 - m.x0) * p.k, m.y0 + (m.y1 - m.y0) * p.k, 6) && !inView(m.x1, m.y1, 2)) continue;
    if (from && !from.dead && from.built && to && !to.dead && to.built) {
      const p0 = mdPort(from), p1 = mdPort(to), mx = ox + (from.x + 0.5 + p0[0]) * z, my = oy + (from.y + 0.5 + p0[1]) * z, tx = ox + (m.x1 + p1[0]) * z, ty = oy + (m.y1 + p1[1]) * z;
      const fade = Math.min(1, p.k * 6, (1 - p.k) * 6) * 0.3, g = ctx.createLinearGradient(mx, my, tx, ty);
      g.addColorStop(0, `rgba(191,227,255,${fade})`); g.addColorStop(0.5, `rgba(191,227,255,${fade * 0.35})`); g.addColorStop(1, `rgba(191,227,255,${fade * 0.8})`);
      ctx.strokeStyle = g; ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(4, z * 0.22); ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke(); ctx.globalAlpha = 1; // (a soft haze under it)
      ctx.lineWidth = Math.max(1.5, z * 0.05);
      ctx.setLineDash([z * 0.5, z * 0.35]); ctx.lineDashOffset = -(R.time * z * 4) % (z * 0.85);
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    }
    // the streak: where it was over the last moment
    const N = 10, tail = 0.24;
    for (let k = N; k >= 1; k--) {
      const q0 = canScreen(m, ox, oy, z, Math.max(0, m.t - tail * k / N)), q1 = canScreen(m, ox, oy, z, Math.max(0, m.t - tail * (k - 1) / N)), a = (1 - k / (N + 1)) * 0.7;
      ctx.strokeStyle = `rgba(191,227,255,${a})`; ctx.lineWidth = Math.max(1.5, z * 0.11 * (1 - k / (N + 2)));
      ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.stroke();
    }
    mdGlow(ctx, p.x, p.y, z * 0.3, BLUE, 0.55);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const m of S.cans || []) {
    const p = canScreen(m, ox, oy, z, m.t), q = canScreen(m, ox, oy, z, Math.min(m.dur, m.t + 0.05)), a = Math.atan2(q.y - p.y, q.x - p.x);
    if (!inView((p.gx - ox) / z, (p.gy - oy) / z, 4)) continue;
    // its shadow on the ground, smaller and fainter the higher it flies
    const hk = clamp((p.gy - p.y) / (z * 3), 0, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.3 - 0.18 * hk})`;
    ctx.save(); ctx.translate(p.gx + z * 0.25 * hk, p.gy + z * 0.15 * hk); ctx.rotate(Math.atan2(m.y1 - m.y0, m.x1 - m.x0)); ctx.fillRect(-z * (0.23 - 0.06 * hk), -z * (0.1 - 0.03 * hk), z * (0.46 - 0.12 * hk), z * (0.2 - 0.06 * hk)); ctx.restore(); // (its box's shadow)
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
    // A stubby cargo container holding its heading along the arc: gunmetal, ribbed sides, dark corner castings, a band
    // in its team's colour and an amber running light blinking at its nose.
    const L = z * 0.46, W = z * 0.24, lw = Math.max(1, z * 0.014);
    ctx.fillStyle = '#2c3137'; ctx.strokeStyle = 'rgba(6,8,10,0.85)'; ctx.lineWidth = lw;
    ctx.fillRect(-L / 2, -W / 2, L, W); ctx.strokeRect(-L / 2, -W / 2, L, W);
    ctx.fillStyle = '#434b53'; ctx.fillRect(-L / 2 + lw, -W / 2 + lw, L - 2 * lw, W * 0.38); // (its lit top)
    ctx.strokeStyle = 'rgba(12,14,17,0.75)'; ctx.lineWidth = Math.max(0.6, z * 0.008);
    for (let k = 1; k < 8; k++) { const x = -L / 2 + (L * k) / 8; ctx.beginPath(); ctx.moveTo(x, -W / 2 + lw); ctx.lineTo(x, W / 2 - lw); ctx.stroke(); } // ribs
    ctx.fillStyle = PLAYER_COLORS[m.owner] || '#fff'; ctx.fillRect(-L * 0.18, -W / 2 + lw, L * 0.09, W - 2 * lw);
    const cc = Math.max(1.5, z * 0.05);
    ctx.fillStyle = '#121518'; for (const sx of [-1, 1]) for (const sy of [-1, 1]) ctx.fillRect(sx * L / 2 - (sx > 0 ? cc : 0), sy * W / 2 - (sy > 0 ? cc : 0), cc, cc); // corner castings
    const blink = 0.55 + 0.45 * Math.sin(R.time * 9 + m.id);
    ctx.globalCompositeOperation = 'lighter'; mdGlow(ctx, L / 2 - cc * 0.9, 0, z * 0.12, 'rgba(255,170,60,A)', 0.7 * blink); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(255,190,90,${0.6 + 0.4 * blink})`; ctx.beginPath(); ctx.arc(L / 2 - cc * 0.9, 0, Math.max(1, z * 0.022), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** The arc a canister would fly from Mass Driver b to ground point (x, y), dashed, in colour col. */
function mdArc(ctx, b, x, y, ox, oy, z, col) {
  const A = MD_ART[mdDir(b)], bc = bCentre(b), x0 = bc.x, y0 = bc.y, d = Math.hypot(x - x0, y - y0), h = MASSDRIVER.arc * (0.5 + 0.5 * clamp((d - MASSDRIVER.min) / (MASSDRIVER.max - MASSDRIVER.min), 0, 1)) * MD_ART.lift;
  ctx.save();
  ctx.lineCap = 'round';
  const path = () => { ctx.beginPath(); for (let k = 0; k <= 32; k++) { const t = k / 32, px = x0 + (x - x0) * t + A.m[0] * (1 - t) + MD_ART.cradle[0] * t, py = y0 + (y - y0) * t + A.m[1] * (1 - t) + MD_ART.cradle[1] * t - 4 * h * t * (1 - t); if (k) ctx.lineTo(ox + px * z, oy + py * z); else ctx.moveTo(ox + px * z, oy + py * z); } };
  ctx.strokeStyle = 'rgba(8,12,18,0.5)'; ctx.lineWidth = Math.max(4, z * 0.1); path(); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, z * 0.05); ctx.setLineDash([z * 0.35, z * 0.22]); ctx.lineDashOffset = -((R.time || 0) * z * 0.8) % (z * 0.57); path(); ctx.stroke();
  ctx.restore();
}

/** Air drop: the plane's reach round its Airfield, and the spot under the pointer or picked. */
function drawAirdropPick(ctx, ox, oy, z) {
  const u = getE(typeof UI !== 'undefined' ? UI.dropPlane : 0), base = u && planeBase(u);
  if (!u || !base) return;
  const bx = ox + (base.x + 0.5) * z, by = oy + (base.y + 0.5) * z, reach = planeReach(u) * z;
  ctx.strokeStyle = 'rgba(157,255,184,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([z * 0.3, z * 0.2]);
  ctx.beginPath(); ctx.arc(bx, by, reach, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  for (const [spot, picked] of [[R.aimHover, false], [R.dropAt, true]]) {
    if (!spot) continue;
    const ok = !airdropBlocked(ME, u, UI.dropKind, spot.i, spot.j), x = ox + spot.i * z, y = oy + spot.j * z;
    ctx.strokeStyle = ok ? 'rgba(157,255,184,0.5)' : 'rgba(255,107,107,0.5)'; ctx.lineWidth = Math.max(1.5, z * 0.04);
    ctx.setLineDash([z * 0.2, z * 0.15]);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(x + z / 2, y + z / 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = !ok ? 'rgba(255,107,107,0.9)' : picked ? '#9dffb8' : 'rgba(157,255,184,0.6)';
    ctx.lineWidth = picked ? Math.max(2.5, z * 0.08) : 2;
    if (UI.dropKind === 'outpost' && ok) { ctx.beginPath(); ctx.arc(x + z / 2, y + z / 2, (BDEFS.dropost.terr + 0.5) * z, 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeRect(x + 2, y + 2, z - 4, z - 4);
    if (picked && ok) { ctx.fillStyle = 'rgba(157,255,184,0.18)'; ctx.fillRect(x + 2, y + 2, z - 4, z - 4); drawCanopy(ctx, x + z / 2, y + z * 0.3, z * 0.28, y + z * 0.75, '#9dffb8'); }
  }
}


/**
 * Napalm: the bomber's reach round its Airfield, and the ground it would set on fire under the pointer or picked:
 * the fertile soil it would burn for good in amber, the rest of the fire's tiles faintly.
 */
function drawNapalmPick(ctx, ox, oy, z) {
  const u = getE(UI.bomber), base = u && planeBase(u);
  if (!u || !base) return;
  const bx = ox + (base.x + 0.5) * z, by = oy + (base.y + 0.5) * z;
  ctx.strokeStyle = 'rgba(255,154,60,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([z * 0.3, z * 0.2]);
  ctx.beginPath(); ctx.arc(bx, by, planeReach(u) * z, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  for (const [spot, picked] of [[R.aimHover, false], [R.napalmAt, true]]) {
    if (!spot || !inMap(spot.i, spot.j)) continue;
    const ok = !napalmBlocked(ME, u, spot.i, spot.j), cx = ox + (spot.i + 0.5) * z, cy = oy + (spot.j + 0.5) * z;
    if (ok) for (const t of napalmTiles(spot.i, spot.j)) {
      if (S.terrain[t] !== T_GROUND) continue;
      ctx.fillStyle = S.fert[t] ? `rgba(255,120,30,${picked ? 0.5 : 0.38})` : 'rgba(255,170,90,0.13)';
      ctx.fillRect(ox + (t % S.W) * z + 1, oy + ((t / S.W) | 0) * z + 1, z - 2, z - 2);
    }
    ctx.strokeStyle = !ok ? 'rgba(255,107,107,0.9)' : picked ? '#ff9a3c' : 'rgba(255,154,60,0.7)';
    ctx.lineWidth = picked ? Math.max(2.5, z * 0.07) : 2;
    ctx.beginPath(); ctx.arc(cx, cy, (NAPALM.radius + 0.2) * z, 0, Math.PI * 2); ctx.stroke();
  }
}

/** Scorch the earth: the patch of soil under the pointer or picked (amber where it can be burned, red where it can't). */
function drawScorchPick(ctx, ox, oy, z) {
  for (const [spot, picked] of [[R.aimHover, false], [R.scorchAt, true]]) {
    if (!spot || !inMap(spot.i, spot.j)) continue;
    const ok = !scorchTileWhy(tIdx(spot.i, spot.j), ME), x = ox + spot.i * z, y = oy + spot.j * z;
    if (ok) { ctx.fillStyle = `rgba(255,120,30,${picked ? 0.45 : 0.28})`; ctx.fillRect(x + 2, y + 2, z - 4, z - 4); }
    ctx.strokeStyle = !ok ? 'rgba(255,107,107,0.9)' : picked ? '#ff9a3c' : 'rgba(255,154,60,0.75)';
    ctx.lineWidth = picked ? Math.max(2.5, z * 0.07) : 2;
    ctx.strokeRect(x + 2, y + 2, z - 4, z - 4);
  }
}

/** Every Airfield's runway, on the ground under buildings and bots. */
/**
 * A mixed load laid out along a train or Road Train, front to back: the good that fills most of slots
 * [a, a + len), or null if they're empty.
 */
function cargoAt(u, a, len) {
  const list = cargoList(u), n = {};
  let k = 0;
  for (const [g, m] of list) {
    const lo = Math.max(a, k), hi = Math.min(a + len, k + m);
    if (hi > lo) n[g] = (n[g] || 0) + hi - lo;
    k += m;
  }
  let best = null, bn = 0;
  for (const g in n) if (n[g] > bn) { bn = n[g]; best = g; }
  return best;
}

/** Feed links: a short conveyor (a pipe for Crude and Fuel) between each producer and the neighbours it feeds. */
function drawFeeds(ctx, ox, oy, z, inView) {
  for (const b of S.buildings) {
    if (b.dead || !b.built || !inView(b.x + 0.5, b.y + 0.5, 2)) continue;
    const def = BDEFS[b.type];
    // A Rail Station's conveyors: to the factories round it (and their output back), and to a Command Base or Depot.
    if (def.station && !def.terminal) {
      for (const { c } of stationLinks(b)) {
        const f = b.sfed && b.sfed[c.id], mv = f && S.time - f.t < STATION_FEED ? f : null;
        if (mv && mv.out) drawFeedLink(ctx, ox, oy, z, c.x, c.y, b.x, b.y, [mv.g], mv, false, STATION_FEED);
        else drawFeedLink(ctx, ox, oy, z, b.x, b.y, c.x, c.y, mv ? [mv.g] : [], mv, false, STATION_FEED);
      }
      continue;
    }
    if (!def.out || def.store) continue;
    const links = feedTargets(b);
    for (const l of links) {
      const f = b.fed && b.fed[l.c.id];
      drawFeedLink(ctx, ox, oy, z, b.x, b.y, l.c.x, l.c.y, l.goods, f && S.time - f.t < FEED_TIME ? f : null, false);
    }
  }
}

/**
 * One feed link from tile (ai, aj) to (bi, bj): a raised conveyor belt across the gap between the two buildings,
 * its chevrons running toward the building fed, or a pipe with flanges for Crude and Fuel. `moving` ({t, g}) is
 * a good on its way across (a crate, or a pulse along the pipe); `preview` draws a dashed link while placing.
 */
function drawFeedLink(ctx, ox, oy, z, ai, aj, bi, bj, goods, moving, preview, dur) {
  const ax = ox + (ai + 0.5) * z, ay = oy + (aj + 0.5) * z - z * 0.12, bx = ox + (bi + 0.5) * z, by = oy + (bj + 0.5) * z - z * 0.12;
  const ang = Math.atan2(by - ay, bx - ax), len = Math.hypot(bx - ax, by - ay);
  const s0 = len * 0.3, s1 = len * 0.7; // the stretch across the gap between the two buildings
  const liquid = goods.length > 0 && goods.every((g) => isLiquid(g)), w = z * (liquid ? 0.13 : 0.2);
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(ang);
  if (preview) {
    ctx.strokeStyle = '#9dffb8'; ctx.lineWidth = Math.max(2, z * 0.06); ctx.setLineDash([z * 0.12, z * 0.08]);
    ctx.beginPath(); ctx.moveTo(len * 0.18, 0); ctx.lineTo(len * 0.82, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#9dffb8'; ctx.beginPath(); ctx.moveTo(len * 0.82, 0); ctx.lineTo(len * 0.72, -z * 0.09); ctx.lineTo(len * 0.72, z * 0.09); ctx.closePath(); ctx.fill();
    goods.forEach((g, k) => { ctx.fillStyle = GOOD[g].color; ctx.beginPath(); ctx.arc(len * 0.5, (k - (goods.length - 1) / 2) * z * 0.16 - z * 0.16, Math.max(3, z * 0.065), 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke(); });
    ctx.restore();
    return;
  }
  // its shadow on the ground
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(s0, -w / 2 + z * 0.12, s1 - s0, w);
  if (liquid) {
    const grd = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
    grd.addColorStop(0, '#9a7a5e'); grd.addColorStop(0.45, '#6e5440'); grd.addColorStop(1, '#3d2e22');
    ctx.fillStyle = grd; ctx.fillRect(s0, -w / 2, s1 - s0, w);
    ctx.fillStyle = '#4b3a2c';
    for (const x of [s0, s1 - z * 0.05]) ctx.fillRect(x, -w * 0.7, z * 0.05, w * 1.4); // flanges
    if (moving) {
      const k = (S.time - moving.t) / FEED_TIME, x = s0 + (s1 - s0) * k;
      ctx.fillStyle = GOOD[moving.g].color; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.ellipse(x, 0, z * 0.07, w * 0.32, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
  } else {
    ctx.fillStyle = '#23272b'; ctx.fillRect(s0, -w / 2, s1 - s0, w); // the belt
    ctx.fillStyle = '#8b939a'; ctx.fillRect(s0, -w / 2 - z * 0.025, s1 - s0, z * 0.035); ctx.fillRect(s0, w / 2 - z * 0.01, s1 - s0, z * 0.035); // side rails
    ctx.fillStyle = '#5c646b'; for (const x of [s0, s1 - z * 0.04]) ctx.fillRect(x, -w / 2 - z * 0.04, z * 0.04, w + z * 0.08); // end rollers
    // chevrons running toward the building fed (moving only while goods flow)
    const run = moving ? (S.time * 0.9) % 1 : 0, step = z * 0.14;
    ctx.strokeStyle = 'rgba(200,210,220,0.55)'; ctx.lineWidth = Math.max(1, z * 0.025);
    ctx.save(); ctx.beginPath(); ctx.rect(s0, -w / 2, s1 - s0, w); ctx.clip();
    ctx.beginPath();
    for (let x = s0 - step + run * step; x < s1; x += step) { ctx.moveTo(x, -w * 0.32); ctx.lineTo(x + w * 0.3, 0); ctx.lineTo(x, w * 0.32); }
    ctx.stroke(); ctx.restore();
    if (moving) {
      const k = (S.time - moving.t) / (dur || FEED_TIME), x = s0 + (s1 - s0) * Math.min(1, k), c = z * 0.13;
      ctx.fillStyle = GOOD[moving.g].color; ctx.fillRect(x - c / 2, -c / 2 - z * 0.02, c, c);
      ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = Math.max(1, z * 0.02); ctx.strokeRect(x - c / 2, -c / 2 - z * 0.02, c, c);
    }
  }
  ctx.restore();
}

function drawRunways(ctx, ox, oy, z, inView) {
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type].airfield || !b.rwy) continue;
    const r = b.rwy;
    if (!inView(b.x + r.dx * RUNWAY_LEN / 2, b.y + r.dy * RUNWAY_LEN / 2, RUNWAY_LEN)) continue;
    drawRunway(ctx, ox, oy, z, b.x, b.y, r, !b.built);
  }
}

/**
 * A runway from the hangar at tile (i, j) out RUNWAY_LEN tiles in direction r: asphalt with white edge lines,
 * threshold bars at both ends, a dashed centre line and the aiming-point blocks; edge lights at dusk and night
 * (green at the head, red at the far end). A runway still being built is just its outline, pegged out.
 */
function drawRunway(ctx, ox, oy, z, i, j, r, planned) {
  const n = RUNWAY_LEN, x0 = ox + (i + 0.5 + r.dx * 0.5) * z, y0 = oy + (j + 0.5 + r.dy * 0.5) * z;
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(r.dy, r.dx));
  const len = n * z, w = z * 0.84, hw = w / 2;
  if (planned) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, z * 0.04); ctx.setLineDash([z * 0.2, z * 0.14]);
    ctx.strokeRect(0, -hw, len, w); ctx.setLineDash([]);
    ctx.restore();
    return;
  }
  ctx.fillStyle = todColor('#2f3236');
  ctx.fillRect(0, -hw, len, w);
  // patched, worn asphalt and tyre marks at both touchdown zones
  ctx.fillStyle = todColor('#383b40');
  for (let k = 0; k < n; k++) ctx.fillRect(k * z + z * 0.1, -hw + z * ((k * 37) % 7) * 0.08, z * 0.5, z * 0.16);
  ctx.fillStyle = 'rgba(10,10,12,0.35)';
  for (const [a, b] of [[z * 0.7, z * 1.6], [len - z * 1.6, len - z * 0.7]]) for (const o of [-0.16, 0.16]) ctx.fillRect(a, o * z - z * 0.03, b - a, z * 0.06);
  const paint = todColor('#e9ebe6');
  ctx.fillStyle = paint;
  // edge lines
  ctx.fillRect(z * 0.05, -hw + z * 0.04, len - z * 0.1, Math.max(1, z * 0.025));
  ctx.fillRect(z * 0.05, hw - z * 0.04 - Math.max(1, z * 0.025), len - z * 0.1, Math.max(1, z * 0.025));
  // threshold bars at both ends
  for (const x of [z * 0.1, len - z * 0.32]) for (let k = -3; k <= 3; k++) if (k) ctx.fillRect(x, k * w * 0.12 - w * 0.035, z * 0.22, w * 0.07);
  // centre line dashes and the aiming-point blocks
  for (let x = z * 0.55; x < len - z * 0.6; x += z * 0.42) ctx.fillRect(x, -Math.max(0.5, z * 0.012), z * 0.22, Math.max(1, z * 0.024));
  for (const x of [z * 1.05, len - z * 1.35]) for (const o of [-1, 1]) ctx.fillRect(x, o * w * 0.2 - w * 0.06, z * 0.3, w * 0.12);
  // edge lights after dark
  const lit = TOD.active ? TOD.state.pools || 0 : 0;
  if (lit > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k <= n * 2; k++) {
      const x = (k / (n * 2)) * len, col = k === 0 ? '120,255,140' : k === n * 2 ? '255,90,80' : '255,236,190';
      for (const yy of [-hw, hw]) {
        const g = ctx.createRadialGradient(x, yy, 0, x, yy, z * 0.12);
        g.addColorStop(0, `rgba(${col},${0.95 * lit})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.fillRect(x - z * 0.12, yy - z * 0.12, z * 0.24, z * 0.24);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ war scars (drawn) */

/*
 * War scars on the ground (the game's own: S.crater, S.ash, S.scrap, S.bones; see the War scars section of js/sim.js),
 * all baked into the ground with the tile they lie on (paintScars, paintScrapTile), so a battlefield costs nothing a
 * frame: a light scorch (dry, brown, fading back to grass as the game steps it down), ash for good (grey-black earth,
 * flecked), a nuclear blast's glass (black, with a sheen), churned mud where shell holes overlap, shell holes, big
 * craters (a rim of thrown earth round a dark bowl, spilling onto the tiles round them), scrap (bits, broken hulls,
 * burnt-out wrecks, rubble, heaped into graveyards) and bleached bones. Trees on ash are charred stumps (drawPlants).
 * Only rain is drawn each frame: dark puddles in the big craters (drawScarPuddles). Code art, no sheets (ART_GUIDE).
 */
const SCAR_COL = {
  scorch: '68,54,36', ash: '#3b3530', ashHi: 'rgba(168,160,150,', mud: '#55402b', mudDark: '#33261a', mudHi: '#7a6146',
  rim: '#6e5638', rimHi: '#93775120', bowl: '#2b2119', glass: '#141315', bone: '#e4ddc9', boneDark: '#8f8670',
};

/** Where the big crater in tile t sits (its middle, in tiles) and its reach (tiles): the high four bits of S.crater. */
function scarCrater(t) {
  const hi = S.crater[t] >> 4;
  if (!hi) return null;
  const i = t % S.W, j = (t / S.W) | 0;
  return { x: i + 0.5 + (hash2(i, j, 431) - 0.5) * 0.3, y: j + 0.5 + (hash2(j, i, 433) - 0.5) * 0.3, r: (hi / 8) * 0.52 };
}

/** The scars of tile (i, j) (open ground), into the baked ground: its scorch or ash, churned mud, shell holes, then the big craters that reach it. */
function paintScars(ctx, i, j, x, y, t) {
  const lo = S.crater[t] & 15;
  // Healing where nobody has fought for a while (js/warfx.js): the scorch and ash fade back into the ground, the mud a
  // little (scarFieldsAt takes it in), and grass and flowers come up (paintScarHeal).
  const heal = typeof warHeal === 'function' ? warHeal(t) : 0, ga = ctx.globalAlpha;
  // The ground: the grass dying back round the fighting, light scorch, ash or glass, torn earth and churned mud, painted
  // pixel by pixel from fields that run smoothly across the tiles and a noise of the world, so they meet with no seams
  // and end in ragged, organic edges (paintScarGround).
  paintScarGround(ctx, i, j, x, y);
  // Shell holes: each a dark bowl with a lighter lip of thrown earth (light from the upper left).
  for (let n = 0, m = Math.min(lo, 7); n < m; n++) {
    const r = TP * (0.09 + 0.07 * hash2(i, j, 600 + n)), px = x + r + 2 + hash2(i, j, 610 + n) * (TP - 2 * r - 4), py = y + r + 2 + hash2(i, j, 620 + n) * (TP - 2 * r - 4);
    scarHole(ctx, px, py, r);
  }
  // The big craters reaching this tile (its own and its neighbours'), clipped to it.
  let clip = false;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!inMap(i + di, j + dj)) continue;
    const u = tIdx(i + di, j + dj);
    if (!(S.crater[u] >> 4)) continue;
    const C = scarCrater(u);
    if ((di || dj) && (Math.abs(C.x - (i + 0.5)) > 0.5 + C.r * 1.35 || Math.abs(C.y - (j + 0.5)) > 0.5 + C.r * 1.35)) continue;
    if (!clip) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip(); clip = true; }
    scarBigCrater(ctx, C.x * TP, C.y * TP, C.r * TP, u);
  }
  if (clip) ctx.restore();
  if (heal) { ctx.globalAlpha = ga; paintScarHeal(ctx, i, j, x, y, t, heal); } // (grass and flowers coming up, on the old craters too)
}

/**
 * Fill tile (x, y) with `fill`, flush to each side whose neighbour is the same (same(u)), ragged and pulled in where it
 * isn't, the bumps from the corner's own hash so two patches meet cleanly.
 */
function scarPatch(ctx, i, j, x, y, same, fill, alpha) {
  const s = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([di, dj]) => inMap(i + di, j + dj) && same(tIdx(i + di, j + dj)));
  const pts = [], N = 4;
  const inset = (px, py, side) => (s[side] ? 0 : 2 + 5 * hash2(Math.round(px), Math.round(py), 657));
  for (let k = 0; k < N; k++) { const px = x + (TP * k) / N; pts.push(px, y + inset(px, y, 0)); } // top, left to right
  for (let k = 0; k < N; k++) { const py = y + (TP * k) / N; pts.push(x + TP - inset(x + TP, py, 1), py); } // right, down
  for (let k = 0; k < N; k++) { const px = x + TP - (TP * k) / N; pts.push(px, y + TP - inset(px, y + TP, 2)); } // bottom, right to left
  for (let k = 0; k < N; k++) { const py = y + TP - (TP * k) / N; pts.push(x + inset(x, py, 3), py); } // left, up
  // (a corner where either side is open is pulled in too)
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}

/*
 * The scarred ground of a tile, painted pixel by pixel into the baked ground (the Nov 2026 redraw: no flat tile-sized
 * patches). Each scar is a field with a value at every tile's middle (scarFieldsAt); a pixel blends the four nearest,
 * so the fields run smoothly across tiles, and a noise of the world (scarNoise: the same wherever it's sampled, so two
 * tiles meet cleanly) breaks their edges into ragged, organic shapes and gives the earth its grain. Toward a tile that
 * isn't painted at all the ground fades out before the edge. Layers, bottom up: the grass dying back (khaki), a light
 * scorch, ash or glass (flecked; glass streaked with sheen), torn earth and churned mud (ridged). Drawn at the bake's own
 * scale, so the sharp chunks close up get the full detail. Costs nothing a frame: it is baked.
 */
const SCAR_LAYERS = [
  [94, 77, 54],   // the grass dying back
  [68, 54, 36],   // a light scorch
  [59, 53, 48],   // ash (glass: SCAR_GLASS)
  [85, 64, 43],   // torn earth, churned mud
];
const SCAR_GLASS = [20, 19, 22];

/** A 256 x 256 tileable value-noise field (0..1, made once): the grain of the scarred ground. */
function scarNoise() {
  if (R.scarNoise) return R.scarNoise;
  const N = 256, out = new Float32Array(N * N);
  let amp = 1;
  for (const cell of [64, 32, 16, 8, 4]) {
    const g = N / cell, h = (a, b) => hash2(((a % g) + g) % g, ((b % g) + g) % g, cell * 7 + 3);
    for (let y = 0; y < N; y++) {
      const gy = y / cell, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < N; x++) {
        const gx = x / cell, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
        out[y * N + x] += amp * (h(x0, y0) * (1 - sx) * (1 - sy) + h(x0 + 1, y0) * sx * (1 - sy) + h(x0, y0 + 1) * (1 - sx) * sy + h(x0 + 1, y0 + 1) * sx * sy);
      }
    }
    amp *= 0.55;
  }
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < N * N; k++) { lo = Math.min(lo, out[k]); hi = Math.max(hi, out[k]); }
  for (let k = 0; k < N * N; k++) out[k] = (out[k] - lo) / (hi - lo);
  return (R.scarNoise = out);
}

/** The noise at (x, y) (noise pixels, any value: it wraps), smoothly between its pixels. */
function scarNz(T, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, a = x0 & 255, b = y0 & 255, c = (x0 + 1) & 255, d = (y0 + 1) & 255;
  return (T[b * 256 + a] * (1 - fx) + T[b * 256 + c] * fx) * (1 - fy) + (T[d * 256 + a] * (1 - fx) + T[d * 256 + c] * fx) * fy;
}

/** Is tile u painted with scars (the test drawTile uses)? */
function scarPainted(u) {
  const i = u % S.W, j = (u / S.W) | 0;
  return S.terrain[u] === T_GROUND && (S.ash[u] || S.crater[u] || scarSpill(i, j) || scarBlight(i, j) >= 2) && !S.ramp[u] && !pillarAt(u);
}

/** The scar fields at tile (i, j)'s middle: [painted, blight, scorch, ash, mud, glass (0/1), churned (0/1)]. */
function scarFieldsAt(i, j) {
  if (!inMap(i, j)) return [0, 0, 0, 0, 0, 0, 0];
  const u = tIdx(i, j);
  if (!scarPainted(u)) return [0, 0, 0, 0, 0, 0, 0];
  const heal = typeof warHeal === 'function' ? warHeal(u) : 0, a = S.ash[u], lo = S.crater[u] & 15, heavy = a > SCARS.light, glass = a >= SCARS.glass;
  const bl = scarBlight(i, j);
  let churn = lo >= 4 ? 1 : 0;
  if (!churn && lo >= 2) { let m = 0; for (const [di, dj] of ARM_DIRS) if (inMap(i + di, j + dj) && S.crater[tIdx(i + di, j + dj)]) m++; churn = m >= 3 ? 1 : 0; }
  return [
    1,
    bl >= 2 ? Math.min(0.85, 0.2 * bl) * (1 - heal * 0.82) : 0,
    a && !heavy ? (0.22 + 0.4 * Math.ceil(a / 20) / 3) * (1 - heal * 0.82) : 0,
    heavy ? 0.93 * (1 - heal * (glass ? 0.45 : 0.82)) : 0,
    lo ? (churn ? Math.min(0.95, 0.7 + lo * 0.04) : Math.min(0.85, 0.32 + lo * 0.16)) * (1 - heal * 0.7) : 0,
    glass ? 1 : 0, churn,
  ];
}

/** Paint tile (i, j)'s scarred ground at (x, y) in the bake (see above). */
function paintScarGround(ctx, i, j, x, y) {
  const m = ctx.getTransform(), sc = Math.hypot(m.a, m.b) || 1, res = clamp(Math.round(TP * sc), 8, 48); // (48 px a tile at most: the fields and the noise are soft, and drawn up smoothly)
  const F = [];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) F.push(scarFieldsAt(i + di, j + dj));
  if (!F[4][1] && !F[4][2] && !F[4][3] && !F[4][4]) { let any = false; for (const f of F) if (f[1] || f[2] || f[3] || f[4]) any = true; if (!any) return; }
  // (while the changed tiles are painted again, a tile painted once at a size is kept for the sharp chunks that need it
  // too: R.scarKeep, made and dropped by flushDirtyTiles)
  const keep = R.scarKeep, kk = keep && tIdx(i, j) + ':' + res;
  if (keep && keep.has(kk)) { ctx.drawImage(keep.get(kk), x, y, TP, TP); return; }
  R.scarCv = R.scarCv || {};
  let C = R.scarCv[res];
  if (!C) { const c = document.createElement('canvas'); c.width = c.height = res; const g = c.getContext('2d'); C = R.scarCv[res] = { c, g, img: g.createImageData(res, res) }; }
  const T = scarNoise(), D = C.img.data, inv = 1 / res;
  const sm = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
  const val = [0, 0, 0, 0, 0, 0, 0];
  for (let py = 0; py < res; py++) {
    const v = (py + 0.5) * inv, gy = v - 0.5, oy = gy < 0 ? 0 : 1, fy = gy < 0 ? gy + 1 : gy, wy = j + v;
    for (let px = 0; px < res; px++) {
      const u = (px + 0.5) * inv, gx = u - 0.5, ox = gx < 0 ? 0 : 1, fx = gx < 0 ? gx + 1 : gx, wx = i + u;
      // the four nearest tiles' middles (rows oy, oy+1 and columns ox, ox+1 of the 3 x 3), blended
      const A = F[oy * 3 + ox], B = F[oy * 3 + ox + 1], Cc = F[(oy + 1) * 3 + ox], Dd = F[(oy + 1) * 3 + ox + 1];
      const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      const n1 = scarNz(T, wx * 32, wy * 32), n2 = scarNz(T, wx * 128 + 97, wy * 128 + 41);
      // fading out toward a tile not painted at all (sides and corners), along a ragged line
      let e = 1;
      const rag = (n1 - 0.5) * 0.3;
      if (!F[1][0]) e *= sm((v + rag) / 0.4); if (!F[7][0]) e *= sm((1 - v + rag) / 0.4);
      if (!F[3][0]) e *= sm((u + rag) / 0.4); if (!F[5][0]) e *= sm((1 - u + rag) / 0.4);
      if (!F[0][0]) e *= sm((Math.hypot(u, v) + rag) / 0.45); if (!F[2][0]) e *= sm((Math.hypot(1 - u, v) + rag) / 0.45);
      if (!F[6][0]) e *= sm((Math.hypot(u, 1 - v) + rag) / 0.45); if (!F[8][0]) e *= sm((Math.hypot(1 - u, 1 - v) + rag) / 0.45);
      let r = 0, g = 0, b = 0, al = 0;
      if (e > 0.003) for (let L = 0; L < 4; L++) {
        const k = L + 1, pa = A[k] > 0 ? wa : 0, pb = B[k] > 0 ? wb : 0, pc = Cc[k] > 0 ? wc : 0, pd = Dd[k] > 0 ? wd : 0, p = pa + pb + pc + pd;
        if (p <= 0.001) continue;
        const str = (pa * A[k] + pb * B[k] + pc * Cc[k] + pd * Dd[k]) / p;
        const nl = L < 2 ? n1 : L === 2 ? 1 - n1 * 0.7 - n2 * 0.3 : n1 * 0.7 + (1 - n2) * 0.3; // (each its own edge, from the two samples)
        let a = sm((p - 0.5) * 2.4 + (nl - 0.5) * 1.7 + 0.5) * str * e;
        if (a <= 0.003) continue;
        const grain = 0.86 + 0.28 * n2;
        let cr = SCAR_LAYERS[L][0] * grain, cg = SCAR_LAYERS[L][1] * grain, cb = SCAR_LAYERS[L][2] * grain;
        if (L === 2) {
          const gl = (A[5] * wa + B[5] * wb + Cc[5] * wc + Dd[5] * wd);
          if (gl > 0) { const sheen = sm((scarNz(T, wx * 24 + 11, wy * 200) - 0.68) * 6) * 0.35; cr = cr + (SCAR_GLASS[0] + 100 * sheen - cr) * gl; cg = cg + (SCAR_GLASS[1] + 120 * sheen - cg) * gl; cb = cb + (SCAR_GLASS[2] + 128 * sheen - cb) * gl; }
          const n3 = scarNz(T, wx * 256 + 13, wy * 256 + 171), fleck = sm((n3 - 0.74) * 8) * (1 - gl);
          cr += (170 - cr) * fleck * 0.55; cg += (162 - cg) * fleck * 0.55; cb += (152 - cb) * fleck * 0.55;
          const cinder = sm((0.2 - n3) * 8); cr *= 1 - cinder * 0.6; cg *= 1 - cinder * 0.6; cb *= 1 - cinder * 0.6;
        } else if (L === 3) {
          const ch = A[6] * wa + B[6] * wb + Cc[6] * wc + Dd[6] * wd;
          if (ch > 0) {
            // churned mud: ridges of thrown earth, lit on their upper-left faces, the furrows between them dark and wet
            const q = n1 * 9 + n2 * 0.7, f = q - Math.floor(q);
            const dark = sm((f - 0.78) / 0.12) * (1 - sm((f - 0.93) / 0.05)), lite = sm((f - 0.93) / 0.05);
            const k2 = ch * 0.7;
            cr *= 1 - dark * 0.45 * k2; cg *= 1 - dark * 0.45 * k2; cb *= 1 - dark * 0.42 * k2;
            cr += (128 - cr) * lite * 0.5 * k2; cg += (102 - cg) * lite * 0.5 * k2; cb += (74 - cb) * lite * 0.5 * k2;
            a = Math.min(1, a + 0.05 * ch);
          }
        }
        r = cr * a + r * (1 - a); g = cg * a + g * (1 - a); b = cb * a + b * (1 - a); al = a + al * (1 - a);
      }
      const o = (py * res + px) * 4;
      if (al > 0.001) { D[o] = r / al; D[o + 1] = g / al; D[o + 2] = b / al; D[o + 3] = al * 255; } else D[o + 3] = 0;
    }
  }
  C.g.putImageData(C.img, 0, 0);
  ctx.drawImage(C.c, x, y, TP, TP);
  if (keep) { const c = document.createElement('canvas'); c.width = c.height = res; c.getContext('2d').drawImage(C.c, 0, 0); keep.set(kk, c); }
}

/** A shell hole of radius r (px) at (x, y): the lip, the bowl, its shadowed far side. */
function scarHole(ctx, x, y, r) {
  const art = ART['scar-hole'];
  if (art) { drawSheetFrame(ctx, art, Math.floor(hash2(Math.round(x * 3), Math.round(y * 3), 913) * art.frames), x, y, r * 2 / 0.32 * 1.15, 0, 0); return; }
  ctx.fillStyle = 'rgba(122,98,68,0.75)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.1, y - r * 0.12, r * 1.3, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(38,28,20,0.92)';
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(14,10,8,0.6)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.15, y + r * 0.12, r * 0.6, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
}

/** A big crater of radius r (px) at (x, y), seeded by its tile s: thrown earth round it in clods, a deep bowl, the shade. */
function scarBigCrater(ctx, x, y, r, s) {
  const art = ART['scar-crater'];
  if (art) { drawSheetFrame(ctx, art, s % art.frames, x, y, r * 2 / 0.3 * 1.08, 0, 0); return; } // (the rim at 0.3 of the frame)
  const h = (k) => hash2(s, k, 701);
  // the spray of earth thrown out, then the raised rim
  ctx.fillStyle = 'rgba(92,72,48,0.55)';
  ctx.beginPath();
  for (let k = 0; k <= 16; k++) { const an = (k / 16) * Math.PI * 2, rr = r * (1.45 + 0.35 * h(k)); ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr * 0.86); }
  ctx.fill();
  ctx.fillStyle = SCAR_COL.rim;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.18, r * 1.0, 0, 0, Math.PI * 2); ctx.fill();
  for (let k = 0; k < 12; k++) {
    const an = h(20 + k) * Math.PI * 2, rr = r * (1.05 + 0.5 * h(40 + k)), cs = r * (0.08 + 0.08 * h(60 + k));
    ctx.fillStyle = k % 3 ? '#7d6343' : '#4c3a27';
    ctx.beginPath(); ctx.ellipse(x + Math.cos(an) * rr, y + Math.sin(an) * rr * 0.86, cs, cs * 0.8, an, 0, Math.PI * 2); ctx.fill();
  }
  // the lit lip on the upper left, the bowl, its far wall in shade
  ctx.strokeStyle = 'rgba(160,132,92,0.55)'; ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.02, r * 0.86, 0, Math.PI * 0.9, Math.PI * 1.75); ctx.stroke();
  const g = ctx.createRadialGradient(x + r * 0.15, y + r * 0.15, r * 0.1, x, y, r);
  g.addColorStop(0, '#1e1712'); g.addColorStop(0.7, SCAR_COL.bowl); g.addColorStop(1, '#4a3826');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.84, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(8,6,4,0.35)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.12, y - r * 0.14, r * 0.75, r * 0.52, 0, Math.PI, Math.PI * 2); ctx.fill();
}

/** The scrap and bones on or reaching tile (i, j), into the baked ground (clipped to the tile: each tile draws its share). */
function paintScrapTile(ctx, i, j) {
  const I = scarIndex();
  if (!I.size) return;
  const t = tIdx(i, j);
  if (S.terrain[t] !== T_GROUND || S.road[t] || S.bAt[t] || (S.rail && S.rail[t])) return;
  let clip = false;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!inMap(i + di, j + dj)) continue;
    const list = I.get(tIdx(i + di, j + dj));
    if (!list) continue;
    if (!clip) { ctx.save(); ctx.beginPath(); ctx.rect(i * TP, j * TP, TP, TP); ctx.clip(); clip = true; }
    for (const e of list) { if (e.cb) drawCableWreck(ctx, e); else if (e.n !== undefined) drawScrap(ctx, e); else drawBones(ctx, e); }
  }
  if (clip) ctx.restore();
}

/** The scrap piles (not aircraft wrecks: S.wrecks draws those) and bones by their tile, made again when they change. */
function scarIndex() {
  const ver = (S.scrapVer || 0) + ':' + (S.bones ? S.bones.length : 0) + ':' + (S.bones && S.bones.length ? S.bones[0].x : 0);
  if (R.scarIdx && R.scarIdxOf === S && R.scarIdxVer === ver) return R.scarIdx;
  const I = new Map();
  const put = (e) => { const t = tIdx(Math.floor(e.x), Math.floor(e.y)); const l = I.get(t); if (l) l.push(e); else I.set(t, [e]); };
  for (const b of S.bones || []) put(b);
  for (const s of S.scrap || []) if (!s.w) put(s);
  R.scarIdx = I; R.scarIdxOf = S; R.scarIdxVer = ver;
  return I;
}

/**
 * A pile of scrap (px from its tile position): a burn under it, then its pieces, as many as robots fell there (up to 7),
 * the first of its own kind, the rest of its kind or smaller, scattered round it: bits of a Worker or Hauler, a warbot's
 * broken hull and head, a heavy burnt-out wreck with its tracks, a building's rubble. Cut up for salvage, a stripped
 * frame is all that's left.
 */
function drawScrap(ctx, s) {
  const x = s.x * TP, y = s.y * TP, cut = s.cut && s.n < 1, n = cut ? 1 : Math.min(7, s.c || 1);
  const col = PLAYER_COLORS[s.o] || '#9aa2ab', h = (k) => hash2(s.id % 4096, k, 811);
  const spread = TP * (0.12 + 0.05 * Math.min(6, n));
  ctx.fillStyle = 'rgba(20,14,10,0.42)'; // (the ground it burned on, oil-stained)
  ctx.beginPath(); ctx.ellipse(x, y + TP * 0.04, spread + TP * 0.2 * (s.k >= 2 ? 1.5 : 1), (spread + TP * 0.16) * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(8,6,5,0.3)';
  ctx.beginPath(); ctx.ellipse(x + TP * 0.05, y + TP * 0.08, spread * 0.8 + TP * 0.1, (spread * 0.8 + TP * 0.08) * 0.6, 0.3, 0, Math.PI * 2); ctx.fill();
  if (cut) ctx.globalAlpha = 0.6;
  for (let k = 0; k < n; k++) {
    const kind = k === 0 ? s.k : Math.min(s.k === 3 ? 1 : s.k, Math.floor(h(k) * 3));
    const an = h(k + 10) * Math.PI * 2, d = k === 0 ? 0 : spread * (0.45 + 0.55 * h(k + 20));
    const px = x + Math.cos(an) * d, py = y + Math.sin(an) * d * 0.7, rot = ((s.a || 0) / 64) * Math.PI * 2 + h(k + 30) * 2.4;
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
    if (kind === 3) scrapRubble(ctx, h, k);
    else if (kind === 2) scrapWreck(ctx, h, k, col);
    else if (kind === 1) scrapHull(ctx, h, k, col);
    else scrapBits(ctx, h, k, col);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
/** Scrap's colours, piece by piece: [body, other half, lit plate]: gunmetal, burnt black, rusting. */
const SCRAP_TONES = [['#34373b', '#3d4045', '#56595e'], ['#26231f', '#2e2a26', '#45403a'], ['#3d3128', '#4a3a2c', '#6b5240'], ['#2f3236', '#5a3a26', '#4b4f55']];
function scrapPoly(ctx, pts, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]); ctx.closePath(); ctx.fill(); }
/** Bits: a few twisted plates, a wheel, a fleck of the colony's paint. */
function scrapBits(ctx, h, k, col) {
  const u = TP / 32;
  for (let q = 0; q < 3; q++) {
    const ox = (h(k * 7 + q) - 0.5) * 9 * u, oy = (h(k * 7 + q + 3) - 0.5) * 6 * u, w = (2 + 2.5 * h(k * 5 + q)) * u;
    scrapPoly(ctx, [ox - w, oy - w * 0.5, ox + w * 0.6, oy - w * 0.8, ox + w, oy + w * 0.4, ox - w * 0.4, oy + w * 0.6], q === 1 ? '#5b5f65' : '#3c3f44');
  }
  ctx.strokeStyle = '#25272b'; ctx.lineWidth = 1.2 * u;
  ctx.beginPath(); ctx.arc(3 * u, 2 * u, 1.8 * u, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = col; ctx.globalAlpha *= 0.8; ctx.fillRect(-3 * u, -1 * u, 2.2 * u, 1.2 * u); ctx.globalAlpha /= 0.8;
}
/** A warbot's hull, broken in two and burnt out: its torso halves apart, a leg strut thrown off, its head rolled away, a chip of paint. */
function scrapHull(ctx, h, k, col) {
  const u = TP / 32 * 1.25;
  ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(1.5 * u, 2.2 * u, 9 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
  // the two halves of the torso, split along a jagged tear
  const tone = SCRAP_TONES[Math.floor(h(k + 200) * SCRAP_TONES.length)]; // (gunmetal, burnt or rusting: no two alike)
  scrapPoly(ctx, [-7 * u, -3.4 * u, -0.6 * u, -3.8 * u, 0.6 * u, -1 * u, -0.8 * u, 0.6 * u, 0.4 * u, 3.4 * u, -7 * u, 3.2 * u], tone[0]);
  ctx.save(); ctx.translate(2.2 * u, 0.8 * u); ctx.rotate(0.35 + h(k + 42) * 0.4);
  scrapPoly(ctx, [-1 * u, -3.6 * u, 6.5 * u, -3.2 * u, 6.8 * u, 3.4 * u, -0.2 * u, 3.6 * u, 1 * u, 1 * u, -0.6 * u, -0.6 * u], tone[1]);
  ctx.fillStyle = tone[2]; ctx.fillRect(0.6 * u, -3 * u, 5.4 * u, 1.6 * u);
  ctx.restore();
  ctx.fillStyle = tone[2]; ctx.fillRect(-6.4 * u, -3 * u, 5 * u, 1.6 * u); // (the top plate, lit)
  // burnt black through the middle, rust at the edges
  ctx.fillStyle = 'rgba(12,9,7,0.85)'; ctx.beginPath(); ctx.ellipse(0, 0.3 * u, 2.8 * u, 2.6 * u, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(122,66,32,0.6)'; ctx.beginPath(); ctx.ellipse(-5 * u, 2 * u, 1.8 * u, 1 * u, 0, 0, Math.PI * 2); ctx.fill();
  if (h(k + 210) < 0.4) { ctx.fillStyle = col; ctx.globalAlpha *= 0.4; ctx.fillRect(-6 * u, -0.4 * u, 3.2 * u, 1 * u); ctx.globalAlpha /= 0.4; } // (what's left of its colony's stripe, on some)
  // a leg strut thrown out, the head rolled off with its dead lens, shards round it
  ctx.strokeStyle = '#26282c'; ctx.lineWidth = 1.5 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6 * u, 3 * u); ctx.lineTo(-9.5 * u, 6 * u); ctx.lineTo(-12 * u, 5 * u); ctx.stroke();
  const hx = 11 * u, hy = (h(k + 41) - 0.5) * 7 * u;
  ctx.fillStyle = '#3f4247'; ctx.beginPath(); ctx.arc(hx, hy, 2.3 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1714'; ctx.beginPath(); ctx.arc(hx + 0.6 * u, hy + 0.5 * u, 1 * u, 0, Math.PI * 2); ctx.fill();
  for (let q = 0; q < 4; q++) { const sx = (h(k * 4 + q + 140) - 0.5) * 22 * u, sy = (h(k * 4 + q + 150) - 0.5) * 12 * u, w = (1 + 1.5 * h(q + 160)) * u; scrapPoly(ctx, [sx - w, sy, sx, sy - w * 0.7, sx + w, sy + w * 0.3], q % 2 ? '#4a4d52' : '#2c2e31'); }
}
/** A heavy wreck: a long burnt hull on its tracks, its cab or turret block, torn plating and rust. */
function scrapWreck(ctx, h, k, col) {
  const u = TP / 32 * 1.2, L = 11 * u, W = 5.5 * u;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(2 * u, 3 * u, L * 1.15, W * 1.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1f1d1c'; ctx.fillRect(-L, -W - 1.6 * u, 2 * L, 2.4 * u); ctx.fillRect(-L, W - 0.8 * u, 2 * L, 2.4 * u); // the tracks
  ctx.fillStyle = '#3a3633';
  for (let q = -L; q < L; q += 2.2 * u) { ctx.fillRect(q, -W - 1.6 * u, 1 * u, 2.4 * u); ctx.fillRect(q, W - 0.8 * u, 1 * u, 2.4 * u); }
  ctx.fillStyle = '#2f2b28'; ctx.fillRect(-L * 0.92, -W, 1.84 * L, 2 * W);
  ctx.fillStyle = '#6b3f22'; ctx.globalAlpha *= 0.7;
  for (let q = 0; q < 3; q++) { ctx.beginPath(); ctx.ellipse((h(k * 3 + q + 50) - 0.5) * 1.6 * L, (h(k * 3 + q + 53) - 0.5) * W, 2.6 * u, 1.6 * u, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha /= 0.7;
  ctx.fillStyle = '#45403b'; ctx.fillRect(-3 * u, -3 * u, 7 * u, 6 * u);
  ctx.fillStyle = '#141210'; ctx.fillRect(-1.6 * u, -1.6 * u, 3.6 * u, 3.2 * u); // (burnt out)
  scrapPoly(ctx, [L * 0.5, -W, L * 0.95, -W - 3 * u, L * 1.05, -W + 1 * u], '#55504a'); // torn plating
  ctx.fillStyle = col; ctx.globalAlpha *= 0.45; ctx.fillRect(-L * 0.8, -W + 0.6 * u, 3 * u, 1.2 * u); ctx.globalAlpha /= 0.45;
  ctx.fillStyle = 'rgba(10,8,6,0.55)'; ctx.beginPath(); ctx.ellipse(L * 0.3, 0, L * 0.45, W * 0.8, 0, 0, Math.PI * 2); ctx.fill(); // (where it burned)
}
/** A building's rubble: a low heap of broken concrete and twisted steel. */
function scrapRubble(ctx, h, k) {
  const u = TP / 32;
  ctx.fillStyle = 'rgba(40,32,26,0.55)'; ctx.beginPath(); ctx.ellipse(0, 0, 13 * u, 8 * u, 0, 0, Math.PI * 2); ctx.fill();
  for (let q = 0; q < 10; q++) {
    const an = h(q + 70) * Math.PI * 2, rr = 10 * u * h(q + 90), cs = (2 + 2.5 * h(q + 110)) * u, px = Math.cos(an) * rr, py = Math.sin(an) * rr * 0.6;
    scrapPoly(ctx, [px - cs, py - cs * 0.4, px + cs * 0.6, py - cs * 0.7, px + cs, py + cs * 0.3, px - cs * 0.4, py + cs * 0.6], q % 3 === 0 ? '#5d5e60' : q % 3 === 1 ? '#8a847a' : '#6b5646');
  }
  ctx.strokeStyle = 'rgba(46,40,38,0.9)'; ctx.lineWidth = 1 * u;
  for (let q = 0; q < 3; q++) { const an = h(q + 130) * 6.28; ctx.beginPath(); ctx.moveTo(Math.cos(an) * 2 * u, -1 * u); ctx.lineTo(Math.cos(an) * 9 * u, -(3 + q * 2) * u); ctx.stroke(); }
}

/** An animal's bleached bones where it fell: a curved spine, ribs, the skull at one end, a leg bone or two (by its size, k). */
function drawBones(ctx, b) {
  const s = [0.5, 0.85, 1.25][b.k] || 0.6, u = (TP / 32) * s, x = b.x * TP, y = b.y * TP, h = (k) => hash2(Math.round(b.x * 100), Math.round(b.y * 100) + k, 841);
  ctx.save(); ctx.translate(x, y); ctx.rotate((b.a / 64) * Math.PI * 2);
  ctx.lineCap = 'round';
  for (const [dx, dy, c, w] of [[0.8 * u, 0.8 * u, 'rgba(40,34,26,0.45)', 1.6], [0, 0, SCAR_COL.bone, 1.2]]) {
    ctx.strokeStyle = c; ctx.lineWidth = w * u;
    ctx.beginPath(); ctx.moveTo(-7 * u + dx, dy); ctx.quadraticCurveTo(0 + dx, -2 * u + dy, 6 * u + dx, dy); ctx.stroke(); // spine
    for (let r = 0; r < 4; r++) {
      const rx = -3 * u + r * 2.2 * u + dx;
      ctx.beginPath(); ctx.moveTo(rx, -1.2 * u + dy); ctx.quadraticCurveTo(rx + 1.2 * u, -4 * u + dy, rx + 0.4 * u, -5 * u + dy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(rx, -0.6 * u + dy); ctx.quadraticCurveTo(rx + 1.2 * u, 2.8 * u + dy, rx + 0.4 * u, 3.8 * u + dy); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-9 * u + dx, (h(1) * 4 + 3) * u + dy); ctx.lineTo(-4 * u + dx, (h(2) * 3 + 5) * u + dy); ctx.stroke(); // a leg bone
  }
  ctx.fillStyle = SCAR_COL.bone;
  ctx.beginPath(); ctx.ellipse(8.2 * u, -0.2 * u, 2.6 * u, 1.8 * u, 0.2, 0, Math.PI * 2); ctx.fill(); // the skull
  ctx.fillStyle = 'rgba(40,34,26,0.75)'; ctx.beginPath(); ctx.arc(8.6 * u, -0.6 * u, 0.6 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** A charred stump where a plant stood on ash (War scars): a stake of burnt trunk with a split top and its shadow; a fallen log burnt black. */
function drawStump(ctx, v, i, j, x, y) {
  const k = ((v - 1) % PLANT_KINDS) + 1, ps = (R.look && R.look.plantScale && R.look.plantScale[k - 1]) || 1;
  const u = (TP / 32) * Math.min(1.4, 0.7 + 0.35 * ps), cx = x + TP / 2 + (hash2(i, j, 911) - 0.5) * TP * 0.1, cy = y + TP / 2 + (hash2(j, i, 912) - 0.5) * TP * 0.1;
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(cx + 3 * u, cy + 1.5 * u, 4.5 * u, 2 * u, 0.3, 0, Math.PI * 2); ctx.fill();
  if (hash2(i, j, 913) < 0.2) { // a burnt log, fallen
    ctx.strokeStyle = '#1b1714'; ctx.lineWidth = 3 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 6 * u, cy + 1 * u); ctx.lineTo(cx + 6 * u, cy - 1.5 * u); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,140,128,0.35)'; ctx.lineWidth = 0.8 * u;
    ctx.beginPath(); ctx.moveTo(cx - 5 * u, cy - 0.2 * u); ctx.lineTo(cx + 5 * u, cy - 2.4 * u); ctx.stroke();
    return;
  }
  const hgt = (5 + 6 * hash2(i, j, 914)) * u;
  ctx.fillStyle = '#1d1916';
  ctx.beginPath(); ctx.moveTo(cx - 2 * u, cy); ctx.lineTo(cx - 1.4 * u, cy - hgt); ctx.lineTo(cx - 0.3 * u, cy - hgt + 1.8 * u); ctx.lineTo(cx + 0.6 * u, cy - hgt * 0.8); ctx.lineTo(cx + 1.5 * u, cy - hgt * 0.92); ctx.lineTo(cx + 2 * u, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(160,150,138,0.3)'; ctx.fillRect(cx - 1.6 * u, cy - hgt * 0.8, 0.8 * u, hgt * 0.7); // (the lit side, ashen)
  ctx.fillStyle = '#2a231e'; ctx.beginPath(); ctx.ellipse(cx, cy, 2.4 * u, 1.1 * u, 0, 0, Math.PI * 2); ctx.fill();
  if (hash2(i, j, 915) < 0.5) { ctx.strokeStyle = '#1d1916'; ctx.lineWidth = 0.9 * u; ctx.beginPath(); ctx.moveTo(cx + 0.5 * u, cy - hgt * 0.6); ctx.lineTo(cx + 3.5 * u, cy - hgt * 0.85); ctx.stroke(); } // a burnt branch
}

/** Rain on a battlefield: dark puddles in the big craters in view, coming with the rain and drying out slowly after. */
function drawScarPuddles(ctx, ox, oy, z, v0, v1) {
  if (!S.crater || z < 9) return;
  const W = typeof weatherOn === 'function' && weatherOn() && typeof weatherAt === 'function' ? weatherAt(S.time) : null;
  const want = W && W.kind === 'rain' ? W.k : 0, dt = Math.min(0.1, R.dt || 0);
  R.scarWet = clamp((R.scarWet || 0) + (want > R.scarWet ? dt / 15 : -dt / 90), 0, Math.max(want, R.scarWet || 0));
  const wet = R.scarWet;
  if (wet < 0.02) return;
  const i0 = Math.max(0, Math.floor(v0.x) - 1), i1 = Math.min(S.W - 1, Math.ceil(v1.x) + 1), j0 = Math.max(0, Math.floor(v0.y) - 1), j1 = Math.min(S.H - 1, Math.ceil(v1.y) + 1);
  ctx.save();
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const t = j * S.W + i;
    if ((S.crater[t] >> 4) < 5 || S.terrain[t] !== T_GROUND || S.road[t] || S.bAt[t] || (S.rail && S.rail[t]) || (S.pipe && S.pipe[t])) continue; // (filled in: built over)
    const C = scarCrater(t), x = ox + C.x * z, y = oy + C.y * z + C.r * z * 0.12, r = C.r * z * 0.62;
    ctx.globalAlpha = 0.8 * wet;
    ctx.fillStyle = '#2b3138';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.45 * wet;
    ctx.strokeStyle = '#a9bccb'; ctx.lineWidth = Math.max(1, z * 0.02);
    ctx.beginPath(); ctx.ellipse(x - r * 0.15, y - r * 0.1, r * 0.55, r * 0.3, 0, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
    const ph = (S.time * 1.7 + hash2(i, j, 1)) % 1; // a raindrop's ring
    if (want > 0.2) { ctx.globalAlpha = 0.35 * wet * (1 - ph); ctx.beginPath(); ctx.ellipse(x + (hash2(i, j, 2) - 0.5) * r, y, r * 0.3 * ph, r * 0.2 * ph, 0, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.restore();
}

/** Does a big crater in a tile next to (i, j) spill onto it (so it is painted with scars though it has none of its own)? */
function scarSpill(i, j) {
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && inMap(i + di, j + dj) && S.crater[tIdx(i + di, j + dj)] >= 16) return true;
  return false;
}

/** Is the plant on tile t a stump now (War scars): its ground burned to ash for good, shelled twice, or a big crater in it? */
function scarStump(t) { return S.ash[t] >= SCARS.good || S.crater[t] > 0 || scarBlight(t % S.W, (t / S.W) | 0, true) >= 3; }
/**
 * How many of tile (i, j) and the eight round it are scarred (scorched, burned or cratered): the blight of the fighting
 * there. `lasting`: only the scars that stay (craters, ash), so a stump never grows back as a scorch fades.
 */
function scarBlight(i, j, lasting) {
  let n = 0;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (a >= 0 && b >= 0 && a < S.W && b < S.H) { const u = b * S.W + a; if (S.crater[u] || (lasting ? S.ash[u] > SCARS.light : S.ash[u])) n++; }
  return n;
}

/* ------------------------------------------------------------------ the Sundering Ray */

/*
 * The Sundering Ray (the owner's look B, the Piston Battery; renderer/b/sunder.js, tools/install_sunder.py): its pad
 * and block with the bore tower (sunder@T; under construction sunder-site1@T, then sunder-site2@T), and over it its
 * moving parts, each its own image: the two great rams at three heights (sunder-ram-w-0..2, sunder-ram-e-0..2) and the
 * six ram plates seated or raised (sunder-plate-K-0|1). In code (sunderAnim): winding up, the rams pump in turn and the
 * plates drum one after another, faster as it nears the blow, dust lifting off them, the shot hole glowing and the
 * stacks breathing orange smoke; at the blow the bore charge flashes, the rams slam down and the plates slam in a timed
 * ripple (the far side from the aim first: the delays steer the shock). Then the ripple through the ground
 * (drawSunderGround: a bulge running to the target, cracks behind it, dust along it; on landing the ground heaves in
 * rings, and cracks spread in the circle for SUNDER.scar s), the Quake's warning ring, cracked roads and track, and on
 * cracked buildings and stunned robots their marks (drawSunderAir).
 */
/** Where the Ray's parts are on screen, in tiles from its square's middle (tools/install_sunder.py prints them). */
const SUNDER_MARKS = { plate0: [-1.136, 0.534], plate1: [-0.682, 0.534], plate2: [-0.227, 0.534], plate3: [0.227, 0.534], plate4: [0.682, 0.534], plate5: [1.136, 0.534], ramW: [-0.744, -0.8], ramE: [0.744, -0.8], bore: [0.0, -0.833], top: [0.0, -1.826], stackW: [-1.163, -1.914], stackE: [1.163, -1.914] };
/** Mark k of Ray b on screen, from (cx, cy) its square's middle at s px a tile. */
function sunderMark(k, cx, cy, s) { const m = SUNDER_MARKS[k] || [0, 0]; return { x: cx + m[0] * s, y: cy + m[1] * s }; }

/** The order the plates slam in for Ray b's last blow (0 first): the far side from its aim first. */
function sunderOrder(b) {
  const c = bCentre(b), a = b.sAim ? datan2(b.sAim[1] + 0.5 - c.y, b.sAim[0] + 0.5 - c.x) : 0, ux = Math.cos(a);
  const xs = [0, 1, 2, 3, 4, 5].map((k) => SUNDER_MARKS['plate' + k][0] * ux);
  const sorted = xs.slice().sort((p, q) => p - q);
  return xs.map((v) => sorted.indexOf(v));
}

/**
 * How Ray b's moving parts stand now: { w, e } the rams' heights (0..2), `plates` each 0 or 1, `bore` the shot hole's
 * glow (0..1), `flash` the blow's flash, `smoke` the stacks' breath, `dust` the plates just come down (0..1 each).
 */
function sunderAnim(b) {
  const out = { w: 0, e: 0, plates: [0, 0, 0, 0, 0, 0], dust: [0, 0, 0, 0, 0, 0], bore: 0, flash: 0, smoke: 0 };
  if (!b || !b.built) return out;
  const since = b.sShot !== undefined ? S.time - b.sShot : 99;
  if (b.sOn) {
    const k = clamp((b.sCharge || 0) / sunderTime(b), 0, 1), rate = SUNDER_RATE[0] + (SUNDER_RATE[1] - SUNDER_RATE[0]) * k;
    const ph = sunderPhase(b) % 1;
    out.w = ph < 0.5 ? 2 * Math.sin(Math.PI * ph * 2) : 0;
    out.e = ph >= 0.5 ? 2 * Math.sin(Math.PI * (ph - 0.5) * 2) : 0;
    for (let i = 0; i < 6; i++) {
      const q = ((sunderPhase(b) * 1.5 - i / 6) % 1 + 1) % 1;
      out.plates[i] = q < 0.16 ? 1 : 0;
      out.dust[i] = q >= 0.16 && q < 0.5 ? 1 - (q - 0.16) / 0.34 : 0;
    }
    out.bore = 0.25 + 0.75 * k * (0.65 + 0.35 * Math.sin(R.time * rate * Math.PI * 2));
    out.smoke = 0.4 + k;
  } else if (since >= 0 && since < 3.2) {
    const ord = sunderOrder(b);
    out.w = out.e = since < 0.12 ? 2 : 0;
    for (let i = 0; i < 6; i++) { const d = 0.1 + ord[i] * 0.07; out.plates[i] = since < d ? 1 : 0; out.dust[i] = since >= d && since < d + 1.4 ? 1 - (since - d) / 1.4 : 0; }
    out.bore = since < 1.6 ? 1 - since / 1.6 : 0; out.flash = since < 0.5 ? 1 - since / 0.5 : 0; out.smoke = 1;
  } else if (b.sReload > 0) out.smoke = 0.25;
  return out;
}
/** The rams' strokes a second, from the start of a wind-up to the blow. */
const SUNDER_RATE = [0.55, 2.2];
/** How many strokes Ray b's wind-up has made (its rams' phase): the rate climbing with the charge, integrated. */
function sunderPhase(b) {
  const T = sunderTime(b), c = clamp(b.sCharge || 0, 0, T), a = SUNDER_RATE[0], d = SUNDER_RATE[1] - SUNDER_RATE[0];
  return a * c + d * c * c / (2 * T);
}

function drawSunder(ctx, cx, cy, s, owner, b) {
  const art = artFor('sunder', owner);
  if (!art) { drawSunderPlain(ctx, cx, cy, s, owner, b); return; }
  drawMegaArt(ctx, art, cx, cy, s, b);
  megaNight(ctx, art, cx, cy, s, owner, b);
  const A = sunderAnim(b), night = TOD.active ? TOD.state.lights || 0 : 0;
  // the shot hole's glow under the tower (behind the rams), brightest at the blow
  const bo = sunderMark('bore', cx, cy, s), glow = Math.max(A.bore * (0.45 + 0.55 * night), A.flash);
  if (glow > 0.02) {
    const g = ctx.createRadialGradient(bo.x, bo.y, 0, bo.x, bo.y, s * (0.5 + A.flash * 0.6));
    g.addColorStop(0, `rgba(255,${200 + 55 * A.flash | 0},${120 + 120 * A.flash | 0},${0.85 * glow})`); g.addColorStop(0.5, `rgba(255,120,40,${0.45 * glow})`); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(bo.x, bo.y, s * (0.5 + A.flash * 0.6), s * (0.3 + A.flash * 0.4), 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  // (the rams and plates, as the rest of it, unlit while it's knocked out or offline: drawMegaArt)
  const ram = (k, h) => { const im = ART[`sunder-ram-${k}-${Math.max(0, Math.min(2, Math.round(h)))}`]; if (im) drawMegaArt(ctx, im, cx, cy, s, b); };
  ram('w', A.w); ram('e', A.e);
  for (let i = 0; i < 6; i++) { const im = ART[`sunder-plate-${i}-${A.plates[i]}`]; if (im) drawMegaArt(ctx, im, cx, cy, s, b); }
  // dust lifting off the plates as each comes down
  if (R.clean < 2) for (let i = 0; i < 6; i++) {
    const d = A.dust[i];
    if (d <= 0.02) continue;
    const p = sunderMark('plate' + i, cx, cy, s), r = s * (0.18 + (1 - d) * 0.32);
    ctx.fillStyle = `rgba(196,176,140,${0.42 * d})`;
    for (const dx of [-0.6, 0, 0.6]) { ctx.beginPath(); ctx.ellipse(p.x + dx * r, p.y + s * 0.12 - (1 - d) * s * 0.12, r * 0.7, r * 0.42, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  // the stacks breathe orange smoke (glowing at night)
  if (A.smoke > 0 && R.clean < 2) for (const k of ['stackW', 'stackE']) {
    const p = sunderMark(k, cx, cy, s);
    for (let n = 0; n < 4; n++) {
      const q = ((R.time * 0.45 * (0.6 + A.smoke) + n / 4 + (k === 'stackE' ? 0.37 : 0)) % 1), r = s * (0.08 + q * 0.28);
      const warm = 0.35 + 0.65 * night;
      ctx.fillStyle = `rgba(${150 + 105 * warm | 0},${110 + 30 * warm | 0},${90 - 40 * warm | 0},${0.32 * (1 - q) * Math.min(1, A.smoke)})`;
      ctx.beginPath(); ctx.arc(p.x + Math.sin(q * 5 + n) * s * 0.06, p.y - q * s * 0.9, r, 0, Math.PI * 2); ctx.fill();
    }
    if (night > 0.1) fxGlow(ctx, p.x, p.y, s * 0.16, '#ff8a3a', night * (0.4 + 0.4 * Math.min(1, A.smoke)));
  }
  // the blow: a white-hot flash and a column of dust out of the shot hole
  if (A.flash > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(bo.x, bo.y - s * 0.6, 0, bo.x, bo.y - s * 0.6, s * 1.6);
    g.addColorStop(0, `rgba(255,240,210,${0.7 * A.flash})`); g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g; ctx.fillRect(bo.x - s * 1.6, bo.y - s * 2.2, s * 3.2, s * 3.2); ctx.restore();
  }
  if (b && b.built && b.sShot !== undefined && S.time - b.sShot < 2.5 && S.time >= b.sShot) {
    const q = (S.time - b.sShot) / 2.5, top = sunderMark('top', cx, cy, s);
    ctx.fillStyle = `rgba(170,150,120,${0.35 * (1 - q)})`;
    for (let n = 0; n < 5; n++) { ctx.beginPath(); ctx.arc(top.x + (n - 2) * s * 0.12 * (1 + q), top.y + s * 0.4 - q * s * 1.2 - n * s * 0.05, s * (0.22 + q * 0.4), 0, Math.PI * 2); ctx.fill(); }
  }
}

/** The Ray going up: the pad poured and the shot hole drilled, then the block cast and the tower in scaffolding, then whole. */
function drawSunderSite(ctx, cx, cy, s, owner, b) {
  const st1 = artFor('sunder-site1', owner), st2 = artFor('sunder-site2', owner), whole = artFor('sunder', owner);
  if (!st1 || !st2 || !whole) { drawMegaSite(ctx, 'sunder', cx, cy, s, owner, b); return; }
  const p = b.progress || 0, w = 3 * s, color = PLAYER_COLORS[owner];
  // stage 1 to 45%, stage 2 to 85%, then the finished art rising over it
  const fade = (art, k) => { if (k <= 0) return; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, k); drawArt(ctx, art, cx, cy, s); ctx.globalAlpha = ga; };
  fade(st1, 1);
  fade(st2, (p - 0.4) / 0.1);
  if (p > 0.85) { ctx.save(); ctx.beginPath(); ctx.rect(cx - w * 1.5, cy + w * 0.5 - w * 1.6 * ((p - 0.85) / 0.15), w * 3, w * 3); ctx.clip(); drawArt(ctx, whole, cx, cy, s); ctx.restore(); }
  const bw = w * 0.8;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(cx - bw / 2, cy + w * 0.46, bw, Math.max(3, s * 0.1));
  ctx.fillStyle = color; ctx.fillRect(cx - bw / 2, cy + w * 0.46, bw * p, Math.max(3, s * 0.1));
}

/** The Ray before its art has loaded (or with none): a block with two rams and a tower, and the row of plates. */
function drawSunderPlain(ctx, cx, cy, s, owner, b) {
  const color = PLAYER_COLORS[owner], A = sunderAnim(b);
  ctx.fillStyle = 'rgba(20,14,10,0.3)'; roundRect(ctx, cx - 1.38 * s, cy - 1.3 * s, 2.76 * s, 2.76 * s, s * 0.15); ctx.fill();
  ctx.fillStyle = THEME.hull; roundRect(ctx, cx - 1.38 * s, cy - 1.38 * s, 2.76 * s, 2.76 * s, s * 0.15); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.stroke();
  ctx.fillStyle = THEME.hullHi; ctx.fillRect(cx - 1.25 * s, cy - 1.3 * s, 2.5 * s, 1.1 * s);
  for (const [k, h] of [[-1, A.w], [1, A.e]]) { ctx.fillStyle = '#4f565c'; ctx.beginPath(); ctx.ellipse(cx + k * 0.76 * s, cy - 0.75 * s - h * 0.12 * s, 0.26 * s, 0.2 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#d6762a'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.stroke(); }
  ctx.fillStyle = '#3f454b'; ctx.fillRect(cx - 0.14 * s, cy - 1.9 * s, 0.28 * s, 1.15 * s);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = A.plates[i] ? '#7a838b' : '#4f565c'; ctx.fillRect(cx + (-1.12 + i * 0.45) * s - 0.15 * s, cy + 0.45 * s - A.plates[i] * 0.08 * s, 0.3 * s, 0.3 * s); }
}

/** A deterministic jagged crack from (x, y) at angle a, `len` long, `n` kinks (world tiles): its points. */
function sunderCrack(x, y, a, len, n, seed) {
  const pts = [[x, y]];
  let px = x, py = y;
  for (let k = 1; k <= n; k++) {
    const aa = a + (hash2(seed, k, 931) - 0.5) * 0.9, step = len / n;
    px += Math.cos(aa) * step; py += Math.sin(aa) * step;
    pts.push([px, py]);
  }
  return pts;
}

/** The Ray's marks on the ground: the ripples running out, the heave on landing, the cracks after, cracked roads, the Quake's ring. */
function drawSunderGround(ctx, ox, oy, z, v0, v1) {
  const W = S.sunders || [];
  const night = TOD.active ? TOD.state.lights || 0 : 0;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const line = (pts, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (const [k, p] of pts.entries()) { const X = ox + p[0] * z, Y = oy + p[1] * z; if (k) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); } ctx.stroke(); };
  for (const w of W) {
    if (Math.max(w.x0, w.x1) < v0.x - 20 || Math.min(w.x0, w.x1) > v1.x + 20 || Math.max(w.y0, w.y1) < v0.y - 20 || Math.min(w.y0, w.y1) > v1.y + 20) continue;
    const deep = w.m === 'deep', r = deep ? SUNDER.deep : SUNDER.quake, len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0) || 1;
    const ux = (w.x1 - w.x0) / len, uy = (w.y1 - w.y0) / len, nx = -uy, ny = ux;
    const f = clamp((S.time - w.t) / Math.max(0.001, w.at - w.t), 0, 1), age = S.time - w.at;
    const fade = age > 0 ? clamp(1 - age / SUNDER.scar, 0, 1) : 1;
    // the line of small cracks the ripple left along its path
    const tint = deep ? (night > 0.3 ? 'rgba(170,110,255,A)' : 'rgba(70,52,44,A)') : 'rgba(58,44,34,A)';
    const segs = Math.max(2, Math.floor(len * f / 1.4));
    for (let k = 0; k < segs; k++) {
      const s0 = k * 1.4 + 0.6, off = (hash2(w.id, k, 941) - 0.5) * 0.8;
      if (s0 > len * f) break;
      const px = w.x0 + ux * s0 + nx * off, py = w.y0 + uy * s0 + ny * off;
      line(sunderCrack(px, py, Math.atan2(uy, ux) + (hash2(w.id, k, 943) - 0.5) * 1.4, 0.9, 3, w.id * 97 + k), Math.max(1, z * 0.04), tint.replace('A', (0.55 * fade).toFixed(3)));
    }
    if (!w.done) {
      // the bulge running through the ground: a light crest ahead, its shadow behind, dust lifting at its edges
      const fx = w.x0 + (w.x1 - w.x0) * f, fy = w.y0 + (w.y1 - w.y0) * f, X = ox + fx * z, Y = oy + fy * z, a = Math.atan2(uy, ux);
      ctx.save(); ctx.translate(X, Y); ctx.rotate(a);
      const g = ctx.createLinearGradient(-z * 1.2, 0, z * 0.9, 0);
      g.addColorStop(0, 'rgba(40,28,18,0)'); g.addColorStop(0.45, 'rgba(40,28,18,0.32)'); g.addColorStop(0.7, 'rgba(255,235,190,0.34)'); g.addColorStop(1, 'rgba(255,235,190,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, z * 1.2, z * 1.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = deep ? `rgba(196,140,255,${0.45 + 0.35 * night})` : 'rgba(255,200,120,0.6)'; ctx.lineWidth = Math.max(1.5, z * 0.08);
      ctx.beginPath(); ctx.arc(-z * 0.6, 0, z * 1.3, -0.7, 0.7); ctx.stroke();
      ctx.restore();
    } else if (age >= 0 && age < 3) {
      // landing: the ground heaves in rings out to the circle's edge
      for (let n = 0; n < 3; n++) {
        const q = clamp((age - n * 0.35) / 1.6, 0, 1);
        if (q <= 0 || q >= 1) continue;
        ctx.strokeStyle = deep ? `rgba(200,150,255,${0.55 * (1 - q)})` : `rgba(255,214,150,${0.6 * (1 - q)})`; ctx.lineWidth = Math.max(2, z * (0.4 - n * 0.1) * (1 - q));
        ctx.beginPath(); ctx.arc(ox + w.x1 * z, oy + w.y1 * z, r * q * z, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = `rgba(30,20,12,${0.3 * (1 - q)})`; ctx.lineWidth = Math.max(1.5, z * 0.25 * (1 - q));
        ctx.beginPath(); ctx.arc(ox + w.x1 * z, oy + w.y1 * z, Math.max(0, r * q - 0.4) * z, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (w.done && age >= 0 && fade > 0) {
      // the cracks spreading out from where it landed (growing for a second), and on Strike the Deep the caved-in pits
      const grow = clamp(age / 1.2, 0, 1), n = deep ? 16 : 11;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + hash2(w.id, k, 951) * 0.5, L = r * (0.55 + 0.45 * hash2(w.id, k, 953)) * grow;
        const pts = sunderCrack(w.x1, w.y1, a, L, deep ? 7 : 5, w.id * 131 + k);
        line(pts, Math.max(1.2, z * (deep ? 0.07 : 0.1)), `rgba(34,24,18,${0.6 * fade})`);
        if (hash2(w.id, k, 955) < 0.6) { const m = pts[Math.min(pts.length - 1, 2 + (k % 3))]; line(sunderCrack(m[0], m[1], a + (hash2(w.id, k, 957) < 0.5 ? 0.8 : -0.8), L * 0.3, 3, w.id * 7 + k), Math.max(1, z * 0.05), `rgba(34,24,18,${0.45 * fade})`); }
      }
      if (deep) for (let k = 0; k < 14; k++) {
        const a = hash2(w.id, k, 961) * Math.PI * 2, rr = Math.sqrt(hash2(w.id, k, 962)) * r * 0.95 * grow, px = ox + (w.x1 + Math.cos(a) * rr) * z, py = oy + (w.y1 + Math.sin(a) * rr) * z;
        ctx.fillStyle = `rgba(28,20,16,${0.35 * fade})`; ctx.beginPath(); ctx.ellipse(px, py, z * 0.5, z * 0.3, a, 0, Math.PI * 2); ctx.fill();
        if (night > 0.3) { ctx.fillStyle = `rgba(160,100,255,${0.12 * fade * night})`; ctx.beginPath(); ctx.ellipse(px, py, z * 0.3, z * 0.18, a, 0, Math.PI * 2); ctx.fill(); }
      }
    }
  }
  // Cracked roads and track: dark zigzags across each tile (until a Worker mends them).
  if (S.crk && S.crkN > 0 && z >= 6) {
    const i0 = Math.max(0, Math.floor(v0.x) - 1), i1 = Math.min(S.W - 1, Math.ceil(v1.x) + 1), j0 = Math.max(0, Math.floor(v0.y) - 1), j1 = Math.min(S.H - 1, Math.ceil(v1.y) + 1);
    ctx.strokeStyle = 'rgba(30,24,20,0.75)'; ctx.lineWidth = Math.max(1, z * 0.05);
    ctx.beginPath();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = j * S.W + i;
      if (!S.crk[t]) continue;
      const a = hash2(t, 3, 971) * Math.PI, x = ox + (i + 0.5) * z, y = oy + (j + 0.5) * z, c = Math.cos(a) * z * 0.42, sn = Math.sin(a) * z * 0.42;
      ctx.moveTo(x - c, y - sn); ctx.lineTo(x - c * 0.3 + sn * 0.25, y - sn * 0.3 - c * 0.25); ctx.lineTo(x + c * 0.2 - sn * 0.2, y + sn * 0.2 + c * 0.2); ctx.lineTo(x + c, y + sn);
    }
    ctx.stroke();
  }
  // The Quake's ring, and the aim of a Ray winding up (its own side sees it all the way; everyone, the last SUNDER.warn s).
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].sunder || !b.sOn || !b.sAim) continue;
    const T = sunderTime(b), left = T - (b.sCharge || 0), ours = b.owner === ME || !foes(b.owner, ME), warn = b.sMode === 'quake' && left <= SUNDER.warn;
    if (!ours && !warn) continue;
    const X = ox + (b.sAim[0] + 0.5) * z, Y = oy + (b.sAim[1] + 0.5) * z, r = (b.sMode === 'deep' ? SUNDER.deep : SUNDER.quake) * z;
    if (warn) {
      const p = 0.5 + 0.5 * Math.sin(R.time * (4 + 6 * (1 - left / SUNDER.warn)));
      ctx.fillStyle = `rgba(255,80,40,${0.06 + 0.06 * p})`; ctx.strokeStyle = `rgba(255,90,50,${0.55 + 0.4 * p})`; ctx.lineWidth = Math.max(2, z * 0.12);
      ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = `rgba(255,190,120,${0.35 * p})`; ctx.lineWidth = Math.max(1, z * 0.05); ctx.beginPath(); ctx.arc(X, Y, r * (1 - ((R.time * 0.8) % 1)), 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.setLineDash([z * 0.5, z * 0.3]); ctx.lineDashOffset = -R.time * z;
      ctx.strokeStyle = b.sMode === 'deep' ? 'rgba(190,140,255,0.75)' : 'rgba(255,190,110,0.75)'; ctx.lineWidth = Math.max(1.5, z * 0.07);
      ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
  }
  ctx.restore();
}

/** Over everything standing: dust kicked up along a ripple, cracks on cracked buildings, stunned robots. */
function drawSunderAir(ctx, ox, oy, z) {
  const W = S.sunders || [];
  ctx.save();
  for (const w of W) {
    if (w.done) continue;
    const len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0) || 1, f = clamp((S.time - w.t) / Math.max(0.001, w.at - w.t), 0, 1);
    for (let k = 0; k < 10; k++) {
      const s0 = len * f - k * 0.7;
      if (s0 < 0) break;
      const q = k / 10, px = ox + (w.x0 + (w.x1 - w.x0) * s0 / len) * z, py = oy + (w.y0 + (w.y1 - w.y0) * s0 / len) * z, side = (hash2(w.id, k, 981) - 0.5) * z * 1.4;
      ctx.fillStyle = `rgba(190,168,130,${0.28 * (1 - q)})`;
      ctx.beginPath(); ctx.arc(px - ((w.y1 - w.y0) / len) * side, py + ((w.x1 - w.x0) / len) * side - q * z * 0.5, z * (0.25 + q * 0.4), 0, Math.PI * 2); ctx.fill();
    }
  }
  if (z >= 6) {
    const v0 = viewToWorld(0, 0), v1 = viewToWorld(R.w, R.h);
    ctx.lineCap = 'round';
    for (const b of S.buildings) {
      if (b.dead || !b.crack || b.x < v0.x - 4 || b.x > v1.x + 4 || b.y < v0.y - 4 || b.y > v1.y + 4) continue;
      const F = BDEFS[b.type].foot || 1, x0 = ox + b.x * z, y0 = oy + b.y * z, sz = F * z;
      ctx.strokeStyle = 'rgba(25,18,14,0.7)'; ctx.lineWidth = Math.max(1, z * 0.045);
      for (let k = 0; k < 2 + F; k++) {
        const pts = sunderCrack(b.x + 0.15 + hash2(b.id, k, 991) * (F - 0.3), b.y + F * 0.75, -Math.PI / 2 + (hash2(b.id, k, 993) - 0.5) * 1.2, F * 0.45, 4, b.id * 11 + k);
        ctx.beginPath(); for (const [n, p] of pts.entries()) { if (n) ctx.lineTo(ox + p[0] * z, oy + p[1] * z); else ctx.moveTo(ox + p[0] * z, oy + p[1] * z); } ctx.stroke();
      }
      void x0; void y0; void sz;
    }
    for (const u of S.bots) {
      if (u.dead || u.inside || !(u.stunT > S.time)) continue;
      const x = ox + u.x * z, y = oy + u.y * z - z * 0.55;
      for (let k = 0; k < 3; k++) { const a = R.time * 5 + k * 2.09; ctx.fillStyle = 'rgba(255,230,140,0.9)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * z * 0.22, y + Math.sin(a) * z * 0.08, Math.max(1.2, z * 0.05), 0, Math.PI * 2); ctx.fill(); }
    }
  }
  ctx.restore();
}

/** Aiming the Ray: Strike the Deep's circle anywhere; a Quake's reach round the Ray (all else dimmed) and its circle. */
function drawSunderAim(ctx, ox, oy, z, b) {
  const deep = typeof UI !== 'undefined' && UI.aimMode === 'deep', c = bCentre(b), cx = ox + c.x * z, cy = oy + c.y * z;
  if (!deep) {
    const rr = SUNDER.range * z;
    ctx.save();
    ctx.fillStyle = 'rgba(8,8,12,0.45)'; ctx.beginPath(); ctx.rect(0, 0, R.w, R.h); ctx.arc(cx, cy, rr, 0, Math.PI * 2, true); ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(255,170,100,0.95)'; ctx.lineWidth = Math.max(2, z * 0.08); ctx.setLineDash([z * 0.5, z * 0.3]); ctx.lineDashOffset = -R.time * z;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.restore();
  }
  const sp = R.aim || R.aimHover;
  if (!sp) return;
  const ok = !sunderAimBlocked(b, sp.i, sp.j, deep ? 'deep' : 'quake'), px = ox + (sp.i + 0.5) * z, py = oy + (sp.j + 0.5) * z, r = (deep ? SUNDER.deep : SUNDER.quake) * z;
  // the ray's path through the ground, a dashed line from the bore to the spot
  ctx.save();
  ctx.strokeStyle = ok ? 'rgba(255,207,74,0.7)' : 'rgba(200,200,200,0.4)'; ctx.lineWidth = Math.max(1.5, z * 0.06); ctx.setLineDash([z * 0.25, z * 0.2]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = !ok ? 'rgba(200,200,200,0.12)' : deep ? 'rgba(170,110,255,0.14)' : 'rgba(255,90,50,0.16)';
  ctx.strokeStyle = !ok ? 'rgba(200,200,200,0.8)' : deep ? (R.aim ? '#c690ff' : 'rgba(198,144,255,0.8)') : (R.aim ? '#ff6a3a' : 'rgba(255,140,100,0.85)');
  ctx.lineWidth = Math.max(2, z * 0.07);
  ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // under Strike the Deep's circle, the Murmur's tunnels it would cave in
  if (deep && ok && S.tun) {
    ctx.fillStyle = 'rgba(200,150,255,0.35)';
    const R0 = SUNDER.deep;
    for (let j = sp.j - R0; j <= sp.j + R0; j++) for (let i = sp.i - R0; i <= sp.i + R0; i++) {
      if (!inMap(i, j) || !S.tun[tIdx(i, j)] || dist2(i, j, sp.i, sp.j) > R0 * R0) continue;
      ctx.fillRect(ox + i * z + z * 0.3, oy + j * z + z * 0.3, z * 0.4, z * 0.4);
    }
  }
  const k = Math.max(6, z * 0.6);
  ctx.beginPath(); ctx.moveTo(px - k, py); ctx.lineTo(px + k, py); ctx.moveTo(px, py - k); ctx.lineTo(px, py + k); ctx.stroke();
  ctx.restore();
}

/*
 * The Atmosphere Engines' Storm Fronts (STORM; atmosStormOn): over the spot, a dark cloud turning slowly round its middle
 * (billows on two rings, the inner one faster), its shadow on the ground, a darker rim so its edge reads from far out,
 * and rain under it. At night the cloud is lit a little from inside (blue-grey) so it still reads. It rolls in and
 * breaks up over a few seconds (R.stormK). Everyone sees it.
 */
function drawAtmosStorms(ctx, ox, oy, z) {
  const K = R.stormK || (R.stormK = {}), dt = Math.min(0.25, Math.max(0, R.time - (R.stormT ?? R.time)));
  R.stormT = R.time;
  const night = fxNight(), lite = gfx().fx < 1;
  for (const b of S.buildings) {
    if (b.type !== 'atmos') continue;
    const on = atmosStormOn(b), k0 = K[b.id] || 0, k = on ? Math.min(1, k0 + dt / 3) : Math.max(0, k0 - dt / 2);
    if (k <= 0 || !b.aeStorm) { delete K[b.id]; continue; }
    K[b.id] = k;
    const X = ox + (b.aeStorm[0] + 0.5) * z, Y = oy + (b.aeStorm[1] + 0.5) * z, r = STORM.r * z;
    if (X < -r * 1.6 || X > R.w + r * 1.6 || Y < -r * 1.6 || Y > R.h + r * 1.6) continue;
    ctx.save();
    // the shadow on the ground, and the rim
    const sh = ctx.createRadialGradient(X, Y, r * 0.2, X, Y, r * 1.12);
    sh.addColorStop(0, `rgba(14,18,28,${(night ? 0.28 : 0.42) * k})`); sh.addColorStop(0.82, `rgba(14,18,28,${(night ? 0.22 : 0.34) * k})`); sh.addColorStop(1, 'rgba(14,18,28,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(X, Y, r * 1.12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = night ? `rgba(150,170,210,${0.35 * k})` : `rgba(30,36,50,${0.45 * k})`; ctx.lineWidth = Math.max(1.5, z * 0.12); ctx.setLineDash([z * 0.6, z * 0.35]); ctx.lineDashOffset = R.time * z * 0.4;
    ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    // rain under it: slanted streaks falling all over the circle
    ctx.strokeStyle = night ? `rgba(180,200,230,${0.4 * k})` : `rgba(210,222,240,${0.45 * k})`; ctx.lineWidth = Math.max(1, z * 0.03);
    ctx.beginPath();
    for (let q = 0, N = lite ? 60 : 130; q < N; q++) {
      const a = hash2(b.id, q, 31) * Math.PI * 2, d = Math.sqrt(hash2(b.id, q, 32)) * r * 0.95, f = (R.time * 1.6 + hash2(b.id, q, 33)) % 1;
      const x = X + Math.cos(a) * d + f * z * 0.3, y = Y + Math.sin(a) * d * 0.85 - (1 - f) * z * 1.4;
      ctx.moveTo(x, y); ctx.lineTo(x - z * 0.12, y + z * 0.45);
    }
    ctx.stroke();
    // the cloud: three spiral arms of billows wound round its middle, turning slowly; each billow a darker underside
    // (its shadow side), its body and a paler top, so it reads as heaped cloud seen from above. At night darker, its
    // tops lit a little blue-grey.
    const under = wxCloud(night ? '18,22,34' : '30,34,44'), body = wxCloud(night ? '52,60,82' : '74,80,94'), tops = wxCloud(night ? '112,126,162' : '150,156,168');
    const spin = R.time * 0.11 + b.id * 1.7, arms = 3, per = lite ? 5 : 8;
    const puff = (x, y, w, a) => {
      ctx.globalAlpha = 0.55 * a * k; ctx.drawImage(under, x - w * 0.5 + w * 0.08, y - w * 0.3 + w * 0.12, w, w * 0.62);
      ctx.globalAlpha = 0.7 * a * k; ctx.drawImage(body, x - w * 0.5, y - w * 0.32, w, w * 0.62);
      ctx.globalAlpha = (night ? 0.5 : 0.45) * a * k; ctx.drawImage(tops, x - w * 0.36 - w * 0.08, y - w * 0.3 - w * 0.08, w * 0.72, w * 0.42);
    };
    puff(X, Y - z * 1.6, r * 1.05, 0.9); // (its heart, densest)
    for (let q = per - 1; q >= 0; q--) for (let arm = 0; arm < arms; arm++) {
      const t = (q + 1) / per, a = spin + (arm / arms) * Math.PI * 2 + t * 2.4 + (hash2(b.id, q * 3 + arm, 41) - 0.5) * 0.3;
      const d = r * (0.18 + 0.8 * t), w = r * (0.42 + 0.38 * t) * (0.85 + 0.3 * hash2(b.id, q * 3 + arm, 42));
      puff(X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.8 - z * 1.6, w, 1 - 0.35 * t);
    }
    ctx.globalAlpha = 1;
    // lightning in the cloud now and then at the Garden (looks only: the strike itself is stormBolt's)
    if ((b.aeStage || 0) >= 4) {
      const n = Math.floor(R.time / 3.7 + b.id), ph = R.time / 3.7 + b.id - n;
      if (hash2(b.id, n, 51) < 0.5 && ph < 0.06) { ctx.globalAlpha = k; ctx.globalCompositeOperation = 'lighter'; fxGlow(ctx, X + (hash2(b.id, n, 52) - 0.5) * r, Y - z * 1.6, r * 0.9, '#c8d8ff', 0.5); }
    }
    ctx.restore();
  }
}

/** Aiming a Storm Front: the Engine's own circle kept clear (dimmed ring) and the storm's circle at the pointer. */
function drawStormAim(ctx, ox, oy, z, b) {
  const c = bCentre(b), st = b.aeStage || 2, cx = ox + c.x * z, cy = oy + c.y * z, keep = (ATMOS.r[st - 1] + STORM.r) * z;
  ctx.save();
  ctx.strokeStyle = 'rgba(143,224,138,0.8)'; ctx.fillStyle = 'rgba(143,224,138,0.06)'; ctx.lineWidth = Math.max(2, z * 0.07); ctx.setLineDash([z * 0.5, z * 0.3]);
  ctx.beginPath(); ctx.arc(cx, cy, keep, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  const sp = R.aim || R.aimHover;
  if (sp) {
    const ok = !atmosStormBlocked(b, sp.i, sp.j), px = ox + (sp.i + 0.5) * z, py = oy + (sp.j + 0.5) * z, r = STORM.r * z;
    ctx.fillStyle = ok ? 'rgba(60,70,96,0.3)' : 'rgba(200,200,200,0.12)';
    ctx.strokeStyle = !ok ? 'rgba(200,200,200,0.8)' : R.aim ? '#9fb4e8' : 'rgba(159,180,232,0.85)';
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const k = Math.max(6, z * 0.6);
    ctx.beginPath(); ctx.moveTo(px - k, py); ctx.lineTo(px + k, py); ctx.moveTo(px, py - k); ctx.lineTo(px, py + k); ctx.stroke();
  }
  ctx.restore();
}

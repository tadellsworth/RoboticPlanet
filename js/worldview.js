'use strict';
/*
 * How Ithaca I looks and sounds (js/worldmap.js): many biomes on one map. Each tile is drawn with its own region's ground,
 * cliffs, water and plants, its neighbour's laid over it for a few tiles either side of a border; what belongs to a whole
 * view (the weather, the light, the birds and the wind you hear) goes by the region under the middle of the view
 * (viewBiome). Only for the eye and the ear: the rules ask biomeAt (js/world.js).
 */

/** Tiles either side of a border over which the ground (and, further, the sea's colour) of two regions mix. */
const WORLD_BLEND = { land: 3, sea: 5, near: { polar: 4, tropical: 6 } }; // (near: how far from its own land a region's own water reaches)
/** The regions whose own water looks right as a sea; off any other's shore the sea is the plain one. */
const WORLD_SEA_LOOK = ['desert', 'jungle', 'autumn', 'polar', 'tropical'];

/**
 * R.world, made with the map's first bake (applyBiome) and kept for the game: { of, reg (the regions as drawn, biomeRegion, by their
 * place in BIOME_ORDER), loc (which each tile is drawn with), oth (its neighbour across the nearest border), mix (how much of that, 0..0.5) }.
 */
function worldLook() {
  if (!S || !S.region) return null;
  let L = R.world;
  if (!L || L.of !== S) {
    const N = S.W * S.H, W = S.W, loc = new Uint8Array(N), oth = new Uint8Array(N), mix = new Float32Array(N), sea = WORLD_SEA_LOOK.map((b) => BIOME_ORDER.indexOf(b)), plain = BIOME_ORDER.indexOf('desert');
    for (let t = 0; t < N; t++) { const v = S.region[t] & 31; loc[t] = S.region[t] & WORLD_SEA && !sea.includes(v) ? plain : v; }
    // (The floes only within a few tiles of the ice itself, or a third of the sea was floes; the Shoals' turquoise only round
    // the islands: the open sea lies between the two, so no three waters meet.)
    for (const [b, F] of Object.entries(WORLD_BLEND.near)) {
      const k = BIOME_ORDER.indexOf(b);
      for (let t = 0; t < N; t++) if (S.region[t] === k + WORLD_SEA) {
        const x0 = t % W, y0 = (t / W) | 0, r = F - 1.5 * hash2(x0 >> 1, y0 >> 1, 77);
        let near = false;
        for (let y = Math.max(0, y0 - F); !near && y <= Math.min(S.H - 1, y0 + F); y++) for (let x = Math.max(0, x0 - F); x <= Math.min(W - 1, x0 + F); x++) if (S.region[y * W + x] === k && dist2(x, y, x0, y0) <= r * r) { near = true; break; }
        if (!near) loc[t] = plain;
      }
    }
    const q = [], d = new Uint8Array(N).fill(255), wet = (t) => (S.region[t] & WORLD_SEA ? 1 : 0);
    const nb = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t < N - W) fn(t + W); };
    for (let t = 0; t < N; t++) nb(t, (u) => { if (d[t] === 255 && loc[u] !== loc[t] && wet(u) === wet(t)) { d[t] = 0; oth[t] = loc[u]; q.push(t); } });
    for (let h = 0; h < q.length; h++) nb(q[h], (u) => { const n = d[q[h]] + 1; if (d[u] === 255 && loc[u] === loc[q[h]] && wet(u) === wet(q[h]) && n < (wet(u) ? WORLD_BLEND.sea : WORLD_BLEND.land)) { d[u] = n; oth[u] = oth[q[h]]; q.push(u); } });
    for (let t = 0; t < N; t++) if (d[t] < 255) { const f = 1 - (d[t] + 0.5) / (wet(t) ? WORLD_BLEND.sea : WORLD_BLEND.land); mix[t] = 0.5 * f * f * (3 - 2 * f) + 0.02; }
    // (The nearest to the landing site first: their art is asked for in that order.)
    const L0 = getE(S.players[ME] ? S.players[ME].lander : 0), near = new Map();
    for (let t = 0; t < N; t++) { const e = dist2(t % W, (t / W) | 0, L0 ? L0.x : W / 2, L0 ? L0.y : S.H / 2); if (!near.has(loc[t]) || near.get(loc[t]) > e) near.set(loc[t], e); }
    L = R.world = { of: S, reg: [], loc, oth, mix, order: [...near.keys()].sort((a, b) => near.get(a) - near.get(b)), at: 0, since: 0, want: -1 };
  }
  for (const k of L.order) L.reg[k] = biomeRegion(BIOME_ORDER[k]); // (again at each bake: its art may have come in)
  return L;
}

/** Once a frame, before anything is drawn: which region the view is over. It changes once the camera has been there half a second. */
function worldViewTick() {
  const L = R.world;
  if (!S || !S.region || !L || L.of !== S) return;
  // (Up against the north or the south edge, the middle of the view can't get to the ice, a few rows wide: what is looked at is nearer the edge.)
  const hh = R.h / 2 / R.cam.z, cy = ugFlat(R.cam.y), y = cy + 3 * (Math.max(0, cy + hh - S.H) - Math.max(0, hh - cy)); // (in a cave: the land above it)
  const t = tIdx(clamp(Math.floor(R.cam.x), 0, S.W - 1), clamp(Math.floor(y), 0, S.H - 1)), k = S.region[t] & 31, now = R.time || 0;
  if (k !== L.want) { L.want = k; L.since = now; }
  if (L.view && (BIOME_ORDER[k] === L.view || now - L.since < 0.5)) return;
  L.view = BIOME_ORDER[k];
  const P = L.reg[k] || (L.reg[k] = biomeRegion(L.view));
  R.primaryRegion = P; R.biome = P.biome; R.look = P.look; R.tex = P.tex; THEME = P.theme;
}

/** Draw with region `g`'s palette and textures, then back to what was set. */
function asRegion(g, fn) {
  if (!g || g.tex === R.tex) { fn(); return; }
  const b = R.biome, l = R.look, t = R.tex, th = THEME;
  R.biome = g.biome; R.look = g.look; R.tex = g.tex; THEME = g.theme;
  try { fn(); } finally { R.biome = b; R.look = l; R.tex = t; THEME = th; }
}

/* ------------------------------------------------------------------ the Global War button (Custom Game, #m-gwar) */

/** The map type the Global War is played on: its place in SHAPE_PRESETS. */
const gwarShape = () => SHAPE_PRESETS.findIndex((p) => p.world);
/** What the button sets: the planet, one colony against one, Territories with Supply lines, planetary events, the day and night, moving (js/skies.js), and local storms. All of it can be changed after. */
const GWAR = { mode: 'versus', players: 2, teams: 0, shapeRnd: 0, biomeRnd: 0, biome2: null, victory: 'territories', supply: 1, events: 1, moving: 1, storms: 1, nuke: 1, mega: 1 }; // (moving, storms: Moving night and Local storms)
/** Is the menu set for a Global War (the map and its Victory: the rest is a matter of taste)? */
function gwarOn() { const m = UI.menu; return m.mode === 'versus' && !m.shapeRnd && !!(SHAPE_PRESETS[m.shape || 0] || {}).world && m.victory === 'territories'; }
/** Pressed: everything set for it; pressed again: what was set before. */
function gwarPress() {
  const m = UI.menu;
  if (gwarOn()) {
    const b = UI.gwarBack || { shape: 0, victory: 'capture', events: 0 };
    Object.assign(m, b); UI.gwarBack = null;
  } else {
    const keep = {};
    if (m.mode !== 'versus') setMenuMode('versus');
    for (const k of [...Object.keys(GWAR), 'shape']) keep[k] = m[k];
    UI.gwarBack = keep;
    Object.assign(m, GWAR, { shape: gwarShape() });
    if (todStored() !== 'cycle') setTodMode('cycle');
  }
  sfx('click'); syncMenu(); saveSettings();
}
function gwarInit() {
  const b = $('m-gwar');
  if (b) b.onclick = gwarPress;
}
function syncGwar() {
  const b = $('m-gwar'), on = gwarOn();
  if (!b) return;
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  $('m-gwar-go').textContent = on ? 'Ready' : 'Set up';
  drawThumbOnce($('m-gwar-map'), 'gwar:' + artCount(), drawGwarMap);
}
/** The planet from the atlas, flat: each region in its own ground's colour on a dark sea, the coasts lit. */
function drawGwarMap(cv) {
  const { ctx, w, h } = fitCanvas(cv), A = worldLayout(), C = { w: A.W, h: A.H }, G = document.createElement('canvas'), k = 2;
  if (!w || !h) return;
  G.width = C.w * k; G.height = C.h * k;
  const g = G.getContext('2d'), at = (x, y) => (y < 0 || y >= C.h || x < 0 || x >= C.w || !A.land[y * C.w + x] ? -1 : A.terr[y * C.w + x]);
  const cols = A.list.map((t) => { const l = CONT_REGIONS[t.reg] && biomeLook(CONT_REGIONS[t.reg][1]); return (l && l.mm && l.mm.ground) || [150, 130, 110]; });
  for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) {
    const v = at(x, y), t = y * C.w + x;
    if (v < 0) continue;
    // (Lit from the north west, as the atlas is: the ranges stand up.)
    const c = cols[v], shore = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)], up = x && y ? A.high[t] - A.high[t - C.w - 1] : 0, f = A.river[t] ? 0.6 : (shore.includes(-1) ? 1.3 : shore.some((q) => q !== v) ? 0.7 : 0.95) + clamp(up * 0.09, -0.3, 0.35);
    g.fillStyle = `rgb(${c.map((q) => Math.min(255, Math.round(q * f))).join(',')})`; g.fillRect(x * k, y * k, k, k);
  }
  ctx.fillStyle = '#0a1a2b'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120,170,220,0.12)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let q = 1; q < 6; q++) { ctx.moveTo((w * q) / 6, 0); ctx.lineTo((w * q) / 6, h); }
  for (let q = 1; q < 3; q++) { ctx.moveTo(0, (h * q) / 3); ctx.lineTo(w, (h * q) / 3); }
  ctx.stroke();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(G, 0, 0, w, h);
}

/* ------------------------------------------------------------------ the landing: where you are, where they are, what lies between */

/** The seas between two continents, by which two (LORE.md). */
const WORLD_SEAS = { '0,1': 'the Warm Sea', '1,2': 'the Narrows', '0,2': 'the Long Sea' };
/** Colony p's landing site: { name ('the Terraces'), region ('Steamwells'), cont }; null off Ithaca I. */
function worldSite(p) {
  const k = S.region && S.world.home[p], t = Number.isInteger(k) && CONT_TERR[k];
  return t ? { name: t[1], region: CONT_REGIONS[t[2]][0], cont: WORLD_LAND[t[2]] } : null;
}
function worldLog() { const a = worldSite(ME); return `${NARRATOR.start}${a ? ` Landing site: ${a.name}, ${a.region}.` : ''}`; }
function worldBriefing() {
  const a = worldSite(ME), b = worldSite(ME ? 0 : 1);
  if (!a) return 'Your bots have landed.';
  if (S.mode === 'colony' || !b) return `Your bots have landed at ${a.name}. The rest of Ithaca I is empty ground with names on it. Build, expand and make this planet home.`;
  const sea = WORLD_SEAS[[a.cont, b.cont].sort().join(',')] || 'the sea';
  return `Your bots have landed at ${a.name}. A rival colony, ${callsign(ME ? 0 : 1, true)}, landed at ${b.name}, across ${sea}. Settle your own continent first, then build a Port on the shore: robots cross by Ferry, goods by Container Ship.`;
}

'use strict';
/*
 * The water of the natural ground (js/land-look.js), its lava, its light at night and its frost: looks only, and only where that
 * ground is on (R.land). What gave the tiles away beside it was pictures four tiles wide laid over and over. The pictures are
 * art/biomes/<biome>/land-{water,float,glow,water-glow,frost}.webp, land-lava-life and land-ice (renderer/terrain/land_water.py), sent for with the ground's.
 *
 * - The lake: a face of small waves, joined up, with nothing in it large enough to be known again (lakePaint). Over it lies one small
 *   picture of the whole map (lakeDeep): pale and clear along the shores, dark out in the middle, ruffled here and calm there. It comes
 *   from the lake itself and from noise of the place, so no two reaches are alike. What floats on it (ice, weed, leaves) is strewn by the place.
 * - All of that is painted into the baked ground. What moves is what moved before (the sparkle, the foam, the ripples).
 * - How deep a tile lies is settled when the map is baked and stays: so a sharp piece painted later fits its neighbours, whatever was dammed since.
 * - Lava: one picture 16 tiles wide in place of 4 (drawLavaFlow and drawLavaLife take its width from lavaArt).
 * - The light at night (glowTiles) and the frost of the morning (natFrost) are cut along the same outlines as the ground.
 */
const LAKE = {
  q: 3,          // samples a tile of the whole-map pictures
  thaw: 1500,    // ms in which the morning's frost goes over from the small picture to its own
  far: 9,        // how far from land it still gets deeper (tiles)
  water: ['desert', 'jungle', 'autumn', 'savanna', 'tropical', 'springs', 'swamp', 'polar', 'hollow', 'lunar', 'alien', 'volcanic', 'emerald'],
  float: ['polar', 'swamp', 'jungle', 'autumn'], glow: ['alien', 'volcanic', 'hollow'], frost: ['polar', 'lunar', 'autumn'],
  wide: { lunar: 16, alien: 16, volcanic: 16, ice: 16 }, // tiles a picture is wide (all others 8)
  /*
   * per biome: near: the colour of the shallows, how strong, how far out it reaches (tiles); deep: the colour of the depths, how strong,
   * how far out it takes to get there; wind: the paler, ruffled reaches; calm: the darker, smooth ones; hue: a second colour of the water, in places.
   */
  look: {
    desert: { near: [128, 184, 170, 0.38, 1.8], deep: [10, 56, 90, 0.40, 4.2], wind: [160, 214, 216, 0.15], calm: [10, 58, 80, 0.18], hue: [44, 150, 138, 0.20] },
    jungle: { near: [128, 176, 132, 0.32, 1.9], deep: [10, 50, 58, 0.38, 3.8], wind: [160, 200, 182, 0.12], calm: [12, 46, 44, 0.18], hue: [74, 120, 70, 0.26] },
    autumn: { near: [124, 152, 140, 0.30, 1.9], deep: [10, 40, 64, 0.36, 3.8], wind: [160, 190, 202, 0.13], calm: [14, 38, 54, 0.18], hue: [92, 96, 74, 0.22] },
    savanna: { near: [140, 130, 96, 0.34, 1.1], deep: [14, 34, 44, 0.42, 3.4], wind: [172, 200, 206, 0.20], calm: [16, 34, 42, 0.24], hue: [64, 86, 74, 0.24] },
    tropical: { near: [158, 226, 200, 0.58, 2.1], deep: [4, 74, 126, 0.46, 4.0], wind: [188, 240, 236, 0.13], calm: [8, 92, 124, 0.18], hue: [60, 196, 172, 0.26] },
    springs: { near: [190, 222, 190, 0.48, 1.8], deep: [8, 100, 126, 0.40, 3.4], wind: [206, 246, 234, 0.12], calm: [10, 104, 112, 0.16], hue: [120, 206, 150, 0.24] },
    swamp: { near: [104, 96, 62, 0.30, 1.8], deep: [14, 20, 24, 0.32, 3.6], wind: [130, 146, 144, 0.16], calm: [12, 18, 20, 0.24], hue: [66, 62, 34, 0.26] },
    polar: { near: [110, 176, 198, 0.42, 1.4], deep: [8, 32, 60, 0.50, 4.0], wind: [150, 192, 214, 0.12], calm: [10, 34, 58, 0.18], hue: [40, 110, 130, 0.22] },
    hollow: { near: [70, 66, 112, 0.28, 1.6], deep: [8, 9, 24, 0.30, 3.4], wind: [82, 78, 128, 0.14], calm: [5, 6, 14, 0.24], hue: [30, 58, 84, 0.26] },
    lunar: { near: [176, 194, 210, 0.22, 1.1], deep: [30, 60, 100, 0.44, 3.6], wind: [198, 208, 218, 0.22], calm: [44, 66, 90, 0.22], hue: [122, 158, 176, 0.24] },
    alien: { near: [196, 104, 170, 0.28, 1.5], deep: [80, 20, 88, 0.34, 3.8], wind: [226, 148, 206, 0.12], calm: [84, 24, 84, 0.18], hue: [120, 40, 150, 0.30] },
    ice: { near: [206, 224, 236, 0.22, 0.9], deep: [84, 128, 156, 0.26, 2.6], wind: [234, 242, 248, 0.34], calm: [82, 126, 154, 0.30], hue: [150, 192, 208, 0.22] }, // (the river of The Hard Crossing in winter)
  },
};
const _lakeArt = {};
/** Send for the pictures of biome b's water, its light and its frost. */
function lakeArt(b) {
  const get = (key, file, of = b) => { if (!_lakeArt[key]) { _lakeArt[key] = 1; landFetch(key, `biomes/${of}/${file}.webp`); } return landGot(key); };
  let ok = !LAKE.water.includes(b) || get('water-nl-' + b, 'land-water');
  if (LAKE.float.includes(b)) ok = get('water-float-nl-' + b, 'land-float') && ok;
  if (LAKE.glow.includes(b)) { ok = get('ground-glow-nl-' + b, 'land-glow') && ok; ok = get('water-glow-nl-' + b, 'land-water-glow') && ok; }
  if (b === 'volcanic' || lavaAnywhere()) { ok = get('water-nl-volcanic', 'land-water', 'volcanic') && ok; ok = get('lava-life-nl', 'land-lava-life', 'volcanic') && ok; }
  if (LAKE.frost.includes(b)) get('frost-nl-' + b, 'land-frost');
  if (S && frostMap(S.settings)) ok = get('water-nl-ice', 'land-ice', 'polar') && ok;
  return ok;
}
// The ground asks for its pictures (landArt), and for its water's (landWater, landLavaPic) as a picture four tiles wide: it is given these.
{
  const art = landArt; landArt = (b) => { const mine = lakeArt(b); return art(b) && mine; };
  const water = landWater; landWater = (px) => { const b = R.land.b; return ART['water-nl-' + b] ? { lake: b, px } : water(px); };
  if (typeof landLavaPic === 'function') { const lava = landLavaPic; landLavaPic = (px) => (ART['water-nl-volcanic'] ? { lake: 'volcanic', px } : lava(px)); }
  if (typeof landIce === 'function') { const ice = landIce; landIce = (px) => (ART['water-nl-ice'] ? { lake: 'ice', px } : ice(px)); }
  const warm = landWarm; landWarm = (id) => warm(id) || lakeWarm(id);
  const tiles = landTiles; landTiles = (ctx, c, per, i0, j0, i1, j1) => { if (c.lake) lakePaint(ctx, c.lake, c.px, i0, j0, i1, j1, tiles); else tiles(ctx, c, per, i0, j0, i1, j1); };
}

/* ------------------------------------------------------------------ the lake */

/** The picture ART[key], n pixels a side (kept: landPic). */
function lakeScaled(key, n) { return landPic(key + n, () => { const c = landCanvas(n, n), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(ART[key].img, 0, 0, n, n); return c; }); }
/** Water picture b over tiles i0..i1 x j0..j1, with its depth and what floats on it. */
function lakePaint(ctx, b, px, i0, j0, i1, j1, tiles) {
  const im = ART['water-nl-' + b].img, per = LAKE.wide[b] || 8;
  tiles(ctx, im.width <= per * px ? im : lakeScaled('water-nl-' + b, per * px), per, i0, j0, i1, j1);
  const L = LAKE.look[b]; if (!L) return;
  const c = lakeDeep(b), q = LAKE.q, was = ctx.imageSmoothingQuality;
  ctx.save(); ctx.beginPath(); ctx.rect(i0, j0, i1 - i0, j1 - j0); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, -1 / q, -1 / q, c.width / q, c.height / q); // (the whole of it each time, cut to the place: so pieces painted apart fit)
  ctx.imageSmoothingQuality = was;
  if (ART['water-float-nl-' + b]) lakeStrew(ctx, b, i0, j0, i1, j1);
  ctx.restore();
}
/** Before piece `id` of the map is painted (landWarm): one of the things its lakes are painted with, for the whole map at once. False when they're all there. */
function lakeWarm(id) {
  const G = R.land, n = LAND.piece, on = new Set([0]); if (!(G.any & 1 << O_WATER)) return false;
  if (G.at) { on.clear(); for (let j = (id >> 12) * n; j < Math.min(G.H, (id >> 12) * n + n); j++) for (let i = id % 4096 * n; i < Math.min(G.W, id % 4096 * n + n); i++) { const t = j * G.W + i; on.add(G.at[t]); if (G.mx[t]) on.add(G.ot[t]); } }
  for (const l of on) { const b = G.looks[l].b; if (!ART['water-nl-' + b] || !LAKE.look[b]) continue; if (!G.far) { lakeFar(); return true; } if (!(G.lakes && G.lakes[b])) { lakeDeep(b); return true; } if (ART['water-float-nl-' + b] && !(G.afloat && G.afloat[b])) { lakeAfloat(b); return true; } }
  return false;
}
/** How far each tile lies from the land, in tiles (its middle to the shore; land less than 0), as the map was when it was baked. */
function lakeFar() {
  const G = R.land; if (G.far) return G.far;
  const W = G.W, H = G.H, N = W * H, F = G.far = new Float32Array(N), D = 1, E = 1.414, tide = S.tidal && !frostMap(S.settings), ice = S.tidal && !tide; // (flats count as land; a river that freezes, as the river it is)
  for (let t = 0; t < N; t++) F[t] = (S.terrain[t] === T_WATER && !(tide && S.tidal[t])) || (ice && S.tidal[t]) ? LAKE.far + 0.5 : 0;
  for (let j = 0, t = 0; j < H; j++) for (let i = 0; i < W; i++, t++) { if (!F[t]) continue; let v = F[t]; if (i) v = Math.min(v, F[t - 1] + D); if (j) { v = Math.min(v, F[t - W] + D); if (i) v = Math.min(v, F[t - W - 1] + E); if (i < W - 1) v = Math.min(v, F[t - W + 1] + E); } F[t] = v; }
  for (let j = H - 1, t = N - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--, t--) { if (!F[t]) continue; let v = F[t]; if (i < W - 1) v = Math.min(v, F[t + 1] + D); if (j < H - 1) { v = Math.min(v, F[t + W] + D); if (i < W - 1) v = Math.min(v, F[t + W + 1] + E); if (i) v = Math.min(v, F[t + W - 1] + E); } F[t] = v; }
  for (let t = 0; t < N; t++) F[t] -= 0.5;
  return F;
}
/** The same at any point. */
function lakeAt(x, y) {
  const F = lakeFar(), W = R.land.W, H = R.land.H, u = clamp(x - 0.5, 0, W - 1.001), v = clamp(y - 0.5, 0, H - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, t = j * W + i;
  return (F[t] * (1 - a) + F[t + 1] * a) * (1 - b) + (F[t + W] * (1 - a) + F[t + W + 1] * a) * b;
}
/** Large soft noise over the whole map, one value a tile and one more each way: about -0.5 .. 0.5. */
function lakeSwell(sx, sy, seed, oct) {
  const w = R.land.W + 2, h = R.land.H + 2, o = new Float32Array(w * h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) o[k] = fbm(i / sx + 0.37, j / sy + 0.61, seed, oct) - 0.5;
  return o;
}
/** One small picture of the whole map, LAKE.q samples a tile and a sample round its edge: what the water's depth and the wind lay over biome b's water. */
function lakeDeep(b) {
  const G = R.land, K = G.lakes || (G.lakes = {}); if (K[b]) return K[b];
  const { near, deep, wind, calm, hue } = LAKE.look[b], q = LAKE.q, W = G.W, H = G.H, w = W * q + 2, h = H * q + 2, F = lakeFar(), c = K[b] = landCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  const A = lakeSwell(7.5, 6, 6401, 3), B = lakeSwell(12, 9, 6402, 3), sw = W + 2, NS = landNoise(), nn = NS.n;
  let r = 0, e = 0, l = 0, a = 0;
  const lay = (C, k) => { if (k <= 0.004) return; const r2 = a * (1 - k), o = k + r2; r = (C[0] * k + r * r2) / o; e = (C[1] * k + e * r2) / o; l = (C[2] * k + l * r2) / o; a = o; };
  for (let y = 0, o = 0; y < h; y++) {
    const Y = clamp((y - 0.5) / q, 0, H), v = clamp(Y - 0.5, 0, H - 1.001), j = v | 0, fy = v - j, ty = Math.min(H - 1, Y | 0);
    for (let x = 0; x < w; x++, o += 4) {
      const X = clamp((x - 0.5) / q, 0, W), u = clamp(X - 0.5, 0, W - 1.001), i = u | 0, fx = u - i, t = j * W + i, tx = Math.min(W - 1, X | 0);
      // (dry land, and no water next to it: nothing)
      if (F[t] < 0 && F[t + 1] < 0 && F[t + W] < 0 && F[t + W + 1] < 0 && F[ty * W + tx] < 0) continue;
      const mix = (P, s, k) => (P[k] * (1 - fx) + P[k + 1] * fx) * (1 - fy) + (P[k + s] * (1 - fx) + P[k + s + 1] * fx) * fy;
      const n1 = mix(A, sw, j * sw + i), n2 = mix(B, sw, j * sw + i), at = (k, ax) => NS.A[(((Y * k * LAND.Q) | 0) % nn) * nn + (((X * k * ax * LAND.Q + 211 * k) | 0) % nn)];
      const n3 = at(0.41, 0.62), n4 = at(1.13, 0.7); // (-1 .. 1; about two tiles and half a tile across, drawn out along the wind)
      const z = Math.max(0, mix(F, W, t) * (1 + 0.9 * n1) + 0.30 * n3), out = 1 - Math.exp(-Math.max(0, z - 0.7) / deep[4]);
      r = e = l = a = 0; const P = G.pond; if (landPool(t) || landPool(t + 1) || landPool(t + W) || landPool(t + W + 1)) { lay(near, near[3] * 0.25); lay(deep, deep[3] * 0.32); d[o] = r; d[o + 1] = e; d[o + 2] = l; d[o + 3] = 255 * a + 0.5; continue; } // (a pool is all near its shore: it would be nothing but shallows. Its bank and its middle are in the light's picture: landRelief)
      lay(hue, hue[3] * smoothstep01(clamp((n2 - 0.01) / 0.22, 0, 1)));
      const tarn = P[t] >= LAND_BROAD || P[t + 1] >= LAND_BROAD || P[t + W] >= LAND_BROAD || P[t + W + 1] >= LAND_BROAD ? smoothstep01(clamp(z / 0.45, 0, 1)) : 0; // (a pond two tiles wide has a deep middle of its own: by a lake's measure it would be a pale shallow from bank to bank)
      lay(deep, deep[3] * Math.max(out, 0.5 * tarn) * (1 + 0.7 * n2));
      const g2 = n1 * 0.9 + 0.20 * n3 + 0.05 * n4;
      lay(calm, calm[3] * smoothstep01(clamp(-g2 / 0.34, 0, 1)));
      lay(wind, wind[3] * smoothstep01(clamp(g2 / 0.34, 0, 1)) * (0.4 + 0.6 * out));
      const wide = near[4] * (0.55 + 1.5 * clamp(0.5 + 1.3 * n2 + 0.35 * n3, 0, 1)); // (here a beach that shelves far out, there one that drops off)
      lay(near, near[3] * (1 - 0.5 * tarn) * (0.70 + 0.45 * n3) * Math.exp(-((z / wide) ** 1.3)));
      d[o] = r; d[o + 1] = e; d[o + 2] = l; d[o + 3] = 255 * a + 0.5;
    }
  }
  g.putImageData(im, 0, 0); return c;
}
/** What floats on biome b's water in tiles i0..i1 x j0..j1 (its cells are land-float's: three rows large to small, a fourth of its own). */
function lakeStrew(ctx, b, i0, j0, i1, j1) {
  const im = ART['water-float-nl-' + b].img, Z = im.width / 8, L = lakeAfloat(b), at = [];
  for (let c = Math.max(0, j0 - 1) >> 3; c <= j1 >> 3; c++) for (let a = Math.max(0, i0 - 1) >> 3; a <= i1 >> 3; a++) for (const f of L.get(c * 4096 + a) || []) if (f.x + f.s / 2 > i0 && f.x - f.s / 2 < i1 && f.y + f.s / 2 > j0 && f.y - f.s / 2 < j1) at.push(f);
  at.sort((p, q) => p.n - q.n); // (always laid in the same order, whichever piece is painted)
  for (const f of at) ctx.drawImage(im, f.v * Z, f.row * Z, Z, Z, f.x - f.s / 2, f.y - f.s / 2, f.s, f.s);
}
/** All that floats on biome b's water, strewn once a bake: 8 x 8 blocks of { x, y, s: size, row, v: its cell, n: its place in the order }. */
function lakeAfloat(b) {
  const G = R.land, K = G.afloat || (G.afloat = {}); if (K[b]) return K[b];
  const M = K[b] = new Map(), W = G.W, H = G.H, F = lakeFar(), h = (i, j, k) => hash2(i * 5 + 3, j * 7 + 11, 6500 + k); let n = 0;
  const put = (x, y, s, row, v) => { const id = (y >> 3) * 4096 + (x >> 3); let L = M.get(id); if (!L) M.set(id, L = []); L.push({ x, y, s, row, v: v * 8 | 0, n: n++ }); };
  // where it gathers, one value a tile: about -0.5 .. 0.5, in drifts as the wind lays them
  const D = new Float32Array(W * H); for (let j = 0, t = 0; j < H; j++) for (let i = 0; i < W; i++, t++) if (F[t] > 0) D[t] = fbm(i / 6.5 + 9, j / 4.6 + 4, 6410, 3) - 0.5 + 0.5 * (fbm(i / 2.2, j / 1.7, 6411, 2) - 0.5);
  if (b === 'polar') { // the pack: plates of every size close together where it has drifted up, open water between, a stray one here and there
    const near = new Map(), key = (x, y) => (y >> 1) * 4096 + (x >> 1);
    const free = (x, y, r) => { for (let c = (y >> 1) - 1; c <= (y >> 1) + 1; c++) for (let a = (x >> 1) - 1; a <= (x >> 1) + 1; a++) for (const f of near.get(c * 4096 + a) || []) if ((f[0] - x) ** 2 + (f[1] - y) ** 2 < (f[2] + r) ** 2) return false; return true; };
    [[1.9, 0.10, 0, 0.30], [1.35, 0.06, 0, 0.55], [0.92, 0.03, 1, 1], [0.62, 0, 2, 2], [0.40, -0.03, 2, 3], [0.26, -0.05, 2, 4]].forEach(([size, from, row, tries], k) => {
      for (let j = 0, t = 0; j < H; j++) for (let i = 0; i < W; i++, t++) { if (F[t] < 0.35) continue; for (let q = 0; q < Math.ceil(tries); q++) {
        const z = 100 + k * 40 + q * 5, u = h(i, j, z); if (tries < 1 && u > tries) continue;
        const x = i + h(i, j, z + 1), y = j + h(i, j, z + 2), s = size * (0.80 + 0.36 * h(i, j, z + 3)), r = s * 0.40;
        if (D[t] - 0.16 * Math.exp(-Math.max(0, F[t] - 1) / 1.1) < from && !(k > 1 && h(i, j, z + 4) < 0.012)) continue; // (thinner along the land, white itself: the shore must be seen)
        if (lakeAt(x, y) < r + 0.24 || !free(x, y, r + 0.015)) continue;
        const e = key(x, y); let L = near.get(e); if (!L) near.set(e, L = []); L.push([x, y, r]); put(x, y, s, row, u * 7 % 1);
      } }
    });
    for (let j = 0, t = 0; j < H; j++) for (let i = 0; i < W; i++, t++) if (F[t] > 0.6 && D[t] > 0.02 && h(i, j, 7) < 0.45) { const x = i + h(i, j, 5), y = j + h(i, j, 6); if (lakeAt(x, y) > 0.6 && free(x, y, 0.16)) put(x, y, 0.55 + 0.35 * h(i, j, 8), 3, h(i, j, 9)); } // (the broken ice between them)
    return M;
  }
  // (on Ithaca I the wide water is the sea: weed and lilies keep to its rivers, creeks and ponds, where no water within a few tiles is far from land)
  const sea = R.world && b !== 'autumn' ? (t) => { const x = t % W, y = (t / W) | 0; for (let j = Math.max(0, y - 4); j <= Math.min(H - 1, y + 4); j++) for (let i = Math.max(0, x - 4); i <= Math.min(W - 1, x + 4); i++) if (F[j * W + i] > 2) return true; return false; } : null;
  const leaf = b === 'autumn', lily = b === 'jungle' || b === 'emerald' ? 0.30 : 0.14, sparse = leaf ? 0.10 : b === 'swamp' ? 0.13 : 0.17;
  for (let j = 0, t = 0; j < H; j++) for (let i = 0; i < W; i++, t++) {
    if (F[t] < 0 || (sea && (G.at && G.looks[G.at[t]].b !== b || sea(t)))) continue;
    for (let q = 0; q < 2; q++) {
      const x = i + h(i, j, 20 + q * 10), y = j + h(i, j, 21 + q * 10), u = h(i, j, 22 + q * 10), v = h(i, j, 23 + q * 10), s = h(i, j, 24 + q * 10), k = D[t] + 0.13 * Math.exp(-Math.max(0, F[t] - 0.5) / 2.2) - sparse;
      if (leaf) { if (u < 3.2 * k) put(x, y, 0.9 + 0.5 * s, k > 0.17 ? (u < 0.3 ? 0 : 1) : 2, v); else if (u > 0.93) put(x, y, 1, 3, v); continue; }
      if (k < 0.01 || lakeAt(x, y) < 0.45) continue; // (it keeps off the very edge, so the shore's own line is always seen)
      if (u < lily) put(x, y, 0.8 + 0.4 * s, 3, v); else if (u < 0.25 + 2.6 * k) put(x, y, (k > 0.16 ? 1.4 : 1.0) + 0.5 * s, k > 0.16 ? 0 : k > 0.08 ? 1 : 2, v);
    }
  }
  return M;
}

/* ------------------------------------------------------------------ Flood season */

/*
 * Flood season's water (pevFlood, js/planetev.js) over the natural ground. Each block of 8 x 8 tiles that gets any has one picture of it, made
 * when it is first seen and kept till the water goes: the region's own water, brown with silt and thin enough to see the drowned grass
 * through. It joins the river without an edge, ends on the open ground in a bent line of its own with the wash along it, and against rock and higher
 * ground at their drawn outlines, at the foot of their faces. The warning is the same shape as a pale blue film, a little brighter along its edge.
 */
const SPATE = { q: 16, ms: 4, deep: 0.76, silt: [122, 102, 68], muddy: 0.46, wash: [222, 226, 206], film: [96, 172, 220] };

/** Draw the flood F (S.fs), up by `up` (0 to 1), or the warning of it (up 0). */
function lakeSpate(ctx, ox, oy, z, F, up) {
  const G = R.land, W = G.W, H = G.H; let M = R.spate;
  if (!M || M.of !== S || M.G !== G || (M.tiles !== F.tiles && (M.tiles.length !== F.tiles.length || M.tiles.some((t, k) => t !== F.tiles[k])))) { const on = new Uint8Array(W * H); for (const t of F.tiles) on[t] = 1; M = R.spate = { of: S, G, tiles: F.tiles, on, up: 0, film: new Map(), pics: new Map() }; }
  M.tiles = F.tiles; M.up = up; M.late = 0; const kept = up ? M.pics : M.film, d = R.dpr || 1, at = (v) => Math.round(v * d) / d;
  // (a few a frame, and always one, however long it takes to draw those that are there; late: some are still to come)
  let left = SPATE.ms; const make = (to, id, a, b, film) => { const t = performance.now(); let c; if (landReady(a, b, t + left)) to.set(id, c = lakeSpatePic(M, a, b, film)); left -= performance.now() - t; return c; };
  const a0 = Math.max(0, Math.floor(-ox / z)) >> 3, b0 = Math.max(0, Math.floor(-oy / z)) >> 3, a1 = Math.min(W - 1, Math.floor((R.w - ox) / z)) >> 3, b1 = Math.min(H - 1, Math.floor((R.h - oy) / z)) >> 3;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = up ? smoothstep01(up) : 0.62 + 0.3 * Math.sin(R.time * 3);
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
    const id = b * 4096 + a; let c = kept.get(id);
    if (c === undefined && left > 0) c = make(kept, id, a, b, !up); if (c === undefined) { M.late = 1; continue; }
    if (!up && !M.late && left > 0 && !M.pics.has(id)) make(M.pics, id, a, b, false); // (while it is only a warning the flood's own pictures are made ready)
    if (!c) continue; const x = at(ox + a * 8 * z), y = at(oy + b * 8 * z), w = c.width - 2, h = c.height - 2;
    ctx.drawImage(c, 1, 1, w, h, x, y, at(ox + (a * 8 + w / SPATE.q) * z) - x, at(oy + (b * 8 + h / SPATE.q) * z) - y);
  }
  // A few ripples, drifting along and dying away.
  if (up && z >= 14) {
    const L = [new Path2D(), new Path2D(), new Path2D()], i0 = Math.max(0, Math.floor(-ox / z)), i1 = Math.min(W - 2, Math.ceil((R.w - ox) / z)), j1 = Math.min(H - 1, Math.ceil((R.h - oy) / z));
    for (let j = Math.max(0, Math.floor(-oy / z)); j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = j * W + i; if (!M.on[t] || !M.on[t + 1]) continue;
      const n = R.time * 0.16 + hash2(t, 7, 41), turn = Math.floor(n), f = n - turn, u = hash2(t, turn, 42), v = hash2(turn, t, 43), s = Math.sin(f * Math.PI); if (u > 0.55) continue;
      const x = ox + (i + 0.2 + u + f * 0.3) * z, y = oy + (j + 0.2 + 0.6 * v) * z, w = z * (0.16 + 0.2 * v); const P = L[Math.min(2, (s * 3) | 0)]; P.moveTo(x, y); P.quadraticCurveTo(x + w / 2, y - z * 0.03, x + w, y);
    }
    ctx.strokeStyle = 'rgb(206,216,206)'; ctx.lineWidth = Math.max(1, z * 0.03); ctx.lineCap = 'round'; L.forEach((P, k) => { ctx.globalAlpha = up * (0.08 + 0.1 * k); ctx.stroke(P); });
  }
  ctx.restore();
}
/** How far the flood is up at point (x, y), where the shore's own foam goes under with it: 0 to 1. */
function lakeSpateAt(x, y) { const M = R.spate; return M && M.of === S && M.up ? M.up * (M.on[clamp(y | 0, 0, M.G.H - 1) * M.G.W + clamp(x | 0, 0, M.G.W - 1)] || 0) : 0; }
/** The picture of the flood over block (a, b), or the warning's film; null where there's none. */
function lakeSpatePic(M, a, b, film) {
  const G = M.G, W = G.W, H = G.H, Q = SPATE.q, B = G.blocks.get(b * 4096 + a), i0 = a * 8, j0 = b * 8, bw = Math.min(8, W - i0), bh = Math.min(8, H - j0), mw = bw + 4;
  // Each tile round about: under the flood, water already, and what only its own outline may keep the flood from (rock, higher ground: 1).
  let any = 0, top = 0; const on = new Float32Array(mw * (bh + 4)), sea = new Float32Array(on.length), wet = new Float32Array(on.length), each = (f) => { for (let j = 0, k = 0; j < bh + 4; j++) for (let i = 0; i < mw; i++, k++) f(k, clamp(j0 + j - 2, 0, H - 1) * W + clamp(i0 + i - 2, 0, W - 1)); };
  each((k, t) => { if (M.on[t]) { on[k] = 1; any = 1; top = Math.max(top, S.elev[t]); } else if (S.terrain[t] === T_WATER && landOpen(t) !== O_LAVA) sea[k] = 1; }); if (!any) return null;
  each((k, t) => { wet[k] = on[k] || sea[k] || S.terrain[t] === T_ROCK || (S.terrain[t] === T_GROUND && S.elev[t] > top && !S.ramp[t]) ? 1 : 0; });
  const w = bw * Q + 2, h = bh * Q + 2, c = landCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, how = film ? null : g.createImageData(w, h), NS = landNoise(), nn = NS.n, u = nn / 32; // (how: how much of it covers the ground)
  const noise = (x, y) => NS.A[((Math.floor(y * u) % nn + nn) % nn) * nn + (Math.floor(x * u) % nn + nn) % nn];
  // (each tile's say reaches over its neighbours, so the line between two kinds bends round every corner: x, y in tiles from the first)
  const of = [0, 0, 0], look = (x, y) => { const i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, X = [0.5 * (1 - p) * (1 - p), 0.5 + p * (1 - p), 0.5 * p * p], Y = [0.5 * (1 - q) * (1 - q), 0.5 + q * (1 - q), 0.5 * q * q]; of[0] = of[1] = of[2] = 0;
    for (let v = 0; v < 3; v++) for (let n = 0; n < 3; n++) { const k = clamp(j + v - 1, 0, bh + 3) * mw + clamp(i + n - 1, 0, mw - 1), e = X[n] * Y[v]; of[0] += on[k] * e; of[1] += sea[k] * e; of[2] += wet[k] * e; } };
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const X = i0 + (x - 0.5) / Q, Y = j0 + (y - 0.5) / Q, n1 = noise(X * 0.7 + 3.3, Y * 0.7 + 9.1), n2 = noise(X * 0.7 + 17.9, Y * 0.7 + 23.7), n3 = noise(X * 2.1 + 5.5, Y * 2.1 + 1.3);
    look(X - i0 + 2 + 0.52 * n1, Y - j0 + 2 + 0.52 * n2); const v = of[2] + 0.06 * n3, near = smoothstep01(clamp((of[0] - 0.02) / 0.16, 0, 1)), river = 1 - smoothstep01(clamp((of[1] - 0.42 + 0.1 * n1) / 0.42, 0, 1));
    const depth = clamp((v - 0.5) / 0.42, 0, 1), edge = clamp((v - 0.5) / 0.05, 0, 1) * near * river; if (edge <= 0) continue;
    const line = Math.max(0, 1 - Math.abs(v - 0.545) / 0.05) * clamp(0.62 + 0.9 * n3, 0, 1);
    if (film) { d[o] = SPATE.film[0]; d[o + 1] = SPATE.film[1]; d[o + 2] = SPATE.film[2]; d[o + 3] = 255 * edge * (0.24 + 0.42 * line); continue; }
    // (what is laid over the water itself: silt in clouds, thickest in the shallows, and the wash)
    const m = SPATE.muddy * (0.78 + 0.5 * n1) * (1.2 - 0.4 * depth), k = 0.55 * line; for (let q = 0; q < 3; q++) d[o + q] = SPATE.silt[q] + (SPATE.wash[q] - SPATE.silt[q]) * k; d[o + 3] = 255 * clamp(m + k, 0, 0.9);
    how.data[o + 3] = 255 * edge * (0.42 + (SPATE.deep - 0.42) * Math.min(1, depth * 1.5) + 0.2 * line);
  }
  g.putImageData(im, 0, 0);
  if (!film) {
    const l = landCanvas(w, h), e = l.getContext('2d'), look = G.at ? G.looks[G.at[clamp(j0 + 4, 0, H - 1) * W + clamp(i0 + 4, 0, W - 1)]].b : G.b, key = 'water-nl-' + look, per = LAKE.wide[look] || 8;
    if (ART[key]) { const s = per * Q, P = e.createPattern(lakeScaled(key, s), 'repeat'); P.setTransform(new DOMMatrix([1, 0, 0, 1, 1 - (i0 * Q) % s, 1 - (j0 * Q) % s])); e.fillStyle = P; } else e.fillStyle = '#4f7f96';
    e.fillRect(0, 0, w, h); e.drawImage(c, 0, 0); g.putImageData(how, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(l, 0, 0);
  }
  // Out of it: the rock, the higher ground and the faces that hang down from both.
  g.globalCompositeOperation = 'destination-out'; g.setTransform(Q, 0, 0, Q, 1 - i0 * Q, 1 - j0 * Q); g.fillStyle = '#000';
  if (B.crag) g.fill(B.crag); for (const v of B.levels || []) if (v.C && v.e > top) g.fill(v.C);
  if (B.faces) { const P = new Path2D(); for (const f of B.faces) if (!f.pd) { const y = Math.max(0.04, f.H - 0.05); P.moveTo(f.ax, f.ay); P.lineTo(f.bx, f.by); P.lineTo(f.bx, f.by + y); P.lineTo(f.ax, f.ay + y); P.closePath(); } g.fill(P); }
  return c;
}

/* ------------------------------------------------------------------ lava */

/** The lava's picture where the natural ground is on: { img, per: tiles a side, life: its cracks }, or null (lavaArt). */
function lakeLava() {
  const a = R.land && ART['water-nl-volcanic'], l = ART['lava-life-nl']; return a && l ? { img: a.img, per: 16, life: l.img } : null;
}
/**
 * The light in the new lava, from its own two pictures: hot (its open melt) and four frames of the cracks in its crust. In
 * land-lava-life, red, green and blue each hold a third of the cracks, which open at their own time. Into lavaArt's A.
 */
function lakeLavaLife(A, life) {
  const n = life.width, c = landCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(life, 0, 0); const K = g.getImageData(0, 0, n, n).data;
  g.drawImage(A.mips.find((m) => m.width <= n) || A.mips[A.mips.length - 1], 0, 0, n, n); const P = g.getImageData(0, 0, n, n).data;
  const hot = g.createImageData(n, n), D = hot.data;
  for (let p = 0; p < D.length; p += 4) { const r = P[p], e = P[p + 1], b = P[p + 2], k = clamp(((0.3 * r + 0.59 * e + 0.11 * b) / 255 - 0.36) / 0.42, 0, 1), s = k * k * (3 - 2 * k); D[p] = r * s; D[p + 1] = e * s * 0.9; D[p + 2] = b * s * 0.55; D[p + 3] = 255; }
  const H = landCanvas(n, n); H.getContext('2d').putImageData(hot, 0, 0);
  const less = (c, m) => { const q = landCanvas(m, m), e = q.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(c, 0, 0, m, m); return q; };
  A.hot.push(H, less(H, n / 4), less(H, n / 2)); A.small = []; // (half as large for the far zooms: cheaper to lay down)
  for (let f = 0; f < 4; f++) {
    const o = landCanvas(n, n), q = o.getContext('2d'), im = q.createImageData(n, n), E = im.data, w = [0, 1, 2].map((k) => clamp(Math.sin(2 * Math.PI * (k / 3 + f / 4)) * 1.5 - 0.5, 0, 1) / 255);
    // (a quarter of the melt's light in each, as lavaArt lays it)
    for (let p = 0; p < E.length; p += 4) { const v = K[p] * w[0] + K[p + 1] * w[1] + K[p + 2] * w[2]; E[p] = 255 * v + D[p] * 0.25; E[p + 1] = 180 * v + D[p + 1] * 0.25; E[p + 2] = 70 * v + D[p + 2] * 0.25; E[p + 3] = 255; }
    q.putImageData(im, 0, 0); A.cracks.push(o); A.small.push(less(o, n / 2));
  }
}

/* ------------------------------------------------------------------ the light of the ground at night */

/** The large picture for the glow picture `key` (ground-glow-<biome>, water-glow-<biome>), 16 tiles wide, or null (landGlow, js/land-look.js). */
function lakeGlowArt(key) { return ART[key.replace('-glow-', '-glow-nl-')] || null; }
/** The light just laid down (landGlow's clip still set): strong here, faint there, never the same twice. */
function lakeGlowVary(ctx) {
  const G = R.land, M = G.glowK || (G.glowK = lakeGlowMask()); ctx.globalCompositeOperation = 'destination-in'; ctx.imageSmoothingEnabled = true; ctx.drawImage(M, -0.5, -0.5, M.width, M.height);
}
/** How strong the light is over the whole map, one pixel a tile: about a third of it dim, and beds of it bright. */
function lakeGlowMask() {
  const w = R.land.W + 1, h = R.land.H + 1, c = landCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let j = 0, o = 3; j < h; j++) for (let i = 0; i < w; i++, o += 4) im.data[o] = 255 * (0.18 + 0.82 * smoothstep01(clamp((fbm(i / 8.5 + 3.1, j / 7 + 1.7, 6420, 3) - 0.40) / 0.26, 0, 1)));
  g.putImageData(im, 0, 0); return c;
}
/* ------------------------------------------------------------------ frost */

/**
 * The morning's frost over the land in view, as heavy as `f` (natFrost): one film of ice over everything, thick in some reaches of the map
 * and gone in others, cut along the shores as they are drawn. The film is painted a little wider than the view and kept (lakeRime): a frame lays
 * down one ready picture. Until the region's own picture is in it is made from the small one (landStandIn, js/land-ready.js), softer; then the two change
 * over within LAKE.thaw ms. Without either there is no frost.
 */
function lakeFrost(ctx, ox, oy, z, f) {
  const G = R.land, pic = ART['frost-nl-' + R.biome]; if (!G || G.of !== S || !pic) return;
  const v0 = viewToWorld(0, 0), v1 = viewToWorld(R.w, R.h), d = R.dpr, n = z * d, creep = typeof menuSceneOn === 'function' && menuSceneOn(), near = (a) => (creep ? Math.abs(a / n - 1) < 0.04 : a === n); let F = G.rime; // (creep: behind the menu the zoom changes a hair a frame, and the film goes with it)
  const x0 = Math.max(0, v0.x), y0 = Math.max(0, v0.y), x1 = Math.min(G.W, v1.x), y1 = Math.min(G.H, v1.y); if (x1 <= x0 || y1 <= y0) return;
  if (F && F.pic !== pic) { if (G.rimeWas) G.rimeWas.c.width = 0; F.gone = performance.now(); G.rimeWas = F; F = G.rime = null; }
  if (!F || !near(F.z) || F.rough || x0 < F.x0 || y0 < F.y0 || x1 > F.x1 || y1 > F.y1 || F.oil !== landSeepSig() || F.decks !== lakeDecks(F.x0, F.y0, F.x1, F.y1).join() || F.of.some((B, k) => B !== G.blocks.get(F.ids[k]))) F = G.rime = lakeRime(x0, y0, x1, y1, n, F, pic);
  const most = Math.min(1, f * 1.9), lay = (F, k) => { ctx.globalAlpha = most * k; ctx.drawImage(F.c, 0, 0, F.w, F.h, creep ? ox + F.x0 * z : Math.round((ox + F.x0 * z) * d) / d, creep ? oy + F.y0 * z : Math.round((oy + F.y0 * z) * d) / d, F.w * z / F.z, F.h * z / F.z); };
  let O = G.rimeWas, u = 1; if (O) { u = (performance.now() - O.gone) / LAKE.thaw; if (u >= 1 || !near(O.z) || x0 < O.x0 || y0 < O.y0 || x1 > O.x1 || y1 > O.y1) { O.c.width = 0; O = G.rimeWas = null; u = 1; } } // (the view has moved past the old film: the new one alone)
  ctx.save(); ctx.imageSmoothingEnabled = creep; if (O) lay(O, 1 - u); lay(F, u); ctx.restore();
}
/** Paint the film for the tiles x0..x1, y0..y1 and some way round them, n pixels a tile, from the frost picture `pic` (into the last one's canvas, if it is large enough). */
function lakeRime(x0, y0, x1, y1, n, old, pic) {
  const G = R.land, W = G.W, H = G.H, more = old && old.z !== n ? 0 : 4; // (while the view is being zoomed, only what is seen)
  const i0 = Math.max(0, Math.floor(x0) - more), j0 = Math.max(0, Math.floor(y0) - more), i1 = Math.min(W, Math.ceil(x1) + more), j1 = Math.min(H, Math.ceil(y1) + more);
  const w = Math.ceil((i1 - i0) * n), h = Math.ceil((j1 - j0) * n), c = old && old.c.width >= w && old.c.height >= h ? old.c : landCanvas(w, h), g = c.getContext('2d');
  const F = { pic, c, w, h, z: n, x0: i0, y0: j0, x1: i1, y1: j1, rough: false, ids: [], of: [], oil: landSeepSig(), decks: '' }, Q = new Path2D(), P = new Path2D(); let made = 0;
  for (let b = j0 >> 3; b <= (j1 - 1) >> 3; b++) for (let a = i0 >> 3; a <= (i1 - 1) >> 3; a++) {
    const id = b * 4096 + a, bw = Math.min(8, W - a * 8), bh = Math.min(8, H - b * 8); let B = G.blocks.get(id); if (!B && !made && !G.later.has(id)) { B = landBlock(a, b); made = 1; }
    F.ids.push(id); F.of.push(B); // (so a shore that has moved since is seen)
    if (B && B.firm) Q.addPath(B.firm);
    else if (B) { if (B.dry || B.rock) Q.rect(a * 8, b * 8, bw, bh); }
    else { F.rough = true; for (let j = b * 8; j < b * 8 + bh; j++) for (let i = a * 8; i < a * 8 + bw; i++) if (!landOpen(j * W + i)) Q.rect(i, j, 1, 1); }
  }
  const at = new DOMMatrix([n, 0, 0, n, -i0 * n, -j0 * n]); P.addPath(Q, at);
  const m = G.frost || (G.frost = lakeFrostBeds()), im = pic.img; let k = 0; while (k < 3 && (im.width >> (k + 1)) / 16 >= n) k++;
  const as = `rime-${pic.key}-${pic.small ? 'small' : ''}${k}`, t = G[as] || (G[as] = (() => {
    const s = im.width >> k, q = landCanvas(s, s), e = q.getContext('2d', { willReadFrequently: true }); e.imageSmoothingQuality = 'high'; e.drawImage(im, 0, 0, s, s);
    const D = e.getImageData(0, 0, s, s), p = D.data; for (let o = 0; o < p.length; o += 4) { const v = p[o + 1], w = v > 150 ? 1 : 0; p[o + 3] = v; p[o] = 200 + 30 * w; p[o + 1] = 216 + 24 * w; p[o + 2] = 236 + 16 * w; }
    e.putImageData(D, 0, 0); return q; // (thickness becomes clearness)
  })());
  const pat = g.createPattern(t, 'repeat'), s = n * 16 / t.width; pat.setTransform(new DOMMatrix([s, 0, 0, s, -i0 * n, -j0 * n]));
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.clip(P); g.fillStyle = pat; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.75; g.drawImage(m, -i0 * n - n / 4, -j0 * n - n / 4, m.width * n / 2, m.height * n / 2);
  const on = lakeDecks(i0, j0, i1, j1); F.decks = on.join(); // (a bridge's deck that lies half over the shore: the film ended across it, at the shore's line)
  g.setTransform(at); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.lineWidth = 0.62; g.beginPath();
  for (const t of on) {
    const i = t % W, j = (t / W) | 0, arms = bridgeArms(i, j, t), k = arms.filter(Boolean).length === 2 ? [0, 1, 2, 3].find((a) => arms[a] && arms[(a + 1) % 4]) : undefined;
    if (k !== undefined) { const x = i + (k < 2 ? 1 : 0), y = j + (k === 0 || k === 3 ? 0 : 1), a = Math.PI / 2 * (k + 1); g.moveTo(x + 0.5 * Math.cos(a), y + 0.5 * Math.sin(a)); g.arc(x, y, 0.5, a, a + Math.PI / 2); continue; }
    ARM_DIRS.forEach(([dx, dy], a) => { if (arms[a]) { g.moveTo(i + 0.5 - dx * 0.3, j + 0.5 - dy * 0.3); g.lineTo(i + 0.5 + dx * 0.5, j + 0.5 + dy * 0.5); } });
  }
  g.stroke(); g.restore();
  landSeepThaw(g, F, n); return F;
}
/** The bridges' tiles in x0..x1, y0..y1. */
function lakeDecks(x0, y0, x1, y1) { return bridgeList().filter((t) => { const x = t % S.W, y = (t / S.W) | 0; return x >= x0 && x < x1 && y >= y0 && y < y1; }); }
/** The beds the frost lies thickest in, over the whole map, two samples a tile. */
function lakeFrostBeds() {
  const w = R.land.W * 2 + 1, h = R.land.H * 2 + 1, c = landCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const v = smoothstep01(clamp((fbm(x / 13 + 5, y / 11 + 2, 6430, 4) - 0.44) / 0.30, 0, 1)); d[o] = 186; d[o + 1] = 206; d[o + 2] = 232; d[o + 3] = 150 * v; }
  g.putImageData(im, 0, 0); return c;
}

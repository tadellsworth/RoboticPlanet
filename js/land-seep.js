'use strict';
/*
 * Oil seeps on the natural land look (R.land: js/land-look.js; with the look off nothing here runs and js/seep.js draws them as it always
 * has; the Gray Sound has its own). Where a seep lies, how full it is and how it draws back from a pump is js/seep.js's own (its field, SEEP_G
 * cells a tile): this is only what it looks like. Crude oil welling up: thick and black, thin and brown at its margin, a low swell where it
 * comes out of the ground, the sky lying in it, a glint along the side toward the sun, broken, a trace of colour where it is a mere film; and
 * round it the ground it has soaked, uneven, darkest beside the oil, with spatters. On a station's deck nothing soaks in: a thin film.
 *
 * A seep is one picture (landSeepArt), made once for each fineness it is asked for and again when its amount crosses a step (sp.sig). It lies in
 * the land's own picture (landSeeps, from js/land-look.js landUnder), under the ramps and the cliffs' faces, and keeps to the outlines of the land,
 * of its own levels and of the rock (landSeepOn): so it ends at the natural line of the shore, the crag, the cliff or the ramp, never at a
 * tile's side, and no road, track, deposit or building cuts it square. Under a road a little of it shows through (landSeepUnder). Drawing only.
 */
const LAND_SEEP = {
  px: 64,                        // its picture's finest, pixels a tile (it is smooth: finer shows nothing more, and it is made again at each step it is pumped)
  rise: 0.085, lip: 0.075,       // how high the oil stands and how soon it is that high in from its edge (tiles): what the light plays on
  round: 44, swell: 0.08, wander: 9, lobe: 0.28, wave: 5, hold: 0.55, again: 14, shy: 0.30, shut: 0.62, // its outline: how often its field is smoothed, a little added back for that, how far (cells) it wanders, how much a side of it bends in and out and how closely, how firmly it keeps to its tiles; and smoothed again after, for thick oil has no corners; shy, shut: how near to a tile it may not lie on it draws in (tiles), and how firmly
  edge: 20,                      // how sharp its edge is (its field's slope: 20 is about a fiftieth of a tile from clear to black)
  soak: 0.30, film: 0.20,        // how far the ground round it is soaked, how strong the colours of its film
  sun: [-0.436, -0.303, 0.848],  // toward the sun: right, down (the screen's), up
  // sky: how brightly the sky lies in it; brown: its thin margin; earth, wet: the ground it soaked, dried and still wet, with how dark; gleam: its light at night, and how much
  look: {
    desert: { sky: 1, brown: [74, 40, 15], earth: [30, 18, 10], dark: 0.62, gleam: [176, 196, 245], k: 1 },
    jungle: { sky: 1.05, brown: [66, 42, 16], earth: [20, 15, 8], dark: 0.66, gleam: [176, 196, 245], k: 1 },
    polar: { sky: 1.05, brown: [70, 44, 22], earth: [34, 25, 18], dark: 0.60, gleam: [176, 200, 250], k: 0.9 },
    autumn: { sky: 1.15, brown: [84, 48, 18], earth: [18, 12, 7], dark: 0.68, gleam: [176, 196, 245], k: 1.05 },
    savanna: { sky: 1, brown: [74, 44, 16], earth: [28, 18, 9], dark: 0.62, gleam: [176, 196, 245], k: 1 },
    tropical: { sky: 1, brown: [80, 52, 24], earth: [44, 31, 18], dark: 0.58, gleam: [176, 200, 250], k: 0.95 },
    springs: { sky: 1, brown: [80, 48, 22], earth: [40, 27, 16], dark: 0.60, gleam: [176, 196, 245], k: 1 },
    swamp: { sky: 1.5, brown: [84, 54, 24], earth: [14, 10, 5], dark: 0.72, gleam: [184, 200, 250], k: 1.1 },
    volcanic: { sky: 1.6, brown: [84, 50, 27], earth: [20, 13, 9], dark: 0.72, gleam: [200, 208, 250], k: 1.15 },
    lunar: { sky: 1.2, brown: [66, 54, 44], earth: [24, 22, 21], dark: 0.66, gleam: [184, 200, 255], k: 1.1 },
    alien: { sky: 1.4, brown: [84, 48, 40], earth: [16, 9, 16], dark: 0.70, gleam: [198, 206, 255], k: 1.35 },
    hollow: { sky: 1.7, brown: [92, 58, 46], earth: [12, 8, 16], dark: 0.72, gleam: [205, 150, 255], k: 1.35 },
  },
  glint: null,
};
/** The Graveyard: its ground is all plating and wreckage and has no natural land (R.land), but its oil is the same as elsewhere, a thin film on the plates as on a station's deck. */
function landSeepHulk() { return !!(R.grave && !R.land && window.NEWLAND && !S.ocean); }
/** The Sunlit Reef: its bed isn't the natural land either, but its oil lies on pale sand in daylight, as on a beach. */
function landSeepReef() { return !!(S.reef && !R.land && window.NEWLAND); }
function landSeepLook() { return LAND_SEEP.look[S.reef ? CORAL.land : R.biome] || LAND_SEEP.look.desert; }

/**
 * The distances a seep's picture is made from, on its field's own grid: for every point its field (how surely it is oil), how far in from the
 * oil's edge it lies, how far out of it, and how far out of the ground the seep covered when it was full (tiles). Kept till its amount changes.
 */
function landSeepField(sp) {
  if (sp.lf && sp.lf.sig === sp.sig) return sp.lf;
  const C = LAND_SEEP, G = SEEP_G, nx = sp.W * G + 1, ny = sp.H * G + 1, n = nx * ny, out = new Float32Array(n * 4), [soft] = landGrain(), sx = (sp.seed & 63) + sp.ox * 27, sy = (sp.seed >> 6 & 63) + sp.oy * 27, soften = (v) => { // the field, bent by long waves, its corners rounded off (a tile's own side or corner would show in it)
    let a = new Float32Array(n), b = new Float32Array(n);
    for (let y = 0, k = 0; y < ny; y++) for (let x = 0; x < nx; x++, k++) { const u = sx + x * 1.7, w = sy + y * 1.7; a[k] = v[clamp(Math.round(y + C.wander * landSeepSky(soft, u + 131, w + 57)), 0, ny - 1) * nx + clamp(Math.round(x + C.wander * landSeepSky(soft, u, w)), 0, nx - 1)]; }
    for (let x = 0; x < nx; x++) a[x] = a[n - 1 - x] = 0; for (let y = 0; y < ny; y++) a[y * nx] = a[y * nx + nx - 1] = 0; // (no oil at the box's own rim)
    for (let q = 0; q < C.round; q++) { for (let y = 1; y < ny - 1; y++) for (let k = y * nx + 1, z = k + nx - 2; k < z; k++) b[k] = (a[k] * 2 + a[k - 1] + a[k + 1] + a[k - nx] + a[k + nx]) / 6; [a, b] = [b, a]; }
    const shut = landSeepShut(sp); // (which tiles beside it it may not lie on: it draws in and rounds off before them, or the ramp, the ledge or the rock would cut it straight)
    for (let y = 0, k = 0; y < ny; y++) for (let x = 0; x < nx; x++, k++) { // (held to its own tiles, off the free ones: where a pump may stand is read from it)
      const i = Math.min(sp.W - 1, Math.floor(x / G)), j = Math.min(sp.H - 1, Math.floor(y / G)), p = 2 * (x / G - i) - 1, q = 2 * (y / G - j) - 1, h = (1 - p * p) * (1 - q * q); a[k] += C.swell + C.lobe * Math.min(1, a[k] * 2.5) * landSeepSky(soft, sx + x * C.wave + 23, sy + y * C.wave + 201) + h * h * (sp.set.has((j + sp.oy) * S.W + i + sp.ox) ? C.hold * (v === sp.wetV ? sp.F : 1) : -C.hold);
      if (shut) { let near = 0; for (let b = j - 1; b <= j + 1; b++) for (let c = i - 1; c <= i + 1; c++) if (shut.has(b * 64 + c)) near = Math.max(near, 1 - Math.hypot(Math.max(0, c - x / G, x / G - c - 1), Math.max(0, b - y / G, y / G - b - 1)) / C.shy); a[k] -= C.shut * smoothstep01(near); }
    }
    for (let q = 0; q < C.again; q++) { for (let y = 1; y < ny - 1; y++) for (let k = y * nx + 1, z = k + nx - 2; k < z; k++) b[k] = (a[k] * 2 + a[k - 1] + a[k + 1] + a[k - nx] + a[k + nx]) / 6; [a, b] = [b, a]; }
    if (shut) for (let y = 0, k = 0; y < ny; y++) for (let x = 0; x < nx; x++, k++) { // (but what little there is room for stays: a seep is never lost between a rock and a ramp)
      const i = Math.min(sp.W - 1, Math.floor(x / G)), j = Math.min(sp.H - 1, Math.floor(y / G)); if (!sp.set.has((j + sp.oy) * S.W + i + sp.ox) || !(shut.has(j * 64 + i - 1) || shut.has(j * 64 + i + 1) || shut.has(j * 64 - 64 + i) || shut.has(j * 64 + 64 + i))) continue;
      const u = x / G - i - 0.5, w = y / G - j - 0.5, r = Math.hypot(u, w) + 0.05 * landSeepSky(soft, sx + x * 3 + 77, sy + y * 3 + 19); a[k] = Math.max(a[k], 0.5 + 1.6 * (0.36 * Math.sqrt(v === sp.wetV ? sp.F : 1) - r));
    }
    return a; };
  const w = soften(sp.wetV);
  const far = (of, want) => { // chamfer 3-4, then smoothed: how far from where (of >= 0.5) === want
    const d = new Float32Array(n); for (let k = 0; k < n; k++) d[k] = of[k] >= 0.5 === want ? 0 : 1e4;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x; let m = d[k]; if (!m) continue; if (x) m = Math.min(m, d[k - 1] + 3); if (y) { m = Math.min(m, d[k - nx] + 3); if (x) m = Math.min(m, d[k - nx - 1] + 4); if (x < nx - 1) m = Math.min(m, d[k - nx + 1] + 4); } d[k] = m; }
    for (let y = ny - 1; y >= 0; y--) for (let x = nx - 1; x >= 0; x--) { const k = y * nx + x; let m = d[k]; if (!m) continue; if (x < nx - 1) m = Math.min(m, d[k + 1] + 3); if (y < ny - 1) { m = Math.min(m, d[k + nx] + 3); if (x < nx - 1) m = Math.min(m, d[k + nx + 1] + 4); if (x) m = Math.min(m, d[k + nx - 1] + 4); } d[k] = m; }
    for (let q = 0; q < 2; q++) for (let y = 1; y < ny - 1; y++) for (let x = 1, k = y * nx + 1; x < nx - 1; x++, k++) d[k] = (d[k] * 4 + d[k - 1] + d[k + 1] + d[k - nx] + d[k + nx]) / 8;
    return d;
  };
  const a = far(w, false), b = far(w, true), s = 1 / 3 / G; let c = b; const all = landSeepFull(sp); if (all && all !== sp.wetV) { if (!sp.lfull || sp.lfull.of !== all) sp.lfull = { of: all, d: far(soften(all), true) }; c = sp.lfull.d; } // (where it lay when it was full: worked out once, and again when a tile of it runs dry)
  for (let k = 0; k < n; k++) { out[k * 4] = w[k]; out[k * 4 + 1] = Math.min(9, a[k] * s); out[k * 4 + 2] = Math.min(9, b[k] * s); out[k * 4 + 3] = Math.min(9, c[k] * s); }
  return (sp.lf = { sig: sp.sig, nx, ny, f: out });
}
/** The tiles round seep sp that its oil can't lie on (a ramp, rock, water, another level): (y * 64 + x) in its box, or null. */
function landSeepShut(sp) {
  if (!R.land || landDeck(sp.tiles[0])) return null; let e0 = 99, e1 = 0; for (const u of sp.tiles) { e0 = Math.min(e0, S.elev[u]); e1 = Math.max(e1, S.elev[u]); }
  const L = new Set(); for (let j = 0; j < sp.H; j++) for (let i = 0; i < sp.W; i++) { const x = i + sp.ox, y = j + sp.oy; if (!inMap(x, y)) continue; const t = tIdx(x, y); if (!sp.set.has(t) && (S.terrain[t] !== T_GROUND || S.ramp[t] || S.elev[t] < e0 || S.elev[t] > e1)) L.add(j * 64 + i); }
  return L.size ? L : null;
}
/**
 * The field of the ground seep sp covered when it was full: that of the tiles that still hold oil. A tile pumped dry leaves no trace in the game
 * (S.res is all there is), so its stain goes with it: what lies there is the same before and after a game is saved and loaded.
 */
function landSeepFull(sp) {
  let dry = ''; sp.tiles.forEach((t, k) => { if (S.res[t] !== R_OIL) dry += k + ','; }); if (!dry || !sp.nz) return sp.fullV; if (sp.lwas && sp.lwas.dry === dry) return sp.lwas.v;
  const f = sp.fills; sp.fills = Float32Array.from(sp.tiles, (t) => (S.res[t] === R_OIL ? 1 : 0)); try { sp.lwas = { dry, v: seepContour(sp, { body: seepShapes(sp, false).body, drops: [] }, sp.nz).v }; } finally { sp.fills = f; } return sp.lwas.v;
}
/** The soft noise at (u, v), smooth between its points (it is stretched out here: the lights that lie on the oil). */
function landSeepSky(a, u, v) {
  const x = Math.floor(u), y = Math.floor(v), p = u - x, q = v - y, r = (y & 255) << 8, s = (y + 1 & 255) << 8, i = x & 255, j = x + 1 & 255;
  return (a[r + i] * (1 - p) + a[r + j] * p) * (1 - q) + (a[s + i] * (1 - p) + a[s + j] * p) * q;
}
/** Seep sp's picture in the look in hand, P pixels a tile over its box: { day, night } (night: what gleams of it, in the light map). */
function landSeepArt(sp, P) {
  const deck = landDeck(sp.tiles[0]) || landSeepHulk(), key = `${R.biome}:${P}`; if (!sp.la || sp.la.sig !== sp.sig) sp.la = { sig: sp.sig, art: new Map() };
  let o = sp.la.art.get(key); if (!o) sp.la.art.set(key, (o = landSeepMake(sp, P, deck))); return o;
}
function landSeepMake(sp, P, deck) {
  const t0 = performance.now(), C = LAND_SEEP, L = landSeepLook(), FL = landSeepField(sp), { nx, ny, f } = FL, W = sp.W * P, H = sp.H * P, N = W * H, [soft, grit] = landGrain(), F = sp.F;
  const c = landCanvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, c2 = landCanvas(W, H), g2 = c2.getContext('2d'), im2 = g2.createImageData(W, H), e = im2.data;
  const V = [new Float32Array(N), new Float32Array(N), new Float32Array(N), new Float32Array(N), new Float32Array(N), new Float32Array(N)], [A, I, O, B, HT, SK] = V, G = SEEP_G, q = 64 / P, sx0 = (sp.seed & 63) + sp.ox * 64, sy0 = (sp.seed >> 6 & 63) + sp.oy * 64;
  // where it wells up: one place, or two or three in a big seep, on its own tiles
  const wells = []; for (const s of sp.sheen) { if (wells.length < 1 + (sp.tiles.length >> 2) && wells.every((w) => Math.hypot(w[0] - s[0], w[1] - s[1]) > 0.9)) wells.push([s[0], s[1], 0.13 + 0.07 * hash2(sp.seed & 1023, wells.length, 6401)]); }
  for (let y = 0, k = 0; y < H; y++) { const v = sy0 + y * q; for (let x = 0; x < W; x++, k++) {
    const u = sx0 + x * q, n1 = landSeepSky(soft, u, v), n2 = landSeepSky(soft, u * 1.7 + 37, v * 1.7 + 91), g1 = grit[((v & 255) << 8) + (u & 255)];
    let gx = (x + 0.5) / P * G + n1 * 1.1 + g1 * 0.08, gy = (y + 0.5) / P * G + n2 * 1.1 - g1 * 0.06; gx = gx < 0 ? 0 : gx > nx - 1.001 ? nx - 1.001 : gx; gy = gy < 0 ? 0 : gy > ny - 1.001 ? ny - 1.001 : gy;
    const ix = gx | 0, iy = gy | 0, a = gx - ix, b = gy - iy, p = (iy * nx + ix) * 4, r = p + nx * 4, w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
    A[k] = f[p] * w00 + f[p + 4] * w10 + f[r] * w01 + f[r + 4] * w11; const din = I[k] = f[p + 1] * w00 + f[p + 5] * w10 + f[r + 1] * w01 + f[r + 5] * w11;
    O[k] = f[p + 2] * w00 + f[p + 6] * w10 + f[r + 2] * w01 + f[r + 6] * w11; B[k] = f[p + 3] * w00 + f[p + 7] * w10 + f[r + 3] * w01 + f[r + 7] * w11;
    if (A[k] < 0.3) continue;
    let h = C.rise * (0.6 + 0.4 * F) * (1 - Math.exp(-din / C.lip)); // it stands a little over the ground, its rim rounded
    // slow folds in it, drawn out along the way it creeps; and the swells, with a ring or two running out from them
    h += 0.020 * n1 * Math.min(1, din * 6) + 0.010 * n2 * Math.min(1, din * 8);
    for (const w of wells) { const X = (x + 0.5) / P - w[0], Y = ((y + 0.5) / P - w[1]) * 1.25, l = Math.sqrt(X * X + Y * Y); if (l < 0.7) h += F * (0.055 * Math.exp(-l * l / (w[2] * w[2])) + 0.0042 * Math.cos(l * 58) * Math.exp(-l / 0.17) * (l > 0.10 ? 1 : l * 10)); }
    HT[k] = h; SK[k] = landSeepSky(soft, u * 0.62 + n2 * 9 + 170, v * 1.9 + n1 * 8 + 11);
  } }
  const S0 = C.sun, hl = Math.hypot(S0[0], S0[1] + 0.34, S0[2] + 0.94), hx = S0[0] / hl, hy = (S0[1] + 0.34) / hl, hz = (S0[2] + 0.94) / hl, sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), dry = 1 - F, [er, eg, eb] = L.earth, [br, bg, bb] = L.brown;
  const reach = deck ? 0.16 : C.soak, gain = C.edge * (P >= 64 ? 1 : 0.7), [nr, ng, nb] = L.gleam, left = Math.min(1, Math.ceil(F * SEEP_STEPS - 1e-6) / 3); // (left: the ground dries out with the last of it)
  for (let y = 0, k = 0, o = 0; y < H; y++) { const v = sy0 + y * q; for (let x = 0; x < W; x++, k++, o += 4) {
    const u = sx0 + x * q, out = O[k]; if (B[k] > reach * 1.7 && out > 0.4) continue;
    const g1 = grit[((v & 255) << 8) + (u & 255)], n2 = soft[((v * 1.7 + 91 & 255) << 8) + (u * 1.7 + 37 & 255)], n3 = soft[((v * 3.1 + 57 & 255) << 8) + (u * 3.1 + 129 & 255)];
    // the soaked ground: raggedly out from where the seep lay when it was full; darker, and wet, right beside the oil
    const s = sat(1 - (B[k] + 0.13 * n3 + 0.05 * g1) / (reach * (0.75 + 0.55 * n2))), wet = out > 0.6 ? 0 : Math.exp(-out / 0.045);
    let a0 = s * s * (3 - 2 * s) * left * (deck ? 0.34 : L.dark * (0.80 + 0.22 * g1 + 0.10 * dry)); a0 += (1 - a0) * wet * (deck ? 0.45 : 0.62);
    let r = er * (1 - 0.6 * wet) + br * (deck ? 0.45 : 0.16) * (1 - wet), gr = eg * (1 - 0.6 * wet) + bg * (deck ? 0.45 : 0.16) * (1 - wet), b = eb * (1 - 0.6 * wet) + bb * (deck ? 0.45 : 0.16) * (1 - wet), a = sat((A[k] - 0.5) * gain + 0.5), lum = 0;
    // a film of colour: on the wet ground at its edge and just inside it, here and there
    const din = I[k], thin = a > 0 ? Math.exp(-din / 0.05) : wet * 0.8, fs = C.film * thin * sat(n2 * 2.2 + 0.25) * (0.5 + 0.5 * F), ph = (a > 0 ? din * 26 : -out * 26) + n3 * 2.5;
    if (a > 0) {
      const t = 1 - Math.exp(-(din + 0.012) / 0.045), body = a * (0.72 + 0.28 * t);
      let R1 = br + (9 - br) * t, G1 = bg + (8 - bg) * t, B1 = bb + (10 - bb) * t;
      const kx = x && x < W - 1 ? (HT[k + 1] - HT[k - 1]) * P * 0.5 : 0, ky = y && y < H - 1 ? (HT[k + W] - HT[k - W]) * P * 0.5 : 0, m = 1 / Math.sqrt(1 + kx * kx + ky * ky);
      // the sky in it: a few long lights with an edge to them, bent by its folds, as on anything wet and thick; a glint where it leans to the sun; and a bright line just inside its rim on the side toward the sun, broken up
      const m0 = SK[k] - kx * 1.1 + ky * 1.4, cl = sat((m0 - 0.30) * 5), c2 = cl * cl * (3 - 2 * cl), sky = (0.04 + 0.12 * sat(m0 + 0.35) + 0.84 * c2 * (0.45 + 0.55 * sat((m0 - 0.2) * 1.6))) * (0.25 + 0.75 * t) * L.sky * (0.55 + 0.45 * F), sp1 = Math.pow(Math.max(0, (-kx * hx - ky * hy + hz) * m), 110) * sat(0.35 + 1.5 * n2 + 0.5 * n3) * (0.45 + 0.55 * F);
      const face = (kx * S0[0] + ky * S0[1]) * -m, rl = Math.exp(-((din - 0.034) * (din - 0.034)) / 0.00032) * sat(face * 2.4 - 0.25) * sat(0.75 + 1.6 * n2) * (0.5 + 0.5 * F) * (P >= 64 ? 0.62 : 0.8);
      R1 += 62 * sky + 235 * sp1 + 205 * rl; G1 += 67 * sky + 232 * sp1 + 208 * rl; B1 += 77 * sky + 222 * sp1 + 212 * rl;
      const na = body + a0 * (1 - body); r = (R1 * body + r * a0 * (1 - body)) / na; gr = (G1 * body + gr * a0 * (1 - body)) / na; b = (B1 * body + b * a0 * (1 - body)) / na; a0 = na;
      lum = body * ((0.035 + 0.24 * c2 * t + 0.85 * sp1 + 0.7 * rl) * (0.55 + 0.45 * F) + 0.40 * Math.exp(-din / 0.045)); // (at night: black still, but for its rim, its glints and the lightest of the sky in it)
    }
    if (fs > 0.004) { r += 255 * fs * (0.55 + 0.45 * Math.sin(ph)); gr += 255 * fs * (0.50 + 0.42 * Math.sin(ph + 2.1)); b += 255 * fs * (0.55 + 0.45 * Math.sin(ph + 4.2)); }
    d[o] = r; d[o + 1] = gr; d[o + 2] = b; d[o + 3] = 255 * a0;
    if (lum > 0.01) { e[o] = nr; e[o + 1] = ng; e[o + 2] = nb; e[o + 3] = Math.min(255, 255 * lum * 0.62 * L.k); }
  } }
  g.putImageData(im, 0, 0); g2.putImageData(im2, 0, 0);
  // spatters: small drops thrown out round it, each soaked in, the bigger ones still shining
  const rng = makeRng(sp.seed ^ 0x51ee), n = Math.round(sp.tiles.length * 9 + 8), T = sp.tiles;
  for (let k = 0; k < n; k++) {
    const t = T[Math.floor(rng() * T.length)], X = t % S.W + 0.5 - sp.ox + (rng() + rng() - 1) * 1.35, Y = Math.floor(t / S.W) + 0.5 - sp.oy + (rng() + rng() - 1) * 1.2, r = 0.009 + 0.026 * rng() ** 3, sq = 0.7 + 0.25 * rng(), dark = 0.5 + 0.45 * rng(), ix = Math.round(X * G), iy = Math.round(Y * G);
    if (ix < 1 || iy < 1 || ix > nx - 2 || iy > ny - 2) continue; const o = f[(iy * nx + ix) * 4 + 2]; if (o < 0.05 || o > 0.55) continue;
    g.fillStyle = `rgba(${er >> 1},${eg >> 1},${eb >> 1},${0.30 * dark})`; g.beginPath(); g.ellipse(X * P, Y * P, r * 2.1 * P, r * 2.1 * sq * P, 0, 0, 7); g.fill();
    g.fillStyle = `rgba(10,8,8,${dark})`; g.beginPath(); g.ellipse(X * P, Y * P, r * P, r * sq * P, 0, 0, 7); g.fill();
    if (r > 0.018 && P >= 64) { g.fillStyle = 'rgba(200,205,215,0.55)'; g.beginPath(); g.ellipse((X - r * 0.35) * P, (Y - r * 0.4 * sq) * P, r * 0.26 * P, r * 0.16 * P, -0.6, 0, 7); g.fill(); }
  }
  SEEP.time += performance.now() - t0;
  return { day: c, night: c2 };
}

/**
 * May seep sp show on tile (i, j)? On open ground of its own levels, whatever stands there (that is drawn over it), and as far as the drawn
 * land goes, not the tiles: a tile of water, of rock or of another level shows it up to the shore's, the crag's or the cliff's own line.
 */
function landSeepOn(ctx, sp, i, j) {
  const t = tIdx(i, j); if (typeof pillarAt === 'function' && pillarAt(t)) return sp.set.has(t);
  let e0 = 99, e1 = 0; for (const u of sp.tiles) { e0 = Math.min(e0, S.elev[u]); e1 = Math.max(e1, S.elev[u]); } // (one that lies on two levels runs down over the edge between them)
  if (landSeepReef()) return S.terrain[t] === T_GROUND && !S.road[t] && !(S.rail && S.rail[t]); // (it runs on under a deposit or a plot beside it: cut there it had straight sides)
  if (!R.land) return seepCanCover(sp, t);
  if (landDeck(t) || landDeck(sp.tiles[0])) return S.terrain[t] === T_GROUND && landDeck(t) && landDeck(sp.tiles[0]);
  const B = landHere(i, j); if (!B || B.one >= 0) return S.terrain[t] === T_GROUND && S.elev[t] >= e0 && S.elev[t] <= e1;
  const lo = B.levels.find((l) => l.e === e0), hi = B.levels.find((l) => l.e === e1 + 1);
  if (lo && !lo.C) return false;
  ctx.scale(TP, TP); if (B.land) ctx.clip(B.land); if (lo) ctx.clip(lo.C); if (hi) ctx.clip(hi.P, 'evenodd'); if (B.bare) ctx.clip(B.bare, 'evenodd'); ctx.scale(1 / TP, 1 / TP);
  return true;
}
/** The seeps on tiles i0..i1 x j0..j1 in the land's own picture, in the look in hand (js/land-look.js landUnder; one unit a tile). */
function landSeeps(ctx, i0, j0, i1, j1) {
  if (!SEEP.list.length) return; const own = R.biome; R.biome = R.land.b; ctx.save(); ctx.scale(1 / TP, 1 / TP);
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) landSeepTile(ctx, i, j, tIdx(i, j), false, true);
  ctx.restore(); R.biome = own;
}
/** What lies of the seeps on tile (i, j), in the land's own picture (own), on a station's deck or a cave's floor, which are painted tile by tile, or (glow) in the night's light map. */
function landSeepTile(ctx, i, j, t, glow, own) {
  if (R.land && !glow && !own && !ctx.over && !landDeck(t)) return;
  let list = SEEP.byTile.get(t);
  if (S.res[t] === R_OIL && !(list && list.some((sp) => sp.set.has(t)))) { seepIndexBuild(); list = SEEP.byTile.get(t); } // (oil put down after the map was made: tests)
  if (!list) return; const road = S.road[t] || (S.rail && S.rail[t]); if (glow && (road || S.bAt[t])) return;
  for (const sp of list) {
    const a = i - sp.ox, b = j - sp.oy; if (a < 0 || b < 0 || a >= sp.W || b >= sp.H || !sp.wetV || !sp.F) continue;
    ctx.save(); ctx.beginPath(); ctx.rect(i * TP, j * TP, TP, TP); ctx.clip();
    if (landSeepOn(ctx, sp, i, j)) { const P = glow ? 32 : clamp((ctx.hdScale || 1) * TP, 32, LAND_SEEP.px), o = landSeepArt(sp, P); ctx.imageSmoothingEnabled = true;
      if (glow) { ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(o.day, a * P, b * P, P, P, i * TP, j * TP, TP, TP); ctx.globalCompositeOperation = 'source-over'; } // (nothing in the ground below shines through it: the Bloom's threads, the Hollow's veins)
      ctx.drawImage(glow ? o.night : o.day, a * P, b * P, P, P, i * TP, j * TP, TP, TP);
    }
    ctx.restore();
  }
}
/** Over a road or a track laid on a seep: the oil below shows through a little, in its own shape. */
function landSeepUnder(ctx, i, j, t) {
  const P = clamp((ctx.hdScale || 1) * TP, 32, LAND_SEEP.px), was = ctx.globalAlpha; ctx.globalAlpha = was * 0.30;
  for (const sp of SEEP.byTile.get(t) || []) { const a = i - sp.ox, b = j - sp.oy; if (sp.wetV && sp.F && a >= 0 && b >= 0 && a < sp.W && b < sp.H && sp.elev === S.elev[t]) ctx.drawImage(landSeepArt(sp, P).day, a * P, b * P, P, P, i * TP, j * TP, TP, TP); }
  ctx.globalAlpha = was;
}
/** What the seeps' pictures depend on, all of them together. */
function landSeepSig() { let v = SEEP.ver; for (const sp of SEEP.list) v = v * 31 + sp.sig | 0; return v; }
/** No frost lies on oil, nor on the ground it soaks: the seeps cut out of the morning's film F (js/land-water.js lakeRime; g, n pixels a tile). */
function landSeepThaw(g, F, n) {
  const k = n / TP;
  for (const sp of SEEP.list) if (sp.wetV && sp.F && sp.ox < F.x1 && sp.oy < F.y1 && sp.ox + sp.W > F.x0 && sp.oy + sp.H > F.y0) for (let b = 0; b < sp.H; b++) for (let a = 0; a < sp.W; a++) {
    const i = sp.ox + a, j = sp.oy + b, o = inMap(i, j) && landSeepArt(sp, 32).day; if (!o) continue;
    g.save(); g.setTransform(k, 0, 0, k, -F.x0 * n, -F.y0 * n); g.beginPath(); g.rect(i * TP, j * TP, TP, TP); g.clip();
    if (landSeepOn(g, sp, i, j)) { g.globalCompositeOperation = 'destination-out'; g.drawImage(o, a * 32, b * 32, 32, 32, i * TP, j * TP, TP, TP); } g.restore();
  }
}
/** The light that comes and goes on it each frame (drawSeepShimmer): a few long soft streaks. */
function landSeepGlint() {
  if (LAND_SEEP.glint) return LAND_SEEP.glint; const c = landCanvas(96, 96), g = c.getContext('2d');
  for (const [x, y, rx, ry, a] of [[48, 44, 40, 7, 0.75], [38, 56, 24, 4, 0.5], [62, 34, 20, 3.5, 0.45], [50, 48, 46, 22, 0.16]]) { g.save(); g.translate(x, y); g.rotate(-0.10); g.scale(rx, ry); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(226,234,250,${a})`); f.addColorStop(0.45, `rgba(214,224,245,${a * 0.5})`); f.addColorStop(1, 'rgba(210,220,245,0)'); g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore(); }
  return (LAND_SEEP.glint = c);
}

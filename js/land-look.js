'use strict';
/*
 * The natural ground of the Rust and Greenreach (looks only; behind window.NEWLAND, read when a map is baked: off, all is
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
  Q: 16,         // samples a tile (the relief's; the outlines use every second)
  reach: 0.8, reachRock: 0.6, core: 0.26, coreHard: 0.03, thin: 0.12, // (thin: of what is one tile wide)
  step: 0.42,    // how high a level stands, for the shade (tiles)
  crag: 0.5,     // how high rock stands over its ground (tiles)
  half: 5,       // how far along an edge it's looked which way it faces (eighths of a tile, each way)
  budget: 70,   // how long a map's first painting may work on outlines, ms; the rest follows over the next frames (landWhole)
  keep: 420,     // blocks of 8 x 8 tiles whose outlines and light are kept (about 80 KB each)
  up: 3, side: 2, down: 1, // tiles looked at round what is painted (a tall face hangs two tiles down)
  face: 96, rim: 12 / 96, rows: { tall: [0, 224], low: [224, 84], foot: [308, 52] }, footLine: 0.36, // the strips: CLIFF_ROWS in land_look.py
  look: {
    desert: { drift: 0.85, dark: '62,30,14', step: [0, 0.27, 0.12, 0.085, 0.05, 0.04, 0.035], lift: 0.18, pale: 'rgba(255,236,208,0.09)', deep: [0.34, 0.32], shade: [38, 16, 8], shadeA: 0.52, sun: [255, 226, 184], sunA: 0.34,
      wet: [74, 44, 26], wetA: 0.62, shoal: [150, 128, 96], shoalA: 0.62, abyss: [6, 34, 46], abyssA: 0.24, rag: 0.42, chip: 0.42, rugged: 0.55, bits: 1, rim: '255,226,186', way: [[108, 68, 42], [188, 136, 92]], vary: [[232, 192, 142, 0.13], [122, 50, 28, 0.13]],
      bed: { 2: [[224, 202, 166], 0.50, '#d8c6a8', 0.55], 3: [[36, 24, 20], 0.40, '#2a2220', 0.62, 0.10], 4: [[70, 42, 48], 0.46, '#57434f', 0.42] } },
    jungle: { drift: 0.7, dark: '16,30,10', step: [0, 0.25, 0.12, 0.085, 0.05, 0.04, 0.035], lift: 0.19, pale: 'rgba(238,255,206,0.07)', deep: [0.34, 0.32], shade: [10, 18, 10], shadeA: 0.50, sun: [240, 250, 190], sunA: 0.26,
      wet: [44, 40, 22], wetA: 0.60, shoal: [104, 122, 88], shoalA: 0.52, abyss: [6, 26, 34], abyssA: 0.24, rag: 0.45, chip: 0.36, rugged: 0.5, bits: 1, rim: '226,236,186', way: [[62, 50, 32], [128, 106, 72]], vary: [[164, 142, 66, 0.30], [10, 46, 28, 0.26]],
      bed: { 2: [[124, 112, 82], 0.62, '#a2a398', 0.5], 3: [[46, 30, 18], 0.80, '#3a2c22', 0.40], 4: [[62, 50, 50], 0.68, '#5a505a', 0.38] } },
  },
};
const _landArt = {};
/** Send for biome b's natural-ground pictures (they come in like the rest of the ground's art: the map is baked again once they're there). */
function landArt(b) {
  if (!_landArt[b]) { _landArt[b] = 1; for (const k of LAND.pic) loadArtKey(`${k}-nl-${b}`, { src: `biomes/${b}/land-${{ rock: 'crag', drifts: 'drift' }[k] || k}.webp` }); }
  return LAND.pic.every((k) => ART[`${k}-nl-${b}`]);
}
/** At every bake (bakeMap): sets R.land where this map wears the natural ground, or null. */
function landStart() {
  const old = R.land; R.land = null;
  if (typeof window === 'undefined' || !window.NEWLAND || !S) return;
  const b = R.biome, L = LAND.look[b];
  if (!L || R.world || R.secondRegion || R.void || R.orbital || R.grave || R.vf || S.ocean || S.hollow || S.tidal || lavaAnywhere() || !landArt(b)) return;
  for (let t = 0; t < S.W * S.H; t++) if (S.terrain[t] === T_CHASM) return;
  R.land = { of: S, b, L, W: S.W, H: S.H, sig: new Uint8Array(S.W * S.H), blocks: new Map(), shores: new Map(), stale: new Set(), later: new Set(), patch: null, wl: null, plants: new Float32Array(S.W * S.H * 3).fill(-1), top: 6 - (R.levelOffset || 0) };
  for (let t = 0; t < S.W * S.H; t++) if (S.elev[t] > R.land.top) R.land.top = S.elev[t];
  R.land.wl = landWaterLevels();
  let same = old && old.of === S && old.b === b && old.top === R.land.top && old.sig.length === R.land.sig.length;
  for (let t = 0; t < R.land.sig.length; t++) { const v = R.land.sig[t] = landSig(t); if (same && old.sig[t] !== v) same = false; }
  if (same) { R.land.blocks = old.blocks; R.land.shores = old.shores; R.land.stale = old.stale; } // (the same land baked again, for its pictures' sake: its outlines stand)
}
/** How high the water round each tile stands, evened out over 5 x 5 tiles: the shade of a shore falls on it without a step where the map's own levels change under it. */
function landWaterLevels(o = new Float32Array(S.W * S.H), i0 = 0, j0 = 0, i1 = S.W - 1, j1 = S.H - 1) {
  const W = S.W, H = S.H;
  for (let j = Math.max(0, j0); j <= Math.min(H - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) { let n = 0, v = 0; for (let b = Math.max(0, j - 2); b <= Math.min(H - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(W - 1, i + 2); a++) if (S.terrain[b * W + a] === T_WATER) { v += S.elev[b * W + a]; n++; } o[j * W + i] = n ? v / n : 0; }
  return o;
}

/* ------------------------------------------------------------------ what the tiles are */

/** What a tile is to the outline: 0 water, 1 rock, 2 + its level on open ground; 32 more where the ground was built level (a building, a ramp) or the rock is bored through (a tunnel of road or rail: its mouth stands at the side of its tile, so the rock must too). */
function landKind(t) { const k = S.terrain[t]; return k === T_WATER ? 0 : k === T_ROCK ? 1 : 2 + S.elev[t]; }
function landHard(t) { return S.ramp[t] || S.bAt[t] || (S.terrain[t] === T_ROCK && (S.road[t] || (S.rail && S.rail[t]))); }
function landSig(t) { return landKind(t) | (landHard(t) ? 32 : 0) | (S.terrain[t] === T_WATER ? S.elev[t] << 6 & 192 : 0); }
/** A rock tile's level is the ground's round it (so it makes no cliff of its own), and never above its own. */
function landLevel(t) {
  if (S.terrain[t] !== T_ROCK) return S.elev[t];
  const i = t % S.W; let m = -1;
  for (const u of [i ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W]) if (u >= 0 && u < S.terrain.length && S.terrain[u] === T_GROUND) m = Math.max(m, S.elev[u]);
  return m < 0 ? S.elev[t] : Math.min(m, S.elev[t]);
}

/* ------------------------------------------------------------------ noise, joined up every 32 tiles, made once */

function landNoise() {
  if (LAND.noise) return LAND.noise;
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
  return (LAND.noise = { n, A, B });
}
/** How much of the ground round a point `r` tiles wide lies up to u r from it (a soft triangle, not a box). */
function landCdf(u) { return u <= -1 ? 0 : u >= 1 ? 1 : u < 0 ? (1 + u) * (1 + u) / 2 : 1 - (1 - u) * (1 - u) / 2; }
/** The weights of the tile before, a tile and the one after, at each of its Q steps. */
function landWeights(r) {
  const Q = LAND.Q, w = new Float32Array(Q * 3);
  for (let k = 0; k < Q; k++) for (let a = -1; a <= 1; a++) w[k * 3 + a + 1] = landCdf((a + 1 - k / Q) / r) - landCdf((a - k / Q) / r);
  return w;
}

/* ------------------------------------------------------------------ the outlines */

/**
 * The land from tile (i0, j0) to (i1, j1) (not included), sampled Q a tile: which level, water or rock each point is, and
 * the field each edge is cut from. Kept in one set of arrays, made again by the next call.
 */
function landField(i0, j0, i1, j1) {
  const G = R.land, W = G.W, H = G.H, Q = LAND.Q, w = i1 - i0, h = j1 - j0, n = w * Q + 1, m = h * Q + 1, N = n * m;
  const mw = w + 2, K = new Uint8Array(mw * (h + 2)), Lv = new Uint8Array(mw * (h + 2)), Hd = new Uint8Array(mw * (h + 2));
  let lo = 99, hi = 0, wet = 0, dry = 0, rock = 0, sea = 99;
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const t = clamp(j0 + j, 0, H - 1) * W + clamp(i0 + i, 0, W - 1), q = (j + 1) * mw + i + 1, k = landKind(t);
    K[q] = k > 1 ? 2 : k; Hd[q] = landHard(t) ? 1 : 0;
    if (k) { const e = Lv[q] = landLevel(t); if (e < lo) lo = e; if (e > hi) hi = e; dry = 1; } else { const e = Lv[q] = S.elev[t]; if (e < sea) sea = e; wet = 1; }
    if (k === 1) rock = 1;
  }
  if (!dry) { lo = hi = 0; } else if (sea < lo) lo = sea; // (land above its lake has a cliff over the water, whether or not there is lower ground near)
  const F = LAND.F && LAND.F.N >= N ? LAND.F : (LAND.F = { N, f: Array.from({ length: 8 }, () => new Float32Array(N)), lv: new Int8Array(N), k: new Uint8Array(N), h: new Float32Array(N), c: new Float32Array(N), b: new Float32Array(N), d: new Float32Array(N), e: new Float32Array(N), nx: new Int32Array(N), out: null });
  const NS = landNoise(), nn = NS.n, w1 = LAND.w1 || (LAND.w1 = landWeights(LAND.reach)), w2 = LAND.w2 || (LAND.w2 = landWeights(LAND.reachRock));
  // the masks: 0 land (or water), 1 .. each level above the lowest, 7 rock
  const masks = [];
  if (wet) masks.push({ id: 0, is: (q) => K[q] !== 0 });
  for (let e = lo + 1; e <= Math.min(hi, lo + 6); e++) masks.push({ id: e - lo, e, is: (q) => K[q] !== 0 && Lv[q] >= e }); 
  if (rock) masks.push({ id: 7, rock: 1, is: (q) => K[q] === 1 });
  const M = new Uint8Array(mw * (h + 2)), rag = G.L.rag, chip = G.L.chip;
  for (const mk of masks) {
    const f = F.f[mk.id], ww = mk.rock ? w2 : w1; let any = 0, all = 1;
    for (let q = 0; q < M.length; q++) { const v = M[q] = mk.is(q) ? 1 : 0; any |= v; all &= v; }
    mk.any = any; mk.all = all;
    if (!any || all) { f.fill(any, 0, N); continue; }
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const tj = Math.min(j, h - 1), ti = Math.min(i, w - 1); if (tj !== j && ti !== i && !(j === h && i === w)) continue;
      const q = (tj + 1) * mw + ti + 1, own = M[q], xe = i === w ? 1 : Q, ye = j === h ? 1 : Q;
      const s8 = M[q - mw - 1] + M[q - mw] + M[q - mw + 1] + M[q - 1] + own + M[q + 1] + M[q + mw - 1] + M[q + mw] + M[q + mw + 1];
      const X0 = i * Q, Y0 = j * Q;
      if (s8 === 0 || s8 === 9) { for (let y = 0; y < ye; y++) { const o = (Y0 + y) * n + X0; f.fill(own, o, o + xe); } continue; }
      // (by water the edge is worn smooth, by dry land it breaks in blocks)
      let near = 0; if (!mk.rock) for (const u of [q, q - 1, q + 1, q - mw, q + mw, q - mw - 1, q - mw + 1, q + mw - 1, q + mw + 1]) if (!K[u]) near = 1;
      const amp = mk.rock ? G.L.rugged : near ? rag : chip, T = near ? NS.A : NS.B, bx = (i0 + i) * Q, by = (j0 + j) * Q;
      // How near the closest tile of the other kind is: beyond LAND.core from it (LAND.coreHard where one of the two is a building or a ramp) a point is what its tile is.
      const o9 = (u) => (u >= 0 && u < M.length && M[u] !== own ? (Hd[q] | Hd[u] ? LAND.coreHard : LAND.core) : -9), n9 = o9(q - mw), e9 = o9(q + 1), s9 = o9(q + mw), w9 = o9(q - 1), tv = n9 > 0 && s9 > 0 ? LAND.thin : 1, th = e9 > 0 && w9 > 0 ? LAND.thin : 1, sn = Math.min(n9, tv), ss = Math.min(s9, tv), se = Math.min(e9, th), sw = Math.min(w9, th), dne = sn < 0 && se < 0 ? o9(q - mw + 1) : -9, dse = ss < 0 && se < 0 ? o9(q + mw + 1) : -9, dsw = ss < 0 && sw < 0 ? o9(q + mw - 1) : -9, dnw = sn < 0 && sw < 0 ? o9(q - mw - 1) : -9;
      const rd = Hd[q] ? 0.08 : 0.34, edge = j === h || i === w; // (the last row and column belong to the next tile over: worked out as that tile's first)
      // Rock that touches rock at a corner alone is joined there by a low neck (nobody gets through between them).
      let neck = 0; if (mk.rock) for (const [z, a, b, c] of [[1, -1, -mw, -mw - 1], [2, 1, -mw, 1 - mw], [4, -1, mw, mw - 1], [8, 1, mw, mw + 1]]) { const at = (u) => (q + u >= 0 && q + u < M.length ? M[q + u] : own); if (own ? !at(a) && !at(b) && at(c) : at(a) && at(b) && !at(c)) neck |= z; }
      const rough = own && !mk.rock && !Hd[q] && s8 <= 4 ? 0.10 : 0; // (what is a tile or two wide has nothing but its own rounding: it is chipped too)
      let r0 = 0, r1 = 0, r2 = 0;
      for (let y = 0; y < ye; y++) {
        const wy = (edge && j === h ? Q : y), yk = wy === Q ? 0 : wy, sh = wy === Q ? mw : 0;
        const A = ww[yk * 3], B = ww[yk * 3 + 1], C = ww[yk * 3 + 2], sx = i === w ? 1 : 0, p = q + sh + sx;
        const at = (z) => (z >= 0 && z < M.length ? M[z] : own);
        r0 = A * at(p - mw - 1) + B * at(p - 1) + C * at(p + mw - 1); r1 = A * at(p - mw) + B * at(p) + C * at(p + mw); r2 = A * at(p - mw + 1) + B * at(p + 1) + C * at(p + mw + 1);
        const o = (Y0 + y) * n + X0, ny = (((by + y) % nn) + nn) % nn * nn;
        const bn = ((bx % nn) + nn) % nn; // (a tile never runs over the noise's edge: it is whole tiles wide)
        for (let x = 0; x < xe; x++) {
          let s = ww[x * 3] * r0 + ww[x * 3 + 1] * r1 + ww[x * 3 + 2] * r2;
          if (s > 0.02 && s < 0.98) s += amp * T[ny + bn + x] * Math.min(1, 4 * s * (1 - s) * 1.6);
          const fx = x / Q, fy = y / Q, gx = 1 - fx, gy = 1 - fy, u = Math.min(fx - sw, gx - se), v = Math.min(fy - sn, gy - ss);
          // (an outer corner is round, not square; nearly square where it is built on)
          const c = Math.min(u < rd && v < rd ? rd - Math.hypot(rd - u, rd - v) : Math.min(u, v), Math.max(gx, fy) - dne, Math.max(gx, gy) - dse, Math.max(fx, gy) - dsw, Math.max(fx, fy) - dnw);
          if (own) { const z = 0.5 + (rough ? c - rough * clamp(0.45 + 0.8 * NS.B[ny + bn + x], 0, 1) : c) * 1.3; if (s < z) s = z; } else { const z = 0.5 - c * 1.3; if (s > z) s = z; }
          if (neck) { const nk = (a, b) => (own && a + b < 1 ? Math.abs(a - b) * 0.707 : Math.hypot(a, b)), d = Math.min(neck & 1 ? nk(fx, fy) : 9, neck & 2 ? nk(gx, fy) : 9, neck & 4 ? nk(fx, gy) : 9, neck & 8 ? nk(gx, gy) : 9), z = 0.5 + (0.21 + 0.05 * T[ny + bn + x] - d) * 1.6; if (s < z) s = z; }
          f[o + x] = s;
        }
      }
    }
  }
  // each point: what it is, and its level (water: its tile's own)
  const lv = F.lv, k = F.k; lv.fill(lo, 0, N); k.fill(2, 0, N);
  for (const mk of masks) if (mk.e) { const f = F.f[mk.id]; if (mk.all) lv.fill(mk.e, 0, N); else if (mk.any) for (let q = 0; q < N; q++) if (f[q] > 0.5) lv[q] = mk.e; }
  if (wet) { const f = F.f[0]; for (let q = 0; q < N; q++) if (f[q] <= 0.5) { k[q] = 0; lv[q] = Lv[(Math.min(h - 1, ((q / n) | 0) >> 4) + 1) * mw + Math.min(w - 1, (q % n) >> 4) + 1]; } }
  if (rock) { const f = F.f[7]; for (let q = 0; q < N; q++) if (f[q] > 0.5) k[q] = 1; }
  return { i0, j0, w, h, n, m, F, masks, lo, hi, wet, dry, rock, K, Lv, mw };
}

/**
 * A field cut at a half: { path, lines }, in tiles. The lines run with the inside on their left (so along a southern rim
 * they go from left to right); the path is closed round the edges of what was looked at.
 */
function landCut(A, id) {
  const { n, m, F, i0, j0 } = A, f = F.f[id], D = 2, d = D / LAND.Q, w = ((n - 1) / D) + 1, h = ((m - 1) / D) + 1;
  const V = LAND.V && LAND.V.length >= (w + 2) * (h + 2) ? LAND.V : (LAND.V = new Float32Array((w + 2) * (h + 2))), ww = w + 2, hh = h + 2;
  V.fill(0, 0, ww * hh);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * D * n, q = (y + 1) * ww + 1; x < w; x++, o += D, q++) V[q] = f[o];
  const nx = LAND.nx && LAND.nx.length >= ww * hh * 2 ? LAND.nx : (LAND.nx = new Int32Array(ww * hh * 2)); nx.fill(-1, 0, ww * hh * 2);
  const starts = [];
  for (let y = 0; y < hh - 1; y++) for (let x = 0; x < ww - 1; x++) {
    const k = y * ww + x, c = (V[k] > 0.5 ? 1 : 0) | (V[k + 1] > 0.5 ? 2 : 0) | (V[k + ww + 1] > 0.5 ? 4 : 0) | (V[k + ww] > 0.5 ? 8 : 0);
    if (!c || c === 15) continue;
    const T = k * 2, B = (k + ww) * 2, Lf = k * 2 + 1, Rt = (k + 1) * 2 + 1, go = (a, b) => { nx[a] = b; starts.push(a); };
    switch (c) { case 1: go(Lf, T); break; case 2: go(T, Rt); break; case 3: go(Lf, Rt); break; case 4: go(Rt, B); break; case 5: go(Lf, T); go(Rt, B); break; case 6: go(T, B); break; case 7: go(Lf, B); break;
      case 8: go(B, Lf); break; case 9: go(B, T); break; case 10: go(T, Rt); go(B, Lf); break; case 11: go(B, Rt); break; case 12: go(Rt, Lf); break; case 13: go(Rt, T); break; case 14: go(T, Lf); }
  }
  const at = (e, P) => { const k = e >> 1, x = k % ww, y = (k / ww) | 0, a = V[k], b = e & 1 ? V[k + ww] : V[k + 1], u = (0.5 - a) / (b - a); P.push(i0 + (x - 1 + (e & 1 ? 0 : u)) * d, j0 + (y - 1 + (e & 1 ? u : 0)) * d); };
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
/** Kept pictures of this biome (made again when another biome's map is laid). */
function landPic(id, make) {
  const G = R.land; if (!LAND.pics || LAND.picsOf !== G.b) { LAND.pics = new Map(); LAND.picsOf = G.b; }
  let c = LAND.pics.get(id); if (!c) LAND.pics.set(id, c = make()); return c;
}
/** The pixels a tile the pictures come in: 32, 64 or 128. */
function landPx(k) { return k <= 1.01 ? 32 : k <= 2.01 ? 64 : 128; }
/** The ground with its drifts laid in, over 16 x 16 tiles. */
function landGround(px) {
  return landPic('ground' + px, () => {
    const G = R.land, n = 16 * px, c = landCanvas(n, n), g = c.getContext('2d'), im = ART['ground-nl-' + G.b].img; g.imageSmoothingQuality = 'high';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.drawImage(im, x * 4 * px, y * 4 * px, 4 * px, 4 * px);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = G.L.drift; g.drawImage(ART['drifts-nl-' + G.b].img, 0, 0, n, n);
    g.globalAlpha = 1; const v = Math.round(255 * G.L.lift); g.globalCompositeOperation = 'color-dodge'; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = G.L.pale; g.fillRect(0, 0, n, n);
    return c;
  });
}
function landScaled(key, w, h) { return landPic(key + w, () => { const im = ART[key].img; if (im.width === w) return im; const c = landCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return c; }); }
/** The cliff strips at `px` a tile (96 at most), in the shade of the way they face: 0 toward the light .. 3 away from it. */
function landCliff(px, lit) {
  px = Math.min(px, LAND.face);
  return landPic(`cliff${px}|${lit}`, () => {
    const im = ART['cliff-nl-' + R.land.b].img, k = px / LAND.face, c = landCanvas(im.width * k, Math.ceil(im.height * k)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, im.width * k, im.height * k);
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

/* ------------------------------------------------------------------ painting */

/** Paint tiles i0..i1 x j0..j1 into a bake, before the tiles themselves are drawn (paintTile then leaves the ground alone: ctx.landDone). */
function landBake(ctx, i0, j0, i1, j1) {
  const G = R.land, p = G.patch; ctx.landDone = true;
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(i1, G.W - 1); j1 = Math.min(j1, G.H - 1);
  if (p && i0 >= p.i0 && j0 >= p.j0 && i1 < p.i1 && j1 < p.j1) { landPaint(ctx, p.B, i0, j0, i1 + 1, j1 + 1); return; }
  if (ctx === R.mapCtx && !i0 && !j0 && i1 === G.W - 1 && j1 === G.H - 1) { landWhole(ctx); return; }
  for (let j = j0; j <= j1; j = (j | 7) + 1) for (let i = i0; i <= i1; i = (i | 7) + 1) landPaint(ctx, landBlock(i >> 3, j >> 3), i, j, Math.min(i1, i | 7) + 1, Math.min(j1, j | 7) + 1);
}
/**
 * The whole map: outlines and light take about 5 ms for every 8 x 8 tiles, too long for a big map at one go. So what is nearest
 * the view is painted whole for LAND.budget ms, and the rest for the moment in plain tiles (landRough), made good a block or
 * so a frame (landLater), the nearest first. A sharp chunk is never painted from a rough block, so only a far look right at the start sees any.
 */
function landWhole(ctx) {
  const G = R.land, t0 = performance.now(), L = []; G.later.clear();
  for (let b = 0; b * 8 < G.H; b++) for (let a = 0; a * 8 < G.W; a++) L.push([a, b, landAway(a, b)]);
  L.sort((p, q) => p[2] - q[2]);
  for (const [a, b] of L) {
    const id = b * 4096 + a, fine = G.blocks.has(id) || performance.now() - t0 < LAND.budget; if (!fine) G.later.add(id);
    landPaint(ctx, fine ? landBlock(a, b) : landRough(a * 8, b * 8, Math.min(G.W, a * 8 + 8), Math.min(G.H, b * 8 + 8)), a * 8, b * 8, Math.min(G.W, a * 8 + 8), Math.min(G.H, b * 8 + 8));
  }
}
/** How far block (a, b) is from the middle of the view (before there is one: of the map), squared. */
function landAway(a, b) { const v = R.cam && R.cam.z > 0, x = v ? R.cam.x : R.land.W / 2, y = v ? R.cam.y : R.land.H / 2; return (a * 8 + 4 - x) ** 2 + (b * 8 + 4 - y) ** 2; }
/** Tiles i0..i1 x j0..j1 as they are, square and unlit, for the first moment (landWhole). */
function landRough(i0, j0, i1, j1) {
  const G = R.land, B = { one: -2, wet: false, dry: false, rock: false, hi: 0, levels: [], water: new Path2D(), land: null, open: null, shore: null, crag: new Path2D(), light: null, rough: true }, at = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const t = j * G.W + i, k = landKind(t), e = landLevel(t); if (!k) { B.wet = true; B.water.rect(i, j, 1, 1); continue; } B.dry = true; if (e > B.hi) B.hi = e; if (k === 1) { B.rock = true; B.crag.rect(i, j, 1, 1); } at.push([i, j, e]); }
  for (let e = 1; e <= B.hi; e++) { const P = new Path2D(); for (const [i, j, v] of at) if (v < e) P.rect(i, j, 1, 1); B.levels.push({ e, P, C: null }); }
  return B;
}
/** Each frame, until it's done: the blocks landWhole left rough are painted as they should be, and a shoreline changed since is followed again. */
function landLater() {
  const G = R.land; if (G.of !== S || (!G.later.size && !G.stale.size)) return;
  const t0 = performance.now();
  if (G.stale.size) { const id = G.stale.values().next().value; G.stale.delete(id); G.shores.delete(id); if (id % 4096 * 8 < G.W && (id >> 12) * 8 < G.H) landShore(id % 4096, id >> 12); }
  while (G.later.size && performance.now() - t0 < 4) {
    let best = -1, far = 1e9; for (const id of G.later) { const d = landAway(id % 4096, id >> 12); if (d < far) { far = d; best = id; } }
    G.later.delete(best); const i = best % 4096 * 8, j = (best >> 12) * 8; redrawRegion(i, j, i + 7, j + 7, true);
  }
}
/** All of it at once (for a picture of the map, or a check). */
function landSettle() { const G = R.land; if (G && G.of === S) while (G.later.size || G.stale.size) landLater(); }
/** One tile's ground, where it isn't painted yet (in place of paintGround). Its fertile soil is always in it. */
function landTile(ctx, i, j) { if (!ctx.landDone && !ctx.over) { landBake(ctx, i, j, i, j); ctx.landDone = false; } return true; }
/** What block (a, b) of 8 x 8 tiles is painted from: worked out once and kept (it changes only with the land: landChanged). */
function landBlock(a, b) {
  const G = R.land, id = b * 4096 + a; let B = G.blocks.get(id);
  if (!B) {
    if (G.blocks.size >= LAND.keep) { const [k, o] = G.blocks.entries().next().value; if (o.light) o.light.width = 0; G.blocks.delete(k); }
    G.blocks.set(id, B = landMake(a * 8, b * 8, Math.min(G.W, a * 8 + 8), Math.min(G.H, b * 8 + 8)));
  }
  return B;
}
/** The outlines, light and cliffs of tiles i0..i1 x j0..j1 (i1, j1 not included), whatever size they're painted at. */
function landMake(i0, j0, i1, j1) {
  const G = R.land;
  let one = -1, e0 = 99, e1 = 0;
  for (let j = Math.max(0, j0 - 4); j < Math.min(G.H, j1 + 2); j++) for (let i = Math.max(0, i0 - 4); i < Math.min(G.W, i1 + 2); i++) { const v = landKind(j * G.W + i), e = S.elev[j * G.W + i]; if (one === -1) one = v; else if (v !== one) one = -2; if (e < e0) e0 = e; if (e > e1) e1 = e; }
  if (one >= 0) return { one, wet: one === 0, dry: one >= 2, rock: one === 1, hi: Math.max(0, one - 2), light: null }; // (all of a kind as far as anything reaches)
  // (a drop of three levels or more hangs further down and throws a longer shade)
  const far = e1 - e0 >= 2 ? 1 : 0, A = landField(i0 - LAND.side - 2 * far, j0 - LAND.up - far, i1 + LAND.down + far, j1 + LAND.down + far), cuts = {};
  for (const mk of A.masks) if (mk.any && !mk.all) cuts[mk.id] = landCut(A, mk.id);
  const but = (c) => { const P = new Path2D(); P.rect(A.i0 - 1, A.j0 - 1, A.w + 2, A.h + 2); if (c) P.addPath(c.path); return P; }; // (all but what lies inside: filled 'evenodd')
  const B = { one, wet: A.wet, dry: A.dry, rock: A.rock, hi: A.hi, levels: [], water: cuts[0] ? but(cuts[0]) : null, land: cuts[0] ? cuts[0].path : null, open: cuts[7] ? but(cuts[7]) : null, shore: cuts[0] ? cuts[0].lines : null, crag: cuts[7] ? cuts[7].path : null };
  if (A.dry) for (const mk of A.masks) if (mk.e && !mk.all) B.levels.push({ e: mk.e, P: but(cuts[mk.id]), C: cuts[mk.id] ? cuts[mk.id].path : null });
  landRelief(B, A, i0, j0, i1, j1);
  landFaces(B, A, cuts, i0, j0, i1, j1);
  return B;
}
const _landAt = [0, 0, 1];
/** Paint tiles i0..i1 x j0..j1 (i1, j1 not included), all within block B: everything under the roads, deposits and plants. */
function landPaint(ctx, B, i0, j0, i1, j1) {
  const G = R.land, k = ctx.hdScale || 1, px = landPx(k), L = G.L, w = i1 - i0, h = j1 - j0;
  const each = (m, f) => { for (let j = Math.max(0, j0 - m); j < Math.min(G.H, j1 + m); j++) for (let i = Math.max(0, i0 - m); i < Math.min(G.W, i1 + m); i++) if (S.ramp[tIdx(i, j)] && S.terrain[tIdx(i, j)] === T_GROUND) f(ctx, i, j, px); };
  ctx.save(); ctx.scale(TP, TP);
  ctx.beginPath(); ctx.rect(i0, j0, w, h); ctx.clip();
  if (B.dry && B.one !== 1) {
    landTiles(ctx, landGround(px), 16, i0, j0, i1, j1);
    landVary(ctx, i0, j0, i1, j1);
    landBeds(ctx, i0, j0, i1, j1, px);
    // Each level under the top one is a step darker (so a level always has the same colour, whatever is beside it).
    if (landDark(B.hi)) { ctx.fillStyle = `rgba(${L.dark},${landDark(B.hi)})`; ctx.fillRect(i0, j0, w, h); }
    if (B.levels) { for (const l of B.levels) { ctx.fillStyle = `rgba(${L.dark},${landDim(l.e)})`; ctx.fill(l.P, 'evenodd'); } each(0, landClimb); }
    if (S.fert) { ctx.save(); ctx.scale(1 / TP, 1 / TP); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (S.terrain[tIdx(i, j)] !== T_ROCK && fertNear(i, j)) paintFertile(ctx, i, j, i * TP, j * TP, tIdx(i, j), null, 0); ctx.restore(); }
  }
  if (B.wet) {
    ctx.save(); if (B.water) ctx.clip(B.water, 'evenodd');
    landTiles(ctx, landWater(px), 4, i0, j0, i1, j1);
    if (S.ford) landFords(ctx, i0, j0, i1, j1, px);
    if (B.one === 0) { ctx.fillStyle = `rgba(${L.abyss.join()},${L.abyssA})`; ctx.fillRect(i0, j0, w, h); } // (elsewhere it's in the light's picture)
    ctx.restore();
  }
  if (B.rock) { ctx.save(); if (B.crag) ctx.clip(B.crag); landTiles(ctx, landScaled('rock-nl-' + G.b, 8 * px, 8 * px), 8, i0, j0, i1, j1); ctx.restore(); }
  if (B.rough) each(0, landRamp);
  if (B.light) {
    const q = 1 / LAND.Q, c = B.light; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(c, 0.5, 0.5, c.width - 1, c.height - 1, B.x - q, B.y - q, (c.width - 1) * q, (c.height - 1) * q); // (sample x stands at tile B.x + (x - 1) / Q)
    each(1, landRamp);
    landHang(ctx, B, px, i0, j0, i1, j1);
  }
  if (B.dry && B.one !== 1) landBits(ctx, i0, j0, i1, j1, px);
  ctx.restore();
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
  const px = landPx(ctx.hdScale || 1), c = landScaled('rock-nl-' + R.land.b, 8 * px, 8 * px), a = 5 / 32, b = 27 / 32, at = (x, y, u, v) => landTiles(ctx, c, 8, i + x, j + y, i + u, j + v);
  ctx.save(); ctx.scale(TP, TP); at(a, a, b, b);
  if (nb[0]) at(a, 0, b, a); if (nb[1]) at(b, a, 1, b); if (nb[2]) at(a, b, b, 1); if (nb[3]) at(0, a, a, b);
  ctx.restore();
}
/** The lakes' own picture, at the size it's painted. */
function landWater(px) { const im = R.tex.water.img; return landPic('water' + px, () => { if (im.width === 4 * px) return im; const c = landCanvas(4 * px, 4 * px), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, 4 * px, 4 * px); return c; }); }

/** How much darker level e is than the one above it, and all told than the top. */
function landDim(e) { const L = R.land.L, l = e + (R.levelOffset || 0); return (R.skyFloor && l > 0 && l <= 2 ? L.deep[2 - l] : L.step[Math.min(6, l)]) || 0; }
function landDark(e) { let a = 1; for (let l = e + 1; l <= R.land.top; l++) a *= 1 - landDim(l); return 1 - a; }
/** The level at the foot of ramp (i, j), which climbs toward d. */
function landFoot(i, j, d) { const e = S.elev[tIdx(i, j)], up = groundElev(i + d[0], j + d[1]); return up !== null && up > e ? e : e - 1; }
/** The fords in the water of tiles x0..x1 x y0..y1: their gravel and stepping stones run up to the shore as it's drawn, and out into the deeper water unevenly. */
function landFords(ctx, x0, y0, x1, y1, px) {
  const is = (i, j) => inMap(i, j) && S.ford[tIdx(i, j)]; let any = 0;
  for (let j = y0 - 1; j <= y1 && !any; j++) for (let i = x0 - 1; i <= x1; i++) if (is(i, j)) { any = 1; break; }
  if (!any || !ART.ford) return;
  const u = Math.min(px, 64), w = x1 - x0, h = y1 - y0, c = landCanvas(w * u, h * u), g = c.getContext('2d'), q = 6, m = landCanvas((w + 2) * q, (h + 2) * q), f = m.getContext('2d'), N = landNoise().A, nn = LAND.noise.n;
  g.scale(u, u); g.translate(-x0, -y0); landTiles(g, landPic('ford' + u, () => ART.ford.img), 4, x0, y0, x1, y1);
  for (let j = y0 - 1; j <= y1; j++) for (let i = x0 - 1; i <= x1; i++) {
    let on = is(i, j); if (!on && inMap(i, j) && S.terrain[tIdx(i, j)] !== T_WATER) for (let b = -1; b <= 1 && !on; b++) for (let a = -1; a <= 1; a++) if (is(i + a, j + b)) { on = 1; break; } // (under the shore's own outline)
    if (!on) continue;
    const X = (i - x0 + 1) * q, Y = (j - y0 + 1) * q, out = (a, b) => !is(i + a, j + b) && inMap(i + a, j + b) && S.terrain[tIdx(i + a, j + b)] === T_WATER, L = out(-1, 0), Rt = out(1, 0), T = out(0, -1), B = out(0, 1);
    for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) { const d = Math.min(L ? a : 9, Rt ? q - 1 - a : 9, T ? b : 9, B ? q - 1 - b : 9), v = N[(((j * LAND.Q + (b * LAND.Q / q | 0)) % nn + nn) % nn) * nn + ((i * LAND.Q + (a * LAND.Q / q | 0)) % nn + nn) % nn]; if (d + 1.6 * v > 0.2) f.fillRect(X + a, Y + b, 1, 1); }
  }
  g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.drawImage(m, q, q, w * q, h * q, x0, y0, w, h);
  ctx.drawImage(c, x0, y0, w, h);
}
/**
 * The ground Stone, Ore and Crystal come out of: bare, stained and strewn with their own rubble, reaching a little past their
 * tiles, so a field is one outcrop in the land and its colour shows from far out (R_BOULDER 2, R_ORE 3, R_CRYSTAL 4: LAND.look's bed).
 */
function landBeds(ctx, i0, j0, i1, j1, px) {
  const G = R.land;
  for (let j = Math.max(0, j0 - 1); j < Math.min(G.H, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(G.W, i1 + 1); i++) {
    const t = j * G.W + i, k = S.res[t]; if (!k || !landBedOf(k) || S.road[t] || (S.rail && S.rail[t]) || S.terrain[t] !== T_GROUND) continue;
    const c = landBed(k, Math.floor(hash2(i, j, 6260) * 5), px), [dx, dy] = landShift(k, i, j);
    ctx.drawImage(c, i + 0.5 + dx - 0.95, j + 0.54 + dy - 0.95, 1.9, 1.9);
  }
}
/** What bed deposit k has in this biome: the look's own, or one made of its shade and its wet earth (a look may leave it out). */
function landBedOf(k) {
  const L = R.land.L; if (L.bed && L.bed[k]) return L.bed[k]; if (k < 2 || k > 4) return null;
  const w = L.wet, s = L.shade, m = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f)), hex = (c) => '#' + c.map((v) => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('');
  if (!L.bed) L.bed = {};
  return (L.bed[k] = k === 2 ? [m(w, [214, 208, 196], 0.62), 0.5, hex(m(w, [206, 202, 192], 0.7)), 0.5] : k === 3 ? [m(s, [40, 28, 24], 0.6), 0.55, hex(m(s, [48, 38, 34], 0.6)), 0.5] : [m(w, [84, 62, 96], 0.4), 0.55, hex(m(w, [92, 78, 100], 0.5)), 0.4]);
}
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
    const tint = landPic(`dust${k}`, () => { const s = ART['bits-nl-' + G.b].img, q = landCanvas(s.width, s.height), f = q.getContext('2d'); f.drawImage(s, 0, 0); f.globalCompositeOperation = 'source-atop'; f.globalAlpha = da; f.fillStyle = dust; f.fillRect(0, 0, q.width, q.height); return q; }), Z = tint.width / 8;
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
 * Keep the crude of seep sp, on tile (i, j), to its own ground as it's drawn: it stops at the cliff's, the shore's or the
 * rock's natural outline, not at the side of a tile. False where none of it can show.
 */
function landSeep(ctx, sp, i, j) {
  const t = tIdx(i, j); if (S.road[t] || (S.rail && S.rail[t]) || S.bAt[t] || S.ramp[t] || (S.res[t] && !sp.set.has(t))) return !!(sp.set.has(t) && !S.road[t] && !(S.rail && S.rail[t]));
  const B = landBlock(i >> 3, j >> 3); if (B.one >= 0) return sp.set.has(t) || (B.dry && sp.tiles.some((u) => S.elev[u] === S.elev[t]));
  let e0 = 99, e1 = 0; for (const u of sp.tiles) { e0 = Math.min(e0, S.elev[u]); e1 = Math.max(e1, S.elev[u]); } // (one that lies on two levels runs down over the edge between them)
  const lo = B.levels.find((l) => l.e === e0), hi = B.levels.find((l) => l.e === e1 + 1);
  if (lo && !lo.C) return false;
  ctx.scale(TP, TP); if (B.land) ctx.clip(B.land); if (lo) ctx.clip(lo.C); if (hi) ctx.clip(hi.P, 'evenodd'); if (B.open) ctx.clip(B.open, 'evenodd'); ctx.scale(1 / TP, 1 / TP);
  return true;
}
/** A ramp's ground: it climbs from one level's colour to the next. */
function landClimb(ctx, i, j, px) {
  const d = slopeDir(i, j); if (!d) return;
  const e = landFoot(i, j, d), L = R.land.L, g = ctx.createLinearGradient(i + 0.5 - d[0] / 2, j + 0.5 - d[1] / 2, i + 0.5 + d[0] / 2, j + 0.5 + d[1] / 2);
  g.addColorStop(0, `rgba(${L.dark},${landDark(e)})`); g.addColorStop(1, `rgba(${L.dark},${landDark(e + 1)})`);
  landTiles(ctx, landGround(px), 16, i, j, i + 1, j + 1); ctx.fillStyle = g; ctx.fillRect(i, j, 1, 1);
}
/**
 * The way up it, as it is built: a graded ramp of packed earth laid against the ledge, darker than the ground, with two worn
 * lanes and low bars across it that hold the rain off. Its open sides fall away in broken rock (highest at the top of the
 * climb), a side cut into higher ground shows the cut (highest at the foot). Ramps side by side facing the same way are one wide ramp.
 */
function landRamp(ctx, i, j, px) {
  const d = slopeDir(i, j); if (!d) return;
  const e = landFoot(i, j, d), side = (a, b) => { // 0 open ground lower down (or water), 1 higher ground, 2 another ramp beside it, or rock
    if (!inMap(a, b)) return 2; const t = tIdx(a, b); if (S.terrain[t] === T_ROCK) return 2; if (S.terrain[t] !== T_GROUND) return 0;
    if (S.ramp[t]) { const q = slopeDir(a, b); return q && q[0] === d[0] && q[1] === d[1] ? 2 : S.elev[t] > e ? 1 : 0; } return S.elev[t] > e ? 1 : 0; };
  const k = d[1] < 0 ? 0 : d[0] > 0 ? 1 : d[1] > 0 ? 2 : 3, c = landRampPic(k, side(i + d[1], j - d[0]), side(i - d[1], j + d[0]), clamp(e, 0, R.land.top), Math.floor(hash2(i, j, 6301) * 3), px);
  ctx.drawImage(c, i - 0.25, j - 0.25, 1.5, 1.5);
}
/** Fine noise, 256 x 256 and joined up, about -1 .. 1: [soft lumps, grit]. */
function landGrain() {
  if (LAND.grain) return LAND.grain;
  const n = 256, make = (steps, seed) => { const o = new Float32Array(n * n); for (const [w, a] of steps) { const m = n / w, g = new Float32Array(m * m); for (let k = 0; k < m * m; k++) g[k] = hash2(k % m, (k / m) | 0, seed + w) * 2 - 1;
    for (let y = 0; y < n; y++) { const b = y / w, r = Math.floor(b), v = smoothstep01(b - r), A = r * m, B = ((r + 1) % m) * m; for (let x = 0; x < n; x++) { const c = x / w, q = Math.floor(c), u = smoothstep01(c - q), z = (q + 1) % m; o[y * n + x] += a * ((g[A + q] * (1 - u) + g[A + z] * u) * (1 - v) + (g[B + q] * (1 - u) + g[B + z] * u) * v); } } } return o; };
  return (LAND.grain = [make([[64, 0.5], [32, 0.5], [16, 0.35]], 6311), make([[8, 0.5], [4, 0.45], [2, 0.4], [1, 0.25]], 6312)]);
}
/** The ground's and the rock's own colours, 192 x 192 at 128 a tile, for what is built of them. */
function landStuff() {
  return landPic('stuff', () => {
    const G = R.land, n = 192, read = (im, per, x, y) => { const c = landCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true }), q = im.width / per; g.imageSmoothingQuality = 'high'; g.drawImage(im, x * q, y * q, 1.5 * q, 1.5 * q, 0, 0, n, n); try { return g.getImageData(0, 0, n, n).data; } catch (e) { return new Uint8ClampedArray(n * n * 4).fill(118); } }; // (plain, where a picture can't be read: a page opened from a file)
    const mean = (d) => { const o = [0, 0, 0]; for (let k = 0; k < d.length; k += 4) { o[0] += d[k]; o[1] += d[k + 1]; o[2] += d[k + 2]; } return o.map((v) => Math.max(1, v / (d.length / 4))); };
    const earth = read(ART['ground-nl-' + G.b].img, 4, 0.3, 0.4), rock = read(ART['rock-nl-' + G.b].img, 8, 2, 3), sum = (p, v) => p + v;
    return { earth, rock, even: 1 / mean(earth).reduce(sum, 0), rockGain: 354 / Math.max(120, mean(rock).reduce(sum, 0)) };
  });
}
/** A ramp's picture, 1.5 tiles a side with the tile in its middle: k which way it climbs (north, east, south, west), l and r what lies along its left and right as seen walking up (landRamp), e the level at its foot, v one of three. */
function landRampPic(k, l, r, e, v, px) {
  return landPic(`ramp${k}${l}${r}|${e}|${v}|${px}`, () => {
    if (px < 128) { // (from the full size; worked up a little when it's small, so that it's still seen from far out)
      const s = landRampPic(k, l, r, e, v, 128), n = Math.round(1.5 * px), c = landCanvas(n, n), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; let from = s;
      if (px <= 32) { from = landCanvas(96, 96); const h = from.getContext('2d'); h.imageSmoothingQuality = 'high'; h.drawImage(s, 0, 0, 96, 96); }
      g.drawImage(from, 0, 0, n, n); return c;
    }
    const L = R.land.L, n = 192, N = n * n, H = new Float32Array(N), M = new Uint8Array(N), A = new Float32Array(N), U = new Float32Array(N), [soft, grit] = landGrain(), T = landStuff(), st = LAND.step;
    const ox = 37 * v + 61 * k + 11 * l, oy = 83 * v + 29 * k + 17 * r, no = (a, x, y) => a[((y + oy) & 255) * 256 + ((x + ox) & 255)];
    // How wide each side's rock is where it is highest: a face toward the south shows more of itself.
    const south = [k === 3, k === 1], north = [k === 1, k === 3], wide = (s, up) => (up ? (north[s] ? 0.30 : 0.13) : (south[s] ? 0.24 : 0.17));
    for (let y = 0, q = 0; y < n; y++) for (let x = 0; x < n; x++, q++) {
      const X = (x + 0.5) / 128 - 0.75, Y = (y + 0.5) / 128 - 0.75; // (from the tile's middle)
      const a = k === 0 ? X : k === 1 ? Y : k === 2 ? -X : -Y, b = k === 0 ? -Y : k === 1 ? X : k === 2 ? Y : -X; // (a: to the right, b: up)
      const u = a + 0.5, w = b + 0.5, s0 = no(soft, x, y), g0 = no(grit, x, y), t = clamp(w, 0, 1);
      let h = t * st, m = 1, al = 1;
      for (let s = 0; s < 2; s++) {
        const kind = s ? r : l; if (kind === 2) { if ((s ? 1 - u : u) < 0) al = 0; continue; }
        const f = s ? 1 - u : u, ro = 0.030 * s0 + 0.012 * g0;
        if (kind === 0) { const edge = 0.115 + ro, z = 0.035 + wide(s, 0) * t; if (f < edge) { const c = clamp(1 - (edge - f) / z, 0, 1); h *= c; m = 2; if (f < edge - z) al = 0; else al = Math.min(al, smoothstep01(clamp((f - edge + z) / 0.022, 0, 1))); } }
        else { const z = 0.03 + wide(s, 1) * (1 - t) + 0.6 * ro; if (f < 0) al = 0; else if (f < z) { h = h + (st - h) * smoothstep01(1 - f / z); m = 3; } }
      }
      const wob = 0.016 * Math.sin(w * 6.283 + 0.8) + 0.020 * s0, ln = (x) => Math.exp(-(((u - x - wob) / (0.078 + 0.016 * s0)) ** 2)), lane = Math.max(ln(0.31), ln(0.69)) * clamp(0.92 + 0.35 * s0 + 0.10 * g0, 0, 1);
      if (m === 1) { // the packed bed: two lanes worn into it, the marks of tracks on them, and low bars across, washed out here and there
        const c = (w * 10 + 10) % 1, bar = Math.exp(-((((w * 2 + 3.4 + 0.22 * s0 + 0.5 * (u - 0.5) * (u - 0.5)) % 1 - 0.5) / 0.075) ** 2)) * clamp(0.75 + 0.9 * s0, 0.1, 1);
        h += -0.022 * lane + 0.012 * lane * (Math.abs(c - 0.5) < 0.24 ? 1 : 0) * clamp(0.6 + s0, 0, 1) + 0.024 * bar * (1 - 0.75 * lane) + 0.007 * g0 + 0.012 * s0;
        U[q] = lane;
      } else { h += 0.030 * g0 + 0.030 * s0; }
      // Its foot runs out into the ground round and ragged, its top wears into the edge; the lanes run on a little at both ends.
      const mid = Math.abs(2 * u - 1), r3 = l === 2 && u < 0.5 || r === 2 && u >= 0.5 ? 0 : mid * mid * mid, e0 = 0.13 * s0 + 0.05 * g0, foot = m === 1 ? 0.24 : 0.12;
      const bed = smoothstep01(clamp((w + 0.10 - 0.16 * r3 + e0) / foot, 0, 1)) * smoothstep01(clamp((1.05 - 0.10 * r3 + 0.8 * e0 - w) / 0.17, 0, 1));
      al *= m === 1 ? Math.max(bed, 0.85 * lane * smoothstep01(clamp((w + 0.25 + 0.4 * e0) / 0.34, 0, 1)) * smoothstep01(clamp((1.16 + 0.4 * e0 - w) / 0.24, 0, 1))) : bed;
      H[q] = h; M[q] = m; A[q] = al;
    }
    const c = landCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true }), im = g.createImageData(n, n), o = im.data, fall = 1 / 128, C = new Float32Array(N), [sr, sg, sb] = L.shade, [lr, lg, lb] = L.sun, [W0, W1] = L.way || [L.wet.map((w, k) => w * 0.88 + L.sun[k] * 0.12), L.wet.map((w, k) => w * 0.62 + L.sun[k] * 0.38)]; // (way: loose earth, worn lanes)
    for (let y = 0, q = 0; y < n; y++) for (let x = 0; x < n; x++, q++) {
      const z = A[q] > 0 ? H[q] : 0; C[q] = x && y ? Math.max(z, 0.42 * C[q - 1] + 0.58 * C[q - 1 - n] - fall * 0.9) : z;
      const xl = x ? q - 1 : q, xr = x < n - 1 ? q + 1 : q, yt = y ? q - n : q, yb = y < n - 1 ? q + n : q, gx = (H[xr] - H[xl]) * 64, gy = (H[yb] - H[yt]) * 64, il = 1 / Math.sqrt(1 + gx * gx + gy * gy);
      const lit = Math.max(0, (0.5 * gx + 0.5 * gy + 0.707) * il) / 0.707, over = clamp((C[q] - z) * 14, 0, 1), m = M[q], p = q * 4;
      let R1, G1, B1, al = A[q];
      if (m === 1) { const lane = Math.min(1, U[q] * 1.05), f = (T.earth[p] + T.earth[p + 1] + T.earth[p + 2]) * T.even * (0.42 + 0.58 * Math.min(1.5, lit)); R1 = (W0[0] + (W1[0] - W0[0]) * lane) * f; G1 = (W0[1] + (W1[1] - W0[1]) * lane) * f; B1 = (W0[2] + (W1[2] - W0[2]) * lane) * f; }
      else { const f = T.rockGain * (0.50 + 0.62 * Math.min(1.5, lit)); R1 = T.rock[p] * f; G1 = T.rock[p + 1] * f; B1 = T.rock[p + 2] * f; if (lit > 1.05) { const a1 = Math.min(0.30, (lit - 1.05) * 0.8); R1 += (lr - R1) * a1; G1 += (lg - G1) * a1; B1 += (lb - B1) * a1; } }
      const sh = over * 0.55; R1 += (sr - R1) * sh; G1 += (sg - G1) * sh; B1 += (sb - B1) * sh;
      o[p] = clamp(R1, 0, 255); o[p + 1] = clamp(G1, 0, 255); o[p + 2] = clamp(B1, 0, 255); o[p + 3] = 255 * al;
    }
    g.putImageData(im, 0, 0);
    // It climbs from one level's shade to the next.
    const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][k], gr = g.createLinearGradient(96 - 64 * d[0], 96 - 64 * d[1], 96 + 64 * d[0], 96 + 64 * d[1]);
    gr.addColorStop(0, `rgba(${L.dark},${landDark(e)})`); gr.addColorStop(1, `rgba(${L.dark},${landDark(e + 1)})`); g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return c;
  });
}

/** One of the passes that blur a field: a box 2r + 1 samples wide, along rows (step 1) or columns (step n). */
function landBox(a, o, n, m, r, across) {
  const L = across ? n : m, C = across ? m : n, s = across ? 1 : n, q = across ? n : 1, k = 1 / (2 * r + 1);
  for (let c = 0; c < C; c++) {
    let p = c * q, sum = a[p] * (r + 1);
    for (let x = 1; x <= r; x++) sum += a[p + Math.min(L - 1, x) * s];
    for (let x = 0; x < L; x++) {
      o[p + x * s] = sum * k;
      sum += a[p + Math.min(L - 1, x + r + 1) * s] - a[p + Math.max(0, x - r) * s];
    }
  }
}

/**
 * The light on the land's shape, as one small see-through picture: cliffs and crags throw their shade to the lower right,
 * darken the ground at their feet and catch the light along their upper left; water shows its bed by the shore, and wets it.
 */
function landRelief(B0, A, i0, j0, i1, j1) {
  const { n, m, F, i0: I, j0: J, w, h } = A, Q = LAND.Q, N = n * m, { lv, k, h: Z, c: C, b: B, d: D, e: E } = F, L = R.land.L, st = LAND.step, NS = landNoise();
  const rk = F.f[7];
  for (let q = 0; q < N; q++) Z[q] = (lv[q] - A.lo) * st + (k[q] === 1 ? LAND.crag * clamp((rk[q] - 0.5) * 3.2, 0.55, 1) : 0);
  if (A.wet) { const G = R.land, wl = (i, j) => G.wl[clamp(j, 0, G.H - 1) * G.W + clamp(i, 0, G.W - 1)];
    for (let y = 0, q = 0; y < m; y++) for (let x = 0; x < n; x++, q++) { if (k[q]) continue; const u = I + x / Q - 0.5, v = J + y / Q - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; Z[q] = ((wl(i, j) * (1 - a) + wl(i + 1, j) * a) * (1 - b) + (wl(i, j + 1) * (1 - a) + wl(i + 1, j + 1) * a) * b - A.lo) * st - 0.1; } }
  // (a ramp climbs; it is never a step)
  for (let j = Math.max(0, J); j < Math.min(S.H, J + h); j++) for (let i = Math.max(0, I); i < Math.min(S.W, I + w); i++) {
    const t = tIdx(i, j); if (!S.ramp[t] || S.terrain[t] !== T_GROUND) continue;
    const d = slopeDir(i, j); if (!d) continue;
    const base = landFoot(i, j, d) - A.lo;
    for (let y = 0; y <= Q; y++) for (let x = 0, q = ((j - J) * Q + y) * n + (i - I) * Q; x <= Q; x++, q++) Z[q] = (base + (d[0] ? (d[0] > 0 ? x : Q - x) : d[1] > 0 ? y : Q - y) / Q) * st;
  }
  // the shade: carried along from the upper left, sinking as it goes, and spreading a little
  const fall = 0.95 / Q;
  const src = (q) => (k[q] === 0 ? -9 : Z[q]); // (water throws none)
  for (let x = 0; x < n; x++) C[x] = src(x);
  for (let y = 1, q = n; y < m; y++) { C[q] = src(q); q++; for (let x = 1; x < n; x++, q++) { const c = 0.42 * C[q - 1] + 0.58 * C[q - 1 - n] - fall * 0.9, z = k[q] === 0 ? -9 : Z[q]; C[q] = c > z ? c : z; } }
  landBox(Z, D, n, m, 5, true); landBox(D, B, n, m, 5, false); landBox(B, D, n, m, 4, true); landBox(D, B, n, m, 4, false); // (the land's shape, softened: what lies low among high ground, and which way it leans)
  let wf = null;
  if (A.wet) { const f = F.f[0]; for (let q = 0; q < N; q++) D[q] = f[q] > 1 ? 1 : f[q] < 0 ? 0 : f[q]; if (!A.masks[0].any) D.fill(0, 0, N); landBox(D, E, n, m, 6, true); landBox(E, D, n, m, 6, false); wf = D; }
  // into colours: only what is painted, and a sample more each way
  const x0 = (i0 - I) * Q - 1, y0 = (j0 - J) * Q - 1, W = (i1 - i0) * Q + 3, H = (j1 - j0) * Q + 3;
  const c = landCanvas(W, H), pen = c.getContext('2d'), im = pen.createImageData(W, H), px = im.data, nn = NS.n, T = NS.A;
  const [sr, sg, sb] = L.shade, [lr, lg, lb] = L.sun, [hr, hg, hb] = L.shoal, [ar, ag, ab] = L.abyss, [wr, wg, wb] = L.wet;
  const nx = new Int32Array(W), row = new Int32Array(W); for (let x = 0; x < W; x++) { nx[x] = (((I * Q + x0 + x) % nn) + nn) % nn; row[x] = clamp(x0 + x, 2, n - 3); }
  let r = 0, g = 0, b = 0, a = 0;
  const lay = (R1, G1, B1, A1) => { const k2 = a * (1 - A1), o = A1 + k2; r = (R1 * A1 + r * k2) / o; g = (G1 * A1 + g * k2) / o; b = (B1 * A1 + b * k2) / o; a = o; };
  for (let y = 0, o = 0; y < H; y++) {
    const Y = clamp(y0 + y, 2, m - 3) * n, ny = ((((J * Q + y0 + y) % nn) + nn) % nn) * nn;
    for (let x = 0; x < W; x++, o += 4) {
      const q = Y + row[x], z = Z[q], K = k[q], low = B[q] - z, over = C[q] - z, v = wf ? wf[q] : 1; // (v: 1 deep in the land, 0 far out in the water)
      if (over <= 0 && low < 0.004 && low > -0.004 && v > 0.999) continue; // (flat ground)
      const nz = T[ny + nx[x]]; // (about -1 .. 1)
      r = g = b = a = 0;
      if (wf) {
        if (K === 0) { const d = clamp(1 - 2 * v + nz * 0.10, 0, 1), s = 1 - d; if (s > 0) lay(hr, hg, hb, L.shoalA * s * s * s); if (d > 0.55) lay(ar, ag, ab, L.abyssA * Math.min(1, (d - 0.55) * 2.2)); }
        else if (K === 2 && v < 1) { const s = clamp(2 - 2 * v + nz * 0.16, 0, 1); if (s > 0) lay(wr, wg, wb, L.wetA * s * s); }
      }
      const s = clamp(over * 6, 0, 1), dark = L.shadeA * s + (low > 0 && K ? Math.min(0.42, low * 1.15) * (1 - 0.6 * s) : 0);
      if (dark > 0) lay(sr, sg, sb, Math.min(0.72, dark) * (K === 1 ? 0.45 : 1));
      if (low < 0 && K) {
        const lean = (B[q + 2] - B[q - 2]) * 0.8 + B[q + 2 * n] - B[q - 2 * n], up = Math.min(1, -low * 9); // (more than 0: the land rises away from the light's side, so this side is lit)
        if (lean > 0) { const A1 = Math.min(K === 1 ? 0.17 : L.sunA * 0.72, lean * (K === 1 ? 1.7 : 1.5) * up * (0.75 + 0.5 * nz)); if (A1 > 0) lay(lr, lg, lb, A1); }
        else if (lean < 0) lay(sr, sg, sb, Math.min(K === 1 ? 0.42 : 0.11, -lean * (K === 1 ? 4.2 : 0.7) * up));
      }
      px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a * 255 + 0.5;
    }
  }
  pen.putImageData(im, 0, 0);
  B0.light = c; B0.x = i0; B0.y = j0;
}

/** Where cliff faces hang, the crags' own faces among them, and the worn, lit line of the rims that show none. */
function landFaces(B0, A, cuts, i0, j0, i1, j1) {
  const { n, m, F, i0: I, j0: J, w, h } = A, Q = LAND.Q, { lv, k } = F, X1 = I + w, Y1 = J + h;
  const at = (x, y) => clamp(Math.round((y - J) * Q), 0, m - 1) * n + clamp(Math.round((x - I) * Q), 0, n - 1);
  const tile = (x, y) => tIdx(clamp(Math.floor(x), 0, S.W - 1), clamp(Math.floor(y), 0, S.H - 1));
  const list = [], lit = new Path2D(), dim = new Path2D(), NS = landNoise(), nn = NS.n, D = LAND.half;
  const noise = (T, x, y) => T[((((y * Q) | 0) % nn + nn) % nn) * nn + (((x * Q) | 0) % nn + nn) % nn];
  for (const mk of A.masks) {
    if (!cuts[mk.id]) continue;
    for (const P of cuts[mk.id].lines) {
      const e = P.length / 2 - 1; // (closed: point e is point 0)
      const runs = []; let run = null, cut = 1; // (cut: a run stops short here, against nothing: its end thins out. Against a crag, a ramp or the next face it stays whole)
      const end = (c = 1) => { if (run) { run.end = c; runs.push(run); } run = null; cut = c; };
      for (let q = 0; q < e; q++) {
        const ax = P[q * 2], ay = P[q * 2 + 1], bx = P[q * 2 + 2], by = P[q * 2 + 3], x = (ax + bx) / 2, y = (ay + by) / 2;
        if ((ax < I + 0.01 && bx < I + 0.01) || (ax > X1 - 0.01 && bx > X1 - 0.01) || (ay < J + 0.01 && by < J + 0.01) || (ay > Y1 - 0.01 && by > Y1 - 0.01)) { end(); continue; }
        // Which way the edge looks is taken over a tile or so: a small notch in a side is no face.
        const u = (q - D + e * 8) % e, v = (q + D + 1) % e, gx = P[v * 2] - P[u * 2], gy = P[v * 2 + 1] - P[u * 2 + 1], gl = Math.hypot(gx, gy) || 1, ox = -gy / gl, oy = gx / gl;
        const inn = at(x - ox * 0.12, y - oy * 0.12), out = at(x + ox * 0.12, y + oy * 0.12);
        if (mk.id === 0) { end(); if (k[inn] === 2 && noise(NS.A, x, y) > -0.12) { lit.moveTo(ax, ay); lit.lineTo(bx, by); } continue; }
        const full = smoothstep01(clamp((oy - 0.22) / 0.4, 0, 1)); // (a face thins out where its edge turns away)
        let H = 0, top = 0, row = 'low', foot = 1;
        if (mk.rock) {
          if (lv[out] > lv[inn]) { end(); continue; } // (it leans on higher ground)
          H = top = LAND.crag; foot = k[out] === 0 || lv[out] < lv[inn] ? 0 : 1;
          // (a crag that stands at a ledge's edge or over a shore goes down to the foot of it in one face)
          for (let z = 0.06; z < 0.46; z += 1 / Q) { const c = at(x, y + z); if (k[c] === 1) break; if (lv[c] < lv[inn]) { H = Math.min(1.5, top + z - 0.06 + Math.min(0.62, (14 / TP) * (lv[inn] - lv[c]))); foot = k[at(x, y + H - top + 0.06)] ? 1 : 0; if (H > 0.8) row = 'tall'; break; } }
          H *= full; top *= full;
        } else {
          const low = lv[out], d = mk.e - low;
          if (lv[inn] > mk.e || d <= 0 || k[out] === 1 || k[inn] === 0) { end(k[out] === 1 ? 0 : 1); continue; } // (a higher level's edge at the same place has it)
          if (oy > 0.2 && A.rock) { let c = 0; for (let z = 0; z < 0.46 && !c; z += 1 / Q) { const o = at(x, y - z); if (k[o] === 1) c = o; else if (lv[o] < mk.e && z > 0.1) break; } if (c) { const f = F.f[7], dy = f[Math.max(0, c - 2 * n)] - f[Math.min(n * m - 1, c + 2 * n)], dx = f[Math.max(0, c - 2)] - f[Math.min(n * m - 1, c + 2)]; if (dy > 0.45 * Math.hypot(dx, dy) && dy > 0.02) { end(0); continue; } } } // (the crag's own face comes down over it)
          const tIn = tile(x - ox * 0.35, y - oy * 0.35), tOut = tile(x + ox * 0.35, y + oy * 0.35);
          if (d === 1 && (S.ramp[tIn] || S.ramp[tOut]) && canStep(tIn, tOut)) { end(0); continue; } // (a ramp joins them)
          if (oy < 0.3) { const p = ox * 0.7 + oy < 0 ? lit : dim; if (noise(NS.B, x, y) + noise(NS.A, y, x) * 0.6 > -0.05) { p.moveTo(ax, ay); p.lineTo(bx, by); } }
          H = (d >= 3 ? Math.min(2, 1 + (10 * d + 8 - TP) / TP) : Math.min(0.62, (14 / TP) * d)) * full; row = d >= 3 ? 'tall' : 'low';
          if (H > 0.05) {
            const y0 = Math.max(ay, by); // (never down over ground as high as its top, nor over rock)
            for (let z = 0.12; z < H; z += 1 / Q) { const c = at(x, y0 + z); if (k[c] === 1 || (k[c] === 2 && lv[c] > low)) { H = Math.max(0.1, z - 0.02); break; } }
            if (k[at(x, y0 + H + 0.06)] === 0) foot = 0;
          }
        }
        if (H < 0.05 || bx <= ax) { if (bx <= ax && run && by !== ay) continue; end(H < 0.05 ? 0 : 1); continue; }
        // (the foot runs straighter than the rim: rock falls forward out of the hollows)
        const yy = (P[((q - 3 + e * 8) % e) * 2 + 1] + P[((q + 4) % e) * 2 + 1] + P[((q - 6 + e * 8) % e) * 2 + 1] + P[((q + 7) % e) * 2 + 1]) / 4;
        if (!run) { run = []; run.len = 0; run.cut = cut; }
        run.len += bx - ax;
        run.push({ ax, ay: ay - top, bx, by: by - top, top, H: Math.max(H * 0.7, H + clamp((yy - y) * 0.7, -0.12, 0.12)), lit: ox < -0.35 ? 0 : ox < 0.3 ? 1 : ox < 0.7 ? 2 : 3, turn: ox < -0.35 ? 1 : ox < 0.3 ? 0 : -1, row, foot });
      }
      end();
      landRuns(runs, mk.rock, list, dim, i0, j0, i1, j1);
    }
  }
  // (from the back to the front, each a slice of the strip, sheared to its piece of the edge)
  list.sort((p, q) => p.ay + p.by - q.ay - q.by);
  B0.faces = list; B0.lit = lit; B0.dim = dim;
}
/** The faces along one edge, run by run, tidied into `list`: no scraps, no sudden steps in how far they hang down, and ends that thin out. */
function landRuns(runs, rock, list, dim, i0, j0, i1, j1) {
  const n = runs.length, by = (a, b) => { const p = a[a.length - 1], o = b[0]; return Math.hypot(o.ax - p.bx, o.ay + o.top - p.by - p.top) < 0.45; };
  const next = runs.map((r, q) => n > 1 && by(r, runs[(q + 1) % n]));
  for (let q = 0; q < n; q++) {
    const run = runs[q]; let len = run.len, a = q, b = q;
    for (let z = 1; z < n && next[(a - 1 + n) % n]; z++) { a = (a - 1 + n) % n; if (a === q) break; len += runs[a].len; }
    for (let z = 1; z < n && next[b]; z++) { b = (b + 1) % n; if (b === q) break; len += runs[b].len; }
    if (len <= (rock ? 0.3 : 0.7)) { if (!rock) for (const p of run) { dim.moveTo(p.ax, p.ay + p.top); dim.lineTo(p.bx, p.by + p.top); } continue; } // (a scrap of cliff reads as nothing: the edge's own line will do)
    const c0 = run.cut && !next[(q - 1 + n) % n], c1 = run.end && !next[q];
    const drop = (p, o) => { p.H = Math.min(p.H, o.H + 0.02 + Math.max(0.8, 1.5 * p.H) * (p.bx - p.ax)); }; // (how far it hangs down changes by a slope, not a step)
    for (let k = 1; k < run.length; k++) drop(run[k], run[k - 1]);
    for (let k = run.length - 2; k >= 0; k--) drop(run[k], run[k + 1]);
    for (let z = 0, k = 0; k < run.length; k++) { const p = run[k], w = p.bx - p.ax, x = z + w / 2, d = Math.min(c0 ? x : 9, c1 ? run.len - x : 9); z += w; if (d < 0.4) { const m = 0.25 + 0.75 * smoothstep01(d / 0.4), o = p.top * (1 - m); p.H *= m; p.ay += o; p.by += o; } }
    for (let k = 0; k < run.length; k++) {
      const p = run[k], o = run[k + 1]; // (two short pieces alike are one)
      if (o && o.row === p.row && o.lit === p.lit && o.foot === p.foot && Math.abs(o.H - p.H) < 0.07 && Math.abs((p.by - p.ay) * (o.bx - o.ax) - (o.by - o.ay) * (p.bx - p.ax)) < 0.004) { p.bx = o.bx; p.by = o.by; p.H = (p.H + o.H) / 2; k++; }
      if (p.bx > i0 - 0.1 && p.ax < i1 + 0.1 && Math.min(p.ay, p.by) - 0.2 < j1 && Math.max(p.ay, p.by) + p.H + 0.6 > j0) list.push(p);
    }
  }
}
/** Hang block B's cliffs: the rims' lines, the faces and the rubble at their feet. */
function landHang(ctx, B, px, i0, j0, i1, j1) {
  const L = R.land.L, list = B.faces;
  ctx.lineCap = 'round'; ctx.lineWidth = 0.055; ctx.strokeStyle = `rgba(${L.shade.join()},0.42)`; ctx.stroke(B.dim); ctx.lineWidth = 0.032; ctx.strokeStyle = `rgba(${L.rim},0.42)`; ctx.stroke(B.lit);
  const draw = (p, dy, row, top, H, shade) => {
    const dx = p.bx - p.ax; if (dx < 0.003 || p.bx < i0 || p.ax > i1 || Math.min(p.ay, p.by) - 0.2 > j1 || Math.max(p.ay, p.by) + p.H + 0.6 < j0) return;
    // (where the edge runs on a diagonal the rock is taken along the edge, not straight across the map: else it smears)
    const c = landCliff(px, shade), u = c.k, [ry, rh] = LAND.rows[row], sw = c.width, sx = (((p.ax + p.turn * p.ay) * u) % sw + sw) % sw, sl = Math.max(0.35 * dx, dx + p.turn * (p.by - p.ay)), hh = Math.min(H + top, rh / LAND.face);
    ctx.save(); ctx.transform(1, clamp((p.by - p.ay) / dx, -6, 6), 0, 1, p.ax, p.ay + dy - top);
    ctx.drawImage(c, sx, ry * u / LAND.face, Math.min(sw - sx, sl * u + 0.6), hh * u, 0, 0, dx + 0.6 / u, hh); ctx.restore();
  };
  for (const p of list) draw(p, 0, p.row, LAND.rim, p.H, p.lit);
  const fh = LAND.rows.foot[1] / LAND.face;
  for (const p of list) if (p.foot) draw(p, p.H, 'foot', fh * LAND.footLine, fh * (1 - LAND.footLine), 1);
}

/** Small stones, gravel and tufts, by the place alone: more of them at the foot of rock and cliffs and in a few stony fields. */
function landBits(ctx, i0, j0, i1, j1, px) {
  const G = R.land, W = G.W, sheet = landScaled('bits-nl-' + G.b, px >= 128 ? 640 : px * 5, px >= 128 ? 320 : px * 2.5), Z = sheet.width / 8;
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const t = j * W + i;
    if (S.terrain[t] !== T_GROUND || S.road[t] || S.res[t] || S.ramp[t] || S.bAt[t] || (S.rail && S.rail[t]) || (S.fert && S.fert[t])) continue;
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

/** The changed tiles whose shape changed (ground dug away, a building beside a cliff): what the outline reaches round them is painted again. Returns the tiles whose plant stands elsewhere now, to be painted again too. */
function landChanged(tiles) {
  if (R.land.of !== S) return null;
  const G = R.land, W = G.W, P = G.plants, moved = new Set(), at = [0, 0, 0]; let A = null;
  for (const t of tiles) {
    if (t >= G.sig.length) continue;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { // (the plants round it may stand elsewhere now)
      const u = t + b * W + a; if (u < 0 || u >= G.sig.length) continue;
      const x = P[u * 3], y = P[u * 3 + 1], z = P[u * 3 + 2]; P[u * 3 + 2] = -1;
      if (z >= 0 && S.decor && S.decor[u]) { landPlant(u % W, (u / W) | 0, at); if (P[u * 3] !== x || P[u * 3 + 1] !== y || P[u * 3 + 2] !== z) moved.add(u); }
    }
    const s = landSig(t); if (s === G.sig[t]) continue;
    const i = t % W, j = (t / W) | 0, was = G.sig[t]; G.sig[t] = s;
    let edge = (s ^ was) & 223; // (only its being built on changed: that matters by an edge alone)
    if (!edge) for (let b = j - 1; b <= j + 1 && !edge; b++) for (let a = i - 1; a <= i + 1; a++) if (inMap(a, b) && landKind(tIdx(a, b)) !== landKind(t)) { edge = 1; break; }
    if (!edge) continue;
    if ((s & 31) < 1 !== (was & 31) < 1) landWaterLevels(G.wl, i - 2, j - 2, i + 2, j + 2);
    for (let b = Math.max(0, j - 3) >> 3; b <= (j + 5) >> 3; b++) for (let a = Math.max(0, i - 3) >> 3; a <= (i + 5) >> 3; a++) { const id = b * 4096 + a; G.blocks.delete(id); if (G.shores.has(id)) G.stale.add(id); } // (as far as a tile's shape reaches: landMake's margins)
    (A = A || []).push([i - 1, j - 1, i + 2, j + 3]);
  }
  if (!A) return moved;
  for (let k = 0; k < A.length; k++) for (let q = k + 1; q < A.length; q++) { const a = A[k], b = A[q]; if (b[0] <= a[2] + 1 && b[2] >= a[0] - 1 && b[1] <= a[3] + 1 && b[3] >= a[1] - 1) { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); A.splice(q, 1); q = k; } }
  // (a few tiles' own outlines are quicker than those of the blocks they lie in, which wait till they're wanted)
  for (const [a, b, c, d] of A) {
    const i0 = Math.max(0, a - 1), j0 = Math.max(0, b - 1), i1 = Math.min(W, c + 2), j1 = Math.min(G.H, d + 2);
    G.patch = (i1 - i0) * (j1 - j0) <= 72 ? { i0, j0, i1, j1, B: landMake(i0, j0, i1, j1) } : null;
    redrawRegion(a, b, c, d);
  }
  return moved;
}

/* ------------------------------------------------------------------ plants and foam */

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
    const wet = (a, b) => inMap(a, b) && S.terrain[tIdx(a, b)] === T_WATER, l = wet(i - 1, j), r = wet(i + 1, j), n = wet(i, j - 1), s = wet(i, j + 1);
    if (l) dx = Math.max(dx, 0.18); if (r) dx = Math.min(dx, -0.18); if (n) dy = Math.max(dy, 0.18); if (s) dy = Math.min(dy, -0.18);
    const under = j > 0 && S.terrain[t - W] === T_GROUND && S.elev[t - W] - S.elev[t] >= 3;
    P[t * 3] = dx; P[t * 3 + 1] = dy; P[t * 3 + 2] = under ? 0 : (0.78 + 0.42 * hash2(i, j, 7201)) * (l || r || n || s ? 0.84 : 1);
  }
  out[0] = P[t * 3]; out[1] = P[t * 3 + 1]; out[2] = P[t * 3 + 2];
  return out;
}

/** The shoreline of block (a, b) of 8 x 8 tiles, as lines a player sees foam along: [x, y, ox, oy, ...] (ox, oy: the way out over the water). */
function landShore(a, b) {
  const G = R.land, id = b * 4096 + a; let P = G.shores.get(id);
  if (P) return P;
  P = []; const i0 = a * 8, j0 = b * 8, i1 = Math.min(G.W, i0 + 8), j1 = Math.min(G.H, j0 + 8);
  let wet = 0, dry = 0; for (let j = Math.max(0, j0 - 1); j <= Math.min(G.H - 1, j1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(G.W - 1, i1); i++) if (S.terrain[j * G.W + i] === T_WATER) wet = 1; else dry = 1;
  const B = wet && dry ? landBlock(a, b) : null;
  if (B && B.shore) {
    for (const l of B.shore) {
      let q = null;
      for (let k = 0; k + 3 < l.length; k += 2) {
        const ax = l[k], ay = l[k + 1], bx = l[k + 2], by = l[k + 3], x = (ax + bx) / 2, y = (ay + by) / 2, len = Math.hypot(bx - ax, by - ay) || 1, ox = -(by - ay) / len, oy = (bx - ax) / len;
        const t = tIdx(clamp(Math.floor(x + ox * 0.4), 0, G.W - 1), clamp(Math.floor(y + oy * 0.4), 0, G.H - 1)), u = tIdx(clamp(Math.floor(x - ox * 0.3), 0, G.W - 1), clamp(Math.floor(y - oy * 0.3), 0, G.H - 1));
        if (x < i0 || x >= i1 || y < j0 || y >= j1 || S.road[t] || (S.ford && S.ford[t]) || (oy > 0.3 && S.elev[u] - S.elev[t] >= 1)) { q = null; continue; } // (a bridge, a ford; under a cliff its face is in the way)
        if (!q) P.push(q = []);
        q.push(x, y, ox, oy);
      }
    }
  }
  G.shores.set(id, P); return P;
}
/** Foam along the natural shores, each frame: thin broken lines that run up the beach and slide back. */
function landFoam(ctx, ox, oy, z, i0, i1, j0, j1, T, night) {
  const by = [new Path2D(), new Path2D(), new Path2D()], NS = landNoise(), nn = NS.n, Q = LAND.Q; let any = 0;
  for (let b = j0 >> 3; b <= j1 >> 3; b++) for (let a = i0 >> 3; a <= i1 >> 3; a++) for (const q of landShore(a, b)) {
    let last = -1;
    for (let k = 0; k < q.length; k += 4) {
      const x = q[k], y = q[k + 1], ph = T * 0.22 + x * 0.19 + y * 0.27, f = Math.sin((ph - Math.floor(ph)) * Math.PI), v = NS.A[(((y * Q | 0) % nn + nn) % nn) * nn + ((x * Q | 0) % nn + nn) % nn];
      const s = f * 0.75 + 0.5 * v, c = s > 0.62 ? 2 : s > 0.34 ? 1 : s > 0.06 ? 0 : -1, o = 0.03 + 0.15 * (1 - f), X = ox + (x + q[k + 2] * o) * z, Y = oy + (y + q[k + 3] * o) * z;
      if (last >= 0) by[last].lineTo(X, Y);
      if (c !== last && c >= 0) by[c].moveTo(X, Y);
      last = c; any = 1;
    }
  }
  if (!any) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const c = night > 0.5 ? '170,196,214' : '240,248,244', dim = 1 - 0.36 * night;
  by.forEach((P, k) => { const a = [0.13, 0.26, 0.42][k] * dim; ctx.strokeStyle = `rgba(${c},${a * 0.4})`; ctx.lineWidth = Math.max(1.5, z * 0.11); ctx.stroke(P); ctx.strokeStyle = `rgba(${c},${a})`; ctx.lineWidth = Math.max(0.8, z * 0.032); ctx.stroke(P); });
  ctx.restore();
}

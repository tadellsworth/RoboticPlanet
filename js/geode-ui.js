'use strict';
/*
 * The Geode's screen (display only; the rules are in js/geode.js): the floor of crystal faces with the bands of the
 * geode's rind round it, and the crystals that never move, baked into the ground (gemGround, gemStanding); the big
 * crystals that turn, under the robots (geodeUnder); then, over everything that stands there, the light: dim violet, with
 * daylight falling through the cracks and the beams that run from crystal to crystal (geodeOver). A crystal that is turned
 * swings round and its beam sweeps with it; one that breaks flies to splinters and grows back. Nothing here changes the game.
 */
const GEM_UI = {
  // Each picture: how many tiles across and down, how far down it its foot is, and how big it is drawn.
  pic: { ridge: [5, 6, 4.35, 1], turn: [5, 5, 3.05, 1], facet: [4, 4, 2.6, 1.15], heart: [8, 8, 4.9, 0.86], burst: [4, 4, 2.6, 0.92], left: [4, 4, 2.6, 0.92], bits: [2, 2, 1.15, 1] },
  bands: [[214, 204, 222], [150, 134, 172], [232, 226, 234], [176, 128, 104], [206, 192, 214], [116, 100, 140], [190, 178, 200], [128, 88, 78], [84, 72, 96]], // the rind, from the hollow outwards
  amb: '132,122,158', beam: '255,206,128', sun: '255,226,176', hot: '255,104,52', glint: '226,206,255',
  up: 0.24,         // a beam is drawn this far over the floor
  lm: 6,            // pixels a tile of the light's own picture
  fade: 0.28,       // seconds a beam takes to fade
  swing: [0.55, 0.13], hswing: [1.1, 0.16], // seconds a crystal takes to swing round, and for each eighth of a turn; the Heart
};

/* ------------------------------------------------------------------ the art */

/*
 * art/geode (renderer/tools/render_geode.sh, install_geode.py). geode-art.js (window.GEODE_ART) lists it. In the one-file
 * build it's a bundle beside the page (geode-art.js, with the pictures in it).
 */
const _gemArt = { state: '', img: new Map() };
const GEM_FIRST = /^(floor|druse|rock|ridge-\d|facet-\d|burst-\d|bits-\d|turn-\d|turn-\d-shade|turn-\d-light|heart-8|heart-8-shade)$/; // (what the first picture of a game needs)
function ensureGeodeArt() {
  if (_gemArt.state || typeof document === 'undefined') return;
  _gemArt.state = 'loading';
  const go = () => { if (!window.GEODE_ART) { _gemArt.state = 'failed'; return; } _gemArt.state = 'in'; for (const n of Object.keys(window.GEODE_ART).sort((a, b) => GEM_FIRST.test(b) - GEM_FIRST.test(a))) if (n !== 'data') gemPic(n); };
  if (window.GEODE_ART) { go(); return; }
  const s = document.createElement('script');
  s.src = window.GEODE_BUNDLE ? 'geode-art.js' : 'art/geode/geode-art.js'; s.fetchPriority = 'high';
  s.onload = go; s.onerror = () => { _gemArt.state = 'failed'; };
  document.head.appendChild(s);
}
/** Are the pictures a game starts with here, or given up on? (The briefing stays till they are: briefingTick.) */
function geodeArtIn() { return _gemArt.state === 'failed' || (_gemArt.state === 'in' && [..._gemArt.img].every(([n, e]) => e.img || e.lost || !GEM_FIRST.test(n))); }
/** Another map is being drawn, or the browser lost what was drawn: let go of the pictures and everything made from them. */
function gemDrop() {
  if (_gemArt.state === 'in') { for (const e of _gemArt.img.values()) if (e.mips) for (const m of e.mips) m.width = m.height = 0; _gemArt.img.clear(); _gemArt.state = ''; }
  for (const c of [GEM_V.mul, GEM_V.add, GEM_V.view, GEM_V.mask, GEM_V.tint, GEM_V.rind, GEM_V.off]) if (c) c.width = c.height = 0;
  for (const k in GEM_V) delete GEM_V[k]; GEM_V.of = null;
}
/** Picture `name` as an entry the game's art functions take ({ img }), or null till it's in. */
function gemPic(name) {
  let e = _gemArt.img.get(name);
  if (!e) {
    ensureGeodeArt();
    if (_gemArt.state !== 'in' || !window.GEODE_ART[name]) return null;
    e = { img: null, key: 'geode-' + name }; _gemArt.img.set(name, e);
    const d = window.GEODE_ART.data;
    loadImg(d && d[name] ? d[name] : `art/geode/${name}.webp`, (img) => { e.img = img; if (GEM_BAKED.test(name)) gemLater(); }, () => { e.lost = true; }, true);
  }
  return e.img ? e : null;
}
const GEM_BAKED = /^(floor|druse|rock|ridge-\d|facet-\d|burst-\d|left-\d|bits-\d)$/;
/** A picture the ground is baked with came in: the ground is baked again once they all are (redraw as for any late art). */
function gemLater() { if (S && S.geode && R.map && [..._gemArt.img].every(([n, e]) => e.img || e.lost || !GEM_BAKED.test(n))) { GEM_V.tiles = null; if (typeof bakeMap === 'function') { bakeMap(); if (typeof MM !== 'undefined') MM.dirty = true; } } }
/** A picture made in code, once. */
function gemMade(name, w, h, make) {
  let e = _gemArt.img.get('+' + name);
  if (!e) { e = { img: gemCanvas(w, h) }; make(e.img.getContext('2d'), w, h); _gemArt.img.set('+' + name, e); }
  return e.img;
}
function gemCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
/** A round light of colour `rgb`, 1 in its middle. */
function gemGlow(rgb) { return gemMade('glow-' + rgb, 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [k, v] of [[0, 1], [0.25, 0.66], [0.5, 0.30], [0.75, 0.09], [1, 0]]) r.addColorStop(k, `rgba(${rgb},${v})`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); }
function gemPut(g, rgb, x, y, r, a) { if (a < 0.004) return; g.globalAlpha = Math.min(1, a); g.drawImage(gemGlow(rgb), x - r, y - r, 2 * r, 2 * r); }
/** Across a beam: from edge to edge, as those stops say. */
function gemStrip(name, rgb, stops) { return gemMade('strip-' + name + rgb, 4, 64, (g) => { const q = g.createLinearGradient(0, 0, 0, 64); for (const [k, v] of stops) q.addColorStop(k, `rgba(${rgb},${v})`); g.fillStyle = q; g.fillRect(0, 0, 4, 64); }); }
const GEM_SOFT = [[0, 0], [0.25, 0.14], [0.38, 0.45], [0.5, 1], [0.62, 0.45], [0.75, 0.14], [1, 0]], GEM_CORE = [[0, 0], [0.2, 0.75], [0.5, 1], [0.8, 0.75], [1, 0]];
/** A small four-pointed glint. */
function gemStar() { return gemMade('star', 48, 48, (g) => { g.drawImage(gemGlow('255,240,204'), 10, 10, 28, 28); g.fillStyle = 'rgb(255,250,234)'; g.beginPath(); for (let e = 0; e < 8; e++) { const w = e * 0.7854, d = e % 2 ? 2.4 : 23; g.lineTo(24 + Math.cos(w) * d, 24 + Math.sin(w) * d); } g.fill(); }); }
/** Daylight falling from a crack: it widens down the picture, and hangs in streaks. */
function gemShaft(rgb) {
  return gemMade('shaft-' + rgb, 170, 480, (g, W, H) => {
    const I = g.createImageData(W, H), c = rgb.split(',').map(Number);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = y / H, hw = 0.24 + 0.22 * v, u = (x / W - 0.5) / hw, e = clamp(1 - Math.abs(u), 0, 1), z = (y * W + x) * 4;
      I.data[z] = c[0]; I.data[z + 1] = c[1]; I.data[z + 2] = c[2]; I.data[z + 3] = 255 * clamp(e * e * (3 - 2 * e) * (0.55 + 0.75 * fbm(u * 3 + 9, 2, 41, 3)) * Math.pow(v, 1.5) * clamp((1 - v) * 9, 0, 1), 0, 1);
    }
    g.putImageData(I, 0, 0);
  });
}

/* ------------------------------------------------------------------ the ground: baked with the map */

const GEM_V = { of: null };
/** How far outside the hollow (x, y) is, in tiles (below 0: inside it). */
function gemOut2(x, y) {
  const W = S.W, H = S.H, hx = GEODE.half[0] * W / 48, hy = GEODE.half[1] * H / 72, a = Math.abs(x - W / 2) / hx, b = Math.abs(y - H / 2) / hy, m = Math.hypot(a, b) || 1;
  return (Math.pow(Math.max(0, 1 - gemEdge(S.seed, W, H, x, y)), 0.4) - 1) * Math.hypot(a * hx, b * hy) / m * 0.94 + 0.55;
}
/** What the floor is laid with, worked out once for the map: where crystal faces show (mask), its tints and rings (tint), and the rind's bands (rind). */
function gemFloor() {
  const V = gemView();
  if (V.tiles) return V.tiles;
  const W = S.W, H = S.H, n = 128, N1 = new Float32Array(n * n), N2 = new Float32Array(n * n), E = new Float32Array((W * 2 + 3) * (H * 2 + 3)), ew = W * 2 + 3;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const wrap = (f, s) => { const u = x / n, v = y / n, k = (a, b) => fbm(a * f + 40, b * f + 40, s, 4); return (k(u, v) * (1 - u) + k(u - 1, v) * u) * (1 - v) + (k(u, v - 1) * (1 - u) + k(u - 1, v - 1) * u) * v; }; N1[y * n + x] = wrap(8, 51); N2[y * n + x] = wrap(14, 61); }
  const at = (A, x, y) => { x = ((x % n) + n) % n; y = ((y % n) + n) % n; const i = x | 0, j = y | 0, u = x - i, v = y - j, i1 = (i + 1) % n, j1 = (j + 1) % n; return (A[j * n + i] * (1 - u) + A[j * n + i1] * u) * (1 - v) + (A[j1 * n + i] * (1 - u) + A[j1 * n + i1] * u) * v; };
  for (let j = 0; j < H * 2 + 3; j++) for (let i = 0; i < ew; i++) E[j * ew + i] = gemOut2(i / 2, j / 2);
  const edge = (x, y) => { const i = Math.min(ew - 2, x * 2 | 0), j = Math.min(H * 2 + 1, y * 2 | 0), u = x * 2 - i, v = y * 2 - j, o = j * ew + i; return (E[o] * (1 - u) + E[o + 1] * u) * (1 - v) + (E[o + ew] * (1 - u) + E[o + ew + 1] * u) * v; };
  const layer = (q, f) => { const c = gemCanvas(W * q, H * q), g = c.getContext('2d'), I = g.createImageData(c.width, c.height); for (let y = 0, z = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, z += 4) f(I.data, z, (x + 0.5) / q, (y + 0.5) / q); g.putImageData(I, 0, 0); return c; };
  V.mask = layer(8, (D, z, x, y) => { const k = clamp((at(N1, x * 5, y * 5) - 0.44) * 6.5 + clamp((edge(x, y) + 2.4) * 0.35, 0, 0.6), 0.06, 1); D[z + 3] = 255 * k; });
  V.tint = layer(16, (D, z, x, y) => {
    const big = at(N1, x * 1.9 + 31, y * 1.9 + 77), ring = Math.abs(((big * 15 + at(N2, x * 2.6, y * 2.6) * 1.3) % 1) - 0.5) * 2, vein = clamp((ring - 0.84) * 6, 0, 1) * 0.16, dark = clamp((0.52 - big) * 2.6, 0, 1) * 0.24;
    if (vein > dark * 0.6) { D[z] = 226; D[z + 1] = 216; D[z + 2] = 236; D[z + 3] = 255 * vein; } else { D[z] = 74; D[z + 1] = 58; D[z + 2] = 92; D[z + 3] = 255 * dark; }
  });
  const B = GEM_UI.bands, bands = (far) => (D, z, x, y) => {
    const e = far(x, y); if (e < -0.6 || e > 9.4) return;
    const w = e + (at(N2, x * 9, y * 9) - 0.5) * 0.5; if (w < -0.25) return;
    const u = Math.max(0, w - 0.55) * 2.15 / (1 + 0.1 * Math.max(0, w)) + (at(N1, x * 4, y * 4) - 0.5) * 0.8, k = Math.max(0, Math.floor(u)), f = clamp((u - k - 0.72) * 3.6, 0, 1), p = B[Math.min(k, 8)], q = B[Math.min(k + 1, 8)], s = 0.86 + 0.26 * at(N2, u * 37, 9) + 0.12 * (at(N2, x * 34, y * 34) - 0.5);
    for (let c = 0; c < 3; c++) D[z + c] = (p[c] * (1 - f) + q[c] * f) * s; // (past the last band: the rock's own picture)
    D[z + 3] = 255 * clamp((w + 0.25) * 4, 0, 1) * (1 - clamp((u - 7.8) / 0.7, 0, 1));
  };
  V.rind = layer(24, bands(edge));
  V.edge = edge;
  return (V.tiles = { a: gemCanvas(8, 8), b: gemCanvas(8, 8), bands });
}
/** The land past the map's edges (natOffDraw): the rind goes on round the hollow, in rock that sinks into the dark. */
function gemOffDraw(ctx, ox, oy, z, vw, vh, d) {
  const Rk = gemPic('rock'); if (!Rk) return false;
  const T = gemFloor(), V = GEM_V, M = 10, q = 10, W = S.W + 2 * M, H = S.H + 2 * M;
  if (!V.off) {
    const c = V.off = gemCanvas(W * q, H * q), g = c.getContext('2d'), I = g.createImageData(c.width, c.height), f = T.bands((x, y) => gemOut2(x, y));
    for (let y = 0, k = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, k += 4) { const u = (x + 0.5) / q - M, v = (y + 0.5) / q - M; if (u < 1 || v < 1 || u > S.W - 1 || v > S.H - 1) f(I.data, k, u, v); }
    g.putImageData(I, 0, 0);
  }
  ctx.save(); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.imageSmoothingEnabled = true;
  const im = artMip(Rk, 8 * z * d), p = ctx.createPattern(im, 'repeat'); p.setTransform(new DOMMatrix([8 * z / im.width, 0, 0, 8 * z / im.height, ox, oy])); ctx.fillStyle = p; ctx.fillRect(0, 0, vw, vh);
  ctx.drawImage(V.off, ox - M * z, oy - M * z, W * z, H * z);
  // Darker the further out: a soft round shade, clear over the hollow.
  const cx = ox + S.W / 2 * z, cy = oy + S.H / 2 * z, r = Math.hypot(S.W, S.H) * z; ctx.translate(cx, cy); ctx.scale(S.W / S.H * 1.12, 1);
  const g = ctx.createRadialGradient(0, 0, S.H * 0.5 * z, 0, 0, S.H * 0.95 * z); g.addColorStop(0, 'rgba(14,10,18,0)'); g.addColorStop(1, 'rgba(14,10,18,0.9)'); ctx.fillStyle = g; ctx.fillRect(-3 * r - vw, -3 * r - vh, 6 * r + 2 * vw, 6 * r + 2 * vh);
  ctx.restore();
  return true;
}
/** The floor of tile (i, j) (paintTile, in place of the biome's ground). False till its pictures are in. */
function gemGround(ctx, i, j, x, y) {
  const F = gemPic('floor'), Dr = gemPic('druse'), Rk = gemPic('rock'); if (!F || !Dr || !Rk) return false;
  const T = gemFloor(), V = GEM_V, P = Math.max(8, Math.round(TP * (ctx.hdScale || 1))), e = V.edge(i + 0.5, j + 0.5), a = T.a, b = T.b;
  if (a.width !== P) { a.width = a.height = b.width = b.height = P; }
  const g = a.getContext('2d'), h = b.getContext('2d'), tex = (q, art) => { const m = artMip(art, 8 * P), s = m.width / 8; q.drawImage(m, (i % 8) * s, (j % 8) * s, s, s, 0, 0, P, P); };
  // (One pixel more of the map's own layers on every side, so tiles meet without a seam.)
  const lay = (q, c, n) => { const k = P / n; q.drawImage(c, i * n - 1, j * n - 1, n + 2, n + 2, -k, -k, P + 2 * k, P + 2 * k); };
  g.globalCompositeOperation = h.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, P, P);
  if (e > 9.2) tex(g, Rk);
  else {
    tex(g, F); h.clearRect(0, 0, P, P); tex(h, Dr); h.globalCompositeOperation = 'destination-in'; lay(h, V.mask, 8); g.drawImage(b, 0, 0); lay(g, V.tint, 16);
    if (e > -1.8) { if (e > 1.8) tex(g, Rk); lay(g, V.rind, 24); }
  }
  ctx.drawImage(a, x, y, TP, TP);
  return true;
}
/** The crystals, heaps and points that never move, from the back of the map forward: [y, picture, x, y, size, flipped, heap or -1]; and which of them reach over each tile. */
function gemStanding() {
  const V = gemView(), G = S.geode, key = G.open.join('');
  if (V.stand && V.standKey === key) return V.stand;
  const out = [], W = S.W, H = S.H, kind = (h) => 'ridge-' + (1 + Math.floor(h * 6)), near = (x, y, r) => G.gems.some((g) => (g[3] === 'turn' || g[3] === 'heart') && dist2(g[0], g[1], x, y) < r * r), wide = Math.hypot(W, H);
  // Round the rim: two rows of them, walked round its edge.
  for (const [far, step, s0, s1, sd] of [[0.75, 1.9, 0.80, 1.12, 1], [0.05, 1.05, 0.38, 0.72, 2]]) {
    let last = null, run = 0;
    for (let k = 0; k <= 2520; k++) {
      const a = k / 2520 * 6.283185, c = Math.cos(a), s = Math.sin(a); let lo = 8, hi = wide;
      for (let q = 0; q < 14; q++) { const m = (lo + hi) / 2; if (gemOut2(W / 2 + c * m, H / 2 + s * m) > far) hi = m; else lo = m; }
      const x = W / 2 + c * lo, y = H / 2 + s * lo; if (last) run += Math.hypot(x - last[0], y - last[1]); last = [x, y];
      if (run < step) continue;
      run = 0; const h = hash2(k, sd, 5), sc = s0 + (s1 - s0) * h * h * (sd === 1 ? 1.5 : 1);
      if (sd === 2 && G.gems.some((g) => g[3] !== 'heart' && dist2(g[0], g[1], x, y) < 2.25)) continue; // (not in the way of the light)
      out.push([y, kind(hash2(k, sd, 6)), x + (hash2(k, sd, 7) - 0.5) * 0.4, y + 0.2, sc, hash2(k, sd, 8) < 0.5, -1]);
    }
  }
  G.ridges.forEach(([[ax, ay], [bx, by]], n) => {
    const c = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 1.15) + 1);
    for (let k = 0; k < c; k++) { const u = k / (c - 1), x = ax + (bx - ax) * u, y = ay + (by - ay) * u; if (gemOut2(x, y) > 0.4) continue; out.push([y, kind(hash2(k, n, 16)), x, y + 0.25, 0.56 + 0.22 * hash2(k, n, 15), hash2(k, n, 17) < 0.5, -1]); }
  });
  G.burst.forEach(([x, y], h) => out.push([y - (G.open[h] ? 9 : 0), (G.open[h] ? 'left-' : 'burst-') + (1 + h % 3), x, y + 0.1, 1, h % 2 === 1, h]));
  G.gems.forEach(([x, y, a, k]) => { if (k === 'src' || k === 'wall') out.push([y, 'facet-' + a, x, y, 1, false, -1]); });
  // Small points on the floor, thick by the walls. (Where nothing lies at the start: they stay when a road comes, under it.)
  const rn = makeRng(31), F = gem().foot;
  for (let k = 0; k < W * H * 0.18; k++) {
    const x = 1 + rn() * (W - 2), y = 1 + rn() * (H - 2), e = gemOut2(x, y), h = rn(), h2 = rn(), s = 0.45 + 0.4 * rn(), t = tIdx(Math.floor(x), Math.floor(y));
    if (e > 0 || h > 0.10 + 0.9 * Math.exp(e * 0.6) || F[t] || S.terrain[t] !== T_GROUND || S.res[t] || S.fert[t] || near(x, y, 2.6)) continue;
    out.push([y - 0.5, 'bits-' + (1 + Math.floor(h2 * 4)), x, y, s, h2 < 0.5, -1]);
  }
  out.sort((p, q) => p[0] - q[0]);
  const over = Array.from({ length: W * H }, () => null);
  out.forEach((q, n) => { const [x0, y0, w, h] = gemBox(q); for (let j = Math.max(0, Math.floor(y0)); j < Math.min(H, y0 + h); j++) for (let i = Math.max(0, Math.floor(x0)); i < Math.min(W, x0 + w); i++) (over[j * W + i] || (over[j * W + i] = [])).push(n); });
  V.standKey = key; V.over = over;
  return (V.stand = out);
}
/** Where the picture of `q` (of gemStanding) goes: [left, top, width, height] in tiles. */
function gemBox(q) { const [w, h, f, s] = GEM_UI.pic[q[1].slice(0, q[1].indexOf('-'))], k = s * q[4]; return [q[2] - w / 2 * k, q[3] - f * k, w * k, h * k]; }
/** Tile (i, j)'s share of the crystals that never move, over all else baked there (drawTile). */
function gemStandTile(ctx, i, j) {
  const L = gemStanding(), l = GEM_V.over[tIdx(i, j)]; if (!l) return;
  const t = tIdx(i, j), x = i * TP, y = j * TP, px = TP * (ctx.hdScale || 1); ctx.save(); ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip(); ctx.imageSmoothingQuality = 'high';
  for (const n of l) {
    const q = L[n], e = gemPic(q[1]); if (!e || (q[1][1] === 'i' && q[1][0] === 'b' && (S.road[t] || S.bAt[t]))) continue; // (points under a road or a building)
    const [a, b, w, h] = gemBox(q), im = artMip(e, w * px);
    if (q[5]) { ctx.save(); ctx.translate(2 * q[2] * TP, 0); ctx.scale(-1, 1); ctx.drawImage(im, a * TP, b * TP, w * TP, h * TP); ctx.restore(); } else ctx.drawImage(im, a * TP, b * TP, w * TP, h * TP);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ what is kept of the game shown */

/** What this screen keeps of the Geode in S: how each crystal stands on its way round, how bright each beam is. */
function gemView() {
  const G = S.geode, V = GEM_V;
  if (V.of === G) return V;
  const old = V.view;
  for (const k in V) delete V[k];
  Object.assign(V, { of: G, view: old, at: R.time, dt: 0, n: -1, beams: new Map(), a: G.a.slice(), swing: new Map(), still: false });
  return V;
}
/** Once a frame: the crystals swing round to where they point, and beams that are new or gone fade. */
function gemFrame() {
  const V = gemView(), G = S.geode, U = GEM_UI;
  V.dt = clamp(R.time - V.at, 0, 0.1); V.at = R.time;
  const quick = natStill() || (typeof UI !== 'undefined' && UI.speed > 4);
  if (V.n !== G.n || V.rv !== (S.railVer | 0)) {
    const first = V.n < 0;
    V.n = G.n; V.rv = S.railVer | 0; if (typeof MM !== 'undefined') MM.dirty = true;
    G.a.forEach((a, k) => {
      if (V.a[k] === a) return;
      const was = V.swing.has(k) ? gemPose(k).a : V.a[k]; V.a[k] = a;
      if (first || quick || G.gone[k]) { V.swing.delete(k); return; }
      const up = was < 0 || a < 0, d = up ? 2 : ((a - was) % 8 + 12) % 8 - 4, T = G.gems[k][3] === 'heart' ? U.hswing : U.swing;
      V.swing.set(k, { from: up ? was : a - d, to: a, t: R.time, d: T[0] + T[1] * Math.abs(d) });
    });
    for (const b of V.beams.values()) b.want = 0;
    for (const b of gem().beams) {
      const key = [b.from, b.a, b.on, b.to, Math.round(b.x1 * 4), Math.round(b.y1 * 4)].join(); let q = V.beams.get(key);
      if (!q) { q = { b, s: first || quick ? 1 : 0, wait: 0 }; V.beams.set(key, q); }
      q.want = 1; for (const w of V.swing.values()) q.wait = Math.max(q.wait, w.t + w.d - 0.05); // (the new light comes on as the crystal comes round)
      if (q.s >= 1) q.wait = 0;
    }
    V.lit = null; V.still = false;
  }
  for (const [k, w] of V.swing) if (R.time - w.t >= w.d) V.swing.delete(k);
  let moving = V.swing.size > 0;
  for (const [key, q] of V.beams) {
    if (q.want && R.time < q.wait) { moving = true; continue; }
    if (q.s !== q.want) { q.s = q.want ? Math.min(1, q.s + V.dt / U.fade) : Math.max(0, q.s - V.dt / U.fade); moving = true; }
    if (!q.s && !q.want) V.beams.delete(key);
  }
  if (moving || !V.still || !V.mul) { V.still = !moving; V.list = gemBeams(V); gemLitUp(V); gemLightMap(V); }
  return V;
}
/** Crystal k as it stands now: { a (eighths of a turn, any fraction; -1 upright), up (0 lying .. 1 upright), n (the eighth it leans to while it rises) }. */
function gemPose(k) {
  const V = GEM_V, w = V.swing && V.swing.get(k);
  if (!w) return { a: S.geode.a[k], up: S.geode.a[k] < 0 ? 1 : 0 };
  const u = clamp((R.time - w.t) / w.d, 0, 1), e = u * u * (3 - 2 * u);
  if (w.from < 0) return { a: w.to, up: 1 - e };
  if (w.to < 0) return { a: ((w.from % 8) + 8) % 8, up: e };
  return { a: (((w.from + (w.to - w.from) * e) % 8) + 8) % 8, up: 0 };
}
/** The beams as drawn now: [{ x, y, x1, y1, from, to, hot, s (how bright) }]. One that sweeps round with its crystal is among them. */
function gemBeams(V) {
  const out = [], G = S.geode;
  for (const q of V.beams.values()) if (q.s > 0) out.push({ ...q.b, hot: gemCount(q.b.on) > 1, s: q.s });
  for (const [k] of V.swing) {
    const lit = gem().beams.find((b) => b.from === k) || [...V.beams.values()].map((q) => q.b).find((b) => b.from === k), p = gemPose(k); if (!lit || p.up > 0.05) continue;
    const [x, y, , kind] = G.gems[k], c = Math.cos(p.a * 0.7853982), s = Math.sin(p.a * 0.7853982); let d = kind === 'heart' ? 2.6 : 1.3;
    for (; d < 90; d += 0.2) { const i = Math.floor(x + c * d), j = Math.floor(y + s * d); if (!inMap(i, j)) break; const t = tIdx(i, j); if (S.terrain[t] === T_ROCK && gem().foot[t] !== k + 1) break; }
    out.push({ x, y, x1: x + c * d, y1: y + s * d, from: k, to: -1, hot: gemCount(lit.on) > 1, s: 0.85, sweep: 1 });
  }
  return out;
}
/** Which crystals have light in them, how much (0..1; hot: 2 cracks' or more), and which of the others stand near enough to glow with it. */
function gemLitUp(V) {
  const G = S.geode, m = V.lit = new Map(), put = (k, s, hot) => { const o = m.get(k); if (!o || s > o.s || (hot && !o.hot)) m.set(k, { s: Math.max(s, o ? o.s : 0), hot: hot || !!(o && o.hot) }); };
  for (const b of V.list) { put(b.from, b.s, b.hot); if (b.to >= 0 && G.gems[b.to][3] === 'heart') put(b.to, b.s, b.hot && G.a[b.to] >= 0); }
  G.gems.forEach((g, k) => { if (g[3] === 'src') put(k, 1, false); });
  V.near = [];
  gemStanding().forEach((q, n) => {
    if (q[6] >= 0) { if (!G.open[q[6]]) V.near.push([n, 0.30]); return; }
    if (q[1][0] === 'f') { const k = G.gems.findIndex((g) => g[0] === q[2] && g[1] === q[3]), l = m.get(k); if (l) V.near.push([n, (l.hot ? 0.62 : G.gems[k][3] === 'src' ? 0.2 : 0.40) * l.s]); return; }
    let w = 0;
    for (const [k, l] of m) w = Math.max(w, l.s * (1 - Math.hypot(G.gems[k][0] - q[2], G.gems[k][1] - q[3]) / 5.5));
    for (const b of V.list) w = Math.max(w, b.s * (1 - Math.hypot(b.x1 - q[2], b.y1 - q[3]) / 3.2));
    if (w > 0.12) V.near.push([n, 0.36 * w * w]);
  });
}
/** The light of the whole hollow as a small picture: `mul` the ground is multiplied by, `add` the beams' own haze over it. */
function gemLightMap(V) {
  const G = S.geode, U = GEM_UI, q = U.lm, M = 4, W = (S.W + 2 * M) * q, H = (S.H + 2 * M) * q; // (four tiles of margin)
  if (!V.mul) { V.mul = gemCanvas(W, H); V.add = gemCanvas(W, H); }
  const g = V.mul.getContext('2d'), h = V.add.getContext('2d'), X = (v) => (v + M) * q;
  g.globalCompositeOperation = h.globalCompositeOperation = 'source-over'; g.globalAlpha = h.globalAlpha = 1; g.fillStyle = `rgb(${U.amb})`; g.fillRect(0, 0, W, H); h.fillStyle = '#000'; h.fillRect(0, 0, W, H); g.globalCompositeOperation = h.globalCompositeOperation = 'lighter';
  for (const [x, y, , k] of G.gems) if (k === 'src') { gemPut(g, U.sun, X(x), X(y - 1), 12 * q, 0.46); gemPut(g, U.sun, X(x), X(y), 4 * q, 0.22); }
  for (const b of V.list) {
    const c = b.hot ? U.hot : U.beam, l = Math.hypot(b.x1 - b.x, b.y1 - b.y), n = Math.max(1, Math.round(l / 1.1)), w = G.gems[b.from][3] === 'heart' ? 1.3 : 1;
    for (let k = 0; k <= n; k++) { const x = X(b.x + (b.x1 - b.x) * k / n), y = X(b.y + (b.y1 - b.y) * k / n); for (const t of [g, h]) { gemPut(t, c, x, y, 4.6 * w * q, 0.13 * b.s); gemPut(t, c, x, y, 1.5 * w * q, 0.20 * b.s); } }
  }
  for (const [k, l] of V.lit) { const [x, y, , kind] = G.gems[k]; gemPut(g, l.hot ? U.hot : U.beam, X(x), X(y), (kind === 'heart' ? 9 : 5.2) * q, 0.38 * l.s); }
  G.burst.forEach(([x, y], k) => { if (!G.open[k]) gemPut(g, '255,150,60', X(x), X(y), 2.6 * q, 0.42); });
  const [x, y] = G.gems[G.gems.length - 1]; gemPut(g, U.glint, X(x), X(y), 7 * q, 0.4);
  g.globalAlpha = h.globalAlpha = 1;
}

/* ------------------------------------------------------------------ the crystals that turn */

/** Frame k of sheet `name` (geode-art.js: GEODE_ART[name]) drawn with its picture's foot at (X, Y), `z` pixels a tile. */
function gemCell(ctx, name, part, k, kind, X, Y, z) {
  const I = window.GEODE_ART && window.GEODE_ART[name], e = I && gemPic(name + part); if (!e) return false;
  const [w, , f, s] = GEM_UI.pic[kind], [x0, y0, x1, y1] = I.box, rows = Math.ceil(I.n / I.cols), u = e.img.width / I.cols, v = e.img.height / rows; k = ((Math.round(k) % I.n) + I.n) % I.n;
  ctx.drawImage(e.img, (k % I.cols) * u, Math.floor(k / I.cols) * v, u, v, X + (x0 - w / 2) * s * z, Y + (y0 - f) * s * z, (x1 - x0) * s * z, (y1 - y0) * s * z);
  return true;
}
/** Crystal k (one that turns) as it stands now. part: '' itself, '-shade' its shadow, '-light' the light in it. */
function gemDraw(ctx, k, part, ox, oy, z) {
  const G = S.geode, [x, y, , kind] = G.gems[k], p = gemPose(k), X = ox + x * z, Y = oy + y * z, [w, h, f, s] = GEM_UI.pic[kind];
  const whole = (n, big = 1) => { const e = gemPic(n + part); if (!e) return false; const b = s * big * z; ctx.drawImage(artMip(e, w * b * (R.drawScale || 1) * (R.dpr || 1)), X - w / 2 * b, Y - f * b, w * b, h * b); return true; };
  if (G.gone[k]) { // (growing back: broken, then a little bigger each time)
    const u = clamp((S.time - G.gone[k]) / GEODE.grow, 0, 1), n = Math.floor(u * 4); if (part === '-light') return;
    if (!n) whole('grow-0'); else gemCell(ctx, 'grow', part, G.a[k] * 3 + n - 1, 'turn', X, Y, z);
    return;
  }
  const at = kind === 'heart' ? ['hswing', 6] : ['swing', 9];
  if (p.up > 0 && p.up < 1) { const n = Math.round(p.up * 4); if (!n) whole('heart-' + p.a); else if (n > 3) whole('heart-8'); else gemCell(ctx, 'hrise', part, Math.round(p.a) % 8 * 3 + n - 1, kind, X, Y, z); return; }
  if (p.up) { whole(kind + '-8'); return; }
  const fx = S.fx.find((q) => q.type === 'gemgrow' && q.k === k), grown = fx ? 1 - 0.28 * Math.pow(clamp(1 - fx.t / 0.5, 0, 1), 2) : 1;
  if (Number.isInteger(p.a) || !gemCell(ctx, at[0], part, p.a * at[1], kind, X, Y, z)) whole(kind + '-' + Math.round(p.a) % 8, grown);
}
/** How much crystal k shivers while robots turn it, in tiles: [x, y]. */
function gemShake(k) { if (natStill() || !S.bots.some((u) => !u.dead && u.task && u.task.type === 'tideburn' && u.task.gem === 'turn' && u.task.k === k && u.task.on)) return [0, 0]; const t = R.time * 31; return [Math.sin(t) * 0.012, Math.sin(t * 1.31 + 1) * 0.010]; }

/** Under the robots: the crystals that turn and their shadows. */
function geodeUnder(ctx, ox, oy, z, v0, v1) {
  const V = gemFrame(), G = S.geode; ctx.save(); ctx.imageSmoothingEnabled = true; V.in = [];
  G.gems.forEach(([x, y, , kind], k) => { if ((kind === 'turn' || kind === 'heart') && x > v0.x - 5 && x < v1.x + 5 && y > v0.y - 5 && y < v1.y + 6) V.in.push(k); });
  if (typeof gemLifeUnder === 'function') gemLifeUnder(ctx, ox, oy, z, v0, v1); // (its crabs: js/geode-life-ui.js)
  for (const k of V.in) { const [a, b] = gemShake(k); gemDraw(ctx, k, '-shade', ox, oy, z); gemDraw(ctx, k, '', ox + a * z, oy + b * z, z); }
  ctx.restore();
}

/* ------------------------------------------------------------------ the light, over it all */

function geodeOver(ctx, ox, oy, z, v0, v1) {
  const V = gemView(), G = S.geode, U = GEM_UI, T = natStill() ? 0 : R.time, few = natSaver(), inV = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m; if (!V.mul) return;
  const q = 4, W = Math.ceil(R.w / q), H = Math.ceil(R.h / q), M = 4, lm = U.lm, L = V.view || (V.view = gemCanvas(W, H)); if (L.width !== W || L.height !== H) { L.width = W; L.height = H; }
  const g = L.getContext('2d'), Z = z / q, X = (x) => (ox + x * z) / q, Y = (y) => (oy + y * z) / q, big = V.mul, at = [X(-M), Y(-M), big.width / lm * Z, big.height / lm * Z];
  // What is lit: the hollow's light, and round each building, robot and blast a little of its own.
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgb(${U.amb})`; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(big, ...at); g.globalCompositeOperation = 'lighter';
  for (const b of S.buildings) if (!b.dead && inV(b.x, b.y, 4)) gemPut(g, '255,226,190', X(b.x + 0.5), Y(b.y + 0.4), (b.type === 'lander' ? 4.6 : 3.2) * Z, 0.42);
  for (const u of S.bots) if (!u.dead && !u.inside && !u.under && inV(u.x, u.y, 2)) gemPut(g, '236,232,255', X(u.x), Y(u.y), 1.7 * Z, 0.34);
  if (typeof gemLifeGlow === 'function') gemLifeGlow(g, X, Y, Z, inV);
  for (const f of S.fx) if (inV(f.x, f.y, 8) && (f.type === 'gemblow' || f.type === 'boom' || f.type === 'gemgrow')) { const k = f.t / f.life; if (k >= 0 && k < 1) gemPut(g, f.type === 'gemblow' && f.c < 100 || f.type === 'gemgrow' ? '214,190,255' : '255,176,96', X(f.x), Y(f.y), (f.type === 'boom' ? 3 + 2 * (f.r || 1) : 8) * Z, Math.pow(1 - k, 1.6)); }
  g.globalAlpha = 1;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(L, 0, 0, W * q, H * q);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.08; if (!few) ctx.drawImage(L, 0, 0, W * q, H * q);
  ctx.globalAlpha = 0.24; ctx.drawImage(V.add, ox - M * z, oy - M * z, V.add.width / lm * z, V.add.height / lm * z);
  // Crystals that have light in them, or stand beside one that has.
  const S1 = gemStanding(), px = R.drawScale || 1;
  for (const [n, a] of V.near) {
    const s = S1[n], [x, y, w, h] = gemBox(s); if (x > v1.x || y > v1.y || x + w < v0.x || y + h < v0.y) continue;
    const e = gemPic(s[1] + '-light'); if (!e) continue;
    ctx.globalAlpha = s[6] >= 0 ? a * (0.85 + 0.15 * Math.sin(T * 1.7 + n)) : a; const im = artMip(e, w * z * px);
    if (s[5]) { ctx.save(); ctx.translate(2 * (ox + s[2] * z), 0); ctx.scale(-1, 1); ctx.drawImage(im, ox + x * z, oy + y * z, w * z, h * z); ctx.restore(); } else ctx.drawImage(im, ox + x * z, oy + y * z, w * z, h * z);
  }
  for (const k of V.in || []) { const l = V.lit.get(k); if (l && !G.gone[k]) { ctx.globalAlpha = (l.hot ? 0.62 : 0.40) * l.s; gemDraw(ctx, k, '-light', ox, oy, z); } }
  // Daylight through the cracks in the roof, and what leaves by it.
  const shaft = (x, y, w, h, lean, a, rgb) => { ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.rotate(lean); ctx.globalAlpha = a; ctx.drawImage(gemShaft(rgb), -w / 2 * z, -h * 0.96 * z, w * z, h * z); ctx.restore(); };
  for (const [x, y, , k] of G.gems) if (k === 'src' && inV(x, y, 11)) { shaft(x + 0.1, y + 0.1, 3.4, 9.6, -0.30, 0.44 + 0.04 * Math.sin(T * 0.5 + x), U.sun); fxGlow(ctx, ox + x * z, oy + (y - 0.5) * z, 1.7 * z, `rgb(${U.sun})`, 0.2); }
  const hk = G.gems.length - 1, [hx, hy] = G.gems[hk], hp = gemPose(hk); if (hp.up > 0.6 && V.lit.has(hk)) shaft(hx, hy - 2.2, 4, 9.6, 0, 0.5 * (hp.up - 0.6) / 0.4, U.beam);
  for (const b of V.list) gemBeamDraw(ctx, b, ox, oy, z, T, few, inV);
  // The crystals themselves again: in their own light, and before robots that are behind them.
  for (const k of V.in || []) {
    const [x, y, , kind] = G.gems[k], l = V.lit.get(k), w = kind === 'heart' ? 2.6 : 1.5, hid = !G.gone[k] && S.bots.some((u) => !u.dead && !u.inside && !u.under && Math.abs(u.x - x) < w && u.y < y - 0.5 && u.y > y - w * 2);
    const [a, b] = gemShake(k), on = l && !G.gone[k] ? l.s : 0; if (!on && !hid) continue;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.max(0.80 * on, hid ? 0.72 : 0); gemDraw(ctx, k, '', ox + a * z, oy + b * z, z);
    if (on) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (l.hot ? 0.55 : 0.30) * on; gemDraw(ctx, k, '-light', ox + a * z, oy + b * z, z); }
  }
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1;
  if (z >= 16 && !few) for (const b of V.list) gemGlints(ctx, b, ox, oy, z, T, inV);
  if (typeof gemLifeOver === 'function') gemLifeOver(ctx, ox, oy, z, inV); // (and its moths)
  gemFires(ctx, ox, oy, z, T, inV);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (typeof gemAimDraw === 'function' && !R.clean) gemAimDraw(ctx, ox, oy, z); // (an order being aimed: js/geode-orders-ui.js)
  ctx.restore();
}
/** One beam: its haze, its body and its bright heart, with dust drifting in it. */
function gemBeamDraw(ctx, b, ox, oy, z, T, few, inV) {
  const U = GEM_UI, dx = b.x1 - b.x, dy = b.y1 - b.y, l = Math.hypot(dx, dy), G = S.geode, heart = G.gems[b.from][3] === 'heart', from = heart ? 1.8 : 0.7, end = b.to >= 0 && !b.sweep ? 0.35 : 0.1, L = l - from - end; if (L <= 0.1) return;
  const c = dx / l, s = dy / l, xa = b.x + c * from, ya = b.y + s * from - U.up, hot = b.hot, beat = hot ? 1 + 0.07 * Math.sin(T * 9 + b.from) : 1 + 0.02 * Math.sin(T * 1.3 + b.from), w = (hot ? 0.95 : 0.66) * (heart ? 1.75 : 1) * beat * z;
  if (!inV(clamp(b.x, Math.min(b.x, b.x1), Math.max(b.x, b.x1)), b.y, l + 4)) return;
  ctx.save(); ctx.translate(ox + xa * z, oy + ya * z); ctx.rotate(Math.atan2(dy, dx));
  const strip = (im, h, a) => { ctx.globalAlpha = Math.min(1, a * b.s); ctx.drawImage(im, 0, -h, L * z, 2 * h); };
  strip(gemStrip('soft', hot ? '255,96,48' : U.beam, GEM_SOFT), w * 2.1, hot ? 0.36 : 0.15); strip(gemStrip('core', hot ? '255,120,60' : U.beam, GEM_CORE), w * 0.72, hot ? 0.38 : 0.27); strip(gemStrip('soft', hot ? '255,214,150' : '255,246,220', GEM_SOFT), w * 0.26, hot ? 0.32 : 0.26);
  if (z >= 14 && !few && !b.sweep) { // (dust: it drifts along the beam, brightening and dimming)
    const dot = gemGlow(hot ? '255,196,140' : '255,248,226'), n = Math.min(120, Math.round(L * (z >= 28 ? 7 : 4)));
    for (let q = 0; q < n; q++) {
      const u = (hash2(q, b.from, 21) + T * (hot ? 0.9 : 0.16) * (0.5 + hash2(q, b.from, 25)) / L) % 1, X = xa + c * u * L; if (!inV(X, ya + s * u * L, 1)) continue;
      const v = (hash2(q, b.from, 22) - 0.5) * 1.1, r = (0.03 + 0.05 * hash2(q, b.from, 23)) * z; ctx.globalAlpha = b.s * (0.3 + 0.6 * hash2(q, b.from, 24)) * (1 - Math.abs(v) * 1.2) * (0.6 + 0.4 * Math.sin(T * (1 + hash2(q, 3, 26)) + q)) * Math.min(1, u * 12, (1 - u) * 12); ctx.drawImage(dot, u * L * z - r, v * w - r, 2 * r, 2 * r);
    }
  }
  ctx.restore();
  const xb = ox + (xa + c * L) * z, yb = oy + (ya + s * L) * z; ctx.globalAlpha = 1;
  fxGlow(ctx, xb, yb, (hot ? 1.5 : 1.15) * z, hot ? '#ff9a5a' : `rgb(${U.beam})`, (b.to >= 0 ? 0.6 : 0.85) * b.s); fxGlow(ctx, ox + xa * z, oy + ya * z, 0.9 * (heart ? 1.6 : 1) * z, `rgb(${U.beam})`, (G.gems[b.from][3] === 'src' ? 0.25 : 0.65) * b.s); if (b.to < 0) fxGlow(ctx, xb, yb, 0.45 * z, '#fffbe8', 0.9 * b.s);
}
/** The floor's crystal faces catch the light beside a beam. */
function gemGlints(ctx, b, ox, oy, z, T, inV) {
  const dx = b.x1 - b.x, dy = b.y1 - b.y, l = Math.hypot(dx, dy), star = gemStar(); if (b.sweep) return;
  for (let q = 0; q < l * 2.2; q++) {
    const u = hash2(q, b.from, 31), v = (hash2(q, b.from, 32) - 0.5) * 7, x = b.x + dx * u - dy / l * v, y = b.y + dy * u + dx / l * v; if (!inV(x, y, 0.3)) continue;
    const k = hash2(q, b.from, 33), r = (0.04 + 0.14 * k * k * k) * z * (1.2 - Math.abs(v) / 4); if (r < 0.8) continue;
    ctx.globalAlpha = clamp(b.s * (1.1 - Math.abs(v) / 3.5) * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(T * (0.7 + k) + q * 2.4), 3)), 0, 1); ctx.drawImage(star, ox + x * z - r, oy + y * z - r, 2 * r, 2 * r);
  }
}
/** Robots and buildings in burning light are on fire. */
function gemFires(ctx, ox, oy, z, T, inV) {
  const num = gem().num, smoke = fxPuff(true), fire = (x, y, r, sd) => {
    const X = ox + x * z, Y = oy + y * z; ctx.globalAlpha = 1; fxGlow(ctx, X, Y, 1.5 * r * z, '#ff6a20', 0.5 + 0.12 * Math.sin(T * 11 + sd)); fxFlames(ctx, X, Y + 0.12 * z, 0.75 * r * z, 0.9 * r * z, 5, 0.95, sd % 97, 0);
    ctx.globalCompositeOperation = 'source-over'; for (let q = 0; q < 4; q++) { const k = (T * 0.55 + q / 4 + sd * 0.13) % 1, h = (0.25 + 0.5 * k) * r * z; ctx.globalAlpha = 0.34 * (1 - k) * Math.min(1, k * 5); ctx.drawImage(smoke, X + (Math.sin(sd + q * 2 + k * 2) * 0.18 + 0.2 * k) * z - h, Y - (0.3 + 1.7 * k) * r * z - h, 2 * h, 2 * h); } ctx.globalCompositeOperation = 'lighter';
  };
  for (const u of S.bots) if (gemBare(u) && inV(u.x, u.y, 2) && num[tIdx(Math.floor(u.x), Math.floor(u.y))] > 1 && !(typeof seaUnseen === 'function' && seaUnseen(u))) fire(u.x, u.y, 0.55, u.id % 211);
  for (const b of S.buildings) if (!b.dead && b.owner >= 0 && b.type !== 'lander' && inV(b.x, b.y, 3) && gemOn(b) > 1) { const c = bCentre(b); for (let q = 0; q < 3; q++) fire(c.x + (q - 1) * 0.26, c.y + [0.1, -0.18, 0.2][q], 0.6, b.id % 211 + q * 17); }
}

/* ------------------------------------------------------------------ breaking, growing back, turning */

/** The Geode's own effects (drawFx): true if f is one, drawn. k: how far through it is, 0..1; (x, y) on the screen. */
function gemFx(ctx, f, x, y, z, k) {
  if (f.type !== 'gemblow' && f.type !== 'gemgrow' && f.type !== 'gemturn') return false;
  if (k >= 1) return true;
  const G = S.geode, sd = f.seed || f.k || 0, puff = fxPuff(), sh = gemPic('shard'); ctx.save();
  if (f.type === 'gemturn') { // (a crystal has come round: a ring of light runs out from it)
    const heart = G.gems[f.k] && G.gems[f.k][3] === 'heart', r = (heart ? 2.4 : 1.2) + k * (heart ? 4 : 2.2); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7 * (1 - k) ** 2; ctx.strokeStyle = `rgb(${GEM_UI.glint})`; ctx.lineWidth = Math.max(1, 0.12 * z * (1 - k)); ctx.beginPath(); ctx.ellipse(x, y, r * z, r * 0.86 * z, 0, 0, 6.283); ctx.stroke();
    for (let i = 0; i < 10; i++) { const a = 6.283 * hash2(i, sd, 71), d = (0.9 + 0.8 * hash2(i, sd, 72)) * Math.sqrt(k), h = (0.25 + 0.4 * k) * z; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.3 * (1 - k); ctx.drawImage(puff, x + Math.cos(a) * d * z - h, y + Math.sin(a) * d * 0.8 * z - h, 2 * h, 2 * h); }
  } else {
    const grow = f.type === 'gemgrow', hot = !grow && f.c >= 100, big = !grow && !hot, R1 = grow ? 1.3 : hot ? GEODE.reach : GEODE.reach * 1.1, t = 1 - (1 - k) ** 2.6;
    // A flash, a ring that runs out as far as the blast reaches, and dust.
    ctx.globalCompositeOperation = 'lighter'; const fl = Math.pow(1 - clamp(k * 3.2, 0, 1), 1.5); fxGlow(ctx, x, y - 0.3 * z, (grow ? 2.6 : 4.4) * z, hot ? '#ffa040' : '#c9a6ff', 0.95 * fl); fxGlow(ctx, x, y - 0.3 * z, (grow ? 1 : 1.9) * z, '#fffaf0', fl);
    ctx.globalAlpha = 0.75 * Math.pow(1 - clamp(k * 1.9, 0, 1), 1.4); ctx.strokeStyle = hot ? 'rgb(255,196,120)' : 'rgb(224,204,255)'; ctx.lineWidth = Math.max(1, 0.22 * z * (1 - clamp(k * 1.9, 0, 1))); ctx.beginPath(); ctx.ellipse(x, y, R1 * Math.min(1, t * 1.35) * z, R1 * 0.9 * Math.min(1, t * 1.35) * z, 0, 0, 6.283); ctx.stroke();
    if (hot && k < 0.75) drawBoomFx(ctx, { r: 1.5, seed: sd, x: f.x, y: f.y }, x, y, z, k / 0.75);
    ctx.globalCompositeOperation = 'source-over';
    if (!grow) for (let i = 0, n = fxCount(18); i < n; i++) { const a = 6.283 * hash2(i, sd, 81), d = (0.3 + 2.1 * hash2(i, sd, 82)) * t, h = (0.4 + 1.1 * t * (0.5 + 0.5 * hash2(i, sd, 83))) * z; ctx.globalAlpha = 0.42 * Math.min(1, k * 14) * (1 - k) ** 1.4; ctx.drawImage(puff, x + Math.cos(a) * d * z - h, y + (Math.sin(a) * d * 0.8 - 0.5 * t) * z - h, 2 * h, 2 * h); }
    // Splinters: up, over and down, turning as they go, and a bounce before they lie still.
    if (sh && !(grow && k > 0.7)) for (let i = 0, n = fxCount(grow ? 10 : big ? 46 : 34); i < n; i++) {
      const a = 6.283 * hash2(i, sd, 91), far = (grow ? 0.9 : 0.5 + 2.9 * Math.sqrt(hash2(i, sd, 92))), life = 0.30 + 0.28 * hash2(i, sd, 93), u = clamp(k / life, 0, 1), v = clamp((k - life) / 0.12, 0, 1), d = far * (u * 0.88 + v * 0.12), up = Math.sin(Math.PI * u) * (0.7 + 1.5 * hash2(i, sd, 94)) * (grow ? 0.5 : 1) + (v < 1 ? Math.sin(Math.PI * v) * 0.16 : 0);
      const s = (0.34 + 0.75 * hash2(i, sd, 95) ** 2) * (big ? 1.35 : 1) * (grow ? 0.55 : 1), X = x + Math.cos(a) * d * z, Yg = y + Math.sin(a) * d * 0.85 * z, w = 1.2 * s * z, cell = Math.floor(hash2(i, sd, 96) * 6), C = sh.img.width / 6; ctx.globalAlpha = clamp((1 - k) * 4, 0, 1);
      if (up > 0.06) { ctx.save(); ctx.globalAlpha *= 0.28; ctx.fillStyle = 'rgb(12,6,18)'; ctx.beginPath(); ctx.ellipse(X + up * 0.3 * z, Yg + 0.05 * z, 0.24 * s * z, 0.12 * s * z, 0, 0, 6.283); ctx.fill(); ctx.restore(); }
      ctx.save(); ctx.translate(X, Yg - up * z); ctx.rotate(a + (u * 0.9 + v * 0.1) * (hash2(i, sd, 97) - 0.5) * 16); ctx.scale(1, u < 1 ? 0.55 + 0.45 * Math.cos(k * 40 * hash2(i, sd, 98)) : 1); ctx.drawImage(sh.img, cell * C, hot ? C : 0, C, C, -w / 2, -w * 0.75, w, w); ctx.restore();
    }
    // Glitter hangs in the air.
    ctx.globalCompositeOperation = 'lighter'; const star = gemStar(); for (let i = 0, n = fxCount(grow ? 14 : 26); i < n; i++) { const a = 6.283 * hash2(i, sd, 101), d = (0.3 + 2.3 * hash2(i, sd, 102)) * t * (grow ? 0.6 : 1), r = (0.05 + 0.12 * hash2(i, sd, 103)) * z; ctx.globalAlpha = clamp((1 - k) * 1.4 * (0.3 + 0.7 * Math.sin(k * 30 + i) ** 2), 0, 1); ctx.drawImage(star, x + Math.cos(a) * d * z - r, y + (Math.sin(a) * d * 0.8 - 0.9 * t * hash2(i, sd, 104)) * z - r, 2 * r, 2 * r); }
  }
  ctx.restore();
  return true;
}

/* ------------------------------------------------------------------ the minimap, and its pictures in the menus */

/** Tile t's colour on the minimap: the walls, the heaps, the beams, and where they burn. */
function gemMiniColor(t, c) {
  const D = gem(), G = S.geode, f = D.foot[t], x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
  if (f > 100 && !G.open[f - 101]) return [246, 150, 56];
  if (f && f < 101 && !G.gone[f - 1]) return V_LIT.has(f - 1) ? [255, 246, 226] : [188, 140, 240];
  if (S.terrain[t] === T_ROCK) return gemOut2(x, y) > 1.6 ? [40, 34, 46] : [98, 62, 158];
  return D.num[t] > 1 ? [255, 96, 44] : D.num[t] ? [238, 204, 140] : c;
}
const V_LIT = { has: (k) => gem().beams.some((b) => b.from === k) };

/** The map picker's little picture (drawShapeThumb): the hollow in its rind, the walls, the heaps and the beams. */
function geodeThumb(D) {
  const { ctx, x0, y0, mw, mh, U, X, Y, line } = D, O = GEODE, P = (x, y) => [x / 48, y / 72], turn = ([u, v]) => [1 - u, 1 - v], both = (l, f) => { for (const p of l) { f(p, 0); f(turn(p), 1); } };
  const oval = (k, col) => { ctx.fillStyle = col; ctx.beginPath(); for (let q = 0; q <= 48; q++) { const a = q / 48 * 6.283, c = Math.cos(a), s = Math.sin(a), e = Math.pow(Math.abs(c), 0.8) * Math.sign(c), h = Math.pow(Math.abs(s), 0.8) * Math.sign(s); ctx.lineTo(x0 + mw * (0.5 + e * O.half[0] / 48 * k), y0 + mh * (0.5 + h * O.half[1] / 72 * k)); } ctx.fill(); };
  ctx.fillStyle = '#28212e'; ctx.fillRect(x0, y0, mw, mh); oval(1.10, '#7c6a92'); oval(1.06, '#d8cfe0'); oval(1.02, '#5a3a8e'); oval(0.94, '#7d7186');
  for (const r of O.ridges) for (const f of [(p) => p, turn]) line(r.map(([x, y]) => f(P(x, y))), '#5a34a0', Math.max(2, mw * 0.045));
  const dot = ([u, v], c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(u), Y(v), Math.max(1, U * r), 0, 7); ctx.fill(); };
  both(O.burst.map(([x, y]) => P(x, y)), (p) => dot(p, '#f39a3a', 0.03));
  const g = O.gems.map(([x, y]) => P(x, y)), beams = [[g[4], g[0]], [g[0], g[3]], [g[3], g[1]], [g[1], g[2]], [g[2], P(10.5, 42)], [g[5], P(21.6, 35.5)]];
  for (const b of beams) for (const f of [(p) => p, turn]) { line(b.map(f), 'rgba(255,206,128,0.55)', Math.max(2, mw * 0.045)); line(b.map(f), '#fff2cf', Math.max(1, mw * 0.018)); }
  both(g, (p) => dot(p, '#d9b8ff', 0.032)); dot([0.5, 0.5], '#efe0ff', 0.075); dot([0.5, 0.5], '#a56be8', 0.05);
}
/** The Biome row's swatch (drawBiomeSwatch): a piece of the floor with a wall of crystal and a beam. */
function geodeSwatch(ctx, w, h) {
  const F = gemPic('floor'), k = Math.max(w, h) / 3.2; ctx.fillStyle = 'rgb(134,124,136)'; ctx.fillRect(0, 0, w, h); if (F) ctx.drawImage(artMip(F, 8 * k), 0, 0, 8 * k, 8 * k);
  ctx.fillStyle = 'rgba(46,30,70,0.3)'; ctx.fillRect(0, 0, w, h);
  for (const [n, u, v, s] of [['ridge-2', 0.16, 0.5, 0.62], ['ridge-5', 0.84, 0.46, 0.56], ['turn-7', 0.5, 0.92, 0.72]]) { const e = gemPic(n), [a, b, f] = GEM_UI.pic[n.slice(0, -2)]; if (e) ctx.drawImage(artMip(e, a * s * k), u * w - a / 2 * s * k, v * h - (f - 0.9) * s * k, a * s * k, b * s * k); }
}
/** The walls, heaps and beams over the planet's preview (renderPreview): `m` the map as generateMap made it, `s` pixels a tile. */
function geodePreview(g, m, s) {
  const G = m.geode, seg = (a, b, w, c) => { g.strokeStyle = c; g.lineWidth = w * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0] * s, a[1] * s); g.lineTo(b[0] * s, b[1] * s); g.stroke(); }, dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x * s, y * s, r * s, 0, 7); g.fill(); };
  for (const [a, b] of G.ridges) { seg(a, b, 2, '#4a2c8a'); seg(a, b, 1, '#7c50cc'); }
  const n = (G.gems.length - 1) / 2, L = G.gems, hop = [[4, 0], [0, 3], [3, 1], [1, 2]];
  for (const o of [0, n]) for (const [a, b] of hop) { seg(L[a + o], L[b + o], 1.6, 'rgba(255,206,128,0.5)'); seg(L[a + o], L[b + o], 0.5, '#fff2cf'); }
  for (const [x, y] of G.burst) dot(x, y, 1.1, '#f39a3a');
  for (const [x, y, , k] of L) { dot(x, y, k === 'heart' ? 2.4 : 1.2, '#b98af0'); dot(x - 0.2, y - 0.3, k === 'heart' ? 1.3 : 0.6, '#f2e6ff'); }
}

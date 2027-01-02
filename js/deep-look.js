'use strict';
/*
 * Terrafall — the Underway (the name: UC.name, js/deep.js): how the one deep cavern under a map is drawn. The rules are in js/deep.js, its cards and
 * panels in js/deep-ui.js, the view below ground it shares with the caves in js/caves-ui.js. Looks only: nothing here changes the game.
 *
 * The look is the owner's pick, "Rivers of root": the only light is the Bloom's, running in thick violet roots over the floor to a mound in the middle,
 * and what you bring. The first half of this file is the look: UG_LOOKS.deep, DK (what is worked out once for a cavern: the roots, their light) and
 * DEEP_LOOK, one function for each thing in the cavern. The second half (from "the frame round it") calls them at the right moment: the ground painted
 * a piece at a time (DP), the light, what shines, what stands, the way down.
 *
 * ONE SYSTEM OF UNITS, everywhere in the look: 1 = one tile, (0, 0) = the top left corner of the layout (ucLay), x to the right, y down. The context given
 * is already moved and scaled, so ctx.fillRect(36, 24, 9, 7) is the mound's own ground, at any zoom. Line widths are in tiles too.
 *
 * D, the cavern:  D.floor, D.rise           { path, pts }: its edge (all that isn't rock) and the raised middle's, smooth lines
 *                 D.dry                     a path of all but the lakes and chasms: ctx.clip(D.dry, 'evenodd')
 *                 D.lakes, D.chasms         lists of { path, pts, tiles, cx, cy, x0, y0, x1, y1 }
 *                 D.pillars                 { x, y: the middle of its foot, r: half its width, h: its height }
 *                 D.crystals                { x, y: the middle of its shadow on the floor, r: half its width, h: how high up the screen it hangs }
 *                 D.mound                   { x, y, w, h: its ground, cx, cy }
 *                 D.veins                   { p: [[x, y, width], ...] from its root to its end (dense and smooth), from: 'wall' or 'lake', of: the vein it leaves }
 *                 D.parts                   { items: [{ x, y, kind }], x0, y0, x1, y1 }
 *                 D.fields                  { kind: 'crystal' or 'uranium', tiles: [[x, y], ...] } (the deposits themselves are the game's own art)
 *                 D.at(x, y)                what tile (x, y) is: '#' rock, '.' floor, '^' raised floor, '~' lake, 'x' chasm, 'o' pillar, 'M' mound, 'C', 'U', 'p'
 * v, the view:    v.x0, v.y0, v.x1, v.y1    what is being painted now (skip what lies outside it);  v.px: real pixels a tile;  v.t: seconds
 *                 v.p                       a clock that runs faster the more the Bloom is stirred;  v.hush, v.root: 0 to 1 how silent, and the root they come along
 *
 * The art is art/deep (renderer/deep/pieces.py, renderer/terrain/terrain_deep.py), under cave-deep-* in art/art-manifest.js, loaded only in a game
 * whose cavern has been heard (ensureCaveArt). Never drawn, here or anywhere: what is inside the mound.
 */

/** Its light and colours, as the three ordinary looks have them (UG_LOOKS, js/caves-ui.js). */
UG_LOOKS.deep = {
  key: 'deep', bands: 2, reach: 3.4,                    // (reach: how far into the rock its top can be seen)
  amb: [0.36, 0.335, 0.465], rockAmb: [0.40, 0.36, 0.56], // the floor's and the rock's own dim light: the Bloom does the rest
  night: 0.8,                                          // buildings and robots: 0 their day pictures, 1 their night ones
  lamp: [1, 0.88, 0.7], day: [0.9, 0.94, 1],           // the colour of the colony's lamps
  h: 1.5, face: [[9, 9, 14], [92, 90, 110]],           // the wall: its height in tiles, its colours at the top and at the foot
  rim: 'rgba(176,150,236,0.5)', deep: 'rgba(3,2,7,0.97)', ghost: '190,176,226', off: '#040308',
};

/**
 * What is worked out once for a cavern (from its layout alone, so every player sees the same): the Bloom's roots (each vein of the layout braided
 * from strands, with rootlets running into it as streams into a river), and the light they throw, a small picture of the whole cavern (8 pixels a
 * tile) laid over the light layer each frame. All of it is made a little at a time (every function* here gives way often: dlWork).
 */
const DK = {
  of: null, K: 8, M: 6,
  /** Is everything worked out for cavern D? (Until then it is dark: dlVeil.) */
  ready(D) { return !!D && DK.of === D; },
  canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; },

  /* ---- the roots ---- */
  /** Points along p, `step` apart, wandering sideways by up to `wob`: [x, y, width, tiles from its root]. */
  walk(p, step, wob, seed, wide) {
    const out = []; let s = 0, left = 0;
    for (let k = 0; k + 1 < p.length; k++) {
      const a = p[k], b = p[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue;
      while (left <= l) { const u = left / l, n = (fbm(s * 0.55 + seed * 3.1, seed, 8100, 2) - 0.5) * 2 * wob; out.push([a[0] + (b[0] - a[0]) * u - ((b[1] - a[1]) / l) * n, a[1] + (b[1] - a[1]) * u + ((b[0] - a[0]) / l) * n, (a[2] + (b[2] - a[2]) * u) * wide, s]); s += step; left += step; }
      left -= l;
    }
    return out;
  },
  root(R, p, rank, g, seed) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0] - q[2]); x1 = Math.max(x1, q[0] + q[2]); y0 = Math.min(y0, q[1] - q[2]); y1 = Math.max(y1, q[1] + q[2]); } if (p.length > 1) R.push({ p, rank, g, seed, x0, y0, x1, y1 }); },
  /** The roots that run into p (its flow is toward its end), as streams do: at a slant, against the flow; and theirs into them. */
  feed(D, R, p, rank, seed, every, len) {
    let next = every * (0.4 + DL.hash(seed, 1, 5) * 0.6), side = DL.hash(seed, 2, 5) < 0.5 ? 1 : -1, n = 0;
    for (let k = 1; k + 1 < p.length; k++) {
      if (p[k][3] < next) continue;
      const h = (c) => DL.hash(seed + n * 0.37, k * 0.11, 20 + c); n++; side = h(0) < 0.75 ? -side : side; next = p[k][3] + every * (0.45 + 1.1 * h(1));
      const a = p[k - 1], b = p[k + 1]; let t = Math.atan2(a[1] - b[1], a[0] - b[0]) + side * (0.55 + 0.75 * h(2)), x = p[k][0], y = p[k][1], s = 0; const L = len * (0.35 + 1.0 * h(3) ** 1.6), w0 = Math.min(p[k][2] * 0.5, 0.17) * (0.7 + 0.5 * h(4)), q = [], st = 0.13, sd = seed * 1.7 + n * 0.61;
      while (s <= L) { const u = s / L, c = D.at(Math.floor(x), Math.floor(y)); if (c === '#' || c === 'M' || (s > 0.3 && c === 'p')) break; q.push([x, y, Math.max(0.018, w0 * (1 - 0.86 * u ** 0.7)), s]); t += ((fbm(s * 0.8 + sd * 5, sd, 8200, 2) - 0.5) * 1.1 - side * 0.10) * st * 2.6; x += Math.cos(t) * st; y += Math.sin(t) * st; s += st; }
      if (q.length < 4) continue;
      q.reverse(); const l = q[0][3]; for (const z of q) z[3] = l - z[3]; // (they run toward the vein, too)
      DK.root(R, q, rank, rank > 2 ? 0.55 : 0.8, sd);
      if (rank < 3) DK.feed(D, R, q, rank + 1, sd + 3.3, every * 0.62, len * 0.42);
    }
  },
  *make(D) {
    DK.of = null; DK.climb = []; for (const k of ['lines', 'dkm', 'shm', 'hazeM', 'baseM', 'topM', 'fullM']) DK[k] = null;
    const R = DK.roots = [], V = DK.veins = []; let i = 0;
    for (const q of D.veins) {
      const main = q.of == null, p = DK.walk(q.p, 0.12, main ? 0.16 : 0.1, i + 1, main ? 1.12 : 1.35), n = main ? 3 : 2, L = p[p.length - 1][3]; if (!main) for (const a of p) { const u = clamp((L - a[3]) / Math.min(3.2, L * 0.6), 0, 1); a[2] *= 0.14 + 0.86 * u * (2 - u); } /* (a branch thins out to a thread) */ V.push({ p, L, main, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 });
      DK.feed(D, R, p, 2, i + 0.5, main ? 0.62 : 0.8, main ? 2.7 : 1.7);
      for (let k = n - 1; k >= 0; k--) { // braided
        const z = p.map((a, j) => { const b = p[Math.min(p.length - 1, j + 1)], c = p[Math.max(0, j - 1)], l = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1, o = (Math.sin(a[3] * 0.95 + (k * 6.2832) / n + i) * 0.40 + (DL.noise(a[3] * 2.1, i * 5 + k, 41) - 0.5) * 0.5) * a[2], f = 0.55 + 0.95 * DL.noise(a[3] * 1.3, i * 7 + k * 3, 40); return [a[0] - ((b[1] - c[1]) / l) * o, a[1] + ((b[0] - c[0]) / l) * o, a[2] * (k ? 0.52 : 0.68) * f, a[3]]; });
        DK.root(R, z, main ? 0 : 1, k === 0 ? 1.1 : 0.75, i * 2.3 + k * 1.9);
      }
      if (q.from === 'wall') { // it comes down the wall
        const a = p[0]; for (let k = 0; k < 3; k++) { const z = []; for (let j = 0; j <= 16; j++) { const u = j / 16; z.push([a[0] + (k - 1) * 0.16 * (1.6 - u) + 0.13 * Math.sin(u * 4 + k * 2 + i) * (1 - u), a[1] - 1.75 * (1 - u) + 0.15, 0.13 * (0.55 + 0.45 * u) * (k === 1 ? 1.25 : 0.8), u * 1.8]); } DK.root(DK.climb, z, 1, k === 1 ? 1 : 0.7, i + k); }
      }
      i++; yield;
    }
    // hanging off the brow of the walls that face us, thin ones, here and there
    for (const loop of D.floor.pts) for (let k = 0; k < loop.length; k += 3) { const a = loop[k], b = loop[(k + 2) % loop.length]; if (!(b[0] > a[0] && Math.abs(b[1] - a[1]) < 1.2 * Math.abs(b[0] - a[0])) || DL.hash(a[0], a[1], 3) > 0.5) continue; const L = 0.4 + 1.0 * DL.hash(a[0], a[1], 4), z = []; for (let j = 0; j <= 12; j++) { const u = j / 12; z.push([a[0] + 0.12 * Math.sin(u * 5 + k) + (DL.hash(k, 1, 6) - 0.5) * 0.4 * u, a[1] - 1.55 + L * u, 0.075 * (1 - 0.75 * u), u * L]); } DK.root(DK.climb, z, 2, 0.5, k * 0.7); }
    yield;
    yield* DK.lights(D);
    yield* DK.soft(D);
    for (const l of D.lakes) { yield* DK.sunk(l); yield; }
    for (const p of D.pillars) p.kind = 0;
    DK.of = D;
  },

  /* ---- their light ---- */
  *blur(a, w, h, r) { const b = new Float32Array(a.length), n = 2 * r + 1; for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < h; y++) { if (!(y & 127)) yield; let s = 0; const o = y * w; for (let x = -r; x < w; x++) { if (x + r < w) s += a[o + x + r]; if (x - r - 1 >= 0) s -= a[o + x - r - 1]; if (x >= 0) b[o + x] = s / n; } } for (let x = 0; x < w; x++) { if (!(x & 127)) yield; let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = s / n; } } } return a; },
  *lights(D) {
    const K = DK.K, M = DK.M, w = (D.w + 2 * M) * K, h = (D.h + 2 * M) * K, C = DK.lm = DK.canvas(w, h), c = C.getContext('2d', { willReadFrequently: true });
    c.setTransform(K, 0, 0, K, M * K, M * K); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.fillStyle = '#000'; c.fillRect(-M, -M, D.w + 2 * M, D.h + 2 * M);
    let rn = 0; for (const r of [...DK.roots, ...DK.climb]) { if (++rn % 150 === 0) yield; c.globalAlpha = [1, 0.9, 0.55, 0.3][r.rank]; for (let k = 0; k + 4 < r.p.length + 3; k += 4) { const a = r.p[k], b = r.p[Math.min(r.p.length - 1, k + 4)]; c.lineWidth = Math.max(0.07, a[2] * 1.15); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); } }
    yield;
    const I = c.getImageData(0, 0, w, h), a0 = new Float32Array(w * h); yield; for (let k = 0; k < a0.length; k++) a0[k] = I.data[k * 4] / 255;
    yield;
    const b1 = yield* DK.blur(Float32Array.from(a0), w, h, 2), b2 = yield* DK.blur(Float32Array.from(a0), w, h, 6), b3 = yield* DK.blur(Float32Array.from(a0), w, h, 15), b4 = yield* DK.blur(Float32Array.from(b3), w, h, 28), Q = DK.lit = new Float32Array(w * h);
    for (let k = 0; k < Q.length; k++) { if (!(k % (w * 96))) yield; const v = 0.5 * a0[k] + 0.75 * b1[k] + 0.95 * b2[k] + 1.0 * b3[k] + 0.7 * b4[k], q = Q[k] = 1 - Math.exp(-1.5 * v), o = k * 4; I.data[o] = 255 * q * (0.52 + 0.48 * q * q); I.data[o + 1] = 255 * q * (0.17 + 0.64 * q * q); I.data[o + 2] = 255 * Math.min(1, q * 1.18); I.data[o + 3] = 255; }
    yield;
    const mk = DK.mask = DK.canvas(w, h), m = mk.getContext('2d'), J = m.createImageData(w, h);
    for (let y = 0; y < h; y++) { if (!(y & 7)) yield; for (let x = 0; x < w; x++) { const k = y * w + x, z = 0.85 * b2[k] + 1.7 * b3[k] + 0.55 * (DL.noise((x / K - M) * 0.9, (y / K - M) * 0.9, 50) - 0.62); J.data[k * 4 + 3] = 255 * clamp(z * 1.9, 0, 0.95); } }
    m.putImageData(J, 0, 0); yield;
    const lr = DK.lmR = DK.canvas(w, h); lr.getContext('2d').putImageData(I, 0, 0); // (the roots' light alone: it goes out in the silence before they come)
    yield;
    // all other light down there: under the hanging Crystal, over the deposits, at the mound, along the chasms' brinks and the shores
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.setTransform(K, 0, 0, K, M * K, M * K); c.globalCompositeOperation = 'screen';
    const pool = (x, y, r, col, sy) => { c.save(); c.translate(x, y); c.scale(1, sy || 1); const g = c.createRadialGradient(0, 0, 0, 0, 0, r); [[0, 1], [0.25, 0.72], [0.55, 0.28], [1, 0]].forEach(([f, k]) => g.addColorStop(f, `rgba(${col[0]},${col[1]},${col[2]},${col[3] * k})`)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore(); };
    for (const q of D.crystals) { const k = D.at(Math.floor(q.x), Math.floor(q.y)); if (k === '~' || k === 'x') pool(q.x, q.y, q.r * 2.6, [150, 116, 250, 0.42], 0.85); else pool(q.x, q.y + 0.1, q.r * 2.1, [188, 140, 255, 0.72], 0.66); } // (a pool of its light on the floor well below it; its shade in the middle of that: glow())
    for (const f of D.fields) for (const [x, y] of f.tiles) if (f.kind === 'crystal') pool(x + 0.5, y + 0.5, 2.4, [178, 214, 255, 0.25]); else pool(x + 0.5, y + 0.5, 2.7, [104, 255, 24, 0.27]);
    yield;
    pool(D.mound.cx, D.mound.cy + 0.6, 8.4, [146, 92, 250, 0.62], 0.8);
    for (const q of D.chasms) for (const l of q.pts) for (let k = 0; k < l.length; k += 4) { const a = l[k], b = l[(k + 2) % l.length]; if (b[0] > a[0]) pool(a[0], a[1] + 0.5, 2.4, [172, 150, 246, 0.17]); }
    for (const q of D.lakes) for (const [x, y] of q.tiles) if (!((x + y * 3) % 7)) pool(x + 0.5, y + 0.5, 2.8, [120, 112, 230, 0.17]);
    if (D.parts) { const p = D.parts; for (let x = p.x0 + 1; x < p.x1; x += 2.2) for (let y = p.y0 + 1; y < p.y1; y += 2) pool(x, y, 2.6, [226, 214, 232, 0.36]); }
    const l0 = DK.lm0 = DK.canvas(w, h); l0.getContext('2d').drawImage(C, 0, 0);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(lr, 0, 0); c.globalCompositeOperation = 'source-over';
    yield;
    // the floor's broad changes of tone, so no two parts of it are alike
    const t = DK.tone = DK.canvas((D.w + 2 * M) * 4, (D.h + 2 * M) * 4), e = t.getContext('2d'), T = e.createImageData(t.width, t.height); for (let k = 0; k < T.data.length / 4; k++) { if (!(k % (t.width * 8))) yield; const x = (k % t.width) / 4, y = Math.floor(k / t.width) / 4, n = fbm(x * 0.16, y * 0.16, 7300, 4), v = clamp((n - 0.5) * 3.2, -1, 1), o = k * 4; if (v > 0) { T.data[o] = 6; T.data[o + 1] = 4; T.data[o + 2] = 14; T.data[o + 3] = 92 * v; } else { T.data[o] = 168; T.data[o + 1] = 158; T.data[o + 2] = 214; T.data[o + 3] = -58 * v; } } e.putImageData(T, 0, 0);
    // and where the floor's picture lies turned over, so that its cracks don't come round again and again
    const t2 = DK.other = DK.canvas(t.width, t.height), e2 = t2.getContext('2d'), T2 = e2.createImageData(t.width, t.height); for (let k = 0; k < T2.data.length / 4; k++) { if (!(k % (t.width * 8))) yield; T2.data[k * 4 + 3] = 255 * clamp((fbm((k % t.width) * 0.085, Math.floor(k / t.width) * 0.085, 7900, 3) - 0.5) * 7 + 0.5, 0, 1); } e2.putImageData(T2, 0, 0);
    // one soft spot of the Bloom's light, for the pulses
    const s = DK.spot = DK.canvas(64, 64), z = s.getContext('2d'), g = z.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(226,190,255,1)'); g.addColorStop(0.18, 'rgba(176,96,255,0.62)'); g.addColorStop(0.5, 'rgba(110,40,255,0.18)'); g.addColorStop(1, 'rgba(80,20,255,0)'); z.fillStyle = g; z.fillRect(0, 0, 64, 64);
    yield; DK.grain(); yield; DK.shade(); yield;
  },
  /** Three more soft pictures of the whole cavern: how dark the rock's top is the further in from the brow (dkm), the wall's shade on the floor at its foot (shm), and the haze over the floor (hazeM: the light again, but never over the rock, a lake or a chasm). */
  *soft(D) {
    const M = DK.M, make = (K) => { const c = DK.canvas((D.w + 2 * M) * K, (D.h + 2 * M) * K), x = c.getContext('2d'); return [c, x, () => x.setTransform(K, 0, 0, K, M * K, M * K)]; }, F = D.floor.path, L = UG_LOOKS.deep, all = (x) => x.fillRect(-M, -M, D.w + 2 * M, D.h + 2 * M);
    { const [c, x, at] = make(8); at(); x.fillStyle = L.deep; all(x); x.globalCompositeOperation = 'destination-out'; x.translate(0, -L.h); x.lineJoin = 'round';
      for (let n = 1; n <= 26; n++) { x.strokeStyle = `rgba(0,0,0,${(0.012 + 0.13 * (1 - n / 26) ** 1.4).toFixed(3)})`; x.lineWidth = 2 * L.reach * 1.25 * (n / 26) ** 1.15; x.stroke(F); if (n % 3 === 0) yield; } DK.dkm = c; }
    yield;
    { const [c, x, at] = make(16); at(); x.lineJoin = 'round'; x.strokeStyle = 'rgba(2,1,6,0.13)'; for (let k = 1; k <= 8; k++) { x.lineWidth = 0.22 * k; x.save(); x.translate(0, 0.05 * k); x.stroke(F); x.restore(); yield; } DK.shm = c; }
    yield;
    { // (the haze is painted into the ground, and the light multiplies that: so what is painted is the haze divided by the light that will fall there)
      const w = DK.lm.width, h = DK.lm.height, I = DK.lm.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h), q = I.data, A = L.amb.map((a) => 1 - a); yield;
      for (let y = 0; y < h; y++) { if (!(y & 63)) yield; for (let o = y * w * 4, e = o + w * 4; o < e; o += 4) for (let n = 0; n < 3; n++) { const m = q[o + n] / 255; q[o + n] = 255 * m / (1 - A[n] * (1 - m * 0.95)); } }
      const t = DK.canvas(w, h); t.getContext('2d').putImageData(I, 0, 0); yield;
      const [c, x, at] = make(12); at(); x.save(); x.clip(F, 'evenodd'); x.clip(D.dry, 'evenodd'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(t, -M, -M, D.w + 2 * M, D.h + 2 * M); x.restore(); t.width = 0; DK.hazeM = c; }
    yield;
    // (and for light(): the darkest it gets, floor and rock; and the rock's top alone, where no lamp ever lies)
    { const [c, x, at] = make(12); at(); x.fillStyle = DL.rgb(L.rockAmb); all(x); x.fillStyle = DL.rgb(L.amb); x.fill(F, 'evenodd'); DK.baseM = c; }
    yield;
    { const [c, x, at] = make(12), N = new Path2D(); N.rect(-M - 9, -M - 9, D.w + 2 * M + 18, D.h + 2 * M + 18); N.addPath(F); at(); x.save(); x.clip(N, 'evenodd'); x.translate(0, -L.h); x.clip(N, 'evenodd'); x.translate(0, L.h); x.fillStyle = DL.rgb(L.rockAmb); all(x); x.restore(); DK.topM = c; }
    yield;
    for (const n of ['lm', 'lmR', 'lm0']) { const x = DK[n].getContext('2d'), t = DK.canvas(DK.topM.width, DK.topM.height), y = t.getContext('2d'); y.drawImage(DK.topM, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#000'; y.fillRect(0, 0, t.width, t.height); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.imageSmoothingEnabled = true; x.drawImage(t, 0, 0, x.canvas.width, x.canvas.height); t.width = 0; yield; } // (the roots' light never lies on it either)
    { const [c, x] = make(12); x.drawImage(DK.baseM, 0, 0); x.globalCompositeOperation = 'screen'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(DK.lm, 0, 0, c.width, c.height); DK.fullM = c; } // (the two together, as they are nearly always seen)
    yield;
    for (const q of D.crystals) { q.under = null; const k = D.at(Math.floor(q.x), Math.floor(q.y)); if (k !== '~' && k !== 'x') { q.under = DK.under(D, q); yield; } }
  },
  /** What lies on the floor under hanging Crystal c: its light round about, and its shade in the middle; none of it on rock, water or a chasm. */
  under(D, c) {
    const k = 20, w = c.r * 3.5, h = c.r * 2.04, F = D.floor.path, one = (n, stops, a, b) => { const C = DK.canvas(Math.ceil(w * k), Math.ceil(h * k)), x = C.getContext('2d'); x.setTransform(C.width / w, 0, 0, C.height / h, C.width / 2, C.height / 2); x.translate(-c.x, -c.y - 0.12); x.clip(F, 'evenodd'); x.clip(D.dry, 'evenodd'); x.translate(c.x, c.y + 0.12); x.drawImage(DL.soft(n, stops), -a / 2, -b / 2, a, b); return C; };
    return { w, h, halo: one('halo', [[0, 'rgba(150,88,255,0.30)'], [0.45, 'rgba(150,88,255,0.27)'], [0.7, 'rgba(150,88,255,0.12)'], [1, 'rgba(150,88,255,0)']], w, h), shade: one('shade', [[0, 'rgba(4,1,13,0.93)'], [0.35, 'rgba(4,1,13,0.84)'], [0.62, 'rgba(4,1,13,0.5)'], [0.82, 'rgba(4,1,13,0.17)'], [1, 'rgba(4,1,13,0)']], c.r * 1.96, c.r) };
  },
  /** The light of vein n alone (the way they will come), brighter than it ever is otherwise. Made once, when it is needed. */
  one(n) {
    const T = DK.ones || (DK.ones = { of: null, n: -1, c: null }); if (T.of === DK.of && T.n === n) return T.c;
    const D = DK.of, K = DK.K, M = DK.M, q = DK.veins[n]; T.of = D; T.n = n; if (!q) return (T.c = null);
    const c = T.c = DK.canvas(DK.lmR.width, DK.lmR.height), x = c.getContext('2d'); x.setTransform(K, 0, 0, K, M * K, M * K); x.lineCap = x.lineJoin = 'round';
    for (let k = 14; k >= 1; k--) { x.lineWidth = 0.7 * k; x.strokeStyle = `rgba(255,255,255,${(0.03 + 0.2 * (1 - k / 14)).toFixed(3)})`; x.beginPath(); q.p.forEach((p, i) => { if (i % 6 === 0) (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); }); x.stroke(); }
    x.globalCompositeOperation = 'source-in'; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(DK.lmR, 0, 0); return c;
  },
  /** How bright the Bloom's light is on tile point (x, y), 0 to 1. */
  at(x, y) { if (!DK.of) return 0; const K = DK.K, w = (DK.of.w + 2 * DK.M) * K, i = Math.round((x + DK.M) * K), j = Math.round((y + DK.M) * K); return DK.lit[j * w + i] || 0; },
  /** The whole-cavern picture c (lm, mask, tone) laid over the view. */
  /** Picture t laid over view v (a copy per n tiles) where the soft picture `mask` of the whole cavern lets it through. */
  through(ctx, D, v, t, n, mask) {
    const w = Math.ceil((v.x1 - v.x0) * v.px), h = Math.ceil((v.y1 - v.y0) * v.px), C = DK.mt && DK.mt.width === w && DK.mt.height === h ? DK.mt : (DK.mt = DK.canvas(w, h)), c = C.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy'; c.fillStyle = 'rgba(0,0,0,0)'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
    c.setTransform(v.px, 0, 0, v.px, -v.x0 * v.px, -v.y0 * v.px); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; DL.tile(c, t, v, n); c.globalCompositeOperation = 'destination-in'; DK.whole(c, mask, D); ctx.drawImage(C, v.x0, v.y0, w / v.px, h / v.px);
  },
  /** The floor's picture with its left-to-right laid top-to-bottom: other cracks to the eye, and lit from the same side. */
  turned(g) { if (DK.trn && DK.trn.of === g) return DK.trn; const c = (DK.trn = DK.canvas(g.width, g.height)), x = c.getContext('2d'); x.setTransform(0, 1, 1, 0, 0, 0); x.drawImage(g, 0, 0); c.of = g; return c; },
  whole(ctx, c, D) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; /* (all soft: the cheap way is as good) */ ctx.drawImage(c, -DK.M, -DK.M, D.w + 2 * DK.M, D.h + 2 * DK.M); },

  /* ---- roots as solid things: height, bark and the light in their cracks worked out pixel by pixel, once, into the ground ---- */
  grain() { if (DK.gr) return DK.gr; const n = 256, g = DK.gr = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { const f = 8 << o, u = (x / n) * f, v = (y / n) * f, i = Math.floor(u), j = Math.floor(v), p = smoothstep01(u - i), q = smoothstep01(v - j), H = (b, c) => hash2((i + b) % f, (j + c) % f, 9100 + o); s += a * ((H(0, 0) * (1 - p) + H(1, 0) * p) * (1 - q) + (H(0, 1) * (1 - p) + H(1, 1) * p) * q); a *= 0.5; } g[y * n + x] = s / 0.9375 - 0.5; } return g; },
  *paint(ctx, list, v, dim) {
    const px = v.px, m = 4 * Math.max(1, Math.round(px * 0.035)) + 3, W = Math.ceil((v.x1 - v.x0) * px) + 2 * m, H = Math.ceil((v.y1 - v.y0) * px) + 2 * m, near = list.filter((r) => r.x1 > v.x0 - 0.3 && r.x0 < v.x1 + 0.3 && r.y1 > v.y0 - 0.3 && r.y0 < v.y1 + 0.3); if (!near.length) return;
    // a soft dark bed under each
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const [w, a] of [[2.3, 0.16], [1.7, 0.22]]) for (const r of near) { if (r.rank > 2) continue; ctx.strokeStyle = `rgba(3,1,8,${a})`; for (let k = 0; k + 1 < r.p.length; k += 6) { const e = Math.min(r.p.length - 1, k + 6); ctx.lineWidth = r.p[k][2] * w + 0.04; ctx.beginPath(); ctx.moveTo(r.p[k][0] + 0.03, r.p[k][1] + 0.05); for (let j = k + 1; j <= e; j++) ctx.lineTo(r.p[j][0] + 0.03, r.p[j][1] + 0.05); ctx.stroke(); } } ctx.restore();
    yield;
    const N = W * H; if (!DK.hh || DK.hh.length < N) { DK.hh = new Float32Array(N); DK.gg = new Float32Array(N); DK.kk = new Float32Array(N); DK.cc = new Float32Array(N); } const h = DK.hh, G = DK.gg, B = DK.kk, V = DK.cc, gr = DK.grain(); h.fill(0, 0, N); G.fill(0, 0, N); B.fill(0, 0, N); V.fill(0, 0, N);
    const at = (u, w) => { const i = Math.floor(u), j = Math.floor(w), p = u - i, q = w - j, a = (j & 255) * 256, b = ((j + 1) & 255) * 256, c = i & 255, d = (i + 1) & 255; return (gr[a + c] * (1 - p) + gr[a + d] * p) * (1 - q) + (gr[b + c] * (1 - p) + gr[b + d] * p) * q; }; // (the grain, smooth between its points)
    let X0 = W, Y0 = H, X1 = 0, Y1 = 0, work = 0;
    for (const r of near) for (let k = 0, last = r.p.length - 2; k <= last; k++) {
      const a = r.p[k], b = r.p[k + 1], ax = (a[0] - v.x0) * px + m, ay = (a[1] - v.y0) * px + m, bx = (b[0] - v.x0) * px + m, by = (b[1] - v.y0) * px + m, Ra = (a[2] / 2) * px, ra = Math.max(0.7, Ra), rb = Math.max(0.7, (b[2] / 2) * px), thin = Math.min(1, 0.35 + Ra), rm = Math.max(ra, rb) + 1.1, x0 = Math.max(0, Math.floor(Math.min(ax, bx) - rm)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + rm)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - rm)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + rm)); if (x0 > x1 || y0 > y1) continue; work += (x1 - x0 + 1) * (y1 - y0 + 1); if (work > 24000) { work = 0; yield; }
      const u0 = k ? -0.45 : -99, u1 = k < last ? 1.45 : 99; // (what lies well past either end of a stretch is the next one's)
      X0 = Math.min(X0, x0); X1 = Math.max(X1, x1); Y0 = Math.min(Y0, y0); Y1 = Math.max(Y1, y1); const dx = bx - ax, dy = by - ay, ll = dx * dx + dy * dy, L = Math.sqrt(ll) || 1, fa = r.seed * 37, sc = Math.sin(a[3] * 1.15 + r.seed) * 0.32;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const qx = x + 0.5 - ax, qy = y + 0.5 - ay; let u = (qx * dx + qy * dy) / ll; if (u < u0 || u > u1) continue; u = u < 0 ? 0 : u > 1 ? 1 : u; const ex = qx - dx * u, ey = qy - dy * u, R = ra + (rb - ra) * u, d = Math.sqrt(ex * ex + ey * ey); if (d >= R + 0.5) continue; const cov = Math.min(1, R + 0.5 - d) * thin;
        const c = ((-ex * dy + ey * dx) / L) / (R + 0.5), z = Math.sqrt(Math.max(0, 1 - (d / (R + 0.5)) ** 2)), s = a[3] + (b[3] - a[3]) * u, big = clamp((R - 1.5) / 1.5, 0, 1), /* (too thin to show any grain: one even glow, and no hard step between the two) */ f1 = big ? at(c * 46 + fa + 512, s * 21 + fa) : 0, f2 = big ? at(c * 17 + fa + 512, s * 9 + fa * 2) : 0, wander = sc + f2 * 1.1, op = 0.26 + 0.55 * Math.max(0, 0.28 + 2.0 * at(77, s * 6 + fa)), ow = Math.max(op, 1.2 / (R + 0.5)), /* (the thread of light in it: never under a pixel wide, or it would break up into dots) */
          cr = 0.62 * (1 - big) + (big ? big * Math.max(r.rank > 1 ? 0.34 * z : 0, (1 - Math.abs(c - wander) / ow) * (0.5 + (0.5 * op) / ow)) : 0), hh = R * (z * 0.92 + (0.34 * f1 * z + 0.3 * f2 * z - (cr > 0 ? 0.28 * Math.min(1, cr * 2) : 0)) * big), i = y * W + x;
        if (cov > V[i]) V[i] = cov; if (hh > h[i]) { h[i] = Math.max(0.01, hh); G[i] = cr * r.g; B[i] = 1 + f1 * 1.5; }
      }
    }
    if (X0 > X1) return;
    X0 = Math.max(1, X0 - 5); Y0 = Math.max(1, Y0 - 5); X1 = Math.min(W - 2, X1 + 7); Y1 = Math.min(H - 2, Y1 + 8); const w = X1 - X0 + 1, qa = Y1 - Y0 + 1, s1 = Math.max(1, Math.round(px * 0.035)), s2 = s1 * 2, s3 = s1 * 4, BH = Math.max(16, Math.ceil(26000 / w));
    for (let yb = 0; yb < qa; yb += BH) { yield; const q = Math.min(BH, qa - yb), I = new ImageData(w, q), o = I.data; // (a band of rows at a time)
    for (let y = 0; y < q; y++) for (let x = 0; x < w; x++) {
      const i = (y + yb + Y0) * W + x + X0, e = (y * w + x) * 4, z = h[i];
      let sh = 0; const cv = V[i]; if (cv < 1) { const S1 = (k) => { const j = i - k - k * W; return j > 0 ? clamp((h[j] - k * 0.6) / (k * 0.4), 0, 1) : 0; }; sh = 0.34 * S1(s1) + 0.26 * S1(s2) + 0.16 * S1(s3); } // (its shade on the floor)
      if (cv <= 0) { if (sh > 0) { o[e] = 3; o[e + 1] = 1; o[e + 2] = 9; o[e + 3] = 255 * sh; } continue; }
      const nx = (h[i - 1] - h[i + 1]) * 0.5, ny = (h[i - W] - h[i + W]) * 0.5, il = 1 / Math.sqrt(nx * nx + ny * ny + 1), dif = Math.max(0, (-0.45 * nx - 0.5 * ny + 0.74) * il), sp = Math.max(0, (-0.24 * nx - 0.27 * ny + 0.93) * il) ** 22, k = B[i], l = (0.22 + 1.05 * dif) * (0.7 + 0.3 * k), g = Math.min(1, G[i]), g2 = g * g * (3 - 2 * g), hot = g > 0.5 ? (g - 0.5) * 2 : 0;
      let R = 50 * l + 44 * sp, Gg = 34 * l + 36 * sp, Bb = 74 * l + 62 * sp; const cR = 128 + 120 * hot, cG = 44 + 180 * hot, cB = 255; R += (cR - R) * g2; Gg += (cG - Gg) * g2; Bb += (cB - Bb) * g2;
      const w2 = (1 - cv) * sh, A = cv + w2, kq = (cv * dim) / A, kb = w2 / A; o[e] = R * kq + 3 * kb; o[e + 1] = Gg * kq + kb; o[e + 2] = Bb * kq + 9 * kb; o[e + 3] = 255 * A;
    }
    const C = DK.tmp && DK.tmp.width >= w && DK.tmp.height >= q ? DK.tmp : (DK.tmp = DK.canvas(Math.max(w, 64), Math.max(q, 64))), t = C.getContext('2d'); t.putImageData(I, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(C, 0, 0, w, q, v.x0 + (X0 - m) / px, v.y0 + (Y0 + yb - m) / px, w / px, q / px); ctx.imageSmoothingEnabled = true; }
  },

  /* ---- walls, column by column: the picture `wall` hung from an edge ---- */
  /** For every column of the view (a pixel wide), where the loops' inside begins and ends: f(x, width, y0, y1, slope): slope: how steeply that edge runs here. */
  columns(loops, v, dy, f) {
    const st = 1 / v.px, n = Math.ceil((v.x1 - v.x0) / st), at = Array.from({ length: n }, () => []);
    for (const l of loops) for (let k = 0; k < l.length; k++) { let a = l[k], b = l[(k + 1) % l.length]; if (a[0] > b[0]) [a, b] = [b, a]; const g = Math.abs(b[1] - a[1]) / (b[0] - a[0] || 1e-9), i0 = Math.max(0, Math.ceil((a[0] - v.x0) / st - 0.5)), i1 = Math.min(n - 1, Math.ceil((b[0] - v.x0) / st - 0.5) - 1); for (let i = i0; i <= i1; i++) at[i].push([a[1] + ((b[1] - a[1]) * (v.x0 + (i + 0.5) * st - a[0])) / (b[0] - a[0] || 1e-9) + dy, g]); }
    at.forEach((y, i) => { y.sort((a, b) => a[0] - b[0]); for (let k = 0; k + 1 < y.length; k += 2) f(v.x0 + i * st, st, y[k][0], y[k + 1][0], y[k][1]); });
  },
  /** The wall's picture, and the same smeared sideways by 2, 4, ... 32: what a column takes where the edge runs so steeply that many of its cracks fall in one pixel. */
  walls() {
    if (DK.wl) return DK.wl; const w = DL.art('wall'); if (!w) return null; const out = [w]; let p = w;
    for (let k = 0; k < 6; k++) { const c = DK.canvas(p.width / 2, w.height), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(p, 0, 0, c.width, c.height); out.push(c); p = c; }
    return (DK.wl = out);
  },
  /** The face below each loop's far edge, `h` tiles of it (or h(x, y0, y1)), from `from` tiles down the picture. */
  *hang(ctx, loops, v, dy, h, from, up) {
    const M = DK.walls(); if (!M) return; const k = M[0].width / 8, W = M[0].width; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    const cols = []; DK.columns(loops, v, dy, (...a) => cols.push(a)); let n0 = 0;
    for (const [x, s, y0, y1, g] of cols) {
      const H = typeof h === 'function' ? h(x, y0, y1) : h, top = up ? y0 - H : y0 - 0.04; if (top > v.y1 + 0.2 || top + H < v.y0 - 0.2) continue; if (++n0 % 220 === 0) yield;
      const u = (((x + y0 * 0.8 + from * 3.1) * k) % W + W) % W, n = clamp(Math.round(Math.log2(Math.max(1, ((1 + 0.8 * Math.min(g, 60)) * k) / v.px))), 0, M.length - 1), m = M[n], q = 2 ** n, uw = Math.max(1, (k * (1 + 0.8 * Math.min(g, 60))) / v.px / q);
      ctx.drawImage(m, Math.min(u / q, m.width - uw), from * k, uw, Math.min(H * k, m.height - from * k), x, top, s + 0.004, H);
    }
  },
  /** The loops drawn in by `by` to `by + more` tiles, raggedly. */
  inset(loops, by, more, seed) {
    return loops.map((l) => { const n = l.length, P = []; for (let k = 0; k < n; k++) for (const f of [0, 0.5]) { const a = l[k], b = l[(k + 1) % n], c = l[(k + 2) % n], z = l[(k + n - 1) % n], x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, tx = c[0] - z[0], ty = c[1] - z[1], q = Math.hypot(tx, ty) || 1, d = by + more * clamp((fbm(x * 0.8, y * 0.8, 8400 + seed, 3) - 0.3) * 2.2, 0, 1) + 0.14 * (fbm(x * 3.1, y * 3.1, 8500 + seed, 2) - 0.5); P.push([x - (ty / q) * d, y + (tx / q) * d]); } return P; });
  },
  /** Lake l's shore: a: the brink, b: the water's edge (drawn 0.2 lower); wet: just the water, to clip by. */
  shore(l) { if (l.look) return l.look; const a = DK.inset(l.pts, -0.10, 0.42, 3), b = DK.inset(l.pts, 0.05, 0.42, 3), wet = DK.line(b.map((q) => q.map((p) => [p[0], p[1] + 0.2]))); return (l.look = { a, b, A: DK.line(a), B: DK.line(b), wet }); },
  /** The roots that go down into lake l from its shore: thinning to nothing, and the deeper the softer and the dimmer. One small soft picture of the lake, drawn once. */
  *sunk(l) {
    if (l.snk) return; const K = 32, w = Math.ceil((l.x1 - l.x0 + 2) * K), h = Math.ceil((l.y1 - l.y0 + 2) * K), a = new Float32Array(w * h), R = [], b = DK.shore(l).b;
    b.forEach((loop, n) => { let next = 0; for (let k = 0; k < loop.length; k++) {
      const p = loop[k], q = loop[(k + 2) % loop.length]; next -= Math.hypot(q[0] - p[0], q[1] - p[1]) / 2; if (next > 0) continue; next = 0.8 + 2.6 * DL.hash(p[0], p[1], 8);
      const big = DL.hash(p[0], p[1], 9) < 0.34, L = big ? 3.0 + 3.4 * DL.hash(k, n, 10) : 1.0 + 1.6 * DL.hash(k, n, 10), w0 = big ? 0.30 : 0.13, z = []; let t = Math.atan2(l.cy - p[1], l.cx - p[0]) + (DL.hash(k, n, 11) - 0.5) * 1.5, x = p[0] - Math.cos(t) * 0.35, y = p[1] - Math.sin(t) * 0.35;
      for (let s = 0; s < L; s += 0.1) { z.push([x, y, w0 * (1 - s / L) ** 0.9, L - s]); t += (fbm(s * 0.9 + k, n, 8300, 2) - 0.5) * 0.42; x += Math.cos(t) * 0.1; y += Math.sin(t) * 0.1; }
      z.reverse(); DK.root(R, z, 1, 1, k); DK.feed({ at: () => '.' }, R, z, 2, k + 0.5, big ? 0.7 : 0.9, big ? 1.9 : 0.9);
    } });
    let dots = 0; for (const r of R) for (let e = 0; e < r.p.length * 4 - 3; e++) {
      if (++dots % 260 === 0) yield;
      const p0 = r.p[e >> 2], p1 = r.p[Math.min(r.p.length - 1, (e >> 2) + 1)], f = (e & 3) / 4, p = [0, 1, 2].map((i) => p0[i] + (p1[i] - p0[i]) * f); let d = 1e9; /* (four soft dots a step, so that they run together) */ for (const loop of b) for (let k = 0; k < loop.length; k += 2) d = Math.min(d, (loop[k][0] - p[0]) ** 2 + (loop[k][1] - p[1]) ** 2); const deep = clamp(Math.sqrt(d) / 3.2, 0, 1), rr = (p[2] * 0.62 + 0.035 + 0.11 * deep) * K, g = (r.rank > 1 ? 0.62 : 1) * (1 - 0.72 * deep) * Math.min(1, 0.25 + p[2] * 7), cx = (p[0] - l.x0 + 1) * K, cy = (p[1] - l.y0 + 1) * K, m = Math.ceil(rr * 1.7);
      for (let j = Math.max(0, Math.floor(cy - m)); j < Math.min(h, cy + m); j++) for (let i = Math.max(0, Math.floor(cx - m)); i < Math.min(w, cx + m); i++) { const e = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2) / (rr * rr), q = g * Math.exp(-1.6 * e), o = j * w + i; if (q > a[o]) a[o] = q; }
    }
    const C = DK.canvas(w, h), c = C.getContext('2d'), I = c.createImageData(w, h); for (let k = 0; k < a.length; k++) { const q = a[k], o = k * 4; I.data[o] = 134 * q * (0.6 + 0.4 * q); I.data[o + 1] = 70 * q * q; I.data[o + 2] = 232 * q; I.data[o + 3] = 255; } c.putImageData(I, 0, 0); l.snk = C;
  },
  /** The dark in chasm c (its brink: loops): none at its far edge, whole by a third of the way over to the near one. A small soft picture, drawn once. */
  night(c, loops) {
    if (c.ngt) return c.ngt; const K = 16, w = Math.ceil((c.x1 - c.x0 + 4) * K), h = Math.ceil((c.y1 - c.y0 + 4) * K), a = new Float32Array(w * h), done = new Uint8Array(w);
    DK.columns(loops, { x0: c.x0 - 2, x1: c.x0 - 2 + w / K, px: K }, 0, (x, s, y0, y1) => { const i = Math.round((x - c.x0 + 2) * K), H = clamp((y1 - y0) * 0.40, 0.35, 4.2), f = (y0 - c.y0 + 2) * K; if (i < 0 || i >= w) return; for (let j = Math.max(0, Math.floor(f)); j < h; j++) { const u = clamp((j - f) / (H * K), 0, 1), q = smoothstep01(clamp((u - 0.06) / 0.94, 0, 1)); if (!done[i] || j - f < (y1 - y0) * K) a[j * w + i] = q; } done[i] = 1; });
    let l = done.indexOf(1), r = done.lastIndexOf(1); for (let j = 0; j < h; j++) { for (let i = 0; i < l; i++) a[j * w + i] = a[j * w + l]; for (let i = r + 1; i < w; i++) a[j * w + i] = a[j * w + r]; }
    DK.blur(a, w, h, 2); const C = DK.canvas(w, h), x = C.getContext('2d'), I = x.createImageData(w, h); for (let k = 0; k < a.length; k++) { I.data[k * 4] = 1; I.data[k * 4 + 2] = 3; I.data[k * 4 + 3] = 255 * clamp(a[k], 0, 1); } x.putImageData(I, 0, 0); return (c.ngt = C);
  },
  /** A tall thing's shadow on the floor, lying to the right from its foot, softer and fainter the further it goes. */
  shade() {
    if (DK.shd) return DK.shd; const w = 192, h = 96, C = (DK.shd = DK.canvas(w, h)), c = C.getContext('2d'), I = c.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = (i + 0.5) / w, y = Math.abs((j + 0.5) / h - 0.5) * 2, p = 0.05 + 0.5 * u; I.data[(j * w + i) * 4] = 2; I.data[(j * w + i) * 4 + 2] = 7; I.data[(j * w + i) * 4 + 3] = 255 * 0.72 * (1 - u) ** 1.2 * (1 - smoothstep01(clamp((y - 0.55 + p * 0.5) / p, 0, 1))); } c.putImageData(I, 0, 0); return C;
  },
  line(loops) { const p = new Path2D(); for (const l of loops) { l.forEach((a, k) => (k ? p.lineTo(a[0], a[1]) : p.moveTo(a[0], a[1]))); p.closePath(); } return p; },
  dimmed(n, col) { const K = n + col, z = DK.dims || (DK.dims = {}); if (z[K]) return z[K]; const i = DL.art(n); if (!i) return null; const c = DK.canvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(i, 0, 0); return (z[K] = c); },
  /** Which of the four shafts stands at p: the overgrown one where the Bloom is thick, the others by turns. */
  which(p) { if (p.kind) return p.kind; const q = DK.at(p.x, p.y + 0.9), h = DL.hash(p.x, p.y, 90); return (p.kind = q > 0.42 && h < 0.45 ? 3 : h < 0.33 ? 1 : h < 0.68 ? 2 : h < 0.9 ? 4 : 3); },
  /** Picture i (an image or canvas) as DL.put does. */
  /** Picture n (toned by col, if given) with its own glow in it, k as strong: one thing to draw in place of two, where the glow's slow breath would hardly show. */
  both(n, col, k) { const K = n + ' with its glow', z = DK.dims || (DK.dims = {}); if (z[K]) return z[K]; const i = col ? DK.dimmed(n, col) : DL.art(n), g = DL.art(n + '-glow'); if (!i || !g) return null; const c = DK.canvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = k; x.drawImage(g, 0, 0, c.width, c.height); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(i, 0, 0); return (z[K] = c); }, // (a glow's picture is black where it adds nothing, not clear: cut to the thing itself)
  /** Picture i made ready to be drawn px pixels wide: itself shrunk well, once, in steps of a third, so that no frame has to shrink a big picture again (that is what costs). */
  fit(i, px) {
    const T = DK.fits || (DK.fits = new WeakMap()); let m = T.get(i); if (!m) T.set(i, (m = { box: DK.box(i) }));
    const k = clamp(Math.floor(Math.log2(i.width / Math.max(px, 8)) * 2.4), 0, 16); if (m[k]) return m[k];
    const w = Math.max(4, Math.round(i.width * 2 ** (-k / 2.4))), h = Math.max(4, Math.round((w * i.height) / i.width)), B = m.box, x0 = Math.floor(B[0] * w), y0 = Math.floor(B[1] * h), x1 = Math.min(w, Math.ceil(B[2] * w)), y1 = Math.min(h, Math.ceil(B[3] * h));
    const c = DK.canvas(x1 - x0, y1 - y0), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(i, -x0, -y0, w, h); return (m[k] = { c, x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h, W: w, H: h });
  },
  /** The part of picture i with anything in it, in fractions of its size, a little to spare: a pillar's sheet is half empty, the mound's two thirds. (A glow's sheet is black where it adds nothing.) */
  box(i) {
    try {
      const w = Math.min(160, i.width), h = Math.max(1, Math.round((w * i.height) / i.width)), c = DK.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data, solid = d[3] > 250 && d[w * 4 - 1] > 250 && d[d.length - 1] > 250; let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let q = 0; q < d.length; q += 4) if (solid ? d[q] + d[q + 1] + d[q + 2] > 2 : d[q + 3] > 1) { const a = (q / 4) % w, b = Math.floor(q / 4 / w); if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }
      return x1 < x0 ? [0, 0, 1, 1] : [Math.max(0, x0 - 2) / w, Math.max(0, y0 - 2) / h, Math.min(w, x1 + 3) / w, Math.min(h, y1 + 3) / h];
    } catch (e) { return [0, 0, 1, 1]; } // (a page opened from a file may not look into its own pictures: all of it, then)
  },
  put(ctx, i, x, y, w, ax, ay) { if (!i) return; const h = (w * i.height) / i.width, m = ctx.getTransform(), F = DK.fit(i, w * Math.hypot(m.a, m.b)); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(F.c, x - w * ax + F.x * w, y - h * ay + F.y * h, F.w * w, F.h * h); },
  /** Pillar n as lit as a (0 to 1), its glow at g, w tiles wide with its foot `ay` down it on (x, y): put together once for each of a dozen steps of light, at the size it is seen, so one picture is laid down for three. */
  shaft(ctx, n, a, g, x, y, w, ay) {
    const i = DL.art(n); if (!i) return; const m = ctx.getTransform(), F = DK.fit(i, w * Math.hypot(m.a, m.b)), k = Math.round(a * 12), q = Math.round(g * 5), T = DK.lits || (DK.lits = new Map()), K = [n, k, q, F.W].join(); let c = T.get(K);
    if (!c) {
      if (T.size > 160) { for (const o of T.values()) o.width = 0; T.clear(); }
      c = DK.canvas(F.c.width, F.c.height); T.set(K, c); const t = c.getContext('2d'), G = DL.art(n + '-glow'), lay = (o) => t.drawImage(o, -F.x * F.W, -F.y * F.H, F.W, F.H); t.imageSmoothingEnabled = true; t.imageSmoothingQuality = 'high';
      if (k < 12) lay(DK.dimmed(n, '#5c5284')); t.globalAlpha = k / 12; lay(i); if (G) { t.globalCompositeOperation = 'lighter'; t.globalAlpha = q / 5; lay(G); t.globalCompositeOperation = 'destination-in'; t.globalAlpha = 1; lay(i); }
    }
    const h = (w * i.height) / i.width; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(c, x - w * 0.5 + F.x * w, y - h * ay + F.y * h, F.w * w, F.h * h);
  },
};

const DEEP_LOOK = {
  /* ---- painted into the ground, in this order, then lit by light(). ctx: day colours, as if fully lit. Each gives way often (yield): no step may be long. ---- */

  /** The floor, everywhere: the raised middle too (a low rise you drive over, never a wall). */
  *ground(ctx, D, v) {
    ctx.fillStyle = '#3a3946'; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); ctx.imageSmoothingQuality = 'high';
    const g = DL.art('ground'), r = DL.art('rock'); if (g) { DL.tile(ctx, g, v); yield; DK.through(ctx, D, v, DK.turned(g), 4.6, DK.other); yield; }
    if (r) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.6; DL.tile(ctx, r, v, 11); ctx.restore(); }
    DK.whole(ctx, DK.tone, D);
    yield;
    // the rise: two worn steps, broken here and there
    const m = D.mound; if (v.x1 > m.cx - 14 && v.x0 < m.cx + 14 && v.y1 > m.cy - 14 && v.y0 < m.cy + 14) for (let k = 0; k < 2; k++) {
      const P = DL.step(D, k); ctx.fillStyle = 'rgba(190,176,232,0.06)'; ctx.fill(P); ctx.lineJoin = 'round';
      for (const [w, o, c] of [[0.34, 0.10, 'rgba(4,2,10,0.13)'], [0.13, 0.06, 'rgba(4,2,10,0.26)'], [0.045, -0.02, 'rgba(206,196,240,0.24)']]) { ctx.save(); ctx.translate(o * 0.6, o); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(P); ctx.restore(); }
      yield;
    }
    // the Bloom's finest roots, grown into the stone along its veins
    const t = DL.art('mat'); if (t) { DK.through(ctx, D, v, t, 6, DK.mask); yield; }
  },
  /** The Bloom's veins over the floor, all of them. (Lakes, chasms, the rock and the mound are painted over them: a vein comes out from under a shore or a wall, and dives into a chasm.) */
  *veins(ctx, D, v) { yield* DK.paint(ctx, DK.roots, v, 1); },
  /** A black lake: a low broken shore, then water as still as glass, with the roots going down into it. */
  *lake(ctx, D, l, v) {
    const P = DK.shore(l), A = P.A, B = P.B, S = l.snk;
    ctx.save();
    ctx.save(); ctx.clip(A); ctx.fillStyle = '#17151f'; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); yield* DK.hang(ctx, P.a, v, 0, 0.42, 0.5); ctx.fillStyle = 'rgba(2,1,6,0.35)'; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
    ctx.translate(0, 0.2); ctx.clip(B); ctx.translate(0, -0.2);
    const g = ctx.createLinearGradient(0, l.y0, 0, l.y1); g.addColorStop(0, '#222252'); g.addColorStop(0.4, '#121230'); g.addColorStop(1, '#0b0b22'); ctx.fillStyle = g; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
    if (S) { ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.drawImage(S, l.x0 - 1, l.y0 - 1, l.x1 - l.x0 + 2, l.y1 - l.y0 + 2); ctx.globalCompositeOperation = 'source-over'; }
    yield;
    ctx.translate(0, 0.2); ctx.lineJoin = 'round'; for (let k = 16; k >= 1; k--) { ctx.lineWidth = 0.10 * k; ctx.strokeStyle = `rgba(${128 + 3 * (16 - k)},${100 + 4 * (16 - k)},232,${(0.014 + 0.045 * (1 - k / 16) ** 2).toFixed(4)})`; ctx.stroke(B); if (k % 6 === 0) yield; } ctx.lineWidth = 0.06; ctx.strokeStyle = 'rgba(214,202,252,0.8)'; ctx.stroke(B); // (the light of the shore, dying away over the water without a step)
    ctx.restore();
    ctx.lineWidth = 0.05; ctx.strokeStyle = 'rgba(214,204,246,0.42)'; ctx.stroke(A);
    ctx.restore();
  },
  /** A chasm: torn rock at its far edge, going down in ledges that are out of the light by a third of the way across; the rest is black, whatever its size. */
  *chasm(ctx, D, c, v) {
    const q = clamp(c.tiles.length / (c.x1 - c.x0) / 7, 0.42, 1), P = c.look || (c.look = [DK.inset(c.pts, -0.14, 0.62, 11), DK.inset(c.pts, 0.12 * q, 0.9 * q, 12), DK.inset(c.pts, 0.35 * q, 1.35 * q, 13)]), rock = DL.art('rock'), all = () => ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0), A = DK.line(P[0]);
    yield;
    ctx.save(); ctx.clip(A); ctx.save();
    const down = [0, 0.62 * q, 1.42 * q], deep = [0.62 * q, 0.8 * q, 1.5 * q];
    for (let k = 0; k < 3; k++) {
      const E = DK.line(P[k]); ctx.translate(0, down[k]); ctx.clip(E); ctx.translate(0, -down[k]);      // (inside this ledge's own edge)
      if (rock) DL.tile(ctx, rock, v, 3); ctx.fillStyle = `rgba(3,2,8,${0.12 + 0.12 * k})`; all();       // the next ledge's top
      yield* DK.hang(ctx, P[k], v, down[k], deep[k] + 0.3, [0.1, 0.7, 1.3][k]);
      ctx.save(); ctx.translate(0, down[k]); ctx.lineJoin = 'round'; for (let j = 1; j <= 5; j++) { ctx.save(); ctx.translate(0, deep[k]); ctx.lineWidth = 0.22 * j * q; ctx.strokeStyle = 'rgba(1,0,4,0.07)'; ctx.stroke(E); ctx.restore(); }
      if (k) { ctx.lineWidth = 0.045; ctx.strokeStyle = `rgba(166,146,216,${0.34 / k})`; ctx.stroke(E); } ctx.restore();
      yield;
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'color-dodge'; ctx.fillStyle = 'rgb(82,74,112)'; all(); ctx.globalCompositeOperation = 'source-over'; // (the light of the floor falls a little way down it)
    const N = DK.night(c, P[0]); ctx.imageSmoothingEnabled = true; ctx.drawImage(N, c.x0 - 2, c.y0 - 2, c.x1 - c.x0 + 4, c.y1 - c.y0 + 4);
    ctx.restore();
    ctx.lineJoin = 'round'; for (const [w, a] of [[0.11, 0.10], [0.045, 0.78]]) { ctx.lineWidth = w; ctx.strokeStyle = `rgba(196,180,244,${a})`; ctx.stroke(A); } // its lip
    yield;
  },
  /** The ground round the mound's foot: its own roots reaching out over the floor. */
  *moundFoot(ctx, D, m, v) {
    const w = m.w * MOUND_W, ax = 0.5, ay = MOUND_AY;
    DL.put(ctx, 'mound-foot', m.cx, m.cy, w, ax, ay); ctx.globalCompositeOperation = 'lighter'; DL.put(ctx, 'mound-foot-glow', m.cx, m.cy, w, ax, ay);
    yield;
  },
  /** Where a pillar meets the floor: its long shadow, broken stone, and the roots that climb it. */
  *pillarFoot(ctx, D, p, v) {
    const k = p.r / 0.62, w = 3.2 * k; ctx.imageSmoothingEnabled = true; ctx.save(); ctx.translate(p.x, p.y + 0.06); ctx.rotate(0.30); ctx.drawImage(DK.shade(), 0.1 * k, -1.02 * k, 4.3 * k, 2.04 * k); ctx.restore();
    DL.put(ctx, `pillar-${DK.which(p)}-foot`, p.x, p.y, w, 0.5, 1.1 / 2.1);
  },
  /** Robot parts laid out in ruled rows. */
  *parts(ctx, D, v) {
    const i = DL.art('parts'); if (!i || !D.parts || !D.parts.items) return; const K = ['battery', 'wheel', 'plate', 'arm', 'chip', 'foot', 'cable'], s = i.width / 7; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (const p of D.parts.items) { if (p.x < v.x0 - 1 || p.x > v.x1 + 1 || p.y < v.y0 - 1 || p.y > v.y1 + 1 || S.road[DL.t(D, p.x, p.y)] || S.bAt[DL.t(D, p.x, p.y)]) continue; ctx.save(); ctx.translate(p.x, p.y); ctx.drawImage(i, K.indexOf(p.kind) * s, 0, s, i.height, -0.40, -0.44, 0.8, 0.8); ctx.restore(); }
    yield;
  },
  /** The rock round the cavern: its wall's face, its top, the edge, and its shade on the floor. (v may lie wholly in the rock.) */
  *rock(ctx, D, v) {
    const L = UG_LOOKS.deep, all = new Path2D(), F = D.floor.path, rk = DL.art('rock');
    all.rect(v.x0 - 3, v.y0 - 3, v.x1 - v.x0 + 6, v.y1 - v.y0 + 6); all.addPath(F); // (all but the floor)
    ctx.save(); ctx.clip(all, 'evenodd');
    ctx.fillStyle = '#1a1822'; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
    yield* DK.hang(ctx, D.floor.pts, v, 0.05, L.h + 0.1, 0.35, true);
    for (let k = 0; k < 10; k++) { ctx.save(); ctx.translate(0, -L.h * (0.36 + 0.07 * k)); ctx.fillStyle = 'rgba(4,2,9,0.11)'; ctx.fill(all, 'evenodd'); ctx.restore(); if (k % 4 === 3) yield; } // darker toward the brow
    yield* DK.paint(ctx, DK.climb, v, 0.9);
    // the top, darker the further into the rock
    ctx.translate(0, -L.h); ctx.clip(all, 'evenodd'); ctx.translate(0, L.h);
    ctx.fillStyle = '#1b1a26'; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); ctx.imageSmoothingQuality = 'high';
    if (rk) { DL.tile(ctx, rk, v); ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.7; DL.tile(ctx, rk, v, 13); ctx.restore(); }
    DK.whole(ctx, DK.dkm, D);
    ctx.fillStyle = L.deep; ctx.beginPath(); ctx.rect(v.x0 - 1, v.y0 - 1, v.x1 - v.x0 + 2, v.y1 - v.y0 + 2); ctx.rect(-DK.M, -DK.M, D.w + 2 * DK.M, D.h + 2 * DK.M); ctx.fill('evenodd'); // (past the end of that picture: as dark as it is there)
    yield;
    ctx.translate(0, -L.h); ctx.lineJoin = 'round'; for (const [w, c] of [[0.5, 'rgba(150,120,220,0.10)'], [0.22, 'rgba(160,132,228,0.16)'], [0.07, L.rim]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(F); }
    ctx.translate(0, L.h); for (const [w, c] of [[0.62, 'rgba(150,124,220,0.07)'], [0.34, 'rgba(156,130,226,0.10)'], [0.18, 'rgba(178,154,240,0.30)'], [0.075, 'rgba(222,206,255,0.95)']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(F); } // (and where the rock's top meets the floor in front of us: no face shows there, so a line tells them apart)
    ctx.restore();
    yield;
    ctx.save(); ctx.clip(F, 'evenodd'); DK.whole(ctx, DK.shm, D); ctx.restore();
  },

  /* ---- the light: painted on a layer the picture is then MULTIPLIED by (white leaves a colour as it is, black is black) ---- */

  /** The Bloom's light (one picture of the whole cavern), then the lamps and headlights. */
  light(b, D, v, lamps, beams) {
    const L = UG_LOOKS.deep, h = v.hush;
    const X = v.x0 - 1, Y = v.y0 - 1, W = v.x1 - v.x0 + 2, H = v.y1 - v.y0 + 2, M = DK.M;
    if (h < 0.01) { // (it breathes: a little of the plain dim shows through it)
      b.fillStyle = DL.rgb(L.amb); b.fillRect(X, Y, W, H); b.globalAlpha = v.breath; DK.whole(b, DK.fullM, D);
      if (v.x0 < -M || v.y0 < -M || v.x1 > D.w + M || v.y1 > D.h + M) { b.fillStyle = DL.rgb(L.rockAmb); b.beginPath(); b.rect(X, Y, W, H); b.rect(-M, -M, D.w + 2 * M, D.h + 2 * M); b.fill('evenodd'); }
    } else { b.fillStyle = DL.rgb(L.rockAmb); b.fillRect(X, Y, W, H); DK.whole(b, DK.baseM, D); }
    b.globalCompositeOperation = 'screen';
    if (h >= 0.01) { // (the silence before they come: the roots go dark, but for the one they come along)
      b.globalAlpha = 1 - 0.55 * h; DK.whole(b, DK.lm0, D); if (h < 0.99) { b.globalAlpha = v.breath * (1 - h); DK.whole(b, DK.lmR, D); }
      const o = v.root >= 0 ? DK.one(v.root) : null; if (o) { b.globalAlpha = h * (0.86 + 0.14 * Math.sin(v.t * 9)); DK.whole(b, o, D); DK.whole(b, o, D); }
    }
    b.globalAlpha = 1;
    for (const l of lamps) if (!l.w) DL.pool(b, l); else { b.globalAlpha = l.k; b.drawImage(DL.soft('foe', [[0, 'rgb(214,160,255)'], [0.4, 'rgba(190,130,255,0.55)'], [1, 'rgba(170,110,255,0)']]), l.x - l.r, l.y - l.r, 2 * l.r, 2 * l.r); b.globalAlpha = 1; } // (w: one of them, a soft spot with no shadow, for there can be many)
    for (const q of beams) DL.cone(b, q, 5.5, 0.34, [1, 0.95, 0.84], 0.8);
    DK.pulses(D, v, (x, y, w, k) => { if (k < 0.12) return; b.globalAlpha = Math.min(1, 1.2 * k); b.drawImage(DK.spot, x - 1.5, y - 1.5, 3, 3); }, 3); b.globalAlpha = 1;
    b.globalCompositeOperation = 'source-over';
    // (lamps never lie on top of the rock: it is laid over their light again, wherever one reaches rock)
    b.imageSmoothingEnabled = true; const T = D.byRock || (D.byRock = new Map()), box = [], k = DK.topM.width / (D.w + 2 * M);
    for (const [q, r] of [...lamps.filter((l) => !l.w).map((l) => [l, l.r]), ...beams.map((l) => [l, 5.6])]) {
      const x0 = Math.floor(q.x - r), y0 = Math.floor(q.y - r), x1 = Math.ceil(q.x + r), y1 = Math.ceil(q.y + r), K = [x0, y0, x1, y1].join(); let on = T.get(K);
      if (on === undefined) { if (T.size > 4000) T.clear(); on = false; for (let y = y0; y < y1 + 3 && !on; y++) for (let x = x0; x < x1 && !on; x++) on = D.at(x, y) === '#'; T.set(K, on); } // (the rock's top stands up to three tiles up the screen from its foot)
      if (on) box.push([Math.max(x0, Math.floor(v.x0) - 1, -M), Math.max(y0, Math.floor(v.y0) - 1, -M), Math.min(x1, Math.ceil(v.x1) + 1, D.w + M), Math.min(y1, Math.ceil(v.y1) + 1, D.h + M)]);
    }
    for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) { const a = box[i], c = box[j]; if (a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3]) { box[i] = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]; box.splice(j, 1); i = -1; break; } } // (each spot once)
    for (const [x0, y0, x1, y1] of box) if (x1 > x0 && y1 > y0) b.drawImage(DK.topM, (x0 + M) * k, (y0 + M) * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
    if (DL.mouths) for (const T of DL.mouths) dlMouthLit(b, T); // (the ways' mouths stand before the rock)
  },

  /** After the light: what shines by itself, added on the floor: a breath of haze along the veins, and the charge running down them to the mound. */
  glow(ctx, D, v) {
    ctx.globalCompositeOperation = 'lighter'; if (v.hush > 0.01 && v.root >= 0) { const o = DK.one(v.root); if (o) { ctx.globalAlpha = 0.3 * v.hush * (0.8 + 0.2 * Math.sin(v.t * 9)); DK.whole(ctx, o, D); } }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    for (const c of D.crystals) { // the shade under each floating mass, on the floor well below it: over the veins and their light too
      const u = c.under; if (!u || c.x + u.w / 2 < v.x0 || c.x - u.w / 2 > v.x1 || c.y + u.h / 2 < v.y0 || c.y - u.h / 2 > v.y1) continue;
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(u.halo, c.x - u.w / 2, c.y + 0.12 - u.h / 2, u.w, u.h); ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(u.shade, c.x - u.w / 2, c.y + 0.12 - u.h / 2, u.w, u.h);
    }
    ctx.globalCompositeOperation = 'lighter';
    const few = v.px < 44; DK.pulses(D, v, (x, y, w, k) => { if (k < 0.045) return; const r = 0.34 + w * 1.5; ctx.globalAlpha = Math.min(1, (few ? 1.55 : 0.85) * k); ctx.drawImage(DK.spot, x - r, y - r, 2 * r, 2 * r); }, few ? 2 : 1);
  },

  /** On the floor, before the light: the mound's outermost roots, that stir. */
  stir(ctx, D, v) {
    const I = DK.strip(), S0 = 1 / (I.height / 2); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    // (each a strip of fibrous root bent along its line, piece by piece, a soft shadow of the same shape under it; the light falls on it with the rest of the floor)
    const lay = (q, y0, dy, m, a, by) => { const P = q.p, n = P.length - 1; ctx.globalAlpha = a; for (let k = 0; k < n; k += by) { const A = P[k], B = P[Math.min(n, k + by)], dx = B[0] - A[0], ey = B[1] - A[1], l = Math.hypot(dx, ey) || 1e-6, w = A[2] * m, c = dx / l, s = ey / l, h = w * q.up; ctx.save(); ctx.transform(c, s, -s * h * S0, c * h * S0, A[0], A[1] + dy); ctx.drawImage(I, (k * 13 + q.n * 37) % (I.width - 16), y0, 14, I.height / 2, 0, -I.height / 4, l * 1.25, I.height / 2); ctx.restore(); } };
    DK.tendrils(D, v, (q) => { if (q.x1 < v.x0 || q.x0 > v.x1 || q.y1 < v.y0 || q.y0 > v.y1) return; const few = v.px < 44; lay(q, I.height / 2, 0.10, 2.1, 0.75, few ? 4 : 1); lay(q, 0, 0, 1.25, 1, few ? 2 : 1); }); ctx.globalAlpha = 1;
  },

  /** After the light: a lake's still black water: what hangs over it mirrored in it, and headlights on it. */
  shine(ctx, D, l, v, beams) {
    const M = DK.mirror(D, l), wide = l.x1 - l.x0 + 2, mx = l.mx ? Math.max(0, l.mx[0] - l.x0 + 1) : 0, mw = l.mx ? Math.min(wide, l.mx[1] - l.x0 + 1) - mx : wide, kx = M ? M.width / wide : 1, h = Math.max(3, Math.round((v.px < 44 ? 0.17 : 0.13) * v.px)) / v.px; if (M) { ctx.imageSmoothingEnabled = true; const k = M.height / (l.y1 - l.y0 + 2);
      // (in strips that stir a little. Each begins on the screen's own row of pixels where the last one ended: with the picture half a pixel off they would leave dark lines)
      const T = ctx.getTransform(), at = (n) => (Math.round(n * h * T.d + T.f) - T.f) / T.d;
      for (let n = Math.max(Math.ceil((l.y0 - 1) / h), Math.floor(v.y0 / h)); n * h < Math.min(l.y1 + 1, v.y1); n++) { const y = n * h; if (!l.lit[Math.floor(y) - l.y0 + 1]) continue; const o = 0.034 * Math.sin(y * 3.1 + v.t * 0.9) + 0.014 * Math.sin(y * 7.7 - v.t * 1.3), a = at(n), b = at(n + 1); ctx.globalAlpha = 0.86 + 0.14 * Math.sin(y * 5.3 + v.t * 0.6); ctx.drawImage(M, mx * kx, (a - l.y0 + 1) * k, mw * kx, (b - a) * k, l.x0 - 1 + mx + o, a, mw, b - a); } ctx.globalAlpha = 1; }
    const near = beams.filter((q) => Math.hypot(q.x - l.cx, q.y - l.cy) < 14); if (!near.length) return;
    ctx.save(); ctx.clip(D.floor.path, 'evenodd'); ctx.clip(DK.shore(l).wet); for (const q of near) DL.cone(ctx, q, 7, 0.26, [0.72, 0.74, 1], 0.17); ctx.restore();
  },

  /* ---- each frame, standing among the robots and buildings, already sorted (the game draws the lower down the screen over the higher up). Not lit by light(): shaded with DL.lightAt.
     `f`: 1 as it is, less while a robot or a building of anyone's stands behind it, or the mouse is over it (dlFade): then its upper part is let through. ---- */

  /** A pillar: a round shaft of worn stone with a groove wound round it, going up out of the light. It is solid all the way: it blackens before it ends. */
  pillar(ctx, D, p, v, f) {
    const n = 'pillar-' + DK.which(p), w = 3.2 * (p.r / 0.62), l = DL.lightAt(p.x, p.y + 0.6), a = clamp((l[0] + l[1] + l[2]) / 3 - 0.38, 0, 1) * 1.2 + 0.55 * DK.at(p.x, p.y + 0.9) * v.dimmed + 0.36, ay = 4.8 / 5.8, cut = [0.62, 0.76]; // (3.2 x 5.8 tiles; its foot 4.8 down)
    if (f > 0.995 && v.px < 72) { DK.shaft(ctx, n, clamp(a, 0, 1), 0.8 * v.dimmed, p.x, p.y, w, ay); return; } // (nearer, its glow breathes)
    if (a < 0.97) DL.tall(ctx, DK.dimmed(n, '#5c5284'), p.x, p.y, w, 0.5, ay, f, cut); ctx.globalAlpha = clamp(a, 0, 1); DL.tall(ctx, DL.art(n), p.x, p.y, w, 0.5, ay, f, cut);
    if (DL.art(n + '-glow')) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.8 + 0.12 * Math.sin(v.p * 0.7 + p.x)) * v.dimmed; DL.tall(ctx, DL.art(n + '-glow'), p.x, p.y, w, 0.5, ay, f, cut); }
  },
  /** A floating mass of Crystal: it hangs c.h up the screen from its shadow at (c.x, c.y), over whatever is under it. */
  crystal(ctx, D, c, v, f) {
    const y = c.y - c.h * 1.12 + 0.07 * Math.sin(v.t * 0.7 + c.x), n = 'crystal-' + (c.r > 2.3 ? 1 : 2), g = Math.round(c.x * 3) & 1 ? -1 : 1;
    const one = v.px < 44 && f > 0.995 && DK.both(n, null, 0.6); ctx.translate(c.x, y); ctx.scale(g, 1); if (one) { DK.put(ctx, one, 0, 0, c.r * 2.3, 0.5, 1.20 / 2.3); return; }
    ctx.globalAlpha = 0.16 + 0.84 * f; DL.put(ctx, n, 0, 0, c.r * 2.3, 0.5, 1.20 / 2.3); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.6 + 0.1 * Math.sin(v.t * 0.9 + c.y)) * (0.3 + 0.7 * f); DL.put(ctx, n + '-glow', 0, 0, c.r * 2.3, 0.5, 1.20 / 2.3);
  },
  /** The mound, solid: on the ground D.mound, rising a few tiles up the screen. Nothing of what is in it shows, ever. */
  mound(ctx, D, m, v, f) {
    const w = m.w * MOUND_W, b = (0.84 + 0.16 * Math.max(0, Math.sin(v.p * 0.55)) ** 2) * (1 - 0.6 * v.hush), h = w * 1280 / 1640, y0 = m.cy - h * MOUND_AY, cut = [(m.y - 0.2 - y0) / h, (m.y + 1.6 - y0) / h];
    const one = v.px < 44 && v.hush < 0.01 && DK.both('mound', '#cbbbe6', 0.88); if (one) { DL.tall(ctx, one, m.cx, m.cy, w, 0.5, MOUND_AY, f, cut); return; }
    DL.tall(ctx, DK.dimmed('mound', '#cbbbe6'), m.cx, m.cy, w, 0.5, MOUND_AY, f, cut); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = b; DL.tall(ctx, DL.art('mound-glow'), m.cx, m.cy, w, 0.5, MOUND_AY, f, cut);
  },

  /** Last, over everything standing: spores adrift (with no Murmur, dust: more of it the more the roof is strained). */
  over(ctx, D, v) {
    if (v.px < 40) return; const w = v.x1 - v.x0, h = v.y1 - v.y0; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 46; k++) { const x = v.x0 + ((((DL.hash(k, 1, 60) * 97 + v.t * (0.05 + 0.08 * DL.hash(k, 2, 60)) - v.x0) % w) + w) % w), y = v.y0 + ((((DL.hash(k, 3, 60) * 89 - v.t * (0.04 + 0.07 * DL.hash(k, 4, 60)) - v.y0) % h) + h) % h), q = DK.at(x, y) * v.dimmed, a = q * (0.35 + 0.65 * DL.hash(k, 5, 60)) * (0.6 + 0.4 * Math.sin(v.t * 1.3 + k * 2)); if (a < 0.06) continue; const r = 0.05 + 0.06 * DL.hash(k, 6, 60); ctx.globalAlpha = a; ctx.drawImage(DK.spot, x - r, y - r, 2 * r, 2 * r); }
  },

  /** A spot where rock will fall (no Murmur: the strain on the roof): a ring on the floor closing in, its shadow growing, then the stone and its dust. left: seconds until it falls (below 0: since). */
  /** The ring where rock will fall: whole from the start, so it is seen in the dark; the brighter arc goes round as the time runs out. (Drawn under what stands there, then once more, fainter, over it: a drill hides none of it.) */
  ring(ctx, q, v, left, a) {
    const k = clamp(1 - left / 20, 0, 1), f = left < 5 ? 0.65 + 0.35 * Math.sin(v.t * 14) : 1, w = Math.max(0.09, 2.5 / v.px), c = left < 5 ? '255,96,60' : '255,178,84', arc = (r, a0, a1) => { ctx.beginPath(); ctx.arc(0, 0, r, a0, a1); };
    ctx.save(); ctx.globalAlpha = a; ctx.translate(q.x, q.y); ctx.scale(1, 0.62);
    if (a === 1) { arc(1.25, 0, 7); ctx.fillStyle = `rgba(${c},${0.13 * f})`; ctx.fill(); }
    ctx.lineWidth = w * 2.6; ctx.strokeStyle = 'rgba(16,6,2,0.55)'; arc(1.25, 0, 7); ctx.stroke();
    ctx.lineWidth = w; ctx.strokeStyle = `rgba(${c},${0.72 * f})`; arc(1.25, 0, 7); ctx.stroke();
    ctx.lineWidth = w * 1.7; ctx.strokeStyle = left < 5 ? `rgba(255,120,84,${f})` : 'rgba(255,214,140,1)'; arc(1.25, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * k); ctx.stroke(); ctx.restore();
  },
  falling(ctx, D, q, v, left) {
    const x = q.x, y = q.y;
    if (left > 0) {
      const k = clamp(1 - left / 20, 0, 1);
      ctx.drawImage(DL.soft('shade', []), x - 1.1 * k - 0.2, y - 0.6 * k - 0.1, 2.2 * k + 0.4, 1.2 * k + 0.2);
      this.ring(ctx, q, v, left, 1);
      const fall = left < 0.5 ? (0.5 - left) / 0.5 : 0; if (fall) DL.stone(ctx, x, y - (1 - fall * fall) * 9, 0.7);
      if (left > 0.5) for (let j = 0; j < 7; j++) { const s = (v.t * (1.1 + 0.4 * DL.hash(j, 1, 80)) + DL.hash(j, 2, 80)) % 1, a = (1 - s) * (0.25 + 0.6 * k); ctx.fillStyle = `rgba(206,190,226,${a})`; ctx.fillRect(x + (DL.hash(j, 3, 80) - 0.5) * 1.5, y - 3.2 + 3.2 * s, 0.04, 0.12); } // (grit trickling down)
      return;
    }
    const a = clamp(1 + left / 2.2, 0, 1), s = 1 - a; DL.stone(ctx, x, y, 0.7 * clamp(a * 3, 0, 1)); ctx.imageSmoothingEnabled = true;
    for (let j = 0; j < 9; j++) { const t = (j / 9) * 6.283 + DL.hash(q.x, j, 81), d = (0.3 + 1.7 * s ** 0.5) * (0.6 + 0.6 * DL.hash(q.y, j, 82)), r = 0.5 + 0.9 * s; ctx.globalAlpha = 0.5 * a; ctx.drawImage(DL.soft('dust', [[0, 'rgba(150,138,176,0.75)'], [0.5, 'rgba(120,108,150,0.35)'], [1, 'rgba(90,80,120,0)']]), x + Math.cos(t) * d - r, y + Math.sin(t) * d * 0.62 - r - s * 0.5, 2 * r, 2 * r); } ctx.globalAlpha = 1;
  },
};
/** The mound's picture is this many times as wide as its ground, and its middle this far down it. */
const MOUND_W = 16.4 / 8.4, MOUND_AY = 6.6 / 12.8;

/** The charge in the veins: runs of light going down each toward the mound, faster the more they are stirred. f(x, y, width, strength) for each point of them in view. In the silence only the way they come has any, running the other way: quick, toward you. (None in the air over a chasm: the root ends at one lip and goes on at the other. Nor inside the rock, where it has yet to come out of the wall.) */
DK.bare = (D, x, y) => { const c = D.at(x, y); return c !== 'x' && (c !== '#' || D.at(x, y + 1) !== '#' || D.at(x, y + 2) !== '#'); }; // (the far walls' faces stand in the rows above the floor: a root shows on those)
DK.pulses = (D, v, f, step = 1) => { // (step 2, 3: only every so many points, where spots so wide or so small run together anyway)
  DK.veins.forEach((q, n) => {
    if (q.x1 < v.x0 - 2 || q.x0 > v.x1 + 2 || q.y1 < v.y0 - 2 || q.y0 > v.y1 + 2) return; const hot = v.hush > 0.5 && n === v.root, dim = hot ? 1 : 1 - v.hush; if (dim < 0.02) return; const gap = hot ? 3.2 : q.main ? 9.5 : 7, at = (hot ? v.t * 7 : v.p * 1.5) + DL.hash(n, 4, 70) * gap;
    for (let s = at % gap; s < q.L + 2.4; s += gap) for (let j = 0; j < 9; j += step) { const d = s - j * 0.26, i = Math.round(d / 0.12), p = q.p[i]; if (p && p[0] > v.x0 - 1 && p[0] < v.x1 + 1 && p[1] > v.y0 - 1 && p[1] < v.y1 + 1 && DK.bare(D, Math.floor(p[0]), Math.floor(p[1]))) f(p[0], p[1], p[2], dim * (1 - j / 9) ** 1.5 * (q.main || hot ? 1 : 0.6) * clamp(d * 1.2, 0, 1) * (q.main ? clamp((q.L - d) / 2.5, 0.25, 1) : 1)); }
  });
};
/** The mound's outermost roots, in view: each f({ p: [[x, y, width], ...], its box }). They lie over the floor and stir, slowly, one now and another then; more when the Bloom is stirred. */
DK.tendrils = (D, v, f) => {
  const m = D.mound; if (v.px < 22 || v.x1 < m.x - 5 || v.x0 > m.x + m.w + 5 || v.y1 < m.y - 5 || v.y0 > m.y + m.h + 5) return;
  if (v.tn) { for (const q of v.tn) f(q); return; }
  const N = 13; v.tn = []; // (they come out from under the mound: it is drawn over where they start)
  for (let k = 0; k < N; k++) {
    const h = (c) => DL.hash(k, c, 95), a = 0.12 + (k + 0.6 * h(1)) * (6.2832 / N), sa = Math.sin(a); if (sa < -0.35) continue; // (behind it none would show)
    const L = 2.3 + 1.7 * h(2), slow = 0.35 + 0.3 * h(3), now = Math.max(0, Math.sin(v.p * slow + h(4) * 6.28)) ** 2, p = []; let x = m.cx + Math.cos(a) * m.w * 0.47, y = m.cy + 0.1 + sa * m.h * 0.46, t = Math.atan2(sa * 0.8, Math.cos(a)), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let j = 0; j <= 22; j++) { const u = j / 22, w = (0.34 + 0.2 * h(5)) * (1 - u) ** 0.75 + 0.03; p.push([x, y, w * (1 + 0.12 * Math.sin(u * 23 + k))]); x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); y0 = Math.min(y0, y - w); y1 = Math.max(y1, y + w);
      t += ((h(6) - 0.5) * 0.10 + 0.17 * Math.sin(u * 5.2 + h(7) * 6.28) + (0.05 + 0.10 * now) * u * Math.sin(v.p * slow * 1.9 - u * 4.2 + h(8) * 6.28)); x += Math.cos(t) * L / 22; y += Math.sin(t) * L / 22 * 0.86; }
    const q = { p, x0, y0, x1, y1, n: k, up: Math.cos(a) < 0 ? -1 : 1 }; v.tn.push(q); f(q);
  }
};
/** A straight length of root for them: fibres along it, round, lit from above; and under it (the lower half of the picture) its soft shadow. Made once. */
DK.strip = () => {
  if (DK.stripC) return DK.stripC; const w = 256, h = 64, C = DK.canvas(w, h * 2), c = C.getContext('2d'), I = c.createImageData(w, h * 2), d = I.data, n = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, r) => hash2(((p % 32) + 32) % 32, r, 9300 + s); return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = (y + 0.5) / h * 2 - 1, u = x / 8, tw = v + 0.22 * (n(u * 0.5, 0, 1) - 0.5), fib = 0.6 * n(u * 0.5, tw * 7 + 20, 2) + 0.4 * n(u, tw * 15 + 40, 3), up = Math.sqrt(Math.max(0, 1 - v * v)), lit = clamp(0.30 + 0.62 * (0.62 * up - 0.60 * v), 0.05, 1) * (0.55 + 0.75 * fib) + Math.max(0, 0.32 * (1 - Math.abs(v + 0.42) * 3.2)) * fib, e = clamp((1 - Math.abs(v)) * h / 2 / 1.6, 0, 1), i = (y * w + x) * 4;
    d[i] = Math.min(255, 158 * lit); d[i + 1] = Math.min(255, 134 * lit); d[i + 2] = Math.min(255, 186 * lit); d[i + 3] = 255 * e;
    const o = i + h * w * 4; d[o] = 2; d[o + 1] = 1; d[o + 2] = 6; d[o + 3] = 205 * Math.max(0, 1 - Math.abs(v)) ** 1.1;
  }
  c.putImageData(I, 0, 0); return (DK.stripC = C);
};
/** What lake l mirrors: the Crystal that hangs over it, upside down, and only where there is water. Drawn once. l.lit: the rows of tiles with anything in them. */
DK.mirror = (D, l) => {
  if (l.mir) return l.mir; if (!DL.art('crystal-1') || !DL.art('crystal-2')) return null; const k = 44, w = l.x1 - l.x0 + 2, h = l.y1 - l.y0 + 2, C = DK.canvas(w * k, h * k), c = C.getContext('2d'); c.setTransform(k, 0, 0, k, (1 - l.x0) * k, (1 - l.y0) * k); c.fillStyle = '#000'; c.fillRect(l.x0 - 1, l.y0 - 1, w, h); // (it is added to the water, so black is nothing)
  l.lit = new Uint8Array(h + 2); l.mx = null; // (the rows, and from where to where across, with anything in them)
  c.clip(D.floor.path, 'evenodd'); c.clip(DK.shore(l).wet); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  for (const q of D.crystals) if (q.x > l.x0 && q.x < l.x1 && q.y > l.y0 - 1 && q.y < l.y1 + 1) { const n = 'crystal-' + (q.r > 2.3 ? 1 : 2), i = DL.art(n), g = DL.art(n + '-glow'), z = q.r * 2.3, y = q.y + q.h * 0.94; l.mx = [Math.min(l.mx ? l.mx[0] : 1e9, q.x - z / 2 - 0.1), Math.max(l.mx ? l.mx[1] : -1e9, q.x + z / 2 + 0.1)]; for (let j = Math.max(0, Math.floor(y - z * 0.6 - l.y0)); j <= Math.min(h, y + z * 0.6 - l.y0 + 1); j++) l.lit[j] = 1; c.save(); c.translate(q.x, y); c.scale(Math.round(q.x * 3) & 1 ? -1 : 1, -0.92); c.globalAlpha = 0.5; c.drawImage(i, -z / 2, -z * (1.20 / 2.3), z, z); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.6; if (g) c.drawImage(g, -z / 2, -z * (1.20 / 2.3), z, z); c.restore(); }
  return (l.mir = C);
};

/* ================================================================ the frame round it ================ */

/** Helpers for the look, and what one frame has to say to it. */
const DL = {
  D: null, lamps: [], beams: [], V: null, p: 0, hush: 0, cover: [],
  art(n) { const a = ART['cave-deep-' + n]; return a ? a.img : null; },
  hash(a, b, c) { return hash2(Math.round(a * 97), Math.round(b * 89), 7001 + (c || 0) * 13); },
  noise(x, y, seed) { return fbm(x, y, 7100 + (seed || 0), 3); },
  rgb(c, m) { return `rgb(${c.map((q) => Math.round(clamp(q * (m || 1), 0, 1) * 255)).join(',')})`; },
  /** The grid's tile under layout point (x, y). */
  t(D, x, y) { return (Math.floor(y) + D.y0) * S.W + Math.floor(x) + D.x0; },
  /** A seamless picture laid over the view, one copy per n x n tiles (4 by default). */
  tile(ctx, img, v, n) {
    const s = n || 4;
    for (let y = Math.floor(v.y0 / s) * s; y < v.y1; y += s) for (let x = Math.floor(v.x0 / s) * s; x < v.x1; x += s) {
      // (only the part of each copy that shows, in whole pixels, so the pieces the ground is painted in meet)
      const a = Math.max(x, v.x0), b = Math.max(y, v.y0), c = Math.min(x + s, v.x1), d = Math.min(y + s, v.y1), k = img.width / s, q = img.height / s;
      ctx.drawImage(img, (a - x) * k, (b - y) * q, (c - a) * k, (d - b) * q, a, b, c - a, d - b);
    }
  },
  /** The picture `name` of art/deep, w tiles wide, the point (ax, ay) of it (fractions of its size, the middle if left out) on (x, y). */
  put(ctx, name, x, y, w, ax, ay) { DK.put(ctx, DL.art(name), x, y, w, ax ?? 0.5, ay ?? 0.5); },
  /** Picture i as put() does, but its part above `cut` (from cut[0] to cut[1] of its height, softly) only as strong as f. */
  tall(ctx, i, x, y, w, ax, ay, f, cut) {
    if (!i) return; if (f > 0.995) { DK.put(ctx, i, x, y, w, ax, ay); return; }
    const T = DL.halves || (DL.halves = new Map()); let h = T.get(i);
    if (!h) { h = [0, 1].map((top) => { const c = DK.canvas(i.width, i.height), q = c.getContext('2d'), g = q.createLinearGradient(0, cut[0] * i.height, 0, cut[1] * i.height); g.addColorStop(0, `rgba(0,0,0,${top})`); g.addColorStop(1, `rgba(0,0,0,${1 - top})`); q.fillStyle = g; q.fillRect(0, 0, c.width, c.height); q.globalCompositeOperation = 'source-in'; q.drawImage(i, 0, 0); return c; }); T.set(i, h); }
    const a = ctx.globalAlpha; DK.put(ctx, h[0], x, y, w, ax, ay); ctx.globalAlpha = a * (0.2 + 0.8 * f); DK.put(ctx, h[1], x, y, w, ax, ay); ctx.globalAlpha = a;
  },
  /** A round soft spot, its colours from the middle out: made once. */
  soft(name, stops) {
    const T = DL.spots || (DL.spots = {}); if (T[name]) return T[name]; if (!stops.length) stops = [[0, 'rgba(4,1,13,0.93)'], [0.35, 'rgba(4,1,13,0.84)'], [0.62, 'rgba(4,1,13,0.5)'], [0.82, 'rgba(4,1,13,0.17)'], [1, 'rgba(4,1,13,0)']];
    const c = T[name] = DK.canvas(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [f, k] of stops) g.addColorStop(f, k); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
  },
  /** The dark toward the screen's edges. */
  edge(w, h) { const o = DL.eg; if (o && o.width === w && o.height === h) return o; const c = o || (DL.eg = DK.canvas(1, 1)); c.width = w; c.height = h; const x = c.getContext('2d'), g = x.createRadialGradient(1, 1, 0.62, 1, 1, 1.2); g.addColorStop(0, 'rgba(3,1,8,0)'); g.addColorStop(1, 'rgba(3,1,8,0.42)'); x.scale(w / 2, h / 2); x.fillStyle = g; x.fillRect(0, 0, 2, 2); return c; }, // (as big as what it is laid over, so it is laid down as it is)
  /** Fallen stone at (x, y), r tiles across: a few broken blocks. */
  stone(ctx, x, y, r) {
    if (r < 0.05) return; const i = DL.art('rock');
    for (let j = 0; j < 4; j++) { const s = r * (j ? 0.34 : 0.55), X = x + (j ? Math.cos(j * 2.2) * r * 0.62 : 0), Y = y + (j ? Math.sin(j * 2.2) * r * 0.36 : -0.1 * r), p = new Path2D(); for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283 + j, d = s * (0.75 + 0.4 * DL.hash(j, k, 83)); k ? p.lineTo(X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.8) : p.moveTo(X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.8); } p.closePath();
      ctx.save(); ctx.translate(0.04, 0.09); ctx.fillStyle = 'rgba(2,1,6,0.6)'; ctx.fill(p); ctx.restore(); ctx.save(); ctx.fillStyle = '#5a5468'; ctx.fill(p); ctx.clip(p); if (i) { ctx.globalAlpha = 0.8; ctx.drawImage(i, 40 * j, 60, 120, 120, X - s, Y - s, 2 * s, 2 * s); ctx.globalAlpha = 1; } ctx.fillStyle = 'rgba(3,1,8,0.45)'; ctx.beginPath(); ctx.rect(X - s, Y + s * 0.15, 2 * s, s); ctx.fill(); ctx.restore(); ctx.strokeStyle = 'rgba(190,176,226,0.4)'; ctx.lineWidth = 0.025; ctx.stroke(p); }
  },
  /** One of the raised middle's two worn edges. */
  step(D, k) {
    const T = D.steps || (D.steps = []); if (T[k]) return T[k]; const m = D.mound, s = 1.0 - k * 0.25;
    return (T[k] = ugPathOf(D.rise.pts.map((q) => q.map((p) => { const x = m.cx + (p[0] - m.cx) * s, y = m.cy + (p[1] - m.cy) * s, n = (fbm(x * 0.5 + k * 9, y * 0.5, 8600, 4) - 0.5) * 2.6, a = Math.atan2(p[1] - m.cy, p[0] - m.cx); return [x + Math.cos(a) * n, y + Math.sin(a) * n]; }))));
  },
  /** A vein as one tapering shape, `m` times its width, moved dy down. */
  vein(ctx, q, v, colour, m, dy) {
    if (q.x1 < v.x0 - 1 || q.x0 > v.x1 + 1 || q.y1 < v.y0 - 1 || q.y0 > v.y1 + 1) return;
    const P = q.p, n = P.length, side = (s) => (k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (P[k][2] * m * s) / 2; return [P[k][0] - ((b[1] - a[1]) / l) * w, P[k][1] + ((b[0] - a[0]) / l) * w + dy]; }, L = side(-1), R2 = side(1);
    ctx.fillStyle = colour; ctx.beginPath(); for (let k = 0; k < n; k++) { const p = L(k); if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } for (let k = n - 1; k >= 0; k--) { const p = R2(k); ctx.lineTo(p[0], p[1]); } ctx.closePath(); ctx.fill();
  },
  /** Light layer: one lamp, as far as the walls and pillars let it. */
  pool(b, l) {
    const D = DL.D, p = ugVisible(l.x + D.x0, l.y + D.y0, l.r, l.s ? 72 : 32, l.s), g = b.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r), c = (m) => `rgba(${l.c.map((q) => Math.round(q * 255)).join(',')},${l.k * m})`;
    g.addColorStop(0, c(1)); g.addColorStop(0.35, c(0.8)); g.addColorStop(0.7, c(0.32)); g.addColorStop(1, c(0));
    b.fillStyle = g; b.beginPath(); b.moveTo(p[0] - D.x0, p[1] - D.y0); for (let q = 2; q < p.length; q += 2) b.lineTo(p[q] - D.x0, p[q + 1] - D.y0); b.closePath(); b.fill();
  },
  /** A headlight's beam as a picture, pointing right, soft on every side: made once for each kind. */
  beamOf(len, half, c, k) {
    const T = DL.bm || (DL.bm = {}), K = [len, half, c, k].join(); if (T[K]) return T[K]; const w = 224, t = Math.tan(half), h = Math.ceil(w * t * 2), C = DK.canvas(w, h), x = C.getContext('2d'), I = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = (i + 0.5) / w, Y = ((j + 0.5) / h - 0.5) * 2 * t, d = Math.hypot(X, Y), a = Math.abs(Math.atan2(Y, X)) / half, u = clamp(1 - a, 0, 1), o = (j * w + i) * 4; I.data[o] = c[0] * 255; I.data[o + 1] = c[1] * 255; I.data[o + 2] = c[2] * 255; I.data[o + 3] = 255 * Math.min(1, k * 1.45 * u * u * (3 - 2 * u) * Math.max(0, 1 - d) ** 1.35); }
    x.putImageData(I, 0, 0); return (T[K] = C);
  },
  /** Light layer: a robot's headlights, `len` tiles long and `half` radians either side, as far as the walls let them. */
  cone(b, q, len, half, c, k) {
    const D = DL.D, W = S.W, n = 18, rock = (a, e) => { const t = ((e + D.y0) | 0) * W + ((a + D.x0) | 0); return S.cave[t] !== 1 || S.terrain[t] === T_ROCK; }, x = q.x + Math.cos(q.a) * 0.22, y = q.y + Math.sin(q.a) * 0.22;
    b.save(); b.beginPath(); b.moveTo(x, y);
    for (let i = 0; i <= n; i++) { const a = q.a + (i / n - 0.5) * 2.1 * half; let d = 0.2; while (d < len && !rock(x + Math.cos(a) * d, y + Math.sin(a) * d)) d += 0.12; d = Math.min(len, d + 0.2); b.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    b.closePath(); b.clip(); b.translate(x, y); b.rotate(q.a); const B = DL.beamOf(len, half, c, k), h = len * Math.tan(half); b.imageSmoothingEnabled = true; b.imageSmoothingQuality = 'low'; b.drawImage(B, 0, -h, len, 2 * h); b.restore();
  },
  /** How lit point (x, y) of the floor is, [r, g, b], 0 to 1: for shading what stands there. */
  lightAt(x, y) {
    const c = UG_LOOKS.deep.amb.slice();
    for (const l of DL.lamps) { const d = Math.hypot(l.x - x, l.y - y) / l.r; if (d < 1) { const m = l.k * (1 - d) ** 1.3; for (let q = 0; q < 3; q++) c[q] = 1 - (1 - c[q]) * (1 - l.c[q] * m); } }
    return c;
  },
};

/* ------------------------------------------------------------------ the cavern, and whether it shows */

/**
 * The game has a deep cavern: layout `o` (ucLay) with its corner on tile (x0, y0) of the grid, cave c of S.ug.c. Called by dlFrame once S.uc.open is set
 * (js/deep.js); everything about how it looks is worked out from `o` a little at a time from then on (dlWork), so it is ready when the player looks.
 */
function dlSet(o, x0, y0, c) {
  const box = (p) => ({ x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])) });
  DL.D = { ...o, of: S.ug, c, x0, y0, at: (x, y) => (o.rows[y] && o.rows[y][x]) || '#', veins: o.veins.map((q) => ({ ...q, ...box(q.p) })), pillars: o.pillars.map((p) => ({ ...p })), crystals: o.crystals.map((p) => ({ ...p })), mound: { ...o.mound }, fields: o.fields || [], floor: null };
  DK.of = null; DL.hush = 0; DL.V = null; DL.rocks = [];
  dpReset(); DP.job = null; DL.veil = null;
}
/** The cavern's outlines: its floor, the raised middle, every lake and chasm. */
function* dlShape(D) {
  const own = (loops) => { const pts = loops.map((l) => l.map((p) => [p[0] - D.x0, p[1] - D.y0])); return { pts, path: ugPathOf(pts) }; };
  D.rise = { pts: [D.rise.pts ? D.rise.pts[0] : D.rise], path: null };
  const each = (f) => { for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) f(x, y, D.at(x, y)); }, W = S.W, idx = (x, y) => (y + D.y0) * W + x + D.x0;
  const all = new Set(); each((x, y, k) => { if (k !== '#') all.add(idx(x, y)); });
  yield; const floor = own(ugTrace(all, W, 0.26)); yield;
  const groups = function* (k) {
    const seen = new Set(), sets = [], out = [];
    each((x, y, q) => {
      if (q !== k || seen.has(idx(x, y))) return;
      const l = [[x, y]]; seen.add(idx(x, y));
      for (let h = 0; h < l.length; h++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = l[h][0] + a, j = l[h][1] + b; if (D.at(i, j) === k && !seen.has(idx(i, j))) { seen.add(idx(i, j)); l.push([i, j]); } }
      sets.push(l);
    });
    for (const l of sets) {
      const set = new Set(); for (const [i, j] of l) { set.add(idx(i, j)); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (D.at(i + a, j + b) === '#') set.add(idx(i + a, j + b)); } // (it runs on under the rock)
      const xs = l.map((t) => t[0]), ys = l.map((t) => t[1]), s = own(ugTrace(set, W, 0.2));
      out.push({ ...s, tiles: l, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs) + 1, y1: Math.max(...ys) + 1, cx: xs.reduce((a, b) => a + b, 0) / xs.length + 0.5, cy: ys.reduce((a, b) => a + b, 0) / ys.length + 0.5 });
      yield;
    }
    return out.sort((a, b) => b.tiles.length - a.tiles.length);
  };
  D.lakes = yield* groups('~'); D.chasms = (yield* groups('x')).filter((q) => q.tiles.length > 2);
  D.dry = new Path2D(); D.dry.rect(-99, -99, D.w + 198, D.h + 198); for (const q of [...D.lakes, ...D.chasms]) D.dry.addPath(q.path); // (evenodd: all but the lakes and chasms)
  D.floor = floor;
}

/** The first row of the grid that is the cavern's: the rows under the caves' own (0 if there are none). */
function dlTop() { return S && S.ug && S.ug.rows > S.ug.k + S.H ? S.ug.k + S.H : 0; }
/** Is there a cavern, open, that this player knows (or watches)? */
function dlKnown() { return !!(S && S.ug && S.uc && S.uc.open && DL.D && DL.D.of === S.ug && DL.D.c && ugView(DL.D.c) >= 2); }
/** Is nothing but the deep cavern's rows on the screen (whatever the caves would draw is under them)? */
function dlAll(oy, z) { return dlTop() > 0 && oy + dlTop() * z <= 0; }
/** Is it to be drawn: known, and the view below ground? */
function dlOn() { return !!(R.ug && dlKnown()); }
/** Is the view over the cavern (not over the caves above it)? */
function dlAt() { return dlOn() && R.cam.y >= dlTop(); }
/** Clip ctx (in tiles) so that nothing is drawn on the black round the cavern, nor on its pillars: the caves above it as they were, the cavern to its floor. */
function dlClip(ctx) {
  const q = ugShapes().list.find((s) => s.c.deep); if (!q) return;
  if (!DL.clip || DL.clip.of !== q.path) { const p = new Path2D(); p.rect(-60, -60, S.W + 120, dlTop() + 60); p.addPath(q.path); DL.clip = { of: q.path, p }; }
  ctx.clip(DL.clip.p, 'evenodd');
}
/**
 * The view turns to the surface or back (ugFlip) while it is over the cavern, which lies under no spot of the surface: up to the ground over the way in, and
 * down again to where it was, unless the player has looked elsewhere since. True: the camera is set.
 */
function dlFlip(down) {
  if (!down && dlAt()) { const T = dlWays()[0], a = T ? dlEnds(T).a : -1; if (a < 0) return false; DL.back = { of: S.ug, x: R.cam.x, y: R.cam.y, ax: (a % S.W) + 0.5, ay: ((a / S.W) | 0) - S.ug.k + 0.5 }; R.cam.x = DL.back.ax; R.cam.y = DL.back.ay; return true; }
  const B = DL.back; DL.back = null;
  if (down && B && B.of === S.ug && dlKnown() && dist2(R.cam.x, R.cam.y, B.ax, B.ay) < 9) { R.cam.x = B.x; R.cam.y = B.y; return true; }
  return false;
}
/** ... and it has turned (ugFlip): what "still where it was" is measured from is where the view came to stand, for far out it cannot stand right over the way in. */
function dlFlipped() { const B = DL.back; if (B && !R.ug) { B.ax = R.cam.x; B.ay = R.cam.y; } }
/** The ways down to it (each colony may dig one): your own colony's cave first. */
function dlWays() { return (S.tunnels || []).filter((T) => T.deep && ugKnownAt(dlEnds(T).a % S.W, (dlEnds(T).a / S.W) | 0)).sort((a, b) => (b.by === ME ? 1 : 0) - (a.by === ME ? 1 : 0)); }
/** Does the view show anything of the cavern's rows? */
function dlSees(v1) { return dlOn() && v1.y > dlTop(); }

/**
 * Once a frame, before anything is drawn (render): the grid may have grown in mid-game (a dig broke through: whatever is kept to its size is made
 * anew), the cavern may have just come to be, and a few milliseconds go into painting what isn't painted yet.
 */
function dlFrame(dt) {
  if (!S || !S.ug) return;
  if (R.ugRows !== S.ug.rows || R.ugRowsOf !== S.ug) { if (R.ugRowsOf === S.ug) dlGrew(); R.ugRows = S.ug.rows; R.ugRowsOf = S.ug; }
  if (!S.uc) return;
  const now = clamp(dt || 0, 0, 0.25), slow = clamp(now * 1000 * 0.2, 0, 40); // (a device with few frames a second does more in each: a fifth of its time at most)
  if (DP.askS !== S.ug) { DP.askS = S.ug; DP.askedAt = 0; ensureCaveArt(); } // (someone has heard it: its art is on its way)
  dlLaid();
  // (a dig of yours past halfway: its outlines and its light are worked out already, a little a frame, so it is ready when you break through)
  if (!S.uc.open && S.uc.digs && S.uc.digs.some((q) => q.o === ME && q.w > ucDigSecs() / 2)) { if (!DL.D || DL.D.of !== S.ug || DL.D.y0 !== S.uc.y0) { const o = ucLay(); if (o) dlSet(o, S.uc.x0, S.uc.y0, null); } dlWork(Math.max(R.ug ? 2.5 : 1.5, slow / 3)); return; }
  if (S.uc.open && DL.D && DL.D.of === S.ug && !DL.D.c) DL.D.c = ucCave();
  if (!dlKnown()) return;
  // how stirred it is: the light in the roots breathes and runs faster; and goes out, but for one, in the silence before they come
  const stir = clamp((S.uc.stir || 0) / 100, 0, 1), off = !wildOn(), d = now, quiet = !off && (S.uc.ph === 'hush' || S.uc.ph === 'wake') ? 1 : 0;
  DL.p += d * (1 + 2.6 * stir ** 1.6); DL.hush += (quiet - DL.hush) * (1 - Math.exp(-d * (quiet ? 1.6 : 0.5))); if (Math.abs(quiet - DL.hush) < 0.004) DL.hush = quiet;
  if (quiet && S.uc.root >= 0) DL.root = S.uc.root;
  // rocks about to fall: remembered until their dust has settled, whatever the game does with them
  DL.rocks = (DL.rocks || []).filter((q) => S.time < q.at + 2.3 && S.time > q.at - 60);
  for (const q of S.uc.rocks || []) if (!DL.rocks.some((r) => r.x === q.x && r.y === q.y && r.at === q.at)) DL.rocks.push({ x: q.x, y: q.y, at: q.at });
  const Q = DL.veil; if (dlAt() && !(Q && Q.of === DL.D && Q.k > 0)) { dlWork(Math.max(24, slow * 2)); return; } // (dark until it is ready: nothing else to look at)
  dlWork(R.ug ? Math.max(HD_BAKE_MS, slow) : Math.max(2.5, slow / 3));
}
/** Its plan is at hand once it is open (for a click that comes before the first frame has been drawn, too: ucxGo). */
function dlLaid() { if (S.uc && S.uc.open && !(DL.D && DL.D.of === S.ug && DL.D.x0 === S.uc.x0 && DL.D.y0 === S.uc.y0)) { const o = ucLay(), c = ucCave(); if (o && c) dlSet(o, S.uc.x0, S.uc.y0, c); } }
/** The grid has more rows than a moment ago: everything the screen keeps to its size is made again. */
function dlGrew() {
  if (R.terr && R.terr.height !== mapRows()) { R.terr.width = S.W; R.terr.height = mapRows(); R.terrVer = -1; }
  R.ugL = null; R.ugS = null; R.linkN = R.linkL = R.linkLd = R.linkR = null; R.roadable = null; R.overlay = null;
  if (typeof MM !== 'undefined' && MM) { MM.dirty = true; MM.overAt = -1e9; }
  if (typeof RHL !== 'undefined') RHL.data = null;
  if (typeof ensureCaveArt === 'function') ensureCaveArt();
}

/* ------------------------------------------------------------------ the ground, painted a piece at a time */

/*
 * The cavern's ground is painted in pieces of 8 x 8 tiles at the sharpness the view needs (32, 48, 64 or 128 pixels a tile), each by dlPaint: a list of
 * small steps, a few milliseconds' worth a frame (dlWork). What the view shows comes first, nearest the middle; then, whenever there is time, the whole
 * cavern at the coarsest, so it is there however far out the player looks. The first time you look in, all of the view stays dark until every piece in it
 * is ready, then the light comes up on it at once (dlShow, dlVeil); and while your own dig is past halfway, the pieces round your way in are painted ahead
 * (dpAhead), so that is a matter of a moment. A piece shows once it is finished (it fades in over what was there: another
 * sharpness, or the dark). A tile that changes (a road laid, a deposit mined out) is painted again on a sheet of its own and laid over.
 */
const DP = { all: new Map(), fix: new Map(), job: null, frame: 0, plain: null, want: [], arts: 0 };
const DP_LEVELS = [32, 48, 64, 128], DP_SPARE = 9e6; // (pixels of pieces out of view that are kept, besides the coarsest)
function dpReset() { for (const q of DP.all.values()) q.c.width = 0; DP.all.clear(); DP.fix.clear(); DP.want = []; if (DP.job && !DP.job.make) DP.job = null; }
function dpLevel(z) { const px = z * R.dpr, hd = gfx().hd; return px <= 36 ? 32 : px <= 54 ? 48 : px <= Math.max(72, hd[1]) ? 64 : 128; }
const dpKey = (lv, a, b) => (lv * 512 + b) * 512 + a;
/** Piece (a, b) in tiles of the grid: { i0, j0, i1, j1 }. They go a piece past its sides and its end: the cavern may come close to those, and its rock darkens on beyond. */
function dpBox(a, b) { const n = HD_CHUNK, i = (a - 1) * n, j = S.ug.k + S.H + b * n; return { i0: i, j0: j, i1: i + n, j1: j + n }; }
/** How many pieces across and down. */
function dpSize() { return [Math.ceil(S.W / HD_CHUNK) + 2, Math.ceil((DL.D.y0 + DL.D.h - S.ug.k - S.H) / HD_CHUNK) + 1]; } // (as many before the dig is through as after)
/** Does piece (a, b) lie wholly far inside the rock (black, nothing to paint)? */
function dpFar(a, b) { const D = DL.D, q = dpBox(a, b), T = D.far || (D.far = new Map()), k = b * 512 + a; let v = T.get(k); if (v === undefined) { v = true; for (let y = q.j0 - 5; y < q.j1 + 5 && v; y++) for (let x = q.i0 - 5; x < q.i1 + 5; x++) if (D.at(x - D.x0, y - D.y0) !== '#') { v = false; break; } T.set(k, v); } return v; }

/** The next thing to do: null when all is done. */
function dpNext() {
  const D = DL.D; if (!D) return null;
  if (!DK.ready(D)) return { make: 1, g: (function* () { if (!D.floor) yield* dlShape(D); yield* DK.make(D); })() };
  // the art: painted once it is all in (or has had ten seconds, if some of it never comes), and again if more comes later
  const keys = DP.keys || (DP.keys = Object.keys(ART_MANIFEST).filter((k) => k.startsWith('cave-deep-') && !/glow$|crystal/.test(k))), n = keys.reduce((s, k) => s + (ART[k] ? 1 : 0), 0);
  if (n < keys.length && !(DP.askedAt && performance.now() - DP.askedAt > 10000)) { DP.askedAt = DP.askedAt || performance.now(); return null; }
  if (n !== DP.arts) { DP.arts = n; dpReset(); DL.veil = null; DL.halves = null; DK.dims = null; DK.lits = null; DK.wl = null; for (const l of D.lakes) l.mir = null; }
  if (!S.uc || !S.uc.open || !D.c) return S.uc ? dpAhead(D) : null; // (its rows aren't in the grid yet)
  for (const seen of [true, false]) for (const [k, f] of DP.fix) { const p = DP.all.get(f.k); if (p && seen && p.used < DP.frame - 1) continue; DP.fix.delete(k); if (p) return dpTouch(p, f.i, f.j); } // (what is in view first)
  for (const w of DP.want) if (dpDue(w.lv, w.a, w.b)) return dpPiece(w.lv, w.a, w.b);
  const [nx, ny] = dpSize(); for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) if (!dpFar(a, b) && dpDue(32, a, b)) return dpPiece(32, a, b);
  return null;
}
/** Is piece (a, b) still to be painted: not there, or painted before its deposits and roads could be (dpAhead)? */
function dpDue(lv, a, b) { const p = DP.all.get(dpKey(lv, a, b)); return !p || dpBare(p); }
/** Was piece p painted without the deposits, roads and track on it? */
function dpBare(p) {
  if (p.dep || !DL.D.c || ugView(DL.D.c) < 3) return false;
  for (let j = Math.max(0, p.j0 - 1); j <= Math.min(S.ug.rows - 1, p.j1); j++) for (let i = Math.max(0, p.i0 - 1); i <= Math.min(S.W - 1, p.i1); i++) { const t = j * S.W + i; if (S.res[t] || S.road[t] || (S.rail && S.rail[t])) return true; }
  p.dep = true; return false;
}
/** Before your dig is through: the pieces of the view you will come out into, at the sharpness you look with, then all of it at the coarsest. */
function dpAhead(D) {
  const L = Math.max(0, ucColonies().findIndex((P) => P.id === ME)), N = D.necks[L % D.necks.length], [x, y] = dlInward(D.x0 + N.x + 0.5, D.y0 + N.y + 0.5), [nx, ny] = dpSize(), u = R.w / R.cam.z / 2, v = R.h / R.cam.z / 2, lv = dpLevel(R.cam.z);
  for (const l of [lv, 32]) {
    let best = null, bd = Infinity;
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const q = dpBox(a, b), d = Math.hypot((q.i0 + q.i1) / 2 - x, (q.j0 + q.j1) / 2 - y); if (d < bd && (l === 32 || (q.i1 > x - u && q.i0 < x + u && q.j1 > y - v && q.j0 < y + v)) && !dpFar(a, b) && !DP.all.has(dpKey(l, a, b))) { bd = d; best = [a, b]; } }
    if (best) return dpPiece(l, best[0], best[1]);
  }
  return null;
}
/** Where to look from tile place (x, y) by a way in: a quarter of the view in from the cavern's edge, or half of what shows is rock. */
function dlInward(x, y) { const m = DL.D.mound, u = (R.w / R.cam.z) * 0.26, v = (R.h / R.cam.z) * 0.22; return [x + clamp(DL.D.x0 + m.cx - x, -u, u), y + clamp(DL.D.y0 + m.cy - y, -v, v)]; }
function dpPiece(lv, a, b) {
  const q = dpBox(a, b), c = DK.canvas((q.i1 - q.i0) * lv, (q.j1 - q.j0) * lv), ctx = c.getContext('2d', { alpha: false }); ctx.fillStyle = UG_LOOKS.deep.off; ctx.fillRect(0, 0, c.width, c.height); // (nothing shows through it: quicker to lay down)
  const k = dpKey(lv, a, b), old = DP.all.get(k), dep = !!DL.D.c && ugView(DL.D.c) >= 3;
  return { g: dlPaint(ctx, lv, q.i0, q.j0, q.i1, q.j1, q.i0, q.j0), done() { if (old) old.c.width = 0; DP.all.set(k, { c, ctx, lv, a, b, ...q, dep, used: DP.frame, seen: R.time, born: old ? old.born : R.time }); } };
}
/** Tile (i, j) of piece p, and the ones round it, painted again. */
function dpTouch(p, i, j) {
  const i0 = Math.max(p.i0, i - 1), j0 = Math.max(p.j0, j - 1), i1 = Math.min(p.i1, i + 2), j1 = Math.min(p.j1, j + 2), c = DK.canvas((i1 - i0) * p.lv, (j1 - j0) * p.lv), ctx = c.getContext('2d');
  return { g: dlPaint(ctx, p.lv, i0, j0, i1, j1, i0, j0), done() { p.ctx.setTransform(1, 0, 0, 1, 0, 0); p.ctx.clearRect((i0 - p.i0) * p.lv, (j0 - p.j0) * p.lv, c.width, c.height); p.ctx.drawImage(c, (i0 - p.i0) * p.lv, (j0 - p.j0) * p.lv); c.width = 0; } };
}
/** A few milliseconds of whatever is still to be painted. */
function dlWork(ms) {
  const end = performance.now() + ms;
  do {
    if (!DP.job && !(DP.job = dpNext())) return;
    const J = DP.job; let r; try { r = J.g.next(); } catch (e) { DP.job = null; DP.bad = (DP.bad || 0) + 1; if (DP.bad < 4) console.error(e); if (DP.bad > 40) DL.D.floor = null; return; }
    if (r.done) { if (DP.job === J) DP.job = null; if (J.done) J.done(); }
  } while (performance.now() < end);
}
/** Tile (i, j) below ground has changed (ugRepaint). */
function dlRepaint(i, j) {
  if (!DL.D || DL.D.of !== S.ug || j < dlTop() - 1 || !dlTop()) return;
  for (const [k, p] of DP.all) {
    if (i < p.i0 - 1 || i > p.i1 || j < p.j0 - 1 || j > p.j1) continue;
    if (p.used >= DP.frame - 1 || p.lv === 32) DP.fix.set(k * 4096 * 4096 + j * 4096 + i, { k, i, j }); else { p.c.width = 0; DP.all.delete(k); }
  }
  if (DP.job && DP.job.done) { const J = DP.job; J.again = (J.again || []); const d = J.done; if (!J.wrap) { J.wrap = 1; J.done = () => { d(); for (const [a, b] of J.again) dlRepaint(a, b); }; } if (J.again.length < 40) J.again.push([i, j]); } // (the piece being painted now may have that tile already)
}

/** Paint tiles i0..i1 x j0..j1 of the grid (up to, not with, i1 and j1) into ctx, lv pixels a tile, its corner at tile (ci, cj). A list of small steps. */
function* dlPaint(ctx, lv, i0, j0, i1, j1, ci, cj) {
  const D = DL.D, v = { x0: i0 - D.x0, y0: j0 - D.y0, x1: i1 - D.x0, y1: j1 - D.y0, px: lv, t: 0 }, k = lv / TP;
  const near = (q, m) => q.x1 > v.x0 - m && q.x0 < v.x1 + m && q.y1 > v.y0 - m && q.y0 < v.y1 + m, by = (p, m) => p.x > v.x0 - m && p.x < v.x1 + m && p.y > v.y0 - m && p.y < v.y1 + m;
  const run = function* (f, ...a) { ctx.save(); yield* f.call(DEEP_LOOK, ctx, D, ...a); ctx.restore(); };
  ctx.setTransform(lv, 0, 0, lv, (D.x0 - ci) * lv, (D.y0 - cj) * lv); ctx.hdScale = k; ctx.imageSmoothingEnabled = true;
  ctx.save(); ctx.beginPath(); ctx.rect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); ctx.clip();
  if (v.x1 > 0 && v.x0 < D.w && v.y1 > 0 && v.y0 < D.h) {
    yield* run(DEEP_LOOK.ground, v);
    yield* run(DEEP_LOOK.veins, v);
    for (const q of D.lakes) if (near(q, 3)) yield* run(DEEP_LOOK.lake, q, v);
    for (const q of D.chasms) if (near(q, 3)) yield* run(DEEP_LOOK.chasm, q, v);
    if (near({ x0: D.mound.x, y0: D.mound.y, x1: D.mound.x + D.mound.w, y1: D.mound.y + D.mound.h }, 5)) yield* run(DEEP_LOOK.moundFoot, D.mound, v);
    for (const p of D.pillars) if (by(p, 4)) yield* run(DEEP_LOOK.pillarFoot, p, v);
    yield;
    if (D.parts && near(D.parts, 2)) yield* run(DEEP_LOOK.parts, v);
  }
  let edge = v.x0 < 5 || v.y0 < 5 || v.x1 > D.w - 5 || v.y1 > D.h - 5; // (no rock near this piece: nothing to paint)
  for (let y = Math.floor(v.y0) - 4; y < v.y1 + 4 && !edge; y++) for (let x = Math.floor(v.x0) - 4; x < v.x1 + 4; x++) if (D.at(x, y) === '#') { edge = true; break; }
  if (edge) yield* run(DEEP_LOOK.rock, v);
  ctx.restore();
  yield;
  // the deposits, roads and track: the game's own (once you have been in)
  ctx.save(); ctx.setTransform(k, 0, 0, k, -ci * lv, -cj * lv); ctx.over = true; ctx.hdScale = k;
  const lamps = D.c && ugView(D.c) >= 3 && S.buildings.some((b) => BDEFS[b.type].lamp); // (grow lamps: their farm ground under it all, their stalks over it; js/lamps.js)
  if (lamps) for (let j = Math.max(0, j0 - 1); j < Math.min(S.ug.rows, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(S.W, i1 + 1); i++) { const t = j * S.W + i; if (S.terrain[t] === T_GROUND && S.cave[t] === 1 && fertNear(i, j)) lampPaint(ctx, i, j, i * TP, j * TP, t); }
  if (D.c && ugView(D.c) >= 3) for (let j = Math.max(0, j0 - 1); j < Math.min(S.ug.rows, j1 + 1); j++) { for (let i = Math.max(0, i0 - 1); i < Math.min(S.W, i1 + 1); i++) { const t = j * S.W + i; if (S.terrain[t] === T_GROUND ? S.cave[t] === 1 : bridgeable(t)) dpTile(ctx, i, j, t); } if (j % 3 === 0) yield; }
  if (lamps) drawStalks(ctx, i0 - 1, j0 - 1, i1 + 1, j1 + 2);
  ctx.over = false; ctx.restore();
  ctx.save(); ctx.setTransform(lv, 0, 0, lv, (D.x0 - ci) * lv, (D.y0 - cj) * lv); ctx.beginPath(); ctx.rect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); ctx.clip(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.11; DK.whole(ctx, DK.hazeM, D); ctx.restore(); // (the haze that hangs along the veins)
}

/** What the game has on tile t = (i, j): deposit, road, track; a bridge over a lake or a chasm; and fallen rock, in the cavern's own dark stone. */
function dpTile(ctx, i, j, t) {
  if (S.terrain[t] !== T_GROUND) { if (S.road[t] || (S.rail && S.rail[t])) drawSpan(i, j, ctx); return; }
  const h = S.res[t] === R_BOULDER && !S.road[t] && !(S.rail && S.rail[t]) && DL.art('heap'); if (!h) { drawTile(i, j, ctx); return; }
  const s = TP * (1.25 + 0.35 * hash2(i, j, 7311)); ctx.save(); ctx.translate((i + 0.5) * TP, (j + 0.5) * TP); if (hash2(j, i, 7312) < 0.5) ctx.scale(-1, 1); ctx.drawImage(h, -s / 2, -s * 0.5 * (h.height / h.width), s, (s * h.height) / h.width); ctx.restore();
}

/** The cavern's rows in the view (drawMapLayer, after the caves' own): its pieces, or what there is until they are painted. */
function dlGround(ctx, ox, oy, z, v0, v1) {
  if (!dlTop() || v1.y <= dlTop()) return;
  const d = R.dpr, edge = (q) => Math.round(q * d) / d, y0 = edge(oy + dlTop() * z), D = DL.D;
  const plain = () => { ctx.fillStyle = UG_LOOKS.deep.off; ctx.fillRect(0, Math.max(0, y0), R.w, R.h); };
  if (!dlOn() || !D.floor) { plain(); if (dlOn()) dlShow(false); return; }
  DP.frame++;
  const lv = dpLevel(z), C = HD_CHUNK, [nx, ny] = dpSize(), a0 = clamp(Math.floor(v0.x / C) + 1, 0, nx), a1 = clamp(Math.floor(v1.x / C) + 1, -1, nx - 1), b0 = clamp(Math.floor((v0.y - dlTop()) / C), 0, ny), b1 = clamp(Math.floor((v1.y - dlTop()) / C), -1, ny - 1), want = [], ring = []; let none = 0; // (none: pieces in view with nothing to show yet)
  // (the plain dark first, unless finished pieces cover all of the view: nothing shows through them)
  let all = a1 >= a0 && b1 >= b0; for (let b = b0; b <= b1 && all; b++) for (let a = a0; a <= a1 && all; a++) { const p = !dpFar(a, b) && DP.all.get(dpKey(lv, a, b)); all = !!p && R.time - p.born >= 0.3; }
  if (all) { const p = dpBox(a0, b0), q = dpBox(a1, b1); all = edge(ox + p.i0 * z) <= 0 && edge(oy + p.j0 * z) <= Math.max(0, y0) && edge(ox + q.i1 * z) >= R.w && edge(oy + q.j1 * z) >= R.h; }
  if (!all) plain();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  const mx = R.cam.x / C + 0.5, my = (R.cam.y - dlTop()) / C - 0.5, order = [lv, ...DP_LEVELS.filter((q) => q > lv), ...DP_LEVELS.filter((q) => q < lv).reverse()];
  for (let b = b0 - 1; b <= b1 + 1; b++) for (let a = a0 - 1; a <= a1 + 1; a++) {
    if (a < 0 || b < 0 || a >= nx || b >= ny || dpFar(a, b)) continue;
    const on = a >= a0 && a <= a1 && b >= b0 && b <= b1, q = dpBox(a, b), p = DP.all.get(dpKey(lv, a, b)), dd = Math.hypot(a - mx, b - my);
    if (!on) { if (p) p.used = Math.max(p.used, DP.frame - 1); else ring.push({ lv, a, b, d: dd }); continue; }
    if (!p || dpBare(p)) want.push({ lv, a, b, d: dd });
    const X = edge(ox + q.i0 * z), Y = edge(oy + q.j0 * z), w = edge(ox + q.i1 * z) - X, h = edge(oy + q.j1 * z) - Y, f = p ? clamp((R.time - p.born) / 0.3, 0, 1) : 0;
    if (f < 1) { // (what is under it while it comes: another sharpness, or the dark)
      const u = order.slice(1).map((l) => DP.all.get(dpKey(l, a, b))).find((x) => x);
      if (u) { u.used = DP.frame; u.seen = R.time; ctx.drawImage(u.c, X, Y, w, h); } else if (!p) none++;
    }
    if (p) { p.used = DP.frame; p.seen = R.time; if (f < 1) ctx.globalAlpha = f; ctx.drawImage(p.c, X, Y, w, h); ctx.globalAlpha = 1; }
  }
  dlShow(DK.ready(D) && DP.arts > 0 && !want.length, none);
  const near = (p, q) => p.d - q.d; DP.want = want.sort(near); DP.want.push(...ring.sort(near).slice(0, 8));
  // let go of what has not been looked at for longest, past what may be kept (never the coarsest: that is the whole of it, ready)
  let spare = 0; const old = []; for (const [k, p] of DP.all) if (p.lv !== 32 && p.used < DP.frame - 1) { spare += p.c.width * p.c.height; old.push([k, p]); }
  if (spare > DP_SPARE * (gfx().hdMem || 1)) { old.sort((p, q) => p[1].used - q[1].used); for (const [k, p] of old) { if (spare <= DP_SPARE * (gfx().hdMem || 1)) break; spare -= p.c.width * p.c.height; p.c.width = 0; DP.all.delete(k); } }
}

/**
 * How much of the cavern shows, the first time you look in (DL.veil: { of, k: 0 dark to 1 all of it, at: dark since }): nothing until the view is ready (or,
 * after a few seconds, until there is something for all of it: `none` pieces lack that), then the light comes up on it in a second.
 */
function dlShow(ready, none) {
  const now = R.time, Q = DL.veil && DL.veil.of === DL.D ? DL.veil : (DL.veil = { of: DL.D, k: 0, at: now, last: now }), d = now - Q.last; Q.last = now;
  if (Q.k >= 1) return; if (d > 1 && !Q.k) Q.at = now; // (looked away meanwhile)
  if (Q.k > 0 || ready || (none === 0 && now - Q.at > 3) || now - Q.at > 12) Q.k = Math.min(1, Q.k + Math.max(0.001, clamp(d, 0, 0.3) / 0.9));
}
/** The dark over it until then, over all that stands there too, with a line if it takes a moment. */
function dlVeil(ctx, oy, z, v1) {
  const Q = DL.veil; if (!dlSees(v1) || (Q && Q.of === DL.D && Q.k >= 1)) return; const k = Q && Q.of === DL.D ? Q.k : 0, y = Math.max(0, oy + dlTop() * z);
  ctx.save(); ctx.globalAlpha = 1 - k * k * (3 - 2 * k); ctx.fillStyle = UG_LOOKS.deep.off; ctx.fillRect(0, y, R.w, R.h - y);
  if (!k && Q && R.time - Q.at > 0.7) { ctx.globalAlpha = clamp((R.time - Q.at - 0.7) / 0.5, 0, 0.85); ctx.fillStyle = '#b9a6de'; ctx.font = "600 15px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Loading\u2026', R.w / 2, y + (R.h - y) * 0.5); }
  ctx.restore();
}

/* ------------------------------------------------------------------ each frame */

/** This frame's view of the cavern, in its own tiles (one a frame). */
function dlV(z, v0, v1) {
  const D = DL.D, o = DL.V; if (o && o.at === R.time && o.D === D && o.z === z && o.cx === R.cam.x && o.cy === R.cam.y) return o;
  const stir = clamp((S.uc.stir || 0) / 100, 0, 1), amp = 0.05 + 0.07 * stir;
  return (DL.V = { at: R.time, D, z, cx: R.cam.x, cy: R.cam.y, x0: v0.x - D.x0, y0: Math.max(v0.y, dlTop() - 0.5) - D.y0, x1: v1.x - D.x0, y1: v1.y - D.y0, px: z * R.dpr, t: R.time, p: DL.p, breath: 1 - amp + amp * Math.sin(DL.p * 0.7), hush: DL.hush, root: DL.root ?? -1, dimmed: 1 - 0.8 * DL.hush });
}
/** Run f(ctx, D, v) in layout tiles over the screen (nothing until the look is worked out). */
function dlLive(ctx, ox, oy, z, v0, v1, f) {
  const D = DL.D; if (!dlSees(v1) || !DK.ready(D)) return;
  ctx.save(); ctx.translate(ox + D.x0 * z, oy + D.y0 * z); ctx.scale(z, z); f(ctx, D, dlV(z, v0, v1)); ctx.restore();
}
/** On the floor, before the light (render). */
function dlFloor(ctx, ox, oy, z, v0, v1) { dlLive(ctx, ox, oy, z, v0, v1, (g, D, v) => DEEP_LOOK.stir(g, D, v)); }
/** How fine the layer of light need be with nothing but the cavern in view (a part of its usual size, ugLight): its light is kept at 12 dots a tile and is soft all over, so ten or more on the screen show all there is of it. */
function dlFine(v0, z) { if (!dlTop() || v0.y < dlTop()) return 1; const n = z * Math.min(1, R.dpr * 0.5); return [0.5, 2 / 3].find((q) => n * q >= 10) || 1; }
/** The cavern's rows of ugLight's layer b (k: its scale), over whatever is there. */
function dlLight(b, k, ox, oy, z, v0, v1, lamps) {
  if (!dlTop() || v1.y <= dlTop()) return;
  b.save(); b.setTransform(k * z, 0, 0, k * z, ox * k, oy * k); b.globalCompositeOperation = 'source-over'; b.beginPath(); b.rect(v0.x - 1, dlTop(), v1.x - v0.x + 2, v1.y - dlTop() + 2); b.clip();
  if (!dlOn() || !DK.ready(DL.D)) { b.fillStyle = DL.rgb(UG_LOOKS.deep.rockAmb); b.fillRect(v0.x - 1, dlTop(), v1.x - v0.x + 2, v1.y - dlTop() + 2); b.restore(); return; }
  const D = DL.D, top = dlTop();
  DL.lamps = lamps.filter((l) => l.y >= top).map((l) => ({ ...l, x: l.x - D.x0, y: l.y - D.y0 }));
  for (const l of DL.lamps.filter((q) => q.wl)) { l.r += 5; DL.lamps.push({ ...l }); } // (a Work Light, twice as strong down here: the cavern is far darker than the caves, and all it shows should be seen well)
  DL.mouths = []; for (const T of dlWays()) { const t = dlEnds(T).b, x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5, [, a, c] = dlMouthDir(t); if (x > v0.x - 5 && x < v1.x + 5 && y > v0.y - 5 && y < v1.y + 5) { DL.mouths.push(T); DL.lamps.push({ x: x - D.x0 + a * 0.5, y: y - D.y0 + c * 0.5, r: 4.6, k: 0.85, c: [1, 0.86, 0.66], s: 0 }); } } // (the lamps of each way's mouth: the way out is found)
  let near = 0; if (ugView(D.c) >= 3) for (const u of S.bots) if (u.y >= top && !u.dead && !u.inside && BOTS[u.type] && BOTS[u.type].wild && u.x > v0.x - 2 && u.x < v1.x + 2 && u.y > v0.y - 2 && u.y < v1.y + 2 && near++ < 60) DL.lamps.push({ x: u.x - D.x0, y: u.y - D.y0, r: 1.5, k: 0.5, c: [0.82, 0.6, 1], s: 0, w: 1 }); // (they carry a little of the Bloom's light: seen coming)
  DL.beams = ugView(D.c) < 3 ? [] : S.bots.filter((u) => u.y >= top && !u.dead && !u.inside && BOTS[u.type] && !BOTS[u.type].wild && u.x > v0.x - 8 && u.x < v1.x + 8 && u.y > v0.y - 8 && u.y < v1.y + 8).map((u) => ({ x: u.x - D.x0, y: u.y - D.y0, a: u.rface ?? u.face ?? 0, type: u.type }));
  b.translate(D.x0, D.y0); const v = { ...dlV(z, v0, v1), px: z * R.dpr * k }; DEEP_LOOK.light(b, D, v, DL.lamps, DL.beams); if (dlAt()) { b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; const E = DL.edge(b.canvas.width, b.canvas.height); if (v0.y >= top) { b.setTransform(1, 0, 0, 1, 0, 0); b.drawImage(E, 0, 0); } else b.drawImage(E, v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); } b.restore(); // (a little more dark toward the edges of the screen)
}
/** The spots in view where rock is about to fall, or just has: f(its middle, in the cavern's tiles; the seconds left). */
function dlRocks(D, v, f) { for (const q of DL.rocks || []) { const x = q.x - D.x0 + (Number.isInteger(q.x) ? 0.5 : 0), y = q.y - D.y0 + (Number.isInteger(q.y) ? 0.5 : 0); if (x > v.x0 - 3 && x < v.x1 + 3 && y > v.y0 - 9 && y < v.y1 + 3) f({ x, y }, q.at - S.time); } }
/** What shines, after the light (render): the lakes, the haze, the charge in the roots; and the rings where rock will fall. */
function dlGlow(ctx, ox, oy, z, v0, v1) {
  dlLive(ctx, ox, oy, z, v0, v1, (g, D, v) => {
    g.globalCompositeOperation = 'lighter'; for (const l of D.lakes) if (l.x1 > v.x0 && l.x0 < v.x1 && l.y1 > v.y0 && l.y0 < v.y1) { g.save(); DEEP_LOOK.shine(g, D, l, v, DL.beams); g.restore(); }
    g.save(); g.globalCompositeOperation = 'source-over'; DEEP_LOOK.glow(g, D, v); g.restore(); g.globalCompositeOperation = 'source-over';
    dlRocks(D, v, (q, left) => { g.save(); DEEP_LOOK.falling(g, D, q, v, left); g.restore(); });
  });
}
/** The tint of held land (render), with nothing but the cavern in view: only the part of it where someone holds any. */
function dlLand(ctx, ox, oy, z, v0, v1) {
  const W = S.W, x0 = clamp(Math.floor(v0.x), 0, W - 1), x1 = clamp(Math.floor(v1.x), 0, W - 1), y1 = Math.min(mapRows() - 1, Math.floor(v1.y)); let a = W, b = 1e9, c = -1, d = -1;
  for (let y = Math.max(dlTop(), Math.floor(v0.y)); y <= y1; y++) for (let x = x0; x <= x1; x++) if (S.owner[y * W + x] >= 0) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
  if (c < 0) return; a = Math.max(0, a - 1); b--; c = Math.min(W - 1, c + 1); d = Math.min(mapRows() - 1, d + 1);
  ctx.save(); ugClipFloor(ctx, ox, oy, z); ctx.drawImage(R.terr, a, b, c - a + 1, d - b + 1, ox + a * z, oy + b * z, (c - a + 1) * z, (d - b + 1) * z); ctx.restore();
}
/** The cavern's tall things, sorted in with the robots and buildings. */
function dlItems(items, v0, v1) {
  if (!dlSees(v1) || !DK.ready(DL.D)) return;
  const D = DL.D, m = D.mound, x0 = v0.x - D.x0, x1 = v1.x - D.x0, y0 = v0.y - D.y0, y1 = v1.y - D.y0, add = (what, o, x, y, r) => { if (x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r) items.push({ ent: 'deep', what, o, x: x + D.x0, y: y + D.y0 }); };
  const top = dlTop(), all = ugView(D.c) >= 3; DL.cover.length = 0; // (what may be hidden behind one: anyone's robots and buildings, and where the mouse is)
  if (all) for (const e of items) if (e.y >= top && (e.ent === 'u' || e.ent === 'b' || BDEFS[e.type])) DL.cover.push([e.x - D.x0 + (BDEFS[e.type] ? 0.5 : 0), e.y - D.y0 + (BDEFS[e.type] ? 0.5 : 0)]);
  if (R.mouse && R.hover >= top * S.W) { const w = screenToWorld(R.mouse.x, R.mouse.y); DL.cover.push([w.x - D.x0, w.y - D.y0]); }
  for (const p of D.pillars) add('pillar', p, p.x, p.y + p.r * 0.45, 5);
  for (const c of D.crystals) add('crystal', c, c.x, c.y + c.r * 0.55, 7);
  if (m.cx > x0 - 10 && m.cx < x1 + 10 && m.cy > y0 - 9 && m.cy < y1 + 9) items.push({ ent: 'deep', what: 'mound', o: m, x: m.cx + D.x0, y: m.y + m.h - 0.35 + D.y0 });
}
/** How strongly tall thing e shows (1: as it is): it gives way while anything stands behind it, a little at a time. */
function dlFade(e) {
  const o = e.o, hid = e.what === 'pillar' ? (x, y) => Math.abs(x - o.x) < o.r * 1.5 && y < o.y - 0.15 && y > o.y - 4.6 * (o.r / 0.62) : e.what === 'crystal' ? (x, y) => ((x - o.x) / (o.r * 1.05)) ** 2 + ((y - (o.y - o.h * 1.12)) / (o.r * 1.0)) ** 2 < 1 : (x, y) => Math.abs(x - o.cx) < o.w * 0.5 && y < o.y + 0.9 && y > o.y - 3.2;
  const to = DL.cover.some(([x, y]) => hid(x, y)) ? 0 : 1, at = o.fAt ?? R.time; o.fAt = R.time; o.f = o.f === undefined || R.time - at > 1 ? to : clamp(o.f + Math.sign(to - o.f) * (R.time - at) * 4, 0, 1); if (Math.abs(o.f - to) < 0.02) o.f = to;
  return o.f;
}
function dlDraw(ctx, e, ox, oy, z, v0, v1) { dlLive(ctx, ox, oy, z, v0, v1, (g, D, v) => DEEP_LOOK[e.what](g, D, e.o, v, dlFade(e))); }
function dlOver(ctx, ox, oy, z, v0, v1) { if (dlAt()) dlLive(ctx, ox, oy, z, v0, v1, (g, D, v) => { DEEP_LOOK.over(g, D, v); dlRocks(D, v, (q, left) => { if (left > 0) DEEP_LOOK.ring(g, q, v, left, 0.5); }); }); dlJoin(ctx, oy, z); dlVeil(ctx, oy, z, v1); }
/**
 * Where the caves' rows end and the cavern's dark begins (both show only from far out, or while you scroll across): the caves sink into that dark over their
 * last few tiles; and the more the view belongs to the cavern, the less there is of them, so that nothing of theirs hangs over it like a strip.
 */
function dlJoin(ctx, oy, z) {
  const y = oy + dlTop() * z; if (!dlOn() || y <= 0 || y > R.h + 6 * z) return;
  const [r, g, b] = [4, 3, 8], k = smoothstep01(clamp(((R.cam.y - dlTop()) / (R.h / 2 / z) - 0.12) / 0.4, 0, 1)), a = Math.min(4, S.H * 0.1) * z, G = ctx.createLinearGradient(0, y - a, 0, y);
  ctx.save(); if (k > 0) { ctx.fillStyle = `rgba(${r},${g},${b},${k})`; ctx.fillRect(0, 0, R.w, y); }
  if (k < 1) { for (const [q, f] of [[0, 0], [0.35, 0.16], [0.7, 0.62], [1, 1]]) G.addColorStop(q, `rgba(${r},${g},${b},${f})`); ctx.fillStyle = G; ctx.fillRect(0, y - a, R.w, a + 1); } ctx.restore();
}

/* ------------------------------------------------------------------ the way down */

/** Its two ends: the hole in the cave's floor (a), and where it comes out in the cavern (b): tiles of the grid. */
function dlEnds(T) { const a = T.p[0], b = T.p[T.p.length - 1]; return a < b ? { a, b } : { a: b, b: a }; }
/** The hole, and its foot (ugOpenings, below ground, for a tunnel with T.deep). */
function dlWay(ctx, T, ox, oy, z, v0, v1) {
  const E = dlEnds(T), W = S.W;
  for (const [t, kind] of [[E.a, 'open'], [E.b, 'foot']]) {
    const x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5; if (x < v0.x - 3 || x > v1.x + 3 || y < v0.y - 3 || y > v1.y + 3) continue;
    if (kind === 'foot') { dlMouth(ctx, T, t, ox, oy, z); continue; }
    const c = ugCaveAt(t), i = ugArt(c ? ugLookOf(c) : UG_LOOKS.geode, kind) || ugArt(ugMain(), kind), s = 3.7 * z; if (i) ctx.drawImage(i.img, ox + x * z - s / 2, oy + y * z - s / 2, s, s);
  }
}
/** Which way the mouth at the foot of a way looks, on tile t: ['s', 0, 1] ... : the most open floor before it, the most rock behind (toward the player, if it is all the same). */
function dlMouthDir(t) {
  const D = DL.D, Q = D.mouths || (D.mouths = new Map()), key = dlWays().length * 1e7 + t; let r = Q.get(key); if (r) return r;
  const i = (t % S.W) - D.x0, j = ((t / S.W) | 0) - D.y0, open = (dx, dy) => { let n = 0; for (let a = 1; a <= 5; a++) for (let b = -2; b <= 2; b++) { const c = D.at(i + dx * a + dy * b, j + dy * a + dx * b); n += '#x~oM'.includes(c) ? 0 : a < 3 ? 2 : 1; } return n; };
  let bd = -1e9; for (const [k, dx, dy, plus] of [['s', 0, 1, 3], ['e', 1, 0, 1], ['w', -1, 0, 1], ['n', 0, -1, 0]]) { const n = open(dx, dy) - open(-dx, -dy) + plus; if (n > bd) { bd = n; r = [k, dx, dy]; } }
  Q.set(key, r); return r;
}
/** Where the heap of earth lies on each picture of a tunnel mouth: x, y, width, height, parts of the picture; and how far down or across it the back of the gate meets the ground. */
const DL_HEAP = { w: [0.603, 0, 0.397, 1], n: [0, 0.562, 1, 0.438], s: [0, 0, 1, 0.39] }, DL_GATE = { w: 0.606, e: 0.394, n: 0.6, s: 0.54 }, DL_MOUTH = 1.55;
/** The mouth looking dir, its red earth made the dark stone of the cavern and lost in the rock right behind the gate; and `lit`, the light of its own lamps on it, strongest at the gate (once for each picture). */
function dlMouthArt(dir, by) {
  if (dir === 'e') { // (the one looking west, turned over: the east picture has the hard shadow of a sun on its ramp, and there is none down here)
    const q = dlMouthArt('w', by); if (!q || !q.lit) return null; if (q.east) return q.east;
    const over = (i) => { const c = DK.canvas(i.width, i.height), x = c.getContext('2d'); x.translate(i.width, 0); x.scale(-1, 1); x.drawImage(i, 0, 0); return c; }, a = Array.isArray(q.anchor) ? q.anchor : [0.5, 0.5];
    return (q.east = { img: over(q.img), lit: over(q.lit), scale: q.scale, anchor: [1 - a[0], a[1]] });
  }
  const art = tunArt(`portal-${dir}`, by); if (!art || !art.img || !(art.img.naturalWidth || art.img.width)) return art; if (art.under) return art.under;
  const w = art.img.naturalWidth || art.img.width, h = art.img.naturalHeight || art.img.height, c = DK.canvas(w, h), x = c.getContext('2d'), [a, b, q, r] = DL_HEAP[dir];
  const from = (l) => x.createLinearGradient(...{ w: [a * w, 0, (a + q * l) * w, 0], n: [0, b * h, 0, (b + r * l) * h], s: [0, r * h, 0, r * (1 - l) * h] }[dir]); // (from the gate back over the heap, l of its length)
  x.drawImage(art.img, 0, 0); x.save(); x.beginPath(); x.rect(a * w, b * h, q * w, r * h); x.clip();
  x.globalCompositeOperation = 'color'; x.fillStyle = '#5c5570'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#5d586b'; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(art.img, 0, 0); { const g = from(0.42); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.45, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } x.restore();
  const l = DK.canvas(w, h), y = l.getContext('2d'), out = { w: [a * w, 0, 0, 0], n: [0, b * h, 0, 0], s: [0, r * h, 0, h] }[dir], g = y.createLinearGradient(...out);
  g.addColorStop(0, 'rgb(226,210,194)'); g.addColorStop(0.4, 'rgba(204,190,180,0.92)'); g.addColorStop(0.85, 'rgba(186,170,166,0.45)'); g.addColorStop(1, 'rgba(176,162,164,0.3)');
  y.drawImage(art.img, 0, 0); y.clearRect(a * w, b * h, q * w, r * h); y.globalCompositeOperation = 'source-in'; y.fillStyle = g; y.fillRect(0, 0, w, h);
  return (art.under = { img: c, lit: l, scale: art.scale, anchor: art.anchor });
}
/** Where it stands at the foot of a way on tile t: { art, dir, x, y } (x, y: the grid spot its anchor lies on): the back of its gate at the rock's edge, all of its ramp out on the floor. */
function dlMouthAt(T, t) {
  const [dir, dx, dy] = dlMouthDir(t), art = dlMouthArt(dir, T.by), k = dir === 'w' || dir === 'e' ? 0 : 1, s = DL_MOUTH * ((art && art.scale) || 1), a = art && Array.isArray(art.anchor) ? art.anchor : [0.5, 0.5], back = (DL_GATE[dir] - a[k]) * s * -(k ? dy : dx); // (how far behind its anchor the gate's back is)
  return { art, dir, x: (t % S.W) + 0.5 + dx * (back - 0.5), y: ((t / S.W) | 0) + 0.5 + dy * (back - 0.5) };
}
/** Its foot, a tunnel mouth in the colours of the colony that dug it, its back to the rock and looking out over the open floor (tile t; ox, oy: the grid's corner on the screen). */
function dlMouth(ctx, T, t, ox, oy, z) {
  const m = dlMouthAt(T, t); if (m.art) drawArtRaw(ctx, m.art, ox + m.x * z, oy + m.y * z, z * DL_MOUTH, 0); else tunDrawPortal(ctx, ox + ((t % S.W) + 0.5) * z, oy + (((t / S.W) | 0) + 0.5) * z, z * 1.4, T.by, null);
}
/** Light layer (in layout tiles): its own lamps on it, all over it alike, though half of it stands before the dark rock. */
function dlMouthLit(b, T) {
  const m = dlMouthAt(T, dlEnds(T).b), art = m.art; if (!art || !art.lit) return; const s = DL_MOUTH * (art.scale || 1), a = Array.isArray(art.anchor) ? art.anchor : [0.5, 0.5];
  b.drawImage(art.lit, m.x - DL.D.x0 - a[0] * s, m.y - DL.D.y0 - a[1] * s, s, s);
}
/** Its light: violet, coming up out of the hole (ugOpenLight). ctx adds. */
function dlWayLight(ctx, T, ox, oy, z, v0, v1) {
  const E = dlEnds(T), W = S.W, x = (E.a % W) + 0.5, y = ((E.a / W) | 0) + 0.5, i = DL.soft('way', [[0, 'rgba(150,80,255,0.62)'], [0.3, 'rgba(122,56,240,0.34)'], [0.65, 'rgba(90,34,210,0.12)'], [1, 'rgba(70,20,190,0)']]);
  if (x < v0.x - 4 || x > v1.x + 4 || y < v0.y - 4 || y > v1.y + 4) return;
  const k = 0.85 + 0.15 * Math.sin(R.time * 0.9), s = 3.4 * z; ctx.globalAlpha = k; ctx.drawImage(i, ox + x * z - s / 2, oy + y * z - s / 2, s, s); const q = 1.3 * z; ctx.drawImage(i, ox + x * z - q / 2, oy + (y + 0.05) * z - q / 2, q, q);
}
/**
 * A dig down that isn't through yet (S.uc.digs), in the caves you know: the floor broken open round the Tunneler, wider and deeper as it goes, and from halfway
 * on the first violet light out of it (light: true, ctx adds: ugOpenLight; else on the floor: ugOpenings).
 */
function dlDigs(ctx, ox, oy, z, v0, v1, light) {
  if (!R.ug || !S.uc || !S.uc.digs || !S.uc.digs.length) return;
  for (const d of S.uc.digs) {
    const x = (d.f % S.W) + 0.5, y = ((d.f / S.W) | 0) + 0.5, c = d.f >= 0 && ugCaveAt(d.f); if (!c || !ugKnownAt(x | 0, y | 0) || x < v0.x - 3 || x > v1.x + 3 || y < v0.y - 3 || y > v1.y + 3) continue;
    const k = clamp(d.w / ucDigSecs(), 0, 1), L = ugLookOf(c);
    if (light) { const a = clamp(k * 1.6 - 0.5, 0, 1); if (a > 0) { const s = (1.6 + 1.8 * k) * z; ctx.globalAlpha = a * (0.8 + 0.2 * Math.sin(R.time * 0.9)); ctx.drawImage(DL.soft('way', [[0, 'rgba(150,80,255,0.62)'], [0.3, 'rgba(122,56,240,0.34)'], [0.65, 'rgba(90,34,210,0.12)'], [1, 'rgba(70,20,190,0)']]), ox + x * z - s / 2, oy + y * z - s / 2, s, s); ctx.globalAlpha = 1; } continue; }
    const f = ugArt(L, 'foot') || ugArt(ugMain(), 'foot'), i = ugArt(L, 'open') || ugArt(ugMain(), 'open'), r = 3.1 * z, s = (1.7 + 2.0 * k) * z;
    if (f) { ctx.globalAlpha = 0.9; ctx.drawImage(f.img, ox + x * z - r / 2, oy + y * z - r / 2, r, r); } if (i) { ctx.globalAlpha = clamp(0.35 + k, 0, 1); ctx.drawImage(i.img, ox + x * z - s / 2, oy + y * z - s / 2, s, s); } ctx.globalAlpha = 1;
  }
}

/**
 * Emerald Caldera's look (its rules: js/caldera.js). Screen only: nothing here is read by the game's rules.
 */

/* ------------------------------------------------------------------ its biome's numbers: Greenreach's, but for these */

{
  const as = (T, more) => { if (T.jungle && !T.emerald) T.emerald = more === undefined ? T.jungle : typeof more === 'object' && !Array.isArray(more) ? { ...T.jungle, ...more } : more; };
  as(BIOME_LOOK, {
    level: [['#17391f', '#1d4526'], ['#1f4d2a', '#285c33'], ['#286037', '#327042'], ['#327042', '#3f8250'], ['#3f8250', '#50945f']],
    theme: { cliffTop: '#2c4030', cliffBottom: '#121a14', slope: '#4f8a58', water: '#0f4d5a', waterEdge: '#3f8f86', rock: '#1f2c22', rockTop: '#2c4232', rockHi: '#4e6e52', rockShadow: '#0c130e' },
    mm: { ground: [38, 104, 54], water: [18, 84, 104], rock: [22, 40, 27], ramp: [120, 170, 110] },
    plantScale: [1.62, 1.4, 1.34, 1.4, 1.2, 1.0],
  });
  as(LAND.ford, [[96, 112, 98], [58, 92, 74]]);
  as(LAND.look, { dark: '6,24,12', shade: [4, 16, 10], shadeA: 0.56, shoal: [62, 128, 116], shoalA: 0.5, abyss: [4, 36, 58], abyssA: 0.42, pale: 'rgba(214,255,222,0.06)', rim: '196,236,190', flat: [[70, 62, 46], [104, 94, 70], [30, 30, 22]], way: [[134, 116, 88], [92, 76, 52], 1], vary: [[74, 142, 66, 0.26], [6, 44, 26, 0.34], ...(LAND.look.jungle.vary || []).slice(2)] });
  as(LAKE.look, { near: [96, 196, 176, 0.46, 2.2], deep: [6, 52, 84, 0.62, 4.6], wind: [150, 214, 204, 0.12], calm: [6, 62, 84, 0.2], hue: [40, 150, 138, 0.26] });
  as(LAND_MINI, { rock: [20, 36, 25], water: [18, 84, 104] });
  as(AMB_GROW, { moss: '#3f8a45', dark: '#17402a', grass: '#4f9a52', vine: '#17402a', n: 1.4 });
  as(NATURE); as(BIOME_CALLS); as(NIGHT_SET); as(UG_BIOMES); as(LAND_SCAR); as(LAND_SEEP); as(LAND_CANE); as(ROAD_VERGE); as(FAUNA_SONG); as(TF_SOIL, [84, 62, 46]);
  as(LAND_MEADOW, [[34, 92, 44], '#1b4a28', '#33783f', '#5ca45a', '#92c472']);
  for (const k in NATFX) if (NATFX[k] && typeof NATFX[k] === 'object') as(NATFX[k]);
  for (const k in NAT_FAR) if (NAT_FAR[k] && typeof NAT_FAR[k] === 'object') as(NAT_FAR[k], Array.isArray(NAT_FAR[k].jungle) ? [70, 112, 104] : undefined);
  as(DUSK_BIOMES, { dusk: [
    { sun: [255, 226, 130], tint: [250, 196, 120], shade: [104, 134, 152] },
    { sun: [255, 170, 96], tint: [244, 130, 104], shade: [92, 94, 156] },
    { sun: [226, 96, 128], tint: [146, 72, 132], shade: [58, 60, 134] },
  ], glitter: 0.6 });
  as(WFX_BLOOM, { grass: ['#2f7a3a', '#4f9a52'], flowers: ['#e8402c', '#ffd24a', '#ff8fb0'] });
}

/* ------------------------------------------------------------------ the ground */

/** How much of the ground of tile t is black volcanic ground (0 to 1; under a half: jungle): the beaches, the lava's way, the crater. */
function caldMix(t) {
  const K = S.cald.kind, C = CALD_K, W = S.W, dark = (u) => (K[u] === C.sand || K[u] === C.flow || K[u] === C.crater || K[u] === C.lake ? 1 : 0), i = t % W, j = (t / W) | 0, me = dark(t);
  if (K[t] === C.sea) return 0;
  let n = 0, all = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (inMap(i + a, j + b) && K[t + a + b * W] !== C.sea) { all++; n += dark(t + a + b * W); }
  return me ? Math.max(0.5, n / all) : Math.min(0.49, (n / all) * 0.7);
}
/** Which plant stands on tile (i, j) (v: as the land has it), 0 for none: palms along the beaches, nothing on the lava's way or in the crater, ferns on the rim. */
function caldPlant(v, i, j) {
  const k = S.cald.kind[tIdx(i, j)], C = CALD_K;
  return k === C.flow || k === C.crater || k === C.lake ? 0 : k === C.sand ? 3 : k === C.rim ? 5 + (v & 1) : v;
}

/* ------------------------------------------------------------------ the mountain */

const CALD_LOOK = {
  px: 30, most: 1650,       // pixels a tile of the mountain's picture, and its largest side
  slice: 7,                 // ms a frame while it is being made
  roof: [[-2.4, 5], [0.42, 3.4]], // the rock over each tube: how far along (tiles from the mouth if under 0, else of the way to it), and how wide
  green: [[0, 6, 17, 11], [0.25, 15, 44, 26], [0.5, 34, 84, 46], [0.72, 70, 126, 64], [0.88, 124, 168, 94], [1, 176, 204, 138]], // the slopes, from shade to sun
  rock: [[0, 12, 10, 10], [0.3, 40, 31, 27], [0.6, 88, 68, 56], [0.85, 138, 112, 90], [1, 186, 160, 132]],
};
/** One of a list of colors [at, r, g, b] at v, into out. */
function caldTone(list, v, out) {
  let k = 1; while (k < list.length - 1 && list[k][0] < v) k++;
  const a = list[k - 1], b = list[k], f = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
  for (let n = 1; n < 4; n++) out[n - 1] = a[n] + (b[n] - a[n]) * f;
}
/** What is kept for the screen on this map. */
function caldR() { return R.cald && R.cald.of === S ? R.cald : (R.cald = { of: S, roofs: null, hot: null, f: 0, c: 0, ph: '', at: R.time, arms: [] }); }

/** The relief of a picture W x H px: height(q) in tiles of each point, lit from the upper left, as jungle or bare rock, over what is in it already (the trees). Rows y0 to y1; img holds them alone. */
function caldShade(img, H, M, w, h, px, y0, y1, seed) {
  const d = img.data, off = y0 * w, g = [0, 0, 0], r = [0, 0, 0];
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x, m = M[q]; if (m <= 0.002) { d[(q - off) * 4 + 3] = 0; continue; }
    const xl = x ? q - 1 : q, xr = x < w - 1 ? q + 1 : q, yu = y ? q - w : q, yd = y < h - 1 ? q + w : q, gx = (H[xr] - H[xl]) * px * 0.5, gy = (H[yd] - H[yu]) * px * 0.5;
    const sl = Math.sqrt(gx * gx + gy * gy), k = 1 / Math.sqrt(1 + gx * gx + gy * gy), n = hash2(x, y, seed) - 0.5;
    const lit = clamp(((gx * 0.60 + gy * 0.52 + 0.62) * k) * 0.62 + 0.14 + n * 0.05, 0, 1), bare = smoothstep01(clamp((sl - 1.55 + n * 0.5 + (fbm(x / px * 1.7, y / px * 1.7, seed + 5, 2) - 0.5) * 1.5) / 0.5, 0, 1));
    caldTone(CALD_LOOK.green, lit, g); caldTone(CALD_LOOK.rock, lit, r);
    const a0 = d[(q - off) * 4 + 3] / 255 * 0.8, t = 0.35 + 1.25 * lit; // (a tree in the picture: its own colors, in this light)
    for (let c = 0; c < 3; c++) { const s = g[c] + (d[(q - off) * 4 + c] * t - g[c]) * a0; d[(q - off) * 4 + c] = s + (r[c] - s) * bare; }
    d[(q - off) * 4 + 3] = m * 255;
  }
}
/** The mountain's picture, made a little every frame: null till it is done. */
function caldMountain() {
  const C = caldR(); if (C.mount && C.mount.done) return C.mount;
  const W = S.W, L = CALD_LOOK, K = S.cald.kind, t0 = performance.now(), end = t0 + (S.time < 2 || (typeof UI !== 'undefined' && UI.paused) ? 40 : L.slice);
  if (!C.mount) {
    if (!ART['plant-emerald-1'] || !ART['plant-emerald-5']) return null;
    // (Which rock is the mountain's: the big pieces. The small crags out on the plain stay as they are.)
    const on = new Uint8Array(W * W), seen = new Uint8Array(W * W); let x0 = W, x1 = 0;
    for (let s = 0; s < W * W; s++) if (K[s] === CALD_K.rock && !seen[s]) { const q = [s]; seen[s] = 1; for (let h = 0; h < q.length; h++) for (const d of [1, -1, W, -W]) { const u = q[h] + d; if (K[u] === CALD_K.rock && !seen[u]) { seen[u] = 1; q.push(u); } } if (q.length >= 14) for (const u of q) { on[u] = 1; x0 = Math.min(x0, u % W); x1 = Math.max(x1, u % W); } }
    x0 -= 1; x1 += 2; const n = x1 - x0, px = Math.min(L.px, Math.floor(L.most / n)), w = n * px, cv = document.createElement('canvas'); cv.width = cv.height = w;
    // (How far each point is from the foot, on a grid of 4 a tile.)
    const Q = 4, gw = n * Q + 1, D = new Float32Array(gw * gw).fill(99);
    for (let j = 0; j < gw; j++) for (let i = 0; i < gw; i++) { const a = clamp(x0 + Math.floor((i - 0.01) / Q), 0, W - 1), b = clamp(x0 + Math.floor((j - 0.01) / Q), 0, W - 1), a2 = clamp(x0 + Math.floor((i + 0.01) / Q), 0, W - 1), b2 = clamp(x0 + Math.floor((j + 0.01) / Q), 0, W - 1); if (!on[b * W + a] || !on[b * W + a2] || !on[b2 * W + a] || !on[b2 * W + a2]) D[j * gw + i] = 0; }
    const A = 1 / Q, B = Math.SQRT2 / Q;
    for (let j = 1; j < gw; j++) for (let i = 1; i < gw - 1; i++) { const q = j * gw + i; D[q] = Math.min(D[q], D[q - 1] + A, D[q - gw] + A, D[q - gw - 1] + B, D[q - gw + 1] + B); }
    for (let j = gw - 2; j >= 0; j--) for (let i = gw - 2; i > 0; i--) { const q = j * gw + i; D[q] = Math.min(D[q], D[q + 1] + A, D[q + gw] + A, D[q + gw + 1] + B, D[q + gw - 1] + B); }
    const ctx = cv.getContext('2d', { willReadFrequently: true }), rng = makeRng((S.seed ^ 0x77a1) >>> 0);
    for (let k = 0; k < n * n * 3; k++) { // the trees on it
      const x = rng() * n, y = k / (n * n * 3) * n, a = Math.floor(x + x0), b = Math.floor(y + x0), pick = rng(), s = (0.55 + rng() * 0.5) * px; if (!on[b * W + a]) continue;
      const im = ART[`plant-emerald-${pick < 0.42 ? 1 : pick < 0.6 ? 5 : pick < 0.9 ? 6 : pick < 0.93 ? 2 : 4}`]; if (im) ctx.drawImage(im.img, x * px - s / 2, y * px - s / 2, s, s);
    }
    C.mount = { done: false, cv, ctx, x0, n, px, w, D, gw, Q, H: new Float32Array(w * w), M: new Float32Array(w * w), y: 0, step: 0 };
  }
  const M = C.mount, { px, w, gw, Q, D, x0 } = M, mid = W / 2, sd = (S.seed | 0) % 9973;
  while (performance.now() < end) {
    const y = M.y;
    if (M.step === 0) {
      for (let x = 0; x < w; x++) {
        const X = x / px, Y = y / px, gx = X * Q, gy = Y * Q, i = Math.min(gw - 2, gx | 0), j = Math.min(gw - 2, gy | 0), fx = gx - i, fy = gy - j, q = j * gw + i;
        let d = (D[q] * (1 - fx) + D[q + 1] * fx) * (1 - fy) + (D[q + gw] * (1 - fx) + D[q + gw + 1] * fx) * fy; if (d <= 0) continue;
        // Ridges run down from the crater, each worn into smaller ones.
        const dx = X + x0 - mid, dy = Y + x0 - mid, r = Math.sqrt(dx * dx + dy * dy), th = Math.atan2(dy, dx), wp = (fbm(X / 4, Y / 4, sd + 3, 2) - 0.5) * 1.5, c = Math.cos(th), s = Math.sin(th);
        const u1 = fbm(c * 7 + wp, s * 7 + r * 0.05, sd + 11, 2), u2 = fbm(c * 17 + wp * 2, s * 17 + r * 0.12, sd + 17, 2), r1 = 1 - Math.abs(2 * u1 - 1) * 2.3, r2 = 1 - Math.abs(2 * u2 - 1) * 2.3, fine = fbm(X * 1.9, Y * 1.9, sd + 23, 3) - 0.5;
        d = Math.max(0, d + fine * 0.35);
        const k = Math.min(1, d / 1.1); M.H[y * w + x] = 1.55 * Math.pow(d, 0.72) * (0.72 + 0.28 * r1) + k * (0.62 * r1 + 0.3 * r2 + 0.3 * fine);
        M.M[y * w + x] = smoothstep01(clamp((d - 0.10) / 0.22, 0, 1));
      }
      if (++M.y >= w) { M.y = 0; M.step = 1; }
    } else {
      const y1 = Math.min(w, y + 8), img = M.ctx.getImageData(0, y, w, y1 - y);
      caldShade(img, M.H, M.M, w, w, px, y, y1, sd);
      M.ctx.putImageData(img, 0, y);
      if ((M.y = y1) >= w) { const c = document.createElement('canvas'); c.width = c.height = w; c.getContext('2d').drawImage(M.cv, 0, 0); M.cv.width = M.cv.height = 1; M.cv = c; M.ctx = null; M.done = true; M.H = M.M = M.D = null; return M; } // (a copy the graphics card keeps: the one made for reading is slow to draw)
    }
  }
  return null;
}

/* ------------------------------------------------------------------ the tubes */

/** The middle line of arm k: at each place along it { x, y, dx, dy (the way out), w: how wide it is }. */
function caldLine(k) {
  const C = caldR(); if (C.arms[k]) return C.arms[k];
  const G = S.cald, W = S.W, sum = [];
  for (const t of cald().arm[k]) { const a = caldAlong(t), s = sum[a] || (sum[a] = [0, 0, 0]); s[0] += (t % W) + 0.5; s[1] += ((t / W) | 0) + 0.5; s[2]++; }
  const P = []; for (let a = 0; a <= G.len; a++) { const s = sum[a]; P.push(s ? { x: s[0] / s[2], y: s[1] / s[2], w: s[2] } : P.length ? { ...P[P.length - 1] } : { x: W / 2, y: W / 2, w: 4 }); }
  const Q = P.map((p, a) => { let x = 0, y = 0, n = 0; for (let b = Math.max(0, a - 2); b <= Math.min(G.len, a + 2); b++) { x += P[b].x; y += P[b].y; n++; } return { x: x / n, y: y / n, w: p.w }; });
  Q.forEach((p, a) => { const u = Q[Math.max(0, a - 2)], v = Q[Math.min(G.len, a + 2)], d = Math.hypot(v.x - u.x, v.y - u.y) || 1; p.dx = (v.x - u.x) / d; p.dy = (v.y - u.y) / d; });
  return (C.arms[k] = Q);
}
/** The bridges of rock left of each tube's roof, one made a frame: { cv, sh (its shadow), x, y, r (tiles from its middle to the picture's side), wide, dx, dy }. */
function caldRoofs() {
  const C = caldR(), L = CALD_LOOK; if (!C.mount || !C.mount.done) return [];
  C.roofs = C.roofs || [];
  const n = C.roofs.length; if (n >= 4 * L.roof.length) return C.roofs;
  const k = n % 4, [at, wide] = L.roof[(n / 4) | 0], G = S.cald, P = caldLine(k), p = P[clamp(Math.round(at < 0 ? G.mouth + at : G.mouth * at), 0, G.len)], span = CALD.tube * S.W / 2 + 1.25, r = span + 1.2, px = C.mount.px, w = Math.ceil(r * 2 * px), sd = (S.seed + n * 77) % 9973;
  const ax = k % 2 ? 0 : k ? -1 : 1, ay = k % 2 ? (k === 1 ? 1 : -1) : 0; // (straight across, whichever way the tube winds there)
  const cv = document.createElement('canvas'); cv.width = cv.height = w; const g = cv.getContext('2d', { willReadFrequently: true }), H = new Float32Array(w * w), M = new Float32Array(w * w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const X = x / px - r, Y = y / px - r, a = X * ax + Y * ay, b = Math.abs(Y * ax - X * ay), f = fbm((X + 40) * 1.3, (Y + 40) * 1.3, sd, 3) - 0.5, e = wide / 2 * (0.84 + 0.3 * (b / span) * (b / span)) + f * 1.3 - Math.abs(a), o = span + 0.5 + f * 1.2 - b, d = Math.min(e, o);
    if (d <= 0) continue;
    H[y * w + x] = 1.25 * Math.pow(Math.min(d, 2.4), 0.6) + Math.min(1, d * 1.5) * (f * 1.1 + 0.55 * (1 - Math.abs(2 * fbm((X + 9) * 0.55 + f, (Y + 9) * 0.55, sd + 3, 2) - 1) * 2.3)); M[y * w + x] = smoothstep01(clamp(d / 0.16, 0, 1)) * smoothstep01(clamp(o / 0.9, 0, 1));
  }
  const rng = makeRng((sd * 31 + 7) >>> 0);
  for (let q = 0; q < wide * span * 7; q++) { const a = (rng() - 0.5) * wide * 0.8, b = (rng() - 0.5) * 2 * span, s = (0.45 + rng() * 0.4) * px, im = ART[`plant-emerald-${rng() < 0.5 ? 6 : rng() < 0.6 ? 5 : 1}`]; if (im) g.drawImage(im.img, (r + a * ax - b * ay) * px - s / 2, (r + a * ay + b * ax) * px - s / 2, s, s); }
  const img = g.getImageData(0, 0, w, w); caldShade(img, H, M, w, w, px, 0, w, sd); g.putImageData(img, 0, 0);
  const sh = document.createElement('canvas'); sh.width = sh.height = w >> 2; const sg = sh.getContext('2d'); if (typeof sg.filter === 'string') sg.filter = `blur(${px * 0.06}px)`; sg.drawImage(cv, 0, 0, w >> 2, w >> 2); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#020604'; sg.fillRect(0, 0, w, w);
  C.roofs.push({ cv, sh, x: p.x, y: p.y, r, wide, span, dx: ax, dy: ay, a: 1 });
  return C.roofs;
}
/** The dark inside the tubes, darkest along the walls: a small picture of the whole map, made once. */
function caldDark() {
  const C = caldR(); if (C.dark) return C.dark;
  const q = 8, W = S.W, c = document.createElement('canvas'), m = document.createElement('canvas'); c.width = c.height = m.width = m.height = W * q;
  const g = c.getContext('2d'), h = m.getContext('2d'), G = S.cald, disc = wxCloud('0,0,0');
  for (let k = 0; k < 4; k++) for (const t of cald().arm[k]) { const a = caldAlong(t); if (a > G.mouth) continue; const f = clamp((G.mouth - a) / 2.5, 0, 1) * clamp(a / 2, 0.25, 1); h.globalAlpha = f; h.fillRect((t % W) * q, ((t / W) | 0) * q, q, q); }
  g.fillStyle = '#04060a'; if (typeof g.filter === 'string') g.filter = `blur(${q * 0.5}px)`; g.globalAlpha = 0.66; g.drawImage(m, 0, 0); g.filter = 'none'; g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.62; for (let k = 0; k < 4; k++) caldLine(k).forEach((p, a) => { if (a <= G.mouth) { const r = CALD.tube * W / 2 * 1.15 * q; g.drawImage(disc, p.x * q - r, p.y * q - r, r * 2, r * 2); } });
  // (And the beaches' black sand, over the Cinderlands' brown.)
  g.globalCompositeOperation = 'destination-over'; h.clearRect(0, 0, m.width, m.height); h.globalAlpha = 1; h.fillStyle = '#11141b';
  for (let t = 0; t < W * W; t++) if (G.kind[t] === CALD_K.sand) h.fillRect((t % W) * q, ((t / W) | 0) * q, q, q);
  if (typeof g.filter === 'string') g.filter = `blur(${q * 0.55}px)`; g.globalAlpha = 0.5; g.drawImage(m, 0, 0); g.filter = 'none';
  return (C.dark = c);
}

/* ------------------------------------------------------------------ the lava */

/** How far the lava has come and cooled, as the screen shows it: smoothly, where the rules go by the second. */
function caldFlow() {
  const C = caldR(), G = S.cald, dt = clamp(R.time - C.at, 0, 0.5); C.at = R.time;
  if (C.ph !== G.ph && G.ph === 'flow') C.f = 0;
  if (G.ph === 'flow') C.f = C.f < G.f - 7 ? G.f : Math.min(G.f + 0.5, C.f + dt * CALD.speed * (C.f < G.f - 3 ? 2 : 1)); else if (G.ph === 'hold' || G.ph === 'cool') C.f = G.len + 2;
  if (G.ph === 'cool') C.c = C.ph !== 'cool' ? G.c : Math.min(G.c, C.c + dt * CALD.cools); else if (G.ph !== 'calm') C.c = 0;
  if (C.ph === 'cool' && G.ph === 'calm') C.crust = { tube: 1 - G.tube, at: S.time };
  C.ph = G.ph;
  return C;
}
/** The lava in arm k: a picture of its own, made again a few times a second: { cv, glow, x, y, w, h } in tiles, or null. hot: 1 molten, less: cracks in black rock. */
function caldLavaPic(k, mode) {
  const C = caldR(), A = typeof lavaArt === 'function' ? lavaArt() : null; if (!A || !A.mips.length) return null;
  const G = S.cald, W = S.W, arm = cald().arm[k], P = C['pic' + k] || (C['pic' + k] = {}), q = 22;
  if (!P.cv) {
    let x0 = W, y0 = W, x1 = 0, y1 = 0; for (const t of arm) { const i = t % W, j = (t / W) | 0; x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    Object.assign(P, { x: x0 - 1, y: y0 - 1, w: x1 - x0 + 3, h: y1 - y0 + 3, at: -1 });
    for (const n of ['cv', 'mask']) { P[n] = document.createElement('canvas'); P[n].width = P.w * q; P[n].height = P.h * q; } P.glow = document.createElement('canvas'); P.glow.width = (P.w + 12) * 3; P.glow.height = (P.h + 12) * 3; // (6 tiles wider on each side, so it fades out before its edge)
    P.disc = document.createElement('canvas'); P.disc.width = P.disc.height = 64; const d = P.disc.getContext('2d'), gr = d.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#000'); gr.addColorStop(0.62, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = gr; d.fillRect(0, 0, 64, 64);
  }
  if (P.mode === mode && R.time - P.at < 0.06 && R.time >= P.at) return P;
  P.at = R.time; P.mode = mode;
  const m = P.mask.getContext('2d'), g = P.cv.getContext('2d'), d = caldLine(k)[G.mouth >> 1]; m.clearRect(0, 0, P.mask.width, P.mask.height); let any = 0;
  for (const t of arm) {
    const a = caldAlong(t) + hash2(t, 3, 5) * 1.6, s = mode === 'crust' ? 1 : Math.min(1, (C.f - a) / 1.6) * (G.ph === 'cool' ? clamp((a - C.c) / 2, 0, 1) : 1); if (s <= 0.05) continue;
    any = 1; const r = q * (0.35 + 0.72 * s) * (0.92 + 0.22 * hash2(t, 5, 9)); m.drawImage(P.disc, ((t % W) + 0.5 - P.x) * q - r, (((t / W) | 0) + 0.5 - P.y) * q - r, r * 2, r * 2);
  }
  P.any = any; if (!any) return null;
  const mip = A.mips.find((c) => c.width <= A.per * q * 1.5) || A.mips[A.mips.length - 1], sc = A.per * q / mip.width, run = (v) => (T) => { const M = new DOMMatrix(); M.translateSelf((d.dx * v * T * q) % (A.per * q), (d.dy * v * T * q) % (A.per * q)); return M.scaleSelf(sc, sc); };
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  const fill = (c, v, op, al) => { const pt = g.createPattern(c, 'repeat'), M = run(v)(R.time); M.scaleSelf(mip.width / c.width, mip.width / c.width); pt.setTransform(M); g.globalCompositeOperation = op; g.globalAlpha = al; g.fillStyle = pt; g.fillRect(0, 0, P.cv.width, P.cv.height); };
  fill(mip, mode === 'crust' ? 0 : 1.3, 'source-over', 1);
  if (mode === 'crust') for (let n = 0; n < 3; n++) fill(mip, 0, 'multiply', 1); // (only the brightest lines stay: thin cracks, added to the black rock)
  else { const hot = A.hot[0]; if (hot) { fill(hot, 2.1, 'lighter', 0.34); } g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1; g.fillStyle = 'rgba(70,16,0,0.35)'; g.fillRect(0, 0, P.cv.width, P.cv.height); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(P.mask, 0, 0);
  const b = P.glow.getContext('2d'); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, P.glow.width, P.glow.height); if (typeof b.filter === 'string') b.filter = 'blur(5px)'; b.drawImage(P.mask, 18, 18, P.w * 3, P.h * 3); b.filter = 'none'; b.globalCompositeOperation = 'source-in'; b.fillStyle = 'rgb(255,104,26)'; b.fillRect(0, 0, P.glow.width, P.glow.height);
  return P;
}
/** The arms that run or cool now: [arm, 'hot' or 'crust', how strong]. */
function caldArms() {
  const G = S.cald, C = caldR(), out = [];
  if (G.ph === 'flow' || G.ph === 'hold' || G.ph === 'cool') for (const k of [G.tube, G.tube + 2]) out.push([k, 'hot', 1]);
  else if (C.crust) { const a = 1 - (S.time - C.crust.at) / 50; if (a > 0) for (const k of [C.crust.tube, C.crust.tube + 2]) out.push([k, 'crust', 0.75 * a]); else C.crust = null; }
  return out;
}

/* ------------------------------------------------------------------ every frame */

/** Under everything that stands: the tubes' dark, the lava, the mountain, its waterfalls. */
function caldUnder(ctx, ox, oy, z, v0, v1) {
  const C = caldFlow(), W = S.W, near = (x, y, r) => x > v0.x - r && x < v1.x + r && y > v0.y - r && y < v1.y + r;
  ctx.save(); ctx.imageSmoothingEnabled = true;
  ctx.drawImage(caldDark(), ox, oy, W * z, W * z);
  for (const [k, mode, a] of caldArms()) { const P = caldLavaPic(k, mode); if (!P || !near(P.x + P.w / 2, P.y + P.h / 2, Math.max(P.w, P.h) / 2)) continue; ctx.globalAlpha = a; ctx.globalCompositeOperation = mode === 'crust' ? 'lighter' : 'source-over'; ctx.drawImage(P.cv, ox + P.x * z, oy + P.y * z, P.w * z, P.h * z); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  const M = caldMountain(); if (M) ctx.drawImage(M.cv, ox + M.x0 * z, oy + M.x0 * z, M.n * z, M.n * z);
  caldFalls(ctx, ox, oy, z, near);
  const vent = ART.vent; if (vent) for (const t of S.cald.vents) if (!S.bAt[t]) { const x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5; if (near(x, y, 2)) ctx.drawImage(vent.img, ox + (x - 0.75) * z, oy + (y - 0.75) * z, 1.5 * z, 1.5 * z); }
  ctx.restore();
}
/** A strip of falling water, once: pale streaks that repeat down it. */
function caldWater() {
  if (R.caldWater) return R.caldWater;
  const w = 48, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let n = 0; n < 5; n++) v += Math.sin(2 * Math.PI * ((n + 1) * y / h * (n % 2 ? 1 : 2) + hash2(x >> (n % 3), n, 61) * 1.0)) * (0.5 / (n + 1)); const e = Math.sin(Math.PI * (x + 0.5) / w), a = clamp((0.62 + 0.42 * v) * Math.min(1, e * 2.1), 0, 1), q = (y * w + x) * 4; d.data[q] = 214 + 41 * v; d.data[q + 1] = 238 + 17 * v; d.data[q + 2] = 240; d.data[q + 3] = a * 235; }
  g.putImageData(d, 0, 0); return (R.caldWater = c);
}
/** The waterfalls: down off the mountain into the head of each stream. */
function caldFalls(ctx, ox, oy, z, near) {
  const c = caldWater(), W = S.W, mid = W / 2, L = 2.7, w = 1.05; if (!S.cald.falls.some((f) => near(f[0], f[1], 4))) return;
  // (One fall for all of them: the water running down, narrow at its lip, thin at its edges.)
  const pic = R.caldFall || (R.caldFall = Object.assign(document.createElement('canvas'), { width: 72, height: 192 })), g = pic.getContext('2d'), off = (R.time * 105) % 128;
  g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 72, 192);
  for (let y = 0; y < 192; y += 6) { const f = y / 192, n = 20 + 24 * f + Math.sin(y * 0.21) * 2.5, v = ((y - off) % 128 + 128) % 128, h = Math.min(6, 128 - v); g.drawImage(c, 0, v, 48, h, 36 - n / 2, y, n, h); if (h < 6) g.drawImage(c, 0, 0, 48, 6 - h, 36 - n / 2, y + h, n, 6 - h); }
  g.globalCompositeOperation = 'destination-in'; const gr = g.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.16, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.8, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0.1)'); g.fillStyle = gr; g.fillRect(0, 0, 72, 192);
  for (const [i, j] of S.cald.falls) {
    const x = i + 0.5, y = j + 0.5; if (!near(x, y, 4)) continue;
    const a = Math.atan2(y - mid, x - mid);
    ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.rotate(a - Math.PI / 2); ctx.scale(z, z);
    ctx.drawImage(pic, -w * 0.75, -L + 0.35, w * 1.5, L); ctx.restore();
    const p = wxCloud('236,250,248'); // (the spray at its foot)
    for (let n = 0; n < 6; n++) { const k = (R.time * 0.5 + n / 6) % 1, s = (0.7 + k * 1.3) * z; ctx.globalAlpha = 0.5 * Math.sin(Math.PI * k); ctx.drawImage(p, ox + (x + Math.cos(a) * 0.3 + Math.sin(n * 2.4) * 0.45) * z - s / 2, oy + (y + Math.sin(a) * 0.3 - k * 0.5 + Math.cos(n * 2.4) * 0.3) * z - s / 2, s, s); }
    ctx.globalAlpha = 1;
  }
}
/** Steam from a hot place at (x, y), n puffs of it, r tiles wide as they start, rising up tiles. */
function caldSteam(ctx, ox, oy, z, x, y, n, r, up, a, pic, sp = 0.3) {
  for (let q = 0; q < n; q++) { const ph = hash2(Math.round(x * 7), Math.round(y * 7) + q, 71), k = (R.time * sp * (0.8 + 0.4 * ph) + ph + q / n) % 1, s = r * (0.6 + k * 1.9) * z; ctx.globalAlpha = a * Math.sin(Math.PI * Math.min(1, k * 1.15)) ; ctx.drawImage(pic, ox + (x + Math.sin(k * 5 + ph * 9) * 0.25 * r + k * 0.5 * r) * z - s / 2, oy + (y - k * up) * z - s / 2, s, s); }
}
/** With Weather on, a rainbow over the mountain when the rain has gone. */
function caldRainbow(ctx, ox, oy, z) {
  if (!weatherOn() || S.event) return;
  const C = caldR(), now = S.time; let age = C.bow === undefined ? -1 : now - C.bow; const w = weatherAt(now);
  if (w && w.kind === 'rain') { C.bow = w.k < 0.55 && w.x > 20 ? C.bow ?? now : undefined; age = C.bow === undefined ? -1 : now - C.bow; } else if (C.bow === undefined && (C.bowAt === undefined || Math.abs(now - C.bowAt) > 5)) { C.bowAt = now; for (let k = 4; k <= 60 && !(C.bow !== undefined); k += 4) { const v = now - k > 0 && weatherAt(now - k); if (v && v.kind === 'rain') C.bow = now - k; } age = C.bow === undefined ? -1 : now - C.bow; }
  if (age < 0 || age > 75) { if (age > 75) C.bow = undefined; return; }
  const a = 0.17 * clamp(age / 10, 0, 1) * clamp((75 - age) / 20, 0, 1) * (1 - fxNight()); if (a < 0.004) return;
  const W = S.W, r = W * 0.42, x = ox + W * 0.5 * z, y = oy + W * 0.66 * z;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.scale(1, 1);
  const g = ctx.createRadialGradient(x, y, r * 0.86 * z, x, y, r * z), c = [[0, 'rgba(150,60,255,0)'], [0.14, 'rgb(140,70,255)'], [0.3, 'rgb(50,110,255)'], [0.46, 'rgb(40,210,150)'], [0.6, 'rgb(170,240,60)'], [0.74, 'rgb(255,220,50)'], [0.87, 'rgb(255,80,50)'], [1, 'rgba(255,40,60,0)']]; for (const [p, q] of c) g.addColorStop(p, q);
  // (It fades out toward its feet: the arc is drawn in slices.)
  for (let n = 0; n < 40; n++) { const q0 = Math.PI + n / 40 * Math.PI, q1 = q0 + Math.PI / 40 + 0.002, e = Math.sin((n + 0.5) / 40 * Math.PI); ctx.globalAlpha = a * Math.min(1, e * 1.6); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * z, q0, q1); ctx.arc(x, y, r * 0.86 * z, q1, q0, true); ctx.fill(); }
  ctx.restore();
}
/** Over everything that stands: the rock over the tubes, the lava's light, steam, and the mist on the rim. */
function caldOver(ctx, ox, oy, z, v0, v1) {
  const G = S.cald, C = caldR(), near = (x, y, r) => x > v0.x - r && x < v1.x + r && y > v0.y - r && y < v1.y + r, night = fxNight(), still = (LESS_MOTION && LESS_MOTION.matches) || gfxStep() === 'saver';
  const white = wxCloud(night > 0.6 ? '118,136,150' : (typeof duskSteamRgb === 'function' && duskSteamRgb()) || '238,244,242'), glow = glowSprite('#ff7a22');
  ctx.save(); ctx.imageSmoothingEnabled = true;
  // The tubes: lit from inside before a surge; the next one glows a little all the time.
  const wait = G.at - S.time, arms = [G.tube, G.tube + 2];
  if (G.ph === 'calm' || G.ph === 'warn') {
    const k = G.ph === 'warn' ? 0.5 + 0.35 * clamp(1 - wait / CALD.warn, 0, 1) + 0.15 * Math.sin(R.time * 5) : 0.16 + 0.14 * clamp(1 - wait / CALD.gap[1], 0, 1);
    ctx.globalCompositeOperation = 'lighter';
    for (const a of arms) caldLine(a).forEach((p, n) => { if (n > G.mouth + 1 || n % 2 || !near(p.x, p.y, 4)) return; const r = (2.6 + (n >= G.mouth - 1 ? 1 : 0)) * z; ctx.globalAlpha = k * (0.30 + 0.35 * night) * (0.8 + 0.2 * Math.sin(R.time * 1.7 + n)); ctx.drawImage(glow, ox + p.x * z - r, oy + p.y * z - r, r * 2, r * 2); });
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const [k, mode, a] of caldArms()) { const P = C['pic' + k]; if (!P || !P.any) continue; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (mode === 'hot' ? 0.2 + 0.16 * night : 0.06 + 0.16 * night); ctx.drawImage(P.glow, ox + (P.x - 6) * z, oy + (P.y - 6) * z, (P.w + 12) * z, (P.h + 12) * z); if (night > 0.02) { if (mode === 'hot') ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a * night * 0.92; ctx.drawImage(P.cv, ox + P.x * z, oy + P.y * z, P.w * z, P.h * z); } ctx.globalCompositeOperation = 'source-over'; }
  // The rock over the tubes: clear glass over a robot or the mouse.
  const roofs = caldRoofs(), ms = typeof UI !== 'undefined' && UI.mouse && UI.mouse.x !== undefined ? viewToWorld(UI.mouse.x, UI.mouse.y) : null;
  for (const f of roofs) {
    if (!near(f.x, f.y, f.r)) continue;
    const on = (x, y) => Math.abs((x - f.x) * f.dx + (y - f.y) * f.dy) < f.wide / 2 + 0.5 && Math.abs((y - f.y) * f.dx - (x - f.x) * f.dy) < f.span - 0.6;
    const clear = (ms && on(ms.x, ms.y)) || S.bots.some((u) => !u.dead && !u.inside && on(u.x, u.y) && !(typeof seaUnseen === 'function' && seaUnseen(u)));
    f.a += ((clear ? 0.34 : 1) - f.a) * 0.12;
    ctx.globalAlpha = 0.6 * f.a; ctx.drawImage(f.sh, ox + (f.x - f.r + 0.4) * z, oy + (f.y - f.r + 0.5) * z, f.r * 2 * z, f.r * 2 * z);
    ctx.globalAlpha = f.a; if (night > 0.02) { ctx.drawImage(f.cv, ox + (f.x - f.r) * z, oy + (f.y - f.r) * z, f.r * 2 * z, f.r * 2 * z); ctx.globalAlpha = 0.8 * night * f.a; ctx.drawImage(f.sh, ox + (f.x - f.r) * z, oy + (f.y - f.r) * z, f.r * 2 * z, f.r * 2 * z); } else ctx.drawImage(f.cv, ox + (f.x - f.r) * z, oy + (f.y - f.r) * z, f.r * 2 * z, f.r * 2 * z);
  }
  // Where the lava meets the sea: a wall of steam.
  if (G.ph !== 'calm' && G.ph !== 'warn') for (const k of arms) { const P = caldLine(k), n0 = G.len - 5; if (C.f < n0) continue; const p = P[G.len - 1]; if (!near(p.x, p.y, 9)) continue; const s = clamp((C.f - n0) / 4, 0, 1) * (G.ph === 'cool' ? clamp((G.len + 4 - C.c) / 6, 0.15, 1) : 1); for (const t of cald().arm[k]) { // (along its edge in the water)
    const a = caldAlong(t), i = t % S.W, j = (t / S.W) | 0; if (a < G.mouth + 6 || hash2(t, 4, 8) > (still ? 0.3 : 0.75) || ![t + 1, t - 1, t + S.W, t - S.W].some((u) => S.terrain[u] === T_WATER)) continue;
    caldSteam(ctx, ox, oy, z, i + 0.5 + p.dx * 0.6, j + 0.5 + p.dy * 0.6, 4, 1.25, 3.6, 0.6 * s, white, 0.16 + 0.08 * hash2(t, 6, 8));
  } }
  // The rim's vents, and a little steam off the crater's lake.
  for (const t of G.vents) { const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5; if (near(x, y, 4)) caldSteam(ctx, ox, oy, z, x, y, still ? 2 : S.bAt[t] ? 4 : 9, S.bAt[t] ? 0.3 : 0.42, 2.3, 0.5, white, 0.3); }
  caldRainbow(ctx, ox, oy, z);
  // The mist.
  if (!C.mist) { C.mist = []; for (let t = 0; t < G.kind.length; t++) if (G.kind[t] === CALD_K.rim && hash2(t, 8, 3) < 0.45) C.mist.push([(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, hash2(t, 9, 3)]); }
  const fog = wxCloud(night > 0.6 ? '92,110,122' : '206,220,216');
  for (const [x, y, h] of C.mist) { if (!near(x, y, 4)) continue; const T = still ? h * 9 : R.time * 0.11 + h * 20, s = (4.2 + 1.6 * h) * z; let own = 0; for (let j = -1; j <= 1 && !own; j++) for (let i = -1; i <= 1; i++) { const a = Math.floor(x) + i, b = Math.floor(y) + j; if (inMap(a, b) && S.bAt[tIdx(a, b)]) own = 1; } // (thin where a building stands)
    ctx.globalAlpha = (0.34 + 0.15 * Math.sin(T * 1.3 + h * 7)) * (own ? 0.3 : 1); ctx.drawImage(fog, ox + (x + Math.sin(T) * 1.1) * z - s / 2, oy + (y + Math.cos(T * 0.7) * 0.5) * z - s * 0.36, s, s * 0.72); }
  ctx.restore();
}

/* ------------------------------------------------------------------ menus, minimap preview, words */

/** Its small picture in the menus: the island, its black beaches, the mountain, the tubes and the lava in the middle. */
function caldThumb(D) {
  const { ctx, x0, y0, mw, mh, X, Y } = D, k = Math.min(mw, mh) / 2, N = 72;
  const g = ctx.createLinearGradient(x0, y0, x0 + mw, y0 + mh); g.addColorStop(0, '#12454f'); g.addColorStop(1, '#0c333d'); ctx.fillStyle = g; ctx.fillRect(x0, y0, mw, mh);
  const ring = (r, wob, col) => { ctx.beginPath(); for (let n = 0; n <= N; n++) { const a = n / N * 2 * Math.PI, q = r * (1 + wob * (Math.sin(a * 4 + 0.6) * 0.6 + Math.sin(a * 12) * 0.4)) * k, x = X(0.5) + Math.cos(a) * q, y = Y(0.5) + Math.sin(a) * q; if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); ctx.fillStyle = col; ctx.fill(); };
  ring(0.91, 0.05, '#2f9a9a'); ring(0.86, 0.05, '#24262c'); ring(0.72, 0.07, '#1f6a34');
  ctx.strokeStyle = '#2b2a2e'; ctx.lineWidth = Math.max(1.5, k * 0.13); ctx.beginPath(); ctx.moveTo(X(0.5) - k * 0.84, Y(0.5)); ctx.lineTo(X(0.5) + k * 0.84, Y(0.5)); ctx.moveTo(X(0.5), Y(0.5) - k * 0.84); ctx.lineTo(X(0.5), Y(0.5) + k * 0.84); ctx.stroke();
  ring(0.47, 0.09, '#123f22'); ring(0.3, 0.06, '#4f7d5e'); ring(0.2, 0.03, '#201a1a'); ring(0.1, 0.08, '#ff7a1e'); ring(0.055, 0.08, '#ffd257');
}
/** A generated map's picture (js/ui.js flatPreview, previewTiles), s pixels a tile: what its own ground looks like. */
function caldPreview(g, m, s) {
  const K = CALD_K, W = m.W, c = m.cald; g.save();
  const col = { [K.sand]: '#2c2e35', [K.flow]: '#33292a', [K.crater]: '#2c2424', [K.rock]: '#15452a', [K.rim]: '#5d8a6b', [K.lake]: '#ff8a26' };
  for (let t = 0; t < c.kind.length; t++) { const q = col[c.kind[t]]; if (!q || (m.res[t] && c.kind[t] !== K.lake)) continue; g.globalAlpha = c.kind[t] === K.rim ? 0.75 : 1; g.fillStyle = q; g.fillRect((t % W) * s, ((t / W) | 0) * s, s, s); }
  g.restore();
}
/** Seconds until the next surge reaches the tubes, and which tube: [0 or 1, s], or [k, 0] while it runs. */
function caldNext() { const G = S.cald; return [G.tube, G.ph === 'calm' || G.ph === 'warn' ? Math.max(0, Math.ceil(G.at - S.time)) : 0]; }
/** What the mouse is over, where the map has something of its own: [key, name, what it says], or null. */
function caldTip(i, j) {
  const G = S.cald, t = tIdx(i, j), k = G.kind[t];
  if (caldVent(t)) return ['cald-vent', 'Steam vent', 'Build a Thermal Plant here: it makes Fuel from the steam.'];
  if (G.flow[t]) {
    const [tube, left] = caldNext(), mine = caldArm(t) % 2 === tube, name = caldTubed(t) ? 'Lava tube' : 'Lava channel';
    if (caldHot(t)) return ['cald-hot', 'Lava', 'It destroys any robot it reaches. It cools soon and leaves deposits.'];
    if (S.res[t]) return null;
    return ['cald-tube' + (mine ? left : ''), name, mine ? left ? `The next surge runs here in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}.` : 'Lava is running through this tube now.' : 'The next surge runs through the other tube. This one is safe for now.'];
  }
  if (S.res[t]) return null;
  if (k === CALD_K.rim) return ['cald-mist', 'Misty rim', `Robots up here are only seen from ${CALD.sight} tiles away.`];
  if (k === CALD_K.lake) return ['cald-lake', 'Lava lake', 'Nothing can cross it.'];
  return null;
}
/** The card at the top while a surge is on its way or running: which tube, how long, and Go (js/skies-draw.js updateStormCard). */
function caldCard(el) {
  const G = S.cald, ph = G.ph, key = ph === 'calm' ? '' : 'cald' + ph + G.n;
  if (!key || ph === 'cool') { if (!el.hidden) { el.hidden = true; el.dataset.key = ''; } return; }
  if (el.dataset.key !== key && !pressIn(el)) {
    el.dataset.key = key;
    const L = getE(S.players[ME] && S.players[ME].lander), a = [G.tube, G.tube + 2].map(caldMouth).sort((u, v) => (L ? dist2(u.x, u.y, L.x, L.y) - dist2(v.x, v.y, L.x, L.y) : 0))[0];
    el.innerHTML = `<div class="st-row"><div class="ev-head"><span class="ev-dot" style="background:#ff8a2b;color:#ff8a2b"></span><b>${ph === 'warn' ? 'Lava surge coming' : 'Lava surge'}</b><span class="ev-time" data-cald></span></div><div class="ev-deal"><span class="ev-desc">The tube from ${CALD_WAYS[G.tube]}. ${ph === 'warn' ? 'Robots inside will be destroyed.' : 'It leaves new deposits when it cools.'}</span><button class="btn small" data-go>Go</button></div></div>`;
    el.querySelector('[data-go]').onclick = () => { sfx('click'); centerOn(a.x, a.y); };
  }
  const q = el.querySelector('[data-cald]'), v = ph === 'warn' ? `in ${skyMmss(Math.max(0, G.at - S.time))}` : 'here now'; if (q && q.textContent !== v) q.textContent = v;
  el.hidden = false;
}

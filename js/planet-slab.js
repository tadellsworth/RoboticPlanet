'use strict';
/*
 * The planet on the setup screen as a slab of land seen at a tilt (the owner's look B, Dec 29 2026): cliffs, rock and trees
 * stand up, water lies low, the front shows the cut rock, a colony's place has a beam of light. It is the map itself
 * (generateMap's), painted from the same tile colours as the flat picture (previewTiles, js/ui.js) and the biome's own
 * textures and deposits, in one small sheet a biome (art/planet, tools/planet-art.py). Cloud shadows, glints on the water and a pulse at each place are drawn over
 * the finished picture, 20 times a second, only while it is on show.
 *
 * renderPreview (js/ui.js) calls planetSlab for any picture large enough; if anything here fails, it draws the flat one. A biome's sheet that
 * can't be had (the site's host turns a browser away after many requests) is no failure: another one's grain stands in under the biome's own
 * colors, and the picture is drawn again once the sheet comes (slabGet, slabAgain).
 */
const SLAB = {
  min: 190, // pixels: a smaller box gets the flat picture
  detail: 460000, // about how many points of land are worked out, whatever the map's size
  far: 0.74, // how wide the far edge is beside the near one
  step: 1.15, // how high a level of ground stands, in tiles
  own: { geode: 'hollow', storm: 'polar', salt: 'desert', blackrock: 'hollow' }, // maps with a look of their own: whose textures grain it
  late: 4000, tries: 6, // ms to wait for a sheet before one stands in, and how often it's asked for again
  had: null, // the last sheet that came
  sheets: new Map(), again: new Set(), live: new Map(), timer: 0,
};

/** Biome b's sheet: { d: its pixels, img, avg: [ground, rock, water] } (a promise; fails when it can't be had). */
function slabSheet(b) {
  if (!SLAB.sheets.has(b)) {
    const p = new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('no picture: planet/' + b)); im.src = window.PLANET_ART ? window.PLANET_ART[b] : `art/planet/${b}.webp`; }).then((im) => {
      const c = document.createElement('canvas'); c.width = 768; c.height = 352;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, 768, 256).data, avg = [0, 1, 2].map((q) => { const a = [0, 0, 0]; let n = 0; for (let y = 0; y < 256; y += 5) for (let x = 0; x < 256; x += 5) { const o = (y * 768 + q * 256 + x) * 4; for (let k = 0; k < 3; k++) a[k] += d[o + k]; n++; } return a.map((v) => Math.max(8, v / n)); });
      return (SLAB.had = { d, img: c, avg });
    });
    p.catch(() => SLAB.sheets.delete(b)); // (asked for again next time)
    SLAB.sheets.set(b, p);
  }
  return SLAB.sheets.get(b);
}

/** Biome b's sheet, or one that stands in for it (stand: true) while it can't be had. */
async function slabGet(b) {
  const p = slabSheet(b); let t = 0;
  try { return await Promise.race([p, new Promise((ok, no) => { t = setTimeout(() => no(new Error('slow')), SLAB.late); })]); } catch (e) { slabAgain(b); } finally { clearTimeout(t); }
  if (SLAB.had) return { ...SLAB.had, stand: true };
  const c = document.createElement('canvas'); c.width = 768; c.height = 352; // (not one of them here yet: plain grain, deposits as dots)
  const d = new Uint8ClampedArray(768 * 256 * 4); for (let y = 0; y < 256; y++) for (let x = 0; x < 768; x++) { const v = 96 + 40 * hash2(x, y, 81) + 40 * slabNoise((x & 255) / 9, y / 9, 82), o = (y * 768 + x) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; }
  return { d, img: null, avg: [0, 1, 2].map(() => [136, 136, 136]), stand: true };
}
/** Ask for b's sheet till it comes, less and less often, then draw again what is waiting for it. */
async function slabAgain(b) {
  if (SLAB.again.has(b)) return;
  SLAB.again.add(b); let got = false;
  for (let k = 0; k < SLAB.tries && !got; k++) { if (k) await new Promise((ok) => setTimeout(ok, 1000 * 2 ** k)); got = await slabSheet(b).then(() => true, () => false); }
  SLAB.again.delete(b);
  if (got) for (const [cv, L] of [...SLAB.live]) if (L.want === b && cv.isConnected) planetSlab(cv, L.m, L.p).catch(() => {});
}

const slabEase = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function slabNoise(x, y, k) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
  return (hash2(i, j, k) * (1 - a) + hash2(i + 1, j, k) * a) * (1 - b) + (hash2(i, j + 1, k) * (1 - a) + hash2(i + 1, j + 1, k) * a) * b;
}

/** The land in points, s to a tile: colour, height in tiles, water and empty space. Works a slice at a time (`rest`), so the menu never stops. */
async function slabLand(m, p, sheet, s, rest) {
  const W = m.W, H = m.H, w = W * s, h = H * s, N = w * h, T = m.terrain, E = m.elev, F = m.fert, Rp = m.ramp;
  const space = ringShape(p.st.shape || 0), tiles = previewTiles(m, p), lava = p.st.biome === 'volcanic' && !mapLook(p.st.shape || 0), own = !tiles.mixed && !sheet.stand;
  const K = m.stilt ? (t) => m.stilt.k[Math.floor(((t / W) | 0) / 4) * m.stilt.cw + Math.floor((t % W) / 4)] : null, deck = K && ((t) => K(t) === 3 || K(t) === 4);
  const isW = (t) => (deck ? !deck(t) : T[t] === T_WATER), kind = new Uint8Array(W * H); // 0 land, 1 water, 2 rock, 3 chasm
  for (let t = 0; t < W * H; t++) kind[t] = isW(t) ? 1 : deck ? 0 : T[t] === T_ROCK ? 2 : T[t] === T_CHASM ? 3 : 0;
  // Where each point looks: its tile, pushed about a little so that no edge runs along the grid (a station's deck stays straight).
  const U = new Float32Array(N), V = new Float32Array(N), wob = space || deck ? 0 : 0.55;
  for (let y = 0; y < h; y++) { if (y % 64 === 63) await rest(); for (let x = 0; x < w; x++) {
    const n = y * w + x, a = x / s, b = y / s;
    U[n] = clamp(a + 0.5 / s - 0.5 + (wob ? (slabNoise(a / 1.1, b / 1.1, 5) - 0.5) * wob : 0), 0, W - 1.001);
    V[n] = clamp(b + 0.5 / s - 0.5 + (wob ? (slabNoise(a / 1.1, b / 1.1, 6) - 0.5) * wob : 0), 0, H - 1.001);
  } }
  await rest();
  /** A tile's yes or no (or amount) as a smooth field over the points. */
  const field = (get) => {
    const G = new Float32Array(W * H), a = new Float32Array(N); let any = false;
    for (let t = 0; t < W * H; t++) if ((G[t] = get(t))) any = true;
    if (!any) return null;
    for (let n = 0; n < N; n++) { const i = U[n] | 0, j = V[n] | 0, f = U[n] - i, g = V[n] - j, q = j * W + i, sx = f * f * (3 - 2 * f), sy = g * g * (3 - 2 * g); a[n] = (G[q] * (1 - sx) + G[q + 1] * sx) * (1 - sy) + (G[q + W] * (1 - sx) + G[q + W + 1] * sx) * sy; }
    return a;
  };
  const top = Math.max(1, ...E), lev = [];
  for (let q = 1; q <= top; q++) { const f = field((t) => (E[t] >= q && !Rp[t] ? 1 : 0)); if (f) lev.push(f); await rest(); }
  await rest();
  const ramp = field((t) => (Rp[t] ? 1 : 0)), low = ramp && field((t) => E[t]);
  await rest();
  const wat = field((t) => (kind[t] === 1 ? 1 : 0)), rock = field((t) => (kind[t] === 2 ? 1 : 0));
  await rest();
  const gap = field((t) => (kind[t] === 3 ? 1 : 0)), fert = F && field((t) => (F[t] && kind[t] === 0 ? 1 : 0));
  await rest();
  const deep = wat && slabBlur(wat, w, h, s * 2);
  await rest();
  const hgt = new Float32Array(N), UP = SLAB.step;
  for (let n = 0; n < N; n++) {
    if (n % 50000 === 49999) await rest();
    const x = (n % w) / s, y = ((n / w) | 0) / s; let z = deck ? UP : 0;
    for (const f of lev) z += UP * slabEase(0.41, 0.59, f[n]);
    if (ramp && ramp[n] > 0.35) { const r = slabEase(0.35, 0.65, ramp[n]); z = z * (1 - r) + UP * low[n] * r; }
    if (wat) { const a = slabEase(0.42, 0.6, wat[n]); z = z * (1 - a) - 0.45 * a; }
    if (rock && !m.brock) { const a = slabEase(0.4, 0.62, rock[n]); if (a) z += a * (space ? 0.8 : 0.7 + 1.5 * (1 - Math.abs(2 * slabNoise(x / 2.3, y / 2.3, 11) - 1)) * slabEase(0.5, 1, rock[n]) + 0.55 * (1 - Math.abs(2 * slabNoise(x / 0.9, y / 0.9, 12) - 1))); }
    if (gap && !space) { const a = slabEase(0.44, 0.56, gap[n]); z = z * (1 - a) - 3 * a; }
    hgt[n] = z + (space || deck ? 0 : 0.09 * slabNoise(x * 0.8, y * 0.8, 21));
  }
  await rest();
  // The Giant Forest's crowns stand over the ground; the Geode's walls and light are laid on it.
  const crown = m.forest ? new Float32Array(N) : null;
  if (crown) for (const [cx, cy, r0] of m.forest.trees) {
    const r = r0 * 0.8;
    for (let y = Math.max(0, Math.floor((cy - r) * s)); y < Math.min(h, (cy + r) * s); y++) for (let x = Math.max(0, Math.floor((cx - r) * s)); x < Math.min(w, (cx + r) * s); x++) {
      const d = Math.hypot(x / s - cx, y / s - cy) / r, e = d + (slabNoise(x / s * 1.6, y / s * 1.6, 51) - 0.5) * 0.35; if (e >= 1) continue;
      const n = y * w + x, z = 1 + 2 * Math.sqrt(1 - Math.max(0, e) ** 2) + 0.5 * slabNoise(x / s * 2.2, y / s * 2.2, 52); if (z > crown[n]) crown[n] = z;
    }
  }
  if (crown) for (let n = 0; n < N; n++) hgt[n] += crown[n];
  let over = null;
  // Blackrock: the rock stands high round the caverns, in broken black stones with white quartz in the seams between them.
  if (m.brock) {
    over = new Uint8ClampedArray(N * 4);
    for (let n = 0; n < N; n++) {
      if (n % 20000 === 19999) await rest();
      const a = slabEase(0.4, 0.6, rock[n]); if (a <= 0) continue;
      const [e, z, q] = brockStone((n % w) / s / 5, ((n / w) | 0) / s / 5), v = slabEase(0.6, 0.84, e) * Math.sqrt(q) * slabEase(0.55, 0.9, rock[n]), o = n * 4, f = (34 + 44 * z) * (1 - 0.45 * e);
      hgt[n] += a * (1.3 + 2.1 * z - 0.5 * e * e * (1 - v) + 0.16 * slabNoise((n % w) / s * 2.4, ((n / w) | 0) / s * 2.4, 12));
      over[o] = f * (1 - v) + 226 * v; over[o + 1] = f * 1.02 * (1 - v) + 228 * v; over[o + 2] = f * 1.12 * (1 - v) + 232 * v; over[o + 3] = 255 * a;
    }
  }
  if (m.geode) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); geodePreview(g, m, s); over = g.getImageData(0, 0, w, h).data; }
  await rest();
  // Colour: the tile's own (each point takes only from tiles of its kind, so nothing bleeds over a shore), grained by the biome's texture.
  const col = new Float32Array(N * 3), D = sheet.d, C = tiles.col, gk = 256 / (space ? 16 : 11) / s, ck = 256 / 9 / s, wk = 256 / 14 / s;
  for (let y = 0; y < h; y++) {
    if (y % 24 === 23) await rest();
    for (let x = 0; x < w; x++) {
      const n = y * w + x, i = U[n] | 0, j = V[n] | 0, f = U[n] - i, g = V[n] - j, q0 = j * W + i;
      const kd = wat && wat[n] > 0.5 ? 1 : gap && gap[n] > 0.5 ? 3 : rock && rock[n] > 0.5 ? 2 : 0;
      let r = 0, gg = 0, b = 0, sum = 0;
      for (let k = 0; k < 4; k++) { const t = q0 + (k & 1) + (k > 1 ? W : 0); if (kind[t] !== kd) continue; const a = (k & 1 ? f : 1 - f) * (k > 1 ? g : 1 - g) + 0.001; r += C[t * 3] * a; gg += C[t * 3 + 1] * a; b += C[t * 3 + 2] * a; sum += a; }
      if (!sum) { const t = q0 + (f > 0.5 ? 1 : 0) + (g > 0.5 ? W : 0); r = C[t * 3]; gg = C[t * 3 + 1]; b = C[t * 3 + 2]; sum = 1; }
      const tc = [r / sum, gg / sum, b / sum], e1 = x < w - 1 ? n + 1 : n, e0 = x ? n - 1 : n, s1 = y < h - 1 ? n + w : n, s0 = y ? n - w : n, gx = hgt[e1] - hgt[e0], gy = hgt[s1] - hgt[s0], steep = Math.hypot(gx, gy) * s / 2;
      const oG = (((y * gk) & 255) * 768 + ((x * gk) & 255)) * 4, oC = (((y * ck) & 255) * 768 + 256 + ((x * ck) & 255)) * 4, oW = (((y * wk) & 255) * 768 + 512 + ((x * wk) & 255)) * 4;
      const wa = kd === 1 ? 1 : 0, bare = Math.max(kd === 2 ? 1 : 0, slabEase(0.9, 2.6, steep) * 0.85), lit = 1 + clamp((gx * 0.75 + gy) * s * 0.16, -0.5, 0.45) * (wa ? 0 : 1), patch = space ? 1 : 0.88 + 0.24 * slabNoise(x / s / 7, y / s / 7, 31), fe = fert ? slabEase(0.4, 0.6, fert[n]) : 0;
      for (let k = 0; k < 3; k++) {
        let c;
        if (wa) {
          const d = slabEase(0.35, 1, deep[n]), sh = 1 - slabEase(0, 0.55, d), tx = D[oW + k];
          c = lava ? tx * 1.1 : (0.55 + 0.45 * tx / sheet.avg[2][k]) * tc[k] * (1.3 - 0.5 * d) * (1 - 0.55 * sh) + [96, 176, 178][k] * 0.6 * sh;
          c += ((lava ? [255, 190, 90][k] : 235) - c) * Math.max(0, 1 - Math.abs(wat[n] - 0.55) / 0.05) * 0.4;
        } else {
          const tx = D[oG + k], cr = D[oC + k] / sheet.avg[1][k]; c = tx / sheet.avg[0][k] * tc[k]; if (own && !fe && kd === 0) c = c * 0.5 + tx * 0.5 * (space ? 0.62 : 1);
          c *= patch; if (bare) c = c * (1 - bare) + cr * (kd === 2 ? tc[k] : tiles.rock[k]) * 1.05 * bare;
          if (kd === 3) c = tc[k] * 0.9;
          c *= lit;
        }
        if (crown && crown[n]) c = [58, 104, 52][k] * (0.55 + 0.75 * slabNoise(x / s * 2.6, y / s * 2.6, 53)) * lit;
        if (over && over[n * 4 + 3]) { const a = over[n * 4 + 3] / 255; c = c * (1 - a) + over[n * 4 + k] * (m.brock ? Math.max(lit, over[n * 4] / 260) * (0.55 + 0.45 * D[oC + k] / sheet.avg[1][k]) : 1) * a; }
        col[n * 3 + k] = c;
      }
    }
  }
  await rest();
  // The sun stands low in the upper left: each point looks toward it for anything higher.
  for (let y = 0; y < h; y++) { if (y % 64 === 63) await rest(); for (let x = 0; x < w; x++) {
    const n = y * w + x; let sh = 0;
    for (let q = 1; q < s * 3; q++) { const X = (x - q * 0.7) | 0, Y = y - q; if (X < 0 || Y < 0) break; const d = hgt[Y * w + X] - hgt[n] - q / s * 0.85; if (d * 3 > sh) { sh = d * 3; if (sh >= 1) break; } }
    if (sh > 0) { const f = 1 - 0.42 * Math.min(1, sh); col[n * 3] *= f; col[n * 3 + 1] *= f; col[n * 3 + 2] *= Math.min(1, f * 1.04); }
  } }
  await rest();
  return { w, h, s, hgt, col, wat, gap: space ? gap : null, space, deck: !!deck };
}
/** `a` softened over r points each way. */
function slabBlur(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length), d = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[y * w + x] = s / d; s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / d; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}

/** The places on the planet: each colony's, and in Horde the Maw's: { x, y, col, r (tiles) }. */
function slabPlaces(m, p) {
  const pair = !!p.pair, n = p.bare ? 0 : pair ? 2 : p.mode === 'colony' ? 1 : p.st.players, L = [];
  for (let q = 0; q < n; q++) if (m.bases[q]) L.push({ x: m.bases[q].x, y: m.bases[q].y, col: (p.colors && p.colors[q]) || PLAYER_COLORS[q] || '#ffffff', r: 8 });
  if ((p.horde ?? UI.menu.mode === 'horde') && m.bases[1]) { const b = pair && m.bases[3] ? { x: (m.bases[2].x + m.bases[3].x) / 2, y: (m.bases[2].y + m.bases[3].y) / 2 } : m.bases[1]; L.push({ x: b.x, y: b.y, col: WILD_COLOR, r: 6, maw: true }); }
  return L;
}

/** Draw map m (settings p) as a slab on canvas cv; resolves once it shows, or was overtaken by a newer picture; fails when it can't. */
async function planetSlab(cv, m, p) {
  if (m.brock && !m.brock.laid) m = brockLaid(m, p); // (Blackrock: js/blackrock-ui.js)
  const job = SLAB.live.get(cv)?.job + 1 || 1, now = { job, cv }; SLAB.live.set(cv, now);
  const stale = () => SLAB.live.get(cv) !== now, OVER = new Error('overtaken');
  let t0 = performance.now();
  let slice = 14; // milliseconds at a time; longer on a machine whose every frame is slow, or it would take for ever
  const rest = async () => { const a = performance.now(); if (a - t0 > slice) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); slice = clamp((t0 - a) * 1.5, 14, 160); } if (stale()) throw OVER; };
  try {
    const shape = p.st.shape || 0, station = ringShape(shape) && !SHAPE_PRESETS[shape].asteroids, look = mapLook(shape), want = station ? 'deck' : m.region ? 'desert' : SLAB.own[look] || look || p.st.biome || 'desert', sheet = await slabGet(want);
    if (sheet.stand) Object.assign(now, { want, m, p });
    if (stale()) return;
    t0 = performance.now();
    const [bw, bh] = cv.box || [cv.clientWidth, cv.clientHeight], dpr = Math.min(2, window.devicePixelRatio || 1), W = m.W, H = m.H;
    if (!bw || !bh) { SLAB.live.delete(cv); return; }
    const s = clamp(Math.round(Math.sqrt(SLAB.detail / (W * H))), 2, 12), L = await slabLand(m, p, sheet, s, rest);
    // Where each row of the land comes to lie: the far ones narrower and closer together.
    const PW = Math.round(bw * dpr), PH = Math.round(bh * dpr), room = PH - 64 * dpr, k = Math.min((PW - 16 * dpr) / W, room / (H * 0.62 * 0.87)), flat = clamp(room / (H * k * 0.87), 0.62, 0.95), ry = new Float32Array(L.h), rf = new Float32Array(L.h);
    let Y = 0; for (let y = 0; y < L.h; y++) { rf[y] = SLAB.far + (1 - SLAB.far) * y / L.h; ry[y] = Y; Y += rf[y] * flat * k / s; }
    const y0 = (PH - Y) / 2 + 9 * dpr, zk = Math.min(k * 0.95, 11 * dpr), thick = Math.min(k * (L.space ? 3 : 4.2), 30 * dpr), D = sheet.d;
    for (let y = 0; y < L.h; y++) ry[y] += y0;
    const base = document.createElement('canvas'); base.width = PW; base.height = PH;
    const g = base.getContext('2d'), img = g.createImageData(PW, PH), px = img.data, shine = document.createElement('canvas'); shine.width = PW; shine.height = PH;
    const sg = shine.getContext('2d'), sim = L.wat ? sg.createImageData(PW, PH) : null; let wet = false;
    // Each column of the picture from the nearest row back, drawing only what shows above what stands in front.
    for (let X = 0; X < PW; X++) {
      if (X % 24 === 23) await rest();
      let top = PH, open = true; // (open: nothing in front of this row, so its edge shows)
      for (let y = L.h - 1; y >= 0; y--) {
        const f = rf[y], u = (X - PW / 2) / (f * k / s) + L.w / 2; if (u < 0 || u >= L.w) { open = true; continue; }
        const n = y * L.w + (u | 0); if (L.gap && L.gap[n] > 0.5) { open = true; continue; }
        const z = L.hgt[n], sy = Math.round(ry[y] - z * zk * f), r = L.col[n * 3], gr = L.col[n * 3 + 1], b = L.col[n * 3 + 2];
        if (open) {
          open = false; const bot = Math.min(top, Math.round(ry[y] + thick * f)), sea = L.wat && L.wat[n] > 0.5;
          for (let q = Math.max(0, sy); q < bot; q++) {
            const d = (q - sy) / (bot - sy + 1), o = (q * PW + X) * 4, oC = ((((q - sy) / dpr * 2.2) & 255) * 768 + (station ? 0 : 256) + ((u / s * 26) & 255)) * 4, e = 0.8 - 0.55 * d;
            for (let c = 0; c < 3; c++) px[o + c] = (sea && d < 0.45 ? [r, gr, b][c] * 0.75 : station ? [52, 60, 74][c] * (D[oC + c] / sheet.avg[0][c]) * (d < 0.14 ? 1.7 : 1.15) : L.space ? 30 + 70 * (1 - d) * D[oC + c] / sheet.avg[1][c] : (D[oC + c] * 0.75 + [r, gr, b][c] * 0.35 * D[oC + c] / sheet.avg[1][c])) * e;
            px[o + 3] = 255;
          }
          if (sy < top) { top = sy; }
        }
        if (sy < top) {
          const wall = top - sy > 3, w1 = L.wat && L.wat[n] > 0.52;
          for (let q = Math.max(0, sy); q < top; q++) { const o = (q * PW + X) * 4, e = wall ? 1 - 0.3 * (q - sy) / (top - sy) : 1; px[o] = r * e; px[o + 1] = gr * e; px[o + 2] = b * e; px[o + 3] = 255; if (w1) { sim.data[o + 3] = 255; wet = true; } }
          top = sy;
        }
      }
    }
    if (stale()) return;
    const land = document.createElement('canvas'); land.width = PW; land.height = PH; land.getContext('2d').putImageData(img, 0, 0);
    if (wet) sg.putImageData(sim, 0, 0);
    if (L.space) for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(200,215,255,${(0.15 + 0.6 * hash2(i, 3, 7) ** 3).toFixed(2)})`; const r = (hash2(i, 4, 7) > 0.93 ? 1.5 : 0.8) * dpr; g.fillRect(hash2(i, 1, 7) * PW, hash2(i, 2, 7) * PH, r, r); }
    g.save(); g.shadowColor = L.space ? 'rgba(90,130,255,0.4)' : 'rgba(0,0,0,0.8)'; g.shadowBlur = 24 * dpr; g.shadowOffsetY = L.space ? 0 : 12 * dpr; g.drawImage(land, 0, 0); g.restore();
    const at = (i, j) => { const x = clamp(Math.floor((i + 0.5) * s), 0, L.w - 1), y = clamp(Math.floor((j + 0.5) * s), 0, L.h - 1), f = rf[y]; return [PW / 2 + (x - L.w / 2) * f * k / s, ry[y] - L.hgt[y * L.w + x] * zk * f, f * k]; };
    if (!m.region) slabDeposits(g, m, sheet, at); // (Ithaca I: too small to make out)
    const places = slabPlaces(m, p).map((b) => { const [x, y, z] = at(b.x, b.y); return { ...b, x, y, r: b.r * z, z }; });
    for (const b of places) slabMark(g, b, flat, dpr);
    if (cv.width !== PW || cv.height !== PH) { cv.width = PW; cv.height = PH; }
    Object.assign(now, { base, land, shine: wet ? shine : null, places, flat, dpr, clouds: !L.space && !m.cave && !m.ocean && !m.geode && !mapLook(shape), t: 0 });
    slabFrame(now, performance.now() / 1000);
    if (!SLAB.timer) slabTick();
  } catch (e) { if (e !== OVER) { if (!stale()) SLAB.live.delete(cv); throw e; } }
}
/** The deposits, back to front, each tile its own picture in a little light of its colour. */
function slabDeposits(g, m, sheet, at) {
  const cell = { [R_BOULDER]: 0, [R_ORE]: 1, [R_CRYSTAL]: 2, [R_URANIUM]: 3, [R_STALK]: 4 }, W = m.W;
  const list = []; for (let t = 0; t < m.res.length; t++) if (m.res[t]) list.push(t);
  for (const t of list) {
    const r = m.res[t], c = MM_COLORS[r] || [220, 220, 220]; if (r === R_STALK || r === R_OIL || r === R_BOULDER) continue;
    const [x, y, z] = at(t % W, (t / W) | 0), a = g.createRadialGradient(x, y, 0, x, y, z * 1.5); a.addColorStop(0, `rgba(${c},0.42)`); a.addColorStop(1, `rgba(${c},0)`); g.fillStyle = a; g.fillRect(x - z * 1.5, y - z * 1.5, z * 3, z * 3);
  }
  for (const t of list) {
    const r = m.res[t], [x, y, z] = at(t % W, (t / W) | 0), n = sheet.img ? cell[r] : undefined;
    if (r === R_OIL) { g.fillStyle = 'rgba(12,10,9,0.92)'; g.beginPath(); g.ellipse(x, y, z * 0.62, z * 0.44, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(150,170,190,0.4)'; g.beginPath(); g.ellipse(x - z * 0.18, y - z * 0.14, z * 0.2, z * 0.07, -0.4, 0, 7); g.fill(); }
    else if (n === undefined) { g.fillStyle = `rgb(${MM_COLORS[r] || [220, 220, 220]})`; g.beginPath(); g.arc(x, y, z * 0.4, 0, 7); g.fill(); }
    else { const q = z * (r === R_STALK ? 1.7 : 1.8); g.drawImage(sheet.img, (n + (r === R_STALK && t % 3 === 0 ? 1 : 0)) * 96, 256, 96, 96, x - q / 2, y - q * 0.62, q, q); }
  }
}
/** A colony's place: the land it holds, a beam of light and its marker (the Maw's: a dark, glowing eye). */
function slabMark(g, b, flat, dpr) {
  const { x, y, r, col } = b;
  g.save(); g.translate(x, y); g.scale(1, flat);
  const a = g.createRadialGradient(0, 0, 0, 0, 0, r); a.addColorStop(0, col + '80'); a.addColorStop(0.75, col + '20'); a.addColorStop(1, col + '00'); g.fillStyle = a; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.strokeStyle = col; g.lineWidth = 1.6 * dpr; g.shadowColor = col; g.shadowBlur = 10 * dpr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
  g.lineWidth = 3 * dpr; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(0, 0, r + 4 * dpr, q * Math.PI / 2 - 0.22, q * Math.PI / 2 + 0.22); g.stroke(); }
  g.restore(); g.save();
  const up = Math.min(74 * dpr, y - 4 * dpr), m = Math.max(5 * dpr, Math.min(9 * dpr, b.z * 1.3)); g.shadowColor = col; g.shadowBlur = 14 * dpr;
  const l = g.createLinearGradient(0, y - up, 0, y); l.addColorStop(0, col + '00'); l.addColorStop(1, col + 'dd'); g.fillStyle = l; g.fillRect(x - 3 * dpr, y - up, 6 * dpr, up);
  g.translate(x, y); g.scale(1, flat); g.fillStyle = col;
  if (b.maw) { g.beginPath(); g.arc(0, 0, m * 1.3, 0, 7); g.fill(); g.fillStyle = '#14041f'; g.beginPath(); g.arc(0, 0, m * 0.7, 0, 7); g.fill(); } else { g.rotate(Math.PI / 4); g.fillRect(-m, -m, m * 2, m * 2); g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 1.8 * dpr; g.strokeRect(-m, -m, m * 2, m * 2); }
  g.restore();
}

/** What cv shows is no longer a slab (fitCanvas: something else draws on it), or its slab is to be drawn anew. */
function slabOff(cv) { SLAB.live.delete(cv); }
/** Is a slab being worked out or on show on cv? */
function slabOn(cv) { return SLAB.live.has(cv); }
function slabTick() {
  let any = false, shown = false;
  for (const [cv, L] of SLAB.live) {
    if (!cv.isConnected) { SLAB.live.delete(cv); continue; }
    any = true; if (!L.base || document.hidden || !cv.offsetParent) continue;
    shown = true; if (!SLAB.calm) slabFrame(L, performance.now() / 1000);
  }
  SLAB.calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  SLAB.timer = any ? setTimeout(slabTick, shown && !SLAB.calm ? 50 : 400) : 0;
}
/** One frame: the finished picture, the clouds' shadows over the land, glints on the water, a ring going out from each place. */
function slabFrame(L, t) {
  const { cv, base, dpr } = L, g = cv.getContext('2d'), w = base.width, h = base.height;
  if (cv.width !== w || cv.height !== h) return;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h); g.drawImage(base, 0, 0);
  const P = SLAB.parts || (SLAB.parts = slabParts()), tmp = SLAB.tmp || (SLAB.tmp = document.createElement('canvas'));
  const layer = (mask, paint, how, a) => { const q = 2, tw = Math.ceil(w / q), th = Math.ceil(h / q); if (tmp.width !== tw || tmp.height !== th) { tmp.width = tw; tmp.height = th; } const c = tmp.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, tw, th); paint(c, tw, th); c.globalCompositeOperation = 'destination-in'; c.drawImage(mask, 0, 0, tw, th); g.globalCompositeOperation = how; g.globalAlpha = a; g.drawImage(tmp, 0, 0, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  if (L.clouds) layer(L.land, (c, tw, th) => { for (let i = 0; i < 3; i++) { const z = tw * (0.75 + 0.2 * i), x = ((t * (0.012 + 0.003 * i) + i * 0.41) % 1) * (tw + z) - z, y = th * (0.1 + 0.29 * i); c.drawImage(P.cloud, x, y, z, z * 0.5); } }, 'source-over', 0.34);
  if (L.shine) layer(L.shine, (c, tw, th) => { const z = 128 * dpr / 2; for (const [dx, dy] of [[3, 1.2], [-2.2, 2]]) { c.globalCompositeOperation = dx > 0 ? 'source-over' : 'destination-in'; const ox = ((t * dx * dpr) % z + z) % z, oy = ((t * dy * dpr) % z + z) % z; c.fillStyle = c.createPattern(P.water, 'repeat'); c.save(); c.translate(ox - z, oy - z); c.scale(z / 128, z / 128); c.fillRect(0, 0, (tw + 2 * z) * 128 / z, (th + 2 * z) * 128 / z); c.restore(); } }, 'lighter', 0.2);
  for (const b of L.places) { const q = (t * 0.45 + (b.maw ? 0.5 : 0)) % 1; g.strokeStyle = b.col; g.globalAlpha = 0.6 * (1 - q); g.lineWidth = 1.6 * dpr; g.beginPath(); g.ellipse(b.x, b.y, b.r * q, b.r * q * L.flat, 0, 0, 7); g.stroke(); }
  g.globalAlpha = 1;
}
/** What moves: a cloud's shadow and a tile of light on water. */
function slabParts() {
  const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, [v, a] = f(x, y); im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = a * 255; } g.putImageData(im, 0, 0); return c; };
  const wrap = (x, y, n, k) => { const f = (a, b) => slabNoise(a, b, k), u = x / 128, v = y / 128; return (f(u * n, v * n) * (1 - u) + f(u * n - n, v * n) * u) * (1 - v) + (f(u * n, v * n - n) * (1 - u) + f(u * n - n, v * n - n) * u) * v; };
  return {
    cloud: mk(128, 64, (x, y) => [6, clamp((0.45 * slabNoise(x / 26, y / 13, 71) + 0.35 * slabNoise(x / 11, y / 6, 72) + 0.6 - 1.1 * Math.hypot(x / 64 - 1, y / 32 - 1)) * 1.6, 0, 1)]),
    water: mk(128, 128, (x, y) => [255, slabEase(0.8, 1, 1 - Math.abs(2 * wrap(x, y, 14, 73) - 1)) * 0.9]),
  };
}

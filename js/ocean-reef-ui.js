'use strict';
/*
 * The Sunlit Reef on screen (its rules: js/ocean-reef.js). Looks and orders only: nothing here is part of the simulation.
 * The owner's pick, Coral Garden (ART_GUIDE, The Sunlit Reef): pale sand under clear shallow water, a net of light moving
 * over it, and heaps of many-colored coral. In place of the dark sea bed of js/ocean-bed-ui.js:
 *   - coralGround  the sand under a tile, with a few shells, starfish and single corals.
 *   - coralLight   the water over it (seaBedLight): its color, the net of light (twenty-four pictures that run in a loop),
 *                  then the reefs themselves, their shadow, and the foam at their edges, by the tide.
 *   - coralTop     over everything: coral breaking, the word on a stuck submarine, and the ring while you pick coral.
 * And the tide clock (coralCard), Break the Reef, and what the pointer says of coral. Its animals: js/ocean-reef-life-ui.js.
 * Pictures: art/sea/reef-* (renderer/blend/reef/pieces.py).
 */
const CORAL = {
  water: [0.69, 0.955, 1],  // the water's color over the sand, and where it is deeper, far from any reef
  deep: [0.56, 0.875, 0.98],
  sand: 12, light: 8,          // tiles across the picture of the sand, and across the net of light
  frames: 24, loop: 15,        // the net's pictures, and the seconds it takes to run through them
  net: [0.36, 0.17],           // how bright it is on the sand: the net itself, and a wider one under it
  cell: 6, sizes: [20, 36, 64, 100], most: 3, room: 90, // the reefs are drawn once into squares of `cell` tiles, at one of these sizes; `most` new ones a frame, `room` kept
  land: 'tropical',            // whose Stone, Ore and Crystal lie on its pale sand (js/landres.js): the deep sea's own are made for the dark, and were black in this light
  low: 14, foam: 28,           // pixels a tile of the soft layers under and over them
  bits: 12,                    // single corals, stars and stones: reef-bit-1 to 12; 13 to 16 are broken coral
  res: [], put: new Map(), t: 0, of: null, geo: null, n: -1, deepOf: null, deepPic: null, net_: null, dry: false, todo: null,
};
Object.assign(TOD_TIMES, { reef: { ...TOD_TIMES.day, mul: [0.88, 1.0, 0.985], add: [0, 0.02, 0.03] } }); // (what stands in the open: daylight through a few feet of water)
/** Is this The Sunlit Reef? */
function coralOn() { return !!(S && S.reef && S.ocean); }
/** The pictures of what lies on its sand are sent for (js/ocean-ui.js, with its own); what was painted before they were in is painted again (coralFrame). */
function coralLand() {
  if (!window.NEWLAND) return;
  const C = CORAL; C.res = Object.keys(ART_MANIFEST).filter((k) => LAND_DEP_KEY.test(k) && k.endsWith('-' + C.land)); C.dry = true;
  for (const k of C.res) if (!landIn(k)) landFetch(k, ART_MANIFEST[k].src || ART_MANIFEST[k]);
  ensureLandMetal(C.land);
}
/** Its fertile ground: the sea bed's, half as bright again and a little warmer, for daylight. Made once. */
function coralSoil() {
  const a = ART['fertile-seafloor'], C = CORAL; if (!a || (C.soil && C.soil.of === a)) return a && C.soil;
  const c = document.createElement('canvas'), g = c.getContext('2d'), w = (c.width = a.img.width), h = (c.height = a.img.height);
  g.drawImage(a.img, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45; g.drawImage(a.img, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,226,150,0.35)'; g.fillRect(0, 0, w, h);
  return (C.soil = { ...a, img: c, mips: null, of: a });
}
function coralImg(n) { return seaImg('reef-' + n); }
/** Its light: always the same. */
function coralTod() { SEA_BED.used = true; const T = CORAL.tod || (CORAL.tod = todMix('reef', 'reef', 0)); T.k = 0.001; return T; }
/** Another map: let go of what was made for this one (seaBedDrop). */
function coralDrop() { Object.assign(CORAL, { of: null, geo: null, n: -1, deepOf: null, deepPic: null, net_: null, dry: false, todo: null }); CORAL.put.clear(); }

/* ------------------------------------------------------------------ the ground */

/** The sand of tile (i, j), its corner at (x, y). */
function coralGround(ctx, i, j, x, y) {
  const im = coralImg('sand'), n = CORAL.sand;
  if (!im) { CORAL.dry = true; ctx.fillStyle = '#e6d9b8'; ctx.fillRect(x, y, TP, TP); return; }
  const s = im.width / n; ctx.drawImage(im, (i % n) * s, (j % n) * s, s, s, x, y, TP, TP);
}
/** What lies on open tile (i, j): mostly nothing; near the reefs a starfish, a stone, a small coral. */
function coralBits(ctx, i, j, x, y, t) {
  if (S.road[t] || S.res[t] || (S.decor && S.decor[t]) || (S.fert && S.fert[t]) || (S.rail && S.rail[t]) || (S.crater && S.crater[t]) || seaAt(t) === SEA_HIDE) return;
  let near = 0; for (let q = 0; q < 25; q++) { const a = i + (q % 5) - 2, b = j + ((q / 5) | 0) - 2; if (inMap(a, b) && coralWas(tIdx(a, b))) near++; }
  if (hash2(i * 3, j * 5, 7122) > 0.05 + 0.03 * Math.min(near, 8)) return;
  const h = hash2(i, j, 7123), n = near ? (h < 0.3 ? 1 : h < 0.45 ? 2 : h < 0.55 ? 3 : 4 + Math.floor((h - 0.55) / 0.45 * (CORAL.bits - 3))) : [2, 5, 3, 7, 11, 1][Math.floor(h * 6)], im = coralImg('bit-' + Math.min(CORAL.bits, n)), B = im && window.SEA_ART['reef-bit-' + Math.min(CORAL.bits, n)];
  if (!im) { CORAL.dry = true; return; }
  const k = (n === 2 || n === 3 ? 0.62 : 0.72) * (0.8 + 0.4 * hash2(j, i, 7125)) * TP, w = (B[2] - B[0]) * k, hh = (B[3] - B[1]) * k, cx = x + w / 2 + (TP - w) * hash2(i, j, 7126), cy = y + hh / 2 + (TP - hh) * hash2(i, j, 7127);
  ctx.fillStyle = 'rgba(60,70,60,0.28)'; ctx.beginPath(); ctx.ellipse(cx + w * 0.06, cy + hh * 0.16, w * 0.46, hh * 0.4, 0, 0, 7); ctx.fill();
  ctx.drawImage(im, cx - w / 2, cy - hh / 2, w, hh);
}
/** Tile t on the minimap (c: as anywhere). */
function coralMiniColor(t, c) { return S.terrain[t] === T_ROCK ? [[214, 98, 104], [222, 140, 78], [150, 104, 186]][Math.floor(hash2(t % S.W, (t / S.W) | 0, 7204) * 3)] : seaAt(t) === SEA_HIDE ? [56, 116, 72] : c === MM_COLORS.fertile ? [120, 176, 124] : c === MM_COLORS.ground ? [150, 204, 184] : c; }
/** Did coral stand on tile t at the start (broken or not)? */
function coralWas(t) { reefWallAt(t); return REEFP.wall[t] === 1; }
/** What was painted before its pictures were in is painted again, some ms a frame (coralLight). */
function coralFrame() {
  const C = CORAL, W = S.W, H = S.H, N = 4;
  if (C.of !== S) { C.of = S; C.dry = C.dry || !coralImg('sand'); C.todo = null; C.n = -1; }
  if (!C.dry || C.res.some((k) => !landGot(k)) || !coralImg('sand') || !coralImg('bit-1') || !coralImg('bit-' + C.bits)) return;
  if (!C.todo) { C.todo = []; for (let b = 0; b * N < H; b++) for (let a = 0; a * N < W; a++) C.todo.push([a, b]); const far = (q) => dist2(q[0] * N, q[1] * N, R.cam.x, R.cam.y); C.todo.sort((p, q) => far(q) - far(p)); hdReset(); }
  const t0 = performance.now(), g = R.mapCtx;
  while (C.todo.length && performance.now() - t0 < 12) {
    const [a, b] = C.todo.pop(), i0 = a * N, j0 = b * N, i1 = Math.min(W, i0 + N) - 1, j1 = Math.min(H, j0 + N) - 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) drawTile(i, j);
    g.save(); g.beginPath(); g.rect(i0 * TP, j0 * TP, (i1 - i0 + 1) * TP, (j1 - j0 + 1) * TP); g.clip(); drawPlants(g, i0 - 1, j0 - 1, i1 + 1, j1 + 1); g.restore();
  }
  if (!C.todo.length) { C.dry = false; C.todo = null; }
}

/* ------------------------------------------------------------------ the water and its light */

/** The water's color, a pixel a tile and more round the map: clear by the reefs, bluer where it is deeper. */
function coralWater() {
  const C = CORAL; if (C.deepOf === S) return C.deepPic;
  const E = SEA_BED.edge, W = S.W, H = S.H, w = W + 2 * E, h = H + 2 * E, c = document.createElement('canvas'), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, far = new Float32Array(w * h).fill(99), sd = (S.seed | 0) % 9973;
  c.width = w; c.height = h;
  for (const t of S.ocean.reef.wall) far[((t / W | 0) + E) * w + (t % W) + E] = 0;
  for (let q = 0; q < 2; q++) for (let k = 0; k < w * h; k++) { const o = q ? w * h - 1 - k : k, i = o % w, s = q ? 1 : -1; if (i + s >= 0 && i + s < w) far[o] = Math.min(far[o], far[o + s] + 1); if (o + s * w >= 0 && o + s * w < w * h) far[o] = Math.min(far[o], far[o + s * w] + 1); }
  for (let o = 0; o < w * h; o++) { const i = o % w, j = (o / w) | 0, n = fbm(i / 9, j / 9, 7141 + sd, 3), k = clamp((far[o] - 3) / 12, 0, 1) * 0.6 + clamp((n - 0.45) * 2.4, 0, 1) * 0.55, b = 1.03 - 0.1 * clamp((n - 0.4) * 2, 0, 1); for (let q = 0; q < 3; q++) d[o * 4 + q] = 255 * Math.min(1, lerp(C.water[q], C.deep[q], Math.min(1, k)) * b); d[o * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); C.deepOf = S; return (C.deepPic = c);
}
/** The net of light, its pictures each on a canvas of its own (from one picture, six by four). Null till it's in. */
function coralNet() {
  const C = CORAL; if (C.net_) return C.net_;
  const im = coralImg('light'); if (!im) return null;
  const s = im.width / 6; C.net_ = [];
  for (let k = 0; k < C.frames; k++) { const c = document.createElement('canvas'); c.width = c.height = s; c.getContext('2d').drawImage(im, (k % 6) * s, ((k / 6) | 0) * s, s, s, 0, 0, s, s); C.net_.push(c); }
  return C.net_;
}
/** Lay the net over the view, `k` as bright. It is put together once a frame, at half the screen's size (it is soft anyway), so that the screen is covered once, not four times. */
function coralNets(ctx, ox, oy, z, k) {
  const C = CORAL, N = coralNet(); if (!N || k < 0.02) return;
  const near = clamp((z - 6) / 24, 0, 1) ** 0.7 * k; if (near < 0.02) return;
  const T = natStill() ? 0 : R.time, w = Math.ceil(R.w / 2), h = Math.ceil(R.h / 2), c = C.sheet || (C.sheet = document.createElement('canvas')), key = [T, ox, oy, z, w, h].join();
  if (c.key !== key) {
    c.key = key; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d', { alpha: false }), f = (T / C.loop % 1) * C.frames; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'screen';
    const lay = (p, a, dx, dy, at) => { // (between two pictures, both, each by how near it is)
      const s = (C.light * z * p) / 2, n = Math.floor(at), m = at - n, x0 = (ox + dx * z) / 2, y0 = (oy + dy * z) / 2;
      for (const [q, v] of [[n, 1 - m], [n + 1, m]]) { if (v < 0.03) continue; g.globalAlpha = a * Math.sqrt(v); for (let y = y0 - Math.ceil(y0 / s) * s; y < h; y += s) for (let x = x0 - Math.ceil(x0 / s) * s; x < w; x += s) g.drawImage(N[q % C.frames], x, y, s, s); }
    };
    lay(1, C.net[0], 0, 0, f);
    if (gfxStep() !== 'saver') lay(1.73, C.net[1], 3.1 + 0.5 * Math.sin(T * 0.05), 1.7, (f + 9.5) % C.frames);
  }
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.imageSmoothingEnabled = true; ctx.globalAlpha = Math.min(1, near); ctx.drawImage(c, 0, 0, w * 2, h * 2); ctx.restore();
}
/** The water over the sand, the light in it, and the reefs (seaBedLight). */
function coralLight(ctx, ox, oy, z, v0, v1) {
  const C = CORAL, E = SEA_BED.edge, P = coralWater(), L = reefTide(); coralFrame(); SEA_BED.flares = [];
  seaScrap(ctx, ox, oy, z, false);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(P, ox - E * z, oy - E * z, P.width * z, P.height * z);
  if (L.lvl > 0) { ctx.globalAlpha = 0.16 * L.lvl; ctx.fillStyle = 'rgb(96,190,214)'; ctx.fillRect(0, 0, R.w, R.h); } // (deeper water over it all at high tide)
  ctx.restore();
  coralNets(ctx, ox, oy, z, 1);
  coralReefs(ctx, ox, oy, z, v0, v1, L.lvl);
}

/* ------------------------------------------------------------------ the reefs */

/** Every heap of coral on the map, back to front: { n (its picture), x, y, s (its size), f (turned over), low (broken coral) }; made again when a tile breaks or grows. */
function coralGeo() {
  const C = CORAL, W = S.W, H = S.H, grown = Object.keys(S.reef.dug).map((t) => coralGrown(+t)).join('');
  if (C.geo && C.geo.of === S && C.geo.n === S.reef.n && C.geo.grown === grown) return C.geo;
  const L = [], on = (i, j) => { const a = clamp(i, 0, W - 1), b = clamp(j, 0, H - 1); return reefWallAt(b * W + a); }, whole = [];
  for (const t of S.ocean.reef.wall) {
    const i = t % W, j = (t / W) | 0, h = hash2(i, j, 7201), g = hash2(i, j, 7202), x = i + 0.5, y = j + 0.5;
    if (!reefWallAt(t)) {
      L.push({ n: 'bit-' + (13 + Math.floor(h * 4)), x, y: y - 0.3, s: 1.05, f: g < 0.5, low: true });
      const k = coralGrown(t); if (k > 1) L.push({ n: 'heap-' + (9 + Math.floor(g * 4)), x, y: y + 0.05, s: 0.1 + 0.045 * k, f: h < 0.5 });
      continue;
    }
    whole.push([hash2(j, i, 7207), i, j]);
    if ((i + j) % 2 || h < 0.4) L.push({ n: 'rock-' + (1 + Math.floor(g * 8)), x, y, s: 0.8 + 0.2 * h, f: h < 0.5, rock: true }); // (the rock they stand on)
  }
  // The heaps: large ones along the middle first, then smaller ones round them, those at the edge drawn in a little, with rock left bare between.
  const put = [], far = (x, y, d) => put.every((p) => dist2(p[0], p[1], x, y) >= (d + p[2]) ** 2); whole.sort((a, b) => a[0] - b[0]);
  for (const pass of [0, 1, 2, 3]) for (const [, i, j] of whole) for (let m = 0; m < (pass > 1 ? 7 : 1); m++) {
    let ax = 0, ay = 0, n = 0; for (let q = 0; q < 25; q++) { const u = (q % 5) - 2, v = ((q / 5) | 0) - 2; if (on(i + u, j + v)) { ax += u; ay += v; n++; } }
    const g = hash2(i, j + m * 50, 7202), h = hash2(i + m * 50, j, 7201), k = 0.55 / Math.max(6, n), loose = pass > 1 ? 1.1 : 0.3, x = i + 0.5 + ax * k * (pass > 1 ? 0.35 : 1) + (g - 0.5) * loose, y = j + 0.5 + ay * k * (pass > 1 ? 0.35 : 1) + (h - 0.5) * loose, r = [1.12, 0.62, 0.27, 0.16][pass];
    if ((!pass && n < 21) || !far(x, y, r)) continue;
    // (then single corals and stones over the rest, each a head of its own, some large)
    put.push([x, y, r]); const u = Math.floor(hash2(i + m, j, 7208) * 997);
    L.push({ n: pass > 1 ? 'bit-' + [4, 5, 6, 7, 8, 9, 11, 12, 4, 5, 8, 10, 1][u % 13] : 'heap-' + (pass ? 9 + u % 4 : 1 + u % 8), x, y: y + 0.05, s: pass === 0 ? 1.05 + 0.16 * g : pass === 1 ? 0.85 + 0.18 * g : pass === 2 ? 0.95 + 0.4 * g : 0.55 + 0.25 * g, f: hash2(j, i + m, 7205) < 0.5 });
  }
  L.sort((a, b) => (b.low ? 2 : b.rock ? 1 : 0) - (a.low ? 2 : a.rock ? 1 : 0) || a.y - b.y || a.x - b.x);
  const by = new Map(), K = C.cell;
  for (const h of L) for (let b = Math.floor((h.y - 3) / K); b <= Math.floor((h.y + 3) / K); b++) for (let a = Math.floor((h.x - 3) / K); a <= Math.floor((h.x + 3) / K); a++) { const k = a + ',' + b, q = by.get(k) || { a, b, l: [], sig: '' }; q.l.push(h); q.sig += `${h.n}${h.x.toFixed(2)},${h.y.toFixed(2)},${h.s.toFixed(2)};`; by.set(k, q); }
  return (C.geo = { of: S, n: S.reef.n, grown, list: L, by });
}
/** How far a broken tile has grown back: 0 to 9. */
function coralGrown(t) { return clamp(Math.floor(10 * (1 - (S.reef.dug[t] - S.time) / REEF.grow)), 0, 9); }
/** One heap into g at q pixels a tile, the corner of what is drawn at (x0, y0) tiles. False: its picture isn't in. */
function coralPut(g, h, x0, y0, q) {
  const name = 'reef-' + h.n, im = seaImg(name), B = im && window.SEA_ART[name]; if (!im) return false;
  const k = h.s * q, w = (B[2] - B[0]) * k, hh = (B[3] - B[1]) * k, x = (h.x - x0) * q, y = (h.y - y0) * q, pic = seaMip(name, w);
  if (!h.f) g.drawImage(pic, x + B[0] * k, y + B[1] * k, w, hh); else { g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(pic, B[0] * k, B[1] * k, w, hh); g.restore(); }
  return true;
}
/** A square of the reefs at `lv` pixels a tile: { coral, shade (its shadow on the sand), wet (its shape in the water's color), foam: [two looks of the foam round it] }, each a little wider than the square. */
function coralSquare(L, lv, old) {
  const C = CORAL, K = C.cell, mk = (n, c) => { c = c || document.createElement('canvas'); if (c.width !== n) c.width = c.height = n; const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, n, n); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; return g; };
  const x0 = L.a * K, y0 = L.b * K, g = mk(K * lv + 2, old && old.coral), q = C.low, f = C.foam, m = 1; // (m: tiles of margin on the soft layers)
  let all = true; for (const h of L.l) all = coralPut(g, h, x0 - 1 / lv, y0 - 1 / lv, lv) && all;
  if (!all) return null;
  const solid = (n) => { const s = mk((K + 2 * m) * n); for (const h of L.l) if (!h.low) coralPut(s, h, x0 - m, y0 - m, n); return s; };
  const s = solid(q), shade = mk((K + 2 * m) * q, old && old.shade), wet = mk((K + 2 * m) * q, old && old.wet), n = s.canvas.width;
  for (const [dx, dy, a] of [[0.1, 0.14, 0.5], [0.2, 0.28, 0.45], [0.3, 0.4, 0.35]]) { shade.globalAlpha = a; shade.drawImage(s.canvas, dx * q, dy * q); }
  shade.globalAlpha = 1; shade.globalCompositeOperation = 'source-in'; shade.fillStyle = 'rgb(18,70,76)'; shade.fillRect(0, 0, n, n);
  wet.drawImage(s.canvas, 0, 0); wet.globalCompositeOperation = 'source-in'; wet.fillStyle = 'rgb(70,176,188)'; wet.fillRect(0, 0, n, n);
  const big = solid(f), N = big.canvas.width, tex = coralImg('foam'), foam = [0, 1].map((v) => {
    const o = mk(N, old && old.foam[v]); if (!tex) return o.canvas;
    for (const [r, a] of [[0.42, 0.10], [0.28, 0.22], [0.15, 0.5]]) for (let k = 0; k < 10; k++) { const an = k * 0.628; o.globalAlpha = a; o.drawImage(big.canvas, Math.cos(an) * r * f, Math.sin(an) * r * f); }
    const T = 6 * f, u = ((x0 - m) * f + v * 2.6 * f) % T, w = ((y0 - m) * f + v * 3.7 * f) % T; o.globalAlpha = 1; o.globalCompositeOperation = 'source-in';
    const p = o.createPattern(tex, 'repeat'); p.setTransform(new DOMMatrix([T / tex.width, 0, 0, T / tex.height, -u, -w])); o.fillStyle = p; o.fillRect(0, 0, N, N); return o.canvas;
  });
  return { coral: g.canvas, shade: shade.canvas, wet: wet.canvas, foam, sig: L.sig, lv, foamed: !!tex, t: 0 };
}
/** The reefs in view, `lvl` the water over them (0 low, 1 high). */
function coralReefs(ctx, ox, oy, z, v0, v1, lvl) {
  const C = CORAL, G = coralGeo(), K = C.cell, d = R.dpr || 1, lv = C.sizes.find((v) => v >= z * d * 0.9) || C.sizes[C.sizes.length - 1], see = []; C.t++; let fresh = C.most;
  for (const [k, L] of G.by) {
    if ((L.a + 1) * K < v0.x - 1 || L.a * K > v1.x + 1 || (L.b + 1) * K < v0.y - 1 || L.b * K > v1.y + 1) continue;
    let B = C.put.get(k);
    if ((!B || B.sig !== L.sig || B.lv !== lv || !B.foamed) && fresh > 0) { fresh--; const n = coralSquare(L, lv, B); if (n) C.put.set(k, B = n); }
    if (B) { B.t = C.t; see.push([L, B]); }
  }
  if (!see.length) return;
  const at = (v, o) => Math.round((o + v * z) * d) / d, soft = (c, L, a, dx = 0, dy = 0) => { if (a < 0.02) return; ctx.globalAlpha = a; ctx.drawImage(c, ox + (L.a * K - 1 + dx) * z, oy + (L.b * K - 1 + dy) * z, (K + 2) * z, (K + 2) * z); };
  // (each soft layer of a square is cut to the square, so that no edge is laid twice)
  const cut = (c, L, a, dx = 0, dy = 0) => { if (a < 0.02) return; const s = c.width / (K + 2), X = at(L.a * K, ox), Y = at(L.b * K, oy), W = at((L.a + 1) * K, ox) - X, H = at((L.b + 1) * K, oy) - Y; ctx.globalAlpha = a; ctx.drawImage(c, (1 - dx) * s, (1 - dy) * s, K * s, K * s, X, Y, W, H); };
  const T = natStill() ? 0 : R.time, w = 0.5 + 0.5 * Math.sin(T * 0.42), br = 0.05 * Math.sin(T * 0.31), wash = lerp(1, 0.1, lvl);
  ctx.save(); ctx.imageSmoothingEnabled = true;
  for (const [L, B] of see) cut(B.shade, L, 0.62);
  if (z >= 9) for (const [L, B] of see) { cut(B.foam[0], L, wash * (0.4 + 0.6 * w), br, br * 0.7); cut(B.foam[1], L, wash * (0.4 + 0.6 * (1 - w)), -br, br); }
  for (const [L, B] of see) { const X = at(L.a * K, ox), Y = at(L.b * K, oy); ctx.globalAlpha = 1; ctx.drawImage(B.coral, 1, 1, K * B.lv, K * B.lv, X, Y, at((L.a + 1) * K, ox) - X, at((L.b + 1) * K, oy) - Y); }
  if (lvl > 0) { for (const [L, B] of see) cut(B.wet, L, 0.2 * lvl); }
  ctx.restore();
  if (lvl > 0) coralNets(ctx, ox, oy, z, 0.34 * lvl);
  if (C.put.size > C.room) for (const [id, B] of [...C.put].sort((a, b) => a[1].t - b[1].t).slice(0, C.put.size - C.room)) if (B.t < C.t - 2) C.put.delete(id);
}

/* ------------------------------------------------------------------ over everything */

/** Coral breaking, stuck submarines, and what you point at. */
function coralTop(ctx, ox, oy, z) {
  const inView = (x, y, m) => { const sx = ox + x * z, sy = oy + y * z; return sx > -m * z && sy > -m * z && sx < R.w + m * z && sy < R.h + m * z; };
  for (const f of S.fx) if (f.type === 'reefbreak' && f.t >= 0 && f.t < f.life && inView(f.x, f.y, 3)) coralBreaks(ctx, f, ox + f.x * z, oy + f.y * z, z);
  if (!R.clean && z >= 12) for (const u of S.bots) {
    if (!u.rs || u.dead || seaUnseen(u) || !inView(u.x, u.y, 2)) continue;
    const says = 'stuck', x = ox + u.x * z, y = oy + (u.y + 0.5) * z, h = Math.max(11, z * 0.27); ctx.save(); ctx.font = `700 ${Math.max(9, Math.round(z * 0.2))}px ${typeof FONT === 'string' ? FONT : 'sans-serif'}`; ctx.textAlign = 'center'; const w = ctx.measureText(says).width;
    ctx.fillStyle = 'rgba(40,16,10,0.72)'; ctx.fillRect(x - w / 2 - 4, y, w + 8, h); ctx.fillStyle = '#ffc49a'; ctx.fillText(says, x, y + h * 0.76); ctx.restore();
  }
  coralAimDraw(ctx, ox, oy, z);
}
/** One tile of coral breaking: a cloud of sand, and bits of it thrown up and falling. */
function coralBreaks(ctx, f, x, y, z) {
  const k = f.t / f.life, rnd = Math.random;
  if (!SEA_FX.seen.has(f)) { SEA_FX.seen.add(f); seaSilt(f.x, f.y + 0.2, 0.9, 0.7); for (let q = seaSome(8); q--;) seaBit('b', f.x + (rnd() - 0.5) * 0.8, f.y + (rnd() - 0.5) * 0.5, 0.24, 1.4 + rnd(), 0.9, 0, 0, rnd() * 0.4); }
  ctx.save();
  for (let q = 0; q < 9; q++) {
    const n = [4, 5, 6, 8, 9, 10, 11, 1, 7][q], im = coralImg('bit-' + n), B = im && window.SEA_ART['reef-bit-' + n]; if (!im) continue;
    const a = 6.283 * hash2(q, f.seed || 0, 85), r = (0.25 + 1.05 * hash2(q, f.seed || 0, 86)) * (1 - (1 - k) ** 2), s = z * (0.42 - 0.12 * k), w = (B[2] - B[0]) * s, h = (B[3] - B[1]) * s;
    ctx.globalAlpha = clamp(3 * (1 - k), 0, 1); ctx.save(); ctx.translate(x + Math.cos(a) * r * z, y + (Math.sin(a) * r * 0.8 - 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.3))) * z); ctx.rotate((hash2(q, 3, 87) - 0.5) * 5 * k); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ what the game says of it, and the buttons */

/** What the pointer rests on (seaTip): [key, name, a few words], or null. */
function coralTip(t) {
  if (reefWallAt(t)) { const n = Math.ceil(REEF.need - (S.reef.hurt[t] || 0)); return ['coral', 'Coral reef', `Only submarines cross it, at high tide. ${n} more torpedo${n === 1 ? '' : 'es'} break${n === 1 ? 's' : ''} this tile, or a Torch`]; }
  if (S.reef.dug[t] !== undefined) return ['coraldug', 'Broken coral', `Robots and submarines can pass. It grows back in ${coralClock(S.reef.dug[t] - S.time)}`];
  return seaAt(t) === SEA_HIDE ? ['hide', 'Seagrass', 'A robot standing still in it is out of sight'] : null;
}
function coralClock(s) { s = Math.max(0, Math.ceil(s)); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} seconds`; }

/** Break the Reef: pick the coral, for these Pikes and Torches. */
function coralBreakers(ids) { return ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === ME && BOTS[u.type] && (u.type === 'pike' || BOTS[u.type].flame); }); }
function startCoralAim(ids) { ids = coralBreakers(ids); if (ids.length) { sfx('click'); startSpaceMode('reef', ids[0], { ids }); } }
function coralBanner(err) { showBanner(err + 'Tap the <b>coral</b> to break. Pikes and Torches open a way straight through it.', null, 'Cancel'); }
function coralSaid(ids, i, j, r) {
  if (!r || !r.n) return false;
  const T = ids.filter((id) => { const u = getE(id); return u && BOTS[u.type].flame; }).length, P = r.n - Math.min(T, r.n);
  sfx('order'); addFx('ring', i + 0.5, j + 0.5, { color: '#ffb08a' });
  toast(`${[P ? `${P} Pike${P === 1 ? '' : 's'}` : '', T ? `${T} Torch${T === 1 ? '' : 'es'}` : ''].filter(Boolean).join(' and ')}: breaking a way through the reef.`, 'good');
  if (UI.sheetFor) refreshSheet();
  return true;
}
function coralAimTap(A, i, j) { act('reefShot', [A.ids, i, j], (r) => { if (coralSaid(A.ids, i, j, r)) setMode('normal'); else { sfx('error'); showSpaceBanner((r && r.why) || 'They are gone.'); } }); }
/** The coral that would be broken, ringed; and what each of your selected robots is breaking. */
function coralAimDraw(ctx, ox, oy, z) {
  const A = R.mode === 'space' && UI.spaceAct && UI.spaceAct.kind === 'reef' ? UI.spaceAct : null, at = A && R.aimHover;
  const box = (L, c, f) => { ctx.save(); ctx.strokeStyle = c; ctx.fillStyle = f; ctx.lineWidth = Math.max(2, z * 0.05); for (const t of L) { const x = ox + (t % S.W) * z, y = oy + ((t / S.W) | 0) * z; ctx.fillRect(x + 1, y + 1, z - 2, z - 2); ctx.strokeRect(x + 1, y + 1, z - 2, z - 2); } ctx.restore(); };
  if (at && inMap(at.i, at.j)) { const t = tIdx(at.i, at.j), u = getE(A.ids[0]); if (reefWallAt(t) && u) box(reefLine(t, u.x, u.y), '#ffd9a0', 'rgba(255,190,120,0.22)'); else box([t], 'rgba(255,107,107,0.9)', 'rgba(255,107,107,0.1)'); }
  for (const e of [R.selected, ...(UI.sel || [])].map(getE)) if (e && !e.dead && e.owner === ME && e.task && e.task.line && (e.task.type === 'reef' || e.task.reef)) box(e.task.line.filter(reefWallAt), 'rgba(255,217,160,0.7)', 'rgba(255,190,120,0.1)');
}
/** A right-click on coral: the Pikes and Torches among `ids` break it and are taken off the list. True when nobody is left to order. */
function coralCommand(ids, i, j, done) {
  if (!inMap(i, j) || !reefWallAt(tIdx(i, j))) return false;
  const B = coralBreakers(ids), rest = ids.filter((id) => !B.includes(id)), subs = rest.filter((id) => { const u = getE(id); return u && BOTS[u.type] && BOTS[u.type].sub; });
  if (B.length) act('reefShot', [B, i, j], (r) => { if (!coralSaid(B, i, j, r)) { sfx('error'); toast((r && r.why) || 'They are gone.', 'warn'); } else if (done) done(); });
  else if (!subs.length) { sfx('error'); toast('A coral reef: only Pikes and Torches can break it.', 'warn'); return true; }
  ids.splice(0, ids.length, ...rest);
  return !ids.length;
}
/** The selection bar's Break the Reef. */
function refreshCoralSel() {
  const el = $('sel-reef'); if (!el) return;
  const ids = S.reef && UI.sel.length ? coralBreakers(UI.sel) : []; el.hidden = !ids.length || !!UI.watch;
  if (ids.length) el.onclick = () => startCoralAim(UI.sel);
}
/** The tide clock at the side of the screen (updateStormCard). */
function coralCard(el) {
  const T = reefTide(), low = T.ph === 'low', turns = T.ph === 'rise' || T.ph === 'fall', key = 'tide' + T.ph + (T.warn ? 1 : 0);
  if (el.dataset.key !== key && !pressIn(el)) {
    el.dataset.key = key; const c = T.warn && !low ? '#ffb45a' : low ? '#ffd48a' : '#7fe3ff';
    const name = { low: 'Low tide', rise: 'Tide rising', high: 'High tide', fall: 'Tide falling' }[T.ph];
    const says = T.ph === 'high' && T.warn ? 'Move submarines off the reefs.' : low ? 'Reefs block submarines. Use the gaps.' : T.ph === 'rise' ? 'The reefs open to submarines at high tide.' : T.ph === 'fall' ? 'The reefs are closing.' : 'Submarines can cross the reefs.';
    el.innerHTML = `<div class="ev-head"><span class="ev-dot" style="background:${c};color:${c}"></span><b>${name}</b><span class="ev-time" data-tide></span></div><div class="tide-bar"><i></i></div><span class="ev-desc">${says}</span>`;
  }
  const s = el.querySelector('[data-tide]'), bar = el.querySelector('.tide-bar i'), v = turns ? skyMmss(T.left) : `${low ? 'rises' : 'falls'} in ${skyMmss(T.left)}`;
  if (s && s.textContent !== v) s.textContent = v;
  if (bar) { const w = `${Math.round(8 + 92 * T.lvl)}%`; if (bar.style.width !== w) bar.style.width = w; }
  el.hidden = false;
}

/** The map picker's little picture (seaThumb): sand and clear water, the reef round each base with its gaps, the ring of coral, seagrass. */
function coralThumb(D, dot) {
  const { ctx, x0, y0, mw, mh, U, line, rnd } = D, F = REEF, turn = (L) => L.map(([u, v]) => [1 - u, 1 - v]), g = ctx.createLinearGradient(x0, y0, x0 + mw, y0 + mh);
  g.addColorStop(0, '#a6dccb'); g.addColorStop(0.5, '#bfe6d2'); g.addColorStop(1, '#a6dccb'); ctx.fillStyle = g; ctx.fillRect(x0, y0, mw, mh);
  for (let k = 0; k < 26; k++) { const u = rnd(), v = rnd(); line([[u, v], [u + 0.05 * (rnd() - 0.3), v + 0.09 * (rnd() - 0.5)], [u + 0.1 * rnd(), v + 0.12 * (rnd() - 0.5)]], 'rgba(255,255,255,0.3)', Math.max(0.6, mh * 0.008)); }
  const G = F.ring, ring = []; for (let q = 0; q <= 10; q++) { const a = (G.from + (G.to - G.from) * q / 10) * Math.PI / 180; ring.push([(G.x + G.rx * Math.cos(a)) / F.w, (G.y + G.ry * Math.sin(a)) / F.h]); }
  const reefs = [...F.reefs.map(([p]) => p.map(([x, y]) => [x / F.w, y / F.h])), ring], cols = ['#d8527a', '#e88a3a', '#8a5ad0', '#e8c23a', '#3f7ad0', '#c8483a', '#e6a0c0'];
  for (const p of [...reefs, ...reefs.map(turn)]) { line(p, 'rgba(255,255,255,0.75)', Math.max(3, mh * 0.115)); line(p, '#a87a5e', Math.max(2, mh * 0.085)); }
  for (const p of reefs) for (let q = 0; q + 1 < p.length; q++) { const [a, b] = p[q], [c, d] = p[q + 1], n = Math.max(2, Math.round(Math.hypot((c - a) * 40, (d - b) * 27) * 1.6)); for (let k = 0; k < n; k++) dot(a + (c - a) * k / n + (rnd() - 0.5) * 0.03, b + (d - b) * k / n + (rnd() - 0.5) * 0.045, 0.02 + 0.012 * rnd(), cols[Math.floor(rnd() * cols.length)]); }
  for (const [x, y] of F.hide) for (let k = 0; k < 6; k++) dot(x / F.w + (rnd() - 0.5) * 0.04, y / F.h + (rnd() - 0.5) * 0.05, 0.022, '#3c7a44');
  for (const [k, x, y] of F.fields) if (k === 'ore' || k === 'crystal') { const c = THUMB.res[k === 'ore' ? 1 : 2]; dot(x / F.w, y / F.h, 0.024, c); }
}

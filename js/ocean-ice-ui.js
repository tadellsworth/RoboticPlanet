'use strict';
/*
 * Under the Ice, drawn (looks only: js/ocean-ice.js has the map and the rules, and all of this only reads S.ice). The
 * ceiling itself is never drawn, since the camera looks down through it: it is seen by the light it lets through.
 *   - iceSky    the light on the sea bed under each plate (thin ice pale, thick ice black), the cracks as lines of light,
 *               more of them the nearer it is to falling, and a pool of daylight under each hole and the lead. Laid into
 *               the sea's own light (seaBedLight). Made once, and again when a plate cracks, falls or freezes over.
 *   - iceShafts the daylight slanting down through the holes, over everything standing in it, and the ice on its way down.
 *   - iceFloor  the heaps of ice that wall the sea bed, and the plates that have come down: art/sea/ice-* (renderer/b/seaice.js).
 *   - and the buttons: Shoot the Ice (Pikes, Mortar Pits), a right-click on an ice wall.
 */
const ICE_UI = {
  px: 8,                 // pixels a tile of the ceiling's light
  pass: [0, 0.30, 0.13, 0.03], // how much light a plate lets through, by how thick it is (thin, ordinary, thick)
  day: [0.60, 0.92, 1], crack: [0.72, 0.97, 1],
  lean: [-0.42, -1], tall: 5.2, // the shafts lean this way (up the screen and to the left), and how many tiles of them show
  beam: 0.54, core: 0.1,  // how strong the shafts are, and the light inside the ice
  steps: 6,              // the cracks are drawn in this many steps
  fade: 1.4,             // seconds a hole's daylight takes to come in, or go
  sink: 1.5, crumb: 1.9, // seconds the plate takes to sink to the sea bed, and a lump off it before that
  bake: { cell: 8, sizes: [16, 32, 64, 96], most: 3, room: 72, keep: 0.4, t: 0, put: new Map() }, // the walls' squares (iceHeaps): tiles across, pixels a tile, new ones a frame, how many are kept
  fixed: null, sky: null, geo: null, plates: new Map(),
};
function iceOn() { return !!(S && S.ice && S.ocean); }
function iceImg(n) { return seaImg('ice-' + n); }
/** The copy of an ice picture to draw about `px` wide (artMip). */
function iceSized(n, px) { return iceImg(n) && artMip(_seaArt.img.get('ice-' + n), px); }
/** The same in the sea's own light, for ice on its way down, which is drawn over that light and not under it. */
function iceWet(n) {
  const M = ICE_UI.wet || (ICE_UI.wet = new Map()); let c = M.get(n); if (c) return c;
  const a = iceImg(n), b = iceImg(n + '-core'); if (!a) return null;
  c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d');
  g.drawImage(a, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(12,66,92,0.42)'; g.fillRect(0, 0, c.width, c.height);
  if (b) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; g.drawImage(b, 0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(a, 0, 0, c.width, c.height); M.set(n, c); } // (the light's picture has a black ground: cut back to the ice)
  return c;
}

/* ------------------------------------------------------------------ the ice on the sea bed */

/** Where each heap stands ({ x, y, n, s, f }, from the top of the map down): the same all game, less what has been opened. */
function iceGeo() {
  const O = S.ocean.ice, G = ICE_UI.geo; if (G && G.of === O && G.n === S.ice.dug.length) return G;
  const W = S.W; let all = G && G.of === O ? G.all : null;
  if (!all) {
    const wall = new Uint8Array(S.W * S.H); for (const t of O.wall) wall[t] = 1;
    const at = (i, j) => (inMap(i, j) ? wall[j * W + i] : 0), todo = new Set(O.wall), near = (i, j) => { let k = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) k += at(i + x, j + y); return k; };
    all = [];
    for (const t of O.wall.map((t) => [near(t % W, (t / W) | 0), hash2(t, 3, 7), t]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((a) => a[2])) {
      if (!todo.has(t)) continue;
      const i = t % W, j = (t / W) | 0, s = 0.72 + 0.46 * (near(i, j) / 9) + 0.14 * hash2(i, j, 71), r = 0.86 * s;
      all.push({ t, x: i + 0.5 + (hash2(i, j, 72) - 0.5) * 0.5, y: j + 0.55 + (hash2(i, j, 73) - 0.5) * 0.4, n: 1 + Math.floor(hash2(i, j, 74) * 6) % 6, s, f: hash2(i, j, 75) < 0.5 });
      for (const u of [...todo]) if (((u % W) - i) ** 2 + (((u / W) | 0) - j) ** 2 <= r * r) todo.delete(u);
    }
  }
  let heaps = all;
  if (S.ice.dug.length) { // (a heap goes with its tile; the ones beside the gap draw in from it, and a tile left bare gets a small one)
    const left = new Set(O.wall.filter(iceWallAt)), dug = S.ice.dug.map((t) => [(t % W) + 0.5, ((t / W) | 0) + 0.5]);
    heaps = all.filter((h) => iceWallAt(h.t)).map((h) => { let g = h; for (const [x, y] of dug) { const dx = g.x - x, dy = g.y - y, d = Math.sqrt(dx * dx + dy * dy); if (d < 1.7) { const k = 0.32 * (1.7 - d) / (d || 1); g = { ...g, x: g.x + dx * k, y: g.y + dy * k, s: Math.max(0.55, g.s * (0.74 + 0.15 * d)) }; } } return g; });
    for (const h of heaps) { const r = 0.86 * h.s; for (const u of left) if (((u % W) + 0.5 - h.x) ** 2 + (((u / W) | 0) + 0.5 - h.y) ** 2 <= r * r) left.delete(u); }
    for (const t of left) heaps.push({ t, x: (t % W) + 0.5, y: ((t / W) | 0) + 0.55, n: 1 + Math.floor(hash2(t, 5, 74) * 6) % 6, s: 0.6, f: hash2(t, 6, 75) < 0.5 });
  }
  heaps.sort((a, b) => a.y - b.y);
  return (ICE_UI.geo = { of: O, n: S.ice.dug.length, all, heaps });
}

/** What of plate `k` lies on the sea bed once it is down: its big pieces and the small ones, on open floor only ({ n: picture, x, y, s, f, r }). */
function iceBroken(k) {
  const P = icePlate(k); if (P.bits && P.bitsAt === S.ice.falls) return P.bits;
  const L = iceTiles(k).filter((t) => !seaDome(t) && !S.cave[t] && !iceWallAt(t)), out = [], h = (a, b) => hash2(k * 37 + a, b, 83);
  if (L.length) {
    const big = L.length > 13 ? 2 : L.length > 5 ? 1 : 0, far = [...L].sort((a, b) => dist2(a % S.W, (a / S.W) | 0, P.x - 0.5, P.y - 0.5) - dist2(b % S.W, (b / S.W) | 0, P.x - 0.5, P.y - 0.5));
    for (let q = 0; q < big; q++) { const t = far[Math.floor((q + 0.2 + 0.5 * h(q, 1)) / big * Math.min(far.length, 9))]; out.push({ n: `slab-${1 + Math.floor(h(q, 2) * 3) % 3}`, w: 7, h: 6, x: (t % S.W) + 0.5 + (h(q, 3) - 0.5) * 0.6, y: ((t / S.W) | 0) + 0.5 + (h(q, 4) - 0.5) * 0.6, s: (big > 1 ? 0.55 : 0.6) + 0.16 * h(q, 5), f: h(q, 6) < 0.5 }); }
    for (let q = 0; q < 9; q++) { const t = L[Math.floor(h(q, 11) * L.length)]; out.push({ n: `bits-${1 + Math.floor(h(q, 12) * 4) % 4}`, w: 2, h: 2, x: (t % S.W) + 0.2 + 0.6 * h(q, 13), y: ((t / S.W) | 0) + 0.2 + 0.6 * h(q, 14), s: 0.6 + 0.7 * h(q, 15), f: h(q, 16) < 0.5 }); }
    out.sort((a, b) => a.w === b.w ? a.y - b.y : b.w - a.w);
  }
  P.bits = out; P.bitsAt = S.ice.falls;
  return out;
}

/* ------------------------------------------------------------------ the ceiling's light */

/** Plate `k`: its middle, its edge as a smooth line and its cracks, in tiles. */
function icePlate(k) {
  const M = ICE_UI.plates; if (M.of !== S.ocean) { M.clear(); M.of = S.ocean; }
  let P = M.get(k); if (P) return P;
  const c = iceMid(k), on = new Set(iceTiles(k)), W = S.W, edge = new Map(), has = (i, j) => i >= 0 && i < W && on.has(j * W + i), go = (a, b, x, y) => { const q = a + ',' + b; (edge.get(q) || edge.set(q, []).get(q)).push([x, y]); };
  for (const t of on) { const i = t % W, j = (t / W) | 0; if (!has(i, j - 1)) go(i, j, i + 1, j); if (!has(i + 1, j)) go(i + 1, j, i + 1, j + 1); if (!has(i, j + 1)) go(i + 1, j + 1, i, j + 1); if (!has(i - 1, j)) go(i, j + 1, i, j); }
  const rings = [];
  for (const [q] of edge) while (edge.get(q).length) { let at = q.split(',').map(Number), r = [], n; while ((n = edge.get(at.join(','))) && n.length) { r.push(at); at = n.pop(); } for (let m = 0; m < 3; m++) r = r.map((v, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; return [(v[0] * 2 + a[0] + b[0]) / 4, (v[1] * 2 + a[1] + b[1]) / 4]; }); for (let m = 0; m < 2; m++) r = r.flatMap((v, i) => { const w = r[(i + 1) % r.length]; return [[v[0] * 0.75 + w[0] * 0.25, v[1] * 0.75 + w[1] * 0.25], [v[0] * 0.25 + w[0] * 0.75, v[1] * 0.25 + w[1] * 0.75]]; }); rings.push(r); }
  M.set(k, (P = { ...c, rings, cracks: iceCracks(k, c.x, c.y) }));
  return P;
}
/** Plate `k`'s edge as a path on screen. */
function iceEdge(ctx, k, ox, oy, z) { ctx.beginPath(); for (const r of icePlate(k).rings) { r.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x * z, oy + y * z) : ctx.moveTo(ox + x * z, oy + y * z))); ctx.closePath(); } }
/** How far gone plate `k` is, in steps: 0 whole to ICE_UI.steps about to fall. */
function iceStep(k) { const I = S.ice; return I.st[k] === 1 ? ICE_UI.steps : I.st[k] || !(I.cr[k] > 0) ? 0 : clamp(Math.ceil(I.cr[k] / ICE.need[I.th[k]] * (ICE_UI.steps - 1)), 1, ICE_UI.steps - 1); }
/** Every crack plate `k` can show, middle at (cx, cy), as paths in tiles: from its middle out to its edge, forking; then round where it was hit. `at`: how far gone the plate is when it shows. */
function iceCracks(k, cx, cy) {
  const P = [], n = 9, R1 = [], h = (a, b) => hash2(k * 31 + a, b, 81);
  // straight runs with sharp turns, forking now and then, thinner as they go
  const walk = (x, y, a, len, w, d) => {
    const q = [[x, y]]; let u = x, v = y, s = 0;
    for (let m = 0; s < len && m < 12; m++) {
      const st = 0.35 + 0.65 * h(m, P.length + d * 9), b = a + (h(m + 20, P.length + d * 9) - 0.5) * 1.1; u += Math.cos(b) * st; v += Math.sin(b) * st; s += st; q.push([u, v]);
      if (d < 2 && h(m + 40, P.length + d * 9) < 0.34) walk(u, v, b + (h(m, 60) < 0.5 ? 0.75 : -0.75), (len - s) * 0.7, w * 0.6, d + 1);
    }
    P.push({ q, w }); return q;
  };
  // (the long ones first, taken in turn round the middle, so a few already reach every way)
  const from = [];
  for (let i = 0; i < n; i++) { const m = P.length; R1.push(walk(cx, cy, (i + h(i, 1) * 0.6) / n * 6.283, 1.9 + 1.3 * h(i, 2), 1, 0)); for (let q = m; q < P.length; q++) from[q] = [0, 0.42, 0.14, 0.56, 0.28, 0.7, 0.21, 0.49, 0.35][i]; }
  // round where it was hit, from one long crack to the next
  for (const [at, odds, a0] of [[1, 0.85, 0.5], [2, 0.8, 0.72]]) R1.forEach((q, i) => { const o = R1[(i + 1) % n]; if (q[at] && o[at] && h(i, 70 + at) < odds) { from[P.length] = a0 + 0.2 * h(i, 92); const m = [(q[at][0] + o[at][0]) / 2 + (h(i, 90) - 0.5) * 0.3, (q[at][1] + o[at][1]) / 2 + (h(i, 91) - 0.5) * 0.3]; P.push({ q: [q[at], m, o[at]], w: 0.55 }); } });
  P.forEach((c, i) => { c.at = from[i]; });
  return P;
}

/** What of the light stays the same all game: whose plate each pixel is (0 the lead, -1 off the map), how rough the ice is there, and the grain of the shafts. */
function iceFixed() {
  const O = S.ocean.ice; if (ICE_UI.fixed && ICE_UI.fixed.of === O) return ICE_UI.fixed;
  const q = ICE_UI.px, W = S.W, H = S.H, w = W * q, h = H * q, who = new Int16Array(w * h), rough = new Float32Array(w * h), grain = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x, a = (x + 0.5) / q, b = (y + 0.5) / q, i = Math.floor(a + (fbm(a * 0.9, b * 0.9, 61, 2) - 0.5) * 1.5), j = Math.floor(b + (fbm(a * 0.9 + 40, b * 0.9, 62, 2) - 0.5) * 1.5), p = i < 0 || j < 0 || i >= W || j >= H ? -1 : O.plate[j * W + i];
    who[o] = p; rough[o] = (0.72 + 0.56 * hash2(p, 5, 63)) * (0.7 + 0.6 * fbm(x / q / 2.2, y / q / 2.2, 64, 3));
    grain.data[o * 4 + 3] = 255 * clamp((fbm(x / q * 1.25, y / q * 1.25, 91, 3) - 0.42) * 4.2, 0, 1);
  }
  const seam = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; if (who[o] > 0 && (who[o + 1] !== who[o] || who[o + w] !== who[o]) && who[o + 1] > 0 && who[o + w] > 0) seam.push(o, o + 1, o + w); }
  for (const o of seam) rough[o] *= 0.45; // (the seams between plates are ridges: thicker, darker)
  return (ICE_UI.fixed = { of: O, w, h, who, rough, grain });
}
/** The light under the ceiling, `px` pixels a tile: made again when a plate changes. */
function iceSky() {
  const E = ICE_UI, I = S.ice, F = iceFixed(), was = E.sky && E.sky.of === F ? E.sky : null, n = I.st.length;
  let same = !!was, holes = !was; const code = new Uint8Array(n);
  for (let k = 1; k < n; k++) { code[k] = I.st[k] === 2 ? 40 : I.th[k] * 8 + iceStep(k); if (was && was.code[k] !== code[k]) { same = false; if ((was.code[k] >> 3) !== (code[k] >> 3)) holes = true; } }
  if (same) return was;
  const q = E.px, { w, h, who, rough, grain } = F, mk = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
  let sky = was && was.c, hole = was && was.hole, beam = was && was.beam, old = was && was.old, at = was ? was.at : -99;
  if (holes) {
    const bare = mk(w, h), hg = bare.getContext('2d'), hi = hg.createImageData(w, h), base = mk(w, h), bg = base.getContext('2d'), bi = bg.createImageData(w, h), D = E.day.map((v) => Math.round(v * 255));
    for (let o = 0; o < w * h; o++) {
      const p = who[o], on = p === 0 || (p > 0 && I.st[p] === 2), m = o * 4;
      if (on) { hi.data[m] = D[0]; hi.data[m + 1] = D[1]; hi.data[m + 2] = D[2]; hi.data[m + 3] = 255; }
      bi.data[m] = 90; bi.data[m + 1] = 190; bi.data[m + 2] = 235; bi.data[m + 3] = 255 * (on ? 0.3 : E.pass[p < 0 ? 2 : I.th[p]] * rough[o]);
    }
    hg.putImageData(hi, 0, 0); bg.putImageData(bi, 0, 0); hole = bare;
    old = was ? was.c : null; at = was ? R.time : -99;
    sky = mk(w, h); const g = sky.getContext('2d'); g.filter = `blur(${q * 0.18}px)`; g.drawImage(base, 0, 0); g.globalCompositeOperation = 'lighter';
    for (const [b, a] of [[0.28, 0.62], [1.1, 0.34], [3.2, 0.26]]) { g.filter = `blur(${q * b}px)`; g.globalAlpha = a; g.drawImage(hole, 0, 0); }
    // the shafts: the holes smeared the way the light falls, brightest at the foot
    const gr = mk(w, h), gg = gr.getContext('2d'); gg.putImageData(grain, 0, 0); gg.globalCompositeOperation = 'source-in'; gg.drawImage(hole, 0, 0);
    beam = mk(w, h); const sg = beam.getContext('2d'), N = 40; sg.globalCompositeOperation = 'lighter';
    for (let s = 0; s < N; s++) { const d = (s / N) * E.tall * q; sg.globalAlpha = 0.062 * (1 - s / N) ** 1.3; sg.drawImage(gr, E.lean[0] * d, E.lean[1] * d); sg.globalAlpha *= 0.2; sg.drawImage(hole, E.lean[0] * d, E.lean[1] * d); }
  }
  // the cracks: a hair of daylight, wide and soft by the time it is down on the sea bed
  const lines = mk(w * 2, h * 2), lg = lines.getContext('2d'), show = [], glow = mk(w * 2, h * 2), gl = glow.getContext('2d'); lg.lineCap = 'round'; lg.lineJoin = 'miter'; lg.strokeStyle = `rgb(${E.crack.map((v) => Math.round(v * 255))})`;
  for (let k = 1; k < n; k++) { const st = I.st[k] === 2 ? 0 : code[k] & 7, f = st / E.steps; if (st) for (const c of icePlate(k).cracks) if (c.at < f) { const wd = c.w * (0.55 + 0.45 * f); show.push({ P: c.q, w: wd, k }); lg.lineWidth = q * 2 * 0.12 * wd; lg.beginPath(); c.q.forEach(([x, y], i) => (i ? lg.lineTo(x * q * 2, y * q * 2) : lg.moveTo(x * q * 2, y * q * 2))); lg.stroke(); } }
  gl.globalCompositeOperation = 'lighter'; if (show.length) { gl.filter = `blur(${q * 0.1}px)`; gl.globalAlpha = 0.95; gl.drawImage(lines, 0, 0); gl.filter = `blur(${q * 0.44}px)`; gl.globalAlpha = 0.55; gl.drawImage(lines, 0, 0); }
  let shaft = beam; if (show.length) { shaft = mk(w, h); const sg = shaft.getContext('2d'); sg.drawImage(beam, 0, 0); sg.globalCompositeOperation = 'lighter'; for (let s = 0; s < 20; s++) { const d = (s / 40) * E.tall * q; sg.globalAlpha = 0.05 * (1 - s / 40) ** 1.5; sg.drawImage(lines, E.lean[0] * d, E.lean[1] * d, w, h); } }
  return (E.sky = { of: F, code, c: sky, old, at, hole, beam, glow: show.length ? glow : null, show, shaft });
}
/** Into the sea's own light (context `b`, a tile `q` wide, the map's corner at (x0, y0)): the ceiling's. */
function iceLight(b, x0, y0, q) {
  const K = iceSky(), W = S.W * q, H = S.H * q, T = natStill() ? 0 : R.time, f = natStill() ? 1 : clamp((R.time - K.at) / ICE_UI.fade, 0, 1);
  b.globalCompositeOperation = 'source-over'; b.fillStyle = 'rgba(5,20,36,0.56)'; b.fillRect(0, 0, b.canvas.width, b.canvas.height); // (darker down here than the open sea)
  b.globalCompositeOperation = 'screen'; if (K.old && f < 1) { b.globalAlpha = 1 - f; b.drawImage(K.old, x0, y0, W, H); } b.globalAlpha = f; b.drawImage(K.c, x0, y0, W, H); b.globalAlpha = 1;
  if (K.glow) b.drawImage(K.glow, x0, y0, W, H);
  if (gfxStep() === 'saver') return;
  // the surface's ripples, thrown on the sea bed in the daylight
  const C = ICE_UI.rip || (ICE_UI.rip = document.createElement('canvas')); if (C.width !== b.canvas.width || C.height !== b.canvas.height) { C.width = b.canvas.width; C.height = b.canvas.height; } const g = C.getContext('2d'), p = g.createPattern(seaWeb(), 'repeat');
  g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, C.width, C.height);
  for (const [v, k, a] of [[0.10, 58, 0.75], [-0.07, 43, 0.5]]) { p.setTransform(new DOMMatrix([q / k, 0.12 * q / k, -0.1 * q / k, q / k, x0 + T * v * q, y0 + Math.sin(T * 0.3 + k) * 0.2 * q])); g.globalAlpha = a; g.fillStyle = p; g.fillRect(0, 0, C.width, C.height); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(K.hole, x0, y0, W, H);
  b.globalAlpha = 0.5 * f; b.drawImage(C, 0, 0); b.globalAlpha = 1;
}
/** One heap of ice (`h`, of iceGeo) into `g`, `q` pixels a tile, the map's corner at (x0, y0). False if its picture isn't in yet. */
function iceHeap(g, h, x0, y0, q, core) {
  const w = 5 * h.s * q, im = iceSized(`heap-${h.n}${core ? '-core' : ''}`, w), x = x0 + h.x * q, y = y0 + (h.y - 0.35) * q; if (!im) return false;
  if (!h.f) g.drawImage(im, x - w / 2, y - w / 2, w, w); else { g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(im, -w / 2, -w / 2, w, w); g.restore(); }
  return true;
}
/**
 * The walls. Eighty big heaps lie over one another in one view, and each is drawn twice, so they are drawn once into
 * squares of `cell` tiles and those are what each frame draws: at one of a few sizes, a few new squares a frame, made
 * again only where a wall was opened. Very near, the few heaps in view are drawn themselves.
 */
function iceHeaps(ctx, ox, oy, z, v0, v1, core) {
  const G = iceGeo(), K = ICE_UI.bake, C = K.cell, d = R.dpr || 1, base = core ? ICE_UI.core : 1, lv = K.sizes.find((v) => v >= z * d * 0.95), seen = (h) => h.x > v0.x - 3 && h.x < v1.x + 3 && h.y > v0.y - 3 && h.y < v1.y + 3;
  ctx.globalAlpha = base;
  if (!lv) { for (const h of G.heaps) if (seen(h)) iceHeap(ctx, h, ox, oy, z, core); return; }
  if (!G.by) { G.by = new Map(); for (const h of G.heaps) { const r = 2.5 * h.s; for (let b = Math.floor((h.y - 0.35 - r) / C); b <= Math.floor((h.y - 0.35 + r) / C); b++) for (let a = Math.floor((h.x - r) / C); a <= Math.floor((h.x + r) / C); a++) { const k = a + ',' + b, L = G.by.get(k) || { a, b, l: [], sig: '' }; L.l.push(h); L.sig += `${h.n}${h.f ? '-' : '+'}${h.x.toFixed(2)},${h.y.toFixed(2)},${h.s.toFixed(2)};`; G.by.set(k, L); } } }
  const at = (v, o) => Math.round((o + v * z) * d) / d, put = K.put; K.t++; let fresh = K.most;
  for (const [k, L] of G.by) {
    if ((L.a + 1) * C < v0.x || L.a * C > v1.x || (L.b + 1) * C < v0.y || L.b * C > v1.y) continue;
    const id = `${k},${lv}${core ? 'c' : ''}`, X = at(L.a * C, ox), Y = at(L.b * C, oy), W = at((L.a + 1) * C, ox) - X, H = at((L.b + 1) * C, oy) - Y; let B = put.get(id);
    if ((!B || B.sig !== L.sig) && fresh > 0) { // (a pixel more on every side, so that no line shows where two squares meet; the light in the ice brighter than it is used, to keep its fine steps)
      const c = B ? B.c : document.createElement('canvas'), n = C * lv + 2; if (c.width !== n) c.width = c.height = n;
      const g = c.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, n, n); if (core) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = K.keep; }
      let all = true; for (const h of L.l) all = iceHeap(g, h, 1 - L.a * C * lv, 1 - L.b * C * lv, lv, core) && all;
      fresh--; if (all) put.set(id, B = { c, sig: L.sig, t: 0 });
    }
    if (B && B.sig === L.sig) { B.t = K.t; ctx.globalAlpha = core ? base / K.keep : 1; ctx.drawImage(B.c, 1, 1, C * lv, C * lv, X, Y, W, H); continue; }
    ctx.save(); ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip(); ctx.globalAlpha = base; for (const h of L.l) iceHeap(ctx, h, ox, oy, z, core); ctx.restore(); // (its turn comes in the next frames)
  }
  if (put.size > K.room) for (const [id, B] of [...put].sort((a, b) => a[1].t - b[1].t).slice(0, put.size - K.room)) if (B.t < K.t - 2) put.delete(id);
}
/** The heaps, and the plates that have come down, on the ground before its light (`core`: the light inside them, after it). */
function iceFloor(ctx, ox, oy, z, v0, v1, core) {
  const I = S.ice, base = core ? ICE_UI.core : 1;
  const put = (n, x, y, w, h, s, f) => { if (x < v0.x - 4 || x > v1.x + 4 || y < v0.y - 4 || y > v1.y + 4) return; const im = iceSized(core ? n + '-core' : n, w * s * z * (R.drawScale || 1)); if (!im) return; w *= s * z; h *= s * z; x = ox + x * z; y = oy + y * z; if (!f) { ctx.drawImage(im, x - w / 2, y - h / 2, w, h); return; } ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); };
  ctx.save(); if (core) ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = base;
  for (let k = 1; k < I.melt.length; k++) { // (a broken plate gets smaller as it melts, and is gone in its last seconds)
    const left = I.melt[k] - S.time; if (!(left > 0)) continue;
    ctx.globalAlpha = base * clamp(left / 12, 0, 1); const s = 0.72 + 0.28 * clamp(left / ICE.lie, 0, 1);
    for (const p of iceBroken(k)) put(p.n, p.x, p.y, p.w, p.h, p.s * s, p.f);
  }
  ctx.globalAlpha = base;
  iceHeaps(ctx, ox, oy, z, v0, v1, core);
  if (core) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; // (each crack's bright middle)
    for (const { P, w } of iceSky().show) { if (P[0][0] < v0.x - 5 || P[0][0] > v1.x + 5 || P[0][1] < v0.y - 5 || P[0][1] > v1.y + 5) continue; ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x * z, oy + y * z) : ctx.moveTo(ox + x * z, oy + y * z))); ctx.globalAlpha = 1; for (const [k, a] of [[0.075, 0.10], [0.024, 0.24]]) { ctx.strokeStyle = `rgba(190,246,255,${a})`; ctx.lineWidth = Math.max(0.7, k * w * z); ctx.stroke(); } }
    for (let k = 1; k < I.st.length; k++) if (I.st[k] === 1) iceWarn(ctx, k, ox, oy, z);
  }
  ctx.restore();
}
/** About to fall: a ring round what it will land on, quicker as it comes. */
function iceWarn(ctx, k, ox, oy, z) {
  const left = clamp(S.ice.t[k] - S.time, 0, ICE.warn), T = natStill() ? 0 : R.time, on = 0.72 + 0.28 * Math.sin((ICE.warn - left) * (5 + 9 * (1 - left / ICE.warn)));
  ctx.save(); ctx.globalAlpha = 1; iceEdge(ctx, k, ox, oy, z); ctx.fillStyle = `rgba(255,110,50,${(0.10 * on).toFixed(3)})`; ctx.fill();
  ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = `rgba(255,150,84,${(0.95 * on).toFixed(3)})`; ctx.lineWidth = Math.max(1.6, z * 0.05); ctx.setLineDash([z * 0.34, z * 0.2]); ctx.lineDashOffset = -T * z * 0.5; ctx.stroke(); ctx.restore();
}
/** One piece on its way down, `h` tiles up: larger and higher up the screen the higher it is, its shadow under it, a trail of bubbles over it. */
function iceSinks(ctx, p, h, ox, oy, z, seed) {
  const im = iceWet(p.n); if (!im) return;
  const w = p.w * p.s * z, l = p.h * p.s * z, x = ox + p.x * z, y = oy + p.y * z, r = w * 0.3, sh = clamp(1 - h / 7, 0.1, 1);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,6,12,${0.55 * sh})`); g.addColorStop(1, 'rgba(0,6,12,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, 7); ctx.fill();
  const s = 1 + 0.06 * h, up = h * 0.65 * z, sway = Math.sin(h * 1.7 + seed) * 0.12; ctx.save(); ctx.translate(x + sway * z, y - up); ctx.rotate(sway * 0.9); if (p.f) ctx.scale(-1, 1); ctx.globalAlpha = clamp((7 - h) / 1.5, 0, 0.97); ctx.drawImage(im, -w * s / 2, -l * s / 2, w * s, l * s); ctx.restore();
  ctx.fillStyle = 'rgba(214,246,255,0.55)'; for (let q = 0; q < 9; q++) { const a = hash2(q, seed, 95), b = hash2(q, seed, 96); ctx.beginPath(); ctx.arc(x + (a - 0.5) * w * 0.4, y - up - w * 0.15 - b * z * 1.5, (0.4 + 1.1 * a * b) * z / 40, 0, 7); ctx.fill(); }
}
/** The ice on its way down: lumps off every plate about to fall, then the plate itself, piece by piece to where it will lie. */
function iceSinking(ctx, ox, oy, z, inView) {
  const I = S.ice, E = ICE_UI;
  for (let k = 1; k < I.st.length; k++) {
    if (I.st[k] !== 1) continue;
    const P = icePlate(k), left = I.t[k] - S.time; if (!inView(P.x, P.y, 5)) continue;
    const L = iceTiles(k);
    for (let q = 0; q < 7; q++) { const lands = E.sink * 0.7 + (q / 7) * (ICE.warn - E.crumb - E.sink * 0.4), h = (left - lands) / E.crumb; if (h <= 0 || h > 1) continue; const t = L[Math.floor(hash2(q, k, 97) * L.length)]; iceSinks(ctx, { n: `bits-${1 + (q + k) % 4}`, w: 2, h: 2, x: (t % S.W) + 0.5, y: ((t / S.W) | 0) + 0.5, s: 0.55 + 0.4 * hash2(q, k, 98), f: q & 1 }, h * 6.5, ox, oy, z, q + k); }
    if (left < E.sink) iceBroken(k).forEach((p, q) => iceSinks(ctx, p, clamp(left / E.sink + 0.12 * (q % 4) * (left / E.sink), 0, 1) ** 0.9 * 7, ox, oy, z, q));
  }
}
/** Shots at the ice, a wall giving way, a plate landing: the game's effects (S.fx) of this map. */
function iceFx(ctx, ox, oy, z, inView) {
  for (const f of S.fx) {
    if ((f.type !== 'icefall' && f.type !== 'icebreak' && f.type !== 'icehit') || f.t < 0 || f.t >= f.life) continue;
    const first = !SEA_FX.seen.has(f), k = f.t / f.life, x = ox + f.x * z, y = oy + f.y * z, rnd = Math.random; if (first) SEA_FX.seen.add(f);
    if (!inView(f.x, f.y, 5)) continue;
    if (f.type === 'icefall') {
      if (first) { const L = iceTiles(f.k); for (let q = 0; q < L.length; q += 3) seaSilt((L[q] % S.W) + 0.5, ((L[q] / S.W) | 0) + 0.7, 1.1, 1); for (let q = seaSome(16); q--;) { const t = L[Math.floor(rnd() * L.length)]; seaBit('b', (t % S.W) + rnd(), ((t / S.W) | 0) + rnd(), 0.3 + 0.3 * rnd(), 2.2 + rnd(), 1, 0, 0, rnd() * 0.6); } }
      const r = (1 + 3.4 * Math.sqrt(k)) * z; ctx.save(); ctx.globalAlpha = 0.5 * (1 - k); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(seaRing1(), x - r, y - r * 0.8, 2 * r, 1.6 * r); ctx.restore();
    } else if (f.type === 'icebreak') {
      if (first) { seaSilt(f.x, f.y + 0.2, 0.8, 0.9); for (let q = seaSome(6); q--;) seaBit('b', f.x + (rnd() - 0.5) * 0.7, f.y + (rnd() - 0.5) * 0.5, 0.25, 1.6 + rnd(), 0.9, 0, 0, rnd() * 0.4); }
      ctx.save(); ctx.globalAlpha = clamp(3 * (1 - k), 0, 1); for (let q = 0; q < 5; q++) { const a = 6.283 * hash2(q, f.seed || 0, 85), d = (0.2 + 0.75 * hash2(q, f.seed || 0, 86)) * Math.sqrt(k), im = iceImg(`bits-${1 + q % 4}`), s = (0.8 - 0.35 * k) * z; if (im) ctx.drawImage(im, x + Math.cos(a) * d * z - s / 2, y + (Math.sin(a) * d * 0.8 - 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.4))) * z - s / 2, s, s); } ctx.restore();
    } else { // (a hit on the ceiling: a flash of daylight, and crumbs of ice sinking out of it)
      const r = (0.7 + 1.5 * Math.sqrt(k)) * z, up = 2.2 * z; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85 * (1 - k) ** 2; const g = ctx.createRadialGradient(x, y - up, 0, x, y - up, r); g.addColorStop(0, 'rgba(236,252,255,1)'); g.addColorStop(0.4, 'rgba(150,226,250,0.45)'); g.addColorStop(1, 'rgba(120,210,245,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - up - r, 2 * r, 2 * r); ctx.restore();
      if (first) for (let q = seaSome(6); q--;) seaBit('b', f.x + (rnd() - 0.5) * 0.8, f.y - 2, 0.22, 1.2 + rnd(), 0.8, 0, 0, rnd() * 0.3);
      ctx.save(); ctx.globalAlpha = clamp(2.5 * (1 - k), 0, 1); for (let q = 0; q < 4; q++) { const im = iceImg(`bits-${1 + (q + (f.seed | 0)) % 4}`), s = 0.55 * z, dx = (hash2(q, f.seed || 0, 87) - 0.5) * 1.5; if (im) ctx.drawImage(im, x + dx * (0.4 + 0.6 * k) * z - s / 2, y - (2.2 * (1 - k * (0.75 + 0.25 * hash2(q, 1, 88)))) * z - s / 2, s, s); } ctx.restore();
    }
  }
}
/** The daylight slanting down, over everything in it, and what sinks through it. */
function iceShafts(ctx, ox, oy, z) {
  const T = natStill() ? 0 : R.time, inView = (x, y, m) => { const sx = ox + x * z, sy = oy + y * z; return sx > -m * z && sy > -m * z && sx < R.w + m * z && sy < R.h + m * z; };
  if (!natStill()) { iceSinking(ctx, ox, oy, z, inView); iceFx(ctx, ox, oy, z, inView); }
  const K = iceSky(); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = ICE_UI.beam * (0.92 + 0.08 * Math.sin(T * 0.7)); ctx.drawImage(K.shaft, ox, oy, S.W * z, S.H * z); ctx.restore();
  iceAimDraw(ctx, ox, oy, z);
}

/* ------------------------------------------------------------------ what the game says of it, and the buttons */

/** What the pointer rests on, for the hover text (seaTip): [key, name, a few words], or null. */
function iceTip(t) {
  if (iceWallAt(t)) return ['icewall', 'Ice wall', 'Explosions and Torches open it']; // (nothing passes it but submarines)
  const k = S.ocean.ice.plate[t], I = S.ice; if (S.cave[t]) return null;
  if (!k) return S.res[t] ? null : ['lead', 'Open water', 'No ice overhead. Daylight comes in and nothing can fall here'];
  if (I.st[k] === 1) return ['icedue', 'The ice is about to fall', `In ${Math.max(1, Math.ceil(I.t[k] - S.time))} seconds`];
  if (I.st[k] === 2) return I.melt[k] > S.time ? ['iceslab', 'Broken ice', `Robots cross it at half speed; it melts in ${Math.ceil(I.melt[k] - S.time)} seconds`] : S.res[t] ? null : ['icehole', 'Hole in the ice', `Daylight; it freezes over in ${iceClock(I.t[k] - S.time)}`];
  return S.res[t] ? null : ['ice' + k, ['', 'Thin ice overhead', 'Ice overhead', 'Thick ice overhead'][I.th[k]], iceLeft(k)];
}
function iceClock(s) { s = Math.max(0, Math.ceil(s)); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} seconds`; }
/** How much more plate `k` takes, in words. */
function iceLeft(k) { const n = Math.ceil(ICE.need[S.ice.th[k]] - S.ice.cr[k]); return `${n} more explosion${n === 1 ? '' : 's'} bring${n === 1 ? 's' : ''} it down`; }

/** Shoot the Ice: pick the spot, for these Pikes and Mortar Pits. */
function startIceAim(ids) { if (ids.length) { sfx('click'); startSpaceMode('ice', ids[0], { ids }); } }
function iceBanner(err) { showBanner(err + 'Tap the <b>ice</b> to bring down (ringed as you point), or an <b>ice wall</b> to shoot a way through it.', null, 'Cancel'); }
function iceAimTap(A, i, j) {
  act('iceShot', [A.ids, i, j], (r) => {
    if (!r || !r.n) { sfx('error'); showSpaceBanner((r && r.why) || 'They are gone.'); return; }
    sfx('order'); setMode('normal'); iceShotSaid(r.n, i, j);
  });
}
function iceShotSaid(n, i, j) {
  const t = tIdx(i, j), wall = iceWallAt(t), k = S.ocean.ice.plate[t];
  addFx('ring', i + 0.5, j + 0.5, { color: '#8fe8ff' });
  toast(wall ? 'Shooting a way through the ice wall.' : `Shooting the ice: ${Math.ceil((ICE.need[S.ice.th[k]] - S.ice.cr[k]) / ICE.aimed)} hits bring it down.`, 'good');
  if (UI.sheetFor) refreshSheet();
}
/** The ice that would come down on the spot under the pointer, ringed; and what each of your Pikes and Mortar Pits is shooting at. */
function iceAimDraw(ctx, ox, oy, z) {
  const A = R.mode === 'space' && UI.spaceAct && UI.spaceAct.kind === 'ice' ? UI.spaceAct : null, at = A && R.aimHover;
  if (at && inMap(at.i, at.j)) {
    const t = tIdx(at.i, at.j), wall = iceWallAt(t), no = iceShotWhy(t), k = S.ocean.ice.plate[t], b = getE(A.ids[0]), far = !no && b && b.ent === 'b' && b.type === 'mortar' && iceMortarWhy(b, t); ctx.save();
    ctx.strokeStyle = no || far ? 'rgba(255,107,107,0.9)' : '#8fe8ff'; ctx.lineWidth = Math.max(2, z * 0.05); ctx.fillStyle = no || far ? 'rgba(255,107,107,0.08)' : 'rgba(143,232,255,0.14)';
    if (wall) for (const u of iceLine(t, at.i, at.j)) { const x = ox + (u % S.W) * z, y = oy + ((u / S.W) | 0) * z; ctx.fillRect(x, y, z, z); ctx.strokeRect(x + 1, y + 1, z - 2, z - 2); }
    else if (k && !S.cave[t]) { iceEdge(ctx, k, ox, oy, z); ctx.fill(); ctx.stroke(); }
    if (!no && !wall && !far) { const P = icePlate(k), says = `${Math.ceil((ICE.need[S.ice.th[k]] - S.ice.cr[k]) / ICE.aimed)} hits`; ctx.font = `700 ${Math.max(12, Math.min(18, z * 0.42))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(2,14,22,0.85)'; ctx.strokeText(says, ox + P.x * z, oy + P.y * z); ctx.fillStyle = '#dff8ff'; ctx.fillText(says, ox + P.x * z, oy + P.y * z); }
    ctx.restore();
  }
  const mine = (e) => e && !e.dead && e.owner === ME, sel = [R.selected, ...(UI.sel || [])].map(getE).filter(mine);
  for (const e of sel) { const t = e.ent === 'b' ? e.iceT : e.task && e.task.type === 'ice' ? e.task.t : undefined; if (t === undefined) continue; const x = ox + ((t % S.W) + 0.5) * z, y = oy + (((t / S.W) | 0) + 0.5) * z, c = e.ent === 'b' ? bCentre(e) : e; ctx.save(); ctx.strokeStyle = 'rgba(143,232,255,0.75)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(ox + c.x * z, oy + c.y * z); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(x, y, z * 0.4, 0, 7); ctx.stroke(); ctx.restore(); }
}

/** A right-click on an ice wall: of the robots `ids`, Torches cut a way through it and Pikes shoot one; they are taken off the list. True when that was all of them. */
function iceWallOrder(ids, i, j, done) {
  if (!inMap(i, j) || !iceWallAt(tIdx(i, j))) return false;
  const of = (f) => ids.filter((id) => { const u = getE(id); return u && u.owner === ME && BOTS[u.type] && f(BOTS[u.type], u); }), T = of((b) => b.flame), P = of((b, u) => u.type === 'pike');
  const say = (r, text) => { if (!r || !r.n) { sfx('error'); toast((r && r.why) || 'They are gone.', 'warn'); return; } sfx('order'); addFx('ring', i + 0.5, j + 0.5, { color: '#8fe8ff' }); toast(text(r.n), 'good'); if (done) done(); };
  if (T.length) act('iceCut', [T, i, j], (r) => say(r, (n) => `${n === 1 ? 'The Torch cuts' : `${n} Torches cut`} a way through the ice wall.`));
  if (P.length) act('iceShot', [P, i, j], (r) => say(r, (n) => `${n === 1 ? 'The Pike shoots' : `${n} Pikes shoot`} a way through the ice wall.`));
  if (!T.length && !P.length) { sfx('error'); toast('An ice wall: only Torches, Pikes and Mortar Pits can open it.', 'warn'); return true; }
  ids.splice(0, ids.length, ...ids.filter((id) => !T.includes(id) && !P.includes(id)));
  return !ids.length;
}
/** The selection bar's Shoot the Ice: shown with Pikes of yours in the selection. */
function refreshIceSel() {
  const el = $('sel-ice'), ids = S.ice && UI.sel.length ? UI.sel.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === ME && u.type === 'pike'; }) : [];
  if (!el) return;
  el.hidden = !ids.length || !!UI.watch;
  if (ids.length) el.onclick = () => startIceAim(ids);
}
/** A Mortar Pit's own section on its panel. */
function iceMortarSection() { return '<div class="section-label">Ice</div><div class="btn-row"><button class="btn" id="sh-ice">Shoot the Ice</button><button class="btn ghost" id="sh-ice-stop">Stop</button></div><p class="hint" id="sh-ice-hint"></p>'; }
function bindIceMortar(b) {
  if (!$('sh-ice')) return;
  $('sh-ice').onclick = () => startIceAim([b.id]);
  if ($('sh-ice-stop')) $('sh-ice-stop').onclick = () => act('focus', [[b.id], 0], () => { sfx('click'); refreshSheet(); });
}
function refreshIceMortar(b) {
  const el = $('sh-ice-hint'); if (!el) return;
  const on = b.iceT !== undefined, says = on ? 'Shooting the ice. It fires at nothing else until the ice falls.' : `Its shells crack the ice overhead: a shell counts as ${ICE.aimed} explosions. Reach ${BDEFS.mortar.minRange} to ${Math.round((BDEFS.mortar.range + auraRange(b)) * 10) / 10} tiles.`;
  $('sh-ice-stop').disabled = !on; if (el.textContent !== says) el.textContent = says;
}

/** The map picker's little picture (seaThumb): the open crack across the middle, an ice wall with its two gaps before each base, kelp and fields. */
function iceThumb(D, dot) {
  const { X, Y, U, mh, mw, line } = D, turn = (L) => L.map(([u, v]) => [1 - u, 1 - v]);
  const lead = [[0, 0.385], [0.2, 0.42], [0.42, 0.485], [0.58, 0.515], [0.8, 0.58], [1, 0.615]];
  for (const [c, w] of [['rgba(120,206,216,0.16)', 0.2], ['rgba(120,206,216,0.2)', 0.14], ['rgba(140,220,226,0.24)', 0.08]]) line(lead, c, Math.max(1, mh * w)); // (daylight, not ice)
  const wall = [[[0, 0.665], [0.12, 0.69]], [[0.26, 0.675], [0.4, 0.67], [0.52, 0.71], [0.62, 0.79], [0.68, 0.815]], [[0.77, 0.835], [0.9, 0.86], [1, 0.9]]];
  for (const P of [...wall, ...wall.map(turn)]) { line(P, '#4f96b6', Math.max(2, mh * 0.056)); line(P.map(([u, v]) => [u, v - 0.01]), '#d8f3fc', Math.max(1, mh * 0.026)); }
  for (const [u, v, r] of [[0.56, 0.665, 0.02], [0.93, 0.745, 0.018], [0.05, 0.585, 0.018]]) for (const [a, b] of [[u, v], [1 - u, 1 - v]]) { D.ctx.fillStyle = '#a9dcf0'; D.ctx.beginPath(); D.ctx.ellipse(X(a), Y(b), Math.max(1, U * r * 2), Math.max(1, U * r), 0.4, 0, 7); D.ctx.fill(); }
  for (const [u, v] of [[0.51, 0.785], [0.12, 0.485]]) for (let k = 0; k < 6; k++) dot(u + (hash2(k, 3, 97) - 0.5) * 0.1, v + (hash2(k, 4, 97) - 0.5) * 0.05, 0.02, '#3f8f6e');
  for (const [u, v, k] of [[0.18, 0.78, 1], [0.4, 0.8, 2], [0.7, 0.91, 1], [0.32, 0.58, 2], [0.74, 0.7, 3], [0.62, 0.62, 1]]) { dot(u, v, 0.028, THUMB.res[k]); dot(u + 0.05, v + 0.012, 0.022, THUMB.res[k]); }
}

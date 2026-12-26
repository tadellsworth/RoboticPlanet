'use strict';
/*
 * Under the Ice, drawn (looks only: js/ocean-ice.js has the map and the rules). The ceiling itself is never drawn, since the
 * camera looks down through it: it is seen by the light it lets through.
 *   - iceSky    the light on the sea bed under each plate (thin ice pale, thick ice black), the cracks as lines of light, and
 *               a pool of daylight under each hole and the lead. Laid into the sea's own light (seaBedLight).
 *   - iceShafts the daylight slanting down through the holes, over everything standing in it.
 *   - iceFloor  the heaps of ice that wall the sea bed, and the plates that have come down (renderer/b/seaice.js).
 */
const ICE_UI = {
  px: 8,                 // pixels a tile of the ceiling's light
  pass: [0, 0.30, 0.13, 0.03], // how much light a plate lets through, by how thick it is (thin, ordinary, thick)
  day: [0.60, 0.92, 1], crack: [0.72, 0.97, 1],
  lean: [-0.42, -1], tall: 5.2, // the shafts lean this way (up the screen and to the left), and how many tiles of them show
  look: null, img: new Map(), sky: null, geo: null,
};
function iceOn() { return !!(S && S.ocean && S.ocean.ice); }
/** Picture `n` of the ice, null till it is in. */
function iceImg(n) { let e = ICE_UI.img.get(n); if (!e) { e = { img: null }; ICE_UI.img.set(n, e); const im = new Image(); im.onload = () => { e.img = im; }; im.src = (ICE_UI.dir || 'art/sea/ice-') + n + '.webp'; } return e.img; }

/** What stays as it is for a game: which tiles are wall, and where each heap stands ({ x, y, n, s, f }, from the top of the map down). */
function iceGeo() {
  const O = S.ocean.ice; if (ICE_UI.geo && ICE_UI.geo.of === O && ICE_UI.geo.n === O.wall.length) return ICE_UI.geo;
  const W = S.W, wall = new Uint8Array(S.W * S.H), heaps = []; for (const t of O.wall) wall[t] = 1;
  const at = (i, j) => (inMap(i, j) ? wall[j * W + i] : 0), todo = new Set(O.wall);
  const order = [...O.wall].sort((a, b) => { const n = (t) => { let k = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) k += at(t % W + x, ((t / W) | 0) + y); return k; }; return n(b) - n(a) || hash2(a, 3, 7) - hash2(b, 3, 7); });
  for (const t of order) {
    if (!todo.has(t)) continue;
    const i = t % W, j = (t / W) | 0; let n = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) n += at(i + x, j + y);
    const s = 0.72 + 0.46 * (n / 9) + 0.14 * hash2(i, j, 71);
    heaps.push({ x: i + 0.5 + (hash2(i, j, 72) - 0.5) * 0.5, y: j + 0.55 + (hash2(i, j, 73) - 0.5) * 0.4, n: 1 + Math.floor(hash2(i, j, 74) * 6) % 6, s, f: hash2(i, j, 75) < 0.5 });
    const r = 0.86 * s; for (const u of [...todo]) if (((u % W) - i) ** 2 + (((u / W) | 0) - j) ** 2 <= r * r) todo.delete(u);
  }
  heaps.sort((a, b) => a.y - b.y);
  return (ICE_UI.geo = { of: O, n: O.wall.length, wall, heaps });
}
function iceWallAt(t) { return !!iceGeo().wall[t]; }

/** The cracks of plate `k` at step `c` (1 a few, 2 many), as paths in tiles: from a point near its middle out to its edge, forking. */
function iceCracks(k, c, cx, cy) {
  const P = [], n = c === 1 ? 5 : 9, R1 = [], h = (a, b) => hash2(k * 31 + a, b, 81);
  // straight runs with sharp turns, forking now and then, thinner as they go
  const walk = (x, y, a, len, w, d) => {
    const q = [[x, y]]; let u = x, v = y, s = 0;
    for (let m = 0; s < len && m < 12; m++) {
      const st = 0.35 + 0.65 * h(m, P.length + d * 9), b = a + (h(m + 20, P.length + d * 9) - 0.5) * 1.1; u += Math.cos(b) * st; v += Math.sin(b) * st; s += st; q.push([u, v]);
      if (d < 2 && h(m + 40, P.length + d * 9) < 0.34) walk(u, v, b + (h(m, 60) < 0.5 ? 0.75 : -0.75), (len - s) * 0.7, w * 0.6, d + 1);
    }
    P.push({ q, w }); return q;
  };
  for (let i = 0; i < n; i++) R1.push(walk(cx, cy, (i + h(i, 1) * 0.6) / n * 6.283, 1.9 + 1.3 * h(i, 2), 1, 0));
  // round where it was hit, from one long crack to the next
  for (const [at, odds] of c === 1 ? [[1, 0.5]] : [[1, 0.85], [2, 0.8]]) R1.forEach((q, i) => { const o = R1[(i + 1) % n]; if (q[at] && o[at] && h(i, 70 + at) < odds) { const m = [(q[at][0] + o[at][0]) / 2 + (h(i, 90) - 0.5) * 0.3, (q[at][1] + o[at][1]) / 2 + (h(i, 91) - 0.5) * 0.3]; P.push({ q: [q[at], m, o[at]], w: 0.55 }); } });
  return P;
}
/** The light under the ceiling, `px` pixels a tile, made again when a plate changes. S.ice (a prototype's): { crack: {plate: step}, open: [plate] }. */
function iceSky() {
  const O = S.ocean.ice, st = S.ice || { crack: {}, open: [] }, key = JSON.stringify(st) + O.wall.length, E = ICE_UI; if (E.sky && E.sky.key === key && E.sky.of === O) return E.sky;
  const q = E.px, W = S.W, H = S.H, w = W * q, h = H * q, mk = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; }, open = new Uint8Array(W * H), op = new Set(st.open);
  for (const t of O.lead) open[t] = 1; for (let t = 0; t < W * H; t++) if (op.has(O.plate[t])) open[t] = 1;
  const plateAt = (x, y) => { const i = Math.floor(x + (fbm(x * 0.9, y * 0.9, 61, 2) - 0.5) * 1.5), j = Math.floor(y + (fbm(x * 0.9 + 40, y * 0.9, 62, 2) - 0.5) * 1.5); return j < 0 || i < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const hole = mk(w, h), hg = hole.getContext('2d'), hi = hg.createImageData(w, h), base = mk(w, h), bg = base.getContext('2d'), bi = bg.createImageData(w, h), who = new Int16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x, t = plateAt((x + 0.5) / q, (y + 0.5) / q), p = t < 0 ? -1 : O.plate[t], on = t >= 0 && open[t]; who[o] = t < 0 ? -1 : on ? -2 : p;
    if (on) { hi.data[o * 4] = hi.data[o * 4 + 1] = hi.data[o * 4 + 2] = 255; hi.data[o * 4 + 3] = 255; }
    const th = t < 0 ? 2 : O.thick[p] || 1, a = on ? 0.3 : E.pass[th] * (0.72 + 0.56 * hash2(p, 5, 63)) * (0.7 + 0.6 * fbm(x / q / 2.2, y / q / 2.2, 64, 3)); bi.data[o * 4] = 90; bi.data[o * 4 + 1] = 190; bi.data[o * 4 + 2] = 235; bi.data[o * 4 + 3] = 255 * a;
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; if (who[o] > 0 && (who[o + 1] !== who[o] || who[o + w] !== who[o]) && who[o + 1] > 0 && who[o + w] > 0) for (const u of [o, o + 1, o + w]) bi.data[u * 4 + 3] *= 0.45; } // (the seams between plates are ridges: thicker, darker)
  hg.putImageData(hi, 0, 0); bg.putImageData(bi, 0, 0);
  const sky = mk(w, h), g = sky.getContext('2d'); g.filter = `blur(${q * 0.18}px)`; g.drawImage(base, 0, 0); g.globalCompositeOperation = 'lighter';
  const D = E.day.map((v) => Math.round(v * 255)), tint = mk(w, h), tg = tint.getContext('2d'); tg.drawImage(hole, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = `rgb(${D})`; tg.fillRect(0, 0, w, h);
  for (const [b, a] of [[0.28, 0.62], [1.1, 0.34], [3.2, 0.26]]) { g.filter = `blur(${q * b}px)`; g.globalAlpha = a; g.drawImage(tint, 0, 0); }
  // the cracks: a hair of daylight, wide and soft by the time it is down on the sea bed
  const lines = mk(w * 2, h * 2), lg = lines.getContext('2d'); lg.lineCap = 'round'; lg.lineJoin = 'miter'; lg.strokeStyle = `rgb(${E.crack.map((v) => Math.round(v * 255))})`;
  const paths = [];
  for (const [k, c] of Object.entries(st.crack)) { let sx = 0, sy = 0, n = 0; for (let t = 0; t < W * H; t++) if (O.plate[t] === +k) { sx += t % W + 0.5; sy += ((t / W) | 0) + 0.5; n++; } if (n) for (const { q: P, w: wd } of iceCracks(+k, c, sx / n, sy / n)) { paths.push({ P, w: wd * (c === 1 ? 0.7 : 1) }); lg.lineWidth = q * 2 * (c === 1 ? 0.07 : 0.12) * wd; lg.beginPath(); P.forEach(([x, y], i) => (i ? lg.lineTo(x * q * 2, y * q * 2) : lg.moveTo(x * q * 2, y * q * 2))); lg.stroke(); } }
  // the shafts: the holes and the cracks smeared the way the light falls, brightest at the foot
  const shaft = mk(w, h), sg = shaft.getContext('2d'), n = 40, L = E.lean, grain = mk(w, h), gg = grain.getContext('2d'), gi = gg.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = clamp((fbm(x / q * 1.25, y / q * 1.25, 91, 3) - 0.42) * 4.2, 0, 1); gi.data[(y * w + x) * 4 + 3] = 255 * v; }
  gg.putImageData(gi, 0, 0); gg.globalCompositeOperation = 'source-in'; gg.drawImage(tint, 0, 0);
  sg.globalCompositeOperation = 'lighter';
  for (let s = 0; s < n; s++) { const d = (s / n) * E.tall * q; sg.globalAlpha = 0.062 * (1 - s / n) ** 1.3; sg.drawImage(grain, L[0] * d, L[1] * d); sg.globalAlpha *= 0.2; sg.drawImage(tint, L[0] * d, L[1] * d); sg.globalAlpha = 0.05 * (1 - s / n) ** 1.5; if (s < n * 0.55) sg.drawImage(lines, L[0] * d, L[1] * d, w, h); }
  return (E.sky = { of: O, key, c: sky, hole: tint, lines, paths, shaft, w, h });
}
/** Into the sea's own light (context `b`, a tile `q` wide, the map's corner at (x0, y0)): the ceiling's. */
function iceLight(b, x0, y0, q) {
  const K = iceSky(), W = S.W * q, H = S.H * q, T = natStill() ? 0 : R.time;
  b.globalCompositeOperation = 'source-over'; b.fillStyle = 'rgba(5,20,36,0.56)'; b.fillRect(0, 0, b.canvas.width, b.canvas.height); // (darker down here than the open sea)
  b.globalCompositeOperation = 'screen'; b.globalAlpha = 1; b.drawImage(K.c, x0, y0, W, H);
  b.globalAlpha = 0.95; b.filter = `blur(${(q * 0.05).toFixed(2)}px)`; b.drawImage(K.lines, x0, y0, W, H); b.globalAlpha = 0.55; b.filter = `blur(${(q * 0.22).toFixed(2)}px)`; b.drawImage(K.lines, x0, y0, W, H); b.filter = 'none';
  // the surface's ripples, thrown on the sea bed in the daylight
  const C = ICE_UI.rip || (ICE_UI.rip = document.createElement('canvas')); C.width = b.canvas.width; C.height = b.canvas.height; const g = C.getContext('2d'), p = g.createPattern(seaWeb(), 'repeat');
  for (const [v, k, a] of [[0.10, 58, 0.75], [-0.07, 43, 0.5]]) { p.setTransform(new DOMMatrix([q / k, 0.12 * q / k, -0.1 * q / k, q / k, x0 + T * v * q, y0 + Math.sin(T * 0.3 + k) * 0.2 * q])); g.globalAlpha = a; g.fillStyle = p; g.fillRect(0, 0, C.width, C.height); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(K.hole, x0, y0, W, H);
  b.globalAlpha = 0.5; b.drawImage(C, 0, 0); b.globalAlpha = 1;
}
/** The heaps, and the plates that have come down, on the ground before its light (`core`: the light inside them, after it). */
function iceFloor(ctx, ox, oy, z, v0, v1, core) {
  const st = S.ice || {}, L = ICE_UI.look || 'b', put = (n, x, y, w, h, s, f) => { const im = iceImg(`${L}-${n}${core ? '-core' : ''}`); if (!im || x < v0.x - 4 || x > v1.x + 4 || y < v0.y - 4 || y > v1.y + 4) return; ctx.save(); ctx.translate(ox + x * z, oy + y * z); if (f) ctx.scale(-1, 1); ctx.drawImage(im, -w * s * z / 2, -h * s * z / 2, w * s * z, h * s * z); ctx.restore(); };
  ctx.save(); if (core) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ICE_UI.core ?? 0.1; }
  for (const s of st.slabs || []) put(`slab-${s.n}`, s.x, s.y, 7, 6, s.s || 1, s.f);
  for (const s of st.bits || []) put(`bits-${s.n}`, s.x, s.y, 2, 2, s.s || 1, s.f);
  for (const h of iceGeo().heaps) put(`heap-${h.n}`, h.x, h.y - 0.35, 5, 5, h.s, h.f);
  if (core) { ctx.globalAlpha = 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const { P, w } of iceSky().paths) for (const [k, a] of [[0.075, 0.10], [0.024, 0.24]]) { ctx.strokeStyle = `rgba(190,246,255,${a})`; ctx.lineWidth = Math.max(0.7, k * w * z); ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x * z, oy + y * z) : ctx.moveTo(ox + x * z, oy + y * z))); ctx.stroke(); } } // (each crack's bright middle, sharp at any zoom)
  if (core && st.warn) for (const k of st.warn) { const c = icePlateAt(k), r = 2.75 * z, x = ox + c.x * z, y = oy + c.y * z, T = natStill() ? 0 : R.time; ctx.globalAlpha = 1; // (about to fall: a ring round what it will land on)
    const g = ctx.createRadialGradient(x, y, r * 0.55, x, y, r); g.addColorStop(0, 'rgba(255,120,60,0)'); g.addColorStop(1, 'rgba(255,120,60,0.20)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,84,0.95)'; ctx.lineWidth = Math.max(1.5, z * 0.045); ctx.setLineDash([z * 0.34, z * 0.2]); ctx.lineDashOffset = -T * z * 0.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
}
/** The middle of plate `k`, in tiles. */
function icePlateAt(k) { const P = S.ocean.ice.plate; let x = 0, y = 0, n = 0; for (let t = 0; t < P.length; t++) if (P[t] === k) { x += t % S.W + 0.5; y += ((t / S.W) | 0) + 0.5; n++; } return { x: x / n, y: y / n }; }
/** Lumps on their way down (`h` tiles up): larger and higher up the screen the higher they are, each with its shadow under it. */
function iceFalling(ctx, ox, oy, z) {
  for (const f of (S.ice && S.ice.fall) || []) {
    const im = iceImg(`${ICE_UI.look || 'b'}-${f.k || 'bits'}-${f.n}`), w = (f.k === 'heap' ? 5 : 2) * z * (f.s || 1), x = ox + f.x * z, y = oy + f.y * z; if (!im) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, w * 0.32); g.addColorStop(0, 'rgba(0,6,12,0.55)'); g.addColorStop(1, 'rgba(0,6,12,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, w * 0.32, w * 0.24, 0, 0, 7); ctx.fill();
    const s = w * (1 + 0.05 * f.h), up = f.h * 0.65 * z; ctx.save(); ctx.translate(x, y - up); ctx.rotate(f.r || 0); ctx.globalAlpha = 0.96; ctx.drawImage(im, -s / 2, -s / 2, s, s); ctx.restore();
    ctx.fillStyle = 'rgba(214,246,255,0.55)'; for (let q = 0; q < 9; q++) { const a = hash2(q, f.n + f.x * 9, 95), b = hash2(q, f.n + f.y * 9, 96); ctx.beginPath(); ctx.arc(x + (a - 0.5) * w * 0.4, y - up - w * 0.15 - b * z * 1.5, (0.4 + 1.1 * a * b) * z / 40, 0, 7); ctx.fill(); } // (the bubbles it leaves)
  }
}
/** The daylight slanting down, over everything in it. */
function iceShafts(ctx, ox, oy, z) {
  const K = iceSky(), T = natStill() ? 0 : R.time; iceFalling(ctx, ox, oy, z); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = (ICE_UI.beam ?? 0.54) * (0.92 + 0.08 * Math.sin(T * 0.7)); ctx.drawImage(K.shaft, ox, oy, S.W * z, S.H * z); ctx.restore();
}

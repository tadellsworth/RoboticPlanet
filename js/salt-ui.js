'use strict';
/*
 * The Salt Mirror's screen (display only; the rules are in js/salt.js). The sky lies underneath: drifting clouds and the
 * Ring by day, stars at night, and what the still water shows of the rocks and cacti (saltSky). The ground is baked over it:
 * the crust, clear where there is water, the islands' soil with a rim of white salt, and the deep brine (saltGround). On that
 * the trails, cracks and holes, and what stands there (saltUnder); over the robots the water of a hole they are stuck in, and
 * the shimmer where a rival's robots can't be seen (saltOver). Nothing here changes the game.
 */
const SALT_UI = {
  pic: { rock: [4, 4.2, 2.35], cactus: [5, 4.8, 2.5] }, // a picture: tiles across and down, and how far down it stands
  far: { rock: [4, 8, 1.8], cactus: [3, 8, 1.8] },      // and what the water shows of it
  block: 12,        // tiles across one of the crust's four pictures
  cell: 40,         // pixels a tile of the shore, worked out for the map
  sky: 48,          // tiles across the sky's picture
  slide: 0.25,      // how much of the view's way the sky moves with it
  hole: 0.62,       // a hole's picture is made for one 2 tiles wide
  steps: [0, 0.07, 0.14, 0.22, 0.31, 0.41, 0.53, 0.67, 0.83, 1], fall: 0.85, // the steps of the crust breaking, and its seconds
  haze: [[232, 241, 250, 0.36], [54, 74, 116, 0.34]], // the shimmer by day and by night
  soil: [176, 142, 98], salt: [150, 192, 224], brine: [38, 128, 148],
};

/* ------------------------------------------------------------------ the art */

/*
 * art/salt (renderer/tools/render_salt.sh, install_salt.py). salt-art.js (window.SALT_ART) lists it. In the one-file build
 * it's a bundle beside the page (salt-art.js, with the pictures in it).
 */
const _saltArt = { state: '', img: new Map() };
const SALT_BAKED = /^(wet|dry|soil|white)/;
function ensureSaltArt() {
  if (_saltArt.state || typeof document === 'undefined') return;
  _saltArt.state = 'loading';
  const go = () => { if (!window.SALT_ART) { _saltArt.state = 'failed'; return; } _saltArt.state = 'in'; for (const n of Object.keys(window.SALT_ART).sort((a, b) => SALT_BAKED.test(b) - SALT_BAKED.test(a))) if (n !== 'data') saltPic(n); };
  if (window.SALT_ART) { go(); return; }
  const s = document.createElement('script');
  s.src = window.SALT_BUNDLE ? 'salt-art.js' : 'art/salt/salt-art.js'; s.fetchPriority = 'high';
  s.onload = go; s.onerror = () => { _saltArt.state = 'failed'; };
  document.head.appendChild(s);
}
/** Are the pictures here, or given up on? (The briefing stays till they are: briefingTick.) */
function saltArtIn() { return _saltArt.state === 'failed' || (_saltArt.state === 'in' && [..._saltArt.img.values()].every((e) => e.img || e.lost)); }
/** Another map is being drawn, or the browser lost what was drawn: let go of the pictures and everything made from them. */
function saltDrop() {
  if (_saltArt.state === 'in') { for (const e of _saltArt.img.values()) if (e.mips) for (const m of e.mips) m.width = m.height = 0; _saltArt.img.clear(); _saltArt.state = ''; }
  for (const c of [SALT_V.tint, SALT_V.mask, SALT_V.a, SALT_V.b, SALT_V.fog, SALT_V.wave, SALT_V.night, ...(SALT_V.pages || []).flat()]) if (c) c.width = c.height = 0;
  for (const k in SALT_V) delete SALT_V[k]; SALT_V.of = null;
}
/** Picture `name` as an entry the game's art functions take ({ img }), or null till it's in. */
function saltPic(name) {
  let e = _saltArt.img.get(name);
  if (!e) {
    ensureSaltArt();
    if (_saltArt.state !== 'in' || !window.SALT_ART[name]) return null;
    e = { img: null, key: 'salt-' + name }; _saltArt.img.set(name, e);
    const d = window.SALT_ART.data;
    loadImg(d && d[name] ? d[name] : `art/salt/${name}.webp`, (img) => { e.img = img; if (SALT_BAKED.test(name)) saltLater(); }, () => { e.lost = true; }, true);
  }
  return e.img ? e : null;
}
/** A picture the ground is baked with came in: the ground is baked again once they all are. */
function saltLater() { if (S && S.salt && R.map && [..._saltArt.img].every(([n, e]) => e.img || e.lost || !SALT_BAKED.test(n)) && typeof bakeMap === 'function') { bakeMap(); if (typeof MM !== 'undefined') MM.dirty = true; } }
function saltCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
/** A picture made in code, once. */
function saltMade(name, w, h, make) { let e = _saltArt.img.get('+' + name); if (!e) { e = { img: saltCanvas(w, h) }; make(e.img.getContext('2d'), w, h); _saltArt.img.set('+' + name, e); } return e.img; }
/** A round soft patch of color `rgb`: whole as far as `core` (0..1), then fading. */
function saltDisc(rgb, core) { return saltMade(`disc-${rgb}-${core}`, 128, 128, (g) => { const r = g.createRadialGradient(64, 64, 64 * core, 64, 64, 64); r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(0.5, `rgba(${rgb},0.5)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }); }

/* ------------------------------------------------------------------ what the map is laid with, worked out once */

const SALT_V = { of: null };
const saltEase = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
/** Noise that repeats: n by n values over `across` tiles, from `f` points across on, `oct` times twice as fine. */
function saltNoise(n, across, f, seed, oct) {
  const A = new Float32Array(n * n); let k = 0.5, sum = 0;
  for (let o = 0; o < oct; o++, k *= 0.5) {
    const m = f << o, L = new Float32Array(m * m); for (let q = 0; q < m * m; q++) L[q] = hash2(q % m, (q / m) | 0, seed + o * 17);
    for (let y = 0; y < n; y++) { const v = y / n * m, j = v | 0, b = v - j, g = b * b * (3 - 2 * b), r0 = j % m * m, r1 = (j + 1) % m * m; for (let x = 0; x < n; x++) { const u = x / n * m, i = u | 0, a = u - i, h = a * a * (3 - 2 * a), i0 = i % m, i1 = (i + 1) % m; A[y * n + x] += k * ((L[r0 + i0] * (1 - h) + L[r0 + i1] * h) * (1 - g) + (L[r1 + i0] * (1 - h) + L[r1 + i1] * h) * g); } }
    sum += k;
  }
  for (let q = 0; q < A.length; q++) A[q] /= sum;
  const s = n / across;
  return (x, y) => { x = x * s % n; y = y * s % n; if (x < 0) x += n; if (y < 0) y += n; const i = x | 0, j = y | 0, a = x - i, b = y - j, i1 = (i + 1) % n, j1 = (j + 1) % n; return (A[j * n + i] * (1 - a) + A[j * n + i1] * a) * (1 - b) + (A[j1 * n + i] * (1 - a) + A[j1 * n + i1] * a) * b; };
}
/** What this screen keeps of the Salt Mirror in S. */
function saltView() {
  if (SALT_V.of === S.salt) return SALT_V;
  for (const c of [SALT_V.tint, SALT_V.mask, ...(SALT_V.pages || []).flat()]) if (c) c.width = c.height = 0;
  for (const k in SALT_V) delete SALT_V[k];
  return Object.assign(SALT_V, { of: S.salt, n: -1, holes: new Map(), cracks: new Map(), kind: new Uint8Array(S.W * S.H), cells: new Map(), pages: [], stand: null });
}
/** How far inside firm ground and deep brine the map is, four times a tile, and the noise its edges are ragged with. */
function saltLay() {
  const V = saltView();
  if (V.firm) return V;
  const W = S.W, H = S.H, q = 4, w = W * q + 1, h = H * q + 1, A = V.firm = new Float32Array(w * h), B = V.eye = new Float32Array(w * h), kx = 48 / W, ky = 72 / H, far = 3 * q;
  // (Far from any edge it needn't be exact: only within three tiles of one is it worked out.)
  const G = S.salt.firm, kind = (i, j) => G[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)], near = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = kind(i, j); if (kind(i + 1, j) !== k || kind(i, j + 1) !== k || kind(i + 1, j + 1) !== k || kind(i + 1, j - 1) !== k) for (let b = -3; b <= 4; b++) for (let a = -3; a <= 4; a++) if (inMap(i + a, j + b)) near[(j + b) * W + i + a] = 1; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = Math.min(W - 1, (x / q) | 0), j = Math.min(H - 1, (y / q) | 0), o = y * w + x, u = x / q * kx, v = y / q * ky;
    if (near[j * W + i] || (i && near[j * W + i - 1]) || (j && near[(j - 1) * W + i])) { A[o] = saltFirm(u, v, S.seed) / kx; B[o] = saltEye(u, v, S.seed) / kx; } else { const k = G[j * W + i]; A[o] = k === 1 ? far / q : -far / q; B[o] = k === 2 ? far / q : -far / q; }
  }
  V.at = (F, x, y) => { x = clamp(x * q, 0, w - 1.001); y = clamp(y * q, 0, h - 1.001); const i = x | 0, j = y | 0, a = x - i, b = y - j, o = j * w + i; return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b) + (F[o + w] * (1 - a) + F[o + w + 1] * a) * b; };
  V.n1 = saltNoise(256, 12, 20, 31, 4); V.n2 = saltNoise(256, 6, 32, 41, 3);
  const big = saltNoise(128, 24, 13, 141, 3), dry = saltNoise(128, 34, 10, 71, 4);
  const layer = (p, f) => { const c = saltCanvas(W * p, H * p), g = c.getContext('2d'), I = g.createImageData(c.width, c.height); for (let y = 0, k = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, k += 4) f(I.data, k, (x + 0.5) / p, (y + 0.5) / p); g.putImageData(I, 0, 0); return c; };
  V.dry = (x, y) => saltEase(0.38, 0.60, dry(x, y)); // (where the crust is dry: thick, and grown over)
  V.mask = layer(6, (D, k, x, y) => { D[k + 3] = 255 * V.dry(x, y); });
  V.tint = layer(6, (D, k, x, y) => { const b = big(x, y), d = saltEase(0.46, 0.68, b) * 0.40, l = saltEase(0.48, 0.30, b) * 0.16; if (d > l) { D[k] = 96; D[k + 1] = 64; D[k + 2] = 36; D[k + 3] = 255 * d; } else { D[k] = 232; D[k + 1] = 206; D[k + 2] = 160; D[k + 3] = 255 * l; } });
  // What each tile is: 1 crust alone, 2 soil alone, 3 a bit of both, or brine.
  for (let t = 0; t < W * H; t++) { const i = t % W, j = (t / W) | 0; let lo = 99, hi = -99, e = -99; for (let b = 0; b <= 4; b++) for (let a = 0; a <= 4; a++) { const o = (j * q + b) * w + i * q + a; lo = Math.min(lo, A[o]); hi = Math.max(hi, A[o]); e = Math.max(e, B[o]); } V.kind[t] = lo > 1.15 ? 2 : hi < -1.2 && e < -0.65 ? 1 : 3; }
  return V;
}
/** The shore on tile t: where its three pictures are on their pages [page, x, y]. They are what lies over the crust (shade, foam, brine), how much of the soil shows, and how much of the white salt. */
function saltCell(t) {
  const V = saltLay(), Q = SALT_UI.cell, C = Q + 2, per = 24;
  let c = V.cells.get(t); if (c) return c;
  const n = V.cells.size, p = (n / (per * per)) | 0, x0 = n % per * C, y0 = ((n / per) | 0) % per * C;
  if (!V.pages[p]) V.pages[p] = [0, 1, 2].map(() => saltCanvas(per * C, per * C));
  const I = V.pages[p].map((k) => k.getContext('2d').createImageData(C, C)), [U, M, P] = I.map((k) => k.data), ti = t % S.W, tj = (t / S.W) | 0, { firm, eye, at, n1, n2 } = V;
  for (let y = 0, k = 0; y < C; y++) for (let x = 0; x < C; x++, k += 4) {
    const X = ti + (x - 0.5) / Q, Y = tj + (y - 0.5) / Q, a = n1(X, Y), b = n2(X, Y), g = hash2(x + ti * C, y + tj * C, 9), ro = (a - 0.5) * 0.9 + (b - 0.5) * 0.34, f = at(firm, X, Y) + ro, e = at(eye, X, Y) + (a - 0.5) * 0.5 + (b - 0.5) * 0.14;
    const isl = saltEase(-0.03, 0.03, f), pow = saltEase(0.72, 0.06, f + (b - 0.5) * 0.6) * 0.9 * isl;
    M[k + 3] = 255 * isl; P[k + 3] = 255 * pow;
    // Under the soil's edge: its shade on the water, and a line of foam a little way out.
    let r = 40, gr = 70, bl = 104, al = 0.26 * saltEase(-0.6, 0, at(firm, X - 0.20, Y - 0.24) + ro);
    const foam = clamp(Math.exp(-(((f + 0.17) / 0.055) ** 2)) * (0.45 + 0.8 * b) + 0.55 * Math.exp(-(((f + 0.40 + 0.3 * (a - 0.5)) / 0.035) ** 2)) * saltEase(0.46, 0.6, b), 0, 0.92);
    const over = (R1, G1, B1, w) => { const o = w + al * (1 - w); if (o > 0) { r = (R1 * w + r * al * (1 - w)) / o; gr = (G1 * w + gr * al * (1 - w)) / o; bl = (B1 * w + bl * al * (1 - w)) / o; } al = o; };
    if (foam > 0.01) over(240, 246, 250, foam);
    if (e > -0.6) { // the brine: steps of salt going down into it, and a white rim
      const st = saltEase(-0.03, 0.03, e), s = clamp(e / 1.5, 0, 1), u = s * 5 + b * 0.8, lv = clamp((Math.floor(u) / 5 * 0.5 + s * 0.5) * 1.15, 0, 1), edge = (1 - saltEase(0, 0.17, u - Math.floor(u))) * 0.40 * (1 - s), rim = (1 - saltEase(0.03, 0.24, Math.abs(e + 0.07))) * 0.94, sh = 0.94 + 0.12 * a + 0.03 * g;
      over(240, 245, 249, rim * (1 - st)); let c0 = 70 + (18 - 70) * lv, c1 = 190 + (86 - 190) * lv, c2 = 196 + (118 - 196) * lv; c0 += (236 - c0) * edge; c1 += (244 - c1) * edge; c2 += (246 - c2) * edge; if (st > 0.01) over(c0 * sh, c1 * sh, c2 * sh, st * (0.985 - 0.07 * (1 - s)));
    }
    U[k] = r; U[k + 1] = gr; U[k + 2] = bl; U[k + 3] = 255 * al;
  }
  V.pages[p].forEach((k, q) => k.getContext('2d').putImageData(I[q], x0, y0));
  c = [p, x0 + 1, y0 + 1]; V.cells.set(t, c);
  return c;
}

/* ------------------------------------------------------------------ the ground: baked with the map, clear over the sky */

/** The ground of tile (i, j) (paintTile, in place of the biome's). */
function saltGround(ctx, i, j, x, y) {
  const V = saltLay(), t = tIdx(i, j), U = SALT_UI, raised = S.elev[t] > 0, k = raised ? 2 : V.kind[t], B = U.block, Q = U.cell, n = 1 + Math.floor(hash2((i / B) | 0, (j / B) | 0, 77) * 4), wet = saltPic('wet-' + n), dry = saltPic('dry-' + n), soil = saltPic('soil'), white = saltPic('white');
  ctx.clearRect(x, y, TP, TP);
  if (!wet || !dry || !soil || !white) { ctx.fillStyle = `rgb(${S.salt.firm[t] === 1 ? U.soil : S.salt.firm[t] === 2 ? U.brine : U.salt})`; ctx.fillRect(x, y, TP, TP); return; }
  const P = Math.max(8, Math.round(TP * (ctx.hdScale || 1))), a = V.a || (V.a = saltCanvas(P, P)), b = V.b || (V.b = saltCanvas(P, P));
  if (a.width !== P) { a.width = a.height = b.width = b.height = P; }
  const g = a.getContext('2d'), tex = (q, art, across, dx, dy, w) => { const m = artMip(art, across * P), s = m.width / across; q.drawImage(m, (i % across) * s, (j % across) * s, s, s, dx, dy, w, w); };
  // (One pixel more of the map's own layers on every side, so tiles meet without a seam.)
  const lay = (c, r) => { const s = P / r; g.drawImage(c, i * r - 1, j * r - 1, r + 2, r + 2, -s, -s, P + 2 * s, P + 2 * s); };
  const fresh = () => { g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, P, P); }, cut = () => { g.globalCompositeOperation = 'destination-in'; };
  if (k !== 2) {
    tex(ctx, wet, B, x, y, TP);
    if (V.dry(i + 0.5, j + 0.5) > 0.02 || V.dry(i, j) > 0.02 || V.dry(i + 1, j) > 0.02 || V.dry(i, j + 1) > 0.02 || V.dry(i + 1, j + 1) > 0.02) { fresh(); tex(g, dry, B, 0, 0, P); cut(); lay(V.mask, 6); ctx.drawImage(a, x, y, TP, TP); }
  }
  if (k === 1) return;
  fresh(); tex(g, soil, 8, 0, 0, P); lay(V.tint, 6);
  if (k === 2) { ctx.drawImage(a, x, y, TP, TP); return; }
  const [p, cx, cy] = saltCell(t), pg = V.pages[p], one = P / Q, mask = (c) => { cut(); g.drawImage(c, cx - 1, cy - 1, Q + 2, Q + 2, -one, -one, P + 2 * one, P + 2 * one); };
  { const h = b.getContext('2d'); h.clearRect(0, 0, P, P); h.drawImage(pg[0], cx - 1, cy - 1, Q + 2, Q + 2, -one, -one, P + 2 * one, P + 2 * one); ctx.drawImage(b, x, y, TP, TP); }
  mask(pg[1]); ctx.drawImage(a, x, y, TP, TP);
  fresh(); tex(g, white, 4, 0, 0, P); mask(pg[2]); ctx.drawImage(a, x, y, TP, TP);
}

/* ------------------------------------------------------------------ what stands on the firm ground */

/** The rocks and cacti: [kind, picture, x, y, size, the tile it stands on]. */
function saltStand() {
  const V = saltLay();
  if (V.stand) return V.stand;
  const W = S.W, H = S.H, kx = W / 48, ky = H / 72, out = [], k = (kx + ky) / 2, bases = S.buildings.filter((b) => b.type === 'lander');
  SALT.rock.forEach(([x, y, r], n) => { for (const [u, v] of [[x, y], [48 - x, 72 - y]]) out.push(['rock', 1 + n % 4, u * kx, v * ky, r * 0.70 * k, tIdx(Math.floor(u * kx), Math.floor(v * ky))]); });
  // Cacti along the shores, most of them where the water before them shows them too.
  for (let t = 0; t < W * H; t++) {
    const i = t % W, j = (t / W) | 0, h = hash2(i, j, 61); if (S.salt.firm[t] !== 1 || i < 2 || j < 3 || i > W - 3 || j > H - 3) continue;
    const x = i + 0.3 + 0.4 * hash2(i, j, 62), y = j + 0.55, f = V.at(V.firm, x, y); if (f < 0.35 || f > 1.7) continue;
    const south = V.at(V.firm, x, y + 1.7) < -0.1; if (h > (south ? 0.34 : 0.05)) continue;
    if (S.fert[t] || S.terrain[t] !== T_GROUND || saltHeld(t) || out.some((q) => dist2(q[2], q[3], x, y) < (q[0] === 'rock' ? sq(1.2 + 1.7 * q[4]) : 13)) || bases.some((b) => dist2(b.x, b.y, x, y) < 40)) continue;
    out.push(['cactus', 1 + Math.floor(hash2(i, j, 63) * 4), x, y, 0.72 + 0.34 * hash2(i, j, 64), t]);
  }
  return (V.stand = out.sort((p, q) => p[3] - q[3]));
}
/** Is something built, laid or lying on tile t, so that no cactus stands there? */
function saltHeld(t) { return !!(S.bAt[t] || S.road[t] || S.res[t] || S.plan[t] || (S.rail && S.rail[t]) || S.elev[t] || (S.crater && S.crater[t])); }
/** Does a desert plant of the biome's own grow on tile (i, j)? A few, on dry land away from the shore. */
function saltPlant(i, j) { const t = tIdx(i, j); return S.salt.firm[t] === 1 && saltLay().kind[t] === 2 && S.terrain[t] === T_GROUND && hash2(i, j, 87) < 0.4; }
/** Is the land level round tile (i, j)? (Then it has no edges to draw: the brine's and the holes' are in the salt's own pictures.) */
function saltLevel(i, j) { const e = S.elev[tIdx(i, j)]; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (inMap(i + a, j + b) && S.elev[tIdx(i + a, j + b)] !== e) return false; return !S.ramp[tIdx(i, j)]; }
function saltStands(q) { return q[0] === 'rock' ? S.terrain[q[5]] === T_ROCK : !saltHeld(q[5]) && !saltHeld(q[5] - S.W); }
/** Draw one of them, or (far) what the water shows of it. */
function saltPut(ctx, q, ox, oy, z, far) {
  const e = saltPic(`${q[0]}-${q[1]}${far ? '-far' : ''}`); if (!e) return;
  const [w, h, f] = (far ? SALT_UI.far : SALT_UI.pic)[q[0]], s = q[4] * z, im = artMip(e, w * s * R.dpr);
  ctx.drawImage(im, ox + q[2] * z - w / 2 * s, oy + q[3] * z - f * s, w * s, h * s);
}

/* ------------------------------------------------------------------ the sky underneath */

/** The light on the ground, its evening cast not so brown: st is the time of day's (TOD.state). */
function saltGrade(st) { const w = 0.5 * (typeof rspDay === 'function' ? rspDay().evening : 0), to = [0.98, 0.9, 0.98]; return w ? { ...st, mul: st.mul.map((v, k) => v + (to[k] - v) * w) } : st; }
/** The whole screen, before the ground is drawn over it. */
function saltSky(ctx, ox, oy, z) {
  const U = SALT_UI, W = R.w, H = R.h, T = natStill() ? 0 : R.time, day = typeof rspDay === 'function' ? rspDay() : { day: 1, morning: 0, evening: 0, night: 0 }, sky = saltPic('sky'), cloud = saltPic('cloud'), low = day.morning + day.evening, saver = natSaver();
  ctx.fillStyle = `rgb(${U.salt})`; ctx.fillRect(0, 0, W, H);
  if (!sky || !cloud) return;
  ctx.save(); ctx.imageSmoothingEnabled = true;
  const X = ox + R.cam.x * U.slide * z, Y = oy + R.cam.y * U.slide * z; // (the sky's own corner: it follows the view a little, so it looks far below the crust)
  // (Each copy of a picture ends on a whole pixel, where the next one starts: no line between two clouds.)
  const fill = (im, side, dx, dy) => { const s = side * z, e = (v) => Math.round(v * R.dpr) / R.dpr; let x0 = (X + dx * z) % s, y0 = (Y + dy * z) % s; if (x0 > 0) x0 -= s; if (y0 > 0) y0 -= s; for (let y = y0; y < H; y += s) for (let x = x0; x < W; x += s) ctx.drawImage(im, e(x), e(y), e(x + s) - e(x), e(y + s) - e(y)); };
  fill(artMip(sky, U.sky * z * R.dpr), U.sky, 0, 0);
  if (low > 0.01) { const g = ctx.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, 'rgba(255,206,160,0.55)'); g.addColorStop(0.5, 'rgba(250,150,170,0.42)'); g.addColorStop(1, 'rgba(120,108,214,0.4)'); ctx.globalAlpha = low; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (day.night > 0.01) {
    ctx.globalAlpha = 0.7 * day.night; ctx.fillStyle = 'rgb(34,54,112)'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; // (its stars: saltNight)
  }
  saltRing(ctx, X, Y, z, 0.95); // the Ring, right across it
  // Two layers of cloud, the higher one larger, thin and slow.
  const thin = 1 - 0.80 * day.night, c = artMip(cloud, U.sky * z * R.dpr);
  if (!saver) { ctx.globalAlpha = 0.28 * thin; fill(c, U.sky * 1.9, 7 + T * 0.020, 19); }
  ctx.globalAlpha = thin; fill(c, U.sky, T * 0.055, T * 0.012);
  if (low > 0.01) { ctx.globalAlpha = 0.08 * low; ctx.fillStyle = 'rgb(255,150,110)'; ctx.fillRect(0, 0, W, H); }
  // What the still water shows of the rocks and cacti at its edge.
  ctx.globalAlpha = 0.72;
  for (const q of saltStand()) { const x = ox + q[2] * z, y = oy + q[3] * z, r = 5 * q[4] * z; if (x > -r && x < W + r && y > -r * 1.4 && y < H + r && saltStands(q)) saltPut(ctx, q, ox, oy, z, true); }
  if (typeof saltLifeSky === 'function') saltLifeSky(ctx, ox, oy, z); // (and of the flamingos: js/salt-life-ui.js)
  ctx.restore();
}
/** The Ring, straight over the middle of the map; (X, Y) is the sky's own corner. */
function saltRing(ctx, X, Y, z, al) {
  const ring = saltPic('ring'), s = Math.max(1, Math.hypot(S.W, S.H) / 105) * z, k = 1 - SALT_UI.slide; if (!ring) return;
  ctx.save(); ctx.translate(X + S.W / 2 * k * z, Y + S.H / 2 * k * z); ctx.rotate(-0.24); ctx.globalAlpha = al; ctx.drawImage(artMip(ring, 140 * s * R.dpr), -70 * s, -9 * s, 140 * s, 18 * s); ctx.restore();
}
/** At night, once the ground is darkened: the stars and the Ring shining in the water, only where there is water. */
function saltNight(ctx, ox, oy, z) {
  const mixed = typeof SKY !== 'undefined' && SKY.mixed, n = mixed ? 1 : typeof rspDay === 'function' ? rspDay().night : 0, V = saltView(); if (n < 0.02 || !R.map) return; // (mixed: Moving night, light in one place and dark in another)
  const W = Math.ceil(R.w), H = Math.ceil(R.h), c = V.night && V.night.width === W && V.night.height === H ? V.night : (V.night = saltCanvas(W, H)), g = c.getContext('2d'), X = ox + R.cam.x * SALT_UI.slide * z, Y = oy + R.cam.y * SALT_UI.slide * z, T = natStill() ? 0 : R.time;
  const key = [ox, oy, z, S.salt.n, Math.floor(T * 4), mixed ? Math.floor(S.time) : 0, R.mapVer || 0].join(); if (V.nightKey !== key) { V.nightKey = key; // (kept while the view is still)
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
  const b = g.createLinearGradient(0, 0, W * 0.3, H); b.addColorStop(0, 'rgba(22,44,92,0.3)'); b.addColorStop(0.5, 'rgba(16,30,74,0.2)'); b.addColorStop(1, 'rgba(30,34,84,0.28)'); g.fillStyle = b; g.fillRect(0, 0, W, H);
  saltRing(g, X, Y, z, 0.62);
  const s = 17 * Math.max(z, 26); let x0 = X % s, y0 = Y % s; if (x0 > 0) x0 -= s; if (y0 > 0) y0 -= s; const im = saltStars(); g.globalAlpha = 0.9 + 0.1 * Math.sin(T * 1.3); for (let y = y0; y < H; y += s) for (let x = x0; x < W; x += s) g.drawImage(im, x, y, s, s); g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-out'; g.drawImage(R.map, ox, oy, S.W * z, S.H * z);
  for (const q of saltStand()) { const x = ox + q[2] * z, y = oy + q[3] * z, r = 5 * q[4] * z; if (x > -r && x < W + r && y > -r && y < H + r && saltStands(q)) saltPut(g, q, ox, oy, z, false); }
  for (const t in S.salt.hole) { const r = 0.75 * z; g.drawImage(saltDisc('0,0,0', 0.8), ox + ((t % S.W) + 0.5) * z - r, oy + (((t / S.W) | 0) + 0.5) * z - r, 2 * r, 2 * r); }
  if (mixed) { // only where it is night
    const m = V.dark || (V.dark = saltCanvas(24, 14)), h = m.getContext('2d'), I = h.createImageData(24, 14);
    for (let q = 0; q < 336; q++) { const st = skyStateAt(clamp((((q % 24) + 0.5) / 24 * W - ox) / z, 0, S.W), clamp((((q / 24 | 0) + 0.5) / 14 * H - oy) / z, 0, S.H)); I.data[q * 4 + 3] = 255 * ((st.a === 'night' ? 1 - st.f : 0) + (st.b === 'night' ? st.f : 0)); }
    h.putImageData(I, 0, 0); g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.drawImage(m, 0, 0, W, H);
  }
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = n; ctx.beginPath(); ctx.rect(ox, oy, S.W * z, S.H * z); ctx.clip(); ctx.drawImage(c, 0, 0, W, H); ctx.restore();
}
function saltStars() { return saltMade('stars', 768, 768, (g) => { for (let k = 0; k < 420; k++) { const x = 8 + hash2(k, 1, 5) * 752, y = 8 + hash2(k, 2, 5) * 752, m = hash2(k, 3, 5), r = 0.7 + 1.5 * m * m * m, c = hash2(k, 4, 5) < 0.2 ? '255,214,180' : '226,236,255'; g.globalAlpha = 0.35 + 0.65 * m; if (m > 0.93) { g.globalAlpha = 0.5; g.drawImage(saltDisc('190,212,255', 0), x - 8, y - 8, 16, 16); g.globalAlpha = 1; } g.fillStyle = `rgb(${c})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }); }

/* ------------------------------------------------------------------ on the ground: trails, cracks, holes */

/** Once a frame: a tile that has cracked or broken since starts to on the screen. */
function saltFrame() {
  const V = saltLay(), G = S.salt;
  if (V.n === G.n) return V;
  const first = V.n < 0, keep = (M, now) => { for (const t of now) if (!M.has(t)) M.set(t, first ? -99 : R.time); if (M.size > now.size) for (const t of [...M.keys()]) if (!now.has(t)) M.delete(t); };
  V.n = G.n; keep(V.holes, new Set(Object.keys(G.hole).map(Number))); keep(V.cracks, new Set(Object.keys(G.w).filter((t) => G.w[t][2]).map(Number)));
  if (typeof MM !== 'undefined') MM.dirty = true;
  return V;
}
/** One stretch of trail from (x0, y0) to (x1, y1), made by `w` of weight. */
function saltTrack(ctx, x0, y0, x1, y1, w, al, ox, oy, z, h) {
  const k = w < 4.5 ? 1 : w < 14 ? 2 : 3, e = saltPic('trail-' + k); if (!e || al < 0.02) return;
  const im = artMip(e, 4 * z * R.dpr), tall = k === 1 ? 1 : k === 2 ? 1.6 : 2.4, d = Math.hypot(x1 - x0, y1 - y0), l = Math.min(3.9, d + 0.14), u = h * (4 - l), s = im.width / 4;
  ctx.save(); ctx.translate(ox + x0 * z, oy + y0 * z); ctx.rotate(Math.atan2(y1 - y0, x1 - x0)); ctx.globalAlpha = Math.min(1, al);
  if (z * R.dpr >= 44 && d > 0.8 && d < 1.8) { // (up close: a whole step, its two ends soft, so that one runs into the next and a turn shows no corner)
    const L = d > 1.2 ? 1.414 : 1, E = 0.3, v = Math.floor(h * 4), q = e.img.width / 4, c = saltMade(`trail-${k}-${L}-${v}`, Math.round((L + E) * q), e.img.height, (g, w1, h1) => {
      g.drawImage(e.img, v / 4 * (4 - L - E) * q, 0, (L + E) * q, h1, 0, 0, w1, h1); const m = g.createLinearGradient(0, 0, w1, 0), f = E / (L + E);
      m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(f, '#000'); m.addColorStop(1 - f, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = m; g.fillRect(0, 0, w1, h1);
    }), t = d / L; ctx.drawImage(c, -E / 2 * t * z, -tall / 2 * z, (L + E) * t * z, tall * z);
  } else ctx.drawImage(im, u * s, 0, l * s, im.height, -0.07 * z, -tall / 2 * z, l * z, tall * z);
  ctx.restore();
}
function saltUnder(ctx, ox, oy, z, v0, v1) {
  const V = saltFrame(), G = S.salt, W = S.W, U = SALT_UI, now = S.time, inV = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  ctx.save();
  for (const [t, , , x0, y0, x1, y1, at, w] of G.tr) { const x = x0 / 32, y = y0 / 32; if (inV(x, y, 2.5) && saltOpen(t)) saltTrack(ctx, x, y, x1 / 32, y1 / 32, w, Math.pow(clamp(1 - (now - at) / SALT.fades, 0, 1), 0.8), ox, oy, z, hash2(t, at | 0, 3)); }
  // (And the stretch a robot is on now.)
  for (const u of S.bots) if (u.sAt !== undefined && !u.dead && !u.inside && !u.saltT && u.moved && inV(u.x, u.y, 2) && saltOpen(u.sAt) && !(u.kh === 1 && seaUnseen(u)) && dist2(u.sX, u.sY, u.x, u.y) < 4) saltTrack(ctx, u.sX, u.sY, u.x, u.y, saltWeight(u), 1, ox, oy, z, hash2(u.sAt, u.id, 4));
  // The crust's cracks: thin once it carries half of what cracks it, then open.
  for (const key in G.w) {
    const t = +key, x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5; if (!inV(x, y, 1.6)) continue;
    const v = saltLoad(t), on = V.cracks.get(t); if (!on && v < SALT.crack * 0.4) continue;
    const e = saltPic('crack-' + (1 + t % 4)); if (!e) continue;
    const grow = on ? saltEase(0, 0.4, R.time - on) : 0, s = (0.62 + 0.28 * grow) * z * 1.5, al = on ? 0.32 + (0.4 + 0.28 * clamp((v - SALT.crack) / (SALT.hold - SALT.crack), 0, 1)) * grow : 0.32 * saltEase(0.4, 1, v / SALT.crack);
    ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.rotate((t % 7) * 1.5708); ctx.globalAlpha = al; ctx.drawImage(artMip(e, 2 * s * R.dpr), -s, -s, 2 * s, 2 * s); ctx.restore();
  }
  // Holes: all the water first, then the broken plates around it, so holes side by side are one.
  const open = []; for (const [t, at] of V.holes) { const x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5; if (inV(x, y, 1.6)) open.push([t, x, y, natStill() ? 9 : R.time - at, clamp((G.hole[t] - now) / 25, 0, 1)]); }
  for (const [t, x, y, age, left] of open) { const e = saltPic('brine-' + (1 + t % 3)); if (!e) continue; const s = 2 * U.hole * z * (0.35 + 0.65 * saltEase(0, 0.3, age)) * (0.55 + 0.45 * left); ctx.globalAlpha = saltEase(0, 0.12, age) * saltEase(0, 0.4, left); ctx.drawImage(artMip(e, 2 * s * R.dpr), ox + x * z - s, oy + y * z - s, 2 * s, 2 * s); }
  for (const q of open) saltPlates(ctx, q[0], q[1], q[2], q[3], q[4], ox, oy, z, 0);
  ctx.globalAlpha = 1;
  // A ring on the water round each robot that moves through it.
  if (!natStill() && !natSaver() && z > 15) { ctx.strokeStyle = 'rgb(246,250,253)'; for (const u of S.bots) if (!u.dead && !u.inside && u.moved && !u.saltT && u.sAt !== undefined && inV(u.x, u.y, 1) && saltOpen(tIdx(Math.floor(u.x), Math.floor(u.y))) && !(u.kh === 1 && seaUnseen(u))) for (let k = 0; k < 2; k++) { const f = (R.time * 1.1 + k * 0.5 + u.id * 0.37) % 1; ctx.globalAlpha = 0.42 * (1 - f) * Math.min(1, f * 6); ctx.lineWidth = Math.max(0.7, 0.035 * z * (1 - f * 0.5)); ctx.beginPath(); ctx.arc(ox + u.x * z, oy + u.y * z, (0.26 + 0.42 * f) * z, 0, 6.2832); ctx.stroke(); } ctx.globalAlpha = 1; }
  const life = typeof saltLifeLow === 'function'; if (life) saltLifeLow(ctx, ox, oy, z); // (the shrimp in the brine, and the flamingos: js/salt-life-ui.js)
  for (const q of saltStand()) if (inV(q[2], q[3], 4 * q[4]) && saltStands(q)) { if (life) saltLifeBirds(ctx, ox, oy, z, q[3]); saltPut(ctx, q, ox, oy, z, false); }
  if (life) saltLifeBirds(ctx, ox, oy, z, 1e9);
  ctx.restore();
}
/** The broken plates round hole t, `age` seconds after it broke; from: how far down the picture to begin (0..1). */
function saltPlates(ctx, t, x, y, age, left, ox, oy, z, from) {
  const e = saltPic('break'); if (!e || left <= 0) return;
  const U = SALT_UI, u = clamp(age / U.fall, 0, 1); let k = 9; while (k > 0 && U.steps[k] > u + 0.03) k--;
  const w = 3.6 * U.hole * z, im = artMip(e, 10 * w * R.dpr), c = im.width / 10, h = im.height / 3;
  ctx.globalAlpha = saltEase(0, 0.7, left); ctx.drawImage(im, k * c, (t % 3 + from) * h, c, h * (1 - from), ox + x * z - w / 2, oy + y * z - w / 2 + from * w, w, w * (1 - from));
}

/* ------------------------------------------------------------------ over the robots */

function saltOver(ctx, ox, oy, z, v0, v1) {
  const V = saltFrame(), inV = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  ctx.save();
  // The nearest plates of a hole lie before the robots stuck in it.
  const holes = new Set(); for (const u of S.bots) if (u.saltT && !u.dead && !u.inside && inV(u.x, u.y, 1.5)) holes.add(tIdx(Math.floor(u.x), Math.floor(u.y)));
  const lit = 1 - (typeof fxNight === 'function' ? clamp(fxNight(), 0, 1) : 0); // (by night the ones under the robots do: these would be lit)
  if (lit > 0.05) for (const t of holes) { const at = V.holes.get(t); if (at !== undefined) saltPlates(ctx, t, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, natStill() ? 9 : R.time - at, clamp((S.salt.hole[t] - S.time) / 25, 0, 1) * lit, ox, oy, z, 0.7); }
  ctx.globalAlpha = 1;
  // A cactus before a robot covers it.
  for (const q of saltStand()) if (q[0] === 'cactus' && inV(q[2], q[3], 4) && S.bots.some((u) => !u.dead && !u.inside && Math.abs(u.x - q[2]) < 1 && u.y < q[3] && u.y > q[3] - 2.2 * q[4]) && saltStands(q)) saltPut(ctx, q, ox, oy, z, false);
  saltShimmer(ctx, ox, oy, z);
  if (typeof saltLifeOver === 'function') saltLifeOver(ctx, ox, oy, z); // (the flamingos in the air: js/salt-life-ui.js)
  ctx.restore();
  saltAimDraw(ctx, ox, oy, z); // (js/salt-orders-ui.js)
}
/** Robot u, stuck where the crust broke: its back end under the brine and dim, its front out of it, and foam along the water. */
function saltSunk(ctx, u, x, y, z) {
  const left = u.saltT - S.time, s = saltEase(0, 0.7, SALT.stuck - left) * saltEase(0.1, SALT.climb, left), ga = ctx.globalAlpha, bob = natStill() ? 0 : Math.sin(R.time * 2.1 + u.id * 1.7), a = (u.face || 0) + 0.3 * Math.sin(u.id * 2.3) * s;
  u.face = a; // (put back by who called this)
  if (s < 0.02) { drawBot(ctx, u, x, y, z); return; }
  y += (0.05 * s + 0.012 * bob) * z; ctx.globalAlpha = ga * (1 - 0.68 * s); drawBot(ctx, u, x, y, z); ctx.globalAlpha = ga;
  const at = (-0.42 + 0.44 * s + 0.02 * bob) * z, c = Math.cos(a), d = Math.sin(a), r = 0.75 * z, edge = (v) => at + 0.03 * z * Math.sin(v * 9 + u.id + (natStill() ? 0 : R.time * 1.6));
  ctx.save(); ctx.beginPath(); for (let k = -8; k <= 8; k++) { const v = k / 8, p = edge(v), q = v * r; ctx.lineTo(x + c * p - d * q, y + d * p + c * q); } ctx.lineTo(x + c * r - d * r, y + d * r + c * r); ctx.lineTo(x + c * r + d * r, y + d * r - c * r); ctx.closePath(); ctx.clip(); drawBot(ctx, u, x, y, z); ctx.restore();
  const dim = 1 - 0.65 * (typeof fxNight === 'function' ? clamp(fxNight(), 0, 1) : 0);
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgb(236,248,252)'; for (const [o, w, al] of [[0, 0.028, 0.6], [-0.06, 0.016, 0.3]]) { ctx.globalAlpha = ga * al * s * dim; ctx.lineWidth = Math.max(0.6, w * z); ctx.beginPath(); for (let k = -6; k <= 6; k++) { const v = k / 6 * 0.3, p = edge(v) + o * z, q = v * r; ctx.lineTo(x + c * p - d * q, y + d * p + c * q); } ctx.stroke(); } ctx.restore();
}
/** Pale, wavering air where no robot or building of yours sees through the shimmer. */
function saltShimmer(ctx, ox, oy, z) {
  if (typeof ME === 'undefined' || !S.players[ME] || (typeof UI !== 'undefined' && UI.watch)) return;
  const V = SALT_V, q = 8, W = Math.ceil(R.w / q) + 1, H = Math.ceil(R.h / q) + 1, c = V.fog && V.fog.width === W && V.fog.height === H ? V.fog : (V.fog = saltCanvas(W, H)), g = c.getContext('2d'), n = typeof fxNight === 'function' ? clamp(fxNight(), 0, 1) : 0, [D, N] = SALT_UI.haze, m = D.map((a, k) => a + (N[k] - a) * n), r = SALT.sight * z / q, had = new Set(), hole = saltDisc('0,0,0', 0.86);
  g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.fillStyle = `rgb(${m[0] | 0},${m[1] | 0},${m[2] | 0})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out';
  const see = (x, y) => { const k = Math.round(x) * 4096 + Math.round(y); if (had.has(k)) return; had.add(k); const X = (ox + x * z) / q, Y = (oy + y * z) / q; if (X > -r && Y > -r && X < W + r && Y < H + r) g.drawImage(hole, X - r, Y - r, 2 * r, 2 * r); };
  for (const b of S.buildings) if (!b.dead && b.owner >= 0 && !foes(b.owner, ME)) see(b.x + 0.5, b.y + 0.5);
  for (const u of S.bots) if (!u.dead && !u.inside && !u.under && u.owner >= 0 && !foes(u.owner, ME)) see(u.x, u.y);
  ctx.imageSmoothingEnabled = true; ctx.globalAlpha = m[3]; ctx.drawImage(c, 0, 0, W * q, H * q);
  if (natSaver()) { ctx.globalAlpha = 1; return; }
  // The waver: thin bright lines that slide, only there.
  const w = V.wave && V.wave.width === Math.ceil(R.w / 2) && V.wave.height === Math.ceil(R.h / 2) ? V.wave : (V.wave = saltCanvas(Math.ceil(R.w / 2), Math.ceil(R.h / 2))), k = w.getContext('2d'), T = natStill() ? 0 : R.time, im = saltWaves(), s = Math.max(120, 9 * z / 2);
  k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, w.width, w.height);
  for (const [dx, dy, a] of [[T * 5, Math.sin(T * 0.5) * 3, 0.75], [-T * 3.4 + 77, Math.sin(T * 0.37 + 2) * 4 + 41, 0.55]]) { k.globalAlpha = a; let x0 = (ox / 2 + dx) % s, y0 = (oy / 2 + dy) % s; if (x0 > 0) x0 -= s; if (y0 > 0) y0 -= s; for (let y = y0; y < w.height; y += s) for (let x = x0; x < w.width; x += s) k.drawImage(im, x, y, s, s); }
  k.globalAlpha = 1; k.globalCompositeOperation = 'destination-in'; k.drawImage(c, 0, 0, W * q / 2, H * q / 2);
  ctx.globalAlpha = 0.42 - 0.26 * n; ctx.drawImage(w, 0, 0, R.w, R.h); ctx.globalAlpha = 1;
}
function saltWaves() { return saltMade('waves', 512, 512, (g) => { g.lineCap = 'round'; for (let k = 0; k < 34; k++) { const x = hash2(k, 1, 8) * 512, y = hash2(k, 2, 8) * 512, l = 40 + 130 * hash2(k, 3, 8), a = 0.25 + 0.55 * hash2(k, 4, 8), w = 1.2 + 3 * hash2(k, 5, 8); for (const X of [x, x - 512]) for (const Y of [y - 512, y, y + 512]) { let px = 0, py = 0; for (let q = 0; q <= 18; q++) { const u = X + l * q / 18, v = Y + Math.sin(q * 0.8 + k) * 3; if (q) { g.strokeStyle = `rgba(255,255,255,${a * Math.sin(Math.PI * (q - 0.5) / 18)})`; g.lineWidth = w; g.beginPath(); g.moveTo(px, py); g.lineTo(u, v); g.stroke(); } px = u; py = v; } } } }); }
/** The crust cracks (a few chips jump) or breaks (a splash): an effect of the game's, drawn here. False for any other. */
function saltFx(ctx, f, x, y, z, k) {
  if (f.type !== 'saltcrack' && f.type !== 'saltbreak') return false;
  const big = f.type === 'saltbreak', n = big ? 22 : 7, sd = f.seed || 0; ctx.save();
  if (big) for (let q = 0; q < 2; q++) { const u = clamp(k * 1.5 - q * 0.22, 0, 1); if (u <= 0 || u >= 1) continue; ctx.globalAlpha = 0.6 * (1 - u); ctx.strokeStyle = 'rgb(246,251,254)'; ctx.lineWidth = Math.max(1, 0.09 * z * (1 - u)); ctx.beginPath(); ctx.arc(x, y, (0.35 + 1.0 * u) * z, 0, 6.2832); ctx.stroke(); }
  for (let q = 0; q < n; q++) {
    const a = hash2(q, sd, 1) * 6.2832, v = (big ? 0.55 : 0.3) + (big ? 0.8 : 0.35) * hash2(q, sd, 2), up = (big ? 1.5 : 0.7) * (0.5 + hash2(q, sd, 3)), u = clamp(k * (1.15 + 0.5 * hash2(q, sd, 4)), 0, 1); if (u >= 1) continue;
    const X = x + Math.cos(a) * v * u * z, Y = y + (Math.sin(a) * v * u - up * 4 * u * (1 - u) * 0.65) * z, r = (big ? 0.035 + 0.06 * hash2(q, sd, 5) : 0.03) * z;
    ctx.globalAlpha = 1 - u * u; ctx.fillStyle = big && q % 3 ? 'rgb(196,236,242)' : 'rgb(250,252,253)'; ctx.beginPath(); if (big && q % 3) ctx.ellipse(X, Y, r * 0.75, r * 1.3, 0, 0, 6.2832); else ctx.rect(X - r, Y - r * 0.7, r * 2, r * 1.4); ctx.fill();
  }
  ctx.restore();
  return true;
}

/* ------------------------------------------------------------------ the minimap and the menu */

/** The minimap's color of tile t: the salt, firm ground, brine and holes, and the trails. */
function saltMiniColor(t, c) {
  const G = S.salt, k = G.firm[t];
  if (G.hole[t] !== undefined) return [12, 78, 102];
  if (S.terrain[t] === T_ROCK) return [128, 96, 62];
  if (k === 2) return [30, 136, 150];
  if (k === 1) return [184, 150, 104];
  return salt().slow[t] ? [92, 124, 156] : [168, 204, 230];
}
/** The trails over the minimap (s: a tile's width there): fresh ones the darkest, an enemy's red. */
function saltMiniTrails(g, s) {
  const by = new Map(); // (by color and how far each has faded, a line for each)
  for (const q of S.salt.tr) { if (!saltOpen(q[0])) continue; const k = Math.ceil(4 * clamp(1 - (S.time - q[7]) / SALT.fades, 0, 1)) + (foes(q[2], ME) ? 8 : 0); if (k % 8) { const l = by.get(k); l ? l.push(q) : by.set(k, [q]); } }
  g.save(); g.lineCap = 'round'; g.lineWidth = Math.max(1, s * 0.6);
  for (const [k, l] of by) { g.strokeStyle = `rgba(${k > 8 ? '150,26,44' : '24,58,104'},${0.12 + 0.2 * (k % 8)})`; g.beginPath(); for (const q of l) { g.moveTo(q[3] / 32 * s, q[4] / 32 * s); g.lineTo(q[5] / 32 * s, q[6] / 32 * s); } g.stroke(); }
  g.restore();
}
/** Its card in the map picker (mapThumb). */
function saltThumb(D) {
  const { ctx, x0, y0, mw, mh, X, Y, line } = D, O = SALT, P = (x, y) => [x / 48, y / 72], turn = ([u, v]) => [1 - u, 1 - v], ways = [(p) => p, turn];
  const g = ctx.createLinearGradient(x0, y0, x0 + mw * 0.6, y0 + mh); g.addColorStop(0, '#8cc0e6'); g.addColorStop(0.5, '#5f9bd4'); g.addColorStop(1, '#9fcbea'); ctx.fillStyle = g; ctx.fillRect(x0, y0, mw, mh);
  for (const [u, v, r] of [[0.16, 0.30, 0.10], [0.24, 0.27, 0.07], [0.78, 0.56, 0.11], [0.88, 0.60, 0.08], [0.60, 0.20, 0.07]]) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(X(u), Y(v), mw * r, mw * r * 0.55, 0, 0, 7); ctx.fill(); }
  line([[-0.02, 0.62], [0.5, 0.49], [1.02, 0.40]], 'rgba(255,250,238,0.75)', Math.max(1, mw * 0.02)); line([[-0.02, 0.65], [0.5, 0.52], [1.02, 0.43]], 'rgba(255,250,238,0.45)', Math.max(1, mw * 0.012));
  const blob = ([x, y, a, b], col, k, f) => { const [u, v] = f(P(x, y)); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(X(u), Y(v), mw * a / 48 * k, mh * b / 72 * k, 0, 0, 7); ctx.fill(); };
  for (const [col, k, w] of [['#f1f6f9', 1.12, 0.080], ['#c09a68', 0.96, 0.055]]) for (const f of ways) { line(O.ridge.map(([x, y]) => f(P(x, y))), col, Math.max(2, mw * w)); for (const l of [...O.land, O.mid]) blob(l, col, k, f); }
  for (const f of ways) for (const l of O.eyes) { blob(l, '#f1f6f9', 1.25, f); blob(l, '#2b98a8', 1, f); }
}
/** Its swatch where a biome is shown. */
function saltSwatch(ctx, w, h) {
  const k = Math.max(w, h) / 4.6, sky = saltPic('sky'), cl = saltPic('cloud'), wet = saltPic('dry-2'), cac = saltPic('cactus-1'); ctx.fillStyle = '#7db4de'; ctx.fillRect(0, 0, w, h);
  if (sky) ctx.drawImage(sky.img, -8 * k, -14 * k, 48 * k, 48 * k); if (cl) ctx.drawImage(cl.img, -8 * k, -14 * k, 48 * k, 48 * k); if (wet) ctx.drawImage(artMip(wet, 12 * k), 0, 0, 12 * k, 12 * k);
  if (cac) { const s = 0.62 * k; ctx.drawImage(artMip(cac, 5 * s), w * 0.72 - 2.5 * s, h * 0.86 - 2.5 * s, 5 * s, 4.8 * s); }
}
/** The setup screen's preview of the map itself: its salt, firm ground and brine. */
function saltPreview(g, m, s) {
  const W = m.W || Math.round(Math.sqrt(m.salt.firm.length * 60 / 92)), F = m.salt.firm;
  for (let t = 0; t < F.length; t++) { const i = t % W, j = (t / W) | 0; g.fillStyle = m.terrain[t] === T_ROCK ? '#80603e' : F[t] === 1 ? '#b89668' : F[t] === 2 ? '#1e8896' : hash2(i >> 2, j >> 2, 5) < 0.3 ? '#c4dcee' : '#a8cce6'; g.fillRect(i * s, j * s, s + 0.5, s + 0.5); }
}

'use strict';
/*
 * The Grey Sound's deep places (looks only: js/ocean.js has the rules): its two trenches and the natural bridges over them,
 * the dry sea caves, and the hot vents. The art is art/sea's (renderer/b/seadeep.js, tools/render_deep.sh).
 *
 * - Shapes. The rules know tiles; what is drawn is an outline laid through them, smooth and a little ragged (seaOutline),
 *   made once a map. Rock faces are one long picture bent along the outline: a trench's wall hangs from its far rim, a
 *   cave's stands up to its roof. Heights go straight up and down the screen, as the ground of every map is drawn, so a
 *   wall that runs up the screen is seen edge on, and thins away of itself.
 * - They are painted into the map with the ground (seaDeepTile, from paintTile): a block of 8 x 8 tiles is put together
 *   once for each sharpness and the tiles are cut from it. So the sea's own light, and every lamp's, falls on them too.
 * - Over the lit ground every frame: the water in the trench (drawSeaDepths: a teal haze that drifts, and moves less than the
 *   ground as you pan, which is what makes it deep; silt trickling over the lip), the vents and lamps, a cave's light on
 *   its floor (seaCaveLight, laid into the light of js/ocean-bed-ui.js), the roof over a cave's mouth and the skin of
 *   water that stands in it (drawSeaRoofs, over the robots passing under).
 */

const SEA_DEEP = {
  q: 6,                        // points of an outline's grid in a tile
  wall: 3.875,                 // how far down the screen the trench's wall is seen, in tiles (its picture's height)
  roof: 0.9,                   // a cave's rock: how far up the screen its roof stands over its floor
  px: 96,                      // the pictures' pixels a tile
  black: '#03070a', warm: [1, 0.80, 0.53],
  every: 3.1,                  // tiles between a cave's lamps, along its wall
  imgs: ['deep-wall', 'deep-face', 'deep-top', 'bridge-5', 'bridge-3', 'cave-floor', 'cave-drip-1', 'cave-drip-2', 'cave-drip-3'],
  vent: { w: 2.25, x: 0.485, y: 0.72, mouths: [[0.507, 0.265, 1], [0.68, 0.5, 0.6], [0.287, 0.585, 0.5]] }, // the picture's width in tiles, where its foot's middle is, and its mouths with their strength
  lamp: { w: 0.85, y: 0.715 }, // the work lamp: its picture's width in tiles, and where in it the middle of its foot is
  of: null, geo: null, blocks: [], ready: false, map: null, puff: {}, run: new WeakMap(), end: new WeakMap(),
};

/* ------------------------------------------------------------------ outlines */

/**
 * The outline of the tiles where mask(i, j) is 1, between rows j0 and j1: [{ lines, path }]. Smooth (a soft blur of the
 * tiles, cut at `lvl`), pushed in and out by `rag` tiles of noise, the inside on the left of each line's way. Past the
 * map's sides the last column goes on, so nothing ends at the edge.
 */
function seaOutline(mask, i0, j0, i1, j1, lvl, rag, sd) {
  const Q = SEA_DEEP.q, w = (i1 - i0) * Q + 1, h = (j1 - j0) * Q + 1, F = new Float32Array(w * h), W = [];
  for (let k = 0; k < Q; k++) { const t = (k / Q + 0.5) % 1, u = 1 - t; W.push([(u * u * u) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, (t * t * t) / 6]); }
  const M = new Uint8Array((i1 - i0 + 5) * (j1 - j0 + 5)), mw = i1 - i0 + 5;
  for (let j = j0 - 2; j <= j1 + 2; j++) for (let i = i0 - 2; i <= i1 + 2; i++) M[(j - j0 + 2) * mw + i - i0 + 2] = mask(i, j) ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!x || !y || x === w - 1 || y === h - 1) continue; // (shut all round, so every outline comes back to where it began)
    const kx = x % Q, ky = y % Q, bi = Math.floor(x / Q + 0.5) - 2 + 2, bj = Math.floor(y / Q + 0.5) - 2 + 2, wx = W[kx], wy = W[ky];
    let s = 0;
    for (let b = 0; b < 4; b++) { const r = (bj + b) * mw + bi; s += wy[b] * (wx[0] * M[r] + wx[1] * M[r + 1] + wx[2] * M[r + 2] + wx[3] * M[r + 3]); }
    if (s > 0.02 && s < 0.98) { const X = i0 + x / Q, Y = j0 + y / Q; s += rag * (0.55 * (valueNoise(X * 1.1, Y * 1.1, sd) - 0.5) + 0.42 * (valueNoise(X * 2.6, Y * 2.6, sd + 1) - 0.5) + 0.2 * (valueNoise(X * 6, Y * 6, sd + 2) - 0.5)); }
    F[y * w + x] = s;
  }
  // Marching squares: a crossing on each side of a cell whose two ends are not alike, joined up with the inside on the left.
  const nx = new Map(), at = (e) => { const k = e >> 1, x = k % w, y = (k / w) | 0, a = F[k], b = e & 1 ? F[k + w] : F[k + 1], f = (lvl - a) / (b - a); return e & 1 ? [i0 + x / Q, j0 + (y + f) / Q] : [i0 + (x + f) / Q, j0 + y / Q]; };
  const join = { 1: 'LT', 2: 'TR', 3: 'LR', 4: 'RB', 5: 'LTRB', 6: 'TB', 7: 'LB', 8: 'BL', 9: 'BT', 10: 'TRBL', 11: 'BR', 12: 'RL', 13: 'RT', 14: 'TL' };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const k = y * w + x, c = (F[k] > lvl ? 1 : 0) | (F[k + 1] > lvl ? 2 : 0) | (F[k + w + 1] > lvl ? 4 : 0) | (F[k + w] > lvl ? 8 : 0);
    if (!c || c === 15) continue;
    const E = { T: k * 2, B: (k + w) * 2, L: k * 2 + 1, R: (k + 1) * 2 + 1 }, J = join[c];
    for (let q = 0; q < J.length; q += 2) nx.set(E[J[q]], E[J[q + 1]]);
  }
  const lines = [], path = new Path2D();
  for (const [s] of nx) {
    if (!nx.has(s)) continue;
    const P = []; let e = s;
    while (nx.has(e)) { P.push(at(e)); const n = nx.get(e); nx.delete(e); e = n; }
    if (P.length < 6) continue; // (a speck)
    P.push(P[0]);
    P.forEach((p, k) => (k ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]))); path.closePath();
    lines.push(P);
  }
  return { lines, path };
}

/** The pieces of an outline whose rock is seen (in > 0: those with the inside below them, a trench's far rim; in < 0: with the outside below, a cave's rock), each { x0, y0, x1, y1 (left to right), u (how far along), nx (which way it looks) }, the farthest first. */
function seaFaces(O, dir) {
  const out = [];
  for (const P of O.lines) {
    let u = hash2(P.length, 3, 5611) * 16;
    for (let k = 0; k + 1 < P.length; k++) {
      const [ax, ay] = P[k], [bx, by] = P[k + 1], dx = bx - ax, len = Math.hypot(dx, by - ay);
      if (len < 1e-4) continue;
      u += dir > 0 ? -len : len;
      if (dir > 0 ? dx < -0.004 : dx > 0.004) out.push(dir > 0 ? { x0: bx, y0: by, x1: ax, y1: ay, u, len, nx: (by - ay) / len } : { x0: ax, y0: ay, x1: bx, y1: by, u: u - len, len, nx: -(by - ay) / len });
    }
  }
  return out.sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1);
}

/* ------------------------------------------------------------------ this map's shapes */

/** Everything drawn of this map's trenches, caves and vents, made the first time it's asked for. */
function seaDeepGeo() {
  const D = SEA_DEEP;
  if (D.of === S && D.geo) return D.geo;
  D.of = S; D.blocks = []; D.mask = null; D.falls = null;
  const W = S.W, H = S.H, id = (i, j) => clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1), G = (D.geo = { near: new Uint8Array(W * H), trench: [], caves: [], br: [], bare: new Uint8Array(W * H), roofs: new Map(), dark: new Uint8Array(W * H) });
  const near = (t, r) => { const a = t % W, b = (t / W) | 0; for (let j = Math.max(0, b - r); j <= Math.min(H - 1, b + r); j++) for (let i = Math.max(0, a - r); i <= Math.min(W - 1, a + r); i++) G.near[j * W + i] = 1; };
  // The trenches: each a run of rows with chasm in them.
  const rows = []; for (let j = 0; j < H; j++) { let n = 0; for (let i = 0; i < W; i++) if (S.terrain[j * W + i] === T_CHASM) { n++; near(j * W + i, 1); } rows.push(n); }
  for (let j = 0; j < H; j++) if (rows[j] && !(j && rows[j - 1])) {
    let e = j; while (e + 1 < H && rows[e + 1]) e++;
    const m = (i, b) => b >= j && b <= e && S.terrain[id(i, b)] === T_CHASM, hole = seaOutline(m, -3, j - 2, W + 3, e + 3, 0.55, 0.5, 5601 + j), rim = seaOutline(m, -3, j - 2, W + 3, e + 3, 0.3, 0.75, 5621 + j);
    G.trench.push({ j0: j, j1: e, hole, rim, faces: seaFaces(hole, 1) });
  }
  // The bridges: the box each lies in.
  for (const l of S.ocean.br) {
    const xs = l.map((t) => t % W), ys = l.map((t) => (t / W) | 0);
    G.br.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
    for (const t of l) { near(t, 1); G.bare[t] = 1; }
  }
  // The caves: each floor with its rock.
  const seen = new Uint8Array(W * H);
  for (let t = 0; t < W * H; t++) if (S.cave[t] === 1 && !seen[t]) {
    const q = [t]; seen[t] = 1;
    const own = new Set(q), b = { i0: W, j0: H, i1: 0, j1: 0 };
    for (let h = 0; h < q.length; h++) {
      const u = q[h], a = u % W, c = (u / W) | 0;
      b.i0 = Math.min(b.i0, a); b.i1 = Math.max(b.i1, a); b.j0 = Math.min(b.j0, c); b.j1 = Math.max(b.j1, c);
      if (S.cave[u] === 1) G.bare[u] = 1;
      near(u, 1);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = a + di, y = c + dj, v = y * W + x;
        if (x < 0 || y < 0 || x >= W || y >= H || seen[v] || !S.cave[v] || (S.cave[u] === 2 && S.cave[v] === 1)) continue;
        seen[v] = 1; own.add(v); q.push(v);
      }
    }
    const is = (i, j, k) => i >= 0 && j >= 0 && i < W && j < H && own.has(j * W + i) && (!k || S.cave[j * W + i] === k);
    const C = { ...b, sd: t, mouths: [], lamps: [], drips: [], sill: new Set() }; // (sill: its floor's tiles that lie outside the rock, plain silt to look at)
    // Its mouths: from where the floor meets the sea (out: 1 down the screen, -1 up it), the rows inward with rock at both ends.
    for (const out of [-1, 1]) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
      if (!is(i, j, 1) || is(i, j + out) || is(i - 1, j, 1)) continue;
      let e = i; while (is(e + 1, j, 1)) e++;
      const row = (y) => is(i, y, 1) && is(e, y, 1) && is(i - 1, y, 2) && is(e + 1, y, 2);
      let n = j; while (n >= b.j0 && n <= b.j1 && !row(n) && Math.abs(n - j) < 2) n -= out; // (the first row may lie outside the rock)
      if (!row(n)) continue;
      for (let y = j; y !== n; y -= out) for (let x = i; x <= e; x++) C.sill.add(y * W + x);
      let q = n; while (row(q - out) && Math.abs(q - out - n) < 3) q -= out;
      C.mouths.push({ x0: i, x1: e, y0: Math.min(n, q), y1: Math.max(n, q), out });
    }
    // (the rock with a roof over each mouth, all one piece: the mouth is an arch cut in its face, seaArch)
    const roof = (i, j) => is(i, j, 2) || C.mouths.some((m) => i >= m.x0 && i <= m.x1 && j >= m.y0 && j <= m.y1), box = [b.i0 - 2, b.j0 - 2, b.i1 + 3, b.j1 + 3];
    C.floor = seaOutline((i, j) => is(i, j) && !C.sill.has(j * W + i), ...box, 0.5, 0.3, 5641 + (t % 97)); C.rock = seaOutline(roof, ...box, 0.47, 0.3, 5661 + (t % 97)); C.faces = seaFaces(C.rock, -1);
    for (const m of C.mouths) m.arch = seaArch(C, m);
    // (open: all but what lies under its rock, a mouth's own gap left clear (the rock runs the other way round: seaOutline). roofs: the tiles by a mouth, dark: those under its roof)
    C.open = new Path2D(); C.open.rect(-9, -9, W + 18, H + 18); C.open.addPath(C.rock.path);
    for (const m of C.mouths) {
      C.open.addPath(m.arch.gap);
      for (let y = Math.max(0, m.y0 - 1); y <= Math.min(H - 1, m.y1 + 1); y++) for (let x = Math.max(0, m.x0 - 1); x <= Math.min(W - 1, m.x1 + 1); x++) { G.roofs.set(y * W + x, C); if (y >= m.y0 && y <= m.y1) G.dark[y * W + x] = 1; }
    }
    seaCaveThings(C, is);
    G.caves.push(C);
  }
  for (const t of S.ocean.vents) G.bare[t] = 1;
  return G;
}

/** Where a cave's lamps and stalagmites stand: along its wall, clear of its mouths. */
function seaCaveThings(C, is) {
  const by = C.mouths.map((m) => [(m.x0 + m.x1 + 1) / 2, (m.y0 + m.y1 + 1) / 2, (m.x1 - m.x0) / 2 + 1.5]);
  for (const P of C.rock.lines) {
    let u = SEA_DEEP.every * 0.5, n = 0;
    for (let k = 0; k + 1 < P.length; k++) {
      const [ax, ay] = P[k], [bx, by1] = P[k + 1], dx = bx - ax, dy = by1 - ay, len = Math.hypot(dx, dy);
      const ox = -dy / (len || 1), oy = dx / (len || 1), fx = ax + ox * 0.6, fy = ay + oy * 0.6; // (out of the rock, onto the floor)
      if (!is(Math.floor(fx), Math.floor(fy), 1) || by.some((m) => Math.abs(ax - m[0]) < m[2] && Math.abs(ay - m[1]) < 2)) continue;
      u += len; const lip = oy < -0.2; // (along the near side things stand on the roof's edge)
      if (u >= SEA_DEEP.every) { u = 0; n = 0; C.lamps.push({ x: ax + ox * (lip ? -0.1 : 0.1), y: ay + (lip ? 0.16 : 0.1), lx: ax + ox * 0.9, ly: ay + oy * 0.9, lip }); }
      else if (!lip && u > SEA_DEEP.every * 0.42 && !n) { n = 1; if (hash2(k, C.sd % 997, 5671) < 0.62) C.drips.push({ x: ax + ox * 0.12, y: ay + oy * 0.12, v: 1 + Math.floor(hash2(k, C.sd % 991, 5672) * 3), s: 0.75 + 0.5 * hash2(k, C.sd % 983, 5673) }); }
    }
  }
  C.drips.sort((a, b) => a.y - b.y); C.lamps.sort((a, b) => a.y - b.y);
}

/** Is tile t the dry floor of a sea cave, a natural bridge or a hot vent, where nothing of the sea bed's grows or lies? */
function seaBare(t) { return !!seaDeepGeo().bare[t]; }
/** Is tile t the dry floor of a sea cave? */
function seaCaveDry(t) { return S.cave[t] === 1; }

/* ------------------------------------------------------------------ painted with the ground */

/** Are the pictures the bake needs in? (They come in after the first bake: then every sharp chunk, and the tiles of the whole map that show them, are painted again.) */
function seaDeepReady() {
  const D = SEA_DEEP;
  if (D.ready) return true;
  let n = 0; for (const k of D.imgs) if (seaImg(k) || seaPicLost(k)) n++; // (one that is lost isn't waited for)
  return (D.ready = n === D.imgs.length);
}
/** Every frame (seaBedLight): once the pictures are in, what was painted without them is painted again, some ms a frame. */
function seaDeepFrame() {
  const D = SEA_DEEP;
  if (D.map !== S) { D.map = S; D.todo = null; }
  if (!seaDeepReady() || (D.of === S && D.geo && D.geo.done)) return;
  const G = seaDeepGeo();
  if (!G.dry) { G.done = true; return; } // (they were in before the first tile was painted)
  const W = S.W, H = S.H, N = 4; // (N by N tiles at a time, with the plants that stand over them)
  if (!D.todo) { const L = new Set(); for (let t = 0; t < G.near.length; t++) if (G.near[t]) L.add(((t / W / N) | 0) * W + ((t % W / N) | 0)); D.todo = [...L]; D.blocks = []; hdReset(); const far = (q) => dist2((q % W) * N, ((q / W) | 0) * N, R.cam.x, R.cam.y); D.todo.sort((a, b) => far(b) - far(a)); } // (taken from the end: what you're looking at first)
  const t0 = performance.now(), g = R.mapCtx;
  while (D.todo.length && performance.now() - t0 < 12) { // (done in well under a second, as a rule behind the briefing)
    const q = D.todo.pop(), i0 = Math.max(0, (q % W) * N - 1), j0 = Math.max(0, ((q / W) | 0) * N - 1), i1 = Math.min(W - 1, (q % W) * N + N), j1 = Math.min(H - 1, ((q / W) | 0) * N + N);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) drawTile(i, j);
    g.save(); g.beginPath(); g.rect(i0 * TP, j0 * TP, (i1 - i0 + 1) * TP, (j1 - j0 + 1) * TP); g.clip(); drawPlants(g, i0 - 1, j0 - 1, i1 + 1, j1 + 1); g.restore();
  }
  if (!D.todo.length) { G.done = true; D.todo = null; }
}

/** The deep places' part of tile (i, j), its corner at (x, y): laid over the plain silt (paintTile). */
function seaDeepTile(ctx, i, j, x, y) {
  const G = seaDeepGeo(), t = j * S.W + i;
  if (!G.near[t]) return;
  if (!seaDeepReady()) G.dry = true;
  const m = ctx.getTransform(), px = Math.round(TP * m.a), dx = m.e + x * m.a, dy = m.f + y * m.a;
  if (dx <= -px || dy <= -px || dx >= ctx.canvas.width || dy >= ctx.canvas.height) return; // (a chunk's margin: nothing of it shows)
  const c = seaDeepBlock(i >> 3, j >> 3, px);
  ctx.drawImage(c, (i & 7) * px, (j & 7) * px, px, px, x, y, TP, TP);
}

/** The block of 8 x 8 tiles at (a, b), `px` pixels a tile: the last few are kept. */
function seaDeepBlock(a, b, px) {
  const L = SEA_DEEP.blocks, ready = seaDeepReady();
  let k = L.findIndex((e) => e.a === a && e.b === b && e.px === px && e.ready === ready);
  if (k < 0) {
    const e = L.length >= 8 ? L.pop() : { c: document.createElement('canvas') };
    Object.assign(e, { a, b, px, ready }); e.c.width = e.c.height = 8 * px;
    const g = e.c.getContext('2d'); g.setTransform(px, 0, 0, px, -a * 8 * px, -b * 8 * px); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    seaDeepPaint(g, a * 8, b * 8, a * 8 + 8, b * 8 + 8, px);
    L.push(e); k = L.length - 1;
  }
  if (k) L.unshift(L.splice(k, 1)[0]);
  return L[0].c;
}

/** A picture that repeats every `n` tiles, to fill with. */
function seaFill(g, img, n) { const p = g.createPattern(img, 'repeat'); p.setTransform(new DOMMatrix([n / img.width, 0, 0, n / img.height, 0, 0])); return p; }
/** Rock face picture `img` along piece f of an outline, `h` tiles of it, its top at the outline less `up`. */
function seaFace(g, img, f, h, up) {
  const P = SEA_DEEP.px, n = img.width / P, dx = f.x1 - f.x0, e = 0.02;
  g.save();
  g.transform(dx / f.len, (f.y1 - f.y0) / f.len, 0, 1, f.x0, f.y0 - up);
  const u = ((f.u % n) + n) % n, w = Math.min(f.len + e, n - u);
  g.drawImage(img, u * P, 0, w * P, Math.min(h * P, img.height), 0, 0, w, h);
  if (w < f.len) g.drawImage(img, 0, 0, (f.len + e - w) * P, Math.min(h * P, img.height), w, 0, f.len + e - w, h);
  g.restore();
}
/**
 * Rock face picture `name` with its shading painted in (whole, so nothing shows where two pieces of a face meet): `lv` 0..3,
 * from turned to the light to turned away from it; `kind`: 'wall' a trench's, 'dry' a cave's inside, 'wet' its outside.
 */
function seaShaded(name, kind, lv) {
  const img = seaImg(name);
  return img && seaTex(name + kind + lv, img.width, img.height, (g, w, h) => {
    g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-atop';
    const lay = (stops, to = h) => { const q = g.createLinearGradient(0, 0, 0, to); for (const [at, c] of stops) q.addColorStop(at, c); g.fillStyle = q; g.fillRect(0, 0, w, h); }, k = [0.16, 0, 0.26, 0.5][lv];
    if (kind === 'wall') { if (lv !== 1) { const c = lv ? '2,6,8' : '190,214,210'; lay([[0, `rgba(${c},${k})`], [1, `rgba(${c},0)`]], 230); } return; }
    if (kind === 'wet') { g.fillStyle = 'rgba(24,38,42,0.5)'; g.fillRect(0, 0, w, h); }
    if (lv !== 1) { g.fillStyle = lv ? `rgba(5,7,8,${k})` : 'rgba(255,250,235,0.12)'; g.fillRect(0, 0, w, h); }
    lay([[0, 'rgba(5,7,8,0.66)'], [0.28, 'rgba(5,7,8,0.10)'], [0.72, 'rgba(5,7,8,0)'], [1, 'rgba(5,7,8,0.55)']], SEA_DEEP.roof * SEA_DEEP.px);
  });
}
/** Which of those a piece looking `nx` to the side takes. */
function seaTurn(nx) { return nx < -0.35 ? 0 : nx < 0.25 ? 1 : nx < 0.62 ? 2 : 3; }
/** The same piece filled plain. */
function seaFaceFill(g, f, h, up, style) { g.fillStyle = style; g.beginPath(); g.moveTo(f.x0, f.y0 - up); g.lineTo(f.x1 + 0.01, f.y1 - up); g.lineTo(f.x1 + 0.01, f.y1 - up + h); g.lineTo(f.x0, f.y0 - up + h); g.closePath(); g.fill(); }
/** An outline drawn softly: wide and faint, then narrower and stronger. */
function seaSoft(g, path, rgb, wide, a, n = 5) { g.lineJoin = 'round'; for (let k = 0; k < n; k++) { g.strokeStyle = `rgba(${rgb},${a})`; g.lineWidth = wide * (1 - k / n); g.stroke(path); } }
/**
 * The light an edge catches: the line P ([x, y] each), as bright as V says from point to point. Laid on in a few faint
 * strokes, each along the stretches where it is at least that bright, so it swells and dies away without a joint showing.
 */
function seaGlint(g, P, V, rgb, w) {
  const n = 6, top = Math.min(1, Math.max(...V)), A = V.map((v, k) => (v * 2 + (V[k - 1] ?? v) + (V[k + 1] ?? v)) / 4);
  if (top < 0.02) return;
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = `rgba(${rgb},${(1 - (1 - top) ** (1 / n)).toFixed(3)})`;
  for (let q = 0; q < n; q++) {
    const lo = (top * (q + 0.5)) / n; g.lineWidth = w * (1.7 - (1.2 * q) / (n - 1)); g.beginPath();
    for (let k = 0, on = false; k < P.length; k++) { if (A[k] > lo) { if (on) g.lineTo(P[k][0], P[k][1]); else g.moveTo(P[k][0], P[k][1]); on = true; } else on = false; }
    g.stroke();
  }
}
/** Every stretch of an outline in view drawn as an edge, as bright as `a(nx, ny, u)` says for the way out of it (u: how far along, in tiles). */
function seaEdge(g, O, x0, y0, x1, y1, rgb, w, a) {
  for (const L of O.lines) {
    let P = [], V = [], u = 0;
    const end = () => { if (P.length > 1) seaGlint(g, P, V, rgb, w); P = []; V = []; };
    for (let k = 0; k + 1 < L.length; k++) {
      const [ax, ay] = L[k], [bx, by] = L[k + 1], l = Math.hypot(bx - ax, by - ay) || 1; u += l;
      if (ax < x0 - 1 || ax > x1 + 1 || ay < y0 - 2 || ay > y1 + 2) { end(); continue; }
      if (!P.length) { P.push([ax, ay]); V.push(0); }
      const v = clamp(a(-(by - ay) / l, (bx - ax) / l, u), 0, 1); V[V.length - 1] = V.length > 1 ? (V[V.length - 1] + v) / 2 : v; P.push([bx, by]); V.push(v);
    }
    end();
  }
}

/** Paint what lies in tiles x0..x1, y0..y1 of the trenches, bridges and caves into g (one unit a tile). */
function seaDeepPaint(g, x0, y0, x1, y1, px) {
  const G = seaDeepGeo(), I = (n) => seaImg(n), rock = I('deep-top'), on = seaDeepReady(); // (till they're in, bridges and caves are plain silt)
  for (const T of G.trench) if (y1 > T.j0 - 2 && y0 < T.j1 + 3) seaTrenchPaint(g, T, x0, y0, x1, y1, I('deep-wall'), rock);
  if (on) for (const B of G.br) if (x1 > B.x0 - 1 && x0 < B.x1 + 2 && y1 > B.y0 - 1 && y0 < B.y1 + 2) seaBridgePaint(g, B, px);
  if (on) for (const C of G.caves) if (x1 > C.i0 - 2 && x0 < C.i1 + 3 && y1 > C.j0 - 2 && y0 < C.j1 + 3) seaCavePaint(g, C, x0, y0, x1, y1, I, rock);
}

/** A trench: bare rock where the silt has slid from the rim, then the drop: the far side's wall going down into the black, the near side's edge hiding what lies under it. */
function seaTrenchPaint(g, T, x0, y0, x1, y1, wall, rock) {
  const D = SEA_DEEP, inX = (f) => f.x1 > x0 - 0.2 && f.x0 < x1 + 0.2 && f.y0 < y1 + 0.5 && f.y0 > y0 - D.wall - 1;
  g.save();
  seaSoft(g, T.rim.path, '6,12,14', 0.5, 0.05);
  if (rock) { g.save(); g.clip(T.rim.path); g.fillStyle = seaFill(g, rock, 8); g.fillRect(x0, y0, x1 - x0, y1 - y0); g.restore(); }
  seaEdge(g, T.rim, x0, y0, x1, y1, '205,216,206', 0.09, (nx, ny, u) => 0.24 * valueNoise(u * 1.1, 3, 5631)); // (the silt's broken edge on it)
  seaSoft(g, T.hole.path, '4,8,10', 0.6, 0.12, 4);
  g.save(); g.clip(T.hole.path);
  g.fillStyle = D.black; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (const f of T.faces) if (inX(f)) {
    if (wall) { const w = seaShaded('deep-wall', 'wall', seaTurn(f.nx)); seaFace(g, w, f, D.wall, 0.45); seaFace(g, w, f, D.wall, 0.02); } // (twice, the first a little higher: its own worn top edge has notches, and no black shows through them)
    else { const q = g.createLinearGradient(0, f.y0, 0, f.y0 + 2.6); q.addColorStop(0, '#2b3436'); q.addColorStop(1, 'rgba(3,7,10,0)'); seaFaceFill(g, f, 2.6, 0, q); }
  }
  seaSoft(g, T.hole.path, '1,3,5', 0.34, 0.13, 4); // (the rim's own shade under it)
  // Tongues of silt that have run over the far rim and hang there.
  const tongue = seaTex('tongue', 32, 64, (c, w, h) => { for (let k = 0; k < 90; k++) { const v = hash2(k, 1, 5632), r = 3 + 6 * hash2(k, 2, 5632) * (1 - v), q = c.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(116,122,114,0.22)'); q.addColorStop(1, 'rgba(116,122,114,0)'); c.setTransform(1, 0, 0, 1.6, w / 2 + (hash2(k, 3, 5632) - 0.5) * w * 0.55 * (1 - 0.6 * v), v * v * h * 0.82 + 3); c.fillStyle = q; c.fillRect(-r, -r, 2 * r, 2 * r); } });
  for (let k = 0; k < T.faces.length; k++) { const f = T.faces[k], h = hash2(Math.round(f.x0 * 6), T.j0, 5633); if (h < 0.24 && inX(f)) { const s = 0.3 + 1.5 * h; g.globalAlpha = 0.8; g.drawImage(tongue, f.x0 - s * 0.45, f.y0 - 0.12, s * 0.9, s * (0.7 + 3.4 * h)); } }
  g.globalAlpha = 1;
  g.restore();
  // The edge itself, catching what light there is: most where it faces up and to the left.
  seaEdge(g, T.hole, x0, y0, x1, y1, '214,226,216', 0.035, (nx, ny, u) => (0.12 + 0.34 * Math.max(0, -0.5 * nx - 0.7 * ny) + 0.16 * Math.max(0, ny)) * (0.15 + 1.1 * valueNoise(u * 1.3, T.j0, 5634)));
  g.restore();
}

/** A natural bridge: one long stone with its broken flanks, let into the silt at both ends. */
function seaBridgePaint(g, B, px) {
  const w = B.x1 - B.x0 + 1, img = seaImg(w > 3 ? 'bridge-5' : 'bridge-3'), a = 1.05, y0 = B.y0 - a, h = B.y1 - B.y0 + 1 + 2 * a;
  if (!img) { g.fillStyle = '#4a5150'; g.fillRect(B.x0, B.y0, w, B.y1 - B.y0 + 1); return; }
  const c = B.c && B.px === px ? B.c : document.createElement('canvas');
  if (B.c !== c || B.px !== px) {
    B.c = c; B.px = px; c.width = Math.round((w + 1) * px); c.height = Math.round(h * px);
    const q = c.getContext('2d'); q.setTransform(px, 0, 0, px, 0, 0); q.imageSmoothingQuality = 'high';
    for (let y = -((B.y0 * 3) % 8); y < h; y += 8) q.drawImage(img, 0, y, w + 1, 8 + 0.01);
    q.globalCompositeOperation = 'destination-in'; // (its ends worn away unevenly under the silt)
    const m = seaTex('ends' + w, 64, 32, (t, n, r) => { const im = t.createImageData(n, r); for (let j = 0; j < r; j++) for (let i = 0; i < n; i++) im.data[(j * n + i) * 4 + 3] = 255 * smoothstep01(clamp((j / r) * 2.1 - 0.25 - 0.95 * valueNoise(i / 7, j / 7, 5635) - 0.5 * Math.abs(i / n - 0.5), 0, 1)); t.putImageData(im, 0, 0); });
    const full = document.createElement('canvas'); full.width = c.width; full.height = c.height;
    const f = full.getContext('2d'); f.setTransform(px, 0, 0, px, 0, 0); f.fillRect(0, a + 0.62, w + 1, h - 2 * a - 1.24); f.imageSmoothingQuality = 'high'; f.drawImage(m, 0, 0, w + 1, a + 0.64); f.scale(1, -1); f.drawImage(m, 0, -h, w + 1, a + 0.64);
    q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(full, 0, 0);
  }
  g.drawImage(c, B.x0 - 0.5, y0, w + 1, h);
}

/** A sea cave cut open: its dry floor, the rock round it with its roof cut away, and the arch over each mouth. */
function seaCavePaint(g, C, x0, y0, x1, y1, I, rock) {
  const D = SEA_DEEP, h = D.roof, floor = I('cave-floor'), face = I('deep-face'), all = () => g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.save();
  // its shade on the silt outside, and the sill of its floor
  g.save(); g.translate(0.10, 0.16); seaSoft(g, C.rock.path, '3,7,9', 1.0, 0.075, 6); g.restore();
  g.save(); g.clip(C.floor.path);
  g.fillStyle = floor ? seaFill(g, floor, 4) : '#7d7568'; all();
  seaSoft(g, C.floor.path, '20,22,20', 0.34, 0.12, 4);
  seaSoft(g, C.rock.path, '14,12,10', 1.5, 0.075, 6);
  g.restore();
  // the rock: its roof, then every face that looks down the screen, dry stone inside and wet dark stone outside
  g.save(); g.clip(C.rock.path);
  g.fillStyle = rock ? seaFill(g, rock, 8) : '#3a4244'; all();
  // (rounded off toward its edges: lit from the upper left, dark on the far side from it)
  g.save(); g.translate(0.14, 0.18); seaSoft(g, C.rock.path, '196,216,210', 0.62, 0.035, 5); g.restore();
  g.save(); g.translate(-0.16, -0.2 - h * 0.5); seaSoft(g, C.rock.path, '2,6,8', 1.0, 0.085, 6); g.restore();
  g.restore();
  for (const f of C.faces) if (f.x1 > x0 - 0.2 && f.x0 < x1 + 0.2 && f.y0 > y0 - 0.5 && f.y0 < y1 + 1.6) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2 + 0.7, u = inMap(Math.floor(mx), Math.floor(my)) ? S.cave[tIdx(Math.floor(mx), Math.floor(my))] : 0, dry = u === 1;
    if (face) seaFace(g, seaShaded('deep-face', dry ? 'dry' : 'wet', seaTurn(f.nx)), f, h, h); else seaFaceFill(g, f, h, h, dry ? '#5a5548' : '#2c3536');
  }
  // the roof's cut edge over those faces, and the rock's other edges by the light
  { // (the faces are short pieces, one after another: joined up again into whole lines)
    const id = (x, y) => Math.round(x * 500) * 1e6 + Math.round(y * 500), from = new Map(C.faces.map((f) => [id(f.x0, f.y0), f])), into = new Set(C.faces.map((f) => id(f.x1, f.y1)));
    for (const f0 of C.faces) {
      if (into.has(id(f0.x0, f0.y0))) continue; // (not the first of its line)
      const P = [[f0.x0, f0.y0 - h]], V = [0];
      for (let f = f0; f; f = from.get(id(f.x1, f.y1))) { P.push([f.x1, f.y1 - h]); V.push(Math.abs(f.nx) > 0.97 ? 0 : (0.12 + 0.55 * valueNoise(f.x0 * 1.7, 5, 5636)) * (1 - f.nx ** 4)); }
      if (P.some((q) => q[0] > x0 - 0.5 && q[0] < x1 + 0.5 && q[1] > y0 - 1 && q[1] < y1 + 1)) seaGlint(g, P, V, '206,220,212', 0.045);
    }
  }
  seaEdge(g, C.rock, x0, y0, x1, y1, '206,222,216', 0.05, (nx, ny, u) => (ny > 0.05 ? 0 : 0.08 + 0.4 * Math.max(0, -0.6 * nx - 0.7 * ny)) * (0.25 + 1.0 * valueNoise(u * 1.2, 7, 5637)));
  // what grew in it when it was wet
  for (const d of C.drips) { const im = I('cave-drip-' + d.v); if (im) { const w = 1.15 * d.s; g.drawImage(im, d.x - w * 0.5, d.y - w * 0.46, w, w * 0.7); } }
  for (const m of C.mouths) seaArchPaint(g, m, floor);
  g.restore();
}

/**
 * The way through at mouth m of cave C: { a, b (its two sides), top, foot (how far up and down the screen its roof goes),
 * gap (the opening under the roof, as you see it in the rock's face), lip (the line of its arch alone) }.
 */
function seaArch(C, m) {
  const h = SEA_DEEP.roof, a = m.x0 - 0.02, b = m.x1 + 1.02, n = 34, near = C.faces.filter((f) => f.x1 > a - 0.3 && f.x0 < b + 0.3 && Math.abs((f.y0 + f.y1) / 2 - m.y1 - 1) < 1.1);
  const base = (x) => { let y = m.y1 + 1; for (const f of near) if (x >= f.x0 - 0.001 && x <= f.x1 + 0.001) y = f.y0 + ((f.y1 - f.y0) * (x - f.x0)) / Math.max(1e-4, f.x1 - f.x0); return y; }; // (the foot of the face there)
  const gap = new Path2D(), lip = new Path2D(), P = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = a + (b - a) * t, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 3)), 0.5), y = base(x);
    P.push([x + 0.05 * (valueNoise(t * 8, m.y0, 5638) - 0.5) * (1 - e), y - e * (h - 0.27 + 0.16 * (valueNoise(t * 6 + m.x0, m.y0, 5639) - 0.5) + 0.07 * (valueNoise(t * 17 + m.x0, m.y0, 5640) - 0.5)), y]);
  }
  P.forEach(([x, y], k) => { gap[k ? 'lineTo' : 'moveTo'](x, y); lip[k ? 'lineTo' : 'moveTo'](x, y); });
  for (let k = n; k >= 0; k--) gap.lineTo(P[k][0], P[k][2] + 0.03);
  gap.closePath();
  return { a, b, top: m.y0 - 0.5, foot: Math.max(...P.map((p) => p[2])), base: P.map((p) => [p[0], p[2]]), gap, lip };
}
/** Mouth m cut in the face of the rock: the floor going in under the roof, dark where it is deepest, and the thickness of the rock round it. */
function seaArchPaint(g, m, floor) {
  const A = m.arch, h = SEA_DEEP.roof, y = A.foot - h, w = A.b - A.a;
  g.save(); g.clip(A.gap);
  g.fillStyle = floor ? seaFill(g, floor, 4) : '#7d7568'; g.fillRect(A.a - 0.1, y - 0.3, w + 0.2, h + 0.5);
  seaArchShade(g, m);
  g.restore();
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.save(); g.translate(0, -0.028); g.lineWidth = 0.05; g.strokeStyle = 'rgba(5,7,8,0.5)'; g.stroke(A.lip); g.translate(0, -0.03); g.lineWidth = 0.03; g.strokeStyle = 'rgba(214,214,198,0.45)'; g.stroke(A.lip); g.restore();
}
/** The shade under the arch of mouth m (its gap is the clip): deepest at the back, and along its sides and its roof. */
function seaArchShade(g, m) {
  const A = m.arch, h = SEA_DEEP.roof, y = A.foot - h, q = g.createLinearGradient(0, y + 0.1, 0, A.foot);
  q.addColorStop(0, m.out > 0 ? 'rgba(10,9,7,0.62)' : 'rgba(4,8,9,0.9)'); q.addColorStop(0.6, 'rgba(10,9,7,0.30)'); q.addColorStop(1, 'rgba(10,9,7,0.10)'); g.fillStyle = q; g.fillRect(A.a - 0.1, y - 0.3, A.b - A.a + 0.2, h + 0.5);
  for (let k = 0; k < 5; k++) { g.lineWidth = 0.42 * (1 - k / 5); g.strokeStyle = 'rgba(8,8,7,0.24)'; g.stroke(A.lip); }
}

/* ------------------------------------------------------------------ roads under the rock, and out onto the bridges */

/** The sea cave that has a mouth right by tile t, its rock lying over what is on the ground there, or undefined. */
function seaRoofAt(t) { return seaDeepGeo().roofs.get(t); }
/** Keep what is drawn next out from over the rock of cave C (the map's corner at (ox, oy), z a tile). The caller saves and restores. */
function seaUnderRock(ctx, C, ox, oy, z) { ctx.translate(ox, oy); ctx.scale(z, z); ctx.clip(C.open); ctx.scale(1 / z, 1 / z); ctx.translate(-ox, -oy); }
/** The same for a whole layer, track or pipes (`on`: its tiles; none: whatever it holds): every cave in view that has some in its mouths. True if it did anything: then the caller restores. */
function seaUnderRocks(ctx, ox, oy, z, v0, v1, on) {
  let any = false;
  if (on === null) return any;
  for (const C of seaDeepGeo().caves) if (C.i1 + 2 > v0.x && C.i0 - 1 < v1.x && C.j1 + 2 > v0.y && C.j0 - 1 < v1.y && (!on || C.mouths.some((m) => { for (let y = m.y0; y <= m.y1; y++) for (let x = m.x0; x <= m.x1; x++) if (on[y * S.W + x]) return true; return false; }))) {
    if (!any) ctx.save();
    any = true; seaUnderRock(ctx, C, ox, oy, z);
  }
  return any;
}
/** Road tile (i, j), its corner at (x, y), by a mouth of cave C: in the shade of the rock and of the arch, as the ground there is, and under the rock (paintTile). */
function seaMouthRoad(ctx, C, i, j, x, y) {
  const t = j * S.W + i, n = Math.max(8, Math.round(TP * ctx.getTransform().a)), c = document.createElement('canvas'), g = c.getContext('2d'), pc = roadArt(t);
  c.width = c.height = n; g.hdScale = ctx.hdScale;
  g.setTransform(n / TP, 0, 0, n / TP, (-x * n) / TP, (-y * n) / TP); drawRoad(g, i, j, x, y);
  if (pc && ctx === R.mapCtx) R.roadPc.set(t, roadPcId(pc));
  g.setTransform(n, 0, 0, n, -i * n, -j * n); g.globalCompositeOperation = 'source-atop';
  if (S.cave[t] === 1 && !C.sill.has(t)) seaSoft(g, C.rock.path, '14,12,10', 1.5, 0.075, 6); else { g.save(); g.translate(0.10, 0.16); seaSoft(g, C.rock.path, '3,7,9', 1.0, 0.075, 6); g.restore(); }
  for (const m of C.mouths) if (j >= m.y0 - 1 && j <= m.y1 + 1) { g.save(); g.clip(m.arch.gap); seaArchShade(g, m); g.restore(); }
  ctx.save(); seaUnderRock(ctx, C, 0, 0, TP); ctx.drawImage(c, x, y, TP, TP); ctx.restore();
}

/** The side of road tile t (it joins on sides nb, N E S W) on which its road goes straight on to a natural bridge, or -1. */
function seaOnto(t, nb) {
  const i = t % S.W, j = (t / S.W) | 0, br = nb.map((on, k) => on && seaBridge(tIdx(i + ROAD_SIDES[k][0], j + ROAD_SIDES[k][1]))), own = nb.map((on, k) => on && !br[k]);
  return own.includes(true) ? br.findIndex((b, k) => b && own[(k + 2) % 4]) : br.filter(Boolean).length === 1 ? br.indexOf(true) : -1;
}
/** The road tile whose paving runs out over bridge tile t, or -1. (An Express lane's ends on its own tile.) */
function seaRunsOn(t) {
  const i = t % S.W, j = (t / S.W) | 0;
  for (let k = 0; k < 4; k++) { const x = i + ROAD_SIDES[k][0], y = j + ROAD_SIDES[k][1], u = inMap(x, y) ? tIdx(x, y) : -1; if (u >= 0 && S.road[u] && S.pave[u] !== 3 && !seaBridge(u) && seaOnto(u, roadJoinsRaw(u)) === (k + 2) % 4) return u; }
  return -1;
}
/**
 * How road tile t joins on by a natural bridge (roadJoins; nb: its sides, N E S W). A road goes straight on to the bridge and
 * its paving wears away over the first of its stone (nb.run: toward which side, seaRunOut; nb.from: the tile it comes
 * from); no bend or side road turns toward one: a road that comes along the trench runs out beside the bridge, and a
 * tile let into its corner on to one side of it. The rest of the bridge is all stone (run 4).
 */
function seaRoadMeet(t, nb) {
  if (seaBridge(t)) {
    const u = seaRunsOn(t), k = u < 0 ? -1 : u === t - S.W ? 2 : u === t + 1 ? 3 : u === t + S.W ? 0 : 1; // (k: on away from it)
    nb = [0, 1, 2, 3].map((q) => u >= 0 && q % 2 === k % 2); nb.run = u < 0 ? 4 : k; if (u >= 0) nb.from = u;
    return nb;
  }
  const i = t % S.W, j = (t / S.W) | 0, at = (k) => tIdx(i + ROAD_SIDES[k][0], j + ROAD_SIDES[k][1]), br = nb.map((on, k) => on && seaBridge(at(k)));
  if (!br.includes(true)) return nb;
  const on = seaOnto(t, nb), own = [0, 1, 2, 3].filter((k) => nb[k] && !br[k]);
  if (on < 0 && !own.length) { const k = br.indexOf(true); nb = [0, 1, 2, 3].map((q) => q === k); nb.run = k; return nb; }
  br.forEach((b, k) => { if (b && k !== on) nb[k] = false; });
  if (on >= 0) { if (R.sketch || seaRunsOn(at(on)) !== t) nb.run = on; } // (a plan, and a second road on to the same tile, end on their own)
  else if (own.length === 1 && S.pave[t] !== 3) nb[(nb.run = (own[0] + 2) % 4)] = true;
  return nb;
}
/** Picture `img` of a road tile, or of its lit edges, as the road's piece pc wants it: worn away toward the side where it runs out into a bridge (nothing left of it on side 4). Kept with the picture. */
function seaRunOut(img, pc) {
  const k = pc.nb.run, M = SEA_DEEP.run;
  if (k === undefined || !img) return img;
  const had = M.get(img) || []; M.set(img, had);
  if (had[k]) return had[k];
  const c = (had[k] = document.createElement('canvas')), g = c.getContext('2d'), w = (c.width = k > 3 ? 1 : img.width), h = (c.height = k > 3 ? 1 : img.height);
  if (k > 3) return c;
  const m = seaTex('run', 64, 64, (q, n) => { const im = q.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) im.data[(y * n + x) * 4 + 3] = 255 * smoothstep01(clamp(((y + 0.5) / n) * 1.7 - 0.08 - 0.42 * valueNoise(x / 9, y / 9, 5661) - 0.16 * valueNoise(x / 3.5, y / 3.5, 5662), 0, 1)); q.putImageData(im, 0, 0); });
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high';
  g.translate(w / 2, h / 2); g.rotate((k * Math.PI) / 2); g.drawImage(m, -w / 2, -h / 2, w, h);
  return c;
}
/**
 * A road or track not yet laid (sketch K) runs into laid tile t, whose piece will be pc. Null if they don't join; else what
 * to do with each picture of that piece: keep its new part alone, on the sketch's side of the tile and off what is laid there.
 */
function seaSketchEnd(pc, t, K, px) {
  const i = t % S.W, j = (t / S.W) | 0, on = [0, 1, 2, 3].filter((k) => (K.rail || (pc.nb && pc.nb[k])) && inMap(i + ROAD_SIDES[k][0], j + ROAD_SIDES[k][1]) && K.set.has(tIdx(i + ROAD_SIDES[k][0], j + ROAD_SIDES[k][1])));
  R.sketch = null;
  const key = K.rail ? railArtKey(t, railPiece(t)) : roadArt(t)?.key; // (the piece that is laid there)
  R.sketch = K;
  if (!on.length || !key || key === pc.key) return null;
  return (img) => {
    if (!img) return img;
    const M = SEA_DEEP.end, had = M.get(img) || {}, id = key + '|' + on.join(''); M.set(img, had);
    if (had[id]) return had[id];
    const w = img.width, h = img.height, c = (had[id] = document.createElement('canvas')), g = c.getContext('2d'); c.width = w; c.height = h;
    for (const k of on) { const [a, b] = ROAD_SIDES[k]; g.save(); g.beginPath(); g.rect(a > 0 ? w / 2 : 0, b > 0 ? h / 2 : 0, a ? w / 2 : w, b ? h / 2 : h); g.clip(); g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0); g.restore(); }
    g.globalCompositeOperation = 'destination-out'; g.drawImage(artMip(ART[key], px), 0, 0, w, h);
    return c;
  };
}
/** Does no street lamp stand on road tile t: on a natural bridge (it has lamps of its own), or under the roof of a cave's mouth? */
function seaLampless(t) { return seaBridge(t) || !!seaDeepGeo().dark[t]; }

/* ------------------------------------------------------------------ the light of a cave */

/** Is cave C painted with its pictures yet (seaDeepFrame)? No light falls on its floor before. */
function seaCaveIn(C) {
  const D = SEA_DEEP, W = S.W;
  return !!(seaDeepGeo().done || C.in || (D.map === S && D.todo && (C.in = !D.todo.some((q) => { const i = (q % W) * 4, j = ((q / W) | 0) * 4; return i + 4 > C.i0 - 2 && i < C.i1 + 3 && j + 4 > C.j0 - 2 && j < C.j1 + 3; }))));
}
/** Lay the light inside the sea caves into the picture of the light b (seaBedLight; `screen` is set; q pixels a tile there); or, once every lamp is in it (`roof`), the dark over the tops of their rock. */
function seaCaveLight(b, x0, y0, q, v0, v1, roof) {
  for (const C of seaDeepGeo().caves) {
    if (C.i1 + 7 < v0.x || C.i0 - 6 > v1.x || C.j1 + 7 < v0.y || C.j0 - 6 > v1.y || !seaCaveIn(C)) continue;
    if (!C.light) C.light = seaCaveLit(C);
    const c = roof ? C.shade : C.light;
    if (roof) { b.globalCompositeOperation = 'source-over'; b.globalAlpha = 0.8; } else b.globalAlpha = 1;
    b.drawImage(c, x0 + (C.i0 - 6) * q, y0 + (C.j0 - 6) * q, (C.i1 - C.i0 + 13) * q, (C.j1 - C.j0 + 13) * q);
  }
  b.globalAlpha = 1;
}
/** On Saver, where the sea is one flat teal: the caves' dry floors get their own colours back, a little warm, so they still read as lit and dry. */
function seaCavePlain(ctx, ox, oy, z, v0, v1) {
  const D = SEA_DEEP, A = SEA_BED.amb;
  for (const C of seaDeepGeo().caves) {
    if (C.i1 + 7 < v0.x || C.i0 - 6 > v1.x || C.j1 + 7 < v0.y || C.j0 - 6 > v1.y || !seaCaveIn(C)) continue;
    if (!C.light) C.light = seaCaveLit(C);
    if (!C.plain) { // ("color-dodge" divides by what is left of white: just what undoes the teal laid over them)
      const c = C.plain = document.createElement('canvas'), g = c.getContext('2d'); c.width = C.light.width; c.height = C.light.height;
      g.drawImage(C.light, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = `rgb(${D.warm.map((v, k) => Math.round(255 * clamp(1 - A[k] / (0.62 * v), 0, 0.9))).join(',')})`; g.fillRect(0, 0, c.width, c.height);
    }
    ctx.save(); ctx.globalCompositeOperation = 'color-dodge'; ctx.drawImage(C.plain, ox + (C.i0 - 6) * z, oy + (C.j0 - 6) * z, (C.i1 - C.i0 + 13) * z, (C.j1 - C.j0 + 13) * z); ctx.restore();
  }
}
/** The light in cave C, 14 pixels a tile: over its floor and the walls you see, none on its roof; out through its mouths. */
function seaCaveLit(C) {
  const D = SEA_DEEP, P = 14, w = C.i1 - C.i0 + 13, h = C.j1 - C.j0 + 13, mk = () => { const c = document.createElement('canvas'); c.width = w * P; c.height = h * P; const g = c.getContext('2d'); g.setTransform(P, 0, 0, P, -(C.i0 - 6) * P, -(C.j0 - 6) * P); return g; };
  const g = mk(), rgb = (k, a) => `rgba(${D.warm.map((v) => Math.round(255 * Math.min(1, v * k))).join(',')},${a})`;
  g.save(); g.clip(C.floor.path);
  g.fillStyle = rgb(0.58, 1); g.fillRect(C.i0 - 6, C.j0 - 6, w, h);
  g.globalCompositeOperation = 'screen';
  for (const l of C.lamps) { const r = 3.9, q = g.createRadialGradient(l.lx, l.ly, 0, l.lx, l.ly, r); q.addColorStop(0, rgb(1.05, 1)); q.addColorStop(0.3, rgb(0.85, 0.62)); q.addColorStop(0.65, rgb(0.7, 0.22)); q.addColorStop(1, rgb(0.6, 0)); g.fillStyle = q; g.fillRect(l.lx - r, l.ly - r, 2 * r, 2 * r); }
  g.restore();
  // The roof keeps it all in: the rock less its faces, and the lintels, are left as dark as the sea outside.
  const o = mk(); o.fillStyle = `rgb(${SEA_BED.amb.map((v) => Math.round(v * 265)).join(',')})`; o.fill(C.rock.path); C.shade = o.canvas;
  o.globalCompositeOperation = 'destination-out'; for (const f of C.faces) seaFaceFill(o, f, D.roof + 0.05, D.roof, '#000');
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.drawImage(o.canvas, 0, 0); g.restore();
  // Only what is dry is lit: the outer faces are the sea's, but for what falls through the mouths.
  g.save(); g.globalCompositeOperation = 'destination-out';
  for (const f of C.faces) { const i = Math.floor((f.x0 + f.x1) / 2), j = Math.floor(f.y0 + 0.7); if (!(inMap(i, j) && S.cave[tIdx(i, j)] === 1)) seaFaceFill(g, f, D.roof + 0.5, D.roof + 0.05, '#000'); }
  g.restore();
  for (const m of C.mouths) { // (the way out: lit under the roof, and a fan of light on the silt before it)
    const x = (m.x0 + m.x1 + 1) / 2, y = m.out > 0 ? m.arch.foot : m.y0 + 0.1, W = m.x1 - m.x0 + 1, r = 1.6 + W * 0.75;
    if (m.out > 0) { g.globalCompositeOperation = 'source-over'; g.fillStyle = rgb(0.95, 0.85); g.fill(m.arch.gap); }
    g.globalCompositeOperation = 'screen'; g.save(); g.beginPath(); if (m.out > 0) g.rect(x - r, y - 0.1, 2 * r, 6); else g.rect(x - r, y - 6, 2 * r, 6); g.clip();
    g.translate(x, y - 0.3 * m.out); g.scale(1, 0.85); const q = g.createRadialGradient(0, 0, 0.1, 0, 0, r); q.addColorStop(0, rgb(1, 0.95)); q.addColorStop(0.3, 'rgba(226,186,112,0.62)'); q.addColorStop(0.65, 'rgba(140,160,112,0.20)'); q.addColorStop(1, 'rgba(90,150,130,0)'); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore();
  }
  return g.canvas;
}

/** The lamps of the caves and vents, for the light on the sea bed (seaBedLamps). */
function seaDeepLamps(out, see) {
  const V = SEA_DEEP;
  for (const t of S.ocean.vents) {
    const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5, T = R.time;
    if (see(x, y, 6)) { const k = 0.9 + 0.1 * Math.sin(T * 1.7 + t) * Math.sin(T * 0.6); out.push({ x, y: y - 0.1, r: 4.8, c: [1, 0.42, 0.16], k: 0.55 * k }, { x, y, r: 2.0, c: [1, 0.46, 0.18], k: 0.6 * k }); }
  }
  for (const B of seaDeepGeo().br) for (const [x, y] of seaBridgeLamps(B)) if (see(x, y, 4)) out.push({ x, y: y + 0.25, r: 3.6, c: V.warm, k: 0.62 });
}
/** A work lamp, its foot at (x, y) in tiles. */
function seaLampPut(ctx, im, ox, oy, z, x, y) { const V = SEA_DEEP.lamp, w = V.w * z; ctx.drawImage(im, ox + x * z - w * 0.5, oy + y * z - w * V.y, w, w); }
/** The work lamps at a bridge's four corners: each a step aside or back from it once something is laid or built where it stood, and none where there is no room. */
function seaBridgeLamps(B) {
  const out = [], free = (x, y) => { const i = Math.floor(x), j = Math.floor(y), t = j * S.W + i; return inMap(i, j) && S.terrain[t] === T_GROUND && !S.road[t] && !S.bAt[t] && !(S.rail && S.rail[t]) && !(S.pipe && S.pipe[t]) && !seaAt(t) && !seaDome(t); };
  for (const [x, y, a, b] of [[B.x0 - 0.35, B.y0 - 0.75, -1, -1], [B.x1 + 1.35, B.y0 - 0.75, 1, -1], [B.x0 - 0.35, B.y1 + 1.85, -1, 1], [B.x1 + 1.35, B.y1 + 1.85, 1, 1]]) {
    const at = [[0, 0], [a, 0], [0, b], [a, b], [2 * a, 0]].find(([p, q], k) => free(x + p, y + q) && (!k || !S.res[tIdx(Math.floor(x + p), Math.floor(y + q))]));
    if (at) out.push([x + at[0], y + at[1]]);
  }
  return out;
}

/* ------------------------------------------------------------------ over the lit ground, every frame */

/** The trench's water, one pixel for each eighth of a tile: how much of it is over what you see there, by how far you are from the rim. */
function seaDepthMask() {
  const D = SEA_DEEP, G = seaDeepGeo();
  if (D.mask) return D.mask;
  D.mask = G.trench.map((T) => {
    const P = 8, y0 = T.j0 - 1, h = T.j1 - T.j0 + 3, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = S.W * P; c.height = h * P;
    g.setTransform(P, 0, 0, P, 0, -y0 * P); g.fill(T.hole.path);
    g.globalCompositeOperation = 'destination-out'; g.lineJoin = 'round';
    for (let k = 0; k < 9; k++) { g.lineWidth = 2.5 * (1 - k / 9); g.strokeStyle = 'rgba(0,0,0,0.24)'; g.stroke(T.hole.path); }
    // (and less over the wall, which hangs from the far rim)
    for (const f of T.faces) { const q = g.createLinearGradient(0, f.y0, 0, f.y0 + 2.2); q.addColorStop(0, 'rgba(0,0,0,0.55)'); q.addColorStop(1, 'rgba(0,0,0,0)'); seaFaceFill(g, f, 2.2, 0, q); }
    return { c, y0, h, P };
  });
  return D.mask;
}
/** Drifting murk, seamless; and what may lie far below: broken rock out of focus, seamless too. */
function seaMurk() {
  return seaTex('murk', 256, 256, (g, n) => {
    const im = g.createImageData(n, n), d = im.data, v = (x, y, f, s) => { const a = (x / n) * f, b = (y / n) * f, i = Math.floor(a), j = Math.floor(b), u = smoothstep01(a - i), w = smoothstep01(b - j), m = (p) => ((p % f) + f) % f, H = (p, q) => hash2(m(p), m(q), s); return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - w) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * w; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = v(i, j, 3, 5641) * 0.5 + v(i, j, 6, 5642) * 0.28 + v(i, j, 13, 5643) * 0.15 + v(i, j, 27, 5644) * 0.07, o = (j * n + i) * 4, a = clamp((k - 0.36) * 2.6, 0, 1); d[o] = 28; d[o + 1] = 118; d[o + 2] = 128; d[o + 3] = 255 * a; }
    g.putImageData(im, 0, 0);
  });
}
function seaBottom() {
  const rock = R.tex && R.tex.rock && R.tex.rock.img;
  return rock && seaTex('bottom', 256, 256, (g, n) => {
    const s = document.createElement('canvas'); s.width = s.height = 64; const q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(rock, 0, 0, 64, 64); // (small, then large again: out of focus)
    g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, n, n); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(44,150,160)'; g.fillRect(0, 0, n, n);
    const im = g.getImageData(0, 0, n, n), d = im.data; for (let o = 0; o < d.length; o += 4) d[o + 3] = clamp((d[o + 1] - 26) * 6.5, 0, 255); g.putImageData(im, 0, 0);
  });
}

/** The trenches' water, silt falling over their lips, the vents and the lamps: over the ground once it is lit, under everything that stands or swims. */
function drawSeaDepths(ctx, ox, oy, z, v0, v1) {
  seaDeepFrame();
  const G = seaDeepGeo(), D = SEA_DEEP, T = natStill() ? 0 : R.time, saver = gfxStep() === 'saver', M = seaDepthMask();
  ctx.save(); ctx.imageSmoothingEnabled = true;
  if (!saver) G.trench.forEach((t, k) => {
    const m = M[k], x0 = Math.max(0, v0.x), x1 = Math.min(S.W, v1.x), y0 = Math.max(m.y0, v0.y), y1 = Math.min(m.y0 + m.h, v1.y);
    if (x1 <= x0 || y1 <= y0) return;
    const q = Math.min(1, 12 / z), K = D.buf || (D.buf = []), B = K[k] || (K[k] = document.createElement('canvas')), w = Math.ceil((x1 - x0) * z * q), h = Math.ceil((y1 - y0) * z * q); // (soft: made at 12 pixels a tile at most)
    const put = () => { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(B, 0, 0, w, h, ox + x0 * z, oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; };
    const key = [x0, x1, y0, y1, z, R.cam.x, R.cam.y].join(); // (it drifts slowly: one picture does for four frames while the view stands still)
    if (B.key === key && B.left-- > 0) return put();
    B.key = key; B.left = 3;
    if (B.width < w || B.height < h) { B.width = Math.max(B.width, w); B.height = Math.max(B.height, h); }
    const b = B.getContext('2d'); b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; b.clearRect(0, 0, w, h);
    const s = z * q, lay = (img, span, far, dx, dy, a) => { // (a picture over and over, `span` tiles across; far: how much less than the ground it moves as you pan)
      const p = b.createPattern(img, 'repeat'), k = (span * s) / img.width; p.setTransform(new DOMMatrix([k, 0, 0, k, -(x0 - R.cam.x * far + dx) * s, -(y0 - R.cam.y * far + dy) * s]));
      b.globalAlpha = a; b.fillStyle = p; b.fillRect(0, 0, w, h);
    };
    const low = seaBottom(); if (low) lay(low, 7, 0.42, 0, 0, 0.34);
    lay(seaMurk(), 15, 0.3, T * 0.10, T * 0.03, 0.55); lay(seaMurk(), 9, 0.14, -T * 0.16, T * 0.05 + 4, 0.34);
    // small lights far down, of things that live there
    b.globalAlpha = 1;
    if (z >= 12) for (let i = 0; i < S.W; i += 2) { const a = hash2(i, k, 5651), c = hash2(i, k, 5652), X = i + 2 * a + 0.4 * Math.sin(T * 0.13 + i), Y = t.j0 + 1.5 + (t.j1 - t.j0 - 1) * c + 0.3 * Math.sin(T * 0.17 + 2 * i), sx = (X + (R.cam.x - X) * 0.32 - x0) * s, sy = (Y + (R.cam.y - Y) * 0.32 - y0) * s, on = 0.5 + 0.5 * Math.sin(T * (0.5 + c) + i * 3); if (sx < -4 || sy < -4 || sx > w + 4 || sy > h + 4 || on < 0.15) continue; b.fillStyle = `rgba(150,255,236,${(0.75 * on).toFixed(3)})`; b.beginPath(); b.arc(sx, sy, Math.max(0.5, s * 0.032), 0, 7); b.fill(); }
    b.globalCompositeOperation = 'destination-in'; b.drawImage(m.c, x0 * m.P, (y0 - m.y0) * m.P, (x1 - x0) * m.P, (y1 - y0) * m.P, 0, 0, w, h);
    put();
  });
  if (z >= 14 && !saver) seaSiltFalls(ctx, ox, oy, z, v0, v1, T);
  const lamp = seaImg('cave-lamp'), in1 = (x, y) => x > v0.x - 1 && x < v1.x + 1 && y > v0.y - 1 && y < v1.y + 1.5;
  if (lamp && z >= 7) {
    const put = (x, y) => { if (in1(x, y)) seaLampPut(ctx, lamp, ox, oy, z, x, y); };
    for (const C of G.caves) for (const l of C.lamps) if (!l.lip) put(l.x, l.y);
    for (const B of G.br) for (const [x, y] of seaBridgeLamps(B)) put(x, y);
  }
  for (const t of S.ocean.vents) if (in1(t % S.W, (t / S.W) | 0)) drawSeaVent(ctx, ox, oy, z, t, false, T);
  ctx.restore();
}

/** Silt running over a trench's far lip in thin falls, each a line of soft puffs sinking and spreading. */
function seaSiltFalls(ctx, ox, oy, z, v0, v1, T) {
  const D = SEA_DEEP, G = seaDeepGeo(), puff = seaPuffPic('150,190,184');
  if (!D.falls) { D.falls = []; for (const t of G.trench) { let x = -9; for (const f of [...t.faces].sort((a, b) => a.x0 - b.x0)) if (f.x0 - x > 1.4 + 3.2 * hash2(Math.round(f.x0 * 6), t.j0, 5653) && Math.abs(f.nx) < 0.6) { x = f.x0; D.falls.push({ x: f.x0, y: f.y0, s: hash2(Math.round(f.x0 * 6), t.j0, 5654) }); } } }
  for (const f of D.falls) {
    if (f.x < v0.x - 1 || f.x > v1.x + 1 || f.y < v0.y - 4 || f.y > v1.y + 1) continue;
    const n = z < 34 ? 9 : 15, k = (15 / n) ** 0.7 * (0.35 + 0.65 * smoothstep01(clamp(0.5 + 0.9 * Math.sin(T * 0.21 + f.s * 40), 0, 1))); // (they come and go; fewer puffs from far off)
    for (let i = 0; i < n; i++) {
      const p = (T * (0.10 + 0.05 * f.s) + i / n + f.s) % 1, s = (0.13 + 0.5 * p) * z, x = f.x + 0.07 * Math.sin(p * 5 + T * 0.4 + f.s * 9) * (0.4 + 2 * p) + 0.10 * p * Math.sin(i * 2.4), y = f.y - 0.05 + (1.7 + 1.3 * f.s) * Math.pow(p, 1.25);
      ctx.globalAlpha = 0.21 * k * Math.min(1, p * 9) * (1 - p) ** 1.1; ctx.drawImage(puff, ox + x * z - s / 2, oy + y * z - s * 1.1 - 0.1 * z, s, s * 2.2 + 0.2 * z);
    }
  }
  ctx.globalAlpha = 1;
}

/** A soft puff of one colour. */
function seaPuffPic(rgb) {
  return seaTex('puff' + rgb, 64, 64, (g, n) => {
    for (let k = 0; k < 26; k++) { const a = k * 2.4, d = n * 0.2 * Math.sqrt(k / 26), x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, r = n * (0.16 + 0.12 * hash2(k, 1, 5655)), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rgb},0.17)`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(0, 0, n, n); }
  });
}

/** A hot vent on tile t: the chimney with its cracks beating, or (`air`) its plume, dark and shimmering, going up in the water. */
function drawSeaVent(ctx, ox, oy, z, t, air, T) {
  const V = SEA_DEEP.vent, img = seaImg('vent'), glow = seaImg('vent-glow'), x = ox + ((t % S.W) + 0.5) * z, y = oy + (((t / S.W) | 0) + 0.5) * z, w = V.w * z, h = img ? (w * img.height) / img.width : w, l = x - w * V.x, u = y - h * V.y;
  ctx.save();
  if (!air) {
    if (img) ctx.drawImage(img, l, u, w, h);
    else if (seaPicLost('vent')) { const q = ctx.createRadialGradient(x, y, 0, x, y, z * 0.6); q.addColorStop(0, '#ff8a3a'); q.addColorStop(0.4, '#33211a'); q.addColorStop(1, 'rgba(10,10,10,0)'); ctx.fillStyle = q; ctx.fillRect(x - z, y - z, 2 * z, 2 * z); }
    if (glow) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34 + 0.24 * Math.sin(T * 1.3 + t) + 0.12 * Math.sin(T * 3.1); ctx.drawImage(glow, l, u, w, h); }
    ctx.restore(); return;
  }
  const lit = seaBillow('70,38,24', 0);
  for (const [mx, my, k] of V.mouths) {
    const X = l + mx * w, Y = u + my * h, n = Math.round(9 + 7 * k);
    for (let i = 0; i < n; i++) { // (each puff grows, curls and leans with the water, its foot still lit)
      const p = (T * 0.11 + i / n + k * 3.3) % 1, s = (0.42 + 2.0 * p) * z * k ** 0.6, px = X + (0.18 * Math.sin(p * 7 - T * 0.8 + k * 9) * (0.12 + p) + 0.6 * p * p) * z, py = Y - (3.6 * p ** 0.86) * z * k;
      ctx.globalAlpha = 0.95 * Math.min(1, p * 14) * (1 - p) ** 1.05; ctx.drawImage(seaBillow(SEA_FX.ink, i % 3), px - s / 2, py - s / 2, s, s);
      if (p < 0.4) { ctx.globalAlpha = 0.6 * (1 - p / 0.4) * Math.min(1, p * 20); ctx.drawImage(lit, px - s * 0.45, py - s * 0.32, s * 0.9, s * 0.9); }
    }
  }
  // bubbles of what boils off it, small and quick, let go one after another from the mouths
  if (z >= 20) for (let i = 0; i < 16; i++) {
    const m = V.mouths[i % 3], life = 1.6 + 1.5 * hash2(i, 1, 5656), u0 = T / life + i * 0.37, p = u0 % 1, n = Math.floor(u0), h2 = hash2(n, i, 5657), r = z * (0.012 + 0.022 * h2) * (0.6 + 0.7 * p);
    ctx.globalAlpha = 0.75 * Math.min(1, p * 8) * (1 - p);
    ctx.drawImage(subBubble(), l + m[0] * w + ((h2 - 0.5) * 0.24 + 0.07 * Math.sin(p * 13 + i) + 0.3 * p * p) * z - r, u + m[1] * h - (0.05 + 2.3 * p) * z * m[2] ** 0.5 - r, 2 * r, 2 * r);
  }
  ctx.restore();
}

/** Over the robots: the roofs of the caves' mouths, the skin of water that keeps the sea out of each, the lamps on the near edge, and the vents' plumes. */
function drawSeaRoofs(ctx, ox, oy, z, v0, v1) {
  const G = seaDeepGeo(), T = natStill() ? 0 : R.time, in1 = (x, y, r) => x > v0.x - r && x < v1.x + r && y > v0.y - r && y < v1.y + r, lamp = seaImg('cave-lamp');
  for (const C of G.caves) {
    if (!in1((C.i0 + C.i1) / 2, (C.j0 + C.j1) / 2, C.i1 - C.i0)) continue;
    for (const m of C.mouths) if (in1((m.x0 + m.x1) / 2, m.y0, 3)) { if (m.roof && m.roofAt === R.time) ctx.drawImage(m.roof, ...m.roofTo); seaSkin(ctx, ox, oy, z, m, T); }
    if (lamp && z >= 7) for (const l of C.lamps) if (l.lip) seaLampPut(ctx, lamp, ox, oy, z, l.x, l.y);
  }
  if (gfxStep() !== 'saver') drawSeaCurrents(ctx, ox, oy, z, v0, v1, true); // (what little of them runs over the robots: js/ocean-fx-ui.js)
  if (gfxStep() !== 'saver') for (const t of S.ocean.vents) if (in1(t % S.W, (t / S.W) | 0, 4)) drawSeaVent(ctx, ox, oy, z, t, true, T);
}

/** Before the robots: keep each mouth's roof as it was just drawn, in this frame's own light, to lay over them again. */
function seaRoofsKeep(ctx, ox, oy, z, v0, v1) {
  for (const C of seaDeepGeo().caves) for (const m of C.mouths) {
    if (m.x1 + 3 < v0.x || m.x0 - 3 > v1.x || m.y1 + 3 < v0.y || m.y0 - 3 > v1.y) continue;
    if (!S.bots.some((u) => !u.dead && u.x > m.x0 - 2 && u.x < m.x1 + 2 && u.y > m.y0 - 3 && u.y < m.y1 + 3)) continue; // (nobody near: nothing to cover)
    const A = m.arch, k = R.dpr, s = z * k, X = Math.round((ox + (A.a - 0.12) * z) * k), Y = Math.round((oy + A.top * z) * k), w = Math.round((A.b - A.a + 0.24) * s), h = Math.round((A.foot - A.top + 0.1) * s);
    if (w < 4 || h < 4) continue;
    const c = m.roof || (m.roof = document.createElement('canvas')); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    g.setTransform(s, 0, 0, s, ox * k - X, oy * k - Y); g.fill(C.rock.path); g.globalCompositeOperation = 'destination-out'; g.fill(A.gap);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(ctx.canvas, X, Y, w, h, 0, 0, w, h);
    m.roofTo = [X / k, Y / k, w / k, h / k]; m.roofAt = R.time;
  }
}

/** The light that plays on the skin of water at a cave's mouth: a soft net of bright threads, joined up both ways. */
function seaWeb() {
  return seaTex('net', 192, 96, (g, w, h) => {
    const im = g.createImageData(w, h), d = im.data, mod = (a, n) => ((a % n) + n) % n;
    const web = (x, y, nx, ny, s) => { // (how near the line between the two nearest of a scatter of points)
      const a = (x / w) * nx, b = (y / h) * ny, i = Math.floor(a), j = Math.floor(b); let d1 = 9, d2 = 9;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const I = mod(i + p, nx), J = mod(j + q, ny), e = Math.hypot(i + p + 0.1 + 0.8 * hash2(I, J, s) - a, j + q + 0.1 + 0.8 * hash2(I, J, s + 1) - b); if (e < d1) { d2 = d1; d1 = e; } else if (e < d2) d2 = e; }
      return Math.exp(-(d2 - d1) * 7);
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = x + 3 * Math.sin((y / h) * 12.566 + 1) + 2 * Math.sin((x / w) * 18.85 + (y / h) * 6.283), Y = y + 3 * Math.sin((x / w) * 12.566), o = (y * w + x) * 4;
      d[o] = 150; d[o + 1] = 238; d[o + 2] = 232; d[o + 3] = 255 * clamp(0.8 * web(X, Y, 9, 5, 5673) ** 1.6 + 0.35 * web(X, Y, 16, 9, 5677) ** 1.6, 0, 1);
    }
    g.putImageData(im, 0, 0);
  });
}
/** The sea stopped at a cave's mouth by the air inside: a thin skin of water, light playing over it and gathered along its foot. */
function seaSkin(ctx, ox, oy, z, m, T) {
  const A = m.arch, h = SEA_DEEP.roof, wide = A.b - A.a, front = m.out > 0, B = A.base, P = [], V = [];
  const at = (t) => { if (!front) return m.y0 - 0.05; const u = t * (B.length - 1), i = Math.min(B.length - 2, Math.floor(u)); return lerp(B[i][1], B[i + 1][1], u - i); };
  for (let i = 0; i <= 40; i++) { const t = i / 40, e = smoothstep01(Math.min(1, 4 * t, 4 * (1 - t))); P.push([A.a + 0.05 + (wide - 0.1) * t, at(t) + e * (0.022 * Math.sin(t * 11 + T * 1.1) + 0.014 * Math.sin(t * 25 - T * 1.7))]); V.push(e * (0.1 + 0.75 * valueNoise(t * 6 + T * 0.22, T * 0.31, 5675))); }
  ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z);
  if (front) { // (seen from in front: it fills the arch)
    ctx.save(); ctx.clip(A.gap);
    const q = ctx.createLinearGradient(0, A.foot - h, 0, A.foot); q.addColorStop(0, 'rgba(6,40,46,0.42)'); q.addColorStop(0.55, 'rgba(20,96,104,0.20)'); q.addColorStop(1, 'rgba(70,190,194,0.20)'); ctx.fillStyle = q; ctx.fillRect(A.a - 0.1, A.foot - h - 0.3, wide + 0.2, h + 0.5);
    ctx.globalCompositeOperation = 'lighter'; const p = ctx.createPattern(seaWeb(), 'repeat');
    for (const [v, k, a] of [[0.05, 96, 0.3], [-0.037, 74, 0.2]]) { p.setTransform(new DOMMatrix([1 / k, 0, 0, 0.72 / k, A.a + (T * v) % (192 / k), A.foot + 0.06 * Math.sin(T * 0.6 + k)])); ctx.globalAlpha = a * clamp((z - 16) / 44, 0.15, 1); ctx.fillStyle = p; ctx.fillRect(A.a - 0.1, A.foot - h - 0.3, wide + 0.2, h + 0.5); }
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  seaGlint(ctx, P, V.map((v) => v * 0.34), '96,214,212', front ? 0.22 : 0.2); // (its foot: a soft glow, and the bright edge that comes and goes in it)
  seaGlint(ctx, P, V.map((v) => v * 0.62), '186,246,238', 0.028);
  ctx.restore();
}

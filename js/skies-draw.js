'use strict';
/*
 * The looks of Moving night and Local storms (js/skies.js has the rules). Nothing here changes the game.
 *
 * Several times of day in one view. Every sprite has one art set for morning, evening and night, and the day's own, so one
 * robot costs what it always did: each is drawn in the set of the place it stands in. What was one light for the whole
 * screen (TOD.state) is set for a place at a time:
 *
 * - The ground is graded by a small picture of the light over the view (a cell every SKY.cell px, stretched smoothly over
 *   it), in the same two passes as ever (times a colour, plus a colour), and one more, soft light, for the low sun's colours
 *   where dusk or dawn is in view. Those colours run along the line itself: gold, fire, violet, then night, and behind it
 *   violet, rose and pale gold (each biome's own, DUSK_BIOMES).
 * - Each building, robot and lamp takes the light where it stands: skyAt(x, y), then skyBack(). So does each small light on
 *   the ground (a lamp's pool, a border's edge, a road's line, a star on the water): skyStateAt, skyWake.
 * - The pictures of light that cover the whole map (the night glow map, the tunnels' veins) are laid on as strong as the
 *   night is at each place: skyLit. Nothing that glows goes by way of a smaller layer: stretched, its thin lines blur.
 * - The few things too long for one light (lava, rails, Viaducts, Maglev lines) are drawn a strip at a time along the line:
 *   skyEach.
 *
 * Where the whole view has one light (most of the time, zoomed in) none of that is used: it is drawn as it always was.
 * The clock, the sounds and the music follow the middle of the view (todNow).
 */

const SKY = {
  on: false, mixed: false,  // moving night shows in this frame; more than one light is in view
  st: null, active: false,  // the light at the middle of the view
  segs: [], pools: 0,       // the strips in view (skyFrame), and the strongest lights among them
  dusk: false,              // a dusk or a dawn is somewhere in view
  states: new Map(), luts: new Map(), cell: 10, step: 8, // (step: strips across a change of light)
  g: null, frame: -1,
};

/** Does night move across this map, as it shows now? (Not in photo mode's slider, nor in the menu's demo.) */
function skyMoving() { return !!(typeof S !== 'undefined' && S && S.mn) && TOD.over == null && !todHeld(); }

/** The light at clock c (seconds into a day), its change in steps of 1/q: the same object for the same light. */
function skyState(c, q = 60) {
  const e = S.ecl && typeof eclDepth === 'function' ? Math.round(eclDepth() * ECLIPSE.dark * 20) / 20 : 0;
  const p = todPhase(c), f = Math.round(p.f * q) / q, a = f >= 1 ? p.b : p.a, b = f <= 0 ? p.a : p.b, k = f <= 0 || f >= 1 ? 0 : f, key = a + b + k + (e ? '|' + e : '');
  let st = SKY.states.get(key);
  if (!st) {
    st = todMix(a, b, k);
    if (e > st.lights) st = todMix('day', 'night', e); // (under the Ring's shadow: ECLIPSE)
    st.key = key;
    if (SKY.states.size > 600) SKY.states.clear();
    SKY.states.set(key, st);
  }
  return st;
}
/** The light at (x, y). */
function skyStateAt(x, y) { return skyState(mnClock(x, y)); }

/** Draw what stands at (x, y) in the light there, until the next skyAt or skyBack. */
function skyAt(x, y) { if (SKY.mixed) skySet(skyState(mnClock(x, y))); }
function skySet(st) { TOD.state = st; TOD.active = st.a !== 'day' || st.b !== 'day'; }
/** How far night has come by the clock c: fxNight there, 0..1. */
function skyNight(c) { return clamp(skyState(c).pools / 0.8, 0, 1); }
/** How strongly what glows at night glows at (x, y): fxNight or duskWake there. For lights drawn one by one. */
function skyWake(x, y) {
  const c = mnClock(x, y);
  return skyWakeAt(c, typeof DUSK_BIOMES === 'undefined' ? null : DUSK_BIOMES[renderBiomeAt(tIdx(clamp(Math.floor(x), 0, S.W - 1), clamp(Math.floor(y), 0, S.H - 1)))]);
}
/** The same by the clock c, on ground of the biome with the sunset B (DUSK_BIOMES). */
function skyWakeAt(c, B) {
  const n = skyNight(c);
  if (n >= 1 || !B || !B.wake) return n;
  const D = duskEnv(c);
  return D.dawn ? n : Math.max(n, B.wake * duskSmooth(0.25, 0.85, D.h) * Math.min(1, D.env * 1.4));
}
/** Back to the light at the middle of the view. */
function skyBack() { if (SKY.mixed) { TOD.state = SKY.st; TOD.active = SKY.active; } }

/** Once a frame (todFrame): which lights are in view, as strips along the line (each { r0, r1 (mnRaw), st, c }). */
function skyFrame() {
  SKY.on = skyMoving() && !(typeof ugOn === 'function' && ugOn()); SKY.mixed = false; SKY.dusk = false; SKY.pools = 0; SKY.segs.length = 0;
  if (!SKY.on || !S.W || !R.w) return;
  SKY.st = TOD.state; SKY.active = TOD.active;
  const a = viewToWorld(0, 0), b = viewToWorld(R.w, R.h);
  let r0 = Infinity, r1 = -Infinity;
  const x0 = clamp(a.x, -4, S.W + 4), x1 = clamp(b.x, -4, S.W + 4), y0 = clamp(a.y, -4, S.H + 4), y1 = clamp(b.y, -4, S.H + 4), ys = [y0, y1];
  if (y0 < S.H / 2 && y1 > S.H / 2) ys.push(S.H / 2);
  for (const y of ys) for (const x of [x0, x1]) { const r = mnRaw(x, y); if (r < r0) r0 = r; if (r > r1) r1 = r; }
  SKY.r0 = r0; SKY.r1 = r1;
  SKY.segs = skySegs(r0, r1, SKY.step);
  for (const g of SKY.segs) SKY.pools = Math.max(SKY.pools, g.st.pools);
  SKY.mixed = SKY.segs.length > 1;
  for (let r = r0; !SKY.dusk; r = Math.min(r1, r + 20)) { if (duskEnv(skyClock(r)).env > 0.01) SKY.dusk = true; if (r >= r1) break; }
}
/** The clock where the line needs r seconds from the map's east edge (mnRaw). */
function skyClock(r) { return dayClock(S.time + S.mn.o - r); }
/** The strips of one light between r0 and r1, each change of light cut into q. */
function skySegs(r0, r1, q) {
  const out = [], d = 1.5;
  let last = null;
  for (let r = r0; r < r1; r += d) {
    const c = skyClock(r + d / 2), st = skyState(c, q);
    if (last && last.st === st) last.r1 = r + d; else out.push(last = { r0: r, r1: r + d, st, c });
  }
  if (last) { last.r1 = r1 + 60; out[0].r0 = r0 - 60; }
  return out;
}
/** Where on the map's row y the line is that needs r seconds: x in tiles. */
function skyX(r, y) { const v = (y / S.H) * 2 - 1; return S.W + MOVING_NIGHT.bow * S.H * v * v - r / S.mn.p; }
/** Clip ctx to strip g. Returns its reach across the view, in tiles. */
function skyClip(ctx, g, ox, oy, z) {
  const n = 6, L = [], Rt = [];
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k <= n; k++) {
    const py = (R.h * k) / n, y = (py - oy) / z, xl = skyX(g.r1, y), xr = skyX(g.r0, y);
    if (xl < lo) lo = xl; if (xr > hi) hi = xr;
    L.push(ox + xl * z, py); Rt.push(ox + xr * z, py);
  }
  ctx.beginPath();
  // (nearly upright, as in the middle of the map: a plain rectangle, which clips for next to nothing)
  if (Math.abs(L[0] - L[6]) < 3 && Math.abs(L[0] - L[12]) < 3) ctx.rect(Math.round(L[6]), 0, Math.round(Rt[6]) - Math.round(L[6]), R.h);
  else { ctx.moveTo(L[0], -2); for (let k = 0; k <= n; k++) ctx.lineTo(L[k * 2], L[k * 2 + 1] + (k === n ? 2 : 0)); for (let k = n; k >= 0; k--) ctx.lineTo(Rt[k * 2], Rt[k * 2 + 1] + (k === n ? 2 : k ? 0 : -2)); ctx.closePath(); }
  ctx.clip();
  return [lo, hi];
}
/**
 * Draw fn(v0, v1) (a view's corners, in tiles) in the light of each strip in view, clipped to it; once, as ever, where there
 * is one light. `box` ({ x0, y0, x1, y1 } in tiles: skyBox), if given, is where fn draws at all: only the strips across it
 * are drawn, and where it lies in one light it is drawn once, uncut. (null: it draws nothing; its `cut`: nothing it draws
 * reaches past it, so it is clipped to it, which spares a picture of the whole map most of its cost.)
 */
function skyEach(ctx, ox, oy, z, v0, v1, fn, q, box) {
  if (!SKY.mixed) { fn(v0, v1); return; }
  if (box === null) return;
  let segs = q ? skySegs(SKY.r0, SKY.r1, q) : SKY.segs, x0 = v0.x, x1 = v1.x;
  if (box) {
    x0 = Math.max(x0, box.x0); x1 = Math.min(x1, box.x1);
    if (x1 <= x0) return;
    let r0 = Infinity, r1 = -Infinity;
    for (const y of [box.y0, box.y1, clamp(S.H / 2, box.y0, box.y1)]) { r0 = Math.min(r0, mnRaw(x1, y)); r1 = Math.max(r1, mnRaw(x0, y)); }
    segs = segs.filter((g) => g.r1 > r0 && g.r0 < r1);
  }
  ctx.save();
  if (box && box.cut) { const X = Math.floor(ox + x0 * z), Y = Math.floor(oy + box.y0 * z); ctx.beginPath(); ctx.rect(X, Y, Math.ceil(ox + x1 * z) - X, Math.ceil(oy + box.y1 * z) - Y); ctx.clip(); }
  if (box && segs.length === 1) { skySet(segs[0].st); fn({ x: x0, y: v0.y }, { x: x1, y: v1.y }); }
  else for (const g of segs) {
    ctx.save();
    const X = skyClip(ctx, g, ox, oy, z), a = Math.max(x0, X[0] - 1), b = Math.min(x1, X[1] + 1);
    if (b > a) { skySet(g.st); fn({ x: a, y: v0.y }, { x: b, y: v1.y }); }
    ctx.restore();
  }
  ctx.restore();
  skyBack();
}
/** The part of the view (v0..v1, tiles) with a tile in it that has(t) is true of, `pad` tiles more all round: skyEach's box, or null where there is none. */
function skyBox(v0, v1, pad, has) {
  const W = S.W, i0 = Math.max(0, Math.floor(v0.x) - pad), i1 = Math.min(W - 1, Math.ceil(v1.x) + pad), j0 = Math.max(0, Math.floor(v0.y) - pad), j1 = Math.min(S.H - 1, Math.ceil(v1.y) + pad);
  let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (has(j * W + i)) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; y1 = j; }
  return x1 < 0 ? null : { x0: x0 - pad, y0: y0 - pad, x1: x1 + 1 + pad, y1: y1 + 1 + pad };
}

/**
 * Draw fn(g, k, x0, x1), a picture that only adds light ('lighter'), as bright as picture P of the light (skyPictures: its
 * alpha) says at each place: k its strength, x0 and x1 (tiles) how much of the map across. Where the light is one over the
 * whole height of the view (full night, the long evening) it goes straight on the screen; where it changes, a few tiles
 * either side, it is drawn at full strength on a layer, dimmed by P, and added, only near the tiles has(t) is true of (where
 * that is given). The layer is as sharp as the screen; or, where fn draws no more than a picture of the whole map (`map`:
 * { c, px its pixels a tile, a its strength }) with fewer pixels than the screen, it has the picture's own, stretched over the
 * screen as the picture is. So it blurs nothing, and costs one pass over the view and a little for the change.
 */
function skyLit(ctx, ox, oy, z, P, fn, has, map) {
  const G = SKY.pic, d = R.dpr || 1, own = !!map && map.px < z * d, px = own ? map.px : z * d, s = px / z; // (s: the layer's pixels a css px)
  if (!SKY.mixed || !G || P.x1 < 0) return;
  const B = 64, bh = Math.ceil(R.h / B), pad = z * 0.25;
  for (const [x0, x1, i] of skyRuns(G, [P], P.x0, P.x1)) {
    const a = (x0 - ox) / z, b = (x1 - ox) / z;
    if (i >= 0) {
      const k = P.u[i] >>> 24; // (its alpha)
      if (k) { ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, R.h); ctx.clip(); fn(ctx, k / 255, a, b); ctx.restore(); }
      continue;
    }
    // The blocks of it, B css px each, with anything in them (M), and the part of the screen they cover (l, t, r, e).
    const bw = Math.ceil((x1 - x0) / B), M = new Uint8Array(bw * bh);
    let l = x1, t = R.h, r = x0, e = 0;
    if (has) {
      const i0 = Math.max(0, Math.floor(a) - 1), i1 = Math.min(S.W - 1, Math.floor(b) + 1), j0 = Math.max(0, Math.floor(-oy / z) - 1), j1 = Math.min(S.H - 1, Math.floor((R.h - oy) / z) + 1);
      for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) if (has(j * S.W + q)) markBlocks(M, bw, bh, B, ox + q * z - x0, oy + j * z, ox + (q + 1) * z - x0, oy + (j + 1) * z, pad);
    } else M.fill(1);
    for (let j = 0; j < bh; j++) for (let q = 0; q < bw; q++) if (M[j * bw + q]) { l = Math.min(l, x0 + q * B); r = Math.max(r, x0 + (q + 1) * B); t = Math.min(t, j * B); e = Math.max(e, (j + 1) * B); }
    if (r <= l) continue;
    r = Math.min(r, x1); e = Math.min(e, R.h);
    // (the layer's corner and size, in its own pixels: whole ones of the picture, and two more all round for the smoothing)
    const X = own ? Math.floor(((l - ox) / z) * px) - 2 : Math.floor(l * d), Y = own ? Math.floor(((t - oy) / z) * px) - 2 : Math.floor(t * d);
    const w = own ? Math.ceil(((r - ox) / z) * px) + 2 - X : Math.ceil(r * d) - X, h = own ? Math.ceil(((e - oy) / z) * px) + 2 - Y : Math.ceil(e * d) - Y;
    const lx = (own ? -ox * s : 0) - X, ly = (own ? -oy * s : 0) - Y; // (where the screen's corner is on it)
    let K = SKY.glow;
    if (!K) { const c = document.createElement('canvas'); c.width = c.height = 0; K = SKY.glow = { c, x: c.getContext('2d') }; }
    if (K.c.width < w || K.c.height < h) { K.c.width = Math.max(K.c.width, Math.ceil(w / 128) * 128); K.c.height = Math.max(K.c.height, Math.ceil(h / 64) * 64); }
    const g = K.x, q = G.q;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.clearRect(0, 0, w, h);
    if (own) { // (its own pixels as they are; those past the map's edge stay clear)
      const u = Math.max(0, X), v = Math.max(0, Y), W = Math.min(map.c.width, X + w) - u, H = Math.min(map.c.height, Y + h) - v;
      g.imageSmoothingEnabled = false;
      if (W > 0 && H > 0) g.drawImage(map.c, u, v, W, H, u - X, v - Y, W, H);
    }
    g.setTransform(s, 0, 0, s, lx, ly);
    if (!own) { g.save(); fn(g, 1, a, b); g.restore(); }
    g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.globalCompositeOperation = 'destination-in';
    g.drawImage(P.c, 0.5, 0.5, G.cols - 1, G.rows - 1, -q / 2, -q / 2, (G.cols - 1) * q, (G.rows - 1) * q); // (cell (i, j)'s middle is at ((i - 0.5) q, (j - 0.5) q))
    g.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = own ? map.a : 1; ctx.imageSmoothingEnabled = own;
    ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, R.h); ctx.clip();
    blitMarked(ctx, () => ctx.drawImage(K.c, 0, 0, w, h, -lx / s, -ly / s, w / s, h / s), M, bw, bh, (i0, j0, i1, j1) => [x0 + i0 * B, j0 * B, Math.min(x1, x0 + i1 * B), Math.min(R.h, j1 * B)]);
    ctx.restore();
  }
}
/** The glow of the ground (R.glowMap) where several lights are in view: as strong as the night is there, or as the ground wakes before it (skyWakeAt: the Bloom). */
function skyGlowMap(ctx, ox, oy, z) {
  const M = R.glowMap;
  if (M && SKY.pic) skyLit(ctx, ox, oy, z, SKY.pic.glow, (g, k, a, b) => drawBiomeGlow(g, ox, oy, z, k, a, b), M.occ && ((t) => M.occ[t]), { c: plantGlowSharp(z) ? M.g : M.c, px: GLOW_PX, a: 0.8 + 0.2 * Math.sin(S.time * 0.9) });
}
/** Dim what is drawn on g (a layer over the view, w x h, k of its size) by how dark each place is. */
function skyDim(g, w, h, k) {
  const G = SKY.pic;
  if (!G || G.lit.x1 < 0) return;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.globalCompositeOperation = 'destination-in';
  g.drawImage(G.lit.c, 1, 1, w / k / G.q, h / k / G.q, 0, 0, w, h);
  g.restore();
}

/* ------------------------------------------------------------------ the ground */

const SKY_LUT = 720; // (a colour for every second of the day)
/** The colours of the ground by the clock in biome b: times (0..255), plus (0..255), soft light (0..255, 127.5 changes nothing; `much`, the most it is off it), and how far night has come and how strongly the ground glows (0..1). */
function skyLut(b) {
  const e = S.ecl && typeof eclDepth === 'function' ? Math.round(eclDepth() * ECLIPSE.dark * 20) : 0, key = b + '|' + e;
  let L = SKY.luts.get(key);
  if (L) return L;
  const n = SKY_LUT, B = DUSK_BIOMES[b] || DUSK_BIOMES.desert, airless = !!B.terminator;
  L = { mul: new Float32Array(n * 3), add: new Float32Array(n * 3), soft: new Float32Array(n * 3).fill(127.5), much: new Float32Array(n), night: new Float32Array(n), glow: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const c = ((i + 0.5) * TOD_LEN) / n, st = skyState(c), D = duskEnv(c);
    let m = st.mul, a = st.add;
    if (airless) { // (Argos: no air to redden the light; full day up to a sharp line)
      const k = duskSmooth(478, 494, c) * (1 - duskSmooth(700, 716, c)), N = TOD_TIMES.night;
      m = [0, 1, 2].map((q) => 1 + (N.mul[q] - 1) * k); a = N.add.map((v) => v * k);
    }
    for (let q = 0; q < 3; q++) { L.mul[i * 3 + q] = clamp(m[q], 0, 1) * 255; L.add[i * 3 + q] = clamp(a[q], 0, 1) * 255; }
    L.night[i] = st.pools / TOD_TIMES.night.pools; L.glow[i] = skyWakeAt(c, B);
    if (airless || D.env < 0.004) continue;
    // The low sun's colours: the light itself while it is golden, the sky's as it reddens, the long shade as it goes.
    const P = duskStops(D.dawn ? B.dawn || DUSK_DAWN : B.dusk, D.h), late = D.dawn ? 1 - D.h : D.h;
    const warm = duskMixRgb(duskDeep(P.sun).map((v) => Math.min(255, v * 1.12)), duskDeep(P.tint), 0.3 + 0.4 * late), s = duskMixRgb(warm, P.shade, 0.75 * duskSmooth(0.62, 1, late));
    const k = Math.min(1, D.env * (D.dawn ? 1.15 : 0.9) * (B.k || 1));
    for (let q = 0; q < 3; q++) { const v = (s[q] - 127.5) * k; L.soft[i * 3 + q] = 127.5 + v; L.much[i] = Math.max(L.much[i], Math.abs(v)); }
  }
  if (SKY.luts.size > 40) SKY.luts.clear();
  SKY.luts.set(key, L);
  return L;
}
/** Does the map have more than one biome (its dusk is then each place's own)? */
function skyBiomes() { return !!R.world || !!R.secondRegion || !!(S.regions && S.regions.length > 1) || !!S.bioT; }

const SKY_PICS = ['mul', 'add', 'soft', 'lit', 'glow'];
/**
 * The small pictures of the light over the view, made once a frame: { cols, rows, q (px a cell), and each picture: { c its
 * canvas, d its pixels, u the same as whole numbers, x0, x1 its columns with anything to draw } }: `mul` and `add` the
 * grade of the ground, `soft` the low sun's colours (x2, x3: the columns where they are strong), and as alpha `lit`, how far night has
 * come, and `glow`, how strongly the ground glows (skyWakeAt). k: the clock of each cell (SKY_LUT).
 */
function skyPictures(ox, oy, z, sky) {
  const q = clamp(z * 0.5, SKY.cell, 20), cols = Math.ceil(R.w / q) + 2, rows = Math.ceil(R.h / q) + 2;
  let G = SKY.g;
  if (!G || G.cols !== cols || G.rows !== rows) {
    if (G) for (const k of SKY_PICS) G[k].c.width = 0;
    G = SKY.g = { cols, rows, k: new Int16Array(cols * rows) };
    for (const k of SKY_PICS) { const c = document.createElement('canvas'); c.width = cols; c.height = rows; const x = c.getContext('2d'), d = x.createImageData(cols, rows); d.data.fill(255); G[k] = { c, x, d, u: new Uint32Array(d.data.buffer) }; }
  }
  G.q = q;
  const M = G.mul.d.data, A = G.add.d.data, D = G.soft.d.data, N = G.lit.d.data, H = G.glow.d.data, many = skyBiomes(), main = skyLut(R.biome || 'desert'), p = S.mn.p, bow = MOVING_NIGHT.bow * S.H;
  let x0 = cols, x1 = -1, d0 = cols, d1 = -1, e0 = cols, e1 = -1, n0 = cols, n1 = -1, h0 = cols, h1 = -1;
  for (let j = 0; j < rows; j++) {
    const wy = ((j - 0.5) * q - oy) / z, v = (wy / S.H) * 2 - 1, base = S.time + S.mn.o - (S.W + bow * v * v) * p, tj = Math.floor(wy);
    for (let i = 0; i < cols; i++) {
      const wx = ((i - 0.5) * q - ox) / z, c = dayClock(base + wx * p), k = Math.min(SKY_LUT - 1, Math.floor((c * SKY_LUT) / TOD_LEN)), o = (j * cols + i) * 4;
      let L = main;
      if (many) { const ti = Math.floor(wx); if (ti >= 0 && tj >= 0 && ti < S.W && tj < S.H) L = skyLut(renderBiomeAt(tj * S.W + ti)); }
      G.k[j * cols + i] = k;
      const n = L.night[k], s = sky ? sky.a * n : 0, r = 1 - s, g = L.glow[k];
      N[o + 3] = n * 255; if (n > 0.01) { if (i < n0) n0 = i; if (i > n1) n1 = i; }
      H[o + 3] = g * 255; if (g > 0.01) { if (i < h0) h0 = i; if (i > h1) h1 = i; }
      M[o] = L.mul[k * 3] * r; M[o + 1] = L.mul[k * 3 + 1] * r; M[o + 2] = L.mul[k * 3 + 2] * r;
      if (sky) { A[o] = L.add[k * 3] * r + sky.rgb[0] * 255 * s; A[o + 1] = L.add[k * 3 + 1] * r + sky.rgb[1] * 255 * s; A[o + 2] = L.add[k * 3 + 2] * r + sky.rgb[2] * 255 * s; }
      else { A[o] = L.add[k * 3]; A[o + 1] = L.add[k * 3 + 1]; A[o + 2] = L.add[k * 3 + 2]; }
      if (M[o] + M[o + 1] + M[o + 2] < 762 || A[o + 2] > 0) { if (i < x0) x0 = i; if (i > x1) x1 = i; }
      D[o] = L.soft[k * 3]; D[o + 1] = L.soft[k * 3 + 1]; D[o + 2] = L.soft[k * 3 + 2];
      if (L.much[k] > 1.5) { if (i < d0) d0 = i; if (i > d1) d1 = i; if (L.much[k] > 4) { if (i < e0) e0 = i; if (i > e1) e1 = i; } }
    }
  }
  const put = (P, a, b) => { P.x0 = a; P.x1 = b; if (b >= 0) P.x.putImageData(P.d, 0, 0); };
  put(G.mul, x0, x1); put(G.add, x0, x1); put(G.soft, d0, d1); put(G.lit, n0, n1); put(G.glow, h0, h1);
  G.soft.x2 = e0; G.soft.x3 = e1;
  return G;
}
/**
 * Pictures Ps of G between their columns a and b (and the one either side) as runs across the screen, [x0, x1, i] in css px on whole pixels of
 * the screen: i is a column with the run's one colour, where it is the same from top to bottom and side to side, or -1 where it changes.
 */
function skyRuns(G, Ps, a, b) {
  const w = G.cols, h = G.rows, d = R.dpr || 1, out = [];
  a = Math.max(0, a - 1); b = Math.min(w - 1, b + 1);
  const flat = (i) => { for (const P of Ps) for (let o = i + w, v = P.u[i]; o < w * h; o += w) if (P.u[o] !== v) return false; return true; };
  const like = (i, k) => { for (const P of Ps) if (P.u[i] !== P.u[k]) return false; return true; };
  const px = (i) => Math.round(clamp((i - 0.5) * G.q, 0, R.w) * d) / d; // (a cell's middle)
  // (a flat run from the middle of its first column to the middle of its last; under three cells it is not worth its own)
  let from = a;
  for (let i = a; i < b;) {
    let e = i;
    if (flat(i)) while (e < b && like(i, e + 1) && flat(e + 1)) e++;
    if (e - i >= 3) { if (px(i) > px(from)) out.push([px(from), px(i), -1]); if (px(e) > px(i)) out.push([px(i), px(e), i]); from = e; }
    i = Math.max(e, i + 1);
  }
  if (px(b) > px(from)) out.push([px(from), px(b), -1]);
  return out;
}
/** Lay picture P (of G) over the screen from x0 to x1 (css px), in ctx's blend. (Cell (i, j)'s middle is at ((i - 0.5) q, (j - 0.5) q).) */
function skyLay(ctx, G, P, x0, x1) {
  const q = G.q;
  if (x1 > x0) ctx.drawImage(P.c, x0 / q + 1, 1, (x1 - x0) / q, R.h / q, x0, 0, x1 - x0, R.h);
}
/** The same between its columns a and b. */
function skyLayCols(ctx, G, P, a, b) { skyLay(ctx, G, P, clamp((a - 1.5) * G.q, 0, R.w), clamp((b + 0.5) * G.q, 0, R.w)); }
/** Grade the ground drawn so far, each place for its own time of day (in todGradeGround's place). */
function skyGround(ctx, ox, oy, z) {
  let sky = null;
  if (SKY.pools > 0.01) { // (the night sky's light, at full night: natSkyFlat reads the light in view)
    skySet(skyState(600)); sky = typeof natSkyFlat === 'function' ? natSkyFlat(ox, oy, z) : null; skyBack2();
  }
  const G = SKY.pic = skyPictures(ox, oy, z, sky), M = G.mul, A = G.add;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  // (where the light is one over the whole height of the view, full night or the long evening, as plain colours: a third of the cost)
  if (M.x1 >= 0) for (const [x0, x1, i] of skyRuns(G, [M, A], M.x0, M.x1)) {
    const flat = i >= 0, rgb = (P) => `rgb(${P.d.data[i * 4]},${P.d.data[i * 4 + 1]},${P.d.data[i * 4 + 2]})`;
    ctx.globalCompositeOperation = 'multiply';
    if (flat) { ctx.fillStyle = rgb(M); ctx.fillRect(x0, 0, x1 - x0, R.h); } else skyLay(ctx, G, M, x0, x1);
    if (flat && !(A.u[i] & 0xffffff)) continue;
    ctx.globalCompositeOperation = 'lighter';
    if (flat) { ctx.fillStyle = rgb(A); ctx.fillRect(x0, 0, x1 - x0, R.h); } else skyLay(ctx, G, A, x0, x1);
  }
  if (G.soft.x1 >= 0) { ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.5 + 0.5 * duskSmooth(10, 28, z); skyLayCols(ctx, G, G.soft, G.soft.x0, G.soft.x1); }
  ctx.restore();
}
function skyBack2() { TOD.state = SKY.st; TOD.active = SKY.active; }
/** The low sun's colours over what stands on the ground too, fainter (in duskSky's place). */
function skyOver(ctx, z) {
  const G = SKY.pic;
  if (!G || G.soft.x3 < 0) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.34 * (1 - 0.55 * duskSmooth(36, 80, z));
  skyLayCols(ctx, G, G.soft, G.soft.x2, G.soft.x3);
  ctx.restore();
}

/* ------------------------------------------------------------------ the minimap */

/** The night on the minimap: a readable shade with a clear edge, warm where the sun is setting, made twice a second. */
function skyMinimap(ctx, w, h) {
  if (!skyMoving()) return;
  const n = 96, m = Math.max(24, Math.round((n * S.H) / S.W));
  let K = SKY.mini;
  if (!K || K.of !== S || K.o !== S.mn.o || K.c.height !== m || Math.abs(S.time - K.at) > 0.5) {
    if (!K || K.c.height !== m) { const c = document.createElement('canvas'); c.width = n; c.height = m; K = SKY.mini = { c, x: c.getContext('2d') }; K.d = K.x.createImageData(n, m); }
    K.of = S; K.o = S.mn.o; K.at = S.time;
    const d = K.d.data;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const c = mnClock(((i + 0.5) * S.W) / n, ((j + 0.5) * S.H) / m), o = (j * n + i) * 4;
      const dark = duskSmooth(NIGHT_FROM - 7, NIGHT_FROM + 7, c) * (1 - duskSmooth(NIGHT_TO - 7, NIGHT_TO + 7, c)), warm = c < NIGHT_FROM + 7 ? duskSmooth(385, NIGHT_FROM - 8, c) * (1 - dark) : c > NIGHT_TO ? (1 - dark) * (1 - duskSmooth(NIGHT_TO + 4, TOD_LEN, c)) * 0.7 : 0;
      const a = dark * 0.6 + warm * 0.34, q = a > 0 ? (dark * 0.6) / a : 0;
      d[o] = 8 * q + 255 * (1 - q); d[o + 1] = 14 * q + 128 * (1 - q); d[o + 2] = 40 * q + 60 * (1 - q); d[o + 3] = a * 255;
    }
    K.x.putImageData(K.d, 0, 0);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(K.c, 0, 0, w, h);
  // the edges: a thin line where night begins, a cooler one where it ends
  const sx = w / S.W, sy = h / S.H;
  for (const [at, col] of [[NIGHT_FROM, 'rgba(255,190,120,0.85)'], [NIGHT_TO, 'rgba(190,210,255,0.6)']]) {
    ctx.strokeStyle = col; ctx.lineWidth = 1;
    for (let r = dayClock(S.time + S.mn.o - at) - TOD_LEN; r < mnRaw(0, 0) + 1; r += TOD_LEN) {
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) { const y = (S.H * k) / 12, x = skyX(r, y); if (k) ctx.lineTo(x * sx, y * sy); else ctx.moveTo(x * sx, y * sy); }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ the wildlife */

/** The light at (x, y) for the animals there (FAUNA.L: who is about). */
function skyFaunaL(x, y) { if (SKY.mixed) FAUNA.L = skyStateAt(x, y).lights; }
/** Draw the animals at (x, y) in the light there, its changes in quarters (each light keeps its own shaded frames). */
function skyFauna(x, y) {
  if (!SKY.mixed) return;
  const st = skyState(mnClock(x, y), 4), F = FAUNA;
  if (SKY.fauna === st) return;
  if (!SKY.fauna) SKY.faunaWas = { shade: F.shade, key: F.sprKey };
  SKY.fauna = st; skySet(st);
  F.shade = st.shade || (st.shade = new Map()); F.sprKey = 'm' + st.key;
}
function skyFaunaBack() { if (SKY.fauna) { FAUNA.shade = SKY.faunaWas.shade; FAUNA.sprKey = SKY.faunaWas.key; SKY.fauna = null; skyBack(); } }
/** Strip A's shaded frames for the light set by skyFauna. */
function skyFaunaCells(A) {
  const M = A.gradedM || (A.gradedM = new Map()), k = FAUNA.sprKey;
  let c = M.get(k);
  if (!c) { if (M.size > 7) M.clear(); M.set(k, c = []); }
  return c;
}

/* ------------------------------------------------------------------ local storms */

/*
 * A storm is a wide bank of cloud seen from above: a disc of the game's own soft noise wound into a spiral, made once for
 * each kind and light (SKY.disc), turned slowly, over a soft shadow. From far off it is that; up close it thins out so the
 * robots in it can be seen, its rim stays, and inside it the weather of js/weather.js blows (the sandstorm's and the
 * blizzard's own drawing; rain, whitecaps and spray at sea), drawn at half size on a canvas of its own and cut to the
 * storm's soft edge. In the minute before one, its ground is ringed and the bank gathers over it.
 */
const STORM_LOOK = {
  dust: { dark: [98, 54, 26], light: [236, 186, 122], line: '#ffc46b' },
  sea: { dark: [26, 36, 50], light: [168, 184, 198], line: '#7fd0ff' },
  blizzard: { dark: [132, 150, 180], light: [252, 254, 255], line: '#e6f4ff' },
};

/** The cloud disc of storm kind k in the light st (its colours in eighths), or its rim alone. */
function stormDisc(k, st, rim) {
  const key = k + (rim ? 'r' : 'd') + (st.mul ? st.mul.map((v) => Math.round(v * 8)).join() : '');
  const M = SKY.disc || (SKY.disc = new Map());
  if (M.has(key)) return M.get(key);
  if (M.size > 14) M.clear();
  const N = 512, T = scarNoise(), L = STORM_LOOK[k], c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, mul = st.mul || [1, 1, 1], sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const add = st.add || [0, 0, 0], twist = k === 'sea' ? 3.4 : k === 'blizzard' ? 2.4 : 1.7;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x + 0.5) / (N / 2) - 1, dy = (y + 0.5) / (N / 2) - 1, q = Math.sqrt(dx * dx + dy * dy);
    if (q >= 1) continue;
    const a = Math.atan2(dy, dx) + (1 - q) * twist, u = Math.cos(a) * q, w = Math.sin(a) * q;
    const f = (p, r) => scarNz(T, p * 74 + 300, r * 74 + 300) * 0.5 + scarNz(T, p * 170 + 77, r * 170 + 191) * 0.3 + scarNz(T, p * 390 + 11, r * 390 + 53) * 0.2;
    const n = f(u, w), edge = 1 - sm(0.6 + n * 0.3, 0.72 + n * 0.32, q), v = sm(0.34, 0.66, n), o = (y * N + x) * 4;
    // (lit from the upper left, so the billows have a body: the noise a little toward the light, on the screen)
    const e = 0.035, a2 = Math.atan2(dy - e, dx - e) + (1 - Math.hypot(dx - e, dy - e)) * twist, q2 = Math.hypot(dx - e, dy - e);
    const lit = clamp(0.5 + (n - f(Math.cos(a2) * q2, Math.sin(a2) * q2)) * 4.5, 0, 1), s = clamp(v * 0.45 + lit * 0.55, 0, 1);
    for (let h = 0; h < 3; h++) d[o + h] = clamp((L.dark[h] + (L.light[h] - L.dark[h]) * s) * mul[h] + add[h] * 255, 0, 255);
    d[o + 3] = 255 * edge * (0.62 + 0.38 * v) * (rim ? sm(0.42, 0.78, q) : 1);
  }
  g.putImageData(img, 0, 0);
  M.set(key, c);
  return c;
}
/** How strong storm e blows now (0..1), and how far it has gathered in the minute before it (0..1). */
function stormBlow(e) { return clamp(Math.min((S.time - e.t0) / LSTORM.form, (e.t1 - S.time) / LSTORM.fade), 0, 1); }
function stormBrew(e) { return clamp((S.time - (e.t0 - LSTORM.warn)) / LSTORM.warn, 0, 1); }
/** Is the storm shown inside with its weather at zoom z (closer than this), 0..1? */
function stormNearness(z) { return clamp((z - 12) / 14, 0, 1); }

/** Every local storm in view, over the ground, buildings and aircraft (render.js, with the weather). */
function drawStorms(ctx, ox, oy, z) {
  if (!S.ls || !S.ls.list.length) return;
  for (const e of S.ls.list) {
    if (S.time >= e.t1) continue;
    const c = stormSpot(e), full = S.time < e.t0 ? 0 : stormBlow(e), brew = S.time < e.t0 ? stormBrew(e) : 1, L = STORM_LOOK[e.k];
    const X = ox + c.x * z, Y = oy + c.y * z, Rr = c.r * z * 1.16;
    if (X + Rr * 1.3 < 0 || X - Rr * 1.3 > R.w || Y + Rr * 1.3 < 0 || Y - Rr * 1.3 > R.h) continue;
    const st = S.mn && skyMoving() ? skyStateAt(c.x, c.y) : TOD.active && TOD.state ? TOD.state : {}, near = stormNearness(z), a = full > 0 ? 0.35 + 0.65 * full : 0.42 * brew * brew;
    ctx.save();
    // its shadow
    const sh = ctx.createRadialGradient(X, Y + z * 0.8, Rr * 0.3, X, Y + z * 0.8, Rr * 1.05);
    sh.addColorStop(0, `rgba(12,14,22,${0.3 * a})`); sh.addColorStop(0.78, `rgba(12,14,22,${0.34 * a})`); sh.addColorStop(1, 'rgba(12,14,22,0)');
    ctx.fillStyle = sh; ctx.fillRect(X - Rr * 1.1, Y - Rr * 1.1, Rr * 2.2, Rr * 2.2 + z);
    if (near > 0 && full > 0) stormInside(ctx, e, X, Y, Rr, ox, oy, z, 0.85 * near * full, st);
    // the bank: two discs turning against the ground, and the rim, higher up
    const t = R.time, turn = (e.id % 2 ? 1 : -1) * (e.k === 'dust' ? 0.02 : 0.045);
    const disc = (img, rad, spin, up, al) => { if (al < 0.01) return; ctx.save(); ctx.globalAlpha = Math.min(1, al); ctx.translate(X, Y - up); ctx.rotate(spin + e.id); ctx.drawImage(img, -rad, -rad, rad * 2, rad * 2); ctx.restore(); };
    disc(stormDisc(e.k, st), Rr, t * turn, 0, a * (e.k === 'dust' ? 0.72 : 0.7) * (1 - 0.8 * near));
    disc(stormDisc(e.k, st, true), Rr * 1.03, t * turn * 1.7 + 2, z * 0.5, a * (0.5 + 0.3 * near));
    if (near < 1) disc(stormDisc(e.k, st), Rr * 0.72, t * turn * 2.3 + 4, z * 0.8, a * 0.32 * (1 - near));
    // lightning in a sea storm: the same flashes the thunder follows (js/audio.js)
    if (e.k === 'sea' && full > 0.2) {
      const bolt = Math.floor(S.time / 5), since = S.time - bolt * 5 - hash2(S.seed | 0, bolt, 81) * 5;
      if (hash2(bolt, 3, 83) < 0.4 && since > 0 && since < 0.4) {
        const on = since < 0.07 || (since > 0.15 && since < 0.21) ? 1 : 0.25, lx = X + (hash2(bolt, 5, 85) - 0.5) * Rr, ly = Y + (hash2(bolt, 7, 87) - 0.5) * Rr;
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, Rr * 0.7);
        g.addColorStop(0, `rgba(235,242,255,${0.6 * full * on})`); g.addColorStop(1, 'rgba(210,225,255,0)');
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(X - Rr, Y - Rr, Rr * 2, Rr * 2); ctx.globalCompositeOperation = 'source-over';
      }
    }
    // the minute before: its ground ringed, and how long
    if (!full && !R.clean) {
      const pulse = 0.55 + 0.25 * Math.sin(R.time * 3);
      ctx.strokeStyle = L.line; ctx.globalAlpha = pulse; ctx.lineWidth = Math.max(1.5, z * 0.06); ctx.setLineDash([Math.max(6, z * 0.5), Math.max(5, z * 0.35)]); ctx.lineDashOffset = -R.time * 8;
      ctx.beginPath(); ctx.arc(X, Y, c.r * z, 0, Math.PI * 2);
      ctx.save(); ctx.strokeStyle = 'rgba(16,14,20,0.6)'; ctx.lineWidth += 2.5; ctx.stroke(); ctx.restore(); // (dark under it, to stand out on pale ground)
      ctx.stroke(); ctx.setLineDash([]);
      const left = Math.max(0, Math.ceil(e.t0 - S.time)), txt = `${STORM_NAMES[e.k][0].toUpperCase()}${STORM_NAMES[e.k].slice(1)} in ${left}s`;
      ctx.globalAlpha = 1; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(txt).width + 18, ty = clamp(Y - c.r * z, 150, Math.max(150, Math.min(R.h - 110, Y + c.r * z)));
      ctx.fillStyle = 'rgba(10,16,24,0.82)'; ctx.fillRect(X - w / 2, ty - 12, w, 24);
      ctx.strokeStyle = L.line; ctx.lineWidth = 1; ctx.strokeRect(X - w / 2 + 0.5, ty - 11.5, w - 1, 23);
      ctx.fillStyle = L.line; ctx.fillText(txt, X, ty + 1);
    }
    ctx.restore();
  }
}

/** The weather inside storm e, where it lies on the screen: drawn at half size, cut to its soft edge, laid over. */
function stormInside(ctx, e, X, Y, Rr, ox, oy, z, k, st) {
  let K = SKY.in;
  const w = Math.ceil(R.w / 2), h = Math.ceil(R.h / 2);
  if (!K) { const c = document.createElement('canvas'); K = SKY.in = { c, x: c.getContext('2d') }; }
  if (K.c.width !== w || K.c.height !== h) { K.c.width = w; K.c.height = h; }
  const g = K.x, x0 = Math.max(0, X - Rr), y0 = Math.max(0, Y - Rr), x1 = Math.min(R.w, X + Rr), y1 = Math.min(R.h, Y + Rr);
  if (x1 - x0 < 4 || y1 - y0 < 4) return;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
  g.save();
  g.setTransform(0.5, 0, 0, 0.5, 0, 0);
  g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  const night = (st.lights || 0) > 0.4, W = { k, dir: e.vx < 0 ? -1 : 1, front: 1 }, camX = R.cam.x * z, camY = R.cam.y * z;
  if (e.k === 'dust') wxStorm(g, W, night ? { haze: '70,48,32', edge: '58,40,26', cloud: '104,74,50', streak: '150,112,80', a: 0.4, n: 160, dot: 1.4, drop: 30 }
    : { haze: '184,132,74', edge: '160,110,60', cloud: '204,156,100', streak: '242,210,156', a: 0.3, n: 160, dot: 1.4, drop: 30 }, camX, camY);
  else if (e.k === 'blizzard') wxStorm(g, W, night ? { haze: '120,136,160', edge: '96,110,136', cloud: '170,184,206', streak: '220,232,250', a: 0.32, n: 260, dot: 2, drop: 160 }
    : { haze: '226,234,246', edge: '236,242,252', cloud: '246,250,255', streak: '255,255,255', a: 0.26, n: 260, dot: 2, drop: 160 }, camX, camY);
  else stormSea(g, W, night, camX, camY, ox, oy, z, x0, y0, x1, y1);
  g.restore();
  g.setTransform(0.5, 0, 0, 0.5, 0, 0); g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(X, Y, Rr * 0.5, X, Y, Rr * 0.96);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.55, 'rgba(0,0,0,0.85)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, R.w, R.h);
  g.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(K.c, x0 / 2, y0 / 2, (x1 - x0) / 2, (y1 - y0) / 2, x0, y0, x1 - x0, y1 - y0);
}

/** A sea storm: a dark overcast, whitecaps running before the wind with spray torn off them, and driving rain. */
function stormSea(g, W, night, camX, camY, ox, oy, z, x0, y0, x1, y1) {
  const k = W.k, dir = W.dir, t = R.time, cw = R.w, ch = R.h;
  g.fillStyle = `rgba(16,28,42,${0.42 * k})`; g.fillRect(0, 0, cw, ch);
  // rough water: crests of foam, each rising, running before the wind and breaking (only on water)
  const i0 = Math.max(0, Math.floor((x0 - ox) / z)), i1 = Math.min(S.W - 1, Math.floor((x1 - ox) / z)), j0 = Math.max(0, Math.floor((y0 - oy) / z)), j1 = Math.min(S.H - 1, Math.floor((y1 - oy) / z));
  g.lineCap = 'round';
  for (const q of [0, 1]) {
    g.strokeStyle = night ? `rgba(150,176,200,${(q ? 0.55 : 0.3) * k})` : `rgba(238,248,255,${(q ? 0.8 : 0.42) * k})`; g.lineWidth = Math.max(1.2, z * (q ? 0.055 : 0.1));
    g.beginPath();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (S.terrain[j * S.W + i] !== T_WATER) continue;
      const h1 = hash2(i, j, 11 + q * 40), per = 1.7 + h1 * 1.6, ph = ((t + h1 * 9) % per) / per, cyc = Math.floor((t + h1 * 9) / per), h2 = hash2(i * 3 + cyc, j, 12 + q);
      if (h2 > 0.62) continue;
      const s = Math.sin(ph * Math.PI), len = z * (0.16 + 0.34 * h1) * s, x = ox + (i + 0.2 + h2 * 0.8 + (ph - 0.5) * 0.7 * dir) * z, y = oy + (j + 0.15 + hash2(j, cyc + i, 13) * 0.7) * z;
      if (len < 1.5) continue;
      g.moveTo(x - len, y + len * 0.28); g.quadraticCurveTo(x + dir * len * 0.3, y - len * 0.42, x + len, y + len * 0.2);
    }
    g.stroke();
  }
  // spray and mist torn along, then the rain in two depths
  wxLayer(g, wxTex(night ? '112,124,140' : '206,218,228', 0.45, 0.88), 5, 1.8, -camX + t * 170 * dir, -camY + Math.sin(t * 0.3) * 20, 0.4 * k);
  if (!wxLean()) wxLayer(g, wxTex(night ? '150,166,188' : '232,242,250', 0.58, 0.92, true), 8, 1.1, -camX + t * 380 * dir + 31, -camY + t * 60 + 77, 0.34 * k);
  for (const [N, par, len, lw, al, fall] of [[wxCount(260), 1, 22, 1.3, 0.45, 1000], [wxCount(50), 1.5, 44, 2.2, 0.4, 1500]]) {
    g.strokeStyle = `rgba(${night ? '170,190,215' : '222,234,250'},${al * k})`; g.lineWidth = lw; g.beginPath();
    for (let n = 0; n < N; n++) {
      const h1 = hash2(n, 17, 41), h2 = hash2(n, 19, 43), f = fall * (0.8 + 0.4 * h2), l = len * (0.75 + 0.5 * h1);
      const x = wxWrap(h1 * cw + t * f * 0.55 * dir - camX * par, cw, 60), y = wxWrap(h2 * ch + t * f - camY * par, ch, 60);
      g.moveTo(x, y); g.lineTo(x - dir * l * 0.55, y - l);
    }
    g.stroke();
  }
}

/** Storms on the minimap (w x h): the bank itself, and in the minute before it a ring where it will form. */
function stormsMinimap(ctx, w, h) {
  if (!S.ls) return;
  const sx = w / S.W, sy = h / S.H;
  for (const e of S.ls.list) {
    if (S.time >= e.t1) continue;
    const c = stormSpot(e), L = STORM_LOOK[e.k], on = S.time >= e.t0, X = c.x * sx, Y = c.y * sy;
    ctx.save();
    if (on) { ctx.globalAlpha = 0.35 + 0.55 * stormBlow(e); ctx.translate(X, Y); ctx.rotate(R.time * 0.2 * (e.id % 2 ? 1 : -1)); ctx.drawImage(stormDisc(e.k, {}), -c.r * sx * 1.15, -c.r * sy * 1.15, c.r * sx * 2.3, c.r * sy * 2.3); ctx.rotate(-R.time * 0.2 * (e.id % 2 ? 1 : -1)); ctx.translate(-X, -Y); }
    ctx.globalAlpha = on ? 0.9 : 0.5 + 0.45 * Math.sin(R.time * 4);
    ctx.strokeStyle = L.line; ctx.lineWidth = 1.2; if (!on) ctx.setLineDash([3, 2]);
    ctx.beginPath(); ctx.ellipse(X, Y, c.r * sx, c.r * sy, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

/** The storm heard at the middle of the view: { kind, k } in js/weather.js's kinds, fainter the farther off it blows, or null. */
function stormSound() {
  if (!S.ls) return null;
  let best = null;
  for (const e of S.ls.list) {
    if (S.time < e.t0 - 12 || S.time >= e.t1) continue;
    const c = stormSpot(e), d = dist(c.x, c.y, R.cam.x, R.cam.y) - c.r * 0.8, far = clamp(1 - d / 22, 0, 1), k = far * far * (S.time < e.t0 ? 0.25 * (1 - (e.t0 - S.time) / 12) : 0.25 + 0.75 * stormBlow(e));
    if (k > 0.01 && (!best || k > best.k)) best = { kind: { dust: 'sand', sea: 'rain', blizzard: 'snow' }[e.k], k, local: true };
  }
  return best;
}
/** How hard a local storm blows at the middle of the view (js/wildlife.js: the birds keep down), 0..1. */
function stormHush() { const s = S.ls ? stormSound() : null; return s && s.k > 0.4 ? s.k : 0; }

/* ------------------------------------------------------------------ the countdown under the clock and the card at the top */

function skyMmss(t) { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
/** With Moving night, the clock's second line: when night reaches your base, or ends there ({ html, title }), or null. */
function nightLine() {
  const L = S && S.mn && skyMoving() && !(typeof watching === 'function' && watching()) && S.players[ME] ? getE(S.players[ME].lander) : null;
  if (!L || L.dead) return null;
  const c = mnClock(L.x + 0.5, L.y + 0.5), dark = c >= NIGHT_FROM && c < NIGHT_TO, left = dark ? NIGHT_TO - c : mnUntil(L.x + 0.5, L.y + 0.5), soon = !dark && left <= 60;
  return {
    html: `<small class="ck-l ck-night${dark ? ' dark' : soon ? ' soon' : ''}">${dark ? 'Dawn in' : 'Night in'} ${skyMmss(left)}</small>`,
    title: dark ? 'It is night at your Command Base. Guns reach a tile less into the dark, unless a building at work lights the ground there; the Murmur come up only where it is dark.' : 'Night comes in from the east and crosses the planet to the west. This is when it reaches your Command Base.',
  };
}

/** The storms' card at the top: what is coming or blowing, where from your base, how long, and Go. */
function updateStormCard() {
  const el = $('storm-card');
  if (!el) return;
  if (S && S.reef) { coralCard(el); return; } // (The Sunlit Reef's tide clock: js/ocean-reef-ui.js)
  if (S && S.cald) { caldCard(el); return; } // (Emerald Caldera's lava: js/caldera-ui.js)
  if (S && S.stilt) { stormCard(el); return; } // (Stormhold's giant wave: js/stormhold-orders-ui.js)
  const list = S && S.ls ? S.ls.list.filter((e) => S.time < e.t1) : [];
  if (!list.length) { if (!el.hidden) { el.hidden = true; el.dataset.key = ''; } return; }
  const B = S.players[ME] && !(typeof watching === 'function' && watching()) ? getE(S.players[ME].lander) : null, on = (e) => S.time >= e.t0;
  const key = list.map((e) => e.id + (on(e) ? 'b' : 'w')).join();
  if (el.dataset.key !== key && !pressIn(el)) {
    el.dataset.key = key;
    el.innerHTML = list.map((e) => {
      const L = STORM_LOOK[e.k], c = stormSpot(e), d = B && dist2(c.x, c.y, B.x, B.y) > sq(c.r) ? dirWords(c.x - B.x, c.y - B.y) : '', nm = STORM_NAMES[e.k], does = stormDoes(e.k);
      return `<div class="st-row"><div class="ev-head"><span class="ev-dot" style="background:${L.line};color:${L.line}"></span><b>${nm[0].toUpperCase() + nm.slice(1)}${on(e) ? '' : ' coming'}${B ? (d ? `, to the ${d}` : ', over your base') : ''}</b><span class="ev-time" data-st="${e.id}"></span></div>` +
        `<div class="ev-deal"><span class="ev-desc">${does[0].toUpperCase() + does.slice(1)}.</span><button class="btn small" data-go="${e.id}">Go</button></div></div>`;
    }).join('');
    for (const b of el.querySelectorAll('[data-go]')) b.onclick = () => { const e = S.ls && S.ls.list.find((q) => q.id === +b.dataset.go); if (e) { const c = stormSpot(e); sfx('click'); centerOn(c.x, c.y); } };
  }
  for (const s of el.querySelectorAll('[data-st]')) { const e = list.find((q) => q.id === +s.dataset.st); if (e) { const v = on(e) ? `${skyMmss(e.t1 - S.time)} left` : `in ${skyMmss(e.t0 - S.time)}`; if (s.textContent !== v) s.textContent = v; } }
  el.hidden = false;
}

/* ------------------------------------------------------------------ the guns in the dark, and the panels */

/**
 * The long shadows (duskCastShadows), each place's as strong as the low sun there: their layer (L, a third of the screen's size,
 * lying at (sx, sy)) dimmed by a small picture of that and laid over the screen at once by blit(layer, strength).
 */
function skyCast(ctx, D, L, sx, sy, blit) {
  const G = SKY.pic, a = ctx.globalAlpha / Math.max(0.03, D.env);
  if (!G) return;
  let E = SKY.env;
  if (!E) { E = SKY.env = { up: new Float32Array(SKY_LUT), down: new Float32Array(SKY_LUT) }; for (let i = 0; i < SKY_LUT; i++) { const e = duskEnv(((i + 0.5) * TOD_LEN) / SKY_LUT); if (e.env >= 0.02) (e.dawn ? E.up : E.down)[i] = e.env; } }
  let K = SKY.cast;
  if (!K) { const mk = () => { const c = document.createElement('canvas'); return { c, x: c.getContext('2d') }; }; K = SKY.cast = { p: mk(), l: mk() }; }
  const w = G.cols, h = G.rows, env = D.dawn ? E.up : E.down;
  if (K.p.c.width !== w || K.p.c.height !== h || !K.d) { K.p.c.width = w; K.p.c.height = h; K.d = K.p.x.createImageData(w, h); }
  let x0 = w, x1 = -1;
  for (let o = 0; o < w * h; o++) { const e = env[G.k[o]]; K.d.data[o * 4 + 3] = Math.min(1, (a * e) / 0.42) * 255; if (e > 0) { const i = o % w; if (i < x0) x0 = i; if (i > x1) x1 = i; } }
  if (x1 < 0) return;
  K.p.x.putImageData(K.d, 0, 0);
  if (K.l.c.width !== L.width || K.l.c.height !== L.height) { K.l.c.width = L.width; K.l.c.height = L.height; }
  // (only the part on the screen, and half a cell round it for the smoothing)
  const g = K.l.x, q = G.q, l = clamp((x0 - 1.5) * q, -q / 2, R.w + q / 2), r = clamp((x1 + 0.5) * q, -q / 2, R.w + q / 2), t = -q / 2, b = R.h + q / 2;
  const X = Math.floor((l - sx) / 3), Y = Math.floor((t - sy) / 3), W = Math.ceil((r - sx) / 3) - X, H = Math.ceil((b - sy) / 3) - Y;
  g.save();
  g.beginPath(); g.rect(X, Y, W, H); g.clip();
  g.globalCompositeOperation = 'copy'; g.imageSmoothingEnabled = false; g.drawImage(L, X, Y, W, H, X, Y, W, H);
  g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.setTransform(1 / 3, 0, 0, 1 / 3, -sx / 3, -sy / 3);
  g.drawImage(K.p.c, 0.5, 0.5, w - 1, h - 1, -q / 2, -q / 2, (w - 1) * q, (h - 1) * q);
  g.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(Math.max(0, l), 0, Math.min(R.w, r) - Math.max(0, l), R.h); ctx.clip();
  ctx.globalAlpha = 0.42; blit(K.l.c);
  ctx.restore();
}
/** Round a gun at (x, y) with reach r, on its circle: the ground it can't see to in the dark (its last tile, unlit), shaded blue with a dashed edge. */
function skyReach(ctx, cx, cy, x, y, r, z) {
  const n = 48, dark = [];
  if (r <= 2) return;
  for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * Math.PI * 2, px = x + Math.cos(a) * (r - 0.5), py = y + Math.sin(a) * (r - 0.5); dark.push(px >= 0 && py >= 0 && px < S.W && py < S.H && mnUnlit(px, py)); }
  if (!dark.includes(true)) return;
  ctx.save();
  ctx.fillStyle = 'rgba(16,26,74,0.5)'; ctx.strokeStyle = 'rgba(160,190,255,0.95)'; ctx.lineWidth = 1.5;
  const q = r - MOVING_NIGHT.gun;
  for (let k = 0; k < n; k++) {
    if (!dark[k]) continue;
    let m = k; while (m + 1 < n && dark[m + 1]) m++;
    const a = (k / n) * Math.PI * 2, b = ((m + 1) / n) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(cx, cy, r * z, a, b); ctx.arc(cx, cy, q * z, b, a, true); ctx.closePath(); ctx.fill();
    ctx.setLineDash([z * 0.22, z * 0.16]); ctx.beginPath(); ctx.arc(cx, cy, q * z, a, b); ctx.stroke(); ctx.setLineDash([]);
    k = m;
  }
  ctx.restore();
}
/** Building b's rows for its panel: a gun's reach in the dark (Moving night), and the storm over it (Local storms). */
function skyRows(b) {
  let h = '';
  const def = BDEFS[b.type], r = S.mn && b.owner >= 0 && def.range && def.range > 2 ? def.range : 0;
  if (r) {
    const c = mnClock(b.x + 0.5, b.y + 0.5), night = c >= NIGHT_FROM && c < NIGHT_TO;
    h += `<div class="kv"><span>In the dark</span><span>${night ? '<b>Night here now</b>: a' : 'A'} tile less, but not where buildings light the ground</span></div>`;
  }
  const s = S.ls && stormNear('', b.x + 0.5, b.y + 0.5);
  if (s && (s.e.k !== 'sea' || def.port)) h += `<div class="kv"><span>${STORM_NAMES[s.e.k][0].toUpperCase() + STORM_NAMES[s.e.k].slice(1)}</span><span><b>Over it</b> for ${skyMmss(s.left)}: ${def.airfield || def.mast ? (s.e.k === 'blizzard' ? 'aircraft can\'t take off here until it passes; aircraft in the air fly around it or land' : 'planes fly as usual') : STORM_DOES[s.e.k]}</span></div>`;
  return h;
}

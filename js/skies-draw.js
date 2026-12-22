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
 * - Each building, robot and lamp takes the light where it stands: skyAt(x, y), then skyBack().
 * - What draws its lights for the whole view at once (the roads' edges, the street lamps' pools, the glow of the ground) is
 *   drawn a strip at a time along the line, each at its own strength: skyEach.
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
/** How strongly what glows at night glows at (x, y): fxNight or duskWake there. For lights drawn one by one at full sharpness (skyGlow's layer is half the size). */
function skyWake(x, y) {
  const c = mnClock(x, y);
  return skyWakeAt(c, typeof DUSK_BIOMES === 'undefined' ? null : DUSK_BIOMES[renderBiomeAt(tIdx(clamp(Math.floor(x), 0, S.W - 1), clamp(Math.floor(y), 0, S.H - 1)))]);
}
/** The same by the clock c, on ground of the biome with the sunset B (DUSK_BIOMES). */
function skyWakeAt(c, B) {
  const n = clamp(skyState(c).pools / 0.8, 0, 1);
  if (n >= 1 || !B || !B.wake) return n;
  const D = duskEnv(c);
  return D.dawn ? n : Math.max(n, B.wake * duskSmooth(0.25, 0.85, D.h) * Math.min(1, D.env * 1.4));
}
/** Back to the light at the middle of the view. */
function skyBack() { if (SKY.mixed) { TOD.state = SKY.st; TOD.active = SKY.active; } }

/** Once a frame (todFrame): which lights are in view, as strips along the line (each { r0, r1 (mnRaw), st, c }). */
function skyFrame() {
  SKY.on = skyMoving(); SKY.mixed = false; SKY.dusk = false; SKY.pools = 0; SKY.segs.length = 0;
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
/** Draw fn(v0, v1) (a view's corners, in tiles) in the light of each strip in view, clipped to it; once, as ever, where there is one light. */
function skyEach(ctx, ox, oy, z, v0, v1, fn, q) {
  if (!SKY.mixed) { fn(v0, v1); return; }
  for (const g of q ? skySegs(SKY.r0, SKY.r1, q) : SKY.segs) {
    ctx.save();
    const X = skyClip(ctx, g, ox, oy, z), a = Math.max(v0.x, X[0] - 1), b = Math.min(v1.x, X[1] + 1);
    if (b > a) { skySet(g.st); fn({ x: a, y: v0.y }, { x: b, y: v1.y }); }
    ctx.restore();
  }
  skyBack();
}

/**
 * Lights that only add to what is under them (fn draws with 'lighter'), over the whole view at once: drawn as at full night
 * on a layer of half the screen's size, dimmed by the picture of the night (G.lit), and added. One layer costs what two
 * strips do, however many lights are in view. `day`, if given, draws what belongs to the light part of the view (its sun).
 */
function skyGlow(ctx, ox, oy, z, v0, v1, fn, day) {
  const G = SKY.pic;
  if (!SKY.mixed || !G) { fn(ctx, v0, v1); return; }
  if (day) {
    let run = null; const runs = [];
    for (const g of SKY.segs) { if (g.st.lights > 0.05) { run = null; continue; } if (run) { run.r1 = g.r1; if (g.st.a === 'day' && g.st.b === 'day') run.st = g.st; } else runs.push(run = { r0: g.r0, r1: g.r1, st: g.st }); }
    for (const g of runs) { ctx.save(); const X = skyClip(ctx, g, ox, oy, z), a = Math.max(v0.x, X[0] - 1), b = Math.min(v1.x, X[1] + 1); if (b > a) { skySet(g.st); day(ctx, { x: a, y: v0.y }, { x: b, y: v1.y }); } ctx.restore(); }
  }
  if (G.n1 >= 0 && SKY.pools > 0.01) {
    let K = SKY.glow; const w = Math.ceil(R.w / 2), h = Math.ceil(R.h / 2);
    if (!K) { const c = document.createElement('canvas'); K = SKY.glow = { c, x: c.getContext('2d') }; }
    if (K.c.width !== w || K.c.height !== h) { K.c.width = w; K.c.height = h; }
    const g = K.x, px0 = clamp((G.n0 - 1) * G.q, 0, R.w), px1 = clamp((G.n1 + 0.5) * G.q, 0, R.w);
    if (px1 > px0) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
      g.save(); g.setTransform(0.5, 0, 0, 0.5, 0, 0); g.beginPath(); g.rect(px0, 0, px1 - px0, R.h); g.clip();
      skySet(skyState(600)); fn(g, { x: Math.max(v0.x, (px0 - ox) / z), y: v0.y }, { x: Math.min(v1.x, (px1 - ox) / z), y: v1.y });
      g.restore();
      g.setTransform(0.5, 0, 0, 0.5, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.globalCompositeOperation = 'destination-in';
      g.drawImage(G.lit.c, 1, 1, R.w / G.q, R.h / G.q, 0, 0, R.w, R.h);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
      ctx.drawImage(K.c, px0 / 2, 0, (px1 - px0) / 2, h, px0, 0, px1 - px0, h * 2);
      ctx.restore();
    }
  }
  skyBack();
}

/** What the glow of the ground here has over skyGlow's as the light fades, a strip at a time: the Bloom wakes before the night (duskWake). */
function skyWakeGlow(ctx, ox, oy, z) {
  if (!R.glowMap || !SKY.dusk || typeof DUSK_BIOMES === 'undefined') return;
  const c = viewToWorld(R.w / 2, R.h / 2), B = DUSK_BIOMES[renderBiomeAt(tIdx(clamp(Math.floor(c.x), 0, S.W - 1), clamp(Math.floor(c.y), 0, S.H - 1)))];
  if (!B || !B.wake) return;
  for (const g of SKY.segs) {
    const more = skyWakeAt(g.c, B) - clamp(g.st.pools / TOD_TIMES.night.pools, 0, 1);
    if (more < 0.02) continue;
    ctx.save(); skyClip(ctx, g, ox, oy, z); drawBiomeGlow(ctx, ox, oy, z, more); ctx.restore();
  }
}

/* ------------------------------------------------------------------ the ground */

const SKY_LUT = 720; // (a colour for every second of the day)
/** The colours of the ground by the clock in biome b: times (0..255), plus (0..255), soft light (0..255, 127.5 changes nothing) and how much of a dusk it is. */
function skyLut(b) {
  const e = S.ecl && typeof eclDepth === 'function' ? Math.round(eclDepth() * ECLIPSE.dark * 20) : 0, key = b + '|' + e;
  let L = SKY.luts.get(key);
  if (L) return L;
  const n = SKY_LUT, B = DUSK_BIOMES[b] || DUSK_BIOMES.desert, airless = !!B.terminator;
  L = { mul: new Float32Array(n * 3), add: new Float32Array(n * 3), soft: new Float32Array(n * 3).fill(127.5), env: new Float32Array(n), night: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const c = ((i + 0.5) * TOD_LEN) / n, st = skyState(c), D = duskEnv(c);
    let m = st.mul, a = st.add;
    if (airless) { // (Argos: no air to redden the light; full day up to a sharp line)
      const k = duskSmooth(478, 494, c) * (1 - duskSmooth(700, 716, c)), N = TOD_TIMES.night;
      m = [0, 1, 2].map((q) => 1 + (N.mul[q] - 1) * k); a = N.add.map((v) => v * k);
    }
    for (let q = 0; q < 3; q++) { L.mul[i * 3 + q] = clamp(m[q], 0, 1) * 255; L.add[i * 3 + q] = clamp(a[q], 0, 1) * 255; }
    L.night[i] = st.pools / TOD_TIMES.night.pools;
    if (airless || D.env < 0.004) continue;
    // The low sun's colours: the light itself while it is golden, the sky's as it reddens, the long shade as it goes.
    const P = duskStops(D.dawn ? B.dawn || DUSK_DAWN : B.dusk, D.h), late = D.dawn ? 1 - D.h : D.h;
    const warm = duskMixRgb(duskDeep(P.sun).map((v) => Math.min(255, v * 1.12)), duskDeep(P.tint), 0.3 + 0.4 * late), s = duskMixRgb(warm, P.shade, 0.75 * duskSmooth(0.62, 1, late));
    const k = Math.min(1, D.env * (D.dawn ? 1.15 : 0.9) * (B.k || 1));
    for (let q = 0; q < 3; q++) L.soft[i * 3 + q] = 127.5 + (s[q] - 127.5) * k;
    L.env[i] = D.env;
  }
  if (SKY.luts.size > 40) SKY.luts.clear();
  SKY.luts.set(key, L);
  return L;
}
/** Does the map have more than one biome (its dusk is then each place's own)? */
function skyBiomes() { return !!R.secondRegion || !!(S.regions && S.regions.length > 1) || !!S.bioT; }

/** The three small pictures of the light over the view, made once a frame: { cols, rows, q, mul, add, soft, x0, x1 (columns not in plain day), d0, d1 (columns with a dusk) }. */
function skyPictures(ox, oy, z, sky) {
  const q = clamp(z * 0.5, SKY.cell, 20), cols = Math.ceil(R.w / q) + 2, rows = Math.ceil(R.h / q) + 2;
  let G = SKY.g;
  if (!G || G.cols !== cols || G.rows !== rows) {
    const mk = () => { const c = document.createElement('canvas'); c.width = cols; c.height = rows; const x = c.getContext('2d'); return { c, x, d: x.createImageData(cols, rows) }; };
    if (G) for (const k of ['mul', 'add', 'soft', 'lit']) G[k].c.width = 0;
    G = SKY.g = { cols, rows, mul: mk(), add: mk(), soft: mk(), lit: mk() };
    for (const k of ['mul', 'add', 'soft', 'lit']) G[k].d.data.fill(255);
  }
  G.q = q;
  const M = G.mul.d.data, A = G.add.d.data, D = G.soft.d.data, N = G.lit.d.data, many = skyBiomes(), main = skyLut(R.biome || 'desert'), p = S.mn.p, bow = MOVING_NIGHT.bow * S.H;
  let x0 = cols, x1 = -1, d0 = cols, d1 = -1, n0 = cols, n1 = -1;
  for (let j = 0; j < rows; j++) {
    const wy = ((j - 0.5) * q - oy) / z, v = (wy / S.H) * 2 - 1, base = S.time + S.mn.o - (S.W + bow * v * v) * p, tj = Math.floor(wy);
    for (let i = 0; i < cols; i++) {
      const wx = ((i - 0.5) * q - ox) / z, c = dayClock(base + wx * p), k = Math.min(SKY_LUT - 1, Math.floor((c * SKY_LUT) / TOD_LEN)), o = (j * cols + i) * 4;
      let L = main;
      if (many) { const ti = Math.floor(wx); if (ti >= 0 && tj >= 0 && ti < S.W && tj < S.H) L = skyLut(renderBiomeAt(tj * S.W + ti)); }
      const n = L.night[k], s = sky ? sky.a * n : 0, r = 1 - s;
      N[o + 3] = n * 255; if (n > 0.01) { if (i < n0) n0 = i; if (i > n1) n1 = i; }
      M[o] = L.mul[k * 3] * r; M[o + 1] = L.mul[k * 3 + 1] * r; M[o + 2] = L.mul[k * 3 + 2] * r;
      if (sky) { A[o] = L.add[k * 3] * r + sky.rgb[0] * 255 * s; A[o + 1] = L.add[k * 3 + 1] * r + sky.rgb[1] * 255 * s; A[o + 2] = L.add[k * 3 + 2] * r + sky.rgb[2] * 255 * s; }
      else { A[o] = L.add[k * 3]; A[o + 1] = L.add[k * 3 + 1]; A[o + 2] = L.add[k * 3 + 2]; }
      if (M[o] + M[o + 1] + M[o + 2] < 762 || A[o + 2] > 0) { if (i < x0) x0 = i; if (i > x1) x1 = i; }
      D[o] = L.soft[k * 3]; D[o + 1] = L.soft[k * 3 + 1]; D[o + 2] = L.soft[k * 3 + 2];
      if (L.env[k] > 0.004) { if (i < d0) d0 = i; if (i > d1) d1 = i; }
    }
  }
  G.x0 = x0; G.x1 = x1; G.d0 = d0; G.d1 = d1; G.n0 = n0; G.n1 = n1;
  if (x1 >= 0) { G.mul.x.putImageData(G.mul.d, 0, 0); G.add.x.putImageData(G.add.d, 0, 0); }
  if (d1 >= 0) G.soft.x.putImageData(G.soft.d, 0, 0);
  if (n1 >= 0) G.lit.x.putImageData(G.lit.d, 0, 0);
  return G;
}
/** Lay picture P (of G) over the screen between its columns a and b, in ctx's blend. */
function skyLay(ctx, G, P, a, b) {
  a = Math.max(0, a - 1); b = Math.min(G.cols - 1, b + 1);
  if (b <= a) return;
  // (cell (i, j)'s middle is at ((i - 0.5) q, (j - 0.5) q); cut half a cell in from each side, so nothing is read past the picture's edge)
  const x0 = Math.max(0, a * G.q - G.q * (a ? 0.5 : 0)), x1 = Math.min(R.w, (b - 0.5) * G.q), q = G.q;
  if (x1 <= x0) return;
  ctx.drawImage(P.c, x0 / q + 1, 1, (x1 - x0) / q, R.h / q, x0, 0, x1 - x0, R.h);
}
/** Grade the ground drawn so far, each place for its own time of day (in todGradeGround's place). */
function skyGround(ctx, ox, oy, z) {
  let sky = null;
  if (SKY.pools > 0.01) { // (the night sky's light, at full night: natSkyFlat reads the light in view)
    skySet(skyState(600)); sky = typeof natSkyFlat === 'function' ? natSkyFlat(ox, oy, z) : null; skyBack2();
  }
  const G = SKY.pic = skyPictures(ox, oy, z, sky);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (G.x1 >= 0) {
    ctx.globalCompositeOperation = 'multiply'; skyLay(ctx, G, G.mul, G.x0, G.x1);
    ctx.globalCompositeOperation = 'lighter'; skyLay(ctx, G, G.add, G.x0, G.x1);
  }
  if (G.d1 >= 0) { ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.5 + 0.5 * duskSmooth(10, 28, z); skyLay(ctx, G, G.soft, G.d0, G.d1); }
  ctx.restore();
}
function skyBack2() { TOD.state = SKY.st; TOD.active = SKY.active; }
/** The low sun's colours over what stands on the ground too, fainter (in duskSky's place). */
function skyOver(ctx, z) {
  const G = SKY.pic;
  if (!G || G.d1 < 0) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.34 * (1 - 0.55 * duskSmooth(36, 80, z));
  skyLay(ctx, G, G.soft, G.d0, G.d1);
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

/* ------------------------------------------------------------------ the chip beside the clock and the card at the top */

function skyMmss(t) { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
/** With Moving night, beside the clock: when night reaches your base, or ends there. */
function updateNightChip() {
  const el = $('night-chip');
  if (!el) return;
  const L = S && S.mn && skyMoving() && !(typeof watching === 'function' && watching()) && S.players[ME] ? getE(S.players[ME].lander) : null;
  if (!L || L.dead) { if (!el.hidden) el.hidden = true; return; }
  const c = mnClock(L.x + 0.5, L.y + 0.5), dark = c >= NIGHT_FROM && c < NIGHT_TO, left = dark ? NIGHT_TO - c : mnUntil(L.x + 0.5, L.y + 0.5), soon = !dark && left <= 60;
  const html = `<small class="ck-l">${dark ? 'Dawn in' : 'Night in'}</small><span class="ck-v"><span class="nc-mark">${dark ? '☀' : '☾'}</span> ${skyMmss(left)}</span>`;
  if (el.innerHTML !== html) el.innerHTML = html;
  el.classList.toggle('dark', dark); el.classList.toggle('soon', soon);
  el.title = dark ? 'It is night at your Command Base. Guns reach a tile less into the dark, unless a building at work lights the ground there; the Murmur come up only where it is dark.' : 'Night comes in from the east and crosses the planet to the west. This is when it reaches your Command Base.';
  el.hidden = false;
}

/** The storms' card at the top: what is coming or blowing, where from your base, how long, and Go. */
function updateStormCard() {
  const el = $('storm-card');
  if (!el) return;
  const list = S && S.ls ? S.ls.list.filter((e) => S.time < e.t1) : [];
  if (!list.length) { if (!el.hidden) { el.hidden = true; el.dataset.key = ''; } return; }
  const B = S.players[ME] && !(typeof watching === 'function' && watching()) ? getE(S.players[ME].lander) : null, on = (e) => S.time >= e.t0;
  const key = list.map((e) => e.id + (on(e) ? 'b' : 'w')).join();
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.innerHTML = list.map((e) => {
      const L = STORM_LOOK[e.k], c = stormSpot(e), d = B && dist2(c.x, c.y, B.x, B.y) > sq(c.r) ? dirWords(c.x - B.x, c.y - B.y) : '', nm = STORM_NAMES[e.k], does = STORM_DOES[e.k];
      return `<div class="st-row"><div class="ev-head"><span class="ev-dot" style="background:${L.line};color:${L.line}"></span><b>${nm[0].toUpperCase() + nm.slice(1)}${on(e) ? '' : ' coming'}${B ? (d ? `, to the ${d}` : ', over your base') : ''}</b><span class="ev-time" data-st="${e.id}"></span></div>` +
        `<div class="ev-deal"><span class="ev-desc">${does[0].toUpperCase() + does.slice(1)}.</span><button class="btn small" data-go="${e.id}">Go</button></div></div>`;
    }).join('');
    for (const b of el.querySelectorAll('[data-go]')) b.onclick = () => { const e = S.ls && S.ls.list.find((q) => q.id === +b.dataset.go); if (e) { const c = stormSpot(e); sfx('click'); centerOn(c.x, c.y); } };
  }
  for (const s of el.querySelectorAll('[data-st]')) { const e = list.find((q) => q.id === +s.dataset.st); if (e) { const v = on(e) ? `${skyMmss(e.t1 - S.time)} left` : `in ${skyMmss(e.t0 - S.time)}`; if (s.textContent !== v) s.textContent = v; } }
  el.hidden = false;
}

/* ------------------------------------------------------------------ the guns in the dark, and the panels */

/** The long shadows (duskCastShadows), a strip at a time, each as strong as the low sun there. */
function skyCast(ctx, ox, oy, z, D, blit) {
  const a = ctx.globalAlpha / Math.max(0.03, D.env);
  for (const g of skySegs(SKY.r0, SKY.r1, 4)) {
    const e = duskEnv(skyClock((g.r0 + g.r1) / 2));
    if (e.env < 0.03 || e.dawn !== D.dawn) continue;
    ctx.save(); skyClip(ctx, g, ox, oy, z); ctx.globalAlpha = Math.min(0.42, a * e.env); blit(); ctx.restore();
  }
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
  if (s && (s.e.k !== 'sea' || def.port)) h += `<div class="kv"><span>${STORM_NAMES[s.e.k][0].toUpperCase() + STORM_NAMES[s.e.k].slice(1)}</span><span><b>Over it</b> for ${skyMmss(s.left)}: ${def.airfield || def.mast ? (s.e.k === 'blizzard' ? 'nothing takes off here until it has passed; what is in the air goes round or comes in' : 'planes fly as usual') : STORM_DOES[s.e.k]}</span></div>`;
  return h;
}

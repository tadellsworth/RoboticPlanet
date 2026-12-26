'use strict';
/*
 * The Giant Forest's screen (display only; the rules are in js/forest.js): the ravine, the trunks, stumps and fallen
 * trunks, the ferns and the mushrooms on the ground (forestUnder, graded with it for the time of day); then, over
 * everything that stands there, the shade under the trees with its shafts of sun, and the treetops (forestOver). A
 * treetop thins out over what is yours, over an enemy you can see and under the mouse. Trees fall, burn and shed light
 * here as the rules say; nothing here changes the game.
 */
const WOOD_UI = {
  foot: 0.62,       // the trunk's pictures at this much of their own size (6 by 7 tiles)
  log: 0.77,        // the fallen trunk's (14 by 7 tiles, its foot 0.9 from the left)
  up: 0.9,          // a crown is drawn this many tiles above the foot of its trunk
  pic: 10.4 / 9,    // a crown's picture is this much wider than its branches
  down: 1.25,       // of the seconds it creaks, the last ones it is on its way down
  rest: 0.17,       // how bright a mushroom is that nothing woke (1: lit)
  sun: 0.3, fern: 1.87, cap: 1.72,
};

/* ------------------------------------------------------------------ the art */

/*
 * art/forest (renderer/tools/render_forest.sh, install_forest.py): crown-1..5 and bare-1..2 (burned) from above, 10.4
 * tiles across; fall, a crown in eight layers (four by two, the lowest boughs first); base, stump and log with their
 * burned twins; cap-1..3 with their light; fern-1..2. forest-art.js (window.FOREST_ART) lists them. In the one-file
 * build it's a bundle beside the page (forest-art.js, with the pictures in it).
 */
const _woodArt = { state: '', img: new Map() };
function ensureForestArt() {
  if (_woodArt.state || typeof document === 'undefined') return;
  _woodArt.state = 'loading';
  const go = () => { if (!window.FOREST_ART) { _woodArt.state = 'failed'; return; } _woodArt.state = 'in'; for (const n of ['base', 'crown-1', 'crown-2', 'crown-3', 'crown-4', 'crown-5', ...Object.keys(window.FOREST_ART)]) if (n !== 'data') woodPic(n); };
  if (window.FOREST_ART) { go(); return; }
  const s = document.createElement('script');
  s.src = window.FOREST_BUNDLE ? 'forest-art.js' : 'art/forest/forest-art.js'; s.fetchPriority = 'high';
  s.onload = go; s.onerror = () => { _woodArt.state = 'failed'; };
  document.head.appendChild(s);
}
/** Are the trees a game starts with here, or given up on? (The briefing stays till they are: briefingTick.) */
function forestArtIn() { return _woodArt.state === 'failed' || (_woodArt.state === 'in' && [..._woodArt.img.values()].every((e) => e.img || e.lost)); }
/** Another map is being drawn, or the browser lost what was drawn: let go of the pictures and everything made from them. Each is loaded or made again as it's wanted. */
function woodDrop() {
  if (_woodArt.state === 'in') { for (const e of _woodArt.img.values()) { for (const n in e.graded || {}) todFree(e.graded[n]); if (e.mips) for (const m of e.mips) m.width = m.height = 0; } _woodArt.img.clear(); _woodArt.state = ''; }
  WOOD_V.of = null; WOOD_V.ravine = WOOD_V.light = WOOD_V.todo = WOOD_V.buf = null;
}
/** Picture `name` as an entry the game's art functions take ({ img, key }), or null till it's in. */
function woodPic(name) {
  let e = _woodArt.img.get(name);
  if (!e) {
    ensureForestArt();
    if (_woodArt.state !== 'in' || !window.FOREST_ART[name]) return null;
    e = { img: null, key: 'forest-' + name }; _woodArt.img.set(name, e);
    const d = window.FOREST_ART.data;
    loadImg(d && d[name] ? d[name] : `art/forest/${name}.webp`, (img) => { e.img = img; }, () => { e.lost = true; }, true);
  }
  return e.img ? e : null;
}
/** A picture made in code out of the others, once: `make(g, w, h)` draws it. */
function woodMade(name, w, h, make) {
  let e = _woodArt.img.get('+' + name);
  if (!e) { e = { img: woodCanvas(w, h), key: 'forest+' + name }; make(e.img.getContext('2d'), w, h); _woodArt.img.set('+' + name, e); }
  return e;
}
function woodCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
/** Draw entry `e`, w by h tiles, its middle at (x, y) (screen pixels), in the light now unless `raw` (what the ground's own grade covers). */
function woodPut(ctx, e, x, y, w, h, z, raw) {
  const px = w * z * (R.drawScale || 1), one = (a) => ctx.drawImage(artMip(a, px), x - w * z / 2, y - h * z / 2, w * z, h * z);
  if (raw) one(e); else withTod(ctx, e, one);
}
/** The thin crown drawn over what you're to see under it: its rim, and little of its middle. */
function woodOpen(n) {
  const e = woodPic('crown-' + n);
  return e && woodMade('open-' + n, 500, 500, (g) => {
    g.drawImage(e.img, 0, 0, 500, 500); g.globalCompositeOperation = 'destination-in';
    const r = g.createRadialGradient(250, 260, 0, 250, 260, 240); for (const [a, v] of [[0, 0], [0.55, 0.03], [0.80, 0.30], [1, 0.85]]) r.addColorStop(a, `rgba(0,0,0,${v})`);
    g.fillStyle = r; g.fillRect(0, 0, 500, 500);
  });
}
/** Its soft dark shape: the shadow it throws on the treetops beside it, and its char. */
function woodDark(name) {
  const e = woodPic(name);
  return e && woodMade('dark-' + name, 140, 140, (g) => { woodBlur(g, e.img, 7, 7, 126, 126, 3.5); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(4,14,14)'; g.fillRect(0, 0, 140, 140); });
}
/** `src` drawn on g at (x, y, w, h), blurred by r pixels. */
function woodBlur(g, src, x, y, w, h, r) {
  if ('filter' in g) { g.filter = `blur(${r}px)`; g.drawImage(src, x, y, w, h); g.filter = 'none'; return; }
  const k = Math.max(1, r * 1.6), c = woodCanvas(w / k, h / k), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, c.width, c.height); g.imageSmoothingEnabled = true; g.drawImage(c, x, y, w, h);
}
/** A round light of colour `rgb`, 1 in its middle. */
function woodGlow(rgb) {
  return woodMade('glow-' + rgb, 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [a, v] of [[0, 1], [0.35, 0.45], [0.7, 0.1], [1, 0]]) r.addColorStop(a, `rgba(${rgb},${v})`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }).img;
}

/* ------------------------------------------------------------------ what is kept of the game shown */

const WOOD_V = { of: null };
/** What this screen keeps of the forest in S: how thin each treetop is, how bright each mushroom, the clock between two steps of the game. */
function woodView() {
  const F = S.forest, V = WOOD_V;
  if (V.of === F) return V;
  const n = F.trees.length;
  Object.assign(V, { of: F, n: -1, at: R.time, dt: 0, now: S.time, open: new Float32Array(n), want: new Float32Array(n), wantAt: -9, cap: new Float32Array(F.caps.length).fill(WOOD_UI.rest), logs: new Map(), order: F.trees.map((_, k) => k).sort((a, b) => F.trees[a][1] - F.trees[b][1] || a - b), over: new Map(), ferns: null, past: null, ravine: null, light: null, todo: null, tod: '' });
  F.trees.forEach(([x, y, r], k) => {
    const cy = y - WOOD_UI.up, R1 = Math.ceil(r); // (the treetops drawn over each tile)
    for (let j = Math.floor(cy) - R1; j <= cy + R1; j++) for (let i = x - R1; i <= x + R1; i++) if (inMap(i, j) && dist2(i + 0.5, j + 0.5, x, cy) < sq(r * 0.98)) { const t = tIdx(i, j), l = V.over.get(t); if (l) l.push(k); else V.over.set(t, [k]); }
  });
  return V;
}
/** Draw or sound a frame (`f`) with the enemy's buildings that this side can't see left out of the list of them. */
function woodVeil(f) {
  const G = S, all = G && G.forest ? G.buildings : null;
  if (!all || !all.some((b) => b.kh === 1 && seaUnseen(b))) return f();
  const seen = all.filter((b) => !(b.kh === 1 && seaUnseen(b))), n = seen.length;
  G.buildings = seen;
  try { return f(); } finally { G.buildings = all; if (seen.length > n) all.push(...seen.slice(n)); }
}
/** Once a frame, before any of it is drawn. */
function woodFrame() {
  const V = woodView(), F = S.forest, T = natStill() ? 0 : R.time;
  V.dt = clamp(R.time - V.at, 0, 0.1); V.at = R.time;
  const on = typeof UI === 'undefined' || !UI.inGame || !uiFrozen();
  V.now = on ? clamp(V.now + V.dt * ((typeof UI !== 'undefined' && UI.speed) || 1), S.time - 0.04, S.time + 0.04) : clamp(V.now, S.time - 0.04, S.time + 0.04); // (between two steps of the game, so a falling tree moves smoothly)
  if (V.n !== F.n) { V.n = F.n; V.logs.clear(); if (typeof MM !== 'undefined') MM.dirty = true; }
  // The mushrooms wake at once and dim slowly.
  for (let q = 0; q < V.cap.length; q++) { const w = F.lit[q] > S.time ? 0.94 + 0.06 * Math.sin(T * 3 + q) : WOOD_UI.rest; V.cap[q] += (w - V.cap[q]) * Math.min(1, V.dt * (w > V.cap[q] ? 7 : 0.9)); }
  // A fire on the screen crackles while it burns.
  if (on && sfxReady() && Math.abs(R.time - (V.crack ?? -9)) > 0.8 && F.fire.some((v) => v > 0)) {
    V.crack = R.time; const a = screenToWorld(0, 0), b = screenToWorld(R.vw || window.innerWidth, R.vh || window.innerHeight), l = V.order.filter((k) => F.fire[k] && F.trees[k][0] > a.x - 2 && F.trees[k][0] < b.x + 2 && F.trees[k][1] > a.y - 2 && F.trees[k][1] < b.y + 2);
    if (l.length) { const [x, y] = F.trees[l[Math.floor(Math.random() * l.length)]]; at({ x, y }, 'treeburn', Math.min(1, 0.6 + l.length * 0.1)); }
  }
  // The treetops over what you may see.
  if (R.time - V.wantAt > 0.16 || V.wantAt > R.time) {
    V.wantAt = R.time; V.want.fill(0);
    const see = (x, y, v) => { const l = inMap(Math.floor(x), Math.floor(y)) ? V.over.get(tIdx(Math.floor(x), Math.floor(y))) : null; if (l) for (const k of l) if (V.want[k] < v) V.want[k] = v; };
    for (const u of S.bots) if (!u.dead && !u.inside && !u.under && u.owner >= 0 && !(BOTS[u.type].air && u.flight) && !seaUnseen(u)) see(u.x, u.y, 1);
    for (const b of S.buildings) if (!b.dead && !seaUnseen(b)) { const c = bCentre(b); see(c.x, c.y, 1); }
    for (let k = 0; k < F.st.length; k++) if (F.st[k] === 1) for (let d = 0; d <= FOREST.long; d += 1.5) see(F.trees[k][0] + Math.cos(F.a[k]) * d, F.trees[k][1] + Math.sin(F.a[k]) * d, 1); // (where one is about to fall)
    if (R.mouse && typeof UI !== 'undefined' && UI.inGame) { const w = screenToWorld(R.mouse.x, R.mouse.y); see(w.x, w.y, 0.85); }
    if (R.selTile >= 0) see((R.selTile % S.W) + 0.5, ((R.selTile / S.W) | 0) + 0.5, 1);
    if (typeof woodAimSee === 'function') woodAimSee(see); // (an order being aimed: js/forest-orders-ui.js)
  }
  for (let k = 0; k < V.open.length; k++) V.open[k] += (V.want[k] - V.open[k]) * Math.min(1, V.dt * 5);
  // Pictures graded for a time of day that is over are let go of.
  const tod = TOD.active ? TOD.state.a + TOD.state.b : ''; 
  if (tod !== V.tod) { V.tod = tod; for (const e of _woodArt.img.values()) if (e.graded) for (const n in e.graded) if (!TOD.active || (n !== TOD.state.a && n !== TOD.state.b)) { todFree(e.graded[n]); delete e.graded[n]; } }
  return V;
}
/** Tree k on its way down: { k: how far over it is (0 stands .. 1 on the ground), shake }, null if it stands, and after it fell. */
function woodTilt(k) {
  const F = S.forest;
  if (F.st[k] !== 1) return null;
  const left = F.t[k] - WOOD_V.now, u = clamp(1 - left / WOOD_UI.down, 0, 1);
  return { k: 0.03 * clamp((FOREST.creak - left) / 0.8, 0, 1) + 0.97 * Math.pow(u, 2.3), shake: natStill() ? 0 : clamp((FOREST.creak - left) / 0.5, 0, 1) * (1 - u) };
}
/** How far through its fire tree k is, 0..1 (-1: it isn't burning). */
function woodBurn(k) { const f = S.forest.fire[k]; return f ? clamp((WOOD_V.now - f) / FOREST.burn, 0, 1) : -1; }
const woodEase = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** Does the biome's own small plant grow on tile (i, j)? Hardly any does under the trees. */
function forestPlant(i, j) { return hash2(i, j, 88) <= 0.22 && !S.forest.trees.some((q) => dist2(q[0], q[1], i, j) < q[2] * q[2] * 1.5); }

/** Is all the ground round tile (i, j) as high as it: no cliff to draw there? (The ravine's edge is in its own picture.) */
function woodLevel(i, j) { const e = S.elev[tIdx(i, j)]; for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (inMap(a, b) && S.elev[tIdx(a, b)] !== e) return false; return true; }

/** Is (x, y) under the thick of a closed treetop, where nothing of it shows? */
function woodRoofed(V, x, y) {
  const F = S.forest, l = V.over.get(tIdx(Math.floor(x), Math.floor(y))); if (!l) return false;
  return l.some((k) => F.st[k] === 0 && V.open[k] < 0.02 && !F.bare[k] && !F.fire[k] && dist2(x, y, F.trees[k][0], F.trees[k][1] - WOOD_UI.up) < sq(F.trees[k][2] * 0.5));
}

/* ------------------------------------------------------------------ the ground */

/** The ferns: [x, y, picture, size, tile, turn], where nothing else lies as the game starts. */
function woodFerns(V) {
  if (V.ferns) return V.ferns;
  const F = S.forest, D = wood(), out = [], far = (t) => D.ch[t] > 0;
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) {
    const t = tIdx(i, j), h = hash2(i, j, 71);
    if (D.ch[t] || F.trees.some((q) => Math.abs(q[0] - i - 0.5) < 1.6 && Math.abs(q[1] - j - 0.5) < 1.6) || F.caps.includes(t)) continue;
    const g = Math.min(...F.glades.map(([x, y, r]) => Math.hypot(x - i, y - j) / r)), rim = far(t + 1) || far(t - 1) || far(t + S.W) || far(t - S.W);
    const n = 1 + (hash2(i, j, 9) > 0.5 ? 1 : 0), at = (w, s) => out.push([i + 0.5 + (hash2(i, j, 3) - 0.5) * w, j + 0.5 + (hash2(i, j, 4) - 0.5) * w, 'fern-' + n, s, t, (hash2(i, j, 12) - 0.5) * 0.9]);
    if (g < 1) { if (h < 0.05) at(0.4, 0.7 + hash2(i, j, 5) * 0.3); continue; }
    if (rim) { if (h < 0.7) at(0.7, 0.62 + hash2(i, j, 5) * 0.4); continue; }
    if (Math.min(...F.trees.map((q) => Math.hypot(q[0] - i - 0.5, q[1] - j - 0.5) / q[2])) <= 1.25 && h > 0.62) at(0.5, 0.55 + hash2(i, j, 5) * 0.45);
  }
  return (V.ferns = out);
}
/** Is tile t bare ground still: nothing built, laid, dug or planned on it? */
function woodClearTile(t) { return S.terrain[t] === T_GROUND && !S.bAt[t] && !S.road[t] && !S.res[t] && !S.plan[t] && S.forest.log[t] === undefined && !(S.rail && S.rail[t]) && !(S.pipe && S.pipe[t]) && !(S.crater && S.crater[t]); }

/** The ravine, painted once: its rim, the rock wall under it and the dark below. `q` pixels a tile, in strips, so the sharp one is made a few milliseconds a frame while the rough one shows. */
function* woodRavineMake(q) {
  const W = S.W, D = wood(); let j0 = S.H, j1 = 0; for (const t of S.forest.ch) { const j = (t / W) | 0; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  j0 = Math.max(0, j0 - 2); j1 = Math.min(S.H, j1 + 3);
  const w = W * q, h = (j1 - j0) * q, c = woodCanvas(w, h), g = c.getContext('2d'), n = 8, mw = W * n + 1, mh = (j1 - j0) * n + 1, M = new Float32Array(mw * mh);
  // How deep in it a point lies, 0..1: the tiles round it, smoothed.
  const ch = (i, j) => D.ch[clamp(j, 0, S.H - 1) * W + clamp(i, 0, W - 1)], K = []; for (let a = -2; a <= 2; a++) K.push(a);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const X = x / n, Y = j0 + y / n, i0 = Math.floor(X), y0 = Math.floor(Y); let s = 0, z = 0;
    for (const b of K) for (const a of K) { const e = Math.exp(-(sq(i0 + a + 0.5 - X) + sq(y0 + b + 0.5 - Y)) * 1.15); z += e; if (ch(i0 + a, y0 + b)) s += e; }
    M[y * mw + x] = s / z;
  }
  yield null;
  const at = (X, Y) => { const x = clamp(X * n, 0, mw - 1.001), y = clamp((Y - j0) * n, 0, mh - 1.001), i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * mw + i; return (M[o] * (1 - u) + M[o + 1] * u) * (1 - v) + (M[o + mw] * (1 - u) + M[o + mw + 1] * u) * v; };
  const IN = 0.46, step = 24;
  for (let x0 = 0; x0 < w; x0 += step) {
    const I = g.createImageData(Math.min(step, w - x0), h), P = I.data;
    for (let x = 0; x < I.width; x++) {
      const X = (x0 + x + 0.5) / q, hgt = 1.45 + 1.1 * (fbm(X * 0.9, 5, 79, 2) - 0.5) + 0.5 * (fbm(X * 4, 8, 80, 2) - 0.5); let down = 9;
      for (let y = 0; y < h; y++) {
        const Y = j0 + (y + 0.5) / q, o = (y * I.width + x) * 4, v = at(X, Y);
        if (v < 0.1) { down = 0; continue; }
        const f = v > 0.93 ? v : v + (fbm(X * 1.1, Y * 1.1, 77, 3) - 0.5) * 0.34 + (fbm(X * 5, Y * 5, 78, 2) - 0.5) * 0.12;
        if (f <= IN) { down = 0; P[o] = 14; P[o + 1] = 20; P[o + 2] = 12; P[o + 3] = 150 * (1 - clamp((IN - f) / 0.10, 0, 1)) * clamp(f * 9, 0, 1); continue; } // (the turf's dark edge)
        down += 1 / q; let r, G, b;
        if (down < hgt) { // (the wall, in layers, mossy near the top)
          const u = down / hgt, st = 0.62 + 0.75 * fbm(X * 1.2 + 3, down * 7 + 0.5 * fbm(X, Y, 3, 2), 81, 3) + 0.35 * (fbm(X * 9, down * 1.6, 82, 2) - 0.5), k = st * (1.05 - 0.78 * u) * (down < 0.05 ? 1.25 : 1), m = clamp((fbm(X * 2, down * 1.2, 83, 2) - 0.45) * 5, 0, 1) * (1 - u) * 0.6;
          r = (132 * (1 - m) + 58 * m) * k; G = (120 * (1 - m) + 92 * m) * k; b = (98 * (1 - m) + 40 * m) * k;
        } else { const t = clamp((fbm(X * 0.55, Y * 0.9, 84, 3) - 0.42) * 2.6, 0, 1) * clamp((down - hgt) / 1.6, 0, 1); r = 14 + 26 * t; G = 22 + 42 * t; b = 26 + 46 * t; }
        const s = 0.35 + 0.65 * clamp((f - IN) / 0.06, 0, 1); P[o] = r * s; P[o + 1] = G * s; P[o + 2] = b * s; P[o + 3] = 255;
      }
    }
    g.putImageData(I, x0, 0); yield null;
  }
  return { img: c, y: j0, h: j1 - j0, q };
}
function woodRavine(V) {
  const run = (gen, ms) => { const t0 = performance.now(); for (;;) { const s = gen.next(); if (s.done) return s.value; if (performance.now() - t0 > ms) return null; } };
  if (!V.ravine) { V.ravine = run(woodRavineMake(9), 1e9); V.todo = woodRavineMake(natSaver() ? 24 : 40); }
  else if (V.todo) { const r = run(V.todo, 5); if (r) { V.ravine = r; V.todo = null; } }
  return V.ravine;
}

/** The ravine past the map's edge: its own end mirrored, as the land there is, fading into the haze. */
function woodRavinePast(rv, right) {
  const k = right ? 'pastR' : 'pastL'; if (rv[k]) return rv[k];
  const w = 9 * rv.q, h = rv.img.height, c = woodCanvas(w, h), g = c.getContext('2d'); g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(rv.img, right ? rv.img.width - w : 0, 0, w, h, 0, 0, w, h); g.restore();
  const f = g.createLinearGradient(right ? 0 : w, 0, right ? w : 0, 0); f.addColorStop(0, 'rgba(0,0,0,0.75)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = f; g.fillRect(0, 0, w, h);
  return (rv[k] = c);
}

/** Under everything, graded with the ground for the time of day: the ravine, ferns, mushrooms, the feet of the trees, stumps and fallen trunks. */
function forestUnder(ctx, ox, oy, z, v0, v1) {
  ensureForestArt();
  const V = woodFrame(), F = S.forest, U = WOOD_UI, T = natStill() ? 0 : R.time, inV = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  ctx.save(); ctx.imageSmoothingEnabled = true;
  const rv = woodRavine(V); if (rv.y < v1.y + 1 && rv.y + rv.h > v0.y - 1) ctx.drawImage(rv.img, ox, oy + rv.y * z, S.W * z, rv.h * z);
  if (v0.x < 0 || v1.x > S.W) for (const right of [false, true]) if (right ? v1.x > S.W : v0.x < 0) ctx.drawImage(woodRavinePast(rv, right), right ? ox + S.W * z : ox - 9 * z, oy + rv.y * z, 9 * z, rv.h * z);
  if (z >= 9) for (const [x, y, n, s, t, a] of woodFerns(V)) {
    if (!inV(x, y, 1) || !woodClearTile(t) || woodRoofed(V, x, y)) continue;
    const e = woodPic(n); if (!e) continue;
    const w = U.fern * s; ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.rotate(a + 0.025 * Math.sin(T * 0.9 + x * 1.7 + y)); woodPut(ctx, e, 0, 0, w, w, z, true); ctx.restore();
  }
  F.caps.forEach((t, q) => {
    const [x, y, s, n] = woodCapAt(t); if (!inV(x, y, 1) || !woodCapOn(q) || woodRoofed(V, x, y)) return;
    const e = woodPic('cap-' + n); if (e) woodPut(ctx, e, ox + x * z, oy + y * z, U.cap * s, U.cap * s, z, true);
  });
  for (const k of V.order) if (inV(F.trees[k][0], F.trees[k][1], 4) && !woodRoofed(V, F.trees[k][0], F.trees[k][1])) woodFoot(ctx, k, ox, oy, z, true);
  for (const k of V.order) if (F.st[k] === 2 && inV(F.trees[k][0], F.trees[k][1], FOREST.long + 3)) woodLogDraw(ctx, V, k, ox, oy, z, true);
  ctx.restore();
}
/** Mushroom on tile t: [x, y, size, picture]. */
function woodCapAt(t) { const i = t % S.W, j = (t / S.W) | 0; return [i + 0.5 + (hash2(i, j, 3) - 0.5) * 0.4, j + 0.5 + (hash2(i, j, 4) - 0.5) * 0.4, 0.66 + hash2(i, j, 5) * 0.4, 1 + Math.floor(hash2(i, j, 6) * 2.999)]; }
/** The foot of tree k: its trunk, or its stump once it falls. `from`: only what is above that share of the picture (0..1). */
function woodFoot(ctx, k, ox, oy, z, raw, from = 1) {
  const F = S.forest, [x, y, , sd] = F.trees[k], s = WOOD_UI.foot, tilt = woodTilt(k), fire = woodBurn(k), one = (n, al) => {
    const e = al > 0.01 ? woodPic(n) : null; if (!e) return;
    ctx.save(); ctx.globalAlpha *= al; ctx.translate(ox + x * z, oy + y * z); if (sd % 2) ctx.scale(-1, 1);
    const w = 6 * s * z, h = 7 * s * z, top = (-3.5 - 1.15) * s * z + 0.3 * z, put = (a) => { const m = artMip(a, w * (R.drawScale || 1)); ctx.drawImage(m, 0, 0, m.width, m.height * from, -w / 2, top, w, h * from); };
    if (raw) put(e); else withTod(ctx, e, put);
    ctx.restore();
  };
  const cut = F.st[k] === 2 ? 1 : tilt ? woodEase((tilt.k - 0.04) / 0.1) : 0, b = F.bare[k] ? 1 : fire >= 0 ? woodEase((fire - 0.2) / 0.6) : 0;
  if (cut < 1) { one('base', 1); one('base-burnt', b); }
  one(F.bare[k] ? 'stump-burnt' : 'stump', cut);
}
/** The picture of tree k's fallen trunk: whole, or without the parts that were cut out of it (null: all of it is gone, or it isn't in yet). */
function woodLogPic(V, k) {
  if (V.logs.has(k)) return V.logs.get(k);
  const F = S.forest, e = woodPic(F.bare[k] ? 'log-burnt' : 'log'); if (!e) return null;
  const [x, y] = F.trees[k], c = Math.cos(F.a[k]), s = Math.sin(F.a[k]), D = wood(), L = FOREST.long, has = (d) => { d = clamp(d, 1.25, L - 0.1); const i = Math.floor(x + c * d), j = Math.floor(y + s * d); if (!inMap(i, j)) return true; const t = tIdx(i, j); return D.trunk[t] || F.log[t] !== undefined; };
  const gaps = []; let any = false;
  for (let d = 0, g = null; d <= L + 1.2; d += 0.1) { if (has(d)) { any = any || d > 1.3; g = null; } else if (g) g[1] = d + 0.1; else gaps.push(g = [d, d + 0.1]); }
  let out = null;
  if (any && !gaps.length) out = e;
  else if (any) {
    const w = e.img.width, h = e.img.height, u = w / (14 * WOOD_UI.log), x0 = w * 0.9 / 14, cv = woodCanvas(w, h), g = cv.getContext('2d'); g.drawImage(e.img, 0, 0, w, h);
    const edge = (d, n) => { const l = []; for (let v = 0; v <= h; v += h / 44) l.push([x0 + d * u + (hash2(v | 0, n, k) - 0.5) * u * 0.07, v]); return l; };
    const burnt = F.bare[k], bark = burnt ? '#1d1512' : '#3a2415', face = burnt ? ['#5d4636', '#3a2b22'] : ['#dfb67e', '#a9763f'], ring = burnt ? 'rgba(20,14,10,0.5)' : 'rgba(110,68,34,0.55)';
    for (const [a, b] of gaps) {
      const A = a <= 0.05 ? [[-9, 0], [-9, h]] : edge(a, 1), B = b >= L + 1.1 ? [[w + 9, 0], [w + 9, h]] : edge(b, 2);
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); A.forEach(([p, v], q) => g[q ? 'lineTo' : 'moveTo'](p, v)); for (const [p, v] of B.slice().reverse()) g.lineTo(p, v); g.closePath(); g.fill();
      // (the sawn ends: the trunk's round face, its rings and its rim of bark)
      g.globalCompositeOperation = 'source-over';
      for (const [l, d] of [[A, a], [B, b]]) if (l.length > 2) {
        const hw = Math.max(0.3, 0.86 - 0.066 * d) * u, X = x0 + d * u, Y = h / 2 - 0.37 * u, disc = (m) => { g.beginPath(); g.ellipse(X, Y, hw * 0.30 * m, hw * m, 0, 0, 6.283); }, f = g.createLinearGradient(0, Y - hw, 0, Y + hw);
        f.addColorStop(0, face[0]); f.addColorStop(1, face[1]); g.fillStyle = bark; disc(1.03); g.fill(); g.fillStyle = f; disc(0.9); g.fill();
        g.strokeStyle = ring; g.lineWidth = Math.max(1, u * 0.018); for (const m of [0.74, 0.58, 0.43, 0.29, 0.15]) { disc(m); g.stroke(); }
      }
    }
    out = { img: cv, key: e.key };
  }
  V.logs.set(k, out);
  return out;
}
function woodLogDraw(ctx, V, k, ox, oy, z, raw, long = 1, al = 1) {
  const F = S.forest, e = long < 1 ? woodPic(F.bare[k] ? 'log-burnt' : 'log') : woodLogPic(V, k); if (!e || al <= 0.01) return;
  const [x, y] = F.trees[k], s = WOOD_UI.log, w = 14 * s * z, h = 7 * s * z, put = (a) => ctx.drawImage(artMip(a, w * (R.drawScale || 1)), -w * 0.9 / 14 * long, -h / 2, w * long, h);
  ctx.save(); ctx.globalAlpha *= al; ctx.translate(ox + x * z, oy + y * z); ctx.rotate(F.a[k]); if (raw) put(e); else withTod(ctx, e, put); ctx.restore();
}

/* ------------------------------------------------------------------ the light under the trees */

/** The shade the trees throw (multiplied over the screen) and the sun that comes through (added): made anew when a tree falls or has burned, a step a frame, and faded over. */
function* woodLightMake() {
  const q = 9, F = S.forest, W = S.W * q, H = S.H * q, rn = makeRng(5), up = F.trees.map((t, k) => (F.st[k] === 2 ? 0 : F.bare[k] ? 0.35 : 1));
  const c = woodCanvas(W, H), g = c.getContext('2d'); g.fillStyle = 'rgb(78,102,104)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'multiply';
  F.trees.forEach(([x, y, r], k) => { if (!up[k]) return; const R1 = r * 1.15 * q, l = g.createRadialGradient(x * q, y * q, 0, x * q, y * q, R1), m = (v) => `rgb(${v.map((a) => Math.round(255 - (255 - a) * up[k])).join(',')})`; l.addColorStop(0, m([150, 164, 170])); l.addColorStop(0.75, m([176, 190, 192])); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(x * q - R1, y * q - R1, 2 * R1, 2 * R1); });
  yield null;
  const sun = woodCanvas(W, H), s = sun.getContext('2d'); s.fillStyle = '#fff';
  const blob = (x, y, r) => { s.beginPath(); for (let k = 0; k <= 90; k++) { const a = k / 90 * 6.283, d = r * (0.90 + 0.84 * (fbm(Math.cos(a) * 1.5 + x, Math.sin(a) * 1.5 + y, 9, 3) - 0.5) + 0.32 * (fbm(Math.cos(a) * 5 + x, Math.sin(a) * 5 + y, 12, 2) - 0.5)) * q; s[k ? 'lineTo' : 'moveTo'](x * q + Math.cos(a) * d, y * q + Math.sin(a) * d); } s.fill(); };
  s.globalAlpha = 0.22; for (const t of F.ch) { s.beginPath(); s.arc((t % S.W + 0.5) * q, (((t / S.W) | 0) + 0.5) * q, 0.95 * q, 0, 6.283); s.fill(); }
  s.globalAlpha = 1; for (const [x, y, r] of F.glades) blob(x, y, r + 0.6);
  F.trees.forEach(([x, y, r], k) => { if (up[k] < 1) { s.globalAlpha = up[k] ? 0.4 : 1; blob(x, y, r * 0.92); } });
  for (let k = 0; k < 520; k++) { const x = rn() * S.W, y = rn() * S.H, a = 0.25 + 0.5 * rn(), rx = 0.12 + 0.26 * rn(), ry = 0.10 + 0.2 * rn(), t = rn() * 3; if (fbm(x / 6, y / 6, 33, 2) < 0.45) continue; s.globalAlpha = a; s.beginPath(); s.ellipse(x * q, y * q, rx * q, ry * q, t, 0, 6.283); s.fill(); }
  s.globalAlpha = 1; s.globalCompositeOperation = 'source-in'; s.fillStyle = 'rgb(255,232,188)'; s.fillRect(0, 0, W, H);
  yield null;
  g.globalCompositeOperation = 'lighter'; for (const [b, a] of [[0.14, 0.62], [0.7, 0.26], [2.4, 0.20]]) { g.globalAlpha = a; woodBlur(g, sun, 0, 0, W, H, b * q); } g.globalAlpha = 1;
  yield null;
  // The shafts: the sun's patches smeared the way it falls, in streaks.
  const gr = woodCanvas(W, H), gg = gr.getContext('2d'), I = gg.createImageData(W, H), tab = new Uint8Array(Math.ceil((W * 0.8 + H * 0.6) * 2) + 2);
  for (let k = 0; k < tab.length; k++) tab[k] = 255 * clamp((fbm(k / 2 / q * 1.5, 3, 5, 3) - 0.40) * 5, 0, 1);
  for (let y = 0, o = 3; y < H; y++) for (let x = 0; x < W; x++, o += 4) I.data[o] = tab[((x * 0.8 + y * 0.6) * 2) | 0];
  gg.putImageData(I, 0, 0); gg.globalCompositeOperation = 'source-in'; gg.drawImage(sun, 0, 0);
  yield null;
  const bm = woodCanvas(W, H), b = bm.getContext('2d'); b.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 46; k++) { const d = k / 46 * 6.5 * q; b.globalAlpha = 0.05 * (1 - k / 46) ** 1.4; b.drawImage(gr, -0.6 * d, -0.8 * d); }
  b.globalAlpha = 0.3; woodBlur(b, sun, 0, 0, W, H, 0.22 * q);
  return { shade: c, sun: bm };
}
function woodShine(V) {
  const F = S.forest, key = F.st.map((s, k) => (s === 2 ? 2 : F.bare[k])).join(''), L = V.light || (V.light = { key: '', cur: null, old: null, mix: 1, gen: null, next: '' });
  if (!L.cur) { const g = woodLightMake(); let s; do s = g.next(); while (!s.done); L.cur = s.value; L.key = key; }
  if (L.key !== key && !L.gen && L.mix >= 1) { L.gen = woodLightMake(); L.next = key; }
  if (L.gen) { const s = L.gen.next(); if (s.done) { L.old = L.cur; L.cur = s.value; L.mix = 0; L.key = L.next; L.gen = null; } }
  else if (L.mix < 1) { L.mix = Math.min(1, L.mix + V.dt / 1.1); if (L.mix >= 1) L.old = null; }
  return L;
}
/** Lay the shade over everything drawn so far, with what lights it: the mushrooms, robots' lamps, buildings and fires. */
function woodShadeDraw(ctx, V, ox, oy, z, inV) {
  const L = woodShine(V), F = S.forest, qx = 6, W = Math.ceil(R.w / qx), H = Math.ceil(R.h / qx), D = V.buf && V.buf.width === W && V.buf.height === H ? V.buf : (V.buf = woodCanvas(W, H)), g = D.getContext('2d'), night = fxNight(), T = natStill() ? 0 : R.time;
  const all = (c, a) => { g.globalAlpha = a; g.drawImage(c, ox / qx, oy / qx, S.W * z / qx, S.H * z / qx); };
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = 'rgb(78,102,104)'; g.fillRect(0, 0, W, H);
  if (L.old) all(L.old.shade, 1);
  all(L.cur.shade, L.old ? L.mix : 1);
  if (night > 0.01) { g.globalAlpha = 0.85 * night; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); } // (the night's own dark is on it already)
  g.globalCompositeOperation = 'lighter';
  const at = (x, y, r, rgb, a) => { if (a < 0.01 || !inV(x, y, r)) return; g.globalAlpha = Math.min(1, a); g.drawImage(woodGlow(rgb), (ox + (x - r) * z) / qx, (oy + (y - r) * z) / qx, 2 * r * z / qx, 2 * r * z / qx); };
  F.caps.forEach((t, q) => { if (woodCapOn(q)) { const [x, y, s] = woodCapAt(t), k = V.cap[q]; at(x, y, 1.6 * s + 1.5 * k, '70,235,225', 0.8 * k); } });
  for (const b of S.buildings) if (!b.dead && !seaUnseen(b)) { const c = bCentre(b), u = woodCov(tIdx(clamp(Math.floor(c.x), 0, S.W - 1), clamp(Math.floor(c.y), 0, S.H - 1))); at(c.x, c.y, 3, '255,214,160', u ? 0.6 : 0.14); }
  for (const u of S.bots) if (!u.dead && !u.inside && !u.under && !seaUnseen(u)) { const f = u.rface ?? u.face ?? 0; at(u.x + Math.cos(f) * 0.9, u.y + Math.sin(f) * 0.9, 2.3, '255,232,190', 0.7); at(u.x, u.y, 1.3, '225,232,230', 0.8); }
  for (let k = 0; k < F.fire.length; k++) if (F.fire[k]) { const [x, y, r] = F.trees[k], b = woodBurn(k); at(x, y - 0.5, r * 1.9, '255,140,50', 1.1 * woodEase(b * 9) * (1 - 0.8 * woodEase((b - 0.75) / 0.25)) * (0.9 + 0.1 * Math.sin(T * 9 + k) * Math.sin(T * 5.3 + k))); }
  for (const f of S.fx) if (f.type === 'boom' || f.type === 'flame' || f.type === 'muzzle' || f.type === 'fire') if (f.t >= 0 && f.t < f.life) at(f.x, f.y, f.type === 'boom' ? 2.2 + 2 * (f.r || 0.5) : 1.8, '255,176,90', 0.9 * (1 - f.t / f.life));
  g.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(D, 0, 0, W * qx, H * qx);
  ctx.globalCompositeOperation = 'lighter';
  const day = (1 - night) * WOOD_UI.sun; if (day > 0.01) { if (L.old) { ctx.globalAlpha = day * (1 - L.mix); ctx.drawImage(L.old.sun, ox, oy, S.W * z, S.H * z); } ctx.globalAlpha = day * (L.old ? L.mix : 1) * (0.96 + 0.04 * Math.sin(T * 0.6)); ctx.drawImage(L.cur.sun, ox, oy, S.W * z, S.H * z); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

/* ------------------------------------------------------------------ over everything: the light, the treetops */

function forestOver(ctx, ox, oy, z, v0, v1) {
  const V = woodView(), F = S.forest, U = WOOD_UI, T = natStill() ? 0 : R.time, inV = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  ctx.save(); ctx.imageSmoothingEnabled = true;
  // Trunks stand in front of what is behind them.
  for (const k of V.order) { const [x, y] = F.trees[k]; if (F.st[k] === 2 || !inV(x, y, 4) || !S.bots.some((u) => !u.dead && !u.inside && Math.abs(u.x - x) < 1.4 && u.y < y - 0.9 && u.y > y - 3)) continue; woodFoot(ctx, k, ox, oy, z, false, 0.42); }
  woodShadeDraw(ctx, V, ox, oy, z, inV);
  // The mushrooms' own light.
  ctx.globalCompositeOperation = 'lighter';
  F.caps.forEach((t, q) => {
    const [x, y, s, n] = woodCapAt(t), a = V.cap[q]; if (!inV(x, y, 2) || !woodCapOn(q) || woodRoofed(V, x, y)) return;
    const e = woodPic(`cap-${n}-light`), w = U.cap * s * z; if (e) { ctx.globalAlpha = Math.min(1, 0.95 * a + 0.06); ctx.drawImage(artMip(e, w * (R.drawScale || 1)), ox + x * z - w / 2, oy + y * z - w / 2, w, w); }
    const r = (0.7 + 0.8 * a) * z; ctx.globalAlpha = 0.4 * a; ctx.drawImage(woodGlow('50,205,198'), ox + x * z - r, oy + y * z - r, 2 * r, 2 * r);
  });
  if (T && z >= 20 && !natSaver()) woodMoths(ctx, V, ox, oy, z, inV, T);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  for (let k = 0; k < F.st.length; k++) if (F.st[k] === 1) woodMarkFall(ctx, k, ox, oy, z, T);
  // The woods go on past the edge of the map, into the haze.
  for (const [k, x, y, d] of woodPast(V)) if (F.st[k] === 0 && inV(x, y - U.up, 6)) {
    const [, , r, sd] = F.trees[k], n = 1 + (sd + 2) % 5, e = woodPic('crown-' + n), dk = woodDark('crown-' + n), w = r * 2 * U.pic; if (!e) continue;
    ctx.globalAlpha = 0.55 * d; ctx.drawImage(dk.img, ox + (x + 0.35 - w * 0.56) * z, oy + (y - 0.35 - w * 0.56) * z, w * 1.12 * z, w * 1.12 * z); ctx.globalAlpha = d; woodPut(ctx, e, ox + x * z, oy + (y - U.up) * z, w, w, z);
  }
  ctx.globalAlpha = 1;
  // The treetops, the further up the screen the earlier.
  for (const k of V.order) if (F.st[k] === 0 && inV(F.trees[k][0], F.trees[k][1] - U.up, F.trees[k][2] * 1.3)) woodCrown(ctx, V, k, ox, oy, z, T);
  for (const k of V.order) if (F.st[k] !== 0 && inV(F.trees[k][0], F.trees[k][1], FOREST.long + 6)) woodFalling(ctx, V, k, ox, oy, z, T);
  for (const k of V.order) if (F.fire[k] && inV(F.trees[k][0], F.trees[k][1] - 2, F.trees[k][2] + 5)) woodFlames(ctx, k, ox, oy, z, T);
  if (T && z >= 20 && !natSaver()) woodNeedles(ctx, ox, oy, z, T);
  if (typeof woodAimDraw === 'function' && !R.clean) woodAimDraw(ctx, ox, oy, z); // (an order being aimed: js/forest-orders-ui.js)
  if (z >= 17 && !R.clean) woodTags(ctx, inV, ox, oy, z);
  ctx.restore();
  hideLetGo(); // (the panel of an enemy that goes out of sight closes: js/ocean-hide-ui.js)
}
/** By each group of your robots under the trees: how many are hidden, and how many an enemy can see. (In a game being watched, everyone's.) */
function woodTags(ctx, inV, ox, oy, z) {
  const at = [];
  for (const u of S.bots) {
    if (u.khT === undefined || u.dead || (u.owner !== ME && !(typeof UI !== 'undefined' && UI.watch)) || !inV(u.x, u.y, 2)) continue;
    let g = at.find((q) => q.o === u.owner && dist2(q.x / q.n, q.y / q.n, u.x, u.y) < 9);
    if (!g) at.push(g = { o: u.owner, x: 0, y: 0, n: 0, hid: 0, low: -Infinity });
    g.x += u.x; g.y += u.y; g.n++; g.low = Math.max(g.low, u.y); if (u.kh === 1) g.hid++;
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `600 ${Math.max(10, Math.min(15, Math.round(z * 0.27)))}px ${typeof FONT === 'string' ? FONT : 'sans-serif'}`;
  for (const g of at) {
    const seen = g.n - g.hid, says = !seen ? (g.n > 1 ? `${g.n} hidden` : 'hidden') : !g.hid ? (g.n > 1 ? `${g.n} seen` : 'seen') : `${g.hid} hidden, ${seen} seen`, w = ctx.measureText(says).width, h = Math.max(13, Math.min(20, z * 0.36)), X = ox + (g.x / g.n) * z, Y = oy + (g.low + 0.62) * z;
    ctx.fillStyle = 'rgba(8,18,14,0.72)'; ctx.beginPath(); ctx.roundRect(X - w / 2 - 6, Y - h / 2, w + 12, h, h / 2); ctx.fill(); ctx.fillStyle = seen ? '#ffc38a' : '#a9e4c4'; ctx.fillText(says, X, Y + 0.5);
  }
}
/** The trees past the map's edge, its own mirrored there as the land is (natureOffMap): [tree, x, y, how much of it shows]. */
function woodPast(V) {
  if (V.past) return V.past;
  const W = S.W, H = S.H, far = 10, out = [], put = (k, x, y) => { const d = Math.max(-x, x - W, -y, y - H); if (d > 0.5 && d < far && !out.some((o) => dist2(o[1], o[2], x, y) < 20) && !S.forest.trees.some((q) => dist2(q[0], q[1], x, y) < 20)) out.push([k, x, y, clamp(1.05 - d / far, 0, 0.9)]); };
  S.forest.trees.forEach(([x, y], k) => { for (const X of [x, -x, 2 * W - x]) for (const Y of [y, -y, 2 * H - y]) if (X !== x || Y !== y) put(k, X, Y); });
  return (V.past = out.sort((a, b) => a[2] - b[2]));
}
/** Tree k's crown, standing. */
function woodCrown(ctx, V, k, ox, oy, z, T) {
  const F = S.forest, U = WOOD_UI, [x, y, r, sd] = F.trees[k], n = 1 + sd % 5, w = r * 2 * U.pic, o = V.open[k], fire = woodBurn(k), bare = F.bare[k];
  const cx = ox + (x + 0.05 * Math.sin(T * 0.6 + k)) * z, cy = oy + (y - U.up + 0.035 * Math.sin(T * 0.47 + k * 2)) * z, turn = ((sd * 5) % 7 - 3) * 0.09 + 0.012 * Math.sin(T * 0.5 + k * 1.3);
  const dead = 'bare-' + (1 + sd % 2), gone = bare ? 1 : fire >= 0 ? woodEase((fire - 0.42) / 0.42) : 0, leaf = 1 - gone, dim = fxNight();
  const dk = woodDark('crown-' + n), sh = (al, dx, dy, m) => { if (dk && al > 0.01) { ctx.globalAlpha = al; ctx.drawImage(dk.img, cx + (dx - w * m / 2) * z, cy + (dy - w * m / 2) * z, w * m * z, w * m * z); } };
  sh((0.62 - 0.5 * o) * leaf, 0.35, 0.55, 1.12); // (its shadow on the treetops beside it)
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(turn);
  if (gone > 0) { const e = woodPic(dead); if (e) { ctx.globalAlpha = gone * (1 - 0.45 * o); woodPut(ctx, e, 0, 0, w, w, z); } }
  if (leaf > 0) {
    const full = woodPic('crown-' + n), thin = o > 0.01 ? woodOpen(n) : null;
    if (thin) { ctx.globalAlpha = leaf; woodPut(ctx, thin, 0, 0, w, w, z); }
    if (full && o < 0.99) { ctx.globalAlpha = leaf * (1 - o); woodPut(ctx, full, 0, 0, w, w, z); }
    if (full && dim > 0.02 && o < 0.99) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.09 * dim * leaf * (1 - o); woodPut(ctx, full, 0, 0, w, w, z, true); ctx.globalCompositeOperation = 'source-over'; } // (the Ring's light on it at night)
  }
  ctx.restore();
  if (fire >= 0) sh((1 - o) * leaf * 0.6 * woodEase(fire / 0.35), 0, 0, 1); // (burning, it chars)
  ctx.globalAlpha = 1;
}
/** Tree k on its way down, and just after: the trunk swings over, its crown in eight layers strung out along it. */
function woodFalling(ctx, V, k, ox, oy, z, T) {
  const F = S.forest, U = WOOD_UI, [x, y, r, sd] = F.trees[k], tilt = woodTilt(k), age = tilt ? 0 : V.now - F.t[k], a = F.a[k], c = Math.cos(a), s = Math.sin(a), n = 1 + sd % 5, bare = F.bare[k];
  if (!tilt && age > 0.75) return;
  const th = (tilt ? tilt.k : 1) * Math.PI / 2, si = Math.sin(th), co = Math.cos(th), jig = tilt ? tilt.shake * 0.05 : 0, jx = jig * Math.sin(T * 31), jy = jig * Math.sin(T * 27 + 1), w = r * 2 * U.pic, gone = tilt ? 0 : woodEase(age / 0.7), L = FOREST.long;
  if (tilt && si > 0.1) woodLogDraw(ctx, V, k, ox, oy, z, false, Math.max(0.05, si), woodEase((si - 0.1) / 0.25)); // (the trunk; on the ground it is drawn there)
  else if (!tilt) woodLogDraw(ctx, V, k, ox, oy, z, false, 1, 1 - gone);
  const dk = woodDark('crown-' + n), put = (h, m, e, sx, sy, sw, sh, al) => { // (a picture of the crown h tiles up the trunk, flattened the way it falls)
    ctx.save(); ctx.globalAlpha = al; ctx.translate(ox + (x + jx + c * h * si) * z, oy + (y + jy + s * h * si - U.up * co) * z); ctx.rotate(a); ctx.scale(Math.max(co, 0.36), 1 - 0.12 * si); ctx.rotate(-a);
    ctx.drawImage(e, sx, sy, sw, sh, -w * m * z / 2, -w * m * z / 2, w * m * z, w * m * z); ctx.restore();
  };
  if (dk) { ctx.save(); ctx.globalAlpha = 0.5 * (1 - gone); ctx.translate(ox + (x + c * L * 0.62 * si + 0.4 * co) * z, oy + (y + s * L * 0.62 * si + 0.5 * co - U.up * co + 0.3) * z); ctx.rotate(a); ctx.scale(Math.max(co, 0.75), 1); ctx.drawImage(dk.img, -w * 0.55 * z, -w * 0.5 * z, w * 1.1 * z, w * z); ctx.restore(); }
  if (bare) { const e = woodPic('bare-' + (1 + sd % 2)); if (e) withTod(ctx, e, (p) => { const m = artMip(p, w * z); for (const h of [0.45, 0.7, 0.95]) put(h * L * si, 1 - 0.5 * (h - 0.45), m, 0, 0, m.width, m.height, (h < 0.5 ? 1 : si) * (1 - gone) * ctx.globalAlpha); }); }
  else {
    const e = woodPic('fall'), full = woodPic('crown-' + n), split = woodEase((si - 0.06) / 0.3), ga = ctx.globalAlpha;
    if (e && split > 0) withTod(ctx, e, (p) => { const m = p.img, q = m.width / 4, al = ctx.globalAlpha; for (let h = 0; h < 8; h++) put(L * (0.36 + 0.62 * h / 7), 1, m, (h % 4) * q, (h >> 2) * q, q, q, al * Math.min(1, split * 2) * (1 - gone)); });
    ctx.globalAlpha = ga;
    if (full && split < 1) withTod(ctx, full, (p) => { const m = artMip(p, w * z * (R.drawScale || 1)); put(L * 0.6, 1, m, 0, 0, m.width, m.height, ctx.globalAlpha * (1 - split)); });
  }
  ctx.globalAlpha = 1;
}
/** Where tree k is about to come down: the strip it will hit, marked on the ground, its dashes quicker as it comes. */
function woodMarkFall(ctx, k, ox, oy, z, T) {
  const F = S.forest, left = clamp(F.t[k] - WOOD_V.now, 0, FOREST.creak), [x, y] = F.trees[k], on = 0.75 + 0.25 * Math.sin((FOREST.creak - left) * (5 + 8 * (1 - left / FOREST.creak)));
  ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.rotate(F.a[k]); woodStripShape(ctx, z, on, '255,160,76', T); ctx.restore();
}
/** That strip's shape, from the trunk at (0, 0) along x. */
function woodStripShape(ctx, z, on, rgb, T) {
  const x = 0.6 * z, w = (FOREST.long - 0.4) * z, h = FOREST.wide * z;
  ctx.beginPath(); ctx.roundRect(x, -h / 2, w, h, z * 0.4); ctx.fillStyle = `rgba(${rgb},${(0.17 * on).toFixed(3)})`; ctx.fill();
  ctx.strokeStyle = `rgba(${rgb},${(0.95 * on).toFixed(3)})`; ctx.lineWidth = Math.max(1.6, z * 0.06); ctx.setLineDash([z * 0.34, z * 0.2]); ctx.lineDashOffset = -T * z * 0.5; ctx.stroke(); ctx.setLineDash([]);
  ctx.lineWidth = Math.max(1.8, z * 0.08); ctx.lineCap = 'round'; ctx.beginPath(); for (const q of [0.28, 0.5, 0.72]) { const X = x + w * q, d = z * 0.36; ctx.moveTo(X - d, -d); ctx.lineTo(X, 0); ctx.lineTo(X - d, d); } ctx.stroke();
}
/** Tree k burning: tongues of flame over its crown, from where it caught to all of it, embers and smoke. */
function woodFlames(ctx, k, ox, oy, z, T) {
  const [x, y, r, sd] = S.forest.trees[k], b = woodBurn(k), age = b * FOREST.burn, live = woodEase(age / 5) * (1 - woodEase((b - 0.82) / 0.18)), cy = y - WOOD_UI.up, from = (sd * 2.4) % 6.283, saver = natSaver(), N = saver ? 26 : 64;
  if (live <= 0.01) return;
  const L = []; for (let q = 0; q < N; q++) { const a = q * 2.39996 + hash2(q, k, 1) * 0.5, u = (q + 0.5) / N, d = Math.sqrt(u) * r * 0.95, X = Math.cos(a) * d, Y = Math.sin(a) * d, late = (1 - (Math.cos(from) * X + Math.sin(from) * Y) / r) * 4.5 + hash2(q, k, 5) * 2, g = woodEase((age - late) / 2.5) * (1 - woodEase((age - FOREST.burn * (0.62 + 0.3 * hash2(q, k, 6))) / 6)); if (g > 0.02) L.push([X, Y - 0.1, (0.5 + 0.8 * hash2(q, k, 3) ** 1.6) * g, q]); }
  L.sort((p, q) => p[1] - q[1]);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  { const R1 = r * 1.45 * z; ctx.globalAlpha = 0.42 * live * (0.92 + 0.08 * Math.sin(T * 11 + k)); ctx.drawImage(woodGlow('255,104,28'), ox + x * z - R1, oy + cy * z - R1, 2 * R1, 2 * R1); }
  for (const [X, Y, s, q] of L) {
    const im = woodFlamePic(q % 6), fl = 0.82 + 0.18 * Math.sin(T * (7 + q % 5) + q * 1.9) + 0.1 * Math.sin(T * 17 + q), h = s * 2.7 * fl * z, w = s * 1.9 * z;
    ctx.globalAlpha = 0.8; ctx.save(); ctx.translate(ox + (x + X) * z, oy + (cy + Y) * z); ctx.transform(1, 0, 0.16 * Math.sin(T * 3.1 + q) + 0.12, 1, 0, 0); ctx.drawImage(im, -w / 2, -h * 0.82, w, h); ctx.restore();
  }
  for (let q = 0, n = saver ? 8 : 26; q < n; q++) { const u = (T * (0.28 + 0.2 * hash2(q, k, 7)) + hash2(q, k, 8)) % 1, X = x + (hash2(q, k, 9) - 0.5) * r * 1.6 + u * 1.6 + 0.2 * Math.sin(T * 4 + q), Y = cy + (hash2(q, k, 10) - 0.5) * r * 1.4 - u * 3.4, s = Math.max(1, z * 0.035 * (1.2 - u)); ctx.globalAlpha = live * (1 - u) * 0.9; ctx.fillStyle = q % 3 ? 'rgb(255,168,74)' : 'rgb(255,226,150)'; ctx.fillRect(ox + X * z, oy + Y * z, s, s); }
  ctx.globalCompositeOperation = 'source-over';
  const p = woodSmoke(); for (let q = 0, n = saver ? 7 : 18; q < n; q++) { const u = (T * 0.075 + q / n) % 1, X = x + (hash2(q, k, 11) - 0.5) * r * 1.2 * (1 + u) + 0.5 + u * 5, Y = cy - 0.8 + (hash2(q, k, 12) - 0.5) * r * 0.9 - u * 5.5, R1 = (0.9 + 2.3 * u) * z; ctx.globalAlpha = live * 0.75 * Math.min(1, u * 5) * (1 - u); ctx.drawImage(p, ox + X * z - R1, oy + Y * z - R1, 2 * R1, 2 * R1); }
  ctx.restore();
}
/** A sheet of flame (n: which of six): thin licks leaning together over the glow they throw, their feet lost in it a fifth up the picture. */
function woodFlamePic(n) {
  return woodMade('flame-' + n, 128, 176, (g) => {
    const r = g.createRadialGradient(64, 128, 0, 64, 128, 48); for (const [a, v] of [[0, 0.42], [0.45, 0.2], [1, 0]]) r.addColorStop(a, `rgba(255,84,14,${v})`); g.fillStyle = r; g.fillRect(14, 78, 100, 98);
    g.globalCompositeOperation = 'lighter';
    for (let m = 0; m < 13; m++) {
      const f = (m % 7) / 6 - 0.5, x = 64 + f * 74 + (hash2(n, m, 21) - 0.5) * 12, up = (1 - 2.2 * f * f) * (0.62 + 0.38 * hash2(n, m, 22)), h = (m < 7 ? 128 : 78) * up, w = h * (m < 7 ? 0.125 : 0.15) + 3, y = 148 - 10 * hash2(n, m, 24), lean = (0.10 + 0.5 * (hash2(n, m, 23) - 0.45) - f * 0.35) * h, bend = (hash2(n, m, 25) - 0.5) * w * 2.6;
      for (const [k, al, cols] of [[1, 0.42, ['255,112,24', '255,72,12', '200,34,8']], [0.55, 0.42, ['255,196,84', '255,142,40', '255,90,20']]]) {
        const W = w * k, H = h * (k === 1 ? 1 : 0.68), L = lean * (k === 1 ? 1 : 0.6), c = g.createLinearGradient(0, y, 0, y - H);
        c.addColorStop(0, `rgba(${cols[0]},0)`); c.addColorStop(0.38, `rgba(${cols[0]},${al})`); c.addColorStop(0.62, `rgba(${cols[1]},${al * 0.8})`); c.addColorStop(1, `rgba(${cols[2]},0)`); g.fillStyle = c;
        g.beginPath(); g.moveTo(x - W * 0.7, y); g.bezierCurveTo(x - W * 1.5 + bend * 0.4, y - H * 0.34, x - W * 0.2 + bend, y - H * 0.6, x + L, y - H); g.bezierCurveTo(x + W * 0.9 + bend, y - H * 0.6, x + W * 1.4 + bend * 0.4, y - H * 0.3, x + W * 0.7, y); g.closePath(); g.fill();
      }
    }
  }).img;
}
/** A puff of the smoke of burning trees. */
function woodSmoke() { return woodMade('smoke', 96, 96, (g) => { for (let k = 0; k < 9; k++) { const x = 48 + (hash2(k, 1, 23) - 0.5) * 36, y = 48 + (hash2(k, 2, 23) - 0.5) * 36, r = 18 + 14 * hash2(k, 3, 23), v = Math.round(46 + 34 * hash2(k, 4, 23)), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${v},${v - 4},${v - 8},0.42)`); q.addColorStop(1, `rgba(${v},${v - 4},${v - 8},0)`); g.fillStyle = q; g.fillRect(0, 0, 96, 96); } }).img; }
/** Moths round the mushrooms something woke. */
function woodMoths(ctx, V, ox, oy, z, inV, T) {
  const F = S.forest; let n = 0;
  for (let q = 0; q < V.cap.length && n < 40; q++) {
    const a = V.cap[q]; if (a < 0.45 || !woodCapOn(q)) continue;
    const [x, y] = woodCapAt(F.caps[q]); if (!inV(x, y, 1)) continue;
    for (let m = 0; m < 2; m++, n++) {
      const p = T * (1.5 + 0.5 * hash2(q, m, 31)) + 6 * hash2(q, m, 32), X = ox + (x + Math.cos(p) * (0.45 + 0.2 * Math.sin(p * 0.7)) + 0.1 * Math.sin(p * 3.1)) * z, Y = oy + (y - 0.3 + Math.sin(p * 1.3) * 0.32) * z, f = 0.35 + 0.65 * Math.abs(Math.sin(T * 19 + q + m)), s = z * 0.05;
      ctx.globalAlpha = 0.85 * a; ctx.fillStyle = 'rgb(206,240,226)'; ctx.beginPath(); ctx.ellipse(X - s * f, Y, s * f, s * 0.75, -0.5, 0, 7); ctx.ellipse(X + s * f, Y, s * f, s * 0.75, 0.5, 0, 7); ctx.fill();
    }
  }
}
/** Needles sinking out of the treetops. */
function woodNeedles(ctx, ox, oy, z, T) {
  const n = 26, W = R.w / z + 4, H = R.h / z + 4, x0 = -ox / z - 2, y0 = -oy / z - 2, L = Math.max(2.5, z * 0.07);
  ctx.lineWidth = Math.max(1, z * 0.018); ctx.strokeStyle = 'rgba(196,186,132,0.5)'; ctx.beginPath();
  for (let q = 0; q < n; q++) { const a = hash2(q, 1, 41), b = hash2(q, 2, 41), m = (v, w) => ((v % w) + w) % w, X = x0 + m(a * 97 + T * 0.10 + 0.3 * Math.sin(T * 0.8 + q) - x0, W), Y = y0 + m(b * 83 + T * (0.22 + 0.12 * a) - y0, H), t = T * (0.7 + a) + q; ctx.moveTo(ox + X * z - Math.cos(t) * L, oy + Y * z - Math.sin(t) * L * 0.6); ctx.lineTo(ox + X * z + Math.cos(t) * L, oy + Y * z + Math.sin(t) * L * 0.6); }
  ctx.stroke();
}

/* ------------------------------------------------------------------ effects, the minimap */

/** The game's effects of this map (S.fx): a tree hitting the ground, a trunk giving way. True if f is one of them. */
function woodFx(ctx, f, x, y, z, k) {
  if (f.type !== 'treefall' && f.type !== 'logbreak') return false;
  if (k >= 1) return true;
  const puff = fxPuff(), sd = f.seed || f.k || 0; ctx.save();
  if (f.type === 'treefall') {
    const a = S.forest.a[f.k] || 0, c = Math.cos(a), s = Math.sin(a), q1 = Math.sqrt(k), L = FOREST.long;
    for (let i = 0, n = fxCount(44); i < n; i++) { const d = 0.8 + hash2(i, sd, 51) * (L - 0.6), side = (i % 2 ? 1 : -1) * (0.3 + (0.9 + 2.3 * hash2(i, sd, 52)) * q1), R1 = (0.45 + 1.25 * q1 * (0.6 + 0.6 * hash2(i, sd, 53))) * z; ctx.globalAlpha = 0.5 * Math.min(1, k * 12) * (1 - k) ** 1.3; ctx.drawImage(puff, x + (c * d - s * side) * z - R1, y + (s * d + c * side - 0.5 * k) * z - R1, 2 * R1, 2 * R1); }
    ctx.lineWidth = Math.max(1, z * 0.03); // (needles and bark thrown up)
    for (const [col, m] of [['rgb(96,118,62)', 0], ['rgb(58,78,46)', 1], ['rgb(132,92,58)', 2]]) { ctx.strokeStyle = col; ctx.globalAlpha = clamp(2.2 * (1 - k), 0, 1); ctx.beginPath(); for (let i = m, n = fxCount(120); i < n; i += 3) { const d = 1.5 + hash2(i, sd, 54) * L, side = (i % 2 ? 1 : -1) * (0.4 + 3.1 * hash2(i, sd, 55)) * (1 - (1 - k) ** 2.4), up = Math.sin(Math.PI * Math.min(1, k * (1.3 + 0.7 * hash2(i, sd, 56)))) * (0.5 + 1.3 * hash2(i, sd, 57)), t = i + k * 14 * (hash2(i, sd, 58) - 0.5), l = z * 0.09, X = x + (c * d - s * side) * z, Y = y + (s * d + c * side - up) * z; ctx.moveTo(X - Math.cos(t) * l, Y - Math.sin(t) * l); ctx.lineTo(X + Math.cos(t) * l, Y + Math.sin(t) * l); } ctx.stroke(); }
  } else {
    for (let i = 0; i < 9; i++) { const a = 6.283 * hash2(i, sd, 61), d = (0.2 + 1.1 * hash2(i, sd, 62)) * Math.sqrt(k), R1 = (0.35 + 0.8 * k) * z; ctx.globalAlpha = 0.45 * (1 - k); ctx.drawImage(puff, x + Math.cos(a) * d * z - R1, y + (Math.sin(a) * d * 0.8 - 0.3 * k) * z - R1, 2 * R1, 2 * R1); }
    ctx.strokeStyle = 'rgb(168,118,74)'; ctx.lineWidth = Math.max(1.2, z * 0.05); ctx.globalAlpha = clamp(2.5 * (1 - k), 0, 1); ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = 6.283 * hash2(i, sd, 63), d = (0.3 + 1.4 * hash2(i, sd, 64)) * (1 - (1 - k) ** 2), up = Math.sin(Math.PI * Math.min(1, k * 1.5)) * 0.9 * hash2(i, sd, 65), t = i + k * 9, l = z * 0.1, X = x + Math.cos(a) * d * z, Y = y + (Math.sin(a) * d * 0.8 - up) * z; ctx.moveTo(X - Math.cos(t) * l, Y - Math.sin(t) * l); ctx.lineTo(X + Math.cos(t) * l, Y + Math.sin(t) * l); } ctx.stroke();
  }
  ctx.restore();
  return true;
}
/** Tile t's colour on the minimap: treetops, the ravine, fallen trunks. */
function woodMiniColor(t, c) {
  const F = S.forest, D = wood();
  if (F.log[t] !== undefined) return [138, 98, 64];
  if (S.terrain[t] === T_CHASM) return [16, 24, 26];
  if (D.cov[t] > 0) return D.hot[t] ? [214, 104, 40] : [42, 70, 48];
  return S.terrain[t] === T_ROCK ? [92, 66, 46] : c;
}

/* ------------------------------------------------------------------ its pictures in the menus */

/** The map picker's little picture (drawShapeThumb): the ravine with its two crossings, deposits in the glades, and the treetops. */
function forestThumb(D) {
  const { ctx, x0, y0, mw, mh, U, X, Y, line } = D, O = FOREST, turn = (L) => L.map(([u, v]) => [1 - u, 1 - v]);
  const mid = (u) => 0.5 + O.ravine.slope * (u - 0.5) * 0.66 + Math.sin((u - 0.5) * 8.8) * 0.036, cut = Array.from({ length: 13 }, (_, k) => [k / 12, mid(k / 12)]);
  ctx.fillStyle = '#5f7a45'; ctx.fillRect(x0, y0, mw, mh);
  line(cut, '#7d8f5a', Math.max(2, mh * 0.075)); line(cut, '#131c1c', Math.max(1.5, mh * 0.055));
  for (const P of [O.bridges[0][0], 1 - O.bridges[0][0]]) line([[P, mid(P) - 0.045], [P, mid(P) + 0.045]], '#6f8a50', Math.max(2, mw * 0.08));
  const dot = (u, v, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(u), Y(v), Math.max(1, U * 0.032), 0, 7); ctx.fill(); };
  // (the trees keep off the bases, the open glades and the crossings, as on the map itself)
  const at = [[0.06, 0.56], [0.36, 0.585], [0.72, 0.555], [0.93, 0.59], [0.27, 0.66], [0.44, 0.7], [0.78, 0.67], [0.92, 0.73], [0.05, 0.77], [0.6, 0.77], [0.55, 0.9], [0.68, 0.92], [0.92, 0.93], [0.07, 0.92], [0.45, 0.985]];
  for (const L of [at, turn(at)]) for (const [k, [u, v]] of L.entries()) {
    const r = U * (0.082 + (k % 3) * 0.008), x = X(u), y = Y(v);
    ctx.fillStyle = 'rgba(8,16,10,0.45)'; ctx.beginPath(); ctx.arc(x + r * 0.18, y + r * 0.24, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#1f4a30'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#35693f'; ctx.beginPath(); ctx.arc(x - r * 0.16, y - r * 0.18, r * 0.62, 0, 7); ctx.fill();
  }
  for (const [u, v, k] of [[0.8, 0.83, 0], [0.13, 0.665, 1], [0.6, 0.665, 0]]) for (const [a, b] of [[u, v], [1 - u, 1 - v]]) { dot(a, b, THUMB.res[k + 1]); dot(a + 0.05, b + 0.012, THUMB.res[k + 1]); }
}
/** The treetops over the planet's preview (renderPreview): `m` the map as generateMap made it, `s` pixels a tile. */
function forestPreview(g, m, s) {
  for (const [x, y, r] of m.forest.trees) {
    g.fillStyle = 'rgba(24,58,36,0.6)'; g.beginPath(); g.arc(x * s, y * s, r * s, 0, 7); g.fill();
    g.fillStyle = 'rgba(66,116,66,0.4)'; g.beginPath(); g.arc((x - r * 0.18) * s, (y - r * 0.2) * s, r * 0.6 * s, 0, 7); g.fill();
    g.fillStyle = 'rgba(120,78,48,0.95)'; g.beginPath(); g.arc(x * s, y * s, 0.7 * s, 0, 7); g.fill();
  }
}

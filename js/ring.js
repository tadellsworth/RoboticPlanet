'use strict';
/*
 * Terrafall — The Ring's look (SHAPE_PRESETS asteroids, ringMap in js/world.js): the space behind the asteroids.
 * Looks only: nothing here reads or changes anything the game decides, so it may use Math.random and the real clock.
 *
 *   - ringSpace: what shows where there is no ground (the map is drawn over it, its void tiles left clear): high orbit
 *     round Ithaca I, among the Ring's rocks (ART_GUIDE.md: Batch 40, "Shadow pass"). Painted pictures (art/ring/, made
 *     by tools/ringsky/ringsky.py):
 *       the far layer: the deep sky (the galaxy's band, faint nebulae, a grain of far stars) with two tiles of brighter
 *       stars drawn crisp in code; Corvane, its glare and spikes; Ithaca I with the Ring round it, and Argos. The rocks go
 *       round through the planet's shadow once a day, so the backdrop follows the day: by day Corvane stands clear and
 *       the planet is lit gibbous; at dusk the star sinks to its limb and the planet thins to a crescent; at night
 *       Corvane is behind it, a dark disc with a thin edge of lit air and the colonies' lights, the Ring glowing with the light
 *       it lets through; at dawn the star comes out on the other limb. Each time of day has its picture of the planet,
 *       crossfaded as the day turns, and so has the Ring behind it (ringKeep: only this hour's and the next's are kept). It slides a little as the view pans (2 %, within its margin);
 *       over it, each frame: Corvane's flare and the lens (a streak and a few ghosts) while it's out, lightning in the
 *       planet's night, a few of the Ring's rocks drifting by (nearer: they slide more, darken at night, and keep the
 *       light on one side as they turn), and now and then a streak of ringfall. All of it is darker and softer than what
 *       stands in front (ART_GUIDE.md, "Space: the shared look").
 *     The asteroids themselves stay put.
 *   - ringClipLand: the day's light and the dusk are graded over the ground only (space is lit by the backdrop's own day).
 *   - Cheap: the far layer is one canvas made again only when the view's size or the backdrop's day changes (rspFar: in
 *     1/24 steps of a crossfade, about every second while the day turns), each picture scaled once to the size it shows
 *     at (rspFit); a frame draws it once, then a few sprites. The pictures load only on The Ring (ensureRingArt; in the
 *     one-file build a bundle beside the page, ring-art.js); till they're in, a plain deep sky. Graphics Saver: no
 *     drifting rocks, ringfall or lens ghosts; reduced motion: everything holds still.
 */

const RSP = { of: null, tiles: null, spr: {}, fit: new Map(), falls: [], next: 0, last: 0, t: 0, landFor: null, rocks: null, far: null, shown: null, old: null, since: 0 };
const _ra = { state: '', img: new Map() };

/** Load The Ring's pictures (art/ring/ring-art.js: window.RING_ART, the list and layout; the pictures beside it). */
function ensureRingArt() {
  if (_ra.state || typeof document === 'undefined') return;
  _ra.state = 'loading';
  const go = () => {
    const A = window.RING_ART;
    if (!A) { _ra.state = 'failed'; return; }
    _ra.state = 'in';
    for (const n of ['planet-', 'ring-']) ringImg(n + spaceHour()); // (the hour a game starts in, first of all)
    for (const name in A) if (A[name] && A[name].w && !/^(planet|ring)-/.test(name)) ringImg(name); // (the planet's: ringKeep)
  };
  if (window.RING_ART) { go(); return; }
  const s = document.createElement('script');
  s.fetchPriority = 'high';
  s.src = window.RING_BUNDLE ? 'ring-art.js' : 'art/ring/ring-art.js';
  s.onload = go;
  s.onerror = () => { _ra.state = 'failed'; }; // (no pictures: the plain sky)
  document.head.appendChild(s);
}

/** Picture `name` (art/ring/<name>.webp), loading it the first time; null till it's in. */
function ringImg(name) {
  let e = _ra.img.get(name);
  if (!e) {
    e = { img: null };
    _ra.img.set(name, e);
    const A = window.RING_ART, d = A && A.data;
    if (A && A[name]) loadImg(d && d[name] ? d[name] : `art/ring/${name}.webp`, (img) => { e.img = img; }, null, /^(planet|ring|sky)/.test(name));
  }
  return e.img;
}

/** The time of day a game starts in ('day', 'night', …), for the pictures sent for before there is one. */
function spaceHour() { const m = typeof todMode === 'function' ? todMode() : 'day'; return m === 'night' ? 'night' : m === 'cycle' && typeof todAt === 'function' ? todAt(0).a : 'day'; }
/** The planet's pictures for a space map (P: its SHAPE_PRESETS entry, or the game itself), sent for as soon as it's chosen: they're most of what the screen shows, and everything else takes its turn after them. */
function ensureSkyArt(P) {
  if (!P || typeof document === 'undefined') return;
  if (P.orbital || P.orb) ensureOrbArt(); else if (P.asteroids || P.graveyard || P.vfleet || P.space) ensureRingArt();
}

/**
 * The far layer's pictures come in softly the first time (FAR_FADE seconds; at once under reduced motion). V keeps that layer (V.far.c) and, for
 * the while, what it showed before (V.old): farKeep is called just before the layer is painted again with something new in it, farDraw lays it down.
 */
const FAR_FADE = 0.6;
function farIn(V) { return V.old ? clamp((performance.now() - V.since) / 1000 / FAR_FADE, 0, 1) : 1; }
function farKeep(V, c) {
  if (LESS_MOTION && LESS_MOTION.matches) { V.old = null; return; }
  let o = V.old;
  if (!o || o.width !== c.width || o.height !== c.height) { o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); } else { const g = o.getContext('2d'); g.globalAlpha = farIn(V); g.drawImage(c, 0, 0); g.globalAlpha = 1; }
  V.old = o; V.since = performance.now();
}
function farDraw(ctx, V, x, y, w, h) {
  const k = farIn(V);
  if (k >= 1) V.old = null; else ctx.drawImage(V.old, x, y, w, h);
  ctx.save(); ctx.globalAlpha = k * k * (3 - 2 * k); ctx.drawImage(V.far.c, x, y, w, h); ctx.restore();
}
/** The plain deep sky there is till the pictures are in. */
function rspPlain(g, W, H) {
  const bg = g.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, '#0b1124'); bg.addColorStop(0.5, '#070b17'); bg.addColorStop(1, '#04060d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
}

/**
 * Ithaca I's and the Ring's pictures for this time of day (day: rspDay) and the next one's, looked up 45 s ahead as the sprites' are
 * (todFrame; the night's too once the Ring's shadow is announced: ECLIPSE); the other hours' are let go (not under Moving night, where every
 * place has its own hour). Returns the hours to draw and how much of each: what of this hour is in, and till any of it is (a jump in photo
 * mode) what showed last.
 */
function ringKeep(A, day) {
  const want = new Set(Object.keys(day).filter((n) => day[n] > 0.02 && A['planet-' + n])), on = [...want], moving = typeof skyMoving === 'function' && skyMoving();
  if (typeof todMode === 'function' && S && todMode() === 'cycle' && !todHeld()) { const p = todAt((TOD.over != null ? TOD.over : S.time) + 45); want.add(p.a); want.add(p.b); }
  if (S && S.ecl && S.ecl.t1 > 0) want.add('night');
  const both = (n) => { const p = ringImg('planet-' + n), r = ringImg('ring-' + n); return p && r; }; // (both asked for at once)
  for (const n of want) if (A['planet-' + n]) both(n);
  const got = on.filter(both), out = {};
  if (!got.length) return RSP.shown || out;
  for (const n of got) out[n] = day[n];
  if (!moving) for (const n of Object.keys(day)) if (!want.has(n)) for (const k of ['planet-' + n, 'ring-' + n]) { _ra.img.delete(k); RSP.fit.delete(k); }
  return (RSP.shown = out);
}

/** Picture `name` scaled once to w × h device px (smoothly, in halving steps), for drawing unscaled each frame; fx, fy (0..1): how far into its canvas's first px it starts. */
function rspFit(name, w, h, fx = 0, fy = 0) {
  const img = ringImg(name);
  if (!img) return null;
  const cw = Math.max(1, Math.round(w + fx)), ch = Math.max(1, Math.round(h + fy)), key = [name, w, h, fx, fy].join(':'), hit = RSP.fit.get(name);
  if (hit && hit.key === key) return hit.c;
  let src = img, sw = img.width, sh = img.height;
  while (sw / 2 >= w * 1.05 && sh / 2 >= h * 1.05) { // (halving down first keeps a big picture sharp but not ragged)
    const c = document.createElement('canvas'); c.width = Math.round(sw / 2); c.height = Math.round(sh / 2);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    src = c; sw = c.width; sh = c.height;
  }
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, fx, fy, w, h);
  RSP.fit.set(name, { key, c });
  return c;
}

/** A soft disc sprite in colour rgb (alpha 1 at the middle falling to 0 at the edge), made once. */
function rspSprite(name, rgb, core) {
  if (RSP.spr[name]) return RSP.spr[name];
  const n = 96, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  if (core) { gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(0.1, `rgba(${rgb},0.95)`); gr.addColorStop(0.4, `rgba(${rgb},0.28)`); }
  else { gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.5, `rgba(${rgb},0.35)`); }
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  return (RSP.spr[name] = c);
}

/** One tile of stars: `n` of them in a size × size tile, `big` of the brightest with a little cross of light. */
function rspStarTile(seed, size, n, bigShare, dim, d) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(size * d);
  const g = c.getContext('2d');
  g.scale(d, d);
  for (let k = 0; k < n; k++) {
    const x = 3 + hash2(k, 3, seed) * (size - 6), y = 3 + hash2(k, 4, seed) * (size - 6), b = hash2(k, 5, seed), tint = hash2(k, 6, seed);
    const rgb = tint > 0.86 ? '255,226,196' : tint < 0.16 ? '190,212,255' : '226,234,255';
    const r = b > 1 - bigShare ? 1.15 : 0.6 + 0.35 * b;
    g.fillStyle = `rgba(${rgb},${dim * (0.35 + 0.65 * b)})`;
    g.fillRect(x - r / 2, y - r / 2, r, r);
    if (b > 1 - bigShare) {
      g.fillStyle = `rgba(${rgb},${dim * 0.18})`;
      g.fillRect(x - 2.6, y - 0.3, 5.2, 0.6); g.fillRect(x - 0.3, y - 2.6, 0.6, 5.2);
    }
  }
  return c;
}

/** Ringfall in the sky: now and then a streak across the view, a spark where it burns out. */
function rspFalls(g, dt, calm) {
  const t = RSP.t;
  if (!calm && t >= RSP.next) {
    const a = 0.5 + Math.random() * 0.7, left = Math.random() < 0.5;
    RSP.falls.push({ x: Math.random() * R.w * (left ? 0.9 : 1.1), y: -10 + Math.random() * R.h * 0.5, dx: (left ? 1 : -1) * Math.cos(a), dy: Math.sin(a), sp: 360 + Math.random() * 360, len: 60 + Math.random() * 110, life: 0.8 + Math.random() * 0.8, age: 0 });
    RSP.next = t + 2.6 + Math.random() * 5.5;
  }
  const fl = rspSprite('fall', '255,220,180', true);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const f of RSP.falls) {
    f.age += dt;
    const k = f.age / f.life, hx = f.x + f.dx * f.sp * f.age, hy = f.y + f.dy * f.sp * f.age, a = Math.max(0, 1 - k) * Math.min(1, f.age * 8);
    const tx = hx - f.dx * f.len * Math.min(1, f.age * 3), ty = hy - f.dy * f.len * Math.min(1, f.age * 3);
    const gr = g.createLinearGradient(tx, ty, hx, hy);
    gr.addColorStop(0, 'rgba(255,200,150,0)'); gr.addColorStop(1, `rgba(255,236,208,${0.85 * a})`);
    g.strokeStyle = gr; g.lineWidth = 1.4; g.beginPath(); g.moveTo(tx, ty); g.lineTo(hx, hy); g.stroke();
    if (k > 0.82) { const s = 6 + 10 * (k - 0.82); g.globalAlpha = (1 - k) * 4; g.drawImage(fl, hx - s, hy - s, s * 2, s * 2); g.globalAlpha = 1; }
  }
  g.restore();
  RSP.falls = RSP.falls.filter((f) => f.age < f.life);
}

/** How much of each time of day it is now (they add up to 1): the backdrop's own day, which follows the game's. */
function rspDay() {
  const w = { day: 0, morning: 0, evening: 0, night: 0 }, st = typeof todNow === 'function' ? todNow() : null;
  if (!st) { w.day = 1; return w; }
  w[st.a] += 1 - st.f; w[st.b] += st.f;
  return w;
}

/** The drifting rocks' picture, and the same darkened for the planet's shadow (made once). */
function rspRockSheets(A) {
  if (RSP.rocks && RSP.rocks.of === A) return RSP.rocks;
  const img = ringImg('rocks');
  if (!img) return null;
  const dark = document.createElement('canvas'); dark.width = img.width; dark.height = img.height;
  const g = dark.getContext('2d');
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(4,6,14,0.82)'; g.fillRect(0, 0, dark.width, dark.height);
  return (RSP.rocks = { of: A, img, dark });
}

/** Where the bodies sit for a view W × H (css px, no pan): the planet (px, py and its radius pr), Argos, Corvane. */
function rspLayout(A, day, W, H) {
  const L = A.layout, lay = H > W * 1.1 ? L.tall : L.wide, mn = Math.min(W, H);
  const pr = clamp(lay.planet[2] * mn, 90, 560), px = lay.planet[0] * W, py = lay.planet[1] * H;
  let ux = 0, uy = 0;
  for (const n in day) { const s = L.sun[n] || L.sun.day; ux += s[0] * day[n]; uy += s[1] * day[n]; }
  return {
    px, py, pr, mx: lay.argos[0] * W, my: lay.argos[1] * H, mr: clamp(lay.argos[2] * mn, 14, 90),
    sx: px + ux * pr, sy: py + uy * pr, clear: clamp((Math.hypot(ux, uy) - 0.9) / 0.5, 0, 1), // (clear: how far Corvane is out from behind the planet)
  };
}

/**
 * The far layer, made again only when the view's size, the pictures in or the backdrop's day change (its crossfades in
 * 1/24 steps): the deep sky, the stars, Corvane, Ithaca I with its Ring and Argos, on one canvas a margin `m` bigger
 * than the view all round, so the whole of it can slide a little as the view pans. Each frame then draws it once.
 */
function rspFar(A, day, W, H, d) {
  const m = Math.round(Math.max(W, H) * 0.04), q = (v) => Math.round(v * 24), show = ringKeep(A, day), order = Object.keys(show).sort((a, b) => show[b] - show[a]);
  let got = order.join(' ');
  const has = new Set(order.length ? ['planet'] : []);
  for (const [n, e] of _ra.img) if (e.img && !/^(planet|ring)-/.test(n)) { got += ' ' + n; has.add(n); }
  const key = [W, H, d, got, q(day.day), q(day.morning), q(day.evening), q(day.night)].join(',');
  if (RSP.far && RSP.far.key === key) return RSP.far;
  const c = (RSP.far && RSP.far.c) || document.createElement('canvas'), cw = W + 2 * m, ch = H + 2 * m;
  if (c.width !== Math.round(cw * d) || c.height !== Math.round(ch * d)) { c.width = Math.round(cw * d); c.height = Math.round(ch * d); RSP.old = null; } else if (RSP.far && [...has].some((n) => !RSP.far.has.has(n))) farKeep(RSP, c); // (something's just in)
  const g = c.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  if (!RSP.far) { rspPlain(g, cw, ch); farKeep(RSP, c); }
  // the deep sky
  const sky = A.sky;
  if (ringImg('sky')) {
    const k = Math.max(cw / sky.w, ch / sky.h), sw = sky.w * k, sh = sky.h * k;
    g.drawImage(rspFit('sky', Math.ceil(sw * d), Math.ceil(sh * d)), (cw - sw) / 2, (ch - sh) / 2, sw, sh);
  } else { g.fillStyle = '#070b17'; g.fillRect(0, 0, cw, ch); }
  // two layers of brighter stars drawn crisp at the screen's own pixels
  if (!RSP.tiles || RSP.tiles.d !== d) { RSP.tiles = [rspStarTile(23, 360, 56, 0.05, 0.9, d), rspStarTile(37, 448, 26, 0.16, 1, d)]; RSP.tiles.d = d; }
  for (const [k, o] of [[0, 0], [1, 131]]) {
    const tile = RSP.tiles[k], size = tile.width / d;
    for (let y = -o; y < ch; y += size) for (let x = -o * 0.7; x < cw; x += size) g.drawImage(tile, x, y, size, size);
  }
  g.translate(m, m);
  const Lo = rspLayout(A, day, W, H);
  // Corvane first (the planet hides it when it's behind): its wide glare and its picture
  g.globalCompositeOperation = 'lighter';
  { const r = Lo.pr * 1.5; g.globalAlpha = 0.10; g.drawImage(rspSprite('corona', '255,150,80'), Lo.sx - r, Lo.sy - r, r * 2, r * 2); }
  const cv = ringImg('corvane');
  if (cv) { const r = Lo.pr * A.layout.sunSize; g.globalAlpha = 1; g.drawImage(cv, Lo.sx - r, Lo.sy - r, r * 2, r * 2); }
  g.globalCompositeOperation = 'source-over';
  // Ithaca I: the Ring first, whole, and the planet over it with the part of the Ring that passes before it in its own picture; the time
  // of day's crossfaded into the next. The planet lies on whole pixels of the screen (or it would go soft), the Ring round its middle to a part of one
  if (!order.length) { g.fillStyle = '#070b14'; g.beginPath(); g.arc(Lo.px, Lo.py, Lo.pr, 0, Math.PI * 2); g.fill(); } // (the first moments, till they're in: its dark disc, so Corvane never shines through it)
  const P0 = A['planet-day'], pk = (Lo.pr * d) / P0.r, mid = [[Lo.px, P0.cx], [Lo.py, P0.cy]].map(([v, c]) => Math.round((v + m) * d - c * pk) + c * pk); // (device px)
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const kind of ['ring-', 'planet-']) order.forEach((n, i) => {
    const Q = A[kind + n], k = (Lo.pr * d) / Q.r, x = mid[0] - Q.cx * k, y = mid[1] - Q.cy * k, ix = Math.floor(x + 1e-6), iy = Math.floor(y + 1e-6), pc = rspFit(kind + n, Q.w * k, Q.h * k, Math.max(0, x - ix), Math.max(0, y - iy));
    if (!pc) return;
    g.globalAlpha = i === 0 ? 1 : show[n] / (show[n] + show[order[0]]);
    g.drawImage(pc, ix, iy);
  });
  g.setTransform(d, 0, 0, d, m * d, m * d);
  // Argos, lit, or backlit as the rocks go into the planet's shadow
  const M = A['argos-day'], mk = Lo.mr / M.r, mw = M.w * mk, mh = M.h * mk, dark = day.night + 0.5 * (day.evening + day.morning);
  const ma = rspFit('argos-day', mw * d, mh * d), mb = A['argos-night'] && rspFit('argos-night', mw * d, mh * d), am = day.morning && A['argos-morning'] ? day.morning / (1 - day.night || 1) : 0, mc = am > 0.01 && rspFit('argos-morning', mw * d, mh * d); // (in the morning Corvane stands on the other side)
  g.globalAlpha = 1;
  if (ma) g.drawImage(ma, Lo.mx - M.cx * mk, Lo.my - M.cy * mk, mw, mh);
  if (mc) { g.globalAlpha = Math.min(1, am); g.drawImage(mc, Lo.mx - M.cx * mk, Lo.my - M.cy * mk, mw, mh); g.globalAlpha = 1; }
  if (mb && dark > 0.01) { g.globalAlpha = dark; g.drawImage(mb, Lo.mx - M.cx * mk, Lo.my - M.cy * mk, mw, mh); }
  g.globalAlpha = 1;
  return (RSP.far = { key, c, m, Lo, has });
}

/**
 * The space behind the asteroids, for the frame: ox, oy the map's corner on screen (css px) and z the zoom. Called instead of
 * drawOffMap on The Ring (R.void), over the dark fill the frame starts with.
 */
function ringSpace(ctx, ox, oy, z) {
  if (RSP.of !== S) { RSP.of = S; RSP.falls = []; RSP.next = 1.5; RSP.last = 0; RSP.t = 0; ensureRingArt(); }
  const now = performance.now() / 1000, dt = RSP.last ? Math.min(0.1, now - RSP.last) : 0;
  RSP.last = now;
  const still = !!(LESS_MOTION && LESS_MOTION.matches), saver = typeof gfxStep === 'function' && gfxStep() === 'saver', calm = still || saver;
  if (!calm) RSP.t += dt;
  const T = still ? 0 : RSP.t, d = Math.min(R.dpr || 1, 2), W = R.w, H = R.h, A = _ra.state === 'in' ? window.RING_ART : null;
  const camx = (R.cam.x - S.W / 2) * z, camy = (R.cam.y - S.H / 2) * z; // (how far the view has moved from the middle of the map, px)
  if (!A) { // (till the pictures are in: a plain deep sky)
    rspPlain(ctx, W, H);
    rspFalls(ctx, dt, calm);
    return;
  }
  const day = rspDay(), F = rspFar(A, day, W, H, d), Lo = F.Lo;
  // the far layer, slid a little against the pan (the asteroids move with the view, it hardly at all)
  // (by whole pixels of the screen: laid down so, a layer this size costs a twentieth of what it does a fraction of a pixel off)
  const fx = Math.round(clamp(-camx * 0.02, -F.m, F.m) * d) / d, fy = Math.round(clamp(-camy * 0.02, -F.m, F.m) * d) / d;
  farDraw(ctx, RSP, fx - F.m, fy - F.m, W + 2 * F.m, H + 2 * F.m);
  const sx = Lo.sx + fx, sy = Lo.sy + fy;
  // Corvane flares now and then (LORE.md), and when it's out the lens catches it: a long thin streak and a few faint ghosts toward the middle
  if (Lo.clear > 0.01) {
    const flare = still ? 0 : Math.max(0, Math.sin((T / 37) * Math.PI * 2)) ** 12, rs = Lo.pr * 0.1, cr = rspSprite('core', '255,214,160', true);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if (flare > 0.01) { const r = Lo.pr * 1.6; ctx.globalAlpha = 0.16 * flare * Lo.clear; ctx.drawImage(rspSprite('corona', '255,150,80'), sx - r, sy - r, r * 2, r * 2); }
    ctx.globalAlpha = (0.10 + 0.14 * flare) * Lo.clear; ctx.drawImage(cr, sx - rs * 16, sy - rs * 0.12, rs * 32, rs * 0.24);
    if (!saver) {
      for (const [f, s, a, rgb] of [[0.3, 0.9, 0.025, '255,170,110'], [0.55, 0.35, 0.045, '150,200,255'], [0.8, 0.6, 0.02, '170,210,235'], [1.3, 1.5, 0.018, '255,150,80']]) {
        const gx = sx + (W / 2 - sx) * f, gy = sy + (H / 2 - sy) * f, gr = rs * s * 3;
        ctx.globalAlpha = a * Lo.clear * (1 + flare); ctx.drawImage(rspSprite('ghost' + rgb, rgb), gx - gr, gy - gr, gr * 2, gr * 2);
      }
    }
    ctx.restore();
  }
  // lightning in the cloud of the planet's dark side
  const side = day.evening - day.morning, nightly = day.night + 0.7 * (day.evening + day.morning);
  if (!calm && nightly > 0.4) skyFlashes(ctx, T, nightly, 2, (a, b) => { const u = a * 1.6 - 0.8, v = b * 1.6 - 0.8; return Math.hypot(u, v) < 0.85 && u * side >= 0.1 * Math.abs(side) ? [Lo.px + fx + u * Lo.pr, Lo.py + fy + v * Lo.pr, Lo.pr * 0.075] : null; });
  // a few of the Ring's rocks drifting by, nearer than the rest, in the planet's shadow at night
  const n = saver ? 0 : (A.layout.rocks || 7), rk = n && rspRockSheets(A);
  if (rk) {
    const cell = A.rocks.cell, m = 80, mn = Math.min(W, H), dark = day.night + 0.5 * (day.evening + day.morning);
    for (let i = 0; i < n; i++) {
      const h = (j) => hash2(i, j, 5151), par = 0.08 + 0.22 * h(1), sz = (10 + 34 * h(2) ** 2) * (0.6 + par * 2) * (mn / 900 + 0.4);
      const vx = (h(3) - 0.5) * 7, vy = (h(4) - 0.35) * 4, fw = W + 2 * m, fh = H + 2 * m;
      const x = ((((h(5) * fw - camx * par + T * vx) % fw) + fw) % fw) - m, y = ((((h(6) * fh - camy * par + T * vy) % fh) + fh) % fh) - m;
      // (its picture nearest this turn, the next one fading in over it: the light stays on its own side as it turns)
      const nt = A.rocks.turns || 1, st = (Math.PI * 2) / nt, rot = h(7) * 6.28 + T * (h(8) - 0.5) * 0.12, tn = Math.floor(rot / st), f = rot / st - tn, ci = i % (A.rocks.n || 8);
      ctx.save(); ctx.translate(x, y);
      for (const [img, al] of dark > 0.01 ? [[rk.img, 1], [rk.dark, dark]] : [[rk.img, 1]]) for (const [k, turn, a] of [[tn, f * st, 1], [tn + 1, (f - 1) * st, f]]) {
        if (a * al < 0.02) continue;
        ctx.save(); ctx.rotate(turn); ctx.globalAlpha = a * al; ctx.drawImage(img, (((k % nt) + nt) % nt) * cell, ci * cell, cell, cell, -sz / 2, -sz / 2, sz, sz); ctx.restore();
      }
      ctx.restore();
    }
  }
  rspFalls(ctx, dt, calm);
}

/** The asteroids and decks of the map as one outline (their ground and the first tile of rock face under each): RSP.land, made again when the land has changed. */
function ringFirm() {
  // (window.NEWLAND: rock ends at its drawn outline, js/land-look.js; its underside, as far as it's seen, in the same light)
  const firm = R.land && !R.orbital ? landFirmPath(0, 0, S.W - 1, S.H - 1) : null;
  if (RSP.landFor !== S || !RSP.land || RSP.firm !== firm) {
    RSP.landFor = S; RSP.firm = firm;
    const p = new Path2D(), W = S.W, H = S.H;
    if (firm) for (const d of [0, 0.4, 0.8, 1.15]) p.addPath(firm, new DOMMatrix([1, 0, 0, 1, 0, d]));
    const land = (i, j) => inMap(i, j) && S.terrain[j * W + i] !== T_CHASM && (!firm || landDeck(j * W + i));
    for (let j = 0; j < H; j++) {
      let i0 = -1;
      for (let i = 0; i <= W; i++) {
        const on = i < W && (land(i, j) || (land(i, j - 1) && !(SPACE_NEW.hull && (R.orbital || (R.grave && gvReady()) || (R.vf && vfStationAt(i, j - 1)))))); // (the ground and the first tile of rock face under it: the fading second tile is left to the sky)
        if (on && i0 < 0) i0 = i;
        else if (!on && i0 >= 0) { if (firm) p.rect(i0, j + 1.04, i - i0 + 0.04, -1.04); else p.rect(i0, j, i - i0 + 0.04, 1.04); i0 = -1; } // (round the way the outline runs, or the two would cancel out)
      }
    }
    RSP.land = p;
  }
  return RSP.land;
}
/**
 * Clip to that outline: what the light of the day and the dusk is graded over, so the space stays as it is. Call between ctx.save() and ctx.restore();
 * the map's drawing resumes in screen space after it.
 */
function ringClipLand(ctx, ox, oy, z) {
  ringFirm(); ctx.translate(ox, oy); ctx.scale(z, z);
  ctx.clip(RSP.land);
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
}

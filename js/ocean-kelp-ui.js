'use strict';
/*
 * The Grey Sound's Lantern Kelp (the owner's pick of three looks, Dec 2026; ART_GUIDE, The Grey Sound): on this map Fiber's
 * Stalks are clumps of tall ribbons of olive and gold-green leaves hung with glowing yellow lanterns, in place of Lantern
 * Cane (js/reedcane.js). Pictures rendered from a model (renderer/tools/render_kelp.sh, art/sea/kelp-…): three clumps, each
 * at the cane's own stages (reedState): cut stumps, shoots, half grown, full grown, and full grown with a third and with two
 * thirds of it cut. The hiding kelp (js/ocean-hide-ui.js) is the same plant's darker pictures and is drawn with what is here.
 *
 * It isn't baked with the ground as the cane is, for it moves: every frame each clump in view leans with the slow swell
 * running through the field, its picture one of a few in which a ripple runs out along its leaves. Those are made here
 * from the one picture, thin strip by thin strip, a few a frame as they're wanted, and kept (kelpFrame). Its shadow and its
 * lanterns' light are small soft pictures of their own; the light breathes.
 *
 * Looks only: read from S, never written to it, and no part of the simulation reads it.
 */

const KELP = {
  at: [-0.16, 0.16],      // the clumps stand this far off their tile's middle: their tops stream off up and to the right
  px: [32, 64, 112],      // the sizes they're kept at (pixels a tile; the pictures' own is the last)
  frames: 16, secs: 5.5,  // a ripple's pictures, and how long it takes to run through
  ripple: 0.034, bend: 0.02, lean: 0.05, // how far it lifts the leaves and pulls the stalks, and how far the swell leans a clump (tiles, a tile up)
  pad: 0.06,              // room round a picture for that
  make: 3,                // pictures made a frame at most
  throws: { 1: 0.04, 2: 0.09, 3: 0.3, '3a': 0.24, '3b': 0.16 }, // how much light each stage throws on the silt round it
  gold: [1, 0.80, 0.42],  // the color of it
  over: 0.3,              // how solid the fronds in front of a robot in it are
  mini: [226, 206, 84],   // its dots on the minimap
  bits: ['150,166,70', '92,116,52', '236,214,96'], // what flies off as it's cut (REED_BITS is the cane's)
  own: /^kelp-(h|\d-\d[ab]?(-|$))/, // its own pictures (not the ones torn by a blast: js/ocean-scars-ui.js sends for those)
  pics: new Map(), left: 0, at0: -1, swept: 0, of: null, asked: false,
};

/** Does nothing move (reduced motion, or Graphics on Saver)? */
function kelpStill() { return !!(LESS_MOTION && LESS_MOTION.matches) || (typeof gfxStep === 'function' && gfxStep() === 'saver'); }

/** The size the kelp is drawn from at zoom z: the smallest that is sharp enough. */
function kelpSize(z) { const n = z * (R.dpr || 1); return KELP.px[n <= 38 ? 0 : n <= 74 ? 1 : 2]; }

/** Picture `name` at P pixels a tile: { c (its canvas), l, t, w, h (where it lies about the tile's middle, in tiles), f (its frames) }; null till it's in. */
function kelpPic(name, P) {
  const key = name + ':' + P;
  let e = KELP.pics.get(key);
  if (!e) {
    const img = seaImg(name);
    if (!img) return null;
    const [l, t, r, b] = window.SEA_ART[name], q = Math.ceil(KELP.pad * P), w = Math.round((r - l) * P), h = Math.round((b - t) * P);
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = w + q * 2; c.height = h + q * 2;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img, q, q, w, h);
    e = { c, P, l: l - q / P, t: t - q / P, w: c.width / P, h: c.height / P, f: [], used: 0 };
    KELP.pics.set(key, e);
  }
  e.used = R.time;
  return e;
}

/**
 * Frame k of picture e, where a ripple runs through it: every column of it lifted or dropped by the wave as far out along
 * the leaves as it is, then every row pulled along by it as high up the stalks. Its foot stays put. (The picture itself
 * while this frame's share of new ones is made.)
 */
function kelpFrame(e, k) {
  if (e.f[k]) return e.f[k];
  if (KELP.left <= 0) return e.c;
  KELP.left--;
  const W = e.c.width, H = e.c.height, P = e.P, n = Math.max(1, Math.round(P / 48)), a = (k / KELP.frames) * Math.PI * 2;
  const T = KELP.tmp || (KELP.tmp = document.createElement('canvas'));
  if (T.width < W || T.height < H) { T.width = Math.max(T.width, W); T.height = Math.max(T.height, H); }
  const g = T.getContext('2d'), o = document.createElement('canvas'), q = o.getContext('2d');
  o.width = W; o.height = H;
  g.clearRect(0, 0, T.width, T.height);
  for (let x = 0; x < W; x += n) {
    const d = Math.max(0, x / P + e.l - 0.12), y = Math.min(1, d / 1.1) * KELP.ripple * P * Math.sin(a - 3.1 * d);
    g.drawImage(e.c, x, 0, n, H, x, y, n, H);
  }
  for (let y = 0; y < H; y += n) {
    const d = Math.max(0, 0.05 - (y / P + e.t)), x = Math.min(1, d / 1.2) * KELP.bend * P * Math.sin(a + 0.9 - 2.2 * d);
    q.drawImage(T, 0, y, W, n, x, y, W, n);
  }
  return (e.f[k] = o);
}

/** Once a frame: how many new pictures may be made in it, and the ones not wanted for a while (another zoom's) let go. On a new map every picture is sent for at once, so that none is missing as a clump grows or is cut. */
function kelpTick() {
  if (KELP.at0 === R.time) return;
  KELP.at0 = R.time; KELP.left = KELP.make;
  const now = performance.now();
  if (KELP.of !== S) { KELP.of = S; KELP.asked = false; }
  if (!KELP.asked) { seaImg('kelp-0-3'); if (window.SEA_ART) { KELP.asked = true; for (const n in window.SEA_ART) if (KELP.own.test(n)) seaImg(n); } }
  if (now - KELP.swept < 1000) return;
  KELP.swept = now;
  for (const [key, e] of KELP.pics) if (Math.abs(R.time - e.used) > 8) KELP.pics.delete(key);
  clearTimeout(KELP.bye); KELP.bye = setTimeout(() => { KELP.pics.clear(); KELP.of = null; }, 20000); // (and all of them once the map is left)
}

/** The swell where (x, y) is, now: how far a clump there leans (tiles, a tile up), and the turn of its ripple (0..1). */
function kelpSwell(x, y) {
  if (kelpStill()) return [0, -1];
  const T = R.time, p = T * 0.62 - x * 0.42 + y * 0.2; // (running down the current, to the right and a little up)
  return [KELP.lean * (0.75 * Math.sin(p) + 0.4 * Math.sin(p * 0.43 + y * 0.7 + 1.3)), T / KELP.secs - x * 0.17 + y * 0.09];
}

/** Draw picture `name` with the middle of its tile at (cx, cy) on screen, leaning by sw (kelpSwell), k times its size; soft: one that isn't rippled. False: it isn't in yet. */
function kelpPut(ctx, name, cx, cy, z, sw, soft, k = 1) {
  const P = soft ? 32 : kelpSize(z), e = kelpPic(name, P);
  if (!e) return false;
  const n = KELP.frames, c = soft || P < 64 || sw[1] < 0 && sw[0] === 0 ? e.c : kelpFrame(e, Math.floor((((sw[1] % 1) + 1) % 1) * n) % n), a = sw[0];
  if (soft) { z *= k; ctx.drawImage(c, cx + (e.l - a * (e.t + e.h / 2)) * z, cy + e.t * z, e.w * z, e.h * z); return true; } // (a soft one only moves across: nobody can tell, and it's quicker)
  if (a) { ctx.save(); ctx.transform(1, 0, -a, 1, a * cy, 0); }
  z *= k;
  ctx.drawImage(c, cx + e.l * z, cy + e.t * z, e.w * z, e.h * z);
  if (a) ctx.restore();
  return true;
}

/** The clump that grows on (i, j): which of the three, how far off its place and what size. Never the same one beside or above another of its kind. */
function kelpLook(i, j) {
  const V = reedVariant(i, j);
  return { v: (i + 2 * j + (hash2(i >> 3, j >> 3, 5211) * 3 | 0)) % 3, dx: V.dx + 0.12 * (hash2(i, j, 5212) - 0.5), dy: V.dy + 0.12 * (hash2(i, j, 5213) - 0.5), k: 0.88 + 0.24 * hash2(i, j, 5214) };
}
/** Which of its pictures the clump on tile t is now (without 'kelp-<v>-'). */
function kelpStage(t) { const st = reedState(S.grow[t], S.amt[t]); return st.s < 3 ? String(st.s) : ['3', '3a', '3b'][st.c]; }
/** Is this picture on the list, and so worth asking for? */
function kelpHas(name) { return !!(window.SEA_ART && window.SEA_ART[name]); }

/** Call f(i, j, t, name, cx, cy, sw, k, old, m, glow) for every clump that may show in tiles v0..v1, back to front. */
function kelpEach(ox, oy, z, v0, v1, f) {
  const i0 = Math.max(0, Math.floor(v0.x) - 3), i1 = Math.min(S.W - 1, Math.ceil(v1.x) + 1), j0 = Math.max(0, Math.floor(v0.y) - 1), j1 = Math.min(S.H - 1, Math.ceil(v1.y) + 3);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const t = j * S.W + i;
    if (S.res[t] !== R_STALK) continue;
    const V = kelpLook(i, j), N = kelpNow(t, `kelp-${V.v}-${kelpStage(t)}`); // (torn by a blast, or growing back: js/ocean-scars-ui.js)
    f(i, j, t, N.name, ox + (i + 0.5 + KELP.at[0] + V.dx) * z, oy + (j + 0.5 + KELP.at[1] + V.dy) * z, kelpSwell(i, j), V.k, N.old, N.m, N.glow);
  }
}

/** How bright the clump on (i, j) is just now: its lanterns breathe, each clump by itself. */
function kelpBreath(i, j) { return kelpStill() ? 1 : 0.82 + 0.18 * Math.sin(R.time * 1.1 + hash2(i, j, 5197) * 6.283); }

/** The soft pool of light a clump's lanterns throw on the silt round it. */
function kelpPool() {
  if (!KELP.pool) {
    const c = KELP.pool = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, a] of [[0, 1], [0.25, 0.8], [0.5, 0.42], [0.75, 0.13], [1, 0]]) r.addColorStop(at, `rgba(206,192,104,${a})`);
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }
  return KELP.pool;
}

/** The fields: every clump's shadow and the light it throws on the silt, then the clumps, then the light among their leaves. */
function drawKelp(ctx, ox, oy, z, v0, v1) {
  if (z < 4) return;
  kelpTick(); kelpHurtTick(v0, v1);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.66;
  if (z >= 12) kelpEach(ox, oy, z, v0, v1, (i, j, t, name, cx, cy, sw, k) => { if (!reedUnder(t)) kelpPut(ctx, name + '-shade', cx, cy, z, sw, true, k); });
  ctx.globalCompositeOperation = 'screen';
  const lit = gfxStep() !== 'saver'; // (in the sea bed's own light, js/ocean-bed-ui.js; on Saver, which has none, laid over it)
  kelpEach(ox, oy, z, v0, v1, (i, j, t, name, cx, cy, sw, big, old, m, glow) => {
    const crowd = (i > 0 && S.res[t - 1] === R_STALK) + (i + 1 < S.W && S.res[t + 1] === R_STALK) + (S.res[t - S.W] === R_STALK) + (S.res[t + S.W] === R_STALK);
    if (crowd > 1 && (i + j) % 2) return; // (in the thick of a field their pools run together: every other one does for both)
    const k = reedUnder(t) ? 0 : KELP.throws[kelpStage(t)] * (crowd > 1 ? 1.5 : 1) * glow;
    if (k && lit) seaFlare(i + 0.75, j + 0.5, 3.1, KELP.gold, Math.min(1, 3.6 * k) * kelpBreath(i, j));
    else if (k) { ctx.globalAlpha = k * kelpBreath(i, j); ctx.drawImage(kelpPool(), cx - 1.2 * z, cy - 1.55 * z, 3.2 * z, 2.6 * z); }
  });
  ctx.globalCompositeOperation = 'source-over';
  kelpEach(ox, oy, z, v0, v1, (i, j, t, name, cx, cy, sw, k, old, m) => {
    ctx.globalAlpha = reedUnder(t) ? 0.4 : 1;
    if (old && !reedUnder(t)) { ctx.globalAlpha = m < 0.6 ? 1 : (1 - m) / 0.4; kelpPut(ctx, old, cx, cy, z, sw, false, k); ctx.globalAlpha = Math.min(1, m / 0.6); } // (one grows into the other)
    if (!kelpPut(ctx, name, cx, cy, z, sw, false, k) && seaPicLost(name)) { const V = reedVariant(i, j); drawArt(ctx, reedArt(V.v, reedState(S.grow[t], S.amt[t]), 'art'), ox + (i + 0.5 + V.dx) * z, oy + (j + 0.5 + V.dy) * z, z); } // (its picture is lost: the cane)
  });
  ctx.globalCompositeOperation = 'screen';
  kelpEach(ox, oy, z, v0, v1, (i, j, t, name, cx, cy, sw, k, old, m) => {
    if (reedUnder(t)) return;
    if (old && kelpHas(old + '-light')) { ctx.globalAlpha = 0.74 * (1 - m) * kelpBreath(i, j); kelpPut(ctx, old + '-light', cx, cy, z, sw, true, k); }
    if (!kelpHas(name + '-light')) return;
    ctx.globalAlpha = 0.74 * m * kelpBreath(i, j);
    kelpPut(ctx, name + '-light', cx, cy, z, sw, true, k);
  });
  ctx.globalCompositeOperation = 'source-over'; drawKelpBits(ctx, ox, oy, z); ctx.globalAlpha = 1;
  kelpEach(ox, oy, z, v0, v1, (i, j, t) => {
    if (z < 12 || reedUnder(t) || !richRes(t)) return;
    ctx.save(); ctx.translate(ox + i * z, oy + j * z); ctx.scale(z / TP, z / TP); drawGlint(ctx, 0, 0, i, j); ctx.restore(); // (a rich one sparkles, as every rich deposit does)
  });
  ctx.restore();
}

/** The fronds in front of the robots standing in or behind them, thin, so the robot shows through. */
function drawKelpOver(ctx, ox, oy, z, v0, v1) {
  if (z < 14) return;
  for (const u of S.bots) {
    const B = BOTS[u.type];
    if (u.dead || u.inside || u.dropping || u.under || B.air || B.craft || B.sea || u.x < v0.x - 1 || u.x > v1.x + 1 || u.y < v0.y - 1 || u.y > v1.y + 1 || seaUnseen(u)) continue;
    const a = Math.floor(u.x), b = Math.floor(u.y);
    let on = false;
    for (let j = b; j <= b + 2 && !on; j++) for (let i = a - 2; i <= a + 1 && !on; i++) on = inMap(i, j) && S.res[tIdx(i, j)] === R_STALK;
    if (!on || seaDome(tIdx(a, b))) continue; // (one under a dome has its glass over it)
    ctx.save();
    ctx.beginPath(); ctx.arc(ox + u.x * z, oy + u.y * z, z * 0.5, 0, Math.PI * 2); ctx.clip();
    ctx.globalAlpha = KELP.over;
    kelpEach(ox, oy, z, { x: a + 1, y: b }, { x: a, y: b }, (i, j, t, name, cx, cy, sw, k) => { if (cy > oy + (u.y + 0.12) * z && !reedUnder(t)) kelpPut(ctx, name, cx, cy, z, sw, false, k); });
    ctx.restore();
  }
}

/** A full-grown clump as an icon, about (cx, cy) and s across. False: its picture isn't in yet. */
function kelpIcon(ctx, cx, cy, s, name = 'kelp-0-3') {
  const e = kelpPic(name, 64), k = e && (s * 1.15) / Math.max(e.w, e.h);
  if (!e) return false;
  ctx.drawImage(e.c, cx - (e.w * k) / 2, cy - (e.h * k) / 2, e.w * k, e.h * k);
  return true;
}

/** What a kind of resource is called: here the Stalks are kelp. */
function kelpName(type) { return type === R_STALK && S.ocean ? 'Lantern kelp' : RES[type].name; }

/** The clump on tile t as it is now, lit, on the dark sea bed: the picture in its panel (drawn once more when its art is in). */
function kelpPortrait(cv, t, n = 0) {
  cv.style.cssText = 'width:96px;height:72px;border-radius:8px;flex:none';
  const { ctx, w, h } = fitCanvas(cv), i = t % S.W, j = (t / S.W) | 0, name = kelpNow(t, `kelp-${kelpLook(i, j).v}-${kelpStage(t)}`).name, g = ctx.createRadialGradient(w / 2, h * 0.6, 4, w / 2, h * 0.6, w * 0.6);
  g.addColorStop(0, '#2c4650'); g.addColorStop(1, '#0f1d26'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const e = kelpPic(name, 64);
  if (!e) { if (n < 20) setTimeout(() => { if (cv.isConnected && S && S.ocean) kelpPortrait(cv, t, n + 1); }, 150); return; }
  const k = Math.min((w * 0.86) / e.w, (h * 0.92) / e.h, 44), x = w / 2 - (e.l + e.w / 2) * k, y = h / 2 - (e.t + e.h / 2) * k, l = kelpHas(name + '-light') && kelpPic(name + '-light', 32);
  ctx.drawImage(e.c, x + e.l * k, y + e.t * k, e.w * k, e.h * k);
  if (l) { ctx.globalCompositeOperation = 'screen'; ctx.drawImage(l.c, x + l.l * k, y + l.t * k, l.w * k, l.h * k); ctx.globalCompositeOperation = 'source-over'; }
  else if (n < 20 && kelpHas(name + '-light')) setTimeout(() => { if (cv.isConnected && S && S.ocean) kelpPortrait(cv, t, n + 1); }, 150);
}

/** The hiding kelp on the minimap: dark patches with a dull rim (K: its pixels a tile). */
function kelpMini(g, K) {
  for (const l of S.ocean.hide) for (const [r, c] of [[0.78, '#5f8a70'], [0.6, '#0c1f1b']]) {
    g.fillStyle = c; g.beginPath();
    for (const t of l) { const x = (t % S.W + 0.5) * K, y = (((t / S.W) | 0) + 0.5) * K; g.moveTo(x + r * K, y); g.arc(x, y, r * K, 0, Math.PI * 2); }
    g.fill();
  }
}

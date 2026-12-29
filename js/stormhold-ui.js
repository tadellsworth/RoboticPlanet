'use strict';
/*
 * Stormhold's screen (display only; the rules are in js/stormhold.js). Under the ground's own layer lie the sea, the giant wave,
 * the buoys and the decks (sholdSea): the ground is baked clear there (sholdGround), with only roads, craters and the like on it.
 * Over the robots come the wave's water on low decks, spray, the lamps and the building struck by lightning (sholdOver). The rain
 * is the game's own (js/weather.js, stormWeather). What the player gives orders with: js/stormhold-orders-ui.js.
 */
const STORM_UI = {
  sea: 16, frames: 24, loop: 8,     // tiles across the sea's picture, its frames, and the seconds they take (4.8 made the owner dizzy)
  crest: [6, 2.2], long: 16,        // the wave's picture: tiles behind and before its crest, and along it
  fall: 3, lace: 9,                 // s a deck takes to go down; s foam lies on a washed deck
  lamp: { low: [[0.4, 3.5], [3.5, 0.5]], home: [[1.1, 2.2], [10.9, 2.2], [1.1, 9.9], [10.9, 9.9]], old: [[0.6, 0.6], [7.4, 7.3]] }, // where their lamps are, from the corner
  mini: { sea: [44, 62, 76], low: [132, 144, 150], high: [186, 194, 196], home: [204, 208, 204], old: [120, 98, 78] },
  buoy: { ore: '#e08a4a', crystal: '#58d6f0', stone: '#b9b3a6', oil: '#3a3440' },
};

/* ------------------------------------------------------------------ the art */

/*
 * art/storm (renderer/blend/storm_game.py). storm-art.js (window.STORM_ART) lists it. In the one-file build it's a bundle beside
 * the page (storm-art.js, with the pictures in it).
 */
const _stormArt = { state: '', img: new Map() };
const STORM_FIRST = /^(sea-0|low|raised|home|old)/;
function ensureStormArt() {
  if (_stormArt.state || typeof document === 'undefined') return;
  _stormArt.state = 'loading';
  const go = () => { if (!window.STORM_ART) { _stormArt.state = 'failed'; return; } _stormArt.state = 'in'; for (const n of Object.keys(window.STORM_ART).sort((a, b) => STORM_FIRST.test(b) - STORM_FIRST.test(a))) if (n !== 'data') stormPic(n); };
  if (window.STORM_ART) { go(); return; }
  const s = document.createElement('script');
  s.src = window.STORM_BUNDLE ? 'storm-art.js' : 'art/storm/storm-art.js'; s.fetchPriority = 'high';
  s.onload = go; s.onerror = () => { _stormArt.state = 'failed'; };
  document.head.appendChild(s);
}
/** Are the pictures here, or given up on? (The briefing stays till they are: briefingTick.) */
function stormArtIn() { return _stormArt.state === 'failed' || (_stormArt.state === 'in' && [..._stormArt.img.values()].every((e) => e.img || e.lost)); }
/** Another map is being drawn, or the browser lost what was drawn: let go of the pictures. */
function stormDrop() {
  if (_stormArt.state === 'in') { for (const e of _stormArt.img.values()) if (e.mips) for (const m of e.mips) m.width = m.height = 0; _stormArt.img.clear(); _stormArt.state = ''; }
  for (const k in STORM_V) delete STORM_V[k];
}
/** Picture `name` as an entry the game's art functions take ({ img }), or null till it's in. */
function stormPic(name) {
  let e = _stormArt.img.get(name);
  if (!e) {
    ensureStormArt();
    if (_stormArt.state !== 'in' || !window.STORM_ART[name]) return null;
    e = { img: null, key: 'storm-' + name }; _stormArt.img.set(name, e);
    const d = window.STORM_ART.data;
    loadImg(d && d[name] ? d[name] : `art/storm/${name}.webp`, (img) => { e.img = img; }, () => { e.lost = true; }, true);
  }
  return e.img ? e : null;
}
/** Draw `name` with its corner (or its spot) at (x, y) on the screen, `k` times its size; oy, h: only the part of it from oy down, h tall (0 to 1). */
function stormPut(ctx, name, x, y, z, k = 1, oy = 0, h = 1) {
  const e = stormPic(name); if (!e) return false;
  const [w, t, ax, ay] = window.STORM_ART[name], s = z * k, im = artMip(e, w * s * R.dpr);
  ctx.drawImage(im, 0, oy * im.height, im.width, h * im.height, x - ax * s, y - ay * s + oy * t * s, w * s, h * t * s);
  return true;
}

/* ------------------------------------------------------------------ the clock, the wave and the calm */

const STORM_V = {};
const stormEase = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
/** What this screen keeps, once a frame: a clock that runs on between the game's steps, and the wave under way or just past. */
function stormFrame() {
  const V = STORM_V, G = S.stilt;
  if (V.of !== G) { for (const k in V) delete V[k]; Object.assign(V, { of: G, t: S.time, at: R.time, sp: 1, s0: S.time, r0: R.time, wave: null, wash: new Map(), calm: stiltCalm() ? 1 : 0, n: -1 }); }
  if (V.at === R.time) return V;
  const dt = Math.min(0.2, R.time - V.at); V.at = R.time;
  if (R.time - V.r0 > 0.4) { V.sp += (clamp((S.time - V.s0) / (R.time - V.r0), 0, 8) - V.sp) * 0.6; V.s0 = S.time; V.r0 = R.time; }
  V.t += dt * V.sp; const off = S.time - V.t; V.t = Math.abs(off) > 1.5 ? S.time : V.t + off * Math.min(1, dt * 6);
  V.calm += ((stiltCalm() ? 1 : 0) - V.calm) * Math.min(1, dt * 0.35);
  // The rules start on the next wave once this one is over the last deck: here it rolls on off the map.
  const w = G.wv;
  if (w.said && (!V.wave || V.wave.n !== w.n)) V.wave = { n: w.n, dir: w.dir, at: w.at, span: (w.dir % 2 ? G.cw : G.ch) * STILT.cell };
  if (V.wave && !V.wave.roar && stormCrest(V) > stormAlong(V.wave.dir, R.cam.x, R.cam.y) - 18) { V.wave.roar = true; sfx('bigwave', R.cam.x, R.cam.y); } // (heard as it reaches the view)
  if (V.wave && stormCrest(V) > V.wave.span + 60) V.wave = null;
  return V;
}
/** How far the wave's crest has come, in tiles from the side of the map it comes from (below 0: not here yet). */
function stormCrest(V) { return (V.t - V.wave.at) * STILT.wave.speed; }
/** The point (x, y), in tiles from the side the wave comes from. */
function stormAlong(d, x, y) { return d === 0 ? y : d === 1 ? S.W - x : d === 2 ? S.H - y : x; }
/** The day's light under the storm: gray, whatever the hour (daynight.js). */
function stormGrade(st) { const m = (st.mul[0] + st.mul[1] + st.mul[2]) / 3, a = (st.add[0] + st.add[1] + st.add[2]) / 3, to = [0.95, 1, 1.05]; return { ...st, mul: st.mul.map((v, k) => v + (m * to[k] - v) * 0.75), add: st.add.map((v, k) => v + (a * to[k] - v) * 0.75) }; }
/** The storm as the game's own rain (weatherAt): it lets up in a calm. */
function stormWeather() {
  const V = STORM_V.of === S.stilt ? STORM_V : null, c = V ? V.calm : stiltCalm() ? 1 : 0;
  return c > 0.97 ? null : { kind: 'rain', k: 0.62 * (1 - c), front: 1, dir: 1, slot: 1, x: 60 };
}

/* ------------------------------------------------------------------ under the ground: the sea and the decks */

/** The ground of a tile (paintGround): clear, for what lies under it shows. */
function sholdGround(ctx, x, y) { ctx.clearRect(x, y, TP, TP); }

/** Each copy of a picture `side` tiles square ends on a whole pixel, where the next one starts. */
function stormFill(ctx, im, side, X, Y, z, W, H) {
  const s = side * z, e = (v) => Math.round(v * R.dpr) / R.dpr; let x0 = X % s, y0 = Y % s; if (x0 > 0) x0 -= s; if (y0 > 0) y0 -= s;
  for (let y = y0; y < H; y += s) for (let x = x0; x < W; x += s) ctx.drawImage(im, e(x), e(y), e(x + s) - e(x), e(y + s) - e(y));
}
/** The whole screen, before the ground is drawn over it. */
function sholdSea(ctx, ox, oy, z) {
  const V = stormFrame(), U = STORM_UI, T = natStill() ? 0 : R.time, W = R.w, H = R.h, saver = natSaver(), G = S.stilt;
  ctx.save(); ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = `rgb(${U.mini.sea})`; ctx.fillRect(0, 0, W, H);
  // Three of its frames at a time, weighed so that the water is as sharp at every moment (two, one fading into the next, pulse).
  const n = U.frames, f = saver ? 0 : (T / U.loop * n) % n, a = Math.floor(f), u = f - a, px = U.sea * z * R.dpr, lay = saver ? [[0, 1]] : [[a, (1 - u) ** 2 / 2], [a + 1, 0.5 + u - u * u], [a + 2, u * u / 2]];
  let sum = 0; for (const [k, w] of lay) { const e = stormPic('sea-' + k % n) || (sum ? null : stormPic('sea-0')); if (!e || w < 0.004) continue; sum += w; ctx.globalAlpha = w / sum; stormFill(ctx, artMip(e, px), U.sea, ox, oy, z, W, H); }
  ctx.globalAlpha = 1;
  // Broad patches of darker and lighter water, so the picture's repeats don't show.
  const s = z / 5;
  wxLayer(ctx, wxTex('10,20,30', 0.36, 0.82), s, s * 0.8, ox + T * 0.35 * z, oy + T * 0.2 * z, 0.55);
  wxLayer(ctx, wxTex('150,178,190', 0.5, 0.95), s * 1.3, s, ox - T * 0.25 * z + 90, oy + T * 0.3 * z + 40, 0.1 + 0.1 * V.calm);
  if (V.wave) stormWave(ctx, V, ox, oy, z);
  // Past the edge of the map the water is darker.
  const mw = S.W * z, mh = S.H * z;
  if (ox > 0 || oy > 0 || ox + mw < W || oy + mh < H) {
    const p = new Path2D(); p.rect(0, 0, W, H); p.rect(ox, oy, mw, mh); ctx.fillStyle = 'rgba(6,11,17,0.55)'; ctx.fill(p, 'evenodd');
  }
  stormBuoys(ctx, ox, oy, z, T);
  const seen = (c, m) => { const [i, j] = stiltAt(c); return ox + (i + 5 + m) * z > 0 && ox + (i - 1) * z < W && oy + (j + 7 + m) * z > 0 && oy + (j - 1.5) * z < H; };
  // Decks going down, then the ones standing, the far ones first.
  const falls = S.fx.filter((q) => q.type === 'deckfall' && q.t >= 0 && q.t < q.life);
  const sites = new Map(); for (const b of S.buildings) if (b.dk && !b.dead) sites.set(b.dk[0], b);
  for (let c = 0; c < G.k.length; c++) {
    const k = G.k[c], b = sites.get(c); if (!k && !b && !falls.length) continue;
    const [i, j] = stiltAt(c), x = ox + i * z, y = oy + j * z;
    for (const q of falls) if (stiltOf(q.x, q.y) === c) stormFalling(ctx, q, x, y, z);
    if (!seen(c, k > 2 ? 8 : 0)) continue;
    if (k === 3 || k === 4) { const cw = G.cw; if ((c % cw && G.k[c - 1] === k) || (c >= cw && G.k[c - cw] === k)) continue; stormPut(ctx, k === 3 ? 'home' : 'old', x, y, z); continue; } // (one picture for all its cells)
    const kind = k === 2 ? 'raised' : 'low', tilt = k ? stiltTilt(c) : null;
    if (tilt) {
      const u = clamp(1 - (tilt[1] - V.t) / STILT.tip, 0, 1), sway = natStill() ? 0 : Math.sin(T * 2.3 + c) * (0.03 + 0.05 * u);
      ctx.save(); ctx.translate(x + 2 * z, y + 2 * z); ctx.rotate(sway * 0.35); stormPut(ctx, `fall-${kind}-${Math.min(3, Math.floor(u * 3.6))}`, -2 * z + sway * z, -2 * z, z); ctx.restore();
      continue;
    }
    if (k) stormPut(ctx, `${kind}-${stormLook(c)}`, x, y, z);
    if (b && b.dk[1] <= 2) stormRising(ctx, b, k, x, y, z);
    if (k) { if (V.wash.size || V.wave) stormLace(ctx, V, c, x, y, z, T); stormWalls(ctx, G.wl[c], b && b.dk[1] >= STILT_JOB.WALL ? b : null, x, y, z); }
  }
  stormTrays(ctx, ox, oy, z);
  ctx.restore();
}
/** The trays of soil under the groves and crops on the decks. */
function stormTrays(ctx, ox, oy, z) {
  const x0 = Math.max(0, Math.floor(-ox / z)), x1 = Math.min(S.W - 1, Math.floor((R.w - ox) / z)), y0 = Math.max(0, Math.floor(-oy / z)), y1 = Math.min(S.H - 1, Math.floor((R.h - oy) / z));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const r = S.res[j * S.W + i]; if (r === R_STALK || r === R_CROP) stormPut(ctx, 'tray', ox + i * z, oy + j * z, z); }
}
/** Which of its kind's three pictures the deck on cell c has: a lamp on every third or so. */
function stormLook(c) { const h = hash2(c, 7, 23); return h < 0.24 ? 1 : h < 0.44 ? 2 : 3; }
/** A deck being built (or a low one being raised) by site b. */
function stormRising(ctx, b, k, x, y, z) {
  const kind = b.dk[1] === STILT_JOB.HIGH ? 'raised' : 'low', p = b.progress || 0;
  if (p > 0) { ctx.save(); ctx.globalAlpha = k ? 0.85 : 1; stormPut(ctx, `up-${kind}-${p < 0.34 ? 1 : p < 0.67 ? 2 : 3}`, x, y, z); ctx.restore(); }
  else stormFrameRect(ctx, x, y, z, PLAYER_COLORS[b.owner] || '#fff', 0.7);
}
function stormFrameRect(ctx, x, y, z, col, al, fill) {
  ctx.save(); ctx.globalAlpha = al; if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, 4 * z, 4 * z); }
  ctx.setLineDash([z * 0.32, z * 0.2]); ctx.lineWidth = Math.max(3, z * 0.1); ctx.strokeStyle = 'rgba(6,14,22,0.6)'; ctx.strokeRect(x + 0.1 * z, y + 0.1 * z, 3.8 * z, 3.8 * z);
  ctx.lineWidth = Math.max(1.5, z * 0.055); ctx.strokeStyle = col; ctx.strokeRect(x + 0.1 * z, y + 0.1 * z, 3.8 * z, 3.8 * z); ctx.restore();
}
/** Its sea walls (bits a side), and the one site b is putting up. */
function stormWalls(ctx, bits, b, x, y, z) {
  for (let d = 0; d < 4; d++) {
    const on = bits & (1 << d), up = b && b.dk[1] - STILT_JOB.WALL === d; if (!on && !up) continue;
    ctx.save(); if (!on) ctx.globalAlpha = 0.35 + 0.5 * (b.progress || 0);
    stormPut(ctx, 'wall-' + 'nesw'[d], x, y, z); ctx.restore();
  }
}
/** A deck on its way down (the effect 'deckfall'). */
function stormFalling(ctx, q, x, y, z) {
  const u = q.t / q.life, n = 3 + Math.min(10, Math.floor(u * 11)), kind = q.kind === 2 ? 'raised' : 'low';
  ctx.save(); ctx.globalAlpha = 1 - stormEase(0.82, 1, u); stormPut(ctx, `fall-${kind}-${n}`, x, y, z);
  // White water where it goes under.
  const m = natSaver() ? 7 : 16;
  for (let k = 0; k < m; k++) {
    const a = k / m * 6.2832 + hash2(k, q.seed, 1), at = 0.12 + 0.5 * hash2(k, q.seed, 2), v = clamp((u - at) / (1 - at), 0, 1); if (v <= 0) continue;
    const r = (1.2 + 1.7 * v) * z, e = stormPic('froth'); if (!e) break;
    const w = (1.1 + 1.6 * v) * z * (0.7 + 0.6 * hash2(k, q.seed, 3)); ctx.globalAlpha = 0.8 * Math.sin(v * Math.PI) ; ctx.drawImage(artMip(e, w * R.dpr), x + 2 * z + Math.cos(a) * r - w / 2, y + 2.6 * z + Math.sin(a) * r * 0.8 - w / 2, w, w);
  }
  ctx.restore();
}
/** The buoys: one over each field under water, its color what lies there. */
function stormBuoys(ctx, ox, oy, z, T) {
  const G = S.stilt, V = STORM_V, key = Object.keys(G.bed).length;
  if (V.bedN !== key) {
    V.bedN = key; const by = new Map();
    for (const t in G.bed) { const c = stiltCell(+t), q = by.get(c) || { c, x: 0, y: 0, n: 0, left: 0, r: G.bed[t][0] }; q.x += (t % S.W) + 0.5; q.y += ((t / S.W) | 0) + 0.5; q.n++; q.left += G.bed[t][1]; by.set(c, q); }
    V.buoys = [...by.values()].map((q) => ({ ...q, x: q.x / q.n, y: q.y / q.n })).sort((p, q) => p.y - q.y);
  }
  for (const q of V.buoys) {
    const X = ox + q.x * z, Y = oy + q.y * z; if (X < -2 * z || Y < -2 * z || X > R.w + 2 * z || Y > R.h + 2 * z) continue;
    const w = V.wave ? stormAlong(V.wave.dir, q.x, q.y) - stormCrest(V) : 99, lift = Math.exp(-((w + 1.2) ** 2) / 3), p = T * 0.9 + q.c;
    ctx.save(); ctx.translate(X + Math.sin(p * 0.7) * 0.05 * z, Y + (Math.sin(p) * 0.06 - 0.9 * lift) * z); ctx.rotate(Math.sin(p * 0.83 + 1) * 0.07 + 0.35 * lift); stormPut(ctx, 'buoy-' + stormRes(q.r), 0, 0, z, z < 22 ? Math.min(1.7, 22 / z) : 1); ctx.restore();
  }
}
function stormRes(r) { return r === R_ORE ? 'ore' : r === R_CRYSTAL ? 'crystal' : r === R_OIL ? 'oil' : 'stone'; }
/** The giant wave, all along its crest. */
function stormWave(ctx, V, ox, oy, z) {
  const w = V.wave, d = w.dir, e = stormPic('wave-' + 'nesw'[d]); if (!e) return;
  const U = STORM_UI, c = stormCrest(V), flat = d % 2 === 0, [back, ahead] = U.crest, L = U.long * z, im = artMip(e, (flat ? U.long : back + ahead) * z * R.dpr);
  const at = d === 0 || d === 3 ? c : (flat ? S.H : S.W) - c, lo = (flat ? oy : ox) + (at - (d === 0 || d === 3 ? back : ahead)) * z, h = (back + ahead) * z, end = flat ? R.w : R.h, r = (v) => Math.round(v * R.dpr) / R.dpr;
  if (lo > (flat ? R.h : R.w) || lo + h < 0) return;
  let s = ((flat ? ox : oy) + c * 0.25 * z) % L; if (s > 0) s -= L;
  for (; s < end; s += L) { const a = r(s), l = r(s + L) - a; if (flat) ctx.drawImage(im, a, lo, l, h); else ctx.drawImage(im, lo, a, h, l); }
}
/** The foam a wave leaves on the low deck of cell c, sliding off the way it went. */
function stormLace(ctx, V, c, x, y, z, T) {
  const w = V.wave; if (w && S.stilt.k[c] === 1 && !stiltDry(c, w.dir)) { const [mx, my] = stiltMid(c), p = (stormCrest(V) - stormAlong(w.dir, mx, my)) / STILT.wave.speed; if (p > -0.2 && p < 1) V.wash.set(c, [V.t, w.dir]); }
  const q = V.wash.get(c); if (!q) return;
  const age = V.t - q[0], U = STORM_UI, e = stormPic('lace'); if (age > U.lace || age < -1) { V.wash.delete(c); return; } if (!e) return;
  const [dx, dy] = STILT_SIDE[(q[1] + 2) % 4], go = 2.4 * (1 - Math.exp(-age * 0.8)), im = artMip(e, 6 * z * R.dpr);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, 4 * z, 4 * z); ctx.clip();
  ctx.globalAlpha = 0.45 * (1 - age / U.lace); ctx.fillStyle = 'rgb(58,84,98)'; ctx.fillRect(x, y, 4 * z, 4 * z); // (wet)
  ctx.globalAlpha = 0.95 * Math.pow(1 - age / U.lace, 1.2); const sx = x + dx * go * z - 6 * z, sy = y + dy * go * z - 6 * z;
  for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) ctx.drawImage(im, sx + a * 6 * z, sy + b * 6 * z, 6 * z, 6 * z);
  ctx.restore();
}

/* ------------------------------------------------------------------ over the robots */

function sholdOver(ctx, ox, oy, z, v0, v1) {
  const V = stormFrame(), G = S.stilt, T = natStill() ? 0 : R.time, w = V.wave, inV = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  ctx.save();
  if (w) {
    const crest = stormCrest(V), wet = [], hit = [];
    for (let c = 0; c < G.k.length; c++) {
      if (!G.k[c]) continue; const [x, y] = stiltMid(c); if (!inV(x, y, 3)) continue;
      const p = crest - stormAlong(w.dir, x, y); if (p < -5 || p > 9) continue;
      if (G.k[c] === 1 && !stiltDry(c, w.dir)) wet.push(c);
      else { const q = stiltNext(c, w.dir); if (q < 0 || !G.k[q] || (G.k[q] === 1 && !stiltDry(q, w.dir))) hit.push([c, p + 2]); }
    }
    // It washes over the low decks...
    if (wet.length) { ctx.save(); ctx.beginPath(); for (const c of wet) { const [i, j] = stiltAt(c); ctx.rect(ox + i * z, oy + j * z, 4 * z, 4 * z); } ctx.clip(); ctx.globalAlpha = 0.9 * (1 - 0.35 * (typeof fxNight === 'function' ? fxNight() : 0)); stormWave(ctx, V, ox, oy, z); ctx.restore(); }
    // ...and breaks against what stands in its way.
    const e = stormPic('froth'); if (e) for (const [c, p] of hit) {
      const u = clamp((p + 1) / 7, 0, 1); if (u <= 0 || u >= 1) continue;
      const [i, j] = stiltAt(c), [sx, sy] = STILT_SIDE[w.dir], n = natSaver() ? 3 : 7;
      for (let k = 0; k < n; k++) {
        const a = (k + 0.5 + 0.5 * (hash2(k, c, 5) - 0.5)) / n * 4, up = (0.5 + 1.5 * hash2(k, c, 6)) * Math.sin(Math.min(1, u * 1.5) * Math.PI), r = (0.7 + 1.1 * u) * z * (0.7 + 0.6 * hash2(k, c, 7));
        const X = ox + (sx ? i + 2 + 2.1 * sx : i + a) * z, Y = oy + ((sy ? j + 2 + 2.1 * sy : j + a) - up) * z;
        ctx.globalAlpha = 0.8 * Math.sin(u * Math.PI); ctx.drawImage(artMip(e, 2 * r * R.dpr), X - r, Y - r, 2 * r, 2 * r);
      }
    }
    ctx.globalAlpha = 1;
  }
  stormLamps(ctx, ox, oy, z, inV, T);
  // Buildings struck by lightning, off for a while: sparks run over them.
  for (const b of S.buildings) if (b.zapT > S.time && !b.dead && inV(b.x, b.y, 2)) {
    const k = Math.floor(T * 9), n = 2; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(160,210,255,0.9)'; ctx.lineWidth = Math.max(1, z * 0.035);
    for (let q = 0; q < n; q++) { if (hash2(k, b.id + q, 3) > 0.55) continue; const a = hash2(k, b.id + q, 4) * 6.28, m = bCentre(b), X = ox + m.x * z, Y = oy + (m.y - 0.2) * z, r = 0.45 * z; ctx.beginPath(); boltPath(ctx, X + Math.cos(a) * r, Y + Math.sin(a) * r, X - Math.cos(a + 0.7) * r, Y - Math.sin(a + 0.7) * r, z * 0.16, k * 7 + q + b.id, 5); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
  }
  stormLegBars(ctx, ox, oy, z, inV, V);
  ctx.restore();
  if (typeof stormAimDraw === 'function') stormAimDraw(ctx, ox, oy, z); // (js/stormhold-orders-ui.js)
}
/** The decks' lamps: warm pools of light, brighter in the dark. */
function stormLamps(ctx, ox, oy, z, inV, T) {
  const G = S.stilt, n = typeof fxNight === 'function' ? fxNight() : 0, al = 0.10 + 0.5 * n, glow = saltDisc('255,206,128', 0), red = saltDisc('255,80,60', 0); if (z < 7) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const lamp = (x, y, r, im, a) => { if (!inV(x, y, r)) return; ctx.globalAlpha = a; ctx.drawImage(im, ox + (x - r) * z, oy + (y - r) * z, 2 * r * z, 2 * r * z); };
  for (let c = 0; c < G.k.length; c++) {
    const k = G.k[c]; if (!k || stiltTilt(c)) continue; const [i, j] = stiltAt(c), first = !((c % G.cw && G.k[c - 1] === k) || (c >= G.cw && G.k[c - G.cw] === k));
    if (k < 3) { const v = stormLook(c); if (v < 3) { const [x, y] = STORM_UI.lamp.low[v - 1]; lamp(i + x, j + y - 0.2, 2.1, glow, al * 0.75); lamp(i + x, j + y - 0.45, 0.5, glow, al); } }
    else if (first && k === 3) for (const [x, y] of STORM_UI.lamp.home) { lamp(i + x, j + y - 0.2, 2.8, glow, al * 0.8); lamp(i + x, j + y - 0.5, 0.6, glow, al); }
    else if (first) { const on = Math.sin(T * 2.2 + c) > 0.55; for (const [x, y] of STORM_UI.lamp.old) if (on) lamp(i + x, j + y - 0.3, 1.1, red, 0.35 + 0.4 * n); }
  }
  ctx.restore();
}
/** What is left of a deck's legs, once shot at; and a deck about to fall. */
function stormLegBars(ctx, ox, oy, z, inV, V) {
  const G = S.stilt; if (typeof R !== 'undefined' && R.clean >= 2) return;
  for (let c = 0; c < G.k.length; c++) {
    const full = stiltLegs(c); if (!full) continue; const q = stiltTilt(c), [i, j] = stiltAt(c); if ((!q && G.leg[c] >= full) || !inV(i + 2, j + 2, 4)) continue;
    const w = 2.4 * z, h = Math.max(4, z * 0.13), x = ox + (i + 0.8) * z, y = oy + (j + 3.72) * z, k = q ? clamp((q[1] - V.t) / STILT.tip, 0, 1) : G.leg[c] / full;
    if (q) { const on = natStill() || Math.sin(R.time * 9) > -0.3; stormFrameRect(ctx, ox + i * z, oy + j * z, z, '#ff5a4a', on ? 0.95 : 0.4); }
    ctx.fillStyle = 'rgba(6,14,22,0.8)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2); ctx.fillStyle = q || k < 0.35 ? '#ff5a4a' : k < 0.7 ? '#ffc04d' : '#7ee08a'; ctx.fillRect(x, y, w * k, h);
    if (z > 15) stormText(ctx, q ? `Falling in ${Math.max(1, Math.ceil(q[1] - S.time))}` : 'Legs', x + w / 2, y - Math.max(8, z * 0.22), q ? '#ffb0a6' : '#dfe9ee', z);
  }
}
function stormText(ctx, s, x, y, col, z) { ctx.font = `700 ${Math.max(11, Math.min(17, z * 0.34))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,16,28,0.88)'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); }

/** The effects of this map: a deck falling (drawn with the decks) and a lightning strike. False for any other. */
function stormFx(ctx, f, x, y, z, k) {
  if (f.type === 'deckfall') return true;
  if (f.type === 'splash') { // water thrown up by what falls in, or by the wave
    const e = stormPic('froth'); if (!e) return true; const r0 = (f.r || 0.8) * z, sd = Math.floor((f.seed || 0) * 997) + 1; ctx.save();
    ctx.strokeStyle = `rgba(222,234,240,${0.4 * (1 - k)})`; ctx.lineWidth = Math.max(1, z * 0.05 * (1 - k)); ctx.beginPath(); ctx.ellipse(x, y, r0 * (0.4 + 0.9 * k), r0 * (0.28 + 0.62 * k), 0, 0, 6.3); ctx.stroke();
    for (let q = 0; q < 6; q++) { const a = q * 1.05 + hash2(q, sd, 1), d = r0 * 0.75 * k * (0.5 + hash2(q, sd, 2)), up = r0 * 0.9 * Math.sin(Math.min(1, k * 1.4) * Math.PI) * hash2(q, sd, 3), w = r0 * (0.35 + 0.75 * k) * (0.6 + 0.6 * hash2(q, sd, 4)); ctx.globalAlpha = 0.75 * (1 - k) ** 0.8; ctx.drawImage(artMip(e, 2 * w * R.dpr), x + Math.cos(a) * d - w, y + Math.sin(a) * d * 0.7 - up - w, 2 * w, 2 * w); }
    ctx.restore(); return true;
  }
  if (f.type !== 'skybolt') return false;
  const sd = Math.floor((f.seed || 0) * 997) + 3, on = k < 0.16 || (k > 0.28 && k < 0.42) ? 1 : k < 0.28 ? 0.25 : Math.max(0, 1 - (k - 0.42) / 0.58) * 0.5, top = Math.min(-20, y - 14 * z), lean = (hash2(sd, 1, 9) - 0.5) * 7 * z;
  if (on <= 0) return true;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (k < 0.45 && !natStill()) { ctx.fillStyle = `rgba(190,214,255,${0.13 * on})`; ctx.fillRect(0, 0, R.w, R.h); }
  const r = (2.6 - k) * z; ctx.globalAlpha = 0.75 * on; ctx.drawImage(saltDisc('200,224,255', 0.08), x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = 1;
  const seg = Math.max(8, Math.min(26, Math.round((y - top) / 34)));
  for (const [w, col, a] of [[0.42, '90,140,255', 0.22], [0.17, '150,196,255', 0.55], [0.06, '246,250,255', 1]]) {
    ctx.strokeStyle = `rgba(${col},${a * on})`; ctx.lineWidth = Math.max(1.2, w * z);
    ctx.beginPath(); boltPath(ctx, x + lean, top, x, y, z * 1.1, sd, seg);
    for (let q = 0; q < 3; q++) { const u = 0.35 + 0.2 * q, bx = x + lean * (1 - u), by = top + (y - top) * u, s = q % 2 ? 1 : -1; boltPath(ctx, bx, by, bx + s * (1.2 + hash2(sd, q, 11)) * z, by + (1.3 + hash2(sd, q, 12)) * z, z * 0.4, sd + q * 13, 6); }
    ctx.stroke();
  }
  ctx.restore();
  return true;
}

/* ------------------------------------------------------------------ the Lightning Rod, and a deck's site */

/** The Lightning Rod's picture on a tile of size s with its middle at (cx, cy), its rings the owner's color. False till it's in. */
function stormRod(ctx, cx, cy, s, owner, b) {
  if (!stormPic('rod')) return false;
  stormPut(ctx, 'rod', cx, cy, s);
  const team = stormTint(owner); if (team) { const [w, h, ax, ay] = window.STORM_ART['rod-team']; ctx.drawImage(team, cx - ax * s, cy - ay * s, w * s, h * s); }
  if (b && b.rodT && S && S.time - b.rodT < 1.2) { const u = (S.time - b.rodT) / 1.2, r = (0.8 + u) * s; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8 * (1 - u); ctx.drawImage(saltDisc('170,214,255', 0.1), cx - r, cy - 1.9 * s - r, 2 * r, 2 * r); ctx.restore(); }
  return true;
}
/** Its rings in player `owner`'s color. */
function stormTint(owner) {
  const e = stormPic('rod-team'); if (!e) return null; const col = PLAYER_COLORS[owner] || '#cccccc';
  e.team = e.team || {}; if (e.team[col]) return e.team[col];
  const c = saltCanvas(e.img.width, e.img.height), g = c.getContext('2d'); g.drawImage(e.img, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(e.img, 0, 0);
  return (e.team[col] = c);
}
/** A deck's site (drawSite): what it is to be is drawn with the decks, here only how far it has come. */
function stormSite(ctx, cx, cy, s, owner, b) {
  if (R.clean >= 2 || !b.dk) return;
  const [c, job] = b.dk, wall = job >= STILT_JOB.WALL, [mx, my] = stiltMid(c), x = cx + (wall ? 0 : (mx - b.x - 0.5) * s), y = cy + (wall ? 0 : (my - b.y - 0.5) * s), w = (wall ? 1 : 2) * s, h = Math.max(4, s * 0.12);
  ctx.fillStyle = 'rgba(6,14,22,0.75)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); ctx.fillStyle = PLAYER_COLORS[owner]; ctx.fillRect(x - w / 2, y, w * (b.progress || 0), h);
  if (s > 17 && !wall) stormText(ctx, stiltJobName(b), x, y - Math.max(9, s * 0.26), '#eef6fa', s);
}

/* ------------------------------------------------------------------ the minimap and the menu */

function stormMiniColor(t) { const M = STORM_UI.mini, k = S.stilt.k[stiltCell(t)]; return [M.sea, M.low, M.high, M.home, M.old][k]; }
/** On the minimap: the buoys, a deck about to fall, and the wave with the way it goes (s: a tile's width there). */
function stormMini(g, s) {
  const G = S.stilt, V = STORM_V, U = STORM_UI; g.save();
  if (V.buoys && V.of === G) for (const q of V.buoys) { g.fillStyle = 'rgba(8,16,24,0.7)'; g.beginPath(); g.arc(q.x * s, q.y * s, Math.max(2, 1.25 * s), 0, 6.3); g.fill(); g.fillStyle = U.buoy[stormRes(q.r)]; g.beginPath(); g.arc(q.x * s, q.y * s, Math.max(1.4, 0.9 * s), 0, 6.3); g.fill(); }
  for (const q of G.tilt) { const [i, j] = stiltAt(q[0]); g.fillStyle = '#ff5a4a'; g.fillRect(i * s, j * s, 4 * s, 4 * s); }
  const w = V.of === G && V.wave; if (w) {
    const W = S.W * s, H = S.H * s, c = stormCrest(V), d = w.dir, flat = d % 2 === 0, at = clamp(c, 0, w.span), p = d === 0 || d === 3 ? at * s : (flat ? H : W) - at * s, [dx, dy] = STILT_SIDE[(d + 2) % 4];
    if (c < w.span) {
      g.strokeStyle = c < 0 && Math.sin(R.time * 6) < 0 ? 'rgba(220,236,242,0.45)' : 'rgba(236,246,250,0.95)'; g.lineWidth = Math.max(2.5, 1.6 * s); g.beginPath(); if (flat) { g.moveTo(0, p); g.lineTo(W, p); } else { g.moveTo(p, 0); g.lineTo(p, H); } g.stroke();
      g.fillStyle = '#ffffff'; for (const k of [0.25, 0.5, 0.75]) { const x = flat ? W * k : p, y = flat ? p : H * k, r = Math.max(5, 2.6 * s); g.beginPath(); g.moveTo(x + dx * r * 1.7, y + dy * r * 1.7); g.lineTo(x + dy * r, y - dx * r); g.lineTo(x - dy * r, y + dx * r); g.closePath(); g.fill(); }
    }
  }
  g.restore();
}
/** Its card in the map picker (mapThumb). */
function stormThumb(D) {
  const { ctx, x0, y0, mw, mh, X, Y } = D, L = STILT.small, { cw, ch } = L;
  const g = ctx.createLinearGradient(x0, y0, x0 + mw, y0 + mh); g.addColorStop(0, '#3b5363'); g.addColorStop(0.5, '#263a48'); g.addColorStop(1, '#354c5a'); ctx.fillStyle = g; ctx.fillRect(x0, y0, mw, mh);
  ctx.strokeStyle = 'rgba(206,222,228,0.34)'; ctx.lineWidth = Math.max(0.8, mw * 0.008); for (let k = 0; k < 26; k++) { const x = X(hash2(k, 1, 3)), y = Y(hash2(k, 2, 3)), l = mw * (0.04 + 0.08 * hash2(k, 3, 3)); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l * 0.5, y - l * 0.28, x + l, y - l * 0.2); ctx.stroke(); }
  const box = (a, b, w, h, col) => { for (const f of [0, 1]) { const u = f ? cw - a - w : a, v = f ? ch - b - h : b, x = X(u / cw), y = Y(v / ch), W = X((u + w) / cw) - x, H = Y((v + h) / ch) - y; ctx.fillStyle = 'rgba(8,16,22,0.6)'; ctx.fillRect(x, y + H * 0.25, W, H); ctx.fillStyle = col; ctx.fillRect(x, y, W, H); ctx.strokeStyle = 'rgba(20,28,34,0.55)'; ctx.lineWidth = 0.7; ctx.strokeRect(x, y, W, H); } };
  for (const [a, b] of [[4, 6], [5, 6], [5, 7], [6, 7], [4, 5]]) box(a, b, 1, 1, '#9aa6ac');
  for (const [a, b] of L.old) box(a, b, 2, 2, '#8a6c52');
  box(L.home[0], L.home[1], 3, 3, '#d3d8d6');
  ctx.strokeStyle = 'rgba(238,246,248,0.95)'; ctx.lineWidth = Math.max(2, mw * 0.03); ctx.beginPath(); for (let k = 0; k <= 12; k++) { const x = X(k / 12), y = Y(0.13 + 0.018 * Math.sin(k * 1.7)); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  ctx.strokeStyle = '#dfeaff'; ctx.lineWidth = Math.max(1, mw * 0.011); ctx.beginPath(); boltPath(ctx, X(0.6), Y(0), X(0.53), Y(0.42), mw * 0.05, 5, 7); ctx.stroke();
}
/** Its swatch where a biome is shown. */
function stormSwatch(ctx, w, h) {
  const k = Math.max(w, h) / 6, sea = stormPic('sea-0'); ctx.fillStyle = `rgb(${STORM_UI.mini.sea})`; ctx.fillRect(0, 0, w, h);
  if (sea) ctx.drawImage(sea.img, 0, 0, 16 * k, 16 * k); stormPut(ctx, 'low-2', w * 0.42, h * 0.3, k);
}
/** The setup screen's preview of the map itself: the platforms, and the fields under the water. */
function stormPreview(g, m, s) {
  const G = m.stilt, W = G.cw * STILT.cell, M = STORM_UI.mini;
  for (let t = 0; t < m.terrain.length; t++) { const i = t % W, j = (t / W) | 0, k = G.k[Math.floor(j / 4) * G.cw + Math.floor(i / 4)]; g.fillStyle = `rgb(${k === 3 ? M.home : k === 4 ? M.old : hash2(i >> 2, j >> 2, 5) < 0.3 ? [52, 72, 86] : M.sea})`; g.fillRect(i * s, j * s, s + 0.5, s + 0.5); }
  for (const t in G.bed) { g.fillStyle = STORM_UI.buoy[stormRes(G.bed[t][0])]; g.fillRect((t % W) * s, ((t / W) | 0) * s, s, s); }
}

'use strict';
/*
 * Under the Ice's own animals (the owner's picks, Dec 26 2026; ART_GUIDE, Under the Ice: the animals): ringed seals, and
 * moon lanterns, jellyfish that glow. They come beside the shoals, sharks and big fish of js/ocean-life-ui.js, which they
 * share their way of swimming with (lifeGlide, lifeRound, lifeOut, lifeBody). Pictures: renderer/tools/render_ice_life.sh.
 *
 * To look at only, like those: read from S, never written to it, with random numbers of their own (lifeRnd).
 *
 * - A seal swims about under the ice, by preference toward a shoal, whose fish keep clear of it as of a shark. When its
 *   breath runs low it makes for the nearest daylight (the long crack, or a hole), comes up, floats there a while, and goes
 *   down again. An explosion near by sends it off.
 * - The jellyfish hang in the dark in small groups, and beat slowly from place to place. Each lights the sea bed under it
 *   (seaShine). They go dim for a few seconds after an explosion, and drift off from daylight.
 */

const ICE_LIFE = {
  of: null, k: -1, seals: [], jellies: [], day: [], dark: [], at: -99, falls: -1,
  seal: 1150, jelly: 300, // tiles of map to a seal, and to a jellyfish, at Auto
  breath: [38, 70], up: [5, 9], // seconds a seal stays down, and floats at the top
  tone: [0.8, 0.96, 1], // the cold light on a seal
  glow: [0.5, 0.86, 1], // a jellyfish's light on the sea bed
  J: { wide: 1.45, high: 0.967, px: 288, tall: 192, mid: 0.76, pace: 0.13, beat: 0.27, turn: 0.22 }, // its picture (its bell's width: 1 is `size` tiles), how fast it goes and beats
};
LIFE.seal = { body: 2.1, pace: 0.62, beat: 0.42, turn: 0.55, wide: 2.394, high: 1.197, px: 320, tall: 160, from: 0.044, to: 0.922 };

/** Where there is daylight to come up in, and where it is dark, looked at again now and then and when ice falls. */
function iceLifeLand() {
  const L = ICE_LIFE, P = S.ocean.ice.plate; L.at = R.time; L.falls = S.ice.falls; L.day = []; L.dark = [];
  for (let t = 0; t < P.length; t++) {
    const i = t % S.W, j = (t / S.W) | 0; if (i < 2 || j < 2 || i > S.W - 3 || j > S.H - 3 || S.terrain[t] !== T_GROUND || S.cave[t]) continue;
    if (iceDay(t)) { if (iceDay(t - 1) && iceDay(t + 1) && iceDay(t - S.W) && iceDay(t + S.W)) L.day.push(t); } else if (!iceDay(t - 2) && !iceDay(t + 2) && !iceDay(t - 2 * S.W) && !iceDay(t + 2 * S.W)) L.dark.push(t);
  }
}
/** Somewhere of `from` (tiles) that is open water, the best of a few by `score`; null: none. */
function iceLifePick(from, gap, score) {
  let best = null, bs = -1e9;
  for (let q = 0; q < 18 && from.length; q++) { const t = from[(lifeRnd() * from.length) | 0], x = (t % S.W) + lifeRnd(), y = ((t / S.W) | 0) + lifeRnd(); if (!lifeOpen(x, y, gap)) continue; const s = score(x, y); if (s > bs) { bs = s; best = [x, y]; } }
  return best;
}
/** The animals of this map, as many as the Graphics step has room for. */
function iceLifeStart(k) {
  const L = ICE_LIFE; if (L.of !== S) { L.of = S; L.seals = []; L.jellies = []; } L.k = k; iceLifeLand();
  const area = S.W * S.H, ns = k ? clamp(Math.round(area / L.seal), 2, 6) : 0, nj = Math.round((area / L.jelly) * k), r = (q) => q[0] + lifeRnd() * (q[1] - q[0]);
  while (L.seals.length < ns) { const p = iceLifePick(L.dark, 1.2, () => lifeRnd()) || lifeSpot(null, 1.2); L.seals.push({ x: p[0], y: p[1], a: lifeRnd() * 6.28, w: 0, v: LIFE.seal.pace, ph: lifeRnd(), pace: 0.9 + 0.2 * lifeRnd(), size: 0.9 + 0.18 * lifeRnd(), to: null, till: 0, air: r(L.breath) * lifeRnd(), up: 0, float: 0, scare: 0, fa: 0 }); }
  L.seals.length = Math.min(L.seals.length, ns);
  while (L.jellies.length < nj) { // (two to five together)
    const p = iceLifePick(L.dark, 0.8, (x, y) => Math.min(9, ...L.jellies.map((o) => Math.hypot(o.x - x, o.y - y))) + lifeRnd()); if (!p) break;
    const G = { x: p[0], y: p[1], to: null, till: 0 };
    for (let q = 0, n = 2 + ((lifeRnd() * 4) | 0); q < n && L.jellies.length < nj; q++) { const a = lifeRnd() * 6.28, d = 0.7 + 1.5 * lifeRnd(); L.jellies.push({ G, u: Math.cos(a) * d, s: Math.sin(a) * d, x: p[0] + Math.cos(a) * d, y: p[1] + Math.sin(a) * d, a: lifeRnd() * 6.28, w: 0, v: 0, ph: lifeRnd(), pace: 0.85 + 0.3 * lifeRnd(), size: 0.72 + 0.75 * lifeRnd() ** 1.6, dim: 0, id: 'jelly' + L.jellies.length }); }
  }
  L.jellies.length = Math.min(L.jellies.length, nj);
}

/** What went off at (x, y), felt `r` tiles off (lifeHear). */
function iceLifeHear(x, y, r) {
  for (const o of ICE_LIFE.seals) if (Math.hypot(o.x - x, o.y - y) < r + 1) { o.scare = 3; o.float = 0; o.to = null; o.fa = Math.atan2(o.y - y, o.x - x); }
  for (const o of ICE_LIFE.jellies) { const d = Math.hypot(o.x - x, o.y - y); if (d < r) o.dim = Math.max(o.dim, 7 * (1.2 - d / r)); }
}

/** Keep o out of the domes, and off the rock and the walls of ice. */
function iceLifeOff(o, gap, dt) {
  lifeOut(o, gap, dt); const w = lifeWall(o.x, o.y), l = Math.hypot(w[1], w[2]);
  if (w[0] > 0.4 && l > 1e-4) { const k = (Math.min(1, (w[0] - 0.4) * 3) * dt) / l; o.x += w[1] * k; o.y += w[2] * k; }
}

/** Seal o goes on by dt. */
function iceSeal(o, dt) {
  const L = ICE_LIFE, B = LIFE.seal, r = (q) => q[0] + lifeRnd() * (q[1] - q[0]), day = (() => { const i = Math.floor(o.x), j = Math.floor(o.y); return inMap(i, j) && iceDay(tIdx(i, j)); })();
  o.air -= dt; o.scare = Math.max(0, o.scare - dt);
  if (o.float > 0) { // at the top: it hangs there, turning a little
    o.float -= dt; o.up = Math.min(1, o.up + dt * 0.5); o.v += (0.07 - o.v) * Math.min(1, dt * 1.4); o.w += (0.12 * Math.sin(LIFE.t * 0.4 + o.pace * 40) - o.w) * Math.min(1, dt);
    o.a = lifeTurn(o.a + o.w * dt); o.x += Math.cos(o.a) * o.v * dt; o.y += Math.sin(o.a) * o.v * dt; o.ph = (o.ph + dt * B.beat * 0.3) % 1; iceLifeOff(o, 0.7, dt);
    if (o.float <= 0) { o.air = r(L.breath); o.to = null; }
    return;
  }
  o.up = Math.max(0, o.up - dt * 0.4);
  if (o.air <= 0 && day && !o.scare) { o.float = r(L.up); return; }
  if (!o.to || LIFE.t > o.till || Math.hypot(o.to[0] - o.x, o.to[1] - o.y) < 1.2) {
    const away = (x, y) => Math.abs(lifeTurn(Math.atan2(y - o.y, x - o.x) - (o.scare ? o.fa : o.a)));
    if (o.air < 6 && !o.scare) o.to = iceLifePick(L.day, 1, (x, y) => -Math.hypot(x - o.x, y - o.y) - 0.5 * away(x, y));
    else {
      const G = lifeRnd() < 0.45 ? LIFE.shoals[(lifeRnd() * LIFE.shoals.length) | 0] : null;
      o.to = G && !o.scare && Math.hypot(G.x - o.x, G.y - o.y) < 14 && lifeOpen(G.x, G.y, 1) ? [G.x, G.y] : iceLifePick(L.dark.length ? L.dark : L.day, 1, (x, y) => { const d = Math.hypot(x - o.x, y - o.y); return 2 * lifeRnd() - 0.8 * away(x, y) - Math.max(0, d - 11) * 0.5 - Math.max(0, 4 - d); });
    }
    o.till = LIFE.t + 22; if (!o.to) o.to = [o.x + Math.cos(o.a) * 3, o.y + Math.sin(o.a) * 3];
  }
  let wx = o.to[0] - o.x, wy = o.to[1] - o.y; const l = Math.hypot(wx, wy) || 1; wx /= l; wy /= l;
  lifeRound(o.x, o.y, wx, wy, 0.8, 2);
  lifeGlide(o, B, _way[0], _way[1], dt, o.scare ? 1 : o.air < 0 ? 0.25 : 0);
  iceLifeOff(o, 0.7, dt);
}
/** Jellyfish o goes on by dt: a push with every beat of its bell, then it glides. */
function iceJelly(o, dt) {
  const L = ICE_LIFE, J = L.J, G = o.G; o.dim = Math.max(0, o.dim - dt);
  if (!G.to || LIFE.t > G.till) { G.to = iceLifePick(L.dark, 0.8, (x, y) => { const d = Math.hypot(x - G.x, y - G.y); return lifeRnd() - Math.max(0, d - 6) * 0.4; }) || [G.x, G.y]; G.till = LIFE.t + 60 + 60 * lifeRnd(); G.x = G.to[0]; G.y = G.to[1]; }
  let wx = G.x + o.u - o.x, wy = G.y + o.s - o.y; const l = Math.hypot(wx, wy) || 1, near = l < 0.8; wx /= l; wy /= l;
  if (near) { wx = Math.cos(LIFE.t * 0.05 + o.pace * 90); wy = Math.sin(LIFE.t * 0.05 + o.pace * 90); }
  for (const q of L.jellies) if (q !== o) { const dx = o.x - q.x, dy = o.y - q.y, d = Math.hypot(dx, dy), m = 0.55 * (o.size + q.size); if (d < m && d > 1e-3) { wx += (dx / d) * (1 - d / m) * 2; wy += (dy / d) * (1 - d / m) * 2; } }
  lifeRound(o.x, o.y, wx, wy, 0.4, 1.2);
  const e = lifeTurn(Math.atan2(_way[1], _way[0]) - o.a), push = Math.max(0, Math.sin((o.ph - 0.12) * 6.283)); // (the bell closes in the first half of its beat)
  o.w += (clamp(e * 0.5, -J.turn, J.turn) - o.w) * Math.min(1, dt * 0.8); o.a = lifeTurn(o.a + o.w * dt);
  o.v += (J.pace * o.pace * (near ? 0.35 : 1) * (0.35 + 2.1 * push) - o.v) * Math.min(1, dt * (push ? 2.6 : 0.8));
  o.x += Math.cos(o.a) * o.v * dt; o.y += Math.sin(o.a) * o.v * dt; o.ph = (o.ph + dt * J.beat * o.pace * (near ? 0.75 : 1)) % 1;
  iceLifeOff(o, 0.35, dt);
}
/** Everyone goes on by dt (lifeTick). */
function iceLifeTick(dt) {
  const L = ICE_LIFE; if (L.of !== S || L.k !== LIFE.k) iceLifeStart(LIFE.k);
  if (R.time - L.at > 15 || R.time < L.at || L.falls !== S.ice.falls) iceLifeLand();
  for (const o of L.seals) iceSeal(o, dt);
  for (const o of L.jellies) iceJelly(o, dt);
}

/** They are drawn (drawLife): pass 0 their shadows, and the jellyfish's light on the sea bed; pass 2 over everything on it. */
function drawIceLife(ctx, ox, oy, z, v0, v1, pass) {
  const L = ICE_LIFE, B = LIFE.seal, J = L.J, al = ctx.globalAlpha; if (L.of !== S || !LIFE.k || pass === 1) return;
  const see = (o, r) => o.x > v0.x - r && o.x < v1.x + r && o.y > v0.y - r && o.y < v1.y + r;
  const pic = z >= 7 && seaImg('life-jelly'), light = z >= 7 && seaImg('life-jelly-light');
  for (const o of L.jellies) {
    if (!see(o, 4)) continue;
    const on = 1 - 0.75 * Math.min(1, o.dim), beat = 0.86 + 0.14 * Math.sin((o.ph + 0.1) * 6.283);
    if (pass === 0) { seaShine(o.id, o.x, o.y + 0.25, 1.9 * o.size + 0.7, L.glow, 0.62 * on * beat); continue; }
    if (!pic || !light || !see(o, 1.5)) continue;
    const w = o.size * J.wide * z, h = (w * J.tall) / J.px, at = o.ph * 16, f = at - Math.floor(at);
    ctx.save(); ctx.translate(ox + o.x * z, oy + (o.y - 0.12) * z); ctx.rotate(o.a); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (const [im, k, op] of [[pic, 0.7 + 0.25 * on, 'source-over'], [light, 0.42 * on * beat, 'lighter']]) { ctx.globalCompositeOperation = op; for (let q = 0; q < 2; q++) { const n = (Math.floor(at) + q) & 15, m = op === 'lighter' ? (q ? f : 1 - f) : q ? f : 1; if (m < 0.02) continue; ctx.globalAlpha = al * k * m; ctx.drawImage(im, (n & 3) * J.px, (n >> 2) * J.tall, J.px, J.tall, -w * J.mid, -h / 2, w, h); } }
    ctx.restore();
  }
  for (const o of L.seals) {
    if (!see(o, 2)) { if (o.c) o.c = o.key = null; continue; }
    if (pass === 0 ? !lifeBody(o, 'seal', z) : !o.c) continue;
    const k = o.size * (1 + 0.13 * o.up), w = B.wide * z * k, hh = (w * o.c.height) / o.c.width;
    ctx.save(); ctx.imageSmoothingEnabled = true;
    if (pass === 0) {
      const b = lifeShade('seal'), at = o.ph * 16, f = at - Math.floor(at), far = 1 + 1.3 * o.up; ctx.translate(ox + (o.x + 0.2 * far) * z, oy + (o.y + 0.36 * far) * z); ctx.rotate(o.a);
      for (let q = 0; q < 2; q++) { ctx.globalAlpha = al * (0.55 - 0.2 * o.up) * (q ? f : 1 - f); ctx.drawImage(b.c, ((Math.floor(at) + q) & 15) * b.w, 0, b.w, b.h, (-w / 2) * b.kx, (-w * B.tall * b.ky) / B.px / 2, w * b.kx, (w * B.tall * b.ky) / B.px); }
    } else { ctx.translate(ox + o.x * z, oy + (o.y - 0.1 - 0.15 * o.up) * z); if (o.up > 0.55) iceRipples(ctx, o, z, al); ctx.rotate(o.a); ctx.drawImage(iceSealLit(o), -w / 2, -hh / 2, w, hh); }
    ctx.restore();
  }
}
/** Seal o's picture in the light where it is: dim and blue under the ice, full at the top. */
function iceSealLit(o) {
  const i = Math.floor(o.x), j = Math.floor(o.y), want = o.up > 0.3 || (inMap(i, j) && iceDay(tIdx(i, j))) ? 1 : 0; o.lum = o.lum === undefined ? want : o.lum + (want - o.lum) * 0.03;
  const n = Math.round(o.lum * 10), key = o.key + ':' + n; if (o.litKey === key) return o.lit;
  const c = o.lit || (o.lit = document.createElement('canvas')), g = c.getContext('2d'); if (c.width !== o.c.width || c.height !== o.c.height) { c.width = o.c.width; c.height = o.c.height; }
  const k = 0.5 + 0.03 * n; g.globalCompositeOperation = 'copy'; g.drawImage(o.c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(4,20,34,${(1 - k).toFixed(3)})`; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over';
  o.litKey = key; return c;
}
/** One soft, broken ring of ripples (made once). */
function iceRing() {
  if (ICE_LIFE.ring) return ICE_LIFE.ring;
  const c = document.createElement('canvas'), g = c.getContext('2d'), n = 160, m = n / 2, q = g.createRadialGradient(m, m, 0, m, m, m); c.width = c.height = n;
  for (const [d, a] of [[0.56, 0], [0.7, 0.5], [0.76, 0.12], [0.86, 0.95], [0.92, 0.2], [1, 0]]) q.addColorStop(d, `rgba(214,242,250,${a})`);
  g.fillStyle = q; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'destination-out';
  for (const [a, w, k] of [[0.5, 30, 0.9], [1.7, 20, 0.6], [2.6, 36, 0.95], [3.9, 24, 0.7], [4.6, 18, 0.5], [5.6, 32, 0.85]]) { const x = m + Math.cos(a) * m * 0.82, y = m + Math.sin(a) * m * 0.82, h = g.createRadialGradient(x, y, 0, x, y, w); h.addColorStop(0, `rgba(0,0,0,${k})`); h.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = h; g.fillRect(0, 0, n, n); }
  return (ICE_LIFE.ring = c);
}
/** Ripples go out on the water round a seal that has come up. */
function iceRipples(ctx, o, z, al) {
  const k = clamp((o.up - 0.55) / 0.45, 0, 1), c = iceRing();
  for (let q = 0; q < 2; q++) { const f = (LIFE.t * 0.17 + q / 2 + o.pace) % 1, r = (0.75 + 1.1 * f) * z; ctx.save(); ctx.globalAlpha = al * k * 0.42 * Math.sin(f * Math.PI); ctx.rotate(q * 2.1 + o.pace * 30); ctx.drawImage(c, -r, -r, 2 * r, 2 * r); ctx.restore(); }
}

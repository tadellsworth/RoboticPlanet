'use strict';
/*
 * Terrafall: The Dam's look and its panel (SHAPE_PRESETS dam). The map is laid by damShape (world.js) and runs in sim.js
 * (damTick, damRun, damBreak, damFlood); this file only draws it and opens the dam's panel. Everything here reads the
 * game (S.dam, the clock) and never changes it.
 *
 *   damGround   on the ground, under robots and buildings, graded with it at dusk and night: the flood (muddy water spreading
 *               from the dam's foot, a foaming front, scum, then wet silt and puddles as it goes down) and the lakebed's mud as
 *               the lake drains, both in one small canvas for each dam (damSoak: 8 px a tile, made anew only while they
 *               change), and soft streaks of current running downhill
 *   damItems    the dams among the buildings and robots, sorted by their foot (damDraw): the wall's picture for its way
 *               (art lm-dam-s, -n, -e, -w, -ne, -nw, and -burst once it has gone; renderer/blend/made.py makes them), the
 *               water down its spillway, cracks that spread as it weakens, wet streaks below half, chips flying while
 *               it's hit (a Missile's blast on it: damBlast's fx), the lake pouring through the breach; a strength bar
 *               while it's hurt; your Demolish or Shore up order as a dashed outline. Until its picture is in, the wall is
 *               drawn from its corners as it was before
 *
 * With less motion asked for, nothing here moves (damClock).
 */

const DAM_H = 0.8; // (the wall's height over its ground, tiles)
const _dd = { cracks: new Map(), soak: new Map(), run: null, jet: null, foam: null };

/** Which way dam d faces: [fx, fy], from the middle of the map out toward the valley it holds the lake over. */
function damFace(d) {
  const c = damMid(d), dx = c.x - S.W / 2, dy = c.y - S.H / 2, l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}
/** Dam d's index in S.dam.d. */
function damKOf(d) { return S.dam.d.indexOf(d); }

/* ------------------------------------------------------------------ the flood, the lakebed, the river */

function damGround(ctx, ox, oy, z, v0, v1) {
  if (!S.dam || typeof document === 'undefined') return;
  const rt = damClock(), W = S.W;
  ctx.save();
  S.dam.d.forEach((d, k) => {
    if (d.broke < 0) return;
    const q = damSoak(d, k);
    if (q.x > v1.x + 1 || q.y > v1.y + 1 || q.x + q.w < v0.x - 1 || q.y + q.h < v0.y - 1) return;
    ctx.drawImage(q.cv, ox + q.x * z, oy + q.y * z, q.w * z, q.h * z);
    // the current: soft streaks running downhill, away from the dam's foot
    const el = S.time - d.broke, front = el * DAM.speed;
    if (z < 14 || (el > DAM.stay + DAM.recede && !damIndex().chan[k].size)) return;
    const c = damMid(d), [fx, fy] = damFace(d), mx = c.x + fx * 0.6, my = c.y + fy * 0.6, chan = damIndex().chan[k];
    for (const slow of [0, 1]) { // (fast near the front and in the river, slow once it has settled)
      ctx.strokeStyle = `rgba(206,203,184,${slow ? 0.16 : 0.26})`;
      ctx.lineWidth = Math.max(1, z * 0.035); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let n = 0; n < d.flood.length; n++) {
        const a = d.fd[n] / 100;
        if (a > front - 0.4) break;
        const t = d.flood[n], i = t % W, j = (t / W) | 0;
        if (i < v0.x - 1 || i > v1.x + 1 || j < v0.y - 1 || j > v1.y + 1 || S.terrain[t] !== T_WATER || hash2(i, j, 7110) > 0.62) continue;
        const river = chan.has(t), old = (el - a / DAM.speed) > 9 && !river;
        if (old !== !!slow) continue;
        const ux = i + 0.5 - mx, uy = j + 0.5 - my, ul = Math.hypot(ux, uy) || 1, sx = ux / ul, sy = uy / ul, L = 0.30 + 0.35 * hash2(i, j, 7114);
        const ph = (rt * (old ? 0.22 : 0.7) + hash2(i, j, 7111)) % 1, w = Math.sin(Math.PI * ph), off = ph - 0.5 - L / 2, side = (hash2(j, i, 7112) - 0.5) * 0.8, bend = (hash2(i, j, 7113) - 0.5) * 0.22;
        const x = i + 0.5 + sx * off - sy * side, y = j + 0.5 + sy * off + sx * side, l = L * w;
        ctx.moveTo(ox + x * z, oy + y * z);
        ctx.quadraticCurveTo(ox + (x + sx * l * 0.5 - sy * bend) * z, oy + (y + sy * l * 0.5 + sx * bend) * z, ox + (x + sx * l) * z, oy + (y + sy * l) * z);
      }
      ctx.stroke();
    }
  });
  ctx.restore();
}

/** The clock of what moves here: held still when the device asks for less motion. */
function damClock() { return typeof R === 'undefined' || (typeof natStill === 'function' && natStill()) ? 0 : R.time || 0; }

/**
 * What the water of burst dam d has done to the ground so far, as one small picture (SOAK pixels a tile, stretched over
 * the land each frame; laid again only while it changes): the flood, brown with silt, its foaming front, the scum along
 * its edge; the wet silt it leaves; the lake's bed, dark mud with puddles, drying. { cv, x, y, w, h } in tiles.
 */
const DAM_SOAK = 8;
function damSoak(d, k) {
  const el = S.time - d.broke, W = S.W, last = d.fd.length ? d.fd[d.fd.length - 1] / 100 : 0, arrive = last / DAM.speed + 1.5, front = el * DAM.speed;
  let q = _dd.soak.get(k);
  if (!q || q.of !== d) {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const l of [d.lake, d.flood]) for (const t of l) { const i = t % W, j = (t / W) | 0; x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); }
    const w = x1 - x0 + 3, h = y1 - y0 + 3, cv = document.createElement('canvas');
    cv.width = w * DAM_SOAK; cv.height = h * DAM_SOAK;
    const n = new Float32Array(cv.width * cv.height), n2 = new Float32Array(n.length), n3 = new Float32Array(n.length);
    for (let y = 0, p = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++, p++) { n[p] = fbm(x / 11, y / 11, 71 + k, 3) - 0.5; n2[p] = fbm(x / 5 + 40, y / 4, 73 + k, 2); n3[p] = 0.45 * fbm(x / 1.7, y / 1.4, 75 + k, 2) + 0.55 * fbm(x / 9, y / 3.5, 76 + k, 2); }
    q = { of: d, x: x0 - 1, y: y0 - 1, w, h, cv, n, n2, n3, key: '', im: null };
    _dd.soak.set(k, q);
  }
  const key = el < arrive ? 'a' + Math.floor(el * 12) : el < arrive + 12 ? 'b' + Math.floor(el * 2) : 'c' + (el < Math.max(DAM.stay + DAM.recede, DAM.drain[1]) + 62 ? Math.floor(el) : 'end');
  if (q.key === key) return q;
  q.key = key;
  const w = q.w, h = q.h, wat = new Float32Array(w * h), tone = new Float32Array(w * h), foam = new Float32Array(w * h), mud = new Float32Array(w * h), pud = new Float32Array(w * h);
  const at = (t) => ((t / W) | 0) * w - q.y * w + (t % W) - q.x, chan = damIndex().chan[k], span = DAM.drain[1] - DAM.drain[0], goneAt = DAM.stay + DAM.recede;
  for (let i = 0; i < d.lake.length; i++) {
    const t = d.lake[i], age = el - DAM.drain[0] - ((i + 1) / d.lake.length) * span;
    if (age < 0 || S.terrain[t] === T_WATER) continue;
    mud[at(t)] = Math.max(0.20, 0.80 - age / 60); pud[at(t)] = clamp(1 - age / 30, 0, 1);
  }
  for (let i = 0; i < d.flood.length; i++) {
    const a = d.fd[i] / 100, t = d.flood[i], p = at(t);
    if (a > front + 1) break;
    const river = chan.has(t), down = DAM.stay + (1 - a / (last || 1)) * DAM.recede;
    if (!river && el > down && S.terrain[t] !== T_WATER) { mud[p] = Math.max(0, 0.55 * (1 - (el - down) / 45)); pud[p] = clamp(0.8 - (el - down) / 20, 0, 1); continue; }
    wat[p] = clamp(front + 1 - a, 0, 1);
    tone[p] = river && el > DAM.stay ? 0.86 - 0.5 * clamp((el - DAM.stay) / DAM.recede, 0, 1) : 0.90 - 0.10 * clamp((el - a / DAM.speed) / 12, 0, 1);
    foam[p] = el < arrive ? clamp(1 - (front - a) / 2.4, 0, 1) : 0;
  }
  // (against rock and the wall it runs right up to the foot: a little of it into their tiles)
  for (const A of [wat, mud]) {
    const src = A.slice();
    for (let y = 1, p; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      p = y * w + x;
      if (src[p] || S.terrain[(q.y + y) * W + q.x + x] !== T_ROCK) continue;
      const m = Math.max(src[p - 1], src[p + 1], src[p - w], src[p + w]);
      A[p] = m * 0.55; if (A === wat && m) tone[p] = Math.max(tone[p - 1], tone[p + 1], tone[p - w], tone[p + w]);
    }
  }
  const c = q.cv.getContext('2d'), Q = DAM_SOAK, im = q.im || (q.im = c.createImageData(q.cv.width, q.cv.height)), D = im.data, PW = q.cv.width, PH = q.cv.height;
  for (let y = 0, p = 0; y < PH; y++) {
    const ty = clamp((y + 0.5) / Q - 0.5, 0, h - 1.001), j = ty | 0, gy = ty - j;
    for (let x = 0; x < PW; x++, p++) {
      const tx = clamp((x + 0.5) / Q - 0.5, 0, w - 1.001), i = tx | 0, gx = tx - i, u = j * w + i;
      const A = (1 - gx) * (1 - gy), B = gx * (1 - gy), C = (1 - gx) * gy, E = gx * gy, o = p * 4;
      const wa = wat[u] * A + wat[u + 1] * B + wat[u + w] * C + wat[u + w + 1] * E, mu = mud[u] * A + mud[u + 1] * B + mud[u + w] * C + mud[u + w + 1] * E;
      if (wa < 0.02 && mu < 0.02) { D[o + 3] = 0; continue; }
      const n = q.n[p], n2 = q.n2[p], n3 = q.n3[p];
      let e = clamp((wa + n * 0.9 - 0.36) / 0.20, 0, 1), r, g, b, al;
      e = e * e * (3 - 2 * e);
      // the bed: dark mud, paler as it dries, a gleam of standing water in its hollows
      const me = clamp((mu + n * 0.5 - 0.10) / 0.18, 0, 1) * mu, pu = pud[u] * A + pud[u + 1] * B + pud[u + w] * C + pud[u + w + 1] * E, wetp = clamp((n2 - 0.60) / 0.06, 0, 1) * pu * 0.8;
      r = 54 + 22 * n2; g = 45 + 18 * n2; b = 31 + 12 * n2; al = me;
      r += (104 - r) * wetp; g += (116 - g) * wetp; b += (114 - b) * wetp;
      if (e > 0) {
        const to = tone[u] * A + tone[u + 1] * B + tone[u + w] * C + tone[u + w + 1] * E, fo = foam[u] * A + foam[u + 1] * B + foam[u + w] * C + foam[u + w + 1] * E;
        const wr = 74 + 34 * n + 14 * n2, wg = 72 + 30 * n + 12 * n2, wb = 56 + 22 * n + 9 * n2;
        const scum = clamp(e * (1 - e) * (1.2 + 1.6 * n3) + (fo > 0.02 ? 0.72 * clamp((n3 + fo * fo * 0.36 - 0.66) / 0.20, 0, 1) : 0), 0, 0.82);
        const wal = e * clamp(to / Math.max(0.2, wa), 0, 0.93);
        r += (wr - r) * e; g += (wg - g) * e; b += (wb - b) * e;
        r += (196 - r) * scum; g += (190 - g) * scum; b += (168 - b) * scum;
        al = al * (1 - e) + wal;
      }
      D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = al * 255;
    }
  }
  c.putImageData(im, 0, 0);
  return q;
}

/* ------------------------------------------------------------------ the wall */

function damItems(items, inView) {
  if (!S.dam) return;
  S.dam.d.forEach((d, k) => { const c = damMid(d); if (inView(c.x, c.y, Math.max(d.x1 - d.x0, d.y1 - d.y0) + 6)) items.push({ ent: 'dam', d, k, x: d.x0, y: d.y1 + 1 - 0.02 }); });
}

/*
 * The wall's pictures (art lm-dam-<way>, and -burst; renderer/blend/made.py): one for each way a dam can face (its valley to
 * the south, the north, the east or the west; with three colonies, the north-east and the north-west), six tiles long,
 * drawn by day and graded for the hour. damSpot puts a spot of the wall on the screen the way those pictures do: v along
 * it from its middle, y across it (from the lake's edge, 0.555, to its toe, -0.52), h its height.
 */
const DAM_WAYS = { s: [0, 0], n: [180, 0.80], e: [90, 0.42], w: [-90, 0.42], ne: [120, 0.62], nw: [-120, 0.62] }; // [turned, sunk]
const DAM_TOP = 1.12, DAM_LIP = 0.78; // (its crest, the spillway's lip)
function damWay(d) {
  const [fx, fy] = damFace(d);
  if (Math.abs(fx) < 0.35) return fy > 0 ? 's' : 'n';
  if (Math.abs(fy) < 0.35) return fx > 0 ? 'e' : 'w';
  return fx > 0 ? 'ne' : 'nw';
}
function damSpot(way, v, y, h) {
  const [turn, sunk] = DAM_WAYS[way], a = turn * Math.PI / 180, c = Math.round(Math.cos(a) * 1e6) / 1e6, s = Math.round(Math.sin(a) * 1e6) / 1e6;
  return [v * c - y * s, -(v * s + y * c) * 0.883 - (h - sunk) * 0.469];
}
/** Where its valley face meets the ground (y, h): the pictures seen from the side stand sunk in it. */
function damFoot(way) { const g = DAM_WAYS[way][1]; return [-0.52 + 0.62 * g / (DAM_TOP - 0.13), g]; }
/** A spot on its skin: u from the lake's edge of the crest (0) over it (0.4) and down the valley's side to the toe (1). */
function damSkin(way, v, u) { return u < 0.4 ? damSpot(way, v, 0.555 - 0.43 * (u / 0.4), DAM_TOP) : damSpot(way, v, 0.10 - 0.62 * ((u - 0.4) / 0.6), (DAM_TOP - 0.13) * (1 - (u - 0.4) / 0.6)); }

/** Dam d's cracks: up to 12, each a jagged line over its crest and down its face ([v, u] each, a thin branch off it), the same every time. */
function damCracks(d, k) {
  let c = _dd.cracks.get(k);
  if (c && c.of === d) return c.list;
  const list = [], half = Math.max(d.x1 - d.x0, d.y1 - d.y0) / 2 + 0.4;
  for (let n = 0; n < 12; n++) {
    const line = (v, u, steps, drift, salt) => { const pts = [[v, u]]; for (let s = 0; s < steps; s++) { v += (hash2(k * 13 + n, s + salt, 7204) - 0.5) * 0.17 + drift; u += 0.035 + hash2(k * 13 + n, s + salt, 7205) * 0.075; if (u > 0.97) break; pts.push([v, u]); } return pts; };
    const main = line((((n * 5) % 12 + 0.5 + (hash2(k, n, 7202) - 0.5) * 0.8) / 6 - 1) * half, hash2(k, n, 7203) * 0.30, 11, (hash2(k, n, 7206) - 0.5) * 0.05, 0), f = main[3 + ((hash2(k, n, 7207) * 3) | 0)] || main[1];
    list.push([main, line(f[0], f[1], 4, hash2(k, n, 7208) < 0.5 ? 0.09 : -0.09, 40)]);
  }
  _dd.cracks.set(k, { of: d, list });
  return list;
}

/** Running water: a thin grey-green sheet drawn out into soft white strands, that runs on without a seam downward (made once). */
function damRunning() {
  if (_dd.run) return _dd.run;
  const w = 96, h = 192, cv = _dd.run = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = w; cv.height = h;
  const P = c.createImageData(w, h), D = P.data, at = (x, y) => 0.60 * fbm(x / 13, y / 60, 91, 3) + 0.28 * fbm(x / 5, y / 34, 92, 2) + 0.12 * fbm(x / 2.5, y / 9, 93, 2);
  for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
    const t = clamp((y / h - 0.6) / 0.4, 0, 1), v = (at(x, y) * (1 - t) + at(x, y - h) * t - 0.5) / Math.sqrt(t * t + (1 - t) * (1 - t)) + 0.5; // (its end leads into its start)
    let k = clamp((v - 0.36) / 0.30, 0, 1); k = k * k * (3 - 2 * k);
    D[p] = 150 + 92 * k; D[p + 1] = 168 + 77 * k; D[p + 2] = 160 + 80 * k; D[p + 3] = 255 * (0.20 + 0.74 * k);
  }
  c.putImageData(P, 0, 0);
  return cv;
}
/** Foam where falling water lands: a ragged white patch, thick in its middle, broken up at its edge (made once; DAM_FOAM pixels a tile, 2.2 by 0.9 tiles). */
const DAM_FOAM = 64;
function damFoam() {
  if (_dd.foam) return _dd.foam;
  const w = Math.round(2.2 * DAM_FOAM), h = Math.round(0.9 * DAM_FOAM), cv = _dd.foam = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = w; cv.height = h;
  const P = c.createImageData(w, h), D = P.data;
  for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
    const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / h, n = fbm(x / 13, y / 9, 97, 3), f = fbm(x / 4, y / 3, 98, 2), e = 1 - Math.max(Math.abs(u) ** 2.4, Math.abs(v - 0.28) < 0.28 ? 0 : ((v - 0.28) / 0.72) ** 1.4);
    D[p] = 226; D[p + 1] = 232; D[p + 2] = 224; D[p + 3] = 235 * clamp((e * 1.05 + (n - 0.5) * 1.5 + (f - 0.5) * 0.7 - 0.42) / 0.42, 0, 1) * clamp(v / 0.10, 0, 1);
  }
  c.putImageData(P, 0, 0);
  return cv;
}
/** That water over the slant from P, `a` its way across, `b` its way down (screen), `n` pictures long, run on by `ph` (0..1). */
function damSheetOf(ctx, P, a, b, ph, n) {
  const T = damRunning(), w = T.width, h = T.height;
  ctx.save();
  ctx.transform(a[0] / w, a[1] / w, b[0] / (h * n), b[1] / (h * n), P[0], P[1]);
  let y = 0, src = (1 - ph) * h;
  while (y < h * n - 0.5) { const l = Math.min(h - src, h * n - y); if (l > 0.5) ctx.drawImage(T, 0, src, w, l, 0, y, w, l); y += l; src = 0; }
  ctx.restore();
}
/** How bright white foam is in the light now, 0..1. */
function damLight() { const c = typeof todColor === 'function' ? todColor('#ffffff') : '#ffffff', m = /^#(..)(..)(..)/.exec(c) || null, q = m ? m.slice(1).map((v) => parseInt(v, 16)) : (c.match(/[0-9.]+/g) || [255, 255, 255]).map(Number); return clamp((q[0] + q[1] + q[2]) / 765, 0.12, 1); }

/** The lake pouring through the breach of dam d: a brown torrent in a fan down the valley, streaked white, by `pour` (0..1). */
function damTorrent(ctx, d, X, Y, z, pour, rt) {
  const Q = 32, w = 3.8 * Q, h = 4.4 * Q;
  let j = _dd.jet;
  if (!j) {
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    j = _dd.jet = { mask: mk(), cv: mk() };
    const c = j.mask.getContext('2d'), im = c.createImageData(j.mask.width, j.mask.height), D = im.data;
    for (let y = 0, p = 0; y < j.mask.height; y++) for (let x = 0; x < j.mask.width; x++, p += 4) {
      const u = y / Q - 1.1, v = x / Q - 1.9, n = fbm(x / 9, y / 16, 95, 3) - 0.5, wide = 0.92 + 0.95 * clamp((u - 0.3) / 2.6, 0, 1);
      D[p + 3] = 255 * clamp((wide - Math.abs(v) + n * 0.7) / 0.30, 0, 1) * clamp((u + 1.1) / 0.5, 0, 1) * clamp((3.3 - u + n * 1.6) / 1.9, 0, 1) * clamp((3.25 - u) / 0.9, 0, 1);
    }
    c.putImageData(im, 0, 0);
  }
  const c = j.cv.getContext('2d'), col = typeof todColor === 'function' ? todColor('#6d6a52') : '#6d6a52', L = damLight(), [fx, fy] = damFace(d), T = damRunning();
  c.globalCompositeOperation = 'copy'; c.globalAlpha = 1; c.drawImage(j.mask, 0, 0);
  c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-atop';
  for (const [sp, wd, al] of [[1.5, 1.0, 0.85], [2.1, 1.7, 0.55]]) { // (two sheets of it at two speeds)
    c.globalAlpha = al * L;
    const tw = w * wd, th = h * 1.1, off = ((rt * sp) % 1) * th;
    c.drawImage(T, (w - tw) / 2, off - th, tw, th); c.drawImage(T, (w - tw) / 2, off, tw, th);
  }
  ctx.save(); ctx.globalAlpha *= pour * 0.94;
  ctx.translate(X, Y); ctx.rotate(Math.atan2(fy, fx) - Math.PI / 2);
  ctx.drawImage(j.cv, -1.9 * z, -1.1 * z, 3.8 * z, 4.4 * z);
  ctx.restore();
}

/** The wall itself in those pictures (burst: its two ends), without the rocks, the pool and the blocks at its foot: outlines, in tiles from its middle. */
const _damBody = {};
function damBody(d, way, broke) {
  const len = Math.max(d.x1 - d.x0, d.y1 - d.y0) + 1, n = way === 'ne' || way === 'nw' ? 6 : len, g = broke ? d.gap.length / 2 - 0.15 : 0, key = way + n + ':' + g;
  if (_damBody[key]) return _damBody[key];
  return (_damBody[key] = (broke ? [[-n / 2, -g], [g, n / 2]] : [[-n / 2, n / 2]]).map(([a, b]) => {
    const P = [], side = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = (Q) => { const H = []; for (const p of Q) { while (H.length > 1 && side(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); return H; };
    for (const v of [a, b]) for (const [y, h] of [[0.9, 0.9], [0.9, 1.5], [0.3, 1.62], [0.555, 0], [-0.1, 1.25], [-0.54, 0]]) P.push(damSpot(way, v, y, h));
    P.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return [...half(P), ...half(P.reverse())]; // (the outline round all those corners)
  }));
}
/** What lies low round each dam, on the ground, under whatever walks there: the picture whole, and the foam where its water lands (the wall stands up again in front: damDraw). Looks only. */
function damLow(ctx, ox, oy, z, inView) {
  for (const d of S.dam.d) {
    const c = damMid(d), way = damWay(d), broke = d.broke >= 0, X = ox + c.x * z, Y = oy + c.y * z;
    if (!inView(c.x, c.y, Math.max(d.x1 - d.x0, d.y1 - d.y0) + 6)) continue;
    skyAt(c.x, c.y); // (Moving night: the time it is there)
    ctx.save();
    if (typeof lmBare === 'function') lmBare(ctx, d.x0 - 2, d.y0 - 2, d.x1 + 2, d.y1 + 2, ox, oy, z);
    if (damPicture(ctx, d, way, X, Y, z, broke) && !broke && z >= 12 && !R.inMap && (way === 's' || way === 'e' || way === 'w')) { // (white where the water lands on the teeth and in the pool; it heaves a little)
      const L = damLight(), rt = damClock(), at = (p) => [X + p[0] * z, Y + p[1] * z], F = damFoam(), [fy, fh] = damFoot(way), O = at(damSpot(way, -0.98, fy, fh + 0.04)), U = at(damSpot(way, 0.98, fy, fh + 0.04)), V = at(damSpot(way, -0.98, fy - 0.78 - 0.04 * Math.sin(rt * 2.1), fh));
      if (fh > 0.1) { // (seen from the side the pool lies a step off the foot: soaked ground between the two)
        ctx.fillStyle = 'rgba(30,34,28,0.42)';
        for (const g of [0.10, 0]) { // (its edge ragged, softer outside)
          ctx.beginPath();
          for (let q = 0; q <= 22; q++) { const far = q > 11, u = far ? 22 - q : q, [x, y] = at(damSpot(way, (u / 11 - 0.5) * (1.95 + 2 * g) + (hash2(q, 5, 7231) - 0.5) * 0.12, fy + (far ? -0.55 - g - 0.12 * hash2(q, 6, 7231) : 0.05), fh)); if (q) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.fill();
        }
      }
      ctx.transform((U[0] - O[0]) / F.width, (U[1] - O[1]) / F.width, (V[0] - O[0]) / F.height, (V[1] - O[1]) / F.height, O[0], O[1]);
      ctx.globalAlpha = 0.66 * L; ctx.drawImage(F, 0, 0);
      const g = 1.5 * Math.sin(rt * 1.7), gy = 1.5 * Math.cos(rt * 1.3); // (and once more turned about, sliding over itself: it seethes)
      ctx.globalAlpha = (0.30 + 0.12 * Math.sin(rt * 3.1)) * L; ctx.drawImage(F, 0, 0, F.width, F.height, F.width + g, gy, -F.width, F.height * 0.8);
    }
    ctx.restore();
    skyBack();
  }
}
/** The wall of dam d by its picture (false: it isn't there yet), centred on (X, Y) on the screen. */
function damPicture(ctx, d, way, X, Y, z, broke) {
  const art = typeof ART !== 'undefined' && ART[`lm-dam-${way}${broke ? '-burst' : ''}`];
  if (!art || !art.img) return false;
  const flat = way === 'n' || way === 's', up = way === 'e' || way === 'w', len = flat ? d.x1 - d.x0 + 1 : up ? d.y1 - d.y0 + 1 : 6, over = broke && (flat || up) ? d.gap.length / 2 - 1 : 0;
  withTod(ctx, art, (e) => {
    const w = art.scale * z, img = artMip(e, w * (R.drawScale || 1)), h = w * art.img.height / art.img.width, k = over > 0.2 ? 1 : len / 6; // (five tiles long on a map with odd sides)
    const kx = flat ? k : 1, ky = up ? k : 1, x = X - art.anchor[0] * w * kx, y = Y - art.anchor[1] * h * ky;
    if (over <= 0.2) { ctx.drawImage(img, x, y, w * kx, h * ky); return; }
    // (a wider breach than the picture's: its two halves drawn apart, their far ends left out)
    for (const s of [-1, 1]) {
      ctx.save(); ctx.beginPath();
      const lim = (len / 2 + 0.25) * z;
      if (flat) ctx.rect(s < 0 ? X - lim : X, y, lim, h); else ctx.rect(x, s < 0 ? Y - lim - 0.6 * z : Y, w, lim + 0.6 * z);
      ctx.clip(); ctx.drawImage(img, x + (flat ? s * over * z : 0), y + (up ? s * over * z : 0), w, h); ctx.restore();
    }
  });
  return true;
}

function damDraw(ctx, e, ox, oy, z) {
  const d = e.d, k = e.k, rt = damClock(), live = typeof R !== 'undefined' && !R.inMap;
  const broke = d.broke >= 0, el = broke ? S.time - d.broke : 0, gap = new Set(d.gap), set = new Set(d.tiles), W = S.W;
  const col = (h) => (typeof todColor === 'function' ? todColor(h) : h);
  const h = DAM_H * z, [fx, fy] = damFace(d), way = damWay(d), c = damMid(d), X0 = ox + c.x * z, Y0 = oy + c.y * z, still = typeof natStill === 'function' && natStill();
  const at = (p) => [X0 + p[0] * z, Y0 + p[1] * z];
  ctx.save(); ctx.beginPath(); for (const P of damBody(d, way, broke)) P.forEach((p, q) => ctx[q ? 'lineTo' : 'moveTo'](X0 + p[0] * z, Y0 + p[1] * z)); ctx.clip();
  const pic = damPicture(ctx, d, way, X0, Y0, z, broke); // (the wall alone: the rest is on the ground already, damLow)
  ctx.restore();
  if (!pic) {
    const crest = col('#b7bcbd'), face = col('#82898c'), dark = col('#565d61'), edge = col('#dfe3e3');
    const tiles = d.tiles.filter((t) => !(broke && gap.has(t))).sort((a, b) => a - b);
    // the wall: each tile a block, its crest raised, the face below it where no wall stands in front
    for (const t of tiles) {
      const i = t % W, j = (t / W) | 0, X = ox + i * z, Y = oy + j * z;
      if (!set.has(t + W) || (broke && gap.has(t + W))) {
        ctx.fillStyle = face; ctx.fillRect(X, Y + z - h, z + 0.5, h);
        ctx.fillStyle = dark; for (let s = 1; s < 3; s++) ctx.fillRect(X + (s / 3) * z, Y + z - h, Math.max(1, z * 0.025), h); // (the shuttering's seams)
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(X, Y + z - h * 0.18, z + 0.5, h * 0.18);
      }
      ctx.fillStyle = crest; ctx.fillRect(X, Y - h, z + 0.5, z + 0.5);
      // the parapets along the long sides (lake side and valley side)
      ctx.fillStyle = edge;
      if (Math.abs(fy) >= Math.abs(fx)) { ctx.fillRect(X, Y - h, z + 0.5, z * 0.12); ctx.fillRect(X, Y - h + z * 0.88, z + 0.5, z * 0.12); }
      else { ctx.fillRect(X, Y - h, z * 0.12, z + 0.5); ctx.fillRect(X + z * 0.88, Y - h, z * 0.12, z + 0.5); }
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(X + z * 0.45, Y - h + z * 0.4, z * 0.1, z * 0.1); // (a bollard's base)
    }
    // the spillway gate in the middle of the valley face, and the trickle over it while the lake is full
    if (!broke && d.gap.length) {
      const mid = d.gap[Math.floor(d.gap.length / 2)], i = mid % W, j = (mid / W) | 0;
      const X = ox + (i + fx * 0.5) * z, Y = oy + (j + 0.5 + Math.max(0, fy) * 0.5) * z - h * 0.5;
      ctx.fillStyle = dark; ctx.fillRect(X - z * 0.22, Y - h * 0.35, z * 0.44, h * 0.6);
      if (live) {
        ctx.fillStyle = 'rgba(170,210,230,0.55)';
        for (let s = 0; s < 3; s++) { const ph = (rt * 1.4 + s / 3) % 1; ctx.fillRect(X - z * 0.15 + s * z * 0.12, Y - h * 0.3 + ph * h * 0.9, z * 0.05, z * 0.14); }
      }
    }
  }
  // the water over its spillway while the lake is full: a thin white sheet running down each bay (the foam at its foot: damLow)
  if (pic && !broke && live && z >= 12 && (way === 's' || way === 'e' || way === 'w')) {
    const L = damLight(), ph = (rt * 0.55) % 1, [fy0, fh] = damFoot(way);
    ctx.save();
    for (let q = 0; q < 3; q++) {
      const v = (q - 1) * 0.515 - 0.21, P = at(damSpot(way, v, 0.10, DAM_LIP - 0.04)), A = at(damSpot(way, v + 0.42, 0.10, DAM_LIP - 0.04)), B = at(damSpot(way, v, fy0 - 0.08, fh + 0.05));
      ctx.globalAlpha = 0.85 * L; damSheetOf(ctx, P, [A[0] - P[0], A[1] - P[1]], [B[0] - P[0], B[1] - P[1]], (ph + q * 0.37) % 1, 0.8);
    }
    ctx.restore();
  }
  // cracks, spreading as it weakens; water seeping through them below half; chips flying while it's hit
  if (!broke) {
    const f = 1 - d.hp / DAM.hp, cr = damCracks(d, k), n = Math.min(cr.length, Math.floor(f * 13)), seen = way === 's' || way === 'e' || way === 'w' ? 1 : 0.42;
    if (n) {
      ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
      const trace = (pts, a, b) => { let on = false; for (let i = a; i <= b && i < pts.length; i++) { if (pts[i][1] > seen) break; const [x, y] = at(damSkin(way, pts[i][0], pts[i][1])); if (on) ctx.lineTo(x, y); else { ctx.moveTo(x, y); on = true; } } };
      ctx.strokeStyle = 'rgba(24,20,15,0.30)'; ctx.lineWidth = Math.max(1.5, z * (0.05 + 0.05 * f)); // (the shade beside them, where the edge has broken away)
      ctx.beginPath(); for (let q = 0; q < n; q++) trace(cr[q][0], 1, 8); ctx.stroke();
      ctx.strokeStyle = 'rgba(14,11,8,0.88)';
      for (let g = 0; g < 4; g++) { // (widest in its middle, a hair at its ends)
        ctx.lineWidth = Math.max(0.6, z * (0.014 + 0.028 * f) * [0.8, 1.2, 0.8, 0.4][g]);
        ctx.beginPath(); for (let q = 0; q < n; q++) { trace(cr[q][0], g * 3, g * 3 + 3); if (g === 3) trace(cr[q][1], 0, 9); } ctx.stroke();
      }
      if (f > 0.5 && seen === 1) { // seeping: a wet stain down the face from each, a thread of water in it
        const foot = (q) => { const m = cr[q][0], e = m[Math.min(m.length - 1, 7)]; return [e[0], Math.max(0.45, e[1])]; };
        ctx.fillStyle = 'rgba(20,22,16,0.42)'; ctx.beginPath();
        for (let q = 0; q < n; q++) { const [v, u] = foot(q), a = at(damSkin(way, v - 0.015, u)), b = at(damSkin(way, v + 0.015, u)), c1 = at(damSkin(way, v + 0.10, 1)), c2 = at(damSkin(way, v - 0.07, 1)); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c1[0], c1[1]); ctx.lineTo(c2[0], c2[1]); ctx.closePath(); }
        ctx.fill();
        if (live) {
          ctx.globalAlpha = damLight(); // (a wider faint thread and a thin bright one with it, running)
          for (const [wd, al, dash] of [[0.055, 0.26, 0], [0.018, 0.55, 1]]) {
            ctx.strokeStyle = `rgba(206,220,216,${al})`; ctx.lineWidth = Math.max(0.7, z * wd); ctx.setLineDash(dash ? [z * 0.34, z * 0.07, z * 0.16, z * 0.11] : []); ctx.lineDashOffset = -rt * z * 1.1;
            ctx.beginPath(); for (let q = 0; q < n; q++) { const [v, u] = foot(q), a = at(damSkin(way, v, u)), m = at(damSkin(way, v + 0.03, (u + 1) / 2)), b = at(damSkin(way, v + 0.01, 1)); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m[0], m[1], b[0], b[1]); } ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
    if (live && !still && S.time - d.hitT < 0.6) {
      ctx.fillStyle = col('#a39d8e');
      for (let s = 0; s < 9; s++) {
        const q = Math.floor(rt * 8), ph = (rt * 3 + s / 9) % 1, [x, y] = at(damSkin(way, (hash2(q, s, 7211) - 0.5) * 5.4, hash2(q, s, 7213) * seen)), r = Math.max(1, z * (0.02 + 0.05 * hash2(s, q, 7214)));
        const dx = (hash2(s, q, 7212) - 0.5) * z * ph, dy = -z * 0.9 * ph * (1.1 - ph) * 2; ctx.beginPath(); ctx.moveTo(x + dx - r, y + dy); ctx.lineTo(x + dx + r * 0.3, y + dy - r); ctx.lineTo(x + dx + r, y + dy + r * 0.5); ctx.lineTo(x + dx - r * 0.2, y + dy + r * 0.8); ctx.fill();
      }
    }
  }
  // burst: the lake pouring through (its broken ends and the blocks in the gap are in the picture)
  if (broke) {
    if (!pic) { ctx.fillStyle = col('#8a8476'); for (const t of d.gap) { const i = t % W, j = (t / W) | 0; for (let s = 0; s < 5; s++) { const r = z * (0.1 + 0.12 * hash2(i * 3 + s, j, 7221)); ctx.beginPath(); ctx.arc(ox + (i + hash2(i, j * 5 + s, 7222)) * z, oy + (j + hash2(i * 5 + s, j, 7223)) * z - h * 0.2, r, 0, 7); ctx.fill(); } } }
    const pour = clamp(el / 0.6, 0, 1) * clamp(1 - (el - DAM.drain[1]) / 15, 0, 1);
    if (pour > 0 && live) damTorrent(ctx, d, X0, Y0, z, pour, rt);
  }
  // your order on it, and its strength while it's hurt
  if (live) {
    const p = typeof ME !== 'undefined' ? ME : 0, XL = ox + d.x0 * z, YT = oy + d.y0 * z - h, w = (d.x1 - d.x0 + 1) * z, hh = (d.y1 - d.y0 + 1) * z + h;
    const mine = !broke && ((d.by >> p) & 1 ? '#ff5a6e' : (d.mend >> p) & 1 ? '#7dffa0' : '');
    if (mine) { ctx.save(); ctx.strokeStyle = mine; ctx.lineWidth = Math.max(1, z * 0.05); ctx.setLineDash([z * 0.2, z * 0.14]); ctx.lineDashOffset = -rt * z * 0.6; ctx.strokeRect(XL - z * 0.15, YT - z * 0.15, w + z * 0.3, hh + z * 0.3); ctx.restore(); }
    if (!broke && (d.hp < DAM.hp || (typeof UI !== 'undefined' && UI.sheetKind === 'dam' && UI.sheetFor === k))) {
      const bw = Math.max(z * 1.6, w * 0.8), bx = XL + w / 2 - bw / 2, by = YT - z * 0.45, f = d.hp / DAM.hp;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx, by, bw, Math.max(3, z * 0.12));
      ctx.fillStyle = f > 0.6 ? '#7bea6b' : f > 0.3 ? '#ffd166' : '#ff5a5a'; ctx.fillRect(bx, by, bw * f, Math.max(3, z * 0.12));
    }
  }
}

/* ------------------------------------------------------------------ the panel */

function damSheet(k) {
  const d = damByK(k);
  if (!d) return;
  if (typeof R !== 'undefined') { R.selected = 0; R.selTile = -1; }
  if (typeof UI !== 'undefined') UI.selBot = 0;
  const p = ME, broke = d.broke >= 0, wreck = (d.by >> p) & 1, mend = (d.mend >> p) & 1, whose = damWhose(d, p);
  const crew = S.bots.filter((u) => !u.dead && u.owner === p && u.task && u.task.type === 'dammend' && u.task.d === k).length;
  const at = S.bots.filter((u) => !u.dead && !u.inside && u.owner === p && isArmy(u) && botArmed(u) && damDist(d, u.x, u.y) <= DAM.reach).length;
  const pct = Math.round((d.hp / DAM.hp) * 100);
  let state;
  if (broke) state = `<b>Burst${d.brokeBy >= 0 ? ` by ${d.brokeBy === p ? 'you' : esc(playerName(d.brokeBy, true))}` : ''}.</b> The lake has flooded ${whose} valley and drained to a muddy bed, with Ore and Crystal in the mud; the river it left is shallows robots wade (Haulers and trucks need a bridge), and the breach is a way up to the lakebed.`;
  else {
    state = `Strength <b>${Math.ceil(d.hp)} of ${DAM.hp}</b> (${pct}%). It holds the lake over ${whose} valley. `;
    if (wreck) state += at ? `<b>Demolishing it:</b> ${at} of your armed robots in reach, each taking ${DAM.hit} a second off it.` : `<b>Ordered demolished:</b> select warbots and tap the dam to send them; armed robots within ${DAM.reach} tiles of it shoot it.`;
    else if (mend) state += crew ? `<b>Being reinforced:</b> ${crew} of your Workers on it (up to ${DAM.crew}), each mending ${DAM.mend} a second.` : S.time - d.hitT < DAM.calm ? '<b>Ordered reinforced:</b> your Workers go once nothing has hit it for a few seconds.' : '<b>Ordered reinforced:</b> your next free Workers go to it.';
    else state += d.k === p ? 'If it breaks, the flood sweeps your robots, damages your buildings down the valley (those in the river\'s path are destroyed) and washes out the roads there. Guard it from the shelf and the gorge: a rival\'s Missile takes ' + DAM.missile + ' off it.' : `Demolish it and the lake floods ${whose} valley. A Missile aimed at it (your Silo's Aim missile) takes ${DAM.missile} off it.`;
  }
  const btn = broke ? '' : (wreck ? '<button class="btn" id="sh-damstop">Stop demolishing</button>' : '<button class="btn primary" id="sh-damwreck">Demolish the dam</button>')
    + (mend ? '<button class="btn" id="sh-damunmend">Stop reinforcing</button>' : `<button class="btn" id="sh-dammend"${d.hp >= DAM.hp ? ' disabled' : ''}>Reinforce the dam</button>`);
  const html = `<div class="sheet-title"><div><h3>The dam</h3><div class="sub">over ${whose} valley</div></div></div>
    <p class="flavor">${esc(broke ? DAM_LINE.replace('full', 'empty') : DAM_LINE)}</p>
    <p class="desc">${state}</p>
    ${btn ? `<div class="btn-row">${btn}</div>` : ''}`;
  openSheet('dam', k, html);
  const go = (what, on) => { sfx('click'); act('damOrder', [k, what, on], (why) => { if (why) toast(why, 'warn'); else toast(what === 'wreck' ? (on ? 'Dam ordered demolished: select warbots and tap it to send them.' : 'Demolishing called off.') : (on ? 'Your free Workers are on their way to shore it up.' : 'Shoring up called off.'), 'info'); damSheet(k); }); };
  if ($('sh-damwreck')) $('sh-damwreck').onclick = () => go('wreck', true);
  if ($('sh-damstop')) $('sh-damstop').onclick = () => go('wreck', false);
  if ($('sh-dammend')) $('sh-dammend').onclick = () => go('mend', true);
  if ($('sh-damunmend')) $('sh-damunmend').onclick = () => go('mend', false);
}
/** A few times a second (the interface): the dam's open panel kept current. */
function damUiTick() {
  if (!S || !S.dam || typeof UI === 'undefined' || UI.sheetKind !== 'dam') return;
  UI.damT = (UI.damT || 0) + 1;
  if (UI.damT % 4 === 0 && !pressIn($('sheet'))) damSheet(UI.sheetFor); // (not under a press: its click would be lost)
}

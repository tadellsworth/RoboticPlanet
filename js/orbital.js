'use strict';
/*
 * Terrafall — Orbital platforms' look (SHAPE_PRESETS orbital, orbitalMap in js/world.js, the rules in js/sim.js: orbSet, orbTick).
 * Looks only: nothing here reads or changes anything the game decides, so it may use Math.random and the real clock.
 *
 *   - orbitalSky: what shows where there is no deck (drawn instead of the off-map land, the void tiles left clear over it): Ithaca I
 *     seen from the station, far below. Painted layers (art/orbital, renderer/post/orbital_sky.py; ART_GUIDE.md, Batch 39): the
 *     planet's curved limb and its thin blue air with the Ring arcing up out of the sky, the continents of the atlas (the Rust's
 *     coast, the archipelago, Greenreach) under two decks of cloud, one picture for each light: by day lit from the upper left
 *     (the game's key light); at dusk the terminator across it and Corvane on the limb (mirrored at morning, the sun rising on the
 *     other side); at night the colonies' lights. The game's time of day crossfades them. Over the picture: the stars above the
 *     limb (drawn in code, sharp at any size), a near deck of cloud drifting under the decks, and the decks' own shadow on the air
 *     below them (down and right, as every shadow falls). Slow parallax: the picture slides a little as the view pans (toward the
 *     north end of the map the sky opens, toward the south the planet fills the view), the near cloud more. The pictures load
 *     only for this map (ensureOrbArt: art/orbital/orbital-art.js, in the one-file build the bundle dist/orbital-art.js); till
 *     they're in, the sky is drawn in code (orbSkyCode: space, the limb, ocean and land, two layers of cloud).
 *   - orbDeckPaint (baked with the ground): Accord station plating in 2 × 2 tile panels, seams, rivets, a kerb and railing along
 *     every edge that has space beyond it (a bridge's head has none while the bridge is down), hazard plating on the bridges.
 *   - orbVoidPaint (baked): the station's hull showing under a deck's southern edge, fading into the dark, instead of rock.
 *   - orbitalBridges (every frame): the drawbridge leaves. A raised bridge stands up at its hinge; one being raised flashes amber
 *     (the warning), then the leaf swings up; one being lowered swings down; lamps at its corners show red (up or moving) or green.
 *   - drawOrbBox: a control box, a console lit in the colour of the colony that holds it.
 * Graphics Saver draws the picture and the stars only (no near cloud, no motion; in code, one cloud layer); reduced motion holds
 * everything still.
 */

const ORBV = { of: null, stars: null, tex: null, last: 0, t: 0, ver: -1, art: '', img: {}, tint: {}, dk: null, dkVer: -2, dkFor: null };

/** A tileable noise texture (size × size): fbm of value noise whose lattice wraps, white-blue clouds over transparent (kind 'cloud') or colour patches (kind 'land'). */
function orbTexture(kind, size, cells, seed) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), d = img.data;
  const lat = (a, b, per) => hash2(((a % per) + per) % per, ((b % per) + per) % per, seed);
  const sm = (v) => v * v * (3 - 2 * v);
  const noise = (x, y, per) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const a = lat(xi, yi, per), b = lat(xi + 1, yi, per), cc = lat(xi, yi + 1, per), dd = lat(xi + 1, yi + 1, per);
    return a + (b - a) * fx + (cc - a) * fy + (a - b - cc + dd) * fx * fy;
  };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let v = 0, amp = 0.5, tot = 0, per = cells;
    for (let o = 0; o < 5; o++) { v += amp * noise((i / size) * per, (j / size) * per, per); tot += amp; amp *= 0.5; per *= 2; }
    v /= tot;
    const o = (j * size + i) * 4;
    if (kind === 'cloud') {
      const a = clamp((v - 0.5) * 3.4, 0, 1), sh = clamp((v - 0.56) * 4, 0, 1);
      d[o] = 238 - 28 * sh; d[o + 1] = 244 - 22 * sh; d[o + 2] = 252 - 8 * sh; d[o + 3] = a * 235;
    } else {
      const a = clamp((v - 0.47) * 6, 0, 1), dry = clamp((v - 0.58) * 5, 0, 1);
      d[o] = 64 + 90 * dry; d[o + 1] = 112 - 14 * dry; d[o + 2] = 60 + 4 * dry; d[o + 3] = a * 150;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Called once a frame on an orbital map: the day's grading is clipped to the decks (ringClipLand), so its outline is made again when a bridge moves. */
function orbitalFrame() {
  if (ORBV.of !== S) { ORBV.of = S; ORBV.ver = -1; }
  if (S.orb && ORBV.ver !== S.orb.ver) { ORBV.ver = S.orb.ver; RSP.land = null; }
}

/*
 * The painted backdrop's numbers. cover: how much bigger than the screen the picture is drawn (the room it slides in);
 * slide: the most it slides as the view pans across the whole map, as a share of the screen's longer side; cloud: the near
 * cloud's size (of the screen's longer side), its slide with the view (px per px the view moves), drift (px a second) and
 * strength by each light; stars: how bright the stars over the limb show by each light; shadow: the decks' shadow on the
 * air below them (its offset in tiles, down and right, and its darkness).
 */
const ORB_SKY = {
  cover: 1.24, slide: 0.1,
  wisps: { n: 5, par: 0.05, vx: 3.4, vy: 0.5, alpha: 0.4 },
  stars: { day: 0.45, dusk: 0.8, night: 1 },
  shadow: { dx: 0.35, dy: 0.7, alpha: 0.42 },
};
/** Which picture each time of day shows (morning is dusk's, mirrored: the sun rises on the other side). */
const ORB_TOD = { day: 'orb-day', morning: 'orb-dusk', evening: 'orb-dusk', night: 'orb-night' };

/** Load the backdrop's list and pictures for an Orbital platforms map (once). */
function ensureOrbArt() {
  if (ORBV.art || typeof document === 'undefined') return;
  ORBV.art = 'loading';
  const go = () => {
    const A = window.ORBITAL_ART;
    if (!A) { ORBV.art = 'failed'; return; }
    ORBV.art = 'in';
    for (const n of A.names) {
      const d = A.data && A.data[n];
      loadImg(d || `art/orbital/${n}.webp`, (img) => { ORBV.img[n] = img; });
    }
  };
  if (window.ORBITAL_ART) { go(); return; }
  const s = document.createElement('script');
  s.src = window.ORBITAL_BUNDLE ? 'orbital-art.js' : 'art/orbital/orbital-art.js';
  s.onload = go;
  s.onerror = () => { ORBV.art = 'failed'; }; // (no pictures: the sky drawn in code)
  document.head.appendChild(s);
}

/** Three wisps of cloud cut from the cloud tile, their edges soft, tinted for a light ('day', 'dusk' or 'night'), made once each. */
function orbWisps(key) {
  if (ORBV.tint[key]) return ORBV.tint[key];
  const src = ORBV.img['orb-cloud'];
  if (!src) return null;
  const n = src.width / 2, w = 384, h = 192;
  return (ORBV.tint[key] = [[0, 0.1], [0.45, 0.55], [0.2, 0.8]].map(([u, v]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(src, u * n, v * n, n * 1.4, n * 0.7, 0, 0, w, h);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = key === 'day' ? 'rgba(74,84,108,0.8)' : key === 'dusk' ? 'rgba(104,66,54,0.85)' : 'rgba(20,28,50,0.9)'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in'; g.translate(w / 2, h / 2); g.scale(w / 2, h / 2);
    const m = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (let k = 0; k <= 8; k++) m.addColorStop(k / 8, `rgba(0,0,0,${(1 - (k / 8) ** 2) ** 1.5})`);
    g.fillStyle = m; g.fillRect(-1, -1, 2, 2); return c;
  }));
}

/**
 * Weather far below the decks, over the backdrop: a few wisps of nearer cloud drifting over the planet, sliding a little more than it as the
 * view moves, and in the dark now and then lightning inside the cloud. (lx, ly, lr): the limb on screen; dark: how much of the night is in.
 */
function skyWeather(ctx, lx, ly, lr, T, dark, z) {
  const P = ORB_SKY.wisps, W = R.w, H = R.h, tiles = orbWisps(dark < 0.25 ? 'day' : dark < 0.75 ? 'dusk' : 'night'); if (!tiles) return;
  const camx = (R.cam.x - S.W / 2) * z, camy = (R.cam.y - S.H / 2) * z, mn = Math.max(W, H), under = (x, y) => clamp((lr - Math.hypot(x - lx, y - ly)) / (H * 0.35) - 0.15, 0, 1);
  ctx.save();
  for (let i = 0; i < P.n; i++) {
    const h = (j) => hash2(i, j, 6161), w = mn * (0.26 + 0.20 * h(1)), hh = w * 0.42, fw = W + w * 1.2, fh = H + hh * 1.6;
    const x = ((((h(2) * fw - camx * P.par + T * P.vx * (0.7 + 0.6 * h(3))) % fw) + fw) % fw) - w * 0.6, y = ((((h(4) * fh - camy * P.par + T * P.vy) % fh) + fh) % fh) - hh * 0.8;
    const a = P.alpha * (1 - 0.35 * dark) * under(x, y - hh * 0.3); if (a < 0.03) continue;
    ctx.globalAlpha = a; ctx.drawImage(tiles[i % 3], x - w / 2, y - hh / 2, w, hh);
  }
  ctx.restore();
  if (dark > 0.4) skyFlashes(ctx, T, dark, 3, (a, b) => { const x = a * W, y = b * H; return under(x, y) > 0.1 ? [x + ((-camx * P.par) % 40), y, 0.05 * H] : null; });
}
/** Lightning far below, seen through its cloud: `n` spots, each now and then a flicker of two or three pulses. at(a, b): where on screen and how big, or null. */
function skyFlashes(ctx, T, k, n, at) {
  if (!T) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const t = T / 7 + i * 0.37, c = Math.floor(t), f = (t - c) * 7; if (f > 0.9 || hash2(c, i, 6262) < 0.45) continue;
    const q = at(hash2(c, i, 6363), hash2(c, i, 6464)); if (!q) continue;
    const a = Math.max(0, Math.sin(f * 17 + i)) ** 3 * (1 - f / 0.9) * k * 0.34, s = q[2] * (0.7 + hash2(c, i, 6565)); if (a < 0.01) continue;
    ctx.globalAlpha = a; ctx.drawImage(rspSprite('flash', '150,176,235'), q[0] - s, q[1] - s * 0.7, s * 2, s * 1.4);
  }
  ctx.restore();
}

/** The decks as a small soft mask (two pixels a tile, drawn up smoothly), made again when a bridge moves: their shadow on the air. */
function orbDeckMask() {
  const ver = S.orb ? S.orb.ver : 0;
  if (ORBV.dk && ORBV.dkVer === ver && ORBV.dkFor === S) return ORBV.dk;
  ORBV.dkVer = ver; ORBV.dkFor = S;
  const k = 2, c = ORBV.dk || document.createElement('canvas');
  c.width = S.W * k + 4; c.height = S.H * k + 4; // (sizing it empties it)
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  for (let j = 0; j < S.H; j++) {
    let i0 = -1;
    for (let i = 0; i <= S.W; i++) {
      const on = i < S.W && S.terrain[j * S.W + i] !== T_CHASM;
      if (on && i0 < 0) i0 = i;
      else if (!on && i0 >= 0) { g.fillRect(2 + i0 * k, 2 + j * k, (i - i0) * k, k); i0 = -1; }
    }
  }
  return (ORBV.dk = c);
}

/** How much of the day's light is in the sky (1 by day, 0 at night) for time of day st (todNow). */
function orbDaylight(st) {
  const v = (n) => (n === 'day' ? 1 : n === 'night' ? 0 : 0.5);
  return v(st.a) * (1 - st.f) + v(st.b) * st.f;
}

/** The high atmosphere behind the decks, for the frame: ox, oy the map's corner on screen (css px) and z the zoom. Called instead of drawOffMap (R.void), over the dark fill the frame starts with. */
function orbitalSky(ctx, ox, oy, z) {
  ensureOrbArt();
  const A = window.ORBITAL_ART, st = typeof todNow === 'function' ? todNow() : { a: 'day', b: 'day', f: 0 };
  const ia = A && ORBV.img[ORB_TOD[st.a] || 'orb-day'], ib = A && ORBV.img[ORB_TOD[st.b] || 'orb-day'];
  if (ia && (ib || st.f < 0.5)) orbSkyArt(ctx, z, A, st);
  else orbSkyCode(ctx, ox, oy, z);
  // The decks' shadow on the air below them: down and right, as every shadow falls.
  const m = orbDeckMask(), k = 2, sh = ORB_SKY.shadow;
  ctx.save();
  ctx.globalAlpha = sh.alpha * (0.6 + 0.4 * orbDaylight(st));
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(m, ox + (sh.dx - 2 / k) * z, oy + (sh.dy - 2 / k) * z, (m.width / k) * z, (m.height / k) * z);
  ctx.restore();
}

/**
 * The painted backdrop for a view W x H (css px): the picture for the light, crossfaded into the next in 1/24 steps, and the stars over
 * its limb, on one canvas with the room it slides in (mx, my) all round. Made again only when the size or the light changes, at the
 * screen's own pixels, so a frame lays it down once and unscaled (a third of what drawing the pictures themselves cost).
 */
function orbFar(A, st, W, H, d) {
  const q = st.b !== st.a ? Math.round(st.f * 24) : 0, key = [W, H, d, st.a, st.b, q, Object.keys(ORBV.img).length].join();
  if (ORBV.far && ORBV.far.key === key) return ORBV.far;
  const P = ORB_SKY, sc = Math.max(W / A.w, H / A.h) * P.cover, DW = A.w * sc, DH = A.h * sc, L = Math.max(W, H) * P.slide;
  const mx = Math.floor(Math.min((DW - W) / 2, L)), my = Math.floor(Math.min((DH - H) / 2, L)), cw = W + 2 * mx, ch = H + 2 * my;
  const c = (ORBV.far && ORBV.far.c) || document.createElement('canvas'), pw = Math.round(cw * d), ph = Math.round(ch * d);
  if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
  const g = c.getContext('2d'), x0 = (cw - DW) / 2, y0 = (ch - DH) / 2;
  g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const draw = (name, alpha) => {
    const img = ORBV.img[ORB_TOD[name] || 'orb-day'];
    if (!img || alpha <= 0) return;
    g.save(); g.globalAlpha = alpha; if (name === 'morning') { g.translate(cw, 0); g.scale(-1, 1); } g.drawImage(img, x0, y0, DW, DH); g.restore();
  };
  draw(st.a, 1); if (q) draw(st.b, q / 24);
  // The limb (mirrored it's the same circle: the picture is framed on it), and the stars above it: sharp at any size, brighter as the light goes.
  const lb = A.limb, lx = lb ? x0 + lb.cx * DW : 0, ly = lb ? y0 + lb.cy * DW : 0, lr = lb ? lb.r * DW : 0, lightOf = (n) => (n === 'day' || n === 'night' ? n : 'dusk');
  if (lb && ly - lr > 0) {
    const tile = rspStarTile(53, 384, 120, 0.02, 0.9, d), size = tile.width / d, top = Math.min(ch, ly - lr + 60);
    g.save(); g.beginPath(); g.rect(0, 0, cw, Math.min(ch, ly)); g.arc(lx, ly, lr + 6, 0, Math.PI * 2); g.clip('evenodd');
    g.globalAlpha = P.stars[lightOf(st.a)] * (1 - st.f) + P.stars[lightOf(st.b)] * st.f; g.globalCompositeOperation = 'lighter';
    for (let y = 0; y < top; y += size) for (let x = 0; x < cw; x += size) g.drawImage(tile, x, y, size, size);
    g.restore();
  }
  return (ORBV.far = { key, c, mx, my, w: cw, h: ch, lx, ly, lr });
}

/** The painted backdrop (ensureOrbArt's pictures in), slid by where the view is on the map; under it all, weather: a few wisps of nearer cloud, and lightning in the dark. */
function orbSkyArt(ctx, z, A, st) {
  const now = performance.now() / 1000, dt = ORBV.last ? Math.min(0.1, now - ORBV.last) : 0;
  ORBV.last = now;
  const still = !!(LESS_MOTION && LESS_MOTION.matches), saver = typeof gfxStep === 'function' && gfxStep() === 'saver', calm = still || saver;
  if (!calm) ORBV.t += dt;
  const T = calm ? 0 : ORBV.t, d = Math.min(R.dpr || 1, 2), W = R.w, H = R.h, F = orbFar(A, st, W, H, d);
  const fx = clamp((R.cam.x / S.W) * 2 - 1, -1, 1), fy = clamp((R.cam.y / S.H) * 2 - 1, -1, 1);
  const x0 = Math.round(-F.mx * (1 + fx) * d) / d, y0 = Math.round(-F.my * (1 + fy) * d) / d;
  ctx.drawImage(F.c, x0, y0, F.w, F.h);
  if (!saver) skyWeather(ctx, x0 + F.lx, y0 + F.ly, F.lr, T, 1 - orbDaylight(st), z);
}

/** The sky drawn in code, while the pictures load (or if they can't be had): space and stars, the limb, ocean and land, cloud and haze. */
function orbSkyCode(ctx, ox, oy, z) {
  const now = performance.now() / 1000, dt = ORBV.last ? Math.min(0.1, now - ORBV.last) : 0;
  ORBV.last = now;
  const still = !!(LESS_MOTION && LESS_MOTION.matches), saver = typeof gfxStep === 'function' && gfxStep() === 'saver', calm = still || saver;
  if (!calm) ORBV.t += dt;
  const T = still ? 0 : ORBV.t, d = Math.min(R.dpr || 1, 2), W = R.w, H = R.h;
  if (!ORBV.tex) {
    ORBV.tex = { cloud: orbTexture('cloud', 256, 6, 4711), cloud2: orbTexture('cloud', 256, 10, 9137), land: orbTexture('land', 256, 4, 2203) };
    ORBV.stars = rspStarTile(53, 384, 120, 0.02, 0.9, d);
  }
  const camx = (R.cam.x - S.W / 2) * z, camy = (R.cam.y - S.H / 2) * z;
  const f = clamp(R.cam.y / S.H, 0, 1), yh = H * (0.5 - 0.46 * f) - camy * 0.02; // (the horizon: low in the view at the north end of the map, high at the south)
  // Space above the limb.
  const sp = ctx.createLinearGradient(0, 0, 0, Math.max(40, yh + 10));
  sp.addColorStop(0, '#02040b'); sp.addColorStop(0.7, '#07112a'); sp.addColorStop(1, '#10285a');
  ctx.fillStyle = sp; ctx.fillRect(0, 0, W, H);
  if (yh > 0) {
    const size = ORBV.stars.width / d, offx = (((-camx * 0.02 - T * 1.5) % size) + size) % size, offy = (((-camy * 0.02) % size) + size) % size;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, Math.max(0, yh + 20)); ctx.clip();
    for (let y = offy - size; y < yh + 20; y += size) for (let x = offx - size; x < W; x += size) ctx.drawImage(ORBV.stars, x, y, size, size);
    ctx.restore();
  }
  // The planet: a huge disc, its limb curving across the top of the view.
  const Rp = Math.max(W, H) * 2.4, cx = W * 0.5 - camx * 0.01, cy = yh + Rp;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, Math.PI * 2); ctx.clip();
  const sea = ctx.createLinearGradient(0, yh, 0, yh + Math.max(H, 200));
  sea.addColorStop(0, '#2f6fae'); sea.addColorStop(0.18, '#1b4f86'); sea.addColorStop(1, '#0e2f5c');
  ctx.fillStyle = sea; ctx.fillRect(0, Math.max(0, yh - 4), W, H);
  const layer = (tex, size, par, vx, vy, alpha) => {
    const offx = (((-camx * par - T * vx) % size) + size) % size, offy = (((-camy * par - T * vy) % size) + size) % size;
    ctx.globalAlpha = alpha;
    for (let y = offy - size; y < H; y += size) for (let x = offx - size; x < W; x += size) { if (y + size < yh - 8) continue; ctx.drawImage(tex, x, y, size, size); }
    ctx.globalAlpha = 1;
  };
  const S1 = Math.max(W, H) * 1.1;
  layer(ORBV.tex.land, S1 * 1.3, 0.05, 0.4, 0.2, 0.9);
  // (a cloud shadow, offset down and to the right, then the cloud)
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  ctx.translate(26, 34); layer(ORBV.tex.cloud, S1, 0.1, 2.6, 0.8, 0.16); ctx.restore();
  layer(ORBV.tex.cloud, S1, 0.1, 2.6, 0.8, 0.8);
  if (!saver) layer(ORBV.tex.cloud2, S1 * 0.62, 0.17, 5.5, 1.5, 0.55);
  // (haze thickening toward the limb)
  const hz = ctx.createLinearGradient(0, yh, 0, yh + Math.max(60, H * 0.32));
  hz.addColorStop(0, 'rgba(150,200,255,0.62)'); hz.addColorStop(1, 'rgba(150,200,255,0)');
  ctx.fillStyle = hz; ctx.fillRect(0, Math.max(0, yh - 4), W, H);
  ctx.restore();
  // The thin bright air along the limb.
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [w, a, rgb] of [[14, 0.1, '90,170,255'], [6, 0.22, '130,200,255'], [2, 0.5, '210,236,255']]) {
    ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(cx, cy, Rp + w * 0.4, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke();
  }
  ctx.restore();
  // The sun low over the limb at one side: a warm glow.
  { const sx = W * 0.84 - camx * 0.02, sy = yh - Rp * 0.0 - 6, r = Math.min(W, H) * 0.3;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const co = rspSprite('corona', '255,150,80'), cr = rspSprite('core', '255,214,160', true);
    ctx.globalAlpha = 0.4; ctx.drawImage(co, sx - r, sy - r, r * 2, r * 2);
    ctx.globalAlpha = 0.9; ctx.drawImage(cr, sx - r * 0.22, sy - r * 0.22, r * 0.44, r * 0.44);
    ctx.restore(); }
}

/** A tile of a deck (ground on an orbital map), painted over the ground's own texture when the map is baked: plating, seams, rivets, railing. */
function orbDeckPaint(ctx, i, j, x, y, t) {
  const h = hash2(i, j, 311), h2 = hash2(i + 5, j * 3, 17), bridge = orbTile(t);
  // The art (ART_GUIDE Batch 68): a bridge's tile is a cell of the Armoured ramp's deck (its own kerbs and lamps: no railing
  // here); any other a cell of the Station panels sheet, whole 2 x 2 panels kept together, then the wash and the railing.
  const seg = bridge && ART['orb-seg'], deck = !bridge && ART['orb-deck'];
  if (seg) { const B = S.orb.br[orbBridgeAt(t)]; orbSegCell(ctx, seg.img, B, i, j, x, y, TP, TP); return; }
  if (!bridge && SPACE_NEW.deck && ART['orb-plate']) { spDeck(ctx, i, j, x, y); if (SPACE_NEW.rim && ART['orb-rim'] && ART['orb-cap']) { spRim(ctx, i, j, x, y, orbVoidAt); return; } } else
  if (deck) {
    const pick = Math.floor(hash2(i >> 1, j >> 1, 4419) * 4), img = deck.img, sw = img.width / 4, sh = img.height / 4;
    ctx.drawImage(img, ((pick & 1) * 2 + (i & 1)) * sw, ((pick >> 1) * 2 + (j & 1)) * sh, sw, sh, x, y, TP, TP);
    ctx.fillStyle = `rgba(${h2 < 0.5 ? '255,255,255' : '0,0,0'},${0.02 + 0.04 * Math.abs(h2 - 0.5)})`; ctx.fillRect(x, y, TP, TP);
  } else orbDeckCode(ctx, i, j, x, y, t, h, h2, bridge);
  // A kerb and railing along every side that has space beyond it.
  const void_ = orbVoidAt;
  for (const [di, dj] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    if (!void_(i + di, j + dj) && inMap(i + di, j + dj)) continue;
    const hor = dj !== 0, ex = di > 0 ? x + TP - 4 : x, ey = dj > 0 ? y + TP - 4 : y;
    ctx.fillStyle = '#9aa6b6'; ctx.fillRect(hor ? x : ex, hor ? ey : y, hor ? TP : 4, hor ? 4 : TP);
    ctx.fillStyle = '#2b3340'; ctx.fillRect(hor ? x : ex + (di > 0 ? 3 : 0), hor ? ey + (dj > 0 ? 3 : 0) : y, hor ? TP : 1, hor ? 1 : TP);
    // posts every half tile
    ctx.fillStyle = '#d6dde8';
    for (const k of [3, TP - 6]) ctx.fillRect(hor ? x + k : ex, hor ? ey : y + k, 3, 3);
  }
}

/** Is (a, b) open space, off any deck or bridge? */
function orbVoidAt(a, b) { return inMap(a, b) && S.terrain[tIdx(a, b)] === T_CHASM; }

/**
 * One tile of bridge B's deck art (orb-seg: 3 tiles along its length by 3 across, tileable along) for tile (i, j), into the
 * box (x, y, w, h): along is the tile's place down the strip (mod 3), across its edge or middle row; turned a quarter for a
 * north-south bridge. The baked plates and the leaf as it swings both use it.
 */
function orbSegCell(ctx, img, B, i, j, x, y, w, h) {
  const vert = B.ax === 'v', wid = vert ? B.x1 - B.x0 + 1 : B.y1 - B.y0 + 1, q = vert ? B.x1 - i : j - B.y0;
  const along = ((vert ? j - B.y0 : i - B.x0) % 3 + 3) % 3, across = q <= 0 ? 0 : q >= wid - 1 ? 2 : 1, sw = img.width / 3, sh = img.height / 3;
  if (!vert) { ctx.drawImage(img, along * sw, across * sh, sw, sh, x, y, w, h); return; }
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, along * sw, across * sh, sw, sh, -h / 2, -w / 2, h, w); ctx.restore();
}

/** The deck's plating drawn in code (no art yet): the tile's plate, seams, rivets, a scuff or hatch, a bridge's hazard plates. */
function orbDeckCode(ctx, i, j, x, y, t, h, h2, bridge) {
  ctx.fillStyle = bridge ? `rgb(${86 + h * 8 | 0},${94 + h * 8 | 0},${108 + h * 8 | 0})` : `rgb(${64 + h * 9 | 0},${74 + h * 9 | 0},${90 + h * 9 | 0})`;
  ctx.fillRect(x, y, TP, TP);
  // (a faint wash, so no two panels are alike)
  ctx.fillStyle = `rgba(${h2 < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + 0.05 * Math.abs(h2 - 0.5)})`; ctx.fillRect(x, y, TP, TP);
  // Panel seams: a heavy one every second tile, a light one between.
  const hx = i % 2 === 0, hy = j % 2 === 0;
  ctx.fillStyle = 'rgba(8,12,20,0.5)'; ctx.fillRect(x, y, TP, hy ? 2 : 1); ctx.fillRect(x, y, hx ? 2 : 1, TP);
  ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(x, y + (hy ? 2 : 1), TP, 1); ctx.fillRect(x + (hx ? 2 : 1), y, 1, TP);
  if (hx && hy) { ctx.fillStyle = 'rgba(190,200,215,0.45)'; for (const [a, b] of [[5, 5], [TP - 6, 5], [5, TP - 6], [TP - 6, TP - 6]]) ctx.fillRect(x + a, y + b, 2, 2); }
  // A scuff or a service hatch now and then.
  if (h > 0.9) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + 6 + h2 * 10, y + 8, 12, 9); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x + 6 + h2 * 10, y + 8, 12, 1); }
  if (h < 0.06) { ctx.fillStyle = 'rgba(244,196,70,0.5)'; ctx.fillRect(x + 4, y + TP - 9, TP - 8, 3); ctx.fillStyle = 'rgba(20,20,20,0.5)'; for (let k = 0; k < TP - 8; k += 8) ctx.fillRect(x + 4 + k, y + TP - 9, 4, 3); }
  if (bridge) {
    // A bridge's plates: chevrons down its length, hazard bands along its two edges.
    const B = S.orb.br[orbBridgeAt(t)], vert = B.ax === 'v';
    ctx.fillStyle = 'rgba(244,196,70,0.16)';
    if (vert) { ctx.fillRect(x + 4, y + 8, TP - 8, 4); ctx.fillRect(x + 4, y + 20, TP - 8, 4); } else { ctx.fillRect(x + 8, y + 4, 4, TP - 8); ctx.fillRect(x + 20, y + 4, 4, TP - 8); }
    const edges = vert ? [i === B.x0 ? 'l' : '', i === B.x1 ? 'r' : ''] : [j === B.y0 ? 't' : '', j === B.y1 ? 'b' : ''];
    for (const e of edges) {
      if (!e) continue;
      const bx = e === 'r' ? x + TP - 5 : x, by = e === 'b' ? y + TP - 5 : y, bw = e === 'l' || e === 'r' ? 5 : TP, bh = e === 't' || e === 'b' ? 5 : TP;
      ctx.fillStyle = '#e8b93c'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#22252b';
      for (let k = 0; k < TP; k += 8) { if (bw === 5) ctx.fillRect(bx, by + k, 5, 4); else ctx.fillRect(bx + k, by, 4, 5); }
    }
  }
}

/** A tile of space on an orbital map (left clear over the sky), but for the station's hull under a deck's southern edge: plating that fades out into the dark. */
function orbVoidPaint(ctx, i, j, x, y) {
  const one = terrAt(i, j - 1) === T_GROUND, two = !one && terrAt(i, j - 1) === T_CHASM && terrAt(i, j - 2) === T_GROUND;
  if (!one && !two) return;
  if (SPACE_NEW.hull && ART['hull-orb-face']) return; // (spaceHull draws it each frame, js/space-look.js)
  const art = ART['hull-orb-' + (one ? 1 : 2) + '-' + (((i % 4) + 4) % 4)]; // (the Ribbed hull's face, ART_GUIDE Batch 68: its column, first or second tile down)
  if (art) ctx.drawImage(art.img, x, y, TP, TP);
  else {
    const g = ctx.createLinearGradient(0, y, 0, y + TP);
    if (one) { g.addColorStop(0, '#46505f'); g.addColorStop(1, '#202733'); } else { g.addColorStop(0, '#202733'); g.addColorStop(1, '#10141c'); }
    ctx.fillStyle = g; ctx.fillRect(x, y, TP, TP);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 4; k < TP; k += 8) ctx.fillRect(x + k, y, 1.5, TP); // (ribs)
  }
  if (one && !art) {
    const h = hash2(i, j, 71);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x, y, TP, 2);
    if (h > 0.55) { ctx.fillStyle = h > 0.8 ? 'rgba(255,214,140,0.85)' : 'rgba(150,215,255,0.7)'; ctx.fillRect(x + 6 + h * 12, y + 10, 3, 2); ctx.fillRect(x + 20 - h * 6, y + 18, 3, 2); }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const f = ctx.createLinearGradient(0, y, 0, y + TP);
  f.addColorStop(0, `rgba(0,0,0,${one ? 0 : 0.5})`); f.addColorStop(1, `rgba(0,0,0,${one ? 0.55 : 1})`);
  ctx.fillStyle = f; ctx.fillRect(x, y, TP, TP);
  const sx = (one ? 0.05 : 0.18) * TP;
  ctx.fillStyle = 'rgba(0,0,0,0.9)';
  if (terrAt(i - 1, j) === T_CHASM && terrAt(i - 1, j - 1) !== T_GROUND) ctx.fillRect(x, y, sx, TP);
  if (terrAt(i + 1, j) === T_CHASM && terrAt(i + 1, j - 1) !== T_GROUND) ctx.fillRect(x + TP - sx, y, sx, TP);
  ctx.restore();
}

/** Where bridge B's leaf is: 1 down (flat) through 0 up (standing), and whether the warning lights are on, for the frame's time. */
function orbLeaf(B) {
  const el = S.time - B.t0;
  if (B.mv === 1) return { p: 1, warn: Math.max(0, ORBITAL.warn - el) };
  if (B.mv === 2) return { p: 1 - clamp(el / ORBITAL.lift, 0, 1), warn: 0 };
  if (B.mv === 3) return { p: clamp(el / ORBITAL.lift, 0, 1), warn: 0 };
  return { p: B.up ? 0 : 1, warn: 0 };
}

/** The drawbridges' leaves, pylons and lamps for the frame (the plates of a lowered bridge are baked with the ground). */
function orbitalBridges(ctx, ox, oy, z, v0, v1) {
  const O = S.orb;
  if (!O) return;
  const tm = R.time;
  for (const B of O.br) {
    if (B.x1 + 3 < v0.x || B.x0 - 3 > v1.x || B.y1 + 3 < v0.y || B.y0 - 3 > v1.y) continue;
    const vert = B.ax === 'v', L = orbLeaf(B), len = vert ? B.y1 - B.y0 + 1 : B.x1 - B.x0 + 1, wid = vert ? B.x1 - B.x0 + 1 : B.y1 - B.y0 + 1;
    const X = ox + B.x0 * z, Y = oy + B.y0 * z, w = (B.x1 - B.x0 + 1) * z, h = (B.y1 - B.y0 + 1) * z;
    // The road laid on the strip is permanent (js/sim.js: orbFlip): while the strip is void it shows as a faint ghost where it lies.
    if (L.p < 1) {
      ctx.save(); ctx.globalAlpha = 0.22 * (1 - L.p); ctx.strokeStyle = '#f4c446'; ctx.lineWidth = Math.max(1, z * 0.05); ctx.setLineDash([z * 0.3, z * 0.3]);
      ctx.beginPath();
      for (let n = 1; n < wid; n++) { if (vert) { ctx.moveTo(X + n * z, Y); ctx.lineTo(X + n * z, Y + h); } else { ctx.moveTo(X, Y + n * z); ctx.lineTo(X + w, Y + n * z); } }
      ctx.stroke(); ctx.restore();
    }
    ctx.save();
    // The leaf, hinged at the strip's low end (north or west), foreshortened as it rises, its far end lifted up the screen.
    // With the art (ART_GUIDE Batch 68: the Armoured ramp) its deck cells squeezed along its length, darker as its underside
    // turns toward us.
    const seg = ART['orb-seg'];
    if (L.p < 1 && seg) {
      const th = (1 - L.p) * Math.PI / 2, shown = Math.max(z * 0.28, Math.cos(th) * len * z), lift = Math.sin(th) * len * z * 0.34, step = shown / len;
      ctx.translate(0, -lift);
      withTod(ctx, seg, (a) => {
        for (let k = 0; k < len; k++) for (let n = 0; n < wid; n++) {
          if (vert) orbSegCell(ctx, a.img, B, B.x0 + n, B.y0 + k, X + n * z, Y + k * step, z, step);
          else orbSegCell(ctx, a.img, B, B.x0 + k, B.y0 + n, X + k * step, Y + n * z, step, z);
        }
      });
      ctx.fillStyle = `rgba(6,10,18,${0.45 * (1 - L.p)})`; ctx.fillRect(X, Y, vert ? w : shown, vert ? shown : h);
    } else if (L.p < 1) {
      const th = (1 - L.p) * Math.PI / 2, shown = Math.cos(th) * len * z, lift = Math.sin(th) * len * z * 0.34;
      ctx.translate(0, -lift);
      ctx.fillStyle = L.p > 0.04 ? '#59647a' : '#6c7890';
      const lx = vert ? X : X, ly = vert ? Y : Y, lw = vert ? w : Math.max(z * 0.28, shown), lh = vert ? Math.max(z * 0.28, shown) : h;
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = 'rgba(244,196,70,0.85)';
      if (vert) { ctx.fillRect(lx, ly + lh - z * 0.12, lw, z * 0.12); ctx.fillRect(lx, ly, z * 0.1, lh); ctx.fillRect(lx + lw - z * 0.1, ly, z * 0.1, lh); }
      else { ctx.fillRect(lx + lw - z * 0.12, ly, z * 0.12, lh); ctx.fillRect(lx, ly, lw, z * 0.1); ctx.fillRect(lx, ly + lh - z * 0.1, lw, z * 0.1); }
      // (the road on it: lane dashes along its length, as on the lowered bridge)
      ctx.fillStyle = 'rgba(244,196,70,0.4)';
      const step = Math.max(1, (vert ? lh : lw) / len);
      for (let n = 1; n < wid; n++) for (let k = 0; k < len; k++) {
        if (vert) ctx.fillRect(lx + n * z - z * 0.04, ly + k * step + step * 0.25, z * 0.08, step * 0.5);
        else ctx.fillRect(lx + k * step + step * 0.25, ly + n * z - z * 0.04, step * 0.5, z * 0.08);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(lx, ly, vert ? lw : Math.min(lw, z * 0.18), vert ? Math.min(lh, z * 0.18) : lh);
    }
    ctx.restore();
    // The warning: amber light along both edges, pulsing, then a ring of it at the corners.
    const flash = L.warn > 0 && Math.floor(tm * 4) % 2 === 0;
    const lampCol = B.mv ? (flash ? '#ffb020' : '#ff6a3a') : B.up ? '#ff4a4a' : '#4ae27a';
    ctx.save();
    if (L.warn > 0) {
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = flash ? 'rgba(255,170,30,0.5)' : 'rgba(255,170,30,0.18)';
      ctx.fillRect(X, Y, w, h);
    }
    ctx.restore();
    // Pylons at the four corners of the strip (lamps), the hinge's housing, the catch at the far end. With the art: the hinge
    // housing across the low end and the corner posts, their lamps lit in code.
    const hinge = ART['orb-hinge'], pst = ART['orb-post'];
    if (hinge && pst) {
      const H = wid * z;
      withTod(ctx, hinge, (a) => {
        ctx.save();
        if (vert) { ctx.translate(X + w / 2, Y); ctx.rotate(Math.PI / 2); } else ctx.translate(X, Y + h / 2);
        ctx.drawImage(a.img, -H / 6, -H / 2, H, H); ctx.restore();
      });
      const s57 = z / 0.7504, glow = glowDisc(lampCol), gr = z * 0.6;
      for (const [px, py] of [[X, Y], [X + w, Y], [X, Y + h], [X + w, Y + h]]) {
        drawArt(ctx, pst, px, py, s57);
        const ly = py + (0.5002 - 0.6145) * s57; // (its lamp: the art's lamp mark)
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.95; ctx.drawImage(glow, px - gr / 2, ly - gr / 2, gr, gr); ctx.restore();
      }
    } else {
      const post = (px, py, col) => {
        ctx.fillStyle = '#2b3340'; ctx.fillRect(px - z * 0.11, py - z * 0.11, z * 0.22, z * 0.22);
        ctx.fillStyle = col; ctx.fillRect(px - z * 0.06, py - z * 0.06, z * 0.12, z * 0.12);
      };
      for (const [px, py] of [[X, Y], [X + w, Y], [X, Y + h], [X + w, Y + h]]) post(px, py, lampCol);
      // Hinge housing at the low end.
      ctx.fillStyle = '#394252';
      if (vert) ctx.fillRect(X - z * 0.12, Y - z * 0.1, w + z * 0.24, z * 0.2); else ctx.fillRect(X - z * 0.1, Y - z * 0.12, z * 0.2, h + z * 0.24);
    }
    // A word over it while it moves.
    if (B.mv && z >= 18) {
      const secs = B.mv === 1 ? Math.ceil(L.warn) : Math.ceil(ORBITAL.lift - (S.time - B.t0));
      const label = B.mv === 1 ? `RAISING ${secs}` : B.mv === 2 ? 'RAISING' : 'LOWERING';
      ctx.font = `700 ${Math.round(clamp(z * 0.3, 10, 16))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(label, X + w / 2, Y + h / 2);
      ctx.fillStyle = '#ffd36a'; ctx.fillText(label, X + w / 2, Y + h / 2);
    }
  }
}

/** A control box at tile (b.x, b.y): a console lit in its holder's colour. cx, cy its middle on screen. */
function drawOrbBox(ctx, cx, cy, z, b) {
  const col = b.owner >= 0 ? PLAYER_COLORS[b.owner] : '#cfd8e6', t = R.time, B = S.orb.br[b.br];
  // The art (ART_GUIDE Batch 68: the Lever console, the buildings' 57 degree view): its lever thrown up while the bridge is
  // up or moving; held, in the holder's colour. In code: the state lamp's glow (red up or moving, green down), and at
  // dusk and night the screen's light in the holder's colour (its pool on the deck is drawn with the buildings' pools: render.js).
  const up = !!(B && (B.up || B.mv)), key = up ? 'obox-up' : 'obox', art = b.owner >= 0 ? artFor(key, b.owner) : ART[key];
  if (art) {
    const s = z / 0.7504, pulse = 0.7 + 0.3 * Math.sin(t * 3 + b.id);
    drawArt(ctx, art, cx, cy, s);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lr = z * 0.5; ctx.globalAlpha = 0.85; ctx.drawImage(glowDisc(up ? '#ff5a4a' : '#4ae27a'), cx + (0.307 - 0.5) * s - lr / 2, cy + (0.395 - 0.6145) * s - lr / 2, lr, lr);
    const lit = TOD.active && TOD.state ? TOD.state.lights || 0 : 0;
    if (b.owner >= 0 && lit > 0.02) { const sr = z * 0.42; ctx.globalAlpha = lit * 0.45 * pulse; ctx.drawImage(glowDisc(col), cx - 0.025 * s - sr / 2, cy - 0.135 * s - sr / 2, sr, sr); }
    ctx.restore();
    if (z >= 30) {
      const label = b.owner >= 0 ? `BRIDGE · ${playerName(b.owner).toUpperCase()}` : 'BRIDGE';
      ctx.save(); ctx.font = `600 ${Math.round(Math.max(9, z * 0.16))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(label, cx, cy + z * 0.4);
      ctx.fillStyle = b.owner >= 0 ? col : '#e8f2ff'; ctx.fillText(label, cx, cy + z * 0.4); ctx.restore();
    }
    return;
  }
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(cx + z * 0.05, cy + z * 0.3, z * 0.36, z * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  // the plinth and the console
  ctx.fillStyle = '#2a3140'; ctx.fillRect(cx - z * 0.3, cy + z * 0.04, z * 0.6, z * 0.26);
  ctx.fillStyle = '#4a5568'; ctx.fillRect(cx - z * 0.26, cy - z * 0.2, z * 0.52, z * 0.3);
  ctx.fillStyle = '#6b778c'; ctx.fillRect(cx - z * 0.26, cy - z * 0.2, z * 0.52, z * 0.05);
  const pulse = 0.7 + 0.3 * Math.sin(t * 3 + b.id);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = col; ctx.globalAlpha = (b.owner >= 0 ? 0.95 : 0.5) * pulse;
  ctx.shadowColor = col; ctx.shadowBlur = Math.max(5, z * 0.3);
  ctx.fillRect(cx - z * 0.19, cy - z * 0.1, z * 0.38, z * 0.14);
  ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // a lever: up when the bridge is up
  ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = Math.max(1.5, z * 0.05);
  ctx.beginPath(); ctx.moveTo(cx + z * 0.14, cy - z * 0.2); ctx.lineTo(cx + z * 0.14, cy - z * (B && B.up ? 0.46 : 0.3)); ctx.stroke();
  ctx.fillStyle = B && (B.up || B.mv) ? '#ff5a4a' : '#4ae27a'; ctx.beginPath(); ctx.arc(cx + z * 0.14, cy - z * (B && B.up ? 0.46 : 0.3), z * 0.05, 0, Math.PI * 2); ctx.fill();
  if (z >= 30) {
    const label = b.owner >= 0 ? `BRIDGE · ${playerName(b.owner).toUpperCase()}` : 'BRIDGE';
    ctx.font = `600 ${Math.round(Math.max(9, z * 0.16))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(label, cx, cy + z * 0.34);
    ctx.fillStyle = b.owner >= 0 ? col : '#e8f2ff'; ctx.fillText(label, cx, cy + z * 0.34);
  }
  ctx.restore();
}

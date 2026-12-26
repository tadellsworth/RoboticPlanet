'use strict';
/* global R, S, ART, PLAYER_COLORS, TOD, T_CHASM, artMip, artShadow, clamp, drawArtRaw, gfxStep, inMap, natStill, tIdx, todNow */
/*
 * What floats and flies on the space maps, lit as it turns (ART_GUIDE.md, "Space: what floats and flies"): ships, craft, modules,
 * wreckage. A picture with its light painted on it takes its shadows round with it; these keep Corvane's light where it is, at every
 * heading, hour and in every colour, from two pictures each (renderer/terrain/space_things.py):
 *   <key>-paint   the thing's own paint, no light on it, nose east, a band as wide as its frame
 *   <key>-form    five grey pictures one under the other: which way each px faces (across, down), how high it stands, how strongly its
 *                 team's lamps light it, how strongly its other lamps do
 *                 (what never turns has a sixth: how much of the sun reaches each px past its own masts and struts)
 * A lit picture is worked out for the nearest of 24 headings, at about the size it's drawn, and kept; the two nearest fade into each
 * other as it turns. Few are made in one frame (SPACE_LIT.ms): until a new one is ready, the last one stands in. Looks only.
 */
const SPACE_LIT = {
  on: true, turns: 24, ms: 4, keep: 420, steps: 10, // (keep: pictures kept; steps: how finely a change of light is followed)
  sun: [-0.62, -0.58, 0.53], // (as SUN in renderer/terrain/space_hf.py: across, down, out of the screen)
  // How high the tallest point of each picture stands, as a share of its width (space_things.py writes them).
  tall: { flagship: 0.0489, 'flagship-launch': 0.0543, line: 0.0695, 'line-fireL': 0.0724, 'line-fireR': 0.0722, 'flagship-gun': 0.12, shuttle: 0.0852, 'shuttle-park': 0.1111, dropship: 0.1224, 'dropship-park': 0.2057, 'dropship-ramp1': 0.2057, 'dropship-ramp2': 0.2108, gunship: 0.081, 'gunship-park': 0.081, 'mod-solar': 0.0628, 'mod-dock': 0.0786, 'mod-hulk': 0.1622, 'mod-hulk-held': 0.1817, 'grave-salvage-0': 0.3358, 'grave-salvage-0-tow': 0.2874, 'grave-salvage-1': 0.2938, 'grave-salvage-1-tow': 0.2536, 'grave-junk': 0.1806, 'grave-arb': 0.3917, 'rock-tow': 0.0198 },
  // The light at each hour: the sun's, the soft light from everywhere else, how strongly the lamps shine (HOUR in space_lit.py is the same).
  hour: {
    morning: [1.03, 0.86, 0.74, 0.37, 0.41, 0.53, 0.65], day: [1.10, 1.08, 1.04, 0.40, 0.47, 0.60, 0.62],
    evening: [0.95, 0.79, 0.67, 0.355, 0.385, 0.49, 0.8], night: [0.27, 0.33, 0.47, 0.33, 0.41, 0.57, 1.0],
  },
  // More light by day, and more again with their lamps by night, on what is small and mustn't be lost against the dark: the spacecraft, then what drifts and stands.
  small: [1.16, 1.5], stands: [1.06, 1.1],
  sizes: [40, 56, 80, 112, 160, 224, 320, 448, 640, 900],
};
const SLIT = { src: new Map(), light: new Map(), pics: new Map(), spent: 0, resets: 0, tick: 0 };

/** The clock for what only sways, turns or blinks: stopped for someone who wants less motion. */
function spaceTime() { return natStill() ? 0 : R.time || 0; }

/** Once a frame (spaceDrawAir): a new frame's allowance; everything let go when the graphics chip was reset or there's too much. */
function litFrame() {
  SLIT.spent = 0; SLIT.tick++;
  if (SLIT.resets !== (R.gpuResets || 0)) { SLIT.resets = R.gpuResets || 0; SLIT.src.clear(); SLIT.light.clear(); SLIT.pics.clear(); }
  for (const M of [SLIT.pics, SLIT.light]) if (M.size > SPACE_LIT.keep) { const old = [...M.entries()].sort((a, b) => a[1].seen - b[1].seen); for (let k = 0; k < old.length >> 1; k++) if (old[k][1].seen < SLIT.tick - 1) M.delete(old[k][0]); }
}
/** The two pictures of `key`, w px wide, as numbers; null while they aren't in, false if this page may not read them. */
function litSrc(key, w) {
  const id = key + '|' + w, had = SLIT.src.get(id); if (had !== undefined) return had;
  const P = ART[key + '-paint'], F = ART[key + '-form']; if (!P || !F) return null;
  let out = false;
  try {
    const h = Math.round(w * P.img.height / P.img.width), take = (A, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(artMip(A, w), 0, 0, w, hh); return g.getImageData(0, 0, w, hh).data; };
    const rows = Math.round(F.img.height / F.img.width * w / h), paint = take(P, h), f = take(F, h * rows), n = w * h, form = new Uint8Array(n * rows); for (let k = 0; k < n * rows; k++) form[k] = f[k * 4];
    out = { w, h, paint, form, still: rows > 5, tall: (SPACE_LIT.tall[key] || 0.05) * w };
  } catch (e) { out = false; }
  SLIT.src.set(id, out); return out;
}
/** The light on picture s with the sun at heading n of SPACE_LIT.turns: for each px [the sun on it, its glint, the soft light], shadows cast by its own height in it. */
function litLight(key, s, n) {
  const id = key + '|' + s.w + '|' + n; let L = SLIT.light.get(id); if (L) { L.seen = SLIT.tick; return L; }
  const { w, h, form } = s, N = w * h, a = n / SPACE_LIT.turns * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), [X, Y, Z] = SPACE_LIT.sun, lx = X * c + Y * sn, ly = -X * sn + Y * c;
  const l = Math.hypot(lx, ly), ux = lx / l, uy = ly / l, fall = Z / l, hz = Z + 1, r = Math.hypot(lx, ly, hz), d = new Uint8Array(N * 3), T = s.tall / 255, slack = Math.max(0.35, T * 1.3), soft = 1 / Math.max(1, w * 0.012), gap = Math.max(1.3, w * 0.005), steps = []; // (gap: no thin strut may fall between two steps)
  for (let t = 1.2; t * fall < s.tall + 1; t += Math.min(t * (t > 4 ? 0.28 : 0.5), gap)) steps.push([Math.round(ux * t), Math.round(uy * t), t * fall]);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) {
    if (s.paint[o * 4 + 3] < 4) continue;
    const nx = (form[o] - 127.5) / 127.5, ny = (form[N + o] - 127.5) / 127.5, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), H = form[N * 2 + o] * T;
    let dif = (nx * lx + ny * ly + nz * Z) / Z, sh = 0;
    if (s.still) { sh = 1 - form[N * 5 + o] / 255; dif = Math.max(0, dif) * (1 - sh); }
    else if (dif > 0) {
      for (let k = 0; k < steps.length; k++) { const q = steps[k], i = x + q[0], j = y + q[1]; if (i < 0 || j < 0 || i >= w || j >= h) break; const over = form[N * 2 + j * w + i] * T - q[2] - H; if (over > sh) sh = over; }
      sh = clamp((sh - slack) * soft * 1.4, 0, 1); dif *= 1 - sh;
    } else dif = 0;
    const g = Math.max(0, (nx * lx + ny * ly + nz * hz) / r), g4 = g * g * g * g, sp = g4 * g4 * g4 * g4 * g4 * g * g * (1 - sh), back = Math.max(0, -(nx * lx + ny * ly));
    d[o * 3] = Math.min(255, dif * 110); d[o * 3 + 1] = sp * 255; d[o * 3 + 2] = (0.66 * (0.75 + 0.25 * nz) + 0.22 * back) * 255;
  }
  L = { d, seen: SLIT.tick }; SLIT.light.set(id, L); return L;
}
/** The light now: [its number, sun and sky and lamps], in SPACE_LIT.steps steps of a change. */
function litHour() {
  const st = TOD.active ? todNow() : null, a = st ? st.a : 'day', b = st ? st.b : 'day', f = st && a !== b ? Math.round(st.f * SPACE_LIT.steps) / SPACE_LIT.steps : 0, id = f >= 1 ? b : f ? a + b + f : a;
  if (SLIT.hourId !== id) { SLIT.hourId = id; SLIT.hour = SPACE_LIT.hour[a].map((v, n) => v + (SPACE_LIT.hour[b][n] - v) * f); }
  return SLIT.hour;
}
/** Picture s of `key` at heading n in the light H, its team's lamps in `col` ([r, g, b] of 255; null: dead). */
function litMake(key, s, n, col, H) {
  const { w, h, paint, form } = s, N = w * h, d = litLight(key, s, n).d, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h), q = im.data, k = H[6], small = /^(shuttle|dropship|gunship)/.test(key), spill = k * (small ? 7.5 : 4.6), M = small ? SPACE_LIT.small : /^(flagship|line)/.test(key) ? [1, 0] : SPACE_LIT.stands, more = M[0] + (k - 0.62) * M[1], own = (0.80 + 0.35 * k) * (small ? 1.12 : 1), W = [255, 199, 128], C = col || [0, 0, 0];
  for (let o = 0, p = 0, e = 0; o < N; o++, p += 4, e += 3) {
    const a = paint[p + 3]; if (a < 4) continue;
    const dif = d[e] * 0.60 / 110, sp = d[e + 1] * 0.10 / 255, am = d[e + 2] / 255, t = col ? form[N * 3 + o] : 0, m = form[N * 4 + o];
    const ta = Math.min(t / 255, 0.25) * spill / 255, la = Math.min(m / 255, 0.25) * spill / 255; let tc = small ? clamp((t - 34) / 112, 0, 1) : clamp((t - 64) / 153, 0, 1), lc = clamp((m - 64) / 153, 0, 1); tc *= tc * (3 - 2 * tc); lc *= lc * (3 - 2 * lc);
    for (let i = 0; i < 3; i++) {
      const b = paint[p + i]; let v = b * ((H[i] * dif + H[3 + i] * am) * more + C[i] * ta + W[i] * la) + H[i] * sp * 255;
      if (tc) v = v * (1 - tc) + (C[i] * own + 6 * k) * tc; if (lc) v = v * (1 - lc) + (b * own + 25 * k) * lc;
      q[p + i] = v;
    }
    q[p + 3] = a;
  }
  g.putImageData(im, 0, 0); return c;
}
/** `key` drawn at (cx, cy), its frame `size` px across, turned to `angle`, in the colour of player `owner` (under 0: dead, no one's). False: no such pictures, or this page can't read them. */
function drawLit(ctx, key, owner, cx, cy, size, angle) {
  if (!SPACE_LIT.on || !ART[key + '-paint'] || !ART[key + '-form']) return false;
  const px = size * (R.drawScale || 1), Z = SPACE_LIT.sizes; let w = Z[Z.length - 1]; for (const v of Z) if (v >= px * 0.86) { w = v; break; }
  w = Math.min(w, ART[key + '-paint'].img.width); const s = litSrc(key, w); if (!s) return false;
  const T = SPACE_LIT.turns, st = Math.PI * 2 / T, at = ((angle / st) % T + T) % T, n = Math.floor(at), f = at - n, H = litHour(), id = key + '|' + (owner >= 0 ? PLAYER_COLORS[owner] : '') + '|' + w + '|';
  const pic = (k, must) => {
    const e = SLIT.pics.get(id + k); if (e) e.seen = SLIT.tick;
    if (e && e.hour === SLIT.hourId) return e.c;
    if (!must && SLIT.spent > SPACE_LIT.ms) return e ? e.c : null;
    const t0 = performance.now(), c = litMake(key, s, k, owner >= 0 ? litTeam(owner) : null, H); SLIT.spent += performance.now() - t0;
    SLIT.pics.set(id + k, { c, hour: SLIT.hourId, seen: SLIT.tick }); return c;
  };
  const near = f < 0.5 ? n : (n + 1) % T, far = f < 0.5 ? (n + 1) % T : n, over = f < 0.5 ? f : 1 - f, sh = size * s.h / s.w;
  let A = pic(near, false); if (!A) { for (let k = 1; k <= 3 && !A; k++) for (const q of [near - k, near + k]) { const e = SLIT.pics.get(id + ((q % T) + T) % T); if (e) { A = e.c; break; } }
    if (!A) { const who = key + '|' + (owner >= 0 ? PLAYER_COLORS[owner] : '') + '|'; for (const v of Z) { const e = v !== w && SLIT.pics.get(who + v + '|' + near); if (e) A = e.c; } } // (just zoomed: the last size it was drawn at)
    if (!A) A = pic(near, true); }
  // (whole at its own heading, the next one over it by up to a half, so the light turns without a step)
  const B = over > 0.03 && gfxStep() !== 'saver' ? pic(far, false) : null;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.drawImage(A, -size / 2, -sh / 2, size, sh);
  if (B) { ctx.globalAlpha *= over; ctx.drawImage(B, -size / 2, -sh / 2, size, sh); }
  ctx.restore(); return true;
}
/** A player's colour as numbers. */
function litTeam(o) { const c = parseInt((PLAYER_COLORS[o] || '#ffffff').slice(1), 16); return [c >> 16, (c >> 8) & 255, c & 255]; }
/** The shadow of `key`: its own shape, one dark colour, soft, made once; an art entry for drawArtRaw is no use here as the band isn't square, so it's drawn at (cx, cy) at the caller's alpha. */
function litShadow(ctx, key, cx, cy, size, angle) {
  const P = ART[key + '-paint']; if (!SPACE_LIT.on || !P) return false;
  if (!P.sil || P.silFor !== (R.gpuResets || 0)) {
    const w = 192, h = Math.round(w * P.img.height / P.img.width), pad = 6, c = document.createElement('canvas'); c.width = w + 2 * pad; c.height = h + 2 * pad; const g = c.getContext('2d');
    g.filter = 'blur(1.6px)'; g.drawImage(artMip(P, w), pad, pad, w, h); g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(5,7,13)'; g.fillRect(0, 0, c.width, c.height); P.sil = c; P.silFor = R.gpuResets || 0;
  }
  const k = size / 192, c = P.sil; ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.drawImage(c, -c.width * k / 2, -c.height * k / 2, c.width * k, c.height * k); ctx.restore(); return true;
}

/**
 * The shadow of something flying or adrift on whatever is under it, and on nothing where nothing is: its own shape (`key`, a lit thing's, or `art`), cut to
 * the plates and rock. (wx, wy): where its middle stands over the map, h: how high (tiles), (ox, oy): the map's corner on screen.
 */
function spaceCast(ctx, key, art, wx, wy, h, ox, oy, z, size, angle, alpha) {
  const L = SPACE_LIT.sun, x = wx - L[0] / L[2] * h, y = wy - L[1] / L[2] * h, r = size / z * 0.5, i0 = Math.floor(x - r), i1 = Math.floor(x + r), j0 = Math.floor(y - r), j1 = Math.floor(y + r), P = new Path2D(); let any = false, all = true;
  for (let j = j0; j <= j1; j++) { let a = -1; for (let i = i0; i <= i1 + 1; i++) { const on = i <= i1 && inMap(i, j) && S.terrain[tIdx(i, j)] !== T_CHASM; if (on && a < 0) a = i; else if (!on) { if (i <= i1) all = false; if (a >= 0) { any = true; P.rect(ox + a * z, oy + j * z, (i - a) * z + 0.5, z + 0.5); a = -1; } } } }
  if (!any) return;
  ctx.save(); if (!all) ctx.clip(P); ctx.globalAlpha *= alpha * (TOD.active ? 1 - 0.45 * (TOD.state.pools || 0) : 1);
  if (!key || !litShadow(ctx, key, ox + x * z, oy + y * z, size, angle)) { const sil = art && artShadow(art); if (sil) drawArtRaw(ctx, sil, ox + x * z, oy + y * z, size, angle); }
  ctx.restore();
}

/** A flame's picture, burning toward the left from its nozzle at the right edge: a white core, amber round it, thinning out; made once. */
function spFlame() {
  if (SLIT.flame && SLIT.flameFor === (R.gpuResets || 0)) return SLIT.flame;
  const W = 128, H = 40, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), q = im.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = 1 - (x + 0.5) / W, v = Math.abs((y + 0.5) / H * 2 - 1), wd = 0.30 + 0.45 * Math.sqrt(u) * (1 - 0.6 * u), e = Math.exp(-((v / wd) ** 2) * 2.2) * Math.min(1, u * 14 + 0.35), a = e * (1 - u) ** 1.5, hot = Math.exp(-((v / (wd * 0.42)) ** 2) * 2) * (1 - u) ** 2.6 * (0.82 + 0.18 * Math.cos(u * 40)), o = (y * W + x) * 4;
    q[o] = 255; q[o + 1] = 150 + 100 * hot; q[o + 2] = 74 + 170 * hot; q[o + 3] = 255 * clamp(a * 0.62 + hot * 0.6, 0, 1) * clamp((1 - v) * 6, 0, 1);
  }
  g.putImageData(im, 0, 0); SLIT.flameFor = R.gpuResets || 0; return (SLIT.flame = c);
}
/** The flame of an engine whose nozzle's mouth is at (x, y), its ship heading `a`: `len` long, `wid` across, `k` strong; it flickers, but not with reduced motion. */
function spaceFlame(ctx, x, y, a, len, wid, k, seed) {
  const t = R.time || 0, f = natStill() ? 1 : 0.9 + 0.07 * Math.sin(t * 41 + seed * 2.1) + 0.05 * Math.sin(t * 67 + seed);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= clamp(k, 0, 1); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(spFlame(), -len * f, -wid / 2, len * f, wid); ctx.restore();
}

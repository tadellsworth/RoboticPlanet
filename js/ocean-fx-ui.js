'use strict';
/*
 * What rises, blows up and drifts in the open water of The Grey Sound (looks only). Nothing burns or smokes down there:
 * chimneys and exhausts let out bubbles, wheels raise silt that hangs and settles, a fire is a stream of bubbles and dark,
 * ink-like smoke, and the greatest blast of all is a flash and a bubble that swells and falls in on itself, then spray and a
 * cloud of silt. (Shots and the other blasts: suitFx, js/ocean-robots-ui.js, which is asked first.) Under whole glass and in
 * the dry sea caves everything is as it is on land (seaDryAt).
 *
 * The rest of the game asks here first, only on this map: puffs of smoke (seaPuff, from addPuff), the effects of the game
 * (seaFx, from drawEffects), the smoke columns and creeping fires of a war (seaWar, from wfxNote), the dust of work and
 * wheels (seaDust, from harvPuff and drawDriveOverlays), missiles' trails. And the currents down both sides of the map.
 *
 * The bubbles, silt and ink are kept in SEA_FX.list, in tiles and game time, so they stop while the game is paused. Every
 * picture they are drawn with is made once in code (seaTex): these are small moving things, no art is loaded for them.
 */

const SEA_FX = {
  list: [], of: null, seen: new WeakSet(), wet: false,
  most: { saver: 90, auto: 260, high: 380, ultra: 520 },
  silt: '82,116,116', ink: '7,12,15', dust: '92,124,122',
  // (what each kind does over its life: b bubbles, going up and swaying; s silt, spreading out and settling; i ink, curling up)
};

/** Is it dry at (x, y): under whole glass, or on the floor of a sea cave? */
function seaDryAt(x, y) { const i = Math.floor(x), j = Math.floor(y); if (!inMap(i, j)) return false; const t = tIdx(i, j); return !!seaGlass(t) || seaCaveDry(t); }

/** One bit of what drifts: k its kind, at (x, y), thrown (vx, vy) tiles in all as it slows, `r` tiles across, for `life` seconds, `late` from now. */
function seaBit(k, x, y, r, life, a, vx = 0, vy = 0, late = 0) {
  const F = SEA_FX, L = F.list;
  if (F.of !== S) { F.of = S; L.length = 0; }
  L.push({ k, x, y, r, life, a, vx, vy, t0: S.time + late, sd: (Math.random() * 997) | 0 });
  const most = F.most[gfxStep()] || F.most.auto;
  if (L.length > most) L.splice(0, L.length - most);
}

/** Some of `n` of them on this graphics setting, at least one. */
function seaSome(n) { return Math.max(1, Math.round(n * Math.min(1.5, gfx().fx))); }

/* ------------------------------------------------------------------ the pictures */

/** A small cluster of bubbles, each a thin bright skin with a glint: a few looks of it. */
function seaBubbles(v) {
  return seaTex('bubbles' + v, 72, 72, (g, n) => {
    for (let q = 0; q < 7; q++) {
      const a = hash2(q, v, 6201) * 6.283, d = Math.sqrt(hash2(q, v, 6202)) * n * 0.38, r = n * (q ? 0.022 + 0.055 * hash2(q, v, 6203) ** 2 : 0.10), x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d;
      const s = g.createRadialGradient(x, y, r * 0.35, x, y, r); s.addColorStop(0, 'rgba(150,222,230,0.10)'); s.addColorStop(0.75, 'rgba(176,232,238,0.34)'); s.addColorStop(0.9, 'rgba(218,248,250,0.95)'); s.addColorStop(1, 'rgba(218,248,250,0)');
      g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(246,255,255,0.95)'; g.beginPath(); g.arc(x - r * 0.36, y - r * 0.4, r * 0.2, 0, 7); g.fill();
    }
  });
}
/** Fine white spray: many bubbles too small to tell apart. */
function seaSpray() {
  return seaTex('spray', 96, 96, (g, n) => {
    for (let q = 0; q < 190; q++) { const a = hash2(q, 1, 6211) * 6.283, d = hash2(q, 2, 6211) ** 0.8 * n * 0.46, r = 0.5 + 1.9 * hash2(q, 3, 6211) ** 3; g.fillStyle = `rgba(214,244,246,${(0.75 * (1 - d / (n * 0.5))).toFixed(3)})`; g.beginPath(); g.arc(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d, r, 0, 7); g.fill(); }
  });
}
/** A billow of `rgb`: a heap of lobes, torn at its edge, each lit a little from the upper left; `v` a look of it. Silt is thin, smoke thick with more to see in it. */
function seaBillow(rgb, v) {
  const silt = rgb === SEA_FX.silt, thick = silt ? 0.28 : 0.5;
  return seaTex('billow' + rgb + v, 96, 96, (g, n) => {
    const blob = (x, y, r, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.5, `rgba(${c},${a * 0.6})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    for (let k = 0; k < 34; k++) {
      const a = hash2(k, v, 6221) * 6.283, d = n * 0.31 * Math.sqrt(1 - k / 34) * (0.6 + 0.4 * hash2(k, v, 6222)), x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d * 0.88, r = n * (0.08 + 0.12 * hash2(k, v, 6223));
      g.globalCompositeOperation = 'source-over'; blob(x, y, r, rgb, thick);
      if (!silt) { g.globalCompositeOperation = 'source-atop'; blob(x - r * 0.3, y - r * 0.38, r * 0.62, '122,150,146', 0.34); }
    }
    g.globalCompositeOperation = 'source-atop'; const q = g.createLinearGradient(0, 0, n, n); q.addColorStop(0, silt ? 'rgba(190,226,220,0.16)' : 'rgba(120,150,150,0.06)'); q.addColorStop(0.5, 'rgba(120,160,160,0)'); q.addColorStop(1, 'rgba(0,8,12,0.34)'); g.fillStyle = q; g.fillRect(0, 0, n, n);
  });
}
/** The push of a blast through the water: a soft band, brightest near its outer edge. */
function seaRing1() {
  return seaTex('ring', 128, 128, (g, n) => { const q = g.createRadialGradient(n / 2, n / 2, n * 0.28, n / 2, n / 2, n / 2); q.addColorStop(0, 'rgba(170,236,232,0)'); q.addColorStop(0.72, 'rgba(180,240,236,0.45)'); q.addColorStop(0.86, 'rgba(214,252,248,0.6)'); q.addColorStop(1, 'rgba(190,240,236,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n); });
}

/** What a missile leaves behind it in the water, for fxPuff's smoke (drawTrail). */
function seaTrail() { return seaSpray(); }

/* ------------------------------------------------------------------ what lets them out */

/** A puff of smoke, steam or exhaust let out in the open water (addPuff): bubbles instead. False where it's dry. */
function seaPuff(x, y, size, steam, exhaust) {
  if (seaDryAt(x, y)) return false;
  if (exhaust) { if (Math.random() < 0.55) seaBit('b', x, y, 0.15, 1.1, 0.6); return true; }
  const n = Math.random() < 0.5 ? 1 : 2;
  for (let q = 0; q < n; q++) seaBit('b', x + (Math.random() - 0.5) * size * 0.35, y, size * (0.42 + 0.3 * Math.random()), (steam ? 2.2 : 2.7) * (0.8 + 0.4 * Math.random()), steam ? 0.8 : 0.9, 0, 0, q * 0.2);
  return true;
}

/** Each thing drawn: does it stand in the water? Kept in SEA_FX.wet, for what is drawn with it (seaDust, suitPuff). (The silt robots raise: suitAt, js/ocean-robots-ui.js.) */
function seaWake(e) { SEA_FX.wet = !!e && (e.ent === 'u' || e.ent === 'b') && !(e.ent === 'u' ? seaDryAt(e.x, e.y) : seaDryAt(e.x + 0.5, e.y + 0.5)); }

/** The colour of a puff of work's or wheels' dust, `rgb` on land: silt, where what is being drawn stands in the water. */
function seaDust(rgb) { return SEA_FX.wet ? SEA_FX.dust : rgb; }

/** The war's smoke columns, creeping fires, burning oil and shocks (wfxNote): none of it in open water, where seaFx draws what there is. */
function seaWar(W, f) { return SEA_WAR_KINDS.has(f.type) && !seaDryAt(f.x, f.y); }
const SEA_WAR_KINDS = new Set(['fire', 'boom', 'fuelblast', 'collapse', 'nuke']);

/**
 * Effect f of the game, `k` of its life gone, at (x, y) on screen: true if it was drawn here, as it looks in open water.
 * The first time one is seen it lets out its bubbles, silt and ink, which go on after it.
 */
function seaFx(ctx, f, x, y, z, k) {
  if (!SEA_FX_KINDS.has(f.type) || seaDryAt(f.x, f.y)) return false;
  const first = !SEA_FX.seen.has(f), r = f.r || 0.5, rnd = Math.random;
  if (first) SEA_FX.seen.add(f);
  switch (f.type) {
    case 'smoke':
      if (first) {
        const n = seaSome(f.life > 3 ? 7 : 2);
        for (let q = 0; q < n; q++) { const late = f.life > 3 ? (q / n) * f.life * 0.8 : q * 0.15; seaBit('i', f.x + (rnd() - 0.5) * r * 0.5, f.y, 0.3 + 0.7 * r, 2.4 + rnd(), f.dark ? 0.9 : 0.55, 0, 0, late); seaBit('b', f.x + (rnd() - 0.5) * r, f.y, 0.3, 2, 0.75, 0, 0, late); }
      }
      return true;
    case 'fire': seaFire(ctx, f, x, y, z, k); return true;
    case 'nuke': if (first) seaBurst(f.x, f.y, Math.min(5, r)); seaFlash(ctx, x, y, Math.min(6, r) * z, Math.min(1, k * 3)); return true;
    case 'collapse': if (first) { seaSilt(f.x, f.y + 0.3, 1 + 0.4 * (f.s || 1), 1.3); for (let q = seaSome(7); q--;) seaBit('b', f.x + (rnd() - 0.5) * (f.s || 1), f.y + (rnd() - 0.4) * (f.s || 1) * 0.6, 0.4 + 0.3 * rnd(), 2.4 + rnd(), 0.95, 0, 0, rnd() * 1.4); } return false; // (the building going down is drawn as ever)
  }
  return false;
}
const SEA_FX_KINDS = new Set(['smoke', 'fire', 'nuke', 'collapse']);

/** A cloud of silt thrown up at (x, y), `r` tiles across: low and wide, gone in a few seconds. */
function seaSilt(x, y, r, a) {
  const n = seaSome(4 + 3 * r);
  for (let q = 0; q < n; q++) { const an = (q / n) * 6.283 + Math.random(), d = r * (0.25 + 0.75 * Math.random()); seaBit('s', x + Math.cos(an) * r * 0.2, y + Math.sin(an) * r * 0.12, r * (0.55 + 0.45 * Math.random()), 3 + 2.6 * Math.random(), 0.62 * a, Math.cos(an) * d, Math.sin(an) * d * 0.55 - 0.1 * r); }
}
/** What a great blast of `r` tiles lets go: spray and bubbles going up, silt off the bottom, ink. */
function seaBurst(x, y, r) {
  const n = seaSome(4 + 4 * r), rnd = Math.random;
  seaSilt(x, y + 0.1 * r, r * 0.95, 1);
  for (let q = 0; q < n; q++) { const an = rnd() * 6.283, d = r * (0.3 + 0.7 * rnd()); seaBit('b', x, y - 0.1 * r, 0.26 + 0.26 * r * rnd(), 1.5 + 1.6 * rnd(), 1, Math.cos(an) * d, Math.sin(an) * d * 0.7, 0.05 + 0.1 * rnd()); }
  for (let q = seaSome(1 + r); q--;) seaBit('w', x + (rnd() - 0.5) * r * 0.5, y - 0.15 * r, 0.9 * r, 1.1 + 0.6 * rnd(), 0.85, (rnd() - 0.5) * r * 0.5, -0.3 * r, 0.08 + 0.12 * rnd());
  seaInk(x, y, r, true);
}
/** The ink a blast leaves hanging, where it was big or something burned (`ink`). */
function seaInk(x, y, r, ink) {
  const rnd = Math.random;
  if (ink || r > 0.75) for (let q = seaSome(2 + (ink ? 4 : 1) * r); q--;) seaBit('i', x + (rnd() - 0.5) * r * 0.7, y - 0.1 * r, 0.5 + 0.5 * r, 2.6 + 1.8 * rnd(), ink ? 0.9 : 0.6, 0, 0, 0.25 + 0.7 * rnd());
}
/** The blast itself: white light, and the hot gas as one great bubble that swells, wobbles and falls in. `r` in pixels. */
function seaFlash(ctx, x, y, r, k) {
  if (k < 0.3) { const a = 1 - k / 0.3; fxGround(ctx, x, y, r * 3, '#a8f0e4', a); fxGlow(ctx, x, y - r * 0.1, r * 1.5, '#ffe9c4', 0.95 * a); }
  if (k < 0.55) { // (the push of it through the water)
    const q = k / 0.55, w = r * (0.6 + 2.0 * Math.sqrt(q)); ctx.globalAlpha = 0.5 * (1 - q) ** 1.5; ctx.drawImage(seaRing1(), x - w, y - w * 0.66, w * 2, w * 1.32);
  }
  if (k < 0.5) {
    const q = k / 0.5, w = r * 1.05 * Math.sin(Math.PI * Math.min(1, 0.16 + q * 0.84)) ** 0.7, h = w * (0.86 + 0.08 * Math.sin(q * 14)), cy = y - r * (0.1 + 0.35 * q);
    if (w > 1.5) {
      ctx.save(); ctx.translate(x, cy); ctx.scale(1, h / w); ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(-w * 0.2, -w * 0.25, 0, 0, 0, w);
      g.addColorStop(0, `rgba(255,246,220,${(0.95 * (1 - q)).toFixed(3)})`); g.addColorStop(0.45, `rgba(255,206,140,${(0.55 * (1 - q) ** 2).toFixed(3)})`); g.addColorStop(0.8, `rgba(170,232,232,${(0.34 * (1 - 0.4 * q)).toFixed(3)})`); g.addColorStop(0.95, `rgba(228,252,250,${(0.9 * (1 - 0.6 * q)).toFixed(3)})`); g.addColorStop(1, 'rgba(228,252,250,0)');
      ctx.fillStyle = g; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.2832, e = w * (1 + 0.05 * Math.sin(a * 5 + q * 9) + 0.035 * Math.sin(a * 9 - q * 13)); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * e, Math.sin(a) * e); } ctx.fill();
      ctx.globalAlpha = 0.35 + 0.6 * q; ctx.drawImage(seaSpray(), -w * 1.15, -w * 1.15, w * 2.3, w * 2.3); // (torn into spray from its skin inward)
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/** A fire in the water: no flame, but bubbles boiling off it, ink-dark smoke curling up, and what is hot in it glowing dull for a while. */
function seaFire(ctx, f, x, y, z, k) {
  const T = S.time, r = f.r || 0.4, sd = (f.seed || 0) * 13 + 7, on = Math.min(1, k * 12, (1 - k) * 4), n = seaSome(6 + 8 * r), w = Math.max(0.3, 1.15 * r);
  suitPool(ctx, x, y, z * w * 2.2, '#ff8a4a', 0.5 * on * (1 - 0.6 * k));
  fxGlow(ctx, x, y, z * w * 0.8, '#ff6a2a', on * (1 - k) * (0.30 + 0.14 * Math.sin(T * 5 + sd) * Math.sin(T * 2.3)));
  for (let i = 0; i < n; i++) {
    const p = (T * 0.21 + i / n + sd * 0.013) % 1, s = z * w * (1.1 + 3.4 * p), px = x + z * w * (0.5 * (hash2(sd, i, 6231) - 0.5) + 0.5 * Math.sin(p * 6 - T * 0.5 + i * 2 + sd) * p), py = y - z * (0.1 + (1.0 + 2.3 * w) * p ** 0.9);
    ctx.globalAlpha = 0.95 * on * Math.min(1, p * 8) * (1 - p) ** 1.1; ctx.drawImage(seaBillow(SEA_FX.ink, i % 3), px - s / 2, py - s / 2, s, s);
  }
  for (let i = 0; i < n + 2; i++) {
    const p = (T * 0.46 + i / (n + 2) + sd * 0.031) % 1, s = z * (0.30 + 0.42 * w) * (0.7 + 0.6 * p), px = x + z * (w * 0.9 * (hash2(sd, i, 6232) - 0.5) + 0.07 * Math.sin(p * 11 + i)), py = y - z * (1.2 + 2.2 * w) * p;
    ctx.globalAlpha = on * Math.min(1, p * 9) * (1 - p) ** 0.8; ctx.drawImage(seaBubbles(i % 4), px - s / 2, py - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ drawn over the robots */

/** Everything drifting, in view (drawSmoke). */
function drawSeaBits(ctx, ox, oy, z, inView) {
  const F = SEA_FX, L = F.list, now = S.time;
  if (F.of !== S || !L.length) return;
  let keep = 0; ctx.save();
  for (const p of L) {
    const age = now - p.t0;
    if (age >= p.life || age < -60) continue;
    L[keep++] = p;
    if (age < 0 || !inView(Math.floor(p.x), Math.floor(p.y), 4)) continue;
    const k = age / p.life, out = 1 - (1 - k) ** 3, v = p.sd & 3; // (thrown out fast, then slowed by the water)
    let x = p.x + p.vx * out, y = p.y + p.vy * out, s, a, img;
    if (p.k === 'b') { const e = 1 - (1 - Math.min(1, age * 3)) ** 2; y -= 1.05 * age * (0.75 + 0.05 * v) * e; x += 0.09 * Math.sin(age * 3.1 + p.sd) * e; s = p.r * (0.85 + 0.75 * k); a = p.a * Math.min(1, age * 8) * (1 - k) ** 0.7; img = seaBubbles(v); }
    else if (p.k === 'w') { y -= 0.8 * age; s = p.r * (0.6 + 1.1 * out); a = p.a * Math.min(1, age * 10) * (1 - k) ** 1.2; img = seaSpray(); }
    else if (p.k === 'i') { y -= 0.62 * age; x += 0.14 * Math.sin(age * 0.9 + p.sd) * k + 0.05 * age; s = p.r * (0.7 + 1.9 * Math.sqrt(k)); a = p.a * Math.min(1, age * 3) * (1 - k) ** 1.2; img = seaBillow(F.ink, v % 3); }
    else { y += 0.10 * k * k - 0.12 * Math.sin(Math.PI * Math.min(1, k * 1.3)) * p.r; x += 0.04 * age; s = p.r * (0.7 + 1.5 * out); a = p.a * Math.min(1, age * 5) * (1 - k) ** 1.1; img = seaBillow(F.silt, v % 3); }
    if (a < 0.015) continue;
    s *= z; ctx.globalAlpha = Math.min(1, a);
    if (p.k === 'b' && s > 14) { // (two halves of it, swaying apart)
      ctx.drawImage(img, ox + x * z - s / 2, oy + y * z - s / 2, s, s); const w = 0.07 * Math.sin(age * 2.3 + p.sd * 1.7), q = s * 0.7; ctx.drawImage(seaBubbles((v + 1) & 3), ox + (x + w) * z - q / 2, oy + (y + 0.16) * z - q / 2, q, q);
    } else ctx.drawImage(img, ox + x * z - s / 2, oy + y * z - s / 2, s, s);
  }
  L.length = keep;
  ctx.restore();
}

/* ------------------------------------------------------------------ the currents */

/** A long wisp of silt in moving water, its head up: soft, with threads in it. */
function seaWisp(v) {
  return seaTex('wisp' + v, 48, 192, (g, w, h) => {
    for (let q = 0; q < 5; q++) {
      const x0 = w * (0.5 + 0.34 * (hash2(q, v, 6251) - 0.5)), wide = 2.2 + 5 * hash2(q, v, 6252), from = h * (0.04 + 0.2 * hash2(q, v, 6253)), n = 60;
      for (let i = 0; i < n; i++) { const p = i / n, y = from + p * (h * 0.96 - from), x = x0 + Math.sin(p * 4 + v * 2 + q) * w * 0.08 * p + (q - 2) * p * 2.2, r = wide * (0.55 + 0.9 * p), a = 0.16 * Math.min(1, p * 9) * (1 - p) ** 1.5; if (a < 0.004) continue; const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(172,214,210,${a})`); s.addColorStop(1, 'rgba(172,214,210,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    }
  });
}
/** The grain of the running water: long soft streaks along it, seamless both ways. */
function seaRun() {
  return seaTex('run', 128, 256, (g, w, h) => {
    const im = g.createImageData(w, h), d = im.data, N = (x, y, fx, fy, s) => { const a = (x / w) * fx, b = (y / h) * fy, i = Math.floor(a), j = Math.floor(b), u = smoothstep01(a - i), v = smoothstep01(b - j), H = (p, q) => hash2(((p % fx) + fx) % fx, ((q % fy) + fy) % fy, s); return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = (x + 5 * Math.sin((y / h) * 6.283) + 3 * Math.sin((y / h) * 12.566 + 1) + w) % w, n = 0.5 * N(X, y, 13, 4, 6261) + 0.32 * N(X, y, 29, 6, 6262) + 0.18 * N(X, y, 7, 3, 6263), o = (y * w + x) * 4; d[o] = 150; d[o + 1] = 206; d[o + 2] = 206; d[o + 3] = 255 * clamp((n - 0.5) * 3.2, 0, 1); }
    g.putImageData(im, 0, 0);
  });
}

/** One layer of the currents' grain, faded out toward the still water: `w` tiles across, `long` tiles down, joined up top to bottom. */
function seaRunStrip(k, dir, w, long) {
  return seaTex('run' + k + dir, Math.round(w * 26), Math.round(long * 26), (g, W, H) => {
    const wide = [2.6, 1.7][k], p = g.createPattern(seaRun(), 'repeat'); p.setTransform(new DOMMatrix([(wide * 26) / 128, 0, 0, H / 256, k * 10, 0]));
    g.fillStyle = p; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-in';
    const f = g.createLinearGradient(0, 0, W, 0); for (const [at, al] of [[0, 0.5], [0.35, 1], [0.66, 0.85], [1, 0]]) f.addColorStop(dir > 0 ? 1 - at : at, `rgba(0,0,0,${al})`);
    g.fillStyle = f; g.fillRect(0, 0, W, H);
  });
}
/** A speck of what drifts, blurred by its own speed. */
function seaSpeck() {
  return seaTex('speck', 16, 32, (g) => { g.scale(1, 2); const q = g.createRadialGradient(8, 8, 0, 8, 8, 8); q.addColorStop(0, 'rgba(206,232,226,1)'); q.addColorStop(0.35, 'rgba(186,220,214,0.6)'); q.addColorStop(1, 'rgba(170,210,206,0)'); g.fillStyle = q; g.fillRect(0, 0, 16, 16); });
}
/**
 * The currents down both sides of the map, up the left edge and down the right (OCEAN.current): the grain of the water
 * running, wisps of silt with their tails behind them, and small stuff carried along: specks, a few bubbles, torn-off bits
 * of kelp turning over. `over`: the little of it that goes over the robots.
 */
function drawSeaCurrents(ctx, ox, oy, z, v0, v1, over) {
  if (!S.ocean || z < 7) return;
  const C = OCEAN.current, W = C.w, T = R.time || 0, slow = natStill() ? 0.25 : 1, run = T * C.run * slow, y0 = Math.max(0, v0.y - 1), y1 = Math.min(S.H, v1.y + 1), saver = gfxStep() === 'saver';
  const far = clamp(0.5 + (z - 10) / 60, 0.55, 1); // (quieter seen from far off, where it all runs together)
  if (y1 <= y0) return;
  ctx.save();
  for (const [a, dir] of [[0, -1], [S.W - W, 1]]) {
    if (a + W + 0.8 < v0.x || a - 0.8 > v1.x) continue;
    if (!over && !saver) { // the grain, two layers of it at two speeds
      const X0 = a - (dir > 0 ? 0.8 : 0), w = W + 0.8;
      ctx.globalCompositeOperation = 'lighter';
      for (const [k, long, v, al] of [[0, 7, 1, 0.15], [1, 5, 1.35, 0.1]]) {
        const pic = seaRunStrip(k, dir, w, long), p = ctx.createPattern(pic, 'repeat'), top = (((dir * run * v) % long) + long) % long;
        p.setTransform(new DOMMatrix([(w * z) / pic.width, 0, 0, (long * z) / pic.height, ox + X0 * z, oy + top * z]));
        ctx.globalAlpha = al * far; ctx.fillStyle = p; ctx.fillRect(ox + X0 * z + (dir > 0 ? 0.08 * z : 0), oy + y0 * z, (w - 0.08) * z, (y1 - y0) * z); // (not quite to its edge, where it starts over)
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the wisps: one lane each, spaced out unevenly along it, so none ever jumps
    const lane = (n, gap, salt, v, draw) => { for (let q = 0; q < n; q++) { const sp = v * (0.85 + 0.3 * hash2(q, a, salt)), at = dir * run * sp; for (let m = Math.floor((y0 - at) / gap) - 1; m * gap + at < y1 + gap; m++) { const h = hash2(m, q + a * 7, salt + 1), y = m * gap + at + h * gap * 0.8; if (y < -0.5 || y > S.H + 0.5) continue; const f = Math.min(1, (y + 0.5) * 0.7, (S.H + 0.5 - y) * 0.7); draw(q, m, h, y, clamp(f, 0, 1)); } } };
    const n = saver || z < 18 ? 3 : 5; // (how many lanes of wisps: fewer from far off)
    if (!over) lane(n, 3.4, 4401, 1.06, (q, m, h, y, f) => {
      const x = a + (W * (q + 0.5)) / n + 0.18 * Math.sin(y * 0.8 + q * 2), l = 1.5 + 1.7 * hash2(m, q, 4403), w = 0.42 + 0.34 * h, inner = dir > 0 ? x - a : a + W - x;
      ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.rotate(-dir * 0.144 * Math.cos(y * 0.8 + q * 2) + (dir > 0 ? Math.PI : 0)); ctx.globalAlpha = 0.62 * far * f * clamp(inner * 1.6, 0.25, 1); ctx.drawImage(seaWisp((m + q) & 3), -w * z / 2, 0, w * z, l * z); ctx.restore();
    });
    // small stuff
    if (z >= 14) lane(over ? (z < 30 ? 2 : 3) : z < 30 ? 4 : 7, over ? 5.2 : 2.6, over ? 4431 : 4411, over ? 1.25 : 1.1, (q, m, h, y, f) => {
      const x = a + W * hash2(m, q, 4412) + 0.12 * Math.sin(T * 1.1 + m + q), s = z * (0.018 + 0.022 * h), X = ox + x * z, Y = oy + y * z, kind = hash2(m, q, 4413);
      if (kind < 0.13) { // a torn-off bit of kelp, turning over
        const r = z * (0.10 + 0.08 * h), t = T * (0.7 + h) * slow + m; ctx.save(); ctx.translate(X, Y); ctx.rotate(t); ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8))); ctx.globalAlpha = 0.85 * f; { const q = ctx.createLinearGradient(0, -r * 0.4, 0, r * 0.3); q.addColorStop(0, h > 0.5 ? '#3a7a66' : '#5c7a48'); q.addColorStop(1, h > 0.5 ? '#123a34' : '#26381f'); ctx.fillStyle = q; } ctx.beginPath(); ctx.moveTo(-r, 0); ctx.quadraticCurveTo(-r * 0.1, -r * 0.42, r, 0); ctx.quadraticCurveTo(-r * 0.1, r * 0.3, -r, 0); ctx.fill(); ctx.strokeStyle = 'rgba(170,220,180,0.4)'; ctx.lineWidth = Math.max(0.5, r * 0.07); ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r * 0.9, 0); ctx.stroke(); ctx.restore();
      } else if (kind < 0.2) { const r = z * (0.12 + 0.1 * h); ctx.globalAlpha = 0.6 * f; ctx.drawImage(seaBubbles(m & 3), X - r, Y - r, r * 2, r * 2); }
      else { // a speck, drawn out the way it runs
        const w = s * (0.8 + 0.6 * h); ctx.globalAlpha = (0.12 + 0.34 * kind * kind) * f; ctx.drawImage(seaSpeck(), X - w, Y - w * (2 + 2.4 * h), w * 2, w * (4 + 4.8 * h));
      }
    });
  }
  ctx.restore();
}

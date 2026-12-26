'use strict';
/*
 * Terrafall: The Dam's look and its panel (SHAPE_PRESETS dam). The map is laid by damShape (world.js) and runs in sim.js
 * (damTick, damRun, damBreak, damFlood); this file only draws it and opens the dam's panel. Everything here reads the
 * game (S.dam, the clock) and never changes it.
 *
 *   damGround   on the ground, under robots and buildings, graded with it at dusk and night: the water in the basin at each dam's
 *               foot (damPool), the region's own; once it has burst, the flood (thick with the region's silt, spreading from the
 *               breach, a foaming front, scum along its edge, then wet silt and puddles as it goes down) and the lakebed's mud as
 *               the lake drains, both in one small canvas for each dam (damSoak: 16 px a tile, worked out again only where they
 *               have changed), and soft short streaks of current running downhill. Where the lakes are lava, lava under a dark crust
 *   damLow      what lies low round the wall, under whatever walks there: its picture whole for its way (art lm-dam-s, -n, -e, -w,
 *               -ne, -nw, and -burst once it has gone; renderer/blend/made.py makes them), the basin's rim (lm-dam-pool-*), the foam
 *               where its water lands
 *   damItems    the wall once more among the buildings and robots, sorted by its foot (damDraw), with the water down its
 *               spillway, cracks that spread as it weakens and wet stains under them below half, chips flying while it's hit (a
 *               Missile's blast on it: damBlast's fx), the lake pouring through the breach; a strength bar while it's hurt; your
 *               Demolish or Shore up order as a dashed outline. Until its picture is in, the wall is drawn from its corners as
 *               it was before
 *   DAM_LAND    what each region makes of it: its silt, mud and lake, the stone and the moss, snow, ash or sand on the wall
 *
 * With less motion asked for, nothing here moves (damClock).
 */

const DAM_H = 0.8; // (the wall's height over its ground, tiles)
const _dd = { cracks: new Map(), soak: new Map(), geo: new WeakMap(), kept: new Map(), dressed: new WeakMap() };
/** Something made once under `key` and kept, the oldest let go once there are many. */
function damKeep(key, make) { let v = _dd.kept.get(key); if (!v) { if (_dd.kept.size > 90) _dd.kept.delete(_dd.kept.keys().next().value); _dd.kept.set(key, v = make()); } return v; }
/** The graphics chip was reset (gpuReset): every picture kept here is made again. */
function damForget() { _dd.soak.clear(); _dd.kept.clear(); _dd.dressed = new WeakMap(); }
function damCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }

/*
 * What each region makes of it: silt (its flood), mud (what the flood leaves), water (its lake's), stone (its crags', for the
 * rock that has come down on the wall's ends), moss (how much of the green on the old concrete lives there), lies ([colour,
 * how thick]: the snow, ash, sand or dust on whatever is flat). Where the lakes are lava (hot), lava is what the dam holds.
 */
const DAM_LAND = {
  jungle: { silt: [94, 78, 50], mud: [57, 47, 31], water: [50, 96, 90], stone: [74, 78, 68] },
  forest: { silt: [94, 80, 54], mud: [57, 48, 33], water: [46, 92, 100], stone: [84, 82, 74] },
  autumn: { silt: [98, 78, 52], mud: [62, 48, 32], water: [50, 92, 110], stone: [93, 82, 67] },
  swamp: { silt: [66, 62, 40], mud: [42, 38, 25], water: [52, 60, 54], stone: [68, 70, 54] },
  tropical: { silt: [138, 122, 88], mud: [96, 82, 58], water: [36, 150, 168], stone: [146, 138, 118], moss: 0.8 },
  springs: { silt: [142, 124, 90], mud: [104, 88, 62], water: [52, 160, 156], stone: [126, 106, 78], moss: 0.6, lies: [[186, 170, 136], 0.3] },
  desert: { silt: [138, 104, 66], mud: [98, 68, 42], water: [44, 118, 132], stone: [104, 70, 46], moss: 0.1, lies: [[176, 128, 84], 0.55] },
  savanna: { silt: [110, 90, 64], mud: [88, 68, 42], water: [58, 86, 88], stone: [112, 82, 54], moss: 0.35, lies: [[160, 128, 80], 0.4] },
  polar: { silt: [122, 140, 154], mud: [104, 114, 124], water: [32, 70, 98], stone: [118, 126, 134], moss: 0, lies: [[222, 230, 238], 0.95] },
  lunar: { silt: [112, 114, 118], mud: [76, 78, 82], water: [104, 128, 148], stone: [72, 73, 76], moss: 0, lies: [[150, 153, 158], 0.5] },
  alien: { silt: [92, 62, 98], mud: [58, 42, 68], water: [124, 54, 118], stone: [70, 60, 86], moss: [104, 58, 118] },
  hollow: { silt: [58, 54, 74], mud: [40, 36, 50], water: [28, 30, 58], stone: [50, 45, 62], moss: 0.3 },
  volcanic: { hot: true, silt: [44, 37, 34], mud: [38, 34, 32], stone: [52, 48, 46], moss: 0, lies: [[62, 58, 56], 0.75] },
};
/** The region dam d stands in. */
function damLand(d) { const b = biomeAt(d.tiles[0]); return DAM_LAND[b] ? b : 'jungle'; }
const damHex = (c, k = 1, up = 0) => '#' + c.map((v) => Math.round(clamp(v * k + (255 - v * k) * up, 0, 255)).toString(16).padStart(2, '0')).join('');

/** Soft noise w x h, 0 to 1, that runs on over every edge: nx by ny swells across it, `oct` finer ones in each. */
function damWeave(w, h, nx, ny, oct, salt) {
  const A = new Float32Array(w * h);
  let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, nx *= 2, ny *= 2, amp *= 0.5) {
    const L = new Float32Array(nx * ny);
    for (let j = 0, p = 0; j < ny; j++) for (let i = 0; i < nx; i++) L[p++] = hash2(i, j, salt + o);
    sum += amp;
    for (let y = 0, p = 0; y < h; y++) {
      const fy = y / h * ny, j = fy | 0, gy = smoothstep01(fy - j), a = j * nx, b = ((j + 1) % ny) * nx;
      for (let x = 0; x < w; x++, p++) { const fx = x / w * nx, i = fx | 0, gx = smoothstep01(fx - i), k = (i + 1) % nx; A[p] += amp * ((L[a + i] * (1 - gx) + L[a + k] * gx) * (1 - gy) + (L[b + i] * (1 - gx) + L[b + k] * gx) * gy); }
    }
  }
  for (let p = 0; p < A.length; p++) A[p] /= sum;
  return A;
}
const damRamp = (a, b, v) => smoothstep01(clamp((v - a) / (b - a), 0, 1));
/** A see-through picture, only its thickness (0 to 1) at each spot: at(x, y, p). */
function damVeil(w, h, at) {
  const cv = damCanvas(w, h), c = cv.getContext('2d'), im = c.createImageData(cv.width, cv.height), D = im.data;
  for (let y = 0, p = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++, p++) { D[p * 4] = D[p * 4 + 1] = D[p * 4 + 2] = 255; D[p * 4 + 3] = 255 * clamp(at(x, y, p), 0, 1); }
  c.putImageData(im, 0, 0);
  return cv;
}
/*
 * What moving water is made of, each made once: strand (long threads of it, for water that falls or runs), lace (foam torn
 * into a net), dash (one short tapered streak), mist (a soft uneven puff). All run on over their edges but the last two.
 */
const DAM_VEILS = {
  strand: () => { const a = damWeave(128, 256, 11, 2, 4, 911), b = damWeave(128, 256, 34, 5, 2, 921); return damVeil(128, 256, (x, y, p) => damRamp(0.47, 0.74, a[p] * 0.68 + b[p] * 0.32)); },
  lace: () => { const a = damWeave(160, 160, 7, 7, 3, 931), b = damWeave(160, 160, 4, 4, 3, 941); return damVeil(160, 160, (x, y, p) => (1 - damRamp(0.015, 0.075, Math.abs(a[p] - 0.5))) * damRamp(0.34, 0.56, b[p]) + 0.8 * damRamp(0.66, 0.80, a[p])); },
  dash: () => { const a = damWeave(96, 24, 8, 4, 3, 951), b = damWeave(96, 24, 20, 9, 2, 953); return damVeil(96, 24, (x, y, p) => { const u = (x + 0.5) / 96, v = Math.abs((y + 0.5) / 24 * 2 - 1); return damRamp(0.20, 0.85, (1 - v * v * 1.3) * Math.sin(Math.PI * Math.pow(u, 0.75)) * (0.2 + 0.9 * a[p] + 0.8 * (b[p] - 0.5)) + 0.6 * (b[p] - 0.5) - 0.02) * damRamp(1, 0.6, v); }); },
  mist: () => { const a = damWeave(64, 64, 4, 4, 3, 961); return damVeil(64, 64, (x, y, p) => { const r = Math.hypot((x + 0.5) / 32 - 1, (y + 0.5) / 32 - 1); return Math.max(0, 1 - r) ** 1.4 * (0.35 + 1.3 * a[p]); }); },
};
/** One of those in a colour (made once for each colour it is asked for in: the light turns it slowly). */
function damTint(name, css) {
  return damKeep(name + css, () => { const v = damKeep(name, DAM_VEILS[name] || (() => null)), cv = damCanvas(v.width, v.height), c = cv.getContext('2d'); c.drawImage(v, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = css; c.fillRect(0, 0, cv.width, cv.height); return cv; });
}
/** Picture T laid over canvas context c (w x h) again and again, tw x th each, moved on by (dx, dy). */
function damLay(c, w, h, T, tw, th, dx, dy) {
  dx = ((dx % tw) + tw) % tw - tw; dy = ((dy % th) + th) % th - th;
  for (let y = dy; y < h; y += th) for (let x = dx; x < w; x += tw) c.drawImage(T, x, y, tw, th);
}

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
    if (d.broke < 0) { damPool(ctx, d, ox, oy, z, v0, v1); return; }
    const q = damSoak(d, k);
    if (q.x > v1.x + 1 || q.y > v1.y + 1 || q.x + q.w < v0.x - 1 || q.y + q.h < v0.y - 1) return;
    ctx.drawImage(q.cv, ox + q.x * z, oy + q.y * z, q.w * z, q.h * z);
    // the current: short foam streaks running downhill, away from the dam's foot, thickest near the breach and the front
    const el = S.time - d.broke, front = el * DAM.speed, land = DAM_LAND[damLand(d)];
    if (land.hot || z < 14 || (el > DAM.stay + DAM.recede && !damIndex().chan[k].size)) return;
    const c = damMid(d), [fx, fy] = damFace(d), mx = c.x + fx * 0.6, my = c.y + fy * 0.6, chan = damIndex().chan[k], T = damTint('dash', damHex(land.silt, 1, 0.42)), ga = ctx.globalAlpha;
    for (let n = 0; n < d.flood.length; n++) {
      const a = d.fd[n] / 100;
      if (a > front - 0.4) break;
      const t = d.flood[n], i = t % W, j = (t / W) | 0;
      if (i < v0.x - 1 || i > v1.x + 1 || j < v0.y - 1 || j > v1.y + 1 || S.terrain[t] !== T_WATER || hash2(i, j, 7110) > 0.62 - 0.02 * a) continue;
      const river = chan.has(t), old = (el - a / DAM.speed) > 9 && !river, ux = i + 0.5 - mx, uy = j + 0.5 - my, ph = (rt * (old ? 0.16 : 0.6) + hash2(i, j, 7111)) % 1, l = 0.45 + 0.6 * hash2(i, j, 7114);
      ctx.save(); ctx.translate(ox + (i + 0.2 + 0.6 * hash2(j, i, 7112)) * z, oy + (j + 0.2 + 0.6 * hash2(i, j, 7115)) * z); ctx.rotate(Math.atan2(uy, ux) + (hash2(i, j, 7113) - 0.5) * 0.35);
      ctx.globalAlpha = ga * Math.sin(Math.PI * ph) * (old ? 0.20 : 0.36); ctx.drawImage(T, (ph - 0.5 - l / 2) * z, -0.07 * z, l * z, (0.12 + 0.12 * hash2(j, i, 7116)) * z); ctx.restore();
    }
    ctx.globalAlpha = ga;
  });
  ctx.restore();
}

/** The clock of what moves here: held still when the device asks for less motion. */
function damClock() { return typeof R === 'undefined' || (typeof natStill === 'function' && natStill()) ? 0 : R.time || 0; }

/**
 * What the water of burst dam d has done to the ground so far, as one small picture (DAM_SOAK pixels a tile, stretched over
 * the land each frame): the flood, thick with silt and drawn out along its flow, its foaming front, the scum along its edge;
 * the wet silt it leaves; the lake's bed, dark mud with puddles, drying. Where the lakes are lava, a flow under a dark crust that
 * cracks and glows, and the cold crust after it. It changes a tile at a time: only what has changed is worked out again.
 * { cv, x, y, w, h } in tiles.
 */
const DAM_SOAK = 16;
function damSoak(d, k) {
  const el = S.time - d.broke, W = S.W, last = d.fd.length ? d.fd[d.fd.length - 1] / 100 : 0, arrive = last / DAM.speed + 1.5, front = el * DAM.speed, land = DAM_LAND[damLand(d)], hot = !!land.hot, Q = DAM_SOAK;
  let q = _dd.soak.get(k);
  if (!q || q.of !== d) {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const l of [d.lake, d.flood]) for (const t of l) { const i = t % W, j = (t / W) | 0; x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); }
    const w = x1 - x0 + 3, h = y1 - y0 + 3, cv = damCanvas(w * Q, h * Q), c = damMid(d), run = damWeave(256, 256, 40, 11, 3, 71), st = new Float32Array(cv.width * cv.height), big = damWeave(256, 256, 12, 12, 4, 73);
    // (its threads fan out from the breach, wandering)
    for (let y = 0, p = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++, p++) { const dx = x / Q + x0 - 1 - c.x, dy = y / Q + y0 - 1 - c.y, r = Math.hypot(dx, dy), b = big[((y & 255) << 8) | (x & 255)] - 0.5; st[p] = run[((r * 14 + b * 30) & 255) * 256 + ((Math.atan2(dy, dx) * 163 + 1024 + b * 170 / Math.max(3, r)) & 255)]; }
    q = { of: d, x: x0 - 1, y: y0 - 1, w, h, cv, st, big, fine: damWeave(256, 256, 38, 38, 3, 75), skin: hot ? damWeave(256, 256, 20, 20, 2, 77) : null, sig: new Int32Array(w * h), key: '', im: null };
    _dd.soak.set(k, q);
  }
  const key = el < arrive ? 'a' + Math.floor(el * 12) : el < arrive + 12 ? 'b' + Math.floor(el * 2) : 'c' + (el < Math.max(DAM.stay + DAM.recede, DAM.drain[1]) + 62 ? Math.floor(el) : 'end');
  if (q.key === key) return q;
  q.key = key;
  const w = q.w, h = q.h, wat = new Float32Array(w * h), tone = new Float32Array(w * h), foam = new Float32Array(w * h), mud = new Float32Array(w * h), pud = new Float32Array(w * h);
  const at = (t) => ((t / W) | 0) * w - q.y * w + (t % W) - q.x, chan = damIndex().chan[k], span = DAM.drain[1] - DAM.drain[0];
  for (let i = 0; i < d.lake.length; i++) {
    const t = d.lake[i], age = el - DAM.drain[0] - ((i + 1) / d.lake.length) * span;
    if (age < 0 || S.terrain[t] === T_WATER) continue;
    mud[at(t)] = Math.max(0.20, 0.80 - age / 60); pud[at(t)] = clamp(1 - age / 30, 0, 1);
  }
  for (let i = 0; i < d.flood.length; i++) {
    const a = d.fd[i] / 100, t = d.flood[i], p = at(t);
    if (a > front + 1) break;
    const river = chan.has(t), down = DAM.stay + (1 - a / (last || 1)) * DAM.recede;
    if (!river && el > down && S.terrain[t] !== T_WATER) { mud[p] = Math.max(0, (hot ? 0.9 : 0.62) * (1 - (el - down) / 45)); pud[p] = clamp(0.8 - (el - down) / 20, 0, 1); continue; }
    wat[p] = clamp(front + 1 - a, 0, 1);
    tone[p] = hot ? 0.16 + 0.84 * clamp(1 - (el - a / DAM.speed) / 26, 0, 1) : river && el > DAM.stay ? 0.92 - 0.56 * clamp((el - DAM.stay) / DAM.recede, 0, 1) : 1; // (hot: how much of it still glows; else how thick it is)
    foam[p] = el < arrive ? clamp(1 - (front - a) / 2.4, 0, 1) : 0;
  }
  const c = q.cv.getContext('2d'), PW = q.cv.width, im = q.im || (q.im = c.createImageData(PW, q.cv.height)), D = im.data, { st, big, fine, skin, sig } = q, [sr, sg, sb] = land.silt, [mr, mg, mb] = land.mud, half = Q / 2;
  let any = false;
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const u = j * w + i;
    let now = 0;
    for (const v of [u, u + 1, u + w, u + w + 1]) if (wat[v] || mud[v]) for (const A of [wat, tone, foam, mud, pud]) now = Math.imul(now ^ ((A[v] * 24 + 0.5) | 0) + 7, 16777619);
    if (sig[u] === now) continue;
    sig[u] = now; any = true;
    for (let yy = 0; yy < Q; yy++) for (let xx = 0, y = j * Q + half + yy, x = i * Q + half, p = y * PW + x; xx < Q; xx++, x++, p++) {
      const gx = (xx + 0.5) / Q, gy = (yy + 0.5) / Q, A = (1 - gx) * (1 - gy), B = gx * (1 - gy), C = (1 - gx) * gy, E = gx * gy, o = p * 4, mix = (F) => F[u] * A + F[u + 1] * B + F[u + w] * C + F[u + w + 1] * E;
      const wa = mix(wat), mu = mix(mud);
      if (wa < 0.02 && mu < 0.02) { D[o + 3] = 0; continue; }
      const f = ((y & 255) << 8) | (x & 255), n = big[f] - 0.5, n2 = fine[f], n3 = st[p], n4 = fine[(((y * 2 + 90) & 255) << 8) | ((x * 2 + 40) & 255)];
      let e = damRamp(0.20, 0.33, wa + n * 0.8 + (n2 - 0.5) * 0.36), r, g, b, al;
      // the bed: dark mud, cracked as it dries, a gleam of standing water in its hollows
      const me = damRamp(0.10, 0.26, mu + n * 0.7 + (n2 - 0.5) * 0.3) * Math.min(1, mu * 1.15), pu = mix(pud), wetp = damRamp(0.50, 0.56, (n + 0.5) * 0.7 + n2 * 0.3) * damRamp(0.1, 0.6, pu) * 0.85;
      const s1 = 0.74 + 0.5 * n2 + 0.3 * (n4 - 0.5);
      r = mr * s1; g = mg * s1; b = mb * s1; al = me;
      if (hot) { const c1 = (1 - damRamp(0, 0.06, Math.abs(skin[f] - 0.5))) * pu * 0.8; r += (224 - r) * c1; g += (30 + 66 * c1 - g) * c1; b += (12 - b) * c1; }
      else { r += (sr * 0.72 + 26 - r) * wetp; g += (sg * 0.72 + 38 - g) * wetp; b += (sb * 0.72 + 44 - b) * wetp; }
      if (e > 0) {
        const to = mix(tone), fo = mix(foam), net = 1 - damRamp(0.0, 0.10, Math.abs(n2 * 0.72 + (n + 0.5) * 0.28 - 0.5));
        let wr, wg, wb;
        if (hot) { // (black skin over it, split where it moves, open and bright where it is young)
          const open = damRamp(0.66 - 0.36 * to, 0.90 - 0.34 * to, n3 * 0.55 + (n + 0.5) * 0.45) * to, split = (1 - damRamp(0, (0.030 + 0.040 * to) * (0.55 + 1.5 * damRamp(-0.2, 0.25, n)), Math.abs(skin[f] - 0.5))) * (0.45 + 0.55 * to), rim = (1 - damRamp(0.02, 0.16, Math.abs(open - 0.35))) * 0.5 * to;
          const g1 = clamp(Math.max(open * (0.72 + 0.4 * n4), split, rim, fo * fo * 0.95), 0, 1), k1 = 0.72 + 0.62 * n4, o1 = Math.min(1, g1 * 1.5);
          wr = sr * k1 + (252 - sr * k1) * o1; wg = sg * k1 * (1 - o1) + 60 * g1 + 128 * g1 * g1; wb = sb * k1 * (1 - o1) + 52 * g1 * g1 * g1; // (red where it is thin, orange, yellow in its heart)
        } else {
          const rip = fine[(((y * 2 + 17) & 255) << 8) | (x & 255)], k1 = 0.84 + 0.15 * n3 + 0.34 * n + 0.18 * rip, hi = damRamp(0.56, 0.78, rip * 0.7 + n3 * 0.3) * 0.20, scum = clamp(e * (1 - e) * (0.5 + 2.0 * net) + (fo > 0.02 ? (fo * fo * 0.42 + fo * net * 0.75 + (n2 - 0.5) * 0.6) * damRamp(0.1, 0.6, fo) : 0) + damRamp(0.60, 0.75, n3) * net * 0.26, 0, 0.74);
          wr = sr * k1; wg = sg * k1; wb = sb * k1;
          wr += (sr * 0.5 + 118 - wr) * hi; wg += (sg * 0.5 + 122 - wg) * hi; wb += (sb * 0.5 + 118 - wb) * hi;
          wr += (sr * 0.3 + 158 - wr) * scum; wg += (sg * 0.3 + 158 - wg) * scum; wb += (sb * 0.3 + 154 - wb) * scum;
        }
        r += (wr - r) * e; g += (wg - g) * e; b += (wb - b) * e;
        al = al * (1 - e) + e * (hot ? 1 : clamp(to / Math.max(0.2, wa), 0, 0.985));
      }
      D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = al * 255;
    }
  }
  if (any) c.putImageData(im, 0, 0);
  return q;
}

/* ------------------------------------------------------------------ the wall */

function damItems(items, inView) {
  if (!S.dam) return;
  S.dam.d.forEach((d, k) => { const c = damMid(d); if (inView(c.x, c.y, Math.max(d.x1 - d.x0, d.y1 - d.y0) + 6)) items.push({ ent: 'dam', d, k, x: d.x0, y: d.y1 + 1 - 0.02 }); });
}

/*
 * The wall's pictures (art lm-dam-<way>, and -burst; renderer/blend/made.py): one for each way a dam can face (its valley to
 * the south, the north, the east or the west; with three colonies, the north-east and the north-west), six tiles long and
 * run on into the crags at both ends, drawn by day and graded for the hour. The basin under its spillway is a picture of its
 * own (lm-dam-pool-<way>), a rim with nothing in it: the water in it is the region's (damPool).
 * damGeo(d).at puts a spot of the wall on the screen the way those pictures do: v along it from its middle, y across it (from
 * the lake's edge, 0.555, to its toe, -0.52), h its height; in tiles from the dam's middle.
 */
const DAM_WAYS = { s: [0, 0], n: [180, 0.80], e: [90, 0.42], w: [-90, 0.42], ne: [120, 0.30], nw: [-120, 0.30] }; // [turned, sunk]
const DAM_TOP = 1.12, DAM_LIP = 0.78; // (its crest, the spillway's lip)
function damWay(d) {
  const [fx, fy] = damFace(d);
  if (Math.abs(fx) < 0.35) return fy > 0 ? 's' : 'n';
  if (Math.abs(fy) < 0.35) return fx > 0 ? 'e' : 'w';
  return fx > 0 ? 'ne' : 'nw';
}
/**
 * How dam d's picture lies: { way, len, m, at, foot, skin, face }. m: how the picture is turned to its tiles (a dam on the slant steps
 * across them a little steeper or flatter from map to map; one of five tiles is a little shorter). foot: where its valley face meets the
 * ground, [y, h] (the pictures seen from the side stand sunk in it). skin(v, u): a spot on its skin, u from the lake's edge of the crest
 * (0) over it (0.4) and down the valley's side to the toe (1). face: how much of that skin is seen from here (u).
 */
function damGeo(d) {
  let g = _dd.geo.get(d);
  if (g) return g;
  const way = damWay(d), [turn, sunk] = DAM_WAYS[way], a = turn * Math.PI / 180, c = Math.round(Math.cos(a) * 1e6) / 1e6, s = Math.round(Math.sin(a) * 1e6) / 1e6, flat = way === 'n' || way === 's', up = way === 'e' || way === 'w';
  const len = flat ? d.x1 - d.x0 + 1 : up ? d.y1 - d.y0 + 1 : 6, m = [flat ? len / 6 : 1, 0, 0, up ? len / 6 : 1];
  if (!flat && !up) {
    const lo = Math.min(...d.tiles), hi = Math.max(...d.tiles), W = S.W, A = [c, -s * 0.883], p = [s, c * 0.883], al = Math.hypot(...A), T = [(hi % W) - (lo % W), ((hi / W) | 0) - ((lo / W) | 0)], tl = Math.hypot(...T) || 1;
    const k = (T[0] * A[0] + T[1] * A[1] < 0 ? -1 : 1) * al * clamp(tl / (5 * al), 0.96, 1.08) / tl, tx = T[0] * k, ty = T[1] * k, det = A[0] * p[1] - A[1] * p[0];
    m[0] = (tx * p[1] - p[0] * A[1]) / det; m[1] = (ty * p[1] - p[1] * A[1]) / det; m[2] = (p[0] * A[0] - tx * p[0]) / det; m[3] = (p[1] * A[0] - ty * p[0]) / det;
  }
  const at = (v, y, h) => { const X = v * c - y * s, Y = -(v * s + y * c) * 0.883 - (h - sunk) * 0.469; return [X * m[0] + Y * m[2], X * m[1] + Y * m[3]]; }, foot = [-0.52 + 0.62 * sunk / (DAM_TOP - 0.13), sunk];
  const skin = (v, u) => (u < 0.4 ? at(v, 0.555 - 0.43 * (u / 0.4), DAM_TOP) : at(v, 0.10 - 0.62 * ((u - 0.4) / 0.6), (DAM_TOP - 0.13) * (1 - (u - 0.4) / 0.6)));
  g = { way, len, m, at, foot, skin, face: way === 'n' ? 0.42 : 0.4 + 0.6 * (1 - sunk / (DAM_TOP - 0.13)) };
  _dd.geo.set(d, g);
  return g;
}

/**
 * Dam d's cracks: up to 12, each from its crest down its face beside the spillway, the same every time: { dark, lip, hair } (paths in
 * tiles from its middle: the split itself, wider and narrower as it goes; the edge that catches the light; its side branches, a hair
 * wide), chips (flakes come off beside it) and foot ([v, u], where it ends).
 */
function damCracks(d, k) {
  let c = _dd.cracks.get(k);
  if (c && c.of === d) return c.list;
  const list = [], G = damGeo(d), half = G.len / 2 / (G.m[0] * G.m[3] || 1);
  for (let n = 0; n < 12; n++) {
    const rnd = (a, b) => hash2(k * 13 + n, a, 7200 + b), side = n % 2 ? 1 : -1, line = (v, u, steps, lean, salt, down) => {
      const P = [[v, u]];
      for (let s = 0, t = 0; s < steps && u < G.face - 0.02; s++) { t = t * 0.35 + (rnd(s + salt, 4) - 0.5) * 0.115; v += t + lean; u += down * (0.25 + 1.4 * rnd(s + salt, 5)); P.push([v, u]); }
      return P;
    };
    const v0 = side * (0.98 + (((n >> 1) * 5 % 6) + 0.5 + (rnd(0, 2) - 0.5) * 0.7) / 6 * (half - 1.2)), main = line(v0, 0.02 + 0.33 * rnd(0, 3) ** 2, 26, (rnd(0, 6) - 0.5) * 0.014, 0, 0.030), dark = new Path2D(), lip = new Path2D(), hair = new Path2D(), chips = new Path2D();
    const P = main.map(([v, u]) => G.skin(v, u)), N = P.length, wide = P.map((_, i) => (0.003 + 0.013 * rnd(i, 8)) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * (i + 0.4) / N)) + 0.002);
    const nor = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    P.forEach((p, i) => { const q = nor[i], x = p[0] + q[0] * wide[i], y = p[1] + q[1] * wide[i]; if (i) dark.lineTo(x, y); else dark.moveTo(x, y); });
    for (let i = N - 1; i >= 0; i--) dark.lineTo(P[i][0] - nor[i][0] * wide[i] * 0.7, P[i][1] - nor[i][1] * wide[i] * 0.7);
    dark.closePath();
    // (the light comes from the upper left: the edge on the lower right of the split catches it, broken here and there)
    for (let i = 0; i < N - 1; i++) { if (rnd(i, 9) < 0.3) continue; const e = (j) => { const g = nor[j][0] + nor[j][1] > 0 ? 1 : -1; return [P[j][0] + g * nor[j][0] * (wide[j] + 0.007), P[j][1] + g * nor[j][1] * (wide[j] + 0.007)]; }, a = e(i), b = e(i + 1); lip.moveTo(a[0], a[1]); lip.lineTo(b[0], b[1]); }
    for (let b = 0; b < 3; b++) { const i = 2 + ((rnd(b, 7) * (N - 4)) | 0), f = main[i] || main[0], B = line(f[0], f[1], 4 + ((rnd(b, 10) * 6) | 0), (rnd(b, 11) < 0.5 ? 1 : -1) * 0.022, 40 + b * 12, 0.017); B.forEach((q, j) => { const [x, y] = G.skin(q[0], q[1]); if (j) hair.lineTo(x, y); else hair.moveTo(x, y); }); }
    for (let b = 0; b < 4; b++) { const i = 1 + ((rnd(b, 12) * (N - 2)) | 0), p = P[i], q = nor[i], g = rnd(b, 13) < 0.5 ? 1 : -1, r = 0.014 + 0.026 * rnd(b, 14); for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283 + rnd(b * 7 + j, 15), l = r * (0.55 + 0.7 * rnd(b * 7 + j, 16)), x = p[0] + g * q[0] * r + Math.cos(a) * l * 1.2, y = p[1] + g * q[1] * r + Math.sin(a) * l; if (j) chips.lineTo(x, y); else chips.moveTo(x, y); } chips.closePath(); }
    list.push({ dark, lip, hair, chips, foot: main[N - 1], flip: rnd(0, 17) < 0.5 ? -1 : 1, size: 0.8 + 0.5 * rnd(0, 18) });
  }
  _dd.cracks.set(k, { of: d, list });
  return list;
}

/** The light now on a colour, as it falls on things (todColor), or as it is. */
const damCol = (hex) => (typeof todColor === 'function' ? todColor(hex) : hex);
/** How bright white is in the light now, 0..1. */
function damLight() { const q = (damCol('#ffffff').match(/[0-9.]+/g) || []).map(Number); return q.length < 3 ? 1 : clamp((q[0] + q[1] + q[2]) / 765, 0.12, 1); }

/*
 * Moving water: veils of threads or foam (damTint) run on under a shape that stays where it is (damFlow), put together in a
 * small canvas and laid on the picture. Each: w x h pixels; shape(x, y, u, v), how much of it is there at a spot (u, v 0 to 1);
 * veil(…), how much of the threads show there; tint(land), its own body's colours from its top down, each with how thick.
 */
const DAM_FLOWS = {
  // down the three bays of the spillway: glassy at the lip, drawn together and whitening as it falls, torn at its end (1.60 tiles across)
  fall: { w: 154, h: 104,
    shape: (n, f) => (x, y, u, v) => { let k = 0; for (const b of [-0.515, 0, 0.515]) k = Math.max(k, damRamp(0, 0.07, 0.185 + 0.13 * v * v + (n - 0.5) * 0.16 - Math.abs((u - 0.5) * 1.60 - b))); return k * damRamp(0, 0.05, v) * damRamp(0, 0.12, 1.0 - v + (f - 0.5) * 0.16) * damRamp(0.80, 0.755, Math.abs((u - 0.5) * 1.6)) * (0.55 + 0.45 * damRamp(0.05, 0.55, v)); },
    veil: (u, v) => 0.12 + 0.88 * damRamp(0.02, 0.75, v),
    runs: [[0.62, 0.9, 0.55, 0.72], [0.46, 0.7, 0.85, 0.5]] }, // ([across, down: the size of a veil, how fast, how thick])
  // out over its basin from where it lands: a net of foam that opens and thins to nothing at the far edge (2.0 x 0.98 tiles)
  foam: { w: 160, h: 78,
    shape: (n, f) => (x, y, u, v) => { const a = (u - 0.5) * 2 / (0.72 + 0.28 * damRamp(0.05, 0.5, v)); return damRamp(0.02, 0.42, (1 - Math.abs(a) ** 2.6) * (1 - v * 0.92) + (n - 0.5) * 0.6 + (f - 0.5) * 0.25) * damRamp(0, 0.12, v) * damRamp(1.0, 0.86, Math.abs(a)); },
    veil: (u, v) => 1 - 0.55 * v,
    runs: [[0.62, 1.15, 0.13, 0.75], [0.44, 0.8, 0.21, 0.55]], net: true, body: 0.42 },
  // the lake going out through the breach: silt in a fan down the valley, white only on its crests, ending in threads (3.8 x 4.6 tiles)
  jet: { w: 152, h: 184,
    shape: (n, f, s) => (x, y, u, v) => { const a = v * 4.6 - 1.1, b = Math.abs(u - 0.5) * 3.8, wide = 0.90 + 0.98 * clamp((a - 0.2) / 2.6, 0, 1); return damRamp(0, 0.22, wide - b + (n - 0.5) * 0.9 + (f - 0.5) * 0.3) * damRamp(0, 0.11, v) * damRamp(0.05, 0.5, (1 - v) * 2.1 + (s - 0.5) * 1.6 - 0.25 * b) * damRamp(1, 0.80, v); },
    veil: (u, v) => 1 - 0.35 * v,
    runs: [[0.9, 0.62, 0.55, 0.34], [0.55, 0.40, 0.85, 0.24]], under: [1.1, 0.7, 0.40, 0.5], fan: 1.1 },
};
/** Flow `name` as it is at clock rt, put together in its canvas. body: its colours from the top down, [[at, css], …]; thread: its veil's css; dark: the css of what runs under that. */
function damFlow(name, body, thread, rt, dark, slow = 1) {
  const F = DAM_FLOWS[name], { w, h } = F, key = name + body.join() + thread;
  const K = damKeep('flow-' + name, () => {
    const a = damWeave(w, h, 9, 4, 3, 971), b = damWeave(w, h, 30, 12, 2, 973), st = damWeave(w, h, 26, 2, 3, 975);
    return { shape: damVeil(w, h, (x, y, p) => F.shape(a[p], b[p], st[p])(x, y, (x + 0.5) / w, (y + 0.5) / h)), veil: damVeil(w, h, (x, y, p) => F.veil((x + 0.5) / w, (y + 0.5) / h) * F.shape(a[p], b[p], st[p])(x, y, (x + 0.5) / w, (y + 0.5) / h)), cv: damCanvas(w, h), run: damCanvas(w, h), body: damCanvas(w, h), key: '', at: -1 };
  });
  const at = Math.floor(rt * 30), b = K.body.getContext('2d'), c = K.cv.getContext('2d'), r = K.run.getContext('2d');
  if (K.key === key && K.at === at) return K.cv; // (30 pictures a second are enough, and two dams in view share one)
  K.at = at; rt = at / 30;
  if (K.key !== key) { // (its body, in this light)
    K.key = key; b.globalCompositeOperation = 'copy'; b.drawImage(K.shape, 0, 0); b.globalCompositeOperation = 'source-in';
    const g = b.createLinearGradient(0, 0, 0, h); for (const [q, css] of body) g.addColorStop(q, css); b.fillStyle = g; b.fillRect(0, 0, w, h);
  }
  c.globalCompositeOperation = 'copy'; c.globalAlpha = F.body || 1; c.drawImage(K.body, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  const lay = (runs, css, on) => {
    r.globalCompositeOperation = 'source-over'; r.globalAlpha = 1; r.clearRect(0, 0, w, h);
    const T = damTint(F.net ? 'lace' : 'strand', css);
    runs.forEach(([kx, ky, sp, al], i) => {
      r.globalAlpha = al;
      if (!F.fan) { damLay(r, w, h, T, w * kx, h * ky, i * 37 + (F.net ? Math.sin(rt * 0.5 + i * 2) * 2 : 0), rt * sp * slow * h); return; }
      for (const g of [-1, 0, 1]) { r.save(); r.beginPath(); r.rect(g < 0 ? 0 : g ? w * 0.62 : w * 0.38, 0, w * (g ? 0.38 : 0.24), h); r.clip(); r.transform(1, 0, -g * 0.30, 1, 0, 0); r.translate(g * h * 0.09, 0); damLay(r, w * 1.4, h, T, w * kx, h * ky, i * 37 + g * 23, rt * sp * slow * h); r.restore(); } // (its sides lean outward)
    });
    r.globalAlpha = 1; r.globalCompositeOperation = 'destination-in'; r.drawImage(on, 0, 0); c.drawImage(K.run, 0, 0);
  };
  if (F.under && dark) lay([F.under], dark, K.shape);
  lay(F.runs, thread, K.veil);
  return K.cv;
}
/** Picture T laid so that its upper left, upper right and lower left corners fall on the screen's P, A and B. */
function damOnto(ctx, T, P, A, B) { ctx.save(); ctx.transform((A[0] - P[0]) / T.width, (A[1] - P[1]) / T.width, (B[0] - P[0]) / T.height, (B[1] - P[1]) / T.height, P[0], P[1]); ctx.drawImage(T, 0, 0); ctx.restore(); }

/** How far out from the wall the middle of its basin lies (y; made.py: POOL). */
const damPoolY = (G) => -0.98 + 0.5 * G.foot[1];
/** On the ground, before the hour's light: the water in the basin under dam d's spillway, the region's own, and the soaked earth round it. Where its lake is lava, nothing has run there for years: a scorched hollow. */
function damPool(ctx, d, ox, oy, z, v0, v1) {
  const c = damMid(d), G = damGeo(d);
  if (z < 9 || c.x < v0.x - 4 || c.x > v1.x + 4 || c.y < v0.y - 4 || c.y > v1.y + 4) return;
  const b = damLand(d), land = DAM_LAND[b], own = typeof ART !== 'undefined' && ART['water-nl-' + b], X = ox + c.x * z, Y = oy + c.y * z, yc = damPoolY(G), P = G.at(-1.45, yc + 0.60, G.foot[1]), A = G.at(1.45, yc + 0.60, G.foot[1]), B = G.at(-1.45, yc - 0.60, G.foot[1]), s = (p) => [X + p[0] * z, Y + p[1] * z];
  const T = damKeep('pool-' + b + (own ? 1 : 0) + G.way, () => {
    const w = 232, h = 96, n = damWeave(w, h, 9, 5, 4, 981 + G.way.charCodeAt(0)), f = damWeave(w, h, 34, 14, 3, 983), cv = damCanvas(w, h), g = cv.getContext('2d'), q = (x, y, p) => Math.hypot((x / 80 - 1.45) / 1.02, (y / 80 - 0.60) / 0.40) + (n[p] - 0.5) * 0.5;
    const paint = (css, at) => { const v = damVeil(w, h, (x, y, p) => at(x, y, p) * damRamp(0, 9, Math.min(x, y, w - 1 - x, h - 1 - y))), e = v.getContext('2d'); e.globalCompositeOperation = 'source-in'; e.fillStyle = css; e.fillRect(0, 0, w, h); return v; };
    if (land.hot) { g.drawImage(paint('#17120f', (x, y, p) => 0.72 * damRamp(1.12, 0.5, q(x, y, p)) * (0.7 + 0.6 * f[p])), 0, 0); return cv; }
    g.drawImage(paint(damHex(land.mud, 0.62), (x, y, p) => 0.62 * damRamp(1.40, 1.02, q(x, y, p) + (f[p] - 0.5) * 0.5 - (y < h * 0.4 ? 0.35 * damRamp(0.95, 0.7, Math.abs(x / 80 - 1.45)) : 0))), 0, 0);
    const wat = damCanvas(w, h), e = wat.getContext('2d');
    e.fillStyle = damHex(land.water); e.fillRect(0, 0, w, h);
    if (own) { const k = 80 * ((typeof LAKE !== 'undefined' && LAKE.wide[b]) || 8); e.imageSmoothingQuality = 'high'; e.drawImage(ART['water-nl-' + b].img, -k * 0.3, -k * 0.4, k, k); }
    e.drawImage(paint(damHex(land.water, 0.42), (x, y, p) => 0.7 * damRamp(0.95, 0.25, q(x, y, p))), 0, 0); // (deep in its middle, silt in the shallows)
    e.drawImage(paint(damHex(land.silt, 1.05), (x, y, p) => 0.62 * damRamp(0.60, 1.0, q(x, y, p) + (f[p] - 0.5) * 0.2)), 0, 0);
    e.globalCompositeOperation = 'destination-in'; e.drawImage(damVeil(w, h, (x, y, p) => damRamp(1.10, 0.94, q(x, y, p) + (f[p] - 0.5) * 0.15)), 0, 0);
    g.drawImage(wat, 0, 0);
    return cv;
  });
  damOnto(ctx, T, s(P), s(A), s(B));
}

/** The wall itself in those pictures (burst: its two ends), without the rocks and the blocks at its foot: outlines, in tiles from its middle. */
function damBody(d, G, broke) {
  const g = broke ? d.gap.length / 2 - 0.15 : 0, key = broke ? 'burst' : 'whole';
  if (G[key]) return G[key];
  const e = G.len / 2 / (G.way === 's' || G.way === 'n' ? G.m[0] : G.way === 'e' || G.way === 'w' ? G.m[3] : 1) + 0.26;
  return (G[key] = (broke ? [[-e, -g], [g, e]] : [[-e, e]]).map(([a, b]) => {
    const P = [], side = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = (Q) => { const H = []; for (const p of Q) { while (H.length > 1 && side(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); return H; };
    for (const v of [a, b]) for (const [y, h] of [[0.9, 0.9], [0.9, 1.5], [0.3, 1.62], [0.555, 0], [-0.1, 1.25], [-0.54, 0]]) P.push(G.at(v, y, h));
    P.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return [...half(P), ...half(P.reverse())]; // (the outline round all those corners)
  }));
}
/** What lies low round each dam, on the ground, under whatever walks there: the basin's rim, the wall's picture whole, and the foam where its water lands (the wall stands up again in front: damDraw). Looks only. */
function damLow(ctx, ox, oy, z, inView) {
  for (const d of S.dam.d) {
    const c = damMid(d), G = damGeo(d), broke = d.broke >= 0, X = ox + c.x * z, Y = oy + c.y * z;
    if (!inView(c.x, c.y, Math.max(d.x1 - d.x0, d.y1 - d.y0) + 6)) continue;
    skyAt(c.x, c.y); // (Moving night: the time it is there)
    ctx.save();
    if (typeof lmBare === 'function') lmBare(ctx, d.x0 - 2, d.y0 - 2, d.x1 + 2, d.y1 + 2, ox, oy, z);
    if (!broke) damPart(ctx, d, G, `lm-dam-pool-${G.way}`, X, Y, z);
    if (damPicture(ctx, d, G, X, Y, z, broke) && !broke && z >= 12 && !R.inMap) damFalls(ctx, d, G, X, Y, z, true);
    ctx.restore();
    skyBack();
  }
}
/** The water over dam d's spillway while its lake is full: down its bays, or (low) the foam and the mist in the basin where it lands. None where the lake is lava. */
function damFalls(ctx, d, G, X, Y, z, low) {
  const land = DAM_LAND[damLand(d)], rt = damClock(), [fy, fh] = G.foot, s = (v, y, h) => { const p = G.at(v, y, h); return [X + p[0] * z, Y + p[1] * z]; };
  if (land.hot) return;
  const white = damCol('#e9efeb');
  if (!low) {
    if (G.way === 'n') return; // (its valley side looks away from us)
    const top = G.way === 's' ? 0.13 : 0.02, h0 = G.way === 's' ? DAM_LIP - 0.03 : DAM_LIP - 0.09, y1 = fy - 0.17;
    damOnto(ctx, damFlow('fall', [[0, damCol(damHex(land.water, 0.92, 0.08))], [0.4, damCol(damHex(land.water, 0.95, 0.34))], [1, damCol(damHex(land.water, 0.95, 0.62))]], white, rt), s(-0.80, top, h0), s(0.80, top, h0), s(-0.80, y1, fh + 0.03));
    return;
  }
  const y0 = fy - 0.02, yc = damPoolY(G);
  damOnto(ctx, damFlow('foam', [[0, damCol(damHex(land.water, 0.9, 0.7))], [1, damCol(damHex(land.water, 0.9, 0.4))]], white, rt), s(-1.0, y0, fh), s(1.0, y0, fh), s(-1.0, yc - 0.42, fh));
  const T = damTint('mist', white), ga = ctx.globalAlpha; // (spray hanging over it, slowly rising and turning)
  for (let q = 0; q < 4; q++) {
    const ph = (rt * 0.09 + q / 4) % 1, p = s((q - 1.5) * 0.42 + 0.16 * Math.sin(rt * 0.23 + q * 2.1), y0 - 0.16, fh + 0.05 + 0.22 * ph), r = (0.40 + 0.26 * ph) * z;
    ctx.globalAlpha = ga * 0.34 * Math.sin(Math.PI * ph); ctx.drawImage(T, p[0] - r, p[1] - r * 0.72, r * 2, r * 1.44);
  }
  ctx.globalAlpha = ga;
}

/**
 * Picture `art` of a dam as region b has it: its snow, ash, sand or dust on whatever lies flat and bright, its moss dulled or dyed, the
 * rock on its ends in the colour of the crags they have come down from. Made once; the picture as it is where its pixels can't be read (a
 * page opened from a file).
 */
function damDressed(art, b, G) {
  let of = _dd.dressed.get(art.img);
  if (!of) _dd.dressed.set(art.img, of = {});
  if (of[b]) return of[b];
  let img = art.img;
  try {
    const { moss = 1, lies, stone } = DAM_LAND[b], w = img.width, h = img.height, cv = damCanvas(w, h), c = cv.getContext('2d', { willReadFrequently: true }), n = damWeave(256, 256, 22, 22, 4, 991), per = w / art.scale;
    c.drawImage(img, 0, 0);
    const im = c.getImageData(0, 0, w, h), D = im.data, a = DAM_WAYS[G.way][0] * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), pool = /pool/.test(art.key || ''), mean = 88;
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
      if (D[o + 3] < 8) continue;
      let r = D[o], g = D[o + 1], l = D[o + 2];
      const f = n[((y * 2 & 255) << 8) | (x * 2 & 255)], tx = x / per - art.anchor[0] * art.scale, ty = y / per - art.anchor[1] * h / per, v = Math.abs(tx * cs - ty / 0.883 * sn), gr = g - (r + l) / 2;
      if (gr > 2 && moss !== 1) { const m = (r + g + l) / 3; if (typeof moss === 'number') { r = m + (r - m) * moss + 2; g = m + (g - m) * moss; l = m + (l - m) * moss - 1; } else { const k = clamp(gr / 14, 0, 1), q = m / 62; r += (moss[0] * q - r) * k; g += (moss[1] * q - g) * k; l += (moss[2] * q - l) * k; } }
      const st = pool ? 1 : damRamp(2.72, 3.12, v + (f - 0.5) * 0.5) * damRamp(26, 10, Math.abs(r - l)) || 0; // (grey rock, out at the ends)
      if (st > 0) { r *= 1 + (stone[0] / mean - 1) * st; g *= 1 + (stone[1] / mean - 1) * st; l *= 1 + (stone[2] / mean - 1) * st; }
      if (lies) { const m = r * 0.3 + g * 0.59 + l * 0.11, k = lies[1] * damRamp(104, 142, m + (f - 0.5) * 70) * damRamp(0.36, 0.5, f * 0.8 + 0.12), q = clamp(m / 150, 0.6, 1.08); r += (lies[0][0] * q - r) * k; g += (lies[0][1] * q - g) * k; l += (lies[0][2] * q - l) * k; }
      D[o] = r; D[o + 1] = g; D[o + 2] = l;
    }
    c.putImageData(im, 0, 0);
    img = cv;
  } catch (e) { img = art.img; }
  return (of[b] = img === art.img ? art : { img, scale: art.scale, anchor: art.anchor, key: art.key });
}
/** Picture `name` of dam d, turned to its tiles, centred on (X, Y) on the screen; draw(img, x, y, w, h) lays it (told so, else as it is). False: it isn't there yet. */
function damPart(ctx, d, G, name, X, Y, z, draw) {
  const art = typeof ART !== 'undefined' && ART[name];
  if (!art || !art.img) return false;
  ctx.save(); ctx.translate(X, Y); ctx.transform(...G.m, 0, 0);
  withTod(ctx, damDressed(art, damLand(d), G), (e) => {
    const w = art.scale * z, img = artMip(e, w * (R.drawScale || 1)), h = w * art.img.height / art.img.width, x = -art.anchor[0] * w, y = -art.anchor[1] * h;
    if (draw) draw(img, x, y, w, h); else ctx.drawImage(img, x, y, w, h);
  });
  ctx.restore();
  return true;
}
/** The wall of dam d by its picture (false: it isn't there yet), centred on (X, Y) on the screen. */
function damPicture(ctx, d, G, X, Y, z, broke) {
  const flat = G.way === 'n' || G.way === 's', up = G.way === 'e' || G.way === 'w', over = broke && (flat || up) ? d.gap.length / 2 - 1 : 0, name = `lm-dam-${G.way}${broke ? '-burst' : ''}`;
  if (over <= 0.2) return damPart(ctx, d, G, name, X, Y, z);
  // (a wider breach than the picture's: its two halves drawn apart, their far ends left out)
  return damPart(ctx, d, { way: G.way, m: [1, 0, 0, 1] }, name, X, Y, z, (img, x, y, w, h) => {
    for (const s of [-1, 1]) {
      ctx.save(); ctx.beginPath();
      const lim = (G.len / 2 + 0.25) * z;
      if (flat) ctx.rect(s < 0 ? -lim : 0, y, lim, h); else ctx.rect(x, s < 0 ? -lim - 0.6 * z : 0, w, lim + 0.6 * z);
      ctx.clip(); ctx.drawImage(img, x + (flat ? s * over * z : 0), y + (up ? s * over * z : 0), w, h); ctx.restore();
    }
  });
}

function damDraw(ctx, e, ox, oy, z) {
  const d = e.d, k = e.k, rt = damClock(), live = typeof R !== 'undefined' && !R.inMap;
  const broke = d.broke >= 0, el = broke ? S.time - d.broke : 0, gap = new Set(d.gap), set = new Set(d.tiles), W = S.W;
  const col = damCol, h = DAM_H * z, [fx, fy] = damFace(d), G = damGeo(d), land = DAM_LAND[damLand(d)], c = damMid(d), X0 = ox + c.x * z, Y0 = oy + c.y * z, still = typeof natStill === 'function' && natStill();
  ctx.save(); ctx.beginPath(); for (const P of damBody(d, G, broke)) P.forEach((p, q) => ctx[q ? 'lineTo' : 'moveTo'](X0 + p[0] * z, Y0 + p[1] * z)); ctx.clip();
  const pic = damPicture(ctx, d, G, X0, Y0, z, broke); // (the wall alone: the rest is on the ground already, damLow)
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
  // cracks, spreading as it weakens, and the wall soaked under them below half; the water over its spillway; chips flying while it's hit
  if (!broke) {
    const f = 1 - d.hp / DAM.hp, cr = damCracks(d, k), n = Math.min(cr.length, Math.floor(f * 13)), px = 1 / z;
    if (n) {
      ctx.save(); ctx.translate(X0, Y0); ctx.lineCap = ctx.lineJoin = 'round';
      if (f > 0.5 && G.way !== 'n' && !land.hot) { // (dark and wide toward the foot, the water itself a broken thread of light in it)
        const wet = damKeep('wet', () => { const a = damWeave(56, 96, 5, 4, 3, 995), b = damWeave(56, 96, 16, 5, 3, 997); return damVeil(56, 96, (x, y, p) => { const v = (y + 0.5) / 96, u = Math.abs((x + 0.5) / 28 - 1 - (a[(y >> 1) * 56 + 9] - 0.5) * 0.7 * v); return damRamp(0, 0.16, 0.12 + 0.62 * v - u + (b[p] - 0.5) * 0.55) * damRamp(0, 0.08, v) * (0.55 + 0.3 * a[p]); }); });
        const T = live && z >= 16 ? damKeep('thread', () => ({ mask: damVeil(56, 96, (x, y) => { const v = (y + 0.5) / 96; return damRamp(2.4, 0.7, Math.abs(x - 28 - 5 * Math.sin(v * 9) - 3 * Math.sin(v * 23))) * damRamp(0, 0.06, v); }), cv: damCanvas(56, 96) })) : null;
        if (T) { const g = T.cv.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 56, 96); damLay(g, 56, 96, damTint('strand', col('#d3dfdc')), 150, 64, 0, rt * 62); g.globalCompositeOperation = 'destination-in'; g.drawImage(T.mask, 0, 0); }
        for (let q = 0; q < n; q++) {
          const { foot: [v, u], flip, size } = cr[q], w = 0.27 * size * flip, u0 = clamp(u - 0.10, 0.42, G.face - 0.16), P = G.skin(v - w, u0), A = G.skin(v + w, u0), B = G.skin(v - w, G.face);
          ctx.globalAlpha = 0.78; damOnto(ctx, damTint('wet', '#15170f'), P.map((e) => e * z), A.map((e) => e * z), B.map((e) => e * z));
          if (T) { ctx.globalAlpha = 0.62; damOnto(ctx, T.cv, P.map((e) => e * z), A.map((e) => e * z), B.map((e) => e * z)); }
        }
        ctx.globalAlpha = 1;
      }
      ctx.scale(z, z);
      const L = damLight();
      for (let q = 0; q < n; q++) {
        const e = cr[q];
        ctx.globalAlpha = 0.5; ctx.fillStyle = col('#a8a08e'); ctx.fill(e.chips);
        ctx.globalAlpha = 0.72; ctx.strokeStyle = 'rgb(20,17,13)'; ctx.lineWidth = Math.max(0.5 * px, 0.007); ctx.stroke(e.hair);
        ctx.globalAlpha = 0.42 * L; ctx.strokeStyle = col('#cbc4b2'); ctx.lineWidth = Math.max(0.5 * px, 0.010); ctx.stroke(e.lip);
        ctx.globalAlpha = 0.92; ctx.fillStyle = 'rgb(14,11,8)'; ctx.fill(e.dark); if (z < 40) { ctx.lineWidth = 0.6 * px; ctx.strokeStyle = 'rgb(14,11,8)'; ctx.globalAlpha = 0.55; ctx.stroke(e.dark); }
      }
      ctx.restore();
    }
    if (pic && live && z >= 12) damFalls(ctx, d, G, X0, Y0, z, false);
    if (live && !still && S.time - d.hitT < 0.6) {
      ctx.fillStyle = col('#a39d8e');
      for (let s = 0; s < 9; s++) {
        const q = Math.floor(rt * 8), ph = (rt * 3 + s / 9) % 1, p = G.skin((hash2(q, s, 7211) - 0.5) * 5.4, hash2(q, s, 7213) * G.face), x = X0 + p[0] * z, y = Y0 + p[1] * z, r = Math.max(1, z * (0.02 + 0.05 * hash2(s, q, 7214)));
        const dx = (hash2(s, q, 7212) - 0.5) * z * ph, dy = -z * 0.9 * ph * (1.1 - ph) * 2; ctx.beginPath(); ctx.moveTo(x + dx - r, y + dy); ctx.lineTo(x + dx + r * 0.3, y + dy - r); ctx.lineTo(x + dx + r, y + dy + r * 0.5); ctx.lineTo(x + dx - r * 0.2, y + dy + r * 0.8); ctx.fill();
      }
    }
  }
  // burst: the lake pouring through (its broken ends and the blocks in the gap are in the picture)
  if (broke) {
    if (!pic) { ctx.fillStyle = col('#8a8476'); for (const t of d.gap) { const i = t % W, j = (t / W) | 0; for (let s = 0; s < 5; s++) { const r = z * (0.1 + 0.12 * hash2(i * 3 + s, j, 7221)); ctx.beginPath(); ctx.arc(ox + (i + hash2(i, j * 5 + s, 7222)) * z, oy + (j + hash2(i * 5 + s, j, 7223)) * z - h * 0.2, r, 0, 7); ctx.fill(); } } }
    const pour = clamp(el / 0.6, 0, 1) * clamp(1 - (el - DAM.drain[1]) / 15, 0, 1);
    if (pour > 0 && live) {
      const T = land.hot ? damFlow('jet', [[0, '#ff9c28'], [0.35, '#f27a18'], [0.75, '#cf5010'], [1, '#93300a']], '#ffcb62', rt, '#7c2608', 0.22) : damFlow('jet', [[0, col(damHex(land.silt, 0.86))], [1, col(damHex(land.silt, 1.02))]], col(damHex(land.silt, 0.8, 0.62)), rt, col(damHex(land.silt, 0.58)));
      ctx.save(); ctx.globalAlpha *= pour * 0.96; ctx.translate(X0, Y0); ctx.rotate(Math.atan2(fy, fx) - Math.PI / 2); ctx.drawImage(T, -1.9 * z, (G.way.length > 1 ? -0.8 : -1.1) * z, 3.8 * z, 4.6 * z); ctx.restore();
    }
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

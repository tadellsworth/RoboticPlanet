'use strict';
/*
 * A building going up, drawn only (nothing here is in S): the building rises from its site as b.progress grows, its steel frame first and its
 * walls after it, with a scaffold in front and a crane that swings its beams in; and the Worker at it does a builder's jobs one after another
 * (bsPose, bsWork): it takes a beam off the pile, carries it round to a side, sets it, welds it and hammers it home.
 * Art: ART_GUIDE Batch 83 (site-base, crane-<load>-f<k>, scaf-<n>). Without it the site is drawn as before (drawSite, js/render.js).
 */
const BSITE = {
  cycle: 5.6,                       // s for one round of a Worker's jobs
  pile: [0.13, 0.4],                // where it stands at the pile of beams (tiles from the site's middle)
  spots: [[-0.4, 0.14], [0.4, 0.16], [-0.2, 0.42], [0.3, 0.42], [-0.4, 0.02], [0.4, 0.02], [0.03, 0.43]], // and at its work
  not: new Set(['wall', 'gate', 'ramp', 'magpylon', 'portal', 'sluice', 'saphead', 'sapexit', 'viaduct', 'ropeway', 'deck', 'earthwork', 'dropost', 'rod', 'mast', 'mdriver', 'pdome', 'torpturret', 'earpost', 'blastdoor']), // (no pad to stand on, or a shape of their own)
  skins: new Map(), at: new Map(), tops: {},
};

/** The Worker at site b now, if it's building; else null. */
function bsBusy(b) { const u = b.builder ? getE(b.builder) : null; return u && !u.dead && u.busy && u.task && u.task.type === 'build' && u.task.phase === 'work' && u.task.site === b.id ? u : null; }

/** Pictures of the finished building (skin) and of its steel frame (lat), `n` px a tile, kept while they're wanted: { skin, lat, n, top }. */
function bsSkin(type, owner, s, b) {
  const n = Math.max(24, Math.min(320, Math.ceil((s * (R.dpr || 1)) / 16) * 16)), st = TOD.active ? TOD.state : null;
  const key = `${type}|${artTeam(owner)}|${n}|${st ? st.a + st.b + Math.round(st.f * 8) : ''}|${b.mdAxis || ''}`;
  let e = BSITE.skins.get(key);
  if (e) { e.t = R.time; return e; }
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(n * 1.8); c.height = Math.round(n * 2.1); return c; };
  const skin = mk(), g = skin.getContext('2d'), lat = mk(), l = lat.getContext('2d');
  drawBuilding(g, type, n * 0.9, n * 1.4, n, owner, { built: true, garrison: [], stock: {}, aim: -Math.PI / 2, x: b.x, y: b.y, mdAxis: b.mdAxis });
  if (BSITE.tops[type] === undefined) { // how high it stands over the site's middle (tiles)
    BSITE.tops[type] = 0.75;
    try {
      const d = g.getImageData(0, 0, skin.width, skin.height).data;
      for (let y = 0, hit = 0; y < skin.height; y++) { let k = 0; for (let x = 0; x < skin.width; x += 2) if (d[(y * skin.width + x) * 4 + 3] > 120) k++; if (k > n * 0.04 && ++hit > 1) { BSITE.tops[type] = clamp(1.4 - y / n, 0.25, 1.35); break; } }
    } catch (err) { /* (a page opened from disk may not read its own pictures) */ }
  }
  { // red steel in the building's own outline
    const w = n / 9; l.lineCap = 'butt'; l.fillStyle = 'rgba(30,22,18,0.5)'; l.fillRect(0, 0, lat.width, lat.height);
    const lines = (col, lw, o) => { l.strokeStyle = col; l.lineWidth = lw; l.beginPath(); for (let x = 0; x < lat.width; x += w) { l.moveTo(x + o, 0); l.lineTo(x + o, lat.height); } for (let y = 0; y < lat.height; y += w) { l.moveTo(0, y + o); l.lineTo(lat.width, y + o); } l.stroke(); };
    l.strokeStyle = '#6b3a26'; l.lineWidth = Math.max(1, n * 0.012); l.beginPath(); for (let y = 0; y < lat.height; y += w) for (let x = 0; x < lat.width; x += w) { l.moveTo(x, y); l.lineTo(x + w, y + w); } l.stroke();
    lines('#4a2516', Math.max(1.6, n * 0.034), n * 0.006); lines('#a8583a', Math.max(1, n * 0.022), 0); lines('#d98a63', Math.max(0.6, n * 0.006), -n * 0.007);
  }
  { // (the steel in the light there now)
    const dim = (t) => ({ night: 0.62, evening: 0.22, morning: 0.1 }[t] || 0), d = st ? dim(st.a) + (dim(st.b) - dim(st.a)) * st.f : 0;
    if (d > 0.01) { l.fillStyle = `rgba(6,10,26,${d})`; l.fillRect(0, 0, lat.width, lat.height); }
  }
  l.globalCompositeOperation = 'destination-in'; l.drawImage(skin, 0, 0);
  if (BSITE.skins.size > 40) for (const [k, q] of BSITE.skins) if (R.time - q.t > 4 || BSITE.skins.size > 80) BSITE.skins.delete(k);
  e = { skin, lat, n, t: R.time }; BSITE.skins.set(key, e);
  return e;
}

/** How far up site b's walls are now, in tiles over (+) or under (-) its middle. */
function bsLine(b) { return -0.47 + ((BSITE.tops[b.type] || 0.75) + 0.47) * clamp((b.progress - 0.05) / 0.89, 0, 1); }

/** Draw building site b; false: it isn't one for this (or its pictures aren't in): draw it as before. */
function bsSite(ctx, type, cx, cy, s, owner, b) {
  const base = artFor('site-base', owner);
  if (!base || !b || !b.id || BSITE.not.has(type) || (BDEFS[type] || {}).foot || s < 9) return false;
  drawArt(ctx, base, cx, cy, s);
  const p = clamp(b.progress || 0, 0, 1), u = bsBusy(b);
  let q = BSITE.at.get(b.id);
  if (!q) { if (BSITE.at.size > 200) BSITE.at.clear(); BSITE.at.set(b.id, (q = { c: hash2(b.id, 3, 9) * 6, t: R.time })); }
  const dt = clamp(R.time - q.t, 0, 0.1); q.t = R.time; if (u) q.c += dt;
  const e = bsSkin(type, owner, s, b), n = e.n, k = s / n, X = cx - s * 0.9, Y = cy - s * 1.4, W = e.skin.width, line = bsLine(b), top = BSITE.tops[type];
  // part of picture c: x0..x1 px across, and from y1 up to y0 (tiles over the middle), moved by `up` tiles
  const strip = (c, x0, x1, y0, y1, up) => { const a = Math.max(0, (1.4 - y0) * n), z = Math.min(c.height, (1.4 - y1) * n); if (z - a > 0.5) ctx.drawImage(c, x0, a, x1 - x0, z - a, X + x0 * k, Y + a * k - (up || 0) * s, (x1 - x0) * k, (z - a) * k); };
  if (p > 0.03) {
    const ga = ctx.globalAlpha;
    const N = 14, cw = W / N, rh = 0.11, going = clamp((p - 0.05) / 0.89, 0, 1);
    for (let i = 0; i < N; i++) {
      const x0 = Math.round(i * cw), x1 = Math.round((i + 1) * cw), j = (hash2(i, b.id, 21) - 0.35) * 0.2 * Math.min(1, (1 - going) * 5), h = line + j, done = -0.7 + Math.floor((h + 0.7) / rh) * rh, f = (h - done) / rh;
      strip(e.lat, x0, x1, Math.min(top + 0.1, h + 0.2 + 0.14 * hash2(i, b.id, 5)), done);
      strip(e.skin, x0, x1, going >= 1 ? 1.4 : done, -0.7);
      if (going < 1 && f > 0.35) { const g = (f - 0.35) / 0.65, r = 1 - g; ctx.globalAlpha = ga * Math.min(1, g * 2.5); strip(e.skin, x0, x1, done + rh, done, 0.16 * r * r); ctx.globalAlpha = ga; } // (the next panel, let down into its place)
    }
    const off = p > 0.92 ? clamp((1 - p) / 0.08, 0, 1) : 1, lv = p > 0.5 && top > 0.45 ? 3 : p > 0.26 ? 2 : 1;
    if (s >= 14 && p > 0.08 && ART['scaf-' + lv]) { ctx.globalAlpha = ga * off; drawArt(ctx, ART['scaf-' + lv], cx, cy, s); ctx.globalAlpha = ga; }
  }
  { // the crane: a beam in, down, and back for the next
    const c = (q.c / 6.5) % 1, sw = c < 0.4 ? smoothstep01(c / 0.4) : c < 0.52 ? 1 : c < 0.9 ? 1 - smoothstep01((c - 0.52) / 0.38) : 0, on = c < 0.46 || c > 0.95 ? 1 : 0;
    const a = ART[`crane-${on}-f${Math.round(sw * 9)}`], ga = ctx.globalAlpha;
    if (a) { ctx.globalAlpha = ga * (p > 0.92 ? clamp((1 - p) / 0.08, 0, 1) : 1); drawArt(ctx, a, cx, cy, s); ctx.globalAlpha = ga; }
  }
  return true;
}

/** Where a Worker building site b stands and what it does there: a pose for workPose, or null for a site drawn the plain way. */
function bsPose(u, t) {
  const b = getE(t.site);
  if (!b || b.built || !artFor('site-base', b.owner) || BSITE.not.has(b.type) || u.type !== 'worker') return null;
  const off = [b.x + 0.5 - u.x, b.y + 0.5 - u.y], big = !!BDEFS[b.type].foot; if (big) off[0] = off[1] = 0;
  const stand = (x, y, face, o) => ({ kind: 'build', dx: off[0] + x, dy: off[1] + y, jit: 0, face, big, ...o });
  if (!u.busy) return stand(BSITE.pile[0], BSITE.pile[1], -Math.PI / 2, { act: 'wait' });
  const C = BSITE.cycle, q = R.time / C + hash2(u.id, 5, 2) * 9, c = Math.floor(q), f = (q - c) * C, S0 = BSITE.spots, at = (i) => S0[Math.floor(hash2(i, u.id, 77) * S0.length) % S0.length];
  const P = BSITE.pile, W = at(c), side = Math.abs(W[0]) > 0.35, look = side ? (W[0] < 0 ? 0 : Math.PI) : -Math.PI / 2;
  const walk = (a, z, g) => { const e = smoothstep01(g); // (round the corner, not across the building)
    const pt = (v) => { if (!side) return [a[0] + (z[0] - a[0]) * v, a[1] + (z[1] - a[1]) * v]; const M = [W[0], 0.42], l1 = Math.abs(M[0] - P[0]), l2 = Math.abs(W[1] - M[1]), L = l1 + l2, d = (a === P ? v : 1 - v) * L; return d < l1 ? [P[0] + Math.sign(M[0] - P[0]) * d, P[1] + (M[1] - P[1]) * (d / l1)] : [M[0], M[1] - (d - l1)]; };
    const p0 = pt(Math.max(0, e - 0.04)), p1 = pt(Math.min(1, e + 0.04)), p = pt(e); return [p, Math.atan2(p1[1] - p0[1], p1[0] - p0[0])]; };
  if (f < 0.7) return stand(P[0], P[1], -Math.PI / 2 + 0.25, { act: 'grab', f: f / 0.7 });
  if (f < 1.5) { const [p, a] = walk(P, W, (f - 0.7) / 0.8); return stand(p[0], p[1], a, { act: 'carry', f: 1 }); }
  if (f < 2.0) return stand(W[0], W[1], look, { act: 'set', f: (f - 1.5) / 0.5 });
  if (f < 3.7) return stand(W[0], W[1], look, { act: 'weld', f: (f - 2) / 1.7 });
  if (f < 4.8) { const h = ((f - 3.7) / 1.1) * 3, r = h - Math.floor(h); return stand(W[0], W[1], look, { act: 'hammer', f: r, n: Math.floor(h) }); }
  const [p, a] = walk(W, P, (f - 4.8) / 0.8); return stand(p[0], p[1], a, { act: 'walk' });
}

/** A steel beam `l` px long lying across (x, y), square to angle a. */
function bsBeam(ctx, x, y, a, l, z) {
  const w = z * 0.05; ctx.save(); ctx.translate(x + z * 0.03, y + z * 0.045); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = 'rgba(10,8,5,0.28)'; ctx.fillRect(-l / 2, -w / 2, l, w); ctx.restore();
  ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
  ctx.fillStyle = '#5a2c1c'; ctx.fillRect(-l / 2, -w / 2, l, w); ctx.fillStyle = '#b3603f'; ctx.fillRect(-l / 2, -w / 2, l, w * 0.3); ctx.fillRect(-l / 2, w * 0.2, l, w * 0.3); ctx.fillStyle = 'rgba(255,215,190,0.6)'; ctx.fillRect(-l / 2, -w / 2, l, Math.max(0.6, w * 0.1)); ctx.restore();
}

/** The Worker's arm, tool and sparks over it, at (sx, sy). */
function bsWork(ctx, u, pose, sx, sy, z) {
  const act = pose.act; if (act === 'wait' || act === 'walk') return;
  const fc = pose.face, cx = Math.cos(fc), cy = Math.sin(fc), T = R.time, seed = u.id * 7.31, at = (f, l) => [sx + (cx * f - cy * l) * z, sy + (cy * f + cx * l) * z], [hx, hy] = at(0.08, 0);
  if (act === 'grab' || act === 'carry' || act === 'set') {
    const r = act === 'grab' ? 0.3 - 0.12 * smoothstep01((pose.f - 0.45) / 0.55) : act === 'carry' ? 0.18 : 0.18 + 0.16 * smoothstep01(pose.f), [x, y] = at(r, 0);
    if (act !== 'grab' || pose.f > 0.35) bsBeam(ctx, x, y, fc, z * 0.26, z);
    if (z >= 14) drawToolArm(ctx, hx, hy, x - cx * z * 0.03, y - cy * z * 0.03, z, 0.5);
    drawWorkTool(ctx, 'gripper', x, y, fc, z * 0.13); return;
  }
  if (act === 'hammer') { // three blows, sparks and a flash at each
    const k = pose.f, back = k < 0.55 ? smoothstep01(k / 0.55) : 1 - Math.pow(Math.min(1, (k - 0.55) / 0.13), 2), age = k > 0.68 ? (k - 0.68) / 0.32 : -1, l = (pose.n - 1) * 0.08, [x, y] = at(0.33 - 0.15 * back, l), [ix, iy] = at(0.38, l);
    bsBeam(ctx, ...at(0.36, 0), fc, z * 0.26, z);
    if (z >= 14) drawToolArm(ctx, hx, hy, x - cx * z * 0.05, y - cy * z * 0.05, z, 0.6); drawWorkTool(ctx, 'hammer', x, y, fc, z * 0.17);
    if (age >= 0) { harvGlow(ctx, ix, iy, z * 0.16, [255, 200, 120], 0.9 * (1 - age)); ctx.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = fc + Math.PI + (hash2(i, pose.n, u.id) - 0.5) * 2.6, d = age * (0.18 + 0.2 * hash2(pose.n, i, 4)) * z, d0 = Math.max(0, d - z * 0.05); workSpark(ctx, ix + Math.cos(a) * d0, iy + Math.sin(a) * d0 + age * age * z * 0.08, ix + Math.cos(a) * d, iy + Math.sin(a) * d + age * age * z * 0.12, age, z, true); } }
    return;
  }
  // welding along the beam it set
  const l = (pose.f - 0.5) * 0.22, [fx, fy] = at(0.35, l), fk = 0.6 + 0.4 * Math.sin(T * 40 + seed) * Math.sin(T * 23 + seed * 2);
  bsBeam(ctx, ...at(0.36, 0), fc, z * 0.26, z);
  const [s0x, s0y] = at(0.345, -0.11); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,150,60,0.85)'; ctx.lineWidth = Math.max(1, z * 0.014); ctx.beginPath(); ctx.moveTo(s0x, s0y); ctx.lineTo(fx, fy); ctx.stroke(); // (the seam behind it, still hot)
  if (z >= 14) drawToolArm(ctx, hx, hy, fx - cx * z * 0.07, fy - cy * z * 0.07, z, 0.5); drawWorkTool(ctx, 'torch', fx - cx * z * 0.06, fy - cy * z * 0.06, fc, z * 0.15);
  harvGlow(ctx, fx, fy, z * 0.34, [120, 170, 255], 0.4 * fk); harvGlow(ctx, fx, fy, z * 0.12, [235, 248, 255], fk);
  harvBits(14, 2.6, u.id, 63, (k, ph, born) => {
    const a = fc + Math.PI + (hash2(k, born, u.id) - 0.5) * 2.6, sp = 0.3 + 0.35 * hash2(born, k, 5), p0 = Math.max(0, ph - 0.07), g = (v) => [fx + Math.cos(a) * v * sp * z, fy + Math.sin(a) * v * sp * z + v * v * z * 0.3], [x0, y0] = g(p0), [x1, y1] = g(ph); workSpark(ctx, x0, y0, x1, y1, ph, z, ph > 0.3);
  });
  const pf = (T * 0.6 + seed) % 1; harvPuff(ctx, fx + Math.sin(pf * 5) * z * 0.04, fy - pf * z * 0.35, z * (0.04 + pf * 0.12), '210,215,225', 0.22 * (1 - pf));
}

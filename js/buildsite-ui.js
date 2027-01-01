'use strict';
/*
 * A building going up, drawn only (nothing here is in S): the building rises from its site as b.progress grows, its steel frame first and its
 * walls after it, with a scaffold in front and a crane that swings its beams in; and the Worker at it does a builder's jobs one after another
 * (bsPose, bsWork): it takes a beam off the pile, carries it round to a side, sets it, welds it and hammers it home. A Wall or a Gate goes up panel by
 * panel along its line (bsWall). Taken down, a building goes the same way back: walls off, then the frame, then the pile (bsDown). A damaged building has
 * holes in it, and a Worker mending it closes them one at a time with a new plate (bsMarks, bsFix).
 * Art: ART_GUIDE Batch 83 (site-base, crane-<load>-f<k>, scaf-<n>). Without it the site is drawn as before (drawSite, js/render.js).
 */
const BSITE = {
  cycle: 5.6,                       // s for one round of a Worker's jobs
  pile: [0.13, 0.4],                // where it stands at the pile of beams (tiles from the site's middle)
  spots: [[-0.4, 0.14], [0.4, 0.16], [-0.2, 0.42], [0.3, 0.42], [-0.4, 0.02], [0.4, 0.02], [0.03, 0.43]], // and at its work
  not: new Set(['wall', 'gate', 'ramp', 'magpylon', 'portal', 'sluice', 'saphead', 'sapexit', 'viaduct', 'ropeway', 'deck', 'earthwork', 'dropost', 'rod', 'mast', 'mdriver', 'pdome', 'torpturret', 'worklight', 'earpost', 'seismic', 'blastdoor']), // (no pad to stand on, or a shape of their own)
  line: new Set(['wall', 'gate']),  // built along a line instead (bsWall)
  fix: [[-0.55, -0.02], [0.24, 0.5], [0.55, -0.06], [-0.22, 0.5], [-0.55, -0.26], [0.55, -0.28], [0.02, 0.52]], // where a Worker stands to mend each hole (which is 0.36 of a tile ahead of it)
  fixEW: [[-0.28, 0.5], [0.03, 0.5], [0.3, 0.5]], fixNS: [[0.5, 0.26], [0.5, -0.04], [0.5, -0.3]], // (at a Wall or a Gate)
  down: 3.6,                        // s a building taken down takes to go
  skins: new Map(), at: new Map(), tops: {}, mend: new Map(), gone: new WeakMap(), bits: null,
};

/** The Worker at site b now, if it's building; else null. */
function bsBusy(b) { const u = b.builder ? getE(b.builder) : null; return u && !u.dead && u.busy && u.task && u.task.type === 'build' && u.task.phase === 'work' && u.task.site === b.id ? u : null; }

/** Pictures of the finished building (skin) and of its steel frame (lat), `n` px a tile, kept while they're wanted: { skin, lat, n, top }. */
function bsSkin(type, owner, s, b) {
  const n = Math.max(24, Math.min(320, Math.ceil((s * (R.dpr || 1)) / 16) * 16)), st = TOD.active ? TOD.state : null;
  const key = `${type}|${artTeam(owner)}|${n}|${st ? st.a + st.b + Math.round(st.f * 8) : ''}|${b.mdAxis || ''}${BSITE.line.has(type) ? bsJoins(type, owner, b) : ''}`;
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
  if (base && b && b.id && BSITE.line.has(type) && s >= 9) return bsWall(ctx, type, cx, cy, s, owner, b);
  if (!base || !b || !b.id || BSITE.not.has(type) || (BDEFS[type] || {}).foot || s < 9) return false;
  drawArt(ctx, base, cx, cy, s);
  const p = clamp(b.progress || 0, 0, 1), u = bsBusy(b);
  let q = BSITE.at.get(b.id);
  if (!q) { if (BSITE.at.size > 200) BSITE.at.clear(); BSITE.at.set(b.id, (q = { c: hash2(b.id, 3, 9) * 6, t: R.time })); }
  const dt = clamp(R.time - q.t, 0, 0.1); q.t = R.time; if (u) q.c += dt; else if (b.down) q.c += 6.5 - dt * 1.6; // (taken down: the crane's round the other way, and quicker)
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
  const wall = !!b && BSITE.line.has(b.type);
  if (!b || b.built || !artFor('site-base', b.owner) || (BSITE.not.has(b.type) && !wall) || u.type !== 'worker') return null;
  const off = [b.x + 0.5 - u.x, b.y + 0.5 - u.y], big = !!BDEFS[b.type].foot; if (big) off[0] = off[1] = 0;
  const stand = (x, y, face, o) => ({ kind: 'build', dx: off[0] + x, dy: off[1] + y, jit: 0, face, big, ...o });
  if (!u.busy) return stand(BSITE.pile[0], BSITE.pile[1], -Math.PI / 2, { act: 'wait' });
  const C = BSITE.cycle, q = R.time / C + hash2(u.id, 5, 2) * 9, c = Math.floor(q), f = (q - c) * C, S0 = wall ? (bsAlong(b.type, b.owner, b) === 'ns' ? [[0.4, 0.14], [0.42, -0.1], [0.4, 0.3]] : [[-0.28, 0.42], [0.03, 0.43], [0.3, 0.42]]) : BSITE.spots, at = (i) => S0[Math.floor(hash2(i, u.id, 77) * S0.length) % S0.length];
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
function bsBeamAt(ctx, x, y, a, l, z) {
  const w = z * 0.05; ctx.save(); ctx.translate(x + z * 0.03, y + z * 0.045); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = 'rgba(10,8,5,0.28)'; ctx.fillRect(-l / 2, -w / 2, l, w); ctx.restore();
  ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
  ctx.fillStyle = '#5a2c1c'; ctx.fillRect(-l / 2, -w / 2, l, w); ctx.fillStyle = '#b3603f'; ctx.fillRect(-l / 2, -w / 2, l, w * 0.3); ctx.fillRect(-l / 2, w * 0.2, l, w * 0.3); ctx.fillStyle = 'rgba(255,215,190,0.6)'; ctx.fillRect(-l / 2, -w / 2, l, Math.max(0.6, w * 0.1)); ctx.restore();
}

/** A steel plate, `l` px across, at (x, y). */
function bsPlate(ctx, x, y, l) {
  ctx.fillStyle = 'rgba(10,8,5,0.3)'; ctx.fillRect(x - l * 0.42, y - l * 0.3, l, l * 0.78); ctx.fillStyle = '#8b949d'; ctx.fillRect(x - l / 2, y - l * 0.39, l, l * 0.78);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(x - l / 2, y - l * 0.39, l, Math.max(0.6, l * 0.07)); ctx.fillStyle = 'rgba(20,24,30,0.4)'; ctx.fillRect(x - l / 2, y + l * 0.32, l, Math.max(0.6, l * 0.07));
}

/** The Worker's arm, tool and sparks over it, at (sx, sy). */
function bsWork(ctx, u, pose, sx, sy, z) {
  const act = pose.act, bsBeam = pose.plate ? (c, x, y) => { if (act !== 'weld' && act !== 'hammer') bsPlate(c, x, y, z * 0.15); } : bsBeamAt; if (act === 'wait' || act === 'walk') return;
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

/* ------------------------------------------------------------------ Walls and Gates going up */

/** What Wall or Gate b stands between, as a word: its picture depends on it. */
function bsJoins(type, owner, b) {
  const f = (x, y) => { const n = barrierAt(b.x + x, b.y + y, owner); return n ? (n.type === 'gate' ? gateLane(n) : 'w') : '-'; };
  return f(0, -1) + f(1, 0) + f(0, 1) + f(-1, 0) + (type === 'gate' ? gateLane({ x: b.x, y: b.y, owner }) : bsAlong(type, owner, b)) + ((b.x + b.y) & 1) + (ART['gate-ew-closed@0'] && ART['gate-ns-closed@0'] && ART['wall-hub-ew@0'] && ART['wall-n@0'] ? '' : '?'); // (?: some of its pictures aren't in yet)
}
/** Which way Wall or Gate b runs: 'ns', or 'ew' (a corner too). */
function bsAlong(type, owner, b) {
  if (type === 'gate') return gateLane({ x: b.x, y: b.y, owner }) === 'h' ? 'ns' : 'ew';
  const at = (x, y) => !!barrierAt(b.x + x, b.y + y, owner), n = at(0, -1) + at(0, 1), e = at(1, 0) + at(-1, 0); if (n || e) return n > e ? 'ns' : 'ew';
  const shut = (x, y) => { const i = b.x + x, j = b.y + y; if (!inMap(i, j)) return 1; const t = tIdx(i, j); return S.bAt[t] || !walkable(t) || !canStep(tIdx(b.x, b.y), t) ? 1 : 0; }; // (as drawBarrierArt has a Wall on its own)
  return shut(0, -1) + shut(0, 1) > shut(-1, 0) + shut(1, 0) ? 'ns' : 'ew';
}
/** Draw Wall or Gate site b: a footing, then its panels let down on cables one after another along the line, each bolted in with a flash. */
function bsWall(ctx, type, cx, cy, s, owner, b) {
  const p = clamp(b.progress || 0, 0, 1), ns = bsAlong(type, owner, b) === 'ns', e = bsSkin(type, owner, s, b), n = e.n, k = s / n, X = cx - s * 0.9, Y = cy - s * 1.4, ga = ctx.globalAlpha, dark = TOD.active ? TOD.state.headlights || 0 : 0;
  { // the footing: a trench with wet concrete in it, and a peg with a string at each end
    const w = s * 0.3, l = s * 0.98, x = ns ? cx - w / 2 : cx - l / 2, y = ns ? cy - l / 2 : cy - w * 0.2, W = ns ? w : l, H = ns ? l : w, c = (v) => Math.round(v * (1 - 0.6 * dark));
    ctx.fillStyle = 'rgba(40,28,18,0.45)'; roundRect(ctx, x - s * 0.03, y - s * 0.03, W + s * 0.06, H + s * 0.06, s * 0.05); ctx.fill();
    ctx.fillStyle = `rgb(${c(122)},${c(122)},${c(118)})`; roundRect(ctx, x, y, W, H, s * 0.03); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y, W, Math.max(0.6, s * 0.02));
    ctx.fillStyle = `rgb(${c(120)},${c(66)},${c(44)})`; for (let i = 0; i < 6; i++) { const q = (i + 0.5) / 6; ctx.fillRect((ns ? cx - w * 0.22 + (i % 2) * w * 0.4 : x + q * W) - s * 0.01, (ns ? y + q * H : y + w * (0.3 + 0.35 * (i % 2))) - s * 0.09, Math.max(0.8, s * 0.02), s * 0.09); } // (the steel it stands on)
  }
  const N = 3, busy = !!bsBusy(b) || !!b.down, C = e.skin.width, a0 = 0.32 * n, a1 = 1.48 * n; // (px of the picture the wall lies in, across or down)
  // Part i of the finished picture, moved `up` tiles: a column of it, or for one that runs away from the viewer a row (with all that stands up behind it for the first).
  const part = (i, up) => {
    const f0 = i / N, f1 = (i + 1) / N;
    if (ns) { const y0 = i ? (0.72 + f0) * n : 0, y1 = i === N - 1 ? e.skin.height : (0.72 + f1) * n; ctx.drawImage(e.skin, 0, y0, C, y1 - y0, X, Y + y0 * k - up * s, C * k, (y1 - y0) * k); return [cx, Y + ((y0 || 0.7 * n) + 0.05 * n) * k - up * s]; }
    const x0 = i ? a0 + (a1 - a0) * f0 : 0, x1 = i === N - 1 ? C : a0 + (a1 - a0) * f1; ctx.drawImage(e.skin, x0, 0, x1 - x0, e.skin.height, X + x0 * k, Y - up * s, (x1 - x0) * k, e.skin.height * k); return [X + (a0 + (a1 - a0) * (f0 + f1) / 2) * k, cy - s * 0.3 - up * s];
  };
  for (let i = 0; i < N; i++) {
    const g = clamp((p - 0.08 - i * 0.3) / 0.3, 0, 1); if (g <= 0) continue;
    const d = clamp(g / 0.6, 0, 1), up = 0.75 * (1 - smoothstep01(d));
    ctx.globalAlpha = ga * Math.min(1, d * 4); const [x, y] = part(i, up);
    if (d < 1) { // (on its two cables, from a hook overhead)
      const hy = y - s * 0.42; ctx.strokeStyle = 'rgba(28,30,36,0.85)'; ctx.lineWidth = Math.max(0.8, s * 0.014); ctx.beginPath(); ctx.moveTo(x - s * 0.11, y); ctx.lineTo(x, hy); ctx.lineTo(x + s * 0.11, y); ctx.moveTo(x, hy); ctx.lineTo(x, hy - s * 0.5); ctx.stroke();
      ctx.fillStyle = `rgb(${Math.round(217 * (1 - 0.7 * dark))},${Math.round(164 * (1 - 0.7 * dark))},${Math.round(39 + 6 * dark)})`; ctx.fillRect(x - s * 0.03, hy - s * 0.05, s * 0.06, s * 0.07);
    } else if (g < 1 && busy) for (const v of [-1, 1]) { const h = clamp((g - 0.62) / 0.3 * 2 - (v > 0 ? 1 : 0), 0, 1); if (h > 0 && h < 1) harvGlow(ctx, ns ? cx + s * 0.12 : x + v * s * 0.13, y + s * (ns ? 0.12 + 0.12 * v : 0.34), s * 0.15, [255, 205, 130], 0.9 * (1 - h)); } // (bolted down, a flash at each end)
  }
  ctx.globalAlpha = ga;
  return true;
}

/* ------------------------------------------------------------------ Taken down */

/** Has a building of this kind pictures of its own for being taken down? (js/world.js collapseFx: how long it shows) */
function bsCan(type) { const D = BDEFS[type] || {}; return !!ART['site-base@0'] && (BSITE.line.has(type) || (!BSITE.not.has(type) && !D.foot)); }
/** The building of effect f, taken down on purpose: its walls lifted off, its frame unbolted, the pile carted away. False: drawn as before (it sinks). */
function bsDown(ctx, f, x, y, z) {
  if (f.burn || !(f.life > 3) || !bsCan(f.btype) || z < 9) return false;
  const i = Math.floor(f.x), j = Math.floor(f.y), k = clamp(f.t / f.life, 0, 1); if (!inMap(i, j)) return false;
  if (S.bAt[tIdx(i, j)]) return true; // (something else is there already)
  let b = BSITE.gone.get(f); if (!b) BSITE.gone.set(f, (b = { id: -1 - f.tick * 4096 - tIdx(i, j), x: i, y: j, type: f.btype, owner: f.owner, down: true }));
  b.progress = 0.99 * (1 - smoothstep01(clamp(k / 0.84, 0, 1)));
  const ga = ctx.globalAlpha; ctx.globalAlpha = ga * clamp((1 - k) / 0.12, 0, 1); bsSite(ctx, f.btype, x, y, z, f.owner, b); ctx.globalAlpha = ga;
  return true;
}

/* ------------------------------------------------------------------ Holes, and mending them */

/** Pictures of a hole blown in a wall (three) and of the plate that closes it, 48 px. */
function bsBits() {
  if (BSITE.bits) return BSITE.bits;
  const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); g.translate(24, 24); draw(g); return c; };
  const hole = (v) => mk((g) => {
    const h = g.createRadialGradient(0, 0, 6, 0, 0, 23); h.addColorStop(0, 'rgba(14,10,8,0.85)'); h.addColorStop(0.55, 'rgba(22,16,12,0.42)'); h.addColorStop(1, 'rgba(22,16,12,0)'); g.fillStyle = h; g.fillRect(-24, -24, 48, 48);
    const ring = (r, dy) => { g.beginPath(); for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2, d = r * (0.72 + 0.5 * hash2(i, v, 31)); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d * 0.85 + dy); } g.closePath(); };
    ring(12.5, 0.8); g.fillStyle = '#8d8f90'; g.fill(); ring(11.4, 0); g.fillStyle = '#17120f'; g.fill(); g.save(); g.clip(); g.strokeStyle = '#5b3324'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-14, -3 + v); g.lineTo(14, 1 + v); g.moveTo(-3 + v * 2, -14); g.lineTo(-1 + v * 2, 14); g.stroke(); g.restore(); // (the steel shows in it)
  });
  const plate = mk((g) => { g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(-14, -11, 31, 27); g.fillStyle = '#98a1aa'; g.fillRect(-16, -13.5, 32, 27); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(-16, -13.5, 32, 2); g.fillStyle = 'rgba(20,24,30,0.45)'; g.fillRect(-16, 11.5, 32, 2); g.fillStyle = '#4e555d'; for (const x of [-12, 12]) for (const y of [-9.5, 9]) { g.beginPath(); g.arc(x, y, 1.9, 0, 7); g.fill(); } });
  const H = [hole(0), hole(1), hole(2)], night = H.map((h) => mk((g) => { g.drawImage(h, -24, -24); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(6,10,26,0.42)'; g.fillRect(-24, -24, 48, 48); }));
  return (BSITE.bits = { hole: H, night, plate });
}
/** The places a Worker mends building b from (BSITE.fix; a Wall's or a Gate's lie along it). */
function bsSpots(b) { return !BSITE.line.has(b.type) ? BSITE.fix : bsAlong(b.type, b.owner, b) === 'ns' ? BSITE.fixNS : BSITE.fixEW; }
/** How many holes building b can have: a few seconds' mending each, so 2 to as many as it has places for. */
function bsMost(b) { return clamp(Math.round(armorMax(b) / FIX_RATE / 3.5), 2, BSITE.line.has(b.type) ? 3 : BSITE.fix.length); }
/** How many it has now. */
function bsHoles(b) { const m = 1 - b.armor / armorMax(b), n = bsMost(b); return m > 0.12 ? Math.min(n, Math.ceil(m * n)) : 0; }
/** Which of its places (bsSpots) hole n (0 is the last to be mended) of building b is. */
function bsHoleAt(b, n) { const N = BSITE.line.has(b.type) ? 3 : BSITE.fix.length; return (n + (b.id % N)) % N; }
/** Can building b show holes and be mended at them? */
function bsMends(b) { return !!b.built && b.armor !== undefined && b.type !== 'lander' && (BSITE.line.has(b.type) || !BSITE.not.has(b.type)) && !BDEFS[b.type].foot && !BDEFS[b.type].mega && !b.sunk; }

/** Over building b's picture: its holes, the new plates of a repair going on, and a scaffold in front if it was badly hurt. */
function bsMarks(ctx, cx, cy, s, b) {
  if (s < 16 || !b.id || !bsMends(b)) return;
  let M = BSITE.mend.get(b.id); const n = bsHoles(b);
  if (!n && !M) return;
  if (M && (M.of !== S || R.time < M.t)) { BSITE.mend.delete(b.id); M = null; }
  const B = bsBits(), dark = TOD.active ? 0.55 * (TOD.state.headlights || 0) : 0, l = s * 0.24, ga = ctx.globalAlpha, F = bsSpots(b), spot = (i) => { const [x, y] = F[i]; return Math.abs(x) > 0.4 ? [cx + (x - Math.sign(x) * 0.36) * s, cy + y * s] : [cx + x * s, cy + (y - 0.36) * s]; };
  const old = M ? clamp((M.t + 6 - R.time) / 2, 0, 1) : 0; // (a while after the Worker has left, the plates are painted over)
  if (M && old <= 0) { BSITE.mend.delete(b.id); M = null; }
  for (let k = 0; k < n; k++) { const i = bsHoleAt(b, k), [x, y] = spot(i); ctx.drawImage((dark > 0.3 ? B.night : B.hole)[i % 3], x - l / 2, y - l / 2, l, l); }
  if (!M) return;
  for (let k = n; k < M.n; k++) {
    const [x, y] = spot(bsHoleAt(b, k)), at = M.at[k] || (M.at[k] = R.time), hot = clamp(1 - (R.time - at) / 2.5, 0, 1); ctx.globalAlpha = ga * old; ctx.drawImage(B.plate, x - l / 2, y - l / 2, l, l);
    if (dark > 0.02) { ctx.fillStyle = `rgba(6,10,26,${dark})`; ctx.fillRect(x - l * 0.33, y - l * 0.28, l * 0.67, l * 0.56); }
    if (hot > 0) { ctx.strokeStyle = `rgba(255,150,60,${0.9 * hot})`; ctx.lineWidth = Math.max(1, s * 0.012); ctx.strokeRect(x - l * 0.33, y - l * 0.28, l * 0.67, l * 0.56); } // (its seam, still hot)
    ctx.globalAlpha = ga;
  }
  if (M.scaf && !BSITE.line.has(b.type)) {
    if (BSITE.tops[b.type] === undefined) bsSkin(b.type, b.owner, s, b);
    const a = ART['scaf-' + (BSITE.tops[b.type] > 0.45 ? 3 : 2)], up = clamp((R.time - M.t0) / 0.6, 0, 1) * clamp((M.t + 1.2 - R.time) / 0.8, 0, 1);
    if (a && up > 0) { ctx.globalAlpha = ga * up; drawArt(ctx, a, cx, cy, s); ctx.globalAlpha = ga; }
  }
}

/** Where the Worker mending building b stands, and what it does: at one hole till it is closed, then on to the next. Null: mended the plain way. */
function bsFix(u, t) {
  const b = getE(t.bld); if (!b || u.type !== 'worker' || !(b.fixLeft > 0) || !bsMends(b) || !ART['site-base@0']) return null;
  let M = BSITE.mend.get(b.id); const n = bsHoles(b), T = R.time;
  if (!M || M.of !== S || T < M.t || T - M.t > 6) { if (BSITE.mend.size > 200) BSITE.mend.clear(); BSITE.mend.set(b.id, (M = { of: S, t0: T, n, at: {}, scaf: b.armor < armorMax(b) * 0.5, u: 0 })); }
  M.t = T; M.n = Math.max(M.n, n);
  const k = Math.max(0, n - 1), i = bsHoleAt(b, k), off = [b.x + 0.5 - u.x, b.y + 0.5 - u.y], F = bsSpots(b);
  if (M.u !== u.id) { M.u = u.id; M.i = i; M.walk = T - 9; }
  if (M.i !== i) { M.from = M.pos || F[i]; M.i = i; M.walk = T; } // (from where it is now, even half way to another)
  const [x, y] = F[i], face = Math.abs(x) > 0.4 ? (x < 0 ? 0 : Math.PI) : -Math.PI / 2, w = (T - M.walk) / 0.8;
  const stand = (px, py, f, o) => ({ kind: 'build', plate: 1, dx: off[0] + px, dy: off[1] + py, jit: 0, face: f, ...o });
  M.pos = [x, y];
  if (w < 1) { // round the corner of it, with the next plate
    const A = M.from, P = [A]; if (Math.abs(A[0]) > 0.4) P.push([A[0], 0.5]); if (Math.abs(x) > 0.4) P.push([x, 0.5]); P.push([x, y]);
    const L = P.slice(1).map((q, m) => Math.hypot(q[0] - P[m][0], q[1] - P[m][1])), all = L.reduce((a, c) => a + c, 0) || 1; let d = smoothstep01(w) * all, m = 0; while (m < L.length - 1 && d > L[m]) d -= L[m++];
    const v = L[m] ? d / L[m] : 1; M.pos = [P[m][0] + (P[m + 1][0] - P[m][0]) * v, P[m][1] + (P[m + 1][1] - P[m][1]) * v]; return stand(M.pos[0], M.pos[1], Math.atan2(P[m + 1][1] - P[m][1], P[m + 1][0] - P[m][0]), { act: 'carry', f: 1 });
  }
  const c = Math.max(0, T - M.walk - 0.8), f = c % 3.4;
  if (c < 0.4) return stand(x, y, face, { act: 'set', f: c / 0.4 });
  if (f < 2.2) return stand(x, y, face, { act: 'weld', f: f / 2.2 });
  const h = ((f - 2.2) / 1.2) * 3; return stand(x, y, face, { act: 'hammer', f: h - Math.floor(h), n: Math.floor(h) });
}

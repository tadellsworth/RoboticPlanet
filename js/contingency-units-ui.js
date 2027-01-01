'use strict';
/*
 * Terrafall: the four special units on screen (CONTINGENCY.md, Special units; the rules: js/contingency-units.js). Drawing
 * and panels only: nothing here changes the game.
 *
 * js/render.js calls drawSpecial and drawTossed (from drawBot), drawSpecialGround (under the robots) and drawSpecialAir
 * (over them); js/ui.js puts contUnitBlock on the Bot Foundry's panel, contUnitRows and contUnitDoing on a unit's own;
 * contBarTick (js/contingency-battle.js) keeps the unit's button beside the cards (contUnitBar).
 */

/** How each is drawn: its size (tiles across its picture), its lamps (from its middle, in its picture's widths), its accent light and where that sits. */
const SP_LOOK = {
  quartermaster: { size: 1.08, front: 0.3, wide: 0.17, glow: '#ffb35a', at: -0.15 },
  crucible: { size: 1.08, front: 0.24, wide: 0.21, glow: '#ff8a2a', at: 0.02, jaw: 0.3, slot: -0.27, tray: -0.352 },
  rainmaker: { size: 1.08, front: 0.15, wide: 0.115, glow: '#58e6d8', at: -0.158 },
  landbeacon: { size: 1.12, front: 0.335, wide: 0.035, glow: '#b98cff', at: 0 },
};
/** Kept between frames: which way each Rainmaker's gun points (it turns to its target), and when each robot was last seen knocked over. */
const SPU = { aim: new Map(), wet: new Map() };

/** Is unit u selected, or open in a panel? */
function spPicked(u) { return typeof UI !== 'undefined' && ((UI.selSet && UI.selSet.has(u.id)) || UI.selBot === u.id); }

/** Special unit u at (x, y), z pixels a tile. */
function drawSpecial(ctx, u, x, y, z) {
  const K = SP_LOOK[u.type], size = z * K.size, art = driveFrame(u), face = u.type === 'rainmaker' ? spAim(u) : u.face || 0, f0 = u.face;
  u.face = face; // (only while these are drawn, and put back whatever happens: it is part of the game)
  try {
    drawBotShadow(ctx, u, x, y, size * 0.44, size * 0.3);
    if (art) { drawArt(ctx, art, x, y, size, face); botWorkLights(ctx, u, art, x, y, size, face); drawDriveOverlays(ctx, u, x, y, size); } else spHull(ctx, u, x, y, size, K);
  } finally { u.face = f0; }
  const c = Math.cos(face), s = Math.sin(face), gx = x + c * size * K.at, gy = y + s * size * K.at, night = TOD.active ? TOD.state.headlights : 0, q = u.sp || {};
  if (night > 0.02) spLamps(ctx, x, y, size, face, K, night);
  if (u.type === 'crucible') {
    // the slit of fire down its roof and the throat behind the jaw: a slow swell, brighter with metal in it, white hot while it pours
    const n = contSpSee(u.owner)[CSP.melted], a = q.pour ? 0.6 + 0.2 * Math.sin(R.time * 22) : 0.12 + 0.12 * Math.min(2, n) + 0.06 * Math.sin(R.time * 2.3 + u.id), on = (p) => [x + c * size * p, y + s * size * p];
    for (const p of [-0.12, 0.08, K.jaw]) { const [px, py] = on(p); fxGlow(ctx, px, py, size * (q.pour ? 0.24 : 0.19), q.pour ? '#ffd27a' : K.glow, a); }
    fxGround(ctx, gx, gy, size * 1.05, K.glow, 0.45 + (q.pour ? 0.4 : 0));
    if (q.pour) { // (out of the back onto the tray, where the warbot sets)
      const k = clamp(1 - (q.pour - S.time) / CONT_UNITS.crucible.pour, 0, 1), [ax, ay] = on(K.slot), [bx, by] = on(K.slot + (K.tray - K.slot) * Math.min(1, k * 2.5));
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#ffb14a'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, size * 0.05); ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.restore();
      const [tx, ty] = on(K.tray); fxGlow(ctx, tx, ty, size * (0.1 + 0.16 * k), '#ffc46a', 0.4 + 0.5 * k);
    }
  } else if (u.type === 'landbeacon') {
    const C = S.contingency, on = C && (C.calls || []).some((k) => k[0] === u.owner), p = 0.5 + 0.5 * Math.sin(R.time * (on ? 9 : 2.6) + u.id);
    fxGlow(ctx, gx, gy, size * (0.26 + 0.1 * p), K.glow, 0.3 + 0.35 * p + (on ? 0.25 : 0));
    fxGround(ctx, gx, gy, size * (1 + 0.2 * p), K.glow, 0.4 + 0.3 * p);
  } else fxGround(ctx, gx, gy, size * 0.75, u.type === 'rainmaker' ? PLAYER_COLORS[u.owner] : K.glow, 0.4);
}
/**
 * Its headlights at dusk and night: the same soft beams as the other robots' (the worker's picture, drawHeadlights), one from
 * each of its two lamps: the picture's upper half is the left lamp's, its lower half the right's (SP_BEAM: where they shine from in it).
 */
const SP_BEAM = { x: 239 / 384, y: 175 / 384, size: 2.2 };
function spLamps(ctx, x, y, size, a, K, night) {
  const img = TOD.shared['worker-headlights'];
  if (img) {
    const n = img.width, L = size * SP_BEAM.size;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= night;
    ctx.drawImage(img, 0, 0, n, n / 2, K.front * size - SP_BEAM.x * L, -K.wide * size - SP_BEAM.y * L, L, L / 2);
    ctx.drawImage(img, 0, n / 2, n, n / 2, K.front * size - SP_BEAM.x * L, K.wide * size - (0.5 - SP_BEAM.y) * L, L, L / 2);
    ctx.restore();
  }
  const c = Math.cos(a), s = Math.sin(a);
  for (const w of [-K.wide, K.wide]) fxGlow(ctx, x + c * size * K.front - s * size * w, y + s * size * K.front + c * size * w, size * 0.05, '#f0f5ff', night * 0.9);
}
/** Which way Rainmaker u is drawn facing: at what it's soaking, while it works; else the way it drives. */
function spAim(u) {
  const q = u.sp || {}, want = q.aim !== undefined && S.time < q.at + 0.8 ? q.aim : u.face || 0, m = SPU.aim.get(u.id);
  if (SPU.aim.size > 40) SPU.aim.clear();
  if (!m || Math.abs(R.time - m.t) > 1) { SPU.aim.set(u.id, { a: want, t: R.time }); return want; }
  m.a += wrapAngle(want - m.a) * (1 - Math.exp(-(R.time - m.t) * 9)); m.t = R.time;
  return m.a;
}
/** A special unit drawn in code, while its art loads: a gunmetal hull with its team's strips and its own light. */
function spHull(ctx, u, x, y, size, K) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(u.face || 0);
  const L = size * 0.78, W = size * 0.5;
  ctx.fillStyle = '#17191d'; for (const k of [-1, 1]) { roundRect(ctx, -L / 2, k > 0 ? W * 0.3 : -W * 0.62, L, W * 0.32, size * 0.04); ctx.fill(); }
  ctx.fillStyle = '#3f464e'; roundRect(ctx, -L * 0.46, -W * 0.42, L * 0.94, W * 0.84, size * 0.05); ctx.fill();
  ctx.fillStyle = PLAYER_COLORS[u.owner]; for (const k of [-1, 1]) ctx.fillRect(-L * 0.3, k * W * 0.36 - size * 0.012, L * 0.6, size * 0.024);
  ctx.fillStyle = K.glow; ctx.beginPath(); ctx.arc(size * K.at, 0, size * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/**
 * A robot a Rainmaker's jet knocked over (u.toss): spun up into the air, down on its back, and righting itself at the end.
 * Called from drawBot, which draws the robot itself again from in here, turned. False when it's drawn already.
 */
let spIn = false;
function drawTossed(ctx, u, x, y, z) {
  if (spIn) return false;
  const X = CONT_UNITS.rainmaker, t = S.time - u.toss[4], k = clamp(t / X.fly, 0, 1), up = clamp((X.fly + X.down - t) / 0.3, 0, 1), way = hash2(u.id, Math.round(u.toss[4] * 10), 61) < 0.5 ? -1 : 1;
  const h = Math.sin(k * Math.PI) * 0.6 * z, a = way * (Math.PI * 0.85 + 0.5 * hash2(u.id, 7, 62)) * k * up;
  SPU.wet.set(u.id, S.time);
  if (h > 1) { ctx.fillStyle = `rgba(10,8,14,${0.3 * (1 - 0.5 * h / z)})`; ctx.beginPath(); ctx.ellipse(x + h * 0.3, y + h * 0.35 + z * 0.05, z * 0.22, z * 0.15, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.save(); ctx.translate(x, y - h); ctx.rotate(a); ctx.scale(1, 1 - 0.28 * k * up);
  const f = u.face, g = u.drive, cl = R.clean; u.drive = 0; R.clean = 2; // (its bars after it, upright)
  spIn = true; try { drawBot(ctx, u, 0, 0, z); } finally { spIn = false; u.face = f; u.drive = g; R.clean = cl; }
  ctx.restore();
  botBars(ctx, u, x, y - h, z);
  if (k >= 1) spDrips(ctx, u, x, y, z, 0.8);
  return true;
}
/** Water running off a robot: a few drops falling round it. */
function spDrips(ctx, u, x, y, z, a) {
  ctx.save(); ctx.fillStyle = '#a9ecf2';
  for (let n = 0; n < 4; n++) {
    const p = (R.time * 1.7 + hash2(u.id, n, 63)) % 1, w = hash2(n, u.id, 64) - 0.5;
    ctx.globalAlpha = a * (1 - p);
    ctx.beginPath(); ctx.arc(x + w * z * 0.5, y - z * 0.1 + p * z * 0.26, Math.max(0.8, z * 0.022), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Under the robots: the wet ground a jet leaves, how far a unit reaches, and where warbots are about to land. */
function drawSpecialGround(ctx, ox, oy, z, inView) {
  const C = S.contingency;
  if (!C || !C.cs) return;
  for (const f of S.fx) {
    if (f.type !== 'puddle' || f.t < 0 || !inView(f.x, f.y, 2)) continue;
    const k = f.t / f.life, x = ox + f.x * z, y = oy + f.y * z, r = z * (0.45 + 0.55 * Math.min(1, f.t / 0.5)) * (f.r || 1), a = Math.min(1, (1 - k) * 1.6);
    ctx.save(); ctx.globalAlpha = 0.34 * a; ctx.fillStyle = '#16242c';
    ctx.beginPath();
    for (let n = 0; n <= 18; n++) { const g = (n / 18) * Math.PI * 2, w = 0.8 + 0.3 * hash2(n % 18, Math.floor(f.seed * 997), 65); ctx.lineTo(x + Math.cos(g) * r * w, y + Math.sin(g) * r * w * 0.72); }
    ctx.fill();
    ctx.globalAlpha = 0.3 * a; ctx.strokeStyle = fxDim('#bfeef2'); ctx.lineWidth = Math.max(0.8, z * 0.025); // (a glint of sky on it)
    ctx.beginPath(); ctx.ellipse(x - r * 0.2, y - r * 0.16, r * 0.38, r * 0.17, -0.3, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
    ctx.restore();
  }
  if (!R.clean) for (const u of S.bots) {
    if (u.dead || u.inside || !BOTS[u.type].special) continue;
    const X = CONT_UNITS[u.type], r = X.r || (u.type === 'rainmaker' ? X.reach : 0), on = spPicked(u);
    if (!r || !(on || (u.type === 'quartermaster' && u.owner === ME)) || !inView(u.x, u.y, r + 1)) continue;
    ctx.save(); ctx.globalAlpha = on ? 0.75 : 0.22; ctx.strokeStyle = CONT_CS_COLORS[X.cs]; ctx.lineWidth = Math.max(1, z * 0.035); ctx.setLineDash([z * 0.22, z * 0.16]);
    ctx.beginPath(); ctx.arc(ox + u.x * z, oy + u.y * z, r * z, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  for (const c of C.calls || []) {
    const [p, when, cx, cy] = c, left = Math.max(0, when - S.time), k = clamp(1 - left / CONT_UNITS.landbeacon.warn, 0, 1);
    if (!inView(cx, cy, 3)) continue;
    const x = ox + cx * z, y = oy + cy * z, col = PLAYER_COLORS[p];
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.2, z * 0.035);
    ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(x, y, z * 1.5, 0, Math.PI * 2); ctx.stroke(); // (where they land, and a ring closing on it)
    ctx.globalAlpha = 0.5 + 0.4 * k; ctx.lineWidth = Math.max(1, z * 0.04); ctx.beginPath(); ctx.arc(x, y, z * (0.35 + 2.6 * (1 - k)), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    fxGround(ctx, x, y, z * 2.4, '#b98cff', 0.7);
  }
}

/** Over the robots: jets of water, metal flying into a Crucible, the column of light where warbots land, robots still dripping. */
function drawSpecialAir(ctx, ox, oy, z, inView) {
  const C = S.contingency;
  if (!C || !C.cs) return;
  if (SPU.wet.size) for (const [id, t] of SPU.wet) {
    const u = getE(id);
    if (!u || u.dead || S.time - t > CONT_UNITS.rainmaker.dry || S.time < t) { SPU.wet.delete(id); continue; }
    if (!u.toss && !u.inside && inView(u.x, u.y, 1)) spDrips(ctx, u, ox + u.x * z, oy + u.y * z, z, 0.7);
  }
  for (const f of S.fx) {
    if (f.t < 0 || (f.type !== 'rainjet' && f.type !== 'meltin') || !(inView(f.x, f.y, 3) || inView(f.x2, f.y2, 3))) continue;
    if (f.type === 'rainjet') spJet(ctx, f, ox, oy, z); else spMelt(ctx, f, ox, oy, z);
  }
  for (const c of C.calls || []) {
    const [p, when, cx, cy, n] = c, left = Math.max(0, when - S.time);
    if (!inView(cx, cy, 9)) continue;
    const x = ox + cx * z, y = oy + cy * z, H = z * 7, w = z * (0.5 + 0.06 * Math.sin(R.time * 5)), on = Math.min(1, (CONT_UNITS.landbeacon.warn - left) / 0.8);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [m, a, col] of [[1, 0.3, '#8d5cff'], [0.38, 0.55, '#e4d4ff']]) {
      const g = ctx.createLinearGradient(0, y, 0, y - H);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = a * on; ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - w * m * 0.7, y - H); ctx.lineTo(x + w * m * 0.7, y - H); ctx.lineTo(x + w * m, y); ctx.ellipse(x, y, w * m, w * m * 0.5, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); // (its foot round on the ground)
    }
    if (left < 1.1) for (let q = 0; q < n; q++) { // (the pods, down the column at the last)
      const a = (q / n) * Math.PI * 2 + 0.5, k = clamp(1 - (left - 0.08 * q) / 1, 0, 1), px = x + Math.cos(a) * z * 0.8 * k, py = y + Math.sin(a) * z * 0.6 * k - (1 - k) * (1 - k * 0.4) * H;
      ctx.globalAlpha = 0.9; ctx.strokeStyle = '#fff3d8'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, z * 0.09);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - z * 0.8 * (1 - k * 0.6)); ctx.stroke();
      fxGlow(ctx, px, py, z * 0.3, '#ffcf8a', 0.8);
    }
    ctx.restore();
    fxGlow(ctx, x, y, z * 0.9, '#b98cff', 0.55 * on);
    if (!R.clean && z >= 16) {
      ctx.save(); ctx.font = `700 ${Math.max(12, z * 0.36)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3; ctx.fillStyle = PLAYER_COLORS[p];
      const s = `${Math.ceil(left)}s`; ctx.strokeText(s, x, y + z * 2); ctx.fillText(s, x, y + z * 2); ctx.restore();
    }
  }
}
/** One jet: the water leaving the nozzle in a high arc, coming down in a burst, and its tail following. */
function spJet(ctx, f, ox, oy, z) {
  const k = f.t / f.life, a = Math.atan2(f.y2 - f.y, f.x2 - f.x), n0 = 0.48; // (from the nozzle's mouth)
  const x0 = f.x + Math.cos(a) * n0, y0 = f.y + Math.sin(a) * n0, L = Math.hypot(f.x2 - x0, f.y2 - y0), head = clamp(k / 0.35, 0, 1), tail = clamp((k - 0.45) / 0.45, 0, 1);
  const at = (p) => [ox + (x0 + (f.x2 - x0) * p) * z, oy + (y0 + (f.y2 - y0) * p) * z - Math.sin(p * Math.PI) * Math.min(0.9, 0.24 * L) * z];
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (tail < head) {
    // (a ribbon of water: thin at its tail, thick where it's going, with a white core)
    const N = 14, pts = []; for (let n = 0; n <= N; n++) pts.push(at(tail + (head - tail) * (n / N)));
    for (const [w, al, col] of [[0.17, 0.3, '#7fd6e2'], [0.1, 0.6, '#bdf0f4'], [0.04, 0.95, '#ffffff']]) {
      ctx.globalAlpha = al; ctx.fillStyle = fxDim(col); ctx.beginPath();
      for (const side of [1, -1]) for (let i = 0; i <= N; i++) {
        const n = side > 0 ? i : N - i, p = pts[n], q = pts[Math.min(N, n + 1)], o = pts[Math.max(0, n - 1)], d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
        const h = z * w * side * (0.2 + 0.8 * Math.sqrt(n / N)) * (0.85 + 0.3 * hash2(n, Math.floor(f.x * 53), 71));
        ctx.lineTo(p[0] - ((q[1] - o[1]) / d) * h, p[1] + ((q[0] - o[0]) / d) * h);
      }
      ctx.closePath(); ctx.fill();
      const e = pts[N]; ctx.beginPath(); ctx.arc(e[0], e[1], z * w, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = fxDim('#d8f7f9'); // (spray falling away from under it)
    for (let n = 0; n < 16; n++) {
      const p = tail + (head - tail) * hash2(n, Math.floor(f.x * 97), 66), [x, y] = at(p), d = ((R.time * 2.2 + hash2(n, 3, 67)) % 1);
      ctx.globalAlpha = 0.6 * (1 - d); ctx.beginPath(); ctx.arc(x + (hash2(n, 5, 68) - 0.5) * z * 0.4, y + d * z * 0.45, Math.max(0.8, z * 0.03), 0, Math.PI * 2); ctx.fill();
    }
  }
  if (head >= 1) { // the burst where it comes down
    const b = clamp((k - 0.35) / 0.65, 0, 1), x = ox + f.x2 * z, y = oy + f.y2 * z;
    ctx.globalAlpha = 0.7 * (1 - b); ctx.strokeStyle = fxDim('#d8f7f9'); ctx.lineWidth = Math.max(1, z * 0.09 * (1 - b));
    ctx.beginPath(); ctx.ellipse(x, y, z * (0.3 + 0.9 * b), z * (0.2 + 0.62 * b), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = fxDim('#eafcfd');
    for (let n = 0; n < 18; n++) {
      const g = (n / 18) * Math.PI * 2, d = z * (0.25 + 0.95 * b * (0.6 + 0.6 * hash2(n, 9, 69)));
      ctx.globalAlpha = 0.85 * (1 - b); ctx.beginPath(); ctx.arc(x + Math.cos(g) * d, y + Math.sin(g) * d * 0.7 - Math.sin(b * Math.PI) * z * 0.45, Math.max(1, z * 0.045 * (1 - 0.5 * b)), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
/** What's left of a robot flying into a Crucible's jaw, white hot as it goes in. */
function spMelt(ctx, f, ox, oy, z) {
  const k = f.t / f.life, u = S.bots.find((v) => v.type === 'crucible' && !v.dead && dist2(v.x, v.y, f.x2, f.y2) < 1), J = SP_LOOK.crucible.jaw * SP_LOOK.crucible.size;
  const x2 = u ? u.x + Math.cos(u.face || 0) * J : f.x2, y2 = u ? u.y + Math.sin(u.face || 0) * J : f.y2;
  for (let n = 0; n < 8; n++) {
    const p = clamp(k * 1.35 - n * 0.045, 0, 1), e = p * p, w = (hash2(n, Math.floor(f.x * 50), 70) - 0.5) * 0.9 * (1 - e);
    if (p <= 0 || p >= 1) continue;
    const x = ox + (f.x + (x2 - f.x) * e + w) * z, y = oy + (f.y + (y2 - f.y) * e + w * 0.5) * z - Math.sin(p * Math.PI) * z * 0.9;
    fxGlow(ctx, x, y, z * (0.1 + 0.12 * e), e > 0.5 ? '#ffd27a' : '#ff7a2e', 0.9);
    ctx.fillStyle = e > 0.5 ? '#fff1cf' : '#5b5f66'; ctx.fillRect(x - z * 0.03, y - z * 0.03, z * 0.06, z * 0.06);
  }
}

/* ------------------------------------------------------------------ panels */

/** Your callsign's unit in a line: what it's doing, or what stands in the way of one. */
function contUnitState() {
  const k = contUnitOf(ME);
  if (!k) return null;
  const u = contUnitLive(ME, k), n = contSpSee(ME), X = CONT_UNITS[k], F = S.buildings.filter((b) => !b.dead && b.owner === ME && b.built && b.type === 'foundry'), on = F.find((b) => b.orders && b.orders[k] > 0) || null;
  const left = CONT_UNIT.most - n[CSP.built];
  let say;
  if (u && u.inside) say = 'being repaired';
  else if (u && k === 'crucible') say = n[CSP.cast] >= X.max ? `all ${X.max} warbots made` : `${n[CSP.cast]} of ${X.max} warbots made`;
  else if (u && k === 'landbeacon') { const c = (S.contingency.calls || []).filter((q) => q[0] === ME).map((q) => q[1])[0]; say = c ? `landing in ${Math.max(0, Math.ceil(c - S.time))}s` : n[CSP.calls] >= X.calls ? 'no landings left' : `next landing in ${fmtSecs(Math.max(0, Math.ceil((u.sp ? u.sp.at : 0) - S.time)))}`; }
  else if (u) say = 'in the field';
  else if (left <= 0) say = 'both lost';
  else if (on) say = nextBotKind(on) === k ? 'being built' : 'ordered';
  else say = F.length ? 'build it' : 'needs a Bot Foundry';
  return { k, u, on, F, left, say, n };
}
/** The unit's button beside the cards: to it, or to the Foundry that makes it. */
function contUnitBar() {
  const el = $('cg-bar-unit'), q = el && contUnitState();
  if (!el) return;
  const html = !q || S.players[ME].out ? '' : `<button type="button" class="btn small cg-unit-b" style="--c:${CONT_CS_COLORS[CONT_UNITS[q.k].cs]}" title="${esc(`${BOTS[q.k].name}: ${BOTS[q.k].desc}`)}"><b>${BOTS[q.k].name}</b> <span></span></button>`;
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } // (made once: only its words change, so a click on it is never lost)
  const b = el.querySelector('button');
  if (!b) return;
  const w = b.querySelector('span'), off = !q.u && !q.F.length;
  if (w.textContent !== q.say) w.textContent = q.say;
  if (b.disabled !== off) b.disabled = off;
  b.onclick = contUnitShow;
}
/** To your unit, with its panel; inside a building, to that; not built, to the Foundry that makes it. */
function contUnitShow() {
  const c = contUnitState(); sfx('click');
  if (c.u && !c.u.inside) { centerOn(c.u.x, c.u.y); selectBots([c.u.id], false); openBotSheet(c.u); }
  else { const f = (c.u && getE(c.u.inside)) || c.on || c.F[0]; if (f) { centerOn(f.x + 0.5, f.y + 0.5); openBuildingSheet(f); } }
}
/** The Bot Foundry panel's block for your callsign's unit, above its order list ('' in any other game). */
function contUnitBlock(b) {
  const k = b.owner === ME ? contUnitOf(ME) : null;
  return k ? `<section><div class="section-label">${CONT_CS_NAMES[CONT_UNITS[k].cs]}'s special unit</div>
    <div class="cg-unit" style="--c:${CONT_CS_COLORS[CONT_UNITS[k].cs]}"><div><b>${BOTS[k].name}</b><small id="sh-cu"></small></div><button class="btn primary" id="sh-cu-b">Build it</button></div>
    <p class="hint">${BOTS[k].desc.replace(/^[^.]*\. /, '')} ${CONT_UNIT.most} a battle, one at a time.</p></section>` : ''; // (a section: kept whole in a panel of several columns)
}
/** That block kept up to date (a few times a second), its button with it. */
function contUnitBlockTick(b) {
  const btn = $('sh-cu-b'), q = btn && contUnitState();
  if (!q) return;
  const on = !!(b.orders && b.orders[q.k] > 0), else_ = !on && q.on, need = BOTS[q.k].parts, got = on && nextBotKind(b) === q.k ? Math.min(need, foundryParts(b, q.k)) : 0;
  const text = on ? (nextBotKind(b) === q.k ? `Being built: part ${Math.min(need, got + 1)} of ${need}` : 'Ordered: waiting its turn') : else_ ? 'Being built at another Bot Foundry' : q.u ? `${q.u.inside ? 'Being repaired' : 'In the field'}. ${q.left > 0 ? `${q.left} more this battle, once it's lost` : 'The last of the two'}` : q.left > 0 ? `${need} Alloy and ${need} Chips. ${q.left} to build this battle` : 'Both are lost';
  if ($('sh-cu').textContent !== text) $('sh-cu').textContent = text;
  const label = on ? 'Cancel' : q.u ? 'Show it' : 'Build it';
  if (btn.textContent !== label) btn.textContent = label;
  btn.disabled = !on && !q.u && (else_ || q.left <= 0);
  btn.onclick = () => {
    if (label === 'Show it') { contUnitShow(); return; }
    sfx('click');
    act('foundryOrder', [b.id, q.k, on ? 0 : 1], () => refreshSheet());
  };
}
/** The selection bar's line about the mouse when only special units are selected; '' otherwise. */
function contUnitHint(ids) {
  return S.contingency && ids.length && ids.every((id) => { const u = getE(id); return u && BOTS[u.type].special; }) ? 'It has no gun and stays behind your army by itself. Right-click open ground to place it there. Select it together with the army and it follows them again. It doesn\'t go for repairs by itself: right-click a Repair Station. Esc clears the selection.' : '';
}
/** What special unit u is about, for its panel; '' when an ordinary order says it (being repaired, recycled). */
function contUnitDoing(u) {
  const t = u.task, X = CONT_UNITS[u.type], mine = u.owner === ME;
  if (u.inside || (t && ['recycle', 'repair', 'garrison'].includes(t.type))) return '';
  if (u.type === 'crucible' && u.sp && u.sp.pour) return 'Making a new warbot';
  if (u.type === 'landbeacon' && (S.contingency.calls || []).some((c) => c[0] === u.owner)) return 'Warbots are about to land at the light';
  const band = t && t.type === 'stand' ? 0 : contUnitBand(u).length, r = t && t.type === 'hold' ? rallyById(t.rally) : null;
  if (band) return `Keeping behind ${band} of ${mine ? 'your' : 'its'} robots`;
  if (r && dist2(u.x, u.y, r.x, r.y) > 1.5) return mine ? 'On its way to where you sent it' : 'On the move';
  if (r || (t && t.type === 'stand')) return mine ? 'Holding where you sent it' : 'Holding position';
  return 'Waiting for the army to move out';
}
/** Special unit u's own rows on its panel. */
function contUnitRows(u) {
  const X = CONT_UNITS[u.type], n = contSpSee(u.owner), row = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, r2 = (X.r || 0) ** 2;
  let h = '';
  if (u.type === 'quartermaster') h = row('Robots near it', S.bots.filter((v) => !v.dead && !v.inside && v.owner === u.owner && isArmy(v) && !BOTS[v.type].special && dist2(v.x, v.y, u.x, u.y) <= r2).length);
  else if (u.type === 'crucible') h = row('Warbots made', `${n[CSP.cast]} of ${X.max}`) + (n[CSP.cast] < X.max ? row('Toward the next one', `${n[CSP.melted]} robot${n[CSP.melted] === 1 ? '' : 's'}: ${X.per} make a warbot`) : '');
  else if (u.type === 'rainmaker') h = row('Water jet', `every ${X.every} s, out to ${X.reach} tiles`);
  else if (u.type === 'landbeacon') h = row('Landings left', `${X.calls - n[CSP.calls]} of ${X.calls}, ${X.bots} warbots each`) + (n[CSP.calls] < X.calls && u.sp ? row('Next landing', `in ${fmtSecs(Math.max(0, Math.ceil(u.sp.at - S.time)))}`) : '');
  return h + (u.owner === ME ? row('Built this battle', `${n[CSP.built]} of ${CONT_UNIT.most}`) : '');
}

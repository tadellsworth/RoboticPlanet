'use strict';
/*
 * The Gray Sound's submarines on screen (their rules: js/ocean-subs.js): how the subs, their pen, the Torpedo Turret and
 * torpedoes look, and their panels. The orders are the spacecraft's own (js/space-ui.js: the same pick-a-spot mode and the
 * same buttons), with the sea's words; Engines off is theirs alone (ORDERS.subQuiet).
 * Looks and panels only: nothing here is part of the simulation. They are pictures: the Pike and its torpedoes here
 * (renderer/tools/render_pike.sh, art/sea/pike…), the Cargo Sub and the Troop Sub in js/ocean-freight-ui.js, the Sub Pen and
 * the Torpedo Turret in js/ocean-pen-ui.js. What is drawn in code here stands in for a picture that isn't in yet.
 */

const SUB_LOOK = {
  len: { cargosub: 1.6, troopsub: 1.62, pike: 1.45 }, wide: { cargosub: 0.78, troopsub: 1.18, pike: 0.27 }, // (tiles, as their pictures are)
  hull: { cargosub: '#8a7a52', troopsub: '#65717a', pike: '#46545e' }, bubble: 'rgba(206,238,245,', lamp: '255,236,190',
};

/** A picture made once in code and kept, n by m: draw(g, n, m) paints it. */
function subTex(key, n, m, draw) {
  const T = SUB_LOOK.tex || (SUB_LOOK.tex = {});
  if (!T[key]) { const c = T[key] = document.createElement('canvas'); c.width = n; c.height = m; draw(c.getContext('2d'), n, m); }
  return T[key];
}
/** Smooth noise in the water, 0..1. */
function subNoise(x, y, seed) {
  const i = Math.floor(x), j = Math.floor(y), u = smoothstep01(x - i), v = smoothstep01(y - j), a = hash2(i, j, seed), b = hash2(i + 1, j, seed), c = hash2(i, j + 1, seed), d = hash2(i + 1, j + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** The light of a lamp under water: a cone from the left edge's middle to the right, thinning out through the silt. */
function subBeam() {
  return subTex('beam', 192, 128, (g, n, m) => {
    const im = g.createImageData(n, m), d = im.data;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const x = i / n, y = (j + 0.5) / m * 2 - 1, w = 0.05 + 0.8 * x, e = y / w, silt = 0.62 + 0.45 * subNoise(i / 26, j / 11, 5521) + 0.18 * subNoise(i / 9, j / 5, 5524);
      const a = (Math.exp(-e * e * e * e) * 0.5 + Math.exp(-e * e * 4.8) * 0.5) * Math.exp(-x * 2.6) * (1 - smoothstep01(clamp((x - 0.55) / 0.45, 0, 1))) * Math.min(1, x * 12) * silt, o = (j * n + i) * 4;
      d[o] = 206; d[o + 1] = 240; d[o + 2] = 246; d[o + 3] = 255 * a;
    }
    g.putImageData(im, 0, 0);
  });
}
/** The pale churned water behind a screw: from the right edge's middle to the left. */
function subWash() {
  return subTex('wash', 160, 64, (g, n, m) => {
    const im = g.createImageData(n, m), d = im.data;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const x = 1 - i / n, y = (j + 0.5) / m * 2 - 1, e = y / (0.42 + 0.5 * x), a = Math.exp(-e * e * 1.6) * Math.exp(-x * 2.4) * (1 - x) * (0.42 + 0.62 * subNoise(i / 15, j / 6, 5522) + 0.3 * subNoise(i / 6, j / 3, 5525)), o = (j * n + i) * 4;
      d[o] = 120; d[o + 1] = 186; d[o + 2] = 204; d[o + 3] = 255 * clamp(a, 0, 1);
    }
    g.putImageData(im, 0, 0);
  });
}
/** Submarine u's lamp on the floor ahead of it, and a little of its team's light under it, in the sea bed's own light (seaShine: js/ocean-bed-ui.js). `at`: where it is; `lamp`: how far ahead its lamp sits; `lit`, `pool`: 0..1. */
function subLampLight(u, at, f, lamp, lit, pool) {
  if (lit < 0.02) return;
  const alt = u.alt || 0, k = lit * pool * (0.45 + 0.55 * alt);
  seaShine('t' + u.id, at.x, at.y, 1.5, seaTint(u.owner), 0.3 * lit * (0.5 + 0.5 * alt));
  if (k > 0.02) seaShine('s' + u.id, at.x + Math.cos(f) * (lamp + 0.7), at.y + Math.sin(f) * (lamp + 0.7), 2.1, SEA_BED.sub, 0.7 * k);
}
/** One bubble, close to: a thin bright skin and a glint. For one `px` across on screen there is a picture near its size: a big one made that small is only broken dots. */
function subBubble(px = 32) {
  const n = px > 14 ? 32 : px > 8 ? 14 : px > 5 ? 8 : 5;
  return subTex('bubble' + n, n, n, (g) => { // (clear in the middle, its skin seen only toward the edge, brightest where the light comes from)
    if (n < 32) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(subBubble(), 0, 0, n, n); return; }
    const q = g.createRadialGradient(16, 16, 4, 16, 16, 14.5); q.addColorStop(0, 'rgba(150,214,224,0.04)'); q.addColorStop(0.62, 'rgba(150,214,224,0.16)'); q.addColorStop(0.86, 'rgba(184,232,238,0.62)'); q.addColorStop(1, 'rgba(184,232,238,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32);
    const e = g.createRadialGradient(18.5, 19, 8, 17.5, 17.8, 15); e.addColorStop(0, 'rgba(236,252,252,0)'); e.addColorStop(0.75, 'rgba(236,252,252,0)'); e.addColorStop(0.92, 'rgba(236,252,252,0.8)'); e.addColorStop(1, 'rgba(236,252,252,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = e; g.beginPath(); g.moveTo(16, 16); g.arc(16, 16, 16, 2.7, 5.2); g.fill(); g.globalCompositeOperation = 'source-over';
    const h = g.createRadialGradient(11, 10.5, 0, 11, 10.5, 3.6); h.addColorStop(0, 'rgba(250,255,255,0.95)'); h.addColorStop(1, 'rgba(250,255,255,0)'); g.fillStyle = h; g.fillRect(6, 6, 10, 10);
  });
}
/** One too far off to be more than a pale speck. */
function subSpeck() { return subTex('speck', 12, 12, (g) => { const q = g.createRadialGradient(6, 6, 0, 6, 6, 6); q.addColorStop(0, 'rgba(206,240,248,1)'); q.addColorStop(0.55, 'rgba(200,236,245,0.9)'); q.addColorStop(1, 'rgba(190,230,240,0)'); g.fillStyle = q; g.fillRect(0, 0, 12, 12); }); }
/**
 * Bubbles streaming back from (0, 0) along -x (the context stands there, turned its way), `len` long and `w` wide each side
 * at the start, `n` of them, at speed `v` (0..1); seeded by `id`. In screen pixels, `s` a tile.
 */
function subStream(ctx, id, n, len, w, v, s) {
  const T = (R.time || 0), a0 = ctx.globalAlpha, b = subBubble(s * 0.034 * (R.drawScale || 1)), dot = subSpeck(), px = s * (R.drawScale || 1), least = 0.75 / (R.drawScale || 1);
  n = Math.ceil(n * clamp(px / 90, 0.35, 1)); ctx.fillStyle = 'rgb(200,236,245)'; // (fewer from further off, where they'd run into one another)
  for (let q = 0; q < n; q++) {
    const h = hash2(q, id, 6101), run = T * (0.75 + 0.5 * h) + q * 0.618, k = run - Math.floor(run), e = hash2(q, Math.floor(run) + id, 6102) * 2 - 1, big = q % 9 === 0;
    const x = -len * k * (0.7 + 0.6 * h), y = (Math.abs(e) > 0.45 ? Math.sign(e) * (0.7 + 0.3 * Math.abs(e)) : e) * (w + len * 0.1 * k) + Math.sin(T * 5 + q * 2.1) * s * 0.008, r = big ? s * (0.011 + 0.011 * h) : Math.max(least, s * (0.0055 + 0.006 * h * h));
    const a = a0 * v * (1 - k) * (0.45 + 0.55 * h) * Math.min(1, k * 14);
    if (a < 0.02) continue;
    ctx.globalAlpha = a;
    if (big || r * px > s * 1.1) ctx.drawImage(big ? b : dot, x - r, y - r, r * 2, r * 2); else ctx.fillRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); // (a pixel or two: a plain speck is as good, and quicker)
  }
  ctx.globalAlpha = a0;
}

/**
 * A Pike in its own pictures (bow along +x, tiles from its middle: window.SEA_ART), at (sx, sy) on the floor and y on screen.
 * False till they're in. Its screw turns with its speed and its lights go out with the engines, over a moment.
 */
function drawPike(ctx, u, sx, sy, y, s, alt) {
  const t = artTeam(u.owner) & 1, hull = seaImg(`pike@${t}`), dark = seaImg(`pike-still@${t}`), shade = seaImg('pike-shade'), f = u.rface ?? u.face ?? 0;
  if (!hull || !dark || !shade) return false;
  for (let k = 0; k < 4; k++) if (!seaImg(`pike-screw${k}@${t}`)) return false;
  const g = s * (1 + 0.05 * alt), dt = freightDt(), st = freightState(u), want = u.inside && !u.quiet ? subDockLit(u) : u.quiet || alt < 0.02 ? 0 : 1, go = clamp((u.vel || 0) / 2, 0, 1);
  const T = R.time || 0; if (T - (st.at ?? -9) > 1) { st.lit = want; st.go = go * want; } st.at = T; // (not seen for a while: as it is now)
  st.lit = freightTo(st.lit, want, dt * 1.6);
  st.go += (go * want - st.go) * Math.min(1, dt * 3);
  st.turn = (st.turn + dt * (0.6 * st.lit + 9 * st.go)) % 4; // (in quarters of the way to the next blade)
  const lit = st.lit;
  ctx.save(); // its shadow on the floor
  ctx.globalAlpha *= 0.75 - 0.3 * alt; ctx.translate(sx + s * 0.18 * alt, sy + s * (0.03 + 0.3 * alt)); ctx.rotate(f);
  seaPic(ctx, 'pike-shade', 0, 0, g); ctx.restore();
  if (lit > 0.01 && alt > 0.05) { // its lamp's beam through the water (where it falls on the floor: drawSubFloor)
    ctx.save(); ctx.translate(sx, y); ctx.rotate(f); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.62 * lit * alt;
    ctx.drawImage(subBeam(), g * 0.62, -g * 0.5, g * 1.5, g); ctx.restore();
  }
  ctx.save(); ctx.translate(sx, y); ctx.rotate(f);
  if (st.go > 0.03 && alt > 0.3) { // its wake
    ctx.save(); ctx.globalAlpha *= 0.55 * st.go; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(subWash(), -g * (0.64 + 1.1), -g * 0.17, g * 1.1, g * 0.34); ctx.restore();
    ctx.save(); ctx.translate(-g * 0.66, 0); subStream(ctx, u.id, 72, g * 0.95, g * 0.075, st.go, g); ctx.restore();
  }
  if (lit < 1) seaPic(ctx, `pike-still@${t}`, 0, 0, g);
  if (lit > 0) {
    ctx.globalAlpha *= lit;
    seaPic(ctx, `pike-screw${Math.floor(st.turn) & 3}@${t}`, 0, 0, g);
    seaPic(ctx, `pike@${t}`, 0, 0, g);
    ctx.globalCompositeOperation = 'lighter'; // the lamp itself
    const r = g * 0.2, q = ctx.createRadialGradient(g * 0.64, 0, 0, g * 0.64, 0, r); q.addColorStop(0, 'rgba(236,250,255,0.85)'); q.addColorStop(0.3, 'rgba(190,232,246,0.3)'); q.addColorStop(1, 'rgba(150,215,235,0)');
    ctx.fillStyle = q; ctx.fillRect(g * 0.64 - r, -r, r * 2, r * 2);
  }
  ctx.restore();
  return true;
}

/** A submarine at (sx, sy) on screen (the floor under it), tile size s: nose along its heading, higher up the screen the further off the floor it is. */
function drawSub(ctx, u, sx, sy, s) {
  const K = SUB_LOOK, alt = u.alt || 0, f = u.rface ?? u.face ?? 0, L = s * K.len[u.type] * (1 + 0.05 * alt), W = s * K.wide[u.type] * (1 + 0.05 * alt), still = !!u.quiet;
  const bob = alt > 0.05 ? Math.sin((R.time || 0) * 1.3 + u.id) * 0.03 * s * alt : 0, y = sy - alt * s * 0.35 + bob, col = PLAYER_COLORS[u.owner] || '#fff';
  if (!(u.type === 'pike' ? drawPike(ctx, u, sx, sy, y, s, alt) : drawFreight(ctx, u, sx, sy, y, s, alt))) { if (seaPicLost(...subPics(u.type, artTeam(u.owner) & 1))) drawSubPlain(ctx, u, sx, sy, y, s, L, W, f, alt, still, col); else seaSoon(ctx, sx, y, L, W, f); }
  if (R.clean) return;
  const bh = Math.max(2, s * 0.05), ext = L * 0.52 * Math.abs(Math.sin(f)) + (W * 0.5 + s * 0.07) * Math.abs(Math.cos(f)), held = squidOn(u); // (clear of it, whichever way it points)
  if (u.hp < u.maxHp) hpBar(ctx, u.id, u.hp / u.maxHp, sx - s * 0.4, y - ext - bh - 2, s * 0.8, bh);
  if (u.owner === ME && u.bat !== undefined && alt > 0.05 && !(held && held.ph === 'hold')) { // its tank and its torpedoes, yours only
    const w = s * 0.8, gy = y + ext + 2, k = clamp(u.bat, 0, 100) / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - w / 2 - 1, gy - 1, w + 2, bh + 2);
    ctx.fillStyle = k < 0.3 ? '#ff8a3c' : GOOD.fuel.color; ctx.fillRect(sx - w / 2, gy, w * k, bh);
    if (u.type === 'pike') for (let q = 0; q < SUB.pike.tubes; q++) { ctx.fillStyle = q < (u.torp ?? SUB.pike.tubes) ? '#e8f4f7' : 'rgba(0,0,0,0.5)'; ctx.fillRect(sx - w / 2 + (w * (q + 0.1)) / SUB.pike.tubes, gy + bh + 2, (w * 0.8) / SUB.pike.tubes, bh); }
  }
  if (still && subWrite(s)) { ctx.fillStyle = 'rgba(190,226,236,0.9)'; ctx.font = `700 ${Math.max(8, s * 0.24)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('engines off', sx, y - ext - bh - 5); }
  if (typeof UI !== 'undefined' && ((UI.sel && UI.sel.includes(u.id)) || UI.selBot === u.id)) {
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.beginPath(); ctx.ellipse(sx, y, L * 0.6, L * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
  }
}
/** The pictures a submarine of `type` of team t can't do without. */
function subPics(type, t) { return type === 'pike' ? [`pike@${t}`, `pike-still@${t}`, 'pike-shade', ...[0, 1, 2, 3].map((k) => `pike-screw${k}@${t}`)] : freightPics(type, t); }
/** A submarine whose pictures are lost, in code: its middle at (sx, y), L long and W wide. */
function drawSubPlain(ctx, u, sx, sy, y, s, L, W, f, alt, still, col) {
  const K = SUB_LOOK;
  ctx.save(); // its shadow on the floor
  ctx.globalAlpha *= 0.4 - 0.18 * alt; ctx.fillStyle = '#02080b'; ctx.translate(sx + s * 0.35 * alt, sy + s * (0.06 + 0.5 * alt)); ctx.rotate(f);
  ctx.beginPath(); ctx.ellipse(0, 0, L * 0.5, W * 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(sx, y); ctx.rotate(f);
  if (alt > 0.5 && !still && (u.vel || 0) > 0.2) { // its wake: bubbles from the screw
    for (let q = 0; q < 6; q++) {
      const k = ((R.time || 0) * 1.1 + q / 6) % 1;
      ctx.fillStyle = `${K.bubble}${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(-L * (0.52 + 0.55 * k), Math.sin(q * 2.4 + (R.time || 0) * 3) * W * 0.3 * (0.4 + k), s * (0.025 + 0.03 * k), 0, Math.PI * 2); ctx.fill();
    }
  }
  const pt = Math.max(1, s * 0.035);
  // fins and screw, then the hull
  ctx.fillStyle = '#2b3339'; ctx.fillRect(-L * 0.5, -W * 0.72, L * 0.13, W * 1.44);
  if (u.type === 'pike') ctx.fillRect(L * 0.12, -W * 0.85, L * 0.08, W * 1.7);
  ctx.fillStyle = K.hull[u.type]; ctx.strokeStyle = '#12191d'; ctx.lineWidth = pt;
  ctx.beginPath();
  if (u.type === 'pike') { ctx.moveTo(L * 0.5, 0); ctx.quadraticCurveTo(L * 0.4, -W * 0.5, L * 0.15, -W * 0.5); ctx.lineTo(-L * 0.25, -W * 0.45); ctx.quadraticCurveTo(-L * 0.45, -W * 0.25, -L * 0.52, 0); ctx.quadraticCurveTo(-L * 0.45, W * 0.25, -L * 0.25, W * 0.45); ctx.lineTo(L * 0.15, W * 0.5); ctx.quadraticCurveTo(L * 0.4, W * 0.5, L * 0.5, 0); }
  else ctx.ellipse(0, 0, L * 0.5, W * 0.5, 0, 0, Math.PI * 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // the light on its back, its team's stripe
  ctx.strokeStyle = 'rgba(226,244,248,0.28)'; ctx.lineWidth = Math.max(1, W * 0.12); ctx.beginPath(); ctx.moveTo(-L * 0.32, -W * 0.2); ctx.lineTo(L * 0.26, -W * 0.2); ctx.stroke();
  ctx.fillStyle = col; ctx.fillRect(-L * 0.3, -W * 0.44, L * 0.07, W * 0.88);
  if (u.type === 'cargosub') { ctx.fillStyle = '#4c4534'; ctx.fillRect(-L * 0.16, -W * 0.3, L * 0.3, W * 0.6); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = pt; ctx.strokeRect(-L * 0.16, -W * 0.3, L * 0.3, W * 0.6); if (u.cargo) { ctx.fillStyle = '#c9a25a'; ctx.fillRect(-L * 0.12, -W * 0.2, L * 0.1, W * 0.4); ctx.fillRect(L * 0.01, -W * 0.2, L * 0.09, W * 0.4); } }
  if (u.type === 'troopsub') { // hatches down its back, and its ramp when it is down
    ctx.fillStyle = '#39434a'; for (let q = 0; q < 3; q++) { ctx.beginPath(); ctx.arc(L * (0.14 - q * 0.16), 0, W * 0.15, 0, Math.PI * 2); ctx.fill(); }
    if ((u.ramp || 0) > 0.05) { ctx.fillStyle = '#7d8a93'; ctx.fillRect(-L * (0.5 + 0.24 * u.ramp), -W * 0.26, L * 0.24 * u.ramp, W * 0.52); }
  }
  ctx.fillStyle = '#232b30'; ctx.beginPath(); ctx.ellipse(L * 0.06, 0, L * 0.11, W * 0.2, 0, 0, Math.PI * 2); ctx.fill(); // its tower
  ctx.fillStyle = still ? '#3f4a50' : `rgb(${K.lamp})`; ctx.beginPath(); ctx.arc(L * (u.type === 'pike' ? 0.36 : 0.4), 0, Math.max(1, s * 0.045), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
/** Is a tile big enough on screen (s pixels) to write by it? */
function subWrite(s) { return s >= 26; }

/** Everything of the submarines over the map (drawAirLayer): the subs under way or set down, the torpedoes on their way, and their hits. */
function seaDrawAir(ctx, ox, oy, z, inView) {
  drawSquids(ctx, ox, oy, z, inView, false); refreshSquidAlarm(); // (js/ocean-squid-ui.js)
  subWrecks(ctx, ox, oy, z, inView); // (js/ocean-freight-ui.js)
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].sub || u.inside || !inView(u.x, u.y, 3)) continue;
    const want = subHeading(u), turn = (u.type === 'pike' ? 4 : 2.8) * Math.min(0.1, R.dt || 0) * ((typeof UI !== 'undefined' && UI.speed) || 1);
    const st = freightState(u); // (its own: render turns every robot's rface to its heading)
    if ((R.time || 0) - (R.subs.seen.get(u) ?? -9) > 1) st.head = want; // (not seen for a while: already turned)
    u.rface = st.head = st.head === undefined ? u.rface ?? want : st.head + clamp(wrapAngle(want - st.head), -turn, turn);
    const at = subPlace(u); R.subs.seen.set(u, R.time || 0);
    drawSub(ctx, u, ox + at.x * z, oy + at.y * z, z);
    if (st.dock > 0 && typeof penOver === 'function') penOver(ctx, u, ox, oy, z); // (still between the parts of its pen that stand over it)
  }
  drawSquids(ctx, ox, oy, z, inView, true);
  if (typeof drawTorpPuffs === 'function') drawTorpPuffs(ctx, ox, oy, z, inView);
  for (const m of S.sea ? S.sea.tp : []) {
    const k = clamp(m.t / m.dur, 0, 1), x = m.x0 + (m.x1 - m.x0) * k, y = m.y0 + (m.y1 - m.y0) * k;
    if (!inView(x, y, 2)) continue;
    const e = getE(m.tgt), top = m.k === 3, up = top ? 0.35 + 1.85 * k * k : 0.35 * ((m.k === 1 || m.k === 4 ? 1 - k : 0) + (e && subUp(e) ? k : 0)), sx = ox + x * z, sy = oy + (y - up) * z;
    const off = m.k === 2 && typeof torpOff === 'function' ? torpOff(m) : [0, 0]; // (a turret's leaves from its tube)
    ctx.save(); ctx.translate(sx + off[0] * z, sy + off[1] * z); ctx.rotate(Math.atan2(m.y1 - m.y0 - (top ? 3.7 * k : 0), m.x1 - m.x0)); if (top) { ctx.scale(1 + 0.45 * k, 1 + 0.45 * k); ctx.globalAlpha *= 1 - 0.6 * k * k; } // (up at the ice: nearer the eye, and into its glare)
    ctx.save(); ctx.translate(-z * 0.17, 0); ctx.save(); ctx.globalAlpha *= 0.4; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(subWash(), -z * 0.9, -z * 0.07, z * 0.9, z * 0.14); ctx.restore(); subStream(ctx, (m.o + 1) * 31 + (Math.round(m.x0 * 7) & 63), 34, z * 0.95, z * 0.02, 1, z); ctx.restore();
    if (!seaPic(ctx, `torpedo@${artTeam(m.o) & 1}`, 0, 0, z) && seaPicLost(`torpedo@${artTeam(m.o) & 1}`)) { ctx.fillStyle = '#cfdadf'; ctx.beginPath(); ctx.ellipse(0, 0, z * 0.18, z * 0.05, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  for (const f of S.fx) if (f.type === 'torphit' && f.t >= 0 && f.t < f.life && inView(f.x, f.y, 2)) { // a hit: a blast as any other down here, and its bubbles going up
    const W = suitState(), first = !W.seen.has(f); if (first) W.seen.add(f);
    ctx.save(); suitBlast(ctx, f, ox + f.x * z, oy + f.y * z, z, f.t / f.life, 0.7, first); ctx.restore();
  }
}

/** A Sub Pen (with the subs in it) or a Torpedo Turret, from above. False: drawn the usual way. */
function seaDrawBuilding(ctx, type, cx, cy, s, owner, b) {
  if (typeof penDraw === 'function' && penDraw(ctx, type, cx, cy, s, owner, b)) return true; // (in their own pictures: js/ocean-pen-ui.js)
  if ((type === 'torpturret' || type === 'subpen') && !seaPicLost(...penNeeds(type, artTeam(owner) & 1))) { const w = s * (type === 'subpen' ? 2.1 : 0.95); seaSoon(ctx, cx, cy, w, w * 0.9); return true; } // (on their way)
  const col = PLAYER_COLORS[owner] || '#fff';
  if (type === 'torpturret') {
    const aim = b && b.aim !== undefined ? b.aim : -Math.PI / 4;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(cx + s * 0.06, cy + s * 0.1, s * 0.42, s * 0.36, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4b5358'; ctx.beginPath(); for (let q = 0; q < 6; q++) ctx.lineTo(cx + Math.cos(q * 1.0472) * s * 0.42, cy + Math.sin(q * 1.0472) * s * 0.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.2, s * 0.05); ctx.stroke();
    ctx.translate(cx, cy - s * 0.05); ctx.rotate(aim);
    for (const v of [-0.13, 0.13]) { ctx.fillStyle = '#7f8b91'; ctx.strokeStyle = '#1a2125'; ctx.lineWidth = Math.max(0.8, s * 0.025); roundRect(ctx, -s * 0.24, s * (v - 0.085), s * 0.66, s * 0.17, s * 0.06); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#11171a'; ctx.beginPath(); ctx.arc(s * 0.39, s * v, s * 0.055, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#2d363b'; ctx.beginPath(); ctx.arc(-s * 0.05, 0, s * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-s * 0.05, 0, s * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return true;
  }
  if (type !== 'subpen') return false;
  const w = s * 1.84, h = s * 1.84, x0 = cx - w / 2, y0 = cy - h / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(ctx, x0 + s * 0.07, y0 + s * 0.1, w, h, s * 0.16); ctx.fill();
  ctx.fillStyle = '#4d565b'; roundRect(ctx, x0, y0, w, h, s * 0.16); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.stroke();
  for (const v of [-0.42, 0.42]) { // its two berths, open to the east
    ctx.fillStyle = '#152327'; roundRect(ctx, x0 + s * 0.14, cy + s * (v - 0.33), w - s * 0.14, s * 0.66, s * 0.1); ctx.fill();
    ctx.strokeStyle = 'rgba(214,184,92,0.75)'; ctx.lineWidth = Math.max(1, s * 0.035); ctx.setLineDash([s * 0.12, s * 0.09]); ctx.beginPath(); ctx.moveTo(x0 + s * 0.2, cy + s * (v - 0.29)); ctx.lineTo(x0 + w - s * 0.06, cy + s * (v - 0.29)); ctx.moveTo(x0 + s * 0.2, cy + s * (v + 0.29)); ctx.lineTo(x0 + w - s * 0.06, cy + s * (v + 0.29)); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = '#6d787e'; ctx.fillRect(x0 + s * 0.1, cy - s * 0.07, w - s * 0.2, s * 0.14);
  ctx.restore();
  if (b && b.id && b.built) { // the subs in it (inside: the robots' own pass leaves them out)
    padCraft(b).filter((u) => u.inside === b.id).forEach((u) => { const at = subPlace(u); u.rface = freightState(u).head = 0; drawSub(ctx, u, cx + (at.x - b.x - 1) * s, cy + (at.y - b.y - 1) * s, s); });
  }
  return true;
}

/* ------------------------------------------------------------------ panels */

/** What a submarine is doing, in words (lower case first): craftStatus. */
function subStatus(u) {
  const M = u.mission, F = u.sf, t = u.task, sq = squidStatus(u); // (js/ocean-squid-ui.js)
  if (sq) return sq;
  if (u.quiet) return S.time - u.quiet <= SUB.hush ? 'engines off: stopped, guns will lose it in a moment' : seaCurrent(u.x) ? 'engines off: drifting with the current, and guns can\'t hear it' : 'engines off: stopped, and guns can\'t hear it';
  if (u.type === 'pike') {
    const g = gunshipGoal(u), what = g ? (g.ent === 'b' ? `the enemy ${BDEFS[g.type].name}` : `an enemy ${BOTS[g.type].name}`) : '', n = u.torp ?? SUB.pike.tubes, pen = F ? null : craftPad(u);
    if (pen && n < SUB.pike.tubes && (pen.stock.ammo || 0) - (pen.res.ammo || 0) < 1) return n > 0 ? `in its pen with ${n} of ${SUB.pike.tubes} torpedoes: no Ammo here to load more` : `in its pen, out of torpedoes: waiting for Ammo${t ? ', then off' : ''}`;
    if (!F) return n < SUB.pike.tubes ? `in its pen, loading torpedoes (${n} of ${SUB.pike.tubes})${t ? ', then off' : ''}` : u.bat < SPACE.low + 20 || u.hp < u.maxHp * (SPACE.hurt + 0.3) ? 'in its pen, refueling and repairing' : t ? 'leaving its pen' : 'on guard in its pen: it attacks enemy submarines that come near';
    if (u.rl) return t ? 'heading home to load, then off again' : `heading home to ${n <= 0 ? 'load torpedoes' : 'refuel and repair'}`;
    if (t && (t.type === 'attack' || t.type === 'hunt') && g) return t.guard ? `attacking ${what} near its pen` : `attacking ${what}`;
    if (t && t.type === 'ice') return iceWallAt(t.t) || t.line ? 'shooting through the ice wall' : 'shooting the ice';
    if (t && t.type === 'hold') return 'holding its spot, firing at enemies in reach';
    return 'heading home';
  }
  if (F && F.ph === 'ground' && F.wait) return 'landed on the sea floor: it heads for a Sub Pen once one has room';
  if (!M) return F ? 'heading home' : u.inside ? 'in its pen' : 'heading for a Sub Pen';
  const n = ferryAboard(u).length;
  if (M.kind === 'supply') return M.phase === 'load' ? 'loading supplies' : F && F.ph === 'ground' ? 'unloading' : M.phase === 'back' ? 'heading home' : 'taking supplies out';
  if (M.kind === 'outpost') return M.phase === 'load' ? 'loading a Drop Outpost kit' : F && F.ph === 'ground' ? 'landed: setting up the Drop Outpost' : M.done ? 'heading home' : 'taking a Drop Outpost out';
  if (M.kind === 'fetch') return M.phase === 'back' ? `bringing ${n} home` : F && F.ph === 'ground' ? `landed beside them: ${n} aboard` : 'on its way to fetch them';
  if (M.phase === 'load') return `boarding: ${n} of ${M.n} aboard`;
  if (F && F.ph === 'ground') return u.ramp < 1 ? 'landed: lowering its ramp' : `letting its squad out (${n} still aboard)`;
  return `taking ${n} robot${n === 1 ? '' : 's'} out`;
}

/** The extra rows on a submarine's panel: craftRows. */
function subRows(u) {
  const P = craftPad(u), K = SUB.pike;
  return `<div class="kv"><span>Fuel use</span><span>${SUB.burn}% of the tank a second when moving, nothing with its engines off. It refuels in its pen: each Fuel fills ${SPACE.fill}%</span></div>` +
    (u.type === 'troopsub' ? `<div class="kv"><span>Seats</span><span>${ferryAboard(u).length} of ${BOTS.troopsub.seats} taken</span></div>` : '') +
    (u.type === 'cargosub' ? `<div class="kv"><span>Hold</span><span>${u.cargo ? sumValues(u.cargo) : 0} of ${BOTS.cargosub.carry} goods</span></div>` : '') +
    (u.type === 'pike' ? `<div class="kv"><span>Torpedoes</span><span class="${u.torp > 0 || u.torp === undefined ? 'ok' : 'bad'}">${u.torp ?? K.tubes} of ${K.tubes}</span></div><div class="kv"><span>Damage each</span><span>${K.dome} to a dome's glass, ${K.sub} to a submarine or a building, ${K.bot} to a robot; one every ${K.reload} s, out to ${K.range} tiles</span></div>` : '') +
    `<div class="kv"><span>Base</span><span>${P ? 'the Sub Pen ' + dirText(getE(S.players[u.owner].lander) || P, P) + ' from the Command Base' : 'no Sub Pen'}</span></div>`;
}

// What a right-click does with nothing but submarines selected (refreshSelection), and what a rival building's panel says of torpedoes.
const SEA_CARGO_SAYS = 'Cargo Subs work by themselves, between your Sub Pens and the places on Supply by sub. To set down a Drop Outpost, open one\'s panel.';
function seaSelHint(ids) {
  const us = ids.map(getE), all = (k) => us.length > 0 && us.every((u) => u && BOTS[u.type].sub && (!k || u.type === k));
  return !all() ? '' : iceWords(all('cargosub') ? SEA_CARGO_SAYS : all('troopsub') ? 'Shift-click the robots to carry as well (or Shift-drag a box around them), then right-click where to land them.'
    : 'Right-click a rival building, dome or submarine and Pikes attack it. Right-click open floor or a trench and they hold there.') + ' Right-click one of your Sub Pens to send them there to load torpedoes and repair. Esc clears.';
}
const SEA_PIKE_HINT = 'Select a <b>Pike</b> and right-click this. While a dome\'s glass is whole over a building, the glass takes the hits, so break it first. Torpedoes can\'t capture Command Bases or Keeps. Only robots can.';
/** Can sub u's engines be turned off now (it is under way), or on again? */
function subQuietable(u) { return !!(u.sf && (u.quiet || u.sf.ph === 'go' || u.sf.ph === 'hold')); }
/** A submarine's buttons on its panel (yours): craftButtons. bindCraftButtons wires those a spacecraft has too, bindSubButtons the rest. */
function subButtons(u) {
  const q = `<button class="btn" id="sh-sub-quiet"${subQuietable(u) ? '' : ' disabled title="Once it is under way"'}>${u.quiet ? 'Engines on' : 'Engines off'}</button>`;
  const qHint = `<b>Engines off</b>: the submarine stops and uses no Fuel. After ${SUB.hush} seconds guns and enemy submarines lose it unless they are within ${SUB.near} tiles. It can't fire until its engines are on again. Any order starts them.`;
  if (u.type === 'cargosub') return `<div class="actions"><button class="btn primary" id="sh-sp-post">Set down a Drop Outpost</button>${q}</div><button class="btn" id="sh-sp-home">Call back</button><p class="hint"><b>Set down a Drop Outpost</b> (${costText(BDEFS.dropost.cost)}): tap open floor nobody holds. It also keeps places you switch to <b>Supply by sub</b> stocked by itself. ${qHint}</p>`;
  if (u.type === 'troopsub') { const n = fetchSel().length, seats = BOTS.troopsub.seats; return `<div class="actions"><button class="btn primary" id="sh-sp-sq-w">Land ${squadSays(u, 'warbot')}</button><button class="btn" id="sh-sp-sq-k">Land ${squadSays(u, 'worker')}</button></div><div class="actions"><button class="btn" id="sh-sp-fetch"${n ? '' : ' disabled'}>Fetch the selected${n ? ` (${Math.min(n, seats)})` : ''}</button>${q}</div><button class="btn" id="sh-sp-home">Call back</button><p class="hint">Then tap where: open floor, never in a sea cave or under a dome. With a mouse, select robots with this Troop Sub and right-click there. ${qHint}</p>`; }
  return `<div class="actions"><button class="btn primary" id="sh-sp-gun">Attack: tap a target</button><button class="btn" id="sh-sp-home">Come home</button></div>${S.ice ? '<button class="btn" id="sh-ice">Shoot the Ice</button>' : ''}${S.reef ? '<button class="btn" id="sh-reef">Break the Reef</button>' : ''}${q}<p class="hint">Tap an enemy building, dome or submarine. It fires at nothing on the way, and afterward it attacks the next enemy building nearby. Tap open floor to hold there and fire at enemies in reach, or its Sub Pen to come home. With a mouse, select it and right-click, as for warbots. It returns by itself to load torpedoes, refuel and repair. ${qHint}</p>`;
}
/** Turn the engines of your subs `ids` off, or on (`off` false), and say so. */
function subQuietAct(ids, off) {
  act('subQuiet', [ids, off], (n) => {
    sfx(n ? 'order' : 'error');
    toast(!n ? 'Only a submarine under way can turn its engines off.' : off ? `Engines off: ${n === 1 ? 'it hangs' : `${n} hang`} still, and guns lose ${n === 1 ? 'it' : 'them'} in ${SUB.hush} seconds.` : 'Engines on.', n ? 'info' : 'warn');
    if (UI.sheetFor) refreshSheet();
    refreshSelection();
  });
}
function bindSubButtons(u) { if ($('sh-reef')) $('sh-reef').onclick = () => startCoralAim([u.id]); if ($('sh-ice')) $('sh-ice').onclick = () => startIceAim([u.id]); if ($('sh-sub-quiet')) $('sh-sub-quiet').onclick = () => { const v = getE(u.id); if (v) subQuietAct([v.id], !v.quiet); }; }
/** The panel's Engines button as the sub is now (refreshSheet). */
function refreshSubButton(u) { const el = $('sh-sub-quiet'); if (!el) return; el.disabled = !subQuietable(u); const t = u.quiet ? 'Engines on' : 'Engines off'; if (el.textContent !== t) el.textContent = t; }
/** The selection bar's Engines button: shown with submarines of yours under way in the selection. */
function refreshSubSel() {
  refreshIceSel(); // (Under the Ice)
  refreshCoralSel(); // (The Sunlit Reef)
  refreshWoodSel(); // (The Giant Forest)
  refreshGemSel(); // (The Geode)
  refreshSaltSel(); // (The Salt Mirror)
  refreshStormSel(); // (Stormhold)
  const el = $('sel-quiet'), us = (S.ocean || S.stilt) && UI.sel.length ? UI.sel.map(getE).filter((u) => u && !u.dead && u.owner === ME && BOTS[u.type].sub && subQuietable(u)) : [];
  if (!el) return;
  el.hidden = !us.length || !!UI.watch;
  if (!us.length) return;
  const off = us.some((u) => !u.quiet);
  el.textContent = off ? 'Engines off' : 'Engines on'; el.title = off ? `They stop, use no Fuel and can't fire. After ${SUB.hush} seconds guns lose them` : 'They move again';
  el.onclick = () => subQuietAct(us.map((u) => u.id), off);
}

/** A Sub Pen's own section on its panel: its subs (renderPad fills them in). */
function subPenSection() {
  return `<div class="section-label">Submarines <span class="label-note">${SPACE.holds} to a pen</span></div><div id="sh-pad"></div>` +
    `<p class="hint">Order them in its yard below. In the pen they refuel (it stores ${SPACE.padFuel} Fuel: Tankers bring it), load torpedoes (an Ammo each: Haulers bring it) and are repaired. Cargo Subs take goods to the places you switch to <b>Supply by sub</b>; Troop Subs land squads; Pikes attack. Tap one's row to open its panel.</p>`;
}
function subYardText(def) { return `Submarines are built here, a round of parts every ${YARD.work} s (1 Alloy and 1 Chip; a Pike's 2 and 2): ${def.yard.map((k) => `${BOTS[k].plural} ${BOTS[k].parts}`).join(', ')} rounds. Haulers bring the parts. Each one is based in this pen, ${SPACE.holds} to a pen; orders past that wait until there is room.`; }
/** The Supply by sub switch's hint: airSupplyHint. */
function subSupplyHint(b, base) {
  const c = BOTS.cargosub.carry;
  if (!b.airSupply) return `On: a Cargo Sub from your nearest Sub Pen keeps this place stocked (its supply orders, Ammo for its warbots), ${c} goods a run: for a place no road reaches. It switches off by itself once a road from home reaches it.`;
  return !base ? 'Waiting for a Cargo Sub: none is based at a Sub Pen yet (order one in a pen\'s yard).' : `Supplied by Cargo Sub from the Sub Pen ${dirText(b, base)}, ${c} goods a run.` + (S.bots.some((u) => !u.dead && u.owner === b.owner && u.mission && u.mission.to === b.id) ? ' One is on its way.' : '');
}

/** The Army panel's Subs tab (refreshSpaceTab): every pen, and every submarine with its orders. */
function refreshSubTab() {
  const pens = myPads(), subs = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].sub);
  const sig = JSON.stringify([pens.map((b) => [b.id, b.yard]), subs.map((u) => [u.id, subStatus(u), u.torp, subQuietable(u), u.type === 'troopsub' ? [squadReady(u, 'warbot'), squadReady(u, 'worker')] : 0])]);
  if (sig === UI.armySig) return;
  UI.armySig = sig;
  const L = getE(S.players[ME].lander), at = (u) => u.inside && craftPad(u) && u.inside === craftPad(u).id && !u.mission;
  let h = '<div class="section-label">Sub Pens</div>';
  for (const b of pens) {
    const ord = b.yard ? Object.keys(b.yard).filter((k) => b.yard[k] > 0).map((k) => `${b.yard[k]} ${b.yard[k] === 1 ? BOTS[k].name : BOTS[k].plural}`) : [];
    h += `<div class="kv army-row"><span>${L ? `${dirText(L, b)} from the Command Base` : 'Sub Pen'}: ${padCraft(b).length} of ${SPACE.holds}${ord.length ? `; ordered ${ord.join(', ')}` : ''}</span><span>${BDEFS.subpen.yard.filter((k) => warOn() || !BOTS[k].war).map((k) => `<button class="btn small" data-act="yard" data-id="${b.id}" data-k="${k}">+ ${BOTS[k].name}</button>`).join('')}<button class="btn small ghost" data-act="showbld" data-id="${b.id}">Open</button></span></div>`;
  }
  const row = (u, btns) => `<div class="kv army-row"><span>${subPicture(u.type, u.owner)}<b>${BOTS[u.type].name}</b>: ${subStatus(u)}</span><span>${btns}${subQuietable(u) ? `<button class="btn small" data-act="subquiet" data-id="${u.id}">${u.quiet ? 'Engines on' : 'Engines off'}</button>` : ''}<button class="btn small ghost" data-act="showbot" data-id="${u.id}">Show</button></span></div>`;
  const of = (k) => subs.filter((u) => u.type === k), seats = BOTS.troopsub.seats, none = (s) => `<p class="hint">${s}</p>`;
  if (warOn()) {
    const P = of('pike');
    h += `<div class="section-label">Pikes <span class="label-note">${SUB.pike.tubes} torpedoes each</span></div>` + (P.length ? P.map((u) => row(u, `<button class="btn small" data-act="spgun" data-id="${u.id}">Attack</button><button class="btn small" data-act="sphome" data-id="${u.id}">Home</button>`)).join('') + '<div class="army-cmds"><button class="btn ghost" data-act="spselgun">Select all Pikes</button></div>'
      : none('None yet: order one at a Sub Pen (+ Pike above). Its torpedoes crack domes and sink submarines; Torpedo Turrets counter it.'));
  }
  const T = of('troopsub'), C = of('cargosub');
  h += '<div class="section-label">Troop Subs <span class="label-note">carry squads over the trenches</span></div>' + (T.length ? T.map((u) => row(u, at(u) ? `${warOn() ? `<button class="btn small" data-act="spsquad" data-k="warbot" data-id="${u.id}">${squadSays(u, 'warbot')}</button>` : ''}<button class="btn small" data-act="spsquad" data-k="worker" data-id="${u.id}">${squadSays(u, 'worker')}</button>` : '')).join('') : none(`None yet: order one at a Sub Pen (+ Troop Sub above). It lands up to ${seats} robots on open floor anywhere.`));
  h += '<div class="section-label">Cargo Subs <span class="label-note">goods and Drop Outposts</span></div>' + (C.length ? C.map((u) => row(u, at(u) ? `<button class="btn small" data-act="sppost" data-id="${u.id}">Drop Outpost</button>` : '')).join('') : none(`None yet: order one at a Sub Pen (+ Cargo Sub above). It keeps the places you switch to Supply by sub stocked, ${BOTS.cargosub.carry} goods a run.`));
  $('ar-body').innerHTML = iceWords(h);
}

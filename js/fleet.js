'use strict';
/*
 * Terrafall — space expansion phase 3, The Void Fleet: the capital ships' look and panels (the rules in js/sim.js: CAPITAL,
 * updateCapital, capHit, the Flagship's deck and aura, the Line Ship's broadsides; the map: voidMap in js/world.js). Looks
 * and panels only: nothing here changes what the game decides but through an order (js/orders.js: capital, fyard), so the
 * look may use Math.random and the real clock.
 *
 *   - The ships (art: renderer/b/capital.js, renderer/tools/render_capital.sh, installed by renderer/tools/install_capital.py;
 *     straight down, nose east, the lazy space-art bundle with its re-lit sets): the Flagship (the canvas's "Tender": a
 *     long faceted hull, the docking collar it rides under its Carrier by, a flight deck with two launch rails, four
 *     point-defence sponsons, four great engines) and the Line Ship (the canvas's "Line": an armoured hull with belt plates,
 *     two twin turrets, a spinal gun). Extra frames: the Flagship's launch rails lit (flagship-launch) while a Gunship goes
 *     up off its deck, the Line Ship's turrets trained to port or starboard and firing (line-fireL, line-fireR).
 *   - In code: the Flagship's main battery (two heavy turrets fore and aft, trained on what they fire at, a flash and smoke
 *     at the muzzles, the barrels kicking back: drawCapBattery), the engines' small flames (longer under way: spaceFlame), its
 *     shadow on whatever plates or rock it flies over (spaceCast), the shield (a soft pale-blue bubble round the hull, clearer
 *     in the middle, brighter toward the sun, no line: capSkin; the panels round the place a shot lands light up; it flickers
 *     and breaks up as it fails; it draws back round from the stern as it recharges), the broadsides' muzzle flashes and
 *     shells, the launch rail's streak, the ship breaking up, the two bars over it (shield, then hull). With no art everything is drawn in code.
 *   - The home stations' decks are painted as Orbital platforms' decks (orbDeckPaint), the rocks as The Ring's.
 *   - Panels: a capital ship's rows, buttons and orders (capRows, capButtons), the Flagship's deck (its yard), the Army
 *     panel's capital ships, the map pick (tapping its hull), the minimap's marks.
 */

/** The art's frames in tiles across (the top views' W in renderer units / 10), the hull's half-sizes for the shield, the look's colours. */
const FLEET_LOOK = {
  frame: { flagship: 6.8, line: 5.0 },
  hull: { flagship: [3.05, 0.95], line: [2.25, 0.6] }, // (half length, half width in tiles: the shield is drawn round this)
  shield: '120,200,255', rim: '200,236,255',
  // the engines' nozzles, as fractions of the frame from its middle (nose east)
  eng: { flagship: [[-0.470, -0.049], [-0.470, -0.0163], [-0.470, 0.0163], [-0.470, 0.049]], line: [[-0.470, -0.0319], [-0.470, 0], [-0.470, 0.0319]] },
  // its turrets' muzzles (a broadside's flashes): fractions of the frame along it, and out to the side
  guns: { line: [[0.12, 0.06], [-0.05, 0.06], [0.3, 0.02]] },
  // the Flagship's main battery: its two turrets along its centreline (fractions of the frame: CAPITAL.flagship.battery.at
  // times its reach over the frame), their housing's radius and barrels' length (tiles)
  battery: { r: 0.42, len: 0.85, art: 2.9, reach: 0.45, ring: 0.146 }, // (with the art: its frame across in tiles, 2.4 drawn about a fifth larger; the muzzles, and its team ring's radius, as shares of it)
  // the Flagship's launch rails along its deck: [from, to] along it, their side offsets
  rails: { from: -0.22, to: 0.24, off: [-0.045, 0.045] },
  shell: { core: '#fff6e0', glow: '#ffae4a' },
  plume: '#ffc47a',
};

/** The picture for capital ship u now, by name: firing (a Line Ship's turrets trained), launching (the Flagship's rails lit), or plain. */
function capKey(u) {
  if (u.type === 'line') { const f = capFxOf(u, 'broadside'); if (f) return f.side > 0 ? 'line-fireR' : 'line-fireL'; } else if (capFxOf(u, 'caplaunch')) return 'flagship-launch';
  return u.type;
}
/** The same as a finished sprite, by day, nose east (where js/space-lit.js can't light its own). */
function capArt(u) { return artFor(capKey(u), u.owner) || artFor(u.type, u.owner); }
/** The newest live effect of `type` on capital ship u (a hit, a launch, a broadside), or null. */
function capFxOf(u, type) {
  let best = null;
  for (const f of S.fx) if (f.type === type && f.u === u.id && f.t >= 0 && f.t < f.life && (!best || f.t < best.t)) best = f;
  return best;
}

/** A point on capital ship u's frame (fractions fx along, fy across, of its frame F px) on screen, from its middle (sx, sy). */
function capPt(u, sx, sy, F, fx, fy) {
  const c = Math.cos(u.face || 0), s = Math.sin(u.face || 0);
  return [sx + (fx * c - fy * s) * F, sy + (fx * s + fy * c) * F];
}

/** Capital ship u at (sx, sy) on screen (its middle), tile size z. */
function drawCapital(ctx, u, sx, sy, z) {
  const F = z * FLEET_LOOK.frame[u.type], f = u.face || 0, art = capArt(u), H = FLEET_LOOK.hull[u.type], key = capKey(u);
  const bob = Math.sin(spaceTime() * 0.9 + u.id) * 0.03 * z, y = sy - z * 0.35 + bob;
  // Its shadow, on whatever deck or rock is under it (nothing is under it over the void).
  spaceCast(ctx, key, art, u.x, u.y, 0.9, sx - u.x * z, sy - u.y * z, z, F, f, 0.46);
  // The engines: a glow in each nozzle, a flame behind it as it gets under way.
  const go = clamp((u.vel || 0) / (BOTS[u.type].speed || 1), 0, 1);
  FLEET_LOOK.eng[u.type].forEach(([ex, ey], n) => { const [x0, y0] = capPt(u, sx, y, F, ex, ey); spaceFlame(ctx, x0, y0, f, F * (0.035 + 0.12 * go), F * (0.030 + 0.012 * go), 0.55 + 0.45 * go, u.id + n); });
  if (drawLit(ctx, key, u.owner, sx, y, F, f)); else if (art) drawArt(ctx, art, sx, y, F, f);
  else capCodeHull(ctx, u, sx, y, z);
  // A Gunship going up off the Flagship's deck: a streak of light down its launch rail.
  const L = u.type === 'flagship' && capFxOf(u, 'caplaunch');
  if (L) {
    const k = L.t / L.life, Rl = FLEET_LOOK.rails, off = L.rail > 0 ? Rl.off[1] : Rl.off[0], q = clamp(k / 0.6, 0, 1);
    const [ax, ay] = capPt(u, sx, y, F, Rl.from, off), [bx, by] = capPt(u, sx, y, F, Rl.from + (Rl.to - Rl.from) * q, off);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.strokeStyle = PLAYER_COLORS[u.owner] || '#9fe8ff'; ctx.globalAlpha = 0.8 * (1 - k); ctx.lineWidth = Math.max(1.5, z * 0.08);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, z * 0.025); ctx.stroke();
    ctx.globalAlpha = 0.8 * (1 - k); ctx.drawImage(spPool([214, 240, 255]), bx - z * 0.4, by - z * 0.4, z * 0.8, z * 0.8);
    ctx.restore();
  }
  // The Flagship's main battery: two heavy turrets, fore and aft, trained on what they fire at (forward when quiet), a flash
  // and smoke at the muzzles as they fire, the barrels kicking back.
  if (u.type === 'flagship') drawCapBattery(ctx, u, sx, y, z, F);
  // A broadside: flashes and smoke at the turrets on that side.
  const B = u.type === 'line' && capFxOf(u, 'broadside');
  if (B) for (const [gx, gy] of FLEET_LOOK.guns.line) { const [mx, my] = capPt(u, sx, y, F, gx, gy * B.side * 2.2); capMuzzle(ctx, mx, my, f + B.side * Math.PI / 2, z, B.t / B.life); }
  drawCapShield(ctx, u, sx, y, z);
  if (R.clean) return;
  // Its two bars: the shield (pale blue) over the hull.
  const sel = typeof UI !== 'undefined' && ((UI.selSet && UI.selSet.has(u.id)) || UI.selBot === u.id || (UI.sel && UI.sel.includes(u.id)));
  const max = CAPITAL[u.type].sh, cs = u.cs ?? max, hurt = u.hp < u.maxHp || cs < max;
  if (R.clean < 2 && (sel || (hurt && R.hpBars !== false))) {
    const w = z * H[0] * 1.2, bh = Math.max(2, z * 0.07), bx = sx - w / 2, by = y - H[1] * z - z * 0.9;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx - 1, by - 1, w + 2, bh * 2 + 4);
    ctx.fillStyle = '#78c8ff'; ctx.fillRect(bx, by, w * clamp(cs / max, 0, 1), bh);
    const fr = u.hp / u.maxHp;
    ctx.fillStyle = cbc(fr > 0.6 ? '#7bea6b' : fr > 0.3 ? '#ffd166' : '#ff5a5a'); ctx.fillRect(bx, by + bh + 2, w * clamp(fr, 0, 1), bh);
  }
  if (sel) {
    ctx.strokeStyle = PLAYER_COLORS[u.owner] || '#fff'; ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.setLineDash([z * 0.3, z * 0.18]);
    ctx.beginPath(); ctx.ellipse(sx, y, (H[0] + 0.6) * z, (H[1] + 0.6) * z, f, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
}

/** The Flagship's two battery turrets at (sx, sy) (its hull's middle on screen), its frame F px: housings, twin barrels, the flash as they fire. */
function drawCapBattery(ctx, u, sx, sy, z, F) {
  const B = FLEET_LOOK.battery, fire = capFxOf(u, 'battery'), k = fire ? fire.t / fire.life : 1, col = PLAYER_COLORS[u.owner] || '#fff';
  const aim = fire ? fire.a : u.face || 0, kick = fire ? Math.max(0, 1 - k * 3) * 0.18 : 0;
  const art = artFor('flagship-gun', u.owner), G = B.art * z; // (the Twin barbette, ART_GUIDE Batch 68: turned to its aim, kicked back as it fires)
  for (const at of CAPITAL.flagship.battery.at) {
    const [tx, ty] = capPt(u, sx, sy, F, (at * CAPITAL.r.flagship) / FLEET_LOOK.frame.flagship, 0), r = B.r * z;
    if (art) {
      const gx = tx - Math.cos(aim) * kick * z, gy = ty - Math.sin(aim) * kick * z, own = drawLit(ctx, 'flagship-gun', u.owner, gx, gy, G, aim), lit = !own && TOD.active && TOD.state ? TOD.state.lights || 0 : 0;
      if (!own) drawArt(ctx, art, gx, gy, G, aim);
      if (lit > 0.02) { // (at dusk and night its team ring still lit, as the code's was: the graded art goes dark)
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7 * lit; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, z * 0.05);
        ctx.beginPath(); ctx.arc(gx, gy, B.ring * G, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      if (!fire || k > 0.6) continue;
      capMuzzle(ctx, tx + Math.cos(aim) * B.reach * G, ty + Math.sin(aim) * B.reach * G, aim, z, k / 0.6);
      continue;
    }
    ctx.save(); ctx.translate(tx, ty);
    // the barrels (under the housing's front), recoiling as they fire
    ctx.rotate(aim);
    ctx.fillStyle = '#2a2f35'; ctx.strokeStyle = '#121518'; ctx.lineWidth = Math.max(0.8, z * 0.025);
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.rect(r * 0.2 - kick * z, s * r * 0.34 - z * 0.065, B.len * z, z * 0.13); ctx.fill(); ctx.stroke(); }
    // the housing: a squat armoured dome, a team-coloured band
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#8d949c'); g.addColorStop(1, '#3b4148');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, z * 0.045); ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    if (!fire || k > 0.6) continue;
    capMuzzle(ctx, tx + Math.cos(aim) * (r * 0.2 + B.len * z), ty + Math.sin(aim) * (r * 0.2 + B.len * z), aim, z, k / 0.6);
  }
}

/** The battery's muzzle flash and smoke at (mx, my), fired toward aim, q from 0 (the shot) to 1 (gone): as the broadsides'. */
function capMuzzle(ctx, mx, my, aim, z, q) {
  const c = Math.cos(aim), sn = Math.sin(aim), puff = spPool([150, 156, 168]), hot = spPool([255, 206, 140]), r = z * (0.30 + 0.25 * q), s = z * (0.28 + 0.55 * q);
  ctx.save(); ctx.globalAlpha *= 0.42 * (1 - q); ctx.drawImage(puff, mx + c * z * (0.35 + 0.8 * q) - s, my + sn * z * (0.35 + 0.8 * q) - s, 2 * s, 2 * s); ctx.restore();
  if (q > 0.55) return;
  const k = 1 - q / 0.55; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= k; ctx.drawImage(hot, mx + c * z * 0.12 - r, my + sn * z * 0.12 - r, 2 * r, 2 * r); ctx.restore();
  spaceFlame(ctx, mx, my, aim + Math.PI, z * (0.5 + 0.5 * k), z * 0.34, k, 1); // (the flash, a tongue out of the muzzle)
}

/** Capital ship u drawn plainly in code (no art yet): a faceted hull in gunmetal, its team strips, deck or turrets. */
function capCodeHull(ctx, u, sx, sy, z) {
  const H = FLEET_LOOK.hull[u.type], L = H[0] * z, W = H[1] * z, col = PLAYER_COLORS[u.owner] || '#fff';
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(u.face || 0);
  ctx.fillStyle = '#3d444b'; ctx.strokeStyle = '#1a1d21'; ctx.lineWidth = Math.max(1, z * 0.04);
  ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L * 0.78, -W); ctx.lineTo(-L * 0.92, -W); ctx.lineTo(-L, -W * 0.6); ctx.lineTo(-L, W * 0.6); ctx.lineTo(-L * 0.92, W); ctx.lineTo(L * 0.78, W); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, z * 0.05);
  ctx.beginPath(); ctx.moveTo(L * 0.7, -W * 0.85); ctx.lineTo(-L * 0.85, -W * 0.85); ctx.moveTo(L * 0.7, W * 0.85); ctx.lineTo(-L * 0.85, W * 0.85); ctx.stroke();
  if (u.type === 'flagship') { ctx.fillStyle = '#4a4238'; ctx.fillRect(-L * 0.45, -W * 0.5, L * 1.05, W); ctx.fillStyle = '#e0b040'; ctx.fillRect(-L * 0.45, -W * 0.5, z * 0.08, W); ctx.fillRect(L * 0.58, -W * 0.5, z * 0.08, W); }
  else { ctx.fillStyle = '#5a6168'; for (const x of [0.2, -0.15]) { ctx.beginPath(); ctx.arc(L * x, 0, W * 0.55, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = '#23272b'; ctx.fillRect(L * 0.5, -z * 0.06, L * 0.6, z * 0.12); }
  ctx.restore();
}

/* -- the shield */

/** The shield's hexagon panels round a `type` (made once): their middles and corners in shares of its half length and half width, a seed each. */
const _capCells = {};
function capCells(type) {
  if (_capCells[type]) return _capCells[type];
  const out = [], H = FLEET_LOOK.hull[type], a = H[0] + 0.75, b = H[1] + 0.75, r = 0.27, h = r * Math.sqrt(3);
  for (let row = -9; row <= 9; row++) for (let col = -14; col <= 14; col++) {
    const x = col * r * 1.5, y = row * h + (col % 2 ? h / 2 : 0), u = x / a, v = y / b;
    if (u * u + v * v > 0.90) continue;
    const pts = [];
    for (let k = 0; k < 6; k++) pts.push([(x + Math.cos((k * Math.PI) / 3) * r * 0.93) / a, (y + Math.sin((k * Math.PI) / 3) * r * 0.93) / b]);
    out.push({ u, v, pts, n: hash2(col + 50, row + 50, 77) });
  }
  return (_capCells[type] = out);
}
/** The shield's skin for a `type` at heading n of 24: a thin bubble seen from above, nearly clear over the ship, thicker toward its edge, brightest where it faces the sun, fading out with no line round it. Kept. */
const _capSkin = new Map();
function capSkin(type, n) {
  const id = type + n + '|' + (R.gpuResets || 0); let c = _capSkin.get(id); if (c) return c;
  const H = FLEET_LOOK.hull[type], a = H[0] + 0.75, b = H[1] + 0.75, W = 224, h = Math.round((W * b) / a), t = (n / 24) * Math.PI * 2, [X, Y] = SPACE_LIT.sun, l = Math.hypot(X, Y), lx = (X * Math.cos(t) + Y * Math.sin(t)) / l, ly = (-X * Math.sin(t) + Y * Math.cos(t)) / l;
  c = document.createElement('canvas'); c.width = W; c.height = h; const g = c.getContext('2d'), im = g.createImageData(W, h), q = im.data;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < W; x++, o += 4) {
    const u = ((x + 0.5) / W) * 2 - 1, v = ((y + 0.5) / h) * 2 - 1, r = Math.hypot(u, v); if (r >= 1) continue;
    const nx = u / a, ny = v / b, m = Math.hypot(nx, ny) || 1, s = Math.max(0, (nx * lx + ny * ly) / m), e = clamp((1 - r) / 0.085, 0, 1), skin = Math.pow(r, 6.5) * e * e * (3 - 2 * e), k = 0.014 + skin * (0.20 + 0.75 * s ** 2.5), w = clamp(s * s * skin * 0.9, 0, 0.6);
    q[o] = 112 + 143 * w; q[o + 1] = 188 + 62 * w; q[o + 2] = 255; q[o + 3] = 255 * Math.min(0.8, k);
  }
  g.putImageData(im, 0, 0); if (_capSkin.size > 120) _capSkin.clear(); _capSkin.set(id, c); return c;
}

/**
 * Capital ship u's shield round its hull at (sx, sy): idle, a faint skin, brighter at the edge that faces the sun; a hit lights
 * the panels round where it lands; failing (under a quarter), it flickers; down, nothing but a few sparks; recharging, it
 * draws back round from the stern; up again, a flash all over.
 */
function drawCapShield(ctx, u, sx, sy, z) {
  const max = CAPITAL[u.type].sh, cs = u.cs ?? max, H = FLEET_LOOK.hull[u.type], a = (H[0] + 0.75) * z, b = (H[1] + 0.75) * z, f = u.face || 0, t = natStill() ? 0 : R.time || 0;
  const hits = S.fx.filter((q) => q.u === u.id && q.t >= 0 && q.t < q.life && (q.type === 'caphit' || q.type === 'capfall' || q.type === 'capup'));
  const fall = hits.find((q) => q.type === 'capfall'), up = hits.find((q) => q.type === 'capup');
  const frac = clamp(cs / max, 0, 1), col = FLEET_LOOK.shield;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(f); ctx.globalCompositeOperation = 'lighter'; const ga = ctx.globalAlpha;
  if (cs <= 0 && !fall) {
    // Down: a few motes where it was.
    for (let k = 0; k < 5; k++) { const q = (t * 0.3 + k * 0.37 + u.id * 0.1) % 1, an = k * 1.7 + u.id; ctx.fillStyle = `rgba(${col},${0.35 * (1 - q)})`; ctx.fillRect(Math.cos(an) * a * (0.9 + q * 0.3), Math.sin(an) * b * (0.9 + q * 0.3), 2, 2); }
    ctx.restore(); return;
  }
  // How much of it is there: recharging, it closes round from the stern (the arc's half-angle grows with its strength).
  const recharging = cs < max && S.time - (u.csT ?? -99) >= CAPITAL.wait, arc = recharging ? Math.PI * clamp(frac * 1.15, 0.05, 1) : Math.PI, whole = arc >= Math.PI - 1e-3;
  let alpha = 0.55 + 0.45 * frac;
  if (frac < 0.25 && !recharging) alpha *= 0.5 + 0.5 * (Math.sin(t * 17 + u.id) > -0.2 ? 1 : 0.2); // (failing: it flickers)
  if (fall) alpha *= Math.max(0, 1 - fall.t / fall.life) * (Math.sin(t * 40) > 0 ? 1 : 0.4);
  const flash = (up ? 1.2 * (1 - up.t / up.life) : 0) + hits.reduce((v, h) => Math.max(v, h.type === 'caphit' ? (h.drain ? 1.3 : 0.35) * (1 - h.t / h.life) : 0), 0);
  // The skin (while it closes, only as far round as it has come).
  const skin = capSkin(u.type, ((Math.round((f / (Math.PI * 2)) * 24) % 24) + 24) % 24), put = (k) => { ctx.globalAlpha = ga * Math.min(1, k); ctx.drawImage(skin, -a, -b, 2 * a, 2 * b); };
  if (!whole) { ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.ellipse(0, 0, a * 1.1, b * 1.1, 0, Math.PI - arc, Math.PI + arc); ctx.closePath(); ctx.clip(); }
  put(alpha); if (flash > 0.02) put(alpha * flash);
  // Its panels: a shimmer drifting along it, and those round a hit lit up (breaking off one by one as it fails).
  if (z >= 12 && gfxStep() !== 'saver') {
    const marks = hits.filter((h) => h.type === 'caphit' && !h.drain).map((h) => { const la = h.a - f; return [Math.cos(la) * 0.86, Math.sin(la) * 0.86, 1 - h.t / h.life]; }), lots = [[], [], [], []];
    for (const c of capCells(u.type)) {
      if (fall && c.n < fall.t / fall.life) continue;
      let k = 0.05 * Math.pow(Math.max(0, Math.cos(c.u * 2.2 + c.v * 0.8 - t * 1.1)), 8) * (0.4 + c.n);
      for (const [x, y, s] of marks) { const d = Math.hypot((c.u - x) * a, (c.v - y) * b) / (z * 1.15); if (d < 1) k += 0.6 * s * (1 - d) * (0.5 + 0.7 * c.n); }
      if (k > 0.012) lots[k < 0.05 ? 0 : k < 0.14 ? 1 : k < 0.3 ? 2 : 3].push(c);
    }
    lots.forEach((L, k) => { if (!L.length) return; ctx.globalAlpha = ga * alpha * [0.035, 0.08, 0.17, 0.30][k]; ctx.fillStyle = k > 2 ? `rgb(${FLEET_LOOK.rim})` : `rgb(${col})`; ctx.beginPath(); for (const c of L) { ctx.moveTo(c.pts[0][0] * a, c.pts[0][1] * b); for (let q = 1; q < 6; q++) ctx.lineTo(c.pts[q][0] * a, c.pts[q][1] * b); ctx.closePath(); } ctx.fill(); });
  }
  if (!whole) ctx.restore();
  ctx.globalAlpha = ga;
  // Where a shot lands: a small hot spot on the skin.
  for (const h of hits) {
    if (h.type !== 'caphit' || h.drain) continue;
    const k = h.t / h.life, la = h.a - f, px = Math.cos(la) * a * 0.9, py = Math.sin(la) * b * 0.9, r = z * (0.3 + 0.35 * k), g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(240,250,255,${0.9 * (1 - k)})`); g.addColorStop(0.35, `rgba(${col},${0.45 * (1 - k)})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
  }
  // Failing: shards flying off it.
  if (fall) {
    const k = fall.t / fall.life; ctx.fillStyle = `rgba(${FLEET_LOOK.rim},${0.8 * (1 - k)})`;
    for (let q = 0; q < 14; q++) { const an = q * 0.45 + u.id, r = 0.92 + k * (0.4 + (q % 3) * 0.2), w = z * (0.05 + 0.05 * (q % 3)); ctx.save(); ctx.translate(Math.cos(an) * a * r, Math.sin(an) * b * r); ctx.rotate(an * 3 + k * 4); ctx.fillRect(-w, -w * 0.35, w * 2, w * 0.7); ctx.restore(); }
  }
  // Recharging: its leading edges glow.
  if (!whole) for (const s of [-1, 1]) {
    const an = Math.PI + s * arc, px = Math.cos(an) * a * 0.88, py = Math.sin(an) * b * 0.88, g = ctx.createRadialGradient(px, py, 0, px, py, z * 0.4);
    g.addColorStop(0, 'rgba(225,244,255,0.85)'); g.addColorStop(0.35, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, z * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/* -- the shells and the breaking up */

/** A Line Ship's shell, or the Flagship's battery's (fx 'capshell', `big`): a bright slug with a short trail flying to its mark, then a flash where it lands. */
function drawCapShell(ctx, f, ox, oy, z) {
  const k = f.t / f.life, fly = 0.8, x0 = ox + f.x * z, y0 = oy + f.y * z - z * 0.35, x1 = ox + f.x2 * z, y1 = oy + f.y2 * z - z * 0.2, L = FLEET_LOOK.shell;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  if (k < fly) {
    const q = k / fly, hx = x0 + (x1 - x0) * q, hy = y0 + (y1 - y0) * q - Math.sin(q * Math.PI) * z * 0.3, len = Math.hypot(x1 - x0, y1 - y0) || 1, tl = Math.min(len * q, z * 0.9);
    const tx = hx - ((x1 - x0) / len) * tl, ty = hy - ((y1 - y0) / len) * tl;
    const big = f.big ? 1.5 : 1; // (the Flagship's battery: a heavier shell)
    ctx.strokeStyle = L.glow; ctx.globalAlpha = 0.4; ctx.lineWidth = Math.max(2, z * 0.11 * big); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = L.core; ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1, z * 0.05 * big); ctx.stroke();
  } else {
    const q = (k - fly) / (1 - fly), r = z * (0.28 + 0.42 * q) * (f.big ? 1.4 : 1), P = spPool([255, 178, 92]), W = spPool([255, 244, 220]), h = r * 0.5;
    ctx.globalAlpha = 1 - q; ctx.drawImage(P, x1 - r, y1 - r, 2 * r, 2 * r); ctx.globalAlpha = (1 - q) ** 2; ctx.drawImage(W, x1 - h, y1 - h, 2 * h, 2 * h);
    ctx.strokeStyle = L.glow; ctx.globalAlpha = 0.9 * (1 - q); ctx.lineWidth = Math.max(1, z * 0.02); // (sparks off the plates)
    ctx.beginPath(); for (let n = 0; n < 7; n++) { const a = n * 0.9 + f.x2 * 3, e = r * (0.5 + 0.9 * q) * (0.6 + 0.5 * ((n * 0.37) % 1)); ctx.moveTo(x1 + Math.cos(a) * e * 0.7, y1 + Math.sin(a) * e * 0.7); ctx.lineTo(x1 + Math.cos(a) * e, y1 + Math.sin(a) * e); } ctx.stroke();
  }
  ctx.restore();
}

/** A capital ship breaking up (capDown's effect, which carries the ship's own type for its name): its hull drifting apart in two, dark and burning, fading out. */
function drawCapDie(ctx, f, ox, oy, z) {
  const k = f.t / f.life, x = ox + f.x * z, y = oy + f.y * z - z * 0.35, F = z * FLEET_LOOK.frame[f.type], art = artFor(f.type, f.owner);
  ctx.save(); ctx.globalAlpha *= Math.max(0, 1 - k * k);
  for (const s of [-1, 1]) {
    ctx.save();
    const c = Math.cos(f.face), sn = Math.sin(f.face), n = z * 0.4 * k * s;
    ctx.translate(x + c * n, y + sn * n); ctx.rotate(f.face + s * 0.12 * k);
    ctx.beginPath(); ctx.rect(s > 0 ? 0 : -F, -F, F, F * 2); ctx.clip();
    // (turned back by its own heading: the light on it stays where it is)
    ctx.rotate(-f.face);
    if (drawLit(ctx, f.type, -1, 0, 0, F, f.face)); else if (art) drawArtRaw(ctx, art, 0, 0, F, f.face); else { ctx.rotate(f.face); ctx.fillStyle = '#2a2d31'; ctx.fillRect(-F * 0.4, -F * 0.08, F * 0.8, F * 0.16); ctx.rotate(-f.face); }
    ctx.globalAlpha *= 0.2 + 0.4 * k; litShadow(ctx, f.type, 0, 0, F, f.face); // (burnt dark)
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let q = 0; q < 6; q++) {
    const l = F * (0.36 - 0.14 * q) * (q % 2 ? 1 : -0.8), w = F * 0.05 * Math.sin(q * 2.3), c = Math.cos(f.face), sn = Math.sin(f.face), px = x + c * l - sn * w, py = y + sn * l + c * w, rr = z * (0.22 + 0.3 * Math.abs(Math.sin(spaceTime() * 9 + q)));
    ctx.drawImage(spPool([255, 160, 80]), px - rr, py - rr, 2 * rr, 2 * rr); ctx.drawImage(spPool([255, 236, 200]), px - rr * 0.4, py - rr * 0.4, rr * 0.8, rr * 0.8);
  }
  ctx.restore();
}

/** From spaceDrawAir (js/space.js), before the small craft: the capital ships in view, and their dying hulks. */
function fleetDrawAir(ctx, ox, oy, z, inView) {
  for (const f of S.fx) if ((f.type === 'flagship' || f.type === 'line') && f.t >= 0 && inView(f.x, f.y, 6)) drawCapDie(ctx, f, ox, oy, z);
  for (const u of S.bots) if (!u.dead && BOTS[u.type].capital && inView(u.x, u.y, 6)) drawCapital(ctx, u, ox + u.x * z, oy + u.y * z, z);
}
/** From spaceDrawAir's effects: a Line Ship's shells. True if it drew `f`. */
function fleetDrawFx(ctx, f, ox, oy, z) {
  if (f.type === 'capshell') { drawCapShell(ctx, f, ox, oy, z); return true; }
  return false;
}

/* -- the home stations (paintTile, drawVoidTile) */

/** Is tile (i, j) on a home station's deck (its box: voidMap), not a rock? */
function vfStationAt(i, j) { return !!(S.vf && S.vf.st.some((r) => i >= r.x0 && i <= r.x1 && j >= r.y0 && j <= r.y1)); }

/* -- picking one on the map, and the minimap */

/** The capital ship whose hull is under (wx, wy) (an ellipse round it), with how near its middle: [d2, u] or null. */
function capAtTap(u, wx, wy) {
  const H = FLEET_LOOK.hull[u.type], dx = wx - u.x, dy = wy + 0.35 - u.y, c = Math.cos(u.face || 0), s = Math.sin(u.face || 0);
  const lx = dx * c + dy * s, ly = -dx * s + dy * c, e = sq(lx / (H[0] + 0.2)) + sq(ly / (H[1] + 0.3));
  return e <= 1 ? e * 0.5 : -1;
}
/** On the minimap: each capital ship a bar along its heading in its colour, the Flagship's ringed. */
function fleetMinimap(ctx, sx, sy) {
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].capital) continue;
    const x = u.x * sx, y = u.y * sy, L = FLEET_LOOK.hull[u.type][0], c = Math.cos(u.face || 0), s = Math.sin(u.face || 0);
    ctx.strokeStyle = '#0b1420'; ctx.lineWidth = Math.max(3, sx * 1.4); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - c * L * sx, y - s * L * sy); ctx.lineTo(x + c * L * sx, y + s * L * sy); ctx.stroke();
    ctx.strokeStyle = PLAYER_COLORS[u.owner] || '#fff'; ctx.lineWidth = Math.max(2, sx * 0.9); ctx.stroke();
    if (u.type === 'flagship') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, Math.max(4, sx * 3.6), 0, Math.PI * 2); ctx.stroke(); }
  }
}

/* -- panels */

/** What capital ship u is doing, in words (lower case first). */
function capStatus(u) {
  const T = u.task, max = CAPITAL[u.type].sh, sh = u.cs <= 0 ? 'its shield down' : u.cs < max ? (S.time - (u.csT ?? -99) >= CAPITAL.wait ? 'its shield recharging' : 'its shield taking hits') : '';
  let s;
  if (evacAway(u)) s = 'keeping clear of the nuclear blast';
  else if (u.type === 'flagship') s = T && T.type === 'move' ? 'under way' : 'holding position';
  else if (u.rearm) s = flagshipOf(u.owner) ? 'out of shells: rearming beside the Flagship' : 'out of shells: rearming over a Launch Pad';
  else if (T && (T.type === 'attack' || T.type === 'hunt')) { const g = lineGoal(u); s = g ? `closing to fire on ${g.ent === 'b' ? 'the enemy ' + BDEFS[g.type].name : 'an enemy ' + BOTS[g.type].name}` : 'looking for a target'; }
  else if (T && T.type === 'hold') s = 'holding its spot, firing at anything in reach';
  else s = flagshipOf(u.owner) ? 'escorting the Flagship' : 'holding where it is';
  return sh ? `${s}; ${sh}` : s;
}

/** The rows on a capital ship's panel: its shield and hull, its guns, its magazine or its deck. */
function capRows(u) {
  const C = CAPITAL[u.type], max = C.sh, cs = Math.round(u.cs ?? max), wait = Math.max(0, CAPITAL.wait - (S.time - (u.csT ?? -99)));
  const bar = (k, n, m, c) => `<div class="kv"><span>${k}</span><span>${n} of ${m}</span></div><div class="bar battery"><div style="width:${Math.round(clamp(n / m, 0, 1) * 100)}%;background:${c}"></div></div>`;
  let h = bar('Shield', cs, max, '#78c8ff') + bar('Hull', Math.round(u.hp), u.maxHp, u.hp / u.maxHp > 0.6 ? '#7bea6b' : u.hp / u.maxHp > 0.3 ? '#ffd166' : '#ff5a5a');
  h += `<p class="hint">${cs <= 0 ? 'Shield down: the hull takes every hit.' : cs < max ? (wait > 0 ? `Shield recharging in ${Math.ceil(wait)} s, if nothing hits it.` : 'Shield recharging.') : 'Shield up.'} It takes every hit first and recharges ${C.regen} a second once nothing has hit it for ${CAPITAL.wait} s. A Disruptor Tower's pulse drains it ${CAPITAL.disrupt} times as fast.</p>`;
  if (u.type === 'line') {
    h += `<div class="kv"><span>Broadsides</span><span>${C.salvo} shells every ${C.reload} s out to ${C.range} tiles from its hull (${C.bldRange} against a building, farther than Point-Defense and Disruptors reach). Damage: ${C.cap} to a capital ship, ${C.bld} to a building, ${C.bot} to a robot, ${C.craft} to a small craft</span></div>`;
    h += `<div class="kv"><span>Magazine</span><span>${Math.floor(u.mag ?? C.mag)} of ${C.mag} shells${u.rearm ? ' (rearming)' : ''}</span></div>`;
  } else {
    h += `<div class="kv"><span>Main battery</span><span>two heavy turrets, each firing a shell every ${C.battery.reload} s at enemy capital ships within ${C.battery.range} tiles of its hull. ${C.battery.cap} damage a shell</span></div>`;
    h += `<div class="kv"><span>Point-defense</span><span>bursts at enemy craft within ${C.pd.range} tiles of its hull, Gunships first</span></div>`;
    h += `<div class="kv"><span>Aura</span><span>repairs, refuels and rearms your craft within ${C.aura} tiles of its hull</span></div>`;
    h += `<div class="kv"><span>Wing</span><span>${wingCraft(u).length} of ${C.wing} Gunships</span></div>`;
  }
  return h;
}

/** A capital ship's buttons (yours): the Flagship's deck and its move; a Line Ship's attack and escort. */
function capButtons(u) {
  if (u.type === 'flagship') {
    const L = BOTS.line, rd = (k) => { const r = BOTS[k].round || { alloy: 1, chip: 1 }, c = {}; for (const g in r) c[g] = r[g] * (BOTS[k].parts || 1); return costText(c); };
    const rows = CAPITAL.flagship.yard.filter((k) => warOn() || !BOTS[k].war).map((k) => `<div class="order-row yard-row" data-k="${k}"><span>${BOTS[k].plural}<small id="fy-${k}"></small></span><button class="btn" data-fy="${k}" data-d="1">+1</button><button class="btn ghost" data-fy="${k}" data-d="-99">Clear</button></div>`).join('');
    return `<div class="section-label">Deck <span class="label-note">parts come from your storage</span></div><div id="fy-rows">${rows}</div><div class="kv"><span id="fy-status"></span></div><div class="bar" id="fy-bar" hidden><div></div></div>
      <p class="hint">A Gunship costs ${rd('gunship')} and flies in the Flagship's wing to guard it (${CAPITAL.flagship.wing} at most). A Line Ship costs ${rd('line')} (${CAPITAL.line.most} at most for each colony). ${L ? '' : ''}</p>
      <div class="actions"><button class="btn primary" id="cap-move">Move: tap where</button><button class="btn" id="cap-stop">Hold here</button></div>
      <p class="hint">With a mouse, select it and right-click where to send it. It is slow. Its main battery fires at enemy capital ships close by, but it can't beat an escorted fleet alone, so keep your own Line Ships and Gunships around it. If it is destroyed, the game is over.</p>`;
  }
  return `<div class="actions"><button class="btn primary" id="cap-atk">Attack: tap a target</button><button class="btn" id="cap-home">${flagshipOf(u.owner) ? 'Escort the Flagship' : 'Stop'}</button></div>
    <p class="hint">Tap an enemy building, robot or ship to attack it, or open space to hold there. With a mouse, select it and right-click, as for warbots. When it is out of shells, it rearms beside your Flagship or over a Launch Pad.</p>`;
}
/** Refresh the Flagship's deck rows on its open panel (from the sheet's refresh). */
function renderFlagYard(u) {
  if (!$('fy-rows')) return;
  for (const k of CAPITAL.flagship.yard) {
    const el = $('fy-' + k); if (!el) continue;
    const n = (u.yard && u.yard[k]) || 0, parts = (u.yardParts && u.yardParts[k]) || 0;
    el.textContent = ` · ${k === 'gunship' ? `${wingCraft(u).length} in its wing` : `${lineCount(u.owner)} flying`}${n ? ` · ${n} ordered${parts ? `, ${parts} of ${BOTS[k].parts} parts in` : ''}` : ''}`;
  }
  $('fy-status').textContent = u.yardStatus || (u.yard ? '' : 'Nothing ordered');
  $('fy-bar').hidden = !flagYardKind(u);
  $('fy-bar').firstElementChild.style.width = `${Math.round((u.yardFrac || 0) * 100)}%`;
}
/** Wire a capital ship's buttons. */
function bindCapButtons(u) {
  for (const b of document.querySelectorAll('[data-fy]')) b.onclick = () => { sfx('click'); act('fyard', [u.id, b.dataset.fy, +b.dataset.d], () => renderFlagYard(u)); };
  if ($('cap-move')) $('cap-move').onclick = () => { sfx('click'); startSpaceMode('capmove', u.id); };
  if ($('cap-stop')) $('cap-stop').onclick = () => act('capital', [[u.id], 'home', 0, 0, 0], () => { sfx('order'); toast('The Flagship holds here.', 'info'); });
  if ($('cap-atk')) $('cap-atk').onclick = () => { sfx('click'); startSpaceMode('capatk', u.id); };
  if ($('cap-home')) $('cap-home').onclick = () => act('capital', [[u.id], 'home', 0, 0, 0], () => { sfx('order'); toast(flagshipOf(ME) ? 'The Line Ship goes back to escort the Flagship.' : 'The Line Ship holds where it is.', 'info'); });
  renderFlagYard(u);
}

/** The space mode's banner for a capital ship's pick (from showSpaceBanner). True if it was one. */
function capBanner(A, err) {
  if (A.kind === 'capmove') { showBanner(err + 'Tap where the <b>Flagship</b> goes. It can go anywhere, over space or a deck.', null, 'Cancel'); return true; }
  if (A.kind === 'capatk') { showBanner(err + 'Tap an <b>enemy</b> for the Line Ship to attack, or <b>open space</b> to hold there.', null, 'Cancel'); return true; }
  return false;
}
/** A tap in the space mode for a capital ship's pick (from spaceTap). True if it was one. */
function capSpaceTap(A, u, i, j, wx, wy) {
  if (A.kind === 'capmove') {
    if (!inMap(i, j)) { sfx('error'); showSpaceBanner('Outside the map.'); return true; }
    act('capital', [[u.id], 'move', 0, i, j], (n) => { if (!n) { sfx('error'); return; } sfx('order'); setMode('normal'); addFx('ring', i + 0.5, j + 0.5, { color: '#7dffa0' }); toast('The Flagship is under way.', 'info'); });
    return true;
  }
  if (A.kind !== 'capatk') return false;
  const b = buildingAtTap(i, j, wx, wy), foe = !b || !foes(b.owner, ME) ? spaceFoeAt(wx, wy) : null;
  const args = b && b.owner >= 0 && foes(b.owner, ME) ? ['attack', b.id, 0, 0] : foe ? ['hunt', foe.id, 0, 0] : inMap(i, j) ? ['hold', 0, i, j] : null;
  if (!args) { sfx('error'); showSpaceBanner('Outside the map.'); return true; }
  act('capital', [[u.id], ...args], (n) => {
    if (!n) { sfx('error'); showSpaceBanner('It can\'t take that order.'); return; }
    sfx('order'); setMode('normal'); addFx('ring', b ? b.x + 0.5 : foe ? foe.x : i + 0.5, b ? b.y + 0.5 : foe ? foe.y : j + 0.5, { color: args[0] === 'hold' ? '#7dffa0' : '#ff5a6e' });
    toast(args[0] === 'attack' ? `The Line Ship is attacking the ${BDEFS[b.type].name}.` : args[0] === 'hunt' ? `The Line Ship is attacking the ${BOTS[foe.type].name}.` : 'The Line Ship holds that spot.', 'info');
  });
  return true;
}

/** The Army panel's Space tab: your capital ships (from refreshSpaceTab), with their buttons. */
function capArmyRows() {
  const cs = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].capital);
  if (!cs.length && !S.vf) return '';
  const row = (u, btns) => `<div class="kv army-row"><span><b>${BOTS[u.type].name}</b>: ${capStatus(u)} <span class="label-note">shield ${Math.round(((u.cs ?? 0) / CAPITAL[u.type].sh) * 100)}%, hull ${Math.round((u.hp / u.maxHp) * 100)}%</span></span><span>${btns}<button class="btn small ghost" data-act="showbot" data-id="${u.id}">Show</button></span></div>`;
  let h = '<div class="section-label">Capital ships <span class="label-note">shields over their hulls</span></div>';
  h += cs.length ? cs.map((u) => row(u, u.type === 'line' ? `<button class="btn small" data-act="capatk" data-id="${u.id}">Attack</button><button class="btn small" data-act="caphome" data-id="${u.id}">Escort</button>` : `<button class="btn small" data-act="capmove" data-id="${u.id}">Move</button>`)).join('') + `<div class="army-cmds"><button class="btn ghost" data-act="capselline">Select all Line Ships</button></div>`
    : '<p class="hint">None yet: order a Line Ship at a Launch Pad (+ Line Ship) or on your Flagship\'s panel.</p>';
  return h;
}
/** A capital ship's button on the Army panel (from spaceArmyButton). True if it was one. */
function capArmyButton(btn, what, e) {
  switch (what) {
    case 'capatk': if (e) startSpaceMode('capatk', e.id); return true;
    case 'capmove': if (e) startSpaceMode('capmove', e.id); return true;
    case 'caphome': if (e) act('capital', [[e.id], 'home', 0, 0, 0], () => { UI.armySig = ''; }); return true;
    case 'capselline': { const ids = S.bots.filter((u) => !u.dead && u.owner === ME && u.type === 'line').map((u) => u.id); closeSheet(); selectBots(ids, false); if (UI.sel.length) toast(`${UI.sel.length} Line Ship${UI.sel.length > 1 ? 's' : ''} selected: ${onTouch() ? 'tap' : 'right-click'} an enemy to attack, open space to hold there.`, 'info'); return true; }
  }
  return false;
}

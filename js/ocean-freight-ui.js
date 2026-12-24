'use strict';
/*
 * The Grey Sound's Cargo Sub (the Barge) and Troop Sub (the Sledge) in their own pictures (renderer/tools/render_subs.sh,
 * art/sea/barge…, sledge…): their lamps, screws, holds, berths and ramp, how any submarine sinks when it's lost, and the
 * small pictures of the three in the panels. js/ocean-subs-ui.js draws the rest of them (the Pike, bars, marks, orders).
 * Looks only: nothing here is part of the simulation, and nothing is written to a submarine. What a picture needs to
 * remember (its lights fading, how far its ramp is) is kept beside it, in _freight.
 */

/** Where things are on each hull (bow along +x, tiles from its middle), and how it's drawn. */
const FREIGHT = {
  cargosub: { pic: 'barge', all: [], lamp: 0.75, dock: 0.8, turn: 9, // (dock: its size down in a Sub Pen's berth, seaDrawBuilding; turn: how fast its screws go at full speed)
    screws: [[-0.76, -0.276, 0.16, 110, 0.95], [-0.76, 0.276, 0.16, 110, 0.95]] }, // (x, y, how wide its wash is, its bubbles, how far they trail)
  troopsub: { pic: 'sledge', all: [], lamp: 0.68, dock: 0.68, turn: 8,
    screws: [[0.24, -0.508, 0.12, 26, 0.42], [0.24, 0.508, 0.12, 26, 0.42], [-0.71, -0.508, 0.15, 60, 0.85], [-0.71, 0.508, 0.15, 60, 0.85]],
    pods: [[0.33, -0.508], [0.33, 0.508], [-0.61, -0.508], [-0.61, 0.508]],
    berths: [-0.379, -0.074, 0.231], lane: 0.124, // (its berths' middles, the stern pair first, and how far off the middle line)
    hinge: -0.665, foot: -0.98, last: 12 }, // (the ramp's hinge, where a robot steps off it, and its last picture: down)
  sink: 2.8, wreck: 26, gone: 6, // (s: to the floor; lying there; and fading into the silt)
};
const _freight = new WeakMap(); // submarine -> what its picture remembers

/** Seconds of the game since the last frame, at most 0.1. */
function freightDt() { return Math.min(0.1, R.dt || 0) * ((typeof UI !== 'undefined' && UI.speed) || 1); }
const freightTo = (v, want, step) => v + clamp(want - v, -step, step);

/** Which way submarine u should point on screen: its heading; a Troop Sub setting down turns its stern to where the game lets its robots out, and one coming home turns as it will lie in its pen. */
function subHeading(u) {
  const F = u.sf;
  if (!F || (F.ph !== 'down' && F.ph !== 'ground')) return u.face || 0;
  if (F.ph === 'down' && F.pad && u.alt < 0.95) return 0;
  if (u.type !== 'troopsub' || F.pad) return (_freight.get(u) || {}).land ?? (u.face || 0);
  const st = freightState(u), t = tIdx(clamp(Math.floor(u.x), 0, S.W - 1), clamp(Math.floor(u.y), 0, S.H - 1));
  if (st.land === undefined || (st.landAt !== t && st.ramp < 0.05)) { const o = rampTile(t); st.landAt = t; st.land = o < 0 ? u.face || 0 : Math.atan2(((t / S.W) | 0) - ((o / S.W) | 0), (t % S.W) - (o % S.W)); }
  return st.land;
}

/** What the picture of submarine u remembers. */
function freightState(u) {
  let st = _freight.get(u);
  if (!st) _freight.set(u, (st = { lit: 0, go: 0, turn: (u.id * 0.7) % 4, ramp: u.ramp || 0, pool: 1, lev: undefined, kit: 0, dock: subDocked(u), silt: 9, alt: u.alt || 0, crew: new Map() }));
  return st;
}

/* ------------------------------------------------------------------ sheets of pictures */

/** Pictures `a` (one over the other) of sheet `name`, dissolved `f` of the way into `b`, about (0, 0) at u px a tile; only from x0 to x1 (tiles) if given. */
function seaSheet(ctx, name, u, a, b, f, x0 = -9, x1 = 9) {
  if (!seaImg(name)) return;
  const [l, t, r, m, cols, n] = window.SEA_ART[name], img = seaMip(name, (r - l) * cols * u), w = img.width / cols, h = img.height / Math.ceil(n / cols), k0 = clamp((x0 - l) / (r - l), 0, 1), k1 = clamp((x1 - l) / (r - l), 0, 1);
  if (k1 <= k0) return;
  const one = (g, q, x, y, W, H, s0, s1) => g.drawImage(img, (q % cols + s0) * w, ((q / cols) | 0) * h, (s1 - s0) * w, h, x, y, W, H);
  const X = (l + (r - l) * k0) * u, W = (r - l) * (k1 - k0) * u, Y = t * u, H = (m - t) * u;
  if (!b || f < 0.02) { for (const q of a) one(ctx, q, X, Y, W, H, k0, k1); return; }
  // both, each by its share: what is in the two of them stays solid
  const c = FREIGHT.mix || (FREIGHT.mix = document.createElement('canvas')), g = c.getContext('2d');
  if (c.width < w || c.height < h) { c.width = Math.max(c.width, Math.ceil(w)); c.height = Math.max(c.height, Math.ceil(h)); }
  g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; one(g, a[0], 0, 0, w, h, 0, 1);
  g.globalCompositeOperation = 'source-over'; for (const q of a.slice(1)) one(g, q, 0, 0, w, h, 0, 1);
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = `rgba(0,0,0,${1 - f})`; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = f; for (const q of b) one(g, q, 0, 0, w, h, 0, 1);
  ctx.drawImage(c, k0 * w, 0, (k1 - k0) * w, h, X, Y, W, H);
}
/** Four pictures of turning blades from picture `at` of a sheet on, `turn` (0..4) quarters of the way round to the next blade: the two it is between, over each other. */
function seaBlades(ctx, name, u, at, turn) {
  const k = Math.floor(turn) & 3, f = turn - Math.floor(turn), a = ctx.globalAlpha;
  ctx.globalAlpha = a * Math.min(1, 1.6 * (1 - f)); seaSheet(ctx, name, u, [at + k]);
  ctx.globalAlpha = a * Math.min(1, 1.6 * f); seaSheet(ctx, name, u, [at + ((k + 1) & 3)]); ctx.globalAlpha = a;
}
/** Part (l, t, r, b: tiles) of picture `name`, where it belongs. */
function seaPart(ctx, name, u, l, t, r, b) {
  if (!seaImg(name)) return;
  const q = window.SEA_ART[name], img = seaMip(name, (q[2] - q[0]) * u);
  const X = Math.max(l, q[0]), Y = Math.max(t, q[1]), X1 = Math.min(r, q[2]), Y1 = Math.min(b, q[3]), kx = img.width / (q[2] - q[0]), ky = img.height / (q[3] - q[1]);
  if (X1 > X && Y1 > Y) ctx.drawImage(img, (X - q[0]) * kx, (Y - q[1]) * ky, (X1 - X) * kx, (Y1 - Y) * ky, X * u, Y * u, (X1 - X) * u, (Y1 - Y) * u);
}

/** The pictures of a Cargo Sub or a Troop Sub of team t. */
function freightPics(type, t) {
  const p = FREIGHT[type].pic, all = type === 'cargosub' ? ['@', '-still@', '-some@', '-full@', '-kit@', '-screws@'] : ['@', '-still@', '-crew@', '-stern@', '-port@', '-star@'];
  return FREIGHT[type].all[t] || (FREIGHT[type].all[t] = [p + '-shade', ...all.map((n) => p + n + t), ...(type === 'cargosub' ? ['some', 'full', 'kit'] : ['crew']).map((n) => `${p}-off-${n}`)]);
}
/** Are they all in? (The first time asks for them.) */
function freightIn(type, t) { let ok = true; for (const n of freightPics(type, t)) if (!seaImg(n)) ok = false; return ok; }

/* ------------------------------------------------------------------ the two of them */

/** A Cargo Sub or a Troop Sub in its own pictures, at (sx, sy) on the floor and y on screen, s px a tile. False till they're in. */
function drawFreight(ctx, u, sx, sy, y, s, alt) {
  const K = FREIGHT[u.type], t = artTeam(u.owner) & 1, f = u.rface ?? u.face ?? 0, F = u.sf, T = R.time || 0;
  if (!freightIn(u.type, t)) return false;
  const st = freightState(u), dt = freightDt(), want = u.inside && !u.quiet ? subDockLit(u) : u.quiet || (F && F.wait && alt < 0.02) ? 0 : 1, go = clamp((u.vel || 0) / 1.4, 0, 1) * want;
  if ((st.new = T - (st.at ?? -9) > 1)) { st.lit = want; st.lev = undefined; st.ramp = u.ramp || 0; st.crew.clear(); } st.at = T; // (not seen for a while: as it is now)
  st.lit = freightTo(st.lit, want, dt * 1.6);
  st.go += (go - st.go) * Math.min(1, dt * 3);
  st.ramp = freightTo(st.ramp, u.type === 'troopsub' ? u.ramp || 0 : 0, dt * 1.1 / SPACE.ramp);
  st.turn = (st.turn + dt * (0.5 * st.lit + K.turn * st.go + (st.ramp > 0.97 ? 1.6 : 0))) % 4;
  st.silt = st.alt > 0.02 && alt <= 0.02 && !u.inside && !(F && F.pad) ? 0 : st.silt + dt; st.alt = alt; // (s since it touched the floor)
  const e = smoothstep01(st.dock), g = s * (1 + 0.05 * alt) * (1 + (K.dock - 1) * e), lit = st.lit, on = 0.3 + 0.7 * alt;
  if (st.silt < 2.6) freightSilt(ctx, u, sx, sy, g, st.silt);
  ctx.save(); // its shadow on the floor
  ctx.globalAlpha *= (0.8 - 0.3 * alt) * (1 - 0.4 * e); ctx.translate(sx + s * 0.18 * alt, sy + s * (0.03 + 0.3 * alt)); ctx.rotate(f);
  seaPic(ctx, `${K.pic}-shade`, 0, 0, g); ctx.restore();
  if (lit > 0.01) { // its lamp's beam through the water (where it falls on the floor: drawSubFloor)
    ctx.save(); ctx.translate(sx, y); ctx.rotate(f); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.62 * lit * on;
    ctx.drawImage(subBeam(), g * (K.lamp - 0.02), -g * 0.55, g * 1.6, g * 1.1); ctx.restore();
  }
  ctx.save(); ctx.translate(sx, y); ctx.rotate(f);
  if (st.go > 0.03 && alt > 0.3) for (const [x, v, w, n, l] of K.screws) { // its wakes
    ctx.save(); ctx.translate(g * x, g * v);
    ctx.save(); ctx.globalAlpha *= 0.65 * st.go; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(subWash(), -g * l * 1.15, -g * w, g * (l * 1.15 + 0.09), g * w * 2); ctx.restore();
    subStream(ctx, u.id * 4 + (v > 0 ? 1 : 0) + (x > 0 ? 2 : 0), Math.ceil(n * clamp(g / 64, 0.35, 1)), g * l, g * w * 0.42, st.go, g); ctx.restore();
  }
  if (u.type === 'cargosub') freightBarge(ctx, u, st, t, g, lit, dt); else freightSledge(ctx, u, st, t, g, lit, dt, alt);
  if (lit > 0) { // the lamp itself
    ctx.globalAlpha *= lit; ctx.globalCompositeOperation = 'lighter';
    const r = g * 0.22, x = g * K.lamp, q = ctx.createRadialGradient(x, 0, 0, x, 0, r); q.addColorStop(0, 'rgba(236,250,255,0.85)'); q.addColorStop(0.3, 'rgba(190,232,246,0.3)'); q.addColorStop(1, 'rgba(150,215,235,0)');
    ctx.fillStyle = q; ctx.fillRect(x - r, -r, r * 2, r * 2);
  }
  ctx.restore();
  return true;
}

/** The Barge itself, about (0, 0): its hull, what's in its hold (half full up to 4 goods) going in or out while it loads or unloads, and its screws. */
function freightBarge(ctx, u, st, t, g, lit, dt) {
  const M = u.mission, F = u.sf, down = F && F.ph === 'ground' && !F.wait, out = down && S.time - F.t0 > 0.25;
  let n = 0; for (const k in u.cargo || {}) n += u.cargo[k];
  const want = !n || (out && M && M.kind === 'supply') ? 0 : n <= 4 ? 1 : 2, kit = M && M.kind === 'outpost' && !M.done && (M.phase !== 'load' || u.inside) && !(down && S.time - F.t0 > SPACE.load - 0.8) ? 1 : 0;
  if (st.lev === undefined) { st.lev = want; st.kit = kit; }
  st.lev = freightTo(st.lev, want, dt * 2 / (SPACE.load - 0.6)); st.kit = freightTo(st.kit, kit, dt * 1.4);
  const ease = (v) => smoothstep01(clamp(v * 1.5 - 0.25, 0, 1)), some = ease(Math.min(1, st.lev)), full = ease(Math.max(0, st.lev - 1)), a = ctx.globalAlpha;
  const hold = (by, A) => { for (const [k, v] of [['some', full > 0.99 ? 0 : some], ['full', full], ['kit', st.kit]]) if (v > 0.01) { ctx.globalAlpha = A * v; seaPic(ctx, by(k), 0, 0, g); } ctx.globalAlpha = A; };
  if (lit < 1) { seaPic(ctx, `barge-still@${t}`, 0, 0, g); hold((k) => 'barge-off-' + k, a); }
  if (lit > 0) { ctx.globalAlpha = a * lit; seaPic(ctx, `barge@${t}`, 0, 0, g); hold((k) => `barge-${k}@${t}`, a * lit); seaBlades(ctx, `barge-screws@${t}`, g, 0, st.turn); }
  ctx.globalAlpha = a;
}

/** The Sledge itself, about (0, 0): its hull, the robots in it, its ramp and its thrusters. */
function freightSledge(ctx, u, st, t, g, lit, dt, alt) {
  const K = FREIGHT.troopsub, a = ctx.globalAlpha, k = sledgeStep(st), i = Math.floor(k), f = k - i, L = K.last;
  if (lit < 1) seaPic(ctx, `sledge-still@${t}`, 0, 0, g);
  if (lit > 0) {
    ctx.globalAlpha = a * lit; seaPic(ctx, `sledge@${t}`, 0, 0, g);
    seaSheet(ctx, `sledge-stern@${t}`, g, [i], f ? [i + 1] : null, f, alt < 0.02 && !u.inside ? K.hinge : -9); // (on the floor, what is out behind the hinge lies under the robots: drawSubFloor)
    for (const side of ['port', 'star']) {
      const n = `sledge-${side}@${t}`, q = Math.floor(st.turn) & 3;
      if (!k || k === L) { seaSheet(ctx, n, g, [k]); seaBlades(ctx, n, g, L + 1 + (k ? 4 : 0), st.turn); }
      else seaSheet(ctx, n, g, i ? [i] : [0, L + 1 + q], i + 1 === L ? [L, L + 5 + q] : [i + 1], f);
    }
    ctx.globalAlpha = a;
  }
  sledgeCrew(ctx, u, st, t, g, lit, dt);
}
/** Which picture of its ramp (0 shut to K.last down; between two: both) a Sledge is at: it starts and stops gently, as it was built to. */
function sledgeStep(st) { const k = smoothstep01(clamp(st.ramp, 0, 1)) * FREIGHT.troopsub.last; return st.ramp < 0.002 ? 0 : st.ramp > 0.998 ? FREIGHT.troopsub.last : k; }

/** On the floor, under the robots and buildings (render: before them): wrecks that lie there, where the submarines' lamps fall, and the ramps that are down, which the robots walk off. */
function drawSubFloor(ctx, ox, oy, z, inView) {
  seaWallShade(ctx, ox, oy, z); // (what the walls stand in: js/ocean-bed-ui.js)
  if (typeof drawPenFloor === 'function') drawPenFloor(ctx, ox, oy, z, inView); // (the silt round the pens and turrets: js/ocean-pen-ui.js)
  if (R.subs && R.subs.of === S) for (const w of R.subs.wrecks) if (w.t >= FREIGHT.sink && !w.deep && inView(w.u.x, w.u.y, 3)) drawSubWreck(ctx, w, ox, oy, z);
  for (const u of S.bots) {
    if (u.dead || u.inside || !BOTS[u.type].sub || !inView(u.x, u.y, 4)) continue;
    const st = _freight.get(u), t = artTeam(u.owner) & 1; // (as it was drawn last)
    if (!st || !(st.lit > 0) || !(u.type === 'pike' ? seaImg(`pike@${t}`) : freightIn(u.type, t))) continue;
    const f0 = u.rface ?? u.face ?? 0, at = subPlace(u), i0 = tIdx(clamp(Math.floor(at.x + Math.cos(f0) * 1.4), 0, S.W - 1), clamp(Math.floor(at.y + Math.sin(f0) * 1.4), 0, S.H - 1));
    st.pool = freightTo(st.pool, S.terrain[i0] === T_CHASM ? 0 : 1, freightDt() * 2.5); // (over a trench there's nothing for its lamp to fall on)
    subLampLight(u, at, f0, u.type === 'pike' ? 0.64 : FREIGHT[u.type].lamp, st.lit, st.pool);
    if (u.type !== 'troopsub' || (u.alt || 0) >= 0.02) continue;
    const k = sledgeStep(st), i = Math.floor(k), f = k - i;
    ctx.save(); ctx.translate(ox + u.x * z, oy + u.y * z); ctx.rotate(u.rface ?? u.face ?? 0); ctx.globalAlpha *= st.lit;
    seaSheet(ctx, `sledge-stern@${t}`, z, [i], f ? [i + 1] : null, f, -9, FREIGHT.troopsub.hinge); ctx.restore();
  }
}

/**
 * The robots a Sledge has aboard, each in a berth of its own, in the order the game lets them out: the stern pair first.
 * With the ramp down they move up behind each other, and the next one out rolls down the ramp to where the game sets it.
 */
function sledgeCrew(ctx, u, st, t, g, lit, dt) {
  const K = FREIGHT.troopsub, ids = u.aboard || [], F = u.sf, out = !!(F && F.ph === 'ground' && u.ramp >= 1 && u.mission && u.mission.kind !== 'fetch' && !u.inside);
  for (const id of st.crew.keys()) if (!ids.includes(id)) st.crew.delete(id);
  const taken = [0, 0], a = ctx.globalAlpha;
  if (!out) { for (const c of st.crew.values()) c.moved = 0; }
  ids.forEach((id, n) => {
    const v = getE(id);
    if (!v || v.dead) return;
    let c = st.crew.get(id);
    if (!c) { // (aboard: the first free berth from the stern)
      const used = new Set([...st.crew.values()].map((q) => q.b)); let b = 0; while (used.has(b) && b < 5) b++;
      st.crew.set(id, (c = { b, lane: b & 1 ? -1 : 1, x: K.berths[b >> 1], in: st.new ? 1 : 0, roll: 0 }));
    }
    c.in = Math.min(1, c.in + dt * 3);
    const row = taken[c.lane > 0 ? 0 : 1]++;
    let x = K.berths[row], y = c.lane * K.lane, big = 0.34;
    if (out && n === 0) { // (its turn: down the ramp in the moment before the game lets it out)
      const p = clamp((S.time - (F.outT || 0)) / SPACE.out, 0, 1.2), q = 1 - (1 - p) * (1 - p) * (p < 1 ? 1 : 0);
      if (c.from === undefined) c.from = c.x;
      const to = c.from + (K.foot - c.from) * (p < 1 ? p * p * (2 - p) : 1); c.x += (Math.min(to, c.x) - c.x) * Math.min(1, dt * 18); y *= 1 - 0.6 * q; big += 0.24 * clamp((c.x - K.berths[0]) / (K.foot - K.berths[0]), 0, 1); c.roll = Math.min(1, c.roll + dt * 6);
    } else if (out) { const was = c.x; c.x = Math.max(x, c.x - dt * 0.75); c.roll = freightTo(c.roll, was > c.x ? 1 : 0, dt * 5); } else { c.x = freightTo(c.x, K.berths[c.b >> 1], dt * 0.75); c.roll = freightTo(c.roll, 0, dt * 4); }
    // in its berth a Warbot is in the hull's own picture, under the bars; any other robot, and one on the move, in the game's
    const still = v.type === 'warbot' ? 1 - c.roll : 0;
    if (still > 0) { const bx = K.berths.reduce((p, q) => (Math.abs(q - c.x) < Math.abs(p - c.x) ? q : p)), by = c.lane * K.lane, w = 0.145, h = 0.103; ctx.save(); ctx.translate((c.x - bx) * g, 0);
      if (lit < 1) { ctx.globalAlpha = a * c.in * still; seaPart(ctx, 'sledge-off-crew', g, bx - w, by - h, bx + w, by + h); }
      if (lit > 0) { ctx.globalAlpha = a * c.in * still * lit; seaPart(ctx, `sledge-crew@${t}`, g, bx - w, by - h, bx + w, by + h); } ctx.restore(); }
    if (still < 1) {
      const art = driveFrame(v) || artFor(v.type, v.owner), size = g * big * (art && art.suit ? art.suit.size / 0.6 : v.type === 'worker' ? 0.85 : v.type === 'warbot' ? 1 : 1.1); // (one in its Dry Suit: as much bigger as its picture is)
      ctx.globalAlpha = a * c.in * (1 - still) * 0.5; ctx.fillStyle = '#02070a'; ctx.beginPath(); ctx.ellipse(c.x * g, y * g, size * 0.36, size * 0.27, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = a * c.in * (1 - still);
      if (art) (art.suit ? drawArtRaw : drawArt)(ctx, art, c.x * g, y * g, size, Math.PI); else { ctx.fillStyle = PLAYER_COLORS[v.owner] || '#fff'; ctx.fillRect(c.x * g - size * 0.25, y * g - size * 0.18, size * 0.5, size * 0.36); }
      if (lit < 1) { ctx.globalAlpha = a * c.in * (1 - still) * 0.45 * (1 - lit); ctx.fillStyle = '#04090c'; ctx.beginPath(); ctx.ellipse(c.x * g, y * g, size * 0.4, size * 0.32, 0, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = a;
  });
}

/** One soft puff of silt, made once. */
function siltPuff() {
  return subTex('silt', 64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(118,128,122,0.55)'); q.addColorStop(0.5, 'rgba(96,108,106,0.28)'); q.addColorStop(1, 'rgba(80,96,98,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
}
/** Silt pushed out along the floor from under submarine u, k s after it touched down. */
function freightSilt(ctx, u, sx, sy, g, k) {
  const p = clamp(k / 2.6, 0, 1), o = 1 - (1 - p) * (1 - p), b = siltPuff(), a = ctx.globalAlpha;
  for (let q = 0; q < 18; q++) {
    const h = hash2(q, u.id, 6201), w = q * 0.349 + h * 0.3, r = g * (0.42 + (0.35 + 0.55 * h) * o), d = g * (0.24 + 0.38 * o);
    ctx.globalAlpha = a * 0.75 * (1 - p) * Math.min(1, k * 5); ctx.drawImage(b, sx + Math.cos(w) * r * 1.25 - d, sy + Math.sin(w) * r - d, d * 2, d * 2);
  }
  ctx.globalAlpha = a;
}

/* ------------------------------------------------------------------ lost with all hands */

/**
 * A submarine shot down goes to the floor: its lamps out, listing, a column of bubbles going up from it. It lies there
 * broken for a while and the silt takes it (it's gone at once from a dome's glass, a building or rock); over a trench it goes
 * on down into the dark. The game itself has no wreck: this is a picture only, made by noticing that one that was drawn a
 * moment ago (R.subs) is dead: one lost out of your sight leaves none.
 */
function subWrecks(ctx, ox, oy, z, inView) {
  const Q = R.subs && R.subs.of === S ? R.subs : (R.subs = { of: S, seen: new Map(), wrecks: [] }), T = R.time || 0;
  for (const [u, at] of Q.seen) if (u.dead || getE(u.id) !== u || T - at > 0.5) {
    Q.seen.delete(u);
    if (!u.dead || u.inside || T - at > 0.5) continue;
    const t = tIdx(clamp(Math.floor(u.x), 0, S.W - 1), clamp(Math.floor(u.y), 0, S.H - 1));
    Q.wrecks.push({ u, t: 0, s0: S.time, alt: u.alt || 0, face: u.rface ?? u.face ?? 0, spin: (u.id & 1 ? 1 : -1) * (0.15 + 0.2 * hash2(u.id, 3, 6301)), deep: S.terrain[t] === T_CHASM, rest: S.bAt[t] || S.cave[t] || seaDome(t) ? 0 : FREIGHT.wreck, vx: Math.cos(u.face || 0) * (u.vel || 0), vy: Math.sin(u.face || 0) * (u.vel || 0) });
  }
  Q.wrecks = Q.wrecks.filter((w) => S.time - w.s0 < (w.deep ? FREIGHT.sink * 2 : wreckLife(w)));
  for (const w of Q.wrecks) { w.t = clamp(w.t + freightDt() * GAME_PACE, S.time - w.s0, S.time - w.s0 + 0.12); if (inView(w.u.x, w.u.y, 3)) { if (w.t < FREIGHT.sink || w.deep) drawSubWreck(ctx, w, ox, oy, z); wreckAir(ctx, w, ox, oy, z); } }
}
/** How long a wreck is there, in s. */
function wreckLife(w) { return FREIGHT.sink + w.rest + (w.rest ? FREIGHT.gone : 1); }
/** The wreck of a submarine as its picture: dark, scorched and torn open. Made once for each. */
function sunkPicture(w) {
  if (w.img) return w.img;
  const u = w.u, t = artTeam(u.owner) & 1, name = `${u.type === 'pike' ? 'pike' : FREIGHT[u.type].pic}-still@${t}`, img = seaImg(name);
  if (!img) return null;
  const c = w.img = document.createElement('canvas'), g = c.getContext('2d'), q = window.SEA_ART[name]; c.width = img.width; c.height = img.height; w.box = q;
  const st = _freight.get(u), k = img.width / (q[2] - q[0]), more = u.type === 'cargosub' ? st && (st.kit > 0.5 ? 'kit' : st.lev > 1.4 ? 'full' : st.lev > 0.5 && 'some') : u.type === 'troopsub' && st && st.crew.size > 2 && 'crew';
  g.drawImage(img, 0, 0); if (more) { g.save(); g.translate(-q[0] * k, -q[1] * k); seaPic(g, `${FREIGHT[u.type].pic}-off-${more}`, 0, 0, k); g.restore(); } // (with what it had aboard)
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(6,16,20,0.42)'; g.fillRect(0, 0, c.width, c.height);
  for (let h = 0; h < 4; h++) { // burnt round each hole
    const x = c.width * (0.2 + 0.2 * h + 0.12 * hash2(u.id, h, 6302)), y = c.height * (0.34 + 0.32 * hash2(u.id, h, 6303)), r = c.height * (0.14 + 0.13 * hash2(u.id, h, 6304)), s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(2,4,5,0.95)'); s.addColorStop(0.45, 'rgba(6,6,6,0.8)'); s.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.fillStyle = 'rgba(0,2,3,0.95)'; g.beginPath(); for (let n = 0; n < 11; n++) { const e = n * 0.571, d = r * (n & 1 ? 0.42 : 0.24) * (0.7 + 0.6 * hash2(n, h + u.id, 6305)); g.lineTo(x + Math.cos(e) * d, y + Math.sin(e) * d * 0.8); } g.closePath(); g.fill();
    g.strokeStyle = 'rgba(150,164,166,0.35)'; g.lineWidth = 1.2; g.stroke();
  }
  return c;
}
/** Where wreck w is by now, in screen pixels, and how far it is on its way. */
function wreckAt(w, ox, oy, z) {
  const u = w.u, t = w.t, k = clamp(t / FREIGHT.sink, 0, 1), run = (1 - Math.exp(-t * 1.6)) / 1.6 * 0.6, alt = w.alt * (1 - k * k * (1.6 - 0.6 * k)), x = ox + (u.x + w.vx * run) * z, floor = oy + (u.y + w.vy * run) * z;
  return { k, alt, x, floor, y: floor - alt * z * 0.35, face: w.face + w.spin * (1 - (1 - k) * (1 - k)), more: w.deep ? clamp((t - FREIGHT.sink * 0.5) / (FREIGHT.sink * 1.5), 0, 1) : 0 };
}
function drawSubWreck(ctx, w, ox, oy, z) {
  const c = sunkPicture(w), u = w.u, t = w.t, { k, alt, x, y, floor, face, more } = wreckAt(w, ox, oy, z), g = z * (1 + 0.05 * alt) * (1 - 0.45 * more), n = u.type === 'pike' ? 'pike' : FREIGHT[u.type].pic;
  ctx.save(); ctx.globalAlpha *= w.deep ? 1 - more : clamp((wreckLife(w) - t) / (w.rest ? FREIGHT.gone : 1), 0, 1);
  if (!w.deep) { ctx.save(); ctx.globalAlpha *= 0.8 - 0.3 * alt; ctx.translate(x + z * 0.18 * alt, floor + z * (0.03 + 0.3 * alt)); ctx.rotate(face); seaPic(ctx, n + '-shade', 0, 0, z); ctx.restore(); }
  if (c) {
    ctx.translate(x, y); ctx.rotate(face); ctx.scale(1, 1 - 0.1 * k); const [l, a, r, b] = w.box; ctx.drawImage(artMip(w, (r - l) * g * (R.drawScale || 1)), l * g, a * g, (r - l) * g, (b - a) * g);
    if (t < 0.9 && Math.sin(t * 34) + Math.sin(t * 13) > 0.2) { ctx.globalAlpha *= 0.7 * (1 - t / 0.9); seaPic(ctx, `${n}@${artTeam(u.owner) & 1}`, 0, 0, g); } // (its lights flicker out)
  }
  ctx.restore();
}
/** The silt it throws up as it lands, and its air going up, less and less. */
function wreckAir(ctx, w, ox, oy, z) {
  const u = w.u, t = w.t, { x, y, floor, face, more } = wreckAt(w, ox, oy, z), air = clamp(1.25 - t / 14, 0, 1) * (1 - more) * clamp((wreckLife(w) - t) / 1.5, 0, 1);
  if (!w.deep && t > FREIGHT.sink - 0.2 && t < FREIGHT.sink + 2.4) freightSilt(ctx, u, x, floor, z, t - FREIGHT.sink + 0.2);
  if (air < 0.02) return;
  const b = subBubble(z * 0.05 * (R.drawScale || 1)), T = t * 0.8, a = ctx.globalAlpha;
  for (let q = 0; q < 46; q++) {
    const h = hash2(q, u.id, 6306), up = T * (0.7 + 0.5 * h) + q * 0.618, p = up - Math.floor(up), born = Math.floor(up);
    if (hash2(q, born, 6307) > air || up - p < q * 0.618 - 1) continue;
    const e = hash2(q, born, 6308) * 2 - 1, r = z * (0.012 + 0.04 * hash2(q, 9, 6309) ** 3) * (0.7 + 0.6 * p); ctx.globalAlpha = a * 0.8 * Math.min(1, p * 8) * (1 - p);
    ctx.drawImage(b, x + Math.cos(face) * e * z * 0.5 + Math.sin(p * 9 + q) * z * 0.05 - r, y + Math.sin(face) * e * z * 0.5 - p * z * (0.9 + 0.8 * h) - r, r * 2, r * 2);
  }
  ctx.globalAlpha = a;
}

/* ------------------------------------------------------------------ in a Sub Pen, and in the panels */

/** How far submarine u, seen for the first time, is in its berth (0..1): it may be on its way up out of it, or down into it. */
function subDocked(u) {
  const b = u.inside ? null : getE(u.home);
  return u.inside ? 1 : b && b.type === 'subpen' && Math.abs(u.x - b.x - 1) + Math.abs(u.y - b.y - 1) < 1.1 && (u.alt || 0) < 1 ? 1 - (u.alt || 0) : 0;
}
/** How bright the lamps of submarine u are in its berth: lit when it's ready to sail, low while the pen still sees to it, out when the pen is switched off. */
function subDockLit(u) { const b = getE(u.inside); return b && b.paused ? 0 : (u.bat ?? 100) > 95 && !(u.type === 'pike' && u.torp < SUB.pike.tubes) ? 1 : 0.5; }
/** Which of a Sub Pen's two berths (0 the top one, 1 the bottom one) submarine u lies in: the one it has kept, or the free one. */
function subBerth(b, u) {
  const M = R.berths && R.berths.of === S ? R.berths.m : (R.berths = { of: S, m: new Map() }).m, own = M.get(u.id);
  if (own && own.pen === b.id) return own.k;
  const other = [...M].find(([id, q]) => id !== u.id && q.pen === b.id && (getE(id) || {}).home === b.id), k = other ? 1 - other[1].k : 0;
  if (M.size > 60) for (const id of [...M.keys()]) { const v = getE(id); if (!v || v.dead) M.delete(id); } // (the lost ones)
  M.set(u.id, { pen: b.id, k });
  return k;
}
/**
 * Where submarine u is drawn, in tiles: where it is, but in its berth in a Sub Pen, and gliding between the two as it leaves
 * it or comes down into it (the game itself has both of a pen's craft lift off from its middle).
 */
function subPlace(u) {
  const st = freightState(u), F = u.sf, b = getE(u.inside || u.home);
  if (st.dockAt !== R.time) st.dock = freightTo(st.dock, u.inside || (F && F.ph === 'down' && F.pad && b && F.pad === b.id) ? 1 : 0, freightDt() * GAME_PACE / SPACE.climb); st.dockAt = R.time; // (once a frame: its pen asks too)
  if (!st.dock || !b || b.dead || b.type !== 'subpen') return { x: u.x, y: u.y };
  const e = smoothstep01(st.dock), X = b.x + 1, Y = b.y + 1 + (subBerth(b, u) ? 0.42 : -0.42);
  return { x: u.x + (X - u.x) * e, y: u.y + (Y - u.y) * e };
}
/** A small picture of a submarine for a panel's row (`cls`: its class), or nothing. */
function subPicture(type, owner, cls = 'sub-pic') {
  const name = `icon-${type === 'pike' ? 'pike' : FREIGHT[type] ? FREIGHT[type].pic : ''}@${artTeam(owner) & 1}`, A = typeof window !== 'undefined' && window.SEA_ART;
  if (!S.ocean || !A || !A[name]) return '';
  return `<img class="${cls}" src="${A.data && A.data[name] ? A.data[name] : `art/sea/${name}.webp`}" width="${A[name][2]}" height="${A[name][3]}" alt="" draggable="false">`;
}

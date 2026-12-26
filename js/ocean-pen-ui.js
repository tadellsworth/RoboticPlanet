'use strict';
/*
 * The Grey Sound's Sub Pen (the Slipway) and Torpedo Turret (the Twin Tube) in their own pictures (renderer/tools/
 * render_pen.sh and render_torpturret.sh, art/sea/pen-…, torp-…): the pen in layers, with the submarines lying between them
 * and the hull its yard is building, and the turret's head, turned to sixteen headings, on its emplacement. seaDrawBuilding
 * (js/ocean-subs-ui.js) asks here first; while a picture isn't in there's a soft shade, and they're drawn in code only if one is lost.
 * Looks only: nothing here is part of the simulation, and nothing is written to a building. What a picture needs to
 * remember (its lamps fading, which tube fires next, how far a torpedo is up its tube) is kept beside it, in _pens.
 */

const PEN_LOOK = {
  berth: 0.42, // (its berths' middle lines, tiles above and below its own middle; a submarine lies on the middle of its slot)
  slot: 0.84,  // (from the top berth to the bottom one: the hull it builds and the welder's flash are drawn for the top one)
  hull: [-0.62, 0.58, 0.085, -0.4], // (the hull it builds, from its left end to its right; and the welder on the service arm over it)
  lamps: [[0.905, -0.86], [0.935, -0.09], [0.905, 0.6]], // (the entry lamps on its piers' noses)
  bell: [-0.835, -0.37],
};
/** The Torpedo Turret's head (its model's units, ten a tile: x ahead, y up, z to its right; tilt: how far its tubes tip up). */
const TORP_LOOK = {
  n: 16, tilt: 0.15708, trunnion: 3.6, sin: 0.83867, cos: 0.54464,
  mouth: [4.75, 0, 1.6], lamp: [3.55, -0.12, 0], // (tube 0's mouth, tube 1's the other side of the middle line; the lamp between them)
  empty: 2, load: 1.5, // (s after a shot that its tube stands empty, and that the next torpedo takes to come up it)
};
const _pens = new WeakMap(); // building -> what its picture remembers

/** Are all of these pictures in? (The first time asks for them; every one is asked for, not only up to the first missing.) */
function penPics(names) { let ok = true; for (const n of names) if (!seaImg(n)) ok = false; return ok; }
/** What a pen, or a turret, of team t can't be drawn without. */
function penNeeds(type, t) { return type === 'subpen' ? [`pen-silt@${t}`, `pen-under@${t}`, `pen-over@${t}`] : [`torp-silt@${t}`, `torp-base@${t}`, `torp-head@${t}`, 'torp-nose', 'torp-shade']; }
function penIn(t) { return penPics(penNeeds('subpen', t)); }
function torpIn(t) { return penPics(penNeeds('torpturret', t)); }

/** What the picture of Sub Pen or Torpedo Turret b remembers, brought up to this frame: its lamps go out and come on over a moment. */
function penState(b, want) {
  const T = R.time || 0;
  let st = _pens.get(b);
  if (!st) _pens.set(b, (st = { at: -9, lit: want, hull: 0, weld: 0, yard: 0, aim: undefined, next: 0, load: [1, 1], wait: [0, 0], flash: b.flash, tube: 0, sway: 0 }));
  st.new = T - st.at > 1; st.dt = st.at === T ? 0 : freightDt(); st.at = T; // (not seen for a while: as it is now)
  st.lit = st.new ? want : freightTo(st.lit, want, st.dt * 2.2);
  return st;
}
/** Is building b switched on, with power for its lamps? */
function penOn(b) { return !b.paused && !nightDark(b) && !b.sunk; }
/** How whole building b is, 0..1. */
function penWhole(b) { const m = armorMax(b); return m > 0 ? clamp(b.armor / m, 0, 1) : 1; }
/** How bright its lamps are for how hurt it is: below half its strength they falter, worse the lower it is. */
function penFlicker(b) {
  const k = penWhole(b);
  if (!(k < 0.5)) return 1;
  const T = R.time || 0, h = hash2(Math.floor(T * 14), b.id, 6401), slow = hash2(Math.floor(T * 0.9), b.id, 6402);
  return slow < 0.75 - k * 0.9 ? (h < 0.45 ? 0.15 : 0.75) : 0.9 + 0.1 * h;
}
/** Picture `name` for team t, lit so much (0..1): the one with its lamps out under it while they fade (the team's own where its paint shows). */
function penPic(ctx, name, t, cx, cy, s, lit) {
  const dark = window.SEA_ART && window.SEA_ART[`${name}-off@${t}`] ? `${name}-off@${t}` : name + '-off', a = ctx.globalAlpha, off = lit < 0.995 && !!seaImg(dark);
  if (off) seaPic(ctx, dark, cx, cy, s);
  if (off && lit < 0.01) return;
  if (off) ctx.globalAlpha = a * lit;
  seaPic(ctx, `${name}@${t}`, cx, cy, s); ctx.globalAlpha = a;
}
/** A small light at (x, y) on screen, r wide each way: `rgb`, so strong. */
function penGlow(ctx, x, y, r, rgb, k) {
  if (k < 0.01) return;
  const pic = subTex('glow' + rgb, 48, 48, (g) => { const G = g.createRadialGradient(24, 24, 0, 24, 24, 24); G.addColorStop(0, `rgba(${rgb},1)`); G.addColorStop(0.3, `rgba(${rgb},0.35)`); G.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = G; g.fillRect(0, 0, 48, 48); });
  const was = ctx.globalCompositeOperation, a = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * Math.min(1, k); ctx.drawImage(pic, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = a; ctx.globalCompositeOperation = was;
}
/** Bubbles rising from (x, y) on screen, n of them, up to `up` tiles, spread `w` tiles; seeded by id. */
function penBubbles(ctx, id, x, y, s, n, up, w, k = 1, big = 1) {
  const T = (R.time || 0) * 0.5, b = subBubble(s * big * 0.04 * (R.drawScale || 1)), a = ctx.globalAlpha;
  for (let q = 0; q < n; q++) {
    const h = hash2(q, id, 6403), run = T * (0.7 + 0.6 * h) + q * 0.618, p = run - Math.floor(run), e = hash2(q, Math.floor(run) + id, 6404) * 2 - 1, r = s * big * (0.008 + 0.022 * h * h) * (0.7 + 0.5 * p);
    ctx.globalAlpha = a * Math.min(1, k) * 0.7 * Math.min(1, p * 7) * (1 - p);
    if (ctx.globalAlpha > 0.02) ctx.drawImage(b, x + e * w * s + Math.sin(p * 8 + q * 2) * s * 0.03 - r, y - p * up * s * (0.7 + 0.6 * h) - r, r * 2, r * 2);
  }
  ctx.globalAlpha = a;
}

/** On the ground, under every building and robot (drawSubFloor): the silt heaped round each pen and turret. */
function drawPenFloor(ctx, ox, oy, z, inView) {
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].sea || !inView(b.x, b.y, 3)) continue;
    const t = artTeam(b.owner) & 1, pen = b.type === 'subpen', st = _pens.get(b), h = pen ? 1 : 0.5;
    if (!(pen ? penIn(t) : b.type === 'torpturret' && torpIn(t))) continue;
    penPic(ctx, pen ? 'pen-silt' : 'torp-silt', t, ox + (b.x + h) * z, oy + (b.y + h) * z, z, st ? st.lit : 1);
    if (!pen && st && st.aim !== undefined) { // (where its lamp falls)
      const m = torpAt(torpHead(st.aim), TORP_LOOK.lamp);
      seaShine('p' + b.id, b.x + h + m[0], b.y + h + m[1], 3.4, SEA_BED.sub, 0.75 * st.lit * penFlicker(b), st.aim, 0.62);
    }
  }
}

/** The light of pen or turret b on the ground round it, paler than another building's: most of it is its white lamps'. False: the usual one. */
function penPool(ctx, b, x, y, z, pool) {
  const st = _pens.get(b), t = artTeam(b.owner) & 1;
  if (!(b.type === 'subpen' ? penIn(t) : b.type === 'torpturret' && torpIn(t))) return false;
  const a = ctx.globalAlpha, lit = (st ? st.lit : 1) * penFlicker(b), C = PEN_LOOK.pale || (PEN_LOOK.pale = {}), col = PLAYER_COLORS[b.owner] || '#8fd8ea';
  const pale = C[col] || (C[col] = '#' + [1, 3, 5].map((i, q) => Math.round(parseInt(col.slice(i, i + 2), 16) * 0.55 + [170, 226, 236][q] * 0.45).toString(16).padStart(2, '0')).join(''));
  if (lit > 0.02) {
    if (b.type === 'subpen') { ctx.globalAlpha = a * 0.5 * lit; pool(x, y, z * 2, pale); ctx.globalAlpha = a * 0.17 * lit; pool(x + z * 1.3, y, z * 1.2, '#d6f0f2'); } // (and out of its open end)
    else { ctx.globalAlpha = a * 0.55 * lit; pool(x, y, z * 1.05, pale); }
  }
  ctx.globalAlpha = a;
  return true;
}

/** A Sub Pen or a Torpedo Turret in its pictures, its middle at (cx, cy), s a tile. False while they aren't in. */
function penDraw(ctx, type, cx, cy, s, owner, b) {
  const t = artTeam(owner) & 1;
  if (type === 'subpen' ? !penIn(t) : type !== 'torpturret' || !torpIn(t)) return false;
  const real = b && b.id && b.built ? b : null; // (else a picture of one: a building site's, the one you're placing, one going down)
  if (!real) penPic(ctx, type === 'subpen' ? 'pen-silt' : 'torp-silt', t, cx, cy, s, 1);
  if (type === 'subpen') drawPen(ctx, cx, cy, s, t, real); else drawTorp(ctx, cx, cy, s, t, real, b && b.aim !== undefined ? b.aim : -Math.PI / 4);
  return true;
}

/* ------------------------------------------------------------------ the Sub Pen */

/** The hull pen b is building: { k: how far it is (0..1), berth: the one it lies in }, or null (nothing begun, or both berths are some submarine's). */
function penHull(b) {
  const P = b.yardParts || {}, kind = nextYardKind(b) || BDEFS[b.type].yard.find((k) => P[k] > 0), home = padCraft(b);
  if (!kind || home.length >= SPACE.holds) return null;
  const k = ((P[kind] || 0) + Math.min(1, (b.yard && b.yard[kind] > 0 && b.yardT) / YARD.work || 0)) / (BOTS[kind].parts || 1);
  return k > 0 ? { k, berth: home.length ? 1 - subBerth(b, home[0]) : 0 } : null;
}

function drawPen(ctx, cx, cy, s, t, b) {
  if (!b) { seaPic(ctx, `pen-under@${t}`, cx, cy, s); seaPic(ctx, `pen-over@${t}`, cx, cy, s); return; }
  const on = penOn(b), st = penState(b, on ? 1 : 0), lit = st.lit * penFlicker(b), T = R.time || 0, a = ctx.globalAlpha;
  penPic(ctx, 'pen-under', t, cx, cy, s, lit);
  // the hull being built: step by step, each from the stern to the bow, the welder's light flickering on it while parts go in
  const H = penHull(b), P = PEN_LOOK;
  st.weld = freightTo(st.weld, H && on && b.yardT !== st.yard && b.yardT > 0 ? 1 : 0, st.dt * (b.yardT !== st.yard ? 5 : 0.8)); st.yard = b.yardT;
  if (H) { st.hull = st.new || H.k < st.hull ? H.k : freightTo(st.hull, H.k, st.dt * 0.2); st.berth = H.berth; st.gone = 1; } else if (st.gone > 0) st.gone -= st.dt * 0.9;
  if (st.gone > 0 && st.hull > 0 && seaImg(`pen-hull@${t}`) && seaImg('pen-hull-off')) {
    const y = cy + (st.berth ? P.slot * s : 0), k = st.hull * 4, i = Math.min(3, Math.floor(k)), f = k - i, L = P.hull, x = L[0] + (L[1] - L[0]) * f;
    ctx.save(); ctx.translate(cx, y); ctx.globalAlpha = a * Math.min(1, st.gone);
    for (const [name, v] of [['pen-hull-off', 1], [`pen-hull@${t}`, lit]]) {
      if (v < 0.01 || (name === 'pen-hull-off' && lit > 0.995)) continue;
      ctx.globalAlpha = a * Math.min(1, st.gone) * v;
      if (i) seaSheet(ctx, name, s, [i - 1]);
      seaSheet(ctx, name, s, [i], null, 0, -9, x);
    }
    const arc = st.weld * (hash2(Math.floor(T * 24), b.id, 6405) > 0.34 ? 0.55 + 0.45 * hash2(Math.floor(T * 31), b.id, 6406) : 0.08) * (hash2(Math.floor(T * 0.8), b.id, 6407) > 0.28 ? 1 : 0); // (in bursts, with a rest between them)
    st.arc = arc;
    if (arc > 0.02 && seaImg('pen-flash')) { ctx.globalAlpha = a * arc * 0.55; ctx.globalCompositeOperation = 'lighter'; seaPic(ctx, 'pen-flash', 0, 0, s); }
    ctx.restore();
  } else st.arc = 0;
  // the submarines in it (inside: the robots' own pass leaves them out)
  for (const u of padCraft(b)) if (u.inside === b.id) { const at = subPlace(u); u.rface = freightState(u).head = 0; drawSub(ctx, u, cx + (at.x - b.x - 1) * s, cy + (at.y - b.y - 1) * s, s); }
  penPic(ctx, 'pen-over', t, cx, cy, s, lit);
  if (st.arc > 0.02) { const x = cx + P.hull[2] * s, y = cy + (P.hull[3] + (st.berth ? P.slot : 0)) * s; ctx.save(); ctx.globalAlpha = a; penGlow(ctx, x, y, s * 0.34, '176,220,255', 0.9 * st.arc); penGlow(ctx, x, y, s * 0.07, '255,255,255', st.arc); ctx.restore(); penBubbles(ctx, b.id + 7, x, y, s, 5, 0.6, 0.04, st.weld); }
  if (R.inMap && s < 14) return; // (too small to see)
  penBubbles(ctx, b.id, cx + P.bell[0] * s, cy + P.bell[1] * s, s, 7, 0.75, 0.08, on ? 1 : 0.3); // (the bell's used air)
  const whole = penWhole(b);
  if (whole < 0.5) for (let q = 0; q < 3; q++) penBubbles(ctx, b.id * 3 + q, cx + s * (hash2(b.id, q, 6408) * 1.7 - 0.85), cy + s * (hash2(b.id, q, 6409) * 1.6 - 0.7), s, 20, 1.1, 0.07, 1.3 - whole, 1.7); // (hurt: air coming out of it)
  if (on && !(b.stock.fuel > 0) && padCraft(b).length) { const k = 0.5 + 0.5 * Math.sin(T * 4.2); for (const [x, y] of P.lamps) penGlow(ctx, cx + x * s, cy + y * s, s * 0.2, '255,168,64', 0.85 * k); } // (no Fuel for its submarines: its entry lamps blink amber)
}

/** In the air layer, over submarine u: the parts of its pen that stand over it, while it's still between them, so nothing jumps as it leaves its berth or comes down into it. */
function penOver(ctx, u, ox, oy, z) {
  const st = freightState(u), b = st.dock > 0 ? getE(u.home) : null, k = b && b.type === 'subpen' && !b.dead && b.built ? 1 - smoothstep01(clamp((u.alt || 0) / 0.4, 0, 1)) : 0, t = b ? artTeam(b.owner) & 1 : 0;
  if (k < 0.02 || !penIn(t)) return;
  const own = _pens.get(b), at = subPlace(u);
  ctx.save(); ctx.beginPath(); ctx.rect(ox + (at.x - 0.9) * z, oy + (at.y - 0.45 - 0.35 * (u.alt || 0)) * z, 1.8 * z, 0.9 * z); ctx.clip();
  ctx.globalAlpha *= k; penPic(ctx, 'pen-over', t, ox + (b.x + 1) * z, oy + (b.y + 1) * z, z, own ? own.lit : 1); ctx.restore();
}

/* ------------------------------------------------------------------ the Torpedo Turret */

/** Where a point (x, y, z) of a turret's tilted cradle is with its head turned to `aim`: tiles from its tile's middle, on screen. */
function torpAt(aim, [x, y, z]) {
  const K = TORP_LOOK, e = Math.cos(K.tilt), n = Math.sin(K.tilt), X = x * e - y * n, Y = K.trunnion + x * n + y * e, c = Math.cos(aim), q = Math.sin(aim);
  return [(X * c - z * q) / 10, ((X * q + z * c) * K.sin - Y * K.cos) / 10];
}
/** The heading its model is turned to so that its tubes point along `aim` on the map as they are seen: they tip up, and the camera sees the ground from a slant. */
function torpHead(aim) {
  const K = TORP_LOOK, e = Math.cos(K.tilt), A = K.sin * e * Math.cos(aim), B = e * Math.sin(aim);
  return Math.asin(Math.sin(K.tilt) * K.cos * Math.cos(aim) / Math.hypot(A, B)) + Math.atan2(B, A);
}
/** Tube i's mouth (0 to the right of the middle line, 1 to the left of it), the same way. */
function torpMouth(aim, i) { const [x, y, z] = TORP_LOOK.mouth; return torpAt(aim, [x, y, i ? -z : z]); }

function drawTorp(ctx, cx, cy, s, t, b, aim) {
  const K = TORP_LOOK, step = (Math.PI * 2) / K.n, T = R.time || 0, a = ctx.globalAlpha;
  seaImg(`torpedo@${t}`); // (so that the first one it fires is in)
  const left = b ? (b.rounds || 0) + (b.stock.ammo || 0) * SUB.turret.shots : 2, on = !b || penOn(b), st = b ? penState(b, on && left > 0 ? 1 : 0) : null;
  let kick = 0, lit = 1, load = [1, 1];
  if (st) {
    lit = st.lit * penFlicker(b);
    // it swings its head slowly from side to side, listening, until it has something to turn to
    const busy = b.tgt || b.working || (b.flash !== undefined && S.time - b.flash < 2) || !on || left <= 0;
    st.sway = freightTo(st.sway, busy ? 0 : 1, st.dt * (busy ? 2.5 : 0.35));
    const want = aim + st.sway * 0.42 * Math.sin(T * 0.42 + b.id * 1.7);
    st.aim = st.aim === undefined || st.new ? want : st.aim + clamp(wrapAngle(want - st.aim), -7 * st.dt, 7 * st.dt); aim = st.aim;
    // its tubes: one torpedo out of the one, then the other; the empty one is loaded again while there are any
    if (b.flash !== st.flash) { st.flash = b.flash; if (S.time - b.flash < 1.5) { st.tube = st.next; st.load[st.next] = 0; st.wait[st.next] = K.empty; st.next = 1 - st.next; } }
    for (const i of [0, 1]) {
      const have = left >= (i === st.next ? 1 : 2);
      if (!have) st.load[i] = st.new ? 0 : Math.max(0, st.load[i] - st.dt * 0.7);
      else if (st.new && S.time - (b.flash || -99) > 6) st.load[i] = 1;
      else if ((st.wait[i] -= st.dt) <= 0) st.load[i] = Math.min(1, st.load[i] + st.dt / K.load);
    }
    load = st.load;
    const q = S.time - (b.flash === undefined ? -99 : b.flash); if (q >= 0 && q < 0.7) kick = 0.035 * (q < 0.08 ? q / 0.08 : (1 - (q - 0.08) / 0.62) ** 2);
  }
  penPic(ctx, 'torp-base', t, cx, cy, s, lit);
  // its head: the picture of the nearest heading, turned the rest of the way (up to 13 degrees, flat on the ground as the camera sees it); it goes over to the next one in a blink, not a jump
  const turned = torpHead(aim), w = turned / step, pivot = -K.trunnion * K.cos / 10, near = (k) => k + K.n * Math.round((w - k) / K.n);
  let k0 = Math.round(w), was = k0, mix = 0;
  if (st) {
    if (st.head === undefined || st.new) { st.head = k0; st.mix = 0; }
    else { const off = Math.abs(w - near(st.head)); if (off > 0.58) { st.was = st.head; st.head = k0; st.mix = off < 1.6 ? 1 : 0; } }
    st.mix = Math.max(0, st.mix - st.dt * 7); k0 = near(st.head); if (st.mix > 0.02) { mix = st.mix; was = near(st.was); }
  }
  const x = cx - Math.cos(aim) * kick * s, y = cy - Math.sin(aim) * kick * s, wrap = (k) => ((k % K.n) + K.n) % K.n;
  ctx.save(); ctx.translate(cx, cy); ctx.globalAlpha = a * (1 - mix); seaSheet(ctx, 'torp-shade', s, [wrap(k0)]); if (mix > 0.02) { ctx.globalAlpha = a * mix; seaSheet(ctx, 'torp-shade', s, [wrap(was)]); } ctx.restore();
  const head = (k, alpha) => {
    const q = wrap(k), turn = (w - k) * step;
    ctx.save(); ctx.translate(x, y + pivot * s); ctx.scale(1, K.sin); ctx.rotate(turn); ctx.scale(1, 1 / K.sin); ctx.translate(0, -pivot * s);
    const off = lit < 0.995 && !!seaImg(`torp-head-off@${t}`);
    if (off) { ctx.globalAlpha = a * alpha; seaSheet(ctx, `torp-head-off@${t}`, s, [q]); }
    if (!off || lit > 0.01) { ctx.globalAlpha = a * alpha * (off ? lit : 1); seaSheet(ctx, `torp-head@${t}`, s, [q]); }
    ctx.globalAlpha = a * alpha;
    for (const i of [0, 1]) {
      const l = load[i];
      if (l < 0.02) continue;
      const m = torpMouth(k * step, i), p = clamp(l * 3 - 1, 0, 2), j = Math.min(1, Math.floor(p)), at = (q * 2 + i) * 3;
      ctx.save(); ctx.translate(m[0] * s, m[1] * s); if (l < 0.34) ctx.globalAlpha *= l * 3; // (deep in the dark of the tube, coming up)
      if (p >= 2) seaSheet(ctx, 'torp-nose', s, [at + 2]); else seaSheet(ctx, 'torp-nose', s, [at + j], [at + j + 1], p - j); ctx.restore();
    }
    ctx.restore();
  };
  head(k0, 1); if (mix > 0.02) head(was, mix);
  // its lamp, and the faint beam it sends out ahead; amber and blinking when it has nothing to fire
  const m = torpAt(turned, K.lamp), lx = x + m[0] * s, ly = y + m[1] * s;
  if (lit > 0.01) {
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(aim); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.5 * lit; ctx.drawImage(subBeam(), 0, -s * 0.62, s * 2, s * 1.24); ctx.restore();
    ctx.save(); ctx.globalAlpha = a; penGlow(ctx, lx, ly, s * 0.16, '214,240,250', 0.6 * lit); ctx.restore();
  }
  if (b && on && left <= 0) { ctx.save(); ctx.globalAlpha = a; penGlow(ctx, lx, ly, s * 0.2, '255,160,56', 0.25 + 0.7 * (Math.sin(T * 4.2) > 0 ? 1 : 0)); ctx.restore(); }
  const whole = b ? penWhole(b) : 1;
  if (whole < 0.5) penBubbles(ctx, b.id * 3, cx + s * (hash2(b.id, 1, 6408) * 0.5 - 0.25), cy - s * 0.05, s, 22, 1, 0.07, 1.3 - whole, 1.7);
}

/** In the air layer: the water and bubbles a turret's shot throws out of its tube. */
function drawTorpPuffs(ctx, ox, oy, z, inView) {
  for (const b of S.buildings) {
    if (b.type !== 'torpturret' || b.dead || b.flash === undefined) continue;
    const q = S.time - b.flash, st = _pens.get(b);
    if (q < 0 || q > 2.4 || !st || !inView(b.x, b.y, 3)) continue;
    const aim = b.aim || 0, m = torpMouth(torpHead(aim), st.tube), x = ox + (b.x + 0.5 + m[0]) * z, y = oy + (b.y + 0.5 + m[1]) * z, c = Math.cos(aim), n = Math.sin(aim), a = ctx.globalAlpha, B = subBubble(z * 0.045 * (R.drawScale || 1)), P = subWash();
    if (q < 0.9) { // the water it pushes out ahead of it
      const p = q / 0.9; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(n, c) + Math.PI); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.9 * (1 - p); const L = z * (0.3 + 0.6 * p), W = z * (0.1 + 0.16 * p); ctx.drawImage(P, -L, -W, L, W * 2); ctx.restore();
      ctx.save(); ctx.globalAlpha = a; penGlow(ctx, x, y, z * (0.14 + 0.2 * p), '196,236,246', 0.65 * (1 - p) ** 2); ctx.restore();
    }
    for (let i = 0; i < 44; i++) {
      const h = hash2(i, b.id, 6410), e = hash2(i, b.id, 6411) * 2 - 1, life = 0.7 + 1.6 * h, p = q / life;
      if (p >= 1) continue;
      const run = (1 - Math.exp(-q * 3.2)) * (0.1 + 0.55 * hash2(i, b.id, 6412)), sp = e * (0.05 + 0.16 * run), r = z * (0.01 + 0.03 * hash2(i, b.id, 6413) ** 2) * (0.8 + 0.5 * p);
      ctx.globalAlpha = a * 0.85 * (1 - p) * Math.min(1, q * 12);
      ctx.drawImage(B, x + (c * run - n * sp) * z + Math.sin(q * 6 + i) * z * 0.015 - r, y + (n * run + c * sp - q * q * 0.11 * (0.6 + h)) * z - r, r * 2, r * 2);
    }
    ctx.globalAlpha = a;
  }
}
/** How far torpedo m of a turret is still off its run's own line, in tiles: it leaves from the mouth of the tube that fired it and steadies onto its course. */
const _tubes = new WeakMap(); // torpedo -> from its turret's middle to that tube's mouth
function torpOff(m) {
  let o = _tubes.get(m);
  if (!o) {
    const b = getE(m.from), st = b && _pens.get(b), aim = Math.atan2(m.y1 - m.y0, m.x1 - m.x0);
    o = [0, 0];
    if (st && b.type === 'torpturret') { const p = torpMouth(torpHead(aim), b.flash === st.flash ? st.tube : st.next); o = [b.x + 0.5 + p[0] - m.x0, b.y + 0.5 + p[1] - m.y0]; } // (the turret's own picture may not have seen this shot yet)
    _tubes.set(m, o);
  }
  const k = 1 - smoothstep01(clamp(m.t / Math.min(0.6, m.dur), 0, 1));
  return [o[0] * k, o[1] * k];
}

/** The picture of a Pressure Dome (whole, its glass on), a Sub Pen or a Torpedo Turret for the Build menu and the panels, or nothing while its art isn't in (or never comes): drawn from the pictures the game holds, never a link the page may fail to follow. */
function penIcon(type, owner) {
  const t = artTeam(owner) & 1;
  return seaIcon(...(type === 'pdome' ? [`dome-whole@${t}`, 'glass-whole'] : [`icon-${type === 'subpen' ? 'pen' : 'torp'}@${t}`]));
}
const _seaIcons = new Map();
/** Pictures of art/sea laid over one another as one small image's address (data:), or nothing till they are all in. */
function seaIcon(...names) {
  const id = names.join('+');
  if (_seaIcons.has(id)) return _seaIcons.get(id);
  const pics = names.map((n) => seaImg(n, true));
  if (!pics.every(Boolean)) return '';
  const dome = names.length > 1, w = dome ? 192 : pics[0].width, h = dome ? 192 : pics[0].height, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = w; c.height = h; g.imageSmoothingQuality = 'high';
  names.forEach((n, k) => { // (a dome's pictures lie round its middle: how far, window.SEA_ART)
    const [l, u, r, b] = window.SEA_ART[n], z = w / 86;
    if (dome) g.drawImage(pics[k], w / 2 + l * z, h / 2 + u * z, (r - l) * z, (b - u) * z); else g.drawImage(pics[k], 0, 0);
  });
  _seaIcons.set(id, c.toDataURL());
  return _seaIcons.get(id);
}
/** A picture for the menus came in after they were drawn: the open cards that wait for it get it (seaImg). */
function seaIconsIn() {
  UI.icons = {};
  for (const el of document.querySelectorAll('#sheet-body .bcard[data-t] > img')) { const t = el.closest('.bcard').dataset.t; if (BDEFS[t] && BDEFS[t].sea) el.src = iconFor(t); }
}

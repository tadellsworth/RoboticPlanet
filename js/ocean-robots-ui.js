'use strict';
/*
 * The Gray Sound's robots on screen: each in its Dry Suit (pictures: art/sea/suit-<kind>…, renderer/tools/render_drysuit.sh),
 * the headlamps every robot throws over the silt, the silt and bubbles it leaves behind it, what a working one carries and
 * holds, and what shots, fire and blasts look like under water. Looks only: nothing here is part of the simulation, and nothing of it runs on another map.
 */

/*
 * The robots with a Dry Suit, one line each: a robot is added by its line here, once its pictures are in art/sea
 * (renderer/tools/render_drysuit.sh). size: how many tiles across its picture is drawn. Where its lamps are, and the seals
 * the bubbles leave by (and a Torch's nozzle, an Arc Caster's core, a Tanker's gauge, …), come with the pictures: window.SEA_ART. A robot not
 * in the list (or not loaded yet) looks as it does on land, and has the headlamps all the same.
 */
const SUIT_KINDS = {
  warbot: { size: 0.74 },
  bulwark: { size: 0.82 },
  torch: { size: 0.73 },
  skirmisher: { size: 0.72 },
  arccaster: { size: 0.73 },
  railgunner: { size: 0.76 },
  worker: { size: 0.62, back: [-0.17, 0] },   // (back: where it carries its crate, from the middle)
  agribot: { size: 0.62, back: [-0.4, 0] },
  paver: { size: 0.64 },
  hauler: { size: 0.66, bed: [-0.387, 0.531, 0.32, 2, 1] }, // (bed: where its load lies, from the middle: back end, length, width; in how many lengths and rows)
  truck: { size: 0.92, bed: [-0.392, 0.535, 0.24, 4, 2] },
  tanker: { size: 0.92 },                                    // (its load shows in the glass gauge on its back: marks gauge0, gauge1)
  // The big ones, which have a drawing of their own below (own: driveFrame leaves them be). shots: their pictures, if not the four driving frames.
  roadtrain: { size: 0.9, own: true },                       // (its tractor; its cars are coupled 0.477 tiles apart: drawRoadTrain)
  trailer: { size: 0.9, own: true, shots: ['f0'], bed: [-75 / 256, 131 / 256, 72 / 256, 4, 2] },
  carrier: { size: 0.92, own: true },                        // (shut, with riders aboard: marks port0..7, a porthole a rider)
  carrieropen: { size: 0.92, own: true },
  crawler: { size: 1.67, own: true, track: 0.4, shots: ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'] }, // (track: how far out its tracks stir up the silt)
  dish: { size: 1.67, own: true, shots: ['f0'], mast: -38 / 256 }, // (the Crawler's sonar: it turns about its mast, this far ahead of the middle)
  // The Freight Train (robot type freight: suitTrain), its cars 0.62 tiles apart (drawFreightTrain), and a Streamliner's
  loco: { size: 0.775, shots: ['f0'] }, bullet: { size: 0.775, shots: ['f0'] },
  flat: { size: 0.775, shots: ['f0'], bed: [-84 / 256, 168 / 256, 72 / 256, 4, 2] }, hopper: { size: 0.775, shots: ['f0'], bed: [-82 / 256, 164 / 256, 68 / 256, 4, 2] }, bulletcar: { size: 0.775, shots: ['f0'], bed: [-78 / 256, 156 / 256, 58 / 256, 4, 2] },
  tankcar: { size: 0.775, shots: ['f0'] }, troopcar: { size: 0.775, shots: ['f0'] }, layercar: { size: 0.775, shots: ['f0'] },
  sleepers: { size: 0.775, shots: ['f0'], ends: [-1, -48 / 256, -11 / 256, 0.5] }, rails: { size: 0.775, shots: ['f0'] }, gantry: { size: 0.775, shots: ['f0'], pivot: 67 / 256 }, // (the Track Layer's load: where each stack of its sleepers ends; and its gantry)
};

const SUIT = {
  lamps: [[0.2, -0.1], [0.2, 0.1]],   // the headlamps of a robot without a suit (tiles from its middle, ahead and across)
  lit: [186, 255, 236], haze: [108, 212, 198], // their light on the silt, and in the water itself
  most: 'rgb(70,98,90)',               // the most of it on one spot of a flooded dome's floor (seaFloorLamps)
  silt: { step: 0.26, life: 3.2, most: 400, k: 0.9 }, // a moving robot stirs up a puff every so many tiles, lasting so many seconds; the most there are
  bubbles: 700,                       // the most loose bubbles there are
  load: 0.55,                         // how much its lamps light the load on a bed
  // the arm and its tools (suit-tools, renderer/b/dry_tools.js): the cell of each, how many cells wide
  tools: { upper: [0, 0, 2], fore: [2, 0, 2], blade: [0, 1, 1], drill: [1, 1, 1], hammer: [2, 1, 1], gripper: [3, 1, 1], torch: [0, 2, 1], wrench: [1, 2, 1], screed: [2, 2, 1], joint: [3, 2, 1], finger: [0, 3, 1] },
};
/** What's kept between frames (display only, made again for each game): the robots as last drawn, the silt and the loose bubbles. */
function suitState() {
  let W = R.suits;
  if (!W || W.of !== S) W = R.suits = { of: S, at: new Map(), silt: [], bub: [], seen: new WeakSet(), domes: null, domeT: -1, n: 0, ox: 0, oy: 0, hot: new Map(), cols: {}, jets: new Map() };
  return W;
}

/* ------------------------------------------------------------------ the pictures */

const SUIT_SHOTS = ['f0', 'f1', 'f2', 'f3'];
const _suitArt = new Map(); // (picture name and team -> its art entry, as render.js draws them)

/** Robot kind `type` of `owner` in its Dry Suit, driving frame f (or one of its kind's own shots, by name): an art entry, or null (no suit, or its pictures aren't all in yet: they load as they're first wanted). */
function suitArt(type, owner, f) {
  const K = SUIT_KINDS[type];
  if (!K) return null;
  const L = K.shots || SUIT_SHOTS, w = typeof f === 'string' ? f : 'f' + f, team = Math.max(0, artTeam(owner)), key = `suit-${type}@${team}-${w}`, had = _suitArt.get(key);
  if (had) return had;
  const img = [0, 1].map((t) => (team > 1 || t === team ? L.map((n) => seaImg(`suit-${type}@${t}-${n}`)) : null)), k = L.indexOf(w);
  if (img.some((l) => l && l.some((i) => !i))) return null;
  const entry = (i) => ({ img: i, scale: 1, anchor: 'center', key, suit: K, on: window.SEA_ART[`suit-${type}@0-f0`] });
  const art = team > 1 ? { ...entry(null), ...recolorArt(entry(img[1][k]), entry(img[0][k]), team), key } : entry(img[team][k]);
  _suitArt.set(key, art);
  return art;
}
/** The driving frame robot u shows now, in its suit, or null (driveFrame asks: js/render.js). */
function suitFrame(u) { return SUIT_KINDS[u.type] && !SUIT_KINDS[u.type].own ? suitArt(u.type, u.owner, Math.floor((u.odo || 0) / FRAME_STEP) & 3) : null; }

/** A suit's picture by a dome's warm lamps: made once from the deep's own, a little brighter and warmer, and kept with it (it comes within a hair of one rendered in that light: rob_dry.js ?at=dome). */
function suitWarm(art) {
  if (art.warm) return art.warm;
  const n = art.img.width, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = n;
  g.drawImage(art.img, 0, 0);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.4; g.drawImage(art.img, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(255,204,186)'; g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgb(16,8,3)'; g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'color'; g.globalAlpha = 0.45; g.drawImage(art.img, 0, 0); g.globalAlpha = 1; // (its colony's lights keep their colour)
  g.globalCompositeOperation = 'lighten'; g.drawImage(art.img, 0, 0);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(art.img, 0, 0);
  return (art.warm = { ...art, img: c, mips: undefined, warm: null });
}
/** The soft shadow under a suit: its own outline, blurred by being made small. */
function suitShade(art) {
  const K = art.suit;
  if (K.shade) return K.shade;
  const c = document.createElement('canvas'), g = c.getContext('2d'), n = 44, m = 5;
  c.width = c.height = n;
  for (const [x, y] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) { g.globalAlpha = 0.42; g.drawImage(art.img, m + x, m + y, n - 2 * m, n - 2 * m); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-in'; g.fillStyle = '#01070a'; g.fillRect(0, 0, n, n);
  return (K.shade = c);
}

/** How far (x, y) is into the air under whole glass or in a dry sea cave: 0 in the sea, 1 inside, over the thickness of the wall (so a robot changes light as it drives through a lock, or in at a cave's mouth). */
function suitDry(x, y) {
  const W = suitState();
  if (W.domeT !== R.time) { W.domeT = R.time; W.domes = S.buildings.filter((b) => b.gl && b.gl.up && !b.dead).map((b) => ({ x: b.x + 0.5, y: b.y + 0.5, r: seaRing(b).r + SEA_LOOK.over })); }
  let k = 0;
  for (const d of W.domes) { const q = d.r + 0.2 - Math.hypot(x - d.x, y - d.y); if (q > 0) k = Math.max(k, Math.min(1, q / 0.8)); }
  if (k < 1 && W.caves === undefined) W.caves = S.cave && S.cave.includes(1);
  if (k < 1 && W.caves) { // (from the middle of the last wet tile to the middle of the first dry one)
    const i = Math.floor(x - 0.5), j = Math.floor(y - 0.5), p = x - 0.5 - i, q = y - 0.5 - j, at = (a, b) => (inMap(a, b) && seaCaveDry(tIdx(a, b)) ? 1 : 0);
    k = Math.max(k, (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q);
  }
  return k;
}

/**
 * Robot u in its suit at (x, y) on screen, `size` px across, s px a tile: its shadow, the picture (by a dome's lamps as far
 * as it's in one), its brake lights, what shines on it, and the bubbles off its seals.
 */
function suitDraw(ctx, u, art, x, y, size, s) {
  const f = u.face || 0, dry = u.x === undefined ? 0 : suitDry(u.x, u.y), ga = ctx.globalAlpha, sh = size * 44 / 34;
  ctx.save();
  ctx.globalAlpha = ga * 0.62; ctx.translate(x + s * 0.025, y + s * 0.045); ctx.rotate(f); ctx.drawImage(suitShade(art), -sh / 2, -sh / 2, sh, sh);
  ctx.restore();
  if (dry < 1) drawArtRaw(ctx, art, x, y, size, f || 1e-6);
  if (dry > 0) { ctx.globalAlpha = ga * dry; drawArtRaw(ctx, suitWarm(art), x, y, size, f || 1e-6); ctx.globalAlpha = ga; }
  if (u.drive < 0) {
    const b = seaImg(`suit-${u.type}-brake`);
    if (b) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y); ctx.rotate(f); ctx.drawImage(b, -size / 2, -size / 2, size, size); ctx.restore(); }
  }
  suitLights(ctx, u, art, x, y, size, s);
  if (s >= 22 && dry < 1 && u.id && !(typeof wfxLess === 'function' && wfxLess())) suitBubbles(ctx, u, art, x, y, size, s, 1 - dry);
}

/** What shines on a suit as it works: a Torch's pilot flame, a Skirmisher's jets as it dashes, an Arc Caster's coil by the bolts left in it, a Railgunner's rail as it charges. */
function suitLights(ctx, u, art, x, y, size, s) {
  const bt = BOTS[u.type] || {}, on = art.on, f = u.face || 0, c = Math.cos(f), n = Math.sin(f), T = R.time || 0, col = PLAYER_COLORS[u.owner] || '#8fd8ff';
  const at = (p) => { const a = p[0] * size, b = p[1] * size; return [x + c * a - n * b, y + n * a + c * b]; };
  if (bt.flame && on.nozzle) {
    const [px, py] = at(on.nozzle), hot = clamp(1 - (S.time - (u.flameT ?? -99)) / 0.6, 0, 1), fl = 0.85 + 0.15 * Math.sin(T * 23 + u.id) * Math.sin(T * 9 + u.id * 3);
    if ((u.gel ?? TORCH.tank) > 0.05) fxGlow(ctx, px, py, s * (0.06 + 0.1 * hot) * fl, '#8fdcff', 0.75);
    if (hot > 0) fxGlow(ctx, px, py, s * 0.2, '#ff9a4a', 0.55 * hot);
  } else if (bt.flank && on.thrusters) {
    const dash = clamp(((u.dashT ?? -9) - S.time) / SKIRM.dash, 0, 1);
    if (dash > 0) {
      const [px, py] = at(on.thrusters);
      fxGlow(ctx, px, py, size * (0.16 + 0.12 * dash), col, 0.8 * dash);
      ctx.save(); ctx.translate(px, py); ctx.rotate(f); ctx.globalAlpha *= dash; subStream(ctx, u.id, 34, s * 0.7, s * 0.09, 1, s); ctx.restore();
    }
  } else if (bt.arc && on.core) {
    const full = clamp((u.gel ?? ARC.cells) / ARC.cells, 0, 1), hot = clamp(1 - (S.time - (u.arcT ?? -9)) / 0.4, 0, 1), [px, py] = at(on.core), fl = 0.85 + 0.15 * Math.sin(T * 31 + u.id) * Math.sin(T * 7 + u.id);
    if (full + hot > 0.05) fxGlow(ctx, px, py, size * (0.14 + 0.05 * full + 0.12 * hot) * fl, '#9fe6ff', 0.3 * full + 0.7 * hot);
  } else if (bt.railgun && on.muzzle && u.rc) {
    const ch = clamp(1 - (u.rc - S.time) / RAIL.charge, 0, 1);
    for (let q = 0; q < 6; q++) { const [px, py] = at([on.muzzle[0] - 0.36 + q * 0.055, on.muzzle[1]]); fxGlow(ctx, px, py, size * 0.075, col, ch * (0.3 + 0.7 * ((q + 1) / 6 <= ch + 0.15 ? 1 : 0.2))); }
  }
}

/** A few bubbles off robot u's seals: a string of them as it moves, one now and then as it stands. */
function suitBubbles(ctx, u, art, x, y, size, s, k) {
  const P = art.on.seals || [], v = clamp((u.vel || 0) / 1.2, 0, 1), T = R.time || 0, f = u.face || 0, c = Math.cos(f), n = Math.sin(f), b = subBubble(), ga = ctx.globalAlpha;
  for (let q = 0; q < P.length; q++) {
    const h = hash2(u.id, q, 7301), run = T * (0.42 + 0.3 * h + 0.25 * v) + h * 11, i = Math.floor(run), g = run - i, e = hash2(u.id + i, q, 7302);
    if (e > 0.22 + 0.7 * v) continue; // (standing, only now and then)
    const back = -(u.vel || 0) * g * 0.7 * s, px = P[q][0] * size + back, py = P[q][1] * size, r = s * (0.02 + 0.026 * hash2(i, u.id, 7303)) * (0.6 + 0.6 * g);
    ctx.globalAlpha = ga * k * Math.min(1, g * 8) * Math.min(1, (1 - g) * 2.4) * 0.9;
    ctx.drawImage(b, x + c * px - n * py + Math.sin(T * 4 + q * 2 + u.id) * s * 0.015 - r, y + n * px + c * py - g * g * s * 0.32 - r, r * 2, r * 2);
  }
  ctx.globalAlpha = ga;
}

/* ------------------------------------------------------------------ what it carries, and its work */

/** The goods car u carries (carry, carryN, its place and face) on bed B of a suit drawn q px across: in the light of its lamps, so laid on once more as light, to stand out from the dark bed. */
function suitHeap(ctx, u, x, y, B, q, s) {
  drawTruckCargo(ctx, u, x, y, B[0] * q, B[1] * q, B[2] * q, s, B[3], B[4]);
  const wet = 1 - suitDry(u.x, u.y); // (under whole glass the dome's lamps do)
  if (wet > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= SUIT.load * wet; drawTruckCargo(ctx, u, x, y, B[0] * q, B[1] * q, B[2] * q, s, B[3], B[4]); ctx.restore(); }
}
/** What robot u (a Hauler, a Truck, a Tanker) carries, on its suit's own bed or in its tank's gauge, over the picture suitDraw drew at (x, y), s px a tile. */
function suitLoad(ctx, u, art, x, y, s) {
  const K = art.suit, q = K.size * s, B = K.bed, G = art.on.gauge0 && [art.on.gauge0, art.on.gauge1];
  if (B) {
    const bxs = u.type === 'truck' ? boxGoodsOf(u) : null; // (a box from a yard: CONTAINER)
    if (bxs) drawBoxes(ctx, bxs, x, y, u.face, B[0] * q, B[1] * q, B[2] * q, s, 1);
    else if (u.carry) suitHeap(ctx, u, x, y, B, q, s);
  } else if (G && u.carry && GOOD[u.carry]) suitGauge(ctx, G, u.carry, clamp((u.carryN || 1) / botCarry(u), 0.06, 1), u.face || 0, x, y, q);
}
/** A tank's glass gauge (its ends G, in parts of the picture's width q px, its middle at (x, y), turned to f), `good` in it, filled n of the way from its tail: lit through the glass, a brighter line where it ends. */
function suitGauge(ctx, G, good, n, f, x, y, q) {
  const x0 = G[0][0] * q, l = (G[1][0] - G[0][0]) * q * n, w = Math.max(1.4, q * 11 / 256), c = GOOD[good].color, a = ctx.globalAlpha;
  ctx.save(); ctx.translate(x, y); ctx.rotate(f);
  ctx.globalAlpha = a * 0.92; ctx.fillStyle = c; ctx.fillRect(x0, -w / 2, l, w);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = a * 0.5; ctx.fillRect(x0, -w * 0.2, l, w * 0.4); ctx.globalAlpha = a * 0.22; ctx.fillRect(x0, -w * 0.85, l, w * 1.7);
  if (w > 2.4) { ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#ffffff'; ctx.fillRect(x0, -w * 0.36, l, Math.max(0.7, w * 0.13)); if (n < 1) ctx.fillRect(x0 + l - Math.max(1, w * 0.16), -w / 2, Math.max(1, w * 0.16), w); }
  ctx.restore();
}

/* ------------------------------------------------------------------ the big ones: the Road Train, the Troop Carrier, the Crawler */

/** Road Train u (its tractor at (sx, sy) on screen, s px a tile): the tractor, then its two trailers over the couplings, as drawRoadTrain has them. at(d): the
 * point d tiles back along the way it came, in tiles; (ux, uy): where it's drawn. False: its pictures aren't in. */
function suitRoadTrain(ctx, u, sx, sy, s, at, ux, uy) {
  const f = Math.floor((u.odo || 0) / FRAME_STEP) & 3, head = suitArt('roadtrain', u.owner, f), tail = suitArt('trailer', u.owner, 0);
  if (!head || !tail) return false;
  const size = s * head.suit.size, gap = 0.477, B = tail.suit.bed, n = cargoCount(u), l1 = Math.min(15, n), bxs = boxGoodsOf(u), per = bxs ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / 2) : 0;
  const cars = [1, 2].map((k) => { // (each its own place, so it's lit as the water or the dome it's in, and only the last one brakes)
    const p = at(gap * k), a = at(gap * k - 0.2), b = at(gap * k + 0.2);
    return { type: 'trailer', id: u.id * 3 + k, owner: u.owner, x: p.x, y: p.y, face: Math.atan2(a.y - b.y, a.x - b.x), vel: u.vel, drive: k === 2 ? u.drive : 0, px: sx + (p.x - ux) * s, py: sy + (p.y - uy) * s };
  });
  suitDraw(ctx, { type: 'roadtrain', id: u.id, owner: u.owner, x: u.x, y: u.y, face: u.face, vel: u.vel, drive: 0 }, head, sx, sy, size, s);
  cars.forEach((c, k) => {
    suitDraw(ctx, c, tail, c.px, c.py, size, s);
    if (bxs) { drawBoxes(ctx, bxs.slice(k * per, k * per + per), c.px, c.py, c.face, B[0] * size, B[1] * size, B[2] * size, s, per); return; } // (boxes: half on each, CONTAINER)
    const load = k ? n - l1 : l1;
    if (load > 0) suitHeap(ctx, { carry: cargoAt(u, k * 15, 15) || u.carry, carryN: Math.ceil((load / 15) * 8), face: c.face, x: c.x, y: c.y }, c.px, c.py, B, size, s);
  });
  return true;
}

/** Troop Carrier u at (x, y): shut with riders aboard, a porthole lit for each (from the tail forward), or its hull slid away and the benches empty. False: its pictures aren't in. */
function suitCarrier(ctx, u, x, y, s) {
  const n = u.aboard ? Math.min(8, u.aboard.length) : 0, art = suitArt(n ? 'carrier' : 'carrieropen', u.owner, Math.floor((u.odo || 0) / FRAME_STEP) & 3);
  if (!art) return false;
  const size = s * art.suit.size;
  suitDraw(ctx, u.type === 'carrier' ? u : { ...u, type: 'carrier' }, art, x, y, size, s);
  if (n) suitPorts(ctx, art, n, u.face || 0, x, y, size, 6.2);
  return true;
}
/** The first n portholes of car `art` (`size` px across, its middle at (x, y), turned to f) lit from inside: warm light behind thick glass, r of its 256 px across. */
function suitPorts(ctx, art, n, f, x, y, size, r0) {
  const P = art.suit.ports || (art.suit.ports = Object.keys(art.on).filter((k) => /^port/.test(k)).sort().map((k) => art.on[k])), c = Math.cos(f), q = Math.sin(f), r = size * r0 / 256;
  ctx.save();
  for (let k = 0; k < Math.min(n, P.length); k++) {
    const p = P[k], a = p[0] * size, b = p[1] * size, px = x + c * a - q * b, py = y + q * a + c * b;
    fxGlow(ctx, px, py, r * 2.6, '#ff9a3c', 0.55);
    ctx.globalAlpha = 1; ctx.fillStyle = '#ffb858'; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    if (r > 1.2) { ctx.fillStyle = '#ffe9b8'; ctx.beginPath(); ctx.arc(px - r * 0.2, py - r * 0.25, r * 0.5, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

/** Freight Train u as drawFreightTrain has it (its locomotive at (sx, sy), facing u.face; at(d): the point d tiles back along the track; NW cars behind it): cars back to
 * front, what each carries, the locomotive over them. False: a picture it needs isn't in. */
function suitTrain(ctx, u, sx, sy, s, at, NW) {
  const kinds = []; for (let k = 0; k <= NW; k++) { const c = k && trainCarAt(u, k); kinds.push(!k ? (u.stream ? 'bullet' : 'loco') : c ? c + 'car' : u.stream ? 'bulletcar' : k % 2 ? 'flat' : 'hopper'); }
  const lay = kinds.includes('layercar'), arts = kinds.map((k) => suitArt(k, u.owner, 0)), more = lay ? ['sleepers', 'rails', 'gantry'].map((k) => suitArt(k, u.owner, 0)) : [];
  if (arts.some((a) => !a) || more.some((a) => !a)) return false;
  const size = s * 0.775, dv = dryCargo(u), n = cargoCount(dv), bxs = boxGoodsOf(u), gw = trainGoodsWagons(u), per = bxs && gw.length ? Math.ceil(Math.max(bxs.length, boxSlots(u)) / gw.length) : 0, cars = [];
  for (let k = 0; k <= NW; k++) {
    const p = at(k * 0.62), f = at(k * 0.62 - 0.25), b = at(k * 0.62 + 0.25);
    cars.push({ k, type: kinds[k], id: u.id * 11 + k, owner: u.owner, x: p.x, y: p.y, face: k ? Math.atan2(f.y - b.y, f.x - b.x) : u.face || 0, vel: u.vel, drive: k ? 0 : u.drive, px: sx + (p.x - u.x) * s, py: sy + (p.y - u.y) * s });
  }
  for (let k = NW; k >= 0; k--) {
    const c = cars[k], art = arts[k], B = art.suit.bed, X = c.px, Y = c.py;
    suitDraw(ctx, c, art, X, Y, size, s);
    if (B) {
      const gi = gw.indexOf(k), load = Math.max(0, Math.min(14, n - gi * 14));
      if (bxs) drawBoxes(ctx, bxs.slice(gi * per, (gi + 1) * per), X, Y, c.face, B[0] * size, B[1] * size, B[2] * size, s, per); // (boxes, CONTAINER: two to a car)
      else if (load > 0) suitHeap(ctx, { carry: cargoAt(dv, gi * 14, 14) || dv.carry, carryN: Math.ceil((load / 14) * 8), face: c.face, x: c.x, y: c.y }, X, Y, B, size, s);
    } else if (c.type === 'tankcar') {
      const liq = trainLiquid(u), full = liq ? Math.min(1, liq[1] / trainTank(u)) : 0;
      if (full > 0) suitGauge(ctx, [art.on.gauge0, art.on.gauge1], liq[0], Math.max(0.06, full), c.face, X, Y, size);
    } else if (c.type === 'troopcar') suitPorts(ctx, art, Math.min(12, Math.ceil((ferryAboard(u).length / trainSeats(u)) * 12)), c.face, X, Y, size, 5);
    else if (c.type === 'layercar') { // its sleepers as far as its Cement goes, its rails while it has Alloy, its gantry swung about its turntable as it lays
      const dry = suitDry(c.x, c.y) > 0.5, pic = (a) => (dry ? suitWarm(a) : a), [sl, rl, ga] = more, fill = Math.ceil(Math.min(1, ((u.hop && u.hop.cement) || 0) / trainHopper(u).cement) * 3), v = layerSwing(u), g = c.face + v, m = ga.suit.pivot * size;
      if (fill > 0) { ctx.save(); ctx.translate(X, Y); ctx.rotate(c.face); ctx.beginPath(); ctx.rect(-size, -size, size + (fill > 2 ? size : sl.suit.ends[fill] * size), size * 2); ctx.clip(); drawArtRaw(ctx, pic(sl), 0, 0, size, 1e-6); ctx.restore(); }
      if ((u.hop && u.hop.alloy) > 0) drawArtRaw(ctx, pic(rl), X, Y, size, c.face || 1e-6);
      drawArtRaw(ctx, pic(ga), X + (Math.cos(c.face) - Math.cos(g)) * m, Y + (Math.sin(c.face) - Math.sin(g)) * m, size, g || 1e-6);
    }
  }
  if (u.armored) { // (its plates and guns are the land's: lit by the train's own lamps, so they aren't black in the deep)
    const was = TOD.state;
    if (TOD.active) TOD.state = todMix('drowned', 'dome', 0.45);
    drawTrainArmor(ctx, u, cars.map((c) => ({ k: c.k, x: c.px, y: c.py, ang: c.face })), s, true);
    TOD.state = was;
  }
  const e = suitState().at.get(u.id); // (its lamps shine from where it's drawn: along its way, between two steps)
  if (e) { e.jx = u.x - e.u.x; e.jy = u.y - e.u.y; e.f = u.face || 0; }
  return true;
}

/** A Crawler at (x, y) on screen, facing `face`: driving, settling into a base or packing up (e: the robot or its base, or null for a picture of one), or
 * settled, as drawCrawlerArt has it: its sonar turns on its mast till the mast goes up. False: its pictures aren't in. */
function suitCrawler(ctx, face, x, y, s, owner, deployed, odo, e) {
  const T = CRAWLER_UNFOLD, open = deployed ? (e && e.deployedAt !== undefined ? (S.time - e.deployedAt) / T : 1) : e && e.packedAt !== undefined ? 1 - (S.time - e.packedAt) / T : 0;
  const d = open >= 1 ? 9 : clamp(Math.floor(open * 10), 0, 9), art = suitArt('crawler', owner, d ? 'd' + d : Math.floor((odo || 0) / (FRAME_STEP * 0.5)) & 7), dish = suitArt('dish', owner, 0);
  if (!art || !dish) return false;
  const o = deployed && e ? 0.5 : 0, u = { type: 'crawler', id: e ? e.id : 0, owner, face, x: e ? e.x + o : undefined, y: e ? e.y + o : undefined, vel: deployed || !e ? 0 : e.vel, drive: deployed || !e ? 0 : e.drive }, size = s * art.suit.size;
  suitDraw(ctx, u, art, x, y, size, s);
  if (d < 8) {
    const m = dish.suit.mast * size, a = face + (d ? 0 : (R.time || 0) * 0.9), c = Math.cos(a), q = Math.sin(a), px = x + Math.cos(face) * m, py = y + Math.sin(face) * m, dry = u.x === undefined ? 0 : suitDry(u.x, u.y), ga = ctx.globalAlpha;
    if (dry < 1) drawArtRaw(ctx, dish, px - c * m, py - q * m, size, a || 1e-6);
    if (dry > 0) { ctx.globalAlpha = ga * dry; drawArtRaw(ctx, suitWarm(dish), px - c * m, py - q * m, size, a || 1e-6); ctx.globalAlpha = ga; }
  }
  if (deployed && e && e.id && !R.inMap) { // (a base keeps its lamps on, turned low: the light on the ground is suitAt's, which is only told of robots)
    const W = suitState(), dry = suitDry(u.x, u.y);
    W.at.set(-e.id, { lit: 0.7 * (1 - dry), jx: 0, jy: 0, f: face, t: R.time, u });
  }
  return true;
}

/** Where on screen, in tiles from its middle, suited robot u carries its crate, or null (as on land: over it). */
function suitBack(u) {
  const K = SUIT_KINDS[u.type], f = u.face || 0;
  return K && K.back && suitArt(u.type, u.owner, 0) ? [Math.cos(f) * K.back[0] * K.size, Math.sin(f) * K.back[0] * K.size] : null;
}
/** The n crates (picture img) robot u carries, strapped to its suit's deck. */
function suitCrates(ctx, u, art, x, y, s, img, n) {
  const c = s * 0.22, K = art.suit;
  ctx.save(); ctx.translate(x, y); ctx.rotate(u.face || 0); ctx.translate(K.back[0] * K.size * s, 0);
  for (let k = n - 1; k >= 0; k--) {
    const o = k * s * 0.05;
    ctx.drawImage(img, -c / 2 - o, -c / 2 - o, c, c);
    ctx.fillStyle = '#c8742a'; ctx.fillRect(-c * 0.35 - o, -c * 0.21 - o, c * 0.7, c * 0.07); ctx.fillRect(-c * 0.35 - o, c * 0.14 - o, c * 0.7, c * 0.07); // (its two straps)
  }
  ctx.restore();
}

/** Robot u is about to be drawn at its work (workPose, js/render.js): whether that's under water. */
function suitWork(u) { suitState().dry = suitDry(u.x, u.y); }

/** The arm's and its tools' picture in the light round the robot now, or null (not in yet: the plain ones are drawn). */
function suitTools() {
  const img = seaImg('suit-tools');
  if (!img || (suitState().dry || 0) < 0.5) return img;
  return suitWarm(SUIT.toolArt || (SUIT.toolArt = { img })).img;
}
/** Part `kind` of it at (x, y), turned to angle a; `w` px long (its cell) by `h` px. */
function suitPart(ctx, img, kind, x, y, a, w, h) {
  const c = SUIT.tools[kind], n = img.width / 4;
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(img, c[0] * n, c[1] * n, c[2] * n, n, -w / 2, -h / 2, w, h); ctx.restore();
}
/** A work tool in a suited robot's grip (as drawWorkTool, js/render.js). False: its picture isn't in. */
function suitTool(ctx, kind, x, y, a, size) {
  const img = suitTools(), q = size * (kind === 'screed' ? 1 : 1.3);
  if (!img || !SUIT.tools[kind]) return false;
  suitPart(ctx, img, kind, x, y, a, q, q);
  return true;
}
/** A planting arm's two steel fingers, closing on what's at (x, y): each turned `open` off the arm's own angle a. False: as suitTool. */
function suitClaw(ctx, x, y, a, open, z) {
  const img = suitTools(), n = img && img.width / 4, q = z * 0.15;
  if (!img || img.height < n * 4) return false;
  for (const s of [-1, 1]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a + s * open); ctx.scale(1, -s); ctx.drawImage(img, 0, n * 3, n, n, -q * 0.12, -q / 2, q, q); ctx.restore(); }
  return true;
}
/** The arm from the robot (x0, y0) out to its tool (x1, y1), as drawToolArm: a rubber concertina that stretches from shoulder to elbow, and a steel forearm. */
function suitArm(ctx, x0, y0, x1, y1, z, bend) {
  const img = suitTools();
  if (!img) return false;
  const mx = (x0 + x1) / 2 - (y1 - y0) * 0.22 * bend, my = (y0 + y1) / 2 + (x1 - x0) * 0.22 * bend, h = z * 0.0036 * 64;
  ctx.strokeStyle = 'rgba(0,8,12,0.34)'; ctx.lineWidth = z * 0.06; ctx.lineCap = ctx.lineJoin = 'round'; // (its shadow)
  ctx.beginPath(); ctx.moveTo(x0 + z * 0.03, y0 + z * 0.045); ctx.lineTo(mx + z * 0.03, my + z * 0.045); ctx.lineTo(x1 + z * 0.03, y1 + z * 0.045); ctx.stroke(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  for (const [k, ax, ay, bx, by] of [['fore', mx, my, x1, y1], ['upper', x0, y0, mx, my]]) suitPart(ctx, img, k, (ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay) * 128 / 116, h);
  for (const [x, y, k] of [[x0, y0, 0.9], [mx, my, 0.75]]) suitPart(ctx, img, 'joint', x, y, 0, h * k, h * k);
  return true;
}
/** A puff of dust or smoke off its work is murk in the water. False: where it's dry (as anywhere). */
function suitPuff(ctx, x, y, r, al) {
  const img = seaImg('suit-silt');
  if (!img || !SEA_FX.wet) return false;
  const w = img.height, a = ctx.globalAlpha;
  ctx.globalAlpha = a * Math.min(1, al * 1.5); ctx.drawImage(img, w * (Math.round(al * 7) & 1), 0, w, w, x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6); ctx.globalAlpha = a;
  return true;
}
/** Bubbles streaming up from (x, y) on screen, `n` of them, from a patch `w` tiles wide, `up` tiles high, seeded by `sd`. */
function seaFizz(ctx, x, y, z, n, w, up, sd, al = 1) {
  const T = R.time || 0, b = subBubble(), a = ctx.globalAlpha;
  for (let q = 0; q < n; q++) {
    const h = hash2(sd, q, 7341), run = T * (0.6 + 0.6 * h) + h * 9, g = run - Math.floor(run), e = hash2(sd + Math.floor(run), q, 7342) - 0.5, r = z * (0.014 + 0.034 * hash2(q, sd, 7343) ** 2) * (0.6 + 0.8 * g);
    ctx.globalAlpha = a * al * Math.min(1, g * 7) * Math.min(1, (1 - g) * 1.8) * 0.95;
    ctx.drawImage(b, x + e * z * w * (1 + g) + Math.sin(T * 4 + q * 1.9) * z * 0.016 - r, y - g * up * z - r, r * 2, r * 2);
  }
  ctx.globalAlpha = a;
}
/** What a suited robot's work does to the water (over it, after drawWorkOver): a weld boils it, a drill, a blade or a hammer shakes bubbles loose, hot asphalt seethes. */
function suitWorkOver(ctx, u, pose, x, y, z) {
  const wet = 1 - (suitState().dry || 0), at = (f, d) => [x + Math.cos(f) * d * z, y + Math.sin(f) * d * z];
  if (wet < 0.5 || z < 14) return;
  if (pose.kind === 'weld' || pose.act === 'weld') { const [a, b] = at(pose.face, 0.3); seaFizz(ctx, a, b, z, 14, 0.07, 0.75, u.id * 7); }
  else if (pose.kind === 'repair') { if (pose.on) { const [a, b] = at(pose.face, 0.3); seaFizz(ctx, a, b, z, 6, 0.08, 0.5, u.id * 7); } }
  else if (pose.kind === 'asphalt') { const [a, b] = at(u.face || 0, -0.3); seaFizz(ctx, a, b, z, 20, 0.42, 0.7, u.id * 7); }
  else if (pose.kind === 'concrete' || pose.kind === 'deck') seaFizz(ctx, x, y, z, 6, 0.4, 0.4, u.id * 7, 0.8);
  else if (pose.kind === 'harvest') {
    const a = pose.a, hx = x + (pose.ax * a.fwd - pose.ay * a.lat) * z, hy = y + (pose.ay * a.fwd + pose.ax * a.lat) * z, hk = pose.hk;
    if (hk === 'laser') { if (a.on) seaFizz(ctx, hx, hy, z, 9, 0.06, 0.6, u.id * 7); }
    else if (hk === 'drill' || hk === 'drillU') { if (a.on) seaFizz(ctx, hx, hy, z, 9, 0.14, 0.5, u.id * 7); }
    else if (hk === 'break' || hk === 'face') seaFizz(ctx, hx, hy, z, 7, 0.2, 0.45, u.id * 7 + a.blow, clamp(1.4 - a.age * 2, 0, 1));
    else seaFizz(ctx, hx, hy, z, 4, 0.16, 0.35, u.id * 7, 0.8);
  }
}

/* ------------------------------------------------------------------ headlamps, and the silt under them */

/**
 * Robot u stands (jx, jy) tiles off its own place this frame (render.js, as it draws each): kept for the light it throws on
 * the ground, which is painted before the robots, and what it stirs up as it moves.
 */
function suitAt(u, jx, jy) {
  const bt = BOTS[u.type];
  if (bt.wild || bt.craft || bt.air || bt.sea) return; // (a submarine has its own lamp: js/ocean-subs-ui.js)
  const W = suitState(), dt = Math.min(0.1, R.dt || 0), x = u.x + jx, y = u.y + jy;
  let e = W.at.get(u.id);
  if (!e) W.at.set(u.id, (e = { lit: 0, sx: x, sy: y }));
  e.jx = jx; e.jy = jy; e.f = u.face || 0; e.t = R.time; e.u = u;
  const dry = W.dry = suitDry(u.x, u.y);
  e.lit += clamp((u.kh === 1 ? 0 : 1 - dry) - e.lit, -dt * 4, dt * 4); // (out while it hides in the kelp, and under a dome's own lamps)
  const d = Math.hypot(x - e.sx, y - e.sy), K = SUIT.silt;
  if (d < K.step) return;
  const on = tIdx(clamp(Math.floor(u.x), 0, S.W - 1), clamp(Math.floor(u.y), 0, S.H - 1));
  if (d < 1.5 && dry < 0.5 && !(u.kh === 1 && seaUnseen(u)) && !S.road[on] && !seaBare(on)) { // (nothing loose on a road or bare rock)
    const T = (SUIT_KINDS[u.type] || {}).track || 0.17, r = T > 0.3 ? 1.5 : 1, n = Math.min(4, Math.floor(d / K.step)), c = Math.cos(e.f), s = Math.sin(e.f); // (from each track, all along the way; more when it speeds up)
    for (let q = 1; q <= n; q++) for (const w of [-T, T]) siltAdd(e.sx + (x - e.sx) * q / n - c * 0.2 * r - s * w, e.sy + (y - e.sy) * q / n - s * 0.2 * r + c * w, u.drive > 0 ? 1 : 0.6, r);
  }
  e.sx = x; e.sy = y;
}
/** A puff of silt off the floor at (x, y) in tiles: how thick (0..1) and how big. */
function siltAdd(x, y, k, r) {
  const W = suitState(), L = W.silt;
  if (L.length >= SUIT.silt.most) L.shift();
  L.push({ x: x + (Math.random() - 0.5) * 0.16, y: y + (Math.random() - 0.5) * 0.16, t: S.time, k, r, q: (W.n++) & 3, a: Math.random() * 6.3 });
}
/** The silt hanging over the floor, added to it with the lamps' haze, so it shows in the dark and in the headlamps' light. k, dx, dy:
 * the canvas's own scale and shift. */
function siltDraw(b, ox, oy, z, v0, v1, k, dx, dy) {
  const L = suitState().silt, life = SUIT.silt.life, img = seaImg('suit-silt');
  if (!img || z < 12) return;
  const w = img.height, far = z < 40;
  for (const p of L) {
    if (far && p.q & 1) continue; // (far out, every other puff is enough)
    if (p.x < v0.x - 1 || p.x > v1.x + 1 || p.y < v0.y - 1 || p.y > v1.y + 1) continue;
    const g = (S.time - p.t) / (life * p.r ** 0.5), r = z * k * p.r * (0.17 + 0.36 * Math.sqrt(g)), c = Math.cos(p.a + g * 0.5), s = Math.sin(p.a + g * 0.5);
    b.globalAlpha = SUIT.silt.k * p.k * Math.min(1, g * 7) * (1 - g) ** 1.3;
    b.setTransform(c, s, -s, c, dx + k * (ox + p.x * z), dy + k * (oy + (p.y - 0.06 * g) * z));
    b.drawImage(img, p.q * w, 0, w, w, -r, -r, r * 2, r * 2);
  }
}

/** The headlamps' light, made once for lamps at L (tiles from the robot's middle): on the floor, and the haze of it in the water. 100 px a tile, the robot's middle 40 px from the left edge, halfway up. */
function suitCone(L, haze) {
  const kind = haze ? 'haze' : 'cone', key = L[kind] || (L[kind] = kind + L.join()); // (its name kept with the lamps: asked for every lamp, every frame)
  return subTex(key, haze ? 290 : 380, haze ? 180 : 320, (g, n, m) => {
    const im = g.createImageData(n, m), d = im.data, C = haze ? SUIT.haze : SUIT.lit, ss = (a, b, v) => smoothstep01(clamp((v - a) / (b - a), 0, 1));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      let k = 0;
      for (const [lx, ly] of L) {
        const x = (i + 0.5 - 40) / 100 - lx, y = (j + 0.5 - m / 2) / 100 - ly, t = Math.hypot(x, y), a = Math.abs(Math.atan2(y, x) - Math.sign(ly) * 0.05);
        if (haze) k += (1 - ss(0.04, 0.34, a)) * ss(0, 0.06, t) * Math.exp(-t * 1.9) * (1 - ss(1.2, 2.4, t)) * 0.5;
        else k += (1 - ss(0.22, 0.54, a)) * ss(0.02, 0.45, t) * Math.exp(-Math.max(t - 0.4, 0) * 0.72) * (1 - ss(1.5, 3.1, t));
      }
      if (!haze) k = 1 - Math.exp(-k * 1.75);
      const e = 1 - ss(0.84, 1, i / n), o = (j * n + i) * 4, grain = haze ? 0.86 + 0.28 * (hash2(i >> 3, j >> 3, 7311) * 0.5 + hash2(i >> 4, j >> 4, 7312) * 0.5) : 1;
      d[o] = C[0]; d[o + 1] = C[1]; d[o + 2] = C[2]; d[o + 3] = 255 * clamp(k * e * grain, 0, 1);
    }
    g.putImageData(im, 0, 0);
  });
}
/** Where robot u carries its headlamps, in tiles from its middle. */
function suitLamps(u) {
  const t = u.type === 'freight' ? (u.stream ? 'bullet' : 'loco') : u.type, K = SUIT_KINDS[t], on = K && window.SEA_ART && window.SEA_ART[`suit-${t}@0-f0`];
  if (!on || !on.lamps) return SUIT.lamps;
  return K.lamps || (K.lamps = on.lamps.map((p) => p.map((v) => v * K.size)));
}
/** The headlamps lit just now in or near the view, as seaBedLight lays them into the sea's light: [x, y (on screen), which way, how bright, where on the robot]. (And silt that has settled is forgotten.) */
function suitBeams(ox, oy, z, v0, v1) {
  const W = suitState(), L = [], M = W.silt;
  for (const [id, e] of W.at) {
    const u = e.u;
    if (R.time - e.t > 1 || R.time < e.t || u.dead || seaUnseen(u)) { W.at.delete(id); continue; } // (an enemy's that has gone out of sight in the kelp takes its beam with it at once)
    if (z < 8 || u.inside || u.ride >= 0 || e.lit < 0.02 || u.x < v0.x - 3.5 || u.x > v1.x + 3.5 || u.y < v0.y - 3.5 || u.y > v1.y + 3.5) continue;
    L.push([ox + (u.x + e.jx) * z, oy + (u.y + e.jy) * z, e.f, e.lit, suitLamps(u)]);
  }
  let m = 0;
  for (const p of M) if (S.time - p.t < SUIT.silt.life * p.r ** 0.5 && p.t <= S.time) M[m++] = p;
  M.length = m;
  return (W.lamps = L);
}
/** Lamps L (suitBeams) laid into canvas b, whose scale and shift are k, dx, dy: their light on the floor, or (`haze`) in the water over it. z: pixels a tile on screen. */
function suitShine(b, L, haze, z, k, dx, dy) {
  const u = (z / 100) * k, a = b.globalAlpha;
  for (const [x, y, f, lit, P] of L) {
    const c = Math.cos(f) * u, s = Math.sin(f) * u;
    b.setTransform(c, s, -s, c, dx + x * k, dy + y * k); b.globalAlpha = a * lit; b.drawImage(suitCone(P, haze), -40, haze ? -90 : -160);
  }
  b.globalAlpha = a;
}
/**
 * What the water itself shows, added over the lit ground: the light thrown back by the silt in it (`base`: one colour, or a
 * picture of the light and how much of that), the lamps' beams and the silt the robots raise. Laid on in one go through a
 * small picture when there's a screenful of it, else each by itself.
 */
function suitHaze(ctx, L, base, ox, oy, z, v0, v1) {
  const m = z < 12 ? 0 : suitState().silt.length, u = z / 100, T = ctx.getTransform(), pic = typeof base !== 'string';
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'lighter';
  if (L.length * 52000 * u * u + m * 0.5 * z * z > R.w * R.h * 0.8) {
    const k = 0.25, w = Math.ceil(R.w * k), h = Math.ceil(R.h * k), B = R.seaHB || (R.seaHB = document.createElement('canvas'));
    if (B.width !== w || B.height !== h) { B.width = w; B.height = h; }
    const b = B.getContext('2d'); b.setTransform(1, 0, 0, 1, 0, 0); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over'; b.fillStyle = pic ? '#000' : base; b.fillRect(0, 0, w, h);
    b.globalCompositeOperation = 'lighter';
    if (pic) { b.globalAlpha = base.k; b.drawImage(base.c, 0, 0, base.w, base.h, 0, 0, w, h); b.globalAlpha = 1; }
    suitShine(b, L, true, z, k, 0, 0); siltDraw(b, ox, oy, z, v0, v1, k, 0, 0);
    ctx.drawImage(B, 0, 0, w, h, 0, 0, w / k, h / k);
  } else {
    if (pic) { ctx.globalAlpha = base.k; ctx.drawImage(base.c, 0, 0, base.w, base.h, 0, 0, base.w / base.q, base.h / base.q); ctx.globalAlpha = 1; } else { ctx.fillStyle = base; ctx.fillRect(0, 0, R.w, R.h); }
    suitShine(ctx, L, true, z, T.a, T.e, T.f); siltDraw(ctx, ox, oy, z, v0, v1, T.a, T.e, T.f);
  }
  ctx.restore();
}

/** The same lamps on the floor of a flooded dome, which is painted over the ground (after drawSeaFloor). Gathered in a small picture first, where several on one spot come to no more than SUIT.most: the floor shows through however many shine on it. */
function seaFloorLamps(ctx, ox, oy, z) {
  const W = suitState(), D = S.buildings.filter((b) => b.gl && !b.gl.up && !b.dead);
  if (!TOD.active || !D.length || !W.lamps || !W.lamps.length || z < 8) return;
  for (const b of D) {
    const cx = ox + (b.x + 0.5) * z, cy = oy + (b.y + 0.5) * z, r = seaRing(b).r * z, near = W.lamps.filter((l) => Math.hypot(l[0] - cx, l[1] - cy) < r + 3 * z);
    if (!near.length || cx < -r || cx > R.w + r || cy < -r || cy > R.h + r) continue;
    const k = 0.5, n = Math.ceil(2 * r * k), B = R.seaLB || (R.seaLB = document.createElement('canvas')), g = B.getContext('2d'), dx = -(cx - r) * k, dy = -(cy - r) * k;
    if (B.width < n) B.width = B.height = n;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3; suitShine(g, near, false, z, k, dx, dy); g.globalAlpha = 1; suitShine(g, near, true, z, k, dx, dy);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'darken'; g.fillStyle = SUIT.most; g.fillRect(0, 0, n, n);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(B, 0, 0, n, n, cx - r, cy - r, n / k, n / k);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ shots, fire and blasts under water */

/** Loose bubbles from (x, y) in tiles: n of them, thrown `far` tiles along `a` give or take `wide` radians (all round without `a`), up to `r` tiles big, for about `life` s. */
function bubAdd(x, y, n, far, a, wide, r, life) {
  const L = suitState().bub;
  for (let q = 0; q < n; q++) {
    if (L.length >= SUIT.bubbles) L.shift();
    const b = a === undefined ? Math.random() * 6.3 : a + (Math.random() - 0.5) * 2 * wide, d = far * (0.25 + 0.75 * Math.random());
    L.push({ x, y, dx: Math.cos(b) * d, dy: Math.sin(b) * d, r: r * (0.35 + 0.65 * Math.random() ** 2), t: S.time, life: life * (0.6 + 0.7 * Math.random()), w: Math.random() * 6.3 });
  }
}
/** A truck's exhaust at (x, y) tiles under water: bubbles. False under a dome's whole glass: smoke, as anywhere. */
function suitExhaust(x, y, heavy) {
  if (suitDry(x, y) > 0.5) return false;
  bubAdd(x, y, heavy ? 4 : 2, 0.12, undefined, 0, heavy ? 0.04 : 0.03, 1.1);
  return true;
}
/** The loose bubbles: flung out, slowing at once in the water, wobbling up and away. (drawEffects, over the robots) */
function suitLoose(ctx, ox, oy, z) {
  const W = suitState(), L = W.bub, now = S.time, b = subBubble();
  W.ox = ox; W.oy = oy; W.hot.clear(); W.jets.clear();
  for (const f of S.fx) if (f.type === 'flame') { const q = seaJet(f); W.jets.set(q, { f, on: W.jets.has(q) }); } // (a Torch lets go flame after flame: only its newest is drawn)
  let n = 0;
  ctx.save();
  for (const p of L) {
    const g = (now - p.t) / p.life;
    if (!(g < 1) || g < 0) continue;
    L[n++] = p;
    const k = 1 - (1 - Math.min(1, g * 1.6)) ** 3, x = ox + (p.x + p.dx * k + Math.sin(now * 5 + p.w) * 0.02 * g) * z, y = oy + (p.y + p.dy * k - g * g * 0.55 * p.life) * z, r = Math.max(0.6, p.r * (0.7 + 0.5 * g) * z);
    if (z < 9 || x < -9 || x > R.w + 9 || y < -9 || y > R.h + 9) continue;
    ctx.globalAlpha = Math.min(1, (1 - g) * 2.2) * 0.85;
    ctx.drawImage(b, x - r, y - r, r * 2, r * 2);
  }
  L.length = n;
  ctx.restore();
}

/** The light shots and blasts throw: where many fall on one spot each more adds less, so a big fight stays a fight and doesn't wash
 * out white. (W.hot: what has been lit this frame, by the tile; suitLoose clears it.) */
function seaShare(x, y, z, r, a) {
  const W = suitState(), key = Math.floor((x - W.ox) / z) * 1024 + Math.floor((y - W.oy) / z), had = W.hot.get(key) || 0;
  W.hot.set(key, had + a * Math.min(1.6, r / (z * 0.5)));
  return a / (1 + had * had + had * 0.4);
}
function seaGlow(ctx, x, y, r, col, a) { if (a > 0) fxGlow(ctx, x, y, r, col, seaShare(x, y, R.cam.z, r, a)); }
/** The same on the ground, in the sea bed's own light (js/ocean-bed-ui.js): it brings the silt out, and leaves what stands on it as it is. */
function suitPool(ctx, x, y, r, col, a) {
  const W = suitState(), z = R.cam.z;
  if (a > 0 && gfxStep() !== 'saver') seaFlare((x - W.ox) / z, (y - W.oy) / z, r / z, W.cols[col] || (W.cols[col] = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16) / 255)), Math.min(1, a));
}

/** Effect f (S.fx) at (x, y) on screen, z px a tile, k of its life gone, as it looks under water. False: as anywhere else (under a dome's whole glass and in a dry cave there's air), or as seaFx has it (js/ocean-fx-ui.js). */
function suitFx(ctx, f, x, y, ox, oy, z, k) {
  if (seaDryAt(f.x, f.y) || !inMap(Math.floor(f.x), Math.floor(f.y))) return false;
  const W = suitState(), first = !W.seen.has(f), a = f.a || 0;
  if (first) W.seen.add(f);
  switch (f.type) {
    case 'muzzle': { // the flash is drowned at once, and a gulp of gas breaks up ahead of the barrel
      const big = !!f.big, col = f.pulse ? f.color : '#ffdca0';
      if (first) bubAdd(f.x, f.y, big ? 9 : 5, big ? 0.6 : 0.36, a, 0.35, big ? 0.05 : 0.035, 0.7);
      seaGlow(ctx, x, y, z * (big ? 0.42 : 0.24) * (1 - 0.4 * k), col, 0.95 * (1 - k)); seaGlow(ctx, x + Math.cos(a) * z * 0.12, y + Math.sin(a) * z * 0.12, z * (big ? 0.2 : 0.12), '#ffffff', 1 - k);
      suitPool(ctx, x, y, z * (big ? 1 : 0.6), '#bfeee6', 0.5 * (1 - k));
      return true;
    }
    case 'tracer': { // a round in its own thread of bubbles
      const x2 = ox + f.x2 * z, y2 = oy + f.y2 * z, p = Math.min(1, k), hx = x + (x2 - x) * p, hy = y + (y2 - y) * p, d = Math.hypot(x2 - x, y2 - y) || 1, q = Math.max(0, p - 0.55 * z / d), tx = x + (x2 - x) * q, ty = y + (y2 - y) * q;
      if (first && !f.rico) for (let n = 1; n < 5; n++) bubAdd(f.x + (f.x2 - f.x) * n / 5, f.y + (f.y2 - f.y) * n / 5, 1, 0.05, undefined, 0, 0.02, 0.8);
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(206,240,246,${0.3 * (1 - k)})`; ctx.lineWidth = Math.max(1, z * 0.035); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(tx, ty, hx, hy); g.addColorStop(0, fxMix(f.color || '#ffd27a', '#ffffff', 0, 0)); g.addColorStop(1, fxMix(f.color || '#ffd27a', '#ffffff', 0.35, 0.95));
      ctx.strokeStyle = g; ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.restore();
      seaGlow(ctx, hx, hy, z * 0.1, f.color || '#ffd27a', 0.8);
      return true;
    }
    case 'spark':
      if (f.hit && first) bubAdd(f.x, f.y, 3, 0.2, undefined, 0, 0.03, 0.8);
      if (!f.hit) return false;
      seaGlow(ctx, x, y, z * 0.2 * (1 - k * 0.6), '#fff0cf', 0.9 * (1 - k));
      return true;
    case 'dust': if (first) { siltAdd(f.x, f.y, 0.7, 0.55); bubAdd(f.x, f.y, 1, 0.1, undefined, 0, 0.025, 0.8); } return true;
    case 'dustcloud': if (first) { const r = f.r || 1; for (let n = 0; n < 7; n++) siltAdd(f.x + (Math.random() - 0.5) * r * 1.3, f.y + (Math.random() - 0.5) * r, 0.5, 1 + r * 0.7); bubAdd(f.x, f.y, 10, r * 0.7, undefined, 0, 0.05, 1.8); } return true;
    case 'puff': if (first) bubAdd(f.x, f.y, 3, 0.12, undefined, 0, 0.035, 0.9); return true;
    case 'heat': return true;
    case 'boom': case 'fuelblast': suitBlast(ctx, f, x, y, z, k, (f.r || 0.6) * (f.type === 'boom' ? 1 : 0.9), first); return true;
    case 'flash': seaGlow(ctx, x, y, (f.r || 1) * z, '#d8fbff', 1 - k); suitPool(ctx, x, y, (f.r || 1) * z * 2.6, '#9fe8e2', 1 - k); return true;
    case 'flame': suitJet(ctx, f, x, y, z, k, first); return true;
    case 'chain': { // the water carries it: threads of light in a pale halo, the sea boiling along them
      const P = f.pts || [];
      if (first) for (let n = 0; n < P.length; n++) { bubAdd(P[n][0], P[n][1], 5, 0.26, undefined, 0, 0.035, 0.9); if (n) for (let q = 1; q < 4; q++) bubAdd(P[n - 1][0] + (P[n][0] - P[n - 1][0]) * q / 4, P[n - 1][1] + (P[n][1] - P[n - 1][1]) * q / 4, 1, 0.12, undefined, 0, 0.025, 0.9); }
      seaArc(ctx, f, P, ox, oy, z, k);
      return true;
    }
    case 'railshot': { // the slug tears a pipe of bubbles open behind it
      const x2 = ox + f.x2 * z, y2 = oy + f.y2 * z, n = Math.min(46, Math.ceil(Math.hypot(f.x2 - f.x, f.y2 - f.y) * 7)), h = Math.atan2(f.y2 - f.y, f.x2 - f.x);
      if (first) { for (let q = 0; q < n; q++) { const t = (q + Math.random()) / n; bubAdd(f.x + (f.x2 - f.x) * t, f.y + (f.y2 - f.y) * t, 1, 0.12, undefined, 0, 0.034, 1.3); } bubAdd(f.x, f.y, 8, 0.45, h, 0.5, 0.05, 0.9); }
      const len = Math.hypot(x2 - x, y2 - y), col = PLAYER_COLORS[f.owner] || '#8fd8ff', go = Math.min(1, k * 1.8) * 0.85, hot = (1 - k) ** 1.6;
      ctx.save(); ctx.translate(x, y); ctx.rotate(h);
      const bar = (c, w, al, from) => { ctx.globalAlpha = al; ctx.drawImage(suitBar(c), from, -w / 2, Math.max(1, len - from), w); };
      bar('#c6eef6', z * (0.16 + 0.26 * k), 0.5 * (1 - k), 0); // (the torn water, closing slowly)
      ctx.globalCompositeOperation = 'lighter';
      bar(col, z * 0.42, 0.75 * hot, len * go); bar('#ffffff', z * 0.1, hot, len * go);
      ctx.globalAlpha = 0.35 * (1 - k); ctx.strokeStyle = '#d8f4fa'; ctx.lineWidth = Math.max(1, z * 0.018);
      ctx.beginPath(); ctx.ellipse(z * 0.1 * k, 0, z * (0.05 + k * 0.2), z * (0.1 + k * 0.38), 0, 0, Math.PI * 2); ctx.stroke(); // (the push of it, a ring out of the muzzle)
      ctx.restore();
      seaGlow(ctx, x, y, z * 0.42, col, hot);
      for (let q = 0.2; q <= 1; q += 0.2) suitPool(ctx, x + (x2 - x) * q, y + (y2 - y) * q, z * 0.5, col, 0.5 * hot);
      return true;
    }
    case 'shieldhit': return seaShare(x, y, z, z * 0.5, 1) < 0.5; // (as anywhere, but no more than a few at once on one spot)
    case 'railhit': if (first) { bubAdd(f.x, f.y, 8, 0.4, a, 1.2, 0.045, 1); siltAdd(f.x, f.y, 0.7, 0.8); } seaGlow(ctx, x, y, z * 0.36 * (1 - k * 0.5), '#eafcff', 1 - k); return true;
    case 'dash': // (its jets kick the floor up)
      if (first) { for (let n = 0; n < 3; n++) siltAdd(f.x - Math.cos(a) * 0.15 * n, f.y - Math.sin(a) * 0.15 * n, 1, 1.1); bubAdd(f.x, f.y, 9, 0.5, a + Math.PI, 0.35, 0.035, 0.9); }
      return true;
  }
  return false;
}
/** A blast under water, r tiles: a white-hot heart gone at once, the ball of gas it opens and the sea shutting it again, and a ring of silt thrown off the floor. */
function suitBlast(ctx, f, x, y, z, k, r, first) {
  const R1 = r * z;
  if (first) {
    bubAdd(f.x, f.y, Math.min(34, Math.round(10 + r * 16)), r * 1.25, undefined, 0, 0.05 + 0.03 * r, 1.5 + r * 0.5);
    for (let n = 0, m = Math.round(5 + 4 * r); n < m; n++) { const a = n / m * 6.3, d = r * 0.6; siltAdd(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * 0.8, 0.6, 1 + r * 0.8); }
    seaInk(f.x, f.y, r, f.type === 'fuelblast');
  }
  suitPool(ctx, x, y, R1 * 3.2, k < 0.18 ? '#ffd8a4' : '#a8ece0', 0.95 * (1 - k) ** 2);
  const b = seaImg('sea-burst'); // (its froth: renderer/post/ocean/sea_burst.py, sixteen frames; half of them the other way round, so two side by side aren't the same)
  if (b) {
    ctx.save(); ctx.translate(x, y); if (((f.seed || 0) + Math.floor(f.x * 7)) & 1) ctx.scale(-1, 1);
    drawSheetFrame(ctx, SUIT.burst || (SUIT.burst = { img: b, frames: 16, cols: 4, slice: true }), Math.min(15, Math.floor((0.04 + 0.96 * k) * 16)), 0, -R1 * 0.1, R1 * 3.3, 0, 0); ctx.restore();
  }
  if (k < 0.3) { seaGlow(ctx, x, y, R1 * (0.8 + k), '#ff9c4a', (1 - k / 0.3) * 0.7); seaGlow(ctx, x, y, R1 * 0.4, '#fff4da', 1 - k / 0.3); }
  if (k < 0.5) { // the push of it through the water: a soft swell, gone at once
    const w = R1 * (0.7 + 1.9 * Math.sqrt(k / 0.5)), q = ctx.createRadialGradient(x, y, w * 0.35, x, y, w);
    q.addColorStop(0, 'rgba(150,220,226,0)'); q.addColorStop(0.62, `rgba(160,226,232,${0.13 * (1 - k / 0.5) ** 1.5})`); q.addColorStop(1, 'rgba(150,220,226,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = q; ctx.beginPath(); ctx.arc(x, y, w, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}
/** A soft bar of light, bright down its middle and fading at its ends: one a colour. */
function suitBar(col) {
  return subTex('bar' + col, 128, 32, (g, n, m) => {
    const im = g.createImageData(n, m), d = im.data, c = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const y = (j + 0.5 - m / 2) / (m / 2), e = Math.min(1, (i + 0.5) / 5, (n - i - 0.5) / 14), o = (j * n + i) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255 * Math.max(0, Math.exp(-y * y * 5) - 0.007) * e;
    }
    g.putImageData(im, 0, 0);
  });
}

/** An Arc Caster's bolt under water: no one clean stroke but a bundle of threads that wander apart and meet again, re-formed every
 * few frames (as drawChainFx), feathering out into the sea, in a soft light of their own. */
function seaArc(ctx, f, P, ox, oy, z, k) {
  if (P.length < 2) return;
  const sd = (f.seed || 0) + Math.floor(f.t * 30) * 13, a = Math.max(0, 1 - k * k), at = (p) => [ox + p[0] * z, oy + p[1] * z];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let s = 1; s < P.length; s++) {
    const [x1, y1] = at(P[s - 1]), [x2, y2] = at(P[s]), len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(5, Math.round(len / (z * 0.13))), h = Math.atan2(y2 - y1, x2 - x1);
    const bolt = (j, w) => fxBolt(x1, y1, x2, y2, n, Math.min(z * w, len * 0.2), sd + s * 101 + j * 37), main = bolt(0, 0.15);
    for (let q = 0; q <= n; q += 2) seaGlow(ctx, main[q][0], main[q][1], z * 0.34, '#3f9fdc', 0.34 * a);
    ctx.strokeStyle = '#6fc4f4'; ctx.lineWidth = Math.max(1, z * 0.016);
    for (let j = 1; j < 4; j++) { ctx.globalAlpha = (0.75 - 0.15 * j) * a; fxStroke(ctx, bolt(j, 0.1 + 0.07 * j)); }
    for (let b = 0; b < 5; b++) { // (the feathers)
      const [bx, by] = main[1 + Math.floor(hash2(sd, s, 30 + b) * (n - 1))], g = h + (hash2(sd, s, 40 + b) - 0.5) * 2.6, l = z * (0.12 + hash2(sd, s, 50 + b) * 0.3);
      ctx.globalAlpha = 0.6 * a; fxStroke(ctx, fxBolt(bx, by, bx + Math.cos(g) * l, by + Math.sin(g) * l, 4, z * 0.05, sd + s * 7 + b));
    }
    ctx.strokeStyle = '#8fd8ff'; ctx.globalAlpha = 0.6 * a; ctx.lineWidth = Math.max(1.6, z * 0.05); fxStroke(ctx, main);
    ctx.strokeStyle = '#f4fcff'; ctx.globalAlpha = a; ctx.lineWidth = Math.max(1, z * 0.022); fxStroke(ctx, main);
    seaGlow(ctx, x2, y2, z * 0.34, '#8fd8ff', 0.9 * a); suitPool(ctx, x2, y2 + z * 0.05, z * 0.8, '#6cc4ff', 0.6 * a);
  }
  ctx.restore();
  const [x, y] = at(P[0]);
  seaGlow(ctx, x, y, z * 0.34, '#bff0ff', 0.8 * a); suitPool(ctx, x, y + z * 0.05, z * 0.9, '#6cc4ff', 0.6 * a);
}

/** A Torch's flame under water: a cutting torch's, a tight bright jet, blue-white and then amber at its tip, boiling the water round it. */
function seaJet(f) { return `${f.owner},${Math.round(f.x * 4)},${Math.round(f.y * 4)}`; }
function suitJet(ctx, f, x, y, z, k, first) {
  const J = suitState().jets.get(seaJet(f));
  const a = f.a || 0, c = Math.cos(a), s = Math.sin(a), L = ((f.len || 1.6) + 0.13) * z, fade = k > 0.55 ? (1 - k) / 0.45 : 1, T = S.time, p = J && J.on ? 1 : Math.min(1, k * 4), sd = (f.seed || 0) * 7 + 3, len = L * p * (0.94 + 0.06 * Math.sin(T * 47 + sd));
  if (first) { const t = f.len || 1.6; for (let q = 0; q < 7; q++) { const d = t * (0.25 + 0.75 * Math.random()); bubAdd(f.x + c * d, f.y + s * d, 1, 0.22, a + (Math.random() < 0.5 ? 1.2 : -1.2), 0.6, 0.042, 0.9); } bubAdd(f.x + c * t, f.y + s * t, 3, 0.25, a, 1.2, 0.05, 1); }
  if (J && J.f !== f) return;
  x -= c * 0.13 * z; y -= s * 0.13 * z; // (from the suit's own nozzle)
  suitPool(ctx, x + c * L * 0.5, y + s * L * 0.5, L * 0.9, '#8fe6ff', 0.5 * fade); suitPool(ctx, x + c * len, y + s * len, L * 0.5, '#ffab5a', 0.6 * fade);
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const pic = seaImg('sea-jet'); // (renderer/post/ocean/sea_jet.py: eight frames of it, the nozzle at the left edge; drawn out here until it's loaded)
  if (pic) { const w = len * 1.16, h = w * 80 / 256, fr = Math.floor(T * 26 + sd) & 7; ctx.globalAlpha = fade; ctx.drawImage(pic, 0, fr * 80, 256, 80, 0, -h / 2, w, h); }
  const jet = (w, l, stops, al) => { // (thin at the nozzle, fullest a third of the way, drawn out to a point)
    const g = ctx.createLinearGradient(0, 0, l, 0); for (const [t, q] of stops) g.addColorStop(t, q);
    ctx.globalAlpha = al * fade; ctx.fillStyle = g; const v = Math.sin(T * 61 + sd) * w * 0.25;
    ctx.beginPath(); ctx.moveTo(0, -w * 0.35); ctx.quadraticCurveTo(l * 0.3, -w * 1.1 + v, l, v * 0.6); ctx.quadraticCurveTo(l * 0.3, w * 1.1 + v, 0, w * 0.35); ctx.closePath(); ctx.fill();
  };
  if (!pic) jet(z * 0.17, len * 1.02, [[0, 'rgba(190,236,246,0.5)'], [0.6, 'rgba(170,226,238,0.3)'], [1, 'rgba(170,226,238,0)']], 0.7); // the water boiling off it
  ctx.globalCompositeOperation = 'lighter';
  if (!pic) jet(z * 0.1, len, [[0, 'rgba(80,190,255,0.9)'], [0.5, 'rgba(120,200,255,0.7)'], [0.8, 'rgba(255,160,70,0.8)'], [1, 'rgba(255,90,20,0)']], 1);
  if (!pic) jet(z * 0.05, len * 0.86, [[0, 'rgba(255,255,255,1)'], [0.7, 'rgba(226,250,255,0.9)'], [1, 'rgba(255,214,150,0)']], 1);
  for (let q = 0; q < 6; q++) { // sparks of what it cuts, flung back off the tip and out in an instant
    const h = hash2(sd, q, 7331), g = (k * 1.7 + h) % 1, e = (hash2(sd, q, 7332) - 0.5) * 2.4, d = z * 0.34 * g, r = Math.max(1, z * 0.02 * (1 - g));
    ctx.globalAlpha = (1 - g) * fade; ctx.fillStyle = q % 2 ? '#ffc27a' : '#fff0d0'; ctx.beginPath(); ctx.arc(len + Math.cos(Math.PI + e) * d, Math.sin(Math.PI + e) * d, r * 0.8, 0, 7); ctx.fill();
  }
  ctx.restore();
  seaGlow(ctx, x, y, z * 0.14, '#a8e4ff', 0.7 * fade); seaGlow(ctx, x + c * len * 0.72, y + s * len * 0.72, z * 0.34, '#ff9a4a', 0.5 * fade * p);
}

/** A burn or scorch mark (drawDecals) as the sea leaves it: its picture steeped in the deep's own colour, with no ember glowing in it. */
function seaDecal(art) {
  if (!art || !art.img || !art.img.width) return art;
  if (art.sea) return art.sea;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = art.img.width; c.height = art.img.height;
  g.drawImage(art.img, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(84,150,164)'; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(art.img, 0, 0);
  return (art.sea = Object.assign({}, art, { img: c }));
}

/* ------------------------------------------------------------------ what's left lying on the floor, and what comes down to it */

/** The scrap of robots that fell on the Gray Sound: broken Dry Suits half in the silt (pictures: sea-wreck-<kind>-<n>@<0|1>, renderer/b/dry_wreck.js), laid
 * out as scrapArt lays the land's. It's drawn twice: into the ground before that's graded (over false), so the headlamps light it as they do the silt round
 * it; and over it as it looks in the dark, as far as no lamp shines on it (under whole glass: once, by the dome's lamps). A stripped frame is the land's, half sunk. */
const SEA_SCRAP = { n: { bits: 2, hull: 2, wreck: 2, rubble: 2 }, tiles: { bits: 0.95, hull: 1, wreck: 1.12, rubble: 1.4 }, most: 5, dark: 0.8, wide: 2.6, px: 232, keep: 64 };
function seaScrap(ctx, ox, oy, z, over) {
  if (!S.scrap || !S.scrap.length || z < 6) return;
  const F = SEA_SCRAP, x0 = -ox / z - 1.5, y0 = -oy / z - 1.5, x1 = (R.w - ox) / z + 1.5, y1 = (R.h - oy) / z + 1.5, w = z * F.wide;
  const lit = (x, y) => { // how far a headlamp lights (x, y): 0..1
    let m = 0; const X = ox + x * z, Y = oy + y * z, far = 3.2 * z;
    for (const [lx, ly, a, k] of suitState().lamps || []) {
      const dx = X - lx, dy = Y - ly;
      if (Math.abs(dx) > far || Math.abs(dy) > far) continue;
      const d = Math.hypot(dx, dy) / z, an = Math.acos(clamp((dx * Math.cos(a) + dy * Math.sin(a)) / (d * z + 0.01), -1, 1));
      if (d < 3.2) m = Math.max(m, k * Math.min(1, (3.2 - d) / 1.6) * clamp((0.75 - an) / 0.35, 0, 1));
    }
    return m;
  };
  for (const s of S.scrap) {
    if (s.w || s.cb || s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue; // (an aircraft's wreck, a cut cable: as anywhere)
    const t = tIdx(Math.floor(s.x), Math.floor(s.y));
    if (S.terrain[t] !== T_GROUND || S.road[t] || S.bAt[t] || (S.rail && S.rail[t])) continue;
    const dry = suitDry(s.x, s.y) > 0.5;
    if (!over && dry) continue; // (the dome's floor lies over it)
    const own = over && !dry ? F.dark * (1 - lit(s.x, s.y)) : 1;
    if (own < 0.03) continue;
    const pile = seaPile(s), ga = ctx.globalAlpha, rock = seaRoofAt(t);
    if (rock) { ctx.save(); seaUnderRock(ctx, rock, ox, oy, z); } // (by a cave's mouth: under its rock)
    ctx.globalAlpha = ga * own; drawArtRaw(ctx, over && !dry ? pile.dark : pile.lit, ox + s.x * z, oy + s.y * z, w, 0); ctx.globalAlpha = ga;
    if (rock) ctx.restore();
  }
}
/** Scrap pile s as two pictures, made when first seen and again when it's cut down: as it is in full light (with the shade it lies in), and as it is in the dark. */
function seaPile(s) {
  const W = suitState(), M = W.piles || (W.piles = new Map()), A = SCRAP_ART, F = SEA_SCRAP, h = (k) => hash2(s.id % 4096, k, 811);
  const cut = s.cut && s.n < 1, n = cut ? 1 : Math.min(F.most, s.c || 1), whole = cut ? 0 : s.cut ? clamp(Math.ceil((n * s.n) / Math.max(s.n, (s.c || 1) * A.worth[s.k])), 1, n) : n, spread = 0.16 + 0.06 * n, team = Math.max(0, artTeam(s.o)) & 1;
  const key = `${n},${whole},${s.k},${s.x},${s.y},${team}`, old = M.get(s.id);
  if (old && old.key === key && !(old.wait && R.time > old.wait)) { old.seen = R.time; return old; }
  const first = old ? old.first : R.time, make = () => { const c = document.createElement('canvas'); c.width = c.height = F.px; const g = c.getContext('2d'), k = F.px / F.wide; g.setTransform(k, 0, 0, k, F.px / 2, F.px / 2); return [c, g]; };
  const [cl, L] = make(), [cd, D] = make(), r = spread + 0.42, sh = L.createRadialGradient(0, 0.05, r * 0.35, 0, 0.05, r); let miss = false;
  sh.addColorStop(0, 'rgba(6,12,16,0.6)'); sh.addColorStop(1, 'rgba(6,12,16,0)'); L.fillStyle = sh; L.fillRect(-1.3, -1.3, 2.6, 2.6);
  for (let k = n - 1; k >= 0; k--) { // (the biggest, its middle, on top)
    const kind = k === 0 ? s.k : Math.min(s.k === 3 ? 1 : s.k, Math.floor(h(k) * 3)), an = (k + h(k + 10) * 0.6) / Math.max(1, n - 1) * Math.PI * 2, d = k === 0 ? 0 : spread * (0.8 + 0.4 * h(k + 20));
    const part = k < whole ? A.kind[kind] || 'bits' : 'cut', m = F.n[part] || A.n[part], q = 1 + Math.min(m - 1, Math.floor(h(k + 30) * m)), img = F.n[part] && seaImg(`sea-wreck-${part}-${q}@${team}`), land = ART[`scrap-${part}-${Math.min(q, A.n[part])}`], w = (img ? F.tiles : A.tiles)[part];
    if (!img && F.n[part]) { miss = true; if (R.time - first < 3) continue; } // (on its way: nothing for that moment, not a land robot's wreck)
    if (!img && !land) continue;
    for (const g of [L, D]) {
      g.save(); g.translate(Math.cos(an) * d, Math.sin(an) * d * 0.8);
      g.rotate(((s.a || 0) / 64) * Math.PI * 2 + h(k + 50) * 2.4);
      const pic = img ? (g === L ? seaLift(img) : img) : (g === L ? land : seaDecal(land)).img, v = part === 'cut' ? 0.84 * w : w;
      g.drawImage(part === 'cut' ? seaSunk(pic, h(k + 60)) : pic, -v / 2, -v / 2, v, v); g.restore();
    }
  }
  const e = { key, first, seen: R.time, wait: miss ? R.time + (R.time - first < 3 ? 0.3 : 10) : 0, lit: { img: cl, scale: 1, anchor: 'center' }, dark: { img: cd, scale: 1, anchor: 'center' } }; // (a picture not in yet: made again soon, and once it seems lost only now and then)
  M.set(s.id, e);
  if (M.size > F.keep) for (const [id, o] of M) if (R.time - o.seen > 2 || R.time < o.seen) M.delete(id); // (out of sight for a while: forgotten)
  return e;
}
/** A stripped frame's picture, one end and a side of it gone under the silt (`h` 0..1: how it lies). */
function seaSunk(img, h) {
  const w = img.naturalWidth || img.width, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = w;
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'destination-out'; g.translate(w / 2, w / 2); g.rotate((h < 0.5 ? 0 : Math.PI) + (h * 2 % 1 - 0.5) * 1.5);
  const q = g.createLinearGradient(-w * 0.14, 0, w * 0.2, 0); q.addColorStop(0, 'rgba(0,0,0,0.2)'); q.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = q; g.fillRect(-w, -w, 2 * w, 2 * w);
  return c;
}
/** A wreck's picture as bright as it is in full light (it's rendered in the deep's): made once. */
function seaLift(img) {
  if (img.lift) return img.lift;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = img.width;
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'lighter'; g.drawImage(img, 0, 0); g.globalAlpha = 0.6; g.drawImage(img, 0, 0); g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0);
  return (img.lift = c);
}

/** The Carrier's pod (CARRIER_DROP) coming down through the water, `q` of its fall left (1..0), or down (q < 0), its spot at (x, y) on screen: pictures sea-pod-fall and
 * sea-pod-down (renderer/b/sea_pod.js), sinking out of the dark under its lift bags, a column of bubbles over it, its lamps on the silt; then a cloud of
 * silt, and it stands there, its beacon blinking. False: the pictures aren't in. */
function seaPod(ctx, p, x, y, z, q) {
  const fall = seaImg('sea-pod-fall'), down = seaImg('sea-pod-down'), on = (window.SEA_ART || {})['sea-pod-down'], T = R.time || 0, w = z * 2.3, W = suitState(), amber = CARRIER_DROP.color;
  if (!fall || !down) return false;
  const put = (img, m, a, X, Y, k) => { ctx.globalAlpha = a; ctx.drawImage(img, X - m[0] * w * k, Y - m[1] * w * k, w * k, w * k); ctx.globalAlpha = 1; };
  const spill = (r, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(176,240,226,${a})`); g.addColorStop(0.45, `rgba(110,206,196,${a * 0.42})`); g.addColorStop(1, 'rgba(90,190,190,0)'); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
  const shade = (r, a) => { ctx.fillStyle = `rgba(0,8,12,${a})`; ctx.beginPath(); ctx.ellipse(x + z * 0.06, y + z * 0.03, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); };
  ctx.save();
  if (q >= 0) {
    const e = q * q * 0.35 + q * 0.65, X = x + Math.sin(T * 1.7 + p.n) * z * 0.22 * q - z * 1.2 * e, Y = y - z * 6.5 * e, k = 1 + 0.35 * e, a = clamp((1 - q) * 4, 0, 1);
    spill(z * (0.6 + 1.5 * (1 - q)), 0.42 * (1 - q)); shade(z * (0.7 - 0.25 * (1 - q)), 0.36 * (1 - q));
    ctx.globalAlpha = a; seaFizz(ctx, X, Y - z * 1.5, z, 34, 0.5, 3.2, 911 + p.n); seaFizz(ctx, X, Y - z * 0.3, z, 16, 0.75, 2.2, 947 + p.n); // (the bubbles stream up past it)
    put(fall, window.SEA_ART['sea-pod-fall'].foot, a, X, Y, k);
    for (const s of [-1, 1]) fxGlow(ctx, X + s * z * 0.27 * k, Y - z * 0.62 * k, z * 0.34, '#d6fff2', 0.5 * a);
    if (q < 0.05 && W.pod !== p.n + ',' + p.at) { W.pod = p.n + ',' + p.at; for (let n = 0; n < 16; n++) { const b = n / 16 * Math.PI * 2; siltAdd(p.x + 0.5 + Math.cos(b) * 0.55, p.y + 0.5 + Math.sin(b) * 0.4, 1, 2); } bubAdd(p.x + 0.5, p.y + 0.5, 26, 1.1, undefined, 0, 0.07, 2); }
  } else {
    const age = S.time - p.at, blink = T % 1.4 < 0.2, foot = on.foot, bx = x + (on.beacon[0] - foot[0]) * w, by = y + (on.beacon[1] - foot[1]) * w, f = (T * 0.5) % 1;
    spill(z * 1.75, 0.36); shade(z * 0.66, 0.42);
    put(down, foot, 1, x, y, 1);
    if (age < 3 && age >= 0) { const g = age / 3; put(fall, [window.SEA_ART['sea-pod-fall'].foot[0], window.SEA_ART['sea-pod-fall'].foot[1]], Math.max(0, 1 - age * 4), x, y, 1); ctx.globalAlpha = 1 - g; seaFizz(ctx, x, y - z * 0.6, z, 30, 0.7, 2.2, 931 + p.n); ctx.globalAlpha = 1; }
    else seaFizz(ctx, x + z * 0.3, y - z * 0.9, z, 4, 0.08, 0.9, 933 + p.n, 0.8);
    for (const s of [-1, 1]) fxGlow(ctx, x + s * z * 0.27, y - z * 0.62, z * 0.3, '#d6fff2', 0.4);
    fxGlow(ctx, bx, by, z * (blink ? 0.6 : 0.22), amber, blink ? 0.95 : 0.4);
    ctx.globalAlpha = 0.6 * (1 - f); ctx.strokeStyle = amber; ctx.lineWidth = Math.max(1, z * 0.035); ctx.beginPath(); ctx.ellipse(x, y, z * (0.75 + f * 0.9), z * (0.75 + f * 0.9) * 0.8, 0, 0, Math.PI * 2); ctx.stroke(); // (a soft ring, so it's found from far out)
  }
  ctx.restore();
  return true;
}
/** The floor's own things, over the graded ground and the domes' floors, under the robots: scrap, and the Carrier's pod (its marker while it's on its way). */
function seaLitter(ctx, ox, oy, z) {
  seaScrap(ctx, ox, oy, z, true);
  if (S.cd && S.cd.pod) pevPod(ctx, ox, oy, z, S.cd.pod, false, true);
}

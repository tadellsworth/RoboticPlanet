'use strict';
/* global R, S, ART, TP, T_CHASM, T_GROUND, T_ROCK, RES, LESS_MOTION, PLAYER_COLORS, TOD, SPACE_LOOK, artMip, bdef, clamp, drawArtRaw, gfxStep, gvArb, gvLamps, gvReady, gvTorn, fertDrawn, hash2, inMap, landCanvas, landDeck, landScaled, natStill, orbBridgeAt, orbTile, orbVoidAt, railArtKey, railPiece, roadArt, roadTint, tIdx, terrAt, todNow, todGradeGround, vfStationAt, weatherOn */
/*
 * The space maps' look (ART_GUIDE.md, "Space: the shared look"): worn plates that never repeat, a coaming round every deck, the
 * hull below it, rubble under what lies on the plates, the broken underside of every asteroid, one light over it
 * all (Corvane's by day, lamps by night), dust and ice in the sun. Pictures: renderer/terrain/space_*.py. Looks only: nothing here touches the game.
 */
const SPACE_NEW = {
  deck: true, rim: true, hull: true, light: true, dust: true, rock: true, keel: true, tops: true, // (each can be turned off to see what it does)
  // The ground's light: [red, green, blue] for each time of day, how far its broad patches go either way, what is thrown back.
  amb: { morning: [0.68, 0.57, 0.54], day: [0.62, 0.635, 0.67], evening: [0.64, 0.46, 0.38], night: [0.145, 0.20, 0.31] },
  high: { morning: [0.65, 0.60, 0.59], evening: [0.57, 0.485, 0.455] }, // (the same out among the Ring's rocks, where no air reddens the low sun: The Ring, The Graveyard, The Void Fleet)
  lamps: { morning: 0.75, day: 0.6, evening: 1.1, night: 1.35 }, scatter: 0.06, cell: 11, own: { morning: 0.55, day: 1, evening: 0.4, night: 0.24 },
  // What hangs below the plates and rocks: the same light, by the same two rules (or a rust-red hull would hang under a grey deck).
  hullLow: { morning: [0.92, 0.75, 0.67], day: [1, 1, 1], evening: [0.74, 0.58, 0.50], night: [0.20, 0.25, 0.38] },
  hullHigh: { morning: [0.88, 0.80, 0.77], day: [1, 1, 1], evening: [0.72, 0.60, 0.56], night: [0.20, 0.25, 0.38] },
  get hullLit() { return R.orbital ? this.hullLow : this.hullHigh; },
  crowd: 0.3, road: [150, 158, 172], track: 0.4, // (how much less each building throws for every one close beside it; what a road takes of the light in the dark; how much of its own colors a railroad keeps by day)
  sides: { morning: 0.6, day: 0, evening: 1, night: 1 }, past: [0.4, 0.16], // (how strongly each building throws its own side's color round itself; past: and how far past the ground's own paint, and on The Graveyard's pale hull)
  warm: [255, 214, 160], cool: [150, 200, 255], white: [255, 255, 255], amber: [255, 200, 96], crystal: [150, 120, 255],
  dust: { auto: 70, high: 110, ultra: 160 },
};

/* ------------------------------------------------------------------ what is baked: plates, coaming, hull, rubble */

/** A picture's piece (in its own fractions) into a box, from the size of it nearest what's wanted (`px`: how wide the whole picture would be drawn). */
function spPiece(ctx, art, u, v, w, h, x, y, dw, dh, px) {
  const m = artMip(art, px), W = m.width, H = m.height;
  ctx.drawImage(m, u * W, v * H, w * W, h * H, x, y, dw, dh);
}
/** A sheet of plates for the ground's own sharpness (32 px a tile, what shows from far off): its seams let up toward the plates beside them, or they'd be a net of dark lines. */
function spCalm(art, px) {
  const m = artMip(art, px); if (m.width > 800 || (art.calm && art.calm.width === m.width)) return m.width > 800 ? m : art.calm;
  const c = art.calm = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0);
  g.globalCompositeOperation = 'lighten'; g.globalAlpha = 0.62; g.drawImage(artMip(art, m.width / 8), 0, 0, c.width, c.height); return c;
}
/** The plates of a deck's tile: a quarter of the sheet for each 8 x 8 tiles, never the one beside it, each row of them set over by half; then the wear, over 24 tiles. */
function spDeck(ctx, i, j, x, y, sheet = ART['orb-plate'], worn = 1) {
  const k = ctx.hdScale || 1, bj = j >> 3, a = i + (bj & 1) * 4, bi = a >> 3, n = (((bi + 2 * bj) % 4) + 4 + Math.floor(hash2(bj >> 1, 3, 77) * 4)) % 4;
  const m = spCalm(sheet, 16 * TP * k), q = m.width / 16; ctx.drawImage(m, ((n & 1) * 8 + (a & 7)) * q, ((n >> 1) * 8 + (j & 7)) * q, q, q, x, y, TP, TP);
  const w = ART['orb-wear']; if (!w) return;
  ctx.save(); ctx.globalAlpha = worn; ctx.globalCompositeOperation = 'overlay'; spPiece(ctx, w, (((i * 1 + 7) % 24) + 24) % 24 / 24, (((j + 5) % 24) + 24) % 24 / 24, 1 / 24, 1 / 24, x, y, TP, TP, 24 * TP * k); ctx.restore();
}
/** The coaming along a deck tile's sides with space beyond them, and the block at each corner. */
function spRim(ctx, i, j, x, y, open) {
  const A = ART['orb-rim'], P = ART['orb-cap'], k = ctx.hdScale || 1, px = 16 * TP * k, d = 0.4 * TP, o = [open(i, j - 1), open(i, j + 1), open(i - 1, j), open(i + 1, j)];
  const at = (n, l) => ((((n + Math.floor(hash2(l, 9, 311) * 16)) % 16) + 16) % 16) / 16;
  if (o[0]) spPiece(ctx, A, at(i, j), 0, 1 / 16, 0.25, x, y, TP, d, px);
  if (o[1]) spPiece(ctx, A, at(i, j), 0.25, 1 / 16, 0.25, x, y + TP - d, TP, d, px);
  for (const [on, v, dx] of [[o[2], 0.5, 0], [o[3], 0.75, TP - d]]) if (on) { ctx.save(); ctx.transform(0, 1, 1, 0, x + dx, y); spPiece(ctx, A, at(j, i), v, 1 / 16, 0.25, 0, 0, TP, d, px); ctx.restore(); }
  const s = TP / 2, q = 0.15 * TP; // (the block's middle, in from the corner)
  for (const [a, b, u, w] of [[o[0] && o[2], open(i - 1, j - 1) && !o[0] && !o[2], 0, 0], [o[0] && o[3], open(i + 1, j - 1) && !o[0] && !o[3], 1, 0], [o[1] && o[2], open(i - 1, j + 1) && !o[1] && !o[2], 0, 1], [o[1] && o[3], open(i + 1, j + 1) && !o[1] && !o[3], 1, 1]]) {
    if (a || b) ctx.drawImage(artMip(P, s * k), x + (u ? TP - q : q) - s / 2, y + (w ? TP - q : q) - s / 2, s, s);
  }
}
/** Crushed rock and dust under each deposit on the plates of tiles i0..i1 x j0..j1 (drawn after every plate, as it lies over several). */
function spRubble(ctx, i0, j0, i1, j1) {
  const A = ART['orb-rubble']; if (!A || !SPACE_NEW.deck) return;
  for (let j = Math.max(0, j0 - 1); j < Math.min(S.H, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(S.W, i1 + 1); i++) {
    const t = tIdx(i, j); if (!S.res[t] || S.res[t] === R_OIL || S.terrain[t] !== T_GROUND) continue; // (oil lies clean on the plates)
    spRubbleAt(ctx, A, i, j, (i + 0.5) * TP, (j + 0.5) * TP, ctx.hdScale || 1);
  }
}

/** Fertile soil on a deck (drawFertile, js/render.js): a tray let into the plates, its sides where the soil ends. False: no picture of it here. */
function spSoil(ctx, i, j, x, y) {
  const A = ART['orb-soil'], E = ART['orb-tray']; if (!A || !E || !(landDeck(tIdx(i, j)) || R.grave)) return false;
  const k = ctx.hdScale || 1, no = (a, b) => !fertDrawn(a, b), o = [no(i, j - 1), no(i, j + 1), no(i - 1, j), no(i + 1, j)], m = 0.17 * TP, h = TP / 2, px = 8 * TP * k, at = (n) => (((n % 8) + 8) % 8) / 8;
  const cut = (P, f) => { ctx.save(); ctx.beginPath(); for (const [u, v] of P) ctx.lineTo(x + u * TP, y + v * TP); ctx.closePath(); ctx.clip(); f(); ctx.restore(); };
  const l = o[2] ? m : 0, t = o[0] ? m : 0, w = TP - l - (o[3] ? m : 0), d = TP - t - (o[1] ? m : 0), u = (((i % 6) + 6) % 6) / 6, v = (((j % 6) + 6) % 6) / 6, q = 1 / 6 / TP;
  spPiece(ctx, A, u + l * q, v + t * q, w * q, d * q, x + l, y + t, w, d, 6 * TP * k);
  const strip = (s) => { if (s < 2) spPiece(ctx, E, at(i + 3 * j), s / 4, 1 / 8, 1 / 4, x, s ? y + h : y, TP, h, px); else { ctx.save(); ctx.transform(0, 1, 1, 0, s === 2 ? x : x + h, y); spPiece(ctx, E, at(j + 3 * i), s / 4, 1 / 8, 1 / 4, 0, 0, TP, h, px); ctx.restore(); } };
  for (let s = 0; s < 4; s++) if (o[s]) {
    const a = (s < 2 ? o[2] : o[0]) ? 0.5 : 0, b = (s < 2 ? o[3] : o[1]) ? 0.5 : 1, e = s & 1;
    cut(s < 2 ? [[0, e], [1, e], [b, 0.5], [a, 0.5]] : [[e, 0], [e, 1], [0.5, b], [0.5, a]], () => strip(s));
  }
  for (const [a, b, s, r] of [[0, 0, 0, 2], [1, 0, 0, 3], [0, 1, 1, 2], [1, 1, 1, 3]]) { // (a corner of bare deck reaching in between two sides that run on)
    if (o[b] || o[2 + a] || !no(i + (a ? 1 : -1), j + (b ? 1 : -1))) continue;
    const g = 0.2; cut([[a, b], [a ? 1 - g : g, b], [a ? 1 - g : g, b ? 1 - g : g]], () => strip(r)); cut([[a, b], [a, b ? 1 - g : g], [a ? 1 - g : g, b ? 1 - g : g]], () => strip(s));
  }
  return true;
}
/** The rubble of tile (i, j)'s deposit about (c, d), px. */
function spRubbleAt(ctx, A, i, j, c, d, k) {
  const n = Math.floor(hash2(i, j, 41) * 4); let r = TP; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (inMap(i + a, j + b) && S.res[tIdx(i + a, j + b)] === R_OIL) r = 0.62 * TP; // (beside a seep it keeps close round its deposit)
  ctx.save(); ctx.globalAlpha = 0.9; if (hash2(i, j, 42) < 0.5) { ctx.translate(2 * c, 0); ctx.scale(-1, 1); } spPiece(ctx, A, n / 4, 0, 1 / 4, 1, c - r, d - r, 2 * r, 2 * r, 8 * TP * k); ctx.restore();
}

/* ------------------------------------------------------------------ the light */

const SPL = { hull: [], torn: [], truss: [], buf: null, kept: null, pat: null, pool: new Map(), side: {}, at: null };
/** Broad patches over the whole map, a pixel a tile: [the lighter ones, a little warm; the darker ones, a little blue]. */
function spPatches() {
  if (SPL.patFor === S) return SPL.pat;
  const W = S.W + 8, H = S.H + 8, C = SPACE_NEW.cell, two = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }), [ga, gb] = two.map((c) => c.getContext('2d')), im = ga.createImageData(W, H), id = gb.createImageData(W, H);
  SPL.pat = two; SPL.patFor = S;
  const n1 = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, e = y - j, u = f * f * (3 - 2 * f), v = e * e * (3 - 2 * e); return (hash2(i, j, s) * (1 - u) + hash2(i + 1, j, s) * u) * (1 - v) + (hash2(i, j + 1, s) * (1 - u) + hash2(i + 1, j + 1, s) * u) * v; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = (i + j * 0.35) / C, b = (j - i * 0.35) / (C * 0.7), v = n1(a, b, 801) * 0.62 + n1(a * 2.1, b * 2.1, 802) * 0.27 + n1(a * 4.3, b * 4.3, 803) * 0.11, k = clamp((v - 0.5) * 3.4, -1, 1), o = (j * W + i) * 4;
    im.data[o] = 255; im.data[o + 1] = 246; im.data[o + 2] = 226; im.data[o + 3] = 96 * Math.max(0, k);
    id.data[o] = 10; id.data[o + 1] = 18; id.data[o + 2] = 44; id.data[o + 3] = 112 * Math.max(0, -k);
  }
  ga.putImageData(im, 0, 0); gb.putImageData(id, 0, 0); return two;
}
/** A lamp's pool of light in one colour. */
function spPool(rgb) {
  const id = rgb.join(); let c = SPL.pool.get(id); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), G = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (let k = 0; k <= 12; k++) G.addColorStop(k / 12, `rgba(${rgb.join()},${(1 - k / 12) ** 1.8})`);
  g.fillStyle = G; g.fillRect(0, 0, 96, 96); SPL.pool.set(id, c); return c;
}
/** What lets a deposit keep its own colors: full over the deposit itself, gone 0.8 tiles from its middle. */
function spOwn() {
  if (SPL.own) return SPL.own;
  const c = SPL.own = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), G = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let k = 0; k <= 16; k++) { const t = clamp((k / 16 * 0.85 - 0.34) / 0.46, 0, 1); G.addColorStop(k / 16, `rgba(255,255,255,${1 - t * t * (3 - 2 * t)})`); }
  g.fillStyle = G; g.fillRect(0, 0, 64, 64); return c;
}
/** What a building `s` tiles wide throws round itself, in one colour: full as far as its own edge, gone 1.3 tiles beyond it, its corners round. */
function spSpill(rgb, s) {
  const id = rgb.join() + '|' + s; let c = SPL.pool.get(id); if (c) return c;
  const n = Math.round((s + 2.6) * 16); c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = Math.max(0, Math.abs((x + 0.5) / 16 - s / 2 - 1.3) - s / 2 + 0.3), b = Math.max(0, Math.abs((y + 0.5) / 16 - s / 2 - 1.3) - s / 2 + 0.3), o = (y * n + x) * 4;
    im.data[o] = rgb[0]; im.data[o + 1] = rgb[1]; im.data[o + 2] = rgb[2]; im.data[o + 3] = 255 * Math.min(1, Math.max(0, 1 - (Math.hypot(a, b) - 0.3) / 1.3)) ** 1.7;
  }
  g.putImageData(im, 0, 0); SPL.pool.set(id, c); return c;
}
/** A robot's headlamps: a soft cone of light, its point at the left, a whole length long. */
function spCone() {
  if (SPL.cone) return SPL.cone;
  const c = SPL.cone = document.createElement('canvas'), W = 128, H = 128; c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // (it thins out by its distance from the lamp, so its far end is round and has no edge)
    const u = (x + 0.5) / W, t = (y + 0.5) / H * 2 - 1, v = t / (0.10 + 0.80 * u), far = Math.min(1, Math.hypot(u, t * 0.4)), o = (y * W + x) * 4;
    im.data[o] = 214; im.data[o + 1] = 232; im.data[o + 2] = 255; im.data[o + 3] = 255 * Math.max(0, 1 - v * v) ** 1.5 * Math.min(1, u * 9) * (1 - far) ** 1.5;
  }
  g.putImageData(im, 0, 0); return c;
}
/**
 * The decks' own lamps, once a map: [x, y, how far, how bright, colour, how big its own point is drawn]: one at every outer corner of the coaming (Orbital
 * platforms, the Fleet's stations, the Arbiter) and what still answers on The Graveyard (gvLamps, js/grave.js). With them the tiles of hull (SPL.hull: the
 * station's; SPL.torn: the wrecks' torn sides, gvTorn).
 */
function spFixed() {
  const O = S.orb, was = O ? O.br.reduce((a, B) => a * 2 + (B.up || B.mv > 1 ? 1 : 0), 1) : 0; if (SPL.at === S && SPL.was === was) return SPL.lamps;
  SPL.at = S; SPL.was = was; const L = SPL.lamps = [], hull = SPL.hull = [], torn = SPL.torn = [], T = SPL.truss = [], span = (i, j) => !!O && inMap(i, j) && orbBridgeAt(tIdx(i, j)) >= 0; // (a bridge counts as open space here: the station's hull goes on behind it, and shows when it lifts)
  const open = (i, j) => orbVoidAt(i, j) || span(i, j), deck = (i, j) => inMap(i, j) && S.terrain[tIdx(i, j)] !== T_CHASM && !S.ramp[tIdx(i, j)] && !span(i, j);
  if (!R.orbital && !R.vf && !R.grave) return L;
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    if (!deck(i, j) || (R.vf && !vfStationAt(i, j))) continue;
    const n = open(i, j - 1), s = open(i, j + 1), w = open(i - 1, j), e = open(i + 1, j), whole = !R.grave || gvArb(i, j);
    if (whole && (n || s) && (w || e)) L.push([i + (w ? 0.15 : 0.85), j + (n ? 0.15 : 0.85), 3.1, 0.66, R.grave ? SPACE_NEW.amber : SPACE_NEW.warm, 0.3]);
    if (whole) { if (s) hull.push([i, j + 1]); } else gvTorn(torn, i, j, [n, s, w, e]);
    if (R.grave) gvLamps(L, i, j, whole, [n, s, w, e]);
  }
  if (O) for (const B of O.br) if (!B.up && B.mv < 2) { // (a bridge that is down: its girders under a south side, small lamps along both kerbs)
    const v = B.ax === 'v'; if (!v) for (let i = B.x0; i <= B.x1; i++) T.push([i, B.y1 + 1]);
    for (let q = (v ? B.y0 : B.x0) + 1, e = v ? B.y1 : B.x1; q <= e; q += 1.5) for (const o of v ? [B.x0 + 0.075, B.x1 + 0.925] : [B.y0 + 0.075, B.y1 + 0.925]) L.push([v ? o : q, v ? q : o, 1.9, 0.42, SPACE_NEW.warm, 0.15]);
  }
  return L;
}
/** The hour's light in numbers, at time of day st: the ground's own (`amb`), how strongly the lamps shine, what a deposit keeps of its colors, how strongly the buildings throw their side's; how far the lighter patches go (`lit`) and how dark it is. */
function spLightNow(st) {
  const C = SPACE_NEW, mix = (T) => { const a = T[st.a], b = T[st.b]; return Array.isArray(a) ? a.map((v, n) => v + (b[n] - v) * st.f) : a + (b - a) * st.f; }, amb = mix(R.orbital ? C.amb : { ...C.amb, ...C.high });
  const lit = Math.min(1, (amb[0] * 0.3 + amb[1] * 0.59 + amb[2] * 0.11) / 0.635) ** 1.15; // (the lighter patches only as light as the hour allows: at night they'd be gray daylight on a blue deck)
  return { amb, lamp: mix(C.lamps), own: mix(C.own), glow: mix(C.sides), lit, dark: Math.min(1, (1 - lit) * 1.5) };
}
/** Player p's own color as numbers. */
function spSide(p) { const h = ownerColor(p); return SPL.side[h] || (SPL.side[h] = [1, 3, 5].map((n) => parseInt(h.slice(n, n + 2), 16))); }
/** A lamp of color c at (x, y), r tiles far and a strong, into the light's picture P (spLightStill). */
function spLightPut(P, x, y, r, a, c) {
  const { b, x0, y0, q, v0, v1 } = P; if (x < v0.x - r || x > v1.x + r || y < v0.y - r || y > v1.y + r) return;
  const s = r * q; b.globalAlpha = Math.min(1, a * P.N.lamp); b.drawImage(spPool(c), x0 + x * q - s, y0 + y * q - s, s * 2, s * 2);
}
/** The buildings lit up to 7 tiles from tiles v0..v1: [their middle, their size, how much light, whose]. */
function spLightOn(v0, v1) {
  const on = []; for (const o of S.buildings) {
    if (!buildingNightOn(o)) continue; // (not built yet, cut off or shorted: dark)
    const c = bCentre(o); if (c.x < v0.x - 7 || c.x > v1.x + 7 || c.y < v0.y - 7 || c.y > v1.y + 7) continue;
    on.push([c.x, c.y, BDEFS[o.type].foot || 1, o.type === 'wall' ? 0.4 : 1, o.owner]);
  }
  return on;
}
/** The robots with their lamps on over tiles v0..v1: [where, which way they look, their side's color]. */
function spLightBots(v0, v1) {
  const L = []; for (const u of S.bots) if (!(u.dead || u.inside || u.ride >= 0 || u.alt || u.x < v0.x - 4 || u.x > v1.x + 4 || u.y < v0.y - 4 || u.y > v1.y + 4)) L.push([u.x, u.y, u.rface === undefined ? u.face || 0 : u.rface, spSide(u.owner)]);
  return L;
}
/**
 * The light's picture P but for the robots' lamps and what the roads take of it: the hour's own times the patches, the line between day and night (`line`),
 * then every lamp and building (`on`: spLightOn), what the deposits keep. P: { b its context, w, h its size, x0, y0 the map's corner in it, q a tile, v0, v1
 * the tiles it covers, N the hour's numbers }. Returns the buildings throwing their own color: [middle, size, color, how strongly].
 */
function spLightStill(P, on, line) {
  const C = SPACE_NEW, { b, x0, y0, q, v0, v1 } = P, { amb, lit, dark, glow, own } = P.N, near = [];
  b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; b.imageSmoothingEnabled = true;
  b.fillStyle = `rgb(${amb.map((v) => Math.round(v * 255)).join()})`; b.fillRect(0, 0, P.w, P.h);
  const [W, D] = spPatches(); b.drawImage(D, x0 - 4 * q, y0 - 4 * q, D.width * q, D.height * q); b.globalAlpha = lit; b.drawImage(W, x0 - 4 * q, y0 - 4 * q, W.width * q, W.height * q); b.globalAlpha = 1;
  if (line) line(b); // (dusk and dawn: js/sunset.js)
  b.globalCompositeOperation = 'screen';
  spTops(b, x0, y0, q, amb); // (the rocks' own light and shade)
  for (const [x, y, r, a, c] of spFixed()) spLightPut(P, x, y, r, a, c);
  for (const [x, y, s, w0, owner] of on) {
    let n = 0; if (dark > 0) for (const m of on) { const d = Math.max(Math.abs(m[0] - x), Math.abs(m[1] - y)) - (s + m[2]) / 2; if (d < 3) n += m[3] * (1 - Math.max(0, d) / 3); } // (its neighbors, itself among them: the closer they stand the less each throws, or a crowded base would glare)
    const w = w0 / (1 + C.crowd * dark * Math.max(0, n - w0)), r = s / 2 + 1.3;
    spLightPut(P, x, y, (2.6 + s) * w0, (0.62 - 0.44 * glow) * w, C.warm); // (less of the warm light as its own comes up: the two together are white)
    if (glow > 0.03 && x > v0.x - r && x < v1.x + r && y > v0.y - r && y < v1.y + r) { const h = spSide(owner); b.globalAlpha = glow * w; b.drawImage(spSpill(h, s), x0 + (x - r) * q, y0 + (y - r) * q, 2 * r * q, 2 * r * q); near.push([x, y, s, h, w * w / w0]); }
  }
  for (let j = Math.max(0, Math.floor(v0.y) - 2); j < Math.min(S.H, v1.y + 2); j++) for (let i = Math.max(0, Math.floor(v0.x) - 2); i < Math.min(S.W, v1.x + 2); i++) {
    const r = S.res[tIdx(i, j)]; if (!r) continue; if (r === 4) spLightPut(P, i + 0.5, j + 0.5, 1.6, 0.4, C.crystal);
    b.globalAlpha = r === R_OIL ? own * Math.max(0, 1 - 3 * dark) : own; b.drawImage(spOwn(), x0 + (i - 0.35) * q, y0 + (j - 0.35) * q, 1.7 * q, 1.7 * q); // (a deposit keeps its own colors, by day all of them; oil after dark none, or the haze would turn it gray)
  }
  spLightTracks(P); return near;
}
/** The lamps of `bots` (spLightBots) into P. In the dark each throws a small pool of its own side's color too, so friend and foe are told apart at a glance; by day the ground under a robot is a little lighter, or its dark back would sink into it. */
function spLightRobots(P, bots) {
  const C = SPACE_NEW, { b, x0, y0, q } = P, { dark, lamp } = P.N, L = 3.4 * q; b.globalCompositeOperation = 'screen';
  for (const [x, y, a, h] of bots) {
    spLightPut(P, x, y, 1.5, 0.42, C.cool); if (dark < 0.9) spLightPut(P, x, y, 1.3, 0.8 * (1 - dark), C.white); if (dark > 0.05) spLightPut(P, x, y, 1.25, 0.9 * dark, h);
    b.globalAlpha = Math.min(1, 0.72 * lamp); b.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x0 + x * q, y0 + y * q); b.drawImage(spCone(), 0.2 * q, -L * 0.4, L, L * 0.8); b.setTransform(1, 0, 0, 1, 0, 0);
  }
}
/** The road pieces on tiles v0 .. v1: [i, j, its picture's key, or '' for a whole tile (a drawbridge's deck, all road)]; `wait`: a tile whose picture isn't in yet. */
function spRoads(v0, v1) {
  const L = []; L.wait = -1;
  for (let j = Math.max(0, Math.floor(v0.y)); j <= Math.min(S.H - 1, v1.y); j++) for (let i = Math.max(0, Math.floor(v0.x)); i <= Math.min(S.W - 1, v1.x); i++) {
    const t = tIdx(i, j); if (!S.road[t] || S.terrain[t] === T_ROCK) continue; // (rock: a tunnel, the road is out of sight)
    if (S.orb && orbBridgeAt(t) >= 0) { L.push([i, j, '']); continue; }
    const pc = roadArt(t); if (pc) L.push([i, j, pc.key]); else L.wait = t;
  }
  return L;
}
/** What the roads take of P's light in the dark: a road is far paler than the plates and has lamps and lit kerbs of its own. Only the road itself, not its whole tile: the plates beside it keep their light. Last of all. */
function spLightRoads(P) {
  const { b, x0, y0, q, v0, v1 } = P, dark = Math.min(1, P.N.dark); if (dark <= 0.05) return;
  const col = `rgb(${SPACE_NEW.road.join()})`; b.globalAlpha = dark; b.globalCompositeOperation = 'multiply'; b.fillStyle = col;
  for (const [i, j, key] of P.roads || spRoads(v0, v1)) if (key) b.drawImage(roadTint(key, col, q), x0 + i * q, y0 + j * q, q, q); else b.fillRect(x0 + i * q, y0 + j * q, q, q);
  b.globalAlpha = 1;
}
/** What a railroad keeps of its own colors by day, as a deposit does: its bed is as dark as the plates, and in the plates' light it was lost on them. */
function spLightTracks(P) {
  const { b, x0, y0, q, v0, v1 } = P, a = SPACE_NEW.track * (1 - Math.min(1, P.N.dark)); if (a < 0.02 || !S.rail) return;
  b.globalCompositeOperation = 'screen'; b.globalAlpha = a;
  for (let j = Math.max(0, Math.floor(v0.y)); j <= Math.min(S.H - 1, v1.y); j++) for (let i = Math.max(0, Math.floor(v0.x)); i <= Math.min(S.W - 1, v1.x); i++) {
    const t = tIdx(i, j); if (!S.rail[t] || S.bAt[t] || S.terrain[t] === T_ROCK) continue;
    const key = railArtKey(t, railPiece(t)); if (key) b.drawImage(roadTint(key, '#fff', q), x0 + i * q, y0 + j * q, q, q);
  }
  b.globalAlpha = 1;
}
/** The canvas kept in SPL under that name, w x h px: its context. */
function spLightSheet(name, w, h) { const c = SPL[name] || (SPL[name] = document.createElement('canvas')); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext('2d'); }

/**
 * The light's picture made as large as the screen and kept, a margin wider than the view, laid over the ground px for px. Enlarging the small picture anew
 * for every frame was most of what this light cost (without the graphics chip four times what laying it on does), and hardly any of it changes from one frame
 * to the next: it is made again when the zoom, the hour (in steps of 1/128), a building, a deposit, a road or a lamp changes, or the view comes to the end of
 * the margin; between, only the blocks of it a robot's lamps have moved over. It lies on whole px of the screen, as the decks do. `past`: the night's shade over
 * all of it, once the line of dusk has gone over (duskLineShade). Returns what spLightStill does, or null while the zoom is changing (or it was made a moment
 * ago): then, and while that line is crossing the land in view, it's enlarged straight onto the ground (spaceBedLight).
 */
const SP_KEPT = { on: true, px: 4, block: 16, margin: 128, wait: 3, much: 0.5 }; // (px: how much larger it's drawn than made; block: px of the small picture; margin: px of the screen; wait: frames between two makings; much: over this share of blocks changed, it's enlarged straight onto the ground for the frame)
function spLightKept(ctx, ox, oy, z, st, bots, past) {
  const K = SPL.kept || (SPL.kept = { n: 0, at: -9, z: 0 }), d = R.dpr || 1, steady = K.last === z + '|' + d; K.last = z + '|' + d; K.n++;
  if (!SP_KEPT.on || !steady || !ctx.getTransform) return null;
  const c = Math.max(1, Math.round(SP_KEPT.px * d)), Z = z * d, q = Z / c, X = Math.round(ox * d), Y = Math.round(oy * d), cw = Math.round(R.w * d), ch = Math.round(R.h * d); // (c: screen px to one of the small picture's)
  // (all below in px of the small picture from the map's corner: how far there is land, with the rock's sides below it; what of it is in view)
  const lx0 = Math.floor(-q), ly0 = Math.floor(-q), lx1 = Math.ceil((S.W + 1) * q), ly1 = Math.ceil((S.H + 2.2) * q), sx0 = Math.max(lx0, Math.floor(-X / c)), sy0 = Math.max(ly0, Math.floor(-Y / c)), sx1 = Math.min(lx1, Math.ceil((cw - X) / c)), sy1 = Math.min(ly1, Math.ceil((ch - Y) / c));
  if (sx1 <= sx0 || sy1 <= sy0) return []; // (nothing but space in view)
  if (past) past[0] = Math.round(past[0] * 128) / 128;
  const f = Math.round(st.f * 128) / 128, id = [z, d, st.a, st.b, f, past, R.w, R.h, R.gpuResets || 0, gfxStep(), SPACE_NEW.tops, SPL.isleFor === S && SPL.isles ? SPL.isles.reduce((a, k) => a + (k.step || 0), 0) : -1].join('|'), lamps = spFixed();
  // (what stands in it, as one number)
  const mark = () => {
    let h = 7; const add = (v) => { h = Math.imul(h ^ v, 0x01000193); h ^= h >>> 15; };
    K.on = spLightOn(K.v0, K.v1); for (const [x, y, s, w, o] of K.on) { const e = spSide(o); add(x * 4); add(y * 4); add(s * 8 + (w < 1 ? 1 : 0)); add(e[0] << 16 | e[1] << 8 | e[2]); }
    for (let j = Math.max(0, Math.floor(K.v0.y) - 2); j < Math.min(S.H, K.v1.y + 2); j++) for (let i = Math.max(0, Math.floor(K.v0.x) - 2), t = tIdx(i, j); i < Math.min(S.W, K.v1.x + 2); i++, t++) if (S.res[t] || S.road[t] || (S.rail && S.rail[t])) { add(t); add(S.res[t] * 64 + (S.road[t] ? 1 + (S.pave ? S.pave[t] * 2 : 0) : 0)); add(S.rail ? S.rail[t] : 0); }
    return h;
  };
  let made = K.of === S && K.id === id && K.lamps === lamps && sx0 >= K.gx && sy0 >= K.gy && sx1 <= K.gx + K.w && sy1 <= K.gy + K.h && !(K.roads.wait >= 0 && roadArt(K.roads.wait)) && mark() === K.mark;
  const paint = (all) => { // (the small picture: what stays put, the robots' lamps, the roads)
    const P = K.P = { b: spLightSheet('keptNow', K.w, K.h), w: K.w, h: K.h, x0: -K.gx, y0: -K.gy, q, v0: K.v0, v1: K.v1, N: K.N, roads: K.roads }; P.b.globalAlpha = 1; P.b.globalCompositeOperation = 'copy'; P.b.drawImage(SPL.keptStill, 0, 0);
    spLightRobots(P, all); spLightRoads(P); return SPL.keptNow;
  };
  const grow = (g, pic) => g.drawImage(pic, 0, 0, K.w, K.h, 0, 0, K.w * c, K.h * c), fresh = !made;
  if (!made) {
    if (K.n - K.at < SP_KEPT.wait) return null;
    const m = Math.ceil(SP_KEPT.margin * d / c), w = Math.min(lx1 - lx0, Math.ceil(cw / c) + 2 * m + 1), h = Math.min(ly1 - ly0, Math.ceil(ch / c) + 2 * m + 1); // (always the same size at one zoom, so that its canvases are kept)
    Object.assign(K, { of: S, id, lamps, at: K.n, w, h, gx: clamp(Math.floor(-X / c) - m, lx0, lx1 - w), gy: clamp(Math.floor(-Y / c) - m, ly0, ly1 - h), N: spLightNow({ a: st.a, b: st.b, f }) });
    K.v0 = { x: K.gx / q, y: K.gy / q }; K.v1 = { x: (K.gx + w) / q, y: (K.gy + h) / q }; K.mark = mark(); K.roads = spRoads(K.v0, K.v1);
    K.near = spLightStill({ b: spLightSheet('keptStill', w, h), w, h, x0: -K.gx, y0: -K.gy, q, v0: K.v0, v1: K.v1, N: K.N }, K.on, past ? (b) => duskLinePast(b, ...past, w, h) : null);
    K.big = spLightSheet('keptBig', w * c, h * c); K.big.imageSmoothingEnabled = true; K.big.globalCompositeOperation = 'source-over';
    made = true;
  }
  // (which blocks each robot's lamps reach, and what they'd show: a number a block, compared with what is in the picture)
  const B = SP_KEPT.block, bw = Math.ceil(K.w / B), bh = Math.ceil(K.h / B), now = K.now && K.now.length === bw * bh ? K.now.fill(0) : (K.now = new Int32Array(bw * bh)); if (!K.has || K.has.length !== bw * bh) K.has = new Int32Array(bw * bh);
  const box = bots.map(([x, y, a, e]) => {
    const u = x * q - K.gx, v = y * q - K.gy, C = Math.cos(a) * q, D = Math.sin(a) * q, xs = [0.2 * C - 1.36 * D, 0.2 * C + 1.36 * D, 3.6 * C - 1.36 * D, 3.6 * C + 1.36 * D], ys = [0.2 * D + 1.36 * C, 0.2 * D - 1.36 * C, 3.6 * D + 1.36 * C, 3.6 * D - 1.36 * C], r = 1.5 * q;
    let h = Math.imul(Math.round(u * 8) * 65537 + Math.round(v * 8), 0x9E3779B1) ^ Math.imul(Math.round(a * 128) + 9, 0x85EBCA6B) ^ Math.imul(e[0] << 16 | e[1] << 8 | e[2], 0xC2B2AE35); h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D) | 1;
    const o = [Math.max(0, Math.floor((u + Math.min(-r, ...xs) - 1.5) / B)), Math.max(0, Math.floor((v + Math.min(-r, ...ys) - 1.5) / B)), Math.min(bw - 1, Math.floor((u + Math.max(r, ...xs) + 1.5) / B)), Math.min(bh - 1, Math.floor((v + Math.max(r, ...ys) + 1.5) / B))];
    for (let j = o[1]; j <= o[3]; j++) for (let i = o[0]; i <= o[2]; i++) now[j * bw + i] += h; return o;
  });
  let pic = K.big.canvas, one = 1;
  if (fresh) { grow(K.big, paint(bots)); K.has.set(now); }
  else {
    const i0 = Math.max(0, Math.floor((sx0 - K.gx) / B)), i1 = Math.min(bw - 1, Math.floor((sx1 - 1 - K.gx) / B)), j0 = Math.max(0, Math.floor((sy0 - K.gy) / B)), j1 = Math.min(bh - 1, Math.floor((sy1 - 1 - K.gy) / B)), off = (i, j) => now[j * bw + i] !== K.has[j * bw + i]; let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (off(i, j)) n++;
    if (n > SP_KEPT.much * (i1 - i0 + 1) * (j1 - j0 + 1)) { pic = paint(bots); one = c; }
    else if (n) {
      const src = paint(bots.filter((_, k) => { const o = box[k]; for (let j = Math.max(o[1], j0); j <= Math.min(o[3], j1); j++) for (let i = Math.max(o[0], i0); i <= Math.min(o[2], i1); i++) if (off(i, j)) return true; return false; })), g = K.big;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (off(i, j)) {
        let e = i; while (e <= i1 && off(e, j)) { K.has[j * bw + e] = now[j * bw + e]; e++; }
        g.save(); g.beginPath(); g.rect(i * B * c, j * B * c, (e - i) * B * c, B * c); g.clip(); grow(g, src); g.restore();
      }
    }
  }
  const T = ctx.getTransform(), x = X + K.gx * c, y = Y + K.gy * c, u0 = Math.max(0, -x), u1 = Math.min(K.w * c, cw - x), w0 = Math.max(0, -y), w1 = Math.min(K.h * c, ch - y); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (one > 1) ctx.drawImage(pic, 0, 0, K.w, K.h, x, y, K.w * c, K.h * c); else ctx.drawImage(pic, u0, w0, u1 - u0, w1 - w0, x + u0, y + w0, u1 - u0, w1 - w0);
  ctx.setTransform(T); return K.near;
}
/** The kept light's canvases given back: on a map that isn't in space they'd only take room (bakeMap, js/render.js). */
function spLightDrop() { for (const k of ['keptBig', 'keptStill', 'keptNow']) if (SPL[k]) { SPL[k].width = SPL[k].height = 1; SPL[k] = null; } SPL.kept = null; }
/** The graphics chip was reset (gpuReset): every picture kept here is empty now, and made again when it's next wanted (what stays: where the lamps, the hulls and the girders are). */
function spForget() { spLightDrop(); SPL.pool.clear(); for (const k of ['buf', 'pat', 'patFor', 'own', 'cone', 'tinted', 'rockPic', 'isleFor', 'isles', 'tops']) SPL[k] = null; }
/** The light over the decks and all that lies on them, in one small picture: the hour's own times the patches, then every lamp; multiplied over the ground. */
function spaceBedLight(ctx, ox, oy, z, v0, v1) {
  const C = SPACE_NEW, st = typeof todNow === 'function' && TOD.active ? todNow() : { a: 'day', b: 'day', f: 0 }, N = spLightNow(st), { lamp, dark, glow } = N;
  if (gfxStep() === 'saver') { DUSK.st = null; ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${N.amb.map((v) => Math.round(v * 255)).join()})`; ctx.fillRect(0, 0, R.w, R.h); ctx.restore(); return; }
  const D = duskFrame(z), line = duskLineOver(D, ox, oy, z), bots = spLightBots(v0, v1); // (dusk and dawn: the line between day and night sweeping over the land, js/sunset.js, where duskSky needs D too)
  ctx.save(); ctx.imageSmoothingEnabled = true;
  if (lamp > 0.9 && gfxStep() !== 'auto') { const v = Math.round(255 * C.scatter * lamp); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(0, 0, R.w, R.h); } // (a little of the light back as haze round the lamps: added to the ground first, so that the one pass below lays on both; not on Auto)
  ctx.globalCompositeOperation = 'multiply';
  let near = line === 1 ? null : spLightKept(ctx, ox, oy, z, st, bots, line ? duskLineShade(D) : null);
  if (!near) {
    const k = 0.25, w = Math.ceil(R.w * k), h = Math.ceil(R.h * k), P = { b: spLightSheet('buf', w, h), w, h, x0: ox * k, y0: oy * k, q: z * k, v0, v1, N };
    near = spLightStill(P, spLightOn(v0, v1), line === 1 ? (b) => duskLineLight(b, D, k) : line ? (b) => duskLinePast(b, ...duskLineShade(D), w, h) : null); spLightRobots(P, bots); spLightRoads(P); ctx.drawImage(SPL.buf, 0, 0, w, h, 0, 0, w / k, h / k);
  }
  // (close round each robot its side's color once more, added: the plates are too dark to show it by themselves, and the robot is darker still)
  if (bots.length && dark > 0.05) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34 * dark; for (const [x, y, , c] of bots) ctx.drawImage(spPool(c), ox + (x - 0.95) * z, oy + (y - 0.95) * z, 1.9 * z, 1.9 * z); }
  // (close round each building the light is stronger than white paint can show: there the plates come up past their own colour, seams and all)
  if (glow > 0.03) { const past = C.past[R.grave ? 1 : 0]; ctx.globalCompositeOperation = 'color-dodge'; for (const [x, y, s, c, w] of near) { const r = s / 2 + 1.3; if (x < v0.x - r || x > v1.x + r || y < v0.y - r || y > v1.y + r) continue; ctx.globalAlpha = glow * w; ctx.drawImage(spSpill(c.map((v) => Math.round(v * past)), s), ox + (x - r) * z, oy + (y - r) * z, 2 * r * z, 2 * r * z); } }
  ctx.restore();
}
/** The hour's own value of T (one for each time of day, three numbers). */
function spHour(T) { const st = TOD.active ? todNow() : { a: 'day', b: 'day', f: 0 }, a = T[st.a], b = T[st.b]; return a.map((v, n) => v + (b[n] - v) * st.f); }
/** Picture `key` in the light of the hour (its own lamps, `lamps`, added), at the size nearest `px` across: tinted once per change of light. */
function spTinted(key, lamps, px) {
  const A = ART[key], G = lamps && ART[lamps], st = TOD.active ? todNow() : { a: 'day', b: 'day', f: 0 }, C = SPACE_NEW, a = C.hullLit[st.a], b = C.hullLit[st.b];
  const c = a.map((v, n) => clamp(Math.round((v + (b[n] - v) * st.f) * 32) * 8 - 1, 0, 255)), k = Math.round((C.lamps[st.a] + (C.lamps[st.b] - C.lamps[st.a]) * st.f) * 16) / 16, m = artMip(A, px), id = c.join() + k + '|' + m.width + (G ? 1 : 0);
  const all = SPL.tinted || (SPL.tinted = new Map()); let T = all.get(key); if (!T) all.set(key, T = { c: document.createElement('canvas') });
  if (T.id !== id) {
    T.id = id; const H = T.c; H.width = m.width; H.height = m.height; const g = H.getContext('2d');
    for (let n = 0; n < 6; n++) g.drawImage(m, 0, 0); // (over itself till its half-clear edges are solid: multiplied while they were half clear they'd come out pale, a light line round everything that hangs there)
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${c.join()})`; g.fillRect(0, 0, H.width, H.height);
    if (G) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 + 0.75 * k; g.drawImage(G.img, 0, 0, H.width, H.height); g.globalAlpha = 1; }
    g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over';
  }
  return T.c;
}
/* ------------------------------------------------------------------ the rocks' undersides (The Ring, The Void Fleet) */

/** Every rock adrift on the map: the tiles it's made of (a mask over its own box), found once. */
function spRocks() {
  if (SPL.isleFor === S) return SPL.isles;
  SPL.isleFor = S; SPL.isleAt = 0; SPL.q = 6; SPL.tops = landCanvas(2 * S.W * SPL.q, S.H * SPL.q); const L = SPL.isles = [], W = S.W, seen = new Uint8Array(W * S.H), rock = (t) => S.terrain[t] !== T_CHASM && !(R.vf && vfStationAt(t % W, (t / W) | 0));
  for (let t0 = 0; t0 < seen.length; t0++) {
    if (seen[t0] || !rock(t0)) continue;
    const Q = [t0]; seen[t0] = 1; let x0 = W, y0 = S.H, x1 = 0, y1 = 0;
    for (let k = 0; k < Q.length; k++) { const t = Q[k], i = t % W, j = (t / W) | 0; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + a, j + b)) { const u = tIdx(i + a, j + b); if (!seen[u] && rock(u)) { seen[u] = 1; Q.push(u); } } }
    if (Q.length > 3) L.push({ x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, on: new Set(Q), pic: null, lit: null, id: '' });
  }
  return L;
}
/**
 * Rock k's underside, 32 px a tile, made a few rows at a time: its own outline (landFirmPath) let down step by step. As far as the ground's light reaches below the
 * rim (LIT tiles: ringClipLand, which would darken bare sky there) its sides break outward, by up to a third of a tile; from there they go in and out as it draws
 * in to a keel, a little to the right. Nothing hangs straight down. What faces left still has the sun on it, the rest only what the planet throws back, and past
 * the first LAP tiles it goes over into the dark, and out.
 */
function* spKeel(k) {
  const LAP = 0.8, LIT = 1.15, q = 8, ml = 1, mr = 2, mb = 5, w = (k.w + ml + mr) * q, h = (k.h + 1 + mb) * q, d = new Float32Array(w * h), W = S.W;
  const near = (i, j) => { for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (a >= 0 && a < W && k.on.has(b * W + a)) return true; return false; };
  const m = landCanvas(w, h), mg = m.getContext('2d', { willReadFrequently: true }); mg.setTransform(q, 0, 0, q, (ml - k.x0) * q, (1 - k.y0) * q); mg.fill(landFirmPath(0, 0, W - 1, S.H - 1)); const md = mg.getImageData(0, 0, w, h).data;
  for (let j = 0; j < h / q; j++) for (let i = 0; i < w / q; i++) if (near(i - ml + k.x0, j - 1 + k.y0)) for (let y = j * q; y < j * q + q; y++) for (let x = i * q; x < i * q + q; x++) d[y * w + x] = md[(y * w + x) * 4 + 3] > 127 ? 99 : 0;
  const far = new Float32Array(w * h); for (let o = 0; o < d.length; o++) far[o] = d[o] ? 0 : 99; // (and how far out from it, for what stands out past the rim)
  const low = (o, a, c) => { if (d[a] + c < d[o]) d[o] = d[a] + c; }; // (how far each sample lies in from the outline)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; if (d[o]) { low(o, o - 1, 1); low(o, o - w, 1); low(o, o - w - 1, 1.41); low(o, o - w + 1, 1.41); } }
  const off = (o, a, c) => { if (far[a] + c < far[o]) far[o] = far[a] + c; };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; if (far[o]) { off(o, o - 1, 1); off(o, o - w, 1); off(o, o - w - 1, 1.41); off(o, o - w + 1, 1.41); } }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const o = y * w + x; if (far[o]) { off(o, o + 1, 1); off(o, o + w, 1); off(o, o + w + 1, 1.41); off(o, o + w - 1, 1.41); } }
  let deep = 0; for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const o = y * w + x; if (d[o]) { low(o, o + 1, 1); low(o, o + w, 1); low(o, o + w + 1, 1.41); low(o, o + w - 1, 1.41); if (d[o] > deep) deep = d[o]; } }
  for (let o = 0; o < d.length; o++) if (!d[o]) d[o] = -Math.min(far[o], 24);
  yield; deep /= q; const sd = k.x0 * 31 + k.y0 * 17, n1 = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, e = y - j, u = f * f * (3 - 2 * f), v = e * e * (3 - 2 * e); return (hash2(i, j, s + sd) * (1 - u) + hash2(i + 1, j, s + sd) * u) * (1 - v) + (hash2(i, j + 1, s + sd) * (1 - u) + hash2(i + 1, j + 1, s + sd) * u) * v; };
  const Q = 12, r = Q / q, cw = w * r, ch = h * r, N = 20, down = Math.min(4.6, 2.0 + 0.7 * deep), s0 = LAP / down, F = (x, y) => { const a = clamp(x * q - 0.5, 0, w - 1.01), b = clamp(y * q - 0.5, 0, h - 1.01), i = a | 0, j = b | 0, f = a - i, e = b - j, o = j * w + i; return ((d[o] * (1 - f) + d[o + 1] * f) * (1 - e) + (d[o + w] * (1 - f) + d[o + w + 1] * f) * e) / q; };
  const rag = new Float32Array((cw + 1) * (ch + 1)), last = new Int32Array(cw).fill(-999), most = down * Q + 4; for (let y = 0; y < ch; y++) { if (y % 24 === 23) yield; for (let x = 0; x < cw; x++) { const a = x / Q, b = y / Q, D = F(a, b); if (D > -0.6) last[x] = y; if (D < 0.9 && y - Math.max(last[x], last[Math.max(0, x - 8)]) < most) rag[y * cw + x] = 0.95 * (n1(a * 0.8, b * 0.8, 61) - 0.5) + 0.55 * (n1(a * 2.1, b * 2.1, 62) - 0.5) + 0.28 * (n1(a * 5.3, b * 5.3, 63) - 0.5); } }
  const c = landCanvas(cw, ch), g = c.getContext('2d'), im = g.createImageData(cw, ch), px = im.data, cc = landCanvas(cw, ch), gg = cc.getContext('2d'), ia = gg.createImageData(cw, ch), al = ia.data, L = (v, m) => clamp(Math.round(v), 0, m);
  for (let o = 3; o < px.length; o += 4) px[o] = 255; // (the shade in one picture, how much of it is there in another: a half-clear shade would let the bare rock shine through)
  last.fill(-999); // (last: the lowest row yet with rock by it, in each column: nothing hangs further below that than `most`)
  for (let y = 0, o = 0; y < ch; y++) { if (y % 12 === 11) yield; for (let x = 0; x < cw; x++, o += 4) {
    const X = x / Q, Y = y / Q, D0 = F(X, Y); if (D0 > -0.6) last[x] = y; if (D0 > 0.75 || y - Math.max(last[x], last[Math.max(0, x - 8)]) > most) continue; const rg = rag[y * cw + x]; let s = 0, t = 0, hit = -1; // (the rock itself lies over it here)
    for (let n = 0; n <= N; n++) { s = n / N; t = Math.max(0, (s - s0) / (1 - s0)); const e = s * down, v = Math.max(0, (e - LIT) / (down - LIT)); if (F(X - 0.6 * v, Y - e) > 0.02 - (e < LIT ? Math.max(0, Math.min(1, e / 0.3) * (0.17 + 0.68 * rg) - 0.14 * e) : (0.68 + 0.32 * v) * rg) + deep * 0.46 * v ** 1.8) { hit = t; break; } }
    if (hit < 0) continue;
    const u = X - 0.6 * Math.max(0, (s * down - LIT) / (down - LIT)), v = Y - down * s, e = 0.22, gx = F(u + e, v) - F(u - e, v), gy = F(u, v + e) - F(u, v - e), gl = Math.hypot(gx, gy) + 0.12, ax = -gx / gl, ay = -gy / gl; // (which way it faces)
    const x2 = L(x + 2, cw - 1), y2 = L(y + 2, ch - 1), bx = (rag[y * cw + x2] - rg) * 1.9, by = (rag[y2 * cw + x] - rg) * 1.9, sun = 0.8 * clamp(-(ax + bx) * 0.72 - (ay + by) * 0.36 + 0.06, 0, 1), sky = clamp((ay + by) * 0.5 + (ax + bx) * 0.35 + 0.35, 0, 1), f = 1 - 0.80 * hit ** 0.8;
    px[o] = L(255 * f * (0.22 + 0.66 * sun + 0.12 * sky), 255); px[o + 1] = L(255 * f * (0.23 + 0.64 * sun + 0.14 * sky), 255); px[o + 2] = L(255 * f * (0.27 + 0.60 * sun + 0.18 * sky), 255);
    al[o + 3] = 255 * (1 - clamp((hit - 0.62 + rg * 0.35) / 0.40, 0, 1) ** 1.3);
  } }
  k.runs = []; for (let b = 0; b < ch; b += Q) for (let a = 0, r0 = -1; a <= cw; a += Q) { // (the tiles of it that show, in rows: most of its picture lies behind the rock)
    let on = false; if (a < cw) for (let y = b; y < b + Q && !on; y++) for (let x = a; x < a + Q; x++) if (al[(y * cw + x) * 4 + 3]) { on = true; break; }
    if (on && r0 < 0) r0 = a; else if (!on && r0 >= 0) { k.runs.push([r0 / Q, b / Q, (a - r0) / Q]); r0 = -1; }
  }
  g.putImageData(im, 0, 0); gg.putImageData(ia, 0, 0); yield;
  k.shade = c; k.cut = cc; spKeelRock(k); k.lit = null; k.at = performance.now(); if (SPACE_NEW.tops) yield* spTop(k); k.done = true;
}
/** The rock itself under that shade: again, when the land's own pictures come in and it was made of the small ones (spKeelsNew). */
function spKeelRock(k) {
  const c = k.shade, P = 32, out = landCanvas(c.width / 12 * P, c.height / 12 * P), t = out.getContext('2d'), rock = landScaled('rock', 256, 256); t.imageSmoothingQuality = 'high';
  for (const op of ['source-over', 'lighter']) { t.globalCompositeOperation = op; t.globalAlpha = op === 'lighter' ? 0.30 : 1; for (let y = -((k.y0 * P) % 256); y < out.height; y += 256) for (let x = -((k.x0 * P) % 256); x < out.width; x += 256) t.drawImage(rock, x, y); }
  t.globalAlpha = 1; t.globalCompositeOperation = 'multiply'; t.drawImage(c, 0, 0, out.width, out.height); k.pic = out; k.id = ''; if (landIn('rock-nl-' + R.land.b) && !LANDR.fresh.has(R.land.b)) k.shade = null; // (nothing better to come)
}
/** (landRenew, js/land-ready.js) The land's own pictures have come in. */
function spKeelsNew() { if (SPL.isleFor === S && SPL.isles) for (const k of SPL.isles) if (k.pic && k.shade) spKeelRock(k); }
/** The undersides in view, before the map is laid over them: in the hour's light, but for what lies where the ground's own light falls. They're made while the game goes on, some milliseconds a frame, more of them in a map's first seconds. */
function spKeels(ctx, ox, oy, z, v0, v1) {
  if (!SPACE_NEW.keel || !R.land || R.land.of !== S || !(ART['ground-nl-' + R.land.b] || ART['rock-nl-' + R.land.b])) return;
  const L = spRocks(), firm = ringFirm(), t0 = performance.now(), T = spHour(SPACE_NEW.hullLit), id = T.map((v) => Math.round(v * 24)).join(), seen = (k) => !(k.x0 - 1 > v1.x || k.x0 + k.w + 2 < v0.x || k.y0 - 1 > v1.y || k.y0 + k.h + 5 < v0.y); if (!SPL.isleAt) SPL.isleAt = t0;
  const till = t0 + (t0 - SPL.isleAt < 4000 ? 45 : 5); let k; const made = (o) => { if (!o.made) { o.by = o.by || [...new Set([...o.on].flatMap((t) => [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => [t % S.W + a, ((t / S.W) | 0) + b]))).filter(([i, j]) => inMap(i, j)).map(([i, j]) => (j >> 3) * 4096 + (i >> 3)))]; o.made = o.by.every((b) => R.land.blocks.has(b)); } return o.made; }; // (made: its outline runs by plain tiles where a block of the land isn't drawn yet, and bulges into the blocks beside it)
  const go = (o) => !o.done && !(o.next > t0) && made(o); while (performance.now() < till && (k = L.find((o) => seen(o) && go(o)) || L.find(go))) { k.seen = seen(k); if ((k.work || (k.work = spKeel(k))).next().value) k.next = t0 + 45; } // (what comes in softly, a step at a time: spTop)
  for (const k of L) {
    if (k.done) k.work = null; if (!k.pic || !seen(k)) continue;
    if (k.id !== id || k.firm !== firm) {
      const c = k.lit || (k.lit = landCanvas(k.pic.width, k.pic.height)), g = c.getContext('2d'); k.id = id; k.firm = firm;
      g.globalCompositeOperation = 'copy'; g.drawImage(k.pic, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${id.split(',').map((v) => Math.round(v * 255 / 24)).join()})`; g.fillRect(0, 0, c.width, c.height);
      g.save(); g.setTransform(32, 0, 0, 32, (1 - k.x0) * 32, (1 - k.y0) * 32); g.clip(firm); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(k.pic, 0, 0); g.restore();
      g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high'; g.drawImage(k.cut, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = LESS_MOTION && LESS_MOTION.matches ? 1 : clamp((t0 - k.at) / 400, 0, 1); // (it comes in softly)
    for (const [a, b, n] of k.runs) {
      const i = k.x0 - 1 + a, j = k.y0 - 1 + b; if (i > v1.x || i + n < v0.x || j > v1.y || j + 1 < v0.y) continue;
      const x = Math.round(ox + i * z), y = Math.round(oy + j * z); ctx.drawImage(k.lit, a * 32, b * 32, n * 32, 32, x, y, Math.round(ox + (i + n) * z) - x, Math.round(oy + (j + 1) * z) - y);
    }
    ctx.globalAlpha = 1;
  }
}
/**
 * How rock k's top lies toward the sun, into SPL.tops: the whole map at 6 px a tile, two pictures side by side, what catches the light and what turns from it.
 * Each rock is rounded off toward its rim, rises and falls in broad swells, and has a few craters and a ridge or two larger than those drawn on the ground,
 * their hollows full of pale dust, their shade thrown away from the sun. Soft and broad on purpose: robots stand on it. Made a few rows at a time, after its underside.
 */
function* spTop(k) {
  const q = SPL.q, W = S.W, x0 = k.x0 * q, y0 = k.y0 * q, w = k.w * q, h = k.h * q, Z = new Float32Array(w * h), on = (i, j) => i >= 0 && i < W && k.on.has(j * W + i), sd = k.x0 * 13 + k.y0 * 7, T = [...k.on].sort((a, b) => a - b), pit = [], ridge = [];
  const n1 = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, e = y - j, u = f * f * (3 - 2 * f), v = e * e * (3 - 2 * e); return (hash2(i, j, s) * (1 - u) + hash2(i + 1, j, s) * u) * (1 - v) + (hash2(i, j + 1, s) * (1 - u) + hash2(i + 1, j + 1, s) * u) * v; };
  for (let n = 0, most = Math.round(T.length / 55) + 1; n < 70 && pit.length < most; n++) { // (craters: whole on the rock, clear of each other and of what is built there at the start)
    const t = T[Math.floor(hash2(n, sd, 821) * T.length)], x = t % W + hash2(n, sd, 822), y = ((t / W) | 0) + hash2(n, sd, 823), r = 0.9 + 1.7 * hash2(n, sd, 824) ** 1.6; let ok = pit.every((p) => Math.hypot(p[0] - x, p[1] - y) > p[2] + r + 0.6) && !S.buildings.some((o) => Math.hypot(o.x + 1 - x, o.y + 1 - y) < r + 2.4);
    for (let a = 0; a < 8 && ok; a++) ok = on(Math.floor(x + Math.cos(a * 0.785) * r * 1.15), Math.floor(y + Math.sin(a * 0.785) * r * 1.15)); if (ok) pit.push([x, y, r]);
  }
  for (let n = 0; n < 1 + Math.floor(T.length / 180); n++) { const a = -0.9 + 1.1 * hash2(n, sd, 831), t = T[Math.floor((0.25 + 0.5 * hash2(n, sd, 832)) * T.length)]; ridge.push([t % W + 0.5, ((t / W) | 0) + 0.5, Math.cos(a), Math.sin(a), 3 + 5 * hash2(n, sd, 833)]); }
  const edge = new Float32Array((k.w + 2) * (k.h + 2)); for (const t of T) { const i = t % W, j = (t / W) | 0; let e = 3; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (!on(i + a, j + b)) e = Math.min(e, Math.hypot(Math.max(0, Math.abs(a) - 0.5), Math.max(0, Math.abs(b) - 0.5))); edge[(j - k.y0 + 1) * (k.w + 2) + i - k.x0 + 1] = e; }
  const E = (x, y) => { const u = x - k.x0 + 0.5, v = y - k.y0 + 0.5, i = u | 0, j = v | 0, f = u - i, e = v - j, o = j * (k.w + 2) + i; return (edge[o] * (1 - f) + edge[o + 1] * f) * (1 - e) + (edge[o + k.w + 2] * (1 - f) + edge[o + k.w + 3] * f) * e; };
  let m = 0; for (const t of T) {
    if (++m % 24 === 0) yield;
    for (let b = 0, i = t % W, j = (t / W) | 0; b < q; b++) for (let a = 0; a < q; a++) {
      const x = i + (a + 0.5) / q, y = j + (b + 0.5) / q, c = n1(x / 1.9, y / 1.9, 844 + sd), wx = x + 0.9 * (c - 0.5), wy = y - 0.8 * (c - 0.5);
      let v = 1.25 * smoothstep01(Math.min(1, E(x, y) / 2.8)) + 2.3 * n1((0.80 * wx + 0.60 * wy) / 5.2, (0.80 * wy - 0.60 * wx) / 4.6, 843 + sd) + 0.5 * c; // (askew: along the tiles its folds would show)
      for (const [cx, cy, r] of pit) { const X = wx - cx, Y = wy - cy, d = Math.sqrt(X * X + Y * Y) / r; if (d < 1.7) v += r * (d < 1 ? 0.50 * d * d * d - 0.34 : 0.16 * ((1.7 - d) / 0.7) ** 2); }
      for (const [cx, cy, ca, sa, l] of ridge) { const u = (wx - cx) * ca + (wy - cy) * sa, z = -(wx - cx) * sa + (wy - cy) * ca + 0.5 * Math.sin(u * 0.9 + sd), f = 1 - Math.abs(2 * u / l); if (f > 0 && z > -0.45 && z < 1.6) v += 0.55 * Math.min(1, f * 2.2) * (z < 0 ? smoothstep01(1 + z / 0.45) : (1 - z / 1.6) ** 2); }
      Z[((j - k.y0) * q + b) * w + (i - k.x0) * q + a] = v + 0.01;
    }
  }
  const at = (x, y, f) => { if (x < 0 || y < 0 || x >= w || y >= h) return f; const v = Z[y * w + x]; return v || f; }, g = SPL.tops.getContext('2d'), two = [0, 1].map(() => g.createImageData(w, h)), [A, B] = two.map((i) => i.data);
  for (let y = 0, o = 0; y < h; y++) { if (y % 24 === 23) yield; for (let x = 0; x < w; x++, o++) {
    const z = Z[o]; if (!z) continue; const gx = (at(x + 1, y, z) - at(x - 1, y, z)) * q / 2, gy = (at(x, y + 1, z) - at(x, y - 1, z)) * q / 2, lean = (gx * 0.62 + gy * 0.58) * 1.18 - 0.20 * ((x / w - 0.5) * 1.3 + (y / h - 0.5) * 1.1); let up = 0; // (up: how far something toward the sun stands over the light's way here)
    for (let n = 1; n <= 6; n++) { const d = n * 1.5; up = Math.max(up, at(Math.round(x - 0.73 * d), Math.round(y - 0.68 * d), 0) - z - 0.62 * d / q); }
    const l = clamp(lean, 0, 1) * (1 - Math.min(1, up * 6)), low = clamp(((at(x - 7, y, z) + at(x + 7, y, z) + at(x, y - 7, z) + at(x, y + 7, z)) / 4 - z) * 1.4, 0, 1), p = o * 4; // (low: a hollow, with dust in it)
    A[p] = 255; A[p + 1] = 247; A[p + 2] = 232; A[p + 3] = 255 * Math.min(0.74, 1.05 * l + 0.14 * low); B[p] = 9; B[p + 1] = 14; B[p + 2] = 32; B[p + 3] = 255 * Math.min(0.60, 0.72 * clamp(-lean, 0, 1) + 0.42 * Math.min(1, up * 4));
  } }
  const pics = two.map((i) => { const c = landCanvas(w, h); c.getContext('2d').putImageData(i, 0, 0); return c; }), N = !k.seen || LESS_MOTION && LESS_MOTION.matches ? 1 : 8; // (all at once where nobody looks: the light kept for the screen is made again at each step)
  for (k.step = 1; k.step <= N; k.step++) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 / N; pics.forEach((c, n) => g.drawImage(c, x0 + n * W * q, y0)); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if (k.step < N) yield 1; } // (added up softly, so it doesn't jump in; drawn, not put: a rock's box may reach over its neighbour's)
}
/** The same into the light's picture b (spaceBedLight), under the lamps: x0, y0, q: the map's corner and a tile in it. amb: the hour's light (in the dark there is little to catch). */
function spTops(b, x0, y0, q, amb) {
  const A = SPACE_NEW.tops && R.grave && S.grave && S.grave.hulks.find((h) => h.kind === 'arb'), up = Math.min(1, (amb[0] + amb[1] + amb[2]) / 1.9);
  if (A) { b.globalAlpha = 0.50 * up * up; b.fillStyle = 'rgb(255,236,206)'; b.fillRect(x0 + (A.x0 - 1) * q, y0 + (A.y0 - 1) * q, (A.x1 - A.x0 + 3) * q, (A.y1 - A.y0 + 3) * q); b.globalAlpha = 1; } // (the Arbiter still keeps its own light on its deck by day: small dark robots stand on pale paint)
  const c = SPL.tops; if (!SPACE_NEW.tops || !c || SPL.isleFor !== S || R.orbital || R.grave) return;
  const W = c.width / 2, H = c.height, w = S.W * q, h = S.H * q, k = Math.min(1, (amb[0] + amb[1] + amb[2]) / 1.9);
  b.globalCompositeOperation = 'source-over'; b.globalAlpha = 0.35 + 0.65 * k; b.drawImage(c, W, 0, W, H, x0, y0, w, h); b.globalAlpha = k; b.drawImage(c, 0, 0, W, H, x0, y0, w, h); b.globalAlpha = 1; b.globalCompositeOperation = 'screen';
}
/** What hangs below the decks, before the map is laid over the sky: the hull under every south edge, and on The Graveyard the wrecks' frames standing out from under their other torn sides. */
function spaceHull(ctx, ox, oy, z, v0, v1) {
  if (R.void && !R.orbital && !R.grave) spKeels(ctx, ox, oy, z, v0, v1);
  if (!SPACE_NEW.hull || !(R.orbital || R.vf || R.grave) || !ART['hull-orb-face'] || !ART['hull-orb-lamps']) return;
  spFixed(); const px = 16 * z * (R.dpr || 1), wreck = R.grave && gvReady(), at = (i, l, s) => (((i + Math.floor(hash2(l, 5, s) * 16)) % 16) + 16) % 16;
  const H = SPL.hull.length ? spTinted('hull-orb-face', 'hull-orb-lamps', px) : null, W = H ? H.width / 16 : 0;
  for (const [i, j] of SPL.hull) if (i > v0.x - 1 && i < v1.x && j > v0.y - 2 && j < v1.y) { const x = Math.round(ox + i * z), y = Math.round(oy + j * z); ctx.drawImage(H, at(i, j - 1, 97) * W, 0, W, H.height, x, y, Math.round(ox + (i + 1) * z) - x, Math.round(oy + (j + 2) * z) - y); }
  if (SPL.truss.length && ART['orb-truss']) { const G = spTinted('orb-truss', '', px / 2), u = G.width / 8; for (const [i, j] of SPL.truss) if (i > v0.x - 1 && i < v1.x && j > v0.y - 2 && j < v1.y) { const x = Math.round(ox + i * z), y = Math.round(oy + j * z); ctx.drawImage(G, (i & 7) * u, 0, u, G.height, x, y, Math.round(ox + (i + 1) * z) - x, z); } }
  if (!wreck || !SPL.torn.length) return;
  const K = spTinted('grave-skirt', '', px), F = spTinted('hull-grave-face', 'hull-grave-lamps', px), q = K.width / 16, d = K.height / 3, u = F.width / 16, D = 0.95, I = 0.35;
  const hang = (i, j, s, e) => { // (side s of tile (i, j), and as much of the strip past its low end as e: a corner's)
    const x = Math.round(ox + i * z), y = Math.round(oy + j * z), x1 = Math.round(ox + (i + 1) * z), y1 = Math.round(oy + (j + 1) * z);
    if (s === 1) ctx.drawImage(F, at(i, j + e, 97) * u, 0, u, F.height, x, y1 - I * z, x1 - x, (2 + I) * z);
    else if (s === 0) ctx.drawImage(K, at(i, j + e, 98) * q, 0, q, d, x, y - (D - I) * z, x1 - x, D * z);
    else { ctx.save(); ctx.transform(0, 1, 1, 0, s === 2 ? x - (D - I) * z : x1 - I * z, y); ctx.drawImage(K, at(j, i + e, 99) * q, (s - 1) * d, q, d, 0, 0, y1 - y, D * z); ctx.restore(); }
  };
  for (const [i, j, s, P, di, dj] of SPL.torn) {
    if (i < v0.x - 2 || i > v1.x + 1 || j < v0.y - 3 || j > v1.y + 1) continue;
    if (!P) { hang(i, j, s, 0); continue; }
    ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z); ctx.clip(P); ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0); hang(i + di, j + dj, s, 0); ctx.restore();
  }
}
/** What shines by itself on the coaming (drawn over the light, outside its clip). */
function spaceLamps(ctx, ox, oy, z, v0, v1) {
  if (!SPACE_NEW.hull) return;
  const st = TOD.active ? todNow() : null, T = SPACE_NEW.lamps, k = st ? T[st.a] + (T[st.b] - T[st.a]) * st.f : T.day, L = spFixed();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, , , c, d] of L) if (x > v0.x - 1 && x < v1.x + 1 && y > v0.y - 1 && y < v1.y + 1) { const s = d * z, P = spPool(c); ctx.globalAlpha = 0.25 + 0.7 * k; ctx.drawImage(P, ox + x * z - s, oy + y * z - s, 2 * s, 2 * s); }
  ctx.restore();
}

/* ------------------------------------------------------------------ dust and ice adrift */

/** Specks of ice and dust adrift, most of them faint, a few catching the sun for a moment as they turn. Two depths; still with reduced motion. */
function spaceDust(ctx, ox, oy, z) {
  const most = SPACE_NEW.dust && SPACE_NEW.dust[gfxStep()]; if (!most) return;
  const T = natStill() || (LESS_MOTION && LESS_MOTION.matches) ? 0 : R.time, N = Math.round(most * clamp((R.w * R.h) / 2073600, 0.3, 2)), W = R.w + 40, H = R.h + 40, wrap = (v, n) => ((v % n) + n) % n;
  ctx.save(); ctx.fillStyle = 'rgb(214,226,244)';
  for (let n = 0; n < N; n++) {
    const a = hash2(n, 1, 733), c = hash2(n, 2, 733), d = hash2(n, 3, 733), par = n % 3 ? 0.55 + 0.35 * d : 1.05 + 0.3 * d;
    const x = wrap(a * W * 7 + ox * par + T * (2.5 + 4 * c), W) - 20, y = wrap(c * H * 7 + oy * par + T * (1.2 + 2.4 * d), H) - 20, f = Math.max(0, Math.sin(T * (0.5 + 0.8 * a) + n * 2.4)) ** 14, s = 0.5 + 0.9 * d * d + 0.5 * f;
    ctx.globalAlpha = 0.13 + 0.17 * d + 0.6 * f; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
  }
  ctx.restore();
}

/** Is what flies over open space, with nothing under it for its shadow or its light to fall on? */
function spOverVoid(u) { const i = Math.floor(u.x + 0.35), j = Math.floor(u.y + 0.5); return !!R.void && (!inMap(i, j) || S.terrain[tIdx(i, j)] === T_CHASM); }

/** The sheet of a rock's 16 turns at this hour, about `px` wide: in the light the ships and wreckage beside it are in (SPACE_LIT.hour), but Ore and Crystal keep more of their own colour, and Crystal shines a little by itself. Made once per change of light. */
function spRockSheet(kind, A, px) {
  const m = artMip(A, px), H = litHour() && SLIT.hourId, id = kind + '|' + m.width; let e = SPL.rockPic && SPL.rockPic.get(id); if (H === 'day') return m;
  if (e && e.hour === H && e.for === (R.gpuResets || 0)) return e.c;
  if (e && e.for === (R.gpuResets || 0) && SLIT.spent > SPACE_LIT.ms) return e.c;
  const t0 = performance.now(), st = todNow(), C = SPACE_NEW, N = SLIT.hour, D = SPACE_LIT.hour.day, c = [0, 1, 2].map((n) => clamp((N[n] * 0.60 + N[3 + n] * 0.66) / (D[n] * 0.60 + D[3 + n] * 0.66), 0, 1) ** 1.3), lamp = C.lamps[st.a] + (C.lamps[st.b] - C.lamps[st.a]) * st.f, W = m.width, h = m.height;
  if (!e) { e = { c: document.createElement('canvas') }; e.c.width = W; e.c.height = h; (SPL.rockPic = SPL.rockPic || new Map()).set(id, e); }
  const g = e.c.getContext('2d', { willReadFrequently: true }); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, h); g.drawImage(m, 0, 0);
  try {
    const im = g.getImageData(0, 0, W, h), q = im.data, ore = kind.startsWith('ore'), gem = kind.startsWith('crystal'), shine = gem ? 0.34 * lamp : 0.10 * lamp;
    for (let o = 0; o < q.length; o += 4) {
      if (!q[o + 3]) continue;
      const r = q[o], v = q[o + 1], u = q[o + 2], own = ore ? clamp((r - u * 1.35) / 50, 0, 1) : gem ? clamp((u - v * 1.2) / 45, 0, 1) : 0, k = own * 0.45, s = own * shine;
      q[o] = r * (c[0] + (1 - c[0]) * k + s); q[o + 1] = v * (c[1] + (1 - c[1]) * k + s); q[o + 2] = u * (c[2] + (1 - c[2]) * k + s);
    }
    g.putImageData(im, 0, 0);
  } catch (err) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(6,9,20,${0.8 * (1 - (c[0] + c[1] + c[2]) / 3)})`; g.fillRect(0, 0, W, h); }
  e.hour = H; e.for = R.gpuResets || 0; SLIT.spent += performance.now() - t0; return e.c;
}
/** A drifting rock (`kind`: plain, ore, crystal; -2 and -3 its other shapes), turned by `spin`: the two of its 16 pictures nearest that turn, one fading into the other, so the light stays where it is. */
function spaceRock(ctx, kind, x, y, size, spin) {
  const A = SPACE_NEW.rock && ART['rock-' + kind + '-turn']; if (!A) return false;
  const st = Math.PI / 8, n = Math.floor(spin / st), f = spin / st - n, m = spRockSheet(kind, A, size * 4 * (R.dpr || 1)), c = m.width / 4, one = (k, turn, al) => { const v = ((k % 16) + 16) % 16; ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.rotate(turn); ctx.drawImage(m, (v % 4) * c, (v >> 2) * c, c, c, -size / 2, -size / 2, size, size); ctx.restore(); };
  one(n, f * st, 1); if (f > 0.02) one(n + 1, (f - 1) * st, f);
  return true;
}

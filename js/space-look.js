'use strict';
/* global R, S, ART, TP, T_CHASM, T_GROUND, RES, LESS_MOTION, PLAYER_COLORS, TOD, SPACE_LOOK, artMip, bdef, clamp, drawArtRaw, gfxStep, hash2, inMap, landCanvas, natStill, orbTile, orbVoidAt, tIdx, terrAt, todNow, todGradeGround, vfStationAt, weatherOn */
/*
 * The space maps' look (ART_GUIDE.md, "Space: the shared look"): worn plates that never repeat, a coaming round every deck, the
 * hull below it, rubble under what lies on the plates, one light over it all (Corvane's by day, lamps by night), dust and ice
 * in the sun. Pictures: renderer/terrain/space_deck.py, space_hull.py, space_rock.py. Looks only: nothing here touches the game.
 */
const SPACE_NEW = {
  deck: true, rim: true, hull: true, light: true, dust: true, rock: true, // (each can be turned off to see what it does)
  // The ground's light: [red, green, blue] for each time of day, how far its broad patches go either way, what is thrown back.
  amb: { morning: [0.68, 0.57, 0.54], day: [0.62, 0.635, 0.67], evening: [0.64, 0.46, 0.38], night: [0.145, 0.20, 0.31] },
  high: { morning: [0.65, 0.60, 0.59], evening: [0.57, 0.485, 0.455] }, // (the same out among the Ring's rocks, where no air reddens the low sun: The Ring, The Graveyard, The Void Fleet)
  lamps: { morning: 0.75, day: 0.6, evening: 1.1, night: 1.35 }, scatter: 0.06, cell: 11, own: { morning: 0.85, day: 0.95, evening: 0.7, night: 0.3 },
  // What hangs below the plates and rocks: the same light, by the same two rules (or a rust-red hull would hang under a grey deck).
  hullLow: { morning: [0.95, 0.72, 0.62], day: [1, 1, 1], evening: [0.80, 0.52, 0.42], night: [0.20, 0.25, 0.38] },
  hullHigh: { morning: [0.88, 0.80, 0.77], day: [1, 1, 1], evening: [0.72, 0.60, 0.56], night: [0.20, 0.25, 0.38] },
  get hullLit() { return R.orbital ? this.hullLow : this.hullHigh; },
  sides: { morning: 0.6, day: 0, evening: 1, night: 1 }, past: [0.4, 0.16], // (how strongly each building throws its own side's color round itself; past: and how far past the ground's own paint, and on The Graveyard's pale hull)
  warm: [255, 214, 160], cool: [150, 200, 255], crystal: [150, 120, 255],
  dust: { auto: 70, high: 110, ultra: 160 },
};

/* ------------------------------------------------------------------ what is baked: plates, coaming, hull, rubble */

/** A picture's piece (in its own fractions) into a box, from the size of it nearest what's wanted (`px`: how wide the whole picture would be drawn). */
function spPiece(ctx, art, u, v, w, h, x, y, dw, dh, px) {
  const m = artMip(art, px), W = m.width, H = m.height;
  ctx.drawImage(m, u * W, v * H, w * W, h * H, x, y, dw, dh);
}
/** The plates of a deck's tile: a quarter of the sheet for each 8 x 8 tiles, never the one beside it, each row of them set over by half; then the wear, over 24 tiles. */
function spDeck(ctx, i, j, x, y) {
  const k = ctx.hdScale || 1, bj = j >> 3, a = i + (bj & 1) * 4, bi = a >> 3, n = (((bi + 2 * bj) % 4) + 4 + Math.floor(hash2(bj >> 1, 3, 77) * 4)) % 4;
  spPiece(ctx, ART['orb-plate'], ((n & 1) * 8 + (a & 7)) / 16, ((n >> 1) * 8 + (j & 7)) / 16, 1 / 16, 1 / 16, x, y, TP, TP, 16 * TP * k);
  const w = ART['orb-wear']; if (!w) return;
  ctx.save(); ctx.globalCompositeOperation = 'overlay'; spPiece(ctx, w, (((i * 1 + 7) % 24) + 24) % 24 / 24, (((j + 5) % 24) + 24) % 24 / 24, 1 / 24, 1 / 24, x, y, TP, TP, 24 * TP * k); ctx.restore();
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
    const t = tIdx(i, j); if (!S.res[t] || S.terrain[t] !== T_GROUND) continue;
    const n = Math.floor(hash2(i, j, 41) * 4), c = (i + 0.5) * TP, d = (j + 0.5) * TP;
    ctx.save(); ctx.globalAlpha = 0.9; if (hash2(i, j, 42) < 0.5) { ctx.translate(2 * c, 0); ctx.scale(-1, 1); } spPiece(ctx, A, n / 4, 0, 1 / 4, 1, c - TP, d - TP, 2 * TP, 2 * TP, 8 * TP * (ctx.hdScale || 1)); ctx.restore();
  }
}

/* ------------------------------------------------------------------ the light */

const SPL = { buf: null, pat: null, pool: new Map(), side: {}, at: null };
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
/** The deck's own lamps, once a map: one at every outer corner of its coaming and every sixth tile of it, and the tiles of hull with lamps of their own. */
function spFixed() {
  if (SPL.at === S) return SPL.lamps;
  SPL.at = S; const L = SPL.lamps = [], hull = SPL.hull = [], open = (i, j) => orbVoidAt(i, j), deck = (i, j) => inMap(i, j) && S.terrain[tIdx(i, j)] !== T_CHASM && !S.ramp[tIdx(i, j)];
  if (!R.orbital && !R.vf) return L;
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    if (!deck(i, j) || (R.vf && !vfStationAt(i, j))) continue;
    const n = open(i, j - 1), s = open(i, j + 1), w = open(i - 1, j), e = open(i + 1, j);
    if ((n || s) && (w || e)) L.push([i + (w ? 0.15 : 0.85), j + (n ? 0.15 : 0.85), 3.1, 0.66]);
    if (s) hull.push([i, j + 1]);
  }
  return L;
}
/** The light over the decks and all that lies on them, in one small picture: the hour's own times the patches, then every lamp; multiplied over the ground. */
function spaceBedLight(ctx, ox, oy, z, v0, v1) {
  const C = SPACE_NEW, st = typeof todNow === 'function' && TOD.active ? todNow() : { a: 'day', b: 'day', f: 0 }, mix = (T) => { const a = T[st.a], b = T[st.b]; return Array.isArray(a) ? a.map((v, n) => v + (b[n] - v) * st.f) : a + (b - a) * st.f; };
  const amb = mix(R.orbital ? C.amb : { ...C.amb, ...C.high }), lamp = mix(C.lamps), own = mix(C.own), k = 0.25, w = Math.ceil(R.w * k), h = Math.ceil(R.h * k), q = z * k, x0 = ox * k, y0 = oy * k;
  if (gfxStep() === 'saver') { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${amb.map((v) => Math.round(v * 255)).join()})`; ctx.fillRect(0, 0, R.w, R.h); ctx.restore(); return; }
  const B = SPL.buf || (SPL.buf = document.createElement('canvas')); if (B.width !== w || B.height !== h) { B.width = w; B.height = h; }
  const b = B.getContext('2d'); b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; b.imageSmoothingEnabled = true;
  b.fillStyle = `rgb(${amb.map((v) => Math.round(v * 255)).join()})`; b.fillRect(0, 0, w, h);
  // (the lighter patches only as light as the hour allows: at night they'd be grey daylight on a blue deck)
  const [P, N] = spPatches(), lit = Math.min(1, (amb[0] * 0.3 + amb[1] * 0.59 + amb[2] * 0.11) / 0.635) ** 1.15;
  b.drawImage(N, x0 - 4 * q, y0 - 4 * q, N.width * q, N.height * q); b.globalAlpha = lit; b.drawImage(P, x0 - 4 * q, y0 - 4 * q, P.width * q, P.height * q); b.globalAlpha = 1;
  duskLineLight(b, k, ox, oy, z); // (dusk and dawn: the line between day and night sweeping over the land, js/sunset.js)
  b.globalCompositeOperation = 'screen';
  const put = (x, y, r, a, c) => { if (x < v0.x - r || x > v1.x + r || y < v0.y - r || y > v1.y + r) return; const s = r * q; b.globalAlpha = Math.min(1, a * lamp); b.drawImage(spPool(c), x0 + x * q - s, y0 + y * q - s, s * 2, s * 2); };
  for (const [x, y, r, a] of spFixed()) put(x, y, r, a, C.warm);
  // (in the dark each robot and building throws a small pool of its own side's color too, so friend and foe are told apart at a glance)
  const dark = Math.min(1, (1 - lit) * 1.5), side = (p) => { const h = ownerColor(p); return SPL.side[h] || (SPL.side[h] = [1, 3, 5].map((n) => parseInt(h.slice(n, n + 2), 16))); };
  const glow = mix(C.sides), near = []; // (the buildings' own, from dusk on)
  for (const o of S.buildings) {
    if (!buildingNightOn(o)) continue; // (not built yet, cut off or shorted: dark)
    const s = BDEFS[o.type].foot || 1, c = bCentre(o), w = o.type === 'wall' ? 0.4 : 1, r = s / 2 + 1.3;
    put(c.x, c.y, (2.6 + s) * w, (0.62 - 0.44 * glow) * w, C.warm); // (less of the warm light as its own comes up: the two together are white)
    if (glow > 0.03 && c.x > v0.x - r && c.x < v1.x + r && c.y > v0.y - r && c.y < v1.y + r) { const h = side(o.owner); b.globalAlpha = glow * w; b.drawImage(spSpill(h, s), x0 + (c.x - r) * q, y0 + (c.y - r) * q, 2 * r * q, 2 * r * q); near.push([c.x, c.y, s, h, w]); }
  }
  for (const u of S.bots) {
    if (u.dead || u.inside || u.ride >= 0 || u.alt || u.x < v0.x - 4 || u.x > v1.x + 4 || u.y < v0.y - 4 || u.y > v1.y + 4) continue;
    put(u.x, u.y, 1.5, 0.42, C.cool); if (dark > 0.05) put(u.x, u.y, 1.25, 0.9 * dark, side(u.owner));
    const a = u.rface === undefined ? u.face || 0 : u.rface, L = 3.4 * q; b.globalAlpha = Math.min(1, 0.72 * lamp); b.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x0 + u.x * q, y0 + u.y * q); b.drawImage(spCone(), 0.2 * q, -L * 0.4, L, L * 0.8); b.setTransform(1, 0, 0, 1, 0, 0);
  }
  for (let j = Math.max(0, Math.floor(v0.y) - 2); j < Math.min(S.H, v1.y + 2); j++) for (let i = Math.max(0, Math.floor(v0.x) - 2); i < Math.min(S.W, v1.x + 2); i++) {
    const r = S.res[tIdx(i, j)]; if (!r) continue; if (r === 4) put(i + 0.5, j + 0.5, 1.6, 0.4, C.crystal);
    b.globalAlpha = own; b.drawImage(spPool([255, 255, 255]), x0 + (i - 0.35) * q, y0 + (j - 0.35) * q, 1.7 * q, 1.7 * q); // (a deposit keeps its own colours by day)
  }
  b.globalAlpha = 1;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(B, 0, 0, w, h, 0, 0, w / k, h / k);
  if (lamp > 0.9 && gfxStep() !== 'auto') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = C.scatter * lamp; ctx.drawImage(B, 0, 0, w, h, 0, 0, w / k, h / k); } // (a little of it back as haze round the lamps, not on Auto: a second pass over the whole screen)
  // (close round each building the light is stronger than white paint can show: there the plates come up past their own colour, seams and all)
  if (glow > 0.03) { const past = C.past[R.grave ? 1 : 0]; ctx.globalCompositeOperation = 'color-dodge'; for (const [x, y, s, c, w] of near) { const r = s / 2 + 1.3; ctx.globalAlpha = glow * w; ctx.drawImage(spSpill(c.map((v) => Math.round(v * past)), s), ox + (x - r) * z, oy + (y - r) * z, 2 * r * z, 2 * r * z); } }
  ctx.restore();
}
/** The hull under every south edge, before the map is laid over the sky: in the planet's light at this hour (its picture tinted once per change of light), its own lamps on it. */
function spaceHull(ctx, ox, oy, z, v0, v1) {
  const A = ART['hull-orb-face'], G = ART['hull-orb-lamps']; if (!SPACE_NEW.hull || !(R.orbital || R.vf) || !A || !G) return;
  const st = TOD.active ? todNow() : { a: 'day', b: 'day', f: 0 }, C = SPACE_NEW, a = C.hullLit[st.a], b = C.hullLit[st.b], c = a.map((v, n) => Math.round((v + (b[n] - v) * st.f) * 32) * 8 - 1).map((v) => clamp(v, 0, 255)), k = Math.round((C.lamps[st.a] + (C.lamps[st.b] - C.lamps[st.a]) * st.f) * 16) / 16;
  const m = artMip(A, 16 * z * (R.dpr || 1)), id = c.join() + k + '|' + m.width;
  if (SPL.hullId !== id) {
    SPL.hullId = id; const H = SPL.hullPic || (SPL.hullPic = document.createElement('canvas')); H.width = m.width; H.height = m.height; const g = H.getContext('2d');
    g.drawImage(m, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${c.join()})`; g.fillRect(0, 0, H.width, H.height);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 + 0.75 * k; g.drawImage(G.img, 0, 0, H.width, H.height); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over';
  }
  spFixed(); const H = SPL.hullPic, W = H.width / 16;
  for (const [i, j] of SPL.hull) if (i > v0.x - 1 && i < v1.x && j > v0.y - 2 && j < v1.y) { const u = (((i + Math.floor(hash2(j - 1, 5, 97) * 16)) % 16) + 16) % 16, x = Math.round(ox + i * z), y = Math.round(oy + j * z); ctx.drawImage(H, u * W, 0, W, H.height, x, y, Math.round(ox + (i + 1) * z) - x, Math.round(oy + (j + 2) * z) - y); }
}
/** What shines by itself on the coaming (drawn over the light, outside its clip). */
function spaceLamps(ctx, ox, oy, z, v0, v1) {
  if (!SPACE_NEW.hull) return;
  const st = TOD.active ? todNow() : null, T = SPACE_NEW.lamps, k = st ? T[st.a] + (T[st.b] - T[st.a]) * st.f : T.day, L = spFixed();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const P = spPool(SPACE_NEW.warm);
  for (const [x, y] of L) if (x > v0.x - 1 && x < v1.x + 1 && y > v0.y - 1 && y < v1.y + 1) { const s = 0.30 * z; ctx.globalAlpha = 0.25 + 0.7 * k; ctx.drawImage(P, ox + x * z - s, oy + y * z - s, 2 * s, 2 * s); }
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

/** A drifting rock, turned by `spin`: the two of its 16 pictures nearest that turn, one fading into the other, so the light stays where it is. */
function spaceRock(ctx, kind, x, y, size, spin) {
  const A = SPACE_NEW.rock && ART['rock-' + kind + '-turn']; if (!A) return false;
  const st = Math.PI / 8, n = Math.floor(spin / st), f = spin / st - n, m = artMip(A, size * 4 * (R.dpr || 1)), c = m.width / 4, one = (k, turn, al) => { const v = ((k % 16) + 16) % 16; ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.rotate(turn); ctx.drawImage(m, (v % 4) * c, (v >> 2) * c, c, c, -size / 2, -size / 2, size, size); ctx.restore(); };
  one(n, f * st, 1); if (f > 0.02) one(n + 1, (f - 1) * st, f);
  return true;
}

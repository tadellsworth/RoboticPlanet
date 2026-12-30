'use strict';
/*
 * The Gray Sound's sea bed and its light (looks only: nothing here changes a game, js/ocean.js has the rules).
 *
 * - The bed. The silt, rock, ooze, plants and deposits are a biome's own art (art/biomes/seafloor, made by
 *   renderer/tools/render_seabed.sh) and are painted by paintTile like any biome's. Three things are added here: the drifts
 *   (one soft grey picture over 16 x 16 tiles, laid on in "overlay", so the ripples and the shade of the silt never repeat
 *   in view), the bits scattered on it (stones, shells, sea stars, worm casts), and the crags' worn, uneven edges.
 * - The light. It is always dark down there, and water swallows red light first: open ground is lit by a faint teal glow,
 *   a little brighter here and there and drifting slowly, and what a lamp reaches comes up warm close by and green further
 *   out. All of it is one small picture of the light (seaBedLight), multiplied over the ground, then a little of it added
 *   again for the light the silt in the water throws back. Lamps are gathered by seaBedLamps ({ x, y, r, c, k }: tiles,
 *   tiles, [r, g, b] 0..1, strength), and the robots' headlamps come from js/ocean-robots-ui.js (suitBeams). Nothing else lays
 *   light on the ground here: what is drawn later and shines on it says so with seaShine, or seaFlare for one frame.
 * - What stands in the open is drawn in its night picture where its own lamps shine, and in the sea's teal where they don't
 *   (seaVariant). Under whole glass, and in a flooded dome, js/ocean-ui.js picks the light instead (seaLight).
 * - Marine snow: pale specks sinking through the water. Not on Saver, nor with reduced motion.
 */

const SEA_BED = {
  amb: [0.13, 0.35, 0.43],     // the water's own light on open ground, by colour
  scatter: 0.075,              // how much of the light falling on the ground the water throws back
  edge: 48,                    // tiles past the map the light's slow patches go on for
  snow: { auto: 120, high: 150, ultra: 220 }, // specks on a 1920 x 1080 screen
  dome: [1, 0.66, 0.4], lamp: [1, 0.95, 0.82], sub: [0.92, 0.96, 0.84], street: [1, 0.72, 0.42], crystal: [0.5, 0.55, 1],
  fert: { m: 24, cut: 0.5, wob: 0.75, fade: 0.26, freq: 2.6 }, // the edge of the rich ooze (FERT_EDGE)
  shine: new Map(), flares: [], tex: {}, patches: null, buf: null, tod: null, made: { t: -1, n: 0 }, used: false,
  bare: new Map(), shade: null, // the walls' pictures without their sun shadows, and the soft shade at their feet (seaBareWall, seaWallShade)
};
// How what stands in the open is lit where its own lamps don't reach.
Object.assign(TOD_TIMES, { sea: { ...TOD_TIMES.night, mul: [0.32, 0.56, 0.62], add: [0.01, 0.03, 0.038] } });

/* ------------------------------------------------------------------ the bed (painted into the map: paintTile) */

/** The drifts over tile (i, j) of the silt, whose corner is at (x, y), and the shade of any crag beside it. */
function seaDrifts(ctx, i, j, x, y) {
  if (S.reef) return; // (its sand has ripples of its own: coralGround)
  const a = ART['drifts-seafloor'];
  if (a) {
    const n = a.img.width / 16;
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(a.img, (i & 15) * n, (j & 15) * n, n, n, x, y, TP, TP);
    ctx.restore();
  }
  if (S.terrain[tIdx(i, j)] === T_GROUND) for (let q = 0; q < 9; q++) if (q !== 4 && seaRockAt(i + (q % 3) - 1, j + ((q / 3) | 0) - 1)) { seaCrag(ctx, i, j, x, y, null); break; }
}
/** Is there a crag on tile (i, j) (none past the map's edge)? */
function seaRockAt(i, j) { return inMap(i, j) && S.terrain[tIdx(i, j)] === T_ROCK && !(iceOn() && iceWallAt(tIdx(i, j))) && !S.reef; } // (a heap of ice stands on the silt by itself: js/ocean-ice-ui.js)

// The scattered bits' picture (bits.webp): eight across, four rows; how often each row comes up, and which of the last two are rarer.
const SEA_BITS = { cols: 8, rows: 4, odds: [0.58, 0.8, 0.9, 1] };

/** What lies on open tile (i, j) of the sea bed: often nothing, a stone or two, sometimes a shell or something alive. More of it in some places than in others. */
function seaBits(ctx, i, j, x, y, t) {
  if (S.reef) { coralBits(ctx, i, j, x, y, t); return; } // (js/ocean-reef-ui.js)
  const a = ART['bits-seafloor'];
  if (!a || S.road[t] || S.res[t] || S.ramp[t] || (S.decor && S.decor[t]) || (S.fert && S.fert[t]) || (S.rail && S.rail[t]) || (S.crater && S.crater[t])) return;
  const thick = clamp((fbm(i / 7, j / 7, 6121, 3) - 0.42) * 3.2, 0, 1), n = a.img.width / SEA_BITS.cols;
  for (let k = 0; k < 2; k++) {
    if (hash2(i * 3 + k, j * 5 - k, 6122) > (k ? 0.02 + 0.22 * thick : 0.07 + 0.34 * thick)) continue;
    const h = hash2(i + 7 * k, j - 3 * k, 6123), row = SEA_BITS.odds.findIndex((o) => h < o), col = Math.floor(hash2(i - k, j + 11 * k, 6124) * SEA_BITS.cols);
    // (a stone can be of any size; the living things are all about the same)
    const s = TP * (row ? 0.4 + 0.14 * hash2(j, i + k, 6125) : 0.3 + 0.3 * hash2(j, i + k, 6125) ** 2);
    ctx.drawImage(a.img, col * n, row * n, n, n, x + (TP - s) * hash2(i, j + k, 6126), y + (TP - s) * hash2(i + k, j, 6127), s, s);
  }
}

/**
 * The Stone, Ore or Crystals (`k`: their art's name) on tile (i, j): one of three pictures, set a little off the tile's
 * middle and at its own size, so a field of them isn't a grid of copies. In the ground lies the deposit in plain light, which
 * the water then darkens and a lamp brings out; with `glow`, what is added over it on the screen (drawResGlow), which
 * makes it look as it was rendered for the deep (renderer/post/ocean/sea_deposits.py). Without a tile (a sign or an icon,
 * on no dark ground) both in one.
 */
function seaDeposit(k, i, j, glow) {
  if (S && S.reef) { const a = landDeposit(k, CORAL.land, i, j, glow); if (a !== undefined) return a; } // (in daylight: the beach's)
  const on = !!(i || j), v = on ? Math.floor(hash2(i * 3 + 1, j * 5 + 2, 6141) * 3) % 3 : 0, n = k + (v ? '-' + (v + 1) : ''), a = ART[n + '-seafloor'], g = ART[n + '-glow-seafloor'];
  if (!a) return ART[k + (glow ? '-glow' : '') + '-seafloor'] || null;
  const C = SEA_BED.whole || (SEA_BED.whole = {});
  if (on) {
    const of = glow ? g : a, q = Math.floor(hash2(i, j, 6142) * 8) % 8, id = n + (glow ? 'g' : '') + q;
    if (!of) return null;
    if (!C[id] || C[id].of !== of) C[id] = { ...of, of, n, mips: null, scale: 1.08 + 0.05 * (q % 4), anchor: [0.5 + 0.05 * Math.cos(q * 2.4), 0.5 + 0.05 * Math.sin(q * 2.4)] };
    return C[id];
  }
  return glow || !g ? (glow ? g || null : a) : seaDepositWhole(n);
}
/** Deposit picture `n` with both its parts in one: as it looks where there's light, or as a sign. */
function seaDepositWhole(n) {
  const C = SEA_BED.whole || (SEA_BED.whole = {}), a = ART[n + '-seafloor'], g = ART[n + '-glow-seafloor'];
  if (C[n] && C[n].of === g) return C[n];
  const s = g.img.width, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = s; x.drawImage(a.img, 0, 0, s, s); x.globalCompositeOperation = 'lighter'; x.drawImage(g.img, 0, 0, s, s);
  return (C[n] = { ...a, img: c, mips: null, of: g });
}
/** The deposit on tile (i, j) as it lies on a dome's floor about (cx, cy), `s` px to a tile, in the light of `name` (TOD_TIMES), with its shade on the plates. False: its pictures aren't in. */
function seaDepositDry(ctx, type, i, j, cx, cy, s, name) {
  const at = seaDeposit(RES[type].key, i, j, false);
  const day = S.reef && at && !at.n;
  if (!at || (!day && (!at.n || !ART[at.n + '-glow-seafloor']))) return false;
  if (day) { ctx.save(); ctx.translate(cx, cy); drawArtRaw(ctx, todGraded(at, name), 0, 0, s); ctx.restore(); return true; }
  const w = s * at.scale, x = cx - at.anchor[0] * w, y = cy - at.anchor[1] * w;
  ctx.drawImage(seaSit(), x, y + w * 0.24, w, w * 0.62);
  ctx.drawImage(artMip(todGraded(seaDepositWhole(at.n), name), w * (R.drawScale || 1)), x, y, w, w);
  if (name === 'drowned') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.35; ctx.drawImage(artMip(ART[at.n + '-glow-seafloor'], w * (R.drawScale || 1)), x, y, w, w); ctx.restore(); } // (some of its own light again, as out on the sea bed)
  return true;
}
/** The soft shade under what lies on a dome's floor. */
function seaSit() {
  return seaTex('sit', 64, 64, (g, n) => { const q = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); q.addColorStop(0, 'rgba(24,16,10,0.62)'); q.addColorStop(0.55, 'rgba(24,16,10,0.36)'); q.addColorStop(1, 'rgba(24,16,10,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n); });
}

/* Oil seeps. The puddle is made as on land (js/seep.js), but in this light its black was a hole in the ground, like a
 * little trench. Down here crude feeds things: pale and rust-coloured mats of them grow all round it, its skin shines in
 * oil's own colours, and drops of it let go and rise, amber at their edges. */

/** The mats' picture: threads and flakes of ochre, rust and bone, with gaps. One picture of 4 x 4 tiles, joined up with itself. */
function seaMat() {
  return seaTex('mat', 256, 256, (g, n) => {
    const im = g.createImageData(n, n), d = im.data, W = (x, y, f, q) => { let a = 0, m = 0.5; for (let k = 0; k < 4; k++) { a += m * seaLoop(x * f, y * f, f, q + k); f *= 2; m *= 0.5; } return a / 0.94; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n, y = j / n, a = W(x, y, 11, 1), b = W(x, y, 26, 11), c = W(x, y, 6, 21), o = (j * n + i) * 4, th = 1 - Math.min(1, Math.abs(a - 0.5) * 7), v = 0.55 + 0.75 * b;
      const pale = clamp((c - 0.42) * 5, 0, 1), C = [lerp(150, 158, pale), lerp(80, 114, pale), lerp(34, 70, pale)];
      for (let k = 0; k < 3; k++) d[o + k] = clamp(C[k] * v, 0, 255);
      d[o + 3] = 255 * clamp(0.12 + 0.6 * th + (b - 0.5) * 2.4 + (c - 0.5) * 1.6, 0, 1);
    }
    g.putImageData(im, 0, 0);
  });
}
/** Smooth noise over a square that joins up with itself after `f` cells. */
function seaLoop(x, y, f, q) {
  const i = Math.floor(x), j = Math.floor(y), u = smoothstep01(x - i), v = smoothstep01(y - j), h = (a, b) => hash2(((a % f) + f) % f, ((b % f) + f) % f, 6200 + q);
  return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
}
/** The film on the crude: bands of amber, rose and green, wound round one another, mostly dark. 3 x 3 tiles, joined up with itself. */
function seaFilm() {
  return seaTex('film', 192, 192, (g, n) => {
    const im = g.createImageData(n, n), d = im.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n, y = j / n, a = seaLoop(x * 4, y * 4, 4, 41), b = seaLoop(x * 4, y * 4, 4, 42), wx = x + 0.22 * (a - 0.5), wy = y + 0.22 * (b - 0.5);
      const f = 0.62 * seaLoop(wx * 4, wy * 4, 4, 43) + 0.38 * seaLoop(wx * 9, wy * 9, 9, 44), e = seaLoop(x * 3, y * 3, 3, 45), h = f * 17, o = (j * n + i) * 4;
      const k = clamp((e - 0.3) * 1.9, 0, 1) * (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(h * 2.1)));
      d[o] = 150 + 95 * Math.cos(h); d[o + 1] = 112 + 70 * Math.cos(h - 1.0); d[o + 2] = 84 + 84 * Math.cos(h - 2.9); d[o + 3] = 255 * k * 0.62;
    }
    g.putImageData(im, 0, 0);
  });
}
/** The tiles a seep's pool keeps off (a road, a building or a deposit beside it, a field: planted or not), as [x, y] in its box: its outline is made again when they change (seepGeometry). */
function seaSeepShut(sp) {
  const out = [];
  for (let j = 0; j < sp.H; j++) for (let i = 0; i < sp.W; i++) {
    const a = i + sp.ox, b = j + sp.oy;
    if (inMap(a, b) && (!seepCanCover(sp, tIdx(a, b)) || (S.fert && S.fert[tIdx(a, b)] && !sp.set.has(tIdx(a, b))))) out.push([i, j]);
  }
  return out;
}
/** The pool's field `a` at (x, y) (seepField), brought down to nothing toward those tiles, so that its edge bends round them as it does everywhere else. */
function seaSeepHold(shut, a, x, y, nl) {
  let d = 9; // (each a stone's shape, not a square's: its corners well rounded)
  for (const [i, j] of shut) d = Math.min(d, Math.hypot(Math.max(i + 0.3 - x, 0, x - i - 0.7), Math.max(j + 0.3 - y, 0, y - j - 0.7)) - 0.3);
  return d > 0.6 ? a : seepSmin(a, seepSstep(-0.03, 0.17, d) + 0.16 * nl, 0.4);
}
/** Seep sp in the ground, in map pixels: the mats, the stain, the black pool (drawSeepPuddle calls this down here). */
function seaSeepPuddle(ctx, sp) {
  const L = seepLook(), F = sp.F;
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round'; ctx.imageSmoothingEnabled = true;
  ctx.drawImage(seaSeepBed(sp), (sp.ox - SEEP_PAD) * TP, (sp.oy - SEEP_PAD) * TP, (sp.W + 2 * SEEP_PAD) * TP, (sp.H + 2 * SEEP_PAD) * TP);
  if (F > 0) {
    ctx.strokeStyle = 'rgba(16,12,8,0.13)'; for (let w = 0.27; w > 0.02; w -= 0.04) { ctx.lineWidth = w * TP; ctx.stroke(sp.wet); }
    ctx.fillStyle = `rgb(${L.body.join(',')})`; ctx.fill(sp.wet);
  }
  ctx.restore();
}
/** Its light in the night's glow map (additive, coarse): the mats' own colour, which the water has taken out of them. */
function seaSeepGlow(ctx, sp) {
  ctx.save(); ctx.lineJoin = 'round';
  for (const [w, a] of [[0.9, 0.035], [0.5, 0.045]]) { ctx.strokeStyle = `rgba(226,120,44,${a})`; ctx.lineWidth = w * TP; ctx.stroke(sp.full); }
  ctx.restore();
}
const SEEP_PAD = 0.6; // (how far round a seep's own box, in tiles, that picture reaches: the mats fade out past it)
/** A soft shape of seep sp in a picture of its box (64 px a tile): `path`, `w` tiles wider, blurred, at strength `a`; laid on as `how` says. (The shape itself is drawn far off to the left, only its blurred shadow falls in the picture.) */
function seaSeepSoft(sp, x, path, w, blur, a, how = 'source-over', rgb = '0,0,0') {
  const k = 64 / TP, far = 4096;
  x.save(); x.setTransform(k, 0, 0, k, (SEEP_PAD - sp.ox) * 64 - far, (SEEP_PAD - sp.oy) * 64); x.lineJoin = x.lineCap = 'round'; x.globalCompositeOperation = how;
  x.shadowColor = `rgba(${rgb},${a})`; x.shadowBlur = blur; x.shadowOffsetX = far; x.fillStyle = x.strokeStyle = '#000';
  if (w >= 0) x.fill(path); if (w) { x.lineWidth = Math.abs(w) * TP; x.stroke(path); }
  x.restore();
}
/** What lies under and round seep sp's pools: the bed dark with crude as far as they ever reached, and the mats on it, thinning out. 64 px a tile, made again when that changes. */
function seaSeepBed(sp) {
  if (sp.bed && sp.bed.of === sp.full) return sp.bed.c;
  const c = sp.bed ? sp.bed.c : document.createElement('canvas'), g = c.getContext('2d');
  c.width = Math.ceil((sp.W + 2 * SEEP_PAD) * 64); c.height = Math.ceil((sp.H + 2 * SEEP_PAD) * 64);
  seaSeepSoft(sp, g, sp.full, 0.34, 28, 0.6); seaSeepSoft(sp, g, sp.full, 0.06, 10, 0.3); seaSeepSoft(sp, g, sp.full, 0, 16, 0.6, 'destination-out'); // (fewer where the crude itself lay)
  g.globalCompositeOperation = 'source-in'; g.fillStyle = g.createPattern(seaMat(), 'repeat'); g.fillRect(0, 0, c.width, c.height);
  seaSeepSoft(sp, g, sp.full, 0.08, 22, 0.55, 'destination-over', '12,11,9');
  sp.bed = { of: sp.full, c };
  return c;
}
/** The mats in their own colours, to be added over seep sp close up, and the soft light along its pools' edges: 64 px a tile, made again when the pools change. */
function seaSeepOver(sp) {
  if (sp.over && sp.over.of === sp.wet) return sp.over.c;
  const [c, m] = sp.over ? sp.over.cs : [0, 0].map(() => document.createElement('canvas')), g = c.getContext('2d'), q = m.getContext('2d'), k = 64 / TP, far = 4096, bx = (SEEP_PAD - sp.ox) * 64, by = (SEEP_PAD - sp.oy) * 64;
  c.width = m.width = Math.ceil((sp.W + 2 * SEEP_PAD) * 64); c.height = m.height = Math.ceil((sp.H + 2 * SEEP_PAD) * 64);
  const soft = (x, path, w, blur, a, cut) => seaSeepSoft(sp, x, path, w, blur, a, cut ? 'destination-out' : 'source-over');
  soft(g, sp.full, 0.28, 30, 0.5); soft(g, sp.full, 0.04, 9, 0.3); soft(g, sp.full, 0, 16, 0.6, true);
  if (sp.F > 0) { soft(g, sp.wet, 0.05, 7, 1, true); soft(g, sp.wet, 0, 0, 1, true); } // (none on the pool, nor right at its edge: it is wet there)
  g.globalCompositeOperation = 'source-in';
  const P = g.createPattern(seaMat(), 'repeat'); g.fillStyle = P; g.fillRect(0, 0, c.width, c.height);
  if (sp.F > 0) { // the lip: light along the side nearest us, stronger here and weaker there
    soft(q, sp.wet, 0, 0, 1); 
    q.globalCompositeOperation = 'destination-out'; q.shadowColor = '#000'; q.shadowBlur = 5; q.shadowOffsetX = far - 1.6; q.shadowOffsetY = -4.2;
    q.setTransform(k, 0, 0, k, bx - far, by); q.fill(sp.wet); q.setTransform(1, 0, 0, 1, 0, 0); q.shadowColor = 'transparent';
    q.globalCompositeOperation = 'source-in'; const w = q.createLinearGradient(0, 0, m.width, m.height); w.addColorStop(0, 'rgba(255,176,96,0.08)'); w.addColorStop(0.5, 'rgba(236,160,92,0.3)'); w.addColorStop(1, 'rgba(190,170,130,0.18)');
    q.fillStyle = w; q.fillRect(0, 0, m.width, m.height);
    g.globalCompositeOperation = 'source-over'; g.drawImage(m, 0, 0);
  }
  sp.over = { of: sp.wet, c, cs: [c, m] };
  return c;
}
/** Each frame, over the lit ground: the film turning slowly on every pool in view, the mats round them, and the drops rising (drawSeepShimmer). */
function seaSeepShimmer(ctx, ox, oy, z, v0, v1) {
  const day = !!S.reef; // (The Sunlit Reef's pools are the land's, js/land-seep.js: only the drops are added)
  if (!SEEP.list.length || z < 14) return;
  const T = natStill() ? 0 : R.time, near = clamp((z - 14) / 12, 0, 1), still = natStill() || gfxStep() === 'saver';
  for (const sp of SEEP.list) {
    if (!(sp.F > 0) || sp.ox + sp.W < v0.x || sp.ox > v1.x || sp.oy + sp.H < v0.y || sp.oy > v1.y) continue;
    if (!day) {
    const s = z / TP, film = seaFilm(), n = 3 * TP;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = near;
    ctx.drawImage(seaSeepOver(sp), ox + (sp.ox - SEEP_PAD) * z, oy + (sp.oy - SEEP_PAD) * z, (sp.W + 2 * SEEP_PAD) * z, (sp.H + 2 * SEEP_PAD) * z);
    ctx.translate(ox, oy); ctx.scale(s, s); ctx.clip(sp.wet);
    ctx.globalAlpha = near * (0.5 + 0.12 * Math.sin(T * 0.5 + sp.ox));
    const X0 = sp.ox * TP, Y0 = sp.oy * TP, dx = ((T * 1.6) % n + n) % n, dy = 0.12 * n * Math.sin(T * 0.13);
    for (let y = Y0 - n + dy; y < (sp.oy + sp.H) * TP; y += n) for (let x = X0 - dx; x < (sp.ox + sp.W) * TP; x += n) ctx.drawImage(film, x, y, n, n);
    ctx.restore();
    }
    if (still) continue;
    const m = Math.min(9, 2 + sp.sheen.length);
    for (let k = 0; k < m; k++) {
      const from = sp.sheen[k % Math.max(1, sp.sheen.length)]; if (!from) break;
      const h = hash2(k, sp.seed & 0xffff, 6151), life = 5 + 4 * h, q = (T / life + h * 7) % 1, n2 = Math.floor(T / life + h * 7), h2 = hash2(n2, k, 6152);
      const x = ox + (sp.ox + from[0] + (h2 - 0.5) * from[2] * 1.6 + 0.09 * q * Math.sin(q * 11 + k)) * z, y = oy + (sp.oy + from[1] - 2.1 * q ** 1.25) * z;
      const r = z * (0.022 + 0.03 * h2) * (0.5 + 0.5 * Math.min(1, q * 8)) * (1 + 0.4 * q), a = near * Math.min(1, q * 9) * (1 - smoothstep01(clamp((q - 0.6) / 0.4, 0, 1)));
      ctx.globalAlpha = a;
      ctx.drawImage(seaDrop(), x - r * 1.5, y - r * 1.5, r * 3, r * 3);
    }
    ctx.globalAlpha = 1;
  }
}
/** One drop of crude in the water: near black, its edge amber where light comes through, a glint at the upper left. */
function seaDrop() {
  return seaTex('drop', 48, 48, (g, n) => {
    const c = n / 2, r = n / 3, q = g.createRadialGradient(c + r * 0.15, c + r * 0.2, r * 0.1, c, c, r);
    q.addColorStop(0, 'rgba(120,58,14,0.95)'); q.addColorStop(0.55, 'rgba(38,18,8,0.96)'); q.addColorStop(0.86, 'rgba(150,80,26,0.95)'); q.addColorStop(1, 'rgba(255,186,96,0.75)');
    g.fillStyle = q; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill();
    const w = g.createRadialGradient(c - r * 0.4, c - r * 0.45, 0, c - r * 0.4, c - r * 0.45, r * 0.4);
    w.addColorStop(0, 'rgba(255,240,214,0.95)'); w.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = w; g.fillRect(0, 0, n, n);
  });
}

/** How far a crag's edge is worn back at `u` along it (tiles), in tiles; `n` tells one edge from another. */
function seaWorn(u, n) { return 0.04 + 0.2 * valueNoise(u * 1.5, n * 3.1, 6131) + 0.09 * valueNoise(u * 4.7, n * 3.1, 6132); }

/**
 * Crag tile (i, j) as an outline, its corner at (x, y): worn back unevenly along the sides where open ground lies, its
 * corners rounded off, and square to the tile where the crag goes on.
 */
function seaCragPath(i, j, x, y) {
  const rock = (a, b) => terrAt(a, b) === T_ROCK, N = !rock(i, j - 1), S_ = !rock(i, j + 1), W = !rock(i - 1, j), E = !rock(i + 1, j);
  // How far back the edge is at `s` (0..1) of the way along each side. Where the next tile of the crag juts out past this
  // one, the edge runs back out to the tile's corner to meet it.
  const off = (open, u, n, s, a, b) => (open ? seaWorn(u, n) * (a ? smoothstep01(clamp(s * 3, 0, 1)) : 1) * (b ? smoothstep01(clamp((1 - s) * 3, 0, 1)) : 1) : 0);
  const n = (s) => off(N, i + s, j, s, rock(i - 1, j - 1), rock(i + 1, j - 1)), b = (s) => off(S_, i + s, j + 0.5, s, rock(i - 1, j + 1), rock(i + 1, j + 1));
  const w = (s) => off(W, j + s, i + 0.25, s, rock(i - 1, j - 1), rock(i - 1, j + 1)), e = (s) => off(E, j + s, i + 0.75, s, rock(i + 1, j - 1), rock(i + 1, j + 1));
  const P = [], Q = 6, r = 0.3, c = 0.11; // (a corner between two open sides is rounded off, from this far along each)
  const side = (from, to, at) => { for (let q = 0; q <= Q; q++) P.push(at(from + ((to - from) * q) / Q)); };
  if (W && N) P.push([w(0) + c, n(0) + c]);
  side(W && N ? r : 0, N && E ? 1 - r : 1, (s) => [s, n(s)]);
  if (N && E) P.push([1 - e(0) - c, n(1) + c]);
  side(N && E ? r : 0, E && S_ ? 1 - r : 1, (s) => [1 - e(s), s]);
  if (E && S_) P.push([1 - e(1) - c, 1 - b(1) - c]);
  side(E && S_ ? 1 - r : 1, S_ && W ? r : 0, (s) => [s, 1 - b(s)]);
  if (S_ && W) P.push([w(1) + c, 1 - b(0) - c]);
  side(S_ && W ? 1 - r : 1, W && N ? r : 0, (s) => [w(s), s]);
  const p = new Path2D();
  P.forEach(([u, v], q) => (q ? p.lineTo(x + u * TP, y + v * TP) : p.moveTo(x + u * TP, y + v * TP)));
  p.closePath();
  return p;
}

/**
 * The part of the crags on tile (i, j): their shade on the silt, and (on a crag's own tile, with the rock's picture `art`)
 * the rock itself, bright along the edges toward the upper left and dark down the sides away from it. Shade and light come
 * from the whole crag's outline over the tile and the three quarters of a tile round it, so nothing shows where two tiles
 * meet; they are soft, so they are made small (at most 40 px a tile) and drawn larger.
 */
function seaCrag(ctx, i, j, x, y, art) {
  const D = SEA_BED.crag || (SEA_BED.crag = [0, 1, 2, 3].map(() => document.createElement('canvas').getContext('2d')));
  const px = clamp(Math.round(TP * (ctx.hdScale || 1)), 16, 40), e = Math.round(px * 0.75), n = px + 2 * e, [m, v, f, o] = D;
  for (const g of D) {
    if (g.canvas.width !== n) g.canvas.width = g.canvas.height = n;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, n, n);
  }
  // m: the crag, all one dark; v: all that isn't it
  m.fillStyle = '#000'; m.setTransform(px / TP, 0, 0, px / TP, e, e);
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (terrAt(i + a, j + b) === T_ROCK) m.fill(seaCragPath(i + a, j + b, a * TP, b * TP));
  // (the shadow alone: the thing that casts it stands far off to the left, out of the picture)
  const cast = (g, from, col, blur, dx, dy) => { g.shadowColor = col; g.shadowBlur = blur * px; g.shadowOffsetX = dx * px + 2 * n; g.shadowOffsetY = dy * px; g.drawImage(from.canvas, -2 * n, 0); g.shadowColor = 'transparent'; };
  cast(f, m, 'rgba(3,7,9,0.6)', 0.34, 0.03, 0.05); cast(f, m, 'rgba(3,7,9,0.55)', 0.2, 0.09, 0.13);
  ctx.save(); ctx.imageSmoothingEnabled = true;
  ctx.drawImage(f.canvas, e, e, px, px, x, y, TP, TP);
  if (art) {
    v.fillStyle = '#000'; v.fillRect(0, 0, n, n); v.globalCompositeOperation = 'destination-out'; v.drawImage(m.canvas, 0, 0);
    cast(o, v, 'rgba(178,208,204,0.45)', 0.26, 0.09, 0.12); cast(o, v, 'rgba(214,236,232,0.45)', 0.05, 0.03, 0.04);
    cast(o, v, 'rgba(3,7,9,0.75)', 0.34, -0.1, -0.17); cast(o, v, 'rgba(3,7,9,0.6)', 0.1, -0.04, -0.06);
    ctx.clip(seaCragPath(i, j, x, y));
    drawTexture(ctx, art, i, j, x, y);
    ctx.fillStyle = 'rgba(10,20,26,0.16)'; ctx.fillRect(x, y, TP, TP);
    ctx.drawImage(o.canvas, e, e, px, px, x, y, TP, TP);
  }
  ctx.restore();
}

/**
 * The war's scars on tile (i, j): the same craters and churned earth as anywhere, in the grey of the silt. On a crag's tile
 * (`t`, its number) only what the craters beside it throw out over the silt round its foot.
 */
function seaScars(ctx, i, j, x, y, t) {
  if (!S.crater) return;
  const rock = S.terrain[t] === T_ROCK, near = [];
  if (rock) for (let q = 0; q < 9; q++) { const a = i + (q % 3) - 1, b = j + ((q / 3) | 0) - 1, C = inMap(a, b) && scarCrater(tIdx(a, b)); if (C) near.push([C, tIdx(a, b)]); }
  if (rock && !near.length) return;
  // Drawn on a little canvas of its own, half a tile round it (at ctx's own scale, on its own pixels), greyed there in one go
  // and laid down: a filter on the baked ground itself is worked out over the whole map for every stroke, a third of a second a tile.
  const m = ctx.getTransform(), X = Math.floor(m.a * (x - TP / 2) + m.e), Y = Math.floor(m.d * (y - TP / 2) + m.f), w = Math.ceil(2 * TP * m.a) + 1, h = Math.ceil(2 * TP * m.d) + 1;
  const T = SEA_BED.scar || (SEA_BED.scar = [0, 1].map(() => document.createElement('canvas').getContext('2d'))), [g, o] = T;
  for (const c of T) { if (c.canvas.width !== w || c.canvas.height !== h) { c.canvas.width = w; c.canvas.height = h; } else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); } }
  if (!rock) { // the scorched ground: the silt darker, its own grain still showing
    g.save(); g.setTransform(m.a, 0, 0, m.d, m.e - X, m.f - Y); paintScarGround(g, i, j, x, y); g.restore();
    if ('filter' in o) o.filter = 'saturate(0.2) brightness(2.4)';
    o.drawImage(g.canvas, 0, 0); if ('filter' in o) o.filter = 'none';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); if ('filter' in o) ctx.globalCompositeOperation = 'multiply'; else ctx.globalAlpha = 0.5; ctx.drawImage(o.canvas, X, Y); ctx.restore();
    for (const c of T) c.clearRect(0, 0, w, h);
  }
  g.save(); g.setTransform(m.a, 0, 0, m.d, m.e - X, m.f - Y);
  if (!rock) { g.holes = true; paintScars(g, i, j, x, y, t); g.holes = false; }
  else { g.beginPath(); g.rect(x, y, TP, TP); g.clip(); for (const [C, u] of near) scarBigCrater(g, C.x * TP, C.y * TP, C.r * TP, u); }
  g.restore();
  if ('filter' in o) o.filter = 'saturate(0.16) brightness(1.12)';
  o.drawImage(g.canvas, 0, 0);
  if ('filter' in o) o.filter = 'none';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(o.canvas, X, Y); ctx.restore();
}

/* ------------------------------------------------------------------ the light */

/** The light the sea bed is seen in: always the same (display only; the clock and the Murmur's nights go on as ever). `k`: how strong the lamps' own pools are laid over it: next to nothing, as all of that is in the sea bed's light; more on Saver, which has none. */
function seaTod() {
  if (S.reef) return coralTod(); // (The Sunlit Reef: daylight, js/ocean-reef-ui.js)
  SEA_BED.used = true;
  const T = SEA_BED.tod || (SEA_BED.tod = todMix('sea', 'sea', 0));
  T.k = gfxStep() === 'saver' ? 0.42 : 0.001;
  return T;
}

/** The picture of sprite `art` in the open sea: its day picture in the sea's teal, with its own lamps' light from the night one over it (the brighter of the two in each colour). */
function seaVariant(art) {
  const cache = art.todv || (art.todv = {});
  if (cache.sea) return cache.sea;
  const key = (art.key || '').replace(/@[2356](?![0-9])/, '@1'), set = TOD.sets.night, M = SEA_BED.made;
  if (!set || !set.imgs[key] || !todKeySet().has(key)) { if (set && set.asked) todAsk('night', set, key); return todGraded(art, 'sea'); }
  const night = todVariant(art, 'night');
  if (!night.relit) return todGraded(art, 'sea');
  if (M.t !== R.time) { M.t = R.time; M.n = 0; }
  if (M.n++ > 5 && !art.bare) return night; // (a few a frame: the night picture as it is till its turn comes)
  const img = art.img, w = img.width, h = img.height, T = TOD_TIMES.sea, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = w; c.height = h;
  g.drawImage(img, 0, 0);
  todGrade(g, 0, 0, w, h, T.mul, T.add, img);
  g.globalCompositeOperation = 'destination-over';
  for (let k = 0; k < 4; k++) g.drawImage(c, 0, 0); // (its soft edges made solid, so the two pictures mix by colour alone)
  g.globalCompositeOperation = 'lighten'; g.drawImage(night.img, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0);
  if (art.graded && art.graded.sea) { todFree(art.graded.sea); delete art.graded.sea; }
  return (cache.sea = { img: c, scale: art.scale, anchor: art.anchor, shadow: art.shadow, key: art.key, relit: true });
}

/** A Wall's or Gate's picture without the hard shadow the sun throws from it, painted into the picture half see-through: there's no sun down here (seaWallShade is what it stands in instead). Made once a picture. */
function seaBareWall(art) {
  if (!art || !art.img || !art.img.width) return art;
  let e = SEA_BED.bare.get(art);
  if (e) return e;
  const w = art.img.width, h = art.img.height, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  c.width = w; c.height = h; g.drawImage(art.img, 0, 0);
  try {
    const d = g.getImageData(0, 0, w, h), p = d.data;
    for (let k = 3; k < p.length; k += 4) if (p[k] < 255) p[k] = Math.max(0, (p[k] - 132) * 255 / 123);
    g.putImageData(d, 0, 0);
    e = { img: c, scale: art.scale, anchor: art.anchor, shadow: art.shadow, key: art.key, bare: true };
  } catch (err) { e = art; } // (opened from a file, a page may not read its pictures: as they are)
  SEA_BED.bare.set(art, e);
  return e;
}
/** On the ground, under everything (drawSubFloor): the soft shade the Walls and Gates stand in. One small picture of them all, so it runs on without a seam from tile to tile; made again as one is built or lost, or a Gate turns. */
function seaWallShade(ctx, ox, oy, z) {
  const L = [];
  let sig = 0;
  for (const b of S.buildings) if (BDEFS[b.type].barrier && b.built && !b.dead) { const v = b.type === 'gate' && gateLane(b) === 'v' ? 1 : 0; L.push(b); sig = (Math.imul(sig, 31) + b.id * 2 + v) | 0; }
  if (!L.length) return;
  let c = SEA_BED.shade;
  if (!c || c.of !== S || c.sig !== sig) {
    const q = 20, x0 = Math.min(...L.map((b) => b.x)) - 1, y0 = Math.min(...L.map((b) => b.y)) - 1, w = Math.max(...L.map((b) => b.x)) + 2 - x0, h = Math.max(...L.map((b) => b.y)) + 2 - y0;
    let [g, o] = [0, 1].map(() => { const k = document.createElement('canvas'); k.width = w * q; k.height = h * q; return k.getContext('2d'); });
    g.fillStyle = 'rgb(2,8,11)'; g.setTransform(q, 0, 0, q, -x0 * q, -y0 * q);
    for (const b of L) { // (their feet: a run across the screen, a run down it, the post between)
      const X = b.x + 0.5, Y = b.y + 0.5, across = (a, e) => g.fillRect(X + a, Y - 0.1, e - a, 0.31), down = (a, e) => g.fillRect(X - 0.22, Y + a, 0.46, e - a);
      if (b.type === 'gate') { if (gateLane(b) === 'v') across(-0.52, 0.54); else down(-0.5, 0.52); continue; }
      const to = (i, j) => { const n = barrierAt(b.x + i, b.y + j, b.owner); return !!n && (n.type !== 'gate' || (gateLane(n) === 'v') === (j === 0)); }, N = to(0, -1), E = to(1, 0), D = to(0, 1), W = to(-1, 0);
      if (W || E) across(W ? -0.5 : -0.2, E ? 0.5 : 0.22);
      if (N || D) down(N ? -0.5 : -0.16, D ? 0.5 : 0.22);
      if (!(W && E) || N || D) g.fillRect(X - 0.23, Y - 0.16, 0.48, 0.38);
    }
    for (const [i, j] of [[1, 0], [0, 1]]) { // (blurred across, then down)
      o.globalCompositeOperation = 'lighter';
      for (let k = -4; k <= 4; k++) { o.globalAlpha = [70, 56, 28, 8, 1][Math.abs(k)] / 256; o.drawImage(g.canvas, i * k * 1.4, j * k * 1.4); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w * q, h * q); [g, o] = [o, g];
    }
    c = SEA_BED.shade = Object.assign(g.canvas, { of: S, sig, at: [x0, y0, w, h] });
  }
  const [x, y, w, h] = c.at, a = ctx.globalAlpha;
  ctx.globalAlpha = a * 0.62; ctx.drawImage(c, ox + (x + 0.05) * z, oy + (y + 0.07) * z, w * z, h * z); ctx.globalAlpha = a;
}

/** Another map is being drawn: let go of all the sea keeps: the sprites' pictures in its light, its own pictures and what's made from them, the last game's shapes, robots and fish. Each is made or loaded again as it's wanted. */
function seaBedDrop() {
  if (!SEA_BED.used) return;
  if (SEA_BED.buf) SEA_BED.buf.width = SEA_BED.buf.height = 0;
  Object.assign(SEA_BED, { used: false, patches: null, buf: null, tex: {}, flares: [], crag: null, whole: null, scar: null, shade: null });
  for (const [art, e] of SEA_BED.bare) if (e !== art) { for (const v of [e.todv, e.graded]) for (const n in v || {}) todFree(v[n]); todFree(e); } // (seaBareWall's)
  if (R.artSeen) R.artSeen = R.artSeen.filter((a) => !a.bare);
  SEA_BED.shine.clear(); SEA_BED.bare.clear();
  for (const k of Object.getOwnPropertyNames(ART)) {
    const a = Object.getOwnPropertyDescriptor(ART, k).value;
    if (!a) continue;
    delete a.sea; // (seaDecal)
    for (const n of ['sea', 'reef', 'dome', 'drowned']) for (const v of [a.todv, a.graded]) if (v && v[n]) { todFree(v[n]); delete v[n]; }
  }
  SEA_FX.of = null; SEA_FX.list.length = 0;
  Object.assign(SEA_DEEP, { of: null, geo: null, blocks: [], mask: null, falls: null, buf: null, map: null, todo: null, ready: false, puff: {} });
  Object.assign(LIFE, { of: null, shoals: [], sharks: [], bigs: [], domes: [], things: [], subs: [], land: null, halo: null }); LIFE.pics.clear(); LIFE.shark.shade = LIFE.big.shade = null;
  clearTimeout(KELP.bye); KELP.pics.clear(); KELP.of = KELP.tmp = null;
  _suitArt.clear(); SUIT.toolArt = SUIT.burst = null; for (const k in SUIT_KINDS) SUIT_KINDS[k].shade = null;
  SUB_LOOK.tex = HIDE_LOOK.spot = null;
  for (const k of ['suits', 'hideClumps', 'hideStir', 'seaFloors', 'seaThin', 'seaHB', 'seaLB', 'squid']) R[k] = null;
  coralDrop(); reefLifeDrop();
  _seaArt.img.clear(); if (_seaArt.state === 'in') _seaArt.state = ''; // (on the next ocean map they're sent for as on the first: ensureSeaArt)
}

/** A picture made once in code and kept. */
function seaTex(key, n, m, draw) {
  const T = SEA_BED.tex;
  if (!T[key]) { const c = T[key] = document.createElement('canvas'); c.width = n; c.height = m; draw(c.getContext('2d'), n, m); }
  return T[key];
}
/** The light a lamp of colour `c` throws round it on the sea bed: the red of it gone first, so it turns green toward its edge. */
function seaPool(c) {
  return seaTex('pool' + c.join(), 96, 96, (g, n) => {
    const q = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    for (let k = 0; k <= 10; k++) { const d = k / 10, v = [c[0] * Math.exp(-1.7 * d), c[1], c[2] * (1 - 0.12 * d)].map((u) => Math.round(clamp(u, 0, 1) * 255)); q.addColorStop(d, `rgba(${v.join(',')},${((1 - d) ** 1.7 * (1 - 0.25 * d)).toFixed(3)})`); }
    g.fillStyle = q; g.fillRect(0, 0, n, n);
  });
}
/** The light of a turret's searchlight on the sea bed, from the left edge's middle to the right: warm at its foot, green at its end. */
function seaCone() {
  return seaTex('cone', 128, 128, (g, n) => {
    const im = g.createImageData(n, n), d = im.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / n, y = (j + 0.5) / n * 2 - 1, e = y / (0.07 + 0.86 * x), o = (j * n + i) * 4;
      const a = Math.exp(-(e ** 10) * 1.2) * (0.8 + 0.2 * Math.exp(-e * e * 3)) * Math.exp(-x * 1.15) * (1 - smoothstep01(clamp((x - 0.45) / 0.55, 0, 1))) * Math.min(1, x * 9) * (1 - smoothstep01(clamp((Math.abs(y) - 0.8) / 0.2, 0, 1)));
      d[o] = 214 * Math.exp(-x * 1.2); d[o + 1] = 248; d[o + 2] = 232; d[o + 3] = 255 * clamp(a, 0, 1);
    }
    g.putImageData(im, 0, 0);
  });
}

/** The water's own light over the map, one pixel a tile: broad patches a little brighter and greener, or darker and bluer. */
function seaPatches() {
  const P = SEA_BED.patches;
  if (P && P.of === S) return P.c;
  const E = SEA_BED.edge, w = S.W + 2 * E, h = mapRows() + 2 * E, c = document.createElement('canvas'), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, A = SEA_BED.amb, sd = (S.seed | 0) % 9973;
  c.width = w; c.height = h;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = clamp((fbm(i / 13, j / 13, 6141 + sd, 3) - 0.5) * 2.6, -1, 1), o = (j * w + i) * 4;
    d[o] = 255 * A[0] * (1 + 0.24 * n); d[o + 1] = 255 * A[1] * (1 + 0.27 * n); d[o + 2] = 255 * A[2] * (1 + 0.17 * n); d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  SEA_BED.patches = { of: S, c };
  return c;
}

/** Everything that lights the sea bed in view: [{ x, y, r (tiles), c (its colour), k (how strong); a cone also a (which way), w (how wide for its length) }]. */
function seaBedLamps(v0, v1, z) {
  const out = [], see = (x, y, r) => x > v0.x - r && x < v1.x + r && y > v0.y - r && y < v1.y + r, C = SEA_BED;
  for (const b of S.buildings) {
    if (b.dead || !b.built) continue;
    const D = BDEFS[b.type], K = b.gl ? seaRing(b) : null;
    if (K) { // a dome: warm light through its glass, all round; nothing once it's flooded
      if (b.gl.up && see(b.x, b.y, K.r + 7)) out.push({ x: b.x + 0.5, y: b.y + 0.5, r: K.r + 6.5, c: C.dome, k: 0.62 });
      continue;
    }
    if (D.barrier || !see(b.x, b.y, 5) || !buildingNightOn(b)) continue;
    const m = bCentre(b), dry = S.cave && S.cave[tIdx(b.x, b.y)] === 1, F = D.foot || 1; // (in a dry cave the light is a lamp's, not the water's: warm)
    out.push({ x: m.x, y: m.y, r: 2 + F, c: dry ? C.street : seaTint(b.owner), k: dry ? 0.34 : 0.5 });
    if ((b.type === 'turret' || b.type === 'minigun') && !b.paused) out.push({ x: b.x + 0.5, y: b.y + 0.36, r: 5, w: 0.56, c: C.lamp, k: 0.85, a: b.aim ?? Math.PI / 4 }); // (a turret's searchlight)
  }
  for (const u of S.bots) {
    const B = BOTS[u.type];
    if (u.dead || u.inside || u.ride >= 0 || u.dropping || B.wild || B.sub || B.air || !see(u.x, u.y, 6) || seaUnseen(u) || seaIn(u)) continue;
    out.push({ x: u.x, y: u.y, r: 1.5, c: seaTint(u.owner), k: 0.34 }); // (its lights, all round it; its headlamps: suitBeams)
  }
  for (const [id, l] of C.shine) if (R.time - l.t > 0.25 || R.time < l.t) C.shine.delete(id); else if (see(l.x, l.y, l.r)) out.push(l);
  for (const l of C.flares) if (see(l.x, l.y, l.r)) out.push(l);
  C.flares = [];
  seaDeepLamps(out, see); // (the hot vents, the bridges' lamps: js/ocean-deep-ui.js)
  if (S.road) for (const e of streetLamps(v0, v1)) if (!seaGlass(tIdx(e.i, e.j))) out.push({ x: e.i + 0.5, y: e.j + 0.5, r: 2.2, c: e.kind === 'asphalt' ? C.lamp : C.street, k: 0.42 });
  if (z >= 16) for (let j = Math.max(0, Math.floor(v0.y) - 2); j <= Math.min(S.H - 1, v1.y + 2); j++) for (let i = Math.max(0, Math.floor(v0.x) - 2); i <= Math.min(S.W - 1, v1.x + 2); i++) {
    const t = j * S.W + i;
    if (S.res[t] === R_CRYSTAL && !S.bAt[t]) out.push({ x: i + 0.5, y: j + 0.55, r: 1.5, c: C.crystal, k: 0.3 });
  }
  return out;
}
/** Something being drawn over the sea bed that shines on it (a submarine's lamp): kept for the ground's light of the next frame. `id`: its own. With `a` a cone from there that way, `w` as wide as it is long. */
function seaShine(id, x, y, r, c, k, a, w) { if (!R.inMap) SEA_BED.shine.set(id, { x, y, r, c, k, a, w, t: R.time }); }
/** The light of a shot or a blast on the ground: for the next frame alone. */
function seaFlare(x, y, r, c, k) { if (SEA_BED.flares.length < 400) SEA_BED.flares.push({ x, y, r, c, k }); }
/** A colony's lamps: white work lights with its colour in them. */
function seaTint(o) {
  const T = SEA_BED.tints || (SEA_BED.tints = {}), hex = PLAYER_COLORS[o];
  return T[hex] || (T[hex] = SEA_BED.lamp.map((v, k) => 0.55 * v + 0.45 * (hex ? parseInt(hex.slice(1 + 2 * k, 3 + 2 * k), 16) / 255 : 1)));
}

/** Light the ground drawn so far (instead of todGradeGround): the water's own light and every lamp's. */
function seaBedLight(ctx, ox, oy, z, v0, v1) {
  if (S.reef) { coralLight(ctx, ox, oy, z, v0, v1); return; } // (The Sunlit Reef: js/ocean-reef-ui.js)
  const C = SEA_BED, beams = suitBeams(ox, oy, z, v0, v1);
  seaScrap(ctx, ox, oy, z, false); // (broken robots lie in the silt, and are lit with it)
  if (iceOn()) iceFloor(ctx, ox, oy, z, v0, v1, false);
  if (gfxStep() === 'saver') { // (one flat teal, and the robots' beams in the water)
    C.flares = [];
    todGrade(ctx, 0, 0, R.w, R.h, C.amb.map((v) => v * 1.06), C.amb.map((v) => v * C.scatter), null); seaCavePlain(ctx, ox, oy, z, v0, v1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const T = ctx.getTransform(); suitShine(ctx, beams, true, z, T.a, T.e, T.f); ctx.restore(); return;
  }
  const k = gfxStep() === 'ultra' ? 0.5 : 0.25, B = C.buf || (C.buf = document.createElement('canvas')), w = Math.ceil(R.w * k), h = Math.ceil(R.h * k);
  if (B.width !== w || B.height !== h) { B.width = w; B.height = h; }
  const b = B.getContext('2d'), q = z * k, x0 = ox * k, y0 = oy * k, E = C.edge, P = seaPatches(), T = natStill() ? 0 : R.time;
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; b.imageSmoothingEnabled = true;
  b.fillStyle = `rgb(${C.amb.map((v) => Math.round(v * 255)).join(',')})`; b.fillRect(0, 0, w, h);
  const dx = 1.4 * Math.sin(T * 0.11), dy = 1.1 * Math.sin(T * 0.083 + 1); // (the patches wander a little, as light through moving water)
  b.drawImage(P, x0 + (dx - E) * q, y0 + (dy - E) * q, P.width * q, P.height * q);
  if (iceOn()) iceLight(b, x0, y0, q); // (what comes through the ice: js/ocean-ice-ui.js)
  b.globalCompositeOperation = 'screen'; // (lamps over one another brighten evenly, never past white in one colour first)
  const cone = seaCone();
  seaCaveLight(b, x0, y0, q, v0, v1); // (the dry caves', shut in by their rock)
  for (const l of seaBedLamps(v0, v1, z)) {
    b.globalAlpha = l.k;
    if (l.a === undefined) { const r = l.r * q; b.drawImage(seaPool(l.c), x0 + l.x * q - r, y0 + l.y * q - r, r * 2, r * 2); continue; }
    const L = l.r * q, W = L * (l.w || 1); b.setTransform(Math.cos(l.a), Math.sin(l.a), -Math.sin(l.a), Math.cos(l.a), x0 + l.x * q, y0 + l.y * q);
    b.drawImage(cone, 0.25 * q, -W * 0.62, L, W * 1.24); b.setTransform(1, 0, 0, 1, 0, 0);
  }
  b.globalAlpha = 1;
  suitShine(b, beams, false, z, k, 0, 0); b.setTransform(1, 0, 0, 1, 0, 0); // (every robot's headlamps: js/ocean-robots-ui.js)
  seaCaveLight(b, x0, y0, q, v0, v1, true); // (no lamp on the floor reaches the tops of their rock)
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(B, 0, 0, w, h, 0, 0, w / k, h / k);
  ctx.restore();
  // (what the water throws back is the same everywhere on Auto: half the work)
  suitHaze(ctx, beams, gfxStep() === 'auto' ? `rgb(${C.amb.map((v) => Math.round(v * C.scatter * 320)).join(',')})` : { c: B, w, h, q: k, k: C.scatter }, ox, oy, z, v0, v1);
  if (iceOn()) iceFloor(ctx, ox, oy, z, v0, v1, true);
}

/* ------------------------------------------------------------------ marine snow */

/** Pale specks sinking slowly and swaying with the water, over everything but the inside of whole domes. */
function drawSeaSnow(ctx, ox, oy, z) {
  const most = SEA_BED.snow[gfxStep()], near = clamp((z - 11) / 9, 0, 1);
  if (S.reef || !most || !near || natStill() || !weatherOn()) return;
  const N = Math.round(most * clamp((R.w * R.h) / 2073600, 0.3, 2)), T = R.time, by = [new Path2D(), new Path2D(), new Path2D()], m = 24, W = R.w + 2 * m, H = R.h + 2 * m, wrap = (v, n) => ((v % n) + n) % n;
  const domes = S.buildings.filter((b) => !b.dead && b.gl && b.gl.up).map((b) => [ox + (b.x + 0.5) * z, oy + (b.y + 0.5) * z, ((seaRing(b).r + 0.6) * z) ** 2]);
  for (let n = 0; n < N; n++) {
    const a = hash2(n, 1, 6151), c = hash2(n, 2, 6151), d = hash2(n, 3, 6151), par = 1 + 0.35 * d; // (the nearer ones move past a little faster than the ground)
    const x = wrap(a * W * 7 + ox * par + T * (3 + 5 * c) + Math.sin(T * (0.25 + 0.3 * c) + n) * (6 + 12 * d), W) - m;
    const y = wrap(c * H * 7 + oy * par + T * (7 + 11 * d) + Math.sin(T * (0.4 + 0.2 * a) + 2 * n) * 4, H) - m;
    if (domes.some((q) => (x - q[0]) ** 2 + (y - q[1]) ** 2 < q[2])) continue;
    const s = (0.55 + 1.15 * d * d) * (0.75 + 0.25 * near), P = by[n % 3];
    P.moveTo(x + s, y); P.arc(x, y, s, 0, Math.PI * 2);
  }
  ctx.save();
  [0.5, 0.32, 0.18].forEach((al, k) => { ctx.fillStyle = `rgba(186,218,214,${al * near})`; ctx.fill(by[k]); });
  ctx.restore();
}

/* ------------------------------------------------------------------ the menus' pictures */

/** The sea's light over a swatch of the bare silt (w x h px): brighter toward the upper left, as if from a lamp out of sight. */
function seaSwatch(ctx, w, h) {
  const g = ctx.createRadialGradient(w * 0.35, h * 0.3, 0, w * 0.35, h * 0.3, Math.max(w, h) * 0.9);
  g.addColorStop(0, 'rgb(118,196,196)'); g.addColorStop(1, 'rgb(34,86,104)');
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
}

/** The map picker's little picture of The Gray Sound: a shelf at each end, the two trenches with their bridges, kelp and fields, and each base under its dome (`D`: drawShapeThumb's own tools). */
function seaThumb(D) {
  const { P, ctx, x0, y0, mw, mh, U, X, Y, blob, line, rnd } = D, rgb = (c, k = 1) => `rgb(${c.map((v) => Math.min(255, Math.round(v * k))).join(',')})`, M = BIOME_LOOK.seafloor.mm;
  const dot = (u, v, r, c) => { for (const [a, b] of [[u, v], [1 - u, 1 - v]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(a), Y(b), Math.max(1, U * r), 0, 7); ctx.fill(); } };
  ctx.fillStyle = rgb(M.ground); ctx.fillRect(x0, y0, mw, mh);
  ctx.globalAlpha = 0.5;
  for (let k = 0; k < 4; k++) blob(0.15 + rnd() * 0.7, 0.52 + rnd() * 0.42, 0.16 + rnd() * 0.12, 0.04 + rnd() * 0.04, rgb(M.ground, k % 2 ? 1.25 : 0.75), null, true);
  ctx.globalAlpha = 1;
  const mid = P.ice ? ICE.base : P.reef ? [REEF.base[0] / REEF.w, REEF.base[1] / REEF.h] : [0.5, 0.88]; // (where a base's dome stands)
  if (P.ice) iceThumb(D, dot);
  else if (P.reef) coralThumb(D, dot);
  else {
    // The trenches: near black, a paler lip along the far side; two bridges of rock over each, one wide and one narrow.
    const at = [[0, 0.655], [0.2, 0.67], [0.42, 0.64], [0.62, 0.66], [0.82, 0.64], [1, 0.655]];
    for (const P of [at, at.map(([u, v]) => [1 - u, 1 - v])]) { line(P.map(([u, v]) => [u, v - 0.012]), rgb(M.ramp, 0.75), Math.max(2, mh * 0.075)); line(P, rgb(M.chasm), Math.max(2, mh * 0.07)); }
    for (const [u, w] of [[0.3, 0.1], [0.76, 0.05]]) for (const [a, b] of [[u, 0.655], [1 - u, 0.345]]) { ctx.fillStyle = rgb(M.ground, 1.2); ctx.fillRect(X(a - w / 2), Y(b - 0.055), w * mw, 0.11 * mh); }
    for (const [u, v] of [[0.36, 0.5], [0.4, 0.545]]) blob(u, v, 0.05, 0.03, rgb(M.rock), rgb(M.rock, 2), true);
    for (const [u, v] of [[0.12, 0.55], [0.86, 0.8]]) for (let k = 0; k < 7; k++) dot(u + (rnd() - 0.5) * 0.12, v + (rnd() - 0.5) * 0.06, 0.02, '#3f8f6e');
    for (const [u, v, k] of [[0.24, 0.84, 1], [0.7, 0.92, 2], [0.62, 0.575, 1], [0.26, 0.45, 2], [0.8, 0.5, 3]]) { dot(u, v, 0.028, THUMB.res[k]); dot(u + 0.06, v + 0.012, 0.022, THUMB.res[k]); }
  }
  // The domes over the two bases, warm inside.
  for (const [u, v] of [mid, mid.map((a) => 1 - a)]) {
    const r = U * 0.13, g = ctx.createRadialGradient(X(u), Y(v), 0, X(u), Y(v), r);
    g.addColorStop(0, 'rgba(255,226,176,0.9)'); g.addColorStop(0.85, 'rgba(214,190,150,0.45)'); g.addColorStop(1, 'rgba(180,230,236,0.9)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(u), Y(v), r, 0, 7); ctx.fill();
  }
}

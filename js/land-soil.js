'use strict';
/*
 * Fertile soil on the natural land look (R.land: js/land-look.js; with the look off nothing here runs and the old picture is drawn,
 * paintFertile). It is dark ploughed earth: art/biomes/<biome>/land-soil.webp (renderer/terrain/land_soil.py), one picture over 12 x 12
 * tiles for each biome, with what that land lays in the furrows (snow, ash, blown sand, leaves).
 *
 * A field is its own tiles, their corners rounded, and its edge crumbles into the ground: it runs out along the furrows, breaks into
 * clods and crumbs, and leaves a little dust. All of it stays well under a quarter of a tile from the tiles' sides (LAND_SOIL), so it can be
 * counted in tiles. Painted into the ground with the rest of it, once; what it looks like at a place comes from the place alone.
 */
const LAND_SOIL = {
  per: 12, px: 96,   // the picture: tiles a side, pixels a tile
  row: [[0.42, 1, 1, 0.6], [0.24, 2, -1, 2.1], [0.15, 3, 2, 4.4], [0.09, 5, -3, 1.3]], // the furrows' line, as ROW in land_soil.py: a crest wherever 3 y + this is a whole number
  steep: 1.25, cut: 0.38, // how fast a field gives way to the ground at its tiles' sides (1: over a whole tile), and where the line is drawn
  round: 0.09, row1: 0.07, wander: 0.20, clod: 0.18, crumb: 0.34, dust: [0.24, 0.34], // how much is taken off a field's corners; how far the furrows, the slow wander, the clods and stray crumbs carry it; the dust: how far out, how dark
  thin: 0.84, // how much of it covers the ground: the land's own colour comes through a little, so that a field isn't a black patch on sand or snow
  brink: { edge: [0.07, 0.14, 0.22], wall: [0.09, 0.19, 0.30] }, // the bare ground at a cliff: how far from the edge of a level, and from its wall, no earth lies, half of it, a last few clods (landBrink)
  g: [null, null], edges: new Map(), keep: 900, // (outlines worked out already, landSoilMask: at most so many, 4 KB each)
};

landMore('fertile', 'soil'); // (sent for with the biome's ground: js/land-ready.js)
/** Biome b's soil picture, or null while it isn't in (then the old one is drawn: paintFertile). */
function landSoilArt(b) { return ART['fertile-nl-' + b] || null; }
/** The soil of the look in hand, `px` pixels a tile (no finer than it comes: 96), or null while it isn't in. */
function landSoilPic(px) {
  const a = landSoilArt(R.land.b); if (!a) return null; const n = LAND_SOIL.per * Math.min(px, LAND_SOIL.px);
  return landPic('soil' + n, () => { if (a.img.width === n) return a.img; const c = landCanvas(n, n), g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(a.img, 0, 0, n, n); return c; });
}
/** An empty sheet for a field (0) or its outline (1), kept and grown as needed. */
function landSoilSheet(k, w, h) {
  let g = LAND_SOIL.g[k]; if (!g) g = LAND_SOIL.g[k] = landCanvas(1, 1).getContext('2d'); const c = g.canvas;
  if (c.width < w || c.height < h) { c.width = Math.max(c.width, 2 ** Math.ceil(Math.log2(w))); c.height = Math.max(c.height, 2 ** Math.ceil(Math.log2(h))); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; return g;
}
/**
 * How much soil there is on tile (i, j), as its field is drawn: 1 on the field, and some on a tile of rock beside it. The crag stands back from its
 * tile's side here and there; the field runs on under it (the rock is painted over the soil), or a bare strip with a dead straight edge lay between.
 */
function landSoilAt(i, j) {
  if (fertDrawn(i, j)) return 1; if (!inMap(i, j)) return 0; const t = tIdx(i, j);
  return S.terrain[t] === T_ROCK && !pillarAt(t) && (fertDrawn(i - 1, j) || fertDrawn(i + 1, j) || fertDrawn(i, j - 1) || fertDrawn(i, j + 1)) ? 0.6 : 0;
}
/**
 * The outline of a field on tile (i, j), M samples a side, written into d (alpha alone) of a picture `w` samples wide with the tile's corner
 * at (x0, y0). F is how much soil there is in the 3 x 3 tiles round it (0 .. 1).
 */
function landSoilEdge(d, w, x0, y0, i, j, F, M) {
  const C = LAND_SOIL, [soft, grit] = landGrain(), q = 64 / M, TAU = Math.PI * 2 / C.per, st = C.steep, [dOut, dDark] = C.dust;
  const lean = (v) => clamp((v - 0.5) * st + 0.5, 0, 1); // (0 at one tile's middle, 1 at the next's)
  for (let b = 0; b < M; b++) {
    const Y = j + (b + 0.5) / M, gy = (b + 0.5) / M - 0.5, oy = gy < 0 ? 0 : 1, fy = lean(gy < 0 ? gy + 1 : gy);
    let r0 = 3 * Y, r1 = r0; for (const [a, kx, ky, p] of C.row) { r0 += a * Math.sin(TAU * (kx * i + ky * Y) + p); r1 += a * Math.sin(TAU * (kx * (i + 1) + ky * Y) + p); } // (nearly straight across one tile)
    const v = ((j * 64 + b * q) | 0) & 255, v2 = ((Y * 23) | 0) & 255, v3 = ((j * 64 + b * q) * 1.9 | 0) + 91 & 255;
    let o = ((y0 + b) * w + x0) * 4 + 3;
    for (let a = 0; a < M; a++, o += 4) {
      const s = (a + 0.5) / M, gx = s - 0.5, ox = gx < 0 ? 0 : 1, fx = lean(gx < 0 ? gx + 1 : gx), k = oy * 3 + ox;
      let f = (F[k] * (1 - fx) + F[k + 1] * fx) * (1 - fy) + (F[k + 3] * (1 - fx) + F[k + 4] * fx) * fy;
      if (F[k] + F[k + 1] + F[k + 3] + F[k + 4] <= 1) f -= C.round * 16 * fx * (1 - fx) * fy * (1 - fy) * f * 4; // (an outward corner, cut back in a curve; nothing at the tiles' middle lines, so the sides stay where they are)
      const u = (i * 64 + a * q) | 0, crest = Math.cos(6.2832 * (r0 + (r1 - r0) * s)), g1 = grit[v * 256 + (u & 255)], g2 = grit[v3 * 256 + ((u * 1.9 | 0) + 37 & 255)];
      const e = f - C.cut + C.row1 * crest + C.wander * soft[v2 * 256 + (((i + s) * 23 | 0) & 255)];
      let A = clamp((e + C.clod * g1) * 9 + 0.5, 0, 1); // the earth, broken off clod by clod
      if (A < 1) {
        if (f > 0.02) { const c = clamp((e + C.crumb * g2 - 0.16) * 11, 0, 1); if (c > A) A = c; }         // crumbs beyond it
        const t = clamp((e + dOut) / dOut, 0, 1) * dDark * Math.min(1, f * 8); if (t > A) A = t;            // its dust
      }
      d[o] = 255 * A;
    }
  }
}
/** landSoilEdge kept: a tile's outline comes from its place and the soil round it alone, and it is asked for again whenever a tile near it changes. */
function landSoilMask(d, w, x0, y0, i, j, F, M) {
  const E = LAND_SOIL.edges, key = (j * 4096 + i) * 128 + M; let m = E.get(key); if (m) for (let k = 0; k < 9; k++) if (m.f[k] !== F[k]) { m = null; break; }
  if (!m) {
    landSoilEdge(d, w, x0, y0, i, j, F, M); if (E.size >= LAND_SOIL.keep) E.clear(); const a = new Uint8Array(M * M);
    for (let b = 0, k = 0; b < M; b++) for (let c = 0, o = ((y0 + b) * w + x0) * 4 + 3; c < M; c++, o += 4) a[k++] = d[o];
    E.set(key, { f: Float32Array.from(F), a }); return;
  }
  for (let b = 0, k = 0; b < M; b++) for (let c = 0, o = ((y0 + b) * w + x0) * 4 + 3; c < M; c++, o += 4) d[o] = m.a[k++];
}
/** Does a cliff run among tiles i0..i1 x j0..j1 or right beside them? */
function landBrinkNear(i0, j0, i1, j1) {
  let e = -1; for (let j = Math.max(0, j0 - 1); j < Math.min(S.H, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(S.W, i1 + 1); i++) { const v = S.elev[tIdx(i, j)]; if (e < 0) e = v; else if (v !== e) return true; } return false;
}
/**
 * Take the earth on sheet g (one unit a tile) away along the cliffs of block B: none lies on the brink, nor on the wall or the rubble at its foot. A
 * furrowed field ran straight on over a cliff before, and its stripes hid the wall. The bare strip's sides crumble like the field's own.
 */
function landBrink(g, B) {
  const [soft, grit] = landGrain(), pat = [0.5, 0.78].map((cut, k) => landPic('brink' + k, () => { // (clods to take away: 4 x 4 tiles of them, joined up at the sides)
    const c = landCanvas(256, 256), x = c.getContext('2d'), im = x.createImageData(256, 256); for (let q = 0; q < 65536; q++) im.data[q * 4 + 3] = 255 * clamp((0.7 * grit[q] + 0.5 * soft[q] + 0.5 - cut) * 5 + 0.5, 0, 1); x.putImageData(im, 0, 0); return c;
  })), wall = new Path2D(), D = LAND_SOIL.brink; let any = 0;
  for (const p of B.faces || []) if (!p.top && !p.pd) { any = 1; wall.moveTo(p.ax, p.ay); wall.lineTo(p.bx, p.by); wall.lineTo(p.bx, p.by + p.H); wall.lineTo(p.ax, p.ay + p.H); wall.closePath(); }
  g.save(); g.globalCompositeOperation = 'destination-out'; g.lineJoin = g.lineCap = 'round';
  for (let k = 2; k >= 0; k--) {
    const f = k ? g.createPattern(pat[k - 1], 'repeat') : '#000'; if (k) f.setTransform(new DOMMatrix([1 / 64, 0, 0, 1 / 64, 0, 0])); g.fillStyle = g.strokeStyle = f;
    g.lineWidth = 2 * D.edge[k]; for (const v of B.levels) if (v.C) g.stroke(v.C);
    if (any) { g.lineWidth = 2 * D.wall[k]; g.fill(wall); g.stroke(wall); }
  }
  g.restore();
}
/** Paint the fertile soil on tiles i0..i1 x j0..j1 of block B in the look in hand (one unit a tile). False while its picture isn't in: paintFertile's stands in. */
function landSoil(ctx, B, i0, j0, i1, j1, px) {
  const pic = landSoilPic(px); if (!pic) return false;
  const G = R.land, w = i1 - i0, h = j1 - j0, M = Math.min(px, 64), F = LAND_SOIL.F || (LAND_SOIL.F = new Float32Array(9)); let x0 = w, y0 = h, x1 = -1, y1 = -1, all = 1; const at = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const t = tIdx(i, j); let n = 0;
    if (fertNear(i, j) && !(G.void && landDeck(t)) && !(S.ramp[t] || (S.green && S.green[t] >= 2))) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) n += landSoilAt(i + a, j + b);
    at.push(n); if (n < 8.99) all = 0; if (n) { x0 = Math.min(x0, i - i0); y0 = Math.min(y0, j - j0); x1 = Math.max(x1, i - i0); y1 = Math.max(y1, j - j0); }
  }
  if (x1 < 0) return true;
  ctx.imageSmoothingEnabled = true; const brink = B.levels && B.levels.length && landBrinkNear(i0 + x0, j0 + y0, i0 + x1 + 1, j0 + y1 + 1);
  if (all && !brink) { ctx.save(); ctx.globalAlpha = LAND_SOIL.thin; landTiles(ctx, pic, LAND_SOIL.per, i0, j0, i1, j1); ctx.restore(); return true; }
  const W = x1 + 1 - x0, H = y1 + 1 - y0, m = landSoilSheet(1, W * M + 2, H * M + 2), im = m.createImageData(W * M + 2, H * M + 2), d = im.data, S1 = W * M + 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = at[(y + y0) * w + x + x0], i = i0 + x0 + x, j = j0 + y0 + y; if (!n) continue;
    if (n > 8.99) { for (let b = 0; b < M; b++) for (let a = 0, o = ((y * M + b + 1) * S1 + x * M + 1) * 4 + 3; a < M; a++, o += 4) d[o] = 255; continue; }
    for (let b = -1, k = 0; b <= 1; b++) for (let a = -1; a <= 1; a++, k++) F[k] = landSoilAt(i + a, j + b);
    landSoilMask(d, S1, x * M + 1, y * M + 1, i, j, F, M);
  }
  for (let y = 0; y < H * M + 2; y++) for (const [a, b] of [[0, 1], [S1 - 1, S1 - 2]]) d[(y * S1 + a) * 4 + 3] = d[(y * S1 + b) * 4 + 3]; // (its outermost samples once more round it, so that it joins what is painted beside it)
  for (let x = 0; x < S1; x++) for (const [a, b] of [[0, 1], [H * M + 1, H * M]]) d[(a * S1 + x) * 4 + 3] = d[(b * S1 + x) * 4 + 3];
  m.putImageData(im, 0, 0);
  const g = landSoilSheet(0, W * px, H * px); g.clearRect(0, 0, W * px + 1, H * px + 1);
  g.save(); g.beginPath(); g.rect(0, 0, W * px, H * px); g.clip(); g.imageSmoothingEnabled = true; g.setTransform(px, 0, 0, px, -(i0 + x0) * px, -(j0 + y0) * px);
  landTiles(g, pic, LAND_SOIL.per, i0 + x0, j0 + y0, i0 + x0 + W, j0 + y0 + H); if (brink) landBrink(g, B);
  g.setTransform(px / M, 0, 0, px / M, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(m.canvas, 1, 1, W * M, H * M, 0, 0, W * M, H * M); g.restore();
  ctx.save(); ctx.globalAlpha = LAND_SOIL.thin; ctx.drawImage(g.canvas, 0, 0, W * px, H * px, i0 + x0, j0 + y0, W, H); ctx.restore();
  return true;
}
/** One tile of the look's soil at strength a, for landPatches (soil a game is making, a burnt field's old furrows); `tint` stands in for it till its picture is in. */
function landSoilFill(px, a, tint) {
  const pic = landSoilPic(px), n = pic && pic.width / LAND_SOIL.per;
  return (g, i, j) => { if (!pic) { g.fillStyle = tint; g.fillRect(0, 0, TP, TP); return; } g.globalAlpha = a; g.imageSmoothingEnabled = true; g.drawImage(pic, (i % LAND_SOIL.per) * n, (j % LAND_SOIL.per) * n, n, n, 0, 0, TP, TP); g.globalAlpha = 1; };
}
/** One tile of a field burnt for good, for landPatches: the same furrows, charred and dusted with pale ash (js/land-look.js landChar until the picture is in). */
function landSoilBurnt(px) {
  const pic = landSoilPic(px); if (!pic) return landChar; const fill = landSoilFill(px, 1, '');
  return (g, i, j) => {
    const h = (k) => hash2(i * 5 + k, j * 7 - k, 6281); g.fillStyle = 'rgb(19,15,13)'; g.fillRect(0, 0, TP, TP); fill(g, i, j); g.fillStyle = 'rgba(15,12,11,0.66)'; g.fillRect(0, 0, TP, TP);
    for (let k = 0; k < 14; k++) { const r = k < 3 ? 2.5 + 3 * h(k) : 0.35 + 0.6 * h(k), x = r + h(k + 20) * (TP - 2 * r), y = r + h(k + 40) * (TP - 2 * r); g.fillStyle = k < 3 ? 'rgba(150,142,132,0.08)' : k < 12 ? `rgba(172,164,152,${0.14 + 0.2 * h(k + 60)})` : 'rgba(255,128,48,0.10)'; g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0, 0, 7); g.fill(); }
  };
}
/*
 * The Grand Canyon's meadows (without this look: paintMeadow): grass come up on the floor's fertile soil and round it, thick on the fields and
 * thinning out in tufts over two tiles. It lies in the land's own picture, so it ends at the drawn foot of the cliffs and the shore, never on a
 * tile's side. In each look's own colours: a wash of green over the earth (its furrows still show), and tufts of four shades, dark to dry.
 */
const LAND_MEADOW = {
  per: 8, tufts: 72, // the tufts' picture: tiles a side; how many clumps to a tile, about
  wash: { m: 24, cut: 0.50, wob: 0.62, fade: 0.26, freq: 1.3 }, thick: { m: 24, cut: 0.42, wob: 0.72, fade: 0.14, freq: 2.1 }, thin: { m: 24, cut: 0.34, wob: 0.95, fade: 0.10, freq: 2.7 },
  look: {
    desert: [[82, 104, 38], '#3d5520', '#648238', '#8ea64e', '#b8ab62'], jungle: [[48, 88, 28], '#2a561c', '#4d862c', '#7ab044', '#a2c658'], polar: [[108, 116, 84], '#4d583a', '#7a8355', '#a5a470', '#c8c39a'],
    autumn: [[92, 92, 34], '#4a5420', '#787c30', '#a8983f', '#b9762f'], savanna: [[108, 120, 46], '#5a6c2e', '#879842', '#b0b258', '#d0c270'], swamp: [[54, 72, 26], '#31431b', '#536e29', '#7b923f', '#9fa75a'],
    volcanic: [[70, 80, 48], '#3a452f', '#5d6b3f', '#859059', '#a8a878'], lunar: [[90, 95, 82], '#484e42', '#6d7560', '#949a80', '#b4b69c'], alien: [[72, 46, 118], '#40266a', '#67459e', '#9871d0', '#c8a6ef'],
    springs: [[114, 122, 74], '#626d3c', '#8e9859', '#b3b778', '#d1cb96'], tropical: [[88, 120, 62], '#496831', '#719149', '#9db465', '#c6c988'], hollow: [[56, 42, 90], '#31244c', '#55417e', '#8060b6', '#ae8dde'],
  },
};
/** How much grass stands on tile t: all of a field, less beside one, a little two tiles off; the floor alone (a tile above it counts as the floor beside it, so the grass runs on to the cliff's drawn foot). */
function landMeadowAt(t) {
  const W = S.W, i = t % W, j = (t / W) | 0; if (S.vale) return landValeAt(t, i, j); if (S.elev[t] === 0) { if (S.burnt && S.burnt[t]) return 0; if (S.fert[t]) return 0.70 + 0.55 * (fbm(i / 2.7, j / 2.7, 6421, 2) - 0.3); } // (thinner here and there, where the furrows show)
  let v = 0; for (let b = Math.max(0, j - 2); b <= Math.min(S.H - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(W - 1, i + 2); a++) { const u = b * W + a; if (S.fert[u] && S.elev[u] === 0 && !(S.burnt && S.burnt[u])) { const d = Math.abs(a - i) + Math.abs(b - j); v = Math.max(v, d < 2 ? 0.62 : d < 3 ? 0.36 : 0.14); } } return v * (0.65 + 0.7 * hash2(i, j, 6422)); // (more on one tile than the next, so that a field's straight sides don't show)
}
/** The grass of Chokepoint's vale on tile t: over most of the low ground in loose drifts, thickest on and by the fertile soil, thin where the gates' ramps come down (a tile round it counts as the floor beside it, so the grass runs on to the rock's drawn foot). */
function landValeAt(t, i, j) {
  if (!valeTile(t)) { let on = 0; if (S.elev[t] >= S.vale.lv) for (let b = Math.max(0, j - 1); b <= Math.min(S.H - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(S.W - 1, i + 1); a++) if (valeTile(b * S.W + a) && !S.ramp[b * S.W + a]) on = 1; if (!on || S.ramp[t]) return 0; }
  if (S.burnt && S.burnt[t]) return 0;
  let near = S.fert[t] ? 1 : 0; for (const u of [t - 1, t + 1, t - S.W, t + S.W]) if (S.fert[u]) near = Math.max(near, 0.6); // (level with the soil's own grass)
  const q = 6423 + (S.seed % 9973), x = i + 5 * (fbm(i / 5, j / 5, q + 31, 2) - 0.5), y = j + 5 * (fbm(i / 5, j / 5, q + 67, 2) - 0.5), v = clamp((fbm((x * 0.86 + y * 0.5) / 6.2, (y * 0.86 - x * 0.5) / 4.6, q, 3) - (R.land && R.land.b === 'polar' ? 0.43 : 0.30)) * 3.4, 0, 0.95); /* (laid askew and bent, so no drift ends along a row of tiles; in the snow it is moss in patches, with snow between them) */ return Math.max(near * 0.9, S.ramp[t] ? 0 : v) * (0.72 + 0.5 * hash2(i, j, 6422));
}
/** The tufts of the look in hand, `px` pixels a tile (64 at most), joined up at the sides: blades in loose clumps, four shades from dark to dry, clear between them. */
function landTufts(px) {
  px = Math.min(px, 64);
  return landPic('tufts' + px, () => {
    const C = LAND_MEADOW, n = C.per * px, c = landCanvas(n, n), g = c.getContext('2d'), k = px / 64, L = C.look[R.land.b] || C.look.desert, rng = makeRng(8117), P = [0, 1, 2, 3, 4].map(() => new Path2D()), [soft] = landGrain(); g.lineCap = 'round';
    for (let q = 0; q < C.per * C.per * C.tufts; q++) {
      const x = rng() * n, y = rng() * n, d = 0.5 + 1.1 * soft[((y / n * 512) & 255) * 256 + ((x / n * 512) & 255)]; if (rng() > d) continue; // (thicker here, thinner there)
      const m = 2 + ((5 * rng() * d) | 0), big = 0.7 + 0.6 * rng(), shade = rng(); // one clump
      for (let z = 0; z < m; z++) {
        const a = (rng() - 0.45) * 2.5, l = (2.2 + 4.2 * rng()) * big * k, u = x + (rng() - 0.5) * 7 * k * big, v = y + (rng() - 0.5) * 5 * k * big, dx = Math.sin(a) * l, dy = -Math.cos(a) * l * 0.85, w = shade + (rng() - 0.5) * 0.7, s = w < 0.38 ? 1 : w < 0.80 ? 2 : w < 1.12 ? 3 : 4;
        for (const ox of u < 9 * k ? [0, n] : u > n - 9 * k ? [0, -n] : [0]) for (const oy of v < 9 * k ? [0, n] : v > n - 9 * k ? [0, -n] : [0]) {
          P[0].moveTo(u + ox + k, v + oy + 0.8 * k); P[0].lineTo(u + ox + dx * 0.8 + 1.6 * k, v + oy + dy * 0.6 + 1.2 * k); // (its shade)
          P[s].moveTo(u + ox, v + oy); P[s].quadraticCurveTo(u + ox + dx * 0.3, v + oy + dy * 0.7, u + ox + dx, v + oy + dy);
        }
      }
    }
    P.forEach((p, s) => { g.strokeStyle = s ? L[s] : 'rgba(18,20,8,0.34)'; g.globalAlpha = [1, 0.9, 0.85, 0.72, 0.6][s]; g.lineWidth = Math.max(0.6, [2.4, 1.7, 1.4, 1.1, 0.9][s] * k); g.stroke(p); });
    return c;
  });
}
/** The meadow on tiles i0..i1 x j0..j1 of block B, in the look in hand: a wash of green, then its tufts, thin ones further out than thick ones. */
function landMeadow(ctx, B, i0, j0, i1, j1, px) {
  let any = 0; for (let j = Math.max(0, j0 - 1); j < Math.min(S.H, j1 + 1) && !any; j++) for (let i = Math.max(0, i0 - 1); i < Math.min(S.W, i1 + 1); i++) { const t = tIdx(i, j); if ((S.vale || S.elev[t] === 0) && landMeadowAt(t) > 0) { any = 1; break; } }
  if (!any) return;
  const C = LAND_MEADOW, L = C.look[R.land.b] || C.look.desert, up = B.levels && B.levels.find((v) => v.e === (S.vale ? S.vale.lv : 0) + 1), pic = landTufts(px), n = pic.width / C.per, tufts = (g, i, j) => { g.imageSmoothingEnabled = true; g.drawImage(pic, (i % C.per) * n, (j % C.per) * n, n, n, 0, 0, TP, TP); };
  const F = new Map(), of = (t) => { let v = F.get(t); if (v === undefined) F.set(t, v = landMeadowAt(t)); return v; };
  ctx.save(); if (up) ctx.clip(up.P, 'evenodd');
  landPatches(ctx, i0, j0, i1, j1, px, C.wash, of, (g) => { g.fillStyle = `rgba(${L[0].join()},0.50)`; g.fillRect(0, 0, TP, TP); });
  landPatches(ctx, i0, j0, i1, j1, px, C.thin, of, tufts); landPatches(ctx, i0, j0, i1, j1, px, C.thick, of, (g, i, j) => tufts(g, i + 3, j + 5));
  ctx.restore();
}

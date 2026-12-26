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
/** Paint the fertile soil on tiles i0..i1 x j0..j1 in the look in hand (one unit a tile). False while its picture isn't in: paintFertile's stands in. */
function landSoil(ctx, i0, j0, i1, j1, px) {
  const pic = landSoilPic(px); if (!pic) return false;
  const G = R.land, w = i1 - i0, h = j1 - j0, M = Math.min(px, 64), F = LAND_SOIL.F || (LAND_SOIL.F = new Float32Array(9)); let x0 = w, y0 = h, x1 = -1, y1 = -1, all = 1; const at = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const t = tIdx(i, j); let n = 0;
    if (S.terrain[t] !== T_ROCK && fertNear(i, j) && !(G.void && landDeck(t)) && !(S.ramp[t] || (S.green && S.green[t] >= 2))) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) n += fertDrawn(i + a, j + b);
    at.push(n); if (n < 9) all = 0; if (n) { x0 = Math.min(x0, i - i0); y0 = Math.min(y0, j - j0); x1 = Math.max(x1, i - i0); y1 = Math.max(y1, j - j0); }
  }
  if (x1 < 0) return true;
  ctx.imageSmoothingEnabled = true;
  if (all) { ctx.save(); ctx.globalAlpha = LAND_SOIL.thin; landTiles(ctx, pic, LAND_SOIL.per, i0, j0, i1, j1); ctx.restore(); return true; }
  const W = x1 + 1 - x0, H = y1 + 1 - y0, m = landSoilSheet(1, W * M + 2, H * M + 2), im = m.createImageData(W * M + 2, H * M + 2), d = im.data, S1 = W * M + 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = at[(y + y0) * w + x + x0], i = i0 + x0 + x, j = j0 + y0 + y; if (!n) continue;
    if (n === 9) { for (let b = 0; b < M; b++) for (let a = 0, o = ((y * M + b + 1) * S1 + x * M + 1) * 4 + 3; a < M; a++, o += 4) d[o] = 255; continue; }
    for (let b = -1, k = 0; b <= 1; b++) for (let a = -1; a <= 1; a++, k++) F[k] = fertDrawn(i + a, j + b);
    landSoilMask(d, S1, x * M + 1, y * M + 1, i, j, F, M);
  }
  for (let y = 0; y < H * M + 2; y++) for (const [a, b] of [[0, 1], [S1 - 1, S1 - 2]]) d[(y * S1 + a) * 4 + 3] = d[(y * S1 + b) * 4 + 3]; // (its outermost samples once more round it, so that it joins what is painted beside it)
  for (let x = 0; x < S1; x++) for (const [a, b] of [[0, 1], [H * M + 1, H * M]]) d[(a * S1 + x) * 4 + 3] = d[(b * S1 + x) * 4 + 3];
  m.putImageData(im, 0, 0);
  const g = landSoilSheet(0, W * px, H * px); g.clearRect(0, 0, W * px + 1, H * px + 1);
  g.save(); g.beginPath(); g.rect(0, 0, W * px, H * px); g.clip(); g.imageSmoothingEnabled = true; g.setTransform(px, 0, 0, px, -(i0 + x0) * px, -(j0 + y0) * px);
  landTiles(g, pic, LAND_SOIL.per, i0 + x0, j0 + y0, i0 + x0 + W, j0 + y0 + H);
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

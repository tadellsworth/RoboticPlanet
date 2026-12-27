'use strict';
/*
 * The Stalks' cane and the energy crops on the natural land look (window.NEWLAND; with it off nothing here runs, and js/reedcane.js's drawn cane
 * and art/resources/crop.webp are used as ever; the Gray Sound has its kelp). Both are real plants, made in three dimensions (renderer/cane/,
 * finished by renderer/post/land_cane.py) and lit as the land is: a clump of tall jointed blue-green cane with long narrow leaves,
 * its shadow lying down to the right; rows of low leafy plants with a head of rose-red pods.
 *
 *   resources/land-cane.webp        five clumps (rows) in six states (columns): a quarter, half and three quarters grown, ripe, a third
 *                                   cut, two thirds cut (reedState's). 2 x 2 tiles each, its foot at (1, 1.2).
 *   resources/land-crop.webp        three plantings in four states: seedlings, leaves, nearly ripe, ripe. A tile each.
 *   ...-light.webp                  what shines of each at night, and below that its soft halo, a quarter of the size.
 *
 * Which clump stands where: never the same one beside itself, along a row, a column or a diagonal. Each biome tones it a little to its own light
 * (tone); it stays blue-green and lighter than what else grows there. When a clump is drawn, how it grows and is cut, and what it costs
 * is as in js/reedcane.js: baked into the ground, one picture a clump; at night one small sprite of its light a clump in view.
 */
const LAND_CANE = {
  px: 96, scale: 2, anchor: [0.5, 0.6], kinds: 5,
  src: { 'cane-nl': 'land-cane', 'cane-nl-light': 'land-cane-light', 'crop-nl': 'land-crop', 'crop-nl-light': 'land-crop-light' },
  // each biome's: what it is multiplied by (r, g, b), and what lies or shines on it (a colour, how much)
  tone: {
    desert: [[1.0, 0.98, 0.93], [222, 190, 150, 0.06]], jungle: [[0.93, 0.99, 0.98], [170, 235, 225, 0.06]], polar: [[0.95, 0.99, 1.0], [232, 242, 250, 0.16]],
    autumn: [[1.0, 0.98, 0.92], [200, 225, 190, 0.06]], savanna: [[1.0, 0.99, 0.90], [230, 215, 160, 0.07]], tropical: [[0.90, 0.99, 1.0], [150, 230, 225, 0.04]],
    springs: [[0.96, 0.98, 0.95], [200, 225, 205, 0.04]], swamp: [[0.97, 1.0, 0.94], [190, 235, 205, 0.12]], volcanic: [[0.97, 0.97, 0.95], [190, 190, 184, 0.11]],
    lunar: [[0.96, 0.99, 1.0], [205, 215, 225, 0.07]], alien: [[0.88, 1.0, 1.0], [190, 250, 250, 0.12]], hollow: [[0.90, 0.98, 1.0], [205, 220, 250, 0.10]],
  },
  asked: false, cache: new Map(),
};
/** Send for the pictures (with the first land biome's own: landArt). In the one-file game they are in a bundle of their own, land-plants.js. */
function landCaneArt() {
  if (LAND_CANE.asked) return; LAND_CANE.asked = true;
  for (const k in LAND_CANE.src) landFetch(k, `resources/${LAND_CANE.src[k]}.webp`);
}
/** The biome of a clump's number v (landCaneAt), and which clump it is. */
function landCaneOf(v) { const L = Object.keys(LAND_CANE.tone); return [L[v >> 3] || L[0], (v & 7) % LAND_CANE.kinds]; }
/** Which clump stands on tile (i, j), as reedVariant: { v, dx, dy }; v holds the tile's biome too (times 8). */
function landCaneAt(i, j) {
  const b = Object.keys(LAND_CANE.tone).indexOf(renderBiomeAt(tIdx(i, j))), r = Math.floor(j / 5), k = Math.floor(i / 5); // (i + 2 j over five: no two alike touch, not even at a corner; the rule changes from one five to the next so that it is no pattern, and only across such a border do two alike touch, one pair in a hundred)
  return { v: Math.max(0, b) * 8 + (((hash2(k, r, 6421) < 0.5 ? i + 2 * j : i + 3 * j) % 5) + 5) % 5, dx: (hash2(i, j, 5183) - 0.5) * 0.20, dy: (hash2(i, j, 5189) - 0.5) * 0.14 };
}
/** A cell of sheet `key` as a canvas `n` wide, the plant in it (not its shadow) toned for biome b (none: as it is; so too where a page opened from a file may not read a picture). */
function landCaneCut(key, x, y, n, b, lay = 1) {
  const c = landCanvas(n, n), g = c.getContext('2d', b ? { willReadFrequently: true } : undefined); g.drawImage(ART[key].img, x, y, n, n, 0, 0, n, n); if (!b) return c;
  try {
    const [[mr, mg, mb], [lr, lg, lb, a]] = LAND_CANE.tone[b], im = g.getImageData(0, 0, n, n), d = im.data;
    for (let k = 0; k < d.length; k += 4) { if (d[k + 3] < 8) continue; const w = clamp((d[k] + d[k + 1] + d[k + 2] - 60) / 90, 0, 1) * a * lay; d[k] = d[k] * mr * (1 - w) + lr * w; d[k + 1] = d[k + 1] * mg * (1 - w) + lg * w; d[k + 2] = d[k + 2] * mb * (1 - w) + lb * w; }
    g.putImageData(im, 0, 0);
  } catch (e) { /* as it is */ }
  return c;
}
/** A clump's picture for reedArt: kind 'art' (itself), 'glow' (its halo in the light map) or 'lights' (its light, drawn live). Null while the sheets aren't in. */
function landCane(v, st, kind) {
  const day = kind === 'art'; if (!ART[day ? 'cane-nl' : 'cane-nl-light']) return null;
  const C = LAND_CANE, [b, k] = landCaneOf(v), s = st.s < 3 ? st.s : 3 + st.c, key = `${kind}:${day ? b : ''}:${k}:${s}`; let a = C.cache.get(key); if (a) return a;
  const n = C.px * C.scale, q = n / 4, at = k * 6 + s, im = day ? landCaneCut('cane-nl', s * n, k * n, n, b) : kind !== 'glow' ? landCaneCut('cane-nl-light', s * n, k * n, n) : landCaneCut('cane-nl-light', (at % 24) * q, C.kinds * n + Math.floor(at / 24) * q, q);
  if (kind === 'deep') { const g = im.getContext('2d'), h = landCane(v, st, 'glow').img; g.globalCompositeOperation = 'lighter'; g.drawImage(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(h, 0, 0, n, n); }
  a = { img: im, scale: C.scale, anchor: C.anchor, key: 'reedcane' }; if (kind === 'lights') reedCrop(a);
  C.cache.set(key, a); return a;
}
/** Are the energy crops drawn as these are (its pictures in, on a land biome)? */
function landCropOn() { return !!(window.NEWLAND && ART['crop-nl'] && ART['crop-nl-light'] && R.biome !== 'seafloor' && !(S && S.ocean)); }
/** The picture of an energy crop `grow` grown (0 .. 1) on tile (i, j) (none: an icon); with `glow`, its light at night. */
function landCrop(grow, i, j, glow) {
  const C = LAND_CANE, q = Math.min(4, Math.floor(grow * 4 + 1e-6)), s = [0, 1, 1, 2, 3][q], on = i != null && inMap(i, j), k = on ? landVariant(i, j) : 0, b = on ? renderBiomeAt(tIdx(i, j)) : 'desert', key = `crop:${glow ? '' : b}:${k}:${q}`; // (a quarter at a time, as its tile is painted again: growStalks)
  let a = C.cache.get(key); if (!a) C.cache.set(key, (a = { img: landCaneCut(glow ? 'crop-nl-light' : 'crop-nl', s * C.px, k * C.px, C.px, glow ? null : C.tone[b] ? b : 'desert', 0.4), scale: q === 1 ? 0.8 : 1, key: glow ? 'crop-glow' : 'crop' }));
  return a;
}

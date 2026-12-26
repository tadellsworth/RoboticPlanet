'use strict';
/*
 * The realistic Stone, Ore and Crystal of the Rust, Greenreach and the Polar Caps (renderer/b/land_deposits.js; landResSet in
 * art/art-manifest.js), behind the switch window.NEWLAND: without it their pictures aren't listed, so nothing here does anything
 * and every deposit is drawn as before. Looks only: which picture lies on a tile comes from where the tile is.
 */
const LAND_DEP = { col: [], row: [], in: false };

/**
 * The Desert's own load when a game is played there (biomeRegion): its art isn't a set that waits for its biome, as the others'
 * is (LAZY_BIOMES), and no other biome draws these.
 */
const landArtKey = (key) => /^(boulder|ore|crystal)-[123](-glow)?-desert$/.test(key);
function ensureLandArt(b) {
  if (b !== 'desert' || LAND_DEP.in || !window.NEWLAND) return;
  LAND_DEP.in = true;
  for (const k of Object.keys(ART_MANIFEST)) if (landArtKey(k)) loadArtKey(k, { src: ART_MANIFEST[k] });
}

/**
 * Which of the three lies on tile (i, j): 0, 1 or 2. Going along a row or down a column it always changes, by one or by two as
 * the dice of that column or row fall (hash2: the same every time), so no two side by side are ever the same picture.
 */
function landVariant(i, j) {
  const run = (a, n, seed) => { for (let k = a.length; k <= n; k++) a.push(k ? (a[k - 1] + 1 + (hash2(k, seed, 6171) < 0.5 ? 1 : 0)) % 3 : 0); return a[n]; };
  return (run(LAND_DEP.col, i, 1) + run(LAND_DEP.row, j, 2)) % 3;
}

/**
 * The picture for resource `k` ('boulder', 'ore', 'crystal') of biome b on tile (i, j); with `glow`, its light at night (null: it
 * has none). Without a tile (a sign, an icon) the first of the three. Undefined: this biome has none, or it isn't in yet, and the
 * old one is drawn (resArt).
 */
function landDeposit(k, b, i, j, glow) {
  if (!window.NEWLAND || !LAND_RES.includes(b)) return undefined;
  const v = i != null && (i || j) ? landVariant(i, j) + 1 : 1;
  return ART[`${k}-${v}-${b}`] ? (glow ? ART[`${k}-${v}-glow-${b}`] || null : ART[`${k}-${v}-${b}`]) : undefined;
}

/** Its own size on tile (i, j), 0.97 to 1.03, so that a field isn't a grid of one size (resArtScale); 1 for what has no such pictures. */
function landSize(type, i, j) {
  if (!window.NEWLAND || (type !== R_BOULDER && type !== R_ORE && type !== R_CRYSTAL) || i == null || !inMap(i, j) || !LAND_RES.includes(renderBiomeAt(tIdx(i, j)))) return 1;
  return 0.97 + 0.02 * Math.floor(hash2(i, j, 6172) * 4);
}

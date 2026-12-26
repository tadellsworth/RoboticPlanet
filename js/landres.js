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
  const art = ART[`${k}-${v}-${b}`]; if (!art) return undefined;
  if (glow) return ART[`${k}-${v}-glow-${b}`] || null;
  if (!art.far && k === 'ore') landFar(art);
  return art;
}
/**
 * Ore's small sizes (artMip), worked up: brought down to a tile of 32 pixels its orange and its black run together into brown, on
 * the Rust the ground's own colour. So the smaller it is, the darker its dark and the brighter its bright are kept.
 */
function landFar(art) {
  art.far = true; if (!art.img || !(art.img.width >= 128)) return;
  artMip(art, 1); // (makes them)
  if (art.mips) art.mips.forEach((c, n) => {
    const a = c.width <= 32 ? 1 : c.width <= 64 ? 0.45 : 0; if (!a) return;
    const g = c.getContext('2d'), o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = a; g.drawImage(o, 0, 0); // (over itself: darks darker, brights brighter, and its colours stronger)
    g.globalCompositeOperation = 'source-over';
  });
}

/** Its own size on tile (i, j), 0.97 to 1.03, so that a field isn't a grid of one size (resArtScale); 1 for what has no such pictures. */
function landSize(type, i, j) {
  if (!window.NEWLAND || (type !== R_BOULDER && type !== R_ORE && type !== R_CRYSTAL) || i == null || !inMap(i, j) || !LAND_RES.includes(renderBiomeAt(tIdx(i, j)))) return 1;
  return 0.97 + 0.02 * Math.floor(hash2(i, j, 6172) * 4);
}

/** Is tile (i, j)'s deposit one of these? */
function landIs(type, i, j) { return !!window.NEWLAND && (type === R_BOULDER || type === R_ORE || type === R_CRYSTAL) && LAND_RES.includes(renderBiomeAt(tIdx(i, j))); }
/** How much more light Ore and Crystal give at night than their pictures alone (drawResGlow): theirs is finer drawn than the old one, so it needs more to be seen as far. */
function landGlowMore(type, i, j) { return landIs(type, i, j) ? (type === R_ORE ? 0.85 : 0.6) : 0; }
/** The glints on a rich one (drawGlint): two fine sparks of light, where the old stars covered it. */
function landGlint(ctx, x, y, i, j) {
  if (!landIs(S.res[tIdx(i, j)], i, j)) return false;
  for (let k = 0; k < 2; k++) {
    const cx = x + 6 + hash2(i, j, 70 + k) * (TP - 12), cy = y + 5 + hash2(j, i, 80 + k) * (TP - 14), r = k ? 2.5 : 3.5, w = r * 0.13, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.8);
    g.addColorStop(0, 'rgba(255,250,224,0.85)'); g.addColorStop(0.35, 'rgba(255,246,214,0.32)'); g.addColorStop(1, 'rgba(255,246,214,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    ctx.fillStyle = 'rgba(255,252,232,0.95)'; ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + w, cy - w); ctx.lineTo(cx + r, cy); ctx.lineTo(cx + w, cy + w); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - w, cy + w); ctx.lineTo(cx - r, cy); ctx.lineTo(cx - w, cy - w);
    ctx.closePath(); ctx.fill();
  }
  return true;
}

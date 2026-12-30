'use strict';
/*
 * The realistic Stone, Ore and Crystal of every biome on land (renderer/b/land_deposits.js; landResSet in art/art-manifest.js),
 * behind the switch window.NEWLAND: without it their pictures aren't listed, so nothing here does anything and every deposit is
 * drawn as before. Looks only: which picture lies on a tile comes from where the tile is. Argos has its own set here, its
 * Stone a pale neutral grey on the dark dust, which the maps out in space draw too (they are its biome).
 */
const LAND_DEP = { col: [], row: [], in: {} };

/**
 * The Desert's own load when a game is played there (biomeRegion): its art isn't a set that waits for its biome, as the others'
 * is (LAZY_BIOMES), and no other biome draws these. (In the one-file game every biome's: they are in its bundle land-<biome>.js.)
 */
const LAND_DEP_KEY = /^(?:boulder|ore|crystal)-[123](?:-glow|-rich)?-([a-z]+)$/;
const landArtKey = (key) => { const m = LAND_DEP_KEY.exec(key); return !!m && (m[1] === 'desert' || typeof window !== 'undefined' && !!window.BIOME_BUNDLE && LAND_RES.includes(m[1])); };
function ensureLandArt(b) {
  if (LAND_DEP.in[b] || !window.NEWLAND) return;
  LAND_DEP.in[b] = true;
  for (const k of Object.keys(ART_MANIFEST)) if (landArtKey(k) && k.endsWith('-' + b)) landFetch(k, ART_MANIFEST[k].src || ART_MANIFEST[k]);
}

/**
 * Which of the three lies on tile (i, j): 0, 1 or 2. Going along a row or down a column it always changes, by one or by two as
 * the dice of that column or row fall (hash2: the same every time), so no two side by side are ever the same picture.
 */
function landVariant(i, j) {
  const run = (a, n, seed) => { for (let k = a.length; k <= n; k++) a.push(k ? (a[k - 1] + 1 + (hash2(k, seed, 6171) < 0.5 ? 1 : 0)) % 3 : 0); return a[n]; };
  return (run(LAND_DEP.col, i, 1) + run(LAND_DEP.row, j, 2)) % 3;
}

/** Of the three pictures <k>-<v>-<b>, number v; or, if that one could not be fetched, one that is there. */
function landThere(k, v, b) { return landIn(`${k}-${v}-${b}`) || !LANDR.lost.has(`${k}-${v}-${b}`) ? v : [1, 2, 3].find((n) => landIn(`${k}-${n}-${b}`)) || v; }

/**
 * Below ground no sand, snow or moss lies round a deposit. What lies in a cave or in The Underway is drawn from Argos' set, the one whose
 * stones lie bare, whatever land is above. It is sent for when the view first goes below ground (ugShapes, js/caves-ui.js), so no start waits for
 * it; until all of it is in, the land's own are drawn. (The one-file game has it as a bundle of its own, land-bare.js.)
 */
const LAND_BARE = { b: 'lunar', of: null, keys: [], in: false };
function landBare() {
  const B = LAND_BARE, n = S.W * S.H; if (B.of === S && B.in) return;
  if (B.of !== S) {
    B.of = S; B.in = false; B.keys = Object.keys(ART_MANIFEST).filter((k) => LAND_DEP_KEY.test(k) && k.endsWith('-' + B.b));
    const L = B.keys.filter((k) => !landIn(k) && !LANDR.sent.has(k)), src = (k) => ART_MANIFEST[k].src || ART_MANIFEST[k];
    if (!window.BIOME_BUNDLE) for (const k of L) landFetch(k, src(k));
    else if (L.length) { for (const k of L) LANDR.sent.add(k); landBundle('land-bare.js', B.b, () => { const D = (window.LAND_DATA && window.LAND_DATA.bare) || {}; for (const k of L) if (D[src(k)]) loadArtKey(k, { src: D[src(k)] }); else landLost(k); }); }
    for (let t = n; t < S.res.length; t++) if (S.res[t] === R_URANIUM || S.res[t] === R_TITANIUM) { // (these: only what lies there, as far dug down as it is)
      const k = RES[S.res[t]].key, left = landMetalLeft(S.res[t], S.amt[t]), one = `${k}-${left}-`; loadLandMetal(k, B.b, left, true);
      if (!B.keys.some((q) => q.startsWith(one))) B.keys.push(...Object.keys(LAND_METAL_ART).filter((q) => q.startsWith(one) && q.endsWith('-' + B.b)));
    }
  }
  if (B.keys.some((k) => !landGot(k))) return;
  B.in = true; R.ugBase = null; hdReset(); R.dirty = true;
  for (let t = n; t < S.res.length; t++) if (S.res[t]) dlRepaint(t % S.W, (t / S.W) | 0); // (js/deep-look.js: only what is The Underway's)
}
/** The biome whose pictures the deposit on tile t wears: that of the land there (renderBiomeAt), or below ground the bare ones (The Sunlit Reef's: CORAL.land). */
function landDepAt(t) { if (S.reef) return CORAL.land; const b = renderBiomeAt(t); return LAND_BARE.in && LAND_BARE.of === S && S.ug && t >= S.W * S.H && LAND_RES.includes(b) ? LAND_BARE.b : b; }

/** Is what lies on tile (i, j) one of these? */
function landIs(type, i, j) { return !!window.NEWLAND && (type === R_BOULDER || type === R_ORE || type === R_CRYSTAL) && i != null && inMap(i, j) && LAND_RES.includes(landDepAt(tIdx(i, j))); }

/**
 * The picture for resource `k` ('boulder', 'ore', 'crystal') of biome b on tile (i, j); with `glow`, its light at night (null: it
 * has none). Without a tile (a sign, an icon) the first of the three. Undefined: this biome has none, or it isn't in yet, and the
 * old one is drawn (resArt).
 */
function landDeposit(k, b, i, j, glow) {
  if (!window.NEWLAND || !LAND_RES.includes(b)) return undefined;
  const v = landThere(k, i != null && (i || j) ? landVariant(i, j) + 1 : 1, b);
  return ART[`${k}-${v}-${b}`] ? (glow ? ART[`${k}-${v}-glow-${b}`] || null : ART[`${k}-${v}-${b}`]) : undefined;
}

/** How strongly what lies on tile (i, j) shows at night, if it is only moonlight on its faces, which holds still (Stone; Titanium, the darkest of the five): 0 for what glows by itself, and beats (drawResGlow, js/render.js). */
function landMoonlit(type, i, j) { return type === R_BOULDER ? (landIs(type, i, j) ? 0.8 : 0) : type === R_TITANIUM && landMetalIs(type, i, j) ? 1 : 0; }
/**
 * Its own size on tile (i, j), so that a field isn't a grid of one size, and a rich one the biggest (resArtScale); 1 for what has no such pictures.
 * Uranium's and Titanium's (js/landmetal.js) goes by the place alone: it stays as it is while they are dug down.
 */
function landSize(type, i, j) {
  if (type === R_URANIUM || type === R_TITANIUM) return landMetalIs(type, i, j) ? 0.91 + 0.025 * Math.floor(hash2(i, j, 6183) * 4) : 1;
  if (!landIs(type, i, j)) return 1;
  return richRes(tIdx(i, j)) ? 1.05 : 0.93 + 0.02 * Math.floor(hash2(i, j, 6172) * 4);
}

/**
 * What tells a rich one (drawGlint, painted into the map with it): one or two smaller pieces of the same behind it, and on
 * Ore and Crystal true glints where the sun strikes one off their faces (their own picture, laid over it as light; stone has none).
 * False: not one of these, the old stars are drawn.
 */
function landGlint(ctx, x, y, i, j) {
  const t = tIdx(i, j), type = S.res[t];
  if (!landIs(type, i, j)) return false;
  const k = RES[type].key, b = landDepAt(t), v = landVariant(i, j), at = typeof landShift === 'function' ? landShift(type, i, j) : null, cx = x + TP * (0.5 + (at ? at[0] : 0)), cy = y + TP * (0.5 + (at ? at[1] : 0));
  if (!ART[`${k}-${v + 1}-${b}`]) return false; // (not in yet)
  const g = ART[`${k}-${v + 1}-rich-${b}`], own = ART[`${k}-${v + 1}-${b}`], p = ART[`${k}-${(v + 1) % 3 + 1}-${b}`], q = ART[`${k}-${(v + 2) % 3 + 1}-${b}`];
  if (p && q) { // (behind it, in the corners its own picture leaves open; then itself again over them. An Ore has one: with both filled it was a square block)
    const side = type !== R_ORE ? 0 : v === 1 || (!v && hash2(i, j, 6179) < 0.5) ? 1 : 2, more = side ? 0.06 : 0;
    if (side !== 2) drawArtRaw(ctx, p, x + TP * (0.20 + more / 2 + 0.04 * hash2(i, j, 6173)), y + TP * (0.25 + 0.05 * hash2(i, j, 6174)), TP * (0.38 + more + 0.05 * hash2(i, j, 6175)));
    if (side !== 1) drawArtRaw(ctx, q, x + TP * (0.78 - more / 2 + 0.03 * hash2(i, j, 6176)), y + TP * (0.24 + 0.06 * hash2(i, j, 6177)), TP * (0.36 + more + 0.05 * hash2(i, j, 6178)));
    drawArtRaw(ctx, own, cx, cy, TP * resArtScale(type, S.amt[t], S.grow[t], i, j));
  }
  if (g) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawArtRaw(ctx, g, cx, cy, TP * resArtScale(type, S.amt[t], S.grow[t], i, j)); ctx.restore(); }
  return true;
}

'use strict';
/*
 * The realistic Uranium and Titanium of the land (renderer/b/land_metals.js; LAND_METAL_ART in art/art-manifest.js), one family with
 * the new Stone, Ore and Crystal (js/landres.js) and behind the same switch, window.NEWLAND: without it nothing here does anything.
 * A whole deposit has three pictures; as it is dug it goes through three more, a quarter less in each. Looks only: which
 * picture lies on a tile comes from where the tile is and how much is left in it.
 */
const LAND_METAL = { in: {} };

/**
 * Biome b's pictures of Uranium ('uranium') or Titanium ('titanium'), the first time they are wanted. Not part of the biome's set: a game
 * without Uranium, or with Titanium off, never loads them.
 */
function loadLandMetal(k, b) {
  const id = k + '-' + b;
  if (LAND_METAL.in[id]) return;
  LAND_METAL.in[id] = true;
  const go = (D) => { for (const key of Object.keys(LAND_METAL_ART)) if (key.startsWith(k + '-') && key.endsWith('-' + b)) { const src = D ? D[key] : LAND_METAL_ART[key]; if (src) loadArtKey(key, { src }); } };
  if (!window.BIOME_BUNDLE) { go(); return; }
  // (the one-file game: a bundle beside the page, metal-<resource>-<biome>.js)
  const s = document.createElement('script');
  s.src = `metal-${id}.js`;
  s.onload = () => { const d = window.METAL_DATA && window.METAL_DATA[id]; if (d) go(d); };
  document.head.appendChild(s);
}

/** What the map in play has of them in biome b, loaded with the biome (biomeRegion), so the first picture of the map has them. */
function ensureLandMetal(b) {
  if (!window.NEWLAND || !LAND_METALS.includes(b) || typeof S === 'undefined' || !S || !S.res) return;
  if ((S.settings && S.settings.nuke) || S.res.includes(R_URANIUM)) loadLandMetal('uranium', b);
  if (typeof advOn === 'function' && advOn()) loadLandMetal('titanium', b);
}

/**
 * The picture of Uranium or Titanium (`type`) of biome b on tile (i, j) with `amt` left; with `glow`, its light at night. Whole, one of
 * three (landVariant: never the same one side by side); dug down to three, two or one quarter, that one. Without a tile (a sign, an icon) the
 * first. Undefined: this biome has none, or it isn't in yet, and the old one is drawn (resArt).
 */
function landMetal(type, b, i, j, glow, amt) {
  if (!window.NEWLAND || !LAND_METALS.includes(b)) return undefined;
  const k = RES[type].key, left = amt == null ? 4 : clamp(Math.ceil(amt * 4 / RES[type].amount), 1, 4), v = left === 4 && i != null && (i || j) ? landVariant(i, j) + 1 : 1;
  if (!ART[`${k}-${left}-${v}-${b}`]) { loadLandMetal(k, b); return undefined; }
  return glow ? ART[`${k}-${left}-${v}-glow-${b}`] || null : ART[`${k}-${left}-${v}-${b}`];
}

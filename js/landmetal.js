'use strict';
/*
 * The realistic Uranium and Titanium of the land (renderer/b/land_metals.js; LAND_METAL_ART in art/art-manifest.js), one family with
 * the new Stone, Ore and Crystal (js/landres.js) and behind the same switch, window.NEWLAND: without it nothing here does anything.
 * There are three shapes of each, and every shape has four pictures: whole, and dug down to three, two and one quarter. Looks only: which
 * shape lies on a tile comes from where the tile is, which of its four from how much is left in it.
 */
const LAND_METAL = { in: {}, wait: { of: null, q: new Set() } };

/**
 * Biome b's pictures of Uranium ('uranium') or Titanium ('titanium'), the first time they are wanted. Not part of the biome's set: a game
 * without Uranium, or with Titanium off, never loads them.
 */
function loadLandMetal(k, b) {
  const id = k + '-' + b, one = window.BIOME_BUNDLE;
  if (LAND_METAL.in[id]) return;
  LAND_METAL.in[id] = true;
  const go = (D) => { for (const key of Object.keys(LAND_METAL_ART)) if (key.startsWith(k + '-') && key.endsWith('-' + b) && (D || key.startsWith(k + '-4'))) { const src = D ? D[key] : LAND_METAL_ART[key]; if (src) loadArtKey(key, { src }); } };
  if (!one) { go(); return; }
  // (the one-file game: a bundle beside the page, metal-<resource>-<biome>.js, whole and dug down together)
  const s = document.createElement('script');
  s.src = `metal-${id}.js`;
  s.onload = () => { const d = window.METAL_DATA && window.METAL_DATA[id]; if (d) go(d); };
  document.head.appendChild(s);
}

/**
 * The dug-down ones, the first time one is dug in a game. Once all are in, only the tiles that waited for them are painted again, a few a
 * frame (flushTiles, with the scars' own): were they loaded as the rest of the art, the whole map would be baked again in the middle of play.
 */
function loadLandMetalDug(k, b) {
  const id = k + '-' + b + '-dug';
  if (LAND_METAL.in[id] || window.BIOME_BUNDLE) return;
  LAND_METAL.in[id] = true;
  const keys = Object.keys(LAND_METAL_ART).filter((key) => key.startsWith(k + '-') && key.endsWith('-' + b) && !key.startsWith(k + '-4'));
  let left = keys.length;
  const done = () => {
    if (--left) return;
    const w = LAND_METAL.wait; if (typeof S === 'undefined' || !S || w.of !== S) return;
    if (!R.scarLater || R.scarLater.of !== S) R.scarLater = { of: S, q: new Set() };
    for (const t of w.q) R.scarLater.q.add(t);
    w.q.clear(); R.dirty = true;
  };
  for (const key of keys) loadImg('art/' + LAND_METAL_ART[key], (img) => { ART[key] = { img, scale: 0, anchor: '', shadow: false, key, frames: 0, cols: 0, slice: false }; done(); }, done);
}

/** What the map in play has of them in biome b, loaded with the biome (biomeRegion), so the first picture of the map has them. */
function ensureLandMetal(b) {
  if (!window.NEWLAND || !LAND_METALS.includes(b) || typeof S === 'undefined' || !S || !S.res) return;
  if ((S.settings && S.settings.nuke) || S.res.includes(R_URANIUM)) loadLandMetal('uranium', b);
  if (typeof advOn === 'function' && advOn()) loadLandMetal('titanium', b);
}

/**
 * The picture of Uranium or Titanium (`type`) of biome b on tile (i, j) with `amt` left; with `glow`, its light at night. One of three
 * shapes (landVariant: never the same one side by side), which it keeps as it is dug. Without a tile (a sign, an icon) the first. While its
 * dug-down pictures are on their way it is drawn whole; undefined: this biome has none, or they aren't in yet, and the old one is drawn (resArt).
 */
function landMetal(type, b, i, j, glow, amt) {
  if (!window.NEWLAND || !LAND_METALS.includes(b)) return undefined;
  const k = RES[type].key, v = i != null && (i || j) ? landVariant(i, j) + 1 : 1;
  if (!ART[`${k}-4-${v}-${b}`]) { loadLandMetal(k, b); return undefined; }
  let left = amt == null ? 4 : clamp(Math.ceil(amt * 4 / RES[type].amount), 1, 4);
  if (left < 4 && !ART[`${k}-${left}-${v}-${b}`]) {
    const w = LAND_METAL.wait; if (w.of !== S) { w.of = S; w.q.clear(); }
    if (i != null && inMap(i, j)) w.q.add(tIdx(i, j));
    loadLandMetalDug(k, b); left = 4;
  }
  return ART[`${k}-${left}-${v}${glow ? '-glow' : ''}-${b}`] || null;
}

/** Is what lies on tile (i, j) one of these? */
function landMetalIs(type, i, j) { return !!window.NEWLAND && (type === R_URANIUM || type === R_TITANIUM) && i != null && inMap(i, j) && LAND_METALS.includes(renderBiomeAt(tIdx(i, j))); }

'use strict';
/*
 * The realistic Uranium and Titanium of the land (renderer/b/land_metals.js; LAND_METAL_ART in art/art-manifest.js), one family with
 * the new Stone, Ore and Crystal (js/landres.js) and behind the same switch, window.NEWLAND: without it nothing here does anything.
 * There are three shapes of each, and every shape has four pictures: whole, and dug down to three, two and one quarter. Looks only: which
 * shape lies on a tile comes from where the tile is, which of its four from how much is left in it.
 */
const LAND_METAL = { in: {}, wait: { of: null, q: new Set() } };

/**
 * Biome b's pictures of Uranium ('uranium') or Titanium ('titanium') with `left` quarters in it (4: whole; its three shapes, and their light
 * at night), the first time they are wanted. Not part of the biome's set: a game without Uranium, or with Titanium off, never loads them,
 * and what a deposit looks like dug further down comes when the first is dug that far (`dug`): then, once all are in, only the tiles that
 * waited for them are painted again, a few a frame (flushTiles, with the scars' own); as the rest of the art, the whole map would be painted
 * again in the middle of play. In the one-file game each such set is a bundle beside the page, metal-<resource>-<biome>-<left>.js.
 */
function loadLandMetal(k, b, left, dug) {
  const id = `${k}-${b}-${left}`; if (LAND_METAL.in[id]) return;
  LAND_METAL.in[id] = true;
  const keys = Object.keys(LAND_METAL_ART).filter((key) => key.startsWith(`${k}-${left}-`) && key.endsWith('-' + b));
  let n = keys.length;
  const done = () => {
    if (--n) return;
    const w = LAND_METAL.wait; if (typeof S === 'undefined' || !S || w.of !== S) return;
    if (!R.scarLater || R.scarLater.of !== S) R.scarLater = { of: S, q: new Set() };
    for (const t of w.q) R.scarLater.q.add(t);
    w.q.clear(); R.dirty = true;
  };
  const get = (D) => { for (const key of keys) {
    const src = D ? D[key] || '' : LAND_METAL_ART[key]; if (!dug) { if (src) loadArtKey(key, { src }); else landLost(key); continue; }
    loadImg(D ? src : 'art/' + src, (img) => { ART[key] = { img, scale: 0, anchor: '', shadow: false, key, frames: 0, cols: 0, slice: false }; done(); }, () => { LANDR.lost.add(key); done(); });
  } };
  if (!window.BIOME_BUNDLE) { get(); return; }
  const go = () => get((window.METAL_DATA && window.METAL_DATA[id]) || {});
  if (!dug) { landBundle(`metal-${id}.js`, b, go); return; }
  const s = document.createElement('script'); s.src = `metal-${id}.js`; s.onload = s.onerror = go; document.head.appendChild(s);
}
/** How many quarters are left of a deposit of `type` with `amt` in it. */
function landMetalLeft(type, amt) { return clamp(Math.ceil(amt * 4 / RES[type].amount), 1, 4); }

/** What the map in play has of them, loaded with biome b (biomeRegion), so the first picture of the map has them: each as far dug down as any now is. */
function ensureLandMetal(b) {
  if (!window.NEWLAND || !LAND_METALS.includes(b) || typeof S === 'undefined' || !S || !S.res) return;
  const W = R.world && R.world.of === S && R.world.loc, at = W && BIOME_ORDER.indexOf(b);
  for (let t = 0; t < S.res.length; t++) if ((S.res[t] === R_URANIUM || S.res[t] === R_TITANIUM) && (!W || W[t] === at)) loadLandMetal(RES[S.res[t]].key, b, landMetalLeft(S.res[t], S.amt[t]));
}

/**
 * The picture of Uranium or Titanium (`type`) of biome b on tile (i, j) with `amt` left; with `glow`, its light at night. One of three
 * shapes (landVariant: never the same one side by side), which it keeps as it is dug. Without a tile (a sign, an icon) the first, whole or
 * as whole as there is. While the pictures it needs are on their way it is drawn less dug, or more; undefined: this biome has none, or none
 * is in yet, and the old one is drawn (resArt).
 */
function landMetal(type, b, i, j, glow, amt) {
  if (!window.NEWLAND || !LAND_METALS.includes(b)) return undefined;
  const k = RES[type].key, own = i != null && (i || j) ? landVariant(i, j) + 1 : 1, has = (l) => ART[`${k}-${l}-${landThere(`${k}-${l}`, own, b)}-${b}`];
  let left = amt == null ? 4 : landMetalLeft(type, amt);
  if (!has(left)) {
    const near = [left + 1, left + 2, left + 3, left - 1, left - 2, left - 3].find((l) => l > 0 && l < 5 && has(l));
    if (amt != null || !near) loadLandMetal(k, b, left, !!near);
    if (!near) return undefined;
    if (amt != null) { const w = LAND_METAL.wait; if (w.of !== S) { w.of = S; w.q.clear(); } if (i != null && inMap(i, j)) w.q.add(tIdx(i, j)); }
    left = near;
  }
  const v = landThere(`${k}-${left}`, own, b);
  return ART[`${k}-${left}-${v}${glow ? '-glow' : ''}-${b}`] || null;
}

/** Is what lies on tile (i, j) one of these? */
function landMetalIs(type, i, j) { return !!window.NEWLAND && (type === R_URANIUM || type === R_TITANIUM) && i != null && inMap(i, j) && LAND_METALS.includes(renderBiomeAt(tIdx(i, j))); }

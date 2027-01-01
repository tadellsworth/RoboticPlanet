'use strict';
/*
 * The natural ground's pictures (js/land-look.js, js/land-water.js, js/landres.js, js/landmetal.js), there before a map is seen. Looks
 * only: nothing here touches the game's rules, and with the look off (js/land-on.js) nothing here does anything.
 *
 * - Every picture has a very small one that comes with the game's code (js/land-small.js, made by tools/land-small.py), which stands in for it
 *   from the first (landStandIn): so a map always opens in its own look, softer where a region's pictures aren't in yet, and the old look is
 *   never seen. Where a picture never comes (landLost) the small one stays, the whole game; the next start asks for it again.
 * - Sent for early (landWant): as soon as the menus show which biome is to be played, or the player points at it (landPoint), ahead of all other
 *   art waiting to be fetched (landSoon). On Ithaca I the regions in the first view are sent for first, the others once those are in (landFar).
 *   What the painter needs whichever map it is, and the likeliest region's own, is made ready in the menus' idle moments (landIdle).
 * - The start (landEnter, from enterGame): a cover lies over the map, under the interface and the briefing card. The land's outlines are worked
 *   out while its pictures come; then what is in view is painted, finished, and the cover fades. A game for one stands still meanwhile; a
 *   multiplayer game does not (its clock is everyone's). Where the pictures won't be there in time (landSlow) it is painted with the small ones.
 *   What is out of view follows over the next frames, the nearest first; until then its colours are there (landWash, js/land-look.js).
 * - What comes later (landLate) is painted in where it belongs, a region at a time once all of that region's are in (landRenew): the sharp
 *   chunks in view are made beside those on the screen and change places with them in one go, the rest follows a block at a time.
 * - The space maps' decks and hulls (js/space.js: SPACE_BAKED) go with the rock's pictures: sent for, waited for and painted in late as those are. They have no
 *   small ones, so a start waits longer for them (landDecked). The Graveyard, which has nothing but such pictures, is baked in one go under the cover when they're in.
 * - The old pictures that these replace (landSpare) are fetched only for a map that keeps the old ground (landOld): The Graveyard. (The Gray Sound, Under the Ice, The Geode and The Salt Mirror have ground of their own.)
 *
 * A NEW KIND OF LAND PICTURE takes three steps, and all of the above holds for it too:
 *   1. The file is art/biomes/<biome>/land-<name>.webp. (The one-file game: tools/build-single.js puts every land-*.webp in the biome's bundle.)
 *   2. One line where it's drawn: landMore('<kind>', '<name>', ['jungle', ...]) (js/land-look.js); no list: every biome. Its key is <kind>-nl-<biome>.
 *      It is then sent for with the biome's ground, a start waits for it, and if it comes late the map changes over to it by itself.
 *      Then a line in tools/land-small.py, and run it, where the land would look another without it (its colour, its shape); what is only laid over it can wait.
 *   3. Draw it from ART['<kind>-nl-' + biome], and nothing where that is missing: it may be late, or never come. (What is made of
 *      it at some size is kept by landPic, js/land-look.js, which starts again when the region's own pictures come in.)
 */
const LANDR = {
  most: 2600,  // how long a start waits for its pictures, ms
  idle: 700,   // and how long while none of them comes in (landSlow)
  decks: 6000, // the same two for a map of decks or wrecks in space, which has no small pictures of those to open with (shorter in a multiplayer game): see landDecked
  deckIdle: 2500,
  all: 12000,  // how long it may take in all, on a machine too slow for it (half of it in a multiplayer game): then it's opened with what is painted
  whole: 1100, // what is out of view is painted under the cover too, as long as the start hasn't taken this long
  say: 500,    // the cover's words come up after this long
  slice: 120,  // ms of painting a frame under the cover (half of it in a multiplayer game, which goes on meanwhile), more where a frame takes longer than that anyway
  menu: 9,     // and behind the main menu, whose own backdrop fades in when it's painted (landMenu); more where a frame takes longer than that anyway
  gap: 8000,   // on a slow line: what has come of a region is painted in though more is on its way, no more often than this
  small: null, // the sheet of small pictures (js/land-small.js), once it's read
  hold: null,  // the start under way: { of: S, t0, near: its biomes, baked, done }
  job: null,   // the sharp chunks under way of a region whose pictures have come in (landRenew)
  back: null,  // the main menu's backdrop, while it's painted: { of: S, t0 }
  fresh: new Map(), came: 0, // regions of the map on the screen with pictures newer than its painting ('': of no region), each since when; and when the last one came
  far: null,   // { of: S, q: the biomes of Ithaca I not sent for yet }
  // likely, point: the biome most likely played next, and whether that's what the player points at; sites: the landing sites asked for; ahead: what is made ahead (landIdle), and how far it is
  sent: new Set(), lost: new Map(), stood: new Set(), asked: 0, save: null, likely: '', point: false, sites: null, ahead: { b: '', px: 0, n: 0, lie: 0, next: 0 }, // (lost: what never came, and where it should have come from)
};

/* ------------------------------------------------------------------ the small pictures */

/** (boot, js/main.js) The sheet of small pictures is read, a few ms, and then `then` called (it comes to nothing, too): true if it's on its way. */
function landSmallRead(then) {
  if (!window.NEWLAND || typeof LAND_SMALL !== 'object') return false; const im = new Image(); ART_WAIT.add('land-small');
  im.onload = () => { ART_WAIT.delete('land-small'); LANDR.small = im; then(); }; im.onerror = () => { ART_WAIT.delete('land-small'); then(); }; im.src = LAND_SMALL.src; return true;
}
/** How large a small picture is made, where the painter goes by its size: [width, height] by its kind. */
const LAND_SIZE = { ground: [512, 512], rock: [512, 512], drifts: [512, 512], fertile: [576, 576], water: [512, 512], cliff: [1536, 360], lava: [512, 512], cane: [1152, 960], crop: [384, 288], frost: [512, 512] };
/** The small picture `key` of the sheet, drawn as large as its own would be: a joined-up one runs on past its sides (lava: a quarter of it each way, four times over), the cliffs' strip is laid end to end, turned round each time. */
function landSmallPic(key) {
  const [x, y, w, h] = LAND_SMALL.at[key], kind = key.split('-')[0], size = LAND_SIZE[kind] && (key === 'crop-nl-light' ? [384, 312] : LAND_SIZE[kind]), im = LANDR.small; if (!size) { const c = landCanvas(w, h); c.getContext('2d').drawImage(im, x, y, w, h, 0, 0, w, h); return c; }
  const [W, H] = size, c = landCanvas(W, H), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (kind === 'cane' || kind === 'crop') { g.drawImage(im, x, y, w, h, 0, 0, W, H); return c; }
  if (kind === 'cliff') { const k = h / H; for (let n = 0; n < 4; n++) { g.setTransform(n & 1 ? -1 : 1, 0, 0, 1, (n + (n & 1)) * W / 4, 0); for (const r of Object.values(LAND.rows)) g.drawImage(im, x, y + r[0] * k, w, r[1] * k, 0, r[0], W / 4, r[1]); } return c; }
  const one = landCanvas(w, h); one.getContext('2d').drawImage(im, x, y, w, h, 0, 0, w, h); const p = g.createPattern(one, 'repeat'); const k = key === 'water-nl-volcanic' ? 4 : 1; p.setTransform(new DOMMatrix([W / w / k, 0, 0, H / h / k, 0, 0])); g.fillStyle = p; g.fillRect(0, 0, W, H);
  if (kind === 'ground' || kind === 'rock' || kind === 'fertile' || kind === 'frost') { g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(landGrit(), 'repeat'); g.globalAlpha = kind === 'ground' ? 0.5 : 1; g.fillRect(0, 0, W, H); } // (a fine grain, or it would look out of focus)
  return c;
}
/** Fine grain as a grey picture, joined up at its sides: what a small picture has lost. */
function landGrit() {
  if (LANDR.grit) return LANDR.grit; const n = 256, c = LANDR.grit = landCanvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), [, grit] = landGrain();
  for (let k = 0; k < n * n; k++) { im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = 128 + 52 * grit[k]; im.data[k * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c;
}
/** Is picture `key` itself in (not only the small one)? */
function landIn(key) { return !!ART[key] && !ART[key].small; }
/** Until biome b's own pictures are in, the small ones stand in their place in ART, for whatever draws them (each made when it's first drawn); what comes in takes its place from them. */
function landStandIn(b) {
  if (!LANDR.small || LANDR.stood.has(b)) return; LANDR.stood.add(b);
  const put = (key, from = key) => { if (ART[key]) return; let c = null, made; const c0 = LAND_SMALL.at[from]; ART[key] = { get img() { if (!c || made !== R.gpuResets) { made = R.gpuResets; c = landSmallPic(from); c.kept = true; } return c; }, scale: 0, anchor: '', shadow: false, key, frames: 0, cols: 0, slice: false, small: true }; if (c0.length > 4) ART[key].avg = c0.slice(4); }; // (avg: avgColor, worked out beforehand)
  for (const key in LAND_SMALL.at) if (key.endsWith('-' + b) || key.startsWith(`plant-${b}-`)) { put(key); const m = /^(.+)-1-([a-z]+)$/.exec(key); if (m) for (const n of [2, 3]) put(`${m[1]}-${n}-${m[2]}`, key); } // (one shape of a deposit for all three)
  for (const key of ['cane-nl', 'crop-nl', 'crop-nl-light']) put(key); if (b === 'volcanic') put('lava-life-nl'); if (b === 'polar') put('water-nl-ice');
}

/* ------------------------------------------------------------------ which map, which pictures */

/** Does the map in S wear the natural ground (once its pictures are in: landStart)? */
function landNew() {
  if (typeof window === 'undefined' || !window.NEWLAND || typeof S === 'undefined' || !S || !S.settings || S.ocean || S.geode || S.salt || S.stilt || graveShape()) return false; // (floors of their own: S.geode, js/geode-ui.js; S.salt, js/salt-ui.js)
  return !!S.region || landBiomes().every((b) => LAND.look[b]);
}
/** Is the map in S one of decks or wrecks in space (Orbital Platforms, The Void Fleet's stations, The Graveyard)? */
function landDecked() { return orbitalShape() || voidShape() || graveShape(); }
/** The biomes of the map in S (not Ithaca I's: worldLook's order). */
function landBiomes() {
  const L = [artBiome(biome())]; if (S.caves) L.push('hollow'); else if (S.cald) L.push('volcanic'); else if (S.settings.biome2) L.push(artBiome(S.settings.biome2)); return L;
}
/** The old pictures of biome b that the natural ground, its water and its deposits stand in place of (its light at night is still asked after, and small). */
const LAND_SPARE = /^(?:ground|water|rock|cliff|(?:boulder|ore|crystal|uranium-[1-4])(?:-glow)?)-([a-z]+)$/;
function landSpare(key) {
  if (typeof window === 'undefined' || !window.NEWLAND && !window.BIOME_BUNDLE) return false;
  const m = LAND_SPARE.exec(key); return !!(m && LAND.look[m[1]] && m[1] !== 'desert');
}
/** Send for biome b's old ground, water, rock, cliffs and deposits after all. */
function landOld(b) {
  if (LANDR.sent.has('old:' + b) || !LAND.look[b] || typeof ART_MANIFEST !== 'object') return;
  LANDR.sent.add('old:' + b); if (window.NEWLAND && typeof advOn === 'function' && advOn()) ensureTiArt(b);
  const keys = Object.keys(ART_MANIFEST).filter((k) => landSpare(k) && LAND_SPARE.exec(k)[1] === b); if (!keys.length) return;
  const of = (k) => (typeof ART_MANIFEST[k] === 'string' ? { src: ART_MANIFEST[k] } : ART_MANIFEST[k]);
  if (!window.BIOME_BUNDLE) { for (const k of keys) loadArtKey(k, of(k)); return; }
  landBundle(`biome-${b}-old.js`, b, () => { const D = window.BIOME_DATA && window.BIOME_DATA[b + '-old']; if (D) for (const k of keys) if (D[k]) loadArtKey(k, { ...of(k), src: D[k] }); });
}
/** (The one-file game) The bundle `file` beside the page, for biome b, then go(): how many pictures are in it isn't known till it's there, so the map waits for it as for a picture. */
function landBundle(file, b, go) {
  const s = document.createElement('script'), id = `bundle:${file}-${b}`; ART_WAIT.add(id);
  s.src = file; s.onload = s.onerror = () => { go(); ART_WAIT.delete(id); }; document.head.appendChild(s);
}
/** Send for one of the natural land's pictures: `src` in art/, or in the one-file game in the bundle land-<biome>.js. */
function landFetch(key, src) {
  if (LANDR.sent.has(key)) return; LANDR.sent.add(key);
  if (!window.BIOME_BUNDLE) { loadArtKey(key, { src }); return; }
  if (key === 'ground-nl-desert') return; // (the Desert's ground comes with the rest at boot: art-other.js)
  if (/^ground-nl-/.test(key)) { ensureBiomeArt(key.slice(10)); return; } // (with its plants: the swatch in the menus is these)
  const m = /^biomes\/([a-z]+)\//.exec(src), b = m ? m[1] : /\/land-/.test(src) ? 'plants' : 'desert', D = LANDR.data || (LANDR.data = {}), q = D[b] || (D[b] = { q: [], in: false });
  const one = ([k, f]) => { const d = window.LAND_DATA && window.LAND_DATA[b]; if (d && d[f]) loadArtKey(k, { src: d[f] }); else landLost(k); };
  if (q.in) { one([key, src]); return; }
  q.q.push([key, src]); if (q.q.length === 1) landBundle(`land-${b}.js`, b, () => { q.in = true; q.q.forEach(one); });
}
/** (loadArtKey) Is this fetched ahead of the art that waits? */
function landSoon(key) { return /-nl(-|$)/.test(key) || /^(boulder|ore|crystal)-[123]|^(uranium|titanium)-\d-\d/.test(key) || /^(plant|fertile)-[a-z]+/.test(key) || spaceBakedKey(key); }
/** Picture `key` of the natural land: is it in, or will it never come (then the small one stands in for good)? */
function landGot(key) { return landIn(key) || LANDR.lost.has(key); }
/** (loadArtKey) Picture `key` could not be fetched from `src`, twice. */
function landLost(key, src) { if (!window.NEWLAND || !landSoon(key)) return; LANDR.lost.set(key, src); if (bakedArt(key)) landLate(key); }
/** (landEnter) A new start: what could not be fetched is asked for once more. */
function landAskAgain() { for (const [key, src] of [...LANDR.lost]) if (src && !/^data:/.test(src)) { LANDR.lost.delete(key); loadArtKey(key, { src }); } }
/** What landImg has when there is no picture at all: nothing to be seen (pebbles, drifts). */
function landBlank() { return LANDR.blank || (LANDR.blank = landCanvas(640, 320)); }

/** The natural land's own picture for what a region's textures are asked for (biomeRegion: the overview's colours, ground laid over ground, the land beyond the map), or null while it isn't in. */
function landTexture(b, kind) {
  const a = kind !== 'cliff' && ART[`${kind}-nl-${b}`]; if (!a || !LAND.look[b]) return null; // (its cliffs are cut to another pattern)
  if (!a.wide) a.wide = kind === 'ground' ? 4 : kind === 'rock' ? 8 : LAKE.wide[b] || 8; // (how many tiles one picture covers: drawTexture)
  return a;
}
/**
 * Rock and water on the small map (biomeRegion), for they are what stops a robot and must part from the ground, and from each other, at a glance. The
 * mean colours of their pictures don't: the new rock lies in so much light that it averages out near its ground. So these are its own colours, deeper: the
 * rock darker than any ground, the water bluer. (Measured, they part at least as well as the old look's in every biome but the Polar Caps, and there nearly.)
 */
const LAND_MINI = {
  desert: { rock: [56, 39, 29], water: [36, 98, 116] }, jungle: { rock: [36, 42, 37], water: [44, 92, 106] }, polar: { rock: [74, 82, 92], water: [25, 59, 86] },
  autumn: { rock: [52, 51, 50], water: [46, 88, 108] }, savanna: { rock: [84, 50, 33], water: [44, 78, 94] }, swamp: { rock: [32, 32, 26], water: [44, 68, 74] },
  volcanic: { rock: [32, 29, 29] }, lunar: { rock: [58, 59, 61], water: [96, 128, 158], [R_BOULDER]: [200, 196, 188] }, alien: { rock: [31, 28, 46], water: [140, 44, 114] },
  springs: { rock: [100, 80, 58], water: [40, 152, 148] }, tropical: { rock: [110, 104, 92], water: [30, 142, 162] }, hollow: { rock: [33, 28, 42], water: [16, 24, 58] },
};
/** What the swatch of biome b shows (ui.js, biomeGround): its ground and a few plants, and no more of it till it's chosen. */
function swatchArt(b) {
  if (!window.NEWLAND || !LAND.look[artBiome(b)]) { ensureBiomeArt(b); return; }
  b = artBiome(b); landFetch('ground-nl-' + b, `biomes/${b}/land-ground.webp`);
  if (window.BIOME_BUNDLE) { ensureBiomeArt(b); return; }
  for (const n of b === 'springs' ? [1, 2, 4] : [1, 3, 6]) ensureBiomeKey(`plant-${b}-${n}`);
}

/* ------------------------------------------------------------------ sent for early */

/** Biome b is about to be played: all the pictures its land needs (nuke, titan: its Uranium and Titanium too, as most maps start with them: three quarters, and whole). */
function landWant(b, nuke, titan) {
  const own = !!BIOME_ART[b]; b = artBiome(b); if (!b || !window.NEWLAND || !LAND.look[b]) return; // (own: The Geode and The Salt Mirror keep the ground they have, and only what lies on it is the land's)
  if (!own) landArt(b); ensureLandArt(b); ensureBiomeArt(b);
  if (nuke) loadLandMetal('uranium', b, 3); if (titan) loadLandMetal('titanium', b, 4);
}
/** The same for a game's options: { shape, biome, biome2, nuke, advanced } (a biome or a map type that isn't settled yet: null). */
function landWantFor(o) {
  const P = o.shape == null ? {} : SHAPE_PRESETS[o.shape] || {}; if (P.world) landWantWorld(o.sites);
  if (o.shape != null && spaceMap(o.shape)) { ensureSpaceArt(); ensureSkyArt(P); if (P.graveyard && window.NEWLAND) { const b = artBiome(mapLook(o.shape)); landOld(b); ensureLandArt(b); ensureBiomeArt(b); if (o.nuke) loadLandMetal('uranium', b, 3); } } // (its decks and the planet below them; the Graveyard keeps the old rock)
  if (P.world || P.ocean || P.graveyard) return;
  const own = o.shape == null ? '' : mapLook(o.shape), b = own || (o.biome && !biomeAllowed(o.biome, o.shape || 0) ? BIOME_ORDER[0] : o.biome); if (!b || !BIOMES[b]) return; // (as resolveRandom)
  LANDR.likely = b; landWant(b, o.nuke, o.advanced); if (P.caves) landWant('hollow', o.nuke, o.advanced); else if (P.caldera) landWant('volcanic', o.nuke, o.advanced); else if (!own && o.biome2 && BIOMES[o.biome2]) landWant(o.biome2, o.nuke, o.advanced);
}
/** Ithaca I: the regions a first view can show at the landing sites `sites` (tiles; none: any of the six pairs', those at most of them first). The others follow once the game is on (landFar). */
function landWantWorld(sites) {
  if (!window.NEWLAND) return; const A = worldLayout(), T = sites || WORLD_STARTS.flatMap((_, k) => { const P = worldStart(k + 1); return [P.ta, P.tb]; }), r = landReach(), on = new Map(), id = T.join(); if (LANDR.sites === id) return; LANDR.sites = id;
  for (const t of T) {
    const x = t % A.W, y = (t / A.W) | 0, near = new Set(); for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(A.H - 1, y + r); j++) for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(A.W - 1, x + r); i++) { const n = A.terr[j * A.W + i]; if (n >= 0 && dist2(i, j, x, y) <= r * r) near.add(CONT_REGIONS[A.list[n].reg][1]); }
    const own = CONT_REGIONS[A.list[A.terr[t]].reg][1]; for (const b of near) on.set(b, (on.get(b) || 0) + (b === own ? 3 : 1));
  }
  const L = [...on.keys()].sort((p, q) => on.get(q) - on.get(p)); LANDR.likely = L[0]; for (const b of L) landWant(b);
}
/** The landing sites picked for the Global War (js/worldview.js), or none. */
function landSites() { const m = UI.menu; if (!gwarOn() || !m.start) return null; const P = worldStart(m.start); return m.end > 0 ? [P.ta] : m.end < 0 ? [P.tb] : [P.ta, P.tb]; }
/** Custom Game's settings, as they stand. */
function landWantMenu() { const m = UI.menu; landWantFor({ shape: m.shapeRnd ? null : m.shape || 0, biome: m.biomeRnd ? null : BIOME_ORDER[m.biome || 0], biome2: chosenSecondBiome(m, menuSize()), nuke: !!m.nuke, advanced: menuTitan(), sites: landSites() }); }
/** Mission k; none: the one picked, or else the next to be done. */
function landWantMission(k = UI.msSel) { if (k == null) { const c = loadCampaign(); k = MISSIONS.findIndex((m) => !(c.done[m.id] || []).some(Boolean)); } if (MISSIONS[k]) landWantFor(missionOptions(k, UI.msDiff ?? MISSION_DIFF_DEFAULT)); }
/** A saved game, by its line (readSaveMeta). far: it's only likely, not pointed at. */
function landWantSave(g, far) { if (!g || !g.biome) return; if (/Ithaca I$/.test(g.map)) { if (!far) landWantWorld(); } else if (spaceMap(g.shape || 0)) landWantFor({ shape: g.shape, biome: g.biome }); else { LANDR.likely = g.biome; landWant(g.biome); } }
/** A few times a second in the menus: which game is most likely started next, by what is open on the screen. */
function landGuess() {
  const open = (id) => { const e = document.getElementById(id); return !!e && !e.hidden; };
  if (typeof LAUNCH === 'object' && LAUNCH.on && LAUNCH.m && LAUNCH.m.settings) { const s = LAUNCH.m.settings; landWantFor({ shape: s.shape, biome: s.biome, biome2: s.biome2, nuke: s.nuke, advanced: s.advanced === true }); return; } // (the countdown of a multiplayer game)
  if (typeof CG === 'object' && CG.on && CG.run && Array.isArray(CG.run.battles)) { const b = CG.run.battles.find((x) => !x.result); if (b) { const o = contBattleOptions(CG.run, b); landWantFor(o); } return; }
  if (open('screen-mp') && typeof NET === 'object' && NET.settings) { const s = NET.settings; landWantFor({ shape: s.shape, biome: s.biome, biome2: s.biome2, nuke: s.nuke, advanced: s.advanced === true }); return; }
  if (open('screen-missions')) { landWantMission(); return; }
  if (open('screen-watch') && WATCH.setup) { const w = WATCH.setup; landWantFor({ shape: w.shapeRnd ? null : w.shape, biome: w.biomeRnd ? null : BIOME_ORDER[w.biome], biome2: chosenSecondBiome(w, w.size), nuke: w.nuke !== 0 }); return; }
  if (open('screen-welcome')) { landWantFor(missionOptions(0, UI.msDiff ?? MISSION_DIFF_DEFAULT)); return; } // (a first game: most take the tutorial)
  if (!open('screen-menu')) return;
  if (UI.menuView === 'setup') { landWantMenu(); return; }
  // (the main menu: the game Continue goes on with, or New game's when there is none, once everything else is in)
  if (LANDR.save === null && !artPending()) { LANDR.save = 1; const g = newestSave(); if (g) landWantSave(g.meta, true); else landWantMenu(); }
}
/** (boot) What the pointer rests on for a moment, or the keys have come to, is likely to be played next, before it's pressed: its pictures are sent for. */
function landPointing() {
  let on = null, rest = 0; const at = (e) => { const q = e.target && e.target.closest ? e.target.closest('button, .sv-row') : null; if (q === on) return; on = q; LANDR.point = false; clearTimeout(rest); if (q && !UI.inGame) rest = setTimeout(() => { if (q === on && !UI.inGame) stage('land', performance.now(), () => landPoint(q)); }, 70); };
  document.addEventListener('pointerover', at, { passive: true }); document.addEventListener('focusin', at, { passive: true });
}
function landPoint(q) {
  LANDR.point = !!(/^m-(daily|weekly|new|customise|continue|missions)$/.test(q.id) || q.closest('.ms-item, .sv-row, .pcard')); if (!LANDR.point) return; // (while it rests there, landGuess has no say)
  const id = q.id, n = q.closest('.sv-row') && q.closest('.sv-row').querySelector('[data-n]');
  if (id === 'm-daily') landWantFor(dailySetup(dailyDate())); else if (id === 'm-weekly') landWantFor(weeklySetup(weekOf())); else if (id === 'm-new' || id === 'm-customise') landWantMenu();
  else if (id === 'm-continue') { const g = newestSave(); if (g) landWantSave(g.meta); } else if (id === 'm-missions') landWantMission(); else if (q.classList.contains('ms-item')) landWantMission(+q.dataset.k);
  else if (n && n.dataset.n) { const m = readSaveMeta(); landWantSave(+n.dataset.n ? m.slots[+n.dataset.n] : m.auto); }
  else if (UI.picker && q.classList.contains('pcard') && q.dataset.v !== 'rnd') { // (a map type or a biome, with the other of the two as it's set)
    const c = UI.picker.ctx, v = +q.dataset.v, k = UI.picker.kind === 'shape'; landWantFor({ shape: k ? v : c.shapeRnd ? null : c.shape, biome: k ? c.biomeRnd ? null : BIOME_ORDER[c.biome] : BIOME_ORDER[v] });
  }
}
/**
 * (landTick, in the menus) What the likeliest game's land is painted with is made ahead once its pictures are in, and how a ramp lies whichever region it's
 * in: a few ms at a time, and then ten times as long nothing, so the menu doesn't feel it. It is kept with the backdrop's own till the map is baked (landStart).
 */
function landIdle(t) {
  const I = LANDR.ahead, G = R.land, b = LANDR.likely; if (t < I.next || !G || G.of !== S || document.hidden || artPending()) return; const px = hdLevel(landZoom()) || 64;
  if (I.b !== b || I.px !== px) { if (I.b && LAND.pics && !G.looks.some((l) => l.b === I.b)) landPicsDrop(I.b); I.b = b; I.px = px; I.n = 0; }
  const own = b && LAND.look[b] && landFull(b), at = [G.b, G.L, G.reg], till = t + 3; I.next = t + 500;
  try {
    if (own) { G.b = b; G.L = LAND.look[b]; G.reg = biomeRegion(b); for (; I.n < 72 && performance.now() < till; I.n++) landAheadOne(I.n % 36, I.n < 36 ? px : 32); }
    if (!own || I.n > 71) for (; I.lie < 64 && performance.now() < till; I.lie++) landRampLie(I.lie & 3, I.lie >> 2 & 1 ? 2 : 1, I.lie >> 3 & 1 ? 2 : 1, I.lie >> 4, 64, 0);
  } finally { [G.b, G.L, G.reg] = at; }
  if ((own && I.n < 72) || I.lie < 64) I.next = performance.now() + 10 * (performance.now() - t);
}
/** The k-th of the pictures the look in hand is painted with whatever the map, at px a tile. */
function landAheadOne(k, px) {
  if (k === 0) landGround(px); else if (k === 1) landScaled('rock', 8 * px, 8 * px); else if (k < 6) landCliff(px, k - 2); else if (k < 9) landSlab(px, k - 6); else if (k === 9) landScaled('bits', px * 5, px * 2.5);
  else if (k < 35) { const n = k - 10, r = LAND.beds[Math.floor(n / 5)]; if (landBedOf(r)) landBed(r, n % 5, px); } else landStuff(64);
}

/* Ithaca I: ten looks, about two megabytes each. */

/** (worldLook) Its regions, from the nearest to the landing site: those the first view can't reach wait their turn. dist: how far each is from it, squared. */
function landNear(L, dist) {
  if (!window.NEWLAND) return;
  const r = landReach(), q = (typeof menuSceneFar === 'function' && menuSceneFar(L)) || L.order.filter((k) => dist.get(k) > r * r).map((k) => BIOME_ORDER[k]); LANDR.far = { of: S, q };
}
/** How far from the landing site the first view shows, with a little to spare, tiles. */
function landReach() { return Math.hypot(R.w, R.h) / 2 / landZoom() + 6; }
/** Is biome b one of those still waiting their turn? */
function landFar(b) { const F = LANDR.far; return !!F && F.of === S && !!S.region && F.q.includes(b); }
/** The next of them, the one under the camera first. */
function landFarNext() {
  const F = LANDR.far; if (!F) return; if (F.of !== S || !F.q.length) { LANDR.far = null; return; }
  const t = tIdx(clamp(Math.floor(R.cam.x), 0, S.W - 1), clamp(Math.floor(R.cam.y), 0, S.H - 1)), here = R.world && BIOME_ORDER[R.world.loc[t]], k = Math.max(0, F.q.indexOf(here)), b = F.q.splice(k, 1)[0];
  biomeRegion(b); landArt(b);
}

/* Regions behind the main menu (js/menuscenes.js). */

/** Are region b's pictures here, or sent for? */
function landRegionHere(b) { return b === 'desert' || !!_biomeArt[b] || !!_landArt[b]; }
/** Region b's pictures are let go, with all that was made of them; whatever wants them next sends for them again (from the browser's own store). Not the Desert's: its deposits and plants stand in for others'. */
function landRegionDrop(b) {
  if (b === 'desert' || !LAZY_BIOMES.includes(b)) return; const own = (k) => k.endsWith('-' + b) || k.startsWith(`plant-${b}-`);
  for (const k of ART_WAIT) if (own(k)) return; // (some are still on their way: they stay)
  for (const k of Object.getOwnPropertyNames(ART)) if (own(k)) {
    const a = Object.getOwnPropertyDescriptor(ART, k).value; if (a) { for (const V of [a.todv, a.graded]) for (const n in V || {}) if (V[n] !== a) todFree(V[n]); if (!a.small) todFree(a); } delete ART[k];
  }
  if (R.artSeen) R.artSeen = R.artSeen.filter((a) => !own(a.key || ''));
  for (const L of [_biomeKeys, LANDR.sent]) for (const k of [...L]) if (own(k)) L.delete(k); for (const k of [...LANDR.lost.keys()]) if (own(k)) LANDR.lost.delete(k);
  for (const L of [_tiArt, LAND_METAL.in]) for (const k in L) if (k === b || own(k) || k.includes(`-${b}-`)) delete L[k];
  delete _biomeArt[b]; delete _landArt[b]; delete LAND_DEP.in[b]; LANDR.sent.delete('old:' + b); LANDR.stood.delete(b); LANDR.fresh.delete(b); landPicsDrop(b);
  for (const k in R.texCache || {}) if (k.startsWith(b + ':')) { R.texCache[k].img.width = 0; delete R.texCache[k]; }
}

/* ------------------------------------------------------------------ the start */

/** The zoom a game opens with (enterGame). */
function landZoom() { return clamp(Math.min(R.w, R.h, 520) / 11, 26, 48); }
/** The biome picture `key` belongs to; '' for one of no biome's. */
function landWhose(key) { return spaceBakedKey(key) ? artBiome(biome()) : /-desert$/.test(key) ? 'desert' : (lazyBiomeOf(key) === 'titanium' ? key.split('-').pop() : lazyBiomeOf(key)) || (/^plant-desert-/.test(key) ? 'desert' : ''); }
/** Is what picture `key` shows part of this map (near: only of what the first view can show)? Roads, wreckage and the like may come after. */
function landOf(key, near) {
  if (/^(ground|water|rock|cliff)$/.test(key)) return false; // (the old look's)
  if (spaceBakedKey(key) || key === 'bundle:space') return /^(hull-)?grave-/.test(key) ? graveShape() : key === 'bundle:space' ? spaceMap() : landDecked();
  if (/^(road|asphalt|xl|bridge|skybridge|railbridge|rail|tunnel|scar|scrap|bones|stump|heal)-/.test(key)) return !near;
  const b = landWhose(key); if (!b || !LAND.look[b]) return b !== 'seafloor';
  if (near && landFar(b)) return false;
  return (R.world && R.world.of === S ? R.world.order.some((k) => BIOME_ORDER[k] === b) : landBiomes().includes(b)) || b === 'volcanic' && lavaAnywhere() || !!(R.t2Reg && R.t2Reg[b]);
}
/** How many of the map's pictures are still on their way (near: of those the first view can show). */
function landWaits(near) { let n = 0; for (const k of ART_WAIT) if (landOf(k, near)) n++; return n; }
/** Are any of biome b's? */
function landWaitsOn(b) { for (const k of ART_WAIT) if (landWhose(k) === b && landOf(k)) return true; return false; }
/** From enterGame: into the map in S. False: a map with the old ground, baked as ever. */
function landEnter() {
  landUncover(true); LANDR.back = null; landVeil(false); const floor = !landNew(); if (floor && !(window.NEWLAND && graveShape())) return false; landAskAgain();
  const L = getE(S.players[ME].lander), H = LANDR.hold = { of: S, floor, t0: performance.now(), baked: false, up: 0, on: false, done: 0, left: 0, came: performance.now() };
  R.cam.z = landZoom(); if (L) { R.cam.x = L.x + 0.5; R.cam.y = L.y - 1; } // (as enterGame sets it: what is nearest the view is painted first)
  let el = document.getElementById('land-cover');
  if (!el) { el = document.createElement('div'); el.id = 'land-cover'; el.innerHTML = '<p>Surveying the landing site…</p>'; document.body.appendChild(el); }
  el.className = ''; el.hidden = false;
  landMapWant(); // (its pictures are sent for; the map itself is baked once the cover has been drawn: landHold. Baked here, the menu stood still meanwhile)
  return true;
}
/** Everything the map in S needs is on its way: its regions and their pictures, those near the landing site first. */
function landMapWant() {
  applyBiome(); for (const g of R.world ? R.world.order.map((k) => R.world.reg[k]) : R.secondRegion ? [R.primaryRegion, R.secondRegion] : [R.primaryRegion]) if (!landFar(g.biome)) landArt(g.biome);
}
function landHoldBake(H) { H.baked = true; bakeMap(); }
/** Is the map out of sight, and not to be drawn (drawNeeded)? Once all is made, it is drawn under the cover before that goes. */
function landCovers() { return !!LANDR.hold && !LANDR.hold.done || !!LANDR.back; }
/** Does the start still hold the game (a game for one)? */
function landHolds() { return !!LANDR.hold; }
/** The cover away: it fades, or at once (`now`). */
function landUncover(now) {
  if (!LANDR.hold && !now) return; LANDR.hold = null; R.dirty = true;
  const el = document.getElementById('land-cover'); if (!el || el.hidden) return;
  if (now) { el.hidden = true; return; } el.className = 'off'; setTimeout(() => { if (!LANDR.hold) el.hidden = true; }, 400);
}
/** Has the start waited long enough for its pictures? LANDR.most ms at the longest (less on a big map, which takes longer to paint); LANDR.idle where none of them has come in that time, as on a slow line. */
function landSlow(H, t, left) {
  if (left !== H.left) { H.left = left; H.came = t; } const d = t - H.t0; if (UI.inGame && landDecked()) return d > (MP.on ? LANDR.decks / 2 : LANDR.decks) || d > LANDR.deckIdle && t - H.came > LANDR.deckIdle; return d > LANDR.most - S.W * S.H / 25 || d > LANDR.idle && t - H.came > LANDR.idle;
}
/** (landTick) The start, a frame at a time. */
function landHold(H, gap) {
  const t = performance.now(), d = t - H.t0; if (H.of !== S || !UI.inGame) { landUncover(true); return; }
  if (d > LANDR.say) { const el = document.getElementById('land-cover'); if (el && !el.className) el.className = 'say'; }
  if (H.done) { if (++H.done > 2) landUncover(); return; } // (drawn once, with all its sprites made)
  if (H.floor && !H.baked) { const left = landWaits(true); if (H.up++ && (!left || landSlow(H, t, left))) { landHoldBake(H); H.done = 1; } return; } // (The Graveyard)
  if (!H.baked) { if (H.up++ && (LANDR.small || d > LANDR.idle)) landHoldBake(H); return; }
  if (S.dirtyTiles.length) flushDirtyTiles(); // (a multiplayer game goes on meanwhile, and nothing is drawn that would see to them)
  const till = t + (MP.on ? LANDR.slice / 2 : clamp(gap, LANDR.slice, 2.5 * LANDR.slice));
  if (!H.on) { const left = landWaits(true); if (left && !landSlow(H, t, left)) { landLines(till); return; } H.on = true; }
  landFreshen(t);
  if (landFinish(till, H.t0 + LANDR.whole) || d > (MP.on ? LANDR.all / 2 : LANDR.all)) H.done = 1;
}
/** While the pictures come: the outlines of what is in view, then of what lies round it, till `till`. */
function landLines(till) {
  const G = R.land; if (!G || G.of !== S) return; const v = landInView(8);
  for (let b = v[1]; b <= v[3]; b++) for (let a = v[0]; a <= v[2]; a++) if (!landReady(a, b, till)) return;
  landNoise(); landGrain(); while (G.later.size && performance.now() < till) { let best = -1, far = 1e9; for (const id of G.later) if (!G.blocks.has(id)) { const e = landAway(id % 4096, id >> 12); if (e < far) { far = e; best = id; } } if (best < 0) return; landMaking(best); }
}
/**
 * The map made fit to be seen, till `till` (performance.now): what is in view, finished; then, while it isn't later than `quick`, the rest of the
 * whole-map picture, the nearest first. True when it may be shown.
 */
function landFinish(till, quick) {
  const G = R.land; if (!G || G.of !== S || typeof ugOn === 'function' && ugOn()) return true;
  while (G.jobs.length) { landStep(); if (performance.now() > till) return false; }
  if (!landView(till)) return false;
  G.fine = true; try { while (G.bare.size || G.later.size || G.dim.size) { const t = performance.now(); if (t > quick) break; if (t > till) return false; landStep(); } } finally { G.fine = false; }
  return true;
}
/** The pieces of n x n tiles in view: [a0, b0, a1, b1]. */
function landInView(n) { const p = viewToWorld(0, 0), q = viewToWorld(R.w, R.h); return [Math.max(0, Math.floor(p.x / n)), Math.max(0, Math.floor(p.y / n)), Math.min(Math.ceil(S.W / n) - 1, Math.floor(q.x / n)), Math.min(Math.ceil(S.H / n) - 1, Math.floor(q.y / n))]; }
/** What is in view, finished, till `till`; true when it all is: close up the sharp chunks (as drawMapPart makes and keeps them), further out the pieces of the whole-map picture. */
function landView(till) {
  const G = R.land, lv = hdLevel(R.cam.z); if (!G || typeof ugOn === 'function' && ugOn()) return true;
  const v = landInView(lv ? HD_CHUNK : LAND.piece), L = []; if (!R.hd) hdReset(); const hd = R.hd, late = () => performance.now() > till;
  for (let b = v[1]; b <= v[3]; b++) for (let a = v[0]; a <= v[2]; a++) if (lv ? !hd.chunks.has((lv * 4096 + b) * 4096 + a) : G.bare.has(b * 4096 + a)) L.push([a, b]);
  if (!L.length) return true; const x = (v[0] + v[2]) / 2, y = (v[1] + v[3]) / 2; L.sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y));
  if (lv) while (landAheadPics()) if (late()) return false; // (the pictures they're painted with, one after another)
  for (const [a, b] of L) {
    if (lv) { if (!landReady(a, b, till)) return false; const ch = hdBake(lv, a, b); ch.used = hd.frame; hd.chunks.set((lv * 4096 + b) * 4096 + a, ch); hd.px += (HD_CHUNK * lv) ** 2; }
    else { const id = b * 4096 + a; while (landWarm(id) || !landFine(id)) if (late()) return false; landPiece(id); }
    if (late()) return a === L[L.length - 1][0] && b === L[L.length - 1][1];
  }
  return true;
}

/* ------------------------------------------------------------------ behind the main menu */

/** The menu's backdrop out of sight (it fades back in: #game.veil in index.html), or in it again. */
function landVeil(on) { if (typeof menuSceneVeils === 'function' && menuSceneVeils()) return; const el = document.getElementById('game'); if (el) el.classList.toggle('veil', on); }
/** (landTick) The backdrop's map (startDemo) is painted, a little a frame, before it is shown at all: with its own pictures where they come in LANDR.most ms, else with the small ones. */
function landMenu(M, gap) {
  if (M.of !== S || UI.inGame) { LANDR.back = null; if (UI.inGame) landVeil(false); return; }
  const t = performance.now(), G = R.land, up = typeof document !== 'undefined' && document.getElementById('splash'), till = t + Math.max((up ? 4 : 1) * LANDR.menu, 0.4 * gap); if (!G) { LANDR.back = null; landVeil(false); return; } // (up: the loading screen is still there)
  if (!M.on) { const left = landWaits(true); if (left && !landSlow(M, t, left)) { landLines(till); return; } M.on = true; }
  landFreshen(t);
  if (landView(till)) { LANDR.back = null; R.dirty = true; landVeil(false); }
}

/* ------------------------------------------------------------------ pictures that come later */

/** Has the war marked this map's ground (S.ash, S.crater)? Until it has, burnt stumps and healing grass are nowhere on it: their pictures coming in change nothing. */
function landMarked() { return [S.ash, S.crater].some((A) => A && A.some((v) => v > 0)); }
/** Art the map is baked from has come in (main.js), or never will: true where this sees to it (else the map is baked again there and then, as ever). */
function landLate(key) {
  if (/^c(ane|rop)-nl/.test(key) && LAND_CANE.cache) LAND_CANE.cache.clear();
  if (!landNew()) return !!LANDR.hold && LANDR.hold.floor && !LANDR.hold.baked; if (!landOf(key) || /^(stump|heal)-/.test(key) && !landMarked()) return true;
  LANDR.came = performance.now(); if (!R.land || R.land.of !== S) return true;
  const b = landWhose(key), F = LANDR.fresh, id = b || (/^(?:road|asphalt|xl|bridge|skybridge|railbridge|rail|tunnel)-/.test(key) ? '-road' : /^(?:scar|scrap|bones|stump|heal)-/.test(key) ? '-scar' : /^c(ane|rop)-/.test(key) ? '-cane' : '-all'); if (!F.has(id)) F.set(id, LANDR.came); return true;
}
/** The map in S has just been baked, all of it (bakeMap): with all that is there now. While the start's cover is up, that's what it now waits for (a game got from the others: js/mpui.js). */
function landBaked() {
  landJobOff(); LANDR.fresh.clear(); const H = LANDR.hold; if (H && UI.inGame) { H.of = S; H.baked = true; }
  if (!UI.inGame && landNew()) { LANDR.back = { of: S, t0: performance.now(), on: false, left: 0, came: performance.now() }; landVeil(true); } else LANDR.back = null;
}
/** What has come in for the map in S since it was painted is painted in: a region's once none of its pictures is on its way (or after LANDR.gap, on a slow line). */
function landFreshen(t) {
  if (LANDR.job || !LANDR.fresh.size || !R.land || R.land.of !== S) return;
  for (const [b, since] of LANDR.fresh) {
    if (t - since > LANDR.gap ? t - LANDR.came < 200 : b[0] === '-' ? t - LANDR.came < 150 && landWaits() : landWaitsOn(b)) continue;
    LANDR.fresh.delete(b); landRenew(b); return;
  }
}
/** Is any of tiles i0..i1 x j0..j1 (i1, j1 not included) drawn with the pictures of look n? */
function landWears(n, i0, j0, i1, j1) {
  const G = R.land; if (!G.at) return n === 0; for (let j = Math.max(0, j0 - 1); j <= Math.min(G.H - 1, j1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(G.W - 1, i1); i++) { const t = j * G.W + i; if (G.at[t] === n || G.mx[t] && G.ot[t] === n) return true; } return false;
}
/**
 * Region b's pictures have come in: its colours and textures are read again, and what was made of the small ones is made again. What is out of sight
 * or still to be painted just waits its turn; the sharp chunks in view are made anew beside the ones shown (landRenewStep). Pictures of no region
 * ('-road' and so on): the tiles they show on.
 */
function landRenew(b) {
  const G = R.land; MM.dirty = true; R.offPat = null; RSP.land = null;
  if (b[0] === '-' || !G.looks.some((l) => l.b === b)) {
    const L = [], O = S.shift || S.tform; if (R.t2Reg) delete R.t2Reg[b]; if (LAND.pics) landPicsDrop(b);
    for (let t = 0; t < S.W * S.H; t++) if (b === '-road' ? S.road[t] || S.rail && S.rail[t] : b === '-scar' ? S.ash && S.ash[t] || S.crater && S.crater[t] : b === '-cane' ? S.res[t] === R_STALK || S.res[t] === R_CROP : b === '-all' ? S.res[t] || S.ford && S.ford[t] || S.tidal && S.tidal[t] || S.terrain[t] === T_CHASM || landOpen(t) === O_LAVA : O && (S.shift && S.shift[t] || S.tform && S.tform[t]) || landOpen(t) === O_LAVA) L.push(t);
    if (b === '-scar') for (const o of [...(S.scrap || []), ...(S.bones || [])]) if (inMap(o.x | 0, o.y | 0)) L.push(tIdx(o.x | 0, o.y | 0));
    if (L.length) landMany(L); return;
  }
  const n = G.looks.findIndex((l) => l.b === b), l = G.looks[n], g = biomeRegion(b); l.in = !landFar(b) && landArt(b); // (a far one: its water may have come for a lake of lava elsewhere)
  Object.assign(l.reg.tex, g.tex); Object.assign(l.reg.mm, g.mm); if (R.primaryRegion === l.reg) Object.assign(MM_COLORS, g.mm); R.terrVer = -1; // (in place: R.tex and the rest look at these)
  if (LAND.pics) landPicsDrop(b); if (G.warm) G.warm[n] = 0; G.ahead = null; glowApart(b); spKeelsNew();
  for (let q = 0; q * 8 < G.H; q++) for (let p = 0; p * 8 < G.W; p++) if (!G.bare.has(q * 4096 + p) && landWears(n, p * 8, q * 8, p * 8 + 8, q * 8 + 8)) G.later.add(q * 4096 + p);
  if (typeof duskSilReset === 'function') duskSilReset(); R.lavaRndVer = (R.lavaRndVer || 0) + 1;
  if (!R.hd) return; const hid = !!LANDR.back || LANDR.hold && !LANDR.hold.done, seen = !hid && hdLevel(R.cam.z) && !(typeof ugOn === 'function' && ugOn());
  LANDR.job = { of: S, n, t0: performance.now(), old: new Set(R.hd.chunks.values()), made: new Map() }; if (!seen) landRenewEnd();
}
/** The sharp chunks shown now that wear the job's look and aren't made anew yet, those nearest the middle of the view first. */
function landRenewLeft(J) {
  const lv = hdLevel(R.cam.z), v = landInView(HD_CHUNK), L = [], x = R.cam.x / HD_CHUNK - 0.5, y = R.cam.y / HD_CHUNK - 0.5; if (!lv) return L;
  for (let b = v[1]; b <= v[3]; b++) for (let a = v[0]; a <= v[2]; a++) { const key = (lv * 4096 + b) * 4096 + a; if (!J.made.has(key) && J.old.has(R.hd.chunks.get(key)) && landWears(J.n, a * 8, b * 8, a * 8 + 8, b * 8 + 8)) L.push([a, b, lv, key]); }
  return L.sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y));
}
/** (landTick) One more of them, or one of the pictures they're painted with; when all are there they take their places together (or as they come, once that has taken six seconds: the view never holds still). */
function landRenewStep(J) {
  if (J.of !== S || !R.land) { landJobOff(); return; } if (typeof ugOn === 'function' && ugOn()) { landRenewEnd(); return; }
  const L = landRenewLeft(J); if (!L.length) { landRenewEnd(); return; }
  if (landAheadPics()) return; const [a, b, lv, key] = L[0]; J.made.set(key, hdBake(lv, a, b)); if (L.length < 2) landRenewEnd(); else if (performance.now() - J.t0 > 6000) landRenewPut(J);
}
/** What the job has made takes its place; what is no longer kept (the view went elsewhere) goes. */
function landRenewPut(J) {
  const hd = R.hd; R.dirty = true; for (const [key, now] of J.made) { const was = hd.chunks.get(key); if (!was) { now.c.width = 0; continue; } now.used = was.used; hd.chunks.set(key, now); J.old.delete(was); was.c.width = 0; } J.made.clear();
}
/** All in view is there: it changes, and the old chunks out of view that wear the look go, to be made when they're seen. */
function landRenewEnd() {
  const J = LANDR.job, hd = R.hd; LANDR.job = null; landRenewPut(J);
  for (const [key, ch] of [...hd.chunks]) if (J.old.has(ch) && ch.j0 < R.land.H && landWears(J.n, ch.i0, ch.j0, ch.i0 + HD_CHUNK, ch.j0 + HD_CHUNK)) { hd.chunks.delete(key); hd.px -= ch.c.width * ch.c.height; ch.c.width = 0; }
}
/** The job given up. */
function landJobOff() { const J = LANDR.job; LANDR.job = null; if (J) for (const ch of J.made.values()) ch.c.width = 0; }
/** The canvases of the land G let go, once no map is painted from it any more (shared: its blocks are in use by another). */
function landLetGo(G, shared) {
  const drop = (v) => { if (v && v.getContext) v.width = 0; }; for (const k in G) drop(G[k]); for (const k in G.lakes) drop(G.lakes[k]); for (const F of [G.rime, G.rimeWas]) if (F) drop(F.c); // (js/land-water.js)
  for (const O of G.over.values()) for (const p of O) landFree(p.B); if (!shared) for (const B of G.blocks.values()) landFree(B);
}

/** The graphics chip was reset (gpuReset): what was drawn for the land and kept is empty now. All of it goes, the map's own land too: the map is baked again with new. */
function landForget() {
  landJobOff(); if (R.land) landLetGo(R.land); R.land = R.spate = null;
  if (LAND.pics) for (const b of [...LAND.pics.keys()]) landPicsDrop(b);
  LAND.sheets = LAND.patch = LAND.dust = LAND.glowPat = LAND.glowC = LAND.skins = null; LANDR.blank = LANDR.grit = null;
  if (typeof LAND_CANE === 'object') LAND_CANE.cache.clear(); if (typeof LAND_SEEP === 'object') LAND_SEEP.glint = null; if (typeof SEEP === 'object') for (const sp of SEEP.list || []) sp.la = null;
}

/** Each frame, before anything is drawn (main.js). */
function landTick() {
  if (!window.NEWLAND) return; const t = performance.now(), gap = Math.min(400, t - (LANDR.tick || t)); LANDR.tick = t; if (R.spate && R.spate.late) R.dirty = true; // (pictures of the flood still to make: lakeSpate)
  if (!UI.inGame && t - LANDR.asked > 300 && !(LANDR.point && !(typeof LAUNCH === 'object' && LAUNCH.on))) { LANDR.asked = t; try { landGuess(); } catch (e) { if (typeof frameError === 'function') frameError(e); } }
  if (LANDR.hold) { landHold(LANDR.hold, gap); return; }
  if (typeof menuSceneBakes === 'function' && menuSceneBakes()) return; // (the next scene behind the menu is being laid out: js/menuscenes.js)
  if (LANDR.far && !landWaits() && !(typeof menuSceneOn === 'function' && menuSceneOn())) landFarNext(); // (a scene shows only some of Ithaca I)
  if (LANDR.back) { landMenu(LANDR.back, gap); return; }
  if (!UI.inGame) landIdle(t);
  if (LANDR.job) landRenewStep(LANDR.job); else landFreshen(t);
}

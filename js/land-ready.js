'use strict';
/*
 * The natural ground's pictures (js/land-look.js, js/land-water.js, js/landres.js, js/landmetal.js), there before a map is seen. Looks
 * only: nothing here touches the game's rules, and with the look off (js/land-on.js) nothing here does anything.
 *
 * - Sent for early (landWant): as soon as the menus show which biome is to be played, ahead of all other art waiting to be fetched
 *   (landSoon). On Ithaca I the regions in the first view are sent for first, the others once those are in (landFar).
 * - The start (landEnter, from enterGame): while the pictures are on their way a cover lies over the map, under the interface and the
 *   briefing card; then what is in view is painted, finished, and the rest of the map at least drafted (landFinish), and the cover fades.
 *   A game for one stands still meanwhile; a multiplayer game does not (its clock is everyone's). After LANDR.most ms it begins with
 *   what is there.
 * - What comes later is changed over in one go (landLate, landChange*): the whole map is painted anew beside the one on the screen, a
 *   few ms a frame, with the sharp chunks of the view, and then takes its place. The painter is the same one (landStep, js/land-look.js),
 *   put to work on a second set of canvases (LAND_OWN); what changes on the map meanwhile is painted on both.
 * - A picture that never comes (landLost) has a stand-in (landGot): the old ground, rock and water; another look's cliffs; no pebbles.
 * - The old pictures that these replace (landSpare) are fetched only where they are wanted (landOld): a map that keeps the old ground
 *   (The Graveyard, The Gray Sound), or a new picture that was lost.
 *
 * A NEW KIND OF LAND PICTURE takes three steps, and all of the above holds for it too:
 *   1. The file is art/biomes/<biome>/land-<name>.webp. (The one-file game: tools/build-single.js puts every land-*.webp in the biome's bundle.)
 *   2. One line where it's drawn: landMore('<kind>', '<name>', ['jungle', ...]) (js/land-look.js); no list: every biome. Its key is <kind>-nl-<biome>.
 *      It is then sent for with the biome's ground, a start waits for it, and if it comes late the map changes over to it by itself.
 *   3. Draw it from ART['<kind>-nl-' + biome], and the old picture wherever that is missing: it may be late, or never come. (What is made of
 *      it at some size is kept by landPic, js/land-look.js, and must only be asked for once the picture is there.)
 */
const LANDR = {
  most: 3400,  // how long a start waits for its pictures, ms
  all: 4600,   // and how long it may take in all, with the painting
  more: 2400,  // (what is in view gets this much longer, on a machine too slow for it, rather than be finished before the player's eyes)
  whole: 1000, // what is out of view is finished under the cover too, not only drafted, as long as the start hasn't taken this long
  say: 500,    // the cover's words come up after this long
  slice: 120,  // ms of painting a frame under the cover (half of it in a multiplayer game, which goes on meanwhile)
  late: 5, still: 16, // ms of a change-over a frame, while the game is played (where frames are slow a quarter of the frame, twice this at most) and while it stands still
  gap: 15000,  // on a slow line: a change-over with what has come, no more often than this (Ithaca I: than twice this; its ten looks come one after another)
  hold: null,  // the start under way: { of: S, t0, near: its biomes, baked, done }
  change: null, // the change-over under way (landChangeStart)
  in: null,    // (that change-over, while its painting stands in the place of the one on the screen: landWith)
  due: 0, last: 0, came: 0, // pictures of this map have come since it was painted (when the first did); when it was painted; when the last one came
  far: null,   // { of: S, q: the biomes of Ithaca I not sent for yet }
  sent: new Set(), lost: new Set(), asked: 0, save: null,
};

/* ------------------------------------------------------------------ which map, which pictures */

/** Does the map in S wear the natural ground (once its pictures are in: landStart)? */
function landNew() {
  if (typeof window === 'undefined' || !window.NEWLAND || typeof S === 'undefined' || !S || !S.settings || S.ocean || S.geode || graveShape()) return false; // (S.geode: a floor of its own, js/geode-ui.js)
  return !!S.region || landBiomes().every((b) => LAND.look[b]);
}
/** The biomes of the map in S (not Ithaca I's: worldLook's order). */
function landBiomes() {
  const L = [artBiome(biome())]; if (S.caves) L.push('hollow'); else if (S.settings.biome2) L.push(artBiome(S.settings.biome2)); return L;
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
function landSoon(key) { return /-nl(-|$)/.test(key) || /^(boulder|ore|crystal)-[123]|^(uranium|titanium)-\d-\d/.test(key) || /^(plant|fertile)-[a-z]+/.test(key); }
/** Picture `key` of the natural land: is it in, or, if it never came, is there something to stand in for it (landImg, landWater, landIce, lakeLava)? */
function landGot(key) {
  if (ART[key]) return true;
  if (!LANDR.lost.has(key)) return false;
  return /^cliff-nl-/.test(key) ? Object.keys(LAND.look).some((b) => ART['cliff-nl-' + b]) : /^(ground|rock)-nl-/.test(key) ? !!(ART.ground && ART.rock) : true;
}
/** (loadArtKey) Picture `key` could not be fetched, twice. */
function landLost(key) {
  if (!window.NEWLAND || !landSoon(key)) return;
  LANDR.lost.add(key);
  const m = /^(ground|rock|cliff|water)-nl-([a-z]+)$/.exec(key), d = m ? null : /^(boulder|ore|crystal|(?:uranium|titanium)-\d)-\d-([a-z]+)$/.exec(key);
  if (m && LAND.look[m[2]] || d && LAND.look[d[2]]) landOld((m || d)[2]); // (the old one stands in: it was not sent for)
  if (m && m[1] === 'cliff') { const o = m[2] === 'desert' ? 'jungle' : 'desert'; landFetch('cliff-nl-' + o, `biomes/${o}/land-cliff.webp`); }
  landLate(key);
}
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
  b = artBiome(b); if (!b || !window.NEWLAND || !LAND.look[b]) return;
  landArt(b); ensureLandArt(b); ensureBiomeArt(b);
  if (nuke) loadLandMetal('uranium', b, 3); if (titan) loadLandMetal('titanium', b, 4);
}
/** The same for a game's options: { shape, biome, biome2, nuke, advanced } (a biome or a map type that isn't settled yet: null). */
function landWantFor(o) {
  const P = o.shape == null ? {} : SHAPE_PRESETS[o.shape] || {}; if (P.world || P.ocean || P.graveyard) return;
  const own = o.shape == null ? '' : mapLook(o.shape), b = own || (o.biome && !biomeAllowed(o.biome, o.shape || 0) ? BIOME_ORDER[0] : o.biome); if (!b || !BIOMES[b]) return; // (as resolveRandom)
  landWant(b, o.nuke, o.advanced); if (P.caves) landWant('hollow', o.nuke, o.advanced); else if (!own && o.biome2 && BIOMES[o.biome2]) landWant(o.biome2, o.nuke, o.advanced);
}
/** A few times a second in the menus: which game is most likely started next, by what is open on the screen. */
function landGuess() {
  const open = (id) => { const e = document.getElementById(id); return !!e && !e.hidden; };
  if (typeof LAUNCH === 'object' && LAUNCH.on && LAUNCH.m && LAUNCH.m.settings) { const s = LAUNCH.m.settings; landWantFor({ shape: s.shape, biome: s.biome, biome2: s.biome2, nuke: s.nuke, advanced: s.advanced === true }); return; } // (the countdown of a multiplayer game)
  if (typeof CG === 'object' && CG.on && CG.run && Array.isArray(CG.run.battles)) { const b = CG.run.battles.find((x) => !x.result); if (b) { const o = contBattleOptions(CG.run, b); landWantFor(o); } return; }
  if (open('screen-mp') && typeof NET === 'object' && NET.settings) { const s = NET.settings; landWantFor({ shape: s.shape, biome: s.biome, biome2: s.biome2, nuke: s.nuke, advanced: s.advanced === true }); return; }
  if (open('screen-missions')) { const c = loadCampaign(), k = UI.msSel != null ? UI.msSel : MISSIONS.findIndex((m) => !(c.done[m.id] || []).some(Boolean)); if (MISSIONS[k]) landWantFor(missionOptions(k, UI.msDiff ?? MISSION_DIFF_DEFAULT)); return; }
  if (open('screen-watch') && WATCH.setup) { const w = WATCH.setup; landWantFor({ shape: w.shapeRnd ? null : w.shape, biome: w.biomeRnd ? null : BIOME_ORDER[w.biome], biome2: chosenSecondBiome(w, w.size), nuke: w.nuke !== 0 }); return; }
  if (open('screen-welcome')) { landWantFor(missionOptions(0, UI.msDiff ?? MISSION_DIFF_DEFAULT)); return; } // (a first game: most take the tutorial)
  if (!open('screen-menu')) return;
  const m = UI.menu, own = () => landWantFor({ shape: m.shapeRnd ? null : m.shape || 0, biome: m.biomeRnd ? null : BIOME_ORDER[m.biome || 0], biome2: chosenSecondBiome(m, menuSize()), nuke: !!m.nuke, advanced: menuTitan() });
  if (UI.menuView === 'setup') { own(); return; }
  // (the main menu: the game Continue goes on with, or New game's when there is none, once everything else is in)
  if (LANDR.save === null && !artPending()) { LANDR.save = 1; const g = hasSave() ? readSaveMeta().auto : null; if (!g) own(); else if (g.biome && !/Ithaca I$/.test(g.map)) landWant(g.biome); }
}

/* Ithaca I: ten looks, about two megabytes each. */

/** (worldLook) Its regions, from the nearest to the landing site: those the first view can't reach wait their turn. dist: how far each is from it, squared. */
function landNear(L, dist) {
  if (!window.NEWLAND) return;
  const z = landZoom(), r = Math.hypot(R.w, R.h) / 2 / z + 6, q = L.order.filter((k) => dist.get(k) > r * r).map((k) => BIOME_ORDER[k]); LANDR.far = { of: S, q };
}
/** Is biome b one of those still waiting their turn? */
function landFar(b) { const F = LANDR.far; return !!F && F.of === S && !!S.region && F.q.includes(b); }
/** The next of them, the one under the camera first. */
function landFarNext() {
  const F = LANDR.far; if (!F) return; if (F.of !== S || !F.q.length) { LANDR.far = null; return; }
  const t = tIdx(clamp(Math.floor(R.cam.x), 0, S.W - 1), clamp(Math.floor(R.cam.y), 0, S.H - 1)), here = R.world && BIOME_ORDER[R.world.loc[t]], k = Math.max(0, F.q.indexOf(here)), b = F.q.splice(k, 1)[0];
  biomeRegion(b); landArt(b);
}

/* ------------------------------------------------------------------ the start */

/** The zoom a game opens with (enterGame). */
function landZoom() { return clamp(Math.min(R.w, R.h, 520) / 11, 26, 48); }
/** Is what picture `key` shows part of this map (near: only of what the first view can show)? Roads, wreckage and the like may come after. */
function landOf(key, near) {
  if (/^(road|asphalt|xl|bridge|skybridge|railbridge|rail|tunnel|scar|scrap|bones|stump|heal)-/.test(key)) return !near;
  const b = /-desert$/.test(key) ? 'desert' : lazyBiomeOf(key) === 'titanium' ? key.split('-').pop() : lazyBiomeOf(key); if (!b || !LAND.look[b]) return b !== 'seafloor';
  if (near && landFar(b)) return false;
  return (R.world && R.world.of === S ? R.world.order.some((k) => BIOME_ORDER[k] === b) : landBiomes().includes(b)) || b === 'volcanic' && lavaAnywhere() || !!(R.t2Reg && R.t2Reg[b]);
}
/** Are the pictures of the ground itself in, for every region near the landing site (landStart will have it)? */
function landNearIn() { return (R.world && R.world.of === S ? R.world.order.map((k) => R.world.reg[k].biome) : landBiomes()).every((b) => landFar(b) || landArt(b)); }
function landWaits(near) { for (const k of ART_WAIT) if (landOf(k, near)) return true; return false; }
/** From enterGame: into the map in S. False: a map with the old ground, baked as ever. */
function landEnter() {
  landUncover(true); if (!landNew()) return false;
  const L = getE(S.players[ME].lander), H = LANDR.hold = { of: S, t0: performance.now(), baked: false, done: 0 };
  R.cam.z = landZoom(); if (L) { R.cam.x = L.x + 0.5; R.cam.y = L.y - 1; } // (as enterGame sets it: what is nearest the view is painted first)
  let el = document.getElementById('land-cover');
  if (!el) { el = document.createElement('div'); el.id = 'land-cover'; el.innerHTML = '<p>Surveying the landing site…</p>'; document.body.appendChild(el); }
  el.className = ''; el.hidden = false;
  landMapWant(); if (!landWaits(true)) landHoldBake(H); else { if (R.land) landLetGo(R.land); R.land = null; hdReset(); } // (all there: painted now, and shown once the view's sharp chunks are made)
  return true;
}
/** Everything the map in S needs is on its way: its regions and their pictures, those near the landing site first. */
function landMapWant() {
  applyBiome(); for (const g of R.world ? R.world.order.map((k) => R.world.reg[k]) : R.secondRegion ? [R.primaryRegion, R.secondRegion] : [R.primaryRegion]) if (!landFar(g.biome)) landArt(g.biome);
}
function landHoldBake(H) { H.baked = true; bakeMap(); }
/** Is the map out of sight, and not to be drawn (drawNeeded)? Once all is made, it is drawn under the cover before that goes. */
function landCovers() { return !!LANDR.hold && !LANDR.hold.done; }
/** Does the start still hold the game (a game for one)? */
function landHolds() { return !!LANDR.hold; }
/** The cover away: it fades, or at once (`now`). */
function landUncover(now) {
  if (!LANDR.hold && !now) return; LANDR.hold = null; R.dirty = true;
  const el = document.getElementById('land-cover'); if (!el || el.hidden) return;
  if (now) { el.hidden = true; return; } el.className = 'off'; setTimeout(() => { if (!LANDR.hold) el.hidden = true; }, 400);
}
/** (landTick) The start, a frame at a time. */
function landHold(H) {
  const t = performance.now(), d = t - H.t0; if (H.of !== S || !UI.inGame) { landUncover(true); return; }
  if (d > LANDR.say) { const el = document.getElementById('land-cover'); if (el && !el.className) el.className = 'say'; }
  if (H.done) { if (++H.done > 2) landUncover(); return; } // (drawn once, with all its sprites made)
  if (!H.baked) { if (d > LANDR.most - S.W * S.H / 25 || !landWaits(true)) landHoldBake(H); return; } // (a big map takes longer to bake: Ithaca I begins 0.8 s sooner)
  if (S.dirtyTiles.length) flushDirtyTiles(); // (a multiplayer game goes on meanwhile, and nothing is drawn that would see to them)
  if (landFinish(t + (MP.on ? LANDR.slice / 2 : LANDR.slice), H.t0 + LANDR.whole) || d > LANDR.all && (d > LANDR.all + LANDR.more || landView(0))) H.done = 1;
}
/**
 * The map made fit to be seen, till `till` (performance.now): first what is in view, finished; then the rest of the whole-map picture, so that
 * whoever zooms out at once has all of it: finished too while it isn't later than `quick`, else drafted. True when nothing is left.
 */
function landFinish(till, quick) {
  const G = R.land; if (!G || G.of !== S || typeof ugOn === 'function' && ugOn()) return true;
  const go = (more) => { while (more()) { landStep(); if (performance.now() > till) return false; } return true; };
  if (!go(() => G.jobs.length) || !landView(till)) return false;
  const all = go(() => { G.fine = performance.now() < quick; return G.bare.size || G.fine && (G.later.size || G.dim.size); }); G.fine = false; return all;
}
/** The pieces of n x n tiles in view: [a0, b0, a1, b1]. */
function landInView(n) { const p = viewToWorld(0, 0), q = viewToWorld(R.w, R.h); return [Math.max(0, Math.floor(p.x / n)), Math.max(0, Math.floor(p.y / n)), Math.min(Math.ceil(S.W / n) - 1, Math.floor(q.x / n)), Math.min(Math.ceil(S.H / n) - 1, Math.floor(q.y / n))]; }
/** What is in view, finished, till `till`; true when it all is: close up the sharp chunks (as drawMapPart makes and keeps them), further out the pieces of the whole-map picture. */
function landView(till) {
  const G = R.land, lv = hdLevel(R.cam.z); if (!G || typeof ugOn === 'function' && ugOn()) return true;
  const v = landInView(lv ? HD_CHUNK : LAND.piece), L = []; if (!R.hd) hdReset(); const hd = R.hd, late = () => performance.now() > till;
  for (let b = v[1]; b <= v[3]; b++) for (let a = v[0]; a <= v[2]; a++) if (lv ? !hd.chunks.has((lv * 4096 + b) * 4096 + a) : G.bare.has(b * 4096 + a)) L.push([a, b]);
  if (!L.length) return true; const x = (v[0] + v[2]) / 2, y = (v[1] + v[3]) / 2; L.sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y));
  if (lv) while (landAheadMade()) if (late()) return false; // (the pictures they're painted with, one after another)
  for (const [a, b] of L) {
    if (lv) { if (!landReady(a, b, till)) return false; const ch = hdBake(lv, a, b); ch.used = hd.frame; hd.chunks.set((lv * 4096 + b) * 4096 + a, ch); hd.px += (HD_CHUNK * lv) ** 2; }
    else { const id = b * 4096 + a; while (landWarm(id) || !landFine(id)) if (late()) return false; landPiece(id); }
    if (late()) return a === L[L.length - 1][0] && b === L[L.length - 1][1];
  }
  return true;
}
/** One step of landAheadPics; true if it made something. */
function landAheadMade() { const n = () => { let k = 0; if (LAND.pics) for (const M of LAND.pics.values()) k += M.size; return k; }, was = n(); landAheadPics(); return n() > was; }

/* ------------------------------------------------------------------ changed over later */

/** Has the war marked this map's ground (S.ash, S.crater)? Until it has, burnt stumps and healing grass are nowhere on it: their pictures coming in change nothing. */
function landMarked() { return [S.ash, S.crater].some((A) => A && A.some((v) => v > 0)); }
/** Art the map is baked from has come in (main.js), or never will: true where this sees to it (else the map is baked again there and then, as ever). */
function landLate(key) {
  if (!landNew()) return false; if (key && (!landOf(key) || /^(stump|heal)-/.test(key) && !landMarked())) return true;
  if (key && ART[key] && landTexture(artBiome(key.split('-').pop()), key.split('-')[0]) === ART[key]) avgColor(ART[key]); // (its colour on the overview: worked out now, not all of them at once when the map changes over: biomeRegion)
  LANDR.came = performance.now(); if (!LANDR.hold || LANDR.hold.baked) LANDR.due = LANDR.due || LANDR.came; return true;
}
/** The map in S has just been baked, all of it (bakeMap): while the start's cover is up, that's what it now waits for (a game got from the others: js/mpui.js). */
function landBaked() { if (LANDR.change) landQuit(LANDR.change); LANDR.due = 0; LANDR.last = performance.now(); const H = LANDR.hold; if (H && UI.inGame) { H.of = S; H.baked = true; } }
/** What of R (render.js) and of LAND belongs to one painting of the map. (All else either belongs to the map, or is used up at once: LAND.F, LAND.kit; the pictures it's painted with serve both.) */
const LAND_OWN = ['map', 'mapCtx', 'mapPx', 'hd', 'land', 'lavaRnd', 'lavaRndBaked', 'shoreRnd', 'shoreAt', 'glowMap', 'roadPc'], LAND_OWN2 = ['making', 'making2'];
/** Painting C and the one on the screen change places. */
function landSwap(C) { for (const k of LAND_OWN) { const v = R[k]; R[k] = C.r[k]; C.r[k] = v; } for (const k of LAND_OWN2) { const v = LAND[k]; LAND[k] = C.l[k]; C.l[k] = v; } }
/** Do fn with painting C in the place of the one on the screen. */
function landWith(C, fn) { landSwap(C); LANDR.in = C; try { return fn(); } finally { LANDR.in = null; landSwap(C); } }
/** A change-over begins: the same land, with the pictures there are now. Its outlines are taken over; the painting on the screen does no more than what is asked of it (old: landStep). */
function landChangeStart() {
  if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) { bakeMap(); return; } // (a phone has no room for two whole maps)
  if (S.dirtyTiles.length) flushDirtyTiles(); // (so that both begin with the land as it is)
  applyBiome(); const old = R.land, C = { of: S, r: { land: old, roadPc: new Map() }, l: {}, seen: new Set(), shared: false, full: 0 }, px = R.mapPx, big = R.map;
  landWith(C, () => {
    R.map = document.createElement('canvas'); R.mapPx = px; R.map.width = big.width; R.map.height = big.height; const g = R.mapCtx = R.map.getContext('2d'), k = px / TP; g.setTransform(k, 0, 0, k, 0, 0); g.hdScale = k;
    R.lavaRnd = lavaAnywhere() ? new Uint8Array(S.W * S.H) : null; R.lavaRndBaked = true; R.shoreRnd = new Uint8Array(S.W * S.H); R.shoreAt = null;
    hdReset(); landStart(); const G = R.land; if (!G) return;
    C.shared = !!old && G.blocks === old.blocks; landWhole(0); G.fine = true; bakeGlow(true);
  });
  LANDR.due = 0; LANDR.last = performance.now(); if (!C.r.land) { landQuit(C); bakeMap(); return; } // (no natural ground to be had: the old one)
  LANDR.change = C; if (old) old.old = true;
}
/**
 * (landTick) A little more of it, till `till`: the whole map first; then what changed on the map meanwhile (landSeen), here as there; then what is
 * in view. Five seconds after the whole map was painted it takes its place all the same, however much still changes, and the rest follows as ever.
 */
function landChangeStep(C, till) {
  if (C.of !== S) { landQuit(C); return; }
  const all = landWith(C, () => {
    const late = () => !!C.full && performance.now() - C.full > 5000;
    while (landStep()) if (performance.now() > till) return late();
    C.full = C.full || performance.now(); if (C.seen.size) { landAgain(C); return late(); }
    return landView(till) || late();
  });
  if (all) landChangeEnd(C);
}
/**
 * What changed on the map since painting C began, or since the last time: painted again on the one in hand. A block may have been worked out with
 * the land half changed, so those whose shape is another are painted whole once more when they're done anew (later), not round the changed tile alone.
 */
function landAgain(C) {
  const G = R.land, L = [...C.seen].filter((t) => t < S.W * S.H), done = landChanged(L); C.seen.clear(); landMany(L.filter((t) => !done.has(t)));
  for (const id of G.redo) G.later.add(id);
}
/** It takes the place of the one on the screen. */
function landChangeEnd(C) {
  LANDR.change = null; landSwap(C); R.land.fine = false; landFreeMap(C.r, C.shared); R.lavaRndVer = (R.lavaRndVer || 0) + 1; R.ugS = R.ugBase = null; RSP.land = null; R.offPat = null; MM.dirty = true; R.dirty = true;
  if (typeof duskSilReset === 'function') duskSilReset();
  if (C.seen.size) landAgain(C); landPicsNear();
}
/** The canvases of a painting let go (shared: the blocks of its land are in use by another). */
function landFreeMap(o, shared) {
  if (o.map) o.map.width = 0; if (o.hd) for (const ch of o.hd.chunks.values()) ch.c.width = 0;
  if (o.glowMap) for (const c of [o.glowMap.c, o.glowMap.g]) if (c) c.width = 0;
  if (o.land) landLetGo(o.land, shared);
}
/** The same for the land G alone, once no map is painted from it any more. */
function landLetGo(G, shared) {
  const drop = (v) => { if (v && v.getContext) v.width = 0; }; for (const k in G) drop(G[k]); for (const k in G.lakes) drop(G.lakes[k]); if (G.rime) drop(G.rime.c); // (js/land-water.js)
  for (const O of G.over.values()) for (const p of O) landFree(p.B); if (!shared) for (const B of G.blocks.values()) landFree(B);
}
/** The change-over given up. */
function landQuit(C) { LANDR.change = null; if (R.land) R.land.old = false; landFreeMap(C.r, C.shared); }
/** (flushTiles, repaintTile, redrawRegion; landMany, landTurnAll) Tile t is painted again: on the other painting too, if there is one. */
function landSeen(t) { if (LANDR.change && !LANDR.in) LANDR.change.seen.add(t); }

/** Each frame, before anything is drawn (main.js). */
function landTick() {
  if (!window.NEWLAND) return; const t = performance.now(), gap = Math.min(200, t - (LANDR.tick || t)); LANDR.tick = t; if (R.spate && R.spate.late) R.dirty = true; // (pictures of the flood still to make: lakeSpate)
  if (!UI.inGame && t - LANDR.asked > 300) { LANDR.asked = t; try { landGuess(); } catch (e) { if (typeof frameError === 'function') frameError(e); } }
  if (LANDR.hold) { landHold(LANDR.hold); return; }
  if (LANDR.change) { if (LANDR.far && !landWaits()) landFarNext(); const ms = UI.inGame && !UI.paused ? LANDR.late : LANDR.still; landChangeStep(LANDR.change, t + clamp(gap / 4, ms, 2 * ms)); return; }
  const due = LANDR.due && S && R.map && landNew();
  if (due && !R.land && !landWaits(true) && landNearIn()) { landChangeStart(); return; } // (begun with the old ground: its own, as soon as what the first view shows is in)
  if (LANDR.far && !landWaits()) landFarNext();
  if (!due) return;
  if (LANDR.far || landWaits() ? t - LANDR.last > (S.region ? 2 : 1) * LANDR.gap && t - LANDR.came < 60000 : t - LANDR.came > 100) landChangeStart();
}

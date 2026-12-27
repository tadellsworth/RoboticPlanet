'use strict';
/*
 * Terrafall: the scenes behind the main menu (Menu background: Classic). Looks only.
 *
 * A scene is a real colony that has been played for a good while, packed as a small save (art/menu/<id>.gz, 20 to 50 KB), with a slow camera path chosen
 * by eye. The game in it plays on. Each stays MSCENE.stay seconds; then the picture fades out and the next one in, and none comes twice until all have
 * been seen (mscPick; kept on this device). The next one is fetched, unpacked, laid out and painted while the last one's picture still stands; if it
 * isn't ready, the old one simply stays.
 *
 * TO ADD A SCENE (or change one)
 *   1. A line in MENU_SCENES below: { id, name, make, path } and, if you like, time and weather.
 *        id       the name of its file, art/menu/<id>.gz: small letters, digits, dashes
 *        name     for us; no player sees it
 *        make     what newGame is given, with the map type by its name (SHAPE_PRESETS) and the biome by its key, and `minutes`: how long it is played.
 *                 mode 'colony' has no rival: a large, peaceful colony (20 to 40 minutes). A battle has a winner sooner or later: 8 to 15 minutes.
 *                 Two more words are the tool's own: `far: true` lands the colony at the top of the map (the menu leaves the upper part of the screen free),
 *                 and `landmark: ['spire', 36, 9]` puts that landmark (LANDMARKS, js/landmarks.js) as near that tile as it finds room
 *        time     dawn, morning, day (as when it's left out), afternoon, golden, dusk, night or blue: MSCENE.times. The light moves on from there while it shows
 *        weather  0 to 1: how heavy its region's own weather is (rain, snow, sand, ash...); left out, clear
 *        path     two to four points [x, y, zoom]: a tile, and how many pixels a tile is wide on a 1366 x 768 screen (24 to 60 look good). The point is
 *                 shown in the part of the screen the menu leaves free. Other screens show about as much of the map (mscZoom), and never past its edge
 *   2. node tools/menu-scenes.js <id>                     plays it and writes its file (a few minutes); prints where its colonies are
 *   3. node tools/menu-scenes-shots.js <server> <folder> <id>   pictures of it behind the real menu, along its path
 *   4. node tools/menu-scenes-test.js                     every file opens, plays on without a winner, and its path stays on the map
 * Made again after a change to the rules or the maps: node tools/menu-scenes.js all. An old file goes on opening, as any save does; one that can't be
 * opened gives way to a new game that the computer plays from the start (demoPlay, js/main.js), as the menu had until Dec 2026.
 *
 * What it leaves alone: everything of the player's. A scene is a game between computers (S.players[0].ai), so it is never saved, counted or recorded, and
 * makes no sound (AUDIO.suppress). menuSceneOff (enterGame) stops it at any moment, whatever it was doing, and puts the light, the weather and the marks
 * back; and if another game has come into S by itself, it lets go of it at the next frame.
 *
 * What it costs: the first scene of a first visit is the Rust by day (mscEasy), so it needs hardly more pictures than the game behind the menu always
 * did. Later ones send for what their own map shows, one picture at a time, once nothing else is on its way (artQuiet, js/render.js); never with the
 * browser's data saver on, on a slow line, on Graphics: Saver, or while the menu is covered. The pictures of a region that left the screen are let go
 * (landRegionDrop), unless it's the one most likely to be played next. With reduced motion there is one still view, cut in, for as long as the menu is open.
 */
const MENU_SCENES = [
  { id: 'rust', name: 'The Rust: the Pathfinder\'s hull beside a colony between two lakes', make: { biome: 'desert', shape: 'Standard', size: 2, rough: 3, seed: 52, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['hull', 15, 9], minutes: 26 }, path: [[20, 8, 38], [24, 9, 40], [27, 14, 38]] },
  { id: 'stone-forest', name: 'The Rust: a colony above the Stone Forest', make: { biome: 'desert', shape: 'Standard', rough: 4, size: 2, seed: 19, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['stone', 24, 16], minutes: 26 }, path: [[26, 8, 42], [25, 13, 38], [24, 16, 38]] },
  { id: 'long-grass', name: 'The Long Grass: the Ring Shard Spire, herds and lakes', make: { biome: 'savanna', shape: 'Lakes', size: 2, seed: 171, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['spire', 36, 9], minutes: 26 }, time: 'afternoon', path: [[30, 8, 42], [33, 11, 38], [35, 13, 36]] },
  { id: 'shoals', name: 'The Shoals: a colony over a blue bay', make: { biome: 'tropical', shape: 'Lakes', size: 2, seed: 165, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', minutes: 26 }, path: [[29, 8, 42], [32, 13, 36], [30, 19, 36]] },
  { id: 'greenreach', name: 'Greenreach: from the colony to Passenger Town', make: { biome: 'jungle', shape: 'Lakes', size: 2, seed: 80, mode: 'colony', far: true, rich: 2, difficulty: 'sovereign', landmark: ['town', 36, 9], minutes: 26 }, time: 'morning', path: [[29, 8, 42], [29, 14, 38], [34, 17, 40]] },
  { id: 'blackwater', name: 'Blackwater: the downed Kestrel in the morning mist', make: { biome: 'swamp', shape: 'Lakes', size: 2, seed: 182, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', landmark: ['kestrel', 27, 16], minutes: 26 }, time: 'blue', weather: 0.2, path: [[29, 8, 42], [28, 13, 38], [31, 16, 38]] },
  { id: 'emberwood', name: 'Emberwood: the downed Halvard between two lakes', make: { biome: 'autumn', shape: 'Lakes', size: 2, seed: 36, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', landmark: ['halvard', 35, 9], minutes: 26 }, time: 'blue', path: [[28, 8, 42], [28, 12, 38], [33, 14, 38]] },
  { id: 'polar-caps', name: 'The Polar Caps: rail over Glass Lake', make: { biome: 'polar', shape: 'Lakes', size: 2, seed: 39, mode: 'colony', far: true, rich: 3, difficulty: 'sovereign', landmark: ['lake', 27, 16], minutes: 26 }, time: 'blue', weather: 0.15, path: [[29, 9, 40], [31, 14, 38], [33, 18, 38]] },
  { id: 'steamwells', name: 'Steamwells: the Clock Geyser and a herd of bison', make: { biome: 'springs', shape: 'Standard', size: 2, rough: 3, seed: 46, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['geyser', 32, 10], minutes: 26 }, time: 'golden', path: [[28, 8, 42], [28, 10, 38], [29, 15, 40]] },
  { id: 'argos', name: 'Argos, the moon: rail past Silent Crater at sunrise', make: { biome: 'lunar', shape: 'Standard', rough: 4, size: 2, seed: 19, mode: 'colony', far: true, rich: 3, difficulty: 'sovereign', landmark: ['crater', 24, 16], minutes: 26 }, time: 'blue', path: [[25, 8, 42], [27, 13, 38], [28, 17, 38]] },
  { id: 'cinderlands', name: 'Cinderlands: lava lakes by night', make: { biome: 'volcanic', shape: 'Lakes', size: 2, seed: 21, mode: 'colony', far: true, rich: 3, difficulty: 'sovereign', minutes: 26 }, time: 'night', path: [[27, 8, 42], [24, 12, 38], [19, 17, 38]] },
  { id: 'bloom', name: 'The Bloom: a violet coast', make: { biome: 'alien', shape: 'Lakes', size: 2, seed: 430, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', landmark: ['breach', 36, 9], minutes: 26 }, time: 'afternoon', path: [[28, 7, 42], [24, 13, 38], [22, 18, 36]] },
  { id: 'hollow', name: 'The Hollow: a cable line to a crystal island', make: { shape: 'The Hollow', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, time: 'night', path: [[30, 26, 42], [30, 21, 36], [33, 14, 40]] },
  { id: 'passenger-town', name: 'Ithaca I: Passenger Town, a colony and Glass Lake', make: { shape: 'Ithaca I', seed: 77, mode: 'colony', landing: 3, rich: 2, difficulty: 'warlord', minutes: 24 }, time: 'morning', path: [[60, 24, 40], [63, 17, 38], [70, 11, 36]] },
  { id: 'north-coast', name: 'Ithaca I: from Emberwood to the Stone Forest in the Rust', make: { shape: 'Ithaca I', seed: 79, mode: 'colony', landing: 2, rich: 2, difficulty: 'warlord', minutes: 24 }, time: 'afternoon', path: [[26, 17, 42], [22, 21, 38], [21, 26, 38]] },
  { id: 'bloom-edge', name: 'Ithaca I: the Steamwells run into the Bloom', make: { shape: 'Ithaca I', seed: 80, mode: 'colony', landing: -1, rich: 2, difficulty: 'warlord', minutes: 24 }, path: [[165, 38, 42], [172, 40, 38], [179, 43, 38]] },
  { id: 'gray-sound', name: 'The Gray Sound: domes on the sea bed', make: { shape: 'The Gray Sound', seed: 21, size: 2, difficulty: 'warlord', minutes: 14 }, path: [[25, 79, 46], [30, 76, 42], [35, 75, 42]] },
  { id: 'under-ice', name: 'Under the Ice: a dome, kelp and a wall of ice', make: { shape: 'Under the Ice', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 22 }, path: [[41, 12, 42], [42, 17, 38], [36, 22, 36]] },
  { id: 'giant-forest', name: 'The Giant Forest: a colony in a clearing', make: { shape: 'The Giant Forest', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, path: [[42, 13, 38], [38, 17, 34], [37, 24, 38]] },
  { id: 'geode', name: 'The Geode: a colony in the light beams', make: { shape: 'The Geode', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, path: [[36, 19, 40], [31, 22, 36], [27, 25, 36]] },
  { id: 'salt-mirror', name: 'The Salt Mirror: a road over the mirror at sundown', make: { shape: 'The Salt Mirror', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, time: 'golden', path: [[36, 12, 40], [34, 18, 36], [29, 23, 38]] },
];

const MSCENE = {
  stay: 180,       // seconds a scene stays
  fade: 1.5,       // seconds to fade out, and to fade in
  settle: 12,      // seconds a scene has shown before anything is fetched for the next
  wait: 8,         // seconds an opening waits for its file before the menu's old way takes over...
  pics: 5,         // ...and for the pictures of a map that is painted all at once (The Gray Sound and the like), and the first scene's buildings'
  most: 1200,      // a scene that has shown this long with none to follow is opened afresh: a colony that never stops growing takes more and more work
  warm: 0.6,       // seconds its first picture is made ready before the old one begins to fade (the rest of it while it fades)
  step: 9,         // ms of a frame an opening may take (as LANDR.menu), where its work can be split
  slow: 250,       // KB a second: a line slower than this fetches no more scenes
  zoom: [0.7, 1.87], // how far another screen's zoom may be from the path's own
  times: { dawn: 5, morning: 60, day: 130, afternoon: 255, golden: 325, dusk: 415, night: 512, blue: 690 }, // seconds into the day (TOD_CYCLE in js/defs.js: morning 0 to 90, day 120 to 360, evening 390 to 480, night 510 to 690); a scene moves on by 155
  key: 'terrafall.menuscenes', // this device: the ids seen in this round, the last one last
};
const MSC = {
  S: null,         // the game put into S from here (a scene's, or the one that stands in while a scene opens); any other in S isn't ours
  cur: null,       // the scene on the screen: { e, raw, t: seconds shown }; e null: the old way's game
  job: null,       // the one being opened, or made ready: { e, at, raw, S, ... } (mscMake)
  phase: '',       // '' (nothing of ours) | wait | bake | paint | warm | out | seat | in | on
  t: 0, n: 0,      // seconds, and frames, in this phase
  keep: false,     // is there a picture on the canvas that may stand till the next one is ready?
  bake: null,      // the map being baked, a piece at a time (bakeSteps)
  warm: null,      // its first picture being made ready, a piece at a time (mscWarm)
  mine: new Set(), // regions whose pictures came for a scene
  bad: new Set(),  // scenes that couldn't be opened, this time
  slow: null, screens: null,
};

/* ------------------------------------------------------------------ which scene */

/** The ids this device has seen in this round, the last one last. */
function mscSeen() { try { const L = JSON.parse(localStorage.getItem(MSCENE.key) || '[]'); return Array.isArray(L) ? L.filter((id) => typeof id === 'string') : []; } catch (e) { return []; } }
/** Few pictures of its own: the Rust by day, whose ground a new game most likely needs anyway. (What a first visit, a slow line and a saver of any kind open with.) */
function mscEasy(e) { return e.make.biome === 'desert' && !e.make.biome2 && !e.weather && (!e.time || e.time === 'day'); }
/** One not seen in this round yet, at random; when all have been, a new round begins, but not with the one seen last. `easy`: an easy one, if there is any. */
function mscPick(list = MENU_SCENES, seen = mscSeen(), easy = false, rnd = Math.random) {
  const ok = list.filter((e) => !MSC.bad.has(e.id)), last = seen[seen.length - 1], one = (L) => (L.length ? L[Math.floor(rnd() * L.length)] : null);
  const light = easy ? ok.filter(mscEasy) : [], from = light.length ? light : ok;
  return one(from.filter((e) => !seen.includes(e.id))) || one(from.filter((e) => e.id !== last)) || one(from);
}
/** Scene e is on the screen: it has been seen. */
function mscMark(e, list = MENU_SCENES) {
  const was = mscSeen().filter((id) => list.some((q) => q.id === id)); if (was[was.length - 1] === e.id) return;
  const all = list.every((q) => was.includes(q.id)), L = (all || was.includes(e.id) ? was.slice(-1) : was).filter((id) => id !== e.id);
  try { localStorage.setItem(MSCENE.key, JSON.stringify([...L, e.id])); } catch (err) { /* storage unavailable: the order starts again */ }
}

/* ------------------------------------------------------------------ when */

/** With reduced motion: one still view. */
function mscStill() { return typeof LESS_MOTION !== 'undefined' && !!LESS_MOTION && LESS_MOTION.matches; }
/** Is the backdrop out of sight: another background, Contingency, or a full screen over the menu? Then nothing goes on, and nothing is fetched. (The question a first visit is asked is a small card: the scene shows round it.) */
function mscCovered() {
  if (document.hidden || typeof menuBg === 'function' && menuBg() !== 'classic' || typeof contCovers === 'function' && contCovers()) return true;
  const L = MSC.screens || (MSC.screens = [...document.querySelectorAll('.screen')].filter((el) => el.id !== 'screen-menu' && el.id !== 'screen-welcome'));
  return L.some((el) => !el.hidden);
}
/** Is little to be fetched here: the browser's data saver, a slow line, or Graphics on Saver? */
function mscSaver() {
  const c = typeof navigator !== 'undefined' && navigator.connection; if (gfxStep() === 'saver') return true;
  if (c && (c.saveData || /2g|3g/.test(c.effectiveType || ''))) return true;
  if (MSC.slow === null && !artPending() && typeof performance !== 'undefined' && performance.getEntriesByType) { // (measured once, on what this visit has fetched: the bytes over the time they took all together)
    let b = 0, t0 = Infinity, t1 = 0; for (const r of performance.getEntriesByType('resource')) if (r.transferSize > 300) { b += r.transferSize; t0 = Math.min(t0, r.requestStart); t1 = Math.max(t1, r.responseEnd); }
    MSC.slow = b > 1e6 && b / 1024 / ((t1 - t0) / 1000) < MSCENE.slow;
  }
  return !!MSC.slow;
}

/* ------------------------------------------------------------------ a scene made ready */

/** Scene e's file: a promise of its bytes. (In the one-file game it is a script beside the page: tools/build-single.js.) */
function mscFetch(e, stop) {
  if (!window.MENU_BUNDLE) return fetch(`art/menu/${e.id}.gz`, { signal: stop }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); }).then((b) => new Uint8Array(b));
  return new Promise((ok, no) => {
    const s = document.createElement('script'), go = () => { const d = window.MENU_DATA && window.MENU_DATA[e.id]; s.remove(); if (d) ok(Uint8Array.from(atob(d), (c) => c.charCodeAt(0))); else no(new Error('No scene')); };
    s.src = `menu-${e.id}.js`; s.onload = s.onerror = go; document.head.appendChild(s);
  });
}
/** Those bytes unpacked: the save's text. (A server may have unpacked them already.) */
function mscText(raw) {
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return Promise.resolve(new TextDecoder().decode(raw));
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
/** Begin to make scene e ready. raw: its bytes, if they are here already. */
function mscMake(e, raw) {
  const J = { e, at: 'get', t0: performance.now(), raw: null, text: '', o: null, S: null, stop: new AbortController(), pics: false, need: [] };
  const fail = (err) => { if (J.at === 'off') return; J.at = 'lost'; if (err) console.warn('Terrafall: could not open the scene', e.id, String(err && err.message || err)); };
  try { (raw ? Promise.resolve(raw) : mscFetch(e, J.stop.signal)).then((b) => { J.raw = b; return mscText(b); }).then((t) => { if (J.at === 'get') { J.text = t; J.at = 'text'; } }).catch(fail); } catch (err) { fail(err); }
  J.fail = fail; return J;
}
/** One more piece of job J's work: the text read, then the game made of it (no two in one frame). True once its game is there. */
function mscWork(J) {
  if (J.at === 'text') { try { J.o = JSON.parse(J.text); J.text = ''; J.at = 'read'; } catch (e) { J.fail(e); } return false; }
  if (J.at === 'read') {
    const was = S;
    try { deserializeGame(J.o); J.S = S; J.o = null; if (!J.S.players[0].ai || J.S.winner >= 0) throw new Error('not a scene'); J.at = 'game'; } catch (e) { J.S = null; J.fail(e); } finally { S = was; }
  }
  return J.at === 'game';
}
function mscDropJob() { const J = MSC.job; MSC.job = null; if (J) { J.at = 'off'; try { J.stop.abort(); } catch (e) { /* it was done */ } } }

/** fn(), with game G in S. */
function mscWith(G, fn) { const was = S; S = G; try { return fn(); } finally { S = was; } }
/** (With its game in S) The biomes scene e's path shows: Ithaca I's by where it goes, any other map's all. */
function mscBiomes(e) {
  if (!S.region) return landBiomes();
  const on = new Set(), sea = typeof WORLD_SEA_LOOK === 'undefined' ? [] : WORLD_SEA_LOOK;
  for (let k = 0; k <= 12; k++) {
    const c = mscView(e, k / 12), hw = R.w / 2 / c.z + 4, hh = R.h / 2 / c.z + 4;
    for (let y = Math.max(0, Math.floor(c.y - hh)); y < Math.min(S.H, c.y + hh); y++) for (let x = Math.max(0, Math.floor(c.x - hw)); x < Math.min(S.W, c.x + hw); x++) { const v = S.region[y * S.W + x], b = BIOME_ORDER[v & 31]; on.add(v & WORLD_SEA && !sea.includes(b) ? 'desert' : b); }
  }
  return [...on];
}
/** (landNear, js/land-ready.js) Ithaca I behind the menu: the regions the scene never shows, which are never sent for; null for any other game. */
function menuSceneFar(L) { const e = MSC.S === S && MSC.show; if (!e) return null; const on = mscBiomes(e).map((b) => artBiome(b)); return L.order.map((k) => BIOME_ORDER[k]).filter((b) => !on.includes(b)); }
/** Send for all the pictures job J's map needs that aren't here, in line behind everything else (artQuiet). */
function mscPictures(J) {
  J.pics = true;
  mscWith(J.S, () => {
    J.need = mscBiomes(J.e).map((b) => artBiome(b)); for (const b of J.need) mscClaim(b);
    artQuiet(() => {
      const own = landNew(); for (const b of J.need) { ensureBiomeArt(b); if (own) landArt(b); else landOld(b); ensureLandArt(b); ensureLandMetal(b); }
      if (wildOn()) ensureMurmurArt(); if (advOn()) ensureAdvArt(); if ((S.landmarks && S.landmarks.length) || S.town || S.dam) ensureLandmarkArt(); if (spaceMap()) ensureSpaceArt();
    });
    // (These come by a list of their own, a script: what it then asks for joins the line by its folder.)
    for (const [dir, get] of mscSets()) { ARTQ.dirs.push(dir); get(); }
  });
}
/** The special maps' own pictures the game in S needs: [their folder, what sends for them]. */
function mscSets() { return [[S.ocean, 'sea', ensureSeaArt], [S.geode, 'geode', ensureGeodeArt], [S.salt, 'salt', ensureSaltArt], [S.forest, 'forest', ensureForestArt]].filter((x) => x[0]).map((x) => [`art/${x[1]}/`, x[2]]); }
/** Are they here, or given up on? */
function mscSetsIn() { return (!S.ocean || seaArtIn()) && (!S.geode || geodeArtIn()) && (!S.salt || saltArtIn()) && (!S.forest || forestArtIn()); }
/** Is the picture of any building or robot in it still on its way? (On a slow line the first scene would show plain signs in their place.) */
function mscBare() { for (const L of [S.buildings, S.bots]) for (const e of L) for (const k of [e.type + '@0', e.type]) if (ART_MANIFEST[k] && !Object.prototype.hasOwnProperty.call(ART, k)) return true; return false; }
/** Is any picture of these regions on its way that a map is painted from? */
function mscWaits(on) { for (const k of ART_WAIT) if (on.includes(landWhose(k))) return true; return false; }
/** Region b's pictures come for a scene, not for the player: they may go with it. */
function mscClaim(b) { if (!landRegionHere(b)) MSC.mine.add(b); }
/** What was fetched for scenes and is on neither this one nor the next is let go, unless it's what will most likely be played. */
function mscLetGo() {
  const on = new Set(mscBiomes(MSC.show || MSC.cur.e).map((b) => artBiome(b))); if (S.ug) on.add('lunar');
  for (const b of MSC.mine) if (!on.has(b) && b !== LANDR.likely && !(MSC.job && MSC.job.need.includes(b))) { MSC.mine.delete(b); landRegionDrop(b); }
}

/* ------------------------------------------------------------------ the camera */

/** The zoom z, meant for a 1366 x 768 screen, on this one: about as much of the map is shown. */
function mscZoom(z) { return z * clamp(Math.sqrt((R.w * R.h) / (1366 * 768)), MSCENE.zoom[0], MSCENE.zoom[1]); }
/** Where on the screen the path's point is shown, as shares of its width and height: the middle of what the menu leaves free. */
function mscSpot() { return R.h > R.w ? [0.45, 0.28] : R.h < 520 ? [0.68, 0.36] : [0.55, 0.33]; }
/** (With its game in S) The view of scene e at u (0 to 1) of its path: { x, y, z } for R.cam; always filled by the map, where that is large enough. */
function mscView(e, u) {
  const P = e.path, n = P.length - 1, at = clamp(u, 0, 1) * n, k = Math.min(Math.max(0, n - 1), Math.floor(at)), f = at - k, q = (d) => P[clamp(k + d, 0, n)];
  const cr = (c) => { const [a, b, d, g] = [q(-1)[c], q(0)[c], q(1)[c], q(2)[c]]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - g + f * (3 * (b - d) + g - a))); }; // (a curve through the points: Catmull and Rom's)
  const z = clamp(Math.max(mscZoom(cr(2)), R.w / (S.W - 1), R.h / (S.H - 1)), 8, maxZoom()), hw = R.w / 2 / z, hh = R.h / 2 / z, [sx, sy] = mscSpot();
  const mid = (v, half, all) => (all - 1 <= 2 * half ? all / 2 : clamp(v, half + 0.5, all - half - 0.5));
  return { x: mid(cr(0) + 0.5 + (0.5 - sx) * 2 * hw, hw, S.W), y: mid(cr(1) + 0.5 + (0.5 - sy) * 2 * hh, hh, S.H), z };
}
/** The camera where scene e has it after t seconds: along its path while it stays, starting and ending at rest, then back again; at the path's start with reduced motion. */
function mscCam(e, t) {
  const T = MSCENE.stay + 2 * MSCENE.fade, k = mscStill() ? 0 : t / T, v = k % 2, f = v > 1 ? 2 - v : v, c = mscView(e, f * f * (3 - 2 * f)); R.cam.x = c.x; R.cam.y = c.y; R.cam.z = c.z;
}
/** The light and the weather scene e asks for, t seconds in (the player's own settings, always day, always night, or no weather, come first), and none of the marks a game has. */
function mscLook(e, t) {
  if (typeof S === 'undefined' || !S) return; R.clean = 2; R.terrOff = true;
  TOD.over = todMode() === 'cycle' && !todFixed() ? MSCENE.times[e.time || 'day'] + Math.min(t, MSCENE.stay) * GAME_PACE : null;
  WEATHER.over = { of: S, k: e.weather || 0 };
}
function mscLookOff() { if (R.clean === 2) R.clean = 0; R.terrOff = false; TOD.over = null; WEATHER.over = null; }

/* ------------------------------------------------------------------ what main.js asks */

function mscPhase(p) { MSC.phase = p; MSC.t = 0; MSC.n = 0; }
/** The canvas: 'veil' (nothing to see yet), 'off' (fading out), 'on' (fading in), 'cut' or '' (plainly there). */
function mscCanvas(how) {
  const el = document.getElementById('game'), c = el && el.classList; if (!c) return; const slow = !mscStill();
  c.toggle('veil', how === 'veil'); c.toggle('msc', slow && (how === 'off' || how === 'on')); c.toggle('msc-off', how === 'off'); c.toggle('msc-cut', how === 'cut' || !slow && !!how);
}
/** Has the scene player the menu (js/daynight.js, js/land-ready.js)? */
function menuSceneOn() { return !!MSC.phase && MSC.S === S && !(typeof UI !== 'undefined' && UI.inGame); }
/** (landTick, boot's art) Is a map on its way to the screen from here: nothing else is to bake or paint now? */
function menuSceneBakes() { return menuSceneOn() && (MSC.phase === 'wait' || MSC.phase === 'bake'); }
/** (landVeil) Is the canvas' veil this file's to lift? */
function menuSceneVeils() { return menuSceneOn() && !!MSC.job && MSC.phase !== 'on'; }
/** (drawNeeded) May the backdrop be drawn? Not while the last picture stands in for a map that isn't ready, nor behind a full screen (but once, if its size or its art changed). */
function menuSceneDraws() {
  if (!menuSceneOn()) return true; if (MSC.phase !== 'seat' && MSC.phase !== 'in' && MSC.phase !== 'on') return false;
  if (!mscCovered()) return true; const size = R.canvas.width + 'x' + R.canvas.height, same = size === MSC.size && !R.dirty; MSC.size = size; return !same;
}
/** (step) Does its game go on, and how fast (1.5: the old way's)? 0: it stands still. */
function menuScenePace() {
  if (!menuSceneOn()) return 1.5; if (MSC.phase !== 'seat' && MSC.phase !== 'in' && MSC.phase !== 'on' || mscCovered()) return 0;
  if (!MSC.cur || !MSC.cur.e) return 1.5; return S.winner >= 0 || MSC.cur.t > MSCENE.most ? 0 : 1; // (as long as nothing can follow it: a colony that has grown for twenty minutes more stands still)
}

/** (startDemo) The menu is open: a scene, please. A game stands in for it in S till it is there (never drawn, unless no scene can be opened: then it is the backdrop). */
function menuSceneStart() {
  menuSceneOff(true); if (!MENU_SCENES.length || typeof fetch !== 'function' || typeof DecompressionStream !== 'function') return false;
  MSC.keep = !!R.map && _drawAt > 0;
  demoGame(); MSC.S = S; MSC.cur = null; mscPhase('wait'); if (!MSC.keep) mscCanvas('veil');
  return true;
}
/** (enterGame) The menu is left, or its backdrop begins again: whatever was under way stops here, and all is as a game expects it. */
function menuSceneOff(again) {
  mscDropJob(); if (MSC.bake) { MSC.bake.return(); MSC.bake = null; } artQuietAll();
  if (MSC.phase) { mscLookOff(); mscCanvas(''); R.dirty = true; for (const n in TOD.sets) if (TOD.sets[n].asked && !again) todDropSet(n); } // (the time of day's pictures: from here on all of them)
  MSC.S = MSC.cur = MSC.show = MSC.warm = null; mscPhase('');
}
/** No scene can be opened: the backdrop is a game played from its start, as it always was. */
function mscOldWay() { mscDropJob(); MSC.show = null; MSC.cur = { e: null, t: 0 }; mscPhase('on'); mscLookOff(); mscCanvas(''); demoPlay(); MSC.S = S; }

/** Once a frame, before all else: `dt` seconds since the last. */
function menuSceneTick(dt) {
  if (!MSC.phase) return; if (UI.inGame || S !== MSC.S) { menuSceneOff(); return; } // (another game has come into S)
  const cov = mscCovered(); if (!cov) MSC.t += dt; MSC.n++;
  if (!cov && artPending() <= ARTQ.keys.size) artQuietNext(); // (one picture at a time, and only when no other is on its way)
  const J = MSC.job, e = MSC.show;
  switch (MSC.phase) {
    case 'wait': // (its file on its way, and unpacked)
      if (cov) return;
      if (!J) { const first = !mscSeen().length || mscSaver(), q = mscPick(MENU_SCENES, mscSeen(), first); if (q) MSC.job = mscMake(q); else mscOldWay(); return; }
      if (mscWork(J)) { mscSwap(); return; }
      if (J.at === 'lost') { MSC.bad.add(J.e.id); mscOldWay(); } else if (MSC.t > MSCENE.wait && J.at === 'get') mscOldWay();
      return;
    case 'bake': { // (its map laid out: what is painted at once, a few rows a frame)
      if (cov || _bakeHold) return; if (!landNew() && !MSC.bake && MSC.t < MSCENE.pics && !(mscSetsIn() && !mscWaits(MSC.job.need))) return;
      const till = performance.now() + MSCENE.step; if (!MSC.bake) { mscCam(e, 0); MSC.bake = bakeSteps(); }
      do { if (MSC.bake.next().done) { MSC.bake = null; mscPhase('paint'); break; } } while (performance.now() < till);
      return;
    }
    case 'paint': // (landMenu paints what is in view, a little a frame)
      if (LANDR.back || cov) return; MSC.warm = null; mscPhase('warm'); return;
    case 'warm': { // (drawn once out of sight, a piece a frame)
      if (cov || !MSC.keep && MSC.t < MSCENE.pics && mscBare()) return; const done = mscWarm(); if (MSC.keep && (done || MSC.t > MSCENE.warm)) { mscCanvas('off'); mscPhase('out'); } else if (done) mscPhase('seat'); return;
    }
    case 'out': if (cov && !MSC.warm.done) return; if ((MSC.warm.done || mscWarm()) && (MSC.t >= MSCENE.fade || mscStill())) mscPhase('seat'); return;
    case 'seat': // (and in its place, still out of sight)
      if (MSC.n < 3 || cov) return; MSC.warm = null; MSC.cur = { e, raw: J.raw, t: 0 }; MSC.job = null; mscMark(e); mscCanvas(MSC.keep ? 'on' : mscStill() ? 'cut' : ''); MSC.keep = true; mscPhase('in'); return;
    case 'in': if (MSC.t < MSCENE.fade) return; mscCanvas(''); mscPhase('on'); mscLetGo(); return;
    case 'on': if (!cov) mscNext();
  }
}
/**
 * The first drawing of a scene makes all it needs: every sprite unpacked, made small and lit for the time of day, the ground in its sharp squares. On a map
 * like The Gray Sound that is a second at once. So the view is first drawn a piece at a time, out of sight, on a canvas of its own.
 */
function mscWarm() {
  const z = R.cam.z, W = MSC.warm || (MSC.warm = { k: 0, nx: Math.ceil(R.w / z / 6), ny: Math.ceil(R.h / z / 6), c: document.createElement('canvas') }), was = { ctx: R.ctx, w: R.w, h: R.h, x: R.cam.x, y: R.cam.y };
  const w = R.w / W.nx, h = R.h / W.ny, till = performance.now() + MSCENE.step; if (!W.k) { W.c.width = Math.ceil(w * R.dpr); W.c.height = Math.ceil(h * R.dpr); }
  try {
    R.ctx = W.c.getContext('2d'); R.w = w; R.h = h;
    do { R.cam.x = was.x + ((W.k % W.nx) + 0.5 - W.nx / 2) * w / z; R.cam.y = was.y + (Math.floor(W.k / W.nx) + 0.5 - W.ny / 2) * h / z; W.k++; R.hdRush = performance.now() + 100; woodVeil(() => render(0.05)); } while (W.k < W.nx * W.ny && performance.now() < till);
  } finally { R.ctx = was.ctx; R.w = was.w; R.h = was.h; R.cam.x = was.x; R.cam.y = was.y; if (W.k >= W.nx * W.ny) { W.c.width = 0; W.done = true; } }
  return W.done;
}
/** The scene that is ready takes over: its game goes into S. The canvas keeps the last picture till its map is painted. */
function mscSwap() {
  const J = MSC.job; mscLookOff(); S = MSC.S = J.S; J.S = null; MSC.show = J.e; _demoWarm = 0; TOD.dayHold = false;
  mscLook(J.e, 0); if (typeof followStop === 'function') followStop(); mscCam(J.e, 0);
  ARTQ.dirs = J.pics ? mscSets().map((x) => x[0]) : []; // (what its drawing asks for only now, a wreck or bones in view, joins the line too)
  if (!J.pics) { J.need = mscBiomes(J.e).map((b) => artBiome(b)); J.need.forEach(mscClaim); for (const x of mscSets()) x[1](); if (landNew()) landMapWant(); else applyBiome(); }
  mscPhase('bake');
}
/** While a scene shows: the next one is made ready, and when this one's time is up and it is, it comes. */
function mscNext() {
  const c = MSC.cur, J = MSC.job; if (mscStill()) return;
  if (!J) {
    if (c.t < MSCENE.settle || artPending()) return;
    if (c.t > MSCENE.most || c.e && S.winner >= 0) { if (c.raw) { MSC.job = mscMake(c.e, c.raw); MSC.job.pics = true; c.t = MSCENE.stay; } return; } // (nothing has followed it for long, or its war is over: it starts again)
    if (mscSaver() || MSC.bad.size > 2) return; const e = mscPick(); if (!e || c.e && e.id === c.e.id) return; MSC.job = mscMake(e); return;
  }
  if (J.at === 'lost') { MSC.bad.add(J.e.id); MSC.job = null; return; }
  if (!mscWork(J)) return;
  if (!J.pics) { mscPictures(J); return; }
  if (c.t >= MSCENE.stay && !ARTQ.q.length && !ARTQ.busy && !ARTQ.keys.size && mscWith(J.S, mscSetsIn)) mscSwap();
}
/** (demoCamera) The camera of the scene on the screen; false: it is not a scene's. */
function menuSceneCamera(dt) {
  if (!menuSceneOn() || !MSC.show) return menuSceneOn() && MSC.phase !== 'on'; const c = MSC.cur, run = (MSC.phase === 'in' || MSC.phase === 'on') && !mscCovered();
  if (run && c) c.t += dt; const t = c && c.e === MSC.show && (MSC.phase === 'in' || MSC.phase === 'on') ? c.t : 0; mscLook(MSC.show, t); mscCam(MSC.show, t); return true;
}

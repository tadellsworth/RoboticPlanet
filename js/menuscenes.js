'use strict';
/*
 * Terrafall: the scenes behind the main menu (Menu background: Classic). Looks only.
 *
 * A scene is a real colony that has been played for a good while, packed as a small save (art/menu/<id>.gz, 20 to 50 KB), with a slow camera path chosen
 * by eye. The game in it plays on. Each stays MSCENE.stay seconds; then the picture fades out and the next one in, and none comes twice until all have
 * been seen (mscPick; kept on this device). The next one is fetched and unpacked, with its pictures, while the last one plays; if it isn't ready, the old
 * one simply stays. Its map is laid out and painted while the old picture fades and the screen is dark for a moment. A file that doesn't come (the line is
 * down) only puts the change off: another is tried half a minute later, then ever less often.
 *
 * TO ADD A SCENE (or change one)
 *   1. A line in MENU_SCENES below: { id, name, make, path } and, if you like, time and weather.
 *        id       the name of its file, art/menu/<id>.gz: small letters, digits, dashes
 *        name     for us; no player sees it
 *        make     what newGame is given, with the map type by its name (SHAPE_PRESETS) and the biome by its key, and `minutes`: how long it is played.
 *                 mode 'colony' has no rival: a large, peaceful colony (20 to 40 minutes). A battle has a winner sooner or later: 8 to 15 minutes.
 *                 Two more words are the tool's own: `far: true` lands the colony at the top of the map (the menu leaves the upper part of the screen free),
 *                 and `landmark: ['spire', 36, 9]` puts that landmark (LANDMARKS, js/landmarks.js) as near that tile as it finds room
 *        time     dawn, morning, day (as when it's left out), late (it ends in golden light), afternoon (it ends in the red dusk), golden, dusk, night or blue: MSCENE.times. The light moves on from there while it shows
 *        war      a scene at war: 'siege' or 'swarm' (MSCWAR), with `stage: [x, y]` in make, the middle of the torn-up ground
 *        weather  0 to 1: how heavy its region's own weather is (rain, snow, sand, ash...); left out, clear
 *        path     two to four points [x, y, zoom]: a tile, and how many pixels a tile is wide on a 1366 x 768 screen (24 to 60 look good). The point is
 *                 shown in the part of the screen the menu leaves free. Other screens show about as much of the map (mscZoom), and never past its edge
 *   2. node tools/menu-scenes.js <id>                     plays it and writes its file (a few minutes); prints where its colonies are
 *   3. node tools/menu-scenes-shots.js <server> <folder> <id>   pictures of it behind the real menu, along its path
 *   4. node tools/menu-scenes-test.js                     every file opens, plays on without a winner, and its path stays on the map
 * Made again after a change to the rules or the maps: node tools/menu-scenes.js all. An old file goes on opening, as any save does; one that can't be
 * opened gives way to another scene. Only when four in a row can't be had does the computer play a new game from the start (demoPlay, js/main.js), as
 * the menu had until Dec 2026, and a scene follows that, too, once one can be had.
 *
 * What it leaves alone: everything of the player's. A scene is a game between computers (S.players[0].ai), so it is never saved, counted or recorded, and
 * makes no sound (AUDIO.suppress). menuSceneOff (enterGame) stops it at any moment, whatever it was doing, and puts the light, the weather and the marks
 * back; and if another game has come into S by itself, it lets go of it at the next frame.
 *
 * What it costs: the first scene of a first visit is the Rust by day (mscEasy), so it needs hardly more pictures than the game behind the menu always
 * did. Later ones send for what their own map shows, one picture at a time, once nothing else is on its way (artQuiet, js/render.js); never with the
 * browser's data saver on, on a slow line (measured: mscLine), on Graphics: Saver, or while the menu is covered. The pictures of a region that left the screen are let go
 * (landRegionDrop), unless it's the one most likely to be played next. With reduced motion there is one still view, cut in, for as long as the menu is open.
 */
const MENU_SCENES = [
  { id: 'rust', name: 'The Rust: the Pathfinder\'s hull beside a colony between two lakes', make: { biome: 'desert', shape: 'Standard', size: 2, rough: 3, seed: 52, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['hull', 15, 9], minutes: 26 }, path: [[18.5, 8, 38], [24, 9, 40], [27, 14, 38]] },
  { id: 'stone-forest', name: 'The Rust: a colony above the Stone Forest', make: { biome: 'desert', shape: 'Standard', rough: 4, size: 2, seed: 19, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['stone', 24, 16], minutes: 26 }, path: [[26, 8, 42], [25, 13, 38], [24, 16, 38]] },
  { id: 'long-grass', name: 'The Long Grass: the Ring Shard Spire, herds and lakes', make: { biome: 'savanna', shape: 'Lakes', size: 2, seed: 171, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['spire', 36, 9], minutes: 26 }, time: 'late', path: [[30, 8, 42], [33, 11, 38], [35, 13, 36]] },
  { id: 'shoals', name: 'The Shoals: a colony over a blue bay', make: { biome: 'tropical', shape: 'Lakes', size: 2, seed: 165, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', minutes: 26 }, path: [[29, 8, 42], [32, 13, 36], [30, 19, 36]] },
  { id: 'greenreach', name: 'Greenreach: from the colony to Passenger Town', make: { biome: 'jungle', shape: 'Lakes', size: 2, seed: 80, mode: 'colony', far: true, rich: 2, difficulty: 'sovereign', landmark: ['town', 36, 9], minutes: 26 }, time: 'morning', path: [[29, 8, 42], [29, 14, 38], [34, 17, 40]] },
  { id: 'blackwater', name: 'Blackwater: the downed Kestrel in the morning mist', make: { biome: 'swamp', shape: 'Lakes', size: 2, seed: 182, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', landmark: ['kestrel', 27, 16], minutes: 26 }, time: 'blue', weather: 0.2, path: [[29, 8, 42], [28, 13, 38], [31, 16, 38]] },
  { id: 'emberwood', name: 'Emberwood: the downed Halvard between two lakes', make: { biome: 'autumn', shape: 'Lakes', size: 2, seed: 36, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', landmark: ['halvard', 35, 9], minutes: 26 }, time: 'blue', path: [[28, 8, 42], [28, 12, 38], [33, 14, 38]] },
  { id: 'polar-caps', name: 'The Polar Caps: rail over Glass Lake', make: { biome: 'polar', shape: 'Lakes', size: 2, seed: 39, mode: 'colony', far: true, rich: 3, difficulty: 'sovereign', landmark: ['lake', 27, 16], minutes: 26 }, time: 'blue', weather: 0.15, path: [[29, 9, 40], [31, 14, 38], [33, 18, 38]] },
  { id: 'steamwells', name: 'Steamwells: the Clock Geyser and a herd of bison', make: { biome: 'springs', shape: 'Standard', size: 2, rough: 3, seed: 46, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', landmark: ['geyser', 32, 10], minutes: 26 }, time: 'late', path: [[28, 8, 42], [28, 10, 38], [29, 15, 40]] },
  { id: 'argos', name: 'Argos, the moon: rail past Silent Crater at sunrise', make: { biome: 'lunar', shape: 'Standard', rough: 4, size: 2, seed: 19, mode: 'colony', far: true, rich: 3, difficulty: 'sovereign', landmark: ['crater', 24, 16], minutes: 26 }, time: 'blue', path: [[25, 8, 42], [27, 13, 38], [28, 17, 38]] },
  { id: 'cinderlands', name: 'Cinderlands: lava lakes by night', make: { biome: 'volcanic', shape: 'Lakes', size: 2, seed: 21, mode: 'colony', far: true, rich: 3, difficulty: 'sovereign', minutes: 26 }, time: 'night', path: [[27, 8, 42], [24, 12, 38], [19, 17, 38]] },
  { id: 'bloom', name: 'The Bloom: a violet coast', make: { biome: 'alien', shape: 'Lakes', size: 2, seed: 430, mode: 'colony', far: true, rich: 2, difficulty: 'warlord', landmark: ['breach', 36, 9], minutes: 26 }, time: 'afternoon', path: [[28, 7, 42], [24, 13, 38], [22, 18, 36]] },
  { id: 'hollow', name: 'The Hollow: a cable line to a crystal island', make: { shape: 'The Hollow', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, time: 'night', path: [[30, 26, 42], [30, 21, 36], [33, 14, 40]] },
  { id: 'passenger-town', name: 'Ithaca I: Passenger Town, a colony and Glass Lake', make: { shape: 'Ithaca I', seed: 77, mode: 'colony', landing: 3, rich: 2, difficulty: 'warlord', minutes: 24 }, time: 'morning', path: [[60, 24, 40], [63, 17, 38], [70, 11, 36]] },
  { id: 'north-coast', name: 'Ithaca I: from Emberwood to the Stone Forest in the Rust', make: { shape: 'Ithaca I', seed: 79, mode: 'colony', landing: 2, rich: 2, difficulty: 'warlord', minutes: 24 }, path: [[26, 17, 42], [22, 21, 38], [21, 26, 38]] },
  { id: 'bloom-edge', name: 'Ithaca I: the Steamwells run into the Bloom', make: { shape: 'Ithaca I', seed: 80, mode: 'colony', landing: -1, rich: 2, difficulty: 'warlord', minutes: 24 }, path: [[165, 38, 42], [172, 40, 38], [179, 43, 38]] },
  { id: 'gray-sound', name: 'The Gray Sound: domes on the sea bed', make: { shape: 'The Gray Sound', seed: 21, size: 2, difficulty: 'warlord', minutes: 14 }, path: [[28, 78, 44], [31, 76, 42], [35, 75, 42]] },
  { id: 'under-ice', name: 'Under the Ice: a dome, kelp and a wall of ice', make: { shape: 'Under the Ice', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 22 }, path: [[41, 12, 42], [42, 17, 38], [36, 22, 36]] },
  { id: 'sunlit-reef', name: 'The Sunlit Reef: a dome among the coral', make: { shape: 'The Sunlit Reef', size: 1, seed: 4, mode: 'colony', rich: 3, difficulty: 'warlord', minutes: 18 }, path: [[16, 22, 40], [20, 24, 36], [23, 27, 38]] },
  { id: 'giant-forest', name: 'The Giant Forest: a colony in a clearing', make: { shape: 'The Giant Forest', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, path: [[42, 13, 38], [39, 16, 36], [38, 19, 40]] },
  { id: 'geode', name: 'The Geode: a colony in the light beams', make: { shape: 'The Geode', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, path: [[36, 19, 40], [31, 22, 36], [27, 25, 36]] },
  { id: 'stormhold', name: 'Stormhold: decks on a stormy sea at night', make: { shape: 'Stormhold', size: 1, seed: 12, mode: 'colony', rich: 3, difficulty: 'warlord', minutes: 16 }, time: 'night', path: [[13, 26, 40], [20, 25, 36], [27, 23, 38]] },
  { id: 'salt-mirror', name: 'The Salt Mirror: a road over the mirror at sundown', make: { shape: 'The Salt Mirror', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 26 }, time: 'golden', path: [[36, 12, 40], [34, 18, 36], [29, 23, 38]] },
  { id: 'caldera', name: 'Emerald Caldera: lava pours out of a tube into the sea beside a colony', make: { shape: 'Emerald Caldera', size: 2, seed: 11, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 21.25 }, path: [[58, 36, 36], [58, 29, 36], [56, 20, 38]] },
  { id: 'blackrock', name: 'Blackrock: a colony in its cavern, by a mushroom grove', make: { shape: 'Blackrock', size: 1, seed: 5, mode: 'colony', rich: 3, difficulty: 'warlord', minutes: 26 }, path: [[46, 192, 42], [45, 189, 38], [46, 184, 38]] },
  { id: 'siege', name: 'Emberwood: a colony under attack, in burned and cratered ground', war: 'siege', from: [1, 0.6], make: { biome: 'autumn', shape: 'Standard', size: 2, rough: 2, seed: 36, players: 2, far: true, rich: 3, difficulty: 'commander', minutes: 18, stage: [25, 11] }, time: 'golden', path: [[22, 9.6, 42], [24, 11.5, 40], [28, 13, 42]] },
  { id: 'swarm', name: 'The Polar Caps: the Murmur overrun a colony by night', war: 'swarm', make: { biome: 'polar', shape: 'Standard', size: 2, rough: 2, seed: 39, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', murmur: 'active', minutes: 20.4, stage: [25, 11] }, time: 'night', path: [[20, 5, 40], [23, 6.5, 42], [26, 8, 40]] },
  { id: 'platforms', name: 'Orbital platforms: a colony on its decks, high over the planet', make: { shape: 'Orbital platforms', size: 2, seed: 4, mode: 'colony', far: true, rich: 3, difficulty: 'warlord', minutes: 25 }, path: [[31, 9, 38], [25, 15, 32], [19, 21, 32]] },
];

const MSCENE = {
  stay: 180,       // seconds a scene stays
  fade: 1.5,       // seconds to fade out, and to fade in
  settle: 12,      // seconds a scene has shown before anything is fetched for the next
  wait: 8,         // seconds an opening waits for its file before the menu's old way takes over...
  pics: 5,         // ...and for the pictures of a map that is painted all at once (The Gray Sound and the like), and the first scene's buildings'
  again: 30,       // seconds before the next try, after a file that didn't come (four times as long after each one more, up to ten minutes); and before a scene follows the old way's game
  tries: 4,        // files tried before the menu's old way takes over; the last two are of scenes seen before, which the installed game has kept
  most: 1200,      // a scene that has shown this long with none to follow is opened afresh: a colony that never stops growing takes more and more work
  warm: 0.6,       // seconds its first picture is made ready before the old one begins to fade (the rest of it while it fades)
  step: 9,         // ms of a frame an opening may take (as LANDR.menu), where its work can be split
  slow: 250,       // KB a second: a line slower than this fetches no more scenes (for ten minutes: then it is measured on one more)
  zoom: [0.7, 1.87], // how far another screen's zoom may be from the path's own
  times: { dawn: 5, morning: 60, day: 130, late: 205, afternoon: 255, golden: 325, dusk: 415, night: 512, blue: 690 }, // seconds into the day (TOD_CYCLE in js/defs.js: morning 0 to 90, day 120 to 360, evening 390 to 480, night 510 to 690); a scene moves on by 155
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
  bad: new Set(),  // scenes whose file couldn't be read, this time
  miss: new Set(), // scenes whose file didn't come: not tried again until another has
  fails: 0, hold: 0, tries: 0, // how many didn't, one after another; nothing is fetched before `hold` (performance.now); files tried for this opening
  lit: null,       // the time of day's pictures got ready for the scene on the screen: { night: { imgs, asked } } (mscLit)
  gone: -1,        // seconds since the old picture began to fade (-1: it stands)
  seen: null,      // the ids seen, where the device keeps nothing
  slow: null, slowAt: 0, asked: 0, screens: null,
};
if (typeof performance !== 'undefined' && performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(3000); // (mscLine measures by it; the browser keeps 250)

/* ------------------------------------------------------------------ which scene */

/** The ids this device has seen in this round, the last one last. */
function mscSeen() { if (MSC.seen) return MSC.seen; try { const L = JSON.parse(localStorage.getItem(MSCENE.key) || '[]'); return Array.isArray(L) ? L.filter((id) => typeof id === 'string') : []; } catch (e) { return []; } }
/** Few pictures of its own: the Rust by day, whose ground a new game most likely needs anyway. (What a first visit, a slow line and a saver of any kind open with.) */
function mscEasy(e) { return e.make.biome === 'desert' && !e.make.biome2 && !e.weather && (!e.time || e.time === 'day'); }
/** One not seen in this round yet, at random; when all have been, a new round begins, but not with the one seen last. `easy`: an easy one, if there is any. */
function mscPick(list = MENU_SCENES, seen = mscSeen(), easy = false, rnd = Math.random) {
  const ok = list.filter((e) => !MSC.bad.has(e.id) && !MSC.miss.has(e.id)), last = seen[seen.length - 1], one = (L) => (L.length ? L[Math.floor(rnd() * L.length)] : null);
  const light = easy ? ok.filter(mscEasy) : [], from = light.length ? light : ok;
  return one(from.filter((e) => !seen.includes(e.id))) || one(from.filter((e) => e.id !== last)) || one(from);
}
/** Scene e is on the screen: it has been seen. */
function mscMark(e, list = MENU_SCENES) {
  const was = mscSeen().filter((id) => list.some((q) => q.id === id)); if (was[was.length - 1] === e.id) return;
  const all = list.every((q) => was.includes(q.id)), L = (all || was.includes(e.id) ? was.slice(-1) : was).filter((id) => id !== e.id);
  L.push(e.id); try { localStorage.setItem(MSCENE.key, JSON.stringify(L)); MSC.seen = null; } catch (err) { MSC.seen = L; } // (storage unavailable: kept for this visit)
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
  mscLine(); return !!MSC.slow;
}
/**
 * How fast is the line? Measured on what has come since the last time, once that is 300 KB: the bytes over the time in which any of them were coming in.
 * (Through the service worker, sw.js, the browser gives no bytes sent, but how large each file is.)
 */
function mscLine() {
  if (typeof performance === 'undefined' || !performance.getEntriesByType) return; const now = performance.now(); if (now - MSC.asked < 3000 || artPending() > ARTQ.keys.size) return; MSC.asked = now;
  if (MSC.slow && now - MSC.slowAt > 6e5) MSC.slow = null;
  let b = 0, ms = 0, end = 0; const L = []; for (const r of performance.getEntriesByType('resource')) { const n = r.transferSize > 300 ? r.transferSize : r.workerStart > 0 ? r.encodedBodySize : 0; if (n > 0 && r.responseEnd > r.responseStart) { b += n; L.push([r.responseStart, r.responseEnd]); } }
  if (b < 3e5) return; L.sort((p, q) => p[0] - q[0]); for (const [t0, t1] of L) { if (t1 > end) { ms += t1 - Math.max(t0, end); end = t1; } }
  MSC.slow = b / 1024 / (ms / 1000) < MSCENE.slow; MSC.slowAt = now; performance.clearResourceTimings();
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
  const J = { e, at: 'get', t0: performance.now(), raw: null, text: '', o: null, S: null, stop: new AbortController(), pics: false, need: [], lit: null, litLeft: 0 };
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
      if (own && S.region) lakeArt('volcanic'); // (Ithaca I: its lava is asked for wherever the camera is)
      if (wildOn()) ensureMurmurArt(); if (advOn()) ensureAdvArt(); if ((S.landmarks && S.landmarks.length) || S.town || S.dam) ensureLandmarkArt(); if (spaceMap()) ensureSpaceArt();
      mscLit(J);
    });
    // (These come by a list of their own, a script: what it then asks for joins the line by its folder.)
    for (const [dir, get] of mscSets()) { ARTQ.dirs.push(dir); get(); }
  });
}
/**
 * (With its game in S) The buildings and robots along job J's path as they look at the hours it shows, sent for before it comes: they stood there black, and lit
 * up one by one, when each was sent for as it was drawn. (`now`: at once, not in line. What the player's settings say comes first: always day needs none.)
 */
function mscLit(J, now) {
  J.lit = {}; if (window.TOD_BUNDLE || mscSaver()) return; const on = new Set(), was = TOD.over, cyc = todMode() === 'cycle' && !todFixed();
  try { for (let q = 0; q <= MSCENE.stay * GAME_PACE; q += 15) { TOD.over = cyc ? MSCENE.times[J.e.time || 'day'] + q : null; const st = todSky(); on.add(st.a); on.add(st.b); } } finally { TOD.over = was; } on.delete('day'); if (!on.size || S.ocean) return;
  const keys = new Set(), V = []; for (let k = 0; k <= 12; k++) { const c = mscView(J.e, k / 12); V.push([c.x, c.y, R.w / 2 / c.z + 4, R.h / 2 / c.z + 4]); }
  for (const L of [S.buildings, S.bots]) for (const e of L) if (!e.dead && (L === S.bots || V.some((v) => Math.abs(e.x - v[0]) < v[2] && Math.abs(e.y - v[1]) < v[3]))) for (const k of [e.type, e.type + '@0', e.type + '@1']) if (e.owner || !k.endsWith('@1')) keys.add(k);
  for (const name of on) {
    const set = TOD.sets[name], P = J.lit[name] = { imgs: {}, asked: new Set() }; if (set && !set.asked) continue; // (all of them are here, from a game)
    for (const key of keys) {
      const src = todKeySet().has(key) && !(set && set.imgs[key]) && todSrc(name, key); if (!src) continue; P.asked.add(key); J.litLeft++;
      const come = (img) => { J.litLeft--; if (!img) return; P.imgs[key] = img; if (MSC.lit === J.lit) mscLitIn(name, TOD.sets[name]); };
      if (now) loadImgNow(src, come, () => come(), true); else { ARTQ.tag = 'lit'; try { loadImg(src, come, () => come()); } finally { ARTQ.tag = ''; } }
    }
  }
}
/** What was got ready of time `name` goes into its set (todLoadSet, js/daynight.js). */
function mscLitIn(name, set) {
  const P = MSC.lit && MSC.lit[name]; if (!P || !set || !set.asked) return; for (const k of P.asked) set.asked.add(k);
  for (const k in P.imgs) if (!set.imgs[k]) { set.imgs[k] = P.imgs[k]; set.n++; const a = ART[k]; if (a && a.graded && a.graded[name]) { todFree(a.graded[name]); delete a.graded[name]; } }
}
/** The special maps' own pictures the game in S needs: [their folder, what sends for them]. */
function mscSets() { return [[S.ocean, 'sea', ensureSeaArt], [S.geode, 'geode', ensureGeodeArt], [S.salt, 'salt', ensureSaltArt], [S.stilt, 'storm', ensureStormArt], [S.forest, 'forest', ensureForestArt], [S.orb, 'orbital', mscOrbArt]].filter((x) => x[0]).map((x) => [`art/${x[1]}/`, x[2]]); }
/** Are they here, or given up on? */
function mscSetsIn() { return (!S.ocean || seaArtIn()) && (!S.geode || geodeArtIn()) && (!S.salt || saltArtIn()) && (!S.stilt || stormArtIn()) && (!S.forest || forestArtIn()) && (!S.orb || mscOrbIn()); }
/** (Orbital platforms) The planet's pictures (js/orbital.js, orbImg) for the light the scene of the game in S goes through. */
function mscOrbPics() {
  const e = (MSC.job && MSC.job.S === S ? MSC.job.e : MSC.show) || {}, on = new Set(); if (todMode() !== 'cycle' || todFixed()) return [ORB_TOD[spaceHour()]];
  for (let q = 0; q <= MSCENE.stay * GAME_PACE; q += 15) { const st = todAt(MSCENE.times[e.time || 'day'] + q); on.add(ORB_TOD[st.a]); on.add(ORB_TOD[st.b]); } return [...on];
}
function mscOrbArt() { const L = mscOrbPics(); ensureOrbArt(L); if (ORBV.art === 'in') L.forEach(orbImg); }
function mscOrbIn() {
  if (ORBV.art === 'failed') return true; if (ORBV.art !== 'in') return false; const L = mscOrbPics(); L.forEach(orbImg);
  return L.every((n) => ORBV.img[n] || (!ARTQ.q.some((q) => /^art\/orbital\//.test(q[0])) && !ARTQ.busy && !artPending())); // (one that didn't come: without it)
}
/** Is the picture of any building or robot in it still on its way? (On a slow line the first scene would show plain signs in their place.) */
function mscBare() { for (const L of [S.buildings, S.bots]) for (const e of L) for (const k of [e.type + '@0', e.type]) if (ART_MANIFEST[k] && !Object.prototype.hasOwnProperty.call(ART, k)) return true; return false; }
/** Is any picture of these regions on its way that a map is painted from? */
function mscWaits(on) { for (const k of ART_WAIT) if (on.includes(landWhose(k))) return true; return false; }
/** (boot's art) Picture `key` belongs to a region that isn't on the scene's map (a look round the regions in Custom Game brings them in): the map isn't painted again for it. */
function menuSceneSkips(key) { if (!menuSceneOn() || !MSC.show) return false; if (/^lava-/.test(key) && !lavaAnywhere()) return true; const b = landWhose(key); return !!b && !mscBiomes(MSC.show).some((q) => artBiome(q) === b); }
/** (artQuietSort, how) Is a picture in line of the map in S: at once (1), or of another region or special map: later, when nothing else is on its way (0)? `off`: the menu is left, and what was for a scene's light alone isn't wanted any more (-1). */
function mscWanted(off) {
  const on = S.region ? null : new Set(landBiomes()), sets = mscSets().map((x) => x[0]); if (on && lavaAnywhere()) on.add('volcanic');
  return (src, tag) => { if (tag === 'lit') return off ? -1 : 0; const b = /^art\/biomes\/(\w+)\//.exec(src), d = /^art\/(sea|geode|salt|storm|forest|orbital)\//.exec(src); return b ? (!on || on.has(b[1]) ? 1 : 0) : d ? (sets.includes(d[0]) ? 1 : 0) : 1; };
}
/** Region b's pictures come for a scene, not for the player: they may go with it. */
function mscClaim(b) { if (!landRegionHere(b)) MSC.mine.add(b); }
/** What was fetched for scenes and is on neither this one nor the next is let go, unless it's what will most likely be played. */
function mscLetGo() {
  const on = new Set(mscBiomes(MSC.show || MSC.cur.e).map((b) => artBiome(b))); if (S.ug) on.add('lunar');
  for (const b of MSC.mine) if (!on.has(b) && b !== LANDR.likely && !(MSC.job && MSC.job.need.includes(b))) { MSC.mine.delete(b); landRegionDrop(b); }
  if (!S.orb && !(MSC.job && MSC.job.S && MSC.job.S.orb)) for (const n in ORBV.asked) if (n !== 'orbit-cloud') { delete ORBV.asked[n]; delete ORBV.img[n]; } // (the planet under Orbital platforms: 42 MB each)
}
/** What was made for the last map and is drawn from no more is emptied now, not when the browser gets round to it: tinted roads and tracks, lava, the Murmur's tunnels, the sharp chunks, the large pictures of regions that aren't on this one. */
function mscSweep() {
  const empty = (v, deep) => { if (!v || typeof v !== 'object') return; if (v.getContext) v.width = 0; else if (deep) for (const q of v instanceof Map ? v.values() : Array.isArray(v) ? v : Object.values(v)) empty(q, deep - 1); };
  for (const k of ['roadTint', 'railTint']) if (R[k]) { empty(R[k], 1); R[k] = null; } // (never leftTint: the crates, R.lootArt, draw from its pictures)
  if (R.lavaArt) { for (const k of ['mips', 'hot', 'cracks']) empty(R.lavaArt[k], 1); R.lavaArt = null; } if (R.tunL) { empty(R.tunL.c); R.tunL = null; } if (R.hd) hdReset();
  if (LAND.pics && !S.region) { const on = landBiomes(); for (const b of [...LAND.pics.keys()]) if (!on.includes(b)) landPicsDrop(b); }
}
/** The night's glow of the finished ground in view (and some way round it): by itself it comes last, once the whole map is done (landStep), and the rough one that stands in for it shows as large squares. Till `till`; true when it's all there. */
function mscGlow(till) {
  const G = R.land; if (!G || G.of !== S || !R.glowMap || !(todSky().lights > 0.01)) return true; const v = landInView(8), L = G.lit || (G.lit = new Set()); // (lit: those done here)
  for (let b = Math.max(0, v[1] - 1); b <= v[3] + 1; b++) for (let a = Math.max(0, v[0] - 1); a <= v[2] + 1; a++) {
    const id = b * 4096 + a; if (L.has(id) || !G.blocks.has(id)) continue; if (performance.now() > till) return false;
    L.add(id); G.dim.delete(id); glowTiles(a * 8, b * 8, Math.min(G.W, a * 8 + 8) - 1, Math.min(G.H, b * 8 + 8) - 1);
  }
  return true;
}

/* ------------------------------------------------------------------ the camera */

/** The zoom z, meant for a 1366 x 768 screen, on this one: about as much of the map is shown. */
function mscZoom(z) { return z * clamp(Math.sqrt((R.w * R.h) / (1366 * 768)), MSCENE.zoom[0], MSCENE.zoom[1]); }
/** Where on the screen the path's point is shown, as shares of its width and height: the middle of what the menu leaves free. */
function mscSpot() { return R.h > R.w ? [0.45, 0.28] : R.h < 520 ? [0.68, 0.36] : [0.55, 0.33]; }
/** (With its game in S) The view of scene e at u (0 to 1) of its path: { x, y, z } for R.cam; always filled by the map, where that is large enough (over Orbital platforms it may look past the edge: there is the planet). */
function mscView(e, u) {
  const P = e.path, n = P.length - 1, at = clamp(u, 0, 1) * n, k = Math.min(Math.max(0, n - 1), Math.floor(at)), f = at - k, q = (d) => P[clamp(k + d, 0, n)];
  const cr = (c) => { const [a, b, d, g] = [q(-1)[c], q(0)[c], q(1)[c], q(2)[c]]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - g + f * (3 * (b - d) + g - a))); }; // (a curve through the points: Catmull and Rom's)
  const z = clamp(Math.max(mscZoom(cr(2)), R.w / (S.W - 1), R.h / (S.H - 1)), 8, maxZoom()), hw = R.w / 2 / z, hh = R.h / 2 / z, [sx, sy] = mscSpot();
  const mid = (v, half, all) => (S.orb ? v : all - 1 <= 2 * half ? all / 2 : clamp(v, half + 0.5, all - half - 0.5));
  const top = S.brock ? S.ug.k : 0; // (Blackrock: the caves' rows, under those of a surface it hasn't got)
  return { x: mid(cr(0) + 0.5 + (0.5 - sx) * 2 * hw, hw, S.W), y: top + mid(cr(1) - top + 0.5 + (0.5 - sy) * 2 * hh, hh, S.H), z };
}
/**
 * The camera where scene e has it after t seconds: along its path while it stays, starting and ending at rest, then back again; at the path's start
 * with reduced motion. (A slow drift, as the owner wants it: on Dec 27 2026 some 17 pixels a second was tried for an hour, "moves too fast".)
 */
function mscCam(e, t) {
  const T = MSCENE.stay + 2 * MSCENE.fade, k = mscStill() ? 0 : t / T, v = k % 2, f = v > 1 ? 2 - v : v, c = mscView(e, f * f * (3 - 2 * f)); if (S.ug) ugShow(c.y); else if (R.ug) ugLevel(false); R.cam.x = c.x; R.cam.y = c.y; R.cam.z = c.z; // (ugShow: below ground on Blackrock, above it again after)
}
/** The light and the weather scene e asks for, t seconds in (the player's own settings, always day, always night, or no weather, come first), and none of the marks a game has. */
function mscLook(e, t) {
  if (typeof S === 'undefined' || !S) return; R.clean = 2; R.terrOff = true;
  TOD.over = todMode() === 'cycle' && !todFixed() ? MSCENE.times[e.time || 'day'] + Math.min(t, MSCENE.stay) * GAME_PACE : null;
  WEATHER.over = { of: S, k: e.weather || 0 };
}
function mscLookOff() { if (R.clean === 2) R.clean = 0; R.terrOff = false; TOD.over = null; WEATHER.over = null; }

/* ------------------------------------------------------------------ a scene at war */
/*
 * (The owner, Dec 28 2026: "a total warscape ... otherwise you'd think it was a purely peaceful game", and "a zerg level invasion. make it look terrifying".)
 * A real attack is over in a minute or so. A scene with `war` keeps it going for as long as it shows: once a second of its game, mscWar brings up what the
 * attack and the defense are short of, out of view where it can, and keeps the colony from falling altogether. Its game is nobody's: no rule is changed.
 *   'siege'  a rival's army on one side (`from`: the way it comes from the middle of the path, in tiles), and Missiles
 *   'swarm'  the Murmur, from every side
 * The craters and the ruins were there when its file was made (warStage, tools/menu-scenes.js).
 */
const MSCWAR = {
  r: 9,            // tiles round the middle of the path that the fighting is about
  guard: 34,       // warbots of the colony up at once, in a ring round its Command Base ("like a last stand", the owner), `ring` tiles out
  ring: [2.5, 6.5],
  guards: ['warbot', 'railgunner', 'bulwark', 'arccaster', 'warbot', 'torch', 'railgunner'],
  floor: 0.45,     // of its armor (and never under `least`, more than one blow takes): below it a building of the colony isn't let fall...
  least: 15,
  fall: 40,        // ...but one every so many seconds
  siege: { up: 90, add: 8, kinds: ['warbot', 'warbot', 'warbot', 'bulwark', 'torch', 'skirmisher', 'arccaster', 'railgunner'], missile: 0.8, fires: 3 },
  swarm: { up: 280, add: 18, kinds: ['scuttler', 'scuttler', 'scuttler', 'scuttler', 'scuttler', 'scuttler', 'scuttler', 'brute', 'brute', 'spitter'], harrows: 2, fires: 1 },
  // The swarm's end (the owner, Dec 28 2026: "like a minute and a half [in] a nuke would be launched on the main base in a sort of suicide bomb to kill lots of them"):
  // `hit` s into the scene, by the clock on the wall, from the colony's own Nuclear Silo, `flight` s of the game after the alarm. All within `wave` tiles die, the rest dig
  // down; `quiet` s of the game later they come back, `back` at once at most, and a last few warbots with them
  nuke: { hit: 90, flight: 20, wave: 13, quiet: 22, back: 70, guard: 10 },
};
let _mscWar = null; // { of: the game, at: its next second, x, y, fell, shot, n }
/** An open tile the fighting can be reached from, d0 to d1 tiles from (x, y), within `wide` radians of the way `a` (or null). */
function mscWarSpot(W, x, y, d0, d1, a, wide) {
  for (let k = 0; k < 24; k++) {
    const q = a + (Math.random() - 0.5) * 2 * wide, d = d0 + Math.random() * (d1 - d0), i = Math.floor(x + Math.cos(q) * d), j = Math.floor(y + Math.sin(q) * d);
    if (i < 1 || j < 1 || i > S.W - 2 || j > S.H - 2) continue; const t = tIdx(i, j); if (walkable(t) && !S.bAt[t] && S.zone[t] === W.zone) return [i, j];
  }
  return null;
}
/** The nuclear missile the colony brings down on itself (MSCWAR.nuke), and what it does beyond a missile's own blast. */
function mscWarNuke(W) {
  const N = MSCWAR.nuke, L = getE(W.id), at = W.from + N.hit * GAME_PACE - N.flight; if (!L || W.hit || mscStill()) return; // (not where the device asks for less motion: it is a bright flash)
  if (!W.fired && S.time >= at) {
    W.fired = 1; const b = S.buildings.find((q) => !q.dead && q.type === 'nukesilo'), x = b ? b.x : L.x - 6, y = b ? b.y : L.y + 7;
    S.missiles.push(W.nuke = { owner: 0, from: b ? b.id : 0, nuke: true, t: 0, dur: N.flight, x0: x + 0.5, y0: y + 0.5, x1: L.x + 0.5, y1: L.y + 0.5 });
  }
  if (!W.nuke || S.missiles.includes(W.nuke)) return;
  W.hit = S.time; W.nuke = null;
  for (const u of S.bots) if (!u.dead && u.owner === wildOwner() && dist2(u.x, u.y, L.x, L.y) <= sq(N.wave)) killBot(u);
  for (const u of S.bots) if (!u.dead && u.war) { addFx('dust', u.x, u.y, { r: 0.45 }); despawnCritter(u); }
}
function mscWar(e) {
  if (!e.war || S.winner >= 0) return;
  let W = _mscWar; const K = MSCWAR[e.war], first = !W || W.of !== S;
  if (first) {
    const m = e.path[Math.floor(e.path.length / 2)], L = getE(S.players[0].lander); if (!L) return;
    W = _mscWar = { of: S, at: 0, x: m[0], y: m[1], fell: S.time, from: S.time, shot: 0, zone: 0, id: L.id };
    const z = [[1, 0], [0, 1], [-1, 0], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]].map(([i, j]) => tIdx(L.x + i, L.y + j)).find((t) => walkable(t) && !S.bAt[t]); W.zone = S.zone[z ?? tIdx(L.x, L.y)];
  }
  for (const P of S.players) { const b = getE(P.lander); if (b && !b.dead) { b.armor = Math.max(b.armor, BDEFS[b.type].armor * 0.7); if (b.sgT) b.sgT = 0; } } // (no Command Base falls)
  // The colony holds, just: smoking, not falling, but for one building now and then. (Every frame: a blow lands between two.)
  const mine = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built), low = (b) => Math.max(MSCWAR.least, (BDEFS[b.type].armor || 20) * MSCWAR.floor);
  if (W.down) { const b = getE(W.down); if (!b || b.dead) { W.down = 0; W.fell = S.time; } }
  else if (S.time - W.fell > MSCWAR.fall) { const b = mine.find((q) => q.id !== W.id && !BDEFS[q.type].war && q.armor < low(q)); if (b) W.down = b.id; }
  for (const b of mine) if (b.id !== W.down && b.armor < low(b)) b.armor = low(b);
  for (const u of S.bots) if (!u.dead && u.type === 'harrow' && u.task && u.task.slamAt) u.task.slamAt = S.time + 99; // (its slam levels everything round it)
  if (e.war === 'swarm') mscWarNuke(W);
  if (S.time < W.at) return; W.at = S.time + 1; if (W.hit && S.time < W.hit + MSCWAR.nuke.quiet) return; // (after the blast: silence)
  const L = getE(W.id), foe = e.war === 'swarm' ? wildOwner() : 1, from = e.from ? Math.atan2(e.from[1], e.from[0]) : 0, wide = e.from ? 0.9 : Math.PI, near = mine.filter((b) => dist2(b.x, b.y, W.x, W.y) < sq(MSCWAR.r + 6));
  let up = 0, guard = 0; for (const u of S.bots) {
    if (u.dead) continue; if (u.owner === 0 || u.war) { u.bat = 100; if (isArmy(u)) u.ammo = botMag(u.type, u.owner); }
    if (u.war) { if (dist2(u.x, u.y, W.x, W.y) < sq(40)) up++; } else if (u.owner === 0 && isArmy(u) && u.task && u.task.type === 'stand') guard++;
  }
  const goal = () => near.length ? near[Math.floor(Math.random() * near.length)] : getE(W.id);
  const send = (u) => {
    u.war = 1; const b = goal(); if (e.war === 'siege') { u.ammo = botMag(u.type, 1); u.bat = 100; u.task = { type: 'attack', target: b.id }; return; }
    u.nest = (S.buildings.find((q) => !q.dead && isNestB(q)) || {}).id || 0; u.charge = 0.8; u.task = { type: 'raid', x: b.x, y: b.y, until: S.time + 900, night: 1 };
  };
  if (e.war === 'swarm') { // (left to walk, they'd come up the roads in single file: the far ones dig down, and come up again by the guns)
    let n = first ? 0 : K.add; for (const u of S.bots) if (n > 0 && !u.dead && u.war && u.type !== 'harrow' && dist2(u.x, u.y, L.x, L.y) > sq(11.5) && Math.random() < 0.3) { addFx('dust', u.x, u.y, { r: 0.45 }); despawnCritter(u); up--; n--; }
  }
  for (let n = W.hit ? Math.min(MSCWAR.nuke.back - up, 3) : Math.min(K.up - up, first ? K.up : K.add); n > 0; n--) {
    const q = e.war === 'swarm' ? mscWarSpot(W, L.x + 0.5, L.y + 0.5, first ? 4 : 6.5, first ? 14 : 12, 0, Math.PI) : first ? mscWarSpot(W, W.x, W.y, 5, 14, from, wide) : mscWarSpot(W, W.x, W.y, 15, 22, from, wide); if (!q) continue;
    if (e.war === 'swarm' && !first) addFx('dust', q[0] + 0.5, q[1] + 0.5, { r: 0.5 });
    const u = addBot(foe, K.kinds[Math.floor(Math.random() * K.kinds.length)], q[0], q[1]); u.x += Math.random() - 0.5; u.y += Math.random() - 0.5; send(u);
  }
  // (Nobody on the attack stands about: on to the next building.)
  for (const u of S.bots) if (!u.dead && u.war && (e.war === 'siege' ? !u.task || u.task.type !== 'attack' || (getE(u.task.target) || { dead: 1 }).dead : !u.task || u.task.type !== 'raid' || u.task.arrived && Math.random() < 0.12)) { u.path = null; send(u); }
  // The last stand: whoever falls is replaced from the Command Base, and no gun runs dry.
  const [g0, g1] = MSCWAR.ring;
  for (let n = W.hit ? Math.min(MSCWAR.nuke.guard - guard, 1) : Math.min(MSCWAR.guard - guard, first ? MSCWAR.guard : 3); n > 0; n--) {
    const q = mscWarSpot(W, L.x + 0.5, L.y + 0.5, g0, g1, from, e.from ? 1.6 : Math.PI), at = first ? q : mscWarSpot(W, L.x + 0.5, L.y + 0.5, 1, 3, 0, Math.PI); if (!q || !at) continue;
    const u = addBot(0, MSCWAR.guards[(W.n = (W.n || 0) + 1) % MSCWAR.guards.length], at[0], at[1]); u.ammo = botMag(u.type, 0); u.bat = 100; u.task = { type: 'stand', i: q[0], j: q[1] };
  }
  for (const b of mine) { const d = BDEFS[b.type]; if (d.war && d.ammo) b.stock[d.ammo] = Math.max(b.stock[d.ammo] || 0, 3); }
  if (e.war === 'swarm' && !W.hit && S.bots.filter((u) => !u.dead && u.type === 'harrow').length < K.harrows) {
    const q = first ? mscWarSpot(W, W.x, W.y, 5, 8, Math.random() * 6, Math.PI) : mscWarSpot(W, W.x, W.y, 11, 15, 0, Math.PI), u = q && !mine.some((b) => dist2(b.x, b.y, q[0], q[1]) < 16) && spawnHarrow(q[0], q[1], 0); if (u) u.charge = 1;
  }
  const old = (S.bruin || []).filter((q) => dist2(q.x, q.y, W.x, W.y) < sq(14)); // (the ruins still burn)
  for (let n = first ? K.fires * 5 : K.fires; n > 0 && old.length; n--) { const q = old[Math.floor(Math.random() * old.length)]; addFx('fire', q.x + 0.2 + Math.random() * 0.6, q.y + 0.2 + Math.random() * 0.6, { r: 0.3 + Math.random() * 0.25, life: 5 + Math.random() * 3, seed: Math.floor(Math.random() * 97) }); }
  if (K.missile && S.time >= W.shot) {
    W.shot = S.time + K.missile * (0.5 + Math.random()); const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * MSCWAR.r, x1 = W.x + Math.cos(a) * d, y1 = W.y + Math.sin(a) * d, b = getE(W.id);
    if (dist2(x1, y1, b.x, b.y) > 9) S.missiles.push({ owner: 1, from: 0, target: 0, t: 0, dur: 2.6, x0: x1 + Math.cos(from) * 20 + Math.random() * 6 - 3, y0: y1 + Math.sin(from) * 20, x1, y1 });
  }
}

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
  if (!MSC.cur || !MSC.cur.e) return 1.5; if (MSC.show.war) mscWar(MSC.show); return S.winner >= 0 || MSC.cur.t > MSCENE.most ? 0 : 1; // (as long as nothing can follow it: a colony that has grown for twenty minutes more stands still)
}

/** (startDemo) The menu is open: a scene, please. A game stands in for it in S till it is there (never drawn, unless no scene can be opened: then it is the backdrop). */
function menuSceneStart() {
  menuSceneOff(true); MSC.tries = 0; MSC.miss.clear(); if (!MENU_SCENES.length || typeof fetch !== 'function' || typeof DecompressionStream !== 'function') return false;
  MSC.keep = !!R.map && _drawAt > 0;
  demoGame(); MSC.S = S; MSC.cur = null; mscPhase('wait'); if (!MSC.keep) mscCanvas('veil');
  return true;
}
/** (enterGame) The menu is left, or its backdrop begins again: whatever was under way stops here, and all is as a game expects it. */
function menuSceneOff(again) {
  mscDropJob(); if (MSC.bake) { MSC.bake.return(); MSC.bake = null; } if (!again) { if (S) artQuietSort(mscWanted(true)); if (MSC.phase) mscSweep(); }
  if (MSC.phase) { mscLookOff(); mscCanvas(''); R.dirty = true; for (const n in TOD.sets) if (TOD.sets[n].asked && !again) todDropSet(n); } // (the time of day's pictures: from here on all of them)
  MSC.S = MSC.cur = MSC.show = MSC.warm = MSC.lit = null; MSC.gone = -1; mscPhase('');
}
/** No scene can be opened: the backdrop is a game played from its start, as it always was. */
function mscOldWay() { mscDropJob(); MSC.show = null; MSC.cur = { e: null, t: 0 }; mscPhase('on'); mscLookOff(); mscCanvas(''); demoPlay(); MSC.S = S; }

/** Once a frame, before all else: `dt` seconds since the last. */
function menuSceneTick(dt) {
  if (!MSC.phase) { if (ARTQ.q.length && artPending() <= ARTQ.keys.size) artQuietNext(); return; } if (UI.inGame || S !== MSC.S) { menuSceneOff(); return; } // (another game has come into S)
  const cov = mscCovered(); if (!cov) { MSC.t += dt; if (MSC.gone >= 0) MSC.gone += dt; } MSC.n++;
  if (!cov && artPending() <= ARTQ.keys.size) artQuietNext(); // (one picture at a time, and only when no other is on its way)
  const J = MSC.job, e = MSC.show;
  switch (MSC.phase) {
    case 'wait': // (its file on its way, and unpacked)
      if (cov) return;
      if (!J) { // (with no line, and at the last tries: one seen before, which the installed game has kept)
        const seen = mscSeen(), first = !seen.length || mscSaver(), had = navigator.onLine === false || MSC.tries >= MSCENE.tries - 2 ? MENU_SCENES.filter((e) => seen.includes(e.id)) : [];
        const q = MSC.tries >= MSCENE.tries ? null : had.length && mscPick(had, seen.slice(-1)) || mscPick(MENU_SCENES, seen, first); MSC.tries++; if (q) MSC.job = mscMake(q); else mscOldWay(); return;
      }
      if (mscWork(J)) { mscLitSoon(J); mscSwap(); return; }
      if (J.at === 'lost') { mscLost(J); MSC.job = null; } else if (MSC.t > MSCENE.wait && J.at === 'get') mscOldWay();
      return;
    case 'bake': { // (its map laid out: what is painted at once, a few rows a frame)
      if (cov || _bakeHold) return; if (!landNew() && !MSC.bake && MSC.t < MSCENE.pics && !(mscSetsIn() && !mscWaits(MSC.job.need))) return;
      const till = performance.now() + MSCENE.step; if (!MSC.bake) { mscCam(e, 0); MSC.bake = bakeSteps(); }
      do { if (MSC.bake.next().done) { MSC.bake = null; mscPhase('paint'); break; } } while (performance.now() < till); // (the old picture is fading meanwhile: mscSwap)
      return;
    }
    case 'paint': // (landMenu paints what is in view, a little a frame)
      if (LANDR.back || cov || !mscGlow(performance.now() + MSCENE.step)) return; MSC.warm = null; mscPhase('warm'); return;
    case 'warm': { // (drawn once out of sight, a piece a frame)
      if (cov || MSC.t < MSCENE.pics && (J.litLeft > 0 || !MSC.keep && mscBare())) return; if (!mscWarm()) return; if (MSC.keep && MSC.gone < 0) mscGoes(); mscPhase(MSC.keep ? 'out' : 'seat'); return;
    }
    case 'out': if (MSC.gone >= MSCENE.fade || mscStill()) mscPhase('seat'); return; // (the old picture is gone, too)
    case 'seat': // (and in its place, still out of sight)
      if (MSC.n < 3 || cov) return; MSC.warm = null; MSC.cur = { e, raw: J.raw, t: 0 }; MSC.job = null; MSC.gone = -1; MSC.fails = MSC.tries = 0; MSC.miss.clear(); mscMark(e); mscCanvas(MSC.keep ? 'on' : mscStill() ? 'cut' : ''); MSC.keep = true; mscPhase('in'); return;
    case 'in': if (MSC.t < MSCENE.fade) return; mscCanvas(''); mscPhase('on'); mscLetGo(); return;
    case 'on': if (!cov) { if (e) mscGlow(performance.now() + 2); mscNext(); }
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
/** The old picture begins to fade. */
function mscGoes() { mscCanvas('off'); MSC.gone = 0; }
/** The first scene's own light, sent for at once. */
function mscLitSoon(J) { mscWith(J.S, () => mscLit(J, true)); }
/** Job J came to nothing: its file can't be read (never tried again), or it didn't come (the line may be down for a moment: the next try is a while off, and of another). */
function mscLost(J) { if (J.raw) { MSC.bad.add(J.e.id); return; } MSC.miss.add(J.e.id); if (MSC.miss.size >= MENU_SCENES.length - 1) MSC.miss.clear(); MSC.hold = performance.now() + 1000 * Math.min(600, MSCENE.again * 4 ** MSC.fails); MSC.fails++; }
/** The scene that is ready takes over: its game goes into S. The canvas keeps the last picture till its map is painted. */
function mscSwap() {
  const J = MSC.job; mscLookOff(); if (MSC.keep && !mscStill()) mscGoes(); S = MSC.S = J.S; MSC.lit = J.lit; for (const n in J.lit || {}) mscLitIn(n, TOD.sets[n]); mscSweep(); // (it fades from here on: the traffic on it has stopped, and what is made next takes a moment)
  J.S = null; MSC.show = J.e; _demoWarm = 0; TOD.dayHold = false;
  mscLook(J.e, 0); if (typeof followStop === 'function') followStop(); mscCam(J.e, 0);
  ARTQ.dirs = J.pics ? mscSets().map((x) => x[0]) : []; // (what its drawing asks for only now, a wreck or bones in view, joins the line too)
  if (!J.pics) { artQuietSort(mscWanted()); J.need = mscBiomes(J.e).map((b) => artBiome(b)); J.need.forEach(mscClaim); for (const x of mscSets()) x[1](); if (landNew()) landMapWant(); else applyBiome(); }
  mscPhase('bake');
}
/** While a scene shows: the next one is made ready, and when this one's time is up and it is, it comes. */
function mscNext() {
  const c = MSC.cur, J = MSC.job; if (mscStill()) return;
  if (!J) {
    if (c.t < MSCENE.settle || artPending()) return;
    if (c.raw && (c.t > MSCENE.most || S.winner >= 0)) { MSC.job = mscMake(c.e, c.raw); MSC.job.pics = true; c.t = MSCENE.stay; return; } // (nothing has followed it for long, or its war is over: it starts again)
    if (performance.now() < MSC.hold || navigator.onLine === false || mscSaver() || MSC.bad.size > 2) return; const e = mscPick(); if (!e || c.e && e.id === c.e.id) return; ARTQ.dirs = mscSets().map((x) => x[0]); MSC.job = mscMake(e); return; // (dirs: what this one's drawing asks for from now on waits its turn as well, the first scene's too)
  }
  if (J.at === 'lost') { mscLost(J); MSC.job = null; return; }
  if (!mscWork(J)) return;
  if (!J.pics) { mscPictures(J); return; }
  if (!J.lit) { mscWith(J.S, () => artQuiet(() => mscLit(J))); return; } // (one opened afresh)
  if (c.t >= (c.e ? MSCENE.stay : MSCENE.again) && !ARTQ.q.length && !ARTQ.busy && !ARTQ.keys.size && mscWith(J.S, mscSetsIn)) mscSwap();
}
/** (demoCamera) The camera of the scene on the screen; false: it is not a scene's. */
function menuSceneCamera(dt) {
  if (!menuSceneOn()) return false; if (!MSC.show) { if (MSC.phase !== 'on') return true; if (MSC.cur && !mscCovered()) MSC.cur.t += dt; return false; } // (the old way's game: a scene follows it, too, once one can be had)
  const c = MSC.cur, run = (MSC.phase === 'in' || MSC.phase === 'on') && !mscCovered();
  if (run && c) c.t += dt; const t = c && c.e === MSC.show && (MSC.phase === 'in' || MSC.phase === 'on') ? c.t : 0; mscLook(MSC.show, t); mscCam(MSC.show, t); return true;
}

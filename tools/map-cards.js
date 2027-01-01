'use strict';
/*
 * The pictures on the special maps' cards in the map picker (art/maps/<name>.webp, 800 x 450, at most 60 KB each): one photograph
 * of each, all real game, taken in photo mode at the place and the hour in CARDS below, with the robots and buildings a row sets
 * out. Take a map's again when its look changes, and look at every picture.
 *
 *   node tools/map-cards.js [name,name...] [--out dir] [--root work copy] [--png]
 *       name     which of CARDS (without: all of them)
 *       --out    where they go (art/maps)
 *       --root   the work copy whose game is photographed (this one)
 *       --png    also the full 1600 x 900 picture beside it, to look at closely
 *       --row '{"x":20,"y":30}'  tries other values for the row, without changing it here
 *
 * All of them take about ten minutes: name a few at a time. Made with playwright and its own browser, opened from the file, no server.
 */
const { chromium } = require('playwright');
const path = require('node:path'), fs = require('node:fs');
const W = 1600, H = 900, CARD = [800, 450], MOST = 60000;

/*
 * map: the map type's name (SHAPE_PRESETS); seed, size, biome, players: as in Custom Game; x, y: the middle of the picture and wide:
 * how many tiles across it is; hour: seconds into the 12-minute day (0 dawn, 120 full day, 330 golden hour, 430 dusk, 500
 * nightfall, 600 night, 700 first light); grow: seconds the computer plays both colonies first; set: what is put there for the
 * picture, run in the page with the helpers of kit() below; time: the game's clock for the picture; play: seconds the game goes on
 * after that; run: seconds of drawing before the shutter (water, smoke, light); last: run in the page just before the shutter.
 * scene: a game saved for the main menu (art/menu/<scene>.gz) in place of a new one: a colony already built.
 * A row's set may point the picture itself: window.CARD_AT = [x, y].
 */
const CARDS = {
  // Underwater
  'gray-sound': { map: 'The Gray Sound', x: 20.5, y: 53, wide: 29, run: 3, set: () => {
    camp(0, 20, 59, 4, ['smelter', '', 'foundry', 'fab']); crew('warbot', 12, 45.5, 8, { cols: 2, gap: 1.1, face: -Math.PI / 2 }); crew('truck', 13, 51.5, 1, { face: -Math.PI / 2 });
    crew('pike', 24, 47.5, 1, { rag: 0, face: -0.3, more: { alt: 1, torp: 4 } }); crew('pike', 28.5, 46, 1, { rag: 0, face: -0.25, more: { alt: 1, torp: 4 } });
  } },
  'under-the-ice': { map: 'Under the Ice', x: 24, y: 33, wide: 26, run: 3, set: () => {
    const d = put('pdome', 29, 29); seaUp(d); camp(0, 27, 30, 5, ['smelter', 'fab', '', 'foundry', 'generator']);
    crew('warbot', 21.5, 33.5, 8, { cols: 4, gap: 0.9, face: 0.6 }); crew('pike', 17, 30, 1, { rag: 0, face: 0.5, more: { alt: 1, torp: 4 } });
  } },
  'the-sunlit-reef': { map: 'The Sunlit Reef', x: 25, y: 25, wide: 26, run: 3, time: 480, set: () => {
    camp(0, 7, 24, 5, ['smelter', '', 'fab']); crew('pike', 24.5, 21.5, 2, { cols: 1, gap: 2, rag: 0.1, face: 0.25, more: { alt: 1, torp: 6 } }); crew('warbot', 19, 35.6, 6, { cols: 3, gap: 0.9, face: 0.3 });
  }, last: async () => { // (the whale shark and two manta rays, where the picture needs them)
    const L = REEF_LIFE, o = { w: 0, v: 0.6, ph: 0.1, pace: 1, size: 1, to: null, till: 0, scare: 0, fa: 0, lead: null };
    const put = () => { L.whale = { ...o, x: 32.6, y: 27.4, a: -1.25, to: [36, -9] }; L.mantas = [{ ...o, x: 19.2, y: 21.6, a: -0.6 }, { ...o, x: 17.4, y: 28.6, a: -0.9, size: 0.86, ph: 0.6 }]; };
    reefLifeStart(LIFE.k); for (let k = 0; k < 40; k++) reefLifeTick(0.05); put(); tick(16); await new Promise((r) => setTimeout(r, 3000)); put(); // (their pictures load first)
  } },
  // Underground
  'geode': { map: 'The Geode', x: 34, y: 50.5, wide: 23, run: 2, set: () => {
    camp(0, 27, 50, 8, ['smelter', '', 'fab', '', 'foundry', 'lab']); crew('warbot', 39.6, 51.2, 4, { cols: 2, face: Math.PI }); crew('worker', 38.4, 47.4, 1, { face: 2 });
  } },
  'the-hollow': { map: 'The Hollow', x: 22.5, y: 56.8, wide: 28, run: 2, set: () => {
    camp(0, 18, 62, 5, ['smelter', 'foundry', '', 'fab'], ['generator', '', 'charger', 'depot']); camp(0, 24, 62, 5, ['', 'lab', '', 'barracks'], ['generator', 'outpost']);
    crew('warbot', 22, 52.6, 8, { cols: 4, face: -Math.PI / 2 });
  } },
  'blackrock': { map: 'Blackrock', scene: 'blackrock', x: 40.5, y: 194, wide: 22, run: 2, set: () => {
    for (const c of S.ug.c) { c.kn[0] = 3; c.op = 1; }
    for (const [x, y] of [[38, 188], [39, 187], [39, 190], [40, 190], [39, 188], [38, 189], [33, 194], [34, 194], [31, 193]]) { const t = tIdx(x, y); if (S.terrain[t] === T_GROUND && !S.bAt[t] && !S.road[t] && !S.res[t]) { clearDecor(t); S.res[t] = R_STALK; S.amt[t] = RES[R_STALK].amount; S.brock.grove.push(t); } }
    for (const u of S.bots) if (u.y > 190.6 && u.y < 199 && u.x < 46 && u.x > 30) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); // (room for the army)
    crew('bombtruck', 36.9, 193.5, 1, { rag: 0, face: 2.36 }); crew('tunneler', 43.1, 193.8, 1, { rag: 0, face: 2.75 });
    crew('warbot', 44.9, 195.2, 6, { cols: 3, gap: 0.9, face: 2.9 }); crew('bulwark', 33.8, 195.8, 1, { rag: 0, face: 2.5 });
  } },
  'hollowgate': { map: 'Hollowgate', biome: 'jungle', x: 38.2, y: 38, wide: 20.6, hour: 209, run: 2, set: () => {
    road([39, 32], [39, 43]); for (const y of [34, 37.4, 41]) crew('truck', 39.7, y, 1, { rag: 0, face: -Math.PI / 2 }); crew('hauler', 39.3, 35.6, 2, { cols: 1, gap: 3.4, rag: 0, face: Math.PI / 2 });
    camp(0, 34, 43, 10, ['mine', 'smelter', '', 'foundry', '', '', 'fab', '', 'outpost'], ['generator', '', 'mine']); camp(0, 36, 33, 8, ['farm', '', '', '', 'outpost', 'farm'], ['', 'depot']);
  } },
  // Space
  'the-ring': { map: 'The Ring', biome: 'lunar', x: 23, y: 60.5, wide: 26, hour: 209, run: 2, set: () => {
    span('viaduct', 20, 62, 20, 57); road([20, 62], [20, 65]); road([20, 57], [20, 55]); camp(0, 16, 65, 10, ['smelter', 'foundry', '', 'lab', '', 'fab', 'generator', 'armory'], ['depot', '', '', '', 'charger', 'barracks']); put('outpost', 21, 55); put('mine', 19, 55);
    crew('truck', 20.2, 60.6, 1, { rag: 0, face: -Math.PI / 2 }); crew('truck', 20.8, 58.6, 1, { rag: 0, face: Math.PI / 2 }); crew('shuttle', 27.6, 58.6, 1, { rag: 0, face: -0.6, more: { alt: 1 } });
  } },
  'orbital-platforms': { map: 'Orbital platforms', biome: 'lunar', x: 33.2, y: 30, wide: 20, hour: 209, run: 0.5, set: () => {
    const k = S.orb.br.findIndex((B) => B.x0 > 29 && B.x0 < 36 && B.y0 > 26 && B.y0 < 36); orbFlip(k, true); S.orb.br[k].mv = 2; S.orb.br[k].t0 = S.time - 1.4;
    crew('warbot', 27.6, 28.4, 8, { cols: 2, gap: 1.05 }); crew('bulwark', 29.6, 28.7, 3, { cols: 1, gap: 1.1 }); crew('warbot', 38.2, 28.4, 8, { p: 1, cols: 2, gap: 1.05, face: Math.PI }); put('outpost', 25, 27); put('turret', 29, 33); put('turret', 38, 33, 1);
  } },
  'the-graveyard': { map: 'The Graveyard', biome: 'lunar', x: 32.5, y: 50.5, wide: 30, hour: 209, run: 2, set: () => {
    tow('salvage', 42.2, 45.5, -2.9); tow('salvage', 33.5, 49.5, -2.2); camp(0, 34, 43, 6, ['outpost', '', 'fab', 'launchpad'], ['generator', '', 'turret']); crew('warbot', 26, 45, 6, { cols: 3, face: -0.4 });
  } },
  'the-void-fleet': { map: 'The Void Fleet', biome: 'lunar', x: 27, y: 60.5, wide: 36, hour: 209, run: 0.4, set: () => {
    crew('line', 19, 55.5, 1, { rag: 0, face: -1.45, more: { alt: 1 } }); crew('line', 28.5, 56, 1, { rag: 0, face: -1.2, more: { alt: 1 } }); crew('line', 34, 51.5, 1, { p: 1, rag: 0, face: 1.9, more: { alt: 1 } });
    for (const [x, y] of [[25.6, 51.5], [27.4, 50.6], [21.4, 51.2]]) crew('gunship', x, y, 1, { rag: 0, face: -0.6, more: { alt: 1 } }); for (const [x, y] of [[31, 50.4], [37, 55]]) crew('gunship', x, y, 1, { p: 1, rag: 0, face: 2.4, more: { alt: 1 } });
  } },
  // On the surface
  'the-giant-forest': { map: 'The Giant Forest', biome: 'jungle', x: 30, y: 34, wide: 28, hour: 209, run: 2, set: () => {
    let best = null; // (the tree whose trunk reaches over the ravine nearest the middle of the picture)
    S.forest.trees.forEach(([x, y], k) => { for (let n = 0; n < 64; n++) { const a = n * Math.PI / 32, l = woodLine(k, a), g = l.map((t) => S.terrain[t]), c = g.indexOf(T_CHASM); if (c < 1 || g[g.length - 1] === T_CHASM || g[0] !== T_GROUND) continue; const m = l[c], d = Math.hypot(m % S.W - 30, ((m / S.W) | 0) - 34) + Math.abs(Math.abs(Math.sin(a)) - 0.9) * 4; if (!best || d < best.d) best = { d, k, a, x, y }; } });
    woodFall(((S.forest.a[best.k] = best.a), (S.forest.st[best.k] = 1), (S.forest.by[best.k] = 0), best.k)); S.fx.length = 0; S.forest.t[best.k] = -60;
    for (let n = 0; n < 6; n++) crew('warbot', best.x + Math.cos(best.a) * (2.6 + n * 0.9), best.y + Math.sin(best.a) * (2.6 + n * 0.9), 1, { rag: 0.05, face: best.a });
    crew('warbot', best.x - 0.9, best.y - 3.4, 6, { cols: 3, gap: 1, face: Math.PI / 2 });
    window.CARD_AT = [best.x + Math.cos(best.a) * 5, best.y + Math.sin(best.a) * 5];
  } },
  'the-dam': { map: 'The Dam', biome: 'autumn', x: 20, y: 50, wide: 19, hour: 209, run: 2, play: 6, set: () => {
    camp(0, 11, 54, 18, ['', 'mine', '', 'smelter', '', '', '', '', '', '', '', '', 'lab', '', 'generator', 'outpost']); crew('warbot', 26.5, 46.5, 6, { p: 1, cols: 2, gap: 1, face: Math.PI });
    const k = S.dam.d.findIndex((d) => d.y0 > 40); damBreak(S.dam.d[k], k, 1);
  } },
  'the-walking-factory': { map: 'The Walking Factory', biome: 'desert', x: 20.4, y: 18.4, wide: 16, hour: 330, run: 1.5, set: () => {
    const w = S.walker; Object.assign(w, { owner: 0, ph: 2, a: -Math.PI / 2, dir: 1, prog: 1 }); walkerMove(w, 0.03); w.od = 2.35;
    crew('warbot', w.x - 0.9, w.y - 0.9, 6, { cols: 3, gap: 0.9 }); crew('warbot', w.x + 4.6, w.y - 1.2, 4, { cols: 2, gap: 1.2 }); crew('warbot', w.x - 6.4, w.y - 1.2, 6, { cols: 2, gap: 1.1 });
  } },
  'passenger-town': { map: 'Passenger Town', biome: 'savanna', players: 4, x: 33, y: 33.5, wide: 24, hour: 470, play: 0.8, run: 0.2, set: () => {
    crew('warbot', 27.6, 36, 8, { cols: 2, gap: 1.1, face: -Math.PI / 2 }); crew('worker', 31, 38.6, 3, { gap: 1, face: Math.PI }); crew('warbot', 38.2, 28, 6, { p: 1, cols: 2, gap: 1.1, face: Math.PI / 2 });
  } },
  'the-redoubt': { map: 'The Redoubt', biome: 'savanna', x: 29, y: 41.5, wide: 35, hour: 209, play: 0.8, run: 0.2, set: () => {
    camp(0, 23, 43, 13, ['smelter', 'foundry', '', 'fab', '', '', '', 'lab', 'armory', '', 'barracks', 'generator'], ['generator', 'depot', '', 'charger', '', 'mine', '', 'farm', '', 'refinery']); road([23, 43], [22, 43], [22, 46]); road([35, 43], [36, 43], [36, 45]);
    for (const [x, y] of [[20, 45], [23, 48], [25, 50], [38, 45], [35, 48], [33, 50], [21, 36], [23, 32], [37, 36], [35, 31]]) put('bunker', x, y); for (const [x, y] of [[24, 46], [34, 46], [24, 34], [34, 34]]) put('mortar', x, y);
    crew('warbot', 21.6, 47, 4, { cols: 2, face: 2.4 }); crew('warbot', 36.4, 47, 4, { cols: 2, face: 0.8 }); crew('warbot', 16.6, 48.8, 10, { p: 1, cols: 3, gap: 1, face: -0.8 }); crew('warbot', 38.4, 48.8, 8, { p: 1, cols: 3, gap: 1, face: -2.3 });
  } },
  'the-hard-crossing': { map: 'The Hard Crossing', biome: 'polar', x: 22.7, y: 29.2, wide: 18.6, hour: 120, run: 2, set: () => {
    Object.assign(S.sn, { w: 1, n: 1, next: S.time + 200 }); setFrozen(true);
    crew('warbot', 22, 28, 12, { cols: 4, gap: 1.2, face: -Math.PI / 2 }); crew('bulwark', 23, 26.6, 3, { cols: 3, gap: 1.2, face: -Math.PI / 2 }); camp(0, 21, 35, 7, ['outpost', '', 'depot', '', 'mortar']); for (const x of [23, 26]) put('turret', x, 24, 1);
  } },
  'high-relay': { map: 'High Relay', biome: 'polar', x: 24, y: 37, wide: 21, hour: 120, run: 2, set: () => {
    put('outpost', 22, 35); put('mortar', 21, 37); put('mortar', 26, 37); put('turret', 24, 38); put('bunker', 22, 38); crew('warbot', 25, 35.5, 4, { cols: 2, face: Math.PI / 2 });
    for (const [x, y, f] of [[27.5, 44.6, -1.57], [27.5, 43.5, -1.57], [27.4, 42.4, -1.57], [27.3, 41.3, -1.7], [26.3, 40.6, 3.14], [25.1, 40.6, 3.14], [23.9, 40.6, 3.14], [22.7, 40.6, 3.14], [21.6, 40.5, 3.3], [20.6, 39.6, -1.57]]) crew('warbot', x, y, 1, { p: 1, rag: 0.06, face: f });
  } },
  'volcano': { map: 'Volcano', biome: 'jungle', x: 22, y: 31.5, wide: 24, hour: 440, run: 0.6, play: 5, set: () => { camp(0, 19, 37, 7, ['mine', '', 'smelter', '', '', 'mine'], ['', 'depot', '', 'outpost']); startEruption(S.volcano); } },
  'tidal-flats': { map: 'Tidal flats', biome: 'tropical', x: 34, y: 38.6, wide: 19, hour: 209, run: 2, set: () => {
    for (let n = 0; n < 14; n++) { const k = n >> 1, a = n % 2 ? 0.42 : -0.42; crew('warbot', 30.6 + k * 1.05 + a * 0.6, 42.4 - k * 0.8 + a * 0.8, 1, { rag: 0.08, face: -0.65 }); } put('outpost', 27, 42); put('port', 27, 40);
  } },
  'the-salt-mirror': { map: 'The Salt Mirror', x: 24.6, y: 45.3, wide: 15.5, hour: 209, run: 2, set: () => {
    trek(crew('warbot', 0, 0, 9, { cols: 3 }), 1, 3, [32.6, 48.4], [29.6, 45.6], [26.4, 43.5], [21.4, 43]);
  } },
  'stormhold': { map: 'Stormhold', x: 21.5, y: 26.2, wide: 25, hour: 452, run: 2, set: () => {
    const h = stiltOf(getE(S.players[0].lander).x, getE(S.players[0].lander).y), w = S.stilt.cw;
    for (const [c, k] of [[h + 2, 1], [h + 3, 1], [h + 4, 2], [h + 2 + w, 2], [h + 3 + w, 1], [h + 2 - w, 1], [h + 3 - w, 2]]) if (!S.stilt.k[c]) stiltSet(c, k, 0);
    stiltLand(); camp(0, 9, 29, 14, ['smelter', '', 'foundry', '', 'fab', '', '', '', 'lab'], ['', 'kiln', '', 'charger', '', 'armory', '', '', '', 'rod']); road([20, 28], [20, 22]);
    put('mine', 19, 24); put('mortar', 25, 25); put('turret', 26, 27); put('tap', 21, 21); put('barracks', 22, 23); crew('warbot', 22.4, 26, 8, { cols: 4, gap: 0.8, face: 0 }); crew('destroyer', 26, 31, 1, { rag: 0, face: -0.5 });
    Object.assign(S.stilt.wv, { dir: 1, said: 1, at: S.time - (S.W - 30) / STILT.wave.speed }); // (a wave from the east, just past the deck in front)
  } },
  'emerald-caldera': { map: 'Emerald Caldera', seed: 7, size: 2, x: 52.5, y: 41, wide: 45, hour: 209, play: 26, run: 2, set: () => {
    const G = S.cald; G.tube = 0; G.ph = 'warn'; G.at = S.time; for (const v of G.vents.slice(0, 6)) put('thermal', v % S.W, (v / S.W) | 0); crew('warbot', 53, 46.5, 6, { cols: 3, gap: 0.9, face: -0.6 });
  } },
  // On its own
  'ithaca-i': { map: 'Ithaca I', size: 5, rich: 0, x: 100, y: 50, wide: 177.7, hour: 209, run: 2 },
};

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const root = path.resolve(opt('root', path.join(__dirname, '..'))), out = path.resolve(opt('out', path.join(__dirname, '..', 'art', 'maps')));
const names = argv[0] && !argv[0].startsWith('--') ? argv[0].split(',') : Object.keys(CARDS).filter((k) => k !== 'the-walking-factory'), over = JSON.parse(opt('row', '{}')); // (The Walking Factory is out of the game: its row and picture wait here)
fs.mkdirSync(out, { recursive: true });

/** What runs in the page: the game's own functions, a frame at a time, so that a picture comes out the same again. */
function kit() {
  window.BOTFALL_NO_SW = true;
  try { localStorage.setItem('terrafall.graphics', 'high'); localStorage.setItem('terrafall.welcomed', '1'); localStorage.setItem('botfall.weather', '0'); localStorage.setItem('botfall.daynight', '1'); localStorage.setItem('botfall.audio', JSON.stringify({ master: 0, music: 0, sfx: 0 })); } catch (e) { /* no storage */ }
  document.addEventListener('DOMContentLoaded', () => { startDemo = () => {}; }); // (no game behind the menu)
  // The frame clock is ours: tick(ms) shows the next frame that many ms on. And Math.random is for looks only in the game (the animals,
  // the smoke): seeded, it comes out the same again.
  let q = [], now = 1000, a = 1;
  window.requestAnimationFrame = (f) => { q.push(f); return q.length; };
  window.tick = (ms) => { now += ms; const r = q; q = []; for (const f of r) f(now); };
  const real = Math.random;
  window.dice = (n) => { a = n | 0; Math.random = n ? () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } : real; };
  /** The planet of row m, landed on, with nothing over it. */
  window.land = (m) => { window.CARD_AT = null;
    startNewGame({ seed: m.seed ?? 21, difficulty: 'normal', mode: 'versus', size: m.size ?? 1, rough: m.rough ?? DEFAULT_ROUGH, rich: m.rich ?? DEFAULT_RICH, shape: SHAPE_PRESETS.findIndex((s) => s.name.replace('Grey', 'Gray') === m.map),
      nuke: false, mega: false, biome: m.biome || 'desert', players: m.players || 2, style: 'balanced', murmur: m.murmur || 'off', victory: m.victory || 'capture', scars: 'off', caves: false, autoplay: !!m.grow });
    if (UI.briefing) closeBriefing();
    photoEnter(); UI.paused = true; document.getElementById('photo-bar').hidden = true;
    window.watchFrameRate = () => {}; if (R.budget) { R.budget = 0; resizeRender(); } // (always the full resolution, however slow the frames come)
    clampCam = () => {}; drawPostHold = () => {}; CanvasRenderingContext2D.prototype.fillText = CanvasRenderingContext2D.prototype.strokeText = () => {}; // (no names, no rings: the place alone)
  };
  window.play = (s) => { for (let k = 0, n = Math.round(s / SIM_STEP); k < n; k++) simStep(SIM_STEP); };
  /** A finished building of player p's; more: fields set on it. */
  window.put = (type, x, y, p = 0, more) => { const t = tIdx(x, y); if (S.bAt[t]) return getE(S.bAt[t]); S.res[t] = 0; S.terrain[t] = T_GROUND; const b = addBuilding(p, type, x, y, true); b.staff = 1; return Object.assign(b, more); };
  /** Robots of player p's in rows of `cols`, the first at (x, y), `gap` tiles apart, all facing `face` (0 east, a quarter turn = PI / 2 south); they stay where they are. */
  window.crew = (type, x, y, n = 1, o = {}) => {
    const l = [], { p = 0, cols = n, gap = 0.8, face = 0, rag = 0.18 } = o;
    for (let k = 0; k < n; k++) {
      const u = addBot(p, type, x + (k % cols) * gap - 0.5 + (Math.random() - 0.5) * rag * 2, y + Math.floor(k / cols) * gap - 0.5 + (Math.random() - 0.5) * rag * 2);
      u.face = face + (Math.random() - 0.5) * rag; u.hold = 1; u.task = { type: 'hold', x: u.x, y: u.y }; if (o.more) Object.assign(u, o.more); l.push(u);
    }
    return l;
  };
  /** The robots l walk the curve through pts, `cols` side by side and `gap` tiles apart, and stop at its end: on The Salt Mirror that lays their trails. */
  window.trek = (l, gap, cols, ...pts) => {
    const [a, b] = pts, at = [[2 * a[0] - b[0], 2 * a[1] - b[1]], ...pts, pts[pts.length - 1]], line = [];
    for (let k = 1; k < at.length - 2; k++) for (let n = 0; n < 40; n++) { const t = n / 40, c = (i) => 0.5 * (2 * at[k][i] + (at[k + 1][i] - at[k - 1][i]) * t + (2 * at[k - 1][i] - 5 * at[k][i] + 4 * at[k + 1][i] - at[k + 2][i]) * t * t + (3 * at[k][i] - at[k - 1][i] - 3 * at[k + 1][i] + at[k + 2][i]) * t * t * t); line.push([c(0), c(1)]); }
    const far = [0]; for (let k = 1; k < line.length; k++) far.push(far[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
    const on = (d) => { let k = 1; while (k < far.length - 1 && far[k] < d) k++; const p = line[k - 1], q = line[k], m = far[k] - far[k - 1], f = (d - far[k - 1]) / m; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, Math.atan2(q[1] - p[1], q[0] - p[0])]; }, end = far[far.length - 1];
    const off = l.map((u, k) => [Math.floor(k / cols) * gap + Math.random() * 0.3, ((k % cols) - (cols - 1) / 2) * gap + (Math.random() - 0.5) * 0.25]);
    for (let d = 0; d <= end; d += 0.2) { l.forEach((u, k) => { const [x, y, f] = on(d - off[k][0]); u.x = x - Math.sin(f) * off[k][1]; u.y = y + Math.cos(f) * off[k][1]; u.face = f; Object.assign(u.task, { x: u.x, y: u.y }); }); S.time += 0.16; if (S.salt) saltWalkTick(); }
    return l;
  };
  /** A road of player p's from point to point. */
  window.road = (...pts) => { for (let k = 1; k < pts.length; k++) { let [x, y] = pts[k - 1]; const [x1, y1] = pts[k]; for (;;) { const t = tIdx(x, y); S.res[t] = 0; clearDecor(t); setRoad(x, y, true, 0); if (x === x1 && y === y1) break; if (x !== x1) x += Math.sign(x1 - x); else y += Math.sign(y1 - y); } } };
  /** A corner of player p's colony: a road of n tiles east from (x, y), the buildings `up` along its north side and `down` along its south ('' a gap), a truck and Haulers on it. */
  window.camp = (p, x, y, n, up = [], down = []) => {
    road([x, y], [x + n - 1, y]); up.forEach((b, k) => b && put(b, x + k, y - 1, p)); down.forEach((b, k) => b && put(b, x + k, y + 1, p));
    crew('truck', x + n * 0.3, y + 0.62, 1, { p, rag: 0 }); crew('hauler', x + n * 0.7, y + 0.35, 1, { p, rag: 0, face: Math.PI });
  };
  /** A finished Viaduct or Ropeway of player p's from (ax, ay) to (bx, by). */
  window.span = (type, ax, ay, bx, by, p = 0) => { const b = put(type, ax, ay, p); S.res[tIdx(bx, by)] = 0; if (type === 'viaduct') { b.viaTo = tIdx(bx, by); viaductAcross(b); } else { b.ropeTo = tIdx(bx, by); ropewayAcross(b); } return b; };
  /** A Shuttle at (x, y), facing `face`, with a drifting piece of kind k (salvage, ore, crystal) on its line. */
  window.tow = (k, x, y, face, p = 0) => { const u = crew('shuttle', x, y, 1, { p, rag: 0, face, more: { alt: 1 } })[0], r = S.space.rocks.find((q) => q.k === k && !q.tow && !q.gone); if (r) Object.assign(r, { tow: u.id, x: x - Math.cos(face) * 2.1, y: y - Math.sin(face) * 2.1 }); return u; };
  window.aim = (s) => {
    UI.paused = true;
    TOD.over = s.hour ?? null; R.time = s.clock ?? 100; dice(s.dice || 1);
    if (typeof faunaReset === 'function') faunaReset();
    const [x, y] = window.CARD_AT || [s.x, s.y]; R.cam.x = x; R.cam.y = y; R.cam.z = R.w / s.wide; R.dirty = true;
  };
  /** Frames until the ground is sharp all over the view: its chunks are drawn a few a frame (on a busy computer some frames draw none). Then the moving lava takes the finished ground's shape at once, not a block a frame. */
  window.sharpen = () => {
    let n = -1, k = 0, same = 0; while (k++ < 200 && R.hd && same < 4) { same = R.hd.chunks.size === n ? same + 1 : 0; n = R.hd.chunks.size; tick(1); }
    if (R.land && R.lavaLife && typeof landBlock === 'function') {
      const G = R.land, m = LAVA_CHUNK / 8;
      for (const c of R.lavaLife.chunks) if (c && c.ready !== undefined && !c.full) for (let b = c.r * m; b < (c.r + 1) * m; b++) for (let a = c.c * m; a < (c.c + 1) * m; a++) if (a * 8 < G.W && b * 8 < G.H && !G.blocks.has(b * 4096 + a)) landBlock(a, b);
      tick(1);
    }
    return k;
  };
}

(async () => {
  const t0 = Date.now(), say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--disable-dev-shm-usage'], timeout: 120000 });
  try {
    const p = await (await b.newContext({ viewport: { width: W, height: H } })).newPage(); p.setDefaultTimeout(300000);
    p.on('pageerror', (e) => say('PAGE ERROR', e.message.slice(0, 300)));
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) say('console:', m.text().slice(0, 300)); });
    await p.addInitScript(kit);
    await p.goto('file://' + path.join(root, 'index.html'), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { polling: 300 });
    let left = 0; p.on('request', () => left++); p.on('requestfinished', () => left--); p.on('requestfailed', () => left--);
    /** Frames until every picture is in: the ones the game counts (artPending), and the maps' own, asked for once the map is seen. */
    const settle = async () => { for (let still = 0; still < 3;) { still = await p.evaluate(() => { tick(5); return artPending(); }) || left > 0 ? 0 : still + 1; await p.waitForTimeout(200); } };
    let on = '';
    for (const name of names) {
      if (!CARDS[name]) { say('no row for', name); continue; }
      const { set, last, ...plain } = CARDS[name], s = { ...plain, ...over }, map = JSON.stringify([s.map, s.seed, s.size, s.biome, s.players, s.grow, s.scene, String(set)]);
      if (map !== on) {
        on = map; await p.evaluate((m) => { dice(1); land(m); }, s);
        if (s.scene) await p.evaluate((t) => { deserializeGame(t); photoEnter(); UI.paused = true; document.getElementById('photo-bar').hidden = true; }, require('./menu-scenes.js').read(s.scene));
        for (let left = s.grow || 0; left > 0; left -= 20) await p.evaluate((n) => play(n), Math.min(20, left));
      }
      if (set) await p.evaluate(`(${set})()`);
      if (s.play) await p.evaluate((n) => play(n), s.play);
      if (s.time != null) await p.evaluate((t) => { S.time = t; }, s.time);
      await p.evaluate((q) => { aim(q); tick(16); tick(16); }, s); await settle();
      await p.evaluate((q) => { bakeMap(); aim(q); sharpen(); aim(q); }, s); await settle();
      for (let k = 0, n = Math.max(2, Math.round((s.run ?? 2) * 15)); k < n; k += 5) await p.evaluate(() => { for (let i = 0; i < 5; i++) tick(1000 / 15); });
      if (last) await p.evaluate(`(${last})()`);
      await p.evaluate(() => { if (R.land) landSettle(); tick(1); sharpen(); }); // (the ground's work that waits, all of it: a flood's shores, a crater)
      const got = await p.evaluate(([w, h, most, png]) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(R.canvas, 0, 0, w, h);
        let q = 0.92, u = ''; do { u = c.toDataURL('image/webp', q); q -= 0.03; } while (u.length * 0.75 > most - 200 && q > 0.3);
        return { u, q: q + 0.03, png: png ? R.canvas.toDataURL('image/png') : '', at: [S.W, S.H, Math.round(S.time), S.bots.length, S.buildings.length] };
      }, [...CARD, MOST, argv.includes('--png')]);
      const bytes = Buffer.from(got.u.split(',')[1], 'base64'); fs.writeFileSync(path.join(out, name + '.webp'), bytes);
      if (got.png) fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(got.png.split(',')[1], 'base64'));
      say(name, `${(bytes.length / 1024).toFixed(0)} KB, quality ${got.q.toFixed(2)}`, JSON.stringify(got.at));
    }
  } finally { await b.close(); }
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });

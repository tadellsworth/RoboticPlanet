// The region pictures of the Lore guide and the menus' backdrops (art/lore/region-<biome>.webp; regionPic in js/ui.js):
// one photograph of each region, all real game, taken in photo mode at the place, the hour and the weather in SHOTS below.
// Run it again when the ground, the plants or the animals are redrawn, then look at every picture. tools/retake-pictures.js
// does that for these and every other picture that shows the land (it takes its rows and its page's helpers from here).
//
//   node tools/region-shots.js outDir [biome,biome...]
//       the chosen pictures: <outDir>/region-<biome>.png
//   node tools/region-shots.js outDir biome,... --find [--maps 6] [--top 8] [--seed n] [--shapes 'Lakes,Islands']
//       look for new places: for each biome it lays planets of the map types in FIND, scores every patch of open country
//       (FIND's `score`), photographs the best of them at FIND's hours, and writes find-<biome>-<n>.png with its row for SHOTS
//   node tools/region-shots.js outDir --rows rows.json
//       try rows of your own: [{ id, biome, ...a row of SHOTS }]
//
// then, for each:  python3 -c "from PIL import Image; Image.open('region-x.png').convert('RGB').save('art/lore/region-x.webp', quality=70, method=6)"
'use strict';
const { chromium } = require('playwright');
const path = require('node:path'), fs = require('node:fs');
const W = 1280, H = 720, DPR = 1.25; // (the window is W / DPR wide, so the game may zoom in to DPR times its closest 80 px a tile)

/*
 * The chosen pictures. shape: the map type (SHAPE_PRESETS' name); size, rough, rich: as Custom Game's settings (0 up);
 * x, y: the middle of the picture (tiles); z: px a tile; hour: seconds into the 12-minute day (0 dawn, 120 full day, 330
 * golden hour, 430 dusk, 500 nightfall, 600 night, 700 first light); wx: 0 clear, or how heavy the region's own weather
 * is (0 to 1: the game's clock is set to a spell of it that strong); run: seconds the scene runs before the shutter; dice:
 * the seed the animals are placed with; clock: the frame clock at the start (100: where the waves and the cloud shadows are);
 * jets: 1 picks the moment the most geysers in view are up. Swamp and ash are dark ground: by evening light both only go brown.
 */
const SHOTS = {
  desert: { seed: 482, shape: 'Sky islands', size: 3, rough: 4, rich: 0, x: 32.4, y: 22.9, z: 80, hour: 358, wx: 0, run: 2, dice: 5 },
  jungle: { seed: 1419, shape: 'River delta', size: 3, rough: 1, rich: 0, x: 11, y: 61, z: 80, hour: 209, wx: 0, run: 3, dice: 2 },
  polar: { seed: 2328, shape: 'Lakes', size: 3, rough: 2, rich: 0, x: 12.2, y: 50.8, z: 88, hour: 118, wx: 0, run: 3, dice: 12 },
  autumn: { seed: 3391, shape: 'River delta', size: 3, rough: 1, rich: 0, x: 29, y: 59.5, z: 84, hour: 275, wx: 0, run: 2, dice: 2 },
  savanna: { seed: 4461, shape: 'River delta', size: 3, rough: 1, rich: 0, x: 51, y: 73.8, z: 84, hour: 306, wx: 0, run: 2, dice: 5 },
  swamp: { seed: 5329, shape: 'Lakes', size: 3, rough: 1, rich: 0, x: 42, y: 57.5, z: 84, hour: 209, wx: 0, run: 2, dice: 3 },
  volcanic: { seed: 6377, shape: 'Volcano', size: 3, rough: 2, rich: 0, x: 49, y: 32.4, z: 84, hour: 209, wx: 0, run: 2, dice: 1 },
  springs: { seed: 7349, shape: 'Plateaus', size: 3, rough: 2, rich: 0, x: 45.9, y: 32.6, z: 80, hour: 300, wx: 0, run: 3, dice: 5, jets: 1 },
  tropical: { seed: 8178, shape: 'Lakes', size: 3, rough: 1, rich: 0, x: 49, y: 14, z: 72, hour: 209, wx: 0, run: 2, dice: 4, clock: 500 },
  alien: { seed: 9157, shape: 'River delta', size: 3, rough: 1, rich: 0, x: 14.8, y: 57.3, z: 82, hour: 470, wx: 0, run: 2, dice: 2 },
  lunar: { seed: 10398, shape: 'Sky islands', size: 3, rough: 4, rich: 0, x: 34.5, y: 50.4, z: 100, hour: 209, wx: 0, run: 2, dice: 1 },
  seafloor: { seed: 21, shape: 'The Gray Sound', size: 1, rough: 2, rich: 0, x: 19, y: 41, z: 84, hour: 120, wx: 0, run: 3, dice: 3 },
};

/* Where to look for each region, and what makes a good picture of it (see `measure` below for what q holds). */
const FIND = {
  desert: { shapes: ['Grand Canyon', 'Sky islands', 'Standard', 'Crater', 'Rift'], rough: 4, z: 84, hours: [[330, 0], [375, 0]],
    score: (q, bell) => 2.2 * bell(q.step, 0.2, 0.14) + 0.6 * q.lvl + bell(q.rock, 0.1, 0.12) + 5 * q.tree + bell(q.wet, 0.06, 0.1) },
  jungle: { shapes: ['Lakes', 'River delta', 'Standard', 'Grand Canyon'], rough: 1, z: 84, hours: [[209, 0], [300, 0]],
    score: (q, bell) => 6 * Math.min(q.tree, 0.55) + 2 * bell(q.wet, 0.2, 0.16) + bell(q.step, 0.05, 0.08) },
  polar: { shapes: ['Lakes', 'Islands', 'Standard', 'Rift'], rough: 2, z: 84, hours: [[40, 0], [445, 0]],
    score: (q, bell) => 2.4 * bell(q.wet, 0.32, 0.25) + 5 * q.tree + 1.2 * bell(q.step, 0.08, 0.09) + bell(q.rock, 0.05, 0.08) },
  autumn: { shapes: ['Lakes', 'River delta', 'Standard'], rough: 1, z: 84, hours: [[209, 0], [320, 0]],
    score: (q, bell) => 6 * Math.min(q.tree, 0.55) + 2.4 * bell(q.wet, 0.26, 0.18) + 0.6 * bell(q.step, 0.05, 0.08) },
  savanna: { shapes: ['Standard', 'Oases', 'Grand Canyon', 'River delta'], rough: 1, z: 84, hours: [[345, 0], [330, 0]],
    score: (q, bell) => 7 * (q.d[1] + q.d[2] + q.d[6]) + 3 * q.d[3] + 1.6 * bell(q.wet, 0.1, 0.1) + 0.6 * bell(q.step, 0.03, 0.05) - 3 * q.rock },
  swamp: { shapes: ['Lakes', 'River delta', 'Tidal flats', 'Standard'], rough: 1, z: 84, hours: [[209, 0], [209, 0.12]],
    score: (q, bell) => 6 * Math.min(q.tree, 0.5) + 2.4 * bell(q.wet, 0.36, 0.2) },
  volcanic: { shapes: ['Lakes', 'Standard', 'River delta', 'Volcano'], rough: 2, z: 84, hours: [[209, 0], [560, 0]],
    score: (q, bell) => 2.6 * bell(q.lava, 0.24, 0.18) + 8 * q.d[1] + 4 * q.tree + 1.2 * bell(q.step, 0.08, 0.1) },
  springs: { shapes: ['Standard', 'Grand Canyon', 'Lakes', 'Plateaus'], rough: 2, z: 84, hours: [[209, 0], [345, 0]],
    score: (q, bell) => 14 * (q.d[1] + q.d[2] + q.d[3]) + 50 * q.d[4] + 8 * q.d[6] + bell(q.step, 0.08, 0.1) + 1.4 * bell(q.wet, 0.12, 0.1) },
  tropical: { shapes: ['Islands', 'Tidal flats', 'Four Isles', 'Lakes'], rough: 1, z: 84, hours: [[209, 0], [340, 0]],
    score: (q, bell) => 2.6 * bell(q.wet, 0.5, 0.28) + 8 * (q.d[1] + q.d[2]) + 3 * q.tree },
  alien: { shapes: ['Standard', 'Lakes', 'River delta'], rough: 1, z: 84, hours: [[470, 0], [485, 0]],
    score: (q, bell) => 7 * q.tree + 1.8 * bell(q.wet, 0.16, 0.14) + 0.12 * Math.min(6, q.crystal), keep: 'crystal' },
  lunar: { shapes: ['Crater', 'Standard', 'Sky islands', 'Plateaus'], rough: 4, z: 84, hours: [[209, 0], [360, 0]],
    score: (q, bell) => 9 * (q.d[1] + q.d[2]) + 5 * q.d[4] + 1.6 * bell(q.step, 0.12, 0.12) + 1.6 * bell(q.crystal, 5, 5) + 0.4 * q.lvl, keep: 'crystal' },
};
const ALL = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'springs', 'tropical', 'alien', 'lunar', 'seafloor'];

module.exports = { SHOTS, kit };
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const out = argv[0] || '.', only = argv[1] && !argv[1].startsWith('--') ? argv[1].split(',') : null;

/** What runs in the page: the game's own functions, driven a frame at a time so that a picture comes out the same again. */
function kit() {
  window.BOTFALL_NO_SW = true;
  try { localStorage.setItem('terrafall.graphics', 'ultra'); localStorage.setItem('botfall.weather', '1'); localStorage.setItem('botfall.daynight', '1'); } catch (e) { /* no storage */ }
  // The frame clock is ours: tick(ms) shows the next frame that many ms on.
  let q = [], now = 1000;
  window.requestAnimationFrame = (f) => { q.push(f); return q.length; };
  window.tick = (ms) => { now += ms; const r = q; q = []; for (const f of r) f(now); };
  // Math.random is display-only in the game (the animals); seeded, they stand in the same places again.
  let a = 1;
  window.dice = (n) => { a = (n | 0) || 1; };
  const real = Math.random;
  window.diceOn = (on) => { Math.random = on ? () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } : real; };
  const settings = (m) => ({ seed: m.seed, difficulty: 'easy', mode: 'colony', size: m.size ?? 3, rough: m.rough ?? 2, rich: m.rich ?? 0, shape: SHAPE_PRESETS.findIndex((s) => s.name === m.shape),
    nuke: false, mega: false, biome: m.biome, players: 2, style: 'balanced', murmur: 'off', victory: 'capture', scars: 'off', caves: false });
  /** What's in each patch of tw x th tiles of the map laid out for m, nobody's land only. */
  window.measure = (m, tw, th) => {
    newGame(settings(m)); // (laid out, not shown)
    // Pools and crags of a few tiles each (squares, on their own): the pieces of water and of rock, by size.
    const N = S.W * S.H, piece = new Int32Array(N).fill(-1), size = [], wet = (t) => S.terrain[t] === T_WATER;
    for (let t0 = 0; t0 < N; t0++) {
      if (piece[t0] >= 0 || S.terrain[t0] === T_GROUND) continue;
      const k = size.length, q = [t0]; piece[t0] = k;
      for (let h = 0; h < q.length; h++) { const t = q[h], i = t % S.W; for (const u of [i ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W]) if (u >= 0 && u < N && piece[u] < 0 && S.terrain[u] === S.terrain[t0]) { piece[u] = k; q.push(u); } }
      size.push(q.length);
    }
    const all = [], homes = [...(S.posts || []), ...(S.uplinks || []), ...S.buildings];
    for (let y = 3; y + th < S.H - 3; y += 2) for (let x = 3; x + tw < S.W - 3; x += 2) {
      if (homes.some((h) => h && !h.dead && h.x > x - 6 && h.x < x + tw + 6 && h.y > y - 6 && h.y < y + th + 6)) continue;
      const o = { x: x + tw / 2, y: y + th / 2, wet: 0, lava: 0, rock: 0, res: 0, oil: 0, stalk: 0, crystal: 0, step: 0, ramp: 0, fert: 0, tree: 0, d: [0, 0, 0, 0, 0, 0, 0], own: 0, line: 0, bits: 0 }, lv = new Set(), bit = new Set();
      for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
        const t = tIdx(x + i, y + j), r = S.res[t];
        if (S.owner[t] >= 0 || S.road[t]) o.own++;
        if (S.lava && S.lava[t]) o.lava++; else if (S.terrain[t] === T_WATER) o.wet++; else if (S.terrain[t] === T_ROCK) o.rock++; else lv.add(S.elev[t]);
        if (r) { o.res++; if (r === R_OIL) o.oil++; if (r === R_STALK) o.stalk++; if (r === R_CRYSTAL) o.crystal++; }
        if ((i && S.elev[t] !== S.elev[t - 1]) || (j && S.elev[t] !== S.elev[t - S.W])) o.step++;
        if (S.ramp[t]) o.ramp++;
        if (S.fert[t]) o.fert++;
        if (S.decor[t]) { o.tree++; o.d[S.decor[t]]++; }
        if (piece[t] >= 0 && size[piece[t]] < 5) bit.add(piece[t]);
      }
      // The longest straight stretch of shore: a natural one steps and bends.
      for (let j = 1; j < th; j++) for (let i = 0, n = 0; i < tw; i++) { n = wet(tIdx(x + i, y + j)) !== wet(tIdx(x + i, y + j - 1)) ? n + 1 : 0; o.line = Math.max(o.line, n); }
      for (let i = 1; i < tw; i++) for (let j = 0, n = 0; j < th; j++) { n = wet(tIdx(x + i, y + j)) !== wet(tIdx(x + i - 1, y + j)) ? n + 1 : 0; o.line = Math.max(o.line, n); }
      o.bits = bit.size;
      if (o.own) continue;
      const n = tw * th;
      for (const k of ['wet', 'lava', 'rock', 'step', 'tree']) o[k] /= n;
      o.d = o.d.map((v) => v / n); o.lvl = lv.size;
      all.push(o);
    }
    return all;
  };
  window.land = (m) => { startNewGame(settings(m)); if (UI.briefing) closeBriefing(); photoEnter(); $('photo-bar').hidden = true; };
  /** The game's clock at a spell of the region's weather about k strong (0: a clear, settled hour). */
  window.spell = (k) => {
    let best = null;
    for (let t = 60; t < WEATHER.slot * 60; t += 6) {
      const w = weatherAt(t);
      if (!k) { if (!w && !weatherAt(t - 90) && !weatherAt(t + 30)) return t; continue; }
      if (w && w.front >= 1 && (!best || Math.abs(w.k - k) < Math.abs(best.k - k))) best = { t, k: w.k };
    }
    return best ? best.t : 60;
  };
  window.aim = (s) => {
    window.watchFrameRate = () => {}; if (R.budget) { R.budget = 0; resizeRender(); } // (always the full resolution, however slow the frames come)
    TOD.over = s.hour; S.time = s.time ?? spell(s.wx || 0); R.time = s.clock ?? 100;
    dice(s.dice || 1); diceOn(true);
    if (typeof faunaReset === 'function') faunaReset();
    R.cam.z = s.z / window.devicePixelRatio; centerOn(s.x, s.y); R.dirty = true;
    if (s.jets) R.time = jets(s);
  };
  /** The frame clock at which the most geysers in view are up when the shutter goes (as js/ambient.js times them). */
  window.jets = (s) => {
    const vents = [], w = window.innerWidth / R.cam.z / 2 - 0.5, h = window.innerHeight / R.cam.z / 2 - 1;
    for (let j = Math.ceil(s.y - h + 0.5); j < s.y + h; j++) for (let i = Math.ceil(s.x - w); i < s.x + w; i++) if (S.decor[tIdx(i, j)] === 4) vents.push([hash2(i, j, 911), hash2(j, i, 912)]);
    let best = 100, up = -1;
    for (let t = 60; t < 900; t += 0.2) {
      const n = vents.reduce((sum, [a, b]) => { const p = 10 + 8 * a, f = (t + b * p) % p; return sum + (f > 0.4 && f < 1.1 ? 1 : 0); }, 0);
      if (n > up) { up = n; best = t; }
    }
    window.jetsUp = `${up} of ${vents.length}`;
    return best - (s.run ?? 2) + 0.35; // (well up: at the first instant of a jet there is only a bubble)
  };
  /** The night's light on the ground in view, worked out now: in a game it follows a little a frame, long after the map (js/land-look.js landStep). */
  window.glowNow = () => {
    if (!R.land || !R.glowMap) return; const G = R.land, rx = R.w / R.cam.z / 2 + 1, ry = R.h / R.cam.z / 2 + 1;
    for (let b = Math.max(0, Math.floor((R.cam.y - ry) / 8)); b * 8 < Math.min(G.H, R.cam.y + ry); b++) for (let a = Math.max(0, Math.floor((R.cam.x - rx) / 8)); a * 8 < Math.min(G.W, R.cam.x + rx); a++) { const id = b * 4096 + a; if (G.blocks.has(id) && !G.dim.has(id) && !G.later.has(id)) continue; landReady(a, b, Infinity); G.dim.delete(id); glowTiles(a * 8, b * 8, Math.min(G.W, a * 8 + 8) - 1, Math.min(G.H, b * 8 + 8) - 1); }
  };
  /** Frames until the ground is sharp all over the view (its chunks are drawn a few a frame). */
  window.sharpen = () => { let n = -1, k = 0; while (k++ < 80 && R.hd && R.hd.chunks.size !== n) { n = R.hd ? R.hd.chunks.size : 0; tick(1); } return k; };
}

if (require.main === module) (async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const p = await (await b.newContext({ viewport: { width: W / DPR, height: H / DPR }, deviceScaleFactor: DPR })).newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
  await p.addInitScript(kit);
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 120000, polling: 200 });
  const settle = async () => { await p.waitForFunction(() => artPending() === 0, null, { timeout: 180000, polling: 200 }); await p.waitForTimeout(400); };
  await settle();
  let on = '';
  /** Photograph row s of biome into file. */
  const shoot = async (biome, s, file) => {
    const map = JSON.stringify([biome, s.seed, s.shape, s.size, s.rough, s.rich]);
    if (map !== on) { on = map; await p.evaluate((m) => land(m), { biome, ...s }); await p.evaluate(() => { tick(16); tick(16); }); await settle(); }
    await p.evaluate((q) => { aim(q); glowNow(); sharpen(); aim(q); }, s);
    const n = Math.max(2, Math.round((s.run ?? 2) * 15));
    for (let k = 0; k < n; k += 5) await p.evaluate((m) => { for (let i = 0; i < m; i++) tick(1000 / 15); }, Math.min(5, n - k));
    const url = await p.evaluate(() => { const u = R.canvas.toDataURL('image/png'); diceOn(false); return u; });
    fs.writeFileSync(path.join(out, file), Buffer.from(url.split(',')[1], 'base64'));
  };
  const rows = opt('rows');
  if (rows) for (const r of JSON.parse(fs.readFileSync(rows, 'utf8'))) { await shoot(r.biome, r, `${r.id}.png`); console.log('shot', r.id, JSON.stringify(await p.evaluate(() => ({ x: R.cam.x, y: R.cam.y, z: R.cam.z * devicePixelRatio, W: S.W, H: S.H, t: Math.round(S.time), jets: window.jetsUp })))); }
  else if (argv.includes('--find')) for (const biome of only || ALL) {
    const F = FIND[biome], shapes = opt('shapes') ? opt('shapes').split(',') : F.shapes, maps = +opt('maps', 6), top = +opt('top', 8), tw = Math.ceil(W / F.z), th = Math.ceil(H / F.z), bell = (v, m, w) => Math.max(0, 1 - Math.abs(v - m) / w), got = [];
    for (let k = 0; k < maps; k++) {
      const m = { biome, seed: +opt('seed', 101) + k * 7 + ALL.indexOf(biome) * 1000, shape: shapes[k % shapes.length], size: 3, rough: F.rough, rich: 0 };
      const all = await p.evaluate(([m, tw, th]) => measure(m, tw, th), [m, tw, th]);
      on = '';
      for (const q of all) q.sc = F.score(q, bell) - 1.6 * q.oil - 0.45 * Math.max(0, q.res - 1 - (F.keep ? Math.min(4, q[F.keep]) : 0)) - 0.35 * q.ramp - 0.25 * q.fert - 0.3 * Math.max(0, q.line - 3) - 0.5 * q.bits;
      all.sort((a, b) => b.sc - a.sc);
      const mine = [];
      for (const q of all) { if (mine.length >= 2) break; if (mine.every((g) => Math.hypot(g.x - q.x, (g.y - q.y) * 1.6) > 14)) mine.push({ ...q, m }); }
      got.push(...mine);
    }
    got.sort((a, b) => b.sc - a.sc);
    const pick = got.slice(0, top).sort((a, b) => a.m.seed - b.m.seed);
    for (let n = 0; n < pick.length; n++) {
      const g = pick[n], [hour, wx] = F.hours[n % F.hours.length];
      const row = { seed: g.m.seed, shape: g.m.shape, size: 3, rough: F.rough, rich: 0, x: g.x, y: g.y, z: F.z, hour, wx, run: 2, dice: 1 };
      await shoot(biome, row, `find-${biome}-${n}.png`);
      console.log(`${biome}-${n}`, JSON.stringify(row), 'score', g.sc.toFixed(2), JSON.stringify({ wet: +g.wet.toFixed(2), step: +g.step.toFixed(2), tree: +g.tree.toFixed(2), res: g.res, oil: g.oil, lvl: g.lvl }));
    }
  } else for (const biome of only || ALL) { if (!SHOTS[biome]) { console.log('no row for', biome); continue; } await shoot(biome, SHOTS[biome], `region-${biome}.png`); console.log('shot', biome); }
  await b.close();
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });

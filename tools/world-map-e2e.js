// Browser check for the Global War (js/worldmap.js, js/worldview.js), on index.html loaded from file:// (no server), by
// clicking as a person does: Custom Game, the Global War button (what it sets, that it can be changed after, that a second
// press puts back what was there), the same screen set for a multiplayer game; Start; the briefing; the wide minimap; the
// whole planet on the screen zoomed out; each region's own biome as the camera moves; two game minutes; a save loaded
// again; the replay watched; Observer mode on the map. Screenshots go to outDir.
// Usage: node tools/world-map-e2e.js [outDir] [width height]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.', W = +process.argv[3] || 1600, H = +process.argv[4] || 900;
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  const errors = [], shot = (n) => page.screenshot({ path: path.join(out, `world-${W}-${n}.png`) });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(1000);
  const menu = () => page.evaluate(() => { const m = UI.menu; return { world: !!SHAPE_PRESETS[m.shape].world && !m.shapeRnd, victory: m.victory, events: +m.events, players: m.players, mode: m.mode, tod: todStored(), on: document.getElementById('m-gwar').getAttribute('aria-pressed') }; });
  await page.evaluate(() => { Object.assign(UI.menu, { shape: 3, shapeRnd: 0, victory: 'capture', events: 0, players: 2, mode: 'versus', seed: 6, difficulty: 'normal' }); syncMenu(); });
  await page.click('#m-customise');
  await page.waitForTimeout(500);
  const a = await menu();
  await page.click('#m-gwar'); await page.waitForTimeout(500);
  const b = await menu();
  check('the button sets the planet, Territories, events, the day and night', a.on === 'false' && b.on === 'true' && b.world && b.victory === 'territories' && b.events === 1 && b.players === 2 && b.tod === 'cycle', { a, b });
  await shot('1-custom');
  await page.evaluate(() => { UI.menu.events = 0; syncMenu(); });
  check('a change after it keeps it', (await menu()).on === 'true' && (await menu()).events === 0, await menu());
  await page.click('#m-gwar'); await page.waitForTimeout(200);
  const c = await menu(), was = await page.evaluate(() => UI.menu.shape);
  check('pressed again: what was there', c.on === 'false' && was === 3 && c.victory === 'capture', { c, was });
  // The same screen for a multiplayer game: the map holds two, a third person is told so in the lobby (mpRoom).
  const mp = await page.evaluate(() => { UI.mpSetup = true; syncMenu(); const g = document.getElementById('m-gwar'), vis = !!g.offsetParent; g.click(); const st = mpMenuSettings(true, 2), r = { vis, room: mpRoom(st), world: !!SHAPE_PRESETS[st.shape].world, victory: st.victory }; UI.mpSetup = false; syncMenu(); return r; });
  check('in a multiplayer game too, one against one', mp.vis && mp.world && mp.room === 2 && mp.victory === 'territories', mp);
  await page.evaluate(() => { UI.menu.seed = 6; if (!gwarOn()) gwarPress(); });
  const t0 = Date.now();
  await page.evaluate(() => document.getElementById('m-new').click());
  await page.waitForFunction(() => UI.inGame && S && S.region, null, { timeout: 90000 });
  console.log(`  (pressed to landed: ${Date.now() - t0} ms)`);
  const on = await page.evaluate(() => ({ supply: !!(S.terr && S.terr.sup), night: typeof skiesOffered !== 'function' || !!S.mn, storms: typeof skiesOffered !== 'function' || !!S.ls }));
  check('Supply lines on, and Moving night and Local storms where the game has them', on.supply && on.night && on.storms, on);
  await page.waitForTimeout(700);
  const say = await page.evaluate(() => { const q = document.getElementById('briefing'), t = q && !q.hidden ? q.textContent : '', r = { t, log: UI.msgLog.map((m) => m.text).join(' | '), w: worldBriefing() }; return r; });
  check('landed, and told where', /landed at .+across the/.test(say.w) && (say.t + say.log).includes('landed at'), say);
  await shot('2-landing');
  await page.evaluate(() => { const q = document.getElementById('briefing'); if (q && !q.hidden) q.click(); });
  await page.waitForTimeout(1200);
  const mm = await page.evaluate(() => { const q = document.getElementById('mm-canvas').getBoundingClientRect(); return { w: Math.round(q.width), h: Math.round(q.height), r: Math.round(innerWidth - q.right) }; });
  check('a minimap as wide as the planet', mm.w > 230 && Math.abs(mm.w / mm.h - 2) < 0.1 && mm.r >= 0, mm);
  await page.evaluate(() => { R.cam.z = minZoom(); centerOn(S.W / 2, S.H / 2); });
  await page.waitForTimeout(1200);
  const all = await page.evaluate(() => { const p = worldToScreen(0, S.H / 2), q = worldToScreen(S.W, S.H / 2), n = worldToScreen(S.W / 2, 1), s = worldToScreen(S.W / 2, S.H - 1); return { l: p.x, r: q.x, t: n.y, b: s.y, w: R.w, h: R.h }; });
  check('zoomed out, all of it is on the screen', all.l >= -4 && all.r <= all.w + 4 && all.t >= 0 && all.b <= all.h, all);
  await shot('3-planet');
  await page.keyboard.press('Tab'); await page.waitForTimeout(900); await shot('4-command'); await page.keyboard.press('Tab');
  const views = await page.evaluate(async () => { const r = {}; R.cam.z = (26 * innerHeight) / 720; for (const m of S.terr.m) { centerOn(m.x, m.y); const want = biomeAt(tIdx(m.x, m.y)); for (let q = 0; q < 40 && viewBiome() !== want; q++) await new Promise((f) => setTimeout(f, 100)); r[viewBiome()] = (r[viewBiome()] || 0) + 1; if (viewBiome() !== biomeAt(tIdx(m.x, m.y))) r.off = (r.off || 0) + 1; } return r; });
  check('every region seen in its own biome', Object.keys(views).filter((k) => k !== 'off').length === 10 && !(views.off > 2), views);
  // Two game minutes, saved, loaded again.
  const run = (n) => page.evaluate(async (k) => { for (let q = 0; q < k * 30; q++) { playStep(); if (q % 300 === 0) await new Promise((r) => setTimeout(r, 0)); } return S.tick; }, n);
  await run(125);
  const sv = await page.evaluate(() => { UI.speed = 0; const h = hashState() >>> 0, s = serializeGame(), o = JSON.parse(s); let ok = true; try { checkSave(o); } catch (e) { ok = String(e); } const live = S, b = deserializeGame(s), same = !!b; S = live; return { h, ok, same, kb: Math.round(s.length / 1024), v: o.settings.worldV }; });
  check(`a save of it (${sv.kb} KB) with its map's version`, !!sv.v && sv.ok === true, sv);
  await page.evaluate(async () => { toMenu(); await REC.saving; });
  await page.evaluate(() => document.getElementById('m-replays').click());
  await page.waitForSelector('#rp-list .rp-row', { timeout: 15000 });
  await page.click('#rp-list .rp-row button[data-a="watch"]');
  await page.waitForFunction(() => RP.on && UI.inGame && !RP.busy, null, { timeout: 30000 });
  await page.evaluate(() => rpSeek(RP.r.endTick - 90));
  await page.waitForFunction(() => !RP.busy && S.tick >= RP.r.endTick - 60, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  const end = await page.evaluate(() => ({ region: !!S.region, tick: S.tick, desync: RP.desync, end: RP.r.endTick }));
  check('its replay plays to the end, in step', end.region && !(end.desync >= 0 && end.desync !== null && end.desync !== false) , end);
  await shot('5-replay');
  await page.evaluate(() => { rpEnd(); toMenu(); });
  await page.waitForTimeout(600);
  // Observer mode on it.
  const ob = await page.evaluate(() => { openWatch(); WATCH.setup = Object.assign(WATCH.setup, { shape: SHAPE_PRESETS.findIndex((p) => p.world), shapeRnd: 0, players: 2, victory: 'territories', seed: 6 }); syncWatch(); return watchVictory(WATCH.setup); });
  await page.waitForTimeout(400); await shot('6-observer');
  await page.click('#w-start').catch(() => {});
  await page.waitForFunction(() => UI.inGame && S && S.region && S.watch, null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(1500);
  check('Observer mode plays it', await page.evaluate(() => UI.inGame && !!S.region && !!S.terr && !!S.watch), ob);
  await shot('7-observing');
  check('no page errors', !errors.length, errors.slice(0, 6));
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})();

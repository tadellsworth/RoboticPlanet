// Browser check for the Global War (js/worldmap.js, js/worldview.js), on index.html loaded from file:// (no server), by
// clicking as a person does: Custom Game, Global War under Mode (what it sets, that it can be changed after, that another mode
// puts back what was there, also after a reload), its landing sites, the same screen set for a multiplayer game; Start; the briefing; the wide minimap; the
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
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [], shot = (n) => page.screenshot({ path: path.join(out, `world-${W}-${n}.png`) });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(1000);
  const menu = () => page.evaluate(() => { const m = UI.menu, on = document.querySelector('#m-mode .on'); return { world: !!SHAPE_PRESETS[m.shape].world && !m.shapeRnd, shape: m.shape, victory: m.victory, events: +m.events, moving: +m.moving, storms: +m.storms, players: m.players, mode: m.mode, tod: todStored(), on: on && on.dataset.v, start: m.start, end: m.end }; });
  const rows = () => page.evaluate(() => { const seen = () => ['m-mode', 'm-start', 'm-end', 'm-shape', 'm-biome', 'm-size', 'm-rough', 'm-rich', 'm-players', 'm-victory'].filter((id) => { const el = document.getElementById(id); return [el, ...el.querySelectorAll('button')].some((q) => q.getClientRects().length); }).join(' '), a = seen(); showSetupView('adv'); const b = seen(); showSetupView('first'); return `${a} / ${b}`; }); // (the first screen's / Advanced's)
  const mode = async (v) => { await page.click(`#m-mode [data-v="${v}"]`); await page.waitForTimeout(400); };
  await page.evaluate(() => { Object.assign(UI.menu, { shape: 3, shapeRnd: 0, victory: 'domination', events: 0, moving: 0, storms: 0, players: 2, mode: 'versus', seed: 6, diff: 'normal', start: 0, end: 0 }); syncMenu(); });
  await page.click('#m-customise');
  await page.waitForTimeout(500);
  const a = await menu(), ra = await rows();
  await mode('gwar');
  const b = await menu(), rb = await rows();
  check('Global War under Mode sets the planet, Territories, events, Moving night and Local storms', a.on === 'versus' && b.on === 'gwar' && b.world && b.victory === 'territories' && b.events === 1 && b.moving === 1 && b.storms === 1 && b.players === 2 && b.tod === 'cycle', { a, b });
  check('its rows: landing sites instead of map type, biome and size', ra === 'm-mode m-shape m-biome m-size m-players / m-rough m-rich m-victory' && rb === 'm-mode m-start m-end / m-rough m-rich m-victory', { ra, rb });
  await shot('1-custom');
  await page.evaluate(() => { UI.menu.events = 0; syncMenu(); saveSettings(); });
  check('a change after it keeps it', (await menu()).on === 'gwar' && (await menu()).events === 0, await menu());
  // The landing sites: Random at first; a pair, and which end of it; the planet's preview shows them.
  const p0 = await page.evaluate(() => ({ on: document.querySelector('#m-start-list .on').dataset.v, n: document.querySelectorAll('#m-start-list button').length, end: [...document.querySelectorAll('#m-end button')].map((q) => q.getAttribute('aria-disabled') === 'true').join() === 'false,true,true' && !!document.getElementById('m-end-why').textContent, map: !!document.getElementById('m-start-map').dataset.key, pv: previewSettings().st.landing || 0, bare: previewSettings().bare }));
  check('Random at first, six pairs to pick from, on a map', p0.on === '0' && p0.n === 7 && p0.end && p0.map && !p0.pv && p0.bare, p0);
  await page.click('#m-start-list [data-v="3"]'); await page.waitForTimeout(200);
  await page.click('#m-end [data-v="-1"]'); await page.waitForTimeout(700);
  await shot('1b-sites');
  const p1 = await page.evaluate(() => ({ start: UI.menu.start, end: UI.menu.end, pv: previewSettings().st.landing, row: [document.getElementById('m-start-say'), document.querySelector('#m-end .on')].map((q) => q.innerText.replace(/\s+/g, ' ')).join(' / '), facts: document.getElementById('m-start-facts').innerText }));
  check('a pair picked, and the end', p1.start === 3 && p1.end === -1 && p1.pv === -3 && /neck of land/i.test(p1.row) && /Delta/i.test(p1.row.split(' / ')[1]) && /15 of 25/.test(p1.facts), p1);
  // Another mode, and what was there is back; a reloaded page keeps it all; back to the Global War as it was left.
  await mode('versus');
  const c = await menu();
  check('another mode: what was there', c.on === 'versus' && c.shape === 3 && c.victory === 'domination' && !c.events && !c.moving && !c.storms, c);
  await mode('gwar');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(800);
  await page.click('#m-customise'); await page.waitForTimeout(500);
  const d = await menu();
  check('remembered as it was left', d.on === 'gwar' && d.start === 3 && d.end === -1 && d.events === 0 && d.moving === 1, d);
  await mode('colony');
  const e = await menu();
  check('and what was before it, after a reload too', e.on === 'colony' && e.shape === 3 && !e.moving, e);
  await mode('horde'); await mode('gwar'); await mode('versus');
  check('by way of Horde, too', (await menu()).shape === 3, await menu());
  // Ithaca I picked as a map type: against a rival it is the Global War; for a Colony the map alone.
  const f = await page.evaluate(() => { choosePicked('shape', String(gwarShape())); const v = gwarOn() && !!UI.menu.gwarBack; setMenuMode('colony'); choosePicked('shape', String(gwarShape())); const k = [UI.menu.mode, gwarOn(), worldMenuShape()].join(); setMenuMode('versus'); const w = worldMenuShape(); setMenuMode('gwar'); syncMenu(); return { v, k, w, g: gwarOn() }; });
  check('Ithaca I as a map type', f.v && f.k === 'colony,false,true' && !f.w && f.g, f);
  // A planet saved with its landing sites, picked again from another mode.
  const g = await page.evaluate(() => { UI.menu.start = 2; UI.menu.end = 1; savePlanet(menuPlanet()); setMenuMode('versus'); UI.menu.start = 0; syncMenu(); document.querySelector('#m-planets [data-use]').click(); const r = { g: gwarOn(), s: UI.menu.start, e: UI.menu.end, t: document.querySelector('#m-planets [data-use]').textContent }; document.querySelector('#m-planets [data-del]').click(); return r; });
  check('a saved planet brings its landing sites', g.g && g.s === 2 && g.e === 1 && /Corner to corner/.test(g.t), g);
  // The same screen for a multiplayer game: the map holds two (a third person is told so in the lobby: mpRoom), and the host's draw goes out with the settings.
  const mp = await page.evaluate(() => {
    UI.mpSetup = true; UI.menu.start = 0; syncMenu();
    const vis = document.getElementById('m-start-list').getClientRects().length > 0, lob = mpMenuSettings(false), got = new Set();
    for (let k = 0; k < 40; k++) got.add(mpMenuSettings(true, 2).landing);
    const st = mpMenuSettings(true, 2), r = { vis, room: mpRoom(st), world: !!SHAPE_PRESETS[st.shape].world, victory: st.victory, lob: lob.landing, n: got.size, ok: [...got].every(worldLandingOk), opts: mpGameOpts(st, [0, 1]).landing === st.landing, sum: lob.sum };
    UI.menu.start = 5; UI.menu.end = -1; r.fixed = mpMenuSettings(true, 2).landing; r.shown = mpMenuSettings(false).landing;
    UI.mpSetup = false; syncMenu(); return r;
  });
  check('in a multiplayer game too, one against one, the landing sites the host\'s', mp.vis && mp.world && mp.room === 2 && mp.victory === 'territories' && mp.lob === 0 && mp.n > 5 && mp.ok && mp.opts && mp.fixed === -5 && mp.shown === -5 && /Global War/.test(mp.sum), mp);
  // Random: another planet number each time, and the start drawn is in the game's settings; a rematch has the same.
  const rnd = await page.evaluate(() => { UI.menu.start = 0; UI.menu.end = 0; const got = []; for (let k = 0; k < 3; k++) { const was = UI.menu.seed; startNewGame(); got.push([S.seed === was, S.settings.landing, UI.menu.seed !== was, S.mn ? !darkAt(getE(S.players[0].lander).x, getE(S.players[0].lander).y) && !darkAt(getE(S.players[1].lander).x, getE(S.players[1].lander).y) : true]); } const o = UI.lastGame.opts, l = S.settings.landing, s = S.seed; startNewGame(o); got.push(['again', l === S.settings.landing && s === S.seed]); toMenu(); return got; });
  check('Random draws a start and a new planet for each game, by day at both sites, and Rematch keeps them', rnd.slice(0, 3).every((q) => q[0] && Math.abs(q[1]) >= 1 && q[2] && q[3]) && rnd[3][1], rnd);
  await page.waitForTimeout(600);
  await page.evaluate(() => { UI.menu.seed = 6; UI.menu.start = 1; UI.menu.end = 1; UI.menu.events = 1; syncMenu(); });
  const t0 = Date.now();
  await page.evaluate(() => document.getElementById('m-new').click());
  await page.waitForFunction(() => UI.inGame && S && S.region, null, { timeout: 90000 });
  console.log(`  (pressed to landed: ${Date.now() - t0} ms)`);
  const on = await page.evaluate(() => ({ supply: !!(S.terr && S.terr.sup), night: typeof skiesOffered !== 'function' || !!S.mn, storms: typeof skiesOffered !== 'function' || !!S.ls }));
  check('Supply lines (part of Territories), Moving night and Local storms where the game has them', on.supply && on.night && on.storms, on);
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

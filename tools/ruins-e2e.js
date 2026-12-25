// Browser check for the building ruins (js/ruins.js, S.bruin: BRUIN), on index.html loaded from file:// (no server): a
// game runs until the rival has a base, which is then destroyed by force: every building of it leaves its ruin (none
// for its Walls), drawn with its art; the ruins survive a save and load; building over one, or salvaging its rubble,
// clears it; War scars Off lets them fade. Screenshots of the base before and after, by day and at night, go to outDir;
// then the frame time with a big field of ruins in view against none.
// Usage: node tools/ruins-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; }); // (a plain game: always day holds)
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  // Both colonies run by the computer for twenty minutes, so the rival has a real base; then a megastructure (a Deep
  // Core) put up beside it, to show that ruin too.
  const foe = 1;
  await page.evaluate(() => { S.players[0].ai = true; });
  for (let k = 0; k < 60; k++) await page.evaluate(() => { for (let n = 0; n < 30 * 20; n++) simStep(SIM_STEP); });
  const base = await page.evaluate((foe) => {
    UI.paused = true;
    const L = getE(S.players[foe].lander);
    let mega = null;
    for (let d = 4; d < 12 && !mega; d++) for (let a = 0; a < 24 && !mega; a++) { const i = L.x + Math.round(Math.cos(a / 24 * 6.283) * d), j = L.y + Math.round(Math.sin(a / 24 * 6.283) * d); if (inMap(i, j) && inMap(i + 2, j + 2) && canPlace(foe, 'deepcore', i, j)) mega = addBuilding(foe, 'deepcore', i, j, true); }
    for (let k = 0; k < 30 * 2; k++) simStep(SIM_STEP);
    centerOn(L.x + 0.5, L.y + 1.5); R.cam.z = 44;
    return { x: L.x, y: L.y, mega: !!mega, n: S.buildings.filter((b) => !b.dead && b.owner === foe && b.built && Math.hypot(b.x - L.x, b.y - L.y) < 16).length };
  }, foe);
  check('the rival has a base to destroy', base.n >= 12, base);
  const shot = async (name) => { await page.evaluate(() => { for (const id of ['screen-over', 'o-flare']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}.png` }); };
  const night = (on) => page.evaluate((on) => { setTodMode(on ? 'night' : 'day'); if (typeof todFrame === 'function') todFrame(); }, on);
  await night(false); await shot('ruins-1-before-day');
  await night(true); await page.waitForTimeout(1500); await shot('ruins-2-before-night');
  await night(false);
  // Destroyed by force: every building of the base (the Command Base last).
  const r = await page.evaluate(({ foe, base }) => {
    const L = getE(S.players[foe].lander);
    const list = S.buildings.filter((b) => !b.dead && b.owner === foe && Math.hypot(b.x - base.x, b.y - base.y) < 16);
    const walls = list.filter((b) => BDEFS[b.type].barrier).length, built = list.filter((b) => b.built && !BDEFS[b.type].barrier && !BRUIN.none.includes(b.type)).length;
    const md = window.markDirty; window.__bad = []; window.markDirty = (i, j) => { if (!Number.isInteger(i) || !Number.isInteger(j) || !inMap(i, j)) window.__bad.push(i + ',' + j + ' ' + new Error().stack.split('\n').slice(2, 5).join(' | ')); md(i, j); };
    for (const b of list) if (b !== L) destroyBuilding(b, true);
    destroyBuilding(L, true);
    S.winner = -1; // (the game would end here: kept going, for the pictures)
    for (let n = 0; n < 30 * 3; n++) simStep(SIM_STEP);
    for (const id of ['screen-over', 'over', 'end-card']) { const e = document.getElementById(id); if (e) e.hidden = true; }
    const ids = new Set(S.bruin.map((q) => q.id)), missing = list.filter((b) => b.built && !BDEFS[b.type].barrier && !BRUIN.none.includes(b.type) && !ids.has(b.id)).filter((b) => footTiles(b.type, b.x, b.y).every(([i, j]) => { const t = tIdx(i, j); return !S.road[t] && !(S.rail && S.rail[t]) && S.terrain[t] !== T_WATER && S.terrain[t] !== T_CHASM; })).map((b) => { const t = tIdx(b.x, b.y); return b.type + '@' + b.x + ',' + b.y + ' ' + JSON.stringify({ terr: S.terrain[t], bAt: S.bAt[t], lava: S.lava && S.lava[t], piles: (S.scrap || []).filter((q) => Math.abs(q.x - b.x - 0.5) < 1 && Math.abs(q.y - b.y - 0.5) < 1).map((q) => [q.x, q.y, q.n, q.k]) }); }); // (a Rail Station's platforms stay as track, and its neighbours' ruins go with them; a shore building's tile can be water; a road under a megastructure's square stays)
    return { bad: window.__bad.slice(0, 3), built, walls, missing, ruins: S.bruin.length, types: [...new Set(S.bruin.map((q) => q.ty))], lander: S.bruin.some((q) => q.ty === 'lander') };
  }, { foe, base });
  check('every building destroyed by force left its ruin (none for Walls), the Command Base too', !r.missing.length && r.ruins > 0.9 * r.built && r.lander, r);
  const keys = await page.evaluate(() => [...new Set(S.bruin.map((q) => ruinKey(q.ty)))].map((k) => [k, !!ART[k]]));
  const thrown = await page.evaluate(() => { try { render(1 / 60); return null; } catch (e) { return String(e.stack).slice(0, 600); } });
  check('the view draws without an error', !thrown, thrown);
  check('each ruin has its art', keys.every(([, ok]) => ok), keys);
  await page.evaluate(() => { document.querySelectorAll('.modal, #end, #screen-end, .end-card').forEach((e) => { e.hidden = true; e.style.display = 'none'; }); });
  await shot('ruins-3-after-day-fresh');
  await page.evaluate(() => { for (let n = 0; n < 30 * 400; n++) simStep(SIM_STEP); });
  await shot('ruins-4-after-day');
  await night(true); await page.waitForTimeout(1500); await shot('ruins-5-after-night');
  await page.evaluate(() => { for (let n = 0; n < 30 * 600; n++) simStep(SIM_STEP); });
  await shot('ruins-6-after-night-later');
  await page.evaluate(({ x, y }) => { centerOn(x + 0.5, y + 0.8); R.cam.z = 80; }, base); await shot('ruins-7-closeup-night');
  await night(false); await page.waitForTimeout(1500); await shot('ruins-8-closeup-day');
  await page.evaluate(({ x, y }) => { centerOn(x + 0.5, y + 1.5); R.cam.z = 44; }, base);
  await night(false);
  // Saved and loaded: the ruins are the game's own.
  const sl = await page.evaluate(() => { const n = S.bruin.length, h = hashState(); const txt = serializeGame(); deserializeGame(txt); return { n, m: S.bruin.length, same: hashState() === h }; });
  check('the ruins survive a save and load, and the game hashes the same', sl.n === sl.m && sl.same, sl);
  // Building over one clears it; so does salvaging its rubble.
  const cl = await page.evaluate(() => {
    const a = S.bruin.find((q) => !BDEFS[q.ty].foot && q.sp), b = S.bruin.find((q) => q !== a && q.sp && !BDEFS[q.ty].foot);
    if (!a || !b) return { none: true };
    S.bAt[tIdx(a.x, a.y)] = 999999; // (as a site put down on it)
    const s = scrapById(b.sp); s.n = 0.5; // (as cut up for salvage)
    bruinTidy(); // (the game's own tidy, every second: called here, the game being over)
    S.bAt[tIdx(a.x, a.y)] = 0;
    return { a: S.bruin.includes(a), b: S.bruin.includes(b) };
  });
  check('a ruin built over goes, and one whose rubble is salvaged', !cl.none && !cl.a && !cl.b, cl);
  // War scars Off: they fade away.
  const off = await page.evaluate(() => { const was = S.settings.scars, t = S.time; S.settings.scars = 'off'; const n = S.bruin.length; bruinTidy(); const k = S.bruin.length; S.time += BRUIN.off + 1; bruinTidy(); const m = S.bruin.length; S.time = t; S.settings.scars = was; return { n, k, m }; });
  check('on War scars Off the ruins stay a while, then fade away', off.n > 0 && off.k === off.n && off.m === 0, off);
  // What a frame costs with a big field of ruins in view (400, every kind), settled and fresh (smoking), against none: in drawing calls, and in the page's own processor
  // time, the least of five rounds. (Not by the clock on the wall: with other work on the computer a frame of 70 ms took 500 to 1800, and the ruins seemed to cost 0.8 ms each.)
  await page.evaluate(() => {
    const types = Object.keys(BDEFS).filter((t) => !BDEFS[t].wild && !BDEFS[t].barrier && !BRUIN.none.includes(t) && !BDEFS[t].foot);
    const c = { x: Math.round(R.cam.x), y: Math.round(R.cam.y) }, F = window.__F = { was: S.bruin, calls: 0 };
    const field = (age) => { const f = []; for (let k = 0; k < 400; k++) { const i = c.x - 20 + (k % 40), j = c.y - 12 + Math.floor(k / 40) * 2 + (k % 2); if (inMap(i, j)) f.push({ id: 900000 + k, ty: types[k % types.length], x: i, y: j, t: S.time - age - (k % 7) * 20, o: k % 2, sp: 0, ax: 0 }); } return f; };
    Object.assign(F, { none: [], old: field(2000), fresh: field(30) });
    R.cam.z = 24;
    const d = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (...a) { F.calls++; return d.apply(this, a); };
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  const cpu = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000;
  const ft = { none: 1e9, old: 1e9, fresh: 1e9, calls: {} };
  for (let k = 0; k < 5; k++) for (const key of ['none', 'old', 'fresh']) {
    await page.evaluate((key) => { S.bruin = __F[key]; for (let q = 0; q < 3; q++) render(1 / 60); }, key);
    const t0 = await cpu();
    ft.calls[key] = await page.evaluate(() => { __F.calls = 0; for (let q = 0; q < 10; q++) render(1 / 60); return __F.calls / 10; });
    ft[key] = Math.min(ft[key], +((await cpu() - t0) / 10).toFixed(2));
  }
  ft.n = await page.evaluate(() => { const n = __F.old.length; S.bruin = __F.was; R.cam.z = 52; return n; });
  const each = (key, a) => (a[key] - a.none) / ft.n;
  console.log(`a frame (ms of processor time, software canvas): none ${ft.none} | ${ft.n} ruins in view ${ft.old} | the same fresh, smoking ${ft.fresh}; drawing calls ${JSON.stringify(ft.calls)}`);
  check('the ruins cost little to draw (under 4 calls and 0.15 ms a ruin in view, settled; 5 and 0.2 fresh)', each('old', ft.calls) < 4 && each('fresh', ft.calls) < 5 && each('old', ft) < 0.15 && each('fresh', ft) < 0.2, ft);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'all passed');
  process.exit(fails ? 1 : 0);
})();

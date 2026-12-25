// Browser check for the Boosts menu's Terrain painter (js/painter.js), on index.html loaded from file://: a desktop-sized
// window starts a game, presses ` for Boosts and Paint the terrain (the game stays paused, the toolbar shows), drags Rock
// with the 3-tile brush, raises a tile, lays Ore, hovers to show the brush (screenshot), then Esc leaves it and the game
// runs again. No page errors. Screenshots go to outDir.
// Usage: node tools/paint-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(400);
  // Open ground near the Command Base, in view.
  const spot = await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    for (let r = 4; r < 20; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) {
      let ok = true;
      for (let y = j - 1; ok && y <= j + 3; y++) for (let x = i - 1; ok && x <= i + 1; x++) ok = inMap(x, y) && S.terrain[tIdx(x, y)] === T_GROUND && !paintWhy(tIdx(x, y), 'rock') && !S.res[tIdx(x, y)];
      if (ok) { centerOn(i + 0.5, j + 1.5); R.cam.z = Math.max(R.cam.z, 40); return { i, j }; }
    }
    return null;
  });
  check('open ground near the base', !!spot);
  await page.waitForTimeout(300);
  await page.keyboard.press('Backquote');
  await page.waitForTimeout(300);
  check('` opens Boosts with the painter in it', await page.evaluate(() => !document.getElementById('screen-boost').hidden && !!document.getElementById('bo-paint')));
  await page.click('#bo-paint');
  await page.waitForTimeout(300);
  const st = await page.evaluate(() => ({ bar: !document.getElementById('paint-bar').hidden, boost: document.getElementById('screen-boost').hidden, paused: UI.paused, on: PNT.on }));
  check('Paint the terrain: the toolbar shows, Boosts closes, the game stays paused', st.bar && st.boost && st.paused && st.on, st);
  const at = (x, y) => page.evaluate(([x, y]) => worldToScreen(x, y), [x, y]);
  // Rock, 3-tile brush, a drag down two tiles.
  await page.click('[data-brush="3"]');
  await page.click('[data-tool="rock"]');
  const p0 = await at(spot.i + 0.5, spot.j + 0.5), p1 = await at(spot.i + 0.5, spot.j + 2.5);
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move(p1.x, p1.y, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(200);
  const rock = await page.evaluate((s) => { let n = 0; for (let y = s.j - 1; y <= s.j + 3; y++) for (let x = s.i - 1; x <= s.i + 1; x++) if (S.terrain[tIdx(x, y)] === T_ROCK) n++; return n; }, spot);
  check('a drag with the 3-tile brush lays 15 tiles of rock', rock === 15, rock);
  // Clear it, raise the middle a level, lay Ore beside.
  await page.click('[data-tool="clear"]');
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move(p1.x, p1.y, { steps: 6 }); await page.mouse.up();
  await page.click('[data-brush="1"]');
  await page.click('[data-tool="raise"]');
  const e0 = await page.evaluate((s) => S.elev[tIdx(s.i, s.j + 1)], spot);
  const pm = await at(spot.i + 0.5, spot.j + 1.5);
  await page.mouse.click(pm.x, pm.y);
  await page.click('[data-tool="ore"]');
  const po = await at(spot.i + 1.5, spot.j + 3.5);
  await page.mouse.click(po.x, po.y);
  const after = await page.evaluate((s) => ({ rock: S.terrain[tIdx(s.i, s.j)], e: S.elev[tIdx(s.i, s.j + 1)], ore: S.res[tIdx(s.i + 1, s.j + 3)] === R_ORE, painted: S.painted, assisted: metaAssisted() }), spot);
  check('Clear rock, Raise and Ore work by click', after.rock === 0 && after.e === e0 + 1 && after.ore, after);
  check('the game is marked as helped (no records)', after.assisted && after.painted > 0, after);
  await page.click('[data-tool="rock"]');
  await page.click('[data-brush="5"]');
  await page.mouse.move(pm.x, pm.y);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/paint-1-brush.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const end = await page.evaluate(() => ({ bar: document.getElementById('paint-bar').hidden, paused: UI.paused, on: PNT.on, pauseMenu: !document.getElementById('screen-pause').hidden }));
  check('Esc leaves the painter and the game runs again', end.bar && !end.paused && !end.on && !end.pauseMenu, end);
  const t0 = await page.evaluate(() => S.time);
  await page.waitForTimeout(800);
  check('the clock moves', (await page.evaluate(() => S.time)) > t0);
  await page.screenshot({ path: `${out}/paint-2-after.png` });
  check('no page errors', errors.length === 0, errors);
  await browser.close();
  console.log(fails ? `paint e2e: ${fails} FAILED` : 'paint e2e: OK');
  if (fails) process.exitCode = 1;
})();

// Browser check of the naval war's units (sim.js "Warships") on index.html loaded from file:// (no server): a Lakes
// game, a Destroyer of yours on the water by the base with a Coastal Battery of yours and an enemy Container Ship near.
// A click on the Destroyer opens its panel (Select it, Patrol, Hold here, To a Port; its magazine); Select it picks it;
// a right-click on open water sends it there; a right-click on your own ship has it escort it; Patrol then a tap on the
// water patrols; it fires on the enemy ship (a shell in flight, drawn); the Battery's panel opens. No page errors. A
// screenshot of the placeholders goes to outDir.
// Usage: node tools/naval-war-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    Object.assign(UI.menu, { mode: 'versus', shapeRnd: false, biomeRnd: false, murmur: 'off', shape: SHAPE_PRESETS.findIndex((p) => p.name === 'Lakes') });
    startNewGame();
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  const ids = await page.evaluate(() => {
    for (const P of S.players) if (P.id !== 0) P.aiT = 1e9;
    const L = getE(S.players[0].lander), net = seaNet();
    // Open water near the base: a tile with water 3 round it, on a sea big enough to sail.
    let w = null, wd = Infinity;
    for (let j = 4; j < S.H - 4; j++) for (let i = 4; i < S.W - 4; i++) {
      const t = tIdx(i, j);
      if (S.terrain[t] !== T_WATER || net.size[net.comp[t]] < 200) continue;
      let ok = true;
      for (let dj = -3; dj <= 3 && ok; dj++) for (let di = -3; di <= 3 && ok; di++) ok = S.terrain[tIdx(i + di, j + dj)] === T_WATER && net.comp[tIdx(i + di, j + dj)] === net.comp[t];
      const d = dist2(i, j, L.x, L.y);
      if (ok && d < wd) { wd = d; w = { i, j }; }
    }
    if (!w) return null;
    const d = addBot(0, 'destroyer', w.i + 0.5, w.j + 0.5); d.bat = 100;
    const cs = addBot(0, 'cargoship', w.i - 1.5, w.j + 2.5); cs.bat = 100;
    const foe = addBot(1, 'cargoship', w.i + 3.5, w.j + 0.5); foe.bat = 100; foe.hp = 1e6; foe.maxHp = 1e6; // (a target that lasts)
    // A Coastal Battery of ours on the nearest shore tile (built as is: ours by fiat).
    let bt = null, bd = Infinity;
    for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) { const t = tIdx(i, j); if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || !portDocks(i, j).length) continue; const dd = dist2(i, j, w.i, w.j); if (dd < bd) { bd = dd; bt = { i, j }; } }
    const b = bt ? addBuilding(0, 'coastal', bt.i, bt.j, true) : null;
    if (b) b.stock.ammo = 4;
    R.cam.z = 48; centerOn(w.i, w.j);
    return { d: d.id, cs: cs.id, foe: foe.id, b: b ? b.id : 0, w };
  });
  check('open water found by the base', !!ids, ids);
  if (!ids) { await browser.close(); process.exit(1); }
  await page.waitForTimeout(400);
  const scr = (x, y) => page.evaluate(([x, y]) => worldToScreen(x, y), [x, y]);
  const at = (id) => page.evaluate((id) => { const u = getE(id); return worldToScreen(u.x, u.y); }, id);
  // A click on the Destroyer: its panel.
  let p = await at(ids.d);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(300);
  const sheet = await page.evaluate((id) => (refreshSheet(), { kind: UI.sheetKind, mine: UI.sheetFor === id, btns: ['sh-dsel', 'sh-dpatrol', 'sh-dhold', 'sh-dhome'].filter((k) => !!$(k)), text: $('sheet-body').textContent }), ids.d);
  check('a click on the Destroyer opens its panel with its orders', sheet.kind === 'bot' && sheet.mine && sheet.btns.length === 4, sheet.btns);
  check('its panel shows its magazine', /Magazine\s*\d+ \/ 30 shells/.test(sheet.text), sheet.text.slice(sheet.text.indexOf('Health'), sheet.text.indexOf('Health') + 200));
  await page.click('#sh-dsel');
  await page.waitForTimeout(200);
  check('Select it picks it', await page.evaluate((id) => UI.sel.includes(id), ids.d));
  // A right-click on open water: it sails there.
  p = await scr(ids.w.i - 2.5, ids.w.j - 1.5);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForTimeout(300);
  const mv = await page.evaluate((id) => { const u = getE(id); return u.task && { type: u.task.type, i: u.task.i, j: u.task.j }; }, ids.d);
  check('a right-click on the water sends it there', mv && mv.type === 'nmove', mv);
  // A right-click on our Container Ship: escort.
  p = await at(ids.cs);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForTimeout(300);
  const es = await page.evaluate((id) => getE(id).task, ids.d);
  check('a right-click on your own ship: it escorts it', es && es.type === 'escort' && es.target === ids.cs, es);
  // Patrol from its panel.
  await page.evaluate((id) => { selectBots([], false); openBotSheet(getE(id)); }, ids.d);
  await page.waitForTimeout(200);
  await page.click('#sh-dpatrol');
  await page.waitForTimeout(200);
  p = await scr(ids.w.i + 0.5, ids.w.j - 2.5);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(300);
  const pt = await page.evaluate((id) => getE(id).task, ids.d);
  check('Patrol, then a tap on the water: it patrols', pt && pt.type === 'patrol', pt);
  // It fires on the enemy ship (in reach): a shell in flight; run a few seconds and photograph it.
  await page.evaluate(() => { for (let k = 0; k < 120; k++) simStep(SIM_STEP); });
  const fired = await page.evaluate(() => (S.players[0].stats.sunk || 0) + S.missiles.filter((m) => m.nshell).length + S.bots.filter((u) => u.type === 'destroyer' && u.shotAt !== undefined).length);
  check('it fires on the enemy ship in reach', fired > 0, fired);
  await page.evaluate((w) => { closeSheet(); R.cam.z = 64; centerOn(w.i, w.j); }, ids.w);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(out, 'naval-war-e2e.png') });
  if (ids.b) {
    await page.evaluate((id) => openBuildingSheet(getE(id)), ids.b);
    await page.waitForTimeout(200);
    const bs = await page.evaluate(() => ({ kind: UI.sheetKind, text: $('sheet-body').textContent }));
    check('the Coastal Battery\'s panel opens', bs.kind === 'bld' && /Coastal Battery/.test(bs.text), bs.kind);
  }
  // What is shown while you place or move a building draws for every type, with the drawings loaded (a Coastal Battery's threw an error every frame, Dec 2026).
  const bad = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d'), out = [];
    for (const type of Object.keys(BDEFS)) try { artFor(type, 0); drawBuilding(g, type, 100, 100, 40, 0, { built: true, garrison: [], stock: {}, aim: -Math.PI / 2, mdAxis: 'ns' }); } catch (e) { out.push(type + ': ' + e.message); }
    return { out, art: !!artFor('coastal', 0) };
  });
  check('every building\'s preview draws, the Coastal Battery\'s art loaded', bad.art && !bad.out.length, bad);
  check('no page errors', !errors.length, errors.slice(0, 5));
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'all passed');
  process.exit(fails ? 1 : 0);
})();

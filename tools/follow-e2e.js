// Browser check for the camera Follow, on index.html loaded from file:// (no server): a desktop-sized window starts a
// game, a warbot is sent walking, its panel's Follow button (and F) follows it: the camera tracks it as time runs, the
// chip at the top shows, and panning (an arrow key), Esc and F again each stop it. Screenshots go to outDir.
// Usage: node tools/follow-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch();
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
  // (A briefing card may hold the game: dismiss it.)
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  // A warbot out of the Command Base, sent 16 tiles off, its panel opened.
  const id = await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    const u = addBot(ME, 'warbot', L.x + 2.5, L.y + 2.5); u.ammo = 10; u.bat = 100;
    let to = null;
    for (let d = 16; d < 34 && !to; d++) for (const [i, j] of [[L.x + d, L.y], [L.x - d, L.y], [L.x, L.y + d], [L.x, L.y - d]]) if (!to && inMap(i, j) && walkable(tIdx(i, j))) to = [i, j];
    applyOrder(ME, 'command', [[u.id], { i: to[0], j: to[1] }]);
    centerOn(L.x - 12, L.y - 12);
    openBotSheet(u);
    return u.id;
  });
  await page.waitForTimeout(300);
  const label0 = await page.$eval('#sh-follow', (b) => b.firstChild.nodeValue);
  await page.keyboard.press('f');
  await page.waitForTimeout(100);
  const st1 = await page.evaluate(() => ({ id: FOLLOW.id, chip: !document.getElementById('follow-chip').hidden, chipText: document.getElementById('follow-chip').textContent, label: document.getElementById('sh-follow').firstChild.nodeValue }));
  check('F on the panel starts following; the button reads Stop following; the chip shows', st1.id === id && st1.chip && /Following: Warbot · Esc to stop/.test(st1.chipText) && st1.label === 'Stop following' && label0 === 'Follow', { label0, ...st1 });
  // Time runs (fast) while the camera follows.
  const track = [];
  for (let k = 0; k < 6; k++) {
    await page.evaluate(() => { for (let n = 0; n < 15; n++) simStep(SIM_STEP); });
    await page.waitForTimeout(250);
    // (where the camera would be centred on it, held inside the map's edges as always: clampCam)
    track.push(await page.evaluate((id) => { const u = getE(id), c = { ...R.cam }; R.cam.x = u.x; R.cam.y = u.y; clampCam(); const want = { x: R.cam.x, y: R.cam.y }; Object.assign(R.cam, c); return { ux: u.x, uy: u.y, wx: want.x, wy: want.y, cx: R.cam.x, cy: R.cam.y }; }, id));
  }
  const last = track.at(-1), moved = Math.hypot(last.ux - track[0].ux, last.uy - track[0].uy), off = Math.hypot(last.cx - last.wx, last.cy - last.wy);
  check('the camera tracks the unit as it moves', moved > 1 && off < 1, { moved, off, track });
  await page.screenshot({ path: `${out}/follow-1-following.png` });
  // Selecting something else (closing its panel, clicking the map) doesn't stop it.
  await page.evaluate(() => closeSheet());
  await page.mouse.click(300, 400);
  await page.waitForTimeout(200);
  check('selecting something else keeps following', await page.evaluate(() => FOLLOW.id) === id);
  // Panning stops it.
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(250); await page.keyboard.up('ArrowLeft');
  const st2 = await page.evaluate(() => ({ id: FOLLOW.id, chip: !document.getElementById('follow-chip').hidden }));
  check('panning with an arrow key stops following', st2.id === 0 && !st2.chip, st2);
  // Esc stops it; F again stops it; the minimap stops it.
  await page.evaluate((id) => { openBotSheet(getE(id)); }, id);
  await page.click('#sh-follow'); await page.waitForTimeout(100);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('Esc stops following (and leaves the panel open)', await page.evaluate(() => FOLLOW.id === 0 && UI.sheetKind === 'bot'));
  await page.keyboard.press('f'); await page.waitForTimeout(100);
  const on = await page.evaluate(() => FOLLOW.id);
  await page.keyboard.press('f'); await page.waitForTimeout(100);
  check('F again stops following', on === id && await page.evaluate(() => FOLLOW.id) === 0);
  await page.keyboard.press('f'); await page.waitForTimeout(100);
  const on2 = await page.evaluate(() => FOLLOW.id);
  await page.evaluate(() => { closeSheet(); if (!MM.on) setMinimap(true); });
  await page.waitForTimeout(150);
  const mm = await page.$('#mm-canvas'), box = mm && await mm.boundingBox();
  if (box) { await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.2); await page.waitForTimeout(100); }
  check('a click on the minimap stops following', on2 === id && !!box && await page.evaluate(() => FOLLOW.id) === 0, { on2, box });
  // The unit destroyed: a message.
  await page.evaluate((id) => followToggle(getE(id)), id); await page.waitForTimeout(100);
  await page.evaluate((id) => killBot(getE(id)), id);
  await page.waitForTimeout(300);
  const toast = await page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
  check('the unit destroyed: following stops with a message', /Stopped following: the Warbot was destroyed\./.test(toast) && await page.evaluate(() => FOLLOW.id) === 0, toast);
  check('no page errors', !errors.length, errors);
  await browser.close();
  if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
  console.log('ALL PASSED');
})();

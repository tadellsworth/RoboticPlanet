// Browser check for Select garrison, on index.html loaded from file:// (no server): a desktop-sized window starts a
// game, a Barracks is put down with warbots stationed there (some inside, some out on a flag), and its panel shows
// Select garrison with the count and S on it. S selects them all and the panel gives way to the selection bar;
// Shift+click on the panel's button selects only those inside (Shift+S pans, as Shift+W/A/D do); a right-click on open ground brings those inside out.
// No page errors. Screenshots go to outDir.
// Usage: node tools/select-garrison-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] }) // (file://: building icons draw from local images);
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
  await page.waitForTimeout(300);
  // A Barracks beside the Command Base: 8 warbots stationed, 3 of them sent out (still posted there).
  const ids = await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    let bar = null;
    for (let d = 4; d < 12 && !bar; d++) for (const [dx, dy] of [[d, 2], [-d, 2], [2, d], [2, -d]]) if (!bar) bar = preBuild(ME, 'barracks', Math.floor(L.x) + dx, Math.floor(L.y) + dy, { road: true });
    const us = [];
    for (let k = 0; k < 8; k++) { const u = addBot(ME, 'warbot', bar.x + 0.5, bar.y + 0.5); u.ammo = 10; u.bat = 100; enterBuilding(u, bar); u.post = bar.id; us.push(u); }
    const t = deploySpot(ME, bar.x + 5, bar.y, S.zone[tIdx(L.x, L.y)]); // (ground they can walk to, not a cliff's: they stayed in then)
    applyOrder(ME, 'command', [us.slice(0, 3).map((u) => u.id), { i: t % S.W, j: (t / S.W) | 0 }]);
    for (const u of us) u.post = bar.id;
    centerOn(bar.x, bar.y);
    openBuildingSheet(bar);
    return { bar: bar.id, us: us.map((u) => u.id) };
  });
  await page.waitForTimeout(400);
  const btn = await page.evaluate(() => { const b = document.getElementById('sh-selgar'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { text: b.textContent, key: b.dataset.key, disabled: b.disabled, visible: !!b.offsetParent && r.width > 0 && r.height > 0 }; });
  check('the Barracks panel shows Select garrison with its count and S', btn && btn.visible && !btn.disabled && /^Select garrison \(8: 5 inside\)$/.test(btn.text) && btn.key === 'S', btn);
  await page.screenshot({ path: `${out}/select-garrison-1-panel.png` });
  await page.keyboard.press('s');
  await page.waitForTimeout(200);
  const st1 = await page.evaluate(() => ({ sel: UI.sel.slice().sort((a, b) => a - b), sheet: UI.sheetKind, bar: !document.getElementById('selbar').hidden, title: document.getElementById('sel-title').textContent }));
  check('S selects all 8 and the selection bar takes the panel\'s place', st1.sel.length === 8 && !st1.sheet && st1.bar, st1);
  await page.screenshot({ path: `${out}/select-garrison-2-selected.png` });
  await page.evaluate((id) => openBuildingSheet(getE(id)), ids.bar);
  await page.waitForTimeout(200);
  await page.keyboard.down('Shift'); await page.click('#sh-selgar'); await page.keyboard.up('Shift');
  await page.waitForTimeout(200);
  const st2 = await page.evaluate((bid) => ({ n: UI.sel.length, allIn: UI.sel.every((id) => getE(id).inside === bid) }), ids.bar);
  check('Shift+click selects only the 5 inside', st2.n === 5 && st2.allIn, st2);
  // Right-click open ground: those inside come out.
  const spot = await page.evaluate((bid) => { const b = getE(bid), t = deploySpot(ME, b.x - 4, b.y + 3, S.zone[tIdx(getE(S.players[ME].lander).x, getE(S.players[ME].lander).y)]); const p = worldToScreen((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); return p; }, ids.bar);
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await page.waitForTimeout(300);
  const st3 = await page.evaluate((bid) => ({ inside: getE(bid).garrison.length }), ids.bar);
  check('a right-click brings those inside out', st3.inside === 0, st3);
  await page.screenshot({ path: `${out}/select-garrison-3-ordered.png` });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

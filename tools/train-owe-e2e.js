// Browser check for train upgrades ordered short of goods, on index.html loaded from file:// (no server): a Freight
// Train in a Rail Station by the Command Base, storage emptied of Alloy, Chips and Crystal. Its panel's Armor button is
// live; pressed, the panel says what's still owed and Remove offers Cancel the armor order. Goods come in: paid, and
// the yard fits it. No page errors. Screenshots go to outDir.
// Usage: node tools/train-owe-e2e.js [outDir]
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
  // The game played on until f(x) holds, or for so many seconds of its own time: on a loaded machine the page runs it at a tenth of the pace, and a wait by the clock on the wall ends too soon.
  const play = (secs, f, x) => page.evaluate(async ([n, f, x]) => { const g = new Function('return ' + f)(); for (let k = 0; k < n * 30; k++) { if (k % 30 === 0) { if (g(x)) return true; await new Promise((r) => setTimeout(r, 0)); } simStep(SIM_STEP); } return !!g(x); }, [secs, String(f), x]);
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    let st = null;
    for (let d = 4; d < 14 && !st; d++) for (const [dx, dy] of [[d, 2], [-d, 2], [2, d], [2, -d]]) if (!st) st = preBuild(ME, 'station', Math.floor(L.x) + dx, Math.floor(L.y) + dy, { road: true });
    for (let k = 1; k <= 6; k++) setRail(tIdx(st.x + k, st.y), true, ME);
    const T = addBot(ME, 'freight', st.x + 1.5, st.y + 0.5); T.bat = 100; enterBuilding(T, st);
    for (const b of S.buildings) if (b.owner === ME && b.stock) for (const g of ['alloy', 'chip', 'crystal']) b.stock[g] = 0;
    window._T = T.id;
    centerOn(st.x, st.y);
    openBotSheet(T);
  });
  await page.waitForTimeout(500);
  const b0 = await page.evaluate(() => { const b = document.getElementById('sh-tarmor'); b.scrollIntoView({ block: 'center' }); return { disabled: b.disabled, hidden: b.hidden, text: b.textContent, hint: document.getElementById('sh-tarmor-hint').textContent }; });
  check('empty storage: Armor this train is live and the hint says it is paid as goods come in', !b0.disabled && !b0.hidden && /Storage is 6 Alloy, 3 Chips?, 3 Crystal short/.test(b0.hint), b0);
  await page.screenshot({ path: `${out}/train-owe-1-before.png` });
  await page.click('#sh-tarmor');
  await page.waitForTimeout(600);
  const b1 = await page.evaluate(() => { const T = getE(window._T); return { owe: T.armorOrder && T.armorOrder.owe, hint: document.getElementById('sh-tarmor-hint').textContent, cancel: (() => { const b = document.getElementById('sh-toff-armor'); return { hidden: b.hidden, text: b.textContent }; })() }; });
  check(`ordered: on order, owed ${JSON.stringify(b1.owe)}, the panel says so`, b1.owe && b1.owe.alloy === 6 && /On order, waiting for goods: still owed 6 Alloy/.test(b1.hint), b1);
  check(`ordered: Remove offers "${b1.cancel.text}"`, !b1.cancel.hidden && /^Cancel the armor order$/.test(b1.cancel.text), b1.cancel);
  await page.evaluate(() => document.getElementById('sh-tarmor-hint').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${out}/train-owe-2-owed.png` });
  await page.evaluate(() => { const L = getE(S.players[ME].lander); L.stock.alloy = 10; L.stock.chip = 10; L.stock.crystal = 10; });
  await play(120, () => getE(window._T).armored);
  await page.waitForTimeout(800);
  const b2 = await page.evaluate(() => ({ armored: !!getE(window._T).armored, hint: document.getElementById('sh-tarmor-hint').textContent }));
  check('goods come in: paid and armored by the yard', b2.armored && /^Armored\./.test(b2.hint), b2);
  await page.screenshot({ path: `${out}/train-owe-3-fitted.png` });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

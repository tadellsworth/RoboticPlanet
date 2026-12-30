// The grow lamps in a browser: their cards, keys, rings, panels and light in a cave.
//   python3 -m http.server 9918 --bind 127.0.0.1 &   NODE_PATH=/opt/node-tools/node_modules node tools/lamps-e2e.js [picture folder]
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path');
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.stack));
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto((process.env.URL || 'http://127.0.0.1:9918/index.html') + '?relay=ws://127.0.0.1:1');
  await p.waitForFunction(() => typeof newGame === 'function' && typeof UI === 'object' && document.getElementById('m-movebase'));
  const shot = (n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const start = (caves) => p.evaluate((caves) => {
    startNewGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'easy', murmur: 'off', caves });
    for (const P of S.players) P.aiT = 1e9;
  }, caves);
  const ready = () => p.evaluate(() => { document.querySelectorAll('.screen').forEach((s) => { s.hidden = true; }); S.paused = false; });
  await start(false); await p.waitForTimeout(7000); await ready();
  await p.keyboard.press('b'); await p.keyboard.press('6'); await p.waitForTimeout(300);
  check('no lamps on the menu where there are no caves', await p.evaluate(() => !!document.querySelector(".bcard[data-t='seedmast']") && !document.querySelector(".bcard[data-t='grovelamp']")));
  await start(true); await p.waitForTimeout(7000); await ready();
  const at = await p.evaluate(() => {
    const L = getE(S.players[0].lander); Object.assign(L.stock, { cement: 200, alloy: 200, chip: 90, fiber: 90 });
    let best = null; for (const q of S.ug.c) { let n = 0; const y = (q.y | 0) + S.ug.k; lampEach(q.x | 0, y, (t) => { if (S.terrain[t] === T_GROUND) n++; }); if (!best || n > best.n) best = { n, x: q.x | 0, y, q }; }
    const { x, y } = best; ugLearn(0, best.q);
    for (let j = y - 7; j <= y + 7; j++) for (let i = x - 7; i <= x + 7; i++) { const t = tIdx(i, j); if (S.terrain[t] === T_GROUND) { S.res[t] = 0; S.amt[t] = 0; } }
    for (const [i, j] of [[-2, 0], [3, 0]]) S.terrain[tIdx(x + i, y + j)] = T_GROUND; computeZones(); addBuilding(0, 'outpost', x, y + 4, true);
    for (let k = 0; k < 40; k++) simStep(SIM_STEP);
    if (!ugOn()) ugFlip(); R.cam.x = x; R.cam.y = y; R.cam.z = 62; return [x, y];
  }).catch((e) => { errs.push(String(e)); return [0, 0]; });
  await p.keyboard.press('b'); await p.keyboard.press('6'); await p.waitForTimeout(500); await shot('1-menu');
  check('both cards on the Terraform tab', await p.evaluate(() => ['grovelamp', 'farmlamp'].every((t) => { const e = document.querySelector(`.bcard[data-t='${t}']`); return e && e.offsetParent && !e.disabled; })));
  await p.keyboard.press('b'); await p.waitForTimeout(200);
  check('B there picks the Farm Lamp', await p.evaluate(() => R.mode === 'place' && UI.placeType === 'farmlamp'), await p.evaluate(() => [R.mode, UI.placeType]));
  const s = await p.evaluate(([x, y]) => { const q = worldToScreen(x - 2 + 0.5, y + 0.5); return [q.x, q.y]; }, at);
  await p.mouse.move(s[0] - 4, s[1]); await p.mouse.move(...s); await p.waitForTimeout(400); await shot('2-placing');
  await p.keyboard.press('Escape');
  await p.evaluate(([x, y]) => {
    const F = addBuilding(0, 'farmlamp', x - 2, y, true); for (let k = 0; k < 1500; k++) simStep(SIM_STEP);
    let f = null; lampEach(x - 2, y, (t, d) => { const i = t % S.W, j = (t / S.W) | 0; if (!f && d >= 4 && i < x && canPlace(0, 'farm', i, j).ok) f = [i, j]; });
    if (f) { addBuilding(0, 'farm', f[0], f[1], true); addBot(0, 'agribot', f[0], f[1] + 1); }
    addBuilding(0, 'grovelamp', x + 3, y, true); addBot(0, 'agribot', x + 3, y + 1);
    for (let k = 0; k < 6000; k++) simStep(SIM_STEP);
    openBuildingSheet(F); globalThis.DBG = [S.buildings.filter((b) => b.y >= S.H && !b.dead).map((b) => b.type + ': ' + b.status), S.bots.filter((u) => u.type === 'agribot').map((u) => [u.dead, u.x | 0, u.y | 0, +(u.bat || 0).toFixed(1), u.task && u.task.phase])];
  }, at);
  await p.waitForTimeout(2500); await shot('3-lit');
  check('the Farm Lamp\'s panel tells its farm ground', await p.evaluate(() => /Farm ground/.test(document.getElementById('sheet-body').textContent)));
  check('the farm works and stalks stand', await p.evaluate(() => { let c = 0, k = 0; for (let t = S.W * S.H; t < S.res.length; t++) { if (S.res[t] === R_CROP) c++; if (S.res[t] === R_STALK) k++; } return c > 0 && k > 3; }), await p.evaluate(() => DBG));
  await p.evaluate(() => { closeSheet(); R.cam.x += 1.5; }); await p.waitForTimeout(1200); await shot('4-both');
  // the Underway's floor, painted its own way
  const uw = await p.evaluate(() => {
    if (!S.uc) return 'none'; const c = S.ug.c.find((q) => q.deep); if (!c) return 'no cavern'; ugLearn(0, c);
    let best = null; for (let t = S.W * S.H; t < S.cave.length; t++) { if (!ucAt(t) || S.terrain[t] !== T_GROUND) continue; let n = 0; const i = t % S.W, j = (t / S.W) | 0; lampEach(i, j, (q) => { if (S.terrain[q] === T_GROUND) n++; }); if (!best || n > best.n) best = { n, i, j }; }
    const { i, j } = best; lampEach(i, j, (t) => { if (S.terrain[t] === T_GROUND) { S.res[t] = 0; S.amt[t] = 0; } }); S.res[tIdx(i, j)] = 0;
    addBuilding(0, 'farmlamp', i, j, true); for (let k = 0; k < 1800; k++) simStep(SIM_STEP);
    let n = 0; lampEach(i, j, (t, d) => { if (S.terrain[t] === T_GROUND && d > 9) { S.res[t] = R_STALK; S.amt[t] = 3; S.grow[t] = 1; markDirty(t % S.W, (t / S.W) | 0); n++; } });
    R.cam.x = i; R.cam.y = j; R.cam.z = 62; return n; });
  await p.waitForTimeout(6000); await shot('5-underway'); console.log('  the Underway:', uw);
  check('no errors on the page', !errs.length, errs);
  await b.close(); process.exit(fails ? 1 : 0);
})();

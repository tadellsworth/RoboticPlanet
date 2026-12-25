// Browser check of the Tunneler's interface (TUNNEL; js/tunnel.js), on index.html loaded from file:// (no server): a
// Tunneler by the Command Base. Its panel's Bore (B) starts planning, the Underground view comes on by itself; clicks set
// the entrance, a bend and the exit, the banner shows the route's length, time and Fuel; Enter sends it, the view goes
// off again. The tunnel cut, the normal view shows the faint dashed line and its portals; U turns the Underground view on
// (and the UNDER tag by the minimap lights), with a robot inside drawn as a dot; U again turns it off. A portal's Lay
// road: the panel's progress line and who is on it, the laid stretch on the map. A click selects the Tunneler (beside
// the exit portal), its panel offers Back through tunnel, a right-click drives it. No page errors.
// Screenshots at 1440 x 900, device scale 2, go to outDir. Usage: node tools/tunneler-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.caves = 0; }); // (with caves U turns to them instead: tools/caves-e2e.js)
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  await page.mouse.move(700, 450); // (a mouse on the map: INPUT.mouse)
  // A clear patch of ground above the base, a ridge of rock across it for the tunnel to go under, and a Tunneler.
  const spot = await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    L.stock.fuel = (L.stock.fuel || 0) + 40; L.stock.cement = (L.stock.cement || 0) + 60;
    const cx = L.x, cy = L.y - 9;
    for (let j = cy - 5; j <= cy + 5; j++) for (let i = cx - 8; i <= cx + 8; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j); if (S.bAt[t]) continue;
      S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; S.terrain[t] = Math.abs(j - cy) <= 1 && Math.abs(i - cx) <= 6 ? T_ROCK : T_GROUND; S.elev[t] = S.terrain[t] === T_ROCK ? 4 : S.elev[tIdx(L.x, L.y)]; S.ramp[t] = 0; S.owner[t] = ME;
    }
    terrainChanged(); for (let j = cy - 6; j <= cy + 6; j++) for (let i = cx - 9; i <= cx + 9; i++) if (inMap(i, j)) markDirty(i, j);
    const u = addBot(ME, 'tunneler', cx - 3 + 0.5, cy + 4 + 0.5);
    window._T = u.id;
    centerOn(cx, cy);
    R.cam.z = 40;
    return { cx, cy };
  });
  await page.waitForTimeout(600);
  const scr = (i, j) => page.evaluate(([i, j]) => worldToScreen(i + 0.5, j + 0.5), [i, j]);
  await page.evaluate(() => openBotSheet(getE(window._T)));
  await page.waitForTimeout(300);
  await page.keyboard.press('b');
  await page.waitForTimeout(300);
  const a = await page.evaluate(() => ({ mode: R.mode, under: tunView(), banner: !document.getElementById('banner').hidden }));
  check('B on the Tunneler\'s panel starts planning a Bore, with the Underground view on', a.mode === 'bore' && a.under && a.banner, a);
  const { cx, cy } = spot;
  for (const [i, j] of [[cx - 3, cy + 3], [cx - 3, cy], [cx + 3, cy - 3]]) { const p = await scr(i, j); await page.mouse.move(p.x, p.y); await page.waitForTimeout(80); await page.mouse.click(p.x, p.y); await page.waitForTimeout(200); }
  const p4 = await scr(cx + 3, cy - 4); await page.mouse.move(p4.x, p4.y); await page.waitForTimeout(200);
  const b = await page.evaluate(() => ({ pts: UI.bore.pts.length, text: document.getElementById('banner-text').textContent, ok: !document.getElementById('banner-ok').disabled }));
  check(`entrance, bend and exit clicked: the banner says "${b.text.slice(b.text.indexOf('tile') - 3, b.text.indexOf('Fuel') + 4)}" and Bore is ready`, b.pts === 3 && /tiles underground/.test(b.text) && /Fuel/.test(b.text) && b.ok, b);
  await page.screenshot({ path: `${out}/tunneler-1-bore-placement.png` });
  // Backspace takes the last point back; click it again.
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(150);
  const back = await page.evaluate(() => UI.bore.pts.length);
  const pe = await scr(cx + 3, cy - 3); await page.mouse.click(pe.x, pe.y); await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const c = await page.evaluate(() => { const u = getE(window._T); return { mode: R.mode, under: tunView(), task: u.task && u.task.type, n: u.task && u.task.r && u.task.r.length }; });
  check('Backspace takes a point back; Enter sends the Bore, and the Underground view goes off again', back === 2 && c.mode === 'normal' && !c.under && c.task === 'bore' && c.n >= 10, { back, c });
  // Let it cut (the game run ahead), then a Warbot through it.
  await page.evaluate(() => { for (let k = 0; k < 30 * 400 && !(S.tunnels && S.tunnels[0].op); k++) { for (const u of S.bots) if (u.owner === ME && u.type === 'worker') u.bat = 100; simStep(SIM_STEP); } });
  const d = await page.evaluate(() => ({ op: S.tunnels && S.tunnels[0].op, portals: S.buildings.filter((b) => !b.dead && b.type === 'portal').length }));
  check('the tunnel is cut and both portals stand', d.op === 1 && d.portals === 2, d);
  await page.evaluate(() => {
    const T = S.tunnels[0], a = T.p[0];
    for (let k = 0; k < 3; k++) { const w = addBot(ME, 'warbot', (a % S.W) + 0.5 - 1 + k, ((a / S.W) | 0) + 2.5); const e = T.p[T.p.length - 1]; applyOrder(ME, 'command', [[w.id], { i: e % S.W, j: ((e / S.W) | 0) - 2 }]); }
    for (let k = 0; k < 30 * 30 && !S.bots.some((u) => u.tnI); k++) simStep(SIM_STEP);
    for (let k = 0; k < 30 * 3; k++) simStep(SIM_STEP);
    closeSheet();
  });
  await page.waitForTimeout(500);
  const e = await page.evaluate(() => ({ inside: S.bots.filter((u) => u.tnI).length, under: tunView(), tag: !document.getElementById('mm-under').hidden }));
  check('normal view: robots inside, the view off, the UNDER tag shown by the minimap', e.inside >= 1 && !e.under && e.tag, e);
  await page.screenshot({ path: `${out}/tunneler-2-normal-view.png` });
  await page.keyboard.press('u');
  await page.waitForTimeout(400);
  const f = await page.evaluate(() => ({ under: tunView(), lit: document.getElementById('mm-under').classList.contains('on') }));
  check('U turns the Underground view on, and the tag lights', f.under && f.lit, f);
  await page.screenshot({ path: `${out}/tunneler-3-underground-view.png` });
  await page.keyboard.press('u');
  await page.waitForTimeout(200);
  const g = await page.evaluate(() => tunView());
  check('U again turns it off', !g, g);
  // The portal's panel: Lay road and Lay rail.
  await page.evaluate(() => { const T = S.tunnels[0]; openBuildingSheet ? openBuildingSheet(getE(T.a)) : null; });
  await page.waitForTimeout(300);
  const h = await page.evaluate(() => ({ road: !!document.getElementById('sh-tlroad'), rail: !!document.getElementById('sh-tlrail') }));
  check('a portal\'s panel offers Lay road and Lay rail', h.road && h.rail, h);
  await page.screenshot({ path: `${out}/tunneler-4-portal-panel.png` });
  // Lay road: the toast, then the panel's progress line and who is on it; the laid stretch solid on the map.
  await page.click('#sh-tlroad');
  await page.waitForTimeout(300);
  const lr = await page.evaluate(() => ({ lay: S.tunnels[0].lay, toast: document.body.innerText.includes('Road paid for'), line: document.getElementById('sheet-body').innerText }));
  check('Lay road is paid, says so, and the panel shows "Laying road: 0 of N tiles"', lr.lay === 'road' && lr.toast && /Laying road\s*0 of \d+ tiles/i.test(lr.line), lr);
  await page.evaluate(() => { const T = S.tunnels[0]; for (let k = 0; k < 30 * 200 && T.rd < Math.ceil(tunIn(T) / 2); k++) { for (const u of S.bots) if (u.owner === ME && u.type === 'worker') u.bat = 100; simStep(SIM_STEP); } refreshSheet(); });
  await page.waitForTimeout(400);
  const lp = await page.evaluate(() => ({ rd: S.tunnels[0].rd, line: document.getElementById('sheet-body').innerText }));
  check(`halfway: the panel says "${(lp.line.match(/Laying road[^\n]*\n?[^\n]*/i) || [''])[0].replace(/\n/g, ' ')}"`, lp.rd > 0 && /Laying road\s*\d+ of \d+ tiles · a Worker is laying it/i.test(lp.line), lp);
  await page.screenshot({ path: `${out}/tunneler-5-laying-road-panel.png` });
  await page.evaluate(() => closeSheet());
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/tunneler-6-road-in-progress.png` });
  // The Tunneler: a click on it selects it (it came up beside the exit portal, not on it), a right-click drives it.
  const tp = await page.evaluate(() => { const u = getE(window._T); return { ...worldToScreen(u.x, u.y), x0: u.x, y0: u.y }; });
  await page.mouse.click(tp.x, tp.y);
  await page.waitForTimeout(300);
  const sel = await page.evaluate(() => ({ sel: UI.sel.slice(), id: window._T, sheet: UI.sheetKind, back: !!document.getElementById('sh-bback') && !document.getElementById('sh-bback').hidden }));
  check('a click on the Tunneler selects it and opens its panel, with Back through tunnel', sel.sel.length === 1 && sel.sel[0] === sel.id && sel.sheet === 'bot' && sel.back, sel);
  await page.screenshot({ path: `${out}/tunneler-7-selected.png` });
  const gp = await scr(spot.cx + 5, spot.cy - 5);
  await page.mouse.click(gp.x, gp.y, { button: 'right' });
  await page.waitForTimeout(300);
  const mv = await page.evaluate(() => { const u = getE(window._T); return { task: u.task && u.task.type, i: u.task && u.task.i, j: u.task && u.task.j }; });
  check('a right-click on ground drives it there', mv.task === 'park' && mv.i === spot.cx + 5 && mv.j === spot.cy - 5, { mv, spot });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll tunneler interface checks passed');
  process.exit(fails ? 1 : 0);
})();

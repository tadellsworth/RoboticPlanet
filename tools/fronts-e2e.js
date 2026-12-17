// Browser check for Fronts (js/fronts.js), on index.html loaded from file:// (no server): a four-colony game with an army
// out toward each rival and an Army Group among them shows a card per front (and Home) above the group cards; the real
// keys work (F the front in view, F twice every warbot, F then 2 front 2, F then Shift+3 front 3 added, F1 still a
// camera spot); a card's click selects its army and its right-click menu renames it; the command view (Tab) labels
// every front; the minimap shades them. Screenshots go to outDir; then the frame time with 96 units in view, fronts on
// against off.
// Usage: node tools/fronts-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; UI.menu.players = 4; UI.menu.size = 3; });
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForFunction(() => UI.inGame && S && S.players.length === 4, null, { timeout: 30000 });
  // An army toward each rival (the rivals kept quiet), an Army Group among the North-east one, a few at home, and enemies by the East front.
  const setup = await page.evaluate(() => {
    for (let p = 1; p < 4; p++) S.players[p].aiT = 1e9;
    const B = getE(S.players[0].lander), base = { x: B.x + 0.5, y: B.y + 0.5 };
    const rv = [1, 2, 3].map((p) => frontBase(p));
    const put = (n, x, y, owner = 0) => { const us = []; for (let k = 0; k < n; k++) { const i = Math.floor(x + (k % 4) - 1.5), j = Math.floor(y + ((k / 4) | 0) - 1); const u = addBot(owner, 'warbot', i + 0.5, j + 0.5); u.ammo = 10; us.push(u); } return us; };
    const at = (r, t) => ({ x: base.x + (r.x - base.x) * t, y: base.y + (r.y - base.y) * t });
    const groups = rv.map((r, k) => { const p = at(r, 0.42 + k * 0.04); return put(12, p.x, p.y); });
    put(6, base.x + 3, base.y - 3);
    const e = at(rv[2], 0.62); put(9, e.x, e.y, 3);
    for (const u of S.bots) if (u.owner !== 0) { u.task = null; u.path = null; }
    const g = agNew(0, groups[1].slice(0, 8).map((u) => u.id));
    UI.paused = true;
    FR.t = -1e9; // (worked out every 2.5 s of game time: now, paused)
    refreshAgCards();
    return { base, rv, g, n: S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u)).length };
  });
  await page.waitForTimeout(600);
  const cards = await page.evaluate(() => ({ fronts: [...document.querySelectorAll('#agcards .frcard')].map((c) => c.textContent), groups: document.querySelectorAll('#agcards .agcard:not(.frcard)').length, list: FR.list.map((f) => [f.n, frontName(f), f.ids.length]) }));
  check('a card for each front, and Home', cards.fronts.length === 4 && /Home/.test(cards.fronts[3]), cards);
  check('three fronts, each a rival, named by the compass', cards.list.length === 3 && cards.list.every((f) => /^(North|North-east|East) front \(/.test(f[1])), cards.list);
  check('the Army Group cards are still there under them', cards.groups >= 2, cards);
  check('the group shows on its front\'s card', await page.evaluate(() => !!document.querySelector('#agcards .frcard .fr-grp')), null);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: `${out}/fronts-1-cards.png` });
  await page.screenshot({ path: `${out}/fronts-1-cards-strip.png`, clip: await page.evaluate(() => { const r = document.getElementById('agcards').getBoundingClientRect(); const m = document.getElementById('minimap').getBoundingClientRect(); return { x: Math.min(r.left, m.left) - 8, y: m.top - 8, width: Math.max(r.right, m.right) - Math.min(r.left, m.left) + 16, height: r.bottom - m.top + 16 }; }) });

  // The keys, as a person presses them.
  const sel = () => page.evaluate(() => UI.sel.length);
  const focusMap = () => page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
  await focusMap();
  const f1 = await page.evaluate(() => { const f = FR.list.find((q) => q.n === 1); centerOn(f.cx, f.cy); R.cam.z = 36; return { k: frontArmy(ME, f.id).length }; });
  await page.keyboard.press('f');
  check('F: the army on the front in view', (await sel()) === f1.k, { sel: await sel(), f1 });
  await page.keyboard.press('f');
  const every = await page.evaluate(() => armyIds(ME).length);
  check('F twice quickly: every warbot', (await sel()) === every, { sel: await sel(), every });
  await page.waitForTimeout(600);
  await page.keyboard.press('f'); await page.keyboard.press('2');
  const f2 = await page.evaluate(() => { const f = FR.list.find((q) => q.n === 2); return { k: frontArmy(ME, f.id).length, cam: Math.hypot(R.cam.x - f.cx, R.cam.y - f.cy) }; });
  check('F then 2: front 2\'s army, the camera on it', (await sel()) === f2.k && f2.cam < 1, { sel: await sel(), f2 });
  await page.waitForTimeout(600);
  await page.keyboard.press('f'); await page.keyboard.press('2'); await page.keyboard.press('f'); await page.keyboard.press('Shift+Digit3');
  const f3 = await page.evaluate(() => frontArmy(ME, FR.list.find((q) => q.n === 3).id).length);
  check('F then Shift+3: front 3 added', (await sel()) === f2.k + f3, { sel: await sel(), f2, f3 });
  await page.waitForTimeout(1500);
  const cg = await page.evaluate(() => { UI.sel = []; return 0; });
  await page.keyboard.press('3');
  check('a number long after F is a control group again (no front picked)', (await sel()) === cg, await sel());
  await page.evaluate(() => { R.cam.x = 10; R.cam.y = 10; saveCamSpot(1); R.cam.x = 40; R.cam.y = 40; });
  await page.keyboard.press('F1');
  check('F1 is still a camera spot', await page.evaluate(() => Math.abs(R.cam.x - 10) < 3 || R.cam.x < 30), await page.evaluate(() => [R.cam.x, R.cam.y]));

  // A card: click selects its army and goes there; right-click renames it.
  await page.click('#agcards .frcard[data-f]');
  const c1 = await page.evaluate(() => { const f = FR.list[0]; return { k: frontArmy(ME, f.id).length, sel: UI.sel.length, cam: Math.hypot(R.cam.x - f.cx, R.cam.y - f.cy) }; });
  check('a front card: its army selected, the camera there', c1.k === c1.sel && c1.cam < 1, c1);
  await page.click('#agcards .frcard[data-f]', { button: 'right' });
  check('right-click: the front menu', await page.evaluate(() => !!document.getElementById('frmenu')), null);
  await page.screenshot({ path: `${out}/fronts-2-menu.png` });
  await page.fill('#fr-name', 'Ridge line');
  await page.click('#frmenu [data-a="name"]');
  await page.waitForTimeout(400);
  check('renamed', await page.evaluate(() => frontName(FR.list[0]) === 'Ridge line' && document.querySelector('#agcards .frcard').textContent.includes('Ridge line')), null);
  // An order to the front's army counts (the Missions' goal).
  const sent = await page.evaluate(() => { const f = FR.list[1]; frontGo(f.n, false); const before = S.players[0].stats.frontSent || 0; return { before, picked: frontPicked() }; });
  check('a front picked: its next order is marked', sent.picked, sent);

  // The command view, and the minimap.
  await page.evaluate(() => { UI.sel = []; refreshSelection(); });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(500);
  check('Tab: the command view', await page.evaluate(() => !!UI.cmdView && cmdViewOn()), null);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: `${out}/fronts-3-command-view.png` });
  await page.screenshot({ path: `${out}/fronts-4-minimap.png`, clip: await page.evaluate(() => { const m = document.getElementById('minimap').getBoundingClientRect(); return { x: m.left - 6, y: m.top - 6, width: m.width + 12, height: m.height + 12 }; }) });
  await page.keyboard.press('Tab');

  // Frame time: 96 of your units in view, the fronts on against off (median of runs; the software canvas jitters).
  const ft = await page.evaluate(() => {
    const B = getE(S.players[0].lander), rv = frontBase(2);
    const cx = (B.x + rv.x) / 2, cy = (B.y + rv.y) / 2;
    for (let k = 0; k < 48; k++) addBot(0, 'warbot', Math.floor(cx + (k % 8) - 4) + 0.5, Math.floor(cy + ((k / 8) | 0) - 3) + 0.5);
    centerOn(cx, cy); R.cam.z = 16;
    frontsCompute(ME);
    const n = S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u)).length;
    const time = (k) => { const t0 = performance.now(); for (let q = 0; q < k; q++) render(1 / 60); return (performance.now() - t0) / k; };
    const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
    const on = [], off = [], comp = [], card = [], draw = [], mmOn = [], mmOff = [];
    UI.cmdView = true; // (the command view: the fronts' rings and labels drawn every frame)
    for (let r = 0; r < 7; r++) {
      time(3); on.push(time(15));
      const keep = FR.list; FR.list = []; time(3); off.push(time(15)); FR.list = keep;
      let t0 = performance.now(); for (let q = 0; q < 20; q++) frontsCompute(ME); comp.push((performance.now() - t0) / 20);
      const z = R.cam.z, ox = R.w / 2 - R.cam.x * z, oy = R.h / 2 - R.cam.y * z;
      t0 = performance.now(); for (let q = 0; q < 20; q++) drawFrontsCmd(R.ctx, ox, oy, z); draw.push((performance.now() - t0) / 20);
      t0 = performance.now(); for (let q = 0; q < 20; q++) renderMinimap(); mmOn.push((performance.now() - t0) / 20);
      FR.list = []; t0 = performance.now(); for (let q = 0; q < 20; q++) renderMinimap(); mmOff.push((performance.now() - t0) / 20); FR.list = keep;
      t0 = performance.now(); for (let q = 0; q < 20; q++) { FR.t = S.time; refreshAgCards(); } card.push((performance.now() - t0) / 20);
    }
    UI.cmdView = false;
    return { n, on: +med(on).toFixed(2), off: +med(off).toFixed(2), compute: +med(comp).toFixed(3), cards: +med(card).toFixed(3), draw: +med(draw).toFixed(3), mm: +(med(mmOn) - med(mmOff)).toFixed(3) };
  });
  console.log(`frame time (ms, this machine, software GL, command view): ${ft.n} units, fronts drawn ${ft.on} | not ${ft.off} (their rings and labels alone ${ft.draw}, on the minimap ${ft.mm}); working the fronts out: ${ft.compute} ms (every 2.5 s of game time); the cards: ${ft.cards} ms (4 times a second)`);
  check('fronts cost little: 90+ units, drawing them under 1.5 ms (software canvas, the whole map in view), working them out under 2 ms, the cards under 3 ms', ft.n >= 90 && ft.draw + Math.max(0, ft.mm) < 1.5 && ft.compute < 2 && ft.cards < 3, ft);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'all passed');
  process.exit(fails ? 1 : 0);
})();

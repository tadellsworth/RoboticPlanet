// Browser check for what Titanium (js/titanium.js, js/plate.js; the Titanium switch, advOn) says on the screen, on index.html
// from file://. Custom Game: the planet's preview says it doesn't draw Titanium, and The Gray Sound says it has none. The
// Game info (the pause menu) says which way the nearest deposit lies. Picking the Plate Mill too early says when it opens; at 12:00 a message
// does. FIND: a deposit behind the open list has an arrow beside the list, clear of the army cards. A button on a panel in two
// columns stays with the words under it. An army's own panel counts its Plate; so does its card, whose first row never runs over
// its edge, whatever else it says. An Ore Mine's panel says it digs Titanium. No page errors, no failed frames.
// Usage: node tools/titanium-e2e.js [outDir]        (outDir: screenshots)
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '', url = process.env.PAGE || 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(90000);
  const errors = [], shot = (f) => (out ? page.screenshot({ path: path.join(out, f) }) : null);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /frame failed|Uncaught/.test(m.text())) errors.push(m.text().slice(0, 300)); }); // (the game catches a failed frame and only says so there)
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; try { localStorage.setItem('botfall.tutAsked', '1'); } catch (e) { /* */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await page.waitForTimeout(1000);

  // Custom Game
  await page.click('#m-customise'); await page.waitForTimeout(700);
  const dims = await page.evaluate(() => {
    UI.menu.mode = 'versus'; UI.menu.shape = 0; UI.menu.shapeRnd = false; UI.menu.titan = 0; syncMenu();
    const say = () => document.getElementById('m-pv-dims').textContent, l = [say()];
    UI.menu.titan = 1; syncMenu(); l.push(say());
    UI.menu.shape = SHAPE_PRESETS.findIndex((p) => p.ocean); syncMenu(); l.push(say(), menuTitanWhy());
    UI.menu.shape = 0; UI.menu.seed = 31; syncMenu(); return l;
  });
  check("the preview says it doesn't draw Titanium, only with the switch on; none on The Gray Sound", !/Titanium/.test(dims[0]) && /, Titanium not drawn$/.test(dims[1]) && !/Titanium/.test(dims[2]) && dims[3] === 'Not on this map', dims);
  await shot('titanium-setup.png');

  // The start
  await page.evaluate(() => { startNewGame(); }); await page.waitForFunction(() => UI.inGame && S && S.settings.advanced === true); await page.waitForTimeout(1200);
  const start = await page.evaluate(() => {
    const L = getE(S.players[0].lander), s = tiSpots().filter((q) => q.ts.length === 1).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0], li = ((gameBrief() || {}).items || []).map((l) => l.text).filter((t) => /^Titanium:/.test(t));
    if (UI.briefing) closeBriefing();
    return [li, dirText(L, s)];
  });
  check(`Game info says where the nearest deposit lies: your own spot, never one in the middle (${start[1]})`, start[0].length === 1 && start[0][0].includes('the nearest ' + start[1]), start);
  const early = await page.evaluate(() => { S.players[1].ai = null; enterPlaceMode('platemill'); const t = document.getElementById('banner-text').innerText; return t; });
  check('the Plate Mill picked too early: when it opens', /^The Plate Mill opens 12 minutes into a game/.test(early), early);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { S.time = ADV.at - 1; S.tick = Math.round(S.time * 30); UI.paused = false; for (let k = 0; k < 60; k++) simStep(SIM_STEP); });
  await page.waitForTimeout(900);
  check('a message at 12:00', await page.evaluate(() => [...document.querySelectorAll('.toast')].some((e) => e.getClientRects().length && /Plate Mill and the Machine Shop can be built now/.test(e.textContent))));

  // FIND, with an army on the cards
  const army = await page.evaluate(() => {
    UI.paused = true; const L = getE(S.players[0].lander), us = [];
    for (let k = 0; k < 6; k++) us.push(addBot(0, 'warbot', L.x + 0.5, L.y + 3.5));
    const g = agById(agNew(0, us.map((u) => u.id))); for (const u of us.slice(0, 4)) u.pl = plateFull(u.type);
    return g.id;
  });
  await page.click('#mm-res'); await page.waitForTimeout(500); await page.click("#rhl-pick [data-k='titanium']"); await page.waitForTimeout(700);
  const find = await page.evaluate(async () => {
    const q = document.getElementById('rhl-pick').getBoundingClientRect(), cards = document.getElementById('agcards').getBoundingClientRect(), s = tiSpots().sort((a, b) => b.y - a.y)[0], p = worldToScreen(s.x, s.y), z = R.cam.z;
    R.cam.x += (p.x - (q.left + q.right) / 2) / z; R.cam.y += (p.y - (q.top + q.bottom) / 2) / z; // (that deposit right behind the list)
    await new Promise((r) => setTimeout(r, 900));
    const at = worldToScreen(s.x, s.y);
    return { behind: at.x > q.left && at.x < q.right && at.y > q.top && at.y < q.bottom, edge: Math.min(q.left, cards.width && cards.top < q.bottom && cards.bottom > q.top ? cards.left : Infinity), y: at.y, arrows: RHL.arrows.map((a) => [Math.round(a.x), Math.round(a.y), a.F.x === s.x && a.F.y === s.y]), list: [q.left, q.top, q.right, q.bottom] };
  });
  const mine = find.arrows.find((a) => a[2]), under = find.arrows.filter((a) => a[0] + 16 > find.edge && a[1] > find.list[1] && a[1] < find.list[3]);
  check('FIND: a deposit behind the open list has an arrow beside it, and no arrow lies under the list or the army cards', find.behind && !!mine && mine[0] + 16 <= find.edge && Math.abs(mine[1] - find.y) < 3 && !under.length, find);
  await shot('titanium-find.png');
  await page.evaluate(() => { rhlSet(RHL.on, true); rhlPickOpen(false); });

  // Panels
  const row = await page.evaluate((id) => { openAgSheet(agById(id)); return [...document.querySelectorAll('#sheet .kv')].map((e) => e.textContent).filter((t) => /Plate/.test(t)); }, army);
  check("an army's own panel says how many of it wear Plate", row.length === 1 && /4 of 6 wear it/.test(row[0]), row);
  const cards = await page.evaluate((id) => {
    const L = getE(S.players[0].lander), g = agById(id), us = agMembers(g), was = us.map((u) => [u, u.ammo, u.pl]), more = [], loose = [], bad = [], said = {}, sel = [UI.sel, UI.selSet];
    for (let k = 0; k < 42; k++) more.push(addBot(0, 'warbot', L.x + 0.5 + (k % 8) * 0.4, L.y + 4.5 + ((k / 8) | 0) * 0.4));
    for (let k = 0; k < 28; k++) loose.push(addBot(0, 'warbot', L.x + 9 + (k % 7) * 0.5, L.y + 6 + ((k / 7) | 0) * 0.5));
    const all = us.concat(more); for (const u of all) u.pl = plateFull(u.type);
    for (const n of [6, 14, 28, 48]) for (const own of [0, 1]) for (const ammo of [99, 1, 0]) for (const add of [0, 9, 28]) { // (in the page only, the game standing still)
      all.forEach((u, k) => { if (k < n) u.grp = g.id; else delete u.grp; u.ammo = ammo; }); if (own) g.paused = 1; else delete g.paused;
      UI.sel = loose.slice(0, add).map((u) => u.id); UI.selSet = new Set(UI.sel); refreshAgCards();
      const r = document.querySelector('#agcards .agcard.army .ag-r1'), c = r.querySelector('.ag-count'), q = r.getBoundingClientRect(), over = Math.max(...[...r.children].map((e) => e.getBoundingClientRect().right)) - (q.right - 8);
      if (over > 0.5 || !c.getClientRects().length) bad.push([n, own, ammo, add, Math.round(over), r.textContent]);
      if (n === 14) said[[own, ammo, add]] = r.textContent;
    }
    delete g.paused; for (const u of more.concat(loose)) { delete u.grp; killBot(u, true); } for (const [u, a, p] of was) { u.grp = g.id; u.ammo = a; if (p) u.pl = p; else delete u.pl; }
    [UI.sel, UI.selSet] = sel; refreshAgCards(); return { bad, said };
  }, army);
  const say = cards.said;
  check("an army's card in Plate: its first row never runs over the edge, with Your orders, a warning about Ammo or Add, up to 48 robots", !cards.bad.length, cards.bad.slice(0, 6));
  check('and says Plate 14 of 14; Plate 14 beside Your orders or the warning; nothing of it beside Add 9', /Plate 14 of 14Rally14$/.test(say['0,99,0']) && /Your ordersPlate 1414$/.test(say['1,99,0']) && /14 no AmmoPlate 1414$/.test(say['0,0,0']) && /Add 914$/.test(say['0,99,9']) && !/Plate/.test(say['0,99,9'] + say['1,99,9']), say);
  const mineSays = await page.evaluate(() => { const L = getE(S.players[0].lander), b = addBuilding(0, 'mine', L.x + 3, L.y + 3, true); openBuildingSheet(b); const t = document.querySelector('#sheet p.desc').textContent; closeSheet(); destroyBuilding(b, true); return t; });
  check("an Ore Mine's panel says it digs Titanium", /digs Ore from nearby veins.*Titanium/.test(mineSays), mineSays);
  const split = await page.evaluate(async () => {
    const L = getE(S.players[0].lander), s = [...Array(400).keys()].map((k) => [L.x - 10 + (k % 20), L.y - 10 + ((k / 20) | 0)]).find(([i, j]) => canPlace(0, 'platemill', i, j, true).ok), b = addBuilding(0, 'platemill', s[0], s[1], true);
    openBuildingSheet(b); await new Promise((r) => setTimeout(r, 800));
    const flow = document.querySelector('#sheet .sheet-flow'), sp = document.createElement('div'), bad = []; flow.prepend(sp); let n = 0;
    for (let h = 0; h < 700; h += 6) { // (whatever stands above it: every height the columns can break at)
      sp.style.height = h + 'px';
      for (const e of flow.querySelectorAll(':scope > .btn')) { const w = e.nextElementSibling; if (!w || !w.matches('.hint')) continue; n++; if (Math.abs(e.getBoundingClientRect().x - w.getBoundingClientRect().x) > 40) bad.push(h + ' ' + e.innerText); }
    }
    sp.remove(); return { cols: getComputedStyle(flow).columnCount, n, bad: bad.length, first: bad[0] };
  });
  check(`a button on a panel in two columns stays with the words under it (${split.n} looks)`, split.cols === '2' && split.n > 100 && !split.bad, split);
  await shot('titanium-panel.png');
  const eco = await page.evaluate(async () => {
    const L = getE(S.players[0].lander), spot = (t) => [...Array(400).keys()].map((k) => [L.x - 10 + (k % 20), L.y - 10 + ((k / 20) | 0)]).find(([i, j]) => canPlace(0, t, i, j, true).ok), put = (t) => { const q = spot(t); return addBuilding(0, t, q[0], q[1], true); };
    const had = new Set(S.buildings.map((b) => b.id)), a = put('smelter'), b = put('smelter'), c = put('smelter'); a.mpT = 300; a.mpOn = true; b.mpOn = true; // (one running on them, one waiting for its first, one with none)
    openEconomy('good', 'mparts'); UI.ecSide = 'use'; EC.d = null; refreshEconomy(performance.now()); await new Promise((r) => setTimeout(r, 900));
    const L1 = [...document.querySelectorAll('#ec-list .wf-li')].map((e) => [+e.dataset.at, e.textContent]).filter((q) => !had.has(q[0])), tab = document.querySelector('#ec-side .on').textContent;
    return { rows: L1, ids: [a.id, b.id, c.id], tab, want: partsUsers(0).map((q) => q.id), flow: document.getElementById('ec-flow').textContent };
  });
  check("the Economy panel's Used by lists the buildings that run on Machine Parts and how long they have, and no others", eco.rows.length === eco.want.length && eco.rows.every((q) => eco.want.includes(q[0])) && !eco.want.includes(eco.ids[2]) && eco.rows.some((q) => /\d+ minutes left/.test(q[1])) && eco.rows.some((q) => /Waiting for more/.test(q[1])) && eco.tab === 'Used by ' + eco.want.length, eco);
  await shot('titanium-economy.png');
  check('no page errors, no failed frames', !errors.length, errors.slice(0, 5));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

// Browser check for Commanders (js/sim.js "Commanders", js/fronts.js), on index.html loaded from file:// (no server), by
// clicking as a person does: a front card's right-click menu assigns a commander (style, Hold a line, three clicks on the
// map, Done); an Army Group's panel assigns another (Push, a click on an enemy Outpost); both work while the game runs;
// the panel sets the style and the share and dismisses it; robots given an order pause it and Back to order brings them
// back. Screenshots go to outDir.
// Usage: node tools/commander-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 940 }, deviceScaleFactor: 2 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; UI.menu.players = 3; UI.menu.size = 3; UI.menu.seed = 21; });
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForFunction(() => UI.inGame && S && S.players.length === 3, null, { timeout: 60000 });
  // Two armies out, one toward each rival (the rivals kept quiet): 14 with an Outpost behind them and an enemy one with
  // guns ahead of them, and 12 that raiders come at.
  const setup = await page.evaluate(() => {
    for (let p = 1; p < 3; p++) { S.players[p].aiT = 1e9; S.players[p].ai = true; }
    const B = getE(S.players[0].lander), base = { x: B.x + 0.5, y: B.y + 0.5 }, z = S.zone[tIdx(B.x + 1, B.y)];
    const near = (x, y) => { for (let r = 0; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const i = Math.floor(x) + di, j = Math.floor(y) + dj; if (Math.max(Math.abs(di), Math.abs(dj)) === r && inMap(i, j) && i > 3 && j > 3 && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z) return [i, j]; } return null; };
    const put = (types, x, y, owner = 0) => types.map((t, k) => { const s = near(x + (k % 4) - 1.5, y + ((k / 4) | 0) - 1), u = addBot(owner, t, s[0] + 0.5, s[1] + 0.5); return u; });
    const rv = [1, 2].map((p) => frontBase(p)), at = (r, t) => ({ x: base.x + (r.x - base.x) * t, y: base.y + (r.y - base.y) * t });
    const A = at(rv[0], 0.42), H = at(rv[1], 0.45), T = at(rv[0], 0.75);
    const mix = ['bulwark', 'bulwark', 'railgunner', 'railgunner', 'arccaster', 'skirmisher', 'skirmisher', 'warbot', 'warbot', 'warbot', 'warbot', 'warbot', 'warbot', 'warbot'];
    const a = put(mix, A.x, A.y), h = put(['bulwark', 'railgunner', ...Array(10).fill('warbot')], H.x, H.y);
    const o = near(A.x - (T.x - A.x) * 0.15, A.y - (T.y - A.y) * 0.15), O = addBuilding(0, 'outpost', o[0], o[1], true); O.stock.ammo = 300;
    const t = near(T.x, T.y), E = addBuilding(1, 'outpost', t[0], t[1], true); E.stock.ammo = 200;
    const an = Math.atan2(A.y - T.y, A.x - T.x);
    for (const [ty, da, r] of [['turret', -0.5, 3], ['turret', 0.5, 3], ['minigun', 0, 3.5]]) { const s = near(t[0] + Math.cos(an + da) * r, t[1] + Math.sin(an + da) * r), g = addBuilding(1, ty, s[0], s[1], true); g.stock.ammo = 60; g.stock.crystal = 60; if (ty === 'turret') g.shots = 4; }
    const foes1 = put(Array(6).fill('warbot'), t[0], t[1], 1); for (const u of foes1) { u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y), target: 0 }; }
    computeZones(); computeTerritory();
    const g = agNew(0, a.map((u) => u.id));
    UI.paused = true; FR.t = -1e9; refreshAgCards();
    window.E2E = { E: E.id, h: h.map((u) => u.id), H, rv1: rv[1], g };
    return { fronts: FR.list.map((f) => [f.n, frontName(f), f.ids.length]), H, T: t };
  });
  check('two fronts', setup.fronts.length === 2, setup);
  await page.evaluate(() => { UI.paused = false; }); // (a paused map takes no clicks)
  // Hold, from the front's card.
  const hf = await page.evaluate(() => FR.list.find((f) => f.ids.includes(E2E.h[0])).id);
  await page.click(`#agcards .frcard[data-f="${hf}"]`, { button: 'right' });
  await page.waitForSelector('#fr-cmd');
  await page.screenshot({ path: `${out}/commander-1-front-menu.png` });
  await page.click('#fr-cmd');
  await page.waitForSelector('#cmd-hold');
  await page.click('#cmd-st-0');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/commander-2-assign.png` });
  check('the panel says what it takes', await page.evaluate(() => /takesthe 12 robots on this frontIntoa new Army Group/.test(document.getElementById('sheet').textContent)), await page.evaluate(() => document.getElementById('sheet').textContent.slice(0, 500)));
  await page.click('#cmd-hold');
  // Three points across the way in, 7 tiles apart, the camera over them.
  const pts = await page.evaluate(() => {
    const { H, rv1 } = E2E, a = Math.atan2(rv1.y - H.y, rv1.x - H.x), c = [H.x + Math.cos(a) * 4, H.y + Math.sin(a) * 4];
    R.cam.z = 40; centerOn(c[0], c[1]);
    return [-7, 0, 7].map((d) => agSpot(Math.floor(c[0] - Math.sin(a) * d), Math.floor(c[1] + Math.cos(a) * d)));
  });
  await page.waitForTimeout(300);
  for (const p of pts) { const s = await page.evaluate(([i, j]) => { const q = worldToScreen(i + 0.5, j + 0.5), r = document.getElementById('game').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }, p); await page.mouse.click(s[0], s[1]); await page.waitForTimeout(450); }
  await page.screenshot({ path: `${out}/commander-3-drawing.png` });
  await page.click('#banner-ok');
  await page.waitForTimeout(400);
  const hold = await page.evaluate(() => { const g = agList(ME).find((q) => cmdOn(q)); return g && { ord: g.ord, n: agMembers(g).length, h: UI.sheetKind }; });
  check('Hold: a commander on a new group of the front\'s 12, with the line and the style picked', !!hold && hold.n === 12 && hold.ord.goal === 'line' && hold.ord.pts.length === 3 && hold.ord.st === 0 && hold.h === 'agroup', hold);
  // Push, from the group's own panel.
  await page.evaluate(() => closeSheet());
  await page.click('#agcards .agcard[data-g="1"]', { button: 'right' });
  await page.waitForSelector('#cmd-assign');
  await page.click('#cmd-assign');
  await page.waitForSelector('#cmd-push');
  await page.click('#cmd-st-1');
  await page.click('#cmd-push');
  await page.evaluate(() => { const b = getE(E2E.E); R.cam.z = 40; centerOn(b.x, b.y); });
  await page.waitForTimeout(300);
  { const s = await page.evaluate(() => { const b = getE(E2E.E), q = worldToScreen(b.x + 0.5, b.y + 0.5), r = document.getElementById('game').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }); await page.mouse.click(s[0], s[1]); }
  await page.waitForTimeout(400);
  const push = await page.evaluate(() => { const g = agByN(1); return { ord: g.ord, say: agDoing(g), sh: [...document.querySelectorAll('#cmd-sh')].map((e) => e.textContent) }; });
  check('Push: the group has a commander after that Outpost', push.ord.k === 'cmd' && push.ord.goal === 'push' && push.ord.tb === await page.evaluate(() => E2E.E), push);
  check('shares: 50% for the first, half the rest for the second', push.ord.sh === 30 || push.ord.sh === 20, push);
  await page.click('#cmd-sh-down');
  check('a smaller share', (await page.evaluate(() => agByN(1).ord.sh)) === push.ord.sh - 10, null);
  await page.screenshot({ path: `${out}/commander-4-panel.png` });
  await page.evaluate(() => closeSheet());
  // On with the game: until it has set off, then the command view.
  const run = (n, until) => page.evaluate(([k, u]) => { const f = new Function('return ' + u); for (let i = 0; i < k * 30; i++) { simStep(SIM_STEP); if (i % 15 === 0 && f()) return true; } return false; }, [n, until]);
  check('it gathers and sets off', await run(120, "agByN(1).ord.ph === 'go' && agByN(1).ord.wi > 0"), await page.evaluate(() => agByN(1).ord));
  await page.keyboard.press('Tab');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/commander-5-command-view.png` });
  await page.keyboard.press('Tab');
  await page.evaluate(() => { UI.paused = true; }); // (stepped by hand from here)
  // Raiders at the line, and the camera there.
  await page.evaluate(() => { const { H, rv1 } = E2E, a = Math.atan2(rv1.y - H.y, rv1.x - H.x); let k = 0; for (let q = 0; k < 7 && q < 80; q++) { const s = agSpot(Math.floor(H.x + Math.cos(a) * 15 + (q % 4)), Math.floor(H.y + Math.sin(a) * 15 + (q >> 2))); if (!s) continue; const u = addBot(2, 'warbot', s[0] + 0.5, s[1] + 0.5); u.task = { type: 'attack', target: S.players[0].lander }; k++; } });
  await run(60, "agList(ME).some((g) => cmdOn(g) && g.ord.goal === 'line' && g.ord.say === 'meet' && S.time - (g.hitT || -99) < 2)");
  await page.evaluate(() => { const g = agList(ME).find((q) => q.ord.goal === 'line'), r = rallyById(g.flag); R.cam.z = 44; centerOn(r.x, r.y); FR.t = -1e9; refreshAgCards(); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/commander-6-hold-line.png` });
  await run(90, "agByN(1).ord.ph === 'strike' && S.time - (agByN(1).hitT || -99) < 2");
  await page.evaluate(() => { const b = getE(E2E.E); R.cam.z = 44; centerOn(b.x, b.y); FR.t = -1e9; refreshAgCards(); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/commander-7-strike.png` });
  check('the card says what it is doing', await page.evaluate(() => document.querySelector('#agcards .agcard[data-g="1"] .ag-doing').textContent === agDoing(agByN(1))), await page.evaluate(() => agDoing(agByN(1))));
  check('the Outpost is taken', await run(240, 'getE(E2E.E) && (getE(E2E.E).dead || getE(E2E.E).owner === ME)'), await page.evaluate(() => [agByN(1).ord, agDoing(agByN(1))]));
  // Hands on: an order of yours pauses it, Back to order brings them back, Dismiss leaves a group on Hold.
  await page.evaluate(() => { const g = agByN(1), u = agMembers(g)[0]; ORDERS.command(ME, [u.id], { i: Math.floor(u.x) + 1, j: Math.floor(u.y) }); });
  check('an order of yours pauses it', await page.evaluate(() => agByN(1).paused === 1 && /Paused/.test(agDoing(agByN(1)))), await page.evaluate(() => [agByN(1).paused, agDoing(agByN(1))]));
  await page.evaluate(() => { UI.paused = false; refreshAgCards(); });
  await page.click('#agcards .agcard[data-g="1"]', { button: 'right' });
  await page.click('#ag-resume');
  check('Back to order: the commander goes on', await page.evaluate(() => { const g = agByN(1); return !g.paused && cmdOn(g); }), null);
  await page.click('#cmd-dismiss');
  await page.waitForTimeout(200);
  check('dismissed: an ordinary group on Hold', await page.evaluate(() => { const g = agByN(1); return g.ord.k === 'hold' && !!document.getElementById('cmd-assign'); }), await page.evaluate(() => agByN(1).ord));
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'commander e2e: all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

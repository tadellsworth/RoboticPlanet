// Browser check for three things an army's commander can do (js/armies.js, js/warmap.js), by clicking as a person does: the strength check beside the mouse while a target is
// picked (Push at a target), Fall back to a line, and Escort (a road clicked, then further along it). Screenshots go to outDir.
// Usage: node tools/commander-orders-e2e.js [outDir]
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
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load|Fetch API cannot load file:/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ } });
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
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
    const put = (types, x, y, owner = 0) => types.map((t, k) => { const s = near(x + (k % 4) - 1.5, y + ((k / 4) | 0) - 1), u = addBot(owner, t, s[0], s[1]); return u; });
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
  await page.evaluate(() => {
    const { H, E } = E2E, e = getE(E); window.go = (x, y, z) => { R.cam.z = z; centerOn(x, y); }; window.at = (i, j) => { const q = worldToScreen(i + 0.5, j + 0.5), r = document.getElementById('game').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; };
    const x0 = Math.floor(H.x), y0 = Math.floor(H.y), n = []; for (let k = -14; k <= 14; k++) { const t = tIdx(x0 + k, y0 + 3); if (inMap(x0 + k, y0 + 3)) { S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; if (!S.bAt[t]) { setRoad(x0 + k, y0 + 3, true); n.push([x0 + k, y0 + 3]); } } } computeZones(); E2E.road = n; E2E.exy = [e.x, e.y]; UI.paused = false; refreshAgCards();
  });
  const click = async (p) => { const s = await page.evaluate(([i, j]) => at(i, j), p); await page.mouse.move(s[0] - 3, s[1]); await page.mouse.move(s[0], s[1]); await page.waitForTimeout(350); await page.mouse.click(s[0], s[1]); await page.waitForTimeout(400); };
  // The strength check.
  const card = '#agcards .agcard[data-g="1"] [data-a="cmd"]', e = await page.evaluate(() => { const [x, y] = E2E.exy; go(x, y, 40); return E2E.exy; });
  await page.click(card); await page.waitForSelector('#cmd-push'); await page.screenshot({ path: `${out}/orders-1-menu.png` });
  check('the menu has the two new goals', await page.evaluate(() => !!document.getElementById('cmd-fall') && !!document.getElementById('cmd-escort')));
  await page.click('#cmd-push'); await page.evaluate(([x, y]) => go(x, y, 40), e); await page.waitForTimeout(300);
  let s = await page.evaluate(([i, j]) => at(i, j), e); await page.mouse.move(s[0] - 4, s[1]); await page.mouse.move(s[0], s[1]); await page.waitForTimeout(1200);
  const L = await page.evaluate(() => WM.pick && WM.pick.size); await page.screenshot({ path: `${out}/orders-2-strength.png` });
  check('picking a target says how strong its defense is and how many robots to send', !!L && /^(Light|Medium|Strong|Very strong) defense: \d+ gun|^Not scouted yet/.test(L[0]) && /You have \d+ robots/.test(L[1]), L);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // Fall back to a line: two clicks behind the army.
  const b = await page.evaluate(() => { const g = agByN(1), c = cmdMiddle(agMembers(g)), B = getE(S.players[0].lander), d = Math.hypot(B.x - c.x, B.y - c.y), ux = (B.x - c.x) / d, uy = (B.y - c.y) / d, m = [c.x + ux * 9, c.y + uy * 9]; go((c.x + m[0]) / 2, (c.y + m[1]) / 2, 34); return [-7, 7].map((k) => [Math.floor(m[0] - uy * k), Math.floor(m[1] + ux * k)]); });
  await page.click(card); await page.click('#cmd-fall'); await click(b[0]); await click(b[1]); await page.screenshot({ path: `${out}/orders-3-fall-pick.png` });
  await page.click('#banner-ok'); await page.waitForTimeout(1500);
  const f = await page.evaluate(() => { const g = agByN(1), o = g.ord; return { goal: o.goal, ph: o.ph, say: armySay(g, agStats(g)), short: cmdGoalShort(o) }; }); await page.screenshot({ path: `${out}/orders-4-fall.png` });
  check('Fall back to a line: the army is on its way there, and its card says so', f.goal === 'line' && f.ph === 'fall' && /^Falling back/.test(f.say), f);
  // Escort: a click on the road, one further along it.
  const r = await page.evaluate(() => { const q = E2E.road, m = q[q.length >> 1]; go(m[0], m[1], 34); return [q[2], q[q.length - 3]]; });
  await page.click(card); await page.click('#cmd-escort'); await page.waitForTimeout(300); await click(r[0]);
  const one = await page.evaluate(() => ({ ok: !document.getElementById('banner-ok').disabled, t: document.getElementById('banner-text').textContent })); await click(r[1]); await page.screenshot({ path: `${out}/orders-5-escort-pick.png` });
  check('one click on a road is enough; the banner says how long it is', one.ok && /The road to guard: \d+ tiles/.test(one.t), one);
  await page.click('#banner-ok'); await page.waitForTimeout(2500);
  const x = await page.evaluate(() => { const g = agByN(1), o = g.ord; return { goal: o.goal, n: (o.rt || []).length, say: armySay(g, agStats(g)), short: cmdGoalShort(o), route: !!(WM.A && 1) }; }); await page.screenshot({ path: `${out}/orders-6-escort.png` });
  check('Escort: the army guards that road', x.goal === 'escort' && x.n > 5 && x.short === 'Escort: road', x);
  // Defend an area: two clicks for a circle; then a shape drawn by dragging.
  const c = await page.evaluate(() => { const m = cmdMiddle(agMembers(agByN(1))), x = Math.floor(m.x), y = Math.floor(m.y); go(x, y, 26); return [x, y]; }), mv = async (i, j) => { const q = await page.evaluate(([a, b]) => at(a, b), [i, j]); await page.mouse.move(q[0], q[1], { steps: 4 }); };
  await page.click(card); await page.click('#cmd-area'); await page.waitForTimeout(300); await click(c); await mv(c[0] + 7, c[1]); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/orders-8-circle.png` });
  await click([c[0] + 7, c[1]]); await page.waitForTimeout(1500); let k = await page.evaluate(() => { const g = agByN(1), o = g.ord; return { goal: o.goal, pts: o.pts, say: armySay(g, agStats(g)), mode: UI.mode }; }); await page.screenshot({ path: `${out}/orders-9-circle-on.png` });
  check('Defend an area: two clicks give a circle, and the order goes at once', k.goal === 'area' && k.pts.length === 2 && Math.abs(k.pts[1][0] - k.pts[0][0]) === 7 && /^Guarding the area|^Meeting|enem/i.test(k.say), k);
  await page.click(card); await page.click('#cmd-area'); await page.waitForTimeout(300); const sh = [[-9, -5], [0, -7], [9, -5], [8, 1], [1, 0], [0, 6], [-8, 5], [-10, 0]]; await mv(c[0] + sh[0][0], c[1] + sh[0][1]); await page.mouse.down(); for (const q of sh.slice(1)) await mv(c[0] + q[0], c[1] + q[1]);
  await page.waitForTimeout(400); await page.screenshot({ path: `${out}/orders-10-draw.png` }); await page.mouse.up(); await page.waitForTimeout(1500);
  k = await page.evaluate(() => { const g = agByN(1), o = g.ord; return { goal: o.goal, pts: o.pts, short: cmdGoalShort(o) }; }); await page.screenshot({ path: `${out}/orders-11-drawn.png` });
  check('Defend an area: a shape drawn by dragging', k.goal === 'area' && k.pts.length > 4 && k.pts.length <= 24 && k.short === 'Defend an area', k);
  // The Theater commander's pick says it too, for all the armies that would go.
  await page.evaluate(([x, y]) => { setMode('staffpick'); UI.staffPick = 'war'; showBanner(STF_WAR_ASK, null, 'Cancel'); go(x, y, 40); }, e); await page.waitForTimeout(300);
  s = await page.evaluate(([i, j]) => at(i, j), e); await page.mouse.move(s[0] - 4, s[1]); await page.mouse.move(s[0], s[1]); await page.waitForTimeout(1200);
  const w = await page.evaluate(() => WM.staff && WM.staff.L); await page.screenshot({ path: `${out}/orders-7-theater.png` });
  check('the Theater commander\'s pick says how strong the base is', !!w && /defense|scouted/.test(w[0]) && /You have \d+ robot/.test(w[1]), w);
  check('no errors', errors.length === 0, errors.slice(0, 5));
  await browser.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})();

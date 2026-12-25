// Browser check for Territories (js/territories.js, js/territories-ui.js), on index.html loaded from file:// (no server), by
// clicking as a person does: Custom game, Victory, Territories; the briefing, the card at the top and the minimap; a click
// on a mast opens its panel; "Take it with" sends warbots there; the territory is taken and its colour changes; a rival's
// winning clock warns with a Go; an Outpost at the mast just taken (its button, and the ring when placing one); the command view names them; Teams allows it; and the end screen. Screenshots go to outDir.
// Usage: node tools/territories-e2e.js [outDir] [width height]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.', W = +process.argv[3] || 1600, H = +process.argv[4] || 900;
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.setDefaultTimeout(240000);
  const errors = [], shot = (n) => page.screenshot({ path: `${out}/terr-${W}-${n}.png` });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(1000);
  // The Custom screen: Advanced, Victory, Territories.
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; UI.menu.players = 2; UI.menu.seed = 3; UI.menu.shape = 0; UI.menu.shapeRnd = 0; UI.menu.victory = 'capture'; UI.menu.mode = 'versus'; syncMenu(); });
  const custom = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((q) => q.offsetParent && /^\s*Custom/i.test(q.textContent)); if (b) b.click(); return !!b; });
  await page.waitForTimeout(500);
  if (custom) await page.click('#m-adv-toggle');
  const row = page.locator('#m-victory-field');
  await page.waitForTimeout(300);
  if (custom && await row.isVisible()) {
    await page.hover('#m-victory button[data-v="territories"]'); await page.waitForTimeout(300);
    await shot('1-choice');
    await page.click('#m-victory button[data-v="territories"]');
    await page.waitForTimeout(300);
    await shot('1-custom');
    await page.keyboard.press('Escape');
  } else await page.evaluate(() => document.querySelector('#m-victory [data-v="territories"]').click());
  check('Territories picked on the Custom screen', await page.evaluate(() => UI.menu.victory === 'territories' && document.querySelector('#m-victory .on').dataset.v === 'territories' && /60%.*territories|territories.*60%/i.test(document.getElementById('m-victory-note').textContent) && !document.getElementById('m-first').hidden && [...document.querySelectorAll('#m-adv-chg .cu-chip')].some((c) => c.textContent === 'Territories')), { custom, note: await page.textContent('#m-victory-note'), chips: await page.textContent('#m-adv-chg') }); // (Esc: back on the first screen, which names what was changed)
  const teams = await page.evaluate(() => { const m = UI.menu, k = { p: m.players, s: m.shape, t: m.teams }; m.shape = 21; m.players = 4; m.teams = 1; syncMenu(); const r = [menuVictory(), document.querySelector('#m-victory [data-v="uplinks"]').getAttribute('aria-disabled') === 'true']; m.shape = 23; m.players = 2; m.teams = 0; syncMenu(); r.push(menuVictory()); m.players = k.p; m.shape = k.s; m.teams = k.t; syncMenu(); r.push(menuVictory()); return r; });
  check('Teams takes it, the Hollow does not', JSON.stringify(teams) === JSON.stringify(['territories', true, 'capture', 'territories']), teams);
  await page.evaluate(() => { document.getElementById('m-new').click(); });
  await page.waitForFunction(() => UI.inGame && S && S.terr, null, { timeout: 60000 });
  await page.waitForTimeout(700);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(1500);
  await shot('2-start');
  const g = await page.evaluate(() => ({ n: S.terr.m.length, own: S.terr.m.filter((m) => m.o === ME).length, card: document.getElementById('win-card').textContent, hid: document.getElementById('win-card').hidden, msg: UI.msgLog.some((m) => /named territories/.test(m.text)) }));
  check('the card, the start message, a home territory', g.n >= 8 && g.own === 1 && !g.hid && /hold \d+ of \d+/.test(g.card) && g.msg, g);
  // A click on the nearest free mast: its panel, then its button.
  const at = await page.evaluate(() => {
    const L = getE(S.players[ME].lander), z = S.zone[tIdx(L.x + 1, L.y)];
    for (let k = 0; k < 6; k++) addBot(ME, 'warbot', L.x + 4 + (k % 3), L.y + 3 + ((k / 3) | 0));
    const m = S.terr.m.filter((q) => q.o < 0).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
    R.cam.z = 46; centerOn(m.x + 0.5, m.y + 0.5);
    return { id: m.id, x: m.x, y: m.y, z };
  });
  await page.waitForTimeout(600);
  const click = async (i, j) => { const s = await page.evaluate(([a, b]) => { const q = worldToScreen(a + 0.5, b + 0.5), r = document.getElementById('game').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }, [i, j]); await page.mouse.click(s[0], s[1]); };
  await click(at.x, at.y);
  await page.waitForTimeout(500);
  const sh = await page.evaluate(() => ({ k: UI.sheetKind, id: UI.sheetFor, t: document.getElementById('sheet').textContent, b: document.getElementById('sh-terr-send') && document.getElementById('sh-terr-send').textContent }));
  check('a click on the mast opens its panel', sh.k === 'terr' && sh.id === at.id && /Held byNo one/.test(sh.t), sh);
  await shot('3-mast');
  check('its button sends warbots', /Take it with/.test(sh.b), sh.b);
  await page.click('#sh-terr-send');
  await page.waitForTimeout(400);
  const run = (sec, until) => page.evaluate(([n, u]) => { const f = u ? new Function('return ' + u) : null; for (let k = 0; k < n * 30; k++) { simStep(SIM_STEP); if (f && f()) return S.time; } return -1; }, [sec, until]);
  await run(200, `S.terr.m[${at.id - 1}].c > 25`);
  await page.evaluate(() => { refreshSheet(); updateHUD(); });
  await page.waitForTimeout(500);
  await shot('4-taking');
  check('being taken', await page.evaluate((id) => /Being taken byYou/.test(document.getElementById('sheet').textContent) && S.terr.m[id - 1].by === ME, at.id), await page.evaluate((id) => ({ m: S.terr.m[id - 1], t: document.getElementById('sheet').textContent.slice(0, 300), b: S.bots.filter((u) => u.owner === ME && isArmy(u)).map((u) => [u.x | 0, u.y | 0]) }), at.id));
  await run(90, `S.terr.m[${at.id - 1}].o === ME`);
  await page.waitForTimeout(500);
  check('taken, and said so', await page.evaluate((id) => S.terr.m[id - 1].o === ME && UI.msgLog.some((m) => /You took/.test(m.text)), at.id), await page.evaluate(() => UI.msgLog.slice(-4).map((m) => m.text)));
  // An Outpost at the mast just taken: the button on its panel, the ring from the Build menu, and up it goes with no road.
  const post = () => page.evaluate((id) => { const m = S.terr.m[id - 1], b = ttyPostOf(ME, m), B = document.getElementById('sh-terr-post'); refreshSheet(); return { hid: !B || B.closest('#sh-terr-postbox').hidden || B.parentElement.hidden, off: !!B && B.disabled, note: (document.getElementById('sh-terr-postnote') || {}).textContent, b: b && [b.built, !!b.fromStore, Math.round(10 * dist(b.x, b.y, m.x, m.y)) / 10] }; }, at.id);
  await page.evaluate((id) => { const m = S.terr.m[id - 1], L = getE(S.players[ME].lander); for (const g of ['cement', 'fiber']) L.stock[g] = Math.max(L.stock[g] || 0, 20); closeSheet(); R.cam.z = 40; centerOn(m.x, m.y); }, at.id);
  await page.evaluate(() => enterPlaceMode('outpost')); await page.waitForTimeout(900);
  await shot('4b-ring');
  check('placing an Outpost lights the ground round the mast', await page.evaluate((id) => { const m = S.terr.m[id - 1]; let n = 0; for (let j = m.y - 7; j <= m.y + 7; j++) for (let i = m.x - 7; i <= m.x + 7; i++) if (inMap(i, j) && R.overlay && R.overlay.valid[tIdx(i, j)] && !inReach(ME, tIdx(i, j))) n++; return n; }, at.id) > 5);
  await page.evaluate((id) => { setMode('normal'); openTerrSheet(S.terr.m[id - 1]); }, at.id); await page.waitForTimeout(500);
  const p0 = await post();
  await page.locator('#sh-terr-post').scrollIntoViewIfNeeded(); await shot('4c-post');
  await page.click('#sh-terr-post'); await page.waitForTimeout(500);
  const p1 = await post();
  await run(240, `(ttyPostOf(ME, S.terr.m[${at.id - 1}]) || {}).built`);
  await page.waitForTimeout(500);
  const p2 = await post();
  await shot('4d-outpost');
  check('Build an Outpost here: one click, paid from storage, and it goes up', !p0.hid && !p0.off && /no road needed/.test(p0.note) && p1.b && p1.b[1] && p1.b[2] <= 6 && p1.hid && p2.b && p2.b[0] && /stands here/.test(p2.note), { p0, p1, p2 });
  // A commander: Take and keep territory, two picked on the map.
  const two = await page.evaluate(() => { const L = getE(S.players[ME].lander); closeSheet(); setMode('normal'); const us = S.bots.filter((u) => u.owner === ME && isArmy(u)); const l = S.terr.m.filter((q) => q.o < 0).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y)).slice(0, 2).map((m) => [m.x, m.y]); act('agNew', [us.map((u) => u.id)], (r) => { UI.e2eG = r; openAgSheet(agById(r)); }); return l; });
  await page.waitForTimeout(500);
  await page.click('#cmd-assign'); await page.waitForSelector('#cmd-terr');
  await page.locator('#cmd-terr').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot('8-commander-goals');
  await page.click('#cmd-terr');
  await page.evaluate((l) => { R.cam.z = 24; centerOn((l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2); }, two);
  await page.waitForTimeout(300);
  for (const p of two) { await click(p[0] + 1, p[1]); await page.waitForTimeout(300); }
  await shot('9-commander-pick');
  await page.click('#banner-ok'); await page.waitForTimeout(500);
  await run(4); await page.waitForTimeout(500);
  await shot('10-commander');
  const cm = await page.evaluate(() => { const g = agById(UI.e2eG); return { goal: g && g.ord.goal, n: g && g.ord.pts.length, t: document.querySelector('#agcards .agcard.cmdr .ag-goal').textContent }; });
  check('a commander takes the two territories picked', cm.goal === 'terr' && cm.n === 2 && /Keep 2 territories/.test(cm.t), cm);
  // The rival's clock (its masts handed to it, the time moved on), the warning and its Go.
  await page.evaluate(() => { closeSheet(); const need = ttyNeed(); let n = 0; for (const m of S.terr.m) if (m.o !== ME && n < need) { m.o = 1; n++; } S.time = Math.max(S.time, TERR.online); });
  await run(3, 'S.terr.lead === 1');
  await page.evaluate(() => { updateHUD(); });
  await page.waitForTimeout(900);
  await shot('5-warning');
  const w = await page.evaluate(() => ({ c: document.getElementById('win-card').textContent, th: document.getElementById('win-card').classList.contains('theirs'), m: UI.msgLog.filter((m) => /wins in/.test(m.text)).map((m) => [m.text, m.x, m.kind]) }));
  check('the rival clock: card and warning with a Go', w.th && /wins in/.test(w.c) && w.m.length === 1 && w.m[0][1] > 0 && w.m[0][2] === 'bad', w);
  // The command view and the whole map.
  await page.evaluate(() => { UI.cmdView = true; R.cam.z = 12; centerOn(S.W / 2, S.H / 2); });
  await page.waitForTimeout(900);
  await shot('6-map');
  await page.evaluate(() => { UI.cmdView = false; R.cam.z = 30; const L = getE(S.players[ME].lander); centerOn(L.x, L.y); });
  await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  check('Tab opens the command view (no groups needed)', await page.evaluate(() => UI.cmdView && cmdViewOn()));
  await page.keyboard.press('Tab');
  // To the end: the rival's clock runs out.
  await page.evaluate(() => { S.terr.clk[1] = TERR.hold - 2; });
  await run(5, 'S.winner >= 0');
  await page.waitForTimeout(3500);
  const o = await page.evaluate(() => ({ w: S.winner, h: S.endHow, t: (document.getElementById('o-text') || {}).textContent, l: (document.getElementById('o-log') || {}).textContent }));
  check('the end screen', o.w === 1 && o.h === 'territories' && /of the \d+ territories/.test(o.t), o);
  await shot('7-end');
  check('no page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})();

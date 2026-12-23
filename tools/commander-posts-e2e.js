// Browser check for a commander on a front whose robots are stationed in buildings (js/fronts.js cmdFrontTakes, openCmdSheet),
// on index.html loaded from file:// (no server), by clicking as a person does: a front with only garrisons offers them all;
// a kind of building can be left out and taken back in; one robot stays in each building; the commander's group walks out;
// with robots out in the field too, the stationed ones are left alone unless picked. Screenshots go to outDir.
// Usage: node tools/commander-posts-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.', url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 940 }, deviceScaleFactor: 2 })).newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; UI.menu.players = 2; UI.menu.size = 3; UI.menu.seed = 21; });
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForFunction(() => UI.inGame && S && S.players.length === 2, null, { timeout: 60000 });
  // A Barracks with 6 warbots and an Outpost with 4 on the way to the rival (kept quiet), and nobody else out there.
  const setup = await page.evaluate(() => {
    S.players[1].aiT = 1e9;
    const B = getE(S.players[0].lander), r = frontBase(1), x = B.x + (r.x - B.x) * 0.45, y = B.y + (r.y - B.y) * 0.45;
    const free = (x, y) => { for (let q = 0; q < 14; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const a = Math.floor(x) + i, b = Math.floor(y) + j; if (Math.max(Math.abs(i), Math.abs(j)) === q && inMap(a, b) && walkable(tIdx(a, b)) && !S.buildings.some((q) => !q.dead && Math.abs(q.x - a) < 3 && Math.abs(q.y - b) < 3)) return [a, b]; } return null; };
    const post = (t, x, y, n) => { const p = free(x, y), b = addBuilding(0, t, p[0], p[1], true); b.stock.ammo = 100; for (let k = 0; k < n; k++) { const u = addBot(0, 'warbot', b.x + 0.5, b.y + 0.5); u.inside = b.id; u.post = b.id; u.task = null; b.garrison.push(u.id); } return b.id; };
    const barracks = post('barracks', x, y, 6), outpost = post('outpost', x + 4, y, 4);
    computeZones(); computeTerritory(); centerOn(x, y); FR.t = -1e9; refreshAgCards();
    window.E2E = { barracks, outpost, x, y };
    return { fronts: FR.list.map((f) => [f.n, frontName(f), f.ids.length]) };
  });
  check('one front, of stationed robots only', setup.fronts.length === 1 && setup.fronts[0][2] >= 8, setup);
  const open = async () => { await page.click('#agcards .frcard', { button: 'right' }); await page.waitForSelector('#fr-cmd'); await page.click('#fr-cmd'); await page.waitForSelector('#cmd-hold', { timeout: 5000 }); await page.waitForTimeout(250); };
  const sheet = () => page.evaluate(() => ({ t: document.getElementById('sheet').textContent, posts: [...document.querySelectorAll('#cmd-posts .btn')].map((b) => [b.dataset.t, b.classList.contains('on'), b.textContent]), off: document.getElementById('cmd-hold').disabled }));
  await open();
  let s = await sheet();
  check('it offers them all: 5 of 6 in the Barracks, 3 of 4 in the Outpost', /8 robots on this front/.test(s.t) && s.posts.length === 2 && s.posts.every((b) => b[1]) && /5 in the Barracks/.test(s.t) && /3 in the Outpost/.test(s.t) && !s.off, s);
  await page.screenshot({ path: `${out}/commander-posts-1.png` });
  await page.click('#cmd-posts [data-t="outpost"]'); s = await sheet();
  check('the Outpost left out', /5 robots on this front/.test(s.t) && /Left alone: those in the Outpost/.test(s.t), s);
  await page.click('#cmd-posts [data-t="barracks"]'); s = await sheet();
  check('nobody picked: it says so, and the goals wait', /nobody yet/.test(s.t) && s.off, s);
  await page.click('#cmd-posts [data-t="barracks"]');
  // Hold a line by it, by clicks on the map.
  await page.click('#cmd-hold');
  const pts = await page.evaluate(() => { R.cam.z = 40; centerOn(E2E.x, E2E.y); return [[-4, 5], [4, 5]].map((d) => agSpot(Math.floor(E2E.x + d[0]), Math.floor(E2E.y + d[1]))); });
  await page.waitForTimeout(300);
  for (const p of pts) { const q = await page.evaluate(([i, j]) => { const a = worldToScreen(i + 0.5, j + 0.5), r = document.getElementById('game').getBoundingClientRect(); return [a.x + r.left, a.y + r.top]; }, p); await page.mouse.click(q[0], q[1]); await page.waitForTimeout(450); }
  await page.click('#banner-ok');
  await page.waitForTimeout(400);
  const got = await page.evaluate(() => { for (let i = 0; i < 90; i++) simStep(SIM_STEP); const g = agList(ME).find((q) => cmdOn(q)), us = g ? agMembers(g) : []; return { n: us.length, out: us.filter((u) => !u.inside).length, posted: us.filter((u) => u.post).length, bar: getE(E2E.barracks).garrison.length, outp: getE(E2E.outpost).garrison.length }; });
  check('the 5 march out under a commander, one stays in the Barracks, the Outpost keeps its 4', got.n === 5 && got.out === 5 && !got.posted && got.bar === 1 && got.outp === 4, got);
  // With robots in the field, the stationed ones are left alone unless picked.
  await page.evaluate(() => { const g = agList(ME).find((q) => cmdOn(q)); closeSheet(); act('cmdDismiss', [g.id]); agDisband(g); FR.t = -1e9; refreshAgCards(); });
  await page.waitForTimeout(400);
  await open(); s = await sheet();
  check('those in the field only, unless picked', s.posts.length === 1 && s.posts[0][0] === 'outpost' && !s.posts[0][1] && /5 robots on this front/.test(s.t) && /Left alone: those in the Outpost/.test(s.t), s);
  await page.click('#cmd-posts [data-t="outpost"]'); s = await sheet();
  check('picked: they come too', /8 robots on this front/.test(s.t), s);
  await page.screenshot({ path: `${out}/commander-posts-2.png` });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();

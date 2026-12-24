// Browser check for the shared market board and the Trade Post you hold to trade (TERMINAL, TRADE_POST), on index.html
// from file://, 1440×900 at deviceScaleFactor 2: a new game, a Trade Terminal of yours and one of the rival's docked at
// the post, the rival's warbots taking it (the capture ring and bar), a few runs on the board (yours and the rival's),
// then your Terminal's panel (the route, "the post is held by", the board with its trends and "Lately"), and the post's
// panel (holder, capture bar, board). No page errors. Screenshots: OUT/panel.png (the Terminal) and OUT/post.png.
// Usage: node tools/market-e2e.js [outDir]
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
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(400);
  const set = await page.evaluate(() => {
    if (!S.posts || S.posts.length !== 1) return { posts: S.posts && S.posts.length };
    const post = S.posts[0], foe = S.players.findIndex((P, p) => p !== ME && !P.absent && foes(p, ME));
    const spots = [];
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== 2) continue;
      const i = post.x + di, j = post.y + dj;
      if (inMap(i, j) && S.terrain[tIdx(i, j)] === T_GROUND && !S.bAt[tIdx(i, j)] && !S.res[tIdx(i, j)]) spots.push([i, j]);
    }
    const mine = addBuilding(ME, 'terminal', spots[0][0], spots[0][1], true), theirs = addBuilding(foe, 'terminal', spots[spots.length - 1][0], spots[spots.length - 1][1], true);
    setTradeRoute(mine, 'cement', 'chip'); setTradeRoute(theirs, 'crystal', 'alloy');
    // A few runs on the board: the rival held it a while (two Crystal dumps), then you (Cement for Chips), and the rival's
    // warbots are taking it back now.
    const runAs = (b, p) => { post.hold = p; b.stock[b.route.give] = 40; b.tnext = 0; terminalRun(b); };
    S.time += 1; runAs(theirs, foe); S.time += 40; runAs(theirs, foe); S.time += 30; runAs(mine, ME); S.time += 8; runAs(mine, ME);
    post.hold = ME; mine.tnext = S.time + 70;
    for (let k = 0; k < 5; k++) addBot(foe, 'warbot', post.x + 0.5 + (k - 2) * 0.9, post.y - 2.6);
    post.by = foe; post.cap = 23;
    centerOn(post.x + 0.5, post.y + 0.5); R.cam.z = Math.max(R.cam.z, 44);
    UI.paused = true;
    return { posts: 1, mine: mine.id, theirs: theirs.id, foe };
  });
  check('one Trade Post, both Terminals docked', set.posts === 1 && set.mine > 0, set);
  await page.evaluate((id) => openBuildingSheet(getE(id)), set.mine);
  await page.waitForTimeout(700);
  const panel = await page.evaluate(() => ({
    rows: document.querySelectorAll('#sh-market .board-row').length,
    log: [...document.querySelectorAll('#sh-market .board-log span')].map((e) => e.textContent),
    trend: document.querySelectorAll('#sh-market .trend.down').length,
  }));
  check('the board shows every good', panel.rows >= 9, panel);
  check('the board says who sold what lately', panel.log.some((t) => /sold 1?\d+ Crystal/.test(t)) && panel.log.some((t) => /^You sold/.test(t)), panel.log);
  check('a fresh sale shows a falling trend', panel.trend >= 1, panel);
  await page.screenshot({ path: path.join(out, 'panel.png') });
  // The post's own panel: who holds it, the capture bar, and the board for all to see.
  await page.evaluate(() => { closeSheet(); openPostSheet(S.posts[0]); });
  await page.waitForTimeout(600);
  const post = await page.evaluate(() => ({ sub: document.getElementById('sh-post-sub').textContent, bar: !!document.querySelector('.post-cap > i'), board: document.querySelectorAll('#sh-market .board-row').length }));
  check("the post's panel: holder, capture bar, board", /Held by you/.test(post.sub) && post.bar && post.board >= 9, post);
  await page.screenshot({ path: path.join(out, 'post.png') });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})();

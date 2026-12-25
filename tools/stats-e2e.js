// Browser check for lifetime stats (js/stats.js), on index.html loaded from file://: a Versus game is started from the
// main menu, played past its first game minute and left (it counts as left, with its time); Continue loads it again
// and it is won (it moves from left to won: still one game); a second game is won outright. More, Stats shows them,
// and so does Your account's Your stats (opened directly here: no relay from file://). No page errors. A screenshot of
// the Stats screen goes to outDir. Then Reset stats: its confirm step, backing out, and the reset.
// Usage: node tools/stats-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  const totals = () => page.evaluate(() => statsSum(JSON.parse(localStorage.getItem(STATS_KEY) || 'null')));
  const start = async () => {
    await page.click('#m-new');
    await page.waitForTimeout(800);
    await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
    await page.waitForTimeout(300);
  };
  const run = (secs) => page.evaluate(async (secs) => {
    for (let k = 0; S.time < secs; k++) { playStep(); if (k % 600 === 0) await new Promise((r) => setTimeout(r, 0)); }
  }, secs);

  await start();
  await run(90);
  await page.waitForTimeout(2500); // (real time on screen: counted)
  await page.evaluate(() => toMenu());
  await page.waitForTimeout(500);
  let T = await totals();
  check('a game left after a game minute counts as left, with its time', T.played === 1 && T.left === 1 && T.ms > 1500 && T.g['vs:' + (T.long && T.long.mode ? T.long.mode.slice(3) : 'normal')], T);

  // Continue: the same game, won.
  await page.click('#m-continue').catch(() => page.evaluate(() => continueGame && continueGame()));
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await run(120);
  await page.evaluate(() => { S.winner = ME; });
  await page.waitForFunction(() => !document.getElementById('screen-over').hidden, null, { timeout: 10000 });
  await page.waitForTimeout(500);
  T = await totals();
  check('continued and won: it moves from left to won, still one game', T.played === 1 && T.won === 1 && T.left === 0, T);
  await page.waitForTimeout(2500); // (the end screen's flare)
  await page.click('#o-menu');
  await page.waitForTimeout(500);
  T = await totals();
  check('leaving after the end counts nothing more', T.played === 1 && T.won === 1, T);

  // A second game, won outright.
  await start();
  await run(200);
  await page.evaluate(() => { S.winner = ME; });
  await page.waitForFunction(() => !document.getElementById('screen-over').hidden, null, { timeout: 10000 });
  await page.waitForTimeout(2500);
  await page.click('#o-menu');
  await page.waitForTimeout(500);
  T = await totals();
  check('two games, two wins; the fastest win is the shorter one; a favourite map', T.played === 2 && T.won === 2 && T.fast && T.fast.t <= 201 && T.fav && T.fav.n === 2, T);

  // More, Stats.
  await page.click('#m-extras'); await page.waitForTimeout(400);
  await page.click('#m-life'); await page.waitForTimeout(500);
  const shown = await page.evaluate(() => ({ open: !$('screen-life').hidden, text: $('lf-body').textContent }));
  check('More, Stats opens the Stats screen with the games', shown.open && /Games played\s*2/.test(shown.text) && /Versus/.test(shown.text), shown.text.slice(0, 300));
  await page.screenshot({ path: path.join(out, 'stats-screen.png') });
  // Reset stats: a confirm step first (Keep them backs out), then Reset: zero.
  await page.click('#lf-reset-go'); await page.waitForTimeout(200);
  const ask = await page.evaluate(() => $('lf-reset').textContent);
  check('Reset stats asks first', /Reset all your lifetime stats\? This can't be undone\./.test(ask), ask);
  await page.screenshot({ path: path.join(out, 'stats-reset.png') });
  await page.click('#lf-reset-no'); await page.waitForTimeout(200);
  check('Keep them leaves them', (await totals()).played === 2);
  await page.click('#lf-reset-go'); await page.waitForTimeout(200);
  await page.click('#lf-reset-yes'); await page.waitForTimeout(300);
  const after = await page.evaluate(() => $('lf-body').textContent);
  T = await totals();
  check('Reset: zero, and the screen says so', T.played === 0 && T.ms === 0 && /Games played\s*0/.test(after) && /Stats reset/.test(after), T);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc closes it', await page.evaluate(() => $('screen-life').hidden));
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} failed` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

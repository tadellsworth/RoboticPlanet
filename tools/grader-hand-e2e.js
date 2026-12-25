// Browser check for Graders by hand (GRADER_HAND), on index.html loaded from file:// (no server): a Grader resting in
// the Command Base and one out on the ground. Shift+J goes to the first (its panel says where it rests) and selects it;
// a right-click on open ground sends it there (it comes out, drives and waits); a right-click on an Earthworks site puts
// it on that job; Back to automatic on its panel lets it go; Your robots lists the Graders. No page errors.
// Screenshots go to outDir. Usage: node tools/grader-hand-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  // The game played on until f(x) holds, or for so many seconds of its own time: on a loaded machine the page runs it at a tenth of the pace, and a wait by the clock on the wall ends too soon.
  const play = (secs, f, x) => page.evaluate(async ([n, f, x]) => { const g = new Function('return ' + f)(); for (let k = 0; k < n * 30; k++) { if (k % 30 === 0) { if (g(x)) return true; await new Promise((r) => setTimeout(r, 0)); } simStep(SIM_STEP); } return !!g(x); }, [secs, String(f), x]);
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  await page.mouse.move(700, 450); // (a mouse on the map: INPUT.mouse)
  await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    L.stock.stone = (L.stock.stone || 0) + 100; L.stock.fuel = (L.stock.fuel || 0) + 30;
    const G = addBot(ME, 'grader', L.x + 0.5, L.y + 0.5); G.bat = 100; enterBuilding(G, L);
    const H = addBot(ME, 'grader', L.x + 3.5, L.y + 4.5); H.bat = 100;
    window._G = G.id; window._H = H.id;
    centerOn(L.x + 8, L.y + 8);
  });
  await page.waitForTimeout(400);
  await page.keyboard.press('Shift+J');
  await page.waitForTimeout(600);
  const a = await page.evaluate(() => ({ sel: UI.sel.slice(), sheet: UI.sheetKind, for: UI.sheetFor, status: document.getElementById('sh-status').textContent, mode: (document.getElementById('sh-gmode') || {}).textContent, inside: !!getE(window._G).inside, bar: !document.getElementById('selbar').hidden }));
  check(`Shift+J: the Grader resting in the Command Base is selected and its panel says "${a.status}"`, a.sel.length === 1 && a.sel[0] === (await page.evaluate(() => window._G)) && a.sheet === 'bot' && /Resting in the Command Base/.test(a.status) && a.inside && a.bar, a);
  await page.screenshot({ path: `${out}/grader-hand-1-found.png` });
  // Right-click open ground a few tiles off.
  const spot = await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    for (let r = 6; r < 12; r++) for (let k = 0; k < 16; k++) { const i = Math.round(L.x + r * Math.cos(k * 0.4)), j = Math.round(L.y + r * Math.sin(k * 0.4)); const t = tIdx(i, j); if (inMap(i, j) && walkable(t) && !S.bAt[t] && !S.res[t] && S.terrain[t] === T_GROUND && !S.road[t]) { const p = worldToScreen(i + 0.5, j + 0.5); if (p.x > 100 && p.x < R.w - 500 && p.y > 120 && p.y < R.h - 150) return { i, j, x: p.x, y: p.y }; } }
    return null;
  });
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await page.waitForTimeout(400);
  const b = await page.evaluate(() => { const G = getE(window._G); return { post: G.gPost, task: G.task && G.task.type, inside: !!G.inside }; });
  check('right-click on ground: it comes out of the building and drives there', b.post && b.post.i === spot.i && b.post.j === spot.j && b.task === 'gpark' && !b.inside, { b, spot });
  await play(120, () => { const G = getE(window._G); return G.gPost && !G.task && dist2(G.x, G.y, G.gPost.i + 0.5, G.gPost.j + 0.5) < 1.2; });
  await page.waitForTimeout(800); // (the panel's words follow a moment later)
  const c = await page.evaluate(() => { const G = getE(window._G); return { task: G.task && G.task.type, at: dist2(G.x, G.y, G.gPost.i + 0.5, G.gPost.j + 0.5) < 1.2, status: document.getElementById('sh-status').textContent, auto: !document.getElementById('sh-gauto').hidden }; });
  check(`there, it waits: "${c.status}", Back to automatic offered`, !c.task && c.at && /Waiting where you sent it/.test(c.status) && c.auto, c);
  await page.screenshot({ path: `${out}/grader-hand-2-parked.png` });
  // A Raise site next to it, its Stone in; right-click it.
  const site = await page.evaluate(() => {
    const G = getE(window._G);
    for (let r = 2; r < 7; r++) for (let k = 0; k < 16; k++) { const i = Math.round(G.x + r * Math.cos(k * 0.4)), j = Math.round(G.y + r * Math.sin(k * 0.4)); const t = tIdx(i, j); if (inMap(i, j) && S.owner[t] === ME && !tfJob(ME, 'raise', t).why) {
      applyOrder(ME, 'terraform', ['raise', [t], 0]);
      const s = S.buildings.find((x) => !x.dead && x.tf && x.x === i && x.y === j); Object.assign(s.stock, siteCost(s));
      const p = worldToScreen(i + 0.5, j + 0.5); return { id: s.id, x: p.x, y: p.y };
    } }
    return null;
  });
  await page.mouse.click(site.x, site.y, { button: 'right' });
  await page.waitForTimeout(500);
  const d = await page.evaluate(() => { const G = getE(window._G); return { job: G.gJob, post: !!G.gPost, task: G.task && G.task.type, site: G.task && G.task.site }; });
  check('right-click on an Earthworks site: it is put on that job and sets off', d.job === site.id && !d.post && d.task === 'build' && d.site === site.id, d);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/grader-hand-3-job.png` });
  await page.evaluate(() => document.getElementById('sh-gauto').scrollIntoView({ block: 'center' }));
  await page.click('#sh-gauto');
  await page.waitForTimeout(400);
  const e = await page.evaluate(() => { const G = getE(window._G); return { job: G.gJob, post: G.gPost, mode: document.getElementById('sh-gmode').textContent }; });
  check('Back to automatic: its orders are dropped', !e.job && !e.post && /^Automatic/.test(e.mode), e);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+B'); // (Your robots: U is the Underground view now)
  await page.waitForTimeout(600);
  await page.evaluate(() => { const k = document.querySelector("#sh-pop [data-kind='grader']"); k.scrollIntoView({ block: 'center' }); });
  await page.click("#sh-pop [data-kind='grader']");
  await page.waitForTimeout(400);
  const f = await page.evaluate(() => ({ rows: document.querySelectorAll('#sh-pop [data-show]').length }));
  check('Your robots: the Graders row opens to list both, each with a Show button', f.rows === 2, f);
  await page.evaluate(() => document.querySelector('#sh-pop [data-show]').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${out}/grader-hand-4-robots.png` });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

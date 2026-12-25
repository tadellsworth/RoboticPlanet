// Browser check for a plan too big for one order (ORDER_TILES in js/orders.js), on index.html loaded from file:// (no server):
// a sketch of 3,200 road tiles in Paths. Build says why it doesn't go, in Paths' own panel where it can be read, and the sketch
// is all still there; one stroke fewer, taken back with Undo, and Build plans the rest. No page errors.
// Usage: node tools/big-plan-e2e.js [index.html] [picture.png]
const path = require('node:path');
const { chromium } = require('playwright');
const url = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html')), pic = process.argv[3];
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errors = [];
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.seed = 24681; }); // (always the same planet: how much of the sketch is our own ground goes by it)
  await page.click('#m-new');
  await page.waitForFunction(() => UI.inGame && S && S.tick > 10);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.click('#btn-road');
  // Two strokes drawn as the pen draws them (UI.draft: the tiles, and what Undo takes back): 2,900 tiles, then 300 more.
  const drawn = await page.evaluate(() => {
    const L = getE(S.players[ME].lander), all = [];
    for (let r = 3; r < 200 && all.length < 3200; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const x = Math.floor(L.x) + i, y = Math.floor(L.y) + j;
      if (Math.max(Math.abs(i), Math.abs(j)) === r && inMap(x, y) && walkable(x, y) && !S.road[tIdx(x, y)] && all.length < 3200) all.push(tIdx(x, y));
    }
    for (const part of [all.slice(0, 2900), all.slice(2900)]) { const stroke = []; UI.draft.strokes.push(stroke); for (const t of part) draftOp(stroke, t, 'add'); }
    showRoadBanner();
    return UI.draft.add.length;
  });
  check('a sketch of more than 3,000 tiles', drawn === 3200, drawn);
  const planned = () => page.evaluate(() => { let n = 0; for (const v of S.plan) if (v) n++; return n; });
  const before = await planned();
  await page.click('#banner-ok'); await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => {
    const e = [...document.querySelectorAll('#banner .err, .toast')].find((x) => /too big/.test(x.textContent)); if (!e) return null;
    const r = e.getClientRects()[0], t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { text: e.textContent, top: !!t && (e.contains(t) || t.contains(e)) && !t.closest('canvas'), open: R.mode === 'road', left: UI.draft.add.length };
  });
  if (pic) await page.screenshot({ path: pic });
  check('Build says it is too big, where it can be read', !!seen && seen.top && /3,200 tiles/.test(seen.text) && /3,000/.test(seen.text), seen);
  check('...with Paths open and the whole sketch still there, nothing planned', !!seen && seen.open && seen.left === 3200 && (await planned()) === before, [seen, before, await planned()]);
  await page.click('#banner-undo');
  check('Undo takes the last stroke back', (await page.evaluate(() => UI.draft.add.length)) === 2900 && !(await page.evaluate(() => /too big/.test(document.getElementById('banner').textContent))), await page.evaluate(() => UI.draft.add.length));
  await page.click('#banner-ok');
  await page.waitForFunction((n) => { let k = 0; for (const v of S.plan) if (v) k++; return k > n + 100; }, before, { timeout: 60000 }).catch(() => {});
  check('...and Build plans the rest (what lies on our own ground: this sketch goes far past it)', (await planned()) > before + 100 && await page.evaluate(() => draftEmpty()), [before, await planned()]);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

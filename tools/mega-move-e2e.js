// Browser check for moving a megastructure (MEGA_MOVE), on index.html loaded from file:// (no server): a Deep Core by the
// Command Base. Its panel's Move is live and says it is slow; pressed, the map lights spots for it (the one per colony
// rule doesn't count it) and the banner says it is shut down meanwhile; placed, the free site takes half again its build
// time, the old Core is packed up and its panel offers Cancel move. Cancel puts it back. No page errors. Screenshots go
// to outDir.
// Usage: node tools/mega-move-e2e.js [outDir]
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
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  const setup = await page.evaluate(() => {
    if (!megaOn()) return { err: 'megastructures off' };
    S.time = Math.max(S.time, DEEP.at + 5);
    const L = getE(S.players[ME].lander);
    let at = null;
    for (let r = 5; r < 22 && !at; r++) for (let dy = -r; dy <= r && !at; dy++) for (let dx = -r; dx <= r && !at; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && canPlace(ME, 'deepcore', L.x + dx, L.y + dy).ok) at = [L.x + dx, L.y + dy];
    if (!at) return { err: 'no room for a Deep Core' };
    const b = addBuilding(ME, 'deepcore', at[0], at[1], true);
    b.dcT = DEEP.stages[1] + 20; b.dcStage = 2; b.stock.ore = 12;
    computeTerritory();
    window._D = b.id;
    centerOn(b.x + 1.5, b.y + 1.5);
    openBuildingSheet(b);
    return { at };
  });
  check('a Deep Core by the base', !setup.err, setup);
  await page.waitForTimeout(500);
  const p0 = await page.evaluate(() => { const b = document.getElementById('sh-move'); if (!b) return { none: UI.sheetKind, ids: (document.getElementById('sheet-body').innerHTML.match(/id="sh-[a-z-]+"/g) || []).join(' ') }; b.scrollIntoView({ block: 'center' }); return { disabled: b.disabled, text: b.textContent, hint: document.getElementById('sh-move-hint').textContent }; });
  check('its panel: Move is live and says it is slow', p0 && !p0.disabled && p0.text === 'Move' && /slowly/.test(p0.hint) && /shut down/.test(p0.hint), p0);
  await page.screenshot({ path: `${out}/mega-move-1-panel.png` });
  await page.click('#sh-move');
  await page.waitForTimeout(800);
  const p1 = await page.evaluate(() => {
    const v = R.overlay && R.overlay.valid, b = getE(window._D);
    let spot = null, best = 1e9, n = 0;
    if (v) for (let t = 0; t < v.length; t++) if (v[t]) { n++; const i = t % S.W, j = (t / S.W) | 0, d = Math.abs(i - b.x - 7) + Math.abs(j - b.y); if (d < best && Math.max(Math.abs(i - b.x), Math.abs(j - b.y)) > 5) { best = d; spot = [i, j]; } }
    return { n, spot, banner: document.getElementById('banner-text').textContent, mode: R.mode };
  });
  check(`placing: ${p1.n} spots lit for it, the banner says it is slow`, p1.mode === 'place' && p1.n > 0 && p1.spot && /slowly/.test(p1.banner), p1);
  await page.evaluate((s) => { centerOn(s[0] + 1.5, s[1] + 1.5); R.ghost = { type: 'deepcore', x: s[0], y: s[1], ok: true }; }, p1.spot);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/mega-move-2-placing.png` });
  await page.evaluate(() => confirmBanner());
  await page.waitForTimeout(1500);
  const p2 = await page.evaluate(() => {
    const b = getE(window._D), s = getE(b.moving);
    openBuildingSheet(b);
    const btn = document.getElementById('sh-move');
    return { moving: !!s, slow: s && s.buildTime === Math.round(BDEFS.deepcore.buildTime * MEGA_MOVE.time), packed: megaPacked(b), status: b.status, btn: btn && btn.textContent, hint: document.getElementById('sh-move-hint')?.textContent };
  });
  check('placed: a slow, free site goes up and the old Core is packed up', p2.moving && p2.slow && p2.packed && /Packed up/.test(p2.status), p2);
  check('its panel offers Cancel move', p2.btn === 'Cancel move' && /Packed up/.test(p2.hint), p2);
  await page.evaluate(() => { const b = getE(window._D); centerOn(b.x + 5, b.y + 1.5); document.getElementById('sh-move').scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/mega-move-3-packed.png` });
  await page.click('#sh-move');
  await page.waitForTimeout(1200);
  const p3 = await page.evaluate(() => { const b = getE(window._D); return { moving: b.moving, packed: megaPacked(b), sites: S.buildings.filter((e) => !e.dead && e.type === 'deepcore').length, stage: b.dcStage }; });
  check('Cancel move: back to work where it stands, the site gone, its stage kept', !p3.moving && !p3.packed && p3.sites === 1 && p3.stage === 2, p3);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

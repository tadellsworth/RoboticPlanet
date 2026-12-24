// Browser check for Moving night and Local storms (js/skies.js, js/skies-draw.js), on index.html loaded from file:// (no
// server), by clicking as a person does: Custom Game's Advanced has the two switches on Large maps and up, and greyed with the
// reason on Medium and in the Hollow; the game has both; the line under the clock counts down to night and then to dawn; the clock is that of the
// place in view; the minimap has a dark band; a storm's card warns, says when, and Go takes the view there; inside, the
// picture changes; a turret in the dark says so in its panel; Observer has the switches too; a saved game keeps both.
// Usage: node tools/moving-night-e2e.js [outDir] [width height]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.', W = +process.argv[3] || 1600, H = +process.argv[4] || 900;
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [], shot = (n) => page.screenshot({ path: `${out}/skies-${W}-${n}.png` });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(1000);
  // The Custom screen.
  const set = (o) => page.evaluate((q) => { Object.assign(UI.menu, q); syncMenu(); return ['m-moving-row', 'm-storms-row'].map((k) => { const e = document.getElementById(k), why = e.querySelector('.m-why').textContent, na = e.classList.contains('na'); return na && why && !e.querySelector('input').checked && e.querySelector('input').getAttribute('aria-disabled') === 'true' ? false : !na && !why ? true : 'na: ' + na + ', ' + why; }); }, o); // (true: it can be switched; false: greyed, off, with a reason)
  const sizes = {};
  await page.evaluate(() => { Object.assign(UI.menu, { mode: 'versus', murmur: 'active', events: 0, players: 2, seed: 5, shape: 0, shapeRnd: 0, biome: 'desert', victory: 'capture', moving: 0, storms: 0 }); });
  for (const n of [0, 1, 2, 3, 5]) sizes[n] = await set({ size: { ...await page.evaluate(() => UI.menu.size), versus: n } });
  check('the switches are for Large maps and up only: greyed with the reason below that', JSON.stringify(sizes) === JSON.stringify({ 0: [false, false], 1: [false, false], 2: [true, true], 3: [true, true], 5: [true, true] }), sizes);
  const hollow = await page.evaluate(() => SHAPE_PRESETS.findIndex((s) => s.name === 'The Hollow'));
  check('not underground', (await set({ shape: hollow, size: { ...await page.evaluate(() => UI.menu.size), versus: 2 } })).every((v) => v === false));
  await set({ shape: 0 });
  await page.click('#m-customise');
  await page.waitForTimeout(700);
  if (await page.getAttribute('#m-adv-toggle', 'aria-expanded') !== 'true') { await page.click('#m-adv-toggle'); await page.waitForTimeout(400); }
  await page.locator('#m-moving-row').scrollIntoViewIfNeeded().catch(() => {});
  const seen = await page.locator('#m-moving-row').isVisible();
  if (seen) { await page.click('#m-moving-row'); await page.hover('#m-storms-row'); await page.click('#m-storms-row'); await page.waitForTimeout(300); await shot('1-custom'); }
  else await page.evaluate(() => { document.getElementById('m-moving').click(); document.getElementById('m-storms').click(); });
  check('both switched on by a click', await page.evaluate(() => !!UI.menu.moving && !!UI.menu.storms) && seen, { seen });
  await page.evaluate(() => { document.getElementById('m-new').click(); });
  await page.waitForFunction(() => UI.inGame && S && S.buildings && S.buildings.length, null, { timeout: 90000 });
  await page.waitForTimeout(700);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(1200);
  check('the game has both', await page.evaluate(() => !!S.mn && !!S.ls && S.settings.movingNight && S.settings.localStorms), null);
  // The chip, and the clock of the place in view.
  const chip = () => page.evaluate(() => { const e = document.querySelector('#clock .ck-night'); return e ? e.textContent : ''; });
  const at = (c) => page.evaluate((k) => { const L = getE(S.players[ME].lander); S.mn.o += k - mnClock(L.x + 0.5, L.y + 0.5); if (S.mn.o > 1440) S.mn.o -= 720; centerOn(L.x + 1, L.y + 1); }, c);
  const chipSays = (w) => page.waitForFunction((q) => (document.querySelector('#clock .ck-night') || { textContent: '' }).textContent.startsWith(q), w, { timeout: 15000 }).catch(() => {}); // (a slow machine draws late)
  await at(440); await chipSays('Night in');
  const c1 = await chip();
  await shot('2-dusk');
  await at(600); await chipSays('Dawn in');
  const c2 = await chip();
  check('the line under the clock counts down to night, then to dawn', /^Night in.*\d:\d\d/.test(c1) && /^Dawn in.*\d:\d\d/.test(c2), [c1, c2]);
  await shot('3-night');
  // A gun in the dark.
  const gun = await page.evaluate(() => {
    const L = getE(S.players[ME].lander); let best = null, bd = 1e9;
    for (let j = 2; j < S.H - 4; j++) for (let i = 2; i < S.W - 4; i++) { const t = tIdx(i, j), d = Math.abs(Math.sqrt(dist2(i, j, L.x, L.y)) - 12); if (S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && d < bd) { bd = d; best = [i, j]; } }
    const g = addBuilding(ME, 'turret', best[0], best[1], true); g.stock.ammo = 10; R.cam.z = 40; centerOn(g.x + 0.5, g.y + 0.5); openBuildingSheet(g); return { dark: darkAt(g.x + 0.5, g.y + 0.5), rows: skyRows(g) };
  });
  await page.waitForTimeout(700);
  const panel = await page.evaluate(() => document.getElementById('sheet').textContent);
  check('a gun in the dark says so in its panel', gun.dark && /Night here now/.test(panel), { gun, panel: panel.slice(0, 300) });
  await shot('4-gun');
  await page.keyboard.press('Escape');
  // A storm: its card, then Go, then inside it.
  const card = () => page.evaluate(() => { const e = document.getElementById('storm-card'); return e.hidden ? '' : e.textContent; });
  await at(200);
  await page.evaluate(() => { const L = getE(S.players[ME].lander), x = L.x < S.W / 2 ? S.W * 0.75 : S.W * 0.25, y = L.y; S.ls.list = [{ id: 9001, k: 'dust', x, y, vx: 0.05, vy: 0, r: 11, t0: S.time + 40, t1: S.time + 130, told: [] }]; });
  await page.waitForFunction(() => !document.getElementById('storm-card').hidden, null, { timeout: 15000 }).catch(() => {});
  const w1 = await card(), before = await page.evaluate(() => [R.cam.x, R.cam.y]);
  check('the card warns a storm is coming, where and when', /Dust storm coming, to the \w+/.test(w1) && /in 0:\d\d/.test(w1), w1);
  await page.click('#storm-card [data-go]'); await page.waitForTimeout(900);
  const after = await page.evaluate(() => { const e = S.ls.list[0], c = stormSpot(e), a = viewToWorld(R.w / 2, R.h / 2); return Math.sqrt(dist2(c.x, c.y, a.x, a.y)); });
  check('Go takes the view there', after < 8, { before, after });
  await shot('5-coming');
  await page.evaluate(() => { const e = S.ls.list[0]; e.t0 = S.time - 15; });
  await page.waitForFunction(() => /\d:\d\d left/.test(document.getElementById('storm-card').textContent), null, { timeout: 15000 }).catch(() => {});
  check('...and then how long is left', /\d:\d\d left/.test(await card()), await card());
  await shot('6-inside');
  // A save keeps both.
  const kept = await page.evaluate(() => { const t = serializeGame(), h = hashState(); const o = typeof t === 'string' ? JSON.parse(t) : t; deserializeGame(JSON.stringify(o.game || o)); return [!!S.mn, !!S.ls && S.ls.list.length === 1, hashState() === h]; });
  check('a saved game keeps both', kept.every(Boolean), kept);
  // The top bar: nothing lies over anything else, at any width, with every good shown (the Nuclear race's too), stocks of four
  // digits, 120 robots, and the season's chip of The Hard Crossing as well; and again with Titanium on, its three goods more.
  const bar = await page.evaluate(async () => {
    UI.paused = true;
    const L = getE(S.players[ME].lander);
    for (let k = S.bots.filter((u) => !u.dead && u.owner === ME).length; k < 120; k++) addBot(ME, k % 3 ? (k % 2 ? 'worker' : 'warbot') : 'hauler', L.x + 1, L.y + 4);
    window.__goods = playerGoods; window.__sn = S.sn;
    return { goods: GOODS.filter((g) => !UI.goodEls[g].hidden).length, of: liveGoods().length };
  });
  check('the bar is tried with every good shown', bar.goods === bar.of && bar.of === 14, bar);
  for (const ti of [0, 1]) {
    if (ti) check('... and with Titanium on, all seventeen', await page.evaluate(() => { S.settings.advanced = true; UI.goodSeen = { plate: true, mparts: true }; UI.barFit = null; updateHUD(); return GOODS.length === 17 && GOODS.every((g) => !UI.goodEls[g].hidden); }), null);
    const meet = [], fits = [];
    for (const w of [1024, 1280, 1366, 1440, 1600, 1920]) {
      await page.setViewportSize({ width: w, height: w < 1400 ? 720 : 900 });
      for (const [name, big, sn] of [['as it is', 0, 0], ['four digits', 1, 0], ['and the season', 1, 1]]) {
        await page.evaluate(([b, s]) => {
          playerGoods = b ? () => Object.fromEntries(GOODS.map((g) => [g, 8888])) : window.__goods; // eslint-disable-line no-global-assign
          S.sn = s ? { w: 0, next: S.time + 200 } : window.__sn; UI.barFit = null;
        }, [big, sn]);
        await page.waitForTimeout(60);
        const r = await page.evaluate(() => {
          for (let k = 0; k < 3; k++) { updateHUD(); qolHudTick(); polishHudTick(); } // (the bar as the game draws it each quarter second, the robot limit's count and all)
          const els = [...document.querySelectorAll('#goods .res-chip, #topbar .toprow > *, #callsign')].filter((e) => e.offsetParent && e.getBoundingClientRect().width), out = [];
          const box = els.map((e) => { const q = document.createRange(); q.selectNodeContents(e); const a = e.getBoundingClientRect(), t = q.getBoundingClientRect(); return { n: e.id || e.getAttribute('aria-label') || e.className, l: Math.min(a.left, t.left || a.left), r: Math.max(a.right, t.right), t: a.top, b: a.bottom }; });
          for (let i = 0; i < box.length; i++) { const A = box[i]; if (A.r > innerWidth || A.l < 0) out.push(A.n + ' off the screen'); for (let k = i + 1; k < box.length; k++) { const B = box[k]; if (A.l < B.r - 1 && B.l < A.r - 1 && A.t < B.b - 1 && B.t < A.b - 1) out.push(A.n + ' over ' + B.n); } }
          return { out, at: UI.barFit && UI.barFit.at, robots: document.getElementById('pop').textContent };
        });
        if (!/120\//.test(r.robots)) meet.push([w, name, 'not 120 robots: ' + r.robots]);
        if (r.out.length) meet.push([w, name, r.out.slice(0, 3)]);
        fits.push(`${w} ${name}: ${r.at}`);
        if (w !== 1440) await page.screenshot({ path: `${out}/bar-${w}-${big + sn}${ti ? '-ti' : ''}.png`, clip: { x: 0, y: 0, width: w, height: 90 } });
      }
    }
    check(`the top bar's readouts never meet, from 1024 to 1920 wide${ti ? ', with Titanium\'s three goods too' : ''}`, !meet.length, { meet, fits });
    console.log('     (steps taken) ' + fits.join(', '));
  }
  await page.evaluate(() => { playerGoods = window.__goods; S.sn = window.__sn; delete S.settings.advanced; }); // eslint-disable-line no-global-assign
  await page.setViewportSize({ width: W, height: H });
  // Observer and multiplayer.
  const obs = await page.evaluate(() => ({ w: !!document.getElementById('w-moving') && !!document.getElementById('w-storms'), mp: typeof watchSkies === 'function' }));
  check('Observer has the switches', obs.w && obs.mp, obs);
  const mp = await page.evaluate(() => { const o = mpGameOpts(mpMenuSettings(false), [0, 1]); return [o.movingNight, o.localStorms]; });
  check('a multiplayer game has both', mp[0] === true && mp[1] === true, mp);
  check('no errors in the page', !errors.length, errors.slice(0, 4));
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\npassed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

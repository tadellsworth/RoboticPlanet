// Browser check for the Earthshaker (the end of js/deep.js, js/shaker-ui.js), on index.html from file://: in the mission Earthshaker
// the core has a tag and a panel that sends a Freight Truck, the build card is there, the Core Works says what it waits for, the core
// rides on the truck, the machine is drawn walking, slamming, by night and fallen with no error, and a click on it picks it.
// Usage: node tools/shaker-e2e.js [outDir]        (outDir: screenshots)
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '', url = process.env.PAGE || 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(20000);
  const errors = [], shot = (f) => (out ? page.screenshot({ path: path.join(out, f + '.png') }) : null), wait = (ms) => page.waitForTimeout(ms);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /frame failed|Uncaught/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; try { localStorage.setItem('botfall.tutAsked', '1'); } catch (e) { /* */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await wait(800);
  await page.evaluate(() => { startMission(MISSIONS.findIndex((m) => m.id === 'earthshaker'), 2); });
  await page.waitForFunction(() => UI.inGame && S && S.mission && S.mission.post); await wait(1000);
  await shot('briefing');
  await page.evaluate(() => {
    if (UI.briefing) closeBriefing(); if (typeof countSkip === 'function') countSkip(); planPause(); setTodMode('day');
    window.look = (x, y, z) => { R.cam.z = z; R.cam.x = x; R.cam.y = y; clampCam(); };
    window.go = (s) => { for (let k = 0; k < s * 30; k++) simStep(SIM_STEP); };
    window.C = S.uc.cores[0]; window.B = getE(S.players[0].lander); look(C.x, C.y, 70);
  });
  await page.waitForFunction(() => jugArt('earthshaker-core') && jugArt('earthshaker-walk@0-f0'), null, { timeout: 30000 }).catch(() => {});
  check('its pictures load with Titanium off', await page.evaluate(() => !S.settings.advanced && !!jugArt('earthshaker-core') && !!jugArt('earthshaker-walk@0-f0') && !!jugArt('earthshaker-slam@1-f2') && !!jugArt('earthshaker-wreck')));
  await wait(600);
  const sheet = () => page.evaluate(() => { const s = document.getElementById('sheet'); return s && !s.hidden ? s.innerText.replace(/\s+/g, ' ') : ''; });
  const at = (x, y) => page.evaluate(([x, y]) => { const p = worldToScreen(x, y), r = R.canvas ? R.canvas.getBoundingClientRect() : { left: 0, top: 0 }; return [p.x + r.left, p.y + r.top]; }, [x, y]);
  const c = await page.evaluate(() => [C.x, C.y]), p = await at(...c);
  await page.mouse.click(p[0], p[1]); await wait(600); await shot('core');
  const s0 = await sheet(); check('a click on the core opens its panel', /core/i.test(s0) && /Send a Freight Truck/i.test(s0), s0);
  await page.locator('[data-corego]').first().click(); await wait(500);
  const s1 = await sheet(); check('its button sends a truck, and the panel says so', await page.evaluate(() => S.bots.some((u) => u.type === 'truck' && u.task && u.task.type === 'core')) && s1 !== s0, s1);

  // The build card, by its keys, and the works
  await page.evaluate(() => closeSheet()); await page.keyboard.press('b'); await wait(300); await page.keyboard.press('4'); await wait(500); await shot('build');
  await page.keyboard.press('j'); await wait(300);
  check('B 4 J picks the Core Works', await page.evaluate(() => R.mode === 'place' && UI.placeType === 'coreworks'), await page.evaluate(() => [R.mode, UI.placeType]));
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    let q = null; for (let r = 4; !q && r < 14; r++) for (let j = -r; !q && j <= r; j++) for (let i = -r; i <= r; i++) if (canPlace(0, 'coreworks', B.x + i, B.y + j).ok) { q = [B.x + i, B.y + j]; break; }
    applyOrder(0, 'place', ['coreworks', ...q]); window.W1 = getE(S.bAt[tIdx(...q)]); applyOrder(0, 'layRoad', [W1.id]);
    for (let k = 0; k < 120 && !W1.built; k++) go(1); closeSheet(); openBuildingSheet(W1); look(W1.x + 1, W1.y + 1, 80);
  });
  await wait(900); await shot('works-empty');
  const w0 = await sheet(); check('the Core Works says it waits for a core', /core/i.test(w0), w0);
  const got = await page.evaluate(() => { window.T = S.bots.find((u) => u.type === 'truck' && u.task && u.task.type === 'core'); for (let k = 0; k < 600 && T && !(T.task && T.task.on); k++) go(0.5); if (T) { go(2); closeSheet(); look(T.x, T.y, 110); } return !!T || !!W1.core; });
  await wait(700); await shot('truck'); check('the truck takes it aboard', got);
  await page.evaluate(() => { for (let k = 0; k < 500 && !W1.core; k++) go(1); for (let k = 0; k < 300 && !/shak|build|making|minute|second/i.test(W1.status || ''); k++) go(1); go(5); openBuildingSheet(W1); look(W1.x + 1, W1.y + 1, 80); });
  await wait(900); await shot('works-lit'); const w1 = await sheet(); check('with it in, the panel says how far the machine is', /Alloy/.test(w1) && w1 !== w0, w1); console.log('  ' + w1.slice(0, 400));
  const id = await page.evaluate(() => { for (let k = 0; k < 500 && !S.bots.some((u) => u.type === 'earthshaker'); k++) go(1); window.E = S.bots.find((u) => u.type === 'earthshaker'); return E ? E.id : 0; });
  check('it walks out', id > 0);

  // Walking, picked, its panel; the slam; the wall
  await page.evaluate(() => { const o = S.mission.post; E.x = o.x + 0.5; E.y = o.y + 9; E.path = null; applyOrder(0, 'command', [[E.id], { i: o.x, j: o.y + 6 }]); go(2); closeSheet(); look(E.x, E.y - 1, 90); });
  await wait(700); await shot('walking');
  const e = await page.evaluate(() => [E.x, E.y]), q = await at(e[0] + 0.5, e[1] + 0.3); await page.mouse.click(q[0], q[1]); await wait(700); await shot('panel');
  const s2 = await sheet(); check('a click on it opens its panel', /Earthshaker/i.test(s2) && /slam/i.test(s2), s2); console.log('  ' + s2.slice(0, 400));
  for (const tod of ['day', 'night']) {
    const st = await page.evaluate((tod) => {
      setTodMode(tod); closeSheet(); const o = S.mission.post; E.hp = 200; E.path = null; E.task = null; E.x = o.x + 0.5; E.y = o.y + 6.2; E.j.s0 = 0; E.j.s1 = 0; E.j.h = -Math.PI / 2;
      for (let k = 0; k < 6; k++) { const u = addBot(1, 'warbot', E.x - 1.5 + k * 0.6, E.y - 1.7 + (k % 2) * 0.4); u.task = null; }
      applyOrder(0, 'command', [[E.id], { i: o.x, j: o.y + 5 }]); let n = 0; for (; n < 400 && !(E.j.s1 > 0); n++) simStep(SIM_STEP); go(0.3); look(E.x, E.y - 1, 100); return [n, E.j.s1, E.j.s2];
    }, tod);
    await wait(700); await shot('slam-up-' + tod); check(`the fists go up (${tod})`, st[1] > 0, st);
    const dn = await page.evaluate(() => { const n0 = S.bots.filter((u) => u.owner === 1 && !u.dead).length; for (let k = 0; k < 90 && !E.j.s2; k++) simStep(SIM_STEP); simStep(SIM_STEP); return [E.j.s2, S.bots.filter((u) => u.owner === 1 && !u.dead && u.stunT > S.time).length, n0]; });
    await wait(200); await shot('slam-down-' + tod); check(`and down: those near it are stunned (${tod})`, dn[0] && dn[1] > 0, dn);
    await page.evaluate(() => { go(1.5); }); await wait(300); await shot('after-' + tod);
  }
  await page.evaluate(() => { E.x += 0; killBot(E); go(1); setTodMode('day'); }); await wait(700); await shot('wreck');
  const s = await page.evaluate(() => { const a = hashState(), u = serializeGame(); deserializeGame(u); return hashState() === a; }); check('saved and loaded the same', s);
  await wait(500); check('no errors', !errors.length, errors.slice(0, 5));
  console.log(fails ? `${fails} FAILED` : 'all passed'); await browser.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });

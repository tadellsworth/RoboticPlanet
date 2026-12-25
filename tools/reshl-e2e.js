// Browser check for Highlight a resource (js/reshl.js), on index.html from file://: a Versus game on an Immense map,
// the FIND tag opens the picker with every kind and what's left; picking Ore lights the minimap and the map, arrows
// point to fields off the screen and a click on one takes the camera there; Shift+X steps on, Esc turns it off. The
// game's state hash is the same with it on and off (display only). Frame cost with it on and off. Screenshots to outDir.
// Usage: node tools/reshl-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.tutAsked', '1'); } catch (e) { /* */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.size[UI.menu.mode] = SIZE_PRESETS.findIndex((p) => p.name === 'Immense'); });
  await page.click('#m-new');
  await page.waitForTimeout(1000);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.evaluate(() => { const b = document.getElementById('tut-skip') || document.querySelector('[data-act="skip"]'); if (b) b.click(); });
  await page.waitForTimeout(400);
  await page.evaluate(async () => { for (let k = 0; S.time < 240; k++) { playStep(); if (k % 600 === 0) await new Promise((r) => setTimeout(r, 0)); } });
  const dims = await page.evaluate(() => [S.W, S.H, S.settings.size]);
  check('an Immense map', dims[0] >= 84, dims);
  await page.evaluate(() => { UI.paused = true; });
  await page.waitForTimeout(700);
  check('the FIND tag shows on the minimap', await page.evaluate(() => !$('mm-res').hidden && $('mm-res').textContent === 'FIND'));

  // The picker
  await page.click('#mm-res');
  await page.waitForTimeout(300);
  const pick = await page.evaluate(() => ({ open: !$('rhl-pick').hidden, rows: [...document.querySelectorAll('#rhl-pick [data-k]')].map((b) => b.dataset.k + ' ' + b.textContent) }));
  check('FIND opens the picker with the kinds on the map', pick.open && pick.rows.some((r) => r.startsWith('ore')) && pick.rows.some((r) => r.startsWith('stone')), pick);
  await page.screenshot({ path: path.join(out, 'reshl-picker.png') });

  // Frame cost off (before any highlight)
  const cost = () => page.evaluate(() => {
    for (let k = 0; k < 30; k++) render(1 / 60);
    const t0 = performance.now();
    for (let k = 0; k < 240; k++) render(1 / 60);
    return (performance.now() - t0) / 240;
  });
  await page.evaluate(() => { const L = getE(S.players[ME].lander); R.cam.z = 26; centerOn(L.x, L.y); });
  const off = await cost();

  const hashBefore = await page.evaluate(() => hashState());
  await page.click("#rhl-pick [data-k='ore']");
  await page.waitForTimeout(300);
  const on = await page.evaluate(() => ({ on: RHL.on, tag: $('mm-res').textContent, fields: RHL.data && RHL.data.fields.length, ms: RHL.ms, found: RHL.found && RHL.found.k.has('ore') }));
  check('picking Ore lights it: the tag reads ORE, its fields are grouped', on.on === 'ore' && on.tag === 'ORE' && on.fields > 2, on);
  const onCost = await cost();
  // its own share: rhlOver and rhlMini timed inside those frames
  const own = await page.evaluate(() => {
    const o = window.rhlOver, m = window.rhlMini; let t = 0;
    window.rhlOver = (...a) => { const t0 = performance.now(); o(...a); t += performance.now() - t0; };
    window.rhlMini = (...a) => { const t0 = performance.now(); m(...a); t += performance.now() - t0; };
    for (let k = 0; k < 240; k++) render(1 / 60);
    window.rhlOver = o; window.rhlMini = m;
    return t / 240;
  });
  const arrows = await page.evaluate(() => RHL.arrows.map((a) => ({ x: Math.round(a.x), y: Math.round(a.y) })));
  check('arrows point to fields off the screen', arrows.length >= 1, arrows);
  await page.evaluate(() => rhlPickOpen(false));
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(out, 'reshl-map-arrows.png') });
  await page.locator('#minimap').screenshot({ path: path.join(out, 'reshl-minimap.png') });
  check('the game state is untouched by it', (await page.evaluate(() => hashState())) === hashBefore);

  // An arrow clicked: the camera goes to its field. (Read again with the list shut: one that stood beside it is elsewhere now, or
  // gone, its field being in view; and one with no message over it.)
  const free = await page.evaluate(() => { render(1 / 60); return RHL.arrows.filter((a) => document.elementFromPoint(a.x, a.y) === $('game')).map((a) => ({ x: Math.round(a.x), y: Math.round(a.y) })); });
  check('an arrow to click', free.length >= 1, arrows);
  if (free.length) {
    const before = await page.evaluate(() => [R.cam.x, R.cam.y]);
    await page.mouse.click(free[0].x, free[0].y);
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => [R.cam.x, R.cam.y]);
    check('a click on an arrow takes the camera to the field', Math.hypot(after[0] - before[0], after[1] - before[1]) > 5, { before, after });
    await page.screenshot({ path: path.join(out, 'reshl-map-field.png') });
  }
  // A rival's land: its deposits in red.
  await page.evaluate(() => { const L = getE(S.players[1].lander); R.cam.z = 22; centerOn(L.x, L.y); rhlSet('stone', true); });
  await page.waitForTimeout(300);
  const rival = await page.evaluate(() => RHL.data.fields.filter((F) => F.rival).length);
  check('fields on a rival\'s land are marked', rival >= 1, rival);
  await page.screenshot({ path: path.join(out, 'reshl-rival.png') });
  // Zoomed out: rings and tags.
  await page.evaluate(() => { R.cam.z = 7; rhlSet('crystal', true); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, 'reshl-zoomed-out.png') });

  // Shift+X steps on, Esc turns it off.
  await page.keyboard.press('Shift+X');
  await page.waitForTimeout(150);
  const next = await page.evaluate(() => RHL.on);
  check('Shift+X steps to the next kind', next && next !== 'crystal', next);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check('Esc turns it off', await page.evaluate(() => RHL.on === '' && $('mm-res').textContent === 'FIND'));
  check('no page errors', !errors.length, errors);
  console.log(`frame (render only, 240 frames): off ${off.toFixed(2)} ms, Ore on ${onCost.toFixed(2)} ms; the highlight's own drawing ${own.toFixed(3)} ms a frame; grouping ${on.ms.toFixed(2)} ms once a second`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();

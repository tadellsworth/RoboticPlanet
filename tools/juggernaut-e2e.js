// Browser check for the Juggernaut (js/juggernaut.js, js/juggernaut-ui.js), on index.html from file://: in the mission Juggernaut the
// Foundry's row offers one by its +1, says what it costs, and stops at what a colony may have; its pictures load; it is drawn
// walking, climbing, firing, by night and wrecked with no error; a click on its hull picks it, its panel says what it carries;
// Horde's Foundry doesn't list it, and free play says when it opens. About a minute.
// Usage: node tools/juggernaut-e2e.js [outDir]        (outDir: screenshots)
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '', url = process.env.PAGE || 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(90000);
  const errors = [], shot = (f) => (out ? page.screenshot({ path: path.join(out, f + '.png') }) : null), wait = (ms) => page.waitForTimeout(ms);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /frame failed|Uncaught/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; try { localStorage.setItem('botfall.tutAsked', '1'); } catch (e) { /* */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await wait(800);

  // The mission: the Foundry's row
  await page.evaluate(() => { startMission(MISSIONS.findIndex((m) => m.id === 'juggernaut'), 2); });
  await page.waitForFunction(() => UI.inGame && S && S.mission && S.mission.mesa); await wait(1000);
  await page.evaluate(() => {
    if (UI.briefing) closeBriefing(); UI.paused = true;
    window.look = (x, y, z) => { R.cam.z = z; R.cam.x = x; R.cam.y = y; clampCam(); };
    window.go = (s) => { for (let k = 0; k < s * 30; k++) simStep(SIM_STEP); };
    window.F = S.buildings.find((b) => b.owner === 0 && b.type === 'foundry'); openBuildingSheet(F);
  });
  await wait(700);
  const row = () => page.evaluate(() => { const r = document.querySelector("#sh-orders .order-row[data-k='juggernaut']"); return r && [r.innerText.replace(/\s+/g, ' '), [...r.querySelectorAll('[data-d]')].map((b) => [b.dataset.d, b.disabled])]; });
  const r0 = await row(); check('the Foundry offers it, with its Titanium', r0 && /16 Titanium each/.test(r0[0]) && !r0[1].some((d) => d[0] === '5'), r0);
  const plus = page.locator("#sh-orders .order-row[data-k='juggernaut'] [data-d='1']");
  await plus.click(); await wait(400); await plus.click(); await wait(900);
  const r1 = await row(); check('two ordered: no more to be had', r1 && /2 queued/.test(r1[0]) && r1[1].some((d) => d[0] === '1' && d[1]), r1);
  await shot('foundry');
  const id = await page.evaluate(() => { go(130); const j = S.bots.find((u) => u.type === 'juggernaut' && !u.dead); return j ? j.id : 0; });
  check('built', id > 0);

  // Its pictures, walking, picked and its panel
  await page.waitForFunction(() => jugArt('juggernaut-hull@0-f0') && jugArt('juggernaut-turret@0'), null, { timeout: 30000 }).catch(() => {});
  check('its pictures are loaded', await page.evaluate(() => !!jugArt('juggernaut-hull@0-f0') && !!jugArt('juggernaut-turret@0') && !!jugArt('juggernaut-wreck')));
  const pick = await page.evaluate((id) => { window.J = getE(id); closeSheet(); const m = S.mission.mesa; const L = getE(S.players[0].lander); J.x = m.x - 2; J.y = m.y + 8.5; applyOrder(0, 'command', [[id], { i: m.x - 3, j: m.y + 3 }]); go(1.4); look(J.x, J.y, 90); const u = unitPickD(J, J, J.x + 0.9 * Math.cos(J.j.h), J.y + 0.9 * Math.sin(J.j.h)), v = unitPickD(J, J, J.x + 2, J.y + 2); return [u, v]; }, id);
  check('a click anywhere on its hull picks it', pick[0] >= 0 && pick[1] < 0, pick);
  await page.evaluate((id) => openBotSheet(getE(id)), id); await wait(900); await shot('walking');
  const panel = await page.evaluate(() => document.getElementById('sheet').innerText.replace(/\s+/g, ' '));
  check('its panel: no charging, Ammo, Plate', /no charging/.test(panel) && /Ammo/i.test(panel) && /Plate to hand out/i.test(panel), panel.slice(0, 500));
  const up = await page.evaluate(() => { for (let k = 0; k < 900 && J.j.c1 < 0; k++) simStep(SIM_STEP); go(4.5); look(J.x, J.y, 90); return [J.j.c1 >= 0, botActivity(J)]; });
  await wait(500); await shot('climbing'); check('climbing, and it says so', up[0] && /climb/i.test(String(up[1])), up);

  // Firing, both sides, night
  for (const tod of ['day', 'night']) {
    await page.evaluate((tod) => {
      setTodMode(tod); closeSheet(); go(8); const m = S.mission.mesa;
      if (tod === 'day') { window.E = addBot(1, 'juggernaut', m.x + 1, m.y - 2.5); jugState(E); for (const u of [J, E]) { u.ammo = 20; } J.x = m.x - 3; J.y = m.y + 2; J.path = null; J.task = null; J.j.c0 = J.j.c1 = -1; }
      J.hp = E.hp = 90; look(m.x - 0.7, m.y, 100); J.j.g = Math.min(J.j.g, 0.5);
    }, tod);
    await wait(2500);
    for (let k = 0; k < 40 && !(await page.evaluate(() => { go(0.1); return S.time - J.j.gt < 0.38 && S.time - J.j.gt >= 0.25; })); k++) { /* until it fires */ }
    await wait(120); await shot('fight-' + tod);
  }
  check('they fought', await page.evaluate(() => E.hp < 90 || J.hp < 90));
  await page.evaluate(() => { setTodMode('day'); killBot(E, 0); go(2.5); look(E.x, E.y, 100); }); await wait(1500); await shot('wreck');
  await page.evaluate(() => { look(J.x, J.y, 34); }); await wait(700); await shot('far');

  // Horde, and free play before it opens
  const list = await page.evaluate(() => { const o = {}; newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'normal', mode: 'horde' }); o.horde = jugWhy(0); newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'normal', mode: 'versus', advanced: true }); o.early = jugWhy(0); return o; });
  check('none in Horde; free play says when it opens', /Titanium/.test(list.horde) && /12 minutes/.test(list.early), list);
  check('no page errors, no failed frames', !errors.length, errors.slice(0, 4));
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();

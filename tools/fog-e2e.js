// Fog of war in a browser (js/fog-ui.js): its switch, the dark, what is hidden from the picture and the clicks, and that looking changes nothing.
//   python3 -m http.server 9918 --bind 127.0.0.1 &   NODE_PATH=/opt/node-tools/node_modules node tools/fog-e2e.js [picture folder]
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path');
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: out ? 2 : 1 }), errs = [];
  p.on('pageerror', (e) => errs.push(e.stack)); p.on('console', (m) => { if (m.type() === 'error' && /failed/.test(m.text()) && !/ws:\/\/127\.0\.0\.1:1\b/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto((process.env.URL || 'http://127.0.0.1:9918/index.html') + '?relay=ws://127.0.0.1:1');
  await p.waitForFunction(() => typeof newGame === 'function' && typeof UI === 'object' && document.getElementById('m-fog'));
  const shot = (n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const sw = await p.evaluate(() => { const l = [menuFog()]; UI.menu.mode = 'versus'; UI.menu.fog = 1; l.push(menuFog(), mpMenuSettings(true).fog === true, /Fog of war/.test(mpSummary())); UI.menu.mode = 'horde'; l.push(menuFog()); UI.menu.mode = 'versus'; UI.menu.fog = 0; l.push('fog' in mpMenuSettings(true)); return l; });
  check('the switch: off by default, sent to a multiplayer game when on, not in Horde', JSON.stringify(sw) === '[false,true,true,true,false,false]', sw);
  const same = await p.evaluate(() => {
    const go = (look) => { newGame({ shape: 0, seed: 7, size: 1, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'active', caves: true, fog: true, autoplay: true }); enterGame(); UI.paused = true;
      for (let k = 0; k < 30 * 150; k++) { simStep(SIM_STEP); if (look && k % 15 === 0) { S.players[0].ai = true; R.cam.x = (k / 15 * 7) % S.W; R.cam.y = (k / 15 * 3) % S.H; fogVeil(() => render(0.03)); } } return hashState() >>> 0; };
    return [go(false), go(true)];
  });
  check('drawing it changes nothing in the game', same[0] === same[1], same);
  await p.evaluate(() => { newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'active', caves: true, fog: true, autoplay: true }); enterGame(); });
  await p.waitForTimeout(6000);
  await p.evaluate(() => { document.querySelectorAll('.screen').forEach((s) => { s.hidden = true; }); UI.paused = false; for (let k = 0; k < 30 * 60 * 7; k++) simStep(SIM_STEP); S.players.forEach((P) => { P.aiT = 1e9; }); const L = getE(S.players[0].lander); R.cam.x = L.x; R.cam.y = L.y; R.cam.z = 40; });
  await p.waitForTimeout(2500); await shot('1-base');
  await p.evaluate(() => { R.cam.z = 16; }); await p.waitForTimeout(1500); await shot('2-wide');
  const st = await p.evaluate(() => { const L = getE(S.players[1].lander), u = addBot(1, 'warbot', L.x + 1, L.y + 3), w = { x: u.x, y: u.y }; R.cam.x = u.x; R.cam.y = u.y; R.cam.z = 40; for (let k = 0; k < 12; k++) simStep(SIM_STEP);
    const s = worldToScreen(u.x, u.y); let n = -1, all = S.bots.length; fogVeil(() => { n = S.bots.length; }); return { id: u.id, tap: tapStack(null, null, u.x, u.y).length, hid: fogUnseen(u), n, all, back: S.bots.length, dark: fogDark(tIdx(Math.floor(w.x), Math.floor(w.y))), at: [s.x, s.y], L: seaUnseen(L) }; });
  check('an enemy robot in the dark can\'t be clicked and isn\'t drawn', st.hid && st.dark && st.tap === 0 && st.n < st.all && st.back === st.all && !st.L, st);
  await p.waitForTimeout(700); await shot('3-enemy-dark');
  await p.evaluate(() => { const L = getE(S.players[1].lander); for (let k = 0; k < 5; k++) addBot(0, 'warbot', L.x - 8 + k, L.y + 9); }); await p.waitForTimeout(1500); await shot('4-scouts');
  const px = await p.evaluate(() => { const c = fogPicture(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0, s = 0; for (let q = 3; q < d.length; q += 4) { if (d[q] > 240) k++; if (d[q] < 10) s++; } return [k, s, c.width * c.height]; });
  check('some of the map is black and some is clear', px[0] > 0 && px[1] > 0, px);
  const ms = await p.evaluate(() => { let t = performance.now(); for (let k = 0; k < 50; k++) fogGoal(); const a = (performance.now() - t) / 50; t = performance.now(); for (let k = 0; k < 50; k++) fogTick(); return [a, (performance.now() - t) / 50]; });
  console.log('ms: a look for the screen', ms[0].toFixed(2), 'for the game', ms[1].toFixed(2)); check('and quickly', ms[0] < 12 && ms[1] < 12, ms);
  check('gone at the end of the game', await p.evaluate(() => { S.winner = 0; const r = !fogShown() && fogPicture() === null; S.winner = -1; return r; }));
  check('no errors', !errs.length, errs.slice(0, 3)); await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();

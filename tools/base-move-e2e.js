// The Moveable Command Base in a browser: its switch, the Command Base's button, picking a place, the truck's panel, the art.
//   python3 -m http.server 9918 --bind 127.0.0.1 &   NODE_PATH=/opt/node-tools/node_modules node tools/base-move-e2e.js [picture folder]
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path');
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.stack));
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto((process.env.URL || 'http://127.0.0.1:9918/index.html') + '?relay=ws://127.0.0.1:1');
  await p.waitForFunction(() => typeof newGame === 'function' && typeof UI === 'object' && document.getElementById('m-movebase'));
  const shot = (n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const sw = await p.evaluate(() => { const l = [menuBase(), menuBaseWhy()]; UI.menu.mode = 'versus'; UI.menu.movebase = 1; l.push(menuBase()); UI.menu.shape = SHAPE_PRESETS.findIndex((q) => q.ocean); l.push(menuBaseWhy()); UI.menu.shape = 0; UI.menu.mode = 'colony'; l.push(menuBaseWhy()); UI.menu.mode = 'versus'; UI.menu.movebase = 0; return l; });
  check('the switch: off by default, Versus only, not under the sea', JSON.stringify(sw) === JSON.stringify([false, sw[1], true, 'Not on this map', 'Versus only']), sw);
  const play = (code) => p.evaluate(code);
  await play(`(() => { newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true, moveBase: true }); for (const P of S.players) P.aiT = 1e9; if (typeof enterGame === 'function') enterGame(); })()`);
  await p.waitForTimeout(6000);
  await play(`(() => { document.querySelectorAll('.screen').forEach((s) => s.hidden = true); S.paused = false; if (typeof applyBiome === 'function') applyBiome(); const L = getE(S.players[0].lander); openBuildingSheet(L); R.cam.x = L.x + 0.5; R.cam.y = L.y + 0.5; })()`);
  await p.waitForFunction(() => ART['basetruck-p12@0'] && ART['basetruck-f0@0'], null, { timeout: 20000 });
  await p.waitForTimeout(500); await shot('1-button');
  check('the Command Base\'s panel has the button', await p.evaluate(() => { const e = document.getElementById('sh-mbase'); return !!e && e.offsetParent !== null; }));
  await p.click('#sh-mbase'); await p.waitForTimeout(1200);
  check('one click only asks', await p.evaluate(() => !S.mcb && /again/.test(document.getElementById('sh-mbase').textContent)), await p.evaluate(() => document.getElementById('sh-mbase').textContent));
  await p.click('#sh-mbase'); await p.waitForTimeout(500);
  check('a second packs it up, the truck selected with its panel open', await p.evaluate(() => { const m = baseMoving(0); return !!m && m.w === 2 && UI.sel.join() === String(m.u) && UI.sheetKind === 'bot' && !!document.getElementById('sh-bgo'); }));
  const near = await p.evaluate(() => { for (let k = 0; k < 300; k++) simStep(SIM_STEP); const u = getE(baseMoving(0).u); for (let r = 4; r < 8; r++) for (let a = 0; a < 30; a++) { const x = Math.round(u.x + r * Math.cos(a / 4.8)), y = Math.round(u.y + r * Math.sin(a / 4.8)), s = worldToScreen(x + 0.5, y + 0.5); if (inMap(x, y) && walkable(tIdx(x, y)) && !S.bAt[tIdx(x, y)] && s.x > 100 && s.x < 900 && s.y > 150 && s.y < 700 && findPath(Math.floor(u.x), Math.floor(u.y), x, y, 0, baseTruckOpts(0, Math.floor(u.x), Math.floor(u.y)))) return [x, y, s.x, s.y]; } });
  await p.mouse.click(near[2], near[3], { button: 'right' }); await p.waitForTimeout(400);
  check('a right-click drives it there, like a warbot', await p.evaluate(([x, y]) => { const m = baseMoving(0); return m.w === 1 && m.x === x && m.y === y; }, near), await p.evaluate(() => baseMoving(0) && [baseMoving(0).w, baseMoving(0).x, baseMoving(0).y])); await shot('2-driving');
  await p.click('#sh-bgo');
  check('Place asks for a place', await p.evaluate(() => R.mode === 'basego'));
  const to = await p.evaluate(() => { const L = getE(S.players[0].lander); for (let r = 7; r < 14; r++) for (let a = 0; a < 30; a++) { const x = Math.round(L.x + r * Math.cos(a / 4.8)), y = Math.round(L.y + r * Math.sin(a / 4.8)); if (inMap(x, y) && !baseSpot(0, x, y, L.x, L.y).why) return [x, y]; } return null; });
  { const at = await p.evaluate(([x, y]) => { const s = worldToScreen(x + 0.5, y + 0.5); return [s.x, s.y]; }, to); await p.mouse.move(at[0] - 3, at[1]); await p.mouse.move(...at); await p.waitForTimeout(400);
    check('the pointer shows the base where it would stand', await p.evaluate(([x, y]) => R.ghost && R.ghost.type === 'lander' && R.ghost.ok && R.ghost.x === x && R.ghost.y === y, to), await p.evaluate(() => R.ghost)); await shot('2-place');
    const L = await p.evaluate(() => { const t = performance.now(); let n = 0; for (let x = 2; x < S.W - 2; x += 3) for (let y = 2; y < S.H - 2; y += 3) { baseGhost(x, y); n++; } return (performance.now() - t) / n; }); check('and quickly', L < 8, L); console.log('     a preview takes ' + L.toFixed(2) + ' ms'); }
  { const at = await p.evaluate(([x, y]) => { const s = worldToScreen(x + 0.5, y + 0.5); return [s.x, s.y]; }, to); await p.mouse.click(...at); }
  await p.waitForTimeout(400);
  check('a click sends it, and the truck\'s panel opens', await p.evaluate(() => !!baseMoving(0) && !baseMoving(0).w && UI.sheetKind === 'bot' && !!document.getElementById('sh-bgo') && !document.getElementById('sh-crawl')), await p.evaluate(() => [R.mode, UI.sheetKind, (S.msgs || []).slice(-1)]));
  await p.evaluate(() => { R.cam.z = 90; });
  const go = async (sec, n) => { await p.evaluate((s) => { for (let k = 0; k < s * 30; k++) simStep(SIM_STEP); const m = baseMoving(0), o = m ? getE(m.u) : getE(S.players[0].lander); R.cam.x = o.x; R.cam.y = o.y; }, sec); await p.waitForTimeout(700); await shot(n); };
  await go(3.5, '3-packing'); await go(4.2, '4-leaving'); await go(5, '5-driving');
  const left = await p.evaluate(() => { let n = 0; while (S.mcb && S.mcb[0].k !== 'set' && n++ < 20000) simStep(SIM_STEP); return S.mcb && S.mcb[0].k; });
  check('it gets there and sets up', left === 'set', left);
  await go(0.8, '6-turning'); await go(4, '7-setting-up'); await go(5, '8-done');
  check('the base stands at its new place, its one move used', await p.evaluate(([x, y]) => { const L = getE(S.players[0].lander); openBuildingSheet(L); return !S.mcb && L.x === x && L.y === y && !document.getElementById('sh-mbase'); }, to));
  errs.push(...await p.evaluate(() => (UI.msgLog || []).filter((m) => /going wrong/.test(m.text || m[1] || JSON.stringify(m))).map(() => 'the game said something keeps going wrong')));
  check('no errors on the page', !errs.length, errs);
  await b.close(); process.exit(fails ? 1 : 0);
})();

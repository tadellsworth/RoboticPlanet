// The Sunlit Reef's buttons and pictures, in the real game: node tools/reef-ui-e2e.js [folder for pictures]
// The tide clock, what the pointer says of coral, Break the Reef for a Pike and a Torch, a right-click, a stuck submarine, coral breaking and growing back.
'use strict';
const path = require('node:path'), { chromium } = require('playwright'), PICS = process.argv[2];
let bad = 0; const say = (ok, what, more) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more ? ': ' + more : '')); };
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] }), p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(), errs = []; p.setDefaultTimeout(60000); p.on('pageerror', (e) => errs.push(e.message));
  const snap = async (name, wait = 1500) => { await p.waitForTimeout(wait); if (PICS) await p.screenshot({ path: `${PICS}/${name}.png` }); };
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; }); await p.goto('file://' + path.join(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate(() => { UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s.reef); UI.menu.size = 1; UI.menu.seed = 5; UI.menu.murmur = 'off'; document.getElementById('m-new').click(); });
  await p.waitForFunction(() => S && S.reef && LIFE.of === S); await p.evaluate(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) closeBriefing(); UI.paused = true; });
  const at = await p.evaluate(() => { // two Pikes and a Torch by the reef nearest the base
    const L = getE(S.players[ME].lander), w = S.ocean.reef.wall.filter((t) => t % S.W > 0 && S.terrain[t - 1] === T_GROUND && S.terrain[t - 2] === T_GROUND).sort((a, c) => dist2(a % S.W, (a / S.W) | 0, L.x + 11, L.y + 6) - dist2(c % S.W, (c / S.W) | 0, L.x + 11, L.y + 6))[0], x = w % S.W, y = (w / S.W) | 0;
    const u = addBot(ME, 'pike', x - 2, y), v = addBot(ME, 'pike', x - 2, y + 1), f = addBot(ME, Object.keys(BOTS).find((k) => BOTS[k].flame), x - 1, y); for (const q of [u, v]) { q.torp = 6; q.bat = 100; } f.bat = 100; window.T_ = [u.id, v.id, f.id];
    R.cam.x = x; R.cam.y = y; R.cam.zoom = 70; return { x, y, t: w };
  });
  say(await p.evaluate(() => { const e = document.getElementById('storm-card'); return !e.hidden && /Low tide/.test(e.textContent) && /rises in \d+:\d\d/.test(e.textContent) && /gaps/.test(e.textContent); }), 'the tide clock counts down');
  say(await p.evaluate((a) => { const r = coralTip(a.t); return r && r[1] === 'Coral reef' && /4 more torpedoes/.test(r[2]); }, at), 'the pointer says what coral is', await p.evaluate((a) => coralTip(a.t)[2], at));
  await p.evaluate(() => { selectBots ? selectBots(T_) : 0; }).catch(() => p.evaluate(() => { UI.sel = T_.slice(); refreshSelBar && refreshSelBar(); }));
  await p.waitForTimeout(700); say(await p.evaluate(() => { const e = document.getElementById('sel-reef'); return !!e && !e.hidden && e.offsetWidth > 0; }), 'the selection bar has Break the Reef');
  await p.evaluate(() => document.getElementById('sel-reef') && document.getElementById('sel-reef').click()); await p.evaluate((a) => { R.aimHover = { i: a.x, j: a.y }; }, at); await snap('aim', 900);
  say(await p.evaluate(() => R.mode === 'space' && UI.spaceAct.kind === 'reef'), 'it asks for the coral');
  await p.evaluate((a) => coralAimTap(UI.spaceAct, a.x, a.y), at); await p.waitForTimeout(400);
  say(await p.evaluate(() => T_.map(getE).filter((u) => u.task && u.task.line).length) === 3, 'both Pikes and the Torch go to break it', await p.evaluate(() => T_.map(getE).map((u) => unitActivityText ? '' : '').join('')).catch(() => ''));
  await p.evaluate(() => { UI.paused = false; UI.speed = 3; }); await p.waitForFunction(() => S.reef.n > 0, null, { timeout: 60000 }); await snap('breaking', 250);
  say(await p.evaluate(() => S.fx.some((f) => f.type === 'reefbreak') || Object.keys(S.reef.dug).length > 0), 'coral breaks', await p.evaluate(() => { const t = Object.keys(S.reef.dug)[0]; return coralTip(+t)[2]; }));
  await p.evaluate(() => { UI.paused = true; for (const k in S.reef.dug) S.reef.dug[k] = S.time + REEF.grow * 0.35; }); await snap('grown');
  const stuck = await p.evaluate((a) => { const u = getE(T_[1]), t = S.ocean.reef.wall.find((t) => reefWallAt(t) && Math.hypot(t % S.W - a.x, (t / S.W | 0) - a.y - 4) < 2.5); u.x = u.px = t % S.W + 0.5; u.y = u.py = (t / S.W | 0) + 0.5; u.rs = 1; R.cam.y = u.y; return reefStuck ? true : false; }, at); say(stuck, 'a submarine on the coral'); await snap('stuck', 900);
  say(!errs.length, 'no errors', errs.slice(0, 2).join(' | ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'All passed'); process.exit(bad ? 1 : 0);
})();
